// Wyrzut ziemi spod kadłuba (`src/3d/osrodek/wyrzut*.js`): grafy bez karty, pula, łączenie strumienia zdarzeń, brak alokacji, spoczynek.
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { KLEBOW, MIEJSC, RODZAJ, WyrzutGruntu, ZD_F, barwyGruntu } from '../src/3d/osrodek/wyrzut.js';
import { KLAB_F, MIEJSCE_F } from '../src/3d/osrodek/wyrzutSiatki.js';
import { ZD_F as ZD_RDZENIA } from '../src/okrety-szkielet/osrodek/osrodek.js';
import { PROFIL_LUNY } from '../src/game/planeta21/profileRegolitu.js';
import { PROFIL_MARSA } from '../src/game/planeta21/profilMarsa.js';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';

const R = 5675000;
const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
const renderer = new THREE.WebGPURenderer({ canvas });
renderer.hasFeature = () => false;
const oko = new THREE.PerspectiveCamera(50, 1.6, 1, 1e6), slonce = new THREE.Vector3(0.6, 0.3, 0.2).normalize();
oko.position.set(R + 900, -1500, 0); oko.up.set(1, 0, 0); oko.lookAt(R + 60, 0, 0); oko.updateMatrixWorld();
const teren = { position: new THREE.Vector3(R + 300, 0, 0), quaternion: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0)) };
function rdzen() {
  const wpisy = [], scene = new THREE.Scene();
  return { wpisy, renderer, scene, composerTarget: { samples: 4 }, warmup: { add: w => wpisy.push(w) } };
}
const utworz = (profil = null, core = rdzen()) => ({ core, w: new WyrzutGruntu(core, { x: 0, y: 0, R, g: 9.8 }, profil) });
/** Zdarzenie rdzenia na gruncie przy osi x planety; `t` — udział prędkości wzdłuż gruntu (kierunek y). */
const zd = (y, z, { t = 0, v = 600, r = 100, obj = 40000, rodzaj = 0, ziarno = 0.4 } = {}) => Float32Array.from([R, y, z, 1, 0, 0, 0, t, 0, v, r, obj, rodzaj, ziarno]);
function wgsl(o, scene) {
  const b = renderer.backend.createNodeBuilder(o, renderer);
  b.material = b.context.material = o.material; b.scene = scene; b.camera = oko; b.build();
  return { v: b.vertexShader, f: b.fragmentShader };
}

test('grafy budują się raz na Core3D, bez NaN, i są w rozgrzewce', () => {
  const { core, w } = utworz(), drugi = utworz(PROFIL_LUNY, core).w;
  assert.equal(core.wpisy.length, 1, 'druga planeta korzysta z tych samych siatek');
  assert.equal(drugi.Z, w.Z);
  assert.deepEqual(core.wpisy[0].objects(), w.Z.siatki);
  assert.equal(core.scene.children.length, w.Z.siatki.length);
  for (const s of w.Z.siatki) {
    const { v, f } = wgsl(s, core.scene);
    assert.ok(v.length > 1000 && f.length > 1000);
    assert.ok(!/NaN|undefined/.test(v + f), s.name);
    assert.equal(s.visible, false);
    assert.ok(Object.keys(s.geometry.attributes).length <= 8);
  }
});

test('układ zdarzenia jest ten sam co w rdzeniu, a woda należy do pluska', () => {
  assert.equal(ZD_F, ZD_RDZENIA);
  const { w } = utworz();
  w.zdarzenie(zd(0, 0, { rodzaj: RODZAJ.WODA }), 0, 1);
  assert.equal(w.czynne, 0);
  w.zdarzenie(Float32Array.from([...new Float32Array(ZD_F), ...zd(0, 0)]), ZD_F, 1);
  assert.equal(w.czynne, 1, 'indeks początku zdarzenia');
  assert.ok(w.lista.some(m => m.zyje && m.x === R));
});

test('strumień zdarzeń w jednym miejscu przedłuża je, bez nowych miejsc', () => {
  const { w } = utworz();
  for (let i = 0; i < 40; i++) { w.zdarzenie(zd(10 * Math.sin(i), 8 * Math.cos(2 * i), { v: 500 - 4 * i }), 0, 1 + i / 20); w.klatka(1 + i / 20, teren, oko, slonce, 900); }
  assert.equal(w.stat.dodane, 1); assert.equal(w.stat.scalone, 39);
  const m = w.lista.find(m => m.zyje);
  assert.ok(m.tOst > 2.9 && m.r < 140);
  // karta dostaje czas sypania, który rósł razem ze strumieniem
  assert.ok(w.Z.dane[12] > 1.95 && w.Z.dane[12] < 3.5);
});

test('bruzda: kadłub jedzie 5 s, pula wystarcza, odcinki zachodzą na siebie, burty sypią na zewnątrz', () => {
  const { w } = utworz();
  for (let k = 0; k < 300; k++) {
    const t = 1 + k / 60;
    if (k % 3 === 0) for (let q = 0; q < 3; q++) w.zdarzenie(zd(150 * (t - 1) - q * 500, q === 1 ? 90 : -90, { t: 0.95, v: 150, r: 85 }), 0, t);
    w.klatka(t, teren, oko, slonce, 900);
    assert.ok(w.czynne <= MIEJSC && w.stat.kleby <= KLEBOW);
  }
  const L = w.lista.filter(m => m.zyje && m.bruzda > 0.9);
  assert.ok(L.length > 12 && L.length < MIEJSC, 'miejsc ' + L.length);
  // Burta lewa sypie w lewo, prawa w prawo.
  const bok = znak => L.filter(m => Math.sign(m.z) === znak && Math.abs(m.wb) > 0.2);
  assert.ok(bok(1).every(m => m.wb * m.bz > 0) && bok(-1).every(m => m.wb * m.bz < 0));
  // Odcinki zachodzą na siebie: w przejechanej bruździe nie ma dziury.
  const y = L.filter(m => m.z < 0 && m.y > -20).sort((a, b) => a.y - b.y);
  for (let i = 1; i < y.length; i++) assert.ok(y[i].y - y[i].l < y[i - 1].y + y[i - 1].l + 30, `dziura ${y[i].y - y[i - 1].y} przy odcinkach ${y[i].l} i ${y[i - 1].l}`);
});

test('pełna pula oddaje najsłabsze miejsce, a słabe zdarzenie nie podtrzymuje wysokiej ściany', () => {
  const { w } = utworz();
  for (let i = 0; i < MIEJSC + 12; i++) w.zdarzenie(zd(i * 900, 0, { r: 40 + i * 4 }), 0, 1);
  assert.equal(w.czynne, MIEJSC);
  assert.ok(Math.max(...w.lista.map(m => m.r)) > 40 + (MIEJSC + 10) * 4 - 1);
  const b = utworz().w;
  b.zdarzenie(zd(0, 0, { v: 900 }), 0, 1); b.zdarzenie(zd(0, 0, { v: 60 }), 0, 1.3);
  assert.equal(b.stat.dodane, 2);
  // ledwie toczący się kadłub nie robi nic
  b.zdarzenie(zd(500, 0, { v: 9 }), 0, 1.3);
  assert.equal(b.stat.dodane, 2);
});

test('położenie w osiach terenu, kłęby od najdalszego, żaden pod gruntem', () => {
  const { w } = utworz();
  for (let i = 0; i < 12; i++) w.zdarzenie(zd(i * 160, 40, { t: 0.9, v: 250 }), 0, 1);
  for (let t = 1; t < 3; t += 0.02) w.klatka(t, teren, oko, slonce, 900);
  const D = w.Z.dane, K = w.Z.pyl, F = w.Z.kleby.value.array;
  assert.ok(Math.abs(D[2] + 300) < 0.5, 'grunt 300 m pod początkiem osi');
  assert.ok(w.stat.kleby > 20 && K.visible);
  let dal = Infinity;
  const o = w.Z.U.oko.value;
  for (let i = 0; i < w.stat.kleby; i++) {
    const f = i * KLAB_F, d = Math.hypot(F[f] - o.x, F[f + 1] - o.y, F[f + 2] - o.z);
    assert.ok(d <= dal + 0.01); dal = d;
    assert.ok(F[f + 15] >= 0.29 * F[f + 3], 'środek nad gruntem');
    assert.ok(F[f + 7] > 0 && Number.isFinite(F[f + 10]));
  }
});

test('oko w środku chmury: kłębów ubywa, pokrycie ekranu zostaje w budżecie', () => {
  const { w } = utworz(), bliskie = new THREE.PerspectiveCamera(60, 1.78, 1, 1e6);
  bliskie.position.set(R + 80, -420, 0); bliskie.up.set(1, 0, 0); bliskie.lookAt(R + 60, 0, 0); bliskie.updateMatrixWorld();
  for (let t = 1; t < 5; t += 0.02) { if (t < 4) for (let q = -2; q <= 2; q++) w.zdarzenie(zd(q * 170, q * 60, { v: 900, r: 160 }), 0, t); w.klatka(t, teren, bliskie, slonce, 900); }
  assert.ok(w.stat.sito < 0.9 && w.stat.sito > 0.05, 'sito ' + w.stat.sito);
});

test('próżnia: płaskie strugi ziemi i bryły, żadnego pyłu; barwy z profilu planety', () => {
  const { w } = utworz(PROFIL_LUNY), p = utworz(PROFIL_MARSA).w;
  let pylu = 0;
  for (let t = 1; t < 4; t += 0.05) {
    if (t < 1.6) for (const q of [w, p]) q.zdarzenie(zd(0, 0), 0, t);
    p.klatka(t, teren, oko, slonce, 900);
    for (let i = 0; i < p.stat.kleby; i++) if (p.Z.kleby.value.array[i * KLAB_F + 19] <= 0) pylu++;
    w.klatka(t, teren, oko, slonce, 900);
    for (let i = 0; i < w.stat.kleby; i++) assert.ok(w.Z.kleby.value.array[i * KLAB_F + 19] > 0, 'kłąb pyłu w próżni');
  }
  assert.ok(pylu > 50 && w.stat.kleby > 5 && w.Z.zMiejsc[0].visible);
  assert.ok(w.Z.dane[7] < 0.05, 'bez oporu powietrza');
  const luna = barwyGruntu(PROFIL_LUNY)[0][0], mars = barwyGruntu(PROFIL_MARSA)[0][0];
  assert.ok(Math.abs(luna[0] - luna[2]) < 0.05 && mars[0] > 2.5 * mars[2]);
  for (const p of [null, PROFIL_LUNY, PROFIL_MARSA]) for (const para of barwyGruntu(p)) for (const b of para) assert.ok(b.length === 3 && b.every(x => x > 0 && x < 1));
});

test('spoczynek kosztuje zero, a zmiana planety nie gasi cudzego obrazu', () => {
  const { core, w } = utworz(), inny = utworz(PROFIL_LUNY, core).w;
  w.klatka(1, teren, oko, slonce, 900);
  assert.ok(w.Z.siatki.every(s => !s.visible));
  inny.zdarzenie(zd(0, 0), 0, 1); inny.klatka(1.2, teren, oko, slonce, 900);
  w.klatka(1.2, teren, oko, slonce, 900);
  assert.ok(w.Z.zMiejsc[0].visible, 'planeta w spoczynku nie rusza siatek');
  for (let t = 1.2; t < 60; t += 0.2) inny.klatka(t, teren, oko, slonce, 900);
  assert.equal(inny.czynne, 0);
  assert.ok(w.Z.siatki.every(s => !s.visible));
  const wersja = w.Z.miejsca.value.version;
  inny.klatka(61, teren, oko, slonce, 900); w.klatka(61, teren, oko, slonce, 900);
  assert.equal(w.Z.miejsca.value.version, wersja, 'w spoczynku bufor nie idzie na kartę');
  // cofnięty zegar (reset sceny) czyści
  w.zdarzenie(zd(0, 0), 0, 61); w.klatka(61.5, teren, oko, slonce, 900); w.klatka(3, teren, oko, slonce, 900);
  assert.equal(w.czynne, 0);
});

test('klatka i zdarzenie nie alokują', async () => {
  const { w } = utworz(), Z = zd(0, 0, { t: 0.9, v: 200 }), N = 400;
  let t = 1;
  const klatka = () => { t += 0.004; Z[1] = 200 * (t % 9); w.zdarzenie(Z, 0, t); w.klatka(t, teren, oko, slonce, 900); };
  const bajtow = await untilSteady(() => allocatedBytes(klatka, N), b => b < 160 * N, { warm: () => { for (let i = 0; i < N; i++) klatka(); } });
  assert.ok(bajtow < 160 * N, `${Math.round(bajtow / N)} B na klatkę`);
});
