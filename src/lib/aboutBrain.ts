import { createAboutFigure, type AboutFigure } from './aboutFigures';

// 自己紹介の脳：いまデプロイしてある形（式で組んだ脳．aboutFigures.ts の createBrain）で，count 個の粒を並べる
export function createBrainParticles(count: number): AboutFigure {
  return createAboutFigure('learn', count);
}
