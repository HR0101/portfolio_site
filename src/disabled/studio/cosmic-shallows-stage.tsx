"use client";

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import {
  COSMIC_FILM_SHADER,
  COSMIC_SSAO_SHADER,
  PLANET_SUN_DIR,
  SECTION_MOODS,
  SUN_DIR_WORLD,
  createAstralShoalSystem,
  createBokehDustField,
  createComposerPass,
  createCosmicSkyDome,
  createHeroStardustWake,
  createMeteorSystem,
  createShallowsOutcrops,
  createStarfieldSystem,
  createVolumetricLightShafts,
  createWaterMistLayer,
  generateCosmicEnvironmentMap,
  upgradePlanetVisuals,
} from './cosmic-environment';
import { createCosmicLandmarks } from './cosmic-landmarks';
import { createCosmicMicroDetailWorld } from './cosmic-micro-details';
import { createCosmicOrbitalField } from './cosmic-orbital-field';
import { createAbandonedRoadGround } from './cosmic-road';
import { createCosmicRuinedCity } from './cosmic-ruined-city';
import styles from './studio.module.css';

export interface CosmicShallowsStageProps {
  channel: number;
  rainMode: boolean;
  closeup: boolean;
  onSelect: (channel: number) => void;
  onReadyChange?: (ready: boolean) => void;
}

interface CameraPreset {
  position: THREE.Vector3;
  target: THREE.Vector3;
  fov: number;
}

const CAMERA_NODE_NAMES = ['cam_hero', 'cam_01', 'cam_02', 'cam_03', 'cam_04'] as const;
const TARGET_NODE_NAMES = ['target_hero', 'target_01', 'target_02', 'target_03', 'target_04'] as const;

const FALLBACK_PRESETS: CameraPreset[] = [
  { position: new THREE.Vector3(-1.2, 1.05, 5.75), target: new THREE.Vector3(0.42, 0.56, -0.45), fov: 35.1 },
  { position: new THREE.Vector3(8.2, 1.32, 2.8), target: new THREE.Vector3(11.1, 1.4, -4.4), fov: 27.1 },
  { position: new THREE.Vector3(-26.5, 0.34, 1.5), target: new THREE.Vector3(-21.0, 1.95, -8.5), fov: 42.6 },
  { position: new THREE.Vector3(-4.2, 1.18, 3.5), target: new THREE.Vector3(-9.0, 0.25, -5.2), fov: 33.2 },
  { position: new THREE.Vector3(28.2, 1.34, 4.5), target: new THREE.Vector3(29.6, 1.25, -11.0), fov: 37.3 },
];

const HERO_MACRO_PRESET: CameraPreset = {
  position: new THREE.Vector3(0.28, 0.96, 2.55),
  target: new THREE.Vector3(1.1, 1.06, -0.52),
  fov: 33.0,
};

function createFinWaveAttribute(geometry: THREE.BufferGeometry): void {
  if (geometry.getAttribute('aFinWave')) return;
  const colorAttr = geometry.getAttribute('color');
  if (colorAttr) {
    geometry.setAttribute('aFinWave', colorAttr);
  }
}

function attachRainFallAttributes(geometry: THREE.BufferGeometry): boolean {
  const posAttr = geometry.getAttribute('position');
  if (!posAttr) return false;
  const count = posAttr.count;
  const origins = new Float32Array(count * 3);

  // Connected-component labeling over triangles groups vertices belonging to each rain streak
  const parent = new Int32Array(count);
  for (let i = 0; i < count; i++) parent[i] = i;
  const find = (x: number): number => {
    let r = x;
    while (parent[r] !== r) {
      parent[r] = parent[parent[r]];
      r = parent[r];
    }
    return r;
  };
  const unite = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };

  const index = geometry.getIndex();
  if (index) {
    const arr = index.array;
    for (let i = 0; i + 2 < arr.length; i += 3) {
      unite(arr[i], arr[i + 1]);
      unite(arr[i], arr[i + 2]);
    }
  } else {
    for (let i = 0; i + 2 < count; i += 3) {
      unite(i, i + 1);
      unite(i, i + 2);
    }
  }

  const sums = new Map<number, [number, number, number, number]>();
  for (let i = 0; i < count; i++) {
    const root = find(i);
    const entry = sums.get(root) || [0, 0, 0, 0];
    entry[0] += posAttr.getX(i);
    entry[1] += posAttr.getY(i);
    entry[2] += posAttr.getZ(i);
    entry[3] += 1;
    sums.set(root, entry);
  }

  for (let i = 0; i < count; i++) {
    const entry = sums.get(find(i));
    if (entry && entry[3] > 0) {
      origins[i * 3] = entry[0] / entry[3];
      origins[i * 3 + 1] = entry[1] / entry[3];
      origins[i * 3 + 2] = entry[2] / entry[3];
    }
  }

  geometry.setAttribute('aDropOrigin', new THREE.BufferAttribute(origins, 3));
  return true;
}

function disposeObjectTree(root: THREE.Object3D): void {
  const seenGeoms = new Set<THREE.BufferGeometry>();
  const seenMats = new Set<THREE.Material>();
  root.traverse(obj => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (!seenGeoms.has(obj.geometry)) {
      seenGeoms.add(obj.geometry);
      obj.geometry.dispose();
    }
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (mat && !seenMats.has(mat)) {
        seenMats.add(mat);
        mat.dispose();
      }
    }
  });
}

export default function CosmicShallowsStage({
  channel,
  rainMode,
  closeup,
  onSelect,
  onReadyChange,
}: CosmicShallowsStageProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  const channelRef = useRef(channel);
  const rainRef = useRef(rainMode);
  const closeupRef = useRef(closeup);
  const onSelectRef = useRef(onSelect);
  const onReadyChangeRef = useRef(onReadyChange);

  useEffect(() => { channelRef.current = channel; }, [channel]);
  useEffect(() => { rainRef.current = rainMode; }, [rainMode]);
  useEffect(() => { closeupRef.current = closeup; }, [closeup]);
  useEffect(() => { onSelectRef.current = onSelect; }, [onSelect]);
  useEffect(() => { onReadyChangeRef.current = onReadyChange; }, [onReadyChange]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      onReadyChangeRef.current?.(false);
      return;
    }

    const initialW = Math.max(host.clientWidth, 1);
    const initialH = Math.max(host.clientHeight, 1);
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    renderer.setPixelRatio(dpr);
    renderer.setSize(initialW, initialH, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x020812);
    const fog = new THREE.FogExp2(SECTION_MOODS[0].fogColor.getHex(), 0.0080);
    scene.fog = fog;

    const camera = new THREE.PerspectiveCamera(35.1, initialW / initialH, 0.05, 900);
    camera.position.copy(FALLBACK_PRESETS[0].position);
    camera.lookAt(FALLBACK_PRESETS[0].target);

    const effW = Math.max(1, Math.floor(initialW * dpr));
    const effH = Math.max(1, Math.floor(initialH * dpr));
    const depthTex1 = new THREE.DepthTexture(effW, effH, THREE.UnsignedIntType);
    const depthTex2 = new THREE.DepthTexture(effW, effH, THREE.UnsignedIntType);
    const composerTarget = new THREE.WebGLRenderTarget(effW, effH, {
      type: THREE.HalfFloatType,
      samples: 0,
      depthBuffer: true,
    });
    const composer = new EffectComposer(renderer, composerTarget);
    composer.renderTarget1.depthTexture = depthTex1;
    composer.renderTarget2.depthTexture = depthTex2;

    const renderPass = new RenderPass(scene, camera);
    const ssaoPass = createComposerPass(COSMIC_SSAO_SHADER);
    ssaoPass.uniforms.uResolution.value.set(effW, effH);
    ssaoPass.uniforms.uCameraNear.value = camera.near;
    ssaoPass.uniforms.uCameraFar.value = camera.far;
    ssaoPass.uniforms.uAspect.value = initialW / initialH;
    ssaoPass.uniforms.uProjScale.value = 1.0 / Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));

    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(initialW, initialH),
      0.21,
      0.52,
      0.94,
    );
    const smaaPass = new SMAAPass();
    const outputPass = new OutputPass();
    const filmPass = createComposerPass(COSMIC_FILM_SHADER);
    filmPass.uniforms.uResolution.value.set(effW, effH);
    composer.addPass(renderPass);
    composer.addPass(ssaoPass);
    composer.addPass(bloomPass);
    composer.addPass(smaaPass);
    composer.addPass(outputPass);
    composer.addPass(filmPass);

    // Cohesive 2-tone sanctuary lighting rig: dappled cyan-turquoise overhead moonlight + warm coral-gold focal accents
    const hemi = new THREE.HemisphereLight(0x78cce8, 0x102018, 0.28);
    const rimOffset = SUN_DIR_WORLD.clone().multiplyScalar(22).add(new THREE.Vector3(0, 8, 0));
    const rimTop = new THREE.DirectionalLight(0xdaf4ff, 1.12);
    rimTop.castShadow = true;
    rimTop.shadow.mapSize.set(2048, 2048);
    rimTop.shadow.bias = -0.0004;
    rimTop.shadow.normalBias = 0.025;
    rimTop.shadow.camera.left = -20;
    rimTop.shadow.camera.right = 20;
    rimTop.shadow.camera.top = 20;
    rimTop.shadow.camera.bottom = -20;
    rimTop.shadow.camera.near = 1;
    rimTop.shadow.camera.far = 48;
    rimTop.target.position.copy(FALLBACK_PRESETS[0].target);
    rimTop.position.copy(FALLBACK_PRESETS[0].target).add(rimOffset);

    const roadRimFill = new THREE.DirectionalLight(0x7cc8e6, 0.22);
    roadRimFill.position.set(-14, 10, 18);

    // Dappled Hero clearing sunbeam pool + warm coral shoreline bounce (calibrated to avoid harsh point-light Phong blobs on glass body)
    const heroSunPool = new THREE.PointLight(0x9ef2ff, 1.15, 12.5, 1.8);
    heroSunPool.position.set(0.95, 4.2, -0.45);
    const heroCoralBounce = new THREE.PointLight(0xff7e52, 0.92, 9.0, 1.9);
    heroCoralBounce.position.set(1.35, 0.72, -1.25);

    const crimsonKick = new THREE.PointLight(0xff6e4c, 0.72, 11, 1.9);
    crimsonKick.position.set(-4.8, 1.1, -6.2);
    const amberKick = new THREE.PointLight(0xff8448, 1.55, 16, 1.8);
    amberKick.position.set(4.4, 1.6, -4.4);
    const monolithCrimson = new THREE.PointLight(0xff6c4a, 1.15, 22, 1.8);
    monolithCrimson.position.set(13.4, 0.85, -6.2);
    const heroLanternLeft = new THREE.PointLight(0xff9a4a, 1.10, 8.5, 1.9);
    heroLanternLeft.position.set(-2.7, 0.55, -2.1);
    const heroLanternRight = new THREE.PointLight(0xff8e46, 1.20, 9.5, 1.9);
    heroLanternRight.position.set(3.4, 0.58, -2.5);
    const monoLanternFront = new THREE.PointLight(0xff9448, 1.25, 10, 1.9);
    monoLanternFront.position.set(10.4, 0.55, -2.8);
    const astroRim = new THREE.PointLight(0xbceeff, 1.20, 15, 1.7);
    astroRim.position.set(-7.0, 3.2, -1.5);
    const astroWarm = new THREE.PointLight(0xff7848, 1.55, 18, 1.8);
    astroWarm.position.set(-11.2, 1.2, -6.5);
    const gamesArcadeCyan = new THREE.PointLight(0x5ce0ff, 1.75, 16, 1.8);
    gamesArcadeCyan.position.set(-20.0, 1.45, -8.8);
    const gamesNeonWarm = new THREE.PointLight(0xff7248, 1.60, 18, 1.8);
    gamesNeonWarm.position.set(-19.8, 2.8, -9.6);
    const contactBoothGlow = new THREE.PointLight(0xffa852, 1.65, 13, 1.8);
    contactBoothGlow.position.set(32.9, 1.35, -9.6);
    const archRim = new THREE.PointLight(0xa8eeff, 1.30, 18, 1.7);
    archRim.position.set(28.0, 4.2, -7.0);
    const archCrimson = new THREE.PointLight(0xff6c52, 1.65, 22, 1.8);
    archCrimson.position.set(31.5, 1.8, -11.5);
    const canyonCrimsonDeep = new THREE.PointLight(0xff6848, 1.15, 22, 1.9);
    canyonCrimsonDeep.position.set(11.5, 2.2, -52.0);
    const canyonCyanRim = new THREE.PointLight(0x84d8ff, 1.55, 56, 1.4);
    canyonCyanRim.position.set(8.0, 22.0, -36.0);
    scene.add(
      hemi,
      rimTop,
      rimTop.target,
      roadRimFill,
      heroSunPool,
      heroCoralBounce,
      crimsonKick,
      amberKick,
      monolithCrimson,
      heroLanternLeft,
      heroLanternRight,
      monoLanternFront,
      astroRim,
      astroWarm,
      gamesArcadeCyan,
      gamesNeonWarm,
      contactBoothGlow,
      archRim,
      archCrimson,
      canyonCrimsonDeep,
      canyonCyanRim,
    );

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = generateCosmicEnvironmentMap(renderer, pmrem);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 1.0;

    const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const skyDome = createCosmicSkyDome();
    const starfield = createStarfieldSystem();
    const meteors = createMeteorSystem();
    const outcrops = createShallowsOutcrops(maxAniso);
    const abandonedRoad = createAbandonedRoadGround(maxAniso);
    abandonedRoad.setReflectionSize(initialW * dpr, initialH * dpr);
    const microDetails = createCosmicMicroDetailWorld(maxAniso);
    const ruinedCity = createCosmicRuinedCity(maxAniso);
    const landmarks = createCosmicLandmarks(maxAniso);
    const orbitalField = createCosmicOrbitalField(maxAniso, PLANET_SUN_DIR);
    const waterMist = createWaterMistLayer();
    const lightShafts = createVolumetricLightShafts();
    const bokehDust = createBokehDustField();
    const astralShoal = createAstralShoalSystem();
    const heroWake = createHeroStardustWake();
    scene.add(
      skyDome.mesh,
      starfield.points,
      meteors.group,
      outcrops.group,
      abandonedRoad.group,
      microDetails.group,
      ruinedCity.group,
      landmarks.group,
      orbitalField.group,
      waterMist.group,
      lightShafts.group,
      bokehDust.points,
      astralShoal.mesh,
      heroWake.mesh,
    );

    const disposables: { dispose: () => void }[] = [
      envRT,
      skyDome,
      starfield,
      meteors,
      outcrops,
      abandonedRoad,
      microDetails,
      ruinedCity,
      landmarks,
      orbitalField,
      waterMist,
      lightShafts,
      bokehDust,
      astralShoal,
      heroWake,
      depthTex1,
      depthTex2,
      ssaoPass,
      smaaPass,
      filmPass,
    ];

    let dead = false;
    let modelLoaded = false;
    let rafId = 0;
    let mixer: THREE.AnimationMixer | null = null;
    let glbRoot: THREE.Object3D | null = null;
    let heroFishObj: THREE.Object3D | null = null;
    let twinFishObj: THREE.Object3D | null = null;
    const aerialRefractHidden: THREE.Object3D[] = [];
    let planetRig: ReturnType<typeof upgradePlanetVisuals> | null = null;
    let rainObject: THREE.Object3D | null = null;
    let rainMat: THREE.MeshPhysicalMaterial | null = null;

    const presets: CameraPreset[] = FALLBACK_PRESETS.map(p => ({
      position: p.position.clone(),
      target: p.target.clone(),
      fov: p.fov,
    }));

    const sharedTime = { value: 0 };
    const sharedRainMix = { value: rainRef.current ? 1 : 0 };

    // Animated camera state
    const activePos = FALLBACK_PRESETS[0].position.clone();
    const activeTarget = FALLBACK_PRESETS[0].target.clone();
    let activeFov = FALLBACK_PRESETS[0].fov;

    let pointerX = 0;
    let pointerY = 0;
    let smoothPtrX = 0;
    let smoothPtrY = 0;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

    // Interactive click targets
    const pickables: { object: THREE.Object3D; channel: number }[] = [];
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();

    const gltfLoader = new GLTFLoader();
    // Use DOM <img> TextureLoader instead of fetch-based ImageBitmapLoader so blob: GLB images satisfy strict connect-src CSP
    gltfLoader.register(parser => {
      parser.textureLoader = new THREE.TextureLoader(parser.options.manager);
      return { name: 'ImgBlobCompatPlugin' };
    });

    // Load GPU-instanced Blender-sculpted orbital & multi-layer scatter field (Foreground / Midground / Background)
    gltfLoader.load(
      '/models/cosmic_shallows/cosmic_orbital_field.glb',
      orbitalGltf => {
        if (dead) {
          disposeObjectTree(orbitalGltf.scene);
          return;
        }
        orbitalField.attachLoadedGlb(orbitalGltf.scene);
      },
      undefined,
      () => {
        // Non-fatal fallback if optional orbital pack is unavailable
      },
    );

    gltfLoader.load(
      '/models/cosmic_shallows/cosmic_shallows.glb',
      gltf => {
        if (dead) {
          disposeObjectTree(gltf.scene);
          return;
        }

        const model = gltf.scene;
        glbRoot = model;
        model.updateMatrixWorld(true);
        planetRig = upgradePlanetVisuals(model, PLANET_SUN_DIR);

        // Read canonical presets & targets directly from exported GLB nodes
        CAMERA_NODE_NAMES.forEach((camName, idx) => {
          const camObj = model.getObjectByName(camName);
          const tgtObj = model.getObjectByName(TARGET_NODE_NAMES[idx]);
          if (camObj) camObj.getWorldPosition(presets[idx].position);
          if (tgtObj) tgtObj.getWorldPosition(presets[idx].target);
          if (camObj instanceof THREE.PerspectiveCamera) {
            presets[idx].fov = camObj.fov;
          } else {
            const camChild = camObj?.children.find(
              (c): c is THREE.PerspectiveCamera => c instanceof THREE.PerspectiveCamera,
            );
            if (camChild) presets[idx].fov = camChild.fov;
          }
        });

        // Hide generic sci-fi GLB landmarks in favor of atmospheric abandoned-ruin landmarks + register click targets
        const heroGroup = model.getObjectByName('HeroFish_Main');
        const twinGroup = model.getObjectByName('HeroFish_Twin');
        heroFishObj = heroGroup ?? null;
        twinFishObj = twinGroup ?? null;
        if (heroGroup) aerialRefractHidden.push(heroGroup);
        if (twinGroup) aerialRefractHidden.push(twinGroup);
        const monolithGroup = model.getObjectByName('Landmark_GlassMonoliths');
        const astrolabeGroup = model.getObjectByName('Landmark_AstrolabeRings');
        const archGroup = model.getObjectByName('Landmark_HorizonArch');
        if (monolithGroup) monolithGroup.visible = false;
        if (astrolabeGroup) astrolabeGroup.visible = false;
        if (archGroup) archGroup.visible = false;

        if (heroGroup) pickables.push({ object: heroGroup, channel: 0 });
        pickables.push(
          { object: landmarks.webGroup, channel: 1 },
          { object: landmarks.gamesGroup, channel: 2 },
          { object: landmarks.aboutGroup, channel: 3 },
          { object: landmarks.contactGroup, channel: 4 },
        );

        model.traverse(node => {
          // Blender exports Sun energy scaled by 683 lm/W; normalize to crisp ice-white RTX key
          if (node instanceof THREE.Light) {
            if (node.name === 'Sun_MoonKey') {
              node.intensity = 0.82;
              node.color.set('#dff5ff');
            } else if (node.name === 'Light_Hero_WaterBounce') {
              node.intensity = Math.min(node.intensity, 0.08);
            } else if (node.name === 'Light_Hero_EyeCatch') {
              node.intensity = Math.min(node.intensity, 0.18);
            } else {
              node.intensity = Math.min(node.intensity, 1.6);
            }
            return;
          }

          if (
            node.name === 'Water_Shallows_Disc' ||
            node.name === 'Seabed_Abyss_Plane' ||
            (node.name.startsWith('Landmark_LightStem_') && node.name.endsWith('_Orb'))
          ) {
            node.visible = false;
            return;
          }
          if (node.name === 'Rain_Streaks') {
            rainObject = node;
            node.visible = sharedRainMix.value > 0.01;
          }

          if (!(node instanceof THREE.Mesh)) return;
          const isOpaqueStructure =
            (node.name.startsWith('Landmark_GlassMonoliths_') &&
              !node.name.includes('_Etch') &&
              !node.name.includes('_SmokedGlass')) ||
            node.name.startsWith('Landmark_AstrolabeRings_') ||
            node.name.startsWith('Landmark_HorizonArch_') ||
            node.name === 'Seabed_ObsidianStones' ||
            node.name.startsWith('Landmark_LightStem_');
          if (isOpaqueStructure) {
            node.castShadow = true;
            node.receiveShadow = true;
          }
          const mats = Array.isArray(node.material) ? node.material : [node.material];

          for (const mat of mats) {
            if (!(mat instanceof THREE.MeshStandardMaterial)) continue;

            // GLB exports FinWaveWeight as COLOR_0; keep vertexColors off so dark nose weights never blacken meshes
            if (mat.vertexColors) {
              mat.vertexColors = false;
              mat.needsUpdate = true;
            }
            for (const tex of [
              mat.map,
              mat.normalMap,
              mat.roughnessMap,
              mat.emissiveMap,
              mat.metalnessMap,
              mat.alphaMap,
            ]) {
              if (tex && tex.anisotropy !== maxAniso) {
                tex.anisotropy = maxAniso;
                tex.needsUpdate = true;
              }
            }

            if (mat.name === 'M_HeroFish_GlassBody' && mat instanceof THREE.MeshPhysicalMaterial) {
              mat.side = THREE.FrontSide;
              mat.transmission = 0.93;
              mat.thickness = 0.42;
              mat.ior = 1.34;
              mat.roughness = 0.032;
              mat.attenuationColor.set('#6cd4ec');
              mat.attenuationDistance = 1.25;
              mat.iridescence = 0.92;
              mat.iridescenceIOR = 1.33;
              mat.iridescenceThicknessRange = [260, 480];
              mat.clearcoat = 0.65;
              mat.clearcoatRoughness = 0.04;
              mat.envMapIntensity = 1.38;
              mat.emissiveIntensity = 0.03;
              mat.normalScale?.set(0.24, 0.24);
              if (!mat.userData.dichroPatched) {
                mat.userData.dichroPatched = true;
                mat.onBeforeCompile = shader => {
                  shader.uniforms.uDichroTime = sharedTime;
                  shader.fragmentShader = `uniform float uDichroTime;\n` + shader.fragmentShader;
                  shader.fragmentShader = shader.fragmentShader.replace(
                    '#include <lights_fragment_end>',
                    `#include <lights_fragment_end>
                    // Compress harsh point-light circular Phong blobs on refractive glass body while keeping crisp razor rim
                    reflectedLight.directSpecular /= (1.0 + reflectedLight.directSpecular * 1.45);
                    reflectedLight.directDiffuse *= 0.28;`,
                  );
                  shader.fragmentShader = shader.fragmentShader.replace(
                    '#include <emissivemap_fragment>',
                    `#include <emissivemap_fragment>
                    vec3 dN = normal / max(length(normal), 0.0001);
                    vec3 dV = vViewPosition / max(length(vViewPosition), 0.0001);
                    float dichroFres = pow(max(1.0 - clamp(abs(dot(dN, dV)), 0.0, 1.0), 0.0001), 2.85);
                    float coreGlow = pow(clamp(abs(dot(dN, dV)), 0.0, 1.0), 2.2);
                    vec3 dichroSpectrum = 0.5 + 0.5 * cos(6.2831 * (dichroFres * 0.62 + uDichroTime * 0.08 + vec3(0.0, 0.33, 0.67)));
                    totalEmissiveRadiance += mix(vec3(0.24, 0.86, 0.98), mix(vec3(0.96, 0.42, 0.34), dichroSpectrum, 0.36), 0.44) * dichroFres * 0.44
                      + vec3(0.95, 0.52, 0.36) * coreGlow * 0.08;`,
                  );
                };
                mat.needsUpdate = true;
              }
            } else if (mat.name === 'M_HeroFish_InnerSpine') {
              mat.transparent = true;
              mat.depthWrite = false;
              mat.opacity = 0.34;
              if (mat.emissive.r + mat.emissive.g + mat.emissive.b < 0.05) {
                mat.emissive.set('#62f0ff');
              }
              mat.emissiveIntensity = 0.68;
              if (mat instanceof THREE.MeshPhysicalMaterial) mat.transmission = 0;
            } else if (mat.name === 'M_HeroFish_SilkFins' || mat.name === 'M_HeroFish_SilkFins_Inner') {
              mat.transparent = true;
              mat.depthWrite = false;
              mat.side = THREE.DoubleSide;
              mat.opacity = 0.88;
              mat.roughness = 0.065;
              mat.emissiveIntensity = mat.name === 'M_HeroFish_SilkFins' ? 0.95 : 0.68;
              mat.normalScale?.set(0.20, 0.20);
              if (mat instanceof THREE.MeshPhysicalMaterial) {
                mat.transmission = 0;
                mat.iridescence = 0.86;
              }
              if (!mat.userData.veilPatched) {
                mat.userData.veilPatched = true;
                mat.onBeforeCompile = shader => {
                  shader.uniforms.uVeilTime = sharedTime;
                  shader.vertexShader = `varying vec2 vFinUv;\n` + shader.vertexShader;
                  shader.vertexShader = shader.vertexShader.replace(
                    '#include <uv_vertex>',
                    `#include <uv_vertex>
                    vFinUv = uv;`,
                  );
                  shader.fragmentShader =
                    `uniform float uVeilTime;\nvarying vec2 vFinUv;\n` + shader.fragmentShader;
                  shader.fragmentShader = shader.fragmentShader.replace(
                    '#include <alphamap_fragment>',
                    `#include <alphamap_fragment>
                    float finEdgeX = smoothstep(0.0, 0.14, vFinUv.x) * smoothstep(1.0, 0.82, vFinUv.x);
                    float finEdgeY = smoothstep(0.0, 0.14, vFinUv.y) * smoothstep(1.0, 0.78, vFinUv.y);
                    float silkRays = 0.82 + 0.18 * sin(vFinUv.y * 46.0 + vFinUv.x * 8.0);
                    diffuseColor.a *= mix(0.18, 1.0, finEdgeX * finEdgeY) * silkRays;`,
                  );
                  shader.fragmentShader = shader.fragmentShader.replace(
                    '#include <emissivemap_fragment>',
                    `#include <emissivemap_fragment>
                    vec3 fN = normal / max(length(normal), 0.0001);
                    vec3 fV = vViewPosition / max(length(vViewPosition), 0.0001);
                    float fRaw = 1.0 - clamp(abs(dot(fN, fV)), 0.0, 1.0);
                    float finFres = fRaw * fRaw;
                    float finPulse = 0.86 + 0.14 * sin(uVeilTime * 1.45 - vFinUv.x * 2.8);
                    vec3 silkTint = mix(vec3(0.28, 0.92, 1.0), vec3(1.0, 0.46, 0.38), clamp(finFres * 0.82 + vFinUv.x * 0.25, 0.0, 1.0));
                    totalEmissiveRadiance += silkTint * (0.24 + finFres * 0.78) * finPulse;`,
                  );
                };
                mat.needsUpdate = true;
              }
            } else if (mat.name === 'M_HeroFish_NebulaCore') {
              mat.transparent = true;
              mat.depthWrite = false;
              mat.blending = THREE.AdditiveBlending;
              mat.opacity = 0.44;
              if (mat.emissive.r + mat.emissive.g + mat.emissive.b < 0.05) {
                mat.emissive.set('#ff7e54');
              }
              mat.emissiveIntensity = 1.08;
              if (mat instanceof THREE.MeshPhysicalMaterial) mat.transmission = 0;
            } else if (mat.name === 'M_HeroFish_StarMotes_Cyan' || mat.name === 'M_HeroFish_StarMotes_Gold') {
              mat.emissiveIntensity = 1.95;
            } else if (mat.name === 'M_HeroFish_Eye_Iris') {
              mat.side = THREE.FrontSide;
              mat.emissiveIntensity = 0.32;
            } else if (
              mat.name === 'M_HeroFish_Eye_Pupil' ||
              mat.name === 'M_HeroFish_Eye_Cornea'
            ) {
              mat.side = THREE.FrontSide;
            } else if (mat.name === 'M_Landmark_MonolithEtch') {
              mat.transparent = true;
              mat.depthWrite = false;
              mat.side = THREE.DoubleSide;
              mat.blending = THREE.AdditiveBlending;
              mat.opacity = 0.86;
              mat.emissiveIntensity = 1.45;
              if (!node.userData.etchOffset) {
                node.userData.etchOffset = true;
                node.translateZ(0.023);
              }
              node.renderOrder = 2;
            } else if (mat.name === 'M_Landmark_SmokedGlass' && mat instanceof THREE.MeshPhysicalMaterial) {
              mat.color.set('#05101b');
              mat.transmission = 0.86;
              mat.thickness = 0.14;
              mat.ior = 1.48;
              mat.roughness = 0.02;
              mat.clearcoat = 1.0;
              mat.clearcoatRoughness = 0.015;
              mat.iridescence = 0.40;
              mat.envMapIntensity = 2.15;
              node.renderOrder = 1;
            } else if (mat.name === 'M_Landmark_DarkTitanium') {
              mat.color.set('#1e2022');
              mat.roughness = 0.74;
              mat.metalness = 0.62;
              mat.envMapIntensity = 0.56;
              if (mat instanceof THREE.MeshPhysicalMaterial) mat.clearcoat = 0;
            } else if (
              node.name === 'Seabed_ObsidianStones' ||
              mat.name.includes('Obsidian') ||
              mat.name.includes('Seabed')
            ) {
              mat.color.set('#2c302e');
              mat.roughness = 0.88;
              mat.metalness = 0.03;
              mat.envMapIntensity = 0.42;
              if (mat instanceof THREE.MeshPhysicalMaterial) mat.clearcoat = 0;
            } else if (
              mat.name === 'M_Landmark_AmberGlow' ||
              mat.name === 'M_Landmark_CyanGlow'
            ) {
              mat.emissiveIntensity = Math.min(mat.emissiveIntensity || 0.55, 0.55);
            } else if (
              mat.name === 'M_SchoolFish_Cyan' ||
              mat.name === 'M_SchoolFish_Lavender' ||
              mat.name === 'M_SchoolFish_Amber'
            ) {
              if (!aerialRefractHidden.includes(node)) aerialRefractHidden.push(node);
              mat.transparent = true;
              mat.depthWrite = false;
              mat.vertexColors = false;
              mat.opacity = 0.78;
              mat.emissiveIntensity = 0.44;
              if (mat instanceof THREE.MeshPhysicalMaterial) mat.transmission = 0;

              createFinWaveAttribute(node.geometry);
              if (!mat.userData.finWavePatched) {
                mat.userData.finWavePatched = true;
                mat.onBeforeCompile = shader => {
                  shader.uniforms.uWaveTime = sharedTime;
                  shader.vertexShader =
                    `attribute vec4 aFinWave;\nuniform float uWaveTime;\n` + shader.vertexShader;
                  shader.vertexShader = shader.vertexShader.replace(
                    '#include <begin_vertex>',
                    `#include <begin_vertex>
                    float finAmp = 0.016 + aFinWave.g * 0.028;
                    transformed.z += sin(uWaveTime * 3.1 - aFinWave.r * 5.8) * finAmp * (0.25 + aFinWave.r * 0.75);`,
                  );
                  shader.fragmentShader = shader.fragmentShader.replace(
                    '#include <emissivemap_fragment>',
                    `#include <emissivemap_fragment>
                    vec3 sN = normal / max(length(normal), 0.0001);
                    vec3 sV = vViewPosition / max(length(vViewPosition), 0.0001);
                    float fishFres = pow(max(1.0 - clamp(abs(dot(sN, sV)), 0.0, 1.0), 0.0001), 2.1);
                    diffuseColor.a *= mix(0.10, 0.88, fishFres);
                    totalEmissiveRadiance += mix(diffuseColor.rgb, vec3(0.72, 0.86, 1.0), 0.30) * fishFres * 0.68;`,
                  );
                };
                mat.needsUpdate = true;
              }
            } else if (mat.name === 'M_Rain_Streak' && mat instanceof THREE.MeshPhysicalMaterial) {
              rainMat = mat;
              mat.transparent = true;
              mat.depthWrite = false;
              mat.transmission = 0;
              mat.blending = THREE.AdditiveBlending;
              mat.opacity = sharedRainMix.value * 0.34;
              if (attachRainFallAttributes(node.geometry) && !mat.userData.rainFallPatched) {
                mat.userData.rainFallPatched = true;
                mat.onBeforeCompile = shader => {
                  shader.uniforms.uRainTime = sharedTime;
                  shader.vertexShader =
                    `attribute vec3 aDropOrigin;\nuniform float uRainTime;\nvarying float vDropFade;\n` +
                    shader.vertexShader;
                  shader.vertexShader = shader.vertexShader.replace(
                    '#include <begin_vertex>',
                    `#include <begin_vertex>
                    vec3 dropOffset = transformed - aDropOrigin;
                    float cycleY = mod(aDropOrigin.y - uRainTime * 5.8, 4.7) + 0.15;
                    transformed = vec3(aDropOrigin.x, cycleY, aDropOrigin.z) + dropOffset;
                    vDropFade = smoothstep(0.18, 0.85, cycleY) * (1.0 - smoothstep(4.15, 4.82, cycleY));`,
                  );
                  shader.fragmentShader = `varying float vDropFade;\n` + shader.fragmentShader;
                  shader.fragmentShader = shader.fragmentShader.replace(
                    '#include <dithering_fragment>',
                    `gl_FragColor.a *= vDropFade;
                    #include <dithering_fragment>`,
                  );
                };
                mat.needsUpdate = true;
              }
            }
          }
        });

        scene.add(model);

        if (gltf.animations.length > 0) {
          mixer = new THREE.AnimationMixer(model);
          for (const clip of gltf.animations) {
            mixer.clipAction(clip).play();
          }
        }

        // Snap camera immediately to active channel on load
        const initPreset = presets[channelRef.current] ?? presets[0];
        activePos.copy(initPreset.position);
        activeTarget.copy(initPreset.target);
        activeFov = initPreset.fov;

        modelLoaded = true;
        setReady(true);
        onReadyChangeRef.current?.(true);
      },
      undefined,
      () => {
        if (!dead) {
          setReady(false);
          onReadyChangeRef.current?.(false);
        }
      },
    );

    const resizeObserver = new ResizeObserver(() => {
      if (dead) return;
      const w = Math.max(host.clientWidth, 1);
      const h = Math.max(host.clientHeight, 1);
      const curDpr = renderer.getPixelRatio();
      renderer.setSize(w, h, false);
      composer.setSize(w, h);
      bloomPass.resolution.set(w, h);
      ssaoPass.uniforms.uResolution.value.set(w * curDpr, h * curDpr);
      filmPass.uniforms.uResolution.value.set(w * curDpr, h * curDpr);
      abandonedRoad.setReflectionSize(w * curDpr, h * curDpr);
    });
    resizeObserver.observe(host);

    let lastRippleX = 999;
    let lastRippleZ = 999;

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const box = host.getBoundingClientRect();
      pointerX = ((e.clientX - box.left) / Math.max(1, box.width)) * 2 - 1;
      pointerY = ((e.clientY - box.top) / Math.max(1, box.height)) * 2 - 1;

      ndc.set(pointerX, -pointerY);
      raycaster.setFromCamera(ndc, camera);

      // Spawn expanding concentric water ripples when cursor glides across the shallow stream or puddles
      if (!reducedMotion.matches && raycaster.ray.direction.y < -0.025) {
        const hitT = -raycaster.ray.origin.y / raycaster.ray.direction.y;
        if (hitT > 0.5 && hitT < 36.0) {
          const hx = raycaster.ray.origin.x + raycaster.ray.direction.x * hitT;
          const hz = raycaster.ray.origin.z + raycaster.ray.direction.z * hitT;
          const dx = hx - lastRippleX;
          const dz = hz - lastRippleZ;
          if (dx * dx + dz * dz > 0.24 * 0.24) {
            lastRippleX = hx;
            lastRippleZ = hz;
            abandonedRoad.addPointerRipple(hx, hz, sharedTime.value, 1.0);
          }
        }
      }

      if (pickables.length > 0) {
        let hovering = false;
        for (const p of pickables) {
          if (raycaster.intersectObject(p.object, true).length > 0) {
            hovering = true;
            break;
          }
        }
        host.style.cursor = hovering ? 'pointer' : '';
      }
    };

    const onPointerLeave = () => {
      pointerX = 0;
      pointerY = 0;
      host.style.cursor = '';
    };

    const onClick = (e: MouseEvent) => {
      const box = host.getBoundingClientRect();
      ndc.set(
        ((e.clientX - box.left) / Math.max(1, box.width)) * 2 - 1,
        1 - ((e.clientY - box.top) / Math.max(1, box.height)) * 2,
      );
      raycaster.setFromCamera(ndc, camera);
      for (const p of pickables) {
        if (raycaster.intersectObject(p.object, true).length > 0) {
          onSelectRef.current(p.channel);
          break;
        }
      }
    };

    host.addEventListener('pointermove', onPointerMove);
    host.addEventListener('pointerleave', onPointerLeave);
    host.addEventListener('click', onClick);

    const onContextLost = (event: Event) => {
      event.preventDefault();
      setReady(false);
      onReadyChangeRef.current?.(false);
    };
    const onContextRestored = () => {
      if (modelLoaded) {
        setReady(true);
        onReadyChangeRef.current?.(true);
      }
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const desiredPos = new THREE.Vector3();
    const desiredTarget = new THREE.Vector3();
    const rightVec = new THREE.Vector3();
    const upVec = new THREE.Vector3();
    const fwdVec = new THREE.Vector3();
    const heroAnchorTmp = new THREE.Vector3(0.78, 1.05, -0.35);
    const twinAnchorTmp = new THREE.Vector3(4.15, 1.88, -2.50);
    const activeMoodTint = SECTION_MOODS[0].tint.clone();
    const activeMoodAccent = SECTION_MOODS[0].accent.clone();
    const activeHorizonGlow = SECTION_MOODS[0].horizonGlow.clone();
    const activeFogColor = SECTION_MOODS[0].fogColor.clone();
    let prevMs = performance.now();

    const tick = (now: number) => {
      if (dead) return;
      rafId = requestAnimationFrame(tick);

      const dt = Math.min(0.05, Math.max(0.001, (now - prevMs) / 1000));
      prevMs = now;

      const isReduced = reducedMotion.matches;
      if (!isReduced) {
        sharedTime.value += dt;
        mixer?.update(dt);
      }

      const ch = Math.max(0, Math.min(presets.length - 1, channelRef.current));
      const targetMood = SECTION_MOODS[ch] ?? SECTION_MOODS[0];
      const moodLerp = isReduced ? 1 : 1 - Math.exp(-dt / 0.55);
      activeMoodTint.lerp(targetMood.tint, moodLerp);
      activeMoodAccent.lerp(targetMood.accent, moodLerp);
      activeHorizonGlow.lerp(targetMood.horizonGlow, moodLerp);
      activeFogColor.lerp(targetMood.fogColor, moodLerp);

      // Smooth Rain/Moon blend
      const targetRain = rainRef.current ? 1 : 0;
      const envLerp = isReduced ? 1 : 1 - Math.exp(-dt / 0.35);
      sharedRainMix.value = THREE.MathUtils.lerp(sharedRainMix.value, targetRain, envLerp);

      fog.color.copy(activeFogColor);
      fog.density = THREE.MathUtils.lerp(0.0080, 0.0122, sharedRainMix.value);

      const curDpr = renderer.getPixelRatio();
      const isCloseup = closeupRef.current;
      const uiSide = ch === 3 ? 1.0 : -1.0;
      skyDome.update(
        sharedTime.value,
        sharedRainMix.value,
        activeMoodTint,
        activeMoodAccent,
        activeHorizonGlow,
      );
      starfield.update(sharedTime.value, sharedRainMix.value, curDpr, uiSide);
      meteors.update(sharedTime.value, sharedRainMix.value, isReduced);
      planetRig?.update(sharedTime.value, sharedRainMix.value);
      abandonedRoad.update(sharedTime.value, sharedRainMix.value);
      microDetails.update(sharedTime.value, sharedRainMix.value);
      ruinedCity.update(sharedTime.value, sharedRainMix.value);
      landmarks.update(sharedTime.value, sharedRainMix.value);
      orbitalField.update(sharedTime.value, sharedRainMix.value, ch, isCloseup, isReduced);
      waterMist.update(sharedTime.value, sharedRainMix.value, activeMoodTint, activeHorizonGlow);
      lightShafts.update(sharedTime.value, sharedRainMix.value, activeMoodTint, activeMoodAccent);
      bokehDust.update(sharedTime.value, sharedRainMix.value, curDpr);
      astralShoal.update(sharedTime.value, sharedRainMix.value);
      if (heroFishObj) heroFishObj.getWorldPosition(heroAnchorTmp);
      if (twinFishObj) twinFishObj.getWorldPosition(twinAnchorTmp);
      abandonedRoad.setHeroAnchors(heroAnchorTmp, twinAnchorTmp);
      heroWake.setAnchors(heroAnchorTmp, twinAnchorTmp);
      heroWake.update(sharedTime.value, sharedRainMix.value);

      filmPass.uniforms.uTime.value = isReduced ? 0 : sharedTime.value;
      filmPass.uniforms.uRainMix.value = sharedRainMix.value;

      if (rainObject) {
        rainObject.visible = sharedRainMix.value > 0.015;
      }
      if (rainMat) {
        rainMat.opacity = sharedRainMix.value * 0.34;
      }

      // Resolve camera destination (base preset + macro closeup + portrait adjustment + subtle parallax)
      const basePreset = presets[ch];

      let targetFov = basePreset.fov;
      if (isCloseup && ch === 0) {
        desiredPos.copy(HERO_MACRO_PRESET.position);
        desiredTarget.copy(HERO_MACRO_PRESET.target);
        targetFov = HERO_MACRO_PRESET.fov;
      } else if (isCloseup) {
        desiredTarget.copy(basePreset.target);
        desiredPos.copy(basePreset.position).lerp(basePreset.target, 0.38);
      } else {
        desiredPos.copy(basePreset.position);
        desiredTarget.copy(basePreset.target);
      }

      const w = Math.max(host.clientWidth, 1);
      const h = Math.max(host.clientHeight, 1);
      const aspect = w / h;
      if (aspect < 0.95) {
        targetFov += 14;
        fwdVec.subVectors(desiredTarget, desiredPos).normalize();
        desiredPos.addScaledVector(fwdVec, -1.65);
      }

      const ptrLerp = isReduced ? 1 : 1 - Math.exp(-dt / 0.14);
      smoothPtrX = THREE.MathUtils.lerp(smoothPtrX, isReduced ? 0 : pointerX, ptrLerp);
      smoothPtrY = THREE.MathUtils.lerp(smoothPtrY, isReduced ? 0 : pointerY, ptrLerp);

      const camLerp = isReduced ? 1 : 1 - Math.exp(-dt / 0.22);
      activePos.lerp(desiredPos, camLerp);
      activeTarget.lerp(desiredTarget, camLerp);
      activeFov = THREE.MathUtils.lerp(activeFov, targetFov, camLerp);

      rimTop.target.position.copy(activeTarget);
      rimTop.position.copy(activeTarget).add(rimOffset);

      fwdVec.subVectors(activeTarget, activePos).normalize();
      rightVec.crossVectors(fwdVec, camera.up).normalize();
      upVec.crossVectors(rightVec, fwdVec).normalize();

      const parallaxScale = isCloseup ? 0.55 : 1.0;
      camera.position
        .copy(activePos)
        .addScaledVector(rightVec, smoothPtrX * 0.26 * parallaxScale)
        .addScaledVector(upVec, -smoothPtrY * 0.12 * parallaxScale);
      camera.aspect = aspect;
      camera.fov = activeFov;
      camera.lookAt(activeTarget);
      camera.updateProjectionMatrix();

      ssaoPass.uniforms.tDepth.value = composer.readBuffer.depthTexture;
      ssaoPass.uniforms.uAspect.value = aspect;
      ssaoPass.uniforms.uProjScale.value = 1.0 / Math.tan(THREE.MathUtils.degToRad(activeFov * 0.5));
      ssaoPass.uniforms.uRainMix.value = sharedRainMix.value;

      abandonedRoad.renderReflection(
        renderer,
        scene,
        camera,
        rainObject
          ? [
              bokehDust.points,
              waterMist.group,
              lightShafts.group,
              orbitalField.foregroundGroup,
              orbitalField.particlesGroup,
              rainObject,
            ]
          : [
              bokehDust.points,
              waterMist.group,
              lightShafts.group,
              orbitalField.foregroundGroup,
              orbitalField.particlesGroup,
            ],
      );

      abandonedRoad.renderRefraction(renderer, scene, camera, [
        bokehDust.points,
        waterMist.group,
        lightShafts.group,
        orbitalField.particlesGroup,
        astralShoal.mesh,
        heroWake.mesh,
        ...aerialRefractHidden,
        ...(rainObject ? [rainObject] : []),
      ]);

      composer.render();
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      dead = true;
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      host.removeEventListener('pointermove', onPointerMove);
      host.removeEventListener('pointerleave', onPointerLeave);
      host.removeEventListener('click', onClick);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      mixer?.stopAllAction();
      planetRig?.dispose();
      if (glbRoot) disposeObjectTree(glbRoot);
      for (const item of disposables) item.dispose();
      composer.dispose();
      composerTarget.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return (
    <div className={styles.set} data-ready={ready}>
      <img
        className={styles.poster}
        src="/models/cosmic_shallows/poster_moon.webp"
        alt=""
        aria-hidden="true"
        decoding="async"
      />
      <div
        className={styles.viewport}
        ref={hostRef}
        role="img"
        aria-label="廃れた道路と植物に覆われた都市・ガラスベタによる3Dインタラクティブ空間"
        aria-hidden={!ready}
      />
    </div>
  );
}
