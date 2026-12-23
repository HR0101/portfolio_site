"use client";

import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight, Eye } from 'lucide-react';
import { GitHubIcon } from '../components/icons/GitHubIcon';
import { siteConfig } from '../config/site';
import { buildRepositoryUrl } from '../data/apps';
import { SectionHeading } from '../components/SectionHeading';
import { SurfaceCard } from '../components/SurfaceCard';
import { Reveal } from '../components/Reveal';
import { WorkLinks } from '../components/WorkLinks';
import { WorkPreviewDialog } from '../components/WorkPreviewDialog';
import details from './WorkDetails.module.css';
import styles from './Works.module.css';
import { GAME_WORKS, GAMES_PATH, WEB_WORKS, type Work } from '../data/works';

function BrowserFrame({ work }: { work: Work }) {
  return (
    <figure className={`works-browser ${styles.browser}`}>
      <div className="works-browser-bar" aria-hidden="true">
        <span />
        <span />
        <span />
        <p>{work.host}</p>
      </div>
      <div className={styles.screenWrap}>
        <img
          className={styles.screenMedia}
          src={work.screenshotSrc}
          alt={work.screenshotAlt}
          width={Math.round(work.screenshotAspect * 1000)}
          height={1000}
          loading="lazy"
          decoding="async"
        />
      </div>
    </figure>
  );
}

const EKIHUB_SPECS = [
  { value: '全国 約8,200駅', label: '対象エリア' },
  { value: '4言語', label: '対応言語' },
  { value: 'URL・QR コード', label: '候補駅の共有' },
] as const;

export function Works() {
  const ekihub = WEB_WORKS[0];
  const [previewOpen, setPreviewOpen] = useState(false);

  return (
    <section id="works" data-testid="works-section" className="scroll-mt-16">
      <div className="max-w-[1120px] mx-auto px-6">
        <div className={styles.routeOpening}>
          <SurfaceCard variant="float" className={styles.headingCard}>
            <SectionHeading
              label="02. Web Services"
              title="Web サービス"
              size="display"
              description="待ち合わせの場所を，全員の移動時間から考えました．"
            />
          </SurfaceCard>
        </div>

        <div className={`${styles.stage} glass-dense glass-drops`}>
          <div className={details.stageGrid}>
            <div className={details.storyColumn}>
              <p className={details.meta}>
                {ekihub.year} · <a href={ekihub.url} target="_blank" rel="noopener noreferrer">
                  {ekihub.host} <ArrowUpRight size={14} aria-hidden="true" />
                  <span className="sr-only">（新しいタブで開きます）</span>
                </a>
              </p>
              <h3 className={details.workTitle}>
                <span className={`${details.workTitleMain} ink-tier-100`}>{ekihub.name}</span>
                <span className={`${details.workTitleSub} ink-tier-78`}>
                  {ekihub.tagline}
                </span>
              </h3>

              <p className={`${details.workDesc} ink-tier-60`}>
                出発駅を入力すると，一人ひとりの電車での移動時間を比べて集合駅を提案します．候補ごとに運賃の目安や周辺のスポットも確認できます．
              </p>

              <div className={details.actions}>
                <button
                  type="button"
                  className={`${details.pillPrimary} press-effect`}
                  onClick={() => setPreviewOpen(true)}
                >
                  <Eye size={15} aria-hidden="true" />
                  <span>画面を表示</span>
                </button>
                {ekihub.detailHref && (
                  <Link href={ekihub.detailHref}>
                    詳しく見る <ArrowRight size={14} aria-hidden="true" />
                  </Link>
                )}
                {ekihub.repository && (
                  <a href={buildRepositoryUrl(siteConfig.githubUsername, ekihub.repository)} target="_blank" rel="noopener noreferrer">
                    <GitHubIcon className="w-3.5 h-3.5" />
                    GitHub <ArrowUpRight size={13} aria-hidden="true" />
                    <span className="sr-only">（新しいタブで開きます）</span>
                  </a>
                )}
              </div>
            </div>

            <dl className={details.facts} aria-label="EkiHub の主な特徴">
              {EKIHUB_SPECS.map(spec => (
                <div key={spec.label}><dt>{spec.label}</dt><dd>{spec.value}</dd></div>
              ))}
            </dl>
          </div>
        </div>

        <Reveal className="mt-6">
          <SurfaceCard
            variant="float"
            className={styles.gameCard}
          >
            <Link href={GAMES_PATH} className="portfolio-text-link">
              {`ブラウザで遊べるゲーム（${GAME_WORKS.length}本）を見る`}
              <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </SurfaceCard>
        </Reveal>
      </div>

      <WorkPreviewDialog
        open={previewOpen}
        title={ekihub.name}
        subtitle={`Web Service  ${ekihub.year}  ${ekihub.host}`}
        onClose={() => setPreviewOpen(false)}
      >
        <div className={styles.dialogBody}>
          <div className={styles.dialogMedia}>
            <BrowserFrame work={ekihub} />
          </div>
          <div className={styles.dialogInfo}>
            <p className={styles.dialogDesc}>{ekihub.description}</p>
            <ul className={styles.tags} aria-label="EkiHub の使用技術">
              {ekihub.tags.map(tag => (
                <li key={tag} className={styles.tagItem}>
                  {tag}
                </li>
              ))}
            </ul>
            <div className={styles.links}>
              <WorkLinks work={ekihub} glass />
            </div>
          </div>
        </div>
      </WorkPreviewDialog>
    </section>
  );
}
