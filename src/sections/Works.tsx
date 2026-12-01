"use client";

import { useEffect, useRef, type CSSProperties } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Globe } from 'lucide-react';
import { SectionHeading } from '../components/SectionHeading';
import { SurfaceCard } from '../components/SurfaceCard';
import { Reveal } from '../components/Reveal';
import { SpotlightCard } from '../components/SpotlightCard';
import { ScrambleText } from '../components/ScrambleText';
import { WorkLinks } from '../components/WorkLinks';
import { RollTitle } from '../components/animations/RollTitle';
import { ScrollBend } from '../components/animations/ScrollBend';
import { CornerMarks } from '../components/animations/CornerMarks';
import { DotPillLink } from '../components/animations/DotPillLink';
import { FEATURES } from '../config/features';
import { useInView } from '../hooks/useInView';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion';
import { clamp, subscribeToScroll } from '../lib/scrollObserver';
import { staggerDelay } from '../lib/choreography';
import styles from './Works.module.css';
import { ALL_WORKS, GAME_WORKS, GAMES_PATH, WEB_WORKS, type Work } from '../data/works';

const WORK_PARALLAX_PX = 12;
const WORK_COPY_DEPTH = -0.4;
const WORK_TAG_START_MS = 350;
const WORK_TAG_STEP_MS = 40;
// 画面の枠の四隅の印を始める遅れ．枠の起き上がり（640ms）が半ばに差しかかるころ，印が広がり始める
const WORK_MARKS_DELAY_MS = 200;


// 実際の画面を，ブラウザの枠に収めて見せる．
// 枠は動かさず，ホバー（とフォーカス）では画面の中身（スクリーンショット）だけが枠の中でゆっくり寄る．
// data-motion-work：マウスのとき，カーソルが丸い「VIEW」の札になる（CursorRing）
function BrowserFrame({ work, priority = false }: { work: Work; priority?: boolean }) {
  return (
    <figure className={`works-browser ${styles.browser}`} data-morph-source>
      <div className="works-browser-bar" aria-hidden="true">
        <span />
        <span />
        <span />
        <p>{work.host}</p>
      </div>
      <Link href={work.detailHref ?? work.url} className={styles.screenLink} data-motion-work aria-label={`${work.name}の紹介を見る`}>
        <div className={styles.imageSettle}>
          <img
            className={styles.screenMedia}
            src={work.screenshotSrc}
            alt={work.screenshotAlt}
            width={Math.round(work.screenshotAspect * 1000)}
            height={1000}
            loading={priority ? 'eager' : 'lazy'}
            decoding="async"
          />
        </div>
        <span className={styles.screenArrow} aria-hidden="true"><ArrowUpRight size={18} /></span>
      </Link>
    </figure>
  );
}

export function Works() {
  const ekihub = WEB_WORKS[0];
  const { ref: cardRef, isInView: cardVisible } = useInView<HTMLDivElement>();
  const copyRef = useRef<HTMLDivElement>(null);
  const screenRef = useRef<HTMLDivElement>(null);
  const reducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    const card = cardRef.current;
    const copy = copyRef.current;
    const screen = screenRef.current;
    if (!card || !copy || !screen) return;
    const reset = () => {
      copy.style.removeProperty('--parallax');
      screen.style.removeProperty('--parallax');
    };
    if (reducedMotion) {
      reset();
      return;
    }
    // 視差は専用の外側だけに書く．画像のポインター追従とは変形を共有しない．
    const unsubscribe = subscribeToScroll(() => {
      const bounds = card.getBoundingClientRect();
      if (bounds.bottom < 0 || bounds.top > window.innerHeight) return;
      const progress = clamp((window.innerHeight - bounds.top) / (window.innerHeight + bounds.height));
      const parallax = (progress * 2 - 1) * WORK_PARALLAX_PX;
      copy.style.setProperty('--parallax', `${(parallax * WORK_COPY_DEPTH).toFixed(2)}px`);
      screen.style.setProperty('--parallax', `${parallax.toFixed(2)}px`);
    });
    return () => { unsubscribe(); reset(); };
  }, [cardRef, reducedMotion]);

  return (
    <section id="works" data-testid="works-section" className="scroll-mt-24 pt-24 md:pt-32 pb-16">
      <div className="max-w-6xl mx-auto px-6">
        <div className={styles.routeOpening}>
          <SurfaceCard variant="float" className={styles.headingCard}>
            <SectionHeading
              label="03. Web Service"
              title="Web サービス"
              count={ALL_WORKS.length}
              size="display"
              description="Swift 以外でも，必要なものは Web でつくります．集合場所を決める Web サービスを紹介します．ブラウザで遊べるゲームは，別のページにまとめました．"
            />
          </SurfaceCard>
        </div>

        {/* Web サービス（EkiHub）：固定例の説明図と，起き上がる実画面 */}
        <SpotlightCard
          className="works-web-card rounded-3xl border border-soft dark:border-night-border bg-white dark:bg-night-soft shadow-soft overflow-hidden"
          color="rgb(47 211 181 / 0.14)"
        >
          <div ref={cardRef} className={`${styles.workScene} grid lg:grid-cols-[1fr_1.05fr] gap-10 p-7 md:p-12 items-center`} data-morph-scope data-work-visible={cardVisible}>
            {/* タイル：大きな角丸の画面を上に，文字は画面の下に置く（小さな分類の行 → 大きな題名）．
                広い画面では右側．見出し（題名）が本文より先に読まれるよう，DOM では先に置く */}
            <div ref={screenRef} className={`${styles.screenDepth} relative lg:order-2`}>
              <div className={`${styles.tile} relative z-10 mx-auto max-w-[340px]`} data-roll-host>
                <ScrollBend>
                  {/* 画面の枠の外側の四隅と辺に，細い「＋」の印．下辺中央のラベルは，枠の中に出ている語（ホスト名）だけ */}
                  <CornerMarks label={ekihub.host} delayMs={WORK_MARKS_DELAY_MS}>
                    <BrowserFrame work={ekihub} />
                  </CornerMarks>
                </ScrollBend>
                <div className={FEATURES.cornerMarks ? `${styles.tileCaption} ${styles.tileCaptionMarked}` : styles.tileCaption}>
                  <p className={styles.tileKind}>
                    <img src={ekihub.iconSrc} alt="" width={20} height={20} className={styles.tileIcon} />
                    <span>Web サービス</span>
                    <span>{ekihub.year}</span>
                    <span>{ekihub.host}</span>
                  </p>
                  <h3 className={styles.tileTitle}>
                    <RollTitle text={ekihub.name} />
                  </h3>
                </div>
              </div>
            </div>

            <div ref={copyRef} className={`${styles.copyDepth} lg:order-1`}>
              <p className={`${styles.label} inline-flex items-center gap-2 text-xs tracking-[0.2em] text-subtle dark:text-night-subtle`}>
                <Globe size={15} aria-hidden="true" />
                <ScrambleText text="WEB SERVICE" />
              </p>
              <p className={`${styles.headline} mt-6 text-xl md:text-2xl font-semibold leading-relaxed text-ink dark:text-night-ink`}>
                「どこで集まる？」に，
                <br />
                <span className={`works-ekihub-accent ${styles.accent}`}>移動時間の公平さ</span>で答える．
              </p>
              <p className={`${styles.description} mt-5 text-sm md:text-base leading-8 text-body dark:text-night-body`}>{ekihub.description}</p>
              <ul className={`${styles.tags} mt-6 flex flex-wrap gap-2`} aria-label="EkiHub の特徴">
                {ekihub.highlights.map((highlight, index) => (
                  <li key={highlight} style={{ '--work-delay': `${staggerDelay(index, { startMs: WORK_TAG_START_MS, stepMs: WORK_TAG_STEP_MS })}ms` } as CSSProperties} className="rounded-full bg-mist dark:bg-night px-3.5 py-1.5 text-xs font-semibold text-ink dark:text-night-ink">
                    {highlight}
                  </li>
                ))}
              </ul>
              <div className={`${styles.links} mt-8`}>
                <WorkLinks work={ekihub} />
              </div>
            </div>
          </div>
        </SpotlightCard>

        {/* ゲームは別のページ（/games）へ．デザインはそのまま移してある */}
        <Reveal className="mt-6">
          <SurfaceCard padding="sm" radius="bar" className={styles.gameCard}>
            {FEATURES.cornerMarks ? (
              <DotPillLink href={GAMES_PATH} icon={<ArrowUpRight size={15} aria-hidden="true" />}>
                {`ブラウザで遊べるゲーム（${GAME_WORKS.length}本）を見る`}
              </DotPillLink>
            ) : (
              <Link
                href={GAMES_PATH}
                className={`${styles.gameLink} press-effect arrow-swap-host flex min-h-14 items-center justify-center gap-2 rounded-3xl border border-dashed border-soft dark:border-night-border px-5 py-3.5 text-center text-sm font-semibold text-ink dark:text-night-ink`}
                data-roll-host
              >
                <RollTitle text={`ブラウザで遊べるゲーム（${GAME_WORKS.length}本）を見る`} />
                <ArrowUpRight size={15} aria-hidden="true" />
              </Link>
            )}
          </SurfaceCard>
        </Reveal>
      </div>
    </section>
  );
}
