import type { CSSProperties } from 'react';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { GitHubIcon } from '../components/icons/GitHubIcon';
import { siteConfig } from '../config/site';
import { buildRepositoryUrl } from '../data/apps';
import { SectionHeading } from '../components/SectionHeading';
import { SurfaceCard } from '../components/SurfaceCard';
import { Reveal } from '../components/Reveal';
import details from './WorkDetails.module.css';
import styles from './Works.module.css';
import { GAME_WORKS, GAMES_PATH, WEB_WORKS } from '../data/works';

// 幅いっぱいに並べる実画面（入力 → 結果 → 候補の比較と所要時間．高さがそろう割合で横幅を分ける）
const EKIHUB_FLOW = [
  { src: 'input', width: 864, height: 1784, step: '最寄駅を入力', alt: 'EkiHub で東京・川崎・船橋を最寄駅として入力した画面' },
  { src: 'result', width: 1400, height: 1057, step: '集合駅の提案', alt: 'EkiHub で東京・川崎・船橋の3駅から中心駅として豊洲が提案され，位置関係の地図が並ぶ結果画面' },
  { src: 'compare', width: 1400, height: 1180, step: '候補駅の比較', alt: 'EkiHub で候補駅の平均所要時間・時間のばらつき・平均運賃を比べる表' },
] as const;

const EKIHUB_SPECS = [
  { value: '全国 約9,000駅', label: '対象エリア' },
  { value: '4言語', label: '対応言語' },
  { value: 'URL・QR コード', label: '候補駅の共有' },
] as const;

export function Works() {
  const ekihub = WEB_WORKS[0];

  return (
    <section id="works" data-puddle-scene="dawn" data-testid="works-section" className="scroll-mt-16">
      <div className="max-w-[1120px] mx-auto px-6">
        <SurfaceCard variant="float" className={styles.headingCard}>
          <SectionHeading
            label="02. Web Services"
            title="Web サービス"
            size="display"
            description="待ち合わせの場所を，全員の移動時間から考えました．"
          />
        </SurfaceCard>
      </div>

      {/* 全幅の実画面：左から，入力 → 提案 → 比較の順に使い方をたどれる */}
      <ol className={styles.flow} data-testid="ekihub-flow">
        {EKIHUB_FLOW.map(screen => (
          <li key={screen.src} className={styles.flowStep} style={{ '--ratio': screen.width / screen.height } as CSSProperties}>
            <img
              src={`/projects/ekihub-screens/${screen.src}.webp`}
              alt={screen.alt}
              width={screen.width}
              height={screen.height}
              loading="lazy"
              decoding="async"
            />
            <p>{screen.step}</p>
          </li>
        ))}
      </ol>

      <div className="max-w-[1120px] mx-auto px-6">
        <SurfaceCard variant="float" className={styles.detail}>
          <div>
            <h3 className={details.workTitle}>
              <span className={`${details.workTitleMain} ink-tier-100`}>{ekihub.name}</span>
              <span className={`${details.workTitleSub} ink-tier-78`}>{ekihub.tagline}</span>
            </h3>
            <p className={`${details.workDesc} ink-tier-78`}>
              出発駅を入力すると，一人ひとりの電車での移動時間を比べて集合駅を提案します．候補ごとに運賃の目安や周辺のスポットも確認できます．
            </p>
            <div className={details.actions}>
              {ekihub.detailHref && (
                <Link href={ekihub.detailHref} className={`${details.pillPrimary} press-effect`}>
                  詳しく見る <ArrowRight size={14} aria-hidden="true" />
                </Link>
              )}
              <a href={ekihub.url} target="_blank" rel="noopener noreferrer">
                {ekihub.host} <ArrowUpRight size={13} aria-hidden="true" />
                <span className="sr-only">（新しいタブで開きます）</span>
              </a>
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
            <div><dt>公開年</dt><dd>{ekihub.year}</dd></div>
            {EKIHUB_SPECS.map(spec => (
              <div key={spec.label}><dt>{spec.label}</dt><dd>{spec.value}</dd></div>
            ))}
          </dl>
        </SurfaceCard>

        <Reveal className="mt-6">
          <SurfaceCard variant="float" className={styles.gameCard}>
            <Link href={GAMES_PATH} className="portfolio-text-link">
              {`ブラウザで遊べるゲーム（${GAME_WORKS.length}本）を見る`}
              <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </SurfaceCard>
        </Reveal>
      </div>
    </section>
  );
}
