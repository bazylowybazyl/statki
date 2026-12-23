// Przebieg głębi stoczni R01 (`src/3d/ringStocznia/glebiaStoczni.js`) na prawdziwym modelu i atrapie karty: kolejność i stan
// rysunków, ta sama pozycja i strona ściany co w materiale, kiedy się włącza, przełącznik bez nowych pipeline'ów.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import { atrapaGpu } from './helpers/atrapaGpu.mjs';
import { describePlanet } from '../src/3d/planetGen/planetGenSpec.js';
import { GlebiaStoczni, pudlaCzesci } from '../src/3d/ringStocznia/glebiaStoczni.js';
import { MONTAZ_TN } from '../src/3d/ringStocznia/montazTN.js';
import { siatkiPortowC, wczytajPortyC } from '../src/3d/ringStocznia/portyC.js';
import { ukladStoczni } from '../src/game/ringStocznia/ukladStoczni.js';
import { zbudujUklad } from '../src/gra/mapaUkladu.js';
import { dodajPlanete } from '../src/gra/planeta21/modul.js';
import { utworzRejestr } from '../src/gra/przelaczniki.js';
import { PRZELACZNIK_GLEBI_STOCZNI, wejscieStoczni } from '../src/gra/stocznia/stanStoczni.js';

const NAZWY = ['RingStocznia:R01', 'RingStocznia:R01:kanal', 'RingStocznia:R01:tunel'];
let plan, grupa, siatki, renderer, A, potoki = [], rysunki = [];
const scena = new THREE.Scene();

/** Kamera podejścia: [obrót, kąt od pionu, wysokość kadru, uniesienie celu, w bok, wzdłuż] jak w `KADRY_STOCZNI`. */
function kamera(id, [obrot, kat, wysokosc, nad, bok = 0, wzdluz = 0]) {
  const p = plan.punkty.podejscia[id], c = Math.cos(p.kurs), s = Math.sin(p.kurs), a = Math.atan2(-c, s) + obrot * Math.PI / 180, k = kat * Math.PI / 180;
  const cel = new THREE.Vector3(p.x + wzdluz * c - bok * s, p.y + wzdluz * s + bok * c, p.z + nad), d = wysokosc / 2 / Math.tan(25 * Math.PI / 180);
  const cam = new THREE.PerspectiveCamera(50, 16 / 9, d * .1, 1e7);
  cam.up.set(0, 0, 1);
  cam.position.set(cel.x + Math.sin(a) * Math.sin(k) * d, cel.y - Math.cos(a) * Math.sin(k) * d, cel.z + Math.cos(k) * d);
  cam.lookAt(cel); cam.updateMatrixWorld();
  return cam;
}
const DOK = () => kamera('D01', [13, 81, 1960, 135]), MIASTO = () => kamera('CENTRUM', [-24, 75, 1280, -899, -110, 690]);
const klatka = (cam) => { rysunki = []; renderer.render(scena, cam); return rysunki; };
const nazwy = (r) => r.map((x) => x.object.name).filter((n) => /R01/.test(n));
const potok = (r) => renderer.backend.get(renderer._pipelines.getForRender(r)).pipeline.opis;

before(async () => {
  const mapa = zbudujUklad(undefined, { orbity: 10 });
  dodajPlanete(mapa, describePlanet({ type: 'terran', seed: 21 }).rKm * 1000, 'ring');
  plan = ukladStoczni(wejscieStoczni(mapa, [], 'C'));
  const b = readFileSync(new URL('../assets/porty-c.glb', import.meta.url));
  const porty = await wczytajPortyC(plan.punkty.porty, b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  siatki = siatkiPortowC(porty, plan.poczatek, uniform(new THREE.Vector3(0, .5, .8).normalize()), null, {});
  grupa = new THREE.Group();
  grupa.position.set(plan.poczatek.x, plan.poczatek.y, 0);
  for (const m of siatki) { m.visible = true; m.updateMatrix(); m.matrixAutoUpdate = false; grupa.add(m); }
  scena.add(grupa);
  A = atrapaGpu();
  const utworz = A.device.createRenderPipeline;
  A.device.createRenderPipeline = (d) => { potoki.push(d.label); return Object.assign(utworz(d), { opis: d }); };
  renderer = new THREE.WebGPURenderer({ canvas: A.kanwa, device: A.device, context: A.kontekst });
  renderer.highPrecision = true;
  await renderer.init();
  const { draw } = renderer.backend;
  renderer.backend.draw = function (r, info) { rysunki.push(r); return draw.call(this, r, info); };
});
after(() => renderer.dispose());

test('pudła części obejmują wszystkie wierzchołki swoich zakresów', () => {
  for (const n of NAZWY) {
    const { geometry: g } = siatki.find((m) => m.name === n), pudla = pudlaCzesci(g), czesci = Object.values(MONTAZ_TN[g.userData.montazTN]), v = new THREE.Vector3();
    assert.equal(pudla.length, czesci.length);
    czesci.forEach((c, k) => { for (let i = c.start; i < c.start + c.ile; i += 7) assert.ok(pudla[k].containsPoint(v.fromBufferAttribute(g.attributes.position, g.index.getX(i))), n); });
  }
});

test('głębia idzie pierwsza i bez barwy, materiał zostaje bez zmian, pozycja i strona ściany są te same', () => {
  const G = new GlebiaStoczni(grupa, siatki), cam = DOK();
  try {
    assert.deepEqual(G.pary.map((q) => q.m.name).sort(), [...NAZWY].sort(), 'tylko siatki z materiałem stoczni');
    grupa.updateMatrixWorld(true);
    G.krok(cam);
    assert.ok(G.siatki.every((s) => !s.visible), 'przed rozgrzewką nic się nie zmienia');
    G.gotowa = true; G.krok(cam);
    assert.ok(G.siatki.some((s) => s.visible));
    const r = klatka(cam), glebie = r.filter((x) => x.object.name.endsWith(':głębia')), barwy = r.filter((x) => NAZWY.includes(x.object.name));
    assert.equal(glebie.length, G.siatki.filter((s) => s.visible).length);
    assert.ok(r.slice(0, glebie.length).every((x) => glebie.includes(x)), 'przed resztą passa');
    for (const g of glebie) {
      const m = barwy.find((x) => g.object.name === x.object.name + ':głębia'), a = potok(g), b = potok(m);
      assert.equal(g.object.geometry, m.object.geometry);
      assert.deepEqual([a.depthStencil.depthWriteEnabled, a.depthStencil.depthCompare, a.fragment.targets[0].writeMask], [true, 'less-equal', 0]);
      assert.deepEqual([b.depthStencil.depthWriteEnabled, b.depthStencil.depthCompare, b.fragment.targets[0].writeMask], [true, 'less-equal', 15]);
      assert.deepEqual([a.primitive.cullMode, a.primitive.frontFace], [b.primitive.cullMode, b.primitive.frontFace]);
      assert.deepEqual(g.object.matrixWorld.elements, m.object.matrixWorld.elements);
      const [p, q] = [g, m].map((x) => {
        const w = x.getNodeBuilderState().vertexShader;
        assert.match(w, /@invariant @builtin\( position \) builtinClipSpace/);
        return pozycja(w);
      });
      assert.equal(p, q, 'ten sam wzór pozycji, więc ta sama głębia co do bitu');
    }
    assert.deepEqual(A.zle, []);
  } finally { G.zwolnij(); }
});

/** Wyrażenie pozycji w wierzchołku z rozwiniętymi zmiennymi pomocniczymi, bez numerów węzłów. */
function pozycja(wgsl) {
  const przypisania = new Map([...wgsl.matchAll(/^\s*([\w.]+) = (.+);$/gm)].map((m) => [m[1], m[2]]));
  let w = przypisania.get('varyings.builtinClipSpace');
  assert.ok(w, 'brak pozycji');
  for (let k = 0; k < 20; k++) { const n = w.replace(/\b[a-zA-Z][\w.]*/g, (s) => przypisania.has(s) ? `(${przypisania.get(s)})` : s); if (n === w) break; w = n; }
  assert.match(w, /nodeUniform\d+/, 'macierz siatki');
  return w.replace(/\s+/g, '').replace(/nodeUniform\d+/g, 'macierz').replace(/\((\(+[^()]*\)+)\)/g, '$1');
}

test('w mieście, gdzie doku nie widać, i dla schowanego tunelu przebieg nic nie rysuje', () => {
  const G = new GlebiaStoczni(grupa, siatki), tunel = siatki.find((m) => m.name === NAZWY[2]);
  try {
    G.gotowa = true; grupa.updateMatrixWorld(true);
    G.krok(MIASTO());
    assert.deepEqual(nazwy(klatka(MIASTO())).filter((n) => n.endsWith(':głębia')), []);
    const cam = kamera('TUNEL', [0, 81, 2800, 186]);
    G.krok(cam);
    assert.ok(G.siatki.find((s) => s.name === tunel.name + ':głębia').visible);
    tunel.visible = false; G.krok(cam);
    assert.ok(!G.siatki.find((s) => s.name === tunel.name + ':głębia').visible, 'głębia bez brył to czarna dziura');
  } finally { tunel.visible = true; G.zwolnij(); }
  assert.ok(!grupa.children.some((c) => c.name.endsWith(':głębia')));
});

test('przełącznik działa w biegu bez nowych pipeline’ów', () => {
  const G = new GlebiaStoczni(grupa, siatki), cam = DOK(), R = utworzRejestr(), ustaw = (v) => { G.wlaczona = v === 'nowe'; };
  try {
    G.gotowa = true; grupa.updateMatrixWorld(true);
    ustaw(R.dodaj({ ...PRZELACZNIK_GLEBI_STOCZNI, przyZmianie: ustaw }));
    G.krok(cam); const nowe = nazwy(klatka(cam)).length, ile = potoki.length;
    R.ustaw('glebiaStoczni', 'dawne'); G.krok(cam);
    assert.deepEqual(nazwy(klatka(cam)).filter((n) => n.endsWith(':głębia')), []);
    R.ustaw('glebiaStoczni', 'nowe'); G.krok(cam);
    assert.equal(nazwy(klatka(cam)).length, nowe);
    assert.equal(potoki.length, ile);
  } finally { G.zwolnij(); }
});
