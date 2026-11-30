// 水溜まり背景の描画エンジン（素の WebGL2．依存ライブラリなし）．
// ping-pong FBO で GPU 上に波の高さ場を保持し，1 パスで水面・屈折・映り込みを合成する．
// WebGL2 非対応端末向けには，静止した 1 枚を描く Canvas 2D フォールバック（drawPuddleFallback2D）を提供する．

import {
  PUDDLE_ALLEY_MOODS,
  PUDDLE_COMPACT_BREAKPOINT_PX,
  PUDDLE_FIXED_STEP_SEC,
  PUDDLE_FULL_REVEAL_RADIUS,
  PUDDLE_HEIGHT_DAMPING_PER_SEC,
  PUDDLE_SKY_COMPACT_HEIGHT,
  PUDDLE_SKY_COMPACT_MIN_INTERVAL_SEC,
  PUDDLE_SKY_COMPACT_WIDTH,
  PUDDLE_SKY_DESKTOP_HEIGHT,
  PUDDLE_SKY_DESKTOP_MIN_INTERVAL_SEC,
  PUDDLE_SKY_DESKTOP_WIDTH,
  PUDDLE_SKY_SCROLL_FORCE_PX,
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
} from '../../../lib/animations/puddle';
import {
  PUDDLE_LIGHT_SKY_FRAGMENT_SHADER,
  PUDDLE_RENDER_FRAGMENT_SHADER,
  PUDDLE_SIM_FRAGMENT_SHADER,
  PUDDLE_VERTEX_SHADER,
} from './puddleShaders';

const MAX_DROPS_PER_STEP = 4;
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

interface SkyUniforms {
  timeSec: WebGLUniformLocation | null;
  scrollY: WebGLUniformLocation | null;
  reduced: WebGLUniformLocation | null;
  skyZenith: WebGLUniformLocation | null;
  skyHorizon: WebGLUniformLocation | null;
  lanternGlow: WebGLUniformLocation | null;
  neonGlow: WebGLUniformLocation | null;
}

interface RenderUniforms {
  stateTex: WebGLUniformLocation | null;
  skyTex: WebGLUniformLocation | null;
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
  moodWarm: WebGLUniformLocation | null;
  moodCool: WebGLUniformLocation | null;
  moodAccent: WebGLUniformLocation | null;
  wireStrength: WebGLUniformLocation | null;
  lanternGlow: WebGLUniformLocation | null;
  neonGlow: WebGLUniformLocation | null;
}

export interface PuddleRenderExtras {
  revealRadius?: number;
  revealOriginU?: number;
  revealOriginV?: number;
  impactFlash?: number;
  mood?: PuddleAlleyMood;
}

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

// ライトモード専用の立体雲・空ドーム FBO（RGBA8＋線形補間．どの WebGL2 環境でも拡張不要で安定動作）
function createSkyTarget(
  gl: WebGL2RenderingContext,
  width: number,
  height: number,
): SimTarget | null {
  const texture = gl.createTexture();
  const framebuffer = gl.createFramebuffer();
  if (!texture || !framebuffer) {
    if (texture) gl.deleteTexture(texture);
    if (framebuffer) gl.deleteFramebuffer(framebuffer);
    return null;
  }
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);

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
  return { texture, framebuffer };
}

export class PuddleWebGLEngine {
  private readonly gl: WebGL2RenderingContext;
  private readonly vao: WebGLVertexArrayObject;
  private readonly simProgram: WebGLProgram;
  private readonly skyProgram: WebGLProgram;
  private readonly renderProgram: WebGLProgram;
  private readonly simUniforms: SimUniforms;
  private readonly skyUniforms: SkyUniforms;
  private readonly renderUniforms: RenderUniforms;
  private useFloat: boolean;
  private readonly linearFilter: boolean;

  private targets: [SimTarget, SimTarget] | null = null;
  private skyTarget: SimTarget | null = null;
  private skyWidth = 0;
  private skyHeight = 0;
  private skyDirty = true;
  private lastSkyTimeSec = -1;
  private lastSkyScrollY = -1;
  private lastSkyReduced = false;
  private lastSkyLantern = -1;
  private lastSkyNeon = -1;
  private readIndex = 0;
  private simWidth = 0;
  private simHeight = 0;
  private viewportWidth = 1;
  private viewportHeight = 1;

  // 毎フレームの配列確保を避ける固定バッファ
  private readonly dropBuffer = new Float32Array(MAX_DROPS_PER_STEP * 4);
  private readonly accentBuffer = new Float32Array(MAX_DROPS_PER_STEP);
  private readonly worldAccentsBuffer = new Float32Array(12);
  private appliedTheme: PuddleThemePalette | null = null;

  private constructor(
    gl: WebGL2RenderingContext,
    vao: WebGLVertexArrayObject,
    simProgram: WebGLProgram,
    skyProgram: WebGLProgram,
    renderProgram: WebGLProgram,
    useFloat: boolean,
    linearFilter: boolean,
  ) {
    this.gl = gl;
    this.vao = vao;
    this.simProgram = simProgram;
    this.skyProgram = skyProgram;
    this.renderProgram = renderProgram;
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

    this.skyUniforms = {
      timeSec: gl.getUniformLocation(skyProgram, 'uTimeSec'),
      scrollY: gl.getUniformLocation(skyProgram, 'uScrollY'),
      reduced: gl.getUniformLocation(skyProgram, 'uReduced'),
      skyZenith: gl.getUniformLocation(skyProgram, 'uSkyZenith'),
      skyHorizon: gl.getUniformLocation(skyProgram, 'uSkyHorizon'),
      lanternGlow: gl.getUniformLocation(skyProgram, 'uLanternGlow'),
      neonGlow: gl.getUniformLocation(skyProgram, 'uNeonGlow'),
    };

    this.renderUniforms = {
      stateTex: gl.getUniformLocation(renderProgram, 'uStateTex'),
      skyTex: gl.getUniformLocation(renderProgram, 'uSkyTex'),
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
    const skyProgram = linkProgram(gl, PUDDLE_VERTEX_SHADER, PUDDLE_LIGHT_SKY_FRAGMENT_SHADER);
    const renderProgram = linkProgram(gl, PUDDLE_VERTEX_SHADER, PUDDLE_RENDER_FRAGMENT_SHADER);
    if (!simProgram || !skyProgram || !renderProgram) {
      if (simProgram) gl.deleteProgram(simProgram);
      if (skyProgram) gl.deleteProgram(skyProgram);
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

    return new PuddleWebGLEngine(gl, vao, simProgram, skyProgram, renderProgram, hasFloatFbo, linearFilter);
  }

  private ensureSkyTarget(): void {
    const compact = this.viewportWidth < PUDDLE_COMPACT_BREAKPOINT_PX;
    const nextWidth = compact ? PUDDLE_SKY_COMPACT_WIDTH : PUDDLE_SKY_DESKTOP_WIDTH;
    const nextHeight = compact ? PUDDLE_SKY_COMPACT_HEIGHT : PUDDLE_SKY_DESKTOP_HEIGHT;
    if (this.skyTarget && this.skyWidth === nextWidth && this.skyHeight === nextHeight) {
      return;
    }
    if (this.skyTarget) {
      this.deleteTarget(this.skyTarget);
      this.skyTarget = null;
    }
    this.skyTarget = createSkyTarget(this.gl, nextWidth, nextHeight);
    if (this.skyTarget) {
      this.skyWidth = nextWidth;
      this.skyHeight = nextHeight;
      this.skyDirty = true;
    }
  }

  private updateLightSkyDome(
    theme: PuddleThemePalette,
    timeSec: number,
    scrollY: number,
    reduced: boolean,
    mood: PuddleAlleyMood,
  ): void {
    this.ensureSkyTarget();
    if (!this.skyTarget) return;

    const compact = this.viewportWidth < PUDDLE_COMPACT_BREAKPOINT_PX;
    const minInterval = compact ? PUDDLE_SKY_COMPACT_MIN_INTERVAL_SEC : PUDDLE_SKY_DESKTOP_MIN_INTERVAL_SEC;
    const elapsedSinceSky = this.lastSkyTimeSec < 0 ? Number.POSITIVE_INFINITY : Math.abs(timeSec - this.lastSkyTimeSec);
    const scrollDelta = this.lastSkyScrollY < 0 ? Number.POSITIVE_INFINITY : Math.abs(scrollY - this.lastSkyScrollY);
    const moodChanged =
      Math.abs(mood.lanternGlow - this.lastSkyLantern) > 0.015 ||
      Math.abs(mood.neonGlow - this.lastSkyNeon) > 0.015;
    const needsRefresh =
      this.skyDirty ||
      reduced !== this.lastSkyReduced ||
      moodChanged ||
      scrollDelta >= PUDDLE_SKY_SCROLL_FORCE_PX ||
      (!reduced && elapsedSinceSky >= minInterval);

    if (!needsRefresh) return;

    const { gl, skyUniforms } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.skyTarget.framebuffer);
    gl.viewport(0, 0, this.skyWidth, this.skyHeight);
    gl.useProgram(this.skyProgram);
    gl.bindVertexArray(this.vao);

    gl.uniform1f(skyUniforms.timeSec, timeSec);
    gl.uniform1f(skyUniforms.scrollY, scrollY);
    gl.uniform1f(skyUniforms.reduced, reduced ? 1 : 0);
    gl.uniform3fv(skyUniforms.skyZenith, theme.skyZenith);
    gl.uniform3fv(skyUniforms.skyHorizon, theme.skyHorizon);
    gl.uniform1f(skyUniforms.lanternGlow, mood.lanternGlow);
    gl.uniform1f(skyUniforms.neonGlow, mood.neonGlow);

    gl.drawArrays(gl.TRIANGLES, 0, 3);

    this.skyDirty = false;
    this.lastSkyTimeSec = timeSec;
    this.lastSkyScrollY = scrollY;
    this.lastSkyReduced = reduced;
    this.lastSkyLantern = mood.lanternGlow;
    this.lastSkyNeon = mood.neonGlow;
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

    this.ensureSkyTarget();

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
    const mood = extras?.mood ?? (theme.name === 'dark' ? PUDDLE_ALLEY_MOODS.dark[0] : PUDDLE_ALLEY_MOODS.light[0]);

    // ライトモード時のみ前段パスで物理ベースの立体雲＆青空ドームをオフスクリーン FBO へ更新する（ダークは無改変・負荷ゼロ）
    if (theme.name === 'light') {
      if (this.appliedTheme !== theme) {
        this.skyDirty = true;
      }
      this.updateLightSkyDome(theme, timeSec, scrollY, reduced, mood);
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
    if (revealRadius < 3.5) {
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
      gl.uniform3fv(renderUniforms.skyZenith, theme.skyZenith);
      gl.uniform3fv(renderUniforms.skyHorizon, theme.skyHorizon);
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
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.skyTarget ? this.skyTarget.texture : readTarget.texture);
    gl.uniform1i(renderUniforms.skyTex, 1);
    gl.uniform2f(renderUniforms.simSize, this.simWidth, this.simHeight);
    gl.uniform2f(renderUniforms.viewportSize, this.viewportWidth, this.viewportHeight);
    gl.uniform1f(renderUniforms.useFloat, this.useFloat ? 1 : 0);
    gl.uniform1f(renderUniforms.timeSec, timeSec);
    gl.uniform1f(renderUniforms.scrollY, scrollY);
    gl.uniform1f(renderUniforms.reduced, reduced ? 1 : 0);
    gl.uniform1f(renderUniforms.revealRadius, revealRadius);
    gl.uniform2f(renderUniforms.revealOrigin, revealOriginU, revealOriginV);
    gl.uniform1f(renderUniforms.impactFlash, impactFlash);
    gl.uniform3fv(renderUniforms.moodWarm, mood.warmLight);
    gl.uniform3fv(renderUniforms.moodCool, mood.coolLight);
    gl.uniform3fv(renderUniforms.moodAccent, mood.accentLight);
    gl.uniform1f(renderUniforms.wireStrength, mood.wireStrength);
    gl.uniform1f(renderUniforms.lanternGlow, mood.lanternGlow);
    gl.uniform1f(renderUniforms.neonGlow, mood.neonGlow);

    gl.drawArrays(gl.TRIANGLES, 0, 3);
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
    if (this.skyTarget) {
      this.deleteTarget(this.skyTarget);
      this.skyTarget = null;
    }
    this.gl.deleteProgram(this.simProgram);
    this.gl.deleteProgram(this.skyProgram);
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

  // 空の映り込みと底面のグラデーション（ライト＝滑らかな白石床＋青空鏡面プール，ダーク＝夜の濡れアスファルト）
  const baseGrad = context.createLinearGradient(0, 0, 0, cssHeight);
  if (!isDark) {
    baseGrad.addColorStop(0, rgbToCss(theme.substrateAlt, 1));
    baseGrad.addColorStop(1, rgbToCss(theme.substrateBase, 1));
    context.fillStyle = baseGrad;
    context.fillRect(0, 0, cssWidth, cssHeight);

    // 馬踏み敷きの大判ライムストーン目地（260×130px 相当）を 2D フォールバックにも控えめに添える
    const slabW = 260;
    const slabH = 130;
    context.save();
    context.strokeStyle = rgbToCss(theme.groutOrGrain, 0.35);
    context.lineWidth = 1.5;
    for (let row = 0; row * slabH <= cssHeight + slabH; row += 1) {
      const y = row * slabH;
      context.beginPath();
      context.moveTo(0, y);
      context.lineTo(cssWidth, y);
      context.stroke();
      const offsetX = row % 2 === 0 ? 0 : slabW * 0.5;
      for (let x = offsetX; x <= cssWidth + slabW; x += slabW) {
        context.beginPath();
        context.moveTo(x, y);
        context.lineTo(x, y + slabH);
        context.stroke();
      }
    }
    context.restore();

    // 敷石の上に澄んだ青空と立体雲を映す有機的な水溜まりプールを描く
    const pools = [
      { x: cssWidth * 0.24, y: cssHeight * 0.36, rx: cssWidth * 0.34, ry: cssHeight * 0.28 },
      { x: cssWidth * 0.76, y: cssHeight * 0.58, rx: cssWidth * 0.38, ry: cssHeight * 0.32 },
    ];
    for (const pool of pools) {
      context.save();
      context.beginPath();
      context.ellipse(pool.x, pool.y, pool.rx, pool.ry, -0.18, 0, Math.PI * 2);
      const poolGrad = context.createLinearGradient(pool.x, pool.y - pool.ry, pool.x, pool.y + pool.ry);
      poolGrad.addColorStop(0, rgbToCss(theme.skyHorizon, 0.94));
      poolGrad.addColorStop(0.55, rgbToCss(theme.skyZenith, 0.72));
      poolGrad.addColorStop(1, rgbToCss(theme.skyHorizon, 0.86));
      context.fillStyle = poolGrad;
      context.fill();
      // 水溜まりの内側にだけ立体積雲の柔らかな映り込みを重ねる
      context.clip();
      const cloudPuffs = [
        { dx: -0.22, dy: -0.06, r: 0.34, shadow: true },
        { dx: -0.14, dy: -0.14, r: 0.28, shadow: false },
        { dx: 0.16, dy: 0.08, r: 0.32, shadow: true },
        { dx: 0.22, dy: 0.01, r: 0.25, shadow: false },
      ];
      for (const puff of cloudPuffs) {
        const px = pool.x + puff.dx * pool.rx;
        const py = pool.y + puff.dy * pool.ry;
        const pr = puff.r * Math.min(pool.rx, pool.ry);
        const puffGrad = context.createRadialGradient(px, py - pr * 0.25, pr * 0.1, px, py, pr);
        if (puff.shadow) {
          puffGrad.addColorStop(0, 'rgb(168 192 224 / 0.45)');
          puffGrad.addColorStop(1, 'rgb(168 192 224 / 0)');
        } else {
          puffGrad.addColorStop(0, 'rgb(255 255 255 / 0.85)');
          puffGrad.addColorStop(1, 'rgb(255 255 255 / 0)');
        }
        context.fillStyle = puffGrad;
        context.fillRect(px - pr, py - pr, pr * 2, pr * 2);
      }
      context.strokeStyle = rgbToCss(theme.groutOrGrain, 0.45);
      context.lineWidth = 1.5;
      context.stroke();
      context.restore();
    }
  } else {
    baseGrad.addColorStop(0, rgbToCss(theme.skyHorizon, 1));
    baseGrad.addColorStop(0.45, rgbToCss(theme.skyZenith, 1));
    baseGrad.addColorStop(1, rgbToCss(theme.substrateBase, 1));
    context.fillStyle = baseGrad;
    context.fillRect(0, 0, cssWidth, cssHeight);
  }

  // 遠くの光の柔らかいボケ（ライト・ダークとも同じ配置で映り込みを表現）
  const lights: Array<{ x: number; y: number; r: number; color: readonly [number, number, number] }> = [
    { x: cssWidth * 0.24, y: cssHeight * 0.24, r: 160, color: theme.distantWarmLight },
    { x: cssWidth * 0.78, y: cssHeight * 0.30, r: 190, color: theme.distantCoolLight },
    { x: cssWidth * 0.52, y: cssHeight * 0.18, r: 210, color: theme.worldAccents[2] },
  ];
  const glowAlpha = isDark ? 0.24 : 0.14;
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
