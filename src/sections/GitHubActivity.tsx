"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
} from 'lucide-react';
import { GitHubIcon } from '../components/icons/GitHubIcon';
import { RollingNumber } from '../components/RollingNumber';
import { ContributionTooltip } from '../components/ContributionTooltip';
import { useInView } from '../hooks/useInView';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion';
import { clamp, subscribeToScroll } from '../lib/scrollObserver';
import { contributionCellDelay } from '../lib/worksGithubMotion';
import { SectionHeading } from '../components/SectionHeading';
import { SurfaceCard } from '../components/SurfaceCard';
import { siteConfig } from '../config/site';
import { allocateLanguageDots, countRepositoryLanguages, type LanguageAmount } from '../lib/languageDots';
import githubSnapshot from '../data/github-snapshot.json';
import { devLog } from '../data/devLog';
import { FEATURES } from '../config/features';
import devLogStyles from './DevLog.module.css';
import {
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

// 言語の割合を 1 行の文字で見せる．
// コード量（バイト数）が取れないときは，公開リポジトリの件数で割合を出す．
function LanguageShares({ amounts, basis, asOf }: { amounts: LanguageAmount[]; basis: 'bytes' | 'repos'; asOf?: string }) {
  const groups = useMemo(() => allocateLanguageDots(amounts), [amounts]);
  const caption = basis === 'bytes'
    ? `公開リポジトリの言語（コード量．GitHub の集計${asOf ? `，${formatSnapshotDate(asOf)}時点` : ''}）`
    : '公開リポジトリの主な言語（リポジトリの数）';

  return (
    <figure className={devLogStyles.languages} data-ready={groups.length > 0}>
      <figcaption>{caption}</figcaption>
      <ul className={devLogStyles.languageList} aria-label="言語ごとの割合">
        {groups.map((group) => (
          <li key={group.name}>
            {group.name}{' '}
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

// 制作記録のアイコンの元の大きさ（px）．見せる大きさは CSS で決める
const ENTRY_ICON_SIZE = 512;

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
      data-testid="github-section"
      className="tinted"
    >
      <div className="max-w-[1120px] mx-auto px-6">
        <SurfaceCard variant="float">
          <SectionHeading title={FEATURES.devLog ? '最近の制作記録' : 'GitHub'} align="start" />
        </SurfaceCard>

        {/* 手動の制作記録は API の取得状態にかかわらず表示する． */}
        {FEATURES.devLog && (
          <SurfaceCard variant="float">
            <ol className={devLogStyles.list} data-testid="dev-log">
              {devLog.map((entry) => (
                <li key={entry.id} className={devLogStyles.entry}>
                  <img
                    src={entry.imageSrc}
                    alt=""
                    width={ENTRY_ICON_SIZE}
                    height={ENTRY_ICON_SIZE}
                    loading="lazy"
                    decoding="async"
                    className={devLogStyles.entryIcon}
                  />
                  <time dateTime={entry.date}>{entry.date}</time>
                  <div>
                    <h3>{entry.title}</h3>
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

        <SurfaceCard variant="float" className={devLogStyles.activityHead}>
          {FEATURES.devLog && <h3>GitHub</h3>}
          {latest && (
            <p className={devLogStyles.latest}>
              最近更新されたリポジトリ
              <a href={latest.htmlUrl} target="_blank" rel="noopener noreferrer">{latest.name} ↗</a>
              <time dateTime={latest.updatedAt}>{new Date(latest.updatedAt).toLocaleDateString('ja-JP', { timeZone: 'Asia/Tokyo' })}</time>
            </p>
          )}
          <div className={devLogStyles.languageColumn}>
            <LanguageShares
              amounts={languageAmounts}
              basis={codeLanguages ? 'bytes' : 'repos'}
              asOf={codeLanguages ? languagesAt : undefined}
            />
            {/* 最新の値を取れなかったときだけ，いつのデータかを添える */}
            <div className={devLogStyles.noticeSlot} data-open={noticeVisible}>
              <div>
                {noticeStatus && (
                  <p className={devLogStyles.notice} role="status">
                    取得できなかった分は，{snapshotDate}に保存したデータです．
                  </p>
                )}
              </div>
            </div>
          </div>
        </SurfaceCard>

        {/* Contribution Graph（草） */}
        <div
          ref={contributionRef}
          className={devLogStyles.contributions}
          data-graph-visible={contributionVisible && !isLoading}
          data-loading={isLoading}
        >
          {(calendar || !fallbackFailed) && (
            <p className={`${devLogStyles.scrollHint} md:hidden`}>横にスクロールできます</p>
          )}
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
                <div ref={contributionTileRef} className={devLogStyles.graphTile}>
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
            className={`${devLogStyles.scrollChartWrap} overflow-x-auto`}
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
        </div>

        <SurfaceCard variant="float" className={devLogStyles.repositoryLink}>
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
        </SurfaceCard>
      </div>
    </section>
  );
}
