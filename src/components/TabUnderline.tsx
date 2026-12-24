'use client';

import { useLayoutEffect, useRef } from 'react';
import styles from './TabUnderline.module.css';

interface TabUnderlineProps {
  // 選んでいるタブ．変わったときだけ線を滑らせる
  activeKey: string | number;
  // 文字の行の下端から線までの距離（px）
  gap: number;
}

// TabUnderline.module.css の .line の幅．実際の長さは scaleX で合わせる
const LINE_BASE_WIDTH = 100;

// タブの列の左上から見た位置．押している間の縮み（transform）には影響されない
function getOffsetWithin(element: HTMLElement, root: HTMLElement) {
  let left = 0;
  let top = 0;
  let node: Element | null = element;
  while (node instanceof HTMLElement && node !== root) {
    left += node.offsetLeft;
    top += node.offsetTop;
    node = node.offsetParent;
  }
  return { left, top };
}

// role="tablist" の直下に置く（親は position: relative）．文字の幅に合わせるので，タブの形からはみ出さない．
// 位置が決まるまでは，タブ自身の text-decoration が下線を受け持つ（親の data-underline で切り替える）
export function TabUnderline({ activeKey, gap }: TabUnderlineProps) {
  const lineRef = useRef<HTMLSpanElement>(null);
  const lastPlace = useRef({ top: Number.NaN, transform: '' });

  useLayoutEffect(() => {
    const line = lineRef.current;
    const root = line?.parentElement;
    if (!line || !root) return;

    const place = (canSlide: boolean) => {
      const label = root.querySelector<HTMLElement>('[role="tab"][aria-selected="true"] > span');
      if (!label) return;
      const offset = getOffsetWithin(label, root);
      const top = offset.top + label.offsetHeight + gap;
      const transform = `translate(${offset.left}px, ${top}px) scaleX(${label.offsetWidth / LINE_BASE_WIDTH})`;
      if (transform === lastPlace.current.transform) return;
      // 折り返した別の行へは，斜めに横切らせずにすぐ移す
      line.style.transition = canSlide && top === lastPlace.current.top ? '' : 'none';
      line.style.transform = transform;
      lastPlace.current = { top, transform };
    };

    place(true);
    root.dataset.underline = 'true';
    const observer = new ResizeObserver(() => place(false));
    observer.observe(root);
    root.querySelectorAll('[role="tab"]').forEach(tab => observer.observe(tab));
    return () => observer.disconnect();
  }, [activeKey, gap]);

  return <span ref={lineRef} className={styles.line} aria-hidden="true" />;
}
