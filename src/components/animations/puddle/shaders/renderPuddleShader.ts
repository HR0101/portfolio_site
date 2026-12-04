// 水溜まり本体フラグメントシェーダー（ユニフォーム定義＋main 合成）
import { PUDDLE_RENDER_SURFACE_CHUNKS } from './renderSurfaceChunks';

const PUDDLE_RENDER_HEADER = `#version 300 es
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
`;

const PUDDLE_RENDER_MAIN = `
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

export const PUDDLE_RENDER_FRAGMENT_SHADER =
  PUDDLE_RENDER_HEADER + PUDDLE_RENDER_SURFACE_CHUNKS + PUDDLE_RENDER_MAIN;
