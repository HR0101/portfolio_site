'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  departureDateForCurrentServiceDay,
  formatNotificationDate,
  formatRemainingTime,
  notificationDate,
} from '../../../../lib/bustime/calendar';
import { detectBrowserLocale, t, type BusLocale } from '../../../../lib/bustime/l10n';
import {
  BUS_ROUTES,
  BUS_STOPS,
  findBusRoute,
  HOME_STOP,
  TIMETABLES,
  type Bus,
  type BusRouteId,
  type BusStopId,
  type GeoPoint,
} from '../../../../lib/bustime/schedule';
import {
  getAvailableDestinations,
  getAvailableOrigins,
  getHolidayMessage,
  getIsRealtimeContext,
  getNotificationUnavailableReason,
  getSelectableRoutes,
  getServiceDayNotice,
  initialArrivalDeadline,
  performBusSearch,
  refreshRouteAvailability,
  resolveLocationRoute,
  routeFromTimeOfDay,
  canSwapEndpoints as checkCanSwapEndpoints,
  type RouteDecision,
  type SearchType,
  type ServiceDay,
} from '../../../../lib/bustime/search';
import {
  CARD_OPACITY_MAX,
  CARD_OPACITY_MIN,
  CARD_OPACITY_STANDARD,
  compositeCardBackground,
  resolveColorSchemeOverride,
  rgbToCss,
  skyPaletteAtDate,
  type AppearancePreference,
  type RGB,
  type Season,
} from '../../../../lib/bustime/skyPalette';
import {
  CLEAR_WEATHER,
  fetchOpenMeteoWeather,
  type SkyWeather,
  type WeatherPresetId,
  weatherForPreset,
} from '../../../../lib/bustime/weather';
import styles from './bustimeapp.module.css';
import { HomeTab } from './components/HomeTab';
import {
  LiveActivityOverlay,
  type ActiveLiveActivity,
  type ActivePushBanner,
} from './components/LiveActivityOverlay';
import { PreviewDrawer, type SimGpsOption } from './components/PreviewDrawer';
import {
  AlertDialog,
  NotificationManagementSheet,
  NotificationOptionsSheet,
  SettingsSheet,
  TimePickerSheet,
  TutorialSheet,
  type NotificationPermissionState,
  type ScheduledBusNotification,
} from './components/Sheets';
import { SkyCanvasView } from './components/SkyCanvasView';
import { SkyIcon } from './components/SkyIcon';
import { TimetableTab } from './components/TimetableTab';

type MainTab = 'home' | 'timetable';

type ActiveSheet =
  | { kind: 'notifications' }
  | { kind: 'settings' }
  | { kind: 'tutorial' }
  | { kind: 'timePicker' }
  | { kind: 'notificationOptions'; bus: Bus }
  | null;

interface AlertState {
  title: string;
  message: string;
}

const STORAGE_KEYS = {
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
};

const SSR_ANCHOR_DATE = new Date('2026-07-16T07:52:00+09:00');
const WEATHER_REFRESH_INTERVAL_MS = 15 * 60 * 1000;
const WEATHER_CHECK_INTERVAL_MS = 60 * 1000;

export function BusTimeWebApp() {
  // Deterministic SSR initial state, then switch immediately to real live state after mount.
  const [mounted, setMounted] = useState(false);
  const [liveClockEnabled, setLiveClockEnabled] = useState(true);
  const [clockDate, setClockDate] = useState<Date>(SSR_ANCHOR_DATE);
  const [forcedSeason, setForcedSeason] = useState<Season | null>(null);
  const [locale, setLocale] = useState<BusLocale>('ja');

  // System / simulation settings
  const [systemScheme, setSystemScheme] = useState<'light' | 'dark'>('light');
  const [systemReducedMotion, setSystemReducedMotion] = useState(false);
  const [appearancePref, setAppearancePref] = useState<AppearancePreference>('automatic');
  const [cardOpacity, setCardOpacity] = useState<number>(CARD_OPACITY_STANDARD);
  const [prefersLiveActivity, setPrefersLiveActivity] = useState(true);

  // Accessibility simulation toggles
  const [largeText, setLargeText] = useState(false);
  const [showButtonShapes, setShowButtonShapes] = useState(false);
  const [differentiateWithoutColor, setDifferentiateWithoutColor] = useState(false);
  const [reduceTransparency, setReduceTransparency] = useState(false);
  const [reduceMotionSim, setReduceMotionSim] = useState(false);

  // Weather state
  const [liveWeather, setLiveWeather] = useState<SkyWeather>(CLEAR_WEATHER);
  const [weatherLastUpdate, setWeatherLastUpdate] = useState<Date | null>(null);
  const [weatherFailedRecently, setWeatherFailedRecently] = useState(false);
  const [weatherPreset, setWeatherPreset] = useState<WeatherPresetId>('live');
  const [windSpeedOverride, setWindSpeedOverride] = useState<number | null>(null);
  const weatherMetaRef = useRef({ lastAttemptMs: 0, failures: 0, inFlight: false });

  // Route & search state
  const [activeTab, setActiveTab] = useState<MainTab>('home');
  const [preferredPartner, setPreferredPartner] = useState<BusStopId>('station');
  const [selectedRoute, setSelectedRoute] = useState<BusRouteId>('mansionToStation');
  const [hasManualRoute, setHasManualRoute] = useState(false);
  const [routeDecision, setRouteDecision] = useState<RouteDecision>('timeOfDay');
  const [locationAdjMsg, setLocationAdjMsg] = useState<string | null>(null);
  const [routeAvailMsg, setRouteAvailMsg] = useState<string | null>(null);
  const [locationDenied, setLocationDenied] = useState(false);
  const [simGps, setSimGps] = useState<SimGpsOption>('real');

  const [serviceDay, setServiceDay] = useState<ServiceDay>('today');
  const [searchType, setSearchType] = useState<SearchType>('departure');
  const [searchTime, setSearchTime] = useState<Date>(SSR_ANCHOR_DATE);

  // Notifications & Live Activity
  const [scheduledNotifications, setScheduledNotifications] = useState<ScheduledBusNotification[]>([]);
  const [permissionStatus, setPermissionStatus] = useState<NotificationPermissionState>('notDetermined');
  const [liveActivity, setLiveActivity] = useState<ActiveLiveActivity | null>(null);
  const [pushBanner, setPushBanner] = useState<ActivePushBanner | null>(null);

  // UI Overlays
  const [activeSheet, setActiveSheet] = useState<ActiveSheet>(null);
  const [alertState, setAlertState] = useState<AlertState | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Refs for timers, title restoration, and outside-click anchoring
  const nowDateRef = useRef(clockDate);
  nowDateRef.current = clockDate;
  const envBtnRef = useRef<HTMLButtonElement | null>(null);
  const baseTitleRef = useRef<string | null>(null);

  const isStill = systemReducedMotion || reduceMotionSim;

  const refreshWeather = useCallback(async (force = false) => {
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
      const w = await fetchOpenMeteoWeather();
      setLiveWeather(w);
      setWeatherFailedRecently(false);
      meta.failures = 0;
      const updated = new Date();
      setWeatherLastUpdate(updated);
      try {
        localStorage.setItem(
          STORAGE_KEYS.weatherCache,
          JSON.stringify({ version: 1, weather: w, updatedAt: updated.toISOString() }),
        );
      } catch {
        // Ignore storage quota errors
      }
    } catch {
      setWeatherFailedRecently(true);
      meta.failures += 1;
    } finally {
      meta.inFlight = false;
    }
  }, [weatherLastUpdate, weatherFailedRecently]);

  // Initialize client state on mount
  useEffect(() => {
    setMounted(true);
    const initialNow = new Date();
    setClockDate(initialNow);

    const schemeQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    setSystemScheme(schemeQuery.matches ? 'dark' : 'light');
    setSystemReducedMotion(motionQuery.matches);

    const onScheme = (e: MediaQueryListEvent) => setSystemScheme(e.matches ? 'dark' : 'light');
    const onMotion = (e: MediaQueryListEvent) => setSystemReducedMotion(e.matches);
    schemeQuery.addEventListener('change', onScheme);
    motionQuery.addEventListener('change', onMotion);

    // Restore saved settings & state
    let restoredPartner: BusStopId = 'station';
    let restoredServiceDay: ServiceDay = 'today';
    let restoredSearchType: SearchType = 'departure';
    let restoredSearchTime: Date = initialNow;
    let restoredLocale: BusLocale = detectBrowserLocale();

    try {
      const savedLocale = localStorage.getItem(STORAGE_KEYS.locale);
      if (savedLocale === 'ja' || savedLocale === 'en' || savedLocale === 'zh-Hans') {
        restoredLocale = savedLocale;
      }

      const savedPartner = localStorage.getItem(STORAGE_KEYS.preferredPartner);
      if (savedPartner === 'station' || savedPartner === 'yokado') {
        restoredPartner = savedPartner;
      }

      const savedDay = localStorage.getItem(STORAGE_KEYS.serviceDay);
      if (savedDay === 'today' || savedDay === 'otherWeekday') {
        restoredServiceDay = savedDay;
      }

      const savedType = localStorage.getItem(STORAGE_KEYS.searchType);
      if (savedType === 'departure' || savedType === 'arrival') {
        restoredSearchType = savedType;
      }

      const savedTimeStr = localStorage.getItem(STORAGE_KEYS.searchTime);
      if (savedTimeStr) {
        const d = new Date(savedTimeStr);
        if (!Number.isNaN(d.getTime()) && d.getTime() >= initialNow.getTime()) {
          restoredSearchTime = d;
        }
      }

      const savedAppearance = localStorage.getItem(STORAGE_KEYS.appearance);
      if (
        savedAppearance === 'automatic' ||
        savedAppearance === 'system' ||
        savedAppearance === 'light' ||
        savedAppearance === 'dark'
      ) {
        setAppearancePref(savedAppearance);
      }

      const savedOpacity = localStorage.getItem(STORAGE_KEYS.cardOpacity);
      if (savedOpacity !== null) {
        const parsed = Number(savedOpacity);
        if (Number.isFinite(parsed)) {
          setCardOpacity(Math.min(Math.max(parsed, CARD_OPACITY_MIN), CARD_OPACITY_MAX));
        }
      }

      const savedLA = localStorage.getItem(STORAGE_KEYS.prefersLiveActivity);
      if (savedLA !== null) {
        setPrefersLiveActivity(savedLA === 'true');
      }

      const savedNotifs = localStorage.getItem(STORAGE_KEYS.notifications);
      if (savedNotifs) {
        const parsed = JSON.parse(savedNotifs) as ScheduledBusNotification[];
        if (Array.isArray(parsed)) {
          setScheduledNotifications(
            parsed
              .filter((n) => n.notificationDateMs >= initialNow.getTime())
              .sort((a, b) => a.notificationDateMs - b.notificationDateMs),
          );
        }
      }

      const savedWeather = localStorage.getItem(STORAGE_KEYS.weatherCache);
      if (savedWeather) {
        const parsed = JSON.parse(savedWeather) as {
          version?: number;
          weather?: SkyWeather;
          updatedAt?: string;
        };
        if (parsed.version === 1 && parsed.weather && parsed.updatedAt) {
          const updatedAt = new Date(parsed.updatedAt);
          if (!Number.isNaN(updatedAt.getTime()) && updatedAt.getTime() <= initialNow.getTime() + 300_000) {
            setLiveWeather(parsed.weather);
            setWeatherLastUpdate(updatedAt);
          }
        }
      }
    } catch {
      // Ignore corrupt localStorage entries
    }

    if (typeof Notification === 'undefined') {
      setPermissionStatus('unsupported');
    } else {
      setPermissionStatus(
        Notification.permission === 'granted'
          ? 'authorized'
          : Notification.permission === 'denied'
            ? 'denied'
            : 'notDetermined',
      );
    }

    const initialRoute = routeFromTimeOfDay(initialNow, restoredPartner);
    if (restoredSearchType === 'arrival' && restoredSearchTime.getTime() <= initialNow.getTime() && getIsRealtimeContext(restoredServiceDay, initialNow)) {
      restoredSearchTime = initialArrivalDeadline(initialRoute, initialNow);
    }

    setLocale(restoredLocale);
    setPreferredPartner(restoredPartner);
    setSelectedRoute(initialRoute);
    setRouteDecision('timeOfDay');
    setServiceDay(restoredServiceDay);
    setSearchType(restoredSearchType);
    setSearchTime(restoredSearchTime);

    return () => {
      schemeQuery.removeEventListener('change', onScheme);
      motionQuery.removeEventListener('change', onMotion);
    };
  }, []);

  // Fetch live weather once mounted and keep periodic checks running
  useEffect(() => {
    if (!mounted) return;
    void refreshWeather(false);
    const id = setInterval(() => void refreshWeather(false), WEATHER_CHECK_INTERVAL_MS);
    return () => clearInterval(id);
  }, [mounted, refreshWeather]);

  // Live 30s countdown & clock tick + 60s sky refresh
  useEffect(() => {
    if (!mounted || !liveClockEnabled) return;
    const tick = () => {
      const now = new Date();
      setClockDate(now);
      setSearchTime((prev) => {
        if (getIsRealtimeContext(serviceDay, now) && searchType === 'departure' && prev.getTime() < now.getTime()) {
          return now;
        }
        return prev;
      });
    };
    const id = setInterval(tick, 30_000);
    const onVisibility = () => {
      if (!document.hidden) tick();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [mounted, liveClockEnabled, serviceDay, searchType]);

  // Persist user preferences
  useEffect(() => {
    if (!mounted) return;
    try {
      localStorage.setItem(STORAGE_KEYS.preferredPartner, preferredPartner);
      localStorage.setItem(STORAGE_KEYS.serviceDay, serviceDay);
      localStorage.setItem(STORAGE_KEYS.searchType, searchType);
      localStorage.setItem(STORAGE_KEYS.searchTime, searchTime.toISOString());
      localStorage.setItem(STORAGE_KEYS.appearance, appearancePref);
      localStorage.setItem(STORAGE_KEYS.cardOpacity, String(cardOpacity));
      localStorage.setItem(STORAGE_KEYS.prefersLiveActivity, String(prefersLiveActivity));
      localStorage.setItem(STORAGE_KEYS.notifications, JSON.stringify(scheduledNotifications));
      localStorage.setItem(STORAGE_KEYS.locale, locale);
    } catch {
      // Ignore storage failures
    }
  }, [
    mounted,
    preferredPartner,
    serviceDay,
    searchType,
    searchTime,
    appearancePref,
    cardOpacity,
    prefersLiveActivity,
    scheduledNotifications,
    locale,
  ]);

  // Check if any scheduled notifications have reached trigger time
  useEffect(() => {
    if (!mounted || scheduledNotifications.length === 0) return;
    const nowMs = clockDate.getTime();
    const due = scheduledNotifications.filter((n) => n.notificationDateMs <= nowMs);
    if (due.length === 0) return;
    const first = due[0];
    const busDesc = t(locale, 'notify.busDescription', first.departure, first.stopSummary);
    const body = t(locale, 'notify.pushBody', busDesc, first.minutesBefore);
    setPushBanner({ id: first.id, title: t(locale, 'notify.pushTitle'), body });
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      try {
        new Notification(t(locale, 'notify.pushTitle'), { body });
      } catch {
        // Ignore browser notification failure
      }
    }
    setScheduledNotifications((prev) => prev.filter((n) => n.notificationDateMs > nowMs));
  }, [mounted, clockDate, scheduledNotifications, locale]);

  // Auto-end Live Activity 60s after departure
  useEffect(() => {
    if (!liveActivity) return;
    const msSinceDep = clockDate.getTime() - liveActivity.departureDateMs;
    if (msSinceDep >= 60_000) {
      setLiveActivity(null);
    }
  }, [clockDate, liveActivity]);

  // Check route availability whenever time or serviceDay changes
  useEffect(() => {
    if (!mounted) return;
    const info = BUS_ROUTES[selectedRoute];
    const avail = refreshRouteAvailability(selectedRoute, info.origin, serviceDay, clockDate, locale);
    if (avail.nextRoute !== selectedRoute) {
      setSelectedRoute(avail.nextRoute);
      setLocationAdjMsg(null);
    }
    setRouteAvailMsg(avail.availabilityMessage);
  }, [mounted, selectedRoute, serviceDay, clockDate, locale]);

  // Effective weather with simulation overrides
  const effectiveWeather: SkyWeather = useMemo(() => {
    const base = weatherPreset === 'live' ? liveWeather : weatherForPreset(weatherPreset);
    if (windSpeedOverride !== null) {
      return { ...base, windSpeed: windSpeedOverride };
    }
    return base;
  }, [weatherPreset, liveWeather, windSpeedOverride]);

  const colorSchemeOverride = useMemo(
    () => resolveColorSchemeOverride(appearancePref, systemScheme),
    [appearancePref, systemScheme],
  );

  const palette = useMemo(
    () => skyPaletteAtDate(clockDate, colorSchemeOverride, forcedSeason),
    [clockDate, colorSchemeOverride, forcedSeason],
  );

  // Sync browser status bar theme-color to the current sky zenith color
  useEffect(() => {
    if (!mounted) return;
    const toHex = (c: RGB) => {
      const ch = (v: number) => Math.round(Math.min(Math.max(v, 0), 1) * 255).toString(16).padStart(2, '0');
      return `#${ch(c.r)}${ch(c.g)}${ch(c.b)}`;
    };
    const hex = toHex(palette.skyTopComponents);
    const existing = Array.from(document.querySelectorAll('meta[name="theme-color"]')) as HTMLMetaElement[];
    const snapshot = existing.map((el) => ({ el, content: el.content, media: el.media }));
    let created: HTMLMetaElement | null = null;
    if (existing.length > 0) {
      for (const el of existing) {
        el.content = hex;
      }
    } else {
      created = document.createElement('meta');
      created.name = 'theme-color';
      created.content = hex;
      document.head.appendChild(created);
    }
    return () => {
      if (created) created.remove();
      for (const s of snapshot) {
        s.el.content = s.content;
        s.el.media = s.media;
      }
    };
  }, [mounted, palette.skyTopComponents]);

  // Reflect active Live Activity countdown in browser tab title and restore on end
  useEffect(() => {
    if (!mounted) return;
    if (baseTitleRef.current === null) {
      baseTitleRef.current = document.title;
    }
    if (!liveActivity) {
      document.title = baseTitleRef.current;
      return;
    }
    const isDeparted = liveActivity.departureDateMs <= clockDate.getTime();
    const statusText = isDeparted
      ? t(locale, 'widget.departedShort')
      : formatRemainingTime(new Date(liveActivity.departureDateMs), clockDate, locale);
    document.title = `${statusText} · ${liveActivity.bus.departure} — BusTimeApp`;
  }, [mounted, liveActivity, clockDate, locale]);

  useEffect(() => {
    return () => {
      if (baseTitleRef.current !== null) {
        document.title = baseTitleRef.current;
      }
    };
  }, []);

  const selectableRoutes = useMemo(
    () => getSelectableRoutes(serviceDay, clockDate),
    [serviceDay, clockDate],
  );

  const currentRouteInfo = BUS_ROUTES[selectedRoute];
  const availableOrigins = useMemo(() => getAvailableOrigins(selectableRoutes), [selectableRoutes]);
  const availableDestinations = useMemo(
    () => getAvailableDestinations(currentRouteInfo.origin, selectableRoutes),
    [currentRouteInfo.origin, selectableRoutes],
  );
  const canSwap = useMemo(
    () => checkCanSwapEndpoints(currentRouteInfo.origin, currentRouteInfo.destination, selectableRoutes),
    [currentRouteInfo.origin, currentRouteInfo.destination, selectableRoutes],
  );

  const searchOutput = useMemo(
    () => performBusSearch(selectedRoute, serviceDay, searchType, searchTime, clockDate, locale),
    [selectedRoute, serviceDay, searchType, searchTime, clockDate, locale],
  );

  const isRealtimeContext = getIsRealtimeContext(serviceDay, clockDate);
  const serviceDayNotice = getServiceDayNotice(serviceDay, clockDate, locale);
  const holidayMessage = getHolidayMessage(clockDate, locale);
  const notificationUnavailableReason = getNotificationUnavailableReason(serviceDay, clockDate, locale);

  const scheduledBusIds = useMemo(
    () => new Set(scheduledNotifications.map((n) => n.busID)),
    [scheduledNotifications],
  );

  const routeDecisionDescription = useMemo(() => {
    if (locationAdjMsg) return locationAdjMsg;
    switch (routeDecision) {
      case 'automatic':
        return t(locale, 'route.decisionAutomatic');
      case 'timeOfDay':
        return t(locale, 'route.decisionTimeOfDay');
      case 'manual':
        return t(locale, 'route.decisionManual');
    }
  }, [locationAdjMsg, routeDecision, locale]);

  // Helper to record manual route pick
  const commitManualRoute = useCallback((route: BusRouteId) => {
    const info = BUS_ROUTES[route];
    const partner = info.origin === HOME_STOP ? info.destination : info.origin;
    if (partner !== HOME_STOP) setPreferredPartner(partner);
    setSelectedRoute(route);
    setHasManualRoute(true);
    setLocationAdjMsg(null);
    setRouteAvailMsg(null);
    setRouteDecision('manual');
  }, []);

  const handleSelectOrigin = (origin: BusStopId) => {
    if (origin === currentRouteInfo.origin) return;
    const direct = findBusRoute(origin, currentRouteInfo.destination);
    if (direct && selectableRoutes.includes(direct)) {
      commitManualRoute(direct);
      return;
    }
    const dests = getAvailableDestinations(origin, selectableRoutes);
    const first = dests[0];
    if (first) {
      const route = findBusRoute(origin, first);
      if (route) commitManualRoute(route);
    }
  };

  const handleSelectDestination = (dest: BusStopId) => {
    const route = findBusRoute(currentRouteInfo.origin, dest);
    if (route && selectableRoutes.includes(route)) {
      commitManualRoute(route);
    }
  };

  const handleSwapEndpoints = () => {
    const reversed = findBusRoute(currentRouteInfo.destination, currentRouteInfo.origin);
    if (reversed && selectableRoutes.includes(reversed)) {
      commitManualRoute(reversed);
    }
  };

  const applyGeoLocation = useCallback(
    (point: GeoPoint) => {
      const res = resolveLocationRoute(
        point,
        selectedRoute,
        serviceDay,
        clockDate,
        preferredPartner,
        locale,
      );
      setSelectedRoute(res.route);
      setRouteDecision(res.decision);
      setRouteAvailMsg(res.availabilityMessage);
      setLocationAdjMsg(res.locationAdjustmentMessage);
    },
    [selectedRoute, serviceDay, clockDate, preferredPartner, locale],
  );

  const handleUseCurrentLocation = () => {
    setHasManualRoute(false);
    if (simGps !== 'real') {
      const pt =
        simGps === 'far'
          ? { latitude: 35.6812, longitude: 139.7671 }
          : BUS_STOPS[simGps];
      setLocationDenied(false);
      applyGeoLocation(pt);
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setSelectedRoute(routeFromTimeOfDay(clockDate, preferredPartner));
      setRouteDecision('timeOfDay');
      setLocationAdjMsg(null);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocationDenied(false);
        applyGeoLocation({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setLocationDenied(true);
        }
        setSelectedRoute(routeFromTimeOfDay(clockDate, preferredPartner));
        setRouteDecision('timeOfDay');
        setLocationAdjMsg(null);
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 120_000 },
    );
  };

  const handleSimGpsChange = (next: SimGpsOption) => {
    setSimGps(next);
    if (next === 'real') return;
    setHasManualRoute(false);
    setLocationDenied(false);
    const pt =
      next === 'far' ? { latitude: 35.6812, longitude: 139.7671 } : BUS_STOPS[next];
    applyGeoLocation(pt);
  };

  const handleSelectSearchType = (next: SearchType) => {
    if (next !== searchType && next === 'arrival' && getIsRealtimeContext(serviceDay, clockDate) && searchTime.getTime() <= clockDate.getTime()) {
      setSearchTime(initialArrivalDeadline(selectedRoute, clockDate));
    }
    setSearchType(next);
  };

  const requestWebNotificationPermission = async (): Promise<NotificationPermissionState> => {
    if (typeof Notification === 'undefined') {
      setPermissionStatus('unsupported');
      return 'unsupported';
    }
    if (Notification.permission === 'granted') {
      setPermissionStatus('authorized');
      return 'authorized';
    }
    if (Notification.permission === 'denied') {
      setPermissionStatus('denied');
      return 'denied';
    }
    try {
      const perm = await Notification.requestPermission();
      const mapped: NotificationPermissionState =
        perm === 'granted' ? 'authorized' : perm === 'denied' ? 'denied' : 'notDetermined';
      setPermissionStatus(mapped);
      return mapped;
    } catch {
      return permissionStatus;
    }
  };

  const startLiveActivityForBus = (bus: Bus): string => {
    if (liveActivity?.bus.id === bus.id) {
      return t(locale, 'notify.alsoLiveActivity');
    }
    if (liveActivity !== null) {
      return t(locale, 'notify.onlyNormalNotification');
    }
    const dep = departureDateForCurrentServiceDay(bus.departure, clockDate);
    if (!dep || dep.getTime() <= clockDate.getTime()) {
      return t(locale, 'notify.liveActivityFailed');
    }
    setLiveActivity({
      bus,
      routeName: BUS_ROUTES[selectedRoute].rawValue,
      departureDateMs: dep.getTime(),
    });
    return t(locale, 'notify.liveActivityStarted');
  };

  const handleScheduleNotification = async (
    bus: Bus,
    minutesBefore: number,
    overrideLiveActivity?: boolean,
  ) => {
    await requestWebNotificationPermission();
    const calc = notificationDate(bus.departure, minutesBefore, clockDate);
    if (!calc) {
      setAlertState({
        title: t(locale, 'notify.resultTitle'),
        message: t(locale, 'scheduleError.tooLate'),
      });
      return;
    }

    const item: ScheduledBusNotification = {
      id: `bus_notification_${bus.id}`,
      busID: bus.id,
      originName: bus.originName,
      destinationName: bus.destinationName,
      stopSummary: bus.stopSummary,
      departure: bus.departure,
      routeName: BUS_ROUTES[selectedRoute].rawValue,
      departureDateMs: calc.departureDate.getTime(),
      notificationDateMs: calc.notificationDate.getTime(),
      minutesBefore,
    };

    setScheduledNotifications((prev) =>
      [...prev.filter((n) => n.busID !== bus.id), item].sort(
        (a, b) => a.notificationDateMs - b.notificationDateMs,
      ),
    );

    const shouldLA = overrideLiveActivity ?? prefersLiveActivity;
    const laMessage = shouldLA ? startLiveActivityForBus(bus) : '';

    const busDesc = t(locale, 'notify.busDescription', bus.departure, bus.stopSummary);
    const notifDesc = t(
      locale,
      'notify.minutesBefore',
      minutesBefore,
      formatNotificationDate(calc.notificationDate, locale),
    );
    setActiveSheet(null);
    setAlertState({
      title: t(locale, 'notify.resultTitle'),
      message: t(locale, 'notify.scheduledMessage', busDesc, notifDesc, laMessage),
    });
  };

  const cssVars = useMemo<CSSProperties>(() => {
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
  }, [palette, cardOpacity, reduceTransparency]);

  return (
    <div
      className={styles.appRoot}
      style={cssVars}
      data-large-text={largeText ? 'true' : 'false'}
      data-button-shapes={showButtonShapes ? 'true' : 'false'}
      data-diff-color={differentiateWithoutColor ? 'true' : 'false'}
      data-reduced-motion={reduceMotionSim ? 'true' : 'false'}
      data-has-manual-route={hasManualRoute ? 'true' : 'false'}
      data-has-live-activity={liveActivity ? 'true' : 'false'}
    >
      {/* Full-screen dynamic pixel-art Canvas background */}
      <div className={styles.bgLayer}>
        <SkyCanvasView palette={palette} weather={effectiveWeather} nowDate={clockDate} isStill={isStill} />
      </div>

      {/* Live Activity / Dynamic Island & In-App Push Banner */}
      <LiveActivityOverlay
        locale={locale}
        nowDate={clockDate}
        liveActivity={liveActivity}
        pushBanner={pushBanner}
        onEndLiveActivity={() => setLiveActivity(null)}
        onDismissBanner={() => setPushBanner(null)}
      />

      <div className={styles.appShell}>
        {/* Non-intrusive top navigation back to portfolio & simulation drawer toggle */}
        <div className={styles.utilityBar}>
          <div className={styles.utilityPillGroup}>
            <Link href="/apps/bustimeapp/" className={styles.utilityPill}>
              {locale === 'en' ? '← Overview' : locale === 'zh-Hans' ? '← 介绍页' : '← 紹介ページ'}
            </Link>
            <button
              ref={envBtnRef}
              type="button"
              className={styles.utilityPill}
              aria-expanded={drawerOpen}
              onClick={() => setDrawerOpen((v) => !v)}
            >
              {locale === 'en' ? 'Env Test' : locale === 'zh-Hans' ? '环境测试' : '環境テスト'}
            </button>
          </div>
        </div>

        {/* Main scrollable viewport */}
        <div className={styles.scrollArea}>
          {activeTab === 'home' ? (
            <HomeTab
              locale={locale}
              largeText={largeText}
              nowDate={clockDate}
              selectedRoute={selectedRoute}
              selectedOrigin={currentRouteInfo.origin}
              selectedDestination={currentRouteInfo.destination}
              availableOrigins={availableOrigins}
              availableDestinations={availableDestinations}
              canSwapEndpoints={canSwap}
              routeDecision={routeDecision}
              routeDecisionDescription={routeDecisionDescription}
              routeAvailabilityMessage={routeAvailMsg}
              locationPermissionDenied={locationDenied}
              serviceDay={serviceDay}
              searchType={searchType}
              searchTime={searchTime}
              searchResults={searchOutput.results}
              searchResultDescription={searchOutput.searchResultDescription}
              remainingMinutes={searchOutput.remainingMinutes}
              countdownMessages={searchOutput.countdownMessages}
              resultSectionTitle={searchOutput.resultSectionTitle}
              followingSectionTitle={searchOutput.followingSectionTitle}
              isRealtimeContext={isRealtimeContext}
              serviceDayNotice={serviceDayNotice}
              notificationUnavailableReason={notificationUnavailableReason}
              scheduledBusIds={scheduledBusIds}
              onSelectOrigin={handleSelectOrigin}
              onSelectDestination={handleSelectDestination}
              onSwapEndpoints={handleSwapEndpoints}
              onUseCurrentLocation={handleUseCurrentLocation}
              onRetryLocationPermission={handleUseCurrentLocation}
              onSelectServiceDay={setServiceDay}
              onSelectSearchType={handleSelectSearchType}
              onOpenTimePicker={() => setActiveSheet({ kind: 'timePicker' })}
              onSetCurrentTime={() => setSearchTime(clockDate)}
              onSelectBus={(bus) => setActiveSheet({ kind: 'notificationOptions', bus })}
              onOpenNotifications={() => setActiveSheet({ kind: 'notifications' })}
              onOpenSettings={() => setActiveSheet({ kind: 'settings' })}
              onOpenTutorial={() => setActiveSheet({ kind: 'tutorial' })}
            />
          ) : (
            <TimetableTabWrapper
              locale={locale}
              selectedRoute={selectedRoute}
              searchResults={searchOutput.results}
              scheduledBusIds={scheduledBusIds}
              holidayMessage={holidayMessage}
              isServiceSuspended={holidayMessage !== null}
              referenceDate={clockDate}
              differentiateWithoutColor={differentiateWithoutColor}
              onSelectBus={(bus) => setActiveSheet({ kind: 'notificationOptions', bus })}
            />
          )}
        </div>
      </div>

      {/* Floating iOS 26/27 Liquid Glass Tab Bar */}
      <nav
        className={styles.tabBarWrap}
        aria-label={locale === 'en' ? 'Main tabs' : locale === 'zh-Hans' ? '主标签栏' : 'メインタブ'}
      >
        <div className={styles.tabBarGlass} role="tablist">
          {(
            [
              { id: 'home', label: t(locale, 'tab.home'), a11y: t(locale, 'tab.homeAccessibility'), icon: 'house.fill' },
              { id: 'timetable', label: t(locale, 'tab.timetable'), a11y: t(locale, 'tab.timetableAccessibility'), icon: 'clock.fill' },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                aria-label={tab.a11y}
                className={`${styles.tabBtn} ${styles.pressBtn} ${active ? styles.tabBtnActive : ''}`}
                onClick={() => setActiveTab(tab.id)}
              >
                <SkyIcon name={tab.icon} size={20} />
                <span className={styles.tabBtnLabel}>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Environment Simulation & Widget Drawer */}
      <PreviewDrawer
        open={drawerOpen}
        triggerRef={envBtnRef}
        locale={locale}
        nowDate={clockDate}
        isLiveClock={liveClockEnabled}
        forcedSeason={forcedSeason}
        weatherPreset={weatherPreset}
        windSpeedOverride={windSpeedOverride}
        simGps={simGps}
        preferredPartner={preferredPartner}
        largeText={largeText}
        showButtonShapes={showButtonShapes}
        differentiateWithoutColor={differentiateWithoutColor}
        reduceTransparency={reduceTransparency}
        reduceMotionSim={reduceMotionSim}
        onChangeLocale={setLocale}
        onSetFixedTime={(date, season) => {
          setLiveClockEnabled(false);
          setClockDate(date);
          setSearchTime(date);
          if (season !== undefined) setForcedSeason(season);
          if (!hasManualRoute && simGps === 'real') {
            setSelectedRoute(routeFromTimeOfDay(date, preferredPartner));
            setRouteDecision('timeOfDay');
            setLocationAdjMsg(null);
          }
        }}
        onResetLiveTime={() => {
          const liveNow = new Date();
          setLiveClockEnabled(true);
          setForcedSeason(null);
          setClockDate(liveNow);
          setSearchTime(liveNow);
          if (!hasManualRoute && simGps === 'real') {
            setSelectedRoute(routeFromTimeOfDay(liveNow, preferredPartner));
            setRouteDecision('timeOfDay');
            setLocationAdjMsg(null);
          }
        }}
        onChangeForcedSeason={setForcedSeason}
        onChangeWeatherPreset={setWeatherPreset}
        onChangeWindSpeed={setWindSpeedOverride}
        onChangeSimGps={handleSimGpsChange}
        onToggleLargeText={() => setLargeText((v) => !v)}
        onToggleButtonShapes={() => setShowButtonShapes((v) => !v)}
        onToggleDiffColor={() => setDifferentiateWithoutColor((v) => !v)}
        onToggleReduceTransparency={() => setReduceTransparency((v) => !v)}
        onToggleReduceMotion={() => setReduceMotionSim((v) => !v)}
        onSelectWidgetRoute={(route) => {
          commitManualRoute(route);
          setActiveTab('home');
        }}
        onTestNotificationBanner={() => {
          const bus = searchOutput.results[0];
          const msg = bus
            ? t(locale, 'notify.pushBody', t(locale, 'notify.busDescription', bus.departure, bus.stopSummary), 5)
            : t(locale, 'notify.pushBody', '8:00発｜コロンブスシティ → 海浜幕張駅', 5);
          setPushBanner({ id: String(Date.now()), title: t(locale, 'notify.pushTitle'), body: msg });
        }}
        onOpenTutorial={() => setActiveSheet({ kind: 'tutorial' })}
        onClose={() => setDrawerOpen(false)}
      />

      {/* Sheets */}
      {activeSheet?.kind === 'timePicker' && (
        <TimePickerSheet
          locale={locale}
          title={t(locale, searchType === 'departure' ? 'when.departureTimeTitle' : 'when.arrivalTimeTitle')}
          doneLabel={t(locale, 'common.done')}
          palette={palette}
          weather={effectiveWeather}
          nowDate={clockDate}
          isStill={isStill}
          value={searchTime}
          onChange={setSearchTime}
          onClose={() => setActiveSheet(null)}
        />
      )}

      {activeSheet?.kind === 'notificationOptions' && (
        <NotificationOptionsSheet
          locale={locale}
          palette={palette}
          weather={effectiveWeather}
          nowDate={clockDate}
          isStill={isStill}
          bus={activeSheet.bus}
          routeName={BUS_ROUTES[selectedRoute].rawValue}
          scheduledNotification={
            scheduledNotifications.find((n) => n.busID === activeSheet.bus.id) ?? null
          }
          permissionStatus={permissionStatus}
          liveActivityBusId={liveActivity?.bus.id ?? null}
          isLiveActivityEnabled={prefersLiveActivity}
          onRequestPermission={() => void requestWebNotificationPermission()}
          onSchedule={(mins) => void handleScheduleNotification(activeSheet.bus, mins)}
          onStartLiveActivity={() => {
            const target = activeSheet.bus;
            const existing = scheduledNotifications.find((n) => n.busID === target.id);
            if (!existing) {
              void handleScheduleNotification(target, 5, true);
            } else {
              startLiveActivityForBus(target);
              setActiveSheet(null);
            }
          }}
          onEndLiveActivity={() => setLiveActivity(null)}
          onClose={() => setActiveSheet(null)}
        />
      )}

      {activeSheet?.kind === 'notifications' && (
        <NotificationManagementSheet
          locale={locale}
          palette={palette}
          weather={effectiveWeather}
          nowDate={clockDate}
          isStill={isStill}
          permissionStatus={permissionStatus}
          notifications={scheduledNotifications}
          liveActivityBusId={liveActivity?.bus.id ?? null}
          onRequestPermission={() => void requestWebNotificationPermission()}
          onEndLiveActivity={() => setLiveActivity(null)}
          onCancelNotification={(id) =>
            setScheduledNotifications((prev) => prev.filter((n) => n.id !== id))
          }
          onCancelAll={() => setScheduledNotifications([])}
          onClose={() => setActiveSheet(null)}
        />
      )}

      {activeSheet?.kind === 'settings' && (
        <SettingsSheet
          locale={locale}
          palette={palette}
          weather={effectiveWeather}
          nowDate={clockDate}
          isStill={isStill}
          appearancePreference={appearancePref}
          cardOpacity={cardOpacity}
          prefersLiveActivity={prefersLiveActivity}
          weatherLastUpdate={weatherLastUpdate}
          weatherFailedRecently={weatherFailedRecently}
          onChangeAppearance={setAppearancePref}
          onChangeCardOpacity={setCardOpacity}
          onToggleLiveActivity={setPrefersLiveActivity}
          onRefreshWeather={() => void refreshWeather(true)}
          onClose={() => setActiveSheet(null)}
        />
      )}

      {activeSheet?.kind === 'tutorial' && (
        <TutorialSheet
          locale={locale}
          palette={palette}
          weather={effectiveWeather}
          nowDate={clockDate}
          isStill={isStill}
          onComplete={() => setActiveSheet(null)}
          onClose={() => setActiveSheet(null)}
        />
      )}

      {alertState && (
        <AlertDialog
          title={alertState.title}
          message={alertState.message}
          okLabel={t(locale, 'common.ok')}
          onDismiss={() => setAlertState(null)}
        />
      )}
    </div>
  );
}

interface TimetableTabWrapperProps {
  locale: BusLocale;
  selectedRoute: BusRouteId;
  searchResults: Bus[];
  scheduledBusIds: ReadonlySet<string>;
  holidayMessage: string | null;
  isServiceSuspended: boolean;
  referenceDate: Date;
  differentiateWithoutColor: boolean;
  onSelectBus: (bus: Bus) => void;
}

function TimetableTabWrapper(props: TimetableTabWrapperProps) {
  return (
    <TimetableTab
      {...props}
      timetable={TIMETABLES[props.selectedRoute]}
    />
  );
}
