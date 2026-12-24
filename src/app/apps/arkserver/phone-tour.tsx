'use client';

import { useEffect, useRef, type KeyboardEvent } from 'react';
import {
  Check,
  Pause,
  Film,
  Layers,
  LayoutGrid,
  Lock,
  Play,
  RadioTower,
  Smartphone,
  type LucideIcon,
} from 'lucide-react';
import { TOUR_INTERVAL_MS, useAutoTour } from './use-auto-tour';
import { SCREEN_DIR, SCREENSHOT_WIDTH } from './screen-assets';
import styles from './product.module.css';
import { MotionTabs } from '../../../components/MotionTabs';

interface PhoneScreen {
  id: string;
  tab: string;
  step: string;
  icon: LucideIcon;
  title: string;
  copy: string;
  points: [string, string][];
  // public/projects/arkserver-screens/ 配下の画像名（拡張子なし）
  image: string;
  alt: string;
}

// 画像の実寸（iPhone 18 Pro のシミュレータの画面を，幅840へ縮めたもの）
const IMAGE_HEIGHT = 1826;

// 初めて繋ぐところから，見る・操作するところまでを，使う順に並べる
const SCREENS: PhoneScreen[] = [
  {
    id: 'lock',
    tab: 'PIN を入れる',
    step: '01 / PIN',
    icon: Lock,
    title: '初めての接続は，PIN から．',
    copy: 'PIN が必要なサーバーに繋ぐと，鍵の印が出て止まります．Mac の「接続」の画面に出ている6桁の番号を入れると，ライブラリが開きます．',
    points: [
      ['IP アドレスは入れない', '同じ Wi‑Fi の Mac は，アプリが自動で見つけます．'],
      ['QR なら入力なし', 'Mac に出る iPhone アプリ用の QR をカメラで読み取ると，PIN を入れずにつながります．'],
    ],
    image: 'ios-lock',
    alt: 'iPhone アプリのホーム画面．鍵の印と「認証が必要です」の表示の下に，「PINを入力」のボタンがある',
  },
  {
    id: 'albums',
    tab: 'ファイル',
    step: '02 / FILES',
    icon: LayoutGrid,
    title: 'Mac のライブラリが，そのまま並ぶ．',
    copy: '「ファイル」のタブに，Mac のライブラリがカードで並びます．サーバー名の横には「オンライン」の表示が出ます．',
    points: [
      ['お気に入りと履歴', 'お気に入り・お気に入りショート・再生履歴を，ひと目で開けます．'],
      ['表紙つきのカード', '「すべての動画」「すべての写真」と，Mac で作ったアルバムが，表紙と件数つきで並びます．'],
    ],
    image: 'ios-albums',
    alt: 'iPhone アプリのファイル画面．Mac Media Server がオンラインで，お気に入り・お気に入りショート・再生履歴・すべての写真のカードが並ぶ',
  },
  {
    id: 'home',
    tab: 'ホーム',
    step: '03 / HOME',
    icon: Smartphone,
    title: '開いてすぐ，ショートか最近の動画へ．',
    copy: 'ホームには，横に流れる「ショートで視聴」と，新しく加えた「最近の動画」が並びます．検索も，この画面から始められます．',
    points: [
      ['ショート', '縦にスワイプして，次々に見られます．'],
      ['オフライン', '端末に保存した動画は，Mac につながらないときも開けます．'],
    ],
    image: 'ios-home',
    alt: 'iPhone アプリのホーム画面．検索欄の下にショートとオフラインの入口があり，「ショートで視聴」と「最近の動画」のサムネイルが並ぶ',
  },
  {
    id: 'library',
    tab: 'すべての動画',
    step: '04 / LIBRARY',
    icon: Film,
    title: '3列の一覧で，まとめて見渡す．',
    copy: '「すべての動画」を開くと，Mac にある動画がサムネイルと長さつきで並びます．',
    points: [
      ['検索', '上の欄から，ライブラリの中を探せます．'],
      ['差分探しもここから', '右上のメニューから，並び順の変更や「差分動画を探す」へ進めます．'],
    ],
    image: 'ios-library',
    alt: 'iPhone アプリの「すべての動画」の画面．検索欄の下に，長さつきのサムネイルが3列で12本並ぶ',
  },
  {
    id: 'variants',
    tab: '差分を探す',
    step: '05 / VARIANTS',
    icon: Layers,
    title: '差分の判定は Mac．結果は手元で．',
    copy: 'アルバムのメニューから「差分動画を探す」を選ぶと，絵だけが違う動画の束が出ます．判定そのものは，実ファイルを持つ Mac が行います．',
    points: [
      ['根拠の数字つき', '束ごとに本数・長さ・絵の差（ここでは 0.2〜0.8）を表示します．'],
      ['4本まで同時に', '無線越しに受け取るため，切り替え再生は4本までです（Mac は最大9本）．'],
    ],
    image: 'ios-variants',
    alt: 'iPhone アプリの「差分動画を探す」画面．朝焼けのオーロラ（桃・緑・青）の3本が1つの束になり，「切り替え再生（3本）」のボタンがある',
  },
  {
    id: 'player',
    tab: 'プレイヤー',
    step: '06 / PLAYER',
    icon: Play,
    title: '10等分のサムネイルで，見たい場面へ．',
    copy: '動画の下に，10等分した位置のサムネイルが並びます．押した場所から再生できます．',
    points: [
      ['再生しながら選ぶ', '下に並ぶほかの動画は，「すべての動画」と「同じアルバム」で切り替えられます．'],
      ['画質を選べる', '元の画質のほか，1080p の軽量版に切り替えられます．軽量版は，Mac がその場で作ります．'],
    ],
    image: 'ios-player',
    alt: 'iPhone アプリの再生画面．動画の下にシークバー，10等分のサムネイル，画質とお気に入り，シャッフル・リピートなどのボタン，ほかの動画の一覧がある',
  },
  {
    id: 'remote',
    tab: 'リモコン',
    step: '07 / REMOTE',
    icon: RadioTower,
    title: 'Mac の再生を，手元で操作する．',
    copy: '動画を長押しして「Macで再生」を選ぶと，Mac で再生が始まり，iPhone には「Macリモコン」が開きます．',
    points: [
      ['ひと通りの操作', '再生・一時停止・10秒の送り戻し・シーク・音量・前後の動画．'],
      ['場面から移動', '10等分のサムネイルを押すと，Mac の再生がその位置へ飛びます．「フィルムストリップ」なら，コマの帯をなぞって探せます．'],
    ],
    image: 'ios-remote',
    alt: 'iPhone アプリの「Macリモコン」の画面．場面のサムネイル，「フィルムストリップで探す」のボタン，「Macで再生中」の題名とシークバー，再生・10秒送り戻し・前後の動画のボタンと音量がある',
  },
];

export function PhoneTour() {
  const { rootRef, active, direction, isPlaying, autoEnabled, canAutoPlay, select, toggleAuto, holdProps } = useAutoTour(SCREENS.length);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  // タブを切り替えた瞬間に枠だけが見える状態を避けるため，余裕のあるときに残りの画面も読み込んでおく
  useEffect(() => {
    const preload = () => {
      SCREENS.forEach((screen) => {
        const image = new Image();
        image.src = `${SCREEN_DIR}/${screen.image}.webp`;
      });
    };
    const idle = window.requestIdleCallback;
    if (typeof idle === 'function') {
      const handle = idle(preload, { timeout: 3000 });
      return () => window.cancelIdleCallback?.(handle);
    }
    const timer = window.setTimeout(preload, 1200);
    return () => window.clearTimeout(timer);
  }, []);

  // WAI-ARIA のタブパターン（←→・Home・End で移動する）
  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next: number;
    switch (event.key) {
      case 'ArrowRight':
        next = (index + 1) % SCREENS.length;
        break;
      case 'ArrowLeft':
        next = (index - 1 + SCREENS.length) % SCREENS.length;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = SCREENS.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    select(next);
    tabRefs.current[next]?.focus();
  }

  return (
    <div
      ref={rootRef}
      className={styles.tour}
      style={{ ['--tour-interval' as string]: `${TOUR_INTERVAL_MS}ms` }}
      {...holdProps}
    >
      <div className={styles.tourBar}>
      <MotionTabs activeKey={active} className={styles.tourTabs} role="tablist" aria-label="VideoPlayer（iPhone）の画面を選ぶ">
        {SCREENS.map((screen, index) => (
          <button
            key={screen.id}
            ref={(node) => {
              tabRefs.current[index] = node;
            }}
            type="button"
            role="tab"
            id={`ark-ios-tab-${screen.id}`}
            aria-selected={index === active}
            aria-controls={`ark-ios-panel-${screen.id}`}
            tabIndex={index === active ? 0 : -1}
            onClick={() => select(index)}
            onKeyDown={(event) => handleKeyDown(event, index)}
          >
            <span aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
            {screen.tab}
            {index === active && isPlaying && <i className={styles.tabProgress} aria-hidden="true" />}
          </button>
        ))}
      </MotionTabs>
      {canAutoPlay && (
        <button type="button" className={styles.tourAuto} aria-pressed={autoEnabled} onClick={toggleAuto}>
          {autoEnabled ? <Pause size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
          {autoEnabled ? '自動再生を止める' : '自動再生する'}
        </button>
      )}
      </div>

      {SCREENS.map((screen, index) => {
        const Icon = screen.icon;
        return (
          <div
            key={screen.id}
            id={`ark-ios-panel-${screen.id}`}
            role="tabpanel"
            aria-labelledby={`ark-ios-tab-${screen.id}`}
            hidden={index !== active}
            data-dir={direction}
            tabIndex={0}
            className={`${styles.tourPanel} ${styles.phonePanel}`}
          >
            <div className={styles.tourCopy}>
              <span className={styles.tourStep}>{screen.step}</span>
              <h3>
                <Icon size={24} aria-hidden="true" /> {screen.title.replace(/．$/, '')}
              </h3>
              <p>{screen.copy}</p>
              <ul className={styles.tourPoints}>
                {screen.points.map(([title, description]) => (
                  <li key={title}>
                    <Check size={17} aria-hidden="true" />
                    <span>
                      <strong>{title}</strong>
                      {description}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            <figure className={styles.tourShot}>
              <div className={`${styles.stage} ${styles.phoneStage}`}>
                <div className={styles.phoneFrame}>
                  <img
                    src={`${SCREEN_DIR}/${screen.image}.webp`}
                    alt={screen.alt}
                    width={SCREENSHOT_WIDTH}
                    height={IMAGE_HEIGHT}
                    loading={index === 0 ? 'eager' : 'lazy'}
                    decoding="async"
                  />
                </div>
              </div>
              <figcaption>実際の画面（iPhone 18 Pro のシミュレータで，撮影用の合成映像を表示．2026年12月）</figcaption>
            </figure>
          </div>
        );
      })}
    </div>
  );
}
