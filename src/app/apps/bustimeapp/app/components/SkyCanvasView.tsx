'use client';

import { useEffect, useRef } from 'react';
import type { SkyPalette } from '../../../../../lib/bustime/skyPalette';
import {
  ANIMATION_INTERVAL_SEC,
  APPLE_EPOCH_MS,
  drawPrecipitationLayer,
  drawSeaSceneLayer,
  drawShootingStarLayer,
  drawStaticLayer,
  RAIN_INTERVAL_SEC,
  SHOOTING_STAR_INTERVAL_SEC,
} from '../../../../../lib/bustime/skyRenderer';
import { isRaining, isSnowing, type SkyWeather } from '../../../../../lib/bustime/weather';

interface SkyCanvasViewProps {
  palette: SkyPalette;
  weather: SkyWeather;
  nowDate: Date;
  isStill: boolean;
  className?: string;
}

/**
 * 4-layer pixel-art ocean, beach, sky, weather & season Canvas matching SkyBackground.swift.
 * Caches the static and 400ms sea layers on offscreen canvases so precipitation and shooting stars
 * composite smoothly at low CPU cost.
 */
export function SkyCanvasView({
  palette,
  weather,
  nowDate,
  isStill,
  className,
}: SkyCanvasViewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const staticCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const seaCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef({ palette, weather, nowDate, isStill });
  stateRef.current = { palette, weather, nowDate, isStill };

  const sizeRef = useRef({ width: 0, height: 0, dpr: 1 });
  const lastStaticKeyRef = useRef('');
  const lastSeaTickRef = useRef(-1);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!staticCanvasRef.current) staticCanvasRef.current = document.createElement('canvas');
    if (!seaCanvasRef.current) seaCanvasRef.current = document.createElement('canvas');

    const getPaletteKey = () => {
      const s = stateRef.current;
      return [
        sizeRef.current.width,
        sizeRef.current.height,
        s.palette.hour.toFixed(4),
        s.palette.day.dayOfYear,
        s.palette.day.daysInYear,
        s.weather.cloudCover.toFixed(2),
        JSON.stringify(s.weather.precipitation),
        s.weather.isFoggy ? 1 : 0,
        s.weather.hasThunder ? 1 : 0,
        s.weather.windSpeed.toFixed(1),
        s.nowDate.toISOString().slice(0, 10),
      ].join('|');
    };

    const ensureStaticAndSea = (forceSea: boolean) => {
      const { width, height, dpr } = sizeRef.current;
      if (width <= 0 || height <= 0) return;
      const staticCanvas = staticCanvasRef.current!;
      const seaCanvas = seaCanvasRef.current!;
      const staticKey = getPaletteKey();
      const s = stateRef.current;

      const pixelW = Math.max(1, Math.round(width * dpr));
      const pixelH = Math.max(1, Math.round(height * dpr));

      let staticRebuilt = false;
      if (staticCanvas.width !== pixelW || staticCanvas.height !== pixelH || lastStaticKeyRef.current !== staticKey) {
        staticCanvas.width = pixelW;
        staticCanvas.height = pixelH;
        const sCtx = staticCanvas.getContext('2d');
        if (sCtx) {
          sCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
          sCtx.clearRect(0, 0, width, height);
          drawStaticLayer(sCtx, width, height, s.palette, s.weather, s.nowDate);
        }
        lastStaticKeyRef.current = staticKey;
        staticRebuilt = true;
      }

      const elapsedSec = (Date.now() - APPLE_EPOCH_MS) / 1000;
      const tick = s.isStill ? 0 : Math.trunc(elapsedSec / ANIMATION_INTERVAL_SEC);
      if (
        forceSea ||
        staticRebuilt ||
        seaCanvas.width !== pixelW ||
        seaCanvas.height !== pixelH ||
        lastSeaTickRef.current !== tick
      ) {
        seaCanvas.width = pixelW;
        seaCanvas.height = pixelH;
        const seaCtx = seaCanvas.getContext('2d');
        if (seaCtx) {
          seaCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
          seaCtx.clearRect(0, 0, width, height);
          drawSeaSceneLayer(seaCtx, width, height, s.palette, s.weather, s.nowDate, tick, s.isStill);
        }
        lastSeaTickRef.current = tick;
      }
    };

    const composite = () => {
      const { width, height, dpr } = sizeRef.current;
      if (width <= 0 || height <= 0) return;
      ensureStaticAndSea(false);

      const pixelW = Math.max(1, Math.round(width * dpr));
      const pixelH = Math.max(1, Math.round(height * dpr));
      if (canvas.width !== pixelW || canvas.height !== pixelH) {
        canvas.width = pixelW;
        canvas.height = pixelH;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, pixelW, pixelH);
      ctx.drawImage(staticCanvasRef.current!, 0, 0);
      ctx.drawImage(seaCanvasRef.current!, 0, 0);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const s = stateRef.current;
      const elapsedSec = (Date.now() - APPLE_EPOCH_MS) / 1000;
      drawShootingStarLayer(ctx, width, height, s.palette, elapsedSec, s.isStill);
      const rainFrame = s.isStill ? 0 : Math.trunc(elapsedSec / RAIN_INTERVAL_SEC);
      drawPrecipitationLayer(ctx, width, height, s.weather, rainFrame, s.isStill ? 0 : elapsedSec);
    };

    const updateSize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      sizeRef.current = { width: rect.width, height: rect.height, dpr };
      composite();
    };

    const ro = new ResizeObserver(updateSize);
    ro.observe(canvas);
    updateSize();

    let seaTimer: ReturnType<typeof setInterval> | null = null;
    let starTimer: ReturnType<typeof setInterval> | null = null;
    let rainTimer: ReturnType<typeof setInterval> | null = null;

    const clearTimers = () => {
      if (seaTimer) clearInterval(seaTimer);
      if (starTimer) clearInterval(starTimer);
      if (rainTimer) clearInterval(rainTimer);
      seaTimer = null;
      starTimer = null;
      rainTimer = null;
    };

    const setupTimers = () => {
      clearTimers();
      if (document.hidden || stateRef.current.isStill) return;
      seaTimer = setInterval(composite, ANIMATION_INTERVAL_SEC * 1000);
      if (stateRef.current.palette.nightness > 0.22) {
        starTimer = setInterval(composite, SHOOTING_STAR_INTERVAL_SEC * 1000);
      }
      const w = stateRef.current.weather;
      if (isRaining(w) || isSnowing(w) || w.hasThunder) {
        rainTimer = setInterval(composite, RAIN_INTERVAL_SEC * 1000);
      }
    };

    const onVisibility = () => {
      if (document.hidden) clearTimers();
      else {
        composite();
        setupTimers();
      }
    };

    setupTimers();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearTimers();
      ro.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [palette, weather, nowDate, isStill]);

  return (
    <canvas
      ref={canvasRef}
      className={className}
      aria-hidden="true"
      style={{
        display: 'block',
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
      }}
    />
  );
}
