export type RainIntensity = 'light' | 'moderate' | 'heavy';

export type SkyPrecipitation =
  | { kind: 'none' }
  | { kind: 'rain'; intensity: RainIntensity }
  | { kind: 'snow'; intensity: RainIntensity };

export interface SkyWeather {
  precipitation: SkyPrecipitation;
  cloudCover: number;
  isFoggy: boolean;
  hasThunder: boolean;
  windSpeed: number;
}

export const CLEAR_WEATHER: SkyWeather = {
  precipitation: { kind: 'none' },
  cloudCover: 0,
  isFoggy: false,
  hasThunder: false,
  windSpeed: 0,
};

export function makeRainWeather(intensity: RainIntensity, windSpeed = 0): SkyWeather {
  return {
    precipitation: { kind: 'rain', intensity },
    cloudCover: 0.9,
    isFoggy: false,
    hasThunder: false,
    windSpeed,
  };
}

export function makeSnowWeather(intensity: RainIntensity, windSpeed = 0): SkyWeather {
  return {
    precipitation: { kind: 'snow', intensity },
    cloudCover: 0.9,
    isFoggy: false,
    hasThunder: false,
    windSpeed,
  };
}

export function getSkyObscuration(weather: SkyWeather): number {
  let precipCover = 0;
  if (weather.precipitation.kind !== 'none') {
    switch (weather.precipitation.intensity) {
      case 'light':
        precipCover = 0.55;
        break;
      case 'moderate':
        precipCover = 0.8;
        break;
      case 'heavy':
        precipCover = 1;
        break;
    }
  }
  const cloud = Math.min(Math.max(weather.cloudCover, 0), 1);
  return Math.max(cloud, precipCover);
}

export function getCelestialVisibility(weather: SkyWeather): number {
  return (1 - getSkyObscuration(weather)) ** 2;
}

export function getRainStrokeOpacity(weather: SkyWeather): number {
  if (weather.precipitation.kind !== 'rain') return 0;
  switch (weather.precipitation.intensity) {
    case 'light':
      return 0.5;
    case 'moderate':
      return 0.65;
    case 'heavy':
      return 0.8;
  }
}

export function isRaining(weather: SkyWeather): boolean {
  return weather.precipitation.kind === 'rain';
}

export function isSnowing(weather: SkyWeather): boolean {
  return weather.precipitation.kind === 'snow';
}

const DRIZZLE_CODES = new Set([51, 53, 55, 56, 57]);
const RAIN_CODES = new Set([61, 63, 65, 66, 67]);
const SHOWER_CODES = new Set([80, 81, 82]);
const THUNDERSTORM_CODES = new Set([95, 96, 99]);
const SNOW_CODES = new Set([71, 73, 75, 77, 85, 86]);
const FOG_CODES = new Set([45, 48]);

export function intensityFromMm(millimetersPerHour: number): RainIntensity {
  if (millimetersPerHour >= 4.0) return 'heavy';
  if (millimetersPerHour >= 1.0) return 'moderate';
  return 'light';
}

/** Interpret WMO code and Open-Meteo metrics into SkyWeather (exact match to WeatherCodeInterpreter). */
export function interpretWeatherCode(
  code: number,
  precipitation: number,
  cloudCover = 0,
  windSpeed = 0,
): SkyWeather {
  const weather: SkyWeather = {
    precipitation: { kind: 'none' },
    cloudCover: Math.min(Math.max(cloudCover / 100, 0), 1),
    isFoggy: FOG_CODES.has(code),
    hasThunder: THUNDERSTORM_CODES.has(code),
    windSpeed: Math.max(windSpeed, 0),
  };

  if (SNOW_CODES.has(code)) {
    weather.precipitation = { kind: 'snow', intensity: intensityFromMm(precipitation) };
  } else if (
    DRIZZLE_CODES.has(code) ||
    RAIN_CODES.has(code) ||
    SHOWER_CODES.has(code) ||
    THUNDERSTORM_CODES.has(code)
  ) {
    weather.precipitation = {
      kind: 'rain',
      intensity: THUNDERSTORM_CODES.has(code) ? 'heavy' : intensityFromMm(precipitation),
    };
  }

  return weather;
}

export const OPEN_METEO_URL =
  'https://api.open-meteo.com/v1/forecast?latitude=35.6485608&longitude=140.0416924&current=weather_code,precipitation,cloud_cover,wind_speed_10m&timezone=Asia/Tokyo';

export async function fetchOpenMeteoWeather(): Promise<SkyWeather> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(OPEN_METEO_URL, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as {
      current?: {
        weather_code?: number;
        precipitation?: number;
        cloud_cover?: number;
        wind_speed_10m?: number;
      };
    };
    const cur = data.current;
    if (
      !cur ||
      typeof cur.weather_code !== 'number' ||
      typeof cur.precipitation !== 'number' ||
      typeof cur.cloud_cover !== 'number' ||
      typeof cur.wind_speed_10m !== 'number'
    ) {
      throw new Error('Invalid Open-Meteo payload');
    }
    return interpretWeatherCode(
      cur.weather_code,
      cur.precipitation,
      cur.cloud_cover,
      cur.wind_speed_10m,
    );
  } finally {
    clearTimeout(timer);
  }
}

export type WeatherPresetId =
  | 'live'
  | 'clear'
  | 'cloudy'
  | 'fog'
  | 'rain-light'
  | 'rain-moderate'
  | 'rain-heavy'
  | 'thunder'
  | 'snow-light'
  | 'snow-heavy';

export function weatherForPreset(preset: Exclude<WeatherPresetId, 'live'>): SkyWeather {
  switch (preset) {
    case 'clear':
      return { ...CLEAR_WEATHER };
    case 'cloudy':
      return { ...CLEAR_WEATHER, cloudCover: 0.78, windSpeed: 4 };
    case 'fog':
      return { ...CLEAR_WEATHER, cloudCover: 0.65, isFoggy: true, windSpeed: 1.5 };
    case 'rain-light':
      return makeRainWeather('light', 3);
    case 'rain-moderate':
      return makeRainWeather('moderate', 6);
    case 'rain-heavy':
      return makeRainWeather('heavy', 10);
    case 'thunder':
      return { ...makeRainWeather('heavy', 13), hasThunder: true };
    case 'snow-light':
      return makeSnowWeather('light', 2);
    case 'snow-heavy':
      return makeSnowWeather('heavy', 7);
  }
}
