import { Mail } from 'lucide-react';
import type { ReactNode } from 'react';
import { ScatteredIcons } from '../components/FallingIcons';
import { GitHubIcon } from '../components/icons/GitHubIcon';
import { RyutoWordmark } from '../components/RyutoWordmark';
import { siteConfig } from '../config/site';
import { SWIFT_APPS } from '../data/apps';
import { ALL_WORKS } from '../data/works';
import styles from './Hero.module.css';

const ICON_SIZE = 48;

interface HeroLink {
  label: string;
  note: string;
  href: string;
  icon: ReactNode;
}

function AppIcon({ src }: { src: string }) {
  return <img src={src} alt="" width={ICON_SIZE} height={ICON_SIZE} />;
}

// App Store と作品の URL は，apps.ts と works.ts の値だけを使う
const busTimeApp = SWIFT_APPS.find(app => app.name === 'BusTimeApp');
const HERO_LINKS: readonly HeroLink[] = [
  { label: 'GitHub', note: `@${siteConfig.githubUsername}`, href: siteConfig.githubUrl, icon: <GitHubIcon /> },
  ...(busTimeApp?.appStoreUrl
    ? [{ label: 'App Store', note: 'BusTimeApp を公開中', href: busTimeApp.appStoreUrl, icon: <AppIcon src={busTimeApp.imageSrc ?? ''} /> }]
    : []),
  ...ALL_WORKS.map(work => ({
    label: work.name,
    note: work.kind === 'game' ? 'ブラウザゲーム' : 'Web サービス',
    href: work.url,
    icon: <AppIcon src={work.iconSrc} />,
  })),
  { label: 'メール', note: 'お問い合わせ', href: `mailto:${siteConfig.email}`, icon: <Mail strokeWidth={1.75} /> },
];

export function Hero() {
  return (
    <section id="hero" data-testid="hero-section" data-scroll-actor className={styles.hero}>
      <div className="home-inner">
        <div className={styles.title}>
          <h1>
            <span className="sr-only">{siteConfig.displayName}</span>
            <RyutoWordmark part="first" />
            <RyutoWordmark part="last" />
          </h1>
          <ScatteredIcons />
        </div>

        <div className={styles.intro}>
          <div>
            <p className={styles.role}>iOS & macOS Developer</p>
            <p className={styles.lead}>次のバスを調べる．集合駅を決める．<br />日々の小さな手間を，アプリで減らす．</p>
            <a className="home-link" href="#featured">作品を見る</a>
          </div>
          <ul className={styles.links} aria-label="公開している場所">
            {HERO_LINKS.map(link => {
              const isExternal = link.href.startsWith('https:');
              return (
                <li key={link.href}>
                  <a href={link.href} {...(isExternal ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
                    <span className={styles.icon} aria-hidden="true">{link.icon}</span>
                    <span>
                      <span className={styles.label}>{link.label}</span>
                      <small>{link.note}</small>
                      {isExternal && <span className="sr-only">（新しいタブで開きます）</span>}
                    </span>
                  </a>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </section>
  );
}
