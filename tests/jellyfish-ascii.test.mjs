import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ts = require('typescript');

function loadJellyfishEngine() {
  const activePath = path.resolve(process.cwd(), 'src/app/studio/jellyfish-engine.ts');
  const parkedPath = path.resolve(process.cwd(), 'src/disabled/studio/jellyfish-engine.ts');
  const enginePath = fs.existsSync(activePath) ? activePath : parkedPath;
  const source = fs.readFileSync(enginePath, 'utf8');
  const transpiled = ts.transpileModule(source, {
    fileName: enginePath,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  });
  const mod = { exports: {} };
  const fn = new Function('exports', 'require', 'module', transpiled.outputText);
  fn(mod.exports, require, mod);
  return mod.exports;
}

const engine = loadJellyfishEngine();

test('creates 9 depth-layered jellyfish across hero, mid, and deep tiers with 372 tentacles', () => {
  const sim = engine.createJellyfishSim(42);
  assert.equal(sim.jellies.length, 9);
  assert.equal(sim.totalTentacles, 372);

  const heroes = sim.jellies.filter(j => j.tier === 'hero');
  const mids = sim.jellies.filter(j => j.tier === 'mid');
  const deep = sim.jellies.filter(j => j.tier === 'deep');

  assert.equal(heroes.length, 2);
  assert.equal(mids.length, 3);
  assert.equal(deep.length, 4);

  for (const h of heroes) {
    assert.ok(h.scale >= 0.68 && h.scale <= 0.84, `hero scale ${h.scale} out of range`);
    assert.ok(h.posZ >= 0.15 && h.posZ <= 0.65, `hero z ${h.posZ} out of range`);
    assert.equal(h.tentacleCount, 72);
    assert.equal(h.bellRows, 40);
    assert.equal(h.bellCols, 64);
    assert.equal(h.canalCount, 12);
    assert.equal(h.armRows, 56);
    assert.equal(h.armCols, 7);
    assert.equal(h.tentacleSteps, 36);
  }

  for (const m of mids) {
    assert.ok(m.scale >= 0.44 && m.scale <= 0.6, `mid scale ${m.scale} out of range`);
    assert.ok(m.posZ >= -0.75 && m.posZ <= 0.05, `mid z ${m.posZ} out of range`);
    assert.equal(m.tentacleCount, 44);
    assert.equal(m.bellRows, 28);
    assert.equal(m.bellCols, 46);
    assert.equal(m.canalCount, 8);
    assert.equal(m.armRows, 40);
    assert.equal(m.armCols, 5);
    assert.equal(m.tentacleSteps, 26);
  }

  for (const d of deep) {
    assert.ok(d.scale >= 0.24 && d.scale <= 0.38, `deep scale ${d.scale} out of range`);
    assert.ok(d.posZ >= -2.15 && d.posZ <= -0.95, `deep z ${d.posZ} out of range`);
    assert.equal(d.tentacleCount, 24);
    assert.equal(d.bellRows, 20);
    assert.equal(d.bellCols, 32);
    assert.equal(d.canalCount, 6);
    assert.equal(d.armRows, 26);
    assert.equal(d.armCols, 4);
    assert.equal(d.tentacleSteps, 18);
  }

  const grid = engine.createJellyfishGrid(160, 88);
  const tel = engine.renderJellyfishSim(grid, sim);
  assert.equal(tel.jellies, 9);
  assert.equal(tel.tentacles, sim.totalTentacles);
});

test('different seeds diverge across initial agent states and beat intervals remain irregular', () => {
  const simA = engine.createJellyfishSim(101);
  const simB = engine.createJellyfishSim(202);

  let posDiffs = 0;
  for (let i = 0; i < simA.jellies.length; i++) {
    if (
      Math.abs(simA.jellies[i].posX - simB.jellies[i].posX) > 1e-4 ||
      Math.abs(simA.jellies[i].posY - simB.jellies[i].posY) > 1e-4
    ) {
      posDiffs++;
    }
  }
  assert.ok(posDiffs >= 8, `expected divergent placements across seeds, got ${posDiffs}`);

  const durationsSeen = new Set();
  for (let step = 0; step < 360; step++) {
    engine.stepJellyfishSim(simA, 0.04, { aspectRatio: 16 / 9 });
    for (const j of simA.jellies) {
      durationsSeen.add(Math.round((j.beatDuration + j.beatRestDuration) * 100));
    }
  }
  assert.ok(simA.beats > 10, `expected > 10 cumulative beats over 14.4s, got ${simA.beats}`);
  assert.ok(durationsSeen.size > 12, `expected irregular beat durations across bloom, got ${durationsSeen.size}`);
});

test('maintains widescreen aspect scaling and horizontal bounds containment over long cruise', () => {
  const sim = engine.createJellyfishSim(777);
  engine.stepJellyfishSim(sim, 0.02, { aspectRatio: 4 / 3 });
  const narrowHalfW = sim.worldHalfW;

  engine.stepJellyfishSim(sim, 0.02, { aspectRatio: 16 / 9 });
  const wideHalfW = sim.worldHalfW;
  assert.ok(wideHalfW > narrowHalfW, `expected 16:9 worldHalfW (${wideHalfW}) > 4:3 (${narrowHalfW})`);

  for (let step = 0; step < 500; step++) {
    engine.stepJellyfishSim(sim, 0.04, { aspectRatio: 16 / 9, pointerX: 0.5, pointerY: 0.5 });
  }
  for (let step = 0; step < 400; step++) {
    engine.stepJellyfishSim(sim, 0.25, { aspectRatio: 16 / 9 });
  }

  let lowerHalfCount = 0;
  let upperHalfCount = 0;
  for (const j of sim.jellies) {
    const depthScale = (4.0 - j.zHome) / 4.0;
    const maxBoundX = sim.worldHalfW * 1.18 * depthScale;
    const maxBoundY = sim.worldHalfH * 1.15 * depthScale;
    assert.ok(Math.abs(j.posX) <= maxBoundX, `agent ${j.id} escaped X bound: ${j.posX} vs ${maxBoundX}`);
    assert.ok(Math.abs(j.posY) <= maxBoundY, `agent ${j.id} escaped Y bound: ${j.posY} vs ${maxBoundY}`);
    if (j.posY < -0.1) lowerHalfCount++;
    if (j.posY > 0.1) upperHalfCount++;
  }
  assert.ok(lowerHalfCount >= 2, `expected >= 2 jellies in lower half after 120s cruise, got ${lowerHalfCount}`);
  assert.ok(upperHalfCount >= 2, `expected >= 2 jellies in upper half after 120s cruise, got ${upperHalfCount}`);
});

test('triggerJellyfishImpulse cascades comb wave by distance and boosts photon output', () => {
  const simCalm = engine.createJellyfishSim(512);
  const simFlash = engine.createJellyfishSim(512);

  for (let i = 0; i < 30; i++) {
    engine.stepJellyfishSim(simCalm, 0.033, { aspectRatio: 16 / 10 });
    engine.stepJellyfishSim(simFlash, 0.033, { aspectRatio: 16 / 10 });
  }

  engine.triggerJellyfishImpulse(simFlash, 0.25, 0.45);
  const alarmTimes = simFlash.jellies.map(j => j.alarmStartSec);
  const minAlarm = Math.min(...alarmTimes);
  const maxAlarm = Math.max(...alarmTimes);
  assert.ok(maxAlarm - minAlarm > 0.15, `expected distance-staggered cascade (${minAlarm}..${maxAlarm})`);

  // Step forward 0.7s so nearby & mid jellies are inside their comb-wave peak
  for (let i = 0; i < 22; i++) {
    engine.stepJellyfishSim(simCalm, 0.033, { aspectRatio: 16 / 10 });
    engine.stepJellyfishSim(simFlash, 0.033, { aspectRatio: 16 / 10 });
  }

  const gridCalm = engine.createJellyfishGrid(200, 104);
  const gridFlash = engine.createJellyfishGrid(200, 104);
  const telCalm = engine.renderJellyfishSim(gridCalm, simCalm);
  const telFlash = engine.renderJellyfishSim(gridFlash, simFlash);

  assert.ok(telFlash.lightRaw > telCalm.lightRaw, `expected flash light (${telFlash.lightRaw}) > calm (${telCalm.lightRaw})`);
  assert.ok(engine.evalAlarm(simFlash.timeSec, alarmTimes[0], 0.5, 0) > 0);
});

test('renders widescreen bloom across left/center/right thirds with bounded RGB and filament glyphs', () => {
  const sim = engine.createJellyfishSim(999);
  for (let i = 0; i < 20; i++) {
    engine.stepJellyfishSim(sim, 0.033, { aspectRatio: 200 / 104 });
  }

  const grid = engine.createJellyfishGrid(200, 104);
  const tel = engine.renderJellyfishSim(grid, sim, { cellAspect: 0.56, visualCenterYFrac: 0.48 });

  let leftHits = 0;
  let centerHits = 0;
  let rightHits = 0;
  let filamentHits = 0;
  const filamentSet = new Set(['|', '/', '\\', ':', '.']);

  for (let r = 0; r < grid.rows; r++) {
    for (let c = 0; c < grid.cols; c++) {
      const idx = r * grid.cols + c;
      const ch = grid.charOut[idx];
      if (ch !== ' ') {
        if (c < 66) leftHits++;
        else if (c < 134) centerHits++;
        else rightHits++;
        if (filamentSet.has(ch)) filamentHits++;
      }

      assert.ok(grid.outR[idx] >= 0 && grid.outR[idx] <= 255);
      assert.ok(grid.outG[idx] >= 0 && grid.outG[idx] <= 255);
      assert.ok(grid.outB[idx] >= 0 && grid.outB[idx] <= 255);
      assert.ok(grid.hazeR[idx] >= 0 && grid.hazeR[idx] <= 128);
      assert.ok(grid.hazeG[idx] >= 0 && grid.hazeG[idx] <= 128);
      assert.ok(grid.hazeB[idx] >= 0 && grid.hazeB[idx] <= 128);
    }
  }

  assert.ok(leftHits > 25, `expected jellyfish glyphs in left third, got ${leftHits}`);
  assert.ok(centerHits > 25, `expected jellyfish glyphs in center third, got ${centerHits}`);
  assert.ok(rightHits > 25, `expected jellyfish glyphs in right third, got ${rightHits}`);
  assert.ok(filamentHits > 20, `expected directional filament glyphs, got ${filamentHits}`);
  assert.match(tel.lightFormatted, /^[0-9]\.[0-9]e\+[0-9]+$/);
});

test('handles NaN, negative, zero, and huge dt safely without corrupting state', () => {
  const sim = engine.createJellyfishSim(1234);
  const t0 = sim.timeSec;

  engine.stepJellyfishSim(sim, Number.NaN);
  assert.equal(sim.timeSec, t0);

  engine.stepJellyfishSim(sim, -0.5);
  assert.equal(sim.timeSec, t0);

  engine.stepJellyfishSim(sim, 0);
  assert.equal(sim.timeSec, t0);

  engine.stepJellyfishSim(sim, 5.0);
  assert.ok(sim.timeSec > t0 && sim.timeSec <= t0 + 0.29, `clamped elapsed ${sim.timeSec}`);

  for (const j of sim.jellies) {
    assert.ok(Number.isFinite(j.posX) && Number.isFinite(j.posY) && Number.isFinite(j.posZ));
    assert.ok(Number.isFinite(j.velX) && Number.isFinite(j.velY) && Number.isFinite(j.velZ));
  }
});
