"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowUpRight,
} from 'lucide-react';
import { GitHubIcon } from '../components/icons/GitHubIcon';
import { TypingTerminal, type TerminalLine } from '../components/TypingTerminal';
import { formatRelativeTime } from '../lib/format';
import { RollingNumber } from '../components/RollingNumber';
import { ContributionTooltip } from '../components/ContributionTooltip';
import { useInView } from '../hooks/useInView';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion';
import { clamp, subscribeToScroll } from '../lib/scrollObserver';
import { contributionCellDelay } from '../lib/worksGithubMotion';
import { SectionHeading } from '../components/SectionHeading';
import { SurfaceCard } from '../components/SurfaceCard';
import { siteConfig } from '../config/site';
import {
  LANGUAGE_DOT_COUNT,
  OTHER_LANGUAGE_NAME,
  allocateLanguageDots,
  countRepositoryLanguages,
  expandLanguageDots,
  languageDotDelay,
  type LanguageAmount,
} from '../lib/languageDots';
import githubSnapshot from '../data/github-snapshot.json';
import { devLog } from '../data/devLog';
import { FEATURES } from '../config/features';
import devLogStyles from './DevLog.module.css';
import {
  fetchActivity,
  type GitHubEvent,
  fetchContributions,
  fetchRepos,
  type ApiStatus,
  type ContributionCalendar,
  type GitHubLanguage,
  type GitHubRepo,
} from '../services/githubService';

// 曜日ラベル（GitHub と同じく，日曜始まりで月・水・金だけを表示する）
const WEEKDAY_LABELS = ['', 'Mon', '', 'Wed', '', 'Fri', ''];

// 週の先頭日から月の略称（Jan など）を作る
function formatMonthLabel(dateText: string): string {
  return new Date(dateText).toLocaleDateString('en-US', { month: 'short' });
}

// その週から新しい月が始まるかどうか（＝月ラベルを出すか）を判定する
function shouldShowMonthLabel(
  weeks: ContributionCalendar['weeks'],
  weekIndex: number,
): boolean {
  const currentMonth = new Date(weeks[weekIndex][0].date).getMonth();
  if (weekIndex === 0) {
    // 左端は，次の週で月が変わるなら重なるので出さない
    return new Date(weeks[1]?.[0]?.date ?? weeks[0][0].date).getMonth() === currentMonth;
  }
  return new Date(weeks[weekIndex - 1][0].date).getMonth() !== currentMonth;
}

// Contribution Graph をスクロールで現すときの，先頭に付ける余白（進捗の割合）
const CONTRIBUTION_REVEAL_LEAD = 0.18;


const NOTICE_EXIT_MS = 160;
const CONTRIBUTION_ENTER_RATIO = 0.32;
const SKELETON_WEEK_COUNT = 52;
const SKELETON_DAY_COUNT = 7;
const STATIC_EXPORT = process.env.NEXT_PUBLIC_STATIC_EXPORT === '1';
const snapshotDate = new Intl.DateTimeFormat('ja-JP', {
  timeZone: 'Asia/Tokyo', year: 'numeric', month: 'long', day: 'numeric',
}).format(new Date(githubSnapshot.generatedAt));
const formatSnapshotDate = (iso: string) => new Intl.DateTimeFormat('ja-JP', {
  timeZone: 'Asia/Tokyo', year: 'numeric', month: 'long', day: 'numeric',
}).format(new Date(iso));


// 複数 API の状態から，利用者へ知らせるべき最も重大な状態を選ぶ
function aggregateApiStatus(statuses: ApiStatus[]): ApiStatus {
  if (statuses.includes('offline')) return 'offline';
  if (statuses.includes('rate_limited')) return 'rate_limited';
  if (statuses.includes('no_token')) return 'no_token';
  return 'success';
}



// 言語の点の濃さ（墨色の割合）．多い言語ほど濃い．「その他」はいちばん淡い．
// 2026-12-04．ユーザー指定「白と黒だけ」で，GitHub の言語の色をやめて灰の階調にした（言語の区別は凡例の名前と割合で伝える）
const LANGUAGE_SHADES = [100, 74, 52, 36, 24] as const;
const OTHER_LANGUAGE_SHADE = 14;

// 何番目の言語か（多い順）から，点と凡例の色を決める
function getLanguageShade(index: number, name: string): string {
  const share = name === OTHER_LANGUAGE_NAME
    ? OTHER_LANGUAGE_SHADE
    : LANGUAGE_SHADES[Math.min(index, LANGUAGE_SHADES.length - 1)];
  return `color-mix(in srgb, var(--site-ink) ${share}%, transparent)`;
}

// 言語の割合を 100 個の点で見せる．点は列ごとに上から埋めるので，1 つの言語が左から右へ続く塊になる．
// コード量（バイト数）が取れないときは，公開リポジトリの件数で割合を出す．
function LanguageDots({ amounts, basis, asOf }: { amounts: LanguageAmount[]; basis: 'bytes' | 'repos'; asOf?: string }) {
  const groups = useMemo(() => allocateLanguageDots(amounts), [amounts]);
  const dots = useMemo(() => expandLanguageDots(groups), [groups]);
  // 取得前も同じ場所に点を並べておき（灯っていない状態），取得後に灯す
  const { ref, isInView } = useInView<HTMLElement>();
  const [active, setActive] = useState<number | null>(null);
  const ready = groups.length > 0;
  const caption = basis === 'bytes'
    ? `公開リポジトリの言語（コード量．GitHub の集計${asOf ? `，${formatSnapshotDate(asOf)}時点` : ''}）`
    : '公開リポジトリの主な言語（リポジトリの数）';
  // 凡例に重ねたときだけ，その言語の点を残して他を淡くする（マウスのみ．情報は凡例の文字にもある）
  const highlight = (event: PointerEvent<HTMLLIElement>, index: number) => {
    if (event.pointerType === 'mouse') setActive(index);
  };

  return (
    <figure ref={ref} className={devLogStyles.languages} data-lit={isInView && ready} data-highlight={active !== null}>
      <figcaption>{caption}</figcaption>
      <div className={devLogStyles.dotField} aria-hidden="true">
        {Array.from({ length: LANGUAGE_DOT_COUNT }, (_, index) => {
          const groupIndex = dots[index];
          const group = groupIndex === undefined ? undefined : groups[groupIndex];
          return (
            <i
              key={index}
              data-active={active === groupIndex}
              style={{
                '--dot-color': group && groupIndex !== undefined ? getLanguageShade(groupIndex, group.name) : 'var(--site-line)',
                '--dot-delay': `${languageDotDelay(index)}ms`,
              } as CSSProperties}
            />
          );
        })}
      </div>
      <ul className={devLogStyles.languageLegend} aria-label="言語ごとの割合">
        {groups.map((group, index) => (
          <li
            key={group.name}
            data-active={active === index}
            onPointerEnter={(event) => highlight(event, index)}
            onPointerLeave={() => setActive(null)}
          >
            <span className={devLogStyles.languageSwatch} style={{ '--dot-color': getLanguageShade(index, group.name) } as CSSProperties} aria-hidden="true" />
            <span className={devLogStyles.languageName}>{group.name}</span>
            <span className={devLogStyles.languageShare}>
              {group.dots}%
              {basis === 'repos' && <span className={devLogStyles.languageCount}>（{group.size}件）</span>}
            </span>
          </li>
        ))}
      </ul>
    </figure>
  );
}

// ターミナルの演出：ビルドの様子のあと，GitHub の実際の記録（公開リポジトリの数・最近の活動）を打ち出す
const BUILD_LINE: TerminalLine = {
  command: 'xcodebuild -scheme Subghost build',
  output: ['CompileSwiftSources normal arm64 com.apple.xcode.tools.swift.compiler', '** BUILD SUCCEEDED **'],
};
// 最近の活動として打ち出す件数
const RECENT_EVENT_LINES = 3;
const TAIL_LINES: TerminalLine[] = [
  {
    command: 'git push origin main',
    output: [
      'Enumerating objects: 19, done.',
      'Writing objects: 100% (11/11), 3.21 KiB | 3.21 MiB/s, done.',
      'To https://github.com/HR0101/portfolio_site.git',
      '   629c13e..c39d579  main -> main',
    ],
  },
  {
    command: 'curl -sI https://ekihub.jp | head -1',
    output: ['HTTP/2 200'],
  },
];

// ターミナルに打ち出す行（GitHub の値が届くまでは，取れた分だけ）
function buildTerminalLines(repoCount: number | null, events: GitHubEvent[]): TerminalLine[] {
  const lines: TerminalLine[] = [BUILD_LINE];
  if (repoCount !== null) {
    lines.push({ command: `gh repo list ${siteConfig.githubUsername} --visibility public --limit 200 | wc -l`, output: [String(repoCount)] });
  }
  if (events.length > 0) {
    lines.push({
      command: `gh api users/${siteConfig.githubUsername}/events --jq '.[:${events.length}]'`,
      output: events.map((event) => `${formatRelativeTime(event.createdAt).padEnd(5, '　')} ${event.repoName.replace(`${siteConfig.githubUsername}/`, '')}  ${event.summary}`),
    });
  }
  return [...lines, ...TAIL_LINES];
}

function ActivityTerminal({ repoCount }: { repoCount: number | null }) {
  const { ref, isInView } = useInView<HTMLDivElement>();
  const [events, setEvents] = useState<GitHubEvent[]>([]);
  useEffect(() => {
    if (!isInView) return;
    let active = true;
    fetchActivity().then((activity) => {
      if (active) setEvents(activity.events.slice(0, RECENT_EVENT_LINES));
    }).catch(() => { /* オフライン時もビルドと公開の演出は残す． */ });
    return () => { active = false; };
  }, [isInView]);
  const lines = useMemo(() => buildTerminalLines(repoCount, events), [repoCount, events]);
  return (
    <div ref={ref} className={devLogStyles.terminal}>
      {isInView && (
        <TypingTerminal
          lines={lines}
          prompt="~/HR0101 %"
          accessibleText="ターミナルの演出です．ビルドのあと，GitHub の公開リポジトリの数と最近の活動を打ち出します．"
        />
      )}
    </div>
  );
}

export function GitHubActivity() {
  const [repos, setRepos] = useState<GitHubRepo[]>([]);
  const [codeLanguages, setCodeLanguages] = useState<GitHubLanguage[] | null>(null);
  const [languagesAt, setLanguagesAt] = useState<string | undefined>(undefined);
  const [calendar, setCalendar] = useState<ContributionCalendar | null>(null);
  const [fallbackFailed, setFallbackFailed] = useState(false);
  const [apiStatus, setApiStatus] = useState<ApiStatus | 'loading'>('loading');

  // リポジトリ（言語の割合）と草データをまとめて読み込む
  const loadData = useCallback(async () => {
    setApiStatus('loading');
    try {
      const [reposResult, contribResult] = await Promise.all([
        fetchRepos(),
        fetchContributions(),
      ]);
      setRepos(reposResult.repos);
      setCodeLanguages(reposResult.languages && reposResult.languages.length > 0 ? reposResult.languages : null);
      setLanguagesAt(reposResult.languagesAt);
      setCalendar(contribResult.calendar);
      setApiStatus(
        aggregateApiStatus([
          reposResult.apiStatus,
          contribResult.apiStatus,
        ]),
      );
    } catch {
      // 各フェッチ関数内でフォールバック済みだが，念のため安全側に倒す
      setApiStatus('offline');
    }
  }, []);

  // ヒーローの集計は先に取得し，数百個のグラフ要素はこの章の手前で組み立てる．
  const { ref: githubRef, isInView: nearGithub } = useInView<HTMLElement>(0, false, undefined, '900px');
  useEffect(() => {
    if (nearGithub) void loadData();
  }, [loadData, nearGithub]);

  const { ref: contributionRef, isInView: contributionVisible } = useInView<HTMLDivElement>();
  const contributionClipRef = useRef<HTMLDivElement>(null);
  const reducedMotion = usePrefersReducedMotion();
  // マスに重ねたときの吹き出しを置く枠
  const contributionTileRef = useRef<HTMLDivElement | null>(null);

  const latest = apiStatus === 'success'
    ? repos.filter(repo => repo.htmlUrl.startsWith(siteConfig.githubUrl + '/') && Number.isFinite(Date.parse(repo.updatedAt)))
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))[0]
    : undefined;
  const isLoading = apiStatus === 'loading';
  const [noticeStatus, setNoticeStatus] = useState<ApiStatus | null>(null);
  const [noticeVisible, setNoticeVisible] = useState(false);

  useEffect(() => {
    if (apiStatus === 'offline' || apiStatus === 'rate_limited') {
      setNoticeStatus(apiStatus);
      const frame = requestAnimationFrame(() => setNoticeVisible(true));
      return () => cancelAnimationFrame(frame);
    }
    setNoticeVisible(false);
    const timer = window.setTimeout(() => setNoticeStatus(null), NOTICE_EXIT_MS);
    return () => window.clearTimeout(timer);
  }, [apiStatus]);

  useEffect(() => {
    const node = contributionClipRef.current;
    const container = contributionRef.current;
    if (!node || !container) return;
    if (reducedMotion) {
      node.style.removeProperty('--contribution-clip');
      return;
    }
    // スクロールで React を再描画しない．見えた列は戻るスクロールでも隠さない．
    let revealed = 0;
    return subscribeToScroll(() => {
      const bounds = container.getBoundingClientRect();
      const progress = clamp((window.innerHeight - bounds.top) / (window.innerHeight * CONTRIBUTION_ENTER_RATIO + bounds.height * 0.4));
      revealed = Math.max(revealed, clamp(progress + CONTRIBUTION_REVEAL_LEAD));
      node.style.setProperty('--contribution-clip', `${((1 - revealed) * 100).toFixed(1)}%`);
    });
  }, [contributionRef, reducedMotion, isLoading]);

  // 言語の割合の元：コード量があればそれを，無ければ公開リポジトリの件数を使う
  const languageAmounts = useMemo<LanguageAmount[]>(
    () => codeLanguages ?? countRepositoryLanguages(repos),
    [codeLanguages, repos],
  );

  return (
    <section
      ref={githubRef}
      id="github"
      data-puddle-scene="midnight"
      data-testid="github-section"
      className="tinted"
    >
      <div className="max-w-[1120px] mx-auto px-6">
        <SurfaceCard variant="float" className={devLogStyles.logOpening}>
          <SectionHeading
            title="GitHub"
            size="display"
            align="start"
            description={STATIC_EXPORT
              ? `GitHub で公開している開発の記録です．言語の割合は${snapshotDate}に取得した情報を含みます．`
              : `GitHub API から ${siteConfig.githubUsername} の公開リポジトリの言語と，直近 1 年の貢献を取得して表示しています．`}
          />
          {latest && (
            <p className={devLogStyles.latest}>
              最近更新されたリポジトリ
              <a href={latest.htmlUrl} target="_blank" rel="noopener noreferrer">{latest.name} ↗</a>
              <time dateTime={latest.updatedAt}>{new Date(latest.updatedAt).toLocaleDateString('ja-JP', { timeZone: 'Asia/Tokyo' })}</time>
            </p>
          )}
          <div className={devLogStyles.languageColumn}>
            <LanguageDots
              amounts={languageAmounts}
              basis={codeLanguages ? 'bytes' : 'repos'}
              asOf={codeLanguages ? languagesAt : undefined}
            />
          </div>
        </SurfaceCard>

        {/* API 接続状態の通知バナー */}
        <div className={devLogStyles.noticeSlot} data-open={noticeVisible}>
          <div>
            {noticeStatus && (
              <div
                className={`${devLogStyles.notice} glass-dense flex items-start gap-3 p-4 text-subtle dark:text-night-subtle`}
                role="status"
              >
                <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
                <p className="text-sm leading-relaxed">
                  GitHub API に接続できないため（
                  {noticeStatus === 'rate_limited' ? 'レート制限' : 'オフライン'}
                  ），取得できない箇所には保存済みの実在データを表示しています．
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Contribution Graph（草） */}
        <div
          ref={contributionRef}
          className={`${devLogStyles.contributions} mt-8`}
          data-graph-visible={contributionVisible && !isLoading}
          data-loading={isLoading}
          data-fallback-empty={!calendar && fallbackFailed ? 'true' : undefined}
        >
          <SurfaceCard padding="lg">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <h3 className="flex items-center gap-2.5 font-bold ink-tier-100">
                Contributions
              </h3>
              {(calendar || !fallbackFailed) && (
                <span className={`${devLogStyles.scrollHint} md:hidden`}>横にスクロールできます</span>
              )}
            </div>
            <div className={devLogStyles.contributionStage} aria-busy={isLoading}>
              {isLoading && (
                <div
                  className={devLogStyles.contributionSkeleton}
                  role="status"
                  aria-live="polite"
                >
                  <span className="sr-only">Contribution Graph を読み込んでいます…</span>
                  <div className={devLogStyles.skeletonSummary} aria-hidden="true" />
                  <div className={devLogStyles.skeletonGridWrap} aria-hidden="true">
                    <div className={devLogStyles.skeletonWeekdays}>
                      {WEEKDAY_LABELS.map((label, dayIndex) => (
                        <span key={dayIndex} className={devLogStyles.skeletonWeekday}>
                          {label}
                        </span>
                      ))}
                    </div>
                    <div className={devLogStyles.skeletonWeeks}>
                      {Array.from({ length: SKELETON_WEEK_COUNT }, (_, weekIndex) => (
                        <div key={weekIndex} className={devLogStyles.skeletonWeek}>
                          {Array.from({ length: SKELETON_DAY_COUNT }, (_, dayIndex) => (
                            <span
                              key={dayIndex}
                              className={devLogStyles.skeletonCell}
                              style={{ '--skeleton-delay': `${(weekIndex % 8) * 70 + dayIndex * 20}ms` } as CSSProperties}
                            />
                          ))}
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className={devLogStyles.skeletonLegend} aria-hidden="true" />
                </div>
              )}
              <div ref={contributionClipRef} className={devLogStyles.contributionWipe}>
          {calendar ? (
            <div ref={contributionTileRef} className={`${devLogStyles.graphTile} tile relative p-5`}>
              <ContributionTooltip containerRef={contributionTileRef} />
              <p className="text-sm text-subtle dark:text-night-subtle mb-4">
                直近1年間で{' '}
                <RollingNumber
                  value={calendar.totalContributions}
                  className="font-bold text-ink dark:text-night-ink tabular-nums"
                />{' '}
                contributions
              </p>
              <div className={`${devLogStyles.scrollChartWrap} overflow-x-auto pb-2`}>
                <div
                  className="w-max"
                  role="img"
                  aria-label={`GitHub Contribution Graph．直近1年間で${calendar.totalContributions} contributions`}
                >
                  {/* 月ラベル（本家と同じく，月が変わる週の上に置く） */}
                  <div className={`${devLogStyles.graphLabels} flex gap-[3px] ml-[26px] mb-1 h-[13px]`}>
                    {calendar.weeks.map((week, weekIndex) => (
                      <div key={weekIndex} className="relative w-[10px]">
                        {shouldShowMonthLabel(calendar.weeks, weekIndex) && (
                          <span className="absolute left-0 top-0 text-[11px] leading-none text-subtle dark:text-night-subtle whitespace-nowrap">
                            {formatMonthLabel(week[0].date)}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>

                  <div className="flex gap-[3px]">
                    {/* 曜日ラベル（本家と同じく Mon / Wed / Fri のみ） */}
                    <div className={`${devLogStyles.graphLabels} flex flex-col gap-[3px] w-[23px] shrink-0`}>
                      {WEEKDAY_LABELS.map((label, dayIndex) => (
                        <span
                          key={dayIndex}
                          className="h-[10px] text-[11px] leading-[10px] text-subtle dark:text-night-subtle"
                        >
                          {label}
                        </span>
                      ))}
                    </div>

                    {/* 週ごとの列 */}
                    {calendar.weeks.map((week, weekIndex) => (
                      <div key={weekIndex} className="flex flex-col gap-[3px]">
                        {week.map((day) => (
                          <div
                            key={day.date}
                            data-contribution-date={day.date}
                            data-contribution-count={day.count}
                            className={`${devLogStyles.contributionCell} w-[10px] h-[10px] rounded-[2px] contrib-${day.level}`}
                            style={{ '--cell-delay': `${contributionCellDelay(weekIndex, day.level)}ms` } as CSSProperties}
                            aria-hidden="true"
                          />
                        ))}
                      </div>
                    ))}
                  </div>
                </div>

                {/* 凡例（本家と同じ Less → More） */}
                <div className={`${devLogStyles.graphLabels} contribution-legend flex items-center justify-end gap-1 mt-3 text-[11px] text-subtle dark:text-night-subtle`}>
                  <span className="mr-1">Less</span>
                  {[0, 1, 2, 3, 4].map((level) => (
                    <span
                      key={level}
                      className={`w-[10px] h-[10px] rounded-[2px] contrib-${level}`}
                      aria-hidden="true"
                    />
                  ))}
                  <span className="ml-1">More</span>
                </div>
              </div>
            </div>
          ) : fallbackFailed ? (
            <div className={devLogStyles.fallbackNotice}>
              <p className="text-sm text-subtle dark:text-night-subtle leading-relaxed">
                Contribution Graph の画像を取得できませんでした．直近の活動は GitHub のプロフィールページで確認できます．
              </p>
              <a
                href={siteConfig.githubUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 min-h-[44px] text-sm font-semibold text-ink dark:text-night-ink underline underline-offset-4"
              >
                GitHub プロフィールを開く <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
              </a>
            </div>
          ) : isLoading ? null : (
            // GITHUB_TOKEN 未設定時は外部サービスの画像で代替表示する（ImageReveal の待機で消えないよう eager 読み込み）
            <div
              className={`${devLogStyles.graphTile} ${devLogStyles.fallbackTile} ${devLogStyles.scrollChartWrap} tile p-5 overflow-x-auto`}
            >
              <div>
                <img
                  // 色は墨色の階調（2026-12-04．白と黒だけ）．自前で描く草（globals.css の .contrib-*）とそろえる
                  src={`https://ghchart.rshah.org/1d1d1f/${siteConfig.githubUsername}`}
                  alt={`${siteConfig.githubUsername} の GitHub Contribution Graph`}
                  className="w-full min-w-[640px] h-auto"
                  // 読み込み前も高さを確保し，表示のずれを防ぐ
                  width={880}
                  height={128}
                  loading="eager"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={() => setFallbackFailed(true)}
                />
              </div>
            </div>
          )}
              </div>
            </div>
          </SurfaceCard>
        </div>

        <ActivityTerminal repoCount={apiStatus === 'success' ? repos.length : null} />

        {/* 手動の制作記録は API の取得状態にかかわらず表示する． */}
        {FEATURES.devLog && (
        <SurfaceCard
          as="section"
          variant="float"
          className={devLogStyles.section}
          aria-labelledby="dev-log-heading"
          data-testid="dev-log"
        >
          <header className={devLogStyles.heading}>
            <h3 id="dev-log-heading" className="ink-tier-100">最近の制作記録</h3>
            <p className="ink-tier-60">手動で更新しています</p>
          </header>
          <ol className={devLogStyles.list}>
            {devLog.map((entry) => (
              <li key={entry.id} className={devLogStyles.entry}>
                <time dateTime={entry.date}>{entry.date}</time>
                <div>
                  <h4>{entry.title}</h4>
                  <p>{entry.change}</p>
                  <p className={devLogStyles.benefit}>{entry.benefit}</p>
                  {entry.link && (
                    <Link href={entry.link.href} className={`${devLogStyles.link} quiet-link`}>
                      {entry.link.label}
                    </Link>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </SurfaceCard>
        )}

        <div className={devLogStyles.repositoryLink}>
          <a
            className="portfolio-text-link"
            href={`${siteConfig.githubUrl}?tab=repositories`}
            target="_blank"
            rel="noopener noreferrer"
          >
            <GitHubIcon className="h-[18px] w-[18px]" />
            GitHub でリポジトリを見る
            <ArrowUpRight size={15} aria-hidden="true" />
            <span className="sr-only">（新しいタブで開きます）</span>
          </a>
        </div>
      </div>
    </section>
  );
}
