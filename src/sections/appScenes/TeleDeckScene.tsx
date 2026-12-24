"use client";

import { useState, type ReactNode } from 'react';
import { Clock3, Keyboard, LayoutGrid } from 'lucide-react';
import styles from './AppScenes.module.css';

const DECK_VIEWS = [
  { id: 'panel', label: 'パネル', icon: LayoutGrid, alt: 'ウィンドウの配置，コピー，再生などのボタンが15個並ぶ操作パネル' },
  { id: 'keyboard', label: 'キーボード', icon: Keyboard, alt: 'US 配列のキーボードと，その下の広いトラックパッド' },
  { id: 'clock', label: '時計', icon: Clock3, alt: '大きなデジタル時計と，5分のタイマー' },
] as const;

// 左のボタンを押すと iPad の画面が切り替わる．ボタンの形は TeleDeck のパネルに合わせる
export function TeleDeckScene({ children }: { children: ReactNode }) {
  const [viewIndex, setViewIndex] = useState(0);
  return (
    <div className={styles.teledeck} data-testid="app-scene-teledeck">
      <div className={styles.ipad}>
        {DECK_VIEWS.map((view, index) => (
          <img key={view.id} src={`/projects/teledeck-screens/${view.id}.webp`} alt={view.alt} width={1280} height={883} decoding="async" data-active={index === viewIndex} aria-hidden={index !== viewIndex} />
        ))}
      </div>
      <div className={styles.deckKeys} role="group" aria-label="TeleDeck の画面を切り替える">
        {DECK_VIEWS.map((view, index) => {
          const Icon = view.icon;
          return (
            <button key={view.id} type="button" className="press-effect" aria-pressed={index === viewIndex} onClick={() => setViewIndex(index)}>
              <Icon size={24} aria-hidden="true" />
              {view.label}
            </button>
          );
        })}
      </div>
      <div className={styles.deckText}>
        {children}
        <p className={styles.captureNote}>シミュレータで撮影した画面です．ボタンの並びは撮影用の例で，Mac とは接続していません．</p>
      </div>
    </div>
  );
}
