import { ArrowUpRight } from 'lucide-react';
import Link from 'next/link';
import { siteConfig } from '../config/site';
import { FEATURES } from '../config/features';
import { HeroShowcase, TokyoWeather } from '../components/HeroShowcase';
import { RyutoWordmark } from '../components/RyutoWordmark';
import { SurfaceCard } from '../components/SurfaceCard';
import styles from './Hero.module.css';

export function Hero() {
  return (
    <section id="hero" data-testid="hero-section" className={styles.runway}>
      <div className={styles.stage} data-hero-stage>
        <div className={styles.layout}>
          <SurfaceCard variant="float" className={styles.copy}>
            <p className={styles.eyebrow}>iOS & macOS Developer</p>
            <h1><span className="sr-only">{siteConfig.displayName}</span><RyutoWordmark /></h1>
            <p className={styles.lead}>次のバスを調べる．集合駅を決める．<br />日々の小さな手間を，アプリで減らす．</p>
            <div className={styles.actions}>
              <a className={`${styles.cta} press-effect`} href="#projects">作品を見る</a>
              {FEATURES.studio && (
                <Link className={styles.source} href="/studio/">作品展示室へ</Link>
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
    </section>
  );
}
