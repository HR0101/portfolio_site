import type { CSSProperties, ReactNode } from 'react';
import { ImageResponse } from 'next/og';

// EkiHub 専用の共有カード（Next.js のファイル規約に従う）
export const alt = 'EkiHub — Find the station that is fair for everyone.';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

// 内容がリクエストに依存しないため，ビルド時に画像として書き出す
export const dynamic = 'force-static';

// 紹介ページ（product.module.css）と同じ，EkiHub の公開テーマ VIOLET / SOFT POP の配色
const COLORS = {
  page: '#ede9f5',
  surface: '#ffffff',
  ink: '#29223a',
  muted: '#60526f',
  accent: '#7350b5',
  wash: '#e1d0f3',
  washLight: '#f1e9fb',
  dot: '#d8c4f1',
};

// 題名の文字の重なり（奥から順）と，太さを足す縁の幅
const TITLE_LAYERS = [
  { color: COLORS.ink, offset: 8 },
  { color: COLORS.surface, offset: 4 },
  { color: COLORS.accent, offset: 0 },
];
const TITLE_STROKE = 4;

// 白い面のドット柄（20px 間隔．カード全体を覆う大きさの SVG）
const DOT_PATTERN = `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size.width}" height="${size.height}"><defs><pattern id="d" width="20" height="20" patternUnits="userSpaceOnUse"><circle cx="10" cy="10" r="1.8" fill="${COLORS.dot}"/></pattern></defs><rect width="100%" height="100%" fill="url(#d)"/></svg>`,
)}")`;

// 中心へ集まる4人の駅（カード右側の図）
const MEMBERS = [
  { x: 52, y: 62 },
  { x: 318, y: 48 },
  { x: 330, y: 312 },
  { x: 66, y: 324 },
];
const CENTER = { x: 190, y: 186 };
const STATION_SIZE = 40;

interface PopPanelProps {
  // 影をずらす幅（px）
  depth: number;
  // 角丸（左上・右上・右下・左下）
  radii: readonly [number, number, number, number];
  borderWidth: number;
  // 外側の枠（並べ方・傾き）と，中の面（色・余白）の見た目
  outerStyle?: CSSProperties;
  style: CSSProperties;
  children: ReactNode;
}

// 濃い輪郭線と，ぼかさずにずらした影の面．
// border と boxShadow では，角の丸みに面の色がにじんで細い線が出る．
// そのため，影・輪郭線・中の面を，それぞれ1枚の面として重ねる
function PopPanel({ depth, radii, borderWidth, outerStyle, style, children }: PopPanelProps) {
  const outerRadius = radii.map(radius => `${radius}px`).join(' ');
  const innerRadius = radii.map(radius => `${radius - borderWidth}px`).join(' ');
  return (
    <div style={{ display: 'flex', position: 'relative', ...outerStyle }}>
      <div style={{ position: 'absolute', left: depth, top: depth, right: -depth, bottom: -depth, borderRadius: outerRadius, background: COLORS.ink }} />
      <div style={{ display: 'flex', flexGrow: 1, padding: borderWidth, borderRadius: outerRadius, background: COLORS.ink }}>
        <div style={{ display: 'flex', flexGrow: 1, borderRadius: innerRadius, ...style }}>{children}</div>
      </div>
    </div>
  );
}

// 共有カードは日本語フォントを埋め込めないため，表記はすべて欧文でそろえる
export default function EkiHubOpenGraphImage() {
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', background: COLORS.page, padding: '44px 52px 52px 44px' }}>
        <PopPanel
          depth={10}
          radii={[24, 24, 72, 24]}
          borderWidth={5}
          outerStyle={{ flexGrow: 1 }}
          style={{
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '0 52px 0 56px',
            backgroundColor: COLORS.surface,
            backgroundImage: DOT_PATTERN,
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', width: 560 }}>
            <PopPanel
              depth={5}
              radii={[10, 10, 10, 10]}
              borderWidth={4}
              outerStyle={{ transform: 'rotate(-2deg)' }}
              style={{ padding: '10px 20px', background: COLORS.accent, color: COLORS.surface, fontSize: 24, letterSpacing: 2 }}
            >
              FIND THE FAIR MIDDLE
            </PopPanel>
            {/* 濃紫の影・白い縁・紫の文字の3枚を重ねる（textShadow では白い縁が影の下に隠れる） */}
            <div style={{ display: 'flex', position: 'relative', marginTop: 26, fontSize: 132, lineHeight: 1.1, fontWeight: 800, letterSpacing: -2 }}>
              {TITLE_LAYERS.map(layer => (
                <div
                  key={layer.color}
                  style={{
                    display: 'flex',
                    position: layer.offset === 0 ? 'relative' : 'absolute',
                    left: layer.offset,
                    top: layer.offset,
                    color: layer.color,
                    WebkitTextStroke: `${TITLE_STROKE}px ${layer.color}`,
                  }}
                >
                  EkiHub
                </div>
              ))}
            </div>
            <div style={{ display: 'flex', marginTop: 26, fontSize: 34, color: COLORS.ink, lineHeight: 1.4 }}>
              Not the middle of the map, but the middle for everyone.
            </div>
            <div style={{ display: 'flex', marginTop: 22, fontSize: 26, color: COLORS.muted }}>ekihub.jp</div>
          </div>
          <PopPanel
            depth={8}
            radii={[18, 18, 18, 18]}
            borderWidth={4}
            style={{ background: `linear-gradient(135deg, ${COLORS.wash} 65%, ${COLORS.washLight} 65%)` }}
          >
            <svg width="380" height="380" viewBox="0 0 380 380">
              {MEMBERS.map((member, index) => (
                <line
                  key={`line-${index}`}
                  x1={member.x}
                  y1={member.y}
                  x2={CENTER.x}
                  y2={CENTER.y}
                  stroke={COLORS.ink}
                  strokeWidth="5"
                />
              ))}
              {MEMBERS.map((member, index) => (
                <rect
                  key={`station-${index}`}
                  x={member.x - STATION_SIZE / 2}
                  y={member.y - STATION_SIZE / 2}
                  width={STATION_SIZE}
                  height={STATION_SIZE}
                  rx="9"
                  fill={COLORS.surface}
                  stroke={COLORS.ink}
                  strokeWidth="5"
                />
              ))}
              <circle cx={CENTER.x + 6} cy={CENTER.y + 6} r="50" fill={COLORS.ink} />
              <circle cx={CENTER.x} cy={CENTER.y} r="48" fill={COLORS.accent} stroke={COLORS.ink} strokeWidth="5" />
              <circle cx={CENTER.x} cy={CENTER.y} r="17" fill={COLORS.surface} stroke={COLORS.ink} strokeWidth="5" />
            </svg>
          </PopPanel>
        </PopPanel>
      </div>
    ),
    size,
  );
}
