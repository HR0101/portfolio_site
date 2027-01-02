'use client';

import { useState, type KeyboardEvent } from 'react';
import styles from './AppScenes.module.css';

// 使う順に並べた実画面．focus は，枠の中で見せたい所（画像の上からの割合）
const SCREENS = [
  { id: 'result', title: '集合駅の提案', text: '移動時間と位置関係の地図', width: 1400, height: 1057, focus: '0%', alt: 'EkiHub で東京・川崎・船橋の3駅から中心駅として豊洲が提案され，位置関係の地図が並ぶ結果画面' },
  { id: 'compare', title: '候補駅の比較', text: '所要時間・ばらつき・運賃', width: 1400, height: 1180, focus: '0%', alt: 'EkiHub で候補駅の平均所要時間・時間のばらつき・平均運賃を比べる表' },
  { id: 'input', title: '最寄駅を入力', text: '駅と人数，候補にする駅', width: 864, height: 1784, focus: '12%', alt: 'EkiHub で東京・川崎・船橋を最寄駅として入力した画面' },
] as const;

// EkiHub の実画面を，上の 3 つのタブで切り替える
export function EkiHubScreens() {
  const [active, setActive] = useState(0);

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const last = SCREENS.length - 1;
    const next = { ArrowRight: index === last ? 0 : index + 1, ArrowLeft: index === 0 ? last : index - 1, Home: 0, End: last }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setActive(next);
    document.getElementById(`ekihub-tab-${SCREENS[next].id}`)?.focus({ preventScroll: true });
  };

  return (
    <div className={styles.ekihub} data-testid="ekihub-screens">
      <div className={styles.ekihubTabs} role="tablist" aria-label="EkiHub の画面">
        {SCREENS.map((screen, index) => (
          <button
            key={screen.id}
            id={`ekihub-tab-${screen.id}`}
            type="button"
            role="tab"
            aria-selected={index === active}
            aria-controls="ekihub-panel"
            tabIndex={index === active ? 0 : -1}
            onClick={() => setActive(index)}
            onKeyDown={event => handleKeyDown(event, index)}
          >
            <strong>{screen.title}</strong>
            <span>{screen.text}</span>
          </button>
        ))}
      </div>
      <div id="ekihub-panel" role="tabpanel" aria-labelledby={`ekihub-tab-${SCREENS[active].id}`} className={styles.ekihubPanel}>
        {SCREENS.map((screen, index) => (
          <img
            key={screen.id}
            src={`/projects/ekihub-screens/${screen.id}.webp`}
            alt={screen.alt}
            width={screen.width}
            height={screen.height}
            loading="lazy"
            decoding="async"
            data-active={index === active}
            aria-hidden={index !== active}
            data-portrait={screen.height > screen.width}
            style={{ objectPosition: `50% ${screen.focus}` }}
          />
        ))}
      </div>
    </div>
  );
}
