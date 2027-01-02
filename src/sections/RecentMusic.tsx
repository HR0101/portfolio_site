'use client';

import { useEffect, useState } from 'react';
import { useInView } from '../hooks/useInView';
import { resizeArtworkUrl, type RecentTrack } from '../lib/edge/appleMusic';
import { fetchRecentMusic, type RecentMusicResponse } from '../services/musicService';
import styles from './RecentMusic.module.css';

// 自己紹介の表を監視し，そこまで読み進めたときに取得する（取れるまでは枠も高さも出さない）
export const RECENT_MUSIC_OBSERVER_SELECTOR = '[data-testid="profile-specs"]';
// 隣の「開発の軌跡」と高さがそろう数だけ見せる
const VISIBLE_TRACK_COUNT = 7;
// 44px のジャケットを 2 倍の細かさで出すための取得サイズ
const ARTWORK_SIZE = 96;

function TrackText({ track }: { track: RecentTrack }) {
  return (
    <>
      {track.artworkUrl
        ? <img src={resizeArtworkUrl(track.artworkUrl, ARTWORK_SIZE)} alt="" width={44} height={44} loading="lazy" decoding="async" />
        : <span className={styles.blank} aria-hidden="true" />}
      <span className={styles.text}>
        <span className={styles.title}>{track.title}</span>
        <span className={styles.artist}>{track.artist}</span>
      </span>
    </>
  );
}

// 最近聴いた曲．押すと Apple Music で開く．取れなかったときは何も出さない
export function RecentMusic() {
  const { isInView } = useInView<HTMLDListElement>(0, false, RECENT_MUSIC_OBSERVER_SELECTOR, '200px');
  const [data, setData] = useState<RecentMusicResponse | null>(null);

  useEffect(() => {
    if (!isInView) return;
    let active = true;
    void fetchRecentMusic().then((result) => {
      if (active) setData(result);
    });
    return () => { active = false; };
  }, [isInView]);

  if (!data || data.apiStatus !== 'success' || data.tracks.length === 0) return null;

  return (
    <div data-testid="recent-music">
      <h2 className="home-subheading">最近聴いた曲</h2>
      <ol className={styles.tracks}>
        {data.tracks.slice(0, VISIBLE_TRACK_COUNT).map((track, index) => (
          <li key={`${index}-${track.title}-${track.artist}`}>
            {track.url ? (
              <a href={track.url} className={styles.row} target="_blank" rel="noopener noreferrer" aria-label={`${track.title}（${track.artist}）を Apple Music で開く`}>
                <TrackText track={track} />
              </a>
            ) : (
              <div className={styles.row}><TrackText track={track} /></div>
            )}
          </li>
        ))}
      </ol>
      <p className="home-note">Apple Music の再生履歴です．</p>
    </div>
  );
}
