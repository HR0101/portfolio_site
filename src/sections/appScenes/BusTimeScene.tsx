import type { ReactNode } from 'react';
import styles from './AppScenes.module.css';

// 朝の画面の隣に並べる，夕方と夜の画面（空はアプリの背景をそのまま敷く）
const LATER_SKIES = [
  { id: 'sunset', alt: '18時48分のホーム画面．赤い夕空の前に，19時10分発の便が出ている' },
  { id: 'night', alt: '21時33分のホーム画面．星空の前に，21時39分発の便が出ている' },
] as const;

// 朝・夕方・夜の空を帯にして並べ，同じアプリの一日を見せる
export function BusTimeScene({ media, children }: { media: ReactNode; children: ReactNode }) {
  return (
    <div className={styles.bus} data-testid="app-scene-bustimeapp">
      <div className={styles.skies}>
        {media}
        {LATER_SKIES.map(sky => (
          <div key={sky.id} className={styles.sky} data-sky={sky.id}>
            <img src={`/projects/bustimeapp-screens/${sky.id}.webp`} alt={sky.alt} width={840} height={1827} decoding="async" />
          </div>
        ))}
      </div>
      <div className={styles.busText}>{children}</div>
    </div>
  );
}
