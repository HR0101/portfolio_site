"use client";

import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { Pause, Play } from 'lucide-react';
import { PixelGhost } from '../../app/apps/subghost/pixel-ghost';
import { useOnScreen } from '../../hooks/useInView';
import { usePrefersReducedMotion } from '../../hooks/usePrefersReducedMotion';
import styles from './AppScenes.module.css';

type NotchState = 'idle' | 'working' | 'done';

interface NotchStep {
  state: NotchState;
  // この段でターミナルに積む行と，受け取るフックイベント
  line?: string;
  event?: string;
  // 次の段へ進むまでの時間（ミリ秒）
  hold: number;
}

const NOTCH_STEPS: readonly NotchStep[] = [
  { state: 'idle', hold: 1200 },
  { state: 'working', line: '> メニューの余白をそろえて', event: 'UserPromptSubmit', hold: 1900 },
  { state: 'working', line: '  Read src/components/Navbar.tsx', event: 'PreToolUse', hold: 1700 },
  { state: 'working', line: '  Edit src/components/Navbar.tsx', event: 'PostToolUse', hold: 1700 },
  { state: 'done', line: '  上下の余白を 12px にそろえました', event: 'Stop', hold: 4200 },
];
// 動きを止めている人に見せる段（完了の通知が出ている状態）
const STILL_STEP = NOTCH_STEPS.length - 1;
const STATE_LABELS: Record<NotchState, string> = { idle: '待機中', working: 'Working', done: 'Done' };

// 小さな窓に出す，いちばん新しいやり取りの数
const VISIBLE_EVENT_COUNT = 2;

function WindowBar({ title }: { title: string }) {
  return (
    <span className={styles.windowBar}>
      <i /><i /><i />
      <span>{title}</span>
    </span>
  );
}

// Mac のメニューバーとノッチの小さな再現．フックの受信から完了までを見せる（画面に出ている間だけ進む）
export function SubghostScene({ children }: { children: ReactNode }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const onScreen = useOnScreen(rootRef);
  const reduced = usePrefersReducedMotion();
  const [stepIndex, setStepIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const step = NOTCH_STEPS[stepIndex];
  const events = NOTCH_STEPS.slice(0, stepIndex + 1).filter(item => item.event).slice(-VISIBLE_EVENT_COUNT);

  useEffect(() => {
    if (!reduced) return;
    setPlaying(false);
    setStepIndex(STILL_STEP);
  }, [reduced]);

  useEffect(() => {
    if (!playing || !onScreen) return;
    const timer = window.setTimeout(() => setStepIndex(index => (index + 1) % NOTCH_STEPS.length), step.hold);
    return () => window.clearTimeout(timer);
  }, [playing, onScreen, step]);

  // 完了の段から再生し直すときは，押してすぐ動きが見えるように最初の段から始める
  const togglePlaying = () => {
    if (!playing && stepIndex === STILL_STEP) setStepIndex(0);
    setPlaying(!playing);
  };

  return (
    <>
      <div ref={rootRef} className={styles.demo} data-scene="subghost" data-testid="app-scene-subghost" aria-hidden="true">
        <div className={styles.menuBar}>
          <div className={styles.notch} data-state={step.state}>
            <PixelGhost size={20} idPrefix="scene-notch" />
            <span>portfolio_site</span>
            <strong>{STATE_LABELS[step.state]}</strong>
          </div>
        </div>
        <div className={styles.terminal}>
          <WindowBar title="portfolio_site — claude" />
          {events.length === 0 && <p>$ claude</p>}
          {events.map(item => (
            <Fragment key={item.event}>
              <p className={styles.logLine}>{item.line?.trim()}</p>
              <p>› hook <b>{item.event}</b> → {item.state === 'done' ? <em>Done</em> : 'Working'}</p>
            </Fragment>
          ))}
        </div>
      </div>
      <p className={`home-note ${styles.note}`}>ノッチとターミナルは，この画面での再現です．</p>
      <div className={styles.controls}>
        <button type="button" className={styles.playToggle} aria-label={`Subghost の再現を${playing ? '一時停止' : '再生'}`} onClick={togglePlaying}>
          {playing ? <Pause size={15} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />}
          {playing ? '一時停止' : '再生'}
        </button>
        {children}
      </div>
    </>
  );
}
