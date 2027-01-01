"use client";

import { useEffect, useRef, useState } from 'react';
import { ArrowUp } from 'lucide-react';
import { subscribeToScroll } from '../lib/scrollObserver';
import { navigateToSection } from '../lib/sectionNavigation';

// このスクロール量（ピクセル）を超えたところで，上へ戻り始めたらボタンを表示する
const SHOW_AFTER_SCROLL_PX = 600;
// 指やホイールの細かな揺れで出入りしないよう，これより小さな動きは向きの判定に使わない
const DIRECTION_THRESHOLD_PX = 12;

// 画面右下に現れる「先頭へ戻る」ボタン．
// 読み進めている間は作品の画面に重ならないよう隠し，上へ戻り始めたときだけ出す．
export function BackToTopButton() {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    let lastScrollY = window.scrollY;
    return subscribeToScroll(() => {
      const scrollY = window.scrollY;
      if (scrollY <= SHOW_AFTER_SCROLL_PX) {
        lastScrollY = scrollY;
        setIsVisible(false);
        return;
      }
      if (Math.abs(scrollY - lastScrollY) < DIRECTION_THRESHOLD_PX) return;
      // キーボードで選んでいる間は，下へ動いても消さない
      setIsVisible(scrollY < lastScrollY || document.activeElement === buttonRef.current);
      lastScrollY = scrollY;
    });
  }, []);

  const handleClick = () => {
    if (document.getElementById('hero') && navigateToSection('hero')) return;
    window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  };

  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={handleClick}
      aria-label="ページ先頭へ戻る"
      tabIndex={isVisible ? 0 : -1}
      aria-hidden={!isVisible}
      data-testid="back-to-top"
      className={`back-to-top fixed bottom-5 right-5 sm:bottom-8 sm:right-8 z-50 w-12 h-12 flex items-center justify-center ${isVisible ? 'is-visible' : 'pointer-events-none'}`}
    >
      <ArrowUp className="back-to-top-arrow w-4 h-4" aria-hidden="true" />
    </button>
  );
}
