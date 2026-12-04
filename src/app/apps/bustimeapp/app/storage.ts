import type { CSSProperties } from 'react';
import { detectBrowserLocale, type BusLocale } from '../../../../lib/bustime/l10n';
import type { BusStopId } from '../../../../lib/bustime/schedule';
import type { SearchType, ServiceDay } from '../../../../lib/bustime/search';
import {
  CARD_OPACITY_MAX,
  CARD_OPACITY_MIN,
  CARD_OPACITY_STANDARD,
  compositeCardBackground,
  rgbToCss,
  type AppearancePreference,
  type RGB,
  type SkyPalette,
} from '../../../../lib/bustime/skyPalette';
import type { SkyWeather } from '../../../../lib/bustime/weather';
import type { NotificationPermissionState, ScheduledBusNotification } from './components/Sheets';

export const BUSTIME_STORAGE_KEYS = {
  preferredPartner: 'bustime:preferredPartnerStop',
  serviceDay: 'bustime:home.serviceDay',
  searchType: 'bustime:home.searchType',
  searchTime: 'bustime:home.searchTime',
  prefersLiveActivity: 'bustime:prefersLiveActivity',
  cardOpacity: 'bustime:skyCardOpacity',
  appearance: 'bustime:appearancePreference',
  notifications: 'bustime:scheduledBusNotifications',
  weatherCache: 'bustime:weatherCache.v1',
  locale: 'bustime:locale',
} as const;

export interface RestoredBusTimeState {
  locale: BusLocale;
  preferredPartner: BusStopId;
  serviceDay: ServiceDay;
  searchType: SearchType;
  searchTime: Date;
  appearancePref: AppearancePreference;
  cardOpacity: number;
  prefersLiveActivity: boolean;
  notifications: ScheduledBusNotification[];
  cachedWeather: { weather: SkyWeather; updatedAt: Date } | null;
}

export interface PersistedBusTimePrefs {
  preferredPartner: BusStopId;
  serviceDay: ServiceDay;
  searchType: SearchType;
  searchTime: Date;
  appearancePref: AppearancePreference;
  cardOpacity: number;
  prefersLiveActivity: boolean;
  scheduledNotifications: ScheduledBusNotification[];
  locale: BusLocale;
}

export function resolveBrowserNotificationPermission(): NotificationPermissionState {
  if (typeof Notification === 'undefined') return 'unsupported';
  if (Notification.permission === 'granted') return 'authorized';
  if (Notification.permission === 'denied') return 'denied';
  return 'notDetermined';
}

export function restoreBusTimeStorage(initialNow: Date): RestoredBusTimeState {
  const restored: RestoredBusTimeState = {
    locale: detectBrowserLocale(),
    preferredPartner: 'station',
    serviceDay: 'today',
    searchType: 'departure',
    searchTime: initialNow,
    appearancePref: 'automatic',
    cardOpacity: CARD_OPACITY_STANDARD,
    prefersLiveActivity: true,
    notifications: [],
    cachedWeather: null,
  };

  try {
    const savedLocale = localStorage.getItem(BUSTIME_STORAGE_KEYS.locale);
    if (savedLocale === 'ja' || savedLocale === 'en' || savedLocale === 'zh-Hans') {
      restored.locale = savedLocale;
    }

    const savedPartner = localStorage.getItem(BUSTIME_STORAGE_KEYS.preferredPartner);
    if (savedPartner === 'station' || savedPartner === 'yokado') {
      restored.preferredPartner = savedPartner;
    }

    const savedDay = localStorage.getItem(BUSTIME_STORAGE_KEYS.serviceDay);
    if (savedDay === 'today' || savedDay === 'otherWeekday') {
      restored.serviceDay = savedDay;
    }

    const savedType = localStorage.getItem(BUSTIME_STORAGE_KEYS.searchType);
    if (savedType === 'departure' || savedType === 'arrival') {
      restored.searchType = savedType;
    }

    const savedTimeStr = localStorage.getItem(BUSTIME_STORAGE_KEYS.searchTime);
    if (savedTimeStr) {
      const parsedDate = new Date(savedTimeStr);
      if (!Number.isNaN(parsedDate.getTime()) && parsedDate.getTime() >= initialNow.getTime()) {
        restored.searchTime = parsedDate;
      }
    }

    const savedAppearance = localStorage.getItem(BUSTIME_STORAGE_KEYS.appearance);
    if (
      savedAppearance === 'automatic' ||
      savedAppearance === 'system' ||
      savedAppearance === 'light' ||
      savedAppearance === 'dark'
    ) {
      restored.appearancePref = savedAppearance;
    }

    const savedOpacity = localStorage.getItem(BUSTIME_STORAGE_KEYS.cardOpacity);
    if (savedOpacity !== null) {
      const parsed = Number(savedOpacity);
      if (Number.isFinite(parsed)) {
        restored.cardOpacity = Math.min(Math.max(parsed, CARD_OPACITY_MIN), CARD_OPACITY_MAX);
      }
    }

    const savedLA = localStorage.getItem(BUSTIME_STORAGE_KEYS.prefersLiveActivity);
    if (savedLA !== null) {
      restored.prefersLiveActivity = savedLA === 'true';
    }

    const savedNotifs = localStorage.getItem(BUSTIME_STORAGE_KEYS.notifications);
    if (savedNotifs) {
      const parsed = JSON.parse(savedNotifs) as ScheduledBusNotification[];
      if (Array.isArray(parsed)) {
        restored.notifications = parsed
          .filter((item) => item.notificationDateMs >= initialNow.getTime())
          .sort((a, b) => a.notificationDateMs - b.notificationDateMs);
      }
    }

    const savedWeather = localStorage.getItem(BUSTIME_STORAGE_KEYS.weatherCache);
    if (savedWeather) {
      const parsed = JSON.parse(savedWeather) as {
        version?: number;
        weather?: SkyWeather;
        updatedAt?: string;
      };
      if (parsed.version === 1 && parsed.weather && parsed.updatedAt) {
        const updatedAt = new Date(parsed.updatedAt);
        if (!Number.isNaN(updatedAt.getTime()) && updatedAt.getTime() <= initialNow.getTime() + 300_000) {
          restored.cachedWeather = { weather: parsed.weather, updatedAt };
        }
      }
    }
  } catch {
    // 破損した localStorage 項目は無視して既定値で継続する
  }

  return restored;
}

export function persistBusTimeStorage(prefs: PersistedBusTimePrefs): void {
  try {
    localStorage.setItem(BUSTIME_STORAGE_KEYS.preferredPartner, prefs.preferredPartner);
    localStorage.setItem(BUSTIME_STORAGE_KEYS.serviceDay, prefs.serviceDay);
    localStorage.setItem(BUSTIME_STORAGE_KEYS.searchType, prefs.searchType);
    localStorage.setItem(BUSTIME_STORAGE_KEYS.searchTime, prefs.searchTime.toISOString());
    localStorage.setItem(BUSTIME_STORAGE_KEYS.appearance, prefs.appearancePref);
    localStorage.setItem(BUSTIME_STORAGE_KEYS.cardOpacity, String(prefs.cardOpacity));
    localStorage.setItem(BUSTIME_STORAGE_KEYS.prefersLiveActivity, String(prefs.prefersLiveActivity));
    localStorage.setItem(BUSTIME_STORAGE_KEYS.notifications, JSON.stringify(prefs.scheduledNotifications));
    localStorage.setItem(BUSTIME_STORAGE_KEYS.locale, prefs.locale);
  } catch {
    // ストレージ容量超過・プライベートモード時は無視する
  }
}

export function buildSkyCssVars(
  palette: SkyPalette,
  cardOpacity: number,
  reduceTransparency: boolean,
): CSSProperties {
  const vars: Record<string, string> = {
    '--sky-ink': palette.ink,
    '--sky-ink-secondary': palette.inkSecondary,
    '--sky-ink-faint': palette.inkFaint,
    '--sky-surface-opaque': palette.surfaceOpaque,
    '--sky-surface-border': palette.surfaceBorder,
    '--sky-accent': palette.accent,
    '--sky-accent-ink': palette.accentInk,
    '--sky-accent-readable': palette.accentReadable,
    '--sky-accent-soft': palette.accentSoft,
    '--sky-warning': palette.warning,
    '--sky-positive': palette.positive,
    '--sky-card-bg': compositeCardBackground(palette, cardOpacity, false, reduceTransparency),
    '--sky-card-dense-bg': compositeCardBackground(palette, cardOpacity, true, reduceTransparency),
    '--sky-outline-normal': rgbToCss(palette.inkRgb, 0.22),
    '--sky-outline-emphasized': rgbToCss(palette.inkRgb, 0.65),
    '--sky-chip-selected-bg': rgbToCss(palette.inkRgb, 0.14),
    '--sky-chip-selected-outline': rgbToCss(palette.inkRgb, 0.36),
    '--sky-tabbar-bg': palette.darkSurfaces ? 'rgba(28, 34, 52, 0.72)' : 'rgba(255, 255, 255, 0.72)',
    '--sky-tabbar-active-pill': palette.darkSurfaces ? 'rgba(255, 255, 255, 0.16)' : 'rgba(0, 0, 0, 0.08)',
    '--sky-tab-active-color': palette.accent,
    '--sky-tab-cutout': palette.darkSurfaces ? '#1c2234' : '#f4f6f9',
    colorScheme: palette.darkSurfaces ? 'dark' : 'light',
  };
  return vars as CSSProperties;
}

export function syncThemeColorMeta(skyTop: RGB): () => void {
  const channel = (value: number) =>
    Math.round(Math.min(Math.max(value, 0), 1) * 255)
      .toString(16)
      .padStart(2, '0');
  const hex = `#${channel(skyTop.r)}${channel(skyTop.g)}${channel(skyTop.b)}`;
  const existing = Array.from(document.querySelectorAll('meta[name="theme-color"]')) as HTMLMetaElement[];
  const snapshot = existing.map((el) => ({ el, content: el.content, media: el.media }));
  let created: HTMLMetaElement | null = null;
  if (existing.length > 0) {
    for (const el of existing) el.content = hex;
  } else {
    created = document.createElement('meta');
    created.name = 'theme-color';
    created.content = hex;
    document.head.appendChild(created);
  }
  return () => {
    if (created) created.remove();
    for (const item of snapshot) {
      item.el.content = item.content;
      item.el.media = item.media;
    }
  };
}
