"use client";

import { useEffect, useRef } from 'react';
import { FEATURES } from '../../../config/features';
import { isMotionPaused } from '../../../lib/motionPreference';
import { getWorldWeather, subscribeWorldWeather, WORLD_WEATHER_SPLASH_SCALE } from '../../../lib/world/worldClock';
import styles from './GlassRainSplash.module.css';

// 濡れたガラスの部品に，ときどき小さな雨粒が当たって弾ける（2026-12-02．ユーザー指定「部品が雨を受ける」）．
// 部品の上の縁の近く（文字の少ない所）に，画面に固定した重ね層の上で小さな輪を一瞬だけ広げる．文字には重ねない．
// 画面に見えている部品だけ・タブが見えているときだけ・動きを減らす設定では出さない．スマホは間隔を長くして軽くする

// 雨粒が当たる間隔（ミリ秒．PC とスマホ）と，揺らぎの幅
const SPLASH_INTERVAL_MS = 1400;
const SPLASH_INTERVAL_COMPACT_MS = 3200;
const SPLASH_JITTER = 0.6;
// 弾ける輪が消えるまでの時間（CSS のアニメーションとそろえる）
const SPLASH_LIFETIME_MS = 700;
// 雨粒が当たる部品
const SPLASH_TARGET_SELECTOR = '.glass-dense, .glass';
// 当たる場所：部品の上の縁から，この距離（px）までの帯
const SPLASH_EDGE_BAND_PX = 14;
// スマホとみなす幅
const COMPACT_MAX_WIDTH = 760;

export function GlassRainSplash() {
  const layerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const layer = layerRef.current;
    if (!layer) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let timer = 0;

    const schedule = () => {
      window.clearTimeout(timer);
      const scale = WORLD_WEATHER_SPLASH_SCALE[getWorldWeather()];
      if (scale <= 0) return;
      const base = (window.innerWidth <= COMPACT_MAX_WIDTH ? SPLASH_INTERVAL_COMPACT_MS : SPLASH_INTERVAL_MS) / scale;
      timer = window.setTimeout(splash, base * (1 - SPLASH_JITTER / 2 + Math.random() * SPLASH_JITTER));
    };

    // 画面に見えている部品を 1 つ選び，上の縁の近くに輪を出す
    const splash = () => {
      try {
        const scale = WORLD_WEATHER_SPLASH_SCALE[getWorldWeather()];
        if (scale > 0 && !document.hidden && !reduced.matches && !isMotionPaused()) {
          const targets = Array.from(document.querySelectorAll<HTMLElement>(SPLASH_TARGET_SELECTOR)).filter((element) => {
            const box = element.getBoundingClientRect();
            return box.width > 60 && box.height > 32 && box.top > 64 && box.bottom < window.innerHeight && box.left >= 0 && box.right <= window.innerWidth;
          });
          if (targets.length > 0) {
            const target = targets[Math.floor(Math.random() * targets.length)];
            const box = target.getBoundingClientRect();
            const drop = document.createElement('span');
            drop.className = styles.drop;
            drop.style.left = `${box.left + 16 + Math.random() * Math.max(0, box.width - 32)}px`;
            drop.style.top = `${box.top + 4 + Math.random() * SPLASH_EDGE_BAND_PX}px`;
            layer.appendChild(drop);
            window.setTimeout(() => drop.remove(), SPLASH_LIFETIME_MS);
          }
        }
      } catch {
        // 1 回の失敗で雨を止めない（次の雨粒はそのまま予定する）
      }
      schedule();
    };

    if (FEATURES.puddle) schedule();
    const unsubscribeWeather = FEATURES.puddle ? subscribeWorldWeather(schedule) : () => {};
    return () => {
      window.clearTimeout(timer);
      unsubscribeWeather();
      layer.replaceChildren();
    };
  }, []);

  if (!FEATURES.puddle) return null;
  return <div ref={layerRef} className={styles.layer} aria-hidden="true" />;
}
