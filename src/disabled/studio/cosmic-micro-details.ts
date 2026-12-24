import * as THREE from 'three';

export interface StonePbrTextures {
  albedoMap: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture;
  aoMap: THREE.Texture;
  dispose(): void;
}

export interface MetalPbrTextures {
  albedoMap: THREE.DataTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
  dispose(): void;
}

export interface MicroDetailWorld {
  group: THREE.Group;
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

function periodicHash2(ix: number, iy: number, period: number, seed: number): number {
  const px = ((ix % period) + period) % period;
  const py = ((iy % period) + period) % period;
  let h = (px * 374761393 + py * 668265263 + seed * 1442695041) | 0;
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

      // 3x3 Sobel filter across periodic boundaries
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

function periodicVoronoi(
  u: number,
  v: number,
  period: number,
  seed: number,
): { f1: number; edge: number; cellId: number } {
  const gx = u * period;
  const gy = v * period;
  const ix = Math.floor(gx);
  const iy = Math.floor(gy);
  const fx = gx - ix;
  const fy = gy - iy;

  let f1 = 8.0;
  let f2 = 8.0;
  let cellId = 0;

  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const cx = ix + dx;
      const cy = iy + dy;
      const jx = 0.14 + 0.72 * periodicHash2(cx, cy, period, seed);
      const jy = 0.14 + 0.72 * periodicHash2(cx, cy, period, seed + 59);
      const rx = dx + jx - fx;
      const ry = dy + jy - fy;
      const d = Math.hypot(rx, ry);
      if (d < f1) {
        f2 = f1;
        f1 = d;
        cellId = periodicHash2(cx, cy, period, seed + 131);
      } else if (d < f2) {
        f2 = d;
      }
    }
  }
  return { f1, edge: Math.max(0, f2 - f1), cellId };
}

export function loadScanTexture(
  url: string,
  srgb: boolean,
  maxAniso: number,
  repeatX = 1,
  repeatY = 1,
  fallbackRgba: [number, number, number, number] = srgb ? [58, 60, 58, 255] : [128, 128, 255, 255],
): THREE.Texture {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    const fb = new THREE.DataTexture(new Uint8Array(fallbackRgba), 1, 1, THREE.RGBAFormat);
    fb.wrapS = THREE.RepeatWrapping;
    fb.wrapT = THREE.RepeatWrapping;
    fb.repeat.set(repeatX, repeatY);
    fb.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    fb.needsUpdate = true;
    return fb;
  }

  const loader = new THREE.TextureLoader();
  const tex = loader.load(url, loaded => {
    loaded.needsUpdate = true;
  });
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = maxAniso;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  return tex;
}

export function loadSeamlessScanPbrSet(
  setName: 'riverbed' | 'asphalt' | 'rock_moss' | 'forest_bank',
  maxAniso: number,
  repeatX = 1,
  repeatY = 1,
): StonePbrTextures {
  const base = `/textures/pbr/${setName}`;
  const albedoMap = loadScanTexture(`${base}_albedo.png`, true, maxAniso, repeatX, repeatY, [52, 54, 52, 255]);
  const normalMap = loadScanTexture(`${base}_normal.png`, false, maxAniso, repeatX, repeatY, [128, 128, 255, 255]);
  const roughnessMap = loadScanTexture(`${base}_roughness.png`, false, maxAniso, repeatX, repeatY, [224, 224, 224, 255]);
  const aoMap = loadScanTexture(`${base}_ao.png`, false, maxAniso, repeatX, repeatY, [215, 215, 215, 255]);
  return {
    albedoMap,
    normalMap,
    roughnessMap,
    aoMap,
    dispose() {
      albedoMap.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
      aoMap.dispose();
    },
  };
}

export function createStonePbrTextures(maxAniso: number): StonePbrTextures {
  return loadSeamlessScanPbrSet('rock_moss', maxAniso, 1, 1);
}

export function createWeatheredMetalTextures(maxAniso: number): MetalPbrTextures {
  const size = 512;
  const invSize = 1 / size;
  const heights = new Float32Array(size * size);
  const albedoData = new Uint8Array(size * size * 4);
  const roughData = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    const v = y * invSize;
    for (let x = 0; x < size; x++) {
      const u = x * invSize;
      const idx = y * size + x;

      const hammer = tileableValueNoise(u, v, 16, 211);
      const streak = tileableValueNoise(u * 1.5, v * 0.35, 32, 223) * 0.65 + tileableValueNoise(u, v, 96, 241) * 0.35;
      const rustCell = periodicVoronoi(u + (hammer - 0.5) * 0.06, v + (streak - 0.5) * 0.06, 18, 277);
      const pit = tileableValueNoise(u, v, 128, 263);
      const grit = periodicHash2(x, y, size, 293);

      const rustMask = Math.max(0, Math.min(1, (streak * 0.6 + (1 - rustCell.f1) * 0.4 - 0.36) * 2.2));
      const h =
        0.52 +
        hammer * 0.24 -
        rustMask * 0.22 +
        (pit < 0.24 ? (pit - 0.24) * 1.1 : 0) +
        (grit - 0.5) * 0.08;
      heights[idx] = Math.max(0, Math.min(1, h));

      // Matte oxidized iron-oxide rust islands vs dark forged gunmetal
      const wear = Math.max(0, Math.min(1, hammer * 0.6 + grit * 0.4));
      let r = 24 + wear * 24;
      let g = 26 + wear * 23;
      let b = 29 + wear * 24;

      if (rustMask > 0.02) {
        const rustR = 68 + grit * 28;
        const rustG = 34 + grit * 14;
        const rustB = 20 + grit * 8;
        r = r * (1 - rustMask) + rustR * rustMask;
        g = g * (1 - rustMask) + rustG * rustMask;
        b = b * (1 - rustMask) + rustB * rustMask;
      }

      const p4 = idx * 4;
      albedoData[p4] = Math.max(0, Math.min(255, Math.round(r)));
      albedoData[p4 + 1] = Math.max(0, Math.min(255, Math.round(g)));
      albedoData[p4 + 2] = Math.max(0, Math.min(255, Math.round(b)));
      albedoData[p4 + 3] = 255;

      // Bare worn iron ~0.48..0.64; oxidized rust ~0.86..0.94 (never shiny plastic!)
      const rough = Math.max(0.46, Math.min(0.95, (0.64 - wear * 0.14) * (1 - rustMask) + 0.90 * rustMask));
      const rb = Math.round(rough * 255);
      roughData[p4] = rb;
      roughData[p4 + 1] = rb;
      roughData[p4 + 2] = rb;
      roughData[p4 + 3] = 255;
    }
  }

  const albedoMap = new THREE.DataTexture(albedoData, size, size, THREE.RGBAFormat);
  albedoMap.wrapS = THREE.RepeatWrapping;
  albedoMap.wrapT = THREE.RepeatWrapping;
  albedoMap.magFilter = THREE.LinearFilter;
  albedoMap.minFilter = THREE.LinearMipmapLinearFilter;
  albedoMap.generateMipmaps = true;
  albedoMap.anisotropy = maxAniso;
  albedoMap.colorSpace = THREE.SRGBColorSpace;
  albedoMap.needsUpdate = true;

  const roughnessMap = new THREE.DataTexture(roughData, size, size, THREE.RGBAFormat);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.magFilter = THREE.LinearFilter;
  roughnessMap.minFilter = THREE.LinearMipmapLinearFilter;
  roughnessMap.generateMipmaps = true;
  roughnessMap.anisotropy = maxAniso;
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.needsUpdate = true;

  const normalMap = buildNormalMapFromHeight(heights, size, 2.25, maxAniso);

  return {
    albedoMap,
    normalMap,
    roughnessMap,
    dispose() {
      albedoMap.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

export const GLSL_STONE_DETAIL_NORMAL = /* glsl */ `
  float stDetHash31(vec3 p) {
    p = fract(p * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yxz + 33.33);
    return fract((p.x + p.y) * p.z);
  }

  float stDetNoise3(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    vec3 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(
        mix(stDetHash31(i), stDetHash31(i + vec3(1.0, 0.0, 0.0)), u.x),
        mix(stDetHash31(i + vec3(0.0, 1.0, 0.0)), stDetHash31(i + vec3(1.0, 1.0, 0.0)), u.x),
        u.y
      ),
      mix(
        mix(stDetHash31(i + vec3(0.0, 0.0, 1.0)), stDetHash31(i + vec3(1.0, 0.0, 1.0)), u.x),
        mix(stDetHash31(i + vec3(0.0, 1.0, 1.0)), stDetHash31(i + vec3(1.0, 1.0, 1.0)), u.x),
        u.y
      ),
      u.z
    );
  }

  // 3D Voronoi rock cleavage + hairline cracks + sub-millimeter mineral sand grit (zero UV stretching!)
  vec2 stVoronoi3(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    float f1 = 8.0;
    float f2 = 8.0;
    for (int z = -1; z <= 1; z++) {
      for (int y = -1; y <= 1; y++) {
        for (int x = -1; x <= 1; x++) {
          vec3 g = vec3(float(x), float(y), float(z));
          vec3 o = vec3(
            stDetHash31(i + g),
            stDetHash31(i + g + 17.3),
            stDetHash31(i + g + 41.7)
          );
          vec3 r = g + (0.15 + 0.70 * o) - f;
          float d = dot(r, r);
          if (d < f1) {
            f2 = f1;
            f1 = d;
          } else if (d < f2) {
            f2 = d;
          }
        }
      }
    }
    return vec2(sqrt(f1), sqrt(f2) - sqrt(f1));
  }

  float evalWorldStoneDetailHeight(vec3 wp, float camDist) {
    vec3 warp = vec3(
      stDetNoise3(wp * 2.1),
      stDetNoise3(wp * 2.1 + 7.4),
      stDetNoise3(wp * 2.1 + 15.9)
    ) - 0.5;
    vec2 vor = stVoronoi3(wp * 2.65 + warp * 0.42);
    float crack = pow(clamp(1.0 - vor.y * 7.5, 0.0, 1.0), 2.2);
    float midGrit = stDetNoise3(wp * 14.5) * 0.55 + stDetNoise3(wp * 34.0) * 0.45;
    float fineFade = 1.0 - smoothstep(3.5, 16.0, camDist);
    float microSand = (stDetNoise3(wp * 92.0) - 0.5) * fineFade;
    return vor.x * 0.18 - crack * 0.52 + (midGrit - 0.5) * 0.28 + microSand * 0.24;
  }

  vec3 applyWorldDetailBump(vec3 viewPos, vec3 baseN, float hVal, float strength, float faceDir) {
    vec3 vSigmaX = dFdx(viewPos);
    vec3 vSigmaY = dFdy(viewPos);
    float lx = max(length(vSigmaX), 0.012);
    float ly = max(length(vSigmaY), 0.012);
    vSigmaX /= max(length(vSigmaX), 1e-6);
    vSigmaY /= max(length(vSigmaY), 1e-6);
    vec3 R1 = cross(vSigmaY, baseN);
    vec3 R2 = cross(baseN, vSigmaX);
    float fDet = dot(vSigmaX, R1) * faceDir;
    float dHx = clamp((dFdx(hVal) / lx) * strength, -0.28, 0.28);
    float dHy = clamp((dFdy(hVal) / ly) * strength, -0.28, 0.28);
    vec3 vGrad = sign(fDet) * (dHx * R1 + dHy * R2);
    return normalize(max(abs(fDet), 0.08) * baseN - vGrad * 0.65);
  }
`;

export function createPhotorealStoneMaterial(
  name: string,
  envIntensity: number,
  textures: StonePbrTextures,
  mossAmount = 0,
): THREE.MeshPhysicalMaterial {
  const mat = new THREE.MeshPhysicalMaterial({
    name,
    map: textures.albedoMap,
    normalMap: textures.normalMap,
    normalScale: new THREE.Vector2(1.35, 1.35),
    roughnessMap: textures.roughnessMap,
    roughness: 1.0,
    metalness: 0.02,
    reflectivity: 0.42,
    ior: 1.48,
    clearcoat: 0.01,
    clearcoatRoughness: 0.36,
    envMapIntensity: envIntensity * 0.38,
  });

  mat.customProgramCacheKey = () =>
    mossAmount > 0 ? `photoreal-stone-scan-triplanar-v7-${Math.round(mossAmount * 100)}` : 'photoreal-stone-scan-triplanar-v7-clean';

  const mossFactorLiteral = Math.max(0, Math.min(1, mossAmount)).toFixed(2);

  mat.onBeforeCompile = shader => {
    shader.uniforms.uStoneAoMap = { value: textures.aoMap };
    shader.vertexShader =
      `varying vec3 vStoneWorldPos;\nvarying vec3 vStoneWorldNormal;\n` + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <worldpos_vertex>',
      `#include <worldpos_vertex>
      vec4 stWp = vec4(transformed, 1.0);
      vec3 stWn = objectNormal;
      #ifdef USE_INSTANCING
        stWp = instanceMatrix * stWp;
        stWn = mat3(instanceMatrix) * stWn;
      #endif
      vStoneWorldPos = (modelMatrix * stWp).xyz;
      vec3 rawStWn = mat3(modelMatrix) * stWn;
      vStoneWorldNormal = rawStWn / max(length(rawStWn), 1e-4);`,
    );

    shader.fragmentShader =
      `uniform sampler2D uStoneAoMap;\nvarying vec3 vStoneWorldPos;\nvarying vec3 vStoneWorldNormal;\n` +
      GLSL_STONE_DETAIL_NORMAL +
      shader.fragmentShader;

    // World-space triplanar photogrammetry rock & moss sampling (pure x^4 multiplication: zero pow(0) NaN on axis-aligned faces!)
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `#ifdef USE_MAP
        vec3 stAbsN = abs(vStoneWorldNormal) / max(length(vStoneWorldNormal), 1e-4);
        vec3 stN2 = stAbsN * stAbsN;
        vec3 triW = stN2 * stN2;
        triW /= max(triW.x + triW.y + triW.z, 1e-4);
        vec3 stUvPos = vStoneWorldPos * 0.92;
        vec4 cYZ = texture2D(map, stUvPos.zy);
        vec4 cXZ = texture2D(map, stUvPos.xz);
        vec4 cXY = texture2D(map, stUvPos.xy);
        vec4 sampledDiffuseColor = cYZ * triW.x + cXZ * triW.y + cXY * triW.z;
        float aoScan =
          texture2D(uStoneAoMap, stUvPos.zy).r * triW.x +
          texture2D(uStoneAoMap, stUvPos.xz).r * triW.y +
          texture2D(uStoneAoMap, stUvPos.xy).r * triW.z;
        diffuseColor *= vec4(sampledDiffuseColor.rgb * (0.46 * mix(0.45, 1.0, aoScan)), 1.0);
      #endif`,
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      vec3 stN = vStoneWorldNormal / max(length(vStoneWorldNormal), 0.0001);
      float capWave = (stDetNoise3(vStoneWorldPos * 4.2) - 0.5) * 0.045;
      float waterlineH = vStoneWorldPos.y + capWave;
      float splashWetC = 1.0 - smoothstep(0.005, 0.080, waterlineH);
      float capillaryDampC = 1.0 - smoothstep(0.055, 0.195, waterlineH);

      // Macro geological variation + vertical rain-runoff streaks on tall masonry
      float macroVar = 0.80 + 0.36 * stDetNoise3(vStoneWorldPos * 0.55);
      float courseY = fract((vStoneWorldPos.y + (stDetNoise3(vStoneWorldPos * 3.1) - 0.5) * 0.04) * 2.1);
      float mortarSeam = (1.0 - smoothstep(0.0, 0.042, min(courseY, 1.0 - courseY))) * smoothstep(0.45, 0.95, vStoneWorldPos.y);
      float rainSoot = mix(0.68, 1.06, stDetNoise3(vec3(vStoneWorldPos.x * 2.2, vStoneWorldPos.y * 0.28, vStoneWorldPos.z * 2.2)));
      diffuseColor.rgb *= macroVar * rainSoot * (1.0 - mortarSeam * 0.38);

      float upSlope = smoothstep(0.30, 0.76, stN.y);
      float lowGate = 1.0 - smoothstep(1.2, 4.2, vStoneWorldPos.y);
      float mPat = stDetNoise3(vStoneWorldPos * 2.8 + 3.7) * 0.65 + stDetNoise3(vStoneWorldPos * 8.5) * 0.35;
      float mossBlend = clamp(upSlope * lowGate * smoothstep(0.03, 0.15, waterlineH) * smoothstep(0.38, 0.74, mPat) * ${mossFactorLiteral}, 0.0, 0.88);
      vec3 mossTint = mix(vec3(0.015, 0.036, 0.014), vec3(0.034, 0.058, 0.019), mPat);
      diffuseColor.rgb = mix(diffuseColor.rgb, mossTint, mossBlend * 0.78);

      // Darken porous stone inside 0..19cm capillary waterline & underwater
      float underWaterMaskC = 1.0 - smoothstep(-0.012, 0.006, vStoneWorldPos.y);
      float wetDarken = mix(1.0, 0.52, capillaryDampC) * mix(1.0, 0.78, splashWetC);
      wetDarken = mix(wetDarken, 0.56, underWaterMaskC);
      float soilAo = smoothstep(-0.18, 0.14, vStoneWorldPos.y);
      diffuseColor.rgb *= wetDarken * mix(0.74, 1.0, soilAo);`,
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `float roughnessFactor = roughness;
      #ifdef USE_ROUGHNESSMAP
        vec3 stAbsNR = abs(vStoneWorldNormal) / max(length(vStoneWorldNormal), 1e-4);
        vec3 stN2R = stAbsNR * stAbsNR;
        vec3 triWR = stN2R * stN2R;
        triWR /= max(triWR.x + triWR.y + triWR.z, 1e-4);
        vec3 stUvR = vStoneWorldPos * 0.92;
        float rScan =
          texture2D(roughnessMap, stUvR.zy).g * triWR.x +
          texture2D(roughnessMap, stUvR.xz).g * triWR.y +
          texture2D(roughnessMap, stUvR.xy).g * triWR.z;
        roughnessFactor *= rScan;
      #endif
      vec3 stNR = vStoneWorldNormal / max(length(vStoneWorldNormal), 0.0001);
      float capWaveR = (stDetNoise3(vStoneWorldPos * 4.2) - 0.5) * 0.045;
      float waterlineHR = vStoneWorldPos.y + capWaveR;
      float splashWetR = 1.0 - smoothstep(0.005, 0.080, waterlineHR);
      float capillaryDampR = 1.0 - smoothstep(0.055, 0.195, waterlineHR);

      float upSlopeR = smoothstep(0.30, 0.76, stNR.y);
      float lowGateR = 1.0 - smoothstep(1.2, 4.2, vStoneWorldPos.y);
      float mPatR = stDetNoise3(vStoneWorldPos * 2.8 + 3.7) * 0.65 + stDetNoise3(vStoneWorldPos * 8.5) * 0.35;
      float mossBlendR = clamp(upSlopeR * lowGateR * smoothstep(0.03, 0.15, waterlineHR) * smoothstep(0.38, 0.74, mPatR) * ${mossFactorLiteral}, 0.0, 0.92);

      float underWaterGateR = smoothstep(-0.010, 0.005, vStoneWorldPos.y);
      float dryStoneR = clamp(roughnessFactor, 0.80, 0.96);
      float stoneR = mix(dryStoneR, 0.58, capillaryDampR * 0.75);
      stoneR = mix(stoneR, 0.32, splashWetR * underWaterGateR);
      stoneR = mix(stoneR, 0.76, 1.0 - underWaterGateR);
      roughnessFactor = mix(stoneR, 0.96, mossBlendR);`,
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_maps>',
      `#ifdef USE_NORMALMAP_TANGENTSPACE
        vec3 stWorldNBase = vStoneWorldNormal / max(length(vStoneWorldNormal), 1e-4);
        vec3 stAbsNN = abs(stWorldNBase);
        vec3 stN2N = stAbsNN * stAbsNN;
        vec3 triWN = stN2N * stN2N;
        triWN /= max(triWN.x + triWN.y + triWN.z, 1e-4);
        vec3 stUvN = vStoneWorldPos * 0.92;
        vec2 nYZ = texture2D(normalMap, stUvN.zy).xy * 2.0 - 1.0;
        vec2 nXZ = texture2D(normalMap, stUvN.xz).xy * 2.0 - 1.0;
        vec2 nXY = texture2D(normalMap, stUvN.xy).xy * 2.0 - 1.0;
        vec3 wN_X = vec3(0.0, nYZ.y, nYZ.x);
        vec3 wN_Y = vec3(nXZ.x, 0.0, nXZ.y);
        vec3 wN_Z = vec3(nXY.x, nXY.y, 0.0);
        vec3 rawPertW = stWorldNBase + (wN_X * triWN.x + wN_Y * triWN.y + wN_Z * triWN.z) * (0.95 * (1.0 - splashWetR * 0.35));
        vec3 scanPerturbW = rawPertW / max(length(rawPertW), 1e-4);
        vec3 rawViewN = (viewMatrix * vec4(scanPerturbW, 0.0)).xyz;
        normal = (rawViewN / max(length(rawViewN), 1e-4)) * faceDirection;
      #else
        #include <normal_fragment_maps>
      #endif`,
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_physical_fragment>',
      `#include <lights_physical_fragment>
      #ifdef USE_CLEARCOAT
        float airWetCoat = splashWetR * smoothstep(-0.008, 0.006, vStoneWorldPos.y);
        material.clearcoat = airWetCoat * 0.28 * (1.0 - mossBlendR);
        material.clearcoatRoughness = mix(0.92, 0.26, airWetCoat);
      #endif`,
    );
  };

  return mat;
}

function buildChippedSlabGeometry(): THREE.BufferGeometry {
  const geom = new THREE.BoxGeometry(1, 1, 1, 6, 3, 6);
  const pos = geom.getAttribute('position');
  const uv = geom.getAttribute('uv');
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const ax = Math.abs(v.x);
    const ay = Math.abs(v.y);
    const az = Math.abs(v.z);

    // Subtle edge bevel + weathered organic stone chipping along corners
    if (ax > 0.40 && ay > 0.32) {
      v.x *= 0.94;
      v.y *= 0.92;
    }
    if (az > 0.40 && ay > 0.32) {
      v.z *= 0.94;
      v.y *= 0.92;
    }

    const chip =
      Math.sin(v.x * 7.4 + v.z * 5.9) * 0.026 +
      Math.cos(v.z * 10.3 - v.y * 6.1) * 0.020 +
      Math.sin(v.x * 16.2 + v.y * 13.7) * 0.011;

    // Top tread slight wear depression in center
    const centerWear = v.y > 0.3 ? Math.max(0, 0.18 - (v.x * v.x + v.z * v.z)) * -0.09 : 0;

    v.x += Math.sign(v.x || 1) * chip * 0.65;
    v.y += chip * 0.45 + centerWear;
    v.z += Math.sign(v.z || 1) * chip * 0.65;

    pos.setXYZ(i, v.x, v.y, v.z);
    // Remap UV cleanly by box projection so textures remain uniform across bevels
    if (ay >= ax && ay >= az) {
      uv.setXY(i, (v.x + 0.5) * 1.4, (v.z + 0.5) * 1.4);
    } else if (ax >= az) {
      uv.setXY(i, (v.z + 0.5) * 1.4, (v.y + 0.5) * 0.6);
    } else {
      uv.setXY(i, (v.x + 0.5) * 1.4, (v.y + 0.5) * 0.6);
    }
  }
  geom.computeVertexNormals();
  return geom;
}

function buildTidalCobbleGeometry(): THREE.BufferGeometry {
  const geom = new THREE.IcosahedronGeometry(1, 2);
  const pos = geom.getAttribute('position');
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const warp =
      0.86 +
      0.11 * Math.sin(v.x * 3.8 + v.z * 2.9) +
      0.06 * Math.cos(v.z * 5.4 - v.y * 4.1);
    v.x *= warp * 1.12;
    v.y *= warp * 0.46;
    v.z *= warp * 0.94;
    if (v.y < -0.15) v.y *= 0.65;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geom.computeVertexNormals();
  return geom;
}

function buildAngularShardGeometry(): THREE.BufferGeometry {
  const geom = new THREE.IcosahedronGeometry(1, 1);
  const pos = geom.getAttribute('position');
  const v = new THREE.Vector3();
  const cutA = new THREE.Vector3(0.68, 0.52, -0.51).normalize();
  const cutB = new THREE.Vector3(-0.56, 0.44, 0.70).normalize();
  const cutC = new THREE.Vector3(0.18, -0.78, -0.59).normalize();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    for (const c of [cutA, cutB, cutC]) {
      const d = v.dot(c) - 0.58;
      if (d > 0) v.addScaledVector(c, -d * 0.92);
    }
    v.x *= 1.28;
    v.y *= 0.62;
    v.z *= 0.88;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geom.computeVertexNormals();
  return geom;
}

function buildGravelGeometry(): THREE.BufferGeometry {
  const geom = new THREE.DodecahedronGeometry(1, 0);
  geom.scale(1.12, 0.64, 0.88);
  geom.computeVertexNormals();
  return geom;
}

function buildAmphoraGeometry(): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.042, 0.0),
    new THREE.Vector2(0.048, 0.02),
    new THREE.Vector2(0.036, 0.045),
    new THREE.Vector2(0.086, 0.11),
    new THREE.Vector2(0.082, 0.165),
    new THREE.Vector2(0.033, 0.205),
    new THREE.Vector2(0.030, 0.235),
    new THREE.Vector2(0.046, 0.252),
    new THREE.Vector2(0.038, 0.256),
    new THREE.Vector2(0.025, 0.232),
  ];
  const geom = new THREE.LatheGeometry(pts, 14);
  geom.computeVertexNormals();
  return geom;
}

function buildCatenaryTubeGeometry(
  p0: THREE.Vector3,
  p1: THREE.Vector3,
  sag: number,
  radius: number,
  segments = 16,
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

function mergeGeometriesSimple(geoms: THREE.BufferGeometry[]): THREE.BufferGeometry {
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

function buildMiniVFoldedBlade(
  length: number,
  baseWidth: number,
  segs: number,
  arch: number,
  vFoldDepth: number,
  ovateLeaf: boolean,
  leanPitch: number,
  leanYaw: number,
  offsetX = 0,
  offsetY = 0,
  offsetZ = 0,
): THREE.BufferGeometry {
  const rings = Math.max(2, segs);
  const verts = rings * 3 + 1;
  const positions = new Float32Array(verts * 3);
  const uvs = new Float32Array(verts * 2);
  const indices: number[] = [];

  for (let s = 0; s < rings; s++) {
    const t = s / rings;
    const wf = ovateLeaf
      ? Math.max(0.08, Math.sin(Math.pow(t, 0.72) * Math.PI))
      : Math.max(0.08, 1 - Math.pow(t, 1.35));
    const hw = baseWidth * 0.5 * wf;
    const vd = vFoldDepth * wf;
    const yL = length * (t - Math.abs(arch) * 0.16 * t * t);
    const zArch = length * arch * t * t;

    const row: readonly [number, number, number][] = [
      [-hw, zArch + vd, 0.0],
      [0, zArch - vd * 0.65, 0.5],
      [hw, zArch + vd, 1.0],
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
  positions[tipIdx * 3 + 1] = length * (1 - Math.abs(arch) * 0.16);
  positions[tipIdx * 3 + 2] = length * arch;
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
  geom.applyMatrix4(
    new THREE.Matrix4().compose(
      new THREE.Vector3(offsetX, offsetY, offsetZ),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(leanPitch, leanYaw, 0, 'YXZ')),
      new THREE.Vector3(1, 1, 1),
    ),
  );
  geom.computeVertexNormals();
  return geom;
}

function buildReedBladeGeometry(): THREE.BufferGeometry {
  // 3-blade V-folded 3D reed tuft fanned 120° apart with varied arch & height
  const blades: readonly [number, number, number, number, number][] = [
    // [length, width, arch, pitch, yaw]
    [0.46, 0.022, 0.24, 0.14, 0.2],
    [0.38, 0.020, 0.28, 0.22, 2.3],
    [0.28, 0.018, 0.30, 0.28, 4.4],
  ];
  const parts = blades.map(([len, w, arch, pitch, yaw]) =>
    buildMiniVFoldedBlade(
      len,
      w,
      4,
      arch,
      0.0055,
      false,
      pitch,
      yaw,
      Math.sin(yaw) * 0.014,
      0,
      Math.cos(yaw) * 0.014,
    ),
  );
  return mergeGeometriesSimple(parts);
}

function buildCreviceMossLeafGeometry(): THREE.BufferGeometry {
  // 5-leaf radiating 3D cupped rosette clinging to stone crevices
  const rng = seededRng(70419);
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 5; i++) {
    const yaw = (i / 5) * Math.PI * 2 + (rng() - 0.5) * 0.32;
    const len = 0.070 + rng() * 0.035;
    const w = 0.032 + rng() * 0.012;
    parts.push(
      buildMiniVFoldedBlade(
        len,
        w,
        3,
        0.16 + rng() * 0.08,
        0.0055,
        true,
        0.74 + rng() * 0.28,
        yaw,
        Math.sin(yaw) * 0.008,
        0.004,
        Math.cos(yaw) * 0.008,
      ),
    );
  }
  return mergeGeometriesSimple(parts);
}

function createContactShadowTexture(): THREE.DataTexture {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / (size - 1)) * 2 - 1;
      const v = (y / (size - 1)) * 2 - 1;
      const r = Math.hypot(u, v);
      const a = Math.max(0, 1 - r);
      const alpha = Math.pow(a, 2.0) * 0.72;
      const idx = (y * size + x) * 4;
      data[idx] = 2;
      data[idx + 1] = 5;
      data[idx + 2] = 10;
      data[idx + 3] = Math.round(alpha * 255);
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

export function createCosmicMicroDetailWorld(maxAniso: number): MicroDetailWorld {
  const group = new THREE.Group();
  group.name = 'Cosmic_Photoreal_MicroDetails';

  const rng = seededRng(20261123);
  const stoneTex = createStonePbrTextures(maxAniso);
  const metalTex = createWeatheredMetalTextures(maxAniso);

  const stoneMat = createPhotorealStoneMaterial('M_Sanctuary_WeatheredStone', 0.92, stoneTex, 0.86);
  const darkSlatePropMat = new THREE.MeshStandardMaterial({
    name: 'M_Sanctuary_TerracottaAmphora',
    color: new THREE.Color('#78523d'),
    map: stoneTex.albedoMap,
    normalMap: stoneTex.normalMap,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: stoneTex.roughnessMap,
    roughness: 0.88,
    metalness: 0.01,
    envMapIntensity: 0.38,
  });
  darkSlatePropMat.customProgramCacheKey = () => 'sanctuary-terracotta-amphora-v2';
  darkSlatePropMat.onBeforeCompile = shader => {
    shader.vertexShader =
      `varying vec3 vAmpWp;\nvarying vec3 vAmpWn;\n` + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <worldpos_vertex>',
      `#include <worldpos_vertex>
      vec4 aWp = vec4(transformed, 1.0);
      vec3 aWn = objectNormal;
      #ifdef USE_INSTANCING
        aWp = instanceMatrix * aWp;
        aWn = mat3(instanceMatrix) * aWn;
      #endif
      vAmpWp = (modelMatrix * aWp).xyz;
      vAmpWn = normalize(mat3(modelMatrix) * aWn);`,
    );
    shader.fragmentShader =
      `varying vec3 vAmpWp;\nvarying vec3 vAmpWn;\n` +
      GLSL_STONE_DETAIL_NORMAL +
      shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      vec3 aN = vAmpWn / max(length(vAmpWn), 0.0001);
      // Wheel-thrown pottery bands + Voronoi hairline cracks + calcareous salt crust + moss + 0..18cm waterline
      float latheBand = 0.90 + 0.14 * sin(vAmpWp.y * 110.0 + stDetNoise3(vAmpWp * 12.0) * 2.0);
      vec2 aVor = stVoronoi3(vAmpWp * 5.2);
      float aCrack = pow(clamp(1.0 - aVor.y * 7.5, 0.0, 1.0), 2.0);
      float limeCrust = smoothstep(0.56, 0.84, stDetNoise3(vAmpWp * 7.5 + 4.1));
      diffuseColor.rgb = mix(diffuseColor.rgb * latheBand, vec3(0.22, 0.19, 0.16), limeCrust * 0.38);
      diffuseColor.rgb *= (1.0 - aCrack * 0.55);
      float aMoss = smoothstep(0.38, 0.80, aN.y) * smoothstep(0.05, 0.18, vAmpWp.y) * smoothstep(0.42, 0.75, stDetNoise3(vAmpWp * 5.0));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.024, 0.068, 0.026), aMoss * 0.72);
      float aWet = 1.0 - smoothstep(0.015, 0.175, vAmpWp.y);
      diffuseColor.rgb *= mix(1.0, 0.38, aWet);`,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
      float aWetR = 1.0 - smoothstep(0.015, 0.175, vAmpWp.y);
      roughnessFactor = mix(clamp(roughnessFactor, 0.84, 0.95), 0.30, aWetR * 0.75);`,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
      float aCamD = length(vViewPosition);
      if (aCamD < 18.0) {
        float aH = evalWorldStoneDetailHeight(vAmpWp * 1.5, aCamD) + sin(vAmpWp.y * 110.0) * 0.12;
        normal = applyWorldDetailBump(-vViewPosition, normal, aH, 0.018 * (1.0 - smoothstep(6.0, 18.0, aCamD)), faceDirection);
      }`,
    );
  };
  const forgedIronMat = new THREE.MeshStandardMaterial({
    name: 'M_Forged_DarkIron',
    color: new THREE.Color('#2c2825'),
    map: metalTex.albedoMap,
    normalMap: metalTex.normalMap,
    normalScale: new THREE.Vector2(1.05, 1.05),
    roughnessMap: metalTex.roughnessMap,
    roughness: 0.72,
    metalness: 0.58,
    envMapIntensity: 0.65,
  });
  const titaniumCableMat = new THREE.MeshStandardMaterial({
    name: 'M_Tension_IronCable',
    color: new THREE.Color('#1d2228'),
    roughness: 0.62,
    metalness: 0.68,
    envMapIntensity: 0.65,
  });

  const dummy = new THREE.Object3D();

  // --- Layer 1: Chipped Weathered Stepped Stone Causeways & Monolith Foundation Plinths (~165 slabs) ---
  const slabGeom = buildChippedSlabGeometry();
  interface SlabPlacement {
    x: number;
    y: number;
    z: number;
    w: number;
    h: number;
    d: number;
    ry: number;
    rx?: number;
    rz?: number;
    topY: number;
  }
  const slabs: SlabPlacement[] = [];

  const pushSlab = (x: number, yBase: number, z: number, w: number, h: number, d: number, ry: number, tilt = 0.03) => {
    const rx = (rng() - 0.5) * tilt;
    const rz = (rng() - 0.5) * tilt;
    slabs.push({ x, y: yBase + h * 0.5, z, w, h, d, ry, rx, rz, topY: yBase + h });
  };

  // Hero Right Shoal Causeway (framing 01 Apps right water without encroaching center Hero Betta corridor)
  const heroRightStepped: readonly [number, number, number, number, number, number, number][] = [
    [2.7, -0.05, -2.1, 1.35, 0.16, 0.95, 0.18],
    [3.4, -0.03, -2.5, 1.45, 0.24, 1.05, -0.12],
    [4.4, -0.05, -3.2, 1.65, 0.19, 1.15, 0.28],
    [5.2, -0.04, -4.1, 1.85, 0.25, 1.25, -0.22],
    [5.6, -0.03, -4.6, 1.25, 0.22, 1.05, 0.45],
    [3.8, -0.06, -5.0, 1.30, 0.15, 0.90, -0.35],
    [4.8, -0.04, -4.2, 0.90, 0.18, 0.88, 0.10],
    [6.1, -0.05, -6.2, 1.70, 0.20, 1.15, 0.30],
    [4.5, -0.06, -6.8, 1.50, 0.15, 1.00, -0.18],
    [3.1, -0.06, -3.7, 1.05, 0.13, 0.85, 0.55],
  ];
  for (const [x, yb, z, w, h, d, ry] of heroRightStepped) pushSlab(x, yb, z, w, h, d, ry);

  // Hero Left Shoal Ledges (peeking along left flank behind/above card edge)
  const heroLeftStepped: readonly [number, number, number, number, number, number, number][] = [
    [-2.7, -0.04, -2.1, 1.18, 0.20, 0.92, -0.24],
    [-3.5, -0.05, -3.0, 1.42, 0.17, 1.04, 0.15],
    [-4.3, -0.04, -4.3, 1.60, 0.24, 1.18, -0.30],
    [-2.6, -0.06, -4.1, 1.10, 0.14, 0.86, 0.42],
    [-5.1, -0.05, -5.6, 1.72, 0.22, 1.24, 0.12],
    [-3.8, -0.06, -6.9, 1.45, 0.16, 1.02, -0.45],
    [-4.9, -0.05, -7.8, 1.55, 0.18, 1.10, 0.26],
  ];
  for (const [x, yb, z, w, h, d, ry] of heroLeftStepped) pushSlab(x, yb, z, w, h, d, ry);

  // Submerged broken stone walkway leading forward to Monolith Sanctuary ([12.2, 0, -4.4])
  const monoAnchors: readonly [number, number, number, number, number, number, number][] = [
    [10.4, -0.03, -2.8, 1.35, 0.22, 1.00, 0.12],
    [13.8, -0.03, -3.5, 1.42, 0.24, 1.08, -0.26],
    [11.38, -0.04, -4.08, 1.30, 0.14, 0.95, 0.08],
    [12.26, -0.04, -4.68, 1.48, 0.16, 1.05, -0.06],
    [13.14, -0.04, -4.22, 1.24, 0.14, 0.92, 0.14],
    [9.4, -0.05, -1.9, 1.18, 0.15, 0.88, 0.34],
    [14.7, -0.05, -5.3, 1.60, 0.19, 1.14, -0.38],
    [11.9, -0.06, -2.0, 1.15, 0.13, 0.84, -0.18],
    [14.5, -0.04, -8.0, 0.95, 0.18, 0.92, 0.22],
    [9.2, -0.04, -9.8, 0.95, 0.18, 0.92, -0.14],
  ];
  for (const [x, yb, z, w, h, d, ry] of monoAnchors) pushSlab(x, yb, z, w, h, d, ry);

  // Astrolabe ([-10.6, 0, -5.2]), School ([-21, 0, -8.5]), Horizon Arch ([31, 0, -11]) stone terraces
  const astroTerraces: readonly [number, number, number, number, number, number, number][] = [
    [-8.8, -0.03, -3.8, 1.32, 0.21, 1.02, -0.22],
    [-12.4, -0.04, -4.9, 1.52, 0.18, 1.12, 0.32],
    [-10.6, -0.05, -5.2, 2.15, 0.13, 2.05, 0.06],
    [-13.2, -0.04, -3.6, 0.96, 0.18, 0.92, -0.15],
    [-5.8, -0.04, -11.2, 0.95, 0.18, 0.92, 0.18],
    // Games shoal
    [-21.5, -0.05, -8.2, 1.75, 0.16, 1.25, 0.24],
    [-19.2, -0.05, -6.5, 1.40, 0.15, 1.05, -0.28],
    // Horizon Arch terraces
    [29.2, -0.03, -8.6, 1.48, 0.22, 1.10, 0.19],
    [32.6, -0.04, -10.8, 1.78, 0.20, 1.28, -0.24],
    [27.0, -0.04, -20.5, 1.05, 0.18, 0.98, 0.14],
    [20.5, -0.04, -17.5, 1.05, 0.18, 0.98, -0.18],
  ];
  for (const [x, yb, z, w, h, d, ry] of astroTerraces) pushSlab(x, yb, z, w, h, d, ry);

  // Additional procedurally scattered irregular stepped sanctuary slabs along flank shoal belts
  const shoalBelts: readonly [number, number, number, number, number][] = [
    // [centerX, centerZ, spreadX, spreadZ, count]
    [4.4, -4.6, 2.5, 3.6, 56],
    [-3.9, -4.5, 2.3, 3.6, 48],
    [12.2, -4.3, 3.5, 3.2, 54],
    [-10.6, -5.2, 3.2, 3.2, 36],
    [-21.2, -7.8, 3.6, 3.2, 32],
    [30.8, -10.4, 3.8, 3.6, 36],
    [6.8, -11.5, 2.4, 2.8, 22],
    [-14.5, -10.2, 2.4, 2.8, 22],
  ];
  for (const [cx, cz, sx, sz, cnt] of shoalBelts) {
    for (let i = 0; i < cnt; i++) {
      const x = cx + (rng() - 0.5) * 2 * sx;
      const z = cz + (rng() - 0.5) * 2 * sz;
      // Preserve clean open reflection corridor near x in [-1.5, 2.1]
      if (x > -1.55 && x < 2.15) continue;
      const w = 0.55 + rng() * 0.95;
      const d = 0.48 + rng() * 0.82;
      const h = 0.08 + rng() * 0.13;
      const yb = -0.055 + rng() * 0.035;
      pushSlab(x, yb, z, w, h, d, rng() * Math.PI * 2, 0.06);
    }
  }

  const slabInst = new THREE.InstancedMesh(slabGeom, stoneMat, slabs.length);
  slabInst.name = 'Weathered_Masonry_Slabs';
  slabInst.castShadow = true;
  slabInst.receiveShadow = true;
  slabInst.frustumCulled = false;

  for (let i = 0; i < slabs.length; i++) {
    const s = slabs[i];
    dummy.position.set(s.x, s.y, s.z);
    dummy.rotation.set(s.rx ?? 0, s.ry, s.rz ?? 0);
    dummy.scale.set(s.w, s.h, s.d);
    dummy.updateMatrix();
    slabInst.setMatrixAt(i, dummy.matrix);
  }
  slabInst.instanceMatrix.needsUpdate = true;
  group.add(slabInst);

  // --- Layer 2: Dense Wet River Pebbles, Angular Basalt Shards & Shoreline Gravel (~1,120 stones) ---
  const cobbleGeom = buildTidalCobbleGeometry();
  const shardGeom = buildAngularShardGeometry();
  const gravelGeom = buildGravelGeometry();

  const COBBLE_COUNT = 680;
  const SHARD_COUNT = 760;
  const GRAVEL_COUNT = 880;

  const cobbleInst = new THREE.InstancedMesh(cobbleGeom, stoneMat, COBBLE_COUNT);
  cobbleInst.name = 'Wet_Tidal_Cobbles';
  cobbleInst.castShadow = true;
  cobbleInst.receiveShadow = true;
  cobbleInst.frustumCulled = false;

  const shardInst = new THREE.InstancedMesh(shardGeom, stoneMat, SHARD_COUNT);
  shardInst.name = 'Angular_Basalt_Shards';
  shardInst.castShadow = true;
  shardInst.receiveShadow = true;
  shardInst.frustumCulled = false;

  const gravelInst = new THREE.InstancedMesh(gravelGeom, stoneMat, GRAVEL_COUNT);
  gravelInst.name = 'Shoreline_Micro_Gravel';
  gravelInst.castShadow = true;
  gravelInst.receiveShadow = true;
  gravelInst.frustumCulled = false;

  const sampleEdgePos = () => {
    const base = slabs[Math.floor(rng() * slabs.length)];
    const angle = rng() * Math.PI * 2;
    const edgeBias = 0.42 + rng() * 0.42;
    const px = base.x + Math.cos(angle) * base.w * edgeBias;
    const pz = base.z + Math.sin(angle) * base.d * edgeBias;
    const onTop = rng() < 0.28;
    const py = onTop ? base.topY - 0.01 : -0.015 + rng() * 0.04;
    return { px, py, pz };
  };

  for (let i = 0; i < COBBLE_COUNT; i++) {
    const { px, py, pz } = sampleEdgePos();
    const r = 0.06 + rng() * 0.13;
    dummy.position.set(px, py + r * 0.18, pz);
    dummy.rotation.set((rng() - 0.5) * 0.35, rng() * Math.PI * 2, (rng() - 0.5) * 0.35);
    dummy.scale.set(r, r * (0.75 + rng() * 0.45), r * (0.8 + rng() * 0.4));
    dummy.updateMatrix();
    cobbleInst.setMatrixAt(i, dummy.matrix);
  }
  cobbleInst.instanceMatrix.needsUpdate = true;

  for (let i = 0; i < SHARD_COUNT; i++) {
    const { px, py, pz } = sampleEdgePos();
    const r = 0.045 + rng() * 0.11;
    dummy.position.set(px, py + r * 0.22, pz);
    dummy.rotation.set((rng() - 0.5) * 0.65, rng() * Math.PI * 2, (rng() - 0.5) * 0.65);
    dummy.scale.set(r, r * (0.7 + rng() * 0.6), r * (0.75 + rng() * 0.45));
    dummy.updateMatrix();
    shardInst.setMatrixAt(i, dummy.matrix);
  }
  shardInst.instanceMatrix.needsUpdate = true;

  for (let i = 0; i < GRAVEL_COUNT; i++) {
    const { px, py, pz } = sampleEdgePos();
    const r = 0.018 + rng() * 0.046;
    dummy.position.set(px, py + r * 0.14, pz);
    dummy.rotation.set(rng() * 0.8, rng() * Math.PI * 2, rng() * 0.8);
    dummy.scale.set(r, r * (0.65 + rng() * 0.5), r * (0.8 + rng() * 0.45));
    dummy.updateMatrix();
    gravelInst.setMatrixAt(i, dummy.matrix);
  }
  gravelInst.instanceMatrix.needsUpdate = true;

  group.add(cobbleInst, shardInst, gravelInst);

  // --- Layer 3: Intricate Multi-Part Forged Iron Sanctuary Lanterns (22 total: 7 tall stems + 15 slab-seated) ---
  const lanternMounts: readonly [number, number, number][] = [
    // Matching all 7 GLB Landmark_LightStem_*_Orb positions
    [4.8, 0.945, -4.2],
    [14.5, 1.645, -8.0],
    [9.2, 1.345, -9.8],
    [-5.8, 1.425, -11.2],
    [-13.2, 1.105, -3.6],
    [20.5, 1.765, -17.5],
    [27.0, 1.545, -20.5],
    // 15 low sanctuary lanterns anchored squarely on top of masonry pedestal slabs across all 5 zones
    [-2.7, 0.26, -2.1],
    [3.4, 0.31, -2.5],
    [5.6, 0.29, -4.6],
    [6.1, 0.25, -6.2],
    [-5.1, 0.27, -5.6],
    [10.4, 0.29, -2.8],
    [13.8, 0.31, -3.5],
    [14.7, 0.24, -5.3],
    [-8.8, 0.28, -3.8],
    [-12.4, 0.24, -4.9],
    [-19.2, 0.20, -6.5],
    [-21.5, 0.21, -8.2],
    [29.2, 0.29, -8.6],
    [32.6, 0.26, -10.8],
    [4.5, 0.19, -6.8],
  ];

  const hoodGeom = new THREE.ConeGeometry(0.14, 0.11, 8);
  const eavesGeom = new THREE.CylinderGeometry(0.16, 0.16, 0.014, 8);
  const finialGeom = new THREE.ConeGeometry(0.022, 0.06, 6);
  const baseCollarGeom = new THREE.CylinderGeometry(0.09, 0.12, 0.08, 8);
  const cageRingGeom = new THREE.TorusGeometry(0.088, 0.006, 6, 12);
  cageRingGeom.rotateX(Math.PI / 2);
  const cageRodGeom = new THREE.CylinderGeometry(0.007, 0.007, 0.20, 6);
  const flameGeom = new THREE.CylinderGeometry(0.009, 0.009, 0.068, 6);
  const lanternGlassGeom = new THREE.CylinderGeometry(0.066, 0.062, 0.145, 14, 1, true);

  const lCount = lanternMounts.length;
  const hoodInst = new THREE.InstancedMesh(hoodGeom, forgedIronMat, lCount);
  const eavesInst = new THREE.InstancedMesh(eavesGeom, forgedIronMat, lCount);
  const finialInst = new THREE.InstancedMesh(finialGeom, forgedIronMat, lCount);
  const collarInst = new THREE.InstancedMesh(baseCollarGeom, forgedIronMat, lCount);
  const ringInst = new THREE.InstancedMesh(cageRingGeom, forgedIronMat, lCount);
  const rodInst = new THREE.InstancedMesh(cageRodGeom, forgedIronMat, lCount * 4);

  const flameMat = new THREE.MeshBasicMaterial({
    name: 'M_Lantern_Filament',
    color: new THREE.Color(1.42, 0.76, 0.30),
  });
  const flameInst = new THREE.InstancedMesh(flameGeom, flameMat, lCount);

  const lanternGlassMat = new THREE.MeshPhysicalMaterial({
    name: 'M_Lantern_GlassChimney',
    color: new THREE.Color('#162632'),
    roughness: 0.03,
    metalness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    reflectivity: 1.0,
    opacity: 0.38,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    envMapIntensity: 2.4,
  });
  const lanternGlassInst = new THREE.InstancedMesh(lanternGlassGeom, lanternGlassMat, lCount);
  lanternGlassInst.frustumCulled = false;
  lanternGlassInst.renderOrder = 2;

  for (const inst of [hoodInst, eavesInst, finialInst, collarInst, ringInst, rodInst]) {
    inst.castShadow = true;
    inst.receiveShadow = true;
    inst.frustumCulled = false;
  }
  flameInst.frustumCulled = false;

  for (let i = 0; i < lCount; i++) {
    const [lx, ly, lz] = lanternMounts[i];
    const yaw = rng() * Math.PI * 0.25;

    dummy.scale.set(1, 1, 1);
    dummy.rotation.set(0, yaw, 0);

    dummy.position.set(lx, ly + 0.115, lz);
    dummy.updateMatrix();
    hoodInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(lx, ly + 0.064, lz);
    dummy.updateMatrix();
    eavesInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(lx, ly + 0.195, lz);
    dummy.updateMatrix();
    finialInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(lx, ly - 0.105, lz);
    dummy.updateMatrix();
    collarInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(lx, ly - 0.01, lz);
    dummy.updateMatrix();
    ringInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(lx, ly - 0.015, lz);
    dummy.updateMatrix();
    flameInst.setMatrixAt(i, dummy.matrix);
    lanternGlassInst.setMatrixAt(i, dummy.matrix);

    for (let r = 0; r < 4; r++) {
      const a = yaw + (r * Math.PI) / 2 + Math.PI / 4;
      dummy.position.set(lx + Math.cos(a) * 0.088, ly - 0.015, lz + Math.sin(a) * 0.088);
      dummy.rotation.set(0, a, 0);
      dummy.updateMatrix();
      rodInst.setMatrixAt(i * 4 + r, dummy.matrix);
    }
  }
  for (const inst of [hoodInst, eavesInst, finialInst, collarInst, ringInst, rodInst, flameInst, lanternGlassInst]) {
    inst.instanceMatrix.needsUpdate = true;
  }
  group.add(hoodInst, eavesInst, finialInst, collarInst, ringInst, rodInst, flameInst, lanternGlassInst);

  // --- Layer 4: Sanctuary Shoreline Props (68 Ceramic Amphorae, 112 Rune Tablets/Cairns, 28 Mooring Bollards) ---
  const amphoraGeom = buildAmphoraGeometry();
  const baseAmphoraSpecs: readonly [number, number, number, number, number][] = [
    // [x, yBase, z, scale, tilt]
    [2.65, 0.105, -2.05, 1.0, 0.04],
    [2.84, 0.105, -2.22, 0.82, 0.12],
    [3.65, 0.205, -2.42, 1.08, -0.05],
    [3.82, 0.205, -2.58, 0.78, 0.22],
    [5.35, 0.185, -4.45, 1.04, 0.06],
    [5.18, 0.205, -3.98, 0.88, -0.08],
    [-2.52, 0.155, -2.20, 0.96, 0.05],
    [-2.78, 0.155, -1.96, 0.80, -0.14],
    [-4.18, 0.195, -4.18, 1.10, 0.03],
    [10.62, 0.185, -2.95, 1.02, -0.04],
    [10.80, 0.185, -2.75, 0.84, 0.09],
    [13.62, 0.205, -3.72, 1.06, 0.04],
    [14.48, 0.135, -5.18, 0.94, -0.11],
    [-8.95, 0.175, -3.95, 1.02, 0.05],
    [-8.74, 0.175, -3.65, 0.82, 0.18],
    [29.40, 0.185, -8.45, 1.08, -0.04],
  ];
  const amphoraSpecs: [number, number, number, number, number][] = [...baseAmphoraSpecs];
  for (let ai = 0; ai < 52; ai++) {
    const slab = slabs[(ai * 5 + 3) % slabs.length];
    const ang = rng() * Math.PI * 2;
    const rad = 0.12 + rng() * 0.24;
    const ax = slab.x + Math.cos(ang) * Math.min(slab.w, 1.2) * rad;
    const az = slab.z + Math.sin(ang) * Math.min(slab.d, 1.2) * rad;
    const asc = 0.68 + rng() * 0.52;
    const atilt = rng() < 0.24 ? (rng() < 0.5 ? 1.28 : -1.28) : (rng() - 0.5) * 0.18;
    const ay = Math.abs(atilt) > 0.8 ? slab.topY + 0.055 * asc : slab.topY - 0.005;
    amphoraSpecs.push([ax, ay, az, asc, atilt]);
  }
  const amphoraInst = new THREE.InstancedMesh(amphoraGeom, darkSlatePropMat, amphoraSpecs.length);
  amphoraInst.name = 'Sanctuary_Offering_Amphorae';
  amphoraInst.castShadow = true;
  amphoraInst.receiveShadow = true;
  amphoraInst.frustumCulled = false;

  for (let i = 0; i < amphoraSpecs.length; i++) {
    const [ax, ay, az, sc, tilt] = amphoraSpecs[i];
    dummy.position.set(ax, ay, az);
    dummy.rotation.set(tilt, rng() * Math.PI * 2, tilt * 0.5);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    amphoraInst.setMatrixAt(i, dummy.matrix);
  }
  amphoraInst.instanceMatrix.needsUpdate = true;

  // Carved stone rune-tablets & miniature cairn stones (~42)
  const tabletSpecs: readonly [number, number, number, number, number, number][] = [
    [3.12, 0.21, -2.62, 0.16, 0.22, 0.05],
    [3.24, 0.21, -2.68, 0.13, 0.17, 0.045],
    [4.12, 0.14, -3.15, 0.19, 0.26, 0.055],
    [4.95, 0.21, -4.05, 0.15, 0.21, 0.05],
    [5.85, 0.19, -4.75, 0.17, 0.24, 0.05],
    [-2.92, 0.16, -2.28, 0.16, 0.22, 0.05],
    [-3.45, 0.12, -3.15, 0.19, 0.25, 0.055],
    [-4.45, 0.20, -4.45, 0.18, 0.23, 0.05],
    [10.22, 0.19, -2.62, 0.18, 0.26, 0.055],
    [11.42, 0.10, -3.92, 0.16, 0.22, 0.05],
    [12.35, 0.12, -4.55, 0.17, 0.25, 0.055],
    [13.95, 0.21, -3.35, 0.16, 0.23, 0.05],
    [-8.65, 0.18, -3.92, 0.16, 0.23, 0.05],
    [-10.45, 0.08, -5.05, 0.19, 0.26, 0.055],
    [29.05, 0.19, -8.82, 0.17, 0.24, 0.05],
    [32.45, 0.16, -10.65, 0.20, 0.28, 0.06],
  ];
  const TABLET_TOTAL = 112;
  const tabletInst = new THREE.InstancedMesh(slabGeom, stoneMat, TABLET_TOTAL);
  tabletInst.name = 'Carved_Rune_Tablets';
  tabletInst.castShadow = true;
  tabletInst.receiveShadow = true;
  tabletInst.frustumCulled = false;

  for (let i = 0; i < TABLET_TOTAL; i++) {
    if (i < tabletSpecs.length) {
      const [tx, ty, tz, tw, th, td] = tabletSpecs[i];
      dummy.position.set(tx, ty + th * 0.45, tz);
      dummy.rotation.set((rng() - 0.5) * 0.22, rng() * Math.PI, (rng() - 0.5) * 0.26);
      dummy.scale.set(tw, th, td);
    } else {
      const base = slabs[i % slabs.length];
      const tw = 0.10 + rng() * 0.13;
      const th = 0.05 + rng() * 0.15;
      const td = 0.09 + rng() * 0.11;
      dummy.position.set(
        base.x + (rng() - 0.5) * base.w * 0.52,
        base.topY + th * 0.42,
        base.z + (rng() - 0.5) * base.d * 0.52,
      );
      dummy.rotation.set((rng() - 0.5) * 0.16, rng() * Math.PI, (rng() - 0.5) * 0.16);
      dummy.scale.set(tw, th, td);
    }
    dummy.updateMatrix();
    tabletInst.setMatrixAt(i, dummy.matrix);
  }
  tabletInst.instanceMatrix.needsUpdate = true;

  // Riveted dark titanium mooring bollards & structural cleats (28)
  const bollardSpecs: readonly [number, number, number][] = [
    [-4.2, 0.20, -4.4],
    [-2.4, 0.16, -1.9],
    [-5.0, 0.18, -5.8],
    [2.45, 0.11, -1.95],
    [3.85, 0.20, -2.75],
    [6.05, 0.15, -6.05],
    [4.65, 0.14, -6.65],
    [9.35, 0.10, -1.85],
    [10.65, 0.19, -3.15],
    [14.85, 0.15, -5.45],
    // Monolith Slabs A / B / C plinth tension-cable anchor cleats
    [10.75, 0.10, -3.55],
    [11.82, 0.10, -3.45],
    [11.42, 0.10, -5.05],
    [12.92, 0.12, -5.18],
    [13.68, 0.10, -3.88],
    [13.45, 0.10, -4.75],
    // Astrolabe, Arcade & Horizon Arch cleats
    [-8.55, 0.18, -3.55],
    [-12.25, 0.14, -4.75],
    [-13.45, 0.15, -3.85],
    [-18.85, 0.12, -6.25],
    [-21.85, 0.12, -8.45],
    [-23.20, 0.11, -7.15],
    [28.95, 0.19, -8.35],
    [32.35, 0.16, -10.55],
    [27.25, 0.15, -20.2],
    [20.75, 0.15, -17.2],
    [34.10, 0.14, -9.85],
    [26.80, 0.14, -9.45],
  ];
  const bollardPostGeom = new THREE.CylinderGeometry(0.036, 0.044, 0.24, 8);
  const bollardFlangeGeom = new THREE.CylinderGeometry(0.075, 0.082, 0.032, 6);
  const bollardCapGeom = new THREE.CylinderGeometry(0.048, 0.048, 0.024, 8);

  const bCount = bollardSpecs.length;
  const bollardPostInst = new THREE.InstancedMesh(bollardPostGeom, forgedIronMat, bCount);
  const bollardFlangeInst = new THREE.InstancedMesh(bollardFlangeGeom, forgedIronMat, bCount);
  const bollardCapInst = new THREE.InstancedMesh(bollardCapGeom, forgedIronMat, bCount);

  for (let i = 0; i < bCount; i++) {
    const [bx, by, bz] = bollardSpecs[i];
    const rot = rng() * Math.PI;
    dummy.scale.set(1, 1, 1);
    dummy.rotation.set(0, rot, 0);

    dummy.position.set(bx, by + 0.12, bz);
    dummy.updateMatrix();
    bollardPostInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(bx, by + 0.016, bz);
    dummy.updateMatrix();
    bollardFlangeInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(bx, by + 0.248, bz);
    dummy.updateMatrix();
    bollardCapInst.setMatrixAt(i, dummy.matrix);
  }
  for (const inst of [bollardPostInst, bollardFlangeInst, bollardCapInst]) {
    inst.castShadow = true;
    inst.receiveShadow = true;
    inst.frustumCulled = false;
    inst.instanceMatrix.needsUpdate = true;
  }

  group.add(amphoraInst, tabletInst, bollardPostInst, bollardFlangeInst, bollardCapInst);

  // --- Layer 5: Sagged Catenary Chains / Guide Wires & Monolith Structural Tension Cables (1 merged mesh) ---
  const cableParts: THREE.BufferGeometry[] = [];
  const cableLinks: readonly [THREE.Vector3, THREE.Vector3, number, number][] = [
    // Hero flanks connecting lanterns & mooring bollards
    [new THREE.Vector3(-4.2, 0.34, -4.4), new THREE.Vector3(-2.7, 0.31, -2.1), 0.16, 0.008],
    [new THREE.Vector3(-2.7, 0.29, -2.1), new THREE.Vector3(-2.4, 0.30, -1.9), 0.05, 0.007],
    [new THREE.Vector3(2.45, 0.26, -1.95), new THREE.Vector3(3.4, 0.36, -2.5), 0.09, 0.008],
    [new THREE.Vector3(3.4, 0.34, -2.5), new THREE.Vector3(3.85, 0.34, -2.75), 0.06, 0.007],
    [new THREE.Vector3(3.4, 0.36, -2.5), new THREE.Vector3(4.8, 0.62, -4.2), 0.18, 0.008],
    [new THREE.Vector3(4.8, 0.62, -4.2), new THREE.Vector3(5.6, 0.34, -4.6), 0.10, 0.008],
    [new THREE.Vector3(5.6, 0.34, -4.6), new THREE.Vector3(6.05, 0.29, -6.05), 0.12, 0.008],
    // Monolith Sanctuary front bollards & lanterns
    [new THREE.Vector3(9.35, 0.24, -1.85), new THREE.Vector3(10.4, 0.34, -2.8), 0.10, 0.008],
    [new THREE.Vector3(10.4, 0.34, -2.8), new THREE.Vector3(10.65, 0.32, -3.15), 0.05, 0.007],
    [new THREE.Vector3(13.8, 0.36, -3.5), new THREE.Vector3(13.68, 0.24, -3.88), 0.05, 0.007],
    // Diagonal precision tension guy-wires anchoring GlassMonoliths Slabs A / B / C to plinth cleats
    [new THREE.Vector3(11.38, 1.85, -4.08), new THREE.Vector3(10.75, 0.26, -3.55), 0.02, 0.006],
    [new THREE.Vector3(11.38, 1.62, -4.08), new THREE.Vector3(11.42, 0.26, -5.05), 0.02, 0.006],
    [new THREE.Vector3(12.26, 2.28, -4.68), new THREE.Vector3(11.82, 0.26, -3.45), 0.03, 0.006],
    [new THREE.Vector3(12.26, 2.20, -4.68), new THREE.Vector3(12.92, 0.28, -5.18), 0.03, 0.006],
    [new THREE.Vector3(13.14, 1.48, -4.22), new THREE.Vector3(13.68, 0.26, -3.88), 0.02, 0.006],
    [new THREE.Vector3(13.14, 1.42, -4.22), new THREE.Vector3(13.45, 0.26, -4.75), 0.02, 0.006],
    // Astrolabe & Arch perimeter guide lines
    [new THREE.Vector3(-8.55, 0.32, -3.55), new THREE.Vector3(-8.8, 0.33, -3.8), 0.05, 0.007],
    [new THREE.Vector3(-13.2, 0.85, -3.6), new THREE.Vector3(-12.25, 0.28, -4.75), 0.14, 0.008],
    [new THREE.Vector3(28.95, 0.34, -8.35), new THREE.Vector3(29.2, 0.34, -8.6), 0.05, 0.007],
  ];
  for (const [p0, p1, sag, rad] of cableLinks) {
    cableParts.push(buildCatenaryTubeGeometry(p0, p1, sag, rad, 14));
  }
  const cableMergedGeom = mergeGeometriesSimple(cableParts);
  const cableMesh = new THREE.Mesh(cableMergedGeom, titaniumCableMat);
  cableMesh.name = 'Catenary_Guide_Cables';
  cableMesh.castShadow = true;
  cableMesh.receiveShadow = true;
  cableMesh.frustumCulled = false;
  group.add(cableMesh);

  // --- Layer 6: Backlit Translucent Coastal Reeds & Crevice Moss Fronds (~1,450 instances) ---
  const reedGeom = buildReedBladeGeometry();
  const mossGeom = buildCreviceMossLeafGeometry();

  const foliageSharedUniforms = {
    uTime: { value: 0 },
    uRainMix: { value: 0 },
  };

  const buildFoliageShader = (isMoss: boolean) =>
    new THREE.ShaderMaterial({
      name: isMoss ? 'M_CreviceMoss_SSS' : 'M_CoastalReed_SSS',
      side: THREE.DoubleSide,
      uniforms: foliageSharedUniforms,
      vertexShader: /* glsl */ `
        uniform float uTime;
        uniform float uRainMix;

        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;
        varying float vHeightFrac;
        varying float vInstSeed;

        void main() {
          vUv = uv;
          vec3 pos = position;
          vec4 instOrigin = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          vInstSeed = fract(sin(dot(instOrigin.xz, vec2(12.9898, 78.233))) * 43758.5453);
          float phase = instOrigin.x * 1.9 + instOrigin.z * 2.3 + vInstSeed * 6.28;
          float maxH = ${isMoss ? '0.105' : '0.46'};
          float hFrac = clamp(pos.y / maxH, 0.0, 1.0);
          vHeightFrac = hFrac;

          float swayWeight = hFrac * hFrac;
          float gust = 1.0 + uRainMix * 0.65;
          pos.x += sin(uTime * 1.65 + phase) * (0.042 * gust) * swayWeight;
          pos.z += cos(uTime * 1.35 + phase * 1.3) * (0.032 * gust) * swayWeight;

          vec4 wp = modelMatrix * instanceMatrix * vec4(pos, 1.0);
          vWorldPos = wp.xyz;
          vWorldNormal = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uRainMix;

        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;
        varying float vHeightFrac;
        varying float vInstSeed;

        void main() {
          vec3 N = vWorldNormal / max(length(vWorldNormal), 0.0001);
          if (!gl_FrontFacing) N = -N;
          vec3 V = normalize(cameraPosition - vWorldPos);
          vec3 sunL = normalize(vec3(0.68, 0.32, -0.66));
          vec3 coronaL = normalize(vec3(0.26, 0.24, -0.94));

          // Nearest sanctuary lantern positions driving warm albedo-modulated botanical glow
          vec2 xz = vWorldPos.xz;
          float lNear =
            exp(-dot(xz - vec2(3.4, -2.5), xz - vec2(3.4, -2.5)) * 0.42) +
            exp(-dot(xz - vec2(-2.7, -2.1), xz - vec2(-2.7, -2.1)) * 0.42) +
            exp(-dot(xz - vec2(4.8, -4.2), xz - vec2(4.8, -4.2)) * 0.32) +
            exp(-dot(xz - vec2(5.6, -4.6), xz - vec2(5.6, -4.6)) * 0.32) +
            exp(-dot(xz - vec2(10.4, -2.8), xz - vec2(10.4, -2.8)) * 0.36) +
            exp(-dot(xz - vec2(13.8, -3.5), xz - vec2(13.8, -3.5)) * 0.36) +
            exp(-dot(xz - vec2(-8.8, -3.8), xz - vec2(-8.8, -3.8)) * 0.36);
          lNear = clamp(lNear, 0.0, 1.2);

          float fres = pow(max(1.0 - clamp(abs(dot(N, V)), 0.0, 1.0), 0.0), 2.1);
          float backSss = pow(clamp(dot(-sunL, V), 0.0, 1.0), 3.0) * 0.45 + fres * 0.40;
          float rootAo = smoothstep(0.0, 0.34, vHeightFrac);

          float across = abs(vUv.x * 2.0 - 1.0);
          float midrib = 1.0 - smoothstep(0.0, 0.24, across);

          vec3 pine = vec3(0.012, 0.032, 0.014);
          vec3 olive = vec3(0.028, 0.048, 0.016);
          vec3 straw = vec3(0.056, 0.044, 0.018);

          vec3 baseDark = mix(pine, olive, smoothstep(0.15, 0.70, vInstSeed));
          float dryMask = ${isMoss ? '0.0' : 'smoothstep(0.74, 0.90, vInstSeed)'};
          baseDark = mix(baseDark, straw * 0.58, dryMask);
          vec3 tipCol = mix(baseDark * 1.50, straw * 1.15, dryMask * 0.78 + vHeightFrac * 0.20);

          float reedStriation = 0.90 + 0.20 * sin(vUv.x * 42.0);
          vec3 albedo = mix(baseDark, tipCol, vHeightFrac * 0.84) * (1.0 + midrib * 0.18) * reedStriation * mix(0.18, 1.0, rootAo);
          float goboPool = smoothstep(-0.22, 0.72, sin(xz.x * 0.44 + xz.y * 0.36 + 0.75) * cos(xz.y * 0.34 - xz.x * 0.28 + 0.32));
          vec3 color = albedo * (0.28 + 0.48 * max(dot(N, sunL), 0.0)) * mix(0.45, 1.32, goboPool);
          color += mix(tipCol * 1.35, vec3(0.08, 0.24, 0.09), 0.40) * backSss * 0.48 * (0.30 + 0.95 * goboPool) * vHeightFrac;

          // Subtle natural matte botanical cuticle sheen (zero plastic mirror glare!)
          float velvetSheen = pow(max(1.0 - clamp(abs(dot(N, V)), 0.0, 1.0), 0.0), 3.4) * (${isMoss ? '0.06' : '0.16'}) * mix(1.0, 1.45, uRainMix);
          color += vec3(0.16, 0.38, 0.46) * velvetSheen * (0.35 + 0.65 * vHeightFrac);
          color += albedo * vec3(1.55, 1.05, 0.45) * lNear * (0.32 + 0.68 * fres) * (0.25 + 0.75 * vHeightFrac);

          float camD = length(cameraPosition - vWorldPos);
          float fogDensity = mix(0.0105, 0.0145, uRainMix);
          float fogFactor = 1.0 - exp(-fogDensity * fogDensity * camD * camD);
          vec3 fogCol = vec3(0.022, 0.078, 0.105);
          color = mix(color, fogCol, clamp(fogFactor, 0.0, 0.92));

          gl_FragColor = vec4(color, 1.0);
        }
      `,
    });

  const reedMat = buildFoliageShader(false);
  const mossMat = buildFoliageShader(true);

  const REED_COUNT = 1680;
  const MOSS_COUNT = 1120;

  const reedInst = new THREE.InstancedMesh(reedGeom, reedMat, REED_COUNT);
  reedInst.name = 'Coastal_Reeds_Backlit';
  reedInst.frustumCulled = false;

  const mossInst = new THREE.InstancedMesh(mossGeom, mossMat, MOSS_COUNT);
  mossInst.name = 'Crevice_Moss_Fronds';
  mossInst.frustumCulled = false;

  // Place reeds in coherent natural clumps tucked beside stone slab edges & pebble seams
  const reedClumpCenters = slabs.slice(0, Math.min(slabs.length, 128));
  for (let i = 0; i < REED_COUNT; i++) {
    const clump = reedClumpCenters[Math.floor((i / REED_COUNT) * reedClumpCenters.length)];
    const a = (i % 7) * 0.9 + (rng() - 0.5) * 0.5;
    const ox = Math.cos(a) * clump.w * (0.38 + rng() * 0.20);
    const oz = Math.sin(a) * clump.d * (0.38 + rng() * 0.20);
    const baseH = -0.02 + rng() * 0.08;
    const hScale = 0.62 + rng() * 0.92;
    dummy.position.set(clump.x + ox, baseH, clump.z + oz);
    dummy.rotation.set((rng() - 0.5) * 0.34, rng() * Math.PI * 2, (rng() - 0.5) * 0.34);
    dummy.scale.set(0.8 + rng() * 0.6, hScale, 1);
    dummy.updateMatrix();
    reedInst.setMatrixAt(i, dummy.matrix);
  }
  reedInst.instanceMatrix.needsUpdate = true;

  for (let i = 0; i < MOSS_COUNT; i++) {
    const base = slabs[i % slabs.length];
    const angle = rng() * Math.PI * 2;
    const dist = 0.25 + rng() * 0.24;
    dummy.position.set(
      base.x + Math.cos(angle) * base.w * dist,
      base.topY - 0.015,
      base.z + Math.sin(angle) * base.d * dist,
    );
    dummy.rotation.set(-0.35 + rng() * 0.55, rng() * Math.PI * 2, (rng() - 0.5) * 0.45);
    const s = 0.65 + rng() * 0.85;
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    mossInst.setMatrixAt(i, dummy.matrix);
  }
  mossInst.instanceMatrix.needsUpdate = true;
  group.add(reedInst, mossInst);

  // --- Layer 7: Grounding Waterline Contact-AO Rings (y = 0.004) ---
  const aoTex = createContactShadowTexture();
  const aoGeom = new THREE.PlaneGeometry(1, 1);
  aoGeom.rotateX(-Math.PI / 2);
  const aoMat = new THREE.MeshBasicMaterial({
    name: 'M_Waterline_ContactAO',
    map: aoTex,
    transparent: true,
    depthWrite: false,
  });

  const aoInst = new THREE.InstancedMesh(aoGeom, aoMat, slabs.length);
  aoInst.name = 'Waterline_Contact_AO';
  aoInst.renderOrder = 1;
  aoInst.frustumCulled = false;

  for (let i = 0; i < slabs.length; i++) {
    const s = slabs[i];
    dummy.position.set(s.x, 0.004, s.z);
    dummy.rotation.set(0, s.ry, 0);
    dummy.scale.set(s.w * 1.48, 1, s.d * 1.48);
    dummy.updateMatrix();
    aoInst.setMatrixAt(i, dummy.matrix);
  }
  aoInst.instanceMatrix.needsUpdate = true;
  group.add(aoInst);

  return {
    group,
    update(time: number, rainMix: number) {
      foliageSharedUniforms.uTime.value = time;
      foliageSharedUniforms.uRainMix.value = rainMix;

      // Subtle organic oil/filament flicker across the warm sanctuary lanterns
      const pulse = 0.92 + 0.08 * Math.sin(time * 5.7) + 0.04 * Math.cos(time * 13.3);
      flameMat.color.setRGB(1.42 * pulse, 0.76 * pulse, 0.30 * pulse);
    },
    dispose() {
      slabGeom.dispose();
      cobbleGeom.dispose();
      shardGeom.dispose();
      gravelGeom.dispose();
      hoodGeom.dispose();
      eavesGeom.dispose();
      finialGeom.dispose();
      baseCollarGeom.dispose();
      cageRingGeom.dispose();
      cageRodGeom.dispose();
      flameGeom.dispose();
      lanternGlassGeom.dispose();
      amphoraGeom.dispose();
      bollardPostGeom.dispose();
      bollardFlangeGeom.dispose();
      bollardCapGeom.dispose();
      cableMergedGeom.dispose();
      reedGeom.dispose();
      mossGeom.dispose();
      aoGeom.dispose();

      stoneMat.dispose();
      darkSlatePropMat.dispose();
      forgedIronMat.dispose();
      titaniumCableMat.dispose();
      flameMat.dispose();
      lanternGlassMat.dispose();
      reedMat.dispose();
      mossMat.dispose();
      aoMat.dispose();
      aoTex.dispose();
      stoneTex.dispose();
      metalTex.dispose();
    },
  };
}
