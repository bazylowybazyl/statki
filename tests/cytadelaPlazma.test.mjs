// Plazma z gry na Iglicy (`dema/ladowanie-cytadeli/plazmaGry.js`): prawdziwy model, układ ognia, sterowanie z toru i shadery.
import './helpers/bezKarty.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three/webgpu';
import { utworzLot } from '../dema/ladowanie-cytadeli/lot.js';
import { NASTAWY, iskryIglicy, utworzPlazmeGry } from '../dema/ladowanie-cytadeli/plazmaGry.js';
import { poleOdleglosci } from '../src/3d/okretySzkielet/ogienWejscia/poleOdleglosci.js';

// GLTFLoader w Node: pliki modelu z dysku
globalThis.self ??= globalThis;
globalThis.ProgressEvent ??= class { constructor(typ, o) { Object.assign(this, o); } };
globalThis.Request = class { constructor(u) { this.url = String(u); } };
globalThis.fetch = async r => new Response(readFileSync('.' + (r.url ?? r)));
const { utworzCytadeleModel } = await import('../dema/budowa-miasta/cytadelaModel3D.js');
const { scalKadlub } = await import('../dema/ladowanie-cytadeli/scalKadlub.js');
const model = await utworzCytadeleModel(), kroki = [];
model.ustawPoze({ klapy: 0, stopy: 0, wrota: 0, korona: 1 });
const P = utworzPlazmeGry({ warmup: { add() {} }, addFxStep: k => kroki.push(k) }, model);
scalKadlub(model);
const pion = utworzLot({ R: 5675000, grunt: 127 }), orbita = utworzLot({ R: 5675000, grunt: 127, orbitalny: true });
const naWysokosci = (lot, km) => { let t = 0; while (lot.stan(t).h > km * 1000) t += 0.02; return t; };
const lec = (lot, od, doT) => { for (let t = od; t <= doT; t += 1 / 60) P.ustaw(lot.stan(t), t, 0.9); };

test('układ ognia: podstawa z przodu, korona z tyłu, rama oddaje układ modelu', () => {
  const o = P.bryla.obrys, v = new THREE.Vector3(o.x1, 10, 20).applyMatrix4(P.rama.matrix);
  assert.ok(Math.abs(v.x - 20) < 1e-6 && v.y === 10 && Math.abs(v.z + o.x1) < 1e-6);
  assert.ok(Math.abs(o.x1) < 0.5 && o.x0 < -300 && o.x0 > -320, 'wysokość Iglicy z wysuniętymi dzwonami');
  assert.ok(Math.abs(P.rama.matrix.determinant() - 1) < 1e-9, 'bez odbicia');
  const p = poleOdleglosci(P.bryla.glb.trafienia, o, P.klapy.map(k => ({ ...k, osobna: true })), NASTAWY.komorek);
  assert.ok(p.W * p.H * p.D < 3.2e6, 'pole mieści się w kilkunastu MB');
  const w = (x, y, z) => p.dane[2 * ((Math.floor((z - p.z0) / p.cell) * p.H + Math.floor((y - p.y0) / p.cell)) * p.W + Math.floor((x - p.x0) / p.cell))];
  assert.ok(w(-20, 0, 0) < 0, 'środek podstawy jest pełny');
  assert.ok(w(12, 0, 0) > 2 && w(-250, 120, 120) > 10, 'pod osłoną i obok wieży jest powietrze');
});

test('plazma idzie z toru: próżnia i postój ciemne, przy grzaniu świeci, prąd biegnie od podstawy', () => {
  const s = P.ogien.plazma.siatka;
  P.ustaw(pion.stan(0), 0, 0.9);
  assert.ok(!s.visible && !P.ogien.iskry.siatka.visible && P.stan().temp === 0);
  const t = naWysokosci(pion, 25);
  lec(pion, t - 3, t);
  const u = P.uniformy;
  assert.ok(s.visible && u.moc.value.x > 0.7);
  assert.ok(u.e1.value.x < -0.999, 'w zejściu pionowym gaz biegnie ku koronie');
  assert.ok(u.ogon.value.x > 1.5 * 310, 'ogon nie krótszy niż nastawa');
  assert.ok(!P.ogien.gaz.siatka.parent, 'parę rysuje dawny opływ');
  const q = naWysokosci(orbita, 60), z = orbita.stan(q);
  P.ustaw(z, q, 0.9);
  assert.ok(u.e1.value.x < -0.98 && Math.abs(Math.atan2(u.e1.value.z, -u.e1.value.x)) > 0.1, 'z orbity bryła leci pod kątem natarcia');
  P.ustaw(pion.stan(pion.czas), pion.czas, 0.9);
  assert.ok(!s.visible);
});

test('włączenie plazmy na zatrzymanym obrazie od razu daje gorącą blachę', () => {
  const t = naWysokosci(pion, 25);
  P.ustaw(pion.stan(t), t, 0.9);
  P.wlacz(false); P.ustaw(pion.stan(t), t, 0.9);
  assert.equal(P.stan().temp, 0);
  P.wlacz(true); P.ustaw(pion.stan(t), t, 0.9);
  assert.equal(P.stan().temp, 1);
});

test('iskry startują z krawędzi podstawy i z klap, a nie ze środka spodu', () => {
  let n = 0; const { punkty, osie } = iskryIglicy(P.bryla, P.klapy, () => (n = (n * 1103515245 + 12345) % 2147483648) / 2147483648);
  const o = P.bryla.obrys; let zPodstawy = 0, katy = new Set();
  assert.equal(punkty.length, osie.length);
  for (let i = 0; i < osie.length; i += 4) {
    if (osie[i + 3] > 0) continue;
    zPodstawy++;
    const y = punkty[i + 1], z = punkty[i + 2];
    assert.ok(Math.hypot(y, z) > 0.75 * o.y1, `promień ${Math.hypot(y, z).toFixed(0)}`);
    assert.ok(y * osie[i + 1] + z * osie[i + 2] > 0 && osie[i] > 0.15, 'na zewnątrz i pod prąd');
    katy.add(Math.floor((Math.atan2(z, y) + Math.PI) / (Math.PI / 4)));
  }
  assert.ok(zPodstawy === 900 && katy.size >= 8 && osie.length / 4 > 900, 'dookoła całej podstawy i z klap');
});

test('przewinięcie toru od razu daje żar z nowej chwili, a w locie blacha stygnie wolniej niż gaz', () => {
  const t = naWysokosci(pion, 25);
  P.ustaw(pion.stan(0), 0, 0.9);
  P.ustaw(pion.stan(t), t, 0.9);
  assert.equal(P.stan().temp, 1);
  const k = naWysokosci(pion, 9);
  lec(pion, t, k);
  assert.ok(P.stan().moc === 0 && P.stan().temp > 0.4, 'klapy otwierają się jeszcze gorące: ' + P.stan().temp);
  P.wlacz(false);
  P.ustaw(pion.stan(t), t, 0.9);
  assert.ok(!P.ogien.plazma.siatka.visible && P.stan().temp === 0, 'dawny wygląd nie ma ognia gry');
  P.wlacz(true);
});

const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext: () => null };
const renderer = new THREE.WebGPURenderer({ canvas });
renderer.hasFeature = () => false;
const scena = new THREE.Scene();
scena.add(model.grupa, new THREE.DirectionalLight());
function zbuduj(mesh) {
  const b = renderer.backend.createNodeBuilder(mesh, renderer);
  b.material = b.context.material = mesh.material; b.camera = new THREE.PerspectiveCamera(); b.scene = scena;
  b.lightsNode = renderer.lighting.getNode(scena, b.camera);
  b.build();
  return b;
}

test('shadery się budują, a zimny kadłub nie zależy od gałęzi żaru', () => {
  for (const m of [P.ogien.plazma.siatka, P.ogien.iskry.siatka]) assert.doesNotMatch(zbuduj(m).fragmentShader, /\bNaN\b|undefined/);
  let kadlub;
  model.grupa.traverse(o => { if (o.isMesh && o.material === model.material && !kadlub) kadlub = o; });
  const kod = zbuduj(kadlub).fragmentShader, od = kod.search(/if \( \( max\( object\.\w+\.w, object\.\w+\.x \) > 0\.002 \) \) \{/);
  assert.ok(od > 0, 'gałąź żaru');
  let i = kod.indexOf('{', od), g = 0;
  do { if (kod[i] === '{') g++; else if (kod[i] === '}') g--; i++; } while (g);
  const nadane = s => new Set([...s.matchAll(/^\s*(\w+)(?:\.\w+)? = /gm)].map(m => m[1])), wczesniej = nadane(kod.slice(kod.indexOf('// flow'), od)), po = kod.slice(i);
  const zle = [...nadane(kod.slice(od, i))].filter(v => !wczesniej.has(v) && new RegExp(`\\b${v}\\b`).test(po.replace(new RegExp(`^\\s*${v} = .*$`, 'gm'), '')));
  assert.deepEqual(zle, []);
});

test('krok gazu liczy się tylko po zmianie prądu', () => {
  const krok = kroki.find(k => k.name === 'ogień w atmosferze'), t = naWysokosci(pion, 25);
  let ile = 0;
  const ctx = { renderer: { compute() { ile++; } } };
  for (let i = 0; i < 20; i++) { P.ustaw(pion.stan(t + i / 60), t + i / 60, 0.9); krok.update(ctx); }
  assert.ok(ile <= 1, 'w prostym zejściu kernel stoi: ' + ile);
});
