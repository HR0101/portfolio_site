"use client";

import { createContext, useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowUpRight, Code2, Cpu, Globe2, Terminal } from 'lucide-react';
import { Reveal } from '../components/Reveal';
import { SectionHeading } from '../components/SectionHeading';
import { SurfaceCard } from '../components/SurfaceCard';
import { RollingNumber } from '../components/RollingNumber';
import { SplitTextReveal } from '../components/SplitTextReveal';
import { SWIFT_APPS } from '../data/apps';
import { siteConfig } from '../config/site';
import { SkillExamples } from './SkillExamples';
import { SkillLab, type SkillLabId } from './skillLab/SkillLab';
import { FEATURES } from '../config/features';
import styles from './Skills.module.css';

const SHOWCASE_APPS = ['Subghost', 'BusTimeApp', 'Tsumugi'].map((name) => SWIFT_APPS.find((app) => app.name === name)!);
const REPOSITORY_COUNT = SWIFT_APPS.reduce((total, app) => total + app.repositories.length, 0);
const PIPELINE_RESET_MS = 120;
const PIPELINE_SETTLE_MS = 440;
const CardEnteredContext = createContext(false);

// 技術名（大きな文字）．本名と補足（/ SwiftUI など）を，それぞれ 1 文字ずつ起き上がらせる
function SkillName({ name, sub }: { name: string; sub?: string }) {
  return <h3>
    <SplitTextReveal text={name} className={styles.nameMain} />
    {sub && <span className={styles.nameSub}><SplitTextReveal text={sub} /></span>}
  </h3>;
}

// 技術 1 つ分の行．枠は持たず，水の上に文字と小さな絵だけを置く（左に番号と技術名，右に説明と作品）
function SkillCard({ children, className = '' }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [entered, setEntered] = useState(false);
  const replayTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => {
    const card = ref.current;
    const reveal = card?.closest<HTMLElement>('.reveal');
    if (!card || !reveal) return;
    let disposed = false;
    let scheduled = false;
    let frame = 0;
    const begin = () => {
      if (scheduled || !reveal.classList.contains('reveal-visible')) return;
      scheduled = true;
      // Reveal の移動が着地してから，中身だけを動かす．共通の時間は複製しない．
      frame = requestAnimationFrame(() => {
        const arrival = reveal.getAnimations?.().filter(animation =>
          typeof CSSTransition !== 'undefined' && animation instanceof CSSTransition && animation.transitionProperty === 'transform') ?? [];
        void Promise.allSettled(arrival.map(animation => animation.finished)).then(() => {
          if (!disposed) setEntered(true);
        });
      });
    };
    const observer = new MutationObserver(begin);
    observer.observe(reveal, { attributes: true, attributeFilter: ['class'] });
    begin();
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      replayTimers.current.forEach(clearTimeout);
    };
  }, [ref]);
  const replayPipeline = () => {
    const pipeline = ref.current?.querySelector<HTMLElement>('[data-pipeline]');
    if (!pipeline || !entered || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    replayTimers.current.forEach(clearTimeout);
    pipeline.dataset.replay = 'reset';
    replayTimers.current = [
      setTimeout(() => { pipeline.dataset.replay = 'play'; }, PIPELINE_RESET_MS),
      setTimeout(() => { pipeline.dataset.replay = 'settle'; }, PIPELINE_RESET_MS + PIPELINE_SETTLE_MS),
    ];
  };
  return <CardEnteredContext.Provider value={entered}>
    <div ref={ref} className={`${styles.card} ${className}`} data-entered={entered}
      onPointerEnter={event => {
        if (event.pointerType !== 'touch' && matchMedia('(hover: hover) and (pointer: fine)').matches) replayPipeline();
      }} onFocusCapture={replayPipeline}>{children}</div>
  </CardEnteredContext.Provider>;
}

function SkillCount({ value }: { value: number }) {
  const entered = useContext(CardEnteredContext);
  return <span className={styles.rollingCount}>
    <span className="sr-only">{value}</span>
    <span aria-hidden="true">{entered ? <RollingNumber value={value} /> : String(value).replace(/\d/g, '0')}</span>
  </span>;
}

export function Skills() {
  const [selectedLab, setSelectedLab] = useState<SkillLabId>('hardware');
  const openLab = (id: SkillLabId) => {
    setSelectedLab(id);
    document.getElementById(`skill-lab-tab-${id}`)?.focus({ preventScroll: true });
  };
  return (
    <section id="skills" data-testid="skills-section" className={`tinted scroll-mt-24 py-24 md:py-32 ${styles.section}`}>
      <div className="max-w-6xl mx-auto px-6">
        <SurfaceCard variant="float" className={styles.headingCard}>
          <SectionHeading
            label="04. Skills"
            title="使っている技術"
            description="作品で使った言語とフレームワークです．カードから，その技術でつくった作品へ進めます．"
          />
        </SurfaceCard>
        <SurfaceCard variant="float" className={styles.sectionLabel}>
          <span>MY DEVELOPMENT TOOLKIT</span>
          <span>技術と、それでつくったもの</span>
        </SurfaceCard>
        <SurfaceCard variant="float" className={styles.rows}>
          <Reveal>
            <SkillCard className={styles.native}>
              <div className={styles.lead}>
                <div className={styles.cardTop}><span className={styles.index}>01</span><span className={styles.icon}><Code2 size={18} aria-hidden="true" /></span><span className={styles.category}>APP DEVELOPMENT</span><span className={styles.primaryBadge}>メインスキル</span></div>
                <SkillName name="Swift" sub="/ SwiftUI" />
              </div>
              <div className={styles.body}>
                <p className={styles.description}>iPhone と Mac のアプリを，企画から公開まで 1 人でつくっています．</p>
                <div className={styles.nativeVisual}>
                  <div className={styles.orbit} aria-hidden="true" />
                  <span className={`${styles.platform} ${styles.ios}`}>iOS</span>
                  <span className={`${styles.platform} ${styles.macos}`}>macOS</span>
                  <div className={styles.appShelf}>
                    {SHOWCASE_APPS.map((app, index) => (
                      <Link key={app.name} href={app.detailHref!} className={`${styles.app} press-effect`} style={{ '--app-index': index } as CSSProperties} aria-label={`${app.name}の紹介を見る`}>
                        <span className={styles.appArrival}>
                          <Image src={app.imageSrc!} alt="" width={96} height={96} />
                          <span>{app.name}</span>
                        </span>
                      </Link>
                    ))}
                  </div>
                </div>
                <dl className={styles.stats}>
                  <div><dt>公開プロダクト</dt><dd><SkillCount value={SWIFT_APPS.length} /><span>Apps</span></dd></div>
                  <div><dt>公開リポジトリ</dt><dd><SkillCount value={REPOSITORY_COUNT} /><span>Repositories</span></dd></div>
                </dl>
                <div className={styles.cardFooter}><span>SwiftUI / UIKit</span><Link href="#projects" className="press-effect">つくったアプリへ <ArrowUpRight size={16} aria-hidden="true" /></Link></div>
              </div>
            </SkillCard>
          </Reveal>
          <Reveal delayMs={60}>
            <SkillCard className={styles.web}>
              <div className={styles.lead}>
                <div className={styles.cardTop}><span className={styles.index}>02</span><span className={styles.icon}><Globe2 size={18} aria-hidden="true" /></span><span className={styles.category}>WEB EXPERIENCE</span></div>
                <SkillName name="TypeScript" sub="/ Next.js" />
              </div>
              <div className={styles.body}>
                <div className={styles.webCopy}>
                  <p className={styles.description}>集合駅を移動時間の公平さで選ぶ Web サービスと，このサイトをつくっています．</p>
                  <p className={styles.evidence}>EkiHub・このポートフォリオサイト</p>
                  <span className={styles.linkEntrance}><Link className={`${styles.textLink} press-effect`} href="#works">Web サービスへ <ArrowUpRight size={16} aria-hidden="true" /></Link></span>
                </div>
                <div className={styles.browserVisual} aria-hidden="true">
                  <div className={styles.browserBar}><i /><i /><i /><span>localhost</span></div>
                  <div className={styles.code}><span>&lt;<b>Idea</b></span><span>   language=<em>"TypeScript"</em></span><span>   framework=<em>"Next.js"</em></span><span>   /&gt;<i className={styles.caret} /></span></div>
                  <div className={styles.browserPreview}><span /><span /><span /></div>
                </div>
              </div>
            </SkillCard>
          </Reveal>
          <Reveal delayMs={60}>
            <SkillCard className={styles.python}>
              <div className={styles.lead}>
                <div className={styles.cardTop}><span className={styles.index}>03</span><span className={styles.icon}><Terminal size={18} aria-hidden="true" /></span><span className={styles.category}>AUTOMATION</span></div>
                <SkillName name="Python" />
              </div>
              <div className={styles.body}>
                <p className={styles.description}>動画をターミナルの文字で再生する CLI などをつくっています．</p>
                <div className={styles.pipeline} data-pipeline aria-hidden="true"><span><span>Data</span></span><i className={styles.dataLink}><i /></i><span><span>Script</span></span><i className={styles.dataLink}><i /></i><span><span>Done</span></span></div>
                <p className={styles.evidence}>データ処理・自動化・機械学習</p>
                <span className={styles.linkEntrance}><a className={`${styles.textLink} press-effect`} href={`${siteConfig.githubUrl}?tab=repositories&language=python`}>AeroPath / FraTerm など <ArrowUpRight size={15} aria-hidden="true" /></a></span>
                {FEATURES.skillLab && <a className={`${styles.labLink} press-effect`} href="#skill-lab" onClick={() => openLab('python')}>展示を見る <ArrowUpRight size={15} aria-hidden="true" /></a>}
              </div>
            </SkillCard>
          </Reveal>
          <Reveal delayMs={60}>
            <SkillCard className={styles.hardware}>
              <div className={styles.lead}>
                <div className={styles.cardTop}><span className={styles.index}>04</span><span className={styles.icon}><Cpu size={18} aria-hidden="true" /></span><span className={styles.category}>HARDWARE</span></div>
                <SkillName name="C" sub="/ Arduino" />
              </div>
              <div className={styles.body}>
                <p className={styles.description}>赤外線の同期信号で，最大 5 台が輪唱する合奏システムをつくりました．</p>
                <div className={styles.circuit} aria-hidden="true"><span /><span /><Cpu size={32} /><span /><span /></div>
                <p className={styles.evidence}>組込み開発・低レイヤプログラミング<br />電子工作・IoT プロトタイピング</p>
                {FEATURES.skillLab && <a className={`${styles.labLink} press-effect`} href="#skill-lab" onClick={() => openLab('hardware')}>展示を見る <ArrowUpRight size={15} aria-hidden="true" /></a>}
              </div>
            </SkillCard>
          </Reveal>
        </SurfaceCard>
        {FEATURES.skillLab && <SkillLab selected={selectedLab} onSelect={setSelectedLab} />}
        <Reveal delayMs={100}>
          <SkillExamples />
        </Reveal>
      </div>
    </section>
  );
}
