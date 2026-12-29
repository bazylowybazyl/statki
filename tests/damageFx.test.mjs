// Efekty zniszczeń kadłuba (src/3d/damageFx/): model upustu powietrza (czysta funkcja czasu) i pula „gaz w próżni”
// — grafy TSL budowane do WGSL w Node (bez GPU), paczki przez budowniczego puli efektów broni.
// node --test tests/damageFx.test.mjs
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three/webgpu';
import { createVentProfile, setupVentProfile, ventPressure, ventBurst, ventSurgeIn, ventDone, VENT_SURGE_CAP } from '../src/3d/damageFx/ventModel.js';
import { GasJet, JET, JET_CAP, JET_STRIDE, JET_ORDER } from '../src/3d/damageFx/gasJet.js';
import {
  breachBlast, ventStep, engineBlast, engineStep,
  HP_KIND, HP_POP_CAP, HP_ROCKET_CAP, FIRE_HOT, FIRE_COOL, CELL_HOT, CELL_COOL, hardpointBlast, hardpointStep, rocketStep, rocketPop, KIERUNEK_PIONU
} from '../src/3d/damageFx/recipes.js';
import {
  PULSE_COLLAPSE, breachPulse, ventPulseStep, enginePulseStart, enginePulseStep, hardpointPulse, hardpointPulseStep, rocketPulseStep, rocketPulsePop
} from '../src/3d/damageFx/recipesImpuls.js';
import { GpuFx, BSTRIDE } from '../src/3d/weapons/gpuFx.js';
import { FxPoolOrigin } from '../src/3d/fx/gpuPoolOrigin.js';
import { LightGrid } from '../src/3d/fx/lightGrid.js';
import { FxLights, swiatlaZdarzenia } from '../src/3d/fx/fxLights.js';
import { fxRandom } from '../src/3d/fx/fxRandom.js';
import { createTile2DTexture } from '../src/3d/fx/noise.js';
import { ActiveCarrier } from '../src/game/carrierVelocity.js';

const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
const renderer = new THREE.WebGPURenderer({ canvas });
renderer.hasFeature = () => false;
function buildMesh(mesh) {
  const b = renderer.backend.createNodeBuilder(mesh, renderer);
  b.material = mesh.material;
  b.scene = new THREE.Scene();
  b.camera = new THREE.OrthographicCamera();
  b.context.material = mesh.material;
  b.build();
  return b;
}
function buildCompute(node) {
  const b = renderer.backend.createNodeBuilder(node, renderer);
  b.build();
  return b.computeShader;
}

// --- model upustu -------------------------------------------------------------------

test('upust: to samo ziarno = ten sam przebieg, inne ziarno = inny', () => {
  const a = setupVentProfile(createVentProfile(), 1234, 6, 1);
  const b = setupVentProfile(createVentProfile(), 1234, 6, 1);
  const c = setupVentProfile(createVentProfile(), 99, 6, 1);
  let diff = 0;
  for (let t = 0; t <= 7; t += 0.05) {
    assert.equal(ventPressure(a, t), ventPressure(b, t));
    diff += Math.abs(ventPressure(a, t) - ventPressure(c, t));
  }
  assert.ok(diff > 0.5, 'inne ziarno zmienia przebieg');
});

test('upust: wyrzut na starcie, spadek, cisza po końcu, wartości skończone i nieujemne', () => {
  for (const seed of [1, 7, 20261125, 0xFFFFFFFF]) {
    for (const dur of [1.2, 4, 6.5, 14]) {
      const P = setupVentProfile(createVentProfile(), seed, dur, 1);
      assert.ok(ventPressure(P, 0) > 1.5, 'start powyżej pełnego strumienia (wyrzut)');
      assert.equal(ventPressure(P, -0.1), 0);
      let early = 0; let late = 0; let n = 0;
      for (let t = 0; t <= dur * 1.3; t += dur / 400) {
        const p = ventPressure(P, t);
        assert.ok(Number.isFinite(p) && p >= 0 && p < 4, `p(${t}) = ${p}`);
        if (t < dur * 0.25) early += p; else if (t > dur * 0.75 && t <= dur) late += p;
        n++;
      }
      assert.ok(late < early * 0.25, `końcówka słabsza od początku (${late} vs ${early})`);
      assert.equal(ventPressure(P, dur * 1.16), 0, 'cisza po końcu');
      assert.equal(ventDone(P, dur * 1.2), true);
      assert.equal(ventDone(P, dur * 0.9), false);
      assert.ok(ventBurst(P, 0) === 1 && ventBurst(P, 1) < 0.02, 'wyrzut gaśnie w ułamku sekundy');
    }
  }
});

test('upust: skok ciśnienia (gródź) łapany dokładnie raz przy dowolnym kroku klatki', () => {
  let withSurge = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const P = setupVentProfile(createVentProfile(), seed * 7919, 7, 1);
    assert.ok(P.surges >= 0 && P.surges <= VENT_SURGE_CAP);
    if (!P.surges) continue;
    withSurge++;
    for (const dt of [1 / 240, 1 / 60, 1 / 17]) {
      let hits = 0;
      for (let t = dt; t <= 9; t += dt) if (ventSurgeIn(P, t - dt, t) >= 0) hits++;
      assert.ok(hits >= 1 && hits <= P.surges, `skoki ${hits} / ${P.surges} przy dt ${dt}`);
    }
    // skok podnosi ciśnienie względem chwili tuż przed nim (uśrednione po trzepotaniu)
    const t0 = P.surgeT[0];
    let before = 0; let after = 0;
    for (let k = 1; k <= 20; k++) { before += ventPressure(P, t0 - k * 0.01); after += ventPressure(P, t0 + 0.1 + k * 0.01); }
    assert.ok(after > before, `gródź: ${after} > ${before}`);
  }
  assert.ok(withSurge > 10, 'część upustów trafia w kolejną gródź');
});

test('upust: krótki syk (mały przedział) nie ma skoków', () => {
  for (let seed = 1; seed <= 20; seed++) assert.equal(setupVentProfile(createVentProfile(), seed, 1.5, 0.4).surges, 0);
});

// --- pula gazu ----------------------------------------------------------------------

const noise = createTile2DTexture(64);
const origin = new FxPoolOrigin({ name: 'tstDfx' });
const scene = new THREE.Scene();
const jet = new GasJet({ origin, noise }).build(scene);

test('pula gazu: jedna siatka, materiał węzłowy „nad” (premultiplied), jedno przejście, pod addytywnymi pulami broni', () => {
  const m = jet.mesh;
  assert.equal(m.material.isNodeMaterial, true);
  assert.equal(m.material.depthTest, false);
  assert.equal(m.material.depthWrite, false);
  assert.equal(m.material.side, THREE.DoubleSide);
  assert.equal(m.material.forceSinglePass, true);
  assert.equal(m.material.blendSrc, THREE.OneFactor);
  assert.equal(m.material.blendDst, THREE.OneMinusSrcAlphaFactor);
  assert.equal(m.frustumCulled, false);
  assert.equal(m.renderOrder, JET_ORDER);
  assert.ok(JET_ORDER > 42 && JET_ORDER < 60, 'nad dymem i odłamkami, pod blaskiem i iskrami');
  assert.ok(m.count >= 2, 'licznik instancji ≥ 2 od początku (1 ↔ wiele zmienia klucz pipeline)');
  assert.equal(scene.children.includes(m), true);
});

test('WGSL puli gazu: materiał i kernel narodzin budują się; nośnik, maska słońca, bez pow z ujemną podstawą', () => {
  const b = buildMesh(jet.mesh);
  const vs = b.vertexShader; const fs = b.fragmentShader;
  assert.ok(vs.length > 500 && fs.length > 300, 'shadery wygenerowane');
  assert.ok(vs.includes('fxCarrierOffset'), 'tor: nośnik przez fxCarrierOffset');
  assert.ok(/dfxZoom|dfxMinPx/.test(vs), 'najmniejszy rozmiar kryształka z zoomu');
  assert.ok(!/undefined|NaN/.test(vs + fs), 'bez niezbudowanych węzłów');
  const cs = buildCompute(jet.spawnNode);
  assert.ok(cs.length > 500);
  assert.ok(cs.includes('dfxSpawnTime') && cs.includes('dfxSunDir'), 'narodziny: chwila emisji i strona słońca');
  assert.ok(!/undefined|NaN/.test(cs));
});

test('ten sam graf = ten sam kod (druga budowa nie zmienia WGSL)', () => {
  const a = buildMesh(jet.mesh);
  const b = buildMesh(jet.mesh);
  assert.equal(a.vertexShader, b.vertexShader);
  assert.equal(a.fragmentShader, b.fragmentShader);
});

test('pula gazu: paczka przez budowniczego — punkt lokalnie, nośnik w paczce, pierścień i życie puli', () => {
  const pool = jet.pool;
  assert.equal(pool.cap, JET_CAP);
  assert.equal(pool.stride, JET_STRIDE);
  origin.x = 5_000_000; origin.y = -3_000_000;
  jet.time = 10;
  ActiveCarrier.set({ vx: 300, vy: -40, t0: 2, z: 0, clock: 0 });
  try {
    pool.begin(JET.MIST, 100).at(5_000_120, -3_000_050).dir(0, -2).cone(0.5, 0.22).speed(500, 900).life(1.3, 2.4)
      .s0(14, 24).s1(130, 220).color(0.86, 0.92, 1).color1(1.2, 0.5, 0.14).alpha(0.3, 0.55).x01(0.9, 0.25).x23(120, 1.8).emit();
  } finally { ActiveCarrier.clear(); }
  assert.equal(pool.burstCount, 1);
  assert.equal(pool.total, 100);
  const B = pool.bursts;
  assert.equal(B[1], 100);
  assert.equal(B[3], JET.MIST);
  assert.ok(Math.abs(B[4] - 120) < 1e-3 && Math.abs(B[5] + 50) < 1e-3, 'punkt względem początku pul (float32 bez dużych liczb)');
  assert.ok(Math.abs(B[9] + 1) < 1e-6 && Math.abs(B[8]) < 1e-6, 'kierunek znormalizowany');
  assert.equal(B[48], 300);
  assert.equal(B[49], 40, 'nośnik w scenie: −vy świata');
  assert.equal(pool.isLive(), true);
  assert.ok(pool.liveUntil > 10 + 2.4);
  // reset: pula od zera
  jet.reset();
  assert.equal(pool.burstCount, 0);
  assert.equal(pool.head, 0);
  assert.equal(BSTRIDE, 13, 'układ paczki silnika efektów broni (pola puli gazu na nim stoją)');
});

// --- receptury: przebieg w czasie na prawdziwych pulach (bez GPU — same paczki) ---------------------------------

const gpu = new GpuFx({ origin, noise, grid: new LightGrid({ name: 'tstDfxGrid' }) }).build(new THREE.Scene());
const LOOK = { intensity: 1, density: 1, opacity: 1, bands: 0.9, ice: 1, glow: 1, debris: 1, sparks: 1, refraction: 1, ventTime: 6.5 };
const POOLS = [['jet', jet.pool], ['add', gpu.add], ['spark', gpu.spark], ['debris', gpu.debris], ['dist', gpu.dist], ['arc', gpu.arc]];

function makeCtx() {
  const c = { points: 0, flashes: 0, stamps: 0 };
  const finite = (...a) => { for (const x of a) assert.ok(Number.isFinite(x), `światło: ${a.join(', ')}`); };
  c.ctx = {
    jet: jet.pool, gpu, look: LOOK, budget: 1,
    lights: { flash(...a) { finite(...a); c.flashes++; }, point(...a) { finite(...a); c.points++; } },
    stamp(hull, ...a) { finite(...a); c.stamps++; }
  };
  return c;
}

/** „Wysyłka” klatki: paczki sprawdzone (liczby skończone, limit klatki), zliczone po rodzajach i wyczyszczone. */
function drain(sums) {
  let frame = 0;
  for (const [name, pool] of POOLS) {
    const B = pool.bursts;
    for (let b = 0; b < pool.burstCount; b++) {
      const o = b * BSTRIDE * 4;
      for (let k = 0; k < BSTRIDE * 4; k++) assert.ok(Number.isFinite(B[o + k]), `${name}: pole ${k} paczki ${b} = ${B[o + k]}`);
      const key = name === 'jet' ? `jet${B[o + 3]}` : name;
      sums[key] = (sums[key] || 0) + B[o + 1];
      // smugowce: iskry o prędkości pocisku (pole prędkości min — b[12])
      if (name === 'spark' && B[o + 12] >= 2000) sums.tracers = (sums.tracers || 0) + B[o + 1];
    }
    frame += pool.total;
    assert.equal(pool.dropped, 0, `${name}: paczki odrzucone`);
    pool.burstCount = 0;
    pool.total = 0;
  }
  return frame;
}

function resetPools(t) {
  jet.reset();
  gpu.reset();
  jet.time = t;
  gpu.time = t;
}

test('receptura rozszczelnienia: 8 s upustu — mgła, lód, szczątki, refrakcja, łuna; emisja gaśnie z ciśnieniem', () => {
  fxRandom.seed(1234);
  resetPools(0);
  const c = makeCtx();
  const v = { x: 5_000_300, y: -2_999_800, nx: 0.2, ny: 0.98, radius: 46, scale: 46 / 40, seed: 0.31, fire: 0.8, age: 0, distAcc: 0, pressure: 1,
    prof: setupVentProfile(createVentProfile(), 20261125, 6.5, 1.15) };
  const sums = {};
  breachBlast(c.ctx, v);
  const blast = drain(sums);
  assert.ok(blast > 300 && blast < 2500, `chwila zero: ${blast} cząstek`);
  assert.ok(sums.spark > 40 && sums.debris >= 6 && sums.add >= 2 && sums.dist === 1, 'błysk, iskry, płyty, fala refrakcji');
  let early = 0; let late = 0; let peak = 0;
  for (let f = 1; f <= 8 * 60; f++) {
    const t = f / 60;
    jet.time = t; gpu.time = t;
    v.age = t;
    v.pressure = ventStep(c.ctx, v, 1 / 60);
    const before = (sums.jet0 || 0) + (sums.jet1 || 0);
    const n = drain(sums);
    const gas = (sums.jet0 || 0) + (sums.jet1 || 0) - before;
    if (t <= 1) early += gas; else if (t > 5.5) late += gas;
    if (n > peak) peak = n;
  }
  assert.ok(sums.jet0 > 4000 && sums.jet0 < 30000, `mgła ${sums.jet0}`);
  assert.ok(sums.jet1 > 1000 && sums.jet1 < 12000, `lód ${sums.jet1}`);
  assert.equal(sums.jet2 || 0, 0, 'upust nie emituje plazmy');
  // liczba porcji ma podłogę (rzadką strugę niesie krycie, nie pojedyncze kreski) — końcówka to mniej porcji, nie zero
  assert.ok(late < early * 0.45 && late > 0, `końcówka słabsza: ${late} vs ${early}`);
  assert.ok(peak < 600, `szczyt klatki ${peak}`);
  assert.ok(c.points > 300 && sums.dist > 20, 'łuna wnętrza co klatkę, refrakcja u wylotu');
  assert.equal(v.pressure, 0, 'po 8 s cisza');
});

test('gra 3D: pion kierunku i wysokość nośnika w paczkach receptury; bez nich (demo) — płaszczyzna jak dawniej', () => {
  const zbierz = (pionZ, nosnikZ) => {
    fxRandom.seed(77);
    resetPools(0);
    const c = makeCtx();
    const v = { x: 5_000_300, y: -2_999_800, nx: 1, ny: 0, radius: 40, scale: 1, seed: 0.5, fire: 0, age: 0, distAcc: 0, pressure: 1,
      prof: setupVentProfile(createVentProfile(), 4242, 6.5, 1) };
    ActiveCarrier.set({ vx: 0, vy: 0, t0: 0, z: nosnikZ, clock: 0 });
    KIERUNEK_PIONU.z = pionZ;
    try { breachBlast(c.ctx, v); } finally { ActiveCarrier.clear(); KIERUNEK_PIONU.z = 0; }
    const B = jet.pool.bursts, out = [];
    for (let k = 0; k < jet.pool.burstCount; k++) { const o = k * BSTRIDE * 4; out.push([B[o + 6], B[o + 8], B[o + 9], B[o + 10]]); }
    drain({});
    return out;
  };
  const plaski = zbierz(0, 0), wys = zbierz(1.5, 300);
  assert.ok(plaski.length > 0 && plaski.length === wys.length);
  for (const [z, , , dz] of plaski) { assert.equal(dz, 0, 'demo: kierunek w płaszczyźnie'); assert.ok(z < 40, `demo: warstwa ${z}`); }
  for (let i = 0; i < wys.length; i++) {
    const [z, dx, dy, dz] = wys[i];
    assert.ok(Math.abs(z - plaski[i][0] - 300) < 1e-3, 'wysokość nośnika dodana do warstwy receptury');
    assert.ok(dz > 0.5 && Math.abs(dx * dx + dy * dy + dz * dz - 1) < 1e-5, `pion w kierunku paczki (${dx}, ${dy}, ${dz})`);
  }
});

test('gra 3D: światła zniszczeń zapalają się przy okręcie, a nie w płaszczyźnie z = 0', () => {
  const L = new FxLights(), Z = 266128;
  fxRandom.seed(5); resetPools(0);
  const c = makeCtx();
  c.ctx.lights = swiatlaZdarzenia(L);
  const v = { x: 0, y: 0, nx: 1, ny: 0, radius: 40, scale: 1, seed: 0.5, fire: 1, age: 0, distAcc: 0, pressure: 1, prof: setupVentProfile(createVentProfile(), 4242, 6.5, 1) };
  ActiveCarrier.set({ vx: 0, vy: 0, t0: 0, z: Z, clock: 0 });
  try { breachBlast(c.ctx, v); breachPulse(c.ctx, v); } finally { ActiveCarrier.clear(); }
  drain({});
  assert.ok(L.flashes >= 2, 'oba style świecą');
  for (let i = 0; i < L.flashes; i++) assert.ok(Math.abs(L.fz[i] - Z) < 200, `błysk na ${L.fz[i]}`);
  // Fasada (potrzebuje Core3D) daje recepturom właśnie te światła.
  assert.match(readFileSync(new URL('../src/3d/damageFx/damageFx.js', import.meta.url), 'utf8'), /lights: swiatlaZdarzenia\(fx\.lights\)/);
});

test('receptura silnika: 12 s — lanca, wyciek, dopalanie; plazma, stopiony metal, odłamki, wyładowania, żar', () => {
  fxRandom.seed(4321);
  resetPools(0);
  const c = makeCtx();
  const v = { x: 4_999_200, y: -3_000_140, nx: -0.98, ny: 0.18, radius: 34, scale: 34 / 45, seed: 0.47, age: 0, power: 1, leak: 4, dur: 11,
    sideA: new Float32Array([1.3, -1.2]), sidePh: new Float32Array([1, 4]), distAcc: 0, stampAcc: 0, arcT: 0.3, flareT: 0.5, entity: {},
    prof: setupVentProfile(createVentProfile(), 4711, 4, 1.2),
    pal: { hot: [2.2, 2.8, 3.2], cool: [0.07, 0.46, 1.5], spark: [1.3, 2.1, 2.9], light: [0.15, 0.45, 1.0] } };
  const sums = {};
  engineBlast(c.ctx, v);
  const blast = drain(sums);
  assert.ok(blast > 400 && blast < 2500, `chwila zero: ${blast} cząstek`);
  assert.ok(sums.jet2 > 200 && sums.spark > 80 && sums.debris >= 6 && sums.arc === 6 && sums.dist === 1 && c.flashes === 1);
  let lance = 0; let leak = 0; let after = 0; let peak = 0; let last = 0;
  for (let f = 1; f <= 12 * 60; f++) {
    const t = f / 60;
    jet.time = t; gpu.time = t;
    v.age = t;
    if (t < v.dur) last = engineStep(c.ctx, v, 1 / 60);
    const before = sums.jet2 || 0;
    const n = drain(sums);
    const gas = (sums.jet2 || 0) - before;
    if (t <= 0.4) lance += gas; else if (t <= 4) leak += gas; else after += gas;
    if (n > peak) peak = n;
  }
  assert.equal((sums.jet0 || 0) + (sums.jet1 || 0), 0, 'silnik nie emituje mgły ani lodu');
  assert.ok(lance > 400, `lanca ${lance}`);
  assert.ok(leak > 1500 && leak < 20000, `wyciek ${leak}`);
  assert.ok(after > 100 && after < leak * 0.6, `dopalanie ${after} słabsze od wycieku ${leak}`);
  assert.ok(peak < 400, `szczyt klatki ${peak}`);
  assert.ok(sums.arc > 12, `wyładowania ${sums.arc}`);
  assert.ok(sums.spark > 250, `stopiony metal ${sums.spark}`);
  assert.ok(c.flashes >= 3, 'nawroty błyskają');
  assert.ok(c.stamps >= 8, `żar na mapie ran ${c.stamps}`);
  assert.ok(c.points > 300, 'światło wraku dyszy co klatkę');
  assert.ok(last >= 0 && last < 0.5, `koniec: moc ${last}`);
});

/** Stanowisko jak z fasady (damageFx.js: createHardpoint + planHardpoint) — plan podany wprost. */
function makeHardpoint(kind, pops, popPow, rocketT = []) {
  const energy = kind === HP_KIND.ENERGY;
  const v = {
    x: 5_000_100, y: -3_000_200, nx: 0.14, ny: 0.99, cvx: 0, cvy: 0, radius: 32, scale: 1, seed: 0.61, kind, age: 0, power: 1,
    cook: 3, dur: 9, pops: new Float32Array(HP_POP_CAP), popPow: new Float32Array(HP_POP_CAP), popN: pops.length, popI: 0,
    rocketT: new Float32Array(HP_ROCKET_CAP), rocketN: rocketT.length, rocketI: 0, launch: 0,
    kick: 0, distAcc: 0, stampAcc: 0, arcT: 0.1, entity: {},
    pal: { hot: energy ? CELL_HOT : FIRE_HOT, cool: energy ? CELL_COOL : FIRE_COOL }
  };
  v.pops.set(pops); v.popPow.set(popPow); v.rocketT.set(rocketT);
  return v;
}

function runHardpoint(v, c, sums, seconds = 10) {
  let launched = 0; let cook = 0; let smolder = 0; let last = 0; let peak = 0;
  for (let f = 1; f <= seconds * 60; f++) {
    const t = f / 60;
    jet.time = t; gpu.time = t;
    v.age = t;
    if (t < v.dur) { last = hardpointStep(c.ctx, v, 1 / 60); launched += v.launch; }
    const before = sums.jet2 || 0;
    const n = drain(sums);
    const fire = (sums.jet2 || 0) - before;
    if (t <= v.cook) cook += fire; else smolder += fire;
    if (n > peak) peak = n;
  }
  return { launched, cook, smolder, last, peak };
}

test('receptura hardpointu — naboje: wybuch, smugowce przy każdym „strzale”, pochodnia z dymem, tlenie', () => {
  fxRandom.seed(77);
  resetPools(0);
  const c = makeCtx();
  const v = makeHardpoint(HP_KIND.KINETIC, [0.4, 0.9, 1.3, 1.35, 1.9, 2.4, 2.7, 4.6], [1, 0.8, 1.1, 0.6, 1, 0.9, 1.2, 0.5]);
  const sums = {};
  hardpointBlast(c.ctx, v);
  const blast = drain(sums);
  assert.ok(blast > 400 && blast < 2500, `chwila zero: ${blast}`);
  assert.ok(sums.jet2 > 150 && sums.jet0 > 80 && sums.debris >= 8 && sums.dist === 1 && (sums.arc || 0) === 0, 'kula ognia, dym, szczątki wieży, fala');
  const r = runHardpoint(v, c, sums);
  assert.equal(v.popI, v.popN, 'wszystkie zaplanowane strzały poszły');
  assert.ok(sums.tracers >= 8 * 4 && sums.tracers < 200, `smugowce ${sums.tracers}`);
  assert.equal(sums.arc || 0, 0, 'naboje nie iskrzą łukami');
  assert.ok(r.cook > 2000 && r.smolder > 100 && r.smolder < r.cook, `ogień: odpalanie ${r.cook}, tlenie ${r.smolder}`);
  assert.ok(sums.jet0 > 800, `dym ${sums.jet0}`);
  assert.equal(r.launched, 0);
  assert.ok(r.peak < 500, `szczyt klatki ${r.peak}`);
  assert.ok(c.flashes >= 9 && c.stamps > 8 && c.points > 200);
  assert.ok(r.last >= 0 && r.last < 0.3, `koniec: moc ${r.last}`);
});

test('receptura hardpointu — ogniwa: wyładowania z łukami i wyciek, bez dymu i bez smugowców', () => {
  fxRandom.seed(78);
  resetPools(0);
  const c = makeCtx();
  const v = makeHardpoint(HP_KIND.ENERGY, [0.3, 1.1, 1.8], [1.2, 1, 1.3]);
  v.cook = 2.2; v.dur = 8;
  const sums = {};
  hardpointBlast(c.ctx, v);
  drain(sums);
  assert.equal(sums.arc, 8, 'łuki w chwili zero');
  assert.equal(sums.jet0 || 0, 0, 'ogniwa nie dymią');
  const r = runHardpoint(v, c, sums, 9);
  assert.equal(v.popI, v.popN);
  assert.equal(sums.tracers || 0, 0);
  assert.equal(sums.jet0 || 0, 0);
  assert.ok(sums.arc > 30, `łuki ${sums.arc}`);
  assert.ok(r.cook > 1000 && r.smolder > 50, `plazma: ${r.cook} / ${r.smolder}`);
  assert.ok(sums.dist >= 4, 'fale wyładowań (sama refrakcja)');
});

test('receptura hardpointu — rakiety: głowice, zerwane rakiety w zaplanowanych chwilach, lot i koniec rakiety', () => {
  fxRandom.seed(79);
  resetPools(0);
  const c = makeCtx();
  const v = makeHardpoint(HP_KIND.ROCKET, [0.5, 1.6], [2, 1.5], [0.2, 0.9, 1.4, 2.5]);
  const sums = {};
  hardpointBlast(c.ctx, v);
  drain(sums);
  const r = runHardpoint(v, c, sums);
  assert.equal(r.launched, 4, 'każda zaplanowana rakieta zrywa się raz');
  assert.equal(v.rocketI, v.rocketN);
  assert.equal(sums.tracers || 0, 0);
  assert.ok(sums.debris >= 11 + 2, 'głowice wyrzucają odłamki');
  // rakieta w locie: płomień i dym po drodze klatki (odcinki), światło; koniec — mały wybuch
  resetPools(20);
  const c2 = makeCtx();
  const rocket = { x: 5_000_000, y: -3_000_000, vx: 1200, vy: -300, ang: -0.25, age: 0.3, life: 1.2 };
  const s2 = {};
  rocketStep(c2.ctx, rocket, 1, 1 / 60);
  assert.ok(jet.pool.burstCount >= 4, `emisja po drodze klatki: ${jet.pool.burstCount} paczek (≥ 2 odcinki × płomień i dym)`);
  drain(s2);
  assert.ok(s2.jet2 > 0 && s2.jet0 > 0 && c2.points === 1);
  rocketPop(c2.ctx, rocket, 1);
  drain(s2);
  assert.ok(s2.add >= 1 && s2.spark > 10 && s2.dist === 1 && c2.flashes === 1);
});

// --- styl „Impuls”: te same zdarzenia bez strug gazu — światło, refrakcja, iskry, łuki, lód ---------------------

/** Kontekst jak makeCtx + pole zniekształceń klatki (liczy źródła: gorące powietrze, implozja). */
function makePulseCtx() {
  const c = makeCtx();
  c.heat = 0; c.implode = 0;
  const finite = (a) => { for (const x of a) assert.ok(Number.isFinite(x), `refrakcja: ${a.join(', ')}`); };
  const D = { heat(...a) { finite(a); c.heat++; }, implode(...a) { finite(a); c.implode++; }, shock(...a) { finite(a); } };
  c.ctx.distort = () => D;
  return c;
}

test('styl Impuls — rozszczelnienie: wybuch szronu, potem strumień lodu z tchnieniami i refrakcją; ani porcji mgły', () => {
  fxRandom.seed(2234);
  resetPools(0);
  const c = makePulseCtx();
  const v = { x: 5_000_300, y: -2_999_800, nx: 0.2, ny: 0.98, radius: 46, scale: 46 / 40, seed: 0.31, fire: 0.8, age: 0, distAcc: 0, pressure: 1,
    prof: setupVentProfile(createVentProfile(), 20261125, 6.5, 1.15) };
  const sums = {};
  breachPulse(c.ctx, v);
  drain(sums);
  assert.ok(sums.jet1 > 1200 && sums.jet1 < 4000, `wybuch szronu ${sums.jet1}`);
  assert.ok(sums.add >= 10 && sums.dist === 1 && sums.spark > 20 && sums.debris >= 6 && c.flashes === 1, 'błysk, obłok kondensacji, fala, iskry, płyty');
  const puffs0 = sums.add; const rings0 = sums.dist;
  let early = 0; let late = 0; let peak = 0;
  for (let f = 1; f <= 8 * 60; f++) {
    const t = f / 60;
    jet.time = t; gpu.time = t;
    v.age = t;
    v.pressure = ventPulseStep(c.ctx, v, 1 / 60);
    const before = sums.jet1 || 0;
    const n = drain(sums);
    const ice = (sums.jet1 || 0) - before;
    if (t <= 1) early += ice; else if (t > 5.5) late += ice;
    if (n > peak) peak = n;
  }
  assert.equal((sums.jet0 || 0) + (sums.jet2 || 0), 0, 'styl Impuls nie emituje mgły ani plazmy');
  assert.ok(early > 1500 && late > 0 && late < early * 0.5, `lód: początek ${early}, końcówka ${late}`);
  assert.ok(peak < 1500, `szczyt klatki ${peak}`);
  assert.ok(c.heat > 300, `refrakcja strumienia co klatkę: ${c.heat}`);
  assert.ok(sums.add - puffs0 >= 20 && sums.dist - rings0 >= 8, `tchnienia: obłoki ${sums.add - puffs0}, pierścienie ${sums.dist - rings0}`);
  assert.ok(c.points > 300 && c.flashes > 8, 'łuna wnętrza co klatkę, zimny błysk przy każdym tchnieniu');
  assert.equal(v.pressure, 0, 'po 8 s cisza');
});

test('styl Impuls — silnik: zapaść (implozja, łuki) → jeden błysk → przepięcie po kadłubie → martwa dysza; bez puli gazu', () => {
  fxRandom.seed(5321);
  resetPools(0);
  const c = makePulseCtx();
  const v = { x: 4_999_200, y: -3_000_140, nx: -0.98, ny: 0.18, radius: 34, scale: 34 / 45, seed: 0.47, age: 0, power: 1, dur: PULSE_COLLAPSE + 8,
    phase: 0, reach: 1500, width: 400, lat: 120, distAcc: 0, stampAcc: 0, arcT: 0, flareT: 0.5, entity: {},
    pal: { hot: [2.2, 2.8, 3.2], cool: [0.07, 0.46, 1.5], spark: [1.3, 2.1, 2.9], light: [0.15, 0.45, 1.0] } };
  const sums = {};
  enginePulseStart(c.ctx, v);
  drain(sums);
  assert.ok(sums.add === 1 && c.flashes === 1 && !sums.spark && !sums.dist, 'chwila zero: tylko kurczące się jądro i światło');
  let arcCollapse = 0; let arcSurge = 0; let sparkCollapse = 0; let last = 0; let peak = 0;
  const surgeEnd = PULSE_COLLAPSE + v.reach / 1900;
  for (let f = 1; f <= 10 * 60; f++) {
    const t = f / 60;
    jet.time = t; gpu.time = t;
    v.age = t;
    const a0 = sums.arc || 0; const s0 = sums.spark || 0;
    if (t < v.dur) last = enginePulseStep(c.ctx, v, 1 / 60);
    const n = drain(sums);
    if (t < PULSE_COLLAPSE) { arcCollapse += (sums.arc || 0) - a0; sparkCollapse += (sums.spark || 0) - s0; assert.equal(v.phase, 0); }
    else if (t < surgeEnd) arcSurge += (sums.arc || 0) - a0;
    if (n > peak) peak = n;
  }
  assert.equal(c.implode, Math.floor(PULSE_COLLAPSE * 60), 'implozja refrakcji w każdej klatce zapaści');
  assert.ok(arcCollapse >= 8 && sparkCollapse === 0, `zapaść: łuki ${arcCollapse}, bez iskier`);
  assert.equal(v.phase, 1, 'błysk poszedł');
  assert.equal(sums.dist, 2, 'błysk raz: fala refrakcji i jej echo');
  assert.ok(sums.spark > 200 && sums.debris >= 5, `iskry ${sums.spark}, odłamki ${sums.debris}`);
  assert.ok(arcSurge > 80, `przepięcie: ${arcSurge} łuków na kadłubie`);
  assert.equal((sums.jet0 || 0) + (sums.jet1 || 0) + (sums.jet2 || 0), 0, 'styl Impuls nie używa puli gazu przy silniku');
  assert.ok(c.heat > 200 && c.stamps >= 6 && c.points > 300, `martwa dysza: refrakcja ${c.heat}, żar ${c.stamps}`);
  assert.ok(peak < 900, `szczyt klatki ${peak}`);
  assert.ok(last >= 0 && last < 0.3, `koniec: moc ${last}`);
});

function runHardpointPulse(v, c, sums, seconds = 10) {
  let launched = 0; let last = 0; let peak = 0;
  for (let f = 1; f <= seconds * 60; f++) {
    const t = f / 60;
    jet.time = t; gpu.time = t;
    v.age = t;
    if (t < v.dur) { last = hardpointPulseStep(c.ctx, v, 1 / 60); launched += v.launch; }
    const n = drain(sums);
    if (n > peak) peak = n;
  }
  return { launched, last, peak };
}

test('styl Impuls — hardpoint: grad żaru i seria błysków; naboje ze smugowcami, ogniwa z łukami, rakiety z ogonem iskier', () => {
  // naboje
  fxRandom.seed(177);
  resetPools(0);
  let c = makePulseCtx();
  let v = makeHardpoint(HP_KIND.KINETIC, [0.3, 0.6, 0.8, 1.1, 1.5], [1, 0.8, 1.1, 0.6, 1]);
  v.cook = 1.6; v.dur = 8;
  let sums = {};
  hardpointPulse(c.ctx, v);
  drain(sums);
  assert.ok(sums.spark > 450 && sums.add === 2 && sums.dist === 1 && sums.debris >= 10 && !sums.arc, `grad żaru: ${sums.spark} iskier`);
  let r = runHardpointPulse(v, c, sums);
  assert.equal(v.popI, v.popN, 'wszystkie błyski serii poszły');
  assert.ok(sums.tracers >= 5 * 3 && sums.tracers < 120, `smugowce ${sums.tracers}`);
  assert.equal(sums.arc || 0, 0, 'naboje bez łuków');
  assert.equal((sums.jet0 || 0) + (sums.jet1 || 0) + (sums.jet2 || 0), 0, 'bez ognia i dymu z puli gazu');
  assert.ok(sums.dist === 1 + 5 && c.flashes === 1 + 5, 'każdy błysk serii: fala refrakcji i światło');
  assert.ok(c.heat > 100 && c.stamps > 5 && r.launched === 0 && r.peak < 400, `żar po zdarzeniu: refrakcja ${c.heat}, mapa ran ${c.stamps}`);
  assert.ok(r.last >= 0 && r.last < 0.3);
  // ogniwa
  fxRandom.seed(178);
  resetPools(0);
  c = makePulseCtx();
  v = makeHardpoint(HP_KIND.ENERGY, [0.3, 0.7, 1.0], [1.2, 1, 1.3]);
  v.cook = 1.2; v.dur = 7;
  sums = {};
  hardpointPulse(c.ctx, v);
  drain(sums);
  assert.equal(sums.arc, 10, 'łuki w chwili zero');
  r = runHardpointPulse(v, c, sums, 8);
  assert.ok(sums.arc > 25 && (sums.tracers || 0) === 0, `łuki ${sums.arc}, bez smugowców`);
  // rakiety
  fxRandom.seed(179);
  resetPools(0);
  c = makePulseCtx();
  v = makeHardpoint(HP_KIND.ROCKET, [0.5, 1.2], [2, 1.5], [0.2, 0.7, 1.1]);
  v.cook = 1.8; v.dur = 8;
  sums = {};
  hardpointPulse(c.ctx, v);
  drain(sums);
  r = runHardpointPulse(v, c, sums);
  assert.equal(r.launched, 3, 'każda zaplanowana rakieta zrywa się raz');
  assert.ok(sums.debris >= 13 + 2, 'głowice wyrzucają odłamki');
  resetPools(20);
  const c2 = makePulseCtx();
  const rocket = { x: 5_000_000, y: -3_000_000, vx: 2400, vy: -600, ang: -0.245, age: 0.3, life: 1.2 };
  const s2 = {};
  rocketPulseStep(c2.ctx, rocket, 1, 1 / 60);
  assert.ok(gpu.spark.burstCount >= 2, `ogon iskier po drodze klatki: ${gpu.spark.burstCount} paczek`);
  drain(s2);
  assert.ok(s2.add === 1 && s2.spark > 0 && c2.points === 1 && !s2.jet0 && !s2.jet2, 'jasna głowa, ogon iskier, światło — bez płomienia i dymu');
  rocketPulsePop(c2.ctx, rocket, 1);
  drain(s2);
  assert.ok(s2.add === 2 && s2.spark > 50 && s2.dist === 1 && c2.flashes === 1);
});

test('pula gazu zarejestrowana w początku pul (kernel przesunięcia po przeskoku)', () => {
  assert.ok(jet.pool.shiftNode, 'kernel przesunięcia');
  assert.ok(origin._entries.some((e) => e.shiftNode === jet.pool.shiftNode));
  const cs = buildCompute(jet.pool.shiftNode);
  assert.ok(cs.length > 100);
});
