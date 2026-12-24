import * as THREE from 'three';
import {
  GLSL_STONE_DETAIL_NORMAL,
  createPhotorealStoneMaterial,
  createStonePbrTextures,
  createWeatheredMetalTextures,
} from './cosmic-micro-details';

export interface CosmicLandmarksWorld {
  group: THREE.Group;
  webGroup: THREE.Group;
  gamesGroup: THREE.Group;
  aboutGroup: THREE.Group;
  contactGroup: THREE.Group;
  update(time: number, rainMix: number): void;
  dispose(): void;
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

function setQuadUv(geom: THREE.BufferGeometry, u0: number, v0: number, u1: number, v1: number): void {
  const uv = geom.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i);
    const v = uv.getY(i);
    uv.setXY(i, u0 + u * (u1 - u0), v0 + v * (v1 - v0));
  }
}

function buildVineTube(
  points: THREE.Vector3[],
  rBase: number,
  rTip: number,
  radialSegs = 5,
  tubularSegs = 12,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const geom = new THREE.TubeGeometry(curve, tubularSegs, rBase, radialSegs, false);
  const pos = geom.getAttribute('position');
  const ringVerts = radialSegs + 1;
  const center = new THREE.Vector3();
  const offset = new THREE.Vector3();

  for (let ring = 0; ring <= tubularSegs; ring++) {
    const tFrac = ring / tubularSegs;
    curve.getPointAt(tFrac, center);
    const swell = 1 + 0.12 * Math.sin(tFrac * 16);
    const scaleRatio = ((rBase + (rTip - rBase) * tFrac) / Math.max(rBase, 1e-4)) * swell;
    for (let j = 0; j < ringVerts; j++) {
      const idx = ring * ringVerts + j;
      if (idx >= pos.count) break;
      offset.set(pos.getX(idx) - center.x, pos.getY(idx) - center.y, pos.getZ(idx) - center.z);
      offset.multiplyScalar(scaleRatio);
      pos.setXYZ(idx, center.x + offset.x, center.y + offset.y, center.z + offset.z);
    }
  }
  geom.computeVertexNormals();
  return geom;
}

function buildCatenaryWire(
  start: THREE.Vector3,
  end: THREE.Vector3,
  sag: number,
  radius: number,
  segs = 12,
): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 4; i++) {
    const t = i / 4;
    const p = new THREE.Vector3().lerpVectors(start, end, t);
    p.y -= 4 * sag * t * (1 - t);
    pts.push(p);
  }
  return buildVineTube(pts, radius, radius, 5, segs);
}

function buildChippedBlockGeometry(w: number, h: number, d: number): THREE.BufferGeometry {
  const geom = new THREE.BoxGeometry(w, h, d, 6, 4, 6);
  const pos = geom.getAttribute('position');
  const uv = geom.getAttribute('uv');
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const nx = x / Math.max(w * 0.5, 1e-4);
    const ny = y / Math.max(h * 0.5, 1e-4);
    const nz = z / Math.max(d * 0.5, 1e-4);
    const ex = Math.abs(nx);
    const ey = Math.abs(ny);
    const ez = Math.abs(nz);

    // Recessed carved coffer panel relief on vertical stone faces when block is thick enough
    if (h > 0.22 && w > 0.42 && d > 0.42 && ey < 0.68) {
      if (ez > 0.94 && ex < 0.68) z -= Math.sign(z) * 0.032;
      if (ex > 0.94 && ez < 0.68) x -= Math.sign(x) * 0.032;
    }

    // Asymmetric eroded corner spalling & multi-scale weathering -> breaks straight 90-deg silhouettes!
    const corner = Math.pow(ex * ez, 0.72);
    const edge = Math.max(ex * ey, Math.max(ey * ez, ex * ez));
    const chip =
      Math.sin(x * 7.2 + y * 5.8 + z * 6.4) * 0.022 +
      Math.cos(z * 12.4 - y * 8.7 + x * 5.1) * 0.015;
    const gouge =
      Math.max(0, Math.sin(x * 9.3 - z * 7.9 + y * 6.1)) *
      (0.018 + 0.055 * corner + 0.025 * edge);

    if (ey > 0.72) {
      x *= 0.945;
      z *= 0.945;
    }
    x += chip - Math.sign(x || 1) * gouge * Math.min(1, w);
    y += chip * 0.48 - Math.sign(y || 1) * gouge * 0.42 * Math.min(1, h);
    z += chip - Math.sign(z || 1) * gouge * Math.min(1, d);
    pos.setXYZ(i, x, y, z);
    if (Math.abs(y) >= h * 0.42) {
      uv.setXY(i, x * 0.8 + 0.5, z * 0.8 + 0.5);
    } else if (Math.abs(x) >= w * 0.42) {
      uv.setXY(i, z * 0.8 + 0.5, y * 0.8 + 0.5);
    } else {
      uv.setXY(i, x * 0.8 + 0.5, y * 0.8 + 0.5);
    }
  }
  geom.computeVertexNormals();
  return geom;
}

function makeFallbackTexture(r: number, g: number, b: number, a = 255): THREE.DataTexture {
  const data = new Uint8Array([r, g, b, a]);
  const tex = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

interface WeatheredSignPbr {
  albedoMap: THREE.DataTexture;
  emissiveMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
  normalMap: THREE.DataTexture;
  dispose(): void;
}

function signHash2(ix: number, iy: number, seed: number): number {
  let h = (ix * 374761393 + iy * 668265263 + seed * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function signNoise2(x: number, y: number, seed: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const n00 = signHash2(x0, y0, seed);
  const n10 = signHash2(x0 + 1, y0, seed);
  const n01 = signHash2(x0, y0 + 1, seed);
  const n11 = signHash2(x0 + 1, y0 + 1, seed);
  return (n00 + (n10 - n00) * ux) * (1 - uy) + (n01 + (n11 - n01) * ux) * uy;
}

function makeWeatheredSignPbr(
  logicalSize: number,
  maxAniso: number,
  fallback: [number, number, number, number],
  seed: number,
  mode: 'glassBoard' | 'enamelFascia',
  draw: (ctx: CanvasRenderingContext2D) => void,
): WeatheredSignPbr {
  if (typeof document === 'undefined') {
    const fb = () => makeFallbackTexture(fallback[0], fallback[1], fallback[2], fallback[3]);
    const a = fb();
    const e = fb();
    const r = makeFallbackTexture(180, 180, 180, 255);
    r.colorSpace = THREE.NoColorSpace;
    const n = makeFallbackTexture(128, 128, 255, 255);
    n.colorSpace = THREE.NoColorSpace;
    return {
      albedoMap: a,
      emissiveMap: e,
      roughnessMap: r,
      normalMap: n,
      dispose() {
        a.dispose();
        e.dispose();
        r.dispose();
        n.dispose();
      },
    };
  }

  // Render crisp 2x vector layout, then synthesize true per-pixel Albedo / Emissive / Roughness / Normal PBR maps
  const scale = 2;
  const size = logicalSize * scale;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const a = makeFallbackTexture(fallback[0], fallback[1], fallback[2], fallback[3]);
    const e = makeFallbackTexture(0, 0, 0, 255);
    const r = makeFallbackTexture(180, 180, 180, 255);
    r.colorSpace = THREE.NoColorSpace;
    const n = makeFallbackTexture(128, 128, 255, 255);
    n.colorSpace = THREE.NoColorSpace;
    return {
      albedoMap: a,
      emissiveMap: e,
      roughnessMap: r,
      normalMap: n,
      dispose() {
        a.dispose();
        e.dispose();
        r.dispose();
        n.dispose();
      },
    };
  }

  ctx.save();
  ctx.scale(scale, scale);
  draw(ctx);
  ctx.restore();

  const src = ctx.getImageData(0, 0, size, size).data;
  const albedoData = new Uint8Array(size * size * 4);
  const emissiveData = new Uint8Array(size * size * 4);
  const roughData = new Uint8Array(size * size * 4);
  const normalData = new Uint8Array(size * size * 4);
  const heights = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const vNorm = y / size;
    for (let x = 0; x < size; x++) {
      const uNorm = x / size;
      const sIdx = (y * size + x) * 4;
      // Flip row so DataTexture (flipY=false) matches CanvasTexture UV convention bit-for-bit
      const dstIdx = (size - 1 - y) * size + x;
      const d4 = dstIdx * 4;

      let sr = src[sIdx] / 255;
      let sg = src[sIdx + 1] / 255;
      let sb = src[sIdx + 2] / 255;

      const maxCh = Math.max(sr, sg, sb);
      const minCh = Math.min(sr, sg, sb);
      const lum = 0.2126 * sr + 0.7152 * sg + 0.0722 * sb;
      const chroma = maxCh - minCh;

      // Multi-scale procedural grime, gravity rust drips, paint peel blisters & condensation dust
      const macroGrime = signNoise2(uNorm * 10.0, vNorm * 10.0, seed + 11);
      const midPeel = signNoise2(uNorm * 28.0, vNorm * 28.0, seed + 37);
      const fineGrit = signHash2(x, y, seed + 73);
      // Gravity-driven vertical rain-runoff & rust drip streaks
      const dripSignal =
        signNoise2(uNorm * 68.0, vNorm * 5.5, seed + 109) * 0.65 +
        signNoise2(uNorm * 140.0, vNorm * 11.0, seed + 149) * 0.35;
      const topRunoff = Math.max(0, 1.0 - (vNorm % 0.5) * 3.2) * Math.max(0, dripSignal - 0.38) * 1.9;
      const edgeProx = Math.min(
        Math.min(uNorm % 0.5, 0.5 - (uNorm % 0.5)),
        Math.min(vNorm % 0.5, 0.5 - (vNorm % 0.5)),
      ) * 2.0;
      const borderWear = Math.max(0, 1.0 - edgeProx * 6.5);

      // Oxidized rust islands along borders, seams & blistered paint pockets
      const rustRaw =
        borderWear * 0.58 +
        topRunoff * 0.42 +
        (midPeel - 0.52) * (mode === 'enamelFascia' ? 1.35 : 0.78) +
        (macroGrime - 0.5) * 0.45;
      const rustMask = Math.max(0, Math.min(1, (rustRaw - 0.22) * 2.6));
      const blisterLip = rustRaw > 0.16 && rustRaw < 0.26 ? 0.14 : 0.0;

      // Encroaching damp corner moss / algae film
      const mossRaw =
        (1.0 - Math.min(1, edgeProx * 4.2)) * signNoise2(uNorm * 22.0, vNorm * 22.0, seed + 211);
      const mossMask = Math.max(0, Math.min(0.85, (mossRaw - 0.42) * 2.4));

      // Distinguish active glowing LED/CRT/backlit elements from painted/dark structural backing!
      const isBacklitCream = mode === 'enamelFascia' && lum > 0.62;
      const isSelfLit =
        (chroma > 0.18 && maxCh > 0.34) ||
        (mode === 'glassBoard' && lum > 0.24) ||
        isBacklitCream;

      // Sub-pixel LED dot-matrix / CRT phosphor scanline grille on glowing graphics
      const scanY = 0.76 + 0.24 * Math.sin(y * 1.5708);
      const dotX = 0.80 + 0.20 * Math.cos(x * 1.5708);
      const matrixMask = mode === 'glassBoard' ? scanY * dotX : 0.88 + 0.12 * scanY;
      // Aged phosphor unevenness & localized dead/dimmed segments
      const flickerDead = signNoise2(uNorm * 14.0, vNorm * 36.0, seed + 307);
      const phosphorHealth =
        (0.68 + 0.32 * macroGrime) * (flickerDead < 0.16 ? 0.12 : 1.0) * (1.0 - rustMask * 0.95) * (1.0 - mossMask * 0.85);

      let er = 0;
      let eg = 0;
      let eb = 0;
      if (isSelfLit) {
        const eGain = (isBacklitCream ? 0.42 : 0.92) * matrixMask * phosphorHealth * (1.0 - topRunoff * 0.55);
        er = sr * eGain;
        eg = sg * eGain;
        eb = sb * eGain;
      }

      // Base surface albedo: brushed metal/faded paint grain + soot runoff + rust & moss replacement
      const paintGrain = 0.88 + 0.22 * (fineGrit - 0.5) + (macroGrime - 0.5) * 0.18;
      sr *= paintGrain * (1.0 - topRunoff * 0.52);
      sg *= paintGrain * (1.0 - topRunoff * 0.54);
      sb *= paintGrain * (1.0 - topRunoff * 0.56);

      if (rustMask > 0.01) {
        const rr = 0.26 + fineGrit * 0.13 + midPeel * 0.06;
        const rg = 0.12 + fineGrit * 0.06 + midPeel * 0.03;
        const rb = 0.065 + fineGrit * 0.03;
        sr = sr * (1 - rustMask) + rr * rustMask;
        sg = sg * (1 - rustMask) + rg * rustMask;
        sb = sb * (1 - rustMask) + rb * rustMask;
      }
      if (mossMask > 0.01) {
        sr = sr * (1 - mossMask) + 0.075 * mossMask;
        sg = sg * (1 - mossMask) + 0.145 * mossMask;
        sb = sb * (1 - mossMask) + 0.065 * mossMask;
      }

      // Spatially varied physical roughness: dirty glass (0.24..0.68) vs matte faded enamel (0.58..0.82) vs rust/moss (0.92)
      const baseRough =
        mode === 'glassBoard'
          ? 0.26 + (1.0 - macroGrime) * 0.34 + topRunoff * 0.28 + (fineGrit - 0.5) * 0.08
          : 0.58 + (1.0 - macroGrime) * 0.22 + topRunoff * 0.18 + (fineGrit - 0.5) * 0.08;
      const finalRough = Math.max(
        0.18,
        Math.min(0.96, baseRough * (1 - rustMask) + 0.92 * rustMask + mossMask * 0.25),
      );

      heights[dstIdx] =
        0.5 +
        blisterLip -
        rustMask * 0.24 -
        topRunoff * 0.08 +
        (isSelfLit ? 0.03 : 0) +
        (fineGrit - 0.5) * 0.05;

      albedoData[d4] = Math.max(0, Math.min(255, Math.round(sr * 255)));
      albedoData[d4 + 1] = Math.max(0, Math.min(255, Math.round(sg * 255)));
      albedoData[d4 + 2] = Math.max(0, Math.min(255, Math.round(sb * 255)));
      albedoData[d4 + 3] = 255;

      emissiveData[d4] = Math.max(0, Math.min(255, Math.round(er * 255)));
      emissiveData[d4 + 1] = Math.max(0, Math.min(255, Math.round(eg * 255)));
      emissiveData[d4 + 2] = Math.max(0, Math.min(255, Math.round(eb * 255)));
      emissiveData[d4 + 3] = 255;

      const rByte = Math.round(finalRough * 255);
      roughData[d4] = rByte;
      roughData[d4 + 1] = rByte;
      roughData[d4 + 2] = rByte;
      roughData[d4 + 3] = 255;
    }
  }

  // Sobel normal map from blistered paint edges, rust pits & glass scratches
  const nStrength = 2.4;
  for (let y = 0; y < size; y++) {
    const ym = Math.max(0, y - 1);
    const yp = Math.min(size - 1, y + 1);
    for (let x = 0; x < size; x++) {
      const xm = Math.max(0, x - 1);
      const xp = Math.min(size - 1, x + 1);
      const tl = heights[ym * size + xm];
      const tc = heights[ym * size + x];
      const tr = heights[ym * size + xp];
      const ml = heights[y * size + xm];
      const mr = heights[y * size + xp];
      const bl = heights[yp * size + xm];
      const bc = heights[yp * size + x];
      const br = heights[yp * size + xp];
      const dx = (tr + 2 * mr + br - (tl + 2 * ml + bl)) * nStrength;
      const dy = (bl + 2 * bc + br - (tl + 2 * tc + tr)) * nStrength;
      const invLen = 1 / Math.hypot(dx, dy, 1);
      const p4 = (y * size + x) * 4;
      normalData[p4] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      normalData[p4 + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      normalData[p4 + 2] = Math.round((invLen * 0.5 + 0.5) * 255);
      normalData[p4 + 3] = 255;
    }
  }

  const makeTex = (buf: Uint8Array, srgb: boolean) => {
    const tex = new THREE.DataTexture(buf, size, size, THREE.RGBAFormat);
    tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = maxAniso;
    tex.needsUpdate = true;
    return tex;
  };

  const albedoMap = makeTex(albedoData, true);
  const emissiveMap = makeTex(emissiveData, true);
  const roughnessMap = makeTex(roughData, false);
  const normalMap = makeTex(normalData, false);

  return {
    albedoMap,
    emissiveMap,
    roughnessMap,
    normalMap,
    dispose() {
      albedoMap.dispose();
      emissiveMap.dispose();
      roughnessMap.dispose();
      normalMap.dispose();
    },
  };
}

function drawWeatheringAndCracks(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  seed: number,
): void {
  const rng = seededRng(seed);
  // Subtle riveted corner bolts & panel seam frame
  ctx.fillStyle = '#181c20';
  for (const [bx, by] of [
    [x + 10, y + 10],
    [x + w - 10, y + 10],
    [x + 10, y + h - 10],
    [x + w - 10, y + h - 10],
  ]) {
    ctx.beginPath();
    ctx.arc(bx, by, 3.2, 0, Math.PI * 2);
    ctx.fill();
    // Vertical rust streak dripping below each bolt
    const grad = ctx.createLinearGradient(bx, by, bx, by + 34 + rng() * 28);
    grad.addColorStop(0, 'rgba(78, 34, 16, 0.72)');
    grad.addColorStop(1, 'rgba(38, 18, 10, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(bx - 2.2, by + 2, 4.4, 34 + rng() * 28);
    ctx.fillStyle = '#181c20';
  }

  // Fine branching fracture network across glass/enamel face
  const cx0 = x + w * (0.24 + rng() * 0.52);
  const cy0 = y + h * (0.14 + rng() * 0.26);
  ctx.strokeStyle = 'rgba(6, 8, 10, 0.88)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  let px = cx0;
  let py = cy0;
  ctx.moveTo(px, py);
  for (let seg = 0; seg < 5; seg++) {
    px += (rng() - 0.48) * 32;
    py += h * (0.08 + rng() * 0.09);
    ctx.lineTo(px, py);
  }
  ctx.stroke();

  // Secondary branch off fracture
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  ctx.moveTo(cx0 + 4, cy0 + h * 0.12);
  ctx.lineTo(cx0 + 28 + rng() * 22, cy0 + h * 0.24);
  ctx.lineTo(cx0 + 44 + rng() * 20, cy0 + h * 0.34);
  ctx.stroke();
}

function mergeIvyGeometries(geoms: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let totalVerts = 0;
  let totalIdx = 0;
  for (const g of geoms) {
    const p = g.getAttribute('position');
    totalVerts += p.count;
    totalIdx += g.index ? g.index.count : p.count;
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const ivyData = new Float32Array(totalVerts * 2);
  const indices = new Uint32Array(totalIdx);

  let vOffset = 0;
  let iOffset = 0;

  for (const g of geoms) {
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    const u = g.getAttribute('uv');
    const d = g.getAttribute('aIvyData');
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
      if (d) {
        ivyData[k2] = d.getX(i);
        ivyData[k2 + 1] = d.getY(i);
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
  merged.setAttribute('aIvyData', new THREE.BufferAttribute(ivyData, 2));
  merged.setIndex(new THREE.BufferAttribute(indices, 1));
  return merged;
}

function setIvyDataAttribute(geom: THREE.BufferGeometry, seed: number, isStem: number): void {
  const count = geom.getAttribute('position').count;
  const arr = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    arr[i * 2] = seed;
    arr[i * 2 + 1] = isStem;
  }
  geom.setAttribute('aIvyData', new THREE.BufferAttribute(arr, 2));
}

function build3DCuppedIvyLeaf(
  length: number,
  width: number,
  seed: number,
): THREE.BufferGeometry {
  const rings = 3;
  const verts = rings * 3 + 1;
  const positions = new Float32Array(verts * 3);
  const uvs = new Float32Array(verts * 2);
  const indices: number[] = [];

  for (let s = 0; s < rings; s++) {
    const t = s / rings;
    // Cordate ivy leaf silhouette: broad near petiole, tapering sharply to tip
    const wf = Math.max(0.12, Math.sin(Math.pow(t, 0.55) * Math.PI));
    const hw = width * 0.5 * wf;
    const vd = 0.006 * wf;
    const yL = length * (t - 0.14 * t * t);
    const zCup = length * 0.22 * t * t;

    const row: readonly [number, number, number][] = [
      [-hw, zCup + vd, 0.0],
      [0, zCup - vd * 0.65, 0.5],
      [hw, zCup + vd, 1.0],
    ];
    for (let k = 0; k < 3; k++) {
      const vi = s * 3 + k;
      positions[vi * 3] = row[k][0];
      positions[vi * 3 + 1] = yL;
      positions[vi * 3 + 2] = row[k][1];
      uvs[vi * 2] = row[k][2];
      uvs[vi * 2 + 1] = t;
    }
  }

  const tipIdx = rings * 3;
  positions[tipIdx * 3] = 0;
  positions[tipIdx * 3 + 1] = length * 0.86;
  positions[tipIdx * 3 + 2] = length * 0.22;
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

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  setIvyDataAttribute(geom, seed, 0.0);
  return geom;
}

function build3DHangingIvyGeometry(): THREE.BufferGeometry {
  const rng = seededRng(7719);
  const parts: THREE.BufferGeometry[] = [];
  const strands: readonly [number, number][] = [
    [-0.17, 0.86],
    [0.0, 1.0],
    [0.17, 0.80],
  ];

  for (const [sx, len] of strands) {
    const waveX = (rng() - 0.5) * 0.06;
    const waveZ = (rng() - 0.5) * 0.05;
    const pts = [
      new THREE.Vector3(sx, 0.02, 0.0),
      new THREE.Vector3(sx + waveX, -len * 0.34, waveZ),
      new THREE.Vector3(sx - waveX, -len * 0.68, -waveZ * 0.8),
      new THREE.Vector3(sx + waveX * 0.4, -len, waveZ * 0.5),
    ];
    const curve = new THREE.CatmullRomCurve3(pts);
    const stem = buildVineTube(pts, 0.0055, 0.0022, 4, 10);
    setIvyDataAttribute(stem, rng(), 1.0);
    parts.push(stem);

    // 8 individually posed 3D V-folded heart-shaped cupped ivy leaves per strand (24 total)
    const leafAnchor = new THREE.Vector3();
    for (let i = 0; i < 8; i++) {
      const t = 0.08 + (i / 7) * 0.84;
      curve.getPointAt(t, leafAnchor);
      const side = i % 2 === 0 ? -1 : 1;
      const sizeScale = 1.0 - (i / 7) * 0.42;
      const lLen = (0.068 + rng() * 0.028) * sizeScale;
      const lWid = (0.058 + rng() * 0.024) * sizeScale;
      const leaf = build3DCuppedIvyLeaf(lLen, lWid, rng());

      leaf.applyMatrix4(
        new THREE.Matrix4().compose(
          new THREE.Vector3(
            leafAnchor.x + side * 0.012,
            leafAnchor.y,
            leafAnchor.z + (rng() - 0.5) * 0.018,
          ),
          new THREE.Quaternion().setFromEuler(
            new THREE.Euler(
              Math.PI * 0.58 + (rng() - 0.5) * 0.42,
              side * (0.45 + rng() * 0.55),
              (rng() - 0.5) * 0.45,
              'YXZ',
            ),
          ),
          new THREE.Vector3(1, 1, 1),
        ),
      );
      leaf.computeVertexNormals();
      parts.push(leaf);
    }
  }

  return mergeIvyGeometries(parts);
}

function createStationBoardAtlas(maxAniso: number): WeatheredSignPbr {
  return makeWeatheredSignPbr(512, maxAniso, [56, 150, 140, 255], 4101, 'glassBoard', ctx => {
    ctx.fillStyle = '#070c10';
    ctx.fillRect(0, 0, 512, 512);

    // Panel 0 (u: 0..0.333): Transit Route Schematic ("路線網 // EKI-HUB")
    const pw = 170;
    ctx.fillStyle = '#0a1419';
    ctx.fillRect(4, 8, pw - 8, 496);
    ctx.strokeStyle = '#387e8a';
    ctx.lineWidth = 3;
    ctx.strokeRect(8, 12, pw - 16, 488);

    ctx.fillStyle = '#6fe2ee';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('路線網', 85, 52);
    ctx.fillStyle = '#4cb2c0';
    ctx.font = 'bold 14px monospace';
    ctx.fillText('EKI-HUB', 85, 76);

    // Transit lines & stations
    ctx.strokeStyle = '#5eead4';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(38, 118);
    ctx.lineTo(85, 210);
    ctx.lineTo(132, 310);
    ctx.lineTo(82, 430);
    ctx.stroke();

    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(130, 128);
    ctx.lineTo(85, 210);
    ctx.lineTo(42, 340);
    ctx.stroke();

    for (const [nx, ny, col] of [
      [38, 118, '#7dd3fc'],
      [85, 210, '#fbbf24'],
      [132, 310, '#5eead4'],
      [42, 340, '#f59e0b'],
      [82, 430, '#5eead4'],
    ] as const) {
      ctx.fillStyle = '#071014';
      ctx.beginPath();
      ctx.arc(nx, ny, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = col;
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    drawWeatheringAndCracks(ctx, 4, 8, pw - 8, 496, 1201);

    // Panel 1 (u: 0.333..0.666): LED Departure Board ("発着案内 // PLATFORM 02")
    const x1 = 171;
    ctx.fillStyle = '#0b0e12';
    ctx.fillRect(x1 + 4, 8, pw - 8, 496);
    ctx.strokeStyle = '#526068';
    ctx.lineWidth = 4;
    ctx.strokeRect(x1 + 8, 12, pw - 16, 488);

    ctx.fillStyle = '#18242b';
    ctx.fillRect(x1 + 14, 20, pw - 28, 46);
    ctx.fillStyle = '#9be8f2';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('発着案内', x1 + 85, 48);

    const rows: readonly [number, string, string, string][] = [
      [108, '01  銀河行', '00:42', '#fbbf24'],
      [172, '02  浅瀬駅', 'DELAY', '#38bdf8'],
      [236, '03  終点 ---', 'LOST', '#f87171'],
      [300, '04  区間連絡', '01:15', '#34d399'],
      [364, '05  連絡線', '---', '#f59e0b'],
    ];
    for (const [ry, lbl, st, col] of rows) {
      ctx.fillStyle = '#10161a';
      ctx.fillRect(x1 + 16, ry - 26, pw - 32, 44);
      ctx.fillStyle = col;
      ctx.font = 'bold 15px monospace';
      ctx.textAlign = 'left';
      ctx.fillText(lbl, x1 + 22, ry);
      ctx.font = 'bold 13px monospace';
      ctx.textAlign = 'right';
      ctx.fillText(st, x1 + pw - 22, ry);
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = '#64748b';
    ctx.font = 'bold 13px monospace';
    ctx.fillText('PLATFORM 02', x1 + 85, 456);
    // Dead dark burnout band across lower third
    ctx.fillStyle = 'rgba(4, 6, 8, 0.72)';
    ctx.fillRect(x1 + 10, 290, pw - 20, 46);
    drawWeatheringAndCracks(ctx, x1 + 4, 8, pw - 8, 496, 1202);

    // Panel 2 (u: 0.666..1.0): Web Node Relay ("通信中継 // NODE")
    const x2 = 342;
    ctx.fillStyle = '#081216';
    ctx.fillRect(x2 + 4, 8, pw - 10, 496);
    ctx.strokeStyle = '#3b6d75';
    ctx.lineWidth = 3;
    ctx.strokeRect(x2 + 8, 12, pw - 18, 488);

    ctx.fillStyle = '#5eead4';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText('通信中継', x2 + 84, 54);
    ctx.fillStyle = '#f59e0b';
    ctx.font = 'bold 13px monospace';
    ctx.fillText('WEB // NODE', x2 + 84, 80);

    // Telemetry bars & sine wave
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    for (let x = 22; x <= pw - 28; x += 6) {
      const yOff = Math.sin(x * 0.14) * 34 + Math.cos(x * 0.31) * 14;
      if (x === 22) ctx.moveTo(x2 + x, 210 + yOff);
      else ctx.lineTo(x2 + x, 210 + yOff);
    }
    ctx.stroke();

    for (let b = 0; b < 5; b++) {
      ctx.fillStyle = b % 2 === 0 ? '#2dd4bf' : '#f59e0b';
      ctx.fillRect(x2 + 24, 300 + b * 24, 48 + ((b * 37) % 66), 10);
    }
    drawWeatheringAndCracks(ctx, x2 + 4, 8, pw - 10, 496, 1203);
  });
}

function createArcadeAtlas(maxAniso: number): WeatheredSignPbr {
  return makeWeatheredSignPbr(512, maxAniso, [52, 160, 190, 255], 5209, 'enamelFascia', ctx => {
    ctx.fillStyle = '#070a0f';
    ctx.fillRect(0, 0, 512, 512);

    // Q0 (top-left u:0..0.5, v:0.5..1): CRT Screen A (Space Grid & Pixel Craft)
    ctx.fillStyle = '#081520';
    ctx.fillRect(8, 8, 240, 240);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 4;
    ctx.strokeRect(14, 14, 228, 228);
    ctx.fillStyle = '#7dd3fc';
    ctx.font = 'bold 26px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('STAGE 03', 128, 56);
    // Perspective grid lines
    ctx.strokeStyle = 'rgba(45, 212, 191, 0.58)';
    ctx.lineWidth = 2;
    for (let gx = 28; gx <= 228; gx += 40) {
      ctx.beginPath();
      ctx.moveTo(128 + (gx - 128) * 0.35, 130);
      ctx.lineTo(gx, 232);
      ctx.stroke();
    }
    for (let gy = 145; gy <= 230; gy += 22) {
      ctx.beginPath();
      ctx.moveTo(22, gy);
      ctx.lineTo(234, gy);
      ctx.stroke();
    }
    // Retro pixel craft glyph
    ctx.fillStyle = '#f43f5e';
    ctx.fillRect(116, 102, 24, 12);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(124, 86, 8, 16);
    for (let sy = 16; sy < 238; sy += 6) {
      ctx.fillStyle = 'rgba(4, 8, 14, 0.35)';
      ctx.fillRect(14, sy, 228, 2);
    }
    drawWeatheringAndCracks(ctx, 8, 8, 240, 240, 2201);

    // Q1 (top-right u:0.5..1, v:0.5..1): CRT Screen B (INSERT COIN // CONTINUE?)
    ctx.fillStyle = '#180c14';
    ctx.fillRect(264, 8, 240, 240);
    ctx.strokeStyle = '#fb7185';
    ctx.lineWidth = 4;
    ctx.strokeRect(270, 14, 228, 228);
    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 25px monospace';
    ctx.fillText('INSERT COIN', 384, 84);
    ctx.fillStyle = '#fb7185';
    ctx.font = 'bold 28px monospace';
    ctx.fillText('CONTINUE? 09', 384, 146);
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 18px monospace';
    ctx.fillText('HIGH 994200', 384, 198);
    for (let sy = 16; sy < 238; sy += 6) {
      ctx.fillStyle = 'rgba(8, 4, 10, 0.38)';
      ctx.fillRect(270, sy, 228, 2);
    }
    // Dead CRT bottom blackout
    ctx.fillStyle = 'rgba(6, 5, 8, 0.78)';
    ctx.fillRect(268, 184, 232, 58);
    drawWeatheringAndCracks(ctx, 264, 8, 240, 240, 2202);

    // Q2 (bottom-left u:0..0.5, v:0..0.5): Cabinet Marquee ("COSMIC ARCADE")
    ctx.fillStyle = '#1c1224';
    ctx.fillRect(8, 264, 240, 240);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 6;
    ctx.strokeRect(16, 272, 224, 224);
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText('COSMIC', 128, 356);
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText('遊技場', 128, 418);
    drawWeatheringAndCracks(ctx, 8, 264, 240, 240, 2203);

    // Q3 (bottom-right u:0.5..1, v:0..0.5): Canopy Neon Storefront ("GAME // 遊技場 03")
    ctx.fillStyle = '#161418';
    ctx.fillRect(264, 264, 240, 240);
    ctx.strokeStyle = '#d97757';
    ctx.lineWidth = 6;
    ctx.strokeRect(272, 276, 224, 216);
    ctx.fillStyle = '#67e8f9';
    ctx.font = 'bold 46px sans-serif';
    ctx.fillText('GAME', 384, 360);
    ctx.fillStyle = '#fb923c';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText('遊技場 03', 384, 424);
    // Burnt-out horizontal gap
    ctx.fillStyle = 'rgba(6, 6, 8, 0.82)';
    ctx.fillRect(270, 384, 228, 12);
    drawWeatheringAndCracks(ctx, 264, 264, 240, 240, 2204);
  });
}

function createContactSignAtlas(maxAniso: number): WeatheredSignPbr {
  return makeWeatheredSignPbr(512, maxAniso, [220, 148, 86, 255], 6317, 'enamelFascia', ctx => {
    ctx.fillStyle = '#0d1014';
    ctx.fillRect(0, 0, 512, 512);

    // Top half (v: 0.5..1.0): Japanese retro telephone booth fascia ("電話 • TEL // SIGNAL 05")
    ctx.fillStyle = '#241a10';
    ctx.fillRect(10, 10, 492, 236);
    ctx.fillStyle = '#e8d6b4';
    ctx.fillRect(24, 26, 464, 152);
    ctx.strokeStyle = '#0d9488';
    ctx.lineWidth = 10;
    ctx.strokeRect(24, 26, 464, 152);

    ctx.fillStyle = '#115e59';
    ctx.font = 'bold 74px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('電 話', 200, 128);
    ctx.fillStyle = '#b45309';
    ctx.font = 'bold 44px monospace';
    ctx.fillText('TEL', 392, 124);

    ctx.fillStyle = '#0f766e';
    ctx.fillRect(24, 184, 464, 48);
    ctx.fillStyle = '#f5e8c2';
    ctx.font = 'bold 26px monospace';
    ctx.fillText('SIGNAL BOOTH // 05', 256, 217);
    drawWeatheringAndCracks(ctx, 10, 10, 492, 236, 3301);

    // Bottom half (v: 0..0.5): Rusted portal gantry signboard ("SECTOR 05 // 通信中継局 — CONTACT RELAY")
    ctx.fillStyle = '#181514';
    ctx.fillRect(10, 266, 492, 236);
    ctx.strokeStyle = '#a84418';
    ctx.lineWidth = 7;
    ctx.strokeRect(20, 276, 472, 216);

    ctx.fillStyle = '#f59e56';
    ctx.font = 'bold 42px sans-serif';
    ctx.fillText('通信中継局', 256, 356);
    ctx.fillStyle = '#8ce4d8';
    ctx.font = 'bold 28px monospace';
    ctx.fillText('SECTOR 05 // CONTACT', 256, 424);
    drawWeatheringAndCracks(ctx, 10, 266, 492, 236, 3302);
  });
}

function createHangingIvyMaterial(
  sharedUniforms: { uTime: { value: number }; uRainMix: { value: number } },
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name: 'M_Landmark_HangingIvy_Volumetric3D',
    side: THREE.DoubleSide,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uRainMix: sharedUniforms.uRainMix,
    },
    vertexShader: /* glsl */ `
      attribute vec2 aIvyData;

      uniform float uTime;
      uniform float uRainMix;

      varying vec2 vUv;
      varying vec2 vIvyData;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying float vDropFrac;

      void main() {
        vUv = uv;
        vIvyData = aIvyData;
        vec3 pos = position;
        vec4 instOrigin = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float phase = instOrigin.x * 1.4 + instOrigin.z * 1.9 + instOrigin.y * 0.7;
        // Top y=0 stays pinned to awnings/arches; lower tip sways in 3D breeze
        float dropFrac = clamp(-pos.y, 0.0, 1.0);
        vDropFrac = dropFrac;
        float gust = 1.0 + uRainMix * 0.75;
        pos.x += sin(uTime * 1.35 + phase + dropFrac * 2.2) * (0.048 * gust) * (dropFrac * dropFrac);
        pos.z += cos(uTime * 1.12 + phase * 1.2) * (0.036 * gust) * (dropFrac * dropFrac);

        vec4 wp = modelMatrix * instanceMatrix * vec4(pos, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uRainMix;

      varying vec2 vUv;
      varying vec2 vIvyData;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying float vDropFrac;

      void main() {
        vec3 N = vWorldNormal / max(length(vWorldNormal), 0.0001);
        if (!gl_FrontFacing) N = -N;
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 sunL = normalize(vec3(0.68, 0.32, -0.66));

        // Lateral chevron leaf venation + micro-bump normal perturbation (zero plastic mirror glare!)
        float across = abs(vUv.x * 2.0 - 1.0);
        float midrib = 1.0 - smoothstep(0.0, 0.16, across);
        float lateralVeins = sin((vUv.y * 16.0 - across * 8.5) * 3.14159) * (1.0 - step(0.5, vIvyData.y));
        N = normalize(N + vec3(dFdx(lateralVeins), dFdy(lateralVeins), 0.0) * 0.08);

        float fres = pow(max(1.0 - clamp(abs(dot(N, V)), 0.0, 1.0), 0.0), 2.6);
        float mountAo = smoothstep(0.0, 0.22, vDropFrac) * 0.45 + 0.55;
        float backDarken = gl_FrontFacing ? 1.0 : 0.72;

        vec3 leafCol = mix(vec3(0.015, 0.042, 0.016), vec3(0.038, 0.068, 0.022), vIvyData.x);
        leafCol *= (0.88 + midrib * 0.22 + lateralVeins * 0.06);
        vec3 stemCol = vec3(0.022, 0.024, 0.014);
        vec3 albedo = mix(leafCol, stemCol, step(0.5, vIvyData.y)) * mountAo * backDarken;

        vec2 xz = vWorldPos.xz;
        float lNear =
          exp(-dot(xz - vec2(12.2, -4.4), xz - vec2(12.2, -4.4)) * 0.14) +
          exp(-dot(xz - vec2(-19.8, -9.2), xz - vec2(-19.8, -9.2)) * 0.14) +
          exp(-dot(xz - vec2(-10.6, -5.2), xz - vec2(-10.6, -5.2)) * 0.14) +
          exp(-dot(xz - vec2(32.9, -9.6), xz - vec2(32.9, -9.6)) * 0.14);
        lNear = clamp(lNear, 0.0, 1.0);

        float goboPool = smoothstep(-0.18, 0.72, sin(xz.x * 0.44 + vWorldPos.y * 0.32 + 0.8) * cos(xz.y * 0.38 - vWorldPos.y * 0.24));
        vec3 col = albedo * (0.26 + 0.52 * max(dot(N, sunL), 0.0)) * mix(0.48, 1.28, goboPool);

        // Organic backlit leaf subsurface translucency + soft matte botanical velvet rim (no cyan plastic reflection!)
        float backSss = pow(clamp(dot(-sunL, V), 0.0, 1.0), 2.4) * 0.58 + fres * 0.28;
        col += vec3(0.08, 0.26, 0.09) * backSss * (0.24 + 0.90 * goboPool) * (1.0 - step(0.5, vIvyData.y) * 0.80);
        col += vec3(0.14, 0.34, 0.42) * fres * 0.12 * mix(1.0, 1.65, uRainMix);
        col += albedo * vec3(1.15, 0.78, 0.36) * lNear * (0.28 + 0.52 * fres);

        float camD = length(cameraPosition - vWorldPos);
        float fogDensity = mix(0.0105, 0.0145, uRainMix);
        float fogFactor = (1.0 - exp(-fogDensity * fogDensity * camD * camD)) * (1.0 - smoothstep(6.0, 16.0, vWorldPos.y) * 0.55);
        vec3 fogCol = vec3(0.022, 0.078, 0.105);
        col = mix(col, fogCol, clamp(fogFactor, 0.0, 0.92));

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

export function createCosmicLandmarks(maxAniso: number): CosmicLandmarksWorld {
  const rootGroup = new THREE.Group();
  rootGroup.name = 'Cosmic_Abandoned_Landmarks';

  const stoneTex = createStonePbrTextures(maxAniso);
  const metalTex = createWeatheredMetalTextures(maxAniso);
  const stationBoardAtlas = createStationBoardAtlas(maxAniso);
  const arcadeAtlas = createArcadeAtlas(maxAniso);
  const contactSignAtlas = createContactSignAtlas(maxAniso);

  const ivyUniforms = {
    uTime: { value: 0 },
    uRainMix: { value: 0 },
  };

  // Shared weathered PBR materials (matte mineral stone, corroded matte iron, dry fibrous bark — ZERO plastic wrap!)
  const mossyConcreteMat = createPhotorealStoneMaterial('M_Landmark_MossyRuinsConcrete', 0.95, stoneTex, 0.84);

  const rustedSteelMat = new THREE.MeshStandardMaterial({
    name: 'M_Landmark_RustedSteel',
    color: new THREE.Color('#322924'),
    map: metalTex.albedoMap,
    normalMap: metalTex.normalMap,
    normalScale: new THREE.Vector2(1.25, 1.25),
    roughnessMap: metalTex.roughnessMap,
    roughness: 0.86,
    metalness: 0.46,
    envMapIntensity: 0.55,
  });
  rustedSteelMat.customProgramCacheKey = () => 'landmark-rusted-steel-matte-v3';
  rustedSteelMat.onBeforeCompile = shader => {
    shader.vertexShader = `varying vec3 vRstWp;\n` + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <worldpos_vertex>',
      `#include <worldpos_vertex>
      vRstWp = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
    );
    shader.fragmentShader = `varying vec3 vRstWp;\n` + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      float rPat = 0.5 + 0.5 * sin(vRstWp.x * 5.2 + vRstWp.y * 7.4) * cos(vRstWp.z * 6.1 - vRstWp.y * 4.3);
      float rustIsland = smoothstep(0.32, 0.82, rPat);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.072, 0.028, 0.015), rustIsland * 0.58);
      float wetLow = 1.0 - smoothstep(0.01, 0.18, vRstWp.y);
      diffuseColor.rgb *= mix(1.0, 0.48, wetLow);`,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
      float rPatR = 0.5 + 0.5 * sin(vRstWp.x * 5.2 + vRstWp.y * 7.4) * cos(vRstWp.z * 6.1 - vRstWp.y * 4.3);
      roughnessFactor = mix(clamp(roughnessFactor, 0.56, 0.82), 0.94, smoothstep(0.32, 0.82, rPatR));`,
    );
  };

  const oxidizedBronzeMat = new THREE.MeshStandardMaterial({
    name: 'M_Landmark_OxidizedBronze',
    color: new THREE.Color('#544632'),
    map: metalTex.albedoMap,
    normalMap: metalTex.normalMap,
    normalScale: new THREE.Vector2(1.0, 1.0),
    roughnessMap: metalTex.roughnessMap,
    roughness: 0.58,
    metalness: 0.76,
    envMapIntensity: 0.78,
  });
  oxidizedBronzeMat.customProgramCacheKey = () => 'landmark-oxidized-bronze-matte-v3';
  oxidizedBronzeMat.onBeforeCompile = shader => {
    shader.vertexShader =
      `varying vec3 vBrWp;\nvarying vec3 vBrWn;\n` + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <worldpos_vertex>',
      `#include <worldpos_vertex>
      vBrWp = (modelMatrix * vec4(transformed, 1.0)).xyz;
      vBrWn = normalize(mat3(modelMatrix) * objectNormal);`,
    );
    shader.fragmentShader =
      `varying vec3 vBrWp;\nvarying vec3 vBrWn;\n` + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      vec3 bN = vBrWn / max(length(vBrWn), 0.0001);
      float vPat = 0.5 + 0.5 * sin(vBrWp.x * 9.0 + vBrWp.z * 7.5);
      float verd = smoothstep(0.20, 0.72, bN.y) * smoothstep(0.32, 0.78, vPat);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.046, 0.095, 0.076), verd * 0.72);`,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
      vec3 bNR = vBrWn / max(length(vBrWn), 0.0001);
      float vPatR = 0.5 + 0.5 * sin(vBrWp.x * 9.0 + vBrWp.z * 7.5);
      float verdR = smoothstep(0.20, 0.72, bNR.y) * smoothstep(0.32, 0.78, vPatR);
      roughnessFactor = mix(clamp(roughnessFactor, 0.42, 0.65), 0.92, verdR);`,
    );
  };

  const vineBarkMat = new THREE.MeshStandardMaterial({
    name: 'M_Landmark_VineBark',
    color: new THREE.Color('#342d24'),
    map: stoneTex.albedoMap,
    normalMap: stoneTex.normalMap,
    normalScale: new THREE.Vector2(1.35, 1.35),
    roughnessMap: stoneTex.roughnessMap,
    roughness: 0.93,
    metalness: 0.0,
    envMapIntensity: 0.30,
  });
  vineBarkMat.customProgramCacheKey = () => 'landmark-fibrous-bark-v3';
  vineBarkMat.onBeforeCompile = shader => {
    shader.vertexShader =
      `varying vec3 vBarkWp;\nvarying vec3 vBarkWn;\n` + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <worldpos_vertex>',
      `#include <worldpos_vertex>
      vBarkWp = (modelMatrix * vec4(transformed, 1.0)).xyz;
      vBarkWn = normalize(mat3(modelMatrix) * objectNormal);`,
    );
    shader.fragmentShader =
      `varying vec3 vBarkWp;\nvarying vec3 vBarkWn;\n` +
      GLSL_STONE_DETAIL_NORMAL +
      shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      // Fibrous longitudinal bark furrows + moss on upper root ridges + 0..18cm waterline dampness!
      float barkFurrow = stDetNoise3(vec3(vBarkWp.x * 16.0, vBarkWp.y * 3.8, vBarkWp.z * 16.0));
      diffuseColor.rgb *= (0.58 + 0.68 * barkFurrow);
      float rootMoss = smoothstep(0.35, 0.80, vBarkWn.y) * smoothstep(0.42, 0.74, stDetNoise3(vBarkWp * 3.6 + 5.1));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.022, 0.050, 0.018), rootMoss * 0.78);
      float barkWet = 1.0 - smoothstep(0.01, 0.18, vBarkWp.y);
      diffuseColor.rgb *= mix(1.0, 0.46, barkWet);`,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
      float barkWetR = 1.0 - smoothstep(0.01, 0.18, vBarkWp.y);
      roughnessFactor = mix(0.94, 0.48, barkWetR * 0.75);`,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
      float bCamD = length(vViewPosition);
      if (bCamD < 20.0) {
        float barkH = stDetNoise3(vec3(vBarkWp.x * 26.0, vBarkWp.y * 5.2, vBarkWp.z * 26.0)) * 0.65
                    + stDetNoise3(vBarkWp * 62.0) * 0.35;
        normal = applyWorldDetailBump(-vViewPosition, normal, barkH, 0.024 * (1.0 - smoothstep(6.0, 20.0, bCamD)), faceDirection);
      }`,
    );
  };

  const brokenGlassMat = new THREE.MeshPhysicalMaterial({
    name: 'M_Landmark_BrokenGlass',
    color: new THREE.Color('#0c1d26'),
    roughness: 0.16,
    metalness: 0.08,
    clearcoat: 0.65,
    clearcoatRoughness: 0.12,
    opacity: 0.56,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    envMapIntensity: 1.10,
  });

  const stationDisplayMat = new THREE.MeshPhysicalMaterial({
    name: 'M_Landmark_StationDisplay',
    map: stationBoardAtlas.albedoMap,
    emissiveMap: stationBoardAtlas.emissiveMap,
    roughnessMap: stationBoardAtlas.roughnessMap,
    normalMap: stationBoardAtlas.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    emissive: new THREE.Color('#ffffff'),
    emissiveIntensity: 0.78,
    roughness: 1.0,
    metalness: 0.14,
    clearcoat: 0.24,
    clearcoatRoughness: 0.34,
    reflectivity: 0.65,
    envMapIntensity: 0.72,
  });

  const arcadeDisplayMat = new THREE.MeshPhysicalMaterial({
    name: 'M_Landmark_ArcadeDisplay',
    map: arcadeAtlas.albedoMap,
    emissiveMap: arcadeAtlas.emissiveMap,
    roughnessMap: arcadeAtlas.roughnessMap,
    normalMap: arcadeAtlas.normalMap,
    normalScale: new THREE.Vector2(1.05, 1.05),
    emissive: new THREE.Color('#ffffff'),
    emissiveIntensity: 0.82,
    roughness: 1.0,
    metalness: 0.22,
    clearcoat: 0.12,
    clearcoatRoughness: 0.45,
    reflectivity: 0.55,
    envMapIntensity: 0.58,
  });

  const boothHeaderMat = new THREE.MeshPhysicalMaterial({
    name: 'M_Landmark_ContactDisplay',
    map: contactSignAtlas.albedoMap,
    emissiveMap: contactSignAtlas.emissiveMap,
    roughnessMap: contactSignAtlas.roughnessMap,
    normalMap: contactSignAtlas.normalMap,
    normalScale: new THREE.Vector2(1.10, 1.10),
    emissive: new THREE.Color('#ffffff'),
    emissiveIntensity: 0.74,
    roughness: 1.0,
    metalness: 0.24,
    clearcoat: 0.10,
    clearcoatRoughness: 0.48,
    reflectivity: 0.50,
    envMapIntensity: 0.54,
  });

  const signalCrimsonMat = new THREE.MeshBasicMaterial({
    name: 'M_Landmark_SignalCrimson',
    color: new THREE.Color(1.05, 0.14, 0.18),
  });
  const signalAmberMat = new THREE.MeshBasicMaterial({
    name: 'M_Landmark_SignalAmber',
    color: new THREE.Color(1.15, 0.56, 0.18),
  });
  const filamentWarmMat = new THREE.MeshBasicMaterial({
    name: 'M_Landmark_FilamentWarm',
    color: new THREE.Color(1.32, 0.74, 0.32),
  });

  const ivyMat = createHangingIvyMaterial(ivyUniforms);
  const ivyCardGeom = build3DHangingIvyGeometry();

  const ivyPlacements: { pos: THREE.Vector3; rotY: number; sx: number; sy: number }[] = [];
  const pushIvy = (wx: number, wy: number, wz: number, rotY: number, sx: number, sy: number) => {
    ivyPlacements.push({ pos: new THREE.Vector3(wx, wy, wz), rotY, sx, sy });
  };

  const toWorldPoint = (ox: number, oy: number, oz: number, rotY: number, lx: number, ly: number, lz: number) => {
    const c = Math.cos(rotY);
    const s = Math.sin(rotY);
    return new THREE.Vector3(ox + lx * c + lz * s, oy + ly, oz - lx * s + lz * c);
  };

  // =========================================================================
  // 1. 02 Web Landmark: Ruined Station Departure Boards ([12.2, 0, -4.4])
  // =========================================================================
  const webGroup = new THREE.Group();
  webGroup.name = 'Landmark_RuinedStationBoards';
  webGroup.position.set(12.2, 0, -4.4);

  const webConcreteParts: THREE.BufferGeometry[] = [];
  const webSteelParts: THREE.BufferGeometry[] = [];
  const webDisplayParts: THREE.BufferGeometry[] = [];
  const webVineParts: THREE.BufferGeometry[] = [];

  const stationPylons: readonly [number, number, number, number, number, number, number][] = [
    // [lx, lz, w, h, rotY, rotZ, panelIndex(0..2)]
    [-0.82, 0.32, 0.90, 2.58, 0.14, -0.025, 0],
    [0.06, -0.28, 1.04, 3.28, -0.04, 0.018, 1],
    [0.94, 0.18, 0.80, 2.02, -0.18, 0.032, 2],
  ];

  for (const [px, pz, pw, ph, pry, prz, panelIdx] of stationPylons) {
    const pMat = new THREE.Matrix4()
      .makeTranslation(px, 0, pz)
      .multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, pry, prz)));

    // Cracked mossy concrete plinth footing
    const footing = buildChippedBlockGeometry(pw + 0.36, 0.32, 0.42);
    footing.translate(0, 0.06, 0);
    footing.applyMatrix4(pMat);
    webConcreteParts.push(footing);

    // Side H-beam structural steel posts
    for (const sx of [-pw * 0.5 - 0.04, pw * 0.5 + 0.04]) {
      const post = new THREE.BoxGeometry(0.08, ph, 0.14);
      post.translate(sx, ph * 0.5, 0);
      post.applyMatrix4(pMat);
      webSteelParts.push(post);
    }

    // Main weathered cabinet housing
    const cabinetH = ph - 0.35;
    const cabinet = new THREE.BoxGeometry(pw, cabinetH, 0.16);
    cabinet.translate(0, 0.30 + cabinetH * 0.5, 0);
    cabinet.applyMatrix4(pMat);
    webSteelParts.push(cabinet);

    // Protective weather awning & top lip
    const awning = new THREE.BoxGeometry(pw + 0.22, 0.07, 0.44);
    awning.rotateX(0.14);
    awning.translate(0, ph + 0.02, 0.10);
    awning.applyMatrix4(pMat);
    webSteelParts.push(awning);

    // Front glowing graphic panel
    const u0 = panelIdx / 3 + 0.005;
    const u1 = (panelIdx + 1) / 3 - 0.005;
    const displayFront = new THREE.PlaneGeometry(pw - 0.08, cabinetH - 0.14);
    setQuadUv(displayFront, u0, 0.03, u1, 0.97);
    displayFront.translate(0, 0.30 + cabinetH * 0.5, 0.085);
    displayFront.applyMatrix4(pMat);
    webDisplayParts.push(displayFront);

    // Spiraling woody vine climbing the post and drooping down cabinet side
    const vPts = [
      new THREE.Vector3(-pw * 0.52, -0.05, 0.08),
      new THREE.Vector3(-pw * 0.45, ph * 0.34, 0.12),
      new THREE.Vector3(-pw * 0.12, ph * 0.68, 0.11),
      new THREE.Vector3(pw * 0.34, ph * 0.96, 0.10),
    ];
    const vine = buildVineTube(vPts, 0.032, 0.011, 5, 14);
    vine.applyMatrix4(pMat);
    webVineParts.push(vine);

    // Hanging ivy cards at awning edge & cabinet shoulders (convert to world coordinates)
    for (const frac of [-0.38, -0.14, 0.14, 0.38]) {
      const wIvy = toWorldPoint(12.2 + px, ph - 0.02, -4.4 + pz, pry, pw * frac, 0, 0.16);
      pushIvy(
        wIvy.x,
        wIvy.y,
        wIvy.z,
        pry + frac * 0.45,
        0.78 + Math.abs(frac) * 0.25,
        0.62 + (1 - Math.abs(frac)) * 0.24,
      );
    }
  }

  // Twin-aspect vintage railway signal head above Center Pylon B ([0.06, 3.28, -0.28])
  const sigHousing = new THREE.BoxGeometry(0.24, 0.44, 0.22);
  sigHousing.translate(0.06, 3.48, -0.26);
  webSteelParts.push(sigHousing);
  for (const hy of [3.56, 3.38]) {
    const hood = new THREE.CylinderGeometry(0.068, 0.076, 0.14, 10, 1, true, -Math.PI * 0.5, Math.PI);
    hood.rotateX(-Math.PI * 0.5);
    hood.translate(0.06, hy, -0.10);
    webSteelParts.push(hood);
  }

  // Side rusted electrical breaker box & dangling dead conduit on Pylon C
  const breaker = new THREE.BoxGeometry(0.22, 0.36, 0.18);
  breaker.translate(1.42, 0.85, 0.22);
  webSteelParts.push(breaker);
  webVineParts.push(
    buildCatenaryWire(
      new THREE.Vector3(0.06, 2.75, -0.24),
      new THREE.Vector3(0.94, 1.55, 0.20),
      0.26,
      0.012,
    ),
    buildCatenaryWire(
      new THREE.Vector3(-0.82, 2.15, 0.34),
      new THREE.Vector3(0.06, 1.85, -0.22),
      0.22,
      0.012,
    ),
  );

  const webConcreteMesh = new THREE.Mesh(mergeGeometriesSimple(webConcreteParts), mossyConcreteMat);
  webConcreteMesh.castShadow = true;
  webConcreteMesh.receiveShadow = true;

  const webSteelMesh = new THREE.Mesh(mergeGeometriesSimple(webSteelParts), rustedSteelMat);
  webSteelMesh.castShadow = true;
  webSteelMesh.receiveShadow = true;

  const webDisplayMesh = new THREE.Mesh(mergeGeometriesSimple(webDisplayParts), stationDisplayMat);
  const webVineMesh = new THREE.Mesh(mergeGeometriesSimple(webVineParts), vineBarkMat);
  webVineMesh.castShadow = true;

  const webSigRedGeom = new THREE.CircleGeometry(0.052, 12);
  const webSigRedMesh = new THREE.Mesh(webSigRedGeom, signalCrimsonMat);
  webSigRedMesh.position.set(0.06, 3.56, -0.142);

  const webSigAmberGeom = new THREE.CircleGeometry(0.052, 12);
  const webSigAmberMesh = new THREE.Mesh(webSigAmberGeom, signalAmberMat);
  webSigAmberMesh.position.set(0.06, 3.38, -0.142);

  webGroup.add(
    webConcreteMesh,
    webSteelMesh,
    webDisplayMesh,
    webVineMesh,
    webSigRedMesh,
    webSigAmberMesh,
  );

  // =========================================================================
  // 2. 03 Games Landmark: Sunken Overgrown Arcade Shrine ([-19.8, 0, -9.2])
  // =========================================================================
  const gamesGroup = new THREE.Group();
  gamesGroup.name = 'Landmark_SunkenArcadeShrine';
  gamesGroup.position.set(-19.8, 0, -9.2);
  const gamesRotY = -0.42;
  gamesGroup.rotation.y = gamesRotY;

  const gamesConcreteParts: THREE.BufferGeometry[] = [];
  const gamesSteelParts: THREE.BufferGeometry[] = [];
  const gamesDisplayParts: THREE.BufferGeometry[] = [];
  const gamesVineParts: THREE.BufferGeometry[] = [];

  // 3 sunken tilted CRT arcade cabinets (positioned around center-right of cam_02 clear of bottom-left UI card)
  const cabSpecs: readonly [number, number, number, number, number, number][] = [
    // [lx, ly, lz, rotY, tiltZ, crtPanel(0 or 1)]
    [-1.25, -0.06, -0.20, 0.42, -0.09, 0],
    [0.15, -0.04, -0.60, 0.24, 0.05, 1],
    [1.50, -0.12, 0.25, -0.12, -0.07, 0],
  ];
  for (const [cx, cy, cz, cry, ctz, crtIdx] of cabSpecs) {
    const cMat = new THREE.Matrix4()
      .makeTranslation(cx, cy, cz)
      .multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.06, cry, ctz)));

    // Chipped mossy rubble foundation pad under each sunken cabinet
    const pad = buildChippedBlockGeometry(0.95, 0.22, 0.92);
    pad.translate(0, 0.02, 0);
    pad.applyMatrix4(cMat);
    gamesConcreteParts.push(pad);

    // Lower arcade coin-door pedestal
    const lowerBody = new THREE.BoxGeometry(0.68, 0.64, 0.64);
    lowerBody.translate(0, 0.34, 0);
    lowerBody.applyMatrix4(cMat);
    gamesSteelParts.push(lowerBody);

    // Control deck shelf protruding forward
    const deck = new THREE.BoxGeometry(0.70, 0.10, 0.34);
    deck.translate(0, 0.66, 0.34);
    deck.applyMatrix4(cMat);
    gamesSteelParts.push(deck);

    // Dual joystick shafts & balls on deck
    for (const jx of [-0.15, 0.10]) {
      const stick = new THREE.CylinderGeometry(0.012, 0.014, 0.09, 6);
      stick.translate(jx, 0.75, 0.38);
      stick.applyMatrix4(cMat);
      gamesSteelParts.push(stick);

      const ball = new THREE.SphereGeometry(0.028, 8, 8);
      ball.translate(jx, 0.80, 0.38);
      ball.applyMatrix4(cMat);
      gamesSteelParts.push(ball);
    }

    // Upper slanted CRT housing + side cheek walls
    const crtBox = new THREE.BoxGeometry(0.66, 0.56, 0.52);
    crtBox.translate(0, 0.96, -0.02);
    crtBox.applyMatrix4(cMat);
    gamesSteelParts.push(crtBox);

    // Marquee header box
    const marqueeBox = new THREE.BoxGeometry(0.68, 0.20, 0.26);
    marqueeBox.translate(0, 1.32, 0.14);
    marqueeBox.applyMatrix4(cMat);
    gamesSteelParts.push(marqueeBox);

    // CRT glowing screen face (Q0 or Q1)
    const crtScreen = new THREE.PlaneGeometry(0.56, 0.44);
    if (crtIdx === 0) setQuadUv(crtScreen, 0.02, 0.52, 0.48, 0.98);
    else setQuadUv(crtScreen, 0.52, 0.52, 0.98, 0.98);
    crtScreen.rotateX(-0.24);
    crtScreen.translate(0, 0.94, 0.23);
    crtScreen.applyMatrix4(cMat);
    gamesDisplayParts.push(crtScreen);

    // Illuminated cabinet marquee face (Q2)
    const marqScreen = new THREE.PlaneGeometry(0.60, 0.16);
    setQuadUv(marqScreen, 0.02, 0.04, 0.48, 0.46);
    marqScreen.translate(0, 1.32, 0.275);
    marqScreen.applyMatrix4(cMat);
    gamesDisplayParts.push(marqScreen);

    // Climbing vine wrapping cabinet flank
    const vCab = buildVineTube(
      [
        new THREE.Vector3(-0.36, -0.04, 0.22),
        new THREE.Vector3(-0.38, 0.55, 0.18),
        new THREE.Vector3(-0.24, 1.05, 0.20),
        new THREE.Vector3(0.28, 1.38, 0.16),
      ],
      0.028,
      0.010,
      5,
      10,
    );
    vCab.applyMatrix4(cMat);
    gamesVineParts.push(vCab);

    const cabWorldTop = toWorldPoint(-19.8, 1.38, -9.2, gamesRotY, cx, 0, cz + 0.18);
    pushIvy(cabWorldTop.x, cabWorldTop.y, cabWorldTop.z, gamesRotY + cry, 0.64, 0.56);
  }

  // Tilted storefront neon canopy & rusted steel awning truss behind cabinets (z_local = -1.1)
  const canopyFrameMat = new THREE.Matrix4()
    .makeTranslation(0, 0, -1.1)
    .multiply(new THREE.Matrix4().makeRotationX(0.07));

  for (const sx of [-2.25, 2.25]) {
    const colBase = buildChippedBlockGeometry(0.55, 0.42, 0.55);
    colBase.translate(sx, 0.10, 0);
    colBase.applyMatrix4(canopyFrameMat);
    gamesConcreteParts.push(colBase);

    const leg = new THREE.BoxGeometry(0.18, 3.35, 0.18);
    leg.translate(sx, 1.66, 0);
    leg.applyMatrix4(canopyFrameMat);
    gamesSteelParts.push(leg);
  }

  // Horizontal steel truss lintel & corrugated canopy ribs
  const trussBar = new THREE.BoxGeometry(4.85, 0.22, 0.24);
  trussBar.translate(0, 2.75, 0);
  trussBar.applyMatrix4(canopyFrameMat);
  gamesSteelParts.push(trussBar);

  for (let r = -2.1; r <= 2.1; r += 0.52) {
    const rib = new THREE.BoxGeometry(0.08, 0.09, 1.15);
    rib.rotateX(0.18);
    rib.translate(r, 2.52, 0.46);
    rib.applyMatrix4(canopyFrameMat);
    gamesSteelParts.push(rib);
  }

  // Storefront marquee backing & glowing "GAME // 遊技場 03" neon signboard (Q3)
  const signBack = new THREE.BoxGeometry(2.65, 1.05, 0.16);
  signBack.translate(0, 3.05, 0.12);
  signBack.applyMatrix4(canopyFrameMat);
  gamesSteelParts.push(signBack);

  const canopySign = new THREE.PlaneGeometry(2.48, 0.90);
  setQuadUv(canopySign, 0.52, 0.04, 0.98, 0.46);
  canopySign.translate(0, 3.05, 0.21);
  canopySign.applyMatrix4(canopyFrameMat);
  gamesDisplayParts.push(canopySign);

  // Dangling wires & climbing woody vines along arcade truss
  gamesVineParts.push(
    buildCatenaryWire(new THREE.Vector3(-2.15, 2.65, -0.95), new THREE.Vector3(-0.9, 1.45, -0.35), 0.34, 0.015),
    buildCatenaryWire(new THREE.Vector3(2.15, 2.65, -0.95), new THREE.Vector3(1.2, 1.55, 0.05), 0.32, 0.015),
    buildVineTube(
      [
        new THREE.Vector3(-2.3, -0.05, -1.0),
        new THREE.Vector3(-2.2, 1.35, -0.95),
        new THREE.Vector3(-2.1, 2.75, -0.90),
        new THREE.Vector3(-0.6, 2.95, -0.82),
      ],
      0.045,
      0.015,
      5,
      14,
    ),
    buildVineTube(
      [
        new THREE.Vector3(2.3, -0.05, -1.0),
        new THREE.Vector3(2.2, 1.40, -0.95),
        new THREE.Vector3(2.1, 2.75, -0.88),
        new THREE.Vector3(0.5, 2.85, -0.82),
      ],
      0.045,
      0.015,
      5,
      14,
    ),
  );

  for (const ix of [-2.05, -1.55, -1.05, -0.45, 0.45, 1.05, 1.55, 2.05]) {
    const wPos = toWorldPoint(-19.8, 2.62, -9.2, gamesRotY, ix, 0, -0.45);
    pushIvy(wPos.x, wPos.y, wPos.z, gamesRotY + (ix * 0.15), 0.90, 0.78 + Math.abs(Math.sin(ix * 2.1)) * 0.28);
  }
  for (const ix of [-2.18, 2.18]) {
    for (const iy of [1.45, 2.15]) {
      const wCol = toWorldPoint(-19.8, iy, -9.2, gamesRotY, ix, 0, -0.95);
      pushIvy(wCol.x, wCol.y, wCol.z, gamesRotY + (ix < 0 ? 0.5 : -0.5), 0.74, 0.68);
    }
  }

  const gamesConcreteMesh = new THREE.Mesh(mergeGeometriesSimple(gamesConcreteParts), mossyConcreteMat);
  gamesConcreteMesh.castShadow = true;
  gamesConcreteMesh.receiveShadow = true;
  const gamesSteelMesh = new THREE.Mesh(mergeGeometriesSimple(gamesSteelParts), rustedSteelMat);
  gamesSteelMesh.castShadow = true;
  gamesSteelMesh.receiveShadow = true;
  const gamesDisplayMesh = new THREE.Mesh(mergeGeometriesSimple(gamesDisplayParts), arcadeDisplayMat);
  const gamesVineMesh = new THREE.Mesh(mergeGeometriesSimple(gamesVineParts), vineBarkMat);
  gamesVineMesh.castShadow = true;

  gamesGroup.add(gamesConcreteMesh, gamesSteelMesh, gamesDisplayMesh, gamesVineMesh);

  // =========================================================================
  // 3. 04 About Landmark: Abandoned Overgrown Dome Observatory ([-10.6, 0, -5.2])
  // =========================================================================
  const aboutGroup = new THREE.Group();
  aboutGroup.name = 'Landmark_RuinedObservatory';
  aboutGroup.position.set(-10.6, 0, -5.2);

  const aboutConcreteParts: THREE.BufferGeometry[] = [];
  const aboutSteelParts: THREE.BufferGeometry[] = [];
  const aboutVineParts: THREE.BufferGeometry[] = [];

  // Sunken chipped octagonal mossy concrete foundation piers around perimeter R ~ 2.35m
  const pierCount = 8;
  for (let i = 0; i < pierCount; i++) {
    const ang = (i / pierCount) * Math.PI * 2 + 0.18;
    const pier = buildChippedBlockGeometry(0.68, 0.34 + (i % 3) * 0.08, 0.56);
    pier.rotateY(ang);
    pier.rotateX((i % 2 === 0 ? 1 : -1) * 0.05);
    pier.translate(Math.cos(ang) * 2.32, 0.04, Math.sin(ang) * 2.32);
    aboutConcreteParts.push(pier);
  }

  // Central mossy stepped stone plinth supporting the antique bronze gimbal
  const centerPlinthA = buildChippedBlockGeometry(1.18, 0.24, 1.18);
  centerPlinthA.rotateY(0.4);
  centerPlinthA.translate(0, 0.02, 0);
  const centerPlinthB = buildChippedBlockGeometry(0.76, 0.38, 0.76);
  centerPlinthB.rotateY(-0.2);
  centerPlinthB.translate(0, 0.26, 0);
  aboutConcreteParts.push(centerPlinthA, centerPlinthB);

  const pedStand = new THREE.CylinderGeometry(0.055, 0.11, 0.72, 8);
  pedStand.translate(0, 0.69, 0);
  aboutSteelParts.push(pedStand);

  // 3 riveted rusted-iron observatory dome skeleton arches + 1 fallen collapsed rib
  const archSpecs: readonly [number, number, number, number][] = [
    // [radius, rotY, tiltX, arcRadians]
    [2.38, 0.12, 0.08, Math.PI * 0.98],
    [2.12, 1.24, -0.14, Math.PI * 0.94],
    [1.84, 2.38, 0.22, Math.PI * 0.72],
  ];
  for (const [r, ry, tx, arc] of archSpecs) {
    const aMat = new THREE.Matrix4()
      .makeRotationY(ry)
      .multiply(new THREE.Matrix4().makeRotationX(tx));
    const rib = new THREE.TorusGeometry(r, 0.044, 6, 36, arc);
    rib.applyMatrix4(aMat);
    aboutSteelParts.push(rib);

    // Riveted gusset collars along arch rib
    for (let k = 1; k <= 5; k++) {
      const a = (k / 6) * arc;
      const collar = new THREE.CylinderGeometry(0.064, 0.064, 0.11, 6);
      collar.rotateZ(a + Math.PI * 0.5);
      collar.translate(Math.cos(a) * r, Math.sin(a) * r, 0);
      collar.applyMatrix4(aMat);
      aboutSteelParts.push(collar);
    }

    // Spiraling woody vine climbing the arch rib
    const vPts: THREE.Vector3[] = [];
    for (let s = 0; s <= 6; s++) {
      const a = (s / 6) * arc * 0.85 + 0.04;
      const vr = r + Math.sin(s * 1.9) * 0.06;
      const vz = Math.cos(s * 2.1) * 0.07;
      vPts.push(new THREE.Vector3(Math.cos(a) * vr, Math.sin(a) * vr, vz).applyMatrix4(aMat));
    }
    aboutVineParts.push(buildVineTube(vPts, 0.036, 0.012, 5, 16));

    // Hanging ivy curtains from arch crown, shoulders & lower ribs
    const crownPt = new THREE.Vector3(0, r - 0.05, 0).applyMatrix4(aMat);
    pushIvy(-10.6 + crownPt.x, crownPt.y, -5.2 + crownPt.z, ry, 0.95, 0.92);
    for (const angOff of [0.62, 0.95, 2.15, 2.48]) {
      if (angOff >= arc) continue;
      const sidePt = new THREE.Vector3(Math.cos(angOff) * r, Math.sin(angOff) * r, 0).applyMatrix4(aMat);
      pushIvy(-10.6 + sidePt.x, sidePt.y, -5.2 + sidePt.z, ry + angOff * 0.5, 0.80, 0.76);
    }
  }

  // Broken collapsed iron rib dipping gracefully down into the water
  const brokenRib = new THREE.TorusGeometry(1.75, 0.038, 6, 18, Math.PI * 0.42);
  brokenRib.rotateZ(-0.62);
  brokenRib.rotateY(-0.55);
  brokenRib.translate(0.95, 0.05, 1.05);
  aboutSteelParts.push(brokenRib);

  const aboutConcreteMesh = new THREE.Mesh(mergeGeometriesSimple(aboutConcreteParts), mossyConcreteMat);
  aboutConcreteMesh.castShadow = true;
  aboutConcreteMesh.receiveShadow = true;
  const aboutSteelMesh = new THREE.Mesh(mergeGeometriesSimple(aboutSteelParts), rustedSteelMat);
  aboutSteelMesh.castShadow = true;
  aboutSteelMesh.receiveShadow = true;
  const aboutVineMesh = new THREE.Mesh(mergeGeometriesSimple(aboutVineParts), vineBarkMat);
  aboutVineMesh.castShadow = true;

  // Animated antique oxidized-bronze inner armillary gimbal + flickering warm filament core
  const aboutGimbalGroup = new THREE.Group();
  aboutGimbalGroup.position.set(0, 1.05, 0);
  const gimbalParts: THREE.BufferGeometry[] = [
    new THREE.TorusGeometry(0.52, 0.026, 8, 32),
    (() => {
      const r2 = new THREE.TorusGeometry(0.40, 0.020, 8, 28);
      r2.rotateY(Math.PI * 0.5);
      return r2;
    })(),
    (() => {
      const bar = new THREE.CylinderGeometry(0.012, 0.012, 0.96, 6);
      bar.rotateZ(0.45);
      return bar;
    })(),
  ];
  const gimbalGeom = mergeGeometriesSimple(gimbalParts);
  const gimbalMesh = new THREE.Mesh(gimbalGeom, oxidizedBronzeMat);
  gimbalMesh.castShadow = true;

  const coreGeom = new THREE.OctahedronGeometry(0.082, 1);
  const coreMesh = new THREE.Mesh(coreGeom, filamentWarmMat);
  aboutGimbalGroup.add(gimbalMesh, coreMesh);

  aboutGroup.add(aboutConcreteMesh, aboutSteelMesh, aboutVineMesh, aboutGimbalGroup);

  // =========================================================================
  // 4. 05 Contact Landmark: Derelict Signal Portal & Telephone Booth ([31, 0, -11])
  // =========================================================================
  const contactGroup = new THREE.Group();
  contactGroup.name = 'Landmark_DerelictSignalGate';
  contactGroup.position.set(31.0, 0, -11.0);

  const contactConcreteParts: THREE.BufferGeometry[] = [];
  const contactSteelParts: THREE.BufferGeometry[] = [];
  const contactDisplayParts: THREE.BufferGeometry[] = [];
  const contactGlassParts: THREE.BufferGeometry[] = [];
  const contactVineParts: THREE.BufferGeometry[] = [];

  // Twin vertical lattice towers at local x = -2.95 and +2.95, H = 4.75m
  for (const px of [-2.95, 2.95]) {
    const basePlinth = buildChippedBlockGeometry(1.18, 0.44, 1.18);
    basePlinth.translate(px, 0.08, 0);
    contactConcreteParts.push(basePlinth);

    // 4 corner angle-steel pier legs per tower
    for (const dx of [-0.30, 0.30]) {
      for (const dz of [-0.30, 0.30]) {
        const leg = new THREE.BoxGeometry(0.08, 4.75, 0.08);
        leg.translate(px + dx, 2.38, dz);
        contactSteelParts.push(leg);
      }
    }
    // Horizontal cross-tiers & ladder rungs
    for (let y = 0.7; y <= 4.3; y += 0.85) {
      const collar = new THREE.BoxGeometry(0.68, 0.07, 0.68);
      collar.translate(px, y, 0);
      contactSteelParts.push(collar);
    }
    for (let y = 0.45; y <= 4.1; y += 0.42) {
      const rung = new THREE.CylinderGeometry(0.014, 0.014, 0.56, 5);
      rung.rotateZ(Math.PI * 0.5);
      rung.translate(px, y, 0.32);
      contactSteelParts.push(rung);
    }

    // Spiraling woody vines up both lattice piers
    contactVineParts.push(
      buildVineTube(
        [
          new THREE.Vector3(px + (px < 0 ? 0.32 : -0.32), -0.04, 0.35),
          new THREE.Vector3(px - 0.18, 1.45, 0.36),
          new THREE.Vector3(px + 0.22, 3.05, 0.34),
          new THREE.Vector3(px, 4.65, 0.25),
        ],
        0.044,
        0.015,
        5,
        16,
      ),
    );
  }

  // Overhead horizontal portal bridge truss at y = 4.65m (spanning x: -3.25..+3.25)
  for (const by of [4.38, 4.78]) {
    for (const bz of [-0.28, 0.28]) {
      const chord = new THREE.BoxGeometry(6.55, 0.10, 0.10);
      chord.translate(0, by, bz);
      contactSteelParts.push(chord);
    }
  }
  for (let bx = -2.7; bx <= 2.7; bx += 0.90) {
    const strut = new THREE.BoxGeometry(0.08, 0.44, 0.60);
    strut.translate(bx, 4.58, 0);
    contactSteelParts.push(strut);
  }

  // Overhead weathered "SECTOR 05 // 通信中継局 — CONTACT" signboard (bottom half of contactSignAtlas)
  const portalBoardBack = new THREE.BoxGeometry(3.45, 0.86, 0.14);
  portalBoardBack.translate(0, 4.56, 0.32);
  contactSteelParts.push(portalBoardBack);

  const portalSignFront = new THREE.PlaneGeometry(3.30, 0.74);
  setQuadUv(portalSignFront, 0.02, 0.03, 0.98, 0.47);
  portalSignFront.translate(0, 4.56, 0.40);
  contactDisplayParts.push(portalSignFront);

  // Twin tilted parabolic radio dishes & Yagi antenna mast above portal bridge
  for (const [dx, dYaw, dTilt] of [
    [-1.65, 0.35, -0.45],
    [1.85, -0.28, -0.35],
  ] as const) {
    const dishMat = new THREE.Matrix4()
      .makeTranslation(dx, 5.18, 0.10)
      .multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(dTilt, dYaw, 0)));
    const dish = new THREE.SphereGeometry(0.56, 14, 10, 0, Math.PI * 2, 0, 0.95);
    dish.rotateX(Math.PI * 0.5);
    dish.applyMatrix4(dishMat);
    contactSteelParts.push(dish);

    const feed = new THREE.CylinderGeometry(0.015, 0.025, 0.42, 6);
    feed.rotateX(Math.PI * 0.5);
    feed.translate(0, 0, 0.34);
    feed.applyMatrix4(dishMat);
    contactSteelParts.push(feed);
  }

  // Bent central relay antenna mast & crimson aviation beacon
  const relayMast = new THREE.CylinderGeometry(0.025, 0.045, 1.35, 6);
  relayMast.rotateZ(0.08);
  relayMast.translate(0.15, 5.45, 0);
  contactSteelParts.push(relayMast);

  // Sagging overhead cables + hanging ivy curtains from portal truss
  contactVineParts.push(
    buildCatenaryWire(new THREE.Vector3(-2.65, 4.35, 0.24), new THREE.Vector3(-0.95, 4.35, 0.24), 0.36, 0.016),
    buildCatenaryWire(new THREE.Vector3(0.95, 4.35, 0.24), new THREE.Vector3(2.65, 4.35, 0.24), 0.40, 0.016),
  );
  for (const ix of [-2.65, -2.05, -1.35, -0.65, 0.65, 1.35, 2.05, 2.65]) {
    pushIvy(31.0 + ix, 4.35, -11.0 + 0.34, ix * 0.12, 0.94, 0.92 + Math.abs(Math.cos(ix)) * 0.25);
  }
  for (const px of [-2.95, 2.95]) {
    for (const py of [1.85, 3.05, 4.05]) {
      pushIvy(31.0 + px, py, -11.0 + 0.34, px < 0 ? 0.45 : -0.45, 0.78, 0.74);
    }
  }

  // Right-inner mossy terrace (local [+1.9, 0.04, +1.4] -> world [32.9, 0.04, -9.6]):
  // Half-flooded vine-draped retro Japanese Telephone / Signal Booth (completely clear of bottom-left Contact card)
  const boothRotY = -0.35;
  const boothMat = new THREE.Matrix4()
    .makeTranslation(1.9, 0.04, 1.4)
    .multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.03, boothRotY, -0.03)));

  const boothSlab = buildChippedBlockGeometry(1.48, 0.22, 1.48);
  boothSlab.translate(0, 0.04, 0);
  boothSlab.applyMatrix4(boothMat);
  contactConcreteParts.push(boothSlab);

  const bw = 0.96;
  const bh = 2.26;
  for (const cx of [-bw * 0.5, bw * 0.5]) {
    for (const cz of [-bw * 0.5, bw * 0.5]) {
      const mullion = new THREE.BoxGeometry(0.07, bh, 0.07);
      mullion.translate(cx, bh * 0.5, cz);
      mullion.applyMatrix4(boothMat);
      contactSteelParts.push(mullion);
    }
  }
  // Booth kickplate walls & overhanging cornice roof
  const kickFront = new THREE.BoxGeometry(bw, 0.52, 0.05);
  kickFront.translate(0, 0.26, -bw * 0.5);
  const kickLeft = new THREE.BoxGeometry(0.05, 0.52, bw);
  kickLeft.translate(-bw * 0.5, 0.26, 0);
  const kickRight = new THREE.BoxGeometry(0.05, 0.52, bw);
  kickRight.translate(bw * 0.5, 0.26, 0);
  const boothRoof = new THREE.BoxGeometry(bw + 0.18, 0.34, bw + 0.18);
  boothRoof.translate(0, bh + 0.12, 0);
  for (const p of [kickFront, kickLeft, kickRight, boothRoof]) {
    p.applyMatrix4(boothMat);
    contactSteelParts.push(p);
  }

  // Interior vintage payphone pedestal & receiver silhouette
  const phonePed = new THREE.BoxGeometry(0.28, 0.62, 0.24);
  phonePed.translate(0, 1.05, -0.18);
  phonePed.applyMatrix4(boothMat);
  contactSteelParts.push(phonePed);

  // Cracked semi-translucent glass panes
  for (const [gx, gz, gw, ry] of [
    [0, -bw * 0.5, bw - 0.10, 0],
    [-bw * 0.5, 0, bw - 0.10, Math.PI * 0.5],
    [bw * 0.5, 0, bw - 0.10, Math.PI * 0.5],
  ] as const) {
    const pane = new THREE.PlaneGeometry(gw, 1.48);
    pane.rotateY(ry);
    pane.translate(gx, 1.32, gz);
    pane.applyMatrix4(boothMat);
    contactGlassParts.push(pane);
  }

  // Glowing "電話 • TEL // SIGNAL 05" illuminated header fascia (top half of contactSignAtlas)
  for (const [fx, fz, ry] of [
    [0, bw * 0.5 + 0.095, 0],
    [-bw * 0.5 - 0.095, 0, -Math.PI * 0.5],
  ] as const) {
    const fascia = new THREE.PlaneGeometry(bw - 0.02, 0.30);
    setQuadUv(fascia, 0.02, 0.52, 0.98, 0.98);
    fascia.rotateY(ry);
    fascia.translate(fx, bh + 0.12, fz);
    fascia.applyMatrix4(boothMat);
    contactDisplayParts.push(fascia);
  }

  // Climbing vine up telephone booth & hanging ivy over booth awning
  const boothVine = buildVineTube(
    [
      new THREE.Vector3(-0.50, 0.02, 0.48),
      new THREE.Vector3(-0.52, 1.05, 0.50),
      new THREE.Vector3(-0.42, 2.05, 0.48),
      new THREE.Vector3(0.32, 2.40, 0.50),
    ],
    0.032,
    0.011,
    5,
    12,
  );
  boothVine.applyMatrix4(boothMat);
  contactVineParts.push(boothVine);

  const boothIvyPos = toWorldPoint(31.0 + 1.9, bh + 0.04, -11.0 + 1.4, boothRotY, -0.25, 0, bw * 0.56);
  pushIvy(boothIvyPos.x, boothIvyPos.y, boothIvyPos.z, boothRotY, 0.78, 0.68);
  const boothIvyPosB = toWorldPoint(31.0 + 1.9, bh + 0.04, -11.0 + 1.4, boothRotY, 0.26, 0, bw * 0.56);
  pushIvy(boothIvyPosB.x, boothIvyPosB.y, boothIvyPosB.z, boothRotY + 0.4, 0.72, 0.62);

  // =========================================================================
  // 4B. Flanking Carved Ruined Stone Colonnade Pillars & Megalithic Piers (28 towering ivy-clad pillars across 5 vistas)
  // =========================================================================
  const colonnadeConcreteParts: THREE.BufferGeometry[] = [];
  const colonnadeVineParts: THREE.BufferGeometry[] = [];
  // [wx, wz, height, width, rotY, leanZ] — strictly on outer shoulders clear of roads, sky windows & UI cards
  const colonnadeSpecs: readonly [number, number, number, number, number, number][] = [
    // 01 Apps outer sanctuary colonnade flanks (towering @galaziart-scale stacked-stone piers)
    [-4.65, -3.4, 4.85, 0.62, 0.18, -0.04],
    [5.45, -3.5, 5.45, 0.64, -0.22, 0.04],
    [-5.85, -7.2, 6.85, 0.70, -0.14, 0.05],
    [6.65, -6.9, 6.35, 0.68, 0.24, -0.05],
    [-6.35, -11.4, 7.80, 0.74, 0.12, -0.04],
    [7.25, -11.2, 7.45, 0.72, -0.16, 0.04],
    // 02 Web station colonnade flanks (clear of Planet_Main upper-left sky!)
    [8.45, -4.8, 4.95, 0.60, 0.16, -0.04],
    [16.05, -4.9, 6.25, 0.66, -0.20, 0.05],
    [9.15, -7.8, 4.45, 0.58, -0.12, 0.03],
    [16.65, -8.0, 7.35, 0.72, 0.18, -0.05],
    [17.15, -11.8, 8.10, 0.76, -0.15, 0.04],
    // 03 Games sunken colonnade corridor flanks
    [-23.8, -7.2, 5.65, 0.66, -0.36, 0.05],
    [-16.6, -7.6, 5.25, 0.64, -0.44, -0.04],
    [-24.6, -10.8, 7.25, 0.72, -0.30, -0.05],
    [-16.2, -11.2, 6.85, 0.70, -0.48, 0.05],
    [-25.2, -14.6, 8.35, 0.76, 0.22, -0.04],
    [-15.8, -14.8, 7.95, 0.74, -0.24, 0.04],
    // 04 About observatory colonnade flanks (framing dome without blocking IcePlanet!)
    [-6.45, -4.6, 4.35, 0.58, 0.26, -0.04],
    [-14.4, -5.8, 6.15, 0.66, -0.18, 0.05],
    [-7.55, -8.6, 5.45, 0.62, -0.22, 0.04],
    [-14.9, -9.1, 7.25, 0.72, 0.15, -0.05],
    [-15.4, -12.8, 8.15, 0.76, -0.14, 0.04],
    // 05 Contact signal portal colonnade flanks
    [25.9, -7.4, 5.35, 0.64, -0.16, 0.04],
    [35.2, -7.8, 5.65, 0.66, 0.18, -0.04],
    [26.1, -10.6, 6.85, 0.70, 0.20, -0.05],
    [35.4, -11.0, 7.15, 0.72, -0.18, 0.05],
    [26.4, -14.4, 8.25, 0.76, -0.12, 0.04],
    [35.7, -14.8, 8.45, 0.78, 0.14, -0.04],
  ];

  for (let ci = 0; ci < colonnadeSpecs.length; ci++) {
    const [cx, cz, ch, cw, cry, clz] = colonnadeSpecs[ci];
    const colMat = new THREE.Matrix4()
      .makeTranslation(cx, -0.08, cz)
      .multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.025, cry, clz)));

    // Stepped classical plinth base
    const baseA = buildChippedBlockGeometry(cw * 1.48, 0.26, cw * 1.48);
    baseA.translate(0, 0.13, 0);
    baseA.applyMatrix4(colMat);
    const baseB = buildChippedBlockGeometry(cw * 1.24, 0.20, cw * 1.24);
    baseB.translate(0, 0.34, 0);
    baseB.applyMatrix4(colMat);
    colonnadeConcreteParts.push(baseA, baseB);

    // Multi-course stacked carved masonry blocks + projecting relief cornice bands
    const drumCount = Math.max(6, Math.round(ch / 0.68));
    const drumH = (ch - 0.40) / drumCount;
    for (let d = 0; d < drumCount; d++) {
      const taper = 1.0 - (d / drumCount) * 0.16;
      const drum = buildChippedBlockGeometry(cw * taper, drumH - 0.02, cw * taper);
      drum.rotateY(((ci + d) % 2 === 0 ? 1 : -1) * 0.032);
      drum.translate(0, 0.42 + (d + 0.5) * drumH, 0);
      drum.applyMatrix4(colMat);
      colonnadeConcreteParts.push(drum);

      if (d % 3 === 2 || d === drumCount - 1) {
        const band = buildChippedBlockGeometry(cw * taper * 1.18, 0.11, cw * taper * 1.18);
        band.translate(0, 0.42 + (d + 0.94) * drumH, 0);
        band.applyMatrix4(colMat);
        colonnadeConcreteParts.push(band);
      }
    }

    // Broken cantilevered stone architrave stub on taller piers
    if (ci % 2 === 0) {
      const lintelStub = buildChippedBlockGeometry(cw * 1.85, 0.28, cw * 0.92);
      lintelStub.translate((ci % 4 === 0 ? 1 : -1) * cw * 0.36, ch + 0.12, 0);
      lintelStub.applyMatrix4(colMat);
      colonnadeConcreteParts.push(lintelStub);
    }

    // Twin climbing woody vines spiraling around pillar + 7 tiered 3D ivy curtains encrusting base-to-summit!
    colonnadeVineParts.push(
      buildVineTube(
        [
          new THREE.Vector3(-cw * 0.52, 0.08, cw * 0.40),
          new THREE.Vector3(cw * 0.50, ch * 0.34, cw * 0.48),
          new THREE.Vector3(-cw * 0.44, ch * 0.68, cw * 0.48),
          new THREE.Vector3(cw * 0.22, ch + 0.02, cw * 0.34),
        ],
        0.038,
        0.014,
        5,
        16,
      ).applyMatrix4(colMat),
    );

    for (let iv = 0; iv < 7; iv++) {
      const ivAng = cry + iv * 1.35;
      const ivH = Math.min(ch, 1.35 + (iv / 6) * (ch - 1.38));
      const radOut = cw * (0.52 - (iv / 7) * 0.06);
      pushIvy(
        cx + Math.cos(ivAng) * radOut,
        ivH,
        cz + Math.sin(ivAng) * radOut,
        ivAng + Math.PI * 0.5,
        0.92 + (ci % 3) * 0.12,
        0.85 + (iv % 2 === 0 ? 0.32 : 0.14),
      );
    }

    // 3 Thick 3D Gnarled Ancient Tree Roots coiling down the stone pier & flaring across the mossy bank into the water!
    for (let rIdx = 0; rIdx < 3; rIdx++) {
      const rAng0 = cry + rIdx * 2.09 + 0.35;
      const twistDir = (ci + rIdx) % 2 === 0 ? 1 : -1;
      const startY = Math.min(ch * 0.78, 2.4 + rIdx * 1.15);
      const flareDist = 0.85 + ((ci * 3 + rIdx) % 4) * 0.28;
      const rootPts: THREE.Vector3[] = [];
      for (let s = 0; s <= 5; s++) {
        const t = s / 5;
        const a = rAng0 + twistDir * t * 1.45;
        const rad = t < 0.68
          ? cw * 0.52 + Math.sin(t * 9.0 + rIdx) * 0.04
          : cw * 0.54 + Math.pow((t - 0.68) / 0.32, 1.25) * flareDist;
        const ry = t < 0.68
          ? startY * (1 - Math.pow(t / 0.68, 1.12)) + 0.18
          : 0.18 * (1 - (t - 0.68) / 0.32) + 0.02;
        rootPts.push(new THREE.Vector3(Math.cos(a) * rad, ry, Math.sin(a) * rad));
      }
      colonnadeVineParts.push(buildVineTube(rootPts, 0.088, 0.024, 6, 16).applyMatrix4(colMat));
    }
  }

  // 3 Grand Multi-Voussoir Broken Cathedral Stone Arches framing the vistas (clear of Planet_Main & IcePlanet discs!)
  const sanctuaryArchSpecs: readonly [number, number, number, number, number, number][] = [
    // [centerX, centerZ, springY, spanRadius, gapStartRad, gapEndRad]
    [0.85, -13.2, 6.8, 6.85, 1.12, 1.98],   // 01 Apps grand broken stone arch (wide gap at crown so Planet_Main + Rings shine unobstructed!)
    [-20.4, -14.8, 6.4, 5.45, 1.25, 1.85],  // 03 Games sunken colonnade arch
    [30.8, -14.6, 6.8, 5.25, 1.18, 1.92],   // 05 Contact sanctuary arch
  ];
  for (let ai = 0; ai < sanctuaryArchSpecs.length; ai++) {
    const [ax, az, ay, arad, g0, g1] = sanctuaryArchSpecs[ai];
    const nStones = 17;
    for (let k = 0; k < nStones; k++) {
      const th = (k / (nStones - 1)) * Math.PI;
      if (th > g0 && th < g1) continue;
      const vx = ax - Math.cos(th) * arad;
      const vy = ay + Math.sin(th) * (arad * 0.68);
      const vz = az + Math.sin(k * 2.1 + ai) * 0.05;
      const voussoir = buildChippedBlockGeometry(0.76, 0.88, 1.18);
      const vMat = new THREE.Matrix4()
        .makeTranslation(vx, vy, vz)
        .multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.02, 0.04 * Math.sin(k), th - Math.PI * 0.5)));
      voussoir.applyMatrix4(vMat);
      colonnadeConcreteParts.push(voussoir);

      if (k % 2 === 1) {
        pushIvy(vx, vy - 0.34, vz + 0.35, k * 0.7, 1.08, 1.25 + (k % 3) * 0.25);
      }
    }
  }

  const colonnadeConcreteMesh = new THREE.Mesh(
    mergeGeometriesSimple(colonnadeConcreteParts),
    mossyConcreteMat,
  );
  colonnadeConcreteMesh.name = 'Landmark_Ruined_Colonnade_Pillars';
  colonnadeConcreteMesh.castShadow = true;
  colonnadeConcreteMesh.receiveShadow = true;

  const colonnadeVineMesh = new THREE.Mesh(
    mergeGeometriesSimple(colonnadeVineParts),
    vineBarkMat,
  );
  colonnadeVineMesh.name = 'Landmark_Ruined_Colonnade_Vines';
  colonnadeVineMesh.castShadow = true;

  const contactConcreteMesh = new THREE.Mesh(mergeGeometriesSimple(contactConcreteParts), mossyConcreteMat);
  contactConcreteMesh.castShadow = true;
  contactConcreteMesh.receiveShadow = true;
  const contactSteelMesh = new THREE.Mesh(mergeGeometriesSimple(contactSteelParts), rustedSteelMat);
  contactSteelMesh.castShadow = true;
  contactSteelMesh.receiveShadow = true;
  const contactDisplayMesh = new THREE.Mesh(mergeGeometriesSimple(contactDisplayParts), boothHeaderMat);
  const contactGlassMesh = new THREE.Mesh(mergeGeometriesSimple(contactGlassParts), brokenGlassMat);
  const contactVineMesh = new THREE.Mesh(mergeGeometriesSimple(contactVineParts), vineBarkMat);
  contactVineMesh.castShadow = true;

  // Crimson apex beacon + booth interior warm ceiling filament
  const portalBeaconGeom = new THREE.SphereGeometry(0.11, 10, 10);
  const portalBeaconMesh = new THREE.Mesh(portalBeaconGeom, signalCrimsonMat);
  portalBeaconMesh.position.set(0.09, 6.12, 0);

  const boothBulbGeom = new THREE.CylinderGeometry(0.03, 0.03, 0.46, 8);
  boothBulbGeom.rotateZ(Math.PI * 0.5);
  const boothBulbMesh = new THREE.Mesh(boothBulbGeom, filamentWarmMat);
  boothBulbMesh.position.set(1.9, 2.02, 1.4);
  boothBulbMesh.rotation.y = boothRotY;

  contactGroup.add(
    contactConcreteMesh,
    contactSteelMesh,
    contactDisplayMesh,
    contactGlassMesh,
    contactVineMesh,
    portalBeaconMesh,
    boothBulbMesh,
  );

  // =========================================================================
  // 5. Shared Instanced Hanging Ivy Garlands across all 4 landmarks
  // =========================================================================
  const ivyInst = new THREE.InstancedMesh(ivyCardGeom, ivyMat, ivyPlacements.length);
  ivyInst.name = 'Landmark_Hanging_Ivy_Curtains';
  ivyInst.frustumCulled = false;
  const iDummy = new THREE.Object3D();
  for (let i = 0; i < ivyPlacements.length; i++) {
    const p = ivyPlacements[i];
    iDummy.position.copy(p.pos);
    iDummy.rotation.set(0, p.rotY, 0);
    iDummy.scale.set(p.sx, p.sy, 1);
    iDummy.updateMatrix();
    ivyInst.setMatrixAt(i, iDummy.matrix);
  }
  ivyInst.instanceMatrix.needsUpdate = true;

  rootGroup.add(
    webGroup,
    gamesGroup,
    aboutGroup,
    contactGroup,
    colonnadeConcreteMesh,
    colonnadeVineMesh,
    ivyInst,
  );

  return {
    group: rootGroup,
    webGroup,
    gamesGroup,
    aboutGroup,
    contactGroup,
    update(time: number, rainMix: number) {
      ivyUniforms.uTime.value = time;
      ivyUniforms.uRainMix.value = rainMix;

      // Gentle antique armillary gimbal spin & slight pendulum wobble
      aboutGimbalGroup.rotation.y = time * 0.14;
      aboutGimbalGroup.rotation.x = 0.36 + Math.sin(time * 0.28) * 0.05;

      // Realistic slow vintage neon/CRT hum with glossy glass reflections preserved
      const stationHum = 0.66 + 0.06 * Math.sin(time * 2.1) + 0.02 * Math.sin(time * 13.7);
      stationDisplayMat.emissiveIntensity = Math.max(0.56, Math.min(0.76, stationHum));

      const arcadeHum = 0.68 + 0.06 * Math.sin(time * 3.4) + 0.03 * Math.cos(time * 19.1);
      arcadeDisplayMat.emissiveIntensity = Math.max(0.58, Math.min(0.78, arcadeHum));

      const boothHum = 0.62 + 0.07 * Math.sin(time * 2.6) + 0.03 * Math.sin(time * 11.3);
      boothHeaderMat.emissiveIntensity = Math.max(0.52, Math.min(0.74, boothHum));

      const redPulse = 0.62 + 0.38 * Math.sin(time * 1.9);
      signalCrimsonMat.color.setRGB(1.05 * redPulse, 0.14 * redPulse, 0.18 * redPulse);

      const amberPulse = 0.72 + 0.28 * Math.cos(time * 1.5);
      signalAmberMat.color.setRGB(1.15 * amberPulse, 0.56 * amberPulse, 0.18 * amberPulse);

      const filFlicker = 0.90 + 0.08 * Math.sin(time * 4.9) + 0.04 * Math.cos(time * 14.3);
      filamentWarmMat.color.setRGB(1.32 * filFlicker, 0.74 * filFlicker, 0.32 * filFlicker);
    },
    dispose() {
      webConcreteMesh.geometry.dispose();
      webSteelMesh.geometry.dispose();
      webDisplayMesh.geometry.dispose();
      webVineMesh.geometry.dispose();
      webSigRedGeom.dispose();
      webSigAmberGeom.dispose();

      gamesConcreteMesh.geometry.dispose();
      gamesSteelMesh.geometry.dispose();
      gamesDisplayMesh.geometry.dispose();
      gamesVineMesh.geometry.dispose();

      aboutConcreteMesh.geometry.dispose();
      aboutSteelMesh.geometry.dispose();
      aboutVineMesh.geometry.dispose();
      gimbalGeom.dispose();
      coreGeom.dispose();

      contactConcreteMesh.geometry.dispose();
      contactSteelMesh.geometry.dispose();
      contactDisplayMesh.geometry.dispose();
      contactGlassMesh.geometry.dispose();
      contactVineMesh.geometry.dispose();
      portalBeaconGeom.dispose();
      boothBulbGeom.dispose();

      colonnadeConcreteMesh.geometry.dispose();
      colonnadeVineMesh.geometry.dispose();
      ivyCardGeom.dispose();

      mossyConcreteMat.dispose();
      rustedSteelMat.dispose();
      oxidizedBronzeMat.dispose();
      vineBarkMat.dispose();
      brokenGlassMat.dispose();
      stationDisplayMat.dispose();
      arcadeDisplayMat.dispose();
      boothHeaderMat.dispose();
      signalCrimsonMat.dispose();
      signalAmberMat.dispose();
      filamentWarmMat.dispose();
      ivyMat.dispose();

      stoneTex.dispose();
      metalTex.dispose();
      stationBoardAtlas.dispose();
      arcadeAtlas.dispose();
      contactSignAtlas.dispose();
    },
  };
}
