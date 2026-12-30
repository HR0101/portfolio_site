'use client';

import { useState } from 'react';
import { MODE_SIZE, SCREEN_DIR } from './screens';
import styles from './quickmemo.module.css';

const MODES = [
  { id: 'edit', label: '編集モード', alt: '見出しの # や表の縦線など，Markdown の記号が見えている編集モードのメモ' },
  { id: 'view', label: '閲覧モード', alt: '見出し，チェックボックス，表を整えて表示した閲覧モードのメモ' },
] as const;

// 同じメモの編集モードと閲覧モードを，アプリの ⌘E と同じように切り替える
export function ModeToggle() {
  const [activeId, setActiveId] = useState<(typeof MODES)[number]['id']>('view');
  return (
    <figure className={styles.modes}>
      <div className={styles.modeStack}>
        {MODES.map(mode => (
          <img
            key={mode.id}
            src={`${SCREEN_DIR}/mode-${mode.id}.webp`}
            alt={mode.alt}
            {...MODE_SIZE}
            loading="lazy"
            decoding="sync"
            data-active={mode.id === activeId}
            aria-hidden={mode.id !== activeId}
          />
        ))}
      </div>
      <div className={styles.segmented} role="group" aria-label="メモの表示を切り替える">
        {MODES.map(mode => (
          <button key={mode.id} type="button" className="press-effect" aria-pressed={mode.id === activeId} onClick={() => setActiveId(mode.id)}>
            {mode.label}
          </button>
        ))}
      </div>
    </figure>
  );
}
