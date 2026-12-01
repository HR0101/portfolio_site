// 日本の今の時刻で変わる世界（2026-12-02．ユーザー指定「日本の今の時刻で路地が変わる」）の純粋関数．
// 時間帯（明け方・昼・夕暮れ・夜）の重みと，実際の太陽の位置（真下の緯度・経度）を計算する．
// 単体テスト（tests/world-time-of-day.test.mjs）が 1 ファイルずつ読み込むため，ほかのファイルを import しない．

export type TimeBand = 'dawn' | 'day' | 'dusk' | 'night';

// 1 日の順に並べた時間帯
export const TIME_BANDS: readonly TimeBand[] = ['dawn', 'day', 'dusk', 'night'];

// 時間帯の始まり（日本時間の時）．明け方 4〜7 時・昼 7〜16 時・夕暮れ 16〜19 時・夜 19〜4 時
export const TIME_BAND_START_HOURS: Readonly<Record<TimeBand, number>> = { dawn: 4, day: 7, dusk: 16, night: 19 };

// 時計で試すときの代表の時刻（日本時間の 0 時からの分）．05:30・12:00・17:30・22:00
export const TIME_BAND_TRIAL_MINUTES: Readonly<Record<TimeBand, number>> = { dawn: 330, day: 720, dusk: 1050, night: 1320 };

// 読み上げで伝える時間帯の名前
export const TIME_BAND_LABELS: Readonly<Record<TimeBand, string>> = { dawn: '明け方', day: '昼', dusk: '夕暮れ', night: '夜' };

// 境目の前後で混ぜる幅（時間）．境目の 30 分前から 30 分後までの 1 時間で入れ替わる
export const TIME_BAND_BLEND_HOURS = 1;

// 日本時間は UTC+9（夏時間なし）
export const JAPAN_UTC_OFFSET_HOURS = 9;

const MS_PER_HOUR = 3_600_000;
const MS_PER_MINUTE = 60_000;
const HOURS_PER_DAY = 24;
const DEGREES_PER_HOUR = 15;
const DAYS_PER_YEAR = 365;

export type TimeBandWeights = Record<TimeBand, number>;

export interface SunVector {
  x: number;
  y: number;
  z: number;
}

// 日本時間の時（0 以上 24 未満の小数）
export function getJapanHour(date: Date): number {
  const time = date.getTime();
  if (!Number.isFinite(time)) return 0;
  const hours = time / MS_PER_HOUR + JAPAN_UTC_OFFSET_HOURS;
  return ((hours % HOURS_PER_DAY) + HOURS_PER_DAY) % HOURS_PER_DAY;
}

// 日本時間の「時:分」（ゼロ埋め 2 桁）
export function formatJapanTime(date: Date): string {
  const hour = getJapanHour(date);
  const whole = Math.floor(hour * 60 + 1e-6);
  const hh = Math.floor(whole / 60) % HOURS_PER_DAY;
  const mm = whole % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

// 時刻の差を -12〜+12 時間に折り返す（日をまたぐ夜の帯を扱うため）
function wrapHours(value: number): number {
  return ((((value + HOURS_PER_DAY / 2) % HOURS_PER_DAY) + HOURS_PER_DAY) % HOURS_PER_DAY) - HOURS_PER_DAY / 2;
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = Math.min(1, Math.max(0, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

// 境目 boundary を過ぎた度合い（0〜1）．前後 30 分でなめらかに変わる
function passed(hour: number, boundary: number): number {
  const half = TIME_BAND_BLEND_HOURS / 2;
  return smoothstep(-half, half, wrapHours(hour - boundary));
}

// 時間帯ごとの重み（合計 1）．境目の前後 1 時間で隣の時間帯と混ざる
export function getTimeBandWeights(hour: number): TimeBandWeights {
  const safeHour = Number.isFinite(hour) ? hour : 0;
  const weights = {} as TimeBandWeights;
  let total = 0;
  TIME_BANDS.forEach((band, index) => {
    const start = TIME_BAND_START_HOURS[band];
    const end = TIME_BAND_START_HOURS[TIME_BANDS[(index + 1) % TIME_BANDS.length]];
    const weight = passed(safeHour, start) * (1 - passed(safeHour, end));
    weights[band] = weight;
    total += weight;
  });
  TIME_BANDS.forEach((band) => {
    weights[band] = total > 0 ? weights[band] / total : band === 'night' ? 1 : 0;
  });
  return weights;
}

// いちばん重い時間帯
export function getDominantTimeBand(weights: TimeBandWeights): TimeBand {
  return TIME_BANDS.reduce((best, band) => (weights[band] > weights[best] ? band : best), TIME_BANDS[0]);
}

// 日本時間の時刻から，その時刻の時間帯（境目はちょうどその時から次の帯）
export function getTimeBandAt(hour: number): TimeBand {
  const safeHour = Number.isFinite(hour) ? ((hour % HOURS_PER_DAY) + HOURS_PER_DAY) % HOURS_PER_DAY : 0;
  for (let index = TIME_BANDS.length - 1; index >= 0; index -= 1) {
    if (safeHour >= TIME_BAND_START_HOURS[TIME_BANDS[index]]) return TIME_BANDS[index];
  }
  return 'night';
}

// 時計を押した回数（0〜4）から，試す時間帯を返す：今の次の時間帯から始めて 4 つ回り，0（5 回目）で今に戻る（null）
export function getTrialBandForPress(nowBand: TimeBand, pressCount: number): TimeBand | null {
  if (!Number.isInteger(pressCount) || pressCount <= 0 || pressCount > TIME_BANDS.length) return null;
  const start = Math.max(0, TIME_BANDS.indexOf(nowBand));
  return TIME_BANDS[(start + pressCount) % TIME_BANDS.length];
}

// 次に押したときの回数（4 の次は 0 ＝ 今に戻る）
export function getNextPressCount(pressCount: number): number {
  const safe = Number.isInteger(pressCount) && pressCount >= 0 ? pressCount : 0;
  return (safe + 1) % (TIME_BANDS.length + 1);
}

// 試す時間帯の代表の時刻（今日の日本の日付で）
export function getTrialDate(band: TimeBand, now: Date): Date {
  const time = now.getTime();
  const safeTime = Number.isFinite(time) ? time : 0;
  const japanMidnight = safeTime - getJapanHour(new Date(safeTime)) * MS_PER_HOUR;
  return new Date(japanMidnight + TIME_BAND_TRIAL_MINUTES[band] * MS_PER_MINUTE);
}

// 太陽が真上にある地点（緯度・経度．度）．NOAA の近似式（外部の API は使わない）
export function getSubsolarPoint(date: Date): { latitude: number; longitude: number } {
  const time = date.getTime();
  const safe = new Date(Number.isFinite(time) ? time : 0);
  const startOfYear = Date.UTC(safe.getUTCFullYear(), 0, 1);
  const dayOfYear = Math.floor((safe.getTime() - startOfYear) / (MS_PER_HOUR * HOURS_PER_DAY)) + 1;
  const utcHours = safe.getUTCHours() + safe.getUTCMinutes() / 60 + safe.getUTCSeconds() / 3600;
  const gamma = (2 * Math.PI / DAYS_PER_YEAR) * (dayOfYear - 1 + (utcHours - 12) / HOURS_PER_DAY);
  const equationOfTimeMinutes = 229.18 * (0.000075 + 0.001868 * Math.cos(gamma) - 0.032077 * Math.sin(gamma)
    - 0.014615 * Math.cos(2 * gamma) - 0.040849 * Math.sin(2 * gamma));
  const declination = 0.006918 - 0.399912 * Math.cos(gamma) + 0.070257 * Math.sin(gamma)
    - 0.006758 * Math.cos(2 * gamma) + 0.000907 * Math.sin(2 * gamma)
    - 0.002697 * Math.cos(3 * gamma) + 0.00148 * Math.sin(3 * gamma);
  const longitude = wrapDegrees(-DEGREES_PER_HOUR * (utcHours - 12 + equationOfTimeMinutes / 60));
  return { latitude: declination * 180 / Math.PI, longitude };
}

function wrapDegrees(value: number): number {
  return ((((value + 180) % 360) + 360) % 360) - 180;
}

// 太陽の向き（惑星の点と同じ座標：x = cos(緯度)·sin(経度)，y = sin(緯度)，z = cos(緯度)·cos(経度)）
export function getSunVector(date: Date): SunVector {
  const { latitude, longitude } = getSubsolarPoint(date);
  const lat = latitude * Math.PI / 180;
  const lon = longitude * Math.PI / 180;
  return { x: Math.cos(lat) * Math.sin(lon), y: Math.sin(lat), z: Math.cos(lat) * Math.cos(lon) };
}

// 夜の側の点の濃さ（昼の側を 1 とする）
export const PLANET_NIGHT_ALPHA = 0.35;
// 昼と夜の境のぼかし（太陽との内積で ±この値）
export const PLANET_TERMINATOR_SOFTNESS = 0.12;

// 惑星の点 1 つの明るさ（夜の側は PLANET_NIGHT_ALPHA まで落とす．境はなめらか）
export function getDaylightFactor(pointX: number, pointY: number, pointZ: number, sun: SunVector | null): number {
  if (!sun) return 1;
  const facing = pointX * sun.x + pointY * sun.y + pointZ * sun.z;
  const lit = smoothstep(-PLANET_TERMINATOR_SOFTNESS, PLANET_TERMINATOR_SOFTNESS, facing);
  return PLANET_NIGHT_ALPHA + (1 - PLANET_NIGHT_ALPHA) * lit;
}

// 2 つの重みを混ぜる（切り替えの途中）
export function mixTimeBandWeights(from: TimeBandWeights, to: TimeBandWeights, amount: number): TimeBandWeights {
  const t = Math.min(1, Math.max(0, Number.isFinite(amount) ? amount : 1));
  const result = {} as TimeBandWeights;
  TIME_BANDS.forEach((band) => {
    result[band] = from[band] + (to[band] - from[band]) * t;
  });
  return result;
}

// 2 つの太陽の向きを混ぜて，長さ 1 に戻す（切り替えの途中に境が回って動く）
export function mixSunVectors(from: SunVector, to: SunVector, amount: number): SunVector {
  const t = Math.min(1, Math.max(0, Number.isFinite(amount) ? amount : 1));
  const x = from.x + (to.x - from.x) * t;
  const y = from.y + (to.y - from.y) * t;
  const z = from.z + (to.z - from.z) * t;
  const length = Math.hypot(x, y, z);
  if (length < 1e-6) return to;
  return { x: x / length, y: y / length, z: z / length };
}
