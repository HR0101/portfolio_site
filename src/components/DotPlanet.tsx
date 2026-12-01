'use client';

import { forwardRef, useCallback, useEffect, useId, useImperativeHandle, useRef } from 'react';
import { HERO_PLANET_APPS } from '../data/heroPlanetApps';
import { createDotPlanet } from '../lib/dotPlanetCanvas';
import { getWorldTime, subscribeWorldTime } from '../lib/world/worldClock';
import { getPlanetLocation, projectPlanetPoints, type ProjectedPlanetPoint } from '../lib/planetPoints';

const APP_POINTS = HERO_PLANET_APPS.map(app => getPlanetLocation(app.latitude, app.longitude));

// 実際の時刻の太陽へ追いつく間隔（ミリ秒）
const SUN_REFRESH_MS = 60_000;

export interface PlanetFrame { left: number; top: number; size: number }
export interface DotPlanetHandle {
  setProgress: (progress: number) => void;
  setAutoRotate: (enabled: boolean) => void;
  setFrame: (frame: PlanetFrame) => void;
  setHeroVisibility: (visibility: number) => void;
  setDetail: (detail: number) => void;
  // 1 = ページの色（ライトでは黒い点）／0 = 暗い面の上（白い点＋暗い球の本体）．カードの中へ着地するときに 1 → 0 へ動かす
  setTone: (tone: number) => void;
  // 惑星の濃さ（0〜1）．名前の粒子へほどけていくあいだ，惑星の絵を薄れさせるのに使う
  setOpacity: (opacity: number) => void;
  // いま描いている向き（planetPoints の projectPlanetPoints に渡す進み具合と自転の角度）．別の描画が同じ向きの点を作るために使う
  getView: () => { progress: number; rotation: number };
  // 画面上の現在の描画枠（ビューポート基準 px）．水溜まり展開波紋の着水点を惑星の中心へ合わせるために使う
  getFrame: () => PlanetFrame;
}

export const DotPlanet = forwardRef<DotPlanetHandle, { className?: string }>(function DotPlanet({ className }, ref) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const atmosphere = useRef<SVGSVGElement>(null);
  const atmosphereId = `planet-${useId().replace(/:/g, '')}`;
  const renderer = useRef<ReturnType<typeof createDotPlanet>>(null);
  const progress = useRef(0);
  const autoRotate = useRef(false);
  const detail = useRef(1);
  const appHost = useRef<HTMLElement | null>(null);
  const appLinks = useRef<(HTMLAnchorElement | null)[]>([]);
  const appPoints = useRef<ProjectedPlanetPoint[]>([]);
  const currentFrame = useRef<PlanetFrame>({ left: 0, top: 0, size: 520 });
  const phase = useRef({ progress: 0, rotation: 0 });
  const heroVisibility = useRef(1);
  const interacting = useRef({ hover: false, focus: false });
  const syncRotation = useCallback(() => {
    renderer.current?.setAutoRotate(autoRotate.current && !interacting.current.hover && !interacting.current.focus);
  }, []);
  const positionApps = useCallback((value: number, rotation: number) => {
    phase.current.progress = value; phase.current.rotation = rotation;
    if (heroVisibility.current <= .01) return;
    const points = projectPlanetPoints(APP_POINTS, value, 520, 520, appPoints.current, rotation);
    points.forEach((point, index) => {
      const link = appLinks.current[index];
      if (!link) return;
      const scale = .86 + Math.max(0, point.depth) * .2;
      const ratio = currentFrame.current.size / 520;
      link.style.transform = `translate3d(${point.x * ratio}px, ${point.y * ratio}px, 0) translate(-50%, -100%) scale(${scale})`;
      link.style.zIndex = String(Math.round((point.depth + 1) * 100));
      link.dataset.side = point.depth < 0 ? 'back' : 'front';
    });
  }, []);
  useImperativeHandle(ref, () => ({
    setProgress(value) { progress.current = value; renderer.current?.setProgress(value); },
    setDetail(value) {
      detail.current = value; renderer.current?.setDetail(value);
      if (atmosphere.current) atmosphere.current.style.opacity = String(value);
    },
    setOpacity(value) {
      const clamped = Math.min(1, Math.max(0, value));
      if (canvas.current) canvas.current.style.opacity = String(clamped);
      renderer.current?.setOpaque(clamped > .005);
    },
    getView() {
      return { progress: phase.current.progress, rotation: phase.current.rotation };
    },
    getFrame() {
      return { ...currentFrame.current };
    },
    setTone(value) {
      canvas.current?.style.setProperty('--planet-tone', Math.min(1, Math.max(0, value)).toFixed(3));
    },
    setAutoRotate(enabled) {
      autoRotate.current = enabled;
      renderer.current?.setAutoRotate(enabled && !interacting.current.hover && !interacting.current.focus);
    },
    setHeroVisibility(value) {
      const prevVisible = heroVisibility.current > .01;
      heroVisibility.current = value;
      const element = appHost.current;
      if (!element) return;
      element.style.opacity = String(value);
      element.inert = value <= .01;
      element.setAttribute('aria-hidden', String(value <= .01));
      if (!prevVisible && value > .01) positionApps(phase.current.progress, phase.current.rotation);
    },
    setFrame(frame) {
      const element = canvas.current;
      if (!element) return;
      currentFrame.current = frame;
      element.style.transform = `translate3d(${frame.left}px, ${frame.top}px, 0) scale(${frame.size / 520})`;
      element.dataset.frameReady = 'true';
      renderer.current?.setDisplaySize(frame.size);
      if (atmosphere.current) {
        atmosphere.current.style.transform = element.style.transform;
        atmosphere.current.dataset.frameReady = 'true';
      }
      if (appHost.current) {
        appHost.current.style.transform = `translate3d(${frame.left}px, ${frame.top}px, 0)`;
        appHost.current.dataset.frameReady = 'true';
      }
      positionApps(phase.current.progress, phase.current.rotation);
    },
  }), [positionApps]);
  useEffect(() => {
    if (!canvas.current) return;
    // Keep the ordinary links immediately after Hero in DOM/tab order, while
    // this shared renderer owns their spherical positions and rotation phase.
    const host = document.querySelector<HTMLElement>('[data-planet-apps]');
    appHost.current = host;
    appLinks.current = Array.from(host?.querySelectorAll<HTMLAnchorElement>('.planet-hero-app') ?? []);
    const controller = new AbortController();
    const { signal } = controller;
    host?.addEventListener('pointerenter', () => { interacting.current.hover = true; syncRotation(); }, { signal });
    host?.addEventListener('pointerleave', () => { interacting.current.hover = false; syncRotation(); }, { signal });
    host?.addEventListener('focusin', () => { interacting.current.focus = true; syncRotation(); }, { signal });
    host?.addEventListener('focusout', event => {
      if (!(event.relatedTarget instanceof Node) || !host.contains(event.relatedTarget)) {
        interacting.current.focus = false; syncRotation();
      }
    }, { signal });
    const planet = createDotPlanet(canvas.current, positionApps);
    renderer.current = planet;
    planet?.setProgress(progress.current);
    planet?.setAutoRotate(autoRotate.current);
    planet?.setDetail(detail.current);
    planet?.setDisplaySize(currentFrame.current.size);
    // 昼と夜の境は日本の今の時刻の太陽に合わせる．時計で時間帯を試したときは，切り替えの間だけ毎フレーム回す
    let sunFrame = 0;
    const followSun = () => {
      sunFrame = 0;
      const world = getWorldTime();
      planet?.setSun(world.sun);
      if (world.transitioning) sunFrame = requestAnimationFrame(followSun);
    };
    followSun();
    const unsubscribeWorldTime = subscribeWorldTime(() => {
      cancelAnimationFrame(sunFrame);
      followSun();
    });
    // 太陽は 1 分に 0.25° しか動かないので，実際の時刻には 1 分ごとに追いつけば足りる
    const sunTimer = window.setInterval(followSun, SUN_REFRESH_MS);
    return () => {
      cancelAnimationFrame(sunFrame); window.clearInterval(sunTimer); unsubscribeWorldTime();
      controller.abort(); renderer.current = null; planet?.dispose();
      appHost.current = null; appLinks.current = [];
    };
  }, [positionApps, syncRotation]);
  return <>
    <svg ref={atmosphere} className="showcase-atmosphere" viewBox="0 0 520 520" aria-hidden="true">
      <defs>
        <radialGradient id={`${atmosphereId}-mask`}>
          <stop offset="80%" stopColor="white" stopOpacity="0" />
          <stop offset="87.8%" stopColor="white" stopOpacity=".7" />
          <stop offset="91%" stopColor="white" stopOpacity=".2" />
          <stop offset="100%" stopColor="white" stopOpacity="0" />
        </radialGradient>
        <mask id={`${atmosphereId}-halo`}><rect width="520" height="520" fill={`url(#${atmosphereId}-mask)`} /></mask>
        <linearGradient id={`${atmosphereId}-color`} x1="15%" y1="0%" x2="65%" y2="100%">
          {/* 大気の色は，世界の色（学ぶ → アプリ → 信頼．lib/world/palette.ts）の順に移る */}
          <stop offset="0%" stopColor="#ffb829" />
          <stop offset="35%" stopColor="#c08bff" />
          <stop offset="65%" stopColor="#6db2ff" />
          <stop offset="100%" stopColor="#1466d6" />
        </linearGradient>
        <radialGradient id={`${atmosphereId}-body`} cx="38%" cy="30%" r="75%">
          <stop offset="0%" stopColor="var(--planet-body-center)" />
          <stop offset="100%" stopColor="var(--planet-body-edge)" />
        </radialGradient>
        <radialGradient id={`${atmosphereId}-haze`}>
          <stop offset="82%" stopColor="#2865ff" stopOpacity="0" />
          <stop offset="96%" stopColor="#2865ff" stopOpacity=".08" />
          <stop offset="100%" stopColor="#497fff" stopOpacity=".65" />
        </radialGradient>
      </defs>
      <rect width="520" height="520" fill={`url(#${atmosphereId}-color)`} mask={`url(#${atmosphereId}-halo)`} />
      <circle cx="260" cy="260" r="228.2" fill={`url(#${atmosphereId}-body)`} />
      <circle cx="260" cy="260" r="228.2" fill={`url(#${atmosphereId}-haze)`} />
      <circle cx="260" cy="260" r="228.2" fill="none" stroke={`url(#${atmosphereId}-color)`} strokeWidth="1.2" />
    </svg>
    <canvas ref={canvas} className={className} aria-hidden="true" data-testid="showcase-dot-planet" />
  </>;
});
