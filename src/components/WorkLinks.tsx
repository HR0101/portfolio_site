import type { CSSProperties } from 'react';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { RollLabel } from './RollLabel';
import { ArrowSwap } from './ArrowSwap';
import { GitHubIcon } from './icons/GitHubIcon';
import { siteConfig } from '../config/site';
import { buildRepositoryUrl } from '../data/apps';
import type { Work } from '../data/works';

// 外部サイトと GitHub へのリンク一式．
// glass：水溜まりの背景の上（ホームの Works）では，濡れたガラスのボタンにする（refinements.css）
export function WorkLinks({ work, glass = false }: { work: Work; glass?: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      {work.detailHref && (
        <Link
          href={work.detailHref}
          className={`world-wipe arrow-swap-host inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold ${glass ? 'glass-tinted' : 'bg-ink dark:bg-night-ink text-white dark:text-night'}`}
          style={glass ? undefined : { '--wipe-color': 'var(--site-accent)' } as CSSProperties}
        >
          <span className="world-wipe-fill" aria-hidden="true" />
          紹介ページを見る
          <ArrowSwap />
        </Link>
      )}
      <a
        href={work.url}
        target="_blank"
        rel="noopener noreferrer"
        className={`roll-label-host inline-flex items-center gap-1.5 rounded-full px-5 py-2.5 text-sm font-semibold text-ink dark:text-night-ink ${glass ? 'glass' : 'border border-soft dark:border-night-border bg-white dark:bg-night-soft transition-colors hover:border-ink dark:hover:border-night-ink'}`}
      >
        <RollLabel text={work.kind === 'game' ? 'あそぶ' : work.host} />
        <ArrowUpRight size={15} aria-hidden="true" />
        <span className="sr-only">（新しいタブで開きます）</span>
      </a>
      {work.repository && (
        <a
          href={buildRepositoryUrl(siteConfig.githubUsername, work.repository)}
          target="_blank"
          rel="noopener noreferrer"
          className="line-sweep-host inline-flex items-center gap-1.5 px-2 py-2.5 text-sm text-subtle dark:text-night-subtle hover:text-ink dark:hover:text-night-ink transition-colors"
        >
          <GitHubIcon className="w-4 h-4" />
          <span className="line-sweep">ソースコード</span>
          <span className="sr-only">（GitHub・新しいタブで開きます）</span>
        </a>
      )}
    </div>
  );
}
