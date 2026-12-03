// 水溜まり背景の WebGL2 シェーダー（GLSL ES 3.00）．ゼロから独自実装．
// 1. SIM_FRAGMENT_SHADER: 9 点等方ラプラシアンによる 2D 減衰波動方程式と雨粒／押下インパルスの注入．
// 2. RENDER_FRAGMENT_SHADER: 高さ場からの Sobel 法線・フレネル反射・スネル屈折・コースティクス・
//    GGX 鏡面ハイライト・底面質感（ダーク＝夜の濡れたアスファルト／ライト＝同一構造のペールシルバー濡れ路面）・
//    4 区間の縦長にじみ光・細い電線・世界観の映り込み（点描の惑星の点と線の三角錐）を 1 パスで合成する．

// 全画面を覆う大きな三角形 1 枚（頂点バッファ不要．gl_VertexID のみで生成）
export const PUDDLE_VERTEX_SHADER = `#version 300 es
precision highp float;

out vec2 vUv;

void main() {
  float x = float((gl_VertexID & 1) << 2) - 1.0;
  float y = float((gl_VertexID & 2) << 1) - 1.0;
  vUv = vec2(x, y) * 0.5 + 0.5;
  gl_Position = vec4(x, y, 0.0, 1.0);
}
`;

// 波の高さ場更新シェーダー（ping-pong FBO）
// RGBA16F 対応時は R=高さ, G=速度, B=着水エネルギー, A=世界色インデックス．
// 非対応時は RGBA8 に高さ（RG 16bit）と速度（BA 16bit）をパックして量子化を防ぐ．
export const PUDDLE_SIM_FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uStateTex;
uniform vec2 uSimSize;
uniform vec2 uViewportSize;
uniform float uUseFloat;
uniform float uWaveSpeedSq;
uniform float uVelDecay;
uniform float uHeightDecay;
uniform float uSpongeEdge;
uniform int uDropCount;
// 各要素: xy = 正規化位置 (u, v), z = 半径 (CSS px), w = 強さ
uniform vec4 uDrops[4];
uniform float uDropAccents[4];

const float PACK_H_RANGE = 1.6;
const float PACK_V_RANGE = 3.2;

float unpack16(vec2 rg) {
  return (rg.x * 255.0 + rg.y * (255.0 / 256.0)) / 255.0;
}

vec2 pack16(float unit) {
  float clamped = clamp(unit, 0.0, 1.0);
  float scaled = clamped * 255.0;
  float hi = floor(scaled);
  float lo = fract(scaled);
  return vec2(hi / 255.0, lo);
}

vec4 readState(vec2 uv) {
  vec4 raw = texture(uStateTex, clamp(uv, vec2(0.0), vec2(1.0)));
  if (uUseFloat > 0.5) {
    return raw;
  }
  float h = (unpack16(raw.rg) * 2.0 - 1.0) * PACK_H_RANGE;
  float v = (unpack16(raw.ba) * 2.0 - 1.0) * PACK_V_RANGE;
  return vec4(h, v, 0.0, 0.0);
}

void main() {
  vec2 texel = 1.0 / uSimSize;

  vec4 c = readState(vUv);
  float hN = readState(vUv + vec2(0.0, texel.y)).x;
  float hS = readState(vUv - vec2(0.0, texel.y)).x;
  float hE = readState(vUv + vec2(texel.x, 0.0)).x;
  float hW = readState(vUv - vec2(texel.x, 0.0)).x;
  float hNE = readState(vUv + vec2(texel.x, texel.y)).x;
  float hNW = readState(vUv + vec2(-texel.x, texel.y)).x;
  float hSE = readState(vUv + vec2(texel.x, -texel.y)).x;
  float hSW = readState(vUv + vec2(-texel.x, -texel.y)).x;

  // 9 点等方ラプラシアン：十字と斜めを組み合わせ，真円に近い波面を保つ
  float laplacian =
    0.20 * (hN + hS + hE + hW) +
    0.05 * (hNE + hNW + hSE + hSW) -
    c.x;

  // 画面端の吸収スポンジ境界：端で不自然に跳ね返らないよう緩やかに減衰させる
  float edgeDist = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
  float sponge = smoothstep(0.0, uSpongeEdge, edgeDist);
  float edgeDamp = mix(0.84, 1.0, sponge);

  float v = (c.y + uWaveSpeedSq * laplacian) * uVelDecay * edgeDamp;
  float h = (c.x + v) * uHeightDecay * edgeDamp;
  float splash = c.z * 0.94;
  float accent = c.w;

  // 雨粒・クリック／タップによる表面張力波（繊細で鋭い同心円の波束）
  for (int i = 0; i < 4; i++) {
    if (i >= uDropCount) break;
    vec4 drop = uDrops[i];
    vec2 diffPx = (vUv - drop.xy) * uViewportSize;
    float r = length(diffPx) / max(1.0, drop.z);
    if (r < 3.2) {
      float r2 = r * r;
      float wavelet = (1.0 - 1.85 * r2) * exp(-2.75 * r2);
      h -= drop.w * wavelet * 0.42;
      v -= drop.w * wavelet * 0.24;
      float ringGlow = exp(-4.0 * r2) * drop.w;
      if (ringGlow > splash) {
        splash = min(1.0, ringGlow);
        accent = uDropAccents[i];
      }
    }
  }

  h = clamp(h, -PACK_H_RANGE, PACK_H_RANGE);
  v = clamp(v, -PACK_V_RANGE, PACK_V_RANGE);

  if (uUseFloat > 0.5) {
    fragColor = vec4(h, v, splash, accent);
  } else {
    float hUnit = (h / PACK_H_RANGE) * 0.5 + 0.5;
    float vUnit = (v / PACK_V_RANGE) * 0.5 + 0.5;
    fragColor = vec4(pack16(hUnit), pack16(vUnit));
  }
}
`;

// 水溜まりの最終描画シェーダー（ライト＝ダーク同一構造のペールシルバー濡れ路面／ダーク＝夜の濡れたアスファルト）
export const PUDDLE_RENDER_FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uStateTex;
uniform vec2 uSimSize;
uniform vec2 uViewportSize;
uniform float uUseFloat;
uniform float uTimeSec;
uniform float uScrollY;
uniform float uThemeDark;
uniform float uReduced;

// テーマ配色ユニフォーム（puddle.ts の PUDDLE_THEMES から毎切り替え時に転送）
uniform vec3 uSubstrateBase;
uniform vec3 uSubstrateAlt;
uniform vec3 uGroutOrGrain;
uniform vec3 uSkyZenith;
uniform vec3 uSkyHorizon;
uniform vec3 uSpecularColor;
uniform vec3 uDistantWarm;
uniform vec3 uDistantCool;
uniform vec3 uWorldAccents[4];
uniform float uFresnelMin;
uniform float uFresnelMax;
uniform float uRefractionDepth;
uniform float uSpecularRoughness;
uniform float uNormalScale;
uniform float uWorldReflAlpha;

// Hero 惑星からの波紋リング展開マスク（uRevealRadius >= 3.5 で全画面表示・計算省略）
uniform float uRevealRadius;
uniform vec2 uRevealOrigin;
uniform float uImpactFlash;
// 1 のとき円の外側を水面にする（Hero の空の弧と同じ中心の円．下から満ちる水面の縁）
uniform float uRevealOutside;

// スクロール連動の東京裏路地ムード（About 暖色提灯 → Apps/Works 青白 → Skills ティール → Contact 玄関灯）
uniform vec3 uMoodWarm;
uniform vec3 uMoodCool;
uniform vec3 uMoodAccent;
uniform float uWireStrength;
uniform float uLanternGlow;
uniform float uNeonGlow;
// 日本の今の時刻で変わる路地の明かり（夜 1・昼 0.12．光柱・提灯・ネオンに掛ける）
uniform float uLightsOn;
// 章ごとに映る景色（x: 景色 a，y: 景色 b，z: 混ぜ具合，w: 流れ（画面の高さ単位））
uniform vec4 uScene;
// 章ごとの景色のテクスチャ（PUDDLE_SCENE_FRAGMENT_SHADER が毎フレーム描く．rgb は光の半分，a は暗く沈める量）
uniform sampler2D uSceneTex;
// 章の境目の路面の目印（x: 帯の v 座標．画面の外は -1，y: 0 = 横断歩道・1 = マンホール）
uniform vec2 uMark;
// 文字と部品の矩形（CSS px．x0, 上, x1, 下）と種類（0 = 文字，1 = 濡れたガラスの部品）
uniform vec4 uRects[16];
uniform float uRectKind[16];
uniform int uRectCount;
// フッター（軒下の乾いた地面）の上端の v 座標（下→上．無ければ -1）
uniform float uFooterEdge;

const float PACK_H_RANGE = 1.6;
const float PI = 3.14159265;
// 水の屈折率（空気 1.0 / 水 1.333）と垂直入射時のフレネル基準値 F0
const float AIR_TO_WATER_IOR = 0.75;
const float WATER_F0 = 0.0204;

float unpack16(vec2 rg) {
  return (rg.x * 255.0 + rg.y * (255.0 / 256.0)) / 255.0;
}

vec4 sampleSim(vec2 uv) {
  vec4 raw = texture(uStateTex, clamp(uv, vec2(0.0), vec2(1.0)));
  if (uUseFloat > 0.5) {
    return raw;
  }
  float h = (unpack16(raw.rg) * 2.0 - 1.0) * PACK_H_RANGE;
  return vec4(h, 0.0, 0.0, 0.0);
}

// ===== 軽量・決定論的プロシージャルノイズ =====

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash12(i);
  float b = hash12(i + vec2(1.0, 0.0));
  float c = hash12(i + vec2(0.0, 1.0));
  float d = hash12(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm2(vec2 p) {
  float v = 0.0;
  float amp = 0.5;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 3; i++) {
    v += amp * valueNoise(p);
    p = rot * p * 2.04 + vec2(17.1, 31.7);
    amp *= 0.5;
  }
  return v;
}

// ===== 世界観の映り込み用：線分距離と正四面体の 2D 投影 =====

float segmentDist(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float h = clamp(dot(pa, ba) / max(1e-5, dot(ba, ba)), 0.0, 1.0);
  return length(pa - ba * h);
}

// ゆっくり回る線の三角錐（正四面体）の 6 本の辺までの最短距離
float tetraWireMask(vec2 p, vec2 center, float radius, float yaw, float pitch, float lineWidth) {
  vec2 rel = (p - center) / radius;
  if (dot(rel, rel) > 2.6) return 0.0;

  float cy = cos(yaw), sy = sin(yaw);
  float cp = cos(pitch), sp = sin(pitch);

  // 正四面体の 4 頂点（単位球上）
  vec3 verts[4];
  verts[0] = vec3( 0.0,     1.0,     0.0);
  verts[1] = vec3( 0.9428, -0.3333,  0.0);
  verts[2] = vec3(-0.4714, -0.3333,  0.8165);
  verts[3] = vec3(-0.4714, -0.3333, -0.8165);

  vec2 proj[4];
  for (int i = 0; i < 4; i++) {
    vec3 v = verts[i];
    vec3 ry = vec3(v.x * cy + v.z * sy, v.y, -v.x * sy + v.z * cy);
    vec3 rp = vec3(ry.x, ry.y * cp - ry.z * sp, ry.y * sp + ry.z * cp);
    proj[i] = rp.xy;
  }

  float d = 10.0;
  d = min(d, segmentDist(rel, proj[0], proj[1]));
  d = min(d, segmentDist(rel, proj[0], proj[2]));
  d = min(d, segmentDist(rel, proj[0], proj[3]));
  d = min(d, segmentDist(rel, proj[1], proj[2]));
  d = min(d, segmentDist(rel, proj[2], proj[3]));
  d = min(d, segmentDist(rel, proj[3], proj[1]));

  return 1.0 - smoothstep(lineWidth, lineWidth * 2.6, d);
}

// 水面にうっすら映る「点描の惑星」の点群
float stippledPlanetMask(vec2 skyP, vec2 center, float radius) {
  vec2 q = (skyP - center) / radius;
  float r2 = dot(q, q);
  if (r2 > 1.08) return 0.0;

  // 球面上の緯度経度に近い格子へ点を並べ，点描の密度と縁の強調を表現
  float z = sqrt(max(0.0, 1.0 - r2));
  vec2 sphereUv = vec2(atan(q.x, z) * 5.2, asin(clamp(q.y, -1.0, 1.0)) * 5.2);
  vec2 cell = floor(sphereUv);
  vec2 local = fract(sphereUv) - 0.5;
  vec2 jitter = (hash22(cell + 19.3) - 0.5) * 0.42;
  float dist = length(local - jitter);

  // 大陸風のむら（ノイズで点のある場所と海を分ける）
  float continent = smoothstep(0.38, 0.64, valueNoise(cell * 0.42 + vec2(3.1, 7.4)));
  float rim = smoothstep(0.0, 0.55, 1.0 - z);
  float dotMask = (1.0 - smoothstep(0.09, 0.22, dist)) * mix(0.28, 1.0, continent);
  float edgeFade = smoothstep(1.04, 0.86, sqrt(r2));
  return dotMask * edgeFade * (0.45 + 0.55 * rim);
}

// ===== 章ごとに水溜まりへ映る景色（景色のテクスチャ uSceneTex を，水面の映り込みとして映す）=====
// 本物の濡れた路面と同じく，深い水溜まりは鏡のようにくっきり映り，浅く濡れた所はぼけて，明かりは手前（下）へ縦に伸びて波で割れる
float sdRoundBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

// 映り込みを割る，横に細長い波の切れ目（0〜1．静かな所はつながり，波のある所で途切れる）
float reflectionBreakup(vec2 p, float t) {
  float a = valueNoise(vec2(p.x * 24.0, p.y * 160.0 + t * 0.9));
  float b = valueNoise(vec2(p.x * 8.0 + 3.1, p.y * 55.0 - t * 0.45));
  return smoothstep(0.18, 0.82, a * 0.55 + b * 0.45);
}

// 縦に伸びる筋の長さ（画面の高さに対する割合）とぼけ具合
const float SCENE_SMEAR_STEP = 0.018;
// uv は画面の座標（下→上），distort は波のゆがみ，film は水の深さ（0〜1）．返り値 rgb：光，a：暗く沈める量
vec4 sampleSceneReflection(vec2 uv, vec2 distort, float film, float aspect, float t) {
  vec2 suv = uv + distort;
  // 深い水溜まりは鏡のようにくっきり，浅い所はぼける
  vec4 sharp = textureLod(uSceneTex, suv, mix(3.0, 0.3, film));
  // 光源から手前（下）へ縦に伸びる筋：上にある明かりを，だんだんぼかしながら重ねる
  vec3 smear = vec3(0.0);
  float w = 0.55;
  for (int j = 1; j <= 4; j++) {
    float fj = float(j);
    smear += textureLod(uSceneTex, suv + vec2(0.0, fj * SCENE_SMEAR_STEP), 1.6 + fj * 0.5).rgb * w;
    w *= 0.62;
  }
  float br = reflectionBreakup(vec2(uv.x * aspect, uv.y), t);
  vec3 light = sharp.rgb * mix(0.5, 1.0, film) + smear * mix(0.2, 1.3, br) * mix(1.0, 0.55, film);
  return vec4(light * 2.0, sharp.a * mix(0.45, 1.0, film));
}

// 文字と部品の矩形（CSS px．x0, 上, x1, 下）のまわりで景色を弱める量（0〜1）と，濡れたガラスの部品が下の水面に落とす光
void evalRects(vec2 cssPos, vec2 wobblePx, out float textMask, out float glassGlow) {
  textMask = 0.0;
  glassGlow = 0.0;
  for (int i = 0; i < 16; i++) {
    if (i >= uRectCount) break;
    vec4 r = uRects[i];
    vec2 center = (r.xy + r.zw) * 0.5;
    vec2 half_ = (r.zw - r.xy) * 0.5;
    float d = sdRoundBox(cssPos - center, half_, 12.0);
    textMask = max(textMask, 1.0 - smoothstep(0.0, 36.0, d));
    if (uRectKind[i] > 0.5) {
      // 部品の下端の下へ，縦に伸びる淡い光（波で揺れる）
      vec2 wp = cssPos + wobblePx;
      float below = wp.y - r.w;
      if (below > 0.0) {
        // 縁はぼかし，波で横向きの細い帯に割れる（四角い光の板に見せない）
        float across = 1.0 - smoothstep(half_.x - 48.0, half_.x + 12.0, abs(wp.x - center.x));
        float bands = smoothstep(0.25, 0.8, valueNoise(vec2(wp.x * 0.04, wp.y * 0.32 + uTimeSec * 0.9)));
        glassGlow = max(glassGlow, across * exp(-below / 90.0) * bands);
      }
    }
  }
}

// 章の境目に通る，路面の目印（横断歩道の白線・マンホール）．返り値 x：白い塗料，y：鉄のふた（暗く）
// 路面の質感に沈める：塗料は擦り減ってまだらに剥げ，縁はにじむ．ふたは模様の凹凸が光を拾う程度
vec2 evalRoadMark(vec2 cssPos, vec2 uv) {
  if (uMark.x < -0.2) return vec2(0.0);
  float bandHalf = 0.07;
  float dy = uv.y - uMark.x;
  if (uMark.y < 0.5) {
    if (abs(dy) > bandHalf + 0.02) return vec2(0.0);
    float phase = fract(cssPos.x / 78.0);
    float stripe = smoothstep(0.46, 0.52, phase) * smoothstep(0.99, 0.93, phase);
    float edge = smoothstep(bandHalf + 0.012, bandHalf - 0.01, abs(dy) + (valueNoise(cssPos * 0.08) - 0.5) * 0.012);
    // 擦り減り：車輪の通る所ほど剥げ，細かな欠けが散る
    float wear = smoothstep(0.32, 0.7, fbm2(cssPos * 0.018)) * (0.55 + 0.45 * valueNoise(cssPos * 0.4));
    return vec2(stripe * edge * wear, 0.0);
  }
  vec2 c = vec2(uViewportSize.x * 0.64, (1.0 - uMark.x) * uViewportSize.y);
  float r = length(cssPos - c);
  float radius = min(70.0, uViewportSize.x * 0.15);
  if (r > radius + 4.0) return vec2(0.0);
  float lid = smoothstep(radius + 1.5, radius - 1.5, r);
  float ring = smoothstep(2.0, 0.0, abs(r - radius * 0.9));
  vec2 g = (cssPos - c) / 8.0;
  float grid = smoothstep(0.6, 0.9, abs(fract(g.x + g.y * 0.5) - 0.5) * 2.0) * step(r, radius * 0.84);
  return vec2(ring * 0.12 + grid * 0.06, lid * 0.22);
}

// ===== 底面の質感（プロシージャル生成）=====

// ダーク：夜の濡れたアスファルト（骨材・湿り気・微細粒・水膜の厚みむら）
void evalWetAsphalt(vec2 worldP, out vec3 albedo, out float microBump, out float waterFilm) {
  // 広域の路面うねりと水溜まりの浅深（深い水溜まりと湿った粗面のメリハリを一段リアルにする）
  float poolField = fbm2(worldP * 0.44 + vec2(4.2, -2.7));
  waterFilm = smoothstep(0.28, 0.70, poolField);

  // 中粒の舗装骨材
  float coarse = fbm2(worldP * 6.5);
  // 細かい鉱物チップ（セルラー風ジッター）
  vec2 chipGrid = worldP * 42.0;
  vec2 ci = floor(chipGrid);
  vec2 cf = fract(chipGrid);
  vec2 chipOffset = hash22(ci) * 0.65 + 0.175;
  float chipDist = length(cf - chipOffset);
  float chip = (1.0 - smoothstep(0.14, 0.36, chipDist)) * hash12(ci + 11.7);

  // 超微細アスファルト粒子
  float fineGrain = valueNoise(worldP * 92.0);
  // ごく細い舗装の継ぎ目・ひび（写真的なリアリティ）
  float crackWarp = fbm2(worldP * 1.9 + vec2(9.1, 2.3));
  float crackLine = 1.0 - smoothstep(0.008, 0.028, abs(fract(worldP.x * 0.28 + crackWarp * 0.26) - 0.5));

  // 濡れたアスファルトは水膜が厚いほど暗く締まる
  vec3 dryish = mix(uSubstrateBase, uSubstrateAlt, coarse * 0.75 + fineGrain * 0.25);
  dryish += uGroutOrGrain * (chip * 0.36);
  albedo = dryish * mix(1.0, 0.58, waterFilm);
  albedo *= (1.0 - crackLine * 0.38);

  // 水が薄い箇所ほど骨材の微細凹凸が水面にうっすら現れる
  microBump = ((coarse - 0.5) * 0.45 + (fineGrain - 0.5) * 0.55 + chip * 0.38) * mix(1.0, 0.16, waterFilm);
}

// ライト：ダークの濡れたアスファルトと同一構造の「ペールシルバーの連続濡れ路面」
// 浅深の連続的な水膜むら（深い鏡面プール＋浅く濡れた微細石肌）と白い石英チップのきらめき，
// ごく細いヘアラインひびで，ダークの姉妹テーマとして一目で調和するクリーンな濡れ質感を再現する．
void evalWetPalePavement(vec2 worldP, out vec3 albedo, out float microBump, out float waterFilm) {
  // ダークと同一の広域路面うねりと水膜の浅深（途切れず全面がしっとり濡れた 1 枚の路面）
  float poolField = fbm2(worldP * 0.44 + vec2(4.2, -2.7));
  waterFilm = smoothstep(0.28, 0.70, poolField);

  // ダークと同一の空間周波数による中粒石肌・微細石英チップ・超微細粒（濡れた微細きらめきを生む）
  float coarse = fbm2(worldP * 6.5);
  vec2 chipGrid = worldP * 42.0;
  vec2 ci = floor(chipGrid);
  vec2 cf = fract(chipGrid);
  vec2 chipOffset = hash22(ci) * 0.65 + 0.175;
  float chipDist = length(cf - chipOffset);
  float chip = (1.0 - smoothstep(0.14, 0.36, chipDist)) * hash12(ci + 11.7);
  float fineGrain = valueNoise(worldP * 92.0);

  // ごく細いヘアラインひび（明るい路面で太い灰色の帯にならないよう幅を 1/6 に絞り，所々で途切れさせる）
  float crackWarp = fbm2(worldP * 1.9 + vec2(9.1, 2.3));
  float crackFade = smoothstep(0.46, 0.76, fbm2(worldP * 0.85 + vec2(-3.4, 5.1)));
  float crackLine =
    (1.0 - smoothstep(0.0008, 0.0038, abs(fract(worldP.x * 0.28 + crackWarp * 0.26) - 0.5))) * crackFade;

  // ペールシルバーの路面：砂粒の汚れ感を避け，チップは明るい石英のきらめきとして馴染ませる
  vec3 dryish = mix(uSubstrateBase, uSubstrateAlt, coarse * 0.72 + fineGrain * 0.28);
  dryish = mix(dryish, uGroutOrGrain, chip * 0.28);
  // 水膜が厚い鏡面プールほど冷たく一段締まり，浅く湿った石肌とのコントラストと純白光柱の輝きを引き立てる
  albedo = dryish * mix(vec3(1.0), vec3(0.845, 0.875, 0.918), waterFilm);
  albedo *= (1.0 - crackLine * 0.065);

  // ダークと同等の微細凹凸を浅い濡れ領域へ与え，低角 GGX 光源で細かい濡れきらめきを生む（深い水膜では鏡面化）
  microBump = ((coarse - 0.5) * 0.44 + (fineGrain - 0.5) * 0.52 + chip * 0.36) * mix(1.0, 0.14, waterFilm);
}

// ===== 空・東京の裏路地ムード（にじみ光・細い電線）・世界観の映り込み =====

// 頭上を横切る 2 本のごく細いカテナリー曲線電線（波で R が揺れると水面の電線もリアルに歪む）
float evalOverheadWires(vec2 skyP) {
  float sag1 = -1.36 + 0.095 * (skyP.x + 0.08) * (skyP.x + 0.08) + 0.045 * skyP.x;
  float sag2 = -1.64 + 0.115 * (skyP.x - 0.10) * (skyP.x - 0.10) - 0.032 * skyP.x;
  float w1 = 1.0 - smoothstep(0.0045, 0.015, abs(skyP.y - sag1));
  float w2 = 1.0 - smoothstep(0.0040, 0.013, abs(skyP.y - sag2));
  return clamp(w1 * 0.85 + w2 * 0.65, 0.0, 1.0);
}

vec3 sampleSkyReflection(vec3 R, float timeSec) {
  float elev = clamp(R.y, 0.0, 1.0);
  // 浅い角度（地平線側）ほど明るく霞む空のグラデーション
  float horizonBand = pow(1.0 - elev, 2.2);
  vec3 sky = mix(uSkyZenith, uSkyHorizon, horizonBand);

  // 反射方向を仮想の空平面へ投影（波で R が揺れると映り込み全体がリアルに歪む）
  // 可視範囲はおおむね skyP.x ∈ [-0.50, +0.50], skyP.y ∈ [-1.95, -1.08]
  vec2 skyP = R.xz / max(0.24, elev + 0.20);
  float drift = uReduced > 0.5 ? 0.0 : timeSec * 0.018;

  // 遠くの光柱の共通配置（ダーク・ライトとも同じ 5 箇所に縦長にじみを映し，スクロールで路地ムードへ溶け替える）
  vec2 lightPos[5];
  lightPos[0] = vec2(-0.42, -1.48);
  lightPos[1] = vec2( 0.44, -1.56);
  lightPos[2] = vec2(-0.26, -1.86);
  lightPos[3] = vec2( 0.34, -1.26);
  lightPos[4] = vec2( 0.12, -1.92);

  float lightSize[5];
  lightSize[0] = 0.20;
  lightSize[1] = 0.22;
  lightSize[2] = 0.26;
  lightSize[3] = 0.18;
  lightSize[4] = 0.24;

  // 頭上の細い電線の影（空の明るい帯を横切り，路地裏の奥行きを添える）
  float wires = evalOverheadWires(skyP) * uWireStrength;

  if (uThemeDark > 0.5) {
    // 夜の薄い雲の揺らぎ
    float nightCloud = fbm2(skyP * 0.65 + vec2(drift, -drift * 0.4));
    sky += uSkyHorizon * (nightCloud - 0.45) * 0.26 * (1.0 - elev * 0.52);

    vec3 lightCol[5];
    lightCol[0] = mix(uDistantWarm, uMoodWarm, 0.72);
    lightCol[1] = mix(uDistantCool, uMoodCool, 0.74);
    lightCol[2] = mix(uWorldAccents[2], uMoodAccent, 0.68);
    lightCol[3] = mix(uDistantWarm, uMoodWarm, 0.85);
    lightCol[4] = mix(uWorldAccents[1], uMoodCool, 0.55);

    for (int i = 0; i < 5; i++) {
      vec2 d = skyP - lightPos[i];
      // 濡れた路面特有の，手前奥方向へ縦長ににじむ光柱
      vec2 aniso = vec2(d.x * 1.45, d.y * 0.65);
      float dist2 = dot(aniso, aniso);
      float s2 = lightSize[i] * lightSize[i];
      float core = exp(-dist2 / (s2 * 0.36));
      float halo = exp(-dist2 / (s2 * 3.4));
      sky += lightCol[i] * (core * 0.46 + halo * 0.19) * uLightsOn;
    }

    // About / Contact でほのかに灯る赤提灯・格子窓のにじみ（控えめに溶け込む）
    if (uLanternGlow * uLightsOn > 0.02) {
      vec2 lanternD = skyP - vec2(0.36, -1.32);
      float lanternOrb = exp(-dot(lanternD, lanternD) / 0.011);
      float lanternHalo = exp(-dot(vec2(lanternD.x * 1.2, lanternD.y * 0.62), vec2(lanternD.x * 1.2, lanternD.y * 0.62)) / 0.095);
      sky += uMoodWarm * (lanternOrb * 0.34 + lanternHalo * 0.15) * uLanternGlow * uLightsOn;
    }
    // Skills / GitHub で静かに光る単色ティールの横長ネオンにじみ
    if (uNeonGlow * uLightsOn > 0.02) {
      vec2 neonD = skyP - vec2(0.38, -1.58);
      vec2 neonBox = vec2(neonD.x * 2.2, neonD.y * 0.55);
      float neonStrip = exp(-dot(neonBox, neonBox) / 0.042);
      sky += uMoodWarm * neonStrip * 0.28 * uNeonGlow * uLightsOn;
    }

    // 頭上の細い電線が空の光をわずかに横切る
    sky *= (1.0 - wires * 0.52);

    // 世界観の映り込み：点描の惑星と線の三角錐が暗い水面にうっすら映り，波で揺れる
    float planet = stippledPlanetMask(skyP, vec2(-0.34, -1.52), 0.32);
    sky += mix(vec3(0.97, 0.96, 0.94), uWorldAccents[3], 0.32) * planet * uWorldReflAlpha * 1.25;

    float tYaw = uReduced > 0.5 ? 0.65 : timeSec * 0.16;
    float tetra1 = tetraWireMask(skyP, vec2( 0.36, -1.42), 0.11, tYaw, 0.48, 0.032);
    float tetra2 = tetraWireMask(skyP, vec2(-0.38, -1.78), 0.095, -tYaw * 0.75 + 1.2, 0.62, 0.034);
    float tetra3 = tetraWireMask(skyP, vec2( 0.34, -1.80), 0.09, tYaw * 0.55 + 2.4, 0.38, 0.035);
    sky += uWorldAccents[0] * tetra1 * uWorldReflAlpha * 0.95;
    sky += uWorldAccents[2] * tetra2 * uWorldReflAlpha * 0.85;
    sky += uWorldAccents[1] * tetra3 * uWorldReflAlpha * 0.80;
  } else {
    // ライトモード：ダークと全く同じ構造（霧の薄い揺らぎ＋5 箇所の縦長異方性光柱＋4 区間のにじみ光＋
    // 2 本の細い電線＋点描惑星と 3 つの回転三角錐）を，ペールシルバー濡れ路面の明度帯へ丁寧に移植する．
    float mistCloud = fbm2(skyP * 0.65 + vec2(drift, -drift * 0.4));
    sky += (mistCloud - 0.48) * 0.095 * (1.0 - elev * 0.45);

    vec3 lightCol[5];
    lightCol[0] = mix(uDistantWarm, uMoodWarm, 0.72);
    lightCol[1] = mix(uDistantCool, uMoodCool, 0.74);
    lightCol[2] = mix(uWorldAccents[2], uMoodAccent, 0.68);
    lightCol[3] = mix(uDistantWarm, uMoodWarm, 0.85);
    lightCol[4] = mix(uWorldAccents[1], uMoodCool, 0.55);

    for (int i = 0; i < 5; i++) {
      vec2 d = skyP - lightPos[i];
      // ダークと同一の縦長異方性光柱：周囲へ上品に色味がにじみ，芯は純白へ明るく輝く
      vec2 aniso = vec2(d.x * 1.45, d.y * 0.65);
      float dist2 = dot(aniso, aniso);
      float s2 = lightSize[i] * lightSize[i];
      float core = exp(-dist2 / (s2 * 0.36));
      float halo = exp(-dist2 / (s2 * 3.4));
      sky = mix(sky, lightCol[i], clamp(halo * 0.32 * uLightsOn, 0.0, 0.40));
      sky = mix(sky, mix(lightCol[i], vec3(1.0), 0.72), clamp(core * 0.72 * uLightsOn, 0.0, 0.82));
      sky += vec3(0.15) * core * uLightsOn;
    }

    // About / Contact でほのかに灯る暖色アンバー・格子窓のにじみ（ダークと同一座標）
    if (uLanternGlow * uLightsOn > 0.02) {
      vec2 lanternD = skyP - vec2(0.36, -1.32);
      float lanternOrb = exp(-dot(lanternD, lanternD) / 0.012);
      float lanternHalo = exp(-dot(vec2(lanternD.x * 1.2, lanternD.y * 0.62), vec2(lanternD.x * 1.2, lanternD.y * 0.62)) / 0.105);
      sky = mix(sky, uMoodWarm, clamp(lanternHalo * 0.28 * uLanternGlow * uLightsOn, 0.0, 0.35));
      sky = mix(sky, vec3(1.0, 0.97, 0.92), clamp(lanternOrb * 0.64 * uLanternGlow * uLightsOn, 0.0, 0.74));
      sky += vec3(0.10) * lanternOrb * uLanternGlow * uLightsOn;
    }
    // Skills / GitHub で静かに光る単色ティールの横長ネオンにじみ（ダークと同一座標）
    if (uNeonGlow * uLightsOn > 0.02) {
      vec2 neonD = skyP - vec2(0.38, -1.58);
      vec2 neonBox = vec2(neonD.x * 2.2, neonD.y * 0.55);
      float neonStrip = exp(-dot(neonBox, neonBox) / 0.044);
      sky = mix(sky, uMoodWarm, clamp(neonStrip * 0.34 * uNeonGlow * uLightsOn, 0.0, 0.42));
      sky += vec3(0.09) * neonStrip * uNeonGlow * uLightsOn;
    }

    // 頭上の細い電線シルエット（ペールシルバーに溶け込む涼しいスレート色）
    sky = mix(sky, vec3(0.42, 0.48, 0.58), wires * 0.36);

    // 世界観の映り込み：点描の惑星と 3 つの回転する線の三角錐（茶色く濁らない澄んだスレート＋淡い世界色で静かに映す）
    float planet = stippledPlanetMask(skyP, vec2(-0.34, -1.52), 0.32);
    sky = mix(sky, mix(vec3(0.38, 0.45, 0.56), uWorldAccents[3], 0.38), planet * uWorldReflAlpha * 0.58);

    float tYaw = uReduced > 0.5 ? 0.65 : timeSec * 0.16;
    float tetra1 = tetraWireMask(skyP, vec2( 0.36, -1.42), 0.11, tYaw, 0.48, 0.024);
    float tetra2 = tetraWireMask(skyP, vec2(-0.38, -1.78), 0.095, -tYaw * 0.75 + 1.2, 0.62, 0.025);
    float tetra3 = tetraWireMask(skyP, vec2( 0.34, -1.80), 0.09, tYaw * 0.55 + 2.4, 0.38, 0.026);
    vec3 coolInk = vec3(0.46, 0.52, 0.62);
    sky = mix(sky, mix(coolInk, uWorldAccents[0], 0.32), tetra1 * uWorldReflAlpha * 0.34);
    sky = mix(sky, mix(coolInk, uWorldAccents[2], 0.45), tetra2 * uWorldReflAlpha * 0.36);
    sky = mix(sky, mix(coolInk, uWorldAccents[1], 0.42), tetra3 * uWorldReflAlpha * 0.34);
  }

  return sky;
}

// ===== GGX マイクロファセット鏡面反射（波の斜面に立つ鋭い光）=====

float ggxDistribution(float NdotH, float alpha) {
  float a2 = alpha * alpha;
  float denom = NdotH * NdotH * (a2 - 1.0) + 1.0;
  return a2 / max(1e-5, PI * denom * denom);
}

vec3 evalSpecularGlints(vec3 N, vec3 V, float roughness) {
  // 主光源（浅い角度から差し込む月光／雨上がりの低い陽光）と補助の遠景光
  vec3 L1 = normalize(uThemeDark > 0.5 ? vec3(0.32, 0.38, -0.87) : vec3(0.33, 0.40, -0.85));
  vec3 L2 = normalize(uThemeDark > 0.5 ? vec3(-0.48, 0.30, -0.82) : vec3(-0.44, 0.33, -0.83));

  vec3 H1 = normalize(V + L1);
  vec3 H2 = normalize(V + L2);
  float NdotH1 = max(dot(N, H1), 0.0);
  float NdotH2 = max(dot(N, H2), 0.0);

  // 鋭いピンポイントの照り返し＋波の肩に沿う少し柔らかな光沢
  float sharp1 = ggxDistribution(NdotH1, roughness) * 0.011;
  float soft1 = ggxDistribution(NdotH1, roughness * 5.5) * 0.018;
  float sharp2 = ggxDistribution(NdotH2, roughness * 1.35) * 0.008;

  vec3 glint1 = uSpecularColor * min(2.2, sharp1 + soft1);
  vec3 glint2 = mix(uDistantWarm, uDistantCool, uThemeDark > 0.5 ? 0.35 : 0.65) * min(1.2, sharp2);
  return glint1 + glint2;
}

void main() {
  float aspect = uViewportSize.x / max(1.0, uViewportSize.y);

  // ===== Hero 惑星 → 波打ち際リング展開マスク（全画面表示時は計算を省いて最速化）=====
  float revealAlpha = 1.0;
  float ringCrest = 0.0;
  float flashGlow = 0.0;
  vec2 shorelineSlope = vec2(0.0);

  bool revealOutside = uRevealOutside > 0.5;
  if (uRevealRadius < 3.5 || revealOutside) {
    vec2 delta = (vUv - uRevealOrigin) * vec2(aspect, 1.0);
    float dist = length(delta);

    // 着水点（惑星中心）に一瞬だけ立つ光の雫フラッシュ
    if (uImpactFlash > 0.005) {
      float core = exp(-(dist * dist) / 0.0012);
      float halo = exp(-(dist * dist) / 0.012);
      flashGlow = (core * 1.15 + halo * 0.42) * uImpactFlash;
    }

    if (!revealOutside && uRevealRadius <= 0.001 && flashGlow <= 0.002) {
      fragColor = vec4(0.0);
      return;
    }

    // 展開リングの縁に微細な水のゆらぎを足し，機械的な正円ではなく有機的な「波打ち際」にする
    float wobble = (fbm2(delta * 5.2 + vec2(uTimeSec * 0.42, -uTimeSec * 0.31)) - 0.5) * 0.026 * smoothstep(0.0, 0.14, uRevealRadius);
    // 内側を開くとき：縁より内が負．外側を開くとき（満ちる水面）：縁より外が負
    float signedDist = revealOutside ? (uRevealRadius + wobble) - dist : dist - (uRevealRadius + wobble);
    revealAlpha = 1.0 - smoothstep(-0.032, 0.022, signedDist);

    if (revealAlpha <= 0.002 && flashGlow <= 0.002) {
      fragColor = vec4(0.0);
      return;
    }

    // 波打ち際リングに沿って法線を押し上げ，空の光を鋭く拾う物理波面を作る
    float ringBand = exp(-(signedDist * signedDist) / 0.00085) * smoothstep(0.0, 0.06, uRevealRadius);
    float trailRing = exp(-((signedDist + 0.055) * (signedDist + 0.055)) / 0.0011) * 0.55 * smoothstep(0.04, 0.16, uRevealRadius);
    ringCrest = ringBand + trailRing;
    vec2 radialDir = (dist > 1e-4 ? (delta / dist) : vec2(0.0, 1.0)) * (revealOutside ? -1.0 : 1.0);
    float waveProfile = -sin(clamp(signedDist * 38.0, -PI, PI)) * ringBand + sin(clamp((signedDist + 0.055) * 32.0, -PI, PI)) * trailRing * 0.6;
    shorelineSlope = radialDir * waveProfile * 0.28;
  }

  vec2 texel = 1.0 / uSimSize;

  // Sobel 3x3 で高さ場の勾配と曲率を求め，1/4 解像度でも滑らかな波面法線を得る
  vec4 cState = sampleSim(vUv);
  float hC = cState.x;
  float hN = sampleSim(vUv + vec2(0.0, texel.y)).x;
  float hS = sampleSim(vUv - vec2(0.0, texel.y)).x;
  float hE = sampleSim(vUv + vec2(texel.x, 0.0)).x;
  float hW = sampleSim(vUv - vec2(texel.x, 0.0)).x;
  float hNE = sampleSim(vUv + vec2(texel.x, texel.y)).x;
  float hNW = sampleSim(vUv + vec2(-texel.x, texel.y)).x;
  float hSE = sampleSim(vUv + vec2(texel.x, -texel.y)).x;
  float hSW = sampleSim(vUv + vec2(-texel.x, -texel.y)).x;

  float dhdx = ((hNE + 2.0 * hE + hSE) - (hNW + 2.0 * hW + hSW)) * 0.25;
  float dhdy = ((hNW + 2.0 * hN + hNE) - (hSW + 2.0 * hS + hSE)) * 0.25;
  // 曲率（波の峰で正になり，底面のコースティクス集光に使う）
  float convergence = -(hN + hS + hE + hW - 4.0 * hC);

  // スクロール視差を掛けた底面の物理座標（CSS px 基準なので画面サイズを問わず同じ縮尺）
  vec2 cssPos = vec2(vUv.x * uViewportSize.x, (1.0 - vUv.y) * uViewportSize.y);
  // 路面は，歩く向き（スクロールで画面の上から下へ）に流れる．映る景色・路面の目印と同じ向き
  vec2 worldP = (cssPos - vec2(0.0, uScrollY * 0.32)) / 180.0;

  // 風による微細な水面さざなみ（ダーク・ライトとも自然な湿度感を出す控えめな揺れ）
  float breezePhase = uReduced > 0.5 ? 0.0 : uTimeSec * 0.72;
  float breezeAmp = uThemeDark > 0.5 ? 0.0055 : 0.0085;
  float breezeX =
    sin(worldP.x * 2.8 + worldP.y * 1.6 + breezePhase) * breezeAmp +
    cos(worldP.x * 5.9 - worldP.y * 3.8 - breezePhase * 1.15) * (breezeAmp * 0.50);
  float breezeZ =
    cos(worldP.y * 2.6 - worldP.x * 1.5 - breezePhase * 0.85) * breezeAmp +
    sin(worldP.y * 5.4 + worldP.x * 3.5 + breezePhase * 0.95) * (breezeAmp * 0.50);

  // 底面の仮評価から微細な表面うねりを得る（波打ち際リングの勾配も合算）
  vec3 rawNormal = normalize(vec3(
    -(dhdx * uNormalScale + breezeX + shorelineSlope.x),
    1.0,
    -(dhdy * uNormalScale + breezeZ + shorelineSlope.y)
  ));

  // 文字と部品のまわり（景色を弱める）と，部品が水面に落とす光．章の境目の路面の目印
  float textMask = 0.0;
  float glassGlow = 0.0;
  evalRects(cssPos, rawNormal.xz * 60.0, textMask, glassGlow);
  vec2 roadMark = evalRoadMark(cssPos, vUv);
  // 景色の濃さ：時刻の明かり（昼は少し控えめ）と，文字・部品のまわりの弱め
  float sceneStrength = uScene.x < -0.5 ? 0.0 : mix(0.55, 1.0, uLightsOn) * (1.0 - 0.82 * textMask);

  // 斜め見下ろし視点（画面上ほど浅い角度＝映り込みが強く，下ほど底がよく透ける）
  float viewX = -(vUv.x - 0.5) * 0.36 * clamp(aspect, 0.55, 1.75);
  float viewY = mix(0.58, 0.24, vUv.y);
  float viewZ = mix(0.76, 0.94, vUv.y);
  vec3 V = normalize(vec3(viewX, viewY, viewZ));

  // スネルの法則による底面への屈折レイ
  vec3 T = refract(-V, rawNormal, AIR_TO_WATER_IOR);
  vec2 refractOffset = T.xz * (uRefractionDepth / max(0.26, -T.y));
  vec2 refractedWorldP = worldP + refractOffset;

  vec3 color;
  float waveGrad = length(vec2(dhdx, dhdy));
  float slopeEnergy = clamp(waveGrad * 14.0, 0.0, 1.0);

  if (uThemeDark > 0.5) {
    // ===== ダークモード：夜の濡れたアスファルト水溜まり（現行のお気に入り質感を維持）=====
    vec3 substrateColor;
    float microBump;
    float extraMask;
    evalWetAsphalt(refractedWorldP, substrateColor, microBump, extraMask);
    vec4 scene = sceneStrength > 0.01 ? sampleSceneReflection(vUv, rawNormal.xz * 0.06, extraMask, aspect, uTimeSec) : vec4(0.0);
    // 章の境目の路面の目印（濡れた白い塗料と，鉄のふた）
    substrateColor = mix(substrateColor, vec3(0.42, 0.42, 0.41), roadMark.x * 0.32);
    substrateColor *= 1.0 - roadMark.y;

    vec3 N = normalize(vec3(
      rawNormal.x + microBump * 0.065,
      rawNormal.y,
      rawNormal.z - microBump * 0.052
    ));

    float caustic = pow(clamp(convergence * 6.4, 0.0, 1.0), 1.35);
    substrateColor += uSpecularColor * caustic * 0.075 * (0.45 + 0.55 * extraMask);

    float NdotV = clamp(dot(N, V), 0.0, 1.0);
    float schlick = WATER_F0 + (1.0 - WATER_F0) * pow(1.0 - NdotV, 5.0);
    float filmBoost = mix(0.68, 1.05, extraMask);
    float fresnel = clamp(mix(uFresnelMin, uFresnelMax, clamp(schlick * 3.1, 0.0, 1.0)) * filmBoost, 0.06, 0.90);

    vec3 R = reflect(-V, N);
    R.y = max(0.02, R.y);
    vec3 reflection = sampleSkyReflection(R, uTimeSec);

    color = mix(substrateColor, reflection, fresnel);
    // 章ごとの景色の映り込み（光は足し，高架の影は沈める）と，部品が水面に落とす光
    // 建物の壁は空の映り込みをさえぎって暗く，明かりは足す（水の深さは sampleSceneReflection が見る）
    float mirrorDark = mix(0.6, 1.0, fresnel);
    color *= 1.0 - scene.a * 0.6 * sceneStrength;
    color += scene.rgb * mirrorDark * sceneStrength * 0.8;
    color += mix(vec3(0.9, 0.93, 1.0), uWorldAccents[3], 0.2) * glassGlow * 0.06 * mirrorDark;
    vec3 glints = evalSpecularGlints(N, V, uSpecularRoughness);
    color += glints * (0.38 + 0.82 * slopeEnergy) * (1.0 - 0.55 * textMask);
    // 枠のない文字の後ろだけ水面を静かに沈め，反射の光と文字がぶつからないようにする
    color = mix(color, vec3(0.032, 0.036, 0.048), textMask * 0.28);

    if (uUseFloat > 0.5 && cState.z > 0.02) {
      int idx = int(clamp(floor(cState.w * 4.0), 0.0, 3.0));
      vec3 dropTint = uWorldAccents[0];
      if (idx == 1) dropTint = uWorldAccents[1];
      else if (idx == 2) dropTint = uWorldAccents[2];
      else if (idx == 3) dropTint = uWorldAccents[3];
      float dropFlash = cState.z * cState.z;
      color += mix(uSpecularColor, dropTint, 0.35) * dropFlash * 0.38;
    }

    if (ringCrest > 0.005) {
      vec3 rimTint = mix(uSpecularColor, uWorldAccents[3], 0.36);
      color += rimTint * ringCrest * 0.42;
    }
  } else {
    // ===== ライトモード：ダークモードと同一構造のペールシルバー連続濡れ路面 =====
    // 全面が途切れず濡れた 1 枚の路面（浅深の waterFilm）＋5 箇所の縦長光柱＋4 区間ムード＋細い電線＋
    // 粘土影（rimShadow）のない透明な波紋光学（GGX 純白照り返し＋コースティクス＋淡スレート屈折陰影）で合成する．
    vec3 substrateColor;
    float microBump;
    float extraMask;
    evalWetPalePavement(refractedWorldP, substrateColor, microBump, extraMask);
    vec4 scene = sceneStrength > 0.01 ? sampleSceneReflection(vUv, rawNormal.xz * 0.06, extraMask, aspect, uTimeSec) : vec4(0.0);
    // 章の境目の路面の目印（白い塗料はより白く，鉄のふたは墨色）
    substrateColor = mix(substrateColor, vec3(0.97), roadMark.x * 0.4);
    substrateColor = mix(substrateColor, vec3(0.42, 0.44, 0.48), roadMark.y);

    vec3 N = normalize(vec3(
      rawNormal.x + microBump * 0.068,
      rawNormal.y,
      rawNormal.z - microBump * 0.054
    ));

    // 波の峰に集まる明るいコースティクスと，谷の澄んだペールスレート屈折陰影（濁った粘土影は使わない）
    float caustic = pow(clamp(convergence * 6.8, 0.0, 1.0), 1.32);
    float trough = pow(clamp(-convergence * 5.8, 0.0, 1.0), 1.28);
    substrateColor = mix(substrateColor, substrateColor * vec3(0.89, 0.92, 0.965), trough * 0.42);
    substrateColor += vec3(1.0, 0.995, 0.985) * caustic * 0.16 * (0.45 + 0.55 * extraMask);

    // ダークと同一の Schlick フレネル＋水膜厚みブースト（深い水膜は鏡面反射を強め，浅い石肌との対比を作る）
    float NdotV = clamp(dot(N, V), 0.0, 1.0);
    float schlick = WATER_F0 + (1.0 - WATER_F0) * pow(1.0 - NdotV, 5.0);
    float filmBoost = mix(0.60, 1.08, extraMask);
    float fresnel = clamp(mix(uFresnelMin, uFresnelMax, clamp(schlick * 3.1, 0.0, 1.0)) * filmBoost, 0.08, 0.90);

    vec3 R = reflect(-V, N);
    R.y = max(0.02, R.y);
    vec3 reflection = sampleSkyReflection(R, uTimeSec);

    color = mix(substrateColor, reflection, fresnel);
    // 章ごとの景色の映り込み：淡い面の上では，光の色で染め，高架の影は灰色に沈める
    float mirrorLight = mix(0.65, 1.0, fresnel);
    float sceneLum = dot(scene.rgb, vec3(0.2126, 0.7152, 0.0722));
    vec3 sceneTint = scene.rgb / max(0.001, max(scene.r, max(scene.g, scene.b)));
    color = mix(color, color * vec3(0.8, 0.82, 0.86), scene.a * 0.55 * sceneStrength);
    color = mix(color, mix(sceneTint, vec3(1.0), 0.1) * 0.9, clamp(sceneLum * 1.0 * sceneStrength * mirrorLight, 0.0, 0.72));
    color = mix(color, vec3(1.0), glassGlow * 0.1 * mirrorLight);

    // ダークと同じ鋭い GGX 鏡面ハイライト：濡れた微細石肌の繊細なきらめき＋波の肩の純白ハイライト
    vec3 glints = evalSpecularGlints(N, V, uSpecularRoughness);
    color += glints * (0.34 + 1.02 * slopeEnergy) * (1.0 - 0.55 * textMask);
    // 急な波面の屈折縁に澄んだ涼色の立体差をごく繊細に添え，白基調でも同心円波紋がくっきり読めるようにする
    color = mix(color, color * vec3(0.92, 0.945, 0.98), trough * 0.22);
    // 枠のない文字の後ろだけ反射と陰影を淡く和らげ，白地寄りの可読性を保つ
    color = mix(color, vec3(0.935, 0.942, 0.958), textMask * 0.36);

    // 雨粒着水時のほのかな世界色＋純白フラッシュ（ダークと同一の 4 色パレット挙動）
    if (uUseFloat > 0.5 && cState.z > 0.02) {
      int idx = int(clamp(floor(cState.w * 4.0), 0.0, 3.0));
      vec3 dropTint = uWorldAccents[0];
      if (idx == 1) dropTint = uWorldAccents[1];
      else if (idx == 2) dropTint = uWorldAccents[2];
      else if (idx == 3) dropTint = uWorldAccents[3];
      float dropFlash = cState.z * cState.z;
      color = mix(color, mix(vec3(1.0), dropTint, 0.24), clamp(dropFlash * 0.46, 0.0, 0.56));
    }

    // Hero → 水溜まりの波打ち際リング（ダークと同構造の光の波頭＋ほんのり信頼の青）
    if (ringCrest > 0.005) {
      color = mix(color, mix(vec3(1.0), uWorldAccents[3], 0.26), clamp(ringCrest * 0.34, 0.0, 0.44));
      color += vec3(0.16) * ringCrest;
    }
  }

  if (flashGlow > 0.005) {
    vec3 flashTint = mix(uSpecularColor, uWorldAccents[3], 0.28);
    color += flashTint * flashGlow * (uThemeDark > 0.5 ? 0.92 : 0.62);
  }

  // 穏やかなトーンマッピング（白飛びを防ぎ，写真らしい階調を保つ）
  color = color / (1.0 + max(vec3(0.0), color - 0.92) * 0.45);
  color = clamp(color, 0.0, 1.0);

  // Premultiplied alpha 出力（展開リングの外側は完全透過にして Hero の空の弧をそのまま見せる）
  float finalAlpha = clamp(max(revealAlpha, flashGlow * 0.85), 0.0, 1.0);
  // 路地の終わり：フッター（軒下の乾いた地面）の手前に，揺れる水際と薄い波の泡
  if (uFooterEdge > 0.0) {
    float edgePx = (vUv.y - uFooterEdge) * uViewportSize.y;
    float shorePx = 10.0 + 5.0 * sin(cssPos.x * 0.024 + uTimeSec * 1.2) + 3.0 * sin(cssPos.x * 0.063 - uTimeSec * 0.8);
    if (uReduced > 0.5) shorePx = 10.0;
    float wet = smoothstep(shorePx - 1.5, shorePx + 2.5, edgePx);
    float foam = exp(-pow((edgePx - shorePx - 2.0) / 3.5, 2.0));
    color = uThemeDark > 0.5 ? color + vec3(0.55, 0.58, 0.62) * foam * 0.5 : mix(color, vec3(1.0), foam * 0.7);
    finalAlpha *= max(wet, foam * 0.8);
  }
  fragColor = vec4(color * finalAlpha, finalAlpha);
}
`;

// 章ごとに水溜まりへ映る路地の景色を，画面の半分ほどの解像度のテクスチャへ描くシェーダー（2026-12-02）．
// 本体のシェーダーは，これを波でゆがめ，水の深さに応じてぼかし，縦に伸ばして映す（深い水溜まりは鏡のように，浅い所は筋に）．
// 水溜まりを見下ろすと，両側の建物が画面の端（足もと）から中央（屋上）へ向かって映り，その間に夜の空が見える．
// 建物は 3 種類（集合住宅・雑居ビル・低い木造）で，窓の中身（ブラインド・カーテン・部屋の人影）・ベランダ・室外機・配管・
// 非常階段・1 階の店やシャッター・屋上の給水塔とアンテナまで描く．通りには電柱・電線・街灯・傘の人が重なる．
// ユーザーが「ただの図形」「ぼやかしただけで単調」「反射しているもの自体をもっと作り込んで」と指摘したため，ここまで描き込む．
// 出力 rgb：光（半分にして入れる），a：暗く沈める量（建物の壁・高架の影・人の影）
export const PUDDLE_SCENE_FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

// x：景色 A，y：景色 B，z：混ぜ具合，w：流れ（スクロールで上から下へ）
uniform vec4 uScene;
uniform float uTimeSec;
uniform vec2 uViewportSize;
// テクスチャの 1 画素の大きさ（画面の高さを 1 とした単位）
uniform float uPixel;

const float SCENE_PERIOD = 1.15;
const float HALF_PERIOD = 0.575;
// 片側の建物の数（1 周期あたり）
const float SEGMENTS = 4.0;
// 電柱の間隔（片側に 1 周期 2 本）
const float POLE_SPACING = 0.575;
// 壁の暗さ（a に入れる量）
const float WALL_SHADE = 0.62;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x), mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm2s(vec2 p) {
  return valueNoise(p) * 0.65 + valueNoise(p * 2.13 + 7.1) * 0.35;
}
float sdBox(vec2 p, vec2 b) {
  vec2 q = abs(p) - b;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
}
float sdSeg(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / max(1e-6, dot(ba, ba)), 0.0, 1.0);
  return length(pa - ba * h);
}
float fill(float d, float aa) {
  return smoothstep(aa, -aa, d);
}
// 細い線の縞（周期 period の中で幅 width の線）．画素より細いときは薄くなる
float stripes(float x, float period, float width, float aa) {
  return fill(abs(fract(x / period + 0.5) - 0.5) * period - width, aa);
}
// 重ねる：下の光を cover だけ隠して光を足し，暗さは濃いほうを取る
void over(inout vec4 acc, vec3 light, float cover, float shade) {
  acc.rgb = acc.rgb * (1.0 - clamp(cover, 0.0, 1.0)) + light;
  acc.a = max(acc.a, shade);
}

// ぼかした字の列（0〜1）．看板は地面と水平に映るので，字の形は描かず，字の並ぶ所が帯のようにぼんやり色づくだけにする
// （2026-12-03．ユーザー指定「文字があるのが分からないくらいぼかす」）．a：列の向きの位置（0〜1），c：列と直角の向き（-1〜1）
float blurredText(float a, float c, float seed) {
  float column = smoothstep(1.0, 0.15, abs(c));
  float ends = smoothstep(0.0, 0.15, a) * smoothstep(1.0, 0.85, a);
  float rhythm = 0.7 + 0.3 * valueNoise(vec2(a * 2.5 + seed * 7.0, seed));
  return column * ends * rhythm;
}

// 日本の看板の色の組み合わせ（地・字・帯）．pal 0：雑居ビル，1：飲み屋街，2：繁華街（電器屋・カラオケ・パチンコ）
void signColors(float h, int pal, out vec3 bg, out vec3 ink, out vec3 band) {
  int i = int(floor(h * 6.0));
  vec3 white = vec3(0.97, 0.96, 0.92);
  if (pal == 1) {
    vec3 bgs[6] = vec3[6](white, white, vec3(0.85, 0.1, 0.08), vec3(1.0, 0.92, 0.7), vec3(0.06), white);
    vec3 inks[6] = vec3[6](vec3(0.8, 0.06, 0.05), vec3(0.08), white, vec3(0.1), white, vec3(0.12, 0.16, 0.42));
    vec3 bands[6] = vec3[6](vec3(0.8, 0.06, 0.05), vec3(0.8, 0.06, 0.05), vec3(0.08), vec3(0.45, 0.22, 0.1), vec3(0.8, 0.06, 0.05), vec3(0.12, 0.16, 0.42));
    bg = bgs[i]; ink = inks[i]; band = bands[i];
  } else if (pal == 2) {
    vec3 bgs[6] = vec3[6](vec3(1.0, 0.22, 0.6), vec3(0.1, 0.8, 0.9), vec3(1.0, 0.85, 0.1), vec3(0.9, 0.1, 0.1), vec3(0.15, 0.35, 0.95), white);
    vec3 inks[6] = vec3[6](white, white, vec3(0.85, 0.1, 0.1), vec3(1.0, 0.9, 0.3), white, vec3(0.85, 0.1, 0.1));
    vec3 bands[6] = vec3[6](vec3(1.0, 0.85, 0.1), vec3(0.15, 0.35, 0.95), vec3(0.85, 0.1, 0.1), white, vec3(0.1, 0.8, 0.9), vec3(0.15, 0.35, 0.95));
    bg = bgs[i]; ink = inks[i]; band = bands[i];
  } else {
    vec3 bgs[6] = vec3[6](white, vec3(1.0, 0.85, 0.12), vec3(0.85, 0.1, 0.08), vec3(0.12, 0.32, 0.8), vec3(0.06, 0.52, 0.3), vec3(0.07));
    vec3 inks[6] = vec3[6](vec3(0.1, 0.15, 0.4), vec3(0.08), white, white, white, vec3(1.0, 0.85, 0.2));
    vec3 bands[6] = vec3[6](vec3(0.85, 0.1, 0.08), vec3(0.08), vec3(1.0, 0.85, 0.12), white, white, vec3(1.0, 0.5, 0.1));
    bg = bgs[i]; ink = inks[i]; band = bands[i];
  }
}

// 雑居ビルの縦長の袖看板：金属の枠の中に，テナントごとの区画が 3〜5 段重なる．区画ごとに地の色・上の色の帯・丸いマーク・
// ぼかした縦書きの店名が違い，ときどき空きテナント（灯りのない白っぽい板）がある．中の蛍光管で光る
vec4 tenantSign(vec2 p, vec2 center, vec2 halfSize, float seed, int pal, float aa) {
  vec2 q = p - center;
  float box = sdBox(q, halfSize);
  if (box > 0.03) return vec4(0.0);
  float inside = fill(box, aa);
  float n = 3.0 + floor(hash12(vec2(seed, 1.0)) * 3.0);
  float a = clamp((halfSize.y - q.y) / (halfSize.y * 2.0), 0.0, 0.9999);
  float idx = floor(a * n);
  float la = fract(a * n);
  float panelH = halfSize.y * 2.0 / n;
  float h = hash12(vec2(seed, idx + 3.0));
  vec3 bg, ink, band;
  signColors(h, pal, bg, ink, band);
  float c = q.x / halfSize.x;
  vec3 col = bg;
  // 上の色の帯
  float hasBand = step(0.35, fract(h * 5.0));
  col = mix(col, band, step(la, 0.13) * hasBand);
  // 丸いマーク（店の印）
  float hasLogo = step(0.55, fract(h * 11.0));
  float logo = fill(length(vec2(q.x, (la - 0.27) * panelH)) - halfSize.x * 0.5, aa) * hasLogo;
  col = mix(col, band, logo * 0.85);
  // ぼかした縦書きの店名
  float textFrom = hasLogo > 0.5 ? 0.42 : (hasBand > 0.5 ? 0.18 : 0.08);
  col = mix(col, ink, blurredText((la - textFrom) / (0.95 - textFrom), c / 0.55, h * 13.0) * 0.45);
  // 中の蛍光管の明るさのむら
  col *= 0.86 + 0.14 * cos(c * 1.5);
  // 空きテナント
  if (hash12(vec2(seed, idx + 9.0)) < 0.12) col = vec3(0.16, 0.16, 0.15);
  // 金属の枠と区画の仕切り
  float divider = fill(min(la, 1.0 - la) * panelH - 0.0011, aa);
  float frame = fill(abs(box + 0.0014) - 0.0014, aa);
  col *= 1.0 - max(divider, frame) * 0.85;
  vec3 light = col * inside;
  light += bg * exp(-max(box, 0.0) / 0.012) * (1.0 - inside) * 0.14;
  return vec4(light, inside * 0.3);
}

// 横長の看板（店の正面の看板）：地の色に，下の 2 本の色の帯，左の丸いマーク，ぼかした横書きの店名．
// q の x が長い向き．hs は半分の大きさ
vec4 fasciaSign(vec2 q, vec2 hs, float seed, int pal, float aa) {
  float box = sdBox(q, hs);
  if (box > 0.03) return vec4(0.0);
  float inside = fill(box, aa);
  float h = hash12(vec2(seed, 21.0));
  vec3 bg, ink, band;
  signColors(h, pal, bg, ink, band);
  float a = (q.x + hs.x) / (hs.x * 2.0);
  float c = q.y / hs.y;
  vec3 col = bg;
  col = mix(col, band, step(c, -0.62));
  col = mix(col, ink, step(abs(c + 0.47), 0.07) * step(0.5, fract(h * 7.0)));
  float logo = fill(length(vec2(q.x + hs.x - hs.y * 1.1, q.y - hs.y * 0.12)) - hs.y * 0.55, aa);
  col = mix(col, band, logo * 0.85);
  col = mix(col, ink, blurredText((a - (hs.y * 2.2) / (hs.x * 2.0)) / 0.8, (c - 0.15) / 0.42, h * 9.0) * 0.45);
  col *= (0.88 + 0.12 * cos(c * 1.4)) * (1.0 - fill(abs(box + 0.0012) - 0.0012, aa) * 0.85);
  vec3 light = col * inside;
  light += bg * exp(-max(box, 0.0) / 0.012) * (1.0 - inside) * 0.14;
  return vec4(light, inside * 0.3);
}

// 看板の縁に並ぶ電球（繁華街の看板．順に点いて光が流れる）．hs は看板の半分の大きさ．返り値：光の量
float bulbBorder(vec2 q, vec2 hs, float spacing, float t, float aa) {
  float side = abs(q.x) - hs.x - 0.0035;
  float k = floor(q.y / spacing);
  float along = (fract(q.y / spacing) - 0.5) * spacing;
  float bulb = fill(length(vec2(side, along)) - 0.0016, aa) * step(abs(q.y), hs.y);
  float on = mod(k + floor(t * 6.0), 3.0) < 1.0 ? 1.0 : 0.35;
  return bulb * on;
}

// 通りの上の夜空：街の明かりを映した低い雲（屋根の並びに近いほど明るい）．tint は章の街の明かりの色
vec3 skyGlow(vec2 p, float hw, float W, float cell, float t, vec3 tint) {
  float edge = clamp(abs(p.x) / max(0.05, hw - W * 0.5), 0.0, 1.0);
  // 通りの中央（本文の文字が浮かぶ所）は暗いまま，屋根の並びの近くだけ明るい
  float glow = 0.08 + 0.92 * edge * edge * edge;
  float gy = p.y + cell * SCENE_PERIOD;
  vec2 q = vec2(p.x * 3.4, gy * 1.7 + t * 0.012);
  float cloud = smoothstep(0.3, 0.85, fbm2s(q) * 0.7 + fbm2s(q * 2.7 + 3.0) * 0.3);
  return tint * glow * (0.35 + 0.9 * cloud) * 0.085;
}

// 奥に見える遠くの明かり（信号・車の灯り・遠くの窓）．中央の通りの奥に小さく
vec3 farLights(vec2 p, float hw, float cell, float t, float aa) {
  vec2 g = vec2(p.x / 0.05, (p.y + HALF_PERIOD) / 0.07);
  vec2 id = floor(g);
  vec2 f = fract(g) - 0.5;
  float h = hash12(id + cell * 13.0);
  if (h < 0.84) return vec3(0.0);
  float r = length(f * vec2(0.05, 0.07)) / (0.003 + 0.004 * hash12(id + 1.0));
  vec3 tone = h > 0.97 ? vec3(1.0, 0.25, 0.2) : (h > 0.95 ? vec3(0.3, 1.0, 0.55) : (h > 0.9 ? vec3(1.0, 0.72, 0.4) : vec3(0.85, 0.9, 1.0)));
  float twinkle = 0.75 + 0.25 * sin(t * (1.0 + h * 2.0) + h * 30.0);
  return tone * exp(-r * r) * twinkle * 0.4;
}

// 1 つの窓の中身．f：窓の中心からの位置（x は高さの向き，y は通りの向き），hs：窓の半分の大きさ
// 点いている窓は，ブラインド・カーテン・部屋の灯り（人や鉢植えの影）・障子のどれか．消えている窓は向かいの明かりを淡く映す
vec3 windowPane(vec2 f, vec2 hs, float h, float lit, vec3 tone, float t, float aa) {
  float glass = fill(sdBox(f, hs) + 0.0010, aa);
  if (glass <= 0.0) return vec3(0.0);
  vec2 n = clamp(f / hs, -1.0, 1.0);
  vec3 col;
  if (lit < 0.5) {
    float streak = smoothstep(0.35, 0.0, abs(fract((n.y * 0.5 - n.x * 0.3) * 0.5 + h * 5.0) - 0.5));
    col = vec3(0.04, 0.045, 0.07) * (0.7 + 0.3 * n.x) + vec3(0.03, 0.032, 0.04) * streak;
  } else {
    float style = fract(h * 7.31);
    // 部屋の電灯からの明るさのむら
    vec2 dl = n - vec2(0.55, (fract(h * 3.7) - 0.5) * 1.2);
    col = tone * (0.5 + 0.5 * exp(-dot(dl, dl) * 1.1));
    if (style < 0.28) {
      // ブラインド：羽根の縞のすき間から光．下ろした高さは窓ごとに違い，その下は部屋が見える
      float lowered = mix(-1.0, 0.5, fract(h * 11.3));
      float slat = 0.4 + 0.6 * (1.0 - stripes(f.x, 0.0056, 0.0012, aa));
      col *= mix(1.0, slat, step(lowered, n.x));
    } else if (style < 0.55) {
      // カーテン：左右の布のひだと，合わせ目のすき間からこぼれる部屋の光
      float gapW = 0.06 + 0.3 * fract(h * 5.9);
      float gapC = (fract(h * 2.3) - 0.5) * 0.8;
      float folds = 0.7 + 0.3 * sin(f.y / 0.0034 + sin(f.x * 300.0) * 0.6);
      vec3 cloth = step(0.5, fract(h * 17.0)) > 0.5 ? vec3(1.0, 0.88, 0.7) : (step(0.75, fract(h * 23.0)) > 0.5 ? vec3(1.0, 0.62, 0.55) : vec3(0.85, 0.92, 1.0));
      float open = 1.0 - smoothstep(gapW, gapW + 0.1, abs(n.y - gapC));
      col = mix(col * cloth * folds * 0.55, col * 1.15, open);
    } else if (style < 0.86) {
      // 部屋が見える窓：人の影（頭と肩．ゆっくり動く）か，窓辺の鉢植え．天井に近いほど明るい
      float who = fract(h * 13.7);
      if (who < 0.5) {
        vec2 c = vec2(-0.15, (fract(h * 29.0) - 0.5) * 1.0 + sin(t * 0.25 + h * 20.0) * 0.15);
        vec2 q = (n - c) * hs;
        float headD = length(q - vec2(hs.x * 0.2, 0.0)) - hs.x * 0.24;
        float shoulders = sdBox(q - vec2(-hs.x * 0.45, 0.0), vec2(hs.x * 0.42, hs.x * 0.42)) - hs.x * 0.12;
        col *= 1.0 - fill(min(headD, shoulders), aa) * 0.85;
      } else if (who < 0.75) {
        vec2 lq = (n - vec2(-0.75, (fract(h * 31.0) - 0.5) * 1.2)) * vec2(1.0, 1.5);
        float leaves = length(lq) - 0.5 - 0.16 * sin(atan(lq.y, lq.x) * 7.0 + h * 9.0);
        col *= 1.0 - fill(leaves * hs.x, aa) * 0.75;
      }
      col *= 0.8 + 0.4 * smoothstep(0.2, 0.95, n.x);
    } else {
      // 障子・すりガラス：細い桟の格子と，紙越しのやわらかい光
      float grid = max(stripes(f.x, hs.x * 0.66, 0.0006, aa), stripes(f.y, hs.y * 0.5, 0.0006, aa));
      col = tone * vec3(1.0, 0.9, 0.78) * (0.75 + 0.1 * valueNoise(f * 900.0)) * (1.0 - grid * 0.6);
    }
    // テレビの青いちらつき
    if (fract(h * 41.0) > 0.9) col = mix(col, vec3(0.4, 0.55, 1.0) * (0.45 + 0.55 * valueNoise(vec2(t * 4.0, h * 50.0))), 0.6);
  }
  // 引き違いの窓の召し合わせ（真ん中の縦の枠）
  col *= 1.0 - fill(abs(f.y) - 0.0007, aa) * 0.75;
  return col * glass;
}

// 屋上の影（給水塔・アンテナ・手すり・塔屋）．r.x は屋上からの高さ，r.y は通りの向き．返り値：さえぎる量
float rooftop(vec2 r, float kind, float sd, float halfLen, float aa) {
  if (kind > 1.5 || abs(r.y) > halfLen) return 0.0;
  float c = 0.0;
  // 手すり（上の横棒と支柱）
  c = max(c, fill(abs(r.x - 0.007) - 0.0008, aa));
  c = max(c, stripes(r.y, 0.012, 0.0007, aa) * step(0.0, r.x) * step(r.x, 0.007));
  // 給水塔（脚の上の箱）
  if (sd > 0.3) {
    float v0 = (hash12(vec2(sd, 3.0)) - 0.5) * halfLen * 1.2;
    c = max(c, fill(sdBox(r - vec2(0.021, v0), vec2(0.011, 0.012)) - 0.002, aa));
    c = max(c, fill(abs(abs(r.y - v0) - 0.009) - 0.0009, aa) * step(r.x, 0.012));
  }
  // テレビのアンテナ（柱と 3 本の横の素子）
  if (fract(sd * 7.0) > 0.35) {
    float v1 = (fract(sd * 13.0) - 0.5) * halfLen * 1.5;
    c = max(c, fill(abs(r.y - v1) - 0.0007, aa) * step(r.x, 0.044));
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      float hx = 0.03 + fi * 0.006;
      c = max(c, fill(sdBox(r - vec2(hx, v1), vec2(0.0006, 0.009 - fi * 0.002)), aa));
    }
  }
  // 塔屋（階段の出口の小さな箱）
  if (kind > 0.5) {
    float v2 = halfLen * (fract(sd * 5.0) > 0.5 ? 0.6 : -0.6);
    c = max(c, fill(sdBox(r - vec2(0.012, v2), vec2(0.012, 0.022)), aa));
  }
  return c * step(-0.001, r.x);
}

// 左右の建物の並び．s は -1（左）か 1（右）．u は画面の端（建物の足もと）から通りの中央（屋上）への距離．
// 建物は 3 種類：0 集合住宅（ベランダの手すり・室外機・洗濯物），1 雑居ビル（ブラインドの窓・配管・室外機・非常階段），2 低い木造（格子・瓦の軒）．
// 1 階は灯りのついた店・閉まったシャッター・格子戸のどれか．oldShare は木造の割合．
// 返り値 rgb：光，a：さえぎる量．depth は屋上までの距離，segY は建物の中心，segSeed は建物ごとの種
vec4 facade(vec2 p, float s, float hw, float W, float cell, float seed, float litShare, float oldShare, vec3 warm, vec3 cool, float t, float aa, out float depth, out float segY, out float segSeed) {
  float u = hw - s * p.x;
  float segLen = SCENE_PERIOD / SEGMENTS;
  float seg = floor((p.y + HALF_PERIOD) / segLen);
  segY = (seg + 0.5) * segLen - HALF_PERIOD;
  segSeed = hash12(vec2(seg + cell * 4.0, s * 7.0 + seed));
  float kh = hash12(vec2(segSeed * 13.0, seed + 1.0));
  float kind = kh < oldShare ? 2.0 : (kh < oldShare + (1.0 - oldShare) * 0.5 ? 0.0 : 1.0);
  depth = kind > 1.5 ? W * (0.42 + 0.14 * segSeed) : W * (0.72 + 0.28 * segSeed);
  if (u > depth + 0.05) return vec4(0.0);
  float v = p.y - segY;
  float halfLen = segLen * 0.5 - 0.0035;
  float bodyMask = fill(abs(v) - halfLen, aa);
  float mass = fill(u - depth, aa) * bodyMask;
  float roof = rooftop(vec2(u - depth, v), kind, segSeed, halfLen, aa);
  // 建物のすき間（奥の暗い路地）
  float gapMask = (1.0 - bodyMask) * fill(u - depth * 0.9, aa) * 0.85;
  if (mass < 0.001) return vec4(0.0, 0.0, 0.0, max(roof, gapMask));

  // 壁：通りの明かりを受けて足もとほど明るい．素材ごとの色と，雨が流れた縦の筋
  vec3 wallTone = kind > 1.5 ? vec3(0.55, 0.38, 0.24) : (kind < 0.5 ? vec3(0.5, 0.5, 0.53) : vec3(0.47, 0.43, 0.4));
  float streaks = 0.7 + 0.3 * valueNoise(vec2(u * 35.0, v * 260.0 + segSeed * 9.0));
  vec3 light = (wallTone * (0.022 + 0.07 * exp(-u / 0.05)) + warm * 0.022 * exp(-u / 0.12)) * streaks;
  float groundH = kind > 1.5 ? 0.062 : 0.058;
  float floorH = kind > 1.5 ? 0.05 : (kind < 0.5 ? 0.044 : 0.038);
  float fu = u - groundH;
  // 階の境目（床の縁がわずかに光を拾う）
  light += wallTone * stripes(fu, floorH, 0.0011, aa) * step(0.0, fu) * 0.06;

  if (fu > 0.0 && u < depth - 0.006) {
    // 上の階：窓が並ぶ
    float fi = floor(fu / floorH);
    float fx = fu - (fi + 0.5) * floorH;
    float bayTarget = kind < 0.5 ? 0.052 : (kind < 1.5 ? 0.032 : 0.044);
    float nb = max(1.0, floor(halfLen * 2.0 / bayTarget));
    float bayW = halfLen * 2.0 / nb;
    float bi = clamp(floor((v + halfLen) / bayW), 0.0, nb - 1.0);
    float fy = v + halfLen - (bi + 0.5) * bayW;
    vec2 id = vec2(fi, bi) + segSeed * 37.0 + seed;
    float hId = hash12(id);
    // 窓は 10 秒ほどで点いたり消えたりする（1 つずつ）
    float flip = floor(t / 11.0 + hash12(id + 4.0) * 7.0);
    float lit = step(1.0 - litShare, hash12(id + flip * 0.37));
    vec3 tone = mix(warm, cool, step(0.62, hash12(id + 1.7)));
    vec2 hs = kind < 0.5 ? vec2(floorH * 0.36, bayW * 0.38) : (kind < 1.5 ? vec2(floorH * 0.3, bayW * 0.34) : vec2(floorH * 0.26, bayW * 0.38));
    vec2 wc = vec2(fx - (kind < 0.5 ? floorH * 0.08 : 0.0), fy);
    float winBox = sdBox(wc, hs);
    float winMask = fill(winBox, aa);
    light = mix(light, windowPane(wc, hs, hId, lit, tone, t, aa), winMask);
    // 窓の下の台（窓の光を受ける）と，壁にこぼれる光
    light += tone * lit * fill(sdBox(wc + vec2(hs.x + 0.0018, 0.0), vec2(0.0009, hs.y + 0.0015)), aa) * 0.16;
    light += tone * lit * exp(-max(winBox, 0.0) / 0.004) * (1.0 - winMask) * 0.07;
    if (kind < 0.5) {
      // 集合住宅のベランダ：すりガラスの板か手すりの子越しに部屋の光．上の手すりは光を拾い，上の床の裏は暗い
      float railTop = -floorH * 0.5 + floorH * 0.36;
      float rail = step(-floorH * 0.5 + 0.0015, fx) * step(fx, railTop);
      if (segSeed > 0.5) {
        vec3 frosted = tone * lit * 0.22 + vec3(0.05, 0.055, 0.065);
        light = mix(light, frosted * (0.85 + 0.15 * valueNoise(vec2(fx, fy) * 400.0)), rail * 0.9);
      } else {
        light *= 1.0 - rail * stripes(fy, 0.0045, 0.0009, aa) * 0.8;
      }
      light += (vec3(0.05) + tone * lit * 0.12) * fill(abs(fx - railTop) - 0.001, aa);
      light *= 1.0 - fill(abs(fx - floorH * 0.5) - 0.0022, aa) * 0.7;
      // 室外機（箱と丸いファンの網）
      vec2 aq = vec2(fx + floorH * 0.5 - 0.0095, fy - bayW * 0.5 + 0.0095);
      float unitBox = fill(sdBox(aq, vec2(0.0075, 0.0078)), aa) * step(0.35, hash12(id + 6.0));
      float fan = fill(abs(length(aq - vec2(0.0, -0.0015)) - 0.0042) - 0.0008, aa);
      light = mix(light, (vec3(0.07, 0.075, 0.08) + tone * lit * 0.05) * (1.0 - fan * 0.6), unitBox);
      // 洗濯物（竿にかかったシャツやタオルの色）
      if (hash12(id + 8.0) > 0.72) {
        float cloth = step(fx, floorH * 0.38) * step(floorH * 0.02, fx) * step(0.42, abs(fract(fy / 0.008) - 0.5) * 2.0 + 0.3);
        vec3 c = 0.5 + 0.5 * cos(6.2831 * (hash12(vec2(floor(fy / 0.008), hId)) + vec3(0.0, 0.33, 0.67)));
        light = mix(light, c * (0.05 + tone * lit * 0.25), cloth * (1.0 - unitBox) * 0.9);
      }
    } else if (kind < 1.5) {
      // 雑居ビル：窓の脇の室外機と，縦に走る配管，ときどき非常階段
      vec2 aq = vec2(fx + floorH * 0.12, fy - hs.y - 0.0075);
      float unitBox = fill(sdBox(aq, vec2(0.0065, 0.0055)), aa) * step(0.6, hash12(id + 5.0));
      light = mix(light, vec3(0.06, 0.065, 0.07) * (1.0 - fill(abs(length(aq) - 0.0036) - 0.0007, aa) * 0.6), unitBox);
      if (segSeed > 0.62) {
        float sv = v - (halfLen - 0.018);
        float dir = mod(fi, 2.0) < 1.0 ? 1.0 : -1.0;
        float stair = fill(sdSeg(vec2(fx, sv), vec2(-floorH * 0.45, -0.012 * dir), vec2(floorH * 0.45, 0.012 * dir)) - 0.0012, aa);
        float landing = fill(abs(fx + floorH * 0.5) - 0.0012, aa) * step(abs(sv), 0.016);
        float railing = fill(abs(abs(sv) - 0.016) - 0.0007, aa);
        float fire = max(max(stair, landing), railing) * step(abs(sv), 0.017);
        light = mix(light, vec3(0.04) + vec3(0.06, 0.05, 0.045) * fire, fire * 0.9);
      }
    } else {
      // 低い木造：窓の前の木の格子
      light *= 1.0 - winMask * stripes(fy, 0.0042, 0.0009, aa) * 0.8;
    }
  }

  if (kind < 1.5) {
    // 縦に走る雨どい（光を少し拾う）
    float pv = halfLen * (fract(segSeed * 3.0) > 0.5 ? 0.9 : -0.9);
    float pipe = fill(abs(v - pv) - 0.0013, aa) * step(u, depth);
    light = mix(light, vec3(0.06, 0.06, 0.065) + wallTone * 0.04 * exp(-u / 0.08), pipe);
  } else {
    // 瓦の軒：屋根の縁に並ぶ瓦の段と，その下の暗い影
    float ru = depth - u;
    float tiles = step(ru, 0.016);
    float rows = stripes(ru, 0.0052, 0.0009, aa);
    float cols = stripes(v + step(0.5, fract(ru / 0.0104)) * 0.003, 0.006, 0.0007, aa);
    vec3 tile = vec3(0.08, 0.09, 0.11) * (1.0 - max(rows, cols) * 0.7) + vec3(0.05, 0.05, 0.06) * smoothstep(0.016, 0.0, ru);
    light = mix(light, tile, tiles);
    light *= 1.0 - fill(abs(ru - 0.018) - 0.0018, aa) * 0.8;
  }

  if (u < groundH) {
    // 1 階：灯りのついた店，閉まったシャッター，格子戸
    vec2 sq = vec2(u - groundH * 0.45, v);
    float shopH = hash12(vec2(segSeed, 77.0 + seed));
    if (kind > 1.5) {
      // 格子戸：細い格子越しの暖かい明かりと，上の鴨居
      float door = fill(sdBox(sq, vec2(groundH * 0.38, halfLen * 0.82)), aa);
      vec3 inner = vec3(1.0, 0.64, 0.34) * (0.45 + 0.45 * step(0.3, shopH)) * (0.75 + 0.25 * valueNoise(vec2(u, v) * 220.0));
      inner *= 1.0 - stripes(v, 0.0045, 0.001, aa) * 0.75;
      light = mix(light, inner * 0.8, door);
      light *= 1.0 - fill(abs(u - groundH * 0.86) - 0.0024, aa) * bodyMask * 0.85;
    } else if (shopH < litShare + 0.3) {
      // 灯りのついた店：天井の照明，棚に並ぶ商品，入口の枠，店の中の人の影
      vec3 shopTone = mix(warm, vec3(0.95, 0.98, 1.0), step(0.5, fract(shopH * 7.0)));
      float glassFront = fill(sdBox(sq, vec2(groundH * 0.4, halfLen * 0.88)), aa);
      vec2 gcell = vec2(u / 0.013, v / 0.011);
      vec2 gid = floor(gcell);
      vec2 gf = fract(gcell) - vec2(0.42, 0.5);
      vec3 goods = mix(0.55 + 0.45 * cos(6.2831 * (hash12(gid + segSeed * 9.0) + vec3(0.0, 0.33, 0.67))), vec3(1.0), 0.4);
      float shelf = stripes(u, 0.013, 0.001, aa);
      float item = step(0.35, hash12(gid + 3.0)) * step(abs(gf.y), 0.3 + 0.12 * hash12(gid + 5.0)) * step(abs(gf.x), 0.3) * step(u, groundH * 0.66);
      vec3 room = shopTone * (0.75 + 0.35 * smoothstep(groundH * 0.45, groundH * 0.82, u));
      room = mix(room, room * goods * 0.85, item * 0.7) * (1.0 - shelf * 0.35);
      room += shopTone * fill(abs(u - groundH * 0.78) - 0.0012, aa) * 0.5;
      float shopper = fill(min(length(vec2(u - groundH * 0.6, v - (fract(shopH * 9.0) - 0.5) * halfLen) / vec2(1.0, 1.0)) - 0.0045, sdBox(vec2(u - groundH * 0.36, v - (fract(shopH * 9.0) - 0.5) * halfLen), vec2(0.012, 0.006)) - 0.002), aa);
      room *= 1.0 - shopper * 0.85 * step(0.4, fract(shopH * 11.0));
      room *= 1.0 - stripes(v, halfLen * 0.5, 0.0009, aa) * 0.7;
      light = mix(light, room, glassFront);
      // 色の帯の庇（ひさし）か，店の正面の横長の看板
      if (fract(shopH * 3.0) <= 0.45) {
        vec4 fs = fasciaSign(vec2(v, u - groundH * 0.92), vec2(halfLen * 0.82, 0.0062), segSeed * 5.0 + seed, 0, aa);
        light = light * (1.0 - fs.a * 3.0) + fs.rgb * 0.9;
      } else {
        float awning = fill(abs(u - groundH * 0.93) - 0.0042, aa) * bodyMask;
        vec3 awn = mix(vec3(0.8, 0.15, 0.12), vec3(0.15, 0.4, 0.3), step(0.5, fract(shopH * 13.0)));
        awn = mix(awn, vec3(0.9), step(0.5, fract(v / 0.012)));
        light = mix(light, awn * 0.3, awning * 0.9);
      }
    } else {
      // 閉まったシャッター：横の溝が街灯の光を鈍く拾う
      float shutter = fill(sdBox(sq, vec2(groundH * 0.4, halfLen * 0.86)), aa);
      float ridges = 0.55 + 0.45 * (1.0 - stripes(u, 0.0046, 0.001, aa));
      vec3 metal = vec3(0.5, 0.52, 0.55) * ridges * (0.07 + 0.05 * (1.0 - u / groundH)) * (0.8 + 0.2 * valueNoise(vec2(u * 20.0, v * 300.0)));
      light = mix(light, metal, shutter);
    }
  }
  // 建物の角（通りの向きの端）は少し暗い
  light *= 0.8 + 0.2 * smoothstep(halfLen, halfLen - 0.012, abs(v));
  return vec4(light * mass, max(mass, max(roof, gapMask)));
}

// 電柱の位置（左右に 1 周期 2 本ずつ）
float poleY(float side, float j) {
  return -HALF_PERIOD + POLE_SPACING * (j + 0.25 + side * 0.5);
}
// 通りを横切る電線の高さ（左の電柱から右の電柱へ，たるみつき）
float crossWireY(float x, float span, float j) {
  float xx = clamp(x / span, -1.0, 1.0);
  float a = poleY(0.0, j);
  float b = poleY(1.0, j);
  return mix(a, b, xx * 0.5 + 0.5) - 0.03 * (1.0 - xx * xx);
}

// 通りに沿って張られた電線（電柱から電柱へたるむ）と，通りを横切る電線．返り値：さえぎる量
float wires(vec2 p, float hw, float uW, float aa) {
  float c = 0.0;
  for (int side = 0; side < 2; side++) {
    float s = side == 0 ? -1.0 : 1.0;
    float u = hw - s * p.x;
    float w = fract((p.y + HALF_PERIOD) / POLE_SPACING - 0.25 - float(side) * 0.5);
    float sag = 4.0 * w * (1.0 - w);
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      float lineU = uW + fi * 0.007 - sag * (0.008 + fi * 0.002);
      c = max(c, fill(abs(u - lineU) - 0.0006, aa));
    }
    // 太い通信線（低い位置）
    c = max(c, fill(abs(u - (uW - 0.022 - sag * 0.006)) - 0.0012, aa));
  }
  float span = hw - uW;
  for (int j = 0; j < 2; j++) {
    c = max(c, fill(abs(p.y - crossWireY(p.x, span, float(j))) - 0.0007, aa) * step(abs(p.x), span));
  }
  return c;
}

// 電柱（足もとから電線の上まで）・腕金と碍子・変圧器・住所の札・街灯．返り値 rgb：街灯の光，a：さえぎる量
vec4 utilityPole(vec2 p, float s, float hw, float py, float uW, vec3 lampTone, float seed, float aa) {
  float u = hw - s * p.x;
  float v = p.y - py;
  if (abs(v) > 0.09 || u > uW + 0.05) return vec4(0.0);
  vec2 uv = vec2(u, v);
  float poleH = uW + 0.016;
  float c = fill(abs(v) - mix(0.0042, 0.0026, clamp(u / poleH, 0.0, 1.0)), aa) * step(u, poleH);
  // 腕金と碍子
  float armU = uW + 0.009;
  c = max(c, fill(sdBox(vec2(u - armU, v), vec2(0.0015, 0.026)), aa));
  for (int i = 0; i < 3; i++) {
    c = max(c, fill(length(vec2(u - armU - 0.0035, v - (float(i) - 1.0) * 0.02)) - 0.0022, aa));
  }
  // 変圧器（柱の脇の円筒）
  c = max(c, fill(sdBox(uv - vec2(uW * 0.8, 0.0095), vec2(0.012, 0.0055)) - 0.0015, aa));
  // 街灯：柱から斜めに出た腕と，光る灯具
  vec2 a1 = vec2(uW * 0.58 + 0.022, -0.026);
  c = max(c, fill(sdSeg(uv, vec2(uW * 0.58, 0.0), a1) - 0.0012, aa));
  vec2 lq = uv - a1 - vec2(0.0, -0.007);
  float head = fill(sdBox(lq, vec2(0.0028, 0.008)), aa);
  vec3 light = lampTone * (head * 1.6 + exp(-dot(lq, lq) / 0.0008) * 0.3 + exp(-dot(lq, lq) / 0.00005) * 0.6);
  // 柱に巻いた住所の札と広告（街灯の光を受ける）
  float plate = fill(sdBox(uv - vec2(0.042, 0.0), vec2(0.013, 0.0046)), aa);
  vec3 plateTone = fract(seed * 3.3) > 0.5 ? vec3(0.25, 0.4, 0.85) : vec3(0.95, 0.85, 0.3);
  float plateInk = blurredText((u - 0.03) / 0.024, v / 0.003, seed * 9.0) * 0.6;
  light += plateTone * plate * (1.0 - plateInk * 0.8) * 0.16;
  c = max(c, plate);
  return vec4(light, c);
}

// 通りの共通の部分：空・遠くの明かり → 両側の建物 → 電線と電柱・街灯．各章はこの上に自分の明かりを重ねる．
// depths / segYs / segSeeds は左右（x が左，y が右）の建物の値（看板などを建物に付けるため）
vec4 street(vec2 p, float hw, float W, float cell, float t, float aa, float seed, float litShare, float oldShare, vec3 warm, vec3 cool, vec3 skyTint, vec3 lampTone, float wallGain, bool withWires, out vec2 depths, out vec2 segYs, out vec2 segSeeds) {
  vec4 acc = vec4(skyGlow(p, hw, W, cell, t, skyTint) + farLights(p, hw, cell, t, aa), 0.0);
  for (int side = 0; side < 2; side++) {
    float s = side == 0 ? -1.0 : 1.0;
    float depth, segY, segSeed;
    vec4 f = facade(p, s, hw, W, cell, seed, litShare, oldShare, warm, cool, t, aa, depth, segY, segSeed);
    over(acc, f.rgb * wallGain, f.a, f.a * WALL_SHADE);
    if (side == 0) { depths.x = depth; segYs.x = segY; segSeeds.x = segSeed; }
    else { depths.y = depth; segYs.y = segY; segSeeds.y = segSeed; }
  }
  if (withWires) {
    float uW = W * 0.6;
    float wc = wires(p, hw, uW, aa);
    over(acc, vec3(0.0), wc * 0.85, wc * 0.4);
    for (int side = 0; side < 2; side++) {
      float s = side == 0 ? -1.0 : 1.0;
      for (int j = 0; j < 2; j++) {
        vec4 pl = utilityPole(p, s, hw, poleY(float(side), float(j)), uW, lampTone, float(side) * 2.0 + float(j) + cell * 4.0, aa);
        over(acc, pl.rgb, pl.a * 0.92, pl.a * 0.7);
      }
    }
  }
  return acc;
}

// 提灯（竹の骨の筋・上下の黒い枠・ぼかした墨の字）．tone は紙の色
vec4 lantern(vec2 p, vec2 c, float r, float seed, vec3 tone, float aa) {
  vec2 q = (p - c) / vec2(r * 0.7, r);
  float body = length(q) - 1.0;
  if (body > 1.4) return vec4(0.0);
  float inside = fill(body * r, aa);
  float ribs = 0.78 + 0.22 * cos(q.y * 22.0);
  float shadeSide = 0.65 + 0.35 * (1.0 - q.x * q.x);
  float caps = step(0.82, abs(q.y)) * inside;
  float ink = blurredText((0.6 - q.y) / 1.2, q.x / 0.5, seed) * 0.5 * inside;
  vec3 light = tone * inside * ribs * shadeSide * (1.0 - caps) * (1.0 - ink * 0.85);
  light += tone * vec3(1.0, 1.3, 1.6) * 0.45 * exp(-max(body, 0.0) * 3.0) * (1.0 - inside) * 0.45;
  return vec4(light * 1.1, inside * 0.2);
}

// 自販機：上の光る銘板，3 段の商品（瓶と缶の形・値段の小さな表示・ボタン），硬貨の投入口と小さな画面，取り出し口
vec4 vendingMachine(vec2 p, vec2 c, vec2 hs, vec3 body, float seed, float aa) {
  vec2 q = p - c;
  float box = sdBox(q, hs) - 0.0015;
  if (box > 0.05) return vec4(0.0);
  float inside = fill(box, aa);
  vec2 n = (q + hs) / (hs * 2.0);
  // 本体の色（側面の縁は光を拾う）
  vec3 light = body * (0.28 + 0.12 * smoothstep(0.1, 0.0, n.x)) * inside;
  // 銘板（上の光る帯と字）
  if (n.y > 0.88 && n.y < 0.97 && n.x > 0.06 && n.x < 0.94) {
    float ink = blurredText((n.x - 0.1) / 0.8, (n.y - 0.925) / 0.035, seed * 5.0) * 0.6;
    light = mix(body * 1.1 + 0.2, vec3(1.0), ink * 0.8) * inside;
  }
  // 商品の窓（白く光る）：3 段 × 6 列
  if (n.y > 0.46 && n.y < 0.86 && n.x > 0.06 && n.x < 0.94) {
    vec2 gg = vec2((n.x - 0.06) / 0.88 * 6.0, (n.y - 0.46) / 0.4 * 3.0);
    vec2 id = floor(gg);
    vec2 f = fract(gg) - 0.5;
    vec3 can = 0.5 + 0.5 * cos(6.2831 * (hash12(id + seed) + vec3(0.0, 0.33, 0.67)));
    bool bottle = hash12(id + seed + 4.0) > 0.5;
    // 瓶は肩から細くなる，缶はまっすぐ
    float widthAt = bottle ? mix(0.3, 0.12, smoothstep(0.05, 0.25, f.y)) : 0.3;
    float item = step(abs(f.x), widthAt) * step(-0.2, f.y) * step(f.y, bottle ? 0.38 : 0.2);
    float label = step(abs(f.y - 0.0), 0.08) * item;
    vec3 shelfLight = vec3(0.92, 0.96, 1.0) * (1.05 + 0.15 * f.y);
    vec3 product = mix(can * 0.9, vec3(1.0), label * 0.5);
    light = mix(shelfLight, product, item * 0.85);
    // 値段の表示とボタン（下の帯）
    float tag = step(f.y, -0.3) * step(-0.44, f.y);
    float digits = step(0.5, hash12(floor(vec2(gg.x * 8.0, gg.y * 40.0)))) * tag * step(abs(f.x), 0.3);
    light = mix(light, vec3(0.05), tag * 0.85);
    light += mix(vec3(0.2, 1.0, 0.4), vec3(1.0, 0.25, 0.15), step(0.85, hash12(id + 9.0))) * digits * 0.9;
    light *= inside;
  }
  // 硬貨の投入口と小さな緑の画面
  if (n.y > 0.3 && n.y < 0.42) {
    float coin = fill(sdBox(vec2(n.x - 0.78, n.y - 0.37) * hs * 2.0, vec2(0.003, 0.0035)), aa);
    float lcd = fill(sdBox(vec2(n.x - 0.78, n.y - 0.33) * hs * 2.0, vec2(0.006, 0.0016)), aa);
    light = mix(light, vec3(0.04), coin * inside);
    light += vec3(0.2, 0.9, 0.5) * lcd * inside * 0.7;
  }
  // 取り出し口（暗い）
  if (n.y < 0.18 && n.y > 0.06 && abs(n.x - 0.45) < 0.36) light *= 0.12;
  light += vec3(0.9, 0.95, 1.0) * exp(-max(box, 0.0) / 0.028) * (1.0 - inside) * 0.22;
  return vec4(light, inside * 0.3);
}

// 傘をさして通り過ぎる人（横から見た影）．透明のビニール傘は街の光を拾って縁と骨が光り，色の傘は光をさえぎる．
// 歩くと脚が交互に出る．返り値 rgb：光，a：さえぎる量
vec4 passerby(vec2 p, float x, float cell, float t, float period, float seed) {
  float runs = floor((t + cell * 5.3 + seed * 7.0) / period);
  float cyc = mod(t + cell * 5.3 + seed * 7.0, period);
  float y = HALF_PERIOD + 0.1 - cyc * 0.11;
  vec2 q = p - vec2(x + sin(cyc * 3.0) * 0.004, y);
  if (abs(q.y) > 0.13 || abs(q.x) > 0.07) return vec4(0.0);
  bool clear = fract(seed * 3.7 + runs * 0.37) > 0.45;
  vec2 e = q / vec2(0.055, 0.03);
  float er = length(e);
  float dome = fill(max(er - 1.0, -e.y) * 0.03, 0.0025);
  float rim = fill(abs(er - 1.0) * 0.03 - 0.0011, 0.0022) * step(0.0, q.y);
  float ribs = dome * smoothstep(0.92, 1.0, cos(atan(e.y, e.x) * 7.0));
  float shaft = fill(sdBox(q - vec2(0.0, -0.012), vec2(0.0008, 0.013)), 0.002);
  float stride = sin(t * 6.0 + seed * 10.0);
  float torso = fill(sdBox(q - vec2(0.0, -0.046), vec2(0.013, 0.024)) - 0.004, 0.003);
  float legs = fill(min(sdSeg(q, vec2(0.0, -0.07), vec2(0.009 * stride, -0.104)), sdSeg(q, vec2(0.0, -0.07), vec2(-0.009 * stride, -0.104))) - 0.0035, 0.003);
  float bag = fill(sdBox(q - vec2(0.017, -0.06), vec2(0.006, 0.008)) - 0.002, 0.003) * step(0.5, fract(seed * 5.1));
  float figure = max(max(torso, legs), max(shaft, bag));
  vec3 light;
  float cover;
  if (clear) {
    light = vec3(0.85, 0.9, 1.0) * (rim * 0.45 + ribs * 0.14 + dome * 0.05) * (1.0 - figure);
    cover = max(dome * 0.3, figure * 0.95);
  } else {
    vec3 umb = fract(seed * 9.1) > 0.5 ? vec3(0.6, 0.08, 0.1) : vec3(0.1, 0.12, 0.3);
    light = umb * dome * 0.06 + vec3(0.5) * rim * 0.08;
    cover = max(dome * 0.95, figure * 0.95);
  }
  return vec4(light, cover);
}
void addPasserby(inout vec4 acc, vec2 p, float x, float cell, float t, float period, float seed) {
  vec4 m = passerby(p, x, cell, t, period, seed);
  over(acc, m.rgb, m.a, m.a * 0.7);
}

// 0：居酒屋の並び（自己紹介・Profile）．古い木造が多く，赤提灯の列，白地の袖看板，暖簾，通りを横切る提灯の連なり
vec4 sceneIzakaya(vec2 p, float hw, float k, float W, float cell, float t, float aa) {
  vec2 depths, segYs, segSeeds;
  vec4 acc = street(p, hw, W, cell, t, aa, 11.0, 0.45, 0.55, vec3(1.0, 0.72, 0.42), vec3(1.0, 0.86, 0.66), vec3(1.0, 0.55, 0.38), vec3(1.0, 0.72, 0.4), 1.0, true, depths, segYs, segSeeds);
  for (int side = 0; side < 2; side++) {
    float s = side == 0 ? -1.0 : 1.0;
    float depth = side == 0 ? depths.x : depths.y;
    float segY = side == 0 ? segYs.x : segYs.y;
    float segSeed = side == 0 ? segSeeds.x : segSeeds.y;
    float u = hw - s * p.x;
    // 暖簾：店先に下がる 3 枚の布（藍か弁柄の色に白い屋号）．下の戸口から店の明かりがこぼれ，風で裾が少し揺れる
    float sway = sin(t * 0.9 + segSeed * 9.0) * 0.0012;
    vec2 nq = vec2(u - 0.047, p.y - segY);
    float norenBox = sdBox(nq + vec2(sway * smoothstep(0.012, -0.012, nq.x), 0.0), vec2(0.012, 0.04));
    float noren = fill(norenBox, aa);
    float panelW = 0.08 / 3.0;
    float panel = floor((nq.y + 0.04) / panelW);
    float local = nq.y + 0.04 - (panel + 0.5) * panelW;
    float slit = fill(abs(abs(local) - panelW * 0.5) - 0.0009, aa);
    float crest = smoothstep(0.009, 0.002, length(vec2(nq.x - 0.002, local))) * 0.5;
    vec3 norenTone = segSeed > 0.5 ? vec3(0.12, 0.16, 0.38) : vec3(0.5, 0.12, 0.08);
    vec3 cloth = norenTone * (0.22 + 0.12 * smoothstep(0.012, -0.012, nq.x)) + vec3(0.95, 0.92, 0.85) * crest * 0.3;
    over(acc, mix(cloth, vec3(1.0, 0.62, 0.3) * 0.5, slit) * noren, noren, noren * 0.4);
    // 戸口の明かり（暖簾の下）と，中の客の影
    float doorway = fill(sdBox(vec2(u - 0.022, nq.y), vec2(0.012, 0.036)), aa);
    float guest = fill(length(vec2(u - 0.026, nq.y - (fract(segSeed * 9.0) - 0.5) * 0.04)) - 0.005, aa) * step(0.4, fract(segSeed * 5.0));
    over(acc, vec3(1.0, 0.66, 0.34) * doorway * (0.8 - guest * 0.65), doorway, doorway * 0.2);
    // 店先の置き看板（白地に赤い帯の小さな行灯）
    vec4 stand = fasciaSign(vec2(nq.y - 0.056, u - 0.013), vec2(0.009, 0.01), segSeed * 3.0, 1, aa);
    over(acc, stand.rgb, stand.a * 3.0, stand.a);
    float edgeX = s * (hw - depth);
    // 提灯の列（壁の縁に，3 つ）
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      float r = (0.028 + 0.01 * hash12(vec2(fi, segSeed))) * k;
      float lsway = sin(t * 0.8 + fi * 1.7 + cell) * 0.003;
      vec4 l = lantern(p, vec2(edgeX - s * (0.03 * k) + lsway, segY + 0.11 - fi * 0.075), r, segSeed * 50.0 + fi, vec3(1.0, 0.28, 0.1), aa);
      over(acc, l.rgb, l.a * 2.0, l.a);
    }
    // 飲み屋が何軒も入った縦長の袖看板（白地に赤・墨，赤地に白など）
    vec4 b = tenantSign(p, vec2(edgeX - s * 0.026 * k, segY - 0.07), vec2(0.017, 0.075) * k, segSeed * 31.0, 1, aa);
    over(acc, b.rgb, b.a * 3.0, b.a);
  }
  // 通りを横切る電線に下がる，小さな提灯の連なり（赤と白が交互）
  float span = hw - W * 0.6;
  float pitchX = 0.05 * k;
  float xi = clamp(floor(p.x / pitchX) + 0.5, -floor(span / pitchX), floor(span / pitchX)) * pitchX;
  for (int j = 0; j < 2; j++) {
    float cy = crossWireY(xi, span, float(j)) - 0.016;
    float idx = floor(p.x / pitchX);
    vec3 paper = mod(idx, 2.0) < 1.0 ? vec3(1.0, 0.3, 0.12) : vec3(1.0, 0.85, 0.6);
    vec4 l = lantern(p, vec2(xi, cy + sin(t * 1.1 + idx) * 0.002), 0.012 * k, idx + float(j) * 17.0 + cell, paper, aa);
    over(acc, l.rgb * 0.9, l.a * 2.0, l.a);
    // 提灯を吊るす短い紐
    float string_ = fill(abs(p.x - xi) - 0.0005, aa) * step(cy, p.y) * step(p.y, crossWireY(xi, span, float(j)));
    over(acc, vec3(0.0), string_ * 0.6, 0.0);
  }
  addPasserby(acc, p, -hw * 0.25, cell, t, 16.0, 1.0);
  addPasserby(acc, p, hw * 0.12, cell, t, 21.0, 2.0);
  return acc;
}

// 1：自販機の並びとコンビニ（Apps）．右に自販機 3 台と回収箱，左にコンビニ（棚・天井の照明・雑誌の棚・客の影・色の帯の看板）
vec4 sceneVending(vec2 p, float hw, float k, float W, float cell, float t, float aa) {
  vec2 depths, segYs, segSeeds;
  vec4 acc = street(p, hw, W, cell, t, aa, 23.0, 0.35, 0.2, vec3(1.0, 0.82, 0.6), vec3(0.85, 0.93, 1.0), vec3(0.55, 0.65, 1.0), vec3(0.85, 0.92, 1.0), 1.0, true, depths, segYs, segSeeds);
  // 自販機 3 台（白・赤・青）と，横の回収箱
  float baseX = hw - 0.034 * k;
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    vec3 body = fi < 0.5 ? vec3(0.9, 0.92, 0.95) : (fi < 1.5 ? vec3(0.95, 0.12, 0.1) : vec3(0.15, 0.35, 0.95));
    vec4 v = vendingMachine(p, vec2(baseX, 0.3 - fi * 0.115 * k), vec2(0.028, 0.054) * k, body, fi + cell * 3.0, aa);
    over(acc, v.rgb, v.a * 3.0, v.a);
  }
  vec2 bq = p - vec2(hw - 0.016 * k, 0.3 - 3.0 * 0.115 * k + 0.03 * k);
  float bin = fill(sdBox(bq, vec2(0.014, 0.018) * k) - 0.003, aa);
  float holes = fill(length(vec2(bq.x - 0.004 * k, abs(bq.y) - 0.008 * k)) - 0.0035 * k, aa);
  over(acc, vec3(0.06, 0.08, 0.1) * (1.0 - holes) * bin + vec3(0.25, 0.3, 0.35) * exp(-max(sdBox(bq, vec2(0.014, 0.018) * k), 0.0) / 0.01) * 0.05, bin, bin * 0.5);
  // コンビニ：1 階いっぱいの白く明るい窓
  float sx = -hw;
  vec2 q = vec2(p.x - sx, p.y - 0.05);
  float shopU = 0.075;
  float shopL = 0.13;
  float shop = fill(sdBox(q - vec2(shopU * 0.5, 0.0), vec2(shopU * 0.5, shopL)), aa);
  if (shop > 0.0) {
    vec3 room = vec3(0.95, 0.97, 1.0);
    // 天井の照明の列
    room *= 0.85 + 0.35 * fill(abs(q.x - shopU * 0.86) - 0.0016, aa);
    // 棚と商品
    vec2 gcell = vec2(q.x / 0.012, q.y / 0.01);
    vec2 gid = floor(gcell);
    vec2 gf = fract(gcell) - vec2(0.42, 0.5);
    vec3 goods = mix(0.55 + 0.45 * cos(6.2831 * (hash12(gid + 5.0) + vec3(0.0, 0.33, 0.67))), vec3(1.0), 0.35);
    float shelf = stripes(q.x, 0.012, 0.001, aa);
    float item = step(0.2, hash12(gid + 2.0)) * step(abs(gf.y), 0.32 + 0.12 * hash12(gid + 4.0)) * step(abs(gf.x), 0.32) * step(q.x, shopU * 0.72);
    room = mix(room, goods * 0.9, item * 0.65) * (1.0 - shelf * 0.3);
    // 窓ぎわの雑誌の棚（色とりどりの表紙）
    float mag = step(q.x, 0.016) * step(0.004, q.x) * step(0.25, abs(fract(q.y / 0.009) - 0.5) * 2.0 + 0.1);
    vec3 cover_ = mix(0.5 + 0.5 * cos(6.2831 * (hash12(vec2(floor(q.y / 0.009), 7.0)) + vec3(0.0, 0.33, 0.67))), vec3(1.0), 0.3);
    room = mix(room, cover_, mag * 0.75);
    // 立ち読みの客の影
    for (int i = 0; i < 2; i++) {
      float cy = (float(i) - 0.5) * 0.12 + sin(t * 0.2 + float(i) * 3.0) * 0.01;
      float headD = length(vec2(q.x - 0.04, q.y - cy)) - 0.0055;
      float bodyD = sdBox(vec2(q.x - 0.022, q.y - cy), vec2(0.015, 0.008)) - 0.002;
      room *= 1.0 - fill(min(headD, bodyD), aa) * 0.85;
    }
    // 窓の枠と自動ドア
    room *= 1.0 - stripes(q.y, 0.065, 0.001, aa) * 0.8;
    room *= 1.0 - fill(abs(q.x - shopU * 0.97) - 0.0012, aa) * 0.6;
    over(acc, room * 1.05 * shop, shop, shop * 0.25);
  }
  // 色の帯の看板と，こぼれる光
  float band = fill(sdBox(q - vec2(shopU + 0.012, 0.0), vec2(0.011, shopL)), aa);
  float stripe = q.x - shopU - 0.012;
  vec3 bandCol = stripe > 0.0035 ? vec3(0.1, 0.75, 0.4) : (stripe > -0.0035 ? vec3(1.0, 0.98, 0.95) : vec3(0.15, 0.45, 1.0));
  over(acc, bandCol * 1.1 * band, band, band * 0.25);
  acc.rgb += vec3(0.9, 0.95, 1.0) * exp(-max(sdBox(q - vec2(shopU * 0.5, 0.0), vec2(shopU * 0.5 + 0.02, shopL)), 0.0) / 0.035) * (1.0 - shop) * 0.22;
  addPasserby(acc, p, hw * 0.3, cell, t, 18.0, 3.0);
  return acc;
}

// 2：高架下（Web サービス）．頭上を渡る鉄の桁（筋交いとリベット），ちらつく蛍光灯，桁の下の飲み屋，ときどき通る電車の窓と乗客の影
vec4 sceneUnderTracks(vec2 p, float hw, float k, float W, float cell, float t, float aa) {
  vec2 depths, segYs, segSeeds;
  vec4 acc = street(p, hw, W, cell, t, aa, 31.0, 0.3, 0.35, vec3(1.0, 0.75, 0.48), vec3(0.85, 0.92, 1.0), vec3(0.55, 0.6, 0.78), vec3(1.0, 0.75, 0.45), 0.85, true, depths, segYs, segSeeds);
  // 高架の桁：暗い帯の中に筋交いの X，上下の縁とリベットの点が蛍光灯の光を拾う
  float gy = p.y - 0.36;
  float girder = fill(abs(gy) - 0.07, aa);
  float bay = 0.07 * k;
  float bx = mod(p.x + 10.0 * bay, bay) - bay * 0.5;
  float brace = min(sdSeg(vec2(bx, gy), vec2(-bay * 0.5, -0.06), vec2(bay * 0.5, 0.06)), sdSeg(vec2(bx, gy), vec2(-bay * 0.5, 0.06), vec2(bay * 0.5, -0.06)));
  float post = fill(abs(bx) - 0.0018, aa) * girder;
  float flange = fill(abs(abs(gy) - 0.064) - 0.0025, aa);
  float rivets = fill(length(vec2(mod(p.x, 0.008) - 0.004, abs(gy) - 0.064)) - 0.0011, aa);
  vec3 steel = vec3(0.05, 0.05, 0.055) + vec3(0.6, 0.62, 0.65) * (fill(brace - 0.0016, aa) * 0.05 + post * 0.04 + flange * 0.08 + rivets * 0.12) * smoothstep(0.07, -0.07, gy);
  over(acc, steel * girder, girder, girder * 0.85);
  // 桁の下の蛍光灯（1 本はちらつく）
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    float x = (fi - 1.5) * hw * 0.5;
    float tube = fill(sdBox(p - vec2(x, 0.275), vec2(0.05 * k, 0.004)), aa);
    float on = step(0.06, hash12(vec2(floor(t * 9.0), fi + cell)));
    float glowT = exp(-length((p - vec2(x, 0.275)) / vec2(0.09 * k, 0.03)));
    acc.rgb += vec3(0.82, 0.95, 1.0) * (tube * 1.4 + glowT * 0.25) * mix(1.0, on, step(2.5, fi));
  }
  // 桁を支える柱と，その脇の飲み屋の看板と赤提灯
  for (int side = 0; side < 2; side++) {
    float s = side == 0 ? -1.0 : 1.0;
    float px = s * (hw - W * 0.45);
    float pillar = fill(abs(p.x - px) - 0.03 * k, aa) * step(p.y, 0.36);
    float seams = stripes(p.y, 0.05, 0.0008, aa) * pillar;
    over(acc, vec3(0.05, 0.05, 0.055) * (1.0 - seams * 0.5) + vec3(0.3) * fill(abs(abs(p.x - px) - 0.03 * k) - 0.001, aa) * pillar * 0.05, pillar * 0.92, pillar * 0.75);
    // 柱に貼られたポスター（古びて色あせた紙）
    vec2 pq = p - vec2(px, -0.1 + s * 0.05);
    float poster = fill(sdBox(pq, vec2(0.02, 0.028) * k), aa);
    vec3 paper = mix(vec3(0.9, 0.85, 0.7), vec3(0.85, 0.3, 0.25), step(0.5, fract(cell * 0.37 + s)));
    over(acc, paper * (0.1 + 0.05 * valueNoise(pq * 300.0)) * poster, poster, poster * 0.2);
    vec4 b = fasciaSign(p - vec2(px - s * 0.055 * k, 0.05), vec2(0.032, 0.012) * k, cell * 7.0 + s * 3.0, 1, aa);
    over(acc, b.rgb, b.a * 3.0, b.a);
    vec4 l = lantern(p, vec2(px - s * 0.05 * k, 0.15), 0.024 * k, cell * 3.0 + s, vec3(1.0, 0.28, 0.1), aa);
    over(acc, l.rgb, l.a * 2.0, l.a);
  }
  // 電車：9 秒ごとに 3.5 秒かけて横切る．車体の色の帯・扉・窓の明かりと，吊り革につかまる乗客の影
  float cycle = mod(t + cell * 3.7, 9.0);
  float passing = smoothstep(0.0, 0.4, cycle) * smoothstep(3.5, 3.1, cycle);
  if (passing > 0.001) {
    float shift = (cycle / 3.5) * (hw * 2.0 + 1.4) - hw - 0.7;
    vec2 q = vec2(p.x - shift, p.y - 0.47);
    float car = fill(sdBox(q, vec2(0.7, 0.05 * k)), aa);
    float joint = stripes(q.x, 0.35, 0.003, aa);
    float pitch = 0.075 * k;
    float seat = floor(q.x / pitch);
    vec2 wq = vec2((fract(q.x / pitch) - 0.5) * pitch, q.y - 0.006 * k);
    bool isDoor = mod(seat, 3.0) < 1.0;
    float window = fill(sdBox(wq, isDoor ? vec2(0.012, 0.03) * k : vec2(0.026, 0.02) * k), aa) * car;
    float rider = step(0.4, hash12(vec2(seat, cell)));
    float headD = length(wq - vec2((hash12(vec2(seat, 2.0)) - 0.5) * 0.02, -0.004 * k)) - 0.008 * k;
    float shoulderD = sdBox(wq - vec2((hash12(vec2(seat, 2.0)) - 0.5) * 0.02, -0.02 * k), vec2(0.014, 0.008) * k);
    float figure = fill(min(headD, shoulderD), aa) * rider;
    float straps = stripes(wq.x, 0.009 * k, 0.0006, aa) * step(0.012 * k, wq.y);
    vec3 cabin = vec3(1.0, 0.94, 0.8) * (1.0 - figure * 0.85) * (1.0 - straps * 0.5);
    vec3 shell = vec3(0.08, 0.085, 0.09) + vec3(0.1, 0.55, 0.25) * fill(abs(q.y + 0.032 * k) - 0.004 * k, aa) * 0.3;
    over(acc, (shell * car + cabin * window * 1.2) * (1.0 - joint) * passing, car * passing, car * 0.8 * passing);
  }
  addPasserby(acc, p, -hw * 0.2, cell, t, 17.0, 4.0);
  return acc;
}

// 3：繁華街（電器屋・カラオケ・パチンコ．Skills）．建物ごとに色の強い縦長の袖看板（縁に電球が流れるものも）と雑居ビルの袖看板，
// 横長の店の看板，大きな映像の看板，屋上の縁の光の帯，流れる電光掲示
vec4 sceneNeon(vec2 p, float hw, float k, float W, float cell, float t, float aa) {
  vec2 depths, segYs, segSeeds;
  vec4 acc = street(p, hw, W, cell, t, aa, 37.0, 0.22, 0.15, vec3(0.95, 0.85, 0.7), vec3(0.8, 0.9, 1.0), vec3(0.75, 0.42, 0.95), vec3(0.85, 0.92, 1.0), 0.75, true, depths, segYs, segSeeds);
  vec3 tones[4] = vec3[4](vec3(1.0, 0.3, 0.68), vec3(0.25, 1.0, 0.85), vec3(0.4, 0.58, 1.0), vec3(1.0, 0.82, 0.3));
  for (int side = 0; side < 2; side++) {
    float s = side == 0 ? -1.0 : 1.0;
    float depth = side == 0 ? depths.x : depths.y;
    float segY = side == 0 ? segYs.x : segYs.y;
    float segSeed = side == 0 ? segSeeds.x : segSeeds.y;
    float edgeX = s * (hw - depth);
    int ti = int(floor(segSeed * 4.0));
    // 繁華街の色の強い縦長の袖看板．半分ほどは縁に電球が並び，光が流れる．ときどきちらつく
    float flicker = 0.8 + 0.2 * step(0.9, hash12(vec2(floor(t * 8.0), segSeed + cell)));
    vec2 bc = vec2(edgeX - s * 0.026 * k, segY + 0.02);
    vec2 bh = vec2(0.018, 0.1) * k;
    vec4 b = tenantSign(p, bc, bh, segSeed * 17.0, 2, aa);
    over(acc, b.rgb * flicker * 1.1, b.a * 3.0, b.a);
    if (segSeed > 0.45) acc.rgb += vec3(1.0, 0.86, 0.55) * bulbBorder(p - bc, bh, 0.008 * k, t, aa) * 1.3;
    // 壁に付いた雑居ビルの袖看板
    vec4 b2 = tenantSign(p, vec2(edgeX + s * depth * 0.45, segY - 0.06), vec2(0.014, 0.06) * k, segSeed * 23.0 + 5.0, 0, aa);
    over(acc, b2.rgb, b2.a * 3.0, b2.a);
    // 壁の横長の店の看板
    vec4 h = fasciaSign(p - vec2(s * (hw - depth * 0.5), segY + 0.11), vec2(depth * 0.36, 0.015 * k), segSeed * 7.0 + 3.0, 2, aa);
    over(acc, h.rgb, h.a * 3.0, h.a);
    // 屋上の縁を走る光の帯（点が流れる）
    float u = hw - s * p.x;
    float led = fill(abs(u - depth + 0.002) - 0.0012, aa) * step(abs(p.y - segY), SCENE_PERIOD / SEGMENTS * 0.48);
    float chase = 0.35 + 0.65 * step(0.5, fract((p.y + cell) / 0.012 - t * 2.0));
    acc.rgb += tones[(ti + 3) % 4] * led * chase * 0.7;
  }
  // 大きな映像の看板（右の壁）：4 秒ごとに広告が変わる．色の地に商品の丸い形と光沢，ぼかした見出しと小さな字の行，
  // 枠の縁の光，近くで見える画素の格子
  vec2 vq = vec2(hw - p.x - W * 0.42, p.y + 0.12);
  vec2 screenHalf = vec2(W * 0.17, 0.09 * k);
  float screenBox = sdBox(vq, screenHalf);
  float screen_ = fill(screenBox, aa);
  if (screen_ > 0.0) {
    vec2 sn = vq / screenHalf;
    float ad = floor(t / 4.0);
    float swipe = smoothstep(0.0, 0.25, fract(t / 4.0));
    vec3 c1 = 0.5 + 0.5 * cos(6.2831 * (hash12(vec2(ad, 1.0)) + vec3(0.0, 0.33, 0.67)));
    vec3 c2 = 0.5 + 0.5 * cos(6.2831 * (hash12(vec2(ad, 2.0)) + vec3(0.0, 0.33, 0.67)));
    vec3 pic = mix(c1 * 0.55, c2 * 0.9, smoothstep(-1.0, 1.0, sn.y * 0.8 + sn.x * 0.3));
    // 商品の丸い形と光沢
    vec2 pc = sn - vec2(0.15, -0.35 + 0.05 * sin(t * 1.3));
    float product = fill(length(pc * vec2(1.0, 1.3)) - 0.42, 0.04);
    float gloss = fill(length(pc - vec2(0.12, 0.14)) - 0.1, 0.06);
    pic = mix(pic, mix(c2, vec3(1.0), 0.35), product);
    pic += vec3(1.0) * gloss * product * 0.6;
    // ぼかした見出しの帯と，小さな字の行
    pic = mix(pic, vec3(1.0), blurredText((sn.x + 0.85) / 1.7, (sn.y - 0.6) / 0.22, ad) * 0.5);
    float lines = smoothstep(0.5, 0.3, abs(sn.x + 0.4)) * smoothstep(0.12, -0.1, sn.y) * smoothstep(-0.35, -0.15, sn.y) * (0.6 + 0.4 * sin(sn.y * 18.0));
    pic = mix(pic, vec3(0.95), lines * 0.3);
    // 切り替わるときは暗いところから明るくなる
    pic *= mix(0.25, 1.0, swipe);
    // 画素の格子と縁
    pic *= 0.82 + 0.18 * (1.0 - max(stripes(vq.x, 0.0032, 0.0006, aa), stripes(vq.y, 0.0032, 0.0006, aa)));
    pic = mix(pic, vec3(0.05), fill(abs(screenBox + 0.002) - 0.0015, aa));
    over(acc, pic * 0.95 * screen_, screen_, screen_ * 0.3);
  }
  acc.rgb += vec3(0.6, 0.6, 0.8) * exp(-max(screenBox, 0.0) / 0.03) * (1.0 - screen_) * 0.12;
  // 流れる電光掲示（点の並びが横へ流れる．字の形は出さず，明るさのむらだけが流れる）
  vec2 q = p - vec2(0.0, 0.43);
  if (abs(q.y) < 0.022 * k && abs(q.x) < hw * 0.55) {
    float dot_ = 0.0045 * k;
    vec2 g = floor(vec2(q.x + t * 0.06, q.y) / dot_);
    vec2 f = fract(vec2(q.x + t * 0.06, q.y) / dot_) - 0.5;
    float on = 0.25 + 0.75 * smoothstep(0.3, 0.8, valueNoise(vec2(g.x * dot_ * 18.0, 0.5))) * smoothstep(0.022 * k, 0.008 * k, abs(q.y));
    acc.rgb += vec3(1.0, 0.55, 0.15) * on * fill(length(f) - 0.32, 0.12) * 1.1;
    acc.rgb += vec3(1.0, 0.55, 0.15) * 0.03;
  }
  addPasserby(acc, p, hw * 0.2, cell, t, 13.0, 5.0);
  addPasserby(acc, p, -hw * 0.3, cell, t, 19.0, 6.0);
  return acc;
}

// 4：オフィス街の窓明かり（GitHub）．ガラス張りの壁（方立ての格子），点いた階には天井の照明の列と机のモニター，人の影．
// 1 つの階だけ緑，暗い階は空を映す．屋上の赤い航空灯と，遠くのクレーンの赤い灯
vec4 sceneOffice(vec2 p, float hw, float k, float W, float cell, float t, float aa) {
  vec4 acc = vec4(skyGlow(p, hw, W, cell, t, vec3(0.5, 0.6, 0.85)) + farLights(p, hw, cell, t, aa), 0.0);
  for (int side = 0; side < 2; side++) {
    float s = side == 0 ? -1.0 : 1.0;
    float u = hw - s * p.x;
    float depth = W * 1.05;
    float mass = fill(u - depth, aa);
    if (mass > 0.0) {
      float floorH = 0.034 * k;
      float fi = floor(u / floorH);
      float fx = u - (fi + 0.5) * floorH;
      float floorRow = mod(fi + cell * 7.0 + float(side) * 3.0, 9.0);
      // 区画ごとに点いた・消えた（9 秒ほどで変わる）
      float zone = floor((p.y + HALF_PERIOD) / 0.09);
      float lit = step(0.42, hash12(vec2(fi, zone) + vec2(s * 5.0, cell * 3.0 + floor(t / 9.0 + hash12(vec2(fi, zone)) * 4.0))));
      vec3 tone = mix(vec3(0.82, 0.92, 1.0), vec3(1.0, 0.86, 0.62), step(0.8, hash12(vec2(fi, zone) + 3.0)));
      if (floorRow < 1.0) { tone = vec3(0.3, 1.0, 0.6); lit = step(0.12, hash12(vec2(fi, zone) + 9.0)); }
      vec3 glassCol;
      if (lit > 0.5) {
        // 天井の照明の列（短い明るい線），机の列とモニターの青白い点，人の影
        float ceiling = fill(abs(fx - floorH * 0.36) - 0.0011, aa) * step(0.4, abs(fract(p.y / 0.03) - 0.5) * 2.0);
        float desks = step(abs(fx + floorH * 0.18), floorH * 0.08);
        float monitors = fill(sdBox(vec2(fx + floorH * 0.05, mod(p.y, 0.014) - 0.007), vec2(0.0022, 0.0028)), aa) * step(0.45, hash12(vec2(floor(p.y / 0.014), fi)));
        float worker = fill(length(vec2(fx - floorH * 0.02, mod(p.y + 0.02, 0.05) - 0.025)) - 0.0035, aa) * step(0.6, hash12(vec2(floor((p.y + 0.02) / 0.05), fi + 1.0)));
        glassCol = tone * (0.55 + 0.25 * smoothstep(-floorH * 0.5, floorH * 0.4, fx));
        glassCol += tone * ceiling * 0.8;
        glassCol *= 1.0 - desks * 0.4;
        glassCol = mix(glassCol, vec3(0.6, 0.8, 1.0) * 0.9, monitors);
        glassCol *= 1.0 - worker * 0.8;
      } else {
        // 暗い階：ガラスに空と向かいのビルの明かりが映る
        glassCol = vec3(0.04, 0.05, 0.08) + vec3(0.05, 0.06, 0.09) * smoothstep(0.6, 1.0, fract(p.y * 3.0 - u * 2.0 + cell * 0.3));
      }
      // 階の間の腰壁（暗い帯）と，方立て（細い縦の枠）
      float spandrel = fill(abs(fx + floorH * 0.5) - floorH * 0.12, aa) + fill(abs(fx - floorH * 0.5) - floorH * 0.12, aa);
      float mullions = stripes(p.y, 0.018, 0.0007, aa);
      glassCol *= (1.0 - min(spandrel, 1.0) * 0.9) * (1.0 - mullions * 0.75);
      // エレベーターの暗い縦の帯
      float core = fill(abs(mod(p.y + float(side) * 0.3 + cell * 0.4, SCENE_PERIOD) - HALF_PERIOD) - 0.03, aa);
      glassCol = mix(glassCol, vec3(0.03) + vec3(0.25, 0.3, 0.35) * stripes(u, floorH, 0.001, aa) * 0.1, core);
      over(acc, glassCol * mass * 0.85, mass, mass * 0.68);
    }
    // 屋上の赤い航空灯（ゆっくり点滅）
    vec2 beacon = p - vec2(s * (hw - depth - 0.012), -0.42 + float(side) * 0.6);
    acc.rgb += vec3(1.0, 0.12, 0.08) * exp(-dot(beacon, beacon) / 0.00004) * (0.5 + 0.5 * sin(t * 2.4 + s)) * 1.2;
  }
  // 遠くの工事のクレーン（細い腕の影と，先端の赤い灯）
  vec2 c0 = vec2(-hw + W * 1.05, 0.2);
  vec2 c1 = c0 + vec2(hw * 0.7, 0.06);
  float jib = fill(sdSeg(p, c0, c1) - 0.0016, aa);
  float lattice = fill(sdSeg(p, c0 + vec2(0.0, 0.01), c1) - 0.0008, aa);
  over(acc, vec3(0.0), max(jib, lattice) * 0.8, max(jib, lattice) * 0.4);
  acc.rgb += vec3(1.0, 0.15, 0.1) * exp(-dot(p - c1, p - c1) / 0.00003) * (0.4 + 0.6 * step(0.5, fract(t * 0.5))) * 1.2;
  // 通りの街灯（オフィス街は電線がなく，背の高い街灯だけ）
  for (int side = 0; side < 2; side++) {
    float s = side == 0 ? -1.0 : 1.0;
    vec4 pl = utilityPole(p, s, hw, poleY(float(side), 1.0), W * 0.4, vec3(0.85, 0.93, 1.0), float(side) + cell, aa);
    over(acc, pl.rgb, pl.a * 0.9, pl.a * 0.7);
  }
  addPasserby(acc, p, 0.05, cell, t, 15.0, 7.0);
  return acc;
}

// 5：住宅街の玄関先（Contact）．玄関灯・扉のすりガラス・郵便ポスト・自転車・ブロック塀と植木・カーブミラー・自販機 1 台
vec4 sceneResidential(vec2 p, float hw, float k, float W, float cell, float t, float aa) {
  vec2 depths, segYs, segSeeds;
  vec4 acc = street(p, hw, W * 0.88, cell, t, aa, 53.0, 0.32, 0.5, vec3(1.0, 0.7, 0.42), vec3(1.0, 0.8, 0.6), vec3(0.55, 0.5, 0.72), vec3(1.0, 0.85, 0.65), 0.8, true, depths, segYs, segSeeds);
  // ブロック塀（目地の格子）と，上からのぞく植木
  for (int side = 0; side < 2; side++) {
    float s = side == 0 ? -1.0 : 1.0;
    float u = hw - s * p.x;
    float wall = fill(u - 0.022, aa);
    float joints = max(stripes(u, 0.0075, 0.0006, aa), stripes(p.y + step(0.5, fract(u / 0.015)) * 0.007, 0.014, 0.0006, aa));
    vec3 block = vec3(0.07, 0.07, 0.072) * (1.0 - joints * 0.6) * (0.8 + 0.2 * valueNoise(vec2(u, p.y) * 300.0));
    float bush = fill(u - 0.022 - 0.012 * fbm2s(vec2(p.y * 60.0, float(side) * 9.0 + cell)) - 0.004, aa) * (1.0 - wall);
    vec3 leaves = vec3(0.04, 0.07, 0.04) * (0.6 + 0.8 * valueNoise(vec2(u, p.y) * 500.0));
    over(acc, block * wall + leaves * bush * step(0.45, valueNoise(vec2(p.y * 8.0, float(side) + cell * 3.0))), wall + bush * step(0.45, valueNoise(vec2(p.y * 8.0, float(side) + cell * 3.0))), wall * 0.5);
  }
  // 玄関：扉のすりガラスの暖かい明かりと，その上の玄関灯
  float doorX = -hw + W * 0.42;
  vec2 dq = p - vec2(doorX, 0.08);
  float door = fill(sdBox(dq, vec2(0.04, 0.09) * k), aa);
  float glass = fill(sdBox(dq - vec2(0.0, 0.02 * k), vec2(0.012, 0.055) * k), aa);
  float knob = fill(length(dq - vec2(0.0, -0.045 * k)) - 0.003, aa);
  over(acc, vec3(1.0, 0.7, 0.4) * glass * (0.55 + 0.1 * valueNoise(dq * 200.0)) * (1.0 - stripes(dq.y, 0.012 * k, 0.0007, aa) * 0.4) + vec3(0.9, 0.75, 0.4) * knob * 0.3, door, door * 0.6);
  vec2 lq = p - vec2(doorX + 0.06 * k, 0.21);
  acc.rgb += vec3(1.0, 0.8, 0.5) * (fill(length(lq) - 0.007 * k, aa) * 1.6 + exp(-dot(lq, lq) / (0.0012 * k)) * 0.5);
  // 表札（玄関灯を受けて白い）
  float nameplate = fill(sdBox(p - vec2(doorX + 0.06 * k, 0.15), vec2(0.008, 0.016) * k), aa);
  over(acc, vec3(0.9, 0.88, 0.8) * nameplate * 0.25, nameplate, nameplate * 0.2);
  // 郵便ポスト（玄関灯の光を受けた赤と，投函口の黒）
  vec2 pq = p - vec2(hw - W * 0.5, 0.0);
  float post = fill(sdBox(pq, vec2(0.022, 0.05) * k) - 0.012 * k, aa);
  float slot = fill(sdBox(pq - vec2(0.0, 0.025 * k), vec2(0.016, 0.003) * k), aa);
  float sheen = 0.55 + 0.45 * smoothstep(-0.03 * k, 0.03 * k, -pq.x);
  over(acc, vec3(0.85, 0.1, 0.07) * post * sheen * (1.0 - slot) * 0.6, post, post * 0.4);
  // 自転車の影（車輪 2 つとスポーク，枠，かご）
  vec2 bq = p - vec2(hw - W * 0.5 - 0.08 * k, 0.2);
  vec2 w1 = bq - vec2(-0.025, 0.0) * k;
  vec2 w2 = bq - vec2(0.025, 0.0) * k;
  float wheel = min(abs(length(w1) - 0.017 * k), abs(length(w2) - 0.017 * k));
  vec2 wn = length(w1) < length(w2) ? w1 : w2;
  float spokes = step(length(wn), 0.017 * k) * stripes(atan(wn.y, wn.x), 0.4, 0.02, 0.03) * 0.5;
  float frame = min(min(sdSeg(bq, vec2(-0.025, 0.0) * k, vec2(0.0, 0.02) * k), sdSeg(bq, vec2(0.0, 0.02) * k, vec2(0.025, 0.0) * k)), sdBox(bq - vec2(0.03, 0.026) * k, vec2(0.008, 0.006) * k));
  float bike = max(fill(min(wheel, frame) - 0.0018, aa), spokes);
  over(acc, vec3(0.3) * fill(abs(wheel) - 0.0006, aa) * 0.05, bike * 0.9, bike * 0.6);
  // カーブミラー（オレンジの柱と丸い鏡．鏡は街灯の光を映して明るい）
  vec2 mq = vec2(hw + p.x, p.y + 0.3);
  float mpole = fill(abs(mq.y) - 0.0025, aa) * step(mq.x, W * 0.55);
  vec2 mc = mq - vec2(W * 0.55 + 0.018, 0.0);
  float mirrorRim = fill(abs(length(mc) - 0.016 * k) - 0.0025, aa);
  float mirror = fill(length(mc) - 0.014 * k, aa);
  vec3 mirrorCol = vec3(0.7, 0.8, 1.0) * (0.15 + 0.35 * smoothstep(0.014 * k, -0.01, mc.x + mc.y));
  over(acc, vec3(1.0, 0.45, 0.1) * max(mpole, mirrorRim) * 0.25 + mirrorCol * mirror, max(max(mpole, mirrorRim), mirror), max(mpole, mirrorRim) * 0.5);
  // 自販機 1 台（住宅街の角に）
  vec4 vm = vendingMachine(p, vec2(-hw + 0.034 * k, -0.22), vec2(0.026, 0.05) * k, vec3(0.9, 0.92, 0.95), 11.0 + cell, aa);
  over(acc, vm.rgb * 0.9, vm.a * 3.0, vm.a);
  addPasserby(acc, p, 0.0, cell, t, 19.0, 8.0);
  return acc;
}

vec4 evalSceneById(float id, vec2 p, float hw, float k, float W, float cell, float t, float aa) {
  if (id < 0.5) return sceneIzakaya(p, hw, k, W, cell, t, aa);
  if (id < 1.5) return sceneVending(p, hw, k, W, cell, t, aa);
  if (id < 2.5) return sceneUnderTracks(p, hw, k, W, cell, t, aa);
  if (id < 3.5) return sceneNeon(p, hw, k, W, cell, t, aa);
  if (id < 4.5) return sceneOffice(p, hw, k, W, cell, t, aa);
  return sceneResidential(p, hw, k, W, cell, t, aa);
}

void main() {
  float aspect = uViewportSize.x / max(1.0, uViewportSize.y);
  float hw = 0.5 * aspect;
  float k = clamp(aspect, 0.62, 1.0);
  // 建物の並びの幅（狭い画面では画面の端に細く）
  float W = min(0.3 * k, hw * 0.5);
  float y = vUv.y + uScene.w;
  float cell = floor(y / SCENE_PERIOD);
  vec2 p = vec2((vUv.x - 0.5) * aspect, mod(y, SCENE_PERIOD) - HALF_PERIOD);
  float aa = uPixel * 0.9;
  vec4 a = evalSceneById(uScene.x, p, hw, k, W, cell, uTimeSec, aa);
  if (uScene.z > 0.001) a = mix(a, evalSceneById(uScene.y, p, hw, k, W, cell, uTimeSec, aa), uScene.z);
  // 周期の継ぎ目はなだらかに消す
  float seam = smoothstep(HALF_PERIOD, HALF_PERIOD - 0.06, abs(p.y));
  fragColor = vec4(clamp(a.rgb * seam * 0.5, 0.0, 1.0), clamp(a.a * seam, 0.0, 1.0));
}
`;
