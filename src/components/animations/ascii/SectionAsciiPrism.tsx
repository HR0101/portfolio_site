"use client";

import dynamic from 'next/dynamic';
import { useContext, useEffect, useState } from 'react';
import { FEATURES } from '../../../config/features';
import { usePageRevealed } from '../../../hooks/usePageRevealed';
import { ThemeContext } from '../../ThemeProvider';
import styles from './SectionAsciiPrism.module.css';

const AsciiPrismCanvas = dynamic(
  () =>
    import('./AsciiPrismCanvas')
      .then((mod) => ({ default: mod.AsciiPrismCanvas }))
      .catch(() => ({ default: () => null })),
  { ssr: false },
);

export interface SectionAsciiPrismProps {
  variant: 'band' | 'contact';
  calmScopeSelector?: string;
}

export function SectionAsciiPrism({ variant, calmScopeSelector }: SectionAsciiPrismProps) {
  const isRevealed = usePageRevealed();
  const themeCtx = useContext(ThemeContext);
  const [domDark, setDomDark] = useState(false);

  useEffect(() => {
    setDomDark(document.documentElement.classList.contains('dark'));
  }, [themeCtx?.theme]);

  if (!FEATURES.asciiRipple || !isRevealed) return null;

  const isDark = themeCtx ? themeCtx.theme === 'dark' : domDark;
  const themeId = isDark ? 'portfolio-dark' : 'portfolio-light';
  const fadeClass = variant === 'contact' ? styles.fadeTop : styles.fadeBand;

  return (
    <div className={`${styles.backdrop} ${fadeClass}`} aria-hidden="true">
      <AsciiPrismCanvas
        className={styles.canvas}
        theme={themeId}
        accent="world"
        idleMode="ambient"
        showHorizon={variant === 'contact'}
        calmEnabled={true}
        calmScopeSelector={calmScopeSelector}
        baseOpacityScale={variant === 'contact' ? 0.92 : 0.82}
        waveStrength={variant === 'contact' ? 1.0 : 0.92}
        initialRipple={false}
      />
    </div>
  );
}
