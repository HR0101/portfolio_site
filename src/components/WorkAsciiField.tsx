'use client';

import { useEffect, useRef } from 'react';
import styles from './WorkAsciiField.module.css';

export interface WorkAsciiFieldProps {
  seed: string | number;
  accentIndex?: number;
  className?: string;
}

interface Particle {
  baseX: number;
  baseY: number;
  glyph: (typeof GLYPHS)[number];
  phase: number;
  speed: number;
  driftX: number;
  driftY: number;
  weight: number;
}

const GLYPHS = ['/', '+', '*', '='] as const;
const FRAME_INTERVAL_MS = 42; // ~24fps
const MOBILE_BREAKPOINT_PX = 768;
const MOBILE_MAX_OPACITY = 0.2;
const DESKTOP_DARK_MAX_OPACITY = 0.34;
const DESKTOP_LIGHT_MAX_OPACITY = 0.26;
const MAX_DPR = 1.5;
const MAX_CANVAS_EDGE_PX = 2048;
const STATIC_TIME_SEC = 1.2;

const DARK_PALETTE: ReadonlyArray<readonly [number, number, number]> = [
  [214, 232, 255],
  [200, 224, 252],
  [224, 238, 255],
];

const LIGHT_PALETTE: ReadonlyArray<readonly [number, number, number]> = [
  [24, 34, 48],
  [32, 42, 56],
  [20, 30, 44],
];

function hashSeed(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createPrng(seedValue: number): () => number {
  let a = seedValue >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildParticles(
  width: number,
  height: number,
  seed: string | number,
  accentIndex: number,
): Particle[] {
  if (width <= 0 || height <= 0) return [];

  const isMobile = width <= MOBILE_BREAKPOINT_PX;
  const rand = createPrng(hashSeed(`${String(seed)}:${accentIndex}`));

  const primaryCx = width * (isMobile ? 0.64 + rand() * 0.14 : 0.66 + rand() * 0.16);
  const primaryCy = height * (0.42 + rand() * 0.18);
  const secondaryCx = width * (isMobile ? 0.48 + rand() * 0.16 : 0.52 + rand() * 0.18);
  const secondaryCy = height * (0.36 + rand() * 0.28);

  const rx1 = Math.max(width * (isMobile ? 0.34 : 0.28), 110);
  const ry1 = Math.max(height * 0.38, 90);
  const rx2 = Math.max(width * (isMobile ? 0.26 : 0.22), 90);
  const ry2 = Math.max(height * 0.32, 80);

  const cellSize = width > 1600 ? 30 : isMobile ? 28 : 24;
  const cols = Math.floor(width / cellSize);
  const rows = Math.floor(height / cellSize);
  const offsetX = (width - cols * cellSize) * 0.5 + cellSize * 0.5;
  const offsetY = (height - rows * cellSize) * 0.5 + cellSize * 0.5;

  const waveFreqX = 0.012 + rand() * 0.008;
  const waveFreqY = 0.014 + rand() * 0.008;
  const wavePhase = rand() * Math.PI * 2;
  const maxParticles = isMobile ? 72 : 140;

  const candidates: Particle[] = [];

  for (let row = 0; row < rows; row += 1) {
    const y = offsetY + row * cellSize;
    for (let col = 0; col < cols; col += 1) {
      const x = offsetX + col * cellSize;
      const leftFade = Math.min(1, Math.max(0, (x / width - (isMobile ? 0.2 : 0.28)) / 0.24));
      if (leftFade <= 0.02) continue;

      const dx1 = (x - primaryCx) / rx1;
      const dy1 = (y - primaryCy) / ry1;
      const lobe1 = Math.exp(-(dx1 * dx1 + dy1 * dy1) * 1.45);

      const dx2 = (x - secondaryCx) / rx2;
      const dy2 = (y - secondaryCy) / ry2;
      const lobe2 = Math.exp(-(dx2 * dx2 + dy2 * dy2) * 1.75) * 0.72;

      const wave =
        0.5 +
        0.5 * Math.sin(x * waveFreqX + y * waveFreqY + wavePhase) * Math.cos(y * waveFreqY * 0.7);
      const density = Math.min(1, (lobe1 + lobe2) * (0.68 + wave * 0.32)) * leftFade;

      if (density < 0.24) continue;
      if (rand() > density * 0.92) continue;

      const glyphIdx = Math.min(
        GLYPHS.length - 1,
        Math.floor((density * 0.75 + rand() * 0.35) * GLYPHS.length),
      );

      candidates.push({
        baseX: x + (rand() - 0.5) * 4,
        baseY: y + (rand() - 0.5) * 4,
        glyph: GLYPHS[glyphIdx],
        phase: rand() * Math.PI * 2,
        speed: 0.32 + rand() * 0.42,
        driftX: (isMobile ? 1.8 : 2.8) + rand() * (isMobile ? 1.8 : 2.8),
        driftY: (isMobile ? 1.5 : 2.2) + rand() * (isMobile ? 1.5 : 2.4),
        weight: Math.min(1, Math.max(0.28, density)),
      });
    }
  }

  if (candidates.length <= maxParticles) return candidates;
  candidates.sort((a, b) => b.weight - a.weight);
  return candidates.slice(0, maxParticles);
}

// 背後の WebGL2 PuddleBackdrop を完全に透過させ，ctx.filter を使わず軽量な ASCII 粒子だけを添える
export function WorkAsciiField({
  seed,
  accentIndex = 0,
  className,
}: WorkAsciiFieldProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const root = document.documentElement;
    const motionQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let particles: Particle[] = [];
    let rafId: number | null = null;
    let lastFrameTime = 0;
    let startTime = 0;
    let isInView = true;
    let isTabVisible = typeof document !== 'undefined' ? !document.hidden : true;
    let isReducedMotion = motionQuery ? motionQuery.matches : false;
    let isMotionPaused = root.getAttribute('data-motion-paused') === 'true';
    let isDark = root.classList.contains('dark');
    let resizeTimer: ReturnType<typeof setTimeout> | null = null;

    const shouldAnimate = (): boolean =>
      isInView && isTabVisible && !isReducedMotion && !isMotionPaused && width > 0 && height > 0;

    const stopLoop = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const drawFrame = (elapsedSec: number) => {
      if (width <= 0 || height <= 0) return;
      ctx.clearRect(0, 0, width, height);
      if (particles.length === 0) return;

      const isMobile = width <= MOBILE_BREAKPOINT_PX;
      const palette = isDark ? DARK_PALETTE : LIGHT_PALETTE;
      const safeAccent = Math.abs(Math.trunc(accentIndex)) % palette.length;
      const [r, g, b] = palette[safeAccent];
      const maxOpacity = isMobile
        ? MOBILE_MAX_OPACITY
        : isDark
          ? DESKTOP_DARK_MAX_OPACITY
          : DESKTOP_LIGHT_MAX_OPACITY;

      const fontSize = isMobile ? 11 : 12;
      ctx.font = `500 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (let i = 0; i < particles.length; i += 1) {
        const p = particles[i];
        const angle = elapsedSec * p.speed + p.phase;
        const x = p.baseX + Math.sin(angle) * p.driftX;
        const y = p.baseY + Math.cos(angle * 0.82) * p.driftY;
        const shimmer = 0.72 + 0.28 * Math.sin(elapsedSec * p.speed * 1.15 + p.phase * 1.6);
        const alpha = Math.min(maxOpacity, p.weight * maxOpacity * shimmer);
        if (alpha < 0.015) continue;

        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
        ctx.fillText(p.glyph, x, y);
      }
    };

    const tick = (now: number) => {
      rafId = null;
      if (!shouldAnimate()) return;
      if (startTime === 0) startTime = now;
      if (now - lastFrameTime >= FRAME_INTERVAL_MS) {
        lastFrameTime = now;
        drawFrame((now - startTime) * 0.001);
      }
      rafId = requestAnimationFrame(tick);
    };

    const syncPlayback = (forceStaticDraw = false) => {
      if (shouldAnimate()) {
        if (rafId === null) {
          lastFrameTime = 0;
          rafId = requestAnimationFrame(tick);
        }
      } else {
        stopLoop();
        if (forceStaticDraw || isReducedMotion || isMotionPaused) {
          drawFrame(STATIC_TIME_SEC);
        }
      }
    };

    const syncSize = () => {
      const rect = canvas.getBoundingClientRect();
      const nextWidth = Math.max(0, Math.round(rect.width));
      const nextHeight = Math.max(0, Math.round(rect.height));
      if (nextWidth === 0 || nextHeight === 0) {
        width = 0;
        height = 0;
        stopLoop();
        return;
      }

      const rawDpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      const scaleLimit = Math.min(
        1,
        MAX_CANVAS_EDGE_PX / Math.max(nextWidth * rawDpr, nextHeight * rawDpr, 1),
      );
      const nextDpr = Math.max(1, rawDpr * scaleLimit);
      const pixelWidth = Math.max(1, Math.round(nextWidth * nextDpr));
      const pixelHeight = Math.max(1, Math.round(nextHeight * nextDpr));

      if (
        nextWidth === width &&
        nextHeight === height &&
        canvas.width === pixelWidth &&
        canvas.height === pixelHeight
      ) {
        return;
      }

      width = nextWidth;
      height = nextHeight;
      dpr = nextDpr;
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      particles = buildParticles(width, height, seed, accentIndex);
      drawFrame(STATIC_TIME_SEC);
      syncPlayback(false);
    };

    syncSize();

    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            if (resizeTimer !== null) clearTimeout(resizeTimer);
            resizeTimer = setTimeout(() => {
              resizeTimer = null;
              syncSize();
            }, 120);
          })
        : null;
    resizeObserver?.observe(canvas);

    const intersectionObserver =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              const entry = entries[0];
              isInView = entry ? entry.isIntersecting : true;
              syncPlayback(false);
            },
            { threshold: 0.01 },
          )
        : null;
    intersectionObserver?.observe(canvas);

    const mutationObserver =
      typeof MutationObserver !== 'undefined'
        ? new MutationObserver(() => {
            const nextDark = root.classList.contains('dark');
            const nextPaused = root.getAttribute('data-motion-paused') === 'true';
            const themeChanged = nextDark !== isDark;
            const pauseChanged = nextPaused !== isMotionPaused;
            isDark = nextDark;
            isMotionPaused = nextPaused;
            if (pauseChanged) syncPlayback(true);
            else if (themeChanged) drawFrame(STATIC_TIME_SEC);
          })
        : null;
    mutationObserver?.observe(root, {
      attributes: true,
      attributeFilter: ['class', 'data-motion-paused'],
    });

    const handleVisibilityChange = () => {
      isTabVisible = !document.hidden;
      syncPlayback(false);
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    const handleMotionChange = (event: MediaQueryListEvent) => {
      isReducedMotion = event.matches;
      syncPlayback(true);
    };
    motionQuery?.addEventListener('change', handleMotionChange);

    return () => {
      stopLoop();
      if (resizeTimer !== null) clearTimeout(resizeTimer);
      resizeObserver?.disconnect();
      intersectionObserver?.disconnect();
      mutationObserver?.disconnect();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      motionQuery?.removeEventListener('change', handleMotionChange);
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
