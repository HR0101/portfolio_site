"use client";

import React, { useCallback, useRef } from 'react';
import { useScrollLinkedEffect } from '../hooks/useScrollLinked';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion';

// スクロールしきったときの各効果の最大値
const MAX_TRANSLATE_PX = 90;
const MAX_SCALE_REDUCTION = 0.1;
// 透明になりきる進捗（1 未満にして，早めに消えるようにする）
const FADE_COMPLETION_PROGRESS = 0.85;

interface ScrollFadeOutProps {
  children: React.ReactNode;
  className?: string;
}

// スクロールして画面から離れるにつれ，中身が奥へ引いていく演出．
// 計測用の外側と，変形する内側を分けている（変形が計測に影響しないため）．
export function ScrollFadeOut({ children, className = '' }: ScrollFadeOutProps) {
  const prefersReducedMotion = usePrefersReducedMotion();
  const innerRef = useRef<HTMLDivElement | null>(null);

  const applyProgress = useCallback(
    (progress: number) => {
      const inner = innerRef.current;
      if (!inner) return;
      const effectiveProgress = prefersReducedMotion ? 0 : progress;
      const opacity = Math.max(1 - effectiveProgress / FADE_COMPLETION_PROGRESS, 0);
      const translateY = effectiveProgress * MAX_TRANSLATE_PX;
      const scale = 1 - effectiveProgress * MAX_SCALE_REDUCTION;
      inner.style.opacity = opacity.toFixed(3);
      inner.style.transform = `translate3d(0, ${translateY.toFixed(1)}px, 0) scale(${scale.toFixed(3)})`;
    },
    [prefersReducedMotion],
  );

  const ref = useScrollLinkedEffect<HTMLDivElement>('leave', applyProgress);

  return (
    <div ref={ref} className={className}>
      <div
        ref={innerRef}
        className="will-change-transform"
        style={{
          opacity: 1,
          transform: 'translate3d(0, 0.0px, 0) scale(1.000)',
        }}
      >
        {children}
      </div>
    </div>
  );
}
