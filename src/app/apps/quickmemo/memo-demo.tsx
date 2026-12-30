'use client';

import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Ellipsis, Send } from 'lucide-react';
import { usePrefersReducedMotion } from '../../../hooks/usePrefersReducedMotion';
import { DEMO_TABS, INITIAL_SENT_COUNT, type DemoTab } from './demo-data';
import styles from './memo-demo.module.css';

// 項目がメモから入力欄へ動く時間と，AI が作業している時間（再現用の長さ）
const FLIGHT_MS = 420;
const FLIGHT_EASING = 'cubic-bezier(0.77, 0, 0.175, 1)';
const WORKING_MS = 1100;

type TabId = DemoTab['id'];

interface TabProgress {
  sentCount: number;
  isWorking: boolean;
}

type Progress = Record<TabId, TabProgress>;

const INITIAL_PROGRESS: Progress = {
  api: { sentCount: INITIAL_SENT_COUNT, isWorking: false },
  docs: { sentCount: INITIAL_SENT_COUNT, isWorking: false },
};

// チェックボックス．完了の印はアプリと同じ形にする
function CheckMark({ isDone }: { isDone: boolean }) {
  return (
    <svg className={styles.box} data-done={isDone} viewBox="0 0 16 16" aria-hidden="true">
      <rect x="1.5" y="1.5" width="13" height="13" rx="2" />
      {isDone && <path d="M4.6 8.4 7 10.8 11.4 5.4" />}
    </svg>
  );
}

// ターミナルの横に浮かぶメモの再現．ボタンか ⌥⌘↩ で，未完了の項目が上から 1 件ずつターミナルへ入る
export function MemoDemo() {
  const [activeId, setActiveId] = useState<TabId>('api');
  const [progress, setProgress] = useState(INITIAL_PROGRESS);
  const [announcement, setAnnouncement] = useState('');
  const isReduced = usePrefersReducedMotion();

  const stageRef = useRef<HTMLDivElement>(null);
  const promptRef = useRef<HTMLSpanElement>(null);
  const ghostRef = useRef<HTMLSpanElement>(null);
  const nextItemRef = useRef<HTMLSpanElement>(null);
  const flightRef = useRef<Animation | null>(null);
  const timersRef = useRef<Partial<Record<TabId, ReturnType<typeof setTimeout>>>>({});

  const clearTimers = useCallback(() => {
    Object.values(timersRef.current).forEach(timer => clearTimeout(timer));
    timersRef.current = {};
  }, []);

  useEffect(() => () => {
    clearTimers();
    flightRef.current?.cancel();
  }, [clearTimers]);

  const activeTab = DEMO_TABS.find(tab => tab.id === activeId) ?? DEMO_TABS[0];
  const { sentCount, isWorking } = progress[activeId];
  const remaining = activeTab.items.length - sentCount;
  const isEverythingSent = DEMO_TABS.every(tab => progress[tab.id].sentCount >= tab.items.length);

  // 送り終えた項目に印を付け，少し後に AI の返事を出す
  const markSent = (tab: DemoTab) => {
    const index = progress[tab.id].sentCount;
    const left = tab.items.length - index - 1;
    setProgress(current => ({ ...current, [tab.id]: { sentCount: index + 1, isWorking: true } }));
    setAnnouncement(left > 0 ? `${tab.id} のタブへ送りました．残り${left}件です．` : `${tab.id} の指示は，すべて送り終えました．`);
    clearTimeout(timersRef.current[tab.id]);
    timersRef.current[tab.id] = setTimeout(() => {
      setProgress(current => ({ ...current, [tab.id]: { ...current[tab.id], isWorking: false } }));
    }, WORKING_MS);
  };

  // 項目の文字を，メモから入力欄まで動かす
  const fly = async (text: string) => {
    const stage = stageRef.current;
    const ghost = ghostRef.current;
    const from = nextItemRef.current?.getBoundingClientRect();
    const to = promptRef.current?.getBoundingClientRect();
    if (isReduced || !stage || !ghost?.animate || !from || !to) return;
    const base = stage.getBoundingClientRect();
    ghost.textContent = text;
    const start = `translate(${from.left - base.left}px, ${from.top - base.top}px)`;
    const end = `translate(${to.left - base.left}px, ${to.top - base.top}px)`;
    flightRef.current = ghost.animate(
      [
        { transform: start, opacity: 1 },
        { transform: end, opacity: 1, offset: 0.85 },
        { transform: end, opacity: 0 },
      ],
      { duration: FLIGHT_MS, easing: FLIGHT_EASING },
    );
    try {
      await flightRef.current.finished;
    } catch {
      // 途中で取り消されたとき（画面を離れたときなど）は，何もしない
    }
  };

  const reset = () => {
    clearTimers();
    setProgress(INITIAL_PROGRESS);
    setAnnouncement('最初の状態に戻しました．');
  };

  const sendNext = async () => {
    if (flightRef.current?.playState === 'running') return;
    if (remaining <= 0) {
      if (isEverythingSent) reset();
      else selectTab(DEMO_TABS.find(tab => progress[tab.id].sentCount < tab.items.length)?.id ?? activeId);
      return;
    }
    await fly(activeTab.items[sentCount].text);
    // 動いている間に画面を離れたら，状態を変えない
    if (stageRef.current) markSent(activeTab);
  };

  const selectTab = (id: TabId) => {
    if (id === activeId || flightRef.current?.playState === 'running') return;
    setActiveId(id);
    setAnnouncement(`${id} のタブに切り替えました．`);
  };

  // アプリと同じキー．再現の中にフォーカスがあるときだけ受け取る
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Enter' || !event.metaKey || !event.altKey) return;
    event.preventDefault();
    void sendNext();
  };

  const otherTab = DEMO_TABS.find(tab => tab.id !== activeId) ?? DEMO_TABS[0];
  const buttonLabel = remaining > 0
    ? '次の項目を送る'
    : isEverythingSent ? '最初から試す' : `${otherTab.id} のタブに切り替える`;

  return (
    <div className={styles.demo} role="group" aria-label="QuickMemo の動きを試す" onKeyDown={handleKeyDown}>
      <div ref={stageRef} className={styles.stage} data-morph-target data-morph-surface>
        <div className={styles.terminal}>
          <div className={styles.tabBar} role="group" aria-label="ターミナルのタブ">
            <span className={styles.lights} aria-hidden="true"><i /><i /><i /></span>
            {DEMO_TABS.map(tab => (
              <button key={tab.id} type="button" aria-pressed={tab.id === activeId} onClick={() => selectTab(tab.id)}>
                {tab.id}<span className={styles.cli}> — {tab.cli}</span>
              </button>
            ))}
          </div>
          <div className={styles.screen}>
            <ol className={styles.log} aria-label={`${activeTab.id} のタブのやりとり`}>
              {activeTab.items.slice(0, sentCount).map((item, index) => (
                <li key={item.text}>
                  <p className={styles.request}>{item.text}{item.detail && <span>- {item.detail}</span>}</p>
                  {isWorking && index === sentCount - 1
                    ? <p className={styles.working}>作業中…</p>
                    : <p className={styles.answer}>{item.answer}</p>}
                </li>
              ))}
            </ol>
            <p className={styles.prompt} aria-hidden="true"><span ref={promptRef} className={styles.caret} /></p>
          </div>
        </div>

        <div className={styles.memo} data-tab={activeTab.id}>
          <div className={styles.memoBar}>
            <i className={styles.close} aria-hidden="true" />
            <i className={styles.label} aria-hidden="true" />
            <span>Memo · {activeTab.id}</span>
            {isWorking && <span className={styles.toast} aria-hidden="true">{remaining > 0 ? `送信しました（残り${remaining}件）` : 'すべて送信しました'}</span>}
            <Send size={14} aria-hidden="true" />
            <Ellipsis size={14} aria-hidden="true" />
          </div>
          <div className={styles.paper}>
            <p className={styles.memoTitle}>{activeTab.title}</p>
            <ul>
              {activeTab.items.map((item, index) => {
                const isDone = index < sentCount;
                return (
                  <li key={item.text} data-done={isDone}>
                    <CheckMark isDone={isDone} />
                    <span className="sr-only">{isDone ? '完了：' : '未完了：'}</span>
                    <span ref={index === sentCount ? nextItemRef : undefined} className={styles.itemText}>{item.text}</span>
                    {item.detail && <span className={styles.detail}>{item.detail}</span>}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
        <span ref={ghostRef} className={styles.ghost} aria-hidden="true" />
      </div>

      <div className={styles.controls}>
        <button type="button" className={`${styles.sendButton} press-effect`} onClick={() => void sendNext()}>
          {buttonLabel}
          {remaining > 0 && <kbd aria-label="option + command + return">⌥⌘↩</kbd>}
        </button>
        <p role="status" className={styles.status}>{announcement || 'タブを切り替えると，メモも入れ替わります．'}</p>
      </div>
      <p className={styles.caption}>このページ上での再現です．AI の返事は見本で，メモは「付箋」のテーマに合わせています．</p>
    </div>
  );
}
