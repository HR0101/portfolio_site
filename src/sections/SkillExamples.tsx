"use client";

import { useId, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Code2 } from 'lucide-react';
import { ArrowSwap } from '../components/ArrowSwap';
import { SurfaceCard } from '../components/SurfaceCard';
import { SKILL_EXAMPLES, SKILL_TOOL_GROUPS } from '../data/skillExamples';
import styles from './SkillExamples.module.css';

const examples = new Map(SKILL_EXAMPLES.map(example => [example.technology, example]));

export function SkillExamples() {
  const [selected, setSelected] = useState(SKILL_EXAMPLES[0]);
  const panelId = useId();
  const headingId = useId();
  const Icon = selected.icon ?? Code2;

  return (
    <SurfaceCard id="skill-examples" variant="float" className={styles.root}>
      <div className={styles.heading}>
        <h3 id={headingId}>技術と，使った場面</h3>
        <p>技術名を選ぶと，使用例が切り替わります．</p>
      </div>
      <div className={styles.groups}>
        {SKILL_TOOL_GROUPS.map(({ title, technologies }) => (
          <div key={title} className={styles.group}>
            <h4>{title}</h4>
            <ul aria-label={title}>
              {technologies.map(value => {
                const example = examples.get(value);
                return (
                  <li key={value}>
                    {example ? (
                      <button type="button" aria-pressed={selected === example} aria-controls={panelId}
                        data-skill-technology={value} className={styles.technology}
                        onPointerEnter={event => {
                          if (event.pointerType !== 'touch' && matchMedia('(hover: hover) and (pointer: fine)').matches) {
                            setSelected(example);
                          }
                        }}
                        onFocus={() => setSelected(example)}
                        onClick={() => setSelected(example)}>
                        {value}
                      </button>
                    ) : <span className={styles.staticTechnology}>{value}</span>}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
      <div id={panelId} role="region" aria-labelledby={headingId} className={styles.example}
        data-skill-example={selected.technology}>
        <div className={styles.visual} aria-hidden="true">
          {selected.imageSrc ? <Image src={selected.imageSrc} alt="" width={72} height={72} sizes="72px" />
            : <Icon size={40} strokeWidth={1.4} />}
        </div>
        <div aria-live="polite" aria-atomic="true">
          <p className={styles.technologyLabel}>{selected.technology} の使用例</p>
          <h4>{selected.name}</h4>
          <p className={styles.description}>{selected.description}</p>
        </div>
        {selected.external ? (
          <a className={styles.link} href={selected.href} target="_blank" rel="noopener noreferrer">
            ソースコードを見る<ArrowSwap size={15} /><span className="sr-only">（新しいタブで開きます）</span>
          </a>
        ) : (
          <Link className={styles.link} href={selected.href}>紹介を見る<ArrowSwap size={15} /></Link>
        )}
      </div>
    </SurfaceCard>
  );
}
