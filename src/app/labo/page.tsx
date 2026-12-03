import type { Metadata } from 'next';
import { BlackHoleLabo } from './BlackHoleLabo';

export const metadata: Metadata = {
  title: 'Labo — Schwarzschild ASCII Black Hole',
  description: 'シュヴァルツシルト時空の光線湾曲とドップラー増光をリアルタイムに ASCII 描画する実験ページ。',
  alternates: { canonical: '/labo/' },
  robots: { index: false, follow: false },
};

export default function LaboPage() {
  return <BlackHoleLabo />;
}
