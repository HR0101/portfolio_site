"use client";

import { useEffect, useRef } from 'react';
import { FEATURES } from '../../../config/features';
import { subscribeToScroll } from '../../../lib/scrollObserver';
import {
  PUDDLE_FIXED_STEP_SEC,
  PUDDLE_MAX_SUBSTEPS,
  createPointerDrop,
  createRaindrop,
  getNextRaindropIntervalMs,
  getPuddleCanvasSize,
  getPuddleDeltaMs,
  getPuddleProfile,
  getPuddleSimSize,
  getPuddleTheme,
  nextPuddleRandom,
  shouldRenderPuddleFrame,
  type PuddleDrop,
} from '../../../lib/animations/puddle';
import { PuddleWebGLEngine, drawPuddleFallback2D } from './puddleEngine';
import styles from './PuddleBackdrop.module.css';

export interface PuddleBackdropProps {
  variant: 'band' | 'contact';
}

const VISIBILITY_THRESHOLD = 0.02;
const INITIAL_RAIN_SEED_BAND = 20261130;
const INITIAL_RAIN_SEED_CONTACT = 904217;

// 写真のようにリアルな水溜まりの背景（素の WebGL2・非対応時は Canvas 2D の静止 1 枚）．
// useCanvasLoop.ts の約束（画面内かつタブ表示中だけ描画・DPR と fps に上限・休止後の時間を消化しない・
// prefers-reduced-motion は静止 1 枚）に従い，スクロールは subscribeToScroll のみで監視する．
export function PuddleBackdrop({ variant }: PuddleBackdropProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!FEATURES.puddle) return;
    const host = hostRef.current;
    const canvas = canvasRef.current;
    if (!host || !canvas) return;

    const reducedMedia = matchMedia('(prefers-reduced-motion: reduce)');
    const coarseMedia = matchMedia('(pointer: coarse)');

    let disposed = false;
    let inView = false;
    let reduced = reducedMedia.matches;
    let isDark = document.documentElement.classList.contains('dark');
    let profile = getPuddleProfile(window.innerWidth, coarseMedia.matches);
    let cssWidth = 0;
    let cssHeight = 0;
    let scrollY = window.scrollY;
    let rectCache = canvas.getBoundingClientRect();

    let engine: PuddleWebGLEngine | null = PuddleWebGLEngine.create(canvas);
    let fallback2D = engine === null;

    let frameId = 0;
    let previousNow: number | null = null;
    let lastRenderNow: number | null = null;
    let elapsedSec = 0;
    let simAccumulatorSec = 0;
    let rainSeed = variant === 'band' ? INITIAL_RAIN_SEED_BAND : INITIAL_RAIN_SEED_CONTACT;
    let nextDropCountdownMs = 360;
    let pointerAccentCounter = 0;
    const pendingDrops: PuddleDrop[] = [];

    const drawStaticFrame = () => {
      if (cssWidth <= 0 || cssHeight <= 0) return;
      if (fallback2D || !engine) {
        drawPuddleFallback2D(canvas, cssWidth, cssHeight, profile.maxDpr, isDark, profile.compact);
        return;
      }
      engine.render(getPuddleTheme(isDark), elapsedSec, scrollY, true);
    };

    const syncSize = () => {
      rectCache = canvas.getBoundingClientRect();
      cssWidth = Math.max(0, Math.round(rectCache.width));
      cssHeight = Math.max(0, Math.round(rectCache.height));
      if (cssWidth <= 0 || cssHeight <= 0) return;

      profile = getPuddleProfile(window.innerWidth, coarseMedia.matches);
      const canvasSize = getPuddleCanvasSize(cssWidth, cssHeight, window.devicePixelRatio || 1, profile.maxDpr);

      if (fallback2D || !engine) {
        drawPuddleFallback2D(canvas, cssWidth, cssHeight, canvasSize.dpr, isDark, profile.compact);
        return;
      }

      const simSize = getPuddleSimSize(cssWidth, cssHeight, profile.simDivisor);
      const recreated = engine.resize(
        canvasSize.width,
        canvasSize.height,
        simSize.width,
        simSize.height,
        cssWidth,
        cssHeight,
      );
      if (recreated) {
        engine.seedAmbientRipples(profile.compact);
      }
      engine.render(getPuddleTheme(isDark), elapsedSec, scrollY, reduced);
    };

    const stopLoop = () => {
      if (frameId !== 0) {
        cancelAnimationFrame(frameId);
        frameId = 0;
      }
      previousNow = null;
      lastRenderNow = null;
      simAccumulatorSec = 0;
    };

    const tick = (now: number) => {
      if (disposed) return;
      frameId = requestAnimationFrame(tick);

      if (!shouldRenderPuddleFrame(now, lastRenderNow, profile.maxFps)) {
        return;
      }
      const deltaMs = getPuddleDeltaMs(now, previousNow);
      previousNow = now;
      lastRenderNow = now;

      if (!engine || cssWidth <= 0 || cssHeight <= 0) return;

      elapsedSec += deltaMs / 1000;

      // 自動の雨粒をまばらに落とす
      nextDropCountdownMs -= deltaMs;
      if (nextDropCountdownMs <= 0) {
        const rain = createRaindrop(rainSeed, profile.compact);
        pendingDrops.push(rain.drop);
        const intervalRand = nextPuddleRandom(rain.nextSeed);
        rainSeed = intervalRand.nextSeed;
        nextDropCountdownMs = getNextRaindropIntervalMs(intervalRand.value, profile.compact);
      }

      // 固定刻みで波の場を進める（最大 2 ステップまでに抑え，休止後の時間を一気に消化しない）
      simAccumulatorSec += deltaMs / 1000;
      let substeps = 0;
      while (simAccumulatorSec >= PUDDLE_FIXED_STEP_SEC && substeps < PUDDLE_MAX_SUBSTEPS) {
        engine.stepSimulation(pendingDrops);
        pendingDrops.length = 0;
        simAccumulatorSec -= PUDDLE_FIXED_STEP_SEC;
        substeps += 1;
      }
      if (substeps === PUDDLE_MAX_SUBSTEPS) {
        simAccumulatorSec = 0;
      }

      // クリック直後など，サブステップが回らなかったフレームでも波紋を即座に注入する
      if (pendingDrops.length > 0) {
        engine.stepSimulation(pendingDrops);
        pendingDrops.length = 0;
      }

      engine.render(getPuddleTheme(isDark), elapsedSec, scrollY, false);
    };

    const updatePlayback = () => {
      const shouldPlay = inView && !document.hidden && !reduced && !fallback2D && Boolean(engine);
      if (shouldPlay) {
        if (frameId === 0) {
          previousNow = null;
          lastRenderNow = null;
          frameId = requestAnimationFrame(tick);
        }
      } else {
        stopLoop();
        if (inView && (reduced || fallback2D)) {
          drawStaticFrame();
        }
      }
    };

    // クリック・タップ位置に波紋を出す（canvas 自体は pointer-events:none で下の操作を妨げない）
    const onPointerDown = (event: PointerEvent) => {
      if (!inView || reduced || fallback2D || document.hidden) return;
      if (event.button > 0) return;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const u = (event.clientX - rect.left) / rect.width;
      const v = 1 - (event.clientY - rect.top) / rect.height;
      const drop = createPointerDrop(u, v, pointerAccentCounter);
      if (!drop) return;
      pointerAccentCounter += 1;
      pendingDrops.push(drop);
    };

    // スクロール監視は subscribeToScroll に一本化する
    const unsubscribeScroll = subscribeToScroll(() => {
      scrollY = window.scrollY;
      rectCache = canvas.getBoundingClientRect();
      if (inView && (reduced || fallback2D)) {
        drawStaticFrame();
      }
    });

    const resizeObserver = new ResizeObserver(syncSize);
    resizeObserver.observe(canvas);

    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        inView = entries.some((entry) => entry.isIntersecting && entry.intersectionRatio >= VISIBILITY_THRESHOLD);
        if (inView) rectCache = canvas.getBoundingClientRect();
        updatePlayback();
      },
      { threshold: [0, VISIBILITY_THRESHOLD] },
    );
    intersectionObserver.observe(host);

    // テーマ切り替え（html.dark）へ即座に追従する
    const themeObserver = new MutationObserver(() => {
      const nextDark = document.documentElement.classList.contains('dark');
      if (nextDark === isDark) return;
      isDark = nextDark;
      if (reduced || fallback2D) {
        drawStaticFrame();
      } else if (engine && inView) {
        engine.render(getPuddleTheme(isDark), elapsedSec, scrollY, false);
      }
    });
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

    const onVisibilityChange = () => updatePlayback();
    const onMotionChange = () => {
      reduced = reducedMedia.matches;
      updatePlayback();
    };
    const onPointerMediaChange = () => syncSize();

    // WebGL コンテキスト喪失時は安全に 2D 静止画へ切り替える
    const onContextLost = (event: Event) => {
      event.preventDefault();
      stopLoop();
      engine = null;
      fallback2D = true;
      drawStaticFrame();
    };

    syncSize();
    updatePlayback();

    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    document.addEventListener('visibilitychange', onVisibilityChange);
    reducedMedia.addEventListener('change', onMotionChange);
    coarseMedia.addEventListener('change', onPointerMediaChange);
    canvas.addEventListener('webglcontextlost', onContextLost);

    return () => {
      disposed = true;
      stopLoop();
      unsubscribeScroll();
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      themeObserver.disconnect();
      window.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      reducedMedia.removeEventListener('change', onMotionChange);
      coarseMedia.removeEventListener('change', onPointerMediaChange);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      engine?.dispose();
    };
  }, [variant]);

  if (!FEATURES.puddle) return null;

  return (
    <div
      ref={hostRef}
      className={styles.host}
      data-puddle-variant={variant}
      data-testid={`puddle-backdrop-${variant}`}
      aria-hidden="true"
    >
      <canvas ref={canvasRef} className={styles.canvas} data-puddle-canvas={variant} />
    </div>
  );
}
