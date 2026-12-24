/**
 * Procedural 3D abyssal jellyfish bloom & optical ASCII photon engine.
 *
 * Models 9 independent, depth-layered jellyfish across three perspective tiers
 * (2 foreground heroes, 3 midground swimmers, 4 deep-background silhouettes),
 * complete with non-mushroom shallow scalloped bells, 4 separated billowing lacy
 * oral arms, wake-following gossamer tentacles, irregular heartbeat rhythms,
 * 3D wandering & separation steering, spectrally absorbed underwater optics,
 * and cascading distance-delayed bioluminescent comb waves.
 */

export type RgbTuple = readonly [number, number, number];
export type JellyfishTier = 'hero' | 'mid' | 'deep';

// Deep-sea gradient & spectral palette constants matching abyssal optical model
export const BG_TOP: RgbTuple = [3, 9, 21];
export const BG_BOT: RgbTuple = [0, 2, 6];
export const BLUE: RgbTuple = [0.2, 0.58, 1.0];
export const CYAN: RgbTuple = [0.3, 0.86, 1.0];
export const GREEN: RgbTuple = [0.42, 1.0, 0.55];
export const CLEAR: RgbTuple = [0.62, 0.74, 0.95];
export const FRILL: RgbTuple = [0.95, 0.86, 0.92];
export const MASS: RgbTuple = [1.0, 0.72, 0.78];
export const GUT: RgbTuple = [0.8, 0.12, 0.32];
export const AMB: RgbTuple = [0.02, 0.03, 0.05];
export const ABSORB: RgbTuple = [1 / 900, 1 / 2600, 1 / 6000];
export const HAZE_MAX = 128.0;
export const HAZE_K = 50.0;

export const JELLY_COUNT = 9;
export const TENTACLE_COUNT = 160;
export const DENSITY_RAMP = ' .·:`~-=+*x#%@';
export const WAKE_LEN = 32;
export const WAKE_SAMPLE_DT = 0.065;

const TWO_PI = Math.PI * 2;
const CAM_DIST = 4.0;
const SNOW_COUNT = 220;

export interface WakeSample {
  posX: number;
  posY: number;
  posZ: number;
  yaw: number;
  pitch: number;
  roll: number;
  phase: number;
  time: number;
}

export interface JellyfishAgent {
  id: number;
  tier: JellyfishTier;
  scale: number;
  yHome: number;
  zHome: number;
  posX: number;
  posY: number;
  posZ: number;
  velX: number;
  velY: number;
  velZ: number;
  yaw: number;
  pitch: number;
  roll: number;
  targetYaw: number;
  targetPitch: number;
  targetRoll: number;
  wanderTimer: number;
  wanderFreqX: number;
  wanderFreqY: number;
  wanderPhase: number;
  beatPhase: number;
  beatDuration: number;
  beatRestDuration: number;
  lastBeatDuration: number;
  beatCount: number;
  pulsePhase: number;
  bellCompression: number;
  tintShift: number;
  alarmStartSec: number;
  combPhase: number;
  bellRows: number;
  bellCols: number;
  canalCount: number;
  armRows: number;
  armCols: number;
  tentacleCount: number;
  tentacleSteps: number;
  armPhis: Float32Array;
  armWobbles: Float32Array;
  tentaclePhi: Float32Array;
  tentacleLen: Float32Array;
  tentacleFreq: Float32Array;
  tentacleAmp: Float32Array;
  tentaclePhase: Float32Array;
  tentacleDrift: Float32Array;
  wake: WakeSample[];
  wakeHead: number;
  wakeAccumSec: number;
}

export interface SnowParticle {
  x: number;
  y: number;
  z: number;
  phase: number;
  speed: number;
  drift: number;
  lum: number;
}

export interface JellyfishSim {
  timeSec: number;
  aspectRatio: number;
  worldHalfW: number;
  worldHalfH: number;
  beats: number;
  totalTentacles: number;
  nextAutoFlashSec: number;
  currentPhaseX: number;
  currentPhaseY: number;
  jellies: JellyfishAgent[];
  snow: SnowParticle[];
  rngState: number;
}

export interface JellyfishGrid {
  cols: number;
  rows: number;
  accR: Float32Array;
  accG: Float32Array;
  accB: Float32Array;
  filMax: Float32Array;
  dirX: Float32Array;
  dirY: Float32Array;
  lumBuf: Float32Array;
  hazeR: Uint8ClampedArray;
  hazeG: Uint8ClampedArray;
  hazeB: Uint8ClampedArray;
  outR: Uint8ClampedArray;
  outG: Uint8ClampedArray;
  outB: Uint8ClampedArray;
  rgbOut: Uint8ClampedArray;
  glyphs: string[];
  charOut: string[];
}

export interface JellyfishStepInput {
  pointerX?: number | null;
  pointerY?: number | null;
  aspectRatio?: number;
}

export interface JellyfishRenderOptions {
  cellAspect?: number;
  visualCenterYFrac?: number;
}

export interface JellyfishTelemetry {
  elapsedSec: number;
  depthM: number;
  tempC: number;
  bellDiameterM: number;
  jellies: number;
  beats: number;
  tentacles: number;
  lightRaw: number;
  lightFormatted: string;
}

export interface Basis3 {
  rx: number;
  ry: number;
  rz: number;
  ux: number;
  uy: number;
  uz: number;
  fx: number;
  fy: number;
  fz: number;
}

interface TierSpec {
  tier: JellyfishTier;
  count: number;
  scaleMin: number;
  scaleMax: number;
  zMin: number;
  zMax: number;
  tentacleCount: number;
  bellRows: number;
  bellCols: number;
  canalCount: number;
  armRows: number;
  armCols: number;
  tentacleSteps: number;
}

const TIER_SPECS: readonly TierSpec[] = [
  {
    tier: 'hero',
    count: 2,
    scaleMin: 0.68,
    scaleMax: 0.84,
    zMin: 0.15,
    zMax: 0.65,
    tentacleCount: 72,
    bellRows: 40,
    bellCols: 64,
    canalCount: 12,
    armRows: 56,
    armCols: 7,
    tentacleSteps: 36,
  },
  {
    tier: 'mid',
    count: 3,
    scaleMin: 0.44,
    scaleMax: 0.6,
    zMin: -0.75,
    zMax: 0.05,
    tentacleCount: 44,
    bellRows: 28,
    bellCols: 46,
    canalCount: 8,
    armRows: 40,
    armCols: 5,
    tentacleSteps: 26,
  },
  {
    tier: 'deep',
    count: 4,
    scaleMin: 0.24,
    scaleMax: 0.38,
    zMin: -2.15,
    zMax: -0.95,
    tentacleCount: 24,
    bellRows: 20,
    bellCols: 32,
    canalCount: 6,
    armRows: 26,
    armCols: 4,
    tentacleSteps: 18,
  },
];

function clampRange(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function wrapAngle(a: number): number {
  let x = (a + Math.PI) % TWO_PI;
  if (x < 0) x += TWO_PI;
  return x - Math.PI;
}

function angleDiff(target: number, current: number): number {
  return wrapAngle(target - current);
}

function nextUint32Seed(): number {
  const g = globalThis as typeof globalThis & { crypto?: { getRandomValues?: (arr: Uint32Array) => Uint32Array } };
  if (g.crypto && typeof g.crypto.getRandomValues === 'function') {
    const arr = new Uint32Array(1);
    g.crypto.getRandomValues(arr);
    return arr[0] >>> 0;
  }
  return ((Math.random() * 0xffffffff) ^ Date.now()) >>> 0;
}

/** Deterministic mulberry32 step mutating `sim.rngState`. */
function simRand(sim: JellyfishSim): number {
  let t = (sim.rngState = (sim.rngState + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function simRange(sim: JellyfishSim, lo: number, hi: number): number {
  return lo + (hi - lo) * simRand(sim);
}

/** Pick irregular pelagic beat cycle (occasional quick double-pulse + long glide). */
function pickBeatTiming(sim: JellyfishSim): { activeDur: number; restDur: number } {
  const isDoublePulse = simRand(sim) < 0.25;
  if (isDoublePulse) {
    return {
      activeDur: simRange(sim, 0.95, 1.3),
      restDur: simRange(sim, 0.12, 0.36),
    };
  }
  return {
    activeDur: simRange(sim, 1.45, 4.6),
    restDur: simRange(sim, 0.25, 1.15),
  };
}

/**
 * Orthonormal local basis from Euler yaw (around Z-up world Y?), wait:
 * World convention: +X right, +Y up, +Z toward camera.
 * At yaw = 0, pitch = 0, roll = 0: jelly bell crown points along +Y, tentacles trail -Y.
 */
export function buildBasis(yaw: number, pitch: number, roll: number): Basis3 {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const cr = Math.cos(roll);
  const sr = Math.sin(roll);

  // Start with crown vector up = (0, 1, 0), right = (1, 0, 0), fwd = (0, 0, 1)
  // Apply pitch around X (tilts crown toward/away from camera), roll around Z (bank left/right), yaw around Y (spin).
  // First roll in XY plane:
  const r0x = cr;
  const r0y = sr;
  const u0x = -sr;
  const u0y = cr;

  // Pitch around local X axis rotates u0 and fwd=(0,0,1) in YZ plane:
  const u1x = u0x;
  const u1y = u0y * cp;
  const u1z = u0y * sp;

  const f1x = 0;
  const f1y = -sp;
  const f1z = cp;

  // Notice u0 has no Z so r0 stays (r0x, r0y, 0); orthogonalize pitch cleanly using standard Z-X-Y matrix:
  // Actually compose roll (Z) then pitch (X) then yaw (Y) for standard Euler R_y(yaw) * R_x(pitch) * R_z(roll):
  // Let column 0 = right, column 1 = up (bell axis), column 2 = fwd.
  const rxP = r0x;
  const ryP = r0y * cp;
  const rzP = r0y * sp;

  const ux = u1x * cy + u1z * sy;
  const uy = u1y;
  const uz = -u1x * sy + u1z * cy;

  const rx = rxP * cy + rzP * sy;
  const ry = ryP;
  const rz = -rxP * sy + rzP * cy;

  const fx = f1x * cy + f1z * sy;
  const fy = f1y;
  const fz = -f1x * sy + f1z * cy;

  return { rx, ry, rz, ux, uy, uz, fx, fy, fz };
}

/** Smooth bioluminescent comb-wave and radial surge evaluator. */
export function evalAlarm(timeSec: number, alarmStartSec: number, normCoord: number, combOffset: number): number {
  const dt = timeSec - alarmStartSec;
  if (dt < 0 || dt > 4.6) return 0;
  const env = Math.sin(clampRange(dt / 4.6, 0, 1) * Math.PI);
  const waveCenter = dt * 1.15 - 0.15;
  const wave = Math.exp(-Math.pow((normCoord - waveCenter) * 3.1, 2));
  const shimmer = 0.5 + 0.5 * Math.sin(normCoord * 18.0 - dt * 11.0 + combOffset);
  return clampRange(env * (0.35 + 0.85 * wave) * (0.65 + 0.35 * shimmer), 0, 1.35);
}

/** Formats photon flux rate as scientific notation string e.g. `4.8e+11`. */
export function formatPhotonsPerSec(val: number): string {
  if (!Number.isFinite(val) || val <= 0) return '0.0e+00';
  return val.toExponential(1);
}

/**
 * Selects dense ASCII glyph by luminance and filament orientation.
 * Filaments (`filRatio > 0.35`) resolve into directional strokes `|`, `/`, `\`, `:`, `.`.
 */
export function selectGlyph(lum: number, filRatio: number, dx: number, dy: number): string {
  if (!Number.isFinite(lum) || lum < 0.032) return ' ';
  if (filRatio > 0.36 && lum < 0.72) {
    const mag = Math.hypot(dx, dy);
    if (mag > 1e-4) {
      const adx = Math.abs(dx);
      const ady = Math.abs(dy);
      if (lum < 0.085) return '.';
      if (lum < 0.15) return ':';
      if (ady > adx * 1.85) return '|';
      if (adx > ady * 1.65) return '~';
      return dx * dy >= 0 ? '/' : '\\';
    }
  }
  const norm = clampRange((lum - 0.03) / 0.94, 0, 1);
  const idx = clampRange(Math.round(Math.pow(norm, 0.86) * (DENSITY_RAMP.length - 1)), 1, DENSITY_RAMP.length - 1);
  return DENSITY_RAMP.charAt(idx);
}

export function createJellyfishGrid(cols: number, rows: number): JellyfishGrid {
  const safeCols = Math.max(8, Math.floor(cols));
  const safeRows = Math.max(8, Math.floor(rows));
  const len = safeCols * safeRows;
  const charOut = new Array<string>(len).fill(' ');
  return {
    cols: safeCols,
    rows: safeRows,
    accR: new Float32Array(len),
    accG: new Float32Array(len),
    accB: new Float32Array(len),
    filMax: new Float32Array(len),
    dirX: new Float32Array(len),
    dirY: new Float32Array(len),
    lumBuf: new Float32Array(len),
    hazeR: new Uint8ClampedArray(len),
    hazeG: new Uint8ClampedArray(len),
    hazeB: new Uint8ClampedArray(len),
    outR: new Uint8ClampedArray(len),
    outG: new Uint8ClampedArray(len),
    outB: new Uint8ClampedArray(len),
    rgbOut: new Uint8ClampedArray(len * 3),
    glyphs: charOut,
    charOut,
  };
}

function computeWorldBounds(aspectRatio: number): { worldHalfW: number; worldHalfH: number } {
  const ar = Number.isFinite(aspectRatio) && aspectRatio > 0.25 ? aspectRatio : 16 / 10;
  return {
    worldHalfW: clampRange(ar * 2.85, 1.35, 7.6),
    worldHalfH: 2.38,
  };
}

function initAgentWake(
  wake: WakeSample[],
  posX: number,
  posY: number,
  posZ: number,
  yaw: number,
  pitch: number,
  roll: number,
  scale: number,
  initSpeed: number,
  baseArmOffset: number,
  basis: Basis3,
  sim: JellyfishSim,
): void {
  for (let i = 0; i < WAKE_LEN; i++) {
    const dtBack = (WAKE_LEN - 1 - i) * WAKE_SAMPLE_DT;
    const curveWiggle = Math.sin(dtBack * 1.4 + baseArmOffset) * 0.05 * dtBack * scale;
    wake[i] = {
      posX: posX - basis.ux * initSpeed * dtBack + basis.rx * curveWiggle,
      posY: posY - basis.uy * initSpeed * dtBack + 0.02 * dtBack,
      posZ: posZ - basis.uz * initSpeed * dtBack,
      yaw,
      pitch,
      roll,
      phase: simRange(sim, 0, 1),
      time: -dtBack,
    };
  }
}

function createAgentForTier(
  sim: JellyfishSim,
  id: number,
  spec: TierSpec,
  xSlotCenter: number,
  xSlotSpread: number,
  yAnchor?: number,
  ySpread?: number,
): JellyfishAgent {
  const scale = simRange(sim, spec.scaleMin, spec.scaleMax);
  const zHome = simRange(sim, spec.zMin, spec.zMax);
  const depthScale = (CAM_DIST - zHome) / CAM_DIST;

  const posX = clampRange(xSlotCenter + simRange(sim, -xSlotSpread, xSlotSpread), -sim.worldHalfW * 1.12 * depthScale, sim.worldHalfW * 1.12 * depthScale);
  const rawY = yAnchor !== undefined && ySpread !== undefined
    ? yAnchor + simRange(sim, -ySpread, ySpread)
    : simRange(sim, -sim.worldHalfH * 0.85 * depthScale, sim.worldHalfH * 0.92 * depthScale);
  const posY = clampRange(rawY, -sim.worldHalfH * 0.85 * depthScale, sim.worldHalfH * 0.92 * depthScale);
  const posZ = zHome;

  const yaw = simRange(sim, -Math.PI, Math.PI);
  const pitch = simRange(sim, -0.45, 0.35);
  const roll = simRange(sim, -0.52, 0.52);
  const timing = pickBeatTiming(sim);

  // 4 distinct oral arm base azimuths spaced by 90 deg + subtle organic twist
  const baseArmOffset = simRange(sim, 0, TWO_PI);
  const armPhis = new Float32Array(4);
  const armWobbles = new Float32Array(4);
  for (let k = 0; k < 4; k++) {
    armPhis[k] = baseArmOffset + (k * Math.PI) / 2 + simRange(sim, -0.14, 0.14);
    armWobbles[k] = simRange(sim, 0, TWO_PI);
  }

  // Marginal tentacles distributed around bell margin with per-strand variation
  const nTent = spec.tentacleCount;
  const tentaclePhi = new Float32Array(nTent);
  const tentacleLen = new Float32Array(nTent);
  const tentacleFreq = new Float32Array(nTent);
  const tentacleAmp = new Float32Array(nTent);
  const tentaclePhase = new Float32Array(nTent);
  const tentacleDrift = new Float32Array(nTent);
  for (let t = 0; t < nTent; t++) {
    tentaclePhi[t] = (t / nTent) * TWO_PI + simRange(sim, -0.04, 0.04);
    const tierMaxLen = spec.tier === 'hero' ? 3.1 : spec.tier === 'mid' ? 2.5 : 1.95;
    tentacleLen[t] = simRange(sim, tierMaxLen * 0.58, tierMaxLen);
    tentacleFreq[t] = simRange(sim, 2.2, 4.4);
    tentacleAmp[t] = simRange(sim, 0.1, 0.28);
    tentaclePhase[t] = simRange(sim, 0, TWO_PI);
    tentacleDrift[t] = simRange(sim, -0.14, 0.14);
  }

  const basis = buildBasis(yaw, pitch, roll);
  const wake: WakeSample[] = new Array<WakeSample>(WAKE_LEN);
  const initSpeed = 0.28 * scale;
  initAgentWake(wake, posX, posY, posZ, yaw, pitch, roll, scale, initSpeed, baseArmOffset, basis, sim);

  return {
    id,
    tier: spec.tier,
    scale,
    yHome: posY,
    zHome,
    posX,
    posY,
    posZ,
    velX: basis.ux * initSpeed,
    velY: basis.uy * initSpeed,
    velZ: basis.uz * initSpeed,
    yaw,
    pitch,
    roll,
    targetYaw: wrapAngle(yaw + simRange(sim, -0.6, 0.6)),
    targetPitch: clampRange(pitch + simRange(sim, -0.25, 0.25), -0.68, 0.58),
    targetRoll: clampRange(roll + simRange(sim, -0.35, 0.35), -0.58, 0.58),
    wanderTimer: simRange(sim, 0.5, 4.2),
    wanderFreqX: simRange(sim, 0.22, 0.52),
    wanderFreqY: simRange(sim, 0.18, 0.44),
    wanderPhase: simRange(sim, 0, TWO_PI),
    beatPhase: simRand(sim),
    beatDuration: timing.activeDur,
    beatRestDuration: timing.restDur,
    lastBeatDuration: timing.activeDur,
    beatCount: 0,
    pulsePhase: 0,
    bellCompression: 0,
    tintShift: simRange(sim, -0.15, 0.2),
    alarmStartSec: -100,
    combPhase: simRange(sim, 0, TWO_PI),
    bellRows: spec.bellRows,
    bellCols: spec.bellCols,
    canalCount: spec.canalCount,
    armRows: spec.armRows,
    armCols: spec.armCols,
    tentacleCount: nTent,
    tentacleSteps: spec.tentacleSteps,
    armPhis,
    armWobbles,
    tentaclePhi,
    tentacleLen,
    tentacleFreq,
    tentacleAmp,
    tentaclePhase,
    tentacleDrift,
    wake,
    wakeHead: WAKE_LEN - 1,
    wakeAccumSec: 0,
  };
}

/**
 * Creates a 9-jellyfish abyssal bloom simulation.
 * Pass a numeric `seed` for reproducible tests; omit for true per-visit crypto entropy.
 */
export function createJellyfishSim(seed?: number): JellyfishSim {
  const aspectRatio = 16 / 10;
  const { worldHalfW, worldHalfH } = computeWorldBounds(aspectRatio);
  const sim: JellyfishSim = {
    timeSec: 0,
    aspectRatio,
    worldHalfW,
    worldHalfH,
    beats: 0,
    totalTentacles: 0,
    nextAutoFlashSec: 4.5,
    currentPhaseX: 0,
    currentPhaseY: 0,
    jellies: [],
    snow: [],
    rngState: seed !== undefined ? seed >>> 0 : nextUint32Seed(),
  };

  sim.nextAutoFlashSec = simRange(sim, 3.8, 9.5);
  sim.currentPhaseX = simRange(sim, 0, TWO_PI);
  sim.currentPhaseY = simRange(sim, 0, TWO_PI);

  // Build stratified horizontal anchors so all 9 jellies inhabit left, center, and right of PC widescreen
  const heroSwap = simRand(sim) < 0.5;
  const heroAnchors = heroSwap ? [worldHalfW * 0.42, -worldHalfW * 0.42] : [-worldHalfW * 0.42, worldHalfW * 0.42];
  const midAnchors = [-worldHalfW * 0.72, 0.0, worldHalfW * 0.72];
  const deepAnchors = [-worldHalfW * 0.92, -worldHalfW * 0.31, worldHalfW * 0.31, worldHalfW * 0.92];

  const midYAnchors = [-worldHalfH * 0.56, 0.12, worldHalfH * 0.62];
  const deepYAnchors = [-worldHalfH * 0.72, -0.18, 0.25, worldHalfH * 0.78];
  const heroFlipY = simRand(sim) < 0.5;
  const heroYAnchors = heroFlipY ? [0.52, -0.38] : [-0.38, 0.52];

  // Shuffle midground & deep anchor lists independently for varied compositions per reload
  for (let i = midAnchors.length - 1; i > 0; i--) {
    const j = Math.floor(simRand(sim) * (i + 1));
    const tmp = midAnchors[i];
    midAnchors[i] = midAnchors[j];
    midAnchors[j] = tmp;
    const ty = midYAnchors[i];
    midYAnchors[i] = midYAnchors[j];
    midYAnchors[j] = ty;
  }
  for (let i = deepAnchors.length - 1; i > 0; i--) {
    const j = Math.floor(simRand(sim) * (i + 1));
    const tmp = deepAnchors[i];
    deepAnchors[i] = deepAnchors[j];
    deepAnchors[j] = tmp;
    const ty = deepYAnchors[i];
    deepYAnchors[i] = deepYAnchors[j];
    deepYAnchors[j] = ty;
  }

  let nextId = 0;
  for (const spec of TIER_SPECS) {
    const anchors = spec.tier === 'hero' ? heroAnchors : spec.tier === 'mid' ? midAnchors : deepAnchors;
    const yAnchors = spec.tier === 'hero' ? heroYAnchors : spec.tier === 'mid' ? midYAnchors : deepYAnchors;
    const spread = spec.tier === 'hero' ? worldHalfW * 0.18 : worldHalfW * 0.22;
    const ySpread = spec.tier === 'hero' ? 0.28 : 0.36;
    for (let k = 0; k < spec.count; k++) {
      const agent = createAgentForTier(sim, nextId++, spec, anchors[k], spread, yAnchors[k], ySpread);
      sim.jellies.push(agent);
      sim.totalTentacles += agent.tentacleCount;
    }
  }

  // 6-iteration initial 2D projected separation relaxation so no jellies start overlapped on screen
  for (let iter = 0; iter < 6; iter++) {
    for (let a = 0; a < sim.jellies.length; a++) {
      const ja = sim.jellies[a];
      const dzA = CAM_DIST - ja.posZ;
      const sxA = ja.posX / dzA;
      const syA = ja.posY / dzA;
      const rA = ja.scale / dzA;
      for (let b = a + 1; b < sim.jellies.length; b++) {
        const jb = sim.jellies[b];
        const dzB = CAM_DIST - jb.posZ;
        const sxB = jb.posX / dzB;
        const syB = jb.posY / dzB;
        const rB = jb.scale / dzB;
        const dx = sxA - sxB;
        const dy = syA - syB;
        const dist = Math.hypot(dx, dy);
        const minSep = (rA + rB) * 1.45;
        if (dist < minSep) {
          const push = (minSep - dist) * 0.45;
          const nx = dist > 1e-4 ? dx / dist : Math.cos(a * 1.9 + b);
          const ny = dist > 1e-4 ? dy / dist : Math.sin(a * 1.9 + b);
          ja.posX += nx * push * dzA;
          ja.posY += ny * push * dzA;
          jb.posX -= nx * push * dzB;
          jb.posY -= ny * push * dzB;
        }
      }
    }
  }

  // Re-anchor initial positions inside viewport bounds & re-seed wake trail from final relaxed positions
  for (const j of sim.jellies) {
    const depthScale = (CAM_DIST - j.zHome) / CAM_DIST;
    j.posX = clampRange(j.posX, -sim.worldHalfW * 1.05 * depthScale, sim.worldHalfW * 1.05 * depthScale);
    j.posY = clampRange(j.posY, -sim.worldHalfH * 0.85 * depthScale, sim.worldHalfH * 0.92 * depthScale);
    j.yHome = j.posY;
    const basis = buildBasis(j.yaw, j.pitch, j.roll);
    initAgentWake(j.wake, j.posX, j.posY, j.posZ, j.yaw, j.pitch, j.roll, j.scale, 0.28 * j.scale, j.armPhis[0], basis, sim);
  }

  // Marine snow particles spanning foreground to deep abyssal horizon
  for (let i = 0; i < SNOW_COUNT; i++) {
    sim.snow.push({
      x: simRange(sim, -worldHalfW * 1.45, worldHalfW * 1.45),
      y: simRange(sim, -worldHalfH * 1.5, worldHalfH * 1.5),
      z: simRange(sim, -2.5, 1.35),
      phase: simRange(sim, 0, TWO_PI),
      speed: simRange(sim, 0.04, 0.14),
      drift: simRange(sim, 0.15, 0.45),
      lum: simRange(sim, 0.06, 0.28),
    });
  }

  return sim;
}

/**
 * Triggers a bioluminescent ripple & hydrodynamic startle impulse centered at
 * normalized viewport coords `(normX, normY)` in `[0, 1]`, cascading by distance.
 */
export function triggerJellyfishImpulse(sim: JellyfishSim, normX = 0.5, normY = 0.5): void {
  const nx = clampRange(Number.isFinite(normX) ? normX : 0.5, 0, 1);
  const ny = clampRange(Number.isFinite(normY) ? normY : 0.5, 0, 1);

  const frustumHalfH = (0.5 * CAM_DIST) / 0.56;
  const frustumHalfW = frustumHalfH * sim.aspectRatio;
  const srcX = (nx - 0.5) * 2 * frustumHalfW;
  const srcY = (0.5 - ny) * 2 * frustumHalfH;

  for (const j of sim.jellies) {
    const dx = j.posX - srcX;
    const dy = j.posY - srcY;
    const dz = (j.posZ - 0.1) * 0.55;
    const dist = Math.hypot(dx, dy, dz);
    j.alarmStartSec = sim.timeSec + dist * 0.12 + simRange(sim, 0, 0.04);

    // Nearby jellies kick into a gentle evasive swim pulse
    const invDist = 1 / Math.max(0.65, dist);
    const kick = clampRange(0.42 * invDist, 0.06, 0.36);
    const len2 = Math.hypot(dx, dy) || 1;
    j.velX += (dx / len2) * kick;
    j.velY += ((dy / len2) * 0.5 + 0.6) * kick;

    if (j.beatPhase > 0.35) {
      const timing = pickBeatTiming(sim);
      j.beatPhase = 0;
      j.beatDuration = timing.activeDur;
      j.beatRestDuration = timing.restDur;
      j.lastBeatDuration = timing.activeDur;
      j.beatCount += 1;
      sim.beats += 1;
    }
  }
}

function advanceSingleSubstep(sim: JellyfishSim, dt: number, pointerWorldX: number | null, pointerWorldY: number | null): void {
  sim.timeSec += dt;

  // Spontaneous individual bioluminescence glow every ~3.8..9.5s
  if (sim.timeSec >= sim.nextAutoFlashSec && sim.jellies.length > 0) {
    const pickIdx = Math.floor(simRand(sim) * sim.jellies.length);
    const picked = sim.jellies[pickIdx];
    picked.alarmStartSec = sim.timeSec;
    sim.nextAutoFlashSec = sim.timeSec + simRange(sim, 3.8, 9.5);
  }

  // Ambient abyssal ocean drift (symmetrical vertically to prevent upward ceiling drift)
  const globalCurX = Math.sin(sim.timeSec * 0.17 + sim.currentPhaseX) * 0.09 + Math.cos(sim.timeSec * 0.07) * 0.04;
  const globalCurY = Math.cos(sim.timeSec * 0.13 + sim.currentPhaseY) * 0.035;

  // Pairwise soft 3D separation forces so bloom never merges awkwardly
  const count = sim.jellies.length;
  for (let a = 0; a < count; a++) {
    const ja = sim.jellies[a];
    for (let b = a + 1; b < count; b++) {
      const jb = sim.jellies[b];
      const dx = ja.posX - jb.posX;
      const dy = ja.posY - jb.posY;
      const dz = ja.posZ - jb.posZ;
      const dist = Math.hypot(dx, dy, dz);
      const minDist = (ja.scale + jb.scale) * 1.35;
      if (dist < minDist) {
        const push = ((minDist - dist) / minDist) * 1.55 * dt;
        const inv = dist > 1e-4 ? 1 / dist : 1;
        const nx = dist > 1e-4 ? dx * inv : Math.cos(a * 2.1 + sim.timeSec);
        const ny = dist > 1e-4 ? dy * inv : Math.sin(a * 2.1 + sim.timeSec);
        const nz = dist > 1e-4 ? dz * inv : 0.25;
        ja.velX += nx * push;
        ja.velY += ny * push;
        ja.velZ += nz * push * 0.4;
        jb.velX -= nx * push;
        jb.velY -= ny * push;
        jb.velZ -= nz * push * 0.4;
      }
    }
  }

  for (const j of sim.jellies) {
    // Advance irregular heartbeat phase
    const totalCycle = j.beatDuration + j.beatRestDuration;
    const prevPhase = j.beatPhase;
    j.beatPhase += dt / Math.max(0.4, totalCycle);
    if (j.beatPhase >= 1) {
      j.beatPhase -= Math.floor(j.beatPhase);
      j.lastBeatDuration = j.beatDuration;
      const nextTiming = pickBeatTiming(sim);
      j.beatDuration = nextTiming.activeDur;
      j.beatRestDuration = nextTiming.restDur;
      j.beatCount += 1;
      sim.beats += 1;
    } else if (prevPhase === 0 && sim.timeSec < 0.05) {
      // keep clean until first full beat
    }

    // Contraction curve: crisp power contraction stroke over u in [0, 0.34], graceful glide rest
    const activeFrac = j.beatDuration / Math.max(0.5, j.beatDuration + j.beatRestDuration);
    const strokePos = j.beatPhase / Math.max(0.25, activeFrac);
    let contraction = 0;
    let thrust = 0;
    if (strokePos < 1.0) {
      const s = strokePos;
      if (s < 0.34) {
        const p = s / 0.34;
        contraction = Math.sin(p * Math.PI * 0.5);
        thrust = Math.sin(p * Math.PI);
      } else {
        const r = (s - 0.34) / 0.66;
        contraction = Math.cos(r * Math.PI * 0.5);
        contraction = contraction * contraction;
        thrust = 0.14 * (1 - r);
      }
    }
    j.bellCompression = contraction;
    j.pulsePhase = contraction;

    const depthScale = (CAM_DIST - j.zHome) / CAM_DIST;
    const boundX = sim.worldHalfW * 0.92 * depthScale;
    const boundY = sim.worldHalfH * 0.88 * depthScale;

    // Wandering heading & boundary turn-back steering
    j.wanderTimer -= dt;
    if (j.wanderTimer <= 0) {
      j.wanderTimer = simRange(sim, 1.8, 5.2);
      j.targetYaw = wrapAngle(j.targetYaw + simRange(sim, -0.9, 0.9));
      j.targetPitch = clampRange(j.targetPitch + simRange(sim, -0.45, 0.45), -0.82, 0.72);
      j.targetRoll = clampRange(simRange(sim, -0.58, 0.58), -0.62, 0.62);
      j.yHome = simRange(sim, -boundY * 0.82, boundY * 0.82);
    }

    let steerX = Math.sin(sim.timeSec * j.wanderFreqX + j.wanderPhase) * 0.32;
    let steerY = Math.cos(sim.timeSec * j.wanderFreqY + j.wanderPhase * 1.3) * 0.24;

    if (j.posX > boundX * 0.72) steerX -= ((j.posX - boundX * 0.72) / Math.max(0.4, boundX * 0.28)) * 1.15;
    if (j.posX < -boundX * 0.72) steerX += ((-boundX * 0.72 - j.posX) / Math.max(0.4, boundX * 0.28)) * 1.15;
    if (j.posY > boundY * 0.72) steerY -= ((j.posY - boundY * 0.72) / Math.max(0.4, boundY * 0.28)) * 1.15;
    if (j.posY < -boundY * 0.72) steerY += ((-boundY * 0.72 - j.posY) / Math.max(0.4, boundY * 0.28)) * 1.15;

    // Soft hydrodynamic wake interaction when cursor moves near a jelly
    if (pointerWorldX !== null && pointerWorldY !== null) {
      const pxScale = depthScale;
      const pwx = pointerWorldX * pxScale;
      const pwy = pointerWorldY * pxScale;
      const dx = j.posX - pwx;
      const dy = j.posY - pwy;
      const distSq = dx * dx + dy * dy;
      const radius = 1.6 * j.scale + 0.55;
      if (distSq < radius * radius && distSq > 1e-5) {
        const d = Math.sqrt(distSq);
        const f = ((radius - d) / radius) * 0.52;
        steerX += (dx / d) * f;
        steerY += (dy / d) * f;
      }
    }

    // Bank into swim & wander direction organically
    const desiredRoll = clampRange(-steerX * 0.45 + Math.sin(sim.timeSec * 0.31 + j.id) * 0.14, -0.65, 0.65);
    const desiredPitch = clampRange(steerY * 0.28 + Math.cos(sim.timeSec * 0.27 + j.id * 1.7) * 0.18, -0.62, 0.52);
    j.targetRoll = lerp(j.targetRoll, desiredRoll, dt * 0.9);
    j.targetPitch = lerp(j.targetPitch, desiredPitch, dt * 0.9);

    j.yaw = wrapAngle(j.yaw + angleDiff(j.targetYaw, j.yaw) * clampRange(dt * 0.75, 0, 1));
    j.pitch += (j.targetPitch - j.pitch) * clampRange(dt * 1.1, 0, 1);
    j.roll += (j.targetRoll - j.roll) * clampRange(dt * 1.1, 0, 1);

    const basis = buildBasis(j.yaw, j.pitch, j.roll);
    const jetStrength = thrust * (0.48 + 0.35 * j.scale);
    const gravitySink = -(0.095 + 0.055 * j.scale);

    j.velX += (basis.ux * jetStrength + steerX * 0.36 + globalCurX * 0.25) * dt;
    j.velY += (basis.uy * jetStrength + gravitySink + (j.yHome - j.posY) * 0.24 + steerY * 0.34 + globalCurY * 0.25) * dt;
    j.velZ += (basis.uz * jetStrength * 0.55 + (j.zHome - j.posZ) * 0.55) * dt;

    // Fluid drag damping
    const drag = Math.exp(-1.55 * dt);
    j.velX *= drag;
    j.velY *= drag;
    j.velZ *= drag;

    j.posX += j.velX * dt;
    j.posY += j.velY * dt;
    j.posZ += j.velZ * dt;

    // Gentle hard containment clamp so even huge gusts stay in view
    j.posX = clampRange(j.posX, -boundX * 1.15, boundX * 1.15);
    j.posY = clampRange(j.posY, -boundY * 1.12, boundY * 1.12);
    j.posZ = clampRange(j.posZ, j.zHome - 0.55, j.zHome + 0.55);

    // Record wake ring sample every WAKE_SAMPLE_DT
    j.wakeAccumSec += dt;
    while (j.wakeAccumSec >= WAKE_SAMPLE_DT) {
      j.wakeAccumSec -= WAKE_SAMPLE_DT;
      j.wakeHead = (j.wakeHead + 1) % WAKE_LEN;
      j.wake[j.wakeHead] = {
        posX: j.posX,
        posY: j.posY,
        posZ: j.posZ,
        yaw: j.yaw,
        pitch: j.pitch,
        roll: j.roll,
        phase: j.pulsePhase,
        time: sim.timeSec,
      };
    }
  }

  // Advance ambient marine snow drifting upward and swaying horizontally
  for (const s of sim.snow) {
    s.x += (globalCurX * 0.6 + Math.sin(sim.timeSec * s.drift + s.phase) * 0.04) * dt;
    s.y += (s.speed + globalCurY * 0.5) * dt;
    const xWrap = sim.worldHalfW * 1.48;
    const yWrap = sim.worldHalfH * 1.5;
    if (s.x > xWrap) s.x -= xWrap * 2;
    if (s.x < -xWrap) s.x += xWrap * 2;
    if (s.y > yWrap) s.y -= yWrap * 2;
    if (s.y < -yWrap) s.y += yWrap * 2;
  }
}

/**
 * Advances all 9 jellyfish, wake histories, and marine snow cleanly for `dtSec`.
 * NaN or negative durations are ignored; large jumps are safely substepped.
 */
export function stepJellyfishSim(sim: JellyfishSim, dtSec: number, input?: JellyfishStepInput): void {
  if (input && typeof input.aspectRatio === 'number' && Number.isFinite(input.aspectRatio) && input.aspectRatio > 0.25) {
    sim.aspectRatio = input.aspectRatio;
    const bounds = computeWorldBounds(sim.aspectRatio);
    sim.worldHalfW = bounds.worldHalfW;
    sim.worldHalfH = bounds.worldHalfH;
  }

  if (!Number.isFinite(dtSec) || dtSec <= 0) return;

  let pointerWorldX: number | null = null;
  let pointerWorldY: number | null = null;
  if (input && typeof input.pointerX === 'number' && typeof input.pointerY === 'number' && Number.isFinite(input.pointerX) && Number.isFinite(input.pointerY)) {
    const frustumHalfH = (0.5 * CAM_DIST) / 0.56;
    const frustumHalfW = frustumHalfH * sim.aspectRatio;
    const nx = clampRange(input.pointerX, 0, 1);
    const ny = clampRange(input.pointerY, 0, 1);
    pointerWorldX = (nx - 0.5) * 2 * frustumHalfW;
    pointerWorldY = (0.5 - ny) * 2 * frustumHalfH;
  }

  const clampedDt = Math.min(dtSec, 0.28);
  const substeps = Math.max(1, Math.ceil(clampedDt / 0.035));
  const stepDt = clampedDt / substeps;
  for (let s = 0; s < substeps; s++) {
    advanceSingleSubstep(sim, stepDt, pointerWorldX, pointerWorldY);
  }
}

const MAX_SCRATCH_COLS = 96;
const MAX_SCRATCH_ROWS = 96;

const scrCosPhi = new Float64Array(MAX_SCRATCH_COLS);
const scrSinPhi = new Float64Array(MAX_SCRATCH_COLS);
const scrLappet = new Float64Array(MAX_SCRATCH_COLS);
const scrCanal = new Float64Array(MAX_SCRATCH_COLS);
const scrGonad = new Float64Array(MAX_SCRATCH_COLS);
const scrComb = new Float64Array(MAX_SCRATCH_COLS);
const scrPhi18Cos = new Float64Array(MAX_SCRATCH_COLS);
const scrPhi18Sin = new Float64Array(MAX_SCRATCH_COLS);

const scrArmWakeX = new Float64Array(MAX_SCRATCH_ROWS);
const scrArmWakeY = new Float64Array(MAX_SCRATCH_ROWS);
const scrArmWakeZ = new Float64Array(MAX_SCRATCH_ROWS);
const scrArmBlend = new Float64Array(MAX_SCRATCH_ROWS);
const scrArmEnv = new Float64Array(MAX_SCRATCH_ROWS);
const scrArmFade = new Float64Array(MAX_SCRATCH_ROWS);
const scrArmEdge = new Float64Array(16);

const scrTentWakeX = new Float64Array(MAX_SCRATCH_ROWS);
const scrTentWakeY = new Float64Array(MAX_SCRATCH_ROWS);
const scrTentWakeZ = new Float64Array(MAX_SCRATCH_ROWS);
const scrTentU = new Float64Array(MAX_SCRATCH_ROWS);
const scrTentPow07 = new Float64Array(MAX_SCRATCH_ROWS);
const scrTentWakeMix = new Float64Array(MAX_SCRATCH_ROWS);
const scrTentTaper = new Float64Array(MAX_SCRATCH_ROWS);
const scrTentAlarm = new Float64Array(MAX_SCRATCH_ROWS);

function fillWakeLUT(
  agent: JellyfishAgent,
  steps: number,
  maxAgeFrac: number,
  outX: Float64Array,
  outY: Float64Array,
  outZ: Float64Array,
): void {
  const denom = Math.max(1, steps - 1);
  for (let i = 0; i < steps; i++) {
    const f = ((i / denom) * maxAgeFrac) * (WAKE_LEN - 1);
    const idx0 = Math.floor(f);
    const idx1 = Math.min(WAKE_LEN - 1, idx0 + 1);
    const frac = f - idx0;
    const s0 = agent.wake[(agent.wakeHead - idx0 + WAKE_LEN) % WAKE_LEN];
    const s1 = agent.wake[(agent.wakeHead - idx1 + WAKE_LEN) % WAKE_LEN];
    outX[i] = s0.posX + (s1.posX - s0.posX) * frac;
    outY[i] = s0.posY + (s1.posY - s0.posY) * frac;
    outZ[i] = s0.posZ + (s1.posZ - s0.posZ) * frac;
  }
}

/**
 * Renders all 9 depth-layered jellyfish & marine snow into `grid`, returning frame telemetry.
 */
export function renderJellyfishSim(
  grid: JellyfishGrid,
  sim: JellyfishSim,
  opts?: JellyfishRenderOptions,
): JellyfishTelemetry {
  const { cols, rows, accR, accG, accB, filMax, dirX, dirY, lumBuf, hazeR, hazeG, hazeB, outR, outG, outB, rgbOut, charOut } = grid;
  accR.fill(0);
  accG.fill(0);
  accB.fill(0);
  filMax.fill(0);
  dirX.fill(0);
  dirY.fill(0);

  const cellAspect = opts && typeof opts.cellAspect === 'number' && Number.isFinite(opts.cellAspect) && opts.cellAspect > 0.2 ? opts.cellAspect : 0.56;
  const centerYFrac = opts && typeof opts.visualCenterYFrac === 'number' && Number.isFinite(opts.visualCenterYFrac) ? opts.visualCenterYFrac : 0.48;

  const scalePx = rows * 0.56;
  const invCellAspect = 1.0 / cellAspect;
  const cx = cols * 0.5;
  const cy = rows * centerYFrac;

  const abs0 = ABSORB[0];
  const abs1 = ABSORB[1];
  const abs2 = ABSORB[2];

  // Render marine snow first
  for (let i = 0; i < sim.snow.length; i++) {
    const s = sim.snow[i];
    const dz = CAM_DIST - s.z;
    if (dz <= 0.35) continue;
    const persp = scalePx / dz;
    const ix = Math.round(cx + s.x * persp * invCellAspect);
    const iy = Math.round(cy - s.y * persp);
    if (ix < 0 || ix >= cols || iy < 0 || iy >= rows) continue;

    const depthDist = s.z < 1.35 ? (1.35 - s.z) * 235.0 : 0;
    const attR = Math.exp(-depthDist * abs0);
    const attG = Math.exp(-depthDist * abs1);
    const attB = Math.exp(-depthDist * abs2);
    const l = s.lum * (0.65 + 0.35 * Math.sin(sim.timeSec * 1.4 + s.phase));

    const idx = iy * cols + ix;
    accR[idx] += CLEAR[0] * l * attR;
    accG[idx] += CLEAR[1] * l * attG;
    accB[idx] += CLEAR[2] * l * attB;
    if (0.55 > filMax[idx]) {
      filMax[idx] = 0.55;
      dirX[idx] = 0;
      dirY[idx] = 1;
    }
  }

  const alarmGreenCyanR = GREEN[0] * 0.65 + CYAN[0] * 0.35;
  const alarmGreenCyanG = GREEN[1] * 0.65 + CYAN[1] * 0.35;
  const alarmGreenCyanB = GREEN[2] * 0.65 + CYAN[2] * 0.35;
  const gonadColR = 1.32;
  const gonadColG = 0.44;
  const gonadColB = 0.64;
  const armCoreR = 1.32;
  const armCoreG = 0.66;
  const armCoreB = 0.8;
  const armEdgeR = 1.12;
  const armEdgeG = 0.9;
  const armEdgeB = 0.98;

  // Render all 9 jellyfish with screen-footprint radiance conservation & zero inner allocs
  for (let ji = 0; ji < sim.jellies.length; ji++) {
    const j = sim.jellies[ji];
    const basis = buildBasis(j.yaw, j.pitch, j.roll);
    const { rx, ry, rz, ux, uy, uz, fx, fy, fz } = basis;
    const sc = j.scale;
    const pPhase = j.pulsePhase;

    // Scalar tint factors for this agent
    const ts = j.tintShift;
    const tintMulR = ts >= 0 ? 1 - ts * 0.25 : 1 + ts * 0.2;
    const tintMulG = ts >= 0 ? 1 : 1 + ts * 0.16;
    const tintGAddB = ts >= 0 ? ts * 0.28 : 0;
    const tintBAddG = ts < 0 ? -ts * 0.22 : 0;

    // Exact spectral absorption baseline at j.posZ; local delta uses Padé [1/1] (< 0.05% error)
    const refZ = j.posZ < 1.35 ? j.posZ : 1.35;
    const refDist = (1.35 - refZ) * 235.0;
    const refAttR = Math.exp(-refDist * abs0);
    const refAttG = Math.exp(-refDist * abs1);
    const refAttB = Math.exp(-refDist * abs2);

    // Projected pixel scale determines radiance per sample so small/deep jellies never over-saturate
    const projUnit = (sc * scalePx) / Math.max(1.2, CAM_DIST - j.posZ);
    const projArea = projUnit * projUnit * invCellAspect;

    // Curved translucent umbrella bell (wider-than-tall medusa dome arch, never flat-topped)
    const bellBaseRadius = 0.76 * sc;
    const bellHeight = (0.46 + 0.16 * pPhase) * sc;
    const dtAlarm = sim.timeSec - j.alarmStartSec;
    const alarmActive = dtAlarm >= 0 && dtAlarm <= 4.6;

    // 1. Umbrella dome + inner subumbrella canals + translucent gonads + scalloped lappets
    const bRows = j.bellRows;
    const bCols = j.bellCols;
    const bellWeight = Math.min(1.85, (projArea * 2.35) / Math.max(1, bRows * bCols));
    const gonadPhase4 = j.armPhis[0] * 2;
    const t3 = sim.timeSec * 3.0;

    for (let ci = 0; ci < bCols; ci++) {
      const phi = (ci / bCols) * TWO_PI;
      scrCosPhi[ci] = Math.cos(phi);
      scrSinPhi[ci] = Math.sin(phi);
      scrLappet[ci] = 0.058 * Math.cos(16 * phi + j.combPhase);

      const cChan = Math.cos(j.canalCount * phi);
      if (cChan > 0) {
        const c2 = cChan * cChan;
        const c4 = c2 * c2;
        scrCanal[ci] = c4 * c4 * c4; // c^12 without Math.pow
      } else {
        scrCanal[ci] = 0;
      }

      const gChan = Math.cos(4 * phi + gonadPhase4);
      scrGonad[ci] = gChan > 0 ? gChan * gChan * Math.sqrt(Math.sqrt(gChan)) : 0; // ~g^2.25

      const combC = Math.cos(16 * phi + t3);
      if (combC > 0) {
        const cb2 = combC * combC;
        scrComb[ci] = 0.45 + 0.55 * cb2 * cb2 * cb2; // c^6
      } else {
        scrComb[ci] = 0.45;
      }

      scrPhi18Cos[ci] = Math.cos(18 * phi);
      scrPhi18Sin[ci] = Math.sin(18 * phi);
    }

    for (let ri = 0; ri < bRows; ri++) {
      const u = (ri + 0.5) / bRows;
      const theta = u * Math.PI * 0.5;
      const sinT = Math.max(0, Math.sin(theta));
      const cosT = Math.max(0, Math.cos(theta));

      const sin2 = sinT * sinT;
      const sin4 = sin2 * sin2;
      const sin6 = sin4 * sin2;
      const squeeze = 1.0 - 0.17 * pPhase * (sinT * Math.sqrt(sinT));
      const flare = 0.085 * sin6 * (1.0 - 0.4 * pPhase);
      const baseR = bellBaseRadius * (Math.pow(sinT, 1.05) * squeeze + flare);
      const localY = (Math.pow(cosT, 1.15) - 0.15) * bellHeight;
      const lappetRow = sin4;

      const uMargin = (u - 0.94) / 0.065;
      const marginRing = Math.exp(-(uMargin * uMargin));
      const uGonad = (u - 0.34) / 0.16;
      const gonadRow = Math.exp(-(uGonad * uGonad));
      const canalRow = 0.28 + 0.72 * sinT;
      const fleckSin8u = Math.sin(u * 8.0);
      const fleckCos8u = Math.cos(u * 8.0);
      const fleckRowAmp = 0.05 * Math.sin(22 * u);
      const alarm = alarmActive ? evalAlarm(sim.timeSec, j.alarmStartSec, u, j.combPhase) : 0;

      const rowMix = clampRange(0.45 * marginRing, 0, 1);

      for (let ci = 0; ci < bCols; ci++) {
        const cPhi = scrCosPhi[ci];
        const sPhi = scrSinPhi[ci];
        const r = baseR * (1.0 + scrLappet[ci] * lappetRow);
        const lx = r * cPhi;
        const lz = r * sPhi;

        const wx = j.posX + lx * rx + localY * ux + lz * fx;
        const wy = j.posY + lx * ry + localY * uy + lz * fy;
        const wz = j.posZ + lx * rz + localY * uz + lz * fz;

        const dz = CAM_DIST - wz;
        if (dz <= 0.35) continue;
        const persp = scalePx / dz;
        const ix = Math.round(cx + wx * persp * invCellAspect);
        const iy = Math.round(cy - wy * persp);
        if (ix < 0 || ix >= cols || iy < 0 || iy >= rows) continue;

        const normZ = Math.abs(cosT * cPhi * rz + sinT * 0.55 * uz + cosT * sPhi * fz);
        const rimBase = Math.max(0, 1.0 - normZ * 0.78);
        const rimGlow = rimBase * rimBase * Math.sqrt(rimBase);

        const canal = scrCanal[ci] * canalRow;
        const mesogleaFleck = fleckRowAmp * (scrPhi18Sin[ci] * fleckCos8u + scrPhi18Cos[ci] * fleckSin8u);
        const gonadMask = gonadRow * scrGonad[ci];

        const baseBellLum = (0.05 + 0.48 * rimGlow + 0.56 * marginRing + 0.34 * canal + mesogleaFleck) * bellWeight;
        const cyanMix = rowMix + 0.55 * canal;
        const cm = cyanMix > 1 ? 1 : cyanMix;

        let cr = (BLUE[0] + (CYAN[0] - BLUE[0]) * cm) * baseBellLum;
        let cg = (BLUE[1] + (CYAN[1] - BLUE[1]) * cm) * baseBellLum;
        let cb = (BLUE[2] + (CYAN[2] - BLUE[2]) * cm) * baseBellLum;

        if (gonadMask > 0.04) {
          const gLum = gonadMask * 1.15 * bellWeight;
          cr += gonadColR * gLum;
          cg += gonadColG * gLum;
          cb += gonadColB * gLum;
        }

        if (alarm > 0.01) {
          const aLum = alarm * scrComb[ci] * 1.75 * bellWeight;
          cr += alarmGreenCyanR * aLum;
          cg += alarmGreenCyanG * aLum;
          cb += alarmGreenCyanB * aLum;
        }

        // Scalar tint shift
        const finalR = cr * tintMulR;
        const finalG = Math.min(2.2, cg * tintMulG + tintGAddB * cb);
        const finalB = Math.min(2.2, cb + tintBAddG * cg);

        let attR = 1;
        let attG = 1;
        let attB = 1;
        if (wz < 1.35) {
          const dDist = (refZ - wz) * 235.0;
          const x0 = dDist * abs0 * 0.5;
          const x1 = dDist * abs1 * 0.5;
          const x2 = dDist * abs2 * 0.5;
          if (x0 > -0.4 && x0 < 0.4) {
            attR = refAttR * ((1 - x0) / (1 + x0));
            attG = refAttG * ((1 - x1) / (1 + x1));
            attB = refAttB * ((1 - x2) / (1 + x2));
          } else {
            const fullD = (1.35 - wz) * 235.0;
            attR = Math.exp(-fullD * abs0);
            attG = Math.exp(-fullD * abs1);
            attB = Math.exp(-fullD * abs2);
          }
        }
        const idx = iy * cols + ix;
        accR[idx] += finalR * attR;
        accG[idx] += finalG * attG;
        accB[idx] += finalB * attB;
        if (0.1 > filMax[idx]) {
          filMax[idx] = 0.1;
          dirX[idx] = 0;
          dirY[idx] = 0;
        }
      }
    }

    // 2. Four separated billowing lacy silk oral arms with precomputed wake & edge LUTs
    const aRows = j.armRows;
    const aCols = j.armCols;
    const armWeight = Math.min(1.65, (projArea * 2.1) / Math.max(1, aRows * aCols * 4));
    fillWakeLUT(j, aRows, 0.78, scrArmWakeX, scrArmWakeY, scrArmWakeZ);

    for (let ri = 0; ri < aRows; ri++) {
      const u = ri / Math.max(1, aRows - 1);
      scrArmBlend[ri] = Math.pow(u, 1.25);
      scrArmEnv[ri] = Math.pow(Math.max(0, Math.sin(Math.min(1, u * 0.94 + 0.06) * Math.PI)), 0.45) * sc;
      scrArmFade[ri] = 1.0 - Math.pow(u, 2.2);
    }
    for (let ci = 0; ci < aCols; ci++) {
      const v = aCols > 1 ? (ci / (aCols - 1)) * 2 - 1 : 0;
      scrArmEdge[ci] = Math.pow(Math.abs(v), 1.6);
    }

    const armLength = 1.65 * sc;
    const armTintMulR = 1 - Math.abs(ts) * 0.15;

    for (let armIdx = 0; armIdx < 4; armIdx++) {
      const aPhi = j.armPhis[armIdx];
      const aWob = j.armWobbles[armIdx];
      let prevCenterSx = 0;
      let prevCenterSy = 0;

      for (let ri = 0; ri < aRows; ri++) {
        const u = ri / Math.max(1, aRows - 1);
        const radialOffset = (0.16 + 0.18 * Math.sin(u * 2.1 + 0.2)) * sc;
        const twistPhi = aPhi + u * 0.85 + Math.sin(u * 4.5 - sim.timeSec * 1.4 + aWob) * 0.22;

        const axLoc = radialOffset * Math.cos(twistPhi);
        const azLoc = radialOffset * Math.sin(twistPhi);
        const ayLoc = -0.06 * sc - u * armLength;

        const relX = axLoc * rx + ayLoc * ux + azLoc * fx;
        const relY = axLoc * ry + ayLoc * uy + azLoc * fy;
        const relZ = axLoc * rz + ayLoc * uz + azLoc * fz;

        const wb = scrArmBlend[ri];
        const spineX = lerp(j.posX + relX, scrArmWakeX[ri] + relX * 0.65, wb);
        const spineY = lerp(j.posY + relY, scrArmWakeY[ri] + relY * 0.65, wb);
        const spineZ = lerp(j.posZ + relZ, scrArmWakeZ[ri] + relZ * 0.65, wb);

        const curtainW = (0.078 + 0.042 * Math.sin(u * 12.0 - sim.timeSec * 2.2 + aWob)) * scrArmEnv[ri];
        const tangentAngle = twistPhi + Math.PI * 0.5 + Math.sin(u * 7.5 + sim.timeSec * 1.1) * 0.5;
        const cTan = Math.cos(tangentAngle);
        const sTan = Math.sin(tangentAngle);
        const spanVecX = cTan * rx + sTan * fx;
        const spanVecY = cTan * ry + sTan * fy;
        const spanVecZ = cTan * rz + sTan * fz;

        const dzCenter = CAM_DIST - spineZ;
        const perspCenter = dzCenter > 0.35 ? scalePx / dzCenter : 0;
        const curCenterSx = cx + spineX * perspCenter * invCellAspect;
        const curCenterSy = cy - spineY * perspCenter;
        const dxScr = ri > 0 ? curCenterSx - prevCenterSx : 0;
        const dyScr = ri > 0 ? curCenterSy - prevCenterSy : 1;
        prevCenterSx = curCenterSx;
        prevCenterSy = curCenterSy;

        const alarm = alarmActive ? evalAlarm(sim.timeSec, j.alarmStartSec, 0.8 + u * 0.9, aWob) : 0;
        const endFade = scrArmFade[ri];
        const armBaseDepthDist = spineZ < 1.35 ? (1.35 - spineZ) * 235.0 : 0;
        const attR = Math.exp(-armBaseDepthDist * abs0);
        const attG = Math.exp(-armBaseDepthDist * abs1);
        const attB = Math.exp(-armBaseDepthDist * abs2);

        for (let ci = 0; ci < aCols; ci++) {
          const v = aCols > 1 ? (ci / (aCols - 1)) * 2 - 1 : 0;
          const offDist = v * curtainW;
          const wx = spineX + spanVecX * offDist;
          const wy = spineY + spanVecY * offDist;
          const wz = spineZ + spanVecZ * offDist;

          const dz = CAM_DIST - wz;
          if (dz <= 0.35) continue;
          const persp = scalePx / dz;
          const ix = Math.round(cx + wx * persp * invCellAspect);
          const iy = Math.round(cy - wy * persp);
          if (ix < 0 || ix >= cols || iy < 0 || iy >= rows) continue;

          const edgeRuffle = scrArmEdge[ci];
          const laceNoise = 0.68 + 0.32 * Math.sin(u * 26.0 + v * 5.0 - sim.timeSec * 2.5);
          const lum = (0.34 + 0.54 * edgeRuffle) * laceNoise * endFade * armWeight;

          let cr = lerp(armCoreR, armEdgeR, edgeRuffle) * lum;
          let cg = lerp(armCoreG, armEdgeG, edgeRuffle) * lum;
          let cb = lerp(armCoreB, armEdgeB, edgeRuffle) * lum;

          if (alarm > 0.01) {
            const aLum = alarm * 1.15 * endFade * armWeight;
            cr += CYAN[0] * aLum;
            cg += GREEN[1] * aLum;
            cb += CYAN[2] * aLum;
          }

          cr *= armTintMulR;
          const idx = iy * cols + ix;
          accR[idx] += cr * attR;
          accG[idx] += cg * attG;
          accB[idx] += cb * attB;
          const fil = 0.3 + 0.3 * edgeRuffle;
          if (fil > filMax[idx]) {
            filMax[idx] = fil;
            dirX[idx] = dxScr;
            dirY[idx] = dyScr;
          }
        }
      }
    }

    // 3. Marginal gossamer tentacles trailing along precomputed 32-frame wake LUT
    const nTent = j.tentacleCount;
    const tSteps = j.tentacleSteps;
    const tentWeight = Math.min(0.62, (projUnit * 0.34) / Math.max(1, tSteps));
    fillWakeLUT(j, tSteps, 0.96, scrTentWakeX, scrTentWakeY, scrTentWakeZ);

    for (let si = 0; si < tSteps; si++) {
      const u = si / Math.max(1, tSteps - 1);
      scrTentU[si] = u;
      scrTentPow07[si] = Math.pow(u, 0.7);
      scrTentWakeMix[si] = Math.pow(u, 1.35);
      scrTentTaper[si] = Math.pow(Math.max(0, 1.0 - u * 0.88), 1.35);
      scrTentAlarm[si] = alarmActive ? evalAlarm(sim.timeSec, j.alarmStartSec, 0.9 + u * 1.1, j.combPhase) : 0;
    }

    const rimSqueeze = 1.0 - 0.16 * pPhase;
    const rimY = -0.14 * bellHeight;
    const t19 = sim.timeSec * 1.9;
    const t15 = sim.timeSec * 1.5;

    for (let ti = 0; ti < nTent; ti++) {
      const phi = j.tentaclePhi[ti];
      const tLen = j.tentacleLen[ti] * sc;
      const tFreq = j.tentacleFreq[ti];
      const tAmp = j.tentacleAmp[ti] * sc;
      const tPhase = j.tentaclePhase[ti];
      const tDrift = j.tentacleDrift[ti];

      const rimStagger = 0.88 + 0.12 * (ti & 1);
      const rimR = bellBaseRadius * rimStagger * rimSqueeze * (1.0 + 0.04 * Math.cos(16 * phi + j.combPhase));
      const rimX = rimR * Math.cos(phi);
      const rimZ = rimR * Math.sin(phi);
      const curlDir = Math.cos(phi + 1.2);

      const rootX = j.posX + rimX * rx + rimY * ux + rimZ * fx;
      const rootY = j.posY + rimX * ry + rimY * uy + rimZ * fy;
      const rootZ = j.posZ + rimX * rz + rimY * uz + rimZ * fz;
      const rimSpanX = rimX * rx + rimZ * fx;
      const rimSpanY = rimX * ry + rimZ * fy;
      const rimSpanZ = rimX * rz + rimZ * fz;

      let prevSx = 0;
      let prevSy = 0;

      for (let si = 0; si < tSteps; si++) {
        const u = scrTentU[si];
        const ampU = tAmp * scrTentPow07[si];
        const curl = Math.sin(u * tFreq * Math.PI - t19 + tPhase) * ampU;
        const swayZ = Math.cos(u * tFreq * 2.4 - t15 + tPhase) * ampU * 0.75;
        const outward = 0.94 + 0.22 * Math.sin(u * 2.2) + tDrift * u * 1.4;

        const latX = rimX * outward + curl * curlDir;
        const latZ = rimZ * outward + swayZ;
        const spineDrop = -u * tLen;

        const localDx = latX * rx + spineDrop * ux + latZ * fx;
        const localDy = latX * ry + spineDrop * uy + latZ * fy;
        const localDz = latX * rz + spineDrop * uz + latZ * fz;

        const wakeMix = scrTentWakeMix[si];
        const wx = lerp(rootX + localDx - rimSpanX, scrTentWakeX[si] + localDx * 0.85, wakeMix);
        const wy = lerp(rootY + localDy - rimSpanY, scrTentWakeY[si] + localDy * 0.85, wakeMix);
        const wz = lerp(rootZ + localDz - rimSpanZ, scrTentWakeZ[si] + localDz * 0.85, wakeMix);

        const dz = CAM_DIST - wz;
        if (dz <= 0.35) continue;
        const persp = scalePx / dz;
        const sx = cx + wx * persp * invCellAspect;
        const sy = cy - wy * persp;

        const dxScr = si > 0 ? sx - prevSx : 0;
        const dyScr = si > 0 ? sy - prevSy : 1;
        prevSx = sx;
        prevSy = sy;

        const ix = Math.round(sx);
        const iy = Math.round(sy);
        if (ix < 0 || ix >= cols || iy < 0 || iy >= rows) continue;

        const taper = scrTentTaper[si];
        const lum = (0.22 + 0.34 * (1.0 - u)) * taper * tentWeight;
        const mixU = u * 0.7;

        let cr = (CYAN[0] + (CLEAR[0] - CYAN[0]) * mixU) * lum;
        let cg = (CYAN[1] + (CLEAR[1] - CYAN[1]) * mixU) * lum;
        let cb = (CYAN[2] + (CLEAR[2] - CYAN[2]) * mixU) * lum;

        const alarm = scrTentAlarm[si];
        if (alarm > 0.01) {
          const aLum = alarm * 1.05 * taper * tentWeight;
          cr += GREEN[0] * aLum;
          cg += GREEN[1] * aLum;
          cb += GREEN[2] * aLum;
        }

        const finalR = cr * tintMulR;
        const finalG = Math.min(2.2, cg * tintMulG + tintGAddB * cb);
        const finalB = Math.min(2.2, cb + tintBAddG * cg);

        let attR = 1;
        let attG = 1;
        let attB = 1;
        if (wz < 1.35) {
          const dDist = (refZ - wz) * 235.0;
          const x0 = dDist * abs0 * 0.5;
          const x1 = dDist * abs1 * 0.5;
          const x2 = dDist * abs2 * 0.5;
          if (x0 > -0.4 && x0 < 0.4) {
            attR = refAttR * ((1 - x0) / (1 + x0));
            attG = refAttG * ((1 - x1) / (1 + x1));
            attB = refAttB * ((1 - x2) / (1 + x2));
          } else {
            const fullD = (1.35 - wz) * 235.0;
            attR = Math.exp(-fullD * abs0);
            attG = Math.exp(-fullD * abs1);
            attB = Math.exp(-fullD * abs2);
          }
        }
        const idx = iy * cols + ix;
        accR[idx] += finalR * attR;
        accG[idx] += finalG * attG;
        accB[idx] += finalB * attB;
        if (0.78 > filMax[idx]) {
          filMax[idx] = 0.78;
          dirX[idx] = dxScr;
          dirY[idx] = dyScr;
        }
      }
    }
  }

  // Tone map accumulated spectral buffer into bounded [0..255] RGB + ASCII glyphs (fast path empty water)
  const len = cols * rows;
  const ambRByte = Math.round(AMB[0] * 255);
  const ambGByte = Math.round(AMB[1] * 255);
  const ambBByte = Math.round(AMB[2] * 255);
  let totalLum = 0;

  for (let i = 0; i < len; i++) {
    const ar = accR[i];
    const ag = accG[i];
    const ab = accB[i];

    if (ar + ag + ab <= 0.002) {
      lumBuf[i] = 0;
      outR[i] = ambRByte;
      outG[i] = ambGByte;
      outB[i] = ambBByte;
      const off = i * 3;
      rgbOut[off] = ambRByte;
      rgbOut[off + 1] = ambGByte;
      rgbOut[off + 2] = ambBByte;
      hazeR[i] = 0;
      hazeG[i] = 0;
      hazeB[i] = 0;
      charOut[i] = ' ';
      continue;
    }

    const tr = 1.0 - Math.exp(-ar * 1.55);
    const tg = 1.0 - Math.exp(-ag * 1.55);
    const tb = 1.0 - Math.exp(-ab * 1.55);

    const lum = clampRange(0.2126 * tr + 0.7152 * tg + 0.0722 * tb, 0, 1);
    lumBuf[i] = lum;
    totalLum += lum;

    const rByte = clampRange(Math.round((AMB[0] + tr) * 255), 0, 255);
    const gByte = clampRange(Math.round((AMB[1] + tg) * 255), 0, 255);
    const bByte = clampRange(Math.round((AMB[2] + tb) * 255), 0, 255);
    outR[i] = rByte;
    outG[i] = gByte;
    outB[i] = bByte;
    const off = i * 3;
    rgbOut[off] = rByte;
    rgbOut[off + 1] = gByte;
    rgbOut[off + 2] = bByte;

    const hazeGain = HAZE_K * 1.15;
    hazeR[i] = clampRange(Math.round(ar * hazeGain), 0, HAZE_MAX);
    hazeG[i] = clampRange(Math.round(ag * hazeGain), 0, HAZE_MAX);
    hazeB[i] = clampRange(Math.round(ab * hazeGain), 0, HAZE_MAX);

    charOut[i] = selectGlyph(lum, filMax[i], dirX[i], dirY[i]);
  }

  const hero0 = sim.jellies[0];
  const heroScale = hero0 ? hero0.scale : 0.76;
  const heroPulse = hero0 ? hero0.pulsePhase : 0;
  const heroPosY = hero0 ? hero0.posY : 0;
  const lightRaw = totalLum * 6.5e9;

  return {
    elapsedSec: sim.timeSec,
    depthM: 843.0 - heroPosY * 14.5,
    tempC: 4.2,
    bellDiameterM: 0.78 * heroScale * (1.0 - 0.14 * heroPulse),
    jellies: sim.jellies.length,
    beats: sim.beats,
    tentacles: sim.totalTentacles,
    lightRaw,
    lightFormatted: formatPhotonsPerSec(lightRaw),
  };
}
