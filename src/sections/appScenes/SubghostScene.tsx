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

// 隣で動いている別のセッション（ノッチを見れば，どの窓も開かずに済むことを示す例）
const OTHER_SESSIONS = [
  { id: 'codex', title: 'subghost — codex', command: '$ codex', request: '> README の手順を直して', event: 'Stop' },
  { id: 'handout', title: 'handout — claude', command: '$ claude', request: '> 図の番号をそろえて', event: 'Stop' },
] as const;

function WindowBar({ title }: { title: string }) {
  return (
    <span className={styles.windowBar}>
      <i /><i /><i />
      <span>{title}</span>
    </span>
  );
}

// 帯の上端を Mac のメニューバーとノッチに見立て，フックの受信から完了の通知までを再現する（画面に出ている間だけ進む）
export function SubghostScene({ children }: { children: ReactNode }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const onScreen = useOnScreen(rootRef);
  const reduced = usePrefersReducedMotion();
  const [stepIndex, setStepIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const step = NOTCH_STEPS[stepIndex];
  const events = NOTCH_STEPS.slice(0, stepIndex + 1).filter(item => item.event);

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
    <div ref={rootRef} className={styles.subghost} data-testid="app-scene-subghost">
      <div className={styles.menuBar} aria-hidden="true">
        <div className={styles.notch} data-state={step.state}>
          <PixelGhost size={26} idPrefix="scene-notch" />
          <span className={styles.notchText}>
            <span>claude · ~/portfolio_site</span>
            <strong>{STATE_LABELS[step.state]}</strong>
          </span>
        </div>
      </div>
      <div className={styles.banner} data-visible={step.state === 'done'} aria-hidden="true">
        <PixelGhost size={26} idPrefix="scene-banner" />
        <span><strong>Subghost</strong>claude のタスクが完了しました</span>
      </div>

      <div className={styles.desktop} aria-hidden="true">
        {OTHER_SESSIONS.map(session => (
          <div key={session.id} className={styles.terminal} data-window={session.id}>
            <WindowBar title={session.title} />
            <p>{session.command}</p>
            <p>{session.request}</p>
            <p>› hook <b>{session.event}</b> → <em>Done</em></p>
          </div>
        ))}
        <div className={styles.terminal} data-window="main">
          <WindowBar title="portfolio_site — claude" />
          <p>$ claude</p>
          {events.map(item => (
            <Fragment key={item.event}>
              <p className={styles.logLine}>{item.line}</p>
              <p>› hook <b>{item.event}</b> → {item.state === 'done' ? <em>Done</em> : 'Working'}</p>
            </Fragment>
          ))}
          {step.state === 'idle' && <p className={styles.logLine}>&gt;</p>}
        </div>
      </div>

      <div className={styles.subghostText}>
        {children}
        <div className={styles.sceneNote}>
          <button type="button" className={`${styles.playToggle} press-effect`} aria-label={`Subghost の再現を${playing ? '一時停止' : '再生'}`} onClick={togglePlaying}>
            {playing ? <Pause size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
            {playing ? '一時停止' : '再生'}
          </button>
          <p>ノッチ・通知・ターミナルは，すべてこの画面での再現です．</p>
        </div>
      </div>
    </div>
  );
}
