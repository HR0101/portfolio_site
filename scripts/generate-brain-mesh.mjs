/**
 * 自己紹介の脳の立体（src/lib/brainMesh.ts）を作るスクリプト．
 *
 * 使い方:
 *   curl -sSL -o head.obj https://opengameart.org/sites/default/files/head_0.obj
 *   node scripts/generate-brain-mesh.mjs head.obj > src/lib/brainMesh.ts
 *
 * 出典: OpenGameArt「Brain and Skull」（作者 Drummyfish．CC0 1.0 / パブリックドメイン）．
 *       https://opengameart.org/content/brain-and-skull
 *       作者が自分の MRI データをもとに手で組んだ頭部のモデルで，そのうち「brain」の部品（大脳・小脳・脳幹）だけを使う．
 *
 * 出力するのは，脳の表面の頂点（位置・面の向き・溝の深さ）と三角形の並び．粒は実行時にこの表面から取る（aboutFigures.ts）．
 * 座標は自己紹介の図形の箱にそろえる：中心が原点，x は前（前頭葉）が負・後ろ（後頭葉）が正，y は下向きが正，z は左右．
 */

import { readFileSync } from 'node:fs';

// 使う部品の名前（OBJ の「o」の行）
const BRAIN_OBJECT_NAME = 'brain';
// 前後の長さを箱の座標でこの値にそろえる（今までの脳の輪郭の前後の長さと同じ）
const TARGET_LENGTH = 1.72;
// 位置を 16 bit の整数にするときの範囲（箱の座標の絶対値の上限）
const POSITION_RANGE = 1.2;
const INT16_MAX = 32767;
const INT8_MAX = 127;
const UINT8_MAX = 255;
// 溝の深さをならす回数と，0〜1 に引き伸ばすときに使う分位（両端の外れ値を切る）
const CONCAVITY_SMOOTH_PASSES = 2;
const CONCAVITY_LOW_QUANTILE = 0.05;
const CONCAVITY_HIGH_QUANTILE = 0.95;

const inputPath = process.argv[2];
if (!inputPath) {
  console.error('使い方: node scripts/generate-brain-mesh.mjs <head.obj>');
  process.exit(1);
}

// OBJ から，指定した部品の頂点と面（頂点の番号の並び）を取り出す
function readObject(text, objectName) {
  const vertices = [];
  const faces = [];
  let current = null;
  for (const rawLine of text.split('\n')) {
    const parts = rawLine.trim().split(/\s+/);
    if (parts[0] === 'o') current = parts[1];
    else if (parts[0] === 'v') vertices.push(parts.slice(1, 4).map(Number));
    else if (parts[0] === 'f' && current === objectName) {
      // 「v/vt/vn」の形にも対応し，負の番号（後ろからの相対）も絶対の番号へ直す
      faces.push(parts.slice(1).map((token) => {
        const index = Number.parseInt(token.split('/')[0], 10);
        return index < 0 ? vertices.length + index : index - 1;
      }));
    }
  }
  if (faces.length === 0) throw new Error(`部品「${objectName}」が見つかりません`);
  // 使っている頂点だけを，0 から詰め直す
  const remap = new Map();
  const points = [];
  const localFaces = faces.map((face) => face.map((index) => {
    if (!remap.has(index)) {
      const vertex = vertices[index];
      if (!vertex || vertex.some((value) => !Number.isFinite(value))) throw new Error(`頂点 ${index + 1} が読めません`);
      remap.set(index, points.length);
      points.push(vertex);
    }
    return remap.get(index);
  }));
  return { points, faces: localFaces };
}

// モデルの向き（x 左右・y 上・z 前）を箱の向き（x 前が負・y 下・z 左右）へ直し，前後の長さを TARGET_LENGTH にそろえる
function toBoxCoordinates(points) {
  const min = [0, 1, 2].map((axis) => Math.min(...points.map((point) => point[axis])));
  const max = [0, 1, 2].map((axis) => Math.max(...points.map((point) => point[axis])));
  const center = min.map((value, axis) => (value + max[axis]) / 2);
  const scale = TARGET_LENGTH / (max[2] - min[2]);
  return points.map(([x, y, z]) => [-(z - center[2]) * scale, -(y - center[1]) * scale, (x - center[0]) * scale]);
}

// 四角形などを三角形に分ける（扇形に分割）
function triangulate(faces) {
  const triangles = [];
  for (const face of faces) {
    for (let index = 1; index + 1 < face.length; index += 1) triangles.push([face[0], face[index], face[index + 1]]);
  }
  return triangles;
}

const subtract = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const normalize = (a) => {
  const length = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / length, a[1] / length, a[2] / length];
};

// 頂点ごとの面の向き（まわりの三角形の向きを面積で重みづけして平均）．外向きにそろえ，必要なら三角形の向きも反転する
function computeNormals(points, triangles) {
  const sums = points.map(() => [0, 0, 0]);
  for (const [a, b, c] of triangles) {
    const faceNormal = cross(subtract(points[b], points[a]), subtract(points[c], points[a]));
    for (const index of [a, b, c]) for (let axis = 0; axis < 3; axis += 1) sums[index][axis] += faceNormal[axis];
  }
  let normals = sums.map(normalize);
  const centroid = [0, 1, 2].map((axis) => points.reduce((total, point) => total + point[axis], 0) / points.length);
  const outward = normals.reduce((total, normal, index) => total + dot(normal, subtract(points[index], centroid)), 0);
  if (outward < 0) {
    normals = normals.map(([x, y, z]) => [-x, -y, -z]);
    triangles.forEach((triangle) => triangle.reverse());
  }
  return normals;
}

// 隣り合う頂点（元の面の辺でつながる頂点）
function computeNeighbors(pointCount, faces) {
  const neighbors = Array.from({ length: pointCount }, () => new Set());
  for (const face of faces) {
    face.forEach((index, position) => {
      const next = face[(position + 1) % face.length];
      neighbors[index].add(next);
      neighbors[next].add(index);
    });
  }
  return neighbors.map((set) => [...set]);
}

// 溝の深さ（0 が脳回の尾根，1 が脳溝の底）．まわりの頂点の平均より内側へ凹んでいるほど大きい
function computeConcavity(points, normals, neighbors) {
  let values = points.map((point, index) => {
    const around = neighbors[index];
    if (around.length === 0) return 0;
    const mean = [0, 1, 2].map((axis) => around.reduce((total, other) => total + points[other][axis], 0) / around.length);
    const edge = around.reduce((total, other) => total + Math.hypot(...subtract(points[other], point)), 0) / around.length || 1;
    // 平均の位置が外向きの面の側にあれば，この頂点は凹んだ谷の中にある
    return dot(subtract(mean, point), normals[index]) / edge;
  });
  for (let pass = 0; pass < CONCAVITY_SMOOTH_PASSES; pass += 1) {
    values = values.map((value, index) => {
      const around = neighbors[index];
      if (around.length === 0) return value;
      return 0.5 * value + 0.5 * around.reduce((total, other) => total + values[other], 0) / around.length;
    });
  }
  const sorted = [...values].sort((a, b) => a - b);
  const low = sorted[Math.floor(sorted.length * CONCAVITY_LOW_QUANTILE)];
  const high = sorted[Math.floor(sorted.length * CONCAVITY_HIGH_QUANTILE)];
  return values.map((value) => Math.min(1, Math.max(0, (value - low) / (high - low || 1))));
}

const toBase64 = (typedArray) => Buffer.from(typedArray.buffer, typedArray.byteOffset, typedArray.byteLength).toString('base64');

function main() {
  const { points: rawPoints, faces } = readObject(readFileSync(inputPath, 'utf8'), BRAIN_OBJECT_NAME);
  const points = toBoxCoordinates(rawPoints);
  const triangles = triangulate(faces);
  const normals = computeNormals(points, triangles);
  const concavity = computeConcavity(points, normals, computeNeighbors(points.length, faces));
  if (points.length > 65535) throw new Error('頂点が多すぎます（16 bit の番号に収まりません）');

  const positionData = new Int16Array(points.length * 3);
  const normalData = new Int8Array(points.length * 3);
  const concavityData = new Uint8Array(points.length);
  points.forEach((point, index) => {
    for (let axis = 0; axis < 3; axis += 1) {
      if (Math.abs(point[axis]) > POSITION_RANGE) throw new Error(`頂点が範囲の外にあります: ${point}`);
      positionData[index * 3 + axis] = Math.round((point[axis] / POSITION_RANGE) * INT16_MAX);
      normalData[index * 3 + axis] = Math.round(normals[index][axis] * INT8_MAX);
    }
    concavityData[index] = Math.round(concavity[index] * UINT8_MAX);
  });
  const indexData = new Uint16Array(triangles.flat());

  const lines = [
    '// 自動生成: scripts/generate-brain-mesh.mjs（手で編集しない）',
    '// 出典: OpenGameArt「Brain and Skull」（作者 Drummyfish．CC0 1.0 / パブリックドメイン）の「brain」の部品．',
    '//       https://opengameart.org/content/brain-and-skull',
    '// 座標は自己紹介の図形の箱（x は前が負，y は下向きが正，z は左右）．値はリトルエンディアンの整数を base64 にしたもの．',
    '',
    'export const BRAIN_MESH = {',
    `  vertexCount: ${points.length},`,
    `  triangleCount: ${triangles.length},`,
    '  // 位置：Int16（3 つで 1 頂点）．値 ÷ 32767 × positionRange で箱の座標になる',
    `  positionRange: ${POSITION_RANGE},`,
    `  positions: '${toBase64(positionData)}',`,
    '  // 面の向き：Int8（3 つで 1 頂点）．値 ÷ 127',
    `  normals: '${toBase64(normalData)}',`,
    '  // 溝の深さ：Uint8（1 頂点に 1 つ）．値 ÷ 255 で 0（脳回の尾根）〜1（脳溝の底）',
    `  concavity: '${toBase64(concavityData)}',`,
    '  // 三角形：Uint16（3 つで 1 枚．頂点の番号）',
    `  indices: '${toBase64(indexData)}',`,
    '} as const;',
    '',
  ];
  process.stdout.write(lines.join('\n'));
}

try {
  main();
} catch (error) {
  console.error(`脳の立体を作れませんでした: ${error.message}`);
  process.exit(1);
}
