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

// ライトモード専用の立体雲・空ドーム FBO の解像度と更新間隔（60fps 水面反射と両立）
export const PUDDLE_SKY_DESKTOP_WIDTH = 768;
export const PUDDLE_SKY_DESKTOP_HEIGHT = 448;
export const PUDDLE_SKY_COMPACT_WIDTH = 448;
export const PUDDLE_SKY_COMPACT_HEIGHT = 256;
export const PUDDLE_SKY_DESKTOP_MIN_INTERVAL_SEC = 1 / 20;
export const PUDDLE_SKY_COMPACT_MIN_INTERVAL_SEC = 1 / 12;
export const PUDDLE_SKY_SCROLL_FORCE_PX = 24;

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

// ===== Hero 惑星 → 波紋リング展開（方向 2）の定数 =====
// Hero の下端が画面のこの位置（画面高に対する割合）まで上った瞬間に着水展開を開始し，About 到着直前で全画面へ広げ切る
export const PUDDLE_REVEAL_START_VIEWPORT_SHARE = 0.42;
export const PUDDLE_REVEAL_END_VIEWPORT_SHARE = 0.08;
// 着水トリガーのしきい値（下向き通過で 1 発の大きな GPU 波紋を注入，上へ戻すと再武装）
export const PUDDLE_IMPACT_THRESHOLD = 0.03;
export const PUDDLE_IMPACT_RESET_THRESHOLD = 0.008;
export const PUDDLE_IMPACT_DROP_RADIUS_PX = 28;
export const PUDDLE_IMPACT_DROP_STRENGTH = 1.05;
export const PUDDLE_IMPACT_FLASH_DURATION_MS = 650;
// 惑星座標から展開原点を決めるときの画面端からの安全余白
export const PUDDLE_REVEAL_ORIGIN_MARGIN = 0.1;
// 波紋リング展開完了後の「全画面モード」を示す半径（シェーダー側でマスク計算を省く）
export const PUDDLE_FULL_REVEAL_RADIUS = 4.0;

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

// スクロール区間ごとの「東京の裏路地」水面反射ムード（100% プロシージャル WebGL2・ライト／ダーク両対応）
export interface PuddleAlleyMood {
  // 主光源（赤提灯・街灯・ティールネオン・玄関灯）のにじみ色
  warmLight: RgbTuple;
  // 補助光源（格子窓・自販機・月光・暖色入口）のにじみ色
  coolLight: RgbTuple;
  // 第 3 の色調アクセント
  accentLight: RgbTuple;
  // 頭上を横切るごく細い電線シルエットの強さ（0〜1）
  wireStrength: number;
  // 暖かな提灯・玄関灯のにじみ強度（About・Contact で強め）
  lanternGlow: number;
  // 静かな単色ティールネオン反射の強度（Skills・GitHub で強め）
  neonGlow: number;
}

export interface PuddleSectionAnchors {
  aboutTop: number;
  projectsTop: number;
  skillsTop: number;
  contactTop: number;
}

export interface PuddleOriginUv {
  u: number;
  v: number;
}

// 4 区間（0: About/Profile 暖色提灯 → 1: Apps/Works 青白自販機・街灯 → 2: Skills/GitHub 単色ティール → 3: Contact 暖色玄関灯）
export const PUDDLE_ALLEY_MOODS: Record<
  PuddleThemeName,
  readonly [PuddleAlleyMood, PuddleAlleyMood, PuddleAlleyMood, PuddleAlleyMood]
> = {
  dark: [
    // About / Profile：ほのかな赤提灯と格子窓の暖色光＋細い電線
    {
      warmLight: [1.0, 0.36, 0.17],
      coolLight: [1.0, 0.72, 0.36],
      accentLight: [0.42, 0.66, 0.98],
      wireStrength: 0.34,
      lanternGlow: 0.92,
      neonGlow: 0.08,
    },
    // Apps / Works：青白い自販機と丸型街灯のクリアブルー
    {
      warmLight: [0.88, 0.94, 1.0],
      coolLight: [0.36, 0.72, 1.0],
      accentLight: [0.56, 0.50, 0.98],
      wireStrength: 0.28,
      lanternGlow: 0.16,
      neonGlow: 0.22,
    },
    // Skills / GitHub：静かな単色ティール（組込みの世界色）のネオン反射＋澄んだ夜空
    {
      warmLight: [0.14, 0.88, 0.72],
      coolLight: [0.44, 0.74, 0.98],
      accentLight: [0.94, 0.68, 0.34],
      wireStrength: 0.30,
      lanternGlow: 0.14,
      neonGlow: 0.92,
    },
    // Contact：暖かな玄関灯と琥珀のにじみで穏やかに締める
    {
      warmLight: [1.0, 0.64, 0.28],
      coolLight: [1.0, 0.80, 0.48],
      accentLight: [0.45, 0.70, 0.96],
      wireStrength: 0.24,
      lanternGlow: 0.86,
      neonGlow: 0.10,
    },
  ],
  light: [
    // About / Profile：雨上がりの朝の柔らかな陽射しと暖色ハイライト＋細い電線
    {
      warmLight: [1.0, 0.58, 0.34],
      coolLight: [1.0, 0.84, 0.52],
      accentLight: [0.24, 0.62, 0.98],
      wireStrength: 0.32,
      lanternGlow: 0.72,
      neonGlow: 0.06,
    },
    // Apps / Works：澄んだ青空と白青いガラス反射のクリアブルー
    {
      warmLight: [0.80, 0.92, 1.0],
      coolLight: [0.22, 0.62, 1.0],
      accentLight: [0.56, 0.52, 0.96],
      wireStrength: 0.26,
      lanternGlow: 0.12,
      neonGlow: 0.18,
    },
    // Skills / GitHub：澄んだミネラルティールと晴天の空の帯
    {
      warmLight: [0.08, 0.74, 0.62],
      coolLight: [0.26, 0.68, 1.0],
      accentLight: [1.0, 0.78, 0.44],
      wireStrength: 0.28,
      lanternGlow: 0.10,
      neonGlow: 0.80,
    },
    // Contact：午後の暖かな金色の陽だまりと澄んだ空
    {
      warmLight: [1.0, 0.68, 0.34],
      coolLight: [1.0, 0.86, 0.58],
      accentLight: [0.28, 0.66, 0.98],
      wireStrength: 0.24,
      lanternGlow: 0.74,
      neonGlow: 0.08,
    },
  ],
};

// ライト（滑らかな白石の床＋青空鏡面水溜まり）とダーク（夜の濡れたアスファルト）の配色
export const PUDDLE_THEMES: Record<PuddleThemeName, PuddleThemePalette> = {
  light: {
    name: 'light',
    // 白カード（#ffffff）から一段落ち着いたラフ仕上げ一枚白大理石の基本色と明るい方解石クラウド
    substrateBase: [0.855, 0.868, 0.888],
    substrateAlt: [0.946, 0.948, 0.954],
    // 天然大理石の石脈（ベイン）と濡れ縁（メニスカス）に使う澄んだスレート鉱物色
    groutOrGrain: [0.545, 0.590, 0.655],
    // 水溜まりへ鏡のように映り込む雨上がりの澄んだ晴天ブルーと明るい水平線
    skyZenith: [0.145, 0.455, 0.875],
    skyHorizon: [0.875, 0.946, 0.996],
    specularColor: [1.0, 1.0, 1.0],
    // 4 区間の陽光・大気色温度シフトに使う暖光・冷光
    distantWarmLight: [1.0, 0.78, 0.52],
    distantCoolLight: [0.24, 0.64, 1.0],
    fresnelMin: 0.24,
    fresnelMax: 0.93,
    refractionDepth: 0.14,
    specularRoughness: 0.015,
    normalScale: 2.85,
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

// ===== Hero 惑星 → 波紋リング展開＆路地ムード補間の純粋関数 =====

function smoothstep01(t: number): number {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

function lerpNumber(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpRgb(a: RgbTuple, b: RgbTuple, t: number): RgbTuple {
  return [lerpNumber(a[0], b[0], t), lerpNumber(a[1], b[1], t), lerpNumber(a[2], b[2], t)];
}

// Hero の下端〜About の上端の間で，波紋展開の進み具合（0 = Hero 表示中・完全透過，1 = 全画面水溜まり）を算出する
export function getPuddleRevealProgress(
  scrollY: number,
  heroBottomPx: number,
  aboutTopPx: number,
  viewportHeight: number,
): number {
  if (
    !Number.isFinite(scrollY) ||
    !Number.isFinite(heroBottomPx) ||
    !Number.isFinite(aboutTopPx) ||
    !Number.isFinite(viewportHeight) ||
    viewportHeight <= 0
  ) {
    return 1;
  }
  const startY = Math.max(0, heroBottomPx - viewportHeight * PUDDLE_REVEAL_START_VIEWPORT_SHARE);
  const rawEndY = aboutTopPx - viewportHeight * PUDDLE_REVEAL_END_VIEWPORT_SHARE;
  const endY = Math.max(startY + Math.max(120, viewportHeight * 0.25), rawEndY);
  return clamp((scrollY - startY) / (endY - startY), 0, 1);
}

// 画面上の惑星の枠（px）から，WebGL 正規化座標（u: 左→右, v: 下→上）での着水原点を得る
export function getPuddleOriginFromFrame(
  frame: { left: number; top: number; size: number } | null,
  viewportWidth: number,
  viewportHeight: number,
): PuddleOriginUv {
  if (
    !frame ||
    !Number.isFinite(frame.left) ||
    !Number.isFinite(frame.top) ||
    !Number.isFinite(frame.size) ||
    frame.size <= 0 ||
    !Number.isFinite(viewportWidth) ||
    !Number.isFinite(viewportHeight) ||
    viewportWidth <= 0 ||
    viewportHeight <= 0
  ) {
    return { u: 0.72, v: 0.52 };
  }
  const cx = frame.left + frame.size * 0.5;
  const cy = frame.top + frame.size * 0.5;
  const margin = PUDDLE_REVEAL_ORIGIN_MARGIN;
  return {
    u: clamp(cx / viewportWidth, margin, 1 - margin),
    v: clamp(1 - cy / viewportHeight, margin, 1 - margin),
  };
}

// 展開進捗（0〜1）から，原点を中心に画面の最も遠い隅まで覆い切るアスペクト補正済み半径を返す
export function getPuddleRevealRadiusNorm(
  progress: number,
  originU: number,
  originV: number,
  aspect: number,
): number {
  const safeProgress = clamp(progress, 0, 1);
  if (safeProgress <= 0) return 0;
  if (safeProgress >= 1) return PUDDLE_FULL_REVEAL_RADIUS;

  const safeAspect = Number.isFinite(aspect) && aspect > 0 ? aspect : 16 / 9;
  const safeU = clamp(originU, 0, 1);
  const safeV = clamp(originV, 0, 1);
  const dx = Math.max(safeU, 1 - safeU) * safeAspect;
  const dy = Math.max(safeV, 1 - safeV);
  const maxCornerDist = Math.hypot(dx, dy) * 1.12;
  // 着水直後は軽快に広がり，画面四隅へ向けて柔らかく収まるイージング
  const eased = 1 - Math.pow(1 - safeProgress, 2.25);
  return eased * maxCornerDist;
}

// Hero の惑星から落ちる「最初の一滴」の波紋データを作る
export function createImpactDrop(u: number, v: number, accentIndex: number = 3): PuddleDrop {
  const safeU = clamp(u, PUDDLE_DROP_EDGE_MARGIN, 1 - PUDDLE_DROP_EDGE_MARGIN);
  const safeV = clamp(v, PUDDLE_DROP_EDGE_MARGIN, 1 - PUDDLE_DROP_EDGE_MARGIN);
  const safeAccent = Math.abs(Math.floor(Number.isFinite(accentIndex) ? accentIndex : 3)) % 4;
  return {
    u: safeU,
    v: safeV,
    radiusPx: PUDDLE_IMPACT_DROP_RADIUS_PX,
    strength: PUDDLE_IMPACT_DROP_STRENGTH,
    accentIndex: safeAccent,
  };
}

// スクロール位置に応じて，4 つの路地ムード（About → Apps/Works → Skills/GitHub → Contact）を滑らかに補間する
export function getAlleyMoodAtScroll(
  scrollY: number,
  anchors: PuddleSectionAnchors,
  isDark: boolean,
): PuddleAlleyMood {
  const moods = isDark ? PUDDLE_ALLEY_MOODS.dark : PUDDLE_ALLEY_MOODS.light;
  const safeScroll = Number.isFinite(scrollY) ? scrollY : 0;
  const stops = [
    Number.isFinite(anchors.aboutTop) ? anchors.aboutTop : 0,
    Number.isFinite(anchors.projectsTop) ? anchors.projectsTop : 2400,
    Number.isFinite(anchors.skillsTop) ? anchors.skillsTop : 5600,
    Number.isFinite(anchors.contactTop) ? anchors.contactTop : 8400,
  ] as const;

  if (safeScroll <= stops[0]) return moods[0];
  if (safeScroll >= stops[3]) return moods[3];

  for (let i = 0; i < 3; i += 1) {
    const fromY = stops[i];
    const toY = stops[i + 1];
    if (safeScroll <= toY) {
      const span = Math.max(1, toY - fromY);
      const t = smoothstep01((safeScroll - fromY) / span);
      const a = moods[i];
      const b = moods[i + 1];
      return {
        warmLight: lerpRgb(a.warmLight, b.warmLight, t),
        coolLight: lerpRgb(a.coolLight, b.coolLight, t),
        accentLight: lerpRgb(a.accentLight, b.accentLight, t),
        wireStrength: lerpNumber(a.wireStrength, b.wireStrength, t),
        lanternGlow: lerpNumber(a.lanternGlow, b.lanternGlow, t),
        neonGlow: lerpNumber(a.neonGlow, b.neonGlow, t),
      };
    }
  }
  return moods[3];
}

// フッターが画面下から入ってきた分だけ固定水溜まりを下端から正確にクリップする px 量を返す
export function getFooterBottomClipPx(footerTopPx: number | null, viewportHeight: number): number {
  if (
    footerTopPx === null ||
    !Number.isFinite(footerTopPx) ||
    !Number.isFinite(viewportHeight) ||
    viewportHeight <= 0
  ) {
    return 0;
  }
  return Math.max(0, Math.min(viewportHeight, Math.ceil(viewportHeight - footerTopPx)));
}
