// 自己紹介の「点の図形」の計算（src/lib/aboutFigures.ts）のテスト
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

// TypeScript の実装を，その場で JavaScript にして読み込む（ほかの単体テストと同じやり方）
const source = await readFile(new URL('../src/lib/aboutFigures.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext } }).outputText;
const {
  ABOUT_FIGURE_CENTER_Y,
  ANCHOR_HOLD_EDGE,
  CAMERA_DISTANCE,
  CHAPTER_FIGURE_X,
  CHAPTER_PARTICLE_SHAPES,
  COPY_FADE_SPAN,
  CRUMBLE_FALL_DURATION,
  CRUMBLE_REFORM_START,
  CRUMBLE_WAVE_SPAN,
  FIGURE_POINT_COUNT,
  FIGURE_VIEWS,
  PARTICLE_SHAPES,
  createAboutFigure,
  createBrainVisibility,
  createPointTraits,
  EMERGE_SHARE,
  getAboutPhase,
  getAboutFigureHalf,
  getAboutState,
  getAnchoredAboutPhase,
  getCameraParallax,
  getCrumbleCloudPoint,
  getCrumbleDelay,
  getCrumbleWeights,
  getDustParallax,
  getFigureCenterX,
  getFigureColorBucket,
  getReformDelay,
  getScrollReveal,
  isFigureCrevice,
  projectParticleShape,
  rotatePoint,
  toTrackProgress,
  getChapterFill,
  getCopyReveal,
  getPointLift,
  getPointScatter,
  projectTetra,
  TETRA_EDGES,
  getPointMix,
  getProgressForChapter,
  mixPoint,
  projectPoint,
  decodeBrainMesh,
  getSurfaceColorBucket,
  getScatterColorBucket,
  createSurfaceLook,
  BRAIN_SWATCHES,
  BRAIN_TETRA_SIZE,
  BRAIN_RIM_UNTIL,
  BRAIN_MID_UNTIL,
  BRAIN_CENTER_FROM,
  BRAIN_CENTER_KEEP,
  BRAIN_BACK_LIMIT,
  createBrainTraits,
  getBrainBand,
  getBrainSwatch,
  getBrainParticleScale,
  isBrainParticleShown,
  getBrainHighlight,
  getBrainHighlightSwatch,
  BRAIN_LIGHT_FROM,
  BRAIN_REGION_GROOVE,
} = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);

// 実在の脳のモデル（scripts/generate-brain-mesh.mjs が書き出す自動生成のデータ．ほかを import しない）
const meshSource = await readFile(new URL('../src/lib/brainMesh.ts', import.meta.url), 'utf8');
const meshCompiled = ts.transpileModule(meshSource, { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext } }).outputText;
const { BRAIN_MESH } = await import(`data:text/javascript;base64,${Buffer.from(meshCompiled).toString('base64')}`);

const KINDS = ['learn', 'apps', 'hardware', 'trust'];
const COUNT = KINDS.length;
// 図形が収まるべき箱（-1〜1）からの，揺らぎのぶんの余裕
const BOX_MARGIN = 1.08;

describe('自己紹介の点の図形', () => {
  it('どの図形も同じ数の粒を持ち，箱の中に収まる', () => {
    for (const kind of KINDS) {
      const figure = createAboutFigure(kind);
      assert.equal(figure.points.length, FIGURE_POINT_COUNT * 3, kind);
      assert.equal(figure.normals.length, FIGURE_POINT_COUNT * 3, kind);
      for (const value of figure.points) assert.ok(Number.isFinite(value) && Math.abs(value) <= BOX_MARGIN, `${kind}: ${value}`);
    }
  });

  it('同じ入力からは同じ図形になり，全 4 章とも共通の精細な脳として決定論的に作られる', () => {
    const base = createAboutFigure('learn');
    for (const kind of KINDS) {
      const fig = createAboutFigure(kind);
      assert.deepEqual(fig.points, base.points, `${kind} points match Brain`);
      assert.deepEqual(fig.normals, base.normals, `${kind} normals match Brain`);
      assert.deepEqual(fig.tones, base.tones, `${kind} tones match Brain`);
      assert.ok(Number.isFinite(FIGURE_VIEWS[kind]?.x) && Number.isFinite(FIGURE_VIEWS[kind]?.y), kind);
    }
    const distinctViews = new Set(KINDS.map((kind) => `${FIGURE_VIEWS[kind].x}:${FIGURE_VIEWS[kind].y}`));
    assert.equal(distinctViews.size, 4, '全 4 章の脳のカメラ視点角がそれぞれ異なること');
  });

  it('面の向きは長さ 1 で，立体には奥行きがある', () => {
    for (const kind of KINDS) {
      const { points, normals } = createAboutFigure(kind);
      let depth = 0;
      for (let index = 0; index < FIGURE_POINT_COUNT; index += 1) {
        const length = Math.hypot(normals[index * 3], normals[index * 3 + 1], normals[index * 3 + 2]);
        assert.ok(Math.abs(length - 1) < 1e-3, `${kind}: ${length}`);
        depth = Math.max(depth, Math.abs(points[index * 3 + 2]));
      }
      assert.ok(depth > 0.05, `${kind}: ${depth}`);
    }
  });

  it('粒の数を変えても，合計がちょうどその数になる', () => {
    for (const count of [1, 7, 333]) {
      for (const kind of KINDS) assert.equal(createAboutFigure(kind, count).points.length, count * 3);
    }
  });

  it('脳の形は前頭葉の下より側頭葉が張り出し，脳幹が下へ抜け，4 色の分布を持つ', () => {
    const { points, tones } = createAboutFigure('learn');
    let frontalBottom = -Infinity;
    let temporalBottom = -Infinity;
    let occipitalRight = -Infinity;
    let cerebellumRight = -Infinity;
    let stemBottom = -Infinity;
    let crownCleftTop = Infinity;
    let crownLobeTop = Infinity;
    const buckets = [0, 0, 0, 0];
    for (let index = 0; index < FIGURE_POINT_COUNT; index += 1) {
      const x = points[index * 3], y = points[index * 3 + 1], z = points[index * 3 + 2];
      if (x < -0.62) frontalBottom = Math.max(frontalBottom, y);
      if (x >= -0.4 && x <= 0.02) temporalBottom = Math.max(temporalBottom, y);
      if (y < 0.35) occipitalRight = Math.max(occipitalRight, x);
      if (x > 0.28 && y >= 0.4 && y <= 0.7) cerebellumRight = Math.max(cerebellumRight, x);
      if (x > 0.02 && x < 0.25) stemBottom = Math.max(stemBottom, y);
      if (x >= -0.3 && x <= 0.3 && y < -0.3) {
        if (Math.abs(z) < 0.045) crownCleftTop = Math.min(crownCleftTop, y);
        if (Math.abs(z) >= 0.16 && Math.abs(z) <= 0.34) crownLobeTop = Math.min(crownLobeTop, y);
      }
      const t = tones[index];
      buckets[t < 0.3 ? 0 : t < 0.58 ? 1 : t < 0.82 ? 2 : 3] += 1;
    }
    assert.ok(temporalBottom > frontalBottom + 0.04, `側頭葉(${temporalBottom})が前頭葉底(${frontalBottom})より下へ張り出す`);
    assert.ok(occipitalRight > cerebellumRight + 0.05, `後頭葉(${occipitalRight})が小脳(${cerebellumRight})より後ろへ張り出す`);
    assert.ok(stemBottom > temporalBottom + 0.1, `脳幹(${stemBottom})が側頭葉(${temporalBottom})より下へ抜ける`);
    assert.ok(crownCleftTop > crownLobeTop + 0.06, `頭頂の真ん中(${crownCleftTop})が左右の半球(${crownLobeTop})よりへこんで2つに分かれる`);
    for (const count of buckets) assert.ok(count > 50, `4 色の分布が偏りすぎていないこと: ${buckets}`);
  });

  it('全 4 章は脳の解剖学的構造と 4 色・溝陰影を持ち，粒子形状は章ごとに 4 種類の 3D 多面体へ切り替わる', () => {
    for (const kind of KINDS) {
      const { points, tones } = createAboutFigure(kind);
      let minZ = Infinity;
      let maxZ = -Infinity;
      let creviceCount = 0;
      const buckets = [0, 0, 0, 0];
      for (let i = 0; i < FIGURE_POINT_COUNT; i += 1) {
        const z = points[i * 3 + 2];
        minZ = Math.min(minZ, z);
        maxZ = Math.max(maxZ, z);
        buckets[getFigureColorBucket(tones[i])] += 1;
        if (isFigureCrevice(tones[i])) creviceCount += 1;
      }
      assert.ok(minZ < -0.55 && maxZ > 0.55, `${kind} 脳 3D 奥行き(${minZ}..${maxZ})`);
      assert.ok(creviceCount > 50, `${kind} 脳溝点数: ${creviceCount}`);
      for (const count of buckets) assert.ok(count > 50, `${kind} 4 色分布: ${buckets}`);
    }

    const mappedShapes = KINDS.map((kind) => CHAPTER_PARTICLE_SHAPES[kind]);
    assert.deepEqual(mappedShapes, ['tetra', 'cube', 'cross', 'octa']);
    assert.equal(new Set(mappedShapes).size, 4, '4 章すべて異なる粒子形状を持つこと');

    for (const shapeKind of mappedShapes) {
      const def = PARTICLE_SHAPES[shapeKind];
      assert.ok(def && def.kind === shapeKind, `shape ${shapeKind} defined`);
      assert.ok(def.vertices.length >= 4 && def.edges.length >= 6, `${shapeKind} topology`);
      assert.ok(def.sizeScale > 0 && Number.isFinite(def.baseSpin) && Number.isFinite(def.basePitch), `${shapeKind} scale & pose`);
      for (const [vx, vy, vz] of def.vertices) {
        assert.ok(Math.hypot(vx, vy, vz) <= 1 + 1e-9, `${shapeKind} vertex within unit radius`);
      }
      for (const [a, b] of def.edges) {
        assert.ok(a >= 0 && a < def.vertices.length && b >= 0 && b < def.vertices.length && a !== b, `${shapeKind} valid edge [${a},${b}]`);
      }
      for (const [spin, pitch] of [[0, 0], [def.baseSpin, def.basePitch], [1.9, -1.2]]) {
        const out = projectParticleShape(shapeKind, spin, pitch, []);
        assert.equal(out.length, def.vertices.length * 2, `${shapeKind} projected length`);
        for (let i = 0; i < def.vertices.length; i += 1) {
          assert.ok(Number.isFinite(out[i * 2]) && Number.isFinite(out[i * 2 + 1]), `${shapeKind} finite coords`);
          assert.ok(Math.hypot(out[i * 2], out[i * 2 + 1]) <= 1 + 1e-9, `${shapeKind} projected vertex within unit radius`);
        }
      }
    }
  });

  it('点ごとの性質は決定論的で，範囲に収まる', () => {
    const a = createPointTraits(), b = createPointTraits();
    assert.deepEqual(a.delays, b.delays);
    for (const value of a.delays) assert.ok(value >= 0 && value < 1);
    for (const value of a.sizes) assert.ok(value >= 0 && value < 1);
    for (const value of a.depths) assert.ok(value >= -1 && value < 1);
  });
});

describe('自己紹介のスクロールの進み', () => {
  it('最初と最後は，最初と最後の章がそろっている', () => {
    assert.deepEqual(getAboutState(0, COUNT), { position: 0, active: 0, from: 0, to: 1, mix: 0 });
    const end = getAboutState(1, COUNT);
    assert.equal(end.position, COUNT - 1);
    assert.equal(end.active, COUNT - 1);
    assert.equal(end.mix, 0);
  });

  it('進むにつれて，位置は戻らない', () => {
    let previous = -1;
    for (let step = 0; step <= 400; step += 1) {
      const { position } = getAboutState(step / 400, COUNT);
      assert.ok(position >= previous - 1e-9, `${step}: ${position} < ${previous}`);
      assert.ok(position >= 0 && position <= COUNT - 1);
      previous = position;
    }
  });

  it('章を読ませる位置では，その章がそろっている', () => {
    for (let index = 0; index < COUNT; index += 1) {
      const state = getAboutState(getProgressForChapter(index, COUNT), COUNT);
      assert.equal(state.position, index);
      assert.equal(state.active, index);
    }
  });

  it('範囲の外・数でない値でも壊れない', () => {
    assert.equal(getAboutState(-1, COUNT).position, 0);
    assert.equal(getAboutState(2, COUNT).position, COUNT - 1);
    assert.equal(getAboutState(Number.NaN, COUNT).position, 0);
    assert.equal(getAboutState(0.5, 1).position, 0);
    assert.equal(getProgressForChapter(99, COUNT), getProgressForChapter(COUNT - 1, COUNT));
  });

  it('下の目盛りは，前の章が満ちてから次が進む', () => {
    assert.equal(getChapterFill(0, 0, COUNT), 0);
    assert.ok(Math.abs(getChapterFill(1, COUNT - 1, COUNT) - 1) < 1e-9);
    const middle = getProgressForChapter(1, COUNT);
    assert.equal(getChapterFill(middle, 0, COUNT), 1);
    assert.ok(getChapterFill(middle, 1, COUNT) > 0 && getChapterFill(middle, 1, COUNT) < 1);
    assert.equal(getChapterFill(middle, 2, COUNT), 0);
  });

  it('文章は，その章で読め，離れると消える', () => {
    assert.deepEqual(getCopyReveal(1, 1), { reveal: 1, side: 0 });
    assert.equal(getCopyReveal(1, 2).reveal, 0);
    assert.equal(getCopyReveal(1 + COPY_FADE_SPAN / 2, 1).reveal, 0.5);
    assert.equal(getCopyReveal(0.9, 1).side, 1);
    assert.equal(getCopyReveal(1.1, 1).side, -1);
  });
});

describe('自己紹介の点の位置', () => {
  it('並び替えは，遅れがあっても 0 から始まり 1 で終わる', () => {
    for (const delay of [0, 0.5, 1]) {
      assert.equal(getPointMix(0, delay), 0);
      assert.equal(getPointMix(1, delay), 1);
    }
    assert.ok(getPointMix(0.3, 0) > getPointMix(0.3, 1));
  });

  it('両端では元と先の位置に一致し，途中は横へふくらむ', () => {
    assert.deepEqual(mixPoint(0, 0, 1, 0, 0), [0, 0]);
    const [endX, endY] = mixPoint(0, 0, 1, 0, 1);
    assert.ok(Math.abs(endX - 1) < 1e-9 && Math.abs(endY) < 1e-9);
    const [, middleY] = mixPoint(0, 0, 1, 0, 0.5);
    assert.ok(Math.abs(middleY) > 0.1);
  });

  it('傾けないときは，位置も大きさも変わらない', () => {
    assert.deepEqual(projectPoint(0.4, -0.3, 0, 0, 0), { x: 0.4, y: -0.3, scale: 1, depth: 0 });
  });

  it('手前の点ほど大きく見え，視点を越えても裏返らない', () => {
    assert.ok(projectPoint(0.5, 0, 0.6, 0, 0).scale > 1);
    assert.ok(projectPoint(0.5, 0, -0.6, 0, 0).scale < 1);
    const beyond = projectPoint(0.5, 0, 99, 0, 0);
    assert.ok(Number.isFinite(beyond.scale) && beyond.scale > 0);
    // 左右へ回すと，右の点が奥へ行く
    assert.ok(projectPoint(0.8, 0, 0, 0, 0.3).depth < projectPoint(-0.8, 0, 0, 0, 0.3).depth);
  });

  it('点が浮くのは並び替えの途中だけ', () => {
    assert.equal(getPointLift(0, 1), 0);
    assert.ok(Math.abs(getPointLift(1, 1)) < 1e-9);
    assert.ok(getPointLift(0.5, 1) > 0 && getPointLift(0.5, -1) < 0);
    assert.equal(getPointLift(0.5, 0), 0);
  });

  it('点が散るのは並び替えの途中だけで，大きい点ほど遠くへ散る', () => {
    assert.deepEqual(getPointScatter(0, 1, 1), [0, 0]);
    const [endX, endY] = getPointScatter(1, 1, 1);
    assert.ok(Math.hypot(endX, endY) < 1e-9);
    assert.ok(Math.hypot(...getPointScatter(0.5, 0, 1)) > Math.hypot(...getPointScatter(0.5, 0, 0)));
  });

  it('正四面体は 6 本の辺を持ち，回しても頂点は中心から 1 以内にある', () => {
    assert.equal(TETRA_EDGES.length, 6);
    for (const [spin, pitch] of [[0, 0], [1.1, 0.4], [3, -2]]) {
      const points = projectTetra(spin, pitch, []);
      assert.equal(points.length, 8);
      for (let index = 0; index < 4; index += 1) assert.ok(Math.hypot(points[index * 2], points[index * 2 + 1]) <= 1 + 1e-9);
    }
  });

  it('最初と最後は粒が惑星の点の上にあり，その間は図形になり切っている', () => {
    assert.deepEqual(getAboutPhase(0), { emerge: 0, chapters: 0 });
    assert.deepEqual(getAboutPhase(1), { emerge: 0, chapters: 1 });
    assert.equal(getAboutPhase(0.5).emerge, 1);
    assert.equal(getAboutPhase(EMERGE_SHARE / 2).emerge, 0.5);
    assert.equal(getAboutPhase(EMERGE_SHARE).chapters, 0);
    assert.ok(Math.abs(getAboutPhase(toTrackProgress(0.3)).chapters - 0.3) < 1e-9);
    assert.equal(getAboutPhase(Number.NaN).emerge, 0);
  });

  it('章のスクロール位置に同期して背景立体が左右へ滑らかに切り替わる', () => {
    const anchors = [0.18, 0.42, 0.66, 0.88];
    assert.equal(getAnchoredAboutPhase(0, anchors).emerge, 0);
    assert.equal(getAnchoredAboutPhase(1, anchors).emerge, 0);
    anchors.forEach((anchor, index) => {
      const phase = getAnchoredAboutPhase(anchor, anchors);
      assert.equal(phase.emerge, 1);
      assert.equal(phase.state.position, index);
      assert.equal(phase.state.active, index);
    });
    const holdEnd = anchors[0] + (anchors[1] - anchors[0]) * (ANCHOR_HOLD_EDGE * 0.5);
    assert.equal(getAnchoredAboutPhase(holdEnd, anchors).state.mix, 0);
    let previous = 0;
    for (let step = 0; step <= 200; step += 1) {
      const { state } = getAnchoredAboutPhase(step / 200, anchors);
      assert.ok(state.position >= previous - 1e-9);
      previous = state.position;
    }
    const invalid = getAnchoredAboutPhase(0.5, []);
    assert.equal(invalid.emerge, 1);
    assert.equal(getAnchoredAboutPhase(Number.NaN, anchors).emerge, 0);

    assert.equal(getFigureCenterX({ position: 0, active: 0, from: 0, to: 1, mix: 0 }), CHAPTER_FIGURE_X[0]);
    assert.equal(getFigureCenterX({ position: 1, active: 1, from: 1, to: 2, mix: 0 }), CHAPTER_FIGURE_X[1]);
    assert.equal(getFigureCenterX({ position: 0.5, active: 1, from: 0, to: 1, mix: 0.5 }), 0.5);
    assert.equal(getFigureCenterX({ position: 0, active: 0, from: 0, to: 1, mix: 0 }, []), 0.5);

    assert.equal(getScrollReveal(900, 900), 0);
    assert.ok(getScrollReveal(700, 900) > 0 && getScrollReveal(700, 900) < 1);
    assert.equal(getScrollReveal(450, 900), 1);
    assert.equal(getScrollReveal(-200, 900), 1);
    assert.equal(getScrollReveal(Number.NaN, 0), 1);
  });

  it('下から崩れて 3D 空間へ広がり，星雲状に次の立体へ集まる', () => {
    assert.ok(Math.abs(CRUMBLE_REFORM_START + CRUMBLE_WAVE_SPAN + CRUMBLE_FALL_DURATION - 1) < 1e-9);
    const bottomDelay = getCrumbleDelay(0.7, 0.5, 0);
    const topDelay = getCrumbleDelay(-0.65, 0.5, 0);
    assert.ok(bottomDelay < topDelay, `bottom(${bottomDelay}) < top(${topDelay})`);

    const reformLow = getReformDelay(0, 0.1, 0);
    const reformHigh = getReformDelay(0, 0.9, 0);
    assert.ok(reformLow >= 0 && reformLow <= 1 && reformHigh >= 0 && reformHigh <= 1);
    assert.ok(reformHigh > reformLow, `reformHigh(${reformHigh}) > reformLow(${reformLow})`);

    assert.deepEqual(getCrumbleWeights(0, 0.1, 0.9), { from: 1, sea: 0, to: 0 });
    assert.deepEqual(getCrumbleWeights(1, 0.1, 0.9), { from: 0, sea: 0, to: 1 });

    for (const fromDelay of [0, 0.25, 0.7, 1]) {
      for (const toDelay of [0, 0.3, 0.8, 1]) {
        for (let step = 0; step <= 40; step += 1) {
          const w = getCrumbleWeights(step / 40, fromDelay, toDelay);
          assert.ok(w.from >= -1e-9 && w.sea >= -1e-9 && w.to >= -1e-9);
          assert.ok(Math.abs(w.from + w.sea + w.to - 1) < 1e-9);
        }
      }
    }

    const earlyBottom = getCrumbleWeights(0.24, 0.05, 0.85);
    const earlyTop = getCrumbleWeights(0.24, 0.85, 0.05);
    assert.ok(earlyBottom.sea > 0.7 && earlyBottom.from < 0.2, JSON.stringify(earlyBottom));
    assert.deepEqual(earlyTop, { from: 1, sea: 0, to: 0 });

    const riseTop = getCrumbleWeights(0.76, 0.85, 0.05);
    const riseBottom = getCrumbleWeights(0.76, 0.05, 0.85);
    assert.equal(riseTop.to, 1);
    assert.ok(riseBottom.sea > 0.7, JSON.stringify(riseBottom));

    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i < 60; i += 1) {
      const p = getCrumbleCloudPoint(0, 0, i * 0.73, (i % 10) / 10, (i / 59) * 2 - 1, 0);
      minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
      minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z);
    }
    assert.ok(minX < -2 && maxX > 2 && minY < -1.5 && maxY > 1.5 && maxZ - minZ > 4);
    const far = getCrumbleCloudPoint(0, 0, 1.2, 0.5, -1, 0);
    const near = getCrumbleCloudPoint(0, 0, 1.2, 0.5, 1, 0);
    assert.ok(near.z > far.z);
    const safe = getCrumbleCloudPoint(Number.NaN, Number.NaN, Number.NaN, Number.NaN, Number.NaN, Number.NaN, Number.NaN);
    for (const value of [safe.x, safe.y, safe.z]) assert.ok(Number.isFinite(value));
    assert.deepEqual(rotatePoint(0.4, -0.3, 0.2, 0, 0), { x: 0.4, y: -0.3, z: 0.2 });
  });

  it('マウス位置に応じて 3D 視点と背景三角が奥行きに応じた視差で動く', () => {
    const center = getCameraParallax(0, 0);
    assert.ok(center.yaw === 0 && center.pitch === 0 && center.panX === 0 && center.panY === 0);
    const dustCenter = getDustParallax(0, 0, 0.8);
    assert.ok(dustCenter.x === 0 && dustCenter.y === 0);

    const left = getCameraParallax(-1, 0);
    const right = getCameraParallax(1, 0);
    assert.ok(left.yaw > 0 && left.panX > 0);
    assert.equal(right.yaw, -left.yaw);
    assert.equal(right.panX, -left.panX);

    const top = getCameraParallax(0, -1);
    const bottom = getCameraParallax(0, 1);
    assert.ok(top.pitch < 0 && top.panY > 0);
    assert.equal(bottom.pitch, -top.pitch);
    assert.equal(bottom.panY, -top.panY);

    const dustFar = getDustParallax(-1, -1, 0);
    const dustNear = getDustParallax(-1, -1, 1);
    assert.ok(dustNear.x > 0 && dustNear.y > 0);
    assert.ok(dustNear.x > dustFar.x * 5 && dustNear.y > dustFar.y * 5);
    assert.equal(getDustParallax(1, 1, 1).x, -dustNear.x);

    assert.deepEqual(getCameraParallax(-99, 99), getCameraParallax(-1, 1));
    assert.deepEqual(getDustParallax(99, -99, 2), getDustParallax(1, -1, 1));
    const safeCam = getCameraParallax(Number.NaN, Number.NaN);
    const safeDust = getDustParallax(Number.NaN, Number.NaN, Number.NaN);
    for (const v of [safeCam.yaw, safeCam.pitch, safeCam.panX, safeCam.panY, safeDust.x, safeDust.y]) {
      assert.ok(Number.isFinite(v) && v === 0);
    }
  });
});

describe('実在の脳のモデル（OpenGameArt「Brain and Skull」CC0）から取る粒', () => {
  const figure = createAboutFigure('learn', FIGURE_POINT_COUNT, BRAIN_MESH);

  it('生成データは三角形が存在する頂点だけを指し，位置・面の向き・溝の深さを正しく戻せる', () => {
    const decoded = decodeBrainMesh(BRAIN_MESH);
    assert.equal(decoded.positions.length, BRAIN_MESH.vertexCount * 3);
    assert.equal(decoded.indices.length, BRAIN_MESH.triangleCount * 3);
    for (const value of decoded.positions) assert.ok(Number.isFinite(value) && Math.abs(value) <= BRAIN_MESH.positionRange);
    for (let vertex = 0; vertex < BRAIN_MESH.vertexCount; vertex += 1) {
      const length = Math.hypot(decoded.normals[vertex * 3], decoded.normals[vertex * 3 + 1], decoded.normals[vertex * 3 + 2]);
      assert.ok(Math.abs(length - 1) < 1e-3, `面の向きの長さ: ${length}`);
      assert.ok(decoded.concavity[vertex] >= 0 && decoded.concavity[vertex] <= 1);
    }
    for (const index of decoded.indices) assert.ok(index < BRAIN_MESH.vertexCount);
  });

  it('粒はちょうど指定の数で，箱に収まり，面の向きは長さ 1．同じ入力なら同じ並びになる', () => {
    assert.equal(figure.points.length, FIGURE_POINT_COUNT * 3);
    for (const value of figure.points) assert.ok(Number.isFinite(value) && Math.abs(value) <= BOX_MARGIN, `${value}`);
    for (let index = 0; index < FIGURE_POINT_COUNT; index += 1) {
      const length = Math.hypot(figure.normals[index * 3], figure.normals[index * 3 + 1], figure.normals[index * 3 + 2]);
      assert.ok(Math.abs(length - 1) < 1e-3, `${length}`);
    }
    assert.deepEqual(createAboutFigure('apps', FIGURE_POINT_COUNT, BRAIN_MESH).points, figure.points);
    for (const count of [1, 7, 333, 920]) assert.equal(createAboutFigure('learn', count, BRAIN_MESH).points.length, count * 3);
  });

  it('粒は表面に均等に並ぶ（いちばん近い粒までの距離のばらつきが小さい．外側の面と内側の殻は，それぞれの中で比べる）', () => {
    const { points, regions } = figure;
    const outer = Array.from({ length: FIGURE_POINT_COUNT }, (_, index) => index).filter((index) => regions[index] !== 3);
    assert.ok(outer.length < FIGURE_POINT_COUNT && outer.length > FIGURE_POINT_COUNT * 0.7, `外側の面の粒: ${outer.length}`);
    const distances = [];
    for (const index of outer.slice(0, 300)) {
      let best = Infinity;
      for (const other of outer) {
        if (other === index) continue;
        const distance = Math.hypot(points[index * 3] - points[other * 3], points[index * 3 + 1] - points[other * 3 + 1], points[index * 3 + 2] - points[other * 3 + 2]);
        if (distance < best) best = distance;
      }
      distances.push(best);
    }
    distances.sort((a, b) => a - b);
    const median = distances[150];
    assert.ok(distances[15] > median * 0.6, `近すぎる粒が多い: ${distances[15]} / ${median}`);
    assert.ok(distances[285] < median * 1.6, `空きすぎた場所が多い: ${distances[285]} / ${median}`);
  });

  it('脳の形：側頭葉が前頭葉の下より張り出し，後頭葉が小脳より後ろへ出て，脳幹が下へ抜ける．4 色と溝の陰影を持つ', () => {
    const { points, tones } = figure;
    let frontalBottom = -Infinity, temporalBottom = -Infinity, occipitalBack = -Infinity, cerebellumBack = -Infinity, stemBottom = -Infinity;
    let minZ = Infinity, maxZ = -Infinity, creviceCount = 0;
    const buckets = [0, 0, 0, 0];
    for (let index = 0; index < FIGURE_POINT_COUNT; index += 1) {
      const x = points[index * 3], y = points[index * 3 + 1], z = points[index * 3 + 2];
      if (x < -0.62) frontalBottom = Math.max(frontalBottom, y);
      if (x >= -0.4 && x <= 0.02) temporalBottom = Math.max(temporalBottom, y);
      if (y < 0.35) occipitalBack = Math.max(occipitalBack, x);
      if (x > 0.28 && y >= 0.4 && y <= 0.7) cerebellumBack = Math.max(cerebellumBack, x);
      if (x > 0.02 && x < 0.36) stemBottom = Math.max(stemBottom, y);
      minZ = Math.min(minZ, z);
      maxZ = Math.max(maxZ, z);
      buckets[getFigureColorBucket(tones[index])] += 1;
      if (isFigureCrevice(tones[index])) creviceCount += 1;
    }
    assert.ok(temporalBottom > frontalBottom + 0.04, `側頭葉(${temporalBottom})が前頭葉底(${frontalBottom})より下へ張り出す`);
    assert.ok(occipitalBack > cerebellumBack + 0.05, `後頭葉(${occipitalBack})が小脳(${cerebellumBack})より後ろへ張り出す`);
    assert.ok(stemBottom > temporalBottom + 0.1, `脳幹(${stemBottom})が側頭葉(${temporalBottom})より下へ抜ける`);
    assert.ok(minZ < -0.55 && maxZ > 0.55, `左右の厚み(${minZ}..${maxZ})`);
    assert.ok(creviceCount > FIGURE_POINT_COUNT * 0.1 && creviceCount < FIGURE_POINT_COUNT * 0.4, `溝の粒の数: ${creviceCount}`);
    for (const count of buckets) assert.ok(count > 50, `4 色の分布: ${buckets}`);
  });

  it('色は面の向きで決まる：縁（横向き）は章の色，正面は白が基調で，正面の粒だけを間引く．左右の半球は真ん中で離れる', () => {
    // 1 粒ずつの決め方
    let rimAccent = 0, frontInk = 0;
    const samples = 2000;
    for (let index = 0; index < samples; index += 1) {
      const pick = (index * 0.618034) % 1, jitter = (index * 0.414214) % 1;
      if (getSurfaceColorBucket(0.05, pick, jitter) === 1) rimAccent += 1;
      if (getSurfaceColorBucket(0.98, pick, jitter) === 0) frontInk += 1;
    }
    assert.ok(rimAccent / samples > 0.6, `縁は章の色が多い: ${rimAccent / samples}`);
    assert.ok(frontInk / samples > 0.5, `正面は白が多い: ${frontInk / samples}`);
    for (const pick of [0, 0.3, 0.6, 0.99]) assert.ok([0, 1, 2, 3].includes(getScatterColorBucket(pick)));

    // 立体全体：横から見たとき，縁の粒は章の色が多く，正面の粒は約 3 割間引かれ，縁の粒は間引かれない
    const view = FIGURE_VIEWS.learn;
    const look = createSurfaceLook(figure, view);
    assert.deepEqual(createSurfaceLook(figure, view), look);
    let rim = 0, rimColored = 0, front = 0, frontHidden = 0, rimHidden = 0;
    for (let index = 0; index < FIGURE_POINT_COUNT; index += 1) {
      const facing = rotatePoint(figure.normals[index * 3], figure.normals[index * 3 + 1], figure.normals[index * 3 + 2], view.x, view.y).z;
      if (Math.abs(facing) < 0.15) { rim += 1; if (look.buckets[index] === 1) rimColored += 1; if (look.hidden[index]) rimHidden += 1; }
      if (facing > 0.85) { front += 1; if (look.hidden[index]) frontHidden += 1; }
    }
    assert.ok(rimColored / rim > 0.6, `縁の章の色: ${rimColored / rim}`);
    assert.equal(rimHidden, 0, '縁の粒は間引かない');
    assert.ok(frontHidden / front > 0.2 && frontHidden / front < 0.4, `正面の間引き: ${frontHidden / front}`);

    // 頭頂の真ん中（左右の位置が 0 に近い所）には粒がほとんどない（大脳縦裂．ほかの角度からすき間に見えないよう細い）
    let crownCenter = 0, crownSide = 0;
    for (let index = 0; index < FIGURE_POINT_COUNT; index += 1) {
      const y = figure.points[index * 3 + 1], z = figure.points[index * 3 + 2];
      if (y < -0.4) {
        if (Math.abs(z) < 0.006) crownCenter += 1;
        else if (Math.abs(z) > 0.1 && Math.abs(z) < 0.12) crownSide += 1;
      }
    }
    assert.ok(crownCenter < crownSide * 0.2, `頭頂の割れ目: 真ん中 ${crownCenter} / 横 ${crownSide}`);
  });

  it('データが壊れていても例外を出さず，式で組んだ脳に戻す', () => {
    const broken = { ...BRAIN_MESH, positions: BRAIN_MESH.positions.slice(0, 40) };
    assert.throws(() => decodeBrainMesh(broken));
    const fallback = createAboutFigure('learn', 333, broken);
    assert.deepEqual(fallback.points, createAboutFigure('learn', 333).points);
    const outOfRange = { ...BRAIN_MESH, vertexCount: 2, positions: 'AAAAAAAAAAAAAAAA', normals: 'AAAAAAAA', concavity: 'AAA=' };
    assert.throws(() => decodeBrainMesh(outOfRange));
  });

  it('全方向の遠近投影とポインター視差を含めて脳の輪郭が画面内に収まる', () => {
    let radius = 0;
    for (let offset = 0; offset < figure.points.length; offset += 3) {
      radius = Math.max(radius, Math.hypot(figure.points[offset], figure.points[offset + 1], figure.points[offset + 2]));
    }
    // The bounding sphere's image radius covers every pitch and yaw.
    const projectedRadius = radius / Math.sqrt(1 - (radius / CAMERA_DISTANCE) ** 2);
    for (const [width, height] of [[1000, 760], [1000, 1000], [1280, 800], [1440, 900], [2560, 1280]]) {
      for (const ratio of CHAPTER_FIGURE_X) {
        const extent = getAboutFigureHalf(width, height, ratio, 1.17) * projectedRadius + 22;
        for (const sign of [-1, 1]) {
          const camera = getCameraParallax(sign, sign);
          const centerX = width * (ratio + camera.panX);
          const centerY = height * (ABOUT_FIGURE_CENTER_Y + camera.panY);
          assert.ok(centerX - extent >= 0 && centerX + extent <= width);
          assert.ok(centerY - extent >= 0 && centerY + extent <= height);
        }
      }
    }
  });

  it('形は参考サイトの脳に合わせる：真横は丸い外形（高さは前後の約 0.79 倍），前からは横に広い 2 つの半球．脳幹は短く，印で見分けられる', () => {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, maxZ = 0, stems = 0, stemBottom = -Infinity;
    for (let index = 0; index < FIGURE_POINT_COUNT; index += 1) {
      const x = figure.points[index * 3], y = figure.points[index * 3 + 1], z = figure.points[index * 3 + 2];
      if (figure.regions[index] === 1) { stems += 1; stemBottom = Math.max(stemBottom, y); continue; }
      minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y);
      maxZ = Math.max(maxZ, Math.abs(z));
    }
    const length = maxX - minX, height = maxY - minY;
    assert.ok(Math.abs(height / length - 0.79) < 0.05, `真横の高さと前後の比: ${height / length}`);
    assert.ok(Math.abs((2 * maxZ) / height - 1.17) < 0.08, `前から見た幅と高さの比: ${(2 * maxZ) / height}`);
    // 脳幹は粒の 1% 以下で，大脳の下へ少しだけ抜ける
    assert.ok(stems > 0 && stems < FIGURE_POINT_COUNT * 0.01, `脳幹の粒: ${stems}`);
    assert.ok(stemBottom > maxY && stemBottom < maxY + 0.2, `脳幹の下端: ${stemBottom} / 大脳の下端 ${maxY}`);
    // 並べ替え（sortByAngle）のあとも，部位の印は粒と一緒に動く（脳幹の粒は下のほうにある）
    for (let index = 0; index < FIGURE_POINT_COUNT; index += 1) {
      if (figure.regions[index] === 1) assert.ok(figure.points[index * 3 + 1] > 0.2, `脳幹の印の粒が上にある: ${figure.points[index * 3 + 1]}`);
    }
  });
});

describe('脳の粒の見え方（どの角度から見ても，いまの視線に対する面の向きで決める）', () => {
  it('面の向きから縁・中間・内側・中心へ分け，向こう側を向きすぎた粒は描かない', () => {
    assert.equal(getBrainBand(0.1, 0.5), 0);
    assert.equal(getBrainBand((BRAIN_RIM_UNTIL + BRAIN_MID_UNTIL) / 2, 0.5), 1);
    assert.equal(getBrainBand((BRAIN_MID_UNTIL + BRAIN_CENTER_FROM) / 2, 0.5), 2);
    assert.equal(getBrainBand(0.99, 0.5), 3);
    assert.equal(getBrainBand(-BRAIN_BACK_LIMIT - 0.01, 0.5), -1);
    assert.equal(getBrainBand(Number.NaN, 0.5), -1);
    // 少し向こう側を向いた面までは，縁として描く（輪郭の外側の縁取り）
    assert.equal(getBrainBand(-BRAIN_BACK_LIMIT + 0.01, 0.5), 0);
    // 境目は粒ごとの揺らぎでずれる
    assert.notEqual(getBrainBand(BRAIN_RIM_UNTIL, 0), getBrainBand(BRAIN_RIM_UNTIL, 1));
  });

  it('色の割合は参考サイトの画面を数えた値：縁は金，内側は白が多く，どの区切りでも 8 色の番号に収まる', () => {
    const samples = 4000;
    const shares = [0, 1, 2, 3].map((band) => {
      const counts = new Array(BRAIN_SWATCHES.length).fill(0);
      for (let index = 0; index < samples; index += 1) {
        const swatch = getBrainSwatch(band, (index + 0.5) / samples);
        assert.ok(Number.isInteger(swatch) && swatch >= 0 && swatch < BRAIN_SWATCHES.length);
        counts[swatch] += 1;
      }
      return counts.map((count) => count / samples);
    });
    assert.ok(shares[0][1] > 0.45 && shares[0][1] > shares[0][0] * 2, `縁は金が多い: ${shares[0]}`);
    assert.ok(shares[2][0] > 0.45 && shares[2][0] > shares[2][1] * 3, `内側は白が多い: ${shares[2]}`);
    for (const share of shares) assert.ok(share[2] > 0.05, `紫はどこにも混ざる: ${share}`);
    for (const color of BRAIN_SWATCHES) assert.match(color, /^#[0-9a-f]{6}$/);
  });

  it('中心の粒だけを間引き，大きさは縁ほど少し大きい．粒ごとの値は同じ数と種なら同じ', () => {
    let shown = 0;
    for (let index = 0; index < 1000; index += 1) if (isBrainParticleShown(3, (index + 0.5) / 1000)) shown += 1;
    assert.ok(Math.abs(shown / 1000 - BRAIN_CENTER_KEEP) < 0.01, `中心の間引き: ${shown / 1000}`);
    for (const band of [0, 1, 2]) assert.equal(isBrainParticleShown(band, 0.99), true);
    assert.equal(isBrainParticleShown(-1, 0), false);
    assert.ok(getBrainParticleScale(0.5, 0) > getBrainParticleScale(0.5, 2));
    assert.ok(getBrainParticleScale(1, 2) > getBrainParticleScale(0, 2));
    assert.ok(BRAIN_TETRA_SIZE > 0.005 && BRAIN_TETRA_SIZE < 0.015);
    const traits = createBrainTraits(500);
    assert.deepEqual(createBrainTraits(500), traits);
    for (const key of ['picks', 'jitters', 'keeps', 'sizes']) {
      for (const value of traits[key]) assert.ok(value >= 0 && value < 1);
    }
    // 粒の向きは，頂点の 1 つを手前へ向けた姿勢のまわりにそろう（参考サイトの，三角形の中に Y 字が見える粒）
    for (let index = 0; index < 500; index += 1) {
      assert.ok(Math.abs(traits.spins[index] - PARTICLE_SHAPES.tetra.baseSpin) <= 0.36);
      assert.ok(Math.abs(traits.pitches[index] - PARTICLE_SHAPES.tetra.basePitch) <= 0.26);
    }
  });

  it('大きな溝（脳葉の境目）の粒は，正面を向いていても中間の区切り（金の弧）になり，左下から当たる光で脳の左下が白と金に光る', () => {
    // 溝の印は面の一部（1 割前後）にだけ付く
    const figure = createAboutFigure('learn', 4000, BRAIN_MESH);
    const grooves = figure.regions.filter((region) => region === BRAIN_REGION_GROOVE).length;
    assert.ok(grooves > 4000 * 0.02 && grooves < 4000 * 0.3, `溝の粒: ${grooves}`);
    assert.equal(getBrainBand(0.9, 0.5, true), 1);
    assert.equal(getBrainBand(0.9, 0.5, false), 2);
    assert.equal(getBrainBand(0.1, 0.5, true), 0);
    assert.equal(getBrainBand(-0.9, 0.5, true), -1);
    // 光は左下・手前を向いた面ほど強く，上を向いた面には当たらない
    assert.equal(getBrainHighlight(0, -1, 0), 0);
    const toward = Math.hypot(-0.62, 0.6, 0.5);
    assert.ok(getBrainHighlight(-0.62 / toward, 0.6 / toward, 0.5 / toward) > 0.99);
    assert.ok(getBrainHighlight(0, 0.8, 0.6) > getBrainHighlight(0.6, 0.8, 0));
    assert.equal(getBrainHighlight(Number.NaN, 0, 0), 0);
    assert.ok(BRAIN_LIGHT_FROM > 0 && BRAIN_LIGHT_FROM < 1);
    assert.deepEqual([0.1, 0.9].map(getBrainHighlightSwatch), [0, 1]);
  });

  it('同じ粒でも，見る角度が変われば色の区切りが変わる（色は角度ごとに作り直さず，毎回の面の向きで決まる）', () => {
    const figure = createAboutFigure('learn', 3000, BRAIN_MESH);
    const traits = createBrainTraits(3000);
    const bandsFrom = (view) => Array.from({ length: 3000 }, (_, index) => getBrainBand(
      rotatePoint(figure.normals[index * 3], figure.normals[index * 3 + 1], figure.normals[index * 3 + 2], view.x, view.y).z,
      traits.jitters[index],
    ));
    const side = bandsFrom(FIGURE_VIEWS.learn), front = bandsFrom(FIGURE_VIEWS.apps);
    const changed = side.filter((band, index) => band !== front[index]).length;
    assert.ok(changed > 3000 * 0.3, `角度で変わる粒: ${changed}`);
    // どの角度からでも，縁（0）と正面（内側 2・中心 3）の両方が見える
    for (const view of Object.values(FIGURE_VIEWS)) {
      const bands = bandsFrom(view);
      assert.ok(bands.filter((band) => band === 0).length > 200 && bands.filter((band) => band >= 2).length > 100, `区切りの分布: ${JSON.stringify(view)}`);
    }
  });
});


describe('脳の粒の遮蔽', () => {
  it('同じ画面位置では手前だけを残し、別の位置の粒は隠さない', () => {
    const layered = {
      points: new Float32Array([0, 0, 0.5, 0, 0, -0.5, 0.8, 0, -0.5]),
      normals: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]),
      tones: new Float32Array([0.2, 0.2, 0.2]),
    };
    assert.deepEqual([...createSurfaceLook(layered, { x: 0, y: 0 }).occluded], [0, 1, 0]);
    // 反対側から見れば前後も逆転する。
    assert.deepEqual([...createSurfaceLook(layered, { x: 0, y: Math.PI }).occluded], [1, 0, 0]);

    const visibility = createBrainVisibility(layered);
    const buffer = visibility(0, 0);
    assert.deepEqual([...buffer], [0, 1, 0]);
    assert.strictEqual(visibility(0, Math.PI), buffer);
    assert.deepEqual([...buffer], [1, 0, 0]);
    assert.deepEqual([...visibility(Math.PI, 0)], [1, 0, 0]);
    assert.deepEqual([...visibility(0, 2 * Math.PI)], [0, 1, 0]);
  });
});
