'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  formatNotificationDate,
  getJapanParts,
  makeJapanDate,
  notificationDate,
  pad2,
} from '../../../../../lib/bustime/calendar';
import { intlLocaleFor, t, type BusLocale } from '../../../../../lib/bustime/l10n';
import { type Bus } from '../../../../../lib/bustime/schedule';
import {
  CARD_OPACITY_MAX,
  CARD_OPACITY_MIN,
  computeSkyPalette,
  type AppearancePreference,
  type SkyPalette,
} from '../../../../../lib/bustime/skyPalette';
import { type SkyWeather } from '../../../../../lib/bustime/weather';
import styles from '../bustimeapp.module.css';
import { SkyCanvasView } from './SkyCanvasView';
import { SkyIcon, type SkyIconName } from './SkyIcon';

export interface ScheduledBusNotification {
  id: string;
  busID: string;
  originName: string;
  destinationName: string;
  stopSummary: string;
  departure: string;
  routeName: string;
  departureDateMs: number;
  notificationDateMs: number;
  minutesBefore: number;
}

export type NotificationPermissionState = 'notDetermined' | 'authorized' | 'denied' | 'unsupported';

const SHEET_WEB_TEXT: Record<
  BusLocale,
  {
    deniedHint: string;
    unsupportedHint: string;
    tabOpenCaveat: string;
    permUnsupportedTitle: string;
    directInput: string;
    stepMinutes: (delta: number) => string;
  }
> = {
  ja: {
    deniedHint:
      'アドレスバー左のサイト設定から「通知」を許可して再読み込みしてください。許可がない場合もページ内バナーと Live Activity は利用できます。',
    unsupportedHint:
      'このブラウザは OS 通知 API に対応していないため、ページ内バナーと画面上部の Live Activity でお知らせします。',
    tabOpenCaveat: 'Web版の通知と Live Activity は、このページを開いている間だけ動作します。',
    permUnsupportedTitle: 'ブラウザ通知非対応（ページ内表示のみ）',
    directInput: '時刻を直接入力',
    stepMinutes: (d) => `${d > 0 ? `+${d}` : d}分`,
  },
  en: {
    deniedHint:
      'Allow Notifications from your browser’s site settings in the address bar and reload. Even when blocked, the in-page banner and Live Activity still work.',
    unsupportedHint:
      'This browser does not support OS Web Notifications; in-page banners and floating Live Activity will still alert you.',
    tabOpenCaveat: 'On the Web, scheduled alerts and Live Activity remain active while this tab is open.',
    permUnsupportedTitle: 'OS Notifications Unavailable (In-Page Only)',
    directInput: 'Enter time',
    stepMinutes: (d) => `${d > 0 ? `+${d}` : d}m`,
  },
  'zh-Hans': {
    deniedHint:
      '请在地址栏的网站设置中允许“通知”后刷新页面。即使未授予系统通知权限，页内横幅和实时活动仍可使用。',
    unsupportedHint:
      '当前浏览器不支持系统通知 API，将通过页内横幅和顶部悬浮实时活动提醒您。',
    tabOpenCaveat: '网页版的定时提醒与实时活动仅在保持此页面打开期间有效。',
    permUnsupportedTitle: '不支持系统通知（仅页内提醒）',
    directInput: '直接输入时间',
    stepMinutes: (d) => `${d > 0 ? `+${d}` : d}分`,
  },
};

interface SheetFrameProps {
  title: string;
  doneLabel: string;
  palette: SkyPalette;
  weather: SkyWeather;
  nowDate: Date;
  isStill: boolean;
  compact?: boolean;
  onClose: () => void;
  children: ReactNode;
}

function SheetFrame({
  title,
  doneLabel,
  palette,
  weather,
  nowDate,
  isStill,
  compact = false,
  onClose,
  children,
}: SheetFrameProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className={styles.sheetBackdrop}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={`${styles.sheetPanel} ${compact ? styles.sheetPanelCompact : ''}`}>
        <div className={styles.sheetBg}>
          <SkyCanvasView palette={palette} weather={weather} nowDate={nowDate} isStill={isStill} />
        </div>
        <div className={styles.sheetGrabber} aria-hidden="true" />
        <div className={styles.sheetNavBar}>
          <h2 className={styles.sheetNavTitle}>{title}</h2>
          <button
            type="button"
            className={`${styles.sheetNavDone} ${styles.pressBtn}`}
            onClick={onClose}
          >
            {doneLabel}
          </button>
        </div>
        <div className={styles.sheetScroll}>{children}</div>
      </div>
    </div>
  );
}

/* ── Time Picker Wheel Sheet ── */
export interface TimePickerSheetProps {
  locale: BusLocale;
  title: string;
  doneLabel: string;
  palette: SkyPalette;
  weather: SkyWeather;
  nowDate: Date;
  isStill: boolean;
  value: Date;
  onChange: (nextDate: Date) => void;
  onClose: () => void;
}

export function TimePickerSheet({
  locale,
  title,
  doneLabel,
  palette,
  weather,
  nowDate,
  isStill,
  value,
  onChange,
  onClose,
}: TimePickerSheetProps) {
  const parts = getJapanParts(value);
  const hourRef = useRef<HTMLDivElement | null>(null);
  const minRef = useRef<HTMLDivElement | null>(null);
  const syncingScrollRef = useRef(false);
  const syncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copy = SHEET_WEB_TEXT[locale] ?? SHEET_WEB_TEXT.ja;

  useEffect(() => {
    syncingScrollRef.current = true;
    hourRef.current?.scrollTo({ top: parts.hour * 40, behavior: 'auto' });
    minRef.current?.scrollTo({ top: parts.minute * 40, behavior: 'auto' });
    if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    syncTimerRef.current = setTimeout(() => {
      syncingScrollRef.current = false;
    }, 80);
  }, [parts.hour, parts.minute]);

  useEffect(() => {
    return () => {
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    };
  }, []);

  const updateTime = (h: number, m: number) => {
    onChange(makeJapanDate(parts.year, parts.month, parts.day, h, m, 0));
  };

  const shiftMinutes = (delta: number) => {
    const total = ((parts.hour * 60 + parts.minute + delta) % 1440 + 1440) % 1440;
    updateTime(Math.floor(total / 60), total % 60);
  };

  return (
    <SheetFrame
      title={title}
      doneLabel={doneLabel}
      palette={palette}
      weather={weather}
      nowDate={nowDate}
      isStill={isStill}
      compact
      onClose={onClose}
    >
      <div className={styles.skyCard} style={{ padding: 12 }}>
        <div className={styles.timeControlsRow}>
          <input
            type="time"
            aria-label={copy.directInput}
            className={styles.timeDirectInput}
            value={`${pad2(parts.hour)}:${pad2(parts.minute)}`}
            onChange={(e) => {
              const [hStr, mStr] = e.target.value.split(':');
              const h = Number(hStr);
              const m = Number(mStr);
              if (Number.isInteger(h) && Number.isInteger(m) && h >= 0 && h <= 23 && m >= 0 && m <= 59) {
                updateTime(h, m);
              }
            }}
          />
          <div className={styles.timeStepGroup}>
            {([-15, -5, 5, 15] as const).map((delta) => (
              <button
                key={delta}
                type="button"
                className={`${styles.timeStepBtn} ${styles.pressBtn}`}
                onClick={() => shiftMinutes(delta)}
              >
                {copy.stepMinutes(delta)}
              </button>
            ))}
          </div>
        </div>

        <div className={styles.wheelWrap}>
          <div className={styles.wheelHighlight} aria-hidden="true" />
          <span className={styles.wheelColon} aria-hidden="true">
            :
          </span>
          <div
            ref={hourRef}
            className={styles.wheelColumn}
            aria-label="時"
            onScroll={(e) => {
              if (syncingScrollRef.current) return;
              const h = Math.min(23, Math.max(0, Math.round(e.currentTarget.scrollTop / 40)));
              if (h !== parts.hour) updateTime(h, parts.minute);
            }}
          >
            {Array.from({ length: 24 }, (_, h) => (
              <button
                key={h}
                type="button"
                className={`${styles.wheelOption} ${h === parts.hour ? styles.wheelOptionActive : ''}`}
                onClick={() => updateTime(h, parts.minute)}
              >
                {pad2(h)}
              </button>
            ))}
          </div>

          <div
            ref={minRef}
            className={styles.wheelColumn}
            aria-label="分"
            onScroll={(e) => {
              if (syncingScrollRef.current) return;
              const m = Math.min(59, Math.max(0, Math.round(e.currentTarget.scrollTop / 40)));
              if (m !== parts.minute) updateTime(parts.hour, m);
            }}
          >
            {Array.from({ length: 60 }, (_, m) => (
              <button
                key={m}
                type="button"
                className={`${styles.wheelOption} ${m === parts.minute ? styles.wheelOptionActive : ''}`}
                onClick={() => updateTime(parts.hour, m)}
              >
                {pad2(m)}
              </button>
            ))}
          </div>
        </div>
      </div>
    </SheetFrame>
  );
}

/* ── Notification Options Sheet ── */
export interface NotificationOptionsSheetProps {
  locale: BusLocale;
  palette: SkyPalette;
  weather: SkyWeather;
  nowDate: Date;
  isStill: boolean;
  bus: Bus;
  routeName: string;
  scheduledNotification: ScheduledBusNotification | null;
  permissionStatus: NotificationPermissionState;
  liveActivityBusId: string | null;
  isLiveActivityEnabled: boolean;
  onRequestPermission: () => void;
  onSchedule: (minutes: number) => void;
  onStartLiveActivity: () => void;
  onEndLiveActivity: () => void;
  onClose: () => void;
}

export function NotificationOptionsSheet({
  locale,
  palette,
  weather,
  nowDate,
  isStill,
  bus,
  routeName,
  scheduledNotification,
  permissionStatus,
  liveActivityBusId,
  isLiveActivityEnabled,
  onRequestPermission,
  onSchedule,
  onStartLiveActivity,
  onEndLiveActivity,
  onClose,
}: NotificationOptionsSheetProps) {
  const reminderMinutes = [5, 10, 15];

  return (
    <SheetFrame
      title={t(locale, 'options.title')}
      doneLabel={t(locale, 'common.close')}
      palette={palette}
      weather={weather}
      nowDate={nowDate}
      isStill={isStill}
      onClose={onClose}
    >
      {/* Target Bus */}
      <div className={styles.skyCard} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <p className={styles.sectionLabel}>{t(locale, 'options.targetSection')}</p>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 4 }}>
          <span
            style={{
              fontFamily: 'var(--bustime-font-rounded)',
              fontSize: 32,
              fontWeight: 600,
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {bus.departure}
          </span>
          <span className={styles.heroTimeSuffix}>{t(locale, 'result.departureSuffix')}</span>
        </div>
        <p className={styles.heroRouteSub}>{bus.stopSummary}</p>
        {bus.intermediateStops.length > 0 && (
          <div className={styles.noticeRow}>
            <span className={styles.noticeIcon}>
              <SkyIcon name="mappin.and.ellipse" size={14} />
            </span>
            <span>
              {t(
                locale,
                'options.intermediateStops',
                bus.intermediateStops.map((s) => s.name).join('、'),
              )}
            </span>
          </div>
        )}
        {routeName !== bus.stopSummary && (
          <p className={styles.noticeCardMsg} style={{ fontSize: 12 }}>
            {routeName}
          </p>
        )}
      </div>

      {/* Local notifications */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <p className={styles.sectionLabel}>{t(locale, 'options.standardSection')}</p>
        {scheduledNotification && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <p style={{ margin: 0, fontSize: 13, fontWeight: 500, color: 'var(--sky-accent-readable)' }}>
              {t(
                locale,
                'options.currentSetting',
                t(
                  locale,
                  'notify.minutesBefore',
                  scheduledNotification.minutesBefore,
                  formatNotificationDate(new Date(scheduledNotification.notificationDateMs), locale),
                ),
              )}
            </p>
            <p style={{ margin: 0, fontSize: 12, color: 'var(--sky-ink-secondary)' }}>
              {t(locale, 'options.onlyOnePerBus')}
            </p>
          </div>
        )}

        {reminderMinutes.map((mins) => {
          const calc = notificationDate(bus.departure, mins, nowDate);
          const disabled = calc === null;
          return (
            <button
              key={mins}
              type="button"
              disabled={disabled}
              className={`${styles.optionRowBtn} ${styles.pressBtn}`}
              onClick={() => onSchedule(mins)}
            >
              <span
                className={disabled ? styles.optionRowDisabled : ''}
                style={{ display: 'flex', alignItems: 'center', gap: 12, width: '100%' }}
              >
                <span style={{ color: 'var(--sky-ink-secondary)', display: 'flex' }}>
                  <SkyIcon name="bell" size={17} />
                </span>
                <span className={styles.optionRowContent}>
                  <span className={styles.optionRowTitle}>
                    {t(locale, 'options.minutesBefore', mins)}
                  </span>
                  <span className={styles.optionRowSub}>
                    {calc
                      ? t(
                          locale,
                          'options.notificationTime',
                          formatNotificationDate(calc.notificationDate, locale),
                        )
                      : t(locale, 'options.notAvailable')}
                  </span>
                </span>
                <span style={{ color: 'var(--sky-ink-secondary)', display: 'flex' }}>
                  <SkyIcon name="chevron.right" size={14} />
                </span>
              </span>
            </button>
          );
        })}

        <div className={styles.skyNoticeSurface}>
          {permissionStatus === 'notDetermined' && (
            <button
              type="button"
              className={styles.textActionBtn}
              style={{ minHeight: 32 }}
              onClick={onRequestPermission}
            >
              {t(locale, 'options.allowInSettings')}
            </button>
          )}

          {permissionStatus === 'denied' && (
            <>
              <div className={`${styles.noticeRow} ${styles.noticeRowWarning}`}>
                <span className={`${styles.noticeIcon} ${styles.noticeIconWarning}`}>
                  <SkyIcon name="exclamationmark.circle.fill" size={14} />
                </span>
                <span>{t(locale, 'options.notPermitted')}</span>
              </div>
              <p className={styles.noticeCardMsg} style={{ fontSize: 12 }}>
                {(SHEET_WEB_TEXT[locale] ?? SHEET_WEB_TEXT.ja).deniedHint}
              </p>
            </>
          )}

          {permissionStatus === 'unsupported' && (
            <div className={styles.noticeRow}>
              <span className={styles.noticeIcon}>
                <SkyIcon name="info.circle" size={14} />
              </span>
              <span>{(SHEET_WEB_TEXT[locale] ?? SHEET_WEB_TEXT.ja).unsupportedHint}</span>
            </div>
          )}

          <div className={styles.noticeRow}>
            <span className={styles.noticeIcon}>
              <SkyIcon name="info.circle" size={14} />
            </span>
            <span>{t(locale, 'options.timetableCaveat')}</span>
          </div>

          <div className={styles.noticeRow}>
            <span className={styles.noticeIcon}>
              <SkyIcon name="info.circle" size={14} />
            </span>
            <span>{(SHEET_WEB_TEXT[locale] ?? SHEET_WEB_TEXT.ja).tabOpenCaveat}</span>
          </div>
        </div>
      </div>

      {/* Live Activity */}
      <div className={styles.skyCard} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <p className={styles.sectionLabel}>Live Activity</p>
        <p className={styles.noticeCardMsg}>{t(locale, 'options.liveActivityDescription')}</p>

        {!isLiveActivityEnabled ? (
          <div className={styles.noticeRow}>
            <span className={styles.noticeIcon}>
              <SkyIcon name="info.circle" size={14} />
            </span>
            <span>{t(locale, 'options.autoStartOff')}</span>
          </div>
        ) : scheduledNotification ? (
          <p style={{ margin: 0, fontSize: 12, fontWeight: 500, color: 'var(--sky-accent-readable)' }}>
            {t(locale, 'options.existingAlertKept', scheduledNotification.minutesBefore)}
          </p>
        ) : (
          <p style={{ margin: 0, fontSize: 12, fontWeight: 500, color: 'var(--sky-accent-readable)' }}>
            {t(locale, 'options.autoStartDescription')}
          </p>
        )}

        {liveActivityBusId === bus.id ? (
          <button
            type="button"
            className={`${styles.secondaryBtn} ${styles.pressBtn}`}
            style={{ width: '100%', minHeight: 48, borderColor: 'var(--sky-warning)' }}
            onClick={onEndLiveActivity}
          >
            <SkyIcon name="stop.circle" size={16} />
            <span>{t(locale, 'options.endThisDisplay')}</span>
          </button>
        ) : liveActivityBusId === null ? (
          <button
            type="button"
            className={`${styles.primaryBtn} ${styles.primaryBtnFull} ${styles.pressBtn}`}
            onClick={onStartLiveActivity}
          >
            <SkyIcon name="lock.rectangle.on.rectangle" size={16} />
            <span>
              {t(
                locale,
                scheduledNotification ? 'options.startKeepingAlert' : 'options.startWithAlert',
              )}
            </span>
          </button>
        ) : (
          <div className={styles.noticeRow}>
            <span className={styles.noticeIcon}>
              <SkyIcon name="info.circle" size={14} />
            </span>
            <span>{t(locale, 'options.otherBusShowing')}</span>
          </div>
        )}
      </div>
    </SheetFrame>
  );
}

/* ── Notification Management Sheet ── */
export interface NotificationManagementSheetProps {
  locale: BusLocale;
  palette: SkyPalette;
  weather: SkyWeather;
  nowDate: Date;
  isStill: boolean;
  permissionStatus: NotificationPermissionState;
  notifications: ScheduledBusNotification[];
  liveActivityBusId: string | null;
  onRequestPermission: () => void;
  onEndLiveActivity: () => void;
  onCancelNotification: (id: string) => void;
  onCancelAll: () => void;
  onClose: () => void;
}

export function NotificationManagementSheet({
  locale,
  palette,
  weather,
  nowDate,
  isStill,
  permissionStatus,
  notifications,
  liveActivityBusId,
  onRequestPermission,
  onEndLiveActivity,
  onCancelNotification,
  onCancelAll,
  onClose,
}: NotificationManagementSheetProps) {
  const isAuthorized = permissionStatus === 'authorized';
  const isUnsupported = permissionStatus === 'unsupported';
  const copy = SHEET_WEB_TEXT[locale] ?? SHEET_WEB_TEXT.ja;
  const permTitle = isUnsupported
    ? copy.permUnsupportedTitle
    : t(
        locale,
        permissionStatus === 'authorized'
          ? 'permission.authorized'
          : permissionStatus === 'denied'
            ? 'permission.denied'
            : 'permission.notDetermined',
      );
  const permDescription =
    permissionStatus === 'denied'
      ? copy.deniedHint
      : isUnsupported
        ? copy.unsupportedHint
        : t(locale, 'manage.permissionMessage');

  return (
    <SheetFrame
      title={t(locale, 'manage.title')}
      doneLabel={t(locale, 'common.close')}
      palette={palette}
      weather={weather}
      nowDate={nowDate}
      isStill={isStill}
      onClose={onClose}
    >
      {/* Permission card */}
      <div className={styles.skyCard}>
        <div className={styles.noticeCardInner}>
          <span
            style={{
              color: isAuthorized ? 'var(--sky-positive)' : isUnsupported ? 'var(--sky-ink-secondary)' : 'var(--sky-warning)',
              display: 'flex',
              marginTop: 2,
            }}
          >
            <SkyIcon
              name={
                isAuthorized
                  ? 'checkmark.circle.fill'
                  : isUnsupported
                    ? 'info.circle'
                    : 'bell.slash.fill'
              }
              size={20}
            />
          </span>
          <div>
            <h3 className={styles.noticeCardTitle} style={{ fontSize: 15 }}>
              {permTitle}
            </h3>
            <p className={styles.noticeCardMsg} style={{ fontSize: 12 }}>
              {permDescription}
            </p>
            <div className={styles.noticeRow} style={{ marginTop: 6 }}>
              <span className={styles.noticeIcon}>
                <SkyIcon name="info.circle" size={14} />
              </span>
              <span>{copy.tabOpenCaveat}</span>
            </div>
            {permissionStatus === 'notDetermined' && (
              <button
                type="button"
                className={styles.textActionBtn}
                onClick={onRequestPermission}
              >
                {t(locale, 'manage.openNotificationSettings')}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Live Activity card */}
      <div className={styles.skyCard} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <p className={styles.sectionLabel}>Live Activity</p>
        {liveActivityBusId !== null ? (
          <>
            <p className={styles.noticeCardMsg}>{t(locale, 'manage.liveActivityShowing')}</p>
            <button
              type="button"
              className={styles.textActionBtn}
              style={{ color: 'var(--sky-ink)' }}
              onClick={onEndLiveActivity}
            >
              {t(locale, 'manage.endLiveActivity')}
            </button>
          </>
        ) : (
          <p className={styles.noticeCardMsg}>{t(locale, 'manage.noLiveActivity')}</p>
        )}
      </div>

      {/* Scheduled list */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <p className={styles.sectionLabel}>{t(locale, 'options.standardSection')}</p>
          {notifications.length > 0 && (
            <button
              type="button"
              className={styles.textActionBtn}
              style={{ minHeight: 32, color: 'var(--sky-ink)', fontSize: 13 }}
              onClick={onCancelAll}
            >
              {t(locale, 'manage.clearAll')}
            </button>
          )}
        </div>

        {notifications.length === 0 ? (
          <p style={{ margin: '8px 0', fontSize: 14, color: 'var(--sky-ink-secondary)' }}>
            {t(locale, 'manage.empty')}
          </p>
        ) : (
          notifications.map((item) => (
            <div key={item.id} className={styles.skyCard} style={{ padding: 16, borderRadius: 16 }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
                <span style={{ color: 'var(--sky-accent-readable)', display: 'flex', marginTop: 2 }}>
                  <SkyIcon name="bell.fill" size={16} />
                </span>
                <div style={{ flex: '1 1 auto', display: 'flex', flexDirection: 'column', gap: 3 }}>
                  <span style={{ fontFamily: 'var(--bustime-font-rounded)', fontSize: 15, fontWeight: 600 }}>
                    {t(locale, 'notify.busDescription', item.departure, item.stopSummary)}
                  </span>
                  <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--sky-ink-secondary)' }}>
                    {t(
                      locale,
                      'manage.notificationRow',
                      t(
                        locale,
                        'notify.minutesBefore',
                        item.minutesBefore,
                        formatNotificationDate(new Date(item.notificationDateMs), locale),
                      ),
                    )}
                  </span>
                  <span style={{ fontSize: 12, color: 'var(--sky-ink-secondary)' }}>
                    {item.routeName}
                  </span>
                </div>
                <button
                  type="button"
                  aria-label={t(locale, 'manage.cancelOne')}
                  className={styles.pressBtn}
                  style={{
                    width: 44,
                    height: 44,
                    border: 0,
                    background: 'transparent',
                    color: 'var(--sky-warning)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                  onClick={() => onCancelNotification(item.id)}
                >
                  <SkyIcon name="trash" size={16} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </SheetFrame>
  );
}

/* ── Settings Sheet ── */
export interface SettingsSheetProps {
  locale: BusLocale;
  palette: SkyPalette;
  weather: SkyWeather;
  nowDate: Date;
  isStill: boolean;
  appearancePreference: AppearancePreference;
  cardOpacity: number;
  prefersLiveActivity: boolean;
  weatherLastUpdate: Date | null;
  weatherFailedRecently: boolean;
  onChangeAppearance: (pref: AppearancePreference) => void;
  onChangeCardOpacity: (opacity: number) => void;
  onToggleLiveActivity: (enabled: boolean) => void;
  onRefreshWeather: () => void;
  onClose: () => void;
}

export function SettingsSheet({
  locale,
  palette,
  weather,
  nowDate,
  isStill,
  appearancePreference,
  cardOpacity,
  prefersLiveActivity,
  weatherLastUpdate,
  weatherFailedRecently,
  onChangeAppearance,
  onChangeCardOpacity,
  onToggleLiveActivity,
  onRefreshWeather,
  onClose,
}: SettingsSheetProps) {
  const previewHours = [
    { hour: 7, key: 'settings.previewMorning' },
    { hour: 12, key: 'settings.previewNoon' },
    { hour: 17.5, key: 'settings.previewEvening' },
    { hour: 22, key: 'settings.previewNight' },
  ];

  const weatherStatusMessage = (() => {
    if (!weatherLastUpdate) {
      return weatherFailedRecently
        ? t(locale, 'settings.weatherUnavailable')
        : t(locale, 'settings.weatherNotice');
    }
    const timeStr = new Intl.DateTimeFormat(intlLocaleFor(locale), {
      timeZone: 'Asia/Tokyo',
      hour: 'numeric',
      minute: '2-digit',
    }).format(weatherLastUpdate);
    return weatherFailedRecently
      ? t(locale, 'settings.weatherCached', timeStr)
      : t(locale, 'settings.weatherUpdated', timeStr);
  })();

  return (
    <SheetFrame
      title={t(locale, 'settings.title')}
      doneLabel={t(locale, 'common.done')}
      palette={palette}
      weather={weather}
      nowDate={nowDate}
      isStill={isStill}
      onClose={onClose}
    >
      {/* Appearance Card */}
      <div className={styles.skyCard} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <p className={styles.sectionLabel}>{t(locale, 'settings.appearanceSection')}</p>
        <h3 style={{ margin: 0, fontFamily: 'var(--bustime-font-rounded)', fontSize: 18, fontWeight: 600 }}>
          {t(locale, 'settings.appearanceTitle')}
        </h3>
        <p className={styles.noticeCardMsg}>{t(locale, 'settings.appearanceDescription')}</p>

        <div className={styles.selectWrapper}>
          <select
            aria-label={t(locale, 'settings.appearanceMode')}
            className={styles.modeSelect}
            value={appearancePreference}
            onChange={(e) => onChangeAppearance(e.target.value as AppearancePreference)}
          >
            <option value="automatic">{t(locale, 'settings.appearanceAutomatic')}</option>
            <option value="system">{t(locale, 'settings.appearanceSystem')}</option>
            <option value="light">{t(locale, 'settings.appearanceLight')}</option>
            <option value="dark">{t(locale, 'settings.appearanceDark')}</option>
          </select>
          <span style={{ position: 'absolute', right: 4, pointerEvents: 'none', color: 'var(--sky-accent-readable)', display: 'flex' }}>
            <SkyIcon name="chevron.up.chevron.down" size={14} />
          </span>
        </div>

        <div className={styles.previewStrip} aria-label={t(locale, 'settings.previewAccessibility')}>
          {previewHours.map((item) => (
            <div key={item.hour} className={styles.previewItem}>
              <div className={styles.previewThumb}>
                <SkyCanvasView
                  palette={computeSkyPalette(item.hour, palette.day, null)}
                  weather={weather}
                  nowDate={nowDate}
                  isStill
                />
              </div>
              <span className={styles.previewLabel}>{t(locale, item.key)}</span>
            </div>
          ))}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <div className={styles.noticeRow}>
            <span className={styles.noticeIcon}>
              <SkyIcon name="cloud.rain" size={14} />
            </span>
            <span>{weatherStatusMessage}</span>
          </div>
          <button
            type="button"
            aria-label={t(locale, 'sync.refresh')}
            className={`${styles.iconBtn} ${styles.pressBtn}`}
            style={{ width: 34, height: 34, minWidth: 34, minHeight: 34 }}
            onClick={onRefreshWeather}
          >
            <SkyIcon name="arrow.clockwise" size={14} />
          </button>
        </div>

        <p style={{ margin: 0, fontSize: 12, color: 'var(--sky-ink-secondary)' }}>
          {t(locale, 'settings.weatherNotice')}
        </p>
      </div>

      {/* Card Opacity Card */}
      <div className={styles.skyCard} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <p className={styles.sectionLabel}>{t(locale, 'settings.cardOpacitySection')}</p>
        <p className={styles.noticeCardMsg}>{t(locale, 'settings.cardOpacityDescription')}</p>
        <div className={styles.sliderRow}>
          <span>{t(locale, 'settings.cardOpacityLight')}</span>
          <input
            type="range"
            min={CARD_OPACITY_MIN}
            max={CARD_OPACITY_MAX}
            step={0.01}
            value={cardOpacity}
            aria-label={t(locale, 'settings.cardOpacitySection')}
            className={styles.skySlider}
            onChange={(e) => onChangeCardOpacity(Number(e.target.value))}
          />
          <span>{t(locale, 'settings.cardOpacityDense')}</span>
        </div>
        <div className={styles.noticeRow}>
          <span className={styles.noticeIcon}>
            <SkyIcon name="info.circle" size={14} />
          </span>
          <span>{t(locale, 'settings.cardOpacityNotice')}</span>
        </div>
      </div>

      {/* Live Activity Toggle */}
      <div className={styles.skyCard} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <p className={styles.sectionLabel}>{t(locale, 'settings.notificationsSection')}</p>
        <div className={styles.switchRow}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span style={{ fontFamily: 'var(--bustime-font-rounded)', fontSize: 15, fontWeight: 600 }}>
              {t(locale, 'settings.liveActivityToggle')}
            </span>
            <span style={{ fontSize: 12, color: 'var(--sky-ink-secondary)' }}>
              {t(locale, 'settings.liveActivityDescription')}
            </span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={prefersLiveActivity}
            aria-label={t(locale, 'settings.liveActivityToggle')}
            className={styles.iosSwitch}
            onClick={() => onToggleLiveActivity(!prefersLiveActivity)}
          >
            <span className={styles.iosSwitchThumb} />
          </button>
        </div>
        <div className={styles.noticeRow}>
          <span className={styles.noticeIcon}>
            <SkyIcon name="info.circle" size={14} />
          </span>
          <span>{t(locale, 'settings.liveActivityAvailable')}</span>
        </div>
      </div>

      {/* Legal Links */}
      <div className={styles.skyCard} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <p className={styles.sectionLabel}>{t(locale, 'settings.legalSection')}</p>
        <Link href="/apps/bustimeapp/privacy/" className={styles.legalLink}>
          <SkyIcon name="arrow.up.right.square" size={16} />
          <span>{t(locale, 'settings.privacyPolicy')}</span>
        </Link>
        <Link href="/apps/bustimeapp/terms/" className={styles.legalLink}>
          <SkyIcon name="arrow.up.right.square" size={16} />
          <span>{t(locale, 'settings.termsOfUse')}</span>
        </Link>
        <p style={{ margin: 0, fontSize: 12, color: 'var(--sky-ink-secondary)' }}>
          {t(locale, 'settings.legalWebsiteNotice')}
        </p>
      </div>
    </SheetFrame>
  );
}

/* ── Tutorial Sheet ── */
export interface TutorialSheetProps {
  locale: BusLocale;
  palette: SkyPalette;
  weather: SkyWeather;
  nowDate: Date;
  isStill: boolean;
  onComplete: () => void;
  onClose: () => void;
}

export function TutorialSheet({
  locale,
  palette,
  weather,
  nowDate,
  isStill,
  onComplete,
  onClose,
}: TutorialSheetProps) {
  const [page, setPage] = useState(0);
  const pages: Array<{ title: string; description: string; icon: SkyIconName }> = [
    {
      title: t(locale, 'tutorial.page1Title'),
      description: t(locale, 'tutorial.page1Description'),
      icon: 'bus.fill',
    },
    {
      title: t(locale, 'tutorial.page2Title'),
      description: t(locale, 'tutorial.page2Description'),
      icon: 'clock.arrow.circlepath',
    },
    {
      title: t(locale, 'tutorial.page3Title'),
      description: t(locale, 'tutorial.page3Description'),
      icon: 'bell.badge.fill',
    },
  ];
  const current = pages[page];
  const isLast = page === pages.length - 1;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight') {
        setPage((cur) => Math.min(pages.length - 1, cur + 1));
      } else if (e.key === 'ArrowLeft') {
        setPage((cur) => Math.max(0, cur - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, pages.length]);

  return (
    <div
      className={styles.sheetBackdrop}
      role="dialog"
      aria-modal="true"
      aria-label={t(locale, 'tutorial.section')}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={styles.sheetPanel}>
        <div className={styles.sheetBg}>
          <SkyCanvasView palette={palette} weather={weather} nowDate={nowDate} isStill={isStill} />
        </div>
        <div className={styles.sheetGrabber} aria-hidden="true" />
        <div className={styles.tutorialHeader}>
          <p className={styles.sectionLabel}>{t(locale, 'tutorial.section')}</p>
          <button
            type="button"
            className={`${styles.iconBtn} ${styles.pressBtn}`}
            aria-label={t(locale, 'tutorial.closeAccessibility')}
            onClick={onClose}
          >
            <SkyIcon name="xmark" size={16} />
          </button>
        </div>

        <div className={styles.tutorialBody}>
          <span style={{ color: 'var(--sky-accent-readable)', display: 'flex' }}>
            <SkyIcon name={current.icon} size={64} />
          </span>
          <h2 className={styles.tutorialTitle}>{current.title}</h2>
          <p className={styles.tutorialDesc}>{current.description}</p>
        </div>

        <div className={styles.tutorialDots} role="tablist" aria-label="ページ">
          {pages.map((p, idx) => (
            <button
              key={p.icon}
              type="button"
              role="tab"
              aria-selected={page === idx}
              aria-label={`ページ ${idx + 1}`}
              className={`${styles.tutorialDot} ${page === idx ? styles.tutorialDotActive : ''}`}
              onClick={() => setPage(idx)}
            />
          ))}
        </div>

        <div className={styles.tutorialFooter}>
          <button
            type="button"
            className={`${styles.tutorialAdvanceBtn} ${styles.pressBtn}`}
            onClick={() => {
              if (isLast) onComplete();
              else setPage((cur) => cur + 1);
            }}
          >
            <span>{t(locale, isLast ? 'tutorial.start' : 'tutorial.next')}</span>
            <SkyIcon name={isLast ? 'checkmark' : 'arrow.right'} size={17} />
          </button>
        </div>
      </div>
    </div>
  );
}

/* ── iOS Alert Dialog ── */
export interface AlertDialogProps {
  title: string;
  message: string;
  okLabel: string;
  onDismiss: () => void;
}

export function AlertDialog({ title, message, okLabel, onDismiss }: AlertDialogProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onDismiss();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onDismiss]);

  return (
    <div className={styles.alertBackdrop} role="alertdialog" aria-modal="true" aria-label={title}>
      <div className={styles.alertBox}>
        <div className={styles.alertBody}>
          <h3 className={styles.alertTitle}>{title}</h3>
          <p className={styles.alertMessage}>{message}</p>
        </div>
        <div className={styles.alertActions}>
          <button type="button" className={styles.alertActionBtn} onClick={onDismiss}>
            {okLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
