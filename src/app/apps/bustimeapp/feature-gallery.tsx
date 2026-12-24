'use client';

import { useEffect, useRef, useState } from 'react';
import { Screenshot } from './screenshot';
import { useContentMotion } from '../../../hooks/useContentMotion';
import styles from './product.module.css';

const features = [
  { id: 'timetable', label: '次の便・時刻表', title: 'あと何分。ほかの便は。', copy: 'ホームでは、おすすめの便の発着時刻と残り時間を。時刻表では、その日の便を一覧に。直行か経由かも、印で見分けられます。', shots: [{ image: 'next-bus', alt: '朝のホーム画面。おすすめの便は8時00分発、あと8分。このあとの3便も表示', caption: 'おすすめの便と、このあとの便' }, { image: 'timetable', alt: '朝の時刻表画面。8時の00分・10分・20分・30分の便が青い枠で囲まれている', caption: '一日の便を一覧に' }] },
  { id: 'notify', label: '出発前の通知', title: '乗る便を決めたら、忘れずに。', copy: '便ごとに5分前・10分前・15分前の通知を選択。よく乗る便は「いつもの便」に登録すると、その便が走る平日に毎回知らせます。', shots: [{ image: 'notify', alt: '13時08分の便の通知設定。5分前、10分前、15分前の選択肢と、いつもの便への登録', caption: '通知のタイミングを選ぶ' }, { image: 'notifications', alt: '設定した通知の一覧。18時11分発の便のLive Activityと、5分前の通知を表示', caption: '設定した通知を確認' }] },
  { id: 'live', label: 'Live Activity', title: 'アプリの外でも、次のバスへ。', copy: 'ロック画面とDynamic Islandに、便の出発時刻と残り時間を表示。1本あとの便への切り替えも、その場でできます。', shots: [{ image: 'live-lockscreen', alt: 'iPhoneのロック画面にBusTimeAppの18時11分発の便と残り11分を表示', caption: 'ロック画面' }, { image: 'live-island', alt: '展開されたDynamic IslandにBusTimeAppの18時11分発の便と残り11分を表示', caption: 'Dynamic Island' }] },
  { id: 'holiday', label: '運休日の案内', title: '運休の日は、次に走る日へ。', copy: 'バスが走るのは平日だけ。土日祝に開くと運休を知らせ、次に運行する日の便を案内します。', shots: [{ image: 'holiday-home', alt: '土曜日のホーム画面。この日は運休ですと知らせ、7月21日6時11分発の便を案内', caption: '運休と、次の便' }, { image: 'holiday-timetable', alt: '土曜日の時刻表画面。運休のため、次の運行日の7月21日の便を表示', caption: '次の運行日の時刻表' }] },
  { id: 'large', label: '大きな文字', title: '自分の読みやすさで、使う。', copy: '文字を大きくした状態でも、経路や残り時間、時刻表を確認できます。日々使う画面だから、読みやすさにも配慮しています。', shots: [{ image: 'large-home', alt: '文字サイズを大きくしたBusTimeAppのホーム画面', caption: 'ホームの文字サイズ' }, { image: 'large-timetable', alt: '文字サイズを大きくしたBusTimeAppの時刻表画面', caption: '時刻表の文字サイズ' }] },
  { id: 'languages', label: 'English・中文', title: 'いつもの案内を、使う人の言葉で。', copy: '日本語に加え、英語・中国語の画面も用意。検索条件や案内をそれぞれの言葉で表示します。', shots: [{ image: 'english', alt: '英語のBusTimeAppのホーム画面。Today、Depart、Recommendedを表示', caption: 'English' }, { image: 'chinese', alt: '中国語のBusTimeAppのホーム画面。今天、出发、推荐班次を表示', caption: '中文' }] },
  { id: 'settings', label: 'はじめ方・設定', title: 'はじめてでも、自分らしく。', copy: 'チュートリアルで使い方を案内し、設定では背景の種類や表示モード、カードの濃さを選べます。毎日の使い心地を、自分に合わせられます。', shots: [{ image: 'tutorial', alt: 'BusTimeAppのはじめに画面。行き先の選び方を案内', caption: 'はじめての案内' }, { image: 'settings', alt: 'Live Activity、運休前日のお知らせ、表示モード、背景、カードの濃さを選ぶ設定画面', caption: '使い心地を調整' }] },
];

export function FeatureGallery() {
  const [active, setActive] = useState('timetable');
  const copyRef = useContentMotion<HTMLDivElement>(active);
  const trackRef = useRef<HTMLDivElement>(null);
  const glassRef = useRef<HTMLSpanElement>(null);
  const motionRef = useRef<Animation | null>(null);
  const targetRef = useRef<{ left: number; width: number; height: number } | null>(null);

  useEffect(() => {
    const track = trackRef.current;
    const glass = glassRef.current;
    if (!track || !glass) return;
    const updateGlass = (animate: boolean) => {
      const button = track.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
      if (!button) return;
      const next = { left: button.offsetLeft, width: button.offsetWidth, height: button.offsetHeight };
      const previous = targetRef.current;
      if (previous && previous.left === next.left && previous.width === next.width && previous.height === next.height) return;
      // Capture the current visual position so rapid selections continue smoothly.
      const current = getComputedStyle(glass);
      const from = { left: current.left, width: current.width, transform: current.transform };
      motionRef.current?.cancel();
      Object.assign(glass.style, { left: `${next.left}px`, width: `${next.width}px`, height: `${next.height}px`, opacity: '1' });
      targetRef.current = next;
      if (!animate || !previous || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      motionRef.current = glass.animate([
        { ...from, offset: 0 },
        { transform: 'scale(1.09, 1.14)', offset: .22 },
        { left: `${next.left}px`, width: `${next.width}px`, transform: 'scale(1.025, 1.04)', offset: .76 },
        { left: `${next.left}px`, width: `${next.width}px`, transform: 'scale(1)', offset: 1 },
      ], { duration: 620, easing: 'cubic-bezier(.4, 0, .2, 1)' });
    };
    updateGlass(true);
    const observer = new ResizeObserver(() => updateGlass(false));
    observer.observe(track);
    for (const button of track.querySelectorAll('button')) observer.observe(button);
    return () => observer.disconnect();
  }, [active]);

  const feature = features.find(item => item.id === active)!;
  return <div className={styles.featureGallery}>
    <div id="bustime-feature" className={styles.featurePanel}>
      <div ref={copyRef} className={styles.featureCopy} aria-live="polite" aria-atomic="true"><h3>{feature.title}</h3><p>{feature.copy}</p></div>
      <div className={styles.featureScreens} key={feature.id}>{feature.shots.map(shot => <Screenshot key={shot.image} {...shot} />)}</div>
    </div>
    <div className={styles.featureButtons} role="group" aria-label="BusTimeAppの機能を選ぶ">
      <div className={styles.featureButtonTrack} ref={trackRef}>
        <span className={styles.featureGlass} ref={glassRef} aria-hidden="true" />
        {features.map(item => <button type="button" key={item.id} aria-pressed={active === item.id} aria-controls="bustime-feature" onClick={() => setActive(item.id)}>{item.label}</button>)}
      </div>
    </div>
    <p className={styles.captureNote}>画面を選ぶと拡大できます。日時・便は撮影時のものです。</p>
  </div>;
}
