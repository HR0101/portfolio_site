'use client';

import { useEffect, useRef } from 'react';
import { DotPlanet, type DotPlanetHandle } from './DotPlanet';
import { subscribeToScroll } from '../lib/scrollObserver';
import { getHeroPlanetFrame } from '../lib/planetJourney';
import { isMotionPaused, subscribeMotionPreference } from '../lib/motionPreference';
import { registerSharedPlanet } from '../lib/sharedPlanet';
import './PlanetCarrier.css';

// 点描の惑星（ページ全体で 1 つ）を持ち，ヒーローの位置に置く．
// 2026-12-02 から（ユーザー指定「惑星は Hero のところで固定」）：惑星はヒーローから動かさず，ヒーローと一緒に流れて画面から出ていく．
// 自己紹介の脳は惑星から作らず無から現れ（About），フッターの名前も最初からそこにある（PlanetTail は置かない）．
// 前の「ヒーローから自己紹介の脳の位置まで運ぶ」計算（planetJourney の getPlanetJourneyFrame など）は，単体テストのために残してある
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
      // 惑星はヒーローと一緒に流れる（文書の位置からいまの画面の位置へ直す）
      handle.setDetail(1);
      handle.setTone(1);
      handle.setHeroVisibility(Number(sourceBounds.bottom > 0));
      handle.setAutoRotate(!reduced.matches && !isMotionPaused());
      handle.setFrame({ ...startFrame, top: startFrame.top - window.scrollY });
      handle.setProgress(0);
    };

    const unsubscribe = subscribeToScroll(measure);
    const resize = new ResizeObserver(measure);
    resize.observe(source); resize.observe(hero);
    reduced.addEventListener('change', measure);
    const unsubscribeMotion = subscribeMotionPreference(measure);
    window.addEventListener('pageshow', measure);
    measure();
    return () => {
      registerSharedPlanet(null);
      unsubscribe(); resize.disconnect();
      reduced.removeEventListener('change', measure);
      unsubscribeMotion();
      window.removeEventListener('pageshow', measure);
    };
  }, []);

  return (
    <div className="planet-carrier" aria-hidden="true">
      <DotPlanet ref={planet} className="showcase-planet" />
    </div>
  );
}
