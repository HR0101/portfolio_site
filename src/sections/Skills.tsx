"use client";

import { useState } from 'react';
import dynamic from 'next/dynamic';
import { ArrowUpRight } from 'lucide-react';
import { IconLanding } from '../components/FallingIcons';
import { siteConfig } from '../config/site';
import type { SkillLabId } from './skillLab/SkillLab';
import { FEATURES } from '../config/features';
import styles from './Skills.module.css';

const SkillLab = dynamic(() => import('./skillLab/SkillLab').then(module => module.SkillLab));

interface SkillSpec {
  name: string;
  description: string;
  // 公開しているコードへの入口（アプリと Web サービスは，すぐ下の章で見せるので付けない）
  link?: { label: string; href: string };
  lab?: SkillLabId;
}

const SKILLS: readonly SkillSpec[] = [
  { name: 'Swift', description: 'iPhone と Mac のアプリを，企画から公開まで 1 人でつくっています（SwiftUI / UIKit）．' },
  { name: 'TypeScript', description: '集合駅を移動時間の公平さで選ぶ Web サービスと，このサイトをつくっています（Next.js）．' },
  {
    name: 'Python',
    description: '動画をターミナルの文字で再生する CLI などをつくっています．',
    link: { label: 'AeroPath / FraTerm など', href: `${siteConfig.githubUrl}?tab=repositories&language=python` },
    lab: 'python',
  },
  {
    name: 'C',
    description: '赤外線の同期信号で，最大 5 台が輪唱する合奏システムをつくりました（Arduino）．',
    link: { label: 'hackathon_42', href: `${siteConfig.githubUrl}/hackathon_42` },
    lab: 'hardware',
  },
];

// 左に，Swift でつくったアプリの実画面．右に，言語の名前と説明の行を並べる
export function Skills() {
  const [selectedLab, setSelectedLab] = useState<SkillLabId>('hardware');
  const openLab = (id: SkillLabId) => {
    setSelectedLab(id);
    document.getElementById(`skill-lab-tab-${id}`)?.focus({ preventScroll: true });
  };
  return (
    <div id="skills" data-testid="skills-section" className={styles.section}>
      <div className="home-heading-floor">
        <h2 className="home-heading">使っている技術</h2>
        <IconLanding name="ふしぎなどうぶつえん" />
      </div>
      <div className={styles.layout}>
        <figure className={styles.figure}>
          <IconLanding name="Tsumugi" />
          <div className={styles.devices}>
            <img src="/projects/teledeck-screens/panel.webp" alt="iPad で動く TeleDeck．Mac を操作するボタンが並ぶ画面" width={1280} height={883} loading="lazy" decoding="async" />
            <img src="/projects/tsumugi-screens/item-summary.webp" alt="iPhone で動く Tsumugi．保存した記事の信頼度・鮮度と要約の画面" width={840} height={1827} loading="lazy" decoding="async" />
          </div>
          <figcaption className="home-note">Swift でつくった TeleDeck と Tsumugi．TeleDeck のボタンの並びは見本です．</figcaption>
        </figure>
        <ul className={styles.rows}>
          {SKILLS.map(skill => (
            <li key={skill.name}>
              <h3>{skill.name}</h3>
              <p>
                {skill.description}
                {skill.link && (
                  <a className="home-link" href={skill.link.href} target="_blank" rel="noopener noreferrer">
                    {skill.link.label}
                    <ArrowUpRight size={13} aria-hidden="true" />
                  </a>
                )}
                {FEATURES.skillLab && skill.lab && (
                  <a className="home-link" href="#skill-lab" onClick={() => openLab(skill.lab!)}>展示を見る</a>
                )}
              </p>
            </li>
          ))}
        </ul>
      </div>
      {FEATURES.skillLab && <SkillLab selected={selectedLab} onSelect={setSelectedLab} />}
    </div>
  );
}
