"use client";

import { useState } from 'react';
import dynamic from 'next/dynamic';
import { ArrowUpRight } from 'lucide-react';
import { Reveal } from '../components/Reveal';
import { SectionHeading } from '../components/SectionHeading';
import { SurfaceCard } from '../components/SurfaceCard';
import { SplitTextReveal } from '../components/SplitTextReveal';
import { siteConfig } from '../config/site';
import { SkillExamples } from './SkillExamples';
import type { SkillLabId } from './skillLab/SkillLab';
import { FEATURES } from '../config/features';
import styles from './Skills.module.css';

const SkillLab = dynamic(() => import('./skillLab/SkillLab').then(module => module.SkillLab));

interface SkillSpec {
  name: string;
  sub?: string;
  description: string;
  evidence: string;
  link?: { label: string; href: string };
  lab?: SkillLabId;
}

// 夕方の路面に，言語の名前を画面の幅いっぱいの大きな文字で並べる（絵や図は置かない）
const SKILLS: readonly SkillSpec[] = [
  {
    name: 'Swift',
    sub: 'SwiftUI',
    description: 'iPhone と Mac のアプリを，企画から公開まで 1 人でつくっています．',
    evidence: 'SwiftUI / UIKit',
    link: { label: 'つくったアプリへ', href: '#projects' },
  },
  {
    name: 'TypeScript',
    sub: 'Next.js',
    description: '集合駅を移動時間の公平さで選ぶ Web サービスと，このサイトをつくっています．',
    evidence: 'EkiHub・このポートフォリオサイト',
    link: { label: 'Web サービスへ', href: '#works' },
  },
  {
    name: 'Python',
    description: '動画をターミナルの文字で再生する CLI などをつくっています．',
    evidence: 'データ処理・自動化・機械学習',
    link: { label: 'AeroPath / FraTerm など', href: `${siteConfig.githubUrl}?tab=repositories&language=python` },
    lab: 'python',
  },
  {
    name: 'C',
    sub: 'Arduino',
    description: '赤外線の同期信号で，最大 5 台が輪唱する合奏システムをつくりました．',
    evidence: '組込み開発・低レイヤプログラミング・電子工作',
    link: { label: 'hackathon_42', href: `${siteConfig.githubUrl}/hackathon_42` },
    lab: 'hardware',
  },
];

export function Skills() {
  const [selectedLab, setSelectedLab] = useState<SkillLabId>('hardware');
  const openLab = (id: SkillLabId) => {
    setSelectedLab(id);
    document.getElementById(`skill-lab-tab-${id}`)?.focus({ preventScroll: true });
  };
  return (
    <section id="skills" data-puddle-scene="dusk" data-testid="skills-section" className={styles.section}>
      <div className={styles.wide}>
        <SurfaceCard variant="float">
          <SectionHeading
            title="使っている技術"
            align="start"
            description="作品で使った言語とフレームワークです．一覧から，その技術でつくった作品へ進めます．"
          />
        </SurfaceCard>
        <ul className={styles.rows}>
          {SKILLS.map((skill) => (
            <li key={skill.name} className={styles.row}>
              <SurfaceCard variant="float" className={styles.rowInner}>
                <h3 className={styles.name}>
                  <SplitTextReveal text={skill.name} />
                  {skill.sub && <span className={styles.sub}>{skill.sub}</span>}
                </h3>
                <Reveal className={styles.body}>
                  <p className={styles.description}>{skill.description}</p>
                  <p className={styles.evidence}>{skill.evidence}</p>
                  {skill.link && (
                    <a className={`${styles.link} ${skill.link.href.startsWith('#') ? 'quiet-link' : ''} press-effect`} href={skill.link.href}>
                      {skill.link.label}
                      {!skill.link.href.startsWith('#') && <ArrowUpRight size={15} aria-hidden="true" />}
                    </a>
                  )}
                  {FEATURES.skillLab && skill.lab && (
                    <a className={`${styles.link} press-effect`} href="#skill-lab" onClick={() => openLab(skill.lab!)}>
                      展示を見る
                    </a>
                  )}
                </Reveal>
              </SurfaceCard>
            </li>
          ))}
        </ul>
      </div>
      <div className="max-w-[1120px] mx-auto px-6">
        {FEATURES.skillLab && <SkillLab selected={selectedLab} onSelect={setSelectedLab} />}
        <Reveal delayMs={100}>
          <SkillExamples />
        </Reveal>
      </div>
    </section>
  );
}
