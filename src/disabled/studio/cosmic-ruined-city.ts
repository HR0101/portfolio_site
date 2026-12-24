import * as THREE from 'three';
import {
  GLSL_STONE_DETAIL_NORMAL,
  createPhotorealStoneMaterial,
  createStonePbrTextures,
  createWeatheredMetalTextures,
} from './cosmic-micro-details';
import {
  contactSpurCenterX,
  crossCenterZ,
  gamesSpurCenterX,
  isOnRoadCarriageway,
  roadCenterX,
} from './cosmic-road';

export interface RuinedCityWorld {
  group: THREE.Group;
  update(time: number, rainMix: number): void;
  dispose(): void;
}

interface FacadePbrTextures {
  albedoMap: THREE.DataTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
  emissiveMap: THREE.DataTexture;
  dispose(): void;
}

interface TowerSpec {
  id: string;
  x: number;
  z: number;
  w: number;
  h: number;
  d: number;
  rotY: number;
  leanX: number;
  leanZ: number;
  variant: 0 | 1;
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

function periodicHash2(ix: number, iy: number, period: number, seed: number): number {
  const px = ((ix % period) + period) % period;
  const py = ((iy % period) + period) % period;
  let h = (px * 374761393 + py * 668265263 + seed * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function cellHash(cx: number, cy: number, seed: number): number {
  let h = (cx * 374761393 + cy * 668265263 + seed * 982451653) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function tileableValueNoise(u: number, v: number, period: number, seed: number): number {
  const gx = u * period;
  const gy = v * period;
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const fx = gx - x0;
  const fy = gy - y0;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);

  const n00 = periodicHash2(x0, y0, period, seed);
  const n10 = periodicHash2(x0 + 1, y0, period, seed);
  const n01 = periodicHash2(x0, y0 + 1, period, seed);
  const n11 = periodicHash2(x0 + 1, y0 + 1, period, seed);

  const nx0 = n00 + (n10 - n00) * ux;
  const nx1 = n01 + (n11 - n01) * ux;
  return nx0 + (nx1 - nx0) * uy;
}

function buildNormalMapFromHeight(
  heights: Float32Array,
  size: number,
  strength: number,
  maxAniso: number,
): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  const mask = size - 1;
  for (let y = 0; y < size; y++) {
    const ym1 = (y - 1) & mask;
    const yp1 = (y + 1) & mask;
    for (let x = 0; x < size; x++) {
      const xm1 = (x - 1) & mask;
      const xp1 = (x + 1) & mask;

      const tl = heights[ym1 * size + xm1];
      const tc = heights[ym1 * size + x];
      const tr = heights[ym1 * size + xp1];
      const ml = heights[y * size + xm1];
      const mr = heights[y * size + xp1];
      const bl = heights[yp1 * size + xm1];
      const bc = heights[yp1 * size + x];
      const br = heights[yp1 * size + xp1];

      const dx = (tr + 2 * mr + br - (tl + 2 * ml + bl)) * strength;
      const dy = (bl + 2 * bc + br - (tl + 2 * tc + tr)) * strength;
      const dz = 1.0;
      const invLen = 1.0 / Math.hypot(dx, dy, dz);

      const idx = (y * size + x) * 4;
      data[idx] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = maxAniso;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createFacadePbrTextures(maxAniso: number, variant: 0 | 1): FacadePbrTextures {
  const size = 1024;
  const invSize = 1 / size;
  const bays = variant === 0 ? 12 : 16;
  const seed = variant === 0 ? 419 : 977;

  const heights = new Float32Array(size * size);
  const albedoData = new Uint8Array(size * size * 4);
  const roughData = new Uint8Array(size * size * 4);
  const emissiveData = new Uint8Array(size * size * 4);

  const concreteBase = variant === 0 ? [22, 27, 34] : [16, 21, 29];
  const glassBase = variant === 0 ? [12, 22, 33] : [9, 18, 28];

  for (let y = 0; y < size; y++) {
    const v = y * invSize;
    const gridY = v * bays;
    const bayY = Math.floor(gridY);
    const ly = gridY - bayY; // 0..1 within floor

    for (let x = 0; x < size; x++) {
      const u = x * invSize;
      const gridX = u * bays;
      const bayX = Math.floor(gridX);
      const lx = gridX - bayX; // 0..1 within bay

      const idx = y * size + x;
      const p4 = idx * 4;

      const macro = tileableValueNoise(u, v, 8, seed + 11);
      const mid = tileableValueNoise(u, v, 32, seed + 29);
      const micro = tileableValueNoise(u, v, 128, seed + 53);
      const rainStreak = tileableValueNoise(u, v * 0.22, 64, seed + 79);
      const storyBand = 0.65 + 0.35 * tileableValueNoise(u * 0.5, v * 0.25, 4, seed + 199);

      // Spandrel + pilaster borders framing each window opening
      const padX = variant === 0 ? 0.14 : 0.11;
      const padYTop = variant === 0 ? 0.15 : 0.13;
      const padYBot = variant === 0 ? 0.17 : 0.14;
      const inWindow = lx > padX && lx < 1 - padX && ly > padYTop && ly < 1 - padYBot;

      // Central vertical mullion & horizontal transom bar inside window bay
      const isMullion =
        inWindow &&
        (Math.abs(lx - 0.5) < (variant === 0 ? 0.022 : 0.018) ||
          (variant === 1 && Math.abs(ly - 0.44) < 0.016));

      // Concrete tie-holes & recessed spandrel joint line
      const jointLine = ly < 0.025 || lx < 0.02;
      const tieHole =
        !inWindow &&
        (Math.hypot(lx - 0.075, ly - 0.08) < 0.016 ||
          Math.hypot(lx - 0.925, ly - 0.08) < 0.016);

      // Rain runoff grime streaks cascading down concrete beneath window sills
      const belowSill = !inWindow && ly > 1 - padYBot && lx > padX - 0.03 && lx < 1 - padX + 0.03;
      const streakMask = belowSill ? Math.max(0, 1 - (ly - (1 - padYBot)) * 4.5) * (0.55 + rainStreak * 0.45) : 0;

      // Spalled concrete damage pockets
      const spallN = tileableValueNoise(u, v, 48, seed + 137);
      const isSpall = !inWindow && spallN < 0.15;

      let r = concreteBase[0];
      let g = concreteBase[1];
      let b = concreteBase[2];
      let height = 0.72 + micro * 0.08 + mid * 0.06;
      let rough = 0.86 + micro * 0.10 - mid * 0.06;
      let er = 0;
      let eg = 0;
      let eb = 0;

      if (!inWindow || isMullion) {
        const concreteVar = (0.72 + macro * 0.34 + micro * 0.12) * storyBand;
        const grime = Math.max(0, 1 - rainStreak * 1.45) * 0.25 + streakMask * 0.42;
        const factor = concreteVar * (1 - grime) * (isMullion ? 0.52 : 1.0);
        r = Math.round(concreteBase[0] * factor);
        g = Math.round(concreteBase[1] * factor);
        b = Math.round(concreteBase[2] * factor);

        if (isMullion) {
          height = 0.46 + micro * 0.03;
          rough = 0.62;
        } else {
          if (ly > 1 - padYBot && ly < 1 - padYBot + 0.032 && lx > padX - 0.02 && lx < 1 - padX + 0.02) {
            // Weathered subtle sill shadow (no bright outline)
            height = 0.78;
            r = Math.round(r * 0.92);
            g = Math.round(g * 0.92);
            b = Math.round(b * 0.92);
          }
          if (jointLine || tieHole) {
            height = 0.52;
            r = Math.round(r * 0.58);
            g = Math.round(g * 0.58);
            b = Math.round(b * 0.58);
          }
          if (isSpall) {
            height = 0.44 + micro * 0.12;
            rough = 0.95;
            r = Math.round(r * 0.65);
            g = Math.round(g * 0.62);
            b = Math.round(b * 0.60);
          }
        }
      } else {
        // Window interior pane (sub-pane left/right of mullion)
        const paneIdx = lx < 0.5 ? 0 : 1;
        const paneRnd = cellHash(bayX * 2 + paneIdx, bayY, seed + 313);
        const litRnd = cellHash(bayX * 2 + paneIdx, bayY, seed + 521);

        const wx = (lx - padX) / (1 - 2 * padX);
        const wy = (ly - padYTop) / (1 - padYTop - padYBot);
        const cornerDust = Math.hypot(wx - 0.5, wy - 0.5);

        const litThreshold = variant === 0 ? 0.935 : 0.948;

        if (litRnd >= litThreshold) {
          // Sparse surviving warm tungsten, pale amber & cool cyan office interiors with blinds
          const tonePick = cellHash(bayX, bayY, seed + 701);
          const blind = 0.44 + 0.56 * (0.5 + 0.5 * Math.sin(wy * Math.PI * 16));
          const falloff = Math.max(0.20, 1 - cornerDust * 1.1) * (0.45 + 0.55 * (1 - wy));
          const lvl = blind * falloff * (0.68 + mid * 0.32);

          if (tonePick < 0.48) {
            // Muted warm tungsten (#f29e4c)
            r = Math.round(38 + lvl * 130);
            g = Math.round(26 + lvl * 84);
            b = Math.round(14 + lvl * 38);
            er = Math.round(242 * lvl);
            eg = Math.round(158 * lvl);
            eb = Math.round(76 * lvl);
          } else if (tonePick < 0.74) {
            // Pale warm interior (#e8c28a)
            r = Math.round(36 + lvl * 124);
            g = Math.round(32 + lvl * 102);
            b = Math.round(24 + lvl * 72);
            er = Math.round(232 * lvl);
            eg = Math.round(194 * lvl);
            eb = Math.round(138 * lvl);
          } else {
            // Cool office cyan (#64c4ea)
            r = Math.round(20 + lvl * 56);
            g = Math.round(36 + lvl * 104);
            b = Math.round(44 + lvl * 128);
            er = Math.round(100 * lvl);
            eg = Math.round(196 * lvl);
            eb = Math.round(234 * lvl);
          }

          height = 0.32;
          rough = 0.22 + micro * 0.12;
        } else if (paneRnd < 0.30) {
          // Shattered hollow dark window bay with occasional jagged glass shard in bottom corner
          const shard = wx + wy > 1.56 && wx > 0.72 && micro > 0.42;
          if (shard) {
            r = Math.round(glassBase[0] * 1.35);
            g = Math.round(glassBase[1] * 1.35);
            b = Math.round(glassBase[2] * 1.35);
            rough = 0.06;
            height = 0.36;
          } else {
            r = Math.round(3 + macro * 4);
            g = Math.round(5 + macro * 5);
            b = Math.round(8 + macro * 6);
            rough = 0.92;
            height = 0.08 + micro * 0.04;
          }
        } else {
          // Intact coated architectural solar-control curtain glass with subtle per-pane pillow warp
          const dust = Math.max(0, (wy - 0.62) * 0.65 + cornerDust * 0.25 + (1 - rainStreak) * 0.15);
          const reflBoost = 1.05 + macro * 0.45;
          const pillowWarp = Math.sin(wx * Math.PI) * Math.sin(wy * Math.PI) * (paneRnd - 0.5) * 0.11;
          r = Math.round(glassBase[0] * reflBoost + dust * 8);
          g = Math.round(glassBase[1] * reflBoost + dust * 10);
          b = Math.round(glassBase[2] * reflBoost + dust * 14);
          rough = Math.min(0.11, 0.025 + dust * 0.08 + micro * 0.02);
          height = 0.34 + pillowWarp + micro * 0.01;
        }
      }

      heights[idx] = Math.max(0, Math.min(1, height));
      albedoData[p4] = Math.max(0, Math.min(255, r));
      albedoData[p4 + 1] = Math.max(0, Math.min(255, g));
      albedoData[p4 + 2] = Math.max(0, Math.min(255, b));
      albedoData[p4 + 3] = 255;

      const rb = Math.round(Math.max(0.03, Math.min(0.98, rough)) * 255);
      roughData[p4] = rb;
      roughData[p4 + 1] = rb;
      roughData[p4 + 2] = rb;
      roughData[p4 + 3] = 255;

      emissiveData[p4] = Math.max(0, Math.min(255, er));
      emissiveData[p4 + 1] = Math.max(0, Math.min(255, eg));
      emissiveData[p4 + 2] = Math.max(0, Math.min(255, eb));
      emissiveData[p4 + 3] = 255;
    }
  }

  // Single-pass bevel + fine sand grit preserves crisp concrete spandrel/pore grain
  const tempHeights = new Float32Array(size * size);
  const mask = size - 1;
  for (let y = 0; y < size; y++) {
    const ym1 = (y - 1) & mask;
    const yp1 = (y + 1) & mask;
    for (let x = 0; x < size; x++) {
      const xm1 = (x - 1) & mask;
      const xp1 = (x + 1) & mask;
      const sum =
        heights[ym1 * size + xm1] +
        heights[ym1 * size + x] +
        heights[ym1 * size + xp1] +
        heights[y * size + xm1] +
        heights[y * size + x] * 3.0 +
        heights[y * size + xp1] +
        heights[yp1 * size + xm1] +
        heights[yp1 * size + x] +
        heights[yp1 * size + xp1];
      const fineSand = (periodicHash2(x, y, size, seed + 617) - 0.5) * 0.035;
      tempHeights[y * size + x] = sum / 11 + fineSand;
    }
  }
  heights.set(tempHeights);

  const makeTex = (buf: Uint8Array, srgb: boolean) => {
    const t = new THREE.DataTexture(buf, size, size, THREE.RGBAFormat);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = maxAniso;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.needsUpdate = true;
    return t;
  };

  const albedoMap = makeTex(albedoData, true);
  const emissiveMap = makeTex(emissiveData, true);
  const roughnessMap = makeTex(roughData, false);
  const normalMap = buildNormalMapFromHeight(heights, size, 1.65, maxAniso);

  return {
    albedoMap,
    normalMap,
    roughnessMap,
    emissiveMap,
    dispose() {
      albedoMap.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
      emissiveMap.dispose();
    },
  };
}

function createFacadeMaterial(
  variant: 0 | 1,
  textures: FacadePbrTextures,
): THREE.MeshPhysicalMaterial {
  const mat = new THREE.MeshPhysicalMaterial({
    name: `M_Ruined_Skyscraper_Facade_${variant}`,
    map: textures.albedoMap,
    normalMap: textures.normalMap,
    normalScale: new THREE.Vector2(1.05, 1.05),
    roughnessMap: textures.roughnessMap,
    emissiveMap: textures.emissiveMap,
    emissive: new THREE.Color('#ffffff'),
    emissiveIntensity: 0.76,
    roughness: 1.0,
    metalness: 1.0,
    reflectivity: 0.65,
    clearcoat: 0.01,
    clearcoatRoughness: 0.12,
    envMapIntensity: 1.35,
  });

  mat.customProgramCacheKey = () => `ruined-facade-matte-v4-${variant}`;
  mat.onBeforeCompile = shader => {
    shader.vertexShader = `varying vec3 vCityWorldPos;\n` + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <worldpos_vertex>',
      `#include <worldpos_vertex>
      vec4 cwPos = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        cwPos = instanceMatrix * cwPos;
      #endif
      vCityWorldPos = (modelMatrix * cwPos).xyz;`,
    );

    shader.fragmentShader = `varying vec3 vCityWorldPos;\n` + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      // Capillary flood darkening strictly along 0..22cm waterline (not glossy up to 1.85m!)
      float floodWet = 1.0 - smoothstep(0.01, 0.22, vCityWorldPos.y);
      float baseAo = smoothstep(-0.15, 0.55, vCityWorldPos.y);
      diffuseColor.rgb *= mix(1.0, 0.42, floodWet) * mix(0.48, 1.0, baseAo);`,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
      float isGlassPane = 1.0 - smoothstep(0.14, 0.34, roughnessFactor);
      float floodWetR = 1.0 - smoothstep(0.01, 0.18, vCityWorldPos.y);
      // Concrete spandrels stay dry chalky matte (0.88..0.96); intact glass panes stay dusty-glossy (0.08..0.24)
      float concreteR = mix(clamp(roughnessFactor, 0.88, 0.96), 0.36, floodWetR);
      roughnessFactor = mix(concreteR, clamp(roughnessFactor, 0.07, 0.24), isGlassPane);`,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <metalnessmap_fragment>',
      `#include <metalnessmap_fragment>
      float isGlassM = 1.0 - smoothstep(0.16, 0.38, roughnessFactor);
      metalnessFactor = mix(0.02, 0.72, isGlassM);`,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_physical_fragment>',
      `#include <lights_physical_fragment>
      #ifdef USE_CLEARCOAT
        float isGlassC = 1.0 - smoothstep(0.16, 0.38, roughnessFactor);
        // Zero clearcoat on concrete spandrels; subtle coated reflection strictly inside glass window panes!
        material.clearcoat = isGlassC * 0.78;
        material.clearcoatRoughness = mix(0.92, 0.09, isGlassC);
      #endif`,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      float inCanyonX = smoothstep(-4.0, 6.0, vCityWorldPos.x) * (1.0 - smoothstep(20.0, 32.0, vCityWorldPos.x));
      float inCanyonZ = smoothstep(-76.0, -52.0, vCityWorldPos.z) * (1.0 - smoothstep(-34.0, -24.0, vCityWorldPos.z));
      float redH = exp(-max(vCityWorldPos.y, 0.0) * 0.38) * smoothstep(-0.2, 0.5, vCityWorldPos.y);
      totalEmissiveRadiance += vec3(0.06, 0.022, 0.014) * (inCanyonX * inCanyonZ * redH);`,
    );
  };

  return mat;
}

function mergeGeometriesSimple(geoms: THREE.BufferGeometry[]): THREE.BufferGeometry {
  if (geoms.length === 0) {
    return new THREE.BoxGeometry(0.001, 0.001, 0.001);
  }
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
  const indices = new Uint32Array(totalIdx);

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

function mergeBotanicalGeometries(geoms: THREE.BufferGeometry[]): THREE.BufferGeometry {
  if (geoms.length === 0) {
    return new THREE.BoxGeometry(0.001, 0.001, 0.001);
  }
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
  const botanical = new Float32Array(totalVerts * 3);
  const indices = new Uint32Array(totalIdx);

  let vOffset = 0;
  let iOffset = 0;

  for (const g of geoms) {
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    const u = g.getAttribute('uv');
    const b = g.getAttribute('aBotanical');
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
      if (b) {
        botanical[k3] = b.getX(i);
        botanical[k3 + 1] = b.getY(i);
        botanical[k3 + 2] = b.getZ(i);
      } else {
        botanical[k3] = 0;
        botanical[k3 + 1] = 1;
        botanical[k3 + 2] = 0;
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
  merged.setAttribute('aBotanical', new THREE.BufferAttribute(botanical, 3));
  merged.setIndex(new THREE.BufferAttribute(indices, 1));
  return merged;
}

function buildBoxWithWorldUvs(
  w: number,
  h: number,
  d: number,
  tileW: number,
  tileH: number,
  concreteRoofs = false,
  roofShearX = 0,
  roofShearZ = 0,
): THREE.BufferGeometry {
  const isRuinedMass = concreteRoofs || roofShearX !== 0 || roofShearZ !== 0;
  const geom = new THREE.BoxGeometry(w, h, d, isRuinedMass ? 5 : 2, isRuinedMass ? 4 : 2, isRuinedMass ? 5 : 2);
  const pos = geom.getAttribute('position');
  const norm = geom.getAttribute('normal');
  const uv = geom.getAttribute('uv');

  for (let i = 0; i < pos.count; i++) {
    let px = pos.getX(i);
    let py = pos.getY(i);
    let pz = pos.getZ(i);
    const nx = norm.getX(i);
    const ny = norm.getY(i);
    const nz = norm.getZ(i);

    if (Math.abs(ny) > 0.5) {
      if (concreteRoofs) {
        // Sample clean weathered concrete spandrel border so roofs never show window panes
        uv.setXY(i, 0.015 + ((px / w) + 0.5) * 0.08, 0.015 + ((pz / d) + 0.5) * 0.08);
      } else {
        uv.setXY(i, (px + w * 0.5) / tileW, (pz + d * 0.5) / tileW);
      }
    } else if (Math.abs(nx) > 0.5) {
      uv.setXY(i, (pz + d * 0.5) / tileW, (py + h * 0.5) / tileH);
    } else if (Math.abs(nz) > 0.5) {
      uv.setXY(i, (px + w * 0.5) / tileW, (py + h * 0.5) / tileH);
    }

    // Asymmetric fractured roofline shear + crumbled parapet notch breakup + subtle edge spalling
    if (isRuinedMass) {
      const spallHash =
        Math.sin(px * 4.3 + py * 2.9 + pz * 3.7 + w * 1.7 + d * 2.3) * 0.5 +
        Math.cos(px * 9.1 - pz * 7.7 + h * 1.1) * 0.5;
      if (py > h * 0.22) {
        const topFrac = Math.max(0, (py - h * 0.22) / (h * 0.28));
        const diag =
          (px / Math.max(w * 0.5, 0.1)) * roofShearX +
          (pz / Math.max(d * 0.5, 0.1)) * roofShearZ;
        const parapetNotch =
          Math.min(0, spallHash - 0.08) * Math.min(h * 0.14, 1.35) * topFrac;
        py += diag * topFrac * 0.9 + parapetNotch;
        if (Math.abs(px) < w * 0.12 && Math.abs(pz) < d * 0.12 && ny > 0.5) {
          py -= Math.abs(roofShearX) * 0.28 + 0.18;
        }
      }
      // Subtle weathered vertical arris chipping on outer corners
      const cornerX = Math.max(0, Math.abs(px) / Math.max(w * 0.5, 0.05) - 0.78) / 0.22;
      const cornerZ = Math.max(0, Math.abs(pz) / Math.max(d * 0.5, 0.05) - 0.78) / 0.22;
      const arris = cornerX * cornerZ * Math.max(0, spallHash) * Math.min(w, d) * 0.042;
      if (arris > 0.0001) {
        px -= Math.sign(px) * arris;
        pz -= Math.sign(pz) * arris;
      }
      pos.setXYZ(i, px, py, pz);
    }
  }

  if (isRuinedMass) {
    geom.computeVertexNormals();
  }
  return geom;
}

function buildCatenaryTubeGeometry(
  p0: THREE.Vector3,
  p1: THREE.Vector3,
  sag: number,
  radius: number,
  segments = 14,
): THREE.BufferGeometry {
  const points: THREE.Vector3[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const p = new THREE.Vector3().lerpVectors(p0, p1, t);
    p.y -= 4 * sag * t * (1 - t);
    points.push(p);
  }
  const curve = new THREE.CatmullRomCurve3(points);
  return new THREE.TubeGeometry(curve, segments, radius, 5, false);
}

function buildJerseyBarrierGeometry(): THREE.BufferGeometry {
  const geom = new THREE.BoxGeometry(1.45, 0.56, 0.44, 1, 2, 1);
  const pos = geom.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    let z = pos.getZ(i);
    if (y > 0.2) z *= 0.34;
    else if (y > -0.05) z *= 0.54;
    pos.setXYZ(i, x, y, z);
  }
  geom.computeVertexNormals();
  return geom;
}

function buildBeveledCurbGeometry(w: number, h: number, len: number): THREE.BufferGeometry {
  const geom = new THREE.BoxGeometry(w, h, len, 2, 2, 3);
  const pos = geom.getAttribute('position');
  const uv = geom.getAttribute('uv');
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    const z = pos.getZ(i);
    const chip = Math.sin(x * 13.7 + z * 9.3) * 0.012 + Math.cos(z * 17.1 - y * 11.4) * 0.009;
    if (y > h * 0.22 && Math.abs(x) > w * 0.30) {
      x *= 0.88;
      y -= h * 0.06;
    }
    x += chip * 0.7;
    y += chip * 0.5;
    pos.setXYZ(i, x, y, z);
    if (Math.abs(y) > h * 0.25) {
      uv.setXY(i, x * 0.85, z * 0.85);
    } else {
      uv.setXY(i, z * 0.85, y * 1.4);
    }
  }
  geom.computeVertexNormals();
  return geom;
}

function buildRubbleShoalGeometry(): THREE.BufferGeometry {
  const geom = new THREE.IcosahedronGeometry(1, 3);
  const pos = geom.getAttribute('position');
  const uv = geom.getAttribute('uv');
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const hFrac = THREE.MathUtils.clamp((v.y + 0.15) / 1.15, 0, 1);
    const undul =
      0.86 +
      0.08 * Math.sin(v.x * 4.2 + v.z * 3.1) +
      0.05 * Math.cos(v.z * 6.8 - v.x * 5.3);
    v.x *= undul;
    v.z *= undul;
    v.y = hFrac * undul;
    pos.setXYZ(i, v.x, v.y, v.z);
    uv.setXY(i, v.x * 1.6, v.z * 1.6);
  }
  geom.computeVertexNormals();
  return geom;
}

interface VFoldedBladeOpts {
  length: number;
  baseWidth: number;
  segs: number;
  arch: number;
  vFoldDepth: number;
  twist?: number;
  profile?: 'grass' | 'leaf' | 'serrated';
  leanPitch?: number;
  leanRoll?: number;
  leanYaw?: number;
  offsetX?: number;
  offsetY?: number;
  offsetZ?: number;
  seed?: number;
  ao?: number;
  partId?: number;
}

interface TaperedStemOpts {
  length: number;
  rBase: number;
  rTip: number;
  segs: number;
  arch: number;
  leanPitch?: number;
  leanRoll?: number;
  leanYaw?: number;
  offsetX?: number;
  offsetY?: number;
  offsetZ?: number;
  seed?: number;
  ao?: number;
  partId?: number;
}

function setBotanicalAttribute(
  geom: THREE.BufferGeometry,
  seed: number,
  ao: number,
  partId: number,
): void {
  const count = geom.getAttribute('position').count;
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    arr[i * 3] = seed;
    arr[i * 3 + 1] = ao;
    arr[i * 3 + 2] = partId;
  }
  geom.setAttribute('aBotanical', new THREE.BufferAttribute(arr, 3));
}

function evalStemArchPoint(
  length: number,
  arch: number,
  t: number,
  leanPitch = 0,
  leanYaw = 0,
  leanRoll = 0,
  offsetX = 0,
  offsetY = 0,
  offsetZ = 0,
): THREE.Vector3 {
  const p = new THREE.Vector3(
    0,
    length * (t - Math.abs(arch) * 0.16 * t * t),
    length * arch * t * t,
  );
  p.applyEuler(new THREE.Euler(leanPitch, leanYaw, leanRoll, 'YXZ'));
  p.x += offsetX;
  p.y += offsetY;
  p.z += offsetZ;
  return p;
}

function buildVFoldedBlade(opts: VFoldedBladeOpts): THREE.BufferGeometry {
  const {
    length,
    baseWidth,
    segs,
    arch,
    vFoldDepth,
    twist = 0,
    profile = 'grass',
    leanPitch = 0,
    leanRoll = 0,
    leanYaw = 0,
    offsetX = 0,
    offsetY = 0,
    offsetZ = 0,
    seed = 0.5,
    ao = 1.0,
    partId = 0.0,
  } = opts;

  const ringCount = Math.max(2, segs);
  const vertCount = ringCount * 3 + 1;
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const botanical = new Float32Array(vertCount * 3);
  const indices: number[] = [];

  const profileFactor = (t: number): number => {
    if (profile === 'leaf') {
      return Math.max(0.06, Math.sin(Math.pow(t, 0.72) * Math.PI));
    }
    if (profile === 'serrated') {
      return Math.max(
        0.08,
        Math.sin(Math.pow(t, 0.75) * Math.PI) * (0.72 + 0.34 * Math.abs(Math.sin(t * Math.PI * 4.5))),
      );
    }
    return Math.max(0.06, 1 - Math.pow(t, 1.45));
  };

  for (let s = 0; s < ringCount; s++) {
    const t = s / ringCount;
    const wf = profileFactor(t);
    const hw = baseWidth * 0.5 * wf;
    const vd = vFoldDepth * wf;
    const yLocal = length * (t - Math.abs(arch) * 0.18 * t * t);
    const archZ = length * arch * t * t;
    const tw = twist * t;
    const cosT = Math.cos(tw);
    const sinT = Math.sin(tw);
    const aoVal = Math.max(0.18, Math.min(1.0, ao * (0.42 + 0.58 * t)));

    const pts: readonly [number, number, number][] = [
      [-hw, vd, 0.0],
      [0, -vd * 0.65, 0.5],
      [hw, vd, 1.0],
    ];
    for (let k = 0; k < 3; k++) {
      const [lx, lzBase, u] = pts[k];
      const rx = lx * cosT + lzBase * sinT;
      const rz = -lx * sinT + lzBase * cosT + archZ;
      const vi = s * 3 + k;
      positions[vi * 3] = rx;
      positions[vi * 3 + 1] = yLocal;
      positions[vi * 3 + 2] = rz;
      uvs[vi * 2] = u;
      uvs[vi * 2 + 1] = t;
      botanical[vi * 3] = seed;
      botanical[vi * 3 + 1] = aoVal;
      botanical[vi * 3 + 2] = partId;
    }
  }

  // Sharp pointed apex tip
  const tipIdx = ringCount * 3;
  positions[tipIdx * 3] = 0;
  positions[tipIdx * 3 + 1] = length * (1 - Math.abs(arch) * 0.18);
  positions[tipIdx * 3 + 2] = length * arch;
  uvs[tipIdx * 2] = 0.5;
  uvs[tipIdx * 2 + 1] = 1.0;
  botanical[tipIdx * 3] = seed;
  botanical[tipIdx * 3 + 1] = Math.max(0.18, Math.min(1.0, ao));
  botanical[tipIdx * 3 + 2] = partId;

  for (let s = 0; s < ringCount - 1; s++) {
    const r0 = s * 3;
    const r1 = (s + 1) * 3;
    indices.push(r0 + 0, r0 + 1, r1 + 1, r0 + 0, r1 + 1, r1 + 0);
    indices.push(r0 + 1, r0 + 2, r1 + 2, r0 + 1, r1 + 2, r1 + 1);
  }
  const rLast = (ringCount - 1) * 3;
  indices.push(rLast + 0, rLast + 1, tipIdx, rLast + 1, rLast + 2, tipIdx);

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geom.setAttribute('aBotanical', new THREE.BufferAttribute(botanical, 3));
  geom.setIndex(indices);
  geom.applyMatrix4(
    new THREE.Matrix4().compose(
      new THREE.Vector3(offsetX, offsetY, offsetZ),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(leanPitch, leanYaw, leanRoll, 'YXZ')),
      new THREE.Vector3(1, 1, 1),
    ),
  );
  geom.computeVertexNormals();
  return geom;
}

function buildTaperedStem3D(opts: TaperedStemOpts): THREE.BufferGeometry {
  const {
    length,
    rBase,
    rTip,
    segs,
    arch,
    leanPitch = 0,
    leanRoll = 0,
    leanYaw = 0,
    offsetX = 0,
    offsetY = 0,
    offsetZ = 0,
    seed = 0.5,
    ao = 0.85,
    partId = 0.5,
  } = opts;

  const rings = Math.max(2, segs);
  const vertCount = (rings + 1) * 3;
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const botanical = new Float32Array(vertCount * 3);
  const indices: number[] = [];

  for (let s = 0; s <= rings; s++) {
    const t = s / rings;
    const r = rBase + (rTip - rBase) * t;
    const yLocal = length * (t - Math.abs(arch) * 0.16 * t * t);
    const zCenter = length * arch * t * t;
    const aoVal = Math.max(0.20, Math.min(1.0, ao * (0.45 + 0.55 * t)));

    for (let k = 0; k < 3; k++) {
      const ang = (k * Math.PI * 2) / 3;
      const vi = s * 3 + k;
      positions[vi * 3] = Math.cos(ang) * r;
      positions[vi * 3 + 1] = yLocal;
      positions[vi * 3 + 2] = zCenter + Math.sin(ang) * r;
      uvs[vi * 2] = k / 3;
      uvs[vi * 2 + 1] = t;
      botanical[vi * 3] = seed;
      botanical[vi * 3 + 1] = aoVal;
      botanical[vi * 3 + 2] = partId;
    }
  }

  for (let s = 0; s < rings; s++) {
    for (let k = 0; k < 3; k++) {
      const kn = (k + 1) % 3;
      const i00 = s * 3 + k;
      const i01 = s * 3 + kn;
      const i10 = (s + 1) * 3 + k;
      const i11 = (s + 1) * 3 + kn;
      indices.push(i00, i01, i11, i00, i11, i10);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geom.setAttribute('aBotanical', new THREE.BufferAttribute(botanical, 3));
  geom.setIndex(indices);
  geom.applyMatrix4(
    new THREE.Matrix4().compose(
      new THREE.Vector3(offsetX, offsetY, offsetZ),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(leanPitch, leanYaw, leanRoll, 'YXZ')),
      new THREE.Vector3(1, 1, 1),
    ),
  );
  geom.computeVertexNormals();
  return geom;
}

function build3DGrassClumpGeometry(): THREE.BufferGeometry {
  const rng = seededRng(51201);
  const parts: THREE.BufferGeometry[] = [];

  // 13 individually arched V-folded 3D blades in 3 radiating height tiers
  const tiers: readonly [number, number, number, number, number, number, number, number][] = [
    // [count, minLen, maxLen, minW, maxW, segs, minPitch, ao]
    [4, 0.30, 0.45, 0.013, 0.018, 4, 0.22, 1.0],
    [5, 0.19, 0.31, 0.012, 0.016, 3, 0.16, 0.78],
    [4, 0.10, 0.18, 0.010, 0.014, 3, 0.09, 0.50],
  ];

  let bladeIdx = 0;
  for (const [count, minLen, maxLen, minW, maxW, segs, minPitch, ao] of tiers) {
    for (let i = 0; i < count; i++) {
      const yaw = ((bladeIdx + rng() * 0.72) / 13) * Math.PI * 2;
      const rCrown = 0.008 + rng() * 0.058;
      const w = minW + rng() * (maxW - minW);
      parts.push(
        buildVFoldedBlade({
          length: minLen + rng() * (maxLen - minLen),
          baseWidth: w,
          segs,
          arch: 0.22 + rng() * 0.30,
          vFoldDepth: w * 0.34,
          twist: (rng() - 0.5) * 0.65,
          profile: 'grass',
          leanPitch: minPitch + rng() * 0.26,
          leanRoll: (rng() - 0.5) * 0.18,
          leanYaw: yaw,
          offsetX: Math.sin(yaw) * rCrown,
          offsetY: 0,
          offsetZ: Math.cos(yaw) * rCrown,
          seed: rng(),
          ao,
          partId: 0.0,
        }),
      );
      bladeIdx++;
    }
  }

  // 1 slender arching flower culm topped with 6 angled 3D golden seed spikelets
  const culmLen = 0.43;
  const culmArch = 0.24;
  const culmPitch = 0.18;
  const culmYaw = 0.85;
  parts.push(
    buildTaperedStem3D({
      length: culmLen,
      rBase: 0.0030,
      rTip: 0.0011,
      segs: 5,
      arch: culmArch,
      leanPitch: culmPitch,
      leanYaw: culmYaw,
      seed: 0.42,
      ao: 0.92,
      partId: 0.0,
    }),
  );
  for (let s = 0; s < 6; s++) {
    const t = 0.74 + (s / 5) * 0.22;
    const pt = evalStemArchPoint(culmLen, culmArch, t, culmPitch, culmYaw);
    const side = s % 2 === 0 ? 1 : -1;
    parts.push(
      buildVFoldedBlade({
        length: 0.030,
        baseWidth: 0.009,
        segs: 2,
        arch: 0.16,
        vFoldDepth: 0.003,
        profile: 'leaf',
        leanPitch: 0.55 + (s / 5) * 0.25,
        leanYaw: culmYaw + side * 0.85,
        offsetX: pt.x,
        offsetY: pt.y,
        offsetZ: pt.z,
        seed: 0.78,
        ao: 1.0,
        partId: 0.8,
      }),
    );
  }

  return mergeBotanicalGeometries(parts);
}

function build3DWeedRosetteGeometry(): THREE.BufferGeometry {
  const rng = seededRng(51203);
  const parts: THREE.BufferGeometry[] = [];

  // 7 low radiating 3D serrated dandelion basal leaves
  for (let i = 0; i < 7; i++) {
    const yaw = (i / 7) * Math.PI * 2 + (rng() - 0.5) * 0.35;
    const len = 0.14 + rng() * 0.08;
    const bw = 0.036 + rng() * 0.012;
    parts.push(
      buildVFoldedBlade({
        length: len,
        baseWidth: bw,
        segs: 4,
        arch: 0.16 + rng() * 0.14,
        vFoldDepth: 0.007,
        twist: (rng() - 0.5) * 0.30,
        profile: 'serrated',
        leanPitch: 0.85 + rng() * 0.33,
        leanRoll: (rng() - 0.5) * 0.16,
        leanYaw: yaw,
        offsetX: Math.sin(yaw) * 0.015,
        offsetY: 0.004,
        offsetZ: Math.cos(yaw) * 0.015,
        seed: rng(),
        ao: 0.65 + rng() * 0.22,
        partId: 0.0,
      }),
    );
  }

  // 3 slender 3D clover stems each topped with 3 cupped ovate 3D leaflets
  for (let c = 0; c < 3; c++) {
    const cYaw = c * ((Math.PI * 2) / 3) + 0.45;
    const cLen = 0.075 + rng() * 0.04;
    const cArch = 0.16;
    const cPitch = 0.30 + rng() * 0.20;
    const ox = Math.sin(cYaw) * 0.045;
    const oz = Math.cos(cYaw) * 0.045;
    parts.push(
      buildTaperedStem3D({
        length: cLen,
        rBase: 0.0025,
        rTip: 0.0014,
        segs: 3,
        arch: cArch,
        leanPitch: cPitch,
        leanYaw: cYaw,
        offsetX: ox,
        offsetY: 0,
        offsetZ: oz,
        seed: 0.35,
        ao: 0.72,
        partId: 0.0,
      }),
    );
    const tip = evalStemArchPoint(cLen, cArch, 1.0, cPitch, cYaw, 0, ox, 0, oz);
    for (let l = 0; l < 3; l++) {
      parts.push(
        buildVFoldedBlade({
          length: 0.028,
          baseWidth: 0.023,
          segs: 2,
          arch: 0.14,
          vFoldDepth: 0.0045,
          profile: 'leaf',
          leanPitch: 1.24,
          leanYaw: cYaw + (l * Math.PI * 2) / 3,
          offsetX: tip.x,
          offsetY: tip.y,
          offsetZ: tip.z,
          seed: 0.55 + rng() * 0.25,
          ao: 0.88,
          partId: 0.0,
        }),
      );
    }
  }

  // Stalk 1: tall curved flower stem carrying a spiky 3D white dandelion puffball
  const puffLen = 0.34;
  const puffArch = 0.18;
  const puffPitch = 0.16;
  const puffYaw = 0.6;
  parts.push(
    buildTaperedStem3D({
      length: puffLen,
      rBase: 0.0032,
      rTip: 0.0016,
      segs: 5,
      arch: puffArch,
      leanPitch: puffPitch,
      leanYaw: puffYaw,
      offsetX: -0.02,
      offsetY: 0,
      offsetZ: 0.01,
      seed: 0.4,
      ao: 0.85,
      partId: 0.0,
    }),
  );
  const puffTip = evalStemArchPoint(puffLen, puffArch, 1.0, puffPitch, puffYaw, 0, -0.02, 0, 0.01);
  const puffCore = new THREE.IcosahedronGeometry(0.020, 0);
  puffCore.translate(puffTip.x, puffTip.y, puffTip.z);
  puffCore.computeVertexNormals();
  setBotanicalAttribute(puffCore, 0.5, 1.0, 1.0);
  parts.push(puffCore);
  for (let b = 0; b < 8; b++) {
    const byaw = (b / 8) * Math.PI * 2;
    const bpitch = (b % 2 === 0 ? 0.55 : 1.15);
    parts.push(
      buildVFoldedBlade({
        length: 0.022,
        baseWidth: 0.006,
        segs: 2,
        arch: 0.10,
        vFoldDepth: 0.002,
        profile: 'grass',
        leanPitch: bpitch,
        leanYaw: byaw,
        offsetX: puffTip.x,
        offsetY: puffTip.y,
        offsetZ: puffTip.z,
        seed: 0.7,
        ao: 1.0,
        partId: 1.0,
      }),
    );
  }

  // Stalk 2: shorter flower stem carrying a 6-petal cupped 3D yellow wildflower blossom
  const flwLen = 0.25;
  const flwArch = 0.16;
  const flwPitch = 0.26;
  const flwYaw = -1.95;
  parts.push(
    buildTaperedStem3D({
      length: flwLen,
      rBase: 0.0030,
      rTip: 0.0016,
      segs: 4,
      arch: flwArch,
      leanPitch: flwPitch,
      leanYaw: flwYaw,
      offsetX: 0.02,
      offsetY: 0,
      offsetZ: -0.015,
      seed: 0.45,
      ao: 0.82,
      partId: 0.0,
    }),
  );
  const flwTip = evalStemArchPoint(flwLen, flwArch, 1.0, flwPitch, flwYaw, 0, 0.02, 0, -0.015);
  const flwCenter = new THREE.IcosahedronGeometry(0.0065, 0);
  flwCenter.translate(flwTip.x, flwTip.y, flwTip.z);
  flwCenter.computeVertexNormals();
  setBotanicalAttribute(flwCenter, 0.3, 0.72, 0.5);
  parts.push(flwCenter);
  for (let p = 0; p < 6; p++) {
    parts.push(
      buildVFoldedBlade({
        length: 0.022,
        baseWidth: 0.010,
        segs: 2,
        arch: 0.18,
        vFoldDepth: 0.0025,
        profile: 'leaf',
        leanPitch: 1.08,
        leanYaw: (p / 6) * Math.PI * 2,
        offsetX: flwTip.x,
        offsetY: flwTip.y,
        offsetZ: flwTip.z,
        seed: 0.6 + p * 0.05,
        ao: 1.0,
        partId: 0.96,
      }),
    );
  }

  return mergeBotanicalGeometries(parts);
}

function build3DFernFrondGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const frondLen = 0.56;
  const frondArch = 0.40;

  // Arched 3D central rachis stem
  parts.push(
    buildTaperedStem3D({
      length: frondLen,
      rBase: 0.0046,
      rTip: 0.0014,
      segs: 6,
      arch: frondArch,
      seed: 0.35,
      ao: 0.72,
      partId: 0.5,
    }),
  );

  // 11 slightly-staggered opposite pairs of 3D V-folded lanceolate pinnae + 1 terminal apex pinna
  const pairs = 11;
  for (let i = 0; i < pairs; i++) {
    const baseT = 0.12 + (i / (pairs - 1)) * 0.80;
    const env = Math.sin(Math.pow(baseT, 0.62) * Math.PI);
    const pinnaLen = Math.max(0.032, env * 0.155);
    const pinnaW = 0.022 + (1 - baseT) * 0.015;
    const slopeAngle = Math.atan(2 * frondArch * baseT);

    for (const side of [-1, 1] as const) {
      const t = Math.max(0.08, Math.min(0.95, baseT + (side > 0 ? 0.012 : -0.012)));
      const anchor = evalStemArchPoint(frondLen, frondArch, t);
      parts.push(
        buildVFoldedBlade({
          length: pinnaLen,
          baseWidth: pinnaW,
          segs: 2,
          arch: 0.16,
          vFoldDepth: pinnaW * 0.24,
          profile: 'leaf',
          leanPitch: Math.PI * 0.5 - 0.22 + slopeAngle * 0.42,
          leanRoll: side * 0.16,
          leanYaw: side * (Math.PI * 0.5 - 0.35),
          offsetX: anchor.x,
          offsetY: anchor.y,
          offsetZ: anchor.z,
          seed: 0.25 + (i / pairs) * 0.6,
          ao: 0.65 + 0.35 * env,
          partId: 0.0,
        }),
      );
    }
  }

  const apexPt = evalStemArchPoint(frondLen, frondArch, 0.96);
  parts.push(
    buildVFoldedBlade({
      length: 0.052,
      baseWidth: 0.020,
      segs: 2,
      arch: 0.16,
      vFoldDepth: 0.005,
      profile: 'leaf',
      leanPitch: 0.62,
      leanYaw: 0,
      offsetX: apexPt.x,
      offsetY: apexPt.y,
      offsetZ: apexPt.z,
      seed: 0.88,
      ao: 1.0,
      partId: 0.0,
    }),
  );

  return mergeBotanicalGeometries(parts);
}

function build3DMossCushionGeometry(): THREE.BufferGeometry {
  const rng = seededRng(88421);
  const parts: THREE.BufferGeometry[] = [];

  // Organic multi-wave bryophyte moss pillow
  const pillow = new THREE.SphereGeometry(0.115, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.52);
  const pPos = pillow.getAttribute('position');
  const botAttr = new Float32Array(pPos.count * 3);
  for (let i = 0; i < pPos.count; i++) {
    let x = pPos.getX(i);
    let y = pPos.getY(i);
    let z = pPos.getZ(i);
    const ang = Math.atan2(z, x);
    const outline = 0.84 + 0.16 * Math.sin(ang * 3) + 0.09 * Math.cos(ang * 5);
    x *= outline;
    z *= outline;
    const yFrac = Math.max(0, Math.min(1, y / 0.115));
    const lump = Math.sin(x * 38) * Math.cos(z * 38) * 0.008 * yFrac;
    y = y * 0.34 + lump - 0.003;
    pPos.setXYZ(i, x, y, z);

    botAttr[i * 3] = Math.max(0, Math.min(1, 0.4 + 0.35 * Math.sin(x * 26 + z * 22)));
    botAttr[i * 3 + 1] = Math.max(0.28, Math.min(1.0, 0.32 + 0.68 * yFrac));
    botAttr[i * 3 + 2] = 0.0;
  }
  pillow.setAttribute('aBotanical', new THREE.BufferAttribute(botAttr, 3));
  pillow.computeVertexNormals();
  parts.push(pillow);

  // 10 tiny upright 3D star-moss (スギゴケ) micro-shoots bristling above the dome
  for (let i = 0; i < 10; i++) {
    const ang = (i / 10) * Math.PI * 2 + rng() * 0.5;
    const rad = rng() * 0.072;
    const domeY = Math.max(0.012, 0.032 * (1 - (rad / 0.095) * (rad / 0.095)));
    parts.push(
      buildVFoldedBlade({
        length: 0.036 + rng() * 0.040,
        baseWidth: 0.011 + rng() * 0.004,
        segs: 2,
        arch: 0.12 + rng() * 0.12,
        vFoldDepth: 0.003,
        profile: 'grass',
        leanPitch: 0.14 + rng() * 0.32,
        leanYaw: ang,
        offsetX: Math.cos(ang) * rad,
        offsetY: domeY,
        offsetZ: Math.sin(ang) * rad,
        seed: rng(),
        ao: 0.78 + rng() * 0.22,
        partId: 0.0,
      }),
    );
  }

  return mergeBotanicalGeometries(parts);
}

function build3DSusukiPlumeGeometry(): THREE.BufferGeometry {
  const rng = seededRng(51204);
  const parts: THREE.BufferGeometry[] = [];

  // 8 arching 3D V-folded basal ribbon leaves
  for (let i = 0; i < 8; i++) {
    const yaw = (i / 8) * Math.PI * 2 + (rng() - 0.5) * 0.32;
    const bw = 0.015 + rng() * 0.006;
    parts.push(
      buildVFoldedBlade({
        length: 0.42 + rng() * 0.26,
        baseWidth: bw,
        segs: 4,
        arch: 0.42 + rng() * 0.24,
        vFoldDepth: bw * 0.32,
        twist: (rng() - 0.5) * 0.45,
        profile: 'grass',
        leanPitch: 0.28 + rng() * 0.34,
        leanRoll: (rng() - 0.5) * 0.18,
        leanYaw: yaw,
        offsetX: Math.sin(yaw) * 0.04,
        offsetY: 0,
        offsetZ: Math.cos(yaw) * 0.04,
        seed: rng(),
        ao: 0.65 + rng() * 0.25,
        partId: 0.0,
      }),
    );
  }

  // 3 tall nodding 3D culm stems crowned with silky 3D panicle florets
  for (let c = 0; c < 3; c++) {
    const cYaw = (c / 3) * Math.PI * 2 + 0.35;
    const cLen = 0.74 + rng() * 0.18;
    const cArch = 0.26 + rng() * 0.16;
    const cPitch = 0.10 + rng() * 0.14;
    const ox = Math.sin(cYaw) * 0.028;
    const oz = Math.cos(cYaw) * 0.028;

    parts.push(
      buildTaperedStem3D({
        length: cLen,
        rBase: 0.0052,
        rTip: 0.0018,
        segs: 5,
        arch: cArch,
        leanPitch: cPitch,
        leanYaw: cYaw,
        offsetX: ox,
        offsetY: 0,
        offsetZ: oz,
        seed: 0.5,
        ao: 0.86,
        partId: 0.5,
      }),
    );

    const panicles = 10;
    for (let p = 0; p < panicles; p++) {
      const pt = 0.72 + (p / (panicles - 1)) * 0.26;
      const anchor = evalStemArchPoint(cLen, cArch, pt, cPitch, cYaw, 0, ox, 0, oz);
      const fanYaw = cYaw + ((p % 5) - 2) * 0.68 + (rng() - 0.5) * 0.35;
      parts.push(
        buildVFoldedBlade({
          length: 0.08 + rng() * 0.07,
          baseWidth: 0.012,
          segs: 2,
          arch: 0.34,
          vFoldDepth: 0.003,
          profile: 'grass',
          leanPitch: 0.38 + rng() * 0.34,
          leanYaw: fanYaw,
          offsetX: anchor.x,
          offsetY: anchor.y,
          offsetZ: anchor.z,
          seed: rng(),
          ao: 0.96,
          partId: 0.8,
        }),
      );
    }
  }

  return mergeBotanicalGeometries(parts);
}

function build3DShrubGeometry(): THREE.BufferGeometry {
  const rng = seededRng(51206);
  const parts: THREE.BufferGeometry[] = [];

  // 5 gnarled branching 3D woody stems studded with 36 spiral-phyllotaxis 3D cupped leaves
  const branches = 5;
  for (let b = 0; b < branches; b++) {
    const bYaw = (b / branches) * Math.PI * 2 + (rng() - 0.5) * 0.34;
    const bLen = 0.40 + rng() * 0.22;
    const bArch = 0.18 + rng() * 0.16;
    const bPitch = 0.36 + rng() * 0.34;
    const ox = Math.sin(bYaw) * 0.03;
    const oz = Math.cos(bYaw) * 0.03;

    parts.push(
      buildTaperedStem3D({
        length: bLen,
        rBase: 0.0125,
        rTip: 0.0028,
        segs: 4,
        arch: bArch,
        leanPitch: bPitch,
        leanYaw: bYaw,
        offsetX: ox,
        offsetY: 0,
        offsetZ: oz,
        seed: 0.3,
        ao: 0.65,
        partId: 0.5,
      }),
    );

    const leavesOnBranch = b === 0 ? 8 : 7;
    for (let l = 0; l < leavesOnBranch; l++) {
      const lt = 0.28 + (l / (leavesOnBranch - 1)) * 0.70;
      const anchor = evalStemArchPoint(bLen, bArch, lt, bPitch, bYaw, 0, ox, 0, oz);
      const phylloYaw = bYaw + l * 2.39996 + (rng() - 0.5) * 0.3;
      const lw = 0.028 + rng() * 0.014;
      parts.push(
        buildVFoldedBlade({
          length: 0.068 + rng() * 0.044,
          baseWidth: lw,
          segs: 2,
          arch: 0.22,
          vFoldDepth: lw * 0.22,
          profile: 'leaf',
          leanPitch: 0.68 + rng() * 0.52,
          leanRoll: (rng() - 0.5) * 0.28,
          leanYaw: phylloYaw,
          offsetX: anchor.x,
          offsetY: anchor.y,
          offsetZ: anchor.z,
          seed: rng(),
          ao: 0.48 + 0.52 * lt,
          partId: 0.0,
        }),
      );
    }
  }

  return mergeBotanicalGeometries(parts);
}

function buildDriftwoodBranchGeometry(
  pts: THREE.Vector3[],
  rBase: number,
  rTip: number,
  radialSegs = 6,
  tubularSegs = 14,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(pts);
  const geom = new THREE.TubeGeometry(curve, tubularSegs, rBase, radialSegs, false);
  const pos = geom.getAttribute('position');
  const ringVerts = radialSegs + 1;
  const center = new THREE.Vector3();
  const offset = new THREE.Vector3();

  for (let ring = 0; ring <= tubularSegs; ring++) {
    const tFrac = ring / tubularSegs;
    curve.getPointAt(tFrac, center);
    const swell = 1 + 0.14 * Math.sin(tFrac * 18);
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

function buildErodedRiverStoneGeometry(): THREE.BufferGeometry {
  const geom = new THREE.IcosahedronGeometry(1, 2);
  const pos = geom.getAttribute('position');
  const uv = geom.getAttribute('uv');
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const warp =
      0.88 +
      0.10 * Math.sin(v.x * 3.6 + v.z * 2.8) +
      0.06 * Math.cos(v.z * 5.2 - v.y * 4.0);
    v.x *= warp * 1.18;
    v.y *= warp * 0.48;
    v.z *= warp * 0.94;
    if (v.y < -0.14) v.y *= 0.64;
    pos.setXYZ(i, v.x, v.y, v.z);
    uv.setXY(i, v.x * 0.7 + 0.5, v.z * 0.7 + 0.5);
  }
  geom.computeVertexNormals();
  return geom;
}

type BotanicalKind = 'grass' | 'weed' | 'fern' | 'moss' | 'plume' | 'shrub';

function buildOvergrownFoliageMaterial(
  kind: BotanicalKind,
  sharedUniforms: { uTime: { value: number }; uRainMix: { value: number } },
): THREE.MeshStandardMaterial {
  const maxHMap: Record<BotanicalKind, string> = {
    grass: '0.46',
    weed: '0.40',
    fern: '0.58',
    moss: '0.14',
    plume: '0.94',
    shrub: '0.68',
  };
  const swayMap: Record<BotanicalKind, string> = {
    grass: '0.036',
    weed: '0.026',
    fern: '0.024',
    moss: '0.006',
    plume: '0.058',
    shrub: '0.020',
  };
  const codeMap: Record<BotanicalKind, number> = {
    grass: 0,
    weed: 1,
    fern: 2,
    moss: 3,
    plume: 4,
    shrub: 5,
  };
  const maxH = maxHMap[kind];
  const swayAmp = swayMap[kind];
  const kindCode = codeMap[kind];

  const mat = new THREE.MeshStandardMaterial({
    name: `M_Overgrown_${kind}_PBR_3D`,
    side: THREE.DoubleSide,
    roughness: kind === 'moss' ? 0.95 : 0.84,
    metalness: 0.0,
    envMapIntensity: kind === 'moss' ? 0.24 : 0.36,
  });
  mat.customProgramCacheKey = () => `overgrown-pbr-botanical-v4-${kind}`;
  mat.onBeforeCompile = shader => {
    shader.uniforms.uTime = sharedUniforms.uTime;
    shader.uniforms.uRainMix = sharedUniforms.uRainMix;

    shader.vertexShader =
      `
      attribute vec3 aBotanical;
      uniform float uTime;
      uniform float uRainMix;
      varying vec2 vBotUv;
      varying vec3 vBotWp;
      varying float vHeightFrac;
      varying float vInstSeed;
      varying vec3 vBotanical;
      ` + shader.vertexShader;

    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vBotUv = uv;
      vBotanical = aBotanical;
      vec4 instOrigin = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
      #ifdef USE_INSTANCING
        instOrigin = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
      #endif
      vInstSeed = fract(sin(dot(instOrigin.xz, vec2(12.9898, 78.233))) * 43758.5453);

      float phase = instOrigin.x * 1.45 + instOrigin.z * 1.95 + vInstSeed * 6.2831;
      float hFrac = clamp(transformed.y / ${maxH}, 0.0, 1.0);
      vHeightFrac = hFrac;

      float swayWeight = hFrac * hFrac;
      float gust = 1.0 + uRainMix * 0.72;
      float macroWave = sin(uTime * 1.45 + phase) * 0.78 + sin(uTime * 0.68 + instOrigin.x * 0.42 - instOrigin.z * 0.35) * 0.32;
      float microFlutter = sin(uTime * 3.8 + phase * 1.7 + aBotanical.x * 12.56) * 0.22;
      float swayX = (macroWave + microFlutter) * (${swayAmp} * gust) * swayWeight;
      float swayZ = (cos(uTime * 1.18 + phase * 1.25) * 0.76 + cos(uTime * 3.1 + aBotanical.x * 9.4) * 0.20) * (${swayAmp} * gust) * swayWeight;
      transformed.x += swayX;
      transformed.z += swayZ;
      transformed.y -= (swayX * swayX + swayZ * swayZ) * 0.45;`,
    );

    shader.vertexShader = shader.vertexShader.replace(
      '#include <worldpos_vertex>',
      `#include <worldpos_vertex>
      vec4 botW = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        botW = instanceMatrix * botW;
      #endif
      vBotWp = (modelMatrix * botW).xyz;`,
    );

    shader.fragmentShader =
      `
      uniform float uRainMix;
      varying vec2 vBotUv;
      varying vec3 vBotWp;
      varying float vHeightFrac;
      varying float vInstSeed;
      varying vec3 vBotanical;
      ` +
      GLSL_STONE_DETAIL_NORMAL +
      shader.fragmentShader;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      // Deep root & crown self-occlusion + underside shade (anchors clumps into earth without floating!)
      float rootAo = mix(0.14, 1.0, smoothstep(0.0, 0.38, vHeightFrac)) * mix(0.24, 1.0, vBotanical.y);
      float undersideAo = gl_FrontFacing ? 1.0 : 0.68;

      float bladeMix = mix(vInstSeed, vBotanical.x, 0.58);
      float across = abs(vBotUv.x * 2.0 - 1.0);
      float midrib = 1.0 - smoothstep(0.0, 0.18, across);
      float chevronVeins = (${kindCode} == 3)
        ? sin(vBotUv.x * 24.0) * 0.03
        : sin((vBotUv.y * 28.0 - across * 11.0) * 3.14159) * 0.065;

      vec3 baseCol = vec3(0.020, 0.046, 0.019);
      vec3 tipCol = vec3(0.052, 0.086, 0.030);
      if (${kindCode} == 0) {
        vec3 pine = vec3(0.018, 0.046, 0.019);
        vec3 olive = vec3(0.042, 0.068, 0.022);
        vec3 ochre = vec3(0.088, 0.068, 0.026);
        baseCol = mix(pine, olive, smoothstep(0.15, 0.68, bladeMix));
        float dryMask = smoothstep(0.70, 0.88, bladeMix);
        baseCol = mix(baseCol, ochre * 0.68, dryMask);
        tipCol = mix(baseCol * 1.58, ochre * 1.22, dryMask * 0.80 + vHeightFrac * 0.22);
      } else if (${kindCode} == 1) {
        baseCol = mix(vec3(0.024, 0.052, 0.020), vec3(0.042, 0.072, 0.028), bladeMix);
        tipCol = mix(baseCol * 1.52, vec3(0.068, 0.098, 0.040), vHeightFrac * 0.65);
      } else if (${kindCode} == 2) {
        vec3 deepFern = vec3(0.016, 0.045, 0.018);
        vec3 frondOlive = vec3(0.040, 0.074, 0.025);
        baseCol = mix(deepFern, frondOlive, smoothstep(0.18, 0.82, bladeMix));
        tipCol = baseCol * 1.65;
      } else if (${kindCode} == 3) {
        baseCol = mix(vec3(0.015, 0.040, 0.015), vec3(0.028, 0.058, 0.020), bladeMix);
        tipCol = vec3(0.048, 0.084, 0.026);
      } else if (${kindCode} == 4) {
        baseCol = mix(vec3(0.026, 0.046, 0.020), vec3(0.046, 0.060, 0.025), bladeMix);
        tipCol = vec3(0.072, 0.068, 0.034);
      } else {
        vec3 darkBush = vec3(0.018, 0.044, 0.018);
        vec3 bronzeOlive = vec3(0.048, 0.072, 0.026);
        baseCol = mix(darkBush, bronzeOlive, smoothstep(0.25, 0.82, bladeMix));
        tipCol = baseCol * 1.58;
      }

      vec3 foliageCol = mix(baseCol, tipCol, vHeightFrac * 0.86) * (1.0 + midrib * 0.22 + chevronVeins);
      float partId = vBotanical.z;
      vec3 matCol = foliageCol;
      if (partId > 0.98) {
        matCol = mix(vec3(0.135, 0.138, 0.122), vec3(0.215, 0.218, 0.195), vBotanical.y);
      } else if (partId > 0.90) {
        matCol = mix(vec3(0.135, 0.095, 0.022), vec3(0.205, 0.155, 0.038), vHeightFrac);
      } else if (partId > 0.68) {
        matCol = mix(vec3(0.095, 0.086, 0.060), vec3(0.165, 0.156, 0.122), clamp(vBotUv.y, 0.0, 1.0));
      } else if (partId > 0.35) {
        // Cattail Typha velvet brown flower spike
        matCol = mix(vec3(0.028, 0.020, 0.012), vec3(0.056, 0.040, 0.024), vHeightFrac);
      }

      diffuseColor.rgb = matCol * rootAo * undersideAo;`,
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
      float partIdR = vBotanical.z;
      // Matte organic leaf cuticle (0.78..0.88), plush velvet cattail & moss (0.96) - zero shiny plastic
      float leafBaseR = (${kindCode} == 3) ? 0.96 : 0.82;
      if (partIdR > 0.35 && partIdR <= 0.68) leafBaseR = 0.96;
      roughnessFactor = mix(leafBaseR, max(0.50, leafBaseR - 0.26), uRainMix);`,
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
      float botCamD = length(vViewPosition);
      if (botCamD < 18.0 && ${kindCode} != 3) {
        float acrossN = abs(vBotUv.x * 2.0 - 1.0);
        float midribH = (1.0 - smoothstep(0.0, 0.16, acrossN)) * 0.45;
        float veinH = sin((vBotUv.y * 30.0 - acrossN * 12.0) * 3.14159) * 0.25 + sin(vBotUv.x * 58.0) * 0.15;
        float fiberH = midribH + veinH + (stDetNoise3(vBotWp * 75.0) - 0.5) * 0.25;
        normal = applyWorldDetailBump(-vViewPosition, normal, fiberH, 0.012 * (1.0 - smoothstep(5.0, 18.0, botCamD)), faceDirection);
      }`,
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_fragment_end>',
      `#include <lights_fragment_end>
      vec3 botV = normalize(cameraPosition - vBotWp);
      vec3 sunL = normalize(vec3(0.68, 0.32, -0.66));
      vec2 xz = vBotWp.xz;
      float goboPool = smoothstep(-0.24, 0.72, sin(xz.x * 0.44 + xz.y * 0.36 + 0.75) * cos(xz.y * 0.34 - xz.x * 0.28 + 0.32));
      reflectedLight.directDiffuse *= mix(0.52, 1.32, goboPool);

      // Shadow-aware backlit chlorophyll Subsurface Translucency (SSS) + soft velvet fiber rim!
      float shadowGate = 0.24 + 0.76 * clamp(dot(reflectedLight.directDiffuse, vec3(3.5)), 0.0, 1.0);
      float backSss = pow(clamp(dot(-sunL, botV), 0.0, 1.0), 2.4) * 0.55;
      float ndvBot = clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0);
      float velvetRim = pow(1.0 - ndvBot, 3.4);
      vec3 sssTint = (vBotanical.z > 0.35 && vBotanical.z <= 0.68)
        ? vec3(0.085, 0.058, 0.032) // plush tan peach-fuzz rim on cattail spikes!
        : mix(diffuseColor.rgb * 1.45, vec3(0.065, 0.22, 0.068), 0.42);
      reflectedLight.directDiffuse += sssTint * (backSss * (0.35 + 0.85 * goboPool) + velvetRim * 0.22) * shadowGate * (0.25 + 0.75 * vHeightFrac);`,
    );
  };

  return mat;
}

interface CitySignPbr {
  albedoMap: THREE.DataTexture;
  emissiveMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
  normalMap: THREE.DataTexture;
  dispose(): void;
}

function buildWeatheredCityAtlasPbr(
  maxAniso: number,
  seed: number,
  hasEmissiveNeon: boolean,
  fallback: [number, number, number],
  draw: (ctx: CanvasRenderingContext2D) => void,
): CitySignPbr {
  const makeFb = (r: number, g: number, b: number, srgb: boolean) => {
    const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1, THREE.RGBAFormat);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.needsUpdate = true;
    return t;
  };
  if (typeof document === 'undefined') {
    const a = makeFb(fallback[0], fallback[1], fallback[2], true);
    const e = makeFb(hasEmissiveNeon ? fallback[0] : 0, hasEmissiveNeon ? fallback[1] : 0, hasEmissiveNeon ? fallback[2] : 0, true);
    const r = makeFb(205, 205, 205, false);
    const n = makeFb(128, 128, 255, false);
    return { albedoMap: a, emissiveMap: e, roughnessMap: r, normalMap: n, dispose() { a.dispose(); e.dispose(); r.dispose(); n.dispose(); } };
  }

  const scale = 2;
  const size = 512 * scale;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const a = makeFb(fallback[0], fallback[1], fallback[2], true);
    const e = makeFb(0, 0, 0, true);
    const r = makeFb(205, 205, 205, false);
    const n = makeFb(128, 128, 255, false);
    return { albedoMap: a, emissiveMap: e, roughnessMap: r, normalMap: n, dispose() { a.dispose(); e.dispose(); r.dispose(); n.dispose(); } };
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
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const s4 = (y * size + x) * 4;
      const dst = (size - 1 - y) * size + x;
      const d4 = dst * 4;

      let sr = src[s4] / 255;
      let sg = src[s4 + 1] / 255;
      let sb = src[s4 + 2] / 255;
      const maxC = Math.max(sr, sg, sb);
      const minC = Math.min(sr, sg, sb);
      const chroma = maxC - minC;

      const macro = tileableValueNoise(u, v, 12, seed + 17);
      const peel = tileableValueNoise(u, v, 32, seed + 53);
      const drip = tileableValueNoise(u * 2.0, v * 0.25, 64, seed + 97);
      const grit = periodicHash2(x, y, size, seed + 149);

      const qEdge = Math.min(
        Math.min(u % 0.5, 0.5 - (u % 0.5)),
        Math.min(v % 0.5, 0.5 - (v % 0.5)),
      ) * 2.0;
      const borderRust = Math.max(0, 1.0 - qEdge * 6.0);
      const runoff = Math.max(0, 1.0 - (v % 0.5) * 3.0) * Math.max(0, drip - 0.40) * 1.8;

      const rustRaw = borderRust * 0.55 + runoff * 0.42 + (peel - 0.50) * 1.35 + (macro - 0.5) * 0.42;
      const rustMask = Math.max(0, Math.min(1, (rustRaw - 0.22) * 2.6));
      const blister = rustRaw > 0.16 && rustRaw < 0.25 ? 0.14 : 0;

      // Only bright neon letters/borders emit light — dark rusted housings NEVER glow!
      let er = 0;
      let eg = 0;
      let eb = 0;
      if (hasEmissiveNeon && maxC > 0.36 && chroma > 0.18) {
        const scan = 0.82 + 0.18 * Math.sin(y * 1.5708);
        const deadSeg = tileableValueNoise(u, v, 24, seed + 211) < 0.18 ? 0.12 : 1.0;
        const gain = scan * deadSeg * (0.72 + 0.28 * macro) * (1.0 - rustMask * 0.96) * (1.0 - runoff * 0.5);
        er = sr * gain;
        eg = sg * gain;
        eb = sb * gain;
      }

      const grain = 0.86 + (grit - 0.5) * 0.20 + (macro - 0.5) * 0.16;
      sr *= grain * (1.0 - runoff * 0.52);
      sg *= grain * (1.0 - runoff * 0.54);
      sb *= grain * (1.0 - runoff * 0.56);

      if (rustMask > 0.01) {
        const rr = 0.27 + grit * 0.12;
        const rg = 0.125 + grit * 0.055;
        const rb = 0.068 + grit * 0.03;
        sr = sr * (1 - rustMask) + rr * rustMask;
        sg = sg * (1 - rustMask) + rg * rustMask;
        sb = sb * (1 - rustMask) + rb * rustMask;
      }

      // Faded retroreflective/enamel paint ~0.62..0.82; oxidized rust ~0.93 (zero shiny plastic!)
      const baseR = hasEmissiveNeon ? 0.46 + (1.0 - macro) * 0.28 : 0.66 + (1.0 - macro) * 0.20;
      const rough = Math.max(0.36, Math.min(0.96, baseR * (1 - rustMask) + 0.93 * rustMask + runoff * 0.15));

      heights[dst] = 0.5 + blister - rustMask * 0.25 - runoff * 0.08 + (grit - 0.5) * 0.06;
      albedoData[d4] = Math.max(0, Math.min(255, Math.round(sr * 255)));
      albedoData[d4 + 1] = Math.max(0, Math.min(255, Math.round(sg * 255)));
      albedoData[d4 + 2] = Math.max(0, Math.min(255, Math.round(sb * 255)));
      albedoData[d4 + 3] = 255;

      emissiveData[d4] = Math.max(0, Math.min(255, Math.round(er * 255)));
      emissiveData[d4 + 1] = Math.max(0, Math.min(255, Math.round(eg * 255)));
      emissiveData[d4 + 2] = Math.max(0, Math.min(255, Math.round(eb * 255)));
      emissiveData[d4 + 3] = 255;

      const rbByte = Math.round(rough * 255);
      roughData[d4] = rbByte;
      roughData[d4 + 1] = rbByte;
      roughData[d4 + 2] = rbByte;
      roughData[d4 + 3] = 255;
    }
  }

  for (let y = 0; y < size; y++) {
    const ym = Math.max(0, y - 1);
    const yp = Math.min(size - 1, y + 1);
    for (let x = 0; x < size; x++) {
      const xm = Math.max(0, x - 1);
      const xp = Math.min(size - 1, x + 1);
      const dx =
        (heights[ym * size + xp] + 2 * heights[y * size + xp] + heights[yp * size + xp] -
          (heights[ym * size + xm] + 2 * heights[y * size + xm] + heights[yp * size + xm])) *
        2.5;
      const dy =
        (heights[yp * size + xm] + 2 * heights[yp * size + x] + heights[yp * size + xp] -
          (heights[ym * size + xm] + 2 * heights[ym * size + x] + heights[ym * size + xp])) *
        2.5;
      const invL = 1 / Math.hypot(dx, dy, 1);
      const p4 = (y * size + x) * 4;
      normalData[p4] = Math.round((-dx * invL * 0.5 + 0.5) * 255);
      normalData[p4 + 1] = Math.round((-dy * invL * 0.5 + 0.5) * 255);
      normalData[p4 + 2] = Math.round((invL * 0.5 + 0.5) * 255);
      normalData[p4 + 3] = 255;
    }
  }

  const mk = (buf: Uint8Array, srgb: boolean) => {
    const t = new THREE.DataTexture(buf, size, size, THREE.RGBAFormat);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.anisotropy = maxAniso;
    t.needsUpdate = true;
    return t;
  };
  const albedoMap = mk(albedoData, true);
  const emissiveMap = mk(emissiveData, true);
  const roughnessMap = mk(roughData, false);
  const normalMap = mk(normalData, false);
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

function createSignageAtlasTexture(maxAniso: number): CitySignPbr {
  return buildWeatheredCityAtlasPbr(maxAniso, 7411, true, [255, 92, 68], ctx => {
    ctx.fillStyle = '#0c0f13';
    ctx.fillRect(0, 0, 512, 512);

    // Panel 0 (top-left 0..256, 0..256): Coral-amber industrial warning + kanji
    ctx.fillStyle = '#1b1012';
    ctx.fillRect(8, 8, 240, 240);
    ctx.strokeStyle = '#d9534f';
    ctx.lineWidth = 6;
    ctx.strokeRect(14, 14, 228, 228);
    ctx.fillStyle = '#f06a58';
    ctx.font = 'bold 42px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('立入禁止', 128, 92);
    ctx.fillStyle = '#f29a82';
    ctx.font = 'bold 24px monospace';
    ctx.fillText('SECTOR 04', 128, 146);
    ctx.fillStyle = '#d9534f';
    for (let x = 22; x < 230; x += 26) {
      ctx.fillRect(x, 184, 14, 34);
    }
    ctx.fillStyle = 'rgba(8, 10, 12, 0.78)';
    ctx.fillRect(10, 108, 236, 14);

    // Panel 1 (top-right 256..512, 0..256): Warm amber illuminated rooftop sign
    ctx.fillStyle = '#1a120a';
    ctx.fillRect(264, 8, 240, 240);
    ctx.strokeStyle = '#e68a3e';
    ctx.lineWidth = 7;
    ctx.strokeRect(272, 20, 224, 216);
    ctx.fillStyle = '#f5aa58';
    ctx.font = 'bold 50px sans-serif';
    ctx.fillText('HOTEL', 384, 114);
    ctx.fillStyle = '#e87e34';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText('宿区 07', 384, 178);
    ctx.fillStyle = 'rgba(10, 8, 7, 0.72)';
    ctx.beginPath();
    ctx.moveTo(270, 50);
    ctx.lineTo(360, 240);
    ctx.lineTo(335, 240);
    ctx.lineTo(260, 75);
    ctx.fill();

    // Panel 2 (bottom-left 0..256, 256..512): Cyan vertical exit neon
    ctx.fillStyle = '#08151b';
    ctx.fillRect(8, 264, 240, 240);
    ctx.strokeStyle = '#4ecce8';
    ctx.lineWidth = 5;
    ctx.strokeRect(18, 274, 220, 220);
    ctx.fillStyle = '#86e8f8';
    ctx.font = 'bold 54px sans-serif';
    ctx.fillText('EXIT', 128, 368);
    ctx.fillStyle = '#4cbcd8';
    ctx.font = 'bold 32px sans-serif';
    ctx.fillText('出口 09', 128, 428);
    ctx.fillStyle = 'rgba(6, 10, 14, 0.82)';
    ctx.fillRect(10, 270, 236, 36);

    // Panel 3 (bottom-right 256..512, 256..512): High-voltage warning
    ctx.fillStyle = '#1a0e0c';
    ctx.fillRect(264, 264, 240, 240);
    ctx.strokeStyle = '#e86e42';
    ctx.lineWidth = 5;
    ctx.strokeRect(274, 274, 220, 220);
    ctx.fillStyle = '#f29856';
    ctx.font = 'bold 38px sans-serif';
    ctx.fillText('高圧注意', 384, 360);
    ctx.fillStyle = '#e65555';
    ctx.font = 'bold 28px monospace';
    ctx.fillText('DANGER', 384, 418);
    ctx.fillStyle = 'rgba(10, 8, 9, 0.62)';
    for (let y = 276; y < 496; y += 20) {
      ctx.fillRect(268, y, 232, 4);
    }
  });
}

function createStreetPropAtlasTexture(maxAniso: number): CitySignPbr {
  return buildWeatheredCityAtlasPbr(maxAniso, 8527, false, [140, 42, 38], ctx => {
    // Q0 (top-left): Weathered faded retroreflective STOP sign
    ctx.fillStyle = '#7c2222';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#c8ccd0';
    ctx.lineWidth = 10;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + Math.PI / 8;
      const x = 128 + Math.cos(a) * 112;
      const y = 128 + Math.sin(a) * 112;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = '#d2d6da';
    ctx.font = 'bold 64px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('STOP', 128, 130);

    // Q1 (top-right): Faded ochre-amber diamond hazard sign
    ctx.fillStyle = '#8c641c';
    ctx.fillRect(256, 0, 256, 256);
    ctx.strokeStyle = '#1a1612';
    ctx.lineWidth = 10;
    ctx.strokeRect(274, 18, 220, 220);
    ctx.fillStyle = '#181410';
    ctx.beginPath();
    ctx.moveTo(384, 72);
    ctx.lineTo(440, 140);
    ctx.lineTo(404, 140);
    ctx.lineTo(404, 200);
    ctx.lineTo(364, 200);
    ctx.lineTo(364, 140);
    ctx.lineTo(328, 140);
    ctx.closePath();
    ctx.fill();

    // Q2 (bottom-left): Road barricade faded red/parchment diagonal stripes + ROAD CLOSED
    ctx.fillStyle = '#9ea2a4';
    ctx.fillRect(0, 256, 256, 256);
    ctx.fillStyle = '#862828';
    for (let x = -256; x < 384; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 256);
      ctx.lineTo(x + 24, 256);
      ctx.lineTo(x + 124, 512);
      ctx.lineTo(x + 100, 512);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(20, 22, 24, 0.82)';
    ctx.fillRect(14, 344, 228, 66);
    ctx.fillStyle = '#c8ccce';
    ctx.font = 'bold 26px monospace';
    ctx.fillText('ROAD CLOSED', 128, 378);

    // Q3 (bottom-right): Oxidized steel backplate
    ctx.fillStyle = '#282422';
    ctx.fillRect(256, 256, 256, 256);
  });
}

function setQuadAtlasUv(geom: THREE.BufferGeometry, u0: number, v0: number, u1: number, v1: number) {
  const uv = geom.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i);
    const v = uv.getY(i);
    uv.setXY(i, u0 + u * (u1 - u0), v0 + v * (v1 - v0));
  }
}

function buildFlowerStemTube(pts: THREE.Vector3[], r: number, speciesU: number): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(pts);
  const geom = new THREE.TubeGeometry(curve, 4, r, 4, false);
  const sUv = geom.getAttribute('uv');
  for (let i = 0; i < sUv.count; i++) sUv.setXY(i, speciesU, sUv.getY(i) * 0.30); // v < 0.35 = green stem/calyx
  return geom;
}

function buildGoldenStamenDome(cx: number, cy: number, cz: number, rad: number, hDome: number, speciesU: number): THREE.BufferGeometry {
  const geom = new THREE.ConeGeometry(rad, Math.abs(hDome), 6, 1, false);
  if (hDome < 0) geom.rotateX(Math.PI);
  geom.translate(cx, cy + hDome * 0.5, cz);
  const uv = geom.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, speciesU, 0.50); // 0.35 <= v < 0.68 = luminous golden pollen stamen!
  geom.computeVertexNormals();
  return geom;
}

function buildUnopenedFlowerBud(bx: number, by: number, bz: number, rad: number, len: number, speciesU: number): THREE.BufferGeometry {
  const calyx = new THREE.ConeGeometry(rad * 0.95, len * 0.48, 5, 1, false);
  calyx.translate(bx, by + len * 0.22, bz);
  const cUv = calyx.getAttribute('uv');
  for (let i = 0; i < cUv.count; i++) cUv.setXY(i, speciesU, 0.25);

  const budTip = new THREE.ConeGeometry(rad, len * 0.72, 5, 1, false);
  budTip.translate(bx, by + len * 0.62, bz);
  const bUv = budTip.getAttribute('uv');
  for (let i = 0; i < bUv.count; i++) bUv.setXY(i, speciesU, 0.72 + bUv.getY(i) * 0.26);
  return mergeGeometriesSimple([calyx, budTip]);
}

// Species 0 (u=0.12): Coral Cosmos / Wild Poppy (8 ruffled cupped petals + golden stamen dome + 2 unopened buds!)
function build3DWildflowerCosmosGeometry(): THREE.BufferGeometry {
  const fRng = seededRng(51923);
  const parts: THREE.BufferGeometry[] = [];
  const uSpec = 0.12;

  const stems: readonly [number, number, number, number][] = [
    [0.0, 0.0, 0.28, 0.05],
    [-0.055, 0.04, 0.22, -0.07],
  ];
  for (let sIdx = 0; sIdx < stems.length; sIdx++) {
    const [ox, oz, h, lean] = stems[sIdx];
    const tipX = ox + lean;
    const tipZ = oz + (sIdx === 1 ? 0.04 : -0.03);
    parts.push(
      buildFlowerStemTube(
        [
          new THREE.Vector3(ox, 0.0, oz),
          new THREE.Vector3(ox + lean * 0.45, h * 0.55, oz + (tipZ - oz) * 0.45),
          new THREE.Vector3(tipX, h, tipZ),
        ],
        0.0038,
        uSpec,
      ),
    );
    parts.push(buildGoldenStamenDome(tipX, h + 0.002, tipZ, 0.015, 0.013, uSpec));

    const headPitch = 0.24 + fRng() * 0.22;
    const headYaw = fRng() * Math.PI * 2;
    const headQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(headPitch, headYaw, 0, 'YXZ'));

    for (let p = 0; p < 8; p++) {
      const pAng = (p / 8) * Math.PI * 2 + fRng() * 0.10;
      const pLen = 0.036 + fRng() * 0.009;
      const pWid = 0.018 + fRng() * 0.005;
      const petal = new THREE.BufferGeometry();
      const posArr = new Float32Array([
        0, 0, 0,
        -pWid * 0.52, 0.007, pLen * 0.52,
        0, 0.004, pLen * 0.58,
        pWid * 0.52, 0.007, pLen * 0.52,
        0, 0.013, pLen,
      ]);
      const uvArr = new Float32Array([
        uSpec, 0.70,
        uSpec, 0.85,
        uSpec, 0.85,
        uSpec, 0.85,
        uSpec, 1.0,
      ]);
      petal.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
      petal.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
      petal.setIndex([0, 1, 2, 0, 2, 3, 1, 4, 2, 2, 4, 3]);
      const pQuat = headQuat.clone().multiply(
        new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.20, pAng, 0, 'YXZ')),
      );
      petal.applyMatrix4(
        new THREE.Matrix4().compose(new THREE.Vector3(tipX, h, tipZ), pQuat, new THREE.Vector3(1, 1, 1)),
      );
      petal.computeVertexNormals();
      parts.push(petal);
    }
  }

  // 2 Unopened Coral-Tipped Buds!
  for (let b = 0; b < 2; b++) {
    const ba = 1.4 + b * 2.6;
    const bx = Math.cos(ba) * 0.075;
    const bz = Math.sin(ba) * 0.075;
    const bh = 0.19 + b * 0.05;
    parts.push(
      buildFlowerStemTube([new THREE.Vector3(0, 0, 0), new THREE.Vector3(bx * 0.5, bh * 0.55, bz * 0.5), new THREE.Vector3(bx, bh, bz)], 0.003, uSpec),
      buildUnopenedFlowerBud(bx, bh, bz, 0.012, 0.032, uSpec),
    );
  }
  return mergeGeometriesSimple(parts);
}

function buildCurvedBotanicalBellGeometry(
  rTop: number,
  rBottom: number,
  height: number,
  radialSegs: number,
  speciesU: number,
): THREE.BufferGeometry {
  const geom = new THREE.CylinderGeometry(rTop, rBottom, height, radialSegs, 3, true);
  const pos = geom.getAttribute('position');
  const uv = geom.getAttribute('uv');
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const vFromTop = Math.max(0, Math.min(1, 0.5 - y / Math.max(height, 1e-4))); // 0 at calyx top, 1 at open bell rim
    // Natural trumpet/campanula bell profile: pinched waist + softly flared 5-lobed scalloped rim
    const bellCurve = 0.82 + 0.34 * Math.pow(vFromTop, 1.85);
    const ang = Math.atan2(z, x);
    const lobe = 1.0 + 0.11 * Math.cos(ang * 5.0) * vFromTop * vFromTop;
    x *= bellCurve * lobe;
    z *= bellCurve * lobe;
    y -= 0.06 * height * Math.cos(ang * 5.0) * vFromTop * vFromTop;
    pos.setXYZ(i, x, y, z);
    uv.setXY(i, speciesU, 0.70 + vFromTop * 0.30);
  }
  geom.computeVertexNormals();
  return geom;
}

// Species 1 (u=0.38): Tall Honey-Gold Foxglove / Lupine Spire (0.52-0.68m spiraling flower spikes + apex buds!)
function build3DWildflowerSpireGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const uSpec = 0.38;
  const spires: readonly [number, number, number][] = [
    [0.04, 0.03, 0.58],
    [-0.06, -0.04, 0.44],
  ];
  for (const [sx, sz, sh] of spires) {
    parts.push(
      buildFlowerStemTube(
        [new THREE.Vector3(0, 0, 0), new THREE.Vector3(sx * 0.45, sh * 0.5, sz * 0.45), new THREE.Vector3(sx, sh, sz)],
        0.006,
        uSpec,
      ),
    );
    for (let fl = 0; fl < 9; fl++) {
      const tf = 0.40 + (fl / 8) * 0.56;
      const fx = sx * Math.pow(tf, 1.3);
      const fz = sz * Math.pow(tf, 1.3);
      const fy = sh * tf;
      const fa = fl * 2.399;
      const dx = Math.cos(fa);
      const dz = Math.sin(fa);
      const fSize = (1.0 - (fl / 10) * 0.52) * 0.028;
      if (fl >= 7) {
        parts.push(buildUnopenedFlowerBud(fx + dx * 0.012, fy, fz + dz * 0.012, fSize * 0.48, fSize * 1.15, uSpec));
      } else {
        const bell = buildCurvedBotanicalBellGeometry(fSize * 0.32, fSize * 0.78, fSize * 1.18, 8, uSpec);
        bell.rotateZ(-dx * 0.42);
        bell.rotateX(dz * 0.42);
        bell.translate(fx + dx * 0.018, fy - fSize * 0.4, fz + dz * 0.018);
        parts.push(bell);
        parts.push(buildGoldenStamenDome(fx + dx * 0.020, fy - fSize * 0.85, fz + dz * 0.020, fSize * 0.22, -fSize * 0.32, uSpec));
      }
    }
  }
  return mergeGeometriesSimple(parts);
}

// Species 2 (u=0.62): Nodding Dusky-Lavender Campanula / Woodland Bellflower (curved scalloped bells + pistils!)
function build3DWildflowerBellGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const uSpec = 0.62;
  for (let b = 0; b < 3; b++) {
    const ang = b * 2.09 + 0.25;
    const dx = Math.cos(ang);
    const dz = Math.sin(ang);
    const topY = 0.32 + (b % 2) * 0.08;
    const bx = dx * 0.11;
    const bz = dz * 0.11;
    const by = topY - 0.028;
    parts.push(
      buildFlowerStemTube(
        [
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(dx * 0.035, topY * 0.55, dz * 0.035),
          new THREE.Vector3(dx * 0.075, topY, dz * 0.075),
          new THREE.Vector3(bx, by, bz),
        ],
        0.0035,
        uSpec,
      ),
    );
    const bell = buildCurvedBotanicalBellGeometry(0.0085, 0.031, 0.048, 10, uSpec);
    bell.rotateZ(-dx * 0.18);
    bell.rotateX(dz * 0.18);
    bell.translate(bx, by - 0.024, bz);
    parts.push(bell);
    parts.push(buildGoldenStamenDome(bx, by - 0.038, bz, 0.008, -0.018, uSpec));
  }
  return mergeGeometriesSimple(parts);
}

// Species 3 (u=0.88): Airy Ivory Chamomile / Meadow Umbel Spray (6 miniature daisies with plump golden centers!)
function build3DWildflowerUmbelGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const uSpec = 0.88;
  parts.push(buildFlowerStemTube([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.18, 0)], 0.0042, uSpec));
  for (let fi = 0; fi < 6; fi++) {
    const ang = fi === 0 ? 0 : ((fi - 1) / 5) * Math.PI * 2;
    const rad = fi === 0 ? 0 : 0.062 + (fi % 2) * 0.024;
    const hx = Math.cos(ang) * rad;
    const hz = Math.sin(ang) * rad;
    const hy = fi === 0 ? 0.29 : 0.25 + (fi % 3) * 0.022;
    parts.push(buildFlowerStemTube([new THREE.Vector3(0, 0.16, 0), new THREE.Vector3(hx, hy, hz)], 0.0024, uSpec));
    parts.push(buildGoldenStamenDome(hx, hy + 0.001, hz, 0.011, 0.010, uSpec));
    for (let p = 0; p < 6; p++) {
      const pa = (p / 6) * Math.PI * 2 + fi * 0.3;
      const pLen = 0.024;
      const pWid = 0.011;
      const petal = new THREE.BufferGeometry();
      petal.setAttribute(
        'position',
        new THREE.BufferAttribute(
          new Float32Array([0, 0, 0, -pWid * 0.5, 0.003, pLen * 0.5, pWid * 0.5, 0.003, pLen * 0.5, 0, 0.002, pLen]),
          3,
        ),
      );
      petal.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([uSpec, 0.72, uSpec, 0.86, uSpec, 0.86, uSpec, 1.0]), 2));
      petal.setIndex([0, 1, 2, 1, 3, 2]);
      petal.rotateY(pa);
      petal.translate(hx, hy, hz);
      petal.computeVertexNormals();
      parts.push(petal);
    }
  }
  return mergeGeometriesSimple(parts);
}

// Mid-story (1.1-1.6m) Giant Multi-Pinnate Tree Fern Crown + Tall Cattail Bulrushes (`ガマの穂`)
function build3DGiantTreeFernGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let f = 0; f < 8; f++) {
    const yaw = (f / 8) * Math.PI * 2 + 0.2;
    const frond = build3DFernFrondGeometry();
    frond.scale(2.35, 2.35, 2.35);
    frond.rotateX(0.46 + (f % 2) * 0.16);
    frond.rotateY(yaw);
    frond.translate(0, 0.22, 0);
    parts.push(frond);
  }
  return mergeBotanicalGeometries(parts);
}

function build3DCattailBulrushGeometry(): THREE.BufferGeometry {
  const cRng = seededRng(71829);
  const parts: THREE.BufferGeometry[] = [];
  // 8 tall sword-like shoreline reed blades
  for (let i = 0; i < 8; i++) {
    const yaw = (i / 8) * Math.PI * 2 + (cRng() - 0.5) * 0.3;
    parts.push(
      buildVFoldedBlade({
        length: 0.92 + cRng() * 0.48,
        baseWidth: 0.018,
        segs: 4,
        arch: 0.24 + cRng() * 0.16,
        vFoldDepth: 0.005,
        profile: 'grass',
        leanPitch: 0.14 + cRng() * 0.20,
        leanYaw: yaw,
        seed: cRng(),
        ao: 0.85,
        partId: 0.0,
      }),
    );
  }
  // 3 tall stems crowned with velvety dark-brown cylindrical cattail spikes (`ガマの穂`, partId = 0.50 -> rich brown!)
  for (let s = 0; s < 3; s++) {
    const sa = s * 2.1 + 0.4;
    const ox = Math.cos(sa) * 0.06;
    const oz = Math.sin(sa) * 0.06;
    const sh = 1.15 + s * 0.16;
    const stalk = new THREE.CylinderGeometry(0.005, 0.007, sh, 5, 1);
    stalk.translate(ox, sh * 0.5, oz);
    setBotanicalAttribute(stalk, 0.5, 0.9, 0.0);
    parts.push(stalk);

    const head = new THREE.CylinderGeometry(0.019, 0.020, 0.19, 7, 1);
    head.translate(ox, sh * 0.86, oz);
    setBotanicalAttribute(head, 0.6, 0.95, 0.50);
    parts.push(head);
  }
  return mergeBotanicalGeometries(parts);
}

function createWildflowerMaterial(sharedUniforms: {
  uTime: { value: number };
  uRainMix: { value: number };
}): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    name: 'M_Overgrown_Wildflowers_PBR_3D',
    side: THREE.DoubleSide,
    roughness: 0.86,
    metalness: 0.0,
    envMapIntensity: 0.30,
  });
  mat.customProgramCacheKey = () => 'wildflowers-pbr-velvet-sss-v5';
  mat.onBeforeCompile = shader => {
    shader.uniforms.uTime = sharedUniforms.uTime;
    shader.uniforms.uRainMix = sharedUniforms.uRainMix;

    shader.vertexShader =
      `
      uniform float uTime;
      uniform float uRainMix;
      varying vec2 vFlUv;
      varying vec3 vFlWp;
      varying vec3 vFlLocalPos;
      varying float vFlSeed;
      ` + shader.vertexShader;

    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vFlUv = uv;
      vFlLocalPos = position;
      vec4 instO = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
      #ifdef USE_INSTANCING
        instO = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
      #endif
      vFlSeed = fract(sin(dot(instO.xz, vec2(12.9898, 78.233))) * 43758.5453);
      float hFrac = clamp(transformed.y / 0.42, 0.0, 1.0);
      float sway = hFrac * hFrac * (1.0 + uRainMix * 0.65);
      float ph = instO.x * 2.1 + instO.z * 2.7 + vFlSeed * 6.2831;
      transformed.x += sin(uTime * 1.85 + ph) * 0.028 * sway;
      transformed.z += cos(uTime * 1.52 + ph * 1.2) * 0.022 * sway;`,
    );

    shader.vertexShader = shader.vertexShader.replace(
      '#include <worldpos_vertex>',
      `#include <worldpos_vertex>
      vec4 flW = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        flW = instanceMatrix * flW;
      #endif
      vFlWp = (modelMatrix * flW).xyz;`,
    );

    shader.fragmentShader =
      `
      uniform float uRainMix;
      varying vec2 vFlUv;
      varying vec3 vFlWp;
      varying vec3 vFlLocalPos;
      varying float vFlSeed;
      ` +
      GLSL_STONE_DETAIL_NORMAL +
      shader.fragmentShader;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      // Natural muted nocturnal woodland palette (dusky terracotta rose, antique ochre-cream, muted dusty lavender-plum, warm parchment)
      vec3 coralPoppy      = vec3(0.24, 0.072, 0.056);
      vec3 honeyGold       = vec3(0.24, 0.155, 0.048);
      vec3 campanulaViolet = vec3(0.115, 0.072, 0.195);
      vec3 blushIvory      = vec3(0.25, 0.235, 0.195);

      vec3 specCol = vFlUv.x < 0.25
        ? coralPoppy
        : (vFlUv.x < 0.50 ? honeyGold : (vFlUv.x < 0.75 ? campanulaViolet : blushIvory));
      specCol *= (0.76 + 0.42 * vFlSeed);

      float isStem = 1.0 - step(0.35, vFlUv.y);
      float isStamen = step(0.35, vFlUv.y) * (1.0 - step(0.68, vFlUv.y));
      float isPetal = step(0.68, vFlUv.y);

      // Subtle botanical petal veins & cellular grain (no harsh geometric striping)
      float radAng = atan(vFlLocalPos.x, vFlLocalPos.z + 1e-5);
      float silkRib = sin(radAng * 18.0 + vFlLocalPos.y * 28.0) * 0.5 + 0.5;
      float cellGrain = stDetNoise3(vFlLocalPos * 240.0);

      float petalGrad = clamp((vFlUv.y - 0.68) / 0.32, 0.0, 1.0);
      // Olive-plum calyx base transitioning smoothly to soft translucent petal tips
      vec3 deepThroat = mix(vec3(0.022, 0.042, 0.018), specCol * 0.36, 0.55);
      vec3 petalCol = mix(deepThroat, specCol * 1.18, smoothstep(0.0, 0.78, petalGrad));
      petalCol *= (0.86 + 0.16 * silkRib + (cellGrain - 0.5) * 0.08);

      float bellInteriorAo = isPetal > 0.5 ? (gl_FrontFacing ? 1.0 : 0.30) : 1.0;
      float throatCavityAo = isPetal > 0.5 ? mix(0.38, 1.0, smoothstep(0.0, 0.52, petalGrad)) : 1.0;
      float stemRootAo = mix(0.20, 1.0, clamp(vFlLocalPos.y / 0.22, 0.0, 1.0));

      vec3 stamenCol = vec3(0.28, 0.19, 0.032) * (0.78 + 0.40 * cellGrain);
      vec3 stemCol = vec3(0.014, 0.040, 0.016) * (0.55 + 0.45 * clamp(vFlUv.y * 3.0, 0.0, 1.0));
      diffuseColor.rgb = (stemCol * isStem + stamenCol * isStamen + petalCol * isPetal * bellInteriorAo * throatCavityAo) * stemRootAo;`,
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
      float isStamenR = step(0.35, vFlUv.y) * (1.0 - step(0.68, vFlUv.y));
      float isPetalR = step(0.68, vFlUv.y);
      float flR = mix(0.78, 0.88, isPetalR);
      flR = mix(flR, 0.96, isStamenR);
      roughnessFactor = mix(flR, max(0.56, flR - 0.22), uRainMix);`,
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
      float flCamD = length(vViewPosition);
      if (flCamD < 16.0) {
        float isPetalN = step(0.68, vFlUv.y);
        float isStamenN = step(0.35, vFlUv.y) * (1.0 - step(0.68, vFlUv.y));
        float rAng = atan(vFlLocalPos.x, vFlLocalPos.z + 1e-5);
        float petalRibH = sin(rAng * 18.0 + vFlLocalPos.y * 28.0) * 0.28 + (stDetNoise3(vFlLocalPos * 260.0) - 0.5) * 0.32;
        float pollenH = (stDetNoise3(vFlLocalPos * 420.0) - 0.5) * 0.75;
        float microH = mix(petalRibH * isPetalN, pollenH, isStamenN);
        normal = applyWorldDetailBump(-vViewPosition, normal, microH, 0.010 * (1.0 - smoothstep(4.0, 16.0, flCamD)), faceDirection);
      }`,
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_fragment_end>',
      `#include <lights_fragment_end>
      vec3 flV = normalize(cameraPosition - vFlWp);
      vec3 sunL = normalize(vec3(0.68, 0.32, -0.66));
      vec2 xz = vFlWp.xz;
      float goboPool = smoothstep(-0.22, 0.72, sin(xz.x * 0.44 + xz.y * 0.36 + 0.75) * cos(xz.y * 0.34 - xz.x * 0.28 + 0.32));
      reflectedLight.directDiffuse *= mix(0.42, 1.25, goboPool);

      float isPetalL = step(0.68, vFlUv.y);
      float isStamenL = step(0.35, vFlUv.y) * (1.0 - step(0.68, vFlUv.y));
      float petalThin = smoothstep(0.12, 0.95, clamp((vFlUv.y - 0.68) / 0.32, 0.0, 1.0));
      float shadowGate = 0.18 + 0.82 * clamp(dot(reflectedLight.directDiffuse, vec3(3.2)), 0.0, 1.0);

      // Restrained natural backlit petal translucency (never neon emissive!)
      float backSss = pow(clamp(dot(-sunL, flV), 0.0, 1.0), 2.3) * 0.52;
      float ndvFl = clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0);
      float velvetSheen = pow(1.0 - ndvFl, 3.5);
      vec3 sssGlow = diffuseColor.rgb * 1.15 * (backSss * (0.30 + 0.85 * goboPool) * (0.30 + 0.70 * petalThin) + velvetSheen * 0.26);
      reflectedLight.directDiffuse += sssGlow * (0.18 + 0.75 * (isPetalL + isStamenL * 0.5)) * shadowGate;`,
    );
  };

  return mat;
}

function build3DWallIvyCurtainGeometry(): THREE.BufferGeometry {
  const iRng = seededRng(88217);
  const parts: THREE.BufferGeometry[] = [];
  const strands: readonly [number, number][] = [
    [-0.24, 1.15],
    [0.0, 1.42],
    [0.24, 1.02],
  ];

  for (const [sx, len] of strands) {
    const wx = (iRng() - 0.5) * 0.08;
    const pts = [
      new THREE.Vector3(sx, 0.02, 0.02),
      new THREE.Vector3(sx + wx, -len * 0.35, 0.05),
      new THREE.Vector3(sx - wx * 0.8, -len * 0.70, 0.04),
      new THREE.Vector3(sx + wx * 0.4, -len, 0.03),
    ];
    const curve = new THREE.CatmullRomCurve3(pts);
    const stem = new THREE.TubeGeometry(curve, 8, 0.006, 4, false);
    const sUv = stem.getAttribute('uv');
    for (let i = 0; i < sUv.count; i++) sUv.setXY(i, 0.5, 0.1);
    parts.push(stem);

    const anchor = new THREE.Vector3();
    for (let k = 0; k < 7; k++) {
      const t = 0.06 + (k / 6) * 0.88;
      curve.getPointAt(t, anchor);
      const side = k % 2 === 0 ? -1 : 1;
      const sc = 1.0 - (k / 6) * 0.36;
      const lLen = (0.095 + iRng() * 0.035) * sc;
      const lWid = (0.082 + iRng() * 0.028) * sc;

      const leaf = new THREE.BufferGeometry();
      const posArr = new Float32Array([
        0, 0, 0,
        -lWid * 0.5, lLen * 0.42, 0.008,
        0, lLen * 0.46, -0.004,
        lWid * 0.5, lLen * 0.42, 0.008,
        0, lLen, 0.014,
      ]);
      const uvArr = new Float32Array([
        0.5, 0.55,
        0.0, 0.76,
        0.5, 0.76,
        1.0, 0.76,
        0.5, 1.0,
      ]);
      leaf.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
      leaf.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
      leaf.setIndex([0, 1, 2, 0, 2, 3, 1, 4, 2, 2, 4, 3]);
      leaf.applyMatrix4(
        new THREE.Matrix4().compose(
          new THREE.Vector3(anchor.x + side * 0.018, anchor.y, anchor.z + 0.012),
          new THREE.Quaternion().setFromEuler(
            new THREE.Euler(
              Math.PI * 0.60 + (iRng() - 0.5) * 0.36,
              side * (0.42 + iRng() * 0.52),
              (iRng() - 0.5) * 0.38,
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

  return mergeGeometriesSimple(parts);
}

function createWallIvyMaterial(sharedUniforms: {
  uTime: { value: number };
  uRainMix: { value: number };
}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name: 'M_Building_WallIvy_3D',
    side: THREE.DoubleSide,
    uniforms: sharedUniforms,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uRainMix;
      varying vec2 vUv;
      varying vec3 vWp;
      varying vec3 vWn;
      varying float vDrop;
      varying float vSeed;
      void main() {
        vUv = uv;
        vec4 instO = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        vSeed = fract(sin(dot(instO.xyz, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
        vec3 p = position;
        float drop = clamp(-p.y / 1.4, 0.0, 1.0);
        vDrop = drop;
        float gust = (1.0 + uRainMix * 0.7) * drop * drop;
        float ph = instO.x * 1.3 + instO.z * 1.7 + instO.y * 0.8;
        p.x += sin(uTime * 1.32 + ph + drop * 2.0) * 0.055 * gust;
        p.z += cos(uTime * 1.08 + ph * 1.2) * 0.038 * gust;
        vec4 wp = modelMatrix * instanceMatrix * vec4(p, 1.0);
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
      varying float vDrop;
      varying float vSeed;
      void main() {
        vec3 N = vWn / max(length(vWn), 0.0001);
        if (!gl_FrontFacing) N = -N;
        vec3 V = normalize(cameraPosition - vWp);
        vec3 sunL = normalize(vec3(0.68, 0.32, -0.66));

        float isLeaf = step(0.45, vUv.y);
        float across = abs(vUv.x * 2.0 - 1.0);
        float lateralVeins = sin((vUv.y * 18.0 - across * 8.0) * 3.14159) * isLeaf;
        N = normalize(N + vec3(dFdx(lateralVeins), dFdy(lateralVeins), 0.0) * 0.07);

        vec3 leafCol = mix(vec3(0.015, 0.044, 0.018), vec3(0.038, 0.068, 0.024), vSeed) * (0.90 + lateralVeins * 0.06);
        vec3 albedo = mix(vec3(0.020, 0.026, 0.014), leafCol, isLeaf) * mix(1.0, 0.68, vDrop * 0.45) * (gl_FrontFacing ? 1.0 : 0.72);
        float goboPool = smoothstep(-0.22, 0.72, sin(vWp.x * 0.44 + vWp.y * 0.32 + 0.8) * cos(vWp.z * 0.38 - vWp.y * 0.24));
        float backSss = pow(clamp(dot(-sunL, V), 0.0, 1.0), 2.4) * 0.55;
        vec3 col = albedo * (0.28 + 0.54 * max(dot(N, sunL), 0.0)) * mix(0.48, 1.28, goboPool);
        col += vec3(0.08, 0.26, 0.09) * backSss * isLeaf * (0.25 + 0.90 * goboPool);

        // Soft matte cuticle sheen (zero plastic cyan reflection!)
        float fres = pow(max(1.0 - clamp(abs(dot(N, V)), 0.0, 1.0), 0.0), 3.4);
        col += vec3(0.14, 0.34, 0.42) * fres * isLeaf * 0.12 * mix(1.0, 1.6, uRainMix);

        float camD = length(cameraPosition - vWp);
        float fogD = mix(0.0105, 0.0145, uRainMix);
        float fogF = (1.0 - exp(-fogD * fogD * camD * camD)) * (1.0 - smoothstep(6.0, 16.0, vWp.y) * 0.55);
        col = mix(col, vec3(0.022, 0.078, 0.105), clamp(fogF, 0.0, 0.92));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

function build3DTatteredBannerGeometry(): THREE.BufferGeometry {
  const geom = new THREE.PlaneGeometry(0.48, 1.55, 4, 10);
  geom.translate(0, -0.775, 0);
  const pos = geom.getAttribute('position');
  const uv = geom.getAttribute('uv');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    let y = pos.getY(i);
    const v = 1.0 - uv.getY(i); // 0 at top mount, 1 at bottom hem
    // Frayed swallowtail / asymmetrical torn hem at bottom
    const notch = Math.cos((x / 0.24) * Math.PI) * 0.22 * Math.pow(v, 2.2);
    y -= notch;
    const zCurve = Math.sin(v * Math.PI) * 0.045;
    pos.setXYZ(i, x * (1.0 - v * 0.12), y, zCurve);
  }
  geom.computeVertexNormals();
  return geom;
}

function createTatteredBannerMaterial(sharedUniforms: {
  uTime: { value: number };
  uRainMix: { value: number };
}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name: 'M_Ruined_TatteredBanner_Cloth',
    side: THREE.DoubleSide,
    uniforms: sharedUniforms,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uRainMix;
      varying vec2 vUv;
      varying vec3 vWp;
      varying vec3 vWn;
      varying float vSeed;
      void main() {
        vUv = uv;
        vec4 instO = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        vSeed = fract(sin(dot(instO.xyz, vec3(19.13, 71.97, 43.21))) * 43758.5453);
        vec3 p = position;
        float hang = clamp(-p.y / 1.55, 0.0, 1.0);
        float gust = (1.0 + uRainMix * 0.75) * hang * hang;
        float ph = instO.x * 0.9 + instO.z * 1.1 + vSeed * 6.2831;
        p.z += (sin(uTime * 2.1 + ph - hang * 3.8) * 0.12 + cos(uTime * 1.3 + ph) * 0.06) * gust;
        p.x += sin(uTime * 1.5 + ph * 1.4 - hang * 2.4) * 0.05 * gust;
        vec4 wp = modelMatrix * instanceMatrix * vec4(p, 1.0);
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
      varying float vSeed;
      void main() {
        float hang = 1.0 - vUv.y;
        float tearNoise = fract(sin(dot(floor(vUv * vec2(14.0, 28.0)), vec2(12.9898, 78.233)) + vSeed * 17.0) * 43758.5453);
        if (hang > 0.78 && tearNoise < (hang - 0.78) * 3.2) discard;

        vec3 N = vWn / max(length(vWn), 0.0001);
        if (!gl_FrontFacing) N = -N;
        vec3 V = normalize(cameraPosition - vWp);
        vec3 sunL = normalize(vec3(0.68, 0.32, -0.66));

        // Weathered canvas palette: faded slate-indigo, muted rust-crimson, bleached ochre-parchment
        vec3 slateCloth = vec3(0.032, 0.046, 0.068);
        vec3 rustCloth = vec3(0.085, 0.028, 0.026);
        vec3 parchmentCloth = vec3(0.072, 0.066, 0.056);
        vec3 baseCloth = vSeed < 0.45 ? slateCloth : (vSeed < 0.78 ? parchmentCloth : rustCloth);
        // Subtle weathered stripe band near hem
        float band = smoothstep(0.62, 0.65, hang) * (1.0 - smoothstep(0.71, 0.74, hang));
        baseCloth = mix(baseCloth, baseCloth * 1.65, band * 0.65);
        baseCloth *= mix(1.0, 0.48, smoothstep(0.45, 1.0, hang));

        float ndl = max(dot(N, sunL), 0.0);
        float trans = pow(clamp(dot(-sunL, V), 0.0, 1.0), 2.2) * 0.42;
        float sheen = pow(max(1.0 - clamp(abs(dot(N, V)), 0.0, 1.0), 0.0), 3.0);
        vec3 col = baseCloth * (0.42 + 0.68 * ndl + trans) + baseCloth * sheen * 0.55;

        float camD = length(cameraPosition - vWp);
        float fogD = mix(0.0068, 0.0106, uRainMix);
        float fogF = 1.0 - exp(-fogD * fogD * camD * camD);
        col = mix(col, vec3(0.014, 0.044, 0.072), clamp(fogF, 0.0, 1.0));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

function build3DAirborneLeafGeometry(): THREE.BufferGeometry {
  const leaf = new THREE.BufferGeometry();
  const posArr = new Float32Array([
    0.0, 0.0, -0.048,
    -0.024, 0.006, -0.012,
    0.0, -0.003, 0.0,
    0.024, 0.006, -0.012,
    -0.018, 0.008, 0.024,
    0.018, 0.008, 0.024,
    0.0, 0.015, 0.052,
  ]);
  const uvArr = new Float32Array([
    0.5, 0.0,
    0.0, 0.35,
    0.5, 0.45,
    1.0, 0.35,
    0.15, 0.72,
    0.85, 0.72,
    0.5, 1.0,
  ]);
  leaf.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  leaf.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
  leaf.setIndex([0, 1, 2, 0, 2, 3, 1, 4, 2, 2, 5, 3, 4, 6, 2, 2, 6, 5]);
  leaf.computeVertexNormals();
  return leaf;
}

function createAirborneLeafMaterial(sharedUniforms: {
  uTime: { value: number };
  uRainMix: { value: number };
}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name: 'M_Airborne_DriftingLeaves_3D',
    side: THREE.DoubleSide,
    uniforms: sharedUniforms,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uRainMix;
      varying vec2 vUv;
      varying vec3 vWp;
      varying vec3 vWn;
      varying float vSeed;
      void main() {
        vUv = uv;
        vec4 instO = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        vSeed = fract(sin(dot(instO.xyz, vec3(12.9898, 78.233, 45.164))) * 43758.5453);

        // 3D tumbling spin + gentle downward spiral drift in world space
        float t = uTime * (0.55 + vSeed * 0.45) + vSeed * 62.83;
        float ca = cos(t * 1.4);
        float sa = sin(t * 1.4);
        float cb = cos(t * 0.9);
        float sb = sin(t * 0.9);
        mat3 spin = mat3(
          ca, sa * sb, sa * cb,
          0.0, cb, -sb,
          -sa, ca * sb, ca * cb
        );
        vec3 localSpin = spin * position;
        vec3 nSpin = spin * normal;

        vec4 wp = modelMatrix * instanceMatrix * vec4(localSpin, 1.0);
        float fallSpan = 5.6;
        float baseH = instO.y;
        wp.y = mod(baseH - uTime * (0.24 + vSeed * 0.18), fallSpan) + 0.35;
        wp.x += sin(uTime * 0.65 + vSeed * 18.0) * 0.42;
        wp.z += cos(uTime * 0.52 + vSeed * 23.0) * 0.36;

        vWp = wp.xyz;
        vWn = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * nSpin);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uRainMix;
      varying vec2 vUv;
      varying vec3 vWp;
      varying vec3 vWn;
      varying float vSeed;
      void main() {
        vec3 N = vWn / max(length(vWn), 0.0001);
        if (!gl_FrontFacing) N = -N;
        vec3 V = normalize(cameraPosition - vWp);
        vec3 sunL = normalize(vec3(0.68, 0.32, -0.66));

        vec3 amberLeaf = vec3(0.36, 0.18, 0.055);
        vec3 russetLeaf = vec3(0.32, 0.095, 0.048);
        vec3 oliveGold = vec3(0.22, 0.20, 0.065);
        vec3 albedo = vSeed < 0.48 ? amberLeaf : (vSeed < 0.80 ? russetLeaf : oliveGold);

        float ndl = max(dot(N, sunL), 0.0);
        float backGlow = pow(clamp(dot(-sunL, V), 0.0, 1.0), 2.2) * 0.65;
        float fres = pow(max(1.0 - clamp(abs(dot(N, V)), 0.0, 1.0), 0.0), 2.8);
        vec3 col = albedo * (0.45 + 0.72 * ndl + backGlow + fres * 0.28);

        float camD = length(cameraPosition - vWp);
        float fogD = mix(0.0068, 0.0106, uRainMix);
        float fogF = 1.0 - exp(-fogD * fogD * camD * camD);
        col = mix(col, vec3(0.014, 0.044, 0.072), clamp(fogF, 0.0, 1.0));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

function buildColumnDrumGeometry(): THREE.BufferGeometry {
  const geom = new THREE.CylinderGeometry(0.34, 0.35, 0.56, 12, 2);
  const pos = geom.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const ang = Math.atan2(z, x);
    const flute = 1.0 - 0.035 * Math.cos(ang * 12.0);
    const chip = Math.sin(x * 9.2 + y * 7.4 + z * 8.6) * 0.014;
    x = x * flute + chip;
    z = z * flute + chip;
    y += chip * 0.4;
    pos.setXYZ(i, x, y, z);
  }
  geom.computeVertexNormals();
  return geom;
}

export function createCosmicRuinedCity(maxAniso: number): RuinedCityWorld {
  const group = new THREE.Group();
  group.name = 'Cosmic_Flooded_Ruined_City';

  const stoneTex = createStonePbrTextures(maxAniso);
  const metalTex = createWeatheredMetalTextures(maxAniso);
  const facadeTexA = createFacadePbrTextures(maxAniso, 0);
  const facadeTexB = createFacadePbrTextures(maxAniso, 1);

  const concreteTrimMat = createPhotorealStoneMaterial('M_Ruined_Concrete_Trim', 0.85, stoneTex);
  const mossyEarthMat = new THREE.MeshStandardMaterial({
    name: 'M_Mossy_Ruined_Earth',
    color: new THREE.Color('#3c4039'),
    map: stoneTex.albedoMap,
    normalMap: stoneTex.normalMap,
    normalScale: new THREE.Vector2(1.2, 1.2),
    roughnessMap: stoneTex.roughnessMap,
    roughness: 0.92,
    metalness: 0.02,
    envMapIntensity: 0.42,
  });
  mossyEarthMat.customProgramCacheKey = () => 'mossy-ruined-earth-v4';
  mossyEarthMat.onBeforeCompile = shader => {
    shader.vertexShader =
      `varying vec3 vEarthWorldPos;\nvarying vec3 vEarthWorldNormal;\n` + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <worldpos_vertex>',
      `#include <worldpos_vertex>
      vec4 ewp = vec4(transformed, 1.0);
      vec3 wnObj = objectNormal;
      #ifdef USE_INSTANCING
        ewp = instanceMatrix * ewp;
        wnObj = mat3(instanceMatrix) * wnObj;
      #endif
      vEarthWorldPos = (modelMatrix * ewp).xyz;
      vEarthWorldNormal = normalize(mat3(modelMatrix) * wnObj);`,
    );
    shader.fragmentShader =
      `varying vec3 vEarthWorldPos;\nvarying vec3 vEarthWorldNormal;\n${GLSL_STONE_DETAIL_NORMAL}\n` +
      shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      vec3 ewN = vEarthWorldNormal / max(length(vEarthWorldNormal), 0.0001);
      float upSlope = smoothstep(0.24, 0.70, ewN.y);
      float mPat = 0.5 + 0.5 * sin(vEarthWorldPos.x * 1.9 + sin(vEarthWorldPos.z * 1.4)) * cos(vEarthWorldPos.z * 2.1 - vEarthWorldPos.x * 0.9);
      float mossBlend = upSlope * smoothstep(0.02, 0.12, vEarthWorldPos.y) * smoothstep(0.20, 0.72, mPat);
      vec3 mossTint = mix(vec3(0.024, 0.058, 0.024), vec3(0.052, 0.088, 0.032), mPat);
      diffuseColor.rgb = mix(diffuseColor.rgb, mossTint, mossBlend * 0.90);
      float capWaveE = sin(vEarthWorldPos.x * 4.6 + vEarthWorldPos.z * 3.9) * 0.014;
      float eWet = 1.0 - smoothstep(0.015, 0.175, vEarthWorldPos.y + capWaveE);
      diffuseColor.rgb *= mix(1.0, 0.36, eWet * (1.0 - mossBlend * 0.68));
      float contactAo = smoothstep(-0.02, 0.10, vEarthWorldPos.y);
      diffuseColor.rgb *= mix(0.55, 1.0, contactAo);`,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
      vec3 ewNR = vEarthWorldNormal / max(length(vEarthWorldNormal), 0.0001);
      float upSlopeR = smoothstep(0.24, 0.70, ewNR.y);
      float mPatR = 0.5 + 0.5 * sin(vEarthWorldPos.x * 1.9 + sin(vEarthWorldPos.z * 1.4)) * cos(vEarthWorldPos.z * 2.1 - vEarthWorldPos.x * 0.9);
      float mossBlendR = upSlopeR * smoothstep(0.02, 0.12, vEarthWorldPos.y) * smoothstep(0.20, 0.72, mPatR);
      float capWaveER = sin(vEarthWorldPos.x * 4.6 + vEarthWorldPos.z * 3.9) * 0.014;
      float eWetR = 1.0 - smoothstep(0.015, 0.175, vEarthWorldPos.y + capWaveER);
      float splashWetER = 1.0 - smoothstep(0.005, 0.070, vEarthWorldPos.y + capWaveER * 0.5);
      float dryEarthRough = clamp(0.84 + (roughnessFactor - 0.80) * 0.65, 0.83, 0.96);
      float wetEarthRough = mix(dryEarthRough, 0.30, eWetR * 0.72 + splashWetER * 0.28);
      roughnessFactor = mix(wetEarthRough, 0.95, mossBlendR);`,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
      float ewCamDist = length(vViewPosition);
      if (ewCamDist < 22.0) {
        vec3 ewNN = vEarthWorldNormal / max(length(vEarthWorldNormal), 0.0001);
        float mPatN = 0.5 + 0.5 * sin(vEarthWorldPos.x * 1.9 + sin(vEarthWorldPos.z * 1.4)) * cos(vEarthWorldPos.z * 2.1 - vEarthWorldPos.x * 0.9);
        float mossBlendN = smoothstep(0.24, 0.70, ewNN.y) * smoothstep(0.02, 0.12, vEarthWorldPos.y) * smoothstep(0.20, 0.72, mPatN);
        float ewDetailH = evalWorldStoneDetailHeight(vEarthWorldPos, ewCamDist);
        float ewFade = (1.0 - smoothstep(7.0, 22.0, ewCamDist)) * (1.0 - mossBlendN * 0.80);
        normal = applyWorldDetailBump(-vViewPosition, normal, ewDetailH, 0.022 * ewFade, faceDirection);
      }`,
    );
  };

  const driftwoodMat = new THREE.MeshStandardMaterial({
    name: 'M_Weathered_Driftwood_Bark',
    color: new THREE.Color('#383026'),
    map: stoneTex.albedoMap,
    normalMap: stoneTex.normalMap,
    normalScale: new THREE.Vector2(1.35, 1.35),
    roughnessMap: stoneTex.roughnessMap,
    roughness: 0.92,
    metalness: 0.01,
    envMapIntensity: 0.36,
  });
  driftwoodMat.customProgramCacheKey = () => 'weathered-driftwood-bark-v4';
  driftwoodMat.onBeforeCompile = shader => {
    shader.vertexShader =
      `varying vec3 vDriftWorldPos;\nvarying vec3 vDriftWorldNormal;\n` + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <worldpos_vertex>',
      `#include <worldpos_vertex>
      vDriftWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
      vDriftWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`,
    );
    shader.fragmentShader =
      `varying vec3 vDriftWorldPos;\nvarying vec3 vDriftWorldNormal;\n` + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      vec3 dwN = vDriftWorldNormal / max(length(vDriftWorldNormal), 0.0001);
      float barkFibers = 0.5 + 0.5 * sin(vDriftWorldPos.x * 26.0 + vDriftWorldPos.z * 24.0 + vDriftWorldPos.y * 8.0);
      diffuseColor.rgb *= mix(0.76, 1.16, barkFibers);
      float dwMoss = smoothstep(0.25, 0.75, dwN.y) * smoothstep(0.04, 0.18, vDriftWorldPos.y);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.036, 0.072, 0.030), dwMoss * 0.58);
      float dWet = 1.0 - smoothstep(0.015, 0.18, vDriftWorldPos.y);
      diffuseColor.rgb *= mix(1.0, 0.38, dWet);`,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
      float dWetR = 1.0 - smoothstep(0.015, 0.18, vDriftWorldPos.y);
      roughnessFactor = mix(0.92, 0.38, dWetR * 0.78);`,
    );
  };

  const steelMat = new THREE.MeshStandardMaterial({
    name: 'M_Ruined_Structural_Steel',
    color: new THREE.Color('#2c2825'),
    map: metalTex.albedoMap,
    normalMap: metalTex.normalMap,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: metalTex.roughnessMap,
    roughness: 0.82,
    metalness: 0.56,
    envMapIntensity: 0.55,
  });
  const facadeMatA = createFacadeMaterial(0, facadeTexA);
  const facadeMatB = createFacadeMaterial(1, facadeTexB);

  // --- Section 1: 43 Multi-Tier Decayed Skyscrapers (clear of Planet sphere/rings & cameras) ---
  const towers: readonly TowerSpec[] = [
    // Hero Left Canyon (L1-L9) — stepped down toward center to unveil deep cosmos
    { id: 'L1', x: -8.0, z: -21, w: 4.8, h: 10.4, d: 4.4, rotY: 0.12, leanX: 0.05, leanZ: -0.14, variant: 0 },
    { id: 'L2', x: -4.8, z: -28, w: 4.4, h: 11.2, d: 4.6, rotY: -0.18, leanX: 0.04, leanZ: -0.16, variant: 1 },
    { id: 'L3', x: -1.4, z: -36, w: 4.6, h: 7.4, d: 4.4, rotY: 0.22, leanX: -0.04, leanZ: -0.11, variant: 0 },
    { id: 'L4', x: 1.8, z: -46, w: 4.8, h: 5.8, d: 4.6, rotY: -0.10, leanX: 0.03, leanZ: -0.09, variant: 1 },
    { id: 'L5', x: 5.0, z: -58, w: 5.2, h: 5.4, d: 4.8, rotY: 0.15, leanX: 0.0, leanZ: -0.05, variant: 0 },
    { id: 'L6', x: -11.8, z: -32, w: 5.6, h: 6.2, d: 5.2, rotY: -0.08, leanX: 0.03, leanZ: -0.07, variant: 1 },
    { id: 'L7', x: -8.0, z: -45, w: 6.2, h: 6.6, d: 5.8, rotY: 0.10, leanX: -0.02, leanZ: -0.06, variant: 0 },
    { id: 'L8', x: -3.2, z: -62, w: 6.8, h: 8.4, d: 6.2, rotY: -0.14, leanX: 0.0, leanZ: -0.04, variant: 1 },
    { id: 'L9', x: 8.5, z: -74, w: 6.6, h: 6.2, d: 6.0, rotY: 0.08, leanX: 0.0, leanZ: 0.0, variant: 0 },
    // Hero Right & 02 Web / 05 Contact Backdrop (R1-R7) — opens Contact cosmic sky canyon
    { id: 'R1', x: 23.2, z: -21, w: 4.6, h: 12.4, d: 4.4, rotY: -0.16, leanX: 0.04, leanZ: 0.13, variant: 0 },
    { id: 'R2', x: 27.2, z: -29, w: 5.0, h: 9.2, d: 5.0, rotY: 0.14, leanX: -0.03, leanZ: 0.15, variant: 1 },
    { id: 'R3', x: 32.5, z: -38, w: 5.6, h: 5.0, d: 5.4, rotY: -0.10, leanX: 0.02, leanZ: 0.09, variant: 0 },
    { id: 'R4', x: 26.2, z: -25, w: 3.8, h: 6.2, d: 3.6, rotY: 0.20, leanX: 0.04, leanZ: 0.10, variant: 1 },
    { id: 'R5', x: 44.5, z: -44, w: 6.4, h: 5.8, d: 5.8, rotY: 0.12, leanX: -0.02, leanZ: 0.07, variant: 1 },
    { id: 'R6', x: 48.0, z: -56, w: 6.6, h: 6.4, d: 6.0, rotY: -0.15, leanX: 0.0, leanZ: 0.05, variant: 0 },
    { id: 'R7', x: 42.2, z: -32, w: 5.0, h: 5.4, d: 4.8, rotY: 0.18, leanX: 0.03, leanZ: 0.10, variant: 0 },
    // Center-Deep Collapsed Street Ruins (C1-C7)
    { id: 'C1', x: 9.8, z: -48, w: 4.2, h: 3.8, d: 3.8, rotY: 0.28, leanX: 0.08, leanZ: -0.14, variant: 0 },
    { id: 'C2', x: 14.8, z: -56, w: 4.6, h: 3.9, d: 4.2, rotY: -0.22, leanX: -0.06, leanZ: 0.12, variant: 1 },
    { id: 'C3', x: 20.5, z: -62, w: 4.8, h: 4.0, d: 4.4, rotY: 0.14, leanX: 0.04, leanZ: -0.08, variant: 0 },
    { id: 'C4', x: 12.5, z: -76, w: 5.8, h: 4.8, d: 5.0, rotY: -0.18, leanX: 0.0, leanZ: 0.06, variant: 1 },
    { id: 'C5', x: 25.0, z: -82, w: 6.2, h: 5.0, d: 5.4, rotY: 0.10, leanX: 0.0, leanZ: -0.04, variant: 0 },
    { id: 'C6', x: 35.5, z: -52, w: 5.0, h: 4.6, d: 4.6, rotY: -0.14, leanX: 0.05, leanZ: 0.09, variant: 1 },
    { id: 'C7', x: 39.5, z: -68, w: 5.6, h: 5.2, d: 5.0, rotY: 0.20, leanX: 0.0, leanZ: -0.05, variant: 0 },
    // 04 About & 03 Games Left Metropolis (A1-A9) — parted for Observatory & Arcade cosmic sky windows
    { id: 'A1', x: -17.5, z: -22, w: 4.4, h: 2.2, d: 4.2, rotY: 0.18, leanX: 0.05, leanZ: -0.11, variant: 0 },
    { id: 'A2', x: -24.8, z: -30, w: 5.0, h: 2.6, d: 4.8, rotY: -0.12, leanX: -0.03, leanZ: -0.12, variant: 1 },
    { id: 'A3', x: -25.4, z: -18.5, w: 4.8, h: 12.6, d: 4.6, rotY: 0.22, leanX: 0.04, leanZ: 0.08, variant: 0 },
    { id: 'A4', x: -43.5, z: -38, w: 6.4, h: 17.8, d: 5.8, rotY: -0.16, leanX: 0.02, leanZ: -0.06, variant: 1 },
    { id: 'A5', x: -27.5, z: -46, w: 5.8, h: 2.8, d: 5.4, rotY: 0.09, leanX: -0.02, leanZ: 0.05, variant: 0 },
    { id: 'A6', x: -53.5, z: -54, w: 7.4, h: 16.5, d: 6.6, rotY: -0.08, leanX: 0.0, leanZ: -0.04, variant: 1 },
    { id: 'A7', x: -17.0, z: -56, w: 6.4, h: 3.8, d: 5.8, rotY: 0.14, leanX: 0.0, leanZ: -0.05, variant: 0 },
    { id: 'A8', x: -33.0, z: -68, w: 7.8, h: 4.4, d: 6.8, rotY: -0.11, leanX: 0.0, leanZ: 0.03, variant: 1 },
    { id: 'A9', x: -54.0, z: -42, w: 6.8, h: 18.5, d: 6.2, rotY: 0.20, leanX: 0.03, leanZ: 0.06, variant: 0 },
    // 05 Contact Far-Right Metropolis (K1-K5)
    { id: 'K1', x: 44.5, z: -24, w: 5.2, h: 14.8, d: 4.8, rotY: -0.14, leanX: 0.04, leanZ: 0.11, variant: 1 },
    { id: 'K2', x: 51.0, z: -34, w: 6.0, h: 18.2, d: 5.4, rotY: 0.12, leanX: -0.03, leanZ: 0.09, variant: 0 },
    { id: 'K3', x: 58.0, z: -48, w: 7.2, h: 21.5, d: 6.4, rotY: -0.10, leanX: 0.0, leanZ: 0.06, variant: 1 },
    { id: 'K4', x: 64.5, z: -64, w: 7.8, h: 23.0, d: 7.0, rotY: 0.16, leanX: 0.0, leanZ: 0.04, variant: 0 },
    { id: 'K5', x: 58.0, z: -78, w: 7.4, h: 7.2, d: 6.6, rotY: -0.12, leanX: 0.0, leanZ: 0.0, variant: 1 },
    // Far Deep Horizon Skyline (F1-F6)
    { id: 'F1', x: -24.0, z: -92, w: 9.5, h: 5.5, d: 8.2, rotY: 0.10, leanX: 0, leanZ: 0, variant: 1 },
    { id: 'F2', x: -6.0, z: -98, w: 9.0, h: 8.5, d: 7.8, rotY: -0.08, leanX: 0, leanZ: 0, variant: 0 },
    { id: 'F3', x: 12.0, z: -104, w: 8.4, h: 6.5, d: 7.4, rotY: 0.14, leanX: 0, leanZ: 0, variant: 1 },
    { id: 'F4', x: 66.0, z: -94, w: 9.6, h: 8.5, d: 8.2, rotY: -0.12, leanX: 0, leanZ: 0, variant: 0 },
    { id: 'F5', x: 80.0, z: -86, w: 9.2, h: 22.0, d: 8.0, rotY: 0.15, leanX: 0, leanZ: 0, variant: 1 },
    { id: 'F6', x: -46.0, z: -96, w: 10.2, h: 5.8, d: 8.6, rotY: -0.06, leanX: 0, leanZ: 0, variant: 0 },
  ];

  const facadeGeomsA: THREE.BufferGeometry[] = [];
  const facadeGeomsB: THREE.BufferGeometry[] = [];
  const concreteParts: THREE.BufferGeometry[] = [];
  const steelParts: THREE.BufferGeometry[] = [];

  const nearOrMidIds = new Set([
    'L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7',
    'R1', 'R2', 'R3', 'R4', 'R7',
    'A1', 'A2', 'A3', 'A4',
    'K1', 'K2',
  ]);
  const waterTowerIds = new Set(['L2', 'L6', 'R2', 'A3', 'K1']);
  const mastIds = new Set(['L2', 'L7', 'R2', 'K3', 'A4', 'K2']);

  const dummyMat = new THREE.Matrix4();
  const basePivot = new THREE.Matrix4();
  const rotMat = new THREE.Matrix4();
  const euler = new THREE.Euler();
  const localMat = new THREE.Matrix4();

  const towerTransforms = new Map<string, { spec: TowerSpec; worldMat: THREE.Matrix4 }>();
  const wallIvyAnchors: { pos: THREE.Vector3; rotY: number; sx: number; sy: number }[] = [];
  const bannerAnchors: { pos: THREE.Vector3; rotY: number; sx: number; sy: number }[] = [];

  for (let ti = 0; ti < towers.length; ti++) {
    const t = towers[ti];
    const targetGeoms = t.variant === 0 ? facadeGeomsA : facadeGeomsB;
    const rng = seededRng(700 + ti * 37);

    // Transform anchored at water depth y = -0.45 so tilted towers never expose bottom gap
    euler.set(t.leanX, t.rotY, t.leanZ, 'YXZ');
    rotMat.makeRotationFromEuler(euler);
    basePivot.makeTranslation(t.x, -0.45, t.z);
    const towerMat = new THREE.Matrix4().multiplyMatrices(basePivot, rotMat);
    towerTransforms.set(t.id, { spec: t, worldMat: towerMat });

    const shaftH = t.h + 0.45;

    // 1. Main tower shaft (level roof + world-scaled window grid so rooftop mounts stay grounded)
    const shaft = buildBoxWithWorldUvs(t.w, shaftH, t.d, 14.0, 18.0, true, 0, 0);
    localMat.makeTranslation(0, shaftH * 0.5, 0);
    shaft.applyMatrix4(dummyMat.multiplyMatrices(towerMat, localMat));
    targetGeoms.push(shaft);

    // 2. Stepped lower concrete/glazing podium collar
    const podH = Math.min(3.4, shaftH * 0.28);
    const podium = buildBoxWithWorldUvs(t.w * 1.12, podH, t.d * 1.12, 14.0, 18.0, true, 0, 0);
    localMat.makeTranslation(0, podH * 0.5, 0);
    podium.applyMatrix4(dummyMat.multiplyMatrices(towerMat, localMat));
    targetGeoms.push(podium);

    // 3. Recessed upper mechanical penthouse core sunk cleanly into shaftH
    const pentW = t.w * 0.52;
    const pentD = t.d * 0.50;
    const pentH = 1.2 + rng() * 1.1;
    const pent = buildBoxWithWorldUvs(pentW, pentH, pentD, 14.0, 18.0, true, 0, 0);
    localMat.makeTranslation(
      (rng() - 0.5) * t.w * 0.16,
      shaftH - 0.45 + pentH * 0.5,
      (rng() - 0.5) * t.d * 0.16,
    );
    pent.applyMatrix4(dummyMat.multiplyMatrices(towerMat, localMat));
    targetGeoms.push(pent);

    // 4. Stepped upper facade setbacks, cornices, pilasters, grounded parapets/HVAC, rebar & AC units
    if (nearOrMidIds.has(t.id)) {
      const setbackCount = rng() < 0.45 ? 1 : 2;
      for (let sb = 0; sb < setbackCount; sb++) {
        const sbW = t.w * (0.48 + rng() * 0.28);
        const sbD = t.d * (0.46 + rng() * 0.28);
        const sbH = 0.75 + rng() * 1.15;
        const setback = buildBoxWithWorldUvs(sbW, sbH, sbD, 14.0, 18.0, true, 0, 0);
        const offX = (rng() - 0.5) * (t.w - sbW) * 0.85;
        const offZ = (rng() - 0.5) * (t.d - sbD) * 0.85;
        localMat.makeTranslation(offX, shaftH - 0.5 + sbH * 0.5, offZ);
        setback.applyMatrix4(dummyMat.multiplyMatrices(towerMat, localMat));
        targetGeoms.push(setback);
      }

      const floorStep = 4.4;
      for (let fy = 3.2; fy < shaftH - 1.0; fy += floorStep) {
        const ledge = new THREE.BoxGeometry(t.w + 0.28, 0.16, t.d + 0.28);
        localMat.makeTranslation(0, fy, 0);
        ledge.applyMatrix4(dummyMat.multiplyMatrices(towerMat, localMat));
        concreteParts.push(ledge);
      }

      // Corner & intermediate vertical stone brise-soleil pilasters for dense architectural relief
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const pil = new THREE.BoxGeometry(0.32, shaftH * 0.92, 0.32);
          localMat.makeTranslation(sx * (t.w * 0.5 + 0.04), shaftH * 0.46, sz * (t.d * 0.5 + 0.04));
          pil.applyMatrix4(dummyMat.multiplyMatrices(towerMat, localMat));
          concreteParts.push(pil);
        }
        const midFinZ = new THREE.BoxGeometry(0.18, shaftH * 0.88, 0.22);
        localMat.makeTranslation(sx * (t.w * 0.5 + 0.03), shaftH * 0.44, 0);
        midFinZ.applyMatrix4(dummyMat.multiplyMatrices(towerMat, localMat));
        concreteParts.push(midFinZ);
      }

      // Cantilevered 3D concrete balconies + rusted iron guardrails + anchored wall ivy & banners
      const streetFaceX = t.x < 10 ? 1 : -1;
      for (let by = 2.8; by < shaftH - 1.15; by += 2.6) {
        if (rng() < 0.22) continue;
        const balW = 0.62;
        const balD = Math.min(2.2, t.d * 0.46);
        const bzOff = (rng() - 0.5) * (t.d - balD) * 0.65;
        const slab = new THREE.BoxGeometry(balW, 0.14, balD);
        localMat.makeTranslation(streetFaceX * (t.w * 0.5 + balW * 0.45), by, bzOff);
        slab.applyMatrix4(dummyMat.multiplyMatrices(towerMat, localMat));
        concreteParts.push(slab);

        const rail = new THREE.BoxGeometry(0.05, 0.58, balD * 0.94);
        localMat.makeTranslation(streetFaceX * (t.w * 0.5 + balW * 0.86), by + 0.34, bzOff);
        rail.applyMatrix4(dummyMat.multiplyMatrices(towerMat, localMat));
        steelParts.push(rail);

        const ivyLocal = new THREE.Vector3(
          streetFaceX * (t.w * 0.5 + balW * 0.84),
          by + 0.04,
          bzOff + (rng() - 0.5) * balD * 0.4,
        ).applyMatrix4(towerMat);
        wallIvyAnchors.push({
          pos: ivyLocal,
          rotY: t.rotY + (streetFaceX > 0 ? Math.PI * 0.5 : -Math.PI * 0.5),
          sx: 0.92 + rng() * 0.48,
          sy: 0.85 + rng() * 0.55,
        });

        if (rng() < 0.42) {
          const banLocal = new THREE.Vector3(
            streetFaceX * (t.w * 0.5 + balW * 0.88),
            by + 0.02,
            bzOff - balD * 0.28,
          ).applyMatrix4(towerMat);
          bannerAnchors.push({
            pos: banLocal,
            rotY: t.rotY + (streetFaceX > 0 ? Math.PI * 0.5 : -Math.PI * 0.5),
            sx: 0.85 + rng() * 0.45,
            sy: 0.82 + rng() * 0.50,
          });
        }
      }

      // Broken concrete parapet teeth sunk squarely into roof slab
      for (let p = 0; p < 5; p++) {
        if (rng() < 0.35) continue;
        const pW = 0.65 + rng() * 0.7;
        const pH = 0.42 + rng() * 0.48;
        const tooth = new THREE.BoxGeometry(pW, pH, 0.24);
        localMat.makeTranslation((p - 2) * (t.w * 0.22), shaftH - 0.35 + pH * 0.5, t.d * 0.44);
        tooth.applyMatrix4(dummyMat.multiplyMatrices(towerMat, localMat));
        concreteParts.push(tooth);
      }

      // Corrugated HVAC units sunk squarely into roof slab
      for (let u = 0; u < 2; u++) {
        const hv = new THREE.BoxGeometry(0.95 + rng() * 0.5, 0.68, 0.78);
        localMat.makeTranslation((u - 0.5) * t.w * 0.34, shaftH - 0.35 + 0.34, -t.d * 0.24);
        hv.applyMatrix4(dummyMat.multiplyMatrices(towerMat, localMat));
        concreteParts.push(hv);
      }

      // Jagged exposed bent rebar bundles jutting from upper floors
      for (let rb = 0; rb < 10; rb++) {
        const barLen = 0.7 + rng() * 0.9;
        const bar = new THREE.CylinderGeometry(0.022, 0.024, barLen, 5);
        bar.rotateZ(0.4 + (rng() - 0.5) * 0.7);
        bar.rotateY(rng() * Math.PI);
        const side = rb % 2 === 0 ? 1 : -1;
        localMat.makeTranslation(
          side * (t.w * 0.48) + (rng() - 0.5) * 0.4,
          shaftH - 0.45 - rng() * 1.4,
          (rng() - 0.5) * t.d * 0.72,
        );
        bar.applyMatrix4(dummyMat.multiplyMatrices(towerMat, localMat));
        steelParts.push(bar);
      }

      // Wall-mounted AC condenser boxes embedded halfway into facade walls (bounded strictly below roof)
      const faceSide = t.x < 10 ? 1 : -1;
      for (let ac = 0; ac < 4; ac++) {
        const acY = 2.2 + ac * 2.1 + rng() * 0.5;
        if (acY > shaftH - 0.85) break;
        const box = new THREE.BoxGeometry(0.26, 0.34, 0.42);
        localMat.makeTranslation(
          faceSide * (t.w * 0.5 + 0.04),
          acY,
          (rng() - 0.5) * t.d * 0.62,
        );
        box.applyMatrix4(dummyMat.multiplyMatrices(towerMat, localMat));
        steelParts.push(box);
      }
    }

    // Podium-cornice & lower-wall cascading ivy curtains on ALL 43 ruined towers
    const podIvyCount = nearOrMidIds.has(t.id) ? 8 : 4;
    for (let pi = 0; pi < podIvyCount; pi++) {
      const faceIdx = pi % 4;
      const along = (rng() - 0.5) * 0.76;
      const iy = Math.min(shaftH - 0.25, podH + 0.02 + (pi >= 4 ? rng() * Math.min(4.2, shaftH * 0.45) : 0));
      let lx = 0;
      let lz = 0;
      let fRot = 0;
      const expand = pi < 4 ? 1.13 : 1.01;
      if (faceIdx === 0) {
        lx = along * t.w;
        lz = t.d * 0.5 * expand;
        fRot = 0;
      } else if (faceIdx === 1) {
        lx = t.w * 0.5 * expand;
        lz = along * t.d;
        fRot = Math.PI * 0.5;
      } else if (faceIdx === 2) {
        lx = -t.w * 0.5 * expand;
        lz = along * t.d;
        fRot = -Math.PI * 0.5;
      } else {
        lx = along * t.w;
        lz = -t.d * 0.5 * expand;
        fRot = Math.PI;
      }
      const wPt = new THREE.Vector3(lx, iy, lz).applyMatrix4(towerMat);
      wallIvyAnchors.push({
        pos: wPt,
        rotY: t.rotY + fRot,
        sx: 0.95 + rng() * 0.55,
        sy: 0.88 + rng() * 0.62,
      });
    }

    // Cylindrical rooftop water towers on 4 steel stilts sunk into roof
    if (waterTowerIds.has(t.id)) {
      const wx = -t.w * 0.22;
      const wz = t.d * 0.18;
      const wy = shaftH - 0.35;
      for (const sx of [-0.42, 0.42]) {
        for (const sz of [-0.42, 0.42]) {
          const leg = new THREE.CylinderGeometry(0.04, 0.05, 1.15, 6);
          localMat.makeTranslation(wx + sx, wy + 0.55, wz + sz);
          leg.applyMatrix4(dummyMat.multiplyMatrices(towerMat, localMat));
          steelParts.push(leg);
        }
      }
      const tank = new THREE.CylinderGeometry(0.64, 0.66, 1.35, 12);
      localMat.makeTranslation(wx, wy + 1.75, wz);
      tank.applyMatrix4(dummyMat.multiplyMatrices(towerMat, localMat));
      steelParts.push(tank);
      const cone = new THREE.ConeGeometry(0.70, 0.42, 12);
      localMat.makeTranslation(wx, wy + 2.62, wz);
      cone.applyMatrix4(dummyMat.multiplyMatrices(towerMat, localMat));
      steelParts.push(cone);
    }

    // Rooftop lattice telecom/radio masts sunk into roof
    if (mastIds.has(t.id)) {
      const mx = t.w * 0.18;
      const mz = -t.d * 0.14;
      const mh = 3.2 + (ti % 3) * 0.7;
      const pole = new THREE.CylinderGeometry(0.035, 0.08, mh, 6);
      localMat.makeTranslation(mx, shaftH - 0.35 + mh * 0.5, mz);
      pole.applyMatrix4(dummyMat.multiplyMatrices(towerMat, localMat));
      steelParts.push(pole);

      const bar = new THREE.BoxGeometry(0.95, 0.05, 0.05);
      localMat.makeTranslation(mx, shaftH - 0.35 + mh * 0.82, mz);
      bar.applyMatrix4(dummyMat.multiplyMatrices(towerMat, localMat));
      steelParts.push(bar);
    }
  }

  // Fractured tilting rooftop tower crane jib atop L6 [-11.8, 16.2, -32] sunk into roof
  const l6Transform = towerTransforms.get('L6');
  if (l6Transform) {
    const craneBase = new THREE.Matrix4().makeTranslation(-0.6, l6Transform.spec.h + 0.45 - 0.35, 0.4);
    const craneWorld = new THREE.Matrix4().multiplyMatrices(l6Transform.worldMat, craneBase);

    const mast = new THREE.BoxGeometry(0.44, 3.6, 0.44);
    mast.translate(0, 1.8, 0);
    mast.applyMatrix4(craneWorld);
    steelParts.push(mast);

    const jibRot = new THREE.Matrix4().makeTranslation(0, 3.3, 0).multiply(
      new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.14, 0.42, -0.22)),
    );
    const jibMat = new THREE.Matrix4().multiplyMatrices(craneWorld, jibRot);

    const boom = new THREE.BoxGeometry(6.8, 0.34, 0.36);
    boom.translate(2.2, 0, 0);
    boom.applyMatrix4(jibMat);
    steelParts.push(boom);

    const counter = new THREE.BoxGeometry(1.1, 0.62, 0.56);
    counter.translate(-1.35, -0.05, 0);
    counter.applyMatrix4(jibMat);
    steelParts.push(counter);

    const guy = new THREE.CylinderGeometry(0.025, 0.025, 4.6, 5);
    guy.rotateZ(1.16);
    guy.translate(2.1, 0.82, 0);
    guy.applyMatrix4(jibMat);
    steelParts.push(guy);
  }

  // Submerged concrete Jersey barriers along flooded avenue flanks (20)
  const barrierSpecs: readonly [number, number, number][] = [
    [-3.3, -4.6, 0.42],
    [-4.9, -7.4, -0.26],
    [-5.8, -11.6, 0.34],
    [-6.9, -15.4, -0.22],
    [5.6, -4.1, -0.38],
    [6.8, -8.4, 0.28],
    [7.9, -12.8, -0.31],
    [8.2, -5.8, 0.24],
    [-9.6, -7.8, 0.52],
    [-14.2, -6.2, -0.32],
    [-16.4, -10.4, 0.38],
    [-24.2, -6.2, 0.29],
    [-17.4, -5.4, -0.36],
    [16.8, -6.5, 0.35],
    [18.2, -9.8, -0.25],
    [24.5, -9.8, -0.28],
    [26.2, -6.8, 0.32],
    [34.8, -8.4, -0.34],
    [35.6, -12.6, 0.26],
    [11.4, -15.6, -0.42],
  ];
  for (const [bx, bz, bry] of barrierSpecs) {
    const jb = buildJerseyBarrierGeometry();
    jb.rotateY(bry);
    jb.rotateZ((bry > 0 ? 1 : -1) * 0.06);
    jb.translate(bx, 0.14, bz);
    concreteParts.push(jb);
    wallIvyAnchors.push({
      pos: new THREE.Vector3(bx, 0.72, bz),
      rotY: bry + Math.PI * 0.5,
      sx: 0.78,
      sy: 0.52,
    });
  }

  // 12 tilted weathered concrete utility & streetlamp poles strictly outside planet & observatory sightlines
  const poleSpecs: readonly [number, number, number, number, number][] = [
    [-5.2, -11.0, 4.3, 0.07, -0.08],
    [-8.4, -17.0, 4.6, -0.05, 0.07],
    [-19.5, -16.5, 4.6, -0.05, 0.07],
    [18.5, -10.5, 4.3, 0.05, 0.07],
    [23.5, -15.5, 4.6, -0.06, -0.05],
    [36.5, -14.0, 4.8, -0.07, 0.06],
    [-4.6, -4.8, 3.9, 0.06, 0.08],
    [6.6, -6.4, 4.1, -0.05, -0.07],
    [-25.2, -8.8, 4.4, 0.06, 0.06],
    [-15.6, -4.4, 4.1, -0.06, -0.05],
    [25.6, -7.8, 4.3, 0.05, -0.06],
    [35.8, -7.2, 4.4, -0.05, 0.07],
  ];
  const poleTops: THREE.Vector3[] = [];
  for (let i = 0; i < poleSpecs.length; i++) {
    const [px, pz, ph, tiltX, tiltZ] = poleSpecs[i];
    const poleMat = new THREE.Matrix4()
      .makeTranslation(px, -0.3, pz)
      .multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(tiltX, i * 0.45, tiltZ)));

    const shaft = new THREE.CylinderGeometry(0.065, 0.115, ph + 0.3, 7);
    shaft.translate(0, (ph + 0.3) * 0.5, 0);
    shaft.applyMatrix4(poleMat);
    concreteParts.push(shaft);

    const crossArm = new THREE.BoxGeometry(0.86, 0.06, 0.07);
    crossArm.translate(0, ph + 0.05, 0);
    crossArm.applyMatrix4(poleMat);
    steelParts.push(crossArm);

    const lampArm = new THREE.BoxGeometry(0.75, 0.04, 0.04);
    lampArm.rotateZ(0.24);
    lampArm.translate(px < 4 ? 0.36 : -0.36, ph + 0.15, 0);
    lampArm.applyMatrix4(poleMat);
    steelParts.push(lampArm);

    const lampHead = new THREE.BoxGeometry(0.24, 0.08, 0.14);
    lampHead.translate(px < 4 ? 0.72 : -0.72, ph + 0.24, 0);
    lampHead.applyMatrix4(poleMat);
    steelParts.push(lampHead);

    const topPt = new THREE.Vector3(0, ph + 0.05, 0).applyMatrix4(poleMat);
    poleTops.push(topPt);

    // Tattered street banner hanging from utility pole cross-arm
    bannerAnchors.push({
      pos: new THREE.Vector3(px < 4 ? 0.28 : -0.28, ph - 0.12, 0).applyMatrix4(poleMat),
      rotY: i * 0.45,
      sx: 0.76,
      sy: 0.78,
    });
  }

  // 14 outer flanking overhead sagging power lines (strictly clear of Hero Betta, Planet & landmarks)
  const wireLinks: readonly [THREE.Vector3, THREE.Vector3, number][] = [
    [poleTops[0], poleTops[1], 0.55],
    [
      poleTops[0].clone().add(new THREE.Vector3(0.2, -0.25, 0)),
      poleTops[1].clone().add(new THREE.Vector3(0.2, -0.25, 0)),
      0.65,
    ],
    [poleTops[6], poleTops[0], 0.48],
    [poleTops[1], new THREE.Vector3(-8.0, 5.4, -20.5), 0.65],
    [poleTops[8], poleTops[2], 0.58],
    [poleTops[9], poleTops[8], 0.64],
    [poleTops[2], new THREE.Vector3(-25.4, 5.8, -18.0), 0.72],
    [poleTops[7], new THREE.Vector3(7.2, 4.4, -14.8), 0.52],
    [poleTops[3], poleTops[4], 0.52],
    [
      poleTops[3].clone().add(new THREE.Vector3(-0.2, -0.25, 0)),
      poleTops[4].clone().add(new THREE.Vector3(-0.2, -0.25, 0)),
      0.62,
    ],
    [poleTops[4], new THREE.Vector3(23.2, 6.4, -21.0), 0.68],
    [poleTops[10], poleTops[4], 0.58],
    [poleTops[11], poleTops[5], 0.54],
    [poleTops[5], new THREE.Vector3(44.5, 6.8, -24.0), 0.78],
  ];
  for (const [p0, p1, sag] of wireLinks) {
    steelParts.push(buildCatenaryTubeGeometry(p0, p1, sag, 0.014, 14));
  }

  // --- Section 2: Monumental Continuous High Overhead Sky-Gantry / Megastructure Arch ---
  const gantryCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-24, 10.6, -36),
    new THREE.Vector3(-10, 14.8, -42),
    new THREE.Vector3(4, 18.6, -48),
    new THREE.Vector3(18, 19.4, -51),
    new THREE.Vector3(32, 17.8, -48),
    new THREE.Vector3(46, 13.6, -42),
    new THREE.Vector3(58, 9.0, -36),
  ]);

  const gantryConcreteParts: THREE.BufferGeometry[] = [];
  const gantrySteelParts: THREE.BufferGeometry[] = [];
  const beaconPositions: THREE.Vector3[] = [];

  const upRef = new THREE.Vector3(0, 1, 0);
  const segCount = 34;
  const gMat = new THREE.Matrix4();

  for (let i = 0; i < segCount; i++) {
    const t0 = i / segCount;
    const t1 = (i + 1) / segCount;
    const tm = (t0 + t1) * 0.5;

    const p0 = gantryCurve.getPoint(t0);
    const p1 = gantryCurve.getPoint(t1);
    const pm = gantryCurve.getPoint(tm);
    const dir = new THREE.Vector3().subVectors(p1, p0);
    const len = dir.length();
    dir.normalize();

    const side = new THREE.Vector3().crossVectors(upRef, dir).normalize();
    const normalUp = new THREE.Vector3().crossVectors(dir, side).normalize();
    const basis = new THREE.Matrix4().makeBasis(dir, normalUp, side);

    // Twin outer concrete box-girders separated radially by ±1.2m
    for (const s of [-1.2, 1.2]) {
      const girder = buildBoxWithWorldUvs(len + 0.15, 0.95, 0.72, 10, 10, false);
      const posCenter = pm.clone().addScaledVector(side, s);
      gMat.copy(basis).setPosition(posCenter);
      girder.applyMatrix4(gMat);
      gantryConcreteParts.push(girder);

      const rail = new THREE.BoxGeometry(len + 0.1, 0.28, 0.16);
      const railPos = posCenter.clone().addScaledVector(normalUp, 0.62);
      gMat.copy(basis).setPosition(railPos);
      rail.applyMatrix4(gMat);
      gantryConcreteParts.push(rail);
    }

    // Transverse steel deck ribs & diagonal X-truss cross-bracing
    const rib = new THREE.BoxGeometry(0.28, 0.46, 2.55);
    gMat.copy(basis).setPosition(pm.clone().addScaledVector(normalUp, -0.15));
    rib.applyMatrix4(gMat);
    gantrySteelParts.push(rib);

    for (const diagSign of [-1, 1]) {
      const brace = new THREE.BoxGeometry(Math.hypot(len * 0.92, 2.1), 0.12, 0.12);
      brace.rotateY(diagSign * 0.68);
      gMat.copy(basis).setPosition(pm.clone().addScaledVector(normalUp, -0.32));
      brace.applyMatrix4(gMat);
      gantrySteelParts.push(brace);
    }

    if (i % 4 === 2) {
      beaconPositions.push(pm.clone().addScaledVector(normalUp, -0.58));
    }
    if (i % 2 === 1) {
      wallIvyAnchors.push({
        pos: pm.clone().addScaledVector(side, i % 4 === 1 ? -1.25 : 1.25).addScaledVector(normalUp, -0.35),
        rotY: Math.atan2(dir.x, dir.z),
        sx: 1.35,
        sy: 1.45,
      });
    }
    if (i % 5 === 2) {
      bannerAnchors.push({
        pos: pm.clone().addScaledVector(side, i % 2 === 0 ? 1.28 : -1.28).addScaledVector(normalUp, -0.42),
        rotY: Math.atan2(dir.x, dir.z) + Math.PI * 0.5,
        sx: 1.45,
        sy: 1.65,
      });
    }
  }

  // --- Section 2B: Road-Shoulder Mossy Earth Mounds, Fallen Logs, Stones & Ultra-Fine 6-Species Flora ---
  const naturalGroundParts: THREE.BufferGeometry[] = [];
  const driftwoodParts: THREE.BufferGeometry[] = [];
  const natureRng = seededRng(20261124);

  const hummockAnchors: { x: number; y: number; z: number; rx: number; rz: number }[] = [];
  const stoneAnchors: { x: number; y: number; z: number; spread: number }[] = [];

  // Outer-sidewalk & building-skirt mossy soil mounds (automatically kept clear of main & cross carriageways)
  const hummockSpecs: readonly [number, number, number, number, number][] = [
    [-3.9, 3.6, 1.55, 0.11, 1.30],
    [-4.3, 0.8, 1.65, 0.13, 1.35],
    [-4.8, -1.6, 1.75, 0.16, 1.40],
    [-5.2, -9.8, 1.65, 0.18, 1.35],
    [-4.8, -12.8, 1.85, 0.22, 1.45],
    [-5.8, -16.8, 2.15, 0.28, 1.70],
    [-4.8, -21.0, 2.20, 0.34, 1.75],
    [-8.2, -23.5, 2.50, 0.38, 1.90],
    [4.4, 3.2, 1.55, 0.10, 1.30],
    [4.8, 0.4, 1.65, 0.13, 1.35],
    [5.2, -1.6, 1.65, 0.14, 1.35],
    [6.4, -10.4, 1.75, 0.20, 1.45],
    [7.8, -13.2, 2.00, 0.24, 1.60],
    [7.2, -16.2, 1.85, 0.26, 1.50],
    [10.2, -18.0, 2.15, 0.32, 1.70],
    [14.2, -21.5, 2.45, 0.36, 1.90],
    [18.8, -24.5, 2.65, 0.40, 2.00],
    // 02 Web station outer sidewalk shoulders
    [8.2, -1.8, 1.55, 0.13, 1.25],
    [15.2, -2.4, 1.65, 0.15, 1.35],
    [15.6, -10.8, 1.85, 0.20, 1.45],
    // 04 About observatory outer perimeter shoulders
    [-8.8, -0.4, 1.60, 0.12, 1.30],
    [-13.4, -0.6, 1.65, 0.14, 1.35],
    [-9.4, -8.2, 1.75, 0.18, 1.40],
    [-14.4, -8.8, 1.85, 0.22, 1.45],
    [-15.8, -17.5, 2.10, 0.30, 1.65],
    [-19.5, -23.5, 2.45, 0.38, 1.90],
    // 03 Games sunken arcade outer shoulders
    [-23.2, -11.4, 1.75, 0.14, 1.40],
    [-18.4, -12.0, 1.85, 0.16, 1.45],
    [-21.4, -12.4, 1.90, 0.18, 1.50],
    // 05 Contact portal outer terraces
    [26.8, -13.4, 1.85, 0.16, 1.45],
    [34.4, -13.2, 1.90, 0.18, 1.50],
    [29.2, -14.0, 1.95, 0.18, 1.50],
    [33.8, -4.6, 1.75, 0.14, 1.40],
    // 04 About rear-right midground & 02 Web distant center-left horizon shoulders
    [-10.2, -13.2, 2.05, 0.22, 1.65],
    [-13.5, -14.8, 2.15, 0.24, 1.70],
    [-16.2, -13.6, 2.00, 0.22, 1.60],
    [-11.8, -17.4, 2.30, 0.28, 1.80],
    [8.8, -20.5, 2.35, 0.28, 1.80],
    [11.5, -22.5, 2.45, 0.30, 1.85],
    [14.2, -24.5, 2.50, 0.32, 1.90],
    [10.2, -26.8, 2.55, 0.32, 1.95],
  ];

  for (const [hx, hz, rx, h, rz] of hummockSpecs) {
    if (isOnRoadCarriageway(hx, hz, 0.38)) continue;
    const mound = buildRubbleShoalGeometry();
    mound.scale(rx, h, rz);
    mound.rotateY(natureRng() * Math.PI);
    mound.translate(hx, -0.02, hz);
    naturalGroundParts.push(mound);
    hummockAnchors.push({ x: hx, y: Math.max(0.008, h * 0.48), z: hz, rx, rz });
    stoneAnchors.push({ x: hx, y: Math.max(0.008, h * 0.35), z: hz, spread: Math.max(rx, rz) * 0.85 });
  }

  // Eroded broken sidewalk/ruin concrete slabs peeking through outer sidewalk soil (clear of road carriageway)
  const buriedSlabSpecs: readonly [number, number, number, number, number][] = [
    [-3.7, 1.6, 1.15, 0.92, 0.048],
    [-4.1, -1.8, 1.30, 1.02, 0.062],
    [4.1, 1.1, 1.10, 0.88, 0.048],
    [4.8, -1.4, 1.35, 1.08, 0.064],
    [-4.9, -9.8, 1.35, 1.05, 0.068],
    [6.4, -10.8, 1.40, 1.10, 0.070],
    [-2.4, -13.4, 1.35, 1.05, 0.068],
    [7.2, -14.8, 1.55, 1.20, 0.075],
    [8.8, -1.9, 1.30, 1.05, 0.062],
    [14.8, -2.5, 1.35, 1.08, 0.068],
    [14.8, -10.4, 1.25, 1.00, 0.062],
    [-8.6, -0.5, 1.40, 1.10, 0.068],
    [-12.8, -0.8, 1.25, 1.00, 0.062],
    [-13.8, -8.2, 1.35, 1.08, 0.068],
    [27.2, -13.2, 1.45, 1.15, 0.068],
  ];
  for (const [sx, sz, sw, sd, topH] of buriedSlabSpecs) {
    if (isOnRoadCarriageway(sx, sz, 0.30)) continue;
    const slabH = 0.12;
    const sunkenH = Math.max(0.024, topH - 0.015);
    const slab = buildBeveledCurbGeometry(sw, slabH, sd);
    slab.rotateY(natureRng() * Math.PI);
    slab.rotateX((natureRng() - 0.5) * 0.16);
    slab.rotateZ((natureRng() - 0.5) * 0.16);
    slab.translate(sx, sunkenH - slabH * 0.5, sz);
    naturalGroundParts.push(slab);
    stoneAnchors.push({ x: sx, y: Math.max(0.008, sunkenH * 0.45), z: sz, spread: Math.max(sw, sd) * 0.78 });
  }

  // 14 moss-encrusted fallen broken concrete columns half-buried along midground banks with bent rebar
  const fallenBeamSpecs: readonly [number, number, number, number, number][] = [
    [-4.2, -12.6, 2.6, 0.58, 0.22],
    [-6.5, -19.2, 3.4, -0.35, 0.30],
    [8.2, -13.4, 2.8, -0.68, 0.24],
    [14.2, -19.8, 3.6, 0.42, 0.32],
    [-14.8, -14.8, 3.0, 0.85, 0.26],
    [22.0, -21.0, 3.5, -0.52, 0.34],
    [-5.4, -6.2, 2.2, 0.72, 0.18],
    [6.9, -5.8, 2.3, -0.62, 0.20],
    [16.8, -8.4, 2.6, 0.48, 0.22],
    [-15.2, -7.2, 2.5, -0.54, 0.21],
    [-24.8, -9.8, 2.7, 0.64, 0.24],
    [-16.8, -12.6, 2.8, -0.44, 0.25],
    [25.8, -12.4, 2.7, 0.52, 0.22],
    [35.2, -11.8, 2.9, -0.48, 0.24],
  ];
  for (const [bx, bz, blen, bry, tilt] of fallenBeamSpecs) {
    const colMat = new THREE.Matrix4()
      .makeTranslation(bx, 0.06, bz)
      .multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(tilt, bry, 0.10)));
    const beam = buildBeveledCurbGeometry(0.42, 0.42, blen);
    beam.applyMatrix4(colMat);
    naturalGroundParts.push(beam);

    for (let r = 0; r < 4; r++) {
      const rod = new THREE.CylinderGeometry(0.016, 0.018, 0.55 + natureRng() * 0.35, 5);
      rod.rotateX(Math.PI * 0.5 + (natureRng() - 0.5) * 0.45);
      rod.rotateZ((natureRng() - 0.5) * 0.4);
      rod.translate(((r % 2) - 0.5) * 0.18, (Math.floor(r / 2) - 0.5) * 0.18, blen * 0.5 + 0.22);
      rod.applyMatrix4(colMat);
      steelParts.push(rod);
    }
    stoneAnchors.push({ x: bx, y: 0.02, z: bz, spread: 1.25 });
  }

  // 16 twisted gnarled driftwood trunks, arching exposed roots & shattered stumps dipping into pools
  const driftwoodAnchors: { x: number; y: number; z: number }[] = [];
  const driftwoodDefs: readonly [number, number, number, number, number, number][] = [
    // Fallen trunks & stumps tucked strictly along outer sidewalks & road edges (never blocking asphalt lane)
    [-3.85, 2.45, 0.55, 1.65, 0.09, 0],
    [4.15, 2.55, -0.62, 1.55, 0.09, 0],
    [-9.6, -0.4, 0.42, 1.65, 0.10, 0],
    [11.0, -1.6, -0.48, 1.60, 0.10, 0],
    [-4.25, 0.65, 0.42, 1.85, 0.11, 0],
    [-3.95, -0.85, -0.65, 1.55, 0.09, 0],
    [-4.65, -9.45, 0.85, 1.95, 0.13, 1],
    [-5.15, -12.65, -0.35, 1.65, 0.10, 0],
    [4.55, -1.35, 0.72, 1.90, 0.12, 1],
    [6.15, -10.8, -0.82, 1.75, 0.11, 0],
    [6.95, -13.8, 0.62, 2.35, 0.14, 1],
    [15.4, -2.6, 0.45, 1.85, 0.12, 1],
    [-13.6, -0.8, 0.30, 1.75, 0.12, 1],
    [-22.6, -11.4, 0.45, 1.75, 0.11, 0],
    [-18.0, -12.2, -0.52, 1.80, 0.12, 1],
    [27.4, -13.2, 0.55, 1.85, 0.12, 0],
    [34.2, -13.4, -0.60, 1.75, 0.11, 0],
  ];

  for (let i = 0; i < driftwoodDefs.length; i++) {
    const [dx, dz, dry, len, rBase, isStump] = driftwoodDefs[i];
    if (isOnRoadCarriageway(dx, dz, 0.25)) continue;
    const dwMat = new THREE.Matrix4()
      .makeTranslation(dx, 0, dz)
      .multiply(new THREE.Matrix4().makeRotationY(dry));

    if (isStump) {
      // Shattered tree stump trunk climbing up + 3 arching root tendrils dipping down into water
      const stumpPts = [
        new THREE.Vector3(0, -0.08, 0),
        new THREE.Vector3(0.05, 0.16, 0.03),
        new THREE.Vector3(-0.04, 0.34, 0.08),
        new THREE.Vector3(0.08, 0.52, -0.04),
      ];
      const trunk = buildDriftwoodBranchGeometry(stumpPts, rBase * 1.15, rBase * 0.42, 6, 10);
      trunk.applyMatrix4(dwMat);
      driftwoodParts.push(trunk);

      for (let rt = 0; rt < 3; rt++) {
        const ang = rt * ((Math.PI * 2) / 3) + 0.4;
        const rootPts = [
          new THREE.Vector3(Math.cos(ang) * rBase * 0.4, 0.16, Math.sin(ang) * rBase * 0.4),
          new THREE.Vector3(Math.cos(ang) * 0.36, 0.10, Math.sin(ang) * 0.36),
          new THREE.Vector3(Math.cos(ang) * 0.72, -0.02, Math.sin(ang) * 0.72),
          new THREE.Vector3(Math.cos(ang + 0.2) * 0.98, -0.10, Math.sin(ang + 0.2) * 0.98),
        ];
        const root = buildDriftwoodBranchGeometry(rootPts, rBase * 0.55, 0.018, 5, 10);
        root.applyMatrix4(dwMat);
        driftwoodParts.push(root);
      }
    } else {
      // Sinuous half-submerged fallen driftwood log with 2 exposed arching side roots
      const mainPts = [
        new THREE.Vector3(0, -0.05, -len * 0.45),
        new THREE.Vector3(0.12, 0.09, -len * 0.15),
        new THREE.Vector3(-0.08, 0.13, len * 0.18),
        new THREE.Vector3(0.06, -0.04, len * 0.48),
      ];
      const mainLog = buildDriftwoodBranchGeometry(mainPts, rBase, rBase * 0.38, 6, 14);
      mainLog.applyMatrix4(dwMat);
      driftwoodParts.push(mainLog);

      for (let br = 0; br < 2; br++) {
        const sgn = br === 0 ? 1 : -1;
        const brPts = [
          new THREE.Vector3(0, 0.09, (br - 0.5) * len * 0.24),
          new THREE.Vector3(sgn * 0.28, 0.16, (br - 0.5) * len * 0.24 + 0.15),
          new THREE.Vector3(sgn * 0.56, -0.04, (br - 0.5) * len * 0.24 + 0.32),
        ];
        const twig = buildDriftwoodBranchGeometry(brPts, rBase * 0.48, 0.015, 5, 8);
        twig.applyMatrix4(dwMat);
        driftwoodParts.push(twig);
      }
    }
    driftwoodAnchors.push({ x: dx, y: 0.02, z: dz });
  }

  const groundReliefMesh = new THREE.Mesh(mergeGeometriesSimple(naturalGroundParts), mossyEarthMat);
  groundReliefMesh.name = 'Flooded_Natural_Ground';
  groundReliefMesh.castShadow = true;
  groundReliefMesh.receiveShadow = true;

  const driftwoodMesh = new THREE.Mesh(mergeGeometriesSimple(driftwoodParts), driftwoodMat);
  driftwoodMesh.name = 'Reclaimed_Driftwood_And_Roots';
  driftwoodMesh.castShadow = true;
  driftwoodMesh.receiveShadow = true;

  // --- Section 2C: 6 High-Density True-3D Volumetric Botanical Layers (6,080 instances) & Curb Stones ---
  const foliageUniforms = {
    uTime: { value: 0 },
    uRainMix: { value: 0 },
  };
  const sedgeGrassGeom = build3DGrassClumpGeometry();
  const weedGeom = build3DWeedRosetteGeometry();
  const fernFrondGeom = build3DFernFrondGeometry();
  const mossCushionGeom = build3DMossCushionGeometry();
  const silverPlumeGeom = build3DSusukiPlumeGeometry();
  const shrubGeom = build3DShrubGeometry();

  const sedgeGrassMat = buildOvergrownFoliageMaterial('grass', foliageUniforms);
  const weedMat = buildOvergrownFoliageMaterial('weed', foliageUniforms);
  const fernMat = buildOvergrownFoliageMaterial('fern', foliageUniforms);
  const mossMat = buildOvergrownFoliageMaterial('moss', foliageUniforms);
  const plumeMat = buildOvergrownFoliageMaterial('plume', foliageUniforms);
  const shrubMat = buildOvergrownFoliageMaterial('shrub', foliageUniforms);

  const GRASS_COUNT = 13800;
  const WEED_COUNT = 3400;
  const FERN_COUNT = 3600;
  const MOSS_COUNT = 5600;
  const PLUME_COUNT = 1840;
  const SHRUB_COUNT = 920;

  const grassInst = new THREE.InstancedMesh(sedgeGrassGeom, sedgeGrassMat, GRASS_COUNT);
  grassInst.name = 'Overgrown_Wild_Sedge_Grass';
  grassInst.receiveShadow = true;
  grassInst.frustumCulled = false;

  const weedInst = new THREE.InstancedMesh(weedGeom, weedMat, WEED_COUNT);
  weedInst.name = 'Overgrown_Crack_Weeds';
  weedInst.receiveShadow = true;
  weedInst.frustumCulled = false;

  const fernInst = new THREE.InstancedMesh(fernFrondGeom, fernMat, FERN_COUNT);
  fernInst.name = 'Overgrown_Woodland_Ferns';
  fernInst.castShadow = true;
  fernInst.receiveShadow = true;
  fernInst.frustumCulled = false;

  const mossInst = new THREE.InstancedMesh(mossCushionGeom, mossMat, MOSS_COUNT);
  mossInst.name = 'Overgrown_Velvet_Moss_Tufts';
  mossInst.receiveShadow = true;
  mossInst.frustumCulled = false;

  const plumeInst = new THREE.InstancedMesh(silverPlumeGeom, plumeMat, PLUME_COUNT);
  plumeInst.name = 'Overgrown_SilverGrass_Plumes';
  plumeInst.receiveShadow = true;
  plumeInst.frustumCulled = false;

  const shrubInst = new THREE.InstancedMesh(shrubGeom, shrubMat, SHRUB_COUNT);
  shrubInst.name = 'Overgrown_Roadside_Shrubs';
  shrubInst.castShadow = true;
  shrubInst.receiveShadow = true;
  shrubInst.frustumCulled = false;

  const extraPropAnchors: readonly { x: number; y: number; z: number }[] = [
    { x: -2.95, y: 0.0, z: -4.0 }, // Rusted STOP sign sidewalk base
    { x: -3.25, y: 0.0, z: -5.4 }, // Overgrown left barricade
    { x: 3.9, y: 0.0, z: -4.0 }, // Overgrown right barricade
    { x: -4.3, y: 0.0, z: -5.2 },
    { x: 4.8, y: 0.0, z: -4.6 },
    // Dedicated outer anchors beside every section landmark
    { x: 11.4, y: 0.0, z: -3.8 }, // 02 Web station left curb
    { x: 13.6, y: 0.0, z: -4.2 }, // 02 Web station right curb
    { x: -19.8, y: 0.0, z: -9.8 }, // 03 Games arcade cabs
    { x: -21.2, y: 0.0, z: -8.9 }, // 03 Games left cab pad
    { x: -10.6, y: 0.0, z: -5.2 }, // 04 About observatory ring
    { x: -9.0, y: 0.0, z: -3.8 }, // 04 About curb border
    { x: 28.4, y: 0.0, z: -10.8 }, // 05 Contact portal left pier
    { x: 33.4, y: 0.0, z: -10.2 }, // 05 Contact booth & right pier
    { x: -10.2, y: 0.0, z: -13.2 }, // 04 About rear-right midground strip
    { x: -13.5, y: 0.0, z: -14.8 },
    { x: -16.2, y: 0.0, z: -13.6 },
    { x: -11.8, y: 0.0, z: -17.4 },
    { x: 8.8, y: 0.0, z: -20.5 }, // 02 Web distant center-left horizon gap
    { x: 11.5, y: 0.0, z: -22.5 },
    { x: 14.2, y: 0.0, z: -24.5 },
    { x: 10.2, y: 0.0, z: -26.8 },
  ];

  // Curb & outer-sidewalk ground anchors
  const bankAnchors: { x: number; y: number; z: number; rx: number; rz: number }[] = [
    ...hummockAnchors,
    ...driftwoodAnchors.map(d => ({ x: d.x, y: d.y, z: d.z, rx: 0.75, rz: 0.75 })),
    ...extraPropAnchors.map(p => ({ x: p.x, y: p.y, z: p.z, rx: 0.90, rz: 0.90 })),
  ];

  const cameraEyeSpots: readonly [number, number][] = [
    [-1.2, 5.75], // 01 Apps Hero
    [8.2, 2.8], // 02 Web
    [-26.5, 1.5], // 03 Games
    [-4.2, 3.5], // 04 About
    [28.2, 4.5], // 05 Contact
  ];
  const isClearOfCameras = (x: number, z: number, minDist = 2.6) =>
    cameraEyeSpots.every(([cx, cz]) => Math.hypot(x - cx, z - cz) > minDist);

  const isInSightCorridor = (x: number, z: number) =>
    (z > -5.6 && z < 3.8 && Math.abs(x - contactSpurCenterX(z)) < 2.55) ||
    (z > -4.6 && z < 2.6 && Math.abs(x - gamesSpurCenterX(z)) < 2.45);

  const pushOutsideSightCorridor = (x: number, z: number): [number, number] => {
    const side = x >= (z > -5.6 && x > 10 ? contactSpurCenterX(z) : gamesSpurCenterX(z)) ? 1 : -1;
    const spurCx = x > 10 ? contactSpurCenterX(z) : gamesSpurCenterX(z);
    return [spurCx + side * (2.95 + natureRng() * 1.4), z];
  };

  // Curated linear fissure veins & continuous curb-gutter seams for organic plant colonies
  const crackVeins: readonly [number, number, number, number, number][] = [
    // Main avenue left & right curb-gutter seams
    [roadCenterX(3.8) - 2.45, 3.8, roadCenterX(-18.5) - 2.45, -18.5, 0.26],
    [roadCenterX(3.8) + 2.45, 3.8, roadCenterX(-18.5) + 2.45, -18.5, 0.26],
    // Main avenue diagonal & longitudinal asphalt fissure veins (with clean asphalt between)
    [roadCenterX(2.8) - 1.55, 2.8, roadCenterX(0.4) - 0.85, 0.4, 0.14],
    [roadCenterX(2.4) + 1.25, 2.4, roadCenterX(-0.2) + 0.55, -0.2, 0.14],
    [roadCenterX(-0.5) - 2.25, -0.5, roadCenterX(-0.45) - 0.15, -0.45, 0.12], // Stop-line fracture
    [roadCenterX(-1.2) - 1.95, -1.2, roadCenterX(-2.8) + 1.45, -2.8, 0.15], // Crosswalk 1 fissure
    [roadCenterX(-1.9) + 1.85, -1.9, roadCenterX(-3.1) - 1.25, -3.1, 0.14],
    [roadCenterX(1.25) - 0.25, 1.25, roadCenterX(1.25) + 0.65, 1.25, 0.16], // Manhole rim seam
    [roadCenterX(-3.5) - 0.08, -3.5, roadCenterX(-13.5) - 0.08, -13.5, 0.14], // Centerline dash seam
    [roadCenterX(-6.8) - 1.95, -6.8, roadCenterX(-8.4) + 1.65, -8.4, 0.15], // Crosswalk 2 fissure
    [roadCenterX(-9.2) + 1.25, -9.2, roadCenterX(-12.4) - 1.15, -12.4, 0.14],
    [roadCenterX(-11.0) - 1.45, -11.0, roadCenterX(-15.2) - 0.35, -15.2, 0.14],
    [roadCenterX(-14.2) + 0.85, -14.2, roadCenterX(-17.8) + 1.65, -17.8, 0.14],
    [roadCenterX(3.0) - 1.15, 3.0, roadCenterX(1.6) + 0.10, 1.6, 0.13],
    // 03 Games spur foreground cracks, south curb seam & gutter ribbons
    [gamesSpurCenterX(0.6) - 2.30, 0.6, gamesSpurCenterX(-5.6) - 2.30, -5.6, 0.24],
    [gamesSpurCenterX(0.6) + 2.30, 0.6, gamesSpurCenterX(-5.6) + 2.30, -5.6, 0.24],
    [gamesSpurCenterX(0.4) - 0.12, 0.4, gamesSpurCenterX(-4.6) + 0.10, -4.6, 0.14],
    [gamesSpurCenterX(-0.2) - 1.75, -0.2, gamesSpurCenterX(-1.4) + 1.45, -1.4, 0.14],
    [gamesSpurCenterX(-1.1) + 1.55, -1.1, gamesSpurCenterX(-2.3) - 1.60, -2.3, 0.14],
    [gamesSpurCenterX(-2.2) - 1.90, -2.2, gamesSpurCenterX(-2.2) + 1.90, -2.2, 0.13],
    [-24.2, -2.85, -18.2, -2.85, 0.24], // South arcade curb seam
    [-23.5, crossCenterZ(-23.5) + 2.45, -16.8, crossCenterZ(-16.8) + 2.45, 0.24],
    [gamesSpurCenterX(-3.2) - 1.25, -3.2, gamesSpurCenterX(-5.2) + 0.95, -5.2, 0.15],
    [gamesSpurCenterX(-4.8) + 1.35, -4.8, gamesSpurCenterX(-5.6) - 1.15, -5.6, 0.15],
    // 05 Contact spur cracks, crosswalk seams & gutter ribbons
    [contactSpurCenterX(1.8) - 2.28, 1.8, contactSpurCenterX(-8.6) - 2.28, -8.6, 0.24],
    [contactSpurCenterX(1.8) + 2.28, 1.8, contactSpurCenterX(-8.6) + 2.28, -8.6, 0.24],
    [contactSpurCenterX(1.5) - 1.55, 1.5, contactSpurCenterX(-0.8) + 0.95, -0.8, 0.14],
    [contactSpurCenterX(0.9) + 1.40, 0.9, contactSpurCenterX(-1.9) - 1.10, -1.9, 0.14],
    [contactSpurCenterX(-2.3) - 1.95, -2.3, contactSpurCenterX(-2.5) + 1.95, -2.5, 0.14],
    [contactSpurCenterX(-3.8) - 1.90, -3.8, contactSpurCenterX(-3.9) + 1.90, -3.9, 0.14],
    [contactSpurCenterX(-1.2) - 0.10, -1.2, contactSpurCenterX(-5.4) + 0.15, -5.4, 0.13],
    [contactSpurCenterX(-4.5) - 1.35, -4.5, contactSpurCenterX(-7.2) + 1.45, -7.2, 0.14],
    [26.6, crossCenterZ(26.6) + 2.45, 34.4, crossCenterZ(34.4) + 2.45, 0.24],
    [26.6, crossCenterZ(26.6) - 2.45, 34.4, crossCenterZ(34.4) - 2.45, 0.24],
    // 02 Web & 04 About cross-street fissure & gutter seams
    [8.5, crossCenterZ(8.5) + 2.45, 14.5, crossCenterZ(14.5) + 2.45, 0.24],
    [8.5, crossCenterZ(8.5) - 2.45, 14.5, crossCenterZ(14.5) - 2.45, 0.24],
    [8.8, crossCenterZ(8.8) - 0.9, 13.8, crossCenterZ(13.8) + 1.2, 0.15],
    [9.4, crossCenterZ(9.4) + 1.4, 14.2, crossCenterZ(14.2) - 1.1, 0.15],
    [-13.0, crossCenterZ(-13.0) + 2.45, -7.0, crossCenterZ(-7.0) + 2.45, 0.24],
    [-13.0, crossCenterZ(-13.0) - 2.45, -7.0, crossCenterZ(-7.0) - 2.45, 0.24],
    [-12.6, crossCenterZ(-12.6) - 1.0, -7.4, crossCenterZ(-7.4) + 1.1, 0.15],
    [-12.2, crossCenterZ(-12.2) + 1.2, -7.8, crossCenterZ(-7.8) - 0.9, 0.15],
  ];

  const curbGutterVeins = crackVeins.filter(v => v[4] >= 0.20);
  const fissureVeins = crackVeins.filter(v => v[4] < 0.20);

  const sampleFromVeins = (veins: readonly [number, number, number, number, number][]): [number, number] => {
    const [x0, z0, x1, z1, width] = veins[Math.floor(natureRng() * veins.length)];
    const t = natureRng();
    const jitterX = (natureRng() + natureRng() - 1.0) * width;
    const jitterZ = (natureRng() + natureRng() - 1.0) * width;
    return [x0 + (x1 - x0) * t + jitterX, z0 + (z1 - z0) * t + jitterZ];
  };

  const sampleRoadCrackSpot = (): [number, number] => sampleFromVeins(crackVeins);

  const keepClearOfAboutLens = (x: number, z: number): [number, number] => {
    if (Math.hypot(x - -4.2, z - 3.5) >= 4.2) return [x, z];
    if (z > -1.2) {
      return [roadCenterX(z) + 3.6 + natureRng() * 2.0, z];
    }
    return [-12.2 - natureRng() * 2.8, -11.4 - natureRng() * 2.4];
  };

  const clampOntoSidewalk = (x: number, z: number, minShoulder = 2.85): [number, number] => {
    let cx = x;
    const rc = roadCenterX(z);
    if (Math.abs(cx - rc) < minShoulder) {
      cx = rc + (cx < rc ? -minShoulder - natureRng() * 0.6 : minShoulder + natureRng() * 0.6);
    }
    let cz = z;
    const cc = crossCenterZ(cx);
    if (Math.abs(cz - cc) < minShoulder + 0.10) {
      cz = cc + (cz < cc ? -(minShoulder + 0.35) : minShoulder + 0.35);
    }
    return [cx, cz];
  };

  const instDummy = new THREE.Object3D();

  const pushOutsideMirrorChannel = (x: number, z: number): [number, number] => {
    if (z > -17.0 && z < 4.8) {
      const mCenter = roadCenterX(z) + Math.sin(z * 0.36 + 0.45) * 0.62;
      const hw = 1.16 + 0.24 * Math.cos(z * 0.44 - 0.2);
      if (Math.abs(x - mCenter) < hw) {
        const sgn = x < mCenter ? -1 : 1;
        return [mCenter + sgn * (hw + 0.14 + natureRng() * 0.85), z];
      }
    }
    const basins: readonly [number, number, number][] = [
      [11.8, -4.4, 2.15],
      [-10.4, -4.8, 2.35],
      [-21.2, -7.8, 2.65],
      [30.8, -10.4, 2.55],
    ];
    for (const [bx, bz, br] of basins) {
      const dx = x - bx;
      const dz = z - bz;
      const d = Math.hypot(dx, dz);
      if (d < br) {
        const ang = d > 0.001 ? Math.atan2(dz, dx) : natureRng() * Math.PI * 2;
        return [bx + Math.cos(ang) * (br + 0.15 + natureRng() * 0.55), bz + Math.sin(ang) * (br + 0.15 + natureRng() * 0.55)];
      }
    }
    return [x, z];
  };

  // 1. Overgrown Wild Sedge & Crack Grass (4,600 3D multi-blade V-folded clumps)
  for (let i = 0; i < GRASS_COUNT; i++) {
    let gx = 0;
    let gz = 0;
    let gy = 0.002;
    let hScale = 0.45;
    if (i < 3200) {
      // 65% hugging curb-gutter seams with lusher varied height, 35% fine seedlings inside asphalt fissures
      const isGutter = natureRng() < 0.65;
      [gx, gz] = sampleFromVeins(isGutter ? curbGutterVeins : fissureVeins);
      if (!isClearOfCameras(gx, gz, 1.8)) gx = roadCenterX(gz) - 2.6;
      gy = 0.002;
      const nearGamesCam = Math.hypot(gx - -26.5, gz - 1.5) < 4.5;
      hScale = isGutter
        ? nearGamesCam
          ? 0.24 + natureRng() * 0.16
          : 0.44 + natureRng() * 0.56
        : nearGamesCam
          ? 0.16 + natureRng() * 0.12
          : 0.22 + natureRng() * 0.32;
    } else {
      const a = bankAnchors[Math.floor(((i - 3200) / (GRASS_COUNT - 3200)) * bankAnchors.length)];
      const ang = natureRng() * Math.PI * 2;
      const rad = Math.sqrt(natureRng()) * 1.62;
      gx = a.x + Math.cos(ang) * a.rx * rad;
      gz = a.z + Math.sin(ang) * a.rz * rad;
      if (isOnRoadCarriageway(gx, gz, 0.15)) {
        [gx, gz] = clampOntoSidewalk(gx, gz, 2.78);
      }
      if (isInSightCorridor(gx, gz)) {
        [gx, gz] = pushOutsideSightCorridor(gx, gz);
      }
      [gx, gz] = keepClearOfAboutLens(gx, gz);
      gy = Math.max(0.002, a.y * (0.25 + 0.65 * natureRng()));
      hScale = 0.58 + natureRng() * 0.58;
    }
    [gx, gz] = pushOutsideMirrorChannel(gx, gz);
    instDummy.position.set(gx, gy, gz);
    instDummy.rotation.set((natureRng() - 0.5) * 0.26, natureRng() * Math.PI * 2, (natureRng() - 0.5) * 0.26);
    instDummy.scale.set(0.85 + natureRng() * 0.50, hScale, 0.85 + natureRng() * 0.50);
    instDummy.updateMatrix();
    grassInst.setMatrixAt(i, instDummy.matrix);
  }
  grassInst.instanceMatrix.needsUpdate = true;

  // 2. Roadside Crack Weeds: 3D Dandelion Rosettes, Clover & Seed Puffballs (1,600 3D clumps)
  for (let i = 0; i < WEED_COUNT; i++) {
    let wx = 0;
    let wz = 0;
    let wy = 0.002;
    let hScale = 0.48;
    if (i < 780) {
      const isGutter = natureRng() < 0.60;
      [wx, wz] = sampleFromVeins(isGutter ? curbGutterVeins : fissureVeins);
      if (!isClearOfCameras(wx, wz, 1.8)) wx = roadCenterX(wz) + 2.55;
      wy = 0.002;
      const nearGamesCam = Math.hypot(wx - -26.5, wz - 1.5) < 4.5;
      hScale = nearGamesCam ? 0.18 + natureRng() * 0.14 : isGutter ? 0.40 + natureRng() * 0.36 : 0.28 + natureRng() * 0.26;
    } else {
      const a = bankAnchors[(i - 780) % bankAnchors.length];
      const ang = natureRng() * Math.PI * 2;
      const rad = Math.sqrt(natureRng()) * 1.05;
      wx = a.x + Math.cos(ang) * a.rx * rad;
      wz = a.z + Math.sin(ang) * a.rz * rad;
      if (isOnRoadCarriageway(wx, wz, 0.10)) {
        [wx, wz] = clampOntoSidewalk(wx, wz, 2.85);
      }
      wy = Math.max(0.002, a.y * 0.55);
      hScale = 0.50 + natureRng() * 0.42;
    }
    [wx, wz] = pushOutsideMirrorChannel(wx, wz);
    instDummy.position.set(wx, wy, wz);
    instDummy.rotation.set((natureRng() - 0.5) * 0.22, natureRng() * Math.PI * 2, (natureRng() - 0.5) * 0.22);
    instDummy.scale.set(0.85 + natureRng() * 0.45, hScale, 0.85 + natureRng() * 0.45);
    instDummy.updateMatrix();
    weedInst.setMatrixAt(i, instDummy.matrix);
  }
  weedInst.instanceMatrix.needsUpdate = true;

  // 3. Double-Pinnate 3D Woodland Ferns arranged in 580 radiating 360-deg crowns along curbs & landmarks (3,600 fronds)
  const crownCount = 580;
  const crowns: { x: number; y: number; z: number }[] = [];
  for (let c = 0; c < crownCount; c++) {
    const src = c < driftwoodAnchors.length * 2
      ? driftwoodAnchors[c % driftwoodAnchors.length]
      : c < driftwoodAnchors.length * 2 + extraPropAnchors.length * 2
        ? extraPropAnchors[c % extraPropAnchors.length]
        : bankAnchors[c % bankAnchors.length];
    const ang = natureRng() * Math.PI * 2;
    const ox = Math.cos(ang) * (0.20 + natureRng() * 0.55);
    const oz = Math.sin(ang) * (0.20 + natureRng() * 0.55);
    let cx = src.x + ox;
    let cz = src.z + oz;
    if (isOnRoadCarriageway(cx, cz, 0.10)) {
      [cx, cz] = clampOntoSidewalk(cx, cz, 2.82);
    }
    if (isInSightCorridor(cx, cz)) {
      [cx, cz] = pushOutsideSightCorridor(cx, cz);
    }
    if (isOnRoadCarriageway(cx, cz, 0.10)) {
      [cx, cz] = clampOntoSidewalk(cx, cz, 2.82);
    }
    crowns.push({ x: cx, y: Math.max(0.002, src.y * 0.72), z: cz });
  }
  for (let i = 0; i < FERN_COUNT; i++) {
    const crownIdx = Math.floor((i / FERN_COUNT) * crowns.length);
    const crown = crowns[crownIdx];
    const inCrown = i % 6;
    const yaw = (inCrown / 6) * Math.PI * 2 + (natureRng() - 0.5) * 0.45;
    const pitch = 0.52 + natureRng() * 0.40;
    const fScale = 0.75 + natureRng() * 0.50;
    instDummy.position.set(crown.x, crown.y, crown.z);
    instDummy.rotation.set(pitch, yaw, 0, 'YXZ');
    instDummy.scale.set(fScale, fScale, fScale);
    instDummy.updateMatrix();
    fernInst.setMatrixAt(i, instDummy.matrix);
  }
  fernInst.instanceMatrix.needsUpdate = true;

  // 4. 3D Bryophyte Moss Pillows & Star-Moss Shoots hugging asphalt cracks & curbstones (2,800 cushions)
  for (let i = 0; i < MOSS_COUNT; i++) {
    let mx = 0;
    let mz = 0;
    let my = 0.002;
    let sc = 0.85;
    if (i < 1050) {
      [mx, mz] = sampleRoadCrackSpot();
      my = 0.002;
      sc = 0.58 + natureRng() * 0.52;
    } else {
      const a = bankAnchors[(i - 1050) % bankAnchors.length];
      const ang = natureRng() * Math.PI * 2;
      const rad = Math.sqrt(natureRng()) * 1.05;
      mx = a.x + Math.cos(ang) * a.rx * rad;
      mz = a.z + Math.sin(ang) * a.rz * rad;
      my = Math.max(0.002, a.y * (0.30 + 0.65 * natureRng()));
      sc = 0.76 + natureRng() * 0.92;
    }
    [mx, mz] = pushOutsideMirrorChannel(mx, mz);
    instDummy.position.set(mx, my, mz);
    instDummy.rotation.set((natureRng() - 0.5) * 0.28, natureRng() * Math.PI * 2, (natureRng() - 0.5) * 0.28, 'YXZ');
    instDummy.scale.set(sc, sc, sc);
    instDummy.updateMatrix();
    mossInst.setMatrixAt(i, instDummy.matrix);
  }
  mossInst.instanceMatrix.needsUpdate = true;

  const horizonAnchors: readonly [number, number][] = [
    [-10.2, -13.2],
    [-13.5, -14.8],
    [-16.2, -13.6],
    [-11.8, -17.4],
    [8.8, -20.5],
    [11.5, -22.5],
    [14.2, -24.5],
    [10.2, -26.8],
  ];

  // 5. 3D Japanese Susuki Silver-Grass Plumes swaying along outer sidewalks & road ruins (920 3D clumps)
  for (let i = 0; i < PLUME_COUNT; i++) {
    const sideSign = i % 2 === 0 ? -1 : 1;
    let px = 0;
    let pz = 0;
    if (i < 540) {
      pz = 3.2 - (i / 540) * 25.5;
      px = roadCenterX(pz) + sideSign * (2.95 + natureRng() * 3.0);
    } else if (i < 820) {
      const crossBands: readonly [number, number][] = [
        [-24.2, -16.2],
        [-14.2, -6.2],
        [7.2, 16.0],
        [26.2, 35.0],
      ];
      const [b0, b1] = crossBands[(i - 540) % crossBands.length];
      px = b0 + natureRng() * (b1 - b0);
      pz = crossCenterZ(px) + sideSign * (3.05 + natureRng() * 2.6);
    } else {
      const [hx, hz] = horizonAnchors[(i - 820) % horizonAnchors.length];
      px = hx + (natureRng() - 0.5) * 3.4;
      pz = hz + (natureRng() - 0.5) * 3.4;
    }
    if (isInSightCorridor(px, pz)) {
      [px, pz] = pushOutsideSightCorridor(px, pz);
    }
    [px, pz] = keepClearOfAboutLens(px, pz);
    if (isOnRoadCarriageway(px, pz, 0.15) || !isClearOfCameras(px, pz, 3.2)) {
      [px, pz] = clampOntoSidewalk(px, pz, 3.25);
    }
    if (isInSightCorridor(px, pz)) {
      [px, pz] = pushOutsideSightCorridor(px, pz);
    }
    [px, pz] = keepClearOfAboutLens(px, pz);
    const hScale = 0.65 + natureRng() * 0.52;
    instDummy.position.set(px, 0.002, pz);
    instDummy.rotation.set((natureRng() - 0.5) * 0.22, natureRng() * Math.PI * 2, (natureRng() - 0.5) * 0.22);
    instDummy.scale.set(0.85 + natureRng() * 0.45, hScale, 0.85 + natureRng() * 0.45);
    instDummy.updateMatrix();
    plumeInst.setMatrixAt(i, instDummy.matrix);
  }
  plumeInst.instanceMatrix.needsUpdate = true;

  // 6. Lush Overgrown 3D Woody Shrubs & Bushes along sidewalk margins & walls (680 branching 3D bushes)
  for (let i = 0; i < SHRUB_COUNT; i++) {
    const sideSign = i % 2 === 0 ? -1 : 1;
    let sx = 0;
    let sz = 0;
    for (let tTry = 0; tTry < 5; tTry++) {
      if (i < 390) {
        sz = 2.4 - (i / 390) * 25.0;
        sx = roadCenterX(sz) + sideSign * (3.45 + natureRng() * 3.6);
      } else if (i < 600) {
        const crossBands: readonly [number, number][] = [
          [-24.5, -16.8],
          [-14.5, -6.4],
          [7.4, 16.4],
          [26.4, 35.2],
        ];
        const [b0, b1] = crossBands[(i - 390) % crossBands.length];
        sx = b0 + natureRng() * (b1 - b0);
        sz = crossCenterZ(sx) + sideSign * (3.55 + natureRng() * 3.4);
      } else {
        const [hx, hz] = horizonAnchors[(i - 600) % horizonAnchors.length];
        sx = hx + (natureRng() - 0.5) * 3.8;
        sz = hz + (natureRng() - 0.5) * 3.8;
      }
      if (isInSightCorridor(sx, sz)) {
        [sx, sz] = pushOutsideSightCorridor(sx, sz);
      }
      [sx, sz] = keepClearOfAboutLens(sx, sz);
      if (
        !isOnRoadCarriageway(sx, sz, 0.70) &&
        !isInSightCorridor(sx, sz) &&
        isClearOfCameras(sx, sz, 3.6) &&
        Math.hypot(sx - -4.2, sz - 3.5) >= 4.2 &&
        Math.hypot(sx - 0.75, sz + 0.35) > 2.8
      ) {
        break;
      }
    }
    if (isInSightCorridor(sx, sz)) {
      [sx, sz] = pushOutsideSightCorridor(sx, sz);
    }
    [sx, sz] = keepClearOfAboutLens(sx, sz);
    if (isOnRoadCarriageway(sx, sz, 0.65) || !isClearOfCameras(sx, sz, 3.6)) {
      [sx, sz] = clampOntoSidewalk(sx, sz, 3.65);
    }
    if (isInSightCorridor(sx, sz)) {
      [sx, sz] = pushOutsideSightCorridor(sx, sz);
    }
    [sx, sz] = keepClearOfAboutLens(sx, sz);
    const sc = 0.76 + natureRng() * 0.62;
    instDummy.position.set(sx, 0.002, sz);
    instDummy.rotation.set((natureRng() - 0.5) * 0.16, natureRng() * Math.PI * 2, (natureRng() - 0.5) * 0.16);
    instDummy.scale.set(sc * (0.9 + natureRng() * 0.3), sc, sc * (0.9 + natureRng() * 0.3));
    instDummy.updateMatrix();
    shrubInst.setMatrixAt(i, instDummy.matrix);
  }
  shrubInst.instanceMatrix.needsUpdate = true;

  // 780 mossy eroded river stones + 1,200 mud-bank silt pebbles
  const riverStoneGeom = buildErodedRiverStoneGeometry();
  const siltPebbleGeom = new THREE.DodecahedronGeometry(1, 0);
  siltPebbleGeom.scale(1.14, 0.52, 0.90);
  siltPebbleGeom.computeVertexNormals();

  const STONE_COUNT = 780;
  const PEBBLE_COUNT = 1200;
  const naturalStoneInst = new THREE.InstancedMesh(riverStoneGeom, mossyEarthMat, STONE_COUNT);
  naturalStoneInst.name = 'Flooded_Natural_Stones';
  naturalStoneInst.castShadow = true;
  naturalStoneInst.receiveShadow = true;
  naturalStoneInst.frustumCulled = false;

  const siltPebbleInst = new THREE.InstancedMesh(siltPebbleGeom, mossyEarthMat, PEBBLE_COUNT);
  siltPebbleInst.name = 'Flooded_Silt_Pebbles';
  siltPebbleInst.receiveShadow = true;
  siltPebbleInst.frustumCulled = false;

  for (let i = 0; i < STONE_COUNT; i++) {
    const a = stoneAnchors[i % stoneAnchors.length];
    const ang = natureRng() * Math.PI * 2;
    const rad = Math.pow(natureRng(), 0.72) * a.spread * 1.15;
    let rx = a.x + Math.cos(ang) * rad;
    let rz = a.z + Math.sin(ang) * rad;
    [rx, rz] = pushOutsideMirrorChannel(rx, rz);
    const sc = 0.055 + natureRng() * 0.21;
    instDummy.position.set(rx, Math.max(-0.015, a.y * natureRng() * 0.55 - 0.01), rz);
    instDummy.rotation.set((natureRng() - 0.5) * 0.35, natureRng() * Math.PI * 2, (natureRng() - 0.5) * 0.35);
    instDummy.scale.set(
      sc * (0.85 + natureRng() * 0.45),
      sc * (0.65 + natureRng() * 0.45),
      sc * (0.85 + natureRng() * 0.45),
    );
    instDummy.updateMatrix();
    naturalStoneInst.setMatrixAt(i, instDummy.matrix);
  }
  naturalStoneInst.instanceMatrix.needsUpdate = true;

  for (let i = 0; i < PEBBLE_COUNT; i++) {
    let gx = 0;
    let gz = 0;
    let gy = 0.004;
    if (i < 760) {
      gz = 3.6 - natureRng() * 21.0;
      const side = natureRng() < 0.5 ? -1 : 1;
      gx = roadCenterX(gz) + side * (2.35 + natureRng() * 1.15);
    } else {
      const anchor = stoneAnchors[i % stoneAnchors.length];
      const ang = natureRng() * Math.PI * 2;
      const rad = natureRng() * anchor.spread * 1.15;
      gx = anchor.x + Math.cos(ang) * rad;
      gz = anchor.z + Math.sin(ang) * rad;
      gy = Math.max(0.004, anchor.y * 0.25);
    }
    [gx, gz] = pushOutsideMirrorChannel(gx, gz);
    const sc = 0.018 + natureRng() * 0.054;
    instDummy.position.set(gx, gy, gz);
    instDummy.rotation.set((natureRng() - 0.5) * 0.4, natureRng() * Math.PI * 2, (natureRng() - 0.5) * 0.4);
    instDummy.scale.set(sc * (0.85 + natureRng() * 0.4), sc * (0.65 + natureRng() * 0.4), sc * (0.85 + natureRng() * 0.4));
    instDummy.updateMatrix();
    siltPebbleInst.setMatrixAt(i, instDummy.matrix);
  }
  siltPebbleInst.instanceMatrix.needsUpdate = true;

  // --- Section 2D: 4 Distinct Sculpted 3D Wildflower Species (Cosmos, Lupine Spires, Campanula Bells, Chamomile Umbels) + Mid-Story Giant Ferns & Cattail Bulrushes ---
  const keepClearOfSectionVistas = (x: number, z: number, isTallMidstory: boolean): [number, number] => {
    let rx = x;
    let rz = z;
    if (isTallMidstory) {
      // Keep 02 Web foreground approach (cam 8.2, 2.8 -> monoliths 11.1, -4.4) completely unobstructed
      if (rx > 5.8 && rx < 14.6 && rz > -5.2 && rz < 4.2) {
        if (rx < 9.5) {
          rx = 4.6 - natureRng() * 1.4;
          rz = -6.5 - natureRng() * 4.5;
        } else {
          rx = 15.2 + natureRng() * 2.4;
          rz = -5.8 - natureRng() * 4.0;
        }
      }
      // Keep 03 Games low worm's-eye approach (cam -26.5, 1.5 -> gantry -21.0, -8.5) clear
      if (rx > -28.2 && rx < -18.5 && rz > -8.2 && rz < 3.2) {
        rx = -28.6 - natureRng() * 2.2;
        rz = -9.5 - natureRng() * 4.0;
      }
      // Keep cam_hero immediate right foreground lens edge open
      if (rx > 1.8 && rx < 5.4 && rz > 1.4 && rz < 5.8) {
        rz = -2.2 - natureRng() * 6.0;
      }
    } else {
      // Keep wildflowers clear of immediate 03 Games worm's-eye lens (-26.5, 1.5) & 02 Web lens (8.2, 2.8)
      if (Math.hypot(rx - -26.5, rz - 1.5) < 3.4) {
        rx = -19.2 + natureRng() * 2.4;
        rz = -5.2 - natureRng() * 3.5;
      }
      if (Math.hypot(rx - 8.2, rz - 2.8) < 2.8) {
        rx = 14.4 + natureRng() * 1.8;
        rz = -3.8 - natureRng() * 2.8;
      }
    }
    return [rx, rz];
  };

  const wildflowerCosmosGeom = build3DWildflowerCosmosGeometry();
  const wildflowerSpireGeom = build3DWildflowerSpireGeometry();
  const wildflowerBellGeom = build3DWildflowerBellGeometry();
  const wildflowerUmbelGeom = build3DWildflowerUmbelGeometry();
  const wildflowerMat = createWildflowerMaterial(foliageUniforms);

  const wfSpeciesSpecs: readonly [THREE.BufferGeometry, string, number, number][] = [
    [wildflowerCosmosGeom, 'Overgrown_Wildflower_Cosmos_3D', 1850, 1.0],
    [wildflowerSpireGeom, 'Overgrown_Wildflower_LupineSpire_3D', 1100, 1.08],
    [wildflowerBellGeom, 'Overgrown_Wildflower_CampanulaBell_3D', 1250, 1.0],
    [wildflowerUmbelGeom, 'Overgrown_Wildflower_ChamomileUmbel_3D', 1400, 1.0],
  ];
  const wildflowerMeshes: THREE.InstancedMesh[] = [];

  for (let sIdx = 0; sIdx < wfSpeciesSpecs.length; sIdx++) {
    const [wfGeom, wfName, wfCount, scaleMul] = wfSpeciesSpecs[sIdx];
    const wfInst = new THREE.InstancedMesh(wfGeom, wildflowerMat, wfCount);
    wfInst.name = wfName;
    wfInst.castShadow = true;
    wfInst.receiveShadow = true;
    wfInst.frustumCulled = false;

    const gutterQuota = Math.floor(wfCount * 0.26);
    for (let i = 0; i < wfCount; i++) {
      let fx = 0;
      let fz = 0;
      let fy = 0.003;
      if (i < gutterQuota) {
        [fx, fz] = sampleFromVeins(curbGutterVeins);
        if (!isClearOfCameras(fx, fz, sIdx === 1 ? 2.8 : 1.9)) fx = roadCenterX(fz) + 2.85;
      } else {
        const a = bankAnchors[(i * 3 + sIdx * 7) % bankAnchors.length];
        const ang = natureRng() * Math.PI * 2;
        const rad = Math.sqrt(natureRng()) * 1.32;
        fx = a.x + Math.cos(ang) * a.rx * rad;
        fz = a.z + Math.sin(ang) * a.rz * rad;
        if (isOnRoadCarriageway(fx, fz, sIdx === 1 ? 0.35 : 0.14)) {
          [fx, fz] = clampOntoSidewalk(fx, fz, sIdx === 1 ? 3.05 : 2.82);
        }
        if (isInSightCorridor(fx, fz)) {
          [fx, fz] = pushOutsideSightCorridor(fx, fz);
        }
        [fx, fz] = keepClearOfAboutLens(fx, fz);
        fy = Math.max(0.003, a.y * (0.28 + 0.55 * natureRng()));
      }
      [fx, fz] = keepClearOfSectionVistas(fx, fz, false);
      [fx, fz] = pushOutsideMirrorChannel(fx, fz);
      const nearGamesLens = Math.hypot(fx - -26.5, fz - 1.5) < 6.0;
      const fSc = (nearGamesLens ? 0.34 + natureRng() * 0.20 : 0.78 + natureRng() * 0.68) * scaleMul;
      instDummy.position.set(fx, fy, fz);
      instDummy.rotation.set((natureRng() - 0.5) * 0.18, natureRng() * Math.PI * 2, (natureRng() - 0.5) * 0.18);
      instDummy.scale.set(fSc, fSc * (0.85 + natureRng() * 0.35), fSc);
      instDummy.updateMatrix();
      wfInst.setMatrixAt(i, instDummy.matrix);
    }
    wfInst.instanceMatrix.needsUpdate = true;
    wildflowerMeshes.push(wfInst);
  }

  // Mid-Story (1.0m - 2.0m) Giant Tree Ferns (440) & Shoreline Cattail Bulrushes (`ガマの穂`, 480) bridging meadow to colonnades!
  const giantFernGeom = build3DGiantTreeFernGeometry();
  const cattailGeom = build3DCattailBulrushGeometry();
  const GIANT_FERN_COUNT = 440;
  const CATTAIL_COUNT = 480;

  const giantFernInst = new THREE.InstancedMesh(giantFernGeom, fernMat, GIANT_FERN_COUNT);
  giantFernInst.name = 'Midstory_Giant_TreeFerns_3D';
  giantFernInst.castShadow = true;
  giantFernInst.receiveShadow = true;
  giantFernInst.frustumCulled = false;

  const cattailInst = new THREE.InstancedMesh(cattailGeom, sedgeGrassMat, CATTAIL_COUNT);
  cattailInst.name = 'Midstory_Cattail_Bulrushes_3D';
  cattailInst.castShadow = true;
  cattailInst.receiveShadow = true;
  cattailInst.frustumCulled = false;

  for (let i = 0; i < GIANT_FERN_COUNT; i++) {
    const a = bankAnchors[(i * 5 + 2) % bankAnchors.length];
    const ang = natureRng() * Math.PI * 2;
    let gx = a.x + Math.cos(ang) * (0.45 + natureRng() * 1.25);
    let gz = a.z + Math.sin(ang) * (0.45 + natureRng() * 1.25);
    if (isOnRoadCarriageway(gx, gz, 0.75) || !isClearOfCameras(gx, gz, 4.2)) {
      [gx, gz] = clampOntoSidewalk(gx, gz, 3.65);
    }
    if (isInSightCorridor(gx, gz)) [gx, gz] = pushOutsideSightCorridor(gx, gz);
    [gx, gz] = keepClearOfAboutLens(gx, gz);
    [gx, gz] = keepClearOfSectionVistas(gx, gz, true);
    [gx, gz] = pushOutsideMirrorChannel(gx, gz);
    const sc = 0.72 + natureRng() * 0.56;
    instDummy.position.set(gx, 0.002, gz);
    instDummy.rotation.set((natureRng() - 0.5) * 0.12, natureRng() * Math.PI * 2, (natureRng() - 0.5) * 0.12);
    instDummy.scale.set(sc, sc, sc);
    instDummy.updateMatrix();
    giantFernInst.setMatrixAt(i, instDummy.matrix);
  }
  giantFernInst.instanceMatrix.needsUpdate = true;

  for (let i = 0; i < CATTAIL_COUNT; i++) {
    const sideSign = i % 2 === 0 ? -1 : 1;
    let cx = 0;
    let cz = 0;
    if (i < 280) {
      cz = 2.6 - (i / 280) * 24.0;
      cx = roadCenterX(cz) + sideSign * (2.92 + natureRng() * 1.85);
    } else {
      const a = bankAnchors[i % bankAnchors.length];
      cx = a.x + (natureRng() - 0.5) * 1.8;
      cz = a.z + (natureRng() - 0.5) * 1.8;
    }
    if (isOnRoadCarriageway(cx, cz, 0.55) || !isClearOfCameras(cx, cz, 3.8)) {
      [cx, cz] = clampOntoSidewalk(cx, cz, 3.35);
    }
    if (isInSightCorridor(cx, cz)) [cx, cz] = pushOutsideSightCorridor(cx, cz);
    [cx, cz] = keepClearOfAboutLens(cx, cz);
    [cx, cz] = keepClearOfSectionVistas(cx, cz, true);
    [cx, cz] = pushOutsideMirrorChannel(cx, cz);
    const sc = 0.78 + natureRng() * 0.54;
    instDummy.position.set(cx, 0.002, cz);
    instDummy.rotation.set((natureRng() - 0.5) * 0.14, natureRng() * Math.PI * 2, (natureRng() - 0.5) * 0.14);
    instDummy.scale.set(sc, sc, sc);
    instDummy.updateMatrix();
    cattailInst.setMatrixAt(i, instDummy.matrix);
  }
  cattailInst.instanceMatrix.needsUpdate = true;

  // Cascading 3D ivy curtains anchored directly onto all 43 skyscraper walls, balconies, barriers & gantry
  const wallIvyGeom = build3DWallIvyCurtainGeometry();
  const wallIvyMat = createWallIvyMaterial(foliageUniforms);
  const wallIvyInst = new THREE.InstancedMesh(wallIvyGeom, wallIvyMat, Math.max(1, wallIvyAnchors.length));
  wallIvyInst.name = 'Building_Cascading_Ivy_3D';
  wallIvyInst.frustumCulled = false;
  for (let i = 0; i < wallIvyAnchors.length; i++) {
    const wa = wallIvyAnchors[i];
    instDummy.position.copy(wa.pos);
    instDummy.rotation.set(0, wa.rotY, 0);
    instDummy.scale.set(wa.sx, wa.sy, 1);
    instDummy.updateMatrix();
    wallIvyInst.setMatrixAt(i, instDummy.matrix);
  }
  wallIvyInst.instanceMatrix.needsUpdate = true;

  // Tattered cloth banners hanging from balconies, utility poles & overhead gantry
  const bannerGeom = build3DTatteredBannerGeometry();
  const bannerMat = createTatteredBannerMaterial(foliageUniforms);
  const bannerInst = new THREE.InstancedMesh(bannerGeom, bannerMat, Math.max(1, bannerAnchors.length));
  bannerInst.name = 'Tattered_Ruin_Banners_3D';
  bannerInst.frustumCulled = false;
  for (let i = 0; i < bannerAnchors.length; i++) {
    const ba = bannerAnchors[i];
    instDummy.position.copy(ba.pos);
    instDummy.rotation.set(0, ba.rotY, 0);
    instDummy.scale.set(ba.sx, ba.sy, 1);
    instDummy.updateMatrix();
    bannerInst.setMatrixAt(i, instDummy.matrix);
  }
  bannerInst.instanceMatrix.needsUpdate = true;

  // Scattered 3D weathered stone ashlar masonry blocks (1,850) & toppled fluted column drums (220)
  const masonryBlockGeom = buildBeveledCurbGeometry(0.46, 0.24, 0.34);
  const columnDrumGeom = buildColumnDrumGeometry();
  const MASONRY_COUNT = 1850;
  const DRUM_COUNT = 220;

  const masonryBlockInst = new THREE.InstancedMesh(masonryBlockGeom, mossyEarthMat, MASONRY_COUNT);
  masonryBlockInst.name = 'Ruined_Masonry_Blocks_3D';
  masonryBlockInst.castShadow = true;
  masonryBlockInst.receiveShadow = true;
  masonryBlockInst.frustumCulled = false;

  const columnDrumInst = new THREE.InstancedMesh(columnDrumGeom, concreteTrimMat, DRUM_COUNT);
  columnDrumInst.name = 'Toppled_Column_Drums_3D';
  columnDrumInst.castShadow = true;
  columnDrumInst.receiveShadow = true;
  columnDrumInst.frustumCulled = false;

  for (let i = 0; i < MASONRY_COUNT; i++) {
    const a = bankAnchors[i % bankAnchors.length];
    const ang = natureRng() * Math.PI * 2;
    const rad = (0.35 + natureRng() * 1.15) * a.rx;
    let bx = a.x + Math.cos(ang) * rad;
    let bz = a.z + Math.sin(ang) * rad;
    if (isOnRoadCarriageway(bx, bz, 0.32) || !isClearOfCameras(bx, bz, 2.5)) {
      [bx, bz] = clampOntoSidewalk(bx, bz, 3.10);
    }
    if (isInSightCorridor(bx, bz)) {
      [bx, bz] = pushOutsideSightCorridor(bx, bz);
    }
    [bx, bz] = keepClearOfAboutLens(bx, bz);
    const bSc = 0.55 + natureRng() * 0.95;
    instDummy.position.set(bx, 0.02 + bSc * 0.055 * natureRng(), bz);
    instDummy.rotation.set((natureRng() - 0.5) * 0.42, natureRng() * Math.PI * 2, (natureRng() - 0.5) * 0.42);
    instDummy.scale.set(bSc * (0.8 + natureRng() * 0.5), bSc * (0.65 + natureRng() * 0.6), bSc * (0.8 + natureRng() * 0.45));
    instDummy.updateMatrix();
    masonryBlockInst.setMatrixAt(i, instDummy.matrix);
  }
  masonryBlockInst.instanceMatrix.needsUpdate = true;

  for (let i = 0; i < DRUM_COUNT; i++) {
    const a = bankAnchors[(i * 3 + 1) % bankAnchors.length];
    const ang = natureRng() * Math.PI * 2;
    const rad = 0.55 + natureRng() * 1.35;
    let dx = a.x + Math.cos(ang) * rad;
    let dz = a.z + Math.sin(ang) * rad;
    if (isOnRoadCarriageway(dx, dz, 0.55) || !isClearOfCameras(dx, dz, 3.0)) {
      [dx, dz] = clampOntoSidewalk(dx, dz, 3.45);
    }
    if (isInSightCorridor(dx, dz)) {
      [dx, dz] = pushOutsideSightCorridor(dx, dz);
    }
    [dx, dz] = keepClearOfAboutLens(dx, dz);
    const dSc = 0.58 + natureRng() * 0.65;
    const toppled = natureRng() < 0.64;
    instDummy.position.set(dx, toppled ? 0.12 * dSc : 0.18 * dSc, dz);
    instDummy.rotation.set(
      toppled ? Math.PI * 0.5 + (natureRng() - 0.5) * 0.28 : (natureRng() - 0.5) * 0.16,
      natureRng() * Math.PI * 2,
      (natureRng() - 0.5) * 0.18,
    );
    instDummy.scale.set(dSc, dSc * (0.75 + natureRng() * 0.55), dSc);
    instDummy.updateMatrix();
    columnDrumInst.setMatrixAt(i, instDummy.matrix);
  }
  columnDrumInst.instanceMatrix.needsUpdate = true;

  // 440 mid-air tumbling 3D autumn leaves drifting across all 5 section corridors
  const airborneLeafGeom = build3DAirborneLeafGeometry();
  const airborneLeafMat = createAirborneLeafMaterial(foliageUniforms);
  const AIRBORNE_LEAF_COUNT = 720;
  const airborneLeafInst = new THREE.InstancedMesh(airborneLeafGeom, airborneLeafMat, AIRBORNE_LEAF_COUNT);
  airborneLeafInst.name = 'Airborne_Drifting_Leaves_3D';
  airborneLeafInst.frustumCulled = false;

  const leafCorridors: readonly [number, number, number, number][] = [
    [0.8, -5.5, 8.5, 9.5],    // 01 Apps avenue
    [12.2, -5.8, 6.8, 7.5],   // 02 Web sanctuary
    [-20.5, -7.8, 7.5, 7.5],  // 03 Games sunken colonnade
    [-10.2, -6.2, 7.2, 7.2],  // 04 About observatory
    [30.5, -9.8, 7.8, 8.2],   // 05 Contact portal
  ];
  for (let i = 0; i < AIRBORNE_LEAF_COUNT; i++) {
    const [cx, cz, sx, sz] = leafCorridors[i % leafCorridors.length];
    const lx = cx + (natureRng() - 0.5) * 2 * sx;
    const lz = cz + (natureRng() - 0.5) * 2 * sz;
    const ly = 0.55 + natureRng() * 5.4;
    const lSc = 0.75 + natureRng() * 0.72;
    instDummy.position.set(lx, ly, lz);
    instDummy.rotation.set(0, natureRng() * Math.PI * 2, 0);
    instDummy.scale.set(lSc, lSc, lSc);
    instDummy.updateMatrix();
    airborneLeafInst.setMatrixAt(i, instDummy.matrix);
  }
  airborneLeafInst.instanceMatrix.needsUpdate = true;

  const facadeMeshA = new THREE.Mesh(mergeGeometriesSimple(facadeGeomsA), facadeMatA);
  facadeMeshA.name = 'Ruined_Skyscrapers_A';
  facadeMeshA.castShadow = true;
  facadeMeshA.receiveShadow = true;

  const facadeMeshB = new THREE.Mesh(mergeGeometriesSimple(facadeGeomsB), facadeMatB);
  facadeMeshB.name = 'Ruined_Skyscrapers_B';
  facadeMeshB.castShadow = true;
  facadeMeshB.receiveShadow = true;

  const concreteReliefMesh = new THREE.Mesh(mergeGeometriesSimple(concreteParts), concreteTrimMat);
  concreteReliefMesh.name = 'Ruined_Concrete_Relief';
  concreteReliefMesh.castShadow = true;
  concreteReliefMesh.receiveShadow = true;

  const steelDetailMesh = new THREE.Mesh(mergeGeometriesSimple(steelParts), steelMat);
  steelDetailMesh.name = 'Ruined_Steel_Details';
  steelDetailMesh.castShadow = true;
  steelDetailMesh.receiveShadow = true;

  const gantryMat = new THREE.MeshStandardMaterial({
    name: 'M_SkyGantry_Megastructure',
    color: new THREE.Color('#24282d'),
    map: metalTex.albedoMap,
    normalMap: metalTex.normalMap,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: metalTex.roughnessMap,
    roughness: 0.80,
    metalness: 0.58,
    envMapIntensity: 0.54,
  });

  const gantryDeckMesh = new THREE.Mesh(mergeGeometriesSimple(gantryConcreteParts), concreteTrimMat);
  gantryDeckMesh.name = 'Sky_Gantry_ConcreteDeck';
  gantryDeckMesh.castShadow = true;
  gantryDeckMesh.receiveShadow = true;

  const gantryTrussMesh = new THREE.Mesh(mergeGeometriesSimple(gantrySteelParts), gantryMat);
  gantryTrussMesh.name = 'Sky_Gantry_SteelTruss';
  gantryTrussMesh.castShadow = true;
  gantryTrussMesh.receiveShadow = true;

  // 8 dim crimson aviation warning beacons beneath gantry
  const beaconGeom = new THREE.SphereGeometry(0.11, 8, 8);
  const beaconMat = new THREE.MeshBasicMaterial({
    name: 'M_SkyGantry_Beacon',
    color: new THREE.Color(1.4, 0.16, 0.20),
  });
  const beaconInst = new THREE.InstancedMesh(beaconGeom, beaconMat, beaconPositions.length);
  beaconInst.name = 'Sky_Gantry_Beacons';
  beaconInst.frustumCulled = false;
  const bDummy = new THREE.Object3D();
  for (let i = 0; i < beaconPositions.length; i++) {
    bDummy.position.copy(beaconPositions[i]);
    bDummy.updateMatrix();
    beaconInst.setMatrixAt(i, bDummy.matrix);
  }
  beaconInst.instanceMatrix.needsUpdate = true;

  // --- Section 3: Weathered Glowing Neon / Industrial Signage (14 signs) ---
  const signAtlas = createSignageAtlasTexture(maxAniso);
  const signSteadyMat = new THREE.MeshStandardMaterial({
    name: 'M_Ruined_Neon_Steady',
    map: signAtlas.albedoMap,
    emissiveMap: signAtlas.emissiveMap,
    roughnessMap: signAtlas.roughnessMap,
    normalMap: signAtlas.normalMap,
    normalScale: new THREE.Vector2(1.05, 1.05),
    emissive: new THREE.Color('#ffffff'),
    emissiveIntensity: 0.92,
    roughness: 1.0,
    metalness: 0.22,
    envMapIntensity: 0.55,
  });
  const signFlickerMat = new THREE.MeshStandardMaterial({
    name: 'M_Ruined_Neon_Flicker',
    map: signAtlas.albedoMap,
    emissiveMap: signAtlas.emissiveMap,
    roughnessMap: signAtlas.roughnessMap,
    normalMap: signAtlas.normalMap,
    normalScale: new THREE.Vector2(1.05, 1.05),
    emissive: new THREE.Color('#ffffff'),
    emissiveIntensity: 0.94,
    roughness: 1.0,
    metalness: 0.22,
    envMapIntensity: 0.55,
  });

  // [towerId, ox, oy, oz, w, h, panelIndex(0..3), flicker]
  const signDefs: readonly [string, number, number, number, number, number, 0 | 1 | 2 | 3, boolean][] = [
    ['L1', 2.55, 6.2, 0.6, 1.05, 1.95, 0, false],
    ['L2', 2.35, 7.8, -0.4, 1.95, 1.15, 1, true],
    ['L3', 2.45, 4.8, 0.5, 0.95, 1.85, 2, false],
    ['L4', 2.55, 3.8, 0.2, 1.75, 1.05, 3, true],
    ['L6', 2.95, 4.1, 0.8, 1.15, 1.95, 0, false],
    ['R1', -2.45, 6.2, 0.6, 1.10, 2.05, 2, true],
    ['R2', -2.75, 6.8, -0.5, 2.15, 1.25, 1, false],
    ['R3', -3.05, 3.1, 0.4, 1.10, 1.85, 0, true],
    ['R4', -2.05, 3.6, 0.3, 1.45, 0.95, 3, false],
    ['A3', 2.65, 6.4, 0.6, 1.10, 2.05, 0, false],
    ['A3', 2.65, 9.6, -0.5, 2.05, 1.18, 1, true],
    ['A4', 3.35, 9.4, 0.5, 1.15, 2.05, 2, false],
    ['K1', -2.75, 7.8, 0.4, 1.15, 2.10, 2, true],
    ['K2', -3.15, 10.6, -0.3, 2.15, 1.25, 1, false],
  ];

  const signSteadyParts: THREE.BufferGeometry[] = [];
  const signFlickerParts: THREE.BufferGeometry[] = [];
  const signFrameParts: THREE.BufferGeometry[] = [];

  const uvPanels: readonly [number, number, number, number][] = [
    [0.02, 0.52, 0.48, 0.98], // Panel 0 (top-left)
    [0.52, 0.52, 0.98, 0.98], // Panel 1 (top-right)
    [0.02, 0.02, 0.48, 0.48], // Panel 2 (bottom-left)
    [0.52, 0.02, 0.98, 0.48], // Panel 3 (bottom-right)
  ];

  for (const [tid, ox, oy, oz, sw, sh, pIdx, flickers] of signDefs) {
    const tInfo = towerTransforms.get(tid);
    if (!tInfo) continue;

    const signDir = ox > 0 ? 1 : -1;
    const signOx = signDir * (tInfo.spec.w * 0.5 + 0.22);

    // Two horizontal steel mounting struts anchoring sign frame directly into building wall
    for (const sy of [-sh * 0.28, sh * 0.28]) {
      const strut = new THREE.BoxGeometry(0.65, 0.06, 0.06);
      localMat.makeTranslation(signOx - signDir * 0.32, oy + sy, oz);
      strut.applyMatrix4(dummyMat.multiplyMatrices(tInfo.worldMat, localMat));
      signFrameParts.push(strut);
    }

    const frame = new THREE.BoxGeometry(sw + 0.14, sh + 0.14, 0.14);
    const localSign = new THREE.Matrix4()
      .makeTranslation(signOx, oy, oz)
      .multiply(new THREE.Matrix4().makeRotationY(ox > 0 ? Math.PI * 0.28 : -Math.PI * 0.28));
    const worldSign = new THREE.Matrix4().multiplyMatrices(tInfo.worldMat, localSign);
    frame.applyMatrix4(worldSign);
    signFrameParts.push(frame);

    const [u0, v0, u1, v1] = uvPanels[pIdx];
    const faceF = new THREE.PlaneGeometry(sw, sh);
    setQuadAtlasUv(faceF, u0, v0, u1, v1);
    faceF.translate(0, 0, 0.078);
    faceF.applyMatrix4(worldSign);

    const faceB = new THREE.PlaneGeometry(sw, sh);
    setQuadAtlasUv(faceB, u0, v0, u1, v1);
    faceB.rotateY(Math.PI);
    faceB.translate(0, 0, -0.078);
    faceB.applyMatrix4(worldSign);

    const target = flickers ? signFlickerParts : signSteadyParts;
    target.push(faceF, faceB);
  }

  const signFrameMesh = new THREE.Mesh(mergeGeometriesSimple(signFrameParts), steelMat);
  signFrameMesh.name = 'Ruined_Neon_Frames';
  signFrameMesh.castShadow = true;

  const signSteadyMesh = new THREE.Mesh(mergeGeometriesSimple(signSteadyParts), signSteadyMat);
  signSteadyMesh.name = 'Ruined_Neon_Signs_Steady';

  const signFlickerMesh = new THREE.Mesh(mergeGeometriesSimple(signFlickerParts), signFlickerMat);
  signFlickerMesh.name = 'Ruined_Neon_Signs_Flicker';

  // --- Section 4: Flooded Foreground Urban Street Props (STOP sign, Caution signs, Barricades) ---
  const streetAtlas = createStreetPropAtlasTexture(maxAniso);
  const streetPropMat = new THREE.MeshStandardMaterial({
    name: 'M_Flooded_Street_Props',
    map: streetAtlas.albedoMap,
    normalMap: streetAtlas.normalMap,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: streetAtlas.roughnessMap,
    roughness: 1.0,
    metalness: 0.28,
    envMapIntensity: 0.52,
  });

  const propGraphicParts: THREE.BufferGeometry[] = [];
  const propMetalParts: THREE.BufferGeometry[] = [];

  // Tilted octagonal STOP sign at [-2.45, 0, -4.0] facing cam_hero (cleanly above Subghost card)
  const stopGroupMat = new THREE.Matrix4()
    .makeTranslation(-2.45, -0.15, -4.0)
    .multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.08, 0.16, -0.14)));

  const stopPole = new THREE.CylinderGeometry(0.022, 0.026, 1.32, 6);
  stopPole.translate(0, 0.66, 0);
  stopPole.applyMatrix4(stopGroupMat);
  propMetalParts.push(stopPole);

  // Octagon plate for authentic STOP silhouette
  const buildOctagonFace = (backside: boolean) => {
    const oct = new THREE.CircleGeometry(0.185, 8);
    oct.rotateZ(Math.PI / 8);
    if (backside) oct.rotateY(Math.PI);
    const uv = oct.getAttribute('uv');
    const pos = oct.getAttribute('position');
    for (let i = 0; i < uv.count; i++) {
      if (backside) {
        uv.setXY(i, 0.75, 0.25);
      } else {
        const px = pos.getX(i) / 0.37 + 0.5;
        const py = pos.getY(i) / 0.37 + 0.5;
        uv.setXY(i, px * 0.48 + 0.01, 0.51 + py * 0.48);
      }
    }
    oct.translate(0, 1.24, backside ? -0.012 : 0.012);
    oct.applyMatrix4(stopGroupMat);
    return oct;
  };
  propGraphicParts.push(buildOctagonFace(false), buildOctagonFace(true));

  // Tilted diamond caution signs along street flanks (10)
  const cautionPlacements: readonly [number, number, number, number, number][] = [
    [-4.3, -5.2, 0.35, 0.10, -0.18],
    [4.8, -4.6, -0.32, 0.06, 0.16],
    [9.1, -2.6, -0.45, 0.09, -0.12],
    [-15.2, -9.2, 0.45, -0.06, 0.12],
    [-5.4, -10.8, 0.28, 0.08, -0.14],
    [6.5, -10.2, -0.36, -0.07, 0.15],
    [15.8, -6.2, -0.42, 0.08, 0.12],
    [-23.4, -5.6, 0.38, 0.07, -0.15],
    [26.4, -8.4, 0.32, 0.08, -0.14],
    [34.6, -9.2, -0.34, -0.06, 0.14],
  ];
  for (const [cx, cz, ry, rx, rz] of cautionPlacements) {
    const cm = new THREE.Matrix4()
      .makeTranslation(cx, -0.15, cz)
      .multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)));
    const post = new THREE.CylinderGeometry(0.02, 0.024, 1.18, 6);
    post.translate(0, 0.59, 0);
    post.applyMatrix4(cm);
    propMetalParts.push(post);

    const front = new THREE.PlaneGeometry(0.28, 0.28);
    front.rotateZ(Math.PI / 4);
    setQuadAtlasUv(front, 0.52, 0.52, 0.98, 0.98);
    front.translate(0, 1.12, 0.01);
    front.applyMatrix4(cm);
    propGraphicParts.push(front);

    const back = new THREE.PlaneGeometry(0.28, 0.28);
    back.rotateZ(Math.PI / 4);
    back.rotateY(Math.PI);
    setQuadAtlasUv(back, 0.55, 0.05, 0.95, 0.45);
    back.translate(0, 1.12, -0.01);
    back.applyMatrix4(cm);
    propGraphicParts.push(back);
  }

  // 6 overgrown tilted submerged A-frame road barricades ("ROAD CLOSED")
  const barricadeSpots: readonly [number, number, number, number][] = [
    [-1.75, -5.4, 0.28, -0.08],
    [3.9, -4.0, -0.34, 0.07],
    [8.9, -6.4, 0.32, -0.07],
    [-14.8, -4.4, -0.28, 0.08],
    [-23.8, -8.4, 0.36, -0.09],
    [26.8, -11.4, -0.30, 0.08],
  ];
  for (const [bx, bz, bry, tilt] of barricadeSpots) {
    const bm = new THREE.Matrix4()
      .makeTranslation(bx, -0.08, bz)
      .multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(tilt, bry, tilt * 0.7)));

    // Two A-frame steel legs on ends
    for (const sx of [-0.42, 0.42]) {
      for (const lz of [-1, 1]) {
        const leg = new THREE.BoxGeometry(0.04, 0.56, 0.04);
        leg.rotateX(lz * 0.26);
        leg.translate(sx, 0.26, lz * 0.08);
        leg.applyMatrix4(bm);
        propMetalParts.push(leg);
      }
    }

    // Top striped board (both sides UV mapped to ROAD CLOSED quadrant)
    const board = new THREE.BoxGeometry(1.06, 0.16, 0.036);
    const uv = board.getAttribute('uv');
    for (let k = 0; k < uv.count; k++) {
      uv.setXY(k, 0.02 + uv.getX(k) * 0.46, 0.08 + uv.getY(k) * 0.34);
    }
    board.translate(0, 0.44, 0);
    board.applyMatrix4(bm);
    propGraphicParts.push(board);

    const lowerBoard = new THREE.BoxGeometry(1.04, 0.13, 0.032);
    const uvL = lowerBoard.getAttribute('uv');
    for (let k = 0; k < uvL.count; k++) {
      uvL.setXY(k, 0.02 + uvL.getX(k) * 0.46, 0.04 + uvL.getY(k) * 0.24);
    }
    lowerBoard.translate(0, 0.24, 0);
    lowerBoard.applyMatrix4(bm);
    propGraphicParts.push(lowerBoard);
  }

  const propGraphicsMesh = new THREE.Mesh(mergeGeometriesSimple(propGraphicParts), streetPropMat);
  propGraphicsMesh.name = 'Flooded_Street_SignBoards';
  propGraphicsMesh.castShadow = true;
  propGraphicsMesh.receiveShadow = true;

  const propSteelMesh = new THREE.Mesh(mergeGeometriesSimple(propMetalParts), steelMat);
  propSteelMesh.name = 'Flooded_Street_SignPosts';
  propSteelMesh.castShadow = true;
  propSteelMesh.receiveShadow = true;

  // --- Section 5: Deep Canyon Crimson Atmospheric Glow Plumes ---
  const plumeGeom = new THREE.PlaneGeometry(1, 1);
  const plumeTime = { value: 0 };
  const plumeRain = { value: 0 };
  const plumeSpecs: readonly [number, number, number, number, number, number][] = [
    [8.5, 2.2, -48, 16, 7.0, 0.05],
    [14.5, 2.4, -56, 18, 7.5, 0.05],
    [19.5, 2.2, -52, 16, 7.0, 0.045],
  ];
  const plumeMats: THREE.ShaderMaterial[] = [];

  for (let i = 0; i < plumeSpecs.length; i++) {
    const [px, py, pz, pw, ph, peakA] = plumeSpecs[i];
    const pMat = new THREE.ShaderMaterial({
      name: `CanyonCrimsonGlow_${i}`,
      transparent: true,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: plumeTime,
        uRainMix: plumeRain,
        uPeakAlpha: { value: peakA },
        uSeed: { value: i * 1.37 + 0.5 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uRainMix;
        uniform float uPeakAlpha;
        uniform float uSeed;
        varying vec2 vUv;
        void main() {
          vec2 d = vUv * 2.0 - 1.0;
          float r = length(vec2(d.x * 0.92, d.y * 1.15));
          float radial = exp(-r * r * 2.8) * (1.0 - smoothstep(0.18, 1.0, r));
          float drift = 0.86 + 0.14 * sin(uTime * 0.45 + vUv.x * 4.2 + uSeed * 3.1);
          vec3 col = mix(vec3(0.92, 0.16, 0.24), vec3(0.98, 0.34, 0.22), vUv.y * 0.35);
          float alpha = radial * drift * uPeakAlpha * mix(1.0, 0.65, uRainMix);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    const plume = new THREE.Mesh(plumeGeom, pMat);
    plume.position.set(px, py, pz);
    plume.scale.set(pw, ph, 1);
    plume.frustumCulled = false;
    plume.renderOrder = 2;
    group.add(plume);
    plumeMats.push(pMat);
  }

  group.add(
    facadeMeshA,
    facadeMeshB,
    concreteReliefMesh,
    steelDetailMesh,
    groundReliefMesh,
    driftwoodMesh,
    grassInst,
    weedInst,
    fernInst,
    mossInst,
    plumeInst,
    shrubInst,
    ...wildflowerMeshes,
    giantFernInst,
    cattailInst,
    wallIvyInst,
    bannerInst,
    masonryBlockInst,
    columnDrumInst,
    airborneLeafInst,
    naturalStoneInst,
    siltPebbleInst,
    gantryDeckMesh,
    gantryTrussMesh,
    beaconInst,
    signFrameMesh,
    signSteadyMesh,
    signFlickerMesh,
    propGraphicsMesh,
    propSteelMesh,
  );

  return {
    group,
    update(time: number, rainMix: number) {
      plumeTime.value = time;
      plumeRain.value = rainMix;
      foliageUniforms.uTime.value = time;
      foliageUniforms.uRainMix.value = rainMix;

      // Gentle vintage neon hum without harsh strobing
      const buzz = 0.92 + 0.08 * Math.sin(time * 2.9) + 0.04 * Math.sin(time * 17.3);
      signFlickerMat.emissiveIntensity = Math.max(0.78, Math.min(1.08, buzz));

      const beaconPulse = 0.65 + 0.35 * Math.sin(time * 1.85);
      beaconMat.color.setRGB(1.4 * beaconPulse, 0.16 * beaconPulse, 0.20 * beaconPulse);
    },
    dispose() {
      facadeMeshA.geometry.dispose();
      facadeMeshB.geometry.dispose();
      concreteReliefMesh.geometry.dispose();
      steelDetailMesh.geometry.dispose();
      groundReliefMesh.geometry.dispose();
      driftwoodMesh.geometry.dispose();
      sedgeGrassGeom.dispose();
      weedGeom.dispose();
      fernFrondGeom.dispose();
      mossCushionGeom.dispose();
      silverPlumeGeom.dispose();
      shrubGeom.dispose();
      wildflowerCosmosGeom.dispose();
      wildflowerSpireGeom.dispose();
      wildflowerBellGeom.dispose();
      wildflowerUmbelGeom.dispose();
      giantFernGeom.dispose();
      cattailGeom.dispose();
      wallIvyGeom.dispose();
      bannerGeom.dispose();
      masonryBlockGeom.dispose();
      columnDrumGeom.dispose();
      airborneLeafGeom.dispose();
      riverStoneGeom.dispose();
      siltPebbleGeom.dispose();
      gantryDeckMesh.geometry.dispose();
      gantryTrussMesh.geometry.dispose();
      beaconGeom.dispose();
      signFrameMesh.geometry.dispose();
      signSteadyMesh.geometry.dispose();
      signFlickerMesh.geometry.dispose();
      propGraphicsMesh.geometry.dispose();
      propSteelMesh.geometry.dispose();
      plumeGeom.dispose();

      facadeMatA.dispose();
      facadeMatB.dispose();
      concreteTrimMat.dispose();
      mossyEarthMat.dispose();
      driftwoodMat.dispose();
      sedgeGrassMat.dispose();
      weedMat.dispose();
      fernMat.dispose();
      mossMat.dispose();
      plumeMat.dispose();
      shrubMat.dispose();
      wildflowerMat.dispose();
      wallIvyMat.dispose();
      bannerMat.dispose();
      airborneLeafMat.dispose();
      steelMat.dispose();
      gantryMat.dispose();
      beaconMat.dispose();
      signSteadyMat.dispose();
      signFlickerMat.dispose();
      streetPropMat.dispose();
      for (const m of plumeMats) m.dispose();

      facadeTexA.dispose();
      facadeTexB.dispose();
      stoneTex.dispose();
      metalTex.dispose();
      signAtlas.dispose();
      streetAtlas.dispose();
    },
  };
}
