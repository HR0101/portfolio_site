"use client";

import React, { useCallback, useRef } from 'react';
import { useScrollLinkedEffect } from '../hooks/useScrollLinked';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion';

interface ScrollZoomProps {
  children: React.ReactNode;
  // 画面に入った瞬間の縮尺（1 で等倍）
  fromScale?: number;
  // 画面に入った瞬間の傾き（度）．奥から起き上がるように見せる
  fromTiltDeg?: number;
  className?: string;
}

// 画面に入るにつれて，奥から手前へ起き上がりながら等倍に近づく．
// 計測用の外側と変形用の内側を分け，自分の変形が計測値を揺らさないようにしている．
export function ScrollZoom({ children, fromScale = 0.76, fromTiltDeg = 20, className = '' }: ScrollZoomProps) {
  const prefersReducedMotion = usePrefersReducedMotion();
  const innerRef = useRef<HTMLDivElement | null>(null);

  const applyProgress = useCallback(
    (progress: number) => {
      const inner = innerRef.current;
      if (!inner) return;
      // 終盤ほどゆっくり止まるように，3乗で減速させる
      const easedProgress = prefersReducedMotion ? 1 : 1 - Math.pow(1 - progress, 3);
      const scale = fromScale + (1 - fromScale) * easedProgress;
      const tilt = fromTiltDeg * (1 - easedProgress);
      inner.style.transform = `rotateX(${tilt.toFixed(2)}deg) scale(${scale.toFixed(3)})`;
    },
    [fromScale, fromTiltDeg, prefersReducedMotion],
  );

  const ref = useScrollLinkedEffect<HTMLDivElement>('enter', applyProgress);
  const initialEased = prefersReducedMotion ? 1 : 0;
  const initialScale = fromScale + (1 - fromScale) * initialEased;
  const initialTilt = fromTiltDeg * (1 - initialEased);

  return (
    <div ref={ref} className={className} style={{ perspective: '1400px' }}>
      <div
        ref={innerRef}
        className="scroll-zoom-inner w-full h-full will-change-transform"
        style={{
          transform: `rotateX(${initialTilt.toFixed(2)}deg) scale(${initialScale.toFixed(3)})`,
          transformOrigin: '50% 100%',
        }}
      >
        {children}
      </div>
    </div>
  );
}
