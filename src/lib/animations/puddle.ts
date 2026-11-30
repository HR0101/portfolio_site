// 水溜まり背景の純粋な計算（DOM・WebGL に触れない．他ファイルを import しない）．
// 波の減衰・雨粒の間隔と配置・画面サイズ別の解像度／fps・ライト／ダークの配色をここに集約する．

export type PuddleThemeName = 'light' | 'dark';
export type RgbTuple = readonly [number, number, number];

// ===== シミュレーション・描画の定数（マジックナンバーに名前を付ける）=====

// 描画の基準フレームレート（60fps）と，1 フレームで進める時間の上限（ミリ秒．useCanvasLoop.ts と同じ 100ms）
export const PUDDLE_REFERENCE_FPS = 60;
export const PUDDLE_MAX_DELTA_MS = 100;
export const PUDDLE_FIXED_STEP_SEC = 1 / PUDDLE_REFERENCE_FPS;
export const PUDDLE_MAX_SUBSTEPS = 2;

// 画面の大きさと入力方式による負荷切り替えの境目（px）
export const PUDDLE_COMPACT_BREAKPOINT_PX = 768;

// デスクトップ（通常）と小画面・タッチ（軽量）の解像度・DPR・fps 上限
export const PUDDLE_DESKTOP_SIM_DIVISOR = 4;
export const PUDDLE_COMPACT_SIM_DIVISOR = 6;
export const PUDDLE_SIM_MIN_DIM = 48;
export const PUDDLE_SIM_MAX_DIM = 420;

export const PUDDLE_DESKTOP_MAX_DPR = 1.5;
export const PUDDLE_COMPACT_MAX_DPR = 1;
export const PUDDLE_DESKTOP_MAX_FPS = 60;
export const PUDDLE_COMPACT_MAX_FPS = 40;

// 波の方程式の定数（9 点等方ラプラシアンによる 2D 減衰波動方程式）
// 安定上限（約 2.5）より十分低い値にして，どの端末でも発散させない
export const PUDDLE_WAVE_SPEED_SQ = 0.34;
export const PUDDLE_VELOCITY_DAMPING_PER_SEC = 0.92;
export const PUDDLE_HEIGHT_DAMPING_PER_SEC = 0.38;
export const PUDDLE_SPONGE_EDGE_RATIO = 0.055;

// 解析モデル（静止フレームや単体テスト）での波紋の伝播速度・空間周波数・減衰率
export const PUDDLE_RIPPLE_SPEED = 0.24;
export const PUDDLE_RIPPLE_FREQUENCY = 34;
export const PUDDLE_RIPPLE_TIME_DECAY = 1.15;
export const PUDDLE_RIPPLE_DISTANCE_DECAY = 3.2;

// 雨粒の間隔（ミリ秒）：まばらに自然に落ちる範囲．小画面・タッチでは間引く
export const PUDDLE_DROP_MIN_MS = 720;
export const PUDDLE_DROP_MAX_MS = 1950;
export const PUDDLE_COMPACT_DROP_MIN_MS = 1350;
export const PUDDLE_COMPACT_DROP_MAX_MS = 3200;

// 雨粒の端からの余白（スポンジ境界に近すぎない位置に落とす）
export const PUDDLE_DROP_EDGE_MARGIN = 0.08;

// 雨粒と押下（タップ含む）波紋の半径（CSS px）と強さ
export const PUDDLE_RAIN_RADIUS_MIN_PX = 7;
export const PUDDLE_RAIN_RADIUS_MAX_PX = 12;
export const PUDDLE_RAIN_STRENGTH_MIN = 0.36;
export const PUDDLE_RAIN_STRENGTH_MAX = 0.66;
export const PUDDLE_POINTER_RADIUS_PX = 13;
export const PUDDLE_POINTER_STRENGTH = 0.68;

// スクロール視差の係数（ページスクロール px あたりの底面移動比率）
export const PUDDLE_SCROLL_PARALLAX = 0.32;

// テーマごとの世界の色（src/lib/world/palette.ts の WORLD_LOOKS と同じ 4 色を 0〜1 RGB で保持）
// 0: 学ぶ・1: アプリ・2: 組込み・3: 信頼
export const PUDDLE_WORLD_ACCENTS: Record<
  PuddleThemeName,
  readonly [RgbTuple, RgbTuple, RgbTuple, RgbTuple]
> = {
  light: [
    [168 / 255, 93 / 255, 0 / 255],
    [105 / 255, 56 / 255, 216 / 255],
    [11 / 255, 132 / 255, 104 / 255],
    [20 / 255, 102 / 255, 214 / 255],
  ],
  dark: [
    [255 / 255, 184 / 255, 41 / 255],
    [155 / 255, 107 / 255, 255 / 255],
    [36 / 255, 212 / 255, 172 / 255],
    [109 / 255, 178 / 255, 255 / 255],
  ],
};

// ===== 型定義 =====

export interface PuddleProfile {
  compact: boolean;
  simDivisor: number;
  maxDpr: number;
  maxFps: number;
  dropMinMs: number;
  dropMaxMs: number;
}

export interface PuddleSize {
  width: number;
  height: number;
}

export interface PuddleDrop {
  // キャンバス上の正規化座標（0〜1．u は左→右，v は下→上）
  u: number;
  v: number;
  // 波紋の初期半径（CSS px）
  radiusPx: number;
  // 波紋の強さ（0 より大きい）
  strength: number;
  // 世界の色（0〜3）
  accentIndex: number;
}

export interface PuddleStaticDrop extends PuddleDrop {
  // 静止フレームで既に広がっている経過秒数
  ageSec: number;
}

export interface PuddleThemePalette {
  name: PuddleThemeName;
  // 底面（ダーク＝夜の濡れたアスファルト，ライト＝雨上がりの濡れた白い舗装）の基本色と粒の色
  substrateBase: RgbTuple;
  substrateAlt: RgbTuple;
  groutOrGrain: RgbTuple;
  // 空の映り込み（天頂・地平線）
  skyZenith: RgbTuple;
  skyHorizon: RgbTuple;
  // 波の斜面に立つ鋭い光と，遠くの光のにじみ
  specularColor: RgbTuple;
  distantWarmLight: RgbTuple;
  distantCoolLight: RgbTuple;
  // 水面の物理調整値（浅い角度の映り込み・底の屈折深さ・水面の粗さ・波の傾き係数）
  fresnelMin: number;
  fresnelMax: number;
  refractionDepth: number;
  specularRoughness: number;
  normalScale: number;
  // 世界観の映り込み（点描の惑星と線の三角錐）の強さ
  worldReflectionAlpha: number;
  worldAccents: readonly [RgbTuple, RgbTuple, RgbTuple, RgbTuple];
}

// ライト（雨上がりの濡れた白い舗装）とダーク（夜の濡れたアスファルト）の配色
export const PUDDLE_THEMES: Record<PuddleThemeName, PuddleThemePalette> = {
  light: {
    name: 'light',
    // タイル目地のない濡れた白い細骨材舗装（清潔な白さを保ちつつ，白い照り返しが際立つ明度）
    substrateBase: [0.885, 0.896, 0.912],
    substrateAlt: [0.972, 0.976, 0.985],
    // 微細鉱物粒の陰影と波の影側斜面に使うクールスレート
    groutOrGrain: [0.700, 0.730, 0.774],
    // 波が傾いたときに立体的な明暗を生む澄んだ空と明るい水平線
    skyZenith: [0.655, 0.742, 0.855],
    skyHorizon: [0.968, 0.976, 0.990],
    specularColor: [1.0, 1.0, 1.0],
    // ダークと同じ構成で水面に柔らかくにじむ暖光・冷光
    distantWarmLight: [1.0, 0.78, 0.44],
    distantCoolLight: [0.46, 0.74, 1.0],
    fresnelMin: 0.18,
    fresnelMax: 0.86,
    refractionDepth: 0.16,
    specularRoughness: 0.020,
    normalScale: 2.65,
    worldReflectionAlpha: 0.24,
    worldAccents: PUDDLE_WORLD_ACCENTS.light,
  },
  dark: {
    name: 'dark',
    substrateBase: [0.026, 0.030, 0.039],
    substrateAlt: [0.062, 0.070, 0.086],
    groutOrGrain: [0.118, 0.132, 0.156],
    skyZenith: [0.020, 0.034, 0.070],
    skyHorizon: [0.112, 0.158, 0.246],
    specularColor: [0.88, 0.93, 1.0],
    distantWarmLight: [1.0, 0.72, 0.34],
    distantCoolLight: [0.43, 0.70, 1.0],
    fresnelMin: 0.18,
    fresnelMax: 0.88,
    refractionDepth: 0.14,
    specularRoughness: 0.030,
    normalScale: 2.25,
    worldReflectionAlpha: 0.28,
    worldAccents: PUDDLE_WORLD_ACCENTS.dark,
  },
};

// ===== 補助関数 =====

function clamp(value: number, minimum: number, maximum: number): number {
  if (!Number.isFinite(value)) return minimum;
  return Math.min(maximum, Math.max(minimum, value));
}

// 決定論的な擬似乱数（32bit Mulberry32 ステップ）．同じ seed からは常に同じ値と次の seed を返す
const PRNG_INCREMENT = 0x6d2b79f5;
const PRNG_UINT32_RANGE = 4294967296;

export function nextPuddleRandom(seed: number): { value: number; nextSeed: number } {
  const safeSeed = Number.isFinite(seed) ? seed | 0 : 1;
  const nextSeed = (safeSeed + PRNG_INCREMENT) | 0;
  let mixed = Math.imul(nextSeed ^ (nextSeed >>> 15), 1 | nextSeed);
  mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed);
  const unsigned = (mixed ^ (mixed >>> 14)) >>> 0;
  return { value: unsigned / PRNG_UINT32_RANGE, nextSeed };
}

// テーマ名から配色パレットを返す（未知の入力は安全にライトへ倒す）
export function getPuddleTheme(isDark: boolean): PuddleThemePalette {
  return isDark ? PUDDLE_THEMES.dark : PUDDLE_THEMES.light;
}

// 画面幅とタッチ環境から品質プロファイルを選ぶ（小画面・タッチでは軽くする）
export function getPuddleProfile(viewportWidth: number, isCoarsePointer: boolean): PuddleProfile {
  const safeWidth = Number.isFinite(viewportWidth) ? viewportWidth : 1440;
  const compact = isCoarsePointer || safeWidth < PUDDLE_COMPACT_BREAKPOINT_PX;
  if (compact) {
    return {
      compact: true,
      simDivisor: PUDDLE_COMPACT_SIM_DIVISOR,
      maxDpr: PUDDLE_COMPACT_MAX_DPR,
      maxFps: PUDDLE_COMPACT_MAX_FPS,
      dropMinMs: PUDDLE_COMPACT_DROP_MIN_MS,
      dropMaxMs: PUDDLE_COMPACT_DROP_MAX_MS,
    };
  }
  return {
    compact: false,
    simDivisor: PUDDLE_DESKTOP_SIM_DIVISOR,
    maxDpr: PUDDLE_DESKTOP_MAX_DPR,
    maxFps: PUDDLE_DESKTOP_MAX_FPS,
    dropMinMs: PUDDLE_DROP_MIN_MS,
    dropMaxMs: PUDDLE_DROP_MAX_MS,
  };
}

// 波の高さ場テクスチャの解像度（画面の約 1/4，小画面は約 1/6．比率を保ち上限・下限に収める）
export function getPuddleSimSize(
  cssWidth: number,
  cssHeight: number,
  divisor: number = PUDDLE_DESKTOP_SIM_DIVISOR,
): PuddleSize {
  if (!Number.isFinite(cssWidth) || !Number.isFinite(cssHeight) || cssWidth <= 0 || cssHeight <= 0) {
    return { width: PUDDLE_SIM_MIN_DIM, height: PUDDLE_SIM_MIN_DIM };
  }
  const safeDivisor = Number.isFinite(divisor) && divisor > 0 ? divisor : PUDDLE_DESKTOP_SIM_DIVISOR;
  let width = Math.round(cssWidth / safeDivisor);
  let height = Math.round(cssHeight / safeDivisor);
  const longest = Math.max(width, height);
  if (longest > PUDDLE_SIM_MAX_DIM) {
    const scale = PUDDLE_SIM_MAX_DIM / longest;
    width = Math.round(width * scale);
    height = Math.round(height * scale);
  }
  return {
    width: Math.max(PUDDLE_SIM_MIN_DIM, width),
    height: Math.max(PUDDLE_SIM_MIN_DIM, height),
  };
}

// 表示用キャンバスの実ピクセル寸法（DPR に上限を掛ける）
export function getPuddleCanvasSize(
  cssWidth: number,
  cssHeight: number,
  devicePixelRatio: number,
  maxDpr: number = PUDDLE_DESKTOP_MAX_DPR,
): { width: number; height: number; dpr: number } {
  const safeMaxDpr = Number.isFinite(maxDpr) && maxDpr > 0 ? maxDpr : PUDDLE_DESKTOP_MAX_DPR;
  const safeRawDpr = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  const dpr = Math.min(safeMaxDpr, safeRawDpr);
  const width = Number.isFinite(cssWidth) && cssWidth > 0 ? Math.max(1, Math.round(cssWidth * dpr)) : 1;
  const height = Number.isFinite(cssHeight) && cssHeight > 0 ? Math.max(1, Math.round(cssHeight * dpr)) : 1;
  return { width, height, dpr };
}

// ===== 波の減衰・伝播の純粋関数 =====

// 経過時間に応じた指数減衰係数（0〜1）．時間が経つほど単調に弱まる
export function getRippleDecayFactor(elapsedSec: number, dampingPerSec: number = PUDDLE_RIPPLE_TIME_DECAY): number {
  if (!Number.isFinite(elapsedSec) || elapsedSec <= 0) return 1;
  if (!Number.isFinite(dampingPerSec) || dampingPerSec <= 0) return 1;
  return Math.exp(-dampingPerSec * elapsedSec);
}

// 波紋の包絡線（時刻 elapsedSec での最大振幅）．同じ入力なら常に同じ値，時間で必ず弱まる
export function evaluateRippleEnvelope(distance: number, elapsedSec: number, strength: number = 1): number {
  if (
    !Number.isFinite(distance) ||
    !Number.isFinite(elapsedSec) ||
    !Number.isFinite(strength) ||
    distance < 0 ||
    elapsedSec < 0 ||
    strength <= 0
  ) {
    return 0;
  }
  const frontRadius = elapsedSec * PUDDLE_RIPPLE_SPEED;
  const deltaFromFront = distance - frontRadius;
  // 波面の前後に広がるガウス包絡（時間が経つほど幅が少しずつ広がり，振幅は指数的に弱まる）
  const bandWidth = 0.045 + elapsedSec * 0.032;
  const spatialBell = Math.exp(-(deltaFromFront * deltaFromFront) / (2 * bandWidth * bandWidth));
  const radialSpread = 1 / Math.sqrt(1 + distance * PUDDLE_RIPPLE_DISTANCE_DECAY);
  const timeFade = getRippleDecayFactor(elapsedSec, PUDDLE_RIPPLE_TIME_DECAY);
  return strength * spatialBell * radialSpread * timeFade;
}

// 単一の波紋による水面高さ（静止フレームの描画と単体テストに使う）
export function evaluateRippleHeight(distance: number, elapsedSec: number, strength: number = 1): number {
  const envelope = evaluateRippleEnvelope(distance, elapsedSec, strength);
  if (envelope <= 0) return 0;
  const phase = (distance - elapsedSec * PUDDLE_RIPPLE_SPEED) * PUDDLE_RIPPLE_FREQUENCY;
  return envelope * Math.cos(phase);
}

// GPU の 9 点等方ラプラシアン 1 ステップと同等の純粋関数（単体テストで安定性・減衰を検証できる）
export function stepWaveSample(
  centerHeight: number,
  orthogonalSum: number,
  diagonalSum: number,
  velocity: number,
  dtSec: number = PUDDLE_FIXED_STEP_SEC,
): { height: number; velocity: number } {
  const safeDt = clamp(dtSec, 0, PUDDLE_MAX_DELTA_MS / 1000);
  const laplacian = 0.2 * orthogonalSum + 0.05 * diagonalSum - centerHeight;
  const stepRatio = safeDt / PUDDLE_FIXED_STEP_SEC;
  const velocityDecay = getRippleDecayFactor(safeDt, PUDDLE_VELOCITY_DAMPING_PER_SEC);
  const heightDecay = getRippleDecayFactor(safeDt, PUDDLE_HEIGHT_DAMPING_PER_SEC);
  const nextVelocity = (velocity + PUDDLE_WAVE_SPEED_SQ * laplacian * stepRatio) * velocityDecay;
  const nextHeight = (centerHeight + nextVelocity * stepRatio) * heightDecay;
  return { height: nextHeight, velocity: nextVelocity };
}

// ===== 雨粒・押下波紋の生成 =====

// 次の雨粒までの待ち時間（ミリ秒）を [dropMinMs, dropMaxMs] の範囲に収める
export function getNextRaindropIntervalMs(randomUnit: number, compact: boolean = false): number {
  const minMs = compact ? PUDDLE_COMPACT_DROP_MIN_MS : PUDDLE_DROP_MIN_MS;
  const maxMs = compact ? PUDDLE_COMPACT_DROP_MAX_MS : PUDDLE_DROP_MAX_MS;
  const t = clamp(randomUnit, 0, 1);
  return Math.round(minMs + (maxMs - minMs) * t);
}

// 決定論的な雨粒 1 滴を生成する（同じ seed なら常に同じ位置・大きさ・色番号）
export function createRaindrop(
  seed: number,
  compact: boolean = false,
): { drop: PuddleDrop; nextSeed: number } {
  const r1 = nextPuddleRandom(seed);
  const r2 = nextPuddleRandom(r1.nextSeed);
  const r3 = nextPuddleRandom(r2.nextSeed);
  const r4 = nextPuddleRandom(r3.nextSeed);
  const r5 = nextPuddleRandom(r4.nextSeed);

  const span = 1 - PUDDLE_DROP_EDGE_MARGIN * 2;
  const u = PUDDLE_DROP_EDGE_MARGIN + r1.value * span;
  const v = PUDDLE_DROP_EDGE_MARGIN + r2.value * span;
  const radiusScale = compact ? 0.85 : 1;
  const radiusPx =
    (PUDDLE_RAIN_RADIUS_MIN_PX + (PUDDLE_RAIN_RADIUS_MAX_PX - PUDDLE_RAIN_RADIUS_MIN_PX) * r3.value) *
    radiusScale;
  const strength =
    PUDDLE_RAIN_STRENGTH_MIN + (PUDDLE_RAIN_STRENGTH_MAX - PUDDLE_RAIN_STRENGTH_MIN) * r4.value;
  const accentIndex = Math.min(3, Math.floor(r5.value * 4));

  return {
    drop: { u, v, radiusPx, strength, accentIndex },
    nextSeed: r5.nextSeed,
  };
}

// クリック・タップ位置（CSS ピクセル相対位置 0〜1）から波紋を作る．範囲外や不正値は null
export function createPointerDrop(u: number, v: number, accentSeed: number = 0): PuddleDrop | null {
  if (!Number.isFinite(u) || !Number.isFinite(v) || u < 0 || u > 1 || v < 0 || v > 1) {
    return null;
  }
  const accentIndex = Math.abs(Math.floor(Number.isFinite(accentSeed) ? accentSeed : 0)) % 4;
  return {
    u,
    v,
    radiusPx: PUDDLE_POINTER_RADIUS_PX,
    strength: PUDDLE_POINTER_STRENGTH,
    accentIndex,
  };
}

// prefers-reduced-motion や WebGL2 非対応の静止 1 枚で使う代表波紋の組（常に同じ結果）
export function createStaticPuddleDrops(compact: boolean = false): readonly PuddleStaticDrop[] {
  const all: readonly PuddleStaticDrop[] = [
    { u: 0.24, v: 0.68, radiusPx: 14, strength: 0.78, accentIndex: 3, ageSec: 0.55 },
    { u: 0.74, v: 0.42, radiusPx: 13, strength: 0.72, accentIndex: 2, ageSec: 0.95 },
    { u: 0.48, v: 0.26, radiusPx: 11, strength: 0.62, accentIndex: 0, ageSec: 1.45 },
    { u: 0.82, v: 0.78, radiusPx: 12, strength: 0.66, accentIndex: 1, ageSec: 0.35 },
    { u: 0.14, v: 0.24, radiusPx: 12, strength: 0.64, accentIndex: 2, ageSec: 1.15 },
  ];
  return compact ? all.slice(0, 3) : all;
}

// ===== ループ時間管理（useCanvasLoop.ts の規約に合わせる）=====

// 前回フレームからの経過時間（ミリ秒）．初回・再開直後は 0，長い休止後は PUDDLE_MAX_DELTA_MS で頭打ち
export function getPuddleDeltaMs(nowMs: number, previousNowMs: number | null): number {
  if (previousNowMs === null || !Number.isFinite(nowMs) || !Number.isFinite(previousNowMs)) {
    return 0;
  }
  const raw = nowMs - previousNowMs;
  if (raw <= 0) return 0;
  return Math.min(PUDDLE_MAX_DELTA_MS, raw);
}

// fps 上限に従ってこのフレームを描くべきか判定する
export function shouldRenderPuddleFrame(
  nowMs: number,
  lastRenderMs: number | null,
  maxFps: number = PUDDLE_DESKTOP_MAX_FPS,
): boolean {
  if (lastRenderMs === null || !Number.isFinite(lastRenderMs) || !Number.isFinite(nowMs)) {
    return true;
  }
  const safeFps = Number.isFinite(maxFps) && maxFps > 0 ? maxFps : PUDDLE_DESKTOP_MAX_FPS;
  const minIntervalMs = 1000 / safeFps;
  return nowMs - lastRenderMs >= minIntervalMs - 1;
}
