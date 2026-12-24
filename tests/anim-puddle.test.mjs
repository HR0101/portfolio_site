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
  createPuddleScrollStroke,
  createPuddleStroke,
  createPuddleTouchDrop,
  createRaindrop,
  PUDDLE_SCROLL_MAX_WAKE_PX,
  PUDDLE_STROKE_GAP_MS,
  PUDDLE_STROKE_RADIUS_MAX_PX,
  PUDDLE_STROKE_RADIUS_MIN_PX,
  PUDDLE_STROKE_STRENGTH_MAX,
  PUDDLE_STROKE_STRENGTH_MIN,
  PUDDLE_TOUCH_RADIUS_PX,
  PUDDLE_TOUCH_STRENGTH,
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
  createPuddleClockScene,
  getPuddleRevealProgress,
  getPuddleSceneAtScroll,
  PUDDLE_SCENE_FADE_VIEWPORTS,
  PUDDLE_SCENES,
  getPuddleHorizon,
  getPuddleTimeLook,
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

test('静止路面の粒は描き直しても同じで，色差と透明度を保ち，縦横に同じ模様を繰り返さない', () => {
  const pixels = new Uint8ClampedArray(Array.from({ length: 256 }, () => [90, 100, 110, 255]).flat());
  const copy = pixels.slice();
  puddle.addPavementGrain(pixels);
  puddle.addPavementGrain(copy);
  assert.deepEqual(pixels, copy);
  const tones = new Set();
  for (let i = 0; i < pixels.length; i += 4) {
    tones.add(pixels[i]);
    assert.ok(Math.abs(pixels[i] - 90) <= 7);
    assert.equal(pixels[i + 1] - pixels[i], 10);
    assert.equal(pixels[i + 2] - pixels[i], 20);
    assert.equal(pixels[i + 3], 255);
  }
  assert.ok(tones.size >= 12);
  for (const offset of [4, 16, 64, 128]) {
    assert.notDeepEqual(pixels.slice(0, -offset), pixels.slice(offset));
  }
});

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

    const appsFirst = { ...anchors, projectsTop: 2000, aboutTop: 4600 };
    assert.equal(getAlleyMoodAtScroll(2000, appsFirst, isDark).lanternGlow, mWorks.lanternGlow);
    assert.equal(getAlleyMoodAtScroll(4600, appsFirst, isDark).lanternGlow, mAbout.lanternGlow);
    assert.ok(Math.abs(getAlleyMoodAtScroll(3300, appsFirst, isDark).lanternGlow - mMid.lanternGlow) < 1e-8);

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
      assert.ok(mood.lanternGlow >= 0 && mood.lanternGlow <= 1);
      assert.ok(mood.neonGlow >= 0 && mood.neonGlow <= 1);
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

test('createPuddleStroke はマウスの連続移動から速度連動の航跡を返し，微小振動・大ジャンプ・空白を弾く', () => {
  const W = 1440;
  const H = 900;
  const slow = createPuddleStroke({ x: 300, y: 450 }, { x: 306, y: 450 }, 16, W, H, 1);
  const fast = createPuddleStroke({ x: 300, y: 450 }, { x: 336, y: 450 }, 16, W, H, 2);
  assert.ok(slow && fast);
  assert.ok(fast.radiusPx > slow.radiusPx && fast.strength > slow.strength);
  assert.ok(slow.radiusPx >= PUDDLE_STROKE_RADIUS_MIN_PX && fast.radiusPx <= PUDDLE_STROKE_RADIUS_MAX_PX);
  assert.ok(slow.strength >= PUDDLE_STROKE_STRENGTH_MIN && fast.strength <= PUDDLE_STROKE_STRENGTH_MAX);
  assert.ok(Math.abs(slow.fromU - 300 / W) < 1e-9 && Math.abs(slow.fromV - 0.5) < 1e-9);
  assert.equal(slow.accentIndex, 1);
  assert.equal(fast.accentIndex, 2);

  // 微小移動・ワープ・時間ギャップは無効
  assert.equal(createPuddleStroke({ x: 300, y: 450 }, { x: 301, y: 450 }, 16, W, H), null);
  assert.equal(createPuddleStroke({ x: 100, y: 450 }, { x: 900, y: 450 }, 16, W, H), null);
  assert.equal(createPuddleStroke({ x: 300, y: 450 }, { x: 320, y: 450 }, PUDDLE_STROKE_GAP_MS + 10, W, H), null);
  assert.equal(createPuddleStroke({ x: Number.NaN, y: 0 }, { x: 10, y: 10 }, 16, W, H), null);
});

test('createPuddleTouchDrop は有効範囲内に控えめな小波紋を返し，範囲外を拒否する', () => {
  const drop = createPuddleTouchDrop(0.5, 0.25, 5);
  assert.ok(drop);
  assert.equal(drop.radiusPx, PUDDLE_TOUCH_RADIUS_PX);
  assert.equal(drop.strength, PUDDLE_TOUCH_STRENGTH);
  assert.equal(drop.accentIndex, 1);
  assert.equal(createPuddleTouchDrop(-0.1, 0.5), null);
  assert.equal(createPuddleTouchDrop(0.5, Number.NaN), null);
});

test('createPuddleScrollStroke はスクロールと逆向きの短い航跡を作り，極小スクロールを無視する', () => {
  const W = 1440;
  const H = 900;
  assert.equal(createPuddleScrollStroke({ x: 400, y: 450 }, 4, W, H), null);
  const wake = createPuddleScrollStroke({ x: 400, y: 450 }, 400, W, H, 3);
  assert.ok(wake);
  // 下へスクロール（scrollDeltaY > 0）すると，オフセットは上向き（y 小さく＝WebGL v 大きく）に伸びる
  assert.ok(wake.toV > wake.fromV);
  const offsetPx = (wake.toV - wake.fromV) * H;
  assert.ok(offsetPx <= PUDDLE_SCROLL_MAX_WAKE_PX + 1e-6);
  assert.equal(wake.accentIndex, 3);
});

// ===== 地面に当たるネオンの光（4 色だけ．形は映さない）=====
test('ネオンの光は 4 色だけで，色はピンク・シアン・アンバー・紫', () => {
  const { PUDDLE_NEON_SIGNS } = puddle;
  assert.equal(PUDDLE_NEON_SIGNS.length, 4);
  const toHex = (color) => `#${color.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')}`;
  assert.deepEqual(PUDDLE_NEON_SIGNS.map((sign) => toHex(sign.color)), ['#ff3d9a', '#2de2ff', '#ffa63a', '#9d6bff']);
  // 文字の列を避けて，画面の左右の端を通る
  for (const sign of PUDDLE_NEON_SIGNS) {
    assert.ok(sign.xRatio < 0.2 || sign.xRatio > 0.8, `xRatio ${sign.xRatio}`);
  }
});

test('ネオンの映り込みは，下へスクロールすると画面の下へ流れ，路面より少し遅い', () => {
  const { getPuddleNeonPlacements, PUDDLE_NEON_SCROLL_SPEED, PUDDLE_GROUND_SCROLL_SPEED } = puddle;
  assert.ok(PUDDLE_NEON_SCROLL_SPEED > 0 && PUDDLE_NEON_SCROLL_SPEED < PUDDLE_GROUND_SCROLL_SPEED);
  const before = getPuddleNeonPlacements(4000, 1440, 900);
  const after = getPuddleNeonPlacements(4100, 1440, 900);
  for (let index = 0; index < 4; index += 1) {
    const moved = after[index].y - before[index].y;
    // 折り返したもの以外は，スクロール量 × 速さだけ下へ動く
    if (Math.abs(moved) < 100) assert.ok(Math.abs(moved - 100 * PUDDLE_NEON_SCROLL_SPEED) < 1e-6, `moved ${moved}`);
    assert.equal(after[index].x, before[index].x);
  }
});

test('ネオンの光は等間隔に並んで 1 巡し，いつも 1 つ以上の光が画面に当たる', () => {
  const { getPuddleNeonPlacements, PUDDLE_NEON_LIGHT_REACH_ABOVE_PX, PUDDLE_NEON_LIGHT_REACH_BELOW_PX } = puddle;
  for (const [width, height] of [[1440, 900], [1920, 1080], [390, 844], [1280, 600]]) {
    for (let scroll = 0; scroll <= 20000; scroll += 137) {
      const placements = getPuddleNeonPlacements(scroll, width, height);
      const lit = placements.filter(
        (p) => p.y > -PUDDLE_NEON_LIGHT_REACH_BELOW_PX * p.scale && p.y < height + PUDDLE_NEON_LIGHT_REACH_ABOVE_PX * p.scale,
      );
      assert.ok(lit.length >= 1, `${width}x${height} scroll ${scroll}`);
      // 縦の位置どうしの差は，いちばん小さい差の整数倍（等間隔）
      const ys = placements.map((p) => p.y).sort((a, b) => a - b);
      const gaps = ys.slice(1).map((y, index) => y - ys[index]);
      const step = Math.min(...gaps);
      for (const gap of gaps) assert.ok(Math.abs(gap / step - Math.round(gap / step)) < 1e-6, `gap ${gap}`);
    }
  }
});

test('ネオンの光は画面の外で折り返すので，急に現れたり消えたりしない', () => {
  const { getPuddleNeonPlacements, PUDDLE_NEON_LIGHT_REACH_ABOVE_PX, PUDDLE_NEON_LIGHT_REACH_BELOW_PX } = puddle;
  for (const [width, height] of [[1440, 900], [1920, 1080], [390, 844], [1280, 600], [1440, 400]]) {
    let previous = getPuddleNeonPlacements(0, width, height);
    for (let scroll = 1; scroll <= 30000; scroll += 1) {
      const current = getPuddleNeonPlacements(scroll, width, height);
      current.forEach((placement, index) => {
        if (Math.abs(placement.y - previous[index].y) < 10) return;
        // 折り返す前は画面の下の外（光の上端が画面の下），後は画面の上の外（光の下端が画面の上）
        assert.ok(previous[index].y >= height + PUDDLE_NEON_LIGHT_REACH_ABOVE_PX * placement.scale - 1, `before ${previous[index].y}`);
        assert.ok(placement.y <= -PUDDLE_NEON_LIGHT_REACH_BELOW_PX * placement.scale + 1, `after ${placement.y}`);
      });
      previous = current;
    }
  }
});

test('ネオンの大きさは画面の幅で変わり，上限と下限で止まる', () => {
  const { getPuddleNeonScale, PUDDLE_NEON_MIN_SCALE, PUDDLE_NEON_MAX_SCALE } = puddle;
  assert.equal(getPuddleNeonScale(320), PUDDLE_NEON_MIN_SCALE);
  assert.equal(getPuddleNeonScale(4000), PUDDLE_NEON_MAX_SCALE);
  assert.ok(getPuddleNeonScale(1200) > getPuddleNeonScale(900));
  assert.equal(getPuddleNeonScale(Number.NaN), PUDDLE_NEON_MIN_SCALE);
});

test('ネオンのちらつき：動きを減らす設定では明るさ 1，紫だけ数秒ごとに瞬く', () => {
  const { getPuddleNeonFlicker } = puddle;
  for (let t = 0; t < 40; t += 0.01) {
    assert.equal(getPuddleNeonFlicker(3, t, true), 1);
  }
  const darkSamples = (index) => {
    let count = 0;
    for (let t = 0; t < 60; t += 0.01) if (getPuddleNeonFlicker(index, t, false) < 0.5) count += 1;
    return count;
  };
  assert.ok(darkSamples(3) > darkSamples(0) * 3, '紫がいちばんよく瞬く');
  for (let index = 0; index < 4; index += 1) {
    for (let t = 0; t < 60; t += 0.05) {
      const value = getPuddleNeonFlicker(index, t, false);
      assert.ok(value > 0 && value <= 1);
    }
  }
});

test('浮かぶ文字のかたまりは，見えている部分だけを面積の大きい順に詰める', () => {
  const { packPuddleTextRects, PUDDLE_TEXT_RECT_MAX } = puddle;
  const out = new Float32Array(PUDDLE_TEXT_RECT_MAX * 4);
  const count = packPuddleTextRects(
    [
      { left: 10, top: 10, right: 60, bottom: 40 },
      { left: 100, top: -200, right: 900, bottom: 300 },
      { left: 0, top: 1200, right: 500, bottom: 1400 },
      { left: 0, top: 0, right: Number.NaN, bottom: 10 },
    ],
    1440,
    900,
    out,
  );
  assert.equal(count, 2);
  assert.deepEqual([...out.slice(0, 8)], [100, 0, 900, 300, 10, 10, 60, 40]);
  const many = Array.from({ length: 30 }, (_, index) => ({ left: index, top: 0, right: index + 10, bottom: 10 }));
  assert.equal(packPuddleTextRects(many, 1440, 900, out), PUDDLE_TEXT_RECT_MAX);
  assert.equal(packPuddleTextRects(many, 0, 900, out), 0);
});

test('getPuddleSceneAtScroll は章の中で同じ場面を保ち，境目の半画面分だけで次の場面へ混ぜる', () => {
  const vh = 900;
  const stops = [
    { name: 'dawn', top: 3000 },
    { name: 'night', top: 1000 },
    { name: 'dusk', top: 5000 },
  ];
  // 画面の中央が y に来るスクロール位置
  const at = (y, isDark = true, list = stops) =>
    getPuddleSceneAtScroll(list, y - vh / 2, vh, createPuddleClockScene(PUDDLE_TIME_LOOKS.day, isDark), isDark);
  const halfFade = (vh * PUDDLE_SCENE_FADE_VIEWPORTS) / 2;

  for (const isDark of [true, false]) {
    const scenes = isDark ? PUDDLE_SCENES.dark : PUDDLE_SCENES.light;
    // 最初の章より上は，時計の場面のまま
    assert.deepEqual(at(200, isDark).skyTint, PUDDLE_TIME_LOOKS.day.skyTint);
    // 章の中はどこでも同じ場面（渡す順番によらない）
    for (const y of [1000 + halfFade, 2000, 3000 - halfFade]) assert.deepEqual(at(y, isDark), scenes.night);
    assert.deepEqual(at(4000, isDark), scenes.dawn);
    assert.deepEqual(at(9000, isDark), scenes.dusk);
    // 章の上端が画面の中央に来たとき，ちょうど半分ずつ
    const middle = at(3000, isDark);
    assert.ok(Math.abs(middle.lights - (scenes.night.lights + scenes.dawn.lights) / 2) < 1e-9);
    assert.ok(Math.abs(middle.neon[1] - (scenes.night.neon[1] + scenes.dawn.neon[1]) / 2) < 1e-9);
  }
  // 知らない場面の名前や壊れた位置は無視する
  assert.deepEqual(at(9000, true, [{ name: 'unknown', top: 0 }, { name: 'dusk', top: Number.NaN }]).skyTint, PUDDLE_TIME_LOOKS.day.skyTint);
});

test('PUDDLE_SCENES は続く章どうしで空の明るさか色がはっきり違い，値は有限で負にならない', () => {
  const order = ['night', 'dawn', 'plain', 'dusk', 'midnight', 'doorway'];
  for (const themeName of ['dark', 'light']) {
    const scenes = PUDDLE_SCENES[themeName];
    assert.deepEqual(Object.keys(scenes), order);
    order.forEach((name, index) => {
      const scene = scenes[name];
      assert.equal(scene.neon.length, 4);
      for (const value of [...scene.skyTint, ...scene.horizonTint, ...scene.groundTint, scene.lights, ...scene.neon]) {
        assert.ok(Number.isFinite(value) && value >= 0);
      }
      const next = scenes[order[index + 1]];
      if (!next) return;
      const distance = scene.skyTint.reduce((sum, value, channel) => sum + Math.abs(value - next.skyTint[channel]), 0);
      assert.ok(distance > 0.1, `${themeName} の ${name} と次の章の空が似すぎている`);
    });
  }
});
