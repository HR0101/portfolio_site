'use client';

import type { CSSProperties } from 'react';
import { AvailabilityBadge } from '../components/AvailabilityBadge';
import { useInView } from '../hooks/useInView';
import { staggerDelay } from '../lib/choreography';
import { Reveal } from '../components/Reveal';
import { ScrollTimeline } from '../components/ScrollTimeline';
import { SectionHeading } from '../components/SectionHeading';
import { SurfaceCard } from '../components/SurfaceCard';
import { siteConfig } from '../config/site';
import { PROFILE_FACTS, buildProfileSpecs, normalizeProfileFacts } from '../data/profile';
import { RecentMusic } from './RecentMusic';
import styles from './Profile.module.css';


// 名前・行は別々の交差監視で始め，親の Reveal と動きを重ねません．
const WORD_STEP_MS = 60;
const ROW_STEP_MS = 80;

export function Profile() {
  const identity = useInView<HTMLDivElement>();
  const specsEntrance = useInView<HTMLDivElement>();
  const profile = normalizeProfileFacts(PROFILE_FACTS);
  // ステータス・外部リンク・資格には専用の表示を使い，表との重複を避ける．
  const specs = buildProfileSpecs({
    ...profile, availability: undefined, socialLinks: [], credentials: [],
  }, siteConfig);

  return (
    <section id="profile" data-testid="profile-section" className={`relative isolate ${styles.section}`}>
      <div className="max-w-[1120px] mx-auto px-6 relative z-[1]">
        <SurfaceCard variant="float" className={styles.headingCard}>
          <SectionHeading
            label="04. Profile"
            title="プロフィール"
            align="start"
          />
        </SurfaceCard>
        <div className={styles.layout}>
          <div className={styles.identityColumn}>
            <SurfaceCard variant="float">
              <div ref={identity.ref} data-entered={identity.isInView} className={styles.identity}>
                {profile.japaneseName && (
                  <p className={styles.japaneseName}>
                    {profile.japaneseName.name}
                    {profile.japaneseName.reading && <span>（{profile.japaneseName.reading}）</span>}
                  </p>
                )}
                <p className={styles.displayName}>
                  <span className="sr-only">{siteConfig.displayName}</span>
                  <span aria-hidden="true">
                    {siteConfig.displayName.split(' ').map((word, index) => (
                      <span className={styles.wordMask} key={`${word}-${index}`}>
                        <span style={{ '--profile-delay': `${staggerDelay(index, { stepMs: WORD_STEP_MS })}ms` } as CSSProperties}>{word}</span>
                        {index < siteConfig.displayName.split(' ').length - 1 ? ' ' : ''}
                      </span>
                    ))}
                  </span>
                </p>
                <a className={`${styles.textLink} ${styles.handle} press-effect`} href={siteConfig.githubUrl} target="_blank" rel="noopener noreferrer">
                  <span className={styles.handleText}>@{siteConfig.githubUsername}</span>
                </a>
                <p className={styles.role}>{siteConfig.role}</p>
                <p className={styles.note}>
                  アプリを開くひと手間も，できるだけ減らしたい．
                  次のバスはホーム画面に，作業の終わりは Mac のノッチに表示しています．
                </p>
                <AvailabilityBadge availability={profile.availability} />
              </div>
            </SurfaceCard>
          </div>

          <div className={styles.content}>
            <SurfaceCard variant="float">
              <div ref={specsEntrance.ref} data-entered={specsEntrance.isInView}>
                <dl className={styles.specs} data-testid="profile-specs">
                  {specs.map(({ label, value, href }, index) => (
                    <div key={label} className={styles.row} style={{ '--profile-delay': `${staggerDelay(index, { stepMs: ROW_STEP_MS })}ms` } as CSSProperties}>
                      <dt>{label}</dt>
                      <dd>{href ? <a className={`${styles.textLink} press-effect`} href={href}>{value}</a> : value}</dd>
                    </div>
                  ))}
                </dl>
                {Boolean(profile.credentials?.length) && (
                  <div className={styles.additional}>
                    <h3>資格・受賞歴</h3>
                    <ul>{profile.credentials?.map((credential) => <li key={credential}>{credential}</li>)}</ul>
                  </div>
                )}
                {Boolean(profile.socialLinks?.length) && (
                  <div className={styles.additional}>
                    <h3>外部リンク</h3>
                    <ul className={styles.socialLinks}>
                      {profile.socialLinks?.map((link) => (
                        <li key={link.url}>
                          <a className={`${styles.textLink} press-effect`} href={link.url} target="_blank" rel="noopener noreferrer">{link.name} ↗</a>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </SurfaceCard>

            <RecentMusic />

            {profile.origin && (
              <Reveal variant="up">
                <SurfaceCard variant="float">
                  <div className={styles.narrative} data-testid="profile-origin">
                    <h3>原点</h3>
                    <p>{profile.origin}</p>
                  </div>
                </SurfaceCard>
              </Reveal>
            )}

            <SurfaceCard variant="float" className={styles.timeline}>
              <Reveal variant="up">
                <h3>開発の軌跡</h3>
                <p className={styles.timelineDescription}>スクロールに合わせて，これまでにつくってきたアプリの流れをたどれます．</p>
              </Reveal>
              <ScrollTimeline />
            </SurfaceCard>

            {profile.nextStep && (
              <Reveal variant="up">
                <SurfaceCard variant="float">
                  <div className={styles.narrative} data-testid="profile-next-step">
                    <h3>これから</h3>
                    <p>{profile.nextStep}</p>
                  </div>
                </SurfaceCard>
              </Reveal>
            )}
          </div>
        </div>

        <Reveal variant="up">
          <div className={styles.closing}>
            <SurfaceCard
              variant="float"
              className="inline-flex"
            >
              <a className={`${styles.textLink} press-effect`} href="#contact"><span>ご相談・ご質問は <span className={styles.closingArrow}>→</span> お問い合わせへ</span></a>
            </SurfaceCard>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
