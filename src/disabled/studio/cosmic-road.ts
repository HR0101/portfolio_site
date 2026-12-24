import * as THREE from 'three';
import {
  type StonePbrTextures,
  createPhotorealStoneMaterial,
  createStonePbrTextures,
  createWeatheredMetalTextures,
  loadScanTexture,
  loadSeamlessScanPbrSet,
} from './cosmic-micro-details';

export interface AbandonedRoadWorld {
  group: THREE.Group;
  update(time: number, rainMix: number): void;
  setHeroAnchors(mainPos: THREE.Vector3, twinPos?: THREE.Vector3): void;
  addPointerRipple(worldX: number, worldZ: number, time: number, strength?: number): void;
  setReflectionSize(width: number, height: number): void;
  renderReflection(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    hiddenObjects?: THREE.Object3D[],
  ): void;
  renderRefraction(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    hiddenObjects?: THREE.Object3D[],
  ): void;
  dispose(): void;
}

const MAIN_ROAD_HALF_W = 2.65;
const CROSS_ROAD_HALF_W = 2.75;

function smoothstepJs(lo: number, hi: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - lo) / (hi - lo)));
  return t * t * (3 - 2 * t);
}

export function roadCenterX(z: number): number {
  return 0.35 - z * 0.22;
}

export function crossCenterZ(x: number): number {
  return -4.4 - x * 0.145 - (1 - smoothstepJs(-24, -8, x)) * 4.8;
}

export function gamesSpurCenterX(z: number): number {
  return -22.2 - (z + 5.8) * 0.56;
}

export function contactSpurCenterX(z: number): number {
  return 29.4 - (z + 8.6) * 0.09;
}

export function isOnRoadCarriageway(x: number, z: number, margin = 0): boolean {
  return (
    Math.abs(x - roadCenterX(z)) < MAIN_ROAD_HALF_W + margin ||
    Math.abs(z - crossCenterZ(x)) < CROSS_ROAD_HALF_W + margin ||
    (z > -6.5 && z < 5.5 && Math.abs(x - gamesSpurCenterX(z)) < 2.50 + margin) ||
    (z > -9.2 && z < 7.2 && Math.abs(x - contactSpurCenterX(z)) < 2.45 + margin)
  );
}

function seededRng(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function mergeGeometriesSimple(geoms: THREE.BufferGeometry[]): THREE.BufferGeometry {
  if (geoms.length === 0) return new THREE.BufferGeometry();

  let totalVerts = 0;
  let totalIndices = 0;
  for (const g of geoms) {
    const pos = g.getAttribute('position');
    totalVerts += pos.count;
    totalIndices += g.index ? g.index.count : pos.count;
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const indices = new Uint32Array(totalIndices);

  let vOffset = 0;
  let iOffset = 0;

  for (const g of geoms) {
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    const u = g.getAttribute('uv');
    const count = p.count;

    for (let i = 0; i < count; i++) {
      const k3 = (vOffset + i) * 3;
      const k2 = (vOffset + i) * 2;
      positions[k3] = p.getX(i);
      positions[k3 + 1] = p.getY(i);
      positions[k3 + 2] = p.getZ(i);
      if (n) {
        normals[k3] = n.getX(i);
        normals[k3 + 1] = n.getY(i);
        normals[k3 + 2] = n.getZ(i);
      } else {
        normals[k3 + 1] = 1;
      }
      if (u) {
        uvs[k2] = u.getX(i);
        uvs[k2 + 1] = u.getY(i);
      }
    }

    if (g.index) {
      const arr = g.index.array;
      for (let i = 0; i < arr.length; i++) {
        indices[iOffset + i] = vOffset + arr[i];
      }
      iOffset += arr.length;
    } else {
      for (let i = 0; i < count; i++) {
        indices[iOffset + i] = vOffset + i;
      }
      iOffset += count;
    }
    vOffset += count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  merged.setIndex(new THREE.BufferAttribute(indices, 1));
  return merged;
}

function createAsphaltPbrTextures(maxAniso: number): StonePbrTextures {
  return loadSeamlessScanPbrSet('asphalt', maxAniso, 96, 96);
}

function build3DCurledFallenLeavesGeometry(): THREE.BufferGeometry {
  const lRng = seededRng(31415);
  const parts: THREE.BufferGeometry[] = [];

  for (let l = 0; l < 4; l++) {
    const len = 0.062 + lRng() * 0.036;
    const wid = 0.032 + lRng() * 0.018;
    const tipCurl = 0.012 + lRng() * 0.012;
    const edgeCurl = 0.006 + lRng() * 0.006;

    const rings = 3;
    const vertCount = rings * 3 + 1;
    const positions = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const indices: number[] = [];

    for (let s = 0; s < rings; s++) {
      const t = s / rings;
      const wf = Math.max(0.14, Math.sin(Math.pow(t, 0.68) * Math.PI));
      const hw = wid * 0.5 * wf;
      const zL = (t - 0.5) * len;
      const yMid = 0.004 * Math.sin(t * Math.PI) + tipCurl * t * t * 0.65;
      const yEdge = yMid + edgeCurl * wf;

      const row: readonly [number, number, number, number][] = [
        [-hw, yEdge, zL, 0.0],
        [0, yMid, zL, 0.5],
        [hw, yEdge, zL, 1.0],
      ];
      for (let k = 0; k < 3; k++) {
        const vi = s * 3 + k;
        positions[vi * 3] = row[k][0];
        positions[vi * 3 + 1] = row[k][1];
        positions[vi * 3 + 2] = row[k][2];
        uvs[vi * 2] = row[k][3];
        uvs[vi * 2 + 1] = t;
      }
    }

    const tipIdx = rings * 3;
    positions[tipIdx * 3] = 0;
    positions[tipIdx * 3 + 1] = tipCurl;
    positions[tipIdx * 3 + 2] = len * 0.5;
    uvs[tipIdx * 2] = 0.5;
    uvs[tipIdx * 2 + 1] = 1.0;

    for (let s = 0; s < rings - 1; s++) {
      const r0 = s * 3;
      const r1 = (s + 1) * 3;
      indices.push(r0 + 0, r0 + 1, r1 + 1, r0 + 0, r1 + 1, r1 + 0);
      indices.push(r0 + 1, r0 + 2, r1 + 2, r0 + 1, r1 + 2, r1 + 1);
    }
    const rLast = (rings - 1) * 3;
    indices.push(rLast + 0, rLast + 1, tipIdx, rLast + 1, rLast + 2, tipIdx);

    const leaf = new THREE.BufferGeometry();
    leaf.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    leaf.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    leaf.setIndex(indices);

    const ang = (l / 4) * Math.PI * 2 + lRng() * 0.8;
    const rad = 0.025 + lRng() * 0.075;
    leaf.applyMatrix4(
      new THREE.Matrix4().compose(
        new THREE.Vector3(Math.cos(ang) * rad, 0.004 + lRng() * 0.005, Math.sin(ang) * rad),
        new THREE.Quaternion().setFromEuler(
          new THREE.Euler((lRng() - 0.5) * 0.28, lRng() * Math.PI * 2, (lRng() - 0.5) * 0.28),
        ),
        new THREE.Vector3(1, 1, 1),
      ),
    );
    leaf.computeVertexNormals();
    parts.push(leaf);
  }

  return mergeGeometriesSimple(parts);
}

function build3DTwigGeometry(): THREE.BufferGeometry {
  const buildStemTube = (pts: THREE.Vector3[], r0: number, r1: number, segs: number): THREE.BufferGeometry => {
    const curve = new THREE.CatmullRomCurve3(pts);
    const geom = new THREE.TubeGeometry(curve, segs, r0, 5, false);
    const pos = geom.getAttribute('position');
    const ringVerts = 6;
    const center = new THREE.Vector3();
    const offset = new THREE.Vector3();
    for (let ring = 0; ring <= segs; ring++) {
      const t = ring / segs;
      curve.getPointAt(t, center);
      const scale = (r0 + (r1 - r0) * t) / Math.max(r0, 1e-4);
      for (let j = 0; j < ringVerts; j++) {
        const idx = ring * ringVerts + j;
        if (idx >= pos.count) break;
        offset.set(pos.getX(idx) - center.x, pos.getY(idx) - center.y, pos.getZ(idx) - center.z);
        offset.multiplyScalar(scale);
        pos.setXYZ(idx, center.x + offset.x, center.y + offset.y, center.z + offset.z);
      }
    }
    geom.computeVertexNormals();
    return geom;
  };

  const mainStem = buildStemTube(
    [
      new THREE.Vector3(-0.11, 0.004, -0.02),
      new THREE.Vector3(-0.03, 0.011, 0.012),
      new THREE.Vector3(0.05, 0.008, -0.008),
      new THREE.Vector3(0.115, 0.014, 0.025),
    ],
    0.0055,
    0.0022,
    7,
  );
  const sideFork = buildStemTube(
    [
      new THREE.Vector3(0.01, 0.009, 0.004),
      new THREE.Vector3(0.045, 0.012, -0.038),
      new THREE.Vector3(0.085, 0.016, -0.068),
    ],
    0.0036,
    0.0014,
    4,
  );
  return mergeGeometriesSimple([mainStem, sideFork]);
}

function buildBeveledStoneBox(w: number, h: number, d: number, wearAmp = 0.022): THREE.BufferGeometry {
  const geom = new THREE.BoxGeometry(w, h, d, 5, 3, 5);
  const pos = geom.getAttribute('position');
  const uv = geom.getAttribute('uv');
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const ex = Math.min(1, Math.abs(x) / Math.max(w * 0.5, 1e-4));
    const ez = Math.min(1, Math.abs(z) / Math.max(d * 0.5, 1e-4));
    const corner = Math.pow(ex * ez, 0.75);
    if (y > h * 0.30) {
      x *= 0.94;
      z *= 0.94;
    }
    const chip =
      Math.sin(x * 7.8 + z * 6.4 + y * 5.2) * wearAmp +
      Math.cos(z * 13.1 - x * 9.7 + y * 8.3) * wearAmp * 0.55;
    const spall = Math.max(0, Math.sin(x * 11.2 - z * 8.9 + y * 6.7)) * wearAmp * 1.65 * (0.35 + 0.65 * corner);
    x += chip - Math.sign(x || 1) * spall * 0.65;
    y += chip * 0.45 - Math.max(0, y) * spall * 0.5;
    z += chip - Math.sign(z || 1) * spall * 0.65;
    pos.setXYZ(i, x, y, z);
    if (Math.abs(y) > h * 0.38) {
      uv.setXY(i, x * 0.9 + 0.5, z * 0.9 + 0.5);
    } else if (Math.abs(x) > w * 0.38) {
      uv.setXY(i, z * 0.9 + 0.5, y * 1.4 + 0.5);
    } else {
      uv.setXY(i, x * 0.9 + 0.5, y * 1.4 + 0.5);
    }
  }
  geom.computeVertexNormals();
  return geom;
}

function buildAsphaltChunkGeometry(): THREE.BufferGeometry {
  const geom = new THREE.CylinderGeometry(0.95, 1.05, 0.32, 7, 1);
  const pos = geom.getAttribute('position');
  const uv = geom.getAttribute('uv');
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const jag = 0.78 + 0.28 * Math.sin(x * 4.5 + z * 5.2);
    x *= jag;
    z *= jag;
    y += Math.cos(x * 6.0 - z * 4.2) * 0.04;
    pos.setXYZ(i, x, y, z);
    uv.setXY(i, x * 0.5 + 0.5, z * 0.5 + 0.5);
  }
  geom.computeVertexNormals();
  return geom;
}

function roadHash21Js(ix: number, iy: number): number {
  const f = Math.fround;
  let p3x = f(ix * f(0.1031));
  p3x = f(p3x - Math.floor(p3x));
  let p3y = f(iy * f(0.1031));
  p3y = f(p3y - Math.floor(p3y));
  let p3z = p3x;
  const dotVal = f(
    f(p3x * f(p3y + 33.33)) + f(p3y * f(p3z + 33.33)) + f(p3z * f(p3x + 33.33)),
  );
  p3x = f(p3x + dotVal);
  p3y = f(p3y + dotVal);
  p3z = f(p3z + dotVal);
  const res = f(f(p3x + p3y) * p3z);
  return res - Math.floor(res);
}

function roadNoise2Js(px: number, py: number): number {
  const ix = Math.floor(px);
  const iy = Math.floor(py);
  const fx = px - ix;
  const fy = py - iy;
  const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
  const uy = fy * fy * fx * 0 + fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const n00 = roadHash21Js(ix, iy);
  const n10 = roadHash21Js(ix + 1, iy);
  const n01 = roadHash21Js(ix, iy + 1);
  const n11 = roadHash21Js(ix + 1, iy + 1);
  const nx0 = n00 + (n10 - n00) * ux;
  const nx1 = n01 + (n11 - n01) * ux;
  return nx0 + (nx1 - nx0) * uy;
}

function roadFbm2Js(x: number, y: number): number {
  let px = x;
  let py = y;
  let v = 0.52 * roadNoise2Js(px, py);
  let nx = (0.8 * px - 0.6 * py) * 2.07 + 7.3;
  let ny = (0.6 * px + 0.8 * py) * 2.07 + 13.1;
  px = nx;
  py = ny;
  v += 0.3 * roadNoise2Js(px, py);
  nx = (0.8 * px - 0.6 * py) * 2.11 + 19.7;
  ny = (0.6 * px + 0.8 * py) * 2.11 + 5.9;
  v += 0.18 * roadNoise2Js(nx, ny);
  return v;
}

function evalStreamSignedDepthJs(x: number, z: number): number {
  const macroMeander =
    Math.sin(z * 0.36 + 0.45) * 0.6 + (roadFbm2Js(x * 0.26 + 2.1, z * 0.26 - 3.4) - 0.5) * 0.62;
  const microCove =
    (roadFbm2Js(x * 0.95 - 4.7, z * 0.95 + 1.9) - 0.5) * 0.34 +
    (roadNoise2Js(x * 3.4 + 8.2, z * 3.4 + 8.2) - 0.5) * 0.12 +
    (roadNoise2Js(x * 9.5 - 2.6, z * 9.5 - 2.6) - 0.5) * 0.045;
  const mCenter = 0.35 - z * 0.22 + macroMeander;
  const sHalfW = Math.max(0.72, 1.08 + 0.24 * Math.cos(z * 0.44 - 0.2) + microCove);
  const heroSpan = smoothstepJs(-18.5, -14.0, z) * (1.0 - smoothstepJs(3.8, 5.4, z));
  const distNorm = Math.abs(x - mCenter) / sHalfW;
  const streamDepth = (1.0 - distNorm * distNorm) * 0.26 * heroSpan - (1.0 - heroSpan) * 0.2;

  const bWarp = microCove * 0.85;
  const clamp14 = (v: number) => Math.max(0, Math.min(1.4, v));
  const webD = (1.0 - clamp14(Math.hypot(x - 10.8, z + 2.8) / (2.55 + bWarp))) * 0.22;
  const aboutD = (1.0 - clamp14(Math.hypot(x + 8.6, z + 2.8) / (2.85 + bWarp))) * 0.22;
  const gamesD =
    (1.0 - clamp14(Math.hypot((x + 22.4) * 1.15, (z + 3.2) * 0.62) / (2.55 + bWarp))) * 0.21;
  const contactD =
    (1.0 - clamp14(Math.hypot((x - 29.4) * 1.18, (z + 3.4) * 0.48) / (2.65 + bWarp))) * 0.22;

  return Math.max(streamDepth, webD, aboutD, gamesD, contactD);
}

// True 3D excavated stream channel & rainwater basins (< 0.000m) + frost/root-heaved road shoulders (> 0.000m):
// The dedicated 2-pass water surface mesh sits at y = 0.000m, refracting the real 3D recessed riverbed & submerged stones!
function evalRoadSurfaceY(x: number, z: number): number {
  const signedD = evalStreamSignedDepthJs(x, z);

  const mainDist = Math.abs(x - roadCenterX(z));
  const crossDist = Math.abs(z - crossCenterZ(x));
  const gDist = Math.abs(x - gamesSpurCenterX(z));
  const gSpan = smoothstepJs(-6.8, -5.6, z) * (1 - smoothstepJs(4.5, 6.0, z));
  const cDist = Math.abs(x - contactSpurCenterX(z));
  const cSpan = smoothstepJs(-9.4, -8.2, z) * (1 - smoothstepJs(6.2, 7.6, z));

  const inMain = 1 - smoothstepJs(2.58, 2.78, mainDist);
  const inCross = 1 - smoothstepJs(2.68, 2.88, crossDist);
  const inGames = (1 - smoothstepJs(2.42, 2.62, gDist)) * gSpan;
  const inContact = (1 - smoothstepJs(2.38, 2.58, cDist)) * cSpan;
  const roadMask = Math.max(inMain, inCross, inGames, inContact);

  const wheelRut = Math.min(
    1,
    (1 - smoothstepJs(0.22, 0.62, Math.abs(mainDist - 1.32))) * inMain +
      (1 - smoothstepJs(0.22, 0.62, Math.abs(crossDist - 1.38))) * inCross +
      (1 - smoothstepJs(0.22, 0.62, Math.abs(gDist - 1.24))) * inGames +
      (1 - smoothstepJs(0.22, 0.62, Math.abs(cDist - 1.22))) * inContact,
  );
  const puddleNoise =
    roadNoise2Js(x * 0.34 + 6.1, z * 0.34 + 6.1) * 0.65 +
    roadNoise2Js(x * 0.92 - 2.4, z * 0.92 - 2.4) * 0.35;
  const heroShoulderSuppress = inMain * (1 - inCross) * smoothstepJs(0.95, 1.42, mainDist);
  const rutPoolDepth =
    Math.max(0, (puddleNoise + wheelRut * 0.44 - 0.38) * 0.16) * roadMask * (1 - heroShoulderSuppress);

  const waterDepth = Math.max(Math.max(signedD, 0), rutPoolDepth);
  if (waterDepth > 0.0005) {
    // Organic cobble/silt micro-undulation on the recessed 3D riverbed below y = 0
    const bedRipple = (roadNoise2Js(x * 2.4, z * 2.4) - 0.5) * 0.022 * smoothstepJs(0.01, 0.08, waterDepth);
    return -waterDepth + bedRipple;
  }

  const dryDist = Math.max(0, -signedD);
  const bankRise = smoothstepJs(0.0, 0.22, dryDist);
  const heaveNoise = roadFbm2Js(x * 0.42 + 3.1, z * 0.42 - 1.7);
  const tarmacCrown = 0.006 + (0.016 + heaveNoise * 0.028) * (1 - wheelRut * 0.65);
  const outerWoodlandMound =
    (1 - roadMask) * (0.012 + (0.036 + heaveNoise * 0.095) * (1 - smoothstepJs(18, 55, Math.hypot(x, z + 6))));
  return 0.004 + bankRise * (tarmacCrown * roadMask + outerWoodlandMound);
}

function mapConcentratedAxis(uNorm: number, center: number, innerHalf: number, outerHalf: number): number {
  const focusFrac = 0.82;
  const a = Math.abs(uNorm);
  const sgn = uNorm < 0 ? -1 : 1;
  let local = 0;
  if (a <= focusFrac) {
    local = (a / focusFrac) * innerHalf;
  } else {
    const t = (a - focusFrac) / (1 - focusFrac);
    const slope = (innerHalf / focusFrac) * (1 - focusFrac);
    const remain = outerHalf - innerHalf;
    local = innerHalf + slope * t + (remain - slope) * t * t;
  }
  return Math.max(-outerHalf, Math.min(outerHalf, center + sgn * local));
}

function buildTopographicRoadGeometry(): THREE.BufferGeometry {
  const segX = 320;
  const segZ = 232;
  const geom = new THREE.PlaneGeometry(280, 280, segX, segZ);
  geom.rotateX(-Math.PI / 2);
  const pos = geom.getAttribute('position');
  const uv = geom.getAttribute('uv');

  for (let i = 0; i < pos.count; i++) {
    const uNorm = pos.getX(i) / 140;
    const zNorm = pos.getZ(i) / 140;
    const wx = mapConcentratedAxis(uNorm, 1.5, 36.5, 140);
    const wz = mapConcentratedAxis(zNorm, -7.5, 18.5, 140);
    const wy = evalRoadSurfaceY(wx, wz);
    pos.setXYZ(i, wx, wy, wz);
    uv.setXY(i, (wx + 140) / 280, 1 - (wz + 140) / 280);
  }
  geom.computeVertexNormals();
  return geom;
}

function buildWaterSurfaceGeometry(): THREE.BufferGeometry {
  const segX = 256;
  const segZ = 192;
  const geom = new THREE.PlaneGeometry(88, 52, segX, segZ);
  geom.rotateX(-Math.PI / 2);
  const pos = geom.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const wx = pos.getX(i) + 1.5;
    const wz = pos.getZ(i) - 8.5;
    pos.setXYZ(i, wx, 0.0, wz);
  }
  geom.computeVertexNormals();
  return geom;
}

function buildRiverCobbleGeometry(): THREE.BufferGeometry {
  const geom = new THREE.IcosahedronGeometry(1, 2);
  const pos = geom.getAttribute('position');
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    // Water-worn river cobble: smooth flattened underside, rounded upper dome, subtle natural stone facets
    const n1 = Math.sin(v.x * 3.1 + 0.7) * Math.cos(v.z * 2.7 - 0.4) * 0.12;
    const n2 = Math.cos(v.y * 4.2 + v.x * 2.3) * 0.07;
    const flatBase = v.y < 0 ? 0.66 : 0.94;
    const rScale = 1.0 + n1 + n2;
    pos.setXYZ(i, v.x * rScale, v.y * flatBase * (1.0 + n2 * 0.5), v.z * rScale);
  }
  geom.computeVertexNormals();
  return geom;
}

export function createAbandonedRoadGround(maxAniso: number): AbandonedRoadWorld {
  const group = new THREE.Group();
  group.name = 'Cosmic_Abandoned_Road_World';

  const rng = seededRng(20261124);
  const asphaltTex = createAsphaltPbrTextures(maxAniso);
  const riverbedTex: StonePbrTextures = loadSeamlessScanPbrSet('riverbed', maxAniso, 1, 1);
  const forestBankTex: StonePbrTextures = loadSeamlessScanPbrSet('forest_bank', maxAniso, 1, 1);
  const stoneTex = createStonePbrTextures(maxAniso);
  const metalTex = createWeatheredMetalTextures(maxAniso);
  const waterNormA = loadScanTexture('/textures/pbr/water_fft_normal_a.png', false, maxAniso, 1, 1);
  const waterNormB = loadScanTexture('/textures/pbr/water_fft_normal_b.png', false, maxAniso, 1, 1);

  const dummyBlackTex = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1, THREE.RGBAFormat);
  dummyBlackTex.needsUpdate = true;

  const reflTarget = new THREE.WebGLRenderTarget(720, 450, {
    type: THREE.HalfFloatType,
    depthBuffer: true,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
  });
  reflTarget.texture.wrapS = THREE.ClampToEdgeWrapping;
  reflTarget.texture.wrapT = THREE.ClampToEdgeWrapping;

  const refractDepthTex = new THREE.DepthTexture(720, 450, THREE.UnsignedIntType);
  refractDepthTex.wrapS = THREE.ClampToEdgeWrapping;
  refractDepthTex.wrapT = THREE.ClampToEdgeWrapping;
  const refractTarget = new THREE.WebGLRenderTarget(720, 450, {
    type: THREE.HalfFloatType,
    depthBuffer: true,
    depthTexture: refractDepthTex,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
  });
  refractTarget.texture.wrapS = THREE.ClampToEdgeWrapping;
  refractTarget.texture.wrapT = THREE.ClampToEdgeWrapping;

  const ptrRipples = [
    new THREE.Vector4(0, 0, -99, 0),
    new THREE.Vector4(0, 0, -99, 0),
    new THREE.Vector4(0, 0, -99, 0),
    new THREE.Vector4(0, 0, -99, 0),
  ];
  let ptrRippleCursor = 0;

  const roadUniforms = {
    uRainMix: { value: 0 },
    uTime: { value: 0 },
    uInReflPass: { value: 0 },
    uReflMap: { value: reflTarget.texture as THREE.Texture },
    uReflMatrix: { value: new THREE.Matrix4() },
    uRiverbedAlbedo: { value: riverbedTex.albedoMap },
    uRiverbedNormal: { value: riverbedTex.normalMap },
    uRiverbedRough: { value: riverbedTex.roughnessMap },
    uBankAlbedo: { value: forestBankTex.albedoMap },
    uBankNormal: { value: forestBankTex.normalMap },
    uHeroPos: { value: new THREE.Vector3(0.78, 1.05, -0.35) },
    uTwinPos: { value: new THREE.Vector3(4.15, 1.88, -2.50) },
    uPtrRipple0: { value: ptrRipples[0] },
    uPtrRipple1: { value: ptrRipples[1] },
    uPtrRipple2: { value: ptrRipples[2] },
    uPtrRipple3: { value: ptrRipples[3] },
  };
  const leafUniforms = {
    uRainMix: roadUniforms.uRainMix,
  };

  // --- 1. Solid Topographic Terrain: Photogrammetry Asphalt + Recessed 3D Creek Riverbed + Woodland Banks ---
  const roadMat = new THREE.MeshPhysicalMaterial({
    name: 'M_Abandoned_Asphalt_Road',
    map: asphaltTex.albedoMap,
    normalMap: asphaltTex.normalMap,
    normalScale: new THREE.Vector2(1.45, 1.45),
    clearcoat: 1.0,
    clearcoatRoughness: 0.14,
    clearcoatNormalMap: asphaltTex.normalMap,
    clearcoatNormalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: asphaltTex.roughnessMap,
    roughness: 1.0,
    metalness: 0.03,
    reflectivity: 0.48,
    ior: 1.48,
    envMapIntensity: 0.58,
  });
  roadMat.customProgramCacheKey = () => 'abandoned-asphalt-recessed-pbr-scan-v18';
  roadMat.onBeforeCompile = shader => {
    shader.uniforms.uRainMix = roadUniforms.uRainMix;
    shader.uniforms.uTime = roadUniforms.uTime;
    shader.uniforms.uInReflPass = roadUniforms.uInReflPass;
    shader.uniforms.uReflMap = roadUniforms.uReflMap;
    shader.uniforms.uReflMatrix = roadUniforms.uReflMatrix;
    shader.uniforms.uRiverbedAlbedo = roadUniforms.uRiverbedAlbedo;
    shader.uniforms.uRiverbedNormal = roadUniforms.uRiverbedNormal;
    shader.uniforms.uRiverbedRough = roadUniforms.uRiverbedRough;
    shader.uniforms.uBankAlbedo = roadUniforms.uBankAlbedo;
    shader.uniforms.uBankNormal = roadUniforms.uBankNormal;

    shader.vertexShader =
      `uniform mat4 uReflMatrix;\nvarying vec3 vRoadWp;\nvarying vec3 vRoadWn;\nvarying vec4 vReflProj;\n` +
      shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <worldpos_vertex>',
      `#include <worldpos_vertex>
      vRoadWp = (modelMatrix * vec4(transformed, 1.0)).xyz;
      vRoadWn = normalize(mat3(modelMatrix) * objectNormal);
      vReflProj = uReflMatrix * vec4(vRoadWp, 1.0);`,
    );

    shader.fragmentShader =
      `
      uniform float uRainMix;
      uniform float uTime;
      uniform float uInReflPass;
      uniform sampler2D uReflMap;
      uniform mat4 uReflMatrix;
      uniform sampler2D uRiverbedAlbedo;
      uniform sampler2D uRiverbedNormal;
      uniform sampler2D uRiverbedRough;
      uniform sampler2D uBankAlbedo;
      uniform sampler2D uBankNormal;
      varying vec3 vRoadWp;
      varying vec3 vRoadWn;
      varying vec4 vReflProj;

      float roadHash21(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }

      vec2 roadHash22(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.xx + p3.yz) * p3.zy);
      }

      float roadNoise2(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
        return mix(
          mix(roadHash21(i), roadHash21(i + vec2(1.0, 0.0)), u.x),
          mix(roadHash21(i + vec2(0.0, 1.0)), roadHash21(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float roadFbm2(vec2 p) {
        mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
        float v = 0.52 * roadNoise2(p);
        p = rot * p * 2.07 + vec2(7.3, 13.1);
        v += 0.30 * roadNoise2(p);
        p = rot * p * 2.11 + vec2(19.7, 5.9);
        v += 0.18 * roadNoise2(p);
        return v;
      }

      float roadVoronoiEdge(vec2 uv) {
        vec2 i = floor(uv);
        vec2 f = fract(uv);
        float f1 = 8.0;
        float f2 = 8.0;
        for (int y = -1; y <= 1; y++) {
          for (int x = -1; x <= 1; x++) {
            vec2 n = vec2(float(x), float(y));
            vec2 pt = 0.16 + 0.68 * roadHash22(i + n);
            vec2 diff = n + pt - f;
            float d = dot(diff, diff);
            if (d < f1) {
              f2 = f1;
              f1 = d;
            } else if (d < f2) {
              f2 = d;
            }
          }
        }
        float edge = sqrt(f2) - sqrt(f1);
        return 1.0 - smoothstep(0.0, 0.095, edge);
      }

      vec2 evalStreamBathymetry(vec2 rp) {
        float macroMeander = sin(rp.y * 0.36 + 0.45) * 0.60 + (roadFbm2(rp * 0.26 + vec2(2.1, -3.4)) - 0.5) * 0.62;
        float microCove = (roadFbm2(rp * 0.95 + vec2(-4.7, 1.9)) - 0.5) * 0.34
                        + (roadNoise2(rp * 3.4 + 8.2) - 0.5) * 0.12
                        + (roadNoise2(rp * 9.5 - 2.6) - 0.5) * 0.045;
        float mCenter = 0.35 - rp.y * 0.22 + macroMeander;
        float sHalfW = max(0.72, 1.08 + 0.24 * cos(rp.y * 0.44 - 0.2) + microCove);
        float heroSpan = smoothstep(-18.5, -14.0, rp.y) * (1.0 - smoothstep(3.8, 5.4, rp.y));
        float distNorm = abs(rp.x - mCenter) / sHalfW;
        float streamDepth = (1.0 - distNorm * distNorm) * 0.26 * heroSpan - (1.0 - heroSpan) * 0.2;

        float bWarp = microCove * 0.85;
        float webD = (1.0 - clamp(length(rp - vec2(10.8, -2.8)) / (2.55 + bWarp), 0.0, 1.4)) * 0.22;
        float aboutD = (1.0 - clamp(length(rp - vec2(-8.6, -2.8)) / (2.85 + bWarp), 0.0, 1.4)) * 0.22;
        float gamesD = (1.0 - clamp(length(vec2((rp.x + 22.4) * 1.15, (rp.y + 3.2) * 0.62)) / (2.55 + bWarp), 0.0, 1.4)) * 0.21;
        float contactD = (1.0 - clamp(length(vec2((rp.x - 29.4) * 1.18, (rp.y + 3.4) * 0.48)) / (2.65 + bWarp), 0.0, 1.4)) * 0.22;

        float signedD = max(streamDepth, max(max(webD, aboutD), max(gamesD, contactD)));
        float chanMask = smoothstep(-0.015, 0.025, signedD);
        return vec2(chanMask, signedD);
      }

      float evalWaveCausticMono(vec2 p, float t) {
        vec2 warp = vec2(
          roadFbm2(p * 0.90 + vec2(t * 0.08, -t * 0.07)),
          roadFbm2(p * 0.90 + vec2(-5.2 - t * 0.07, 3.7 + t * 0.06))
        ) - 0.5;
        vec2 q = p * 2.75 + warp * 1.65;
        float w1 = sin(q.x * 2.1 + q.y * 1.4 - t * 1.05 + sin(q.y * 1.8 + t * 0.62) * 0.86);
        float w2 = sin(q.x * -1.6 + q.y * 2.3 + t * 0.88 + cos(q.x * 1.9 - t * 0.72) * 0.86);
        float w3 = sin((q.x + q.y) * 1.75 - t * 0.70);
        float cuspA = 1.0 - abs(w1 + w2 * 0.65) * 0.64;
        float cuspB = 1.0 - abs(w2 - w3 * 0.65) * 0.64;
        float f = clamp(cuspA * cuspB, 1e-4, 1.0);
        return pow(f, 5.4);
      }

      vec3 evalProjectedBedCausticsRGB(vec2 bedPos, float t) {
        vec2 disp = vec2(0.011, -0.008);
        float cR = evalWaveCausticMono(bedPos + disp, t);
        float cG = evalWaveCausticMono(bedPos, t);
        float cB = evalWaveCausticMono(bedPos - disp, t);
        return vec3(cR, cG, cB);
      }
      ` + shader.fragmentShader;

    // Anti-tiled dual-octave world-space sampling of real photogrammetry asphalt scan
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `#ifdef USE_MAP
        mat2 rot29 = mat2(0.8746, -0.4848, 0.4848, 0.8746);
        vec2 asphUvA = vRoadWp.xz * 0.46;
        vec2 asphUvB = (rot29 * vRoadWp.xz) * 0.19 + vec2(0.37, 0.71);
        float asphBlend = smoothstep(0.28, 0.72, roadFbm2(vRoadWp.xz * 0.31 + 2.4));
        vec3 scanAsphalt = mix(texture2D(map, asphUvA).rgb, texture2D(map, asphUvB).rgb, asphBlend);
        diffuseColor *= vec4(scanAsphalt * 0.45, 1.0);
      #endif`,
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      vec2 rp = vRoadWp.xz;
      float rCamDist = length(cameraPosition - vRoadWp);
      mat2 rot37 = mat2(0.7986, -0.6018, 0.6018, 0.7986);

      float mainCenter = 0.35 - rp.y * 0.22;
      float lx = rp.x - mainCenter;
      float mainDist = abs(lx);
      float crossCenter = -4.4 - rp.x * 0.145 - (1.0 - smoothstep(-24.0, -8.0, rp.x)) * 4.8;
      float crossDist = abs(rp.y - crossCenter);
      float gLx = rp.x - (-22.2 - (rp.y + 5.8) * 0.56);
      float gDist = abs(gLx);
      float gSpurSpan = smoothstep(-6.8, -5.6, rp.y) * (1.0 - smoothstep(4.5, 6.0, rp.y));
      float inGamesSpur = (1.0 - smoothstep(2.42, 2.62, gDist)) * gSpurSpan;
      float cLx = rp.x - (29.4 - (rp.y + 8.6) * 0.09);
      float cDist = abs(cLx);
      float cSpurSpan = smoothstep(-9.4, -8.2, rp.y) * (1.0 - smoothstep(6.2, 7.6, rp.y));
      float inContactSpur = (1.0 - smoothstep(2.38, 2.58, cDist)) * cSpurSpan;

      float inMain = 1.0 - smoothstep(2.58, 2.78, mainDist);
      float inCross = 1.0 - smoothstep(2.68, 2.88, crossDist);
      float roadMask = max(max(inMain, inCross), max(inGamesSpur, inContactSpur));

      float gamesSide = mix(100.0, gDist - 2.50, gSpurSpan);
      float contactSide = mix(100.0, cDist - 2.45, cSpurSpan);
      float sidewalkDist = min(min(mainDist - 2.65, crossDist - 2.75), min(gamesSide, contactSide));
      float sidewalkMask = (1.0 - roadMask) * (1.0 - smoothstep(2.4, 4.2, max(sidewalkDist, 0.0)));
      float outerEarthMask = clamp(1.0 - roadMask - sidewalkMask, 0.0, 1.0);

      vec2 crackWarp = vec2(roadNoise2(rp * 1.4), roadNoise2(rp * 1.4 + 9.2)) - 0.5;
      float crackA = roadVoronoiEdge(rp * 0.42 + crackWarp * 0.48);
      float crackB = roadVoronoiEdge(rp * 1.35 + crackWarp * 0.30 + 3.7) * (1.0 - smoothstep(10.0, 42.0, rCamDist));
      float crackMask = clamp(crackA + crackB * 0.65, 0.0, 1.0);
      float mossPatchNoise = roadNoise2(rp * 0.52 + 4.1) * 0.65 + roadNoise2(rp * 1.45 - 2.8) * 0.35;
      float mossInCracks = clamp((crackA * 0.85 + crackB * 0.48) * smoothstep(0.28, 0.74, mossPatchNoise), 0.0, 1.0);

      float patchMask = smoothstep(0.56, 0.72, roadNoise2(rp * 0.28 + 11.4));
      float wheelRut = clamp(
        (1.0 - smoothstep(0.22, 0.62, abs(mainDist - 1.32))) * inMain +
        (1.0 - smoothstep(0.22, 0.62, abs(crossDist - 1.38))) * inCross +
        (1.0 - smoothstep(0.22, 0.62, abs(gDist - 1.24))) * inGamesSpur +
        (1.0 - smoothstep(0.22, 0.62, abs(cDist - 1.22))) * inContactSpur,
        0.0,
        1.0
      );

      float wetPatch = smoothstep(0.46, 0.78, roadNoise2(rp * 0.28 + 3.2) * 0.62 + roadNoise2(rp * 0.78 - 4.5) * 0.38);
      float wetFilm = clamp(wheelRut * 0.82 + wetPatch * 0.62 + crackMask * 0.40 + uRainMix * 0.48, 0.0, 1.0);

      vec3 asphaltCol = diffuseColor.rgb * mix(1.0, 0.72, wheelRut * 0.75) * mix(1.0, 0.70, patchMask * 0.65);
      asphaltCol *= mix(1.0, 0.50, wetFilm * 0.82);
      asphaltCol = mix(asphaltCol, asphaltCol * 0.20, crackMask * 0.85);

      // Aged, cracked & chipped Japanese road markings
      float inMainBox = 1.0 - smoothstep(2.65, 3.05, mainDist);
      float inCrossBox = 1.0 - smoothstep(2.75, 3.15, crossDist);

      float mainDash = (1.0 - smoothstep(0.055, 0.088, mainDist))
                     * smoothstep(0.04, 0.16, sin(rp.y * 1.45))
                     * (1.0 - inCrossBox);
      float crossDash = (1.0 - smoothstep(0.055, 0.088, crossDist))
                      * smoothstep(0.04, 0.16, sin(rp.x * 1.45))
                      * (1.0 - inMainBox);
      float mainEdge = (1.0 - smoothstep(0.045, 0.075, abs(mainDist - 2.38))) * (1.0 - inCrossBox);
      float crossEdge = (1.0 - smoothstep(0.045, 0.075, abs(crossDist - 2.48))) * (1.0 - inMainBox);

      float zebraStripeM = 1.0 - smoothstep(0.18, 0.23, abs(fract(lx * 1.15) - 0.5));
      float crossBand1 = smoothstep(-2.85, -2.68, rp.y) * (1.0 - smoothstep(-1.05, -0.88, rp.y));
      float crossBand2 = smoothstep(-8.45, -8.28, rp.y) * (1.0 - smoothstep(-6.65, -6.48, rp.y));
      float zebraM = (crossBand1 + crossBand2) * zebraStripeM * (1.0 - smoothstep(2.15, 2.32, mainDist));

      float crossBand3 = smoothstep(8.95, 9.12, rp.x) * (1.0 - smoothstep(10.65, 10.82, rp.x)) * (1.0 - smoothstep(2.20, 2.38, crossDist));
      float zebraStripeC = 1.0 - smoothstep(0.18, 0.23, abs(fract((rp.y - crossCenter) * 1.15) - 0.5));
      float zebraC = crossBand3 * zebraStripeC;

      float stopBar = smoothstep(-0.66, -0.58, rp.y) * (1.0 - smoothstep(-0.38, -0.30, rp.y))
                    * smoothstep(-2.38, -2.28, lx) * (1.0 - smoothstep(-0.14, -0.04, lx));

      float gValid = smoothstep(-6.2, -5.2, rp.y) * (1.0 - smoothstep(4.2, 5.4, rp.y)) * (1.0 - inCrossBox);
      float cValid = smoothstep(-8.8, -7.8, rp.y) * (1.0 - smoothstep(5.8, 7.0, rp.y)) * (1.0 - inCrossBox);
      float zebraContact = smoothstep(-4.05, -3.88, rp.y) * (1.0 - smoothstep(-2.35, -2.18, rp.y))
                         * (1.0 - smoothstep(0.18, 0.23, abs(fract(cLx * 1.15) - 0.5)))
                         * (1.0 - smoothstep(2.05, 2.25, abs(cLx)));
      float contactEdge = (1.0 - smoothstep(0.045, 0.075, abs(cDist - 2.20))) * cValid;
      float gamesEdge = (1.0 - smoothstep(0.045, 0.075, abs(gDist - 2.24))) * gValid;
      float gamesDash = (1.0 - smoothstep(0.055, 0.088, gDist))
                      * smoothstep(0.04, 0.16, sin(rp.y * 1.45))
                      * gValid;
      float gamesStopBar = smoothstep(-2.35, -2.28, rp.y) * (1.0 - smoothstep(-2.14, -2.08, rp.y))
                         * (1.0 - smoothstep(2.05, 2.22, gDist)) * inGamesSpur;

      float paintChip = smoothstep(0.24, 0.72, roadNoise2(rp * 3.8 + 1.9)) * smoothstep(0.20, 0.68, roadNoise2(rp * 11.5 - 4.3));
      float paintRaw = clamp(
        mainDash + crossDash + mainEdge + crossEdge + zebraM + zebraC + stopBar +
        zebraContact + contactEdge + gamesEdge + gamesDash + gamesStopBar,
        0.0,
        1.0
      );
      vec2 bathyC = evalStreamBathymetry(rp);
      float chanMaskC = bathyC.x;
      float paintMask = clamp(paintRaw * (0.28 + 0.72 * paintChip) * (1.0 - mossInCracks * 0.90) * roadMask, 0.0, 0.90);
      vec3 weatheredPaint = vec3(0.21, 0.215, 0.198) * (0.72 + 0.28 * roadNoise2(rp * 9.0));
      asphaltCol = mix(asphaltCol, weatheredPaint, paintMask * (1.0 - chanMaskC * 0.75));

      float submergedMaskC = smoothstep(0.003, -0.008, vRoadWp.y);
      float bankCapillaryC = (1.0 - submergedMaskC) * (1.0 - smoothstep(0.001, 0.022, vRoadWp.y));

      asphaltCol *= mix(1.0, 0.36, bankCapillaryC);
      asphaltCol = mix(asphaltCol, vec3(0.018, 0.042, 0.015), mossInCracks * 0.86 * (1.0 - submergedMaskC));

      // Sidewalks & Photogrammetry Forest Bank Humus/Moss
      vec2 tileUv = vec2(lx, rp.y) * 0.82;
      vec2 tileDist = abs(fract(tileUv) - 0.5);
      float jointMask = 1.0 - smoothstep(0.455, 0.485, max(tileDist.x, tileDist.y));
      vec3 sidewalkCol = diffuseColor.rgb * vec3(0.86, 0.84, 0.80);
      float sidewalkMoss = smoothstep(0.30, 0.72, mossPatchNoise);
      sidewalkCol = mix(sidewalkCol, sidewalkCol * 0.36, crackMask * 0.68);
      sidewalkCol = mix(sidewalkCol, vec3(0.020, 0.044, 0.016), clamp(jointMask * 0.85 + sidewalkMoss * 0.55, 0.0, 0.92));
      sidewalkCol *= mix(1.0, 0.40, bankCapillaryC);

      float bankTileMix = smoothstep(0.28, 0.72, roadFbm2(rp * 0.34 - 5.1));
      vec3 scanBank = mix(
        texture2D(uBankAlbedo, rp * 0.52).rgb,
        texture2D(uBankAlbedo, (rot37 * rp) * 0.23 + vec2(0.41, 0.19)).rgb,
        bankTileMix
      ) * 0.44;
      scanBank *= mix(1.0, 0.40, bankCapillaryC);

      vec3 dryTerrain = asphaltCol * roadMask + sidewalkCol * sidewalkMask + scanBank * outerEarthMask;
      dryTerrain *= mix(1.0, 0.60, uRainMix * roadMask * (1.0 - submergedMaskC));

      // Recessed 3D Photogrammetry Creek Riverbed (pebbles, water-worn cobbles & wet sand)
      float bedTileMix = smoothstep(0.26, 0.74, roadFbm2(rp * 0.45 + 7.3));
      vec3 scanRiverbed = mix(
        texture2D(uRiverbedAlbedo, rp * 0.86).rgb,
        texture2D(uRiverbedAlbedo, (rot37 * rp) * 0.41 + vec2(0.63, 0.29)).rgb,
        bedTileMix
      ) * 0.82;
      // Subtle aquatic moss near shallow stream edges
      float subMoss = smoothstep(0.54, 0.82, roadFbm2(rp * 1.45 + 4.8)) * (1.0 - smoothstep(0.02, 0.14, -vRoadWp.y));
      scanRiverbed = mix(scanRiverbed, vec3(0.016, 0.042, 0.020), subMoss * 0.50);

      float channelBedWeight = clamp(
        chanMaskC * smoothstep(0.014, -0.024, vRoadWp.y) +
        (1.0 - chanMaskC) * smoothstep(-0.004, -0.055, vRoadWp.y) * 0.42,
        0.0,
        0.96
      );
      vec3 finalAlbedo = mix(dryTerrain, scanRiverbed, channelBedWeight);
      // Ångström-Lekner underwater wet index-matching darkening (preserves rich mineral pebble detail!)
      finalAlbedo *= mix(1.0, 0.82, submergedMaskC);
      diffuseColor.rgb = finalAlbedo;`,
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `float roughnessFactor = roughness;
      vec2 rpR = vRoadWp.xz;
      mat2 rot37R = mat2(0.7986, -0.6018, 0.6018, 0.7986);
      #ifdef USE_ROUGHNESSMAP
        float rAsph = texture2D(roughnessMap, rpR * 0.46).g;
        roughnessFactor *= rAsph;
      #endif
      float mainDistR = abs(rpR.x - (0.35 - rpR.y * 0.22));
      float crossCenterR = -4.4 - rpR.x * 0.145 - (1.0 - smoothstep(-24.0, -8.0, rpR.x)) * 4.8;
      float crossDistR = abs(rpR.y - crossCenterR);
      float gDistR = abs(rpR.x - (-22.2 - (rpR.y + 5.8) * 0.56));
      float gSpanR = smoothstep(-6.8, -5.6, rpR.y) * (1.0 - smoothstep(4.5, 6.0, rpR.y));
      float inGamesSpurR = (1.0 - smoothstep(2.42, 2.62, gDistR)) * gSpanR;
      float cDistR = abs(rpR.x - (29.4 - (rpR.y + 8.6) * 0.09));
      float cSpanR = smoothstep(-9.4, -8.2, rpR.y) * (1.0 - smoothstep(6.2, 7.6, rpR.y));
      float inContactSpurR = (1.0 - smoothstep(2.38, 2.58, cDistR)) * cSpanR;
      float inMainR = 1.0 - smoothstep(2.58, 2.78, mainDistR);
      float inCrossR = 1.0 - smoothstep(2.68, 2.88, crossDistR);
      float roadMaskR = max(max(inMainR, inCrossR), max(inGamesSpurR, inContactSpurR));
      float sidewalkDistR = min(
        min(mainDistR - 2.65, crossDistR - 2.75),
        min(mix(100.0, gDistR - 2.50, gSpanR), mix(100.0, cDistR - 2.45, cSpanR))
      );
      float sidewalkMaskR = (1.0 - roadMaskR) * (1.0 - smoothstep(2.4, 4.2, max(sidewalkDistR, 0.0)));
      float outerEarthMaskR = clamp(1.0 - roadMaskR - sidewalkMaskR, 0.0, 1.0);
      float mossNoiseR = roadNoise2(rpR * 0.52 + 4.1) * 0.65 + roadNoise2(rpR * 1.45 - 2.8) * 0.35;
      float wetRutR = clamp(
        (1.0 - smoothstep(0.22, 0.62, abs(mainDistR - 1.32))) * inMainR +
        (1.0 - smoothstep(0.22, 0.62, abs(crossDistR - 1.38))) * inCrossR +
        (1.0 - smoothstep(0.22, 0.62, abs(gDistR - 1.24))) * inGamesSpurR +
        (1.0 - smoothstep(0.22, 0.62, abs(cDistR - 1.22))) * inContactSpurR,
        0.0,
        1.0
      );
      float wetPatchR = smoothstep(0.46, 0.78, roadNoise2(rpR * 0.28 + 3.2) * 0.62 + roadNoise2(rpR * 0.78 - 4.5) * 0.38);
      float wetFilmR = clamp(wetRutR * 0.82 + wetPatchR * 0.62 + uRainMix * 0.48, 0.0, 1.0);

      vec2 bathyR = evalStreamBathymetry(rpR);
      float chanMaskR = bathyR.x;
      float submergedMaskR = smoothstep(0.003, -0.008, vRoadWp.y);
      float bankCapillaryR = (1.0 - submergedMaskR) * (1.0 - smoothstep(0.001, 0.022, vRoadWp.y));
      float mossCrkR = smoothstep(0.38, 0.74, mossNoiseR) * (1.0 - chanMaskR);

      float dryAsphaltR = clamp(roughnessFactor, 0.84, 0.95);
      float dampRoadR = mix(dryAsphaltR, clamp(roughnessFactor * 0.46, 0.28, 0.44), wetFilmR * 0.82);
      dampRoadR = mix(dampRoadR, 0.20, bankCapillaryR);
      float drySidewalkR = mix(clamp(roughnessFactor, 0.86, 0.96), 0.38, uRainMix * 0.65);
      float rFinal = mix(dampRoadR, drySidewalkR, sidewalkMaskR);
      rFinal = mix(rFinal, 0.95, clamp(outerEarthMaskR + mossCrkR * 0.68, 0.0, 1.0));
      rFinal = mix(rFinal, 0.22, uRainMix * roadMaskR * 0.72);

      // Underwater bed roughness: pores filled with water (no air-film mirror glare underwater!)
      float rBed = texture2D(uRiverbedRough, rpR * 0.86).g;
      rFinal = mix(rFinal, clamp(rBed, 0.72, 0.90), submergedMaskR);
      roughnessFactor = rFinal;`,
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_maps>',
      `vec3 geoWorldN = vRoadWn / max(length(vRoadWn), 1e-4);
      mat2 rot29N = mat2(0.8746, -0.4848, 0.4848, 0.8746);
      vec2 nAsphA = texture2D(normalMap, rpR * 0.46).xy * 2.0 - 1.0;
      vec2 nAsphB = texture2D(normalMap, (rot29N * rpR) * 0.19 + vec2(0.37, 0.71)).xy * 2.0 - 1.0;
      vec2 nAsph = mix(nAsphA, nAsphB, 0.42) * 1.15;

      vec2 nBankA = texture2D(uBankNormal, rpR * 0.52).xy * 2.0 - 1.0;
      vec2 nBankB = texture2D(uBankNormal, (rot37R * rpR) * 0.23 + vec2(0.41, 0.19)).xy * 2.0 - 1.0;
      vec2 nBank = mix(nBankA, nBankB, 0.42) * 1.15;

      vec2 nBedA = texture2D(uRiverbedNormal, rpR * 0.86).xy * 2.0 - 1.0;
      vec2 nBedB = texture2D(uRiverbedNormal, (rot37R * rpR) * 0.41 + vec2(0.63, 0.29)).xy * 2.0 - 1.0;
      vec2 nBed = mix(nBedA, nBedB, 0.45) * 1.35;

      float bedNWeight = clamp(
        chanMaskR * smoothstep(0.014, -0.024, vRoadWp.y) +
        (1.0 - chanMaskR) * smoothstep(-0.004, -0.055, vRoadWp.y) * 0.42,
        0.0,
        0.96
      );
      vec2 dryPert = mix(nAsph, nBank, outerEarthMaskR);
      vec2 totPert = mix(dryPert, nBed, bedNWeight);
      vec3 rawWorldPertN = geoWorldN + vec3(totPert.x, 0.0, totPert.y) * 0.85;
      vec3 worldPerturbedN = rawWorldPertN / max(length(rawWorldPertN), 1e-4);
      vec3 rawRoadViewN = (viewMatrix * vec4(worldPerturbedN, 0.0)).xyz;
      normal = (rawRoadViewN / max(length(rawRoadViewN), 1e-4)) * faceDirection;`,
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_physical_fragment>',
      `#include <lights_physical_fragment>
      #ifdef USE_CLEARCOAT
        float mossClearMask = clamp(outerEarthMaskR + mossCrkR * 0.75, 0.0, 1.0);
        float dampAsphaltCoat = clamp(max(bankCapillaryR * 0.68, smoothstep(0.45, 0.92, wetFilmR) * 0.40 + uRainMix * roadMaskR * 0.55), 0.0, 0.86);
        material.clearcoat = dampAsphaltCoat * (1.0 - mossClearMask) * (1.0 - submergedMaskR);
        material.clearcoatRoughness = clamp(mix(0.24, 0.10, bankCapillaryR) * mix(1.0, 0.75, uRainMix), 0.06, 0.92);
      #endif`,
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_fragment_end>',
      `#include <lights_fragment_end>
      vec3 rawRoadV = cameraPosition - vRoadWp;
      vec3 roadViewDir = rawRoadV / max(length(rawRoadV), 1e-4);

      // A) Damp non-submerged tarmac grazing reflection (disabled during reflection pre-pass)
      float dampOnlyMask = clamp(max(wetFilmR, bankCapillaryR) * (1.0 - submergedMaskR) * (roadMaskR + sidewalkMaskR * 0.5), 0.0, 1.0);
      reflectedLight.directSpecular *= mix(0.26, 0.04, max(dampOnlyMask * 0.7, submergedMaskR));
      reflectedLight.indirectSpecular *= (1.0 - submergedMaskR * 0.88);
      if (uInReflPass < 0.5 && vReflProj.w > 0.05 && dampOnlyMask > 0.02) {
        vec3 rawInvN = inverseTransformDirection(normal, viewMatrix);
        vec3 worldPertN = rawInvN / max(length(rawInvN), 1e-4);
        float dampFres = 0.04 + 0.96 * pow(max(1.0 - clamp(roadViewDir.y, 0.0, 1.0), 1e-4), 4.2);
        vec2 dampUv = vReflProj.xy / max(vReflProj.w, 1e-3) + worldPertN.xz * 0.030;
        float spY = roughnessFactor * roughnessFactor * 0.048;
        vec3 dRefl = (
          texture2D(uReflMap, clamp(dampUv, 0.002, 0.998)).rgb * 0.50 +
          texture2D(uReflMap, clamp(dampUv + vec2(0.0, spY), 0.002, 0.998)).rgb * 0.25 +
          texture2D(uReflMap, clamp(dampUv - vec2(0.0, spY), 0.002, 0.998)).rgb * 0.25
        ) * dampFres * mix(0.14, 0.48, dampOnlyMask);
        #ifdef USE_CLEARCOAT
          clearcoatSpecularIndirect = mix(clearcoatSpecularIndirect, clamp(dRefl, vec3(0.0), vec3(16.0)), dampOnlyMask * 0.82);
        #endif
      }

      // B) Real 3D Projected Underwater Wave Caustics + Snell Sky-Window Shallow Downwelling on Recessed Riverbed
      if (submergedMaskR > 0.01) {
        float wCamD = length(cameraPosition - vRoadWp);
        float bedDepth = max(0.0, -vRoadWp.y);
        // 97-degree Snell overhead sky window illuminates shallow 1..11cm pebbles clearly before Beer-Lambert absorbs deeper pools!
        vec3 shallowSkyWindow = diffuseColor.rgb * vec3(0.46, 0.64, 0.72) * exp(-bedDepth * 8.5) * submergedMaskR;
        reflectedLight.indirectDiffuse += shallowSkyWindow;
        if (wCamD < 22.0) {
          float depthFocus = smoothstep(0.004, 0.045, bedDepth) * exp(-bedDepth * 4.4);
          float nearCaust = 1.0 - smoothstep(6.0, 21.0, wCamD);
          float directLum = dot(reflectedLight.directDiffuse, vec3(7.5));
          float shadowGate = clamp(0.28 + directLum, 0.28, 1.35);
          float goboPool = 0.40 + 0.60 * smoothstep(
            -0.25,
            0.75,
            sin(rpR.x * 0.44 + rpR.y * 0.35 + 0.7) * cos(rpR.y * 0.32 - rpR.x * 0.26 + 0.3)
          );
          float lNear =
            1.0 / (1.0 + dot(vRoadWp - vec3(3.4, 0.55, -2.5), vRoadWp - vec3(3.4, 0.55, -2.5)) * 0.34) +
            1.0 / (1.0 + dot(vRoadWp - vec3(-2.7, 0.52, -2.1), vRoadWp - vec3(-2.7, 0.52, -2.1)) * 0.34) +
            1.0 / (1.0 + dot(vRoadWp - vec3(10.4, 0.55, -2.8), vRoadWp - vec3(10.4, 0.55, -2.8)) * 0.30);
          vec3 caustTint = mix(vec3(0.32, 0.68, 0.82), vec3(0.96, 0.70, 0.40), clamp(lNear * 1.4, 0.0, 0.75));
          vec3 caustAdd = evalProjectedBedCausticsRGB(rpR, uTime)
                        * caustTint
                        * (depthFocus * nearCaust * goboPool * shadowGate * mix(0.068, 0.018, uRainMix) * submergedMaskR);
          reflectedLight.indirectDiffuse += caustAdd;
        }
      }`,
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      vec2 rpG = vRoadWp.xz;
      vec3 rawRV = cameraPosition - vRoadWp;
      float camDG = length(rawRV);
      vec3 rV = rawRV / max(camDG, 1e-4);
      float glintSurface = clamp(roadMaskR + sidewalkMaskR * 0.35, 0.0, 1.0) * (1.0 - mossCrkR * 0.92) * (1.0 - submergedMaskR);

      vec2 uvB = rpG * 82.0;
      vec2 cellB = floor(uvB);
      vec2 fB = fract(uvB);
      vec2 ptB = 0.22 + 0.56 * roadHash22(cellB + 13.9);
      float dotB = exp(-dot(fB - ptB, fB - ptB) * 48.0);
      vec2 jitB = roadHash22(cellB + 11.7) - 0.5;
      vec3 mNB = normalize(vec3(jitB.x * 1.55, 1.0, jitB.y * 1.55));

      vec3 coronaL = normalize(vec3(0.26, 0.24, -0.94));
      vec3 rawRH = rV + coronaL;
      vec3 rH = rawRH / max(length(rawRH), 1e-4);
      float nearGlint = 1.0 - smoothstep(2.0, 20.0, camDG);
      float grazingFres = pow(max(1.0 - clamp(rV.y, 0.0, 1.0), 1e-4), 2.8);
      float pinB = pow(max(dot(mNB, rH), 1e-4), 140.0) * smoothstep(0.68, 0.97, roadHash21(cellB + 17.3)) * dotB;
      totalEmissiveRadiance += vec3(0.65, 1.10, 1.50) * pinB * nearGlint * grazingFres * glintSurface * 0.16;`,
    );
  };

  const groundGeom = buildTopographicRoadGeometry();
  const roadMesh = new THREE.Mesh(groundGeom, roadMat);
  roadMesh.name = 'Abandoned_Asphalt_Road';
  roadMesh.position.y = 0;
  roadMesh.receiveShadow = true;

  // --- 2. Physical Broken Granite/Concrete Curbstones & Cracked Sidewalk Slabs ---
  const mossyConcreteMat = createPhotorealStoneMaterial('M_Road_BrokenCurbConcrete', 0.95, stoneTex, 0.72);
  const metalFixtureMat = new THREE.MeshStandardMaterial({
    name: 'M_Road_CastIron_Fixture',
    color: new THREE.Color('#2c2825'),
    map: metalTex.albedoMap,
    normalMap: metalTex.normalMap,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: metalTex.roughnessMap,
    roughness: 0.76,
    metalness: 0.58,
    envMapIntensity: 0.60,
  });

  const curbParts: THREE.BufferGeometry[] = [];
  const sidewalkParts: THREE.BufferGeometry[] = [];
  const fixtureParts: THREE.BufferGeometry[] = [];
  const curbAnchorPositions: { x: number; z: number }[] = [];

  const mainYaw = Math.atan(0.22); // Follows roadCenterX(z) = 0.35 - z * 0.22 slope
  for (let z = 4.6; z >= -24.5; z -= 1.12) {
    const cx = roadCenterX(z);
    for (const side of [-1, 1] as const) {
      const kx = cx + side * 2.74;
      if (Math.abs(z - crossCenterZ(kx)) < 3.05) continue;
      if (rng() < 0.13) continue; // Missing broken curb gap reclaimed by weeds
      const curb = buildBeveledStoneBox(0.22, 0.16, 1.02);
      curb.rotateY(mainYaw + (rng() - 0.5) * 0.09);
      curb.rotateX((rng() - 0.5) * 0.08);
      curb.rotateZ((rng() - 0.5) * 0.10);
      const tx = kx + (rng() - 0.5) * 0.05;
      curb.translate(tx, evalRoadSurfaceY(tx, z) + 0.055 + (rng() - 0.5) * 0.025, z);
      curbParts.push(curb);
      curbAnchorPositions.push({ x: kx, z });
    }
  }

  // Cross-street broken curbs near 03 Games, 04 About, 02 Web & 05 Contact
  for (const [xStart, xEnd] of [
    [-25.0, -16.2],
    [-14.8, -5.2],
    [6.2, 16.4],
    [25.5, 35.8],
  ] as const) {
    for (let x = xStart; x <= xEnd; x += 1.15) {
      const cz = crossCenterZ(x);
      for (const side of [-1, 1] as const) {
        const kz = cz + side * 2.84;
        if (Math.abs(x - roadCenterX(kz)) < 3.0) continue;
        if (rng() < 0.16) continue;
        const curb = buildBeveledStoneBox(1.04, 0.16, 0.22);
        curb.rotateY(0.145 + (rng() - 0.5) * 0.10);
        curb.rotateX((rng() - 0.5) * 0.08);
        curb.rotateZ((rng() - 0.5) * 0.08);
        const tz = kz + (rng() - 0.5) * 0.05;
        curb.translate(x, evalRoadSurfaceY(x, tz) + 0.055 + (rng() - 0.5) * 0.025, tz);
        curbParts.push(curb);
        curbAnchorPositions.push({ x, z: kz });
      }
    }
  }

  // Approach-spur broken curbstones along 05 Contact and 03 Games
  const contactYaw = Math.atan(-0.09);
  for (let z = 2.6; z >= -5.0; z -= 1.15) {
    const cx = contactSpurCenterX(z);
    for (const side of [-1, 1] as const) {
      const kx = cx + side * 2.60;
      if (Math.abs(z - crossCenterZ(kx)) < 3.05) continue;
      if (rng() < 0.14) continue;
      const curb = buildBeveledStoneBox(0.22, 0.16, 1.02);
      curb.rotateY(contactYaw + (rng() - 0.5) * 0.10);
      curb.rotateX((rng() - 0.5) * 0.08);
      curb.rotateZ((rng() - 0.5) * 0.10);
      const tx = kx + (rng() - 0.5) * 0.05;
      curb.translate(tx, evalRoadSurfaceY(tx, z) + 0.055 + (rng() - 0.5) * 0.025, z);
      curbParts.push(curb);
      curbAnchorPositions.push({ x: kx, z });
    }
  }

  const gamesYaw = Math.atan(-0.56);
  for (let z = 2.0; z >= -2.0; z -= 1.15) {
    const cx = gamesSpurCenterX(z);
    for (const side of [-1, 1] as const) {
      const kx = cx + side * 2.62;
      if (Math.abs(z - crossCenterZ(kx)) < 3.05) continue;
      if (Math.hypot(kx - -26.5, z - 1.5) < 2.4) continue;
      if (rng() < 0.16) continue;
      const curb = buildBeveledStoneBox(0.22, 0.16, 1.02);
      curb.rotateY(gamesYaw + (rng() - 0.5) * 0.10);
      curb.rotateX((rng() - 0.5) * 0.08);
      curb.rotateZ((rng() - 0.5) * 0.10);
      const tx = kx + (rng() - 0.5) * 0.05;
      curb.translate(tx, evalRoadSurfaceY(tx, z) + 0.055 + (rng() - 0.5) * 0.025, z);
      curbParts.push(curb);
      curbAnchorPositions.push({ x: kx, z });
    }
  }

  // Cracked, root-heaved concrete sidewalk slab islands along main avenue & landmark edges
  for (let z = 3.6; z >= -18.0; z -= 1.48) {
    const cx = roadCenterX(z);
    for (const side of [-1, 1] as const) {
      const sx = cx + side * 3.72;
      if (Math.abs(z - crossCenterZ(sx)) < 3.25) continue;
      if (rng() < 0.24) continue;
      const slab = buildBeveledStoneBox(1.38, 0.11, 1.24, 0.015);
      slab.rotateY(mainYaw + (rng() - 0.5) * 0.10);
      slab.rotateX((rng() - 0.5) * 0.09);
      slab.rotateZ((rng() - 0.5) * 0.09);
      const tx = sx + (rng() - 0.5) * 0.08;
      slab.translate(tx, evalRoadSurfaceY(tx, z) + 0.036 + (rng() - 0.5) * 0.020, z);
      sidewalkParts.push(slab);
    }
  }

  // Cast-iron gutter storm-drain grates (9)
  const gratePositions: readonly [number, number][] = [
    [-2.02, 0.6],
    [3.22, -1.6],
    [-1.65, -5.8],
    [4.45, -8.2],
    [10.4, -3.5],
    [14.2, -4.1],
    [-9.2, -3.4],
    [-20.8, -3.8],
    [27.2, -5.6],
  ];
  for (const [gx, gz] of gratePositions) {
    const yaw = Math.abs(gx) < 5 ? mainYaw : 0.145;
    const gm = new THREE.Matrix4()
      .makeTranslation(gx, evalRoadSurfaceY(gx, gz) + 0.008, gz)
      .multiply(new THREE.Matrix4().makeRotationY(yaw));
    const frameL = new THREE.BoxGeometry(0.05, 0.018, 0.68);
    frameL.translate(-0.18, 0, 0);
    const frameR = new THREE.BoxGeometry(0.05, 0.018, 0.68);
    frameR.translate(0.18, 0, 0);
    for (const f of [frameL, frameR]) {
      f.applyMatrix4(gm);
      fixtureParts.push(f);
    }
    for (let b = -0.26; b <= 0.26; b += 0.105) {
      const bar = new THREE.BoxGeometry(0.32, 0.014, 0.036);
      bar.translate(0, 0.004, b);
      bar.applyMatrix4(gm);
      fixtureParts.push(bar);
    }
  }

  // Embossed circular iron utility manhole covers embedded in asphalt (7 — clear of central Hero mirror stream!)
  const manholePositions: readonly [number, number][] = [
    [-1.92, -2.35],
    [2.85, -7.8],
    [4.45, -14.2],
    [9.25, -5.4],
    [-7.40, -5.4],
    [-23.4, -2.6],
    [30.6, -8.8],
  ];
  for (const [mx, mz] of manholePositions) {
    const gy = evalRoadSurfaceY(mx, mz);
    const outer = new THREE.CylinderGeometry(0.36, 0.38, 0.016, 18);
    outer.translate(mx, gy + 0.008, mz);
    const inner = new THREE.CylinderGeometry(0.31, 0.31, 0.020, 16);
    inner.translate(mx, gy + 0.009, mz);
    const ring = new THREE.TorusGeometry(0.22, 0.012, 6, 18);
    ring.rotateX(Math.PI * 0.5);
    ring.translate(mx, gy + 0.019, mz);
    fixtureParts.push(outer, inner, ring);
  }

  // Weathered Japanese W-Beam steel roadside guardrails along outer shoulders (12 spans + 36 I-beam posts)
  const guardrailSpecs: readonly [number, number, number, number, number][] = [
    // [x, z, length, yaw, leanZ]
    [-3.15, -9.2, 2.8, mainYaw + 0.04, -0.08],
    [-4.85, -16.8, 3.2, mainYaw - 0.05, 0.11],
    [4.65, -8.8, 2.8, mainYaw - 0.03, 0.09],
    [6.35, -16.4, 3.2, mainYaw + 0.06, -0.07],
    [8.20, -2.2, 2.4, Math.PI * 0.5 + 0.14, 0.08],
    [16.20, -3.4, 2.6, Math.PI * 0.5 + 0.14, -0.10],
    [-14.20, -2.6, 2.4, Math.PI * 0.5 + 0.14, -0.08],
    [-14.60, -8.8, 2.6, Math.PI * 0.5 + 0.14, 0.09],
    [-19.20, -3.4, 2.6, gamesYaw, 0.10],
    [-25.60, -3.8, 2.4, gamesYaw + 0.06, -0.09],
    [26.55, -3.2, 2.8, contactYaw, -0.08],
    [32.45, -4.4, 2.8, contactYaw - 0.05, 0.09],
  ];
  for (const [gx, gz, glen, gyaw, glean] of guardrailSpecs) {
    const gMat = new THREE.Matrix4()
      .makeTranslation(gx, -0.04, gz)
      .multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.03 * glean, gyaw, glean)));
    for (const pFrac of [-0.38, 0.0, 0.38]) {
      const post = new THREE.BoxGeometry(0.065, 0.68, 0.085);
      post.translate(0, 0.34, pFrac * glen);
      post.applyMatrix4(gMat);
      fixtureParts.push(post);
    }
    // Corrugated W-beam upper & lower wave rails
    for (const railY of [0.46, 0.58]) {
      const rail = new THREE.BoxGeometry(0.042, 0.095, glen);
      rail.translate(gx < 2 ? 0.045 : -0.045, railY, 0);
      rail.applyMatrix4(gMat);
      fixtureParts.push(rail);
    }
  }

  // Exposed bent rusted concrete rebar stubs jutting from broken curbstone ends (52)
  const microRng = seededRng(90421);
  if (curbAnchorPositions.length > 0) {
    const rebarCount = 52;
    const step = Math.max(1, Math.floor(curbAnchorPositions.length / rebarCount));
    for (let r = 0; r < rebarCount; r++) {
      const c = curbAnchorPositions[(r * step + r) % curbAnchorPositions.length];
      const rod = new THREE.CylinderGeometry(0.008, 0.008, 0.22 + microRng() * 0.09, 5);
      rod.rotateX(Math.PI * 0.5 + (microRng() - 0.5) * 0.42);
      rod.rotateY(microRng() * Math.PI * 2);
      rod.rotateZ((microRng() - 0.5) * 0.35);
      rod.translate(c.x + (microRng() - 0.5) * 0.08, 0.065 + microRng() * 0.035, c.z + (microRng() - 0.5) * 0.12);
      fixtureParts.push(rod);
    }
  }

  // Raised reflective cat's-eye road studs (道路鋲) embedded along lane lines (48)
  const studLensParts: THREE.BufferGeometry[] = [];
  const studSpots: [number, number, number][] = [];
  for (let z = 3.4; z >= -20.8; z -= 1.65) {
    // Keep road studs strictly along outer dry lane edges so rectangular boxes never float inside the central stream!
    if (microRng() >= 0.28) {
      const side = Math.round(z) % 2 === 0 ? -1 : 1;
      studSpots.push([roadCenterX(z) + side * 2.38, z, mainYaw]);
    }
  }
  for (const z of [0.8, -0.6, -2.0, -3.4, -4.8]) {
    if (microRng() >= 0.15) {
      const side = Math.round(z) % 2 === 0 ? -1 : 1;
      studSpots.push([gamesSpurCenterX(z) + side * 2.24, z, gamesYaw]);
    }
  }
  for (const z of [2.0, 0.4, -1.2, -2.8, -4.4, -6.0, -7.6]) {
    if (microRng() >= 0.15) {
      const side = Math.round(z) % 2 === 0 ? -1 : 1;
      studSpots.push([contactSpurCenterX(z) + side * 2.20, z, contactYaw]);
    }
  }
  for (const [sx, sz, yaw] of studSpots.slice(0, 48)) {
    const clearOfManhole = manholePositions.every(([mx, mz]) => Math.hypot(sx - mx, sz - mz) > 0.65);
    if (!clearOfManhole) continue;
    const sm = new THREE.Matrix4()
      .makeTranslation(sx, evalRoadSurfaceY(sx, sz), sz)
      .multiply(new THREE.Matrix4().makeRotationY(yaw));
    const body = buildBeveledStoneBox(0.11, 0.020, 0.11, 0.0015);
    body.translate(0, 0.010, 0);
    body.applyMatrix4(sm);
    fixtureParts.push(body);

    for (const dir of [-1, 1] as const) {
      const lens = new THREE.BoxGeometry(0.072, 0.010, 0.018);
      lens.rotateX(dir * 0.22);
      lens.translate(0, 0.016, dir * 0.036);
      lens.applyMatrix4(sm);
      studLensParts.push(lens);
    }
  }

  const studLensMat = new THREE.MeshPhysicalMaterial({
    name: 'M_Road_CatEye_Lens',
    color: new THREE.Color('#b8741c'),
    emissive: new THREE.Color('#ff8c24'),
    emissiveIntensity: 0.20,
    roughness: 0.04,
    metalness: 0.35,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    reflectivity: 1.0,
    envMapIntensity: 2.5,
  });

  const curbsMesh = new THREE.Mesh(mergeGeometriesSimple(curbParts), mossyConcreteMat);
  curbsMesh.name = 'Road_Broken_Curbs';
  curbsMesh.castShadow = true;
  curbsMesh.receiveShadow = true;

  const sidewalksMesh = new THREE.Mesh(mergeGeometriesSimple(sidewalkParts), mossyConcreteMat);
  sidewalksMesh.name = 'Road_Cracked_Sidewalks';
  sidewalksMesh.castShadow = true;
  sidewalksMesh.receiveShadow = true;

  const fixturesMesh = new THREE.Mesh(mergeGeometriesSimple(fixtureParts), metalFixtureMat);
  fixturesMesh.name = 'Road_CastIron_Fixtures';
  fixturesMesh.receiveShadow = true;

  const roadStudLensMesh = new THREE.Mesh(mergeGeometriesSimple(studLensParts), studLensMat);
  roadStudLensMesh.name = 'Road_CatEye_StudLenses';
  roadStudLensMesh.receiveShadow = true;

  // --- 3. Instanced Broken Asphalt Chunks, Gutter Gravel, True-3D Curled Fallen Leaves & Twigs ---
  const chunkGeom = buildAsphaltChunkGeometry();
  const gravelGeom = new THREE.DodecahedronGeometry(1, 0);
  gravelGeom.scale(1.12, 0.48, 0.88);
  gravelGeom.computeVertexNormals();

  const CHUNK_COUNT = 920;
  const GRAVEL_COUNT = 1500;
  const LEAF_COUNT = 2200;
  const TWIG_COUNT = 620;

  const chunkInst = new THREE.InstancedMesh(chunkGeom, mossyConcreteMat, CHUNK_COUNT);
  chunkInst.name = 'Road_Broken_Asphalt_Chunks';
  chunkInst.castShadow = true;
  chunkInst.receiveShadow = true;
  chunkInst.frustumCulled = false;

  const gravelInst = new THREE.InstancedMesh(gravelGeom, mossyConcreteMat, GRAVEL_COUNT);
  gravelInst.name = 'Road_Micro_Gravel';
  gravelInst.receiveShadow = true;
  gravelInst.frustumCulled = false;

  const sampleCurbGutterPos = (spread = 0.48, fgLaneFrac = 0.08): [number, number] => {
    if (curbAnchorPositions.length > 0 && rng() >= fgLaneFrac) {
      const c = curbAnchorPositions[Math.floor(rng() * curbAnchorPositions.length)];
      return [c.x + (rng() - 0.5) * spread * 2, c.z + (rng() - 0.5) * spread * 2];
    }
    // Foreground asphalt shoulder zones (keep central meandering mirror stream unobstructed!)
    const zoneRoll = rng();
    if (zoneRoll < 0.55) {
      const rz = 3.2 - rng() * 10.7; // z in [-7.5, +3.2]
      const streamC = roadCenterX(rz) + Math.sin(rz * 0.36 + 0.45) * 0.62;
      const side = rng() < 0.5 ? -1 : 1;
      const rx = streamC + side * (1.28 + rng() * 1.45);
      return [rx, rz];
    }
    if (zoneRoll < 0.78) {
      const rz = 0.5 - rng() * 5.2; // 03 Games spur foreground
      return [gamesSpurCenterX(rz) + (rng() - 0.5) * 4.0, rz];
    }
    const rz = 1.6 - rng() * 6.8; // 05 Contact spur foreground
    return [contactSpurCenterX(rz) + (rng() - 0.5) * 3.8, rz];
  };

  const instDummy = new THREE.Object3D();
  for (let i = 0; i < CHUNK_COUNT; i++) {
    const [cx, cz] = sampleCurbGutterPos(0.50, 0.12);
    const distScale = cz < -10 ? 0.62 : 1.0;
    const sc = (0.05 + rng() * 0.13) * distScale;
    instDummy.position.set(cx, evalRoadSurfaceY(cx, cz) + 0.006 + rng() * 0.012, cz);
    instDummy.rotation.set((rng() - 0.5) * 0.25, rng() * Math.PI * 2, (rng() - 0.5) * 0.25);
    instDummy.scale.set(sc * (0.85 + rng() * 0.4), sc * (0.52 + rng() * 0.45), sc * (0.85 + rng() * 0.4));
    instDummy.updateMatrix();
    chunkInst.setMatrixAt(i, instDummy.matrix);
  }
  chunkInst.instanceMatrix.needsUpdate = true;

  for (let i = 0; i < GRAVEL_COUNT; i++) {
    const [gx, gz] = sampleCurbGutterPos(0.68, 0.22);
    const sc = 0.014 + rng() * 0.030;
    instDummy.position.set(gx, evalRoadSurfaceY(gx, gz) + 0.004, gz);
    instDummy.rotation.set(rng() * 0.4, rng() * Math.PI * 2, rng() * 0.4);
    instDummy.scale.set(sc, sc * 0.7, sc);
    instDummy.updateMatrix();
    gravelInst.setMatrixAt(i, instDummy.matrix);
  }
  gravelInst.instanceMatrix.needsUpdate = true;

  // Sculpted 3D curled autumn leaf clusters resting in curb gutters & wet tarmac seams
  const leafGeom = build3DCurledFallenLeavesGeometry();
  const leafMat = new THREE.ShaderMaterial({
    name: 'M_Road_FallenLeaves_Volumetric3D',
    side: THREE.DoubleSide,
    uniforms: leafUniforms,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWp;
      varying vec3 vWn;
      varying float vLeafSeed;
      void main() {
        vUv = uv;
        vec4 instOrigin = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        vLeafSeed = fract(sin(dot(instOrigin.xz, vec2(12.9898, 78.233))) * 43758.5453);
        vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vWp = wp.xyz;
        vWn = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uRainMix;
      varying vec2 vUv;
      varying vec3 vWp;
      varying vec3 vWn;
      varying float vLeafSeed;
      void main() {
        vec3 N = vWn / max(length(vWn), 0.0001);
        if (!gl_FrontFacing) N = -N;
        vec3 V = normalize(cameraPosition - vWp);
        vec3 sunL = normalize(vec3(0.68, 0.32, -0.66));
        vec3 coronaL = normalize(vec3(0.26, 0.24, -0.94));

        vec3 chestnut = vec3(0.068, 0.032, 0.014);
        vec3 ochre = vec3(0.088, 0.054, 0.018);
        vec3 olive = vec3(0.042, 0.044, 0.016);
        vec3 baseCol = mix(chestnut, ochre, smoothstep(0.15, 0.72, vLeafSeed));
        baseCol = mix(baseCol, olive, smoothstep(0.70, 0.95, vLeafSeed));
        vec3 albedo = baseCol * (0.78 + 0.36 * vUv.y) * mix(1.0, 0.62, uRainMix);

        vec2 xz = vWp.xz;
        float lNear =
          exp(-dot(xz - vec2(3.4, -2.5), xz - vec2(3.4, -2.5)) * 0.30) +
          exp(-dot(xz - vec2(-2.7, -2.1), xz - vec2(-2.7, -2.1)) * 0.30) +
          exp(-dot(xz - vec2(10.4, -2.8), xz - vec2(10.4, -2.8)) * 0.28);
        lNear = clamp(lNear, 0.0, 1.1);

        float skyHem = 0.45 + 0.55 * max(N.y, 0.0);
        vec3 col = albedo * (0.36 + 0.48 * max(dot(N, sunL), 0.0)) + albedo * vec3(0.32, 0.46, 0.58) * skyHem * 0.28;
        float leafFres = pow(1.0 - clamp(abs(dot(N, V)), 0.0, 1.0), 4.0);
        vec3 H_sun = normalize(V + sunL);
        float waxSpec = pow(max(dot(N, H_sun), 0.0), 36.0) * mix(0.12, 0.55, uRainMix);
        col += vec3(0.36, 0.52, 0.64) * (leafFres * mix(0.08, 0.28, uRainMix) + waxSpec * 0.22);
        col += albedo * vec3(1.5, 1.05, 0.46) * lNear * 0.45;

        float camD = length(cameraPosition - vWp);
        float fogDensity = mix(0.0068, 0.0106, uRainMix);
        float fogFactor = 1.0 - exp(-fogDensity * fogDensity * camD * camD);
        vec3 fogCol = vec3(0.014, 0.044, 0.072);
        col = mix(col, fogCol, clamp(fogFactor, 0.0, 1.0));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const leafInst = new THREE.InstancedMesh(leafGeom, leafMat, LEAF_COUNT);
  leafInst.name = 'Road_Fallen_Leaves';
  leafInst.frustumCulled = false;

  for (let i = 0; i < LEAF_COUNT; i++) {
    const [lx, lz] = sampleCurbGutterPos(0.48, 0.08);
    const sc = 0.62 + rng() * 0.72;
    instDummy.position.set(lx, evalRoadSurfaceY(lx, lz) + 0.002 + rng() * 0.005, lz);
    instDummy.rotation.set(0, rng() * Math.PI * 2, 0);
    instDummy.scale.set(sc, sc * (0.85 + rng() * 0.35), sc * (0.8 + rng() * 0.4));
    instDummy.updateMatrix();
    leafInst.setMatrixAt(i, instDummy.matrix);
  }
  leafInst.instanceMatrix.needsUpdate = true;

  // Slender forked 3D windblown fallen twigs scattered along gutters, grates & sidewalk joints
  const twigGeom = build3DTwigGeometry();
  const twigMat = new THREE.MeshStandardMaterial({
    name: 'M_Road_Fallen_Twigs',
    color: new THREE.Color('#221a14'),
    map: stoneTex.albedoMap,
    normalMap: stoneTex.normalMap,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughness: 0.52,
    metalness: 0.02,
    envMapIntensity: 0.85,
  });
  const twigInst = new THREE.InstancedMesh(twigGeom, twigMat, TWIG_COUNT);
  twigInst.name = 'Road_Fallen_Twigs';
  twigInst.receiveShadow = true;
  twigInst.frustumCulled = false;

  for (let i = 0; i < TWIG_COUNT; i++) {
    const [tx, tz] = sampleCurbGutterPos(0.55, 0.12);
    const sc = 0.70 + rng() * 0.75;
    instDummy.position.set(tx, evalRoadSurfaceY(tx, tz) + 0.003 + rng() * 0.004, tz);
    instDummy.rotation.set((rng() - 0.5) * 0.14, rng() * Math.PI * 2, (rng() - 0.5) * 0.14);
    instDummy.scale.set(sc, sc, sc);
    instDummy.updateMatrix();
    twigInst.setMatrixAt(i, instDummy.matrix);
  }
  twigInst.instanceMatrix.needsUpdate = true;

  // --- 4. 3D Recessed Riverbed Cobbles & Shallow Riffle Stones (refracted underwater + emergent wet tops) ---
  const COBBLE_COUNT = 440;
  const cobbleGeom = buildRiverCobbleGeometry();
  const cobbleMat = createPhotorealStoneMaterial('M_Submerged_Riverbed_Cobble', 0.68, stoneTex, 0.28);
  const submergedCobbleInst = new THREE.InstancedMesh(cobbleGeom, cobbleMat, COBBLE_COUNT);
  submergedCobbleInst.name = 'Road_Submerged_Riverbed_Cobbles';
  submergedCobbleInst.castShadow = true;
  submergedCobbleInst.receiveShadow = true;
  submergedCobbleInst.frustumCulled = false;

  const sampleRiverbedStonePos = (): [number, number, number] => {
    for (let attempt = 0; attempt < 24; attempt++) {
      const zRoll = rng();
      let sx = 0;
      let sz = 0;
      if (zRoll < 0.66) {
        // 01 APPS hero meandering creek corridor (bias slightly toward shallow riffle margins & point bars)
        sz = 4.0 - Math.pow(rng(), 0.86) * 21.0;
        const mCenter = roadCenterX(sz) + Math.sin(sz * 0.36 + 0.45) * 0.60;
        const sideSign = rng() < 0.5 ? -1 : 1;
        const radial = Math.pow(rng(), 0.62) * 1.32;
        sx = mCenter + sideSign * radial;
      } else if (zRoll < 0.76) {
        sx = 10.8 + (rng() - 0.5) * 4.8;
        sz = -2.8 + (rng() - 0.5) * 4.8;
      } else if (zRoll < 0.85) {
        sx = -8.6 + (rng() - 0.5) * 5.2;
        sz = -2.8 + (rng() - 0.5) * 5.2;
      } else if (zRoll < 0.93) {
        sx = -22.4 + (rng() - 0.5) * 4.4;
        sz = -3.2 + (rng() - 0.5) * 6.8;
      } else {
        sx = 29.4 + (rng() - 0.5) * 4.4;
        sz = -3.4 + (rng() - 0.5) * 8.2;
      }
      const d = evalStreamSignedDepthJs(sx, sz);
      if (d > 0.010) return [sx, sz, d];
    }
    return [0.55, -2.2, 0.14];
  };

  for (let i = 0; i < COBBLE_COUNT; i++) {
    const [sx, sz] = sampleRiverbedStonePos();
    const bedY = evalRoadSurfaceY(sx, sz);
    // Power-law fluvial size sorting: abundant fine stream pebbles (2.6..6.5cm) + rarer anchor cobbles (9..14cm)
    const rx = 0.026 + Math.pow(rng(), 2.15) * 0.118;
    const ry = rx * (0.34 + rng() * 0.20);
    const rz = rx * (0.76 + rng() * 0.44);

    // Seat ~86% of stream cobbles underwater so they shimmer via 2-pass Snell refraction, with occasional emergent shore stones
    const heroStreamC = roadCenterX(sz) + Math.sin(sz * 0.36 + 0.45) * 0.60;
    const inHeroMirrorCore = sz > -5.6 && sz < 2.4 && Math.abs(sx - heroStreamC) < 0.62;
    let cy = bedY + ry * 0.22;
    if (inHeroMirrorCore || rng() < 0.80) {
      cy = Math.min(cy, -ry - 0.008 - rng() * 0.018);
    }

    instDummy.position.set(sx, cy, sz);
    instDummy.rotation.set((rng() - 0.5) * 0.26, rng() * Math.PI * 2, (rng() - 0.5) * 0.26);
    instDummy.scale.set(rx, ry, rz);
    instDummy.updateMatrix();
    submergedCobbleInst.setMatrixAt(i, instDummy.matrix);
  }
  submergedCobbleInst.instanceMatrix.needsUpdate = true;

  // --- 5. Dedicated 2-Pass Optical Water Surface Layer (SceneColor + SceneDepth Snell Refraction + 2D-FFT Waves) ---
  const waterGeom = buildWaterSurfaceGeometry();
  const waterUniforms = {
    uTime: roadUniforms.uTime,
    uRainMix: roadUniforms.uRainMix,
    uSceneColorMap: { value: refractTarget.texture },
    uSceneDepthMap: { value: refractDepthTex },
    uReflMap: { value: reflTarget.texture },
    uReflMatrix: roadUniforms.uReflMatrix,
    uWaterNormA: { value: waterNormA },
    uWaterNormB: { value: waterNormB },
    uViewportSize: { value: new THREE.Vector2(720, 450) },
    uCamNear: { value: 0.05 },
    uCamFar: { value: 900.0 },
    uFogColor: { value: new THREE.Color(0x020812) },
    uFogDensity: { value: 0.0080 },
    uHeroPos: roadUniforms.uHeroPos,
    uTwinPos: roadUniforms.uTwinPos,
    uPtrRipple0: roadUniforms.uPtrRipple0,
    uPtrRipple1: roadUniforms.uPtrRipple1,
    uPtrRipple2: roadUniforms.uPtrRipple2,
    uPtrRipple3: roadUniforms.uPtrRipple3,
  };

  const waterMat = new THREE.ShaderMaterial({
    name: 'M_Water_Optical_Surface_2Pass',
    transparent: true,
    depthWrite: true,
    depthTest: true,
    uniforms: waterUniforms,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform mat4 uReflMatrix;

      varying vec3 vWaterWp;
      varying float vWaterEyeZ;
      varying vec4 vReflProj;

      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        // Subtle millimeter surface breathing in deeper channel (clamped near 0 at y=0 plane so shorelines never gap)
        float swell = sin(wp.x * 2.1 + wp.z * 1.4 - uTime * 0.95) * cos(wp.z * 1.8 - wp.x * 1.2 + uTime * 0.75);
        wp.y += swell * 0.0016;
        vWaterWp = wp.xyz;
        vec4 mvPos = viewMatrix * wp;
        vWaterEyeZ = -mvPos.z;
        vReflProj = uReflMatrix * wp;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uRainMix;
      uniform sampler2D uSceneColorMap;
      uniform sampler2D uSceneDepthMap;
      uniform sampler2D uReflMap;
      uniform mat4 uReflMatrix;
      uniform sampler2D uWaterNormA;
      uniform sampler2D uWaterNormB;
      uniform vec2 uViewportSize;
      uniform float uCamNear;
      uniform float uCamFar;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform vec3 uHeroPos;
      uniform vec3 uTwinPos;
      uniform vec4 uPtrRipple0;
      uniform vec4 uPtrRipple1;
      uniform vec4 uPtrRipple2;
      uniform vec4 uPtrRipple3;

      varying vec3 vWaterWp;
      varying float vWaterEyeZ;
      varying vec4 vReflProj;

      float wHash21(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }

      vec2 wHash22(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.xx + p3.yz) * p3.zy);
      }

      float wNoise2(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(wHash21(i), wHash21(i + vec2(1.0, 0.0)), u.x),
          mix(wHash21(i + vec2(0.0, 1.0)), wHash21(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float wFbm2(vec2 p) {
        mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
        float v = 0.54 * wNoise2(p);
        p = rot * p * 2.07 + vec2(7.3, 13.1);
        v += 0.30 * wNoise2(p);
        p = rot * p * 2.11 + vec2(19.7, 5.9);
        v += 0.16 * wNoise2(p);
        return v;
      }

      float linearizeEyeZ(float rawDepth) {
        float ndcZ = rawDepth * 2.0 - 1.0;
        return (2.0 * uCamNear * uCamFar) / max((uCamFar + uCamNear) - ndcZ * (uCamFar - uCamNear), 1e-5);
      }

      vec2 decodeFftSlope(sampler2D tex, vec2 uv) {
        vec3 n = texture2D(tex, uv).xyz * 2.0 - 1.0;
        return -n.xy / max(n.z, 0.35);
      }

      vec2 evalRingFieldSlope(vec2 p, float cellScale, float rate, float density, float t) {
        vec2 uv = p * cellScale;
        vec2 cell = floor(uv);
        vec2 f = fract(uv);
        vec2 slope = vec2(0.0);
        for (int j = -1; j <= 1; j++) {
          for (int i = -1; i <= 1; i++) {
            vec2 g = vec2(float(i), float(j));
            vec2 rnd = wHash22(cell + g);
            if (rnd.x > density) continue;
            float period = 3.6;
            float localT = fract((t * rate + rnd.y * period) / period) * period;
            vec2 center = g + 0.18 + 0.64 * wHash22(cell + g + 19.3) - f;
            float r = length(center) / cellScale;
            float waveFront = localT * 0.50;
            float deltaR = r - waveFront;
            float env = exp(-abs(deltaR) * 13.5) * exp(-localT * 1.28) * smoothstep(0.0, 0.05, localT);
            if (env > 0.001) {
              float kChirp = 56.0 + 34.0 * clamp(deltaR + 0.10, 0.0, 0.30);
              vec2 dir = center / max(length(center), 0.0001);
              slope += dir * (cos(deltaR * kChirp) * env);
            }
          }
        }
        return slope;
      }

      vec2 evalSinglePtrRipple(vec2 rp, vec4 rip, float t) {
        float age = t - rip.z;
        if (rip.w <= 0.001 || age <= 0.0 || age > 3.8) return vec2(0.0);
        vec2 d = rp - rip.xy;
        float r = length(d);
        float front = age * 0.64;
        float dr = r - front;
        float env = exp(-abs(dr) * 7.8) * exp(-age * 1.08) * rip.w;
        float kChirp = 38.0 + 24.0 * clamp(dr + 0.14, 0.0, 0.38);
        return (d / max(r, 0.001)) * (cos(dr * kChirp) * env * 0.038);
      }

      void main() {
        vec2 screenUv = clamp(gl_FragCoord.xy / max(uViewportSize, vec2(1.0)), 0.0006, 0.9994);
        float rawBgDepth = texture2D(uSceneDepthMap, screenUv).x;
        float bgEyeZ = linearizeEyeZ(rawBgDepth);
        float rawEyeDiff = bgEyeZ - vWaterEyeZ;

        // Exact 3D scene-depth intersection: discard pixels where solid terrain or emergent stones sit above y = 0!
        if (rawEyeDiff <= 0.00012) discard;

        vec3 toCam = cameraPosition - vWaterWp;
        float wCamDist = length(toCam);
        vec3 V = toCam / max(wCamDist, 0.0001);
        float rayScale = wCamDist / max(vWaterEyeZ, 0.01);
        float underwaterRayLen = min(rawEyeDiff * rayScale, 1.35);
        float verticalDepth = underwaterRayLen * clamp(V.y, 0.065, 1.0);
        if (verticalDepth <= 0.00010) discard;

        vec2 rp = vWaterWp.xz;
        float distAtten = 1.0 - smoothstep(18.0, 68.0, wCamDist);
        float shoalFade = smoothstep(0.0006, 0.026, verticalDepth);
        // Shallow 0.5..9cm cobble bars & boulder shelves excite fine capillary riffles, while deeper pools stay calmer
        float shoalRiffle = smoothstep(0.003, 0.018, verticalDepth) * (1.0 - smoothstep(0.026, 0.105, verticalDepth));
        float breezePatch = smoothstep(0.30, 0.76, wFbm2(rp * 0.24 + vec2(uTime * 0.028, -uTime * 0.034)));

        // 1. Dual Scrolling Tessendorf 2D-FFT Ocean/Stream Wave Normal Maps + Flow Domain Warp
        vec2 flowWarp = vec2(
          wFbm2(rp * 0.36 + vec2(0.0, -uTime * 0.055)),
          wFbm2(rp * 0.36 + vec2(6.4, -uTime * 0.048))
        ) - 0.5;
        mat2 rot23 = mat2(0.9205, -0.3907, 0.3907, 0.9205);
        mat2 rot37 = mat2(0.7986, -0.6018, 0.6018, 0.7986);

        vec2 fftA1 = decodeFftSlope(uWaterNormA, rp * 0.285 + flowWarp * 0.075 + vec2(0.010, -0.044) * uTime);
        vec2 fftA2 = decodeFftSlope(uWaterNormA, (rot23 * rp) * 0.185 - flowWarp * 0.055 + vec2(-0.016, -0.031) * uTime);
        vec2 swellSlope = (fftA1 * 0.032 + fftA2 * 0.024) * shoalFade * mix(0.65, 1.15, max(breezePatch, shoalRiffle));

        float nearCap = 1.0 - smoothstep(7.5, 36.0, wCamDist);
        vec2 capSlope = vec2(0.0);
        if (nearCap > 0.01) {
          vec2 fftB1 = decodeFftSlope(uWaterNormB, rp * 0.76 + flowWarp * 0.12 + vec2(0.032, -0.078) * uTime);
          vec2 fftB2 = decodeFftSlope(uWaterNormB, (rot37 * rp) * 1.28 - flowWarp * 0.09 + vec2(-0.041, -0.062) * uTime);
          float capAmp = (0.016 + 0.022 * breezePatch + 0.034 * shoalRiffle) * nearCap * shoalFade;
          capSlope = (fftB1 * 0.62 + fftB2 * 0.38) * capAmp;
        }

        // Contour-following shoreline lapping ripples (zero post-discard dFdx/dFdy — 100% SIMD quad NaN-free!)
        float lapEnv = exp(-verticalDepth * 34.0) * smoothstep(0.0015, 0.012, verticalDepth) * (1.0 - smoothstep(7.0, 24.0, wCamDist));
        float lapOsc = cos(verticalDepth * 190.0 + uTime * 2.15 + wNoise2(rp * 2.6) * 2.4);
        float mCenterW = 0.35 - rp.y * 0.22 + sin(rp.y * 0.36 + 0.45) * 0.60;
        vec2 shoreInward = vec2(mCenterW - rp.x, -0.22);
        vec2 lapDir = shoreInward / max(length(shoreInward), 1e-4);
        vec2 lapSlope = lapDir * (lapOsc * lapEnv * 0.020);

        // HeroFish_Main & HeroFish_Twin surface wake
        vec2 hDiff = rp - uHeroPos.xz;
        float hR = length(hDiff);
        float hWake = sin(hR * 20.0 - uTime * 3.2) * exp(-hR * 1.45) * smoothstep(0.05, 0.28, hR);
        vec2 tDiff = rp - uTwinPos.xz;
        float tR = length(tDiff);
        float tWake = sin(tR * 18.0 - uTime * 2.9) * exp(-tR * 1.65) * 0.60;
        vec2 fishSlope = (hDiff / max(hR, 0.001)) * (hWake * 0.018) + (tDiff / max(tR, 0.001)) * (tWake * 0.012);

        // Canopy drip rings (Moon) + dense raindrop impact rings (Rain) + interactive cursor ripples
        vec2 dripSlope = vec2(0.0);
        if (wCamDist < 26.0) {
          dripSlope = evalRingFieldSlope(rp, 0.58, 0.82, 0.34, uTime) * 0.030 * (1.0 - uRainMix * 0.5);
          if (uRainMix > 0.01) {
            dripSlope += (
              evalRingFieldSlope(rp, 1.65, 1.85, 0.84, uTime) * 0.054 +
              evalRingFieldSlope(rp + vec2(3.7, -2.1), 3.10, 2.45, 0.88, uTime * 1.13) * 0.042
            ) * uRainMix;
          }
        }
        vec2 ptrSlope =
          evalSinglePtrRipple(rp, uPtrRipple0, uTime) +
          evalSinglePtrRipple(rp, uPtrRipple1, uTime) +
          evalSinglePtrRipple(rp, uPtrRipple2, uTime) +
          evalSinglePtrRipple(rp, uPtrRipple3, uTime);

        vec2 wWaveSlope = (swellSlope + capSlope + lapSlope + fishSlope + dripSlope + ptrSlope) * distAtten;
        vec3 waterWorldN = normalize(vec3(-wWaveSlope.x, 1.0, -wWaveSlope.y));

        // 2. Exact Unpolarized Maxwell/Snell Dielectric Fresnel (pure water n = 1.3333)
        float cosI = clamp(dot(waterWorldN, V), 0.002, 1.0);
        float sinT2 = (1.0 - cosI * cosI) * 0.5625;
        float cosT = sqrt(max(0.0, 1.0 - sinT2));
        float rs = (cosI - 1.3333 * cosT) / (cosI + 1.3333 * cosT);
        float rpF = (1.3333 * cosI - cosT) / (1.3333 * cosI + cosT);
        float waterFresnel = clamp(0.5 * (rs * rs + rpF * rpF), 0.020, 0.992);
        waterFresnel = mix(waterFresnel, max(waterFresnel, 0.94), smoothstep(32.0, 80.0, wCamDist));

        // 3. True 2-Pass Depth-Validated Snell Refraction + Chromatic Dispersion + 3D Ray-Path Beer-Lambert Absorption
        float refrScale = clamp(verticalDepth * 3.35, 0.0, 0.44) / max(vWaterEyeZ, 0.55);
        vec2 refrOffset = -wWaveSlope * refrScale;
        vec2 candUv = clamp(screenUv + refrOffset, 0.001, 0.999);
        float candEyeZ = linearizeEyeZ(texture2D(uSceneDepthMap, candUv).x);
        // Reject foreground boulders or dry emergent stones so dry foreground silhouettes NEVER bleed into water!
        float validRefr = step(vWaterEyeZ + 0.0005, candEyeZ);
        vec2 finalOffset = refrOffset * validRefr;
        vec2 finalRefrUv = clamp(screenUv + finalOffset, 0.001, 0.999);

        float dispAmt = 0.065;
        float subR = texture2D(uSceneColorMap, clamp(finalRefrUv + finalOffset * dispAmt, 0.001, 0.999)).r;
        float subG = texture2D(uSceneColorMap, finalRefrUv).g;
        float subB = texture2D(uSceneColorMap, clamp(finalRefrUv - finalOffset * dispAmt, 0.001, 0.999)).b;
        vec3 submergedSceneRgb = vec3(subR, subG, subB);

        float refrRayLen = mix(underwaterRayLen, min(max(0.0, candEyeZ - vWaterEyeZ) * rayScale, 1.35), validRefr);
        float refrVertDepth = refrRayLen * clamp(V.y, 0.065, 1.0);

        // Sanctuary shoreline lantern proximity for underwater in-scattering & surface glints
        vec3 dL0 = vec3(3.4, 0.55, -2.5) - vWaterWp;
        vec3 dL1 = vec3(-2.7, 0.52, -2.1) - vWaterWp;
        vec3 dL2 = vec3(10.4, 0.55, -2.8) - vWaterWp;
        float att0 = 1.0 / (1.0 + dot(dL0, dL0) * 0.34);
        float att1 = 1.0 / (1.0 + dot(dL1, dL1) * 0.34);
        float att2 = 1.0 / (1.0 + dot(dL2, dL2) * 0.30);

        float goboPoolW = 0.40 + 0.60 * smoothstep(
          -0.25,
          0.75,
          sin(rp.x * 0.44 + rp.y * 0.35 + 0.7) * cos(rp.y * 0.32 - rp.x * 0.26 + 0.3)
        );

        // Physical Beer-Lambert + CDOM creek absorption: crystal-clear in 1..4cm shallows, rich slate-emerald in 18..26cm pools
        float opticalPath = refrVertDepth * 0.86 + refrRayLen * 0.58;
        vec3 transmittance = exp(-opticalPath * vec3(4.15, 1.88, 1.68));
        vec3 waterInScatter = mix(vec3(0.0018, 0.0080, 0.0110), vec3(0.0046, 0.0175, 0.0225), goboPoolW * 0.65)
                            + vec3(0.022, 0.013, 0.006) * (att0 + att1 + att2);
        vec3 underwaterRad = submergedSceneRgb * transmittance + waterInScatter * (1.0 - transmittance);

        // 4. True 3D Virtual-Image Ray Reprojected Planar Reflection (with real 3D raised banks in uReflMap!)
        vec3 R_true = reflect(-V, waterWorldN);
        R_true.y = max(R_true.y, 0.006);
        R_true = normalize(R_true);

        vec3 waterReflRgb = vec3(0.007, 0.022, 0.034);
        if (vReflProj.w > 0.05) {
          vec2 baseUv = vReflProj.xy / max(vReflProj.w, 0.001);
          float edgeSafe = smoothstep(0.01, 0.09, baseUv.x) * smoothstep(0.99, 0.91, baseUv.x)
                         * smoothstep(0.01, 0.12, baseUv.y) * smoothstep(0.99, 0.89, baseUv.y);

          float dObj = mix(7.5, 22.0, smoothstep(2.2, 16.0, wCamDist));
          vec4 pTrue = uReflMatrix * vec4(vWaterWp + R_true * dObj, 1.0);
          vec2 trueUv = pTrue.xy / max(pTrue.w, 0.001);
          vec2 centerUv = clamp(mix(baseUv, trueUv, edgeSafe), 0.003, 0.997);

          float slopeMag = length(wWaveSlope);
          float anisoY = (0.0015 + slopeMag * 0.036 + uRainMix * 0.0040) * (1.0 + (1.0 - cosI) * 1.35) * edgeSafe;
          vec2 ribStep = vec2(wWaveSlope.x * 0.012 * edgeSafe, anisoY);

          vec3 c0 = texture2D(uReflMap, centerUv).rgb;
          vec3 c1 = texture2D(uReflMap, clamp(centerUv + ribStep * 0.52, 0.003, 0.997)).rgb;
          vec3 c2 = texture2D(uReflMap, clamp(centerUv - ribStep * 0.52, 0.003, 0.997)).rgb;
          vec3 c3 = texture2D(uReflMap, clamp(centerUv + ribStep * 1.12, 0.003, 0.997)).rgb;
          vec3 c4 = texture2D(uReflMap, clamp(centerUv - ribStep * 1.12, 0.003, 0.997)).rgb;
          waterReflRgb = c0 * 0.34 + (c1 + c2) * 0.22 + (c3 + c4) * 0.11;

          float reflLum = dot(waterReflRgb, vec3(0.2126, 0.7152, 0.0722));
          float darkSkyZone = 1.0 - smoothstep(0.02, 0.24, reflLum);
          waterReflRgb = mix(waterReflRgb, mix(vec3(reflLum), waterReflRgb, 0.68) * vec3(0.90, 1.00, 0.92), darkSkyZone * 0.68);

          float pk = max(waterReflRgb.r, max(waterReflRgb.g, waterReflRgb.b));
          waterReflRgb /= (1.0 + max(0.0, pk - 1.15) * 0.24);
          waterReflRgb *= mix(0.28, 1.0, smoothstep(0.002, 0.028, verticalDepth));
        }

        // Soft contact reflection darkening right against 0..2.2cm undercut rock & bank edges
        float nearEdgeOcc = (1.0 - smoothstep(0.001, 0.024, verticalDepth)) * (1.0 - smoothstep(10.0, 32.0, wCamDist)) * 0.45;
        waterReflRgb = mix(waterReflRgb, vec3(0.0028, 0.0065, 0.0095), nearEdgeOcc);

        // 5. Pinpoint Lunar Corona & Sanctuary Lantern Specular Glints + 3D Depth-Buffer Capillary Meniscus
        vec3 moonDirW = normalize(vec3(0.32, 0.26, -0.91));
        vec3 rawHMoon = V + moonDirW;
        vec3 hMoon = rawHMoon / max(length(rawHMoon), 1e-4);
        float ndhMoon = max(dot(waterWorldN, hMoon), 0.0);
        float a2 = 0.00080;
        float denomM = ndhMoon * ndhMoon * (a2 - 1.0) + 1.0;
        float ggxMoon = a2 / max(3.14159 * denomM * denomM, 0.0001);
        vec3 waveGlints = vec3(0.75, 1.12, 1.38) * min(ggxMoon * 0.011, 1.55) * goboPoolW * mix(1.0, 0.50, uRainMix);

        vec3 hL0 = V + dL0 / max(length(dL0), 1e-4);
        vec3 hL1 = V + dL1 / max(length(dL1), 1e-4);
        vec3 hL2 = V + dL2 / max(length(dL2), 1e-4);
        float sL0 = pow(max(dot(waterWorldN, hL0 / max(length(hL0), 1e-4)), 1e-4), 240.0) * att0;
        float sL1 = pow(max(dot(waterWorldN, hL1 / max(length(hL1), 1e-4)), 1e-4), 240.0) * att1;
        float sL2 = pow(max(dot(waterWorldN, hL2 / max(length(hL2), 1e-4)), 1e-4), 240.0) * att2;
        waveGlints += vec3(1.85, 0.98, 0.38) * (sL0 + sL1 + sL2) * 0.52;

        // 3D depth-buffer capillary meniscus ring hugging every shoreline AND every emergent boulder/cobble!
        float menEdge = (1.0 - smoothstep(0.0015, 0.014, verticalDepth))
                      * smoothstep(0.0002, 0.0025, verticalDepth)
                      * (1.0 - smoothstep(4.0, 20.0, wCamDist));
        float microFoam = menEdge * smoothstep(0.70, 0.93, wNoise2(rp * 28.0 + vec2(0.0, -uTime * 0.15))) * (0.30 + 0.70 * uRainMix);
        waveGlints += waterReflRgb * menEdge * 0.18 + vec3(0.042, 0.058, 0.068) * microFoam;

        vec3 waterHdr = underwaterRad * (1.0 - waterFresnel) + waterReflRgb * waterFresnel + waveGlints;

        // Exponential squared distance fog matching Three.js FogExp2
        float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * wCamDist * wCamDist);
        waterHdr = mix(waterHdr, uFogColor, clamp(fogFactor, 0.0, 1.0));
        if (!(waterHdr.r >= 0.0 && waterHdr.r <= 64.0)) waterHdr.r = 0.0;
        if (!(waterHdr.g >= 0.0 && waterHdr.g <= 64.0)) waterHdr.g = 0.0;
        if (!(waterHdr.b >= 0.0 && waterHdr.b <= 64.0)) waterHdr.b = 0.0;

        // Sub-millimeter shoreline feathering for butter-smooth contact transition onto wet capillary banks & rocks
        float shoreAlpha = clamp(smoothstep(0.00012, 0.0042, verticalDepth), 0.0, 1.0);
        gl_FragColor = vec4(waterHdr, shoreAlpha);
      }
    `,
  });

  const waterSurfaceMesh = new THREE.Mesh(waterGeom, waterMat);
  waterSurfaceMesh.name = 'Water_Optical_Surface_2Pass';
  waterSurfaceMesh.position.y = 0;
  waterSurfaceMesh.renderOrder = -1;
  waterSurfaceMesh.frustumCulled = false;

  group.add(
    roadMesh,
    curbsMesh,
    sidewalksMesh,
    fixturesMesh,
    roadStudLensMesh,
    chunkInst,
    gravelInst,
    leafInst,
    twigInst,
    submergedCobbleInst,
    waterSurfaceMesh,
  );

  // Planar reflection & refraction scratch state
  const reflCamera = new THREE.PerspectiveCamera();
  const reflPlane = new THREE.Plane();
  const reflNormal = new THREE.Vector3(0, 1, 0);
  const reflOrigin = new THREE.Vector3(0, 0.002, 0);
  const camWorldPos = new THREE.Vector3();
  const rotMat = new THREE.Matrix4();
  const lookAtPos = new THREE.Vector3();
  const reflView = new THREE.Vector3();
  const reflTargetPos = new THREE.Vector3();
  const clipPlane = new THREE.Vector4();
  const qVec = new THREE.Vector4();
  const savedViewport = new THREE.Vector4();
  const drawBufVec = new THREE.Vector2();

  return {
    group,
    update(time: number, rainMix: number) {
      roadUniforms.uTime.value = time;
      roadUniforms.uRainMix.value = rainMix;
    },
    setHeroAnchors(mainPos: THREE.Vector3, twinPos?: THREE.Vector3) {
      roadUniforms.uHeroPos.value.copy(mainPos);
      if (twinPos) roadUniforms.uTwinPos.value.copy(twinPos);
    },
    addPointerRipple(worldX: number, worldZ: number, time: number, strength = 1.0) {
      ptrRipples[ptrRippleCursor].set(worldX, worldZ, time, strength);
      ptrRippleCursor = (ptrRippleCursor + 1) % ptrRipples.length;
    },
    setReflectionSize(width: number, height: number) {
      const rw = Math.max(480, Math.min(1920, Math.floor(width * 0.88)));
      const rh = Math.max(320, Math.min(1200, Math.floor(height * 0.88)));
      if (reflTarget.width !== rw || reflTarget.height !== rh) {
        reflTarget.setSize(rw, rh);
      }
      const dw = Math.max(2, Math.floor(width));
      const dh = Math.max(2, Math.floor(height));
      if (refractTarget.width !== dw || refractTarget.height !== dh) {
        refractTarget.setSize(dw, dh);
      }
    },
    renderReflection(
      renderer: THREE.WebGLRenderer,
      scene: THREE.Scene,
      camera: THREE.PerspectiveCamera,
      hiddenObjects: THREE.Object3D[] = [],
    ) {
      camera.updateMatrixWorld();
      camWorldPos.setFromMatrixPosition(camera.matrixWorld);
      if (camWorldPos.y <= 0.02) return;

      reflView.subVectors(reflOrigin, camWorldPos).reflect(reflNormal).negate().add(reflOrigin);
      rotMat.extractRotation(camera.matrixWorld);
      lookAtPos.set(0, 0, -1).applyMatrix4(rotMat).add(camWorldPos);
      reflTargetPos.subVectors(reflOrigin, lookAtPos).reflect(reflNormal).negate().add(reflOrigin);

      reflCamera.position.copy(reflView);
      reflCamera.up.set(0, 1, 0).applyMatrix4(rotMat).reflect(reflNormal);
      reflCamera.lookAt(reflTargetPos);
      reflCamera.near = camera.near;
      reflCamera.far = camera.far;
      reflCamera.fov = camera.fov;
      reflCamera.aspect = camera.aspect;
      reflCamera.updateMatrixWorld();
      reflCamera.projectionMatrix.copy(camera.projectionMatrix);

      const texMat = roadUniforms.uReflMatrix.value;
      texMat.set(
        0.5, 0.0, 0.0, 0.5,
        0.0, 0.5, 0.0, 0.5,
        0.0, 0.0, 0.5, 0.5,
        0.0, 0.0, 0.0, 1.0,
      );
      texMat.multiply(reflCamera.projectionMatrix);
      texMat.multiply(reflCamera.matrixWorldInverse);

      // Lengyel oblique near-plane clip at y = +0.002m: clips submerged riverbed (< 0) while reflecting 3D raised banks (> +0.004m)!
      reflPlane.setFromNormalAndCoplanarPoint(reflNormal, reflOrigin);
      reflPlane.applyMatrix4(reflCamera.matrixWorldInverse);
      clipPlane.set(
        reflPlane.normal.x,
        reflPlane.normal.y,
        reflPlane.normal.z,
        reflPlane.constant,
      );
      const proj = reflCamera.projectionMatrix;
      qVec.x = (Math.sign(clipPlane.x) + proj.elements[8]) / proj.elements[0];
      qVec.y = (Math.sign(clipPlane.y) + proj.elements[9]) / proj.elements[5];
      qVec.z = -1.0;
      qVec.w = (1.0 + proj.elements[10]) / proj.elements[14];
      clipPlane.multiplyScalar(2.0 / clipPlane.dot(qVec));
      proj.elements[2] = clipPlane.x;
      proj.elements[6] = clipPlane.y;
      proj.elements[10] = clipPlane.z + 1.0 - 0.003;
      proj.elements[14] = clipPlane.w;

      const prevRoadVis = roadMesh.visible;
      const prevWaterVis = waterSurfaceMesh.visible;
      roadMesh.visible = false;
      waterSurfaceMesh.visible = false;
      const prevVis = hiddenObjects.map(o => o.visible);
      for (const o of hiddenObjects) o.visible = false;

      const prevTarget = renderer.getRenderTarget();
      renderer.getViewport(savedViewport);
      const prevXr = renderer.xr.enabled;
      const prevShadowAuto = renderer.shadowMap.autoUpdate;
      renderer.xr.enabled = false;
      renderer.shadowMap.autoUpdate = false;

      renderer.setRenderTarget(reflTarget);
      renderer.state.buffers.depth.setMask(true);
      if (renderer.autoClear === false) renderer.clear();
      renderer.render(scene, reflCamera);

      renderer.xr.enabled = prevXr;
      renderer.shadowMap.autoUpdate = prevShadowAuto;
      renderer.setRenderTarget(prevTarget);
      renderer.setViewport(savedViewport);

      roadMesh.visible = prevRoadVis;
      waterSurfaceMesh.visible = prevWaterVis;
      for (let i = 0; i < hiddenObjects.length; i++) {
        hiddenObjects[i].visible = prevVis[i];
      }
    },
    renderRefraction(
      renderer: THREE.WebGLRenderer,
      scene: THREE.Scene,
      camera: THREE.PerspectiveCamera,
      hiddenObjects: THREE.Object3D[] = [],
    ) {
      renderer.getDrawingBufferSize(drawBufVec);
      const dw = Math.max(2, Math.floor(drawBufVec.x));
      const dh = Math.max(2, Math.floor(drawBufVec.y));
      if (refractTarget.width !== dw || refractTarget.height !== dh) {
        refractTarget.setSize(dw, dh);
      }

      waterUniforms.uViewportSize.value.set(dw, dh);
      waterUniforms.uCamNear.value = camera.near;
      waterUniforms.uCamFar.value = camera.far;
      if (scene.fog instanceof THREE.FogExp2) {
        waterUniforms.uFogColor.value.copy(scene.fog.color);
        waterUniforms.uFogDensity.value = scene.fog.density;
      }

      const prevWaterVis = waterSurfaceMesh.visible;
      waterSurfaceMesh.visible = false;
      const prevVis = hiddenObjects.map(o => o.visible);
      for (const o of hiddenObjects) o.visible = false;

      const prevTarget = renderer.getRenderTarget();
      renderer.getViewport(savedViewport);
      const prevXr = renderer.xr.enabled;
      const prevShadowAuto = renderer.shadowMap.autoUpdate;
      renderer.xr.enabled = false;
      renderer.shadowMap.autoUpdate = false;

      renderer.setRenderTarget(refractTarget);
      renderer.state.buffers.depth.setMask(true);
      if (renderer.autoClear === false) renderer.clear();
      renderer.render(scene, camera);

      renderer.xr.enabled = prevXr;
      renderer.shadowMap.autoUpdate = prevShadowAuto;
      renderer.setRenderTarget(prevTarget);
      renderer.setViewport(savedViewport);

      waterSurfaceMesh.visible = prevWaterVis;
      for (let i = 0; i < hiddenObjects.length; i++) {
        hiddenObjects[i].visible = prevVis[i];
      }
    },
    dispose() {
      reflTarget.dispose();
      refractTarget.dispose();
      refractDepthTex.dispose();
      dummyBlackTex.dispose();

      groundGeom.dispose();
      waterGeom.dispose();
      cobbleGeom.dispose();
      curbsMesh.geometry.dispose();
      sidewalksMesh.geometry.dispose();
      fixturesMesh.geometry.dispose();
      roadStudLensMesh.geometry.dispose();
      chunkGeom.dispose();
      gravelGeom.dispose();
      leafGeom.dispose();
      twigGeom.dispose();

      roadMat.dispose();
      waterMat.dispose();
      cobbleMat.dispose();
      mossyConcreteMat.dispose();
      metalFixtureMat.dispose();
      studLensMat.dispose();
      leafMat.dispose();
      twigMat.dispose();

      asphaltTex.dispose();
      riverbedTex.dispose();
      forestBankTex.dispose();
      stoneTex.dispose();
      metalTex.dispose();
      waterNormA.dispose();
      waterNormB.dispose();
    },
  };
}
