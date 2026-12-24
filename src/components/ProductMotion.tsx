'use client';

import { useEffect, useRef } from 'react';
import { isMotionPaused, subscribeMotionPreference } from '../lib/motionPreference';

// 詳細ページの静的な見出しやカードを，一度だけスクロールに合わせて現す．
// 3 列グリッドのカードが左右にすれ違って衝突しないよう，カードは下からの短い縦フェード（blur 4px）に統一する．
const PRODUCT_CARD_DURATION_MS = 300;
const PRODUCT_CARD_STAGGER_MS = 100;
const PRODUCT_CARD_MAX_STAGGER_INDEX = 3;
const PRODUCT_CARD_OFFSET_PX = 12;
const PRODUCT_CARD_BLUR_PX = 4;
const PRODUCT_HEADING_DURATION_MS = 520;
const PRODUCT_MOTION_EASING = 'cubic-bezier(0.2, 0, 0, 1)';

export function ProductMotion() {
  const marker = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const root = marker.current?.closest('article');
    if (!root || !('IntersectionObserver' in window)) return;

    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const elements = Array.from(root.querySelectorAll<HTMLElement>('[data-product-enter]'));
    const completed = new WeakSet<Element>();
    const animations = new Set<Animation>();
    let observer: IntersectionObserver | undefined;

    const configure = () => {
      observer?.disconnect();
      animations.forEach((animation) => animation.cancel());
      animations.clear();
      if (motion.matches || isMotionPaused()) return;

      observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting || completed.has(entry.target)) return;
          completed.add(entry.target);
          observer?.unobserve(entry.target);
          const element = entry.target as HTMLElement;
          if (!element.animate) return;
          const siblings = (element.closest('ul') ?? element.parentElement)?.querySelectorAll('[data-product-enter]');
          const index = siblings ? Array.from(siblings).indexOf(element) : 0;
          const declared = element.dataset.productEnter || '';
          const isHeading = declared === 'heading' || element.matches('h1, h2, h3, p, span');
          const keyframes: Keyframe[] = isHeading
            ? [
                { opacity: 0.1, transform: 'translateY(18px)', clipPath: 'inset(0 0 100% 0)' },
                { opacity: 1, transform: 'translateY(0)', clipPath: 'inset(0)' },
              ]
            : [
                { opacity: 0, transform: `translateY(${PRODUCT_CARD_OFFSET_PX}px)`, filter: `blur(${PRODUCT_CARD_BLUR_PX}px)` },
                { opacity: 1, transform: 'translateY(0)', filter: 'blur(0px)' },
              ];
          const animation = element.animate(keyframes, {
            duration: isHeading ? PRODUCT_HEADING_DURATION_MS : PRODUCT_CARD_DURATION_MS,
            delay: Math.min(index, PRODUCT_CARD_MAX_STAGGER_INDEX) * PRODUCT_CARD_STAGGER_MS,
            easing: PRODUCT_MOTION_EASING,
            fill: 'backwards',
          });
          animations.add(animation);
          animation.onfinish = () => animations.delete(animation);
          animation.oncancel = () => animations.delete(animation);
        });
      }, { threshold: 0.08, rootMargin: '0px 0px -5% 0px' });
      elements.forEach((element) => { if (!completed.has(element)) observer?.observe(element); });
    };

    configure();
    motion.addEventListener('change', configure);
    const unsubscribeMotion = subscribeMotionPreference(configure);
    return () => {
      observer?.disconnect();
      animations.forEach((animation) => animation.cancel());
      motion.removeEventListener('change', configure);
      unsubscribeMotion();
    };
  }, []);

  return <span ref={marker} hidden aria-hidden="true" />;
}
