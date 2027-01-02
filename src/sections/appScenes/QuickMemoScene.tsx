"use client";

import { useState, type ReactNode } from 'react';
import styles from './AppScenes.module.css';

const MEMO_TABS = [
  {
    id: 'api', cli: 'Claude Code', alt: '黄色い付箋のメモ．ログインの修正の3項目のうち，1つに完了の印が付いている',
    request: '期限切れの判定を直す', answer: '直しました．token.ts:42',
  },
  {
    id: 'docs', cli: 'Codex CLI', alt: '青い付箋のメモ．READMEの更新の3項目のうち，1つに完了の印が付いている',
    request: 'スクリーンショットを撮り直す', answer: '4枚を差し替えました．',
  },
  {
    id: 'release', cli: 'Antigravity CLI', alt: '緑の付箋のメモ．リリース準備の3項目のうち，2つに完了の印が付いている',
    request: '変更履歴を更新', answer: 'CHANGELOG.md に追記しました．',
  },
] as const;

// 重ねた画像は，押した瞬間に空の紙が見えないよう，描画と同時に復号する（decoding="sync"）．
// 帯全体をターミナルの窓に見立て，上のタブを押すと，タブに付いたメモの実画面が入れ替わる
export function QuickMemoScene({ children }: { children: ReactNode }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const activeTab = MEMO_TABS[activeIndex];
  return (
    <div className={styles.quickmemo} data-testid="app-scene-quickmemo">
      <div className={styles.memoTabs} role="group" aria-label="ターミナルのタブを切り替える">
        {MEMO_TABS.map((tab, index) => (
          <button key={tab.id} type="button" aria-pressed={index === activeIndex} onClick={() => setActiveIndex(index)}>
            {tab.id}<span> — {tab.cli}</span>
          </button>
        ))}
      </div>
      <div className={styles.memoDesk}>
        <div className={styles.memoLog}>
          <p>{activeTab.request}</p>
          <p>{activeTab.answer}</p>
        </div>
        <div className={styles.memoSheets}>
          {MEMO_TABS.map((tab, index) => (
            <img key={tab.id} src={`/projects/quickmemo-screens/tab-${tab.id}.webp`} alt={tab.alt} width={800} height={440} loading="lazy" decoding="sync" data-active={index === activeIndex} aria-hidden={index !== activeIndex} />
          ))}
        </div>
      </div>
      <div className={styles.memoText}>
        {children}
        <p className={styles.captureNote}>メモは実際のアプリの画面で，文章は見本，テーマは「付箋」です．ターミナルはこのページ上での再現です．</p>
      </div>
    </div>
  );
}
