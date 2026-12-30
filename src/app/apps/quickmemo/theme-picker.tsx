'use client';

import { useState } from 'react';
import { MEMO_THEMES, SCREEN_DIR, THEME_SIZE } from './screens';
import styles from './quickmemo.module.css';

const DEFAULT_THEME_ID = 'sticky-note';

// テーマを選ぶと，同じメモをそのテーマで表示した実際の画面に替わる
export function ThemePicker() {
  const [selectedId, setSelectedId] = useState(DEFAULT_THEME_ID);
  const selected = MEMO_THEMES.find(theme => theme.id === selectedId) ?? MEMO_THEMES[0];
  return (
    <div className={styles.themes}>
      <figure>
        <div className={styles.themeStack}>
          {MEMO_THEMES.map(theme => (
            <img
              key={theme.id}
              src={`${SCREEN_DIR}/theme-${theme.id}.webp`}
              alt={theme.id === selectedId ? `「${theme.name}」のテーマで表示したメモ` : ''}
              {...THEME_SIZE}
              loading="lazy"
              decoding="sync"
              data-active={theme.id === selectedId}
              aria-hidden={theme.id !== selectedId}
            />
          ))}
        </div>
        <figcaption role="status">{selected.note}</figcaption>
      </figure>
      <fieldset>
        <legend className="sr-only">テーマを選ぶ</legend>
        {MEMO_THEMES.map(theme => (
          <label key={theme.id} data-theme={theme.id}>
            <input
              type="radio"
              name="quickmemo-theme"
              value={theme.id}
              checked={theme.id === selectedId}
              onChange={() => setSelectedId(theme.id)}
            />
            <span className={styles.swatch} aria-hidden="true">あ</span>
            {theme.name}
          </label>
        ))}
      </fieldset>
    </div>
  );
}
