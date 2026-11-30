// 水溜まり背景の WebGL2 シェーダー（GLSL ES 3.00）．ゼロから独自実装．
// 1. SIM_FRAGMENT_SHADER: 9 点等方ラプラシアンによる 2D 減衰波動方程式と雨粒／押下インパルスの注入．
// 2. RENDER_FRAGMENT_SHADER: 高さ場からの Sobel 法線・フレネル反射・スネル屈折・コースティクス・
//    GGX 鏡面ハイライト・底面質感（ダーク＝夜の濡れたアスファルト／ライト＝雨上がりの濡れた白い舗装）・
//    世界観の映り込み（点描の惑星の点と線の三角錐）を 1 パスで合成する．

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

// 水溜まりの最終描画シェーダー（ライト＝雨上がりの濡れた白い舗装／ダーク＝夜の濡れたアスファルト）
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

// スクロール連動の東京裏路地ムード（About 暖色提灯 → Apps/Works 青白 → Skills ティール → Contact 玄関灯）
uniform vec3 uMoodWarm;
uniform vec3 uMoodCool;
uniform vec3 uMoodAccent;
uniform float uWireStrength;
uniform float uLanternGlow;
uniform float uNeonGlow;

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

// ライト：雨上がりの濡れた白い舗装（ダークの濡れたアスファルトと同じ粒子・水膜の浅深構造を白基調で表現）
void evalWetWhitePavement(vec2 worldP, out vec3 albedo, out float microBump, out float waterFilm) {
  // 広域の路面うねりと水溜まりの浅深（深い所ほど鏡面になり，浅い所ほど白い細粒が透ける）
  float poolField = fbm2(worldP * 0.44 + vec2(4.2, -2.7));
  waterFilm = smoothstep(0.28, 0.70, poolField);

  // 中粒の白舗装テクスチャ
  float coarse = fbm2(worldP * 6.5);
  // 細かい鉱物チップ（ダークと同じセルラー密度で，明るい白石英と淡いグレー鉱物を混ぜる）
  vec2 chipGrid = worldP * 42.0;
  vec2 ci = floor(chipGrid);
  vec2 cf = fract(chipGrid);
  vec2 chipOffset = hash22(ci) * 0.65 + 0.175;
  float chipDist = length(cf - chipOffset);
  float chip = (1.0 - smoothstep(0.14, 0.36, chipDist)) * hash12(ci + 11.7);
  float chipBright = hash12(ci + 37.3);

  // 超微細鉱物粒子
  float fineGrain = valueNoise(worldP * 92.0);

  // 白い舗装は水に濡れて水膜が厚いほどわずかにしっとり沈み，鏡面の映り込みと白ハイライトが際立つ
  // （白面で筋がキズのように見えないよう，ひび割れ線は入れず粒子と水膜の浅深だけで質感を出す）
  vec3 dryish = mix(uSubstrateBase, uSubstrateAlt, coarse * 0.72 + fineGrain * 0.28);
  vec3 chipColor = chipBright > 0.46 ? vec3(0.996) : uGroutOrGrain;
  dryish = mix(dryish, chipColor, chip * 0.30);
  albedo = dryish * mix(vec3(1.0), vec3(0.855, 0.874, 0.908), waterFilm);

  // 水が薄い箇所ほど白い細骨材の凹凸が法線にうっすら現れ，水溜まりの境界がリアルに浮かび上がる
  microBump = ((coarse - 0.5) * 0.45 + (fineGrain - 0.5) * 0.55 + chip * 0.38) * mix(1.0, 0.16, waterFilm);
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
      sky += lightCol[i] * (core * 0.46 + halo * 0.19);
    }

    // About / Contact でほのかに灯る赤提灯・格子窓のにじみ（控えめに溶け込む）
    if (uLanternGlow > 0.02) {
      vec2 lanternD = skyP - vec2(0.36, -1.32);
      float lanternOrb = exp(-dot(lanternD, lanternD) / 0.011);
      float lanternHalo = exp(-dot(vec2(lanternD.x * 1.2, lanternD.y * 0.62), vec2(lanternD.x * 1.2, lanternD.y * 0.62)) / 0.095);
      sky += uMoodWarm * (lanternOrb * 0.34 + lanternHalo * 0.15) * uLanternGlow;
    }
    // Skills / GitHub で静かに光る単色ティールの横長ネオンにじみ
    if (uNeonGlow > 0.02) {
      vec2 neonD = skyP - vec2(0.38, -1.58);
      vec2 neonBox = vec2(neonD.x * 2.2, neonD.y * 0.55);
      float neonStrip = exp(-dot(neonBox, neonBox) / 0.042);
      sky += uMoodWarm * neonStrip * 0.28 * uNeonGlow;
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
    // 昼の白い空と薄い雲の揺らぎ（ダークと同じ空間構造で，明るい白〜澄んだ空色の階調を作る）
    float dayCloud = fbm2(skyP * 0.65 + vec2(drift, -drift * 0.4));
    sky = mix(sky, vec3(0.995), smoothstep(0.42, 0.78, dayCloud) * 0.48);
    sky -= vec3(0.06, 0.05, 0.03) * smoothstep(0.46, 0.18, dayCloud) * (1.0 - elev * 0.35);

    // ダークと同じ 5 箇所の縦長にじみ光（白の上で濁らず澄んで映える透明なパステル光柱＋路地ムード補間）
    vec3 lightTint[5];
    lightTint[0] = mix(uDistantWarm, uMoodWarm, 0.72);
    lightTint[1] = mix(uDistantCool, uMoodCool, 0.74);
    lightTint[2] = mix(pow(max(uWorldAccents[2], vec3(0.01)), vec3(0.55)), uMoodAccent, 0.68);
    lightTint[3] = mix(uDistantWarm, uMoodWarm, 0.82);
    lightTint[4] = mix(pow(max(uWorldAccents[1], vec3(0.01)), vec3(0.58)), uMoodCool, 0.56);

    for (int i = 0; i < 5; i++) {
      vec2 d = skyP - lightPos[i];
      // ダークと同じ縦長（異方性）のにじみ
      vec2 aniso = vec2(d.x * 1.45, d.y * 0.65);
      float dist2 = dot(aniso, aniso);
      float s2 = lightSize[i] * lightSize[i];
      float core = exp(-dist2 / (s2 * 0.36));
      float halo = exp(-dist2 / (s2 * 3.4));
      // 白い水面では色のにじみをブレンドで入れ，光の芯だけ明るく抜く
      sky = mix(sky, lightTint[i], clamp(halo * 0.25 + core * 0.22, 0.0, 0.46));
      sky = mix(sky, vec3(1.0), core * 0.28);
    }

    // 昼の雨上がり：暖色スポット・単色ティールの澄んだパステル残響
    if (uLanternGlow > 0.02) {
      vec2 lanternD = skyP - vec2(0.36, -1.32);
      float lanternHalo = exp(-dot(vec2(lanternD.x * 1.2, lanternD.y * 0.62), vec2(lanternD.x * 1.2, lanternD.y * 0.62)) / 0.095);
      sky = mix(sky, uMoodWarm, clamp(lanternHalo * 0.18 * uLanternGlow, 0.0, 0.26));
    }
    if (uNeonGlow > 0.02) {
      vec2 neonD = skyP - vec2(0.38, -1.58);
      vec2 neonBox = vec2(neonD.x * 2.2, neonD.y * 0.55);
      float neonStrip = exp(-dot(neonBox, neonBox) / 0.042);
      sky = mix(sky, uMoodWarm, clamp(neonStrip * 0.20 * uNeonGlow, 0.0, 0.28));
    }

    // 白い空の映り込みを横切る，ごく淡いスレート色の電線シルエット
    sky = mix(sky, vec3(0.56, 0.61, 0.69), wires * 0.32);

    // 世界観の映り込み：ダークと同じ配置の点描の惑星と 3 つの線の三角錐が白い水面にうっすら映る
    float planet = stippledPlanetMask(skyP, vec2(-0.34, -1.52), 0.32);
    sky = mix(sky, mix(vec3(0.24, 0.31, 0.42), uWorldAccents[3], 0.36), planet * uWorldReflAlpha * 0.92);

    float tYaw = uReduced > 0.5 ? 0.65 : timeSec * 0.16;
    float tetra1 = tetraWireMask(skyP, vec2( 0.36, -1.42), 0.11, tYaw, 0.48, 0.032);
    float tetra2 = tetraWireMask(skyP, vec2(-0.38, -1.78), 0.095, -tYaw * 0.75 + 1.2, 0.62, 0.034);
    float tetra3 = tetraWireMask(skyP, vec2( 0.34, -1.80), 0.09, tYaw * 0.55 + 2.4, 0.38, 0.035);
    sky = mix(sky, uWorldAccents[0], tetra1 * uWorldReflAlpha * 0.78);
    sky = mix(sky, uWorldAccents[2], tetra2 * uWorldReflAlpha * 0.74);
    sky = mix(sky, uWorldAccents[1], tetra3 * uWorldReflAlpha * 0.70);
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
  // 主光源（浅い角度から差し込む月光／太陽光）と補助の遠景光
  vec3 L1 = normalize(uThemeDark > 0.5 ? vec3(0.32, 0.38, -0.87) : vec3(0.42, 0.56, -0.71));
  vec3 L2 = normalize(uThemeDark > 0.5 ? vec3(-0.48, 0.30, -0.82) : vec3(-0.35, 0.48, -0.80));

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

  if (uRevealRadius < 3.5) {
    vec2 delta = (vUv - uRevealOrigin) * vec2(aspect, 1.0);
    float dist = length(delta);

    // 着水点（惑星中心）に一瞬だけ立つ光の雫フラッシュ
    if (uImpactFlash > 0.005) {
      float core = exp(-(dist * dist) / 0.0012);
      float halo = exp(-(dist * dist) / 0.012);
      flashGlow = (core * 1.15 + halo * 0.42) * uImpactFlash;
    }

    if (uRevealRadius <= 0.001 && flashGlow <= 0.002) {
      fragColor = vec4(0.0);
      return;
    }

    // 展開リングの縁に微細な水のゆらぎを足し，機械的な正円ではなく有機的な「波打ち際」にする
    float wobble = (fbm2(delta * 5.2 + vec2(uTimeSec * 0.42, -uTimeSec * 0.31)) - 0.5) * 0.026 * smoothstep(0.0, 0.14, uRevealRadius);
    float signedDist = dist - (uRevealRadius + wobble);
    revealAlpha = 1.0 - smoothstep(-0.032, 0.022, signedDist);

    if (revealAlpha <= 0.002 && flashGlow <= 0.002) {
      fragColor = vec4(0.0);
      return;
    }

    // 波打ち際リングに沿って法線を押し上げ，空の光を鋭く拾う物理波面を作る
    float ringBand = exp(-(signedDist * signedDist) / 0.00085) * smoothstep(0.0, 0.06, uRevealRadius);
    float trailRing = exp(-((signedDist + 0.055) * (signedDist + 0.055)) / 0.0011) * 0.55 * smoothstep(0.04, 0.16, uRevealRadius);
    ringCrest = ringBand + trailRing;
    vec2 radialDir = dist > 1e-4 ? (delta / dist) : vec2(0.0, 1.0);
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
  vec2 worldP = (cssPos + vec2(0.0, uScrollY * 0.32)) / 180.0;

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

  // 斜め見下ろし視点（画面上ほど浅い角度＝映り込みが強く，下ほど底がよく透ける）
  float viewX = -(vUv.x - 0.5) * 0.36 * clamp(aspect, 0.55, 1.75);
  float viewY = mix(0.58, 0.24, vUv.y);
  float viewZ = mix(0.76, 0.94, vUv.y);
  vec3 V = normalize(vec3(viewX, viewY, viewZ));

  // スネルの法則による底面への屈折レイ
  vec3 T = refract(-V, rawNormal, AIR_TO_WATER_IOR);
  vec2 refractOffset = T.xz * (uRefractionDepth / max(0.26, -T.y));
  vec2 refractedWorldP = worldP + refractOffset;

  vec3 substrateColor;
  float microBump;
  float extraMask;
  if (uThemeDark > 0.5) {
    evalWetAsphalt(refractedWorldP, substrateColor, microBump, extraMask);
  } else {
    evalWetWhitePavement(refractedWorldP, substrateColor, microBump, extraMask);
  }

  // 水がごく浅い箇所では，底の粒感が法線にわずかに滲む（ライトでもダークと同じ濡れた質感を出す）
  float bumpWeight = uThemeDark > 0.5 ? 0.065 : 0.056;
  vec3 N = normalize(vec3(
    rawNormal.x + microBump * bumpWeight,
    rawNormal.y,
    rawNormal.z - microBump * bumpWeight * 0.8
  ));

  // コースティクス（波の峰の集光）
  float caustic = pow(clamp(convergence * 6.4, 0.0, 1.0), 1.35);
  if (uThemeDark > 0.5) {
    substrateColor += uSpecularColor * caustic * 0.075 * (0.45 + 0.55 * extraMask);
  } else {
    substrateColor += vec3(1.0) * caustic * 0.14 * (0.45 + 0.55 * extraMask);
  }

  // シュリックのフレネル近似（浅い角度と波の奥側斜面ほど映り込みが強くなる）
  float NdotV = clamp(dot(N, V), 0.0, 1.0);
  float schlick = WATER_F0 + (1.0 - WATER_F0) * pow(1.0 - NdotV, 5.0);
  // 水膜の厚み（深い水溜まりほど鏡面に近い．ダーク・ライト共通の物理挙動）
  float filmBoost = mix(0.68, 1.05, extraMask);
  float fresnel = clamp(mix(uFresnelMin, uFresnelMax, clamp(schlick * 3.1, 0.0, 1.0)) * filmBoost, 0.06, 0.90);

  // 空・遠くの光・世界観（惑星の点と三角錐）の映り込み
  vec3 R = reflect(-V, N);
  R.y = max(0.02, R.y);
  vec3 reflection = sampleSkyReflection(R, uTimeSec);

  // 底の屈折色と空の映り込みをフレネルで合成
  vec3 color = mix(substrateColor, reflection, fresnel);

  // 波の斜面に立つ小さく鋭い光の照り返し（GGX）
  vec3 glints = evalSpecularGlints(N, V, uSpecularRoughness);
  float waveGrad = length(vec2(dhdx, dhdy));
  float slopeEnergy = clamp(waveGrad * 14.0, 0.0, 1.0);

  if (uThemeDark > 0.5) {
    color += glints * (0.38 + 0.82 * slopeEnergy);
  } else {
    // ライト（雨上がりの濡れた白い舗装）：
    // ダークの波紋と同じ「鋭く締まった影縁 → 映り込みを宿す中間面 → ピンと光る白ハイライト」を刻む
    vec2 lightDir2D = normalize(vec2(0.45, -0.89));
    vec2 waveGradVec = vec2(dhdx * uNormalScale, dhdy * uNormalScale);
    float slopeAlongLight = dot(waveGradVec, lightDir2D);

    // 1. 勾配の急な影側斜面と谷にだけ，キリッと引き締まった濡れ影を落とす（広がりすぎて濁らない非線形カーブ）
    float troughShadow = pow(clamp(-convergence * 7.8, 0.0, 1.0), 1.25);
    float ridgeShadow = pow(clamp(-slopeAlongLight * 2.15, 0.0, 1.0), 1.30);
    float rimShadow = clamp(troughShadow * 0.36 + ridgeShadow * 0.62, 0.0, 0.74);
    vec3 wetShade = mix(uGroutOrGrain * 0.56, uSkyZenith * 0.60, 0.28);
    color = mix(color, wetShade, rimShadow);

    // 2. 光側斜面の頂点付近だけを澄んだ白へ抜き，中間斜面には空と光柱のにじみの色を残す
    float ridgeLit = pow(clamp(slopeAlongLight * 2.25, 0.0, 1.0), 1.45);
    float crestLit = clamp(caustic * 0.48 + ridgeLit * 0.54, 0.0, 0.76);
    color = mix(color, vec3(1.0), crestLit);

    // 3. ダークと同じ GGX の鋭い照り返し（白の濡れた粒と波の肩がシャープにきらめく）
    color += glints * (0.36 + 1.30 * slopeEnergy);
  }

  // 雨粒（惑星の点）が水面に落ちた瞬間の，ごく繊細な着水ハイライト
  if (uUseFloat > 0.5 && cState.z > 0.02) {
    int idx = int(clamp(floor(cState.w * 4.0), 0.0, 3.0));
    vec3 dropTint = uWorldAccents[0];
    if (idx == 1) dropTint = uWorldAccents[1];
    else if (idx == 2) dropTint = uWorldAccents[2];
    else if (idx == 3) dropTint = uWorldAccents[3];
    float dropFlash = cState.z * cState.z;
    color += mix(uSpecularColor, dropTint, 0.35) * dropFlash * (uThemeDark > 0.5 ? 0.38 : 0.20);
  }

  // 波打ち際リングの照り返し＆着水点（惑星中心）の光の滴フラッシュ
  if (ringCrest > 0.005) {
    vec3 rimTint = uThemeDark > 0.5
      ? mix(uSpecularColor, uWorldAccents[3], 0.36)
      : mix(vec3(1.0), uSkyZenith, 0.32);
    if (uThemeDark > 0.5) {
      color += rimTint * ringCrest * 0.42;
    } else {
      // ライトの白水面では波打ち際に淡いスレート影と白い光の縁を重ねて存在感を刻む
      color = mix(color, uGroutOrGrain * 0.72, clamp(ringCrest * 0.24, 0.0, 0.32));
      color = mix(color, vec3(1.0), clamp(ringCrest * 0.52, 0.0, 0.65));
    }
  }
  if (flashGlow > 0.005) {
    vec3 flashTint = mix(uSpecularColor, uWorldAccents[3], 0.28);
    color += flashTint * flashGlow * (uThemeDark > 0.5 ? 0.92 : 0.48);
  }

  // 穏やかなトーンマッピング（白飛びを防ぎ，写真らしい階調を保つ）
  color = color / (1.0 + max(vec3(0.0), color - 0.92) * 0.45);
  color = clamp(color, 0.0, 1.0);

  // Premultiplied alpha 出力（展開リングの外側は完全透過にして Hero の空の弧をそのまま見せる）
  float finalAlpha = clamp(max(revealAlpha, flashGlow * 0.85), 0.0, 1.0);
  fragColor = vec4(color * finalAlpha, finalAlpha);
}
`;
