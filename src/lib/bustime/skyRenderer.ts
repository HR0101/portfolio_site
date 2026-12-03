import {
  seasonWeight,
  type Season,
  type SeasonBlend,
  type SkyPalette,
  quantizedSkyColors,
  quantizedWaterColors,
} from './skyPalette';
import {
  getCelestialVisibility,
  getRainStrokeOpacity,
  isRaining,
  isSnowing,
  type RainIntensity,
  type SkyWeather,
} from './weather';

/** Apple Reference Date (2001-01-01T00:00:00Z) in Unix milliseconds. */
export const APPLE_EPOCH_MS = 978_307_200_000;

export const ANIMATION_INTERVAL_SEC = 0.4;
export const SHOOTING_STAR_INTERVAL_SEC = 0.08;
export const RAIN_INTERVAL_SEC = 0.05;

const REFERENCE_NEW_MOON_MS = 947_182_440_000;
const SYNODIC_MONTH_DAYS = 29.530588853;

export function moonAgeDays(date: Date): number {
  const days = (date.getTime() - REFERENCE_NEW_MOON_MS) / 86_400_000;
  const age = days % SYNODIC_MONTH_DAYS;
  return age < 0 ? age + SYNODIC_MONTH_DAYS : age;
}

export function moonPhase(date: Date): number {
  return moonAgeDays(date) / SYNODIC_MONTH_DAYS;
}

const U64_C1 = 0x9e3779b97f4a7c15n;
const U64_C2 = 0xbf58476d1ce4e5b9n;
const U64_C3 = 0x94d049bb133111ebn;

/** Deterministic 64-bit SplitMix64 PRNG matching Swift SkyCanvas.pseudoRandom(_:). */
export function pseudoRandom(seed: number): number {
  let value = BigInt.asUintN(64, BigInt(Math.trunc(seed)) + U64_C1);
  value = BigInt.asUintN(64, (value ^ (value >> 30n)) * U64_C2);
  value = BigInt.asUintN(64, (value ^ (value >> 27n)) * U64_C3);
  value = value ^ (value >> 31n);
  return Number(value % 1_000_000n) / 1_000_000;
}

const CELL_SIZE = 4;
const SKY_COLOR_STEPS = 6;
const DITHER_MATRIX = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];
const TWINKLE_TICKS = 4;
const REFLECTION_STABLE_RATIO = 0.62;
const RAIN_SPEED_PER_SEC = 110;
const RAIN_DROP_LENGTH = 2;
const RAIN_COLOR = 'rgb(216, 231, 249)';
const STAR_VISIBILITY_THRESHOLD = 0.22;
const STAR_COUNT = 230;
const STAR_FIELD_RATIO = 0.45;
const STAR_FIELD_TOP_INSET = 0.03;

const SHOOTING_STAR_PERIOD = 52;
const SHOOTING_STAR_DURATION = 1.3;
const SHOOTING_STAR_TAIL = 16;
const SHOOTING_STAR_TRAVEL = 0.42;
const SHOOTING_STAR_HEAD_OPACITY = 0.92;
const SHOOTING_STAR_TAIL_OPACITY = 0.34;

const SUN_RADIUS_CELLS = 12;
const MOON_RADIUS_CELLS = 6;
const ZENITH_RATIO = 0.13;

const FAINT_STAR_RGB = '255, 246, 218';
const BRIGHT_STAR_RGB = '255, 239, 199';
const BLUE_STAR_RGB = '199, 222, 255';
const WARM_STAR_RGB = '255, 216, 126';
const BRIGHT_STAR_THRESHOLD = 0.94;

const HORIZON_RATIO = 0.55;
const WAVE_FREQUENCY = 0.19;
const WAVE_BRIGHTNESS = 1.45;
const WAVE_AMPLITUDE = 0.016;
const HORIZON_SHADE_BAND = 0.05;
const HORIZON_SHADE_DEPTH = 1.6;
const WAVE_SPEED = 0.22;
const REFLECTION_OPACITY = 0.26;
const REFLECTION_SPREAD = 1.8;
const REFLECTION_DENSITY = 0.5;
const SWELL_SPEED = 0.045;
const SWELL_FREQUENCY = 7.0;
const SWELL_THRESHOLD = 0.55;
const WHITECAP_THRESHOLD = 0.88;
const SWELL_CHANCE = 0.55;
const SWELL_WAVINESS = 0.06;
const SWELL_WAVE_DEPTH = 0.1;
const RIPPLE_OPACITY = 0.045;
const WHITECAP_OPACITY = 0.15;

const SURF_HEIGHT = 4;
const SURF_PERIOD = 26;
const SURF_OPACITY = 0.42;

const SHORE_RATIO = 0.76;
const GROUND_EDGE_ROWS = 5;
const ROAD_CRACK_CHANCE = 0.055;
const ROAD_FADE_CHANCE = 0.045;
const ROAD_LINE_WEAR_CHANCE = 0.34;
const POLE_WEAR_CHANCE = 0.16;
const BUS_STOP_POLE_OPACITY = 0.92;
const BUS_STOP_POLE_WORN_OPACITY = 0.45;
const BUS_STOP_BASE_HEIGHT = 4;
const BUS_STOP_BASE_WIDTH = 9;
const BUS_STOP_BASE_LIGHTENING = 0.24;
const BUS_STOP_BASE_TOP_HIGHLIGHT = 0.13;
const BUS_STOP_BASE_TOP_ROWS = 2;
const BUS_STOP_BASE_SPECKLE_CHANCE = 0.13;
const BUS_STOP_BASE_SPECKLE_INK = 0.16;
const BUS_STOP_BASE_SPECKLE_LIGHT = 0.17;
const BUS_STOP_BASE_SHADOW_OPACITY = 0.26;
const BUS_STOP_BASE_SUBDIVISION = 4;
const BUS_STOP_BASE_CORNER_RADIUS = 6;
const ROAD_RATIO = 0.8;
const ROAD_LINE_RATIO = 0.9;
const ROAD_EDGE_LINE_OFFSET = 2;
const ROAD_EDGE_LINE_WEAR_CHANCE = 0.14;
const ROAD_DASH_LENGTH = 7;
const ROAD_DASH_GAP = 6;

const BUS_STOP_RATIO = 0.13;
const DISTANT_SHORE_BASE_HEIGHT = 1;
const DISTANT_SHORE_MAX_HEIGHT = 4;
const DISTANT_BUILDING_CHANCE = 0.8;
const DISTANT_SHORE_DARKENING = 0.55;
const DISTANT_LIGHT_CHANCE = 0.86;
const DISTANT_LIGHT_RGB = '255, 229, 165';

const UTILITY_POLE_RATIOS = [0.26, 0.96];
const LIGHTED_POLE_INDICES = new Set([0, 1]);
const STREET_LIGHT_ABOVE_HORIZON = 7;
const STREET_LIGHT_ARM_CLEARANCE = 3;
const STREET_LIGHT_HEAD_WIDTH = 7;
const STREET_LIGHT_GLOW_WIDTH = 32;
const STREET_LIGHT_GLOW_DEPTH = 9;
const STRONG_WIND_SPEED = 15;
const PRECIPITATION_SLANT = 0.7;
const WIND_WHITECAP_BOOST = 0.18;
const CLOUD_TINT_STRENGTH = 0.42;
const UTILITY_POLE_HEIGHT = 72;
const UTILITY_POLE_ARM_WIDTH = 9;
const UTILITY_POLE_WIDTH = 2;
const POWER_LINE_SAG = 4;
const POWER_LINE_COUNT = 3;
const POWER_LINE_SPACING = 3;
const UTILITY_POLE_INK_OPACITY = 0.55;
const POWER_LINE_INK_OPACITY = 0.42;
const SNOW_COVER_OPACITY = 0.44;
const SNOW_PATCH_CELLS = 3;
const SNOW_CLEARED_RATIO = 0.45;
const WET_ROAD_GLOW_BOOST = 1.9;
const STREET_LIGHT_BULB_FLOOR = 0.55;
const STREET_LIGHT_GLOW_LIFT = 5;
const STREET_LIGHT_GLOW_OPACITY = 0.16;
const STREET_LIGHT_BEAM_OPACITY = 0.09;
const STREET_LIGHT_GLOW_SUBDIVISION = 2;
const STREET_LIGHT_RGB = '255, 236, 189';
const EXTRA_CLOUD_COUNT = 5;
const CLOUD_DRIFT_PER_WIND = 0.0016;
const SNOW_SPEED_PER_SECOND = 26;
const SNOW_SWAY_CELLS = 3;
const SNOW_RGB = '247, 250, 255';
const FOG_OPACITY = 0.3;
const FOG_BAND = 0.22;
const LIGHTNING_PERIOD = 11;
const LIGHTNING_DURATION = 0.22;
const TIDE_RANGE_CELLS = 2;
const TIDE_PERIOD_HOURS = 12.4;
const SHIP_PERIOD = 190;
const SHIP_DURATION = 70;
const SHIP_HULL_WIDTH = 6;
const SHIP_DARKENING = 0.5;
const SIGN_SIZE = 11;
const POLE_HEIGHT = 14;
const POLE_WIDTH = 1;
const FAINT_CLOUD_OPACITY = 0.6;

const STREET_TREE_RATIO = 0.6;
const STREET_TREE_TRUNK_HEIGHT = 9;
const STREET_TREE_BRANCHES: Array<[number, number]> = [
  [0, -1], [1, -2], [1, -3], [0, -4], [1, -5], [1, -6],
  [-1, -1], [-2, -2], [-3, -2], [-4, -3], [-5, -4],
  [2, -1], [3, -2], [4, -2], [5, -3], [6, -4],
  [-2, -4], [-3, -5], [3, -4], [4, -5], [0, -7],
];
const STREET_TREE_CROWN: Array<{ dx: number; dy: number; radius: number }> = [
  { dx: 1, dy: -4, radius: 5 },
  { dx: -3, dy: -2, radius: 4 },
  { dx: 5, dy: -2, radius: 4 },
];
const ILLUMINATION_CHANCE = 0.14;
const ILLUMINATION_RGB = '255, 230, 158';
const PETAL_RGB = '255, 214, 227';
const PETAL_TOP_RATIO = 0.3;
const HAZE_BAND = 0.08;
const FIREWORKS_CYCLE_TICKS = 10;
const FIREWORKS_BURST_TICKS = 7;
const FIREWORKS_STILL_PHASE = 4;
const FIREWORK_SPARKS = 12;
const FIREWORK_COLORS = [
  '255, 140, 115',
  '255, 219, 115',
  '158, 235, 179',
  '199, 179, 255',
];
const DRAGONFLY_COLOR = 'rgb(209, 51, 36)';
const DRAGONFLY_WING_COLOR = 'rgba(242, 242, 255, 0.55)';
const FROST_RGB = '235, 245, 255';
const DISTANT_CLARITY_DARKENING = 0.12;

const CLOUD_LAYOUT: Array<{ x: number; y: number; scale: number }> = [
  { x: 0.06, y: 0.09, scale: 4 },
  { x: 0.63, y: 0.05, scale: 6 },
  { x: 0.36, y: 0.21, scale: 4 },
];
const EXTRA_CLOUD_LAYOUT: Array<{ x: number; y: number; scale: number }> = [
  { x: 0.82, y: 0.16, scale: 5 },
  { x: 0.2, y: 0.3, scale: 5 },
  { x: 0.5, y: 0.34, scale: 4 },
  { x: 0.0, y: 0.19, scale: 6 },
  { x: 0.7, y: 0.27, scale: 4 },
];

type CloudStyle = 'soft' | 'towering' | 'mackerel' | 'sparse';

interface CloudRow {
  offsetX: number;
  width: number;
}

interface CloudPiece {
  offsetX: number;
  offsetY: number;
  scale: number;
  rows: CloudRow[];
  isFaint: boolean;
  bottomRatio?: number;
}

const SOFT_ROWS: CloudRow[] = [
  { offsetX: 2, width: 3 },
  { offsetX: 1, width: 6 },
  { offsetX: 0, width: 9 },
];

const TOWERING_ROWS: CloudRow[] = [
  { offsetX: 4, width: 3 },
  { offsetX: 3, width: 5 },
  { offsetX: 2, width: 6 },
  { offsetX: 2, width: 8 },
  { offsetX: 1, width: 9 },
  { offsetX: 1, width: 10 },
  { offsetX: 0, width: 12 },
];

function cloudStyleForSeason(season: Season): CloudStyle {
  switch (season) {
    case 'spring':
      return 'soft';
    case 'summer':
      return 'towering';
    case 'autumn':
      return 'mackerel';
    case 'winter':
      return 'sparse';
  }
}

function cloudStyleForSlot(slot: number, slotCount: number, blend: SeasonBlend): CloudStyle {
  const switchRatio = (slot + 1) / (slotCount + 1);
  return cloudStyleForSeason(blend.ratio >= switchRatio ? blend.later : blend.earlier);
}

function cloudPiecesForSlot(style: CloudStyle, slot: number, baseScale: number): CloudPiece[] {
  const soft: CloudPiece = { offsetX: 0, offsetY: 0, scale: baseScale, rows: SOFT_ROWS, isFaint: false };
  switch (style) {
    case 'soft':
      return [soft];
    case 'towering':
      if (slot !== 1) return [soft];
      return [
        {
          offsetX: -0.04,
          offsetY: 0,
          scale: 5,
          rows: TOWERING_ROWS,
          isFaint: false,
          bottomRatio: 0.47,
        },
      ];
    case 'mackerel':
      if (slot === 2) {
        return [
          {
            offsetX: -0.12,
            offsetY: -0.02,
            scale: 2,
            rows: [{ offsetX: 0, width: 16 }],
            isFaint: true,
          },
          {
            offsetX: 0.02,
            offsetY: 0.02,
            scale: 2,
            rows: [{ offsetX: 0, width: 11 }],
            isFaint: true,
          },
        ];
      }
      return Array.from({ length: 8 }, (_, index) => {
        const column = index % 4;
        const row = Math.floor(index / 4);
        return {
          offsetX: column * 0.09 + (row % 2 === 1 ? 0.045 : 0),
          offsetY: row * 0.025,
          scale: 2,
          rows: [{ offsetX: 0, width: 3 }],
          isFaint: false,
        };
      });
    case 'sparse':
      if (slot !== 0) return [];
      return [{ offsetX: 0, offsetY: 0, scale: baseScale, rows: SOFT_ROWS, isFaint: true }];
  }
}

interface SeasonalMotifs {
  petalCount: number;
  haze: number;
  roadGlare: number;
  showsFireworks: boolean;
  dragonflyCount: number;
  moonlightBoost: number;
  illumination: number;
  frost: number;
  distantClarity: number;
}

function computeSeasonalMotifs(palette: SkyPalette): SeasonalMotifs {
  const blend = palette.day.seasonBlend;
  const spring = seasonWeight(blend, 'spring');
  const summer = seasonWeight(blend, 'summer');
  const autumn = seasonWeight(blend, 'autumn');
  const winter = seasonWeight(blend, 'winter');
  const daylight = 1 - palette.nightness;
  const isDaytime = palette.nightness < 0.3;

  const untilMelt = palette.daylight.sunrise + 2.5 - palette.hour;
  return {
    petalCount: Math.round(14 * spring * daylight),
    haze: 0.12 * spring * daylight,
    roadGlare: palette.isSunUp ? 0.16 * summer * palette.celestialAltitude : 0,
    showsFireworks:
      summer >= 0.5 &&
      palette.day.dayOfYear % 5 === 0 &&
      palette.nightness > 0.9 &&
      palette.hour >= palette.daylight.sunset &&
      palette.hour < 21.5,
    dragonflyCount: isDaytime ? Math.round(3 * autumn) : 0,
    moonlightBoost: palette.isSunUp ? 0 : 0.4 * autumn,
    illumination: winter * Math.min(Math.max((palette.nightness - 0.5) / 0.3, 0), 1),
    frost: palette.hour >= 3 && untilMelt > 0 ? winter * Math.min(untilMelt / 2.5, 1) : 0,
    distantClarity: winter + autumn * 0.4,
  };
}

function snapped(value: number): number {
  return Math.floor(value / CELL_SIZE) * CELL_SIZE;
}

function squaredDiscLimit(radius: number): number {
  return radius * radius + radius / 2;
}

function isLitByMoonPhase(column: number, row: number, radius: number, phase: number): boolean {
  const halfWidth = Math.sqrt(Math.max(radius * radius - row * row, 0));
  const terminator = Math.cos(2 * Math.PI * phase) * halfWidth;
  return phase < 0.5 ? column > terminator : column < -terminator;
}

function tideOffsetCells(palette: SkyPalette): number {
  const phase = Math.sin((palette.hour / TIDE_PERIOD_HOURS) * 2 * Math.PI);
  return Math.trunc(phase * TIDE_RANGE_CELLS);
}

function tidalShoreRow(rowCount: number, palette: SkyPalette): number {
  return Math.min(Math.max(Math.trunc(SHORE_RATIO * rowCount) + tideOffsetCells(palette), 0), rowCount);
}

function tidalShoreY(height: number, palette: SkyPalette): number {
  return snapped(SHORE_RATIO * height) + tideOffsetCells(palette) * CELL_SIZE;
}

function quantizedIndex(ratio: number, row: number, column: number): number {
  const scaled = ratio * (SKY_COLOR_STEPS - 1);
  const lower = Math.min(Math.trunc(scaled), SKY_COLOR_STEPS - 1);
  const fraction = scaled - lower;
  const threshold = (DITHER_MATRIX[((row % 4) + 4) % 4][((column % 4) + 4) % 4] + 0.5) / 16;
  return fraction > threshold ? Math.min(lower + 1, SKY_COLOR_STEPS - 1) : lower;
}

function distantShoreHeight(column: number): number {
  const noise = pseudoRandom(column * 7 + 13);
  if (noise <= DISTANT_BUILDING_CHANCE) {
    return DISTANT_SHORE_BASE_HEIGHT + (pseudoRandom(column * 31 + 5) > 0.6 ? 1 : 0);
  }
  const extra = pseudoRandom(column * 17 + 3);
  const span = DISTANT_SHORE_MAX_HEIGHT - DISTANT_SHORE_BASE_HEIGHT;
  return DISTANT_SHORE_BASE_HEIGHT + Math.trunc(extra * span) + 1;
}

function drawPixelDisc(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  radiusInCells: number,
  innerRadiusInCells: number,
  fillStyle: string,
  globalAlpha: number,
  phase: number | null,
): void {
  if (radiusInCells <= 0 || globalAlpha <= 0) return;
  const squaredLimit = squaredDiscLimit(radiusInCells);
  const squaredInnerLimit = innerRadiusInCells > 0 ? squaredDiscLimit(innerRadiusInCells) : -1;
  ctx.save();
  ctx.globalAlpha *= globalAlpha;
  ctx.fillStyle = fillStyle;
  ctx.beginPath();
  for (let row = -radiusInCells; row <= radiusInCells; row += 1) {
    for (let col = -radiusInCells; col <= radiusInCells; col += 1) {
      const sq = row * row + col * col;
      if (sq > squaredLimit || sq <= squaredInnerLimit) continue;
      if (phase !== null && !isLitByMoonPhase(col, row, radiusInCells, phase)) continue;
      ctx.rect(centerX + col * CELL_SIZE, centerY + row * CELL_SIZE, CELL_SIZE, CELL_SIZE);
    }
  }
  ctx.fill();
  ctx.restore();
}

function drawDitheredEdge(
  ctx: CanvasRenderingContext2D,
  width: number,
  top: number,
  fillStyle: string,
): void {
  const columnCount = Math.max(Math.ceil(width / CELL_SIZE), 1);
  const topRow = Math.trunc(top / CELL_SIZE);
  ctx.fillStyle = fillStyle;
  ctx.beginPath();
  for (let offset = 0; offset < GROUND_EDGE_ROWS; offset += 1) {
    const coverage = (offset + 1) / (GROUND_EDGE_ROWS + 1);
    const row = topRow - GROUND_EDGE_ROWS + offset;
    if (row < 0) continue;
    for (let col = 0; col < columnCount; col += 1) {
      const threshold = (DITHER_MATRIX[((row % 4) + 4) % 4][((col % 4) + 4) % 4] + 0.5) / 16;
      if (threshold < coverage) {
        ctx.rect(col * CELL_SIZE, row * CELL_SIZE, CELL_SIZE, CELL_SIZE);
      }
    }
  }
  ctx.fill();
}

/** Layer 1: static sky, sun/moon, distant shoreline, beach/road. */
export function drawStaticLayer(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  palette: SkyPalette,
  weather: SkyWeather,
  nowDate: Date,
): void {
  const columnCount = Math.max(Math.ceil(width / CELL_SIZE), 1);
  const rowCount = Math.max(Math.ceil(height / CELL_SIZE), 1);
  const motifs = computeSeasonalMotifs(palette);

  // 1. Sky base with run-merged Bayer dithering
  const skyColors = quantizedSkyColors(palette, SKY_COLOR_STEPS, weather);
  const paths: Array<Array<{ x: number; y: number; w: number; h: number }>> = Array.from(
    { length: skyColors.length },
    () => [],
  );
  for (let row = 0; row < rowCount; row += 1) {
    const verticalRatio = row / Math.max(rowCount - 1, 1);
    let runStart = 0;
    let runColor = quantizedIndex(verticalRatio, row, 0);
    for (let col = 1; col <= columnCount; col += 1) {
      const colorIdx = col < columnCount ? quantizedIndex(verticalRatio, row, col) : -1;
      if (colorIdx === runColor) continue;
      paths[runColor].push({
        x: runStart * CELL_SIZE,
        y: row * CELL_SIZE,
        w: (col - runStart) * CELL_SIZE,
        h: CELL_SIZE,
      });
      runStart = col;
      runColor = colorIdx;
    }
  }
  for (let i = 0; i < skyColors.length; i += 1) {
    if (paths[i].length === 0) continue;
    ctx.fillStyle = skyColors[i];
    ctx.beginPath();
    for (const r of paths[i]) ctx.rect(r.x, r.y, r.w, r.h);
    ctx.fill();
  }

  // 2. Celestial body (Sun / Moon)
  const celVertRatio = HORIZON_RATIO - (HORIZON_RATIO - ZENITH_RATIO) * palette.celestialAltitude;
  const centerX = snapped(palette.celestialProgress * width);
  const centerY = snapped(celVertRatio * height);
  const celRadius = palette.isSunUp ? SUN_RADIUS_CELLS : MOON_RADIUS_CELLS;
  drawPixelDisc(
    ctx,
    centerX,
    centerY,
    celRadius,
    0,
    palette.celestialTint,
    0.92 * getCelestialVisibility(weather),
    palette.isSunUp ? null : moonPhase(nowDate),
  );

  // 3. Distant shore & lights
  const horizonRow = Math.trunc(HORIZON_RATIO * rowCount);
  ctx.save();
  ctx.beginPath();
  for (let col = 0; col < columnCount; col += 1) {
    const h = distantShoreHeight(col);
    const topRow = Math.max(horizonRow - h, 0);
    if (topRow < horizonRow) {
      ctx.rect(col * CELL_SIZE, topRow * CELL_SIZE, CELL_SIZE, (horizonRow - topRow) * CELL_SIZE);
    }
  }
  ctx.fillStyle = palette.skyBottom;
  ctx.fill();
  const darkening = DISTANT_SHORE_DARKENING + motifs.distantClarity * DISTANT_CLARITY_DARKENING;
  ctx.fillStyle = `rgba(0, 0, 0, ${Math.min(darkening, 1)})`;
  ctx.fill();
  ctx.restore();

  if (palette.nightness > STAR_VISIBILITY_THRESHOLD) {
    ctx.fillStyle = `rgba(${DISTANT_LIGHT_RGB}, ${palette.nightness})`;
    ctx.beginPath();
    for (let col = 0; col < columnCount; col += 1) {
      const h = distantShoreHeight(col);
      if (h <= DISTANT_SHORE_BASE_HEIGHT + 1) continue;
      if (pseudoRandom(col * 53 + 29) <= DISTANT_LIGHT_CHANCE) continue;
      const offset = 1 + Math.trunc(pseudoRandom(col * 61 + 7) * (h - 2));
      const row = horizonRow - offset;
      if (row >= 0) ctx.rect(col * CELL_SIZE, row * CELL_SIZE, CELL_SIZE, CELL_SIZE);
    }
    ctx.fill();
  }

  // 4. Ground (shore & road)
  const shoreTop = tidalShoreY(height, palette);
  const roadTop = snapped(ROAD_RATIO * height);
  if (roadTop > shoreTop) {
    ctx.fillStyle = palette.shore;
    ctx.fillRect(0, shoreTop, width, roadTop - shoreTop);
  }
  ctx.fillStyle = palette.road;
  ctx.fillRect(0, roadTop, width, height - roadTop);
  drawDitheredEdge(ctx, width, roadTop, palette.road);

  // Road wear (cracks & fade)
  const roadStartRow = Math.max(Math.trunc(roadTop / CELL_SIZE), 0);
  const crackRects: Array<[number, number]> = [];
  const fadeRects: Array<[number, number]> = [];
  for (let row = roadStartRow; row < rowCount; row += 1) {
    for (let col = 0; col < columnCount; col += 1) {
      const v = pseudoRandom(row * 6151 + col * 97);
      if (v < ROAD_CRACK_CHANCE) crackRects.push([col * CELL_SIZE, row * CELL_SIZE]);
      else if (v > 1 - ROAD_FADE_CHANCE) fadeRects.push([col * CELL_SIZE, row * CELL_SIZE]);
    }
  }
  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.13)';
  ctx.beginPath();
  for (const [x, y] of crackRects) ctx.rect(x, y, CELL_SIZE, CELL_SIZE);
  ctx.fill();

  ctx.globalAlpha = 0.1;
  ctx.fillStyle = palette.roadLine;
  ctx.beginPath();
  for (const [x, y] of fadeRects) ctx.rect(x, y, CELL_SIZE, CELL_SIZE);
  ctx.fill();
  ctx.restore();

  // Road edge line
  const edgeLineTop = roadTop + ROAD_EDGE_LINE_OFFSET * CELL_SIZE;
  if (edgeLineTop < height) {
    ctx.save();
    ctx.globalAlpha = 0.62;
    ctx.fillStyle = palette.roadLine;
    ctx.beginPath();
    for (let col = 0; col < columnCount; col += 1) {
      if (pseudoRandom(col * 5437 + 71) > ROAD_EDGE_LINE_WEAR_CHANCE) {
        ctx.rect(col * CELL_SIZE, edgeLineTop, CELL_SIZE, CELL_SIZE);
      }
    }
    ctx.fill();
    ctx.restore();
  }

  // Road center dashed line
  const centerLineTop = snapped(ROAD_LINE_RATIO * height);
  const stride = ROAD_DASH_LENGTH + ROAD_DASH_GAP;
  ctx.save();
  ctx.globalAlpha = 0.5;
  ctx.fillStyle = palette.roadLine;
  ctx.beginPath();
  for (let col = 0; col < columnCount; col += stride) {
    for (let off = 0; off < ROAD_DASH_LENGTH; off += 1) {
      const lc = col + off;
      if (lc >= columnCount) break;
      if (pseudoRandom(lc * 3389) > ROAD_LINE_WEAR_CHANCE) {
        ctx.rect(lc * CELL_SIZE, centerLineTop, CELL_SIZE, CELL_SIZE);
      }
    }
  }
  ctx.fill();
  ctx.restore();
}

function powerLineSag(column: number, poles: number[]): number {
  if (poles.length < 2) return 0;
  const span = poles[1] - poles[0];
  if (span <= 0) return 0;
  const distance = (column - poles[0]) / span;
  const local = distance - Math.floor(distance);
  const position = 1 - Math.abs(local - 0.5) * 2;
  return Math.trunc(position * POWER_LINE_SAG);
}

function isInsideRoundedBase(
  column: number,
  row: number,
  columnCount: number,
  rowCount: number,
): boolean {
  const radius = BUS_STOP_BASE_CORNER_RADIUS;
  const x = column + 0.5;
  const y = row + 0.5;
  const horizontal = Math.max(radius - x, x - (columnCount - radius), 0);
  const vertical = Math.max(radius - y, y - (rowCount - radius), 0);
  return horizontal * horizontal + vertical * vertical <= radius * radius;
}

function drawBusStop(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  palette: SkyPalette,
): void {
  const baseY = snapped(ROAD_RATIO * height);
  const signWidth = SIGN_SIZE * CELL_SIZE;
  const poleTop = baseY - POLE_HEIGHT * CELL_SIZE;
  const signLeft = snapped(BUS_STOP_RATIO * width);
  const poleLeft = snapped(signLeft + (signWidth - POLE_WIDTH * CELL_SIZE) / 2);

  // Pole
  ctx.save();
  ctx.fillStyle = palette.roadLine;
  ctx.globalAlpha = BUS_STOP_POLE_OPACITY;
  ctx.beginPath();
  for (let offset = 0; offset < POLE_HEIGHT; offset += 1) {
    if (pseudoRandom(offset * 7717 + 13) > POLE_WEAR_CHANCE) {
      ctx.rect(poleLeft, poleTop + offset * CELL_SIZE, POLE_WIDTH * CELL_SIZE, CELL_SIZE);
    }
  }
  ctx.fill();

  ctx.globalAlpha = BUS_STOP_POLE_WORN_OPACITY;
  ctx.beginPath();
  for (let offset = 0; offset < POLE_HEIGHT; offset += 1) {
    if (pseudoRandom(offset * 7717 + 13) <= POLE_WEAR_CHANCE) {
      ctx.rect(poleLeft, poleTop + offset * CELL_SIZE, POLE_WIDTH * CELL_SIZE, CELL_SIZE);
    }
  }
  ctx.fill();
  ctx.restore();

  // Base weight block
  const baseBlockLeft = poleLeft - Math.trunc(BUS_STOP_BASE_WIDTH / 2) * CELL_SIZE;
  const baseBlockTop = baseY - BUS_STOP_BASE_HEIGHT * CELL_SIZE;
  const sub = BUS_STOP_BASE_SUBDIVISION;
  const unit = CELL_SIZE / sub;
  const baseCols = BUS_STOP_BASE_WIDTH * sub;
  const baseRows = BUS_STOP_BASE_HEIGHT * sub;
  const shadowRow = baseRows - sub;

  const baseCells: Array<[number, number]> = [];
  const topCells: Array<[number, number]> = [];
  const darkSpecks: Array<[number, number]> = [];
  const lightSpecks: Array<[number, number]> = [];
  const shadowCells: Array<[number, number]> = [];

  for (let row = 0; row < baseRows; row += 1) {
    for (let col = 0; col < baseCols; col += 1) {
      if (!isInsideRoundedBase(col, row, baseCols, baseRows)) continue;
      const x = baseBlockLeft + col * unit;
      const y = baseBlockTop + row * unit;
      baseCells.push([x, y]);
      if (row < BUS_STOP_BASE_TOP_ROWS) topCells.push([x, y]);
      if (row >= shadowRow) shadowCells.push([x, y]);
      const noise = pseudoRandom(row * 8837 + col * 149 + 17);
      if (noise < BUS_STOP_BASE_SPECKLE_CHANCE) darkSpecks.push([x, y]);
      else if (noise > 1 - BUS_STOP_BASE_SPECKLE_CHANCE) lightSpecks.push([x, y]);
    }
  }

  const fillUnitList = (list: Array<[number, number]>, style: string, alpha = 1) => {
    if (list.length === 0) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = style;
    ctx.beginPath();
    for (const [x, y] of list) ctx.rect(x, y, unit, unit);
    ctx.fill();
    ctx.restore();
  };
  fillUnitList(baseCells, palette.road);
  fillUnitList(baseCells, '#fff', BUS_STOP_BASE_LIGHTENING);
  fillUnitList(topCells, '#fff', BUS_STOP_BASE_TOP_HIGHLIGHT);
  fillUnitList(darkSpecks, '#000', BUS_STOP_BASE_SPECKLE_INK);
  fillUnitList(lightSpecks, '#fff', BUS_STOP_BASE_SPECKLE_LIGHT);
  fillUnitList(shadowCells, '#000', BUS_STOP_BASE_SHADOW_OPACITY);

  // Signboard disc + rim + weathering + horizontal bars
  const signRadius = Math.trunc(SIGN_SIZE / 2);
  const signOriginX = signLeft;
  const signOriginY = poleTop - signWidth;
  const signCenterX = signOriginX + signRadius * CELL_SIZE;
  const signCenterY = signOriginY + signRadius * CELL_SIZE;

  drawPixelDisc(ctx, signCenterX, signCenterY, signRadius, 0, palette.signboard, 1, null);
  drawPixelDisc(
    ctx,
    signCenterX,
    signCenterY,
    signRadius,
    signRadius - 1,
    palette.signboardInk,
    0.85,
    null,
  );

  // Weathering inside sign circle
  const sqLimit = signRadius * signRadius;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
  ctx.beginPath();
  for (let row = 0; row < SIGN_SIZE; row += 1) {
    for (let col = 0; col < SIGN_SIZE; col += 1) {
      const vd = row - signRadius;
      const hd = col - signRadius;
      if (vd * vd + hd * hd > sqLimit) continue;
      if (pseudoRandom(row * 1301 + col * 71) < 0.12) {
        ctx.rect(signOriginX + col * CELL_SIZE, signOriginY + row * CELL_SIZE, CELL_SIZE, CELL_SIZE);
      }
    }
  }
  ctx.fill();

  ctx.save();
  ctx.globalAlpha = 0.78;
  ctx.fillStyle = palette.signboardInk;
  ctx.fillRect(signOriginX + 3 * CELL_SIZE, signOriginY + 4 * CELL_SIZE, 5 * CELL_SIZE, CELL_SIZE);
  ctx.fillRect(signOriginX + 3 * CELL_SIZE, signOriginY + 6 * CELL_SIZE, 5 * CELL_SIZE, CELL_SIZE);
  ctx.restore();
}

/** Layer 2: clouds, animated water, swell, reflections, stars, surf, ship, motifs, trees, poles, lights, bus stop, weather surface/fog. */
export function drawSeaSceneLayer(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  palette: SkyPalette,
  weather: SkyWeather,
  nowDate: Date,
  tick: number,
  isStill: boolean,
): void {
  const columnCount = Math.max(Math.ceil(width / CELL_SIZE), 1);
  const rowCount = Math.max(Math.ceil(height / CELL_SIZE), 1);
  const horizonRow = Math.trunc(HORIZON_RATIO * rowCount);
  const shoreRow = tidalShoreRow(rowCount, palette);
  const windStrength = Math.min(weather.windSpeed / STRONG_WIND_SPEED, 1);
  const motifs = computeSeasonalMotifs(palette);
  const elapsed = tick * ANIMATION_INTERVAL_SEC;

  // 1. Clouds
  const cloudVis = 1 - palette.nightness;
  if (cloudVis > 0.05) {
    const drift = elapsed * weather.windSpeed * CLOUD_DRIFT_PER_WIND;
    const blend = palette.day.seasonBlend;
    const pieces: Array<{ x: number; y: number; piece: CloudPiece }> = [];
    for (let slot = 0; slot < CLOUD_LAYOUT.length; slot += 1) {
      const c = CLOUD_LAYOUT[slot];
      const style = cloudStyleForSlot(slot, CLOUD_LAYOUT.length, blend);
      for (const piece of cloudPiecesForSlot(style, slot, c.scale)) {
        pieces.push({ x: c.x + piece.offsetX, y: c.y + piece.offsetY, piece });
      }
    }
    const extraCount = Math.round(weather.cloudCover * EXTRA_CLOUD_COUNT);
    for (let i = 0; i < Math.min(extraCount, EXTRA_CLOUD_LAYOUT.length); i += 1) {
      const c = EXTRA_CLOUD_LAYOUT[i];
      pieces.push({
        x: c.x,
        y: c.y,
        piece: { offsetX: 0, offsetY: 0, scale: c.scale, rows: SOFT_ROWS, isFaint: false },
      });
    }

    const solidRects: Array<[number, number, number, number]> = [];
    const faintRects: Array<[number, number, number, number]> = [];
    for (const item of pieces) {
      const unit = CELL_SIZE * item.piece.scale;
      const driftedX = ((item.x + drift) % 1.4) - 0.2;
      const baseX = snapped(driftedX * width);
      const baseY =
        item.piece.bottomRatio !== undefined
          ? snapped(item.piece.bottomRatio * height) - item.piece.rows.length * unit
          : snapped(item.y * height);

      for (let ri = 0; ri < item.piece.rows.length; ri += 1) {
        const r = item.piece.rows[ri];
        const rect: [number, number, number, number] = [
          baseX + r.offsetX * unit,
          baseY + ri * unit,
          r.width * unit,
          unit,
        ];
        if (item.piece.isFaint) faintRects.push(rect);
        else solidRects.push(rect);
      }
    }

    const thickness = 0.38 + weather.cloudCover * 0.34;
    for (const [list, opacity] of [
      [solidRects, 1.0],
      [faintRects, FAINT_CLOUD_OPACITY],
    ] as const) {
      if (list.length === 0) continue;
      const strength = cloudVis * thickness * opacity;
      ctx.save();
      ctx.beginPath();
      for (const [x, y, w, h] of list) ctx.rect(x, y, w, h);
      ctx.fillStyle = `rgba(255, 255, 255, ${strength})`;
      ctx.fill();
      ctx.globalAlpha = strength * CLOUD_TINT_STRENGTH;
      ctx.fillStyle = palette.skyBottom;
      ctx.fill();
      ctx.restore();
    }
  }

  // 2. Water
  const waterStartRow = Math.max(horizonRow, 0);
  if (waterStartRow < shoreRow) {
    const waterColors = quantizedWaterColors(palette, SKY_COLOR_STEPS, weather);
    const wavePhase = tick * WAVE_SPEED;
    const shadeRows = Math.max(Math.trunc(HORIZON_SHADE_BAND * rowCount), 1);
    const waterPaths: Array<Array<[number, number, number]>> = Array.from(
      { length: waterColors.length },
      () => [],
    );

    for (let row = waterStartRow; row < shoreRow; row += 1) {
      const rawRatio = row / Math.max(rowCount - 1, 1);
      const depth = rawRatio - HORIZON_RATIO;
      const waveOffset = Math.sin(row * WAVE_FREQUENCY + wavePhase);
      const mirroredRatio = Math.max(HORIZON_RATIO - depth + waveOffset * WAVE_AMPLITUDE, 0);
      const horizonDist = (row - waterStartRow) / shadeRows;
      const shade = horizonDist < 1 ? 1 - horizonDist : 0;
      const brightnessShift =
        Math.round(waveOffset * WAVE_BRIGHTNESS) - Math.round(shade * HORIZON_SHADE_DEPTH);

      let runStart = 0;
      let runIdx = Math.min(
        Math.max(quantizedIndex(mirroredRatio, row, 0) + brightnessShift, 0),
        SKY_COLOR_STEPS - 1,
      );
      for (let col = 1; col <= columnCount; col += 1) {
        const idx =
          col < columnCount
            ? Math.min(
                Math.max(quantizedIndex(mirroredRatio, row, col) + brightnessShift, 0),
                SKY_COLOR_STEPS - 1,
              )
            : -1;
        if (idx === runIdx) continue;
        waterPaths[runIdx].push([runStart * CELL_SIZE, row * CELL_SIZE, (col - runStart) * CELL_SIZE]);
        runStart = col;
        runIdx = idx;
      }
    }

    for (let i = 0; i < waterColors.length; i += 1) {
      if (waterPaths[i].length === 0) continue;
      ctx.fillStyle = waterColors[i];
      ctx.beginPath();
      for (const [x, y, w] of waterPaths[i]) ctx.rect(x, y, w, CELL_SIZE);
      ctx.fill();
    }
  }

  // 3. Swell
  if (horizonRow + 1 < shoreRow) {
    const rippleRects: Array<[number, number, number]> = [];
    const crestRects: Array<[number, number, number]> = [];
    for (let row = horizonRow + 1; row < shoreRow; row += 1) {
      const depth = (row - horizonRow) / Math.max(shoreRow - horizonRow, 1);
      const progress = depth ** 0.7;
      const phase = progress * SWELL_FREQUENCY - tick * SWELL_SPEED;
      const crestHeight = Math.sin(phase * 2 * Math.PI);
      if (crestHeight <= SWELL_THRESHOLD - SWELL_WAVE_DEPTH * 2 * Math.PI) continue;
      const chance = SWELL_CHANCE * (0.35 + depth);
      const waveIndex = Math.floor(phase);
      for (let col = 0; col < columnCount; col += 1) {
        const colPhase = Math.sin(col * SWELL_WAVINESS) * SWELL_WAVE_DEPTH;
        const localHeight = Math.sin((phase + colPhase) * 2 * Math.PI);
        if (localHeight <= SWELL_THRESHOLD) continue;
        const isWhitecap = localHeight > WHITECAP_THRESHOLD - windStrength * WIND_WHITECAP_BOOST;
        if (pseudoRandom(row * 104_729 + col + waveIndex * 7_919) >= chance) continue;
        const len = 2 + Math.trunc(pseudoRandom(row * 53 + col * 29) * 4);
        const entry: [number, number, number] = [col * CELL_SIZE, row * CELL_SIZE, len * CELL_SIZE];
        if (isWhitecap) crestRects.push(entry);
        else rippleRects.push(entry);
      }
    }
    if (rippleRects.length > 0) {
      ctx.save();
      ctx.globalAlpha = RIPPLE_OPACITY;
      ctx.fillStyle = palette.celestialTint;
      ctx.beginPath();
      for (const [x, y, w] of rippleRects) ctx.rect(x, y, w, CELL_SIZE);
      ctx.fill();
      ctx.restore();
    }
    if (crestRects.length > 0) {
      ctx.fillStyle = `rgba(255, 255, 255, ${WHITECAP_OPACITY})`;
      ctx.beginPath();
      for (const [x, y, w] of crestRects) ctx.rect(x, y, w, CELL_SIZE);
      ctx.fill();
    }
  }

  // 4. Reflection path
  const illuminated = (1 - Math.cos(2 * Math.PI * moonPhase(nowDate))) / 2;
  const reflectionStrength =
    (1 - palette.nightness * (1 - illuminated)) * getCelestialVisibility(weather);
  if (reflectionStrength > 0.02 && horizonRow < shoreRow) {
    const centerCol = Math.trunc(columnCount * palette.celestialProgress);
    const bodyRadius = palette.isSunUp ? SUN_RADIUS_CELLS : MOON_RADIUS_CELLS;
    ctx.save();
    ctx.globalAlpha = Math.min(
      REFLECTION_OPACITY * reflectionStrength * (1 + motifs.moonlightBoost),
      1,
    );
    ctx.fillStyle = palette.celestialTint;
    ctx.beginPath();
    for (let row = horizonRow; row < shoreRow; row += 1) {
      const depth = (row - horizonRow) / Math.max(shoreRow - horizonRow, 1);
      const halfWidth = Math.max(bodyRadius * (1 + depth * REFLECTION_SPREAD), 1);
      const density = (1 - depth) ** 0.9 * REFLECTION_DENSITY;
      const limit = Math.trunc(halfWidth);
      for (let off = -limit; off <= limit; off += 1) {
        const col = centerCol + off;
        if (col < 0 || col >= columnCount) continue;
        const edgeFade = (1 - Math.abs(off) / halfWidth) ** 0.7;
        const chance = density * edgeFade;
        const stable = pseudoRandom(row * 7919 + col) < chance * REFLECTION_STABLE_RATIO;
        const flicker =
          pseudoRandom(row * 7919 + col + tick * 104_729) < chance * (1 - REFLECTION_STABLE_RATIO);
        if (stable || flicker) ctx.rect(col * CELL_SIZE, row * CELL_SIZE, CELL_SIZE, CELL_SIZE);
      }
    }
    ctx.fill();
    ctx.restore();
  }

  // 5. Stars
  const starVis = palette.nightness;
  if (starVis > STAR_VISIBILITY_THRESHOLD) {
    const twinkleTick = Math.trunc(tick / TWINKLE_TICKS);
    const faint: Array<[number, number]> = [];
    const white: Array<[number, number]> = [];
    const blue: Array<[number, number]> = [];
    const warm: Array<[number, number]> = [];
    for (let i = 0; i < STAR_COUNT; i += 1) {
      const h = pseudoRandom(i * 4 + 1);
      const v =
        STAR_FIELD_TOP_INSET +
        pseudoRandom(i * 4 + 2) ** 1.8 * (STAR_FIELD_RATIO - STAR_FIELD_TOP_INSET);
      const b = pseudoRandom(i * 4 + 3);
      if (pseudoRandom(i * 977 + twinkleTick) > 0.9) continue;
      const isFaint = b <= BRIGHT_STAR_THRESHOLD;
      if (isFaint && pseudoRandom(i * 31 + 17) >= palette.starClarity) continue;
      const ox = snapped(h * width);
      const oy = snapped(v * height);
      if (b > 0.992) warm.push([ox, oy]);
      else if (b > BRIGHT_STAR_THRESHOLD) white.push([ox, oy]);
      else if (b > 0.8) blue.push([ox, oy]);
      else faint.push([ox, oy]);
    }
    const drawStarsBatch = (pts: Array<[number, number]>, rgbStr: string, alpha: number) => {
      if (pts.length === 0) return;
      ctx.fillStyle = `rgba(${rgbStr}, ${alpha})`;
      ctx.beginPath();
      for (const [x, y] of pts) ctx.rect(x, y, CELL_SIZE, CELL_SIZE);
      ctx.fill();
    };
    drawStarsBatch(faint, FAINT_STAR_RGB, starVis * 0.26);
    drawStarsBatch(blue, BLUE_STAR_RGB, starVis * 0.48);
    drawStarsBatch(white, BRIGHT_STAR_RGB, starVis * 0.88);
    drawStarsBatch(warm, WARM_STAR_RGB, starVis * 0.92);
  }

  // 6. Shore edge + surf
  drawDitheredEdge(ctx, width, tidalShoreY(height, palette), palette.shore);
  const surfPhase = (Math.sin((tick / SURF_PERIOD) * 2 * Math.PI) + 1) / 2;
  ctx.fillStyle = `rgba(255, 255, 255, ${SURF_OPACITY})`;
  ctx.beginPath();
  for (let off = 0; off < SURF_HEIGHT; off += 1) {
    const row = shoreRow - off - 1;
    if (row < 0 || row >= rowCount) continue;
    const cov = surfPhase * (1 - off / SURF_HEIGHT);
    for (let col = 0; col < columnCount; col += 1) {
      if (pseudoRandom(row * 8191 + col + Math.trunc(surfPhase * 7) * 131) < cov) {
        ctx.rect(col * CELL_SIZE, row * CELL_SIZE, CELL_SIZE, CELL_SIZE);
      }
    }
  }
  ctx.fill();

  // 7. Ship crossing horizon
  const shipPhase = elapsed % SHIP_PERIOD;
  if (shipPhase >= 0 && shipPhase < SHIP_DURATION) {
    const prog = shipPhase / SHIP_DURATION;
    const col = Math.trunc(((1 - prog) * width) / CELL_SIZE);
    ctx.save();
    ctx.beginPath();
    for (let off = 0; off < SHIP_HULL_WIDTH; off += 1) {
      ctx.rect((col + off) * CELL_SIZE, (horizonRow + 1) * CELL_SIZE, CELL_SIZE, CELL_SIZE);
    }
    ctx.rect(
      (col + Math.trunc(SHIP_HULL_WIDTH / 2) - 1) * CELL_SIZE,
      horizonRow * CELL_SIZE,
      CELL_SIZE * 2,
      CELL_SIZE,
    );
    ctx.fillStyle = palette.skyBottom;
    ctx.fill();
    ctx.fillStyle = `rgba(0, 0, 0, ${SHIP_DARKENING})`;
    ctx.fill();
    ctx.restore();
  }

  // 8. Summer fireworks
  if (motifs.showsFireworks && !isRaining(weather)) {
    const cycle = Math.trunc(tick / FIREWORKS_CYCLE_TICKS);
    const phase = isStill ? FIREWORKS_STILL_PHASE : tick % FIREWORKS_CYCLE_TICKS;
    if (phase < FIREWORKS_BURST_TICKS) {
      const cx = Math.trunc((0.2 + pseudoRandom(cycle * 17 + 3) * 0.6) * columnCount);
      const cy = horizonRow - 12 - Math.trunc(pseudoRandom(cycle * 17 + 5) * 6);
      const radius = 1 + phase;
      const fade = phase < 4 ? 1 : 1 - (phase - 3) / 4;
      const fwRgb = FIREWORK_COLORS[cycle % FIREWORK_COLORS.length];
      ctx.fillStyle = `rgba(${fwRgb}, ${0.85 * fade})`;
      ctx.beginPath();
      for (let s = 0; s < FIREWORK_SPARKS; s += 1) {
        const angle = (2 * Math.PI * s) / FIREWORK_SPARKS;
        const c = cx + Math.round(Math.cos(angle) * radius);
        const r = cy + Math.round(Math.sin(angle) * radius);
        ctx.rect(c * CELL_SIZE, r * CELL_SIZE, CELL_SIZE, CELL_SIZE);
      }
      ctx.fill();
    }
  }

  // 9. Spring haze
  if (motifs.haze > 0.005) {
    const band = Math.max(Math.trunc(HAZE_BAND * rowCount), 1);
    for (let off = -band; off <= band; off += 1) {
      const row = horizonRow + off;
      if (row < 0 || row >= rowCount) continue;
      const opacity = motifs.haze * (1 - Math.abs(off) / band);
      if (opacity <= 0.005) continue;
      ctx.fillStyle = `rgba(255, 255, 255, ${opacity})`;
      ctx.fillRect(0, row * CELL_SIZE, width, CELL_SIZE);
    }
  }

  // 10. Street tree
  const baseRow = Math.trunc(ROAD_RATIO * rowCount);
  const trunkCol = Math.trunc((STREET_TREE_RATIO * width) / CELL_SIZE);
  const crownRow = baseRow - STREET_TREE_TRUNK_HEIGHT;
  ctx.fillStyle = palette.treeTrunk;
  ctx.beginPath();
  for (let row = crownRow; row < baseRow; row += 1) {
    ctx.rect(trunkCol * CELL_SIZE, row * CELL_SIZE, CELL_SIZE * 2, CELL_SIZE);
  }
  for (const [dx, dy] of STREET_TREE_BRANCHES) {
    ctx.rect((trunkCol + dx) * CELL_SIZE, (crownRow + dy) * CELL_SIZE, CELL_SIZE, CELL_SIZE);
  }
  ctx.fill();

  const crownCells: Array<[number, number]> = [];
  const minDx = Math.min(...STREET_TREE_CROWN.map((c) => c.dx - c.radius));
  const maxDx = Math.max(...STREET_TREE_CROWN.map((c) => c.dx + c.radius));
  const minDy = Math.min(...STREET_TREE_CROWN.map((c) => c.dy - c.radius));
  const maxDy = Math.max(...STREET_TREE_CROWN.map((c) => c.dy + c.radius));
  for (let dy = minDy; dy <= maxDy; dy += 1) {
    for (let dx = minDx; dx <= maxDx; dx += 1) {
      const inside = STREET_TREE_CROWN.some(
        (c) => (dx - c.dx) ** 2 + (dy - c.dy) ** 2 <= squaredDiscLimit(c.radius),
      );
      if (inside) crownCells.push([trunkCol + dx, crownRow + dy]);
    }
  }

  if (palette.foliageDensity > 0.01) {
    const leaves: Array<[number, number]> = [];
    const highlights: Array<[number, number]> = [];
    for (const [col, row] of crownCells) {
      if (pseudoRandom(row * 211 + col * 17 + 5) >= palette.foliageDensity) continue;
      const isLit =
        col - trunkCol < 0 &&
        row - crownRow < -3 &&
        DITHER_MATRIX[((row % 4) + 4) % 4][((col % 4) + 4) % 4] < 8;
      if (isLit) highlights.push([col, row]);
      else leaves.push([col, row]);
    }
    if (leaves.length > 0) {
      ctx.fillStyle = palette.foliage;
      ctx.beginPath();
      for (const [c, r] of leaves) ctx.rect(c * CELL_SIZE, r * CELL_SIZE, CELL_SIZE, CELL_SIZE);
      ctx.fill();
    }
    if (highlights.length > 0) {
      ctx.fillStyle = palette.foliageHighlight;
      ctx.beginPath();
      for (const [c, r] of highlights) ctx.rect(c * CELL_SIZE, r * CELL_SIZE, CELL_SIZE, CELL_SIZE);
      ctx.fill();
    }
  }

  if (motifs.illumination > 0.01) {
    ctx.fillStyle = `rgba(${ILLUMINATION_RGB}, ${motifs.illumination})`;
    ctx.beginPath();
    for (let i = 0; i < crownCells.length; i += 1) {
      if (pseudoRandom(i * 13 + 7) >= ILLUMINATION_CHANCE) continue;
      if (pseudoRandom(i * 31 + Math.trunc(tick / 3)) <= 0.15) continue;
      const [c, r] = crownCells[i];
      ctx.rect(c * CELL_SIZE, r * CELL_SIZE, CELL_SIZE, CELL_SIZE);
    }
    ctx.fill();
  }

  // 11. Utility poles & power lines
  const poleColumns: number[] = [];
  const poleRects: Array<[number, number, number, number]> = [];
  for (const ratio of UTILITY_POLE_RATIOS) {
    const col = Math.trunc((ratio * width) / CELL_SIZE);
    poleColumns.push(col);
    for (let row = baseRow - UTILITY_POLE_HEIGHT; row < baseRow; row += 1) {
      if (row >= 0) {
        poleRects.push([col * CELL_SIZE, row * CELL_SIZE, CELL_SIZE * UTILITY_POLE_WIDTH, CELL_SIZE]);
      }
    }
    for (const armOffset of [0, 4]) {
      const armRow = baseRow - UTILITY_POLE_HEIGHT + armOffset;
      if (armRow < 0) continue;
      const half = Math.trunc(UTILITY_POLE_ARM_WIDTH / 2);
      for (let off = -half; off <= half; off += 1) {
        poleRects.push([(col + off) * CELL_SIZE, armRow * CELL_SIZE, CELL_SIZE, CELL_SIZE]);
      }
    }
  }

  poleColumns.sort((a, b) => a - b);
  const topPoleRow = baseRow - UTILITY_POLE_HEIGHT;
  const wireRects: Array<[number, number]> = [];
  for (let lineIdx = 0; lineIdx < POWER_LINE_COUNT; lineIdx += 1) {
    const lineRow = topPoleRow + lineIdx * POWER_LINE_SPACING;
    if (lineRow < 0) continue;
    let prevRow: number | null = null;
    for (let col = 0; col < columnCount; col += 1) {
      const row = lineRow + powerLineSag(col, poleColumns);
      if (row < 0 || row >= rowCount) continue;
      const from = Math.min(prevRow ?? row, row);
      const to = Math.max(prevRow ?? row, row);
      for (let filled = from; filled <= to; filled += 1) {
        if (filled >= 0 && filled < rowCount) wireRects.push([col * CELL_SIZE, filled * CELL_SIZE]);
      }
      prevRow = row;
    }
  }

  ctx.save();
  ctx.beginPath();
  for (const [x, y] of wireRects) ctx.rect(x, y, CELL_SIZE, CELL_SIZE);
  ctx.fillStyle = palette.skyBottom;
  ctx.fill();
  ctx.fillStyle = `rgba(0, 0, 0, ${POWER_LINE_INK_OPACITY})`;
  ctx.fill();

  ctx.beginPath();
  for (const [x, y, w, h] of poleRects) ctx.rect(x, y, w, h);
  ctx.fillStyle = palette.skyBottom;
  ctx.fill();
  ctx.fillStyle = `rgba(0, 0, 0, ${UTILITY_POLE_INK_OPACITY})`;
  ctx.fill();
  ctx.restore();

  // 12. Street lights + beam + ground pool
  const wetFactor = isRaining(weather) ? WET_ROAD_GLOW_BOOST : 1;
  const bulbOpacity = STREET_LIGHT_BULB_FLOOR + (1 - STREET_LIGHT_BULB_FLOOR) * palette.nightness;
  for (let i = 0; i < UTILITY_POLE_RATIOS.length; i += 1) {
    if (!LIGHTED_POLE_INDICES.has(i)) continue;
    const baseColumn = Math.trunc((UTILITY_POLE_RATIOS[i] * width) / CELL_SIZE);
    const lowestArmRow = baseRow - UTILITY_POLE_HEIGHT + 4;
    const headRow = Math.max(
      horizonRow - STREET_LIGHT_ABOVE_HORIZON,
      lowestArmRow + STREET_LIGHT_ARM_CLEARANCE,
    );

    ctx.save();
    ctx.beginPath();
    for (let off = 0; off < STREET_LIGHT_HEAD_WIDTH; off += 1) {
      ctx.rect((baseColumn - off) * CELL_SIZE, headRow * CELL_SIZE, CELL_SIZE, CELL_SIZE);
    }
    ctx.rect(
      (baseColumn - STREET_LIGHT_HEAD_WIDTH + 1) * CELL_SIZE,
      (headRow + 1) * CELL_SIZE,
      CELL_SIZE * 2,
      CELL_SIZE,
    );
    ctx.fillStyle = palette.skyBottom;
    ctx.fill();
    ctx.fillStyle = `rgba(0, 0, 0, ${UTILITY_POLE_INK_OPACITY})`;
    ctx.fill();
    ctx.restore();

    if (!palette.isStreetLightOn) continue;

    ctx.fillStyle = `rgba(${STREET_LIGHT_RGB}, ${bulbOpacity})`;
    ctx.fillRect(
      (baseColumn - STREET_LIGHT_HEAD_WIDTH + 1) * CELL_SIZE,
      (headRow + 1) * CELL_SIZE,
      CELL_SIZE * 2,
      CELL_SIZE,
    );

    const centerCol = baseColumn - STREET_LIGHT_HEAD_WIDTH + 1;
    const sub = STREET_LIGHT_GLOW_SUBDIVISION;
    const beamCell = CELL_SIZE / sub;
    const centerX = centerCol * CELL_SIZE;
    const topY = (headRow + 1) * CELL_SIZE;
    const rowSteps = (baseRow - STREET_LIGHT_GLOW_LIFT - headRow - 1) * sub;
    if (rowSteps > 0) {
      const bottomHalfW = (STREET_LIGHT_GLOW_WIDTH / 2) * sub;
      for (let step = 0; step < rowSteps; step += 1) {
        const prog = step / rowSteps;
        const y = topY + step * beamCell;
        if (y >= height) continue;
        const halfW = Math.max(bottomHalfW * prog, 1);
        const vFade = 1 - prog;
        const limit = Math.trunc(halfW);
        ctx.fillStyle = `rgba(${STREET_LIGHT_RGB}, ${palette.nightness * STREET_LIGHT_BEAM_OPACITY * vFade})`;
        ctx.beginPath();
        for (let off = -limit; off <= limit; off += 1) {
          const horiz = Math.abs(off) / halfW;
          const intensity = Math.max((1 - horiz * horiz) * vFade, 0);
          if (intensity <= 0.03) continue;
          if (pseudoRandom(off * 29 + step * 181 + centerCol * 11 + 7) < intensity) {
            ctx.rect(centerX + off * beamCell, y, beamCell, beamCell);
          }
        }
        ctx.fill();
      }
    }

    const poolCenterX = centerCol * CELL_SIZE;
    const poolTopY = (baseRow - STREET_LIGHT_GLOW_LIFT) * CELL_SIZE;
    const halfW = (STREET_LIGHT_GLOW_WIDTH / 2) * sub;
    const depth = STREET_LIGHT_GLOW_DEPTH * sub;
    const halfSpan = Math.trunc(halfW);
    for (let rOff = 0; rOff < STREET_LIGHT_GLOW_DEPTH * sub; rOff += 1) {
      const y = poolTopY + rOff * beamCell;
      if (y >= height) continue;
      const vertical = (rOff - depth / 2) / (depth / 2);
      const rowStrength = Math.max(1 - vertical * vertical, 0);
      ctx.fillStyle = `rgba(${STREET_LIGHT_RGB}, ${palette.nightness * STREET_LIGHT_GLOW_OPACITY * rowStrength * wetFactor})`;
      ctx.beginPath();
      for (let off = -halfSpan; off <= halfSpan; off += 1) {
        const horiz = Math.abs(off) / halfW;
        const intensity = Math.max(1 - horiz * horiz - vertical * vertical, 0);
        if (intensity <= 0.02) continue;
        if (pseudoRandom(off * 13 + rOff * 137 + baseColumn * 7 + 91) < intensity) {
          ctx.rect(poolCenterX + off * beamCell, y, beamCell, beamCell);
        }
      }
      ctx.fill();
    }
  }

  // 13. Bus stop
  drawBusStop(ctx, width, height, palette);

  // 14. Summer road glare
  if (motifs.roadGlare > 0.01) {
    ctx.fillStyle = `rgba(255, 255, 255, ${motifs.roadGlare})`;
    ctx.beginPath();
    for (let row = baseRow + 1; row <= baseRow + 4 && row < rowCount; row += 1) {
      for (let col = 0; col < columnCount; col += 1) {
        if (pseudoRandom(row * 389 + col * 47 + 11) < 0.35) {
          ctx.rect(col * CELL_SIZE, row * CELL_SIZE, CELL_SIZE, CELL_SIZE);
        }
      }
    }
    ctx.fill();
  }

  // 15. Winter frost
  if (motifs.frost > 0.01 && shoreRow < rowCount) {
    ctx.fillStyle = `rgba(${FROST_RGB}, ${0.35 * motifs.frost})`;
    ctx.beginPath();
    for (let row = shoreRow; row < rowCount; row += 1) {
      for (let col = 0; col < columnCount; col += 1) {
        if (pseudoRandom(row * 7703 + col * 59 + 3) < 0.07) {
          ctx.rect(col * CELL_SIZE, row * CELL_SIZE, CELL_SIZE, CELL_SIZE);
        }
      }
    }
    ctx.fill();
  }

  // 16. Snow cover
  if (weather.precipitation.kind === 'snow' && shoreRow < rowCount) {
    const baseCov = snowDensity(weather.precipitation.intensity) / 1.4;
    ctx.fillStyle = `rgba(${SNOW_RGB}, ${SNOW_COVER_OPACITY})`;
    ctx.beginPath();
    for (let row = shoreRow; row < rowCount; row += 1) {
      const depth = (row - shoreRow) / Math.max(rowCount - shoreRow, 1);
      const cov = baseCov * (1 - depth * SNOW_CLEARED_RATIO);
      for (let col = 0; col < columnCount; col += 1) {
        const block = Math.trunc(row / SNOW_PATCH_CELLS) * 4099 + Math.trunc(col / SNOW_PATCH_CELLS) * 17 + 53;
        if (pseudoRandom(block) < cov) {
          ctx.rect(col * CELL_SIZE, row * CELL_SIZE, CELL_SIZE, CELL_SIZE);
        }
      }
    }
    ctx.fill();
  }

  // 17. Fog
  if (weather.isFoggy) {
    const band = Math.trunc(FOG_BAND * rowCount);
    for (let off = -band; off <= band; off += 1) {
      const row = horizonRow + off;
      if (row < 0 || row >= rowCount) continue;
      const opacity = FOG_OPACITY * (1 - Math.abs(off) / band);
      if (opacity <= 0.01) continue;
      ctx.fillStyle = `rgba(255, 255, 255, ${opacity})`;
      ctx.fillRect(0, row * CELL_SIZE, width, CELL_SIZE);
    }
  }

  // 18. Spring cherry petals
  if (motifs.petalCount > 0) {
    const top = rowCount * PETAL_TOP_RATIO;
    const span = rowCount * ROAD_RATIO - top;
    if (span > 0) {
      ctx.fillStyle = `rgba(${PETAL_RGB}, 0.9)`;
      ctx.beginPath();
      for (let i = 0; i < motifs.petalCount; i += 1) {
        const speed = 0.6 + pseudoRandom(i * 7 + 1) * 0.6;
        const travel = tick * speed + pseudoRandom(i * 7 + 2) * span;
        const row = top + (travel % span);
        const sway = Math.sin(tick * 0.35 + i) * 2;
        let col = (pseudoRandom(i * 7 + 3) * columnCount - travel * 0.5 + sway) % columnCount;
        if (col < 0) col += columnCount;
        ctx.rect(Math.trunc(col) * CELL_SIZE, Math.trunc(row) * CELL_SIZE, CELL_SIZE, CELL_SIZE);
      }
      ctx.fill();
    }
  }

  // 19. Autumn dragonflies
  if (motifs.dragonflyCount > 0) {
    const bodyRects: Array<[number, number]> = [];
    const wingRects: Array<[number, number]> = [];
    for (let i = 0; i < motifs.dragonflyCount; i += 1) {
      const bx = 0.15 + pseudoRandom(i * 11 + 1) * 0.7;
      const by = 0.4 + pseudoRandom(i * 11 + 2) * 0.12;
      const x = bx + Math.sin(elapsed * 0.6 + i * 2) * 0.08;
      const y = by + Math.sin(elapsed * 1.3 + i) * 0.02;
      const col = Math.trunc((x * width) / CELL_SIZE);
      const row = Math.trunc((y * height) / CELL_SIZE);
      for (let off = 0; off < 3; off += 1) bodyRects.push([(col + off) * CELL_SIZE, row * CELL_SIZE]);
      const wingRow = (tick + i) % 2 === 0 ? row - 1 : row + 1;
      wingRects.push([(col + 1) * CELL_SIZE, wingRow * CELL_SIZE]);
    }
    ctx.fillStyle = DRAGONFLY_WING_COLOR;
    ctx.beginPath();
    for (const [x, y] of wingRects) ctx.rect(x, y, CELL_SIZE, CELL_SIZE);
    ctx.fill();

    ctx.fillStyle = DRAGONFLY_COLOR;
    ctx.beginPath();
    for (const [x, y] of bodyRects) ctx.rect(x, y, CELL_SIZE, CELL_SIZE);
    ctx.fill();
  }
}

/** Layer 3: Shooting star every 52 seconds at night. */
export function drawShootingStarLayer(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  palette: SkyPalette,
  elapsedSec: number,
  isStill: boolean,
): void {
  if (isStill || palette.nightness <= STAR_VISIBILITY_THRESHOLD) return;
  const cycle = Math.floor(elapsedSec / SHOOTING_STAR_PERIOD);
  const timeInCycle = elapsedSec - cycle * SHOOTING_STAR_PERIOD;
  if (timeInCycle < 0 || timeInCycle >= SHOOTING_STAR_DURATION) return;

  const progress = timeInCycle / SHOOTING_STAR_DURATION;
  const seed = Math.trunc(cycle);
  const startX = 0.08 + pseudoRandom(seed * 13 + 1) * 0.84;
  const startY = 0.04 + pseudoRandom(seed * 13 + 2) * 0.22;
  const direction = pseudoRandom(seed * 13 + 3) < 0.5 ? -1 : 1;
  const slope = 0.45 + pseudoRandom(seed * 13 + 4) * 0.35;

  const travel = progress * SHOOTING_STAR_TRAVEL * width;
  const headX = width * startX + travel * direction;
  const headY = height * startY + travel * slope;
  const fade = Math.min(progress / 0.2, Math.min((1 - progress) / 0.35, 1));

  const headRects: Array<[number, number]> = [];
  const tailRects: Array<[number, number]> = [];
  for (let seg = 0; seg < SHOOTING_STAR_TAIL; seg += 1) {
    const dist = seg * CELL_SIZE;
    const x = snapped(headX - dist * direction);
    const y = snapped(headY - dist * slope);
    if (seg < 3) headRects.push([x, y]);
    else tailRects.push([x, y]);
  }

  ctx.fillStyle = `rgba(255, 251, 236, ${SHOOTING_STAR_TAIL_OPACITY * fade})`;
  ctx.beginPath();
  for (const [x, y] of tailRects) ctx.rect(x, y, CELL_SIZE, CELL_SIZE);
  ctx.fill();

  ctx.fillStyle = `rgba(255, 251, 236, ${SHOOTING_STAR_HEAD_OPACITY * fade})`;
  ctx.beginPath();
  for (const [x, y] of headRects) ctx.rect(x, y, CELL_SIZE, CELL_SIZE);
  ctx.fill();
}

function snowDensity(intensity: RainIntensity): number {
  switch (intensity) {
    case 'light':
      return 0.5;
    case 'moderate':
      return 0.9;
    case 'heavy':
      return 1.4;
  }
}

function rainDropCount(intensity: RainIntensity): number {
  switch (intensity) {
    case 'light':
      return 45;
    case 'moderate':
      return 90;
    case 'heavy':
      return 150;
  }
}

/** Layer 4: Lightning flash + falling rain/snow particles. */
export function drawPrecipitationLayer(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  weather: SkyWeather,
  frame: number,
  elapsedSec: number,
): void {
  if (!isRaining(weather) && !isSnowing(weather) && !weather.hasThunder) return;

  if (weather.hasThunder && elapsedSec > 0) {
    const phase = elapsedSec % LIGHTNING_PERIOD;
    if (phase >= 0 && phase < LIGHTNING_DURATION) {
      const strength = 1 - phase / LIGHTNING_DURATION;
      ctx.fillStyle = `rgba(255, 255, 255, ${strength * 0.5})`;
      ctx.fillRect(0, 0, width, height);
    }
  }

  const columnCount = Math.max(Math.ceil(width / CELL_SIZE), 1);
  const rowCount = Math.max(Math.ceil(height / CELL_SIZE), 1);
  const windStrength = Math.min(weather.windSpeed / STRONG_WIND_SPEED, 1);

  if (weather.precipitation.kind === 'snow') {
    const dropCount = Math.trunc(columnCount * snowDensity(weather.precipitation.intensity));
    const elapsed = frame * RAIN_INTERVAL_SEC;
    ctx.fillStyle = `rgba(${SNOW_RGB}, 0.82)`;
    ctx.beginPath();
    for (let i = 0; i < dropCount; i += 1) {
      const col = Math.trunc(pseudoRandom(i * 3 + 1) * columnCount);
      const speed = 0.6 + pseudoRandom(i * 5 + 2) * 0.8;
      const travel = elapsed * SNOW_SPEED_PER_SECOND * speed;
      const row = Math.trunc(travel + pseudoRandom(i * 7 + 3) * rowCount) % rowCount;
      const slant = row * windStrength * PRECIPITATION_SLANT;
      const sway =
        Math.sin(elapsed * 1.6 + pseudoRandom(i * 11 + 5) * 6.28) * SNOW_SWAY_CELLS;
      let x = (col + sway + slant) % columnCount;
      if (x < 0) x += columnCount;
      ctx.rect(x * CELL_SIZE, row * CELL_SIZE, CELL_SIZE, CELL_SIZE);
    }
    ctx.fill();
  } else if (weather.precipitation.kind === 'rain') {
    const cycleRows = rowCount + RAIN_DROP_LENGTH;
    const dropCount = rainDropCount(weather.precipitation.intensity);
    ctx.save();
    ctx.globalAlpha = getRainStrokeOpacity(weather);
    ctx.fillStyle = RAIN_COLOR;
    ctx.beginPath();
    for (let i = 0; i < dropCount; i += 1) {
      const speed =
        RAIN_SPEED_PER_SEC * RAIN_INTERVAL_SEC * (0.75 + pseudoRandom(i * 7 + 2) * 0.5);
      const phase = pseudoRandom(i * 7 + 3) * cycleRows;
      const travelled = (frame * speed + phase) % cycleRows;
      const headRow = Math.trunc(travelled) - RAIN_DROP_LENGTH;
      const baseCol = Math.trunc(pseudoRandom(i * 7 + 1) * columnCount);
      const headSlant = Math.max(headRow, 0) * windStrength * PRECIPITATION_SLANT;
      const wrapShift = Math.floor((baseCol + headSlant) / columnCount) * columnCount;
      for (let seg = 0; seg < RAIN_DROP_LENGTH; seg += 1) {
        const row = headRow + seg;
        if (row < 0 || row >= rowCount) continue;
        const slant = row * windStrength * PRECIPITATION_SLANT;
        ctx.rect((baseCol + slant - wrapShift) * CELL_SIZE, row * CELL_SIZE, CELL_SIZE, CELL_SIZE);
      }
    }
    ctx.fill();
    ctx.restore();
  }
}
