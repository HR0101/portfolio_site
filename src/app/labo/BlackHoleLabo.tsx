"use client";

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Pause, Play, RotateCcw } from 'lucide-react';
import { useCanvasLoop, type CanvasFrame } from '../../hooks/useCanvasLoop';
import {
  ASCII_RAMP,
  buildColorRamp,
  clampBlackHoleParams,
  COLOR_STEPS,
  createRayCache,
  DEFAULT_BH_PARAMS,
  evaluateBlackHoleGrid,
  getGridDimensions,
  RING_GLYPHS,
  type BlackHolePaletteId,
  type BlackHoleParams,
  type RayCache,
} from '../../lib/laboBlackHole';
import styles from './labo.module.css';

interface AtlasCache {
  canvas: HTMLCanvasElement;
  cellW: number;
  cellH: number;
  tileW: number;
  tileH: number;
  dpr: number;
  palette: BlackHolePaletteId;
}

const PALETTES: ReadonlyArray<{ id: BlackHolePaletteId; label: string; aura: string }> = [
  { id: 'thermal', label: 'Thermal', aura: '#e86f1c' },
  { id: 'relativistic', label: 'Relativistic', aura: '#8ec8ff' },
  { id: 'monochrome', label: 'Mono', aura: '#c8d2e6' },
];

const GLYPHS_ALL = ASCII_RAMP + RING_GLYPHS.join('');

function buildGlyphAtlas(
  cellW: number,
  cellH: number,
  dpr: number,
  palette: BlackHolePaletteId,
): AtlasCache {
  const tileW = Math.max(4, Math.round(cellW * dpr));
  const tileH = Math.max(6, Math.round(cellH * dpr));
  const colors = buildColorRamp(palette, COLOR_STEPS);
  const canvas = document.createElement('canvas');
  canvas.width = GLYPHS_ALL.length * tileW;
  canvas.height = colors.length * tileH;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const fontPx = Math.max(7, Math.round(tileH * 0.86));
    ctx.font = `500 ${fontPx}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let c = 0; c < colors.length; c += 1) {
      ctx.fillStyle = colors[c];
      const y = (c + 0.5) * tileH;
      for (let g = 1; g < GLYPHS_ALL.length; g += 1) {
        ctx.fillText(GLYPHS_ALL[g], (g + 0.5) * tileW, y);
      }
    }
  }
  return { canvas, cellW, cellH, tileW, tileH, dpr, palette };
}

export function BlackHoleLabo() {
  const [paused, setPaused] = useState(false);
  const [palette, setPalette] = useState<BlackHolePaletteId>('thermal');
  const [inclinationDeg, setInclinationDeg] = useState(() => Math.round((DEFAULT_BH_PARAMS.inclination * 180) / Math.PI));
  const [spinVal, setSpinVal] = useState(DEFAULT_BH_PARAMS.spin);
  const [dragging, setDragging] = useState(false);

  const paletteRef = useRef<BlackHolePaletteId>(palette);
  paletteRef.current = palette;

  const targetRef = useRef<BlackHoleParams>({ ...DEFAULT_BH_PARAMS });
  const currentRef = useRef<BlackHoleParams>({ ...DEFAULT_BH_PARAMS });
  const hoverParallaxRef = useRef({ x: 0, y: 0 });
  const hoverCurRef = useRef({ x: 0, y: 0 });
  const dragStateRef = useRef<{ active: boolean; pointerId: number; lastX: number; lastY: number }>({
    active: false,
    pointerId: -1,
    lastX: 0,
    lastY: 0,
  });

  const atlasRef = useRef<AtlasCache | null>(null);
  const rayCacheRef = useRef<RayCache | null>(null);
  const buffersRef = useRef<{ glyphs: Uint8Array; colors: Uint8Array }>({
    glyphs: new Uint8Array(0),
    colors: new Uint8Array(0),
  });

  const fpsValueRef = useRef<HTMLElement | null>(null);
  const cellsValueRef = useRef<HTMLElement | null>(null);
  const incValueRef = useRef<HTMLElement | null>(null);
  const spinValueRef = useRef<HTMLElement | null>(null);
  const statsClockRef = useRef({ lastUpdate: 0, emaFps: 60 });

  const draw = useCallback((context: CanvasRenderingContext2D, frame: CanvasFrame) => {
    const follow = frame.deltaMs > 0 ? Math.min(1, frame.deltaMs * 0.011) : 1;
    const goal = targetRef.current;
    const cur = currentRef.current;
    const easeParam = (current: number, target: number) =>
      Math.abs(target - current) < 0.0008 ? target : current + (target - current) * follow;

    cur.inclination = easeParam(cur.inclination, goal.inclination);
    cur.roll = easeParam(cur.roll, goal.roll);
    cur.spin = easeParam(cur.spin, goal.spin);
    cur.doppler = easeParam(cur.doppler, goal.doppler);
    cur.zoom = easeParam(cur.zoom, goal.zoom);

    const hGoal = hoverParallaxRef.current;
    const hCur = hoverCurRef.current;
    hCur.x = Math.abs(hGoal.x - hCur.x) < 0.05 ? hGoal.x : hCur.x + (hGoal.x - hCur.x) * follow;
    hCur.y = Math.abs(hGoal.y - hCur.y) < 0.05 ? hGoal.y : hCur.y + (hGoal.y - hCur.y) * follow;

    context.fillStyle = '#040508';
    context.fillRect(0, 0, frame.width, frame.height);

    const grid = getGridDimensions(frame.width, frame.height);
    if (grid.cols === 0 || grid.rows === 0) return;

    const activePalette = paletteRef.current;
    const auraColor = PALETTES.find((item) => item.id === activePalette)?.aura ?? '#e86f1c';
    const auraRadius = Math.min(frame.width, frame.height) * 0.44;
    const auraX = frame.width * 0.5 + hCur.x;
    const auraY = frame.height * 0.5 + hCur.y;
    const aura = context.createRadialGradient(
      auraX,
      auraY,
      auraRadius * 0.14,
      auraX,
      auraY,
      auraRadius,
    );
    aura.addColorStop(0, `${auraColor}12`);
    aura.addColorStop(1, '#04050800');
    context.fillStyle = aura;
    context.fillRect(0, 0, frame.width, frame.height);

    const prevAtlas = atlasRef.current;
    if (
      !prevAtlas ||
      prevAtlas.palette !== activePalette ||
      Math.abs(prevAtlas.dpr - frame.dpr) > 0.01 ||
      Math.abs(prevAtlas.cellW - grid.cellW) > 0.25 ||
      Math.abs(prevAtlas.cellH - grid.cellH) > 0.25
    ) {
      atlasRef.current = buildGlyphAtlas(grid.cellW, grid.cellH, frame.dpr, activePalette);
    }
    const atlas = atlasRef.current;
    if (!atlas) return;

    const aspect = frame.width / Math.max(1, frame.height);
    const prevCache = rayCacheRef.current;
    if (
      !prevCache ||
      prevCache.cols !== grid.cols ||
      prevCache.rows !== grid.rows ||
      Math.abs(prevCache.aspect - aspect) > 0.002 ||
      Math.abs(prevCache.inclination - cur.inclination) > 0.0018 ||
      Math.abs(prevCache.roll - cur.roll) > 0.0018 ||
      Math.abs(prevCache.zoom - cur.zoom) > 0.01
    ) {
      rayCacheRef.current = createRayCache(grid.cols, grid.rows, aspect, cur.inclination, cur.roll, cur.zoom);
    }
    const cache = rayCacheRef.current;
    if (!cache) return;

    const total = cache.cols * cache.rows;
    if (buffersRef.current.glyphs.length !== total) {
      buffersRef.current = {
        glyphs: new Uint8Array(total),
        colors: new Uint8Array(total),
      };
    }

    const { glyphs, colors } = buffersRef.current;
    const metrics = evaluateBlackHoleGrid(
      cache,
      frame.timeMs * 0.001,
      cur.spin,
      cur.doppler,
      glyphs,
      colors,
      COLOR_STEPS,
    );

    const { tileW, tileH, canvas: atlasCanvas } = atlas;
    const { cols, rows, cellW, cellH } = grid;
    const ox = hCur.x;
    const oy = hCur.y;
    const prevSmoothing = context.imageSmoothingEnabled;
    context.imageSmoothingEnabled = false;
    for (let row = 0; row < rows; row += 1) {
      const dy = row * cellH + oy;
      const rowOffset = row * cols;
      for (let col = 0; col < cols; col += 1) {
        const idx = rowOffset + col;
        const g = glyphs[idx];
        if (g === 0) continue;
        context.drawImage(
          atlasCanvas,
          g * tileW,
          colors[idx] * tileH,
          tileW,
          tileH,
          col * cellW + ox,
          dy,
          cellW,
          cellH,
        );
      }
    }
    context.imageSmoothingEnabled = prevSmoothing;

    const clock = statsClockRef.current;
    if (frame.deltaMs > 0) {
      const instantFps = 1000 / frame.deltaMs;
      clock.emaFps = clock.emaFps * 0.85 + Math.min(120, instantFps) * 0.15;
    }
    if (frame.timeMs === 0 || Math.abs(frame.timeMs - clock.lastUpdate) >= 160) {
      clock.lastUpdate = frame.timeMs;
      if (fpsValueRef.current) fpsValueRef.current.textContent = `${Math.round(clock.emaFps)}`;
      if (cellsValueRef.current) cellsValueRef.current.textContent = `${metrics.activeCells}`;
      if (incValueRef.current) incValueRef.current.textContent = `${Math.round((cur.inclination * 180) / Math.PI)}°`;
      if (spinValueRef.current) spinValueRef.current.textContent = `${cur.spin.toFixed(1)}×`;
    }
  }, []);

  const { canvasRef, redraw } = useCanvasLoop({
    draw,
    paused,
    maxDpr: 2,
    maxFps: 60,
    reducedTimeMs: 4200,
  });

  useEffect(() => { redraw(); }, [palette, redraw]);

  const handleReset = useCallback(() => {
    targetRef.current = { ...DEFAULT_BH_PARAMS };
    hoverParallaxRef.current = { x: 0, y: 0 };
    setInclinationDeg(Math.round((DEFAULT_BH_PARAMS.inclination * 180) / Math.PI));
    setSpinVal(DEFAULT_BH_PARAMS.spin);
    redraw();
  }, [redraw]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (event.code === 'Space') {
        event.preventDefault();
        setPaused((prev) => !prev);
      } else if (event.key === 'r' || event.key === 'R') {
        handleReset();
      } else if (event.key === '1') {
        setPalette('thermal');
      } else if (event.key === '2') {
        setPalette('relativistic');
      } else if (event.key === '3') {
        setPalette('monochrome');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleReset]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      targetRef.current = clampBlackHoleParams({
        ...targetRef.current,
        zoom: targetRef.current.zoom + event.deltaY * 0.004,
      });
      redraw();
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, [canvasRef, redraw]);

  const onPointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    dragStateRef.current = {
      active: true,
      pointerId: event.pointerId,
      lastX: event.clientX,
      lastY: event.clientY,
    };
    setDragging(true);
  };

  const onPointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragStateRef.current;
    if (drag.active && drag.pointerId === event.pointerId) {
      const dx = event.clientX - drag.lastX;
      const dy = event.clientY - drag.lastY;
      drag.lastX = event.clientX;
      drag.lastY = event.clientY;
      const next = clampBlackHoleParams({
        ...targetRef.current,
        inclination: targetRef.current.inclination + dy * 0.0045,
        roll: targetRef.current.roll + dx * 0.004,
      });
      targetRef.current = next;
      setInclinationDeg(Math.round((next.inclination * 180) / Math.PI));
      if (paused) redraw();
      return;
    }

    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      const nx = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
      const ny = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
      hoverParallaxRef.current = {
        x: nx * 8,
        y: ny * 8,
      };
    }
  };

  const endDrag = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragStateRef.current.pointerId === event.pointerId) {
      dragStateRef.current.active = false;
      setDragging(false);
    }
  };

  const onPointerLeave = () => {
    hoverParallaxRef.current = { x: 0, y: 0 };
  };

  const onInclinationInput = (event: React.ChangeEvent<HTMLInputElement>) => {
    const deg = Number(event.target.value);
    setInclinationDeg(deg);
    targetRef.current = clampBlackHoleParams({
      ...targetRef.current,
      inclination: (deg * Math.PI) / 180,
    });
    redraw();
  };

  const onSpinInput = (event: React.ChangeEvent<HTMLInputElement>) => {
    const spin = Number(event.target.value);
    setSpinVal(spin);
    targetRef.current = clampBlackHoleParams({ ...targetRef.current, spin });
    redraw();
  };

  return (
    <section className={styles.stage} data-testid="labo-page" aria-label="Schwarzschild ASCII ブラックホール実験">
      <canvas
        ref={canvasRef}
        className={styles.canvas}
        data-dragging={dragging}
        aria-label="重力レンズで曲がる光の ASCII ブラックホール映像．ドラッグで傾きと回転角を操作できます．"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onPointerLeave={onPointerLeave}
      />

      <div className={styles.hud}>
        <header className={styles.topBar}>
          <Link href="/" className={styles.backLink}>
            <ArrowLeft size={15} aria-hidden="true" />
            Portfolio
          </Link>

          <div className={styles.titleGroup}>
            <span className={styles.kicker}>LABO / 01</span>
            <h1 className={styles.heading}>SCHWARZSCHILD ASCII</h1>
          </div>

          <div className={styles.telemetry} aria-live="off">
            <span>FPS <strong ref={fpsValueRef}>60</strong></span>
            <span>CELLS <strong ref={cellsValueRef}>0</strong></span>
            <span>INC <strong ref={incValueRef}>{inclinationDeg}°</strong></span>
            <span>SPIN <strong ref={spinValueRef}>{spinVal.toFixed(1)}×</strong></span>
          </div>
        </header>

        <div className={styles.dockWrap}>
          <div className={styles.dock} role="toolbar" aria-label="ブラックホール表示コントロール">
            <div className={styles.btnGroup}>
              <button
                type="button"
                className={styles.btn}
                onClick={() => setPaused((prev) => !prev)}
                aria-pressed={paused}
                aria-label={paused ? 'アニメーションを再生' : 'アニメーションを一時停止'}
              >
                {paused ? <Play size={14} aria-hidden="true" /> : <Pause size={14} aria-hidden="true" />}
                {paused ? 'Play' : 'Pause'}
              </button>
              <button
                type="button"
                className={styles.btn}
                onClick={handleReset}
                aria-label="視点を初期状態に戻す"
              >
                <RotateCcw size={14} aria-hidden="true" />
                Reset
              </button>
            </div>

            <div className={styles.btnGroup} role="group" aria-label="カラーパレット">
              {PALETTES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={styles.btn}
                  data-active={palette === item.id}
                  aria-pressed={palette === item.id}
                  onClick={() => setPalette(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className={styles.sliders}>
              <label className={styles.sliderLabel}>
                <span>傾き</span>
                <input
                  type="range"
                  className={styles.range}
                  min={5}
                  max={80}
                  step={1}
                  value={inclinationDeg}
                  aria-label="カメラの傾き角"
                  onChange={onInclinationInput}
                />
              </label>
              <label className={styles.sliderLabel}>
                <span>回転</span>
                <input
                  type="range"
                  className={styles.range}
                  min={0.2}
                  max={2.4}
                  step={0.1}
                  value={spinVal}
                  aria-label="円盤の回転速度"
                  onChange={onSpinInput}
                />
              </label>
            </div>
          </div>

          <p className={styles.hint}>ドラッグで視点回転 ・ スクロールで拡大縮小 ・ Space で一時停止 ・ R でリセット</p>
        </div>
      </div>
    </section>
  );
}
