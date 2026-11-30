// 前面レイヤー：obsidian-prism 風 62 文字 ASCII マトリックス WebGL2 描画エンジン．
// 透明背景（premultipliedAlpha: true）で背面の地平線オーロラと重なり，
// 1:1 物理解像度でセル格子・雲ドリフト・10.5s 呼吸・3 ネビュラ・円形オーラ・3 帯プリズムを描画する．

import {
  ASCII_BREATH_PERIOD_SEC,
  ASCII_BREATH_SCALE,
  ASCII_CELL_HEIGHT_PX,
  ASCII_CELL_WIDTH_PX,
  ASCII_CLOUD_DRIFT,
  ASCII_CLOUD_SCALE,
  ASCII_FONT_SIZE_PX,
  ASCII_GLYPHS,
  ASCII_GLYPH_COUNT,
  computeNebulaLobes,
  getAsciiAccentColors,
  getAsciiTheme,
  hexToRgb01,
  packGlyphCellsRGBA,
  type AsciiAccentId,
  type AsciiIdleMode,
  type AsciiThemeId,
  type CalmRect,
  type WaveField,
} from '../../../lib/animations/asciiRipple';

const VERTEX_SHADER_SOURCE = `#version 300 es
void main() {
  vec2 corner = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER_SOURCE = `#version 300 es
precision mediump float;

uniform sampler2D uCells;
uniform sampler2D uAtlas;
uniform highp vec2 uSize;
uniform vec2 uGrid;
uniform highp vec2 uCellPixels;
uniform highp vec2 uAtlasCell;
uniform float uGlyphCount;
uniform vec3 uInk;
uniform vec3 uWave;
uniform highp vec4 uAura; // x, y, radius, strength (物理解像度)
uniform vec4 uOptics;    // auraTint, prismTint, prismCap, prismStrength
uniform float uAuraLift;
uniform float uAuraPhase;
uniform float uLightMode;
uniform float uWakeOnly;
uniform float uWakeAuraAlpha;
uniform highp vec4 uNeb0;
uniform highp vec4 uNeb1;
uniform highp vec4 uNeb2;
uniform vec4 uNebOpt;    // hue0, hue1, hue2, tintWeight
uniform float uNebulaLift;
uniform vec3 uColors[4];
uniform highp vec4 uIdleParams;  // cloudDriftPx, breathSin, breathCos, 1
uniform highp vec4 uIdleMetrics; // cellWidthCss, cellHeightCss, 1/cloudScale, 1/breathScale
out vec4 color;

vec3 spectrum(float t) {
  float f = fract(t) * 4.0;
  vec3 a = mix(uColors[0], uColors[1], clamp(f, 0.0, 1.0));
  vec3 b = mix(a, uColors[2], clamp(f - 1.0, 0.0, 1.0));
  vec3 c = mix(b, uColors[3], clamp(f - 2.0, 0.0, 1.0));
  return mix(c, uColors[0], clamp(f - 3.0, 0.0, 1.0));
}

float fastAtan2Turns(vec2 v) {
  float ax = abs(v.x), ay = abs(v.y);
  float mn = min(ax, ay), mx = max(ax, ay) + 1e-6;
  float a = mn / mx;
  float s = a * a;
  float r = ((-0.04649647 * s + 0.15931422) * s - 0.32762276) * s * a + a;
  if (ay > ax) r = 1.5707963 - r;
  if (v.x < 0.0) r = 3.1415927 - r;
  if (v.y < 0.0) r = -r;
  return r * 0.15915494;
}

float hash2Gpu(highp vec2 p) {
  highp vec2 q = fract(p * vec2(0.1031, 0.1030));
  q += dot(q, q.yx + 33.33);
  return fract((q.x + q.y) * q.x);
}

float vNoiseGpu(highp vec2 p) {
  highp vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash2Gpu(i), hash2Gpu(i + vec2(1.0, 0.0)), u.x),
    mix(hash2Gpu(i + vec2(0.0, 1.0)), hash2Gpu(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fNoiseGpu(highp vec2 p) {
  return (vNoiseGpu(p) * 4.0 + vNoiseGpu(p * 2.1 + vec2(7.0, 3.0)) * 2.0 + vNoiseGpu(p * 4.3 + vec2(13.0, 11.0))) * (1.0 / 7.0);
}

void main() {
  highp vec2 position = vec2(gl_FragCoord.x, uSize.y - gl_FragCoord.y);
  highp vec2 cell = min(floor(position / uCellPixels), uGrid - 1.0);
  vec4 data = texelFetch(uCells, ivec2(cell), 0);

  // カーソル円形オーラの重みを先に計算（Wake Only でもオーラ下の文字を浮かべるため）
  float wAura = 0.0;
  vec3 auraRgb = uColors[0];
  if (uAura.w > 0.001) {
    vec2 rel = position - uAura.xy;
    float ar = max(1.0, uAura.z);
    if (abs(rel.x) < ar && abs(rel.y) < ar) {
      float d2 = dot(rel, rel);
      if (d2 < ar * ar) {
        float invD = inversesqrt(max(d2, 1e-6));
        float rNorm = (d2 * invD) / ar;
        float u = 1.0 - rNorm;
        float s = u * u * (3.0 - 2.0 * u);
        wAura = s * (0.35 + 0.65 * s);
        float ang = fastAtan2Turns(rel) + 0.5;
        auraRgb = spectrum(ang - rNorm * 0.45 + uAuraPhase);
      }
    }
  }

  float alpha = data.g;
  if (uWakeOnly > 0.5 && data.b <= 0.001) {
    alpha = uWakeAuraAlpha * wAura * uAura.w;
  }
  if (alpha <= 0.001) {
    color = vec4(0.0);
    return;
  }

  highp vec2 local = position - cell * uCellPixels;
  float glyph = floor(data.r * 255.0 + 0.5);
  highp vec2 inAtlas = vec2(
    glyph * uAtlasCell.x + local.x * (uAtlasCell.x / uCellPixels.x),
    local.y * (uAtlasCell.y / uCellPixels.y)
  );
  float coverage = texture(uAtlas, inAtlas / vec2(uGlyphCount * uAtlasCell.x, uAtlasCell.y)).a;
  if (coverage <= 0.002) {
    color = vec4(0.0);
    return;
  }

  vec3 rgb = mix(uInk, uWave, data.b);

  // 待機時（または波紋がないセル）に GPU 側で雲ドリフトと 10.5s 空間呼吸を掛ける
  if (uWakeOnly < 0.5 && data.b <= 0.001) {
    highp vec2 cssPos = (cell + 0.5) * uIdleMetrics.xy;
    float cNoise = fNoiseGpu(vec2((cssPos.x + uIdleParams.x) * uIdleMetrics.z, cssPos.y * uIdleMetrics.z));
    float cCloud = 0.22 + 0.78 * smoothstep(0.595, 0.795, cNoise);
    float bPhase = fNoiseGpu(cssPos * uIdleMetrics.w + vec2(53.0, 71.0)) * 10.681415;
    float breath = 1.0 - 0.12 * (1.0 + uIdleParams.y * cos(bPhase) + uIdleParams.z * sin(bPhase));
    alpha *= cCloud * breath;
    if (alpha < 0.008) {
      color = vec4(0.0);
      return;
    }
  }

  // パックされた 3 帯プリズム（強度 3bit + 色相 5bit）
  float packed = floor(data.a * 255.0 + 0.5);
  float level = floor(packed / 32.0);
  float prismAmt = level / 7.0;
  float hue = (packed - level * 32.0) / 32.0;

  // 3 つの浮遊ネビュラ（Wake Only 時は抑える）
  float wNeb = 0.0;
  vec3 nebAcc = vec3(0.0);
  if (uWakeOnly < 0.5) {
    for (int i = 0; i < 3; i++) {
      vec4 nb = i == 0 ? uNeb0 : (i == 1 ? uNeb1 : uNeb2);
      float nh = i == 0 ? uNebOpt.x : (i == 1 ? uNebOpt.y : uNebOpt.z);
      if (nb.w > 0.001) {
        vec2 nr = position - nb.xy;
        float rad = max(1.0, nb.z);
        if (abs(nr.x) < rad && abs(nr.y) < rad) {
          float nd2 = dot(nr, nr);
          if (nd2 < rad * rad) {
            float invNd = inversesqrt(max(nd2, 1e-6));
            float rn = (nd2 * invNd) / rad;
            float u = 1.0 - rn;
            float s = u * u * (3.0 - 2.0 * u);
            float wi = s * (0.30 + 0.70 * s) * nb.w;
            float nang = fastAtan2Turns(nr);
            wNeb += wi;
            nebAcc += spectrum(nh + nang * 0.22 - rn * 0.26) * wi;
          }
        }
      }
    }
  }

  vec3 nebRgb = wNeb > 0.0001 ? nebAcc / wNeb : uColors[0];
  float wNebC = min(1.0, wNeb);
  float nebT = wNebC * uNebOpt.w;
  float auraT = wAura * uOptics.x * uAura.w;
  float prismT = prismAmt * uOptics.y * uOptics.w * (0.88 + 0.12 * wAura);
  float total = auraT + prismT + nebT;

  if (uLightMode > 0.5) {
    alpha = min(0.88, alpha * (1.0 + (uAuraLift + 0.72) * wAura * uAura.w + prismT * 0.62 + uNebulaLift * 0.66 * wNebC));
  } else if (wAura > 0.0 || wNebC > 0.0) {
    alpha = min(1.0, alpha * (1.0 + uAuraLift * wAura * uAura.w + uNebulaLift * wNebC));
  }

  if (total > 0.0001) {
    float capped = min(uOptics.z, total);
    float mixAmt = mix(capped, min(0.96, capped * 1.36), uLightMode);
    vec3 tintRgb = (auraRgb * auraT + spectrum(hue) * prismT + nebRgb * nebT) / total;
    rgb = mix(rgb, tintRgb, mixAmt);
  }

  float a = alpha * coverage;
  color = vec4(rgb * a, a);
}
`;

export interface AsciiPrismRenderParams {
  timeSec: number;
  themeId: AsciiThemeId;
  accentId: AsciiAccentId;
  idleMode: AsciiIdleMode;
  calmEnabled: boolean;
  calmRects: readonly CalmRect[];
  baseOpacityScale: number;
  auraRadiusPx: number;
  auraOpacity: number;
  pointerX: number;
  pointerY: number;
  waveStrength: number;
  changeRate: number;
  waveField: WaveField;
}

export interface AsciiPrismEngine {
  resize: (cols: number, rows: number, dpr: number) => void;
  render: (params: AsciiPrismRenderParams) => void;
  destroy: () => void;
}

function compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.warn('ASCII Prism shader compile error:', gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function createProgram(gl: WebGL2RenderingContext): WebGLProgram | null {
  const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SOURCE);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SOURCE);
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }
  const program = gl.createProgram();
  if (!program) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn('ASCII Prism program link error:', gl.getProgramInfoLog(program));
    gl.deleteProgram(program);
    return null;
  }
  return program;
}

export function createAsciiPrismEngine(canvas: HTMLCanvasElement): AsciiPrismEngine | null {
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    preserveDrawingBuffer: false,
  });
  if (!gl) return null;

  const program = createProgram(gl);
  if (!program) return null;

  const vao = gl.createVertexArray();
  const cellTex = gl.createTexture();
  const atlasTex = gl.createTexture();
  const atlasCanvas = document.createElement('canvas');
  const atlasCtx = atlasCanvas.getContext('2d');
  if (!vao || !cellTex || !atlasTex || !atlasCtx) {
    if (vao) gl.deleteVertexArray(vao);
    if (cellTex) gl.deleteTexture(cellTex);
    if (atlasTex) gl.deleteTexture(atlasTex);
    gl.deleteProgram(program);
    return null;
  }

  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, cellTex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, atlasTex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  const uniforms = {
    uCells: gl.getUniformLocation(program, 'uCells'),
    uAtlas: gl.getUniformLocation(program, 'uAtlas'),
    uSize: gl.getUniformLocation(program, 'uSize'),
    uGrid: gl.getUniformLocation(program, 'uGrid'),
    uCellPixels: gl.getUniformLocation(program, 'uCellPixels'),
    uAtlasCell: gl.getUniformLocation(program, 'uAtlasCell'),
    uGlyphCount: gl.getUniformLocation(program, 'uGlyphCount'),
    uInk: gl.getUniformLocation(program, 'uInk'),
    uWave: gl.getUniformLocation(program, 'uWave'),
    uAura: gl.getUniformLocation(program, 'uAura'),
    uOptics: gl.getUniformLocation(program, 'uOptics'),
    uAuraLift: gl.getUniformLocation(program, 'uAuraLift'),
    uAuraPhase: gl.getUniformLocation(program, 'uAuraPhase'),
    uLightMode: gl.getUniformLocation(program, 'uLightMode'),
    uWakeOnly: gl.getUniformLocation(program, 'uWakeOnly'),
    uWakeAuraAlpha: gl.getUniformLocation(program, 'uWakeAuraAlpha'),
    uNeb0: gl.getUniformLocation(program, 'uNeb0'),
    uNeb1: gl.getUniformLocation(program, 'uNeb1'),
    uNeb2: gl.getUniformLocation(program, 'uNeb2'),
    uNebOpt: gl.getUniformLocation(program, 'uNebOpt'),
    uNebulaLift: gl.getUniformLocation(program, 'uNebulaLift'),
    uColors: gl.getUniformLocation(program, 'uColors'),
    uIdleParams: gl.getUniformLocation(program, 'uIdleParams'),
    uIdleMetrics: gl.getUniformLocation(program, 'uIdleMetrics'),
  };

  let curCols = 0;
  let curRows = 0;
  let curDpr = 1;
  let cellWPhys = ASCII_CELL_WIDTH_PX;
  let cellHPhys = ASCII_CELL_HEIGHT_PX;
  let atlasDprKey = -1;
  let atlasTileW = ASCII_CELL_WIDTH_PX;
  let atlasTileH = ASCII_CELL_HEIGHT_PX;
  let cellBytes = new Uint8Array(0);
  const colorsArray = new Float32Array(12);

  const rebuildAtlas = (dpr: number) => {
    const key = Math.round(dpr * 100);
    if (key === atlasDprKey) return;
    atlasDprKey = key;
    atlasTileW = Math.max(4, Math.ceil(ASCII_CELL_WIDTH_PX * dpr));
    atlasTileH = Math.max(8, Math.ceil(ASCII_CELL_HEIGHT_PX * dpr));
    atlasCanvas.width = atlasTileW * ASCII_GLYPH_COUNT;
    atlasCanvas.height = atlasTileH;

    atlasCtx.setTransform(atlasTileW / ASCII_CELL_WIDTH_PX, 0, 0, atlasTileH / ASCII_CELL_HEIGHT_PX, 0, 0);
    atlasCtx.clearRect(0, 0, ASCII_CELL_WIDTH_PX * ASCII_GLYPH_COUNT, ASCII_CELL_HEIGHT_PX);
    atlasCtx.font = `${ASCII_FONT_SIZE_PX}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`;
    atlasCtx.textBaseline = 'middle';
    atlasCtx.textAlign = 'center';
    atlasCtx.fillStyle = '#ffffff';
    for (let i = 0; i < ASCII_GLYPH_COUNT; i += 1) {
      atlasCtx.fillText(
        ASCII_GLYPHS[i],
        i * ASCII_CELL_WIDTH_PX + ASCII_CELL_WIDTH_PX / 2,
        ASCII_CELL_HEIGHT_PX / 2,
      );
    }

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, atlasTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlasCanvas);
  };

  const resize = (cols: number, rows: number, dpr: number) => {
    const safeCols = Math.max(1, Math.round(cols));
    const safeRows = Math.max(1, Math.round(rows));
    const safeDpr = Math.min(2, Math.max(1, dpr));
    curDpr = safeDpr;
    cellWPhys = ASCII_CELL_WIDTH_PX * safeDpr;
    cellHPhys = ASCII_CELL_HEIGHT_PX * safeDpr;

    canvas.width = Math.max(1, Math.round(safeCols * cellWPhys));
    canvas.height = Math.max(1, Math.round(safeRows * cellHPhys));
    canvas.style.width = `${safeCols * ASCII_CELL_WIDTH_PX}px`;
    canvas.style.height = `${safeRows * ASCII_CELL_HEIGHT_PX}px`;

    if (safeCols !== curCols || safeRows !== curRows) {
      curCols = safeCols;
      curRows = safeRows;
      cellBytes = new Uint8Array(curCols * curRows * 4);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, cellTex);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, curCols, curRows, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    }
    rebuildAtlas(safeDpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
  };

  const render = (params: AsciiPrismRenderParams) => {
    if (gl.isContextLost() || curCols <= 0 || curRows <= 0) return;
    const { waveField } = params;
    if (waveField.cols !== curCols || waveField.rows !== curRows) {
      resize(waveField.cols, waveField.rows, curDpr);
    }

    const theme = getAsciiTheme(params.themeId);
    const isMono = params.accentId === 'mono';
    const accentHexes = getAsciiAccentColors(params.accentId, theme.isDark);
    const ink = hexToRgb01(theme.baseHex);
    const waveCol = hexToRgb01(theme.highlightHex);

    for (let i = 0; i < 4; i += 1) {
      const rgb = hexToRgb01(accentHexes[i]);
      colorsArray[i * 3] = rgb[0];
      colorsArray[i * 3 + 1] = rgb[1];
      colorsArray[i * 3 + 2] = rgb[2];
    }

    packGlyphCellsRGBA(
      waveField,
      params.timeSec,
      {
        baseAlpha: theme.baseAlpha,
        baseOpacityScale: params.baseOpacityScale,
        idleMode: params.idleMode,
        changeRate: params.changeRate,
        calmEnabled: params.calmEnabled,
        calmRects: params.calmRects,
        waveStrength: params.waveStrength,
      },
      cellBytes,
    );

    gl.useProgram(program);
    gl.bindVertexArray(vao);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, cellTex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, curCols, curRows, gl.RGBA, gl.UNSIGNED_BYTE, cellBytes);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, atlasTex);

    const cssW = curCols * ASCII_CELL_WIDTH_PX;
    const cssH = curRows * ASCII_CELL_HEIGHT_PX;
    const lobes = computeNebulaLobes(params.timeSec, cssW, cssH, false);

    const omega = ((Math.PI * 2) / ASCII_BREATH_PERIOD_SEC) * params.timeSec;

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform1i(uniforms.uCells, 0);
    gl.uniform1i(uniforms.uAtlas, 1);
    gl.uniform2f(uniforms.uSize, canvas.width, canvas.height);
    gl.uniform2f(uniforms.uGrid, curCols, curRows);
    gl.uniform2f(uniforms.uCellPixels, cellWPhys, cellHPhys);
    gl.uniform2f(uniforms.uAtlasCell, atlasTileW, atlasTileH);
    gl.uniform1f(uniforms.uGlyphCount, ASCII_GLYPH_COUNT);
    gl.uniform3f(uniforms.uInk, ink[0], ink[1], ink[2]);
    gl.uniform3f(uniforms.uWave, waveCol[0], waveCol[1], waveCol[2]);

    gl.uniform4f(
      uniforms.uAura,
      params.pointerX * curDpr,
      params.pointerY * curDpr,
      Math.max(1, params.auraRadiusPx) * curDpr,
      params.auraOpacity,
    );
    gl.uniform4f(
      uniforms.uOptics,
      0.48 * (isMono ? 0.55 : 1),
      0.68 * (isMono ? 0.45 : 1),
      0.74,
      isMono ? 0.45 : 1,
    );
    gl.uniform1f(uniforms.uAuraLift, 0.78);
    gl.uniform1f(uniforms.uAuraPhase, (params.timeSec * 0.6) % 1);
    gl.uniform1f(uniforms.uLightMode, theme.isDark ? 0 : 1);
    gl.uniform1f(uniforms.uWakeOnly, params.idleMode === 'wake-only' ? 1 : 0);
    gl.uniform1f(uniforms.uWakeAuraAlpha, (theme.isDark ? 0.24 : 0.28) * params.baseOpacityScale);

    gl.uniform4f(uniforms.uNeb0, lobes[0].x * curDpr, lobes[0].y * curDpr, lobes[0].radius * curDpr, lobes[0].strength);
    gl.uniform4f(uniforms.uNeb1, lobes[1].x * curDpr, lobes[1].y * curDpr, lobes[1].radius * curDpr, lobes[1].strength);
    gl.uniform4f(uniforms.uNeb2, lobes[2].x * curDpr, lobes[2].y * curDpr, lobes[2].radius * curDpr, lobes[2].strength);
    gl.uniform4f(uniforms.uNebOpt, lobes[0].hue, lobes[1].hue, lobes[2].hue, 0.58 * (isMono ? 0.45 : 1));
    gl.uniform1f(uniforms.uNebulaLift, 1.08);
    gl.uniform3fv(uniforms.uColors, colorsArray);

    gl.uniform4f(
      uniforms.uIdleParams,
      params.timeSec * ASCII_CLOUD_DRIFT,
      Math.sin(omega),
      Math.cos(omega),
      1,
    );
    gl.uniform4f(
      uniforms.uIdleMetrics,
      ASCII_CELL_WIDTH_PX,
      ASCII_CELL_HEIGHT_PX,
      1 / ASCII_CLOUD_SCALE,
      1 / ASCII_BREATH_SCALE,
    );

    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const destroy = () => {
    gl.deleteTexture(cellTex);
    gl.deleteTexture(atlasTex);
    gl.deleteVertexArray(vao);
    gl.deleteProgram(program);
  };

  return { resize, render, destroy };
}
