// 路地裏の景色シェーダーの共通パーツ（看板・窓・建物・電柱・電線・提灯・自販機・傘の人）

export const ALLEY_BUILDINGS_CHUNK = `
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
`;
