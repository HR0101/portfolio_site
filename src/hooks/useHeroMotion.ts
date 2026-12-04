"use client";

import { useEffect, useRef } from 'react';
import { isMotionPaused, subscribeMotionPreference } from '../lib/motionPreference';

const EASE = 'cubic-bezier(.16,1,.3,1)';

// 雨の東京に統一された Hero の初回登場アニメーション（スクロール拘束は使わず即座に本文と作品を見せる）
export function useHeroMotion() {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const hero = ref.current;
    if (!hero) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const compact = matchMedia('(max-width: 760px)');
    let hasPlayed = false;
    let dispose = () => {};

    const setup = () => {
      dispose();
      if (reduced.matches || isMotionPaused()) return;
      const animations = new Set<Animation>();
      const play = (element: Element | null, keyframes: Keyframe[], options: KeyframeAnimationOptions) => {
        if (!element?.animate) return;
        const animation = element.animate(keyframes, { easing: EASE, ...options });
        animations.add(animation);
        animation.finished.then(() => { animations.delete(animation); animation.cancel(); }).catch(() => {});
      };
      if (!hasPlayed) {
        hasPlayed = true;
        hero.querySelectorAll('[data-hero-char]').forEach((element, index) => {
          play(element, [
            {
              transform: compact.matches
                ? 'translate3d(0,45%,0)'
                : `translate3d(${(index % 3 - 1) * 16}px,80%,0) rotateX(-55deg)`,
              opacity: 0.25,
            },
            { transform: 'none', opacity: 1 },
          ], { duration: compact.matches ? 420 : 560, delay: Math.min(index, 10) * 20, fill: 'backwards' });
        });
        hero.querySelectorAll('[data-hero-intro]').forEach((element, index) => {
          play(element, [
            { transform: 'translateY(14px)', opacity: 0.2 },
            { transform: 'none', opacity: 1 },
          ], { duration: 420, delay: Math.min(index, 4) * 55, fill: 'backwards' });
        });
        play(hero.querySelector('[data-hero-rule]'), [
          { transform: 'scaleX(0)', opacity: 1 },
          { transform: 'scaleX(1)', opacity: 1, offset: 0.75 },
          { transform: 'scaleX(1)', opacity: 0 },
        ], { duration: 650 });
      }
      const title = hero.querySelector<HTMLElement>('[data-hero-title]');
      const universe = hero.querySelector<HTMLElement>('[data-hero-universe]');
      const blue = hero.querySelector<HTMLElement>('[data-hero-blue]');
      const peach = hero.querySelector<HTMLElement>('[data-hero-peach]');
      const cue = hero.querySelector<HTMLElement>('[data-hero-cue]');
      const tracked = [title, universe, blue, peach, cue].filter((element): element is HTMLElement => element !== null);
      const previousStyles = tracked.map((element) => element.getAttribute('style'));

      const stageObserver = new IntersectionObserver(([entry]) => {
        hero.toggleAttribute('data-hero-active', entry.isIntersecting);
      });
      stageObserver.observe(hero);

      dispose = () => {
        stageObserver.disconnect();
        hero.removeAttribute('data-hero-active');
        animations.forEach((animation) => animation.cancel());
        tracked.forEach((element, index) => {
          const style = previousStyles[index];
          if (style === null) element.removeAttribute('style');
          else element.setAttribute('style', style);
        });
      };
    };

    setup();
    reduced.addEventListener('change', setup);
    compact.addEventListener('change', setup);
    const unsubscribeMotion = subscribeMotionPreference(setup);
    return () => {
      dispose();
      reduced.removeEventListener('change', setup);
      compact.removeEventListener('change', setup);
      unsubscribeMotion();
    };
  }, []);
  return ref;
}
