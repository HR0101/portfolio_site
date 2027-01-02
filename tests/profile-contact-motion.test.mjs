import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const react = require('react');

// DOM の見た目ではなく，実部品のイベント・購読・タイマーの寿命を検証します．
function componentHarness(file, exportName, mocks = {}) {
  let cursor = 0;
  let pending = [];
  const slots = [];
  const hooks = {
    ...react,
    useState(initial) {
      const index = cursor++;
      slots[index] ??= { value: typeof initial === 'function' ? initial() : initial };
      return [slots[index].value, (value) => {
        slots[index].value = typeof value === 'function' ? value(slots[index].value) : value;
      }];
    },
    useRef(initial) {
      const index = cursor++;
      slots[index] ??= { current: initial };
      return slots[index];
    },
    useEffect(effect, deps) {
      const index = cursor++;
      const previous = slots[index];
      if (previous && deps?.every((value, i) => Object.is(value, previous.deps?.[i]))) return;
      pending.push(() => {
        previous?.cleanup?.();
        slots[index] = { deps, cleanup: effect() };
      });
    },
    useCallback(callback) { return callback; },
  };
  hooks.useLayoutEffect = hooks.useEffect;
  const source = readFileSync(new URL(file, import.meta.url), 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
    fileName: file,
  }).outputText;
  const module = { exports: {} };
  const localRequire = (name) => {
    if (name === 'react') return hooks;
    if (name.endsWith('.css')) return { default: new Proxy({}, { get: (_, key) => key }) };
    if (name in mocks) return mocks[name];
    if (name.startsWith('.')) return new Proxy({}, { get: (_, key) => String(key) });
    return require(name);
  };
  new Function('require', 'module', 'exports', compiled)(localRequire, module, module.exports);
  return {
    render(props = {}) { cursor = 0; return module.exports[exportName](props); },
    flush() { const effects = pending; pending = []; effects.forEach((effect) => effect()); },
    dispose() { slots.forEach((slot) => slot?.cleanup?.()); },
  };
}

function elements(node, predicate) {
  if (Array.isArray(node)) return node.flatMap((child) => elements(child, predicate));
  if (!node?.props) return [];
  return [...(predicate(node) ? [node] : []), ...elements(node.props.children, predicate)];
}
function find(node, predicate) {
  const found = elements(node, predicate)[0];
  assert.ok(found, '対象の要素が存在します');
  return found;
}
function replaceGlobal(t, name, value) {
  const original = Object.getOwnPropertyDescriptor(globalThis, name);
  Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  t.after(() => original ? Object.defineProperty(globalThis, name, original) : delete globalThis[name]);
}

// 作品一覧．絞り込みと開閉を，実データに左右されない小さな一覧で確かめる
function worksHarness(t, isWide) {
  const app = (name, platform) => ({ name, platform, tagline: '', description: '', year: '2026', repositories: [] });
  replaceGlobal(t, 'window', {
    matchMedia: () => ({ matches: isWide, addEventListener() {}, removeEventListener() {} }),
    scrollBy() {},
  });
  replaceGlobal(t, 'document', { getElementById: () => null });
  replaceGlobal(t, 'requestAnimationFrame', () => 0);
  const harness = componentHarness('../src/sections/Works.tsx', 'Works', {
    'next/dynamic': { __esModule: true, default: () => 'dynamic' },
    '../config/site': { siteConfig: { githubUsername: 'test' } },
    '../data/apps': {
      WALL_APPS: [app('IosApp', 'ios'), app('MacApp', 'macos')], OTHER_APPS: [app('BothApp', 'both')],
      PLATFORM_LABELS: {}, OTHER_APPS_PATH: '/apps/others', buildRepositoryUrl: () => '',
    },
    '../data/publicRepos': { PUBLIC_REPOSITORY_NAMES: [] },
    '../data/works': { GAMES_PATH: '/games', ALL_WORKS: [{ id: 'game', name: 'Game', kind: 'game', screenshotAspect: 1 }] },
  });
  t.after(() => harness.dispose());
  let tree = harness.render();
  harness.flush();
  const click = (predicate) => {
    find(tree, predicate).props.onClick({ currentTarget: { getBoundingClientRect: () => ({ top: 0 }) } });
    tree = harness.render();
    harness.flush();
  };
  const ids = (predicate) => elements(tree, (node) => node.type === 'li' && node.props['data-work-id'] && predicate(node)).map((node) => node.props['data-work-id']);
  return {
    filter: (label) => click((node) => node.type === 'button' && node.props.children === label),
    press: (id) => click((node) => node.props.id === `work-row-${id}`),
    showRest: () => click((node) => node.type === 'button' && [].concat(node.props.children).join('').startsWith('ほかの')),
    visible: () => ids((node) => !node.props.hidden),
    opened: () => ids((node) => elements(node, (child) => child.props['aria-expanded'] === true).length > 0),
  };
}

test('作品一覧は，種類で絞り込め，選んでいたものが外れたら先頭を選び直します', (t) => {
  const works = worksHarness(t, true);
  assert.deepEqual(works.visible(), ['iosapp', 'macapp', 'game']);
  assert.deepEqual(works.opened(), ['iosapp']);
  works.filter('Mac');
  assert.deepEqual(works.visible(), ['macapp', 'bothapp']);
  assert.deepEqual(works.opened(), ['macapp']);
  works.press('bothapp');
  // 両方で動くアプリは，iPhone・iPad に切り替えても選んだままになる
  works.filter('iPhone・iPad');
  assert.deepEqual(works.visible(), ['iosapp', 'bothapp']);
  assert.deepEqual(works.opened(), ['bothapp']);
  // 隠れている後半を選んだまま「すべて」へ戻ると，後半も開いておく
  works.filter('すべて');
  assert.deepEqual(works.visible(), ['iosapp', 'macapp', 'game', 'bothapp']);
  works.filter('ゲーム');
  assert.deepEqual(works.visible(), ['game']);
  assert.deepEqual(works.opened(), ['game']);
});

test('作品一覧の続きは，ボタンで開けます', (t) => {
  const works = worksHarness(t, true);
  works.showRest();
  assert.deepEqual(works.visible(), ['iosapp', 'macapp', 'game', 'bothapp']);
});

test('作品一覧の行は，広い画面では開いたままで，狭い画面では同じ行をもう一度押すと閉じます', (t) => {
  const wide = worksHarness(t, true);
  wide.press('iosapp');
  assert.deepEqual(wide.opened(), ['iosapp']);
  const narrow = worksHarness(t, false);
  narrow.press('iosapp');
  assert.deepEqual(narrow.opened(), []);
  narrow.press('macapp');
  assert.deepEqual(narrow.opened(), ['macapp']);
});

test('開発の軌跡は，データの順に，時期・題名・作品名を最初から見せ，長い説明は置きません', (t) => {
  const milestones = ['2025.06', '現在'].map((period) => ({ period, title: `${period} の題名`, description: `${period} の説明`, apps: [`${period} の作品`] }));
  const timeline = componentHarness('../src/components/ScrollTimeline.tsx', 'ScrollTimeline', { '../data/timeline': { TIMELINE_MILESTONES: milestones } });
  t.after(() => timeline.dispose());
  const text = JSON.stringify(timeline.render());
  const expected = milestones.flatMap(({ period, title, apps }) => [period, title, ...apps]);
  const positions = expected.map((value) => text.indexOf(`"${value}"`));
  assert.ok(positions.every((position) => position >= 0), '表示されていない項目があります');
  assert.deepEqual(positions, [...positions].sort((first, second) => first - second));
  assert.ok(!text.includes('の説明'));
});
