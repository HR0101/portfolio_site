// 水溜まり背景の WebGL2 シェーダー（GLSL ES 3.00）．ゼロから独自実装．
// 1. SIM_FRAGMENT_SHADER: 9 点等方ラプラシアンによる 2D 減衰波動方程式と雨粒／押下インパルスの注入．
// 2. LIGHT_SKY_FRAGMENT_SHADER: ライトモード専用の空ドーム＆物理ベース立体ボリューム雲（多段階レイマーチング・
//    Beer-Lambert 自己遮蔽・Powder 効果・Henyey-Greenstein シルバーライニング・高層巻雲・4 区間色温度）を
//    オフスクリーン FBO へ描画する．
// 3. RENDER_FRAGMENT_SHADER: 高さ場からの Sobel 法線・フレネル反射・スネル屈折・コースティクス・
//    GGX 鏡面ハイライト・底面質感（ダーク＝夜の濡れたアスファルト／ライト＝滑らかな白石床＋青空鏡面水溜まり）・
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

// ライトモード専用の空ドーム＆物理ベース 3D ボリューム雲シェーダー（オフスクリーン Sky FBO へ描画）
// 100% プロシージャル（外部テクスチャ不使用）．水溜まりの鏡面反射と RGB 色収差を 60fps で両立させる．
export const PUDDLE_LIGHT_SKY_FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform float uTimeSec;
uniform float uScrollY;
uniform float uReduced;
uniform vec3 uSkyZenith;
uniform vec3 uSkyHorizon;
uniform float uLanternGlow;
uniform float uNeonGlow;

const float PI = 3.14159265;
// 本描画シェーダーの skyDirToUv と完全一致させる投影定数と HDR 圧縮係数
const float SKY_AZ_GAIN = 2.6;
const float SKY_AZ_MAX_NORM = 1.89469;
const float SKY_EL_CENTER = 0.43;
const float SKY_EL_GAIN = 4.6;
const float SKY_EL_MAX_NORM = 2.18075;
const float SKY_HDR_SCALE = 1.45;

// 地球曲率と雲層高度（地平線に向けて雲が自然に小さくなる遠近パースを生む）
const float EARTH_RADIUS = 46.0;
const float CLOUD_BOTTOM = 1.50;
const float CLOUD_TOP = 3.25;
const float CIRRUS_ALTITUDE = 6.40;
const int CLOUD_STEPS = 26;

const mat2 ROT2 = mat2(0.80, -0.60, 0.60, 0.80);
const mat3 ROT3 = mat3(
   0.00,  0.80,  0.60,
  -0.80,  0.36, -0.48,
  -0.60, -0.48,  0.64
);

float safeSinh(float x) {
  float ex = exp(x);
  return 0.5 * (ex - 1.0 / ex);
}

vec3 skyUvToDir(vec2 uv) {
  float az = safeSinh((uv.x * 2.0 - 1.0) * SKY_AZ_MAX_NORM) / SKY_AZ_GAIN;
  float el = clamp(
    SKY_EL_CENTER + safeSinh((uv.y * 2.0 - 1.0) * SKY_EL_MAX_NORM) / SKY_EL_GAIN,
    0.004,
    1.555
  );
  float cosEl = cos(el);
  return normalize(vec3(sin(az) * cosEl, sin(el), -cos(az) * cosEl));
}

float sphereHitDist(float rdy, float altitude) {
  float b = EARTH_RADIUS * rdy;
  return -b + sqrt(max(0.0, b * b + altitude * (2.0 * EARTH_RADIUS + altitude)));
}

// ===== 高速・決定論的 2D / 3D プロシージャルノイズ =====

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float hash13(vec3 p3) {
  p3 = fract(p3 * 0.1031);
  p3 += dot(p3, p3.zyx + 31.32);
  return fract((p3.x + p3.y) * p3.z);
}

float valueNoise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash12(i);
  float b = hash12(i + vec2(1.0, 0.0));
  float c = hash12(i + vec2(0.0, 1.0));
  float d = hash12(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm2_3(vec2 p) {
  float v = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 3; i++) {
    v += amp * valueNoise2(p);
    p = ROT2 * p * 2.04 + vec2(13.7, 29.3);
    amp *= 0.5;
  }
  return v;
}

float valueNoise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);

  float n000 = hash13(i + vec3(0.0, 0.0, 0.0));
  float n100 = hash13(i + vec3(1.0, 0.0, 0.0));
  float n010 = hash13(i + vec3(0.0, 1.0, 0.0));
  float n110 = hash13(i + vec3(1.0, 1.0, 0.0));
  float n001 = hash13(i + vec3(0.0, 0.0, 1.0));
  float n101 = hash13(i + vec3(1.0, 0.0, 1.0));
  float n011 = hash13(i + vec3(0.0, 1.0, 1.0));
  float n111 = hash13(i + vec3(1.0, 1.0, 1.0));

  float nx00 = mix(n000, n100, u.x);
  float nx10 = mix(n010, n110, u.x);
  float nx01 = mix(n001, n101, u.x);
  float nx11 = mix(n011, n111, u.x);
  return mix(mix(nx00, nx10, u.y), mix(nx01, nx11, u.y), u.z);
}

// 積雲特有の丸く膨らむカリフラワー塊を作る 3D ビルロー（Worley 不要で高速かつ全方向に丸い立体感）
float billow3(vec3 p) {
  float n = valueNoise3(p);
  float b = 1.0 - abs(n * 2.0 - 1.0);
  // 頂部がふっくら丸く，谷に切れ目が入る積雲プロファイル
  return b * (0.72 + 0.28 * b);
}

float sampleCloudDensity(vec3 pos, float hf, vec2 wind, float morph, bool highDetail) {
  if (hf <= 0.001 || hf >= 0.999) return 0.0;

  // 複数の独立した積雲群（青空が約 55〜65% しっかり抜け，複数の綿雲が遠近感を持って並ぶスケール）
  vec2 wp = pos.xz * 0.78 + wind;
  vec2 warp = vec2(
    valueNoise2(wp * 0.65 + vec2(3.4, -2.1)),
    valueNoise2(wp * 0.65 + vec2(-2.9, 4.7))
  ) - 0.5;
  vec2 wpW = wp + warp * 0.55;

  float weather = fbm2_3(wpW * 0.92 + vec2(1.9, -2.4));
  // 雲と青空のメリハリをくっきり分ける（青空 58% 前後＋立体的で独立した積雲群 42% 前後）
  float coverage = smoothstep(0.495, 0.765, weather);
  if (coverage <= 0.001) return 0.0;

  // 積雲の垂直プロファイル：平らめの底面と，雲量が厚い中心ほど高く育つ入道ドーム
  float topCap = mix(0.32, 0.98, coverage);
  float baseRound = smoothstep(0.0, 0.14, hf);
  float topRound = 1.0 - smoothstep(topCap * 0.36, topCap, hf);
  float shape = coverage * baseRound * topRound;
  if (shape <= 0.001) return 0.0;

  // 上空の風シアーによる穏やかな傾き＋緩やかな湧き変わり
  vec3 q = pos * 1.20 + vec3(wind.x * 1.50 + hf * 0.28, -morph * 0.24, wind.y * 1.50 - hf * 0.16);

  // 低〜中周波の 3D ビルロー（ふっくらした綿雲の主塊）
  float b0 = billow3(q);
  float baseBillow = b0;
  vec3 q1 = ROT3 * q * 2.10 + vec3(7.3, -4.1, 11.2) + vec3(0.0, -morph * 0.32, 0.0);
  if (highDetail) {
    float b1 = billow3(q1);
    baseBillow = b0 * 0.56 + b1 * 0.44;
  }

  // 塊の輪郭をくっきり際立たせる
  float density = smoothstep(0.28, 0.82, shape * 1.24 + (baseBillow - 0.53) * 0.66);
  if (density <= 0.001) return 0.0;

  if (highDetail) {
    vec3 q2 = ROT3 * q1 * 2.16 + vec3(-5.9, 8.7, 3.4);
    float b2 = billow3(q2);
    vec3 q3 = ROT3 * q2 * 2.22 + vec3(12.4, 2.3, -9.1);
    float f3 = valueNoise3(q3);
    float fineErosion = 1.0 - (b2 * 0.68 + f3 * 0.32);
    // 雲の外縁・頂部ほどカリフラワー状に細かく彫り込み，輪郭の解像度を一段上げる
    float erodeWeight = mix(0.28, 0.62, hf) * (1.0 - density * 0.38);
    density = max(0.0, density - fineErosion * erodeWeight);
  }

  return density * 2.55;
}

// Henyey-Greenstein 位相関数（太陽側の透過光＝シルバーライニングと柔らかな前方散乱）
float hgPhase(float cosTheta, float g) {
  float g2 = g * g;
  float denom = max(0.05, 1.0 + g2 - 2.0 * g * cosTheta);
  return (1.0 - g2) / (4.0 * PI * denom * sqrt(denom));
}

// 太陽方向（手前右上 3/4 斜光）への 3 段階ライトマーチ：
// 1 段目のみ高精細ディテールを参照して小さなカリフラワー塊ごとの純白雲頂と空色ひだ影を彫り込む
float sampleSunTransmittance(vec3 pos, vec3 sunDir, vec2 wind, float morph, float localDensity) {
  float opticalDepth = 0.0;
  float stepDists[3];
  stepDists[0] = 0.095;
  stepDists[1] = 0.38;
  stepDists[2] = 0.94;

  float stepWeights[3];
  stepWeights[0] = 0.34;
  stepWeights[1] = 0.44;
  stepWeights[2] = 0.70;

  for (int j = 0; j < 3; j++) {
    vec3 lp = pos + sunDir * stepDists[j];
    float lh = length(lp + vec3(0.0, EARTH_RADIUS, 0.0)) - EARTH_RADIUS;
    float lhf = (lh - CLOUD_BOTTOM) / (CLOUD_TOP - CLOUD_BOTTOM);
    if (lhf <= 0.0 || lhf >= 1.0) break;
    opticalDepth += sampleCloudDensity(lp, lhf, wind, morph, j == 0) * stepWeights[j];
  }

  float tau = opticalDepth * 1.48;
  // 直接透過＋多重散乱（雲頂のまぶしい白と，ひだ奥の澄んだ空色影のダイナミックレンジを広げる）
  float direct = exp(-tau);
  float multi1 = exp(-tau * 0.32) * 0.56;
  float multi2 = exp(-tau * 0.09) * 0.24;
  float energy = max(direct, max(multi1, multi2));

  // カリフラワーのひだ・切れ目をくっきり際立たせる Powder 陰影
  float powder = 0.74 + 0.32 * (1.0 - exp(-localDensity * 4.2));
  return clamp(energy * powder, 0.14, 1.18);
}

// 高層の繊細な筋雲（巻雲）：刷毛で掃いたような風シアーの細い筆致を青空の抜け空間へ添える
vec4 evalHighCirrus(vec3 rd, vec3 sunDir, vec2 cirrusWind, vec3 sunTint) {
  if (rd.y < 0.03) return vec4(0.0);
  float tC = sphereHitDist(rd.y, CIRRUS_ALTITUDE);
  vec2 cp = (rd * tC).xz * 0.26 + cirrusWind;

  // 斜め上空のジェット気流方向へ細長く伸ばした異方性ドメインワープ
  mat2 shearRot = mat2(0.86, -0.51, 0.51, 0.86);
  vec2 sp = shearRot * cp;
  vec2 stretch = vec2(sp.x * 0.34, sp.y * 2.25);
  float warp = fbm2_3(stretch * 0.90 + vec2(3.1, -6.4));
  float streaks = fbm2_3(stretch * 1.85 + vec2(warp * 1.45, -warp * 0.45));
  float fineFibers = valueNoise2(stretch * 6.0 + vec2(warp * 2.3, 1.4));
  float regionMask = smoothstep(0.36, 0.70, fbm2_3(cp * 0.38 + vec2(-4.2, 2.1)));

  float wisp = smoothstep(0.50, 0.80, streaks * 0.74 + fineFibers * 0.26) * regionMask;
  float horizonFade = smoothstep(0.03, 0.16, rd.y);
  float alpha = clamp(wisp * 0.46 * horizonFade, 0.0, 0.48);

  float cosT = max(dot(rd, sunDir), 0.0);
  vec3 col = mix(vec3(0.97, 0.985, 1.0), sunTint, 0.25) * (1.0 + 0.14 * pow(cosT, 3.0));
  return vec4(col, alpha);
}

void main() {
  vec3 rd = skyUvToDir(vUv);
  float elev = clamp(rd.y, 0.0, 1.0);

  // ===== 4 区間スクロール連動の「陽光・大気の色温度」 =====
  // About＝澄んだ午後の光 → Apps/Works＝爽快な正午の白青 → Skills＝クリアな青緑空気感 → Contact＝ほんのり温かい光
  float warmMood = clamp(uLanternGlow, 0.0, 1.0);
  float mineralAir = clamp(uNeonGlow, 0.0, 1.0);
  float lateAfternoon = smoothstep(5200.0, 11200.0, uScrollY) * warmMood;

  // 太陽方向を「手前右上 3/4 の高角度（+X, +Y, +Z）」に置くことで，水溜まりから見上げる積雲の表側が
  // まぶしい純白の太陽光を受け，裏側とひだに澄んだ青空の立体影が落ちる（逆光による曇天グレー化を完全に防止）
  vec3 sunDir = normalize(vec3(0.62, 0.56, 0.55));
  // 遠景の水平線上空には柔らかな前方散乱用の天空グロー方向も用意して縁のシルバーライニングを添える
  vec3 rimGlowDir = normalize(vec3(0.58, 0.32, -0.75));
  float cosSun = dot(rd, sunDir);
  float cosRim = dot(rd, rimGlowDir);

  // 物理ベースの色温度パレット（濁ったボケ色は使わず，太陽光と大気散乱の色温度だけで変化させる）
  vec3 sunCol = vec3(1.06, 1.05, 1.02);
  sunCol = mix(sunCol, vec3(1.09, 1.02, 0.93), warmMood * 0.38);
  sunCol = mix(sunCol, vec3(1.02, 1.07, 1.07), mineralAir * 0.34);
  sunCol = mix(sunCol, vec3(1.13, 0.99, 0.86), lateAfternoon * 0.52);

  vec3 zenithCol = uSkyZenith;
  zenithCol = mix(zenithCol, vec3(0.11, 0.49, 0.85), mineralAir * 0.28);
  zenithCol = mix(zenithCol, vec3(0.16, 0.43, 0.84), lateAfternoon * 0.22);

  vec3 horizonCol = uSkyHorizon;
  horizonCol = mix(horizonCol, vec3(0.84, 0.96, 0.985), mineralAir * 0.28);
  horizonCol = mix(horizonCol, vec3(0.97, 0.945, 0.90), lateAfternoon * 0.32);

  // 雨上がりの澄み切った青空ドーム（深いコバルト天頂 → 鮮やかなアズール中空 → 明るい水平霞）
  float horizonBand = pow(1.0 - elev, 2.55);
  float midLift = pow(1.0 - elev, 1.28);
  vec3 midAzure = mix(zenithCol, vec3(0.36, 0.68, 0.97), 0.64);
  vec3 sky = mix(zenithCol, midAzure, midLift * 0.78);
  sky = mix(sky, horizonCol, horizonBand);

  // 太陽側の柔らかな天空の抜け感（眩しすぎず，空の奥行きを広げる）
  float rimGlow = pow(max(cosRim, 0.0), 6.0);
  sky += sunCol * rimGlow * 0.16 * (0.45 + 0.55 * (1.0 - elev));

  // 風の流れ・緩やかな湧き変わり・遠景スクロール視差（reduced-motion 時は静止 1 枚）
  float liveTime = uReduced > 0.5 ? 0.0 : uTimeSec;
  float scrollFar = uScrollY * 0.00022;
  vec2 cloudWind = vec2(liveTime * 0.020, -liveTime * 0.0075 + scrollFar);
  vec2 cirrusWind = vec2(liveTime * 0.028, -liveTime * 0.0050 + scrollFar * 0.52);
  float morph = liveTime * 0.038;

  // ===== Layer 2（背景）：高層の繊細な筋雲（巻雲）を積雲の奥に描く =====
  vec4 cirrus = evalHighCirrus(rd, rimGlowDir, cirrusWind, sunCol);
  sky = mix(sky, cirrus.rgb, cirrus.a);

  // ===== Layer 1（主役）：3D 多段階レイマーチング立体積雲 =====
  float tBot = sphereHitDist(rd.y, CLOUD_BOTTOM);
  float tTop = sphereHitDist(rd.y, CLOUD_TOP);
  float marchLen = max(0.0, tTop - tBot);

  if (marchLen > 0.01 && elev > 0.012) {
    float dt = marchLen / float(CLOUD_STEPS);
    // ジッターを一切入れず（モアレ・粒状感ゼロ），密な 26 ステップ＋雲表面初到達の半ステップ補間で滑らかな立体輪郭を得る
    float t = tBot + 0.5 * dt;

    // 太陽光散乱＋縁のシルバーライニング係数
    float phaseMain = clamp(mix(hgPhase(cosSun, 0.40), hgPhase(cosSun, -0.18), 0.42) * 4.1, 0.86, 1.58);
    float silverFactor = smoothstep(0.15, 0.92, max(cosRim, cosSun));

    // 晴天の積雲の環境光（濁った灰色を一切使わず，澄んだ空色とペリウィンクル青で立体的な陰影を刻む）
    vec3 ambTop = vec3(0.84, 0.92, 1.00);
    vec3 ambBot = mix(vec3(0.45, 0.61, 0.84), vec3(0.58, 0.72, 0.90), 0.32);
    ambBot = mix(ambBot, vec3(0.51, 0.60, 0.83), lateAfternoon * 0.36);
    ambBot = mix(ambBot, vec3(0.43, 0.67, 0.85), mineralAir * 0.30);

    float transmittance = 1.0;
    vec3 cloudAccum = vec3(0.0);
    float tWeighted = 0.0;
    float weightSum = 0.0;
    bool hitCloud = false;

    for (int i = 0; i < CLOUD_STEPS; i++) {
      vec3 pos = rd * t;
      float h = length(pos + vec3(0.0, EARTH_RADIUS, 0.0)) - EARTH_RADIUS;
      float hf = (h - CLOUD_BOTTOM) / (CLOUD_TOP - CLOUD_BOTTOM);

      float dens = sampleCloudDensity(pos, hf, cloudWind, morph, true);
      if (dens > 0.002) {
        // 雲の輪郭へ初めて入った瞬間に 1 回だけ半ステップ手前を補間し，スライス段差のない絹のように滑らかな縁を描く
        if (!hitCloud && i > 0) {
          float tMidHit = t - 0.5 * dt;
          vec3 posMid = rd * tMidHit;
          float hMid = length(posMid + vec3(0.0, EARTH_RADIUS, 0.0)) - EARTH_RADIUS;
          float hfMid = (hMid - CLOUD_BOTTOM) / (CLOUD_TOP - CLOUD_BOTTOM);
          float densMid = sampleCloudDensity(posMid, hfMid, cloudWind, morph, true);
          if (densMid > 0.002) {
            float sunMid = sampleSunTransmittance(posMid, sunDir, cloudWind, morph, densMid);
            float silverMid = mix(1.0, 1.38, exp(-densMid * 1.65) * silverFactor);
            float hBoostMid = mix(0.66, 1.24, smoothstep(0.04, 0.80, hfMid));
            vec3 directMid = sunCol * sunMid * phaseMain * hBoostMid * 0.94 * silverMid;
            float ambWMid = mix(0.50, 0.34, clamp(sunMid, 0.0, 1.0));
            vec3 litMid = directMid + mix(ambBot, ambTop, smoothstep(0.06, 0.85, hfMid)) * ambWMid;
            float stepTransMid = exp(-densMid * 1.15 * (dt * 0.5));
            float alphaMid = 1.0 - stepTransMid;
            cloudAccum += transmittance * litMid * alphaMid;
            float wMid = transmittance * alphaMid;
            tWeighted += tMidHit * wMid;
            weightSum += wMid;
            transmittance *= stepTransMid;
          }
        }
        hitCloud = true;

        float sunLight = sampleSunTransmittance(pos, sunDir, cloudWind, morph, dens);
        // 薄い外縁のシルバーライニング（雲の輪郭が太陽光を透かして純白に輝く）
        float silverEdge = mix(1.0, 1.38, exp(-dens * 1.65) * silverFactor);
        // 高い雲頂ほど直接日光をたっぷり受けてまぶしく輝き，下腹に明確な立体差を生む
        float heightSunBoost = mix(0.66, 1.24, smoothstep(0.04, 0.80, hf));
        vec3 directRad = sunCol * sunLight * phaseMain * heightSunBoost * 0.94 * silverEdge;

        // 澄んだ青みのある影の腹＋上空の空光
        float ambWeight = mix(0.50, 0.34, clamp(sunLight, 0.0, 1.0));
        vec3 ambientRad = mix(ambBot, ambTop, smoothstep(0.06, 0.85, hf)) * ambWeight;
        vec3 stepLit = directRad + ambientRad;

        float sigmaT = dens * 1.15;
        float stepTrans = exp(-sigmaT * dt);
        float alphaStep = 1.0 - stepTrans;
        cloudAccum += transmittance * stepLit * alphaStep;

        float w = transmittance * alphaStep;
        tWeighted += t * w;
        weightSum += w;

        transmittance *= stepTrans;
        if (transmittance < 0.015) {
          transmittance = 0.0;
          break;
        }
      }
      t += dt;
    }

    if (weightSum > 0.001) {
      float tAvg = tWeighted / weightSum;
      // 遠景の雲ほど明るく澄んだ水平霞へ溶け込む
      float aerialFade = 1.0 - exp(-max(0.0, tAvg - 2.8) * 0.075);
      vec3 aerialTint = mix(horizonCol, sky, 0.42);
      vec3 cloudPremult = mix(cloudAccum, aerialTint * (1.0 - transmittance), aerialFade * 0.62);
      sky = sky * transmittance + cloudPremult;
    }
  }

  fragColor = vec4(clamp(sky / SKY_HDR_SCALE, 0.0, 1.0), 1.0);
}
`;

// 水溜まりの最終描画シェーダー（ライト＝滑らかな白石床＋立体雲の鏡面水溜まり／ダーク＝夜の濡れたアスファルト）
export const PUDDLE_RENDER_FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uStateTex;
uniform sampler2D uSkyTex;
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
// ライトモード専用 Sky FBO の方向→UV 変換定数（PUDDLE_LIGHT_SKY_FRAGMENT_SHADER と完全一致）
const float SKY_AZ_GAIN = 2.6;
const float SKY_AZ_MAX_NORM = 1.89469;
const float SKY_EL_CENTER = 0.43;
const float SKY_EL_GAIN = 4.6;
const float SKY_EL_MAX_NORM = 2.18075;
const float SKY_HDR_SCALE = 1.45;

float safeAsinh(float x) {
  return log(x + sqrt(x * x + 1.0));
}

vec2 skyDirToUv(vec3 R) {
  float az = atan(R.x, -R.z);
  float el = asin(clamp(R.y, 0.0, 1.0));
  float u = 0.5 + 0.5 * (safeAsinh(az * SKY_AZ_GAIN) / SKY_AZ_MAX_NORM);
  float v = 0.5 + 0.5 * (safeAsinh((el - SKY_EL_CENTER) * SKY_EL_GAIN) / SKY_EL_MAX_NORM);
  return clamp(vec2(u, v), vec2(0.002), vec2(0.998));
}

vec3 sampleLightSkyDome(vec3 R) {
  return texture(uSkyTex, skyDirToUv(R)).rgb * SKY_HDR_SCALE;
}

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

// ライト：継ぎ目（タイル目地）の一切ない「ラフ仕上げの一枚白大理石」と鏡面水溜まり（地面 48〜55% : 水溜まり 45〜52%）．
// 多重ドメインワープのリッジ石脈（カラカッタ／ビアンコカララ調）＋3D 法線バンプによるリアルなザラつき石肌・
// 鉱物脈に沿う自然な吸湿滲み・多孔質濡れ暗化・水底石脈のスネル屈折を 100% プロシージャルで描く．

// 3D バンプ用のラフ石肌ハイト（乾いた大理石の繊細な天然ザラつきと穏やかな割肌うねり．紙やすり／スポンジ化を防ぐ実測振幅）
float sampleRoughMarbleRelief(vec2 p) {
  float broad = fbm2(p * 2.4 + vec2(-3.2, 4.7));
  float grain = valueNoise(p * 26.0 + vec2(5.4, -2.1));
  float micro = valueNoise(p * 68.0 + vec2(11.4, -6.2));
  return broad * 0.50 + grain * 0.30 + micro * 0.20;
}

// 一枚白大理石の模様（主石脈・枝脈・方解石クラウド・鉱物色味）を評価する（乾いた石・水底屈折で共通使用）
void evalRoughMarbleSurface(
  vec2 p,
  out vec3 marbleAlbedo,
  out float veinGroove,
  out float stoneTooth
) {
  // 大理石の斜め地層方向へ座標を回転させ，広大な 1 枚岩の自然な流れを作る
  mat2 veinRot = mat2(0.84, -0.54, 0.54, 0.84);
  vec2 mp = veinRot * p;

  // 2 段階ドメインワープ：直線的にならず本物の変成岩のようにうねり分岐する石脈軌道
  vec2 warpA = vec2(
    fbm2(mp * 0.42 + vec2(2.7, -4.1)),
    fbm2(mp * 0.42 + vec2(-5.3, 1.9))
  ) - 0.5;
  vec2 warpB = vec2(
    fbm2(mp * 1.18 + warpA * 1.35 + vec2(7.1, 3.3)),
    fbm2(mp * 1.18 + warpA * 1.35 + vec2(-2.9, -6.4))
  ) - 0.5;
  vec2 flow = mp + warpA * 1.70 + warpB * 0.56;

  // 主石脈（雄大に走るカラカッタ／ビアンコカララ調の主要ベインと淡い外周ハロー）
  float primaryField = fbm2(vec2(flow.x * 0.48, flow.y * 1.38));
  float primaryRidge = 1.0 - abs(primaryField * 2.0 - 1.0);
  float primaryHalo = pow(clamp(primaryRidge, 0.0, 1.0), 2.4);
  float primaryVein = pow(clamp(primaryRidge, 0.0, 1.0), 5.8);
  float primaryCore = pow(clamp(primaryRidge, 0.0, 1.0), 14.0);

  // 枝脈（主石脈から自然に枝分かれする繊細な鉱物クラック脈）
  vec2 fineFlow = mp * 1.24 + warpA * 1.30 + warpB * 0.92 + vec2(9.4, -3.7);
  float branchField = fbm2(vec2(fineFlow.x * 0.96, fineFlow.y * 2.30));
  float branchRidge = 1.0 - abs(branchField * 2.0 - 1.0);
  float branchVein = pow(clamp(branchRidge, 0.0, 1.0), 8.8);

  // 広域の方解石クラウド（澄んだ乳白域と，ほんのり落ち着いた淡石グレー域の奥行き）
  float calciteCloud = fbm2(mp * 0.64 + warpA * 0.85 + vec2(-3.6, 5.2));
  float mineralWash = smoothstep(0.30, 0.74, fbm2(flow * 1.08 + vec2(4.2, -7.8)));

  // ラフ研磨された石肌の微細な鉱物粒子トーン（控えめで上品な石の密度感）
  float medGrain = fbm2(p * 11.0 + vec2(1.3, -4.8));
  float fineGrain = valueNoise(p * 42.0);
  float microCrystal = smoothstep(0.82, 0.98, valueNoise(p * 88.0 + vec2(-8.2, 5.1)));

  // ベースの方解石白〜淡石グレー
  float baseMix = clamp(0.28 + calciteCloud * 0.58 + (medGrain - 0.5) * 0.16 + (fineGrain - 0.5) * 0.08, 0.0, 1.0);
  vec3 baseCol = mix(uSubstrateBase, uSubstrateAlt, baseMix);
  // 石脈の周りに広がる天然大理石特有の柔らかな鉱物ハロー
  vec3 haloCol = mix(uSubstrateBase * 0.91, uGroutOrGrain, 0.34);
  baseCol = mix(baseCol, haloCol, clamp(mineralWash * 0.28 + primaryHalo * 0.34, 0.0, 0.58));

  // 主石脈（澄んだスレート灰青）＋脈芯にほんのり宿る天然の温かなトープ鉱物色
  vec3 veinCol = mix(uGroutOrGrain * 0.92, vec3(0.42, 0.48, 0.57), 0.42);
  vec3 veinWarmCore = vec3(0.55, 0.51, 0.46);
  vec3 mixedVein = mix(veinCol, veinWarmCore, primaryCore * 0.42);

  float totalVein = clamp(primaryVein * 0.84 + branchVein * 0.50, 0.0, 1.0);
  marbleAlbedo = mix(baseCol, mixedVein, totalVein * 0.78);
  marbleAlbedo = mix(marbleAlbedo, veinCol * 0.72, primaryCore * 0.44);
  // ごく繊細な方解石結晶のきらめき
  marbleAlbedo = mix(marbleAlbedo, vec3(1.0), microCrystal * 0.10);

  veinGroove = clamp(primaryVein * 0.78 + branchVein * 0.45, 0.0, 1.0);
  stoneTooth = (medGrain - 0.5) * 0.55 + (fineGrain - 0.5) * 0.45;
}

// 広域の水溜まり盆地フィールド（乾いたラフ一枚大理石 48〜55% : 水溜まり 45〜52% のバランス）
float sampleLightPoolBasin(vec2 worldP) {
  vec2 warp = vec2(
    fbm2(worldP * 0.44 + vec2(3.7, -1.9)),
    fbm2(worldP * 0.44 + vec2(-2.4, 5.1))
  ) - 0.5;
  float poolBase = fbm2(worldP * 0.33 + warp * 0.42 + vec2(1.4, -2.1));
  float edgeDetail = (fbm2(worldP * 1.65 + warp * 0.25) - 0.5) * 0.095;
  return poolBase + edgeDetail;
}

void evalLightWhiteStonePuddle(
  vec2 worldP,
  out vec3 dryStoneLit,
  out float puddleMask,
  out float deepWater,
  out float dampCollar,
  out vec2 meniscusGrad,
  out float meniscusRing,
  out float veinWickMask
) {
  // まず水溜まりの滑らかな盆地境界を先に評価（高周波ノイズで海岸線が毛羽立つのを防ぎ，水溜まり内部のバンプ計算も省く）
  float basinVal = sampleLightPoolBasin(worldP);
  float eps = 0.022;
  float bx = sampleLightPoolBasin(worldP + vec2(eps, 0.0));
  float by = sampleLightPoolBasin(worldP + vec2(0.0, eps));
  meniscusGrad = vec2(bx - basinVal, by - basinVal) / eps;

  // 広域の滑らかな石盤うねりだけ海岸線へ反映（液体の張力で滑らかにつながったリアルな水際にする）
  float broadUndulation = fbm2(worldP * 2.1 + vec2(-3.2, 4.7));
  float poolField = basinVal + (0.5 - broadUndulation) * 0.024;

  // 乾いたラフ一枚大理石 48〜55% : 水溜まり 45〜52% の王道バランス
  float threshold = 0.454;
  puddleMask = smoothstep(threshold - 0.010, threshold + 0.011, poolField);
  deepWater = smoothstep(threshold + 0.004, threshold + 0.145, poolField);

  // 表面張力の細いメニスカス線（滑らかな水際を鮮明に縁取る）
  float edgeDelta = (poolField - (threshold - 0.002)) / 0.0082;
  meniscusRing = exp(-(edgeDelta * edgeDelta));

  // 水溜まりの完全に内側のピクセルは乾いた石肌の計算をスキップして 60fps を盤石にする
  if (puddleMask >= 0.995) {
    dryStoneLit = uSubstrateBase;
    dampCollar = 0.0;
    veinWickMask = 0.0;
    return;
  }

  vec3 marbleAlbedo;
  float veinGroove;
  float stoneTooth;
  evalRoughMarbleSurface(worldP, marbleAlbedo, veinGroove, stoneTooth);
  veinWickMask = veinGroove;

  // ===== 繊細でリアルな 3D ラフ石肌バンプ（実物のブラッシュド／本磨き粗面大理石の振幅）=====
  // 過度な ε 除算をやめ，滑らかな中域起伏＋細かな石肌ザラつきを自然な法線傾き（±0.28 以内）で合成する
  float dMed = 0.014;
  float hC = sampleRoughMarbleRelief(worldP) - veinGroove * 0.04;
  float hX = sampleRoughMarbleRelief(worldP + vec2(dMed, 0.0)) - veinGroove * 0.04;
  float hY = sampleRoughMarbleRelief(worldP + vec2(0.0, dMed)) - veinGroove * 0.04;

  // 繊細な石肌の微細ザラつき（46〜84 周期の微粒起伏をほどよく太陽光に拾わせる）
  float dMicro = 0.0045;
  float mC = valueNoise(worldP * 54.0);
  float mX = valueNoise((worldP + vec2(dMicro, 0.0)) * 54.0);
  float mY = valueNoise((worldP + vec2(0.0, dMicro)) * 54.0);

  vec2 slopeMed = vec2(hX - hC, hY - hC) * 2.25;
  vec2 slopeMicro = vec2(mX - mC, mY - mC) * 1.15;
  vec2 totalSlope = clamp(slopeMed + slopeMicro, vec2(-0.34), vec2(0.34));
  vec3 stoneN = normalize(vec3(-totalSlope.x, 1.0, -totalSlope.y));

  // 右上 3/4 からの直射日光＋澄んだ青空の環境光（大理石の石脈を潰さず，上品なザラつき手触りだけ立体化する）
  vec3 sunL = normalize(vec3(0.48, 0.68, -0.55));
  float ndotl = dot(stoneN, sunL);
  float diffuse = clamp(ndotl, 0.0, 1.0);
  float microShadow = clamp(-dot(totalSlope, sunL.xz) * 0.85, 0.0, 1.0);
  float mineralSheen = pow(clamp(dot(stoneN, normalize(sunL + vec3(0.0, 0.82, 0.57))), 0.0, 1.0), 28.0);

  dryStoneLit = marbleAlbedo * (0.83 + 0.24 * diffuse);
  dryStoneLit = mix(dryStoneLit, dryStoneLit * vec3(0.90, 0.93, 0.97), microShadow * 0.36);
  // ラフ大理石の微細な結晶面が光を拾う控えめな石の光沢
  dryStoneLit += vec3(1.0, 0.995, 0.985) * mineralSheen * 0.08;

  // 多孔質なラフ大理石の湿り帯：石肌と石脈に沿って不均一に水を吸い，一段しっとり暗く艶めく
  float porousOffset = stoneTooth * 0.022 + veinGroove * 0.024;
  dampCollar = smoothstep(threshold - 0.072, threshold - 0.003, poolField + porousOffset) * (1.0 - puddleMask * 0.86);

  vec3 dampTint = mix(vec3(0.79, 0.84, 0.90), vec3(0.68, 0.75, 0.84), veinGroove);
  dryStoneLit = mix(dryStoneLit, dryStoneLit * dampTint, dampCollar);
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
    // ライトモード：オフスクリーン Sky FBO から物理ベースの青空・立体積雲・高層巻雲を取得し，
    // 細い電線シルエットと世界観の映り込み（点描惑星・線の三角錐）だけネイティブ高解像度で重ねる．
    sky = sampleLightSkyDome(R);

    // 澄んだ青空と白雲を鋭く横切る 2 本の細い電線シルエット（波で歪むと本物の水面らしさが一気に際立つ）
    sky = mix(sky, vec3(0.11, 0.18, 0.30), wires * 0.64);

    // 世界観の映り込み：点描の惑星と 3 つの線の三角錐が青空鏡面にうっすら映る
    float planet = stippledPlanetMask(skyP, vec2(-0.34, -1.52), 0.32);
    sky = mix(sky, vec3(0.99, 0.995, 1.0), planet * uWorldReflAlpha * 0.68);

    float tYaw = uReduced > 0.5 ? 0.65 : timeSec * 0.16;
    float tetra1 = tetraWireMask(skyP, vec2( 0.36, -1.42), 0.11, tYaw, 0.48, 0.032);
    float tetra2 = tetraWireMask(skyP, vec2(-0.38, -1.78), 0.095, -tYaw * 0.75 + 1.2, 0.62, 0.034);
    float tetra3 = tetraWireMask(skyP, vec2( 0.34, -1.80), 0.09, tYaw * 0.55 + 2.4, 0.38, 0.035);
    sky = mix(sky, vec3(1.0, 0.97, 0.90), tetra1 * uWorldReflAlpha * 0.70);
    sky = mix(sky, uWorldAccents[2], tetra2 * uWorldReflAlpha * 0.62);
    sky = mix(sky, vec3(0.96, 0.94, 1.0), tetra3 * uWorldReflAlpha * 0.62);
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

  vec3 color;
  float waveGrad = length(vec2(dhdx, dhdy));
  float slopeEnergy = clamp(waveGrad * 14.0, 0.0, 1.0);

  if (uThemeDark > 0.5) {
    // ===== ダークモード：夜の濡れたアスファルト水溜まり（現行のお気に入り質感を維持）=====
    vec3 substrateColor;
    float microBump;
    float extraMask;
    evalWetAsphalt(refractedWorldP, substrateColor, microBump, extraMask);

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
    vec3 glints = evalSpecularGlints(N, V, uSpecularRoughness);
    color += glints * (0.38 + 0.82 * slopeEnergy);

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
    // ===== ライトモード：ラフ仕上げの一枚白大理石 × 澄んだ青空と立体雲を映す鏡面水溜まり =====
    // タイル目地の一切ない連続した天然白大理石（有機的な主石脈＆枝脈・3D 法線バンプによるリアルなザラつき石肌・
    // 多孔質濡れ暗化・くっきりメニスカス）と，波紋で石脈が屈折する鏡面水溜まりを合成する．
    vec3 dryStone;
    float puddleMask;
    float deepWater;
    float dampCollar;
    vec2 meniscusGrad;
    float meniscusRing;
    float veinWickMask;
    evalLightWhiteStonePuddle(
      worldP,
      dryStone,
      puddleMask,
      deepWater,
      dampCollar,
      meniscusGrad,
      meniscusRing,
      veinWickMask
    );

    // 乾いた大理石には波紋を出さず，水溜まり内部だけで水面法線を動かす
    float waterWaveMask = smoothstep(0.02, 0.30, puddleMask);
    // メニスカス縁では表面張力で水面がわずかに持ち上がるため，縁法線もブレンドする
    vec2 gradDir = length(meniscusGrad) > 1e-4 ? normalize(meniscusGrad) : vec2(0.0, 1.0);
    vec2 meniscusSlope = gradDir * meniscusRing * 0.24;

    vec3 N = normalize(vec3(
      -(dhdx * uNormalScale * waterWaveMask + breezeX * waterWaveMask + shorelineSlope.x) + meniscusSlope.x,
      1.0,
      -(dhdy * uNormalScale * waterWaveMask + breezeZ * waterWaveMask + shorelineSlope.y) + meniscusSlope.y
    ));

    // 水溜まり内部のみ：水底の一枚大理石と石脈をスネル屈折で歪ませて透かし，太陽光コースティクスを落とす
    vec3 subFloor = dryStone;
    if (puddleMask > 0.01) {
      vec3 Twater = refract(-V, N, AIR_TO_WATER_IOR);
      vec2 subP = worldP + Twater.xz * (uRefractionDepth / max(0.26, -Twater.y));
      vec3 subAlbedo;
      float subVeinGroove;
      float subTooth;
      evalRoughMarbleSurface(subP, subAlbedo, subVeinGroove, subTooth);

      // 水底のラフ大理石は水に浸かってしっとり深く沈み，浅瀬〜波紋で石脈がリアルに曲がって見える
      subFloor = subAlbedo * (0.94 + subTooth * 0.14);
      subFloor *= mix(vec3(0.74, 0.80, 0.88), vec3(0.55, 0.68, 0.84), deepWater);
    }

    // コースティクス（波の峰の太陽光集光）＋波の谷の澄んだ水色の屈折陰影（濁った灰色は使わない）
    float caustic = pow(clamp(convergence * 7.2, 0.0, 1.0), 1.32) * waterWaveMask;
    float troughDepth = pow(clamp(-convergence * 5.8, 0.0, 1.0), 1.25) * waterWaveMask;
    subFloor = mix(subFloor, subFloor * vec3(0.84, 0.92, 1.0), troughDepth * 0.42);
    subFloor += vec3(1.0, 0.99, 0.95) * caustic * 0.48;

    // 物理に忠実な浅深フレネル：浅瀬〜中深部で大理石の石脈が波紋に合わせてくっきり屈折して透け，
    // 深い中心部ほど 3D ボリューム立体雲と澄んだ青空をクリアな鏡面で映す
    float NdotV = clamp(dot(N, V), 0.0, 1.0);
    float schlick = WATER_F0 + (1.0 - WATER_F0) * pow(1.0 - NdotV, 5.0);
    float mirrorBase = mix(uFresnelMin, uFresnelMax, clamp(schlick * 3.6, 0.0, 1.0));
    float fresnel = clamp(
      mix(mirrorBase * 0.56, mix(0.70, 0.93, mirrorBase), smoothstep(0.0, 0.92, deepWater)),
      0.20,
      0.93
    );

    // 鏡面反射：波紋の急斜面ではわずかな RGB 色収差（プリズム分光）を軽量な Sky FBO 参照で加える
    vec3 R = reflect(-V, N);
    R.y = max(0.02, R.y);
    vec3 reflection = sampleSkyReflection(R, uTimeSec);
    if (slopeEnergy > 0.06 && waterWaveMask > 0.1) {
      vec3 dispAxis = normalize(vec3(N.x, 0.0, N.z) + vec3(1e-4, 0.0, 0.0));
      float dispAmt = 0.030 * slopeEnergy * waterWaveMask;
      vec3 Rr = normalize(R + dispAxis * dispAmt);
      vec3 Rb = normalize(R - dispAxis * dispAmt);
      Rr.y = max(0.02, Rr.y);
      Rb.y = max(0.02, Rb.y);
      vec3 refR = sampleLightSkyDome(Rr);
      vec3 refB = sampleLightSkyDome(Rb);
      reflection = vec3(
        mix(reflection.r, refR.r, 0.56),
        reflection.g,
        mix(reflection.b, refB.b, 0.56)
      );
    }

    vec3 waterSurface = mix(subFloor, reflection, fresnel);
    // 水溜まり中央でも波紋の集光コースティクスが澄んで輝くよう控えめに加算
    waterSurface += vec3(1.0, 0.99, 0.95) * caustic * 0.24 * (1.0 - fresnel * 0.45);

    // 鋭い太陽光の GGX 照り返し（水溜まり内部の波の肩だけにピンと光る）
    vec3 glints = evalSpecularGlints(N, V, uSpecularRoughness);
    waterSurface += glints * (0.28 + 1.45 * slopeEnergy) * waterWaveMask;

    // 乾いたラフ仕上げ一枚白大理石と鏡面水溜まりをシャープに合成
    color = mix(dryStone, waterSurface, puddleMask);

    // 湿り帯（ラフ石肌の濡れ縁＆石脈沿いの湿り）のしっとりしたサテン艶
    if (dampCollar > 0.01) {
      vec3 dampRefl = sampleLightSkyDome(reflect(-V, vec3(0.0, 1.0, 0.0)));
      color = mix(color, dampRefl, dampCollar * mix(0.18, 0.25, veinWickMask));
    }

    // 水溜まりのメニスカス濡れ縁：太陽側が細く白く光り，反対側に鮮明な接触影が落ちる
    if (meniscusRing > 0.02) {
      vec2 sunDir2D = normalize(vec2(0.58, -0.81));
      float sunFacing = dot(gradDir, sunDir2D);
      float rimHighlight = clamp(sunFacing, 0.0, 1.0) * meniscusRing;
      float rimContact = clamp(-sunFacing * 0.80 + 0.38, 0.0, 1.0) * meniscusRing;
      color = mix(color, vec3(0.50, 0.60, 0.74), rimContact * 0.42);
      color = mix(color, vec3(1.0), rimHighlight * 0.62);
    }

    // 雨粒（惑星の点）が水溜まりへ落ちた瞬間の澄んだ着水ハイライト（水溜まり内部のみ）
    if (uUseFloat > 0.5 && cState.z > 0.02 && waterWaveMask > 0.1) {
      float dropFlash = cState.z * cState.z * waterWaveMask;
      color = mix(color, vec3(1.0), clamp(dropFlash * 0.62, 0.0, 0.75));
    }

    // Hero → 水溜まりの波打ち際リング（灰色影をやめ，澄んだ空青の屈折縁＋白い光のエッジにする）
    if (ringCrest > 0.005) {
      color = mix(color, mix(uSkyZenith, vec3(0.45, 0.72, 0.98), 0.45), clamp(ringCrest * 0.30, 0.0, 0.40));
      color = mix(color, vec3(1.0), clamp(ringCrest * 0.58, 0.0, 0.72));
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
  fragColor = vec4(color * finalAlpha, finalAlpha);
}
`;
