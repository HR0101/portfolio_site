import { clampNumber } from './cursorAttraction';

// 濡れたガラス部品のセレクタ（カーソル位置へ --glass-x / --glass-y を書き込む）
export const GLASS_SELECTOR = '.glass, .glass-dense, .glass-tinted';

export interface MagnetState {
  x: number;
  y: number;
  original: string;
}

export interface CardTiltState {
  x: number;
  y: number;
}

// スクロール進捗リングの strokeDashoffset を更新する
export function updateScrollProgressArc(arc: SVGCircleElement | null): void {
  if (!arc) return;
  const root = document.scrollingElement ?? document.documentElement;
  const range = root.scrollHeight - root.clientHeight;
  const progress = range > 0 ? clampNumber(root.scrollTop / range, 0, 1) : 0;
  arc.style.strokeDashoffset = String((1 - progress) * 100);
}

export function collectGlassChain(target: Element | null): HTMLElement[] {
  const chain: HTMLElement[] = [];
  let current = target?.closest<HTMLElement>(GLASS_SELECTOR) ?? null;
  while (current) {
    chain.push(current);
    current = current.parentElement?.closest<HTMLElement>(GLASS_SELECTOR) ?? null;
  }
  return chain;
}

export function moveGlassLight(glass: HTMLElement | null, clientX: number, clientY: number): void {
  if (!glass) return;
  const rect = glass.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return;
  const localX = clientX - rect.left;
  const localY = clientY - rect.top;
  glass.style.setProperty('--glass-x', `${((localX / rect.width) * 100).toFixed(1)}%`);
  glass.style.setProperty('--glass-y', `${((localY / rect.height) * 100).toFixed(1)}%`);
  glass.style.setProperty('--glass-px', `${localX.toFixed(1)}px`);
  glass.style.setProperty('--glass-py', `${localY.toFixed(1)}px`);
  glass.dataset.glassLit = 'true';
}

export function releaseGlassLight(glass: HTMLElement | null): void {
  if (!glass) return;
  glass.style.removeProperty('--glass-x');
  glass.style.removeProperty('--glass-y');
  glass.style.removeProperty('--glass-px');
  glass.style.removeProperty('--glass-py');
  delete glass.dataset.glassLit;
}

export function resetCardTilt(card: HTMLElement | null, state: CardTiltState): void {
  card?.style.removeProperty('--motion-parallax-x');
  card?.style.removeProperty('--motion-parallax-y');
  card?.style.removeProperty('--motion-tilt-x');
  card?.style.removeProperty('--motion-tilt-y');
  state.x = 0;
  state.y = 0;
}

export function stepCardTilt(
  card: HTMLElement | null,
  imageBounds: DOMRect | undefined,
  px: number,
  py: number,
  alpha: number,
  state: CardTiltState,
): boolean {
  if (!card || !imageBounds) return false;
  const targetX = clampNumber(((px - imageBounds.left) / imageBounds.width - 0.5) * 2, -1, 1);
  const targetY = clampNumber(((py - imageBounds.top) / imageBounds.height - 0.5) * 2, -1, 1);
  state.x += (targetX - state.x) * alpha;
  state.y += (targetY - state.y) * alpha;
  card.style.setProperty('--motion-parallax-x', `${state.x * 14}px`);
  card.style.setProperty('--motion-parallax-y', `${state.y * 14}px`);
  card.style.setProperty('--motion-tilt-x', `${-state.y * 7}deg`);
  card.style.setProperty('--motion-tilt-y', `${state.x * 10}deg`);
  return Math.abs(targetX - state.x) + Math.abs(targetY - state.y) > 0.002;
}

export function stepMagnets(
  magnets: Map<HTMLElement, MagnetState>,
  activeMagnetic: HTMLElement | null,
  bounds: DOMRect | undefined,
  px: number,
  py: number,
  alpha: number,
): boolean {
  const activeState = activeMagnetic ? magnets.get(activeMagnetic) : undefined;
  const mx = bounds && activeState
    ? clampNumber((px - (bounds.left + bounds.width / 2 - activeState.x)) / (bounds.width / 2), -1, 1) * 12
    : 0;
  const my = bounds && activeState
    ? clampNumber((py - (bounds.top + bounds.height / 2 - activeState.y)) / (bounds.height / 2), -1, 1) * 12
    : 0;
  let moving = false;
  magnets.forEach((item, element) => {
    const ax = element === activeMagnetic ? mx : 0;
    const ay = element === activeMagnetic ? my : 0;
    item.x += (ax - item.x) * alpha;
    item.y += (ay - item.y) * alpha;
    moving ||= Math.abs(ax - item.x) + Math.abs(ay - item.y) > 0.03;
    element.style.transform = `translate3d(${item.x}px,${item.y}px,0)`;
  });
  return moving;
}
