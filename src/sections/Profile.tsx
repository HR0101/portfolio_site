import { AvailabilityBadge } from '../components/AvailabilityBadge';
import { ScrollTimeline } from '../components/ScrollTimeline';
import { siteConfig } from '../config/site';
import { PROFILE_FACTS, buildProfileSpecs, normalizeProfileFacts } from '../data/profile';
import { RecentMusic } from './RecentMusic';
import styles from './Profile.module.css';

// 自己紹介の右に置く基本の表．本人が確認した事実（PROFILE_FACTS）が入った項目だけが増える
export function ProfileSpecs() {
  const profile = normalizeProfileFacts(PROFILE_FACTS);
  // ステータスと外部リンク・資格には専用の表示を使い，表との重複を避ける
  const specs = buildProfileSpecs({
    ...profile, availability: undefined, socialLinks: [], credentials: [],
  }, siteConfig);

  return (
    <div id="profile" data-testid="profile-section" className={styles.profile}>
      {profile.japaneseName && (
        <p className={styles.japaneseName}>
          {profile.japaneseName.name}
          {profile.japaneseName.reading && <span>（{profile.japaneseName.reading}）</span>}
        </p>
      )}
      <dl data-testid="profile-specs">
        {specs.map(({ label, value, href }) => (
          <div key={label}>
            <dt>{label}</dt>
            {/* 「／」で並べた値は，1 つずつ行を分ける（行の途中で折り返して，区切りだけが行頭に来ないようにする） */}
            {href
              ? <dd><a href={href}>{value}</a></dd>
              : value.split('／').map(part => <dd key={part}>{part.trim()}</dd>)}
          </div>
        ))}
        {Boolean(profile.credentials?.length) && (
          <div>
            <dt>資格・受賞歴</dt>
            {profile.credentials?.map(credential => <dd key={credential}>{credential}</dd>)}
          </div>
        )}
        {Boolean(profile.socialLinks?.length) && (
          <div>
            <dt>外部リンク</dt>
            {profile.socialLinks?.map(link => (
              <dd key={link.url}><a href={link.url} target="_blank" rel="noopener noreferrer">{link.name} ↗</a></dd>
            ))}
          </div>
        )}
      </dl>
      <AvailabilityBadge availability={profile.availability} />
    </div>
  );
}

// 開発の軌跡と，最近聴いた曲．曲を取れないときは左の列だけになる
export function Profile() {
  const profile = normalizeProfileFacts(PROFILE_FACTS);
  return (
    <div className={styles.records}>
      <div>
        {profile.origin && (
          <div className={styles.narrative} data-testid="profile-origin">
            <h3>原点</h3>
            <p>{profile.origin}</p>
          </div>
        )}
        <h2 className="home-subheading">開発の軌跡</h2>
        <ScrollTimeline />
        {profile.nextStep && (
          <div className={styles.narrative} data-testid="profile-next-step">
            <h3>これから</h3>
            <p>{profile.nextStep}</p>
          </div>
        )}
      </div>
      <RecentMusic />
    </div>
  );
}
