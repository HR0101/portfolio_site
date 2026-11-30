// 線の三角錐（正四面体）1 つの，止まった SVG のしるし．自己紹介の立体・章の間の帯と同じ形で，
// 文字の帯の区切り・切手・ターミナルの印など，小さな飾りに使う．色は currentColor（呼び出し側の color）．
// サーバーコンポーネントでも使える（時間で動かさない．動かすときは CSS で回す）
import { projectTetra, TETRA_EDGES } from '../../lib/aboutFigures';

// 既定の向き：自己紹介の粒と同じ，上向きの三角に見える角度（ラジアン）
const DEFAULT_SPIN = 0.785;
const DEFAULT_PITCH = -0.62;
// 線の太さ（viewBox の単位．viewBox は -1〜1 の正方形）
const DEFAULT_STROKE = 0.07;

interface TetraGlyphProps {
  spin?: number;
  pitch?: number;
  strokeWidth?: number;
  className?: string;
}

export function TetraGlyph({ spin = DEFAULT_SPIN, pitch = DEFAULT_PITCH, strokeWidth = DEFAULT_STROKE, className }: TetraGlyphProps) {
  const corners = projectTetra(spin, pitch, []);
  const path = TETRA_EDGES.map(([from, to]) => `M${corners[from * 2].toFixed(3)} ${corners[from * 2 + 1].toFixed(3)}L${corners[to * 2].toFixed(3)} ${corners[to * 2 + 1].toFixed(3)}`).join('');
  return (
    <svg className={className} viewBox="-1.1 -1.1 2.2 2.2" aria-hidden="true" focusable="false">
      <path d={path} fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
