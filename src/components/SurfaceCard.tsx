import type { HTMLAttributes, ReactNode } from 'react';
import { CardAtmosphere } from './CardAtmosphere';
import styles from './SurfaceCard.module.css';

// カードとして描画できる要素種別
export type SurfaceCardTag = 'div' | 'section' | 'header' | 'footer' | 'article' | 'aside';
// 4px 格子に沿った内側余白の段階
export type SurfaceCardPadding = 'none' | 'sm' | 'md' | 'lg';
// 角丸の段階（card はトークン var(--site-radius-card) の 28px，bar は .glass の var(--site-radius-panel) の 16px）
export type SurfaceCardRadius = 'card' | 'bar';
// 面のトーン（既存トークン var(--site-surface-*) のみ使用）
export type SurfaceCardTone = 'raised' | 'soft' | 'base';
// 見せ方（card＝スモークガラスのカード／float＝枠を消し，文字だけを背景の上に浮かべる）
export type SurfaceCardVariant = 'card' | 'float';

export interface SurfaceCardProps extends HTMLAttributes<HTMLElement> {
  as?: SurfaceCardTag;
  padding?: SurfaceCardPadding;
  radius?: SurfaceCardRadius;
  tone?: SurfaceCardTone;
  variant?: SurfaceCardVariant;
  watermark?: string;
  children: ReactNode;
}

const PADDING_CLASS: Record<SurfaceCardPadding, string> = {
  none: styles.padNone,
  sm: styles.padSm,
  md: styles.padMd,
  lg: styles.padLg,
};

const TONE_CLASS: Record<SurfaceCardTone, string> = {
  raised: '',
  soft: styles.toneSoft,
  base: styles.toneBase,
};

// 背景（水溜まりなど）の上に文章を置く共通部品．
// card：極細白線のスモークガラス＋フィルムグレイン＋巨大ぼかしウォーターマーク．
// float：面・線・余白を消し，文字に淡いにじみを付けて背景の上に浮かべる．
export function SurfaceCard({
  as = 'div',
  padding = 'lg',
  radius = 'card',
  tone = 'raised',
  variant = 'card',
  watermark,
  className = '',
  children,
  ...rest
}: SurfaceCardProps) {
  const Tag = as;
  const hasAtmosphere = variant !== 'float' && Boolean(watermark);
  const atmosphereSize = radius === 'bar' || padding === 'sm' ? 'compact' : 'default';

  // float では面・線・余白を持たないので，トーン・角丸・余白の指定は使わない
  const classes = (variant === 'float'
    ? [styles.float, className]
    : [
      styles.card,
      TONE_CLASS[tone],
      radius === 'bar' ? `${styles.radiusBar} glass` : 'glass-dense glass-drops',
      PADDING_CLASS[padding],
      className,
    ])
    .filter(Boolean)
    .join(' ');

  return (
    <Tag className={classes} data-surface={variant} {...rest}>
      {hasAtmosphere ? (
        <CardAtmosphere
          watermark={watermark}
          size={atmosphereSize}
        />
      ) : null}
      {children}
    </Tag>
  );
}
