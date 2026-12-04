// 水溜まり本体シェーダーのノイズ・映り込み・路面質感・空・GGX 鏡面反射チャンク

export const PUDDLE_RENDER_SURFACE_CHUNKS = `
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
`;
