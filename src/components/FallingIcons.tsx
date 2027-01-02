"use client";

import { useEffect, useRef, type CSSProperties } from 'react';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion';
import { SWIFT_APPS } from '../data/apps';
import { ALL_WORKS } from '../data/works';
import { createFall, getFallPose, getFallStartY, isIconLanded, type Fall } from '../lib/iconFall';
import { subscribeToScroll } from '../lib/scrollObserver';
import styles from './FallingIcons.module.css';

// 名前の周りに散らしたアイコンが，読み進めると，まっすぐ下へ落ちて，真下にある部品の上に着地する．
// 絵は 2 か所（名前の周りと着地先）に置き，いつも片方だけを見せる．着地したあとは着地先の部品の一部なので，
// 後から部品の高さが変わっても（曲の一覧が届く・一覧を開くなど）ずれない．
// どれも飾りで，作品への入口は別にあるため，読み上げと操作の対象にはしない

interface ScatterSpot {
  // 名前の箱に対する中心の位置（%）と傾き（度）．sp は名前を 2 行にする狭い画面の位置．
  // 横の位置は，そのまま着地する位置になる
  x: number; y: number; tilt: number; sp: readonly [number, number];
}

// 並びは，落ちる順（ページの上から）
const SCATTER = {
  'ピッとマート': { x: 5.5, y: 17, tilt: -12, sp: [7, 9] },
  'ふしぎなどうぶつえん': { x: 17.5, y: 9, tilt: 10, sp: [25, 6] },
  'Tsumugi': { x: 42, y: 14, tilt: -7, sp: [68, 8] },
  'EkiHub': { x: 50, y: 29, tilt: 11, sp: [86, 18] },
  'Subghost': { x: 26, y: 31, tilt: 8, sp: [43, 20] },
  'Fomura': { x: 59, y: 11, tilt: -10, sp: [54, 58] },
  'QuickMemo': { x: 75.5, y: 20, tilt: -9, sp: [88, 67] },
  'BusTimeApp': { x: 93.5, y: 96, tilt: -8, sp: [20, 97] },
  'TeleDeck': { x: 35, y: 97, tilt: 9, sp: [74, 58] },
  'Ark Server × VideoPlayer': { x: 95, y: 24, tilt: 10, sp: [88, 87] },
} as const satisfies Record<string, ScatterSpot>;

export type FallingIconName = keyof typeof SCATTER;
const NAMES = Object.keys(SCATTER) as FallingIconName[];

const ICON_SOURCES = new Map<string, string | undefined>([
  ...SWIFT_APPS.map(app => [app.name, app.imageSrc] as const),
  ...ALL_WORKS.map(work => [work.name, work.iconSrc] as const),
]);

const ICON_SIZE = 44;
// 同時に落ちるアイコンをずらす時間（ミリ秒）
const STAGGER_MS = 110;
const RETURN_MS = 480;
// 着地先がこれより上へ過ぎているときは，落ちる動きを省いて置く（px）
const PASSED_TOP_PX = -40;
// CSS の --ease-out と同じ曲線（WAAPI は var() を読めない）
const RETURN_EASING = 'cubic-bezier(0.23, 1, 0.32, 1)';

function Icon({ name, style, loading }: { name: FallingIconName; style?: CSSProperties; loading?: 'lazy' }) {
  return <img src={ICON_SOURCES.get(name)} alt="" aria-hidden="true" width={ICON_SIZE} height={ICON_SIZE} loading={loading} decoding="async" draggable={false} className={styles.icon} style={style} />;
}

// 着地先．position: relative の部品の中に置くと，その上端に載る．横の位置は，名前の周りと同じところに合わせる
export function IconLanding({ name }: { name: FallingIconName }) {
  return (
    <span className={styles.landing} data-icon-landing={name}>
      <Icon name={name} loading="lazy" />
    </span>
  );
}

interface ActiveFall { fall: Fall; startedAt: number; homeOffsetY: number; size: number; tilt: number }

// 位置は外側の枠で測り，動かすのは中の絵だけにする（動かした分が測る値に混ざらない）
interface FallingIcon {
  home: HTMLElement; homeImage: HTMLElement;
  landing: HTMLElement; landingImage: HTMLElement;
  landed: boolean;
  falling?: ActiveFall;
  rising?: Animation;
}

const getCenterY = (element: HTMLElement) => {
  const { top, height } = element.getBoundingClientRect();
  return top + height / 2;
};

export function ScatteredIcons() {
  const rootRef = useRef<HTMLDivElement>(null);
  const reduced = usePrefersReducedMotion();

  useEffect(() => {
    const root = rootRef.current;
    if (!root || reduced) return;
    const icons = NAMES.flatMap((name): FallingIcon[] => {
      const home = root.querySelector<HTMLElement>(`[data-icon-home="${name}"]`);
      const landing = document.querySelector<HTMLElement>(`[data-icon-landing="${name}"]`);
      const homeImage = home?.querySelector('img');
      const landingImage = landing?.querySelector('img');
      return home && homeImage && landing && landingImage ? [{ home, homeImage, landing, landingImage, landed: false }] : [];
    });
    let isFirst = true;
    let frameId = 0;

    // 動きを終わらせて，名前の周りか着地先のどちらか片方だけを見せる
    const place = (icon: FallingIcon, landed: boolean) => {
      icon.rising?.cancel();
      icon.rising = undefined;
      icon.falling = undefined;
      icon.landingImage.style.transform = '';
      icon.landed = landed;
      icon.home.toggleAttribute('data-away', landed);
      icon.landing.toggleAttribute('data-landed', landed);
    };

    // 落ちている間だけ回る．落ち始めの高さは画面に対して決めるので，読み進めながらでも画面の中を落ちて見える
    const draw = (now: number) => {
      frameId = 0;
      const moves = icons.flatMap(icon => {
        if (!icon.falling) return [];
        const { fall, startedAt, homeOffsetY, size, tilt } = icon.falling;
        const startY = getFallStartY(getCenterY(icon.home) + homeOffsetY, size);
        const seconds = (now - startedAt) / 1000;
        return [{ icon, isDone: seconds >= fall.totalSeconds, pose: getFallPose(fall, seconds, startY - getCenterY(icon.landing), tilt) }];
      });
      moves.forEach(({ icon, isDone, pose }) => {
        icon.landingImage.style.transform = isDone ? '' : `translateY(${pose.y}px) rotate(${pose.rotate}deg)`;
        if (isDone) icon.falling = undefined;
      });
      if (icons.some(icon => icon.falling)) frameId = window.requestAnimationFrame(draw);
    };

    const fall = (icon: FallingIcon, delay: number) => {
      const size = icon.home.offsetWidth;
      // 戻る途中で落とし直すときは，いま見えている高さから続ける
      const visibleY = getCenterY(icon.homeImage);
      const homeOffsetY = visibleY - getCenterY(icon.home);
      const height = getCenterY(icon.landing) - getFallStartY(visibleY, size);
      place(icon, true);
      icon.falling = { fall: createFall(height), startedAt: performance.now() + delay, homeOffsetY, size, tilt: Number(icon.home.dataset.tilt) };
    };

    const rise = (icon: FallingIcon) => {
      const fromY = getCenterY(icon.landingImage);
      place(icon, false);
      const homeY = getCenterY(icon.home);
      if (homeY < 0) return;
      // 画面のずっと下からではなく，すぐ下の外から戻す
      const startY = Math.min(fromY, window.innerHeight + icon.home.offsetHeight);
      icon.rising = icon.homeImage.animate(
        [{ translate: `0 ${startY - homeY}px` }, { translate: '0 0' }],
        { duration: RETURN_MS, easing: RETURN_EASING },
      );
    };

    const sync = () => {
      const { scrollY, innerHeight: viewportHeight } = window;
      const measured = icons.map(icon => {
        const floor = icon.landing.parentElement!.getBoundingClientRect();
        const home = icon.home.getBoundingClientRect();
        return { icon, landingTop: floor.top, homeY: home.top + home.height / 2, left: `${Math.round(home.left - floor.left)}px` };
      });
      let order = 0;
      measured.forEach(({ icon, landingTop, homeY, left }) => {
        // 真下に着地するように，横の位置を名前の周りにそろえる
        if (icon.landing.style.left !== left) icon.landing.style.left = left;
        const landed = isIconLanded({ scrollY, viewportHeight, landingTop, homeY, wasLanded: icon.landed });
        if (landed === icon.landed) return;
        if (isFirst || (landed && landingTop < PASSED_TOP_PX)) place(icon, landed);
        else if (landed) fall(icon, STAGGER_MS * order++);
        else rise(icon);
      });
      isFirst = false;
      // このコマから，落ち始めの位置に描く
      if (!frameId) draw(performance.now());
    };

    const unsubscribe = subscribeToScroll(sync);
    return () => {
      unsubscribe();
      // 動きを止めたときは，全部を名前の周りへ戻して終わる
      window.cancelAnimationFrame(frameId);
      icons.forEach(icon => place(icon, false));
    };
  }, [reduced]);

  return (
    <div ref={rootRef} className={styles.scatter} data-testid="scattered-icons">
      {NAMES.map(name => {
        const { x, y, tilt, sp } = SCATTER[name];
        return (
          <span
            key={name}
            className={styles.home}
            data-icon-home={name}
            data-tilt={tilt}
            style={{ '--x': `${x}%`, '--y': `${y}%`, '--x-sp': `${sp[0]}%`, '--y-sp': `${sp[1]}%` } as CSSProperties}
          >
            <Icon name={name} style={{ rotate: `${tilt}deg` }} />
          </span>
        );
      })}
    </div>
  );
}
