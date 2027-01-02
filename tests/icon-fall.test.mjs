import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import ts from 'typescript';

// 名前の周りのアイコンが，スクロールで下の部品へ落ちて着地する動きの計算
const source = await readFile(new URL('../src/lib/iconFall.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const { isIconLanded, getFallStartY, createFall, getFallPose } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);

const at = (landingTop, { scrollY = 800, viewportHeight = 900, homeY = -600, wasLanded = false } = {}) => isIconLanded({ scrollY, viewportHeight, landingTop, homeY, wasLanded });

test('ページの先頭では，着地先が見えていても，名前の周りにある', () => {
  assert.equal(at(300, { scrollY: 0, viewportHeight: 1400 }), false);
  assert.equal(at(300, { scrollY: 0, viewportHeight: 1400, wasLanded: true }), false);
});

test('着地先が画面に十分入ってから落ち，画面の下へ十分に離れるまでは着地したままでいる', () => {
  assert.equal(at(820), false);
  assert.equal(at(740), true);
  assert.equal(at(850, { wasLanded: true }), true);
  assert.equal(at(1100, { wasLanded: true }), true);
  assert.equal(at(1300, { wasLanded: true }), false);
  // 通り過ぎた着地先では，着地したまま
  assert.equal(at(-5000), true);
});

test('名前の周りが見えている間は，着地先が画面のすぐ下にあるうちから落ち，スクロールを戻しても震えない', () => {
  assert.equal(at(1100, { scrollY: 60, homeY: 100 }), true);
  assert.equal(at(1100, { homeY: -20 }), false);
  assert.equal(at(1300, { scrollY: 60, homeY: 100 }), false);
  // 落ちる高さにある着地先は，必ず，戻る高さより上にある
  for (const landingTop of [700, 774, 1000, 1170]) assert.equal(at(landingTop, { homeY: 100, wasLanded: true }), true);
});

test('名前の周りが見えていればそこから，見えていなければ画面のすぐ上の外から落ちる', () => {
  assert.equal(getFallStartY(120, 44), 120);
  assert.equal(getFallStartY(-2000, 44), -44);
});

const FROM_Y = -600;
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-6, `${actual} と ${expected}`);

test('落ちるほど速くなり，小さく弾んで，着地先にまっすぐ止まる', () => {
  const fall = createFall(600);
  assert.ok(fall.totalSeconds > .5 && fall.totalSeconds < 1.2);
  assert.deepEqual(getFallPose(fall, 0, FROM_Y, 10), { y: FROM_Y, rotate: 10 });
  assert.deepEqual(getFallPose(fall, fall.totalSeconds, FROM_Y, 10), { y: 0, rotate: 0 });
  const heights = Array.from({ length: 11 }, (_, step) => getFallPose(fall, fall.fallSeconds * step / 10 * .9999, FROM_Y, 10).y);
  const speeds = heights.slice(1).map((y, index) => y - heights[index]);
  speeds.reduce((previous, speed) => { assert.ok(speed > previous); return speed; });
  const bounces = Array.from({ length: 101 }, (_, step) => getFallPose(fall, fall.fallSeconds + (fall.totalSeconds - fall.fallSeconds) * step / 100, FROM_Y, 10).y);
  // 着地先の面より下へは沈まず，弾む高さは小さい
  assert.ok(bounces.every(y => y <= 1e-6));
  assert.ok(Math.min(...bounces) < -4 && Math.min(...bounces) >= -20);
});

test('落ち始める前は元の位置で待ち，触れる瞬間と弾みの境目で位置が飛ばない', () => {
  const fall = createFall(600);
  assert.deepEqual(getFallPose(fall, -.2, FROM_Y, 10), { y: FROM_Y, rotate: 10 });
  for (const seconds of [fall.fallSeconds, fall.fallSeconds + fall.bounces[0].seconds, fall.totalSeconds]) {
    for (const key of ['y', 'rotate']) {
      const before = getFallPose(fall, seconds - 1e-9, FROM_Y, 10)[key];
      assert.ok(Math.abs(before - getFallPose(fall, seconds, FROM_Y, 10)[key]) < 1e-3);
    }
  }
});

test('スクロールを続けて着地先が近づいても，画面の上端から落ちて見え，上へは戻らない', () => {
  const fall = createFall(744);
  // 着地先が毎秒 800px で上へ流れる．画面の中での高さ＝着地先＋着地先から見た位置
  const visible = Array.from({ length: 21 }, (_, step) => {
    const seconds = fall.fallSeconds * step / 20 * .9999;
    const landing = 700 - 800 * seconds;
    return landing + getFallPose(fall, seconds, -44 - landing, 0).y;
  });
  close(visible[0], -44);
  assert.ok(visible[10] > 40, '半分の時間で，もう画面の中に見えている');
  // 着地先のほうが落ち始めの位置より上へ過ぎたときは，その場に着く
  assert.ok(Math.abs(getFallPose(fall, 0, 30, 0).y) === 0);
});

test('落ちる高さがないときも，止まった状態を返す', () => {
  const fall = createFall(0);
  assert.equal(fall.totalSeconds, 0);
  assert.deepEqual(getFallPose(fall, 0, 0, 5), { y: 0, rotate: 0 });
});
