"use client";

import React, { useCallback, useRef } from 'react';
import { useScrollLinkedEffect } from '../hooks/useScrollLinked';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion';

interface ScrollRotateProps {
  children: React.ReactNode;
  // スクロール全体で回す角度（度．負の値で逆回転）
  degrees?: number;
  className?: string;
}

// スクロール量に比例して中身を回転させるラッパー．
// 計測用（外側）と回転用（内側）を分け，回転が計測に影響しないようにしている．
export function ScrollRotate({ children, degrees = 90, className = '' }: ScrollRotateProps) {
  const prefersReducedMotion = usePrefersReducedMotion();
  const innerRef = useRef<HTMLDivElement | null>(null);

  const applyProgress = useCallback(
    (progress: number) => {
      const inner = innerRef.current;
      if (!inner) return;
      const rotation = prefersReducedMotion ? 0 : progress * degrees;
      inner.style.transform = `rotate(${rotation.toFixed(2)}deg)`;
    },
    [degrees, prefersReducedMotion],
  );

  const ref = useScrollLinkedEffect<HTMLDivElement>('leave', applyProgress);

  return (
    <div ref={ref} className={className}>
      <div
        ref={innerRef}
        className="w-full h-full will-change-transform"
        style={{ transform: 'rotate(0.00deg)' }}
      >
        {children}
      </div>
    </div>
  );
}
