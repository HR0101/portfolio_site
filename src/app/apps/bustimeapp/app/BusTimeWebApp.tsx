'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { t, type BusLocale } from '../../../../lib/bustime/l10n';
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
  canSwapEndpoints as checkCanSwapEndpoints,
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
  type RouteDecision,
  type SearchType,
  type ServiceDay,
} from '../../../../lib/bustime/search';
import {
  CARD_OPACITY_STANDARD,
  resolveColorSchemeOverride,
  skyPaletteAtDate,
  type AppearancePreference,
  type Season,
} from '../../../../lib/bustime/skyPalette';
import styles from './bustimeapp.module.css';
import { BusTimeSheets, type ActiveSheet, type AlertState } from './components/BusTimeSheets';
import { HomeTab } from './components/HomeTab';
import { LiveActivityOverlay } from './components/LiveActivityOverlay';
import { PreviewDrawer, type SimGpsOption } from './components/PreviewDrawer';
import { SkyCanvasView } from './components/SkyCanvasView';
import { SkyIcon } from './components/SkyIcon';
import { TimetableTab } from './components/TimetableTab';
import { useBusTimeNotifications } from './hooks/useBusTimeNotifications';
import { useBusTimeWeather } from './hooks/useBusTimeWeather';
import {
  buildSkyCssVars,
  persistBusTimeStorage,
  resolveBrowserNotificationPermission,
  restoreBusTimeStorage,
  syncThemeColorMeta,
} from './storage';

type MainTab = 'home' | 'timetable';

const SSR_ANCHOR_DATE = new Date('2026-07-16T07:52:00+09:00');
const FAR_FROM_STOP_POINT: GeoPoint = { latitude: 35.6812, longitude: 139.7671 };

export function BusTimeWebApp() {
  const [mounted, setMounted] = useState(false);
  const [liveClockEnabled, setLiveClockEnabled] = useState(true);
  const [clockDate, setClockDate] = useState<Date>(SSR_ANCHOR_DATE);
  const [forcedSeason, setForcedSeason] = useState<Season | null>(null);
  const [locale, setLocale] = useState<BusLocale>('ja');

  // System / appearance settings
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

  // UI overlays
  const [activeSheet, setActiveSheet] = useState<ActiveSheet>(null);
  const [alertState, setAlertState] = useState<AlertState | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const envBtnRef = useRef<HTMLButtonElement | null>(null);

  const weather = useBusTimeWeather(mounted);
  const notifications = useBusTimeNotifications({
    mounted,
    clockDate,
    locale,
    selectedRoute,
    prefersLiveActivity,
    onNotifyResult: setAlertState,
    onCloseSheet: () => setActiveSheet(null),
  });

  const isStill = systemReducedMotion || reduceMotionSim;
  const { hydrateCachedWeather } = weather;
  const { setScheduledNotifications, setPermissionStatus } = notifications;

  // マウント時に実時刻・システム設定・保存済み設定を復元する
  useEffect(() => {
    setMounted(true);
    const initialNow = new Date();
    setClockDate(initialNow);

    const schemeQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    setSystemScheme(schemeQuery.matches ? 'dark' : 'light');
    setSystemReducedMotion(motionQuery.matches);

    const onScheme = (event: MediaQueryListEvent) => setSystemScheme(event.matches ? 'dark' : 'light');
    const onMotion = (event: MediaQueryListEvent) => setSystemReducedMotion(event.matches);
    schemeQuery.addEventListener('change', onScheme);
    motionQuery.addEventListener('change', onMotion);

    const saved = restoreBusTimeStorage(initialNow);
    const initialRoute = routeFromTimeOfDay(initialNow, saved.preferredPartner);
    const nextSearchTime =
      saved.searchType === 'arrival' &&
      saved.searchTime.getTime() <= initialNow.getTime() &&
      getIsRealtimeContext(saved.serviceDay, initialNow)
        ? initialArrivalDeadline(initialRoute, initialNow)
        : saved.searchTime;

    setLocale(saved.locale);
    setPreferredPartner(saved.preferredPartner);
    setSelectedRoute(initialRoute);
    setRouteDecision('timeOfDay');
    setServiceDay(saved.serviceDay);
    setSearchType(saved.searchType);
    setSearchTime(nextSearchTime);
    setAppearancePref(saved.appearancePref);
    setCardOpacity(saved.cardOpacity);
    setPrefersLiveActivity(saved.prefersLiveActivity);
    setScheduledNotifications(saved.notifications);
    setPermissionStatus(resolveBrowserNotificationPermission());
    if (saved.cachedWeather) {
      hydrateCachedWeather(saved.cachedWeather.weather, saved.cachedWeather.updatedAt);
    }

    return () => {
      schemeQuery.removeEventListener('change', onScheme);
      motionQuery.removeEventListener('change', onMotion);
    };
  }, [hydrateCachedWeather, setPermissionStatus, setScheduledNotifications]);

  // 30 秒ごとの時刻・出発時刻の追従
  useEffect(() => {
    if (!mounted || !liveClockEnabled) return;
    const tick = () => {
      const now = new Date();
      setClockDate(now);
      setSearchTime((prev) =>
        getIsRealtimeContext(serviceDay, now) && searchType === 'departure' && prev.getTime() < now.getTime()
          ? now
          : prev,
      );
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

  // 設定の永続化
  useEffect(() => {
    if (!mounted) return;
    persistBusTimeStorage({
      preferredPartner,
      serviceDay,
      searchType,
      searchTime,
      appearancePref,
      cardOpacity,
      prefersLiveActivity,
      scheduledNotifications: notifications.scheduledNotifications,
      locale,
    });
  }, [
    mounted,
    preferredPartner,
    serviceDay,
    searchType,
    searchTime,
    appearancePref,
    cardOpacity,
    prefersLiveActivity,
    notifications.scheduledNotifications,
    locale,
  ]);

  // 時刻・運行日の変化に応じて選択中ルートの有効性を更新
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

  const colorSchemeOverride = useMemo(
    () => resolveColorSchemeOverride(appearancePref, systemScheme),
    [appearancePref, systemScheme],
  );

  const palette = useMemo(
    () => skyPaletteAtDate(clockDate, colorSchemeOverride, forcedSeason),
    [clockDate, colorSchemeOverride, forcedSeason],
  );

  useEffect(() => {
    if (!mounted) return;
    return syncThemeColorMeta(palette.skyTopComponents);
  }, [mounted, palette.skyTopComponents]);

  const selectableRoutes = useMemo(() => getSelectableRoutes(serviceDay, clockDate), [serviceDay, clockDate]);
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

  const routeDecisionDescription = useMemo(() => {
    if (locationAdjMsg) return locationAdjMsg;
    if (routeDecision === 'automatic') return t(locale, 'route.decisionAutomatic');
    if (routeDecision === 'manual') return t(locale, 'route.decisionManual');
    return t(locale, 'route.decisionTimeOfDay');
  }, [locationAdjMsg, routeDecision, locale]);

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
    const firstDest = getAvailableDestinations(origin, selectableRoutes)[0];
    const route = firstDest ? findBusRoute(origin, firstDest) : null;
    if (route) commitManualRoute(route);
  };

  const handleSelectDestination = (dest: BusStopId) => {
    const route = findBusRoute(currentRouteInfo.origin, dest);
    if (route && selectableRoutes.includes(route)) commitManualRoute(route);
  };

  const handleSwapEndpoints = () => {
    const reversed = findBusRoute(currentRouteInfo.destination, currentRouteInfo.origin);
    if (reversed && selectableRoutes.includes(reversed)) commitManualRoute(reversed);
  };

  const applyGeoLocation = useCallback(
    (point: GeoPoint) => {
      const res = resolveLocationRoute(point, selectedRoute, serviceDay, clockDate, preferredPartner, locale);
      setSelectedRoute(res.route);
      setRouteDecision(res.decision);
      setRouteAvailMsg(res.availabilityMessage);
      setLocationAdjMsg(res.locationAdjustmentMessage);
    },
    [selectedRoute, serviceDay, clockDate, preferredPartner, locale],
  );

  const fallbackToTimeRoute = () => {
    setSelectedRoute(routeFromTimeOfDay(clockDate, preferredPartner));
    setRouteDecision('timeOfDay');
    setLocationAdjMsg(null);
  };

  const handleUseCurrentLocation = () => {
    setHasManualRoute(false);
    if (simGps !== 'real') {
      setLocationDenied(false);
      applyGeoLocation(simGps === 'far' ? FAR_FROM_STOP_POINT : BUS_STOPS[simGps]);
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      fallbackToTimeRoute();
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocationDenied(false);
        applyGeoLocation({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) setLocationDenied(true);
        fallbackToTimeRoute();
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 120_000 },
    );
  };

  const handleSimGpsChange = (next: SimGpsOption) => {
    setSimGps(next);
    if (next === 'real') return;
    setHasManualRoute(false);
    setLocationDenied(false);
    applyGeoLocation(next === 'far' ? FAR_FROM_STOP_POINT : BUS_STOPS[next]);
  };

  const handleSelectSearchType = (next: SearchType) => {
    if (
      next !== searchType &&
      next === 'arrival' &&
      getIsRealtimeContext(serviceDay, clockDate) &&
      searchTime.getTime() <= clockDate.getTime()
    ) {
      setSearchTime(initialArrivalDeadline(selectedRoute, clockDate));
    }
    setSearchType(next);
  };

  const applyTimeOverride = (date: Date, live: boolean, season?: Season | null) => {
    setLiveClockEnabled(live);
    setClockDate(date);
    setSearchTime(date);
    if (season !== undefined) setForcedSeason(season);
    if (!hasManualRoute && simGps === 'real') {
      setSelectedRoute(routeFromTimeOfDay(date, preferredPartner));
      setRouteDecision('timeOfDay');
      setLocationAdjMsg(null);
    }
  };

  const cssVars = useMemo(
    () => buildSkyCssVars(palette, cardOpacity, reduceTransparency),
    [palette, cardOpacity, reduceTransparency],
  );

  return (
    <div
      className={styles.appRoot}
      style={cssVars}
      data-large-text={largeText ? 'true' : 'false'}
      data-button-shapes={showButtonShapes ? 'true' : 'false'}
      data-diff-color={differentiateWithoutColor ? 'true' : 'false'}
      data-reduced-motion={reduceMotionSim ? 'true' : 'false'}
      data-has-manual-route={hasManualRoute ? 'true' : 'false'}
      data-has-live-activity={notifications.liveActivity ? 'true' : 'false'}
    >
      <div className={styles.bgLayer}>
        <SkyCanvasView palette={palette} weather={weather.effectiveWeather} nowDate={clockDate} isStill={isStill} />
      </div>

      <LiveActivityOverlay
        locale={locale}
        nowDate={clockDate}
        liveActivity={notifications.liveActivity}
        pushBanner={notifications.pushBanner}
        onEndLiveActivity={() => notifications.setLiveActivity(null)}
        onDismissBanner={() => notifications.setPushBanner(null)}
      />

      <div className={styles.appShell}>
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
              onClick={() => setDrawerOpen((value) => !value)}
            >
              {locale === 'en' ? 'Env Test' : locale === 'zh-Hans' ? '环境测试' : '環境テスト'}
            </button>
          </div>
        </div>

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
              scheduledBusIds={notifications.scheduledBusIds}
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
              scheduledBusIds={notifications.scheduledBusIds}
              holidayMessage={holidayMessage}
              isServiceSuspended={holidayMessage !== null}
              referenceDate={clockDate}
              differentiateWithoutColor={differentiateWithoutColor}
              onSelectBus={(bus) => setActiveSheet({ kind: 'notificationOptions', bus })}
            />
          )}
        </div>
      </div>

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

      <PreviewDrawer
        open={drawerOpen}
        triggerRef={envBtnRef}
        locale={locale}
        nowDate={clockDate}
        isLiveClock={liveClockEnabled}
        forcedSeason={forcedSeason}
        weatherPreset={weather.weatherPreset}
        windSpeedOverride={weather.windSpeedOverride}
        simGps={simGps}
        preferredPartner={preferredPartner}
        largeText={largeText}
        showButtonShapes={showButtonShapes}
        differentiateWithoutColor={differentiateWithoutColor}
        reduceTransparency={reduceTransparency}
        reduceMotionSim={reduceMotionSim}
        onChangeLocale={setLocale}
        onSetFixedTime={(date, season) => applyTimeOverride(date, false, season)}
        onResetLiveTime={() => applyTimeOverride(new Date(), true, null)}
        onChangeForcedSeason={setForcedSeason}
        onChangeWeatherPreset={weather.setWeatherPreset}
        onChangeWindSpeed={weather.setWindSpeedOverride}
        onChangeSimGps={handleSimGpsChange}
        onToggleLargeText={() => setLargeText((value) => !value)}
        onToggleButtonShapes={() => setShowButtonShapes((value) => !value)}
        onToggleDiffColor={() => setDifferentiateWithoutColor((value) => !value)}
        onToggleReduceTransparency={() => setReduceTransparency((value) => !value)}
        onToggleReduceMotion={() => setReduceMotionSim((value) => !value)}
        onSelectWidgetRoute={(route) => {
          commitManualRoute(route);
          setActiveTab('home');
        }}
        onTestNotificationBanner={() => {
          const bus = searchOutput.results[0];
          const msg = bus
            ? t(locale, 'notify.pushBody', t(locale, 'notify.busDescription', bus.departure, bus.stopSummary), 5)
            : t(locale, 'notify.pushBody', '8:00発｜コロンブスシティ → 海浜幕張駅', 5);
          notifications.setPushBanner({ id: String(Date.now()), title: t(locale, 'notify.pushTitle'), body: msg });
        }}
        onOpenTutorial={() => setActiveSheet({ kind: 'tutorial' })}
        onClose={() => setDrawerOpen(false)}
      />

      <BusTimeSheets
        activeSheet={activeSheet}
        alertState={alertState}
        locale={locale}
        palette={palette}
        weather={weather.effectiveWeather}
        clockDate={clockDate}
        isStill={isStill}
        searchType={searchType}
        searchTime={searchTime}
        selectedRoute={selectedRoute}
        scheduledNotifications={notifications.scheduledNotifications}
        permissionStatus={notifications.permissionStatus}
        liveActivityBusId={notifications.liveActivity?.bus.id ?? null}
        prefersLiveActivity={prefersLiveActivity}
        appearancePref={appearancePref}
        cardOpacity={cardOpacity}
        weatherLastUpdate={weather.weatherLastUpdate}
        weatherFailedRecently={weather.weatherFailedRecently}
        onChangeSearchTime={setSearchTime}
        onRequestPermission={() => void notifications.requestWebNotificationPermission()}
        onScheduleNotification={(bus, mins, overrideLA) =>
          void notifications.handleScheduleNotification(bus, mins, overrideLA)
        }
        onStartLiveActivity={(bus) => notifications.startLiveActivityForBus(bus)}
        onEndLiveActivity={() => notifications.setLiveActivity(null)}
        onCancelNotification={(id) =>
          notifications.setScheduledNotifications((prev) => prev.filter((item) => item.id !== id))
        }
        onCancelAllNotifications={() => notifications.setScheduledNotifications([])}
        onChangeAppearance={setAppearancePref}
        onChangeCardOpacity={setCardOpacity}
        onToggleLiveActivity={setPrefersLiveActivity}
        onRefreshWeather={() => void weather.refreshWeather(true)}
        onCloseSheet={() => setActiveSheet(null)}
        onDismissAlert={() => setAlertState(null)}
      />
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
  return <TimetableTab {...props} timetable={TIMETABLES[props.selectedRoute]} />;
}
