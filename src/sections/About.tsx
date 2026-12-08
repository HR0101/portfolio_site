"use client";

import Image from 'next/image';
import Link from 'next/link';
import { ArrowDownRight } from 'lucide-react';
import { Reveal } from '../components/Reveal';
import { SectionHeading } from '../components/SectionHeading';
import { SurfaceCard } from '../components/SurfaceCard';
import { SWIFT_APPS } from '../data/apps';
import { GAME_WORKS, WEB_WORKS } from '../data/works';
import styles from './About.module.css';

interface DomainCardSpec {
  id: 'learn' | 'apps' | 'hardware' | 'trust';
  index: string;
  label: string;
  title: string;
  descBefore: string;
  highlightPhrase: string;
  descAfter: string;
  href: string;
  linkLabel: string;
}

const DOMAIN_CARDS: readonly DomainCardSpec[] = [
  {
    id: 'learn',
    index: '01',
    label: 'Learning',
    title: '情報系の学生',
    descBefore: '大学で情報工学を学びながら，',
    highlightPhrase: '授業の枠を超えて',
    descAfter: '日々新しい技術を吸収しています．',
    href: '#profile',
    linkLabel: 'プロフィール・経歴を見る',
  },
  {
    id: 'apps',
    index: '02',
    label: 'App development',
    title: 'iOS / macOSアプリ開発',
    descBefore: `2025年6月から Swift / SwiftUI での個人開発を本格化し，iPhone・Mac 向けに${SWIFT_APPS.length}本のプロダクトを制作．`,
    highlightPhrase: '企画から設計・実装・公開まで一貫して1人で',
    descAfter: '手がけ，すべてのソースコードを GitHub に公開しています．',
    href: '#projects',
    linkLabel: 'つくったアプリへ',
  },
  {
    id: 'hardware',
    index: '03',
    label: 'Hardware',
    title: '組込み・電子工作',
    descBefore: 'C / Arduino を使ったハードウェア寄りの開発も好きで，',
    highlightPhrase: 'ソフトとハードの両面',
    descAfter: 'から物事を考えます．',
    href: '#skills',
    linkLabel: '使っている技術へ',
  },
  {
    id: 'trust',
    index: '04',
    label: 'Web & games',
    title: 'Web とゲーム',
    descBefore: 'アプリのほかに，',
    highlightPhrase: `集合場所を決める Web サービス${WEB_WORKS.length}本`,
    descAfter: `と，ブラウザで遊べるゲーム${GAME_WORKS.length}本もつくっています．`,
    href: '#works',
    linkLabel: 'Web サービス・ゲームへ',
  },
];

const FEATURED_ICON_APPS = ['Subghost', 'BusTimeApp', 'Tsumugi', 'Fomura']
  .map((name) => SWIFT_APPS.find((app) => app.name === name))
  .filter((app): app is NonNullable<typeof app> => Boolean(app?.imageSrc));

const LEARNING_TOPICS = ['情報工学', 'アルゴリズム', '設計と自動検証'] as const;

// 見出しの下の一文．句ごとに分けて，読点で自然に折り返す
const ABOUT_STATEMENT: string[][] = [
  ['情報系の学生として，'],
  ['ソフトウェアから'],
  ['ハードウェアまで', '幅広い開発に', '取り組んでいます．'],
];

function AboutStatement() {
  return (
    <>
      {ABOUT_STATEMENT.map((chunks, segment) =>
        chunks.map((text, index) => (
          <span key={`${segment}-${index}`} className={styles.chunk}>
            {text}
          </span>
        )),
      )}
    </>
  );
}

// 3D 脳（src/lib/aboutFigures.ts・aboutBrain.ts）とテストは保存したまま，
// 雨の東京・水溜まりの世界観に合わせて「濡れたガラスの 2×2 領域カード」で構成する．
export function About() {
  return (
    <section id="about" data-testid="about-section" className={`scroll-mt-24 py-24 md:py-32 ${styles.section}`}>
      <div className="max-w-[1120px] mx-auto px-6">
        <SurfaceCard variant="float" className={styles.introCard}>
          <SectionHeading label="01. About Me" title="自己紹介" descriptionContent={<AboutStatement />} />
        </SurfaceCard>

        <div className={styles.grid}>
          {DOMAIN_CARDS.map((card, index) => (
            <Reveal key={card.id} delayMs={index * 60}>
              <SurfaceCard
                as="article"
                padding="lg"
                watermark={card.index}
                className={styles.card}
              >
                <header className={styles.cardHead}>
                  <span className={`${styles.index} ink-tier-60`}>{card.index}</span>
                  <span className={`capsule-badge ${styles.label}`}>{card.label}</span>
                </header>

                <h3 className={`${styles.title} ink-tier-100`}>{card.title}</h3>
                <p className={`${styles.description} ink-tier-78`}>
                  {card.descBefore}
                  <mark className="cobalt-highlight">{card.highlightPhrase}</mark>
                  {card.descAfter}
                </p>

                <div className={styles.evidenceSlot}>
                  {card.id === 'learn' && (
                    <ul className={styles.chipList} aria-label="学びの領域">
                      {LEARNING_TOPICS.map((topic) => (
                        <li key={topic} className={styles.chip}>{topic}</li>
                      ))}
                    </ul>
                  )}

                  {card.id === 'apps' && (
                    <div className={styles.appEvidence}>
                      <div className={styles.miniIcons}>
                        {FEATURED_ICON_APPS.map((app) => (
                          <Image
                            key={app.name}
                            src={app.imageSrc!}
                            alt={`${app.name} アイコン`}
                            width={32}
                            height={32}
                            className={styles.miniIcon}
                          />
                        ))}
                      </div>
                      <span className={`capsule-badge ${styles.evidenceBadge}`}>{SWIFT_APPS.length} Apps</span>
                    </div>
                  )}

                  {card.id === 'hardware' && (
                    <p className={`${styles.evidenceText} ink-tier-60`}>
                      <span>C / Arduino</span>
                      <span>赤外線同期 5 台輪唱合奏（hackathon_42）</span>
                    </p>
                  )}

                  {card.id === 'trust' && (
                    <div className={styles.appEvidence}>
                      <img src="/projects/works/ekihub.svg" alt="EkiHub アイコン" width={32} height={32} className={styles.miniIcon} />
                      <p className={`${styles.evidenceText} ink-tier-60`}>
                        <span>ekihub.jp</span>
                        <span>ブラウザゲーム {GAME_WORKS.length}本</span>
                      </p>
                    </div>
                  )}
                </div>

                <Link href={card.href} className={`${styles.cardLink} press-effect`}>
                  <span>{card.linkLabel}</span>
                  <ArrowDownRight size={15} aria-hidden="true" />
                </Link>
              </SurfaceCard>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
