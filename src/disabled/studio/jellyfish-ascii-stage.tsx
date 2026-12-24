"use client";

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Pause, Play, Zap } from 'lucide-react';
import {
  BG_BOT,
  BG_TOP,
  createJellyfishGrid,
  createJellyfishSim,
  renderJellyfishSim,
  stepJellyfishSim,
  triggerJellyfishImpulse,
  type JellyfishGrid,
  type JellyfishSim,
} from './jellyfish-engine';
import styles from './jellyfish.module.css';

export default function JellyfishAsciiStage() {
  const stageFrameRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const timeTextRef = useRef<HTMLSpanElement>(null);
  const statsTopRef = useRef<HTMLSpanElement>(null);
  const statsBotRef = useRef<HTMLSpanElement>(null);

  const [paused, setPaused] = useState(false);

  const pausedRef = useRef(paused);
  const dirtyRef = useRef(true);
  pausedRef.current = paused;

  const simRef = useRef<JellyfishSim | null>(null);
  const pointerRef = useRef({ x: 0.5, y: 0.5, tx: 0.5, ty: 0.5, active: false });

  useEffect(() => {
    pausedRef.current = paused;
    dirtyRef.current = true;
  }, [paused]);

  const triggerFlash = () => {
    if (simRef.current) {
      triggerJellyfishImpulse(simRef.current);
      dirtyRef.current = true;
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        setPaused(prev => !prev);
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        triggerFlash();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const stageEl = stageFrameRef.current;
    const canvas = canvasRef.current;
    if (!stageEl || !canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const sim = createJellyfishSim();
    simRef.current = sim;

    const hazeCanvas = document.createElement('canvas');
    const hazeCtx = hazeCanvas.getContext('2d');
    const glowCanvas = document.createElement('canvas');
    const glowCtx = glowCanvas.getContext('2d');
    const colorCache = new Map<number, string>();

    let cssW = Math.max(stageEl.clientWidth, 300);
    let cssH = Math.max(stageEl.clientHeight, 360);
    let dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    let fontSize = 8;
    let charAdv = 5.0;
    let lineH = 9;
    let grid: JellyfishGrid = createJellyfishGrid(120, 76);
    let hazeImgData: ImageData | null = null;
    let bgGrad: CanvasGradient | null = null;
    let vigGrad: CanvasGradient | null = null;

    const measureAndAllocate = () => {
      cssW = Math.max(stageEl.clientWidth, 240);
      cssH = Math.max(stageEl.clientHeight, 280);
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);

      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);

      fontSize = cssW < 520 ? 6.8 : cssW < 960 ? 7.5 : cssW < 1200 ? 8.0 : 8.5;
      lineH = Math.max(8, Math.round(fontSize * 1.14));
      ctx.font = `500 ${fontSize}px ui-monospace, 'SF Mono', Menlo, Consolas, monospace`;
      const measured = ctx.measureText('M').width;
      charAdv = Math.max(3.8, measured || fontSize * 0.6);

      const cols = Math.max(64, Math.min(280, Math.floor(cssW / charAdv)));
      const rows = Math.max(44, Math.min(148, Math.floor(cssH / lineH)));
      grid = createJellyfishGrid(cols, rows);

      hazeCanvas.width = cols;
      hazeCanvas.height = rows;
      hazeImgData = hazeCtx ? hazeCtx.createImageData(cols, rows) : null;

      glowCanvas.width = Math.max(120, Math.min(360, Math.round(cssW * 0.25)));
      glowCanvas.height = Math.max(80, Math.min(225, Math.round(cssH * 0.25)));

      bgGrad = ctx.createLinearGradient(0, 0, 0, cssH);
      bgGrad.addColorStop(0, `rgb(${BG_TOP[0]}, ${BG_TOP[1]}, ${BG_TOP[2]})`);
      bgGrad.addColorStop(1, `rgb(${BG_BOT[0]}, ${BG_BOT[1]}, ${BG_BOT[2]})`);

      const rx = cssW * 0.5;
      const ry = cssH * 0.48;
      const maxR = Math.hypot(cssW * 0.58, cssH * 0.62);
      vigGrad = ctx.createRadialGradient(rx, ry, maxR * 0.28, rx, ry, maxR);
      vigGrad.addColorStop(0, 'rgba(0, 2, 6, 0)');
      vigGrad.addColorStop(1, 'rgba(0, 2, 6, 0.72)');
      dirtyRef.current = true;
    };

    measureAndAllocate();

    const resizeObserver = new ResizeObserver(() => {
      measureAndAllocate();
    });
    resizeObserver.observe(stageEl);

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let tabHidden = document.hidden;
    const onVisibility = () => {
      tabHidden = document.hidden;
    };
    document.addEventListener('visibilitychange', onVisibility);

    let rafId = 0;
    let lastNow = performance.now();
    let lastHudUpdate = -1;

    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.05, Math.max(0.0, (now - lastNow) * 0.001));
      lastNow = now;

      if (pausedRef.current && !dirtyRef.current) {
        return;
      }
      dirtyRef.current = false;

      const ptr = pointerRef.current;
      ptr.x += (ptr.tx - ptr.x) * Math.min(1, dt * 6.5);
      ptr.y += (ptr.ty - ptr.y) * Math.min(1, dt * 6.5);

      const aspectRatio = cssW / Math.max(1, cssH);
      if (!tabHidden && !pausedRef.current) {
        const speed = reducedMotion ? 0.25 : 1.0;
        stepJellyfishSim(sim, dt * speed, {
          pointerX: ptr.active ? ptr.x : null,
          pointerY: ptr.active ? ptr.y : null,
          aspectRatio,
        });
      } else {
        stepJellyfishSim(sim, 0, { aspectRatio });
      }

      const telemetry = renderJellyfishSim(grid, sim, {
        cellAspect: charAdv / lineH,
        visualCenterYFrac: 0.48,
      });

      // --- Pass 1: Abyssal water vertical gradient background ---
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
      ctx.filter = 'none';
      if (bgGrad) {
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, cssW, cssH);
      }

      // --- Pass 2: Volumetric underwater light haze via 1/4-res offscreen glow canvas ---
      if (hazeCtx && hazeImgData) {
        const data = hazeImgData.data;
        const { hazeR, hazeG, hazeB } = grid;
        const n = grid.cols * grid.rows;
        for (let i = 0; i < n; i++) {
          const k = i * 4;
          data[k] = hazeR[i];
          data[k + 1] = hazeG[i];
          data[k + 2] = hazeB[i];
          data[k + 3] = 255;
        }
        hazeCtx.putImageData(hazeImgData, 0, 0);

        if (glowCtx) {
          const gw = glowCanvas.width;
          const gh = glowCanvas.height;
          glowCtx.clearRect(0, 0, gw, gh);
          glowCtx.imageSmoothingEnabled = true;

          glowCtx.globalCompositeOperation = 'source-over';
          glowCtx.filter = 'blur(7px)';
          glowCtx.globalAlpha = 0.82;
          glowCtx.drawImage(hazeCanvas, 0, 0, gw, gh);

          glowCtx.globalCompositeOperation = 'lighter';
          glowCtx.filter = 'blur(2.5px)';
          glowCtx.globalAlpha = 0.52;
          glowCtx.drawImage(hazeCanvas, 0, 0, gw, gh);

          glowCtx.filter = 'none';
          glowCtx.globalCompositeOperation = 'source-over';
          glowCtx.globalAlpha = 1;

          ctx.save();
          ctx.filter = 'none';
          ctx.globalCompositeOperation = 'lighter';
          ctx.imageSmoothingEnabled = true;
          ctx.globalAlpha = 0.92;
          ctx.drawImage(glowCanvas, 0, 0, cssW, cssH);
          ctx.restore();
        }
      }

      // --- Pass 3: Monospace ASCII Bioluminescence Matrix (quantized fillStyle cache) ---
      ctx.font = `500 ${fontSize}px ui-monospace, 'SF Mono', Menlo, Consolas, monospace`;
      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';

      const { cols, rows, glyphs, outR, outG, outB } = grid;
      const xPad = (cssW - cols * charAdv) * 0.5;
      const yPad = (cssH - rows * lineH) * 0.5;
      if (colorCache.size > 4096) colorCache.clear();
      let lastColorKey = -1;

      for (let rIdx = 0; rIdx < rows; rIdx++) {
        const yPos = yPad + rIdx * lineH;
        const rowBase = rIdx * cols;
        for (let cIdx = 0; cIdx < cols; cIdx++) {
          const i = rowBase + cIdx;
          const ch = glyphs[i];
          if (ch === ' ') continue;
          const qr = outR[i] & 252;
          const qg = outG[i] & 252;
          const qb = outB[i] & 252;
          const colorKey = (qr << 16) | (qg << 8) | qb;
          if (colorKey !== lastColorKey) {
            lastColorKey = colorKey;
            let style = colorCache.get(colorKey);
            if (!style) {
              style = `rgb(${qr},${qg},${qb})`;
              colorCache.set(colorKey, style);
            }
            ctx.fillStyle = style;
          }
          ctx.fillText(ch, xPad + cIdx * charAdv, yPos);
        }
      }

      // --- Pass 4: Abyssal radial edge vignette ---
      if (vigGrad) {
        ctx.fillStyle = vigGrad;
        ctx.fillRect(0, 0, cssW, cssH);
      }

      if (now - lastHudUpdate > 66 || lastHudUpdate < 0) {
        lastHudUpdate = now;
        if (timeTextRef.current) {
          timeTextRef.current.textContent = `t ${telemetry.elapsedSec.toFixed(2).padStart(5, '0')}s`;
        }
        if (statsTopRef.current) {
          statsTopRef.current.textContent =
            `depth  ${telemetry.depthM.toFixed(2)} m   ${telemetry.tempC.toFixed(1)} °C   jellies ${telemetry.jellies}`;
        }
        if (statsBotRef.current) {
          statsBotRef.current.textContent =
            `beats  ${telemetry.beats}   tentacles ${telemetry.tentacles}   light ${telemetry.lightFormatted} ph/s`;
        }
      }
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      simRef.current = null;
    };
  }, []);

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || !stageFrameRef.current) return;
    const rect = stageFrameRef.current.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / Math.max(1, rect.width);
    const ny = (e.clientY - rect.top) / Math.max(1, rect.height);
    pointerRef.current.active = true;
    pointerRef.current.tx = Math.max(0, Math.min(1, nx));
    pointerRef.current.ty = Math.max(0, Math.min(1, ny));
  };

  const onPointerLeave = () => {
    pointerRef.current.active = false;
    pointerRef.current.tx = 0.5;
    pointerRef.current.ty = 0.5;
  };

  const onCanvasClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!simRef.current || !stageFrameRef.current) return;
    const rect = stageFrameRef.current.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
    triggerJellyfishImpulse(simRef.current, nx, ny);
    dirtyRef.current = true;
  };

  return (
    <main className={styles.shell} aria-label="Jellyfish bloom ASCII studio">
      <div className={styles.utilityBar}>
        <button
          type="button"
          className={styles.utilBtn}
          onClick={triggerFlash}
          aria-label="生物発光の閃光波を発生させる"
        >
          <Zap size={13} aria-hidden="true" />
          <span>Flash</span>
        </button>

        <button
          type="button"
          className={styles.utilBtn}
          aria-pressed={paused}
          onClick={() => setPaused(prev => !prev)}
          aria-label={paused ? 'シミュレーションを再開する' : 'シミュレーションを一時停止する'}
        >
          {paused ? <Play size={13} aria-hidden="true" /> : <Pause size={13} aria-hidden="true" />}
          <span>{paused ? 'Play' : 'Pause'}</span>
        </button>

        <Link className={styles.backBtn} href="/">
          <ArrowLeft size={13} aria-hidden="true" />
          <span>トップに戻る</span>
        </Link>
      </div>

      <div
        ref={stageFrameRef}
        className={styles.stageFrame}
        onPointerMove={onPointerMove}
        onPointerLeave={onPointerLeave}
        onClick={onCanvasClick}
        role="region"
        aria-label="クリックするとクラゲが反応し発光するインタラクティブ領域"
      >
        <canvas ref={canvasRef} className={styles.canvas} />

        <header className={styles.telemetryHud}>
          <div className={styles.hudRowPrimary}>
            <span>jellyfish2.py</span>
            <span ref={timeTextRef} className={styles.hudBright}>
              t 00.00s
            </span>
          </div>
          <div className={styles.hudRowSecondary}>
            <span ref={statsTopRef}>depth  843.00 m   4.2 °C   jellies 9</span>
          </div>
          <div className={styles.hudRowSecondary}>
            <span ref={statsBotRef}>beats  0   tentacles 372   light 4.8e+11 ph/s</span>
          </div>
        </header>
      </div>
    </main>
  );
}
