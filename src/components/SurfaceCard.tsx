import type { HTMLAttributes, ReactNode } from 'react';
import styles from './SurfaceCard.module.css';

// カードとして描画できる要素種別
export type SurfaceCardTag = 'div' | 'section' | 'header' | 'footer' | 'article' | 'aside';
// 4px 格子に沿った内側余白の段階
export type SurfaceCardPadding = 'none' | 'sm' | 'md' | 'lg';
// 角丸の段階（標準カード 28px／細い操作行 20px）
export type SurfaceCardRadius = 'card' | 'bar';
// 面のトーン（既存トークン var(--site-surface-*) のみ使用）
export type SurfaceCardTone = 'raised' | 'soft' | 'base';

export interface SurfaceCardProps extends HTMLAttributes<HTMLElement> {
  as?: SurfaceCardTag;
  padding?: SurfaceCardPadding;
  radius?: SurfaceCardRadius;
  tone?: SurfaceCardTone;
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

// 背景（水溜まりなど）の真上に文字が直接乗らないよう包む共通カード面．
// 色・線・角丸は design-tokens.css のトークンに従い，影は付けない．
export function SurfaceCard({
  as = 'div',
  padding = 'lg',
  radius = 'card',
  tone = 'raised',
  className = '',
  children,
  ...rest
}: SurfaceCardProps) {
  const Tag = as;
  const classes = [
    styles.card,
    TONE_CLASS[tone],
    radius === 'bar' ? styles.radiusBar : '',
    PADDING_CLASS[padding],
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <Tag className={classes} {...rest}>
      {children}
    </Tag>
  );
}
