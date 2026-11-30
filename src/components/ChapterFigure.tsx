"use client";

import { useContext, useEffect, useMemo } from 'react';
import { useCanvasLoop, type CanvasFrame } from '../hooks/useCanvasLoop';
import { ThemeContext } from './ThemeProvider';
import { getWorldAccent, getWorldLook } from '../lib/world/palette';
import { CHAPTER_PARTICLE_SHAPES, createAboutFigure, PARTICLE_SHAPES, projectParticleShape, projectPoint, type AboutFigureKind } from '../lib/aboutFigures';

// 章の見出しに添える，自己紹介と同じ 3D ワイヤーフレーム粒子で描いた脳の立体（小さいので粒を減らして描く）
export function ChapterFigure({ kind, className }: { kind: AboutFigureKind; className: string }) {
  const theme = useContext(ThemeContext)?.theme;
  const figure = useMemo(() => createAboutFigure(kind, 880), [kind]);
  const dark = theme === 'dark';

  function draw(context: CanvasRenderingContext2D, { width, height, timeMs }: CanvasFrame) {
    const phase = timeMs / 6000;
    const yaw = 0.48 + Math.sin(phase) * 0.35;
    const pitch = -0.14 + Math.cos(phase * 0.7) * 0.09;
    const scale = Math.min(width, height) * 0.39;
    const shape = PARTICLE_SHAPES[CHAPTER_PARTICLE_SHAPES[kind]];
    const vertices = projectParticleShape(shape.kind, shape.baseSpin + phase * 0.3, shape.basePitch + 0.25, []);
    const paths = [new Path2D(), new Path2D()];
    for (let i = 0; i < figure.tones.length; i++) {
      const j = i * 3;
      const facing = projectPoint(figure.normals[j], figure.normals[j + 1], figure.normals[j + 2], pitch, yaw).depth;
      if (facing < -0.12) continue;
      const p = projectPoint(figure.points[j], figure.points[j + 1], figure.points[j + 2], pitch, yaw);
      const x = width / 2 + p.x * scale;
      const y = height / 2 + p.y * scale;
      const radius = Math.max(0.68, scale * 0.021) * p.scale * shape.sizeScale;
      const path = paths[facing < 0.3 || figure.tones[i] > 0.75 ? 1 : 0];
      for (const [a, b] of shape.edges) {
        path.moveTo(x + radius * vertices[a * 2], y + radius * vertices[a * 2 + 1]);
        path.lineTo(x + radius * vertices[b * 2], y + radius * vertices[b * 2 + 1]);
      }
    }
    context.lineWidth = 0.75;
    // 線の色は，サイト全体で共有する「世界の色」（lib/world/palette.ts）
    context.strokeStyle = getWorldLook(dark ? 'dark' : 'light').ink;
    context.stroke(paths[0]);
    context.strokeStyle = getWorldAccent(dark ? 'dark' : 'light', kind);
    context.stroke(paths[1]);
  }

  const { canvasRef, redraw } = useCanvasLoop({ draw, maxFps: 24 });
  useEffect(() => { redraw(); }, [dark, figure, redraw]);
  return <canvas ref={canvasRef} className={className} aria-hidden="true" />;
}
