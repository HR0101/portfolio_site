"use client";

import { useEffect, useRef, useState, type ReactNode } from 'react';
import styles from './AppScenes.module.css';

interface Thread { id: string; path: string; endX: number; endY: number }

// 糸の出どころ（要約の画面に対する 0〜1 の割合）．信頼度と鮮度の点数が並ぶカードの位置
const CREDIBILITY_START = { x: 0.041, y: 0.525 };
const FRESHNESS_START = { x: 0.516, y: 0.525 };
// 2 枚のカードの下の隙間．鮮度の糸は，信頼度の文字を隠さないようここを通す
const CARD_GAP_Y = 0.614;
// 糸を留める点を，紙片の縁から少し外へ出す量（px）
const PIN_OFFSET = 5;
// 鮮度の糸を留める高さ（紙片の下の縁からの距離．px）．上に重なる紙片の下を通す
const CURVE_PIN_LIFT = 20;
// 鮮度の糸が，画面を出てから紙片の高さへ寄るまでの横の長さ（px）．下の文章に重ならないよう短くする
const RISE_LENGTH = 96;

// 要約の画面の点数から，根拠のグラフへ糸を渡す
export function TsumugiScene({ media, hideThreads, children }: { media: ReactNode; hideThreads: boolean; children: ReactNode }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const radarRef = useRef<HTMLImageElement>(null);
  const curveRef = useRef<HTMLImageElement>(null);
  const [threads, setThreads] = useState<Thread[]>([]);

  useEffect(() => {
    const root = rootRef.current;
    const shot = root?.querySelector<HTMLImageElement>('[data-scene-shot]');
    const radar = radarRef.current;
    const curve = curveRef.current;
    if (!root || !shot || !radar || !curve) return;
    const measure = () => {
      const base = root.getBoundingClientRect();
      // 開く動きの途中（全体が少し縮んでいる間）に測っても，元の大きさの座標へ直す
      const scale = base.width / root.offsetWidth || 1;
      const toLocal = (node: Element) => {
        const rect = node.getBoundingClientRect();
        return { x: (rect.left - base.left) / scale, y: (rect.top - base.top) / scale, w: rect.width / scale, h: rect.height / scale };
      };
      const phone = toLocal(shot);
      const radarBox = toLocal(radar);
      const curveBox = toLocal(curve);
      const at = (point: { x: number; y: number }) => ({ x: phone.x + phone.w * point.x, y: phone.y + phone.h * point.y });
      const from = at(CREDIBILITY_START);
      const radarEnd = { x: radarBox.x + radarBox.w + PIN_OFFSET, y: radarBox.y + radarBox.h * 0.6 };
      const radarMid = (from.x + radarEnd.x) / 2;
      const fresh = at(FRESHNESS_START);
      const gapY = phone.y + phone.h * CARD_GAP_Y;
      const curveEnd = { x: curveBox.x + curveBox.w + PIN_OFFSET, y: curveBox.y + curveBox.h - CURVE_PIN_LIFT };
      const riseMid = phone.x - RISE_LENGTH / 2;
      setThreads([
        { id: 'credibility', path: `M${from.x} ${from.y} C${radarMid} ${from.y} ${radarMid} ${radarEnd.y} ${radarEnd.x} ${radarEnd.y}`, endX: radarEnd.x, endY: radarEnd.y },
        { id: 'freshness', path: `M${fresh.x} ${fresh.y} V${gapY - 6} Q${fresh.x} ${gapY} ${fresh.x - 6} ${gapY} H${phone.x} C${riseMid} ${gapY} ${riseMid} ${curveEnd.y} ${phone.x - RISE_LENGTH} ${curveEnd.y} H${curveEnd.x}`, endX: curveEnd.x, endY: curveEnd.y },
      ]);
    };
    const resize = new ResizeObserver(measure);
    for (const node of [root, shot, radar, curve]) resize.observe(node);
    return () => resize.disconnect();
  }, []);

  return (
    <div ref={rootRef} className={styles.tsumugi} data-testid="app-scene-tsumugi">
      <div className={styles.clippings}>
        <img ref={curveRef} src="/projects/tsumugi-screens/half-life-chart.webp" alt="鮮度の根拠．半減期120日の曲線の上で，公開から96日の記事が57点になるグラフ" width={770} height={640} decoding="async" className={styles.curveClip} />
        <img ref={radarRef} src="/projects/tsumugi-screens/radar-chart.webp" alt="信頼度の根拠．発信元60，透明性90，論拠18，中立性88のレーダーチャート" width={770} height={702} decoding="async" className={styles.radarClip} />
      </div>
      {media}
      <svg className={styles.threads} data-hidden={hideThreads} aria-hidden="true" focusable="false">
        {threads.map(thread => (
          <g key={thread.id} data-thread={thread.id}>
            <path d={thread.path} pathLength={1} />
            <circle cx={thread.endX} cy={thread.endY} r={4} />
          </g>
        ))}
      </svg>
      <div className={styles.tsumugiText}>{children}</div>
    </div>
  );
}
