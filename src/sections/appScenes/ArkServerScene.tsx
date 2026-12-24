"use client";

import { useState, type ReactNode } from 'react';
import styles from './AppScenes.module.css';

const SCREENS = '/projects/arkserver-screens';

// Mac と iPhone の画面を組にして切り替える
const ARK_VIEWS = [
  { id: 'library', label: '動画を選ぶ', mac: 'library.webp', macAlt: 'Mac の Ark Server．動画12本の一覧', phone: 'ios-home.webp', phoneAlt: 'iPhone の VideoPlayer．同じ動画が並ぶホーム画面' },
  { id: 'player', label: '再生する', mac: 'player.webp', macAlt: 'Mac の Ark Server で「夕景のグラデーション」を再生している画面', phone: 'ios-player.webp', phoneAlt: 'iPhone の VideoPlayer で同じ「夕景のグラデーション」を再生している画面' },
] as const;

// 夜の海を背に，Mac の大きな画面と手前の iPhone で同じ動画を見せる
export function ArkServerScene({ children }: { children: ReactNode }) {
  const [viewIndex, setViewIndex] = useState(0);
  return (
    <div className={styles.ark} data-testid="app-scene-arkserver">
      <div className={styles.arkMac}>
        {ARK_VIEWS.map((view, index) => (
          <img key={view.id} src={`${SCREENS}/${view.mac}`} alt={view.macAlt} width={840} height={525} decoding="async" data-active={index === viewIndex} aria-hidden={index !== viewIndex} />
        ))}
      </div>
      <div className={styles.arkPhone}>
        {ARK_VIEWS.map((view, index) => (
          <img key={view.id} src={`${SCREENS}/${view.phone}`} alt={view.phoneAlt} width={840} height={1826} decoding="async" data-active={index === viewIndex} aria-hidden={index !== viewIndex} />
        ))}
      </div>
      <div className={styles.arkText}>
        <div className={styles.arkControls}>
          <div className={styles.segmented} role="group" aria-label="Mac と iPhone の画面を切り替える">
            {ARK_VIEWS.map((view, index) => (
              <button key={view.id} type="button" className="press-effect" aria-pressed={index === viewIndex} onClick={() => setViewIndex(index)}>
                {view.label}
              </button>
            ))}
          </div>
          <p className={styles.captureNote}>Mac は実際のアプリ，iPhone はシミュレータの画面です．映っているのは撮影用の合成映像です．</p>
        </div>
        {children}
      </div>
    </div>
  );
}
