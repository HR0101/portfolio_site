'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { ArrowUpRight, ChevronDown } from 'lucide-react';
import { GitHubIcon } from '../components/icons/GitHubIcon';
import { WorkPreviewDialog } from '../components/WorkPreviewDialog';
import { siteConfig } from '../config/site';
import { buildRepositoryUrl, OTHER_APPS, OTHER_APPS_PATH, PLATFORM_LABELS, WALL_APPS, type SwiftApp } from '../data/apps';
import { PUBLIC_REPOSITORY_NAMES } from '../data/publicRepos';
import { ALL_WORKS, GAMES_PATH, type Work } from '../data/works';
import styles from './Works.module.css';

// つくった作品の一覧．左で選ぶと，右に画面と説明が出る（狭い画面では，選んだ行の下に開く）．
// 説明とリンクは 21 本とも最初の HTML に入れておき，選んだ 1 本だけを見せる

type FilterId = 'all' | 'ios' | 'macos' | 'web' | 'game';

interface Screen {
  src: string;
  width: number;
  height: number;
  // 画像の置き方．stand＝地の上に端末を立てる，desk＝右下へはみ出して置く，card＝窓を中央に置く，fill＝枠いっぱい，icon＝アイコン
  fit: 'stand' | 'desk' | 'card' | 'fill' | 'icon';
  ground: string;
  alt: string;
}

interface CatalogItem {
  id: string;
  name: string;
  tagline: string;
  text: string;
  meta: string;
  year: string;
  kinds: readonly FilterId[];
  iconSrc?: string;
  app?: SwiftApp;
  work?: Work;
  screen?: Screen;
}

const FILTERS: readonly { id: FilterId; label: string }[] = [
  { id: 'all', label: 'すべて' },
  { id: 'ios', label: 'iPhone・iPad' },
  { id: 'macos', label: 'Mac' },
  { id: 'web', label: 'Web' },
  { id: 'game', label: 'ゲーム' },
];

const PHONE = { width: 840, height: 1827, fit: 'stand' } as const;
// 右に出す実画面．見本で撮った画面は，説明（alt）にもそう書く
const APP_SCREENS: Record<string, Screen> = {
  Subghost: { src: '/projects/subghost.webp', width: 512, height: 512, fit: 'icon', ground: '#08080f', alt: 'Subghost のアイコン．ドット絵の幽霊' },
  QuickMemo: { src: '/projects/quickmemo-screens/sent.webp', width: 840, height: 400, fit: 'card', ground: '#1f2630', alt: 'QuickMemo で，メモの指示をターミナルへ送ったあとの画面（文章は見本）' },
  BusTimeApp: { ...PHONE, src: '/projects/bustimeapp-screens/sunset.webp', ground: '#f2c6a0', alt: 'BusTimeApp の夕方のホーム画面' },
  Fomura: { ...PHONE, src: '/projects/fomura-screens/live.webp', ground: '#cfe6d6', alt: 'Fomura がスクワットの回数とスコアを出している画面（骨格は見本）' },
  'Ark Server × VideoPlayer': { src: '/projects/arkserver-screens/library.webp', width: 840, height: 525, fit: 'fill', ground: '#0a131c', alt: 'Ark Server の Mac の動画ライブラリ（映像は撮影用の合成）' },
  TeleDeck: { src: '/projects/teledeck-screens/panel.webp', width: 1280, height: 883, fit: 'desk', ground: '#b7a5ea', alt: 'TeleDeck の，Mac を操作するボタンの画面（並びは見本）' },
  Tsumugi: { ...PHONE, src: '/projects/tsumugi-screens/item-diagnosis.webp', ground: '#e9dfcc', alt: 'Tsumugi が記事の信頼度と鮮度を診断した画面' },
};
// 「画面をもっと見る」のダイアログに場面があるアプリ
const DIALOG_APPS: readonly string[] = ['BusTimeApp', 'Ark Server × VideoPlayer', 'TeleDeck', 'Tsumugi'];

const fromApp = (app: SwiftApp): CatalogItem => ({
  id: app.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
  name: app.name,
  tagline: app.tagline,
  text: app.summary ?? app.description,
  meta: PLATFORM_LABELS[app.platform],
  year: app.year,
  kinds: app.platform === 'both' ? ['ios', 'macos'] : [app.platform],
  iconSrc: app.imageSrc,
  app,
  screen: APP_SCREENS[app.name],
});

const fromWork = (work: Work): CatalogItem => ({
  id: work.id,
  name: work.name,
  tagline: work.tagline,
  text: work.description,
  meta: work.kind === 'game' ? 'ブラウザゲーム' : 'Web サービス',
  year: work.year,
  kinds: [work.kind],
  iconSrc: work.iconSrc,
  work,
  screen: {
    src: work.screenshotSrc,
    width: 840,
    height: Math.round(840 / work.screenshotAspect),
    fit: work.screenshotAspect < 1 ? 'stand' : 'fill',
    ground: work.accent,
    alt: work.screenshotAlt,
  },
});

// 画面のある 10 本を先に，そのほかの 11 本を後に並べる
const MAIN_ITEMS = [...WALL_APPS.map(fromApp), ...ALL_WORKS.map(fromWork)];
const CATALOG: readonly CatalogItem[] = [...MAIN_ITEMS, ...OTHER_APPS.map(fromApp)];

// 左右に並べる幅（Works.module.css の区切りとそろえる）
const WIDE_QUERY = '(min-width: 1024px)';

const AppVisualPanel = dynamic(() => import('./AppVisualPanel'), {
  loading: () => <p role="status" className="p-6 text-sm">画面を読み込んでいます…</p>,
});

function RowIcon({ item }: { item: CatalogItem }) {
  const Glyph = item.app?.icon;
  return (
    <span className={styles.icon} aria-hidden="true">
      {item.iconSrc
        ? <img src={item.iconSrc} alt="" width={44} height={44} loading="lazy" decoding="async" />
        : Glyph && <Glyph size={24} strokeWidth={1.5} />}
    </span>
  );
}

function ItemLinks({ item, onPreview }: { item: CatalogItem; onPreview: (app: SwiftApp) => void }) {
  const { app, work } = item;
  const detailHref = app?.detailHref ?? work?.detailHref;
  const repositories = (app?.repositories ?? (work?.repository ? [{ name: work.repository }] : []))
    .filter(repository => PUBLIC_REPOSITORY_NAMES.includes(repository.name));
  return (
    <div className={styles.links}>
      {detailHref && <Link href={detailHref} className="home-link" aria-label={`${item.name}を詳しく見る`}>詳しく見る</Link>}
      {app && DIALOG_APPS.includes(app.name) && (
        <button type="button" className="home-link" aria-haspopup="dialog" aria-label={`${app.name}の画面をもっと見る`} onClick={() => onPreview(app)}>
          画面をもっと見る
        </button>
      )}
      {work && (
        <a href={work.url} className="home-link" target="_blank" rel="noopener noreferrer">
          {work.host}<ArrowUpRight size={14} aria-hidden="true" />
        </a>
      )}
      {app?.appStoreUrl && (
        <a href={app.appStoreUrl} className="home-link" target="_blank" rel="noopener noreferrer">
          App Store<ArrowUpRight size={14} aria-hidden="true" />
        </a>
      )}
      {repositories.map(repository => (
        <a
          key={repository.name}
          href={buildRepositoryUrl(siteConfig.githubUsername, repository.name)}
          className="home-link"
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${repository.name} のソースコードを GitHub で開く`}
        >
          <GitHubIcon className="h-4 w-4" />
          {repositories.length > 1 ? repository.name : 'GitHub'}
        </a>
      ))}
    </div>
  );
}

export function Works() {
  const [filter, setFilter] = useState<FilterId>('all');
  const [showsAll, setShowsAll] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(CATALOG[0].id);
  // 閉じる動きのあいだも中身を残すため，開閉と表示中のアプリを分けて持つ
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [previewApp, setPreviewApp] = useState<SwiftApp | null>(null);
  const listRef = useRef<HTMLUListElement>(null);
  // 押した行が，上の行の開閉で動かないように覚えておく位置
  const anchorRef = useRef<{ id: string; top: number } | null>(null);

  const isVisible = (item: CatalogItem, index: number) => (
    filter === 'all' ? showsAll || index < MAIN_ITEMS.length : item.kinds.includes(filter)
  );
  const visibleItems = CATALOG.filter(isVisible);

  // 左右に並ぶ幅では，右の欄を空にしない
  useEffect(() => {
    const wide = window.matchMedia(WIDE_QUERY);
    const fill = () => {
      if (wide.matches) setSelectedId(current => current ?? CATALOG[0].id);
    };
    wide.addEventListener('change', fill);
    return () => wide.removeEventListener('change', fill);
  }, []);

  useLayoutEffect(() => {
    const anchor = anchorRef.current;
    anchorRef.current = null;
    if (!anchor) return;
    const row = document.getElementById(`work-row-${anchor.id}`);
    if (row) window.scrollBy({ top: row.getBoundingClientRect().top - anchor.top, behavior: 'instant' });
  }, [selectedId]);

  const select = (id: string, row: HTMLElement) => {
    const isWide = window.matchMedia(WIDE_QUERY).matches;
    if (!isWide) anchorRef.current = { id, top: row.getBoundingClientRect().top };
    setSelectedId(current => (current === id && !isWide ? null : id));
  };
  const changeFilter = (next: FilterId) => {
    setFilter(next);
    const candidates = next === 'all' ? CATALOG : CATALOG.filter(item => item.kinds.includes(next));
    const stays = candidates.some(item => item.id === selectedId);
    // 「すべて」へ戻したとき，選んでいるものが隠れている後半なら，後半も開いておく
    if (next === 'all' && stays && !MAIN_ITEMS.some(item => item.id === selectedId)) setShowsAll(true);
    if (!stays) setSelectedId(candidates[0].id);
  };
  const showRest = () => {
    setShowsAll(true);
    const firstHidden = CATALOG[MAIN_ITEMS.length];
    requestAnimationFrame(() => document.getElementById(`work-row-${firstHidden.id}`)?.focus({ preventScroll: true }));
  };

  const openPreview = useCallback((app: SwiftApp) => {
    setPreviewApp(app);
    setIsPreviewOpen(true);
  }, []);
  const closePreview = useCallback(() => setIsPreviewOpen(false), []);
  // 閉じ終わったら中身を外し，録画や再現の動きを裏で続けさせない
  const clearPreview = useCallback(() => setPreviewApp(null), []);

  const hasMore = filter === 'all' && !showsAll;

  return (
    <section id="works" data-testid="works-section" data-scroll-actor data-tone="soft" className="home-section">
      {/* 紹介ページの「アプリ一覧」から戻る先（#projects）も，この一覧にする */}
      <div id="projects" className={`home-inner ${styles.inner}`}>
        <div className={styles.head}>
          <h2 className="home-heading">作品一覧</h2>
          <div className={styles.filterScroll}>
            <div className={`home-segments ${styles.filters}`} role="group" aria-label="作品を種類で絞り込む">
              {FILTERS.map(item => (
                <button key={item.id} type="button" aria-pressed={filter === item.id} onClick={() => changeFilter(item.id)}>{item.label}</button>
              ))}
            </div>
          </div>
        </div>

        <ul ref={listRef} className={styles.list} data-testid="works-list" style={{ '--rows': visibleItems.length + Number(hasMore) } as CSSProperties}>
          {CATALOG.map((item, index) => {
            const isSelected = item.id === selectedId;
            return (
              <li key={item.id} hidden={!isVisible(item, index)} data-work-id={item.id}>
                <button
                  type="button"
                  id={`work-row-${item.id}`}
                  className={styles.row}
                  aria-expanded={isSelected}
                  aria-controls={`work-panel-${item.id}`}
                  onClick={event => select(item.id, event.currentTarget)}
                >
                  <RowIcon item={item} />
                  <span className={styles.rowText}>
                    <span className={styles.name}>{item.name}</span>
                    <span className={styles.tagline}>{item.tagline}</span>
                  </span>
                  <span className={styles.year}>{item.year}</span>
                  <ChevronDown size={18} className={styles.chevron} aria-hidden="true" />
                </button>
                <div id={`work-panel-${item.id}`} className={styles.panel} hidden={!isSelected}>
                  {item.screen && (
                    <span className={styles.screen} data-fit={item.screen.fit} style={{ background: item.screen.ground }}>
                      <img src={item.screen.src} alt={item.screen.alt} width={item.screen.width} height={item.screen.height} loading="lazy" decoding="async" />
                    </span>
                  )}
                  <h3 className={styles.panelName}>{item.name}</h3>
                  <p className={styles.meta}>{item.meta}</p>
                  <p className={styles.text}>{item.text}</p>
                  {item.work?.notice && <p className={styles.meta}>{item.work.notice}</p>}
                  <ItemLinks item={item} onPreview={openPreview} />
                </div>
              </li>
            );
          })}
          <li hidden={!hasMore}>
            <button type="button" className={styles.more} onClick={showRest}>ほかの {OTHER_APPS.length} 本も表示</button>
          </li>
        </ul>

        <p className={styles.pages}>
          <Link href={OTHER_APPS_PATH} className="home-link">そのほかのアプリのページ</Link>
          <Link href={GAMES_PATH} className="home-link">ブラウザゲームのページ</Link>
        </p>
      </div>

      <WorkPreviewDialog
        open={isPreviewOpen}
        title={previewApp?.name ?? ''}
        subtitle={previewApp ? `${PLATFORM_LABELS[previewApp.platform]}  ${previewApp.year}` : undefined}
        scene={previewApp?.scene}
        onClose={closePreview}
        onExited={clearPreview}
      >
        {previewApp && <AppVisualPanel key={previewApp.name} app={previewApp} />}
      </WorkPreviewDialog>
    </section>
  );
}
