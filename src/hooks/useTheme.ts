import { useContext } from 'react';
import { ThemeContext, type Theme } from '../lib/themeContext';

export type { Theme };

export function useTheme() {
  const context = useContext(ThemeContext);
  if (context === undefined) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}
