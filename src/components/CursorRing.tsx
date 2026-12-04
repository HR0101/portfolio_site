"use client";

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { subscribeToScroll } from '../lib/scrollObserver';
import { ATTRACT_SMOOTHING_MS, AttractorTracker } from '../lib/cursorAttraction';
import {
  collectGlassChain,
  moveGlassLight,
  releaseGlassLight,
  resetCardTilt,
  stepCardTilt,
  stepMagnets,
  updateScrollProgressArc,
  type CardTiltState,
  type MagnetState,
} from '../lib/cursorMotion';
import styles from './CursorRing.module.css';

const POINTER_ENABLED_QUERY =
  '(hover: hover) and (pointer: fine) and (min-width: 761px) and (prefers-reduced-motion: no-preference)';

// One sleeping rAF loop owns cursor, magnetic links, and the site-wide attraction.
export function CursorRing() {
  const ref = useRef<HTMLDivElement>(null);
  const progressRef = useRef<SVGCircleElement>(null);
  const pathname = usePathname();

  useEffect(() => {
    const cursor = ref.current;
    if (!cursor) return;
    const enabled = matchMedia(POINTER_ENABLED_QUERY);
    let dispose = () => {};

    const setup = () => {
      dispose();
      if (!enabled.matches || document.documentElement.dataset.motionPaused === 'true') return;

      const controller = new AbortController();
      const { signal } = controller;
      const updateProgress = () => updateScrollProgressArc(progressRef.current);

      const magnets = new Map<HTMLElement, MagnetState>();
      const cardTilt: CardTiltState = { x: 0, y: 0 };
      let magnetic: HTMLElement | null = null;
      let card: HTMLElement | null = null;
      let glassChain: HTMLElement[] = [];
      let px = 0, py = 0, x = 0, y = 0, visible = false;
      let frame = 0, previousTime = 0;

      const request = () => {
        if (!frame && !document.hidden) frame = requestAnimationFrame(tick);
      };
      const tracker = new AttractorTracker(request);

      function tick(now: number) {
        frame = 0;
        const dt = previousTime ? Math.min(now - previousTime, 48) : 16.67;
        previousTime = now;
        const alpha = 1 - Math.exp(-dt / 75);
        const attractSmoothing = 1 - Math.exp(-dt / ATTRACT_SMOOTHING_MS);

        // Phase 1: DOM READS only
        const bounds = magnetic?.getBoundingClientRect();
        const imageBounds = card?.getBoundingClientRect();
        const { targets, disconnected } = tracker.readTargets(visible, px, py);

        // Phase 2: DOM WRITES only
        const tx = bounds ? px * 0.65 + (bounds.left + bounds.width / 2) * 0.35 : px;
        const ty = bounds ? py * 0.65 + (bounds.top + bounds.height / 2) * 0.35 : py;
        x += (tx - x) * alpha;
        y += (ty - y) * alpha;
        cursor!.style.transform = `translate3d(${x}px,${y}px,0)`;
        if (visible) cursor!.style.opacity = '1';

        const ringMoving = visible && Math.hypot(tx - x, ty - y) > 0.15;
        const magnetsMoving = stepMagnets(magnets, magnetic, bounds, px, py, alpha);
        const cardMoving = stepCardTilt(card, imageBounds, px, py, alpha, cardTilt);
        const attractMoving = tracker.applyTargets(targets, disconnected, attractSmoothing);

        if (ringMoving || magnetsMoving || cardMoving || attractMoving) request();
        else previousTime = 0;
      }

      const clear = () => {
        magnetic = null;
        resetCardTilt(card, cardTilt);
        card = null;
        cursor.removeAttribute('data-mode');
        request();
      };
      const leave = () => {
        visible = false;
        cursor.style.opacity = '0';
        for (const el of glassChain) releaseGlassLight(el);
        glassChain = [];
        clear();
      };

      window.addEventListener('pointermove', (event) => {
        if (event.pointerType === 'touch') return;
        px = event.clientX;
        py = event.clientY;
        for (const el of glassChain) moveGlassLight(el, px, py);
        if (!visible) { x = px; y = py; }
        visible = true;
        request();
      }, { signal, passive: true });

      document.addEventListener('pointerover', (event) => {
        if (event.pointerType === 'touch') return;
        const target = event.target instanceof Element ? event.target : null;
        const nextCard = target?.closest<HTMLElement>('[data-motion-work]') ?? null;
        if (nextCard !== card) { resetCardTilt(card, cardTilt); card = nextCard; }
        magnetic = target?.closest<HTMLElement>('[data-magnetic]') ?? null;
        const nextChain = collectGlassChain(target);
        for (const el of glassChain) {
          if (!nextChain.includes(el)) releaseGlassLight(el);
        }
        glassChain = nextChain;
        for (const el of glassChain) moveGlassLight(el, event.clientX, event.clientY);
        if (magnetic && !magnets.has(magnetic)) {
          magnets.set(magnetic, { x: 0, y: 0, original: magnetic.style.transform });
        }
        cursor.dataset.mode = card ? 'work' : target?.closest('a,button,input,textarea,[role="tab"],summary') ? 'link' : '';
        request();
      }, { signal, passive: true });

      document.documentElement.addEventListener('pointerleave', leave, { signal });
      window.addEventListener('blur', leave, { signal });
      const unsubscribe = subscribeToScroll(() => { updateProgress(); clear(); });
      const resizeObserver = new ResizeObserver(updateProgress);
      resizeObserver.observe(document.documentElement);
      resizeObserver.observe(document.body);
      window.addEventListener('pageshow', updateProgress, { signal });
      document.documentElement.setAttribute('data-dot-cursor', '');
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) { cancelAnimationFrame(frame); frame = 0; previousTime = 0; leave(); }
        else updateProgress();
      }, { signal });

      dispose = () => {
        controller.abort();
        unsubscribe();
        resizeObserver.disconnect();
        tracker.dispose();
        cancelAnimationFrame(frame);
        resetCardTilt(card, cardTilt);
        for (const el of glassChain) releaseGlassLight(el);
        glassChain = [];
        document.documentElement.removeAttribute('data-dot-cursor');
        magnets.forEach((item, element) => { element.style.transform = item.original; });
        cursor.style.opacity = '0';
        cursor.removeAttribute('data-mode');
      };
    };

    setup();
    enabled.addEventListener('change', setup);
    window.addEventListener('portfolio:motion-change', setup);
    return () => {
      dispose();
      enabled.removeEventListener('change', setup);
      window.removeEventListener('portfolio:motion-change', setup);
    };
  }, [pathname]);

  return (
    <div ref={ref} data-motion-cursor className={styles.cursor} aria-hidden="true">
      <div className={styles.ring}>
        <svg className={styles.progress} viewBox="0 0 72 72" focusable="false">
          <circle className={styles.track} cx="36" cy="36" r="33.5" />
          <circle ref={progressRef} className={styles.progressArc} cx="36" cy="36" r="33.5" pathLength="100" strokeDasharray="100" strokeDashoffset="100" />
        </svg>
      </div>
      <span>VIEW</span>
    </div>
  );
}
