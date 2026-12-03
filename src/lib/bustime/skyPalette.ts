import { getDayOfYear, getDaysInYear, getJapanParts } from './calendar';
import { getSkyObscuration, type SkyWeather } from './weather';

export interface RGB {
  r: number;
  g: number;
  b: number;
}

export function rgb(r: number, g: number, b: number): RGB {
  return { r, g, b };
}

export function mixRgb(a: RGB, b: RGB, ratio: number): RGB {
  const t = Math.min(Math.max(ratio, 0), 1);
  return {
    r: a.r + (b.r - a.r) * t,
    g: a.g + (b.g - a.g) * t,
    b: a.b + (b.b - a.b) * t,
  };
}

export function darkenRgb(c: RGB, amount: number): RGB {
  const factor = 1 - Math.min(Math.max(amount, 0), 1);
  return { r: c.r * factor, g: c.g * factor, b: c.b * factor };
}

export function rgbToCss(c: RGB, opacity = 1): string {
  const r = Math.round(Math.min(Math.max(c.r, 0), 1) * 255);
  const g = Math.round(Math.min(Math.max(c.g, 0), 1) * 255);
  const b = Math.round(Math.min(Math.max(c.b, 0), 1) * 255);
  const a = Math.min(Math.max(opacity, 0), 1);
  if (a >= 0.999) return `rgb(${r}, ${g}, ${b})`;
  return `rgba(${r}, ${g}, ${b}, ${Number(a.toFixed(4))})`;
}

function linearChannel(value: number): number {
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminance(c: RGB): number {
  return (
    0.2126 * linearChannel(c.r) +
    0.7152 * linearChannel(c.g) +
    0.0722 * linearChannel(c.b)
  );
}

export function contrastRatio(a: RGB, b: RGB): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const lighter = Math.max(la, lb);
  const darker = Math.min(la, lb);
  return (lighter + 0.05) / (darker + 0.05);
}

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
export const ALL_SEASONS: Season[] = ['spring', 'summer', 'autumn', 'winter'];
export const YEAR_ORDER: Season[] = ['winter', 'spring', 'summer', 'autumn'];

export const REPRESENTATIVE_MONTH_DAY: Record<Season, { month: number; day: number }> = {
  spring: { month: 4, day: 15 },
  summer: { month: 7, day: 16 },
  autumn: { month: 10, day: 16 },
  winter: { month: 1, day: 15 },
};

const MONTH_START_DAYS = [1, 32, 60, 91, 121, 152, 182, 213, 244, 274, 305, 335];

export function seasonFromMonth(month: number): Season {
  if (month >= 3 && month <= 5) return 'spring';
  if (month >= 6 && month <= 8) return 'summer';
  if (month >= 9 && month <= 11) return 'autumn';
  return 'winter';
}

export interface SeasonalScenery {
  waterTint: RGB;
  waterTintStrength: number;
  waterDarkening: number;
  shore: RGB;
}

const SEASON_SCENERY: Record<Season, SeasonalScenery> = {
  spring: {
    waterTint: rgb(0.1, 0.26, 0.3),
    waterTintStrength: 0.24,
    waterDarkening: 0.2,
    shore: rgb(0.64, 0.58, 0.48),
  },
  summer: {
    waterTint: rgb(0.0, 0.52, 0.46),
    waterTintStrength: 0.4,
    waterDarkening: 0.16,
    shore: rgb(0.72, 0.64, 0.5),
  },
  autumn: {
    waterTint: rgb(0.03, 0.17, 0.28),
    waterTintStrength: 0.28,
    waterDarkening: 0.24,
    shore: rgb(0.6, 0.52, 0.4),
  },
  winter: {
    waterTint: rgb(0.02, 0.07, 0.24),
    waterTintStrength: 0.34,
    waterDarkening: 0.3,
    shore: rgb(0.58, 0.56, 0.52),
  },
};

interface SeasonalFoliage {
  color: RGB;
  highlight: RGB;
  density: number;
}

const SEASON_FOLIAGE: Record<Season, SeasonalFoliage> = {
  spring: { color: rgb(0.96, 0.72, 0.8), highlight: rgb(1.0, 0.88, 0.92), density: 1 },
  summer: { color: rgb(0.2, 0.45, 0.24), highlight: rgb(0.34, 0.6, 0.3), density: 1 },
  autumn: { color: rgb(0.84, 0.34, 0.15), highlight: rgb(0.96, 0.62, 0.2), density: 1 },
  winter: { color: rgb(0.55, 0.4, 0.25), highlight: rgb(0.65, 0.5, 0.32), density: 0 },
};

export const STAR_CLARITY: Record<Season, number> = {
  winter: 1.0,
  autumn: 0.9,
  summer: 0.7,
  spring: 0.55,
};

export interface SeasonBlend {
  earlier: Season;
  later: Season;
  ratio: number;
}

export function seasonWeight(blend: SeasonBlend, season: Season): number {
  let w = 0;
  if (season === blend.earlier) w += 1 - blend.ratio;
  if (season === blend.later) w += blend.ratio;
  return w;
}

export interface DaylightSchedule {
  sunrise: number;
  sunset: number;
  solarNoon: number;
}

const MAKUHARI_LATITUDE = 35.648;
const MAKUHARI_LONGITUDE = 140.042;
const UTC_OFFSET_HOURS = 9;
const SUNRISE_ZENITH_DEG = 90.833;

/** Exact port of MakuhariSun.daylight (NOAA solar equations). */
export function makuhariDaylight(dayOfYear: number, daysInYear = 365): DaylightSchedule {
  const fy = ((2 * Math.PI) / daysInYear) * (dayOfYear - 1);
  const eqTime =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(fy) -
      0.032077 * Math.sin(fy) -
      0.014615 * Math.cos(2 * fy) -
      0.040849 * Math.sin(2 * fy));
  const decl =
    0.006918 -
    0.399912 * Math.cos(fy) +
    0.070257 * Math.sin(fy) -
    0.006758 * Math.cos(2 * fy) +
    0.000907 * Math.sin(2 * fy) -
    0.002697 * Math.cos(3 * fy) +
    0.00148 * Math.sin(3 * fy);

  const latRad = (MAKUHARI_LATITUDE * Math.PI) / 180;
  const zenRad = (SUNRISE_ZENITH_DEG * Math.PI) / 180;
  const cosHa =
    Math.cos(zenRad) / (Math.cos(latRad) * Math.cos(decl)) - Math.tan(latRad) * Math.tan(decl);
  const haDeg = (Math.acos(Math.min(Math.max(cosHa, -1), 1)) * 180) / Math.PI;
  const solarNoonMin = 720 - 4 * MAKUHARI_LONGITUDE - eqTime + UTC_OFFSET_HOURS * 60;
  const halfDaylightMin = 4 * haDeg;
  const sunrise = (solarNoonMin - halfDaylightMin) / 60;
  const sunset = (solarNoonMin + halfDaylightMin) / 60;
  return { sunrise, sunset, solarNoon: (sunrise + sunset) / 2 };
}

export function isSunUp(daylight: DaylightSchedule, hour: number): boolean {
  return hour >= daylight.sunrise && hour <= daylight.sunset;
}

export function celestialProgress(daylight: DaylightSchedule, hour: number): number {
  if (isSunUp(daylight, hour)) {
    return (hour - daylight.sunrise) / (daylight.sunset - daylight.sunrise);
  }
  const nightSpan = 24 - daylight.sunset + daylight.sunrise;
  const elapsed = hour > daylight.sunset ? hour - daylight.sunset : hour + (24 - daylight.sunset);
  return elapsed / nightSpan;
}

export function celestialAltitude(daylight: DaylightSchedule, hour: number): number {
  return Math.sin(celestialProgress(daylight, hour) * Math.PI);
}

export interface SeasonalDay {
  dayOfYear: number;
  daysInYear: number;
  month: number;
  season: Season;
  seasonBlend: SeasonBlend;
  daylight: DaylightSchedule;
}

export function seasonalDayFromOrdinal(dayOfYearInput: number, daysInYearInput = 365): SeasonalDay {
  const daysInYear = daysInYearInput === 366 ? 366 : 365;
  const dayOfYear = Math.min(Math.max(Math.trunc(dayOfYearInput), 1), daysInYear);
  const leapShift = daysInYear === 366 && dayOfYear >= 60 ? 1 : 0;
  let monthIndex = 0;
  for (let i = 0; i < MONTH_START_DAYS.length; i += 1) {
    if (MONTH_START_DAYS[i] <= dayOfYear - leapShift) monthIndex = i;
  }
  const month = monthIndex + 1;
  const season = seasonFromMonth(month);

  let blend: SeasonBlend = { earlier: season, later: season, ratio: 0 };
  for (let i = 0; i < YEAR_ORDER.length; i += 1) {
    const earlier = YEAR_ORDER[i];
    const later = YEAR_ORDER[(i + 1) % YEAR_ORDER.length];
    const emd = REPRESENTATIVE_MONTH_DAY[earlier];
    const lmd = REPRESENTATIVE_MONTH_DAY[later];
    const start = MONTH_START_DAYS[emd.month - 1] + emd.day - 1;
    let end = MONTH_START_DAYS[lmd.month - 1] + lmd.day - 1;
    if (end <= start) end += daysInYear;
    const position = dayOfYear < start ? dayOfYear + daysInYear : dayOfYear;
    if (position >= end) continue;
    const progress = (position - start) / (end - start);
    const eased = progress * progress * (3 - 2 * progress);
    blend = { earlier, later, ratio: eased };
    break;
  }

  return {
    dayOfYear,
    daysInYear,
    month,
    season,
    seasonBlend: blend,
    daylight: makuhariDaylight(dayOfYear, daysInYear),
  };
}

export function seasonalDayForSeason(season: Season): SeasonalDay {
  const md = REPRESENTATIVE_MONTH_DAY[season];
  return seasonalDayFromOrdinal(MONTH_START_DAYS[md.month - 1] + md.day - 1);
}

export function seasonalDayFromDate(date: Date): SeasonalDay {
  const p = getJapanParts(date);
  return seasonalDayFromOrdinal(getDayOfYear(date), getDaysInYear(p.year));
}

type SolarEvent = 'previousMidnight' | 'sunrise' | 'solarNoon' | 'sunset' | 'nextMidnight';

function solarEventHour(event: SolarEvent, daylight: DaylightSchedule): number {
  switch (event) {
    case 'previousMidnight':
      return daylight.solarNoon - 12;
    case 'sunrise':
      return daylight.sunrise;
    case 'solarNoon':
      return daylight.solarNoon;
    case 'sunset':
      return daylight.sunset;
    case 'nextMidnight':
      return daylight.solarNoon + 12;
  }
}

interface SkyColors {
  top: RGB;
  bottom: RGB;
}

interface SkyKeyframe {
  event: SolarEvent;
  offset: number;
  skyTop: RGB;
  skyBottom: RGB;
  nightness: number;
  seasonal?: Partial<Record<Season, SkyColors>>;
}

function makeColors(top: [number, number, number], bottom: [number, number, number]): SkyColors {
  return { top: rgb(top[0], top[1], top[2]), bottom: rgb(bottom[0], bottom[1], bottom[2]) };
}

function daytimeColors(spec: {
  spring: { top: [number, number, number]; bottom: [number, number, number] };
  summer: { top: [number, number, number]; bottom: [number, number, number] };
  autumn: { top: [number, number, number]; bottom: [number, number, number] };
  winter: { top: [number, number, number]; bottom: [number, number, number] };
}): Record<Season, SkyColors> {
  return {
    spring: makeColors(spec.spring.top, spec.spring.bottom),
    summer: makeColors(spec.summer.top, spec.summer.bottom),
    autumn: makeColors(spec.autumn.top, spec.autumn.bottom),
    winter: makeColors(spec.winter.top, spec.winter.bottom),
  };
}

const SKY_KEYFRAMES: SkyKeyframe[] = [
  {
    event: 'previousMidnight',
    offset: 0,
    skyTop: rgb(0.016, 0.024, 0.086),
    skyBottom: rgb(0.161, 0.196, 0.384),
    nightness: 1.0,
  },
  {
    event: 'sunrise',
    offset: -1.25,
    skyTop: rgb(0.043, 0.063, 0.18),
    skyBottom: rgb(0.353, 0.286, 0.478),
    nightness: 0.94,
  },
  {
    event: 'sunrise',
    offset: 0,
    skyTop: rgb(0.243, 0.243, 0.541),
    skyBottom: rgb(0.988, 0.667, 0.396),
    nightness: 0.3,
    seasonal: {
      spring: makeColors([0.4, 0.36, 0.6], [0.98, 0.8, 0.7]),
      autumn: makeColors([0.16, 0.2, 0.5], [0.99, 0.62, 0.32]),
    },
  },
  {
    event: 'sunrise',
    offset: 1.5,
    skyTop: rgb(0.318, 0.596, 0.91),
    skyBottom: rgb(0.878, 0.941, 0.988),
    nightness: 0.0,
    seasonal: daytimeColors({
      spring: { top: [0.47, 0.66, 0.9], bottom: [0.95, 0.9, 0.93] },
      summer: { top: [0.16, 0.56, 0.96], bottom: [0.74, 0.91, 0.99] },
      autumn: { top: [0.31, 0.47, 0.87], bottom: [0.84, 0.89, 0.97] },
      winter: { top: [0.6, 0.72, 0.84], bottom: [0.88, 0.92, 0.95] },
    }),
  },
  {
    event: 'solarNoon',
    offset: -1,
    skyTop: rgb(0.4, 0.671, 0.941),
    skyBottom: rgb(0.851, 0.937, 0.996),
    nightness: 0.0,
    seasonal: daytimeColors({
      spring: { top: [0.53, 0.7, 0.93], bottom: [0.95, 0.91, 0.94] },
      summer: { top: [0.16, 0.6, 0.98], bottom: [0.7, 0.9, 1.0] },
      autumn: { top: [0.33, 0.5, 0.9], bottom: [0.8, 0.88, 0.98] },
      winter: { top: [0.64, 0.76, 0.86], bottom: [0.89, 0.93, 0.96] },
    }),
  },
  {
    event: 'solarNoon',
    offset: 3,
    skyTop: rgb(0.353, 0.635, 0.914),
    skyBottom: rgb(0.98, 0.929, 0.831),
    nightness: 0.0,
    seasonal: daytimeColors({
      spring: { top: [0.5, 0.68, 0.91], bottom: [0.98, 0.9, 0.86] },
      summer: { top: [0.17, 0.57, 0.96], bottom: [0.88, 0.94, 0.9] },
      autumn: { top: [0.32, 0.48, 0.87], bottom: [0.98, 0.88, 0.74] },
      winter: { top: [0.62, 0.73, 0.84], bottom: [0.95, 0.92, 0.87] },
    }),
  },
  {
    event: 'sunset',
    offset: -0.75,
    skyTop: rgb(0.882, 0.482, 0.31),
    skyBottom: rgb(0.996, 0.855, 0.612),
    nightness: 0.1,
    seasonal: {
      spring: makeColors([0.88, 0.64, 0.58], [0.99, 0.9, 0.78]),
      summer: makeColors([0.93, 0.4, 0.2], [1.0, 0.78, 0.45]),
      autumn: makeColors([0.76, 0.3, 0.3], [0.99, 0.7, 0.4]),
    },
  },
  {
    event: 'sunset',
    offset: 0.5,
    skyTop: rgb(0.278, 0.157, 0.353),
    skyBottom: rgb(0.867, 0.416, 0.365),
    nightness: 0.74,
    seasonal: {
      spring: makeColors([0.36, 0.27, 0.42], [0.78, 0.47, 0.5]),
      summer: makeColors([0.31, 0.13, 0.3], [0.92, 0.36, 0.24]),
      autumn: makeColors([0.16, 0.12, 0.34], [0.82, 0.3, 0.25]),
    },
  },
  {
    event: 'sunset',
    offset: 1.5,
    skyTop: rgb(0.055, 0.071, 0.204),
    skyBottom: rgb(0.231, 0.251, 0.443),
    nightness: 1.0,
  },
  {
    event: 'nextMidnight',
    offset: 0,
    skyTop: rgb(0.016, 0.024, 0.086),
    skyBottom: rgb(0.161, 0.196, 0.384),
    nightness: 1.0,
  },
];

const DAY_INK = rgb(0.086, 0.129, 0.208);
const NIGHT_INK = rgb(0.949, 0.965, 0.988);
const DAY_ACCENT = rgb(0.098, 0.361, 0.761);
const NIGHT_ACCENT = rgb(0.216, 0.4, 0.78);
const LIGHT_ACCENT_INK = rgb(1, 1, 1);
const DARK_ACCENT_INK = rgb(0, 0, 0);
const DAY_WARNING = rgb(0.58, 0.23, 0.03);
const NIGHT_WARNING = rgb(1.0, 0.82, 0.58);
const DAY_POSITIVE = rgb(0.122, 0.478, 0.361);
const NIGHT_POSITIVE = rgb(0.58, 0.95, 0.78);
const SUN_TINT = rgb(1.0, 0.973, 0.867);
const MOON_TINT = rgb(0.988, 0.961, 0.867);
const TREE_TRUNK = rgb(0.34, 0.26, 0.2);
const DAY_ROAD = rgb(0.353, 0.361, 0.376);
const DAY_ROAD_LINE = rgb(0.804, 0.796, 0.749);
const DAY_SIGNBOARD = rgb(0.612, 0.745, 0.855);
const DAY_SIGNBOARD_INK = rgb(0.145, 0.29, 0.435);
const GROUND_NIGHT_DARKENING = 0.52;
const GROUND_AMBIENT_BLEND = 0.3;

const DAY_SURFACE_OPACITY = 0.7;
const NIGHT_SURFACE_OPACITY = 0.14;
const DAY_OPAQUE_WHITE_MIX = 0.62;
const NIGHT_OPAQUE_DARKENING = 0.42;
const DAY_SURFACE_BORDER_OPACITY = 0.85;
const NIGHT_SURFACE_BORDER_OPACITY = 0.16;
const FAINT_INK_OPACITY = 0.22;
const DAY_ACCENT_SOFT_OPACITY = 0.14;
const NIGHT_ACCENT_SOFT_OPACITY = 0.3;

export const STREET_LIGHT_NIGHTNESS = 0.22;
const STREET_LIGHT_DAWN_LEAD = 0.5;
export const NIGHT_THRESHOLD = 0.82;

export type SkyColorScheme = 'light' | 'dark' | null;
export type AppearancePreference = 'automatic' | 'system' | 'light' | 'dark';

export interface SkyPalette {
  skyTopComponents: RGB;
  skyBottomComponents: RGB;
  skyTop: string;
  skyBottom: string;
  scenery: SeasonalScenery;
  inkRgb: RGB;
  ink: string;
  inkSecondary: string;
  inkFaint: string;
  surfaceRgb: RGB;
  surfaceAlpha: number;
  surface: string;
  surfaceOpaqueRgb: RGB;
  surfaceOpaque: string;
  surfaceBorder: string;
  accentRgb: RGB;
  accent: string;
  accentInk: string;
  accentReadable: string;
  accentSoft: string;
  warning: string;
  positive: string;
  celestialTintRgb: RGB;
  celestialTint: string;
  shore: string;
  road: string;
  roadLine: string;
  signboard: string;
  signboardInk: string;
  foliage: string;
  foliageHighlight: string;
  foliageDensity: number;
  treeTrunk: string;
  hour: number;
  celestialProgress: number;
  celestialAltitude: number;
  nightness: number;
  isNight: boolean;
  darkSurfaces: boolean;
  isSunUp: boolean;
  isStreetLightOn: boolean;
  starClarity: number;
  day: SeasonalDay;
  daylight: DaylightSchedule;
}

function interpolate(start: number, end: number, ratio: number): number {
  const c = Math.min(Math.max(ratio, 0), 1);
  return start + (end - start) * c;
}

function normalizeHour(hour: number): number {
  const rem = hour % 24;
  return rem < 0 ? rem + 24 : rem;
}

function keyframeHour(kf: SkyKeyframe, daylight: DaylightSchedule): number {
  return solarEventHour(kf.event, daylight) + kf.offset;
}

function surroundingKeyframes(
  hour: number,
  daylight: DaylightSchedule,
): { previous: SkyKeyframe; next: SkyKeyframe; ratio: number } {
  const start = solarEventHour('previousMidnight', daylight);
  let shifted = hour;
  if (shifted < start) shifted += 24;
  else if (shifted >= start + 24) shifted -= 24;

  for (let i = 0; i < SKY_KEYFRAMES.length - 1; i += 1) {
    const previous = SKY_KEYFRAMES[i];
    const next = SKY_KEYFRAMES[i + 1];
    const prevHour = keyframeHour(previous, daylight);
    const nextHour = keyframeHour(next, daylight);
    if (shifted >= prevHour && shifted <= nextHour) {
      const span = nextHour - prevHour;
      const ratio = span > 0 ? (shifted - prevHour) / span : 0;
      return { previous, next, ratio };
    }
  }
  const last = SKY_KEYFRAMES[SKY_KEYFRAMES.length - 1];
  return { previous: last, next: last, ratio: 0 };
}

function keyframeColors(kf: SkyKeyframe, season: Season): SkyColors {
  return kf.seasonal?.[season] ?? { top: kf.skyTop, bottom: kf.skyBottom };
}

/** Exact port of SkyPalette.at(hour:day:colorScheme:). */
export function computeSkyPalette(
  hour: number,
  day: SeasonalDay,
  colorScheme: SkyColorScheme = null,
): SkyPalette {
  const normalizedHour = normalizeHour(hour);
  const daylight = day.daylight;
  const { previous, next, ratio } = surroundingKeyframes(normalizedHour, daylight);
  const blend = day.seasonBlend;

  const earlierScenery = SEASON_SCENERY[blend.earlier];
  const laterScenery = SEASON_SCENERY[blend.later];
  const scenery: SeasonalScenery = {
    waterTint: mixRgb(earlierScenery.waterTint, laterScenery.waterTint, blend.ratio),
    waterTintStrength:
      earlierScenery.waterTintStrength +
      (laterScenery.waterTintStrength - earlierScenery.waterTintStrength) * blend.ratio,
    waterDarkening:
      earlierScenery.waterDarkening +
      (laterScenery.waterDarkening - earlierScenery.waterDarkening) * blend.ratio,
    shore: mixRgb(earlierScenery.shore, laterScenery.shore, blend.ratio),
  };

  const earlierFol = SEASON_FOLIAGE[blend.earlier];
  const laterFol = SEASON_FOLIAGE[blend.later];
  const earlierWeight = earlierFol.density * (1 - blend.ratio);
  const laterWeight = laterFol.density * blend.ratio;
  const totalWeight = earlierWeight + laterWeight;
  const folRatio = totalWeight > 0 ? laterWeight / totalWeight : blend.ratio;
  const foliageInfo: SeasonalFoliage = {
    color: mixRgb(earlierFol.color, laterFol.color, folRatio),
    highlight: mixRgb(earlierFol.highlight, laterFol.highlight, folRatio),
    density: totalWeight,
  };

  const ef = keyframeColors(previous, blend.earlier);
  const et = keyframeColors(next, blend.earlier);
  const lf = keyframeColors(previous, blend.later);
  const lt = keyframeColors(next, blend.later);

  const skyTop = mixRgb(mixRgb(ef.top, et.top, ratio), mixRgb(lf.top, lt.top, ratio), blend.ratio);
  const skyBottom = mixRgb(
    mixRgb(ef.bottom, et.bottom, ratio),
    mixRgb(lf.bottom, lt.bottom, ratio),
    blend.ratio,
  );
  const nightness = previous.nightness + (next.nightness - previous.nightness) * ratio;

  const darkSurfaces = colorScheme !== null ? colorScheme === 'dark' : nightness > NIGHT_THRESHOLD;
  const interfaceNightness = colorScheme === null ? nightness : darkSurfaces ? 1.0 : 0.0;
  const surfaceBase =
    colorScheme === null
      ? skyBottom
      : darkSurfaces
        ? SKY_KEYFRAMES[0].skyBottom
        : rgb(0.94, 0.96, 0.98);
  const accentRgb = mixRgb(DAY_ACCENT, NIGHT_ACCENT, interfaceNightness);
  const accentInkRgb =
    contrastRatio(accentRgb, LIGHT_ACCENT_INK) >= contrastRatio(accentRgb, DARK_ACCENT_INK)
      ? LIGHT_ACCENT_INK
      : DARK_ACCENT_INK;
  const isNight = nightness > NIGHT_THRESHOLD;
  const inkRgb = darkSurfaces ? NIGHT_INK : DAY_INK;
  const surfaceTone = darkSurfaces ? 1 : 0;

  const surfaceRgb = colorScheme === null ? rgb(1, 1, 1) : surfaceBase;
  const surfaceAlpha =
    colorScheme === null
      ? interpolate(DAY_SURFACE_OPACITY, NIGHT_SURFACE_OPACITY, surfaceTone)
      : 0.95;

  const surfaceOpaqueRgb = mixRgb(
    mixRgb(surfaceBase, rgb(1, 1, 1), DAY_OPAQUE_WHITE_MIX),
    darkenRgb(surfaceBase, NIGHT_OPAQUE_DARKENING),
    surfaceTone,
  );

  const celestialTintRgb = mixRgb(SUN_TINT, MOON_TINT, nightness);
  const sunUp = isSunUp(daylight, normalizedHour);
  const isEvening = normalizedHour >= daylight.solarNoon;
  const streetLightOn =
    nightness > STREET_LIGHT_NIGHTNESS &&
    (isEvening || normalizedHour < daylight.sunrise - STREET_LIGHT_DAWN_LEAD);

  const starClarity =
    STAR_CLARITY[blend.earlier] +
    (STAR_CLARITY[blend.later] - STAR_CLARITY[blend.earlier]) * blend.ratio;

  return {
    skyTopComponents: skyTop,
    skyBottomComponents: skyBottom,
    skyTop: rgbToCss(skyTop),
    skyBottom: rgbToCss(skyBottom),
    scenery,
    inkRgb,
    ink: rgbToCss(inkRgb),
    inkSecondary: rgbToCss(inkRgb),
    inkFaint: rgbToCss(inkRgb, FAINT_INK_OPACITY),
    surfaceRgb,
    surfaceAlpha,
    surface: rgbToCss(surfaceRgb, surfaceAlpha),
    surfaceOpaqueRgb,
    surfaceOpaque: rgbToCss(surfaceOpaqueRgb),
    surfaceBorder: rgbToCss(
      rgb(1, 1, 1),
      interpolate(DAY_SURFACE_BORDER_OPACITY, NIGHT_SURFACE_BORDER_OPACITY, surfaceTone),
    ),
    accentRgb,
    accent: rgbToCss(accentRgb),
    accentInk: rgbToCss(accentInkRgb),
    accentReadable: rgbToCss(inkRgb),
    accentSoft: rgbToCss(
      accentRgb,
      interpolate(DAY_ACCENT_SOFT_OPACITY, NIGHT_ACCENT_SOFT_OPACITY, interfaceNightness),
    ),
    warning: rgbToCss(darkSurfaces ? NIGHT_WARNING : DAY_WARNING),
    positive: rgbToCss(darkSurfaces ? NIGHT_POSITIVE : DAY_POSITIVE),
    celestialTintRgb,
    celestialTint: rgbToCss(celestialTintRgb),
    shore: rgbToCss(
      mixRgb(darkenRgb(scenery.shore, nightness * GROUND_NIGHT_DARKENING), skyBottom, GROUND_AMBIENT_BLEND),
    ),
    road: rgbToCss(
      mixRgb(darkenRgb(DAY_ROAD, nightness * GROUND_NIGHT_DARKENING), skyBottom, GROUND_AMBIENT_BLEND),
    ),
    roadLine: rgbToCss(
      mixRgb(darkenRgb(DAY_ROAD_LINE, nightness * GROUND_NIGHT_DARKENING), skyBottom, GROUND_AMBIENT_BLEND),
    ),
    signboard: rgbToCss(
      mixRgb(
        darkenRgb(DAY_SIGNBOARD, nightness * GROUND_NIGHT_DARKENING * 0.55),
        skyBottom,
        GROUND_AMBIENT_BLEND * 0.4,
      ),
    ),
    signboardInk: rgbToCss(
      mixRgb(
        darkenRgb(DAY_SIGNBOARD_INK, nightness * GROUND_NIGHT_DARKENING * 0.4),
        skyBottom,
        GROUND_AMBIENT_BLEND * 0.3,
      ),
    ),
    foliage: rgbToCss(
      mixRgb(
        darkenRgb(foliageInfo.color, nightness * GROUND_NIGHT_DARKENING),
        skyBottom,
        GROUND_AMBIENT_BLEND * 0.5,
      ),
    ),
    foliageHighlight: rgbToCss(
      mixRgb(
        darkenRgb(foliageInfo.highlight, nightness * GROUND_NIGHT_DARKENING),
        skyBottom,
        GROUND_AMBIENT_BLEND * 0.5,
      ),
    ),
    foliageDensity: foliageInfo.density,
    treeTrunk: rgbToCss(
      mixRgb(
        darkenRgb(TREE_TRUNK, nightness * GROUND_NIGHT_DARKENING),
        skyBottom,
        GROUND_AMBIENT_BLEND * 0.5,
      ),
    ),
    hour: normalizedHour,
    celestialProgress: celestialProgress(daylight, normalizedHour),
    celestialAltitude: celestialAltitude(daylight, normalizedHour),
    nightness,
    isNight,
    darkSurfaces,
    isSunUp: sunUp,
    isStreetLightOn: streetLightOn,
    starClarity,
    day,
    daylight,
  };
}

export function resolveColorSchemeOverride(
  pref: AppearancePreference,
  systemScheme: 'light' | 'dark',
): SkyColorScheme {
  switch (pref) {
    case 'automatic':
      return null;
    case 'system':
      return systemScheme;
    case 'light':
      return 'light';
    case 'dark':
      return 'dark';
  }
}

export function skyPaletteAtDate(
  date: Date,
  colorScheme: SkyColorScheme = null,
  forcedSeason?: Season | null,
): SkyPalette {
  const p = getJapanParts(date);
  const hour = p.hour + p.minute / 60;
  const day = forcedSeason ? seasonalDayForSeason(forcedSeason) : seasonalDayFromDate(date);
  return computeSkyPalette(hour, day, colorScheme);
}

export function skyComponentsAt(palette: SkyPalette, ratio: number, weather: SkyWeather): RGB {
  const clear = mixRgb(palette.skyTopComponents, palette.skyBottomComponents, ratio);
  const overcast = darkenRgb(rgb(0.36, 0.42, 0.48), palette.nightness * 0.85);
  return mixRgb(clear, overcast, getSkyObscuration(weather) * 0.95);
}

export function quantizedSkyColors(palette: SkyPalette, steps: number, weather: SkyWeather): string[] {
  if (steps <= 1) return [rgbToCss(skyComponentsAt(palette, 0, weather))];
  const colors: string[] = [];
  for (let i = 0; i < steps; i += 1) {
    const ratio = i / (steps - 1);
    colors.push(rgbToCss(skyComponentsAt(palette, ratio, weather)));
  }
  return colors;
}

export function quantizedWaterColors(
  palette: SkyPalette,
  steps: number,
  weather: SkyWeather,
): string[] {
  if (steps <= 1) return [palette.skyTop];
  const waterTint = darkenRgb(
    palette.scenery.waterTint,
    palette.nightness * GROUND_NIGHT_DARKENING,
  );
  const colors: string[] = [];
  for (let i = 0; i < steps; i += 1) {
    const ratio = i / (steps - 1);
    const reflected = skyComponentsAt(palette, ratio, weather);
    const c = mixRgb(
      darkenRgb(reflected, palette.scenery.waterDarkening),
      waterTint,
      palette.scenery.waterTintStrength,
    );
    colors.push(rgbToCss(c));
  }
  return colors;
}

export const CARD_OPACITY_MIN = 0;
export const CARD_OPACITY_MAX = 1;
export const CARD_OPACITY_STANDARD = 0.5;
export const CARD_OPACITY_DENSE_BOOST = 0.25;

export function computeCardCoverage(
  value: number,
  isDense: boolean,
  reduceTransparency: boolean,
): number {
  if (reduceTransparency) return CARD_OPACITY_MAX;
  const boosted = value + (isDense ? CARD_OPACITY_DENSE_BOOST : 0);
  return Math.min(Math.max(boosted, CARD_OPACITY_MIN), CARD_OPACITY_MAX);
}

/** Source-over composite of surfaceOpaque@coverage over surface, matching SwiftUI ZStack fill. */
export function compositeCardBackground(
  palette: SkyPalette,
  cardOpacity: number,
  isDense: boolean,
  reduceTransparency: boolean,
): string {
  const sA = computeCardCoverage(cardOpacity, isDense, reduceTransparency);
  const dA = palette.surfaceAlpha;
  const outA = sA + dA * (1 - sA);
  if (outA <= 0.001) return 'transparent';
  const s = palette.surfaceOpaqueRgb;
  const d = palette.surfaceRgb;
  const outR = (s.r * sA + d.r * dA * (1 - sA)) / outA;
  const outG = (s.g * sA + d.g * dA * (1 - sA)) / outA;
  const outB = (s.b * sA + d.b * dA * (1 - sA)) / outA;
  return rgbToCss({ r: outR, g: outG, b: outB }, outA);
}
