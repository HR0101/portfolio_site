// サイト内の連続アニメーションを一時停止するユーザー設定（WCAG 2.2.2 準拠）．
// OS の prefers-reduced-motion と同じく，水溜まり・惑星・3D粒子・連続 CSS アニメを一括で止める．

export const MOTION_PAUSED_STORAGE_KEY = 'portfolio:motion-paused';
export const MOTION_CHANGE_EVENT = 'portfolio:motion-change';

export function isMotionPaused(): boolean {
  if (typeof document === 'undefined') return false;
  if (document.documentElement.dataset.motionPaused === 'true') return true;
  try {
    return window.localStorage.getItem(MOTION_PAUSED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setMotionPaused(paused: boolean): void {
  if (typeof document === 'undefined') return;
  if (paused) {
    document.documentElement.dataset.motionPaused = 'true';
  } else {
    delete document.documentElement.dataset.motionPaused;
  }
  try {
    if (paused) window.localStorage.setItem(MOTION_PAUSED_STORAGE_KEY, '1');
    else window.localStorage.removeItem(MOTION_PAUSED_STORAGE_KEY);
  } catch {
    // プライベートモード等では DOM 属性のみで継続する
  }
  window.dispatchEvent(new Event(MOTION_CHANGE_EVENT));
}

export function toggleMotionPaused(): boolean {
  const next = !isMotionPaused();
  setMotionPaused(next);
  return next;
}

export function subscribeMotionPreference(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener(MOTION_CHANGE_EVENT, listener);
  return () => window.removeEventListener(MOTION_CHANGE_EVENT, listener);
}

// 初回描画前に保存済みの「動きを止める」設定を html へ反映する起動スクリプト
export const motionBootScript = `
  (function () {
    try {
      if (window.localStorage.getItem(${JSON.stringify(MOTION_PAUSED_STORAGE_KEY)}) === '1') {
        document.documentElement.dataset.motionPaused = 'true';
      }
    } catch (e) {}
  })();
`;
