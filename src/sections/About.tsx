import Link from 'next/link';
import { ArrowDownRight } from 'lucide-react';
import { SectionHeading } from '../components/SectionHeading';
import { SurfaceCard } from '../components/SurfaceCard';
import { SWIFT_APPS } from '../data/apps';
import { GAME_WORKS, WEB_WORKS } from '../data/works';
import styles from './About.module.css';

interface DomainSpec {
  id: 'learn' | 'apps' | 'hardware' | 'trust';
  title: string;
  description: string;
  href: string;
  linkLabel: string;
}

const DOMAINS: readonly DomainSpec[] = [
  {
    id: 'learn',
    title: '情報系の学生',
    description: '大学で情報工学を学びながら，授業の枠を超えて日々新しい技術を吸収しています．',
    href: '#profile',
    linkLabel: 'プロフィール・経歴を見る',
  },
  {
    id: 'apps',
    title: 'iOS / macOSアプリ開発',
    description: `2025年6月から Swift / SwiftUI での個人開発を本格化し，iPhone・Mac 向けに${SWIFT_APPS.length}本のプロダクトを制作．企画から設計・実装・公開まで一貫して1人で手がけ，すべてのソースコードを GitHub に公開しています．`,
    href: '#projects',
    linkLabel: 'つくったアプリへ',
  },
  {
    id: 'hardware',
    title: '組込み・電子工作',
    description: 'C / Arduino を使ったハードウェア寄りの開発も好きで，ソフトとハードの両面から物事を考えます．',
    href: '#skills',
    linkLabel: '使っている技術へ',
  },
  {
    id: 'trust',
    title: 'Web とゲーム',
    description: `アプリのほかに，集合場所を決める Web サービス${WEB_WORKS.length}本と，ブラウザで遊べるゲーム${GAME_WORKS.length}本もつくっています．`,
    href: '#works',
    linkLabel: 'Web サービス・ゲームへ',
  },
];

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

// 広い画面では，この章は左の列に留まり，右でプロフィールが流れる（並べ方は home.css の .plain-scene）
export function About() {
  return (
    <section id="about" data-testid="about-section" className={styles.section}>
      <div className={`max-w-[1120px] mx-auto px-6 ${styles.inner}`}>
        <SurfaceCard variant="float">
          <SectionHeading label="03. About Me" title="自己紹介" align="start" descriptionContent={<AboutStatement />} />
          <ul className={styles.list}>
            {DOMAINS.map((domain) => (
              <li key={domain.id} className={styles.item}>
                <h3 className={`${styles.title} ink-tier-100`}>{domain.title}</h3>
                <p className={`${styles.description} ink-tier-78`}>{domain.description}</p>
                <Link href={domain.href} className={`${styles.link} press-effect`}>
                  <span>{domain.linkLabel}</span>
                  <ArrowDownRight size={15} aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </SurfaceCard>
      </div>
    </section>
  );
}
