// Kilwater skoku gracza w grze (src/3d/warp/kilwater/ — wdrożenie dema `dema/warp-kilwater-gemini`, 2026-12-08):
// WGSL materiałów w Node (bez GPU), przełącznik `?warp=stary`, nastawy gry (ładowanie 1 + 2 + 4, kop „refrakcja do
// wewnątrz”, osiadanie), automat faz ze stanu WarpPlayerFx (fazy i czasy jak w grze), pas asteroid ze stanu skoku,
// obraz off ≡ worker (te same liczby z obiektu gry i z lustra migawki).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { warpKilwaterFromSearch } from '../src/render/warpKilwaterMode.js';
import { kilwaterOptsFromSearch, KILWATER_LADOWANIE_GRY, chargeBits } from '../src/3d/warp/kilwater/ksztalt.js';
import { U, createWakePlaneMaterial, createStreakLayer, streakAttributes, mulberry32 } from '../src/3d/warp/kilwater/kilwaterTSL.js';
import { Vortex3D } from '../src/3d/warp/kilwater/wir3d.js';
import { KilwaterGracza, kilwaterFieldVisibility, KILWATER_LOD } from '../src/3d/warp/kilwater/kilwaterGracza.js';
import { PHASE } from '../src/render/kilwaterAutomat.js';
import { WarpPlayerFx } from '../src/3d/warp/player.js';
import { createWarpExitRamp } from '../src/game/warpDrive.js';
import { packWarpWorld, createWarpWorldMirror, applyWarpWorld } from '../src/render/warpWorldMirror.js';
import { WORLD } from '../src/render/snapshotLayout.js';

test('przełącznik: domyślnie nowy warp, ?warp=stary — dawny', () => {
  assert.equal(warpKilwaterFromSearch(''), true);
  assert.equal(warpKilwaterFromSearch('?izo=0'), true);
  assert.equal(warpKilwaterFromSearch('?warp=stary'), false);
  assert.equal(warpKilwaterFromSearch('?a=1&warp=stary&b=2'), false);
  assert.equal(warpKilwaterFromSearch('?warp=staryx'), true);
});

test('nastawy gry: szerokość 0,5, narastanie, ładowanie 1 + 2 + 4, kop refrakcją do wewnątrz, osiadanie, wir 3D', () => {
  const o = kilwaterOptsFromSearch('');
  assert.equal(o.width, 0.5);
  assert.equal(o.grow, true);
  assert.equal(o.konc, 'osiadanie');
  assert.equal(o.wir3d, true);
  assert.equal(chargeBits(o.charge), '1101000010');
  assert.deepEqual(o.charge, { ...KILWATER_LADOWANIE_GRY });
  const ab = kilwaterOptsFromSearch('?kwSzer=1&kwLadowanie=0011000010&kwKoniec=gemini&kwWir=plaski&kwNarastanie=0');
  assert.equal(ab.width, 1);
  assert.equal(ab.konc, 'gemini');
  assert.equal(ab.wir3d, false);
  assert.equal(ab.grow, false);
  assert.equal(ab.charge.dziob, true);
  assert.equal(ab.charge.wgniecenie, false);
});

// ── WGSL w Node (bez GPU) ──────────────────────────────────────────────────────────────────────────────────────────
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
  return { vertex: b.vertexShader, fragment: b.fragmentShader };
}

test('WGSL: tafla (tło z kopii celu, gradient „auto”), strugi i wir budują się; tafla próbkuje tło bez pochodnych', () => {
  const tex = new THREE.Texture();
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), createWakePlaneMaterial(tex));
  const p = buildMesh(plane);
  assert.match(p.fragment, /textureSampleLevel/);
  assert.doesNotMatch(p.fragment, /textureSample\(/, 'tło po Discard i gałęzi gradientu — próbka z poziomem');
  assert.match(p.fragment, /discard/);
  const rnd = mulberry32(1234567);
  const lower = createStreakLayer(streakAttributes(115, -9.5, -1.2, rnd), 115, 0.58, true);
  const upper = createStreakLayer(streakAttributes(52, 1.5, 6.8, rnd), 52, 0.48, false);
  assert.ok(buildMesh(lower).fragment.length > 0);
  assert.ok(buildMesh(upper).fragment.length > 0);
  const v = new Vortex3D();
  assert.ok(buildMesh(v.mesh).vertex.length > 0);
  // uniformy od zer / bez powrotu do zer (pułapka 46): LOD i mnożniki ≠ 0
  assert.equal(U.uVis.value, 0);
  assert.ok(U.uLod.value >= 1);
});

// ── Automat faz ze stanu skoku gry ────────────────────────────────────────────────────────────────────────────────
const L = 1700;
function makeRig() {
  const p = new WarpPlayerFx();
  p.kilwater = true;
  const kw = new KilwaterGracza();
  kw.on = true;
  kw._optsSearch = '';
  kw.syncMode = () => true;
  kw._syncOpts = () => {};
  const N = { player: p, _playerGame: null, _view: { bufW: 1920, bufH: 1080 } };
  return { p, kw, N };
}
function gameRec(warp, x, y, angle) {
  return {
    state: warp.state, charge: warp.chargeTime > 0 ? Math.min(1, warp.charge / warp.chargeTime) : 0, chargeTime: warp.chargeTime,
    speed: 0, angle, x, y, length: L, width: 600, palette: 'terran', entity: null, exitRamp: warp.exitRamp || null,
    flyby: 1, cruise: 175000, hyper: false, lens: null, topDown: true, vRelX: 0, vRelY: 0
  };
}
const map = { camX: 0, camY: 0 };
const med = { camMX: 0, camMY: 0, flow: 0, flowX: 0, flowY: 0 };

/** Przebieg skoku: ładowanie 0,8 s, lot `fly` s, rampa wyjścia gry, ślizg — klatki dt; wywołuje cb(t, rig, warp). */
function runJump({ dt = 1 / 240, fly = 2.0, mirror = false, cb }) {
  const rig = makeRig();
  const warp = { state: 'idle', charge: 0, chargeTime: 0.8, dir: { x: 1, y: 0 }, exitRamp: null, exitSlide: null, flybyFactor: 1, cruise: 175000, speed: 175000, gravityBrake: { active: false } };
  const m = createWarpWorldMirror();
  const w = new Float64Array(WORLD.COUNT);
  const dict = { _m: new Map(), _a: [], code(v) { if (!this._m.has(v)) { this._m.set(v, this._a.length); this._a.push(v); } return this._m.get(v); }, value(c) { return this._a[c]; } };
  let t = 0, x = 5e6, y = 5e6, v = 0;
  const total = 0.8 + fly + 6;
  for (let i = 0; t < total; i++) {
    t += dt;
    // gra: automat warpa
    if (t < 0.8) { warp.state = 'charging'; warp.charge = t; }
    else if (t < 0.8 + fly) { warp.state = 'active'; warp.charge = 0.8; v = 175000; }
    else {
      if (warp.state === 'active') {
        warp.state = 'idle';
        warp.exitRamp = createWarpExitRamp({ v0: v, hullLength: L, dirX: 1, dirY: 0, vEnd: 1800 });
      }
      const r = warp.exitRamp;
      if (r && r.active) { r.age += dt; if (r.age >= r.tHalt) { r.active = false; warp.exitSlide = { active: true, speed: 1800, dirX: 1, dirY: 0, vMin: 600, decel: 300 }; } }
      else if (warp.exitSlide && warp.exitSlide.active) { warp.exitSlide.speed = Math.max(600, warp.exitSlide.speed - 300 * dt); if (warp.exitSlide.speed <= 601) warp.exitSlide.active = false; }
      v = r && r.active ? 175000 * Math.max(0.01, 1 - r.age / r.tHalt) : (warp.exitSlide?.active ? warp.exitSlide.speed : 600);
    }
    x += v * dt;
    let src = warp;
    if (mirror) {
      packWarpWorld(w, { warp, planets: [], smallBodies: [] }, dict);
      applyWarpWorld(w, dict, m, [], []);
      src = m.warp;
    }
    const g = gameRec(src, x, y, 0);
    rig.N._playerGame = g;
    rig.p.advance(t, dt, g, map, med);
    rig.kw.frame(rig.N, { lensAllowed: true, warp: src }, t, dt, 0.05, true);
    if (cb) cb(t, rig, src);
  }
  return rig;
}

test('fazy: ładowanie → kop (BURST) → lot → wyjście (EXIT) do tBrake rampy → hamowanie (BRAKE) → dryf', () => {
  const seen = [];
  let kickAt = NaN, brakeAt = NaN, tBrake = NaN;
  runJump({ cb(t, rig, warp) {
    const ph = rig.kw.G.phase;
    if (seen[seen.length - 1] !== ph) seen.push(ph);
    if (ph === PHASE.BURST && !(kickAt >= 0)) kickAt = t;
    if (ph === PHASE.BRAKE && !(brakeAt >= 0)) { brakeAt = t; tBrake = rig.p.exitT + rig.p.ramp.tBrake; }
  } });
  assert.deepEqual(seen, [PHASE.CHARGE, PHASE.BURST, PHASE.CRUISE, PHASE.EXIT, PHASE.BRAKE, PHASE.DRIFT]);
  assert.ok(Math.abs(kickAt - 0.8) < 2 / 240, `kop w chwili kopu gry (${kickAt})`);
  assert.ok(Math.abs(brakeAt - tBrake) < 2 / 240, `hamowanie w chwili hamowania rampy (${brakeAt} vs ${tBrake})`);
});

test('osiadanie: klin zakotwiczony w ośrodku — przesunięcie = droga statku od hamowania / k; pole pasa gaśnie w skoku', () => {
  let maxShift = 0, k = 0, vis = [];
  runJump({ cb(t, rig) {
    const kw = rig.kw;
    if (kw.G.phase === PHASE.BRAKE) { maxShift = Math.max(maxShift, kw.settle.shift); k = kw.k; }
    vis.push([rig.p.mode, kilwaterFieldVisibility(rig.p.mode, rig.p.charge, t - rig.p.exitT, rig.p.ramp.tHalt)]);
  } });
  assert.ok(maxShift > 0, 'statek wysuwa się z klina');
  assert.ok(k > 300 && k < 360, `k = długość / 5,035 (${k})`);
  assert.ok(vis.some(([m, f]) => m === 'warp' && f === 0), 'w locie pole pasa wyłączone');
  assert.ok(vis.some(([m, f]) => m === 'charging' && f > 0 && f < 1), 'w ładowaniu gaśnie stopniowo');
  assert.equal(vis[vis.length - 1][1], 1, 'po skoku wraca');
});

test('off ≡ worker: te same fazy i uniformy z obiektu gry i z lustra migawki', () => {
  const snap = (rig) => {
    rig.kw._writeUniforms();
    return [rig.kw.G.phase, U.uWakeStrength.value, U.uChargeTension.value, U.uWakeShift.value, U.uSettle.value.y, U.uKickT.value,
      U.uGrowEnd.value, rig.kw.origin.x, rig.kw.origin.y].map((v) => Math.round(v * 1e6) / 1e6);
  };
  const a = [], b = [];
  runJump({ cb(t, rig) { a.push(snap(rig)); } });
  runJump({ mirror: true, cb(t, rig) { b.push(snap(rig)); } });
  assert.equal(a.length, b.length);
  for (let i = 0; i < a.length; i++) assert.deepEqual(b[i], a[i], `klatka ${i}`);
});

test('LOD z presetu: tylko 1 / 2 / 3 (bez zera — pułapka 46)', () => {
  const kw = new KilwaterGracza();
  assert.equal(kw.setLod(3), KILWATER_LOD.cheap);
  assert.equal(kw.setLod(2), KILWATER_LOD.auto);
  assert.equal(kw.setLod(undefined), KILWATER_LOD.auto);
  assert.equal(kw.setLod(1), KILWATER_LOD.full);
});

test('WarpPlayerFx.kilwater: w skoku gracza bez fali i błysku kopu, małej fali przed dziobem i smug gwiazd; dawny obraz — z nimi', async () => {
  const { WarpFrame } = await import('../src/3d/warp/frame.js');
  const run = (kw) => {
    const p = new WarpPlayerFx();
    p.kilwater = kw;
    const frame = new WarpFrame();
    const warp = { state: 'charging', charge: 0.8, chargeTime: 0.8, exitRamp: null };
    const seen = { kickWaves: 0, kickFlashes: 0, stars: 0, brakeWaves: 0, brakeFlashes: 0 };
    let t = 0;
    const step = (dt, after) => {
      t += dt;
      const g = gameRec(warp, 0, 0, 0);
      frame.reset();
      p.advance(t, dt, g, map, med);
      p.fill(t, g, frame, map, med);
      after();
    };
    step(1 / 60, () => {});
    warp.state = 'active';
    for (let i = 0; i < 30; i++) step(1 / 60, () => { seen.kickWaves += frame.waves.count; seen.kickFlashes += frame.flashes.count; if (frame.stars.stretch > 0.001) seen.stars++; });
    warp.state = 'idle';
    warp.exitRamp = createWarpExitRamp({ v0: 175000, hullLength: L, dirX: 1, dirY: 0, vEnd: 1800 });
    for (let i = 0; i < 180; i++) {
      warp.exitRamp.age += 1 / 60;
      step(1 / 60, () => { if (t - p.exitT >= p.ramp.tBrake) { seen.brakeWaves += frame.waves.count; seen.brakeFlashes += frame.flashes.count; } });
    }
    return seen;
  };
  const nowy = run(true);
  const stary = run(false);
  assert.equal(nowy.kickWaves, 0, 'kop bez fali gry');
  assert.equal(nowy.kickFlashes, 0, 'kop bez błysku gry (błysk daje tafla)');
  assert.equal(nowy.stars, 0, 'bez smug gwiazd skoku');
  assert.equal(nowy.brakeWaves, 0, 'hamowanie bez małej fali przed dziobem');
  assert.ok(nowy.brakeFlashes > 0, 'błysk i blask dziobu przy hamowaniu zostają');
  assert.ok(stary.kickWaves > 0 && stary.kickFlashes > 0 && stary.stars > 0 && stary.brakeWaves > 0, 'dawny obraz bez zmian');
});

test('kadr skoku jak w demie (nowy warp): waga rośnie w ładowaniu, trzyma przez skok, rampę i ślizg, gaśnie po nim; zoom 96 j. wzoru na szerokość', async () => {
  const { createKilwaterCamera, stepKilwaterCamera, kilwaterCameraFrame, KILWATER_CAMERA } = await import('../src/game/warpKilwaterCamera.js');
  const st = createKilwaterCamera();
  const warp = { state: 'idle', charge: 0, chargeTime: 0.8, dir: { x: 0, y: 1 }, kickSim: NaN, exitRamp: null, exitSlide: null };
  const dt = 1 / 120;
  let sim = 0;
  const step = () => { sim += dt; stepKilwaterCamera(st, warp, sim, dt, 0); };
  step();
  assert.equal(st.w, 0, 'bez skoku — kamera gry');
  warp.state = 'charging';
  const wCharge = [];
  for (let i = 0; i < 96; i++) { warp.charge = Math.min(0.8, warp.charge + dt); step(); wCharge.push(st.w); }
  assert.ok(wCharge[10] > 0 && wCharge[10] < 1, 'w ładowaniu narasta (nie skokiem)');
  assert.equal(wCharge[wCharge.length - 1], 1, 'od 60% ładowania pełny kadr dema');
  warp.state = 'active'; warp.kickSim = sim;
  let lagMax = -Infinity;
  for (let i = 0; i < 240; i++) { step(); lagMax = Math.max(lagMax, st.lag); assert.equal(st.w, 1); }
  assert.ok(lagMax > 2, `kop wyrzuca statek do przodu w kadrze (camLagAlong ${lagMax})`);
  assert.ok(Math.abs(st.dirY - 1) < 1e-9, 'kurs skoku');
  warp.state = 'idle';
  warp.exitRamp = createWarpExitRamp({ v0: 175000, hullLength: L, dirX: 0, dirY: 1, vEnd: 1800 });
  for (let i = 0; i < 240; i++) { warp.exitRamp.age += dt; step(); assert.equal(st.w, 1, 'rampa wyjścia — kadr dema'); }
  warp.exitRamp = null; warp.exitSlide = { active: true, speed: 1500 };
  for (let i = 0; i < 240; i++) { step(); assert.equal(st.w, 1, 'ślizg — kadr dema'); }
  warp.exitSlide.active = false;
  let t = 0;
  while (st.w > 0 && t < 10) { step(); t += dt; }
  assert.ok(t > 1 && t < 5, `powrót do kamery gry gładko (${t.toFixed(2)} s, osiadanie + ${KILWATER_CAMERA.rampOut} s)`);
  const fr = kilwaterCameraFrame(st, 1920, 1797);
  assert.ok(Math.abs(fr.zoom - 1920 / (96 * 1797 / KILWATER_CAMERA.shipLen)) < 1e-9, 'zoom = szerokość / (96 · k)');
  // klej strony: waga miesza człon log(zoom) i środek kadru; poza kamerą statku / w hipercruisie / podzielonym ekranie — 0
  const { readFileSync } = await import('node:fs');
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /stepKilwaterCamera\(_kwCam, warp, SimClock\.sim, gameDt, ship \? ship\.angle : 0\);/);
  assert.match(html, /if \(!\(w\.enabled && !w\.suspend && !hyperCam && !splitScreenMode && !View3D\.active\)\) \{ _kwCam\.u = 0; _kwCam\.w = 0;/);
  assert.match(html, /warpZoomLog \+= \(kwLog - warpZoomLog\) \* _kwCam\.w;/);
  assert.match(html, /rigX \+= \(followX \+ _kwFrame\.offX - rigX\) \* _kwCam\.w;/);
});

// ── Kilwater jednostek (etap B — przyloty i odloty NPC, floty; kilwaterJednostek.js) ─────────────────────────────────
import { KilwaterJednostek, UNIT_LOD, UNIT_WAKE } from '../src/3d/warp/kilwater/kilwaterJednostek.js';
import { createUnitWakeBatch, UNIT_STRIDE } from '../src/3d/warp/kilwater/kilwaterTSL.js';
import { planWarpArrivalAxis, planWarpDepartureAxis, arrivalAxisPose, departAxisPose, createWarpTraffic } from '../src/game/warpTraffic.js';
import { dressWarpArrival, dressWarpDeparture, warpArrivalFxState, warpDepartureFxState } from '../src/3d/warp/arrivals.js';
import { WarpFrame } from '../src/3d/warp/frame.js';
import { SnapshotPacker, createSnapshotFrame } from '../src/render/snapshotPack.js';
import { applyWarpBlock, createWarpBlock, createWarpMirror } from '../src/render/blocks/warpBlock.js';

const KW_OPTS = kilwaterOptsFromSearch('');

test('WGSL: partia tafli jednostek buduje się; tło z kopii celu próbką z poziomem (bez pochodnych w gałęzi)', () => {
  const B = createUnitWakeBatch(new THREE.Texture());
  B.geo.instanceCount = 2;
  const p = buildMesh(B.mesh);
  assert.match(p.fragment, /textureSampleLevel/);
  assert.doesNotMatch(p.fragment, /textureSample\(/);
  assert.match(p.vertex, /kilwaterUnitSlots/);
});

/** Przebieg jednostki w czasie osi t0…t1 (pozy z osi rejestru gry — okręt prowadzony przez rejestr). */
function runUnit(kind, fx, t0, t1, { dt = 1 / 60, vis = () => 1, cb } = {}) {
  const U8 = new KilwaterJednostek();
  U8.begin(7, kind, fx);
  const pose = { x: 0, y: 0, angle: fx.angle, vx: 0, vy: 0 };
  for (let t = t0; t <= t1; t += dt) {
    if (kind === 'arrival') arrivalAxisPose(fx, t, pose); else departAxisPose(fx, t, pose);
    pose.angle = fx.angle;
    if (U8.units.has(7)) U8.frame(7, t, pose, vis(t));
    U8.step(t, KW_OPTS, true);
    cb?.(t, U8.units.get(7) || null, U8);
  }
  return U8;
}

test('jednostka — przylot: klin od pojawienia się (ścieśniony, narasta), hamowanie z „Osiadaniem” (kotwica w ośrodku), potem znika', () => {
  const a = planWarpArrivalAxis({ x: 40000, y: 20000, angle: 0.3, hullLength: 1200, hullWidth: 500, appearTime: 10 });
  let before = false, rush = 0, squeezeMax = 0, settled = 0, shift = 0, maxBump = 0;
  const U8 = runUnit('arrival', a, a.tAppear - 0.5, a.tBrake + 3.5, {
    cb(t, u) {
      if (!u) return;
      if (t < a.tAppear && u.wakeOn) before = true;
      if (t > a.tAppear + 0.2 && t < a.tBrake) { rush = Math.max(rush, u.gk.wake); squeezeMax = Math.max(squeezeMax, u.gk.squeeze); }
      if (t > a.tBrake + 0.05 && t < a.tBrake + 2.5 && u.st.active) { settled++; shift = Math.max(shift, u.g.settleShift); maxBump = Math.max(maxBump, u.gk.settle.y); }
    }
  });
  assert.equal(before, false, 'przed pojawieniem się — bez tafli');
  assert.ok(rush > 0.95, `wlot: klin pełny (${rush})`);
  assert.ok(squeezeMax > 5 && squeezeMax <= UNIT_WAKE.squeeze + 1e-9, `wlot: klin ścieśniony w smugę (${squeezeMax})`);
  assert.ok(settled > 30, 'hamowanie: osiadanie trwa');
  assert.ok(shift > 0, 'osiadanie: klin zostaje w ośrodku — przesunięcie = droga okrętu od hamowania (ślizg z pędem)');
  assert.ok(maxBump > 0, 'osiadanie: wybrzuszenie');
  assert.equal(U8.units.size, 0, 'po osiadaniu jednostka znika');
  assert.equal(U8.list.length, 0);
});

test('jednostka — odlot: ładowanie (efekty 1 + 2 + 4, korytarz do wiru), kop (błysk Gemini, refrakcja do wewnątrz), klin rośnie, gaśnie po zniknięciu', () => {
  const d = planWarpDepartureAxis({ x: 60000, y: 40000, angle: 1.1, hullLength: 1500, hullWidth: 600, startTime: 10, drive: true });
  let charge = 0, kickNeg = false, flash = 0, wake = 0, vortexS = 1e5, gone = false;
  const U8 = runUnit('departure', d, d.t0 - 0.2, d.tEnd + 2, {
    cb(t, u) {
      if (!u) return;
      if (t > d.t0 && t < d.tDive) { charge = Math.max(charge, u.gk.charge); if (u.gk.kickT < 0) kickNeg = true; vortexS = Math.min(vortexS, u.gk.vortexS); }
      if (t >= d.tDive) { flash = Math.max(flash, u.gk.flash); wake = Math.max(wake, u.gk.wake); }
      if (u.gone) gone = true;
    }
  });
  assert.ok(charge > 0.9, `ładowanie (${charge})`);
  assert.ok(kickNeg, 'kop refrakcją do wewnątrz — czas do kopu ujemny w ładowaniu');
  assert.ok(vortexS > 0 && vortexS < 1e4, `korytarz kończy się w punkcie skoku osi (${vortexS})`);
  assert.ok(flash > 0.9 && wake > 0.5, `kop: błysk ${flash}, klin ${wake}`);
  assert.ok(gone, 'zniknięcie w punkcie skoku');
  assert.equal(U8.units.size, 0, 'po zaniku klina jednostka znika');
});

test('jednostka: mgła wojny i maskowanie — ukryta bez tafli, częściowo × widoczność; kamera bez tafli (podzielony ekran) — bez slotu', () => {
  const a = planWarpArrivalAxis({ x: 40000, y: 20000, angle: 0, hullLength: 1200, hullWidth: 500, appearTime: 10 });
  const tMid = (a.tAppear + a.tBrake) * 0.5;
  const at = (vis, on = true) => {
    const U8 = new KilwaterJednostek();
    U8.begin(1, 'arrival', a);
    const pose = { x: 0, y: 0, angle: 0, vx: 0, vy: 0 };
    for (let t = a.tAppear; t <= tMid; t += 1 / 60) { arrivalAxisPose(a, t, pose); pose.angle = 0; U8.frame(1, t, pose, vis); U8.step(t, KW_OPTS, on); }
    return U8.units.get(1);
  };
  const full = at(1), half = at(0.5), hid = at(0), off = at(1, false);
  assert.ok(full.wakeOn && full.gk.wake > 0.9);
  assert.ok(Math.abs(half.gk.wake - 0.5 * full.gk.wake) < 1e-9, 'częściowo — × widoczność');
  assert.equal(hid.wakeOn, false, 'ukryta — bez tafli');
  assert.equal(hid.gk.wake, 0);
  assert.equal(off.wakeOn, false, 'kilwater jednostek wyłączony (kamera bez tafli) — automat idzie, tafli nie ma');
});

test('jednostka: rekord skończony przed hamowaniem (okręt zniknął z gry) — bez śladu; oś czytana z żywego rekordu (warp-in piratów)', () => {
  const a = planWarpArrivalAxis({ x: 0, y: 0, angle: 0, hullLength: 1000, hullWidth: 400, appearTime: 5 });
  const U8 = new KilwaterJednostek();
  U8.begin(3, 'arrival', a);
  const pose = { x: 0, y: 0, angle: 0, vx: 0, vy: 0 };
  const t = a.tAppear + 0.1;
  arrivalAxisPose(a, t, pose);
  U8.frame(3, t, pose, 1);
  U8.step(t, KW_OPTS, true);
  // gra zmienia oś po WARP_BEGIN (setArrivalMovingBrake, wymiary przy attach) — jednostka widzi zmianę w klatce
  a.hullLength = 2000;
  U8.frame(3, t + 0.01, pose, 1);
  assert.equal(U8.units.get(3).L, 2000);
  U8.end(3);
  a.hullLength = 1;                       // slot lustra użyty ponownie — jednostka trzyma kopię
  U8.frame(3, t + 0.02, pose, 1);
  assert.equal(U8.units.get(3).L, 2000);
  U8.step(t + 0.02, KW_OPTS, true);
  assert.equal(U8.units.size, 0, 'koniec przed hamowaniem — jednostka znika od razu');
});

test('partia: LOD (pełny gradient najwyżej fullMax największym ≥ 40 px, < 4 px — bez slotu), culling poza kadrem, ≥ 2 instancje', () => {
  const U8 = new KilwaterJednostek();
  U8.attach(new THREE.Scene(), new THREE.Texture());
  U8.fullMax = 2;
  const pose = { x: 0, y: 0, angle: 0, vx: 0, vy: 0 };
  const add = (id, x, L) => {
    const a = planWarpArrivalAxis({ x, y: 0, angle: 0, hullLength: L, hullWidth: L * 0.4, appearTime: 0 });
    U8.begin(id, 'arrival', a);
    const t = (a.tAppear + a.tBrake) * 0.5;
    arrivalAxisPose(a, t, pose); pose.angle = 0;
    U8.frame(id, t, pose, 1);
    return t;
  };
  let t = 0;
  for (let i = 0; i < 5; i++) t = add(10 + i, i * 3000, 1500 + i * 100);   // duże w kadrze
  add(20, 6000, 60);                                                        // małe: 60 j. × zoom 0,05 = 3 px
  add(21, 900000, 1500);                                                    // poza kadrem
  for (const u of U8.list) u.g.lastT = NaN;
  U8.step(t, KW_OPTS, true);
  const n = U8.commit(6000, 0, 0.05, 40000, 20000, 1920);
  assert.equal(n, 5);
  assert.equal(U8.lodStats.full, 2, 'pełny gradient — fullMax największych');
  assert.equal(U8.lodStats.cheap, 3);
  assert.equal(U8.lodStats.skip, 1, `< ${UNIT_LOD.min} px — bez slotu`);
  assert.equal(U8.lodStats.cull, 1, 'poza kadrem — bez slotu');
  assert.equal(U8.batch.geo.instanceCount, 5);
  const A = U8.batch.slots.array;
  const lods = [];
  for (let j = 0; j < n; j++) lods.push(A[j * UNIT_STRIDE + 2].w);
  assert.deepEqual(lods, [0.5, 0.5, 1, 1, 1], 'sloty od największej');
  assert.ok(A[0 + 2].x > A[(n - 1) * UNIT_STRIDE + 2].x, 'największa pierwsza (k)');
  // jedna jednostka — 2 instancje (drugi slot pusty)
  U8.clear();
  add(30, 6000, 1500);
  U8.step(t, KW_OPTS, true);
  assert.equal(U8.commit(6000, 0, 0.05, 40000, 20000, 1920), 1);
  assert.equal(U8.batch.geo.instanceCount, 2);
  assert.equal(A[UNIT_STRIDE + 2].x, 0, 'pusty drugi slot');
});

test('arrivals.js: przy nowym warpie bez fal hamowania, kopu i punktu skoku oraz błysku kopu NPC (zastępuje je tafla); `?warp=stary` — z nimi', () => {
  const a = planWarpArrivalAxis({ x: 40000, y: 20000, angle: 0, hullLength: 1200, hullWidth: 500, appearTime: 10 });
  const d = planWarpDepartureAxis({ x: 60000, y: 40000, angle: 0, hullLength: 1200, hullWidth: 500, startTime: 10, drive: true });
  const count = (kw) => {
    const out = { waves: 0, kickFlash: 0, brakeFlash: 0 };
    const va = dressWarpArrival(a); va.kilwater = kw;
    const vd = dressWarpDeparture(d); vd.kilwater = kw;
    const F = new WarpFrame();
    const pose = { x: 0, y: 0, angle: 0, vx: 0, vy: 0 };
    for (let t = a.tBrake; t < a.tBrake + 1.2; t += 1 / 60) {
      F.reset(); arrivalAxisPose(a, t, pose); warpArrivalFxState(a, t, F, 0, 0, pose, va, null, false);
      out.waves += F.waves.count;
      for (let i = 0; i < F.flashes.count; i++) if (!F.flashes.items[i].raw) out.brakeFlash++;
    }
    for (let t = d.tDive; t < d.tGone + 1.0; t += 1 / 60) {
      F.reset(); departAxisPose(d, t, pose); warpDepartureFxState(d, t, F, 0, 0, t < d.tGone ? pose : null, vd, null, false);
      out.waves += F.waves.count;
      for (let i = 0; i < F.flashes.count; i++) if (Math.abs(F.flashes.items[i].size - d.hullLength * 0.55) < 1 && !F.flashes.items[i].raw) out.kickFlash++;
    }
    return out;
  };
  const kw = count(true), old = count(false);
  assert.equal(kw.waves, 0, 'nowy warp — bez fal gry');
  assert.equal(kw.kickFlash, 0, 'nowy warp — bez błysku kopu gry (błysk Gemini tafli)');
  assert.ok(kw.brakeFlash > 0, 'błysk i blask dziobu przy hamowaniu zostają');
  assert.ok(old.waves > 0 && old.kickFlash > 0, 'dawny warp — fale i błysk kopu');
});

test('off ≡ worker: jednostka z rekordu gry i z lustra migawki (blok warpa) — te same parametry tafli w każdej klatce', () => {
  const traffic = createWarpTraffic();
  const packer = new SnapshotPacker({ shared: false });
  packer.addBlock(createWarpBlock());
  const frame = createSnapshotFrame();
  const mirror = createWarpMirror();
  const nurt = { dt: 0, camFollow: true, lensAllowed: true };
  const rec = traffic.planArrival({ x: 30000, y: -5000, angle: 0.7, hullLength: 1400, hullWidth: 560, delay: 0.3, pirate: true });
  const npc = { x: 0, y: 0, angle: 0.7, vx: 0, vy: 0 };
  const dep = traffic.depart({ x: 9000, y: 9000, angle: -0.4, vx: 0, vy: 0, hullLength: 900 }, { drive: true });
  const G = new KilwaterJednostek(), M = new KilwaterJednostek();
  const pose = { x: 0, y: 0, angle: 0, vx: 0, vy: 0 };
  let began = false, compared = 0;
  const KEYS = ['wake', 'squeeze', 'over', 'charge', 'chargeP', 'flash', 'shockA', 'shockR', 'kickT', 'vortexS', 'growEnd', 'growSoft', 'wakeShift', 'wakeDetail', 'pirate', 'wakePhase'];
  for (let i = 0; i < 60 * 9; i++) {
    const dt = 1 / 60;
    traffic.step(dt);
    nurt.dt = dt;
    frame.warpTraffic = traffic; frame.warpNurt = nurt;
    packer.begin(frame);
    applyWarpBlock(packer.view.blocks.warp, packer.dict, mirror);
    packer.finish(frame);
    const t = traffic.time;
    if (!began) {
      G.begin(rec.id, 'arrival', rec.fx); M.begin(rec.id, 'arrival', mirror.recordAt(rec.id).fx);
      G.begin(dep.id, 'departure', dep.fx); M.begin(dep.id, 'departure', mirror.recordAt(dep.id).fx);
      began = true;
    }
    for (const [id, fx, kind] of [[rec.id, rec.fx, 'arrival'], [dep.id, dep.fx, 'departure']]) {
      if (kind === 'arrival') arrivalAxisPose(fx, t, pose); else departAxisPose(fx, t, pose);
      pose.angle = fx.angle;
      G.frame(id, t, pose, 1); M.frame(id, t, pose, 1);
    }
    G.step(t, KW_OPTS, true); M.step(t, KW_OPTS, true);
    assert.equal(G.units.size, M.units.size);
    for (const u of G.list) {
      const m = M.units.get(u.id);
      for (const k of KEYS) assert.ok(Object.is(u.gk[k], m.gk[k]), `t ${t.toFixed(3)} ${u.kind} ${k}: ${u.gk[k]} ≠ ${m.gk[k]}`);
      assert.equal(u.wakeOn, m.wakeOn);
      compared++;
    }
  }
  assert.ok(compared > 300, `porównane klatki jednostek (${compared})`);
  void npc;
});
