// 世界の色（src/lib/world/palette.ts）のテスト
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

// TypeScript の実装を，その場で JavaScript にして読み込む（ほかの単体テストと同じやり方）
async function load(path) {
  const source = await readFile(new URL(path, import.meta.url), 'utf8');
  const compiled = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext } }).outputText;
  return import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);
}
const palette = await load('../src/lib/world/palette.ts');

describe('世界の色', () => {
  it('テーマごとに，基本の色と 4 つの章の色がある', () => {
    for (const theme of ['light', 'dark']) {
      const look = palette.getWorldLook(theme);
      assert.match(look.ink, /^#[0-9a-f]{6}$/i);
      assert.equal(look.accents.length, 4);
    }
    assert.equal(palette.getWorldLook(undefined), palette.WORLD_LOOKS.light);
    assert.equal(palette.getWorldAccent('dark', 'trust'), palette.WORLD_LOOKS.dark.accents[3]);
  });

  it('濃さを付けた色は rgb() の表記になり，範囲外の濃さは丸める', () => {
    assert.equal(palette.withAlpha('#ff0080', 0.5), 'rgb(255 0 128 / 0.5)');
    assert.equal(palette.withAlpha('#ff0080', 2), 'rgb(255 0 128 / 1)');
    assert.equal(palette.withAlpha('red', 0.5), 'red');
  });
});

describe('世界の時刻と雨量（worldClock）', async () => {
  const timeOfDaySource = await readFile(new URL('../src/lib/world/timeOfDay.ts', import.meta.url), 'utf8');
  const timeOfDayJs = ts.transpileModule(timeOfDaySource, {
    compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext },
  }).outputText;
  const timeOfDayUrl = `data:text/javascript;base64,${Buffer.from(timeOfDayJs).toString('base64')}`;

  const clockSource = (await readFile(new URL('../src/lib/world/worldClock.ts', import.meta.url), 'utf8'))
    .replace("from './timeOfDay';", `from '${timeOfDayUrl}';`);
  const clockJs = ts.transpileModule(clockSource, {
    compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext },
  }).outputText;
  const worldClock = await import(`data:text/javascript;base64,${Buffer.from(clockJs).toString('base64')}`);

  it('setWorldTimeTrial は指定時間帯へ遷移し，null でリアルタイムへ戻る', () => {
    let notified = 0;
    const unsubscribe = worldClock.subscribeWorldTime(() => { notified += 1; });

    worldClock.setWorldTimeTrial('dusk');
    assert.equal(worldClock.getWorldTime().trialBand, 'dusk');
    assert.equal(worldClock.getWorldTime().clockText, '17:30');
    assert.equal(notified, 1);

    worldClock.setWorldTimeTrial(null);
    assert.equal(worldClock.getWorldTime().trialBand, null);
    assert.equal(notified, 2);

    unsubscribe();
  });

  it('setWorldWeather は雨上がりの静止（splash=0）〜本降り（rain>2）を切り替えて購読者へ通知する', () => {
    let weatherNotifications = 0;
    const unsubscribe = worldClock.subscribeWorldWeather(() => { weatherNotifications += 1; });

    assert.equal(worldClock.getWorldWeather(), 'drizzle');
    assert.equal(worldClock.WORLD_WEATHER_SPLASH_SCALE.clear, 0);
    assert.ok(worldClock.WORLD_WEATHER_RAIN_SCALE.rain > 2);

    worldClock.setWorldWeather('rain');
    assert.equal(worldClock.getWorldWeather(), 'rain');
    assert.equal(weatherNotifications, 1);

    // 同じ状態の再指定では無駄に通知しない
    worldClock.setWorldWeather('rain');
    assert.equal(weatherNotifications, 1);

    worldClock.setWorldWeather('clear');
    assert.equal(worldClock.getWorldWeather(), 'clear');
    assert.equal(weatherNotifications, 2);

    worldClock.setWorldWeather('drizzle');
    unsubscribe();
  });
});
