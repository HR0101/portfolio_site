'use client';

import { useEffect, useRef, useState } from 'react';
import { formatRemainingTime } from '../../../../../lib/bustime/calendar';
import { t, type BusLocale } from '../../../../../lib/bustime/l10n';
import type { Bus } from '../../../../../lib/bustime/schedule';
import styles from '../bustimeapp.module.css';
import { SkyIcon } from './SkyIcon';

export interface ActiveLiveActivity {
  bus: Bus;
  routeName: string;
  departureDateMs: number;
}

export interface ActivePushBanner {
  id: string;
  title: string;
  body: string;
}

export interface LiveActivityOverlayProps {
  locale: BusLocale;
  nowDate: Date;
  liveActivity: ActiveLiveActivity | null;
  pushBanner: ActivePushBanner | null;
  onEndLiveActivity: () => void;
  onDismissBanner: () => void;
}

const LOCK_CARD_TOGGLE_LABELS: Record<BusLocale, { show: string; hide: string }> = {
  ja: { show: 'ロック画面表示', hide: 'ロック画面表示を隠す' },
  en: { show: 'Lock Screen Card', hide: 'Hide Lock Screen' },
  'zh-Hans': { show: '锁屏预览', hide: '隐藏锁屏预览' },
};

export function LiveActivityOverlay({
  locale,
  nowDate,
  liveActivity,
  pushBanner,
  onEndLiveActivity,
  onDismissBanner,
}: LiveActivityOverlayProps) {
  const [expanded, setExpanded] = useState(false);
  const [showLockCard, setShowLockCard] = useState(false);
  const dockRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!expanded) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!dockRef.current?.contains(e.target as Node)) {
        setExpanded(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpanded(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [expanded]);

  const isDeparted = liveActivity ? liveActivity.departureDateMs <= nowDate.getTime() : false;
  const remainingText = liveActivity
    ? formatRemainingTime(new Date(liveActivity.departureDateMs), nowDate, locale)
    : '';
  const lockLabels = LOCK_CARD_TOGGLE_LABELS[locale] ?? LOCK_CARD_TOGGLE_LABELS.ja;

  return (
    <>
      {liveActivity && (
        <div ref={dockRef} className={styles.islandDock} data-testid="dynamic-island">
          {!expanded ? (
            <button
              type="button"
              className={`${styles.islandCompact} ${styles.pressBtn}`}
              aria-expanded={false}
              aria-label="Dynamic Island"
              onClick={() => setExpanded(true)}
            >
              <span style={{ color: '#2680bf', display: 'flex' }}>
                <SkyIcon name="bus.fill" size={15} />
              </span>
              <span className={styles.islandCountdown}>
                {isDeparted ? '--' : remainingText}
              </span>
            </button>
          ) : (
            <div className={styles.islandExpanded}>
              <div className={styles.islandExpandedTop}>
                <div className={styles.islandExpandedTime}>
                  <SkyIcon name="bus.fill" size={17} />
                  <span>{liveActivity.bus.departure}</span>
                </div>
                <div className={styles.islandExpandedCountdown}>
                  {isDeparted ? t(locale, 'widget.departedShort') : remainingText}
                </div>
              </div>
              <div className={styles.islandExpandedRoute}>{liveActivity.routeName}</div>
              <div className={styles.islandExpandedActions}>
                <button
                  type="button"
                  className={styles.islandMiniBtn}
                  onClick={() => setShowLockCard((v) => !v)}
                >
                  {showLockCard ? lockLabels.hide : lockLabels.show}
                </button>
                <button
                  type="button"
                  className={styles.islandMiniBtn}
                  onClick={onEndLiveActivity}
                >
                  {t(locale, 'options.endThisDisplay')}
                </button>
                <button
                  type="button"
                  className={styles.islandMiniBtn}
                  onClick={() => setExpanded(false)}
                >
                  {t(locale, 'common.close')}
                </button>
              </div>
            </div>
          )}

          {expanded && showLockCard && (
            <div
              style={{
                width: 'min(356px, calc(100vw - 24px))',
                borderRadius: 22,
                padding: '16px 20px',
                background: 'rgba(255, 255, 255, 0.88)',
                backdropFilter: 'blur(18px)',
                color: '#33404d',
                boxShadow: '0 14px 36px rgba(0,0,0,0.28)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: '#6e737b' }}>
                  {liveActivity.routeName}
                </span>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
                  <span style={{ fontSize: 22, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                    {liveActivity.bus.departure}
                  </span>
                  <SkyIcon name="arrow.right" size={14} />
                  <span style={{ fontSize: 16, fontWeight: 600, color: '#6e737b', fontVariantNumeric: 'tabular-nums' }}>
                    {liveActivity.bus.arrival}
                  </span>
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                {isDeparted ? (
                  <span
                    style={{
                      display: 'inline-block',
                      fontSize: 14,
                      fontWeight: 700,
                      color: '#6e737b',
                      padding: '6px 12px',
                      borderRadius: 999,
                      background: 'rgba(128,128,128,0.2)',
                    }}
                  >
                    {t(locale, 'remaining.departed')}
                  </span>
                ) : (
                  <>
                    <div style={{ fontSize: 10, fontWeight: 700, color: '#6e737b' }}>
                      {t(locale, 'widget.untilDeparture')}
                    </div>
                    <div style={{ fontSize: 18, fontWeight: 700, color: '#2680bf', fontVariantNumeric: 'tabular-nums' }}>
                      {remainingText}
                    </div>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {pushBanner && (
        <div className={styles.pushBanner} role="status">
          <span
            style={{
              width: 36,
              height: 36,
              borderRadius: 10,
              background: 'var(--sky-accent)',
              color: 'var(--sky-accent-ink)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <SkyIcon name="bus.fill" size={18} />
          </span>
          <div style={{ flex: '1 1 auto' }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--sky-ink)' }}>
              {pushBanner.title}
            </div>
            <div style={{ fontSize: 12, color: 'var(--sky-ink-secondary)', whiteSpace: 'pre-line', marginTop: 2 }}>
              {pushBanner.body}
            </div>
          </div>
          <button
            type="button"
            aria-label={t(locale, 'common.close')}
            style={{ border: 0, background: 'transparent', color: 'var(--sky-ink-secondary)', padding: 4 }}
            onClick={onDismissBanner}
          >
            <SkyIcon name="xmark" size={14} />
          </button>
        </div>
      )}
    </>
  );
}
