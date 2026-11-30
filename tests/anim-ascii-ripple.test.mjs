// obsidian-prism 風 ASCII マトリックス（src/lib/animations/asciiRipple.ts）の純粋計算の単体テスト
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

const source = await readFile(new URL('../src/lib/animations/asciiRipple.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext },
}).outputText;

const {
  ASCII_ACCENT_ORDER,
  ASCII_AURA_FADE_MS,
  ASCII_AURA_HOLD_MS,
  ASCII_BREATH_PERIOD_SEC,
  ASCII_CALM_MIN_FACTOR,
  ASCII_DIGITS,
  ASCII_EDGE_CALM_MARGIN,
  ASCII_GLYPHS,
  ASCII_GLYPH_COUNT,
  ASCII_THEME_ORDER,
  ASCII_WAVE_SLEEP_EPSILON,
  computeNebulaLobes,
  computeSkimmerImpulses,
  createWaveField,
  evaluateBreath,
  evaluateCalmFactor,
  evaluateCloudDensity,
  evaluateNebulae,
  evaluatePatchMask,
  getAsciiAccentColors,
  getAsciiTheme,
  getAuraOpacity,
  hexToRgb01,
  injectSkimmerRipple,
  injectWaveRipple,
  isAsciiRippleAsleep,
  packGlyphCellsRGBA,
  pickAsciiGlyphIndex,
  samplePrismColor,
  sampleWaveField,
  stepWaveField,
} = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);

describe('obsidian-prism 風 ASCII マトリックス（asciiRipple）', () => {
  it('62 文字セットは数字 0-9（約 30%）と英字 a-zA-Z（約 70%）から決定論的に選ばれる', () => {
    assert.equal(ASCII_GLYPH_COUNT, 62);
    assert.equal(ASCII_GLYPHS.length, 62);
    assert.equal(ASCII_DIGITS.length, 10);

    let digitCount = 0;
    const total = 1200;
    for (let r = 0; r < 30; r += 1) {
      for (let c = 0; c < 40; c += 1) {
        const idxA = pickAsciiGlyphIndex(c, r, 1.25);
        const idxB = pickAsciiGlyphIndex(c, r, 1.25);
        assert.equal(idxA, idxB, '同じ入力から同じ文字が出ること');
        assert.ok(idxA >= 0 && idxA < ASCII_GLYPH_COUNT);
        if (idxA < 10) digitCount += 1;
      }
    }
    const digitRatio = digitCount / total;
    assert.ok(digitRatio > 0.22 && digitRatio < 0.38, `数字出現率が約 30% であること: ${digitRatio}`);
  });

  it('雲・斑点・10.5 秒呼吸・3 つの浮遊ネビュラ軌道が有限値で周期変化する', () => {
    const c1 = evaluateCloudDensity(120, 240, 0);
    const c2 = evaluateCloudDensity(120, 240, 12);
    assert.ok(Number.isFinite(c1) && c1 >= 0.22 && c1 <= 1);
    assert.ok(Number.isFinite(c2) && c2 >= 0.22 && c2 <= 1);
    assert.notEqual(c1, c2);

    const patch = evaluatePatchMask(180, 90);
    assert.ok(Number.isFinite(patch) && patch >= 0.3 && patch <= 1);

    const b0 = evaluateBreath(5, 8, 0);
    const bHalf = evaluateBreath(5, 8, ASCII_BREATH_PERIOD_SEC / 2);
    const bFull = evaluateBreath(5, 8, ASCII_BREATH_PERIOD_SEC);
    assert.ok(b0 >= 0 && b0 <= 1);
    assert.ok(Math.abs(b0 - bFull) < 1e-6, '10.5 秒周期で元に戻ること');
    assert.ok(Math.abs(b0 + bHalf - 1) < 1e-6, '半周期で反転すること');

    const lobes = computeNebulaLobes(3.7, 1280, 720, false);
    assert.equal(lobes.length, 3);
    for (const lb of lobes) {
      assert.ok(Number.isFinite(lb.x) && Number.isFinite(lb.y));
      assert.ok(lb.radius > 200 && lb.strength >= 0.04 && lb.strength <= 1);
      assert.ok(lb.hue >= 0 && lb.hue < 1);
    }

    const neb = evaluateNebulae(0.45, 0.52, 3.7);
    assert.ok(Number.isFinite(neb.boost) && neb.boost >= 0 && neb.boost <= 1);
    assert.ok(Number.isFinite(neb.phase) && neb.phase >= 0 && neb.phase <= 1);
  });

  it('Calm Zone は画面端 5% と保護矩形の内側・周囲を減衰させ，離れた場所は 1 を保つ', () => {
    const rects = [{ x: 0.3, y: 0.35, width: 0.4, height: 0.25 }];
    const inside = evaluateCalmFactor(0.5, 0.45, rects);
    const edge = evaluateCalmFactor(ASCII_EDGE_CALM_MARGIN * 0.2, 0.5, rects);
    const clear = evaluateCalmFactor(0.15, 0.15, rects);

    assert.equal(inside, ASCII_CALM_MIN_FACTOR);
    assert.ok(edge < 0.7, `端 5% 以内は減衰すること: ${edge}`);
    assert.equal(clear, 1);
  });

  it('振動波源は近傍高速→遠方減速で伝播し，残光と 3 帯プリズムを RGBA8 にパックして最終的に休眠へ収束する', () => {
    const field = createWaveField(1280, 720);
    assert.ok(field.cols >= 180 && field.rows >= 45);
    injectWaveRipple(field, 0.5, 0.5, 1.2, 1.0);
    assert.equal(field.sources.length, 1);

    // 近傍の伝播速度は遠方より十分速いこと
    const centerIdx = Math.round(0.5 * (field.rows - 1)) * field.cols + Math.round(0.5 * (field.cols - 1));
    const cornerIdx = 0;
    assert.ok(field.speedSq[centerIdx] > field.speedSq[cornerIdx] * 10);

    for (let i = 0; i < 10; i += 1) {
      stepWaveField(field, 1 / 60);
    }
    const nearSample = sampleWaveField(field, 0.53, 0.5);
    assert.ok(Math.abs(nearSample.height) > 0.02 || Math.hypot(nearSample.gradX, nearSample.gradY) > 0.001);

    const packed = packGlyphCellsRGBA(
      field,
      1.5,
      {
        baseAlpha: 0.13,
        baseOpacityScale: 1,
        idleMode: 'ambient',
        changeRate: 2,
        calmEnabled: false,
        calmRects: [],
        waveStrength: 1,
      },
      new Uint8Array(field.cols * field.rows * 4),
    );
    assert.equal(packed.length, field.cols * field.rows * 4);
    let hasPrismCell = false;
    for (let i = 0; i < field.cols * field.rows; i += 1) {
      const glyphIdx = packed[i * 4];
      assert.ok(glyphIdx < ASCII_GLYPH_COUNT);
      if (packed[i * 4 + 3] >= 32) hasPrismCell = true;
    }
    assert.ok(hasPrismCell, '波の勾配・波頭から 3 帯プリズムセルが生成されること');

    let energy = field.energy;
    for (let i = 0; i < 650; i += 1) {
      energy = stepWaveField(field, 1 / 60);
    }
    assert.ok(energy < ASCII_WAVE_SLEEP_EPSILON, `十分時間後に波紋と残光が収束すること: ${energy}`);
  });

  it('Skimmer は遅い移動を無視し，高速移動で線分上の小波紋列を生成して波動へ注入できる', () => {
    const slow = computeSkimmerImpulses({ x: 100, y: 100 }, { x: 102, y: 101 }, 1280, 720, 1 / 60);
    assert.equal(slow.length, 0);

    const fast = computeSkimmerImpulses({ x: 100, y: 100 }, { x: 260, y: 160 }, 1280, 720, 1 / 60);
    assert.ok(fast.length >= 2 && fast.length <= 5);

    const field = createWaveField(1280, 720);
    for (const imp of fast) {
      assert.ok(imp.nx >= 0 && imp.nx <= 1 && imp.ny >= 0 && imp.ny <= 1);
      assert.ok(imp.speedNorm > 0 && imp.speedNorm <= 1);
      injectSkimmerRipple(field, imp.nx, imp.ny, imp.speedNorm);
    }
    assert.ok(field.sources.length >= 1 && field.energy > 0);
  });

  it('オーラは 750ms 維持ののち 1200ms で 0 へ減衰し，Wake Only モードで休眠判定が true になる', () => {
    assert.equal(getAuraOpacity(1000, 1000), 1);
    assert.equal(getAuraOpacity(1000 + ASCII_AURA_HOLD_MS, 1000), 1);
    const fadeMid = getAuraOpacity(1000 + (ASCII_AURA_HOLD_MS + ASCII_AURA_FADE_MS) / 2, 1000);
    assert.ok(fadeMid > 0.4 && fadeMid < 0.6, `フェード中間で 0.5 付近になること: ${fadeMid}`);
    assert.equal(getAuraOpacity(1000 + ASCII_AURA_FADE_MS, 1000), 0);

    assert.equal(
      isAsciiRippleAsleep({ idleMode: 'wake-only', waveEnergy: 0.001, auraOpacity: 0, reducedMotion: false }),
      true,
    );
    assert.equal(
      isAsciiRippleAsleep({ idleMode: 'wake-only', waveEnergy: 0.2, auraOpacity: 0, reducedMotion: false }),
      false,
    );
    assert.equal(
      isAsciiRippleAsleep({ idleMode: 'ambient', waveEnergy: 0, auraOpacity: 0, reducedMotion: false }),
      false,
    );
    assert.equal(
      isAsciiRippleAsleep({ idleMode: 'ambient', waveEnergy: 0.5, auraOpacity: 1, reducedMotion: true }),
      true,
    );
  });

  it('全 6 テーマと全 6 プリズムアクセントは有効な RGB(0..1) を返し，world はサイトのパレットと一致する', () => {
    assert.equal(ASCII_THEME_ORDER.length, 6);
    assert.equal(ASCII_ACCENT_ORDER.length, 6);

    for (const themeId of ASCII_THEME_ORDER) {
      const theme = getAsciiTheme(themeId);
      assert.equal(theme.id, themeId);
      for (const hex of [theme.bgHex, theme.baseHex, theme.highlightHex]) {
        const rgb = hexToRgb01(hex);
        for (const ch of rgb) assert.ok(ch >= 0 && ch <= 1);
      }
    }

    assert.deepEqual(getAsciiAccentColors('world', true), ['#ffb829', '#9b6bff', '#24d4ac', '#6db2ff']);
    assert.deepEqual(getAsciiAccentColors('world', false), ['#a85d00', '#6938d8', '#0b8468', '#1466d6']);

    for (const accentId of ASCII_ACCENT_ORDER) {
      for (const isDark of [true, false]) {
        const c0 = samplePrismColor(accentId, isDark, 0.25);
        const c1 = samplePrismColor(accentId, isDark, 1.25);
        for (let i = 0; i < 3; i += 1) {
          assert.ok(c0[i] >= 0 && c0[i] <= 1);
          assert.ok(Math.abs(c0[i] - c1[i]) < 1e-6);
        }
      }
    }
  });
});
