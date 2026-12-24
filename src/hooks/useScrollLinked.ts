"use client";

import { useEffect, useRef, useState } from 'react';
import { clamp, subscribeToScroll } from '../lib/scrollObserver';

// 進捗の測り方
// - 'through': 要素が画面下端から入り，上端から抜けるまでを 0→1 とする（背景の視差向け）
// - 'enter': 要素の上端が画面下端に触れてから，画面の中ほどに来るまでを 0→1 とする（線を描く演出向け）
// - 'leave': 要素の上端が画面上端に達してから，1画面ぶんスクロールするまでを 0→1 とする（Hero の退場向け）
// - 'fill': 要素が画面の少し下から，下端が画面中ほどを抜けるまでを 0→1 とする（縦線を描く演出向け）
// - 'read': 要素が画面下寄りに現れてから，画面の6割ぶんスクロールする間を 0→1 とする（読ませる演出向け）
// - 'pin': 背の高い要素の上端が画面上端に達してから，下端が画面下端に達するまでを 0→1 とする（sticky で固定する演出向け）
export type ScrollLinkMode = 'through' | 'enter' | 'leave' | 'fill' | 'read' | 'pin';

// 'enter' モードで進捗が 1 になる位置（画面高さに対する割合）
const ENTER_COMPLETION_RATIO = 0.55;
// 'fill' モードで基準にする画面上の位置（画面高さに対する割合）
const FILL_REFERENCE_RATIO = 0.62;

// 進捗計算の共通ヘルパー（layout read 1 回から 0〜1 を算出）
export function computeScrollProgress(element: HTMLElement, mode: ScrollLinkMode): number {
  const bounds = element.getBoundingClientRect();
  const viewportHeight = window.innerHeight;

  if (mode === 'leave') {
    // 要素の上端が画面上端を通り過ぎた量を，画面1つぶんで正規化する
    return clamp(-bounds.top / viewportHeight);
  }

  if (mode === 'enter') {
    // 要素の上端が画面下端に触れてから，画面中ほどに達するまで
    const travelDistance = viewportHeight * ENTER_COMPLETION_RATIO;
    return clamp((viewportHeight - bounds.top) / (travelDistance + bounds.height));
  }

  if (mode === 'read') {
    // 要素の高さに関係なく，画面の6割ぶんスクロールする間で 0→1 にする
    const startY = viewportHeight * 0.78;
    const travelDistance = viewportHeight * 0.75;
    return clamp((startY - bounds.top) / travelDistance);
  }

  if (mode === 'pin') {
    // 固定表示している間（要素の高さから画面1つぶんを引いた距離）で正規化する
    const pinnedDistance = Math.max(bounds.height - viewportHeight, 1);
    return clamp(-bounds.top / pinnedDistance);
  }

  if (mode === 'fill') {
    // 画面の少し下に引いた基準線が，要素の上端から下端まで進む割合
    const referenceLineY = viewportHeight * FILL_REFERENCE_RATIO;
    return clamp((referenceLineY - bounds.top) / bounds.height);
  }

  // 'through': 要素が画面を通過し切るまでの全体を 0→1 とする
  return clamp((viewportHeight - bounds.top) / (viewportHeight + bounds.height));
}

// 要素のスクロール位置に連動した進捗（0〜1）を返すフック
export function useScrollLinked<T extends HTMLElement>(mode: ScrollLinkMode = 'through') {
  const ref = useRef<T | null>(null);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const element = ref.current;
    if (!element) {
      return;
    }

    let isNearViewport = true;
    let lastProgress = -1;
    const measureProgress = () => {
      if (!isNearViewport && lastProgress >= 0) return;
      const next = computeScrollProgress(element, mode);
      if (lastProgress >= 0 && Math.abs(next - lastProgress) < 0.001 && next !== 0 && next !== 1) return;
      if (next === lastProgress) return;
      lastProgress = next;
      setProgress(next);
    };

    const observer = new IntersectionObserver(
      ([entry]) => {
        isNearViewport = entry.isIntersecting;
        const next = computeScrollProgress(element, mode);
        if (next !== lastProgress) {
          lastProgress = next;
          setProgress(next);
        }
      },
      { rootMargin: '120px 0px' },
    );
    observer.observe(element);
    measureProgress();
    const unsubscribe = subscribeToScroll(measureProgress);
    return () => {
      observer.disconnect();
      unsubscribe();
    };
  }, [mode]);

  return { ref, progress };
}

// React の再レンダリングを起こさず，DOM スタイル等を直接書き換えるためのフック
export function useScrollLinkedEffect<T extends HTMLElement>(
  mode: ScrollLinkMode,
  onProgress: (progress: number, element: T) => void,
) {
  const ref = useRef<T | null>(null);
  const onProgressRef = useRef(onProgress);
  const lastProgressRef = useRef(-1);

  useEffect(() => {
    onProgressRef.current = onProgress;
    if (ref.current && lastProgressRef.current >= 0) {
      onProgress(lastProgressRef.current, ref.current);
    }
  }, [onProgress]);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    let isNearViewport = true;
    const apply = (force = false) => {
      if (!force && !isNearViewport && lastProgressRef.current >= 0) return;
      const next = computeScrollProgress(element, mode);
      if (!force && lastProgressRef.current >= 0 && Math.abs(next - lastProgressRef.current) < 0.0005 && next !== 0 && next !== 1) {
        return;
      }
      if (!force && next === lastProgressRef.current) return;
      lastProgressRef.current = next;
      onProgressRef.current(next, element);
    };

    const observer = new IntersectionObserver(
      ([entry]) => {
        isNearViewport = entry.isIntersecting;
        apply(true);
      },
      { rootMargin: '120px 0px' },
    );
    observer.observe(element);
    apply(true);
    const unsubscribe = subscribeToScroll(() => apply(false));
    return () => {
      observer.disconnect();
      unsubscribe();
    };
  }, [mode]);

  return ref;
}
