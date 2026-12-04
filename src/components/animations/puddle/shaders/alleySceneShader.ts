// 路地裏の景色シェーダー（章別 6 シーン＋main）
import { ALLEY_BUILDINGS_CHUNK } from './alleyBuildingsChunk';

const ALLEY_SCENE_HEADER = `#version 300 es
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
`;

const ALLEY_SCENE_CHAPTERS = `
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

export const PUDDLE_SCENE_FRAGMENT_SHADER =
  ALLEY_SCENE_HEADER + ALLEY_BUILDINGS_CHUNK + ALLEY_SCENE_CHAPTERS;
