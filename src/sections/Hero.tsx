"use client";

import { ArrowUpRight } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useMemo, useState, type RefObject } from 'react';
import { siteConfig } from '../config/site';
import { FEATURES } from '../config/features';
import { SWIFT_APPS } from '../data/apps';
import { ALL_WORKS } from '../data/works';
import { fetchActivity, fetchContributions, fetchRepos, type GitHubEvent } from '../services/githubService';
import { formatRelativeTime } from '../lib/format';
import { HERO_PLANET_APPS } from '../data/heroPlanetApps';
import { RollingNumber } from '../components/RollingNumber';
import { TypingTerminal, type TerminalLine } from '../components/TypingTerminal';
import { useHeroMotion } from '../hooks/useHeroMotion';
import styles from './Hero.module.css';

// ターミナルの演出：ビルドの様子のあと，GitHub の実際の記録（公開リポジトリの数・最近の活動）を打ち出す
const BUILD_LINE: TerminalLine = {
  command: 'xcodebuild -scheme Subghost build',
  output: ['CompileSwiftSources normal arm64 com.apple.xcode.tools.swift.compiler', '** BUILD SUCCEEDED **'],
};
// 最近の活動として打ち出す件数
const RECENT_EVENT_LINES = 3;
const TAIL_LINES: TerminalLine[] = [
  {
    command: 'git push origin main',
    output: [
      'Enumerating objects: 19, done.',
      'Writing objects: 100% (11/11), 3.21 KiB | 3.21 MiB/s, done.',
      'To https://github.com/HR0101/portfolio_site.git',
      '   629c13e..c39d579  main -> main',
    ],
  },
  {
    command: 'curl -sI https://ekihub.jp | head -1',
    output: ['HTTP/2 200'],
  },
];

interface GitHubSummary {
  // 公開リポジトリの数（API から取れたときだけ）
  repoCount: number | null;
  // 直近 1 年の貢献の数（草．トークンがあるときだけ）
  contributions: number | null;
  // 最近の活動（API → スナップショットの順に取れたもの）
  events: GitHubEvent[];
}

// GitHub の実績をまとめて読む（取れない値は null のまま．画面はその項目を出さない）
function useGitHubSummary(): GitHubSummary {
  const [summary, setSummary] = useState<GitHubSummary>({ repoCount: null, contributions: null, events: [] });
  useEffect(() => {
    let active = true;
    Promise.all([fetchRepos(), fetchActivity(), fetchContributions()])
      .then(([repos, activity, contributions]) => {
        if (!active) return;
        setSummary({
          repoCount: repos.apiStatus === 'success' ? repos.repos.length : null,
          contributions: contributions.calendar ? contributions.calendar.totalContributions : null,
          events: activity.events.slice(0, RECENT_EVENT_LINES),
        });
      })
      .catch(() => {
        // 各フェッチ関数はフォールバック済み．ここへ来ても，ヒーローは静的な数字だけで表示を続ける
      });
    return () => { active = false; };
  }, []);
  return summary;
}

// ターミナルに打ち出す行（GitHub の値が届くまでは，取れた分だけ）
function buildTerminalLines(summary: GitHubSummary): TerminalLine[] {
  const lines: TerminalLine[] = [BUILD_LINE];
  if (summary.repoCount !== null) {
    lines.push({ command: `gh repo list ${siteConfig.githubUsername} --visibility public --limit 200 | wc -l`, output: [String(summary.repoCount)] });
  }
  if (summary.events.length > 0) {
    lines.push({
      command: `gh api users/${siteConfig.githubUsername}/events --jq '.[:${summary.events.length}]'`,
      output: summary.events.map((event) => `${formatRelativeTime(event.createdAt).padEnd(5, '　')} ${event.repoName.replace(`${siteConfig.githubUsername}/`, '')}  ${event.summary}`),
    });
  }
  return [...lines, ...TAIL_LINES];
}

// 1 文字ずつの枠に入れると半角の空白がつぶれるので，名前の空白は詰めない空白にする
const NO_BREAK_SPACE = '\u00a0';

function AssembledLine({ text, accent = false }: { text: string; accent?: boolean }) {
  return <span className={`${styles.line} ${accent ? styles.accent : ''}`} aria-hidden="true">{Array.from(text).map((character, index) => (
    <span key={index} className={styles.charMask}><span className={styles.char} data-hero-char>{character === ' ' ? NO_BREAK_SPACE : character}</span></span>
  ))}</span>;
}

// 狭い画面（CSS の max-width:760px と同じ）では，ヒーローの高さが中身で決まる
const NARROW_STAGE_QUERY = '(max-width: 760px)';

// 狭い画面では，空の円の中心をそろえるための --stage-h を，ヒーローの実際の高さにする．
// CSS の決め打ち（1500px）と実際の高さがずれると，ヒーローの下端で黒から藍色へ硬い横の境目が出るため
function useNarrowStageHeight(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const section = ref.current;
    const bridge = section?.parentElement?.querySelector<HTMLElement>('[data-sky-bridge]') ?? null;
    if (!section || !bridge) return;
    const media = matchMedia(NARROW_STAGE_QUERY);
    const targets = [section, bridge];
    const apply = () => {
      if (media.matches) {
        const height = `${Math.round(section.offsetHeight)}px`;
        targets.forEach((target) => target.style.setProperty('--stage-h', height));
      } else {
        targets.forEach((target) => target.style.removeProperty('--stage-h'));
      }
    };
    apply();
    const observer = new ResizeObserver(apply);
    observer.observe(section);
    media.addEventListener('change', apply);
    return () => {
      observer.disconnect();
      media.removeEventListener('change', apply);
      targets.forEach((target) => target.style.removeProperty('--stage-h'));
    };
  }, [ref]);
}

export function Hero() {
  const ref = useHeroMotion();
  useNarrowStageHeight(ref);
  const github = useGitHubSummary();
  const terminalLines = useMemo(() => buildTerminalLines(github), [github]);
  return (
    <>
    <section ref={ref} id="hero" data-testid="hero-section" className={styles.runway}>
      <div className={styles.stage} data-hero-stage>
        <div className={`${styles.wash} ${styles.blue}`} data-hero-blue data-attract="decor" aria-hidden="true" />
        <div className={`${styles.wash} ${styles.peach}`} data-hero-peach data-attract="decor" aria-hidden="true" />
        <div className={styles.rule} data-hero-rule aria-hidden="true" />
        <div className={styles.layout}>
          <div className={styles.copy}>
            <p className={styles.eyebrow} data-hero-intro>iOS & macOS Developer</p>
            <div className={styles.titleScroll} data-hero-title>
              <h1 aria-label={siteConfig.displayName}><AssembledLine text={siteConfig.displayName} accent /></h1>
            </div>
            <p className={styles.lead} data-hero-intro>iOS / macOS アプリと Web サービスを個人で開発している，情報系の学生です．</p>
            <div className={styles.terminalWrap} data-hero-intro>
              <TypingTerminal
                lines={terminalLines}
                prompt="~/HR0101 %"
                accessibleText="ターミナルの演出です．ビルドのあと，GitHub の公開リポジトリの数と最近の活動を打ち出します．"
                className={styles.terminal}
              />
            </div>
            <div className={styles.actions} data-hero-intro>
              <a className={`${styles.cta} world-wipe glass-tinted`} href="#projects" data-magnetic><span className="world-wipe-fill" aria-hidden="true" />作品を見る <ArrowUpRight size={19} aria-hidden="true" /></a>
              {FEATURES.studio && (
                <Link className={styles.source} href="/studio/">作品展示室へ <ArrowUpRight size={15} aria-hidden="true" /></Link>
              )}
              <a className={styles.source} href={siteConfig.githubUrl} target="_blank" rel="noopener noreferrer" data-magnetic>GitHubでコードを見る <ArrowUpRight size={15} aria-hidden="true" /></a>
            </div>
          </div>
          <div className={styles.universe} data-hero-universe data-planet-start aria-hidden="true" />
        </div>
        <div className={styles.bottom}>
          <a className={styles.scrollCue} href="#showcase" data-hero-cue><span>SCROLL TO EXPLORE</span><i aria-hidden="true" /></a>
          <dl className={styles.stats}>
            <div><dt>公開アプリ</dt><dd><RollingNumber value={SWIFT_APPS.length} /></dd></div>
            <div><dt>Web・ゲーム</dt><dd><RollingNumber value={ALL_WORKS.length} /></dd></div>
            {github.repoCount !== null && <div><dt>公開リポジトリ</dt><dd><RollingNumber value={github.repoCount} /></dd></div>}
            {github.contributions !== null && <div><dt>直近 1 年の貢献</dt><dd><RollingNumber value={github.contributions} /></dd></div>}
          </dl>
        </div>
      </div>
    </section>
    <nav className="planet-hero-apps" data-planet-apps aria-label="地球上の注目アプリ">
      {HERO_PLANET_APPS.map(app => (
        <Link key={app.name} className="planet-hero-app" href={app.href} aria-label={`${app.name}の紹介を見る`}>
          <Image src={app.imageSrc} alt="" width={60} height={60} sizes="(max-width: 760px) 44px, 60px" />
          <span>{app.name}</span>
        </Link>
      ))}
    </nav>
    {/* 同じ点描の惑星が、右側から中央の展示へ移るための宇宙の続き。 */}
    <div className={styles.skyBridge} data-sky-bridge aria-hidden="true" />
    </>
  );
}
