"use client";

import { useEffect, useRef } from 'react';
import styles from './WorkAsciiField.module.css';

// Apps と Works の展示の背景（2026-12-05．ユーザーが示した動画を参考にした．人物は自作の形で，動画の画像は使わない）．
// 1. 青い夜空（左上が明るく，右下が漆黒）と，人影の後ろから差す淡い逆光，細かい粒
// 2. ぼかした暗い人影（頭・首・肩）．光っていない所として沈む
// 3. 人影の上だけに当たり，ゆっくり顔の上をさまようプリズム光（橙→金→緑）と，左の肩の氷青の光
// 4. 光の当たった人影の上にだけ浮かぶ ASCII の文字（/ + * = t 2）．光が強いほど詰まった文字になる
// 動かない層（空・逆光・人影・粒）は大きさやテーマが変わったときだけ焼き込み，毎フレームは光と文字だけを描く
const ASCII_GLYPHS = ['/', '+', '*', '=', 't', '2'] as const;

// 文字の格子（広い画面／狭い画面）
const CELL_WIDE = { x: 10, y: 12 };
const CELL_NARROW = { x: 9, y: 11 };
const NARROW_BREAKPOINT = 768;
// 光の層は半分の解像度で描く（ぼけた光なので十分）
const LIGHT_SCALE = 0.5;
// 人影の位置（展示の幅に対する割合）と，人影の大きさの基準（展示の高さ）
const FIGURE_CENTER_X = 0.5;
const FIGURE_HEAD_Y = 0.32;
// 光がさまよう速さ（ラジアン／秒）と幅（展示の高さに対する割合）
const LIGHT_WANDER_SPEED_X = 0.33;
const LIGHT_WANDER_SPEED_Y = 0.26;
const LIGHT_WANDER_X = 0.12;
const LIGHT_WANDER_Y = 0.03;
// 文字を描く下限（光 × 人影の濃さ）
const GLYPH_THRESHOLD = 0.12;
// 光を横に靡かせる（2026-12-05．ユーザー指定「光っている部分はもっと横に靡く感じで」）．
// 光の玉を横長にし，行ごとに左右へずらす波を重ねて，旗が風に流れるように見せる
const LIGHT_STRETCH_X = 1.9;
const LIGHT_STRETCH_Y = 0.62;
// 行ごとのずれ（短い波と長い波．振幅は展示の高さに対する割合，波長は px あたりのラジアン）
const FLOW_SHORT_AMP = 0.04;
const FLOW_SHORT_FREQ = 0.045;
const FLOW_SHORT_SPEED = 1.7;
const FLOW_LONG_AMP = 0.07;
const FLOW_LONG_FREQ = 0.012;
const FLOW_LONG_SPEED = 0.65;
// 光の層をずらす帯の高さ（半分の解像度の px）
const FLOW_STRIP = 2;
// 人影の外へ流れ出る光の濃さ（人影の上を 1 として）
const LIGHT_SPILL = 0.24;
// 人影の外の文字の濃さ
const GLYPH_SPILL = 0.2;
const DPR_LIMIT = 2;

function hashSeed(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function mulberry32(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 滑らかな 2D 擬似ノイズ（割り当てなし）
function valueNoise(x: number, y: number, seed: number): number {
  const s = Math.sin(x * 12.9898 + y * 78.233 + seed * 0.017) * 43758.5453;
  return s - Math.floor(s);
}

// 人影の形（頭・首・肩）を，与えた拡大率で道筋に描く
function traceFigure(ctx: CanvasRenderingContext2D, width: number, height: number, sx: number, sy: number) {
  const hx = width * FIGURE_CENTER_X;
  const H = height;
  ctx.beginPath();
  // 頭
  ctx.ellipse(hx * sx, H * FIGURE_HEAD_Y * sy, H * 0.14 * sx, H * 0.19 * sy, -0.12, 0, Math.PI * 2);
  // 首
  ctx.moveTo((hx - H * 0.07) * sx, H * 0.44 * sy);
  ctx.lineTo((hx + H * 0.06) * sx, H * 0.44 * sy);
  ctx.lineTo((hx + H * 0.08) * sx, H * 0.6 * sy);
  ctx.lineTo((hx - H * 0.09) * sx, H * 0.6 * sy);
  ctx.closePath();
  // 肩から下
  ctx.moveTo((hx - H * 0.62) * sx, H * 1.1 * sy);
  ctx.bezierCurveTo((hx - H * 0.55) * sx, H * 0.78 * sy, (hx - H * 0.32) * sx, H * 0.62 * sy, (hx - H * 0.1) * sx, H * 0.57 * sy);
  ctx.lineTo((hx + H * 0.1) * sx, H * 0.57 * sy);
  ctx.bezierCurveTo((hx + H * 0.3) * sx, H * 0.6 * sy, (hx + H * 0.48) * sx, H * 0.72 * sy, (hx + H * 0.56) * sx, H * 1.1 * sy);
  ctx.closePath();
}

interface WorkAsciiFieldProps {
  seed: string;
  accentIndex?: number;
  className?: string;
}

export function WorkAsciiField({ seed, accentIndex = 0, className }: WorkAsciiFieldProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const baseSeed = hashSeed(`${seed}:${accentIndex}`);
    const hueShift = (((baseSeed & 0xff) / 255) - 0.5) * 14;
    const seedPhase = (((baseSeed >>> 8) & 0xff) / 255) * Math.PI * 2;

    // 動かない層・光の層・人影のマスク（光用と文字用）
    const staticCanvas = document.createElement('canvas');
    const staticCtx = staticCanvas.getContext('2d');
    const lightCanvas = document.createElement('canvas');
    const lightCtx = lightCanvas.getContext('2d');
    const rawLightCanvas = document.createElement('canvas');
    const rawLightCtx = rawLightCanvas.getContext('2d');
    const lightMaskCanvas = document.createElement('canvas');
    const lightMaskCtx = lightMaskCanvas.getContext('2d');
    const gridMaskCanvas = document.createElement('canvas');
    const gridMaskCtx = gridMaskCanvas.getContext('2d', { willReadFrequently: true });
    if (!staticCtx || !lightCtx || !rawLightCtx || !lightMaskCtx || !gridMaskCtx) return;

    let rafId = 0;
    let inView = true;
    let width = 0;
    let height = 0;
    let dpr = 1;
    let cellX = CELL_WIDE.x;
    let cellY = CELL_WIDE.y;
    let cols = 0;
    let rows = 0;
    // 格子ごとの人影の濃さ（0〜1）
    let figureGrid = new Float32Array(0);

    // ポインター追従（展示全体のマウス位置を滑らかに補間）
    const pointer = { x: 0.5, y: 0.35, targetX: 0.5, targetY: 0.35, active: false };

    const isDarkTheme = () => document.documentElement.classList.contains('dark');
    const isMotionPaused = () =>
      document.documentElement.getAttribute('data-motion-paused') === 'true' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // 空・逆光・人影・粒を 1 枚に焼き込む
    const bakeStatic = () => {
      const dark = isDarkTheme();
      staticCanvas.width = Math.round(width * dpr);
      staticCanvas.height = Math.round(height * dpr);
      staticCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      staticCtx.clearRect(0, 0, width, height);

      // 空：左上が明るい青，右下へ漆黒に沈む
      const sky = staticCtx.createLinearGradient(0, 0, width, height);
      if (dark) {
        sky.addColorStop(0, '#1d4c82');
        sky.addColorStop(0.4, '#123565');
        sky.addColorStop(0.72, '#071734');
        sky.addColorStop(1, '#020814');
      } else {
        sky.addColorStop(0, '#d5e4f4');
        sky.addColorStop(0.55, '#e6eef8');
        sky.addColorStop(1, '#f4f7fb');
      }
      staticCtx.fillStyle = sky;
      staticCtx.fillRect(0, 0, width, height);

      // 人影の後ろから差す淡い逆光（頭のまわりが明るいので，人影が浮かぶ）
      const hx = width * FIGURE_CENTER_X;
      const back = staticCtx.createRadialGradient(hx + height * 0.05, height * 0.3, 0, hx + height * 0.05, height * 0.3, height * 0.8);
      back.addColorStop(0, dark ? 'rgba(96, 156, 224, 0.42)' : 'rgba(255, 255, 255, 0.9)');
      back.addColorStop(0.45, dark ? 'rgba(52, 104, 172, 0.18)' : 'rgba(255, 255, 255, 0.4)');
      back.addColorStop(1, 'rgba(0, 0, 0, 0)');
      staticCtx.fillStyle = back;
      staticCtx.fillRect(0, 0, width, height);

      // 暗い人影（ぼかして，光っていない所として沈める）
      staticCtx.save();
      staticCtx.filter = `blur(${Math.max(6, Math.round(height * 0.035))}px)`;
      staticCtx.fillStyle = dark ? 'rgba(2, 7, 18, 0.93)' : 'rgba(54, 76, 108, 0.3)';
      traceFigure(staticCtx, width, height, 1, 1);
      staticCtx.fill('nonzero');
      staticCtx.restore();

      // 細かい粒（全体にまばら．左下の肩のまわりに少し多く）
      const rand = mulberry32(baseSeed ^ 0x9e3779b9);
      const count = Math.min(9000, Math.max(2400, Math.round((width * height) / 90)));
      for (let i = 0; i < count; i += 1) {
        const nearShoulder = rand() < 0.3;
        const gx = nearShoulder ? 0.12 + rand() * 0.36 : rand();
        const gy = nearShoulder ? 0.55 + rand() * 0.45 : rand();
        const size = rand() < 0.85 ? 1 : 1.5;
        const alpha = (0.04 + rand() * 0.2) * (dark ? 1 : 0.5);
        staticCtx.fillStyle = dark ? `rgba(220, 236, 255, ${alpha.toFixed(3)})` : `rgba(28, 40, 60, ${alpha.toFixed(3)})`;
        staticCtx.fillRect(gx * width, gy * height, size, size);
      }
    };

    // 光を人影の上だけに残すためのマスク（光の層と同じ半分の解像度）と，文字用の格子ごとの濃さ
    const bakeMasks = () => {
      const lw = Math.max(1, Math.ceil(width * LIGHT_SCALE));
      const lh = Math.max(1, Math.ceil(height * LIGHT_SCALE));
      lightCanvas.width = lw;
      lightCanvas.height = lh;
      rawLightCanvas.width = lw;
      rawLightCanvas.height = lh;
      lightMaskCanvas.width = lw;
      lightMaskCanvas.height = lh;
      lightMaskCtx.clearRect(0, 0, lw, lh);
      lightMaskCtx.save();
      lightMaskCtx.filter = `blur(${Math.max(2, Math.round(height * LIGHT_SCALE * 0.02))}px)`;
      lightMaskCtx.fillStyle = '#fff';
      traceFigure(lightMaskCtx, width, height, LIGHT_SCALE, LIGHT_SCALE);
      lightMaskCtx.fill('nonzero');
      lightMaskCtx.restore();

      const narrow = width < NARROW_BREAKPOINT;
      cellX = narrow ? CELL_NARROW.x : CELL_WIDE.x;
      cellY = narrow ? CELL_NARROW.y : CELL_WIDE.y;
      cols = Math.ceil(width / cellX);
      rows = Math.ceil(height / cellY);
      gridMaskCanvas.width = Math.max(1, cols);
      gridMaskCanvas.height = Math.max(1, rows);
      gridMaskCtx.clearRect(0, 0, cols, rows);
      gridMaskCtx.fillStyle = '#fff';
      traceFigure(gridMaskCtx, width, height, 1 / cellX, 1 / cellY);
      gridMaskCtx.fill('nonzero');
      const data = gridMaskCtx.getImageData(0, 0, Math.max(1, cols), Math.max(1, rows)).data;
      figureGrid = new Float32Array(cols * rows);
      for (let i = 0; i < figureGrid.length; i += 1) {
        figureGrid[i] = data[i * 4 + 3] / 255;
      }
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      dpr = Math.min(window.devicePixelRatio || 1, DPR_LIMIT);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      bakeStatic();
      bakeMasks();
    };

    const draw = (timeMs: number) => {
      if (width === 0 || height === 0) return;
      const dark = isDarkTheme();
      const paused = isMotionPaused();
      const t = paused ? 0 : timeMs * 0.001;
      const H = height;

      const lerp = paused ? 1 : 0.05;
      pointer.x += (pointer.targetX - pointer.x) * lerp;
      pointer.y += (pointer.targetY - pointer.y) * lerp;

      // 1. 動かない層
      ctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(staticCanvas, 0, 0, width, height);

      // 2. 光の中心：顔の上をゆっくりさまよい，カーソルの方へ少し寄る
      const hx = width * FIGURE_CENTER_X;
      let faceX = hx - H * 0.02 + Math.sin(t * LIGHT_WANDER_SPEED_X + seedPhase) * H * LIGHT_WANDER_X;
      let faceY = H * 0.34 + Math.cos(t * LIGHT_WANDER_SPEED_Y + seedPhase) * H * LIGHT_WANDER_Y;
      if (pointer.active) {
        faceX += (pointer.x * width - faceX) * 0.18;
        faceY += (pointer.y * height - faceY) * 0.12;
      }
      const breath = Math.sin(t * 0.9 + seedPhase);
      const rimX = hx - H * 0.36 + Math.cos(t * 0.21 + seedPhase) * H * 0.03;
      const rimY = H * 0.86 + breath * H * 0.012;

      // 行ごとの横のずれ（光の層と文字で同じ波を使う）
      const flowShift = (y: number) =>
        Math.sin(y * FLOW_SHORT_FREQ - t * FLOW_SHORT_SPEED + seedPhase) * H * FLOW_SHORT_AMP +
        Math.sin(y * FLOW_LONG_FREQ + t * FLOW_LONG_SPEED + seedPhase * 0.5) * H * FLOW_LONG_AMP;

      // 3. 光の層（半分の解像度）：横長の光の玉を重ね，行ごとに左右へずらして靡かせ，人影の形で切り抜く
      const s = LIGHT_SCALE;
      const lw = lightCanvas.width;
      const lh = lightCanvas.height;
      rawLightCtx.globalCompositeOperation = 'source-over';
      rawLightCtx.clearRect(0, 0, lw, lh);
      rawLightCtx.globalCompositeOperation = 'lighter';
      const strength = dark ? 1 : 0.5;
      const orbs = [
        { x: faceX + H * 0.03, y: faceY - H * 0.1, r: H * 0.24, h: 262, a: 0.38 },
        { x: faceX - H * 0.12, y: faceY, r: H * (0.2 + breath * 0.015), h: 22, a: 0.62 },
        { x: faceX, y: faceY + H * 0.01, r: H * 0.21, h: 52, a: 0.7 },
        { x: faceX + H * 0.12, y: faceY + H * 0.05, r: H * (0.22 - breath * 0.015), h: 138, a: 0.6 },
        { x: rimX, y: rimY, r: H * 0.3, h: 200, a: 0.62 },
      ];
      for (const orb of orbs) {
        rawLightCtx.save();
        rawLightCtx.translate(orb.x * s, orb.y * s);
        rawLightCtx.scale(LIGHT_STRETCH_X, LIGHT_STRETCH_Y);
        const g = rawLightCtx.createRadialGradient(0, 0, 0, 0, 0, orb.r * s);
        g.addColorStop(0, `hsla(${orb.h + hueShift}, 92%, 64%, ${(orb.a * strength).toFixed(3)})`);
        g.addColorStop(0.5, `hsla(${orb.h + hueShift}, 92%, 60%, ${(orb.a * 0.28 * strength).toFixed(3)})`);
        g.addColorStop(1, 'rgba(0, 0, 0, 0)');
        rawLightCtx.fillStyle = g;
        rawLightCtx.fillRect(-orb.r * s, -orb.r * s, orb.r * s * 2, orb.r * s * 2);
        rawLightCtx.restore();
      }
      // 行ごとにずらして写す（旗が風に流れるように）
      lightCtx.globalCompositeOperation = 'source-over';
      lightCtx.clearRect(0, 0, lw, lh);
      for (let y = 0; y < lh; y += FLOW_STRIP) {
        const dx = flowShift((y + FLOW_STRIP * 0.5) / s) * s;
        lightCtx.drawImage(rawLightCanvas, 0, y, lw, FLOW_STRIP, dx, y, lw, FLOW_STRIP);
      }
      // 人影の外へ流れ出る淡い光を先に描き，人影の上の光を重ねる
      ctx.globalCompositeOperation = dark ? 'screen' : 'source-over';
      ctx.globalAlpha = LIGHT_SPILL;
      ctx.drawImage(lightCanvas, 0, 0, width, height);
      ctx.globalAlpha = 1;
      lightCtx.globalCompositeOperation = 'destination-in';
      lightCtx.drawImage(lightMaskCanvas, 0, 0);
      ctx.drawImage(lightCanvas, 0, 0, width, height);
      ctx.globalCompositeOperation = 'source-over';

      // 4. 光の当たった人影の上にだけ浮かぶ ASCII の文字
      ctx.font = `600 ${Math.round(cellY * 0.86)}px ui-monospace, 'SF Mono', Menlo, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const faceRx = H * 0.34;
      const faceRy = H * 0.12;
      const rimRx = H * 0.36;
      const rimRy = H * 0.17;
      const flowReach = H * (FLOW_SHORT_AMP + FLOW_LONG_AMP);
      const minCol = Math.max(0, Math.floor((Math.min(faceX - faceRx, rimX - rimRx) - flowReach) / cellX) - 1);
      const maxCol = Math.min(cols - 1, Math.ceil((Math.max(faceX + faceRx, rimX + rimRx) + flowReach) / cellX) + 1);
      const minRow = Math.max(0, Math.floor((faceY - faceRy) / cellY) - 1);
      const flicker = Math.floor(t * 4.5);

      for (let row = minRow; row < rows; row += 1) {
        const py = row * cellY + cellY * 0.5;
        // 光の層と同じ波で，この行の光を左右へずらす
        const rowShift = flowShift(py);
        for (let col = minCol; col <= maxCol; col += 1) {
          const figure = Math.max(GLYPH_SPILL, figureGrid[row * cols + col]);
          const cellPx = col * cellX + cellX * 0.5;
          // 光を測る位置（波でずらした所）．文字は格子の位置に描く
          const px = cellPx - rowShift;

          const fdx = (px - faceX) / faceRx;
          const fdy = (py - faceY) / faceRy;
          const face = Math.max(0, 1 - Math.hypot(fdx, fdy));
          const rdx = (px - rimX) / rimRx;
          const rdy = (py - rimY) / rimRy;
          const rim = Math.max(0, 1 - Math.hypot(rdx, rdy)) * 0.9;
          const light = Math.max(face, rim);
          if (light < 0.06) continue;

          // 静かに波打ち，ときどき入れ替わる
          const wave = Math.sin(col * 0.42 + t * 1.7 + seedPhase) * 0.08 + Math.cos(row * 0.5 - t * 1.3) * 0.06;
          const shimmer = (valueNoise(col, row, flicker) - 0.5) * 0.14;
          const v = Math.min(1, Math.max(0, light * 1.15 * figure + wave + shimmer));
          if (v < GLYPH_THRESHOLD) continue;

          const glyph = ASCII_GLYPHS[Math.min(ASCII_GLYPHS.length - 1, Math.floor(((v - GLYPH_THRESHOLD) / (1 - GLYPH_THRESHOLD)) * ASCII_GLYPHS.length))];
          const alpha = Math.min(0.95, 0.14 + v * 0.8);
          if (dark) {
            if (face >= rim) {
              // 顔の光：左は暖かい橙，中央は淡い金，右は緑がかった白
              if (fdx < -0.3) ctx.fillStyle = `rgba(255, 212, 170, ${alpha.toFixed(3)})`;
              else if (fdx < 0.3) ctx.fillStyle = `rgba(250, 248, 206, ${alpha.toFixed(3)})`;
              else ctx.fillStyle = `rgba(204, 246, 218, ${alpha.toFixed(3)})`;
            } else {
              // 肩の光：氷青〜白
              ctx.fillStyle = `rgba(214, 236, 255, ${(alpha * 0.92).toFixed(3)})`;
            }
          } else {
            ctx.fillStyle = `rgba(18, 28, 48, ${(alpha * 0.6).toFixed(3)})`;
          }
          ctx.fillText(glyph, cellPx, py);
        }
      }
    };

    const tick = (now: number) => {
      draw(now);
      if (inView && !isMotionPaused()) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = 0;
      }
    };

    const startOrPaint = () => {
      cancelAnimationFrame(rafId);
      if (inView && !isMotionPaused()) {
        rafId = requestAnimationFrame(tick);
      } else {
        draw(0);
      }
    };

    const host = canvas.parentElement?.parentElement ?? canvas;
    const onPointerMove = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      pointer.targetX = (event.clientX - rect.left) / rect.width;
      pointer.targetY = (event.clientY - rect.top) / rect.height;
      pointer.active = true;
    };
    const onPointerLeave = () => {
      pointer.active = false;
    };

    resize();
    startOrPaint();

    host.addEventListener('pointermove', onPointerMove, { passive: true });
    host.addEventListener('pointerleave', onPointerLeave);

    const resizeObserver = new ResizeObserver(() => {
      resize();
      startOrPaint();
    });
    resizeObserver.observe(canvas);

    const intersectionObserver = new IntersectionObserver(
      entries => {
        inView = entries.some(entry => entry.isIntersecting);
        startOrPaint();
      },
      { threshold: 0.05 },
    );
    intersectionObserver.observe(canvas);

    // テーマが変わったら動かない層を焼き直す
    const themeObserver = new MutationObserver(() => {
      if (width > 0 && height > 0) bakeStatic();
      startOrPaint();
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-motion-paused'],
    });

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    motionQuery.addEventListener('change', startOrPaint);

    return () => {
      cancelAnimationFrame(rafId);
      host.removeEventListener('pointermove', onPointerMove);
      host.removeEventListener('pointerleave', onPointerLeave);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      themeObserver.disconnect();
      motionQuery.removeEventListener('change', startOrPaint);
    };
  }, [seed, accentIndex]);

  return (
    <div
      className={className ? `${styles.backdrop} ${className}` : styles.backdrop}
      aria-hidden="true"
    >
      <canvas ref={canvasRef} className={styles.canvas} />
    </div>
  );
}
