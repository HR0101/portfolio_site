// シュヴァルツシルト時空の光線湾曲（測地線積分）と相対論的ドップラー増光による ASCII ブラックホール計算．
// ブラウザ・Canvas・DOM に依存しない純粋関数のみを置く（単体テスト tests/labo-blackhole.test.mjs からも直接読み込む）．

export type BlackHolePaletteId = 'thermal' | 'relativistic' | 'monochrome';

export const ASCII_RAMP = " .',-:;~+=*i1tfLCGO08%#@";
export const RING_GLYPHS = ['-', '/', '|', '\\'] as const;
export const COLOR_STEPS = 32;
export const RAY_STRIDE = 10;

export interface BlackHoleParams {
  // カメラの赤道面からの仰角（ラジアン）
  inclination: number;
  // 視線軸まわりのロール角（ラジアン）
  roll: number;
  // ケプラー回転の速さ倍率
  spin: number;
  // ドップラー増光の効き（0〜1）
  doppler: number;
  // ブラックホール中心からのカメラ距離（単位：2M）
  zoom: number;
}

export const DEFAULT_BH_PARAMS: BlackHoleParams = {
  inclination: 0.19,
  roll: -0.22,
  spin: 1.0,
  doppler: 0.85,
  zoom: 11.2,
};

export interface RayCache {
  cols: number;
  rows: number;
  aspect: number;
  inclination: number;
  roll: number;
  zoom: number;
  // 1 セルあたり RAY_STRIDE 要素：[r1, phi1, dop1, r2, phi2, dop2, ringGlow, ringAngle, starBright, captured]
  data: Float32Array;
}

export interface EvalMetrics {
  activeCells: number;
  peakHeat: number;
}

const R_HORIZON = 1.08;
const R_ISCO = 2.45;
const R_OUT = 9.0;
const FOV_SCALE = 0.56;
const MAX_STEPS = 58;

const PALETTE_STOPS: Readonly<Record<BlackHolePaletteId, ReadonlyArray<readonly [number, number, number]>>> = {
  thermal: [
    [0x12, 0x04, 0x07],
    [0x4a, 0x0f, 0x12],
    [0x9e, 0x28, 0x12],
    [0xe3, 0x64, 0x14],
    [0xf8, 0xb6, 0x48],
    [0xff, 0xf8, 0xe6],
  ],
  relativistic: [
    [0x1e, 0x09, 0x16],
    [0x82, 0x20, 0x2b],
    [0xc9, 0x54, 0x3b],
    [0x6e, 0x9b, 0xde],
    [0x72, 0xd4, 0xff],
    [0xf4, 0xfb, 0xff],
  ],
  monochrome: [
    [0x14, 0x17, 0x1e],
    [0x38, 0x3f, 0x4d],
    [0x6b, 0x74, 0x87],
    [0xa7, 0xb1, 0xc4],
    [0xdc, 0xe3, 0xf0],
    [0xff, 0xff, 0xff],
  ],
};

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, Number.isFinite(value) ? value : min));

const clamp01 = (value: number): number => clamp(value, 0, 1);

const smoothstep = (edge0: number, edge1: number, value: number): number => {
  if (edge0 === edge1) return value >= edge1 ? 1 : 0;
  const t = clamp01((value - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
};

const fract = (value: number): number => value - Math.floor(value);

const hash2D = (ix: number, iy: number): number =>
  fract(Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453123);

const toHex = (value: number): string => Math.round(clamp(value, 0, 255)).toString(16).padStart(2, '0');

export function clampBlackHoleParams(params: Partial<BlackHoleParams>): BlackHoleParams {
  const pick = (candidate: number | undefined, fallback: number, min: number, max: number) =>
    clamp(candidate !== undefined && Number.isFinite(candidate) ? candidate : fallback, min, max);
  return {
    inclination: pick(params.inclination, DEFAULT_BH_PARAMS.inclination, 0.06, 1.42),
    roll: pick(params.roll, DEFAULT_BH_PARAMS.roll, -0.85, 0.85),
    spin: pick(params.spin, DEFAULT_BH_PARAMS.spin, 0.15, 2.5),
    doppler: pick(params.doppler, DEFAULT_BH_PARAMS.doppler, 0, 1),
    zoom: pick(params.zoom, DEFAULT_BH_PARAMS.zoom, 8.5, 14.5),
  };
}

export function getGridDimensions(width: number, height: number): {
  cols: number;
  rows: number;
  cellW: number;
  cellH: number;
} {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return { cols: 0, rows: 0, cellW: 0, cellH: 0 };
  }
  const baseCellW = width < 640 ? 4 : 5;
  const baseCellH = width < 640 ? 6.5 : 8;
  const cols = Math.max(36, Math.min(300, Math.floor(width / baseCellW)));
  const rows = Math.max(28, Math.min(124, Math.floor(height / baseCellH)));
  return { cols, rows, cellW: width / cols, cellH: height / rows };
}

export function buildColorRamp(palette: BlackHolePaletteId, steps: number = COLOR_STEPS): string[] {
  const safeSteps = Math.max(2, Math.floor(Number.isFinite(steps) ? steps : COLOR_STEPS));
  const stops = PALETTE_STOPS[palette] ?? PALETTE_STOPS.thermal;
  const lastStop = stops.length - 1;
  const out: string[] = [];
  for (let i = 0; i < safeSteps; i += 1) {
    const pos = (i / (safeSteps - 1)) * lastStop;
    const idx = Math.min(lastStop - 1, Math.floor(pos));
    const f = pos - idx;
    const a = stops[idx];
    const b = stops[idx + 1];
    const r = a[0] + (b[0] - a[0]) * f;
    const g = a[1] + (b[1] - a[1]) * f;
    const bl = a[2] + (b[2] - a[2]) * f;
    out.push(`#${toHex(r)}${toHex(g)}${toHex(bl)}`);
  }
  return out;
}

// シュヴァルツシルト時空（M = 0.5 -> 事象の地平面 r_s = 1, 光子球 r_ph = 1.5, 臨界衝突係数 b_c = 2.598）で各セルの光線軌道を計算する
export function createRayCache(
  cols: number,
  rows: number,
  aspect: number,
  inclination: number,
  roll: number,
  zoom: number,
): RayCache {
  const safeCols = Math.max(1, Math.floor(Number.isFinite(cols) ? cols : 1));
  const safeRows = Math.max(1, Math.floor(Number.isFinite(rows) ? rows : 1));
  const safeAspect = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
  const safeParams = clampBlackHoleParams({ inclination, roll, zoom });

  const inc = safeParams.inclination;
  const rol = safeParams.roll;
  const camDist = safeParams.zoom;
  const data = new Float32Array(safeCols * safeRows * RAY_STRIDE);

  const sinInc = Math.sin(inc);
  const cosInc = Math.cos(inc);
  const camX = 0;
  const camY = camDist * sinInc;
  const camZ = camDist * cosInc;

  const fwdX = 0;
  const fwdY = -sinInc;
  const fwdZ = -cosInc;

  // Roll は camFwd 軸まわりに right / up 基底を回す
  const cosR = Math.cos(rol);
  const sinR = Math.sin(rol);
  const up0Y = cosInc;
  const up0Z = -sinInc;

  const rightX = cosR;
  const rightY = up0Y * sinR;
  const rightZ = up0Z * sinR;

  const upX = -sinR;
  const upY = up0Y * cosR;
  const upZ = up0Z * cosR;

  const scaleX = safeAspect >= 1 ? safeAspect : 1;
  const scaleY = safeAspect >= 1 ? 1 : 1 / safeAspect;
  // 縦長のモバイル画面でも降着円盤の左右が切れないよう画角を少し広げる
  const portraitBoost = safeAspect < 1 ? Math.min(1.52, 1 / Math.max(0.64, safeAspect)) : 1;
  const effFov = FOV_SCALE * portraitBoost;
  const escR = Math.max(camDist + 0.8, R_OUT + 2.0);
  const minHitR = R_ISCO * 0.85;
  const camR2Sq = camDist * camDist;

  for (let row = 0; row < safeRows; row += 1) {
    const ny = (0.5 - (row + 0.5) / safeRows) * 2;
    const sy = ny * scaleY;
    for (let col = 0; col < safeCols; col += 1) {
      const nx = ((col + 0.5) / safeCols - 0.5) * 2;
      const sx = nx * scaleX;

      let vx = fwdX + sx * effFov * rightX + sy * effFov * upX;
      let vy = fwdY + sx * effFov * rightY + sy * effFov * upY;
      let vz = fwdZ + sx * effFov * rightZ + sy * effFov * upZ;
      const vLen = Math.sqrt(vx * vx + vy * vy + vz * vz) || 1;
      vx /= vLen;
      vy /= vLen;
      vz /= vLen;

      let px = camX;
      let py = camY;
      let pz = camZ;

      const lx = py * vz - pz * vy;
      const ly = pz * vx - px * vz;
      const lz = px * vy - py * vx;
      const L2 = lx * lx + ly * ly + lz * lz;
      const b = Math.sqrt(L2);

      let minR = camDist;
      let captured = 0;
      let hitCount = 0;
      let r1 = 0;
      let phi1 = 0;
      let dop1 = 1;
      let r2 = 0;
      let phi2 = 0;
      let dop2 = 1;

      let r2Sq = camR2Sq;
      let r = camDist;
      const f0 = (-1.5 * L2) / (r2Sq * r2Sq * r);
      let ax0 = px * f0;
      let ay0 = py * f0;
      let az0 = pz * f0;

      for (let step = 0; step < MAX_STEPS; step += 1) {
        if (r < minR) minR = r;
        if (r < R_HORIZON) {
          captured = 1;
          break;
        }
        if (step > 4 && r > escR && px * vx + py * vy + pz * vz > 0) {
          break;
        }

        const h = r < 3.5 ? Math.max(0.06, 0.1 * (r - 0.96)) : Math.min(0.9, 0.17 * r);
        const hh = 0.5 * h * h;
        const qx = px + vx * h + ax0 * hh;
        const qy = py + vy * h + ay0 * hh;
        const qz = pz + vz * h + az0 * hh;

        const nr2Sq = qx * qx + qy * qy + qz * qz;
        const nr = Math.sqrt(nr2Sq) || 1e-6;
        const f1 = (-1.5 * L2) / (nr2Sq * nr2Sq * nr);
        const ax1 = qx * f1;
        const ay1 = qy * f1;
        const az1 = qz * f1;
        const nvx = vx + 0.5 * (ax0 + ax1) * h;
        const nvy = vy + 0.5 * (ay0 + ay1) * h;
        const nvz = vz + 0.5 * (az0 + az1) * h;

        // 赤道面 y = 0 の通過判定（ゼロ付近での二重カウントを防ぐ厳密片側通過）
        if (((py > 0 && qy <= 0) || (py < 0 && qy >= 0)) && hitCount < 2) {
          const frac = Math.abs(py) / (Math.abs(py) + Math.abs(qy) + 1e-12);
          const hx = px + (qx - px) * frac;
          const hz = pz + (qz - pz) * frac;
          const hr = Math.sqrt(hx * hx + hz * hz);
          if (hr >= minHitR && hr <= R_OUT) {
            const hPhi = Math.atan2(hz, hx);
            const tx = -hz / hr;
            const tz = hx / hr;
            const vMag = Math.sqrt(nvx * nvx + nvy * nvy + nvz * nvz) || 1;
            const ux = nvx / vMag;
            const uz = nvz / vMag;
            const beta = Math.min(0.56, Math.sqrt(0.5 / Math.max(1.1, hr - 1.0)));
            const gamma = 1 / Math.sqrt(1 - beta * beta);
            const cosAlpha = -(tx * ux + tz * uz);
            const dop = 1 / (gamma * Math.max(0.25, 1 - beta * cosAlpha));
            if (hitCount === 0) {
              r1 = hr;
              phi1 = hPhi;
              dop1 = dop;
            } else {
              r2 = hr;
              phi2 = hPhi;
              dop2 = dop;
            }
            hitCount += 1;
          }
        }

        px = qx;
        py = qy;
        pz = qz;
        vx = nvx;
        vy = nvy;
        vz = nvz;
        r2Sq = nr2Sq;
        r = nr;
        ax0 = ax1;
        ay0 = ay1;
        az0 = az1;
      }

      const ringGlow = captured === 0
        ? Math.exp(-Math.pow((b - 2.61) / 0.095, 2)) * (minR < 2.25 ? 1.12 : 0.36)
        : 0;
      const ringAngle = Math.atan2(ny, nx);

      let starBright = 0;
      if (captured === 0) {
        const vNorm = Math.sqrt(vx * vx + vy * vy + vz * vz) || 1;
        const bx = vx / vNorm;
        const by = vy / vNorm;
        const bz = vz / vNorm;
        const u = (Math.atan2(bz, bx) + Math.PI) * 26;
        const v = (Math.asin(clamp(by, -1, 1)) + Math.PI * 0.5) * 26;
        const iu = Math.floor(u);
        const iv = Math.floor(v);
        const starRoll = hash2D(iu, iv);
        if (starRoll > 0.9) {
          // 粗いセル全体を点灯させて階段状の帯が出ないよう，セル内 1 点付近だけ星を置く
          const sxOff = 0.25 + 0.5 * hash2D(iu + 17, iv + 31);
          const syOff = 0.25 + 0.5 * hash2D(iu + 53, iv + 7);
          const dist = Math.hypot(u - iu - sxOff, v - iv - syOff);
          if (dist < 0.065) {
            starBright = clamp((1 - dist / 0.065) * ((starRoll - 0.9) / 0.1), 0, 1) * 0.45;
          }
        }
      }

      const base = (row * safeCols + col) * RAY_STRIDE;
      data[base] = r1;
      data[base + 1] = phi1;
      data[base + 2] = dop1;
      data[base + 3] = r2;
      data[base + 4] = phi2;
      data[base + 5] = dop2;
      data[base + 6] = ringGlow;
      data[base + 7] = ringAngle;
      data[base + 8] = starBright;
      data[base + 9] = captured;
    }
  }

  return {
    cols: safeCols,
    rows: safeRows,
    aspect: safeAspect,
    inclination: safeParams.inclination,
    roll: safeParams.roll,
    zoom: camDist,
    data,
  };
}

function evalDiskHit(
  r: number,
  phi: number,
  dopVal: number,
  timeSec: number,
  spin: number,
  doppler: number,
): { lum: number; temp: number } {
  const rr = r / 2.75;
  const omega = (spin * 2.1) / (rr * Math.sqrt(rr));
  const a = phi - omega * timeSec;
  const innerEdge = smoothstep(2.2, 2.85, r);
  const outerFade = smoothstep(R_OUT, 4.6, r);
  const invR = 2.75 / Math.max(2.2, r);
  const radial = innerEdge * outerFade * invR * Math.sqrt(Math.sqrt(invR));

  const logR = Math.log(Math.max(1.1, r));
  const s1 = 0.5 + 0.5 * Math.sin(3 * a + 6.4 * logR);
  const s2 = 0.5 + 0.5 * Math.sin(5 * a - 9.6 * logR + 1.3);
  const s3 = 0.5 + 0.5 * Math.sin(8 * a + 12.8 * logR - 0.7 * timeSec);
  const rings = 0.5 + 0.5 * Math.sin(r * 11.2 + 1.05 * Math.sin(3 * a - 2.0 * logR));
  const filament = 0.24 + 0.76 * (0.34 * s1 + 0.28 * s2 + 0.18 * s3 + 0.2 * rings);

  const effDop = 1 + (dopVal - 1) * doppler;
  const clampedDop = Math.max(0.25, effDop);
  const beam = clampedDop * clampedDop * Math.sqrt(Math.sqrt(clampedDop));
  const lum = radial * filament * beam * 1.24;
  const baseTemp = clamp01(0.2 + 0.6 * Math.sqrt(clamp01(radial)) * (0.58 + 0.42 * filament));
  const temp = clamp01(baseTemp + (effDop - 1) * 0.62);
  return { lum, temp };
}

export function evaluateBlackHoleGrid(
  cache: RayCache,
  timeSec: number,
  spin: number,
  doppler: number,
  outGlyphs: Uint8Array,
  outColors: Uint8Array,
  colorSteps: number = COLOR_STEPS,
): EvalMetrics {
  const count = cache.cols * cache.rows;
  const safeTime = Number.isFinite(timeSec) ? timeSec : 0;
  const safeSpin = clamp(spin, 0.15, 2.5);
  const safeDoppler = clamp01(doppler);
  const steps = Math.max(2, Math.floor(colorSteps));
  const rampMax = ASCII_RAMP.length - 1;
  const data = cache.data;

  let activeCells = 0;
  let peakHeat = 0;

  for (let i = 0; i < count; i += 1) {
    const base = i * RAY_STRIDE;
    if (data[base + 9] >= 0.5) {
      outGlyphs[i] = 0;
      outColors[i] = 0;
      continue;
    }

    const r1 = data[base];
    const r2 = data[base + 3];
    const ringGlow = data[base + 6];
    const ringAngle = data[base + 7];
    const starBright = data[base + 8];

    let diskLum = 0;
    let tempSum = 0;
    let weightSum = 0;

    if (r1 > 0) {
      const h1 = evalDiskHit(r1, data[base + 1], data[base + 2], safeTime, safeSpin, safeDoppler);
      diskLum += h1.lum;
      tempSum += h1.temp * h1.lum;
      weightSum += h1.lum;
    }
    if (r2 > 0) {
      const h2 = evalDiskHit(r2, data[base + 4], data[base + 5], safeTime, safeSpin, safeDoppler);
      const l2 = h2.lum * 0.94;
      diskLum += l2;
      tempSum += h2.temp * l2;
      weightSum += l2;
    }

    const ringPulse = ringGlow > 0.01
      ? 0.95 * ringGlow * (0.84 + 0.16 * Math.sin(ringAngle * 2 - safeTime * 1.8))
      : 0;
    const totalLum = diskLum + ringPulse;

    if (totalLum < 0.036) {
      if (starBright > 0) {
        const twinkle = 0.68 + 0.32 * Math.sin(safeTime * 1.7 + starBright * 40);
        outGlyphs[i] = starBright * twinkle > 0.24 ? 3 : 1;
        outColors[i] = Math.min(steps - 1, Math.floor(steps * 0.78));
      } else {
        outGlyphs[i] = 0;
        outColors[i] = 0;
      }
      continue;
    }

    const avgTemp = weightSum > 1e-4
      ? clamp01((tempSum / weightSum) + ringPulse * 0.28)
      : clamp01(0.45 + 0.5 * ringPulse);

    const mapped = Math.pow(clamp01(totalLum / 1.48), 0.78);
    outGlyphs[i] = Math.max(1, Math.min(rampMax, Math.round(mapped * rampMax)));

    outColors[i] = Math.min(steps - 1, Math.max(0, Math.round(avgTemp * (steps - 1))));
    activeCells += 1;
    if (totalLum > peakHeat) peakHeat = totalLum;
  }

  return { activeCells, peakHeat };
}
