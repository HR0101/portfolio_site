"use client";

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import {
  ArrowLeft,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  CloudRain,
  Focus,
  Minimize2,
  Moon,
} from 'lucide-react';
import styles from './studio.module.css';

const CosmicShallowsStage = dynamic(() => import('./cosmic-shallows-stage'), { ssr: false });

export interface StudioEntry {
  name: string;
  text: string;
  meta: string;
  image: string;
  alt: string;
  href: string;
  link: string;
  notice?: string;
}

const SECTION_INSCRIPTIONS: Record<string, { roman: string; jp: string; locus: string }> = {
  Apps: { roman: 'I', jp: 'アプリ', locus: 'Sanctuary Shallows' },
  Web: { roman: 'II', jp: 'ウェブ', locus: 'Monolith Station' },
  Games: { roman: 'III', jp: '遊技場', locus: 'Sunken Arcade' },
  About: { roman: 'IV', jp: '人物・経歴', locus: 'Astrolabe Ring' },
  Contact: { roman: 'V', jp: '通信・連絡', locus: 'Horizon Relay' },
};

export function Studio({ sections }: { sections: { name: string; entries: StudioEntry[] }[] }) {
  const [channel, setChannel] = useState(0);
  const [index, setIndex] = useState(0);
  const [rainMode, setRainMode] = useState(false);
  const [closeup, setCloseup] = useState(false);
  const [stageReady, setStageReady] = useState(false);

  const section = sections[channel];
  const entry = section.entries[index];
  const count = section.entries.length;
  const channelCode = String(channel + 1).padStart(2, '0');
  const inscription = SECTION_INSCRIPTIONS[section.name] ?? {
    roman: channelCode,
    jp: section.name,
    locus: 'Cosmic Shallows',
  };
  const isBrandMark = entry.image.endsWith('.svg');

  const tune = useCallback((next: number) => {
    setChannel(next);
    setIndex(0);
  }, []);

  const step = useCallback(
    (delta: number) => {
      setIndex(value => (value + count + delta) % count);
    },
    [count],
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        step(-1);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        step(1);
      } else if (event.key === 'r' || event.key === 'R') {
        event.preventDefault();
        setRainMode(prev => !prev);
      } else if (event.key === 'Escape') {
        setCloseup(false);
      } else if (event.key >= '1' && event.key <= '9') {
        const nextIdx = Number(event.key) - 1;
        if (nextIdx >= 0 && nextIdx < sections.length) {
          event.preventDefault();
          tune(nextIdx);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [sections.length, step, tune]);

  const alignRight = channel === 3;

  return (
    <section
      className={styles.room}
      aria-label="Cosmic Shallows 3D作品展示室"
      data-align={alignRight ? 'right' : 'left'}
      data-rain={rainMode}
    >
      <CosmicShallowsStage
        channel={channel}
        rainMode={rainMode}
        closeup={closeup}
        onSelect={tune}
        onReadyChange={setStageReady}
      />

      <header className={styles.bar}>
        <div className={styles.brand}>
          <span className={styles.badge} aria-hidden="true">
            {inscription.roman}
          </span>
          <h1>
            <svg
              className={styles.starEmblem}
              width="14"
              height="14"
              viewBox="0 0 16 16"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M8 0.5L9.65 6.35L15.5 8L9.65 9.65L8 15.5L6.35 9.65L0.5 8L6.35 6.35L8 0.5Z"
                fill="currentColor"
              />
            </svg>
            <span>Cosmic Shallows</span>
          </h1>
          <span className={styles.locusLabel} aria-hidden="true">
            {inscription.locus}
          </span>
          <span
            className={styles.statusDot}
            data-ready={stageReady}
            title={stageReady ? 'WebGL 3D稼働中' : '3D空間を読み込み中'}
          />
        </div>

        <div className={styles.utility}>
          <button
            type="button"
            className={styles.envBtn}
            onClick={() => setRainMode(prev => !prev)}
            aria-label={rainMode ? 'RainモードからMoonモードへ切り替える' : 'MoonモードからRainモードへ切り替える'}
            aria-pressed={rainMode}
          >
            {rainMode ? <CloudRain size={14} aria-hidden="true" /> : <Moon size={14} aria-hidden="true" />}
            <span>{rainMode ? 'Rain' : 'Moon'}</span>
          </button>

          <button
            type="button"
            className={styles.camBtn}
            onClick={() => setCloseup(prev => !prev)}
            aria-label={closeup ? '全景カメラに戻す' : 'ガラスベタ・被写体に接近する'}
            aria-pressed={closeup}
          >
            {closeup ? <Minimize2 size={14} aria-hidden="true" /> : <Focus size={14} aria-hidden="true" />}
            <span>{closeup ? '全景' : '接近'}</span>
          </button>

          <Link className={styles.backLink} href="/">
            <ArrowLeft size={14} aria-hidden="true" />
            <span>トップへ</span>
          </Link>
        </div>
      </header>

      <div className={styles.stage} data-align={alignRight ? 'right' : 'left'} data-closeup={closeup}>
        <div className={styles.copySlot}>
          <article key={section.name + index} className={styles.copy} aria-live="polite">
            <span className={styles.cornerTickTL} aria-hidden="true" />
            <span className={styles.cornerTickBR} aria-hidden="true" />

            <div className={styles.cardHeader}>
              <div className={isBrandMark ? styles.brandSeal : styles.thumbFrame}>
                <img className={styles.thumb} src={entry.image} alt={entry.alt} loading="eager" />
              </div>

              <div className={styles.headerMeta}>
                <p className={styles.eyebrow}>
                  <span className={styles.channelTag}>{channelCode}</span>
                  <span className={styles.eyebrowDot} aria-hidden="true" />
                  <span>{section.name}</span>
                  <span className={styles.eyebrowJp}>{inscription.jp}</span>
                </p>
                <p className={styles.meta}>{entry.meta}</p>
              </div>
            </div>

            <h2>{entry.name}</h2>
            <p className={styles.description}>{entry.text}</p>
            {entry.notice && <small className={styles.notice}>{entry.notice}</small>}

            <div className={styles.cardFooter}>
              <a className={styles.link} href={entry.href}>
                <span>{entry.link}</span>
                <ArrowUpRight size={15} aria-hidden="true" />
              </a>
              {count > 1 && (
                <span className={styles.cardIndexHint} aria-hidden="true">
                  No. {String(index + 1).padStart(2, '0')} / {String(count).padStart(2, '0')}
                </span>
              )}
            </div>
          </article>
        </div>
      </div>

      <footer className={styles.controls}>
        <div className={styles.meridianDock}>
          <nav className={styles.chapterNav} aria-label="展示カテゴリ">
            {sections.map((s, i) => {
              const info = SECTION_INSCRIPTIONS[s.name] ?? {
                roman: String(i + 1).padStart(2, '0'),
                jp: s.name,
                locus: '',
              };
              const isActive = channel === i;
              return (
                <button
                  type="button"
                  key={s.name}
                  className={styles.chapterBtn}
                  aria-pressed={isActive}
                  onClick={() => tune(i)}
                >
                  <span className={styles.chapterTopRow}>
                    <span className={styles.navIdx}>{String(i + 1).padStart(2, '0')}</span>
                    <span className={styles.navStar} aria-hidden="true" />
                    <span className={styles.navName}>{s.name}</span>
                  </span>
                  <span className={styles.navSub}>{info.jp}</span>
                </button>
              );
            })}
          </nav>

          <div className={styles.dockDivider} aria-hidden="true" />

          <div className={styles.dial}>
            {count > 1 ? (
              <>
                <div className={styles.tickTrack} role="group" aria-label="作品インジケーター">
                  {section.entries.map((item, idx) => (
                    <button
                      type="button"
                      key={item.name}
                      className={styles.tickBtn}
                      data-active={idx === index}
                      onClick={() => setIndex(idx)}
                      aria-label={`${idx + 1}番目の作品: ${item.name}`}
                      aria-current={idx === index ? 'true' : undefined}
                    />
                  ))}
                </div>

                <div className={styles.stepperGroup}>
                  <button type="button" onClick={() => step(-1)} aria-label="前の作品">
                    <ChevronLeft size={15} aria-hidden="true" />
                  </button>
                  <output aria-label="作品番号">
                    {String(index + 1).padStart(2, '0')}
                    <span className={styles.dialSlash}>/</span>
                    {String(count).padStart(2, '0')}
                  </output>
                  <button type="button" onClick={() => step(1)} aria-label="次の作品">
                    <ChevronRight size={15} aria-hidden="true" />
                  </button>
                </div>
              </>
            ) : (
              <output className={styles.singleReadout} aria-label="作品番号">
                <span className={styles.singleDiamond} aria-hidden="true" />
                <span>{inscription.locus}</span>
              </output>
            )}
          </div>
        </div>
      </footer>
    </section>
  );
}
