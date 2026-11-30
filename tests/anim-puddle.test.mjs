import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import ts from 'typescript';

// 水溜まり背景（src/lib/animations/puddle.ts）の純粋関数の単体テスト．
const source = await readFile(new URL('../src/lib/animations/puddle.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const puddle = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);

const {
  PUDDLE_COMPACT_BREAKPOINT_PX,
  PUDDLE_COMPACT_DROP_MAX_MS,
  PUDDLE_COMPACT_DROP_MIN_MS,
  PUDDLE_DESKTOP_MAX_DPR,
  PUDDLE_DESKTOP_MAX_FPS,
  PUDDLE_DESKTOP_SIM_DIVISOR,
  PUDDLE_DROP_EDGE_MARGIN,
  PUDDLE_DROP_MAX_MS,
  PUDDLE_DROP_MIN_MS,
  PUDDLE_FIXED_STEP_SEC,
  PUDDLE_MAX_DELTA_MS,
  PUDDLE_SIM_MAX_DIM,
  PUDDLE_SIM_MIN_DIM,
  PUDDLE_THEMES,
  createPointerDrop,
  createRaindrop,
  createStaticPuddleDrops,
  evaluateRippleEnvelope,
  evaluateRippleHeight,
  getNextRaindropIntervalMs,
  getPuddleCanvasSize,
  getPuddleDeltaMs,
  getPuddleProfile,
  getPuddleSimSize,
  getPuddleTheme,
  getRippleDecayFactor,
  nextPuddleRandom,
  shouldRenderPuddleFrame,
  stepWaveSample,
} = puddle;

test('決定論的乱数と雨粒生成：同じ入力（seed）なら常に同じ結果を返す', () => {
  const a = nextPuddleRandom(12345);
  const b = nextPuddleRandom(12345);
  assert.deepEqual(a, b);
  assert.ok(a.value >= 0 && a.value < 1);

  const dropA = createRaindrop(20261130, false);
  const dropB = createRaindrop(20261130, false);
  assert.deepEqual(dropA, dropB);
  assert.ok(dropA.drop.u >= PUDDLE_DROP_EDGE_MARGIN && dropA.drop.u <= 1 - PUDDLE_DROP_EDGE_MARGIN);
  assert.ok(dropA.drop.v >= PUDDLE_DROP_EDGE_MARGIN && dropA.drop.v <= 1 - PUDDLE_DROP_EDGE_MARGIN);
  assert.ok(dropA.drop.accentIndex >= 0 && dropA.drop.accentIndex <= 3);

  // 静止フレーム用の波紋も同じ入力なら同じ
  assert.deepEqual(createStaticPuddleDrops(false), createStaticPuddleDrops(false));
  assert.ok(createStaticPuddleDrops(true).length < createStaticPuddleDrops(false).length);
});

test('波紋は時間で単調に弱まり，PDE の 1 ステップも発散せず減衰する', () => {
  // 指数減衰係数：時刻が進むほど必ず弱まる
  let previousDecay = getRippleDecayFactor(0);
  assert.equal(previousDecay, 1);
  for (const sec of [0.1, 0.3, 0.8, 1.5, 3.0, 6.0]) {
    const current = getRippleDecayFactor(sec);
    assert.ok(current < previousDecay && current > 0);
    previousDecay = current;
  }

  // 波面を追ったときの最大振幅は時間で単調減少する
  let previousPeak = Number.POSITIVE_INFINITY;
  for (const sec of [0.1, 0.4, 0.9, 1.8, 3.2]) {
    const frontDist = sec * puddle.PUDDLE_RIPPLE_SPEED;
    const peak = evaluateRippleEnvelope(frontDist, sec, 1);
    assert.ok(peak < previousPeak && peak > 0);
    previousPeak = peak;
  }

  // 波紋の高さは同じ入力なら同じ，不正入力は 0
  assert.equal(evaluateRippleHeight(0.12, 0.5, 0.8), evaluateRippleHeight(0.12, 0.5, 0.8));
  assert.equal(evaluateRippleHeight(-1, 0.5, 1), 0);
  assert.equal(evaluateRippleHeight(0.1, -0.2, 1), 0);
  assert.equal(evaluateRippleHeight(Number.NaN, 0.5, 1), 0);

  // 2D 波動方程式のステップはエネルギーが減衰し，発散しない
  let h = 1.0;
  let v = 0.0;
  for (let i = 0; i < 240; i += 1) {
    const next = stepWaveSample(h, 0, 0, v, PUDDLE_FIXED_STEP_SEC);
    h = next.height;
    v = next.velocity;
    assert.ok(Number.isFinite(h) && Math.abs(h) <= 1.2);
  }
  assert.ok(Math.abs(h) < 0.25);
});

test('雨粒の間隔は通常・軽量とも定められた最小〜最大の範囲に収まる', () => {
  for (const sample of [-0.5, 0, 0.25, 0.5, 0.87, 1, 2.5, Number.NaN]) {
    const desktopMs = getNextRaindropIntervalMs(sample, false);
    assert.ok(desktopMs >= PUDDLE_DROP_MIN_MS && desktopMs <= PUDDLE_DROP_MAX_MS);

    const compactMs = getNextRaindropIntervalMs(sample, true);
    assert.ok(compactMs >= PUDDLE_COMPACT_DROP_MIN_MS && compactMs <= PUDDLE_COMPACT_DROP_MAX_MS);
  }
  // 小画面・タッチでは雨粒の間隔を広げて軽くする
  assert.ok(PUDDLE_COMPACT_DROP_MIN_MS > PUDDLE_DROP_MIN_MS);
  assert.ok(PUDDLE_COMPACT_DROP_MAX_MS > PUDDLE_DROP_MAX_MS);
});

test('テーマごとの色の値：ライト（雨上がりの濡れた白い舗装）とダーク（夜の濡れたアスファルト）が有効な 0〜1 範囲で明確に異なる', () => {
  const light = getPuddleTheme(false);
  const dark = getPuddleTheme(true);
  assert.equal(light.name, 'light');
  assert.equal(dark.name, 'dark');
  assert.deepEqual(light, PUDDLE_THEMES.light);
  assert.deepEqual(dark, PUDDLE_THEMES.dark);

  const checkRgb = (rgb) => {
    assert.equal(rgb.length, 3);
    for (const channel of rgb) {
      assert.ok(Number.isFinite(channel) && channel >= 0 && channel <= 1);
    }
  };

  for (const palette of [light, dark]) {
    checkRgb(palette.substrateBase);
    checkRgb(palette.substrateAlt);
    checkRgb(palette.groutOrGrain);
    checkRgb(palette.skyZenith);
    checkRgb(palette.skyHorizon);
    checkRgb(palette.specularColor);
    checkRgb(palette.distantWarmLight);
    checkRgb(palette.distantCoolLight);
    assert.equal(palette.worldAccents.length, 4);
    for (const accent of palette.worldAccents) checkRgb(accent);
    assert.ok(palette.fresnelMin > 0 && palette.fresnelMin < palette.fresnelMax && palette.fresnelMax <= 1);
  }

  // ライトの底面・空はダークより明確に明るい
  const luma = (rgb) => rgb[0] * 0.299 + rgb[1] * 0.587 + rgb[2] * 0.114;
  assert.ok(luma(light.substrateBase) > 0.8);
  assert.ok(luma(dark.substrateBase) < 0.1);
  assert.ok(luma(light.skyHorizon) > luma(dark.skyHorizon) + 0.5);
});

test('解像度・軽量モード・クリック波紋・時間ステップの上限が正しく守られる', () => {
  const desktop = getPuddleProfile(1440, false);
  const mobile = getPuddleProfile(390, true);
  assert.equal(desktop.compact, false);
  assert.equal(mobile.compact, true);
  assert.equal(desktop.simDivisor, PUDDLE_DESKTOP_SIM_DIVISOR);
  assert.ok(mobile.simDivisor > desktop.simDivisor);
  assert.ok(mobile.maxDpr <= desktop.maxDpr);
  assert.ok(mobile.maxFps < desktop.maxFps);
  assert.equal(getPuddleProfile(PUDDLE_COMPACT_BREAKPOINT_PX - 1, false).compact, true);

  // 1440×900 の 1/4 は 360×225
  assert.deepEqual(getPuddleSimSize(1440, 900, 4), { width: 360, height: 225 });
  // 極端な寸法・不正値も下限・上限に収まる
  assert.deepEqual(getPuddleSimSize(0, 0, 4), { width: PUDDLE_SIM_MIN_DIM, height: PUDDLE_SIM_MIN_DIM });
  const huge = getPuddleSimSize(8000, 4000, 4);
  assert.ok(Math.max(huge.width, huge.height) <= PUDDLE_SIM_MAX_DIM);

  // DPR 上限
  const canvasHi = getPuddleCanvasSize(1440, 900, 3, PUDDLE_DESKTOP_MAX_DPR);
  assert.equal(canvasHi.dpr, PUDDLE_DESKTOP_MAX_DPR);
  assert.equal(canvasHi.width, Math.round(1440 * PUDDLE_DESKTOP_MAX_DPR));

  // クリック／タップ波紋の境界チェック
  assert.ok(createPointerDrop(0.5, 0.5, 2));
  assert.equal(createPointerDrop(-0.01, 0.5), null);
  assert.equal(createPointerDrop(1.01, 0.5), null);
  assert.equal(createPointerDrop(Number.NaN, 0.5), null);

  // 時間ステップの上限と fps 間引き
  assert.equal(getPuddleDeltaMs(1000, null), 0);
  assert.equal(getPuddleDeltaMs(1016, 1000), 16);
  assert.equal(getPuddleDeltaMs(99999, 1000), PUDDLE_MAX_DELTA_MS);
  assert.equal(shouldRenderPuddleFrame(1008, 1000, PUDDLE_DESKTOP_MAX_FPS), false);
  assert.equal(shouldRenderPuddleFrame(1017, 1000, PUDDLE_DESKTOP_MAX_FPS), true);
});
