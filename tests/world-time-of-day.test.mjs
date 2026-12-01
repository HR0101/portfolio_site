import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import ts from 'typescript';

// 日本の今の時刻で変わる世界（src/lib/world/timeOfDay.ts）の純粋関数の単体テスト．
const source = await readFile(new URL('../src/lib/world/timeOfDay.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const world = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);

const {
  TIME_BANDS,
  PLANET_NIGHT_ALPHA,
  formatJapanTime,
  getDaylightFactor,
  getJapanHour,
  getNextPressCount,
  getSunVector,
  getTimeBandAt,
  getTimeBandWeights,
  getTrialBandForPress,
  getTrialDate,
  mixSunVectors,
} = world;

// 日本時間の y/m/d h:m を Date にする
const jst = (year, month, day, hour, minute = 0) => new Date(Date.UTC(year, month - 1, day, hour - 9, minute));
// 東京の位置（惑星の点と同じ座標）
const TOKYO = (() => {
  const lat = 35.68 * Math.PI / 180, lon = 139.76 * Math.PI / 180;
  return { x: Math.cos(lat) * Math.sin(lon), y: Math.sin(lat), z: Math.cos(lat) * Math.cos(lon) };
})();
const facing = (sun) => TOKYO.x * sun.x + TOKYO.y * sun.y + TOKYO.z * sun.z;

test('日本時間の時刻と表示は UTC+9 で，日をまたいでも 0〜24 時に収まる', () => {
  assert.equal(formatJapanTime(jst(2026, 12, 2, 5, 30)), '05:30');
  assert.equal(formatJapanTime(jst(2026, 12, 2, 23, 59)), '23:59');
  assert.ok(Math.abs(getJapanHour(jst(2026, 12, 2, 0, 15)) - 0.25) < 1e-9);
  assert.equal(getJapanHour(new Date(Number.NaN)), 0);
});

test('時間帯の重みは合計 1 で，帯の中ほどでは 1 つだけ，境目の前後 30 分でなめらかに混ざる', () => {
  const middle = { dawn: 5.5, day: 11.5, dusk: 17.5, night: 23.5 };
  for (const band of TIME_BANDS) {
    const weights = getTimeBandWeights(middle[band]);
    assert.ok(Math.abs(Object.values(weights).reduce((a, b) => a + b, 0) - 1) < 1e-9);
    assert.ok(weights[band] > 0.999, band);
  }
  // 境目ちょうど（16 時）は昼と夕暮れが半分ずつ
  const edge = getTimeBandWeights(16);
  assert.ok(Math.abs(edge.day - 0.5) < 1e-9 && Math.abs(edge.dusk - 0.5) < 1e-9);
  // 夜は日をまたぐ（2 時も夜）
  assert.ok(getTimeBandWeights(2).night > 0.999);
  // 1 分刻みで重みが急に跳ばない
  let previous = getTimeBandWeights(0);
  for (let minute = 1; minute < 24 * 60; minute += 1) {
    const current = getTimeBandWeights(minute / 60);
    for (const band of TIME_BANDS) assert.ok(Math.abs(current[band] - previous[band]) < 0.06, `${band} @ ${minute}`);
    previous = current;
  }
});

test('時刻ごとの時間帯は，明け方 4 時・昼 7 時・夕暮れ 16 時・夜 19 時から', () => {
  assert.equal(getTimeBandAt(3.99), 'night');
  assert.equal(getTimeBandAt(4), 'dawn');
  assert.equal(getTimeBandAt(7), 'day');
  assert.equal(getTimeBandAt(16), 'dusk');
  assert.equal(getTimeBandAt(19), 'night');
});

test('時計を押すと，今の次の時間帯から 4 つ回り，5 回目で今に戻る', () => {
  const presses = [];
  let count = 0;
  for (let i = 0; i < 5; i += 1) {
    count = getNextPressCount(count);
    presses.push(getTrialBandForPress('night', count));
  }
  assert.deepEqual(presses, ['dawn', 'day', 'dusk', 'night', null]);
  assert.equal(getTrialBandForPress('day', 0), null);
  // 試す時刻は，今日の日本の日付の代表の時刻
  assert.equal(formatJapanTime(getTrialDate('dusk', jst(2026, 12, 2, 1, 0))), '17:30');
  assert.equal(getJapanHour(getTrialDate('dawn', jst(2026, 12, 2, 23, 0))), 5.5);
});

test('太陽の向き：日本の昼は東京が昼の側，夜は夜の側．季節で真下の緯度が変わる', () => {
  assert.ok(facing(getSunVector(jst(2026, 12, 2, 12))) > 0.5);
  assert.ok(facing(getSunVector(jst(2026, 12, 2, 0))) < -0.5);
  // 夏至のころは北，冬至のころは南（赤道からおよそ 23 度）
  const summer = getSunVector(jst(2026, 6, 21, 12));
  const winter = getSunVector(jst(2026, 12, 21, 12));
  assert.ok(Math.asin(summer.y) * 180 / Math.PI > 22);
  assert.ok(Math.asin(winter.y) * 180 / Math.PI < -22);
  for (const sun of [summer, winter]) assert.ok(Math.abs(Math.hypot(sun.x, sun.y, sun.z) - 1) < 1e-9);
});

test('惑星の点の明るさは，昼の側 1・夜の側 PLANET_NIGHT_ALPHA で，境はなめらか', () => {
  const sun = { x: 0, y: 0, z: 1 };
  assert.equal(getDaylightFactor(0, 0, 1, sun), 1);
  assert.equal(getDaylightFactor(0, 0, -1, sun), PLANET_NIGHT_ALPHA);
  const edge = getDaylightFactor(1, 0, 0, sun);
  assert.ok(edge > PLANET_NIGHT_ALPHA && edge < 1);
  // 太陽が無いときは全体が昼（今までの見え方）
  assert.equal(getDaylightFactor(0, 0, -1, null), 1);
  // 混ぜた太陽の向きは長さ 1 で，両端に一致する
  const a = { x: 1, y: 0, z: 0 }, b = { x: 0, y: 0, z: 1 };
  const mid = mixSunVectors(a, b, 0.5);
  assert.ok(Math.abs(Math.hypot(mid.x, mid.y, mid.z) - 1) < 1e-9);
  assert.deepEqual(mixSunVectors(a, b, 1), b);
});
