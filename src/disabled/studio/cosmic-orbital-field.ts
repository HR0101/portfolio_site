import * as THREE from 'three';
import {
  createPhotorealStoneMaterial,
  createStonePbrTextures,
  createWeatheredMetalTextures,
} from './cosmic-micro-details';

export interface CosmicOrbitalField {
  group: THREE.Group;
  foregroundGroup: THREE.Group;
  midgroundGroup: THREE.Group;
  backgroundGroup: THREE.Group;
  particlesGroup: THREE.Group;
  attachLoadedGlb: (loadedScene: THREE.Group) => void;
  update: (
    time: number,
    rainMix: number,
    channel: number,
    isCloseup: boolean,
    isReduced: boolean,
  ) => void;
  dispose: () => void;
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

function createSecondaryMoonMaterial(
  sunDirWorld: THREE.Vector3,
  mode: 'coolTransit' | 'warmFar',
): THREE.ShaderMaterial {
  const isWarm = mode === 'warmFar';
  return new THREE.ShaderMaterial({
    name: isWarm ? 'M_Orbital_Moon_WarmFar' : 'M_Orbital_Moon_CoolTransit',
    uniforms: {
      uSunDir: { value: sunDirWorld.clone().normalize() },
      uRainMix: { value: 0 },
      uBaseDark: {
        value: isWarm ? new THREE.Color(0.085, 0.068, 0.072) : new THREE.Color(0.042, 0.095, 0.148),
      },
      uBaseLit: {
        value: isWarm ? new THREE.Color(0.56, 0.42, 0.34) : new THREE.Color(0.36, 0.68, 0.88),
      },
      uAtmoHaze: {
        value: isWarm ? new THREE.Color(0.11, 0.24, 0.38) : new THREE.Color(0.08, 0.28, 0.44),
      },
      uAtmoMix: { value: isWarm ? 0.46 : 0.20 },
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
      uniform vec3 uBaseDark;
      uniform vec3 uBaseLit;
      uniform vec3 uAtmoHaze;
      uniform float uAtmoMix;

      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vLocalPos;

      float hash31(vec3 p) {
        p = fract(p * vec3(0.1031, 0.1030, 0.0973));
        p += dot(p, p.yxz + 33.33);
        return fract((p.x + p.y) * p.z);
      }

      float noise3(vec3 p) {
        vec3 i = floor(p);
        vec3 f = fract(p);
        vec3 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(
            mix(hash31(i), hash31(i + vec3(1,0,0)), u.x),
            mix(hash31(i + vec3(0,1,0)), hash31(i + vec3(1,1,0)), u.x),
            u.y
          ),
          mix(
            mix(hash31(i + vec3(0,0,1)), hash31(i + vec3(1,0,1)), u.x),
            mix(hash31(i + vec3(0,1,1)), hash31(i + vec3(1,1,1)), u.x),
            u.y
          ),
          u.z
        );
      }

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunDir);
        vec3 ln = normalize(vLocalPos);

        float maria = noise3(ln * 5.2) * 0.65 + noise3(ln * 13.5) * 0.35;
        vec3 surf = mix(uBaseDark, uBaseLit, smoothstep(0.28, 0.74, maria));

        float ndl = dot(N, L);
        float lit = smoothstep(-0.14, 0.56, ndl);
        float rim = pow(max(1.0 - clamp(dot(N, V), 0.0, 1.0), 0.0), 3.2) * smoothstep(-0.25, 0.45, ndl);

        vec3 col = mix(vec3(0.008, 0.016, 0.032), surf * 1.12, lit);
        col += uBaseLit * rim * 0.38;
        // Atmospheric perspective: distant body loses contrast and shifts gently toward cosmic blue
        col = mix(col, uAtmoHaze, uAtmoMix * 0.55);
        col *= mix(1.0, 0.68, uRainMix);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

function createGossamerRingMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name: 'M_Orbital_GossamerRing',
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uRainMix: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uRainMix;
      varying vec2 vUv;
      void main() {
        float radialBell = sin(clamp(vUv.y, 0.0, 1.0) * 3.14159265);
        radialBell = pow(max(radialBell, 0.0), 1.65);
        float ringlets = 0.72 + 0.28 * sin(vUv.y * 42.0) * cos(vUv.y * 19.0);
        // Encke-like subtle division gap
        float gap = 1.0 - 0.55 * exp(-pow((vUv.y - 0.58) / 0.06, 2.0));
        vec3 col = mix(vec3(0.32, 0.58, 0.82), vec3(0.66, 0.84, 0.96), vUv.y);
        float alpha = radialBell * ringlets * gap * 0.085 * mix(1.0, 0.48, uRainMix);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

function createObservatoryIcePlanetSystem(sunDirWorld: THREE.Vector3) {
  const center = new THREE.Vector3(-88, 23.5, -162);
  const ringEuler = new THREE.Euler(0.38, -0.24, -0.32);
  const ringQuat = new THREE.Quaternion().setFromEuler(ringEuler);
  const ringNormal = new THREE.Vector3(0, 1, 0).applyQuaternion(ringQuat).normalize();

  const planetGeom = new THREE.SphereGeometry(6.8, 48, 32);
  const planetMat = new THREE.ShaderMaterial({
    name: 'M_Orbital_ObservatoryIcePlanet',
    uniforms: {
      uSunDir: { value: sunDirWorld.clone().normalize() },
      uPlanetCenter: { value: center.clone() },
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

      float hash31(vec3 p) {
        p = fract(p * vec3(0.1031, 0.1030, 0.0973));
        p += dot(p, p.yxz + 33.33);
        return fract((p.x + p.y) * p.z);
      }

      float noise3(vec3 p) {
        vec3 i = floor(p);
        vec3 f = fract(p);
        vec3 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(
            mix(hash31(i), hash31(i + vec3(1,0,0)), u.x),
            mix(hash31(i + vec3(0,1,0)), hash31(i + vec3(1,1,0)), u.x),
            u.y
          ),
          mix(
            mix(hash31(i + vec3(0,0,1)), hash31(i + vec3(1,0,1)), u.x),
            mix(hash31(i + vec3(0,1,1)), hash31(i + vec3(1,1,1)), u.x),
            u.y
          ),
          u.z
        );
      }

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunDir);
        vec3 ln = normalize(vLocalPos);

        float swirl = noise3(ln * 7.5 + vec3(uTime * 0.005, 0.0, 0.0)) * 0.65
                    + noise3(ln * 18.0 - vec3(0.0, uTime * 0.003, 0.0)) * 0.35;
        float zonal = 0.5 + 0.35 * sin((ln.y + (swirl - 0.5) * 0.16) * 46.0)
                          + 0.15 * cos((ln.y - (swirl - 0.5) * 0.08) * 96.0);

        vec3 deepCobalt = vec3(0.024, 0.068, 0.165);
        vec3 cyanIce = vec3(0.16, 0.42, 0.64);
        vec3 violetBand = vec3(0.24, 0.20, 0.46);
        vec3 pearlCloud = vec3(0.62, 0.82, 0.96);

        vec3 albedo = mix(deepCobalt, cyanIce, smoothstep(0.22, 0.78, zonal));
        albedo = mix(albedo, violetBand, exp(-pow(ln.y * 4.2, 2.0)) * 0.48);
        albedo = mix(albedo, pearlCloud, pow(swirl, 2.2) * 0.48);

        // Ring shadow across sunlit cloud tops
        vec3 pRel = vWorldPos - uPlanetCenter;
        float denom = dot(L, uRingNormal);
        float tHit = -dot(pRel, uRingNormal) / (sign(denom) * max(abs(denom), 0.001));
        float ringShadow = 1.0;
        if (tHit > 0.0) {
          float rHit = length(pRel + L * tHit);
          if (rHit > 9.4 && rHit < 16.8) {
            float rt = (rHit - 9.4) / 7.4;
            float gap = exp(-pow((rt - 0.60) / 0.035, 2.0));
            ringShadow = mix(0.42, 0.95, gap);
          }
        }

        float ndl = dot(N, L);
        float lit = smoothstep(-0.16, 0.48, ndl) * ringShadow;
        float fInv = 1.0 - max(dot(N, V), 0.0);
        float limb = pow(fInv, 4.2) * smoothstep(-0.32, 0.46, ndl) * 0.92
                   + pow(fInv, 10.0) * smoothstep(-0.18, 0.55, ndl) * 1.45;
        float lowerWarm = pow(fInv, 6.0) * (1.0 - smoothstep(-0.48, 0.16, ndl)) * (1.0 - smoothstep(-0.75, 0.08, N.y));

        vec3 nightCol = vec3(0.003, 0.008, 0.018);
        vec3 col = mix(nightCol, albedo * (0.62 + 0.54 * lit), lit);
        col += vec3(0.68, 0.96, 1.18) * limb;
        col += vec3(1.45, 0.42, 0.34) * lowerWarm * 0.85;
        col *= mix(1.0, 0.68, uRainMix);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const planetMesh = new THREE.Mesh(planetGeom, planetMat);
  planetMesh.name = 'Observatory_IcePlanet';
  planetMesh.position.copy(center);
  planetMesh.frustumCulled = false;

  const ringGeom = new THREE.RingGeometry(9.4, 16.8, 96, 2);
  ringGeom.rotateX(-Math.PI * 0.5);
  const ringMat = new THREE.ShaderMaterial({
    name: 'M_Orbital_ObservatoryIceRings',
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uSunDir: { value: sunDirWorld.clone().normalize() },
      uPlanetCenter: { value: center.clone() },
      uPlanetRadius: { value: 6.8 },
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

      void main() {
        float r = length(vLocalPos.xz);
        float rt = clamp((r - 9.4) / 7.4, 0.0, 1.0);
        float edgeEnv = smoothstep(0.0, 0.11, rt) * (1.0 - smoothstep(0.88, 1.0, rt));
        float cassini = 1.0 - 0.92 * exp(-pow((rt - 0.60) / 0.026, 2.0));
        float encke = 1.0 - 0.82 * exp(-pow((rt - 0.83) / 0.012, 2.0));
        float ringlets = 0.70 + 0.18 * sin(rt * 38.0) + 0.12 * cos(rt * 88.0 + 0.7);

        vec3 innerAmber = vec3(0.84, 0.48, 0.42);
        vec3 midCyan = vec3(0.48, 0.80, 1.02);
        vec3 outerIce = vec3(1.05, 1.32, 1.52);
        vec3 ringCol = mix(midCyan, outerIce, smoothstep(0.28, 0.88, rt));
        ringCol = mix(ringCol, innerAmber, (1.0 - smoothstep(0.06, 0.24, rt)) * 0.52);

        vec3 rel = vWorldPos - uPlanetCenter;
        float proj = dot(rel, uSunDir);
        float distAxis = length(rel - uSunDir * proj);
        float behind = 1.0 - smoothstep(-1.2, 0.5, proj);
        float inUmbra = 1.0 - smoothstep(uPlanetRadius * 0.92, uPlanetRadius * 1.06, distAxis);
        float sunLit = 1.0 - behind * inUmbra * 0.92;

        float alpha = clamp(edgeEnv * cassini * encke * ringlets * 0.62, 0.0, 0.78);
        alpha *= mix(0.24, 1.0, sunLit) * mix(1.0, 0.55, uRainMix);
        gl_FragColor = vec4(ringCol * mix(0.22, 1.05, sunLit), alpha);
      }
    `,
  });

  const ringMesh = new THREE.Mesh(ringGeom, ringMat);
  ringMesh.name = 'Observatory_IceRings';
  ringMesh.position.copy(center);
  ringMesh.rotation.copy(ringEuler);
  ringMesh.frustumCulled = false;

  const moonGeom = new THREE.SphereGeometry(1.45, 28, 20);
  const moonMesh = new THREE.Mesh(moonGeom, createSecondaryMoonMaterial(sunDirWorld, 'warmFar'));
  moonMesh.name = 'Observatory_CompanionMoon';
  moonMesh.position.set(-73.5, 27.2, -158.0);
  moonMesh.frustumCulled = false;

  // High-inclination crescent moon & gossamer shepherd ring visible in 03 Games low-angle upward sky canyon
  const zenithMoonGeom = new THREE.SphereGeometry(4.6, 36, 24);
  const zenithMoonMat = createSecondaryMoonMaterial(sunDirWorld, 'coolTransit');
  const zenithMoonMesh = new THREE.Mesh(zenithMoonGeom, zenithMoonMat);
  zenithMoonMesh.name = 'Arcade_Zenith_CrescentMoon';
  zenithMoonMesh.position.set(34.5, 62.0, -150.0);
  zenithMoonMesh.frustumCulled = false;

  const zenithRingGeom = new THREE.RingGeometry(6.4, 11.2, 80, 2);
  zenithRingGeom.rotateX(-Math.PI * 0.5);
  const zenithRingMat = createGossamerRingMaterial();
  const zenithRingMesh = new THREE.Mesh(zenithRingGeom, zenithRingMat);
  zenithRingMesh.name = 'Arcade_Zenith_ShepherdRing';
  zenithRingMesh.position.set(34.5, 62.0, -150.0);
  zenithRingMesh.rotation.set(0.46, 0.22, -0.36);
  zenithRingMesh.frustumCulled = false;

  return {
    planetMesh,
    ringMesh,
    moonMesh,
    zenithMoonMesh,
    zenithRingMesh,
    geometries: [planetGeom, ringGeom, moonGeom, zenithMoonGeom, zenithRingGeom],
    materials: [
      planetMat,
      ringMat,
      moonMesh.material as THREE.ShaderMaterial,
      zenithMoonMat,
      zenithRingMat,
    ],
    update(time: number, rainMix: number) {
      planetMat.uniforms.uTime.value = time;
      planetMat.uniforms.uRainMix.value = rainMix;
      ringMat.uniforms.uRainMix.value = rainMix;
      (moonMesh.material as THREE.ShaderMaterial).uniforms.uRainMix.value = rainMix;
      zenithMoonMat.uniforms.uRainMix.value = rainMix;
      zenithRingMat.uniforms.uRainMix.value = rainMix;
    },
  };
}

function createOrbitalDustPointCloud() {
  const count = 1100;
  const rng = seededRand(20261127);
  const positions = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const colors = new Float32Array(count * 3);
  const phases = new Float32Array(count);

  // Planet center in Three.js Y-up: (66, 26, -180) + Northwest Observatory Planet (-88, 23.5, -162)
  const ringEuler = new THREE.Euler(0.297, 0.14, 0.332);
  const ringQuat = new THREE.Quaternion().setFromEuler(ringEuler);
  const nwEuler = new THREE.Euler(0.38, -0.24, -0.32);
  const nwQuat = new THREE.Quaternion().setFromEuler(nwEuler);
  const localVec = new THREE.Vector3();

  for (let i = 0; i < count; i++) {
    if (i < 540) {
      // Fine shepherd-ring & asteroid-wake dust around Planet_Main
      const ang = rng() * Math.PI * 2;
      const rad = 28.5 + rng() * 19.5;
      const ySpread = (rng() + rng() - 1.0) * 0.85;
      localVec.set(Math.cos(ang) * rad, ySpread, Math.sin(ang) * rad).applyQuaternion(ringQuat);
      positions[i * 3] = 66.0 + localVec.x;
      positions[i * 3 + 1] = 26.0 + localVec.y;
      positions[i * 3 + 2] = -180.0 + localVec.z;
      sizes[i] = 0.80 + rng() * 1.25;
    } else if (i < 780) {
      // High canyon orbital micro-dust (+X/-Z corridor)
      positions[i * 3] = 6.0 + rng() * 68.0;
      positions[i * 3 + 1] = 10.0 + rng() * 34.0;
      positions[i * 3 + 2] = -38.0 - rng() * 115.0;
      sizes[i] = 0.70 + rng() * 1.05;
    } else if (i < 980) {
      // Shepherd-ring & orbital stream around Observatory_IcePlanet (-88, 23.5, -162)
      const ang = rng() * Math.PI * 2;
      const rad = 17.2 + rng() * 13.5;
      const ySpread = (rng() + rng() - 1.0) * 0.75;
      localVec.set(Math.cos(ang) * rad, ySpread, Math.sin(ang) * rad).applyQuaternion(nwQuat);
      positions[i * 3] = -88.0 + localVec.x;
      positions[i * 3 + 1] = 23.5 + localVec.y;
      positions[i * 3 + 2] = -162.0 + localVec.z;
      sizes[i] = 0.80 + rng() * 1.20;
    } else {
      // High canyon cosmic dust in -X/-Z observatory & arcade sky window
      positions[i * 3] = -96.0 + rng() * 78.0;
      positions[i * 3 + 1] = 11.0 + rng() * 34.0;
      positions[i * 3 + 2] = -42.0 - rng() * 115.0;
      sizes[i] = 0.70 + rng() * 1.05;
    }

    phases[i] = rng() * Math.PI * 2;
    const tone = rng();
    if (tone < 0.65) {
      colors[i * 3] = 0.72;
      colors[i * 3 + 1] = 0.88;
      colors[i * 3 + 2] = 1.0;
    } else if (tone < 0.88) {
      colors[i * 3] = 0.94;
      colors[i * 3 + 1] = 0.96;
      colors[i * 3 + 2] = 1.0;
    } else {
      colors[i * 3] = 1.0;
      colors[i * 3 + 1] = 0.76;
      colors[i * 3 + 2] = 0.50;
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geom.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  geom.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

  const mat = new THREE.ShaderMaterial({
    name: 'M_Orbital_Particles_Cloud',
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

      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uUiSide;

      varying vec3 vCol;
      varying float vAlpha;

      void main() {
        vCol = aColor;
        vec3 p = position;
        p.x += sin(uTime * 0.14 + aPhase) * 0.18;
        p.y += cos(uTime * 0.11 + aPhase * 1.3) * 0.12;

        vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
        vec4 clipPos = projectionMatrix * mvPos;
        float ndcX = clipPos.x / max(clipPos.w, 0.0001);
        // Thin particle density in active UI text 1/3 margin (-1 = left third, +1 = right third)
        float uiMask = 1.0 - 0.82 * smoothstep(0.22, 0.55, ndcX * uUiSide);

        float twinkle = 0.65 + 0.35 * sin(uTime * 1.3 + aPhase * 6.2831);
        vAlpha = twinkle * uiMask;
        gl_PointSize = clamp(aSize * uPixelRatio * (165.0 / max(-mvPos.z, 8.0)), 0.6, 2.2 * uPixelRatio);
        gl_Position = clipPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uRainMix;
      varying vec3 vCol;
      varying float vAlpha;
      void main() {
        vec2 uv = gl_PointCoord * 2.0 - 1.0;
        float r2 = dot(uv, uv);
        if (r2 > 1.0) discard;
        float core = exp(-r2 * 6.5);
        float a = core * vAlpha * 0.46 * mix(1.0, 0.38, uRainMix);
        gl_FragColor = vec4(vCol, a);
      }
    `,
  });

  const points = new THREE.Points(geom, mat);
  points.name = 'Orbital_Ring_Dust_Cloud';
  points.frustumCulled = false;

  return { points, geom, mat };
}

export function createCosmicOrbitalField(
  maxAniso: number,
  sunDirWorld: THREE.Vector3,
): CosmicOrbitalField {
  const group = new THREE.Group();
  group.name = 'Cosmic_Orbital_Field_System';

  const foregroundGroup = new THREE.Group();
  foregroundGroup.name = 'Foreground';
  const midgroundGroup = new THREE.Group();
  midgroundGroup.name = 'Midground';
  const backgroundGroup = new THREE.Group();
  backgroundGroup.name = 'Background';
  const particlesGroup = new THREE.Group();
  particlesGroup.name = 'Particles';

  group.add(foregroundGroup, midgroundGroup, backgroundGroup, particlesGroup);

  const stoneTex = createStonePbrTextures(maxAniso);
  const metalTex = createWeatheredMetalTextures(maxAniso);
  const dustCloud = createOrbitalDustPointCloud();
  particlesGroup.add(dustCloud.points);

  // Shared PBR materials upgraded with micro-normal/roughness detail & dry mineral physics
  // High-orbit materials set fog: false so terrestrial street fog never washes out outer-space bodies
  const orbitalRockMat = new THREE.MeshStandardMaterial({
    name: 'M_Orbital_AsteroidRock_PBR',
    color: new THREE.Color('#635a52'),
    map: stoneTex.albedoMap,
    normalMap: stoneTex.normalMap,
    normalScale: new THREE.Vector2(1.35, 1.35),
    roughnessMap: stoneTex.roughnessMap,
    roughness: 0.88,
    metalness: 0.04,
    envMapIntensity: 0.85,
    fog: false,
  });

  // Foreground/midground boulders use dry porous Voronoi-fractured stone + moss/lichen + 0..18cm waterline (ZERO plastic clearcoat!)
  const groundedRockMat = createPhotorealStoneMaterial(
    'M_Grounded_MeteoriteRock_PBR',
    0.85,
    stoneTex,
    0.76,
  );

  const spaceMetalMat = new THREE.MeshStandardMaterial({
    name: 'M_Orbital_SpaceMetal_PBR',
    color: new THREE.Color('#6a737d'),
    map: metalTex.albedoMap,
    normalMap: metalTex.normalMap,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: metalTex.roughnessMap,
    roughness: 0.56,
    metalness: 0.82,
    envMapIntensity: 1.25,
    fog: false,
  });

  const solarWingMat = new THREE.MeshPhysicalMaterial({
    name: 'M_Orbital_SolarWing_PBR',
    color: new THREE.Color('#144088'),
    normalMap: metalTex.normalMap,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughness: 0.16,
    metalness: 0.92,
    clearcoat: 0.96,
    clearcoatRoughness: 0.05,
    envMapIntensity: 2.55,
    fog: false,
  });

  const beaconRedMat = new THREE.MeshBasicMaterial({
    name: 'M_Orbital_Beacon_Crimson',
    color: new THREE.Color(1.45, 0.18, 0.24),
    fog: false,
  });
  const beaconWhiteMat = new THREE.MeshBasicMaterial({
    name: 'M_Orbital_Beacon_White',
    color: new THREE.Color(1.25, 1.42, 1.55),
    fog: false,
  });

  const coolMoonMat = createSecondaryMoonMaterial(sunDirWorld, 'coolTransit');
  const warmMoonMat = createSecondaryMoonMaterial(sunDirWorld, 'warmFar');
  const gossamerRingMat = createGossamerRingMaterial();
  const observatorySystem = createObservatoryIcePlanetSystem(sunDirWorld);
  backgroundGroup.add(
    observatorySystem.planetMesh,
    observatorySystem.ringMesh,
    observatorySystem.moonMesh,
    observatorySystem.zenithMoonMesh,
    observatorySystem.zenithRingMesh,
  );

  const customMaterials: THREE.Material[] = [
    orbitalRockMat,
    groundedRockMat,
    spaceMetalMat,
    solarWingMat,
    beaconRedMat,
    beaconWhiteMat,
    coolMoonMat,
    warmMoonMat,
    gossamerRingMat,
    ...observatorySystem.materials,
  ];
  const loadedGeometries = new Set<THREE.BufferGeometry>(observatorySystem.geometries);

  let asteroidBeltPivot: THREE.Object3D | null = null;
  let beltBaseQuat: THREE.Quaternion | null = null;
  let obsBeltPivot: THREE.Object3D | null = null;
  let obsBeltBaseQuat: THREE.Quaternion | null = null;
  let debrisCluster: THREE.Object3D | null = null;
  let stationRelic: THREE.Object3D | null = null;
  const satProbes: { obj: THREE.Object3D; basePos: THREE.Vector3; baseRot: THREE.Euler; seed: number }[] = [];
  const fgChannelRocks: (THREE.Object3D | null)[] = [null, null, null, null, null];

  const spinAxisLocal = new THREE.Vector3(0, 1, 0); // Y-up after Blender Z->Y export
  const spinQuat = new THREE.Quaternion();

  return {
    group,
    foregroundGroup,
    midgroundGroup,
    backgroundGroup,
    particlesGroup,
    attachLoadedGlb(loadedScene: THREE.Group) {
      const rng = seededRand(20261129);
      const tintColor = new THREE.Color();

      const fgSrc = loadedScene.getObjectByName('Foreground');
      const mgSrc = loadedScene.getObjectByName('Midground');
      const bgSrc = loadedScene.getObjectByName('Background');

      const upgradeSubtree = (root: THREE.Object3D, layer: 'fg' | 'mg' | 'bg') => {
        root.traverse(node => {
          if (!(node instanceof THREE.Mesh)) return;
          loadedGeometries.add(node.geometry);
          node.frustumCulled = false;

          if (node.name === 'Planet_Moon_TransitCool') {
            node.material = coolMoonMat;
            return;
          }
          if (node.name === 'Planet_Moon_FarWarm') {
            node.material = warmMoonMat;
            return;
          }
          if (node.name === 'Planet_OuterGossamerRing') {
            node.material = gossamerRingMat;
            node.renderOrder = -2;
            return;
          }

          const mapSingleMat = (m: THREE.Material): THREE.Material => {
            if (m.name.includes('AsteroidRock')) {
              return layer === 'bg' ? orbitalRockMat : groundedRockMat;
            }
            if (m.name.includes('SolarWing')) {
              return solarWingMat;
            }
            if (m.name.includes('BeaconLight')) {
              return node.name === 'Sat_Probe_02' || node.name === 'Sat_Probe_03'
                ? beaconWhiteMat
                : beaconRedMat;
            }
            if (m.name.includes('SpaceMetal')) {
              return spaceMetalMat;
            }
            return m;
          };

          if (Array.isArray(node.material)) {
            node.material = node.material.map(mapSingleMat);
          } else if (node.material) {
            node.material = mapSingleMat(node.material);
          }

          if (layer !== 'bg') {
            node.castShadow = true;
            node.receiveShadow = true;
          }

          // Per-instance color & subtle brightness variation on GPU InstancedMesh nodes
          if (node instanceof THREE.InstancedMesh) {
            for (let i = 0; i < node.count; i++) {
              const v = 0.76 + rng() * 0.48;
              const warm = (rng() - 0.5) * 0.08;
              tintColor.setRGB(v + warm, v, v - warm * 0.7);
              node.setColorAt(i, tintColor);
            }
            if (node.instanceColor) {
              node.instanceColor.needsUpdate = true;
            }
          }
        });
      };

      if (fgSrc) {
        upgradeSubtree(fgSrc, 'fg');
        while (fgSrc.children.length > 0) {
          const child = fgSrc.children[0];
          foregroundGroup.add(child);
          for (let ch = 0; ch < 5; ch++) {
            if (child.name === `FG_EdgeBoulder_Ch0${ch + 1}`) {
              fgChannelRocks[ch] = child;
            }
          }
        }
      }

      if (mgSrc) {
        upgradeSubtree(mgSrc, 'mg');
        while (mgSrc.children.length > 0) {
          const child = mgSrc.children[0];
          midgroundGroup.add(child);
          if (child.name.startsWith('Sat_Probe_')) {
            satProbes.push({
              obj: child,
              basePos: child.position.clone(),
              baseRot: child.rotation.clone(),
              seed: satProbes.length * 1.7 + 0.4,
            });
          }
        }
      }

      if (bgSrc) {
        upgradeSubtree(bgSrc, 'bg');
        while (bgSrc.children.length > 0) {
          const child = bgSrc.children[0];
          backgroundGroup.add(child);
          if (child.name === 'Asteroid_Belt_Pivot') {
            asteroidBeltPivot = child;
            beltBaseQuat = child.quaternion.clone();
          } else if (child.name === 'Observatory_Belt_Pivot') {
            obsBeltPivot = child;
            obsBeltBaseQuat = child.quaternion.clone();
          } else if (child.name === 'Orbital_Debris_Cluster') {
            debrisCluster = child;
          } else if (child.name === 'Orbital_Station_Relic') {
            stationRelic = child;
          } else if (child.name.startsWith('Sat_Probe_')) {
            satProbes.push({
              obj: child,
              basePos: child.position.clone(),
              baseRot: child.rotation.clone(),
              seed: satProbes.length * 1.7 + 0.9,
            });
          }
        }
      }
    },
    update(
      time: number,
      rainMix: number,
      channel: number,
      isCloseup: boolean,
      isReduced: boolean,
    ) {
      const uiSide = channel === 3 ? 1.0 : -1.0; // 04 About has UI card on right; others on left
      dustCloud.mat.uniforms.uTime.value = isReduced ? 0 : time;
      dustCloud.mat.uniforms.uRainMix.value = rainMix;
      dustCloud.mat.uniforms.uUiSide.value = uiSide;

      coolMoonMat.uniforms.uRainMix.value = rainMix;
      warmMoonMat.uniforms.uRainMix.value = rainMix;
      gossamerRingMat.uniforms.uRainMix.value = rainMix;
      observatorySystem.update(isReduced ? 0 : time, rainMix);

      // Show only the active viewpoint's edge-cropped Foreground boulder (hidden in closeup)
      for (let ch = 0; ch < 5; ch++) {
        const fgObj = fgChannelRocks[ch];
        if (fgObj) {
          fgObj.visible = !isCloseup && ch === channel;
        }
      }

      if (isReduced) return;

      // 1 full revolution every 120s (= 3600 frames @ 30fps) around the tilted ring normal
      if (asteroidBeltPivot && beltBaseQuat) {
        const orbitAngle = ((time / 120.0) * Math.PI * 2) % (Math.PI * 2);
        spinQuat.setFromAxisAngle(spinAxisLocal, orbitAngle);
        asteroidBeltPivot.quaternion.copy(beltBaseQuat).multiply(spinQuat);
      }
      if (obsBeltPivot && obsBeltBaseQuat) {
        const obsAngle = -(((time / 140.0) * Math.PI * 2) % (Math.PI * 2));
        spinQuat.setFromAxisAngle(spinAxisLocal, obsAngle);
        obsBeltPivot.quaternion.copy(obsBeltBaseQuat).multiply(spinQuat);
      }

      // Gentle zero-G orbital drift on derelict station & debris cluster
      if (stationRelic) {
        stationRelic.rotation.y = 0.42 + time * 0.018;
        stationRelic.rotation.z = -0.35 + Math.sin(time * 0.09) * 0.04;
      }
      if (debrisCluster) {
        debrisCluster.rotation.y = Math.sin(time * 0.025) * 0.035;
      }

      for (const sp of satProbes) {
        sp.obj.position.y = sp.basePos.y + Math.sin(time * 0.38 + sp.seed) * 0.24;
        sp.obj.rotation.y = sp.baseRot.y + Math.sin(time * 0.22 + sp.seed) * 0.14;
        sp.obj.rotation.z = sp.baseRot.z + Math.cos(time * 0.18 + sp.seed) * 0.06;
      }

      // Realistic aviation double-strobe blink on satellite & derelict station beacons
      const redPhase = (time * 0.55) % 1.0;
      const redFlash =
        redPhase < 0.06 || (redPhase > 0.14 && redPhase < 0.20) ? 1.65 : 0.18;
      beaconRedMat.color.setRGB(redFlash, redFlash * 0.14, redFlash * 0.18);

      const whitePhase = (time * 0.42 + 0.37) % 1.0;
      const whiteFlash = whitePhase < 0.07 ? 1.55 : 0.22;
      beaconWhiteMat.color.setRGB(whiteFlash * 0.88, whiteFlash * 0.96, whiteFlash);
    },
    dispose() {
      dustCloud.geom.dispose();
      dustCloud.mat.dispose();
      for (const m of customMaterials) m.dispose();
      for (const g of loadedGeometries) g.dispose();
      stoneTex.dispose();
      metalTex.dispose();
    },
  };
}
