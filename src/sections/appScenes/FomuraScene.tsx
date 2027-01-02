"use client";

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pause, Play } from 'lucide-react';
import { useOnScreen } from '../../hooks/useInView';
import { usePrefersReducedMotion } from '../../hooks/usePrefersReducedMotion';
import styles from './AppScenes.module.css';

// 判定画面の録画．見切れない上半分を大きく見せ，画面に出ている間だけ流す
export function FomuraScene({ poster, posterAlt, children }: { poster: string; posterAlt: string; children: ReactNode }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const onScreen = useOnScreen(rootRef);
  const reduced = usePrefersReducedMotion();
  const [playing, setPlaying] = useState(false);
  // 見ている人が自分で止めたら，画面に戻ってきても勝手に流さない
  const [stopped, setStopped] = useState(false);
  const [failed, setFailed] = useState(false);

  // 自動で流すのは，動きを減らす設定でも「動きを止める」でもないときだけ．
  // その設定の間も，ボタンで流した録画はここでは止めない
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (!onScreen || stopped) video.pause();
    else if (!reduced) void video.play().catch(() => setPlaying(false));
  }, [onScreen, reduced, stopped]);

  // 見ている途中で動きを止める設定に変わったら，録画も止める
  useEffect(() => {
    if (reduced) videoRef.current?.pause();
  }, [reduced]);

  const toggle = () => {
    const video = videoRef.current;
    if (!video) return;
    if (!video.paused) {
      setStopped(true);
      video.pause();
      return;
    }
    setStopped(false);
    setFailed(false);
    void video.play().catch(() => setFailed(true));
  };

  return (
    <>
      <div ref={rootRef} className={`${styles.demo} ${styles.judge}`} data-testid="app-scene-fomura">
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
      <p className={`home-note ${styles.note}`} role="status">
        {failed ? '録画を再生できませんでした．' : 'シミュレータで撮影しました．骨格の動きは見本です．'}
      </p>
      <div className={styles.controls}>
        <button type="button" className={styles.playToggle} aria-label={`Fomura の判定画面の録画を${playing ? '一時停止' : '再生'}`} onClick={toggle}>
          {playing ? <Pause size={15} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />}
          {playing ? '一時停止' : '再生'}
        </button>
        {children}
      </div>
    </>
  );
}
