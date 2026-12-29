// Obraz budowania dróg i domów (`dema/budowa-miasta/{drukarki3D,budowaDrogi3D,duchDrogi3D,pylBudowy3D}.js`): shadery budują się
// w Node bez karty, mieszczą się w ośmiu buforach wierzchołków, a wspólne stałe mają jedno źródło.
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { utworzDrukarki } from '../dema/budowa-miasta/drukarki3D.js';
import { utworzDuchaDrog } from '../dema/budowa-miasta/duchDrogi3D.js';
import { DRUK_TN } from '../dema/budowa-miasta/materialTn.js';
import { JEZYK_BUDOWY } from '../dema/budowa-miasta/jezykBudowy.js';
import { utworzMaterialGruntu } from '../src/3d/miasto/gruntMiasta3D.js';
import { RODZAJE } from '../src/game/cityPlan/grunt/przekroje.js';
import { WZROST, utworzWzrost, zastosujZmiany, krok, muryWzrostu, placeWzrostu, ustawWysokoscWzrostu, zapiszWzrost } from '../src/game/cityBuilder/wzrostBudowy.js';
import { utworzBudoweDrog, dodajZadanie, krokBudowyDrog, zmienZadanie } from '../src/game/cityBuilder/budowaDrog.js';
import { uniform } from 'three/tsl';

const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
const renderer = new THREE.WebGPURenderer({ canvas });
renderer.hasFeature = () => false;
const scena = new THREE.Scene(), kamera = new THREE.PerspectiveCamera(), U = { uNoc: uniform(0) };
scena.add(new THREE.DirectionalLight());

function zbuduj(mesh) {
  const b = renderer.backend.createNodeBuilder(mesh, renderer);
  Object.assign(b, { scene: scena, camera: kamera, material: mesh.material });
  b.context.material = mesh.material;
  b.lightsNode = renderer.lighting.getNode(scena, kamera);
  b.build();
  const bufory = new Set(b.getAttributesArray().map((a) => { const g = mesh.geometry.getAttribute(a.name); return g ? (g.isInterleavedBufferAttribute ? g.data : g) : a.name; }));
  return { v: b.vertexShader, f: b.fragmentShader, bufory: bufory.size };
}

const { material } = utworzMaterialGruntu({ rodzaje: RODZAJE });
const drk = utworzDrukarki({ U }), duch = utworzDuchaDrog({ U, materialGruntu: material });
const siatki = [];
for (const g of [drk.grupa, duch.grupa]) g.traverse((o) => { if (o.isMesh) siatki.push(o); });

for (const m of siatki) {
  test(`shader się buduje: ${m.name}`, () => {
    const w = zbuduj(m);
    assert.ok(w.v.length > 200 && w.f.length > 200);
    assert.ok(w.bufory <= 8, `bufory wierzchołków: ${w.bufory}`);
    assert.ok(!/\bNaN\b|undefined/.test(w.v + w.f));
  });
}

test('linia pracy, żar i stygnięcie dróg i domów mają jedno źródło', () => {
  for (const k of ['linia', 'mocLinii', 'szerLinii', 'zar', 'mocZaru', 'stygniecie']) assert.equal(DRUK_TN[k], JEZYK_BUDOWY[k]);
});

test('klatka: drony z belką, kurtyny i pył idą z zegara symulacji; pauza niczego nie dokłada; teren podnosi plac', () => {
  const W = utworzWzrost({ ziarno: 3 });
  ustawWysokoscWzrostu(W, (x) => 0.05 * x);
  const b = { id: 'a', klocek: 'x', x: 400, y: 0, obrot: 0, dl: 40, gl: 20 };
  zastosujZmiany(W, { dodane: [{ klucz: 's', typ: 'mieszkaniowa', budynki: [{ ...b, h: 20, rzad: 0, b }], sufit: 1 }] });
  assert.equal(placeWzrostu(W)[0].z, 20);
  const mur = muryWzrostu(W)[0];
  assert.ok(mur.b.id === 'a' && placeWzrostu(W)[0].t >= mur.t + WZROST.plac.mur - 1e-9, 'najpierw mur, potem plac');
  assert.ok(!('wysokosc' in zapiszWzrost(W)), 'funkcja terenu nie trafia do zapisu');
  const B = utworzBudoweDrog({ wysokosc: (x) => 0.05 * x }), id = dodajZadanie(B, { p: [[300, 0, 0], [600, 0, 0]], pol: 13 });
  zmienZadanie(B, id, { geometria: { od: -10, do: 310, szer: { od: -10, krok: 160, n: 3, d: new Float32Array([0, 13, -13, 0, 0, 13, -13, 0, 0, 13, -13, 0]) } } });
  let drony = 0, kurtyny = 0;
  for (let i = 0; i < 300; i++) { krok(W, 1 / 10); krokBudowyDrog(B, 1 / 10); drk.klatka(W, i / 10, 1 / 10, B); drony = Math.max(drony, drk.stats().drony); kurtyny = Math.max(kurtyny, drk.stats().kurtyny); }
  assert.equal(drony, 2); assert.ok(kurtyny >= 2);
  const bufor = drk.pyl.mesh.geometry.getAttribute('iPyA').data, przed = bufor.array.slice(), wersja = bufor.version;
  assert.ok(drk.pyl.stats().pyl > 0 && przed.some((v, i) => i % 8 === 0 && v > 290), 'pył przy drodze albo domu');
  drk.klatka(W, 40, 1 / 10, B);
  assert.deepEqual(bufor.array, przed); assert.equal(bufor.version, wersja, 'pauza: bez wysyłki');
});
