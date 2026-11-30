'use client';

import { useEffect, useRef, useState } from 'react';
import { t, type BusLocale } from '../../../../../lib/bustime/l10n';
import { formatShortTime } from '../../../../../lib/bustime/calendar';
import {
  ALL_BUS_STOPS,
  BUS_STOPS,
  busNoteText,
  type Bus,
  type BusRouteId,
  type BusStopId,
} from '../../../../../lib/bustime/schedule';
import {
  DEPARTED_MINUTES_VALUE,
  IMMINENT_MINUTES_VALUE,
  type RouteDecision,
  type SearchType,
  type ServiceDay,
} from '../../../../../lib/bustime/search';
import styles from '../bustimeapp.module.css';
import { SkyIcon, type SkyIconName } from './SkyIcon';

export interface HomeTabProps {
  locale: BusLocale;
  largeText: boolean;
  nowDate: Date;
  selectedRoute: BusRouteId;
  selectedOrigin: BusStopId;
  selectedDestination: BusStopId;
  availableOrigins: BusStopId[];
  availableDestinations: BusStopId[];
  canSwapEndpoints: boolean;
  routeDecision: RouteDecision;
  routeDecisionDescription: string;
  routeAvailabilityMessage: string | null;
  locationPermissionDenied: boolean;
  serviceDay: ServiceDay;
  searchType: SearchType;
  searchTime: Date;
  searchResults: Bus[];
  searchResultDescription: string;
  remainingMinutes: Record<string, number>;
  countdownMessages: Record<string, string>;
  resultSectionTitle: string;
  followingSectionTitle: string;
  isRealtimeContext: boolean;
  serviceDayNotice: string | null;
  notificationUnavailableReason: string | null;
  scheduledBusIds: ReadonlySet<string>;
  onSelectOrigin: (stop: BusStopId) => void;
  onSelectDestination: (stop: BusStopId) => void;
  onSwapEndpoints: () => void;
  onUseCurrentLocation: () => void;
  onRetryLocationPermission: () => void;
  onSelectServiceDay: (day: ServiceDay) => void;
  onSelectSearchType: (type: SearchType) => void;
  onOpenTimePicker: () => void;
  onSetCurrentTime: () => void;
  onSelectBus: (bus: Bus) => void;
  onOpenNotifications: () => void;
  onOpenSettings: () => void;
  onOpenTutorial: () => void;
}

export function HomeTab(props: HomeTabProps) {
  const {
    locale,
    largeText,
    nowDate,
    selectedOrigin,
    selectedDestination,
    availableOrigins,
    availableDestinations,
    canSwapEndpoints,
    routeDecision,
    routeDecisionDescription,
    routeAvailabilityMessage,
    locationPermissionDenied,
    serviceDay,
    searchType,
    searchTime,
    searchResults,
    searchResultDescription,
    remainingMinutes,
    countdownMessages,
    resultSectionTitle,
    followingSectionTitle,
    isRealtimeContext,
    serviceDayNotice,
    notificationUnavailableReason,
    scheduledBusIds,
  } = props;

  const [openMenu, setOpenMenu] = useState<'origin' | 'destination' | null>(null);
  const routeRowRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!openMenu) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!routeRowRef.current?.contains(e.target as Node)) setOpenMenu(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [openMenu]);

  const hasScheduled = scheduledBusIds.size > 0;
  const nextBus = searchResults[0] ?? null;
  const followingBuses = searchResults.slice(1);
  const isViewingToday = serviceDay === 'today';

  const decisionIcon: SkyIconName =
    routeDecision === 'automatic'
      ? 'location.fill'
      : routeDecision === 'timeOfDay'
        ? 'clock.fill'
        : 'hand.tap.fill';

  const renderEndpointMenu = (
    kind: 'origin' | 'destination',
    label: string,
    selected: BusStopId,
    options: BusStopId[],
    onPick: (stop: BusStopId) => void,
  ) => {
    const isOpen = openMenu === kind;
    return (
      <div className={styles.stopMenuWrapper}>
        <button
          type="button"
          className={styles.stopMenuTrigger}
          disabled={options.length === 0}
          aria-expanded={isOpen}
          aria-label={t(locale, 'route.stopAccessibility', label, BUS_STOPS[selected].name)}
          onClick={() => setOpenMenu((cur) => (cur === kind ? null : kind))}
        >
          <span className={styles.stopNameBox}>
            {ALL_BUS_STOPS.map((id) => (
              <span key={id} className={styles.stopNamePhantom} aria-hidden="true">
                {BUS_STOPS[id].name}
              </span>
            ))}
            <span className={styles.stopNameVisible}>{BUS_STOPS[selected].name}</span>
          </span>
          <SkyIcon name="chevron.down" size={12} />
        </button>

        {isOpen && (
          <div
            className={`${styles.stopPopover} ${kind === 'destination' ? styles.stopPopoverEnd : ''}`}
            role="menu"
            aria-label={label}
          >
            {options.map((stopId) => {
              const info = BUS_STOPS[stopId];
              const active = stopId === selected;
              return (
                <button
                  key={stopId}
                  type="button"
                  role="menuitemradio"
                  aria-checked={active}
                  className={styles.stopPopoverItem}
                  onClick={() => {
                    onPick(stopId);
                    setOpenMenu(null);
                  }}
                >
                  <span>{info.name}</span>
                  <SkyIcon
                    name={active ? 'checkmark.circle.fill' : info.systemName}
                    size={16}
                  />
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  const renderCountdown = (bus: Bus) => {
    if (!isRealtimeContext) {
      return (
        <div className={styles.countdownRow}>
          <span className={styles.countdownNumber}>{bus.departure}</span>
          <span className={styles.countdownUnit}>{t(locale, 'result.departureSuffix')}</span>
        </div>
      );
    }

    const rem = remainingMinutes[bus.id];
    if (rem === undefined) {
      return <div className={styles.countdownPhrase}>{t(locale, 'result.calculating')}</div>;
    }
    if (rem === DEPARTED_MINUTES_VALUE) {
      return <div className={styles.countdownPhrase}>{t(locale, 'countdown.departed')}</div>;
    }
    if (rem === IMMINENT_MINUTES_VALUE) {
      return <div className={styles.countdownPhrase}>{t(locale, 'countdown.leavingSoon')}</div>;
    }
    if (rem < 60) {
      return (
        <div className={styles.countdownRow}>
          <span className={styles.countdownPrefix}>{t(locale, 'result.remainingPrefix')}</span>
          <span className={styles.countdownNumber}>{rem}</span>
          <span className={styles.countdownUnit}>{t(locale, 'result.unitMinute')}</span>
        </div>
      );
    }
    const hours = Math.floor(rem / 60);
    const mins = rem % 60;
    return (
      <div className={styles.countdownRow}>
        <span className={styles.countdownPrefix}>{t(locale, 'result.remainingPrefix')}</span>
        <span className={styles.countdownNumber}>{hours}</span>
        <span className={styles.countdownUnit}>{t(locale, 'result.unitHour')}</span>
        {mins > 0 && (
          <>
            <span className={styles.countdownNumber}>{mins}</span>
            <span className={styles.countdownUnit}>{t(locale, 'result.unitMinute')}</span>
          </>
        )}
      </div>
    );
  };

  return (
    <div className={styles.scrollContent} data-testid="bustime-home-tab">
      {/* 1. HomeHeaderBar */}
      <header className={styles.headerBar}>
        <div className={styles.brandCapsule}>
          <SkyIcon name="bus.fill" size={18} />
          <div className={styles.brandTexts}>
            <span className={styles.brandName}>{t(locale, 'home.brandName')}</span>
            <span className={styles.serviceName}>{t(locale, 'home.serviceName')}</span>
          </div>
        </div>

        <div className={styles.headerActions}>
          <button
            type="button"
            className={`${styles.iconBtn} ${styles.pressBtn} ${hasScheduled ? styles.iconBtnHighlighted : ''}`}
            aria-label={t(locale, 'home.notificationsButton')}
            onClick={props.onOpenNotifications}
          >
            <SkyIcon name={hasScheduled ? 'bell.badge.fill' : 'bell'} size={17} />
          </button>
          <button
            type="button"
            className={`${styles.iconBtn} ${styles.pressBtn}`}
            aria-label={t(locale, 'home.settingsButton')}
            onClick={props.onOpenSettings}
          >
            <SkyIcon name="gearshape" size={17} />
          </button>
          <button
            type="button"
            className={`${styles.iconBtn} ${styles.pressBtn}`}
            aria-label={t(locale, 'home.tutorialButton')}
            onClick={props.onOpenTutorial}
          >
            <SkyIcon name="questionmark" size={17} />
          </button>
        </div>
      </header>

      {/* 2. ServiceDayNotice */}
      {serviceDayNotice && (
        <div className={styles.skyCard} role="status">
          <div className={styles.noticeCardInner}>
            <span className={`${styles.noticeIcon} ${styles.noticeIconWarning}`}>
              <SkyIcon name="calendar.badge.exclamationmark" size={20} />
            </span>
            <div>
              <h2 className={styles.noticeCardTitle}>{t(locale, 'result.serviceNoticeTitle')}</h2>
              <p className={styles.noticeCardMsg}>{serviceDayNotice}</p>
            </div>
          </div>
        </div>
      )}

      {/* 3. DeparturesSection (NextDepartureHero) */}
      <section aria-label={resultSectionTitle}>
        {nextBus ? (
          <div className={styles.skyCard}>
            <div className={styles.heroStack}>
              <p className={styles.sectionLabel}>{resultSectionTitle}</p>
              {renderCountdown(nextBus)}
              <div className={styles.divider} />

              <div className={styles.heroTimesBlock}>
                <div className={styles.heroTimeRow} data-testid="next-bus-times">
                  <span className={styles.heroDepTime}>{nextBus.departure}</span>
                  <span className={styles.heroTimeSuffix}>{t(locale, 'result.departureSuffix')}</span>
                  <SkyIcon name="arrow.right" size={13} />
                  <span className={styles.heroArrTime}>{nextBus.arrival}</span>
                  <span className={styles.heroTimeSuffix}>{t(locale, 'result.arrivalSuffix')}</span>
                </div>
                <p className={styles.heroRouteSub}>
                  {nextBus.originName} → {nextBus.destinationName}
                </p>
                {busNoteText(nextBus, locale) && (
                  <p className={styles.heroNoteText}>{busNoteText(nextBus, locale)}</p>
                )}
              </div>

              {notificationUnavailableReason ? (
                <div className={styles.noticeRow}>
                  <span className={styles.noticeIcon}>
                    <SkyIcon name="info.circle" size={14} />
                  </span>
                  <span>{notificationUnavailableReason}</span>
                </div>
              ) : scheduledBusIds.has(nextBus.id) ? (
                <button
                  type="button"
                  className={`${styles.secondaryBtn} ${styles.pressBtn}`}
                  onClick={() => props.onSelectBus(nextBus)}
                >
                  <SkyIcon name="bell.fill" size={15} />
                  <span>{t(locale, 'result.notifyScheduled')}</span>
                </button>
              ) : (
                <button
                  type="button"
                  className={`${styles.primaryBtn} ${styles.pressBtn}`}
                  onClick={() => props.onSelectBus(nextBus)}
                >
                  <SkyIcon name="bell" size={15} />
                  <span>{t(locale, 'result.notify')}</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className={styles.skyCard}>
            <div className={styles.noticeCardInner}>
              <span className={styles.noticeIcon}>
                <SkyIcon name="bus" size={20} />
              </span>
              <div>
                <h2 className={styles.noticeCardTitle}>{t(locale, 'result.emptyTitle')}</h2>
                <p className={styles.noticeCardMsg}>{t(locale, 'result.emptyMessage')}</p>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* 4. RouteHeaderCard */}
      <section className={`${styles.skyCard} ${styles.skyCardCompact}`} aria-label={t(locale, 'route.originLabel')}>
        <div className={styles.routeCardInner}>
          <div ref={routeRowRef}>
            {largeText ? (
              <div className={styles.routeRowAccessibility}>
                <div className={styles.routeAccessTop}>
                  {renderEndpointMenu(
                    'origin',
                    t(locale, 'route.originLabel'),
                    selectedOrigin,
                    availableOrigins,
                    props.onSelectOrigin,
                  )}
                  <button
                    type="button"
                    className={`${styles.swapBtn} ${styles.pressBtn}`}
                    disabled={!canSwapEndpoints}
                    aria-label={t(locale, 'route.swapLabel')}
                    onClick={props.onSwapEndpoints}
                  >
                    <SkyIcon name="arrow.left.arrow.right" size={16} />
                  </button>
                </div>
                <div className={styles.routeAccessBottom}>
                  <SkyIcon name="arrow.turn.down.right" size={14} />
                  {renderEndpointMenu(
                    'destination',
                    t(locale, 'route.destinationLabel'),
                    selectedDestination,
                    availableDestinations,
                    props.onSelectDestination,
                  )}
                </div>
              </div>
            ) : (
              <div className={styles.routeRow}>
                {renderEndpointMenu(
                  'origin',
                  t(locale, 'route.originLabel'),
                  selectedOrigin,
                  availableOrigins,
                  props.onSelectOrigin,
                )}
                <SkyIcon name="arrow.right" size={14} />
                {renderEndpointMenu(
                  'destination',
                  t(locale, 'route.destinationLabel'),
                  selectedDestination,
                  availableDestinations,
                  props.onSelectDestination,
                )}
                <button
                  type="button"
                  className={`${styles.swapBtn} ${styles.pressBtn}`}
                  disabled={!canSwapEndpoints}
                  aria-label={t(locale, 'route.swapLabel')}
                  onClick={props.onSwapEndpoints}
                >
                  <SkyIcon name="arrow.left.arrow.right" size={16} />
                </button>
              </div>
            )}
          </div>

          <div className={styles.decisionRow}>
            <div className={styles.decisionInfo}>
              <SkyIcon name={decisionIcon} size={13} />
              <span>{routeDecisionDescription}</span>
            </div>
            {routeDecision !== 'automatic' && (
              <button
                type="button"
                className={`${styles.outlineActionBtn} ${styles.pressBtn}`}
                onClick={props.onUseCurrentLocation}
              >
                <SkyIcon name="location" size={13} />
                <span>{t(locale, 'route.useCurrentLocation')}</span>
              </button>
            )}
          </div>

          {routeAvailabilityMessage && (
            <div className={`${styles.noticeRow} ${styles.noticeRowWarning}`}>
              <span className={`${styles.noticeIcon} ${styles.noticeIconWarning}`}>
                <SkyIcon name="exclamationmark.circle.fill" size={14} />
              </span>
              <span>{routeAvailabilityMessage}</span>
            </div>
          )}

          {locationPermissionDenied && (
            <div>
              <div className={`${styles.noticeRow} ${styles.noticeRowWarning}`}>
                <span className={`${styles.noticeIcon} ${styles.noticeIconWarning}`}>
                  <SkyIcon name="location.slash.fill" size={14} />
                </span>
                <span>{t(locale, 'route.locationPermissionDenied')}</span>
              </div>
              <button
                type="button"
                className={styles.textActionBtn}
                onClick={props.onRetryLocationPermission}
              >
                {t(locale, 'route.openLocationSettings')}
              </button>
            </div>
          )}
        </div>
      </section>

      {/* 5. ServiceDayTimeCard */}
      <section className={`${styles.skyCard} ${styles.skyCardCompact}`} aria-label={t(locale, 'when.title')}>
        <div className={styles.whenInner}>
          <p className={styles.sectionLabel}>{t(locale, 'when.title')}</p>

          <div className={styles.segmentTrack} role="group" aria-label={t(locale, 'when.title')}>
            {(
              [
                { id: 'today', label: t(locale, 'when.serviceDayTodayName') },
                { id: 'otherWeekday', label: t(locale, 'when.serviceDayOtherWeekdayName') },
              ] as const
            ).map((item) => {
              const selected = serviceDay === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={selected}
                  className={`${styles.segmentChip} ${styles.pressBtn} ${selected ? styles.segmentChipSelected : ''}`}
                  onClick={() => props.onSelectServiceDay(item.id)}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className={styles.segmentTrack} role="group" aria-label={t(locale, 'when.searchTypeDeparture')}>
            {(
              [
                { id: 'departure', label: t(locale, 'when.searchTypeDeparture') },
                { id: 'arrival', label: t(locale, 'when.searchTypeArrival') },
              ] as const
            ).map((item) => {
              const selected = searchType === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={selected}
                  className={`${styles.segmentChip} ${styles.pressBtn} ${selected ? styles.segmentChipSelected : ''}`}
                  onClick={() => props.onSelectSearchType(item.id)}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className={styles.timeRow}>
            <div className={styles.timePickerWrap}>
              <span className={styles.timeFieldTitle}>
                {t(
                  locale,
                  searchType === 'departure' ? 'when.departureTimeTitle' : 'when.arrivalTimeTitle',
                )}
              </span>
              <button
                type="button"
                className={`${styles.timeTriggerBtn} ${styles.pressBtn}`}
                data-testid="search-time-picker"
                onClick={props.onOpenTimePicker}
              >
                {formatShortTime(searchTime, locale)}
              </button>
            </div>

            {isViewingToday && (
              <button
                type="button"
                className={`${styles.outlineActionBtn} ${styles.pressBtn}`}
                onClick={props.onSetCurrentTime}
              >
                <SkyIcon name="clock.arrow.circlepath" size={14} />
                <span>{t(locale, 'when.currentTime')}</span>
              </button>
            )}
          </div>

          <div className={styles.resultSummaryBox} role="status">
            {searchResults.length === 0 && <SkyIcon name="exclamationmark.circle" size={14} />}
            <span>{searchResultDescription}</span>
          </div>
        </div>
      </section>

      {/* 6. FollowingDepartures */}
      {followingBuses.length > 0 && (
        <section className={styles.skyCard} aria-label={followingSectionTitle}>
          <div className={styles.followingStack}>
            <p className={styles.sectionLabel}>{followingSectionTitle}</p>
            {followingBuses.map((bus) => {
              const isScheduled = scheduledBusIds.has(bus.id);
              const canSchedule = notificationUnavailableReason === null;
              const note = busNoteText(bus, locale);
              const countdown = countdownMessages[bus.id];
              return (
                <button
                  key={bus.id}
                  type="button"
                  disabled={!canSchedule}
                  className={`${styles.followingRow} ${styles.pressBtn}`}
                  onClick={() => props.onSelectBus(bus)}
                >
                  <div className={styles.followingRowTimes}>
                    <div className={styles.followingRowTop}>
                      <span className={styles.followingDep}>{bus.departure}</span>
                      <SkyIcon name="arrow.right" size={12} />
                      <span className={styles.followingArr}>{bus.arrival}</span>
                    </div>
                    {note && <span className={styles.followingNote}>{note}</span>}
                  </div>
                  <div className={styles.followingRight}>
                    {countdown && <span className={styles.followingCountdown}>{countdown}</span>}
                    {canSchedule && (
                      <span style={{ color: isScheduled ? 'var(--sky-accent)' : 'var(--sky-ink-secondary)', display: 'flex' }}>
                        <SkyIcon name={isScheduled ? 'bell.fill' : 'bell'} size={16} />
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* 7. ServiceFooter */}
      <footer className={styles.serviceFooter} data-reference-time={nowDate.toISOString()}>
        <span className={styles.footerDot} aria-hidden="true" />
        <span>{t(locale, 'result.footer')}</span>
      </footer>
    </div>
  );
}
