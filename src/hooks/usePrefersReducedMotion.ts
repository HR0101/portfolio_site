"use client";

import { useEffect, useState } from 'react';
import { isMotionPaused, subscribeMotionPreference } from '../lib/motionPreference';

// 視差効果を減らす設定のメディアクエリ
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

// OS の reduced-motion またはサイト内の「動きを止める」設定が有効かを返すフック．
export function usePrefersReducedMotion(): boolean {
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) {
      return;
    }

    const mediaQuery = window.matchMedia(REDUCED_MOTION_QUERY);
    const sync = () => setPrefersReducedMotion(mediaQuery.matches || isMotionPaused());
    sync();

    mediaQuery.addEventListener('change', sync);
    const unsubscribeMotion = subscribeMotionPreference(sync);
    return () => {
      mediaQuery.removeEventListener('change', sync);
      unsubscribeMotion();
    };
  }, []);

  return prefersReducedMotion;
}
