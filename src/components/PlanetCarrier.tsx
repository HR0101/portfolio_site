'use client';

import { useEffect, useRef } from 'react';
import { DotPlanet, type DotPlanetHandle } from './DotPlanet';
import { subscribeToScroll } from '../lib/scrollObserver';
import { getHeroPlanetFrame, getPlanetJourneyDetail, getPlanetJourneyFrame } from '../lib/planetJourney';
import { getAboutPlanetTarget, registerSharedPlanet } from '../lib/sharedPlanet';
import './PlanetCarrier.css';

// 惑星が飛び始めるスクロール位置（ヒーローの上端から，画面の高さに対する割合）
const FLIGHT_START_SHARE = 0.12;
// 惑星の色が暗い面の色へ移り始める，飛ぶ進み具合と，移り切るまでの幅（ダーク表示だけ）
const LANDING_FROM = 0.45;
const LANDING_SPAN = 0.5;
// ヒーローの惑星のまわりのアプリが消え始める進み具合と，消え切るまでの幅
const HERO_APPS_FADE_FROM = 0.9;
const HERO_APPS_FADE_SPAN = 0.25;
// 飛ぶあいだに進める惑星の自転（DotPlanet の progress）
const FLIGHT_PROGRESS = 0.35;

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

// 点描の惑星（ページ全体で 1 つ）を持ち，ヒーローから自己紹介の脳の位置まで，スクロールに合わせて運ぶ．
// 自己紹介の固定表示が始まったあとは About が，その後は PlanetTail が惑星を預かる（sharedPlanet）．
// 自己紹介が固定表示でない（小画面・動きを減らす設定）ときは，惑星はヒーローと一緒に画面から出ていく
export function PlanetCarrier() {
  const planet = useRef<DotPlanetHandle>(null);

  useEffect(() => {
    const hero = document.getElementById('hero');
    const source = hero?.querySelector<HTMLElement>('[data-planet-start]');
    const heroStage = hero?.querySelector<HTMLElement>('[data-hero-stage]');
    if (!hero || !source || !heroStage) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    registerSharedPlanet(planet.current);

    const measure = () => {
      const handle = planet.current;
      if (!handle) return;
      const sourceBounds = source.getBoundingClientRect();
      const heroBounds = hero.getBoundingClientRect();
      const heroStageBounds = heroStage.getBoundingClientRect();
      const heroTop = heroBounds.top + window.scrollY;
      const startFrame = getHeroPlanetFrame({
        left: sourceBounds.left, top: heroTop + sourceBounds.top - heroStageBounds.top,
        width: sourceBounds.width, height: sourceBounds.height,
      }, document.documentElement.clientWidth, innerHeight);
      // ヒーローの中では，惑星はヒーローと一緒に流れる（文書の位置からいまの画面の位置へ直す）
      const heroFrame = { ...startFrame, top: startFrame.top - window.scrollY };
      const about = reduced.matches ? null : getAboutPlanetTarget();
      // 自己紹介が惑星を預かったあとは，ここでは何も書かない（同じ位置で引き継がれる）
      if (about?.owns) return;
      if (!about) {
        handle.setDetail(1);
        handle.setTone(1);
        handle.setHeroVisibility(Number(sourceBounds.bottom > 0));
        handle.setAutoRotate(!reduced.matches);
        handle.setFrame(heroFrame);
        handle.setProgress(0);
        return;
      }
      const startScroll = heroTop + innerHeight * FLIGHT_START_SHARE;
      const flight = clamp01((window.scrollY - startScroll) / Math.max(1, about.startScroll - startScroll));
      const fixedStart = { ...startFrame, top: startFrame.top - startScroll };
      const landing = clamp01((flight - LANDING_FROM) / LANDING_SPAN);
      const dark = document.documentElement.classList.contains('dark');
      handle.setDetail(getPlanetJourneyDetail(flight));
      handle.setTone(dark ? 1 - landing * landing * (3 - 2 * landing) : 1);
      handle.setHeroVisibility(clamp01((HERO_APPS_FADE_FROM - flight) / HERO_APPS_FADE_SPAN));
      handle.setAutoRotate(true);
      handle.setFrame(window.scrollY < startScroll ? heroFrame : getPlanetJourneyFrame(fixedStart, { left: about.left, top: about.top, size: about.size }, flight));
      handle.setProgress(flight * FLIGHT_PROGRESS);
    };

    const unsubscribe = subscribeToScroll(measure);
    const resize = new ResizeObserver(measure);
    resize.observe(source); resize.observe(hero);
    reduced.addEventListener('change', measure);
    window.addEventListener('pageshow', measure);
    measure();
    return () => {
      registerSharedPlanet(null);
      unsubscribe(); resize.disconnect();
      reduced.removeEventListener('change', measure);
      window.removeEventListener('pageshow', measure);
    };
  }, []);

  return (
    <div className="planet-carrier" aria-hidden="true">
      <DotPlanet ref={planet} className="showcase-planet" />
    </div>
  );
}
