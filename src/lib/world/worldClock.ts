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

// 雨の強さ（Hero の計器と水溜まり・ガラス水滴が共通で参照する）
export type WorldWeather = 'clear' | 'drizzle' | 'rain';
export const WORLD_WEATHERS: readonly WorldWeather[] = ['clear', 'drizzle', 'rain'];
export const WORLD_WEATHER_LABELS: Readonly<Record<WorldWeather, string>> = {
  clear: '雨上がり',
  drizzle: '小雨',
  rain: '本降り',
};
// 雨粒の発生頻度倍率（雨上がりは自動雨粒を止め，本降りは 2.35 倍で降らせる）
export const WORLD_WEATHER_RAIN_SCALE: Readonly<Record<WorldWeather, number>> = {
  clear: 0.08,
  drizzle: 1,
  rain: 2.35,
};
// 濡れたガラスの部品へ落ちる水滴の頻度倍率
export const WORLD_WEATHER_SPLASH_SCALE: Readonly<Record<WorldWeather, number>> = {
  clear: 0,
  drizzle: 1,
  rain: 2.4,
};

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
// undefined: pressCount 由来の時間帯を使う / TimeBand | null: Hero 計器などからの直接指定
let explicitTrialBand: TimeBand | null | undefined;
let transitionFrom: { weights: TimeBandWeights; sun: SunVector } | null = null;
let transitionStart = 0;
let transitionMs = WORLD_TIME_TRANSITION_MS;
const listeners = new Set<Listener>();

let currentWeather: WorldWeather = 'drizzle';
const weatherListeners = new Set<Listener>();

function now(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

function prefersReducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function getTrialBand(): TimeBand | null {
  if (explicitTrialBand !== undefined) return explicitTrialBand;
  return baseBand ? getTrialBandForPress(baseBand, pressCount) : null;
}

function notifyTimeListeners(): void {
  listeners.forEach((listener) => {
    try {
      listener();
    } catch {
      // 1 つの購読者の失敗で，ほかの部品の切り替えを止めない
    }
  });
}

function notifyWeatherListeners(): void {
  weatherListeners.forEach((listener) => {
    try {
      listener();
    } catch {
      // 1 つの購読者の失敗で，ほかの部品の切り替えを止めない
    }
  });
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
  if (explicitTrialBand !== undefined) {
    baseBand = explicitTrialBand ?? getTimeBandAt(getJapanHour(new Date()));
    pressCount = explicitTrialBand === null ? 0 : 1;
    explicitTrialBand = undefined;
  } else if (pressCount === 0) {
    baseBand = getTimeBandAt(getJapanHour(new Date()));
    pressCount = getNextPressCount(pressCount);
  } else {
    pressCount = getNextPressCount(pressCount);
  }
  if (pressCount === 0) baseBand = null;
  transitionFrom = { weights: current.weights, sun: current.sun };
  transitionStart = now();
  transitionMs = prefersReducedMotion() ? 0 : WORLD_TIME_TRANSITION_MS;
  notifyTimeListeners();
}

// Hero の雰囲気バーから特定の時間帯（または「今」の null）を直接選ぶ
export function setWorldTimeTrial(band: TimeBand | null): void {
  const current = getWorldTime();
  if (current.trialBand === band && explicitTrialBand === band) return;
  explicitTrialBand = band;
  if (band === null) {
    pressCount = 0;
    baseBand = null;
  } else {
    baseBand = band;
    pressCount = 1;
  }
  transitionFrom = { weights: current.weights, sun: current.sun };
  transitionStart = now();
  transitionMs = prefersReducedMotion() ? 0 : WORLD_TIME_TRANSITION_MS;
  notifyTimeListeners();
}

// 時間帯を試したとき（切り替えの始まり）に呼ばれる
export function subscribeWorldTime(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

// 今の雨の強さを取得・更新・購読する
export function getWorldWeather(): WorldWeather {
  return currentWeather;
}

export function setWorldWeather(weather: WorldWeather): void {
  if (currentWeather === weather) return;
  currentWeather = weather;
  notifyWeatherListeners();
}

export function subscribeWorldWeather(listener: Listener): () => void {
  weatherListeners.add(listener);
  return () => {
    weatherListeners.delete(listener);
  };
}
