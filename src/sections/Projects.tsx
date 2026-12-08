"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Eye, Laptop, Smartphone } from 'lucide-react';
import { CardAtmosphere } from '../components/CardAtmosphere';
import { ExplodedView, type ExplodedViewHandle } from '../components/animations/exploded/ExplodedView';
import { DotPillLink } from '../components/animations/DotPillLink';
import { GitHubIcon } from '../components/icons/GitHubIcon';
import { SectionHeading } from '../components/SectionHeading';
import { SurfaceCard } from '../components/SurfaceCard';
import { WorkPreviewDialog } from '../components/WorkPreviewDialog';
import { FEATURES } from '../config/features';
import { siteConfig } from '../config/site';
import {
  buildRepositoryUrl,
  OTHER_APPS,
  OTHER_APPS_PATH,
  PLATFORM_LABELS,
  SWIFT_APPS,
  WALL_APPS,
  type AppPlatform,
  type SwiftApp,
} from '../data/apps';
import { PUBLIC_REPOSITORY_NAMES } from '../data/publicRepos';
import type { Capability } from '../data/capabilities';
import { getAppMeta } from '../lib/appMeta';
import { findAppsByCapability } from '../lib/capabilities';
import { staggerDelay } from '../lib/choreography';
import { getZoomTransform, type ZoomRect } from '../lib/zoomRegion';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion';
import { BusRecording } from './BusRecording';
import { CapabilityIndex } from './CapabilityIndex';
import styles from './Projects.module.css';

// コバルトスモークガラス＋巨大ぼかし番号ウォーターマーク＋コバルトハイライトの展示カード．
// アイコンと実画面は初期状態では一切表示せず，「画面を表示」ボタンを押したときだけ <dialog> に開く．

const TOTAL = WALL_APPS.length;
const MARKER_STEP_MS = 40;
const PHONE_SCREEN_APPS = new Set(['BusTimeApp', 'Tsumugi']);
const focusNumbers = ['①', '②', '③', '④'];
const PHONE_SHOT_RADIUS = 20;
const WIDE_SHOT_RADIUS = 12;
const emptyZoomRect: ZoomRect = { x: 0, y: 0, w: 0, h: 0 };

const pad = (value: number) => String(value).padStart(2, '0');

const TAGLINE_HIGHLIGHT: Record<string, string> = {
  Subghost: 'Mac のノッチで見張る',
  BusTimeApp: '「次に乗れる便」',
  Fomura: '筋トレのフォームを採点',
  'Ark Server × VideoPlayer': 'iPhone やブラウザで再生',
  TeleDeck: 'Mac の操作デッキに変える',
  Tsumugi: 'その場で要約・診断',
};

function renderHighlightedTagline(appName: string, tagline: string) {
  const phrase = TAGLINE_HIGHLIGHT[appName];
  if (!phrase) return tagline;
  const idx = tagline.indexOf(phrase);
  if (idx === -1) return tagline;
  return (
    <>
      {tagline.slice(0, idx)}
      <mark className="cobalt-highlight">{phrase}</mark>
      {tagline.slice(idx + phrase.length)}
    </>
  );
}

type MediaKind = 'phone' | 'wide' | 'icon';

function getMediaKind(app: SwiftApp): MediaKind {
  if (!app.screenshotSrc) return 'icon';
  return PHONE_SCREEN_APPS.has(app.name) ? 'phone' : 'wide';
}

function PlatformIcon({ platform }: { platform: AppPlatform }) {
  const showsPhone = platform === 'ios' || platform === 'both';
  const showsMac = platform === 'macos' || platform === 'both';
  return (
    <>
      {showsPhone && <Smartphone size={12} aria-hidden="true" />}
      {showsMac && <Laptop size={12} aria-hidden="true" />}
    </>
  );
}

// モーダル内でのみ描画する公式アイコン（実画面がないアプリ用）
function AppGlyph({ app }: { app: SwiftApp }) {
  const Icon = app.icon;
  if (app.imageSrc) {
    return (
      <img
        src={app.imageSrc}
        alt={`${app.name}のアプリアイコン`}
        width={168}
        height={168}
        loading="lazy"
        decoding="async"
        className={styles.glyphImage}
      />
    );
  }
  return (
    <span className={`${styles.glyphFallback} bg-linear-to-br ${app.gradient}`}>
      <Icon aria-hidden="true" />
    </span>
  );
}

// ボタンを押したときに <dialog> の中でだけ開くビジュアル展示パネル
function AppVisualPanel({ app }: { app: SwiftApp }) {
  const kind = getMediaKind(app);
  const zoomId = `apps-dialog-zoom-${app.name}`;
  const noteId = `${zoomId}-note`;
  const explodedId = `apps-dialog-exploded-${app.name}`;
  const mediaRef = useRef<HTMLDivElement>(null);
  const shotRef = useRef<HTMLImageElement>(null);
  const focusButtons = useRef<Record<string, HTMLButtonElement | null>>({});
  const explodedRef = useRef<ExplodedViewHandle>(null);
  const explodeButton = useRef<HTMLButtonElement>(null);
  const reduced = usePrefersReducedMotion();
  const [focusId, setFocusId] = useState<string | null>(null);
  const [instant, setInstant] = useState(true);
  const [exploded, setExploded] = useState(false);
  const [explodeKeyboard, setExplodeKeyboard] = useState(false);
  const [geometry, setGeometry] = useState({ image: emptyZoomRect, frame: emptyZoomRect });
  const area = app.focusAreas?.find(item => item.id === focusId);
  const zoom = getZoomTransform(geometry.image, geometry.frame, area?.region ?? null);
  const imageWidth = app.name === 'Tsumugi' ? 1206 : kind === 'phone' ? 840 : 1280;
  const imageHeight = app.name === 'Tsumugi' ? 2622 : kind === 'phone' ? 1826 : 960;
  const explodedEnabled = FEATURES.explodedView && Boolean(app.focusAreas) && Boolean(app.screenshotSrc);
  const explodedFlat = reduced || explodeKeyboard;

  useEffect(() => {
    const media = mediaRef.current;
    const shot = shotRef.current;
    if (!app.focusAreas || !media || !shot) return;
    const measure = () => {
      const frame = { width: media.clientWidth, height: media.clientHeight };
      const image = { width: shot.offsetWidth, height: shot.offsetHeight };
      const next = {
        image: { x: (frame.width - image.width) / 2, y: (frame.height - image.height) / 2, w: image.width, h: image.height },
        frame: { x: 0, y: 0, w: frame.width, h: frame.height },
      };
      setGeometry(previous => (JSON.stringify(previous) === JSON.stringify(next) ? previous : next));
    };
    const resize = new ResizeObserver(measure);
    resize.observe(media);
    resize.observe(shot);
    shot.addEventListener('load', measure);
    measure();
    return () => {
      resize.disconnect();
      shot.removeEventListener('load', measure);
    };
  }, [app.focusAreas]);

  const selectFocus = (id: string | null, keyboard: boolean) => {
    if (id === null && focusId) focusButtons.current[focusId]?.focus({ preventScroll: true });
    if (exploded) setExploded(false);
    setInstant(keyboard || reduced);
    setFocusId(previous => (previous === id ? null : id));
  };

  const toggleExploded = (keyboard: boolean) => {
    if (exploded) {
      setExploded(false);
      return;
    }
    setInstant(keyboard || reduced);
    setFocusId(null);
    setExplodeKeyboard(keyboard);
    setExploded(true);
  };

  const shotFrame = app.screenshotSrc ? (
    <span className={styles.shotFrame}>
      <span className={styles.mediaEntrance}>
        <img
          ref={shotRef}
          src={app.screenshotSrc}
          alt={app.screenshotAlt ?? `${app.name}のアプリ画面`}
          width={imageWidth}
          height={imageHeight}
          loading="eager"
          decoding="async"
          className={styles.shot}
        />
        {app.name === 'BusTimeApp' && (
          <BusRecording poster={app.screenshotSrc} suspended={Boolean(area) || exploded} />
        )}
      </span>
      {app.focusAreas?.map((item, position) => (
        <span
          key={item.id}
          className={styles.focusMarker}
          aria-hidden="true"
          style={
            {
              '--marker-delay': `${staggerDelay(position, { stepMs: MARKER_STEP_MS })}ms`,
              left: geometry.image.x + geometry.image.w * (item.markerPosition?.x ?? item.region.x),
              top: geometry.image.y + geometry.image.h * (item.markerPosition?.y ?? item.region.y),
            } as CSSProperties
          }
        >
          <span aria-hidden="true">{focusNumbers[position]}</span>
        </span>
      ))}
    </span>
  ) : null;

  return (
    <div
      className={styles.dialogContent}
      data-app-track
      data-app-tile={app.name}
      data-open="true"
      data-media={kind}
      onKeyDown={event => {
        if (event.key !== 'Escape') return;
        if (area) {
          event.preventDefault();
          event.stopPropagation();
          selectFocus(null, true);
        } else if (exploded) {
          event.preventDefault();
          event.stopPropagation();
          setExploded(false);
          explodeButton.current?.focus({ preventScroll: true });
        }
      }}
    >
      <div
        ref={mediaRef}
        className={styles.media}
        data-zoomed={Boolean(area)}
        data-exploded={exploded}
        data-instant={instant || reduced}
      >
        {shotFrame ? (
          explodedEnabled && app.focusAreas ? (
            <ExplodedView
              ref={explodedRef}
              id={explodedId}
              exploded={exploded}
              flat={explodedFlat}
              image={geometry.image}
              frame={geometry.frame}
              areas={app.focusAreas}
              numbers={focusNumbers}
              shotRadius={kind === 'phone' ? PHONE_SHOT_RADIUS : WIDE_SHOT_RADIUS}
            >
              {shotFrame}
            </ExplodedView>
          ) : (
            shotFrame
          )
        ) : (
          <div className={styles.iconShowcase}>
            <span className={styles.bigGlyph}>
              <AppGlyph app={app} />
            </span>
            <p className={styles.iconShowcaseNote}>
              {app.name} の公式アイコンです．詳しい画面や機能は紹介ページ・GitHub で公開しています．
            </p>
          </div>
        )}

        {explodedEnabled && (
          <button
            ref={explodeButton}
            type="button"
            className={`${styles.explodeToggle} press-effect`}
            aria-pressed={exploded}
            aria-controls={explodedId}
            aria-label={`${app.name}の画面を分解して見る`}
            onClick={event => toggleExploded(event.detail === 0)}
          >
            分解
          </button>
        )}

        {app.focusAreas && app.screenshotSrc && (
          <div
            id={zoomId}
            className={styles.zoomLayer}
            data-active={Boolean(area)}
            role="img"
            aria-label={`${app.name}：${area?.label ?? '画面全体'}`}
            aria-describedby={noteId}
            aria-hidden={!area}
          >
            <img
              src={app.screenshotSrc}
              alt=""
              width={imageWidth}
              height={imageHeight}
              loading="eager"
              decoding="async"
              className={styles.zoomImage}
              style={{
                left: geometry.image.x,
                top: geometry.image.y,
                width: geometry.image.w,
                height: geometry.image.h,
                transform: `translate(${zoom.translateX}px, ${zoom.translateY}px) scale(${zoom.scale})`,
              }}
            />
          </div>
        )}
      </div>

      <div className={styles.dialogMeta}>
        <p className={styles.dialogDesc}>{app.description}</p>
        <ul className={styles.dialogTags} aria-label="使用技術">
          {app.tags.map(tag => (
            <li key={tag} className={styles.tagItem}>
              {tag}
            </li>
          ))}
        </ul>

        {app.name === 'BusTimeApp' && (
          <p className={styles.recordingNote}>
            録画の日時・便は撮影時のものです．最後の画面を5秒間保って繰り返します．
          </p>
        )}

        {app.focusAreas && (
          <div className={styles.focusControls} data-testid={`app-focus-${app.name}`}>
            <p className={styles.focusLabel}>
              見どころ <span>UI の細部を拡大して見る</span>
            </p>
            <div className={styles.focusActions}>
              <div role="group" aria-label={`${app.name} の見どころ`}>
                {app.focusAreas.map((item, position) => (
                  <button
                    key={item.id}
                    ref={node => {
                      focusButtons.current[item.id] = node;
                    }}
                    type="button"
                    className="press-effect"
                    aria-pressed={focusId === item.id}
                    aria-controls={zoomId}
                    onClick={event => selectFocus(item.id, event.detail === 0)}
                  >
                    {focusNumbers[position]} {item.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className={`${styles.focusReset} press-effect`}
                data-active={Boolean(area)}
                aria-hidden={!area}
                tabIndex={area ? 0 : -1}
                aria-controls={zoomId}
                onClick={event => selectFocus(null, event.detail === 0)}
              >
                全体に戻る
              </button>
            </div>
            <p id={noteId} className={styles.focusNote} role="status">
              <span className="sr-only">{area?.note ?? '番号を選ぶと，画面の細部を拡大できます．'}</span>
              <span aria-hidden="true" data-active={!area}>
                番号を選ぶと，画面の細部を拡大できます．
              </span>
              {app.focusAreas.map(item => (
                <span key={item.id} aria-hidden="true" data-active={area?.id === item.id}>
                  {item.note}
                </span>
              ))}
            </p>
          </div>
        )}

        <div className={styles.dialogLinks}>
          {app.detailHref && (
            <Link href={app.detailHref} className={`${styles.pillPrimary} press-effect`}>
              <span>{app.name}のこだわりを見る</span>
              <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          )}
          {app.repositories.map(repository => (
            <a
              key={repository.name}
              href={buildRepositoryUrl(siteConfig.githubUsername, repository.name)}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`${repository.name}${repository.role ? `（${repository.role}）` : ''}を新しいタブで開く`}
              className={`${styles.pillSecondary} press-effect`}
            >
              <GitHubIcon className={styles.linkIcon} />
              <span>{repository.name}</span>
              {repository.role && <span className={styles.linkRole}>（{repository.role}）</span>}
              <ArrowUpRight size={13} aria-hidden="true" />
            </a>
          ))}
        </div>
      </div>
    </div>
  );
}

export function Projects() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [previewApp, setPreviewApp] = useState<SwiftApp | null>(null);
  const [capability, setCapability] = useState<Capability | null>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const stageRef = useRef<HTMLDivElement>(null);

  const activeApp = WALL_APPS[activeIndex] ?? WALL_APPS[0];
  const activeMeta = getAppMeta(activeApp, PUBLIC_REPOSITORY_NAMES);
  const matchedApps = capability ? findAppsByCapability(SWIFT_APPS, capability) : null;

  const selectApp = useCallback((index: number, moveFocus = false) => {
    const safeIndex = ((index % TOTAL) + TOTAL) % TOTAL;
    setActiveIndex(safeIndex);
    if (moveFocus) {
      tabRefs.current[safeIndex]?.focus({ preventScroll: true });
    }
  }, []);

  const selectCapabilityApp = useCallback((app: SwiftApp) => {
    const index = WALL_APPS.indexOf(app);
    if (index < 0) return;
    setActiveIndex(index);
    stageRef.current?.scrollIntoView({
      block: 'nearest',
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  }, []);

  const panelId = 'apps-showcase-panel';
  const activeTabId = `apps-tab-${activeIndex}`;

  return (
    <section id="projects" data-testid="projects-section" className={styles.section}>
      <div className="max-w-[1120px] mx-auto px-6">
        <SurfaceCard variant="float" className={styles.headerCard}>
          <div className={styles.heading}>
            <SectionHeading
              label="02. Apps"
              title="つくったアプリ"
              count={SWIFT_APPS.length}
              size="display"
              description={`Swift / SwiftUI で個人開発した iPhone・Mac アプリです．全${SWIFT_APPS.length}本のうち主な${TOTAL}本はタイトルと概要だけで紹介し，ボタンを押したときだけ実際の画面を開きます．`}
            />
          </div>

          <div className={styles.browseTools}>
            <CapabilityIndex
              mode="list"
              activeId={capability?.id ?? null}
              onChange={setCapability}
              onSelectApp={selectCapabilityApp}
            />
          </div>
        </SurfaceCard>

        {/* コバルトスモークガラス＋巨大ぼかし番号ウォーターマーク展示ステージ */}
        <div ref={stageRef} id="apps-wall" data-testid="apps-wall" className={`${styles.stage} glass-dense glass-drops`}>
          <CardAtmosphere watermark={pad(activeIndex + 1)} />

          {/* 上部中央のカプセル切替 */}
          <div className={styles.stageBar}>
            <div
              className={styles.pillNav}
              role="tablist"
              aria-label={`主なアプリ ${TOTAL} 本の切替`}
            >
              {WALL_APPS.map((app, index) => {
                const isSelected = index === activeIndex;
                const isMatched = matchedApps ? matchedApps.includes(app) : undefined;
                return (
                  <button
                    key={app.name}
                    ref={node => {
                      tabRefs.current[index] = node;
                    }}
                    id={`apps-tab-${index}`}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    aria-controls={panelId}
                    tabIndex={isSelected ? 0 : -1}
                    data-capability-match={isMatched}
                    className={`${styles.pillTab} press-effect`}
                    onClick={() => selectApp(index)}
                    onKeyDown={event => {
                      if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
                        event.preventDefault();
                        selectApp(index + 1, true);
                      } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
                        event.preventDefault();
                        selectApp(index - 1, true);
                      } else if (event.key === 'Home') {
                        event.preventDefault();
                        selectApp(0, true);
                      } else if (event.key === 'End') {
                        event.preventDefault();
                        selectApp(TOTAL - 1, true);
                      }
                    }}
                  >
                    <span>{app.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2 カラム展示グリッド：左＝作品概要＋コバルトピル／右＝透明度階層の数値スペック */}
          <div
            id={panelId}
            role="tabpanel"
            aria-labelledby={activeTabId}
            className={styles.stageGrid}
            data-app-tile={activeApp.name}
          >
            <div className={styles.storyColumn}>
              <div className={styles.badgePill} data-testid="app-meta">
                <span className={`capsule-badge ${styles.badgeTag}`}>
                  <PlatformIcon platform={activeApp.platform} />
                  <span>{PLATFORM_LABELS[activeApp.platform]}</span>
                </span>
                <span className={`${styles.badgeText} ink-tier-60`}>
                  {activeMeta.year} {activeMeta.sourceStatus ?? activeMeta.role}
                </span>
              </div>

              <h3 className={styles.workTitle}>
                <span className={`${styles.workTitleMain} ink-tier-100`}>{activeApp.name}</span>
                <span className={`${styles.workTitleSub} ink-tier-78`}>
                  {renderHighlightedTagline(activeApp.name, activeApp.tagline)}
                </span>
              </h3>

              <p className={`${styles.workDesc} ink-tier-60`}>{activeApp.description}</p>

              <div className={styles.actions}>
                <button
                  type="button"
                  className={`${styles.pillPrimary} press-effect`}
                  onClick={() => setPreviewApp(activeApp)}
                >
                  <Eye size={15} aria-hidden="true" />
                  <span>{activeApp.screenshotSrc ? '画面を表示' : 'アイコン・詳細を表示'}</span>
                </button>

                {activeApp.detailHref && (
                  <Link href={activeApp.detailHref} className={`${styles.pillSecondary} press-effect`}>
                    <span>こだわりを見る</span>
                    <ArrowUpRight size={14} aria-hidden="true" />
                  </Link>
                )}

                {activeApp.repositories[0] && (
                  <a
                    href={buildRepositoryUrl(siteConfig.githubUsername, activeApp.repositories[0].name)}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`${activeApp.repositories[0].name}を新しいタブで開く`}
                    className={`${styles.pillSecondary} press-effect`}
                  >
                    <GitHubIcon className={styles.linkIcon} />
                    <span>GitHub</span>
                    <ArrowUpRight size={13} aria-hidden="true" />
                  </a>
                )}
              </div>
            </div>

            <dl className={styles.specsColumn} aria-label={`${activeApp.name} の概要スペック`}>
              <div className={styles.specItem}>
                <dd className={styles.specValue}>{pad(activeIndex + 1)}/{pad(TOTAL)}</dd>
                <dt className={styles.specLabel}>Featured Index</dt>
              </div>
              <div className={styles.specItem}>
                <dd className={styles.specValue}>{activeMeta.year}</dd>
                <dt className={styles.specLabel}>{PLATFORM_LABELS[activeApp.platform]} Release</dt>
              </div>
              <div className={styles.specItem}>
                <dd className={styles.specValue}>
                  {activeApp.focusAreas ? `${activeApp.focusAreas.length}x` : `${activeApp.tags.length} Tech`}
                </dd>
                <dt className={styles.specLabel}>
                  {activeApp.focusAreas ? 'UI Focus Points' : activeApp.tags.slice(0, 2).join(' / ')}
                </dt>
              </div>
            </dl>
          </div>
        </div>

        {/* そのほかの 11 本：同じ極細格子トーンの静かなテキスト目録 */}
        <div className={styles.others} data-testid="other-apps-list">
          <div className={styles.othersHeader}>
            <h3 className={styles.othersTitle}>そのほかの {OTHER_APPS.length} 本</h3>
            {FEATURES.cornerMarks ? (
              <DotPillLink href={OTHER_APPS_PATH} size="sm" icon={<ArrowUpRight size={14} aria-hidden="true" />}>
                一覧ページを見る
              </DotPillLink>
            ) : (
              <Link href={OTHER_APPS_PATH} className={styles.othersMore}>
                <span>一覧ページを見る</span>
                <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
            )}
          </div>
          <ul className={styles.othersList}>
            {OTHER_APPS.map(app => {
              const repository = app.repositories[0];
              const isPublic = repository && PUBLIC_REPOSITORY_NAMES.includes(repository.name);
              return (
                <li key={app.name} className={styles.othersItem}>
                  <span className={styles.othersName}>{app.name}</span>
                  <span className={styles.othersPlatform}>{PLATFORM_LABELS[app.platform]}</span>
                  <span className={styles.othersYear}>{app.year}</span>
                  <span className={styles.othersTagline}>{app.tagline}</span>
                  {isPublic && (
                    <a
                      href={buildRepositoryUrl(siteConfig.githubUsername, repository.name)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={styles.othersLink}
                      aria-label={`${app.name}のソースコードを GitHub で開く`}
                    >
                      <GitHubIcon className={styles.othersIcon} />
                      <span>GitHub</span>
                    </a>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      <WorkPreviewDialog
        open={Boolean(previewApp)}
        title={previewApp?.name ?? ''}
        subtitle={
          previewApp
            ? `${PLATFORM_LABELS[previewApp.platform]}  ${previewApp.year}`
            : undefined
        }
        onClose={() => setPreviewApp(null)}
      >
        {previewApp && <AppVisualPanel key={previewApp.name} app={previewApp} />}
      </WorkPreviewDialog>
    </section>
  );
}
