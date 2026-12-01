"use client";

import { useEffect, useRef } from 'react';
import { FEATURES } from '../../../config/features';
import { subscribeToScroll } from '../../../lib/scrollObserver';
import { getSharedPlanet } from '../../../lib/sharedPlanet';
import {
  PUDDLE_FIXED_STEP_SEC,
  PUDDLE_FULL_REVEAL_RADIUS,
  PUDDLE_IMPACT_FLASH_DURATION_MS,
  PUDDLE_IMPACT_RESET_THRESHOLD,
  PUDDLE_IMPACT_THRESHOLD,
  PUDDLE_MAX_SUBSTEPS,
  createImpactDrop,
  createPointerDrop,
  createRaindrop,
  getAlleyMoodAtScroll,
  getFooterBottomClipPx,
  getNextRaindropIntervalMs,
  getPuddleCanvasSize,
  getPuddleDeltaMs,
  getPuddleOriginFromFrame,
  getPuddleProfile,
  getPuddleRevealProgress,
  getPuddleRevealRadiusNorm,
  getPuddleSimSize,
  getPuddleTheme,
  nextPuddleRandom,
  shouldRenderPuddleFrame,
  type PuddleDrop,
  type PuddleSectionAnchors,
} from '../../../lib/animations/puddle';
import { PuddleWebGLEngine, drawPuddleFallback2D, type PuddleRenderExtras } from './puddleEngine';
import styles from './PuddleBackdrop.module.css';

export interface PuddleBackdropProps {
  variant: 'page' | 'band' | 'contact';
}

const VISIBILITY_THRESHOLD = 0.02;
const INITIAL_RAIN_SEED_PAGE = 20261201;
const INITIAL_RAIN_SEED_BAND = 20261130;
const INITIAL_RAIN_SEED_CONTACT = 904217;
// 波紋リング展開のホイール刻みを 60fps へ滑らかに慣らす時定数（ミリ秒）
const REVEAL_SMOOTH_TAU_MS = 45;
const REVEAL_SNAP_EPSILON = 0.002;
const POINTER_MIN_REVEAL_PROGRESS = 0.35;

// 写真のようにリアルな水溜まりの背景（素の WebGL2・非対応時は Canvas 2D の静止 1 枚）．
// variant="page" では Hero 直下〜Contact まで 1 本の固定 WebGL2 として動作し，
// 惑星の中心から落ちる一滴と波打ち際リングで Hero から滑らかに反転展開する．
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

    const isPage = variant === 'page';
    const reducedMedia = matchMedia('(prefers-reduced-motion: reduce)');
    const coarseMedia = matchMedia('(pointer: coarse)');

    let disposed = false;
    let inView = isPage;
    let reduced = reducedMedia.matches;
    let isDark = document.documentElement.classList.contains('dark');
    let profile = getPuddleProfile(window.innerWidth, coarseMedia.matches);
    let cssWidth = 0;
    let cssHeight = 0;
    let scrollY = window.scrollY;
    let rectCache = canvas.getBoundingClientRect();

    // ページ共通水溜まり用のアンカー・波紋展開状態
    let heroBottomPx = 1440;
    let sectionAnchors: PuddleSectionAnchors = {
      aboutTop: 2000,
      projectsTop: 4600,
      skillsTop: 8200,
      contactTop: 11200,
    };
    let targetReveal = isPage ? 0 : 1;
    let displayReveal = isPage ? 0 : 1;
    let revealOriginU = 0.78;
    let revealOriginV = 0.54;
    let impactFired = false;
    let impactFlashRemainingMs = 0;
    let footerClipPx = 0;

    let engine: PuddleWebGLEngine | null = PuddleWebGLEngine.create(canvas);
    let fallback2D = engine === null;

    let frameId = 0;
    let previousNow: number | null = null;
    let lastRenderNow: number | null = null;
    let elapsedSec = 0;
    let simAccumulatorSec = 0;
    let rainSeed =
      variant === 'page'
        ? INITIAL_RAIN_SEED_PAGE
        : variant === 'band'
          ? INITIAL_RAIN_SEED_BAND
          : INITIAL_RAIN_SEED_CONTACT;
    let nextDropCountdownMs = 360;
    let pointerAccentCounter = 0;
    const pendingDrops: PuddleDrop[] = [];

    const buildRenderExtras = (forStatic: boolean): PuddleRenderExtras => {
      const mood = getAlleyMoodAtScroll(scrollY, sectionAnchors, isDark);
      if (!isPage) {
        return { revealRadius: PUDDLE_FULL_REVEAL_RADIUS, mood };
      }
      if (forStatic) {
        return {
          revealRadius: targetReveal > 0.001 ? PUDDLE_FULL_REVEAL_RADIUS : 0,
          revealOriginU,
          revealOriginV,
          impactFlash: 0,
          mood,
        };
      }
      const aspect = cssWidth / Math.max(1, cssHeight);
      const revealRadius = getPuddleRevealRadiusNorm(displayReveal, revealOriginU, revealOriginV, aspect);
      const flashRatio = impactFlashRemainingMs / PUDDLE_IMPACT_FLASH_DURATION_MS;
      const impactFlash = flashRatio > 0 ? Math.pow(flashRatio, 1.6) : 0;
      return {
        revealRadius,
        revealOriginU,
        revealOriginV,
        impactFlash,
        mood,
      };
    };

    const syncHostPresentation = () => {
      if (!isPage) return;
      host.style.clipPath = footerClipPx > 0 ? `inset(0 0 ${footerClipPx}px 0)` : '';
      if (reduced || fallback2D) {
        host.style.opacity = footerClipPx >= cssHeight && cssHeight > 0 ? '0' : targetReveal.toFixed(3);
      } else {
        const active =
          (displayReveal > 0.001 || targetReveal > 0.001 || impactFlashRemainingMs > 0) &&
          (cssHeight <= 0 || footerClipPx < cssHeight);
        host.style.opacity = active ? '1' : '0';
      }
    };

    const measurePageAnchors = () => {
      if (!isPage) return;
      const sy = window.scrollY;
      const heroEl = document.getElementById('hero');
      const aboutEl = document.getElementById('about');
      const projectsEl = document.getElementById('projects');
      const skillsEl = document.getElementById('skills');
      const contactEl = document.getElementById('contact');
      if (heroEl) heroBottomPx = heroEl.getBoundingClientRect().bottom + sy;
      sectionAnchors = {
        aboutTop: aboutEl ? aboutEl.getBoundingClientRect().top + sy : sectionAnchors.aboutTop,
        projectsTop: projectsEl ? projectsEl.getBoundingClientRect().top + sy : sectionAnchors.projectsTop,
        skillsTop: skillsEl ? skillsEl.getBoundingClientRect().top + sy : sectionAnchors.skillsTop,
        contactTop: contactEl ? contactEl.getBoundingClientRect().top + sy : sectionAnchors.contactTop,
      };
    };

    const updatePageScrollState = (initial: boolean) => {
      scrollY = window.scrollY;
      if (!isPage) return;

      const footerEl = document.getElementById('footer');
      const footerTop = footerEl ? footerEl.getBoundingClientRect().top : null;
      footerClipPx = getFooterBottomClipPx(footerTop, cssHeight || window.innerHeight);

      const nextReveal = getPuddleRevealProgress(
        scrollY,
        heroBottomPx,
        sectionAnchors.aboutTop,
        cssHeight || window.innerHeight,
      );

      // 着水直前までは惑星のライブ座標を追尾し，着水後はその座標を波紋原点として固定する
      if (!impactFired || nextReveal <= PUDDLE_IMPACT_RESET_THRESHOLD) {
        const planetFrame = getSharedPlanet()?.getFrame() ?? null;
        const origin = getPuddleOriginFromFrame(
          planetFrame,
          cssWidth || window.innerWidth,
          cssHeight || window.innerHeight,
        );
        revealOriginU = origin.u;
        revealOriginV = origin.v;
      }

      if (initial) {
        targetReveal = nextReveal;
        displayReveal = nextReveal;
        impactFired = nextReveal >= PUDDLE_IMPACT_THRESHOLD;
      } else {
        targetReveal = nextReveal;
        if (reduced || fallback2D) {
          displayReveal = nextReveal;
        }
        if (!impactFired && nextReveal >= PUDDLE_IMPACT_THRESHOLD && nextReveal < 0.85) {
          impactFired = true;
          impactFlashRemainingMs = PUDDLE_IMPACT_FLASH_DURATION_MS;
          pendingDrops.push(createImpactDrop(revealOriginU, revealOriginV, 3));
        } else if (impactFired && nextReveal <= PUDDLE_IMPACT_RESET_THRESHOLD) {
          impactFired = false;
        }
      }

      inView =
        (targetReveal > 0.001 || displayReveal > 0.001 || impactFlashRemainingMs > 0) &&
        (cssHeight <= 0 || footerClipPx < cssHeight);
      syncHostPresentation();
    };

    const drawStaticFrame = () => {
      if (cssWidth <= 0 || cssHeight <= 0) return;
      if (isPage && targetReveal <= 0.001) return;
      if (fallback2D || !engine) {
        drawPuddleFallback2D(canvas, cssWidth, cssHeight, profile.maxDpr, isDark, profile.compact);
        return;
      }
      engine.render(getPuddleTheme(isDark), elapsedSec, scrollY, true, buildRenderExtras(true));
    };

    const syncSize = () => {
      rectCache = canvas.getBoundingClientRect();
      cssWidth = Math.max(0, Math.round(rectCache.width));
      cssHeight = Math.max(0, Math.round(rectCache.height));
      if (cssWidth <= 0 || cssHeight <= 0) return;

      measurePageAnchors();
      updatePageScrollState(false);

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
      if (!isPage || targetReveal > 0.001 || displayReveal > 0.001) {
        engine.render(getPuddleTheme(isDark), elapsedSec, scrollY, reduced, buildRenderExtras(reduced));
      }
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

      if (isPage) {
        if (impactFlashRemainingMs > 0) {
          impactFlashRemainingMs = Math.max(0, impactFlashRemainingMs - deltaMs);
        }
        const diff = targetReveal - displayReveal;
        if (Math.abs(diff) <= REVEAL_SNAP_EPSILON) {
          displayReveal = targetReveal;
        } else {
          const factor = deltaMs > 0 ? 1 - Math.exp(-deltaMs / REVEAL_SMOOTH_TAU_MS) : 0.25;
          displayReveal += diff * factor;
        }
        if (displayReveal <= 0.001 && targetReveal <= 0.001 && impactFlashRemainingMs <= 0) {
          displayReveal = 0;
          inView = false;
          syncHostPresentation();
          stopLoop();
          return;
        }
        syncHostPresentation();
      }

      // 自動の雨粒をまばらに落とす（水溜まりがある程度開いてから自然に降らせる．ライト／ダークで同一リズム）
      if (!isPage || displayReveal > 0.25) {
        nextDropCountdownMs -= deltaMs;
        if (nextDropCountdownMs <= 0) {
          const rain = createRaindrop(rainSeed, profile.compact);
          pendingDrops.push(rain.drop);
          const intervalRand = nextPuddleRandom(rain.nextSeed);
          rainSeed = intervalRand.nextSeed;
          nextDropCountdownMs = getNextRaindropIntervalMs(intervalRand.value, profile.compact);
        }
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

      // クリック直後や着水直後など，サブステップが回らなかったフレームでも波紋を即座に注入する
      if (pendingDrops.length > 0) {
        engine.stepSimulation(pendingDrops);
        pendingDrops.length = 0;
      }

      engine.render(getPuddleTheme(isDark), elapsedSec, scrollY, false, buildRenderExtras(false));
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
      if (isPage && displayReveal < POINTER_MIN_REVEAL_PROGRESS) return;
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
      if (isPage) {
        updatePageScrollState(false);
        updatePlayback();
      }
      if (inView && (reduced || fallback2D)) {
        drawStaticFrame();
      }
    });

    const resizeObserver = new ResizeObserver(syncSize);
    resizeObserver.observe(canvas);
    if (isPage) {
      resizeObserver.observe(document.body);
    }

    let intersectionObserver: IntersectionObserver | null = null;
    if (!isPage) {
      intersectionObserver = new IntersectionObserver(
        (entries) => {
          inView = entries.some((entry) => entry.isIntersecting && entry.intersectionRatio >= VISIBILITY_THRESHOLD);
          if (inView) rectCache = canvas.getBoundingClientRect();
          updatePlayback();
        },
        { threshold: [0, VISIBILITY_THRESHOLD] },
      );
      intersectionObserver.observe(host);
    }

    // テーマ切り替え（html.dark）へ即座に追従する
    const themeObserver = new MutationObserver(() => {
      const nextDark = document.documentElement.classList.contains('dark');
      if (nextDark === isDark) return;
      isDark = nextDark;
      if (reduced || fallback2D) {
        drawStaticFrame();
      } else if (engine && inView) {
        engine.render(getPuddleTheme(isDark), elapsedSec, scrollY, false, buildRenderExtras(false));
      }
    });
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

    const onVisibilityChange = () => updatePlayback();
    const onMotionChange = () => {
      reduced = reducedMedia.matches;
      if (reduced) {
        displayReveal = targetReveal;
        impactFlashRemainingMs = 0;
      }
      syncHostPresentation();
      updatePlayback();
    };
    const onPointerMediaChange = () => syncSize();

    // WebGL コンテキスト喪失時は安全に 2D 静止画へ切り替える
    const onContextLost = (event: Event) => {
      event.preventDefault();
      stopLoop();
      engine = null;
      fallback2D = true;
      syncHostPresentation();
      drawStaticFrame();
    };

    measurePageAnchors();
    updatePageScrollState(true);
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
      intersectionObserver?.disconnect();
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
      className={variant === 'page' ? styles.hostPage : styles.host}
      data-puddle-variant={variant}
      data-testid={`puddle-backdrop-${variant}`}
      aria-hidden="true"
    >
      <canvas ref={canvasRef} className={styles.canvas} data-puddle-canvas={variant} />
    </div>
  );
}
