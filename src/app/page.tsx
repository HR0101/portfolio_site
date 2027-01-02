import './home.css';
import { Hero } from '../sections/Hero';
import { About } from '../sections/About';
import { Skills } from '../sections/Skills';
import { Projects } from '../sections/Projects';
import { Works } from '../sections/Works';
import { GitHubActivity } from '../sections/GitHubActivity';
import { Contact } from '../sections/Contact';
import { Profile } from '../sections/Profile';
import { NotesTeaser } from '../sections/NotesTeaser';
import { LabTeaser } from '../sections/LabTeaser';
import { PuddleBackdrop } from '../components/animations/puddle/PuddleBackdrop';
import { siteConfig } from '../config/site';
import { FEATURES } from '../config/features';
import { buildRepositoryUrl, PLATFORM_LABELS, SWIFT_APPS } from '../data/apps';
import { PROFILE_FACTS, buildProfilePersonProperties } from '../data/profile';


// 検索エンジン向けの構造化データ（Person と，公開しているアプリの一覧）
function buildStructuredData() {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Person',
        '@id': `${siteConfig.siteUrl}/#person`,
        name: siteConfig.displayName,
        url: siteConfig.siteUrl,
        email: `mailto:${siteConfig.email}`,
        jobTitle: siteConfig.role,
        ...buildProfilePersonProperties(PROFILE_FACTS, siteConfig),
        knowsAbout: ['Swift', 'SwiftUI', 'iOS', 'macOS', 'Python', 'C', 'Arduino'],
      },
      {
        '@type': 'WebSite',
        '@id': `${siteConfig.siteUrl}/#website`,
        url: siteConfig.siteUrl,
        name: `${siteConfig.displayName} | iOS & macOS App Portfolio`,
        description: siteConfig.description,
        inLanguage: 'ja',
        author: { '@id': `${siteConfig.siteUrl}/#person` },
      },
      {
        '@type': 'ItemList',
        name: 'つくったアプリ',
        numberOfItems: SWIFT_APPS.length,
        itemListElement: SWIFT_APPS.map((app, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          item: {
            '@type': 'SoftwareApplication',
            name: app.name,
            description: app.tagline,
            applicationCategory: 'UtilitiesApplication',
            operatingSystem: PLATFORM_LABELS[app.platform],
            programmingLanguage: 'Swift',
            author: { '@id': `${siteConfig.siteUrl}/#person` },
            image: app.imageSrc
              ? new URL(app.imageSrc, siteConfig.siteUrl).toString()
              : undefined,
            installUrl: app.appStoreUrl,
            codeRepository: buildRepositoryUrl(
              siteConfig.githubUsername,
              app.repositories[0].name,
            ),
            sameAs: app.repositories.map((repository) =>
              buildRepositoryUrl(siteConfig.githubUsername, repository.name),
            ),
          },
        })),
      },
    ],
  };
}

// ランディングページ：全セクションを順に描画する
export default function HomePage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(buildStructuredData()) }}
      />
      {/* 雨の東京は Hero だけに敷く．下の面に溶けきった所（data-puddle-end）で描くのをやめる */}
      <PuddleBackdrop variant="page" />
      <div className="puddle-content-flow">
        <Hero />
        <div className="plain-flow">
          <span className="puddle-end" data-puddle-end aria-hidden="true" />
          <Projects />
          <Works />
          <div className="about-columns">
            <About />
            <Profile />
          </div>
          {FEATURES.lab && <LabTeaser />}
          <Skills />
          <GitHubActivity />
          {FEATURES.notes && <NotesTeaser />}
          <Contact />
        </div>
      </div>
    </>
  );
}
