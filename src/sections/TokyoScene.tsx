"use client";

import { useEffect, useState } from 'react';
import { CloudDrizzle, CloudRain, Sun } from 'lucide-react';
import { PuddleBackdrop } from '../components/animations/puddle/PuddleBackdrop';
import { TIME_BANDS, TIME_BAND_LABELS, type TimeBand } from '../lib/world/timeOfDay';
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
import styles from './TokyoScene.module.css';

const MINUTE_MS = 60_000;
// 分の変わり目より少し後に読み，59 秒のまま止まらないようにする
const CLOCK_TICK_MARGIN_MS = 50;
const CLOCK_PLACEHOLDER = '--:--';

const TIME_CHOICES: readonly { id: TimeBand | null; label: string }[] = [
  { id: null, label: '今' },
  ...TIME_BANDS.map(band => ({ id: band, label: TIME_BAND_LABELS[band] })),
];

const WEATHER_ICONS = { clear: Sun, drizzle: CloudDrizzle, rain: CloudRain } as const;

// ページの締めの場面：雨の東京の路面を画面いっぱいに敷き，今の時刻と，時間帯・雨の切り替えだけを置く．
// サイトの明暗にかかわらず，夜の見え方で描く（class の dark が，中の文字の色もそろえる）
export function TokyoScene() {
  const [trialBand, setTrialBand] = useState<TimeBand | null>(null);
  const [clockText, setClockText] = useState(CLOCK_PLACEHOLDER);
  const [weather, setWeather] = useState<WorldWeather>('drizzle');

  useEffect(() => {
    let timer = 0;
    const syncTime = () => {
      const world = getWorldTime();
      setTrialBand(world.trialBand);
      setClockText(world.clockText);
    };
    const scheduleTick = () => {
      const untilNextMinute = MINUTE_MS - (Date.now() % MINUTE_MS);
      timer = window.setTimeout(() => {
        syncTime();
        scheduleTick();
      }, untilNextMinute + CLOCK_TICK_MARGIN_MS);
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
    <section data-testid="tokyo-scene" data-scroll-actor aria-labelledby="tokyo-scene-title" className={`dark ${styles.scene}`}>
      <PuddleBackdrop variant="band" tone="dark" />
      <div className={`home-inner ${styles.inner}`}>
        <h2 id="tokyo-scene-title" className={styles.clock} data-surface="float">
          東京 <time dateTime={clockText === CLOCK_PLACEHOLDER ? undefined : clockText}>{clockText}</time>
        </h2>
        <div className={styles.controls} data-testid="world-atmosphere-controls">
          <div className={`home-segments ${styles.segments}`} role="group" aria-label="東京の時間帯を切り替える">
            {TIME_CHOICES.map(choice => (
              <button key={choice.id ?? 'now'} type="button" aria-pressed={trialBand === choice.id} onClick={() => setWorldTimeTrial(choice.id)}>
                {choice.label}
              </button>
            ))}
          </div>
          <div className={`home-segments ${styles.segments}`} role="group" aria-label="雨の強さを切り替える">
            {WORLD_WEATHERS.map(mode => {
              const Icon = WEATHER_ICONS[mode];
              return (
                <button key={mode} type="button" aria-pressed={weather === mode} onClick={() => setWorldWeather(mode)}>
                  <Icon size={16} aria-hidden="true" />
                  {WORLD_WEATHER_LABELS[mode]}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
