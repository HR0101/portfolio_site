"use client";

import { useCallback, useState, type ReactNode } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { GitHubIcon } from '../components/icons/GitHubIcon';
import { SectionHeading } from '../components/SectionHeading';
import { SurfaceCard } from '../components/SurfaceCard';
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
import { FomuraScene } from './appScenes/FomuraScene';
import { QuickMemoScene } from './appScenes/QuickMemoScene';
import { SubghostScene } from './appScenes/SubghostScene';
import styles from './Projects.module.css';

// 18 本のアプリを，この章で 1 回ずつ見せる．Subghost・Fomura・QuickMemo は動く場面をそのまま置き，
// 残りの主な 4 本は正方形の一覧（押すと実際の画面のダイアログ），そのほかの 11 本は文字の目録にする．

const TOTAL = WALL_APPS.length;

interface AppCover {
  appName: string;
  // 地の色（Projects.module.css の [data-cover]）
  id: string;
  src: string;
  width: number;
  height: number;
  // 画像の置き方．stand＝地の上に端末を立てる，desk＝右下へはみ出して置く，fill＝枠いっぱいに寄る
  fit: 'stand' | 'desk' | 'fill';
  caption: string;
  // 見本であることの断り
  note?: string;
}

// 一覧の画像（Hero で使っている画面とは別のもの）．並びは apps.ts の WALL_ORDER にそろえる．
// 見本の並びで撮った画面は，説明にもそう書く
const APP_COVERS: readonly AppCover[] = [
  { appName: 'BusTimeApp', id: 'bustimeapp', src: '/projects/bustimeapp-screens/sunset.webp', width: 840, height: 1827, fit: 'stand', caption: '夕方のホーム画面' },
  { appName: 'Ark Server × VideoPlayer', id: 'arkserver', src: '/projects/arkserver-screens/library.webp', width: 840, height: 525, fit: 'fill', caption: 'Mac の動画ライブラリ' },
  { appName: 'Tsumugi', id: 'tsumugi', src: '/projects/tsumugi-screens/item-summary.webp', width: 840, height: 1827, fit: 'stand', caption: '保存した記事の要約' },
  { appName: 'TeleDeck', id: 'teledeck', src: '/projects/teledeck-screens/panel.webp', width: 1280, height: 883, fit: 'desk', caption: 'Mac を操作するボタン', note: '並びは見本' },
];

function findApp(name: string): SwiftApp {
  const app = WALL_APPS.find(item => item.name === name);
  if (!app) throw new Error(`${name} が apps.ts にありません`);
  return app;
}

const SUBGHOST = findApp('Subghost');
const FOMURA = findApp('Fomura');
const QUICKMEMO = findApp('QuickMemo');

const AppVisualPanel = dynamic(() => import('./AppVisualPanel'), {
  loading: () => <p role="status" className="p-6 text-sm">画面を読み込んでいます…</p>,
});

// 場面の中に置く説明．文章は apps.ts の tagline と summary だけを使う
function WorkStory({ app }: { app: SwiftApp }) {
  const repository = app.repositories[0];
  return (
    <div className={styles.story}>
      <h3 id={`work-${app.scene}`}>{app.name}</h3>
      <p className={styles.storyTagline}>{app.tagline}</p>
      <p className={styles.storySummary}>{app.summary}</p>
      <div className={styles.storyLinks}>
        {app.detailHref && (
          <Link href={app.detailHref} className="quiet-link press-effect" aria-label={`${app.name}を詳しく見る`}>詳しく見る</Link>
        )}
        <a
          href={buildRepositoryUrl(siteConfig.githubUsername, repository.name)}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${app.name}の GitHub を新しいタブで開く`}
          className="press-effect"
        >
          <GitHubIcon className="h-3.5 w-3.5 shrink-0" />
          GitHub
          <ArrowUpRight size={13} aria-hidden="true" />
        </a>
      </div>
    </div>
  );
}

// 作品の色の帯．画面の幅いっぱいに敷き，中身は見出しと同じ幅にそろえる（色は home.css の [data-scene]）
function WorkStage({ app, children }: { app: SwiftApp; children: ReactNode }) {
  return (
    <article className={styles.stage} data-scene={app.scene} data-work={app.name} aria-labelledby={`work-${app.scene}`}>
      <div className={styles.stageInner}>{children}</div>
    </article>
  );
}

export function Projects() {
  // 閉じる動きのあいだも中身を残すため，開閉と表示中のアプリを分けて持つ
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [previewApp, setPreviewApp] = useState<SwiftApp | null>(null);

  const openPreview = (app: SwiftApp) => {
    setPreviewApp(app);
    setIsPreviewOpen(true);
  };
  const closePreview = useCallback(() => setIsPreviewOpen(false), []);
  // 閉じ終わったら中身を外し，録画や再現の動きを裏で続けさせない
  const clearPreview = useCallback(() => setPreviewApp(null), []);

  return (
    <section id="projects" data-testid="projects-section" className={styles.section}>
      <div className="max-w-[1120px] mx-auto px-6">
        <SurfaceCard variant="float" className={styles.headerCard}>
          <SectionHeading
            title="つくったアプリ"
            count={SWIFT_APPS.length}
            size="display"
            align="start"
            description={`Swift でつくったアプリから，主な ${TOTAL} 本を紹介します．`}
          />
        </SurfaceCard>

      </div>

      {/* 動きで見せる 3 本．暗い面・明るい面・暗い面の順に並べ，背景の代わりに作品の色で場面を変える */}
      <div className={styles.stages} data-testid="work-stages">
        <WorkStage app={SUBGHOST}>
          <SubghostScene><WorkStory app={SUBGHOST} /></SubghostScene>
        </WorkStage>
        <WorkStage app={FOMURA}>
          <FomuraScene poster={FOMURA.screenshotSrc ?? ''} posterAlt={FOMURA.screenshotAlt ?? ''}><WorkStory app={FOMURA} /></FomuraScene>
        </WorkStage>
        <WorkStage app={QUICKMEMO}>
          <QuickMemoScene><WorkStory app={QUICKMEMO} /></QuickMemoScene>
        </WorkStage>
      </div>

      <div className="max-w-[1120px] mx-auto px-6">
        {/* 残りの 4 本は正方形の一覧．押すと，実際の画面をダイアログで見せる */}
        <ul className={styles.covers} data-testid="apps-covers" aria-label="ほかの主なアプリ">
          {APP_COVERS.map(cover => {
            const [name, companion] = cover.appName.split(' × ');
            return (
              <li key={cover.appName}>
                <button
                  type="button"
                  className={styles.cover}
                  aria-haspopup="dialog"
                  onClick={() => openPreview(findApp(cover.appName))}
                >
                  <span className={styles.coverArt} data-cover={cover.id} data-fit={cover.fit}>
                    <img src={cover.src} alt="" width={cover.width} height={cover.height} loading="lazy" decoding="async" />
                  </span>
                  <span className={styles.coverName}>{name}{companion && <span className={styles.companion}> × {companion}</span>}</span>
                  <span className={styles.coverCaption}>
                    {cover.caption}
                    {cover.note && <span className={styles.coverNote}>{`（${cover.note}）`}</span>}
                  </span>
                  <span className="sr-only">の画面を見る</span>
                </button>
              </li>
            );
          })}
        </ul>

        {/* そのほかの 11 本：同じ極細格子トーンの静かなテキスト目録 */}
        <SurfaceCard variant="float" className={styles.others} data-testid="other-apps-list">
          <div className={styles.othersHeader}>
            <h3 className={styles.othersTitle}>そのほかの {OTHER_APPS.length} 本</h3>
            <Link href={OTHER_APPS_PATH} className={styles.othersMore}>
              一覧ページを見る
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
