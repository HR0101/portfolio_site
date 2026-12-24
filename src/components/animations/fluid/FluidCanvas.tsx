"use client";

import { useEffect, useRef } from 'react';
import {
  FLUID_LAYER_Z_INDEX,
  FLUID_MEASURE_FRAMES,
  FLUID_QUALITY_TIERS,
  FLUID_STROKE_GAP_MS,
  FLUID_TAP_SCALE,
  FLUID_TOUCH_GAP_MS,
  FLUID_TOUCH_SCALE,
  FLUID_TOUCH_SELECTOR,
  FLUID_TOUCH_STRENGTH,
  getFluidBurst,
  getFluidScrollSplash,
  advanceFluidVelocity,
  getFluidBrushRadiusPx,
  getFluidLayerOpacity,
  getFluidLook,
  getFluidSleepMs,
  getFluidStepSec,
  getNextQualityTier,
  isFluidAsleep,
  isFluidStroke,
  isFluidTap,
  pickInitialQualityTier,
  shouldSkipFrame,
  type FluidPoint,
  type FluidSplash,
  type FluidVelocity,
} from '../../../lib/animations/fluid';
import { subscribeToScroll } from '../../../lib/scrollObserver';
import { PRELOADING_CLASS } from '../../../lib/preloader';
import { createFluidEngine, type FluidEngine } from './fluidEngine';
import styles from './FluidCanvas.module.css';

// 流体カーソルの本体（WebGL）．FluidCursor が最初のマウスの動きのあとに別チャンクとして読み込む．
// マウスの移動のほか，押す（放射状のしぶき）・リンクやボタンにさわる（小さなしぶき）・スクロール（ページに引きずられる筋）でも同じ流体が反応する．
// 動きが止まってバッファの重みが十分薄れたら描画を止めて眠り（canvas も隠す），次のマウスの動きで起きる．

// 大きさの変化を受けて作り直すまでの待ち時間（ms）．ウィンドウを引き伸ばしている間は作り直さない
const RESIZE_DEBOUNCE_MS = 150;
// 描画間隔がこれ以上開いたコマは，品質の測定に使わない（タブの切り替えなどの飛び）
const MEASURE_MAX_FRAME_MS = 100;
// 画面の大きさがこれ以上変わったら作り直す（px）
const RESIZE_THRESHOLD_PX = 1;
// スクロールの筋を出すのは，カーソルがこの時間内に動いていたときだけ（ms．放っておいたカーソルの下では出さない）
const SCROLL_POINTER_FRESH_MS = 4000;

interface FluidCanvasProps {
  // 最初に動いたときのマウスの位置（タップで起きたときは，タップした位置）
  startPoint: FluidPoint;
  // タップで起きたとき true．起きてすぐ，その位置に波紋を出す
  startWithTap?: boolean;
  // 使えない環境だったとき（WebGL2 が無い等）に呼ぶ．呼ばれた側が canvas を外し，二度と出さない
  onUnavailable: () => void;
}

interface DeviceMemoryNavigator extends Navigator {
  deviceMemory?: number;
}

export default function FluidCanvas({ startPoint, startWithTap = false, onUnavailable }: FluidCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // 最初の描画時の値だけを使う（親の再描画で効果を作り直さない）
  const startPointRef = useRef(startPoint);
  const startWithTapRef = useRef(startWithTap);
  const onUnavailableRef = useRef(onUnavailable);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const root = document.documentElement;
    const controller = new AbortController();
    const { signal } = controller;
    const readLook = () => getFluidLook(root.classList.contains('dark'));
    // 眠るまでの時間は，テーマごとの色の強さで決まる（強いほど長く見える）．テーマが変わったときだけ測り直す
    let sleepMs = getFluidSleepMs(readLook().colorMultiplier);

    // クロージャの中で代入するので，型を null に狭められないようにする
    let engine = null as FluidEngine | null;
    let tier = pickInitialQualityTier({
      cores: navigator.hardwareConcurrency,
      memoryGb: (navigator as DeviceMemoryNavigator).deviceMemory,
    });
    let viewport = { width: canvas.clientWidth || window.innerWidth, height: canvas.clientHeight || window.innerHeight };
    let frame = 0;
    let lastFrameMs = 0;
    // 最後に筆を置いた時刻．眠る判定と，層の薄れに使う
    let lastBrushMs = Number.NEGATIVE_INFINITY;
    // ポインタ：いちばん新しい位置と，前のコマで処理し終えた位置
    let pointer: FluidPoint = { ...startPointRef.current };
    let processed: FluidPoint | null = { ...startPointRef.current };
    let lastEventPoint: FluidPoint = { ...startPointRef.current };
    let lastEventMs = performance.now();
    // 慣性つきの筆の速度
    let velocity: FluidVelocity = { x: 0, y: 0 };
    // 品質の測定
    let measuredMs = 0;
    let measuredFrames = 0;
    let resizeTimer = 0;

    // 眠っているあいだは canvas を隠す（ブレンドの合成や描画の負荷を残さない）
    let isShown = false;
    const setShown = (next: boolean) => {
      if (isShown === next) return;
      isShown = next;
      canvas.style.visibility = next ? 'visible' : 'hidden';
    };

    const stopFrame = () => {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      lastFrameMs = 0;
    };

    // 眠る：描画を止め，バッファを空にして透明な絵にする
    const sleep = () => {
      stopFrame();
      engine?.clear();
      setShown(false);
      velocity = { x: 0, y: 0 };
      lastBrushMs = Number.NEGATIVE_INFINITY;
      measuredMs = 0;
      measuredFrames = 0;
    };

    const rebuild = (): boolean => {
      if (!engine) return false;
      const isReady = engine.resize(viewport.width, viewport.height, tier);
      lastBrushMs = Number.NEGATIVE_INFINITY;
      return isReady;
    };

    const measureFrame = (frameMs: number) => {
      if (frameMs >= MEASURE_MAX_FRAME_MS) return;
      measuredMs += frameMs;
      measuredFrames += 1;
      if (measuredFrames < FLUID_MEASURE_FRAMES) return;
      const nextTier = getNextQualityTier(tier, measuredMs / measuredFrames);
      measuredMs = 0;
      measuredFrames = 0;
      if (nextTier === tier || nextTier >= FLUID_QUALITY_TIERS.length) return;
      tier = nextTier;
      rebuild();
    };

    const tick = (now: number) => {
      frame = 0;
      if (!engine || document.hidden) {
        sleep();
        return;
      }
      if (shouldSkipFrame(now, lastFrameMs)) {
        frame = requestAnimationFrame(tick);
        return;
      }
      const frameMs = lastFrameMs ? now - lastFrameMs : 1000 / 60;
      lastFrameMs = now;
      measureFrame(frameMs);
      const stepSec = getFluidStepSec(frameMs);

      // ポインタが実際に動いた分だけ筆を置く（スクロールで要素が下を流れるだけでは何も置かない）
      const from = processed ?? pointer;
      const isStroke = isFluidStroke(from, pointer);
      const deltaX = isStroke ? pointer.x - from.x : 0;
      const deltaY = isStroke ? pointer.y - from.y : 0;
      const brushRadiusPx = isStroke ? getFluidBrushRadiusPx(Math.hypot(deltaX, deltaY), stepSec) : 0;
      velocity = advanceFluidVelocity(velocity, deltaX, deltaY, stepSec);
      if (brushRadiusPx > 0) {
        setShown(true);
        lastBrushMs = now;
      }
      processed = { ...pointer };

      engine.step({
        dtSec: stepSec,
        fromX: from.x,
        fromY: from.y,
        toX: pointer.x,
        toY: pointer.y,
        brushRadiusPx,
        velocityX: velocity.x,
        velocityY: velocity.y,
      });

      // 眠る直前は，層ごとなだらかに薄れる（バッファの薄れが十分小さくなった所で，パッと消えるのを見せない）
      const sinceBrushMs = now - lastBrushMs;
      canvas.style.opacity = String(getFluidLayerOpacity(sinceBrushMs, sleepMs));
      if (isFluidAsleep(now, lastBrushMs, sleepMs)) {
        sleep();
        return;
      }
      frame = requestAnimationFrame(tick);
    };

    const requestFrame = () => {
      if (!frame && engine && !document.hidden) frame = requestAnimationFrame(tick);
    };

    // しぶき（押す・さわる・スクロール）：同じ流体へ足して，起こす
    const addSplashes = (splashes: readonly FluidSplash[]) => {
      if (!engine || splashes.length === 0 || root.classList.contains(PRELOADING_CLASS)) return;
      engine.splash(splashes);
      lastBrushMs = performance.now();
      setShown(true);
      canvas.style.opacity = '1';
      requestFrame();
    };

    // 押したとき：押した点から外へ広がる（マウスの左ボタンだけ）．筋の向きは押すたびに少し回す
    let burstTurn = 0;
    const handlePointerDown = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' || event.button !== 0) return;
      burstTurn += 0.7;
      addSplashes(getFluidBurst({ x: event.clientX, y: event.clientY }, 1, 1, burstTurn));
    };

    // 指でタップしたとき（スマホ・タブレット・ペン）：動かさずに短く離したら，その場所に波紋．なぞる・スクロールでは出さない
    let touchDown: (FluidPoint & { timeMs: number }) | null = null;
    const handleTouchDown = (event: PointerEvent) => {
      if (event.pointerType === 'mouse') return;
      touchDown = { x: event.clientX, y: event.clientY, timeMs: performance.now() };
    };
    const handleTouchUp = (event: PointerEvent) => {
      if (event.pointerType === 'mouse' || !touchDown) return;
      const up = { x: event.clientX, y: event.clientY, timeMs: performance.now() };
      const isTap = isFluidTap(touchDown, up);
      touchDown = null;
      if (!isTap) return;
      burstTurn += 0.7;
      addSplashes(getFluidBurst(up, FLUID_TAP_SCALE, 1, burstTurn));
    };

    // リンクやボタンにさわったとき：小さなしぶき（同じものの中を動くあいだは出さない）
    let touchedElement: Element | null = null;
    let lastTouchMs = Number.NEGATIVE_INFINITY;
    const handlePointerOver = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' || !(event.target instanceof Element)) return;
      const touchable = event.target.closest(FLUID_TOUCH_SELECTOR);
      if (!touchable || touchable === touchedElement) {
        if (!touchable) touchedElement = null;
        return;
      }
      touchedElement = touchable;
      const nowMs = performance.now();
      if (nowMs - lastTouchMs < FLUID_TOUCH_GAP_MS) return;
      lastTouchMs = nowMs;
      addSplashes(getFluidBurst({ x: event.clientX, y: event.clientY }, FLUID_TOUCH_SCALE, FLUID_TOUCH_STRENGTH, nowMs / 300));
    };

    // スクロールしたとき：カーソルの下の流体が，ページに引きずられて筋を引く（カーソルが最近動いていたときだけ）
    let lastScrollY = window.scrollY;
    const handleScroll = () => {
      const scrollY = window.scrollY;
      const deltaY = scrollY - lastScrollY;
      lastScrollY = scrollY;
      if (performance.now() - lastEventMs > SCROLL_POINTER_FRESH_MS) return;
      const scrollSplash = getFluidScrollSplash(pointer, deltaY);
      if (scrollSplash) addSplashes([scrollSplash]);
    };

    // document に張るリスナーは，passive な pointermove・pointerdown・pointerover と，共有のスクロールの購読
    const handlePointerMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return;
      if (root.classList.contains(PRELOADING_CLASS)) return;
      const { clientX, clientY } = event;
      // 位置が同じ移動は，スクロールや要素の移動でブラウザが合成したもの．ポインタは動いていない
      if (clientX === lastEventPoint.x && clientY === lastEventPoint.y) return;
      // 時刻はイベントの timeStamp ではなく performance.now() で測る（描画のコマと同じ時間軸にそろえる）
      const eventMs = performance.now();
      const isNewStroke = eventMs - lastEventMs > FLUID_STROKE_GAP_MS;
      pointer = { x: clientX, y: clientY };
      // 途切れたあとの最初の動きは，離れた場所からの線にしない
      if (isNewStroke || !processed) processed = { ...pointer };
      lastEventPoint = pointer;
      lastEventMs = eventMs;
      // 眠っていた（または薄れている）あいだに起きたら，層をすぐ見える濃さへ戻す
      canvas.style.opacity = '1';
      requestFrame();
    };

    const handleVisibilityChange = () => {
      if (document.hidden) sleep();
    };

    const createEngine = (): boolean => {
      engine?.dispose();
      engine = createFluidEngine(canvas, readLook());
      if (!engine) return false;
      canvas.dataset.fluidPrecision = engine.precision;
      return engine.resize(viewport.width, viewport.height, tier);
    };

    if (!createEngine()) {
      engine?.dispose();
      engine = null;
      onUnavailableRef.current();
      return;
    }

    document.addEventListener('pointermove', handlePointerMove, { passive: true, signal });
    document.addEventListener('pointerdown', handlePointerDown, { passive: true, signal });
    document.addEventListener('pointerover', handlePointerOver, { passive: true, signal });
    document.addEventListener('pointerdown', handleTouchDown, { passive: true, signal });
    document.addEventListener('pointerup', handleTouchUp, { passive: true, signal });
    document.addEventListener('pointercancel', () => { touchDown = null; }, { passive: true, signal });
    // スクロールの購読はサイト全体で 1 本（subscribeToScroll）
    const unsubscribeScroll = subscribeToScroll(handleScroll);
    signal.addEventListener('abort', unsubscribeScroll);
    document.addEventListener('visibilitychange', handleVisibilityChange, { signal });

    // タップで起きたときは，そのタップの場所にすぐ波紋を出す
    if (startWithTapRef.current) addSplashes(getFluidBurst(startPointRef.current, FLUID_TAP_SCALE, 1, burstTurn));

    // WebGL のコンテキストが失われたら止め，戻ったら作り直す（失われている間は何も出さない）
    canvas.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      stopFrame();
    }, { signal });
    canvas.addEventListener('webglcontextrestored', () => {
      if (!createEngine()) {
        engine = null;
        onUnavailableRef.current();
      }
    }, { signal });

    // テーマ（html.dark）の切り替えに，色の強さを合わせる
    const themeObserver = new MutationObserver(() => {
      const look = readLook();
      engine?.setLook(look);
      sleepMs = getFluidSleepMs(look.colorMultiplier);
    });
    themeObserver.observe(root, { attributes: true, attributeFilter: ['class'] });

    // 画面の大きさが変わったら，バッファを作り直す
    const resizeObserver = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect) return;
      if (Math.abs(rect.width - viewport.width) < RESIZE_THRESHOLD_PX && Math.abs(rect.height - viewport.height) < RESIZE_THRESHOLD_PX) return;
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        viewport = { width: rect.width, height: rect.height };
        sleep();
        rebuild();
      }, RESIZE_DEBOUNCE_MS);
    });
    resizeObserver.observe(canvas);

    return () => {
      controller.abort();
      themeObserver.disconnect();
      resizeObserver.disconnect();
      window.clearTimeout(resizeTimer);
      stopFrame();
      engine?.dispose();
      engine = null;
    };
  }, []);

  // 位置・大きさ・重なりは，スタイルシートの読み込み前でも崩れないよう，インラインでも指定する
  return (
    <canvas
      ref={canvasRef}
      className={styles.canvas}
      style={CANVAS_STYLE}
      aria-hidden="true"
    />
  );
}

const CANVAS_STYLE = {
  position: 'fixed',
  inset: 0,
  width: '100%',
  height: '100%',
  zIndex: FLUID_LAYER_Z_INDEX,
  pointerEvents: 'none',
  // 筆を置くまでは隠しておく（眠るときも隠す）
  visibility: 'hidden',
} as const;
