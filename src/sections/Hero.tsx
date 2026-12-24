"use client";

import { ArrowDown, ArrowUpRight } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { siteConfig } from '../config/site';
import { FEATURES } from '../config/features';
import { SWIFT_APPS } from '../data/apps';
import { ALL_WORKS } from '../data/works';
import { fetchContributions, fetchRepos } from '../services/githubService';
import { HeroShowcase, TokyoWeather } from '../components/HeroShowcase';
import { RyutoWordmark } from '../components/RyutoWordmark';
import { SurfaceCard } from '../components/SurfaceCard';
import styles from './Hero.module.css';

interface GitHubSummary {
  // 公開リポジトリの数（API から取れたときだけ）
  repoCount: number | null;
  // 直近 1 年の貢献の数（草．トークンがあるときだけ）
  contributions: number | null;
}

// GitHub の実績をまとめて読む（取れない値は null のまま．画面はその項目を出さない）
function useGitHubSummary(): GitHubSummary {
  const [summary, setSummary] = useState<GitHubSummary>({ repoCount: null, contributions: null });
  useEffect(() => {
    let active = true;
    Promise.all([fetchRepos(), fetchContributions()])
      .then(([repos, contributions]) => {
        if (!active) return;
        setSummary({
          repoCount: repos.apiStatus === 'success' ? repos.repos.length : null,
          contributions: contributions.calendar ? contributions.calendar.totalContributions : null,
        });
      })
      .catch(() => {
        // 各フェッチ関数はフォールバック済み．ここへ来ても，ヒーローは静的な数字だけで表示を続ける
      });
    return () => { active = false; };
  }, []);
  return summary;
}

export function Hero() {
  const github = useGitHubSummary();
  return (
    <section id="hero" data-testid="hero-section" className={styles.runway}>
      <div className={styles.stage} data-hero-stage>
        <div className={styles.layout}>
          <SurfaceCard variant="float" className={styles.copy}>
            <p className={styles.eyebrow}>iOS & macOS Developer</p>
            <h1><span className="sr-only">{siteConfig.displayName}</span><RyutoWordmark /></h1>
            <p className={styles.lead}>次のバスを調べる．集合駅を決める．<br />日々の小さな手間を，アプリで減らす．</p>
            <div className={styles.actions}>
              <a className={`${styles.cta} press-effect`} href="#projects">作品を見る <ArrowDown size={17} aria-hidden="true" /></a>
              {FEATURES.studio && (
                <Link className={styles.source} href="/studio/">作品展示室へ <ArrowUpRight size={15} aria-hidden="true" /></Link>
              )}
              <a className={styles.source} aria-label="GitHubでコードを見る" href={siteConfig.githubUrl} target="_blank" rel="noopener noreferrer">GitHub <ArrowUpRight size={15} aria-hidden="true" /></a>
            </div>
          </SurfaceCard>
          <div className={styles.showcaseSlot}>
            <HeroShowcase />
          </div>
        </div>
        <SurfaceCard variant="float" className={styles.bottom}>
          <TokyoWeather />
        </SurfaceCard>
      </div>
      <SurfaceCard variant="float" className={styles.statsWrap}>
        <dl className={styles.stats}>
          <div><dt>公開アプリ</dt><dd>{SWIFT_APPS.length.toLocaleString('ja-JP')}</dd></div>
          <div><dt>Web・ゲーム</dt><dd>{ALL_WORKS.length.toLocaleString('ja-JP')}</dd></div>
          {github.repoCount !== null && <div><dt>公開リポジトリ</dt><dd>{github.repoCount.toLocaleString('ja-JP')}</dd></div>}
          {github.contributions !== null && <div><dt>直近 1 年の貢献</dt><dd>{github.contributions.toLocaleString('ja-JP')}</dd></div>}
        </dl>
      </SurfaceCard>
    </section>
  );
}
