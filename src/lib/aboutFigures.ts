// 自己紹介の「点の図形」の計算（画面に触れない純粋関数．テストは tests/anim-about-figures.test.mjs）．
// 全 4 章で同じ数の粒（24,000 個）が「脳」の外殻を形成し（実在の脳のモデル＝OpenGameArt「Brain and Skull」CC0 の表面から取る．無いときは式で組んだ脳），章ごとに視点角と 3D ワイヤーフレーム粒子形状（tetra / cube / cross / octa）を切り替える．
// 座標は中心が原点，縦横とも -1〜1 の箱（y は下向きが正，z は手前が正）．同じ入力からは必ず同じ並びになる．

// 図形を作る点の数（どの図形も同じ数で並び替える）．参考サイトの細かさに合わせ，粒を小さく多くして脳のしわを細かく刻む
export const FIGURE_POINT_COUNT = 24000;

// 1 章を読ませる長さと，次の章へ並び替える長さの比（並び替えを 1 としたときの，読ませる長さ）
export const HOLD_SHARE = 1.6;
const MOVE_SHARE = 1;

// 点ごとの出発の遅れの幅（0〜1 の並び替えのうち，この割合までばらつかせる）
export const POINT_STAGGER = 0.56;
// 並び替えの途中で，まっすぐな道から横へふくらむ量（箱の座標）
export const POINT_SWIRL = 0.72;
// 文章が消え切る距離（章の番号の差．0.5 で，章と章のちょうど中間で入れ替わる）
export const COPY_FADE_SPAN = 0.5;

// 並び替えの途中で，点が手前・奥へ浮く量（箱の座標）．浮いた点は大きくぼけて見える
export const POINT_LIFT = 1.25;
// 並び替えの途中で，点が四方へ散る量（箱の座標．点ごとの大きさで 0.3〜1 倍にばらつく）
export const POINT_SCATTER = 2.85;
// 視点から図形の板までの距離（箱の座標．小さいほど遠近が強い）
export const CAMERA_DISTANCE = 3.4;
// 最初の立体（脳）のおおよその半径（箱の座標）と，脳を見せる正面寄り水平視点（縦には傾けず横方向へ回す）
export const SPHERE_RADIUS = 0.8;
export const BRAIN_VIEW_X = 0.08;
export const BRAIN_VIEW_Y = 0.56;

export type AboutFigureKind = 'learn' | 'apps' | 'hardware' | 'trust';

// 各章の脳の標準カメラ角（上下・左右の傾き．ラジアン．x が負で上から見下ろす）．参考サイトの流れに合わせ，
// 1 章目は真横，2 章目は少し上からの正面（2 つの半球），3 章目は斜め上，4 章目は反対側の真横を見せる
export const FIGURE_VIEWS: Readonly<Record<AboutFigureKind, { readonly x: number; readonly y: number }>> = {
  learn: { x: BRAIN_VIEW_X, y: BRAIN_VIEW_Y },
  apps: { x: -0.22, y: 1.5708 },
  hardware: { x: -0.5, y: 0.3 },
  trust: { x: -0.12, y: 3.3 },
};

// tone（0〜1）から 4 色区分番号（0..3）と溝の奥判定を返す（脳と全彫刻で共通）
export const getFigureColorBucket = (tone: number): 0 | 1 | 2 | 3 => (tone < 0.3 ? 0 : tone < 0.58 ? 1 : tone < 0.82 ? 2 : 3);
export const isFigureCrevice = (tone: number): boolean =>
  tone < 0.1 || (tone >= 0.3 && tone < 0.4) || (tone >= 0.58 && tone < 0.66) || (tone >= 0.82 && tone < 0.88);

// 立体の図形：表面に置いた粒の位置と，その場所の面の向き（外向きの法線）
export interface AboutFigure {
  // x, y, z を順に並べた座標（長さは 粒の数 × 3）
  points: Float32Array;
  // 面の向き（長さは 粒の数 × 3）．視線に対して縁にあたる粒を見分けるのに使う
  normals: Float32Array;
  // 色の決め方に使う値（0〜1．長さは粒の数）．小さい値は白，大きい値はほかの章の色になる
  tones: Float32Array;
  // 部位（長さは粒の数．BRAIN_REGION_*．脳幹は淡く描き，大きな溝は脳葉の境目の弧として色を寄せる）．無いときはすべて面
  regions?: Uint8Array;
}

// 部位の番号：0 が大脳・小脳の面，1 が脳幹，2 が大きな溝（脳葉の境目），3 が内側の殻（縁だけを描き，外形の内側に沿う金の弧になる）
export const BRAIN_REGION_SURFACE = 0;
export const BRAIN_REGION_STEM = 1;
export const BRAIN_REGION_GROOVE = 2;
export const BRAIN_REGION_INNER = 3;
// 4 が左右の大脳半球の割れ目の壁（淡く描き，光のにじみに入れない）
export const BRAIN_REGION_MEDIAL = 4;

const clamp01 = (value: number) => Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));

export function easeInOutCubic(value: number): number {
  const t = clamp01(value);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

// 種から決まる擬似乱数（mulberry32）．0 以上 1 未満
export function createRandom(seed: number): () => number {
  let state = (Math.floor(seed) >>> 0) || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 中心からの角度の順（同じ角度なら内側から）に並べ直す．図形から図形へ，粒が渦を巻くように流れる
function sortByAngle(figure: AboutFigure): AboutFigure {
  const count = figure.points.length / 3;
  const order = Array.from({ length: count }, (_, index) => index);
  const angle = (index: number) => Math.atan2(figure.points[index * 3 + 1], figure.points[index * 3]);
  const radius = (index: number) => Math.hypot(figure.points[index * 3], figure.points[index * 3 + 1]);
  order.sort((a, b) => angle(a) - angle(b) || radius(a) - radius(b) || a - b);
  const points = new Float32Array(count * 3), normals = new Float32Array(count * 3), tones = new Float32Array(count);
  const regions = figure.regions ? new Uint8Array(count) : undefined;
  order.forEach((source, target) => {
    tones[target] = figure.tones[source];
    if (regions && figure.regions) regions[target] = figure.regions[source];
    for (let axis = 0; axis < 3; axis += 1) {
      points[target * 3 + axis] = figure.points[source * 3 + axis];
      normals[target * 3 + axis] = figure.normals[source * 3 + axis];
    }
  });
  return regions ? { points, normals, tones, regions } : { points, normals, tones };
}

// ===== 学ぶ：脳（参考サイト dala.craftedbygc.com の脳輪郭・皮質の溝・小脳・脳幹・4 色分布に極限まで合わせた造形）=====
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
// 参考サイト（desktop-hero）の外郭極座標 r(θ) を 14 次フーリエ級数で近似した係数（x: 前後, y: 上下）
const BRAIN_FOURIER_A = [
  0.85889, 0.03956, 0.13554, -0.01105, -0.01732, -0.00503, -0.01582, 0.00906,
  -0.00014, 0.00474, 0.00621, -0.00026, -0.00044, -0.00105, -0.00359,
] as const;
const BRAIN_FOURIER_B = [
  0, 0.04988, -0.00105, 0.06738, 0.00205, 0.01365, -0.01759, -0.0091,
  0.00096, -0.00627, 0.00146, 0.00308, 0, 0.00131, -0.00152,
] as const;
const BRAIN_OFFSET_Y = -0.04;
const BRAIN_HEIGHT_SCALE = 0.94;
const BRAIN_HALF_WIDTH = 0.81;
// 大脳皮質のしわ（太く連続した脳回・脳溝）と大脳縦裂（左右半球の真ん中の深い割れ目）・小脳ヒダ
const GYRI_SCALE = 0.092;
const FOLIA_SCALE = 0.042;
const SYLVIAN_DEPTH = 0.058;
const TENTORIAL_DEPTH = 0.078;
const HEMI_CLEFT_DEPTH = 0.096;
const SPIRAL_JITTER = 0.015;
const SULCUS_PUSH = 0.024;
const SULCUS_FLOOR_LIMIT = 0.19;
const HEMI_SPLIT_GAP = 0.044;
const HEMI_TWIN_ARCH = 0.042;
// 脳幹（橋のふくらみを備え，側頭葉と小脳の谷間から自然になだらかへ抜ける）
const STEM_START_Y = 0.5;
const STEM_LENGTH = 0.38;
const STEM_TOP_RADIUS = 0.068;
const STEM_TAPER = 0.46;
const BRAIN_STEM_SHARE = 0.026;
// 色の区分（0〜1 の tone を About.tsx の 4 色＝白・金・紫・ティールへ割り当てる．下段は溝の底で暗く沈める値）
const TONE_BUCKETS: readonly [number, number, number, number] = [0.18, 0.48, 0.74, 0.94];
const TONE_SULCUS_BUCKETS: readonly [number, number, number, number] = [0.06, 0.36, 0.62, 0.85];
const SURFACE_EPS = 0.0022;

function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = clamp01((value - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function gaussian(value: number, center: number, width: number): number {
  const d = (value - center) / width;
  return Math.exp(-d * d);
}

function normalize3(x: number, y: number, z: number): [number, number, number] {
  const length = Math.hypot(x, y, z) || 1;
  return [x / length, y / length, z / length];
}

function hash01(index: number): number {
  const s = Math.sin(index * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
}

function smoothMin(a: number, b: number, k: number): number {
  const h = clamp01(0.5 + 0.5 * (b - a) / k);
  return a * h + b * (1 - h) - k * h * (1 - h);
}

function longitudinalMask(x: number, y: number): number {
  // 前頭〜頭頂〜後頭に加えて前側の下端も左右に分けたまま保ち，中脳・脳幹の付け根付近だけで静かに閉じる
  const stemRoot = smoothstep(0.5, 0.72, y) * smoothstep(-0.18, 0.04, x) * (1 - smoothstep(0.24, 0.42, x));
  return 1 - stemRoot;
}

// 角度 θ の脳輪郭半径（参考サイトのフーリエ輪郭を基準に，前頭葉の張り・側頭葉の膨らみ・小脳と後頭葉の段差を精密に整える）
function brainOutlineRadius(theta: number): number {
  let radius = BRAIN_FOURIER_A[0];
  for (let harmonic = 1; harmonic < BRAIN_FOURIER_A.length; harmonic += 1) {
    radius += BRAIN_FOURIER_A[harmonic] * Math.cos(harmonic * theta) + BRAIN_FOURIER_B[harmonic] * Math.sin(harmonic * theta);
  }
  const frontalCrown = 0.034 * gaussian(Math.sin(theta - 3.68), 0, 0.24) * (Math.cos(theta - 3.68) > 0 ? 1 : 0);
  const frontalPole = 0.048 * gaussian(Math.sin(theta - 2.98), 0, 0.18) * (Math.cos(theta - 2.98) > 0 ? 1 : 0);
  const orbitalStep = -0.11 * gaussian(Math.sin(theta - 2.28), 0, 0.14) * (Math.cos(theta - 2.28) > 0 ? 1 : 0);
  const temporalBelly = 0.064 * gaussian(Math.sin(theta - 1.78), 0, 0.21) * (Math.cos(theta - 1.78) > 0 ? 1 : 0);
  const stemValley = -0.092 * gaussian(Math.sin(theta - 1.28), 0, 0.11) * (Math.cos(theta - 1.28) > 0 ? 1 : 0);
  const cerebellumTuck = -0.02 * gaussian(Math.sin(theta - 0.82), 0, 0.17) * (Math.cos(theta - 0.82) > 0 ? 1 : 0);
  const occipitalNotch = -0.12 * gaussian(Math.sin(theta - 0.45), 0, 0.1) * (Math.cos(theta - 0.45) > 0 ? 1 : 0);
  const parietalSmooth = -0.03 * gaussian(Math.sin(theta - 5.45), 0, 0.28) * (Math.cos(theta - 5.45) > 0 ? 1 : 0);
  return radius + frontalCrown + frontalPole + orbitalStep + temporalBelly + stemValley + cerebellumTuck + occipitalNotch + parietalSmooth;
}

// 皮質の蛇行する脳回・脳溝の高さ（上〜前頭〜後頭は太く連続した筒状の脳回，側頭葉は平行に流れるひだ，小脳は細かなヒダを刻む）
function corticalFoldHeight(dx: number, dy: number, dz: number): { height: number; foliaMask: number; cleftDip: number } {
  const foliaMask = smoothstep(0.22, 0.42, dx) * smoothstep(0.28, 0.48, dy);
  const hemiPhase = dz >= 0 ? 0.38 : -0.38;
  const wx = dx + 0.22 * Math.sin(2.9 * dy + 1.2 * dz + 0.5 + hemiPhase) + 0.09 * Math.cos(4.8 * dz - 3.6 * dx);
  const wy = dy + 0.22 * Math.sin(2.8 * dz + 3.1 * dx - 0.4) + 0.09 * Math.cos(4.5 * dx - 3.4 * dy + hemiPhase);
  const wz = dz + 0.18 * Math.sin(3.1 * dx + 2.8 * dy + 0.9) + 0.08 * Math.cos(4.2 * dy - 3.2 * dz);

  const rA = Math.sqrt(Math.sin(wx * 8.8 + wy * 3.8 - wz * 1.8) ** 2 + 0.028);
  const rB = Math.sqrt(Math.sin(wy * 8.2 - wx * 3.6 + wz * 2.6 + 1.15) ** 2 + 0.028);
  const rC = Math.sqrt(Math.sin(wz * 7.6 + wx * 4.4 - wy * 4.1 + 2.3) ** 2 + 0.045);
  const net = 0.8 * smoothMin(rA, rB, 0.22) + 0.2 * rC;
  const upperCortex = Math.pow(clamp01((net - 0.17) / 0.77), 0.42);

  // 側頭葉（外側溝より下）は前方から後方へ斜めに流れる平行な脳回を強調する
  const sylY = 0.06 - 0.3 * dx + 0.05 * Math.sin(dx * 6.4 + 0.5);
  const temporalMask = smoothstep(-0.04, 0.16, dy - sylY) * smoothstep(-0.58, -0.22, dx) * (1 - foliaMask);
  const tempBand = Math.sqrt(Math.sin((dy + 0.26 * dx - 0.045 * Math.sin(dx * 5 + hemiPhase)) * 13.5 + hemiPhase) ** 2 + 0.032);
  const tempHeight = Math.pow(clamp01((tempBand - 0.18) / 0.8), 0.44);
  const cortexHeight = upperCortex * (1 - 0.75 * temporalMask) + tempHeight * (0.75 * temporalMask);

  // 外側溝（前頭・頭頂葉と側頭葉を分ける主溝）
  const sylMask = smoothstep(-0.68, -0.36, dx) * (1 - smoothstep(0.06, 0.36, dx)) * smoothstep(0.16, 0.48, Math.abs(dz));
  const sylDip = Math.exp(-(((dy - sylY) / 0.044) ** 2)) * sylMask;

  // 真ん中の大脳縦裂（左右半球を 2 つに割る深い溝）
  const cleftRegion = longitudinalMask(dx, dy);
  const cleftDip = Math.exp(-((dz / 0.105) ** 2)) * cleftRegion;

  // 小脳は細かな平行ヒダ（folia）を深く刻む
  const foliaWave = Math.sqrt(Math.sin(dy * 30 - dx * 6 + 0.45 * Math.sin(dx * 7.5)) ** 2 + 0.028);
  const foliaHeight = Math.pow(clamp01((foliaWave - 0.17) / 0.82), 0.5);
  const cerebrum = cortexHeight * (1 - 0.64 * sylDip) * (1 - 0.82 * cleftDip);
  const height = clamp01(cerebrum * (1 - foliaMask) + foliaHeight * foliaMask);
  return { height, foliaMask, cleftDip };
}

// 球面上で左右半球を一様に左右へ広げ（特定の列に粒が溜まらない滑らかな分割），脳溝の勾配に沿って点を脳回の壁・尾根へ寄せる
function warpDirectionForSulci(dx: number, dy: number, dz: number): [number, number, number] {
  const step = 0.01;
  let [x, y, z] = [dx, dy, dz];
  const cleftRegion = longitudinalMask(x, y);
  if (cleftRegion > 0.01) {
    const sign = z >= 0 ? 1 : -1;
    const spread = HEMI_SPLIT_GAP * cleftRegion;
    const targetZ = sign * (spread + (1 - spread) * Math.abs(z));
    [x, y, z] = normalize3(x, y, targetZ);
  }
  const lateral = smoothstep(0.1, 0.4, Math.abs(z));
  if (lateral <= 0.001) return [x, y, z];
  for (let pass = 0; pass < 3; pass += 1) {
    const gx = (corticalFoldHeight(...normalize3(x + step, y, z)).height - corticalFoldHeight(...normalize3(x - step, y, z)).height) / (2 * step);
    const gy = (corticalFoldHeight(...normalize3(x, y + step, z)).height - corticalFoldHeight(...normalize3(x, y - step, z)).height) / (2 * step);
    const gz = (corticalFoldHeight(...normalize3(x, y, z + step)).height - corticalFoldHeight(...normalize3(x, y, z - step)).height) / (2 * step);
    const gradMag = Math.hypot(gx, gy, gz);
    if (gradMag > 0.02) {
      const h = corticalFoldHeight(x, y, z).height;
      const push = SULCUS_PUSH * 0.34 * (1 - smoothstep(0.15, 0.88, h)) * lateral;
      [x, y, z] = normalize3(x + (gx / gradMag) * push, y + (gy / gradMag) * push, z + (gz / gradMag) * push);
    }
  }
  return [x, y, z];
}

// 脳全体の立体表面：左右の半球それぞれを丸く盛り上げて中央に深い縦裂を通し，尾根を基準に深いシワと小脳ヒダを彫り込む
function brainSurface(dx: number, dy: number, dz: number): [number, number, number] {
  const rho = Math.hypot(dx, dy);
  const theta = Math.atan2(dy, dx);
  const targetRadius = brainOutlineRadius(theta);
  const blend = 1 - (1 - rho) ** 2;
  const radialScale = BRAIN_FOURIER_A[0] + (targetRadius - BRAIN_FOURIER_A[0]) * blend;
  const twinArch = HEMI_TWIN_ARCH * Math.exp(-(((Math.abs(dz) - 0.36) / 0.28) ** 2)) * (1 - smoothstep(0.05, 0.48, dy));
  // 下面の中央（脳幹付け根の上）をアーチ状に持ち上げ，左右の下葉を丸く張り出させて正面から見た双葉の谷を作る
  const inferiorSplitArch = 0.14 * Math.exp(-((dz / 0.2) ** 2)) * smoothstep(0.16, 0.58, dy);
  const inferiorLobeSag = 0.032 * Math.exp(-(((Math.abs(dz) - 0.48) / 0.22) ** 2)) * smoothstep(0.24, 0.68, dy) * (1 - smoothstep(0.2, 0.45, dx));
  const x = dx * radialScale;
  const y = BRAIN_OFFSET_Y + dy * radialScale * BRAIN_HEIGHT_SCALE - twinArch - inferiorSplitArch + inferiorLobeSag;

  const { height, foliaMask } = corticalFoldHeight(dx, dy, dz);
  // 前頭極と後頭極は角張らせず丸く絞り，中央〜下部の側頭葉だけ左右へ張り出させることで，斜め視点の眼窩くぼみと正面の鐘型を両立する
  const crownTaper = 1 - 0.12 * smoothstep(-0.28, -0.94, dy);
  const temporalCheek = 1 + 0.14 * smoothstep(-0.16, 0.28, dy) * (1 - smoothstep(0.6, 0.92, dy)) * (1 - smoothstep(0.24, 0.56, dx));
  const anteriorTaper = 1 - 0.15 * smoothstep(-0.36, -0.94, dx);
  const posteriorTaper = 1 - 0.18 * smoothstep(0.42, 0.96, dx);
  const orbitalTuck = 1 - 0.14 * smoothstep(-0.34, -0.84, dx) * smoothstep(0.06, 0.46, dy);
  const cereTuckZ = 1 - 0.36 * foliaMask;
  const zScale = BRAIN_HALF_WIDTH * (0.86 + 0.06 * gaussian(dx, 0, 0.55)) * crownTaper * temporalCheek * anteriorTaper * posteriorTaper * orbitalTuck * cereTuckZ;
  const z = dz * zScale;

  const cleftRegion = longitudinalMask(dx, dy);
  const hemiCleft = HEMI_CLEFT_DEPTH * Math.exp(-((dz / 0.072) ** 2)) * cleftRegion;
  const sylvianY = 0.01 - 0.31 * dx;
  const sylvianMask = smoothstep(-0.68, -0.4, dx) * (1 - smoothstep(0.1, 0.38, dx)) * smoothstep(0.18, 0.46, Math.abs(dz)) * (1 - 0.62 * smoothstep(0.66, 0.92, Math.abs(dz)));
  const sylvianGroove = SYLVIAN_DEPTH * Math.exp(-(((y - sylvianY) / 0.046) ** 2)) * sylvianMask;

  // 後頭葉と小脳の境目：深いテント切痕で後頭葉の下に独立した丸い小脳ポッドをくっきり切り分ける
  const tentY = 0.25 - 0.14 * (x - 0.35);
  const tentMask = smoothstep(0.16, 0.32, x) * (1 - smoothstep(0.84, 0.97, x)) * smoothstep(0.12, 0.44, Math.abs(dz));
  const tentGroove = TENTORIAL_DEPTH * Math.exp(-(((y - tentY) / 0.048) ** 2)) * tentMask;
  const cerePod = 0.048 * foliaMask * Math.exp(-(((dx - 0.4) / 0.19) ** 2) - (((dy - 0.56) / 0.2) ** 2));

  const rimAtten = 0.54 + 0.46 * Math.max(smoothstep(0.14, 0.44, Math.abs(dz)), 0.72 * smoothstep(-0.28, -0.78, dx));
  const gyri = ((height - 0.84) * GYRI_SCALE * (1 - foliaMask) + (height - 0.78) * FOLIA_SCALE * foliaMask) * rimAtten;

  const disp = gyri + cerePod - sylvianGroove - tentGroove;
  const radial = Math.hypot(x, y - BRAIN_OFFSET_Y, z) || 1;
  // 縦裂は Z を中心へ引き戻さず，XY 方向の内側へだけ深く凹ませて左右半球の明確な割れ目を保つ．外側溝は側面をえぐりすぎないよう Z 押しを控える
  const xyRadial = Math.hypot(x, y - BRAIN_OFFSET_Y) || 1;
  const zFactor = Math.max(0.45, 1 - 0.65 * (sylvianGroove / SYLVIAN_DEPTH));
  return [
    x + (x / radial) * disp - (x / xyRadial) * hemiCleft,
    y + ((y - BRAIN_OFFSET_Y) / radial) * disp - ((y - BRAIN_OFFSET_Y) / xyRadial) * hemiCleft,
    z + (z / radial) * disp * zFactor,
  ];
}

// 球面上の座標変換関数から，外向きの単位法線を数値微分で求める
function surfaceNormal(
  surface: (dx: number, dy: number, dz: number) => [number, number, number],
  dx: number,
  dy: number,
  dz: number,
): [number, number, number] {
  const refX = Math.abs(dx) < 0.8 ? 1 : 0;
  const refY = 1 - refX;
  const [t1x, t1y, t1z] = normalize3(-dz * refY, dz * refX, dx * refY - dy * refX);
  const t2x = dy * t1z - dz * t1y;
  const t2y = dz * t1x - dx * t1z;
  const t2z = dx * t1y - dy * t1x;

  const [px1, py1, pz1] = surface(...normalize3(dx + SURFACE_EPS * t1x, dy + SURFACE_EPS * t1y, dz + SURFACE_EPS * t1z));
  const [mx1, my1, mz1] = surface(...normalize3(dx - SURFACE_EPS * t1x, dy - SURFACE_EPS * t1y, dz - SURFACE_EPS * t1z));
  const [px2, py2, pz2] = surface(...normalize3(dx + SURFACE_EPS * t2x, dy + SURFACE_EPS * t2y, dz + SURFACE_EPS * t2z));
  const [mx2, my2, mz2] = surface(...normalize3(dx - SURFACE_EPS * t2x, dy - SURFACE_EPS * t2y, dz - SURFACE_EPS * t2z));

  const ux = px1 - mx1, uy = py1 - my1, uz = pz1 - mz1;
  const vx = px2 - mx2, vy = py2 - my2, vz = pz2 - mz2;
  let nx = uy * vz - uz * vy;
  let ny = uz * vx - ux * vz;
  let nz = ux * vy - uy * vx;
  if (nx * dx + ny * dy + nz * dz < 0) { nx = -nx; ny = -ny; nz = -nz; }
  return normalize3(nx, ny, nz);
}

// 脳の色の分け方（0: 白，1: 金，2: 紫，3: ティール）．特定の斜め視点に偏らず 3D の各葉・外周（下部〜頭頂〜側頭）に沿って自然な分布にする
function brainColorBucket(x: number, y: number, z: number, index: number): number {
  const jitter = hash01(index);
  const shell3D = Math.hypot(x / 0.96, (y - BRAIN_OFFSET_Y) / 0.74, z / 0.88);
  const absZ = Math.abs(z);
  const waveA = Math.sin(4.2 * x + 2.5 * y + 1.8 * z) * 0.6 + Math.cos(6.1 * x - 4.5 * y + 2.4 * z) * 0.4;
  const waveB = Math.cos(3.7 * x - 3.9 * y + 2.1 * z) * 0.6 + Math.sin(5.4 * y + 3.2 * x - 1.6 * z) * 0.4;

  // 下縁（側頭葉下部・小脳外周・前頭底縁）：前頭下面先端に白/紫のにじみを置き，側頭〜小脳下縁を濃い金で囲む
  if (y > 0.16 && (shell3D > 0.73 || absZ > 0.56)) {
    if (x < -0.58 && y < 0.36) return jitter < 0.54 ? 0 : jitter < 0.8 ? 2 : jitter < 0.92 ? 3 : 1;
    if (x > 0.36 && y < 0.48 && jitter < 0.28) return 2;
    if (z > 0.18 && x < -0.1 && waveA > 0.18 && jitter < 0.24) return 3;
    return jitter < 0.76 ? 1 : jitter < 0.9 ? 2 : jitter < 0.96 ? 0 : 3;
  }

  // 上部の冠（頭頂〜前頭上部）：最頂部（y <= -0.62）に金の縁を残しつつ，前頭外眉に紫・右冠に白ハイライトを置く
  if (y < -0.22 && shell3D > 0.76) {
    if (z < 0.08 && x < -0.44 && x > -0.78 && y > -0.62 && shell3D > 0.82 && jitter < 0.65) return waveA > -0.1 ? 2 : 1;
    if (z > 0.08 && x < 0.34 && jitter < 0.66) return jitter < 0.54 ? 0 : 1;
    if (y <= -0.62 && shell3D > 0.82) return jitter < 0.68 ? 1 : jitter < 0.88 ? 0 : 2;
    if (z < -0.08 && x < 0.16 && jitter < 0.54) return waveA > 0.14 ? 2 : 1;
    return jitter < 0.56 ? 1 : jitter < 0.8 ? 0 : jitter < 0.94 ? 2 : 3;
  }

  // 前・後・外側の縁取り（正面・斜めどちらから見ても外周に薄い光の殻として色彩が出るよう 3D 外殻の細い帯を見る）
  if (absZ > 0.64 || Math.hypot(x / 0.94, (y - BRAIN_OFFSET_Y) / 0.7) > 0.84) {
    if (x < -0.45 && y > -0.08 && y < 0.25) return jitter < 0.5 ? 0 : jitter < 0.76 ? 1 : 2;
    if (x > 0.52 && y < 0.26) return jitter < 0.56 ? 1 : jitter < 0.86 ? 0 : 2;
    if (x < -0.2 && waveA > 0.18 && jitter < 0.32) return 2;
    return jitter < 0.56 ? 1 : jitter < 0.82 ? 0 : jitter < 0.93 ? 2 : 3;
  }

  // 内部の皮質（前頭・側頭・頭頂の内側面）：中心右・前頭に白粒を多く残し，金・紫・ティールを有機的に散らす
  const whiteBias = 0.55 + 0.06 * waveA - 0.05 * Math.max(0, y - 0.18);
  if (jitter < whiteBias) return 0;
  if (jitter < whiteBias + 0.2) return 1;
  if (waveB < -0.1) return 3;
  return waveA > -0.04 ? 2 : 1;
}

// 球の上に，n 個の向きを等間隔に並べたうちの index 番目
function latticeDirection(index: number, total: number): [number, number, number] {
  const y = 1 - (index + 0.5) / total * 2;
  const ring = Math.sqrt(Math.max(0, 1 - y * y));
  const angle = index * GOLDEN_ANGLE;
  return [Math.cos(angle) * ring, y, Math.sin(angle) * ring];
}

function createBrain(count: number): AboutFigure {
  const points = new Float32Array(count * 3), normals = new Float32Array(count * 3), tones = new Float32Array(count);
  const stemCount = Math.floor(count * BRAIN_STEM_SHARE);
  const mainCount = count - stemCount;
  let cursor = 0;
  const put = (x: number, y: number, z: number, normal: readonly [number, number, number], bucket: number, sulcus = false) => {
    points.set([x, y, z], cursor * 3);
    normals.set(normal, cursor * 3);
    tones[cursor] = (sulcus ? TONE_SULCUS_BUCKETS : TONE_BUCKETS)[bucket];
    cursor += 1;
  };

  // 脳本体：らせん列の規則的な縞を抑える微小なゆらぎを入れてから，脳溝を避けつつ立体表面へ写す
  for (let index = 0; index < mainCount; index += 1) {
    const [baseDx, baseDy, baseDz] = latticeDirection(index, mainCount);
    const jx = (hash01(index * 3 + 1) - 0.5) * SPIRAL_JITTER;
    const jy = (hash01(index * 3 + 2) - 0.5) * SPIRAL_JITTER;
    const jz = (hash01(index * 3 + 3) - 0.5) * SPIRAL_JITTER;
    const [rawDx, rawDy, rawDz] = normalize3(baseDx + jx, baseDy + jy, baseDz + jz);
    const [dx, dy, dz] = warpDirectionForSulci(rawDx, rawDy, rawDz);
    const [x, y, z] = brainSurface(dx, dy, dz);
    const normal = surfaceNormal(brainSurface, dx, dy, dz);
    const { height, cleftDip } = corticalFoldHeight(dx, dy, dz);
    const inSulcus = (Math.abs(dz) > 0.16 && height < SULCUS_FLOOR_LIMIT) || cleftDip > 0.72;
    put(x, y, z, normal, brainColorBucket(x, y, z, index), inSulcus);
  }
  // 脳幹：橋（上端前側の自然なふくらみ）から延髄へ向かって緩やかに後方へ抜ける
  for (let step = 0; step < stemCount; step += 1) {
    const along = (step + 0.5) / stemCount, around = step * GOLDEN_ANGLE;
    const normalX = Math.cos(around), normalZ = Math.sin(around);
    const pons = 0.024 * gaussian(along, 0.24, 0.18);
    const centerX = 0.05 + 0.08 * along - pons * 0.6;
    const radius = STEM_TOP_RADIUS * (1 - STEM_TAPER * along) + pons;
    const bucket = step % 2 === 0 ? 2 : step % 3 === 0 ? 3 : 1;
    put(centerX + normalX * radius, STEM_START_Y + STEM_LENGTH * along, normalZ * radius * 0.9, normalize3(normalX * 0.55, 0.2, normalZ * 0.55 - 0.8), bucket);
  }
  return { points, normals, tones };
}

// ===== 学ぶ：実在の脳のモデルから粒を取る =====
// 元は OpenGameArt「Brain and Skull」（作者 Drummyfish．CC0）の「brain」の部品で，scripts/generate-brain-mesh.mjs が
// src/lib/brainMesh.ts（自動生成）へ書き出す．このファイルはそのデータを引数で受け取り，表面から粒を取る（import はしない）．
export interface BrainMeshData {
  readonly vertexCount: number;
  readonly triangleCount: number;
  readonly positionRange: number;
  readonly positions: string;
  readonly normals: string;
  readonly concavity: string;
  readonly indices: string;
}

interface DecodedBrainMesh {
  positions: Float32Array;
  normals: Float32Array;
  // 面の向きを，まわりの頂点となめらかにならした値．粒の向き（縁の判定と色）に使い，細かなしわで縁取りがまだらにならないようにする
  smoothNormals: Float32Array;
  concavity: Float32Array;
  indices: Uint32Array;
  // 頂点が脳幹か（1）．形を変える前の高さで決める
  stem?: Uint8Array;
  // 頂点が大きな溝（脳葉の境目）か（1）
  groove?: Uint8Array;
}

// 面の向きをならす回数（多いほど大きな形の向きだけが残る）
const MESH_NORMAL_SMOOTH_PASSES = 12;

// 頂点の面の向きを，三角形でつながる頂点の平均へ少しずつ寄せてならす
function smoothVertexNormals(normals: Float32Array, indices: Uint32Array, vertexCount: number): Float32Array {
  const neighbors: number[][] = Array.from({ length: vertexCount }, () => []);
  for (let index = 0; index < indices.length; index += 3) {
    const a = indices[index], b = indices[index + 1], c = indices[index + 2];
    neighbors[a].push(b, c); neighbors[b].push(a, c); neighbors[c].push(a, b);
  }
  let current = Float32Array.from(normals);
  for (let pass = 0; pass < MESH_NORMAL_SMOOTH_PASSES; pass += 1) {
    const next = new Float32Array(current.length);
    for (let vertex = 0; vertex < vertexCount; vertex += 1) {
      let x = current[vertex * 3], y = current[vertex * 3 + 1], z = current[vertex * 3 + 2];
      for (const other of neighbors[vertex]) {
        x += current[other * 3]; y += current[other * 3 + 1]; z += current[other * 3 + 2];
      }
      const [nx, ny, nz] = normalize3(x, y, z);
      next[vertex * 3] = nx; next[vertex * 3 + 1] = ny; next[vertex * 3 + 2] = nz;
    }
    current = next;
  }
  return current;
}

// 粗い多角形のモデルを丸く見せる，面のふくらませ方（Phong tessellation の強さ．0 で平らな面のまま）
const MESH_PHONG_ALPHA = 0.6;
// 粒の候補を，粒の数の何倍取るか（多いほど均等に並ぶ）
const MESH_CANDIDATE_RATIO = 8;
// 粒どうしの間隔：最初の半径（表面積 ÷ 粒の数の平方根に対する倍率）と，足りないときに縮める割合
const MESH_START_RADIUS = 1.1;
const MESH_RADIUS_SHRINK = 0.9;
const MESH_MAX_ROUNDS = 40;
// この深さより深い場所の粒を「溝」として，小さく淡く描く（0 が脳回の尾根，1 が脳溝の底）
const MESH_SULCUS_FROM = 0.66;
// 左右の大脳半球を少し離して，大脳縦裂（真ん中の割れ目）をはっきり見せる（片側へずらす量．箱の座標）．
// 上半分の大脳だけに効かせ，小脳と脳幹は動かさない
const MESH_HEMISPHERE_GAP = 0.008;
const MESH_GAP_FADE_FROM_Y = 0.02;
const MESH_GAP_FADE_TO_Y = 0.24;
const MESH_CEREBELLUM_FRONT = 0.1;
const MESH_TENT_BASE = 0.12;
const MESH_TENT_X0 = 0.25;
const MESH_TENT_SLOPE = 0.12;
// 真ん中の割れ目に面した粒（もとの左右の位置がこの幅より内側）は，向きを割れ目の側へ向けて「内側の壁」にする．
// 前や上から見たとき，左右の半球それぞれの縁取りとして光り，2 つに分かれて見える
const MESH_MEDIAL_BAND = 0.07;

// 割れ目の壁とみなす，内側の壁の向きへの寄せ具合（0〜1）
const MESH_MEDIAL_DIM_FROM = 0.6;
// 内側の殻へ並べる粒の割合と，縮める倍率（少ない粒では作らない）
const MESH_INNER_SHARE = 0.2;
const MESH_INNER_SCALE = 0.82;
const MESH_INNER_MIN_COUNT = 200;
// 候補 1 つの値の数（位置 3・面の向き 3・溝の深さ・脳幹か・大きな溝か）
const CANDIDATE_STRIDE = 9;

const MESH_SEED = 2027;
const INT16_SCALE = 32767;
const INT8_SCALE = 127;
const UINT8_SCALE = 255;

function decodeBase64(text: string): Uint8Array {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

// 生成データ（整数を base64 にしたもの）を，計算に使える数の並びへ戻す．形が合わなければ例外を投げる
export function decodeBrainMesh(mesh: BrainMeshData): DecodedBrainMesh {
  const { vertexCount, triangleCount, positionRange } = mesh;
  if (!(vertexCount > 0) || !(triangleCount > 0) || !(positionRange > 0)) throw new Error('脳のモデルの大きさが不正です');
  const positionBytes = decodeBase64(mesh.positions);
  const normalBytes = decodeBase64(mesh.normals);
  const concavityBytes = decodeBase64(mesh.concavity);
  const indexBytes = decodeBase64(mesh.indices);
  if (positionBytes.length !== vertexCount * 6 || normalBytes.length !== vertexCount * 3
    || concavityBytes.length !== vertexCount || indexBytes.length !== triangleCount * 6) {
    throw new Error('脳のモデルのデータの長さが合いません');
  }
  const positionView = new DataView(positionBytes.buffer, positionBytes.byteOffset, positionBytes.byteLength);
  const normalView = new DataView(normalBytes.buffer, normalBytes.byteOffset, normalBytes.byteLength);
  const indexView = new DataView(indexBytes.buffer, indexBytes.byteOffset, indexBytes.byteLength);
  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  const concavity = new Float32Array(vertexCount);
  for (let vertex = 0; vertex < vertexCount; vertex += 1) {
    const [nx, ny, nz] = normalize3(
      normalView.getInt8(vertex * 3) / INT8_SCALE,
      normalView.getInt8(vertex * 3 + 1) / INT8_SCALE,
      normalView.getInt8(vertex * 3 + 2) / INT8_SCALE,
    );
    normals.set([nx, ny, nz], vertex * 3);
    for (let axis = 0; axis < 3; axis += 1) {
      positions[vertex * 3 + axis] = (positionView.getInt16((vertex * 3 + axis) * 2, true) / INT16_SCALE) * positionRange;
    }
    concavity[vertex] = concavityBytes[vertex] / UINT8_SCALE;
  }
  const indices = new Uint32Array(triangleCount * 3);
  for (let index = 0; index < indices.length; index += 1) {
    const value = indexView.getUint16(index * 2, true);
    if (value >= vertexCount) throw new Error('脳のモデルの三角形が存在しない頂点を指しています');
    indices[index] = value;
  }
  return { positions, normals, smoothNormals: smoothVertexNormals(normals, indices, vertexCount), concavity, indices };
}

// ===== 細かなしわをならす（参考サイトの脳は，大きな脳葉と深い溝だけが見える，なめらかな面）=====
// 寄せる（λ）・戻す（μ）を交互にくり返す平滑化（Taubin）．縮ませずに細かな凹凸だけを消し，外側溝・左右の割れ目・小脳との境は残す
const MESH_SURFACE_SMOOTH_PASSES = 16;
const MESH_SMOOTH_LAMBDA = 0.5;
const MESH_SMOOTH_MU = -0.53;
// 大きな溝（脳葉の境目）の見つけ方：凹みの量をならす回数と，溝とする頂点の割合
const MESH_GROOVE_SMOOTH_PASSES = 3;
const MESH_GROOVE_SHARE = 0.28;

// 三角形の辺でつながる頂点（重なりなし）
function collectMeshNeighbors(indices: Uint32Array, vertexCount: number): number[][] {
  const sets = Array.from({ length: vertexCount }, () => new Set<number>());
  for (let index = 0; index < indices.length; index += 3) {
    const a = indices[index], b = indices[index + 1], c = indices[index + 2];
    sets[a].add(b); sets[a].add(c); sets[b].add(a); sets[b].add(c); sets[c].add(a); sets[c].add(b);
  }
  return sets.map((set) => [...set]);
}

// 頂点の面の向き（まわりの三角形の向きを面積で重みづけして平均）．元の向き（reference）と外向きをそろえる
function computeMeshNormals(positions: Float32Array, indices: Uint32Array, reference: Float32Array): Float32Array {
  const sums = new Float32Array(positions.length);
  for (let index = 0; index < indices.length; index += 3) {
    const a = indices[index] * 3, b = indices[index + 1] * 3, c = indices[index + 2] * 3;
    const ux = positions[b] - positions[a], uy = positions[b + 1] - positions[a + 1], uz = positions[b + 2] - positions[a + 2];
    const vx = positions[c] - positions[a], vy = positions[c + 1] - positions[a + 1], vz = positions[c + 2] - positions[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const vertex of [a, b, c]) { sums[vertex] += nx; sums[vertex + 1] += ny; sums[vertex + 2] += nz; }
  }
  let agreement = 0;
  for (let offset = 0; offset < sums.length; offset += 3) {
    agreement += sums[offset] * reference[offset] + sums[offset + 1] * reference[offset + 1] + sums[offset + 2] * reference[offset + 2];
  }
  const sign = agreement < 0 ? -1 : 1;
  const normals = new Float32Array(positions.length);
  for (let offset = 0; offset < sums.length; offset += 3) {
    const [nx, ny, nz] = normalize3(sums[offset] * sign, sums[offset + 1] * sign, sums[offset + 2] * sign);
    normals[offset] = nx; normals[offset + 1] = ny; normals[offset + 2] = nz;
  }
  return normals;
}

// 細かなしわをならした脳の面（位置と面の向きを作り直す．溝の深さ・三角形の並びは元のまま）
function smoothBrainSurface(mesh: DecodedBrainMesh): DecodedBrainMesh {
  const vertexCount = mesh.positions.length / 3;
  const neighbors = collectMeshNeighbors(mesh.indices, vertexCount);
  let positions = Float32Array.from(mesh.positions);
  for (let pass = 0; pass < MESH_SURFACE_SMOOTH_PASSES; pass += 1) {
    for (const factor of [MESH_SMOOTH_LAMBDA, MESH_SMOOTH_MU]) {
      const next = new Float32Array(positions.length);
      for (let vertex = 0; vertex < vertexCount; vertex += 1) {
        const around = neighbors[vertex];
        for (let axis = 0; axis < 3; axis += 1) {
          const here = positions[vertex * 3 + axis];
          if (around.length === 0) { next[vertex * 3 + axis] = here; continue; }
          let total = 0;
          for (const other of around) total += positions[other * 3 + axis];
          next[vertex * 3 + axis] = here + factor * (total / around.length - here);
        }
      }
      positions = next;
    }
  }
  // 外形を参考サイトの脳の輪郭へ寄せる（面の上で粒を選ぶ前に行うので，引き伸ばした所も均等に並ぶ）
  const stem = markBrainStem(positions, 3, vertexCount);
  // ふくらませる前に，ならしたあとも残る大きな溝（脳葉の境目）を見つけておく
  const groove = markBrainGrooves(positions, mesh, neighbors, stem);
  puffBrainHemispheres(positions, 3, vertexCount, stem);
  warpToReferenceOutline(positions, 3, vertexCount, stem);
  fitBrainWidth(positions, 3, vertexCount, stem);
  shortenBrainStem(positions, 3, vertexCount, stem);
  const normals = computeMeshNormals(positions, mesh.indices, mesh.normals);
  return { ...mesh, positions, normals, smoothNormals: smoothVertexNormals(normals, mesh.indices, vertexCount), stem, groove };
}

// 大きな溝の印：まわりの頂点の平均より内側へ凹んでいる量をならし，凹みの大きいほうから MESH_GROOVE_SHARE の割合を溝とする
function markBrainGrooves(positions: Float32Array, mesh: DecodedBrainMesh, neighbors: number[][], stem: Uint8Array): Uint8Array {
  const vertexCount = positions.length / 3;
  const normals = computeMeshNormals(positions, mesh.indices, mesh.normals);
  let values = new Float32Array(vertexCount);
  for (let vertex = 0; vertex < vertexCount; vertex += 1) {
    const around = neighbors[vertex];
    if (around.length === 0) continue;
    let mx = 0, my = 0, mz = 0, edge = 0;
    for (const other of around) {
      mx += positions[other * 3]; my += positions[other * 3 + 1]; mz += positions[other * 3 + 2];
      edge += Math.hypot(positions[other * 3] - positions[vertex * 3], positions[other * 3 + 1] - positions[vertex * 3 + 1], positions[other * 3 + 2] - positions[vertex * 3 + 2]);
    }
    const count = around.length;
    const dx = mx / count - positions[vertex * 3], dy = my / count - positions[vertex * 3 + 1], dz = mz / count - positions[vertex * 3 + 2];
    values[vertex] = (dx * normals[vertex * 3] + dy * normals[vertex * 3 + 1] + dz * normals[vertex * 3 + 2]) / (edge / count || 1);
  }
  for (let pass = 0; pass < MESH_GROOVE_SMOOTH_PASSES; pass += 1) {
    const next = new Float32Array(vertexCount);
    for (let vertex = 0; vertex < vertexCount; vertex += 1) {
      const around = neighbors[vertex];
      let total = values[vertex];
      for (const other of around) total += values[other];
      next[vertex] = total / (around.length + 1);
    }
    values = next;
  }
  const sorted = Array.from(values).filter((_, vertex) => !stem[vertex]).sort((a, b) => b - a);
  const threshold = sorted[Math.floor(sorted.length * MESH_GROOVE_SHARE)] ?? Infinity;
  const groove = new Uint8Array(vertexCount);
  for (let vertex = 0; vertex < vertexCount; vertex += 1) groove[vertex] = !stem[vertex] && values[vertex] > 0 && values[vertex] >= threshold ? 1 : 0;
  return groove;
}

// 同じデータを何度も戻さないよう，戻した結果を覚えておく（カードの図形と固定表示の図形で共有する）
const decodedMeshCache = new WeakMap<BrainMeshData, DecodedBrainMesh>();
function getDecodedMesh(mesh: BrainMeshData): DecodedBrainMesh {
  let decoded = decodedMeshCache.get(mesh);
  if (!decoded) {
    decoded = smoothBrainSurface(decodeBrainMesh(mesh));
    decodedMeshCache.set(mesh, decoded);
  }
  return decoded;
}

// 三角形の上の 1 点（重心座標 a, b, c）の位置・面の向き・溝の深さを，頂点の値から求める（位置は面をふくらませて丸くする）
function sampleTriangle(mesh: DecodedBrainMesh, triangle: number, a: number, b: number, c: number, out: Float32Array, offset: number) {
  const { positions, normals, smoothNormals, concavity, indices } = mesh;
  const i = indices[triangle * 3], j = indices[triangle * 3 + 1], k = indices[triangle * 3 + 2];
  const weights = [a, b, c], vertices = [i, j, k];
  let px = 0, py = 0, pz = 0;
  for (let corner = 0; corner < 3; corner += 1) {
    const vertex = vertices[corner];
    px += weights[corner] * positions[vertex * 3];
    py += weights[corner] * positions[vertex * 3 + 1];
    pz += weights[corner] * positions[vertex * 3 + 2];
  }
  // 各頂点の接平面へ写した位置の平均へ寄せる（Phong tessellation）
  let qx = 0, qy = 0, qz = 0, nx = 0, ny = 0, nz = 0, depth = 0;
  for (let corner = 0; corner < 3; corner += 1) {
    const vertex = vertices[corner], weight = weights[corner];
    const vx = positions[vertex * 3], vy = positions[vertex * 3 + 1], vz = positions[vertex * 3 + 2];
    const ax = normals[vertex * 3], ay = normals[vertex * 3 + 1], az = normals[vertex * 3 + 2];
    const distance = (px - vx) * ax + (py - vy) * ay + (pz - vz) * az;
    qx += weight * (px - distance * ax);
    qy += weight * (py - distance * ay);
    qz += weight * (pz - distance * az);
    nx += weight * smoothNormals[vertex * 3]; ny += weight * smoothNormals[vertex * 3 + 1]; nz += weight * smoothNormals[vertex * 3 + 2];
    depth += weight * concavity[vertex];
  }
  const [unitX, unitY, unitZ] = normalize3(nx, ny, nz);
  out[offset] = px + (qx - px) * MESH_PHONG_ALPHA;
  out[offset + 1] = py + (qy - py) * MESH_PHONG_ALPHA;
  out[offset + 2] = pz + (qz - pz) * MESH_PHONG_ALPHA;
  out[offset + 3] = unitX; out[offset + 4] = unitY; out[offset + 5] = unitZ;
  out[offset + 6] = depth;
  out[offset + 7] = mesh.stem ? (a * mesh.stem[i] + b * mesh.stem[j] + c * mesh.stem[k] >= 0.5 ? 1 : 0) : 0;
  out[offset + 8] = mesh.groove ? (a * mesh.groove[i] + b * mesh.groove[j] + c * mesh.groove[k] >= 0.5 ? 1 : 0) : 0;
}

// ===== 形を参考サイトの脳の輪郭へ寄せる =====
// 真横から見た輪郭を，参考サイトの画面（真横の脳．ユーザーが示したスクリーンショット）から測った外形へ放射状に引き伸ばして合わせる．
// 中のしわ・左右の割れ目などの並びはそのまま，外形だけが参考サイトのような丸くふっくらした脳になる．脳幹は付け根ごと動かす
// 輪郭を調べる角度の刻み数
const OUTLINE_BINS = 144;
// 引き伸ばしの倍率の上下限（極端な変形を防ぐ）
const OUTLINE_MIN_FACTOR = 0.6;
const OUTLINE_MAX_FACTOR = 1.8;
// これより下（y が大きい）は脳幹として，付け根の動きに合わせて平行に動かす
const OUTLINE_STEM_FROM_Y = 0.45;
// 参考サイトの真横の外形：外接箱の中心から見た角度（-π〜π を 72 等分した各区間の中央．y は下向き）ごとの半径を，前後の長さで割った値．
// 参考の画面の外形を測った値（脳幹は除く．高さは前後の長さの約 0.79 倍）
const BRAIN_SIDE_OUTLINE = [
  0.4586, 0.4553, 0.4553, 0.4438, 0.4372, 0.4315, 0.4249, 0.4176, 0.411, 0.4102, 0.4053, 0.3946,
  0.3888, 0.3864, 0.3806, 0.3757, 0.379, 0.3847, 0.3905, 0.3938, 0.4028, 0.4094, 0.4143, 0.4167,
  0.4192, 0.4258, 0.429, 0.4331, 0.4389, 0.4495, 0.4479, 0.4479, 0.4684, 0.4758, 0.484, 0.4897,
  0.4996, 0.5037, 0.4979, 0.4988, 0.4988, 0.5152, 0.516, 0.5226, 0.5094, 0.4717, 0.4422, 0.4258,
  0.3929, 0.3585, 0.3486, 0.3404, 0.3659, 0.3651, 0.3675, 0.3716, 0.3979, 0.3888, 0.3815, 0.3888,
  0.3782, 0.3716, 0.4102, 0.4381, 0.4553, 0.4947, 0.5103, 0.5152, 0.4988, 0.5111, 0.4971, 0.4807,
] as const;
// 外形の比べ方：角度ごとの半径を，この次数までの波（フーリエ級数）でならしてから比べる（細かな出入りで外形がぎざぎざにならない）
const OUTLINE_HARMONICS = 10;
// 半球ごとに，丸い外形（超楕円体）へ寄せてふっくらさせる割合と，その丸さ（指数．2 で楕円体，大きいほど箱に近い）
const MESH_PUFF = 0.5;
const MESH_PUFF_POWER = 2;
// 内側（割れ目の側）へ向かう向きを，丸めの計算でどれだけ数えるか（0 で内側は平らなまま）
const MESH_PUFF_MEDIAL = 0.25;
// 脳幹の付け根の近く（この幅だけ上まで）は，ふくらませる量を減らして脳幹とのつながりを保つ
const MESH_PUFF_STEM_FADE = 0.15;
// 前から見たときの，いちばん広い所の幅と，高さ（脳幹を除く）の比（参考サイトの前から見た脳の外形へ楕円を当てはめて測った値）
const BRAIN_FRONT_ASPECT = 1.17;

// 参考の外形の半径（前後の長さに対する割合）を，角度から補間して返す
function referenceSideRadius(angle: number): number {
  const bins = BRAIN_SIDE_OUTLINE.length;
  const position = ((angle + Math.PI) / (Math.PI * 2)) * bins - 0.5;
  const lower = Math.floor(position);
  const mix = position - lower;
  const at = (bin: number) => BRAIN_SIDE_OUTLINE[((bin % bins) + bins) % bins];
  return at(lower) * (1 - mix) + at(lower + 1) * mix;
}

// 角度ごとの半径（円周の並び）を，低い次数の波だけ残してならす．空いた区間（0）は，となりの値で埋めてから
function lowPassOutline(radii: Float64Array): Float64Array {
  const bins = radii.length;
  const filled = Float64Array.from(radii);
  for (let pass = 0; pass < bins && filled.some((value) => value <= 0); pass += 1) {
    for (let bin = 0; bin < bins; bin += 1) {
      if (filled[bin] > 0) continue;
      const before = filled[(bin + bins - 1) % bins], after = filled[(bin + 1) % bins];
      if (before > 0 || after > 0) filled[bin] = Math.max(before, after);
    }
  }
  const result = new Float64Array(bins);
  for (let harmonic = 0; harmonic <= OUTLINE_HARMONICS; harmonic += 1) {
    let cosine = 0, sine = 0;
    for (let bin = 0; bin < bins; bin += 1) {
      const angle = ((bin + 0.5) / bins) * Math.PI * 2;
      cosine += filled[bin] * Math.cos(harmonic * angle);
      sine += filled[bin] * Math.sin(harmonic * angle);
    }
    const weight = harmonic === 0 ? 1 / bins : 2 / bins;
    for (let bin = 0; bin < bins; bin += 1) {
      const angle = ((bin + 0.5) / bins) * Math.PI * 2;
      result[bin] += weight * (cosine * Math.cos(harmonic * angle) + sine * Math.sin(harmonic * angle));
    }
  }
  return result;
}

const binPosition = (angle: number) => ((angle + Math.PI) / (Math.PI * 2)) * OUTLINE_BINS - 0.5;

// 円周の並び（区間ごとの値）を，角度から線形に補間して読む
function readOutline(values: Float64Array, angle: number): number {
  const position = binPosition(angle);
  const lower = Math.floor(position);
  const mix = position - lower;
  const at = (bin: number) => values[((bin % OUTLINE_BINS) + OUTLINE_BINS) % OUTLINE_BINS];
  return at(lower) * (1 - mix) + at(lower + 1) * mix;
}

// 脳幹（脳の下へ伸びる柱）の頂点の印．形を変える前の高さで決める
function markBrainStem(points: Float32Array, stride: number, count: number): Uint8Array {
  const stem = new Uint8Array(count);
  for (let index = 0; index < count; index += 1) stem[index] = points[index * stride + 1] > OUTLINE_STEM_FROM_Y ? 1 : 0;
  return stem;
}

// 左右の大脳半球をそれぞれ丸い外形（超楕円体）へ寄せて，ふっくらさせる（しわの名残りや，前頭葉の先のとがりが丸くなる）
function puffBrainHemispheres(points: Float32Array, stride: number, count: number, stem: Uint8Array): void {
  for (const side of [-1, 1]) {
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (let index = 0; index < count; index += 1) {
      if (stem[index] || Math.sign(points[index * stride + 2] || 1) !== side) continue;
      for (let axis = 0; axis < 3; axis += 1) {
        min[axis] = Math.min(min[axis], points[index * stride + axis]);
        max[axis] = Math.max(max[axis], points[index * stride + axis]);
      }
    }
    if (!(max[0] > min[0]) || !(max[1] > min[1]) || !(max[2] > min[2])) continue;
    const center = min.map((value, axis) => (value + max[axis]) / 2);
    const radius = min.map((value, axis) => (max[axis] - value) / 2);
    for (let index = 0; index < count; index += 1) {
      const offset = index * stride;
      if (stem[index] || Math.sign(points[offset + 2] || 1) !== side) continue;
      const q = [0, 1, 2].map((axis) => (points[offset + axis] - center[axis]) / radius[axis]);
      // 真ん中の割れ目に面した側（内側）は丸めない（左右の半球が割れ目で平らに向き合ったまま，すき間が開かない）
      const lateral = q[2] * side;
      const reach = [q[0], q[1], lateral > 0 ? lateral : lateral * MESH_PUFF_MEDIAL];
      const norm = Math.pow(reach.reduce((total, value) => total + Math.pow(Math.abs(value), MESH_PUFF_POWER), 0), 1 / MESH_PUFF_POWER);
      if (!(norm > 1e-6)) continue;
      const amount = MESH_PUFF * (1 - smoothstep(OUTLINE_STEM_FROM_Y - MESH_PUFF_STEM_FADE, OUTLINE_STEM_FROM_Y, points[offset + 1]));
      const scale = 1 + (1 / norm - 1) * amount;
      for (let axis = 0; axis < 3; axis += 1) points[offset + axis] = center[axis] + q[axis] * scale * radius[axis];
    }
  }
}

// 点（x, y, z, … を stride ごとに並べたもの．脳のモデルの頂点）の真横の外形を，参考サイトの輪郭へ合わせる．
// 面の向きは，動かしたあとの面から作り直す（smoothBrainSurface）
export function warpToReferenceOutline(points: Float32Array, stride: number, count: number, stem = markBrainStem(points, stride, count)): void {
  // 大脳と小脳（脳幹を除く）の外接箱と中心
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (let index = 0; index < count; index += 1) {
    if (stem[index]) continue;
    const x = points[index * stride], y = points[index * stride + 1];
    minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }
  if (!(maxX > minX) || !(maxY > minY)) return;
  const centerX = (minX + maxX) / 2, centerY = (minY + maxY) / 2;
  // 参考サイトの外形を，前後の長さを合わせて同じ中心へ置く（高さは参考の比率になる）
  const length = maxX - minX;
  const target = new Float64Array(OUTLINE_BINS), model = new Float64Array(OUTLINE_BINS);
  for (let bin = 0; bin < OUTLINE_BINS; bin += 1) {
    target[bin] = referenceSideRadius(-Math.PI + ((bin + 0.5) / OUTLINE_BINS) * Math.PI * 2) * length;
  }
  // モデルの輪郭（角度ごとの最大半径）
  for (let index = 0; index < count; index += 1) {
    if (stem[index]) continue;
    const x = points[index * stride] - centerX, y = points[index * stride + 1] - centerY;
    const bin = Math.min(OUTLINE_BINS - 1, Math.max(0, Math.round(binPosition(Math.atan2(y, x)))));
    model[bin] = Math.max(model[bin], Math.hypot(x, y));
  }
  const targetSmooth = lowPassOutline(target), modelSmooth = lowPassOutline(model);
  const factors = new Float64Array(OUTLINE_BINS);
  for (let bin = 0; bin < OUTLINE_BINS; bin += 1) {
    const ratio = modelSmooth[bin] > 0 ? targetSmooth[bin] / modelSmooth[bin] : 1;
    factors[bin] = Math.min(OUTLINE_MAX_FACTOR, Math.max(OUTLINE_MIN_FACTOR, ratio));
  }
  const factorAt = (x: number, y: number) => readOutline(factors, Math.atan2(y - centerY, x - centerX));
  // 脳幹の付け根（脳幹の中心の x，y は付け根の高さ）が動く量
  let stemX = 0, stemCount = 0;
  for (let index = 0; index < count; index += 1) {
    if (stem[index]) { stemX += points[index * stride]; stemCount += 1; }
  }
  stemX = stemCount > 0 ? stemX / stemCount : centerX;
  const rootFactor = factorAt(stemX, OUTLINE_STEM_FROM_Y);
  const rootShiftX = (stemX - centerX) * (rootFactor - 1), rootShiftY = (OUTLINE_STEM_FROM_Y - centerY) * (rootFactor - 1);

  for (let index = 0; index < count; index += 1) {
    const offset = index * stride;
    const x = points[offset], y = points[offset + 1];
    if (stem[index]) {
      points[offset] = x + rootShiftX;
      points[offset + 1] = y + rootShiftY;
      continue;
    }
    const factor = factorAt(x, y);
    points[offset] = centerX + (x - centerX) * factor;
    points[offset + 1] = centerY + (y - centerY) * factor;
  }
}

// 前から見た外形：上端（0）から下端（1）までの高さの割合ごとの，半分の幅（いちばん広い所を 1 とする）．
// 参考サイトの前から見た脳の外側の縁へ，上下で半径の違う楕円を当てはめた値（画面の上下は少し切れていたので，楕円で補った．
// 誤差は 15px）．上から 69% の所がいちばん広い
const FRONT_WIDEST_AT = 0.69;
const FRONT_BOTTOM_WIDTH = 0.25;
const FRONT_TOP_WIDTH = 0.1;
// 脳幹の長さの倍率（参考サイトの脳幹は短く淡い）
const STEM_LENGTH_SCALE = 0.62;

// 脳幹を，付け根（脳幹のいちばん上）へ向けて縮める
function shortenBrainStem(points: Float32Array, stride: number, count: number, stem: Uint8Array): void {
  let rootY = Infinity;
  for (let index = 0; index < count; index += 1) if (stem[index]) rootY = Math.min(rootY, points[index * stride + 1]);
  if (!Number.isFinite(rootY)) return;
  for (let index = 0; index < count; index += 1) {
    if (stem[index]) points[index * stride + 1] = rootY + (points[index * stride + 1] - rootY) * STEM_LENGTH_SCALE;
  }
}
// 高さを刻む数（行ごとに幅を合わせる）
const FRONT_ROWS = 48;
// 内側の面とみなす，左右の位置の小さいほうからの割合
const FRONT_MEDIAL_QUANTILE = 0.03;
// 行ごとの倍率の上下限
const FRONT_MIN_FACTOR = 0.5;
const FRONT_MAX_FACTOR = 2.4;

function readFrontProfile(t: number): number {
  const clamped = clamp01(t);
  // 上の楕円は上端で FRONT_TOP_WIDTH，下の楕円は下端で FRONT_BOTTOM_WIDTH の幅になる半径
  const above = clamped < FRONT_WIDEST_AT;
  const edge = above ? FRONT_TOP_WIDTH : FRONT_BOTTOM_WIDTH;
  const reach = (above ? FRONT_WIDEST_AT : 1 - FRONT_WIDEST_AT) / Math.sqrt(1 - edge * edge);
  const distance = Math.abs(clamped - FRONT_WIDEST_AT) / reach;
  return Math.sqrt(Math.max(0, 1 - distance * distance));
}

// 前から見た外形を参考サイトの形へ合わせる：高さの行ごとに，左右だけを伸び縮みさせて半分の幅をそろえる
// （真横から見た外形は変わらない）．いちばん広い所の幅は，高さ（脳幹を除く）の BRAIN_FRONT_ASPECT 倍
function fitBrainWidth(points: Float32Array, stride: number, count: number, stem: Uint8Array): void {
  let minY = Infinity, maxY = -Infinity;
  for (let index = 0; index < count; index += 1) {
    if (stem[index]) continue;
    minY = Math.min(minY, points[index * stride + 1]);
    maxY = Math.max(maxY, points[index * stride + 1]);
  }
  if (!(maxY > minY)) return;
  const height = maxY - minY;
  const rowOf = (y: number) => Math.min(FRONT_ROWS - 1, Math.max(0, Math.floor(((y - minY) / height) * FRONT_ROWS)));
  const model = new Float64Array(FRONT_ROWS);
  for (let index = 0; index < count; index += 1) {
    if (stem[index]) continue;
    const row = rowOf(points[index * stride + 1]);
    model[row] = Math.max(model[row], Math.abs(points[index * stride + 2]));
  }
  // 行ごとの幅を，となりの行とならす（空いた行はとなりで埋める）
  const smoothed = new Float64Array(FRONT_ROWS);
  for (let row = 0; row < FRONT_ROWS; row += 1) {
    let total = 0, weight = 0;
    for (let offset = -2; offset <= 2; offset += 1) {
      const value = model[row + offset];
      if (value > 0) { total += value; weight += 1; }
    }
    smoothed[row] = weight > 0 ? total / weight : 0;
  }
  // 割れ目に面した内側の面（左右の位置がいちばん小さい所）は動かさず，そこから外側だけを伸ばす（割れ目が広がらない）
  const medial: number[] = [];
  for (let index = 0; index < count; index += 1) if (!stem[index]) medial.push(Math.abs(points[index * stride + 2]));
  medial.sort((a, b) => a - b);
  const medialZ = medial[Math.floor(medial.length * FRONT_MEDIAL_QUANTILE)] ?? 0;
  const halfWidth = (BRAIN_FRONT_ASPECT * height) / 2;
  const factors = new Float64Array(FRONT_ROWS);
  for (let row = 0; row < FRONT_ROWS; row += 1) {
    const target = halfWidth * readFrontProfile((row + 0.5) / FRONT_ROWS);
    const reach = smoothed[row] - medialZ;
    factors[row] = reach > 0 ? Math.min(FRONT_MAX_FACTOR, Math.max(FRONT_MIN_FACTOR, (target - medialZ) / reach)) : 1;
  }
  for (let index = 0; index < count; index += 1) {
    const offset = index * stride;
    if (stem[index]) continue;
    // 行の間は線形に補間して，段がつかないようにする
    const position = ((points[offset + 1] - minY) / height) * FRONT_ROWS - 0.5;
    const lower = Math.min(FRONT_ROWS - 1, Math.max(0, Math.floor(position)));
    const upper = Math.min(FRONT_ROWS - 1, lower + 1);
    const mix = clamp01(position - lower);
    const factor = factors[lower] * (1 - mix) + factors[upper] * mix;
    const z = points[offset + 2], distance = Math.abs(z);
    if (distance > medialZ) points[offset + 2] = Math.sign(z) * (medialZ + (distance - medialZ) * factor);
  }
}

// 脳の粒：外側の面に粒を並べ，その一部（MESH_INNER_SHARE）は，同じ形を少し縮めた内側の殻に並べる．
// 内側の殻は縁だけを描くので，外形の内側に沿って金の弧が走る（参考サイトの，縁の内側にもう 1 本見える金の筋）
function createBrainFromMesh(mesh: DecodedBrainMesh, count: number, seed = MESH_SEED): AboutFigure {
  const innerCount = count >= MESH_INNER_MIN_COUNT ? Math.round(count * MESH_INNER_SHARE) : 0;
  const outer = sampleBrainSurface(mesh, count - innerCount, seed);
  if (innerCount === 0) return outer;
  const inner = sampleBrainSurface(mesh, innerCount, seed + 1);
  // 縮める中心：外側の面（脳幹を除く）の外接箱の中心
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let index = 0; index < outer.tones.length; index += 1) {
    if (outer.regions?.[index] === BRAIN_REGION_STEM) continue;
    for (let axis = 0; axis < 3; axis += 1) {
      min[axis] = Math.min(min[axis], outer.points[index * 3 + axis]);
      max[axis] = Math.max(max[axis], outer.points[index * 3 + axis]);
    }
  }
  const center = min.map((value, axis) => (value + max[axis]) / 2);
  const innerRegions = inner.regions ?? new Uint8Array(innerCount);
  for (let index = 0; index < innerCount; index += 1) {
    if (innerRegions[index] === BRAIN_REGION_STEM) continue;
    innerRegions[index] = BRAIN_REGION_INNER;
    for (let axis = 0; axis < 3; axis += 1) {
      inner.points[index * 3 + axis] = center[axis] + (inner.points[index * 3 + axis] - center[axis]) * MESH_INNER_SCALE;
    }
  }
  const join = <T extends Float32Array | Uint8Array>(a: T, b: T, make: (length: number) => T): T => {
    const joined = make(a.length + b.length);
    joined.set(a); joined.set(b, a.length);
    return joined;
  };
  return {
    points: join(outer.points, inner.points, (length) => new Float32Array(length)),
    normals: join(outer.normals, inner.normals, (length) => new Float32Array(length)),
    tones: join(outer.tones, inner.tones, (length) => new Float32Array(length)),
    regions: join(outer.regions ?? new Uint8Array(outer.tones.length), innerRegions, (length) => new Uint8Array(length)),
  };
}

// 表面に面積どおりに候補を散らし，近すぎる候補を捨てながら間隔をそろえて count 個を選ぶ（青色雑音の並び）
function sampleBrainSurface(mesh: DecodedBrainMesh, count: number, seed: number): AboutFigure {
  const random = createRandom(seed);
  const { positions, indices } = mesh;
  const triangleCount = indices.length / 3;
  const cumulative = new Float64Array(triangleCount);
  let totalArea = 0;
  for (let triangle = 0; triangle < triangleCount; triangle += 1) {
    const a = indices[triangle * 3] * 3, b = indices[triangle * 3 + 1] * 3, c = indices[triangle * 3 + 2] * 3;
    const ux = positions[b] - positions[a], uy = positions[b + 1] - positions[a + 1], uz = positions[b + 2] - positions[a + 2];
    const vx = positions[c] - positions[a], vy = positions[c + 1] - positions[a + 1], vz = positions[c + 2] - positions[a + 2];
    totalArea += 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
    cumulative[triangle] = totalArea;
  }

  const candidateCount = Math.max(count * MESH_CANDIDATE_RATIO, 64);
  const candidates = new Float32Array(candidateCount * CANDIDATE_STRIDE);
  for (let candidate = 0; candidate < candidateCount; candidate += 1) {
    const target = random() * totalArea;
    let low = 0, high = triangleCount - 1;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (cumulative[middle] < target) low = middle + 1; else high = middle;
    }
    const root = Math.sqrt(random()), spread = random();
    const offset = candidate * CANDIDATE_STRIDE;
    sampleTriangle(mesh, low, 1 - root, root * (1 - spread), root * spread, candidates, offset);
    // 大脳の左右の半球を離す（小脳テントより下の小脳と，脳幹はそのまま）
    const x = candidates[offset], y = candidates[offset + 1], z = candidates[offset + 2];
    const inCerebellum = x > MESH_CEREBELLUM_FRONT && y > MESH_TENT_BASE - MESH_TENT_SLOPE * (x - MESH_TENT_X0);
    if (!inCerebellum) {
      const split = 1 - smoothstep(MESH_GAP_FADE_FROM_Y, MESH_GAP_FADE_TO_Y, y);
      const side = z >= 0 ? 1 : -1;
      candidates[offset + 2] = z + side * MESH_HEMISPHERE_GAP * split;
      const medial = split * (1 - smoothstep(0, MESH_MEDIAL_BAND, Math.abs(z)));
      // 割れ目の壁の粒は，淡く描く印を付ける（前から見たとき，割れ目が明るい線ではなく暗い谷に見える）
      if (medial > MESH_MEDIAL_DIM_FROM && candidates[offset + 7] < 0.5) candidates[offset + 8] = 2;
      if (medial > 0.001) {
        const [nx, ny, nz] = normalize3(
          candidates[offset + 3] * (1 - medial),
          candidates[offset + 4] * (1 - medial),
          candidates[offset + 5] * (1 - medial) - side * medial,
        );
        candidates[offset + 3] = nx; candidates[offset + 4] = ny; candidates[offset + 5] = nz;
      }
    }
  }


  const chosen: number[] = [];
  const taken = new Uint8Array(candidateCount);
  let radius = Math.sqrt(totalArea / count) * MESH_START_RADIUS;
  for (let round = 0; round < MESH_MAX_ROUNDS && chosen.length < count; round += 1, radius *= MESH_RADIUS_SHRINK) {
    // 選んだ粒を，半径と同じ大きさの升目へ入れ直す
    const grid = new Map<number, number[]>();
    const cellOf = (value: number) => Math.floor(value / radius) + 512;
    const keyOf = (x: number, y: number, z: number) => (x * 1024 + y) * 1024 + z;
    const add = (candidate: number) => {
      const key = keyOf(cellOf(candidates[candidate * CANDIDATE_STRIDE]), cellOf(candidates[candidate * CANDIDATE_STRIDE + 1]), cellOf(candidates[candidate * CANDIDATE_STRIDE + 2]));
      const cell = grid.get(key);
      if (cell) cell.push(candidate); else grid.set(key, [candidate]);
    };
    chosen.forEach(add);
    const radiusSquared = radius * radius;
    for (let candidate = 0; candidate < candidateCount && chosen.length < count; candidate += 1) {
      if (taken[candidate]) continue;
      const x = candidates[candidate * CANDIDATE_STRIDE], y = candidates[candidate * CANDIDATE_STRIDE + 1], z = candidates[candidate * CANDIDATE_STRIDE + 2];
      const cx = cellOf(x), cy = cellOf(y), cz = cellOf(z);
      let free = true;
      for (let dx = -1; dx <= 1 && free; dx += 1) {
        for (let dy = -1; dy <= 1 && free; dy += 1) {
          for (let dz = -1; dz <= 1 && free; dz += 1) {
            const cell = grid.get(keyOf(cx + dx, cy + dy, cz + dz));
            if (!cell) continue;
            for (const other of cell) {
              const ox = candidates[other * CANDIDATE_STRIDE] - x, oy = candidates[other * CANDIDATE_STRIDE + 1] - y, oz = candidates[other * CANDIDATE_STRIDE + 2] - z;
              if (ox * ox + oy * oy + oz * oz < radiusSquared) { free = false; break; }
            }
          }
        }
      }
      if (!free) continue;
      taken[candidate] = 1;
      chosen.push(candidate);
      add(candidate);
    }
  }
  // それでも足りないとき（候補が少なすぎるなど）は，残りの候補を順に足して必ず count 個にする
  for (let candidate = 0; candidate < candidateCount && chosen.length < count; candidate += 1) {
    if (!taken[candidate]) { taken[candidate] = 1; chosen.push(candidate); }
  }

  const points = new Float32Array(count * 3), normals = new Float32Array(count * 3), tones = new Float32Array(count);
  const regions = new Uint8Array(count);
  for (let index = 0; index < count; index += 1) {
    const candidate = chosen[index % chosen.length] * CANDIDATE_STRIDE;
    const mark = candidates[candidate + 8];
    regions[index] = candidates[candidate + 7] > 0.5 ? BRAIN_REGION_STEM
      : mark > 1.5 ? BRAIN_REGION_MEDIAL : mark > 0.5 ? BRAIN_REGION_GROOVE : BRAIN_REGION_SURFACE;
    const x = candidates[candidate], y = candidates[candidate + 1], z = candidates[candidate + 2];
    points.set([x, y, z], index * 3);
    normals.set([candidates[candidate + 3], candidates[candidate + 4], candidates[candidate + 5]], index * 3);
    const inSulcus = candidates[candidate + 6] > MESH_SULCUS_FROM;
    tones[index] = (inSulcus ? TONE_SULCUS_BUCKETS : TONE_BUCKETS)[getScatterColorBucket(hash01(index * 7 + 3))];
  }
  return { points, normals, tones, regions };
}

// ===== 色の分け方（参考サイト dala.craftedbygc.com の見え方に合わせる）=====
// 視線に対して横を向いた面（輪郭や溝の壁）は章の色（1 章目は金）で縁取り，こちらを向いた面は白を基調に色の粒を散らす．
// 色の区分は 0 が白（ライトは墨色），1 が章の色，2・3 がほかの宝石色（About.tsx の CHAPTER_PALETTE_SLOTS で実際の色へ）
// 縁とみなす向き（視線方向の成分．0 が真横，1 が正面）と，その境目の揺らぎ（粒ごとにずらして境目を自然にする）
export const SURFACE_RIM_UNTIL = 0.4;
export const SURFACE_BLEND_UNTIL = 0.6;
export const SURFACE_EDGE_JITTER = 0.2;

// 1 粒の色の区分を，面の向き（facing）と粒ごとの値（pick・jitter．どちらも 0〜1）から決める
export function getSurfaceColorBucket(facing: number, pick: number, jitter: number): 0 | 1 | 2 | 3 {
  const edge = clamp01(facing) + (jitter - 0.5) * SURFACE_EDGE_JITTER;
  if (edge < SURFACE_RIM_UNTIL) return pick < 0.76 ? 1 : pick < 0.87 ? 2 : pick < 0.95 ? 0 : 3;
  if (edge < SURFACE_BLEND_UNTIL) return pick < 0.44 ? 1 : pick < 0.74 ? 0 : pick < 0.88 ? 2 : 3;
  return pick < 0.62 ? 0 : pick < 0.74 ? 3 : pick < 0.86 ? 2 : 1;
}

// 立体から崩れて空間へ散った粒の色の区分（面の向きに関係なく，章の色を多めに混ぜる）
export function getScatterColorBucket(pick: number): 0 | 1 | 2 | 3 {
  return pick < 0.42 ? 1 : pick < 0.66 ? 0 : pick < 0.84 ? 2 : 3;
}

// ===== 脳の粒の見え方（参考サイトの画面 3 枚の色を数えた割合に合わせる）=====
// どの角度から見ても同じ決まりで描けるよう，色は「いまの視線に対する面の向き」から毎回決める（粒ごとの値は固定なので，ちらつかない）．
// 色見本：0 白，1 金，2 紫，3 ティール，4 橙，5 マゼンタ，6 珊瑚，7 青（参考サイトの画面の色の中央値を明るくしたもの）
export const BRAIN_SWATCHES = ['#f3eaf6', '#ffcf3d', '#a24dff', '#3fc9bb', '#ffa552', '#e07ad6', '#f08c9c', '#6a8cff'] as const;
// 面の向き（視線方向の成分．0 が真横，1 が正面）の区切り：縁・中間・内側・中心．境目は粒ごとに揺らす
export const BRAIN_RIM_UNTIL = 0.5;
export const BRAIN_MID_UNTIL = 0.85;
export const BRAIN_CENTER_FROM = 0.92;
export const BRAIN_BAND_JITTER = 0.16;
// 向こう側を向いた面も，この向きまでは縁として描く（輪郭の外側の縁取り）
export const BRAIN_BACK_LIMIT = 0.25;
// 区切りごとの色見本の割合（合計 1．縁は金，内側は白が多い）
const BRAIN_SWATCH_WEIGHTS: readonly (readonly number[])[] = [
  [0.15, 0.52, 0.13, 0.07, 0.03, 0.05, 0.02, 0.03],
  [0.38, 0.32, 0.08, 0.07, 0.055, 0.045, 0.03, 0.02],
  [0.54, 0.08, 0.09, 0.15, 0.04, 0.04, 0.03, 0.03],
  [0.4, 0.08, 0.15, 0.15, 0.05, 0.05, 0.04, 0.08],
];
// 中心（正面を向いた面）の粒は，この割合だけを描く（参考サイトの，正面が暗く抜けて縁が密に見える見え方）
export const BRAIN_CENTER_KEEP = 0.7;
// 粒（正四面体）の大きさ：中心から頂点まで（図形の半分の大きさに対する割合．参考サイトの粒＝前後の長さの約 1%）
export const BRAIN_TETRA_SIZE = 0.01;
// 粒の大きさのばらつき（倍率の幅）
const BRAIN_SIZE_SPREAD = 0.3;
// 粒（正四面体）の向き：頂点の 1 つを手前へ向けた姿勢（三角形の中に Y 字が見える）からの，粒ごとのずれ（ラジアン）
const BRAIN_SPIN_SPREAD = 0.7;
const BRAIN_PITCH_SPREAD = 0.5;

export interface BrainTraits {
  // 色見本を選ぶ値・区切りの揺らぎ・中心で描くかの値・大きさ（どれも 0〜1）
  picks: Float32Array;
  jitters: Float32Array;
  keeps: Float32Array;
  sizes: Float32Array;
  // 粒の向き（projectParticleShape の spin・pitch）
  spins: Float32Array;
  pitches: Float32Array;
}

// 脳の粒ごとの固定の値（同じ数と種なら同じ値）
export function createBrainTraits(count: number, seed = 811): BrainTraits {
  const total = Math.max(0, Math.floor(count));
  const random = createRandom(seed);
  const traits: BrainTraits = {
    picks: new Float32Array(total), jitters: new Float32Array(total), keeps: new Float32Array(total),
    sizes: new Float32Array(total), spins: new Float32Array(total), pitches: new Float32Array(total),
  };
  const tetra = PARTICLE_SHAPES.tetra;
  for (let index = 0; index < total; index += 1) {
    traits.picks[index] = random();
    traits.jitters[index] = random();
    traits.keeps[index] = random();
    traits.sizes[index] = random();
    traits.spins[index] = tetra.baseSpin + (random() - 0.5) * BRAIN_SPIN_SPREAD;
    traits.pitches[index] = tetra.basePitch + (random() - 0.5) * BRAIN_PITCH_SPREAD;
  }
  return traits;
}

// 面の向きから区切り（0 縁，1 中間，2 内側，3 中心）を決める．向こう側を向きすぎた粒は -1（描かない）．
// 大きな溝の粒（inGroove）は，正面を向いていても中間の区切りにする（参考サイトの，脳葉の境目に沿って内側にも走る金の弧）
export function getBrainBand(facing: number, jitter: number, inGroove = false): -1 | 0 | 1 | 2 | 3 {
  if (!(facing >= -BRAIN_BACK_LIMIT)) return -1;
  const edge = facing + (jitter - 0.5) * BRAIN_BAND_JITTER;
  if (edge < BRAIN_RIM_UNTIL) return 0;
  if (edge < BRAIN_MID_UNTIL || inGroove) return 1;
  return edge < BRAIN_CENTER_FROM ? 2 : 3;
}

// 左下の手前から当たる光（参考サイトの，脳の左下が白く明るく光る見え方．3 枚とも画面の左下が光っている）．
// 視線の座標での面の向き（x 右・y 下・z 手前）から 0〜1 を返す
const BRAIN_LIGHT_DIRECTION = normalize3(-0.62, 0.6, 0.5);
export const BRAIN_LIGHT_FROM = 0.74;
// 光が当たった粒の色（白を 7 割，残りは金）と，大きくする量
const BRAIN_LIGHT_WHITE_SHARE = 0.7;
export const BRAIN_LIGHT_GROW = 0.4;
export function getBrainHighlight(nx: number, ny: number, nz: number): number {
  const amount = nx * BRAIN_LIGHT_DIRECTION[0] + ny * BRAIN_LIGHT_DIRECTION[1] + nz * BRAIN_LIGHT_DIRECTION[2];
  return Number.isFinite(amount) ? clamp01((amount - BRAIN_LIGHT_FROM) / (1 - BRAIN_LIGHT_FROM)) : 0;
}

// 光が当たった粒の色見本（白か金）
export function getBrainHighlightSwatch(pick: number): number {
  return pick < BRAIN_LIGHT_WHITE_SHARE ? 0 : 1;
}

// 区切りと粒ごとの値から，色見本の番号を選ぶ
export function getBrainSwatch(band: number, pick: number): number {
  const weights = BRAIN_SWATCH_WEIGHTS[Math.min(3, Math.max(0, Math.floor(band)))];
  let total = 0;
  for (let swatch = 0; swatch < weights.length; swatch += 1) {
    total += weights[swatch];
    if (pick < total) return swatch;
  }
  return 0;
}

// 中心の区切りの粒を間引くか（間引いた粒も，崩れて空間へ散るときには現れる）．内側の殻（inner）は縁と中間だけを描く
export function isBrainParticleShown(band: number, keep: number, inner = false): boolean {
  if (inner) return band >= 0 && band <= 1;
  return band >= 0 && (band < 3 || keep < BRAIN_CENTER_KEEP);
}

// 区切りごとの粒の大きさ（縁ほど少し大きく，縁取りを太く明るく見せる）
const BRAIN_BAND_SCALES = [1.08, 1.04, 1, 0.96] as const;

// 粒の大きさの倍率（区切りの大きさ × 粒ごとの値で 1 ± 幅の半分）
export function getBrainParticleScale(size: number, band = 2): number {
  return BRAIN_BAND_SCALES[Math.min(3, Math.max(0, Math.floor(band)))] * (1 + (clamp01(size) - 0.5) * BRAIN_SIZE_SPREAD);
}

// 正面を向いた面の粒は，この割合だけを描く（参考サイトのように，縁は密に，正面は間をあけて暗く見せる）．
// 描かない粒も消えるわけではなく，崩れて空間へ散るときには現れる
export const SURFACE_INTERIOR_KEEP = 0.72;

export interface SurfaceLook {
  // 色の区分（0..3）
  buckets: Uint8Array;
  // 1 なら，立体の上では描かない（正面の間引き）
  hidden: Uint8Array;
  // 手前の脳回に隠れる粒（正面の間引きとは別に扱う）
  occluded: Uint8Array;
}

const DEPTH_GRID_SIZE = 104;
const DEPTH_GRID_SPAN = 2.6;
const VIEW_STEP = 0.022;

// Each camera has its own reusable depth grid. Model colors stay put while
// foreground lobes hide the particles behind them as the camera orbits.
export function createBrainVisibility(figure: AboutFigure) {
  const count = figure.tones.length;
  // 外側の面と内側の殻は，それぞれの中でだけ手前・奥を比べる（内側の殻の縁は，外側の面に隠さず透かして見せる）
  const layerOf = (index: number) => (figure.regions?.[index] === BRAIN_REGION_INNER ? 1 : 0);
  const depth = [new Float32Array(DEPTH_GRID_SIZE ** 2), new Float32Array(DEPTH_GRID_SIZE ** 2)];
  const cellIds = new Uint16Array(count);
  const projectedDepth = new Float32Array(count);
  const occluded = new Uint8Array(count);
  let previousX = Infinity, previousY = Infinity;
  const cell = (coordinate: number) => Math.min(DEPTH_GRID_SIZE - 2, Math.max(
    1, Math.floor((coordinate / DEPTH_GRID_SPAN + 0.5) * DEPTH_GRID_SIZE),
  ));

  return (tiltX: number, tiltY: number) => {
    if (Math.abs(tiltX - previousX) < VIEW_STEP && Math.abs(tiltY - previousY) < VIEW_STEP) return occluded;
    previousX = tiltX;
    previousY = tiltY;
    depth[0].fill(-Infinity);
    depth[1].fill(-Infinity);
    const sinX = Math.sin(tiltX), cosX = Math.cos(tiltX);
    const sinY = Math.sin(tiltY), cosY = Math.cos(tiltY);
    for (let index = 0; index < count; index += 1) {
      const offset = index * 3;
      const x = figure.points[offset], y = figure.points[offset + 1], z = figure.points[offset + 2];
      const yawedZ = z * cosY - x * sinY;
      const cameraZ = y * sinX + yawedZ * cosX;
      const scale = CAMERA_DISTANCE / Math.max(CAMERA_DISTANCE * 0.25, CAMERA_DISTANCE - cameraZ);
      const col = cell((x * cosY + z * sinY) * scale);
      const row = cell((y * cosX - yawedZ * sinX) * scale);
      const center = row * DEPTH_GRID_SIZE + col;
      cellIds[index] = center;
      projectedDepth[index] = cameraZ;
      const layer = depth[layerOf(index)];
      for (let dy = -1; dy <= 1; dy += 1) {
        const firstCell = center + dy * DEPTH_GRID_SIZE - 1;
        for (let dx = 0; dx <= 2; dx += 1) {
          const neighbor = firstCell + dx;
          layer[neighbor] = Math.max(layer[neighbor], cameraZ);
        }
      }
    }
    for (let index = 0; index < count; index += 1) {
      occluded[index] = depth[layerOf(index)][cellIds[index]] - projectedDepth[index] > 0.12 ? 1 : 0;
    }
    return occluded;
  };
}

// 章の基準の視点（view）から見たときの，すべての粒の色と間引き．揺れやカーソルの視差で色がちらつかないよう，視点ごとに 1 度だけ決める
export function createSurfaceLook(figure: AboutFigure, view: { readonly x: number; readonly y: number }): SurfaceLook {
  const count = figure.normals.length / 3;
  const buckets = new Uint8Array(count);
  const hidden = new Uint8Array(count);
  const occluded = createBrainVisibility(figure)(view.x, view.y);
  for (let index = 0; index < count; index += 1) {
    const facing = rotatePoint(figure.normals[index * 3], figure.normals[index * 3 + 1], figure.normals[index * 3 + 2], view.x, view.y).z;
    const jitter = hash01(index * 17 + 11);
    buckets[index] = getSurfaceColorBucket(facing, hash01(index * 13 + 5), jitter);
    const edge = clamp01(facing) + (jitter - 0.5) * SURFACE_EDGE_JITTER;
    hidden[index] = edge >= SURFACE_BLEND_UNTIL && hash01(index * 19 + 7) >= SURFACE_INTERIOR_KEEP ? 1 : 0;
  }
  return { buckets, hidden, occluded };
}

// 章の図形を作る（全章で同じ脳の立体を共有し，同じ入力なら同じ結果）．
// mesh（実在の脳のモデル）があればその表面から粒を取り，無いとき・読めないときは式で組んだ脳に戻す
export function createAboutFigure(_kind: AboutFigureKind, count = FIGURE_POINT_COUNT, mesh?: BrainMeshData): AboutFigure {
  const total = Math.max(1, Math.floor(count));
  if (mesh) {
    try {
      return sortByAngle(createBrainFromMesh(getDecodedMesh(mesh), total));
    } catch {
      // データが壊れていても自己紹介は止めず，式の脳で描く
    }
  }
  return sortByAngle(createBrain(total));
}

// 点ごとの性質（出発の遅れ 0〜1，揺らぎの位相，大きさ 0〜1，奥行き -1〜1）．図形によらず同じ
export interface PointTraits {
  delays: Float32Array;
  phases: Float32Array;
  sizes: Float32Array;
  depths: Float32Array;
}

export function createPointTraits(count = FIGURE_POINT_COUNT, seed = 7): PointTraits {
  const total = Math.max(1, Math.floor(count));
  const random = createRandom(seed);
  const delays = new Float32Array(total), phases = new Float32Array(total), sizes = new Float32Array(total), depths = new Float32Array(total);
  for (let index = 0; index < total; index += 1) {
    delays[index] = random();
    phases[index] = random() * Math.PI * 2;
    sizes[index] = random();
    depths[index] = random() * 2 - 1;
  }
  return { delays, phases, sizes, depths };
}

// ===== スクロールの進み → 惑星からの現れ方と，章の進み =====
// 固定表示の最初と最後の，この割合のスクロールで，粒が惑星の点から現れ（最後は惑星の点へ戻る）
export const EMERGE_SHARE = 0.11;

export interface AboutPhase {
  // 0 で粒はすべて惑星の点の上，1 で図形になり切っている
  emerge: number;
  // 章の進み（0〜1．getAboutState などに渡す）
  chapters: number;
}

export function getAboutPhase(progress: number): AboutPhase {
  const value = clamp01(progress);
  return {
    emerge: clamp01(Math.min(value, 1 - value) / EMERGE_SHARE),
    chapters: clamp01((value - EMERGE_SHARE) / (1 - EMERGE_SHARE * 2)),
  };
}

// 章の進み（0〜1）を，固定表示全体のスクロールの進みへ戻す
export function toTrackProgress(chapters: number): number {
  return EMERGE_SHARE + clamp01(chapters) * (1 - EMERGE_SHARE * 2);
}

// ===== 章の進み → 章の状態 =====
export interface AboutState {
  // 0〜count-1 の実数．整数のとき，その章の図形がそろっている
  position: number;
  // いま主役の章
  active: number;
  // 並び替えの元と先の章，その間の進み（0〜1）
  from: number;
  to: number;
  mix: number;
}

function getTimeline(count: number) {
  const total = Math.max(1, Math.floor(count));
  return { total, span: total * HOLD_SHARE + (total - 1) * MOVE_SHARE };
}

export function getAboutState(progress: number, count: number): AboutState {
  const { total, span } = getTimeline(count);
  const cursor = clamp01(progress) * span;
  const step = HOLD_SHARE + MOVE_SHARE;
  const chapter = Math.min(total - 1, Math.floor(cursor / step));
  const local = cursor - chapter * step;
  const moving = chapter < total - 1 && local > HOLD_SHARE;
  const mix = moving ? easeInOutCubic((local - HOLD_SHARE) / MOVE_SHARE) : 0;
  const position = chapter + mix;
  return { position, active: Math.min(total - 1, Math.round(position)), from: chapter, to: Math.min(total - 1, chapter + 1), mix };
}

// その章を読ませる位置（読ませる区間の中央）のスクロールの進み
export function getProgressForChapter(index: number, count: number): number {
  const { total, span } = getTimeline(count);
  const chapter = Math.min(total - 1, Math.max(0, Math.floor(Number.isFinite(index) ? index : 0)));
  return clamp01((chapter * (HOLD_SHARE + MOVE_SHARE) + HOLD_SHARE / 2) / span);
}

// 下の目盛り：その章の区間（読ませる＋次への並び替え）がどこまで進んだか（0〜1）
export function getChapterFill(progress: number, index: number, count: number): number {
  const { total, span } = getTimeline(count);
  const cursor = clamp01(progress) * span;
  const step = HOLD_SHARE + MOVE_SHARE;
  const length = index >= total - 1 ? HOLD_SHARE : step;
  return clamp01((cursor - index * step) / length);
}

// 文章の現れ具合（1 で読める，0 で見えない）と，画面のどちら側にいるか（1 はこれから＝下，-1 は読み終えた＝上）
export function getCopyReveal(position: number, index: number): { reveal: number; side: number } {
  const distance = index - position;
  return { reveal: clamp01(1 - Math.abs(distance) / COPY_FADE_SPAN), side: distance > 0 ? 1 : distance < 0 ? -1 : 0 };
}

// ===== 背景立体と交互スクロールの連動 =====
// 各章の文章（左→右→左→右）と反対側に置く背景立体の水平位置（画面幅に対する割合）
export const CHAPTER_FIGURE_X: readonly number[] = [0.73, 0.27, 0.73, 0.27];
// 各章の中央付近でこの割合だけ立体を静止させ，中間の 52% で反対側へ移動＋変形する
export const ANCHOR_HOLD_EDGE = 0.24;

export interface AnchoredAboutPhase {
  emerge: number;
  state: AboutState;
}

function hasValidAnchors(anchors: readonly number[]): boolean {
  if (anchors.length < 2) return false;
  let previous = 0;
  for (const anchor of anchors) {
    if (!Number.isFinite(anchor) || anchor <= previous || anchor >= 1) return false;
    previous = anchor;
  }
  return true;
}

// 各章の縦スクロール位置（anchors: 0..1）から，惑星⇄立体の出現度と章の変形状態を計算する
export function getAnchoredAboutPhase(progress: number, anchors: readonly number[]): AnchoredAboutPhase {
  const value = clamp01(progress);
  if (!hasValidAnchors(anchors)) {
    const phase = getAboutPhase(value);
    return { emerge: phase.emerge, state: getAboutState(phase.chapters, Math.max(1, anchors.length || 4)) };
  }
  const first = anchors[0];
  const last = anchors[anchors.length - 1];
  const entryEnd = Math.max(0.01, Math.min(first * 0.85, 0.16));
  const exitStart = Math.min(0.99, Math.max(last + (1 - last) * 0.18, 0.85));
  const emergeIn = clamp01(value / entryEnd);
  const emergeOut = clamp01((1 - value) / (1 - exitStart));
  const emerge = Math.min(emergeIn, emergeOut);

  let state: AboutState;
  if (value <= first) {
    state = { position: 0, active: 0, from: 0, to: Math.min(1, anchors.length - 1), mix: 0 };
  } else if (value >= last) {
    const end = anchors.length - 1;
    state = { position: end, active: end, from: end, to: end, mix: 0 };
  } else {
    let segment = 0;
    for (let index = 0; index < anchors.length - 1; index += 1) {
      if (anchors[index] <= value && value <= anchors[index + 1]) { segment = index; break; }
    }
    const u = (value - anchors[segment]) / Math.max(1e-6, anchors[segment + 1] - anchors[segment]);
    const mix = u <= ANCHOR_HOLD_EDGE
      ? 0
      : u >= 1 - ANCHOR_HOLD_EDGE
        ? 1
        : easeInOutCubic((u - ANCHOR_HOLD_EDGE) / (1 - ANCHOR_HOLD_EDGE * 2));
    const position = segment + mix;
    state = { position, active: Math.round(position), from: segment, to: segment + 1, mix };
  }
  return { emerge, state };
}

// 背景立体を配置する水平中心位置（0〜1）．変形と同期して左右へ滑らかに移る
export function getFigureCenterX(state: AboutState, positions: readonly number[] = CHAPTER_FIGURE_X): number {
  if (positions.length === 0) return 0.5;
  const maxIndex = positions.length - 1;
  const fromIndex = Math.min(maxIndex, Math.max(0, Math.floor(Number.isFinite(state.from) ? state.from : 0)));
  const toIndex = Math.min(maxIndex, Math.max(0, Math.floor(Number.isFinite(state.to) ? state.to : 0)));
  const fromX = positions[fromIndex];
  const toX = positions[toIndex];
  return fromX + (toX - fromX) * clamp01(state.mix);
}

// 縦スクロールで画面下端から入ってくる各章の出現割合（0〜1）
export function getScrollReveal(top: number, viewportHeight: number): number {
  if (!Number.isFinite(top) || !Number.isFinite(viewportHeight) || viewportHeight <= 0) return 1;
  return clamp01((viewportHeight * 0.92 - top) / (viewportHeight * 0.36));
}

// ===== 点の位置 =====
// 遅れ（0〜1）のぶんだけ出発を遅らせた，その点の並び替えの進み（0〜1）
export function getPointMix(mix: number, delay: number): number {
  const start = clamp01(delay) * POINT_STAGGER;
  return easeInOutCubic((clamp01(mix) - start) / (1 - POINT_STAGGER));
}

// 元の位置から先の位置へ．途中は，道に対して横へふくらむ（渦を巻いて見える）
export function mixPoint(fromX: number, fromY: number, toX: number, toY: number, amount: number): [number, number] {
  const t = clamp01(amount);
  const bulge = Math.sin(Math.PI * t) * POINT_SWIRL;
  const dx = toX - fromX, dy = toY - fromY;
  return [fromX + dx * t - dy * bulge, fromY + dy * t + dx * bulge];
}

// 並び替えの途中の，点の奥行き（0 で板の上）．行きと帰りで 0 に戻り，途中だけ手前（正）か奥（負）へ浮く
export function getPointLift(amount: number, depth: number): number {
  return Math.sin(Math.PI * clamp01(amount)) * Math.max(-1, Math.min(1, depth)) * POINT_LIFT;
}

// 並び替えの途中で，点が四方へ散るずれ（行きと帰りで 0 に戻る）．向きは点ごとの位相，量は点ごとの大きさ（0〜1）で決まる
export function getPointScatter(amount: number, phase: number, size: number): [number, number] {
  const spread = Math.sin(Math.PI * clamp01(amount)) * POINT_SCATTER * (0.3 + 0.7 * clamp01(size));
  return [Math.cos(phase) * spread, Math.sin(phase) * spread];
}

// ===== 下から崩れて広大な 3D 空間へ拡散し，星雲状に次の立体へ集まる遷移 =====
export const CRUMBLE_WAVE_SPAN = 0.32;
export const CRUMBLE_FALL_DURATION = 0.24;
export const CRUMBLE_REFORM_START = 0.44;

export interface CrumbleWeights {
  from: number;
  sea: number;
  to: number;
}

export interface CloudPosition {
  x: number;
  y: number;
  z: number;
}

const fract = (value: number) => value - Math.floor(value);

// 下側（y が大きい）ほど 0 に近く先に崩れ，上側（y が小さい）ほど 1 に近く最後まで形を保つ遅延を返す
export function getCrumbleDelay(y: number, jitter: number, x = 0): number {
  const safeY = Number.isFinite(y) ? y : 0;
  const safeX = Number.isFinite(x) ? x : 0;
  const safeJitter = clamp01(jitter);
  const heightFromBottom = clamp01((0.78 - safeY) / 1.56);
  const ripple = Math.sin(safeX * 3.6 + safeJitter * 1.4) * 0.04;
  return clamp01(heightFromBottom * 0.85 + safeJitter * 0.12 + ripple + 0.015);
}

// 次の立体へ再集合するときの遅れ（強い有機ばらつき＋わずかに上側先行で星雲のように凝縮する）
export function getReformDelay(y: number, jitter: number, x = 0): number {
  const safeY = Number.isFinite(y) ? y : 0;
  const safeX = Number.isFinite(x) ? x : 0;
  const safeJitter = clamp01(jitter);
  const topFirst = 1 - clamp01((0.78 - safeY) / 1.56);
  return clamp01(topFirst * 0.32 + safeJitter * 0.64 + Math.sin(safeX * 3.0) * 0.02 + 0.02);
}

// mix（0〜1）と元の立体・先の立体の遅れから，元・3D 拡散空間・先の配分重み（合計 1）を計算する
export function getCrumbleWeights(mix: number, fromDelay: number, toDelay: number): CrumbleWeights {
  const t = clamp01(mix);
  if (t <= 0) return { from: 1, sea: 0, to: 0 };
  if (t >= 1) return { from: 0, sea: 0, to: 1 };
  const leaveStart = clamp01(fromDelay) * CRUMBLE_WAVE_SPAN;
  const arriveStart = CRUMBLE_REFORM_START + clamp01(toDelay) * CRUMBLE_WAVE_SPAN;
  const dissolved = easeInOutCubic((t - leaveStart) / CRUMBLE_FALL_DURATION);
  const reformed = easeInOutCubic((t - arriveStart) / CRUMBLE_FALL_DURATION);
  return { from: 1 - dissolved, sea: Math.max(0, dissolved - reformed), to: reformed };
}

// 崩れた粒が画面外へも広がる広大な 3D 雲空間（カメラ空間座標）を返す
export function getCrumbleCloudPoint(
  sourceX: number,
  sourceY: number,
  phase: number,
  size: number,
  depth: number,
  timeSec: number,
  aspectSpan = 2.1,
): CloudPosition {
  const safeSourceX = Number.isFinite(sourceX) ? Math.max(-1.2, Math.min(1.2, sourceX)) : 0;
  const safeSourceY = Number.isFinite(sourceY) ? Math.max(-1.2, Math.min(1.2, sourceY)) : 0;
  const safePhase = Number.isFinite(phase) ? phase : 0;
  const safeSize = clamp01(size);
  const safeTime = Number.isFinite(timeSec) ? timeSec : 0;
  const span = Math.max(1.9, Number.isFinite(aspectSpan) ? aspectSpan : 2.1);

  const rx = fract(Math.sin(safePhase * 12.9898 + safeSize * 78.233) * 43758.5453) * 2 - 1;
  const ry = fract(Math.sin(safePhase * 39.3468 + safeSize * 11.135) * 24634.6345) * 2 - 1;
  const rzUnit = clamp01((Number.isFinite(depth) ? depth : 0) * 0.5 + 0.5);

  const x = rx * (span * 2.05) + safeSourceX * 0.8 + Math.sin(safeTime * 0.32 + safePhase) * 0.14;
  const y = ry * 2.45 + safeSourceY * 0.25 + 0.18 + Math.cos(safeTime * 0.28 + safePhase * 1.3) * 0.12;
  const z = -3.8 + (rzUnit ** 0.95) * 7.2;
  return { x, y, z };
}

// 正四面体の 4 つの頂点（中心が原点，頂点までの距離が 1）と，6 本の辺（頂点の番号の組）
const TETRA_UNIT = 1 / Math.sqrt(3);
export const TETRA_VERTICES: ReadonlyArray<readonly [number, number, number]> = [
  [TETRA_UNIT, TETRA_UNIT, TETRA_UNIT],
  [TETRA_UNIT, -TETRA_UNIT, -TETRA_UNIT],
  [-TETRA_UNIT, TETRA_UNIT, -TETRA_UNIT],
  [-TETRA_UNIT, -TETRA_UNIT, TETRA_UNIT],
];
export const TETRA_EDGES: ReadonlyArray<readonly [number, number]> = [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]];

// 正四面体を，縦の軸まわりに spin，横の軸まわりに pitch だけ回したときの，4 つの頂点の画面上の位置（x, y を交互に 8 個．out へ書く）
export function projectTetra(spin: number, pitch: number, out: number[]): number[] {
  const cosSpin = Math.cos(spin), sinSpin = Math.sin(spin), cosPitch = Math.cos(pitch), sinPitch = Math.sin(pitch);
  for (let index = 0; index < TETRA_VERTICES.length; index += 1) {
    const [x, y, z] = TETRA_VERTICES[index];
    const turnedZ = z * cosSpin - x * sinSpin;
    out[index * 2] = x * cosSpin + z * sinSpin;
    out[index * 2 + 1] = y * cosPitch - turnedZ * sinPitch;
  }
  return out;
}

// ===== 章ごとの 3D ワイヤーフレーム粒子形状（正四面体 / 立方体 / 3軸クロス / 八面体）=====
export type ParticleShapeKind = 'tetra' | 'cube' | 'cross' | 'octa';

export interface ParticleShapeDef {
  readonly kind: ParticleShapeKind;
  readonly vertices: ReadonlyArray<readonly [number, number, number]>;
  readonly edges: ReadonlyArray<readonly [number, number]>;
  readonly sizeScale: number;
  readonly baseSpin: number;
  readonly basePitch: number;
}

const CUBE_VERTICES: ReadonlyArray<readonly [number, number, number]> = [
  [-TETRA_UNIT, -TETRA_UNIT, -TETRA_UNIT],
  [TETRA_UNIT, -TETRA_UNIT, -TETRA_UNIT],
  [TETRA_UNIT, TETRA_UNIT, -TETRA_UNIT],
  [-TETRA_UNIT, TETRA_UNIT, -TETRA_UNIT],
  [-TETRA_UNIT, -TETRA_UNIT, TETRA_UNIT],
  [TETRA_UNIT, -TETRA_UNIT, TETRA_UNIT],
  [TETRA_UNIT, TETRA_UNIT, TETRA_UNIT],
  [-TETRA_UNIT, TETRA_UNIT, TETRA_UNIT],
];
const CUBE_EDGES: ReadonlyArray<readonly [number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 0],
  [4, 5], [5, 6], [6, 7], [7, 4],
  [0, 4], [1, 5], [2, 6], [3, 7],
];

const CROSS_CORE = 0.34;
const CROSS_VERTICES: ReadonlyArray<readonly [number, number, number]> = [
  [-1, 0, 0], [1, 0, 0],
  [0, -1, 0], [0, 1, 0],
  [0, 0, -1], [0, 0, 1],
  [-CROSS_CORE, 0, -CROSS_CORE],
  [CROSS_CORE, 0, -CROSS_CORE],
  [CROSS_CORE, 0, CROSS_CORE],
  [-CROSS_CORE, 0, CROSS_CORE],
];
const CROSS_EDGES: ReadonlyArray<readonly [number, number]> = [
  [0, 1], [2, 3], [4, 5],
  [6, 7], [7, 8], [8, 9], [9, 6],
];

const OCTA_EXTENT = 0.74;
const OCTA_VERTICES: ReadonlyArray<readonly [number, number, number]> = [
  [0, -1, 0],
  [0, 1, 0],
  [OCTA_EXTENT, 0, 0],
  [0, 0, OCTA_EXTENT],
  [-OCTA_EXTENT, 0, 0],
  [0, 0, -OCTA_EXTENT],
];
const OCTA_EDGES: ReadonlyArray<readonly [number, number]> = [
  [2, 3], [3, 4], [4, 5], [5, 2],
  [0, 2], [0, 3], [0, 4], [0, 5],
  [1, 2], [1, 3], [1, 4], [1, 5],
];

export const PARTICLE_SHAPES: Readonly<Record<ParticleShapeKind, ParticleShapeDef>> = {
  tetra: {
    kind: 'tetra',
    vertices: TETRA_VERTICES,
    edges: TETRA_EDGES,
    sizeScale: 1,
    baseSpin: 0.785,
    basePitch: -0.62,
  },
  cube: {
    kind: 'cube',
    vertices: CUBE_VERTICES,
    edges: CUBE_EDGES,
    sizeScale: 0.78,
    baseSpin: 0.62,
    basePitch: -0.48,
  },
  cross: {
    kind: 'cross',
    vertices: CROSS_VERTICES,
    edges: CROSS_EDGES,
    sizeScale: 1.04,
    baseSpin: 0.58,
    basePitch: -0.52,
  },
  octa: {
    kind: 'octa',
    vertices: OCTA_VERTICES,
    edges: OCTA_EDGES,
    sizeScale: 0.82,
    baseSpin: 0.42,
    basePitch: -0.34,
  },
};

export const CHAPTER_PARTICLE_SHAPES: Readonly<Record<AboutFigureKind, ParticleShapeKind>> = {
  learn: 'tetra',
  apps: 'cube',
  hardware: 'cross',
  trust: 'octa',
};

// 任意の 3D ワイヤーフレーム粒子形状を spin・pitch 回転させて画面上の 2D 頂点座標配列（out）へ書き込む
export function projectParticleShape(shape: ParticleShapeKind, spin: number, pitch: number, out: number[]): number[] {
  const vertices = PARTICLE_SHAPES[shape].vertices;
  const cosSpin = Math.cos(spin), sinSpin = Math.sin(spin), cosPitch = Math.cos(pitch), sinPitch = Math.sin(pitch);
  out.length = vertices.length * 2;
  for (let index = 0; index < vertices.length; index += 1) {
    const [x, y, z] = vertices[index];
    const turnedZ = z * cosSpin - x * sinSpin;
    out[index * 2] = x * cosSpin + z * sinSpin;
    out[index * 2 + 1] = y * cosPitch - turnedZ * sinPitch;
  }
  return out;
}

// ===== マウスによる 3D カメラ視点と背景三角の奥行きパララックス =====
export const CAMERA_MOUSE_YAW = 0.16;
export const CAMERA_MOUSE_PITCH = 0.11;
export const CAMERA_MOUSE_PAN_X = 0.032;
export const CAMERA_MOUSE_PAN_Y = 0.028;
export const DUST_PARALLAX_X = 0.095;
export const DUST_PARALLAX_Y = 0.098;
export const ABOUT_FIGURE_CENTER_Y = 0.55;

// Fit the mesh's maximum projected radius, with room for the wire edges and
// for the pointer to repel nearby particles.
export function getAboutFigureHalf(width: number, height: number, centerX: number, zoom = 1): number {
  const edgeGap = 24;
  const projectedRadius = 1.06;
  const roomX = width * (Math.min(centerX, 1 - centerX) - CAMERA_MOUSE_PAN_X);
  const roomY = height * (Math.min(ABOUT_FIGURE_CENTER_Y, 1 - ABOUT_FIGURE_CENTER_Y) - CAMERA_MOUSE_PAN_Y);
  const fittedHalf = (Math.min(roomX, roomY) - edgeGap) / projectedRadius;
  return Math.max(0, Math.min(height * 0.46 * zoom, fittedHalf));
}

export interface CameraParallax {
  yaw: number;
  pitch: number;
  panX: number;
  panY: number;
}

const clampSigned = (value: number) => Math.max(-1, Math.min(1, Number.isFinite(value) ? value : 0));

// 画面中央基準の正規化ポインタ位置（nx, ny: -1〜+1）から，3D 視点の回転角と画面割合の視差シフトを返す
export function getCameraParallax(nx: number, ny: number): CameraParallax {
  const sx = clampSigned(nx);
  const sy = clampSigned(ny);
  return {
    yaw: -sx * CAMERA_MOUSE_YAW,
    pitch: sy * CAMERA_MOUSE_PITCH,
    panX: -sx * CAMERA_MOUSE_PAN_X,
    panY: -sy * CAMERA_MOUSE_PAN_Y,
  };
}

// 背景三角（depth: 0=遠景〜1=近景）の視差オフセット（画面幅・高さに対する割合）を返す
export function getDustParallax(nx: number, ny: number, depth: number): { x: number; y: number } {
  const sx = clampSigned(nx);
  const sy = clampSigned(ny);
  const factor = 0.12 + (clamp01(depth) ** 1.65) * 1.15;
  return {
    x: -sx * DUST_PARALLAX_X * factor,
    y: -sy * DUST_PARALLAX_Y * factor,
  };
}

// 図形の板を左右（tiltY）・上下（tiltX）へ回した 3 次元座標（z は奥行きで正が手前）
export function rotatePoint(x: number, y: number, z: number, tiltX: number, tiltY: number): { x: number; y: number; z: number } {
  const turnedX = x * Math.cos(tiltY) + z * Math.sin(tiltY);
  const turnedZ = z * Math.cos(tiltY) - x * Math.sin(tiltY);
  const turnedY = y * Math.cos(tiltX) - turnedZ * Math.sin(tiltX);
  const depth = y * Math.sin(tiltX) + turnedZ * Math.cos(tiltX);
  return { x: turnedX, y: turnedY, z: depth };
}

// 図形の板を左右（tiltY）・上下（tiltX）へ回したときの，画面上の位置・大きさの倍率・奥行き（正が手前）
export function projectPoint(x: number, y: number, z: number, tiltX: number, tiltY: number): { x: number; y: number; scale: number; depth: number } {
  const rotated = rotatePoint(x, y, z, tiltX, tiltY);
  // 視点より手前へ出た点が裏返らないよう，距離の下限を置く
  const scale = CAMERA_DISTANCE / Math.max(CAMERA_DISTANCE * 0.25, CAMERA_DISTANCE - rotated.z);
  return { x: rotated.x * scale, y: rotated.y * scale, scale, depth: rotated.z };
}
