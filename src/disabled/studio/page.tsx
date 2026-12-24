import type { Metadata } from 'next';
import { WALL_APPS, PLATFORM_LABELS, buildRepositoryUrl } from '../../data/apps';
import { WEB_WORKS, GAME_WORKS, type Work } from '../../data/works';
import { siteConfig } from '../../config/site';
import { Studio, type StudioEntry } from './studio';

export const metadata: Metadata = {
  title: '作品展示室 | Ryuto Hara',
  description: 'アプリ、Webサービス、ゲームをひとつの展示室で巡るインタラクティブ・ポートフォリオ。',
  alternates: { canonical: '/studio/' },
};

export default function StudioPage() {
  const apps: StudioEntry[] = WALL_APPS.map(app => ({
    name: app.name,
    text: app.tagline,
    meta: PLATFORM_LABELS[app.platform],
    image: app.screenshotSrc || app.imageSrc!,
    alt: app.screenshotAlt || app.name + 'のアイコン',
    href: app.detailHref || buildRepositoryUrl(siteConfig.githubUsername, app.repositories[0].name),
    link: app.detailHref ? '作品紹介を見る' : 'ソースコードを見る',
  }));
  const workEntry = (work: Work): StudioEntry => ({
    name: work.name,
    text: work.tagline,
    meta: work.tags.slice(0, 2).join(' / '),
    image: work.screenshotSrc,
    alt: work.screenshotAlt,
    href: work.detailHref || work.url,
    link: work.kind === 'game' ? 'ゲームで遊ぶ' : '作品紹介を見る',
    notice: work.notice,
  });
  return (
    <Studio
      sections={[
        { name: 'Apps', entries: apps },
        { name: 'Web', entries: WEB_WORKS.map(workEntry) },
        { name: 'Games', entries: GAME_WORKS.map(workEntry) },
        {
          name: 'About',
          entries: [
            {
              name: siteConfig.displayName,
              text: '情報工学を学びながら、SwiftでiPhoneとMacのアプリを企画・設計・開発しています。',
              meta: 'Developer',
              image: '/brand/rh-flight-white.svg',
              alt: 'RHのロゴ',
              href: siteConfig.githubUrl,
              link: 'GitHubを見る',
            },
          ],
        },
        {
          name: 'Contact',
          entries: [
            {
              name: 'Contact',
              text: '作品についての質問や制作のご相談はこちらへ。',
              meta: siteConfig.email,
              image: '/brand/rh-flight-white.svg',
              alt: 'RHのロゴ',
              href: 'mailto:' + siteConfig.email,
              link: 'メールを書く',
            },
          ],
        },
      ]}
    />
  );
}
