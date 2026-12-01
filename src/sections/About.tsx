"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { ArrowDown } from 'lucide-react';
import { SectionHeading } from '../components/SectionHeading';
import { SurfaceCard } from '../components/SurfaceCard';
import { SWIFT_APPS } from '../data/apps';
import { GAME_WORKS, WEB_WORKS } from '../data/works';
import { useCanvasLoop, type CanvasFrame } from '../hooks/useCanvasLoop';
import {
  ABOUT_FIGURE_CENTER_Y,
  BRAIN_LIGHT_GROW,
  BRAIN_REGION_GROOVE,
  BRAIN_REGION_INNER,
  BRAIN_REGION_MEDIAL,
  BRAIN_REGION_STEM,
  BRAIN_SWATCHES,
  BRAIN_TETRA_SIZE,
  CAMERA_DISTANCE,
  CHAPTER_FIGURE_X,
  createBrainTraits,
  createBrainVisibility,
  createPointTraits,
  createRandom,
  FIGURE_VIEWS,
  getAnchoredAboutPhase,
  getAboutFigureHalf,
  getBrainBand,
  getBrainHighlight,
  getBrainHighlightSwatch,
  getBrainParticleScale,
  getBrainSwatch,
  getCameraParallax,
  getCrumbleCloudPoint,
  getCrumbleDelay,
  getCrumbleWeights,
  getDustParallax,
  getFigureCenterX,
  getPointMix,
  getReformDelay,
  getScrollReveal,
  isBrainParticleShown,
  PARTICLE_SHAPES,
  projectParticleShape,
  projectPoint,
  rotatePoint,
  SPHERE_RADIUS,
  type AboutFigure,
  type AboutFigureKind,
} from '../lib/aboutFigures';
import { getShowcaseScrollState } from '../lib/showcaseStory';
import { getWorldLook, withAlpha } from '../lib/world/palette';
import { pushPolyhedron, strokeSegments } from '../lib/world/tetraStroke';
import { createPlanetPoints, projectPlanetPoints, type ProjectedPlanetPoint } from '../lib/planetPoints';
import { getSharedPlanet, setAboutPlanetProvider } from '../lib/sharedPlanet';
import { subscribeToScroll } from '../lib/scrollObserver';
import { createBrainParticles } from '../lib/aboutBrain';
import styles from './About.module.css';

interface AboutChapter {
  kind: AboutFigureKind;
  label: string;
  title: string;
  description: string;
}

const ABOUT_CHAPTERS: AboutChapter[] = [
  {
    kind: 'learn', label: 'LEARNING', title: '情報系の学生',
    description: '大学で情報工学を学びながら，授業の枠を超えて日々新しい技術を吸収しています．',
  },
  {
    kind: 'apps', label: 'APP DEVELOPMENT', title: 'iOS / macOSアプリ開発',
    description: `2025年6月から Swift / SwiftUI での個人開発を本格化し，iPhone・Mac 向けに${SWIFT_APPS.length}本のプロダクトを制作．企画から設計・実装・公開まで一貫して1人で手がけ，すべてのソースコードを GitHub に公開しています．`,
  },
  {
    kind: 'hardware', label: 'HARDWARE', title: '組込み・電子工作',
    description: 'C / Arduino を使ったハードウェア寄りの開発も好きで，ソフトとハードの両面から物事を考えます．',
  },
  {
    kind: 'trust', label: 'WEB & GAMES', title: 'Web とゲーム',
    description: `アプリのほかに，集合場所を決める Web サービス${WEB_WORKS.length}本と，ブラウザで遊べるゲーム${GAME_WORKS.length}本もつくっています．`,
  },
];
// 固定表示の舞台の数（4 つの紹介を 1 か所にまとめたので，脳は 1 つの姿のまま）
const STAGE_COUNT = 1;

// 点描の惑星の絵の中で，球の半径が枠の一辺に占める割合（lib/planetPoints.ts の projectPlanetPoints と同じ値）
const PLANET_RADIUS_SHARE = 0.43;
// 惑星は 520px より小さく表示すると点を大きく描く（dotPlanetCanvas の dotBoost）．その基準の大きさと，最も大きく描く倍率
const PLANET_BOOST_BASE_SIZE = 520;
const PLANET_BOOST_MAX = 1.5;

// 固定表示にする条件：広い画面で，動きを減らさない設定のとき．それ以外は，4 枚を並べた普通の表示
const PIN_QUERY = '(min-width: 1000px) and (min-height: 760px) and (prefers-reduced-motion: no-preference)';

// ===== 図形の描き方 =====
// 図形は，小さな 3D ワイヤーフレーム粒子（各章とも正四面体）の集まりで「脳」を描く．
// 考え方は dala.craftedbygc.com の解析（線の粒の群れが形を変える）を参考にした．色・形・文言は自前のもの．
// カード（普通の表示）の図形：枠に対する半分の大きさと，静止カード用の粒子サイズ（px）の最小・幅
const STILL_FIGURE_HALF = 0.49;
const STILL_POLY_SIZE = 1.55;
// 普通の表示（カード）の小さな図形に使う脳の粒の数（固定表示の脳は粒が多いが，カードではこの数で足りる）
const STILL_POINT_BUDGET = 3200;
// 固定表示の脳の粒の数（参考サイトの画面の粒の間隔＝前後の長さの約 2% に合わせた数）
const BRAIN_POINT_COUNT = 16000;
const CHAPTER_ZOOM = [1, 1.08, 1.17, 1] as const;
// 固定表示の脳を，空き時間が来なくても作り始めるまでの上限（ミリ秒）
const BRAIN_BUILD_TIMEOUT_MS = 1500;
// 空間への広がりがこの割合より小さいあいだは，面の向きで決めた色で描く（それより散ったら散らばり用の色）
const SURFACE_COLOR_UNTIL = 0.5;

interface AboutBrainLook {
  ink: string;
  brainGold: string;
  brainCoral: string;
  brainBlue: string;
  accents: readonly string[];
  frontAlpha: number;
  backAlpha: number;
  looseAlpha: number;
  nearAlpha: number;
  dimAlpha: number;
  auraAlpha: number;
  bloomAlpha: number;
  bloomComposite: GlobalCompositeOperation;
  dustAlpha: number;
}

// ダークの濡れアスファルト水溜まりの上で映える，従来の鮮やかな発光ワイヤー配色
const DARK_LOOK: AboutBrainLook = {
  ink: '#f4f4ff',
  brainGold: '#ffca51',
  brainCoral: '#f68583',
  brainBlue: '#62c8f2',
  accents: getWorldLook('dark').accents,
  frontAlpha: 0.93,
  backAlpha: 0.12,
  looseAlpha: 0.78,
  nearAlpha: 0.62,
  dimAlpha: 0.29,
  auraAlpha: 0.045,
  bloomAlpha: 0.42,
  bloomComposite: 'lighter',
  dustAlpha: 0.26,
};

// ライトの白い濡れ舗装水溜まりの上でくっきり映える濃色ワイヤー配色（墨＋深い金・紫・ティール・藍）
const LIGHT_LOOK: AboutBrainLook = {
  ink: '#171719',
  brainGold: '#9e6200',
  brainCoral: '#b83c3c',
  brainBlue: '#1657b8',
  accents: getWorldLook('light').accents,
  frontAlpha: 0.90,
  backAlpha: 0.16,
  looseAlpha: 0.72,
  nearAlpha: 0.60,
  dimAlpha: 0.30,
  auraAlpha: 0.06,
  bloomAlpha: 0.22,
  bloomComposite: 'source-over',
  dustAlpha: 0.28,
};

// ダーク：従来の 8 色（白・金・紫・ティール・橙・マゼンタ・珊瑚・青）
const DARK_PALETTE = BRAIN_SWATCHES;
// ライト：白水面上で輪郭と立体感が鮮明に出る対応 8 色（墨・深い金・深い紫・深いティール・焦茶・深い紅紫・珊瑚茶・深い青）
const LIGHT_PALETTE: readonly string[] = [
  '#181a24',
  '#9e6200',
  '#5b2ec4',
  '#08765d',
  '#b04c18',
  '#8a2568',
  '#b83c3c',
  '#1657b8',
];
// 縁の光（にじみ）を描く，縮めた下書きの大きさ（描画面に対する割合）と，その線の太さ（px．縮める前の大きさ）．
// 縮めて描いてから引き伸ばすので，線がぼけて光のにじみになる（参考サイトの縁の光）
const BLOOM_SCALE = 0.25;
const BLOOM_LINE_WIDTH = 2.6;
// 粒子が回る速さ（ラジアン / ミリ秒）．点ごとの性質で 0.4〜1 倍
const TETRA_SPIN_SPEED = 0.0012;
// 粒子の基準姿勢からの揺れ幅（ラジアン）
const TETRA_WOBBLE = 0.16;
// 濃さと線の太さの段階：0 は手前の面と縁，1 は向こう側の面，2 は空間の中景，3 は脳幹や極遠景・極近景，4 は手前を通る大きな近景三角錐
const LEVEL_FRONT = 0;
const LEVEL_BACK = 1;
const LEVEL_LOOSE = 2;
const LEVEL_DIM = 3;
const LEVEL_NEAR = 4;
const LEVEL_WIDTHS = [0.5, 0.42, 1.1, 0.57, 1.8] as const;
const NEAR_CULL_Z = CAMERA_DISTANCE - 0.45;
const NEAR_GHOST_Z = CAMERA_DISTANCE - 0.72;
const MAX_TETRA_SIZE = 54;
// 3D 空間へ崩れ出たとみなす重みの下限
const LOOSE_FROM = 0.22;
// 止まっているときの，粒のわずかな漂い（図形の半分の大きさに対する割合）と速さ（ラジアン / ミリ秒）
const DRIFT_AMOUNT = 0.002;
const DRIFT_SPEED = 0.0011;
// 図形の板がゆっくり左右へ振れる角度（ラジアン）と速さ
const SWAY_ANGLE = 0.11;
const SWAY_SPEED = 0.00036;
// カーソルへの追従の速さ（1 ミリ秒あたりの寄り）と，カーソルが粒を押しのける半径・強さ（px）
const POINTER_FOLLOW = 0.0052;
const REPEL_RADIUS = 150;
const REPEL_PUSH = 10;
// カーソルの近くの粒を大きくする量と，白に変える近さ（0〜1）と，白に変える粒の割合（残りはもとの色のまま大きくなる）
const HOVER_GROW = 1.1;
const HOVER_COLOR_FROM = 0.2;
const HOVER_WHITE_SHARE = 0.6;
// 図形の後ろの淡い光（章の色）：半径（半分の大きさに対する割合）
const AURA_RADIUS = 1.7;
// 面の全体に漂う三角錐：数，近景太線レイヤーの閾値，大きさ（px）の最小・最大，流れる速さ
const DUST_COUNT = 44;
const DUST_NEAR_DEPTH = 0.68;
const DUST_SIZE_MIN = 3;
const DUST_SIZE_MAX = 30;
const DUST_SPEED = 0.000012;
const DUST_SEED = 91;
// 粒が現れる元の，惑星の点の数（点描の惑星 DotPlanet と同じ並びを作る）
const PLANET_POINT_COUNT = 1800;
// 惑星の絵が薄れ切る，現れ具合（0〜1）．ここまでに粒が惑星の点と入れ替わる
const PLANET_FADE_UNTIL = 0.45;
// 現れ具合がこの値より小さい粒は，惑星の点と同じ丸い点として描く（その先は海を越えて立体へ集まる）
const DOT_UNTIL = 0.08;
const FULL_TURN = Math.PI * 2;

// 見出しの下の一文．句ごとに分けて，読点で自然に折り返す
const ABOUT_STATEMENT: string[][] = [
  ['情報系の学生として，'],
  ['ソフトウェアから'],
  ['ハードウェアまで', '幅広い開発に', '取り組んでいます．'],
];

function AboutStatement() {
  return <>
    {ABOUT_STATEMENT.map((chunks, segment) => chunks.map((text, index) => <span key={`${segment}-${index}`} className={styles.chunk}>{text}</span>))}
  </>;
}

const chapterStyle = (accent: string) => ({ '--about-accent': accent }) as CSSProperties;


// 普通の表示（カード）に置く，動かない脳の図形（立体と同じ三角錐・配色・色の決め方で描く）
function StillFigure({ figure, kind, isDark }: { figure: AboutFigure; kind: AboutFigureKind; isDark: boolean }) {
  const brainTraits = useMemo(() => createBrainTraits(figure.points.length / 3), [figure]);
  const visibility = useMemo(() => createBrainVisibility(figure), [figure]);
  const draw = useCallback((context: CanvasRenderingContext2D, frame: CanvasFrame) => {
    const activeLook = isDark ? DARK_LOOK : LIGHT_LOOK;
    const activePalette = isDark ? DARK_PALETTE : LIGHT_PALETTE;
    const half = Math.min(frame.width, frame.height) * STILL_FIGURE_HALF;
    const fronts: number[][] = activePalette.map(() => []);
    const dims: number[][] = activePalette.map(() => []);
    const view = FIGURE_VIEWS[kind];
    const occluded = visibility(view.x, view.y);
    const shape = PARTICLE_SHAPES.tetra;
    const corners: number[] = [];
    const count = figure.points.length / 3;
    for (let index = 0; index < count; index += 1) {
      if (occluded[index]) continue;
      const base = index * 3;
      const normal = rotatePoint(figure.normals[base], figure.normals[base + 1], figure.normals[base + 2], view.x, view.y);
      const region = figure.regions?.[index];
      const band = getBrainBand(normal.z, brainTraits.jitters[index], region === BRAIN_REGION_GROOVE);
      if (!isBrainParticleShown(band, brainTraits.keeps[index], region === BRAIN_REGION_INNER)) continue;
      const light = region === BRAIN_REGION_STEM ? 0 : getBrainHighlight(normal.x, normal.y, normal.z);
      const lit = light > brainTraits.keeps[index];
      const point = projectPoint(figure.points[base], figure.points[base + 1], figure.points[base + 2], view.x, view.y);
      const size = STILL_POLY_SIZE * getBrainParticleScale(brainTraits.sizes[index], band) * (1 + BRAIN_LIGHT_GROW * light) * point.scale;
      projectParticleShape(shape.kind, brainTraits.spins[index], brainTraits.pitches[index], corners);
      const target = region === BRAIN_REGION_STEM || region === BRAIN_REGION_MEDIAL ? dims : fronts;
      const swatch = lit ? getBrainHighlightSwatch(brainTraits.picks[index]) : getBrainSwatch(band, brainTraits.picks[index]);
      pushPolyhedron(target[swatch], corners, shape.edges, frame.width / 2 + point.x * half, frame.height / 2 + point.y * half, -size);
    }
    dims.forEach((segments, slot) => strokeSegments(context, segments, activePalette[slot], activeLook.dimAlpha, 0.57));
    fronts.forEach((segments, slot) => strokeSegments(context, segments, activePalette[slot], activeLook.frontAlpha, 0.71));
    context.globalAlpha = 1;
  }, [figure, kind, isDark, brainTraits, visibility]);
  // 時間で動かさない（テーマが変わったときも即座に描き直す）
  const { canvasRef, redraw } = useCanvasLoop({ draw, paused: true });
  useEffect(() => { redraw(); }, [draw, redraw]);
  return <canvas ref={canvasRef} className={styles.stillFigure} aria-hidden="true" />;
}

export function About() {
  const [active, setActive] = useState(0);
  const [pinned, setPinned] = useState(false);
  const [isDark, setIsDark] = useState(true);  // 既定はダーク（SSR の初期描画をダークにそろえる．描画後に html.dark で確定）
  const isDarkRef = useRef(true);
  const track = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const copies = useRef<(HTMLElement | null)[]>([]);
  const anchorsRef = useRef<number[]>([]);
  const pinnedRef = useRef(false);
  // 惑星の濃さを，いま自己紹介が決めているか
  const owningPlanet = useRef(false);
  const progressRef = useRef(0);
  // カーソルの位置（舞台の座標 px と画面中央基準の正規化座標 -1〜+1）．target は実際の位置，current はなめらかに追う位置
  const pointer = useRef({
    targetX: 0, targetY: 0, currentX: 0, currentY: 0,
    targetNx: 0, targetNy: 0, currentNx: 0, currentNy: 0,
    active: false, strength: 0,
  });

  const stillFigure = useMemo(() => createBrainParticles(STILL_POINT_BUDGET), []);
  const [brainFigure, setBrainFigure] = useState<AboutFigure | null>(null);
  const traits = useMemo(() => createPointTraits(BRAIN_POINT_COUNT), []);
  // 脳の粒ごとの色・大きさ・向きの値（色は，毎回いまの視線に対する面の向きから決める．どの角度から見ても同じ決まり）
  const brainTraits = useMemo(() => createBrainTraits(BRAIN_POINT_COUNT), []);
  const visibility = useMemo(() => brainFigure && {
    from: createBrainVisibility(brainFigure),
    to: createBrainVisibility(brainFigure),
  }, [brainFigure]);

  // 惑星の位置．惑星は PlanetCarrier の点描の惑星と同じ 1 つの要素で，ヒーローから飛んできて，ここで引き継がれる．
  // 着地点は，指定された水平中心位置にある立体（球）とちょうど重なる場所と大きさ（入口は右，出口は左）
  // （それまでは PlanetCarrier，終わったあとは PlanetTail が動かす）
  const getPlanetSpotForX = useCallback((centerRatioX: number) => {
    const width = document.documentElement.clientWidth;
    const height = stage.current?.offsetHeight || window.innerHeight;
    const half = getAboutFigureHalf(width, height, centerRatioX);
    const size = half * SPHERE_RADIUS / PLANET_RADIUS_SHARE;
    return { left: width * centerRatioX - size / 2, top: height * ABOUT_FIGURE_CENTER_Y - size / 2, size };
  }, []);
  const measureAnchors = useCallback(() => {
    const runway = track.current, viewport = stage.current;
    if (!pinnedRef.current || !runway || !viewport) { anchorsRef.current = []; return; }
    const trackRect = runway.getBoundingClientRect();
    const viewportHeight = viewport.offsetHeight || window.innerHeight;
    const travel = Math.max(1, runway.offsetHeight - viewportHeight);
    const anchors = copies.current
      .map((copy) => {
        if (!copy) return Number.NaN;
        const box = copy.getBoundingClientRect();
        const centerInTrack = (box.top - trackRect.top) + box.height / 2;
        return Math.min(0.95, Math.max(0.05, (centerInTrack - viewportHeight / 2) / travel));
      })
      .filter((value) => Number.isFinite(value));
    anchorsRef.current = anchors.length === STAGE_COUNT ? anchors : [];
  }, []);
  const placePlanet = useCallback(() => {
    const planet = getSharedPlanet();
    const runway = track.current, viewport = stage.current;
    if (!planet || !runway || !viewport) return;
    const bounds = runway.getBoundingClientRect();
    const pastEnd = bounds.top + (bounds.height - viewport.offsetHeight) < -0.5;
    if (bounds.top > 0.5 || pastEnd) {
      // 固定表示の外へ出たら，惑星の絵を元の濃さへ戻す（1 度だけ．そのあとは PlanetCarrier・PlanetTail が決める）
      if (owningPlanet.current) { planet.setOpacity(1); owningPlanet.current = false; }
      return;
    }
    owningPlanet.current = true;
    // 粒が惑星の点から現れるにつれて，惑星の絵は薄れる．黒い舞台に合わせた色で PlanetTail へ継ぐ
    const { emerge } = getAnchoredAboutPhase(progressRef.current, anchorsRef.current);
    const fadeShare = emerge / PLANET_FADE_UNTIL;
    const spot = getPlanetSpotForX(progressRef.current > 0.5 ? CHAPTER_FIGURE_X[STAGE_COUNT - 1] : CHAPTER_FIGURE_X[0]);
    planet.setOpacity(1 - Math.min(1, fadeShare));
    planet.setDetail(0);
    // ライト時は白い水溜まりの上で黒い点の惑星（tone=1）を保ち，ダーク時だけ暗い球（tone=0）にする
    planet.setTone(isDarkRef.current ? 0 : 1);
    planet.setHeroVisibility(0);
    planet.setAutoRotate(true);
    planet.setFrame(spot);
  }, [getPlanetSpotForX]);

  // スクロールの進み（0〜1）を，各章の出現位置 CSS 変数へ直接書く（再描画は，主役の章が変わるときだけ）．図形は canvas の描画が同じ進みを読む
  const copyRevealCache = useRef<string[]>([]);
  const copySideSet = useRef<boolean[]>([]);
  const edgeAppliedRef = useRef<0 | 1 | null>(null);

  const apply = useCallback((progress: number) => {
    if (anchorsRef.current.length !== STAGE_COUNT) measureAnchors();
    const { state } = getAnchoredAboutPhase(progress, anchorsRef.current);
    const viewportHeight = stage.current?.offsetHeight || window.innerHeight;
    // 全コピー要素の位置を先にまとめて読み出し，書き換えとの交互発生による再レイアウトを防ぐ
    const nextReveals = copies.current.map((copy) =>
      copy ? getScrollReveal(copy.getBoundingClientRect().top, viewportHeight).toFixed(3) : '',
    );
    copies.current.forEach((copy, index) => {
      if (!copy) return;
      const next = nextReveals[index];
      if (copyRevealCache.current[index] !== next) {
        copyRevealCache.current[index] = next;
        copy.style.setProperty('--r', next);
      }
      if (!copySideSet.current[index]) {
        copySideSet.current[index] = true;
        copy.style.setProperty('--side', '1');
      }
    });
    setActive(previous => (previous === state.active ? previous : state.active));
    placePlanet();
  }, [measureAnchors, placePlanet]);

  // 固定表示をやめたとき，直接書いた値を消す（普通の表示は CSS だけで決まる）
  const clearInline = useCallback(() => {
    copyRevealCache.current = [];
    copySideSet.current = [];
    edgeAppliedRef.current = null;
    copies.current.forEach(copy => {
      copy?.style.removeProperty('--r');
      copy?.style.removeProperty('--side');
    });
  }, []);

  useEffect(() => {
    const runway = track.current, viewport = stage.current;
    if (!runway || !viewport) return;
    const media = matchMedia(PIN_QUERY);
    let unsubscribe = () => {};
    const scrollMeasure = () => {
      if (!pinnedRef.current) return;
      const bounds = runway.getBoundingClientRect();
      const viewportHeight = window.innerHeight;
      const offscreenBefore = bounds.top > viewportHeight * 1.25;
      const offscreenAfter = bounds.bottom < -viewportHeight * 0.25;
      if ((offscreenBefore || offscreenAfter) && !owningPlanet.current) {
        const targetEdge: 0 | 1 = offscreenAfter ? 1 : 0;
        if (edgeAppliedRef.current === targetEdge) return;
        edgeAppliedRef.current = targetEdge;
        progressRef.current = targetEdge;
        apply(targetEdge);
        return;
      }
      edgeAppliedRef.current = null;
      const state = getShowcaseScrollState(bounds.top, bounds.height, viewport.offsetHeight, 0, STAGE_COUNT);
      progressRef.current = state.progress;
      apply(state.progress);
    };
    const handleResize = () => {
      measureAnchors();
      scrollMeasure();
    };
    const configure = () => {
      unsubscribe();
      pinnedRef.current = media.matches;
      setPinned(media.matches);
      runway.toggleAttribute('data-pin', media.matches);
      if (media.matches) {
        measureAnchors();
        unsubscribe = subscribeToScroll(scrollMeasure);
      } else {
        anchorsRef.current = [];
        unsubscribe = () => {};
        clearInline();
      }
    };
    configure();
    const resize = new ResizeObserver(handleResize);
    resize.observe(runway); resize.observe(viewport);
    media.addEventListener('change', configure);
    window.addEventListener('pageshow', handleResize);
    return () => {
      unsubscribe(); resize.disconnect();
      media.removeEventListener('change', configure); window.removeEventListener('pageshow', handleResize);
    };
  }, [apply, clearInline, measureAnchors]);

  // 固定表示に切り替わった直後は，固定表示用の要素がまだ無いので，作られたあとにもう一度計測して反映する
  useEffect(() => { if (pinned) { measureAnchors(); apply(progressRef.current); } }, [pinned, measureAnchors, apply]);
  useEffect(() => {
    if (!pinned || brainFigure) return;
    const build = () => setBrainFigure(createBrainParticles(BRAIN_POINT_COUNT));
    if (typeof window.requestIdleCallback === 'function') {
      const handle = window.requestIdleCallback(build, { timeout: BRAIN_BUILD_TIMEOUT_MS });
      return () => window.cancelIdleCallback(handle);
    }
    const timer = window.setTimeout(build, 0);
    return () => window.clearTimeout(timer);
  }, [pinned, brainFigure]);
  // テーマ切替（html.dark）へ即座に追従し，脳の配色と惑星トーンを更新する
  useEffect(() => {
    const syncTheme = () => {
      const nextDark = document.documentElement.classList.contains('dark');
      isDarkRef.current = nextDark;
      setIsDark(nextDark);
      placePlanet();
    };
    syncTheme();
    const observer = new MutationObserver(syncTheme);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, [placePlanet]);

  // PlanetCarrier へ，惑星の着地点（右半分の脳の位置）と，自己紹介の固定表示が始まる・終わるスクロール位置・出口枠（最終章の左位置）を伝える．
  // 小画面・動きを減らす設定（固定表示でないとき）は伝えない．その場合，惑星はアプリ紹介と一緒に画面から出ていく
  useEffect(() => {
    setAboutPlanetProvider(() => {
      const runway = track.current, viewport = stage.current;
      if (!pinnedRef.current || !runway || !viewport) return null;
      const bounds = runway.getBoundingClientRect();
      const startSpot = getPlanetSpotForX(CHAPTER_FIGURE_X[0]);
      const endSpot = getPlanetSpotForX(CHAPTER_FIGURE_X[STAGE_COUNT - 1]);
      const startScroll = window.scrollY + bounds.top;
      const endScroll = startScroll + (bounds.height - viewport.offsetHeight);
      return { ...startSpot, startScroll, owns: bounds.top <= 0.5, endScroll, finalLeft: endSpot.left, finalTop: endSpot.top };
    });
    return () => setAboutPlanetProvider(null);
  }, [getPlanetSpotForX]);

  // 面の全体に漂う三角錐（位置 0〜1・奥行き 0〜1・大きさ 0〜1・色の番号・回り始めの角度）．奥行きに応じて大きさと視差を決める
  const dust = useMemo(() => {
    const random = createRandom(DUST_SEED);
    return Array.from({ length: DUST_COUNT }, () => {
      const depth = random();
      const size = Math.min(1, Math.max(0, (depth ** 2.2) * 0.84 + random() * 0.16));
      return {
        x: random(),
        y: random(),
        depth,
        size,
        color: Math.floor(random() * ABOUT_CHAPTERS.length),
        spin: random() * FULL_TURN,
      };
    });
  }, []);
  // 描くたびに使い回す入れ物（色 × 濃さの段階ごとの線分，輪郭のにじみ用線分，遠景・近景の浮遊三角，点の座標，三角錐の頂点）
  const scratch = useRef({
    segments: Array.from({ length: DARK_PALETTE.length * LEVEL_WIDTHS.length }, () => [] as number[]),
    glowSegments: Array.from({ length: DARK_PALETTE.length }, () => [] as number[]),
    dust: Array.from({ length: DARK_PALETTE.length }, () => [] as number[]),
    dustNear: Array.from({ length: DARK_PALETTE.length }, () => [] as number[]),
    // 縁の光を描く，縮めた下書きの canvas（はじめて描くときに作る）
    bloom: null as HTMLCanvasElement | null,
    corners: [] as number[],
    // 惑星の点のままの粒（x, y, 半径, 濃さ）
    dots: [] as number[],
  });
  // 惑星の点（DotPlanet と同じ並び）と，粒が出てくる点の番号（陸の点を先に使う．陸は明るく，惑星の形が読める）
  const planetSource = useMemo(() => {
    const points = createPlanetPoints(PLANET_POINT_COUNT, 0);
    const land = points.map((point, index) => (point.land ? index : -1)).filter(index => index >= 0);
    return { points, order: land.length > 0 ? land : points.map((_, index) => index) };
  }, []);
  const planetProjected = useRef<ProjectedPlanetPoint[]>([]);

  // 縁の光（参考サイトの縁のにじみ）：縮めた下書きの canvas に光る粒の線を引き，引き伸ばして重ねる
  const drawBloom = useCallback((
    context: CanvasRenderingContext2D,
    frame: CanvasFrame,
    glowSegments: number[][],
    activeLook: AboutBrainLook,
    activePalette: readonly string[],
  ) => {
    if (glowSegments.every((list) => list.length === 0)) return;
    const store = scratch.current;
    if (!store.bloom) store.bloom = document.createElement('canvas');
    const layer = store.bloom;
    const width = Math.max(1, Math.round(frame.width * BLOOM_SCALE)), height = Math.max(1, Math.round(frame.height * BLOOM_SCALE));
    if (layer.width !== width || layer.height !== height) { layer.width = width; layer.height = height; }
    const bloomContext = layer.getContext('2d');
    if (!bloomContext) return;
    bloomContext.setTransform(1, 0, 0, 1, 0, 0);
    bloomContext.clearRect(0, 0, width, height);
    bloomContext.setTransform(BLOOM_SCALE, 0, 0, BLOOM_SCALE, 0, 0);
    bloomContext.lineJoin = 'round';
    glowSegments.forEach((list, color) => strokeSegments(bloomContext, list, activePalette[color], 1, BLOOM_LINE_WIDTH));
    context.save();
    context.globalCompositeOperation = activeLook.bloomComposite;
    context.globalAlpha = activeLook.bloomAlpha;
    context.imageSmoothingEnabled = true;
    context.drawImage(layer, 0, 0, frame.width, frame.height);
    context.restore();
  }, []);

  // 図形を描く：いまの進みから「元の図形 → 広大な 3D 拡散空間 → 星雲状に先の図形」の途中の位置を単一カメラ空間で求め，遠近投影して置く．
  // 粒は回り続ける線の三角錐で，章の切り替え時は上半分を残したまま下側から山なりに崩れ広がり，次の立体へ星雲のように集まる
  const draw = useCallback((context: CanvasRenderingContext2D, frame: CanvasFrame) => {
    const activeLook = isDarkRef.current ? DARK_LOOK : LIGHT_LOOK;
    const activePalette = isDarkRef.current ? DARK_PALETTE : LIGHT_PALETTE;
    const { emerge, state } = getAnchoredAboutPhase(progressRef.current, anchorsRef.current);
    const figureX = getFigureCenterX(state);
    const useTo = state.mix >= 0.5;
    const activeChapter = useTo ? state.to : state.from;
    const levelAlphas = [activeLook.frontAlpha, activeLook.backAlpha, activeLook.looseAlpha, activeLook.dimAlpha, activeLook.nearAlpha];
    const { segments, glowSegments, dust: dustSegments, dustNear, corners, dots } = scratch.current;
    dots.length = 0;
    // 粒が現れる元：いまの惑星の点の位置（惑星の絵と同じ向きで作り，入口・出口の立体側の座標へ置く）
    const emerging = emerge < 1;
    const planet = emerging ? getSharedPlanet() : null;
    let planetLeft = 0, planetTop = 0, planetBoost = 1;
    if (planet) {
      const view = planet.getView();
      const spot = getPlanetSpotForX(progressRef.current > 0.5 ? CHAPTER_FIGURE_X[STAGE_COUNT - 1] : CHAPTER_FIGURE_X[0]);
      const surface = context.canvas.getBoundingClientRect();
      projectPlanetPoints(planetSource.points, view.progress, spot.size, spot.size, planetProjected.current, view.rotation, 0);
      planetLeft = spot.left - surface.left; planetTop = spot.top - surface.top;
      // 惑星の絵と同じ大きさの点にする（小さく表示するときほど，点を大きく描いている）
      planetBoost = Math.min(PLANET_BOOST_MAX, Math.max(1, 1 + (PLANET_BOOST_BASE_SIZE - spot.size) / PLANET_BOOST_BASE_SIZE));
    }
    for (const list of segments) list.length = 0;
    for (const list of glowSegments) list.length = 0;
    for (const list of dustSegments) list.length = 0;
    for (const list of dustNear) list.length = 0;

    const cursor = pointer.current;
    const follow = Math.min(1, frame.deltaMs * POINTER_FOLLOW);
    cursor.currentX += (cursor.targetX - cursor.currentX) * follow;
    cursor.currentY += (cursor.targetY - cursor.currentY) * follow;
    const goalNx = cursor.active ? cursor.targetNx : 0;
    const goalNy = cursor.active ? cursor.targetNy : 0;
    cursor.currentNx += (goalNx - cursor.currentNx) * follow;
    cursor.currentNy += (goalNy - cursor.currentNy) * follow;
    cursor.strength += ((cursor.active ? 1 : 0) - cursor.strength) * follow;
    const camera = getCameraParallax(cursor.currentNx, cursor.currentNy);

    const panX = camera.panX * frame.width * emerge;
    const panY = camera.panY * frame.height * emerge;
    const centerX = frame.width * figureX + panX, centerY = frame.height * ABOUT_FIGURE_CENTER_Y + panY;
    const zoom = CHAPTER_ZOOM[state.from] + (CHAPTER_ZOOM[state.to] - CHAPTER_ZOOM[state.from]) * state.mix;
    const half = getAboutFigureHalf(frame.width, frame.height, CHAPTER_FIGURE_X[activeChapter], zoom);
    const fromCenterX = frame.width * CHAPTER_FIGURE_X[state.from] + panX;
    const toCenterX = frame.width * CHAPTER_FIGURE_X[state.to] + panX;
    const seaCenterX = frame.width * 0.5 + panX;
    const fromOffsetX = (fromCenterX - seaCenterX) / Math.max(1, half);
    const toOffsetX = (toCenterX - seaCenterX) / Math.max(1, half);
    const aspectSpan = frame.width / Math.max(1, 2 * half);
    const timeSec = frame.timeMs * 0.001;
    const sway = Math.sin(frame.timeMs * SWAY_SPEED) * SWAY_ANGLE;
    const fromView = FIGURE_VIEWS[ABOUT_CHAPTERS[state.from].kind];
    const toView = FIGURE_VIEWS[ABOUT_CHAPTERS[state.to].kind];
    // マウスによる 3D カメラのわずかなオービットを立体・拡散空間・背景三角で共有する
    const fromTiltX = fromView.x + camera.pitch;
    const toTiltX = toView.x + camera.pitch;
    const fromTiltY = fromView.y + sway + camera.yaw;
    const toTiltY = toView.y + sway + camera.yaw;
    const seaTiltX = camera.pitch * 0.85;
    const seaTiltY = camera.yaw * 0.85;

    // 図形の後ろの淡い光（脳は下側の琥珀色と前頭側のコーラルをうっすら重ね，他章も主色＋副色金の 2 層オーラを敷く）
    if (activeChapter === 0) {
      const goldAura = context.createRadialGradient(centerX + half * 0.04, centerY + half * 0.14, 0, centerX + half * 0.04, centerY + half * 0.14, half * AURA_RADIUS);
      goldAura.addColorStop(0, withAlpha(activeLook.brainGold, activeLook.auraAlpha));
      goldAura.addColorStop(1, withAlpha(activeLook.brainGold, 0));
      context.fillStyle = goldAura;
      context.fillRect(0, 0, frame.width, frame.height);
      const coralAura = context.createRadialGradient(centerX - half * 0.25, centerY - half * 0.08, 0, centerX - half * 0.25, centerY - half * 0.08, half * AURA_RADIUS * 0.85);
      coralAura.addColorStop(0, withAlpha(activeLook.brainCoral, activeLook.auraAlpha * 0.65));
      coralAura.addColorStop(1, withAlpha(activeLook.brainCoral, 0));
      context.fillStyle = coralAura;
      context.fillRect(0, 0, frame.width, frame.height);
    } else {
      const primaryColor = activeLook.brainGold;
      const aura = context.createRadialGradient(centerX, centerY, 0, centerX, centerY, half * AURA_RADIUS);
      aura.addColorStop(0, withAlpha(primaryColor, activeLook.auraAlpha));
      aura.addColorStop(1, withAlpha(primaryColor, 0));
      context.fillStyle = aura;
      context.fillRect(0, 0, frame.width, frame.height);
      const warmAura = context.createRadialGradient(centerX - half * 0.22, centerY - half * 0.14, 0, centerX - half * 0.22, centerY - half * 0.14, half * AURA_RADIUS * 0.82);
      warmAura.addColorStop(0, withAlpha(activeLook.brainGold, activeLook.auraAlpha * 0.58));
      warmAura.addColorStop(1, withAlpha(activeLook.brainGold, 0));
      context.fillStyle = warmAura;
      context.fillRect(0, 0, frame.width, frame.height);
    }

    context.lineJoin = 'round';
    // 面の全体に漂う 3D 粒子：マウスの向きと奥行きに応じた視差で動き，章の切り替わりに合わせて粒の形状も移り変わる
    const dustVisibility = progressRef.current < 0.5 ? 0.35 + 0.65 * emerge : emerge;
    if (dustVisibility > 0.001) {
      const wrapDust = (value: number) => (((value + 0.12) % 1.24) + 1.24) % 1.24 - 0.12;
      for (let moteIndex = 0; moteIndex < dust.length; moteIndex += 1) {
        const mote = dust[moteIndex];
        const dustShape = PARTICLE_SHAPES.tetra;
        const offset = getDustParallax(cursor.currentNx, cursor.currentNy, mote.depth);
        const flow = mote.y - frame.timeMs * DUST_SPEED * (0.4 + mote.depth) - progressRef.current * 0.35 * mote.depth;
        const mx = wrapDust(mote.x + offset.x) * frame.width;
        const my = wrapDust(flow + offset.y) * frame.height;
        const size = (DUST_SIZE_MIN + (DUST_SIZE_MAX - DUST_SIZE_MIN) * mote.size) * dustShape.sizeScale;
        const angleFactor = 1.1 + mote.depth * 1.4;
        projectParticleShape(
          dustShape.kind,
          dustShape.baseSpin + mote.spin + frame.timeMs * TETRA_SPIN_SPEED * 0.4 + camera.yaw * angleFactor,
          dustShape.basePitch + mote.spin * 0.7 + frame.timeMs * TETRA_SPIN_SPEED * 0.25 + camera.pitch * angleFactor,
          corners,
        );
        const target = mote.depth > DUST_NEAR_DEPTH ? dustNear[mote.color] : dustSegments[mote.color];
        pushPolyhedron(target, corners, dustShape.edges, mx, my, size);
      }
      dustSegments.forEach((list, color) => strokeSegments(context, list, activePalette[color], activeLook.dustAlpha * 0.9 * dustVisibility, 1.1));
      dustNear.forEach((list, color) => strokeSegments(context, list, activePalette[color], activeLook.dustAlpha * 1.15 * dustVisibility, 2.0));
    }
    // 入口・出口の境界外（emerge = 0）では DotPlanet 本体が不透明度 1 で単独表示されるため，二重描画しない
    // 脳がまだ作られていないあいだも，粒は描かない
    if (emerge <= 0.001 || !brainFigure || !visibility) return;

    const fromOccluded = state.mix < 0.6 ? visibility.from(fromTiltX, fromTiltY) : null;
    const toOccluded = state.mix > 0.4 ? visibility.to(toTiltX, toTiltY) : null;

    const from = brainFigure, to = brainFigure;
    const emergeTargetFigure = brainFigure;
    const total = brainFigure.points.length / 3;
    for (let index = 0; index < total; index += 1) {
      const trait = traits.sizes[index];
      const base = index * 3;
      const phase = traits.phases[index] + frame.timeMs * DRIFT_SPEED;
      const driftX = Math.cos(phase) * DRIFT_AMOUNT;
      const driftY = Math.sin(phase * 1.3) * DRIFT_AMOUNT;

      let wFrom = 1, wSea = 0, wTo = 0;
      let camX = 0, camY = 0, camZ = 0, scale = 1, facing = 0;
      // いまの視線での面の向きの横・縦の成分（下から当たる光に使う）
      let normalX = 0, normalY = 0;
      let x = 0, y = 0;

      if (state.mix <= 0) {
        const rot = rotatePoint(from.points[base] + driftX, from.points[base + 1] + driftY, from.points[base + 2], fromTiltX, fromTiltY);
        const turned = rotatePoint(from.normals[base], from.normals[base + 1], from.normals[base + 2], fromTiltX, fromTiltY);
        facing = turned.z; normalX = turned.x; normalY = turned.y;
        const baseScale = CAMERA_DISTANCE / Math.max(CAMERA_DISTANCE * 0.25, CAMERA_DISTANCE - rot.z);
        camX = rot.x + fromOffsetX / baseScale;
        camY = rot.y;
        camZ = rot.z;
        scale = baseScale;
        x = seaCenterX + camX * scale * half;
        y = centerY + camY * scale * half;
      } else {
        const fromDelay = getCrumbleDelay(from.points[base + 1], traits.delays[index], from.points[base]);
        const toDelay = getReformDelay(to.points[base + 1], traits.delays[index], to.points[base]);
        ({ from: wFrom, sea: wSea, to: wTo } = getCrumbleWeights(state.mix, fromDelay, toDelay));

        let fromCamX = 0, fromCamY = 0, fromCamZ = 0, fromFacing = 0, fromNormalX = 0, fromNormalY = 0;
        if (wFrom > 0) {
          const rotFrom = rotatePoint(from.points[base] + driftX, from.points[base + 1] + driftY, from.points[base + 2], fromTiltX, fromTiltY);
          const turnedFrom = rotatePoint(from.normals[base], from.normals[base + 1], from.normals[base + 2], fromTiltX, fromTiltY);
          fromFacing = turnedFrom.z; fromNormalX = turnedFrom.x; fromNormalY = turnedFrom.y;
          const fromScale = CAMERA_DISTANCE / Math.max(CAMERA_DISTANCE * 0.25, CAMERA_DISTANCE - rotFrom.z);
          fromCamX = rotFrom.x + fromOffsetX / fromScale;
          fromCamY = rotFrom.y;
          fromCamZ = rotFrom.z;
        }

        let toCamX = 0, toCamY = 0, toCamZ = 0, toFacing = 0, toNormalX = 0, toNormalY = 0;
        if (wTo > 0) {
          const rotTo = rotatePoint(to.points[base] + driftX, to.points[base + 1] + driftY, to.points[base + 2], toTiltX, toTiltY);
          const turnedTo = rotatePoint(to.normals[base], to.normals[base + 1], to.normals[base + 2], toTiltX, toTiltY);
          toFacing = turnedTo.z; toNormalX = turnedTo.x; toNormalY = turnedTo.y;
          const toScale = CAMERA_DISTANCE / Math.max(CAMERA_DISTANCE * 0.25, CAMERA_DISTANCE - rotTo.z);
          toCamX = rotTo.x + toOffsetX / toScale;
          toCamY = rotTo.y;
          toCamZ = rotTo.z;
        }

        let cloudX = 0, cloudY = 0, cloudZ = 0;
        if (wSea > 0) {
          const cloud = getCrumbleCloudPoint(from.points[base], from.points[base + 1], traits.phases[index], trait, traits.depths[index], timeSec, aspectSpan);
          const cloudRot = rotatePoint(cloud.x, cloud.y, cloud.z, seaTiltX, seaTiltY);
          cloudX = cloudRot.x;
          cloudY = cloudRot.y;
          cloudZ = cloudRot.z;
        }

        const dissolved = 1 - wFrom;
        const peeling = wFrom > 0 && wSea > 0;
        const peelBell = peeling ? Math.sin(Math.PI * dissolved) : 0;
        const skyLiftRaw = wFrom > 0 ? Math.min(1, Math.max(0, (dissolved - 0.42) / 0.53)) : 1;
        const skyLift = skyLiftRaw * skyLiftRaw * (3 - 2 * skyLiftRaw);
        const effCloudY = peeling && cloudY < fromCamY
          ? (fromCamY + 0.55) + (cloudY - (fromCamY + 0.55)) * skyLift
          : cloudY;
        const flankDir = from.points[base] >= 0 ? 1 : -1;
        const peelX = flankDir * peelBell * 0.62;
        const peelY = peelBell * 0.48;
        const peelZ = peelBell * 0.42;

        camX = fromCamX * wFrom + cloudX * wSea + toCamX * wTo + peelX;
        camY = fromCamY * wFrom + effCloudY * wSea + toCamY * wTo + peelY;
        camZ = fromCamZ * wFrom + cloudZ * wSea + toCamZ * wTo + peelZ;

        if (camZ >= NEAR_CULL_Z) continue;
        scale = CAMERA_DISTANCE / Math.max(CAMERA_DISTANCE * 0.16, CAMERA_DISTANCE - camZ);
        x = seaCenterX + camX * scale * half;
        y = centerY + camY * scale * half;
        facing = fromFacing * wFrom + 0.85 * wSea + toFacing * wTo;
        normalX = wTo > wFrom ? toNormalX : fromNormalX;
        normalY = wTo > wFrom ? toNormalY : fromNormalY;
      }

      // 惑星の点との出入りも，同じ広大な 3D 空間を経由して下側から崩れ・星雲状に凝縮する
      let grown = 1;
      let emergeCloud = 0;
      if (planet) {
        const delayRaw = progressRef.current > 0.5
          ? 1 - getCrumbleDelay(emergeTargetFigure.points[base + 1], traits.delays[index], emergeTargetFigure.points[base])
          : getReformDelay(emergeTargetFigure.points[base + 1], traits.delays[index], emergeTargetFigure.points[base]);
        grown = getPointMix(emerge, delayRaw);
        const source = planetProjected.current[planetSource.order[index % planetSource.order.length]];
        const startX = planetLeft + source.x, startY = planetTop + source.y;
        const planetCamX = (startX - seaCenterX) / Math.max(1, half);
        const planetCamY = (startY - centerY) / Math.max(1, half);
        const lerpX = planetCamX + (camX - planetCamX) * grown;
        const lerpY = planetCamY + (camY - planetCamY) * grown;
        const lerpZ = camZ * grown;
        emergeCloud = Math.sin(Math.PI * grown) * 0.78;
        if (emergeCloud > 0.001) {
          const cloud = getCrumbleCloudPoint(emergeTargetFigure.points[base], emergeTargetFigure.points[base + 1], traits.phases[index] + 1.1, trait, traits.depths[index], timeSec, aspectSpan);
          const cloudRot = rotatePoint(cloud.x, cloud.y, cloud.z, seaTiltX, seaTiltY);
          camX = lerpX * (1 - emergeCloud) + cloudRot.x * emergeCloud;
          camY = lerpY * (1 - emergeCloud) + cloudRot.y * emergeCloud;
          camZ = lerpZ * (1 - emergeCloud) + cloudRot.z * emergeCloud;
          if (camZ >= NEAR_CULL_Z) continue;
          scale = CAMERA_DISTANCE / Math.max(CAMERA_DISTANCE * 0.16, CAMERA_DISTANCE - camZ);
          x = seaCenterX + camX * scale * half;
          y = centerY + camY * scale * half;
        } else {
          camX = lerpX;
          camY = lerpY;
          camZ = lerpZ;
          scale = CAMERA_DISTANCE / Math.max(CAMERA_DISTANCE * 0.25, CAMERA_DISTANCE - camZ);
          x = seaCenterX + camX * scale * half;
          y = centerY + camY * scale * half;
        }
        if (grown < DOT_UNTIL) {
          // まだ惑星の点：同じ大きさ・濃さの丸い点（三角錐へ育ち始めるまで）
          dots.push(x, y, source.radius * planetBoost, Math.min(1, source.alpha + grown / DOT_UNTIL));
          continue;
        }
      }

      // カーソルの近くの粒は，少しよけながら大きく白く光る（参考サイトの，カーソルの下の粒が拡大鏡のように大きくなる見え方）
      let hover = 0;
      if (cursor.strength > 0.01) {
        const dx = x - cursor.currentX, dy = y - cursor.currentY;
        const distance = Math.hypot(dx, dy);
        if (distance < REPEL_RADIUS && distance > 0.001) {
          hover = (1 - distance / REPEL_RADIUS) ** 2 * cursor.strength;
          const push = hover * REPEL_PUSH;
          x += dx / distance * push; y += dy / distance * push;
        }
      }

      // 空間への広がり度合い：章間と惑星の出し入れの両方を合わせる
      const cloudAmount = Math.min(1, wSea + emergeCloud);
      const pointUseTo = state.mix > 0.45 + traits.delays[index] * 0.1;
      const pointFigure = pointUseTo ? to : from;
      const shapeDef = PARTICLE_SHAPES.tetra;
      const onIntactSculpture = cloudAmount < 0.15 && (pointUseTo ? wTo > 0.75 : wFrom > 0.75);
      const region = pointFigure.regions?.[index];
      const isStem = onIntactSculpture && region === BRAIN_REGION_STEM;
      // 割れ目の壁の粒は淡く描く（前から見て，割れ目が暗い谷に見える）
      const isMedial = onIntactSculpture && region === BRAIN_REGION_MEDIAL;
      const onSurface = cloudAmount < SURFACE_COLOR_UNTIL;
      const occluded = pointUseTo ? toOccluded : fromOccluded;
      if (onIntactSculpture && grown > 0.98 && occluded?.[index]) continue;
      // 面の向き（いまの視線に対して）から，縁・中間・内側・中心の区切りを決める．立体の上では，向こう側を向いた粒と，間引く中心の粒は描かない
      const band = getBrainBand(facing, brainTraits.jitters[index], region === BRAIN_REGION_GROOVE);
      if (onIntactSculpture && (band < 0 || (grown > 0.98 && !isBrainParticleShown(band, brainTraits.keeps[index], region === BRAIN_REGION_INNER)))) continue;
      // 下から当たる光：立体の上の粒だけ，いまの視線での面の向きから決める（光った粒は白か金で，少し大きく，にじみも光る）
      const light = onIntactSculpture && !isStem ? getBrainHighlight(normalX, normalY, facing) : 0;
      const lit = light > brainTraits.keeps[index];
      const hovered = onIntactSculpture && hover > HOVER_COLOR_FROM;
      const baseColor = lit ? getBrainHighlightSwatch(brainTraits.picks[index]) : getBrainSwatch(onSurface ? Math.max(0, band) : 1, brainTraits.picks[index]);
      const color = hovered && brainTraits.jitters[index] < HOVER_WHITE_SHARE ? 0 : baseColor;
      const level = cloudAmount > LOOSE_FROM
        ? (camZ > NEAR_GHOST_Z || camZ < -1.1 ? LEVEL_DIM : camZ > 1.25 ? LEVEL_NEAR : LEVEL_LOOSE)
        : isStem || isMedial ? LEVEL_DIM : facing < 0 ? LEVEL_BACK : LEVEL_FRONT;
      const nearBoost = cloudAmount * (0.14 + 0.56 * Math.max(0, camZ / 2.6));
      const rawSize = BRAIN_TETRA_SIZE * getBrainParticleScale(brainTraits.sizes[index], onSurface ? Math.max(0, band) : 2)
        * (1 + BRAIN_LIGHT_GROW * light)
        * (1 + HOVER_GROW * hover)
        * half * shapeDef.sizeScale * scale
        * (1 + nearBoost)
        * (0.55 + 0.45 * grown);
      const size = Math.min(MAX_TETRA_SIZE, rawSize);
      const margin = size * 1.5 + 8;
      if (x < -margin || x > frame.width + margin || y < -margin || y > frame.height + margin) continue;

      const speed = TETRA_SPIN_SPEED * (0.4 + 0.6 * traits.delays[index]);
      const tumble = cloudAmount * (traits.phases[index] * 2.4 + frame.timeMs * speed * 1.6);
      // 立体上はそろった向き（頂点の 1 つを手前へ向けた姿勢）のまま小さく揺らし，空間へ広がった粒は自由に回転させる
      projectParticleShape(
        shapeDef.kind,
        brainTraits.spins[index] + Math.sin(traits.phases[index] + frame.timeMs * speed) * TETRA_WOBBLE + tumble,
        brainTraits.pitches[index] + Math.cos(traits.phases[index] * 1.7 + frame.timeMs * speed * 0.6) * TETRA_WOBBLE + tumble * 0.65,
        corners,
      );
      pushPolyhedron(segments[color * LEVEL_WIDTHS.length + level], corners, shapeDef.edges, x, y, -size);
      // 縁と中間の区切りの粒は，光のにじみにも描く（縁が光り，正面の暗い中心との差が出る）
      if (onIntactSculpture && band >= 0 && (band <= 1 || lit) && level === LEVEL_FRONT) {
        pushPolyhedron(glowSegments[color], corners, shapeDef.edges, x, y, -size);
      }
    }
    drawBloom(context, frame, glowSegments, activeLook, activePalette);
    segments.forEach((list, slot) => {
      const stageIndex = slot % LEVEL_WIDTHS.length;
      strokeSegments(context, list, activePalette[Math.floor(slot / LEVEL_WIDTHS.length)], levelAlphas[stageIndex], LEVEL_WIDTHS[stageIndex] * Math.max(1, Math.min(2, half / 315)));
    });
    // 惑星の点のままの粒（丸い点）
    context.fillStyle = activeLook.ink;
    for (let index = 0; index < dots.length; index += 4) {
      context.globalAlpha = dots[index + 3];
      context.beginPath();
      context.arc(dots[index], dots[index + 1], dots[index + 2], 0, FULL_TURN);
      context.fill();
    }
    context.globalAlpha = 1;
  }, [brainFigure, visibility, traits, brainTraits, dust, planetSource, getPlanetSpotForX, drawBloom]);
  const { canvasRef, redraw } = useCanvasLoop({ draw, paused: !pinned });
  useEffect(() => { redraw(); }, [draw, redraw, isDark]);

  // カーソルの位置を覚える（背景固定表示のときだけ．画面全体で追従し，視点オービット・背景三角の視差・点の回避を連動させる）
  useEffect(() => {
    const surface = canvasRef.current;
    if (!pinned || !surface || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    const state = pointer.current;
    const move = (event: PointerEvent) => {
      const vw = Math.max(1, window.innerWidth);
      const vh = Math.max(1, window.innerHeight);
      state.targetNx = (event.clientX / vw) * 2 - 1;
      state.targetNy = (event.clientY / vh) * 2 - 1;
      // 粒の反発は背景 canvas の座標で計算するため，ローカル座標も覚える
      const bounds = surface.getBoundingClientRect();
      state.targetX = event.clientX - bounds.left;
      state.targetY = event.clientY - bounds.top;
      if (!state.active) { state.currentX = state.targetX; state.currentY = state.targetY; }
      state.active = true;
    };
    const leave = () => {
      state.active = false;
      state.targetNx = 0;
      state.targetNy = 0;
    };
    window.addEventListener('pointermove', move, { passive: true });
    document.documentElement.addEventListener('pointerleave', leave);
    window.addEventListener('blur', leave);
    return () => {
      window.removeEventListener('pointermove', move);
      document.documentElement.removeEventListener('pointerleave', leave);
      window.removeEventListener('blur', leave);
      state.active = false;
    };
  }, [pinned, canvasRef]);

  const currentLook = isDark ? DARK_LOOK : LIGHT_LOOK;

  return <section id="about" data-testid="about-section" data-scroll-actor className={styles.section}>
    <div ref={track} className={styles.track}>
      {/* 背景の点図形舞台（PC ではセクション全高の stage 内で sticky に背後に留まり，抜け際に下の節へ被らない）*/}
      <div className={styles.stage} aria-hidden="true">
        <div ref={stage} className={styles.backdrop}>
          <canvas ref={canvasRef} className={styles.figure} aria-hidden="true" />
        </div>
      </div>
      {/* 見出しと 4 つの章（文字ブロックは SurfaceCard で包み，3D の脳だけが水溜まりの上へ直接浮かぶ）*/}
      <div className={styles.flow}>
        <div className={styles.intro}>
          <SurfaceCard variant="float" className={styles.introCard}>
            <SectionHeading label="01. About Me" title="自己紹介" descriptionContent={<AboutStatement />} />
          </SurfaceCard>
        </div>
        {/* 4 つの紹介を 1 か所にまとめる（PC では脳の反対側に 2 列で並べ，脳は 1 つの姿のまま） */}
        <div className={styles.chapters}>
          <article ref={node => { copies.current[0] = node; }} className={`${styles.chapter} ${styles.summary}`} data-align="left" data-active="true" style={chapterStyle(currentLook.accents[0])}>
            {pinned ? null : <StillFigure figure={stillFigure} kind="learn" isDark={isDark} />}
            <SurfaceCard variant="float" className={styles.copy}>
              <ul className={styles.points}>
                {ABOUT_CHAPTERS.map((chapter, index) => <li key={chapter.kind} className={styles.point} style={chapterStyle(currentLook.accents[index])}>
                  <p className={styles.meta}><span className={styles.label}>{chapter.label}</span></p>
                  <h3 className={styles.title}>{chapter.title}</h3>
                  <p className={styles.description}>{chapter.description}</p>
                </li>)}
              </ul>
              {/* 丸いボタン（背景固定表示のときは文章の下へ置く）：ホバーで，下から楕円の面がせり上がって塗り替わる */}
              {pinned ? <a href="#projects" className={`${styles.cta} glass-tinted press-effect`}>
                <span className={styles.ctaFill} aria-hidden="true" />
                <span className={styles.ctaLabel}>つくったアプリへ <ArrowDown size={14} aria-hidden="true" /></span>
              </a> : null}
            </SurfaceCard>
          </article>
        </div>
        <div className={styles.footer} style={chapterStyle(currentLook.accents[active])}>
          {/* 普通の表示のときの，次の章への丸いボタン */}
          <SurfaceCard padding="sm" radius="bar" className={styles.footerCard}>
            <a href="#projects" className={`${styles.cta} glass-tinted press-effect`}>
              <span className={styles.ctaFill} aria-hidden="true" />
              <span className={styles.ctaLabel}>つくったアプリへ <ArrowDown size={14} aria-hidden="true" /></span>
            </a>
          </SurfaceCard>
        </div>
      </div>
    </div>
  </section>;
}
