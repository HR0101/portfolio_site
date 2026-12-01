// 日本の今の時刻で変わる世界の「時計」（ブラウザの中だけ．ページを開いている間だけ試した時間帯を覚える）．
// 水溜まり（路地の明かり・空の映り込み・雨）と点描の惑星（昼と夜の境）とフッターの名前の光が，ここから同じ時刻を読む．
// フッターの時計を押すと時間帯を順に試せる（5 回目で今に戻る．読み直すと今）．切り替えは約 1.2 秒でなめらかに混ぜる．
import {
  formatJapanTime,
  getDominantTimeBand,
  getJapanHour,
  getNextPressCount,
  getSunVector,
  getTimeBandAt,
  getTimeBandWeights,
  getTrialBandForPress,
  getTrialDate,
  mixSunVectors,
  mixTimeBandWeights,
  type SunVector,
  type TimeBand,
  type TimeBandWeights,
} from './timeOfDay';

// 時間帯を切り替えたときに混ぜる時間（ミリ秒）
export const WORLD_TIME_TRANSITION_MS = 1200;

export interface WorldTimeState {
  // 今の見え方の重み（切り替えの途中は混ざる）
  weights: TimeBandWeights;
  // 今の太陽の向き（切り替えの途中は回って動く）
  sun: SunVector;
  // 時計に出す時刻（試しているときはその時間帯の代表の時刻）
  clockText: string;
  // いま試している時間帯（null は今）
  trialBand: TimeBand | null;
  // いちばん重い時間帯（読み上げに使う）
  band: TimeBand;
  // 切り替えの途中か（途中は毎フレーム描き直す）
  transitioning: boolean;
}

type Listener = () => void;

let pressCount = 0;
let baseBand: TimeBand | null = null;
let transitionFrom: { weights: TimeBandWeights; sun: SunVector } | null = null;
let transitionStart = 0;
let transitionMs = WORLD_TIME_TRANSITION_MS;
const listeners = new Set<Listener>();

function now(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

function prefersReducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function getTrialBand(): TimeBand | null {
  return baseBand ? getTrialBandForPress(baseBand, pressCount) : null;
}

// 切り替えの途中を除いた，目標の見え方
function getTargetState(date: Date) {
  const trialBand = getTrialBand();
  const effective = trialBand ? getTrialDate(trialBand, date) : date;
  return {
    trialBand,
    effective,
    weights: getTimeBandWeights(getJapanHour(effective)),
    sun: getSunVector(effective),
  };
}

function easeInOut(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

// 今の世界の時刻（毎フレーム呼んでよい軽さ）
export function getWorldTime(atMs: number = now()): WorldTimeState {
  const date = new Date();
  const target = getTargetState(date);
  let weights = target.weights;
  let sun = target.sun;
  let transitioning = false;
  if (transitionFrom) {
    const progress = transitionMs > 0 ? (atMs - transitionStart) / transitionMs : 1;
    if (progress >= 1) {
      transitionFrom = null;
    } else {
      const eased = easeInOut(Math.max(0, progress));
      weights = mixTimeBandWeights(transitionFrom.weights, target.weights, eased);
      sun = mixSunVectors(transitionFrom.sun, target.sun, eased);
      transitioning = true;
    }
  }
  const band = getDominantTimeBand(weights);
  return { weights, sun, clockText: formatJapanTime(target.effective), trialBand: target.trialBand, band, transitioning };
}

// フッターの時計を押したとき：次の時間帯を試す（5 回目で今に戻る）
export function cycleWorldTimeTrial(): void {
  const current = getWorldTime();
  if (pressCount === 0) baseBand = getTimeBandAt(getJapanHour(new Date()));
  pressCount = getNextPressCount(pressCount);
  if (pressCount === 0) baseBand = null;
  transitionFrom = { weights: current.weights, sun: current.sun };
  transitionStart = now();
  transitionMs = prefersReducedMotion() ? 0 : WORLD_TIME_TRANSITION_MS;
  listeners.forEach((listener) => {
    try {
      listener();
    } catch {
      // 1 つの購読者の失敗で，ほかの部品の切り替えを止めない
    }
  });
}

// 時間帯を試したとき（切り替えの始まり）に呼ばれる
export function subscribeWorldTime(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
