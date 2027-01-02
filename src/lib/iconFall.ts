// 名前の周りのアイコンが，スクロールに合わせて下の部品へ落ちる動きの計算（画面に触れない純粋関数）．
// 着地しているかどうかはスクロール位置だけで決め，切り替わるときの動きだけを時間で進める

// 読み始めたとみなすスクロール量（px）．これより上では，全部が名前の周りに戻る
export const FALL_START_SCROLL_PX = 24;
// 着地先の上端が，画面のこの高さ（画面の高さに対する割合）まで上がってきたら落とす
export const FALL_LINE = 0.86;
// 名前の周りがまだ見えている間は早めに落とし，名前のそばから落ちるところを見せる
export const FALL_LINE_FROM_NAME = 1.3;
// 着地したあと，着地先がこの高さより下へ出たら名前の周りへ戻す（落とす高さより下にして，行き来で震えないようにする）
export const RETURN_LINE = 1.35;

interface LandingInput {
  scrollY: number;
  viewportHeight: number;
  // 着地先の上端と，名前の周りでのアイコンの中心（画面の上端からの px）
  landingTop: number;
  homeY: number;
  wasLanded: boolean;
}

export function isIconLanded({ scrollY, viewportHeight, landingTop, homeY, wasLanded }: LandingInput): boolean {
  if (scrollY <= FALL_START_SCROLL_PX) return false;
  const line = wasLanded ? RETURN_LINE : homeY > 0 ? FALL_LINE_FROM_NAME : FALL_LINE;
  return landingTop <= viewportHeight * line;
}

// 落ち始める高さ．名前の周りがまだ見えていればそこから，見えていなければ画面のすぐ上の外から
export function getFallStartY(homeY: number, size: number): number {
  return Math.max(homeY, -size);
}

// 重力（px/秒²）と，弾む高さ．大きく弾ませず，置かれた重さが伝わる程度にする
const GRAVITY = 3000;
const BOUNCE_RATIO = 0.06;
const BOUNCE_MAX_PX = 20;
const SECOND_BOUNCE_RATIO = 0.16;
const BOUNCE_TILT_DEG = 5;

export interface Fall {
  fallSeconds: number;
  bounces: readonly { height: number; seconds: number }[];
  totalSeconds: number;
}

// 落ちる高さ（px）から，落ちる時間と 2 回の小さな弾みを決める
export function createFall(height: number): Fall {
  const fallHeight = Math.max(height, 0);
  const firstBounce = Math.min(fallHeight * BOUNCE_RATIO, BOUNCE_MAX_PX);
  const bounces = [firstBounce, firstBounce * SECOND_BOUNCE_RATIO].map(bounce => ({
    height: bounce,
    seconds: 2 * Math.sqrt((2 * bounce) / GRAVITY),
  }));
  const fallSeconds = Math.sqrt((2 * fallHeight) / GRAVITY);
  return { fallSeconds, bounces, totalSeconds: bounces.reduce((total, bounce) => total + bounce.seconds, fallSeconds) };
}

export interface FallPose { y: number; rotate: number }

const LANDED: FallPose = { y: 0, rotate: 0 };

// 落ち始めてから seconds 秒後の，着地先を原点とした高さ（px．上が負）と傾き（度）．横へは動かない．
// fromY は落ち始める高さで，読んでいる人がスクロールを続けると着地先との差が変わるため，毎回いまの値を渡す
export function getFallPose(fall: Fall, seconds: number, fromY: number, tilt: number): FallPose {
  if (seconds >= fall.totalSeconds) return LANDED;
  if (seconds < fall.fallSeconds) {
    const progress = Math.max(seconds, 0) / fall.fallSeconds;
    return { y: Math.min(fromY, 0) * (1 - progress ** 2), rotate: tilt * (1 - progress) };
  }
  let rest = seconds - fall.fallSeconds;
  for (const [index, bounce] of fall.bounces.entries()) {
    if (rest < bounce.seconds) {
      const progress = rest / bounce.seconds;
      const arc = 4 * progress * (1 - progress);
      return { y: -bounce.height * arc, rotate: index === 0 ? -Math.sign(tilt) * BOUNCE_TILT_DEG * arc : 0 };
    }
    rest -= bounce.seconds;
  }
  return LANDED;
}
