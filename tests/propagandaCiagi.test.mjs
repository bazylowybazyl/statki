// Ciągi ekranów wbudowane w ring Terra Novy: rozstawienie, taśmy haseł i zgodność modeli z danymi.
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { CIAGI, PORT_R01, RODZAJE_CIAGU, RZEDY_TASMY, TASMY_FRAKCJI, TRESCI_CIAGOW } from '../src/data/propagandaCiagi.js';
import { FRAKCJE_PROPAGANDY } from '../src/data/propaganda.js';
import { NUMERY_TRESCI, REKORD, UkladCiagow } from '../src/game/propaganda/ukladCiagow.js';
import { Ciagi3D } from '../src/3d/propaganda/ciagi3D.js';
import { montazOrbity21, planOrbity21, punktOrbity21 } from '../src/game/ringStocznia/orbita21.js';
import { PLAN_TN, rozwiniecie21, zgiecie21 } from '../src/game/ringStocznia/dzielnice21.js';
import { lukBramy21, najblizszaBrama21 } from '../src/game/ringStocznia/bramy21.js';
import { TASMA, zlozTasmy } from '../src/3d/propaganda/tasma.js';
import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import RenderObject from 'three/src/renderers/common/RenderObject.js';
import { lunaCiagu, materialCiagu, obrazyCiagow, uniformyCiagow } from '../src/3d/propaganda/materialyCiagow.js';
import { materialNosnika } from '../src/3d/propaganda/materialy.js';
import { Rozgrzewka } from '../src/3d/rozgrzewka.js';
import { modulStoczni } from '../src/gra/stocznia/modul.js';
import { modulPropagandy } from '../src/gra/propaganda/modul.js';

const plik = (p) => readFileSync(new URL('../' + p, import.meta.url));
const { orbita: o } = planOrbity21({ x: 0, y: 0, R: 5675000 }, { x: 1e9, y: 0 }, { dlugosc: 13584, gruboscBramy: 600, odRingu: 0, polowaObrysu: 9000 });
const u = rozwiniecie21(o), domy = (() => { let b = plik('assets/terra-nova/miasto-21.bin'); if (b[0] === 0x1f) b = gunzipSync(b); const n = b.readUInt32LE(12); return new Float32Array(b.buffer.slice(b.byteOffset + 32, b.byteOffset + 32 + n * 32)); })();
const nowy = (montaz = null) => new UkladCiagow({ orbita: o, plan: u, domy, montaz });
const rek = (L, i) => { const d = L.dane, k = i * REKORD; return { x: d[k], y: d[k + 1], z: d[k + 2], kat: d[k + 3], r: d[k + 4], znak: d[k + 5], tresc: d[k + 6] }; };
const wszystkie = (L) => Array.from({ length: L.n }, (_, i) => ({ ...rek(L, i), od: L.od[i] }));
/** Wolny odcinek kanału: bez portów i bram, miasto płaskie. */
const wolny = (() => { for (let i = 120; ; i++) { const s = i * o.krok; if (Math.abs(lukBramy21(o, najblizszaBrama21(o, s)) - s) > 8000 && zgiecie21(u, s) < .02) return s; } })();

test('Gzyms idzie bez przerw po obu stronach kanału, a współrzędna czytania jest ciągła między modułami', () => {
  const U = nowy(); U.ustaw(wolny); const g = wszystkie(U.listy.Gzyms);
  for (const znak of [-1, 1]) {
    const m = g.filter((q) => q.znak === znak && q.od <= 3).sort((a, b) => a.r - b.r); assert.ok(m.length >= 13, `${znak}: ${m.length}`);
    for (let i = 1; i < m.length; i++) { assert.ok(Math.abs(m[i].r - m[i - 1].r - o.krok / 2) < .1); const d = Math.hypot(m[i].x - m[i - 1].x, m[i].y - m[i - 1].y); assert.ok(d < 946.3 && d > 945, `krok ${d}`); }
  }
  // przód modułu (+Y) patrzy na oś kanału: od strony miasta w kosmos, od strony kosmosu w miasto
  const b = g.find((q) => q.znak === -1 && q.od === 0), a = o.kat - U.s0 / o.r; assert.ok(Math.abs(Math.cos(b.kat + Math.PI / 2 - a) - 1) < 1e-5);
});

test('Ciągi omijają halę i przemysł przy bramach; naprzeciw bramy stoi powitanie', () => {
  const U = nowy(); U.ustaw(o.hala); assert.equal(wszystkie(U.listy.Gzyms).filter((q) => q.od <= 3).length, 0, 'hala C');
  const s = lukBramy21(o, 6); U.ustaw(s); const g = wszystkie(U.listy.Gzyms).filter((q) => Math.abs(Math.abs(q.r) - Math.abs(s - U.s0)) < 1200 && q.od <= 1);
  assert.equal(g.filter((q) => q.znak === 1).length, 0); const m = g.filter((q) => q.znak === -1); assert.ok(m.length > 0 && m.every((q) => q.tresc === NUMERY_TRESCI.powitanie)); assert.equal(wszystkie(U.listy.Gzyms).filter((q) => q.tresc === NUMERY_TRESCI.cisza && q.od <= 4).length, 2);
});

test('Port R01: pas haseł przechodzi przez cały port bez przerwy, a portal, witraże i sklepienie stoją na bryłach portu', () => {
  const U = nowy(); for (const sOka of [-9460, 4000, 17974, 4000 + o.obwod]) {
    U.ustaw(sOka); const g = wszystkie(U.listy.Gzyms), od = o.obwod * Math.round(sOka / o.obwod);
    for (const znak of [-1, 1]) {
      const srodki = (L, pol) => L.filter((q) => q.znak === znak).map((q) => [q.r * znak + U.s0 - od, pol]), w0 = [...srodki(g, 473), ...srodki(wszystkie(U.listy.Zlacze), 236.5)].filter(([s]) => s > -12800 && s < 21300).sort((a, b) => a[0] - b[0]), m = w0.filter((q) => q[1] === 473).map((q) => q[0]);
      assert.ok(m.length >= 34, `${znak}: ${m.length}`); assert.equal(w0.length, m.length + 2); for (let i = 1; i < w0.length; i++) { const luz = w0[i][0] - w0[i][1] - w0[i - 1][0] - w0[i - 1][1]; assert.ok(Math.abs(luz) < .6, `szpara ${luz.toFixed(1)} m przy ${w0[i][0].toFixed(1)}`); }
      const w = m.filter((s) => s > PORT_R01.od && s < PORT_R01.do); assert.equal(w.length, 28); assert.ok(w.every((s) => Math.abs(s / 946 - Math.round(s / 946)) < 1e-3), 'moduł ma stać na głowicy');
    }
  }
  // miejsca z profilu tunelu zapisanego przy eksporcie portu: [środek, długość, …]
  U.ustaw(4000); const tunel = JSON.parse(plik('assets/terra-nova/porty-c.montaz.json'))['R01-Tunel'], przesla = Object.keys(tunel).filter((n) => n.startsWith('przeslo-')).map((n) => tunel[n].profil[0]), s = (L) => wszystkie(L).map((q) => q.znak * q.r + U.s0);
  assert.deepEqual(s(U.listy.Portal).map((v) => Math.round(v)).sort((a, b) => a - b), [PORT_R01.tunel.od, PORT_R01.tunel.do]);
  const k = s(U.listy.Sklepienie).map((v) => Math.round(v)).sort((a, b) => a - b); assert.deepEqual(k, [...przesla, ...przesla].sort((a, b) => a - b)); assert.equal(tunel['portal-wlot'].profil[0] - tunel['portal-wlot'].profil[1] / 2, PORT_R01.tunel.od);
  assert.ok(U.listy.Witraz.n >= 16 && wszystkie(U.listy.Witraz).every((q) => Math.abs(q.r) < 30000)); U.ustaw(1.4e6); assert.equal(U.listy.Witraz.n + U.listy.Portal.n + U.listy.Sklepienie.n, 0, 'port jest jeden na ringu');
});

test('Korona nawisu stoi tylko nad zawiniętym miastem, pałace i chorągwie mają swoje działki', () => {
  let n = 3; while (zgiecie21(u, n * u.zespol) !== 1) n++; const U = nowy(); U.ustaw(n * u.zespol); const k = wszystkie(U.listy.Korona).filter((q) => q.od < 17); assert.ok(k.length >= 12 && k.length <= 32, `moduły ${k.length}`); assert.ok(k.every((q) => q.z > 8000 && q.z < 9200));
  U.ustaw(wolny); assert.ok(wszystkie(U.listy.Korona).every((q) => q.od > 8)); const p = U.listy.Helios.n + U.listy.Forum.n + U.listy.Selene.n; assert.ok(p >= 12 && p < 60, `pałace ${p}`); assert.ok(wszystkie(U.listy.Helios).every((q) => Math.abs(q.z - PLAN_TN.poziom + 1) < 1e-3));
  const c = U.listy.Proporzec.n + U.listy.ProporzecD.n; assert.ok(c > 15 && c < 260, `chorągwie ${c}`);
});

test('Zniszczone żebro i pałac tracą ekran, a sąsiedni sektor nie przebudowuje list bez potrzeby', () => {
  const montaz = montazOrbity21(o); montaz.zarejestrujDzielnice(domy.length / 8); const U = nowy(montaz); assert.equal(U.ustaw(wolny), true); assert.equal(U.ustaw(wolny + 100), false); const n = U.listy.Gzyms.n;
  montaz.ustaw(montaz.adres(Math.floor(wolny / o.krok) + 1, 0) + 1, false); assert.equal(U.ustaw(wolny + 100), true); assert.equal(U.listy.Gzyms.n, n - 1);
});

test('Lot, skok i alarm: obraz ciągów trzyma listy, fazy taśm i barwy bez wyjątku', () => {
  const uklad = nowy(), c = new Ciagi3D({ core: {}, U: {}, srodek: { x: 0, y: 0 }, orbita: o, uklad }), g = () => new THREE.BoxGeometry(), kam = new THREE.PerspectiveCamera(), par = (s) => { let f = 0; for (const v of c.C.w.bieg) f += s(v) ? 1 : 0; return f; };
  for (const [r, d] of Object.entries(RODZAJE_CIAGU)) { c._partia('Lico-' + r, g(), null, 0); for (let l = 0; l <= d.lod.length; l++) c._partia(`Rama-${r}-${l}`, g(), null, 0); }
  c.ustawFrakcje('terra_nova', false); c.dodajDo(new THREE.Group()); let t = 5;
  for (const s of [wolny, wolny + 1900, wolny + 3800, 1.4e6, 3e6]) {
    const q = punktOrbity21({ x: 0, y: 0 }, o, s, 0, 500); kam.position.set(q.x, q.y, 500); kam.updateMatrixWorld(true); c.krok(t += .1, kam); assert.ok(Math.abs(c.sOka - s) < 1); assert.ok(c.stan.moduly > 500);
    assert.equal(par((v) => !(v.x >= 0 && v.x < 1 && v.y >= 0 && v.y < 1)), 0, 'faza taśmy poza 0…1'); for (const p of Object.values(c.partie)) assert.ok(p.n <= p.ile);
  }
  // strop tunelu schowany przez kamerę z góry zabiera portal i sklepienie, hasła na ścianach zostają
  { const q = punktOrbity21({ x: 0, y: 0 }, o, 6000, 0, 300), V = (n) => c.partie[n].siatka.visible; let strop = true; c.dach = () => strop; kam.position.set(q.x, q.y, 300); kam.updateMatrixWorld(true); c.krok(t += .1, kam); assert.ok(V('Lico-Portal') && V('Lico-Sklepienie') && V('Lico-Gzyms')); strop = false; c.krok(t += .1, kam); assert.ok(!V('Lico-Portal') && !V('Lico-Sklepienie') && !V('Rama-Portal-0') && V('Lico-Gzyms')); strop = true; c.krok(t += .1, kam); assert.ok(V('Lico-Portal')); const z = punktOrbity21({ x: 0, y: 0 }, o, 3e6, 0, 500); kam.position.set(z.x, z.y, 500); kam.updateMatrixWorld(true); c.krok(t += .1, kam); }
  c.reakcja({ typ: 'alarm', s: 3e6 }, t); c.krok(t + 1, kam); assert.ok(c.C.alarm.value.y > 4000); c.reakcja(null, t + 1); c.krok(t + 4, kam); assert.equal(c.C.alarm.value.y > 0 && c.C.alarm.value.w > 0, false);
});

test('Dłuższa lista dostaje nowy bufor także na karcie: three odświeża wiązania obiektu już narysowanego', () => {
  // RenderObject three r183 bez renderera: dokładnie te metody, którymi rysunek pyta o bufory. Stary bufor = odrzucona klatka i zastygły obraz.
  const c = new Ciagi3D({ core: {}, U: {}, srodek: { x: 0, y: 0 }, orbita: o, uklad: nowy() }), p = c._partia('Lico-Gzyms', new THREE.BoxGeometry(), null, 0), ro = Object.create(RenderObject.prototype);
  Object.assign(ro, { object: p.siatka, geometry: p.siatka.geometry, attributes: null, attributesId: null, vertexBuffers: null, getNodeBuilderState: () => ({ nodeAttributes: ['position', 'osadzenie', 'tresc'].map((name) => ({ name })) }) });
  assert.ok(ro.getVertexBuffers().includes(p.bufor)); assert.equal(ro.needsGeometryUpdate, false); const stary = p.bufor;
  c._miejsce(p, p.ile + 1); assert.notEqual(p.bufor, stary); assert.equal(ro.needsGeometryUpdate, true, 'three nie widzi podmiany'); ro.setGeometry(p.siatka.geometry); ro.getAttributes();   // jak RenderObjects.get i Geometries.updateForRender
  assert.ok(ro.getVertexBuffers().includes(p.bufor) && !ro.getVertexBuffers().includes(stary)); assert.equal(ro.needsGeometryUpdate, false);
});

test('Każda frakcja ma hasła we wszystkich rzędach, a taśma zawija się bez szwu', () => {
  for (const f of Object.keys(TASMY_FRAKCJI)) for (const r of RZEDY_TASMY) assert.ok(TASMY_FRAKCJI[f][r]?.length, `${f}/${r}`);
  for (const f of Object.values(FRAKCJE_PROPAGANDY)) for (const k of ['panorama', 'szyk']) assert.ok(plik(`assets/propaganda/${f[k]}`).length > 1e4, f[k]);
  for (const c of CIAGI) assert.ok([c.tresc, c.przyBramie, c.przerwa].flat().filter(Boolean).every((t) => TRESCI_CIAGOW[t]), c.id);
  const t = zlozTasmy('terra_nova', { okret: 'ŻÓŁW' }); assert.equal(t.dane.length, TASMA.W * TASMA.rzad * TASMA.rzedow * 4);
  for (const r of RZEDY_TASMY) for (const h of t.hasla[r]) assert.ok(h.pol > .02 && h.pol < .5 && h.x > 0 && h.x < 1);
  // barwa planszy po obu stronach zawinięcia różni się najwyżej o jeden piksel krawędzi
  for (let y = 0; y < TASMA.rzad * TASMA.rzedow; y += 9) { const a = t.dane[(y * TASMA.W) * 4 + 2], b = t.dane[(y * TASMA.W + TASMA.W - 1) * 4 + 2]; assert.ok(Math.abs(a - b) <= 255 * .6, `wiersz ${y}: ${a} ${b}`); }
});

test('Plik modeli ma szkło i ramę każdego rodzaju w każdym poziomie szczegółu', () => {
  const b = plik('assets/propaganda/ciagi.glb'), j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()), n = new Set(j.nodes.map((q) => q.name));
  for (const [r, d] of Object.entries(RODZAJE_CIAGU)) { assert.ok(n.has('Lico-' + r), r); for (let l = 0; l <= d.lod.length; l++) assert.ok(n.has(`Rama-${r}-${l}`), `${r} ${l}`); }
  for (const nd of j.nodes.filter((q) => q.name.startsWith('Lico-Gzyms'))) { const a = j.accessors[j.meshes[nd.mesh].primitives[0].attributes.POSITION]; assert.ok(a.max[1] <= -1150, 'gzyms zostawia wolną skrajnię toru'); }
});

test('WGSL: ekran ciągu, elewacja i rama budują się i mieszczą się w limitach karty', () => {
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } }, r = new THREE.WebGPURenderer({ canvas }); r.hasFeature = () => false;
  const zw = (k) => new THREE.BufferAttribute(new Float32Array(3 * k), k), b = new THREE.InstancedInterleavedBuffer(new Float32Array(16), 8, 1), g = new THREE.InstancedBufferGeometry();
  for (const [n, a] of Object.entries({ position: zw(3), normal: zw(3), color: zw(4), lico: zw(3), osadzenie: new THREE.InterleavedBufferAttribute(b, 4, 0), tresc: new THREE.InterleavedBufferAttribute(b, 4, 4) })) g.setAttribute(n, a);
  const tex = () => new THREE.DataTexture(new Uint8Array(4), 1, 1), v = (...x) => uniform(new THREE.Vector3(...x)), U = { slonce: v(0, 0, 1), zegar: uniform(0), noc: uniform(1), dzien: uniform(1), holo: v(0, 1, 1) }, C = uniformyCiagow(), obrazy = obrazyCiagow({ tasma: tex(), pano: tex(), flota: tex() });
  const lista = { ciag: materialCiagu({ obrazy, C, U }), elewacja: materialCiagu({ obrazy, C, U, elewacja: true }), rama: materialNosnika({ blacha: tex(), biura: tex(), U, obrazCiagu: lunaCiagu({ obrazy, C }) }) };
  for (const [n, m] of Object.entries(lista)) {
    const s = new THREE.Mesh(g, m), q = r.backend.createNodeBuilder(s, r); q.material = m; q.scene = new THREE.Scene(); q.camera = new THREE.PerspectiveCamera(); q.context.material = m; q.build();
    assert.match(q.fragmentShader, /fn main/, n); assert.doesNotMatch(q.fragmentShader + q.vertexShader, /undefined|NaN/, n); if (process.env.WGSL) console.log(n, q.vertexShader.slice(-2600), '\n----\n', q.fragmentShader.slice(0, 1500));
    const buf = new Set([...q.fragmentShader.matchAll(/var<uniform>/g)].map((x) => x.index)).size; assert.ok(buf <= 12, `${n}: ${buf} buforów uniformów`);
  }
});

test('Moduł gry kończy start przed rozgrzewką: gra woła flush dopiero po wszystkich modułach', async (t) => {
  // Prawdziwy rejestr rozgrzewki i kolejność ze start.js. Czekanie na wpis „loading” w starcie modułu wiesza ekran ładowania.
  const core = { renderer: {}, ready: Promise.resolve(true), scene: new THREE.Scene(), addFxStep() {}, frameNowMs: () => 0 }, R = core.warmup = new Rozgrzewka(core), wpisy = [];
  const add = R.add.bind(R); R.add = (w) => { const e = add(w); wpisy.push(e); return e; };
  t.mock.method(globalThis, 'fetch', async (u2) => new Response(readFileSync(new URL(u2)))); t.mock.method(Ciagi3D.prototype, 'wczytaj', async function () { return this; });
  const stare = [modulStoczni.uklad, modulStoczni.obraz]; modulStoczni.uklad = { srodekRingu: { x: 0, y: 0 }, droga: { orbita: o, montaz: montazOrbity21(o) } }; modulStoczni.obraz = { U: { slonce: uniform(new THREE.Vector3(0, 0, 1)) } };
  try {
    await modulPropagandy.start({ Core3D: core, przelaczniki: { dodaj: (w) => w.domyslna }, zglos: (x) => assert.fail(x) });
    const p = modulPropagandy.prop; assert.ok(p?.ciagi, 'domyślnie włączone'); assert.equal(wpisy.length, 1); assert.ok(!p.rozgrzane, 'przed rozgrzewką ekrany się nie rysują');
    R.ready = true; await R.flush({ timeoutMs: 1000, pelnaKolejka: true }); await p.gotowe; assert.equal(p.rozgrzane, true);
    modulStoczni.uklad = { droga: {} }; await modulPropagandy.start({ Core3D: core, przelaczniki: { dodaj: (w) => w.domyslna } }); assert.equal(modulPropagandy.prop, null, 'bez ringu Planety 21 nic nie powstaje');
  } finally { [modulStoczni.uklad, modulStoczni.obraz] = stare; modulPropagandy.prop = null; }
});
