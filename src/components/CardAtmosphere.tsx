import styles from './CardAtmosphere.module.css';

export interface CardAtmosphereProps {
  /** Large heavily-blurred architectural character behind the card content */
  watermark?: string;
  /** Controls watermark scale (default full card vs compact horizontal bar) */
  size?: 'default' | 'compact';
  className?: string;
}

/**
 * Pure decorative atmospheric layer rendered inside a card's backdrop:
 * a giant blurred, vertically fading architectural character watermark.
 */
export function CardAtmosphere({
  watermark,
  size = 'default',
  className = '',
}: CardAtmosphereProps) {
  if (!watermark) {
    return null;
  }

  return (
    <div
      className={`${styles.root} ${className}`.trim()}
      aria-hidden="true"
      data-card-atmosphere="true"
    >
      <div className={styles.glowWash} />
      <span
        className={`${styles.watermark} ${size === 'compact' ? styles.watermarkCompact : ''}`.trim()}
      >
        {watermark}
      </span>
    </div>
  );
}
