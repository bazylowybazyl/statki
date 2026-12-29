// Demo „Tunel wg obrazów” (dema/warp-tunel-obraz/): czyste funkcje osi, okna i faz, automat skoku na funkcjach gry,
// graf TSL budowany w Node (bez GPU).
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import {
  TUNEL_OS, ZAKRETY, osG, osG1, osG2, osOffset, osOffsetW, bendModes, shipImagePose, visibleSpeed, bodyFrameGate,
  windowOpenFromFactor, bodyWindow, windowSpan, mouthFront, closeFront, tearFront, smoother01, TUNEL_FAZY
} from '../dema/warp-tunel-obraz/tunelOs.js';
import { SkokAtlasa, FAZA, SKOK, budujTrase, KURSY, czasPlanetyWKadrze, bokKursu, ATLAS_HULL_LENGTH } from '../dema/warp-tunel-obraz/skok.js';
import { warpFlybyFactor, WARP_FLYBY_DEFAULTS, WARP_SLOW_FLOOR, WARP_EXIT_MOMENTUM, warpArrivalSpeed } from '../src/game/warpDrive.js';
import { WARP_DRIVE } from '../src/data/driveModes.js';
import { playerFlightSpec } from '../src/data/shipFlightSpecs.js';

const MODES = [ZAKRETY.PLYNIE, ZAKRETY.PROSTO];
const AMP = TUNEL_OS.bendAmp;

test('oś: g, g′, g″ spójne (różnice skończone), |g| ≤ 1', () => {
  const h = 1;
  for (let s = -90000; s <= 90000; s += 977) {
    const g = osG(s);
    assert.ok(Math.abs(g) <= 1 + 1e-9);
    const d1 = (osG(s + h) - osG(s - h)) / (2 * h);
    const d2 = (osG1(s + h) - osG1(s - h)) / (2 * h);
    assert.ok(Math.abs(d1 - osG1(s)) < 1e-7, `g′ w ${s}`);
    assert.ok(Math.abs(d2 - osG2(s)) < 1e-9, `g″ w ${s}`);
  }
});

test('oś ciągła i gładka w obu trybach (a, a′, a″ bez skoków — także na brzegach strefy prostej przy statku)', () => {
  const o = { a: 0, da: 0, dda: 0 };
  const p = { a: 0, da: 0, dda: 0 };
  const m = { a: 0, da: 0, dda: 0 };
  const h = 0.5;
  for (const mode of MODES) {
    for (const phase of [0, 12345.6, 81234.5]) {
      const marks = [-TUNEL_OS.straightFar, -TUNEL_OS.straightNear, 0, TUNEL_OS.straightNear, TUNEL_OS.straightFar];
      const us = [];
      for (let u = -40000; u <= 40000; u += 613) us.push(u);
      for (const mk of marks) us.push(mk - 0.3, mk, mk + 0.3);
      for (const u of us) {
        osOffset(u, phase, AMP, mode, TUNEL_OS, o);
        osOffset(u + h, phase, AMP, mode, TUNEL_OS, p);
        osOffset(u - h, phase, AMP, mode, TUNEL_OS, m);
        // ciągłość: krok 0,5 j. zmienia a o mniej niż nachylenie × krok (z zapasem)
        assert.ok(Math.abs(p.a - o.a) < 0.5 * (Math.abs(o.da) + 1e-3) * 1.5 + 1e-6, `a ciągłe (tryb ${mode}, u ${u})`);
        // gładkość: pochodne zgodne z różnicami skończonymi
        assert.ok(Math.abs((p.a - m.a) / (2 * h) - o.da) < 2e-4, `a′ (tryb ${mode}, u ${u})`);
        assert.ok(Math.abs((p.da - m.da) / (2 * h) - o.dda) < 2e-7, `a″ (tryb ${mode}, u ${u})`);
        // szeroko i powoli: nachylenie ≤ ~35°, krzywizna ograniczona
        assert.ok(Math.abs(o.da) < 0.75, `nachylenie ${o.da}`);
      }
    }
  }
});

test('tryby zakrętów: PŁYNIE — oś przez statek; PROSTO — prosty odcinek przy statku, pełne zakręty dalej; PROSTY — zero', () => {
  const o = { a: 0, da: 0, dda: 0 };
  for (const phase of [0, 5000, 33333]) {
    osOffset(0, phase, AMP, ZAKRETY.PLYNIE, TUNEL_OS, o);
    assert.equal(o.a, 0);
    osOffset(0, phase, AMP, ZAKRETY.PROSTO, TUNEL_OS, o);
    assert.equal(o.a, 0); assert.equal(o.da, 0); assert.equal(o.dda, 0);
    osOffset(TUNEL_OS.straightNear * 0.9, phase, AMP, ZAKRETY.PROSTO, TUNEL_OS, o);
    assert.equal(o.a, 0, 'prosto do straightNear');
    const u = TUNEL_OS.straightFar + 2000;
    osOffset(u, phase, AMP, ZAKRETY.PROSTO, TUNEL_OS, o);
    assert.ok(Math.abs(o.a - AMP * osG(u + phase)) < 1e-9, 'pełne zakręty od straightFar');
    osOffset(u, phase, AMP, ZAKRETY.PROSTY, TUNEL_OS, o);
    assert.deepEqual([o.a, o.da, o.dda], [0, 0, 0]);
  }
  const pose = { yaw: 0, bank: 0, lat: 0 };
  shipImagePose(20000, AMP, ZAKRETY.PROSTO, 15000, TUNEL_OS, pose);
  assert.deepEqual([pose.yaw, pose.bank], [0, 0], 'statek prosto');
  shipImagePose(20000, AMP, ZAKRETY.PLYNIE, 15000, TUNEL_OS, pose);
  assert.ok(Math.abs(pose.yaw) > 0.01, 'obraz modelu odchyla się z osią');
  assert.ok(Math.abs(pose.bank) <= TUNEL_OS.bankMax + 1e-12);
});

test('przechył w zakręt: skręt w lewo (a″ > 0) → przechył ujemny (lewa burta w dół), w prawo — dodatni', () => {
  const o = { a: 0, da: 0, dda: 0 };
  const pose = { yaw: 0, bank: 0, lat: 0 };
  let left = 0;
  let right = 0;
  for (let ph = 0; ph < 120000; ph += 1500) {
    osOffset(0, ph, AMP, ZAKRETY.PLYNIE, TUNEL_OS, o);
    shipImagePose(ph, AMP, ZAKRETY.PLYNIE, 15000, TUNEL_OS, pose);
    if (o.dda > 1e-6) { assert.ok(pose.bank < 0); left++; }
    if (o.dda < -1e-6) { assert.ok(pose.bank > 0); right++; }
  }
  assert.ok(left > 5 && right > 5);
});

test('wychylenie zero przy kopie, przed wyjściem i w oknie (tryby zakrętów i poza obrazu modelu); dalej tunel się wije', () => {
  const pose = { yaw: 0, bank: 0, lat: 0 };
  const bm = { amp: 0, wP: 0, wS: 0, near: 0, far: 0 };
  const o = { a: 0, da: 0, dda: 0 };
  const yawAt = (kickAge, exitIn, open, phase) => {
    bendModes(ZAKRETY.PLYNIE, kickAge, exitIn, open, TUNEL_OS, bm, 9000);
    return shipImagePose(phase, bm.amp, ZAKRETY.PLYNIE, 15000, TUNEL_OS, pose, bm.wP).yaw;
  };
  bendModes(ZAKRETY.PLYNIE, NaN, Infinity, 0, TUNEL_OS, bm);
  assert.equal(bm.amp, 0, 'przed kopem');
  bendModes(ZAKRETY.PLYNIE, 0, Infinity, 0, TUNEL_OS, bm);
  assert.equal(bm.amp, 0, 'w chwili kopu');
  bendModes(ZAKRETY.PLYNIE, TUNEL_OS.rampDelay, Infinity, 0, TUNEL_OS, bm);
  assert.equal(bm.amp, 0, 'opóźnienie po kopie');
  bendModes(ZAKRETY.PLYNIE, 10, Infinity, 0, TUNEL_OS, bm);
  assert.deepEqual([bm.amp, bm.wP, bm.wS], [AMP, 1, 0], 'w locie: statek płynie zakrętami');
  for (const ph of [0, 7000, 21000, 55000]) {
    assert.equal(yawAt(0, Infinity, 0, ph), 0, 'kop');
    for (const [exitIn, open, what] of [[0, 0, 'początek wyjścia'], [5, 1, 'pełne okno'], [0, 1, 'okno i wyjście']]) {
      assert.equal(yawAt(10, exitIn, open, ph), 0, what);
      // przy statku oś prosta (przez statek), dalej — zakręty z pełną amplitudą
      osOffsetW(0, ph, bm.amp, bm.wP, bm.wS, TUNEL_OS, o, bm.near, bm.far);
      assert.ok(Math.abs(o.a) + Math.abs(o.da) + Math.abs(o.dda) === 0, `${what}: oś przez statek, prosto`);
      const uFar = bm.far + 2000;
      osOffsetW(uFar, ph, bm.amp, bm.wP, bm.wS, TUNEL_OS, o, bm.near, bm.far);
      assert.ok(Math.abs(o.a - AMP * osG(uFar + ph)) < 1e-9, `${what}: dalej tunel się wije`);
    }
  }
  // w oknie strefa prosta rośnie do podanej (prosty odcinek na całe okno)
  bendModes(ZAKRETY.PLYNIE, 10, Infinity, 1, TUNEL_OS, bm, 9000);
  assert.equal(bm.near, 9000);
  bendModes(ZAKRETY.PLYNIE, 10, Infinity, 0, TUNEL_OS, bm, 9000);
  assert.equal(bm.near, TUNEL_OS.exitNear, 'płynie: prosto tylko przy statku');
  bendModes(ZAKRETY.PROSTO, 10, Infinity, 0, TUNEL_OS, bm, 9000);
  assert.equal(bm.near, TUNEL_OS.straightNear);
  // tryby PROSTO i PROSTY
  bendModes(ZAKRETY.PROSTO, 10, Infinity, 0, TUNEL_OS, bm);
  assert.deepEqual([bm.wP, bm.wS], [0, 1]);
  bendModes(ZAKRETY.PROSTY, 10, Infinity, 0, TUNEL_OS, bm);
  assert.equal(bm.amp, 0);
  // osOffset = osOffsetW z wagami trybu
  for (const u of [-20000, -900, 0, 3000, 25000]) {
    const a1 = osOffset(u, 1234, AMP, ZAKRETY.PROSTO, TUNEL_OS, { a: 0, da: 0, dda: 0 });
    const a2 = osOffsetW(u, 1234, AMP, 0, 1, TUNEL_OS, { a: 0, da: 0, dda: 0 });
    assert.deepEqual(a1, a2);
  }
  // narasta i przechodzi gładko (bez skoków amplitudy i wag)
  let prevA = 0;
  let prevW = 1;
  for (let t = 0; t < 6; t += 0.02) {
    bendModes(ZAKRETY.PLYNIE, t, Math.max(0, 4 - t), 0, TUNEL_OS, bm);
    assert.ok(bm.amp >= prevA - 1e-9 && bm.amp - prevA < 0.03 * AMP);
    assert.ok(Math.abs(bm.wP - prevW) < 0.03);
    prevA = bm.amp; prevW = bm.wP;
  }
});

test('okno z funkcji zwolnienia gry: otwarcie = smootherstep((1 − warpFlybyFactor) / depth) × bramka kadru', () => {
  const route = budujTrase('prawo', 'planeta');
  const body = route.fly;
  const view = { cosT: Math.cos(40 * Math.PI / 180), halfW: 6800, halfH: 3830 };
  const w = {};
  for (const along of [-200000, -60000, -20000, -5000, 0, 5000, 30000, 150000]) {
    const x = body.x - route.dirX * along;
    const y = body.y - route.dirY * along - (body.y - route.y0);   // statek na kursie trasy
    const f = warpFlybyFactor(x, y, route.dirX, route.dirY, [body], 1, WARP_FLYBY_DEFAULTS);
    bodyWindow(body, x, y, route.dirX, route.dirY, view, WARP_FLYBY_DEFAULTS, w);
    assert.equal(w.factor, f, 'ta sama funkcja zwolnienia co gra');
    assert.ok(Math.abs(w.open - windowOpenFromFactor(f, w.gate)) < 1e-12);
  }
  // przy największym zbliżeniu (tarcza w kadrze) — pełne okno; daleko — zamknięte
  bodyWindow(body, body.x, route.y0, route.dirX, route.dirY, view, WARP_FLYBY_DEFAULTS, w);
  assert.ok(w.gate === 1 && w.open > 0.99, `okno przy planecie ${w.open}`);
  bodyWindow(body, body.x - 400000, route.y0, route.dirX, route.dirY, view, WARP_FLYBY_DEFAULTS, w);
  assert.equal(w.open, 0);
  // zwolnienie już trwa, ale tarcza daleko poza kadrem — okno zamknięte (tylko „w kadrze albo tuż obok”)
  bodyWindow(body, body.x - 45000, route.y0, route.dirX, route.dirY, view, WARP_FLYBY_DEFAULTS, w);
  assert.ok(w.factor < 0.6, `zwolnienie ${w.factor}`);
  assert.equal(w.gate, 0);
  assert.equal(w.open, 0);
  // wzdłuż tunelu: okno wokół ciała, poza nim pełna ściana
  assert.equal(windowSpan(0, 1, 0, 1000, 500), 1);
  assert.equal(windowSpan(5000, 1, 0, 1000, 500), 0);
  assert.equal(windowSpan(0, 0, 0, 1000, 500), 0);
  assert.equal(bodyFrameGate(0, 0, 10, 1, 100, 100, 50), 1);
  assert.equal(bodyFrameGate(1000, 0, 10, 1, 100, 100, 50), 0);
});

test('prędkość widoczna: rośnie z prędkością, mniejsza od prawdziwej, w oknie prawdziwa', () => {
  let prev = 0;
  for (let v = 0; v <= 500000; v += 5000) {
    const vv = visibleSpeed(v, 0);
    assert.ok(vv >= prev && vv <= v + 1e-9);
    prev = vv;
  }
  assert.equal(visibleSpeed(120000, 1), 120000);
  assert.ok(visibleSpeed(250000, 0) < 90000, 'skok 250 tys. j/s na ekranie wolniej');
});

test('fronty faz: wlot dochodzi do dziobu, zamknięcie i rozdarcie biegną od dziobu do tyłu kadru', () => {
  const frameLen = 20000;
  const L = ATLAS_HULL_LENGTH;
  let prev = Infinity;
  for (let c = 0; c <= 1.0001; c += 0.05) { const u = mouthFront(c, frameLen, L); assert.ok(u <= prev + 1e-9); prev = u; }
  assert.ok(Math.abs(mouthFront(1, frameLen, L) - L * (0.5 + TUNEL_FAZY.mouthBow)) < 1e-9);
  assert.ok(mouthFront(0, frameLen, L) >= 0.6 * frameLen);
  assert.ok(Math.abs(closeFront(0, frameLen, L) - mouthFront(1, frameLen, L)) < 1e-9, 'front zamknięcia startuje z wlotu');
  assert.ok(closeFront(TUNEL_FAZY.closeTime, frameLen, L) <= -0.5 * frameLen, 'po closeTime front za tyłem kadru');
  prev = Infinity;
  for (let t = 0; t < 1; t += 0.02) { const u = closeFront(t, frameLen, L); assert.ok(u <= prev + 1e-9); prev = u; }
  assert.equal(tearFront(0, frameLen, L), L * 0.5, 'rozdarcie od dziobu');
  assert.ok(tearFront(TUNEL_FAZY.tearTime, frameLen, L) <= -0.5 * frameLen);
});

test('automat skoku na funkcjach gry: ładowanie, kop, zwolnienie przy planecie z podłogą, wyjście z pędem, ślizg', () => {
  const s = new SkokAtlasa({ driveId: 'warp_mk2' });
  s.setRoute(budujTrase('prawo', 'planeta'));
  const spec = playerFlightSpec('atlas');
  assert.equal(s.speed, spec.maxSpeed);
  s.jump();
  let kickT = NaN;
  let minV = Infinity;
  let maxV = 0;
  let exitV = NaN;
  let tearSeen = false;
  for (let i = 0; i < 60 * 40 && s.faza !== FAZA.AFTER; i++) {
    const faza0 = s.faza;
    s.step(SKOK.dt);
    if (faza0 === FAZA.CHARGE && s.faza === FAZA.FLIGHT) kickT = s.t;
    if (faza0 === FAZA.FLIGHT && s.faza === FAZA.EXIT) exitV = s.ramp.v0;
    if (s.faza === FAZA.FLIGHT && s.t - kickT > 1.5) { minV = Math.min(minV, s.speed); maxV = Math.max(maxV, s.speed); }
    if (s.t >= s.tBrake) tearSeen = true;
  }
  assert.ok(Math.abs(kickT - WARP_DRIVE.chargeTime) < 2 * SKOK.dt, `kop po ładowaniu ${kickT}`);
  assert.ok(minV >= WARP_SLOW_FLOOR * s.cruise * 0.98, `podłoga zwolnienia ${minV} / ${s.cruise}`);
  assert.ok(minV < 0.25 * s.cruise, 'przy planecie statek zwalnia');
  assert.ok(maxV > 0.95 * s.cruise);
  assert.ok(exitV > 0 && tearSeen);
  assert.equal(s.faza, FAZA.AFTER);
  assert.ok(Math.abs(s.speed - spec.maxSpeed) < 1e-6, 'po ślizgu prędkość bojowa');
  assert.equal(s.vEnd, Math.min(exitV, WARP_EXIT_MOMENTUM.k * spec.maxSpeed), 'wyjście z pędem jak gracz');
  assert.ok(s.tBrake - s.tExit > 0.9 && s.tBrake - s.tExit < 1.4, 'zdarzenie przylotu = początek hamowania rampy');
  assert.ok(warpArrivalSpeed(ATLAS_HULL_LENGTH) > 10000);
  // koniec ślizgu w punkcie trasy (automat wyjścia z drogi rampy i ślizgu, jak gra)
  assert.ok(Math.abs(s.distLeft) < 1200, `koniec trasy ${s.distLeft}`);
});

test('niezależność od kierunku kursu: ten sam przebieg skoku i okna w osiach kursu dla każdego kierunku', () => {
  const series = {};
  for (const kurs of Object.keys(KURSY)) {
    const route = budujTrase(kurs, 'planeta');
    // mijana planeta w tym samym miejscu względem kursu
    const ox = route.fly.x - route.x0;
    const oy = route.fly.y - route.y0;
    const along = ox * route.dirX + oy * route.dirY;
    const lat = Math.abs(oy * route.dirX - ox * route.dirY);
    const s = new SkokAtlasa({ driveId: 'warp_mk2' });
    s.setRoute(route);
    s.jump();
    const v = [];
    const f = [];
    for (let i = 0; i < 60 * 14; i++) { s.step(SKOK.dt); if (i % 30 === 0) { v.push(s.speed); f.push(s.flybyFactor); } }
    series[kurs] = { along, lat, v, f, cruise: s.cruise };
  }
  const ref = series.prawo;
  for (const [kurs, sr] of Object.entries(series)) {
    assert.ok(Math.abs(sr.along - ref.along) < 1e-6 && Math.abs(sr.lat - ref.lat) < 1e-6, kurs);
    assert.ok(Math.abs(sr.cruise - ref.cruise) < 1e-6 * ref.cruise, `${kurs}: prędkość przelotowa`);
    for (let i = 0; i < ref.v.length; i++) {
      assert.ok(Math.abs(sr.v[i] - ref.v[i]) <= 1e-6 * Math.max(1, ref.v[i]), `${kurs}: prędkość ${i}`);
      assert.ok(Math.abs(sr.f[i] - ref.f[i]) < 1e-9, `${kurs}: zwolnienie ${i}`);
    }
  }
  // bok mijanej planety: w stronę dołu ekranu (y > 0), kurs pionowy — w prawo
  for (const k of Object.values(KURSY)) {
    const b = bokKursu(k.x, k.y);
    assert.ok(Math.abs(b.x * k.x + b.y * k.y) < 1e-12);
    assert.ok(b.y > 0 || (Math.abs(b.y) < 1e-12 && b.x > 0));
  }
});

test('czas planety w kadrze: szybszy napęd — krócej, głębsze zwolnienie — dłużej (stałe gry bez zmian)', () => {
  const route = budujTrase('prawo', 'planeta');
  const zoom = 0.222 * 1080 / 1700;
  const t = (driveId, flyby = WARP_FLYBY_DEFAULTS, floor = WARP_SLOW_FLOOR) =>
    czasPlanetyWKadrze(route, { driveId, w: 1920, h: 1080, zoom, flyby, floor }).inFrame;
  const t1 = t('warp_mk1');
  const t2 = t('warp_mk2');
  const t3 = t('warp_mk3');
  assert.ok(t1 > t2 && t2 > t3 && t3 > 0.3, `${t1} ${t2} ${t3}`);
  const deep = t('warp_mk2', { ...WARP_FLYBY_DEFAULTS, depth: 0.95 }, 0.05);
  assert.ok(deep > t2 * 1.8, `głębsze ${deep} vs ${t2}`);
  assert.equal(WARP_FLYBY_DEFAULTS.depth, 0.85);
  assert.equal(WARP_SLOW_FLOOR, 0.15);
});

// --- graf TSL w Node ---
function mainOf(src) {
  const at = src.indexOf('fn main(');
  return at >= 0 ? src.slice(at) : src;
}
function useBeforeAssign(src) {
  const main = mainOf(src);
  const body = main.includes('// code') ? main.slice(main.indexOf('// code')) : main;
  const assigned = new Set();
  const bad = [];
  for (const line of body.split('\n')) {
    const lhs = line.match(/^\s*(nodeVar\d+) = /);
    const rhs = lhs ? line.slice(line.indexOf('=') + 1) : line;
    for (const m of rhs.matchAll(/\bnodeVar\d+\b/g)) if (!assigned.has(m[0])) bad.push(`${m[0]}: ${line.trim().slice(0, 90)}`);
    if (lhs) assigned.add(lhs[1]);
  }
  return bad;
}

test('obraz: graf TSL koryta, zasłony, łuków i błysku buduje się w Node (WGSL), bez pow, zmienne przypisane przed użyciem', async () => {
  const T = await import('../dema/warp-tunel-obraz/tunelTSL.js');
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const renderer = new THREE.WebGPURenderer({ canvas });
  renderer.hasFeature = () => false;
  const u = T.createTunelUniforms();
  const arcs = T.createArcData();
  const veilU = uniform(new THREE.Vector4(30000, 30000, -700, 0.84));
  const meshes = [
    new THREE.Mesh(T.createTroughGeometry(), T.createTroughMaterial(u)),
    new THREE.Mesh(T.createVeilGeometry(), T.createVeilMaterial(u, veilU)),
    new THREE.Mesh(T.createArcGeometry(), T.createArcMaterial(u, arcs)),
    new THREE.Mesh(T.createFlashGeometry(), T.createFlashMaterial(u))
  ];
  for (const mesh of meshes) {
    const b = renderer.backend.createNodeBuilder(mesh, renderer);
    b.material = mesh.material;
    b.scene = new THREE.Scene();
    b.camera = new THREE.OrthographicCamera();
    b.context.material = mesh.material;
    b.build();
    assert.ok(b.vertexShader.length > 100 && b.fragmentShader.length > 100, mesh.material.name);
    assert.doesNotMatch(b.fragmentShader, /\bpow\(/, `${mesh.material.name}: bez pow`);
    assert.doesNotMatch(b.vertexShader, /\bpow\(/, `${mesh.material.name}: bez pow (wierzchołki)`);
    assert.deepEqual(useBeforeAssign(b.vertexShader), [], `${mesh.material.name}: wierzchołki`);
    assert.deepEqual(useBeforeAssign(b.fragmentShader), [], `${mesh.material.name}: fragmenty`);
    // jeden bufor wierzchołków (pozycja z parametrami), bez odbicia w macierzy
    assert.deepEqual(Object.keys(mesh.geometry.attributes), ['position']);
  }
  // koryto: dwie połowy z szwem na osi (rozdarcie rozsuwa połowy)
  const pos = meshes[0].geometry.attributes.position.array;
  let left = 0; let right = 0;
  for (let i = 2; i < pos.length; i += 3) { if (pos[i] > 0) left++; else right++; }
  assert.equal(left, right);
});
