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
