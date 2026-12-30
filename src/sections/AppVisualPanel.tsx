"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { ExplodedView, type ExplodedViewHandle } from '../components/animations/exploded/ExplodedView';
import { GitHubIcon } from '../components/icons/GitHubIcon';
import { FEATURES } from '../config/features';
import { siteConfig } from '../config/site';
import { buildRepositoryUrl, type SwiftApp } from '../data/apps';
import { staggerDelay } from '../lib/choreography';
import { getZoomTransform, type ZoomRect } from '../lib/zoomRegion';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion';
import { ArkServerScene } from './appScenes/ArkServerScene';
import { BusTimeScene } from './appScenes/BusTimeScene';
import { FomuraScene } from './appScenes/FomuraScene';
import { QuickMemoScene } from './appScenes/QuickMemoScene';
import { SubghostScene } from './appScenes/SubghostScene';
import { TeleDeckScene } from './appScenes/TeleDeckScene';
import { TsumugiScene } from './appScenes/TsumugiScene';
import { BusRecording } from './BusRecording';
import styles from './AppVisualPanel.module.css';

const MARKER_STEP_MS = 40;
const focusNumbers = ['①', '②', '③', '④'];
const SHOT_RADIUS = 20;
const FALLBACK_SHOT_SIZE = { width: 840, height: 1827 };
const emptyZoomRect: ZoomRect = { x: 0, y: 0, w: 0, h: 0 };

// モーダル内でのみ描画する公式アイコン（実画面がないアプリ用）
function AppGlyph({ app }: { app: SwiftApp }) {
  const Icon = app.icon;
  if (app.imageSrc) {
    return (
      <img
        src={app.imageSrc}
        alt={`${app.name}のアプリアイコン`}
        width={168}
        height={168}
        loading="lazy"
        decoding="async"
        className={styles.glyphImage}
      />
    );
  }
  return (
    <span className={`${styles.glyphFallback} bg-linear-to-br ${app.gradient}`}>
      <Icon aria-hidden="true" />
    </span>
  );
}

interface SceneParts {
  media: ReactNode;
  description: ReactNode;
  focusPanel: ReactNode;
  // 拡大か分解をしている間
  busy: boolean;
}

// 作品ごとの場面を選ぶ
function renderScene(app: SwiftApp, { media, description, focusPanel, busy }: SceneParts) {
  switch (app.scene) {
    case 'subghost':
      return <SubghostScene>{description}</SubghostScene>;
    case 'quickmemo':
      return <QuickMemoScene>{description}</QuickMemoScene>;
    case 'bustimeapp':
      return <BusTimeScene media={media}>{description}{focusPanel}</BusTimeScene>;
    case 'fomura':
      return <FomuraScene poster={app.screenshotSrc ?? ''} posterAlt={app.screenshotAlt ?? ''}>{description}</FomuraScene>;
    case 'arkserver':
      return <ArkServerScene>{description}</ArkServerScene>;
    case 'teledeck':
      return <TeleDeckScene>{description}</TeleDeckScene>;
    case 'tsumugi':
      return <TsumugiScene media={media} hideThreads={busy}>{description}{focusPanel}</TsumugiScene>;
    default:
      return <div className={styles.plain}>{media}{description}</div>;
  }
}

// ボタンを押したときに <dialog> の中でだけ開くビジュアル展示パネル
export default function AppVisualPanel({ app }: { app: SwiftApp }) {
  const zoomId = `apps-dialog-zoom-${app.name}`;
  const noteId = `${zoomId}-note`;
  const explodedId = `apps-dialog-exploded-${app.name}`;
  const mediaRef = useRef<HTMLDivElement>(null);
  const shotRef = useRef<HTMLImageElement>(null);
  const focusButtons = useRef<Record<string, HTMLButtonElement | null>>({});
  const explodedRef = useRef<ExplodedViewHandle>(null);
  const explodeButton = useRef<HTMLButtonElement>(null);
  const reduced = usePrefersReducedMotion();
  const [focusId, setFocusId] = useState<string | null>(null);
  const [instant, setInstant] = useState(true);
  const [exploded, setExploded] = useState(false);
  const [explodeKeyboard, setExplodeKeyboard] = useState(false);
  const [geometry, setGeometry] = useState({ image: emptyZoomRect, frame: emptyZoomRect });
  const area = app.focusAreas?.find(item => item.id === focusId);
  const zoom = getZoomTransform(geometry.image, geometry.frame, area?.region ?? null);
  const { width: imageWidth, height: imageHeight } = app.screenshotSize ?? FALLBACK_SHOT_SIZE;
  const explodedEnabled = FEATURES.explodedView && Boolean(app.focusAreas) && Boolean(app.screenshotSrc);
  const explodedFlat = reduced || explodeKeyboard;

  useEffect(() => {
    const media = mediaRef.current;
    const shot = shotRef.current;
    if (!app.focusAreas || !media || !shot) return;
    const measure = () => {
      const frame = { width: media.clientWidth, height: media.clientHeight };
      const image = { width: shot.offsetWidth, height: shot.offsetHeight };
      const next = {
        image: { x: (frame.width - image.width) / 2, y: (frame.height - image.height) / 2, w: image.width, h: image.height },
        frame: { x: 0, y: 0, w: frame.width, h: frame.height },
      };
      setGeometry(previous => (JSON.stringify(previous) === JSON.stringify(next) ? previous : next));
    };
    const resize = new ResizeObserver(measure);
    resize.observe(media);
    resize.observe(shot);
    return () => resize.disconnect();
  }, [app.focusAreas]);

  // 狭い画面では，ボタンを押したときに画面が上へ隠れていることがある．見える位置まで戻す
  const revealMedia = () => mediaRef.current?.scrollIntoView({ block: 'nearest', behavior: 'instant' });

  const selectFocus = (id: string | null, keyboard: boolean) => {
    if (id === null && focusId) focusButtons.current[focusId]?.focus({ preventScroll: true });
    if (exploded) setExploded(false);
    setInstant(keyboard || reduced);
    setFocusId(previous => (previous === id ? null : id));
    if (id) revealMedia();
  };

  const toggleExploded = (keyboard: boolean) => {
    if (exploded) {
      setExploded(false);
      return;
    }
    setInstant(keyboard || reduced);
    setFocusId(null);
    setExplodeKeyboard(keyboard);
    setExploded(true);
  };

  const shotFrame = app.screenshotSrc ? (
    <span className={styles.shotFrame}>
      <span className={styles.mediaEntrance}>
        <img
          ref={shotRef}
          src={app.screenshotSrc}
          alt={app.screenshotAlt ?? `${app.name}のアプリ画面`}
          width={imageWidth}
          height={imageHeight}
          loading="eager"
          decoding="async"
          className={styles.shot}
          data-scene-shot
        />
        {app.name === 'BusTimeApp' && (
          <BusRecording poster={app.screenshotSrc} suspended={Boolean(area) || exploded} />
        )}
      </span>
      {app.focusAreas?.map((item, position) => (
        <span
          key={item.id}
          className={styles.focusMarker}
          aria-hidden="true"
          style={
            {
              '--marker-delay': `${staggerDelay(position, { stepMs: MARKER_STEP_MS })}ms`,
              // 印の親は画像と同じ大きさなので，画像の左上からの位置だけを書く
              left: geometry.image.w * (item.markerPosition?.x ?? item.region.x),
              top: geometry.image.h * (item.markerPosition?.y ?? item.region.y),
            } as CSSProperties
          }
        >
          <span aria-hidden="true">{focusNumbers[position]}</span>
        </span>
      ))}
    </span>
  ) : null;

  // 実画面（見どころの拡大・分解・録画つき）．場面のない作品では，アイコンを出す
  const media = (
      <div
        ref={mediaRef}
        className={styles.media}
        data-zoomed={Boolean(area)}
        data-exploded={exploded}
        data-instant={instant || reduced}
      >
        {shotFrame ? (
          explodedEnabled && app.focusAreas ? (
            <ExplodedView
              ref={explodedRef}
              id={explodedId}
              exploded={exploded}
              flat={explodedFlat}
              image={geometry.image}
              frame={geometry.frame}
              areas={app.focusAreas}
              numbers={focusNumbers}
              shotRadius={SHOT_RADIUS}
            >
              {shotFrame}
            </ExplodedView>
          ) : (
            shotFrame
          )
        ) : (
          <div className={styles.iconShowcase}>
            <span className={styles.bigGlyph}>
              <AppGlyph app={app} />
            </span>
            <p className={styles.iconShowcaseNote}>
              {app.name} の公式アイコンです．詳しい画面や機能は紹介ページ・GitHub で公開しています．
            </p>
          </div>
        )}

        {explodedEnabled && (
          <button
            ref={explodeButton}
            type="button"
            className={`${styles.explodeToggle} press-effect`}
            aria-pressed={exploded}
            aria-controls={explodedId}
            aria-label={`${app.name}の画面を分解して見る`}
            onClick={event => toggleExploded(event.detail === 0)}
          >
            分解
          </button>
        )}

        {app.focusAreas && app.screenshotSrc && (
          <div
            id={zoomId}
            className={styles.zoomLayer}
            data-active={Boolean(area)}
            role="img"
            aria-label={`${app.name}：${area?.label ?? '画面全体'}`}
            aria-describedby={noteId}
            aria-hidden={!area}
          >
            <img
              src={app.screenshotSrc}
              alt=""
              width={imageWidth}
              height={imageHeight}
              loading="eager"
              decoding="async"
              className={styles.zoomImage}
              style={{
                left: geometry.image.x,
                top: geometry.image.y,
                width: geometry.image.w,
                height: geometry.image.h,
                transform: `translate(${zoom.translateX}px, ${zoom.translateY}px) scale(${zoom.scale})`,
              }}
            />
          </div>
        )}
      </div>

  );

  const description = <p className={styles.dialogDesc}>{app.description}</p>;

  const focusPanel = (
    <div className={styles.focusColumn}>
        {app.name === 'BusTimeApp' && (
          <p className={styles.recordingNote}>
            録画の日時・便は撮影時のものです．最後の画面を5秒間保って繰り返します．
          </p>
        )}

        {app.focusAreas && (
          <div className={styles.focusControls} data-testid={`app-focus-${app.name}`}>
            <p className={styles.focusLabel}>
              見どころ <span>UI の細部を拡大して見る</span>
            </p>
            <div className={styles.focusActions}>
              <div role="group" aria-label={`${app.name} の見どころ`}>
                {app.focusAreas.map((item, position) => (
                  <button
                    key={item.id}
                    ref={node => {
                      focusButtons.current[item.id] = node;
                    }}
                    type="button"
                    className="press-effect"
                    aria-pressed={focusId === item.id}
                    aria-controls={zoomId}
                    onClick={event => selectFocus(item.id, event.detail === 0)}
                  >
                    {focusNumbers[position]} {item.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className={`${styles.focusReset} press-effect`}
                data-active={Boolean(area)}
                aria-hidden={!area}
                tabIndex={area ? 0 : -1}
                aria-controls={zoomId}
                onClick={event => selectFocus(null, event.detail === 0)}
              >
                全体に戻る
              </button>
            </div>
            <p id={noteId} className={styles.focusNote} role="status">
              <span className="sr-only">{area?.note ?? '番号を選ぶと，画面の細部を拡大できます．'}</span>
              <span aria-hidden="true" data-active={!area}>
                番号を選ぶと，画面の細部を拡大できます．
              </span>
              {app.focusAreas.map(item => (
                <span key={item.id} aria-hidden="true" data-active={area?.id === item.id}>
                  {item.note}
                </span>
              ))}
            </p>
          </div>
        )}
    </div>
  );

  return (
    <div
      className={styles.dialogContent}
      data-app-track
      data-app-tile={app.name}
      data-open="true"
      onKeyDown={event => {
        if (event.key !== 'Escape') return;
        if (area) {
          event.preventDefault();
          event.stopPropagation();
          selectFocus(null, true);
        } else if (exploded) {
          event.preventDefault();
          event.stopPropagation();
          setExploded(false);
          explodeButton.current?.focus({ preventScroll: true });
        }
      }}
    >
      <div className={styles.scroll}>
        {renderScene(app, { media, description, focusPanel, busy: Boolean(area) || exploded })}
      </div>

      <div className={styles.dialogLinks}>
          {app.detailHref && (
            <Link href={app.detailHref} aria-label={`${app.name} の紹介ページを見る`} className={`${styles.pillPrimary} press-effect`}>
              <span>紹介ページを見る</span>
              <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          )}
          {app.repositories.map(repository => (
            <a
              key={repository.name}
              href={buildRepositoryUrl(siteConfig.githubUsername, repository.name)}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`${repository.name}${repository.role ? `（${repository.role}）` : ''}を新しいタブで開く`}
              className={`${styles.pillSecondary} press-effect`}
            >
              <GitHubIcon className={styles.linkIcon} />
              <span>{repository.name}</span>
              {repository.role && <span className={styles.linkRole}>（{repository.role}）</span>}
              <ArrowUpRight size={13} aria-hidden="true" />
            </a>
          ))}
      </div>
    </div>
  );
}
