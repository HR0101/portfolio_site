'use client';

import { useEffect, useMemo, useRef } from 'react';
import { getJapanParts, pad2, parseTimeString } from '../../../../../lib/bustime/calendar';
import { t, type BusLocale } from '../../../../../lib/bustime/l10n';
import { BUS_ROUTES, busNoteText, type Bus, type BusRouteId } from '../../../../../lib/bustime/schedule';
import { groupTimetableByHour, hasBusDeparted } from '../../../../../lib/bustime/search';
import styles from '../bustimeapp.module.css';
import { SkyIcon } from './SkyIcon';

export interface TimetableTabProps {
  locale: BusLocale;
  selectedRoute: BusRouteId;
  timetable: Bus[];
  searchResults: Bus[];
  scheduledBusIds: ReadonlySet<string>;
  holidayMessage: string | null;
  isServiceSuspended: boolean;
  referenceDate: Date;
  differentiateWithoutColor: boolean;
  onSelectBus: (bus: Bus) => void;
}

export function TimetableTab({
  locale,
  selectedRoute,
  timetable,
  searchResults,
  scheduledBusIds,
  holidayMessage,
  isServiceSuspended,
  referenceDate,
  differentiateWithoutColor,
  onSelectBus,
}: TimetableTabProps) {
  const hourGroups = useMemo(() => groupTimetableByHour(timetable), [timetable]);
  const currentHour = getJapanParts(referenceDate).hour;
  const recommendedIds = useMemo(() => new Set(searchResults.map((b) => b.id)), [searchResults]);

  const initialScrollHour = useMemo(() => {
    const firstRec = searchResults[0];
    if (firstRec) {
      const p = parseTimeString(firstRec.departure);
      if (p) return p.hour;
    }
    return hourGroups.find((g) => g.hour === currentHour)?.hour ?? hourGroups.at(-1)?.hour ?? null;
  }, [searchResults, hourGroups, currentHour]);

  const didScrollRef = useRef(false);
  const hourRowRefs = useRef<Record<number, HTMLDivElement | null>>({});

  useEffect(() => {
    if (didScrollRef.current || initialScrollHour === null) return;
    didScrollRef.current = true;
    const target = hourRowRefs.current[initialScrollHour];
    if (target) {
      target.scrollIntoView({ block: 'center', behavior: 'auto' });
    }
  }, [initialScrollHour]);

  const showsNotificationHint =
    timetable.length > 0 && scheduledBusIds.size === 0 && !isServiceSuspended;

  return (
    <div
      className={`${styles.scrollContent} ${styles.scrollContentTimetable}`}
      data-testid="bustime-timetable-tab"
    >
      {/* Header card */}
      <section className={styles.skyCard}>
        <p className={styles.sectionLabel}>{t(locale, 'timetable.title')}</p>
        <div className={styles.ttHeaderTop} style={{ marginTop: 8 }}>
          <h1 className={styles.ttRouteTitle}>{BUS_ROUTES[selectedRoute].rawValue}</h1>
          <span className={styles.ttCount}>
            {t(locale, 'timetable.serviceCount', timetable.length)}
          </span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 12 }}>
          <div className={styles.noticeRow}>
            <span className={styles.noticeIcon}>
              <SkyIcon name="arrow.left.arrow.right" size={14} />
            </span>
            <span>{t(locale, 'timetable.routeHint')}</span>
          </div>
          {showsNotificationHint && (
            <div className={styles.noticeRow}>
              <span className={styles.noticeIcon}>
                <SkyIcon name="bell" size={14} />
              </span>
              <span>{t(locale, 'timetable.notificationHintTitle')}</span>
            </div>
          )}
        </div>
      </section>

      {/* Holiday notice */}
      {holidayMessage && (
        <section className={styles.skyCard} role="status">
          <div className={styles.noticeCardInner}>
            <span className={`${styles.noticeIcon} ${styles.noticeIconWarning}`}>
              <SkyIcon name="calendar.badge.exclamationmark" size={20} />
            </span>
            <div>
              <h2 className={styles.noticeCardTitle}>{t(locale, 'timetable.serviceNoticeTitle')}</h2>
              <p className={styles.noticeCardMsg}>{holidayMessage}</p>
            </div>
          </div>
        </section>
      )}

      {/* Grid or empty */}
      {timetable.length === 0 ? (
        <section className={styles.skyCard}>
          <div className={styles.noticeCardInner}>
            <span className={styles.noticeIcon}>
              <SkyIcon name="bus" size={20} />
            </span>
            <div>
              <h2 className={styles.noticeCardTitle}>{t(locale, 'timetable.emptyTitle')}</h2>
              <p className={styles.noticeCardMsg}>{t(locale, 'timetable.emptyMessage')}</p>
            </div>
          </div>
        </section>
      ) : (
        <>
          <section
            className={`${styles.skyCard} ${styles.skyCardDense}`}
            aria-label={t(locale, 'timetable.title')}
            data-testid="timetable-grid"
          >
            {hourGroups.map((group, idx) => {
              const isCurrentHour = group.hour === currentHour;
              return (
                <div key={group.hour}>
                  <div
                    ref={(el) => {
                      hourRowRefs.current[group.hour] = el;
                    }}
                    className={`${styles.ttHourRow} ${isCurrentHour ? styles.ttHourRowCurrent : ''}`}
                    aria-label={t(locale, 'timetable.hourAccessibility', group.hour)}
                  >
                    <span
                      className={`${styles.ttHourLabel} ${isCurrentHour ? styles.ttHourLabelCurrent : ''}`}
                    >
                      {group.hour}
                    </span>
                    <div className={styles.ttMinuteGrid}>
                      {group.buses.map((bus) => {
                        const isScheduled = scheduledBusIds.has(bus.id);
                        const isRecommended = recommendedIds.has(bus.id);
                        const departed = hasBusDeparted(bus, referenceDate);
                        const parsed = parseTimeString(bus.departure);
                        const minuteStr = parsed ? pad2(parsed.minute) : bus.departure;
                        const note = busNoteText(bus, locale);
                        let label = t(locale, 'timetable.cellAccessibility', bus.departure, bus.arrival);
                        if (note) label += `、${note}`;
                        if (isScheduled) label += t(locale, 'timetable.cellScheduled');
                        if (departed) label += t(locale, 'timetable.cellDeparted');

                        return (
                          <button
                            key={bus.id}
                            type="button"
                            disabled={isServiceSuspended}
                            aria-label={label}
                            className={[
                              styles.ttCell,
                              styles.pressBtn,
                              isScheduled ? styles.ttCellScheduled : '',
                              isRecommended && !isScheduled ? styles.ttCellRecommended : '',
                              departed ? styles.ttCellDeparted : '',
                            ]
                              .filter(Boolean)
                              .join(' ')}
                            onClick={() => onSelectBus(bus)}
                          >
                            <span className={styles.ttMinuteNum}>{minuteStr}</span>
                            <span
                              className={`${styles.ttNoteDot} ${bus.noteKey ? '' : styles.ttNoteDotHidden}`}
                              aria-hidden="true"
                            />
                            {differentiateWithoutColor && isScheduled && (
                              <span className={styles.ttCellBellMark} aria-hidden="true">
                                <SkyIcon name="bell.fill" size={9} />
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  {idx < hourGroups.length - 1 && <div className={styles.divider} />}
                </div>
              );
            })}
          </section>

          {/* Legend */}
          <div className={`${styles.ttLegend} ${styles.skyNoticeSurface}`}>
            <div className={styles.noticeRow}>
              <span className={styles.noticeIcon}>
                <SkyIcon name="bell.fill" size={14} />
              </span>
              <span>
                {t(
                  locale,
                  differentiateWithoutColor
                    ? 'timetable.legendScheduledMark'
                    : 'timetable.legendScheduled',
                )}
              </span>
            </div>
            {differentiateWithoutColor && (
              <div className={styles.noticeRow}>
                <span className={styles.noticeIcon}>
                  <SkyIcon name="rectangle.dashed" size={14} />
                </span>
                <span>{t(locale, 'timetable.legendRecommendedMark')}</span>
              </div>
            )}
            <div className={styles.noticeRow}>
              <span className={styles.noticeIcon}>
                <SkyIcon name="smallcircle.filled.circle" size={14} />
              </span>
              <span>{t(locale, 'timetable.legendNote')}</span>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
