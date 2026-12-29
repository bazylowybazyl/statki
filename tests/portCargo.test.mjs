// Przeładunek w portach (E12): plan przy stanowisku (src/game/swarm/berthTransfer.js), blok migawki `cargoOps`,
// mapa kadłubów proxy ruchu → ładownie i materiały partii (WGSL w Node: ładownie floty, taśmy, drony z bufora).
// node --test tests/portCargo.test.mjs
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { instancedArray } from 'three/tsl';

import {
  BERTH_TRANSFER_TUNE, berthTransferCounts, berthTransferDoor, berthTransferState, berthYardGeometry, planBerthTransfer,
  shipInBerth
} from '../src/game/swarm/berthTransfer.js';
import { TRAFFIC_CARGO_BAY_HULLS, cargoBayHull, cargoHullBays } from '../src/data/cargoBays.js';
import { TRAFFIC_HULLS, trafficHullFootprint, trafficHullRenderSize } from '../src/data/trafficHulls.js';
import { SWARM_DRONE_CLASSES, SWARM_LOADED_SPEED } from '../src/data/swarmDrones.js';
import { applyCargoOpsBlock, cargoOpsBlockSize, packCargoOpsBlock } from '../src/render/blocks/cargoOpsBlock.js';
import { ACTOR_CARGO_STRIDE, writeBubbleCargo } from '../src/game/traffic/bubbleCargo.js';
import { PORT_CARGO_PADS, buildPortCargoFrame, createPortCargoFrame, syncPortCargoContract, bayBerthSize } from '../src/game/portCargoFrame.js';
import { dwellStage, DWELL_REASON } from '../src/game/traffic/courseRegistry.js';
import { CargoBayBatch } from '../src/3d/cargo/bayBatch.tsl.js';
import { PortConveyors } from '../src/3d/cargo/conveyor.tsl.js';
import { SwarmDroneMeshes } from '../src/3d/swarm/swarmDrones.tsl.js';
import { buildSwarmDroneGeometries } from '../src/3d/swarm/swarmDroneModel.js';

const PADS = { S: [400, 250], M: [620, 380], L: [1000, 660], MEGA: [2900, 1150] };
const berth = (size) => ({ size, padLength: PADS[size][0], padBeam: PADS[size][1], portalGap: size === 'MEGA' ? 150 : 0 });
const plan = (hull, size, mode, fill, extra = {}) => planBerthTransfer({
  seed: 37, hull, mode, fill, resourceId: 'copper_ore', dwell: mode === 'load' ? 90 : 120, berth: berth(size), ...extra
});

test('mapa proxy ruchu → ładownia: ten sam obrazek (sprite proxy = pusty pokład Z11) i długość rysunku', () => {
  for (const [proxy, key] of Object.entries(TRAFFIC_CARGO_BAY_HULLS)) {
    const H = cargoBayHull(key);
    assert.ok(H, `${proxy}: kadłub ładowni ${key}`);
    const spr = TRAFFIC_HULLS[proxy].sprite.split('/').pop().replace(/\.png$/, '');
    const bay = H.sprite.split('/').pop().replace(/_empty\.png$/, '');
    assert.equal(bay, spr, `${proxy}: sprite proxy ${spr} ↔ ładownia ${bay}`);
    assert.deepEqual([H.png.w, H.png.h], TRAFFIC_HULLS[proxy].png, `${proxy}: płótno`);
    assert.ok(Math.abs(trafficHullRenderSize(proxy).length - H.renderLength) < 1e-6, `${proxy}: długość rysunku`);
  }
});

test('UNLOAD: ładownia pełna na starcie, pusta po oknie; wrota zamknięte poza oknem; bez skali tempa', () => {
  const p = plan('container_ship', 'M', 'unload', 1);
  assert.equal(p.containers, 56);
  assert.equal(p.speedScale, 1);
  const c0 = berthTransferCounts(p, 0);
  assert.equal(c0.containersBay, 56);
  assert.equal(c0.door, 0);
  const mid = berthTransferCounts(p, p.swarmStart + 12);
  assert.ok(mid.drones > 0 && mid.door > 0, 'drony w locie, wrota otwarte');
  const end = berthTransferCounts(p, p.window.end + 1);
  assert.equal(end.containersBay + end.carried + end.table + end.belt, 0, 'wszystko w porcie');
  assert.equal(end.door, 0);
});

test('LOAD: ładownia pusta na starcie, wypełnienie = ładunek kursu po oknie', () => {
  const p = plan('long_haul_freighter', 'L', 'load', 0.5);
  assert.equal(p.containers, Math.ceil(108 * 0.5));
  assert.equal(berthTransferCounts(p, 0).containersBay, 0);
  const end = berthTransferCounts(p, p.window.end + 1);
  assert.equal(end.containersBay, p.containers);
  assert.equal(end.carried + end.table + end.belt, 0);
});

test('zegar roju = czas gry × 4 i ruch klasy z dema (prędkość przelotu ≤ vMax klasy, z ładunkiem × 0,85)', () => {
  assert.equal(BERTH_TRANSFER_TUNE.clock, 4);
  const p = plan('container_ship', 'M', 'unload', 1);
  const cls = SWARM_DRONE_CLASSES.M;
  for (const d of p.drones) {
    for (const s of d.segs) {
      if (s.D > 1e-6 && s.vmax > 0) {
        const lim = s.carry >= 0 ? cls.flight.vMax * SWARM_LOADED_SPEED : cls.flight.vMax;
        assert.ok(s.vmax <= Math.max(lim, cls.flight.vVert) + 1e-9, `faza ${s.phase}: ${s.vmax} > ${lim}`);
      }
    }
  }
});

test('stół trzyma jedną warstwę naraz, komórka taśmy — jedną warstwę; LIFO ładowni (górna warstwa przed dolną)', () => {
  for (const mode of ['unload', 'load']) {
    const p = plan('long_haul_freighter', 'L', mode, 1);
    const bySide = new Map();
    for (const ly of p.layers) {
      // Okres zajęcia stołu: UNLOAD od odłożenia do końca zsuwu, LOAD od zsuwu z taśmy do chwytu.
      const a = mode === 'unload' ? ly.tRel : ly.tSlide0;
      const b = mode === 'unload' ? ly.tSlide1 : ly.tGrip;
      const key = `${ly.side}:${ly.table}`;
      if (!bySide.has(key)) bySide.set(key, []);
      bySide.get(key).push([a, b]);
    }
    for (const [key, list] of bySide) {
      list.sort((x, y) => x[0] - y[0]);
      for (let i = 1; i < list.length; i++) assert.ok(list[i][0] >= list[i - 1][1] - 1e-6, `${mode} stół ${key} zajęty podwójnie`);
    }
    // LIFO w slocie: przy rozładunku wyższe piętro wychodzi wcześniej, przy załadunku — później.
    const bySlot = new Map();
    for (const ly of p.layers) { if (!bySlot.has(ly.slot)) bySlot.set(ly.slot, []); bySlot.get(ly.slot).push(ly); }
    for (const list of bySlot.values()) {
      list.sort((x, y) => x.tier - y.tier);
      for (let i = 1; i < list.length; i++) {
        if (mode === 'unload') assert.ok(list[i].tGrip < list[i - 1].tGrip, 'rozładunek: piętro przed dnem');
        else assert.ok(list[i].tRel > list[i - 1].tRel, 'załadunek: dno przed piętrem');
      }
    }
  }
});

test('materializacja w połowie postoju: stan to funkcja zegara (dwa wywołania w tej samej chwili dają to samo)', () => {
  const p = plan('container_ship', 'M', 'unload', 0.8);
  const t = p.swarmStart + 20;
  const a = []; const b = [];
  berthTransferState(p, t, { drone(i, d, r) { a.push(r.x, r.y, r.z, r.e, r.g); }, layer(ly, x, y, z) { a.push(x, y, z); } });
  berthTransferState(p, t, { drone(i, d, r) { b.push(r.x, r.y, r.z, r.e, r.g); }, layer(ly, x, y, z) { b.push(x, y, z); } });
  assert.deepEqual(a, b);
  assert.ok(berthTransferDoor(p, t) > 0);
});

test('plac pola: stoły po obu burtach poza obrysem statku, taśma dalej od burty niż stoły', () => {
  for (const size of ['S', 'M', 'L', 'MEGA']) {
    const g = berthYardGeometry({ ...berth(size), halfBeam: PADS[size][1] * 0.3 });
    assert.equal(g.sides.length, 2);
    for (const S of g.sides) {
      assert.ok(Math.abs(S.vTable) > PADS[size][1] * 0.3, `${size}: stół poza burtą`);
      assert.ok(Math.abs(S.vBelt) > Math.abs(S.vTable), `${size}: taśma za stołami`);
      assert.ok(Math.abs(S.vBelt) + S.belt.width / 2 <= PADS[size][1] / 2 + 1e-6, `${size}: taśma na polu`);
      assert.ok(S.tables.length >= 2);
    }
  }
});

test('statek w układzie stanowiska: shipInBerth', () => {
  const r = shipInBerth({ x: 100, y: 50, angle: Math.PI / 2 }, { x: 100, y: 80, angle: Math.PI / 2 + 0.1 });
  assert.ok(Math.abs(r.u - 30) < 1e-9 && Math.abs(r.v) < 1e-9 && Math.abs(r.angle - 0.1) < 1e-9);
});

test('kontrakt E6 (actors.cargo): koder kursu na postoju → dekoder gry; postój bez ładunku pomijany', () => {
  const resources = ['iron_ore', 'copper_ore', 'steel'];
  const course = { unitClass: 'container_ship', stageIndex: 0,
    stages: [dwellStage('earth', 120, DWELL_REASON.UNLOAD, null, { moveSeconds: 7 })],
    payload: { resourceId: 'steel', units: 480, mass: 120 } };
  const buf = new Float32Array(ACTOR_CARGO_STRIDE * 2);
  assert.equal(writeBubbleCargo(buf, 0, 4242, course, (id) => resources.indexOf(id)), 1);
  const refuel = { unitClass: 'terran_frigate', stageIndex: 0, stages: [dwellStage('earth', 60, DWELL_REASON.REFUEL)], payload: {} };
  assert.equal(writeBubbleCargo(buf, 1, 7, refuel, () => -1), 0);
  const frame = createPortCargoFrame();
  const map = syncPortCargoContract(frame, { seq: 1, cargo: buf.subarray(0, ACTOR_CARGO_STRIDE) }, resources);
  const r = map.get(4242);
  assert.equal(r.mode, 'unload');
  assert.equal(r.resourceId, 'steel');
  assert.equal(r.dwell, 120);
  assert.equal(r.move, 7);
  assert.ok(Math.abs(r.fill - 120 / 160) < 1e-6, 'wypełnienie = masa / ładowność klasy (hauler 160 t)');
  assert.equal(bayBerthSize('earth:Z-02:Z02-MG1'), 'MEGA');
  assert.equal(bayBerthSize('earth:Z-02:Z02-M04'), 'M');
  assert.equal(bayBerthSize('earth:K7-1:C-01'), null);
});

test('blok cargoOps: pakowanie i odczyt (pola, przeładunki, gracz)', () => {
  const F = new Float64Array(cargoOpsBlockSize());
  const frame = {
    yards: [{ x: 6.7e6, y: 5.2e6, angle: 1.2, size: 'MEGA', padLength: 2900, padBeam: 1150, portalGap: 150, halfBeam: 550, seed: 3 }],
    yardCount: 1,
    ops: [{ seed: 1234, yard: 0, hull: 'container_ship', x: 6.7e6 + 1, y: 5.2e6 - 2, angle: 1.21, mode: 'unload', fill: 0.75,
      resourceId: 'copper_ore', dwell: 120, move: 6, dockTime: 33.5, halfBeam: 65 }],
    opCount: 1,
    player: { x: 1, y: 2, angle: 0.3, door: 0.5, fill: 0.4, hull: 'atlas', frigate: true, res: [['steel', 0.6], ['copper_ore', 0.4]] }
  };
  packCargoOpsBlock(F, frame);
  const out = applyCargoOpsBlock({ f64: F }, {});
  assert.equal(out.yardCount, 1);
  assert.equal(out.yards[0].size, 'MEGA');
  assert.equal(out.yards[0].x, 6.7e6);
  assert.equal(out.opCount, 1);
  const op = out.ops[0];
  assert.equal(op.hull, 'container_ship');
  assert.equal(op.mode, 'unload');
  assert.equal(op.resourceId, 'copper_ore');
  assert.equal(op.dockTime, 33.5);
  assert.equal(out.player.hull, 'atlas');
  assert.equal(out.player.frigate, true);
  assert.deepEqual(out.player.res.map((r) => r[0]), ['steel', 'copper_ore']);
});

// ---------------------------------------------------------------------------
// WGSL w Node (wzór tests/cargoTsl.test.mjs)
// ---------------------------------------------------------------------------

const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
const renderer = new THREE.WebGPURenderer({ canvas });
renderer.hasFeature = () => false;
function buildWGSL(mesh) {
  const b = renderer.backend.createNodeBuilder(mesh, renderer);
  b.material = mesh.material;
  b.scene = new THREE.Scene();
  b.camera = new THREE.PerspectiveCamera();
  b.context.material = mesh.material;
  b.build();
  return { vertex: b.vertexShader, fragment: b.fragmentShader };
}
function vertexBuffers(geometry) {
  const set = new Set();
  for (const a of Object.values(geometry.attributes)) set.add(a.isInterleavedBufferAttribute ? a.data : a);
  return set.size;
}

test('partie (ładownie floty, taśmy, drony z bufora CPU): WGSL się buduje, limity WebGPU, jeden program na rodzaje', () => {
  const scene = new THREE.Scene();
  const bays = new CargoBayBatch(scene, 8);
  const meshes = bays.warmupMeshes(['container_ship', 'long_haul_freighter']);
  assert.equal(meshes.length, 4);
  const codes = new Map();
  for (const m of meshes) {
    const w = buildWGSL(m);
    assert.ok(w.vertex.length > 0 && w.fragment.length > 0, m.name);
    assert.ok(vertexBuffers(m.geometry) <= 8, `${m.name}: bufory wierzchołków`);
    const kind = m.name.includes('wnetrze') ? 'wnetrze' : 'wrota';
    if (codes.has(kind)) assert.equal(w.fragment, codes.get(kind), `${kind}: ten sam program dla rodzajów`);
    codes.set(kind, w.fragment);
  }
  const conv = new PortConveyors(scene, 8);
  const wc = buildWGSL(conv.mesh);
  assert.ok(wc.fragment.length > 0);
  assert.ok(vertexBuffers(conv.mesh.geometry) <= 8);
  const node = instancedArray(4 * 8 * 11, 'vec4').setName('portCargoDrones');
  const drones = new SwarmDroneMeshes(scene, node, buildSwarmDroneGeometries(THREE));
  const wd = buildWGSL(drones.warmupMeshes()[0]);
  assert.ok(wd.vertex.includes('portCargoDrones'));
  // Rekordy ładowni floty w tablicy świateł: ładownia rodzaju jest geometrią kadłuba.
  assert.ok(cargoHullBays('heavy_freighter')[0].module.nx === 4);
});

// ---------------------------------------------------------------------------
// Rój z dema w grze: pula stanowisk jednej symulacji GPU (src/3d/swarm/swarmBerthPool.js)
// ---------------------------------------------------------------------------

import { SWARM_POOL_TUNE, createSwarmBerthPool } from '../src/3d/swarm/swarmBerthPool.js';
import { SwarmShadows, SwarmUnits } from '../src/3d/swarm/swarmUnits.tsl.js';
import { createSwarmSlotFrames } from '../src/3d/swarm/swarmSlotFrame.js';
import { swarmUnitRestPose } from '../src/game/swarm/swarmPort.js';

function fakeCore() {
  const steps = [];
  return { scene: new THREE.Scene(), addFxStep(s) { steps.push(s); return s; }, steps };
}

test('pula roju: slot ze stanem z zegara (przeniesione warstwy = postęp), krok w Core3D.fx, zwolnienie bez przebudowy', () => {
  const core = fakeCore();
  const pool = createSwarmBerthPool(core);
  assert.ok(pool.ensure());
  assert.equal(core.steps.length, 1, 'krok roju zarejestrowany w Core3D.fx');
  assert.ok(typeof core.steps[0].warm === 'function', 'rozgrzewka kerneli');
  const yard = berthYardGeometry({ size: 'M', padLength: 620, padBeam: 380, halfBeam: 95 });
  const a = pool.activate({ key: 1, seed: 1, hull: 'container_ship', mode: 'unload', fill: 1, resourceId: 'steel', progress: 0, remainingSec: 90,
    ship: { u: 0, v: 0, angle: 0 }, yard, berth: { x: 5e6, y: 6e6, angle: 0.5 } });
  assert.ok(a && a.active);
  assert.equal(a.totalLayers, 28);
  assert.equal(a.moved, 0);
  assert.equal(a.planner.stats.total, 56, 'UNLOAD od początku: cała ładownia czeka');
  const b = pool.activate({ key: 2, seed: 2, hull: 'container_ship', mode: 'load', fill: 1, resourceId: 'steel', progress: 0.5, remainingSec: 45,
    ship: { u: 0, v: 0, angle: 0 }, yard, berth: { x: 5e6 + 500, y: 6e6, angle: 0.5 } });
  assert.equal(b.moved, 14, 'statek zastany w połowie postoju: połowa warstw już w ładowni');
  assert.equal(b.planner.stats.total, 28, 'LOAD: na stołach czeka reszta');
  assert.notEqual(a.dBase, b.dBase);
  assert.ok(a.drones >= 2 && a.drones <= SWARM_POOL_TUNE.dronesPerSlot);
  // Zwolnienie: slot wolny, następne dołączenie bierze ten sam zakres.
  pool.release(a, 'test');
  assert.equal(a.active, false);
  const c = pool.activate({ key: 3, seed: 3, hull: 'inter_station_shuttle', mode: 'unload', fill: 1, resourceId: 'ice', progress: 0, remainingSec: 90,
    ship: { u: 0, v: 0, angle: 0 }, yard: berthYardGeometry({ size: 'S', padLength: 400, padBeam: 250, halfBeam: 60 }), berth: { x: 0, y: 0, angle: 0 } });
  assert.equal(c.k, a.k);
  // Klatka: rama slotów (przesunięcie i obrót) z pozy stanowiska.
  pool.update(1 / 60, { x: 5e6, y: -6e6 }, (s) => (s.key === 2 ? { berth: { x: 5e6 + 500, y: 6e6, angle: 0.5 }, dockTime: 30, swarmStart: 8, doorClose: 100, workEnd: 99 } : null), 1);
  assert.ok(Math.abs(pool.frame.rows[b.k].z + 0.5) < 1e-9, 'obrót ramy = −kąt stanowiska');
});

// --- Regresje przeglądu E12 (runda 3) ---

const M_YARD = () => berthYardGeometry({ size: 'M', padLength: 620, padBeam: 380, halfBeam: 95 });
const slotOp = (key, mode, progress, x = 5e6) => ({ key, seed: key, hull: 'container_ship', mode, fill: 1, resourceId: 'steel', progress,
  remainingSec: 90, ship: { u: 0, v: 0, angle: 0 }, yard: M_YARD(), berth: { x, y: 6e6, angle: 0.3 } });
/** Odczyt GPU na niby (SwarmReadback: frame — ostatni odebrany, requested — zlecone). */
function fakeReadback(pool, frame, fill = null) {
  const n = pool.tune.slots * pool.tune.dronesPerSlot * 4;
  const rb = { frame, requested: frame, latest: new Float32Array(n), reset() { this.frame = -1; this.latest.fill(0); } };
  if (fill) fill(rb.latest);
  pool.sim.readback = rb;
  return rb;
}
const st = (b, o = {}) => ({ berth: b, dockTime: 30, swarmStart: 8, doorClose: 100, workEnd: 99, doorShut: 105, ...o });

test('regresja runda 5: kilka klatek puli na jeden krok Core3D.fx nie gubi czasu roju', () => {
  // Worker przetwarza czasem kilka stron migawki między klatkami rAF (krok efektów idzie raz na klatkę rAF); nadpisany
  // czas kroku dawał rój w 59–87% tempa gry, a pełny załadunek ciężkiego frachtowca kończył się na ~90%.
  const core = fakeCore();
  const pool = createSwarmBerthPool(core);
  pool.ensure();
  const b = { x: 5e6, y: 6e6, angle: 0.3 };
  const s = pool.activate(slotOp(1, 'unload', 0));
  const rb = fakeReadback(pool, 5);
  rb.request = () => {};
  const step = core.steps[0];
  pool.update(1 / 60, { x: 5e6, y: -6e6 }, () => st(b), 1);
  pool.update(1 / 60, { x: 5e6, y: -6e6 }, () => st(b), 1);
  assert.ok(s.started && !s.finished);
  step.update({ renderer: { compute() {} } });
  assert.equal(pool.stats.steps, 8, 'dwie klatki gry × 4 = 8 kroków roju (dawniej 4)');
  step.update({ renderer: { compute() {} } });
  assert.equal(pool.stats.steps, 0, 'czas zużyty — drugi krok bez nowej klatki nic nie liczy');
});

test('regresja 5: rozgrzewka wołana od razu przy addFxStep nie buduje drugiej symulacji ani siatek', () => {
  const plain = fakeCore();
  createSwarmBerthPool(plain).ensure();
  const eager = { scene: new THREE.Scene(), steps: [], addFxStep(s) { this.steps.push(s); s.warm({ renderer: { compute() {} } }); return s; } };
  const pool = createSwarmBerthPool(eager);
  assert.ok(pool.ensure());
  assert.equal(eager.steps.length, 1);
  assert.equal(eager.scene.children.length, plain.scene.children.length, 'jeden komplet siatek roju');
});

test('regresja 1: domknięcie (wrota zamknięte) wysyła tylko kontenery ładowni — przeniesione na stoły zostają z GPU', () => {
  const pool = createSwarmBerthPool(fakeCore());
  const a = pool.activate(slotOp(1, 'unload', 0.5));
  const yardIds = a.port.units.filter((u) => a.port.columns[u.col].kind === 'yard').map((u) => u.id);
  assert.ok(yardIds.length > 0, 'połowa warstw już na stołach');
  const b0 = { x: 5e6, y: 6e6, angle: 0.3 };
  pool.update(1 / 60, { x: 5e6, y: -6e6 }, () => st(b0), 1);   // start roju (pula stała — odczyt zerowany)
  fakeReadback(pool, 5);                                        // świeży odczyt: wszystkie drony w gniazdach
  // Rój „przeniósł” kontener z ładowni na stół (księga wieży), a kopia CPU ma jeszcze pozę z dołączenia (jak po pracy GPU).
  const h = a.port.units.find((u) => a.port.columns[u.col].kind === 'hold');
  const y = a.port.units.find((u) => a.port.columns[u.col].kind === 'yard');
  for (const k of ['col', 'level', 'cell']) [h[k], y[k]] = [y[k], h[k]];
  a.planner.unitState[h.id] = 2;
  a.planner.unitState[y.id] = 2;
  const units = pool.sim.units.value;
  units.clearUpdateRanges();
  // Wrota domknięte, rój bez zadań → domknięcie.
  pool.update(1 / 60, { x: 5e6, y: -6e6 }, () => st(b0, { dockTime: 110 }), 1);
  assert.ok(a.finished && a.holdHidden, 'rój skończył, ładownia schowana');
  const UVF = 2 * 4;
  const U = units.array;
  const rest = {};
  let hidden = 0;
  for (const r of units.updateRanges) {
    for (let f = r.start; f < r.start + r.count; f += UVF) {
      const id = f / UVF - a.uBase;
      const u = a.port.units[id];
      const kind = a.port.columns[u.col].kind;
      if (U[f + 5] === 0) { assert.equal(kind, 'hold', `ukryty ${id} — z ładowni`); hidden++; continue; }
      // Widoczny wysłany = kontener placu pisany przez taśmę z księgi wieży (nie stara kopia z dołączenia).
      assert.equal(kind, 'yard', `wysłany widoczny ${id} — tylko taśma placu`);
      swarmUnitRestPose(a.port, u, rest);
      assert.ok(Math.abs(U[f] - rest.x) < 1e-3 && Math.abs(U[f + 1] - rest.y) < 1e-3 && Math.abs(U[f + 3] - rest.yaw) < 1e-6, `${id}: poza z księgi`);
      assert.equal(U[f + 4], a.port.columns[u.col].bay);
    }
  }
  assert.ok(hidden > 0, 'kontenery ładowni schowane za wrotami');
  void yardIds;
});

test('regresja 3: slot oddany nowemu statkowi w tej samej klatce nie bierze odczytu poprzedniego właściciela', () => {
  const pool = createSwarmBerthPool(fakeCore());
  const A = pool.activate(slotOp(1, 'unload', 0));
  const B = pool.activate(slotOp(2, 'unload', 0, 5e6 + 900));
  const bA = { x: 5e6, y: 6e6, angle: 0.3 };
  const bB = { x: 5e6 + 900, y: 6e6, angle: 0.3 };
  const live = new Map([[1, bA], [2, bB]]);
  const stateOf = (s) => (live.has(s.key) ? st(live.get(s.key)) : null);
  pool.update(1 / 60, { x: 5e6, y: -6e6 }, stateOf, 1);   // oba pracują
  // Odczyt w locie: zakres slotu A — drony z 7 wykonanymi zadaniami.
  fakeReadback(pool, 5, (L) => { for (let i = 0; i < pool.tune.dronesPerSlot; i++) { L[(A.dBase + i) * 4] = 2; L[(A.dBase + i) * 4 + 1] = 7; } });
  pool.release(A, 'wywłaszczenie');
  live.delete(1);
  const C = pool.activate(slotOp(3, 'unload', 0));
  assert.equal(C.k, A.k, 'ten sam slot');
  const bC = { x: 5e6, y: 6e6, angle: 0.3 };
  live.set(3, bC);
  for (let i = 0; i < 3; i++) pool.update(1 / 60, { x: 5e6, y: -6e6 }, stateOf, 1);
  const drones = C.planner.drones;
  assert.ok(drones.some((d) => d.assigned > 0), 'wieża przydzieliła zadania');
  assert.ok(drones.every((d) => d.completed === 0), 'żadne zadanie nie „wykonało się” z cudzego odczytu');
});

test('regresja 4: slot trzyma kopię stanowiska (rekord ramki z puli), slot bez stanu dalej liczy się do pracy roju', () => {
  const pool = createSwarmBerthPool(fakeCore());
  const A = pool.activate(slotOp(1, 'unload', 0));
  const rec = { x: 5e6, y: 6e6, angle: 0.3 };
  pool.update(1 / 60, { x: 5e6, y: -6e6 }, () => st(rec), 1);
  const row = pool.frame.rows[A.k].clone();
  // Rekord ramki trafia do innego statku (pula ramki), a przeładunku A w ramce chwilowo nie ma.
  rec.x += 4000; rec.angle = 2;
  pool.update(1 / 60, { x: 5e6, y: -6e6 }, () => null, 1);
  assert.equal(A.berth.x, 5e6, 'stanowisko slotu bez zmian');
  assert.ok(pool.frame.rows[A.k].equals(row), 'rama slotu bez skoku');
  assert.equal(pool.stats.working, 1, 'rój liczy dalej (bez zamrożenia dronów w powietrzu)');
});

test('gniazda roju poza sylwetką kadłuba i w pasie stanowiska: każde gniazdo ma drona, przy pełnej liczbie dronów', () => {
  const pool = createSwarmBerthPool(fakeCore());
  const cases = [['inter_station_shuttle', 'S'], ['container_ship', 'M'], ['long_haul_freighter', 'L'], ['heavy_freighter', 'MEGA'], ['megafreighter', 'MEGA']];
  for (const [hull, size] of cases) {
    const P = PORT_CARGO_PADS[size];
    // Plac jak w grze (portCargo3D.yardGeoOf): za burtą najszerszego statku pola — obrys kursu (trafficHullFootprint).
    const half = Math.max(P.yardHalfBeam, trafficHullFootprint(hull).width / 2);
    const yard = berthYardGeometry({ size, padLength: P.padLength, padBeam: P.padBeam, portalGap: P.portalGap, halfBeam: half });
    for (const mode of ['unload', 'load']) {
      const s = pool.activate({ key: hull + mode, seed: 1, hull, mode, fill: 1, resourceId: 'steel', progress: 0, remainingSec: 5,
        ship: { u: 0, v: 0, angle: 0 }, yard, berth: { x: 0, y: 0, angle: 0 } });
      assert.equal(pool.stats.padsBlocked, 0, `${hull} ${mode}: gniazdo pod kadłubem / placem`);
      if (size === 'MEGA') {
        // Ciasne okno: rozładunek — do dronesUnloadMax (więcej = tłok nad ładownią), załadunek — do dronesPerSlot.
        const want = mode === 'unload' ? SWARM_POOL_TUNE.dronesUnloadMax : SWARM_POOL_TUNE.dronesPerSlot;
        assert.equal(s.drones, want, `MEGA ${hull} ${mode}: ${s.drones} dronów`);
        assert.equal(s.cls.id, 'C');
      }
      // Gniazda nie wychodzą na sąsiedni pas (pole + nestLaneMargin) ani poza długość pola.
      const pad = s.cls.padRadius;
      for (const c of s.port.columns) {
        if (c.kind !== 'pad') continue;
        assert.ok(Math.abs(c.y - s.S.y) + pad <= P.padBeam / 2 + SWARM_POOL_TUNE.nestLaneMargin + 1e-6, `${hull} ${mode}: gniazdo v ${Math.abs(c.y - s.S.y).toFixed(0)}`);
        assert.ok(Math.abs(c.x - s.S.x) + pad <= P.padLength / 2, `${hull} ${mode}: gniazdo u ${(c.x - s.S.x).toFixed(0)}`);
      }
      pool.release(s, 'test');
    }
  }
});

test('olbrzym przy niskim wypełnieniu nie dostaje „kilku dronów”; pełny ciężki frachtowiec bez obcinania kontenerów', () => {
  const pool = createSwarmBerthPool(fakeCore());
  const P = PORT_CARGO_PADS.MEGA;
  const yardFor = (hull) => berthYardGeometry({ size: 'MEGA', padLength: P.padLength, padBeam: P.padBeam, portalGap: P.portalGap,
    halfBeam: Math.max(P.yardHalfBeam, trafficHullFootprint(hull).width / 2) });
  const at = (hull, fill, remainingSec = 101) => pool.activate({ key: hull + fill, seed: 1, hull, mode: 'unload', fill, resourceId: 'steel',
    progress: 0, remainingSec, ship: { u: 0, v: 0, angle: 0 }, yard: yardFor(hull), berth: { x: 0, y: 0, angle: 0 } });
  // Kurs ciężkiego frachtowca z 4% ładunku (typowe 0,04–0,26 w świecie ruchu): mały ładunek — drony L (Capital tylko,
  // gdy L nie zdążą), 30 chwytów — dawniej 6 dronów.
  const h = at('heavy_freighter', 0.04);
  assert.equal(h.cls.id, 'L');
  assert.ok(h.drones >= 30, `ciężki 4%: ${h.drones} dronów`);
  pool.release(h, 't');
  // Pełny ciężki w ciasnym oknie — Capital.
  const hc = at('heavy_freighter', 1, 56);
  assert.equal(hc.cls.id, 'C');
  pool.release(hc, 't');
  // Megafrachtowiec ruchu (kurs ~20%) ma ładownię i rój.
  const m = at('megafreighter', 0.2);
  assert.ok(m.drones >= 50 && pool.stats.unitsCut === 0, `mega 20%: ${m.drones} dronów, obcięte ${pool.stats.unitsCut}`);
  pool.release(m, 't');
  // Prom zostaje mały.
  const sh = pool.activate({ key: 'p', seed: 1, hull: 'inter_station_shuttle', mode: 'unload', fill: 1, resourceId: 'steel', progress: 0,
    remainingSec: 101, ship: { u: 0, v: 0, angle: 0 }, yard: berthYardGeometry({ size: 'S', padLength: PORT_CARGO_PADS.S.padLength,
      padBeam: PORT_CARGO_PADS.S.padBeam, portalGap: 0, halfBeam: PORT_CARGO_PADS.S.yardHalfBeam }), berth: { x: 0, y: 0, angle: 0 } });
  assert.equal(sh.drones, 2);
  pool.release(sh, 't');
  const full = at('heavy_freighter', 1);
  assert.equal(pool.stats.unitsCut, 0, 'pełna ładownia ciężkiego frachtowca w zakresie slotu');
  assert.equal(full.units, 2880);
});

test('regresja 2: przechwyt (poza w drodze na stanowisko) przechodzi przez blok — obraz bez roju na żywo', () => {
  const blk = { f64: new Float64Array(cargoOpsBlockSize()) };
  const yard = { x: 0, y: 0, angle: 0, size: 'M', padLength: 620, padBeam: 380, portalGap: 0, halfBeam: 95, seed: 1 };
  const op = (seed, capture) => ({ seed, yard: 0, hull: 'container_ship', x: 0, y: 0, angle: 0, mode: 'unload', fill: 1, resourceId: 'steel', dwell: 90, move: 0, dockTime: 1, halfBeam: 40, capture });
  packCargoOpsBlock(blk.f64, { yards: [yard], yardCount: 1, ops: [op(1, true), op(2, false)], opCount: 2, player: null, time: 0, liveSlots: 8 });
  const out = applyCargoOpsBlock(blk, {});
  assert.deepEqual(out.ops.slice(0, 2).map((o) => o.capture), [true, false]);
});

test('ramka: zatoki ze wszystkich portów bańki (bez hal K-7 i pomostów), sloty roju z presetu w bloku', () => {
  const frame = createPortCargoFrame();
  const bay = (id, x, hall = 'ZATOKA') => ({ id, x, y: 0, angle: 0, hall });
  const ports = {
    earth: [bay('earth:Z-01:Z01-MG1', 0), bay('earth:K7-1:W-L01', 100, 'K-7')],
    mars: [bay('mars:Z-02:Z02-L03', 200)],
    ceres: [bay('ceres:dok1:b0', 300, null)]
  };
  buildPortCargoFrame(frame, { ports, cam: { x: 0, y: 0, zoom: 0.01 }, viewW: 1920, viewH: 1080, liveSlots: 4 });
  assert.equal(frame.yardCount, 2, 'MEGA Ziemi i L Marsa');
  assert.deepEqual(frame.yards.slice(0, 2).map((y) => y.size), ['MEGA', 'L']);
  const blk = { f64: new Float64Array(cargoOpsBlockSize()) };
  packCargoOpsBlock(blk.f64, frame);
  assert.equal(applyCargoOpsBlock(blk, {}).liveSlots, 4);
  // Obciążenie (?przeladunekStres=N): syntetyczne przeładunki na polach w kadrze.
  buildPortCargoFrame(frame, { ports, bubble: { list: [] }, cam: { x: 0, y: 0, zoom: 0.01 }, viewW: 1920, viewH: 1080, stress: 5, time: 10 });
  assert.equal(frame.opCount, 2);
  assert.ok(frame.ops.slice(0, 2).every((o) => o.mode && o.resourceId && o.hull));
  // Próba wystarczalności (PortCargo.probe): pole klasy kadłuba najbliżej środka kadru, stałe przez próbę; zegar od t0,
  // koniec po postoju (LOAD 90 s).
  const probe = { t0: 100, list: [{ hull: 'heavy_freighter', mode: 'load', fill: 1, move: 45 }, { hull: 'long_haul_freighter', mode: 'unload' }, { hull: 'container_ship', mode: 'unload' }] };
  buildPortCargoFrame(frame, { ports, bubble: { list: [] }, cam: { x: 0, y: 0, zoom: 0.01 }, viewW: 1920, viewH: 1080, probe, time: 130 });
  assert.equal(frame.opCount, 2, 'kontenerowiec bez pola M w kadrze');
  assert.deepEqual(probe.list.map((x) => x.berthId), ['earth:Z-01:Z01-MG1', 'mars:Z-02:Z02-L03', undefined]);
  assert.deepEqual([frame.ops[0].hull, frame.ops[0].mode, frame.ops[0].dockTime, frame.ops[0].move], ['heavy_freighter', 'load', 30, 45]);
  buildPortCargoFrame(frame, { ports, bubble: { list: [] }, cam: { x: 0, y: 0, zoom: 0.01 }, viewW: 1920, viewH: 1080, probe, time: 195 });
  assert.deepEqual(frame.ops.slice(0, frame.opCount).map((o) => o.hull), ['long_haul_freighter'], 'załadunek skończył postój po 90 s');
});

test('materiały roju z ramą slotów i mapą klas: WGSL się buduje (gra); bez ramy — jak demo', () => {
  const scene = new THREE.Scene();
  const frame = createSwarmSlotFrames(4, 8, 32);
  frame.remap = instancedArray(4 * 32, 'uint').setName('swarmDroneRemap');
  const node = instancedArray(32 * 11, 'vec4').setName('swarmDrones');
  const units = instancedArray(128 * 2, 'vec4').setName('swarmUnits');
  const drones = new SwarmDroneMeshes(scene, node, buildSwarmDroneGeometries(THREE), frame);
  const w = buildWGSL(drones.warmupMeshes()[0]);
  assert.ok(w.vertex.includes('swarmSlotFrames') && w.vertex.includes('swarmDroneRemap'));
  const su = new SwarmUnits(scene, units, 128, frame);
  assert.ok(buildWGSL(su.mesh).vertex.includes('swarmSlotFrames'));
  // Cień dronów na kadłubie (gra): rama slotów, kolejka po proxy (10) i skrzydłach wrót (11).
  const sh = new SwarmShadows(scene, node, units, frame, 11.2);
  assert.ok(buildWGSL(sh.drones).vertex.includes('swarmSlotFrames'), 'cień dronów z ramą slotów');
  assert.equal(sh.drones.renderOrder, 11.2);
  const demo = new SwarmDroneMeshes(scene, node, buildSwarmDroneGeometries(THREE));
  assert.ok(!buildWGSL(demo.warmupMeshes()[0]).vertex.includes('swarmSlotFrames'), 'demo bez ramy slotów');
});
