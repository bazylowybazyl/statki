import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Drony naprawcze pod kamerą pochyloną (src/3d/repair/repairDroneHeight.js; audyt docs/AUDYT-efekty-kamera-pochylona-
// 2026-12-03.md, wiersz „drony naprawcze”): z obrazu drona = pokład modelu pod nim (rejestr ModelHeight) + z rigu, pułap
// przelotu nad wieżą, wygładzenie bez skoków na krawędzi kadłuba, zapas modułu modeli poza obrysem nie podnosi drona.
// Z góry (ModelHeight nieaktywny) — z rigu wprost. Rozgrywka (rig) bez zmian: test prowadzi prawdziwy RepairRig.
// node --test tests/repairDroneHeight.test.mjs
globalThis.window = globalThis.window || {};
window.wrecks = [];
const { ModelHeight } = await import('../src/3d/modelHeight.js');
const { RepairDroneHeights, REPAIR_DRONE_HEIGHT } = await import('../src/3d/repair/repairDroneHeight.js');
const { REPAIR_TUNE } = await import('../src/data/repairDrones.js');
const { HullBodies } = await import('../src/game/hullBodies.js');
const { raiseHullHpForRegrowth } = await import('../src/game/hullIntegrity.js');
const { RepairRig, DRONE_STATE, REPAIR_JOB } = await import('../src/game/repairRig.js');
const { RepairSwarm } = await import('../src/game/repairSwarm.js');
const { makeBeamShip } = await import('./helpers/reactorHulls.mjs');

HullBodies.onRegrow = raiseHullHpForRegrowth;
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

// Model jak GLB: pokład 88 w prostokącie ±500 × ±100 (układ encji), wieża 300 w ±30 wokół x = 100; poza obrysem moduł
// modeli oddaje zapas (połowa wysokości modelu, 173), nie 0.
const DECK = 88, TOWER = 300, OFF = 173;
function glbLike(e, x, y) {
  const a = Number(e.angle) || 0, c = Math.cos(a), s = Math.sin(a);
  const dx = x - e.x, dy = y - e.y;
  const lx = c * dx + s * dy, ly = -s * dx + c * dy;
  const L = e.__halfL || 500, W = e.__halfW || 100;
  if (Math.abs(lx) > L || Math.abs(ly) > W) return OFF;
  if (Math.abs(lx - (e.__towerX ?? 100)) <= 30 && Math.abs(ly) <= 30) return TOWER;
  return DECK;
}

function withModel(fn) {
  const prev = { active: ModelHeight.active, topFn: ModelHeight.topFn };
  ModelHeight.active = true;
  ModelHeight.topFn = glbLike;
  try { return fn(); } finally { ModelHeight.active = prev.active; ModelHeight.topFn = prev.topFn; }
}

const ship = () => ({ x: 6.2e6, y: 5.3e6, angle: 0 });
const rigOf = (e, n = 1) => ({ target: e, carrier: e, tune: REPAIR_TUNE, drones: new Array(n).fill(null) });

test('z góry (ModelHeight nieaktywny): z obrazu = z rigu, bit w bit', () => {
  ModelHeight.active = false;
  const H = new RepairDroneHeights();
  const e = ship(), rig = rigOf(e);
  for (const lz of [7, 10, 21.37, 34, -0.5]) {
    H.begin();
    const rec = H.rig(rig);
    assert.equal(H.drone(rec, 0, e.x + 30, e.y - 12, 0.4, lz, false, 10, 1 / 240), lz);
    assert.equal(H.ground(rec, 0), 0);
  }
});

test('praca: dron siedzi na pokładzie pod płytą (pokład + z pracy), także na krawędzi kadłuba ze środkiem poza obrysem', () => withModel(() => {
  const H = new RepairDroneHeights();
  const e = ship(), rig = rigOf(e, 2);
  for (let f = 0; f < 20; f++) {
    H.begin();
    const rec = H.rig(rig);
    // środek nad pokładem
    assert.equal(H.drone(rec, 0, e.x - 300, e.y, 0, REPAIR_TUNE.workZ, true, 10, 1 / 240), DECK + REPAIR_TUNE.workZ);
    // środek 8 j. za burtą, płyta (dziób) 2 j. w kadłubie — zapas 173 nie podnosi drona
    const z = H.drone(rec, 1, e.x - 300, e.y + 108, -Math.PI / 2, REPAIR_TUNE.workZ, true, 10, 1 / 240);
    assert.equal(z, DECK + REPAIR_TUNE.workZ);
  }
}));

test('nisko przez krawędź kadłuba: bez skoku na zapas poza obrysem, pokład wygładzony', () => withModel(() => {
  const H = new RepairDroneHeights();
  const e = ship(), rig = rigOf(e);
  const dt = 1 / 240, lz = 10;
  let prev = null, maxStep = 0, maxZ = -Infinity;
  for (let y = -60; y <= 260; y += 900 * dt) {
    H.begin();
    const z = H.drone(H.rig(rig), 0, e.x - 200, e.y + y, Math.PI / 2, lz, false, 10, dt);
    if (prev !== null) maxStep = Math.max(maxStep, Math.abs(z - prev));
    maxZ = Math.max(maxZ, z);
    prev = z;
  }
  assert.ok(maxZ <= DECK + lz + 1e-9, `nad wodą poza kadłubem dron trzyma pokład, maks. ${maxZ.toFixed(1)}`);
  assert.ok(maxStep < 1e-9, `bez skoków (${maxStep})`);
  // Wejście z pustki nad wyższy pokład: wygładzone, nie skokiem.
  const H2 = new RepairDroneHeights();
  const e2 = { ...ship(), __towerX: -200 };
  const rig2 = rigOf(e2);
  prev = null; maxStep = 0;
  // nisko nad pokładem ku wieży, potem zawis nad nią (~0,6 s)
  for (let f = 0, x = -420; f < 320; f++, x = Math.min(-200, x + 300 * dt)) {
    H2.begin();
    const z = H2.drone(H2.rig(rig2), 0, e2.x + x, e2.y, 0, lz, false, 10, dt);
    if (prev !== null) maxStep = Math.max(maxStep, Math.abs(z - prev));
    prev = z;
  }
  assert.ok(prev > TOWER + lz - 1, `nad wieżą po wygładzeniu (${prev.toFixed(1)})`);
  assert.ok(maxStep < 0.1 * (TOWER - DECK), `krok klatki ${maxStep.toFixed(1)} j. — wygładzone`);
}));

test('przelot: dron wznosi się przed wieżą, przelatuje nad nią i opada wolno; bez skoków w klatce', () => withModel(() => {
  const H = new RepairDroneHeights();
  const e = ship(), rig = rigOf(e);
  const dt = 1 / 240, lz = REPAIR_TUNE.cruiseZ, v = REPAIR_TUNE.maxSpeed;
  let prev = null, maxStep = 0, overMin = Infinity, after = 0, before = 0;
  for (let x = -480; x <= 480; x += v * dt) {
    H.begin();
    const z = H.drone(H.rig(rig), 0, e.x + x, e.y, 0, lz, false, 10, dt);
    if (prev !== null) maxStep = Math.max(maxStep, Math.abs(z - prev));
    prev = z;
    if (Math.abs(x - 100) <= 30) overMin = Math.min(overMin, z);
    if (x < -300) before = Math.max(before, z);
    if (x > 400) after = z;
  }
  assert.ok(before < DECK + lz + 1, `daleko przed wieżą — nad pokładem (${before.toFixed(1)})`);
  // spód bryły drona (~8 j. pod środkiem) nad szczytem wieży przez cały przelot nad nią
  assert.ok(overMin - 8 >= TOWER, `nad wieżą: najniżej ${overMin.toFixed(1)}`);
  assert.ok(after > DECK + lz + 40, `za wieżą pułap opada wolno (${after.toFixed(1)})`);
  assert.ok(maxStep <= REPAIR_DRONE_HEIGHT.ceilRiseRate * dt + 1, `krok klatki ${maxStep.toFixed(1)} j.`);
}));

test('zdarzenia: odbudowana komórka na pokładzie, zestrzelony dron na wysokości, na której go narysowano', () => withModel(() => {
  const H = new RepairDroneHeights();
  const e = ship(), rig = rigOf(e, 2);
  H.begin();
  const rec = H.rig(rig);
  const z = H.drone(rec, 1, e.x + 250, e.y + 20, 0, REPAIR_TUNE.cruiseZ, false, 10, 1 / 240);
  H.begin();
  H.rig(rig);
  assert.equal(H.deckAt(rec, e.x - 300, e.y), DECK);
  assert.equal(H.deckAt(rec, e.x + 100, e.y), TOWER);
  // poza obrysem — pokład pod najbliższym dronem, nie zapas
  assert.equal(H.deckAt(rec, e.x + 250, e.y + 112), H.ground(rec, 1));
  assert.equal(H.lostZ(rec, e.x + 252, e.y + 21), z);
}));

test('prawdziwy rig: start z doku na grzbiecie, przelot wyżej, praca na pokładzie nad raną', () => {
  const e = makeBeamShip(HullBodies, 'atlas');
  e.hull = { val: 12000, max: 12000 };
  e.angle = 0.3;
  e.__halfL = (e.beamHull.radius || 900) * 0.95;
  e.__halfW = (e.beamHull.radius || 900) * 0.3;
  e.__towerX = 1e9;   // bez wieży: pokład płaski
  const c = Math.cos(e.angle), s = Math.sin(e.angle);
  for (const [lx, ly] of [[-400, 40], [250, -30]]) {
    HullBodies.impact(e, e.x + c * lx - s * ly, e.y + s * lx + c * ly, 2000, { x: -c * 3000, y: -s * 3000 }, { craterRadius: 30 });
  }
  const dt = 1 / 120;
  for (let k = 0; k < 60; k++) HullBodies.step(dt, [e]);
  const rig = new RepairRig({ carrier: e, cargo: { steel: 20 }, drones: 4 });
  const H = new RepairDroneHeights();
  const prev = { active: ModelHeight.active, topFn: ModelHeight.topFn };
  ModelHeight.active = true;
  ModelHeight.topFn = glbLike;
  const T = REPAIR_TUNE;
  let first = null, flyMax = -Infinity, flyBelow = 0, flyN = 0, worked = 0, workOk = 0, maxStep = 0;
  const last = new Map();
  try {
    rig.launch();
    for (let k = 0; k < 6 / dt; k++) {
      HullBodies.step(dt, [e]);
      rig.step(dt);
      H.begin();
      const rec = H.rig(rig);
      for (let i = 0; i < rig.drones.length; i++) {
        const d = rig.drones[i];
        if (d.state === DRONE_STATE.DOCKED || d.state === DRONE_STATE.DEAD) { last.delete(i); continue; }
        const z = H.drone(rec, i, d.wx, d.wy, d.wyaw, d.lz, d.state === DRONE_STATE.WORK, T.plateForward, dt);
        if (first === null) first = { z, lz: d.lz, deck: glbLike(e, d.wx, d.wy) };
        if (d.state === DRONE_STATE.FLY) {
          flyN++;
          flyMax = Math.max(flyMax, z);
          if (z - d.lz < DECK - 1e-6) flyBelow++;   // w locie nad płaskim pokładem: nigdy niżej niż pokład + z rigu
        }
        if (d.state === DRONE_STATE.WORK && d.job !== REPAIR_JOB.NONE) {
          worked++;
          const nx = d.wx + Math.cos(d.wyaw) * T.plateForward, ny = d.wy + Math.sin(d.wyaw) * T.plateForward;
          const deck = glbLike(e, nx, ny) === OFF ? DECK : glbLike(e, nx, ny);
          if (Math.abs(z - (deck + d.lz)) < 0.5) workOk++;
        }
        if (last.has(i)) maxStep = Math.max(maxStep, Math.abs((z - d.lz) - last.get(i)));
        last.set(i, z - d.lz);
      }
    }
  } finally {
    ModelHeight.active = prev.active; ModelHeight.topFn = prev.topFn;
  }
  assert.ok(first, 'drony wystartowały');
  assert.ok(Math.abs(first.lz - T.dockZ) < 1, `start z wysokości doku rigu (${first.lz})`);
  assert.equal(first.z, first.deck + first.lz, `start na grzbiecie: pokład ${first.deck} + z rigu`);
  assert.ok(flyN > 0 && flyBelow === 0, `lot nad pokładem: ${flyBelow}/${flyN} klatek niżej`);
  assert.ok(flyMax > first.z + 20, `wzniesienie z doku do przelotu (${first.z.toFixed(1)} → ${flyMax.toFixed(1)})`);
  assert.ok(worked > 0 && workOk / worked > 0.95, `praca na pokładzie nad raną: ${workOk}/${worked}`);
  assert.ok(maxStep < 20, `podniesienie ponad z rigu bez skoków (${maxStep.toFixed(2)} j. na krok)`);
  HullBodies.release(e);
  RepairSwarm._reset();
});

test('obraz: rekord instancji i efekty z wysokości tylko w obrazie z wysokością; moduł bez importów rozgrywki', () => {
  const src = read('src/3d/repair/repairDrones3D.js');
  const h = read('src/3d/repair/repairDroneHeight.js');
  assert.match(src, /const hv = ModelHeight\.active === true && REPAIR_DRONE_HEIGHT\.on !== false;/);
  assert.match(src, /let z = d\.lz, deck = 0;\s*\n\s*if \(hrec\) \{/, 'z góry: z = z rigu');
  assert.match(src, /R\[2\] = z;/);
  assert.match(src, /R\[12\] = z - 8; R\[13\] = z \+ 3;/, 'warstwa głębi z nowej wysokości');
  assert.match(src, /L\.lightZ \+ deck/, 'łuk palnika nad pokładem');
  assert.match(src, /this\._sparks\(px, py, rate \* dt, arc \? L\.sparkColor : L\.heatSparkColor, deck\)/, 'iskry spawu na pokładzie');
  assert.match(src, /fl\.flash\(x, y, q\[0\], q\[1\], q\[2\], q\[3\], q\[4\], q\[5\], 2, 0\.3, 18 \+ deck\)/, 'błysk odrostu');
  assert.match(src, /ActiveCarrier\.z = z;/, 'wybuch zestrzelonego drona na jego wysokości');
  assert.match(src, /SparkSystem3D\.burst\(x, y, 18, 260, 0\.5, 0\.6, '#ffb070', z\)/);
  // wysokość tylko przez rejestr ModelHeight — bez importów src/game (worker tak samo jak strona)
  assert.doesNotMatch(h, /from '\.\.\/\.\.\/game\//);
  assert.match(h, /from '\.\.\/modelHeight\.js'/);
});
