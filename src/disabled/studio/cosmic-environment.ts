import * as THREE from 'three';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { createPhotorealStoneMaterial, createStonePbrTextures } from './cosmic-micro-details';

export interface SectionMood {
  tint: THREE.Color;
  accent: THREE.Color;
  horizonGlow: THREE.Color;
  fogColor: THREE.Color;
}

export const SECTION_MOODS: readonly SectionMood[] = [
  {
    // 01 Apps (Hero Glass Betta) — Deep oceanic-teal sanctuary haze with warm coral-poppy & golden stamen accents
    tint: new THREE.Color('#0a2a3c'),
    accent: new THREE.Color('#ff6e48'),
    horizonGlow: new THREE.Color('#0b2d40'),
    fogColor: new THREE.Color('#051924'),
  },
  {
    // 02 Web (Glass Monoliths) — Submerged temple teal with warm coral-amber botanical contrast
    tint: new THREE.Color('#0a2c3f'),
    accent: new THREE.Color('#ff764c'),
    horizonGlow: new THREE.Color('#0b2f44'),
    fogColor: new THREE.Color('#051b27'),
  },
  {
    // 03 Games (Fish School) — Deep sanctuary cyan-teal & honey-coral glow
    tint: new THREE.Color('#0b263a'),
    accent: new THREE.Color('#ff7c44'),
    horizonGlow: new THREE.Color('#0c2a40'),
    fogColor: new THREE.Color('#051824'),
  },
  {
    // 04 About (Astrolabe) — Coastal oceanic-teal & warm honey-gold lupine glow
    tint: new THREE.Color('#0a2838'),
    accent: new THREE.Color('#ffa054'),
    horizonGlow: new THREE.Color('#0b2c3e'),
    fogColor: new THREE.Color('#051822'),
  },
  {
    // 05 Contact (Horizon Arch) — Eventide sanctuary teal with salmon-coral horizon warmth
    tint: new THREE.Color('#0a273a'),
    accent: new THREE.Color('#ff6c56'),
    horizonGlow: new THREE.Color('#0b2b40'),
    fogColor: new THREE.Color('#051824'),
  },
];

// Aligned with Blender Sun_MoonKey for water glints and lighting balance
export const SUN_DIR_WORLD = new THREE.Vector3(0.68, 0.32, -0.66).normalize();
// Grazing 38% crescent illumination across Planet_Main revealing swirling cloud belts & ring umbra
export const PLANET_SUN_DIR = new THREE.Vector3(0.84, 0.28, -0.46).normalize();
export const PLANET_DIR_WORLD = new THREE.Vector3(66, 26, -180).normalize();

const GLSL_NOISE_LIB = /* glsl */ `
  float hash31(vec3 p) {
    p = fract(p * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yxz + 33.33);
    return fract((p.x + p.y) * p.z);
  }

  float hash21(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  vec2 hash22(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.xx + p3.yz) * p3.zy);
  }

  float noise3(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);

    float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
    float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
    float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
    float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
    float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
    float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
    float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
    float n111 = hash31(i + vec3(1.0, 1.0, 1.0));

    float nx00 = mix(n000, n100, u.x);
    float nx10 = mix(n010, n110, u.x);
    float nx01 = mix(n001, n101, u.x);
    float nx11 = mix(n011, n111, u.x);

    float nxy0 = mix(nx00, nx10, u.y);
    float nxy1 = mix(nx01, nx11, u.y);
    return mix(nxy0, nxy1, u.z);
  }

  float noise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm3(vec3 p) {
    float val = 0.0;
    float amp = 0.5;
    mat3 rot = mat3(
      0.80, -0.48,  0.36,
      0.36,  0.86,  0.35,
     -0.48, -0.15,  0.86
    );
    for (int i = 0; i < 6; i++) {
      val += amp * noise3(p);
      p = rot * (p * 2.08 + vec3(11.3, 7.1, 19.7));
      amp *= 0.48;
    }
    return val;
  }

  float fbm2(vec2 p) {
    float val = 0.0;
    float amp = 0.5;
    mat2 rot = mat2(0.82, -0.57, 0.57, 0.82);
    for (int i = 0; i < 5; i++) {
      val += amp * noise2(p);
      p = rot * (p * 2.06) + vec2(17.1, 31.7);
      amp *= 0.48;
    }
    return val;
  }

  float smoothFbm3(vec3 p) {
    mat3 rot = mat3(
      0.80, -0.48,  0.36,
      0.36,  0.86,  0.35,
     -0.48, -0.15,  0.86
    );
    return 0.64 * noise3(p) + 0.36 * noise3(rot * (p * 1.95 + vec3(7.3, 4.1, 11.7)));
  }

  float smoothFbm2(vec2 p) {
    mat2 rot = mat2(0.82, -0.57, 0.57, 0.82);
    return 0.65 * noise2(p) + 0.35 * noise2(rot * (p * 1.92) + vec2(11.3, 19.7));
  }

  float sq(float x) {
    return x * x;
  }

  float safePow(float x, float e) {
    return pow(max(x, 0.0001), e);
  }
`;

function createSkyUniforms(envBoost: number) {
  return {
    uTime: { value: 0 },
    uRainMix: { value: 0 },
    uMoodTint: { value: SECTION_MOODS[0].tint.clone() },
    uMoodAccent: { value: SECTION_MOODS[0].accent.clone() },
    uHorizonGlow: { value: SECTION_MOODS[0].horizonGlow.clone() },
    uPlanetDir: { value: PLANET_DIR_WORLD.clone() },
    uEnvBoost: { value: envBoost },
  };
}

function buildSkyShaderMaterial(envBoost: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name: envBoost > 0.5 ? 'CosmicSkyEnvDome' : 'CosmicSkyDome',
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: createSkyUniforms(envBoost),
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uRainMix;
      uniform vec3 uMoodTint;
      uniform vec3 uMoodAccent;
      uniform vec3 uHorizonGlow;
      uniform vec3 uPlanetDir;
      uniform float uEnvBoost;

      varying vec3 vWorldDir;

      ${GLSL_NOISE_LIB}

      void main() {
        vec3 dir = normalize(vWorldDir);
        float elev = dir.y;
        float upElev = max(elev, 0.0);

        // Deep cosmic velvet zenith -> ink-indigo mid-sky -> restrained low horizon mist
        vec3 zenith = vec3(0.0009, 0.0032, 0.0088);
        vec3 midSky = mix(vec3(0.0024, 0.0085, 0.019), uMoodTint * 0.18, 0.35);
        vec3 baseSky = mix(uHorizonGlow * 0.42, midSky, smoothstep(0.0, 0.14, upElev));
        baseSky = mix(baseSky, zenith, smoothstep(0.11, 0.62, upElev));

        // Ultra-low horizon airglow strictly near street level so upper sky stays true outer space
        float airglow = exp(-abs(elev - 0.008) * 26.0);
        vec3 airglowCol = mix(uHorizonGlow * 0.58, uMoodAccent * 0.14, 0.14);
        baseSky += airglowCol * airglow * mix(0.15, 0.10, uRainMix);

        // Sweeping Galactic Arch & Great Rift Dust Lanes spanning both -X/-Z (03/04) and +X/-Z (01/02/05)
        vec3 galNormal = normalize(vec3(-0.34, 0.82, 0.46));
        vec3 galCoreDir = normalize(vec3(0.12, 0.30, -0.94));
        float warpCoord = smoothFbm3(dir * 1.85 + vec3(0.0, uTime * 0.0022, 0.0));
        float galPlane = dot(dir, galNormal) + (warpCoord - 0.5) * 0.24;
        float bandCore = exp(-sq(galPlane * 4.4));
        float bandMid = exp(-sq(galPlane * 2.15));
        float bandWide = exp(-sq(galPlane * 1.05));
        float coreLong = 0.58 + 0.42 * safePow(max(dot(dir, galCoreDir), 0.0), 1.6);

        float cloudA = fbm3(dir * 2.65 + vec3(warpCoord * 0.95, -uTime * 0.0014, 1.3));
        float cloudB = fbm3(dir * 5.4 + vec3(3.1, 6.4, -2.2));
        float knotField = smoothFbm3(dir * 9.2 - vec3(1.7, -3.4, 4.8));

        // High-contrast Great Rift dark absorbing dust lane down the luminous galactic spine
        float riftNoise = fbm3(dir * 4.2 + vec3(galPlane * 3.1, warpCoord * 1.1, -2.4));
        float riftSpine = exp(-sq((galPlane - (riftNoise - 0.5) * 0.11) * 14.5));
        float darkRift = clamp(riftSpine * smoothstep(0.34, 0.72, riftNoise) * 0.86, 0.0, 0.88);
        float dustLane = 1.0 - darkRift;

        float mwEnv = smoothstep(-0.03, 0.07, elev);
        float nebDetail = 0.62 * cloudA + 0.38 * cloudB;
        float mwStructure = (
          bandCore * (0.62 + 0.68 * nebDetail) * coreLong +
          bandMid * (0.24 + 0.34 * cloudA) +
          bandWide * (0.07 + 0.10 * cloudB)
        ) * mwEnv;
        float mwGlow = mwStructure * dustLane;

        // Multi-wavelength astrophotography palette: champagne star-core, O-III sapphire-cyan, deep indigo, subtle H-alpha
        vec3 colIndigo = mix(vec3(0.018, 0.048, 0.155), uMoodTint * 0.65, 0.28);
        vec3 colViolet = vec3(0.068, 0.046, 0.185);
        vec3 colCyanO3 = vec3(0.048, 0.265, 0.425);
        vec3 colStarGold = vec3(0.32, 0.265, 0.215);
        vec3 colHAlpha = mix(vec3(0.28, 0.085, 0.155), uMoodAccent * 0.34, 0.25);

        vec3 mwColor = mix(colIndigo, colViolet, smoothstep(0.26, 0.70, cloudA));
        mwColor = mix(mwColor, colCyanO3, smoothstep(0.34, 0.78, cloudB) * 0.76);
        mwColor = mix(mwColor, colStarGold, bandCore * smoothstep(0.38, 0.80, nebDetail) * coreLong * 0.80);
        float hAlphaKnots = bandCore * smoothstep(0.64, 0.90, knotField) * dustLane;
        mwColor += colHAlpha * hAlphaKnots * 0.42;
        mwColor *= mix(1.0, 0.34, uRainMix);

        baseSky += mwColor * mwGlow * mix(0.58, 0.78, uEnvBoost);
        // Subtle dark dust silhouette extinction against background haze
        baseSky *= mix(1.0, 0.38, darkRift * bandCore * mwEnv);

        // Fine filamentary sapphire-cyan & violet nebula wisps in northwest (-X/-Z) sky for 03 Games & 04 About
        vec3 nwNebDir = normalize(vec3(-0.46, 0.22, -0.86));
        float nwProx = max(dot(dir, nwNebDir), 0.0);
        float nwMask = safePow(nwProx, 8.5) * smoothstep(0.03, 0.14, elev);
        if (nwMask > 0.002) {
          float veilFbm = fbm3(dir * 9.5 + vec3(-2.4, 4.1, 1.9));
          float filament = pow(clamp(1.0 - abs(veilFbm * 2.0 - 1.0), 0.0, 1.0), 3.0);
          vec3 veilCol = mix(vec3(0.05, 0.28, 0.46), vec3(0.18, 0.11, 0.32), smoothstep(0.38, 0.78, veilFbm));
          baseSky += veilCol * (0.25 * veilFbm + 0.75 * filament) * nwMask * 0.28 * (1.0 - uRainMix * 0.72);
        }

        // Distant inclined Andromeda-like spiral galaxy jewel in upper -X/-Z deep field
        vec3 galJewelDir = normalize(vec3(-0.34, 0.27, -0.90));
        vec3 gjRight = normalize(cross(vec3(0.28, 0.92, 0.26), galJewelDir));
        vec3 gjUp = cross(galJewelDir, gjRight);
        vec2 gjUv = vec2(dot(dir - galJewelDir, gjRight) / 0.048, dot(dir - galJewelDir, gjUp) / 0.017);
        float gjR2 = dot(gjUv, gjUv);
        if (gjR2 < 6.5 && elev > 0.04) {
          float gjR = sqrt(gjR2);
          float gjAngle = atan(gjUv.y, gjUv.x) + gjR * 2.65;
          float spiralArms = 0.58 + 0.42 * cos(gjAngle * 2.0);
          float coreBulge = exp(-gjR2 * 2.8);
          float discGlow = exp(-gjR * 1.45) * spiralArms * 0.48;
          vec3 gjCol = mix(vec3(0.44, 0.64, 0.95), vec3(1.0, 0.88, 0.72), clamp(coreBulge * 1.3, 0.0, 1.0));
          baseSky += gjCol * (coreBulge * 0.52 + discGlow * 0.28) * (1.0 - uRainMix * 0.78);
        }

        // Delicate upper-atmosphere glacial-cyan & violet aurora silk
        float az = atan(dir.x, -dir.z);
        float waveA = sin(az * 3.8 + uTime * 0.085 + smoothFbm2(vec2(az * 1.8, uTime * 0.03)) * 2.0);
        float waveB = sin(az * 6.2 - uTime * 0.065 + smoothFbm2(vec2(az * 2.8 + 4.2, -uTime * 0.025)) * 1.6);
        float auroraV = smoothstep(0.03, 0.12, elev) * (1.0 - smoothstep(0.22, 0.48, elev));
        float auroraShape = (safePow(max(0.0, waveA), 2.3) * 0.62 + safePow(max(0.0, waveB), 2.6) * 0.38) * auroraV;
        vec3 auroraLow = vec3(0.06, 0.38, 0.52);
        vec3 auroraHigh = mix(vec3(0.20, 0.32, 0.68), uMoodAccent * 0.48, 0.28);
        vec3 auroraCol = mix(auroraLow, auroraHigh, smoothstep(0.08, 0.34, elev));
        baseSky += auroraCol * auroraShape * 0.085 * (1.0 - uRainMix * 0.75);

        // Subtle low horizon mist wisps (strictly near street horizon so deep cosmos stays crystal clear)
        vec2 dirXZ = dir.xz / max(length(dir.xz), 0.0001);
        vec2 pDirXZ = uPlanetDir.xz / max(length(uPlanetDir.xz), 0.0001);
        if (elev > 0.001 && elev < 0.14) {
          vec2 cloudUv = dir.xz / (max(elev, 0.0) + 0.085);
          vec2 cSample = cloudUv * vec2(0.42, 0.95) + vec2(uTime * 0.0032, -uTime * 0.0014);
          float cDense = smoothFbm2(cSample);
          float cDenseRim = smoothFbm2(cSample + pDirXZ * 0.08);
          float cloudBand = smoothstep(0.002, 0.022, elev) * (1.0 - smoothstep(0.045, 0.13, elev));
          float wisp = smoothstep(mix(0.52, 0.38, uRainMix), mix(0.78, 0.70, uRainMix), cDense) * cloudBand;
          float silverLining = clamp((cDense - cDenseRim) * 3.0 + 0.16, 0.0, 1.0)
                             * safePow(max(dot(dirXZ, pDirXZ), 0.0), 2.2);
          vec3 cloudBody = mix(uHorizonGlow * 0.42, vec3(0.004, 0.012, 0.024), 0.65);
          vec3 cloudLit = mix(vec3(0.12, 0.34, 0.52), uMoodAccent * 0.48, 0.25);
          vec3 cloudCol = mix(cloudBody, cloudLit, silverLining * mix(0.48, 0.20, uRainMix));
          baseSky = mix(baseSky, cloudCol, wisp * mix(0.18, 0.38, uRainMix) * (1.0 - uEnvBoost * 0.4));
        }

        // Tight solar-eclipse limb corona hugging Planet_Main (never washes surrounding dark space into daytime blue)
        float pDot = max(dot(dir, normalize(uPlanetDir)), 0.0);
        vec3 horizonCorona =
          vec3(0.04, 0.13, 0.24) * safePow(pDot, 95.0) * 0.08 +
          vec3(0.28, 0.62, 0.86) * safePow(pDot, 420.0) * 0.36;
        baseSky += horizonCorona * mix(1.0, 0.42, uRainMix);

        // Razor-sharp pinpoint sky stars, open clusters & dense Milky Way star clouds
        if (uEnvBoost < 0.5 && elev > -0.04) {
          float starBand = clamp(bandCore * 1.25 + bandMid * 0.55, 0.0, 1.0) * dustLane;
          vec3 cell1 = floor(dir * 310.0);
          float h1 = hash31(cell1);
          float d1 = mix(0.9918, 0.968, starBand);
          if (h1 > d1) {
            float d = length(fract(dir * 310.0) - 0.5);
            float star = (1.0 - smoothstep(0.016, 0.125, d)) * ((h1 - d1) / (1.0 - d1));
            float tintPick = hash31(cell1 + 19.3);
            vec3 sCol = tintPick < 0.62
              ? vec3(0.88, 0.95, 1.0)
              : (tintPick < 0.84 ? vec3(0.68, 0.88, 1.0) : vec3(1.0, 0.88, 0.70));
            baseSky += sCol * star * 3.15 * (1.0 - uRainMix * 0.65);
          }

          vec3 cell2 = floor(dir * 620.0);
          float h2 = hash31(cell2);
          float d2 = mix(0.9932, 0.958, starBand);
          if (h2 > d2) {
            float d = length(fract(dir * 620.0) - 0.5);
            float dust = (1.0 - smoothstep(0.016, 0.13, d)) * ((h2 - d2) / (1.0 - d2));
            vec3 dCol = mix(vec3(0.72, 0.90, 1.0), vec3(1.0, 0.92, 0.82), hash31(cell2 + 7.1));
            baseSky += dCol * dust * 1.75 * (1.0 - uRainMix * 0.72);
          }

          vec3 cell3 = floor(dir * 1050.0);
          float h3 = hash31(cell3);
          float d3 = mix(0.9950, 0.946, starBand);
          if (h3 > d3) {
            float d = length(fract(dir * 1050.0) - 0.5);
            float microDust = (1.0 - smoothstep(0.018, 0.14, d)) * ((h3 - d3) / (1.0 - d3));
            vec3 mCol = mix(vec3(0.66, 0.86, 1.0), vec3(0.98, 0.90, 0.80), hash31(cell3 + 13.7));
            baseSky += mCol * microDust * 1.15 * (1.0 - uRainMix * 0.78);
          }
        }

        // Below horizon mirror floor color matches dark obsidian horizon
        vec3 subHorizon = mix(vec3(0.0012, 0.004, 0.008), uHorizonGlow * 0.62, smoothstep(-0.25, 0.0, elev));
        vec3 color = mix(subHorizon, baseSky, smoothstep(-0.02, 0.02, elev));

        gl_FragColor = vec4(color, 1.0);
      }
    `,
  });
}

export function createCosmicSkyDome() {
  const geom = new THREE.SphereGeometry(380, 64, 40);
  const mat = buildSkyShaderMaterial(0.0);
  const mesh = new THREE.Mesh(geom, mat);
  mesh.name = 'Procedural_Cosmic_SkyDome';
  mesh.frustumCulled = false;
  mesh.renderOrder = -20;

  return {
    mesh,
    update(
      time: number,
      rainMix: number,
      tint: THREE.Color,
      accent: THREE.Color,
      horizonGlow: THREE.Color,
    ) {
      mat.uniforms.uTime.value = time;
      mat.uniforms.uRainMix.value = rainMix;
      mat.uniforms.uMoodTint.value.copy(tint);
      mat.uniforms.uMoodAccent.value.copy(accent);
      mat.uniforms.uHorizonGlow.value.copy(horizonGlow);
    },
    dispose() {
      geom.dispose();
      mat.dispose();
    },
  };
}

export function generateCosmicEnvironmentMap(
  renderer: THREE.WebGLRenderer,
  pmrem: THREE.PMREMGenerator,
): THREE.WebGLRenderTarget {
  void renderer;
  const envScene = new THREE.Scene();

  // Naturalized 360° nocturnal sanctuary HDRI dome — zero artificial rectangular studio softboxes or harsh box glints
  const domeGeom = new THREE.SphereGeometry(60, 72, 40);
  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {},
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vDir;

      float envHash2(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float envSmoothNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(envHash2(i), envHash2(i + vec2(1.0, 0.0)), u.x),
          mix(envHash2(i + vec2(0.0, 1.0)), envHash2(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      void main() {
        vec3 d = normalize(vDir);
        float elev = d.y;
        float az = atan(d.x, -d.z); // -PI..PI, 0 = -Z (planet horizon)

        // Smooth natural nocturnal sky dome: deep cosmic indigo zenith -> soft misty lunar-teal horizon
        vec3 zenith = vec3(0.008, 0.020, 0.042);
        vec3 midSky = vec3(0.032, 0.098, 0.175);
        vec3 horizonBand = vec3(0.14, 0.32, 0.46);

        float upE = max(elev, 0.0);
        vec3 sky = mix(horizonBand, midSky, smoothstep(0.0, 0.30, upE));
        sky = mix(sky, zenith, smoothstep(0.24, 0.82, upE));

        // Soft atmospheric cloud & nebula wisps (organic multi-octave noise, zero hard geometric stripes)
        vec2 skyCoord = vec2(az * 1.8, upE * 4.2);
        float cloudWisp = envSmoothNoise(skyCoord) * 0.65 + envSmoothNoise(skyCoord * 2.3 + 4.7) * 0.35;
        sky *= mix(0.72, 1.24, cloudWisp);

        // Smooth diffused planetary corona & moon key lobe (organic radial falloff, never a sharp square card)
        vec3 moonKeyDir = normalize(vec3(0.48, 0.56, -0.67));
        float keyDot = max(dot(d, moonKeyDir), 0.0);
        sky += vec3(0.28, 0.52, 0.68) * pow(keyDot, 6.0) + vec3(0.52, 0.82, 1.02) * pow(keyDot, 24.0);

        vec3 planetDir = normalize(vec3(0.34, 0.16, -0.92));
        float pDot = max(dot(d, planetDir), 0.0);
        sky += vec3(0.18, 0.38, 0.56) * pow(pDot, 10.0) + vec3(0.42, 0.72, 0.94) * pow(pDot, 36.0);

        // Soft diffused south (+Z) mist sky-fill so front-facing wet ripples & glass reflect natural overcast sky
        float southFill = max(d.z, 0.0) * exp(-pow((elev - 0.22) / 0.28, 2.0));
        sky += vec3(0.14, 0.30, 0.44) * southFill * (0.75 + 0.25 * cloudWisp);

        // Organic overgrown sanctuary canopy & eroded colonnade horizon occlusion (dappled foliage gobo, no sharp boxes)
        float canopyProfile = 0.05 + 0.16 * envSmoothNoise(vec2(az * 3.4 + 1.9, 0.5))
                            + 0.07 * envSmoothNoise(vec2(az * 8.5, 2.3));
        // Keep central planet sightline & south reflection corridor gently open
        canopyProfile *= mix(0.32, 1.0, smoothstep(0.12, 0.48, abs(az - 0.32)));
        float inCanopy = smoothstep(canopyProfile + 0.045, canopyProfile - 0.035, elev) * smoothstep(-0.06, 0.01, elev);
        float leafGaps = smoothstep(0.56, 0.84, envSmoothNoise(vec2(az * 14.0, elev * 22.0)));
        vec3 canopyCol = mix(vec3(0.010, 0.020, 0.018), sky * 0.85, leafGaps * 0.45);

        // Soft distant warm sanctuary lantern bounce pockets nestled in lower foliage
        float warmLobeA = exp(-pow((az - 0.85) * 2.1, 2.0)) * exp(-pow((elev - 0.05) * 9.0, 2.0));
        float warmLobeB = exp(-pow((az + 0.95) * 2.1, 2.0)) * exp(-pow((elev - 0.05) * 9.0, 2.0));
        canopyCol += vec3(0.42, 0.20, 0.09) * (warmLobeA + warmLobeB);

        sky = mix(sky, canopyCol, inCanopy * 0.88);

        // Natural moss, peat earth & shallow water ground bounce below horizon
        vec3 groundBounce = vec3(0.010, 0.018, 0.016)
          + vec3(0.048, 0.024, 0.011) * (warmLobeA + warmLobeB + 0.25);
        vec3 finalEnv = mix(groundBounce, sky, smoothstep(-0.06, 0.03, elev));

        gl_FragColor = vec4(finalEnv, 1.0);
      }
    `,
  });
  const domeMesh = new THREE.Mesh(domeGeom, domeMat);
  envScene.add(domeMesh);

  const envRT = pmrem.fromScene(envScene, 0.012, 0.1, 140);

  domeGeom.dispose();
  domeMat.dispose();

  return envRT;
}

function seededRand(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createStarfieldSystem() {
  // 3-Tier Starfield: Tier 1 Far (6,400 micro), Tier 2 Mid (680 medium), Tier 3 Bright Glare (36 hero stars)
  const farCount = 6400;
  const midCount = 680;
  const brightCount = 36;
  const count = farCount + midCount + brightCount;

  const rng = seededRand(20261121);
  const positions = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const colors = new Float32Array(count * 3);
  const phases = new Float32Array(count);
  const spikes = new Float32Array(count);

  const galNormal = new THREE.Vector3(-0.34, 0.82, 0.46).normalize();
  const refUp = new THREE.Vector3(0, 0, 1);
  const galU = new THREE.Vector3().crossVectors(refUp, galNormal).normalize();
  const galV = new THREE.Vector3().crossVectors(galNormal, galU).normalize();
  const tmpDir = new THREE.Vector3();

  // White base (64%), subtle O/B blue (22%), subtle K/M warm champagne-amber (14%)
  const palette = [
    new THREE.Color('#f6f9ff'), // Pure cosmic white (base)
    new THREE.Color('#84c4ff'), // O/B stellar blue
    new THREE.Color('#ffc48c'), // K/M warm orange-gold
  ];

  for (let i = 0; i < count; i++) {
    const tier = i < farCount ? 0 : i < farCount + midCount ? 1 : 2;
    const inBand = rng() < (tier === 2 ? 0.72 : 0.64);
    const radius =
      tier === 0 ? 265 + rng() * 80 : tier === 1 ? 235 + rng() * 55 : 225 + rng() * 35;

    if (inBand) {
      const theta = rng() * Math.PI * 2;
      const lat = (rng() + rng() - 1.0) * 0.22;
      tmpDir
        .set(0, 0, 0)
        .addScaledVector(galU, Math.cos(theta))
        .addScaledVector(galV, Math.sin(theta))
        .addScaledVector(galNormal, lat)
        .normalize();
      if (tmpDir.y < -0.01) tmpDir.y = Math.abs(tmpDir.y) + 0.025;
    } else {
      const u = rng();
      const sinTheta = Math.sqrt(Math.max(0, 1 - u * u));
      const phi = rng() * Math.PI * 2;
      tmpDir.set(sinTheta * Math.cos(phi), u * 0.98 + 0.015, sinTheta * Math.sin(phi)).normalize();
    }

    positions[i * 3] = tmpDir.x * radius;
    positions[i * 3 + 1] = tmpDir.y * radius;
    positions[i * 3 + 2] = tmpDir.z * radius;

    if (tier === 0) {
      sizes[i] = 0.78 + Math.pow(rng(), 1.65) * 0.82;
      spikes[i] = 0.0;
    } else if (tier === 1) {
      sizes[i] = 1.78 + rng() * 1.05;
      spikes[i] = 0.0;
    } else {
      sizes[i] = 4.5 + rng() * 2.1;
      spikes[i] = 1.0;
    }
    phases[i] = rng() * Math.PI * 2;

    const cPick = rng();
    const baseCol = cPick < 0.64 ? palette[0] : cPick < 0.86 ? palette[1] : palette[2];
    const emGain = tier === 0 ? 1.35 : tier === 1 ? 1.85 : 2.45;
    colors[i * 3] = baseCol.r * emGain;
    colors[i * 3 + 1] = baseCol.g * emGain;
    colors[i * 3 + 2] = baseCol.b * emGain;
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geom.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  geom.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geom.setAttribute('aSpike', new THREE.BufferAttribute(spikes, 1));

  const mat = new THREE.ShaderMaterial({
    name: 'CosmicStarfieldShader',
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uRainMix: { value: 0 },
      uPixelRatio: { value: 1.5 },
      uUiSide: { value: -1.0 },
    },
    vertexShader: /* glsl */ `
      attribute float aSize;
      attribute vec3 aColor;
      attribute float aPhase;
      attribute float aSpike;

      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uUiSide;

      varying vec3 vColor;
      varying float vTwinkle;
      varying float vSpike;

      void main() {
        vColor = aColor;
        vSpike = aSpike;
        float tw = 0.74 + 0.26 * sin(uTime * (1.1 + fract(aPhase) * 1.5) + aPhase * 6.2831);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vec4 clipPos = projectionMatrix * mvPos;
        float ndcX = clipPos.x / max(clipPos.w, 0.0001);
        // Keep UI copy 1/3 (-1 = left third, +1 = right third on 04 About) sparser for clean legibility
        float uiMask = 1.0 - 0.78 * smoothstep(0.24, 0.58, ndcX * uUiSide);
        vTwinkle = tw * uiMask;
        gl_PointSize = aSize * mix(0.65, 1.0, uiMask) * uPixelRatio * mix(0.90, 1.10, tw) * (290.0 / max(-mvPos.z, 1.0));
        gl_Position = clipPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uRainMix;

      varying vec3 vColor;
      varying float vTwinkle;
      varying float vSpike;

      void main() {
        vec2 uv = gl_PointCoord * 2.0 - 1.0;
        float r = length(uv);
        if (r > 1.0) discard;

        float core = exp(-r * r * 40.0);
        float halo = exp(-r * 6.5) * 0.22;

        float crossFlare = 0.0;
        if (vSpike > 0.5) {
          float ax = exp(-abs(uv.y) * 34.0) * exp(-abs(uv.x) * 2.8);
          float ay = exp(-abs(uv.x) * 34.0) * exp(-abs(uv.y) * 2.8);
          crossFlare = (ax + ay) * 0.56 * (1.0 - smoothstep(0.45, 1.0, r));
        }

        float alpha = (core + halo + crossFlare) * vTwinkle * mix(0.96, 0.28, uRainMix);
        gl_FragColor = vec4(vColor * (1.05 + core * 0.55), alpha);
      }
    `,
  });

  const points = new THREE.Points(geom, mat);
  points.name = 'Cosmic_Starfield';
  points.frustumCulled = false;
  points.renderOrder = -15;

  return {
    points,
    update(time: number, rainMix: number, pixelRatio: number, uiSide = -1.0) {
      mat.uniforms.uTime.value = time;
      mat.uniforms.uRainMix.value = rainMix;
      mat.uniforms.uPixelRatio.value = pixelRatio;
      mat.uniforms.uUiSide.value = uiSide;
    },
    dispose() {
      geom.dispose();
      mat.dispose();
    },
  };
}

interface MeteorTrack {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  start: THREE.Vector3;
  end: THREE.Vector3;
  period: number;
  offset: number;
}

export function createMeteorSystem() {
  const group = new THREE.Group();
  group.name = 'Cosmic_Meteors';
  const specs = [
    { start: new THREE.Vector3(-42, 48, -195), end: new THREE.Vector3(-8, 22, -205), period: 10.8, offset: 2.0 },
    { start: new THREE.Vector3(95, 58, -190), end: new THREE.Vector3(58, 30, -200), period: 14.8, offset: 7.5 },
    { start: new THREE.Vector3(12, 64, -210), end: new THREE.Vector3(44, 40, -202), period: 18.7, offset: 12.2 },
    { start: new THREE.Vector3(-18, 56, -205), end: new THREE.Vector3(24, 34, -198), period: 13.5, offset: 5.0 },
    { start: new THREE.Vector3(-112, 44, -168), end: new THREE.Vector3(-68, 22, -176), period: 11.6, offset: 3.6 },
    { start: new THREE.Vector3(108, 46, -182), end: new THREE.Vector3(70, 24, -192), period: 12.9, offset: 9.8 },
  ];

  const geom = new THREE.PlaneGeometry(1, 0.22);
  const tracks: MeteorTrack[] = specs.map((spec, idx) => {
    const mat = new THREE.ShaderMaterial({
      name: `CosmicMeteor_${idx}`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uOpacity: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uOpacity;
        varying vec2 vUv;
        void main() {
          // Head at vUv.x = 1.0, tapering smoothly toward tail at vUv.x = 0.0
          float u = clamp(vUv.x, 0.0001, 1.0);
          float along = pow(u, 2.6);
          float yOff = (vUv.y - 0.5) * 6.5;
          float across = exp(-(yOff * yOff));
          float hOff = (1.0 - u) * 8.0;
          float headBoost = exp(-(hOff * hOff)) * 0.9;
          vec3 col = mix(vec3(0.52, 0.78, 1.0), mix(vec3(0.86, 0.68, 1.0), vec3(1.0, 0.96, 0.88), u), u);
          gl_FragColor = vec4(col * (1.2 + headBoost), along * across * uOpacity);
        }
      `,
    });

    const mesh = new THREE.Mesh(geom, mat);
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.renderOrder = -12;
    group.add(mesh);
    return { mesh, mat, ...spec };
  });

  const curPos = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const xAxis = new THREE.Vector3(1, 0, 0);
  const rotQuat = new THREE.Quaternion();

  return {
    group,
    update(time: number, rainMix: number, reducedMotion: boolean) {
      if (reducedMotion || rainMix > 0.75) {
        for (const t of tracks) t.mesh.visible = false;
        return;
      }

      const rainFade = 1.0 - rainMix;
      const duration = 1.05;
      for (const t of tracks) {
        const phase = (time + t.offset) % t.period;
        if (phase > duration) {
          t.mesh.visible = false;
          continue;
        }
        const p = phase / duration;
        const env = Math.sin(p * Math.PI);
        t.mesh.visible = true;
        t.mat.uniforms.uOpacity.value = env * 0.92 * rainFade;

        dir.subVectors(t.end, t.start);
        const travel = dir.length();
        dir.normalize();
        const streakLen = Math.min(18, travel * 0.42) * (0.55 + 0.45 * env);

        curPos.copy(t.start).lerp(t.end, p);
        t.mesh.position.copy(curPos);
        t.mesh.scale.set(streakLen, 1, 1);
        rotQuat.setFromUnitVectors(xAxis, dir);
        t.mesh.quaternion.copy(rotQuat);
      }
    },
    dispose() {
      geom.dispose();
      for (const t of tracks) t.mat.dispose();
    },
  };
}

export function upgradePlanetVisuals(model: THREE.Object3D, sunDirWorld: THREE.Vector3) {
  model.updateMatrixWorld(true);

  const planetObj = model.getObjectByName('Planet_Main');
  const ringObj = model.getObjectByName('Planet_Rings');
  const atmoObj = model.getObjectByName('Planet_AtmoShell');
  const moonObj = model.getObjectByName('Planet_Moon');

  const planetCenter = new THREE.Vector3(66, 26, -180);
  if (planetObj) planetObj.getWorldPosition(planetCenter);

  const ringNormal = new THREE.Vector3(0, 1, 0);
  if (ringObj) {
    const q = new THREE.Quaternion();
    ringObj.getWorldQuaternion(q);
    ringNormal.applyQuaternion(q).normalize();
  }

  const disposables: THREE.Material[] = [];
  const rainUniforms: { value: number }[] = [];
  const timeUniforms: { value: number }[] = [];

  if (planetObj instanceof THREE.Mesh) {
    const planetMat = new THREE.ShaderMaterial({
      name: 'CosmicPlanetSurfaceShader',
      uniforms: {
        uSunDir: { value: sunDirWorld.clone() },
        uPlanetCenter: { value: planetCenter.clone() },
        uRingNormal: { value: ringNormal.clone() },
        uTime: { value: 0 },
        uRainMix: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;
        varying vec3 vLocalPos;

        void main() {
          vLocalPos = position;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vWorldNormal = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uSunDir;
        uniform vec3 uPlanetCenter;
        uniform vec3 uRingNormal;
        uniform float uTime;
        uniform float uRainMix;

        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;
        varying vec3 vLocalPos;

        ${GLSL_NOISE_LIB}

        void main() {
          vec3 N = normalize(vWorldNormal);
          vec3 V = normalize(cameraPosition - vWorldPos);
          vec3 L = normalize(uSunDir);

          vec3 ln = normalize(vLocalPos);
          float lat = ln.y;
          float turb = fbm3(ln * 12.0 + vec3(uTime * 0.004, 0.0, 0.0));
          float eddy = fbm3(ln * 26.0 - vec3(turb * 1.9, uTime * 0.002, turb * 1.1));
          float zonal = sin((lat + (turb - 0.5) * 0.14 + (eddy - 0.5) * 0.04) * 72.0) * 0.35
                      + sin((lat + (eddy - 0.5) * 0.08) * 148.0) * 0.15 + 0.5;
          float fineBands = fbm3(vec3(ln.x * 8.5 + turb * 2.2, ln.y * 38.0, ln.z * 8.5));

          // Stratified gas-giant bands, champagne equatorial dust belt, icy azure polar haze
          vec3 deepSlate = vec3(0.028, 0.062, 0.138);
          vec3 iceBlue = vec3(0.155, 0.330, 0.495);
          vec3 pearlStreak = vec3(0.48, 0.70, 0.84);
          vec3 warmBelt = vec3(0.50, 0.42, 0.38);

          vec3 albedo = mix(deepSlate, iceBlue, smoothstep(0.20, 0.80, zonal * 0.55 + fineBands * 0.45));
          albedo = mix(albedo, pearlStreak, (fineBands * fineBands) * 0.55);
          float eqBelt = exp(-sq(lat * 5.2)) * (fineBands * 0.65 + eddy * 0.35);
          albedo = mix(albedo, warmBelt, eqBelt * 0.42);
          albedo = mix(albedo, vec3(0.22, 0.46, 0.66), smoothstep(0.58, 0.94, abs(lat)) * 0.42);

          // Cast subtle ring shadow onto sunlit planet cloud tops
          vec3 pRel = vWorldPos - uPlanetCenter;
          float denom = dot(L, uRingNormal);
          float tHit = -dot(pRel, uRingNormal) / (sign(denom) * max(abs(denom), 0.001));
          float ringShadow = 1.0;
          if (tHit > 0.0) {
            float rHit = length(pRel + L * tHit);
            if (rHit > 16.0 && rHit < 27.6) {
              float rt = (rHit - 16.008) / 11.6;
              float cassiniGap = exp(-sq((rt - 0.58) / 0.03));
              ringShadow = mix(0.38, 0.94, cassiniGap);
            }
          }

          // Eclipse-dark obsidian night hemisphere with crimson refracted lower arc & razor solar rim
          float ndl = dot(N, L);
          float lit = smoothstep(-0.14, 0.44, ndl) * ringShadow;
          float twilight = exp(-sq(ndl * 4.2));

          float ndv = max(dot(N, V), 0.0);
          float fInv = 1.0 - ndv;
          float backlit = smoothstep(-0.35, 0.42, ndl);
          float limbSoft = safePow(fInv, 4.4) * backlit * 0.95;
          float limbRazor = safePow(fInv, 10.5) * smoothstep(-0.20, 0.55, ndl) * 1.65;
          vec3 solarLimb = vec3(0.82, 1.04, 1.18) * (limbSoft + limbRazor);

          float lowerArc = safePow(fInv, 6.5) * (1.0 - smoothstep(-0.52, 0.18, ndl)) * (1.0 - smoothstep(-0.78, 0.05, N.y));

          vec3 nightBounce = mix(vec3(0.0012, 0.0032, 0.0062), vec3(0.007, 0.018, 0.032), abs(dot(N, uRingNormal)) * 0.45);
          vec3 twilightCol = vec3(0.10, 0.24, 0.40);
          vec3 litCol = albedo * (0.58 + 0.52 * lit);

          vec3 color = mix(nightBounce, litCol, lit);
          color += twilightCol * twilight * 0.14;
          color += solarLimb;
          color += vec3(1.95, 0.32, 0.28) * lowerArc * 1.15;
          color *= mix(1.0, 0.72, uRainMix);

          gl_FragColor = vec4(color, 1.0);
        }
      `,
    });
    planetObj.material = planetMat;
    disposables.push(planetMat);
    timeUniforms.push(planetMat.uniforms.uTime);
    rainUniforms.push(planetMat.uniforms.uRainMix);
  }

  if (ringObj instanceof THREE.Mesh) {
    const ringMat = new THREE.ShaderMaterial({
      name: 'CosmicPlanetRingsShader',
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uSunDir: { value: sunDirWorld.clone() },
        uPlanetCenter: { value: planetCenter.clone() },
        uPlanetRadius: { value: 11.6 },
        uRainMix: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vLocalPos;
        varying vec3 vWorldPos;

        void main() {
          vLocalPos = position;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uSunDir;
        uniform vec3 uPlanetCenter;
        uniform float uPlanetRadius;
        uniform float uRainMix;

        varying vec3 vLocalPos;
        varying vec3 vWorldPos;

        ${GLSL_NOISE_LIB}

        void main() {
          float r = length(vLocalPos.xz);
          float rt = clamp((r - 16.008) / 11.6, 0.0, 1.0);

          float edgeEnv = smoothstep(0.0, 0.10, rt) * (1.0 - smoothstep(0.88, 1.0, rt));
          float edgeSoft = smoothstep(0.0, 0.22, rt) * (1.0 - smoothstep(0.76, 1.0, rt));
          float colombo = 1.0 - 0.72 * exp(-sq((rt - 0.22) / 0.008));
          float maxwell = 1.0 - 0.78 * exp(-sq((rt - 0.36) / 0.007));
          float cassini = 1.0 - 0.96 * exp(-sq((rt - 0.58) / 0.022));
          float encke = 1.0 - 0.90 * exp(-sq((rt - 0.815) / 0.010));
          float keeler = 1.0 - 0.75 * exp(-sq((rt - 0.895) / 0.007));

          // Silky anti-aliased radial ringlets (no high-frequency moire striping)
          float angle = atan(vLocalPos.z, vLocalPos.x);
          float ringlets = 0.68
            + 0.16 * sin(rt * 36.0)
            + 0.10 * sin(rt * 92.0 + 1.1)
            + 0.06 * cos(rt * 150.0 - 0.5);
          float azShimmer = 0.92 + 0.08 * noise2(vec2(rt * 42.0, angle * 16.0));
          float fRing = exp(-sq((rt - 0.955) / 0.011)) * 0.52;

          float mainDensity = mix(0.24, 0.94, smoothstep(0.14, 0.26, rt)) * mix(1.0, 0.78, smoothstep(0.60, 0.70, rt));
          float zoneDensity = max(mainDensity * edgeEnv * colombo * maxwell * cassini * encke * keeler, fRing);

          vec3 innerCoral = vec3(0.88, 0.38, 0.34);
          vec3 iceMid = vec3(0.46, 0.78, 0.98);
          vec3 blazeOuter = vec3(1.12, 1.38, 1.56);
          vec3 ringColor = mix(iceMid, blazeOuter, smoothstep(0.28, 0.88, rt));
          ringColor = mix(ringColor, innerCoral, (1.0 - smoothstep(0.08, 0.24, rt)) * 0.58);
          ringColor *= 0.90 + 0.14 * sin(rt * 48.0 + 0.4);

          // True 3D planet umbra shadow carved across night-side of rings
          vec3 rel = vWorldPos - uPlanetCenter;
          float proj = dot(rel, uSunDir);
          float distAxis = length(rel - uSunDir * proj);
          float behind = 1.0 - smoothstep(-1.6, 0.6, proj);
          float inUmbra = 1.0 - smoothstep(uPlanetRadius * 0.93, uPlanetRadius * 1.06, distAxis);
          float sunLit = 1.0 - behind * inUmbra * 0.94;

          float haloGlow = edgeSoft * 0.10;
          float alpha = clamp((zoneDensity * ringlets * azShimmer + haloGlow) * 0.66, 0.0, 0.80);
          alpha *= mix(0.24, 1.0, sunLit) * mix(1.0, 0.58, uRainMix);

          gl_FragColor = vec4(ringColor * mix(0.20, 1.05, sunLit), alpha);
        }
      `,
    });
    ringObj.material = ringMat;
    disposables.push(ringMat);
    rainUniforms.push(ringMat.uniforms.uRainMix);
  }

  if (atmoObj instanceof THREE.Mesh) {
    const atmoMat = new THREE.ShaderMaterial({
      name: 'CosmicPlanetAtmosphereShader',
      transparent: true,
      depthTest: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
      uniforms: {
        uSunDir: { value: sunDirWorld.clone() },
        uRainMix: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vWorldNormal = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uSunDir;
        uniform float uRainMix;
        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;

        ${GLSL_NOISE_LIB}

        void main() {
          vec3 N = normalize(vWorldNormal);
          vec3 V = normalize(cameraPosition - vWorldPos);
          vec3 L = normalize(uSunDir);

          // BackSide shell: -dot(N, V) is 0 at outer silhouette edge and peaks right at planet rim
          float rimDepth = max(-dot(N, V), 0.0);
          float outerFade = smoothstep(0.0, 0.18, rimDepth);
          float coreCurve = safePow(clamp(rimDepth / 0.42, 0.0, 1.0), 2.2);
          float sunMask = smoothstep(-0.45, 0.55, dot(N, L));

          vec3 innerCol = vec3(0.95, 1.24, 1.44) * coreCurve * (0.42 + 0.68 * sunMask);
          vec3 outerCol = vec3(0.18, 0.54, 0.80) * outerFade * (0.30 + 0.48 * sunMask);
          float rainDim = mix(1.0, 0.45, uRainMix);
          float alpha = clamp((coreCurve * 0.78 + outerFade * 0.28) * rainDim, 0.0, 0.72);
          gl_FragColor = vec4((innerCol + outerCol) * alpha * rainDim, alpha);
        }
      `,
    });
    atmoObj.material = atmoMat;
    disposables.push(atmoMat);
    rainUniforms.push(atmoMat.uniforms.uRainMix);
  }

  if (moonObj instanceof THREE.Mesh) {
    const moonMat = new THREE.ShaderMaterial({
      name: 'CosmicPlanetMoonShader',
      uniforms: {
        uSunDir: { value: sunDirWorld.clone() },
        uRainMix: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;
        varying vec3 vLocalPos;
        void main() {
          vLocalPos = position;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vWorldNormal = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uSunDir;
        uniform float uRainMix;
        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;
        varying vec3 vLocalPos;

        ${GLSL_NOISE_LIB}

        void main() {
          vec3 N = normalize(vWorldNormal);
          vec3 L = normalize(uSunDir);
          vec3 ln = normalize(vLocalPos);
          float craters = fbm3(ln * 16.0) * 0.65 + fbm3(ln * 36.0) * 0.35;
          float maria = smoothstep(0.36, 0.68, craters);
          vec3 baseCol = mix(vec3(0.11, 0.16, 0.26), vec3(0.45, 0.58, 0.72), maria);
          float lit = smoothstep(-0.12, 0.52, dot(N, L));
          vec3 col = mix(vec3(0.010, 0.018, 0.036), baseCol * 1.15, lit) * mix(1.0, 0.72, uRainMix);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    moonObj.material = moonMat;
    disposables.push(moonMat);
    rainUniforms.push(moonMat.uniforms.uRainMix);
  }

  return {
    update(time: number, rainMix: number) {
      for (const u of timeUniforms) u.value = time;
      for (const u of rainUniforms) u.value = rainMix;
    },
    dispose() {
      for (const m of disposables) m.dispose();
    },
  };
}

function buildBasaltSteppingStoneGeometry(): THREE.BufferGeometry {
  // Subdivision 3 (~642 vertices) prevents low-poly faceting & flat metallic plate glare
  const geom = new THREE.IcosahedronGeometry(1, 3);
  const pos = geom.getAttribute('position');
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const angle = Math.atan2(v.z, v.x);
    const radial = 0.84
      + 0.12 * Math.sin(angle * 3.0 + v.y * 2.1)
      + 0.07 * Math.cos(angle * 5.0 - v.y * 1.7)
      + 0.05 * Math.sin(v.x * 4.8 + v.z * 5.2);
    v.x *= radial;
    v.z *= radial * 0.90;

    // Gentle tide-rounded crown with organic weathered rock relief (no flat mirror plane)
    const crownBump = 0.065 * Math.sin(v.x * 3.6 + 0.4) * Math.cos(v.z * 3.1 - 0.5)
                    + 0.035 * Math.sin(v.x * 7.5 - v.z * 6.8);
    if (v.y > 0.20) {
      v.y = 0.20 + (v.y - 0.20) * 0.42 + crownBump;
    } else {
      v.y = v.y * 0.85 + crownBump * 0.4;
    }
    pos.setXYZ(i, v.x, v.y, v.z);
  }

  geom.computeVertexNormals();
  return geom;
}

function buildHexColumnGeometry(): THREE.BufferGeometry {
  const geom = new THREE.CylinderGeometry(1, 1, 1, 6, 4);
  geom.translate(0, 0.5, 0);
  const pos = geom.getAttribute('position');
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const h = THREE.MathUtils.clamp(v.y, 0.0, 1.0);
    // Slight inward top chamfer + cleaved fracture slant
    const bevel = h > 0.86 ? 1.0 - (h - 0.86) * 1.1 : 1.0 - h * 0.08;
    v.x *= bevel;
    v.z *= bevel;
    if (h > 0.88) {
      v.y += v.x * 0.12 - v.z * 0.08;
    }
    pos.setXYZ(i, v.x, v.y, v.z);
  }

  geom.computeVertexNormals();
  return geom;
}

export function createShallowsOutcrops(maxAniso = 4) {
  const group = new THREE.Group();
  group.name = 'Shallows_Basalt_Outcrops';

  const stoneTex = createStonePbrTextures(maxAniso);
  const stoneGeom = buildBasaltSteppingStoneGeometry();
  const stoneMat = createPhotorealStoneMaterial('M_Wet_Basalt_SteppingStones', 0.92, stoneTex, 0.68);

  // Curated locations flanking left/right margins — center Hero corridor & Planet reflection remain completely unobstructed
  const stoneSpecs: readonly [number, number, number, number, number, number][] = [
    // Hero outer left flanks
    [-3.9, -4.4, 0.74, 0.26, 0.56, 0.45],
    [-4.8, -6.2, 0.94, 0.32, 0.68, 1.35],
    [-6.1, -8.0, 0.68, 0.24, 0.52, 2.25],
    [-3.6, -8.6, 0.52, 0.19, 0.42, 1.72],
    [-6.5, -3.4, 0.62, 0.22, 0.48, 2.60],
    // Hero right flanks (soft rounded organic basalt stones without flat mirror glare)
    [4.9, -3.3, 0.72, 0.25, 0.56, -0.55],
    [5.8, -4.8, 0.52, 0.19, 0.42, 0.90],
    [6.3, -7.2, 0.92, 0.30, 0.68, -1.20],
    [7.4, -9.4, 0.68, 0.24, 0.52, 2.30],
    // 02 Web Monolith flanks
    [7.9, -2.9, 0.56, 0.20, 0.44, 0.65],
    [8.4, -6.0, 0.80, 0.28, 0.60, -0.80],
    [15.4, -3.6, 0.74, 0.24, 0.56, 1.45],
    [16.8, -5.4, 0.54, 0.20, 0.42, 2.15],
    [15.9, -8.8, 0.94, 0.30, 0.70, -0.35],
    [18.1, -10.0, 0.64, 0.22, 0.50, 1.05],
    // 04 About Astrolabe flanks
    [-6.2, -4.2, 0.56, 0.20, 0.42, -1.10],
    [-13.4, -5.8, 0.84, 0.28, 0.62, 0.55],
    [-14.8, -7.9, 0.60, 0.22, 0.48, 1.95],
    [-13.0, -10.4, 0.72, 0.24, 0.54, -0.45],
    // 03 Games School flanks (clear of low y=0.34 camera)
    [-17.8, -5.6, 0.80, 0.26, 0.58, 0.25],
    [-16.4, -8.6, 0.92, 0.28, 0.68, 1.40],
    [-28.2, -5.4, 0.74, 0.24, 0.54, -0.95],
    [-29.6, -8.6, 1.00, 0.30, 0.74, 0.80],
    [-25.2, -12.8, 0.86, 0.26, 0.64, 2.40],
    // 05 Contact Arch flanks
    [25.2, -6.4, 0.70, 0.24, 0.52, -0.70],
    [26.2, -9.2, 0.90, 0.30, 0.68, 0.45],
    [24.6, -13.4, 0.78, 0.24, 0.58, 1.85],
    [35.2, -7.8, 0.74, 0.24, 0.56, -1.35],
    [36.6, -11.4, 0.98, 0.32, 0.74, 0.95],
    [37.8, -15.2, 0.82, 0.26, 0.62, -0.25],
    // Outer mid-depth clusters
    [-13.5, -19.5, 1.40, 0.42, 1.02, 0.65],
    [-22.0, -25.0, 1.75, 0.48, 1.22, -1.10],
    [38.5, -24.5, 1.65, 0.46, 1.15, 0.35],
    [-7.8, -14.2, 1.15, 0.34, 0.86, 1.25],
    [8.8, -14.8, 1.20, 0.36, 0.90, -0.85],
    [19.4, -14.2, 1.28, 0.38, 0.96, 0.55],
    [-18.6, -13.8, 1.25, 0.36, 0.94, -0.65],
    [-26.8, -16.4, 1.38, 0.40, 1.04, 1.10],
    [22.4, -16.8, 1.32, 0.38, 0.98, -0.45],
    [33.8, -19.5, 1.45, 0.42, 1.08, 0.85],
    [-4.6, -10.8, 0.78, 0.26, 0.58, 0.38],
    [6.6, -11.4, 0.82, 0.27, 0.62, -0.72],
    [14.2, -11.8, 0.88, 0.28, 0.66, 1.18],
    [-11.8, -12.6, 0.86, 0.28, 0.64, -0.92],
    [28.6, -15.4, 0.92, 0.30, 0.68, 0.62],
  ];

  const stoneInst = new THREE.InstancedMesh(stoneGeom, stoneMat, stoneSpecs.length);
  stoneInst.castShadow = true;
  stoneInst.receiveShadow = true;
  stoneInst.frustumCulled = false;
  const dummy = new THREE.Object3D();

  stoneSpecs.forEach(([x, z, sx, sy, sz, ry], idx) => {
    dummy.position.set(x, sy * 0.24 - 0.03, z);
    dummy.rotation.set(0, ry, 0);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    stoneInst.setMatrixAt(idx, dummy.matrix);
  });
  stoneInst.instanceMatrix.needsUpdate = true;

  // Clustered hexagonal basalt columns along outer tidal shelves (never inside camera sightlines)
  const hexGeom = buildHexColumnGeometry();
  const hexMat = createPhotorealStoneMaterial('M_Volcanic_Hex_Columns', 0.88, stoneTex, 0.48);
  const hexSpecs: readonly [number, number, number, number, number][] = [
    // Hero left outer shelf
    [-5.5, -5.0, 0.32, 0.56, 0.15],
    [-5.9, -5.4, 0.36, 0.88, 0.42],
    [-6.3, -5.1, 0.30, 0.44, 0.78],
    [-5.7, -5.8, 0.28, 0.68, -0.25],
    [-6.4, -5.7, 0.34, 0.52, 0.55],
    // 02 Web right flank
    [16.8, -4.4, 0.30, 0.58, 0.20],
    [17.3, -4.8, 0.34, 0.84, 0.65],
    [17.7, -4.3, 0.28, 0.42, -0.35],
    [17.1, -5.2, 0.31, 0.66, 0.95],
    // 05 Contact left flank
    [24.4, -10.8, 0.34, 0.72, 0.10],
    [24.9, -11.3, 0.38, 1.04, 0.52],
    [25.4, -11.0, 0.30, 0.50, -0.45],
    [24.6, -11.8, 0.32, 0.82, 0.80],
    [25.2, -11.6, 0.29, 0.60, 1.15],
    // 04 About outer left basalt column cluster
    [-15.2, -6.6, 0.32, 0.64, 0.25],
    [-15.7, -7.1, 0.36, 0.92, 0.68],
    [-16.1, -6.8, 0.29, 0.48, -0.35],
    [-15.5, -7.5, 0.31, 0.74, 0.95],
    // 03 Games outer right basalt column cluster
    [-15.8, -9.8, 0.33, 0.70, 0.18],
    [-16.3, -10.3, 0.37, 0.98, 0.56],
    [-16.7, -10.0, 0.30, 0.52, -0.40],
    [-16.0, -10.7, 0.32, 0.78, 0.88],
    // 01 Apps right mid-depth column cluster
    [6.8, -8.4, 0.31, 0.62, 0.32],
    [7.3, -8.9, 0.35, 0.88, 0.74],
    [7.7, -8.6, 0.28, 0.46, -0.28],
  ];

  const hexInst = new THREE.InstancedMesh(hexGeom, hexMat, hexSpecs.length);
  hexInst.castShadow = true;
  hexInst.receiveShadow = true;
  hexInst.frustumCulled = false;
  hexSpecs.forEach(([x, z, r, h, ry], idx) => {
    dummy.position.set(x, -0.05, z);
    dummy.rotation.set(0, ry, 0);
    dummy.scale.set(r, h, r);
    dummy.updateMatrix();
    hexInst.setMatrixAt(idx, dummy.matrix);
  });
  hexInst.instanceMatrix.needsUpdate = true;

  group.add(stoneInst, hexInst);

  return {
    group,
    dispose() {
      stoneGeom.dispose();
      stoneMat.dispose();
      hexGeom.dispose();
      hexMat.dispose();
      stoneTex.dispose();
    },
  };
}

export function createVolumetricLightShafts() {
  const group = new THREE.Group();
  group.name = 'Cosmic_Volumetric_LightShafts';
  const geom = new THREE.PlaneGeometry(1, 1);

  const sharedTime = { value: 0 };
  const sharedRainMix = { value: 0 };
  const sharedTint = { value: SECTION_MOODS[0].tint.clone() };
  const sharedAccent = { value: SECTION_MOODS[0].accent.clone() };

  const shafts: readonly [number, number, number, number, number, number, number][] = [
    // x, y, z, width, height, rotY, seed — diagonal Gobo-slotted sanctuary sunbeams across Hero & section vistas
    [0.85, 5.8, -3.2, 8.6, 15.5, 0.16, 0.08],
    [4.2, 6.8, -7.2, 10.5, 18.0, -0.14, 0.34],
    [-4.8, 8.2, -12.8, 13.5, 22.0, 0.22, 0.62],
    [12.6, 7.6, -7.4, 11.5, 19.5, -0.12, 0.91],
    [-20.8, 8.2, -9.8, 12.5, 21.0, 0.24, 1.24],
    [-10.4, 7.8, -7.8, 11.5, 19.5, 0.18, 1.56],
    [30.6, 8.6, -12.4, 13.0, 22.0, -0.18, 1.88],
    [-12.0, 12.5, -28.0, 18.0, 34.0, 0.14, 2.19],
    [16.0, 13.5, -36.0, 20.0, 38.0, -0.10, 2.67],
  ];

  const mats: THREE.ShaderMaterial[] = [];

  for (let i = 0; i < shafts.length; i++) {
    const [x, y, z, w, h, rotY, seed] = shafts[i];
    const mat = new THREE.ShaderMaterial({
      name: `CosmicLightShaft_${i}`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: sharedTime,
        uRainMix: sharedRainMix,
        uTint: sharedTint,
        uAccent: sharedAccent,
        uSeed: { value: seed },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vWorldNormal = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uRainMix;
        uniform vec3 uTint;
        uniform vec3 uAccent;
        uniform float uSeed;

        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;

        ${GLSL_NOISE_LIB}

        void main() {
          vec3 V = normalize(cameraPosition - vWorldPos);
          float viewFade = safePow(abs(dot(normalize(vWorldNormal), V)), 1.30);
          float camNearFade = smoothstep(2.6, 6.8, length(cameraPosition - vWorldPos));

          float xEdge = clamp(1.0 - sq(vUv.x * 2.0 - 1.0), 0.0, 1.0);
          float xFade = xEdge * xEdge;
          float yFade = smoothstep(0.0, 0.30, vUv.y) * (1.0 - smoothstep(0.62, 1.0, vUv.y));

          // Crisp Gobo canopy/archway sub-beams breaking the ray into distinct crepuscular fingers
          float stream = smoothFbm2(vec2(vUv.x * 4.8 + uSeed * 5.0 + uTime * 0.012, vUv.y * 0.50 - uTime * 0.007));
          float goboSlats = 0.5 + 0.5 * sin(vUv.x * 21.0 + stream * 3.4 + uSeed * 9.0);
          float subBeam = smoothstep(0.26, 0.80, stream) * mix(0.32, 1.0, smoothstep(0.28, 0.86, goboSlats));

          // Cohesive 2-tone cyan-turquoise shaft warming gently toward coral-gold dust near floor
          vec3 skyBeam = vec3(0.30, 0.88, 1.02);
          vec3 floorWarm = mix(vec3(0.96, 0.64, 0.42), uAccent, 0.35);
          vec3 col = mix(floorWarm, skyBeam, smoothstep(0.05, 0.52, vUv.y));
          float alpha = xFade * yFade * viewFade * camNearFade * subBeam * mix(0.032, 0.018, uRainMix);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });

    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(0, rotY, -0.42);
    mesh.scale.set(w, h, 1);
    mesh.frustumCulled = false;
    mesh.renderOrder = 2;
    group.add(mesh);
    mats.push(mat);
  }

  return {
    group,
    update(time: number, rainMix: number, tint: THREE.Color, accent: THREE.Color) {
      sharedTime.value = time;
      sharedRainMix.value = rainMix;
      sharedTint.value.copy(tint);
      sharedAccent.value.copy(accent);
    },
    dispose() {
      geom.dispose();
      for (const m of mats) m.dispose();
    },
  };
}

export function createWaterMistLayer() {
  const group = new THREE.Group();
  group.name = 'Cosmic_Water_Mist';
  const geom = new THREE.PlaneGeometry(1, 1);

  const sharedTime = { value: 0 };
  const sharedRainMix = { value: 0 };
  const sharedTint = { value: SECTION_MOODS[0].tint.clone() };
  const sharedHorizon = { value: SECTION_MOODS[0].horizonGlow.clone() };

  // 28 layered low-lying billowing mist planes across foreground/midground canyon road & 4 landmark approaches
  const cards: readonly [number, number, number, number, number, number][] = [
    // x, y, z, width, height, seed
    [-3.2, 0.40, -5.4, 10, 1.15, 0.04],
    [3.4, 0.42, -6.2, 11, 1.25, 0.11],
    [-4.8, 0.44, -5.2, 13, 1.45, 0.18],
    [5.2, 0.48, -6.2, 14, 1.55, 0.25],
    [0.8, 0.54, -7.8, 18, 1.75, 0.33],
    [10.2, 0.50, -3.8, 13, 1.45, 0.39], // 02 Web foreground-mid
    [13.6, 0.58, -6.4, 17, 1.85, 0.46],
    [-10.4, 0.52, -4.6, 14, 1.65, 0.52], // 04 About observatory approach
    [-11.8, 0.64, -8.2, 18, 1.95, 0.58],
    [-20.4, 0.48, -6.4, 15, 1.55, 0.64], // 03 Games approach & arcade mist
    [-21.2, 0.62, -10.8, 18, 2.05, 0.70],
    [29.6, 0.50, -6.8, 15, 1.65, 0.76], // 05 Contact portal approach
    [30.5, 0.86, -12.2, 24, 2.6, 0.82],
    [1.8, 0.72, -11.5, 24, 2.2, 0.88],
    [-7.5, 0.80, -14.2, 26, 2.4, 0.94],
    [9.8, 0.84, -15.8, 28, 2.6, 1.02],
    [-2.0, 0.92, -19.5, 32, 2.9, 1.10],
    [-22.0, 0.95, -18.5, 32, 3.0, 1.18],
    [-16, 1.15, -24, 36, 3.8, 1.28],
    [18, 1.25, -28, 38, 4.0, 1.45],
    [-34, 1.45, -36, 46, 4.8, 1.77],
    [36, 1.35, -38, 44, 4.6, 2.09],
    [0, 1.18, -44, 58, 4.4, 2.41],
    [12, 1.32, -52, 54, 4.8, 2.62],
    [-48, 1.85, -56, 60, 6.2, 2.83],
    [48, 1.78, -60, 58, 5.8, 3.19],
    [-20, 1.95, -68, 66, 6.0, 3.62],
    [22, 2.15, -72, 68, 6.4, 4.08],
  ];

  const mats: THREE.ShaderMaterial[] = [];

  for (let i = 0; i < cards.length; i++) {
    const [x, y, z, w, h, seed] = cards[i];
    const mat = new THREE.ShaderMaterial({
      name: `CosmicMistCard_${i}`,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: sharedTime,
        uRainMix: sharedRainMix,
        uTint: sharedTint,
        uHorizon: sharedHorizon,
        uSeed: { value: seed },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying float vCamDist;
        varying vec3 vWorldPos;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vCamDist = length(cameraPosition - wp.xyz);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uRainMix;
        uniform vec3 uTint;
        uniform vec3 uHorizon;
        uniform float uSeed;

        varying vec2 vUv;
        varying float vCamDist;
        varying vec3 vWorldPos;

        ${GLSL_NOISE_LIB}

        void main() {
          vec2 d = vUv * 2.0 - 1.0;
          float oval = 1.0 - smoothstep(0.14, 1.0, length(vec2(d.x * 0.88, d.y * 1.15)));
          float bottomFade = smoothstep(0.0, 0.24, vUv.y);

          vec2 driftA = vec2(vUv.x * 3.2 + uTime * 0.022 + uSeed * 7.0, vUv.y * 2.0 - uTime * 0.008);
          vec2 driftB = vec2(vUv.x * 6.4 - uTime * 0.015 + uSeed * 3.1, vUv.y * 3.6 + uTime * 0.006);
          float cloud = smoothstep(0.24, 0.78, fbm2(driftA) * 0.68 + smoothFbm2(driftB) * 0.32);
          float camFade = smoothstep(3.4, 8.8, vCamDist);

          // Cohesive oceanic-teal aerial mist + subtle warm coral-amber lantern/flower scatter
          vec2 xz = vWorldPos.xz;
          float b1 = exp(-dot(xz - vec2(0.8, -2.2), xz - vec2(0.8, -2.2)) * 0.045);
          float b2 = exp(-dot(xz - vec2(12.2, -5.2), xz - vec2(12.2, -5.2)) * 0.030);
          float b3 = exp(-dot(xz - vec2(-10.8, -6.0), xz - vec2(-10.8, -6.0)) * 0.030);
          float b4 = exp(-dot(xz - vec2(31.0, -10.8), xz - vec2(31.0, -10.8)) * 0.024);
          float warmProx = clamp(b1 * 0.65 + b2 * 0.55 + b3 * 0.55 + b4 * 0.55, 0.0, 1.0);

          vec3 coolOverhead = mix(vec3(0.032, 0.145, 0.208), vec3(0.14, 0.48, 0.60), smoothstep(0.16, 0.86, vUv.y) * 0.82);
          vec3 warmScatter = vec3(0.84, 0.44, 0.26);
          vec3 col = mix(coolOverhead, warmScatter, clamp(warmProx * 0.36, 0.0, 0.38));

          float alpha = oval * bottomFade * cloud * camFade * mix(0.088, 0.148, uRainMix);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });

    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, 1);
    mesh.frustumCulled = false;
    mesh.renderOrder = 3;
    group.add(mesh);
    mats.push(mat);
  }

  return {
    group,
    update(time: number, rainMix: number, tint: THREE.Color, horizonGlow: THREE.Color) {
      sharedTime.value = time;
      sharedRainMix.value = rainMix;
      sharedTint.value.copy(tint);
      sharedHorizon.value.copy(horizonGlow);
    },
    dispose() {
      geom.dispose();
      for (const m of mats) m.dispose();
    },
  };
}

export function createBokehDustField() {
  const count = 640;
  const rng = seededRand(88142);
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  const modes = new Float32Array(count);
  const colors = new Float32Array(count * 3);

  const diamondWhite = new THREE.Color('#dceeff');
  const iceCyan = new THREE.Color('#8cd8f5');
  const crimsonEmber = new THREE.Color('#d8424c');
  const amberEmber = new THREE.Color('#d87e48');

  for (let i = 0; i < count; i++) {
    const roll = rng();
    const isEmber = roll >= 0.84;

    positions[i * 3] = -36 + rng() * 78;
    positions[i * 3 + 1] = 0.85 + rng() * 7.2;
    positions[i * 3 + 2] = -28 + rng() * 30;
    seeds[i] = rng() * 100.0;
    modes[i] = 0.0;

    let col: THREE.Color;
    if (isEmber) {
      col = rng() < 0.58 ? crimsonEmber : amberEmber;
    } else {
      col = rng() < 0.62 ? diamondWhite : iceCyan;
    }
    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  geom.setAttribute('aMode', new THREE.BufferAttribute(modes, 1));
  geom.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.ShaderMaterial({
    name: 'CosmicBokehDustShader',
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uRainMix: { value: 0 },
      uPixelRatio: { value: 1.5 },
    },
    vertexShader: /* glsl */ `
      attribute float aSeed;
      attribute float aMode;
      attribute vec3 aColor;

      uniform float uTime;
      uniform float uPixelRatio;

      varying vec3 vColor;
      varying float vBlurFactor;
      varying float vPulse;

      void main() {
        vColor = aColor;
        vec3 pos = position;
        float t = uTime * 0.28 + aSeed;
        pos.x += sin(t * 0.9) * 0.35;
        pos.y += mod(uTime * 0.12 + aSeed * 0.43, 3.2) * 0.55;
        pos.z += cos(t * 0.7) * 0.28;

        vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
        float dist = max(-mvPos.z, 1.8);
        vBlurFactor = aMode;
        vPulse = 0.45 + 0.55 * sin(uTime * 1.15 + aSeed * 3.1);

        float basePx = 1.4 + fract(aSeed * 7.3) * 1.1;
        float pxSize = basePx * uPixelRatio * (4.2 / dist);
        gl_PointSize = min(pxSize, 2.8 * uPixelRatio);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uRainMix;

      varying vec3 vColor;
      varying float vBlurFactor;
      varying float vPulse;

      void main() {
        vec2 uv = gl_PointCoord * 2.0 - 1.0;
        float r = length(uv);
        if (r > 1.0) discard;

        float pinpoint = exp(-r * r * 28.0);
        float alpha = pinpoint * vPulse * mix(0.34, 0.16, uRainMix);
        gl_FragColor = vec4(vColor * (0.85 + pinpoint * 0.45), alpha);
      }
    `,
  });

  const points = new THREE.Points(geom, mat);
  points.name = 'Cosmic_Bokeh_Dust';
  points.frustumCulled = false;
  points.renderOrder = 4;

  return {
    points,
    update(time: number, rainMix: number, pixelRatio: number) {
      mat.uniforms.uTime.value = time;
      mat.uniforms.uRainMix.value = rainMix;
      mat.uniforms.uPixelRatio.value = pixelRatio;
    },
    dispose() {
      geom.dispose();
      mat.dispose();
    },
  };
}

export const COSMIC_WATER_SHADER = {
  name: 'CosmicShallowsMirrorWaterShader',
  uniforms: {
    color: { value: null },
    tDiffuse: { value: null },
    textureMatrix: { value: null },
    uTime: { value: 0 },
    uRainMix: { value: 0 },
    uSunDir: { value: SUN_DIR_WORLD.clone() },
    uHorizonGlow: { value: SECTION_MOODS[0].horizonGlow.clone() },
    uMoodAccent: { value: SECTION_MOODS[0].accent.clone() },
    uPointerRipples: {
      value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, -100, 0)),
    },
    tNormalCalm: { value: null },
    tNormalRain: { value: null },
  },
  vertexShader: /* glsl */ `
    uniform mat4 textureMatrix;
    varying vec4 vUv;
    varying vec3 vWorldPos;

    void main() {
      vec4 worldPosition = modelMatrix * vec4(position, 1.0);
      vWorldPos = worldPosition.xyz;
      vUv = textureMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform vec3 color;
    uniform sampler2D tDiffuse;
    uniform sampler2D tNormalCalm;
    uniform sampler2D tNormalRain;
    uniform float uTime;
    uniform float uRainMix;
    uniform vec3 uSunDir;
    uniform vec3 uHorizonGlow;
    uniform vec3 uMoodAccent;
    uniform vec4 uPointerRipples[8];

    varying vec4 vUv;
    varying vec3 vWorldPos;

    ${GLSL_NOISE_LIB}

    vec2 evalRippleGrad(vec2 p, vec2 c, float freq, float decay, float amp) {
      vec2 d = p - c;
      float r = max(length(d), 0.0001);
      float fade = smoothstep(0.0, 0.16, r) * exp(-r * decay);
      float wave = cos(r * freq - uTime * 2.15) * freq * fade * amp;
      return (d / r) * wave;
    }

    vec3 pointerRippleData(vec2 p) {
      vec2 acc = vec2(0.0);
      float glowAcc = 0.0;
      for (int i = 0; i < 8; i++) {
        vec4 rp = uPointerRipples[i];
        if (rp.w > 0.001) {
          float age = uTime - rp.z;
          if (age >= 0.0 && age < 4.5) {
            vec2 d = p - rp.xy;
            float dist = max(length(d), 0.0001);
            float radius = age * 2.8;
            float timeFade = exp(-age * 1.45) * smoothstep(0.0, 0.06, age);
            float ringMask = exp(-sq((dist - radius) * 5.2));
            float osc = sin((dist - radius) * 16.0);
            acc += (d / dist) * (ringMask * osc * timeFade * rp.w * 0.24);
            glowAcc += ringMask * (0.55 + 0.45 * abs(osc)) * timeFade * rp.w;
          }
        }
      }
      return vec3(acc, glowAcc);
    }

    vec2 rainDropSlope(vec2 p) {
      vec2 acc = vec2(0.0);
      for (int layer = 0; layer < 3; layer++) {
        float scale = layer == 0 ? 2.2 : (layer == 1 ? 4.4 : 8.2);
        vec2 uv = p * scale;
        vec2 id = floor(uv);
        vec2 gv = fract(uv) - 0.5;
        vec2 rnd = hash22(id + float(layer) * 37.0);
        float age = fract(uTime * (0.52 + 0.18 * float(layer)) + rnd.x);
        vec2 center = (rnd - 0.5) * 0.56;
        vec2 delta = gv - center;
        float dist = length(delta) + 0.0001;
        float radius = age * 0.45;
        float ringEnv = exp(-sq((dist - radius) * 48.0)) * (1.0 - age) * smoothstep(0.0, 0.07, age);
        float osc = sin((dist - radius) * 74.0);
        acc += (delta / dist) * ringEnv * osc * (layer == 2 ? 0.55 : 1.0);
      }
      return acc * 0.24;
    }

    float voronoiRidge(vec2 uv) {
      vec2 i = floor(uv);
      vec2 f = fract(uv);
      float f1 = 8.0;
      float f2 = 8.0;
      for (int y = -1; y <= 1; y++) {
        for (int x = -1; x <= 1; x++) {
          vec2 n = vec2(float(x), float(y));
          vec2 pt = hash22(i + n);
          pt = 0.5 + 0.42 * sin(uTime * 0.65 + 6.2831 * pt);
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
      float v = clamp(1.0 - edge * 4.4, 0.0, 1.0);
      return v * v * v;
    }

    float staticVoronoiEdge(vec2 uv) {
      vec2 i = floor(uv);
      vec2 f = fract(uv);
      float f1 = 8.0;
      float f2 = 8.0;
      for (int y = -1; y <= 1; y++) {
        for (int x = -1; x <= 1; x++) {
          vec2 n = vec2(float(x), float(y));
          vec2 pt = 0.14 + 0.72 * hash22(i + n);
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
      return 1.0 - smoothstep(0.0, 0.11, edge);
    }

    vec3 seabedCausticsRGB(vec2 bp, vec2 dispDir) {
      vec2 warp = vec2(
        noise2(bp * 1.35 + vec2(uTime * 0.14, 0.0)),
        noise2(bp * 1.35 + vec2(3.1, -uTime * 0.11))
      ) - 0.5;
      vec2 q = bp * 2.65 + warp * 0.36;
      vec2 dOff = dispDir * 0.018;

      float cr = voronoiRidge(q + dOff) * 0.52
               + voronoiRidge((q + dOff) * 1.85 + vec2(3.7, -2.1)) * 0.34
               + voronoiRidge((q + dOff) * 3.35 - vec2(1.9, 5.4)) * 0.22;
      float cg = voronoiRidge(q) * 0.52
               + voronoiRidge(q * 1.85 + vec2(3.7, -2.1)) * 0.34
               + voronoiRidge(q * 3.35 - vec2(1.9, 5.4)) * 0.22;
      float cb = voronoiRidge(q - dOff) * 0.52
               + voronoiRidge((q - dOff) * 1.85 + vec2(3.7, -2.1)) * 0.34
               + voronoiRidge((q - dOff) * 3.35 - vec2(1.9, 5.4)) * 0.22;
      return vec3(cr, cg, cb);
    }

    vec3 beaconSparkle(vec3 lPos, vec3 lCol, vec3 wPos, vec3 viewD, vec3 sNorm) {
      vec3 toL = lPos - wPos;
      float d = length(toL);
      vec3 L = toL / max(d, 0.001);
      vec3 H = normalize(viewD + L);
      float ndh = max(dot(sNorm, H), 0.0);
      float att = 1.0 / (1.0 + d * d * 0.028);
      float tight = safePow(ndh, 240.0) * 1.45 + safePow(ndh, 46.0) * 0.16;
      return lCol * tight * att;
    }

    void main() {
      vec2 p = vWorldPos.xz;
      float camDist = length(cameraPosition - vWorldPos);

      // Delicate fine meniscus ripples anchored under Hero, landmarks, and nearby basalt stones
      vec2 menSlope = vec2(0.0);
      menSlope += evalRippleGrad(p, vec2(0.65, -0.20), 21.0, 0.95, 0.015);
      menSlope += evalRippleGrad(p, vec2(12.2, -4.40), 20.0, 0.85, 0.013);
      menSlope += evalRippleGrad(p, vec2(-10.6, -5.20), 20.5, 0.80, 0.013);
      menSlope += evalRippleGrad(p, vec2(-21.8, -7.00), 19.5, 0.78, 0.012);
      menSlope += evalRippleGrad(p, vec2(31.0, -11.0), 19.0, 0.72, 0.011);
      menSlope += evalRippleGrad(p, vec2(-3.9, -4.4), 23.0, 1.15, 0.013);
      menSlope += evalRippleGrad(p, vec2(4.9, -3.3), 24.0, 1.15, 0.012);

      // Calm glassy urban puddles (tamed repetitive capillary wave bands)
      float windPatch = smoothstep(0.28, 0.76, fbm2(p * 0.16 - vec2(uTime * 0.022, -uTime * 0.014)));
      vec2 capWave = vec2(
        cos(p.x * 5.2 + p.y * 3.8 - uTime * 0.95) * 0.0038
          + sin(p.x * 11.8 - p.y * 9.4 + uTime * 1.25) * 0.0022
          + cos(p.x * 23.5 + p.y * 19.2 - uTime * 1.55) * 0.0011,
        sin(p.x * 4.4 - p.y * 5.6 + uTime * 0.82) * 0.0038
          + cos(p.x * 10.6 + p.y * 12.2 - uTime * 1.32) * 0.0022
          + sin(p.x * 21.4 - p.y * 24.1 + uTime * 1.65) * 0.0011
      ) * mix(0.38, 1.25, windPatch);

      // Tighter dual-scale normal sampling for finer calm/rain surface grain
      vec2 calmUv1 = p * 0.14 + vec2(uTime * 0.004, -uTime * 0.003);
      vec2 calmUv2 = p * 0.34 - vec2(uTime * 0.005, uTime * 0.004);
      vec2 calmN = (texture2D(tNormalCalm, calmUv1).xy * 2.0 - 1.0) * 0.65
                 + (texture2D(tNormalCalm, calmUv2).xy * 2.0 - 1.0) * 0.35;

      vec2 rainUv1 = p * 0.18 + vec2(uTime * 0.014, uTime * 0.010);
      vec2 rainUv2 = p * 0.38 - vec2(uTime * 0.019, -uTime * 0.013);
      vec2 rainN = (texture2D(tNormalRain, rainUv1).xy * 2.0 - 1.0) * 0.58
                 + (texture2D(tNormalRain, rainUv2).xy * 2.0 - 1.0) * 0.42;

      vec2 liveRain = rainDropSlope(p) * uRainMix;
      vec2 texSlope = mix(calmN * 0.09 * mix(0.45, 1.20, windPatch), rainN * 0.85, uRainMix);
      vec3 ptrData = pointerRippleData(p);
      vec2 ptrSlope = ptrData.xy;

      // High-frequency foreground wet micro-ripple normal layer (drives crisp specular sparkle field)
      float nearDetail = 1.0 - smoothstep(4.0, 38.0, camDist);
      vec2 mp1 = p * 5.2 + vec2(uTime * 0.42, -uTime * 0.32);
      vec2 mp2 = p * 11.4 - vec2(uTime * 0.58, uTime * 0.44);
      float mh0 = noise2(mp1) * 0.6 + noise2(mp2) * 0.4;
      vec2 microGrad = vec2(
        noise2(mp1 + vec2(0.08, 0.0)) * 0.6 + noise2(mp2 + vec2(0.18, 0.0)) * 0.4 - mh0,
        noise2(mp1 + vec2(0.0, 0.08)) * 0.6 + noise2(mp2 + vec2(0.0, 0.18)) * 0.4 - mh0
      );
      vec2 capMicro = vec2(
        sin(p.x * 16.5 + p.y * 12.8 - uTime * 2.0) * 0.08 + cos(p.x * 29.0 - p.y * 23.0 + uTime * 1.6) * 0.06,
        cos(p.x * 14.2 - p.y * 17.6 + uTime * 1.8) * 0.08 + sin(p.x * 26.0 + p.y * 31.0 - uTime * 2.2) * 0.06
      );
      vec2 microSlope = (microGrad * 2.1 + capMicro) * nearDetail * mix(0.65, 1.35, windPatch);

      // Smoothly damp wave distortion toward horizon so reflection meets sky dome seamlessly
      float distDamp = 1.0 - smoothstep(26.0, 125.0, camDist);
      vec2 slope = (menSlope + capWave + texSlope + liveRain + ptrSlope) * distDamp;

      float distort = mix(0.0055, 0.024, uRainMix);
      vec4 projUv = vUv;
      float wSafe = max(projUv.w, 0.0001);
      vec2 uvShift = slope * distort * wSafe;
      projUv.xy += uvShift;

      // Subtle RGB dispersion along wave crests
      vec2 dispShift = uvShift * 0.16;
      float reflR = texture2DProj(tDiffuse, vec4(projUv.xy + dispShift, projUv.zw)).r;
      float reflG = texture2DProj(tDiffuse, projUv).g;
      float reflB = texture2DProj(tDiffuse, vec4(projUv.xy - dispShift, projUv.zw)).b;
      vec3 refl = vec3(reflR, reflG, reflB) * color;

      vec3 viewDir = normalize(cameraPosition - vWorldPos);
      vec3 surfN = normalize(vec3(slope.x * 0.42, 1.0, slope.y * 0.42));
      vec3 sparkN = normalize(vec3((slope.x + microSlope.x * 0.48) * 0.65, 1.0, (slope.y + microSlope.y * 0.48) * 0.65));
      float ndv = clamp(dot(surfN, viewDir), 0.0, 1.0);
      float fn = 1.0 - ndv;
      float fresnel = 0.08 + 0.92 * safePow(fn, 3.6);

      // Ink-wet obsidian shallow floor + delicate localized caustics around Hero only
      float depthFade = exp(-camDist * 0.048);
      vec3 underwater = vec3(0.0012, 0.0042, 0.0082);
      if (depthFade > 0.02) {
        vec3 refr = refract(-viewDir, surfN, 0.75);
        float depth = 0.22 + 0.14 * noise2(p * 0.48);
        vec2 bedPos = p + refr.xz * (depth / max(-refr.y, 0.18));

        float sandRipple = 0.5 + 0.5 * sin(bedPos.x * 1.6 + bedPos.y * 1.0 + noise2(bedPos * 0.9) * 1.4);
        vec3 bedAlbedo = mix(vec3(0.0012, 0.0042, 0.0082), vec3(0.005, 0.012, 0.022), sandRipple * 0.45);

        vec2 dispDir = refr.xz / max(length(refr.xz), 0.001);
        vec3 caustics = seabedCausticsRGB(bedPos, dispDir);
        float localCaustic = exp(-dot(p, p) * 0.06);
        float bioShift = 0.5 + 0.5 * sin(bedPos.x * 0.32 - bedPos.y * 0.26 + uTime * 0.24);
        vec3 causticTint = mix(vec3(0.18, 0.68, 0.86), mix(vec3(0.54, 0.40, 0.90), uMoodAccent * 0.80, 0.40), bioShift * 0.55);
        vec3 litFloor = bedAlbedo + causticTint * caustics * (0.06 * localCaustic) * mix(1.0, 0.45, uRainMix);
        underwater = mix(underwater, litFloor, depthFade);
      }

      float horizonFade = smoothstep(75.0, 210.0, length(p));
      vec3 reflDark = refl * mix(0.68, 0.96, horizonFade);
      vec3 waterBase = mix(underwater, reflDark, fresnel);

      // Overgrown wet earth, velvet moss & meandering calm mirror stream
      float streamCenter = 0.45 + (1.0 - p.y) * 0.22 + sin(p.y * 0.28 + 0.4) * 0.72;
      float streamDist = abs(p.x - streamCenter);
      float nearFloor = 1.0 - smoothstep(14.0, 66.0, camDist);

      vec2 qWarp = vec2(fbm2(p * 0.16), fbm2(p * 0.16 + vec2(5.2, 1.3))) - 0.5;
      vec2 pw = p + qWarp * 2.2;

      float bankWarp = (fbm2(p * 0.14 + vec2(1.7, -2.3)) - 0.5) * 1.15
                     + (fbm2(p * 0.30 + vec2(-3.1, 4.2)) - 0.5) * 0.28;
      float streamHalfW = max(0.85, 1.42 + 0.34 * sin(p.y * 0.22) + bankWarp * 0.52);
      float streamWater = 1.0 - smoothstep(streamHalfW * 0.68, streamHalfW * 1.16, streamDist);
      float heroMirrorBasin = 1.0 - smoothstep(1.65, 2.75, length(p - vec2(0.75, -0.35)) + bankWarp * 0.38);
      float monoPool = (1.0 - smoothstep(1.85, 3.25, length(p - vec2(11.8, -4.4)) + bankWarp * 0.45)) * 0.96;
      float astroPool = (1.0 - smoothstep(2.05, 3.65, length(p - vec2(-10.4, -4.8)) + bankWarp * 0.48)) * 0.96;
      float gamesPool = (1.0 - smoothstep(2.6, 4.4, length(p - vec2(-21.2, -7.8)) + bankWarp * 0.60)) * 0.96;
      float contactPool = (1.0 - smoothstep(2.4, 4.2, length(p - vec2(30.8, -10.4)) + bankWarp * 0.60)) * 0.96;
      float outerMarshPool = smoothstep(0.62, 0.76, fbm2(pw * 0.11 + vec2(4.2, -1.9)) + uRainMix * 0.12);
      float puddleLocal = clamp(
        max(
          max(streamWater, heroMirrorBasin),
          max(max(monoPool, astroPool), max(max(gamesPool, contactPool), outerMarshPool))
        ),
        0.0,
        1.0
      );
      float puddleMask = mix(puddleLocal, 1.0, smoothstep(46.0, 86.0, camDist));
      float puddleEdge = puddleMask * (1.0 - puddleMask) * 4.0;

      vec3 groundBase = waterBase;
      float mudSparkleMask = 0.0;
      float dryMossFactor = 0.0;
      if (nearFloor > 0.01 && puddleMask < 0.99) {
        float gCoarse = noise2(p * 22.0);
        float gMid = noise2(p * 62.0) * (1.0 - smoothstep(10.0, 38.0, camDist));
        float gFine = noise2(p * 135.0) * (1.0 - smoothstep(5.0, 22.0, camDist));
        float grain = gCoarse * 0.45 + gMid * 0.35 + gFine * 0.20;

        vec2 gx = vec2(
          noise2((p + vec2(0.022, 0.0)) * 22.0) - gCoarse,
          noise2((p + vec2(0.0, 0.022)) * 22.0) - gCoarse
        ) * 5.8;
        vec3 earthN = normalize(vec3((gx.x + slope.x * 0.25) * 0.48, 1.0, (gx.y + slope.y * 0.25) * 0.48));

        float crackA = staticVoronoiEdge(p * 0.54 + (vec2(noise2(p * 1.3), noise2(p * 1.3 + 9.2)) - 0.5) * 0.42);
        float crackB = staticVoronoiEdge(p * 1.55 + 3.7) * 0.52 * (1.0 - smoothstep(8.0, 34.0, camDist));
        float crackMask = clamp(crackA + crackB, 0.0, 1.0);

        float dampMud = clamp(smoothstep(0.20, 0.76, fbm2(pw * 0.45 + 6.7)) + puddleEdge * 0.45 + uRainMix * 0.35, 0.0, 1.0);

        // Wet river-silt / dark peat mud base
        vec3 mudCol = mix(vec3(0.013, 0.011, 0.009), vec3(0.032, 0.026, 0.019), grain);

        // Velvety woodland moss carpet & dried autumn humus flecks along outer banks
        float mossNoise = fbm2(pw * 0.48 + vec2(8.1, -4.2));
        float mossMask = smoothstep(0.24, 0.60, mossNoise + (1.0 - puddleMask) * 0.36 - puddleEdge * 0.48);
        dryMossFactor = mossMask * (1.0 - puddleMask);
        vec3 mossCol = mix(vec3(0.011, 0.028, 0.012), vec3(0.030, 0.054, 0.018), grain);
        float humusFlecks = smoothstep(0.56, 0.88, noise2(p * 6.5));
        mossCol = mix(mossCol, vec3(0.044, 0.028, 0.012), humusFlecks * 0.45);

        vec3 earthAlbedo = mix(mudCol, mossCol, mossMask);
        earthAlbedo = mix(earthAlbedo, vec3(0.014, 0.032, 0.015), crackMask * 0.58);
        earthAlbedo *= mix(1.0, 0.50, puddleEdge);

        float earthNdl = max(dot(earthN, normalize(uSunDir)), 0.0);
        float earthFres = 0.04 + 0.96 * safePow(1.0 - clamp(dot(earthN, viewDir), 0.0, 1.0), 4.2);

        float glossWeight = mix(mix(0.18, 0.32, dampMud), 0.03, mossMask);
        vec3 mudRefl = refl * glossWeight * earthFres;
        vec3 crackWater = refl * crackMask * 0.24 * (1.0 - mossMask * 0.78);

        float mudSparkPeak = safePow(max(grain, 0.0), 7.8) * (0.25 + 0.75 * dampMud) * (1.0 - mossMask * 0.85) * nearFloor;
        mudSparkleMask = mudSparkPeak * (1.0 - puddleMask);

        vec3 earthLit = earthAlbedo * (0.58 + 0.42 * earthNdl) + mudRefl + crackWater + vec3(0.28, 0.42, 0.46) * mudSparkPeak * 0.16;

        float leafSpec = smoothstep(0.78, 0.94, noise2(p * 14.0)) * puddleEdge * (1.0 - uRainMix * 0.5);
        earthLit = mix(earthLit, vec3(0.026, 0.042, 0.018), leafSpec * 0.55);

        groundBase = mix(earthLit, waterBase, puddleMask);
      }

      // Subtle astral halo beneath Hero/landmarks + responsive cursor ripple bioluminescence
      float bioPulse = 0.84 + 0.16 * sin(uTime * 0.95);
      float fishHalo = exp(-dot(p - vec2(0.65, -0.20), p - vec2(0.65, -0.20)) * 0.16) * bioPulse;
      float landmarkHalo = exp(-dot(p - vec2(12.2, -4.40), p - vec2(12.2, -4.40)) * 0.045) * 0.45
                         + exp(-dot(p - vec2(-10.6, -5.20), p - vec2(-10.6, -5.20)) * 0.045) * 0.40;
      float puddleBioScale = mix(0.22, 1.0, puddleMask);
      vec3 bioGlow = mix(vec3(0.16, 0.72, 0.88), vec3(0.88, 0.26, 0.34), 0.30 + 0.20 * sin(uTime * 0.4))
                   * (fishHalo * 0.09 + landmarkHalo * 0.10) * depthFade * puddleBioScale;
      vec3 ptrBio = mix(vec3(0.28, 0.88, 1.0), vec3(0.92, 0.34, 0.46), 0.35) * min(ptrData.z, 1.6) * 0.42 * distDamp * puddleBioScale;

      // Crisp discrete pinpoint wet micro-sparkle lattice (gated strictly to water & wet mud) + warm lantern streaks
      float waterGlitterMask = smoothstep(0.32, 0.85, puddleMask);
      vec3 waterCoronaDir = normalize(vec3(0.28, 0.22, -0.93));
      vec3 halfCorona = normalize(viewDir + waterCoronaDir);
      float ndhC = max(dot(sparkN, halfCorona), 0.0);
      float glintTight = safePow(ndhC, 540.0);
      float coronaCone = safePow(max(dot(surfN, halfCorona), 0.0), 14.0);

      vec2 spUvA = p * 9.5 + vec2(uTime * 0.24, -uTime * 0.16);
      vec2 spUvB = p * 18.5 - vec2(uTime * 0.30, uTime * 0.22);
      float rA = 1.0 - abs(noise2(spUvA) - 0.5) * 2.0;
      float rB = 1.0 - abs(noise2(spUvB) - 0.5) * 2.0;
      float microPin = smoothstep(0.87, 0.995, rA * rB * 1.48 + abs(microSlope.x + microSlope.y) * 0.42);
      float microGlint = microPin * microPin * (0.20 + 0.80 * coronaCone) * nearDetail;

      vec3 coronaSparkles = (vec3(1.65, 2.05, 2.35) * ((glintTight * 0.62 + microGlint * 0.78) * waterGlitterMask + mudSparkleMask * 0.18 * (1.0 - dryMossFactor))) * mix(1.0, 0.55, uRainMix);

      vec3 warmBeacons =
        beaconSparkle(vec3(-4.8, 1.1, -6.2), vec3(1.85, 0.28, 0.26), vWorldPos, viewDir, sparkN) +
        beaconSparkle(vec3(13.4, 0.95, -6.2), vec3(1.85, 0.28, 0.26), vWorldPos, viewDir, sparkN) +
        beaconSparkle(vec3(4.2, 1.2, -4.6), vec3(1.9, 0.78, 0.36), vWorldPos, viewDir, sparkN) +
        beaconSparkle(vec3(3.4, 0.45, -2.5), vec3(2.35, 1.15, 0.44), vWorldPos, viewDir, sparkN) +
        beaconSparkle(vec3(-2.7, 0.42, -2.1), vec3(2.25, 1.05, 0.42), vWorldPos, viewDir, sparkN) +
        beaconSparkle(vec3(13.8, 0.55, -3.5), vec3(2.40, 1.12, 0.45), vWorldPos, viewDir, sparkN) +
        beaconSparkle(vec3(11.5, 2.2, -46.0), vec3(1.45, 0.22, 0.24), vWorldPos, viewDir, sparkN) +
        beaconSparkle(vec3(22.0, 2.2, -26.0), vec3(2.15, 0.96, 0.38), vWorldPos, viewDir, sparkN) +
        beaconSparkle(vec3(-20.0, 1.45, -8.8), vec3(0.55, 1.55, 1.95), vWorldPos, viewDir, sparkN) +
        beaconSparkle(vec3(-19.8, 2.8, -9.6), vec3(1.95, 0.52, 0.38), vWorldPos, viewDir, sparkN) +
        beaconSparkle(vec3(32.9, 1.35, -9.6), vec3(2.25, 1.25, 0.52), vWorldPos, viewDir, sparkN) +
        beaconSparkle(vec3(31.0, 4.9, -11.0), vec3(1.65, 0.24, 0.28), vWorldPos, viewDir, sparkN);
      warmBeacons = warmBeacons * (waterGlitterMask * 0.92 + 0.06 * (1.0 - dryMossFactor) + mudSparkleMask * 0.22)
                  + vec3(1.65, 0.28, 0.26) * microPin * exp(-dot(p - vec2(-4.2, -4.8), p - vec2(-4.2, -4.8)) * 0.045) * nearDetail * 0.16 * waterGlitterMask;

      vec3 glitter = coronaSparkles + warmBeacons;

      // Crisp ice-white crest highlight on raindrop ripples
      float crestSpark = smoothstep(0.20, 0.76, length(liveRain + rainN * 0.45)) * uRainMix * distDamp;
      vec3 rainCrest = vec3(0.46, 0.82, 0.98) * crestSpark * 0.48 * mix(0.30, 1.0, puddleMask);

      // Far water melts seamlessly into its undistorted mirror reflection
      vec3 finalColor = mix(groundBase + bioGlow + ptrBio + glitter + rainCrest, refl, horizonFade);

      gl_FragColor = vec4(finalColor, 1.0);
    }
  `,
};

export const COSMIC_SSAO_SHADER = {
  name: 'CosmicMultiScaleSSAOShader',
  uniforms: {
    tDiffuse: { value: null },
    tDepth: { value: null },
    uResolution: { value: new THREE.Vector2(1440, 900) },
    uCameraNear: { value: 0.05 },
    uCameraFar: { value: 900.0 },
    uProjScale: { value: 3.16 },
    uAspect: { value: 1.6 },
    uRainMix: { value: 0.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform sampler2D tDepth;
    uniform vec2 uResolution;
    uniform float uCameraNear;
    uniform float uCameraFar;
    uniform float uProjScale;
    uniform float uAspect;
    uniform float uRainMix;

    varying vec2 vUv;

    float readViewZ(vec2 uv) {
      float d = texture2D(tDepth, clamp(uv, 0.0005, 0.9995)).x;
      float zNdc = 2.0 * d - 1.0;
      return (2.0 * uCameraNear * uCameraFar) / (zNdc * (uCameraFar - uCameraNear) - (uCameraFar + uCameraNear));
    }

    vec3 readViewPos(vec2 uv) {
      float zView = readViewZ(uv);
      float dist = -zView;
      vec2 ndc = uv * 2.0 - 1.0;
      float invProj = 1.0 / max(uProjScale, 0.001);
      return vec3(ndc.x * dist * uAspect * invProj, ndc.y * dist * invProj, zView);
    }

    void main() {
      vec4 base = texture2D(tDiffuse, vUv);
      if (!(base.r >= 0.0 && base.r <= 64.0)) base.r = 0.0;
      if (!(base.g >= 0.0 && base.g <= 64.0)) base.g = 0.0;
      if (!(base.b >= 0.0 && base.b <= 64.0)) base.b = 0.0;
      float rawD = texture2D(tDepth, vUv).x;
      if (rawD >= 0.9994) {
        gl_FragColor = base;
        return;
      }

      vec3 pC = readViewPos(vUv);
      float dist = -pC.z;
      float distFade = 1.0 - smoothstep(26.0, 48.0, dist);
      if (distFade <= 0.005) {
        gl_FragColor = base;
        return;
      }

      // Protect emissive signage, HeroFish bioluminescence & bright water glints in linear HDR
      float lum = dot(base.rgb, vec3(0.2126, 0.7152, 0.0722));
      float lumProtect = 1.0 - smoothstep(0.28, 0.86, lum);
      if (lumProtect <= 0.01) {
        gl_FragColor = base;
        return;
      }

      vec2 texel = 1.0 / max(uResolution, vec2(1.0));
      // Silhouette-safe view-space surface normal reconstruction (zero outline halos)
      vec3 pL = readViewPos(vUv - vec2(texel.x, 0.0));
      vec3 pR = readViewPos(vUv + vec2(texel.x, 0.0));
      vec3 pD = readViewPos(vUv - vec2(0.0, texel.y));
      vec3 pU = readViewPos(vUv + vec2(0.0, texel.y));

      vec3 dPdxL = pC - pL;
      vec3 dPdxR = pR - pC;
      vec3 dPdx = (abs(dPdxL.z) < abs(dPdxR.z)) ? dPdxL : dPdxR;

      vec3 dPdyD = pC - pD;
      vec3 dPdyU = pU - pC;
      vec3 dPdy = (abs(dPdyD.z) < abs(dPdyU.z)) ? dPdyD : dPdyU;

      vec3 nRaw = cross(dPdx, dPdy);
      float nLen = length(nRaw);
      if (nLen < 0.0000001) {
        gl_FragColor = base;
        return;
      }
      vec3 vN = nRaw / nLen;

      // Structured 4x4 Bayer rotation angle for uniform low-discrepancy Vogel disk sampling
      vec2 pix = mod(floor(gl_FragCoord.xy), 4.0);
      float rot = fract((pix.x * 0.25 + pix.y * 0.0625) + pix.y * 0.5) * 6.2831853;

      // Two physical scales: tight contact shadow (0.105m: rock-on-mud, roots, flowers) + architectural crevice AO (0.48m: piers, arches)
      float rContactWorld = 0.105;
      float rCreviceWorld = 0.48;
      float uvScale = 0.5 * uProjScale / max(dist, 0.42);
      float uvContactY = clamp(rContactWorld * uvScale, texel.y * 1.6, 0.032);
      float uvCreviceY = clamp(rCreviceWorld * uvScale, texel.y * 3.0, 0.064);
      float invAspect = 1.0 / max(uAspect, 0.001);

      float biasContact = 0.010 + 0.0016 * dist;
      float biasCrevice = 0.024 + 0.0028 * dist;
      float occContact = 0.0;
      float occCrevice = 0.0;

      for (int i = 0; i < 16; i++) {
        float fi = float(i);
        float ang = fi * 2.3999632 + rot;
        vec2 dir = vec2(cos(ang), sin(ang));
        float rFrac = sqrt((fi + 0.5) / 16.0);

        if (i < 10) {
          float rf = sqrt((fi + 0.5) / 10.0);
          vec2 sUv = vUv + vec2(dir.x * invAspect, dir.y) * (uvContactY * rf);
          vec3 pS = readViewPos(sUv);
          vec3 v = pS - pC;
          float d2 = dot(v, v);
          float dz = abs(pS.z - pC.z);
          float rangeW = smoothstep(rContactWorld * 1.45, rContactWorld * 0.18, sqrt(d2))
                       * smoothstep(rContactWorld * 1.25, rContactWorld * 0.15, dz);
          float h = max(0.0, dot(v, vN) - biasContact);
          occContact += min((h / (d2 + 0.0014)) * 0.16, 1.0) * rangeW;
        } else {
          float rf = sqrt((fi - 9.5) / 6.0);
          vec2 sUv = vUv + vec2(dir.x * invAspect, dir.y) * (uvCreviceY * rf * rFrac);
          vec3 pS = readViewPos(sUv);
          vec3 v = pS - pC;
          float d2 = dot(v, v);
          float dz = abs(pS.z - pC.z);
          float rangeW = smoothstep(rCreviceWorld * 1.35, rCreviceWorld * 0.20, sqrt(d2))
                       * smoothstep(rCreviceWorld * 1.15, rCreviceWorld * 0.18, dz);
          float h = max(0.0, dot(v, vN) - biasCrevice);
          occCrevice += min((h / (d2 + 0.0085)) * 0.22, 1.0) * rangeW;
        }
      }

      float aoContact = 1.0 - clamp((occContact / 10.0) * 1.32, 0.0, 0.72);
      float aoCrevice = 1.0 - clamp((occCrevice / 6.0) * 1.18, 0.0, 0.56);
      float aoRaw = min(aoContact, aoCrevice * 0.92 + 0.08);
      float aoFinal = mix(1.0, aoRaw, distFade * lumProtect * mix(1.0, 0.88, uRainMix));

      // Deep sanctuary moss-umber / slate contact shadow tint (natural indirect bounce color, never chalky grey)
      vec3 shadowTint = vec3(0.14, 0.19, 0.21);
      vec3 shaded = base.rgb * mix(shadowTint, vec3(1.0), aoFinal);

      gl_FragColor = vec4(shaded, base.a);
    }
  `,
};

export const COSMIC_FILM_SHADER = {
  name: 'CosmicFilmGradeShader',
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uRainMix: { value: 0 },
    uResolution: { value: new THREE.Vector2(1440, 900) },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uRainMix;
    uniform vec2 uResolution;

    varying vec2 vUv;

    float filmHash(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec2 centered = vUv - 0.5;
      float r2 = dot(centered, centered);

      // Delicate optical edge dispersion (zero shift at center, crisp focal glass preserved)
      vec2 shift = centered * (0.0010 * r2 * 4.0);
      float cr = texture2D(tDiffuse, clamp(vUv + shift, 0.0, 1.0)).r;
      vec4 base = texture2D(tDiffuse, vUv);
      float cb = texture2D(tDiffuse, clamp(vUv - shift, 0.0, 1.0)).b;
      vec3 col = vec3(cr, base.g, cb);

      // Soft Fog-Glow isotropic + anamorphic optical halation around luminous fish, wildflowers & planet corona
      vec3 fogHalation = vec3(0.0);
      vec2 texel = 1.0 / max(uResolution, vec2(1.0));
      for (int k = -4; k <= 4; k++) {
        float fk = float(k);
        float w = exp(-abs(fk) * 0.46);
        vec3 sx = texture2D(tDiffuse, clamp(vUv + vec2(fk * texel.x * 6.5, 0.0), 0.0, 1.0)).rgb;
        vec3 sy = texture2D(tDiffuse, clamp(vUv + vec2(0.0, fk * texel.y * 5.2), 0.0, 1.0)).rgb;
        float hlx = max(dot(sx, vec3(0.2126, 0.7152, 0.0722)) - 0.86, 0.0);
        float hly = max(dot(sy, vec3(0.2126, 0.7152, 0.0722)) - 0.88, 0.0);
        fogHalation += (sx * hlx * 0.65 + sy * hly * 0.35) * w;
      }
      col += fogHalation * vec3(0.84, 0.94, 1.02) * (0.095 * mix(1.0, 0.60, uRainMix));

      // AgX-like smooth highlight rolloff + oceanic-teal shadow harmony (zero milky grey lift)
      vec3 curved = col * col * (3.0 - 2.0 * col);
      col = mix(col, curved, 0.24);
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col *= mix(vec3(0.84, 0.97, 1.04), vec3(1.0), smoothstep(0.0, 0.30, lum));
      col *= mix(1.0, 0.95, uRainMix * 0.22);

      // Soft optical vignette framing the stage
      float vig = 1.0 - smoothstep(0.42, 1.28, length(centered * 1.48)) * 0.30;
      col *= vig;

      // Clean fine analog film micro-grain preventing dark sky banding
      vec2 grainCoord = vUv * uResolution + fract(uTime * 19.7) * 97.3;
      float grain = (filmHash(grainCoord) - 0.5) * mix(0.016, 0.011, smoothstep(0.0, 0.5, lum));
      col = clamp(col + vec3(grain), 0.0, 1.0);

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

export function createComposerPass(shader: object): ShaderPass {
  return new ShaderPass(shader);
}

export function createAstralShoalSystem() {
  // 240 GPU-instanced 3D slender swimming astral minnows gliding across all 5 section corridors
  const count = 240;
  const rng = seededRand(20261130);

  // Sculpted 3D organic fusiform fish body + forked crescent caudal fin (head at +Z, tail at -Z; zero cone artifacts)
  const rings = 9;
  const sides = 8;
  const vCount = (rings + 1) * sides;
  const fPos = new Float32Array(vCount * 3);
  const fIdx: number[] = [];
  // Profile [z, halfWidthX, halfHeightY] from nose (+0.14) -> dorsal hump -> narrow peduncle -> forked tail (-0.16)
  const profile: readonly [number, number, number][] = [
    [0.140, 0.001, 0.001],
    [0.115, 0.014, 0.018],
    [0.075, 0.021, 0.030],
    [0.025, 0.020, 0.032],
    [-0.025, 0.014, 0.024],
    [-0.068, 0.007, 0.012],
    [-0.095, 0.004, 0.009], // narrow caudal peduncle!
    [-0.125, 0.003, 0.026],
    [-0.150, 0.002, 0.038],
    [-0.168, 0.001, 0.018],
  ];
  for (let r = 0; r <= rings; r++) {
    const [zp, rx, ry] = profile[r];
    for (let s = 0; s < sides; s++) {
      const a = (s / sides) * Math.PI * 2;
      const k = (r * sides + s) * 3;
      fPos[k] = Math.cos(a) * rx;
      // Slight swallowtail notch at very last ring
      const yNotch = r === rings && Math.abs(Math.sin(a)) < 0.45 ? 0.25 : 1.0;
      fPos[k + 1] = Math.sin(a) * ry * yNotch;
      fPos[k + 2] = zp;
    }
  }
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < sides; s++) {
      const sNext = (s + 1) % sides;
      const a = r * sides + s;
      const b = r * sides + sNext;
      const c = (r + 1) * sides + s;
      const d = (r + 1) * sides + sNext;
      fIdx.push(a, c, b, b, c, d);
    }
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(fPos, 3));
  geom.setIndex(fIdx);
  geom.computeVertexNormals();

  const orbitParams = new Float32Array(count * 4); // [radius, speed, phase, bobAmp]
  const centers = new Float32Array(count * 3);

  const shoalZones: readonly [number, number, number, number, number][] = [
    // [cx, cy, cz, radMin, radMax] — mid-height colonnade schools below planet discs
    [1.8, 1.35, -12.5, 2.6, 6.8],   // 01 Apps mid-background shoal
    [-3.6, 1.55, -16.5, 2.8, 6.2],  // 01 Apps left colonnade shoal
    [12.4, 1.45, -9.8, 2.2, 5.4],   // 02 Web sanctuary shoal
    [-20.4, 1.55, -12.4, 2.6, 6.2], // 03 Games sunken colonnade shoal
    [-10.6, 1.35, -10.6, 2.4, 5.8], // 04 About observatory shoal
    [30.8, 1.55, -15.4, 3.0, 6.8],  // 05 Contact relay gate shoal
  ];

  const dummy = new THREE.Object3D();
  const mat = new THREE.ShaderMaterial({
    name: 'M_Astral_Minnow_Shoal_3D',
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uRainMix: { value: 0 },
    },
    vertexShader: /* glsl */ `
      attribute vec4 aOrbit;
      attribute vec3 aCenter;

      uniform float uTime;

      varying vec3 vWp;
      varying vec3 vWn;
      varying float vTailFrac;
      varying float vSeed;

      void main() {
        vSeed = fract(aOrbit.z * 0.159155);
        float tailF = clamp((0.17 - position.z) / 0.34, 0.0, 1.0);
        vTailFrac = tailF;

        vec3 p = position;
        // Sinuous body-to-tail swimming wave
        p.x += sin(uTime * 6.2 + aOrbit.z * 3.0 - tailF * 4.8) * 0.028 * tailF * tailF;

        float ang = aOrbit.z + uTime * aOrbit.y;
        float rad = aOrbit.x;
        vec3 worldCenter = aCenter + vec3(
          cos(ang) * rad,
          sin(uTime * 0.85 + aOrbit.z * 1.7) * aOrbit.w,
          sin(ang) * rad * 0.68
        );

        // Tangent heading along elliptical orbit (+Z faces forward along tangent)
        vec3 tangent = normalize(vec3(-sin(ang) * rad, 0.0, cos(ang) * rad * 0.68));
        vec3 up = vec3(0.0, 1.0, 0.0);
        vec3 right = normalize(cross(up, tangent));
        mat3 basis = mat3(right, up, tangent);

        vec3 scaleVec = vec3(
          length(instanceMatrix[0].xyz),
          length(instanceMatrix[1].xyz),
          length(instanceMatrix[2].xyz)
        );
        vec3 wp = worldCenter + basis * (p * scaleVec);
        vWp = wp;
        vWn = normalize(basis * normal);
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uRainMix;

      varying vec3 vWp;
      varying vec3 vWn;
      varying float vTailFrac;
      varying float vSeed;

      void main() {
        vec3 N = vWn / max(length(vWn), 0.0001);
        if (!gl_FrontFacing) N = -N;
        vec3 V = normalize(cameraPosition - vWp);
        float fres = pow(max(1.0 - clamp(abs(dot(N, V)), 0.0, 1.0), 0.0), 2.1);

        vec3 darkBody = vec3(0.012, 0.028, 0.048);
        vec3 cyanRim = vec3(0.28, 0.78, 0.98);
        vec3 amberRim = vec3(0.95, 0.56, 0.34);
        vec3 violetRim = vec3(0.58, 0.44, 0.96);
        vec3 rimTint = vSeed < 0.52 ? cyanRim : (vSeed < 0.80 ? violetRim : amberRim);

        vec3 col = mix(darkBody, rimTint, clamp(fres * 0.82 + vTailFrac * 0.25, 0.0, 1.0));
        float camD = length(cameraPosition - vWp);
        float fogD = mix(0.0068, 0.0106, uRainMix);
        float fogF = 1.0 - exp(-fogD * fogD * camD * camD);
        col = mix(col, vec3(0.014, 0.044, 0.072), clamp(fogF, 0.0, 1.0));

        float alpha = mix(0.42, 0.86, fres) * mix(1.0, 0.65, vTailFrac) * (1.0 - fogF * 0.65);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const mesh = new THREE.InstancedMesh(geom, mat, count);
  mesh.name = 'Astral_Minnow_Shoals_3D';
  mesh.frustumCulled = false;

  for (let i = 0; i < count; i++) {
    const [cx, cy, cz, rMin, rMax] = shoalZones[i % shoalZones.length];
    centers[i * 3] = cx + (rng() - 0.5) * 1.6;
    centers[i * 3 + 1] = cy + (rng() - 0.5) * 1.1;
    centers[i * 3 + 2] = cz + (rng() - 0.5) * 3.5;

    const dirSign = i % 3 === 0 ? -1 : 1;
    orbitParams[i * 4] = rMin + rng() * (rMax - rMin);
    orbitParams[i * 4 + 1] = dirSign * (0.14 + rng() * 0.14);
    orbitParams[i * 4 + 2] = rng() * Math.PI * 2;
    orbitParams[i * 4 + 3] = 0.14 + rng() * 0.24;

    const sc = 0.48 + rng() * 0.58;
    dummy.position.set(0, 0, 0);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
  geom.setAttribute('aOrbit', new THREE.InstancedBufferAttribute(orbitParams, 4));
  geom.setAttribute('aCenter', new THREE.InstancedBufferAttribute(centers, 3));

  return {
    mesh,
    update(time: number, rainMix: number) {
      mat.uniforms.uTime.value = time;
      mat.uniforms.uRainMix.value = rainMix;
    },
    dispose() {
      geom.dispose();
      mat.dispose();
    },
  };
}

export function createHeroStardustWake() {
  // 112 GPU-instanced 3D bioluminescent stardust motes swirling in a double-helix wake behind HeroFish_Main & HeroFish_Twin
  const count = 112;
  const mainCount = 78;
  const rng = seededRand(20261124);

  const geom = new THREE.IcosahedronGeometry(0.0135, 0);
  const wakeParams = new Float32Array(count * 4); // [sAlong, helixRadius, phase, hostIdx]
  const wakeColors = new Float32Array(count * 3);

  const cyanGlow = new THREE.Color('#5ef4ff');
  const coralGlow = new THREE.Color('#ff7252');
  const goldGlow = new THREE.Color('#ffd684');

  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const isTwin = i >= mainCount;
    const localIdx = isTwin ? i - mainCount : i;
    const localTotal = isTwin ? count - mainCount : mainCount;
    const s = (localIdx + rng() * 0.65) / localTotal; // 0 (near fins) -> 1 (far wake)

    wakeParams[i * 4] = s;
    wakeParams[i * 4 + 1] = 0.045 + s * 0.24 + rng() * 0.065;
    wakeParams[i * 4 + 2] = (i % 2) * Math.PI + rng() * 1.4;
    wakeParams[i * 4 + 3] = isTwin ? 1.0 : 0.0;

    const cRoll = rng();
    const col = cRoll < 0.50 ? cyanGlow : cRoll < 0.80 ? coralGlow : goldGlow;
    wakeColors[i * 3] = col.r;
    wakeColors[i * 3 + 1] = col.g;
    wakeColors[i * 3 + 2] = col.b;

    const sc = (1.18 - s * 0.58) * (0.68 + rng() * 0.72);
    dummy.position.set(0, 0, 0);
    dummy.rotation.set(rng() * Math.PI, rng() * Math.PI, rng() * Math.PI);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
  }

  const mat = new THREE.ShaderMaterial({
    name: 'M_Hero_Stardust_Wake_3D',
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uRainMix: { value: 0 },
      uMainAnchor: { value: new THREE.Vector3(0.78, 1.05, -0.35) },
      uTwinAnchor: { value: new THREE.Vector3(4.15, 1.88, -2.50) },
    },
    vertexShader: /* glsl */ `
      attribute vec4 aWake;
      attribute vec3 aMoteColor;

      uniform float uTime;
      uniform vec3 uMainAnchor;
      uniform vec3 uTwinAnchor;

      varying vec3 vColor;
      varying float vFade;
      varying float vCore;

      void main() {
        float s = fract(aWake.x + uTime * 0.11);
        float helixR = aWake.y * (0.35 + 0.85 * s);
        float phase = aWake.z - s * 6.4 + uTime * 1.65;

        vec3 anchor = aWake.w > 0.5 ? uTwinAnchor : uMainAnchor;
        vec3 tailDir = aWake.w > 0.5 ? normalize(vec3(-0.72, 0.14, -0.68)) : normalize(vec3(-0.78, 0.12, -0.61));
        vec3 sideDir = normalize(cross(vec3(0.0, 1.0, 0.0), tailDir));
        vec3 upDir = normalize(cross(tailDir, sideDir));

        float wakeLen = aWake.w > 0.5 ? 2.15 : 2.65;
        vec3 center = anchor
          + tailDir * (0.16 + s * wakeLen)
          + sideDir * (cos(phase) * helixR + sin(s * 4.2 - uTime * 0.8) * 0.10 * s)
          + upDir * (sin(phase) * helixR * 0.78 + sin(s * 3.1 + uTime * 0.6) * 0.06 * s);

        vec3 sc = vec3(
          length(instanceMatrix[0].xyz),
          length(instanceMatrix[1].xyz),
          length(instanceMatrix[2].xyz)
        );
        float pulse = 0.72 + 0.28 * sin(uTime * 2.8 + aWake.z * 3.7);
        vec3 wp = center + position * sc * pulse * (1.15 - s * 0.55);

        vColor = aMoteColor;
        vFade = smoothstep(0.0, 0.10, s) * (1.0 - smoothstep(0.62, 1.0, s)) * pulse;
        vec3 viewDir = normalize(cameraPosition - center);
        vCore = 0.45 + 0.55 * abs(dot(normalize(normal), viewDir));

        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uRainMix;

      varying vec3 vColor;
      varying float vFade;
      varying float vCore;

      void main() {
        vec3 col = mix(vColor, vec3(1.0, 0.97, 0.92), vCore * 0.45) * 1.95;
        float alpha = vFade * mix(0.88, 0.58, uRainMix);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const mesh = new THREE.InstancedMesh(geom, mat, count);
  mesh.name = 'Hero_Stardust_Wake_3D';
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;

  for (let i = 0; i < count; i++) {
    const isTwin = i >= mainCount;
    const localIdx = isTwin ? i - mainCount : i;
    const localTotal = isTwin ? count - mainCount : mainCount;
    const s = localIdx / localTotal;
    const sc = 1.15 - s * 0.52;
    dummy.position.set(0, 0, 0);
    dummy.rotation.set(i * 0.7, i * 1.1, i * 0.5);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
  geom.setAttribute('aWake', new THREE.InstancedBufferAttribute(wakeParams, 4));
  geom.setAttribute('aMoteColor', new THREE.InstancedBufferAttribute(wakeColors, 3));

  return {
    mesh,
    setAnchors(mainPos: THREE.Vector3, twinPos?: THREE.Vector3) {
      mat.uniforms.uMainAnchor.value.copy(mainPos);
      if (twinPos) mat.uniforms.uTwinAnchor.value.copy(twinPos);
    },
    update(time: number, rainMix: number) {
      mat.uniforms.uTime.value = time;
      mat.uniforms.uRainMix.value = rainMix;
    },
    dispose() {
      geom.dispose();
      mat.dispose();
    },
  };
}
