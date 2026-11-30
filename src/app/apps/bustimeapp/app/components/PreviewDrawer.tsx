'use client';

import { useEffect, useRef, type RefObject } from 'react';
import {
  formatRemainingTime,
  getJapanParts,
  makeJapanDate,
} from '../../../../../lib/bustime/calendar';
import { t, type BusLocale } from '../../../../../lib/bustime/l10n';
import {
  ALL_BUS_STOPS,
  BUS_ROUTES,
  BUS_STOPS,
  recommendedRoute,
  upcomingDepartures,
  type BusRouteId,
  type BusStopId,
  type GeoPoint,
} from '../../../../../lib/bustime/schedule';
import { ALL_SEASONS, REPRESENTATIVE_MONTH_DAY, type Season } from '../../../../../lib/bustime/skyPalette';
import type { WeatherPresetId } from '../../../../../lib/bustime/weather';
import styles from '../bustimeapp.module.css';
import { SkyIcon } from './SkyIcon';

export type SimGpsOption = 'real' | BusStopId | 'far';

export interface PreviewDrawerProps {
  open: boolean;
  triggerRef?: RefObject<HTMLButtonElement | null>;
  locale: BusLocale;
  nowDate: Date;
  isLiveClock: boolean;
  forcedSeason: Season | null;
  weatherPreset: WeatherPresetId;
  windSpeedOverride: number | null;
  simGps: SimGpsOption;
  preferredPartner: BusStopId;
  largeText: boolean;
  showButtonShapes: boolean;
  differentiateWithoutColor: boolean;
  reduceTransparency: boolean;
  reduceMotionSim: boolean;
  onChangeLocale: (locale: BusLocale) => void;
  onSetFixedTime: (date: Date, season?: Season | null) => void;
  onResetLiveTime: () => void;
  onChangeForcedSeason: (season: Season | null) => void;
  onChangeWeatherPreset: (preset: WeatherPresetId) => void;
  onChangeWindSpeed: (speed: number | null) => void;
  onChangeSimGps: (gps: SimGpsOption) => void;
  onToggleLargeText: () => void;
  onToggleButtonShapes: () => void;
  onToggleDiffColor: () => void;
  onToggleReduceTransparency: () => void;
  onToggleReduceMotion: () => void;
  onSelectWidgetRoute: (route: BusRouteId) => void;
  onTestNotificationBanner: () => void;
  onOpenTutorial: () => void;
  onClose: () => void;
}

const TIME_PRESETS: Array<{
  labels: Record<BusLocale, string>;
  hour: number;
  minute: number;
  weekdayDay?: number;
}> = [
  { labels: { ja: '夜明け 4:50', en: 'Dawn 4:50', 'zh-Hans': '黎明 4:50' }, hour: 4, minute: 50 },
  { labels: { ja: '朝 7:52', en: 'Morning 7:52', 'zh-Hans': '早间 7:52' }, hour: 7, minute: 52 },
  { labels: { ja: '昼 12:22', en: 'Noon 12:22', 'zh-Hans': '正午 12:22' }, hour: 12, minute: 22 },
  { labels: { ja: '夕 18:48', en: 'Evening 18:48', 'zh-Hans': '傍晚 18:48' }, hour: 18, minute: 48 },
  { labels: { ja: '夜 21:33', en: 'Night 21:33', 'zh-Hans': '夜晚 21:33' }, hour: 21, minute: 33 },
  { labels: { ja: '深夜 23:58', en: 'Late 23:58', 'zh-Hans': '深夜 23:58' }, hour: 23, minute: 58 },
  { labels: { ja: '終電後 1:30', en: 'After Last 1:30', 'zh-Hans': '末班后 1:30' }, hour: 1, minute: 30 },
  {
    labels: { ja: '土日運休', en: 'Weekend Off', 'zh-Hans': '周末停运' },
    hour: 12,
    minute: 22,
    weekdayDay: 18,
  },
];

const WEATHER_PRESETS: Array<{ id: WeatherPresetId; labels: Record<BusLocale, string> }> = [
  { id: 'live', labels: { ja: '実天気', en: 'Live', 'zh-Hans': '实时天气' } },
  { id: 'clear', labels: { ja: '快晴', en: 'Clear', 'zh-Hans': '晴朗' } },
  { id: 'cloudy', labels: { ja: '曇り', en: 'Cloudy', 'zh-Hans': '多云' } },
  { id: 'fog', labels: { ja: '霧', en: 'Fog', 'zh-Hans': '雾' } },
  { id: 'rain-light', labels: { ja: '小雨', en: 'Light Rain', 'zh-Hans': '小雨' } },
  { id: 'rain-moderate', labels: { ja: '雨', en: 'Rain', 'zh-Hans': '雨' } },
  { id: 'rain-heavy', labels: { ja: '大雨', en: 'Heavy Rain', 'zh-Hans': '大雨' } },
  { id: 'thunder', labels: { ja: '雷雨', en: 'Thunder', 'zh-Hans': '雷雨' } },
  { id: 'snow-light', labels: { ja: '小雪', en: 'Light Snow', 'zh-Hans': '小雪' } },
  { id: 'snow-heavy', labels: { ja: '大雪', en: 'Heavy Snow', 'zh-Hans': '大雪' } },
];

const SEASON_LABELS: Record<Season, Record<BusLocale, string>> = {
  spring: { ja: '春', en: 'Spring', 'zh-Hans': '春' },
  summer: { ja: '夏', en: 'Summer', 'zh-Hans': '夏' },
  autumn: { ja: '秋', en: 'Autumn', 'zh-Hans': '秋' },
  winter: { ja: '冬', en: 'Winter', 'zh-Hans': '冬' },
};

const DRAWER_COPY: Record<
  BusLocale,
  {
    ariaLabel: string;
    title: string;
    timeGroup: (hhmm: string, isLive: boolean) => string;
    timeSliderAria: string;
    liveNow: string;
    fireworksPreset: string;
    seasonGroup: string;
    calendarSeason: string;
    weatherGroup: string;
    windSpeed: (speed: number) => string;
    windSliderAria: string;
    langGroup: string;
    gpsGroup: string;
    gpsBrowser: string;
    gpsFar: string;
    a11yGroup: string;
    a11yLargeText: string;
    a11yButtonShapes: string;
    a11yDiffColor: string;
    a11yReduceTrans: string;
    a11yReduceMotion: string;
    widgetsGroup: string;
    tutorialBtn: string;
    testBannerBtn: string;
  }
> = {
  ja: {
    ariaLabel: '環境シミュレータ・ウィジェット',
    title: '環境シミュレータ & ウィジェット',
    timeGroup: (hhmm, isLive) => `時刻（${hhmm} JST · ${isLive ? 'リアルタイム' : '固定'}）`,
    timeSliderAria: 'シミュレーション時刻',
    liveNow: '現在時刻',
    fireworksPreset: '夏の花火 20:30',
    seasonGroup: '季節（空の色・雲・モチーフ）',
    calendarSeason: '暦どおり',
    weatherGroup: '天気 & 風速',
    windSpeed: (s) => `風速: ${s} m/s`,
    windSliderAria: '風速',
    langGroup: '言語（L10n）',
    gpsGroup: '現在地シミュレーション',
    gpsBrowser: 'ブラウザGPS',
    gpsFar: '範囲外(東京駅)',
    a11yGroup: 'アクセシビリティ再現',
    a11yLargeText: '大きな文字 (Dynamic Type)',
    a11yButtonShapes: 'ボタンの形',
    a11yDiffColor: '色を使わず区別',
    a11yReduceTrans: '透明度を下げる',
    a11yReduceMotion: '視差効果を減らす',
    widgetsGroup: 'ウィジェット（タップで経路を開く）',
    tutorialBtn: 'チュートリアルを見る',
    testBannerBtn: '通知バナーをテスト',
  },
  en: {
    ariaLabel: 'Environment Simulator & Widgets',
    title: 'Simulator & Widgets',
    timeGroup: (hhmm, isLive) => `Time (${hhmm} JST · ${isLive ? 'Live' : 'Fixed'})`,
    timeSliderAria: 'Simulation time',
    liveNow: 'Live Clock',
    fireworksPreset: 'Fireworks 20:30',
    seasonGroup: 'Season (Sky · Clouds · Motifs)',
    calendarSeason: 'Calendar',
    weatherGroup: 'Weather & Wind',
    windSpeed: (s) => `Wind: ${s} m/s`,
    windSliderAria: 'Wind speed',
    langGroup: 'Language (L10n)',
    gpsGroup: 'Location Simulation',
    gpsBrowser: 'Browser GPS',
    gpsFar: 'Out of Area (Tokyo)',
    a11yGroup: 'Accessibility Modes',
    a11yLargeText: 'Larger Text (Dynamic Type)',
    a11yButtonShapes: 'Button Shapes',
    a11yDiffColor: 'Differentiate Without Color',
    a11yReduceTrans: 'Reduce Transparency',
    a11yReduceMotion: 'Reduce Motion',
    widgetsGroup: 'Widgets (Tap to open route)',
    tutorialBtn: 'Open Tutorial',
    testBannerBtn: 'Test Alert Banner',
  },
  'zh-Hans': {
    ariaLabel: '环境模拟器与小组件',
    title: '环境模拟器 & 小组件',
    timeGroup: (hhmm, isLive) => `时间（${hhmm} JST · ${isLive ? '实时' : '固定'}）`,
    timeSliderAria: '模拟时间',
    liveNow: '实时时钟',
    fireworksPreset: '夏日烟花 20:30',
    seasonGroup: '季节（天色 · 云 · 季节装饰）',
    calendarSeason: '按日历',
    weatherGroup: '天气 & 风速',
    windSpeed: (s) => `风速: ${s} m/s`,
    windSliderAria: '风速',
    langGroup: '语言（L10n）',
    gpsGroup: '定位模拟',
    gpsBrowser: '浏览器定位',
    gpsFar: '范围外(东京站)',
    a11yGroup: '辅助功能模拟',
    a11yLargeText: '大字体 (Dynamic Type)',
    a11yButtonShapes: '按钮形状',
    a11yDiffColor: '不靠颜色区分',
    a11yReduceTrans: '降低透明度',
    a11yReduceMotion: '减弱动态效果',
    widgetsGroup: '小组件预览（点击切换路线）',
    tutorialBtn: '查看使用说明',
    testBannerBtn: '测试通知横幅',
  },
};

export function PreviewDrawer(props: PreviewDrawerProps) {
  const drawerRef = useRef<HTMLElement | null>(null);
  const { open, triggerRef, onClose } = props;

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (drawerRef.current?.contains(target)) return;
      if (triggerRef?.current?.contains(target)) return;
      onClose();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, triggerRef, onClose]);

  if (!open) return null;

  const copy = DRAWER_COPY[props.locale] ?? DRAWER_COPY.ja;
  const jp = getJapanParts(props.nowDate);
  const minuteOfDay = jp.hour * 60 + jp.minute;
  const hhmm = `${String(jp.hour).padStart(2, '0')}:${String(jp.minute).padStart(2, '0')}`;

  const gpsPoint: GeoPoint | null =
    props.simGps === 'far'
      ? { latitude: 35.6812, longitude: 139.7671 }
      : props.simGps === 'real'
        ? null
        : BUS_STOPS[props.simGps];

  const widgetRoute = recommendedRoute(props.nowDate, gpsPoint, props.preferredPartner, jp.hour);
  const widgetUpcoming = upcomingDepartures(widgetRoute, props.nowDate, 2);
  const nextW = widgetUpcoming[0];
  const followingW = widgetUpcoming[1];

  return (
    <aside
      ref={drawerRef}
      className={styles.simDrawer}
      aria-label={copy.ariaLabel}
      data-testid="preview-drawer"
    >
      <div className={styles.simHeader}>
        <strong style={{ fontSize: 13 }}>{copy.title}</strong>
        <button type="button" className={styles.simChip} onClick={props.onClose}>
          {t(props.locale, 'common.close')}
        </button>
      </div>

      {/* Time & Date */}
      <div>
        <p className={styles.simGroupTitle}>{copy.timeGroup(hhmm, props.isLiveClock)}</p>
        <input
          type="range"
          min={0}
          max={1439}
          value={minuteOfDay}
          aria-label={copy.timeSliderAria}
          className={styles.skySlider}
          style={{ width: '100%', marginBottom: 8 }}
          onChange={(e) => {
            const m = Number(e.target.value);
            props.onSetFixedTime(
              makeJapanDate(jp.year, jp.month, jp.day, Math.floor(m / 60), m % 60, 0),
              props.forcedSeason,
            );
          }}
        />
        <div className={styles.simChipGrid}>
          <button
            type="button"
            className={`${styles.simChip} ${props.isLiveClock ? styles.simChipActive : ''}`}
            onClick={props.onResetLiveTime}
          >
            {copy.liveNow}
          </button>
          {TIME_PRESETS.map((p) => (
            <button
              key={p.labels.ja}
              type="button"
              className={styles.simChip}
              onClick={() =>
                props.onSetFixedTime(
                  makeJapanDate(2026, 7, p.weekdayDay ?? 16, p.hour, p.minute, 0),
                  props.forcedSeason,
                )
              }
            >
              {p.labels[props.locale]}
            </button>
          ))}
          <button
            type="button"
            className={styles.simChip}
            onClick={() => props.onSetFixedTime(makeJapanDate(2026, 7, 15, 20, 30, 0), 'summer')}
          >
            {copy.fireworksPreset}
          </button>
        </div>
      </div>

      {/* Season */}
      <div>
        <p className={styles.simGroupTitle}>{copy.seasonGroup}</p>
        <div className={styles.simChipGrid}>
          <button
            type="button"
            className={`${styles.simChip} ${props.forcedSeason === null ? styles.simChipActive : ''}`}
            onClick={() => props.onChangeForcedSeason(null)}
          >
            {copy.calendarSeason}
          </button>
          {ALL_SEASONS.map((s) => (
            <button
              key={s}
              type="button"
              className={`${styles.simChip} ${props.forcedSeason === s ? styles.simChipActive : ''}`}
              onClick={() => {
                const md = REPRESENTATIVE_MONTH_DAY[s];
                props.onChangeForcedSeason(s);
                props.onSetFixedTime(
                  makeJapanDate(jp.year, md.month, md.day, jp.hour, jp.minute, 0),
                  s,
                );
              }}
            >
              {SEASON_LABELS[s][props.locale]}
            </button>
          ))}
        </div>
      </div>

      {/* Weather */}
      <div>
        <p className={styles.simGroupTitle}>{copy.weatherGroup}</p>
        <div className={styles.simChipGrid}>
          {WEATHER_PRESETS.map((w) => (
            <button
              key={w.id}
              type="button"
              className={`${styles.simChip} ${props.weatherPreset === w.id ? styles.simChipActive : ''}`}
              onClick={() => props.onChangeWeatherPreset(w.id)}
            >
              {w.labels[props.locale]}
            </button>
          ))}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6 }}>
          <span>{copy.windSpeed(props.windSpeedOverride ?? 0)}</span>
          <input
            type="range"
            min={0}
            max={15}
            step={1}
            value={props.windSpeedOverride ?? 0}
            aria-label={copy.windSliderAria}
            className={styles.skySlider}
            onChange={(e) => props.onChangeWindSpeed(Number(e.target.value))}
          />
        </div>
      </div>

      {/* Language & Simulated GPS */}
      <div>
        <p className={styles.simGroupTitle}>{copy.langGroup}</p>
        <div className={styles.simChipGrid}>
          {(
            [
              { id: 'ja', label: '日本語' },
              { id: 'en', label: 'English' },
              { id: 'zh-Hans', label: '中文' },
            ] as const
          ).map((lang) => (
            <button
              key={lang.id}
              type="button"
              className={`${styles.simChip} ${props.locale === lang.id ? styles.simChipActive : ''}`}
              onClick={() => props.onChangeLocale(lang.id)}
            >
              {lang.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <p className={styles.simGroupTitle}>{copy.gpsGroup}</p>
        <div className={styles.simChipGrid}>
          <button
            type="button"
            className={`${styles.simChip} ${props.simGps === 'real' ? styles.simChipActive : ''}`}
            onClick={() => props.onChangeSimGps('real')}
          >
            {copy.gpsBrowser}
          </button>
          {ALL_BUS_STOPS.map((id) => (
            <button
              key={id}
              type="button"
              className={`${styles.simChip} ${props.simGps === id ? styles.simChipActive : ''}`}
              onClick={() => props.onChangeSimGps(id)}
            >
              {BUS_STOPS[id].name}
            </button>
          ))}
          <button
            type="button"
            className={`${styles.simChip} ${props.simGps === 'far' ? styles.simChipActive : ''}`}
            onClick={() => props.onChangeSimGps('far')}
          >
            {copy.gpsFar}
          </button>
        </div>
      </div>

      {/* Accessibility */}
      <div>
        <p className={styles.simGroupTitle}>{copy.a11yGroup}</p>
        {[
          { label: copy.a11yLargeText, checked: props.largeText, toggle: props.onToggleLargeText },
          { label: copy.a11yButtonShapes, checked: props.showButtonShapes, toggle: props.onToggleButtonShapes },
          { label: copy.a11yDiffColor, checked: props.differentiateWithoutColor, toggle: props.onToggleDiffColor },
          { label: copy.a11yReduceTrans, checked: props.reduceTransparency, toggle: props.onToggleReduceTransparency },
          { label: copy.a11yReduceMotion, checked: props.reduceMotionSim, toggle: props.onToggleReduceMotion },
        ].map((item) => (
          <div key={item.label} className={styles.simToggleRow}>
            <span>{item.label}</span>
            <button
              type="button"
              role="switch"
              aria-checked={item.checked}
              aria-label={item.label}
              className={`${styles.iosSwitch} ${styles.simSwitch}`}
              onClick={item.toggle}
            >
              <span className={`${styles.iosSwitchThumb} ${styles.simSwitchThumb}`} />
            </button>
          </div>
        ))}
      </div>

      {/* WidgetKit Previews */}
      <div>
        <p className={styles.simGroupTitle}>{copy.widgetsGroup}</p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {/* Medium Widget */}
          <button
            type="button"
            className={`${styles.widgetCard} ${styles.pressBtn}`}
            onClick={() => props.onSelectWidgetRoute(widgetRoute)}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, color: 'var(--sky-ink-secondary)' }}>
              <SkyIcon name={gpsPoint ? 'location.fill' : 'bus.fill'} size={11} />
              <span>{BUS_ROUTES[widgetRoute].rawValue}</span>
            </div>
            {nextW ? (
              <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
                  <span style={{ fontSize: 11, color: 'var(--sky-ink-secondary)' }}>{t(props.locale, 'widget.nextLabel')}</span>
                  <strong style={{ fontSize: 20, fontVariantNumeric: 'tabular-nums' }}>{nextW.bus.departure}</strong>
                  <SkyIcon name="arrow.right" size={11} />
                  <span style={{ fontSize: 14, color: 'var(--sky-ink-secondary)' }}>{nextW.bus.arrival}</span>
                </div>
                <strong style={{ fontSize: 12, color: 'var(--sky-accent)' }}>
                  {formatRemainingTime(nextW.departureDate, props.nowDate, props.locale)}
                </strong>
              </div>
            ) : (
              <span style={{ fontSize: 12, color: 'var(--sky-ink-secondary)' }}>{t(props.locale, 'widget.noService')}</span>
            )}
            {followingW && (
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
                <span style={{ fontSize: 11, color: 'var(--sky-ink-secondary)' }}>{t(props.locale, 'widget.followingLabel')}</span>
                <span style={{ fontSize: 15, fontWeight: 500, fontVariantNumeric: 'tabular-nums' }}>{followingW.bus.departure}</span>
                <SkyIcon name="arrow.right" size={10} />
                <span style={{ fontSize: 11, color: 'var(--sky-ink-secondary)' }}>{followingW.bus.arrival}</span>
              </div>
            )}
          </button>

          <div style={{ display: 'flex', gap: 8, alignItems: 'stretch' }}>
            {/* Small Widget */}
            <button
              type="button"
              className={`${styles.widgetCard} ${styles.widgetSmallBox} ${styles.pressBtn}`}
              onClick={() => props.onSelectWidgetRoute(widgetRoute)}
            >
              <div style={{ fontSize: 10, color: 'var(--sky-ink-secondary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {BUS_ROUTES[widgetRoute].rawValue}
              </div>
              {nextW ? (
                <div>
                  <div style={{ fontSize: 28, fontWeight: 700, fontVariantNumeric: 'tabular-nums', lineHeight: 1.1 }}>
                    {nextW.bus.departure}
                  </div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--sky-accent)' }}>
                    {formatRemainingTime(nextW.departureDate, props.nowDate, props.locale)}
                  </div>
                </div>
              ) : (
                <div style={{ fontSize: 11 }}>{t(props.locale, 'widget.noService')}</div>
              )}
              {followingW && (
                <div style={{ borderTop: '1px solid var(--sky-ink-faint)', paddingTop: 4, fontSize: 11, color: 'var(--sky-ink-secondary)' }}>
                  {t(props.locale, 'widget.followingLabel')} {followingW.bus.departure}
                </div>
              )}
            </button>

            {/* Lock Screen Rectangular Widget */}
            <button
              type="button"
              className={`${styles.widgetCard} ${styles.widgetLockBox} ${styles.pressBtn}`}
              style={{ flex: '1 1 0', justifyContent: 'center' }}
              onClick={() => props.onSelectWidgetRoute(widgetRoute)}
            >
              <div style={{ fontSize: 10, opacity: 0.78 }}>{BUS_ROUTES[widgetRoute].rawValue}</div>
              {nextW && (
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 4 }}>
                  <strong style={{ fontSize: 15 }}>{nextW.bus.departure}</strong>
                  <span style={{ fontSize: 11 }}>{formatRemainingTime(nextW.departureDate, props.nowDate, props.locale)}</span>
                </div>
              )}
              {followingW && (
                <div style={{ fontSize: 11, opacity: 0.85 }}>
                  {t(props.locale, 'widget.followingLabel')} {followingW.bus.departure}
                </div>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Quick Actions */}
      <div className={styles.simChipGrid}>
        <button type="button" className={styles.simChip} onClick={props.onOpenTutorial}>
          {copy.tutorialBtn}
        </button>
        <button type="button" className={styles.simChip} onClick={props.onTestNotificationBanner}>
          {copy.testBannerBtn}
        </button>
      </div>
    </aside>
  );
}
