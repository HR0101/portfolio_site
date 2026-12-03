'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CLEAR_WEATHER,
  fetchOpenMeteoWeather,
  weatherForPreset,
  type SkyWeather,
  type WeatherPresetId,
} from '../../../../../lib/bustime/weather';
import { BUSTIME_STORAGE_KEYS } from '../storage';

const WEATHER_REFRESH_INTERVAL_MS = 15 * 60 * 1000;
const WEATHER_CHECK_INTERVAL_MS = 60 * 1000;

export function useBusTimeWeather(mounted: boolean) {
  const [liveWeather, setLiveWeather] = useState<SkyWeather>(CLEAR_WEATHER);
  const [weatherLastUpdate, setWeatherLastUpdate] = useState<Date | null>(null);
  const [weatherFailedRecently, setWeatherFailedRecently] = useState(false);
  const [weatherPreset, setWeatherPreset] = useState<WeatherPresetId>('live');
  const [windSpeedOverride, setWindSpeedOverride] = useState<number | null>(null);
  const weatherMetaRef = useRef({ lastAttemptMs: 0, failures: 0, inFlight: false });

  const hydrateCachedWeather = useCallback((weather: SkyWeather, updatedAt: Date) => {
    setLiveWeather(weather);
    setWeatherLastUpdate(updatedAt);
  }, []);

  const refreshWeather = useCallback(
    async (force = false) => {
      const meta = weatherMetaRef.current;
      if (meta.inFlight) return;
      const nowMs = Date.now();
      if (!force && weatherLastUpdate && nowMs - weatherLastUpdate.getTime() < WEATHER_REFRESH_INTERVAL_MS) {
        return;
      }
      if (!force && weatherFailedRecently && meta.lastAttemptMs > 0) {
        const exp = Math.min(Math.max(meta.failures - 1, 0), 4);
        const retryMs = Math.min(60_000 * 2 ** exp, WEATHER_REFRESH_INTERVAL_MS);
        if (nowMs - meta.lastAttemptMs < retryMs) return;
      }

      meta.inFlight = true;
      meta.lastAttemptMs = nowMs;
      try {
        const nextWeather = await fetchOpenMeteoWeather();
        setLiveWeather(nextWeather);
        setWeatherFailedRecently(false);
        meta.failures = 0;
        const updated = new Date();
        setWeatherLastUpdate(updated);
        try {
          localStorage.setItem(
            BUSTIME_STORAGE_KEYS.weatherCache,
            JSON.stringify({ version: 1, weather: nextWeather, updatedAt: updated.toISOString() }),
          );
        } catch {
          // ストレージ容量超過時は無視
        }
      } catch {
        setWeatherFailedRecently(true);
        meta.failures += 1;
      } finally {
        meta.inFlight = false;
      }
    },
    [weatherLastUpdate, weatherFailedRecently],
  );

  useEffect(() => {
    if (!mounted) return;
    void refreshWeather(false);
    const id = setInterval(() => void refreshWeather(false), WEATHER_CHECK_INTERVAL_MS);
    return () => clearInterval(id);
  }, [mounted, refreshWeather]);

  const effectiveWeather: SkyWeather = useMemo(() => {
    const base = weatherPreset === 'live' ? liveWeather : weatherForPreset(weatherPreset);
    return windSpeedOverride !== null ? { ...base, windSpeed: windSpeedOverride } : base;
  }, [weatherPreset, liveWeather, windSpeedOverride]);

  return {
    effectiveWeather,
    weatherLastUpdate,
    weatherFailedRecently,
    weatherPreset,
    windSpeedOverride,
    setWeatherPreset,
    setWindSpeedOverride,
    hydrateCachedWeather,
    refreshWeather,
  };
}
