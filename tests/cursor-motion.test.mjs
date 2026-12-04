// ポインタ追従の縁光計算（src/lib/cursorMotion.ts）の単体テスト
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import ts from 'typescript';

async function loadCursorMotion() {
  const attractionSource = await readFile(new URL('../src/lib/cursorAttraction.ts', import.meta.url), 'utf8');
  const attractionJs = ts.transpileModule(attractionSource, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const attractionUrl = `data:text/javascript;base64,${Buffer.from(attractionJs).toString('base64')}`;

  const motionSource = await readFile(new URL('../src/lib/cursorMotion.ts', import.meta.url), 'utf8');
  const motionJs = ts.transpileModule(motionSource, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText.replace("'./cursorAttraction'", JSON.stringify(attractionUrl));

  return import(`data:text/javascript;base64,${Buffer.from(motionJs).toString('base64')}`);
}

const {
  GLASS_SELECTOR,
  collectGlassChain,
  moveGlassLight,
  releaseGlassLight,
} = await loadCursorMotion();

function createMockGlassElement(matches, parentElement = null, rect = { left: 100, top: 200, width: 400, height: 200 }) {
  const styleMap = new Map();
  const element = {
    matches,
    parentElement,
    dataset: {},
    style: {
      setProperty(key, value) { styleMap.set(key, String(value)); },
      removeProperty(key) { styleMap.delete(key); },
      getPropertyValue(key) { return styleMap.get(key) ?? ''; },
    },
    getBoundingClientRect() {
      return rect;
    },
    closest(selector) {
      assert.equal(selector, GLASS_SELECTOR);
      let cursor = this;
      while (cursor) {
        if (cursor.matches) return cursor;
        cursor = cursor.parentElement;
      }
      return null;
    },
  };
  return element;
}

test('collectGlassChain は入れ子の .glass から親の .glass-dense まで祖先順に収集する', () => {
  const section = createMockGlassElement(false, null);
  const outerCard = createMockGlassElement(true, section);
  const body = createMockGlassElement(false, outerCard);
  const innerButton = createMockGlassElement(true, body);
  const icon = createMockGlassElement(false, innerButton);

  assert.deepEqual(collectGlassChain(icon), [innerButton, outerCard]);
  assert.deepEqual(collectGlassChain(outerCard), [outerCard]);
  assert.deepEqual(collectGlassChain(section), []);
  assert.deepEqual(collectGlassChain(null), []);
});

test('moveGlassLight と releaseGlassLight は % 座標・px 座標・data-glass-lit を書き戻す', () => {
  const card = createMockGlassElement(true, null, { left: 100, top: 50, width: 200, height: 100 });

  moveGlassLight(card, 150, 75);
  assert.equal(card.style.getPropertyValue('--glass-x'), '25.0%');
  assert.equal(card.style.getPropertyValue('--glass-y'), '25.0%');
  assert.equal(card.style.getPropertyValue('--glass-px'), '50.0px');
  assert.equal(card.style.getPropertyValue('--glass-py'), '25.0px');
  assert.equal(card.dataset.glassLit, 'true');

  releaseGlassLight(card);
  assert.equal(card.style.getPropertyValue('--glass-x'), '');
  assert.equal(card.style.getPropertyValue('--glass-y'), '');
  assert.equal(card.style.getPropertyValue('--glass-px'), '');
  assert.equal(card.style.getPropertyValue('--glass-py'), '');
  assert.equal('glassLit' in card.dataset, false);
});

test('moveGlassLight は寸法 0 の要素や null を安全に無視する', () => {
  const zeroBox = createMockGlassElement(true, null, { left: 0, top: 0, width: 0, height: 100 });
  moveGlassLight(zeroBox, 10, 10);
  assert.equal(zeroBox.style.getPropertyValue('--glass-px'), '');
  assert.equal('glassLit' in zeroBox.dataset, false);

  assert.doesNotThrow(() => moveGlassLight(null, 10, 10));
  assert.doesNotThrow(() => releaseGlassLight(null));
});
