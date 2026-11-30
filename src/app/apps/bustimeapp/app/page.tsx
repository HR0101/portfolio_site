import type { Metadata, Viewport } from 'next';
import { BusTimeWebApp } from './BusTimeWebApp';

const title = 'BusTimeApp — Web版アプリ';
const description =
  '時刻や天気に連動するドット絵の海辺の背景、全5経路・115便の時刻表、残り時間カウントダウン、通知・Live Activity・ウィジェットをブラウザ上でそのまま体験できるBusTimeApp完全版。';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#3b8ce2' },
    { media: '(prefers-color-scheme: dark)', color: '#11162c' },
  ],
  colorScheme: 'light dark',
};

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: '/apps/bustimeapp/app/' },
  openGraph: {
    title,
    description,
    url: '/apps/bustimeapp/app/',
    type: 'website',
    images: [
      {
        url: '/projects/bustimeapp-background-cycle.png',
        width: 1600,
        height: 900,
        alt: 'BusTimeAppの時刻連動ドット絵背景とバス時刻表アプリ画面',
      },
    ],
  },
};

export default function BusTimeWebAppPage() {
  return <BusTimeWebApp />;
}
