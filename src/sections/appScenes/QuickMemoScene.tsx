"use client";

import { useState, type ReactNode } from 'react';
import styles from './AppScenes.module.css';

const MEMO_TABS = [
  { id: 'api', alt: '黄色い付箋のメモ．ログインの修正の3項目のうち，1つに完了の印が付いている' },
  { id: 'docs', alt: '青い付箋のメモ．READMEの更新の3項目のうち，1つに完了の印が付いている' },
  { id: 'release', alt: '緑の付箋のメモ．リリース準備の3項目のうち，2つに完了の印が付いている' },
] as const;

// ターミナルのタブを選ぶと，そのタブに付いたメモの実画面が入れ替わる．
// 重ねた画像は，押した瞬間に空の紙が見えないよう，描画と同時に復号する（decoding="sync"）
export function QuickMemoScene({ children }: { children: ReactNode }) {
  const [activeIndex, setActiveIndex] = useState(0);
  return (
    <>
      <div className={`${styles.demo} ${styles.memoSheets}`} data-scene="quickmemo" data-testid="app-scene-quickmemo">
        {MEMO_TABS.map((tab, index) => (
          <img key={tab.id} src={`/projects/quickmemo-screens/tab-${tab.id}.webp`} alt={tab.alt} width={800} height={440} loading="lazy" decoding="sync" data-active={index === activeIndex} aria-hidden={index !== activeIndex} />
        ))}
      </div>
      <p className={`home-note ${styles.note}`}>メモは実際のアプリの画面で，文章は見本です．</p>
      <div className={styles.controls}>
        <div className="home-segments" role="group" aria-label="ターミナルのタブを切り替える">
          {MEMO_TABS.map((tab, index) => (
            <button key={tab.id} type="button" aria-pressed={index === activeIndex} onClick={() => setActiveIndex(index)}>{tab.id}</button>
          ))}
        </div>
        {children}
      </div>
    </>
  );
}
