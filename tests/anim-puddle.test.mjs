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
  PUDDLE_FULL_REVEAL_RADIUS,
  PUDDLE_IMPACT_DROP_RADIUS_PX,
  PUDDLE_IMPACT_DROP_STRENGTH,
  PUDDLE_MAX_DELTA_MS,
  PUDDLE_SIM_MAX_DIM,
  PUDDLE_SIM_MIN_DIM,
  PUDDLE_THEMES,
  createImpactDrop,
  createPointerDrop,
  createRaindrop,
  createStaticPuddleDrops,
  evaluateRippleEnvelope,
  evaluateRippleHeight,
  getAlleyMoodAtScroll,
  getFooterBottomClipPx,
  getNextRaindropIntervalMs,
  getPuddleCanvasSize,
  getPuddleDeltaMs,
  getPuddleOriginFromFrame,
  getPuddleProfile,
  getPuddleRevealProgress,
  getPuddleHorizon,
  getPuddleTimeLook,
  getPuddleSceneState,
  isUnderUmbrella,
  createUmbrellaDrip,
  PUDDLE_UMBRELLA_RADIUS_PX,
  PUDDLE_SCENE_COUNT,
  PUDDLE_TIME_LOOKS,
  PUDDLE_HORIZON_MARGIN_PX,
  getPuddleRevealRadiusNorm,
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

test('ライトモードの路面は白カード（#fff）と波の白ハイライトを引き立てるペールシルバー帯（明度 0.80〜0.92）に収まる', () => {
  const luma = (rgb) => 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  for (const rgb of [PUDDLE_THEMES.light.substrateBase, PUDDLE_THEMES.light.substrateAlt]) {
    const y = luma(rgb);
    assert.ok(y >= 0.80 && y <= 0.92, `ペールシルバー路面の明度 ${y}`);
  }
  assert.ok(luma(PUDDLE_THEMES.light.skyHorizon) > luma(PUDDLE_THEMES.light.substrateBase));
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

test('Hero 惑星からの波紋リング展開・着水原点・フッタークリップが決定論的かつ単調に動作する', () => {
  // Hero 最上部では 0，skyBridge を進むにつれて単調増加し，About 到着前で 1 に達する
  const pHero = getPuddleRevealProgress(0, 1440, 2000, 900);
  const pMid = getPuddleRevealProgress(1480, 1440, 2000, 900);
  const pAbout = getPuddleRevealProgress(2000, 1440, 2000, 900);
  assert.equal(pHero, 0);
  assert.ok(pMid > 0 && pMid < 1);
  assert.equal(pAbout, 1);
  assert.equal(getPuddleRevealProgress(1480, 1440, 2000, 900), pMid);

  // 惑星の描画枠から WebGL 座標へ安全に変換される（v は下→上）
  const origin = getPuddleOriginFromFrame({ left: 700, top: 200, size: 400 }, 1440, 900);
  assert.ok(Math.abs(origin.u - 900 / 1440) < 1e-6);
  assert.ok(Math.abs(origin.v - (1 - 400 / 900)) < 1e-6);
  const fallbackOrigin = getPuddleOriginFromFrame(null, 1440, 900);
  assert.ok(fallbackOrigin.u > 0 && fallbackOrigin.u < 1 && fallbackOrigin.v > 0 && fallbackOrigin.v < 1);

  // 展開半径は 0 → 単調増加 → 完了時は PUDDLE_FULL_REVEAL_RADIUS
  const r0 = getPuddleRevealRadiusNorm(0, origin.u, origin.v, 1440 / 900);
  const rHalf = getPuddleRevealRadiusNorm(0.5, origin.u, origin.v, 1440 / 900);
  const rFull = getPuddleRevealRadiusNorm(1, origin.u, origin.v, 1440 / 900);
  assert.equal(r0, 0);
  assert.ok(rHalf > 0 && rHalf < PUDDLE_FULL_REVEAL_RADIUS);
  assert.equal(rFull, PUDDLE_FULL_REVEAL_RADIUS);

  // 着水の一滴は安全な座標範囲に収まる
  const impact = createImpactDrop(origin.u, origin.v, 3);
  assert.equal(impact.radiusPx, PUDDLE_IMPACT_DROP_RADIUS_PX);
  assert.equal(impact.strength, PUDDLE_IMPACT_DROP_STRENGTH);

  // フッターが画面下から入った分だけクリップ量が増え，画面外なら 0
  assert.equal(getFooterBottomClipPx(1000, 900), 0);
  assert.equal(getFooterBottomClipPx(650, 900), 250);
  assert.equal(getFooterBottomClipPx(-50, 900), 900);
  assert.equal(getFooterBottomClipPx(null, 900), 0);
});

test('スクロール連動の路地ムード補間は 4 区間で滑らかに変化し，ライト・ダークとも有効な値を保つ', () => {
  const anchors = { aboutTop: 2000, projectsTop: 4600, skillsTop: 8200, contactTop: 11200 };
  for (const isDark of [false, true]) {
    const mAbout = getAlleyMoodAtScroll(2000, anchors, isDark);
    const mMid = getAlleyMoodAtScroll(3300, anchors, isDark);
    const mWorks = getAlleyMoodAtScroll(4600, anchors, isDark);
    const mSkills = getAlleyMoodAtScroll(8200, anchors, isDark);
    const mContact = getAlleyMoodAtScroll(11200, anchors, isDark);

    // 同じ入力なら同じ結果
    assert.deepEqual(mMid, getAlleyMoodAtScroll(3300, anchors, isDark));
    // About / Contact は提灯のにじみが強く，Skills は単色ティールネオンが強い
    assert.ok(mAbout.lanternGlow > mWorks.lanternGlow);
    assert.ok(mSkills.neonGlow > mAbout.neonGlow);
    assert.ok(mContact.lanternGlow > mSkills.lanternGlow);
    // 中間点は両端の間に収まる
    assert.ok(mMid.lanternGlow <= mAbout.lanternGlow && mMid.lanternGlow >= mWorks.lanternGlow);
    for (const mood of [mAbout, mMid, mWorks, mSkills, mContact]) {
      for (const rgb of [mood.warmLight, mood.coolLight, mood.accentLight]) {
        assert.equal(rgb.length, 3);
        for (const ch of rgb) assert.ok(Number.isFinite(ch) && ch >= 0 && ch <= 1);
      }
      assert.ok(mood.wireStrength >= 0 && mood.wireStrength <= 1);
    }
  }
});

test('getPuddleHorizon は，空の弧と同じ中心の円の外側を水面にし，スクロールで下から満ちる', () => {
  const W = 1440, H = 900, R = 1150;
  // 円の中心が画面の上にあり，画面がすべて円の内側：まだ空だけ
  assert.equal(getPuddleHorizon(W / 2, 200, R, W, H).state, 'none');
  // 縁が画面の中を通る：中心と半径を高さ単位で返す（v は画面の上外で 1 を超える）
  const mid = getPuddleHorizon(W / 2, -600, R, W, H);
  assert.equal(mid.state, 'partial');
  assert.ok(Math.abs(mid.centerU - 0.5) < 1e-9);
  assert.ok(Math.abs(mid.centerV - (1 + 600 / H)) < 1e-9);
  assert.ok(Math.abs(mid.radius - R / H) < 1e-9);
  // 円が画面の上へ抜けきった：水面だけ
  assert.equal(getPuddleHorizon(W / 2, -(R + PUDDLE_HORIZON_MARGIN_PX + 1), R, W, H).state, 'full');
  // スクロールが進む（中心が上へ動く）ほど，縁は下から上がり，none → partial → full の順に一方向へ進む
  const order = { none: 0, partial: 1, full: 2 };
  let previous = 0;
  for (let cy = 200; cy >= -1500; cy -= 50) {
    const rank = order[getPuddleHorizon(W / 2, cy, R, W, H).state];
    assert.ok(rank >= previous);
    previous = rank;
  }
  // 不正な値は水面を出す側へ倒す（背景が消えない）
  assert.equal(getPuddleHorizon(Number.NaN, 0, R, W, H).state, 'full');
  assert.equal(getPuddleHorizon(W / 2, 0, R, 0, H).state, 'full');
});

test('getPuddleTimeLook は時間帯の見え方を混ぜ，明るさを保ったまま色味・明かり・雨を変える', () => {
  const only = (band) => ({ dawn: 0, day: 0, dusk: 0, night: 0, [band]: 1 });
  // 夜は今までの見え方（色味なし・明かり 1・雨 1）
  assert.deepEqual(getPuddleTimeLook(only('night')), PUDDLE_TIME_LOOKS.night);
  // 明かりは夜 > 夕暮れ > 明け方 > 昼，雨は夕暮れが一番多く，昼が一番少ない
  const look = Object.fromEntries(['dawn', 'day', 'dusk', 'night'].map((band) => [band, getPuddleTimeLook(only(band))]));
  assert.ok(look.night.lights > look.dusk.lights && look.dusk.lights > look.dawn.lights && look.dawn.lights > look.day.lights);
  assert.ok(look.dusk.rain > look.night.rain && look.day.rain < look.dawn.rain);
  // 色味は明るさ（相対輝度）をほぼ変えない（文字の読みやすさを保つ）
  for (const band of ['dawn', 'day', 'dusk', 'night']) {
    const [r, g, b] = look[band].skyTint;
    assert.ok(Math.abs(0.2126 * r + 0.7152 * g + 0.0722 * b - 1) < 0.05, band);
  }
  // 半分ずつなら中間，不正な重みは夜
  const half = getPuddleTimeLook({ dawn: 0, day: 0.5, dusk: 0, night: 0.5 });
  assert.ok(Math.abs(half.lights - (look.day.lights + look.night.lights) / 2) < 1e-9);
  assert.deepEqual(getPuddleTimeLook(null), PUDDLE_TIME_LOOKS.night);
  assert.deepEqual(getPuddleTimeLook({ dawn: Number.NaN, day: -1, dusk: 0, night: 0 }), PUDDLE_TIME_LOOKS.night);
});

test('getPuddleSceneState は，章ごとの景色を選び，境目で混ぜ，景色を下へ流し，境目の目印を上から下へ通す', () => {
  const H = 900;
  const anchors = { starts: [2000, 4000, 6000, 8000, 10000, 12000] };
  // 章の中ほどでは 1 つの景色だけ
  const middle = getPuddleSceneState(4500 - H / 2 + 400, H, anchors);
  assert.equal(middle.sceneA, 1);
  assert.equal(middle.mix, 0);
  // 境目ちょうど（画面の中央が次の章の始まり）では半分ずつ
  const edge = getPuddleSceneState(6000 - H / 2, H, anchors);
  assert.equal(edge.sceneA, 1);
  assert.equal(edge.sceneB, 2);
  assert.ok(Math.abs(edge.mix - 0.5) < 1e-9);
  // 境目のまわりで混ぜ具合は単調に増える
  let previous = -1;
  for (let y = 6000 - H / 2 - 400; y <= 6000 - H / 2 + 300; y += 20) {
    const state = getPuddleSceneState(y, H, anchors);
    const progress = state.sceneB === 2 ? state.mix + (state.sceneA === 2 ? 1 : 0) : 0;
    assert.ok(progress >= previous - 1e-9);
    previous = progress;
  }
  // 流れはスクロールに比例して増える（景色は下へ動く）
  assert.ok(getPuddleSceneState(5000, H, anchors).flow > getPuddleSceneState(4000, H, anchors).flow);
  // 境目の目印：境目が画面の中央に来たとき中央（0.5），スクロールが進むと下（v が小さく）へ
  assert.ok(Math.abs(edge.markV - 0.5) < 1e-9);
  assert.ok(getPuddleSceneState(6000 - H / 2 + 200, H, anchors).markV < 0.5);
  // 景色の番号は 0〜PUDDLE_SCENE_COUNT-1
  for (let y = 0; y < 14000; y += 500) {
    const state = getPuddleSceneState(y, H, anchors);
    for (const id of [state.sceneA, state.sceneB]) assert.ok(id >= 0 && id < PUDDLE_SCENE_COUNT);
  }
  // 章が無いときは景色 0 のまま
  assert.equal(getPuddleSceneState(100, H, { starts: [] }).sceneA, 0);
});

test('見えない傘：マウスのまわりの円の中の雨粒は立てず，縁の外に小さな滴りを落とす', () => {
  const W = 1440, H = 900;
  const pointer = { x: 700, y: 400 };
  const inside = { u: 700 / W, v: 1 - 420 / H, radiusPx: 10, strength: 1, accentIndex: 0 };
  const outside = { u: 700 / W, v: 1 - (400 + PUDDLE_UMBRELLA_RADIUS_PX + 10) / H, radiusPx: 10, strength: 1, accentIndex: 0 };
  assert.equal(isUnderUmbrella(inside, pointer, W, H), true);
  assert.equal(isUnderUmbrella(outside, pointer, W, H), false);
  assert.equal(isUnderUmbrella(inside, null, W, H), false);
  const drip = createUmbrellaDrip(pointer, Math.PI / 2, W, H);
  assert.ok(drip);
  const dy = (1 - drip.v) * H - pointer.y;
  assert.ok(dy > PUDDLE_UMBRELLA_RADIUS_PX && dy < PUDDLE_UMBRELLA_RADIUS_PX + 10);
  assert.equal(isUnderUmbrella(drip, pointer, W, H), false);
  // 画面の外になる滴りは作らない
  assert.equal(createUmbrellaDrip({ x: 10, y: 10 }, Math.PI, W, H), null);
});
