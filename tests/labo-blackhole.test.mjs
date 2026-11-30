// Schwarzschild ASCII ブラックホール（src/lib/laboBlackHole.ts）の純粋計算の単体テスト
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

const source = await readFile(new URL('../src/lib/laboBlackHole.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext },
}).outputText;

const {
  ASCII_RAMP,
  COLOR_STEPS,
  DEFAULT_BH_PARAMS,
  RAY_STRIDE,
  RING_GLYPHS,
  buildColorRamp,
  clampBlackHoleParams,
  createRayCache,
  evaluateBlackHoleGrid,
  getGridDimensions,
} = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);

describe('Schwarzschild ASCII ブラックホール（laboBlackHole）', () => {
  it('画面中央の光線は事象の地平面に捕捉され，真黒（glyph=0）になる', () => {
    const cols = 61;
    const rows = 35;
    const cache = createRayCache(
      cols,
      rows,
      16 / 9,
      DEFAULT_BH_PARAMS.inclination,
      DEFAULT_BH_PARAMS.roll,
      DEFAULT_BH_PARAMS.zoom,
    );
    const centerIdx = Math.floor(rows / 2) * cols + Math.floor(cols / 2);
    assert.equal(cache.data[centerIdx * RAY_STRIDE + 9], 1);

    const glyphs = new Uint8Array(cols * rows);
    const colors = new Uint8Array(cols * rows);
    evaluateBlackHoleGrid(cache, 1.5, DEFAULT_BH_PARAMS.spin, DEFAULT_BH_PARAMS.doppler, glyphs, colors);
    assert.equal(glyphs[centerIdx], 0);
    assert.equal(colors[centerIdx], 0);
  });

  it('既定の傾斜角では降着円盤の直接像（r1）と重力レンズ背面像（r2）の両方を得られ，すべて有限値になる', () => {
    const cols = 72;
    const rows = 40;
    const cache = createRayCache(
      cols,
      rows,
      1.6,
      DEFAULT_BH_PARAMS.inclination,
      0,
      DEFAULT_BH_PARAMS.zoom,
    );

    let r1Hits = 0;
    let r2Hits = 0;
    for (let i = 0; i < cols * rows; i += 1) {
      const base = i * RAY_STRIDE;
      for (let k = 0; k < RAY_STRIDE; k += 1) {
        assert.ok(Number.isFinite(cache.data[base + k]), `cell ${i} offset ${k} should be finite`);
      }
      if (cache.data[base] > 0) r1Hits += 1;
      if (cache.data[base + 3] > 0) r2Hits += 1;
    }

    assert.ok(r1Hits > 150, `直接像の交差数が十分であること: ${r1Hits}`);
    assert.ok(r2Hits > 40, `重力レンズ背面像の交差数が存在すること: ${r2Hits}`);

    const glyphs = new Uint8Array(cols * rows);
    const colors = new Uint8Array(cols * rows);
    const metrics = evaluateBlackHoleGrid(cache, 0, DEFAULT_BH_PARAMS.spin, DEFAULT_BH_PARAMS.doppler, glyphs, colors);
    assert.ok(metrics.activeCells > 200, `描画セル数: ${metrics.activeCells}`);
    assert.ok(metrics.peakHeat > 0.4, `最高輝度: ${metrics.peakHeat}`);
  });

  it('相対論的ドップラー増光で左右の輝度差が生じ，doppler=0 では左右対称に近くなる', () => {
    const cols = 81;
    const rows = 41;
    const cache = createRayCache(cols, rows, 1.6, 0.24, 0, DEFAULT_BH_PARAMS.zoom);
    const glyphsOn = new Uint8Array(cols * rows);
    const colorsOn = new Uint8Array(cols * rows);
    const glyphsOff = new Uint8Array(cols * rows);
    const colorsOff = new Uint8Array(cols * rows);

    evaluateBlackHoleGrid(cache, 0, 1, 0.85, glyphsOn, colorsOn);
    evaluateBlackHoleGrid(cache, 0, 1, 0, glyphsOff, colorsOff);

    const sumSides = (glyphs) => {
      let left = 0;
      let right = 0;
      const midCol = Math.floor(cols / 2);
      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          const g = glyphs[r * cols + c];
          const val = g >= ASCII_RAMP.length ? 8 : g;
          if (c < midCol) left += val;
          else if (c > midCol) right += val;
        }
      }
      return { left, right };
    };

    const asym = sumSides(glyphsOn);
    const sym = sumSides(glyphsOff);
    assert.ok(Math.abs(asym.right - asym.left) > 250, `doppler=0.85 で明確な左右差 (${asym.left} vs ${asym.right})`);
    assert.ok(asym.right > asym.left, `接近側が暗い側より明るい (${asym.left} vs ${asym.right})`);
    assert.ok(
      Math.abs(sym.right - sym.left) < Math.abs(asym.right - asym.left) * 0.35,
      `doppler=0 では対称に近づく (${sym.left} vs ${sym.right})`,
    );
  });

  it('時間の進行でプラズマ模様が決定論的に回転し，同時刻の再計算は一致する', () => {
    const cols = 64;
    const rows = 36;
    const cache = createRayCache(cols, rows, 1.6, DEFAULT_BH_PARAMS.inclination, DEFAULT_BH_PARAMS.roll, DEFAULT_BH_PARAMS.zoom);
    const gA = new Uint8Array(cols * rows);
    const cA = new Uint8Array(cols * rows);
    const gB = new Uint8Array(cols * rows);
    const cB = new Uint8Array(cols * rows);
    const gRepeat = new Uint8Array(cols * rows);
    const cRepeat = new Uint8Array(cols * rows);

    evaluateBlackHoleGrid(cache, 0, 1, 0.85, gA, cA);
    evaluateBlackHoleGrid(cache, 2.5, 1, 0.85, gB, cB);
    evaluateBlackHoleGrid(cache, 0, 1, 0.85, gRepeat, cRepeat);

    assert.deepEqual(gA, gRepeat);
    assert.deepEqual(cA, cRepeat);

    let diffCount = 0;
    const maxIdx = ASCII_RAMP.length + RING_GLYPHS.length;
    for (let i = 0; i < gA.length; i += 1) {
      assert.ok(gA[i] < maxIdx && cA[i] < COLOR_STEPS);
      if (gA[i] !== gB[i] || cA[i] !== cB[i]) diffCount += 1;
    }
    assert.ok(diffCount > 80, `時間変化で文字・色が十分に変化すること: ${diffCount}`);
  });

  it('パレット・パラメータクランプ・グリッド寸法が極端値や NaN でも安全に動作する', () => {
    for (const id of ['thermal', 'relativistic', 'monochrome']) {
      const ramp = buildColorRamp(id, 24);
      assert.equal(ramp.length, 24);
      for (const hex of ramp) assert.match(hex, /^#[0-9a-f]{6}$/);
    }

    const clamped = clampBlackHoleParams({ inclination: 99, roll: -99, spin: Number.NaN, doppler: 5, zoom: 1 });
    assert.equal(clamped.inclination, 1.42);
    assert.equal(clamped.roll, -0.85);
    assert.equal(clamped.spin, DEFAULT_BH_PARAMS.spin);
    assert.equal(clamped.doppler, 1);
    assert.equal(clamped.zoom, 8.5);

    assert.deepEqual(getGridDimensions(0, 900), { cols: 0, rows: 0, cellW: 0, cellH: 0 });
    assert.deepEqual(getGridDimensions(Number.NaN, 900), { cols: 0, rows: 0, cellW: 0, cellH: 0 });
    const desktop = getGridDimensions(1440, 900);
    assert.ok(desktop.cols >= 220 && desktop.cols <= 300 && desktop.rows >= 90 && desktop.rows <= 124);
    assert.ok(desktop.cellW > 0 && desktop.cellH > 0);
    const mobile = getGridDimensions(390, 844);
    assert.ok(mobile.cols >= 80 && mobile.cols <= 120 && mobile.rows >= 100 && mobile.rows <= 124);
  });
});
