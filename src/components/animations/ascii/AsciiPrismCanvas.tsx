"use client";

import { useEffect, useRef } from 'react';
import {
  ASCII_AURA_FADE_MS,
  ASCII_AURA_RADIUS_PX,
  ASCII_BREATH_DEPTH,
  ASCII_CELL_HEIGHT_PX,
  ASCII_CELL_WIDTH_PX,
  ASCII_DEFAULT_CHANGE_RATE,
  ASCII_GLYPHS,
  ASCII_SKIMMER_STEP_PX,
  computeNebulaLobes,
  computeSkimmerImpulses,
  createWaveField,
  evaluateBreath,
  evaluateCalmFactor,
  evaluateCloudDensity,
  getAsciiTheme,
  getAuraOpacity,
  injectSkimmerRipple,
  injectWaveRipple,
  isAsciiRippleAsleep,
  pickAsciiGlyphIndex,
  samplePrismColor,
  sampleWaveField,
  stepWaveField,
  type AsciiAccentId,
  type AsciiIdleMode,
  type AsciiThemeId,
  type CalmRect,
  type WaveField,
} from '../../../lib/animations/asciiRipple';
import { subscribeToScroll } from '../../../lib/scrollObserver';
import { createAsciiPrismEngine, type AsciiPrismEngine } from './asciiPrismEngine';
import { createHorizonAuroraEngine, type HorizonAuroraEngine } from './horizonAuroraEngine';

export interface AsciiPrismTelemetry {
  fps: number;
  stateLabel: 'ACTIVE' | 'AMBIENT' | 'SLEEP 0fps' | 'PAUSED' | 'REDUCED';
  cols: number;
  rows: number;
  waveEnergy: number;
  backend: 'WebGL2' | 'Canvas2D';
}

export interface AsciiPrismCanvasProps {
  theme: AsciiThemeId;
  accent: AsciiAccentId;
  idleMode?: AsciiIdleMode;
  showHorizon?: boolean;
  calmEnabled?: boolean;
  calmSelector?: string;
  calmScopeSelector?: string;
  baseOpacityScale?: number;
  auraRadiusPx?: number;
  waveStrength?: number;
  changeRate?: number;
  paused?: boolean;
  pulseTrigger?: number;
  initialRipple?: boolean;
  className?: string;
  onTelemetry?: (telemetry: AsciiPrismTelemetry) => void;
}

const TAP_MAX_MOVE_PX = 14;
const TAP_MAX_MS = 500;
const SURGE_DURATION_SEC = 1.05;
const INTERACTIVE_IGNORE_SELECTOR = '[data-ascii-ignore], button, a, input, select, textarea, label';

function measureCalmRects(host: HTMLElement, selector: string, scopeSelector?: string): CalmRect[] {
  const bounds = host.getBoundingClientRect();
  if (bounds.width <= 0 || bounds.height <= 0) return [];
  const scope = (scopeSelector ? host.closest(scopeSelector) : null) ?? host.parentElement ?? document;
  const elements = scope.querySelectorAll(selector);
  const rects: CalmRect[] = [];
  for (let i = 0; i < elements.length && rects.length < 8; i += 1) {
    const r = elements[i].getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) continue;
    if (r.bottom <= bounds.top - 48 || r.top >= bounds.bottom + 48) continue;
    rects.push({
      x: (r.left - bounds.left - 24) / bounds.width,
      y: (r.top - bounds.top - 12) / bounds.height,
      width: (r.width + 48) / bounds.width,
      height: (r.height + 24) / bounds.height,
    });
  }
  return rects;
}

// WebGL2 非対応環境向けの軽量 Canvas 2D フォールバック描画
function renderCanvas2DFallback(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  dpr: number,
  params: {
    timeSec: number;
    themeId: AsciiThemeId;
    accentId: AsciiAccentId;
    idleMode: AsciiIdleMode;
    calmEnabled: boolean;
    calmRects: readonly CalmRect[];
    baseOpacityScale: number;
    auraRadiusPx: number;
    auraOpacity: number;
    pointerX: number;
    pointerY: number;
    waveStrength: number;
    changeRate: number;
    waveField: WaveField;
  },
) {
  const theme = getAsciiTheme(params.themeId);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);

  const stepX = ASCII_CELL_WIDTH_PX * 2;
  const stepY = ASCII_CELL_HEIGHT_PX * 1.5;
  const cols = Math.ceil(width / stepX);
  const rows = Math.ceil(height / stepY);
  const lobes = computeNebulaLobes(params.timeSec, width, height, false);
  ctx.font = '500 10px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (let r = 0; r < rows; r += 1) {
    const py = (r + 0.5) * stepY;
    const ny = py / Math.max(1, height);
    for (let c = 0; c < cols; c += 1) {
      const px = (c + 0.5) * stepX;
      const nx = px / Math.max(1, width);
      const calm = params.calmEnabled ? evaluateCalmFactor(nx, ny, params.calmRects) : evaluateCalmFactor(nx, ny, []);
      const cloud = evaluateCloudDensity(px, py, params.timeSec);
      const breath = 1 - ASCII_BREATH_DEPTH * (1 - evaluateBreath(c, r, params.timeSec));

      let nebBoost = 0;
      for (let i = 0; i < 3; i += 1) {
        const d = Math.hypot(px - lobes[i].x, py - lobes[i].y);
        if (d < lobes[i].radius) {
          const u = 1 - d / lobes[i].radius;
          nebBoost += u * u * (3 - 2 * u) * lobes[i].strength;
        }
      }

      const wave = sampleWaveField(params.waveField, nx, ny);
      const waveEnergy = Math.min(1.2, (Math.abs(wave.height) + Math.hypot(wave.gradX, wave.gradY) * 18) * params.waveStrength);
      const dist = Math.hypot(px - params.pointerX, py - params.pointerY);
      const aura = dist < params.auraRadiusPx
        ? Math.pow(1 - dist / params.auraRadiusPx, 1.5) * params.auraOpacity
        : 0;

      const idleAlpha = params.idleMode === 'wake-only'
        ? 0
        : theme.baseAlpha * params.baseOpacityScale * cloud * breath * (1 + Math.min(1, nebBoost) * 0.65);
      const active = Math.min(1, waveEnergy * 0.88 + aura * 0.72);
      const alpha = Math.min(0.95, (idleAlpha + active * 0.85) * calm);
      if (alpha < 0.015) continue;

      const glyph = ASCII_GLYPHS[pickAsciiGlyphIndex(c, r, params.timeSec, params.changeRate)];
      if (active > 0.08) {
        const phase = aura > waveEnergy
          ? Math.atan2(py - params.pointerY, px - params.pointerX) / (Math.PI * 2) + params.timeSec * 0.08
          : Math.atan2(wave.gradY, wave.gradX) / (Math.PI * 2) + wave.height * 0.48;
        const [cr, cg, cb] = samplePrismColor(params.accentId, theme.isDark, phase);
        ctx.fillStyle = `rgba(${Math.round(cr * 255)}, ${Math.round(cg * 255)}, ${Math.round(cb * 255)}, ${alpha.toFixed(3)})`;
      } else {
        ctx.globalAlpha = alpha;
        ctx.fillStyle = theme.baseHex;
      }
      ctx.fillText(glyph, px, py);
      ctx.globalAlpha = 1;
    }
  }
}

export function AsciiPrismCanvas({
  theme,
  accent,
  idleMode = 'ambient',
  showHorizon = true,
  calmEnabled = true,
  calmSelector = '[data-ascii-calm]',
  calmScopeSelector,
  baseOpacityScale = 1,
  auraRadiusPx = ASCII_AURA_RADIUS_PX,
  waveStrength = 1,
  changeRate = ASCII_DEFAULT_CHANGE_RATE,
  paused = false,
  pulseTrigger = 0,
  initialRipple = false,
  className,
  onTelemetry,
}: AsciiPrismCanvasProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const horizonCanvasRef = useRef<HTMLCanvasElement>(null);
  const glyphCanvasRef = useRef<HTMLCanvasElement>(null);

  const propsRef = useRef({
    theme,
    accent,
    idleMode,
    showHorizon,
    calmEnabled,
    calmSelector,
    calmScopeSelector,
    baseOpacityScale,
    auraRadiusPx,
    waveStrength,
    changeRate,
    paused,
    onTelemetry,
  });
  propsRef.current = {
    theme,
    accent,
    idleMode,
    showHorizon,
    calmEnabled,
    calmSelector,
    calmScopeSelector,
    baseOpacityScale,
    auraRadiusPx,
    waveStrength,
    changeRate,
    paused,
    onTelemetry,
  };

  const wakeRef = useRef<() => void>(() => {});
  const triggerSurgeRef = useRef<() => void>(() => {});
  const waveFieldRef = useRef<WaveField | null>(null);
  const firstPulseRef = useRef(true);
  const initialRippleRef = useRef(initialRipple);

  useEffect(() => {
    if (firstPulseRef.current) {
      firstPulseRef.current = false;
      return;
    }
    const field = waveFieldRef.current;
    if (!field) return;
    const rx = 0.28 + ((pulseTrigger * 0.37) % 0.44);
    const ry = 0.3 + ((pulseTrigger * 0.29) % 0.4);
    injectWaveRipple(field, rx, ry, 1.35, 1.25);
    triggerSurgeRef.current();
    wakeRef.current();
  }, [pulseTrigger]);

  useEffect(() => {
    wakeRef.current();
  }, [theme, accent, idleMode, showHorizon, calmEnabled, baseOpacityScale, auraRadiusPx, waveStrength, changeRate, paused]);

  useEffect(() => {
    const host = hostRef.current;
    const horizonCanvas = horizonCanvasRef.current;
    const glyphCanvas = glyphCanvasRef.current;
    if (!host || !horizonCanvas || !glyphCanvas) return;

    let horizonEngine: HorizonAuroraEngine | null = propsRef.current.showHorizon
      ? createHorizonAuroraEngine(horizonCanvas)
      : null;
    let glyphEngine: AsciiPrismEngine | null = createAsciiPrismEngine(glyphCanvas);
    let fallbackCtx: CanvasRenderingContext2D | null = null;
    if (!glyphEngine) {
      fallbackCtx = glyphCanvas.getContext('2d');
    }
    const backend: 'WebGL2' | 'Canvas2D' = glyphEngine ? 'WebGL2' : 'Canvas2D';

    let width = Math.max(1, host.clientWidth || window.innerWidth);
    let height = Math.max(1, host.clientHeight || window.innerHeight);
    let dpr = Math.min(2, window.devicePixelRatio || 1);
    let waveField = createWaveField(width, height);
    waveFieldRef.current = waveField;
    let calmRects: CalmRect[] = measureCalmRects(
      host,
      propsRef.current.calmSelector,
      propsRef.current.calmScopeSelector,
    );

    const resizeTargets = () => {
      const rect = host.getBoundingClientRect();
      width = Math.max(1, Math.round(rect.width || window.innerWidth));
      height = Math.max(1, Math.round(rect.height || window.innerHeight));
      dpr = Math.min(2, window.devicePixelRatio || 1);
      waveField = createWaveField(width, height);
      waveFieldRef.current = waveField;

      horizonEngine?.resize(width, height, dpr);
      if (glyphEngine) {
        glyphEngine.resize(waveField.cols, waveField.rows, dpr);
      } else if (fallbackCtx) {
        glyphCanvas.width = Math.max(1, Math.round(width * dpr));
        glyphCanvas.height = Math.max(1, Math.round(height * dpr));
        glyphCanvas.style.width = `${width}px`;
        glyphCanvas.style.height = `${height}px`;
      }
      calmRects = measureCalmRects(
        host,
        propsRef.current.calmSelector,
        propsRef.current.calmScopeSelector,
      );
    };
    resizeTargets();

    if (initialRippleRef.current) {
      injectWaveRipple(waveField, 0.5, 0.55, 1.0, 1.15);
    }

    const reducedMotionMedia = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reducedMotion = reducedMotionMedia.matches;
    let inView = true;
    let rafId = 0;
    let lastRafMs = 0;
    let lastDrawMs = 0;
    let simTimeSec = 0;
    let pointerX = width * 0.5;
    let pointerY = height * 0.45;
    let lastPointerMoveMs = Number.NEGATIVE_INFINITY;
    let lastMoveSampleMs = 0;
    let prevPointerX = pointerX;
    let prevPointerY = pointerY;
    let skimmerCarryPx = 0;
    let surgeAgeSec = -1;
    let emaFps = 60;
    let lastTelemetryMs = 0;

    triggerSurgeRef.current = () => {
      surgeAgeSec = 0;
    };

    const emitTelemetry = (nowMs: number, stateLabel: AsciiPrismTelemetry['stateLabel'], fps: number) => {
      if (nowMs - lastTelemetryMs < 140 && stateLabel !== 'SLEEP 0fps' && stateLabel !== 'PAUSED' && stateLabel !== 'REDUCED') {
        return;
      }
      lastTelemetryMs = nowMs;
      propsRef.current.onTelemetry?.({
        fps,
        stateLabel,
        cols: waveField.cols,
        rows: waveField.rows,
        waveEnergy: waveField.energy,
        backend,
      });
    };

    const drawFrame = (nowMs: number, dtSec: number) => {
      const p = propsRef.current;
      const auraOpacity = reducedMotion ? 0 : getAuraOpacity(nowMs, lastPointerMoveMs, ASCII_AURA_FADE_MS);
      const surgeVal =
        surgeAgeSec >= 0 && surgeAgeSec < SURGE_DURATION_SEC
          ? Math.max(0.002, surgeAgeSec / SURGE_DURATION_SEC)
          : 0;

      if (horizonEngine) {
        if (p.showHorizon && (p.idleMode === 'ambient' || waveField.energy >= 0.004 || auraOpacity > 0.001 || surgeVal > 0)) {
          const presence = p.idleMode === 'wake-only'
            ? Math.min(1, Math.max(waveField.energy * 0.9, auraOpacity * 0.6, surgeVal > 0 ? 0.9 : 0))
            : Math.min(1, p.baseOpacityScale * 0.95);
          horizonEngine.render({
            timeSec: simTimeSec,
            themeId: p.theme,
            accentId: p.accent,
            presence,
            surge: surgeVal,
            prism: p.accent === 'mono' ? 0.25 : 0.72,
          });
        } else {
          horizonEngine.clear();
        }
      }

      if (glyphEngine) {
        glyphEngine.render({
          timeSec: simTimeSec,
          themeId: p.theme,
          accentId: p.accent,
          idleMode: p.idleMode,
          calmEnabled: p.calmEnabled,
          calmRects,
          baseOpacityScale: p.baseOpacityScale,
          auraRadiusPx: p.auraRadiusPx,
          auraOpacity,
          pointerX,
          pointerY,
          waveStrength: p.waveStrength,
          changeRate: p.changeRate,
          waveField,
        });
      } else if (fallbackCtx) {
        renderCanvas2DFallback(fallbackCtx, width, height, dpr, {
          timeSec: simTimeSec,
          themeId: p.theme,
          accentId: p.accent,
          idleMode: p.idleMode,
          calmEnabled: p.calmEnabled,
          calmRects,
          baseOpacityScale: p.baseOpacityScale,
          auraRadiusPx: p.auraRadiusPx,
          auraOpacity,
          pointerX,
          pointerY,
          waveStrength: p.waveStrength,
          changeRate: p.changeRate,
          waveField,
        });
      }

      if (dtSec > 0) {
        const instantFps = Math.min(120, 1 / dtSec);
        emaFps = emaFps * 0.85 + instantFps * 0.15;
      }
    };

    const stopLoop = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const tick = (nowMs: number) => {
      rafId = 0;
      const p = propsRef.current;
      if (!inView || document.hidden || p.paused || reducedMotion) {
        const label = reducedMotion ? 'REDUCED' : p.paused ? 'PAUSED' : 'SLEEP 0fps';
        drawFrame(nowMs, 0);
        emitTelemetry(nowMs, label, 0);
        return;
      }

      const auraOpacity = getAuraOpacity(nowMs, lastPointerMoveMs, ASCII_AURA_FADE_MS);
      const hasSurge = surgeAgeSec >= 0 && surgeAgeSec < SURGE_DURATION_SEC;
      const isActive = waveField.energy >= 0.004 || auraOpacity > 0.001 || hasSurge;
      const targetIntervalMs = isActive ? 1000 / 60 : 1000 / 28;

      if (lastDrawMs > 0 && nowMs - lastDrawMs < targetIntervalMs - 1) {
        rafId = requestAnimationFrame(tick);
        return;
      }

      const rawDt = lastRafMs > 0 ? Math.min(0.05, Math.max(0.001, (nowMs - lastRafMs) / 1000)) : 1 / 60;
      lastRafMs = nowMs;
      lastDrawMs = nowMs;

      simTimeSec += rawDt;
      if (surgeAgeSec >= 0) {
        surgeAgeSec += rawDt;
        if (surgeAgeSec >= SURGE_DURATION_SEC) surgeAgeSec = -1;
      }

      stepWaveField(waveField, rawDt);
      drawFrame(nowMs, rawDt);

      const asleep = isAsciiRippleAsleep({
        idleMode: p.idleMode,
        waveEnergy: waveField.energy,
        auraOpacity,
        reducedMotion,
      }) && surgeAgeSec < 0;

      if (asleep) {
        emitTelemetry(nowMs, 'SLEEP 0fps', 0);
        return;
      }

      emitTelemetry(nowMs, isActive ? 'ACTIVE' : 'AMBIENT', Math.round(emaFps));
      rafId = requestAnimationFrame(tick);
    };

    const wake = () => {
      if (!inView || document.hidden) return;
      const nowMs = performance.now();
      calmRects = measureCalmRects(
        host,
        propsRef.current.calmSelector,
        propsRef.current.calmScopeSelector,
      );
      if (reducedMotion || propsRef.current.paused) {
        stopLoop();
        drawFrame(nowMs, 0);
        emitTelemetry(nowMs, reducedMotion ? 'REDUCED' : 'PAUSED', 0);
        return;
      }
      if (!rafId) {
        lastRafMs = nowMs;
        rafId = requestAnimationFrame(tick);
      }
    };
    wakeRef.current = wake;

    const toHostCoords = (clientX: number, clientY: number) => {
      const rect = host.getBoundingClientRect();
      return {
        x: clientX - rect.left,
        y: clientY - rect.top,
      };
    };

    const controller = new AbortController();
    const { signal } = controller;

    let touchDown: { x: number; y: number; timeMs: number } | null = null;

    const isInsideHost = (pos: { x: number; y: number }) =>
      pos.x >= 0 && pos.y >= 0 && pos.x <= width && pos.y <= height;

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' || reducedMotion || !inView) return;
      const pos = toHostCoords(event.clientX, event.clientY);
      if (!isInsideHost(pos)) {
        skimmerCarryPx = 0;
        lastMoveSampleMs = 0;
        return;
      }
      const nowMs = performance.now();
      const dtSec = lastMoveSampleMs > 0 ? Math.max(0.004, (nowMs - lastMoveSampleMs) / 1000) : 1 / 60;

      if (lastMoveSampleMs > 0) {
        const dist = Math.hypot(pos.x - prevPointerX, pos.y - prevPointerY);
        const impulses = computeSkimmerImpulses(
          { x: prevPointerX, y: prevPointerY },
          pos,
          width,
          height,
          dtSec,
        );
        if (impulses.length > 0) {
          skimmerCarryPx += dist;
          if (skimmerCarryPx >= ASCII_SKIMMER_STEP_PX) {
            skimmerCarryPx = Math.min(20, skimmerCarryPx - ASCII_SKIMMER_STEP_PX);
            for (let i = 0; i < impulses.length; i += 1) {
              const imp = impulses[i];
              injectSkimmerRipple(waveField, imp.nx, imp.ny, imp.speedNorm);
            }
          }
        } else {
          skimmerCarryPx *= 0.85;
        }
      }

      prevPointerX = pos.x;
      prevPointerY = pos.y;
      pointerX = pos.x;
      pointerY = pos.y;
      lastPointerMoveMs = nowMs;
      lastMoveSampleMs = nowMs;
      wake();
    };

    const onPointerDown = (event: PointerEvent) => {
      if (reducedMotion || !inView) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target && target.closest(INTERACTIVE_IGNORE_SELECTOR)) return;

      const pos = toHostCoords(event.clientX, event.clientY);
      if (!isInsideHost(pos)) return;
      if (event.pointerType === 'mouse') {
        if (event.button !== 0) return;
        pointerX = pos.x;
        pointerY = pos.y;
        lastPointerMoveMs = performance.now();
        injectWaveRipple(waveField, pos.x / Math.max(1, width), pos.y / Math.max(1, height), 1.15, 1.0);
        surgeAgeSec = 0;
        wake();
      } else {
        touchDown = { x: pos.x, y: pos.y, timeMs: performance.now() };
      }
    };

    const onPointerUp = (event: PointerEvent) => {
      if (event.pointerType === 'mouse' || !touchDown || reducedMotion || !inView) return;
      const pos = toHostCoords(event.clientX, event.clientY);
      const nowMs = performance.now();
      const dist = Math.hypot(pos.x - touchDown.x, pos.y - touchDown.y);
      const elapsed = nowMs - touchDown.timeMs;
      touchDown = null;
      if (!isInsideHost(pos)) return;
      if (dist <= TAP_MAX_MOVE_PX && elapsed <= TAP_MAX_MS) {
        pointerX = pos.x;
        pointerY = pos.y;
        lastPointerMoveMs = nowMs;
        injectWaveRipple(waveField, pos.x / Math.max(1, width), pos.y / Math.max(1, height), 1.15, 1.0);
        surgeAgeSec = 0;
        wake();
      }
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true, signal });
    window.addEventListener('pointerdown', onPointerDown, { passive: true, signal });
    window.addEventListener('pointerup', onPointerUp, { passive: true, signal });
    window.addEventListener('resize', () => {
      resizeTargets();
      wake();
    }, { passive: true, signal });

    const resizeObserver = new ResizeObserver(() => {
      resizeTargets();
      wake();
    });
    resizeObserver.observe(host);

    const intersection = new IntersectionObserver(
      (entries) => {
        inView = entries.some((entry) => entry.isIntersecting);
        if (inView) {
          wake();
        } else {
          stopLoop();
        }
      },
      { threshold: [0, 0.05] },
    );
    intersection.observe(host);

    const onVisibilityChange = () => {
      if (!document.hidden) {
        lastRafMs = performance.now();
        wake();
      } else {
        stopLoop();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange, { signal });

    const onMotionChange = () => {
      reducedMotion = reducedMotionMedia.matches;
      wake();
    };
    reducedMotionMedia.addEventListener('change', onMotionChange, { signal });

    const unsubscribeScroll = subscribeToScroll(() => {
      if (!inView || document.hidden) return;
      calmRects = measureCalmRects(
        host,
        propsRef.current.calmSelector,
        propsRef.current.calmScopeSelector,
      );
      if (reducedMotion || propsRef.current.paused || !rafId) {
        drawFrame(performance.now(), 0);
      }
    });

    wake();

    return () => {
      stopLoop();
      controller.abort();
      unsubscribeScroll();
      resizeObserver.disconnect();
      intersection.disconnect();
      horizonEngine?.destroy();
      glyphEngine?.destroy();
      horizonEngine = null;
      glyphEngine = null;
    };
  }, []);

  return (
    <div ref={hostRef} className={className} aria-hidden="true">
      <canvas
        ref={horizonCanvasRef}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
      />
      <canvas
        ref={glyphCanvasRef}
        style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
      />
    </div>
  );
}
