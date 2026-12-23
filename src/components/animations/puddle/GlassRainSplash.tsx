"use client";

import { useEffect, useRef } from 'react';
import { FEATURES } from '../../../config/features';
import { isMotionPaused } from '../../../lib/motionPreference';
import { getWorldWeather, subscribeWorldWeather, WORLD_WEATHER_SPLASH_SCALE } from '../../../lib/world/worldClock';
import styles from './GlassRainSplash.module.css';

// 濡れたガラスの部品に，ときどき小さな雨粒が当たって弾ける．
// IntersectionObserver で画面内の部品だけを追跡し，雨粒を出すときは，見えている部品の位置だけを測る．

// 雨粒が当たる間隔（ミリ秒．PC とスマホ）と，揺らぎの幅
const SPLASH_INTERVAL_MS = 1400;
const SPLASH_INTERVAL_COMPACT_MS = 3200;
const SPLASH_JITTER = 0.6;
// 弾ける輪が消えるまでの時間（GlassRainSplash.module.css の splash とそろえる）
const SPLASH_LIFETIME_MS = 700;
const SPLASH_TARGET_SELECTOR = '.glass-dense, .glass';
// 当たる場所：部品の上の縁から，この距離（px）までの帯
const SPLASH_EDGE_BAND_PX = 14;
// スマホとみなす幅
const COMPACT_MAX_WIDTH = 760;
// 雨粒を当てる部品の最小の大きさ（px）と，固定ナビの下にあたる上端の位置（px）
const SPLASH_MIN_WIDTH_PX = 60;
const SPLASH_MIN_HEIGHT_PX = 32;
const SPLASH_MIN_TOP_PX = 64;

// 雨粒を当ててよい部品か（小さすぎず，ナビに隠れず，画面に収まっている）
function canReceiveSplash(box: DOMRect): boolean {
  return (
    box.width > SPLASH_MIN_WIDTH_PX &&
    box.height > SPLASH_MIN_HEIGHT_PX &&
    box.top > SPLASH_MIN_TOP_PX &&
    box.bottom < window.innerHeight &&
    box.left >= 0 &&
    box.right <= window.innerWidth
  );
}

export function GlassRainSplash() {
  const layerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const layer = layerRef.current;
    if (!layer || !FEATURES.puddle) return;

    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const visibleTargets = new Set<HTMLElement>();
    const observedTargets = new Set<HTMLElement>();
    let timer = 0;

    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const element = entry.target as HTMLElement;
          if (entry.isIntersecting && element.isConnected) {
            visibleTargets.add(element);
          } else {
            visibleTargets.delete(element);
          }
        }
      },
      { threshold: 0.05 },
    );

    // 追跡する部品を最新にする：あとから現れた部品（タブの中身・ダイアログなど）を加え，外れた部品は手放す
    const syncTargets = () => {
      observedTargets.forEach((element) => {
        if (element.isConnected) return;
        intersectionObserver.unobserve(element);
        observedTargets.delete(element);
        visibleTargets.delete(element);
      });
      document.querySelectorAll<HTMLElement>(SPLASH_TARGET_SELECTOR).forEach((element) => {
        if (observedTargets.has(element)) return;
        observedTargets.add(element);
        intersectionObserver.observe(element);
      });
    };
    syncTargets();

    const schedule = () => {
      window.clearTimeout(timer);
      const scale = WORLD_WEATHER_SPLASH_SCALE[getWorldWeather()];
      if (scale <= 0) return;
      const base = (window.innerWidth <= COMPACT_MAX_WIDTH ? SPLASH_INTERVAL_COMPACT_MS : SPLASH_INTERVAL_MS) / scale;
      timer = window.setTimeout(splash, base * (1 - SPLASH_JITTER / 2 + Math.random() * SPLASH_JITTER));
    };

    const splash = () => {
      try {
        const scale = WORLD_WEATHER_SPLASH_SCALE[getWorldWeather()];
        if (scale > 0 && !document.hidden && !reduced.matches && !isMotionPaused()) {
          syncTargets();
          // 当ててよい部品だけに絞ってから 1 つ選ぶ（先に選ぶと，条件外だった回に雨粒が抜ける）
          const boxes = Array.from(visibleTargets, (element) => element.getBoundingClientRect()).filter(canReceiveSplash);
          if (boxes.length > 0) {
            const box = boxes[Math.floor(Math.random() * boxes.length)];
            const drop = document.createElement('span');
            drop.className = styles.drop;
            drop.style.left = `${box.left + 16 + Math.random() * Math.max(0, box.width - 32)}px`;
            drop.style.top = `${box.top + 4 + Math.random() * SPLASH_EDGE_BAND_PX}px`;
            layer.appendChild(drop);
            window.setTimeout(() => drop.remove(), SPLASH_LIFETIME_MS);
          }
        }
      } catch {
        // 1 回の失敗で雨を止めない
      }
      schedule();
    };

    schedule();
    const unsubscribeWeather = subscribeWorldWeather(schedule);
    return () => {
      window.clearTimeout(timer);
      unsubscribeWeather();
      intersectionObserver.disconnect();
      visibleTargets.clear();
      observedTargets.clear();
      layer.replaceChildren();
    };
  }, []);

  if (!FEATURES.puddle) return null;
  return <div ref={layerRef} className={styles.layer} aria-hidden="true" />;
}
