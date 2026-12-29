// Ciąg budowy na stronie: prawdziwy model, prawdziwe partie budynków i logika wzrostu, bez karty graficznej.
import './helpers/bezKarty.mjs';
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import * as THREE from 'three/webgpu';
import { lights, uniform } from 'three/tsl';

const MODEL = 'tn-pz-32-n-z2', KAT = new URL('../dema/budynki-miasta/tn2/', import.meta.url);
const plikZ = (adres) => new URL(String(adres).split('/').pop(), KAT);
globalThis.location ??= { href: 'http://localhost/' };
mock.method(globalThis, 'fetch', async (adres) => {
  const p = plikZ(adres);
  if (/spis/.test(adres)) return { ok: true, json: async () => ({ umowa: 'tn-1', modele: [MODEL] }) };
  if (!existsSync(p)) return { ok: false, status: 404 };
  const b = readFileSync(p);
  return { ok: true, json: async () => JSON.parse(b), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) };
});
// wątek modeli z bliska działa tu w tym samym procesie, prawdziwym kodem
const watek = { onmessage: null, postMessage: (d) => queueMicrotask(() => watek.strona.onmessage?.({ data: d })), strona: null, addEventListener() {} };
globalThis.self = watek;
await import('../dema/budowa-miasta/tuzTn.worker.js');
globalThis.Worker = class { constructor() { watek.strona = this; } postMessage(d) { (watek.onmessage ?? globalThis.onmessage)({ data: d }); } terminate() {} };
const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
const { rozpakujTnm } = await import('../dema/budowa-miasta/paczkaTn.js');
const buf = readFileSync(new URL(`${MODEL}-blisko.tnm`, KAT)), T = await rozpakujTnm(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
const lod = (nazwa) => {
  const g = new THREE.BufferGeometry(), n = T.pos.length / 3, a = (k, d, s) => g.setAttribute(k, new THREE.BufferAttribute(d, s)), wytnij = (od, s) => Float32Array.from({ length: n * s }, (_, i) => T.fl[7 * Math.floor(i / s) + od + (i % s)]);
  a('position', T.pos.slice(), 3); a('normal', T.nor.slice(), 3); a('uv', wytnij(0, 2), 2); a('_rola', wytnij(2, 2), 2); a('_par', wytnij(4, 3), 3); a('color', new Float32Array(n * 4).fill(0.5), 4); a('uv1', new Float32Array(n * 2), 2);
  g.setIndex(Array.from(T.idx)); return Object.assign(new THREE.Mesh(g), { name: nazwa });
};
mock.method(GLTFLoader.prototype, 'loadAsync', async () => { const scene = new THREE.Group(); scene.add(lod('lod0'), lod('lod1')); return { scene }; });
const { utworzBudynki } = await import('../dema/budowa-miasta/budynki3D.js');
const { doDomu, postojPrzedDomem, utworzCiagStrony, zDomu } = await import('../dema/budowa-miasta/ciagStrony.js');
const { utworzSiecPasow } = await import('../src/game/cityBuilder/agenciSiec.js');
const { CIAG } = await import('../src/game/cityBuilder/ciagBudowy.js');
const Wz = await import('../src/game/cityBuilder/wzrostBudowy.js');

const U = { uNoc: uniform(0), uZasilanie: uniform(1) };
/** Dom frontem do ulicy wzdłuż x: chodnik 5,5 m od ściany do krawężnika. */
const Y = -11.6 - 13 - 0.02, ulica = (wezly) => ({ wezly, krawedzie: wezly.slice(1).map((_, i) => ({ a: i, b: i + 1, klasa: 'ulica' })), ronda: [], strefy: [], budowle: [] });
const miasto = ulica([{ x: -400, y: Y }, { x: 400, y: Y }]), RAPORT = JSON.parse(readFileSync(new URL(`${MODEL}.json`, KAT)));
async function strona({ luk = null, droga = miasto, daleko = 1500 } = {}) {
  const siec = utworzSiecPasow(droga), uwagi = [], B = await utworzBudynki({ mat: { U }, katalog: { pierzeje: [], wieze: [], dzialki: [] }, tn1: true, druk: true, uwaga: (t) => uwagi.push(t) });
  await B.dolozBudowleTn([MODEL]);
  const b = { id: 'd1', klocek: 'x', model: MODEL, x: 0, y: 0, obrot: 0, ...(luk ? { luk } : {}) }, r = B.rzutDla(b), h = B.wysokoscDla(b);
  const S = { M: { S: siec, zamkniete: new Map(), budowy: [], A: {} }, ms: 0, predkosc: 1, W: Wz.utworzWzrost({ ziarno: 3, cytadela: { x: daleko, y: 0 } }), B, b, uwagi };
  Wz.zastosujZmiany(S.W, { dodane: [{ klucz: 's', typ: 'mieszkaniowa', budynki: [{ x: b.x, y: b.y, obrot: 0, dl: r.x1 - r.x0, gl: r.y1 - r.y0, h, rzad: 0, klocek: 'x', b }], sufit: 1 }] });
  Wz.ustawObrysyDruku(S.W, B.obrysDruku);
  S.C = utworzCiagStrony({ U, budynki: B, siec: () => siec, ruch: () => S.M, wzrost: () => S.W, wysokosc: () => 0, srodek: () => [0, 0], ludzie: () => 0.5, uwaga: (t) => uwagi.push(t), zegar: () => S.ms });
  S.zdarzenia = (ev) => { for (const e of ev) { if (e.i < 0) continue; if (e.typ === 'start') { assert.ok(!S.W.ciag || Math.abs(S.W.ciag.t0 - Wz.opisDruku(S.W, e.k, e.i).t0) < 1e-9, 'przewidziany początek druku '); B.drukuj(b, Wz.opisDruku(S.W, e.k, e.i)); B.zmien([b]); } else if (e.typ === 'koniec') { B.drukuj(b, null); B.zmien([b]); } } };
  S.krok = (dt, px = () => 40) => { S.ms += 1000 * dt / S.predkosc; S.zdarzenia(Wz.krok(S.W, dt)); S.C.klatka({ noc: 1, px }); };
  S.czekaj = async () => { for (let i = 0; i < 200 && !S.C.stats().wczytane.length; i++) await new Promise((ok) => setTimeout(ok, 5)); };
  /** Idzie do sekundy `t` ciągu. */
  const jest = (t) => { const q = S.C.stats().t; return q !== null && q >= t; };
  S.do = (t) => { for (let i = 0; i < 6000 && !jest(t); i++) S.krok(0.1); assert.ok(jest(t), `ciąg doszedł do ${S.C.stats().t} s, nie do ${t} s`); };
  S.rek = () => { const P = B.partie.get(MODEL); return P.pa.dane.slice(0, P.pa.rek); };
  S.widacDom = () => S.rek()[6] < 1e8;                 // rekord z odległym startem druku = domu w partii nie widać
  return S;
}

test('postój: na chodniku przed domem, jazda prawą stroną, z dala od latarni; bez ulicy nie ma ciągu', () => {
  const S = utworzSiecPasow(miasto), b = { id: 'a', x: 0, y: 0, obrot: 0 }, u = postojPrzedDomem(S, b, RAPORT);
  assert.ok(u && u.kier === -1 && u.krawedz > -17.7 && u.krawedz < -16.9 && u.y > u.krawedz + 2 && u.y < -14, JSON.stringify(u));
  const o = [0, 0, 0]; assert.ok(u.dojazd(0, o)); assert.ok(Math.abs(o[0] + Math.cos(o[2]) * u.naWozie - u.x) < 0.02 && Math.abs(o[1] - u.y) < 0.02);
  assert.ok(u.dojazd(-u.dojazdCzas + 0.1, o) && o[0] > 60 && o[1] < u.krawedz, 'przyjeżdża jezdnią');
  assert.equal(postojPrzedDomem(S, { ...b, obrot: Math.PI }, RAPORT), null);
  assert.equal(postojPrzedDomem(S, { ...b, y: 60 }, RAPORT), null);
  const bk = { ...b, obrot: 0.7, luk: { kappa: 1 / 300, yF: -11.6 } }; for (const [x, y] of [[0, -14], [25, -20], [-60, -11.6]]) { const p = zDomu(bk, x, y); doDomu(bk, p[0], p[1], 0, o); assert.ok(Math.abs(o[0] - x) < 1e-9 && Math.abs(o[1] - y) < 1e-9); }
});

test('cały ciąg: dom chowa się w partii, składa z części, wraca na próbę prądu i jest ciemny', async () => {
  const S = await strona(), { B, C } = S;
  C.ustaw(true); S.krok(0.6); await S.czekaj();
  assert.deepEqual(S.uwagi, []);
  S.do(-12); assert.ok(C.stats().bryly > 20 && !B.numerDruku('d1'), 'dźwigowy i ciężarówka są przed drukiem');
  S.do(1);
  assert.ok(S.W.ciag && !S.widacDom(), 'w druku rysuje go ciąg');
  assert.equal(S.M.zamkniete.size, 1, 'skrajny pas zamknięty na czas budowy');
  const plan = C.stats().plan, dom = () => C.grupa.children.filter((m) => /^ciąg:/.test(m.name));
  assert.equal(dom().length, 3); assert.ok(dom().every((m) => m.visible));
  const poz = dom().find((m) => m.name === 'ciąg: wyposażenie').geometry.attributes.position, zero = () => { let n = 0; for (let i = 0; i < poz.count; i++) if (!poz.array[3 * i] && !poz.array[3 * i + 1] && !poz.array[3 * i + 2]) n++; return n; };
  assert.equal(zero(), poz.count, 'w czasie druku nie ma ani jednego okna');
  S.do(plan.start + 12); const wPolowie = zero(); assert.ok(C.stats().wLocie >= 1);
  // pauza: nic się nie zmienia
  const przed = poz.array.slice(), w0 = poz.version; for (let i = 0; i < 5; i++) C.klatka({ px: () => 40 });
  assert.deepEqual(poz.array, przed);
  // z daleka drony i niesione elementy znikają
  const bryl = C.stats().bryly; C.klatka({ px: () => 1 }); assert.equal(C.stats().wLocie, 0); assert.ok(C.stats().bryly < bryl); C.klatka({ px: () => 40 });
  assert.ok(poz.version > w0);
  S.do(plan.zmontowane + 0.3);
  assert.ok(zero() < 40 && wPolowie >= zero());
  const wz = T.pos, zbior = new Set(); for (let i = 0; i < wz.length; i += 3) zbior.add(`${wz[i]},${wz[i + 1]},${wz[i + 2]}`);
  for (let i = 0; i < poz.count; i++) assert.ok(zbior.has(`${poz.array[3 * i]},${poz.array[3 * i + 1]},${poz.array[3 * i + 2]}`), 'każdy wierzchołek na swoim miejscu');
  assert.ok(!S.widacDom() && B.wDruku('d1'));
  S.do(plan.proba + 0.2);
  assert.ok(Wz.niewykonczony(S.W, 'd1') && !Wz.niewykonczony(S.W, 'd2') && S.W.ciag.gotowy > S.W.czas, 'przed końcem próby nikt się nie wprowadza');
  assert.ok(S.widacDom() && !B.wDruku('d1') && dom().every((m) => !m.visible), 'od próby prądu dom rysuje miasto');
  const kod = Math.floor(S.rek()[11] / 4); assert.ok(kod > 0, 'okna słuchają próby prądu');
  // 3×: czas gry próby mija, a mruganie idzie dalej w sekundach prawdziwych
  S.predkosc = 3; S.do(plan.poProbie + 0.5); assert.ok(!Wz.niewykonczony(S.W, 'd1')); assert.equal(Math.floor(S.rek()[11] / 4), kod, 'próba jeszcze trwa'); S.do(plan.poProbie + 7); assert.notEqual(Math.floor(S.rek()[11] / 4), kod); S.predkosc = 1;
  for (let i = 0; i < 400 && S.W.ciag; i++) S.krok(0.1);
  assert.equal(S.M.zamkniete.size, 0, 'po budowie pas jest otwarty');
  assert.ok(!S.W.ciag && !dom().length && C.stats().t === null && S.widacDom());
  const pusty = S.rek()[11]; assert.ok(pusty > 3, 'nikt nie mieszka: okna z kodem, nie po dawnemu');
  for (let i = 0; i < 15; i++) S.krok(0.1);
  assert.notEqual(S.rek()[11], pusty, 'mieszkańcy zapalają światła');
  // jeszcze raz: ten sam dom wraca na plac i znów dostaje ciąg
  assert.equal(C.jeszczeRaz()?.id, 'd1'); B.drukuj(S.b, null); B.zmien([], [S.b]);
  S.do(2); assert.ok(S.W.ciag && !S.widacDom());
  assert.deepEqual(S.uwagi, []);
});

test('zapis w środku, cofnięcie i zburzenie', async () => {
  const S = await strona(), { B, C } = S;
  C.ustaw(true); S.krok(0.6); await S.czekaj();
  S.do(5); const dawny = Wz.zapiszWzrost(S.W), plan = C.stats().plan;
  S.do(plan.start + 15); const zapis = JSON.parse(JSON.stringify(Wz.zapiszWzrost(S.W))), t = C.stats().t, poz = () => C.grupa.children.find((m) => m.name === 'ciąg: wyposażenie').geometry.attributes.position.array.slice();
  const obraz = poz();
  // nowa strona z zapisu: ten sam obraz w tej samej chwili, choć druk już się skończył i logika go nie pamięta
  const N = await strona(); N.W = Wz.wczytajWzrost(zapis); Wz.ustawObrysyDruku(N.W, N.B.obrysDruku); N.B.zmien([N.b]);
  N.C.klatka({ px: () => 40 }); assert.ok(!N.widacDom(), 'dom nie miga gotowy, zanim model się wczyta'); await N.czekaj(); N.C.klatka({ px: () => 40 });
  assert.equal(N.C.stats().t, t); assert.ok(N.B.wDruku('d1'), 'wnętrza mają numer druku');
  const p2 = N.C.grupa.children.find((m) => m.name === 'ciąg: wyposażenie').geometry.attributes.position.array;
  assert.ok(obraz.every((v, i) => Math.abs(v - p2[i]) < 1e-4), 'elementy w tych samych miejscach');
  // cofnięcie do chwili druku
  S.W = Wz.wczytajWzrost(dawny); Wz.ustawObrysyDruku(S.W, B.obrysDruku); S.B.drukuj(S.b, Wz.opisDruku(S.W, 's', 0)); C.klatka({ px: () => 40 });
  assert.ok(Math.abs(C.stats().t - 5) < 0.2); assert.ok(poz().every((v) => v === 0));
  // zburzenie w trakcie
  assert.equal(S.M.zamkniete.size, 1); S.W.strefy = {}; B.zmien([], [S.b]); C.klatka({ px: () => 40 }); assert.equal(S.M.zamkniete.size, 0, 'zburzony dom nie zostawia zamkniętego pasa');
  assert.ok(!S.W.ciag && !B.wDruku('d1') && C.stats().dom === undefined); assert.deepEqual(S.uwagi, []);
  // wyłączenie przełącznika w środku budowy zostawia gotowy dom
  N.C.ustaw(true); N.C.ustaw(false); assert.ok(!N.W.ciag && N.widacDom() && !N.B.wDruku('d1'));
});

test('drukarka ma blisko: czeka nad działką, aż dźwigowy i ciężarówka zrobią swoje', async () => {
  const S = await strona({ daleko: 250 }); S.C.ustaw(true); S.krok(0.6); await S.czekaj(); S.do(-1.5);
  const T = S.C.stats().plan, j = S.W.strefy.s.druk[0]; assert.ok(Math.abs(S.W.ciag.t0 - S.W.ciag.od - CIAG.wyprzedzenie) < 0.01 && j.tp === S.W.ciag.t0 && S.W.drukarki.some((d) => d.stan === 'druk'), JSON.stringify(T));
  assert.ok(S.W.drukarki.filter((d) => d.stan === 'druk').every((d) => !Wz.suwnicaDrukarki(S.W, d, S.W.czas).pracuje), 'dysza czeka zgaszona');
  S.do(2); assert.ok(S.B.numerDruku('d1').t0 === S.W.ciag.t0);
  S.do(T.proba + 0.3); assert.ok(S.widacDom());
});

test('dom na łuku ulicy: ciąg rusza, maszyny idą po łuku', async () => {
  const luk = { kappa: 1 / 400, yF: -11.6 }, wezly = Array.from({ length: 6 }, (_, i) => zDomu({ x: 0, y: 0, obrot: 0, luk }, (i - 2.5) * 100, Y - 3.05)).map(([x, y]) => ({ x, y }));
  const S = await strona({ luk, droga: ulica(wezly) });
  S.C.ustaw(true); S.krok(0.6); await S.czekaj(); S.do(7);
  assert.ok(S.C.stats().bryly > 20);
  const m = S.C.grupa.children.find((q) => q.name === 'budowa: maszyny ciągu budowy'), d = m.geometry.attributes.iCgA.data.array;
  assert.ok(d.slice(0, S.C.stats().bryly * 16).every(Number.isFinite));
});

test('materiał maszyn: poprawny WGSL, najwyżej osiem buforów wierzchołków; siatki domu mają ten sam układ co partie miasta', async () => {
  const S = await strona(); S.C.ustaw(true); S.krok(0.6); await S.czekaj(); S.do(12);
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext: () => null };
  const renderer = new THREE.WebGPURenderer({ canvas }), L = new THREE.DirectionalLight(), scena = new THREE.Scene(); renderer.hasFeature = () => false; scena.add(L);
  const m = S.C.grupa.children.find((q) => q.name === 'budowa: maszyny ciągu budowy'), b = renderer.backend.createNodeBuilder(m, renderer);
  b.scene = scena; b.camera = new THREE.PerspectiveCamera(); b.lightsNode = lights([L]); b.build();
  assert.ok(!/\bNaN\b|Infinity|undefined/.test(b.fragmentShader + b.vertexShader) && /iCgA/.test(b.vertexShader));
  const uklad = (g) => Object.entries(g.attributes).map(([k, a]) => `${k}:${(a.array ?? a.data.array).constructor.name}:${a.itemSize}:${a.normalized}:${a.offset ?? 0}:${a.data?.stride ?? 0}`).sort().join();
  const wzor = await S.C.stats() && S.C.grupa.children.filter((q) => /^ciąg:/.test(q.name)).map((q) => uklad(q.geometry));
  assert.equal(new Set(wzor).size, 1);
});

test('modele maszyn: bez nowych modeli w zestawie rysują się bryły, a partia pojazdów zostaje pusta', async () => {
  const { utworzMaszyny3D } = await import('../dema/budowa-miasta/ciagModele.js');
  const P = { nr: { ciezarowka: 0 }, M: [], rek: new Float32Array(64), zywe: new Uint8Array(4), dodaj() { throw new Error('nie teraz'); }, usun() {} }, m = utworzMaszyny3D({ pojazdy: () => P, uwaga: assert.fail });
  assert.equal(m.jest(), false); await m.wczytaj(); m.start({}, {}, 0); assert.equal(m.klatka(1), false); m.koniec();
});

const ROBOTY = new URL('../dema/pojazdy-miasta/modele/roboty.json', import.meta.url), PLAN = new URL('../dema/pojazdy-miasta/planRuchu.js', import.meta.url), saModele = existsSync(PLAN) && /kontenerRama/.test(readFileSync(ROBOTY, 'utf8'));
test('modele maszyn: kontener przechodzi z wozu na chwytaki i na ziemię bez skoku, po ciągu partia jest pusta', { skip: saModele ? false : 'modeli maszyn budowy nie ma jeszcze w zestawie' }, async () => {
  const { utworzMaszyny3D } = await import('../dema/budowa-miasta/ciagModele.js'), { polaczZestawy, rozlozModele, utworzPojazdy } = await import('../dema/pojazdy-miasta/pojazdy3D.js'), { REKORD } = await import('../dema/pojazdy-miasta/dane.js');
  const { ulozCiag } = await import('../src/game/cityBuilder/ciagBudowy.js'), { podzielDom } = await import('../src/game/cityBuilder/wyposazenieDomu.js'), planRuchu = await import(PLAN.href);
  const w = (n) => { const b = readFileSync(new URL(`${n}.bin`, ROBOTY)); return rozlozModele(JSON.parse(readFileSync(new URL(`${n}.json`, ROBOTY))), b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
  const P = utworzPojazdy({ modele: polaczZestawy(w('pojazdy'), w('roboty')), pojemnosc: 20 }), m = utworzMaszyny3D({ pojazdy: () => P, planRuchu, uwaga: assert.fail });
  const C = ulozCiag({ podzial: podzielDom({ pos: T.pos, rola: (i) => T.fl[7 * i + 2], idx: T.idx, paleta: RAPORT.paleta, h0: RAPORT.h0, hp: RAPORT.hp, kondygnacje: 5 }), druk: 8, h0: RAPORT.h0, hp: RAPORT.hp, kondygnacje: 5 });
  m.start(C, { x: 0, y: 0, obrot: 0 }, 0); const o = m.stan().s.kont[0] * REKORD; let p = null;
  for (let t = C.t.postoj - 1; t < C.t.rusza; t += 1 / 60) { assert.ok(m.klatka(t)); const v = [...P.rek.slice(o, o + 3)]; if (p) assert.ok(Math.hypot(v[0] - p[0], v[1] - p[1], v[2] - p[2]) < 0.05, `skok przy ${t.toFixed(2)}`); p = v; }
  m.koniec(); assert.equal(P.ile, 0);
});
