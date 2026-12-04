// カーソル引力（CursorRing から切り出した計算・要素追跡モジュール）

export const ATTRACT_SELECTOR = '.reveal, [data-attract]';
export const ATTRACT_RADIUS_PX = 240;
const ATTRACT_MAX_OFFSET_PX = 12;
export const ATTRACT_SMOOTHING_MS = 120;
const ATTRACT_SIZE_REFERENCE_PX = 2400;
const ATTRACT_MIN_SIZE_FACTOR = 0.5;
const ATTRACT_MAX_WIDTH_RATIO = 0.75;
const ATTRACT_DECOR_STRENGTH = 2.5;
const ATTRACT_SETTLE_PX = 0.02;
const ATTRACT_MOVING_PX = 0.01;

export interface AttractionInput {
  cursorX: number;
  cursorY: number;
  left: number;
  top: number;
  width: number;
  height: number;
  isDecor: boolean;
}

export interface AttractionTarget {
  element: HTMLElement;
  targetX: number;
  targetY: number;
}

export function clampNumber(value: number, minimum: number, maximum: number): number {
  return Math.min(Math.max(value, minimum), maximum);
}

function smoothStep(value: number): number {
  return value * value * (3 - 2 * value);
}

// カーソルへ向かう移動量（px）を返す．半径外では 0，縁に近いほど強く，中心重なり時は 0 へ戻す
export function computeAttractionOffset(input: AttractionInput): [number, number] {
  const { cursorX, cursorY, left, top, width, height, isDecor } = input;
  const edgeDistance = Math.hypot(
    cursorX - clampNumber(cursorX, left, left + width),
    cursorY - clampNumber(cursorY, top, top + height),
  );
  if (edgeDistance >= ATTRACT_RADIUS_PX) return [0, 0];

  const toCursorX = cursorX - (left + width / 2);
  const toCursorY = cursorY - (top + height / 2);
  const centerDistance = Math.hypot(toCursorX, toCursorY);
  if (centerDistance < 1) return [0, 0];

  const falloff = smoothStep(1 - edgeDistance / ATTRACT_RADIUS_PX);
  const core = clampNumber(
    centerDistance / (isDecor ? ATTRACT_RADIUS_PX : Math.min(width, height) / 2),
    0,
    1,
  );
  const sizeFactor = isDecor
    ? 1
    : clampNumber(1 - Math.max(width, height) / ATTRACT_SIZE_REFERENCE_PX, ATTRACT_MIN_SIZE_FACTOR, 1);
  const strength = isDecor ? ATTRACT_DECOR_STRENGTH : 1;
  const magnitude = ATTRACT_MAX_OFFSET_PX * strength * sizeFactor * falloff * core;
  return [(toCursorX / centerDistance) * magnitude, (toCursorY / centerDistance) * magnitude];
}

// 画面内の引力対象を IntersectionObserver + MutationObserver で管理し，READ / WRITE を分離して更新する
export class AttractorTracker {
  private readonly attractions = new Map<HTMLElement, { x: number; y: number }>();
  private readonly visible = new Set<HTMLElement>();
  private readonly observed = new Set<HTMLElement>();
  private readonly intersection: IntersectionObserver;
  private readonly mutation: MutationObserver;

  constructor(onNeedFrame: () => void) {
    this.intersection = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const element = entry.target as HTMLElement;
          if (entry.isIntersecting) {
            this.visible.add(element);
          } else {
            this.visible.delete(element);
            if (this.attractions.has(element)) onNeedFrame();
          }
        }
      },
      { rootMargin: `${ATTRACT_RADIUS_PX}px 0px` },
    );

    document.querySelectorAll<HTMLElement>(ATTRACT_SELECTOR).forEach((el) => this.observe(el));

    this.mutation = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        if (mutation.type === 'attributes') {
          if (mutation.target instanceof HTMLElement) {
            if (mutation.target.matches(ATTRACT_SELECTOR)) this.observe(mutation.target);
            else this.unobserve(mutation.target);
          }
          continue;
        }
        mutation.addedNodes.forEach((node) => {
          if (node instanceof Element) this.syncTree(node, true);
        });
        mutation.removedNodes.forEach((node) => {
          if (node instanceof Element) this.syncTree(node, false);
        });
      }
    });

    this.mutation.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class', 'data-attract'],
    });
  }

  private observe(element: HTMLElement): void {
    if (this.observed.has(element)) return;
    this.observed.add(element);
    this.intersection.observe(element);
  }

  private unobserve(element: HTMLElement): void {
    if (!this.observed.has(element)) return;
    this.observed.delete(element);
    this.visible.delete(element);
    this.attractions.delete(element);
    this.intersection.unobserve(element);
  }

  private syncTree(root: Element, add: boolean): void {
    if (!(root instanceof HTMLElement)) return;
    if (add) {
      if (root.matches(ATTRACT_SELECTOR)) this.observe(root);
      root.querySelectorAll<HTMLElement>(ATTRACT_SELECTOR).forEach((el) => this.observe(el));
    } else {
      this.unobserve(root);
      root.querySelectorAll<HTMLElement>(ATTRACT_SELECTOR).forEach((el) => this.unobserve(el));
    }
  }

  // Phase 1（DOM READ のみ）：目標移動量を収集する
  readTargets(cursorVisible: boolean, cursorX: number, cursorY: number): {
    targets: AttractionTarget[];
    disconnected: HTMLElement[];
  } {
    const maxWidth = window.innerWidth * ATTRACT_MAX_WIDTH_RATIO;
    const viewportHeight = window.innerHeight;
    const targets: AttractionTarget[] = [];
    const disconnected: HTMLElement[] = [];
    const seen = new Set<HTMLElement>();

    const evaluate = (element: HTMLElement) => {
      if (seen.has(element)) return;
      seen.add(element);
      if (!element.isConnected) {
        disconnected.push(element);
        return;
      }
      const [targetX, targetY] = this.computeElementTarget(
        element,
        cursorVisible,
        cursorX,
        cursorY,
        maxWidth,
        viewportHeight,
      );
      if (!this.attractions.has(element) && targetX === 0 && targetY === 0) return;
      targets.push({ element, targetX, targetY });
    };

    if (cursorVisible) this.visible.forEach(evaluate);
    this.attractions.forEach((_, element) => evaluate(element));
    return { targets, disconnected };
  }

  private computeElementTarget(
    element: HTMLElement,
    cursorVisible: boolean,
    cursorX: number,
    cursorY: number,
    maxWidth: number,
    viewportHeight: number,
  ): [number, number] {
    if (!cursorVisible || !this.visible.has(element)) return [0, 0];
    const current = this.attractions.get(element);
    const rect = element.getBoundingClientRect();
    const isDecor = element.dataset.attract === 'decor';
    const isWaiting = element.classList.contains('reveal') && !element.classList.contains('reveal-visible');
    const isNear = rect.bottom > -ATTRACT_RADIUS_PX && rect.top < viewportHeight + ATTRACT_RADIUS_PX;
    const isPageFrame = !isDecor && (rect.width > maxWidth || rect.height > viewportHeight);
    if (rect.width <= 0 || !isNear || isWaiting || isPageFrame) return [0, 0];
    return computeAttractionOffset({
      cursorX,
      cursorY,
      left: rect.left - (current?.x ?? 0),
      top: rect.top - (current?.y ?? 0),
      width: rect.width,
      height: rect.height,
      isDecor,
    });
  }

  // Phase 2（DOM WRITE のみ）：translate プロパティを更新し，継続描画が必要かを返す
  applyTargets(targets: AttractionTarget[], disconnected: HTMLElement[], smoothing: number): boolean {
    for (const element of disconnected) this.unobserve(element);
    let moving = false;
    for (const { element, targetX, targetY } of targets) {
      const next = this.attractions.get(element) ?? { x: 0, y: 0 };
      next.x += (targetX - next.x) * smoothing;
      next.y += (targetY - next.y) * smoothing;
      const settled =
        targetX === 0 &&
        targetY === 0 &&
        Math.abs(next.x) < ATTRACT_SETTLE_PX &&
        Math.abs(next.y) < ATTRACT_SETTLE_PX;
      if (settled) {
        element.style.removeProperty('translate');
        this.attractions.delete(element);
        continue;
      }
      this.attractions.set(element, next);
      element.style.translate = `${next.x.toFixed(2)}px ${next.y.toFixed(2)}px`;
      moving ||= Math.abs(targetX - next.x) + Math.abs(targetY - next.y) > ATTRACT_MOVING_PX;
    }
    return moving;
  }

  dispose(): void {
    this.intersection.disconnect();
    this.mutation.disconnect();
    this.attractions.forEach((_, element) => element.style.removeProperty('translate'));
    this.attractions.clear();
    this.visible.clear();
    this.observed.clear();
  }
}
