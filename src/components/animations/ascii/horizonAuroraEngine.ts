// 背面レイヤー：WebGL2 地平線オーロラ ＋ 対数遠近ハーフトーンドット エンジン．
// 透明背景（premultipliedAlpha: true）で描画し，下端から光のカーテンと遠近ドットを立ち上げる．

import {
  getAsciiAccentColors,
  getAsciiTheme,
  hexToRgb01,
  type AsciiAccentId,
  type AsciiThemeId,
} from '../../../lib/animations/asciiRipple';

const VERTEX_SOURCE = `#version 300 es
void main() {
  vec2 corner = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}
`;

const FRAGMENT_SOURCE = `#version 300 es
precision mediump float;

uniform highp vec2 uRes;
uniform float uDpr;
uniform highp float uTime;
uniform float uDark;
uniform float uReach;
uniform float uIntensity;
uniform float uPresence;
uniform float uPrism;
uniform float uSurge;
uniform vec3 uColors[4];
uniform vec3 uHighlight;
out vec4 outColor;

float hash(highp vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float ign(highp vec2 p) {
  return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
}

float noise(highp vec2 p) {
  highp vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(highp vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = p * 2.03 + 17.1;
    a *= 0.5;
  }
  return v;
}

float fbm3(highp vec2 p) {
  float v = 0.0625;
  float a = 0.5;
  for (int i = 0; i < 3; i++) {
    v += a * noise(p);
    p = p * 2.03 + 17.1;
    a *= 0.5;
  }
  return v;
}

vec3 samplePalette(float t) {
  float p = fract(t) * 4.0;
  int i0 = int(floor(p)) & 3;
  int i1 = (i0 + 1) & 3;
  float s = smoothstep(0.0, 1.0, fract(p));
  return mix(uColors[i0], uColors[i1], s);
}

// 対数遠近グリッドのアンチエイリアス済みハーフトーンドット
float perspectiveDots(highp vec2 px, highp vec2 res, float yNorm, highp float t, float cellPx, float msk) {
  float persp = 1.0 / (0.55 + yNorm);
  highp vec2 g = vec2((px.x - res.x * 0.5) * persp, res.y * log(0.55 + yNorm));
  g.y += 10.0 * sin(g.x * 0.007 + t * 0.42) + 3.2 * sin(g.x * 0.019 - t * 0.28) - t * 1.5;
  vec2 c = fract(g / cellPx) - 0.5;
  float dist = length(c);
  float aa = clamp(fwidth(dist) * 1.15, 0.035, 0.14);
  float r = 0.08 + 0.16 * msk;
  return (1.0 - smoothstep(r - aa, r + aa * 0.35, dist)) * msk;
}

void main() {
  highp vec2 uv = gl_FragCoord.xy / max(uRes, vec2(1.0));
  float reach = max(uReach, 0.05);
  float stretch = 0.6;
  float surgeUp = max(uSurge, 0.0);
  float y = uv.y / reach;
  float yCut = y - 0.25 * stretch;
  if (yCut > 1.6 + 0.22 * surgeUp) {
    outColor = vec4(0.0);
    return;
  }

  float topFeather = 1.0 - smoothstep(1.15 + 0.14 * surgeUp, 1.58 + 0.22 * surgeUp, yCut);
  highp float t = uTime;
  float waveA = sin(uv.x * 5.2 - t * 0.68);
  float waveB = sin(uv.x * 8.6 + t * 0.46 + 1.4);
  float curtain = 0.5 + 0.32 * waveA + 0.18 * waveB;
  float xEdge = mix(0.35, 1.0, smoothstep(0.0, 0.3, uv.x) * (1.0 - smoothstep(0.7, 1.0, uv.x)));
  float jutWave = (waveA * 0.65 + waveB * 0.35) * 0.24;

  highp vec2 px = gl_FragCoord.xy / max(uDpr, 0.5);
  highp vec2 res = uRes / max(uDpr, 0.5);
  highp vec2 p = (px - res * 0.5) / max(res.y, 1.0);
  highp vec2 q = p + 0.09 * vec2(fbm3(p * 2.0 + vec2(t * 0.16, 0.0)), fbm3(p * 2.0 + vec2(3.1, -t * 0.13))) - 0.045;
  float jut = (fbm3(vec2(px.x / 220.0 + t * 0.18, t * 0.11)) - 0.5) * 0.68 + jutWave;
  float h = max(y + stretch * (0.36 * jut + 0.11 * (fbm3(vec2(px.x / 90.0 - t * 0.21, t * 0.14 + 3.0)) - 0.5)), 0.0);
  float glow = exp(-h * h * 4.0) * (0.76 + 0.42 * curtain) * xEdge;

  if (glow * topFeather < 0.0008 && uSurge < 0.001) {
    outColor = vec4(0.0);
    return;
  }

  float n = fbm(q * 3.0 + t * 0.16);
  float field = (1.0 - exp(-1.8 * glow * (0.75 + 0.45 * n))) * 1.13;

  float basePhase = px.x / max(res.x, 1.0) * 0.9 + t * 0.15 + 0.22 * fbm3(q * 1.5);
  float prismPhase = uv.x * 1.18 - t * 0.18 + 0.28 * fbm3(q * 2.1 + vec2(0.0, t * 0.12)) + 0.14 * y;

  vec3 baseCol = samplePalette(basePhase * 0.65);
  vec3 prismCol = samplePalette(prismPhase);
  float wing = smoothstep(0.04, 0.34, field) * (1.0 - 0.18 * smoothstep(0.76, 0.99, field));
  float caustics = 0.62 + 0.38 * smoothstep(-0.24, 0.26, jut);
  baseCol = mix(baseCol, prismCol, clamp(uPrism * 0.9, 0.0, 1.0)) * (0.86 + 0.28 * wing * caustics);

  // クリック / ボタン連動のオーロラ・サージ
  float dotBoost = 0.0;
  float dotPrismMix = clamp(uPrism * 0.85 * (0.45 + 0.55 * caustics), 0.0, 0.78);
  vec3 dotTint = prismCol;

  if (uSurge > 0.001) {
    float sp = clamp(uSurge, 0.0, 1.0);
    float frontY = 1.15 * (1.0 - pow(1.0 - sp, 1.45));
    float env = sin(sp * 3.14159265) * (1.0 - 0.32 * sp);
    float xRel = (uv.x - 0.5) * 2.0;
    float xSpan = smoothstep(0.0, 0.22, uv.x) * (1.0 - smoothstep(0.78, 1.0, uv.x));
    float dy = y - (frontY - 0.15 * xRel * xRel + 0.06 * jut);
    float arc = (dy >= 0.0 ? exp(-dy * dy * 24.0) : exp(-dy * dy * 5.2)) * env * xSpan;
    vec3 surgeCol = samplePalette(prismPhase + (dy - sp * 0.35) * 1.3);
    field = clamp(field + arc * 0.52, 0.0, 1.0);
    baseCol = mix(baseCol, surgeCol, clamp(arc * 0.8, 0.0, 0.88));
    dotBoost += arc * 0.58;
    dotTint = mix(dotTint, surgeCol, clamp(arc * 0.85, 0.0, 1.0));
    dotPrismMix = max(dotPrismMix, clamp(arc * 0.82, 0.0, 0.85));
  }

  float hot = 0.75 * smoothstep(0.65, 1.0, field);
  field *= topFeather;
  dotBoost *= topFeather;

  // ドットはオーロラの中間帯の陰影縁とサージ波頭にだけ繊細に現れる
  float band = smoothstep(0.3, 0.55, field) * (1.0 - smoothstep(0.7, 0.98, field));
  float dotMask = clamp(band * 0.8 * smoothstep(0.12, 0.32, -jut) + dotBoost, 0.0, 1.0);
  float dA = dotMask > 0.001 ? perspectiveDots(px, res, uv.y, t, 7.0, dotMask) : 0.0;
  float grain = hash(px + fract(t * 7.0) * 91.0) - 0.5;

  vec3 fillRgb;
  vec3 dotRgb;
  float alpha;
  float dotAlpha;

  if (uDark > 0.5) {
    vec3 fill = baseCol * (1.0 + 0.28 * hot) * mix(0.92, 1.24, uIntensity);
    fillRgb = fill + grain * 0.024;
    dotRgb = min(fill * 1.6, 1.0);
    if (dotPrismMix > 0.001) {
      dotRgb = mix(dotRgb, min(dotTint * 1.22 + 0.08, 1.0), dotPrismMix);
    }
    float breathMod = mix(0.68, 1.24, clamp(uIntensity, 0.0, 1.0));
    alpha = clamp(field * 0.56 * breathMod * uPresence, 0.0, 1.0);
    dotAlpha = clamp(dA * sqrt(alpha) * 0.78, 0.0, 1.0);
  } else {
    vec3 wash = mix(baseCol, prismCol, clamp(0.48 + 0.42 * caustics, 0.0, 0.92));
    wash = mix(wash, uHighlight, hot * 0.18);
    fillRgb = clamp(wash + grain * 0.02, 0.0, 1.0);
    dotRgb = clamp(mix(baseCol * 0.86, prismCol * 0.92, clamp(0.28 + dotPrismMix * 0.68, 0.0, 0.9)), 0.0, 1.0);
    float washGain = mix(0.85, 1.35, clamp(uIntensity, 0.0, 1.0));
    alpha = clamp(field * 0.42 * washGain * uPresence, 0.0, 0.72);
    dotAlpha = clamp(dA * (0.48 + 0.42 * sqrt(alpha)) * uPresence, 0.0, 0.82);
  }

  float outAlpha = clamp(alpha + dotAlpha * (1.0 - alpha), 0.0, 1.0);
  vec3 premulRgb = clamp(fillRgb, 0.0, 1.0) * alpha * (1.0 - dotAlpha) + clamp(dotRgb, 0.0, 1.0) * dotAlpha;

  if (outAlpha > 0.0015) {
    highp vec2 dp = gl_FragCoord.xy + fract(t * 3.0) * vec2(37.0, 19.0);
    float tpdf = ign(dp) - ign(dp.yx + vec2(11.3, 27.1));
    premulRgb += (tpdf / 255.0) * min(1.0, outAlpha * 2.5);
    outAlpha = clamp(outAlpha + tpdf * (0.5 / 255.0), 0.0, 1.0);
  }

  outColor = clamp(vec4(premulRgb, outAlpha), 0.0, 1.0);
}
`;

export interface HorizonAuroraRenderParams {
  timeSec: number;
  themeId: AsciiThemeId;
  accentId: AsciiAccentId;
  presence: number;
  surge: number;
  prism: number;
}

export interface HorizonAuroraEngine {
  resize: (viewportWidth: number, viewportHeight: number, dpr: number) => void;
  clear: () => void;
  render: (params: HorizonAuroraRenderParams) => void;
  destroy: () => void;
}

function compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.warn('HorizonAurora shader compile error:', gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

export function createHorizonAuroraEngine(canvas: HTMLCanvasElement): HorizonAuroraEngine | null {
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    preserveDrawingBuffer: false,
  });
  if (!gl) return null;

  const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SOURCE);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SOURCE);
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
    console.warn('HorizonAurora program link error:', gl.getProgramInfoLog(program));
    gl.deleteProgram(program);
    return null;
  }

  const vao = gl.createVertexArray();
  const uRes = gl.getUniformLocation(program, 'uRes');
  const uDpr = gl.getUniformLocation(program, 'uDpr');
  const uTime = gl.getUniformLocation(program, 'uTime');
  const uDark = gl.getUniformLocation(program, 'uDark');
  const uReach = gl.getUniformLocation(program, 'uReach');
  const uIntensity = gl.getUniformLocation(program, 'uIntensity');
  const uPresence = gl.getUniformLocation(program, 'uPresence');
  const uPrism = gl.getUniformLocation(program, 'uPrism');
  const uSurge = gl.getUniformLocation(program, 'uSurge');
  const uColors = gl.getUniformLocation(program, 'uColors');
  const uHighlight = gl.getUniformLocation(program, 'uHighlight');

  let glowDpr = 0.72;
  const colorsArray = new Float32Array(12);

  const resize = (viewportWidth: number, viewportHeight: number, dpr: number) => {
    const w = Math.max(1, Math.round(viewportWidth));
    const h = Math.max(1, Math.round(viewportHeight));
    // オーロラは 0.7x 解像度で柔らかくかつ省負荷に描画
    glowDpr = Math.max(0.65, Math.min(1.4, dpr * 0.72));
    canvas.width = Math.max(1, Math.round(w * glowDpr));
    canvas.height = Math.max(1, Math.round(h * glowDpr));
    gl.viewport(0, 0, canvas.width, canvas.height);
  };

  const clear = () => {
    if (gl.isContextLost()) return;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
  };

  const render = (params: HorizonAuroraRenderParams) => {
    if (gl.isContextLost() || canvas.width <= 0 || canvas.height <= 0) return;
    if (params.presence <= 0.001) {
      clear();
      return;
    }

    const theme = getAsciiTheme(params.themeId);
    const accentHexes = getAsciiAccentColors(params.accentId, theme.isDark);
    const highlight = hexToRgb01(theme.highlightHex);
    for (let i = 0; i < 4; i += 1) {
      const rgb = hexToRgb01(accentHexes[i]);
      colorsArray[i * 3] = rgb[0];
      colorsArray[i * 3 + 1] = rgb[1];
      colorsArray[i * 3 + 2] = rgb[2];
    }

    const breath = 0.46 + 0.24 * Math.sin(params.timeSec * 1.15) + 0.06 * Math.sin(params.timeSec * 2.05 + 0.9);

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(program);
    if (vao) gl.bindVertexArray(vao);

    gl.uniform2f(uRes, canvas.width, canvas.height);
    gl.uniform1f(uDpr, glowDpr);
    gl.uniform1f(uTime, 12 + params.timeSec);
    gl.uniform1f(uDark, theme.isDark ? 1 : 0);
    gl.uniform1f(uReach, 0.47);
    gl.uniform1f(uIntensity, breath);
    gl.uniform1f(uPresence, params.presence);
    gl.uniform1f(uPrism, params.prism);
    gl.uniform1f(uSurge, params.surge);
    gl.uniform3fv(uColors, colorsArray);
    gl.uniform3f(uHighlight, highlight[0], highlight[1], highlight[2]);

    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const destroy = () => {
    if (vao) gl.deleteVertexArray(vao);
    gl.deleteProgram(program);
  };

  return { resize, clear, render, destroy };
}
