"use client";

import { useEffect, useRef } from 'react';
import { FEATURES } from '../../../config/features';
import { subscribeToScroll } from '../../../lib/scrollObserver';
import { getWorldTime, subscribeWorldTime } from '../../../lib/world/worldClock';
import {
  PUDDLE_FIXED_STEP_SEC,
  PUDDLE_FULL_REVEAL_RADIUS,
  PUDDLE_HORIZON_OFFSET_PX,
  PUDDLE_MAX_SUBSTEPS,
  createPointerDrop,
  createRaindrop,
  getAlleyMoodAtScroll,
  getFooterBottomClipPx,
  getNextRaindropIntervalMs,
  getPuddleCanvasSize,
  getPuddleDeltaMs,
  getPuddleProfile,
  getPuddleRevealProgress,
  getPuddleHorizon,
  getPuddleTimeLook,
  getPuddleSimSize,
  getPuddleTheme,
  nextPuddleRandom,
  shouldRenderPuddleFrame,
  type PuddleDrop,
  type PuddleHorizon,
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
const POINTER_MIN_REVEAL_PROGRESS = 0.35;
// 空の弧の円が見つからないとき（Hero のないページ）の水面
const HORIZON_FALLBACK: PuddleHorizon = { state: 'full', centerU: 0.5, centerV: 1, radius: 0 };

// 写真のようにリアルな水溜まりの背景（素の WebGL2・非対応時は Canvas 2D の静止 1 枚）．
// variant="page" では Hero 直下〜Contact まで 1 本の固定 WebGL2 として動作し，
// Hero の空の弧と同じ中心の円の外側として，スクロールに合わせて画面の下から水面が満ちてくる．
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
    // 空の弧の円（文書の座標）．Hero の .skyBridge から測る（data-sky-bridge）
    let skyCircle: { centerX: number; centerTopDoc: number; radius: number } | null = null;
    let horizon: PuddleHorizon = HORIZON_FALLBACK;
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

    // 日本の今の時刻（フッターの時計で試している時間帯を含む）で，空の色・明かり・雨を変える
    let timeLook = getPuddleTimeLook(getWorldTime().weights);

    const buildRenderExtras = (forStatic: boolean): PuddleRenderExtras => {
      const mood = getAlleyMoodAtScroll(scrollY, sectionAnchors, isDark);
      if (!isPage) {
        return { revealRadius: PUDDLE_FULL_REVEAL_RADIUS, mood, timeLook };
      }
      if (forStatic) {
        return { revealRadius: targetReveal > 0.001 ? PUDDLE_FULL_REVEAL_RADIUS : 0, mood, timeLook };
      }
      if (horizon.state !== 'partial') {
        return { revealRadius: horizon.state === 'full' ? PUDDLE_FULL_REVEAL_RADIUS : 0, mood, timeLook };
      }
      // 空の弧と同じ中心の円の外側を水面にする
      return {
        revealRadius: horizon.radius,
        revealOriginU: horizon.centerU,
        revealOriginV: horizon.centerV,
        revealOutside: true,
        mood,
        timeLook,
      };
    };

    const syncHostPresentation = () => {
      if (!isPage) return;
      host.style.clipPath = footerClipPx > 0 ? `inset(0 0 ${footerClipPx}px 0)` : '';
      if (reduced || fallback2D) {
        host.style.opacity = footerClipPx >= cssHeight && cssHeight > 0 ? '0' : targetReveal.toFixed(3);
      } else {
        const active = horizon.state !== 'none' && (cssHeight <= 0 || footerClipPx < cssHeight);
        host.style.opacity = active ? '1' : '0';
      }
    };

    // Hero の空の弧の円を測る：中心はヒーローの上端の中央（帯の上端から --stage-h だけ上），半径は --sky-r0．
    // CSS の calc（hypot を含む）をそのまま解かせるため，帯の中へ見えない測り棒を置いて幅と高さを読む
    const measureSkyCircle = (sy: number) => {
      const bridge = document.querySelector<HTMLElement>('[data-sky-bridge]');
      if (!bridge) return null;
      const probe = document.createElement('div');
      probe.style.cssText = 'position:absolute;top:0;left:0;visibility:hidden;pointer-events:none;width:var(--sky-r0);height:var(--stage-h)';
      bridge.appendChild(probe);
      const radius = probe.offsetWidth;
      const stageHeight = probe.offsetHeight;
      probe.remove();
      if (radius <= 0 || stageHeight <= 0) return null;
      const rect = bridge.getBoundingClientRect();
      return { centerX: rect.left + rect.width / 2, centerTopDoc: rect.top + sy - stageHeight, radius };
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
      skyCircle = measureSkyCircle(sy);
      sectionAnchors = {
        aboutTop: aboutEl ? aboutEl.getBoundingClientRect().top + sy : sectionAnchors.aboutTop,
        projectsTop: projectsEl ? projectsEl.getBoundingClientRect().top + sy : sectionAnchors.projectsTop,
        skillsTop: skillsEl ? skillsEl.getBoundingClientRect().top + sy : sectionAnchors.skillsTop,
        contactTop: contactEl ? contactEl.getBoundingClientRect().top + sy : sectionAnchors.contactTop,
      };
    };

    const updatePageScrollState = () => {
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

      // 進み具合は，雨の降り始め・押した波紋・静止表示の濃さにだけ使う（水面の縁はスクロールに 1:1）
      targetReveal = nextReveal;
      displayReveal = nextReveal;

      const viewportWidth = cssWidth || window.innerWidth;
      const viewportHeight = cssHeight || window.innerHeight;
      horizon = skyCircle
        ? getPuddleHorizon(
            skyCircle.centerX,
            skyCircle.centerTopDoc - scrollY,
            skyCircle.radius + PUDDLE_HORIZON_OFFSET_PX,
            viewportWidth,
            viewportHeight,
          )
        : nextReveal > 0.001
          ? HORIZON_FALLBACK
          : { ...HORIZON_FALLBACK, state: 'none' };

      inView = horizon.state !== 'none' && (cssHeight <= 0 || footerClipPx < cssHeight);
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
      updatePageScrollState();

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
      timeLook = getPuddleTimeLook(getWorldTime(now).weights);

      if (isPage) {
        if (horizon.state === 'none') {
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
          // 雨の多さは時間帯で変わる（間隔を倍率の逆数倍にする）
          nextDropCountdownMs = getNextRaindropIntervalMs(intervalRand.value, profile.compact) / timeLook.rain;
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

      // クリック直後など，サブステップが回らなかったフレームでも波紋を即座に注入する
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
        updatePageScrollState();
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

    // 時計で時間帯を試したとき：動きを減らす設定や 2D の静止表示は，その場で描き直す
    const unsubscribeWorldTime = subscribeWorldTime(() => {
      timeLook = getPuddleTimeLook(getWorldTime().weights);
      if (inView && (reduced || fallback2D)) drawStaticFrame();
    });

    const onVisibilityChange = () => updatePlayback();
    const onMotionChange = () => {
      reduced = reducedMedia.matches;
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
    updatePageScrollState();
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
      unsubscribeWorldTime();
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
