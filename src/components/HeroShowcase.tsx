"use client";

import Image from 'next/image';
import Link from 'next/link';
import { ArrowUpRight, CloudDrizzle, CloudRain, Clock3, Sun } from 'lucide-react';
import { useEffect, useState, type KeyboardEvent } from 'react';
import { ArchitectureDiagram } from './ArchitectureDiagram';
import { CardAtmosphere } from './CardAtmosphere';
import { SUBGHOST_ARCH_DIAGRAM } from '../data/architectureDiagrams';
import { getJapanHour, getTimeBandAt, TIME_BANDS, TIME_BAND_LABELS, type TimeBand } from '../lib/world/timeOfDay';
import {
  getWorldTime,
  getWorldWeather,
  setWorldTimeTrial,
  setWorldWeather,
  subscribeWorldTime,
  subscribeWorldWeather,
  WORLD_WEATHERS,
  WORLD_WEATHER_LABELS,
  type WorldWeather,
} from '../lib/world/worldClock';
import styles from './HeroShowcase.module.css';

interface ShowcaseProduct {
  id: 'bustimeapp' | 'ekihub' | 'subghost' | 'tsumugi';
  name: string;
  platform: string;
  stack: string;
  taglineBefore: string;
  highlightPhrase: string;
  taglineAfter: string;
  watermark: string;
  iconSrc: string;
  screenshotSrc?: string;
  screenshotAlt?: string;
  kind: 'phone' | 'browser' | 'diagram';
  detailHref: string;
  secondaryHref?: string;
  secondaryLabel?: string;
  secondaryExternal?: boolean;
}

const SHOWCASE_PRODUCTS: readonly ShowcaseProduct[] = [
  {
    id: 'bustimeapp',
    name: 'BusTimeApp',
    platform: 'iOS App',
    stack: 'SwiftUI · WidgetKit · Live Activity',
    taglineBefore: '',
    highlightPhrase: '「次に乗れる便」',
    taglineAfter: 'を，現在地と時間帯・運行日境界から最短操作で返す時刻表アプリ．',
    watermark: '01',
    iconSrc: '/projects/bustimeapp.webp',
    screenshotSrc: '/projects/bustimeapp-screens/next-bus.webp',
    screenshotAlt: 'BusTimeApp で次に乗れるバスを案内している画面',
    kind: 'phone',
    detailHref: '/apps/bustimeapp',
    secondaryHref: '/apps/bustimeapp/app',
    secondaryLabel: 'Web 体験版',
  },
  {
    id: 'ekihub',
    name: 'EkiHub',
    platform: 'Web Service',
    stack: 'Next.js · Leaflet · ODPT API',
    taglineBefore: '地図の真ん中ではなく，',
    highlightPhrase: '全員の移動時間の公平さ',
    taglineAfter: 'で集合駅を決める Web サービス．',
    watermark: '02',
    iconSrc: '/projects/works/ekihub.svg',
    screenshotSrc: '/projects/ekihub-screens/result.webp',
    screenshotAlt: 'EkiHub の集合駅提案結果画面',
    kind: 'browser',
    detailHref: '/apps/ekihub',
    secondaryHref: 'https://ekihub.jp',
    secondaryLabel: 'ekihub.jp',
    secondaryExternal: true,
  },
  {
    id: 'subghost',
    name: 'Subghost',
    platform: 'macOS App',
    stack: 'SwiftUI · Unix Socket · Notch UI',
    taglineBefore: 'AI CLI の稼働状態を Mac のノッチで見張る，',
    highlightPhrase: 'コマンド逆送信なし',
    taglineAfter: 'の監視専用ツール．',
    watermark: '03',
    iconSrc: '/projects/subghost.webp',
    kind: 'diagram',
    detailHref: '/apps/subghost',
  },
  {
    id: 'tsumugi',
    name: 'Tsumugi',
    platform: 'iOS App',
    stack: 'SwiftUI · On-device Rules · Share Extension',
    taglineBefore: '保存した記事を端末内で要約し，',
    highlightPhrase: '信頼度（経）と鮮度（緯）',
    taglineAfter: 'の 2 軸で可視化するアプリ．',
    watermark: '04',
    iconSrc: '/projects/tsumugi.webp',
    screenshotSrc: '/projects/tsumugi-screens/library.webp',
    screenshotAlt: 'Tsumugi の保存記事ライブラリ画面',
    kind: 'phone',
    detailHref: '/apps/tsumugi',
  },
];

// 1 分ごとに時計表記を更新するための基準（ミリ秒）
const MS_PER_MINUTE = 60_000;
const CLOCK_TICK_MARGIN_MS = 50;

const TIME_CHOICES: readonly { id: TimeBand | null; label: string }[] = [
  { id: null, label: '今' },
  ...TIME_BANDS.map((band) => ({ id: band, label: TIME_BAND_LABELS[band] })),
];

function WeatherIcon({ weather }: { weather: WorldWeather }) {
  if (weather === 'clear') return <Sun size={12} strokeWidth={1.7} aria-hidden="true" />;
  if (weather === 'rain') return <CloudRain size={12} strokeWidth={1.7} aria-hidden="true" />;
  return <CloudDrizzle size={12} strokeWidth={1.7} aria-hidden="true" />;
}

export function HeroShowcase() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [selectedBand, setSelectedBand] = useState<TimeBand | null>(null);
  const [clockText, setClockText] = useState('--:--');
  const [effectiveBandLabel, setEffectiveBandLabel] = useState('');
  const [weather, setWeather] = useState<WorldWeather>('drizzle');

  useEffect(() => {
    let timer = 0;
    const syncTime = () => {
      const world = getWorldTime();
      setSelectedBand(world.trialBand);
      setClockText(world.clockText);
      setEffectiveBandLabel(TIME_BAND_LABELS[world.trialBand ?? getTimeBandAt(getJapanHour(new Date()))]);
    };
    const scheduleMinuteTick = () => {
      const now = Date.now();
      const untilNextMinute = MS_PER_MINUTE - (now % MS_PER_MINUTE);
      timer = window.setTimeout(() => {
        syncTime();
        scheduleMinuteTick();
      }, untilNextMinute + CLOCK_TICK_MARGIN_MS);
    };
    const syncWeather = () => setWeather(getWorldWeather());

    syncTime();
    syncWeather();
    scheduleMinuteTick();
    const unsubscribeTime = subscribeWorldTime(syncTime);
    const unsubscribeWeather = subscribeWorldWeather(syncWeather);
    return () => {
      window.clearTimeout(timer);
      unsubscribeTime();
      unsubscribeWeather();
    };
  }, []);

  const current = SHOWCASE_PRODUCTS[activeIndex];

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next: number;
    if (event.key === 'ArrowRight') next = (index + 1) % SHOWCASE_PRODUCTS.length;
    else if (event.key === 'ArrowLeft') next = (index + SHOWCASE_PRODUCTS.length - 1) % SHOWCASE_PRODUCTS.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = SHOWCASE_PRODUCTS.length - 1;
    else return;
    event.preventDefault();
    setActiveIndex(next);
    document.getElementById(`hero-showcase-tab-${SHOWCASE_PRODUCTS[next].id}`)?.focus({ preventScroll: true });
  };

  return (
    <aside className={styles.wrap} aria-label="東京の空気感と代表作品のプレビュー">
      {/* 1. 東京の時刻・雨量コントローラー（フッター時計と水溜まり背景・ガラス水滴と完全連動） */}
      <div className={`${styles.atmosphereCard} glass-dense glass-drops`} data-testid="world-atmosphere-controls">
        <CardAtmosphere watermark="TKY" size="compact" />
        <div className={styles.atmosphereTop}>
          <span className={styles.tokyoBadge}>
            <Clock3 size={12} strokeWidth={1.7} aria-hidden="true" />
            <span>TOKYO</span>
            <time className={styles.clockValue} dateTime={clockText !== '--:--' ? clockText : undefined}>
              {clockText}
            </time>
            {effectiveBandLabel && <span className={styles.bandText}>· {effectiveBandLabel}</span>}
          </span>
          <span className={styles.weatherSummary}>
            <WeatherIcon weather={weather} />
            <span>{WORLD_WEATHER_LABELS[weather]}</span>
          </span>
        </div>

        <div className={styles.controlRows}>
          <div className={styles.pillGroup} role="group" aria-label="東京の時間帯を切り替える">
            {TIME_CHOICES.map((choice) => {
              const pressed = selectedBand === choice.id;
              return (
                <button
                  key={choice.id ?? 'now'}
                  type="button"
                  className={`${styles.controlPill} press-effect`}
                  aria-pressed={pressed}
                  onClick={() => setWorldTimeTrial(choice.id)}
                >
                  {choice.label}
                </button>
              );
            })}
          </div>

          <div className={styles.pillGroup} role="group" aria-label="雨の強さを切り替える">
            {WORLD_WEATHERS.map((mode) => {
              const pressed = weather === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  className={`${styles.controlPill} press-effect`}
                  aria-pressed={pressed}
                  onClick={() => setWorldWeather(mode)}
                >
                  <WeatherIcon weather={mode} />
                  <span>{WORLD_WEATHER_LABELS[mode]}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 2. 代表作のショーケース（スモークガラス＋巨大ぼかしウォーターマーク） */}
      <div
        className={`${styles.showcaseCard} glass-dense glass-drops`}
        data-testid="hero-live-showcase"
      >
          <CardAtmosphere
            watermark={current.watermark}
          />
          <div className={styles.tabBar} role="tablist" aria-label="代表作品を切り替え">
          {SHOWCASE_PRODUCTS.map((product, index) => {
            const selected = index === activeIndex;
            return (
              <button
                key={product.id}
                id={`hero-showcase-tab-${product.id}`}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls="hero-showcase-panel"
                tabIndex={selected ? 0 : -1}
                className={`${styles.tabButton} press-effect`}
                onClick={() => setActiveIndex(index)}
                onKeyDown={(event) => handleTabKeyDown(event, index)}
              >
                {product.name}
              </button>
            );
          })}
        </div>

        <div
          id="hero-showcase-panel"
          role="tabpanel"
          aria-labelledby={`hero-showcase-tab-${current.id}`}
          className={styles.panel}
        >
          <div className={styles.panelInfo}>
            <div className={styles.productHead}>
              {current.iconSrc.endsWith('.svg') ? (
                <img src={current.iconSrc} alt="" width={44} height={44} className={styles.productIcon} />
              ) : (
                <Image src={current.iconSrc} alt="" width={44} height={44} className={styles.productIcon} />
              )}
              <div className={styles.productTitleGroup}>
                <div className={styles.productMeta}>
                  <span className={`capsule-badge ${styles.platformBadge}`}>{current.platform}</span>
                  <span className={`${styles.stackText} ink-tier-60`}>{current.stack}</span>
                </div>
                <h2 className={`${styles.productName} ink-tier-100`}>{current.name}</h2>
              </div>
            </div>

            <p className={`${styles.productTagline} ink-tier-78`}>
              {current.taglineBefore}
              <mark className="cobalt-highlight">{current.highlightPhrase}</mark>
              {current.taglineAfter}
            </p>

            <div className={styles.panelActions}>
              <Link href={current.detailHref} className={`${styles.detailLink} press-effect`}>
                詳しく見る <ArrowUpRight size={15} aria-hidden="true" />
              </Link>
              {current.secondaryHref && current.secondaryLabel && (
                current.secondaryExternal ? (
                  <a
                    href={current.secondaryHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`${styles.secondaryLink} press-effect`}
                  >
                    {current.secondaryLabel} <ArrowUpRight size={14} aria-hidden="true" />
                  </a>
                ) : (
                  <Link href={current.secondaryHref} className={`${styles.secondaryLink} press-effect`}>
                    {current.secondaryLabel} <ArrowUpRight size={14} aria-hidden="true" />
                  </Link>
                )
              )}
            </div>
          </div>

          <div className={styles.stage} data-kind={current.kind}>
            {current.kind === 'diagram' ? (
              <div className={styles.diagramBox}>
                <ArchitectureDiagram spec={SUBGHOST_ARCH_DIAGRAM} accent="var(--site-ink)" compact />
              </div>
            ) : current.screenshotSrc ? (
              <div className={current.kind === 'phone' ? styles.phoneFrame : styles.browserFrame}>
                <Image
                  src={current.screenshotSrc}
                  alt={current.screenshotAlt ?? `${current.name} の画面`}
                  width={current.kind === 'phone' ? 260 : 520}
                  height={current.kind === 'phone' ? 560 : 320}
                  sizes="(max-width: 760px) 220px, 340px"
                  className={styles.shotImage}
                  priority={current.id === 'bustimeapp'}
                />
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </aside>
  );
}
