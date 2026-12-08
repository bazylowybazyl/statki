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
