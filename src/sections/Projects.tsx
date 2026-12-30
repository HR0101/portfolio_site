"use client";

import { useCallback, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, ArrowUpRight, Eye } from 'lucide-react';
import { GitHubIcon } from '../components/icons/GitHubIcon';
import { SectionHeading } from '../components/SectionHeading';
import { SurfaceCard } from '../components/SurfaceCard';
import { TabUnderline } from '../components/TabUnderline';
import { WorkPreviewDialog } from '../components/WorkPreviewDialog';
import { siteConfig } from '../config/site';
import {
  buildRepositoryUrl,
  OTHER_APPS,
  OTHER_APPS_PATH,
  PLATFORM_LABELS,
  SWIFT_APPS,
  WALL_APPS,
  type SwiftApp,
} from '../data/apps';
import { PUBLIC_REPOSITORY_NAMES } from '../data/publicRepos';
import type { Capability } from '../data/capabilities';
import { getAppMeta } from '../lib/appMeta';
import { findAppsByCapability } from '../lib/capabilities';
import { isMotionPaused } from '../lib/motionPreference';
import { CapabilityIndex } from './CapabilityIndex';
import details from './WorkDetails.module.css';
import styles from './Projects.module.css';

// タブの文字から下線までの距離（px）
const TAB_UNDERLINE_GAP = 2;

// 夜の路面に，つくったアプリの実画面を横に並べて立てる．画面を押すと，下の紹介がそのアプリに切り替わる．
// 見どころの拡大や分解は，これまでどおり「画面を表示」の <dialog> で見せる．

const TOTAL = WALL_APPS.length;

interface LineupScreen {
  appName: string;
  src: string;
  width: number;
  height: number;
  device: 'phone' | 'mac' | 'ipad';
  caption: string;
}

// 横に並べる実画面（Hero で使っている画面とは別のもの．Subghost は実画面がないので並べない）．
// 見本の骨格・見本の並び・見本の文章で撮った画面は，説明にもそう書く
const LINEUP_SCREENS: readonly LineupScreen[] = [
  { appName: 'BusTimeApp', src: '/projects/bustimeapp-screens/live-lockscreen.webp', width: 840, height: 1826, device: 'phone', caption: 'ロック画面に出る次のバス' },
  { appName: 'Ark Server × VideoPlayer', src: '/projects/arkserver-screens/library.webp', width: 840, height: 525, device: 'mac', caption: 'Mac の動画ライブラリ' },
  { appName: 'Tsumugi', src: '/projects/tsumugi-screens/item-summary.webp', width: 840, height: 1827, device: 'phone', caption: '保存した記事の要約' },
  { appName: 'QuickMemo', src: '/projects/quickmemo-screens/lineup.webp', width: 840, height: 524, device: 'mac', caption: 'タブに付くメモ（文章は見本）' },
  { appName: 'Fomura', src: '/projects/fomura-screens/live.webp', width: 840, height: 1827, device: 'phone', caption: 'フォームの採点（骨格は見本）' },
  { appName: 'BusTimeApp', src: '/projects/bustimeapp-screens/sunset.webp', width: 840, height: 1826, device: 'phone', caption: '夕方のホーム画面' },
  { appName: 'TeleDeck', src: '/projects/teledeck-screens/panel.webp', width: 1280, height: 883, device: 'ipad', caption: 'Mac を操作するボタン（並びは見本）' },
  { appName: 'Ark Server × VideoPlayer', src: '/projects/arkserver-screens/ios-home.webp', width: 840, height: 1826, device: 'phone', caption: 'iPhone の動画一覧' },
];

// ボタン 1 回で横へ送る量（見えている幅に対する割合）
const LINEUP_STEP_RATIO = 0.7;

function getScrollBehavior(): ScrollBehavior {
  return matchMedia('(prefers-reduced-motion: reduce)').matches || isMotionPaused() ? 'instant' : 'smooth';
}

const AppVisualPanel = dynamic(() => import('./AppVisualPanel'), {
  loading: () => <p role="status" className="p-6 text-sm">画面を読み込んでいます…</p>,
});

export function Projects() {
  const [activeIndex, setActiveIndex] = useState(0);
  // 閉じる動きのあいだも中身を残すため，開閉と表示中のアプリを分けて持つ
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [previewApp, setPreviewApp] = useState<SwiftApp | null>(null);
  const [capability, setCapability] = useState<Capability | null>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const stageRef = useRef<HTMLDivElement>(null);
  const lineupRef = useRef<HTMLUListElement>(null);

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

  const showApp = useCallback((app: SwiftApp | undefined) => {
    const index = app ? WALL_APPS.indexOf(app) : -1;
    if (index < 0) return;
    setActiveIndex(index);
    stageRef.current?.scrollIntoView({
      block: 'nearest',
      behavior: getScrollBehavior(),
    });
  }, []);

  const scrollLineup = useCallback((direction: -1 | 1) => {
    const lineup = lineupRef.current;
    lineup?.scrollBy({ left: direction * lineup.clientWidth * LINEUP_STEP_RATIO, behavior: getScrollBehavior() });
  }, []);

  const openPreview = (app: SwiftApp) => {
    setPreviewApp(app);
    setIsPreviewOpen(true);
  };
  const closePreview = useCallback(() => setIsPreviewOpen(false), []);
  // 閉じ終わったら中身を外し，録画や再現の動きを裏で続けさせない
  const clearPreview = useCallback(() => setPreviewApp(null), []);

  const panelId = 'apps-showcase-panel';
  const activeTabId = `apps-tab-${activeIndex}`;

  return (
    <section id="projects" data-puddle-scene="night" data-testid="projects-section" className={styles.section}>
      <div className="max-w-[1120px] mx-auto px-6">
        <SurfaceCard variant="float" className={styles.headerCard}>
          <SectionHeading
            label="01. Apps"
            title="つくったアプリ"
            count={SWIFT_APPS.length}
            size="display"
            align="start"
            description={`Swift でつくったアプリから，主な ${TOTAL} 本を紹介します．`}
          />
          <div className={styles.lineupControls}>
            <button type="button" className="press-effect" aria-label="前の画面へ" aria-controls="apps-lineup" onClick={() => scrollLineup(-1)}>
              <ArrowLeft size={18} aria-hidden="true" />
            </button>
            <button type="button" className="press-effect" aria-label="次の画面へ" aria-controls="apps-lineup" onClick={() => scrollLineup(1)}>
              <ArrowRight size={18} aria-hidden="true" />
            </button>
          </div>
        </SurfaceCard>
      </div>

      {/* 横に並ぶ実画面．画面の幅いっぱいに流し，はみ出した分は横へスクロールする */}
      <div className={styles.lineupStage}>
        {/* 作品名が通る帯．この後ろでは，路面のネオンの映り込みを弱める（PuddleBackdrop が場所を読む） */}
        <span className={styles.lineupTextBand} data-puddle-text aria-hidden="true" />
        <ul ref={lineupRef} id="apps-lineup" className={styles.lineup} data-testid="apps-lineup" aria-label="アプリの実画面">
          {LINEUP_SCREENS.map(screen => (
            <li key={screen.src} className={styles.lineupItem} data-device={screen.device}>
              <button
                type="button"
                className={styles.lineupButton}
                onClick={() => showApp(WALL_APPS.find(app => app.name === screen.appName))}
              >
                <span className={styles.lineupCaption}>
                  <span className={styles.lineupName}>{screen.appName}</span>
                  <span>{screen.caption}</span>
                </span>
                <img
                  src={screen.src}
                  alt=""
                  width={screen.width}
                  height={screen.height}
                  loading="lazy"
                  decoding="async"
                  className={styles.lineupShot}
                />
                <span className="sr-only">の紹介を見る</span>
              </button>
            </li>
          ))}
        </ul>
      </div>

      <div className="max-w-[1120px] mx-auto px-6">
        <SurfaceCard variant="float">
          <div className={styles.browseTools}>
            <CapabilityIndex
              mode="list"
              activeId={capability?.id ?? null}
              onChange={setCapability}
              onSelectApp={showApp}
            />
          </div>
        </SurfaceCard>

        <div ref={stageRef} id="apps-wall" data-testid="apps-wall" className={`${styles.stage} glass-dense glass-drops`}>

          {/* 上部のアプリ切替 */}
          <div className={styles.stageBar}>
            <div
              className={styles.pillNav}
              role="tablist"
              aria-label={`主なアプリ ${TOTAL} 本の切替`}
            >
              <TabUnderline activeKey={activeIndex} gap={TAB_UNDERLINE_GAP} />
              {WALL_APPS.map((app, index) => {
                const [name, companion] = app.name.split(' × ');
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
                    aria-label={app.name}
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
                    <span>{name}{companion && <span className={styles.companion}> × {companion}</span>}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 概要とプレビューへのリンク，開発情報 */}
          <div
            id={panelId}
            role="tabpanel"
            aria-labelledby={activeTabId}
            className={details.stageGrid}
            data-app-tile={activeApp.name}
          >
            <div className={details.storyColumn}>
              <p className={details.meta} data-testid="app-meta">
                {activeMeta.role}{activeMeta.sourceStatus && ` · ${activeMeta.sourceStatus}`}
              </p>
              <h3 className={details.workTitle}>
                <span className={`${details.workTitleMain} ink-tier-100`}>{activeApp.name}</span>
                <span className={`${details.workTitleSub} ink-tier-78`}>
                  {activeApp.tagline}
                </span>
              </h3>

              <p className={`${details.workDesc} ink-tier-60`}>{activeApp.summary ?? activeApp.description}</p>

              <div className={details.actions}>
                <button
                  type="button"
                  className={`${details.pillPrimary} press-effect`}
                  onClick={() => openPreview(activeApp)}
                >
                  <Eye size={15} aria-hidden="true" />
                  <span>{activeApp.screenshotSrc ? '画面を表示' : '概要を表示'}</span>
                </button>

                {activeApp.detailHref && (
                  <Link href={activeApp.detailHref} className="press-effect">
                    <span>詳しく見る</span>
                    <ArrowRight size={14} aria-hidden="true" />
                  </Link>
                )}

                {activeApp.repositories[0] && (
                  <a
                    href={buildRepositoryUrl(siteConfig.githubUsername, activeApp.repositories[0].name)}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`${activeApp.repositories[0].name}を新しいタブで開く`}
                    className="press-effect"
                  >
                    <GitHubIcon className="h-3.5 w-3.5 shrink-0" />
                    <span>GitHub</span>
                    <ArrowUpRight size={13} aria-hidden="true" />
                  </a>
                )}
              </div>
            </div>

            <dl className={details.facts} aria-label={`${activeApp.name} の開発情報`}>
              <div><dt>対応 OS</dt><dd>{PLATFORM_LABELS[activeApp.platform]}</dd></div>
              <div><dt>開発年</dt><dd>{activeMeta.year}</dd></div>
              <div className={details.stack}>
                <dt>主な技術</dt>
                <dd>{activeApp.tags.map(tag => <span key={tag}>{tag}</span>)}</dd>
              </div>
            </dl>
          </div>
        </div>

        {/* そのほかの 11 本：同じ極細格子トーンの静かなテキスト目録 */}
        <SurfaceCard variant="float" className={styles.others} data-testid="other-apps-list">
          <div className={styles.othersHeader}>
            <h3 className={styles.othersTitle}>そのほかの {OTHER_APPS.length} 本</h3>
            <Link href={OTHER_APPS_PATH} className={styles.othersMore}>
              一覧ページを見る
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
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
        </SurfaceCard>
      </div>

      <WorkPreviewDialog
        open={isPreviewOpen}
        title={previewApp?.name ?? ''}
        subtitle={
          previewApp
            ? `${PLATFORM_LABELS[previewApp.platform]}  ${previewApp.year}`
            : undefined
        }
        scene={previewApp?.scene}
        onClose={closePreview}
        onExited={clearPreview}
      >
        {previewApp && <AppVisualPanel key={previewApp.name} app={previewApp} />}
      </WorkPreviewDialog>
    </section>
  );
}
