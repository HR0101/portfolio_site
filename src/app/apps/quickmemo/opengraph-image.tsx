import { ImageResponse } from 'next/og';

// QuickMemo 専用の共有カード（Next.js のファイル規約に従う）
export const alt = 'QuickMemo — A memo for every terminal tab.';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

// 内容がリクエストに依存しないため，ビルド時に画像として書き出す
export const dynamic = 'force-static';

const LIGHTS = ['#ff5f57', '#febc2e', '#28c840'];
const PAPER = '#fff3a8';
const INK = '#245a9c';
const RULE = 'rgba(58, 51, 32, 0.2)';
const RULE_TOPS = [84, 158, 232];

// 共有カードは日本語フォントを埋め込めないため，表記はすべて欧文でそろえる
export default function QuickMemoOpenGraphImage() {
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', background: '#12171f', position: 'relative' }}>
        <div style={{ display: 'flex', alignItems: 'center', height: 84, padding: '0 40px', background: '#232b36' }}>
          {LIGHTS.map((color) => (
            <div key={color} style={{ width: 24, height: 24, marginRight: 16, borderRadius: 12, background: color }} />
          ))}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', padding: '96px 72px', maxWidth: 780 }}>
          <div style={{ display: 'flex', fontSize: 112, fontWeight: 800, color: '#ffffff', letterSpacing: -4 }}>QuickMemo</div>
          <div style={{ display: 'flex', marginTop: 20, fontSize: 42, color: '#d5dce5', lineHeight: 1.35 }}>A memo for every terminal tab.</div>
          <div style={{ display: 'flex', marginTop: 36, fontSize: 26, color: '#a9b3c1' }}>For Claude Code, Codex CLI and Antigravity CLI</div>
        </div>
        <div style={{ position: 'absolute', right: 76, top: 214, width: 330, height: 306, display: 'flex', alignItems: 'center', justifyContent: 'center', background: PAPER, transform: 'rotate(-4deg)' }}>
          {RULE_TOPS.map((top) => (
            <div key={top} style={{ position: 'absolute', left: 0, right: 0, top, height: 3, background: RULE }} />
          ))}
          <div style={{ display: 'flex', fontSize: 190, fontWeight: 800, color: INK, letterSpacing: -4 }}>!m</div>
        </div>
      </div>
    ),
    size,
  );
}
