"use client";

import { useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Eye, Globe } from 'lucide-react';
import { SectionHeading } from '../components/SectionHeading';
import { CardAtmosphere } from '../components/CardAtmosphere';
import { SurfaceCard } from '../components/SurfaceCard';
import { Reveal } from '../components/Reveal';
import { WorkLinks } from '../components/WorkLinks';
import { WorkPreviewDialog } from '../components/WorkPreviewDialog';
import { RollTitle } from '../components/animations/RollTitle';
import { DotPillLink } from '../components/animations/DotPillLink';
import { FEATURES } from '../config/features';
import styles from './Works.module.css';
import { ALL_WORKS, GAME_WORKS, GAMES_PATH, WEB_WORKS, type Work } from '../data/works';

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
          loading="eager"
          decoding="async"
        />
      </div>
    </figure>
  );
}

const EKIHUB_SPECS = [
  { value: '8,200+', label: 'Stations Across Japan' },
  { value: '4 Lang', label: '8 Switchable Themes' },
  { value: 'URL / QR', label: 'Instant Route Sharing' },
] as const;

export function Works() {
  const ekihub = WEB_WORKS[0];
  const [previewOpen, setPreviewOpen] = useState(false);

  return (
    <section id="works" data-testid="works-section" className="scroll-mt-16 py-20 md:py-28">
      <div className="max-w-[1120px] mx-auto px-6">
        <div className={styles.routeOpening}>
          <SurfaceCard variant="float" className={styles.headingCard}>
            <SectionHeading
              label="03. Web Service"
              title="Web サービス"
              count={ALL_WORKS.length}
              size="display"
              description="Swift 以外でも，必要なものは Web でつくります．集合場所を決める Web サービスを紹介します．ブラウザで遊べるゲームは，別のページにまとめました．"
            />
          </SurfaceCard>
        </div>

        {/* Projects と揃えたコバルトスモークガラス＋巨大ぼかしウォーターマークステージ */}
        <div className={`${styles.stage} glass-dense glass-drops`}>
          <CardAtmosphere watermark="03" />

          <div className={styles.stageGrid}>
            <div className={styles.storyColumn}>
              <div className={styles.badgePill}>
                <span className={`capsule-badge ${styles.badgeTag}`}>
                  <Globe size={12} aria-hidden="true" />
                  <span>Web</span>
                </span>
                <span className={`${styles.badgeText} ink-tier-60`}>
                  {ekihub.year} {ekihub.host}
                </span>
              </div>

              <h3 className={styles.workTitle}>
                <span className={`${styles.workTitleMain} ink-tier-100`}>{ekihub.name}</span>
                <span className={`${styles.workTitleSub} ink-tier-78`}>
                  「どこで集まる？」に，<mark className="cobalt-highlight">移動時間の公平さ</mark>で答える．
                </span>
              </h3>

              <p className={`${styles.workDesc} ink-tier-60`}>{ekihub.description}</p>

              <div className={styles.actions}>
                <button
                  type="button"
                  className={`${styles.pillPrimary} press-effect`}
                  onClick={() => setPreviewOpen(true)}
                >
                  <Eye size={15} aria-hidden="true" />
                  <span>画面を表示</span>
                </button>
                <div className={styles.links}>
                  <WorkLinks work={ekihub} glass />
                </div>
              </div>
            </div>

            <dl className={styles.specsColumn} aria-label="EkiHub の主な特徴">
              {EKIHUB_SPECS.map(spec => (
                <div key={spec.label} className={styles.specItem}>
                  <dd className={styles.specValue}>{spec.value}</dd>
                  <dt className={styles.specLabel}>{spec.label}</dt>
                </div>
              ))}
            </dl>
          </div>
        </div>

        <Reveal className="mt-6">
          <SurfaceCard
            padding="sm"
            radius="bar"
            watermark="PLAY"
            className={styles.gameCard}
          >
            {FEATURES.cornerMarks ? (
              <DotPillLink href={GAMES_PATH} icon={<ArrowUpRight size={15} aria-hidden="true" />}>
                {`ブラウザで遊べるゲーム（${GAME_WORKS.length}本）を見る`}
              </DotPillLink>
            ) : (
              <Link
                href={GAMES_PATH}
                className={`${styles.gameLink} press-effect arrow-swap-host flex min-h-14 items-center justify-center gap-2 rounded border border-dashed border-soft dark:border-night-border px-5 py-3.5 text-center text-sm font-bold text-ink dark:text-night-ink`}
                data-roll-host
              >
                <RollTitle text={`ブラウザで遊べるゲーム（${GAME_WORKS.length}本）を見る`} />
                <ArrowUpRight size={15} aria-hidden="true" />
              </Link>
            )}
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
