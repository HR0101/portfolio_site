'use client';

import { useState } from 'react';
import { useScrollLinked } from '../../../hooks/useScrollLinked';
import { usePrefersReducedMotion } from '../../../hooks/usePrefersReducedMotion';
import styles from './product.module.css';
import { MotionTabs } from '../../../components/MotionTabs';

// 話題ごとの半減期（日数）．アプリ内の判定と同じ考え方を，そのまま図にしている
const TOPICS = [
  { id: 'ai', label: 'AI・生成AI', halfLife: 120 },
  { id: 'tech', label: '技術一般', halfLife: 365 },
  { id: 'basics', label: '学術・基礎', halfLife: 1095 },
] as const;

// グラフの描画範囲．SVG は幅に合わせて縮むので，狭い画面では文字が読める大きさに残るよう，別の寸法で描く
interface ChartGeometry {
  width: number;
  height: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
}
const WIDE: ChartGeometry = { width: 560, height: 300, left: 46, right: 24, top: 18, bottom: 40 };
const NARROW: ChartGeometry = { width: 280, height: 232, left: 36, right: 20, top: 16, bottom: 36 };
// 横軸に取る日数の上限
const MAX_DAYS = 540;
// 横の目盛り（日数）
const DAY_TICKS = [0, 180, 360, 540];
// 曲線を折れ線で近似するときの分割数
const SAMPLE_COUNT = 96;
// 注釈と点・曲線のすき間
const CALLOUT_GAP = 12;
// 注釈を出し始める描画の進み具合
const CALLOUT_FROM = 0.45;

// 経過日数から鮮度スコア（0〜100）を求める
function freshnessAt(days: number, halfLife: number) {
  return 100 * Math.pow(0.5, days / halfLife);
}

function toX(days: number, geometry: ChartGeometry) {
  return geometry.left + (days / MAX_DAYS) * (geometry.width - geometry.left - geometry.right);
}

function toY(score: number, geometry: ChartGeometry) {
  return geometry.top + (1 - score / 100) * (geometry.height - geometry.top - geometry.bottom);
}

// 減衰カーブの折れ線を組み立てる
function buildCurve(halfLife: number, geometry: ChartGeometry) {
  const points: string[] = [];
  for (let index = 0; index <= SAMPLE_COUNT; index += 1) {
    const days = (index / SAMPLE_COUNT) * MAX_DAYS;
    points.push(`${toX(days, geometry).toFixed(2)},${toY(freshnessAt(days, halfLife), geometry).toFixed(2)}`);
  }
  return `M ${points.join(' L ')}`;
}

// 注釈の置き場所．半減期が横軸の右半分にあるときは，線の下の左側へ逃がして枠からはみ出さないようにする
function placeCallout(halfLife: number, geometry: ChartGeometry) {
  if (halfLife > MAX_DAYS) {
    return {
      x: toX(MAX_DAYS, geometry),
      y: toY(freshnessAt(MAX_DAYS, halfLife), geometry) + CALLOUT_GAP * 2.5,
      anchor: 'end' as const,
    };
  }
  const x = toX(halfLife, geometry);
  const y = toY(50, geometry);
  return halfLife > MAX_DAYS / 2
    ? { x: x - CALLOUT_GAP, y: y + CALLOUT_GAP * 2, anchor: 'end' as const }
    : { x: x + CALLOUT_GAP, y: y - CALLOUT_GAP, anchor: 'start' as const };
}

interface CurveChartProps {
  topic: (typeof TOPICS)[number];
  geometry: ChartGeometry;
  drawn: number;
  className: string;
}

function CurveChart({ topic, geometry, drawn, className }: CurveChartProps) {
  // 半減期が横軸の範囲を超える話題では，半分になる点は図の外にあるので印を付けない
  const isHalfInRange = topic.halfLife <= MAX_DAYS;
  const halfX = toX(topic.halfLife, geometry);
  const halfY = toY(50, geometry);
  const callout = placeCallout(topic.halfLife, geometry);
  const calloutOpacity = drawn > CALLOUT_FROM ? 1 : 0;

  return (
    <svg
      className={`${styles.chartSvg} ${className}`}
      viewBox={`0 0 ${geometry.width} ${geometry.height}`}
      role="img"
      aria-label={`${topic.label}の記事は，半減期${topic.halfLife}日で鮮度が半分になる減衰カーブを描く`}
    >
      {/* 横の目盛り線（0・50・100点） */}
      {[0, 50, 100].map((score) => (
        <g key={score}>
          <line
            x1={geometry.left}
            x2={geometry.width - geometry.right}
            y1={toY(score, geometry)}
            y2={toY(score, geometry)}
            className={styles.chartGrid}
          />
          <text x={geometry.left - 8} y={toY(score, geometry) + 4} textAnchor="end" className={styles.chartTick}>
            {score}
          </text>
        </g>
      ))}

      {/* 縦の目盛り（日数） */}
      {DAY_TICKS.map((days) => (
        <text key={days} x={toX(days, geometry)} y={geometry.height - 12} textAnchor="middle" className={styles.chartTick}>
          {days}日
        </text>
      ))}

      {/* 半減期の位置を示す補助線 */}
      {isHalfInRange && (
        <>
          <line x1={halfX} x2={halfX} y1={halfY} y2={toY(0, geometry)} className={styles.chartMarker} />
          <line x1={geometry.left} x2={halfX} y1={halfY} y2={halfY} className={styles.chartMarker} />
        </>
      )}

      {/* 減衰カーブ本体．pathLength を 1 に正規化して，進捗をそのまま描き出しに使う */}
      <path
        d={buildCurve(topic.halfLife, geometry)}
        className={styles.chartCurve}
        pathLength={1}
        strokeDasharray={1}
        strokeDashoffset={1 - drawn}
      />

      {isHalfInRange && <circle cx={halfX} cy={halfY} r={5} className={styles.chartDot} opacity={calloutOpacity} />}
      <text x={callout.x} y={callout.y} textAnchor={callout.anchor} className={styles.chartCallout} opacity={calloutOpacity}>
        {topic.halfLife}日で、半分に。
      </text>
    </svg>
  );
}

export function HalfLifeChart() {
  const [topicIndex, setTopicIndex] = useState(0);
  const prefersReducedMotion = usePrefersReducedMotion();
  // スクロールに合わせて曲線を左から描く
  const { ref, progress } = useScrollLinked<HTMLDivElement>('enter');
  const drawn = prefersReducedMotion ? 1 : progress;
  const topic = TOPICS[topicIndex];

  return (
    <div className={styles.chartCard} ref={ref}>
      <MotionTabs activeKey={topicIndex} className={styles.topicRow} role="group" aria-label="話題の種類を選ぶ">
        {TOPICS.map((item, index) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={index === topicIndex}
            onClick={() => setTopicIndex(index)}
          >
            {item.label}
            <small>{item.halfLife}日</small>
          </button>
        ))}
      </MotionTabs>

      {/* 画面の幅に合わせて，どちらか一方だけを出す（隠れているほうは読み上げにも出ない） */}
      <CurveChart topic={topic} geometry={WIDE} drawn={drawn} className={styles.chartWide} />
      <CurveChart topic={topic} geometry={NARROW} drawn={drawn} className={styles.chartNarrow} />

      <p className={styles.chartAxisNote}>
        横軸：公開からの経過日数／縦軸：鮮度スコア（補正前）
      </p>
    </div>
  );
}
