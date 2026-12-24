"use client";

import { createContext } from 'react';

export type Theme = 'light' | 'dark';

// 新しい配色を広げ始める画面上の位置（ビューポート座標）
export interface ThemeRevealOrigin {
  x: number;
  y: number;
}

export interface ThemeContextType {
  theme: Theme;
  // origin を渡すと，その位置から新しい配色が円形に広がる（省略時は画面の中央から）
  toggleTheme: (origin?: ThemeRevealOrigin) => void;
}

// components と hooks の循環依存を避けるため，Context 定義を lib 層に置く
export const ThemeContext = createContext<ThemeContextType | undefined>(undefined);
