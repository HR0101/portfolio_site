"use client";

import { useEffect, useRef } from 'react';
import { FEATURES } from '../../../config/features';
import { subscribeToScroll } from '../../../lib/scrollObserver';
import {
  getWorldTime,
  getWorldWeather,
  subscribeWorldTime,
  subscribeWorldWeather,
  WORLD_WEATHER_RAIN_SCALE,
  type WorldWeather,
} from '../../../lib/world/worldClock';
import { isMotionPaused, subscribeMotionPreference } from '../../../lib/motionPreference';
import {
  PUDDLE_FIXED_STEP_SEC,
  PUDDLE_FULL_REVEAL_RADIUS,
  PUDDLE_HORIZON_OFFSET_PX,
  PUDDLE_MAX_SUBSTEPS,
  PUDDLE_SCROLL_POINTER_FRESH_MS,
  PUDDLE_STROKE_GAP_MS,
  PUDDLE_TEXT_RECT_MAX,
  PUDDLE_TOUCH_COOLDOWN_MS,
  createPointerDrop,
  createPuddleScrollStroke,
  createPuddleStroke,
  createPuddleTouchDrop,
  createRaindrop,
  createPuddleClockScene,
  getFooterBottomClipPx,
  getNextRaindropIntervalMs,
  getPuddleCanvasSize,
  getPuddleDeltaMs,
  getPuddleProfile,
  getPuddleRevealProgress,
  getPuddleHorizon,
  getPuddleNeonFlicker,
  getPuddleNeonPlacements,
  getPuddleSceneAtScroll,
  getPuddleTimeLook,
  getPuddleSimSize,
  getPuddleTheme,
  nextPuddleRandom,
  packPuddleTextRects,
  shouldRenderPuddleFrame,
  type PuddleDrop,
  type PuddleHorizon,
  type PuddleScene,
  type PuddleSceneName,
  type PuddleSceneStop,
  type PuddleStroke,
  type PuddleTextRect,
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
const POINTER_TOUCH_SELECTOR = 'a, button, summary, [role="button"]';
const STROKE_ACCENT_DISTANCE_PX = 180;
// 浮かぶ文字のかたまり（SurfaceCard の float と，文字の場所を示す data-puddle-text）．その後ろでは地面のネオンの映り込みを弱める
const TEXT_RECT_SELECTOR = '[data-surface="float"], [data-puddle-text]';
// 章ごとの場面を持つ要素（page.tsx と各章．名前は puddle.ts の PUDDLE_SCENES）
const SCENE_SELECTOR = '[data-puddle-scene]';
// 文字の位置（ページの中での位置）を測り直す間隔．スクロールの分は毎フレーム計算で足すので，測るのは登場の動き・開閉・固定表示への追従だけ
const RESIZE_DEBOUNCE_MS = 150;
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
    let reduced = reducedMedia.matches || isMotionPaused();
    let isDark = document.documentElement.classList.contains('dark');
    let profile = getPuddleProfile(window.innerWidth, coarseMedia.matches);
    let cssWidth = 0;
    let cssHeight = 0;
    let scrollY = window.scrollY;
    let rectCache = canvas.getBoundingClientRect();

    // ページ共通水溜まり用のアンカー・波紋展開状態
    let heroBottomPx = 1440;
    let aboutTopPx = 4600;
    // 章ごとの場面（夜・明け方・夕方など）の始まり．章の要素の data-puddle-scene から読む
    let sceneStops: PuddleSceneStop[] = [];
    let targetReveal = isPage ? 0 : 1;
    let displayReveal = isPage ? 0 : 1;
    // 空の弧の円（文書の座標）．Hero の .skyBridge から測る（data-sky-bridge）
    let skyCircle: { centerX: number; centerTopDoc: number; radius: number } | null = null;
    let horizon: PuddleHorizon = HORIZON_FALLBACK;
    let footerClipPx = 0;

    const startup = new AbortController();
    let engine: PuddleWebGLEngine | null = null;
    let fallback2D: HTMLCanvasElement | null = null;
    // WebGL を割り当てた canvas は 2D に切り替えられないため，失敗時だけ別の面を重ねる．
    const enableFallback = () => {
      if (fallback2D) return;
      fallback2D = document.createElement('canvas');
      fallback2D.className = styles.canvas;
      fallback2D.style.position = 'absolute';
      fallback2D.style.inset = '0';
      host.appendChild(fallback2D);
    };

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
    // マウス移動・要素接触・スクロール引きずり用の状態
    let lastPointer: { x: number; y: number } | null = null;
    let processedPointer: { x: number; y: number } | null = null;
    let lastPointerEventAt = Number.NEGATIVE_INFINITY;
    let pendingScrollStroke: PuddleStroke | null = null;
    let strokeAccentDistance = 0;
    let touchedElement: Element | null = null;
    let lastTouchAt = Number.NEGATIVE_INFINITY;

    // 日本の今の時刻（Hero 計器やフッターの時計で試している時間帯を含む）と雨の強さで，空の色・明かり・雨を変える
    let wind = 1;
    let timeLook = getPuddleTimeLook(getWorldTime().weights);
    let weather: WorldWeather = getWorldWeather();

    // 地面に映る 4 種類のネオン（置き場所はスクロールで流れる）と，その映り込みを弱める文字のかたまり
    const neonBuffer = new Float32Array(16);
    const textRectBuffer = new Float32Array(PUDDLE_TEXT_RECT_MAX * 4);
    let textRectCount = 0;
    let textRectsMeasuredAt = Number.NEGATIVE_INFINITY;
    // 文字のかたまりの，ページの中での位置（スクロールしても変わらない座標）
    let textPageRects: PuddleTextRect[] = [];

    // いまの場面：Hero は時計の時刻，そのあとは章の場面．時計で時間帯を選んでいる間は，空と明かりを全章で時計に合わせる
    const getScene = (): PuddleScene => {
      const clockScene = createPuddleClockScene(timeLook, isDark);
      const scene = getPuddleSceneAtScroll(sceneStops, scrollY, cssHeight, clockScene, isDark);
      if (getWorldTime().trialBand === null) return scene;
      return {
        ...scene,
        skyTint: clockScene.skyTint,
        horizonTint: clockScene.horizonTint,
        groundTint: clockScene.groundTint,
        lights: clockScene.lights,
      };
    };

    const fillNeonSigns = (staticFrame: boolean, scene: PuddleScene) => {
      const placements = getPuddleNeonPlacements(scrollY, cssWidth, cssHeight);
      placements.forEach((placement, index) => {
        neonBuffer[index * 4] = placement.x;
        neonBuffer[index * 4 + 1] = placement.y;
        neonBuffer[index * 4 + 2] = placement.scale;
        neonBuffer[index * 4 + 3] = getPuddleNeonFlicker(index, elapsedSec, staticFrame || reduced) * scene.neon[index];
      });
    };

    // 文字の位置は一定の間隔でだけ測り（毎フレームは測らない．レイアウトの計算を起こさないため），
    // 画面の中の位置は，いまのスクロール量を引いて毎フレーム求める
    const measureTextPageRects = () => {
      const pageScrollY = window.scrollY;
      const offsetX = rectCache.left;
      const offsetY = rectCache.top;
      textPageRects = [];
      document.querySelectorAll(TEXT_RECT_SELECTOR).forEach((element) => {
        const bounds = element.getBoundingClientRect();
        if (bounds.width <= 0 || bounds.height <= 0) return;
        textPageRects.push({
          left: bounds.left - offsetX,
          top: bounds.top + pageScrollY - offsetY,
          right: bounds.right - offsetX,
          bottom: bounds.bottom + pageScrollY - offsetY,
        });
      });
    };

    const updateTextRects = () => {
      if (textRectsMeasuredAt === Number.NEGATIVE_INFINITY) {
        textRectsMeasuredAt = performance.now();
        measureTextPageRects();
      }
      const screenRects = textPageRects.map((rect) => ({
        left: rect.left,
        top: rect.top - scrollY,
        right: rect.right,
        bottom: rect.bottom - scrollY,
      }));
      textRectCount = packPuddleTextRects(screenRects, cssWidth, cssHeight, textRectBuffer);
    };

    const buildRenderExtras = (forStatic: boolean): PuddleRenderExtras => {
      const scene = getScene();
      fillNeonSigns(forStatic, scene);
      updateTextRects();
      const targetWind = weather === 'clear' ? .12 : weather === 'rain' ? 1.65 : 1;
      wind = forStatic ? targetWind : wind + (targetWind - wind) * .05;
      const common = { wind, scene, neonSigns: neonBuffer, textRects: textRectBuffer, textRectCount };
      if (!isPage) {
        return { revealRadius: PUDDLE_FULL_REVEAL_RADIUS, ...common };
      }
      if (forStatic) {
        return { revealRadius: targetReveal > 0.001 ? PUDDLE_FULL_REVEAL_RADIUS : 0, ...common };
      }
      if (horizon.state !== 'partial') {
        return { revealRadius: horizon.state === 'full' ? PUDDLE_FULL_REVEAL_RADIUS : 0, ...common };
      }
      // 空の弧と同じ中心の円の外側を水面にする
      return {
        revealRadius: horizon.radius,
        revealOriginU: horizon.centerU,
        revealOriginV: horizon.centerV,
        revealOutside: true,
        ...common,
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
      const style = window.getComputedStyle(bridge);
      const radius = Number.parseFloat(style.getPropertyValue('--sky-r0'));
      const stageHeight = Number.parseFloat(style.getPropertyValue('--stage-h'));
      if (!Number.isFinite(radius) || !Number.isFinite(stageHeight) || radius <= 0 || stageHeight <= 0) return null;
      const rect = bridge.getBoundingClientRect();
      return { centerX: rect.left + rect.width / 2, centerTopDoc: rect.top + sy - stageHeight, radius };
    };

    const measurePageAnchors = () => {
      if (!isPage) return;
      const sy = window.scrollY;
      const heroEl = document.getElementById('hero');
      const aboutEl = document.getElementById('about');
      if (heroEl) heroBottomPx = heroEl.getBoundingClientRect().bottom + sy;
      skyCircle = measureSkyCircle(sy);
      if (aboutEl) aboutTopPx = aboutEl.getBoundingClientRect().top + sy;
      sceneStops = [...document.querySelectorAll<HTMLElement>(SCENE_SELECTOR)].map((element) => ({
        name: element.dataset.puddleScene as PuddleSceneName,
        top: element.getBoundingClientRect().top + sy,
      }));
    };

    const updatePageScrollState = () => {
      scrollY = window.scrollY;
      if (!isPage) return;

      const footerEl = document.getElementById('footer');
      const footerTop = footerEl ? footerEl.getBoundingClientRect().top : null;
      footerClipPx = getFooterBottomClipPx(footerTop, cssHeight || window.innerHeight);

      const nextReveal = skyCircle
        ? getPuddleRevealProgress(
            scrollY,
            heroBottomPx,
            aboutTopPx,
            cssHeight || window.innerHeight,
          )
        : 1;

      // 進み具合は，雨の降り始め・押した波紋・静止表示の濃さにだけ使う（skyCircle が無い統一版では y=0 から全開）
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
        : HORIZON_FALLBACK;

      inView = horizon.state !== 'none' && (cssHeight <= 0 || footerClipPx < cssHeight);
      syncHostPresentation();
    };

    const drawStaticFrame = () => {
      if (cssWidth <= 0 || cssHeight <= 0) return;
      if (isPage && targetReveal <= 0.001) return;
      if (!engine) return;
      engine.render(getPuddleTheme(isDark), elapsedSec, scrollY, true, buildRenderExtras(true));
    };

    const syncSize = () => {
      // 準備中の canvas に 2D コンテキストを割り当てると WebGL が初期化できなくなる．
      if (!engine && !fallback2D) return;
      rectCache = canvas.getBoundingClientRect();
      cssWidth = Math.max(0, Math.round(rectCache.width));
      cssHeight = Math.max(0, Math.round(rectCache.height));
      if (cssWidth <= 0 || cssHeight <= 0) return;
      // 大きさが変わると文字の位置も変わるので，次の描画で測り直す
      textRectsMeasuredAt = Number.NEGATIVE_INFINITY;

      measurePageAnchors();
      updatePageScrollState();

      profile = getPuddleProfile(window.innerWidth, coarseMedia.matches);
      const canvasSize = getPuddleCanvasSize(cssWidth, cssHeight, window.devicePixelRatio || 1, profile.maxDpr);

      if (fallback2D) {
        // 静止画はサイズかテーマが変化したときだけ再生成する．
        drawPuddleFallback2D(fallback2D, cssWidth, cssHeight, canvasSize.dpr, isDark, profile.compact);
        return;
      }
      if (!engine) return;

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

      // 自動の雨粒を降らせる（時間帯 × 雨量ボタンの倍率で頻度・強さを変える．雨上がり clear では静止鏡面にする）
      const rainRate = timeLook.rain * WORLD_WEATHER_RAIN_SCALE[weather];
      if ((!isPage || displayReveal > 0.25) && weather !== 'clear' && rainRate > 0.01) {
        nextDropCountdownMs -= deltaMs;
        if (nextDropCountdownMs <= 0) {
          const rain = createRaindrop(rainSeed, profile.compact);
          const adjustedDrop = weather === 'rain'
            ? { ...rain.drop, strength: Math.min(0.95, rain.drop.strength * 1.22) }
            : rain.drop;
          pendingDrops.push(adjustedDrop);
          const intervalRand = nextPuddleRandom(rain.nextSeed);
          rainSeed = intervalRand.nextSeed;
          nextDropCountdownMs = getNextRaindropIntervalMs(intervalRand.value, profile.compact) / rainRate;
        }
      }

      // マウス軌跡・スクロール由来の連続航跡を 1 コマぶん生成する
      let activeStroke: PuddleStroke | null = null;
      if (lastPointer && processedPointer && (!isPage || displayReveal >= POINTER_MIN_REVEAL_PROGRESS)) {
        const strokeAccent = Math.floor(strokeAccentDistance / STROKE_ACCENT_DISTANCE_PX) % 4;
        activeStroke = createPuddleStroke(
          processedPointer,
          lastPointer,
          deltaMs,
          cssWidth,
          cssHeight,
          strokeAccent,
        );
        if (activeStroke) {
          strokeAccentDistance += Math.hypot(lastPointer.x - processedPointer.x, lastPointer.y - processedPointer.y);
        }
        processedPointer = { ...lastPointer };
      }
      if (!activeStroke && pendingScrollStroke && (!isPage || displayReveal >= POINTER_MIN_REVEAL_PROGRESS)) {
        activeStroke = pendingScrollStroke;
      }
      pendingScrollStroke = null;

      // 固定刻みで波の場を進める（最大 2 ステップまでに抑え，休止後の時間を一気に消化しない）
      simAccumulatorSec += deltaMs / 1000;
      let substeps = 0;
      while (simAccumulatorSec >= PUDDLE_FIXED_STEP_SEC && substeps < PUDDLE_MAX_SUBSTEPS) {
        engine.stepSimulation(pendingDrops, activeStroke);
        pendingDrops.length = 0;
        activeStroke = null;
        simAccumulatorSec -= PUDDLE_FIXED_STEP_SEC;
        substeps += 1;
      }
      if (substeps === PUDDLE_MAX_SUBSTEPS) {
        simAccumulatorSec = 0;
      }

      // クリックやカーソル移動直後など，サブステップが回らなかったフレームでも遅延なく注入する
      if (pendingDrops.length > 0 || activeStroke !== null) {
        engine.stepSimulation(pendingDrops, activeStroke);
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
        if (inView && reduced) {
          drawStaticFrame();
        }
      }
    };

    // マウスの動きに合わせて水面に連続航跡を引く（canvas 自体は pointer-events:none で下の操作を妨げない）
    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' || !inView || reduced || fallback2D || document.hidden) return;
      if (cssWidth <= 0 || cssHeight <= 0) return;
      const now = performance.now();
      const nextPoint = { x: event.clientX - rectCache.left, y: event.clientY - rectCache.top };
      if (!lastPointer || now - lastPointerEventAt > PUDDLE_STROKE_GAP_MS) {
        processedPointer = { ...nextPoint };
      }
      lastPointer = nextPoint;
      lastPointerEventAt = now;
    };

    // リンクやボタンに初めて触れたとき，控えめな小波紋を足す
    const onPointerOver = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' || !inView || reduced || fallback2D || document.hidden) return;
      if (isPage && displayReveal < POINTER_MIN_REVEAL_PROGRESS) return;
      if (!(event.target instanceof Element)) return;
      const interactive = event.target.closest(POINTER_TOUCH_SELECTOR);
      if (!interactive) {
        touchedElement = null;
        return;
      }
      if (interactive === touchedElement) return;
      touchedElement = interactive;
      const now = performance.now();
      if (now - lastTouchAt < PUDDLE_TOUCH_COOLDOWN_MS) return;
      if (rectCache.width <= 0 || rectCache.height <= 0) return;
      lastTouchAt = now;
      const u = (event.clientX - rectCache.left) / rectCache.width;
      const v = 1 - (event.clientY - rectCache.top) / rectCache.height;
      const drop = createPuddleTouchDrop(u, v, pointerAccentCounter);
      if (!drop) return;
      pointerAccentCounter += 1;
      pendingDrops.push(drop);
    };

    const resetPointerWake = () => {
      lastPointer = null;
      processedPointer = null;
      touchedElement = null;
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
    let previousScrollY = scrollY;
    const unsubscribeScroll = subscribeToScroll(() => {
      scrollY = window.scrollY;
      const scrollDeltaY = scrollY - previousScrollY;
      previousScrollY = scrollY;
      rectCache = canvas.getBoundingClientRect();
      if (
        lastPointer &&
        inView &&
        !reduced &&
        !fallback2D &&
        !document.hidden &&
        performance.now() - lastPointerEventAt <= PUDDLE_SCROLL_POINTER_FRESH_MS
      ) {
        const strokeAccent = Math.floor(strokeAccentDistance / STROKE_ACCENT_DISTANCE_PX) % 4;
        const scrollWake = createPuddleScrollStroke(lastPointer, scrollDeltaY, cssWidth, cssHeight, strokeAccent);
        if (scrollWake) pendingScrollStroke = scrollWake;
      }
      if (isPage) {
        updatePageScrollState();
        updatePlayback();
      } else if (inView && reduced) {
        drawStaticFrame();
      }
    });

    let resizeTimerId = 0;
    const debouncedSyncSize = () => {
      window.clearTimeout(resizeTimerId);
      resizeTimerId = window.setTimeout(() => {
        resizeTimerId = 0;
        syncSize();
      }, RESIZE_DEBOUNCE_MS);
    };
    const resizeObserver = new ResizeObserver(debouncedSyncSize);
    resizeObserver.observe(canvas);
    // 曲や GitHub の情報があとから入ると章の位置がずれるので，本文の高さが変わったときも測り直す
    const contentFlow = isPage ? document.querySelector('.puddle-content-flow') : null;
    const contentObserver = new ResizeObserver(() => {
      measurePageAnchors();
      textRectsMeasuredAt = Number.NEGATIVE_INFINITY;
      if (inView && reduced && engine) drawStaticFrame();
    });
    if (contentFlow) contentObserver.observe(contentFlow);
    window.addEventListener('resize', debouncedSyncSize, { passive: true });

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
      if (fallback2D) {
        syncSize();
      } else if (reduced) {
        drawStaticFrame();
      } else if (engine && inView) {
        engine.render(getPuddleTheme(isDark), elapsedSec, scrollY, false, buildRenderExtras(false));
      }
    });
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

    // 時計で時間帯を試したとき，動きを減らす設定ではその場で描き直す
    const unsubscribeWorldTime = subscribeWorldTime(() => {
      timeLook = getPuddleTimeLook(getWorldTime().weights);
      if (inView && reduced) drawStaticFrame();
    });

    // 雨の強さが切り替わったとき：即時反応させるため次の滴下待ちを詰め，本降りでは 2 滴すぐ落とす
    const unsubscribeWorldWeather = subscribeWorldWeather(() => {
      weather = getWorldWeather();
      if (weather === 'clear') {
        pendingDrops.length = 0;
        nextDropCountdownMs = 400;
      } else {
        nextDropCountdownMs = 60;
        if (weather === 'rain' && !reduced && !fallback2D && inView) {
          for (let i = 0; i < 2; i += 1) {
            const burst = createRaindrop(rainSeed, profile.compact);
            rainSeed = burst.nextSeed;
            pendingDrops.push({ ...burst.drop, strength: Math.min(0.95, burst.drop.strength * 1.2) });
          }
        }
      }
    });

    const onVisibilityChange = () => updatePlayback();
    const onMotionChange = () => {
      reduced = reducedMedia.matches || isMotionPaused();
      syncHostPresentation();
      updatePlayback();
    };
    const onPointerMediaChange = () => syncSize();

    // WebGL コンテキスト喪失時は安全に 2D 静止画へ切り替える
    const onContextLost = (event: Event) => {
      event.preventDefault();
      startup.abort();
      stopLoop();
      engine = null;
      enableFallback();
      syncSize();
    };

    void PuddleWebGLEngine.create(canvas, startup.signal).then((ready) => {
      if (startup.signal.aborted) {
        ready?.dispose();
        return;
      }
      engine = ready;
      if (!ready) enableFallback();
      syncSize();
      updatePlayback();
    });

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerover', onPointerOver, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    document.addEventListener('pointerleave', resetPointerWake);
    window.addEventListener('blur', resetPointerWake);
    document.addEventListener('visibilitychange', onVisibilityChange);
    reducedMedia.addEventListener('change', onMotionChange);
    const unsubscribeMotion = subscribeMotionPreference(onMotionChange);
    coarseMedia.addEventListener('change', onPointerMediaChange);
    canvas.addEventListener('webglcontextlost', onContextLost);

    return () => {
      disposed = true;
      startup.abort();
      stopLoop();
      unsubscribeScroll();
      unsubscribeWorldTime();
      unsubscribeWorldWeather();
      unsubscribeMotion();
      window.clearTimeout(resizeTimerId);
      window.removeEventListener('resize', debouncedSyncSize);
      resizeObserver.disconnect();
      contentObserver.disconnect();
      intersectionObserver?.disconnect();
      themeObserver.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerover', onPointerOver);
      window.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('pointerleave', resetPointerWake);
      window.removeEventListener('blur', resetPointerWake);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      reducedMedia.removeEventListener('change', onMotionChange);
      coarseMedia.removeEventListener('change', onPointerMediaChange);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      fallback2D?.remove();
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
