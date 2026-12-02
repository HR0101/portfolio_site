// 水溜まり背景の描画エンジン（素の WebGL2．依存ライブラリなし）．
// ping-pong FBO で GPU 上に波の高さ場を保持し，1 パスで水面・屈折・映り込みを合成する．
// WebGL2 非対応端末向けには，静止した 1 枚を描く Canvas 2D フォールバック（drawPuddleFallback2D）を提供する．

import {
  PUDDLE_ALLEY_MOODS,
  PUDDLE_FIXED_STEP_SEC,
  PUDDLE_FULL_REVEAL_RADIUS,
  PUDDLE_HEIGHT_DAMPING_PER_SEC,
  PUDDLE_SPONGE_EDGE_RATIO,
  PUDDLE_VELOCITY_DAMPING_PER_SEC,
  PUDDLE_WAVE_SPEED_SQ,
  createStaticPuddleDrops,
  evaluateRippleHeight,
  getPuddleTheme,
  getRippleDecayFactor,
  type PuddleAlleyMood,
  type PuddleDrop,
  type PuddleThemePalette,
  type PuddleSceneState,
  type PuddleTimeLook,
} from '../../../lib/animations/puddle';
import {
  PUDDLE_RENDER_FRAGMENT_SHADER,
  PUDDLE_SCENE_FRAGMENT_SHADER,
  PUDDLE_SIM_FRAGMENT_SHADER,
  PUDDLE_VERTEX_SHADER,
} from './puddleShaders';

const MAX_DROPS_PER_STEP = 4;
// 章ごとの景色のテクスチャの解像度（画面の CSS 幅に対する割合と，幅の上限・下限）．
// 深い水溜まりでは窓の中身や看板の字までくっきり映すので，画面の 0.65 倍まで上げる（浅い所はぼかして使う）
const SCENE_TEXTURE_SCALE = 0.65;
const SCENE_TEXTURE_MAX_WIDTH = 1000;
const SCENE_TEXTURE_MIN_SIZE = 32;

interface SceneTarget {
  texture: WebGLTexture;
  framebuffer: WebGLFramebuffer;
  width: number;
  height: number;
}

interface SceneUniforms {
  scene: WebGLUniformLocation | null;
  timeSec: WebGLUniformLocation | null;
  viewportSize: WebGLUniformLocation | null;
  pixel: WebGLUniformLocation | null;
}
const STATIC_WARMUP_STEPS = 42;

interface SimTarget {
  texture: WebGLTexture;
  framebuffer: WebGLFramebuffer;
}

interface SimUniforms {
  stateTex: WebGLUniformLocation | null;
  simSize: WebGLUniformLocation | null;
  viewportSize: WebGLUniformLocation | null;
  useFloat: WebGLUniformLocation | null;
  waveSpeedSq: WebGLUniformLocation | null;
  velDecay: WebGLUniformLocation | null;
  heightDecay: WebGLUniformLocation | null;
  spongeEdge: WebGLUniformLocation | null;
  dropCount: WebGLUniformLocation | null;
  drops: WebGLUniformLocation | null;
  dropAccents: WebGLUniformLocation | null;
}

interface RenderUniforms {
  stateTex: WebGLUniformLocation | null;
  simSize: WebGLUniformLocation | null;
  viewportSize: WebGLUniformLocation | null;
  useFloat: WebGLUniformLocation | null;
  timeSec: WebGLUniformLocation | null;
  scrollY: WebGLUniformLocation | null;
  themeDark: WebGLUniformLocation | null;
  reduced: WebGLUniformLocation | null;
  substrateBase: WebGLUniformLocation | null;
  substrateAlt: WebGLUniformLocation | null;
  groutOrGrain: WebGLUniformLocation | null;
  skyZenith: WebGLUniformLocation | null;
  skyHorizon: WebGLUniformLocation | null;
  lightsOn: WebGLUniformLocation | null;
  scene: WebGLUniformLocation | null;
  sceneTex: WebGLUniformLocation | null;
  mark: WebGLUniformLocation | null;
  rects: WebGLUniformLocation | null;
  rectKinds: WebGLUniformLocation | null;
  rectCount: WebGLUniformLocation | null;
  footerEdge: WebGLUniformLocation | null;
  specularColor: WebGLUniformLocation | null;
  distantWarm: WebGLUniformLocation | null;
  distantCool: WebGLUniformLocation | null;
  worldAccents: WebGLUniformLocation | null;
  fresnelMin: WebGLUniformLocation | null;
  fresnelMax: WebGLUniformLocation | null;
  refractionDepth: WebGLUniformLocation | null;
  specularRoughness: WebGLUniformLocation | null;
  normalScale: WebGLUniformLocation | null;
  worldReflAlpha: WebGLUniformLocation | null;
  revealRadius: WebGLUniformLocation | null;
  revealOrigin: WebGLUniformLocation | null;
  impactFlash: WebGLUniformLocation | null;
  revealOutside: WebGLUniformLocation | null;
  moodWarm: WebGLUniformLocation | null;
  moodCool: WebGLUniformLocation | null;
  moodAccent: WebGLUniformLocation | null;
  wireStrength: WebGLUniformLocation | null;
  lanternGlow: WebGLUniformLocation | null;
  neonGlow: WebGLUniformLocation | null;
}

// 時間帯の色味がないとき（今までの見え方）
const NEUTRAL_SKY_TINT = [1, 1, 1] as const;

export interface PuddleRenderExtras {
  revealRadius?: number;
  revealOriginU?: number;
  revealOriginV?: number;
  impactFlash?: number;
  // true のとき，円の外側を水面にする（Hero の空の弧に沿って下から満ちる水面）
  revealOutside?: boolean;
  mood?: PuddleAlleyMood;
  // 日本の今の時刻で変わる見え方（空の映り込みの色と路地の明かり．無ければ今までの夜の見え方）
  timeLook?: PuddleTimeLook;
  // 章ごとに映る景色と，章の境目の路面の目印（無ければ描かない）
  scene?: PuddleSceneState;
  // 文字と部品の矩形（CSS px．x0, 上, x1, 下 の順に最大 16 個）と種類（0 = 文字，1 = 濡れたガラスの部品）
  rects?: { boxes: Float32Array; kinds: Float32Array; count: number };
  // フッターの上端の v 座標（下→上）．無ければ -1
  footerEdge?: number;
}

// 文字と部品の矩形の最大数（シェーダーの uRects[16] とそろえる）
export const PUDDLE_MAX_RECTS = 16;

function compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function linkProgram(gl: WebGL2RenderingContext, vertexSrc: string, fragmentSrc: string): WebGLProgram | null {
  const vertex = compileShader(gl, gl.VERTEX_SHADER, vertexSrc);
  const fragment = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSrc);
  if (!vertex || !fragment) {
    if (vertex) gl.deleteShader(vertex);
    if (fragment) gl.deleteShader(fragment);
    return null;
  }
  const program = gl.createProgram();
  if (!program) {
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    return null;
  }
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  return program;
}

function createTarget(
  gl: WebGL2RenderingContext,
  width: number,
  height: number,
  useFloat: boolean,
  linearFilter: boolean,
): SimTarget | null {
  const texture = gl.createTexture();
  const framebuffer = gl.createFramebuffer();
  if (!texture || !framebuffer) {
    if (texture) gl.deleteTexture(texture);
    if (framebuffer) gl.deleteFramebuffer(framebuffer);
    return null;
  }
  gl.bindTexture(gl.TEXTURE_2D, texture);
  const filter = linearFilter ? gl.LINEAR : gl.NEAREST;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  if (useFloat) {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, width, height, 0, gl.RGBA, gl.HALF_FLOAT, null);
  } else {
    // RGBA8 フォールバックは 0.5 をゼロ高さとして初期化する
    const initPixels = new Uint8Array(width * height * 4);
    initPixels.fill(128);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, initPixels);
  }

  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.bindTexture(gl.TEXTURE_2D, null);

  if (status !== gl.FRAMEBUFFER_COMPLETE) {
    gl.deleteFramebuffer(framebuffer);
    gl.deleteTexture(texture);
    return null;
  }

  // Float FBO は黒（高さ 0・速度 0）でクリアしておく
  if (useFloat) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  return { texture, framebuffer };
}

// 章ごとの景色を描くテクスチャ（RGBA8．ぼかして映すためにミップマップを使う）．作れなければ null（景色なしで描く）
function createSceneTarget(gl: WebGL2RenderingContext, width: number, height: number): SceneTarget | null {
  const texture = gl.createTexture();
  const framebuffer = gl.createFramebuffer();
  if (!texture || !framebuffer) {
    if (texture) gl.deleteTexture(texture);
    if (framebuffer) gl.deleteFramebuffer(framebuffer);
    return null;
  }
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.bindTexture(gl.TEXTURE_2D, null);
  if (status !== gl.FRAMEBUFFER_COMPLETE) {
    gl.deleteFramebuffer(framebuffer);
    gl.deleteTexture(texture);
    return null;
  }
  return { texture, framebuffer, width, height };
}

export class PuddleWebGLEngine {
  private readonly gl: WebGL2RenderingContext;
  private readonly vao: WebGLVertexArrayObject;
  private readonly simProgram: WebGLProgram;
  private readonly renderProgram: WebGLProgram;
  private readonly simUniforms: SimUniforms;
  private readonly renderUniforms: RenderUniforms;
  // 章ごとの景色を描くプログラムとテクスチャ（無ければ景色なし）
  private readonly sceneProgram: WebGLProgram | null;
  private readonly sceneUniforms: SceneUniforms | null;
  private sceneTarget: SceneTarget | null = null;
  private useFloat: boolean;
  private readonly linearFilter: boolean;

  private targets: [SimTarget, SimTarget] | null = null;
  private readIndex = 0;
  private simWidth = 0;
  private simHeight = 0;
  private viewportWidth = 1;
  private viewportHeight = 1;

  // 毎フレームの配列確保を避ける固定バッファ
  private readonly dropBuffer = new Float32Array(MAX_DROPS_PER_STEP * 4);
  private readonly accentBuffer = new Float32Array(MAX_DROPS_PER_STEP);
  private readonly worldAccentsBuffer = new Float32Array(12);
  private readonly skyBuffer = new Float32Array(3);
  private appliedTheme: PuddleThemePalette | null = null;

  private constructor(
    gl: WebGL2RenderingContext,
    vao: WebGLVertexArrayObject,
    simProgram: WebGLProgram,
    renderProgram: WebGLProgram,
    sceneProgram: WebGLProgram | null,
    useFloat: boolean,
    linearFilter: boolean,
  ) {
    this.gl = gl;
    this.vao = vao;
    this.simProgram = simProgram;
    this.renderProgram = renderProgram;
    this.sceneProgram = sceneProgram;
    this.sceneUniforms = sceneProgram
      ? {
          scene: gl.getUniformLocation(sceneProgram, 'uScene'),
          timeSec: gl.getUniformLocation(sceneProgram, 'uTimeSec'),
          viewportSize: gl.getUniformLocation(sceneProgram, 'uViewportSize'),
          pixel: gl.getUniformLocation(sceneProgram, 'uPixel'),
        }
      : null;
    this.useFloat = useFloat;
    this.linearFilter = linearFilter;

    this.simUniforms = {
      stateTex: gl.getUniformLocation(simProgram, 'uStateTex'),
      simSize: gl.getUniformLocation(simProgram, 'uSimSize'),
      viewportSize: gl.getUniformLocation(simProgram, 'uViewportSize'),
      useFloat: gl.getUniformLocation(simProgram, 'uUseFloat'),
      waveSpeedSq: gl.getUniformLocation(simProgram, 'uWaveSpeedSq'),
      velDecay: gl.getUniformLocation(simProgram, 'uVelDecay'),
      heightDecay: gl.getUniformLocation(simProgram, 'uHeightDecay'),
      spongeEdge: gl.getUniformLocation(simProgram, 'uSpongeEdge'),
      dropCount: gl.getUniformLocation(simProgram, 'uDropCount'),
      drops: gl.getUniformLocation(simProgram, 'uDrops'),
      dropAccents: gl.getUniformLocation(simProgram, 'uDropAccents'),
    };

    this.renderUniforms = {
      stateTex: gl.getUniformLocation(renderProgram, 'uStateTex'),
      simSize: gl.getUniformLocation(renderProgram, 'uSimSize'),
      viewportSize: gl.getUniformLocation(renderProgram, 'uViewportSize'),
      useFloat: gl.getUniformLocation(renderProgram, 'uUseFloat'),
      timeSec: gl.getUniformLocation(renderProgram, 'uTimeSec'),
      scrollY: gl.getUniformLocation(renderProgram, 'uScrollY'),
      themeDark: gl.getUniformLocation(renderProgram, 'uThemeDark'),
      reduced: gl.getUniformLocation(renderProgram, 'uReduced'),
      substrateBase: gl.getUniformLocation(renderProgram, 'uSubstrateBase'),
      substrateAlt: gl.getUniformLocation(renderProgram, 'uSubstrateAlt'),
      groutOrGrain: gl.getUniformLocation(renderProgram, 'uGroutOrGrain'),
      skyZenith: gl.getUniformLocation(renderProgram, 'uSkyZenith'),
      skyHorizon: gl.getUniformLocation(renderProgram, 'uSkyHorizon'),
      lightsOn: gl.getUniformLocation(renderProgram, 'uLightsOn'),
      scene: gl.getUniformLocation(renderProgram, 'uScene'),
      sceneTex: gl.getUniformLocation(renderProgram, 'uSceneTex'),
      mark: gl.getUniformLocation(renderProgram, 'uMark'),
      rects: gl.getUniformLocation(renderProgram, 'uRects'),
      rectKinds: gl.getUniformLocation(renderProgram, 'uRectKind'),
      rectCount: gl.getUniformLocation(renderProgram, 'uRectCount'),
      footerEdge: gl.getUniformLocation(renderProgram, 'uFooterEdge'),
      specularColor: gl.getUniformLocation(renderProgram, 'uSpecularColor'),
      distantWarm: gl.getUniformLocation(renderProgram, 'uDistantWarm'),
      distantCool: gl.getUniformLocation(renderProgram, 'uDistantCool'),
      worldAccents: gl.getUniformLocation(renderProgram, 'uWorldAccents'),
      fresnelMin: gl.getUniformLocation(renderProgram, 'uFresnelMin'),
      fresnelMax: gl.getUniformLocation(renderProgram, 'uFresnelMax'),
      refractionDepth: gl.getUniformLocation(renderProgram, 'uRefractionDepth'),
      specularRoughness: gl.getUniformLocation(renderProgram, 'uSpecularRoughness'),
      normalScale: gl.getUniformLocation(renderProgram, 'uNormalScale'),
      worldReflAlpha: gl.getUniformLocation(renderProgram, 'uWorldReflAlpha'),
      revealRadius: gl.getUniformLocation(renderProgram, 'uRevealRadius'),
      revealOrigin: gl.getUniformLocation(renderProgram, 'uRevealOrigin'),
      impactFlash: gl.getUniformLocation(renderProgram, 'uImpactFlash'),
      revealOutside: gl.getUniformLocation(renderProgram, 'uRevealOutside'),
      moodWarm: gl.getUniformLocation(renderProgram, 'uMoodWarm'),
      moodCool: gl.getUniformLocation(renderProgram, 'uMoodCool'),
      moodAccent: gl.getUniformLocation(renderProgram, 'uMoodAccent'),
      wireStrength: gl.getUniformLocation(renderProgram, 'uWireStrength'),
      lanternGlow: gl.getUniformLocation(renderProgram, 'uLanternGlow'),
      neonGlow: gl.getUniformLocation(renderProgram, 'uNeonGlow'),
    };

    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
  }

  // WebGL2 コンテキストを初期化する．非対応またはシェーダー失敗時は null を返す
  static create(canvas: HTMLCanvasElement): PuddleWebGLEngine | null {
    const gl = canvas.getContext('webgl2', {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    if (!gl) return null;

    const vao = gl.createVertexArray();
    if (!vao) return null;

    const simProgram = linkProgram(gl, PUDDLE_VERTEX_SHADER, PUDDLE_SIM_FRAGMENT_SHADER);
    const renderProgram = linkProgram(gl, PUDDLE_VERTEX_SHADER, PUDDLE_RENDER_FRAGMENT_SHADER);
    if (!simProgram || !renderProgram) {
      if (simProgram) gl.deleteProgram(simProgram);
      if (renderProgram) gl.deleteProgram(renderProgram);
      gl.deleteVertexArray(vao);
      return null;
    }

    // RGBA16F レンダーターゲットが使えるか拡張を確認する
    const hasFloatFbo = Boolean(
      gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'),
    );
    // WebGL2 では HALF_FLOAT の線形補間は標準対応だが，念のため確認する
    const linearFilter = hasFloatFbo ? true : Boolean(gl.getExtension('OES_texture_float_linear') || true);

    // 章ごとの景色のプログラム．失敗しても水溜まりは描けるので，景色なしで続ける
    const sceneProgram = linkProgram(gl, PUDDLE_VERTEX_SHADER, PUDDLE_SCENE_FRAGMENT_SHADER);

    return new PuddleWebGLEngine(gl, vao, simProgram, renderProgram, sceneProgram, hasFloatFbo, linearFilter);
  }

  resize(
    canvasWidth: number,
    canvasHeight: number,
    simWidth: number,
    simHeight: number,
    cssWidth: number,
    cssHeight: number,
  ): boolean {
    const { gl } = this;
    this.viewportWidth = Math.max(1, cssWidth);
    this.viewportHeight = Math.max(1, cssHeight);

    if (gl.canvas.width !== canvasWidth || gl.canvas.height !== canvasHeight) {
      gl.canvas.width = canvasWidth;
      gl.canvas.height = canvasHeight;
    }

    this.resizeSceneTarget();

    if (this.targets && this.simWidth === simWidth && this.simHeight === simHeight) {
      return false;
    }

    this.destroyTargets();
    let targetA = createTarget(gl, simWidth, simHeight, this.useFloat, this.linearFilter);
    let targetB = createTarget(gl, simWidth, simHeight, this.useFloat, this.linearFilter);

    // まれに拡張ありでも FBO が通らないドライバがあるため RGBA8 に自動フォールバック
    if ((!targetA || !targetB) && this.useFloat) {
      if (targetA) this.deleteTarget(targetA);
      if (targetB) this.deleteTarget(targetB);
      this.useFloat = false;
      targetA = createTarget(gl, simWidth, simHeight, false, false);
      targetB = createTarget(gl, simWidth, simHeight, false, false);
    }

    if (!targetA || !targetB) {
      if (targetA) this.deleteTarget(targetA);
      if (targetB) this.deleteTarget(targetB);
      return false;
    }

    this.targets = [targetA, targetB];
    this.readIndex = 0;
    this.simWidth = simWidth;
    this.simHeight = simHeight;
    return true;
  }

  // 波の高さ場を 1 固定ステップ進める（雨粒・押下波紋も同時に注入する）
  stepSimulation(drops: readonly PuddleDrop[]): void {
    if (!this.targets) return;
    const { gl, simUniforms } = this;
    const readTarget = this.targets[this.readIndex];
    const writeTarget = this.targets[1 - this.readIndex];

    const count = Math.min(MAX_DROPS_PER_STEP, drops.length);
    for (let i = 0; i < count; i += 1) {
      const drop = drops[i];
      const base = i * 4;
      this.dropBuffer[base] = drop.u;
      this.dropBuffer[base + 1] = drop.v;
      this.dropBuffer[base + 2] = drop.radiusPx;
      this.dropBuffer[base + 3] = drop.strength;
      this.accentBuffer[i] = (drop.accentIndex + 0.1) / 4;
    }

    const velDecay = getRippleDecayFactor(PUDDLE_FIXED_STEP_SEC, PUDDLE_VELOCITY_DAMPING_PER_SEC);
    const heightDecay = getRippleDecayFactor(PUDDLE_FIXED_STEP_SEC, PUDDLE_HEIGHT_DAMPING_PER_SEC);

    gl.bindFramebuffer(gl.FRAMEBUFFER, writeTarget.framebuffer);
    gl.viewport(0, 0, this.simWidth, this.simHeight);
    gl.useProgram(this.simProgram);
    gl.bindVertexArray(this.vao);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, readTarget.texture);
    gl.uniform1i(simUniforms.stateTex, 0);
    gl.uniform2f(simUniforms.simSize, this.simWidth, this.simHeight);
    gl.uniform2f(simUniforms.viewportSize, this.viewportWidth, this.viewportHeight);
    gl.uniform1f(simUniforms.useFloat, this.useFloat ? 1 : 0);
    gl.uniform1f(simUniforms.waveSpeedSq, PUDDLE_WAVE_SPEED_SQ);
    gl.uniform1f(simUniforms.velDecay, velDecay);
    gl.uniform1f(simUniforms.heightDecay, heightDecay);
    gl.uniform1f(simUniforms.spongeEdge, PUDDLE_SPONGE_EDGE_RATIO);
    gl.uniform1i(simUniforms.dropCount, count);
    if (count > 0) {
      gl.uniform4fv(simUniforms.drops, this.dropBuffer);
      gl.uniform1fv(simUniforms.dropAccents, this.accentBuffer);
    }

    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.readIndex = 1 - this.readIndex;
  }

  // 初期表示や prefers-reduced-motion の静止 1 枚向けに，自然な波紋が既に広がった状態を組む
  seedAmbientRipples(compact: boolean): void {
    if (!this.targets) return;
    const staticDrops = createStaticPuddleDrops(compact);
    const dropSteps = staticDrops.map((item) => ({
      drop: item,
      atStep: Math.max(0, STATIC_WARMUP_STEPS - Math.round(item.ageSec * 24)),
    }));
    const empty: readonly PuddleDrop[] = [];
    for (let step = 0; step <= STATIC_WARMUP_STEPS; step += 1) {
      const due = dropSteps.filter((entry) => entry.atStep === step).map((entry) => entry.drop);
      this.stepSimulation(due.length > 0 ? due : empty);
    }
  }

  render(
    theme: PuddleThemePalette,
    timeSec: number,
    scrollY: number,
    reduced: boolean,
    extras?: PuddleRenderExtras,
  ): void {
    if (!this.targets) return;
    const { gl, renderUniforms } = this;
    const readTarget = this.targets[this.readIndex];

    const revealRadius = extras?.revealRadius ?? PUDDLE_FULL_REVEAL_RADIUS;
    const revealOriginU = extras?.revealOriginU ?? 0.5;
    const revealOriginV = extras?.revealOriginV ?? 0.5;
    const impactFlash = extras?.impactFlash ?? 0;
    const revealOutside = extras?.revealOutside === true;
    const mood = extras?.mood ?? (theme.name === 'dark' ? PUDDLE_ALLEY_MOODS.dark[0] : PUDDLE_ALLEY_MOODS.light[0]);

    const scene = extras?.scene;
    const sceneReady = this.renderScene(scene, timeSec);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
    if (revealRadius < 3.5 || revealOutside) {
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    gl.useProgram(this.renderProgram);
    gl.bindVertexArray(this.vao);

    if (this.appliedTheme !== theme) {
      this.appliedTheme = theme;
      gl.uniform1f(renderUniforms.themeDark, theme.name === 'dark' ? 1 : 0);
      gl.uniform3fv(renderUniforms.substrateBase, theme.substrateBase);
      gl.uniform3fv(renderUniforms.substrateAlt, theme.substrateAlt);
      gl.uniform3fv(renderUniforms.groutOrGrain, theme.groutOrGrain);
      gl.uniform3fv(renderUniforms.specularColor, theme.specularColor);
      gl.uniform3fv(renderUniforms.distantWarm, theme.distantWarmLight);
      gl.uniform3fv(renderUniforms.distantCool, theme.distantCoolLight);
      for (let i = 0; i < 4; i += 1) {
        const accent = theme.worldAccents[i];
        this.worldAccentsBuffer[i * 3] = accent[0];
        this.worldAccentsBuffer[i * 3 + 1] = accent[1];
        this.worldAccentsBuffer[i * 3 + 2] = accent[2];
      }
      gl.uniform3fv(renderUniforms.worldAccents, this.worldAccentsBuffer);
      gl.uniform1f(renderUniforms.fresnelMin, theme.fresnelMin);
      gl.uniform1f(renderUniforms.fresnelMax, theme.fresnelMax);
      gl.uniform1f(renderUniforms.refractionDepth, theme.refractionDepth);
      gl.uniform1f(renderUniforms.specularRoughness, theme.specularRoughness);
      gl.uniform1f(renderUniforms.normalScale, theme.normalScale);
      gl.uniform1f(renderUniforms.worldReflAlpha, theme.worldReflectionAlpha);
    }

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, readTarget.texture);
    gl.uniform1i(renderUniforms.stateTex, 0);
    gl.uniform2f(renderUniforms.simSize, this.simWidth, this.simHeight);
    gl.uniform2f(renderUniforms.viewportSize, this.viewportWidth, this.viewportHeight);
    gl.uniform1f(renderUniforms.useFloat, this.useFloat ? 1 : 0);
    gl.uniform1f(renderUniforms.timeSec, timeSec);
    gl.uniform1f(renderUniforms.scrollY, scrollY);
    gl.uniform1f(renderUniforms.reduced, reduced ? 1 : 0);
    gl.uniform1f(renderUniforms.revealRadius, revealRadius);
    gl.uniform2f(renderUniforms.revealOrigin, revealOriginU, revealOriginV);
    gl.uniform1f(renderUniforms.impactFlash, impactFlash);
    gl.uniform1f(renderUniforms.revealOutside, revealOutside ? 1 : 0);
    // 空の映り込みの色と路地の明かりは，時刻で毎フレーム変わる（テーマの色に時間帯の色味を掛ける）
    const tint = extras?.timeLook?.skyTint ?? NEUTRAL_SKY_TINT;
    this.skyBuffer[0] = theme.skyZenith[0] * tint[0];
    this.skyBuffer[1] = theme.skyZenith[1] * tint[1];
    this.skyBuffer[2] = theme.skyZenith[2] * tint[2];
    gl.uniform3fv(renderUniforms.skyZenith, this.skyBuffer);
    this.skyBuffer[0] = theme.skyHorizon[0] * tint[0];
    this.skyBuffer[1] = theme.skyHorizon[1] * tint[1];
    this.skyBuffer[2] = theme.skyHorizon[2] * tint[2];
    gl.uniform3fv(renderUniforms.skyHorizon, this.skyBuffer);
    gl.uniform1f(renderUniforms.lightsOn, extras?.timeLook?.lights ?? 1);
    // 章ごとの景色・路面の目印・文字と部品の矩形・フッターの水際（景色のテクスチャが無いときは景色を描かない）
    gl.uniform4f(renderUniforms.scene, sceneReady ? scene?.sceneA ?? -1 : -1, scene?.sceneB ?? 0, scene?.mix ?? 0, scene?.flow ?? 0);
    if (sceneReady && this.sceneTarget) {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.sceneTarget.texture);
      gl.uniform1i(renderUniforms.sceneTex, 1);
      gl.activeTexture(gl.TEXTURE0);
    }
    gl.uniform2f(renderUniforms.mark, scene?.markV ?? -1, scene?.markKind ?? 0);
    const rects = extras?.rects;
    const rectCount = rects ? Math.min(PUDDLE_MAX_RECTS, rects.count) : 0;
    if (rects && rectCount > 0) {
      gl.uniform4fv(renderUniforms.rects, rects.boxes, 0, PUDDLE_MAX_RECTS * 4);
      gl.uniform1fv(renderUniforms.rectKinds, rects.kinds, 0, PUDDLE_MAX_RECTS);
    }
    gl.uniform1i(renderUniforms.rectCount, rectCount);
    gl.uniform1f(renderUniforms.footerEdge, extras?.footerEdge ?? -1);
    gl.uniform3fv(renderUniforms.moodWarm, mood.warmLight);
    gl.uniform3fv(renderUniforms.moodCool, mood.coolLight);
    gl.uniform3fv(renderUniforms.moodAccent, mood.accentLight);
    gl.uniform1f(renderUniforms.wireStrength, mood.wireStrength);
    gl.uniform1f(renderUniforms.lanternGlow, mood.lanternGlow);
    gl.uniform1f(renderUniforms.neonGlow, mood.neonGlow);

    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // 景色のテクスチャの大きさを画面に合わせる（大きさが変わったときだけ作り直す）
  private resizeSceneTarget(): void {
    if (!this.sceneProgram) return;
    const width = Math.max(SCENE_TEXTURE_MIN_SIZE, Math.min(SCENE_TEXTURE_MAX_WIDTH, Math.round(this.viewportWidth * SCENE_TEXTURE_SCALE)));
    const height = Math.max(SCENE_TEXTURE_MIN_SIZE, Math.round((width * this.viewportHeight) / this.viewportWidth));
    if (this.sceneTarget && this.sceneTarget.width === width && this.sceneTarget.height === height) return;
    this.destroySceneTarget();
    this.sceneTarget = createSceneTarget(this.gl, width, height);
  }

  // 章ごとの景色をテクスチャへ描き，ぼかし用のミップマップを作る．描けたら true
  private renderScene(scene: PuddleSceneState | undefined, timeSec: number): boolean {
    const { gl, sceneProgram, sceneUniforms, sceneTarget } = this;
    if (!scene || scene.sceneA < 0 || !sceneProgram || !sceneUniforms || !sceneTarget) return false;
    gl.bindFramebuffer(gl.FRAMEBUFFER, sceneTarget.framebuffer);
    gl.viewport(0, 0, sceneTarget.width, sceneTarget.height);
    gl.useProgram(sceneProgram);
    gl.bindVertexArray(this.vao);
    gl.uniform4f(sceneUniforms.scene, scene.sceneA, scene.sceneB, scene.mix, scene.flow);
    gl.uniform1f(sceneUniforms.timeSec, timeSec);
    gl.uniform2f(sceneUniforms.viewportSize, this.viewportWidth, this.viewportHeight);
    gl.uniform1f(sceneUniforms.pixel, 1 / sceneTarget.height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindTexture(gl.TEXTURE_2D, sceneTarget.texture);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.bindTexture(gl.TEXTURE_2D, null);
    return true;
  }

  private destroySceneTarget(): void {
    if (!this.sceneTarget) return;
    this.gl.deleteFramebuffer(this.sceneTarget.framebuffer);
    this.gl.deleteTexture(this.sceneTarget.texture);
    this.sceneTarget = null;
  }

  private deleteTarget(target: SimTarget): void {
    this.gl.deleteFramebuffer(target.framebuffer);
    this.gl.deleteTexture(target.texture);
  }

  private destroyTargets(): void {
    if (!this.targets) return;
    this.deleteTarget(this.targets[0]);
    this.deleteTarget(this.targets[1]);
    this.targets = null;
  }

  dispose(): void {
    this.destroyTargets();
    this.destroySceneTarget();
    if (this.sceneProgram) this.gl.deleteProgram(this.sceneProgram);
    this.gl.deleteProgram(this.simProgram);
    this.gl.deleteProgram(this.renderProgram);
    this.gl.deleteVertexArray(this.vao);
  }
}

function rgbToCss(rgb: readonly [number, number, number], alpha: number = 1): string {
  const r = Math.round(rgb[0] * 255);
  const g = Math.round(rgb[1] * 255);
  const b = Math.round(rgb[2] * 255);
  return `rgb(${r} ${g} ${b} / ${alpha})`;
}

// WebGL2 非対応のときに描く，止まった 1 枚の Canvas 2D 水溜まり
export function drawPuddleFallback2D(
  canvas: HTMLCanvasElement,
  cssWidth: number,
  cssHeight: number,
  dpr: number,
  isDark: boolean,
  compact: boolean,
): void {
  const context = canvas.getContext('2d');
  if (!context || cssWidth <= 0 || cssHeight <= 0) return;

  canvas.width = Math.max(1, Math.round(cssWidth * dpr));
  canvas.height = Math.max(1, Math.round(cssHeight * dpr));
  context.setTransform(dpr, 0, 0, dpr, 0, 0);

  const theme = getPuddleTheme(isDark);

  // 空の映り込みと底面のグラデーション（ライト＝ペールシルバーの連続濡れ路面，ダーク＝夜の濡れアスファルト）
  const baseGrad = context.createLinearGradient(0, 0, 0, cssHeight);
  baseGrad.addColorStop(0, rgbToCss(theme.skyHorizon, 1));
  baseGrad.addColorStop(0.45, rgbToCss(theme.skyZenith, 1));
  baseGrad.addColorStop(1, rgbToCss(theme.substrateBase, 1));
  context.fillStyle = baseGrad;
  context.fillRect(0, 0, cssWidth, cssHeight);

  // 遠くの光の柔らかいボケ（ライト・ダークとも同じ配置で縦長のにじみ光を表現）
  const lights: Array<{ x: number; y: number; r: number; color: readonly [number, number, number] }> = [
    { x: cssWidth * 0.24, y: cssHeight * 0.24, r: 160, color: theme.distantWarmLight },
    { x: cssWidth * 0.78, y: cssHeight * 0.30, r: 190, color: theme.distantCoolLight },
    { x: cssWidth * 0.52, y: cssHeight * 0.18, r: 210, color: theme.worldAccents[2] },
  ];
  const glowAlpha = isDark ? 0.24 : 0.20;
  for (const light of lights) {
    const glow = context.createRadialGradient(light.x, light.y, 0, light.x, light.y, light.r);
    glow.addColorStop(0, rgbToCss(light.color, glowAlpha));
    glow.addColorStop(1, rgbToCss(light.color, 0));
    context.fillStyle = glow;
    context.fillRect(light.x - light.r, light.y - light.r, light.r * 2, light.r * 2);
  }

  // 静止した同心円の波紋（ライト時は淡い水色の屈折影と白い照り返しの対で水を表す）
  const drops = createStaticPuddleDrops(compact);
  const scale = Math.min(cssWidth, cssHeight);
  for (const drop of drops) {
    const cx = drop.u * cssWidth;
    const cy = (1 - drop.v) * cssHeight;
    for (let ring = 0; ring < 3; ring += 1) {
      const distNorm = drop.ageSec * 0.16 + ring * 0.038;
      const amp = Math.abs(evaluateRippleHeight(distNorm, drop.ageSec, drop.strength));
      if (amp < 0.02) continue;
      const radius = distNorm * scale;
      if (!isDark) {
        context.beginPath();
        context.arc(cx, cy + 2, radius, 0, Math.PI * 2);
        context.strokeStyle = rgbToCss(theme.groutOrGrain, Math.min(0.42, amp * 0.62));
        context.lineWidth = ring === 0 ? 2 : 1.2;
        context.stroke();
      }
      context.beginPath();
      context.arc(cx, cy, radius, 0, Math.PI * 2);
      context.strokeStyle = rgbToCss(theme.specularColor, Math.min(isDark ? 0.45 : 0.72, amp * 0.78));
      context.lineWidth = ring === 0 ? 1.5 : 1;
      context.stroke();
    }
  }
}
