import type { HTMLAttributes, ReactNode } from 'react';
import styles from './SurfaceCard.module.css';

// カードとして描画できる要素種別
export type SurfaceCardTag = 'div' | 'section' | 'header' | 'footer' | 'article' | 'aside';
// 4px 格子に沿った内側余白の段階
export type SurfaceCardPadding = 'none' | 'sm' | 'md' | 'lg';
// 角丸の段階（card はトークン var(--site-radius-card) の 20px，bar は .glass の var(--site-radius-panel) の 12px）
export type SurfaceCardRadius = 'card' | 'bar';
// 面のトーン（既存トークン var(--site-surface-*) のみ使用）
export type SurfaceCardTone = 'raised' | 'soft' | 'base';
// 見せ方（card＝面と線のあるカード／float＝枠を消し，文字だけを背景の上に浮かべる）
export type SurfaceCardVariant = 'card' | 'float';

export interface SurfaceCardProps extends HTMLAttributes<HTMLElement> {
  as?: SurfaceCardTag;
  padding?: SurfaceCardPadding;
  radius?: SurfaceCardRadius;
  tone?: SurfaceCardTone;
  variant?: SurfaceCardVariant;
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
// card：静かな一枚（refinements.css の .glass / .glass-dense．不透明の面・髪の毛の線・角丸 20px）．
// float：面・線・余白を消し，文字に淡いにじみ（見出しには淡い落ち影も）を付けて背景の上に浮かべる．
export function SurfaceCard({
  as = 'div',
  padding = 'lg',
  radius = 'card',
  tone = 'raised',
  variant = 'card',
  className = '',
  children,
  ...rest
}: SurfaceCardProps) {
  const Tag = as;
  // float では面・線・余白を持たないので，トーン・角丸・余白の指定は使わない
  const classes = (variant === 'float'
    ? [styles.float, className]
    : [
      styles.card,
      TONE_CLASS[tone],
      // 面は refinements.css の静かな一枚（クラス名は互換性維持のため .glass 系を残す）．.glass-drops は今は何も描かない
      radius === 'bar' ? `${styles.radiusBar} glass` : 'glass-dense glass-drops',
      PADDING_CLASS[padding],
      className,
    ])
    .filter(Boolean)
    .join(' ');

  // data-surface：水溜まりが，文字と部品のまわりだけ映る景色を弱めるための目印（PuddleBackdrop が読む）
  return (
    <Tag className={classes} data-surface={variant} {...rest}>
      {children}
    </Tag>
  );
}
