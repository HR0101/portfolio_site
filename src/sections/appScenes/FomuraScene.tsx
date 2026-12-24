"use client";

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pause, Play } from 'lucide-react';
import { isMotionPaused, subscribeMotionPreference } from '../../lib/motionPreference';
import styles from './AppScenes.module.css';

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

// 判定画面の録画を左端いっぱいに流し，右に統計の画面から切り出した図を置く
export function FomuraScene({ poster, posterAlt, children }: { poster: string; posterAlt: string; children: ReactNode }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);

  // 自動で流すのは，動きを減らす設定でも「動きを止める」でもないときだけ
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const media = matchMedia(REDUCED_MOTION_QUERY);
    const sync = () => {
      if (media.matches || isMotionPaused()) video.pause();
      else void video.play().catch(() => setPlaying(false));
    };
    sync();
    media.addEventListener('change', sync);
    const unsubscribeMotion = subscribeMotionPreference(sync);
    return () => {
      media.removeEventListener('change', sync);
      unsubscribeMotion();
      video.pause();
    };
  }, []);

  const toggle = () => {
    const video = videoRef.current;
    if (!video) return;
    if (!video.paused) {
      video.pause();
      return;
    }
    setFailed(false);
    void video.play().catch(() => setFailed(true));
  };

  return (
    <div className={styles.fomura} data-testid="app-scene-fomura">
      <div className={styles.judge}>
        <video
          ref={videoRef}
          src="/projects/fomura-screens/live.mp4"
          poster={poster}
          width={600}
          height={1304}
          muted
          loop
          playsInline
          preload="none"
          aria-label={posterAlt}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onError={() => setFailed(true)}
        />
      </div>

      <div className={styles.fomuraBoard}>
        <img src="/projects/fomura-screens/week.webp" alt="今週の記録．2セッション，合計22レップ，平均スコア87.7" width={1110} height={233} decoding="async" className={styles.weekStats} />
        <img src="/projects/fomura-screens/score-trend.webp" alt="スコアの推移．スクワットの点数が80点台で少しずつ上がる折れ線グラフ" width={1110} height={895} decoding="async" className={styles.scoreTrend} />
        <div className={styles.fomuraText}>
          {children}
          <div className={styles.sceneNote}>
            <button type="button" className={`${styles.playToggle} press-effect`} aria-label={`Fomura の判定画面の録画を${playing ? '一時停止' : '再生'}`} onClick={toggle}>
              {playing ? <Pause size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
              {playing ? '一時停止' : '再生'}
            </button>
            <p role="status">{failed ? '録画を再生できませんでした．' : ''}</p>
          </div>
          <p className={styles.captureNote}>
            カメラの代わりに見本の骨格の動きを読み込ませ，シミュレータで撮影しました．回数とスコアはアプリが計算した値で，統計の記録も見本です．
          </p>
        </div>
      </div>
    </div>
  );
}
