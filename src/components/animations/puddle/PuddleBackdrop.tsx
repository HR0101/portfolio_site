"use client";

import { useEffect, useRef } from 'react';
import { FEATURES } from '../../../config/features';
import { subscribeToScroll } from '../../../lib/scrollObserver';
import { getWorldTime, subscribeWorldTime } from '../../../lib/world/worldClock';
import { isMotionPaused, subscribeMotionPreference } from '../../../lib/motionPreference';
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
  getPuddleSceneState,
  isUnderUmbrella,
  createUmbrellaDrip,
  PUDDLE_UMBRELLA_DRIP_MS,
  getPuddleSimSize,
  getPuddleTheme,
  nextPuddleRandom,
  shouldRenderPuddleFrame,
  type PuddleDrop,
  type PuddleHorizon,
  type PuddleSectionAnchors,
} from '../../../lib/animations/puddle';
import { PUDDLE_MAX_RECTS, PuddleWebGLEngine, drawPuddleFallback2D, type PuddleRenderExtras } from './puddleEngine';
import styles from './PuddleBackdrop.module.css';

export interface PuddleBackdropProps {
  variant: 'page' | 'band' | 'contact';
}

const VISIBILITY_THRESHOLD = 0.02;
const INITIAL_RAIN_SEED_PAGE = 20261201;
const INITIAL_RAIN_SEED_BAND = 20261130;
const INITIAL_RAIN_SEED_CONTACT = 904217;
const POINTER_MIN_REVEAL_PROGRESS = 0.35;
// 章ごとの景色が始まる章（自己紹介・Profile → Apps → Web サービス → Skills → GitHub → Contact）
const SCENE_SECTION_IDS = ['about', 'projects', 'works', 'skills', 'github', 'contact'] as const;
// 景色を弱める文字と部品の候補（濡れたガラスの部品と，枠のない文字の塊の子）．数秒ごとに選び直す
const RECT_CANDIDATE_SELECTOR = '.glass, .glass-dense, .glass-tinted, [data-surface="card"], [data-surface="float"] > *, main section :is(h1, h2, h3, p, dl, li)';
// 矩形の内訳：文字の塊と，濡れたガラスの部品のそれぞれの上限（合わせて PUDDLE_MAX_RECTS）
const RECT_TEXT_LIMIT = 11;
const RECT_REQUERY_MS = 1500;
// 画面の面積に対してこれより大きい塊は，景色を弱める矩形にしない（画面全体が弱まるのを防ぐ）
const RECT_MAX_AREA_SHARE = 0.55;
// 傘：マウスが最後に動いてから，傘を差したままにする時間（ミリ秒）
const UMBRELLA_ACTIVE_MS = 2500;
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
    // 章ごとの景色が始まる位置（文書の座標 px）
    let sceneStarts: number[] = [];
    // 文字と部品の矩形（シェーダーへそのまま渡す固定バッファ）
    const rectBoxes = new Float32Array(PUDDLE_MAX_RECTS * 4);
    const rectKinds = new Float32Array(PUDDLE_MAX_RECTS);
    let rectCount = 0;
    let rectCandidates: Element[] = [];
    let rectQueriedAt = -Infinity;
    // 見えない傘（PC のマウスだけ）：画面の座標と，最後に動いた時刻
    const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
    let umbrella: { x: number; y: number; at: number } | null = null;
    let dripCountdownMs = 0;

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

    // 画面に見えている文字と部品の矩形を集める（大きい順に PUDDLE_MAX_RECTS 個．濡れたガラスは種類 1）
    const collectRects = (nowMs: number) => {
      if (!isPage || cssWidth <= 0 || cssHeight <= 0) { rectCount = 0; return; }
      if (nowMs - rectQueriedAt > RECT_REQUERY_MS) {
        rectCandidates = Array.from(document.querySelectorAll(RECT_CANDIDATE_SELECTOR));
        rectQueriedAt = nowMs;
      }
      const maxArea = cssWidth * cssHeight * RECT_MAX_AREA_SHARE;
      const visible: { x0: number; y0: number; x1: number; y1: number; area: number; kind: number }[] = [];
      for (const element of rectCandidates) {
        const box = element.getBoundingClientRect();
        if (box.bottom < 0 || box.top > cssHeight || box.right < 0 || box.left > cssWidth || box.width < 24 || box.height < 12) continue;
        const x0 = Math.max(0, box.left), y0 = Math.max(0, box.top);
        const x1 = Math.min(cssWidth, box.right), y1 = Math.min(cssHeight, box.bottom);
        const area = (x1 - x0) * (y1 - y0);
        if (area <= 0 || area > maxArea) continue;
        const kind = element.matches('.glass, .glass-dense, .glass-tinted') ? 1 : 0;
        visible.push({ x0, y0, x1, y1, area, kind });
      }
      // 文字の塊を優先して RECT_TEXT_LIMIT 個まで，残りを濡れたガラスの部品に（どちらも大きい順）
      visible.sort((a, b) => b.area - a.area);
      const texts = visible.filter((rect) => rect.kind === 0).slice(0, RECT_TEXT_LIMIT);
      const glasses = visible.filter((rect) => rect.kind === 1).slice(0, PUDDLE_MAX_RECTS - texts.length);
      const chosen = [...texts, ...glasses];
      rectCount = chosen.length;
      for (let i = 0; i < rectCount; i += 1) {
        const rect = chosen[i];
        rectBoxes[i * 4] = rect.x0; rectBoxes[i * 4 + 1] = rect.y0; rectBoxes[i * 4 + 2] = rect.x1; rectBoxes[i * 4 + 3] = rect.y1;
        rectKinds[i] = rect.kind;
      }
    };

    // 章ごとの景色・路面の目印・文字と部品の矩形・フッターの水際（ページ全体の水溜まりだけ）
    const buildWorldExtras = (): Pick<PuddleRenderExtras, 'scene' | 'rects' | 'footerEdge'> => {
      if (!isPage) return {};
      return {
        scene: getPuddleSceneState(scrollY, cssHeight || window.innerHeight, { starts: sceneStarts }),
        rects: { boxes: rectBoxes, kinds: rectKinds, count: rectCount },
        footerEdge: footerClipPx > 0 && cssHeight > 0 ? footerClipPx / cssHeight : -1,
      };
    };

    const buildRenderExtras = (forStatic: boolean): PuddleRenderExtras => {
      const mood = getAlleyMoodAtScroll(scrollY, sectionAnchors, isDark);
      const world = buildWorldExtras();
      if (!isPage) {
        return { revealRadius: PUDDLE_FULL_REVEAL_RADIUS, mood, timeLook };
      }
      if (forStatic) {
        return { revealRadius: targetReveal > 0.001 ? PUDDLE_FULL_REVEAL_RADIUS : 0, mood, timeLook, ...world };
      }
      if (horizon.state !== 'partial') {
        return { revealRadius: horizon.state === 'full' ? PUDDLE_FULL_REVEAL_RADIUS : 0, mood, timeLook, ...world };
      }
      // 空の弧と同じ中心の円の外側を水面にする
      return {
        revealRadius: horizon.radius,
        revealOriginU: horizon.centerU,
        revealOriginV: horizon.centerV,
        revealOutside: true,
        mood,
        timeLook,
        ...world,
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
      sceneStarts = SCENE_SECTION_IDS
        .map((id) => document.getElementById(id))
        .map((element) => (element ? element.getBoundingClientRect().top + sy : Number.NaN))
        .filter((value) => Number.isFinite(value));
      rectQueriedAt = -Infinity;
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
      collectRects(performance.now());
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
      collectRects(now);
      // 見えない傘：最後に動いてから少しの間だけ差している
      const umbrellaPoint = umbrella && now - umbrella.at < UMBRELLA_ACTIVE_MS ? umbrella : null;
      if (umbrellaPoint && isPage && displayReveal > 0.25) {
        dripCountdownMs -= deltaMs;
        if (dripCountdownMs <= 0) {
          dripCountdownMs = PUDDLE_UMBRELLA_DRIP_MS * (0.7 + Math.random() * 0.6);
          // 縁の下半分（手前）から滴る
          const drip = createUmbrellaDrip(umbrellaPoint, Math.PI * (0.15 + Math.random() * 0.7), cssWidth, cssHeight);
          if (drip) pendingDrops.push(drip);
        }
      }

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
          // 傘の下には雨の波紋を立てない
          const sheltered = umbrella && now - umbrella.at < UMBRELLA_ACTIVE_MS && isUnderUmbrella(rain.drop, umbrella, cssWidth, cssHeight);
          if (!sheltered) pendingDrops.push(rain.drop);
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

    // 見えない傘：PC のマウスの位置を覚える（動きを減らす設定・タッチでは差さない）
    const onPointerMove = (event: PointerEvent) => {
      if (!isPage || reduced || event.pointerType !== 'mouse' || !finePointer.matches) return;
      umbrella = { x: event.clientX - rectCache.left, y: event.clientY - rectCache.top, at: performance.now() };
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
      reduced = reducedMedia.matches || isMotionPaused();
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
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('visibilitychange', onVisibilityChange);
    reducedMedia.addEventListener('change', onMotionChange);
    const unsubscribeMotion = subscribeMotionPreference(onMotionChange);
    coarseMedia.addEventListener('change', onPointerMediaChange);
    canvas.addEventListener('webglcontextlost', onContextLost);

    return () => {
      disposed = true;
      stopLoop();
      unsubscribeScroll();
      unsubscribeWorldTime();
      unsubscribeMotion();
      resizeObserver.disconnect();
      intersectionObserver?.disconnect();
      themeObserver.disconnect();
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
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
