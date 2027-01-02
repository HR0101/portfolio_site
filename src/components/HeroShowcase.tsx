"use client";

import Image from 'next/image';
import Link from 'next/link';
import { ArrowUpRight, ChevronDown, CloudDrizzle, CloudRain, Sun } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { PixelGhost } from '../app/apps/subghost/pixel-ghost';
import { SurfaceCard } from './SurfaceCard';
import { TabUnderline } from './TabUnderline';
import { SWIFT_APPS } from '../data/apps';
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

// App Store の URL は apps.ts の値だけを使う
const BUSTIME_STORE_URL = SWIFT_APPS.find((app) => app.name === 'BusTimeApp')?.appStoreUrl;

interface ShowcaseProduct {
  id: 'bustimeapp' | 'ekihub' | 'subghost' | 'tsumugi';
  name: string;
  platform: string;
  stack: string;
  tagline: string;
  sideScreens?: readonly [string, string];
  iconSrc: string;
  screenshotSrc?: string;
  screenshotAlt?: string;
  kind: 'phone' | 'browser' | 'notch';
  detailHref: string;
  storeUrl?: string;
  secondaryHref?: string;
  secondaryLabel?: string;
  secondaryExternal?: boolean;
}

const SHOWCASE_PRODUCTS: readonly ShowcaseProduct[] = [
  {
    id: 'bustimeapp',
    name: 'BusTimeApp',
    platform: BUSTIME_STORE_URL ? 'App Store で公開中' : 'iOS',
    stack: 'SwiftUI / WidgetKit / Live Activity',
    tagline: '次のバスが出るまでの時間を，ホーム画面で確認できます．',
    sideScreens: ['/projects/bustimeapp-screens/night.webp', '/projects/bustimeapp-screens/timetable.webp'],
    iconSrc: '/projects/bustimeapp.webp',
    screenshotSrc: '/projects/bustimeapp-screens/morning.webp',
    screenshotAlt: 'BusTimeApp で次に乗れるバスを案内している画面',
    kind: 'phone',
    detailHref: '/apps/bustimeapp',
    storeUrl: BUSTIME_STORE_URL,
    secondaryHref: '/apps/bustimeapp/app',
    secondaryLabel: 'Web 体験版',
  },
  {
    id: 'ekihub',
    name: 'EkiHub',
    platform: 'Web',
    stack: 'Next.js / Leaflet / ODPT API',
    tagline: 'みんなの最寄り駅から，移動時間の差が小さい集合駅を探します．',
    iconSrc: '/projects/works/ekihub.svg',
    screenshotSrc: '/projects/ekihub-screens/compare.webp',
    screenshotAlt: 'EkiHub で集合駅の候補を比較する画面',
    kind: 'browser',
    detailHref: '/apps/ekihub',
    secondaryHref: 'https://ekihub.jp',
    secondaryLabel: 'ekihub.jp',
    secondaryExternal: true,
  },
  {
    id: 'subghost',
    name: 'Subghost',
    platform: 'macOS',
    stack: 'SwiftUI / Unix Socket / Notch UI',
    tagline: 'AI の作業が終わると，Mac のノッチにおばけが現れます．',
    iconSrc: '/projects/subghost.webp',
    kind: 'notch',
    detailHref: '/apps/subghost',
  },
  {
    id: 'tsumugi',
    name: 'Tsumugi',
    platform: 'iOS',
    stack: 'SwiftUI / Share Extension / Apple Intelligence',
    tagline: '保存した記事を要約し，情報の信頼度と鮮度を示します．',
    sideScreens: ['/projects/tsumugi-screens/digest.webp', '/projects/tsumugi-screens/freshness.webp'],
    iconSrc: '/projects/tsumugi.webp',
    screenshotSrc: '/projects/tsumugi-screens/library.webp',
    screenshotAlt: 'Tsumugi の保存記事ライブラリ画面',
    kind: 'phone',
    detailHref: '/apps/tsumugi',
  },
];

// 代表作品のタブの文字から下線までの距離（px）
const TAB_UNDERLINE_GAP = 1;

// 東京の時刻は分が変わったタイミングで更新する．
const MINUTE_MS = 60_000;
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

export function TokyoWeather() {
  const menuRef = useRef<HTMLDetailsElement>(null);
  const [selectedBand, setSelectedBand] = useState<TimeBand | null>(null);
  const [clockText, setClockText] = useState('--:--');
  const [effectiveBandLabel, setEffectiveBandLabel] = useState('');
  const [weather, setWeather] = useState<WorldWeather>('drizzle');

  useEffect(() => {
    const menu = menuRef.current;
    if (!menu) return;
    const closeOutside = (event: PointerEvent) => {
      if (menu.open && event.target instanceof Node && !menu.contains(event.target)) menu.open = false;
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, []);

  useEffect(() => {
    let timer = 0;
    const home = menuRef.current?.closest<HTMLElement>('.puddle-content-flow');
    const syncTime = () => {
      const world = getWorldTime();
      setSelectedBand(world.trialBand);
      setClockText(world.clockText);
      const band = world.trialBand ?? getTimeBandAt(getJapanHour(new Date()));
      setEffectiveBandLabel(TIME_BAND_LABELS[band]);
      if (home) home.dataset.band = band;
    };
    const scheduleTick = () => {
      const now = Date.now();
      const nextTick = MINUTE_MS - (now % MINUTE_MS);
      timer = window.setTimeout(() => {
        syncTime();
        scheduleTick();
      }, nextTick + CLOCK_TICK_MARGIN_MS);
    };
    const syncWeather = () => setWeather(getWorldWeather());

    syncTime();
    syncWeather();
    scheduleTick();
    const unsubscribeTime = subscribeWorldTime(syncTime);
    const unsubscribeWeather = subscribeWorldWeather(syncWeather);
    return () => {
      window.clearTimeout(timer);
      unsubscribeTime();
      unsubscribeWeather();
    };
  }, []);

  return (
    <details
      ref={menuRef}
      className={styles.weather}
      data-testid="world-atmosphere-controls"
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.currentTarget.open = false;
        event.currentTarget.querySelector('summary')?.focus();
      }}
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
      }}
    >
      <summary className={styles.atmosphereTop}>
        <span className={styles.tokyoBadge}>
          <span>Tokyo</span>
          <time className={styles.clockValue} dateTime={clockText !== '--:--' ? clockText : undefined}>
            {clockText}
          </time>
          {effectiveBandLabel && <span className={styles.bandText}>{effectiveBandLabel}</span>}
        </span>
        <span className={styles.weatherSummary}>
          <WeatherIcon weather={weather} />
          <span><span className="sr-only">雨の演出は</span>{WORLD_WEATHER_LABELS[weather]}</span>
        </span>
        <ChevronDown size={14} aria-hidden="true" />
      </summary>
      <div className={styles.controlRows}>
        <p className={styles.menuLabel}>背景の時間帯と雨</p>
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
    </details>
  );
}

export function HeroShowcase() {
  const [activeIndex, setActiveIndex] = useState(0);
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
    <SurfaceCard as="aside" variant="float" className={styles.showcase} aria-label="代表作品" data-testid="hero-live-showcase">
      <div
        id="hero-showcase-panel"
        role="tabpanel"
        aria-labelledby={`hero-showcase-tab-${current.id}`}
      >
        <div className={styles.stage} key={current.id}>
          {current.kind === 'notch' ? (
            <div className={styles.desktop} role="img" aria-label="Subghost の動作イメージ．Mac のノッチに作業完了を表示">
              <div className={styles.notch}>
                <PixelGhost size={30} idPrefix="home-ghost" />
                <span>~/portfolio_site</span><strong>Done</strong>
              </div>
              <div className={styles.terminal}>
                <span>● ● ●</span>
                <code>~/portfolio_site % npm run build</code>
                <code>✓ Compiled successfully</code>
                <code>~/portfolio_site % ▋</code>
              </div>
              <small>動作イメージ</small>
            </div>
          ) : current.screenshotSrc ? (
            <>
              {current.sideScreens?.map((src) => (
                <div key={src} className={`${styles.phoneFrame} ${styles.sideScreen}`} aria-hidden="true">
                  <Image src={src} alt="" width={180} height={391} sizes="160px" className={styles.shotImage} />
                </div>
              ))}
              <div className={current.kind === 'phone' ? styles.phoneFrame : styles.browserFrame}>
                <Image
                  src={current.screenshotSrc}
                  alt={current.screenshotAlt ?? `${current.name} の画面`}
                  width={840}
                  height={current.kind === 'phone' ? 1826 : 682}
                  sizes={current.kind === 'phone' ? '220px' : '520px'}
                  className={styles.shotImage}
                  preload={current.id === 'bustimeapp'}
                  fetchPriority={current.id === 'bustimeapp' ? 'high' : 'auto'}
                />
              </div>
            </>
          ) : null}
        </div>
        <div className={styles.panelInfo}>
          <div className={styles.productHead}>
            {current.iconSrc.endsWith('.svg') ? (
              <img src={current.iconSrc} alt="" width={44} height={44} className={styles.productIcon} />
            ) : (
              <Image src={current.iconSrc} alt="" width={44} height={44} className={styles.productIcon} />
            )}
            <div className={styles.productTitleGroup}>
              <p className={styles.productMeta}>{current.platform}</p>
              <h2 className={styles.productName}>{current.name}</h2>
            </div>
          </div>

          <p className={styles.productTagline}>{current.tagline}</p>
          <p className={styles.stackText}>{current.stack}</p>
          <div className={styles.panelActions}>
            {current.storeUrl && (
              <a href={current.storeUrl} target="_blank" rel="noopener noreferrer" className={`${styles.secondaryLink} press-effect`}>
                App Store
                <span className="sr-only">で {current.name} を開く（新しいタブ）</span>
                <ArrowUpRight size={14} aria-hidden="true" />
              </a>
            )}
            <Link href={current.detailHref} prefetch={false} aria-label={`${current.name} を詳しく見る`} className={`${styles.detailLink} quiet-link press-effect`}>
              詳しく見る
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
                <Link href={current.secondaryHref} prefetch={false} className={`${styles.secondaryLink} quiet-link press-effect`}>
                  {current.secondaryLabel}
                </Link>
              )
            )}
          </div>
        </div>
      </div>
      <div className={styles.tabBar} role="tablist" aria-label="代表作品を切り替え">
        <TabUnderline activeKey={activeIndex} gap={TAB_UNDERLINE_GAP} />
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
              <span>{product.name}</span>
            </button>
          );
        })}
      </div>
    </SurfaceCard>
  );
}
