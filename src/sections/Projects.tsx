import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { IconLanding } from '../components/FallingIcons';
import { GitHubIcon } from '../components/icons/GitHubIcon';
import { siteConfig } from '../config/site';
import { buildRepositoryUrl, WALL_APPS, type SwiftApp } from '../data/apps';
import { WEB_WORKS } from '../data/works';
import { EkiHubScreens } from './appScenes/EkiHubScreens';
import { FomuraScene } from './appScenes/FomuraScene';
import { QuickMemoScene } from './appScenes/QuickMemoScene';
import { SubghostScene } from './appScenes/SubghostScene';
import styles from './Projects.module.css';

// 代表作．大きな 1 枚（EkiHub の実画面を切り替えて見る）と，動きで伝わる 3 本の小さなカード．
// 文章は apps.ts と works.ts の tagline・summary だけを使う

const EKIHUB = WEB_WORKS[0];

function findApp(name: string): SwiftApp {
  const app = WALL_APPS.find(item => item.name === name);
  if (!app) throw new Error(`${name} が apps.ts にありません`);
  return app;
}

const SUBGHOST = findApp('Subghost');
const FOMURA = findApp('Fomura');
const QUICKMEMO = findApp('QuickMemo');

function GitHubLink({ name, repository }: { name: string; repository: string }) {
  return (
    <a
      href={buildRepositoryUrl(siteConfig.githubUsername, repository)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${name}の GitHub を新しいタブで開く`}
      className={styles.external}
    >
      <GitHubIcon className="h-4 w-4 shrink-0" />
      GitHub
    </a>
  );
}

function FeaturedCard({ app, landing, children }: { app: SwiftApp; landing: ReactNode; children: ReactNode }) {
  return (
    <article className={styles.card} data-work={app.name} aria-labelledby={`featured-${app.scene}`}>
      {landing}
      <header className={styles.cardHead}>
        <p>{app.name}</p>
        <GitHubLink name={app.name} repository={app.repositories[0].name} />
      </header>
      <h3 id={`featured-${app.scene}`}>{app.tagline}</h3>
      <p className={styles.cardText}>{app.summary}</p>
      {children}
    </article>
  );
}

// 紹介ページへの入口．カードの右下に，操作のボタンと並べて置く
function DetailLink({ app }: { app: SwiftApp }) {
  if (!app.detailHref) return null;
  return <Link href={app.detailHref} className="home-link" aria-label={`${app.name}を詳しく見る`}>詳しく見る</Link>;
}

export function Projects() {
  return (
    <section id="featured" data-testid="projects-section" data-scroll-actor data-tone="soft" className="home-section">
      <div className="home-inner">
        <h2 className="home-heading">代表作</h2>

        <div className={styles.leadShelf}>
          <IconLanding name="EkiHub" />
        </div>
        <article className={styles.lead} data-work={EKIHUB.name} aria-labelledby="featured-ekihub">
          <div className={styles.leadText}>
            <header className={styles.leadHead}>
              <img src={EKIHUB.iconSrc} alt="" width={32} height={32} />
              <p>{EKIHUB.name}</p>
              {EKIHUB.repository && <GitHubLink name={EKIHUB.name} repository={EKIHUB.repository} />}
              <a href={EKIHUB.url} target="_blank" rel="noopener noreferrer" className={styles.external}>
                {EKIHUB.host}<ArrowUpRight size={13} aria-hidden="true" />
              </a>
            </header>
            <h3 id="featured-ekihub">{EKIHUB.tagline}</h3>
            <p>
              出発駅を入力すると，一人ひとりの電車での移動時間を比べて集合駅を提案します．候補ごとに運賃の目安や周辺のスポットも確認できます．
            </p>
            {EKIHUB.detailHref && <Link href={EKIHUB.detailHref} className={styles.leadButton} aria-label={`${EKIHUB.name}を詳しく見る`}>詳しく見る</Link>}
            <p className={styles.leadNote}>東京・川崎・船橋で検索した，実際の画面です．</p>
          </div>
          <EkiHubScreens />
        </article>

        <div className={styles.cards}>
          <FeaturedCard app={SUBGHOST} landing={<IconLanding name="Subghost" />}>
            <SubghostScene><DetailLink app={SUBGHOST} /></SubghostScene>
          </FeaturedCard>
          <FeaturedCard app={FOMURA} landing={<IconLanding name="Fomura" />}>
            <FomuraScene poster={FOMURA.screenshotSrc ?? ''} posterAlt={FOMURA.screenshotAlt ?? ''}><DetailLink app={FOMURA} /></FomuraScene>
          </FeaturedCard>
          <FeaturedCard app={QUICKMEMO} landing={<IconLanding name="QuickMemo" />}>
            <QuickMemoScene><DetailLink app={QUICKMEMO} /></QuickMemoScene>
          </FeaturedCard>
        </div>
      </div>
    </section>
  );
}
