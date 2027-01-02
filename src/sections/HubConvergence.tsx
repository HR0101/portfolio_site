"use client";

import { useCallback, useEffect, useRef, useState } from 'react';
import { useTimeExhibit } from '../hooks/useTimeExhibit';
import { getHubFrame, getHubInterruptedProgress, getHubMotionFrames, getHubPoint, getHubStationLabel, hubDestination, hubManualMoveMs, hubManualTimes, hubRepresentativePhase, hubResultLabels, hubRoutes } from '../lib/hubRoutes';
import styles from './HubConvergence.module.css';

// EkiHub の「3 つの駅から集合駅へ」路線図（2026-11-30 にホームの Works から EkiHub の紹介ページへ移した．見た目と動きは同じ）
// 固定の検索例を説明する図．移動時間や現在位置は表現しない．
export function HubConvergence() {
  const points = useRef<(SVGGElement | null)[]>([]);
  const currentProgress = useRef(1);
  const manualMotion = useRef<{ animations: Animation[]; from: number; to: number } | null>(null);
  const [instant, setInstant] = useState(false);
  const paintProgress = useCallback((progress: number) => {
    currentProgress.current = progress;
    hubRoutes.forEach((route, index) => {
      const point = getHubPoint(route, progress);
      const node = points.current[index];
      if (node) node.style.transform = `translate(${point.x}px, ${point.y}px)`;
    });
  }, []);
  const paint = useCallback((frame: ReturnType<typeof getHubFrame>) => {
    if (!manualMotion.current) paintProgress(frame.progress);
  }, [paintProgress]);
  const exhibit = useTimeExhibit(getHubFrame, hubManualTimes, hubRepresentativePhase, paint);
  const labels = ['出発', '移動', '集合'];

  const cancelMotion = useCallback(() => {
    const motion = manualMotion.current;
    if (!motion) return currentProgress.current;
    const animation = motion.animations[0];
    const timing = animation?.effect?.getComputedTiming();
    const progress = getHubInterruptedProgress(motion.from, motion.to, timing?.progress ?? (animation?.playState === 'finished' ? 1 : 0));
    motion.animations.forEach(animation => animation.cancel());
    manualMotion.current = null;
    paintProgress(progress);
    return progress;
  }, [paintProgress]);

  const selectPhase = (phase: number, keyboard: boolean) => {
    const from = cancelMotion();
    const immediate = keyboard || exhibit.reduced;
    setInstant(immediate);
    exhibit.select(phase);
    if (immediate) return;
    const to = getHubFrame(hubManualTimes[phase]).progress;
    const easing = getComputedStyle(exhibit.containerRef.current!).getPropertyValue('--site-ease').trim();
    const animations = hubRoutes.flatMap((route, index) => {
      const node = points.current[index];
      return node ? [node.animate(getHubMotionFrames(route, from, to), { duration: hubManualMoveMs, easing })] : [];
    });
    const motion = { animations, from, to };
    manualMotion.current = motion;
    void Promise.all(animations.map(animation => animation.finished)).then(() => {
      if (manualMotion.current !== motion) return;
      manualMotion.current = null;
      paintProgress(to);
    }).catch(() => { /* 新しい入力や画面外への移動で取り消した． */ });
  };

  useEffect(() => {
    if (!exhibit.available || exhibit.reduced) cancelMotion();
  }, [exhibit.available, exhibit.reduced, cancelMotion]);

  useEffect(() => () => { manualMotion.current?.animations.forEach(animation => animation.cancel()); }, []);

  return (
    <div ref={exhibit.containerRef} className={styles.exhibit} data-testid="ekihub-route-exhibit" data-phase={exhibit.phase} data-instant={instant || exhibit.reduced} data-reduced={exhibit.reduced}>
      <p className={styles.title}>それぞれの駅から，集合候補へ．</p>
      <svg viewBox="0 0 376 252" className={styles.diagram} role="img" aria-label="東京・川崎・船橋から集合候補の豊洲へ集まる説明図">
        {hubRoutes.map((route, index) => {
          const end = getHubPoint(route, 1);
          const label = getHubStationLabel(route);
          return <g key={route.name}>
            <path className={styles.route} d={`M ${route.start.x} ${route.start.y} Q ${route.control.x} ${route.control.y} ${hubDestination.x} ${hubDestination.y}`} />
            <circle className={styles.station} cx={route.start.x} cy={route.start.y} r="5" />
            <text x={label.x} y={label.y} textAnchor="middle">{route.name}</text>
            <g ref={node => { points.current[index] = node; }} style={{ transform: `translate(${end.x}px, ${end.y}px)` }} aria-hidden="true">
              <circle className={styles.traveller} r="5" />
            </g>
          </g>;
        })}
        <circle className={styles.resultRing} cx={hubDestination.x} cy={hubDestination.y} r="18" />
        <circle className={styles.destination} cx={hubDestination.x} cy={hubDestination.y} r="8" />
        <text className={styles.destinationName} x={hubResultLabels.name.x} y={hubResultLabels.name.y} textAnchor="middle">豊洲</text>
        <text className={styles.candidateLabel} x={hubResultLabels.caption.x} y={hubResultLabels.caption.y} textAnchor="middle">集合候補駅</text>
      </svg>
      <div className={styles.controls}>
        <div role="group" aria-label="路線図の工程を選択">
          {labels.map((label, index) => <button type="button" key={label} className="press-effect" aria-pressed={exhibit.phase === index} onClick={event => selectPhase(index, event.detail === 0)}>{label}</button>)}
        </div>
        <button type="button" className="press-effect" aria-label="路線図の自動再生" aria-pressed={exhibit.requested && !exhibit.reduced} disabled={exhibit.reduced} onClick={event => { cancelMotion(); setInstant(event.detail === 0 || exhibit.reduced); exhibit.toggle(); }}>{exhibit.reduced ? '工程を選んで見る' : exhibit.requested ? '一時停止' : '再生'}</button>
      </div>
      <p className={styles.caption}>説明用に単純化した例です．実際の画面・データではありません．駅の組み合わせは掲載画面から抜粋し，線路や移動の速さは再現していません．ライブの利用者位置ではありません．</p>
    </div>
  );
}
