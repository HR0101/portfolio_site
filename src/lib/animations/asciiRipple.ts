// obsidian-prism 風の動的 ASCII 文字マトリックス背景の純粋計算＆物理波動エンジン．
// ブラウザ API や他モジュールに一切依存しない（単体テストで直接実行できる）．

// ===== 文字グリッド仕様 =====
export const ASCII_DIGITS = '0123456789';
export const ASCII_LETTERS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
export const ASCII_GLYPHS = ASCII_DIGITS + ASCII_LETTERS;
export const ASCII_GLYPH_COUNT = ASCII_GLYPHS.length; // 62

export const ASCII_CELL_WIDTH_PX = 7;
export const ASCII_CELL_HEIGHT_PX = 15;
export const ASCII_FONT_SIZE_PX = 10;
export const ASCII_DEFAULT_CHANGE_RATE = 2; // 回 / 秒
export const ASCII_DIGIT_RATIO = 0.3;

// ===== 空間濃淡・呼吸・ネビュラ・光学定数 =====
export const ASCII_CLOUD_SCALE = 100;
export const ASCII_CLOUD_DRIFT = 8;
export const ASCII_CLOUD_COVERAGE = 1.0;
export const ASCII_CLOUD_SOFTNESS = 0.1;

export const ASCII_PATCH_SCALE = 60;
export const ASCII_PATCH_FLOOR = 0.3;

export const ASCII_BREATH_PERIOD_SEC = 10.5;
export const ASCII_BREATH_DEPTH = 0.24;
export const ASCII_BREATH_SCALE = 280;

export const ASCII_NEBULA_PERIODS_SEC = [8.4, 10.8, 12.8] as const;

export const ASCII_GLOW_DECAY_SEC = 1.2;
export const ASCII_WAVE_ALPHA_CAP = 0.7;
export const ASCII_GLOW_ALPHA = 0.3;
export const ASCII_WAVE_ALPHA = 0.85;
export const ASCII_WAVE_GAIN = 3.5;

export const ASCII_PRISM_SLOPE_SCALE = 60;
export const ASCII_PRISM_THRESHOLD = 0.2;
export const ASCII_PRISM_BANDS = 3;
export const ASCII_PRISM_LEVELS = 7;
export const ASCII_HUE_LEVELS = 32;

// ===== 視認性保護ゾーン（Calm Zone）=====
export const ASCII_EDGE_CALM_MARGIN = 0.05;
export const ASCII_CALM_MIN_FACTOR = 0.35;
export const ASCII_CALM_FEATHER = 0.05;

export interface CalmRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

// ===== オーラ・休眠・Skimmer パラメータ =====
export const ASCII_AURA_RADIUS_PX = 230;
export const ASCII_AURA_FADE_MS = 1200;
export const ASCII_AURA_HOLD_MS = 750;
export const ASCII_WAVE_SLEEP_EPSILON = 0.004;
export const ASCII_SKIMMER_MIN_SPEED_PX_PER_SEC = 220;
export const ASCII_SKIMMER_STEP_PX = 42;
export const ASCII_SKIMMER_MAX_IMPULSES = 5;

export type AsciiIdleMode = 'ambient' | 'wake-only';

// ===== テーマ & プリズム分光パレット =====
export type AsciiThemeId =
  | 'portfolio-dark'
  | 'portfolio-light'
  | 'obsidian-dark'
  | 'warm-charcoal'
  | 'daylight-crystal'
  | 'warm-alabaster';

export interface AsciiThemeSpec {
  id: AsciiThemeId;
  label: string;
  bgHex: string;
  baseHex: string;
  highlightHex: string;
  baseAlpha: number;
  isDark: boolean;
}

export const ASCII_THEMES: Record<AsciiThemeId, AsciiThemeSpec> = {
  'portfolio-dark': {
    id: 'portfolio-dark',
    label: 'Portfolio Dark',
    bgHex: '#06080f',
    baseHex: '#92949C',
    highlightHex: '#f7f4ee',
    baseAlpha: 0.13,
    isDark: true,
  },
  'portfolio-light': {
    id: 'portfolio-light',
    label: 'Portfolio Light',
    bgHex: '#ffffff',
    baseHex: '#6e6e73',
    highlightHex: '#16161a',
    baseAlpha: 0.172 * 0.72,
    isDark: false,
  },
  'obsidian-dark': {
    id: 'obsidian-dark',
    label: 'Obsidian Dark',
    bgHex: '#0b0d12',
    baseHex: '#92949C',
    highlightHex: '#D6DAE4',
    baseAlpha: 0.13,
    isDark: true,
  },
  'warm-charcoal': {
    id: 'warm-charcoal',
    label: 'Warm Charcoal',
    bgHex: '#181614',
    baseHex: '#B4AEA2',
    highlightHex: '#D97757',
    baseAlpha: 0.13,
    isDark: true,
  },
  'daylight-crystal': {
    id: 'daylight-crystal',
    label: 'Daylight Crystal',
    bgHex: '#f4f7fb',
    baseHex: '#556682',
    highlightHex: '#2563EB',
    baseAlpha: 0.172 * 0.72,
    isDark: false,
  },
  'warm-alabaster': {
    id: 'warm-alabaster',
    label: 'Warm Alabaster',
    bgHex: '#f7f4ee',
    baseHex: '#665C4E',
    highlightHex: '#C25934',
    baseAlpha: 0.172 * 0.72,
    isDark: false,
  },
};

export const ASCII_THEME_ORDER: readonly AsciiThemeId[] = [
  'portfolio-dark',
  'portfolio-light',
  'obsidian-dark',
  'warm-charcoal',
  'daylight-crystal',
  'warm-alabaster',
];

export type AsciiAccentId = 'world' | 'prism' | 'cobalt' | 'iris' | 'amber' | 'mono';

export interface AsciiAccentSpec {
  id: AsciiAccentId;
  label: string;
  darkColors: readonly [string, string, string, string];
  lightColors: readonly [string, string, string, string];
}

// world は lib/world/palette.ts の WORLD_LOOKS と一致させる
export const ASCII_ACCENTS: Record<AsciiAccentId, AsciiAccentSpec> = {
  world: {
    id: 'world',
    label: 'World 4色',
    darkColors: ['#ffb829', '#9b6bff', '#24d4ac', '#6db2ff'],
    lightColors: ['#a85d00', '#6938d8', '#0b8468', '#1466d6'],
  },
  prism: {
    id: 'prism',
    label: 'Prism 4色',
    darkColors: ['#4285F4', '#9B72CB', '#EA4335', '#FBBC04'],
    lightColors: ['#2563EB', '#7C3AED', '#EA4335', '#D97706'],
  },
  cobalt: {
    id: 'cobalt',
    label: 'Cobalt',
    darkColors: ['#1B49B2', '#3186FF', '#5CC6FC', '#8CE0FF'],
    lightColors: ['#1D4ED8', '#2563EB', '#0284C7', '#38BDF8'],
  },
  iris: {
    id: 'iris',
    label: 'Iris',
    darkColors: ['#5B21B6', '#8B5CF6', '#A58AF8', '#DDD6FE'],
    lightColors: ['#4C1D95', '#6D28D9', '#7C3AED', '#9333EA'],
  },
  amber: {
    id: 'amber',
    label: 'Amber',
    darkColors: ['#92400E', '#D97706', '#F2B84B', '#FDE68A'],
    lightColors: ['#78350F', '#B45309', '#D97706', '#EA580C'],
  },
  mono: {
    id: 'mono',
    label: 'Mono',
    darkColors: ['#64748B', '#94A3B8', '#CBD5E1', '#F1F5F9'],
    lightColors: ['#1E293B', '#334155', '#475569', '#64748B'],
  },
};

export const ASCII_ACCENT_ORDER: readonly AsciiAccentId[] = [
  'world',
  'prism',
  'cobalt',
  'iris',
  'amber',
  'mono',
];

// ===== 数学ヘルパー =====
const TAU = Math.PI * 2;
const clamp = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), max);

const finiteOr = (value: number, fallback: number): number =>
  Number.isFinite(value) ? value : fallback;

const smoothstep01 = (x: number): number => {
  const t = clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
};

const smoothstepRange = (edge0: number, edge1: number, x: number): number => {
  if (edge0 === edge1) return x < edge0 ? 0 : 1;
  return smoothstep01((x - edge0) / (edge1 - edge0));
};

// 決定論的整数ハッシュ（0..1）
function hashUnit(a: number, b: number): number {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) | 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function valueNoise2D(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = hashUnit(ix, iy);
  const b = hashUnit(ix + 1, iy);
  const c = hashUnit(ix, iy + 1);
  const d = hashUnit(ix + 1, iy + 1);
  const top = a + (b - a) * sx;
  const bottom = c + (d - c) * sx;
  return top + (bottom - top) * sy;
}

function fractalNoise2D(x: number, y: number): number {
  return (
    valueNoise2D(x, y) * 4 +
    valueNoise2D(x * 2.1 + 7, y * 2.1 + 3) * 2 +
    valueNoise2D(x * 4.3 + 13, y * 4.3 + 11)
  ) / 7;
}

// ===== 1. 文字グリッド =====
// 数字 0-9（30%）と英字 a-zA-Z（70%）から，セルごとの位相をずらして文字インデックス（0..61）を返す
export function pickAsciiGlyphIndex(
  col: number,
  row: number,
  timeSec: number,
  changeRate: number = ASCII_DEFAULT_CHANGE_RATE,
): number {
  const safeRate = Math.max(0, finiteOr(changeRate, ASCII_DEFAULT_CHANGE_RATE));
  const safeTime = Math.max(0, finiteOr(timeSec, 0));
  const cellPhase = hashUnit(col * 17 + 3, row * 29 + 7);
  const tick = Math.floor(safeTime * safeRate + cellPhase);
  const isDigit = hashUnit(col * 7 + tick * 13, row * 11 + tick * 3) < ASCII_DIGIT_RATIO;
  const pick = hashUnit(col * 131 + tick, row * 197 + tick * 7);
  if (isDigit) {
    return Math.min(ASCII_DIGITS.length - 1, Math.floor(pick * ASCII_DIGITS.length));
  }
  return ASCII_DIGITS.length + Math.min(ASCII_LETTERS.length - 1, Math.floor(pick * ASCII_LETTERS.length));
}

// ===== 2. 雲・斑点・10.5秒呼吸・3つの浮遊ネビュラ =====
export function evaluateCloudDensity(
  xPx: number,
  yPx: number,
  timeSec: number,
  drift: number = ASCII_CLOUD_DRIFT,
  scale: number = ASCII_CLOUD_SCALE,
): number {
  const safeScale = Math.max(16, finiteOr(scale, ASCII_CLOUD_SCALE));
  const x = finiteOr(xPx, 0) + finiteOr(timeSec, 0) * finiteOr(drift, ASCII_CLOUD_DRIFT);
  const y = finiteOr(yPx, 0);
  const n = fractalNoise2D(x / safeScale, y / safeScale);
  const threshold = 0.5 + (ASCII_CLOUD_COVERAGE - 0.5) * 0.39;
  const cloud = smoothstep01((n - threshold + ASCII_CLOUD_SOFTNESS) / (2 * ASCII_CLOUD_SOFTNESS));
  return 0.22 + 0.78 * cloud;
}

export function evaluatePatchMask(
  xPx: number,
  yPx: number,
  patchScale: number = ASCII_PATCH_SCALE,
  patchFloor: number = ASCII_PATCH_FLOOR,
): number {
  const scale = Math.max(12, finiteOr(patchScale, ASCII_PATCH_SCALE));
  const floorVal = clamp(finiteOr(patchFloor, ASCII_PATCH_FLOOR), 0, 1);
  const n = fractalNoise2D(finiteOr(xPx, 0) / scale + 31, finiteOr(yPx, 0) / scale + 17);
  return floorVal + (1 - floorVal) * smoothstep01((n - 0.35) / 0.3);
}

// 280px スケールの空間ノイズを位相に用いた 10.5 秒周期の呼吸（0..1）
export function evaluateBreath(
  col: number,
  row: number,
  timeSec: number,
  periodSec: number = ASCII_BREATH_PERIOD_SEC,
): number {
  const period = Math.max(0.5, finiteOr(periodSec, ASCII_BREATH_PERIOD_SEC));
  const t = finiteOr(timeSec, 0);
  const xPx = finiteOr(col, 0) * ASCII_CELL_WIDTH_PX;
  const yPx = finiteOr(row, 0) * ASCII_CELL_HEIGHT_PX;
  const phase = fractalNoise2D(xPx / ASCII_BREATH_SCALE + 53, yPx / ASCII_BREATH_SCALE + 71) * TAU * 1.7;
  return 0.5 + 0.5 * Math.cos((TAU / period) * t + phase);
}

export interface NebulaLobe {
  x: number;
  y: number;
  radius: number;
  strength: number;
  hue: number;
}

const NEBULA_BASE_PHASES = [0.35, 2.45, 4.55] as const;
const NEBULA_BASE_ANGLES = [2.85, 0.52, 4.62] as const;
const NEBULA_BASE_HUES = [0.04, 0.54, 0.80] as const;

export function computeNebulaLobes(
  timeSec: number,
  widthPx: number,
  heightPx: number,
  still: boolean = false,
): [NebulaLobe, NebulaLobe, NebulaLobe] {
  const t = still ? 2.4 : finiteOr(timeSec, 0);
  const w = Math.max(1, finiteOr(widthPx, 1280));
  const h = Math.max(1, finiteOr(heightPx, 720));
  const diag = Math.hypot(w, h);
  const lobes: NebulaLobe[] = [];

  for (let i = 0; i < 3; i += 1) {
    const period = ASCII_NEBULA_PERIODS_SEC[i];
    const rawSin = 0.5 + 0.5 * Math.sin((TAU * t) / period + NEBULA_BASE_PHASES[i]);
    const env = rawSin * rawSin * (3 - 2 * rawSin);
    const strength = still ? 0.28 : 0.04 + 0.96 * Math.pow(env, 1.3);
    const dir = i === 1 ? -1 : 1;
    const ang =
      NEBULA_BASE_ANGLES[i] +
      0.52 * Math.sin(t * (0.13 + i * 0.023) + i * 1.7) +
      dir * t * (0.045 + i * 0.006);
    const ringR = 0.34 + 0.045 * Math.cos(t * (0.11 + i * 0.019) + i * 1.1);
    const rawHue = NEBULA_BASE_HUES[i] + 0.14 * Math.sin(t * 0.09 + i * 2.1);
    lobes.push({
      x: (0.5 + ringR * 1.06 * Math.cos(ang)) * w,
      y: (0.5 + ringR * 0.92 * Math.sin(ang)) * h,
      radius: diag * (0.29 + 0.06 * strength),
      strength,
      hue: rawHue - Math.floor(rawHue),
    });
  }
  return [lobes[0], lobes[1], lobes[2]];
}

export function evaluateNebulae(
  nx: number,
  ny: number,
  timeSec: number,
): { boost: number; phase: number } {
  const x = clamp(finiteOr(nx, 0.5), 0, 1) * 1000;
  const y = clamp(finiteOr(ny, 0.5), 0, 1) * 1000;
  const lobes = computeNebulaLobes(timeSec, 1000, 1000, false);
  let totalW = 0;
  let weightedHue = 0;
  for (let i = 0; i < 3; i += 1) {
    const lb = lobes[i];
    const dx = x - lb.x;
    const dy = y - lb.y;
    const dist = Math.hypot(dx, dy);
    if (dist >= lb.radius) continue;
    const u = 1 - dist / lb.radius;
    const s = u * u * (3 - 2 * u);
    const w = s * (0.3 + 0.7 * s) * lb.strength;
    totalW += w;
    weightedHue += w * lb.hue;
  }
  const boost = clamp(totalW, 0, 1);
  const phase = totalW > 1e-5 ? (weightedHue / totalW) % 1 : 0;
  return { boost, phase };
}

// ===== 3. 視認性保護ゾーン（Calm Zone）=====
export function evaluateCalmFactor(
  nx: number,
  ny: number,
  rects: readonly CalmRect[],
  edgeMargin: number = ASCII_EDGE_CALM_MARGIN,
): number {
  const x = clamp(finiteOr(nx, 0.5), 0, 1);
  const y = clamp(finiteOr(ny, 0.5), 0, 1);
  const margin = clamp(finiteOr(edgeMargin, ASCII_EDGE_CALM_MARGIN), 0, 0.45);

  let factor = 1;
  if (margin > 0) {
    const ex = Math.min(x, 1 - x);
    const ey = Math.min(y, 1 - y);
    const edgeFactor = Math.min(smoothstepRange(0, margin, ex), smoothstepRange(0, margin, ey));
    factor = Math.min(factor, ASCII_CALM_MIN_FACTOR + (1 - ASCII_CALM_MIN_FACTOR) * edgeFactor);
  }

  for (let i = 0; i < rects.length; i += 1) {
    const rect = rects[i];
    if (!rect || rect.width <= 0 || rect.height <= 0) continue;
    const dx = Math.max(rect.x - x, 0, x - (rect.x + rect.width));
    const dy = Math.max(rect.y - y, 0, y - (rect.y + rect.height));
    const dist = Math.hypot(dx, dy);
    const rectFactor = smoothstepRange(0, ASCII_CALM_FEATHER, dist);
    factor = Math.min(factor, ASCII_CALM_MIN_FACTOR + (1 - ASCII_CALM_MIN_FACTOR) * rectFactor);
  }

  return clamp(factor, ASCII_CALM_MIN_FACTOR, 1);
}

// ===== 4. 2D 物理波動シミュレーション（振動波源・距離減速・乱流・1.2秒残光）=====
const WAVE_STEP_SEC = 1 / 600;
const MAX_ADVANCE_SEC = 0.05;
const REST_HEIGHT = 0.003;
const SPEED_NEAR = 1100;
const SPEED_FAR = 80;
const SPEED_FALLOFF_PX = 240;
const BORDER_CELLS = 6;
const TURBULENCE_AMOUNT = 0.45;
const TURBULENCE_SCALE_PX = 180;
const SOURCE_FREQUENCY_HZ = 6;
const SOURCE_RADIUS_PX = 36;
const SOURCE_AMPLITUDE = 1.4;
const HEIGHT_KNEE = 0.9;
const HEIGHT_CAP = 1.6;

export interface WaveSource {
  col: number;
  row: number;
  elapsed: number;
  delay: number;
  duration: number;
  radiusPx: number;
  amplitudeScale: number;
  frequency: number;
  isSkimmer: boolean;
}

export interface WaveField {
  cols: number;
  rows: number;
  cellWidthPx: number;
  cellHeightPx: number;
  curr: Float32Array;
  velocity: Float32Array;
  glow: Float32Array;
  speedSq: Float32Array;
  turbFactor: Float32Array;
  damping: Float32Array;
  patch: Float32Array;
  sources: WaveSource[];
  actMinC: number;
  actMaxC: number;
  actMinR: number;
  actMaxR: number;
  basePrimed: boolean;
  load: number;
  wakeLoad: number;
  carrySec: number;
  energy: number;
}

export function createWaveField(viewportWidth: number, viewportHeight: number): WaveField {
  const w = Math.max(64, finiteOr(viewportWidth, 1280));
  const h = Math.max(64, finiteOr(viewportHeight, 720));
  const cols = Math.min(320, Math.max(16, Math.ceil(w / ASCII_CELL_WIDTH_PX)));
  const rows = Math.min(160, Math.max(16, Math.ceil(h / ASCII_CELL_HEIGHT_PX)));
  const cellWidthPx = w / cols;
  const cellHeightPx = h / rows;
  const len = cols * rows;

  const curr = new Float32Array(len);
  const velocity = new Float32Array(len);
  const glow = new Float32Array(len);
  const speedSq = new Float32Array(len);
  const turbFactor = new Float32Array(len);
  const damping = new Float32Array(len);
  const patch = new Float32Array(len);

  for (let r = 0; r < rows; r += 1) {
    const yPx = (r + 0.5) * cellHeightPx;
    for (let c = 0; c < cols; c += 1) {
      const xPx = (c + 0.5) * cellWidthPx;
      const idx = r * cols + c;
      const noise = fractalNoise2D(xPx / TURBULENCE_SCALE_PX + 11.7, yPx / TURBULENCE_SCALE_PX + 23.1);
      turbFactor[idx] = clamp(1 + TURBULENCE_AMOUNT * (noise - 0.5) * 3.2, 0.3, 1.4);
      const edge = Math.min(c, r, cols - 1 - c, rows - 1 - r);
      const border = Math.pow(Math.max(0, 1 - edge / BORDER_CELLS), 2);
      damping[idx] = 1 + border * 12;
      patch[idx] = evaluatePatchMask(xPx, yPx);
    }
  }

  return {
    cols,
    rows,
    cellWidthPx,
    cellHeightPx,
    curr,
    velocity,
    glow,
    speedSq,
    turbFactor,
    damping,
    patch,
    sources: [],
    actMinC: cols,
    actMaxC: -1,
    actMinR: rows,
    actMaxR: -1,
    basePrimed: false,
    load: 0,
    wakeLoad: 0,
    carrySec: 0,
    energy: 0,
  };
}

function primeFarSpeeds(field: WaveField): void {
  if (field.basePrimed) return;
  const len = field.cols * field.rows;
  for (let i = 0; i < len; i += 1) {
    const s = SPEED_FAR * field.turbFactor[i];
    const sq = s * s;
    if (sq > field.speedSq[i]) field.speedSq[i] = sq;
  }
  field.basePrimed = true;
}

function raiseNearSpeeds(field: WaveField, col: number, row: number): void {
  primeFarSpeeds(field);
  const { cols, rows, cellWidthPx, cellHeightPx, turbFactor, speedSq } = field;
  const maxReachPx = SPEED_FALLOFF_PX * 4.6;
  const maxReachSq = maxReachPx * maxReachPx;
  const reachC = Math.ceil(maxReachPx / cellWidthPx);
  const reachR = Math.ceil(maxReachPx / cellHeightPx);
  const r0 = Math.max(0, row - reachR);
  const r1 = Math.min(rows - 1, row + reachR);
  const c0 = Math.max(0, col - reachC);
  const c1 = Math.min(cols - 1, col + reachC);
  const diff = SPEED_NEAR - SPEED_FAR;

  for (let r = r0; r <= r1; r += 1) {
    const dy = (r - row) * cellHeightPx;
    const dy2 = dy * dy;
    const base = r * cols;
    for (let c = c0; c <= c1; c += 1) {
      const dx = (c - col) * cellWidthPx;
      const d2 = dx * dx + dy2;
      if (d2 > maxReachSq) continue;
      const idx = base + c;
      const speed = (SPEED_FAR + diff * Math.exp(-Math.sqrt(d2) / SPEED_FALLOFF_PX)) * turbFactor[idx];
      const sq = speed * speed;
      if (sq > speedSq[idx]) speedSq[idx] = sq;
    }
  }
}

function raiseWakeSpeeds(field: WaveField, col: number, row: number, speedNorm: number): void {
  primeFarSpeeds(field);
  const { cols, rows, cellWidthPx, cellHeightPx, turbFactor, speedSq } = field;
  const wakeBoost = (SPEED_NEAR - SPEED_FAR) * (0.14 + 0.14 * clamp(speedNorm, 0, 1));
  const reachPx = SPEED_FALLOFF_PX * 0.65;
  const reachC = Math.ceil(reachPx / cellWidthPx);
  const reachR = Math.ceil(reachPx / cellHeightPx);
  const r0 = Math.max(0, row - reachR);
  const r1 = Math.min(rows - 1, row + reachR);
  const c0 = Math.max(0, col - reachC);
  const c1 = Math.min(cols - 1, col + reachC);

  for (let r = r0; r <= r1; r += 1) {
    const dy = (r - row) * cellHeightPx;
    const base = r * cols;
    for (let c = c0; c <= c1; c += 1) {
      const dx = (c - col) * cellWidthPx;
      const dist = Math.hypot(dx, dy);
      if (dist > reachPx) continue;
      const idx = base + c;
      const speed = (SPEED_FAR + wakeBoost * Math.exp(-dist / (SPEED_FALLOFF_PX * 0.55))) * turbFactor[idx];
      const sq = speed * speed;
      if (sq > speedSq[idx]) speedSq[idx] = sq;
    }
  }
}

export function injectWaveRipple(
  field: WaveField,
  nx: number,
  ny: number,
  strength: number = 1,
  radiusScale: number = 1,
): void {
  if (!Number.isFinite(nx) || !Number.isFinite(ny)) return;
  const col = clamp(Math.round(nx * (field.cols - 1)), 0, field.cols - 1);
  const row = clamp(Math.round(ny * (field.rows - 1)), 0, field.rows - 1);
  raiseNearSpeeds(field, col, row);

  const k = 0.8;
  const n = 1 + field.load;
  const gain = Math.tanh(k * n) / (Math.tanh(k) * n);
  const amp = clamp(finiteOr(strength, 1), 0.05, 2.5) * gain;
  const rScale = clamp(finiteOr(radiusScale, 1), 0.3, 3);

  field.sources.push({
    col,
    row,
    elapsed: 0,
    delay: 0,
    duration: 2.5 / SOURCE_FREQUENCY_HZ,
    radiusPx: SOURCE_RADIUS_PX * rScale,
    amplitudeScale: amp,
    frequency: SOURCE_FREQUENCY_HZ,
    isSkimmer: false,
  });
  field.load += 1;
  field.energy = Math.max(field.energy, amp);
}

export function injectSkimmerRipple(
  field: WaveField,
  nx: number,
  ny: number,
  speedNorm: number = 0.5,
): void {
  if (!Number.isFinite(nx) || !Number.isFinite(ny)) return;
  const col = clamp(Math.round(nx * (field.cols - 1)), 0, field.cols - 1);
  const row = clamp(Math.round(ny * (field.rows - 1)), 0, field.rows - 1);
  const s = clamp(finiteOr(speedNorm, 0.5), 0, 1);
  raiseWakeSpeeds(field, col, row, s);

  const k = 0.85;
  const n = 1 + field.wakeLoad;
  const gain = Math.tanh(k * n) / (Math.tanh(k) * n);
  const amp = (0.048 + 0.088 * s) * gain;

  const last = field.sources.length > 0 ? field.sources[field.sources.length - 1] : null;
  if (last && last.isSkimmer && Math.abs(last.col - col) <= 2 && Math.abs(last.row - row) <= 2 && last.elapsed < 0.036) {
    last.col = col;
    last.row = row;
    last.amplitudeScale = Math.min(0.145, Math.max(last.amplitudeScale, amp));
    field.energy = Math.max(field.energy, last.amplitudeScale);
    return;
  }

  if (field.sources.length >= 24) {
    const dropIdx = field.sources.findIndex((src) => src.isSkimmer);
    if (dropIdx >= 0) field.sources.splice(dropIdx, 1);
  }

  const duration = 0.105;
  field.sources.push({
    col,
    row,
    elapsed: 0,
    delay: 0,
    duration,
    radiusPx: SOURCE_RADIUS_PX * 0.52,
    amplitudeScale: amp,
    frequency: 1.5 / duration,
    isSkimmer: true,
  });
  field.wakeLoad = Math.min(2.4, field.wakeLoad + 0.28);
  field.energy = Math.max(field.energy, amp);
}

function driveSources(field: WaveField): void {
  const { cols, rows, cellWidthPx, cellHeightPx, curr, sources } = field;
  const span = Math.max(0.01, HEIGHT_CAP - HEIGHT_KNEE);
  let keep = 0;

  for (let s = 0; s < sources.length; s += 1) {
    const src = sources[s];
    if (src.delay > 0) {
      src.delay -= WAVE_STEP_SEC;
      sources[keep++] = src;
      continue;
    }

    const envelope = Math.sin((Math.PI * src.elapsed) / src.duration);
    const rate = Math.cos(TAU * src.frequency * src.elapsed) * TAU * SOURCE_FREQUENCY_HZ;
    const inv2r2 = 1 / (2 * src.radiusPx * src.radiusPx);
    const gain = SOURCE_AMPLITUDE * src.amplitudeScale * envelope * rate * WAVE_STEP_SEC;
    const reachC = Math.ceil((src.radiusPx * 3) / cellWidthPx);
    const reachR = Math.ceil((src.radiusPx * 3) / cellHeightPx);
    const r0 = Math.max(0, src.row - reachR);
    const r1 = Math.min(rows - 1, src.row + reachR);
    const c0 = Math.max(0, src.col - reachC);
    const c1 = Math.min(cols - 1, src.col + reachC);

    if (r0 < field.actMinR) field.actMinR = r0;
    if (r1 > field.actMaxR) field.actMaxR = r1;
    if (c0 < field.actMinC) field.actMinC = c0;
    if (c1 > field.actMaxC) field.actMaxC = c1;

    for (let r = r0; r <= r1; r += 1) {
      const dy = (r - src.row) * cellHeightPx;
      const dy2 = dy * dy;
      const rowBase = r * cols;
      for (let c = c0; c <= c1; c += 1) {
        const dx = (c - src.col) * cellWidthPx;
        const idx = rowBase + c;
        let v = curr[idx] + gain * Math.exp(-(dx * dx + dy2) * inv2r2);
        const av = Math.abs(v);
        if (av > HEIGHT_KNEE) {
          v = (v < 0 ? -1 : 1) * (HEIGHT_KNEE + span * Math.tanh((av - HEIGHT_KNEE) / span));
        }
        curr[idx] = v;
      }
    }

    src.elapsed += WAVE_STEP_SEC;
    if (src.elapsed < src.duration) {
      sources[keep++] = src;
    }
  }
  sources.length = keep;
}

export function stepWaveField(field: WaveField, dtSec: number): number {
  const safeDt = clamp(finiteOr(dtSec, 1 / 60), 0.001, MAX_ADVANCE_SEC);
  field.carrySec += safeDt;

  const { cols, rows, curr, velocity, speedSq, damping, glow } = field;
  const invW2 = 1 / (field.cellWidthPx * field.cellWidthPx);
  const invH2 = 1 / (field.cellHeightPx * field.cellHeightPx);
  const loadDecay = Math.exp(-WAVE_STEP_SEC / 0.9);
  const wakeDecay = Math.exp(-WAVE_STEP_SEC / 0.2);
  const decayMul = 1 - 0.35 * WAVE_STEP_SEC;

  let peakWave = 0;
  let substeps = 0;
  while (field.carrySec >= WAVE_STEP_SEC && substeps < 32) {
    field.carrySec -= WAVE_STEP_SEC;
    substeps += 1;
    peakWave = 0;

    if (field.actMinC <= field.actMaxC && field.actMinR <= field.actMaxR) {
      const r0 = Math.max(0, field.actMinR - 1);
      const r1 = Math.min(rows - 1, field.actMaxR + 1);
      const c0 = Math.max(0, field.actMinC - 1);
      const c1 = Math.min(cols - 1, field.actMaxC + 1);

      for (let r = r0; r <= r1; r += 1) {
        const base = r * cols;
        const hasUp = r > 0;
        const hasDown = r < rows - 1;
        for (let c = c0; c <= c1; c += 1) {
          const idx = base + c;
          const here = curr[idx];
          const left = c > 0 ? curr[idx - 1] : here;
          const right = c < cols - 1 ? curr[idx + 1] : here;
          const up = hasUp ? curr[idx - cols] : here;
          const down = hasDown ? curr[idx + cols] : here;
          const laplacian = (left + right - 2 * here) * invW2 + (up + down - 2 * here) * invH2;
          velocity[idx] += (speedSq[idx] * laplacian - damping[idx] * velocity[idx]) * WAVE_STEP_SEC;
        }
      }

      let nC0 = cols;
      let nC1 = -1;
      let nR0 = rows;
      let nR1 = -1;

      for (let r = r0; r <= r1; r += 1) {
        const base = r * cols;
        for (let c = c0; c <= c1; c += 1) {
          const idx = base + c;
          const vel = velocity[idx];
          const h = (curr[idx] + vel * WAVE_STEP_SEC) * decayMul;
          const ah = Math.abs(h);
          const av = Math.abs(vel);
          if (ah > peakWave) peakWave = ah;
          if (ah > 1e-5 || av > 5e-5) {
            curr[idx] = h;
            if (c < nC0) nC0 = c;
            if (c > nC1) nC1 = c;
            if (r < nR0) nR0 = r;
            if (r > nR1) nR1 = r;
          } else if (h !== 0 || vel !== 0) {
            curr[idx] = 0;
            velocity[idx] = 0;
          }
        }
      }

      field.actMinC = nC0;
      field.actMaxC = nC1;
      field.actMinR = nR0;
      field.actMaxR = nR1;
    }

    driveSources(field);
    field.load *= loadDecay;
    field.wakeLoad *= wakeDecay;

    const moving = field.sources.length > 0 || peakWave > REST_HEIGHT;
    if (!moving) {
      if (field.actMinC <= field.actMaxC && field.actMinR <= field.actMaxR) {
        for (let r = field.actMinR; r <= field.actMaxR; r += 1) {
          const start = r * cols + field.actMinC;
          const end = r * cols + field.actMaxC + 1;
          curr.fill(0, start, end);
          velocity.fill(0, start, end);
        }
      } else {
        curr.fill(0);
        velocity.fill(0);
      }
      speedSq.fill(0);
      field.load = 0;
      field.wakeLoad = 0;
      field.basePrimed = false;
      field.actMinC = cols;
      field.actMaxC = -1;
      field.actMinR = rows;
      field.actMaxR = -1;
    }
  }

  // 1.2 秒残光バッファの更新
  const glowDecay = Math.exp(-safeDt / ASCII_GLOW_DECAY_SEC);
  let peakGlow = 0;
  const total = cols * rows;
  for (let i = 0; i < total; i += 1) {
    const h = curr[i];
    const strength = h === 0 ? 0 : Math.tanh(ASCII_WAVE_GAIN * Math.abs(h));
    const decayed = glow[i] * glowDecay;
    const shown = decayed > strength ? decayed : strength;
    const lit = shown < 0.01 ? 0 : shown;
    glow[i] = lit;
    if (lit > peakGlow) peakGlow = lit;
  }

  const energy = Math.max(peakWave, peakGlow, field.sources.length > 0 ? 0.5 : 0);
  field.energy = energy;
  return energy;
}

export function sampleWaveField(
  field: WaveField,
  nx: number,
  ny: number,
): { height: number; gradX: number; gradY: number } {
  const x = clamp(finiteOr(nx, 0.5), 0, 1) * (field.cols - 1);
  const y = clamp(finiteOr(ny, 0.5), 0, 1) * (field.rows - 1);
  const c0 = clamp(Math.floor(x), 0, field.cols - 2);
  const r0 = clamp(Math.floor(y), 0, field.rows - 2);
  const fx = x - c0;
  const fy = y - r0;
  const idx00 = r0 * field.cols + c0;
  const { curr } = field;

  const height =
    curr[idx00] * (1 - fx) * (1 - fy) +
    curr[idx00 + 1] * fx * (1 - fy) +
    curr[idx00 + field.cols] * (1 - fx) * fy +
    curr[idx00 + field.cols + 1] * fx * fy;

  const cPrev = Math.max(0, c0 - 1);
  const cNext = Math.min(field.cols - 1, c0 + 2);
  const rPrev = Math.max(0, r0 - 1);
  const rNext = Math.min(field.rows - 1, r0 + 2);
  const gradX = (curr[r0 * field.cols + cNext] - curr[r0 * field.cols + cPrev]) / (2 * field.cellWidthPx);
  const gradY = (curr[rNext * field.cols + c0] - curr[rPrev * field.cols + c0]) / (2 * field.cellHeightPx);

  return { height, gradX, gradY };
}

export interface PackGlyphCellsOptions {
  baseAlpha: number;
  baseOpacityScale: number;
  idleMode: AsciiIdleMode;
  changeRate: number;
  calmEnabled: boolean;
  calmRects: readonly CalmRect[];
  waveStrength: number;
}

// GPU の texelFetch(cells, ivec2(col, row), 0) 用 RGBA8 バッファを組み立てる
// R: 文字インデックス(0..61), G: 基準+波紋アルファ(0..255), B: waveMix(0..255), A: 3bit強度 + 5bit色相
export function packGlyphCellsRGBA(
  field: WaveField,
  timeSec: number,
  opts: PackGlyphCellsOptions,
  outBytes: Uint8Array,
): Uint8Array {
  const { cols, rows, curr, glow, patch, cellWidthPx, cellHeightPx } = field;
  const inv2CellW = 1 / (2 * cellWidthPx);
  const inv2CellH = 1 / (2 * cellHeightPx);
  const invCap = 1 / ASCII_WAVE_ALPHA_CAP;
  const bandScale = ASCII_PRISM_BANDS / TAU;
  const invPrismSpan = 1 / (1 - ASCII_PRISM_THRESHOLD);
  const baseIdleAlpha = opts.idleMode === 'wake-only' ? 0 : opts.baseAlpha * opts.baseOpacityScale;
  const waveGainMul = clamp(finiteOr(opts.waveStrength, 1), 0, 2.5);
  const rects = opts.calmEnabled ? opts.calmRects : [];

  for (let r = 0; r < rows; r += 1) {
    const ny = (r + 0.5) / rows;
    const hasUp = r > 0;
    const hasDown = r < rows - 1;
    const rowBase = r * cols;

    for (let c = 0; c < cols; c += 1) {
      const idx = rowBase + c;
      const nx = (c + 0.5) / cols;
      const glyphIdx = pickAsciiGlyphIndex(c, r, timeSec, opts.changeRate);
      const calmMask = evaluateCalmFactor(nx, ny, rects);

      const h = curr[idx];
      const lit = glow[idx];
      let alpha = baseIdleAlpha;
      let waveMix = 0;
      let packedPrism = 0;

      if (lit > 0 || h !== 0) {
        const strength = Math.tanh(ASCII_WAVE_GAIN * Math.abs(h)) * waveGainMul;
        const effectiveLit = Math.min(1, lit * waveGainMul);
        const rawRatio = (patch[idx] * (effectiveLit * ASCII_GLOW_ALPHA + strength * ASCII_WAVE_ALPHA)) * invCap;
        alpha += ASCII_WAVE_ALPHA_CAP * Math.tanh(rawRatio);
        waveMix = Math.min(1, Math.max(strength * 1.15, effectiveLit * 0.42));

        const left = c > 0 ? curr[idx - 1] : h;
        const right = c < cols - 1 ? curr[idx + 1] : h;
        const up = hasUp ? curr[idx - cols] : h;
        const down = hasDown ? curr[idx + cols] : h;
        const gx = (right - left) * inv2CellW;
        const gy = (down - up) * inv2CellH;
        const slopeG = Math.hypot(gx, gy) * ASCII_PRISM_SLOPE_SCALE * waveGainMul;
        const crestG = strength * 0.78;
        const g = Math.max(slopeG, crestG);

        if (g > ASCII_PRISM_THRESHOLD) {
          const amt = smoothstep01((g - ASCII_PRISM_THRESHOLD) * invPrismSpan);
          const level = Math.round(amt * ASCII_PRISM_LEVELS);
          if (level > 0) {
            let hue = Math.atan2(gy, gx + 1e-6) * bandScale + Math.tanh(h * 2.4) * 0.3;
            hue -= Math.floor(hue);
            packedPrism = (level << 5) | (Math.floor(hue * ASCII_HUE_LEVELS) & 31);
          }
        }
      }

      alpha = clamp(alpha * calmMask, 0, 1);
      const outAt = idx * 4;
      outBytes[outAt] = glyphIdx;
      outBytes[outAt + 1] = alpha < 0.001 ? 0 : Math.min(255, Math.round(alpha * 255));
      outBytes[outAt + 2] = waveMix > 0 ? Math.max(1, Math.min(255, Math.round(waveMix * 255))) : 0;
      outBytes[outAt + 3] = packedPrism;
    }
  }
  return outBytes;
}

export function packWaveFieldRGBA(field: WaveField, outUint8: Uint8Array): Uint8Array {
  const { cols, rows, curr } = field;
  for (let r = 0; r < rows; r += 1) {
    const rUp = Math.max(0, r - 1);
    const rDown = Math.min(rows - 1, r + 1);
    for (let c = 0; c < cols; c += 1) {
      const cLeft = Math.max(0, c - 1);
      const cRight = Math.min(cols - 1, c + 1);
      const idx = r * cols + c;
      const h = curr[idx];
      const gx = (curr[r * cols + cRight] - curr[r * cols + cLeft]) * 0.65;
      const gy = (curr[rDown * cols + c] - curr[rUp * cols + c]) * 0.65;
      const energy = clamp(Math.abs(h) * 0.9 + Math.hypot(gx, gy) * 1.15, 0, 1);

      const outIdx = idx * 4;
      outUint8[outIdx] = Math.round(clamp(h * 0.5 + 0.5, 0, 1) * 255);
      outUint8[outIdx + 1] = Math.round(clamp(gx * 0.5 + 0.5, 0, 1) * 255);
      outUint8[outIdx + 2] = Math.round(clamp(gy * 0.5 + 0.5, 0, 1) * 255);
      outUint8[outIdx + 3] = Math.round(energy * 255);
    }
  }
  return outUint8;
}

// ===== 5. Skimmer（水切り軌跡）＆オーラ（750ms維持＋450ms減衰）＆0fps 休眠 =====
export interface SkimmerImpulse {
  nx: number;
  ny: number;
  speedNorm: number;
}

export function computeSkimmerImpulses(
  fromPx: { x: number; y: number },
  toPx: { x: number; y: number },
  viewportWidth: number,
  viewportHeight: number,
  dtSec: number,
): SkimmerImpulse[] {
  const w = finiteOr(viewportWidth, 0);
  const h = finiteOr(viewportHeight, 0);
  const dt = finiteOr(dtSec, 0);
  if (w <= 0 || h <= 0 || dt <= 0) return [];
  if (!Number.isFinite(fromPx.x) || !Number.isFinite(fromPx.y) || !Number.isFinite(toPx.x) || !Number.isFinite(toPx.y)) {
    return [];
  }

  const dist = Math.hypot(toPx.x - fromPx.x, toPx.y - fromPx.y);
  const speed = dist / Math.max(dt, 0.004);
  if (speed < ASCII_SKIMMER_MIN_SPEED_PX_PER_SEC || dist < 4) return [];

  const count = Math.min(ASCII_SKIMMER_MAX_IMPULSES, Math.max(1, Math.floor(dist / ASCII_SKIMMER_STEP_PX) || 1));
  const speedNorm = clamp((speed - ASCII_SKIMMER_MIN_SPEED_PX_PER_SEC) / 1800, 0.05, 1);

  const impulses: SkimmerImpulse[] = [];
  for (let i = 1; i <= count; i += 1) {
    const t = i / count;
    const px = fromPx.x + (toPx.x - fromPx.x) * t;
    const py = fromPx.y + (toPx.y - fromPx.y) * t;
    impulses.push({
      nx: clamp(px / w, 0, 1),
      ny: clamp(py / h, 0, 1),
      speedNorm,
    });
  }
  return impulses;
}

// 操作停止から 750ms は強度 1.0 を保ち，残り 450ms（計 1.2s）で滑らかに 0 へ消える
export function getAuraOpacity(
  nowMs: number,
  lastPointerMs: number,
  fadeMs: number = ASCII_AURA_FADE_MS,
): number {
  if (!Number.isFinite(nowMs) || !Number.isFinite(lastPointerMs)) return 0;
  const elapsed = nowMs - lastPointerMs;
  if (elapsed <= 0) return 1;
  const totalFade = Math.max(1, finiteOr(fadeMs, ASCII_AURA_FADE_MS));
  if (elapsed >= totalFade) return 0;
  const holdMs = totalFade * (ASCII_AURA_HOLD_MS / ASCII_AURA_FADE_MS);
  if (elapsed <= holdMs) return 1;
  const u = (totalFade - elapsed) / Math.max(1, totalFade - holdMs);
  return u * u * (3 - 2 * u);
}

export function isAsciiRippleAsleep(state: {
  idleMode: AsciiIdleMode;
  waveEnergy: number;
  auraOpacity: number;
  reducedMotion: boolean;
}): boolean {
  if (state.reducedMotion) return true;
  if (state.idleMode === 'wake-only') {
    return state.waveEnergy < ASCII_WAVE_SLEEP_EPSILON && state.auraOpacity <= 0.001;
  }
  return false;
}

// ===== 6. 色変換・プリズム補間 =====
export function getAsciiTheme(id: AsciiThemeId): AsciiThemeSpec {
  return ASCII_THEMES[id] ?? ASCII_THEMES['portfolio-dark'];
}

export function getAsciiAccentColors(
  accent: AsciiAccentId,
  isDark: boolean,
): readonly [string, string, string, string] {
  const spec = ASCII_ACCENTS[accent] ?? ASCII_ACCENTS.world;
  return isDark ? spec.darkColors : spec.lightColors;
}

export function hexToRgb01(hex: string): [number, number, number] {
  const clean = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return [1, 1, 1];
  const value = Number.parseInt(clean, 16);
  return [
    ((value >> 16) & 255) / 255,
    ((value >> 8) & 255) / 255,
    (value & 255) / 255,
  ];
}

export function samplePrismColor(
  accent: AsciiAccentId,
  isDark: boolean,
  phase01: number,
): [number, number, number] {
  const colors = getAsciiAccentColors(accent, isDark);
  const p = (((finiteOr(phase01, 0) % 1) + 1) % 1) * colors.length;
  const i0 = Math.floor(p) % colors.length;
  const i1 = (i0 + 1) % colors.length;
  const t = p - Math.floor(p);
  const s = t * t * (3 - 2 * t);
  const c0 = hexToRgb01(colors[i0]);
  const c1 = hexToRgb01(colors[i1]);
  return [
    c0[0] + (c1[0] - c0[0]) * s,
    c0[1] + (c1[1] - c0[1]) * s,
    c0[2] + (c1[2] - c0[2]) * s,
  ];
}
