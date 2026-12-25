// Obraz wież ringu (src/3d/wieze21) bez karty: składanie kul górnych i dolnych, listy i budżet w całym mieście, poziomy bez dziur, płynny obrót między krokami,
// WGSL z budowy three i rysunek na atrapie urządzenia. Umowa: docs/nowa-gra/KONTRAKT-ksztalt-lewej-strony.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import * as T from 'three/webgpu';
import { uniform } from 'three/tsl';
import '../src/3d/tsl/pamiecTypow.js';
import { atrapaGpu } from './helpers/atrapaGpu.mjs';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';
import { BUDZET_MODELI, zestawWiez } from './helpers/zestawWiez.mjs';
import { planOrbity21 } from '../src/game/ringStocznia/orbita21.js';
import { RODZAJE_WIEZ, wiezeOrbity21 } from '../src/game/ringStocznia/wieze21.js';
import { ustawPrzerwe21 } from '../src/game/tor21/przerwa21.js';
import { blachaTN } from '../src/3d/ringStocznia/mapyStoczni.js';
import { mapaTechnikiTN } from '../src/3d/ringStocznia/technikaTN.js';
import { PAS } from '../src/3d/lewa21/material.js';
import { WARIANT_INSTANCJI } from '../src/3d/rozgrzewka.js';
import { CZESC, KROTNOSC, MODELE_WIEZ, POLA_CZESCI, PROMIEN_MODELU, zlozPunkt } from '../src/3d/wieze21/czesci.js';
import { PROGI_WIEZ, ZAR, wczytajWieze } from '../src/3d/wieze21/wieze3D.js';
import { zbierzCele, buforCelow } from '../src/gra/wieze21/cele.js';
import { modulWiez } from '../src/gra/wieze21/modul.js';
import { modulStoczni } from '../src/gra/stocznia/modul.js';
import { rysujPodklad } from '../src/ui/radar3d/podklad.js';
import { ustawRzut } from '../src/ui/radar3d/rzut.js';
import { ustawKadr, utworzWejscie } from '../src/ui/radar3d/wejscie.js';

const HALA = { lukL: 9800, os: 6500, szerWnetrza: 3080 }, SLONCE = { x: -5e8, y: 3e8 };
const ring = (R) => { const p = planOrbity21({ x: 3e6, y: -2e6, R }, SLONCE, HALA), o = p.orbita; ustawPrzerwe21(o); return { o, S: p.srodek, W: wiezeOrbity21(o) }; };
const { o, S, W } = ring(6371000), K = o.krok, POCZATEK = { x: S.x + 9e5, y: S.y - 7e5 }, slonce = uniform(new T.Vector3(.5, .4, .756).normalize());
const zbuduj = (q = {}) => wczytajWieze({ orbita: o, wieze: W, uklad: { srodekRingu: S, poczatek: POCZATEK }, slonce, alfa: .117, arkusz: blachaTN(), technika: mapaTechnikiTN(), zestaw: zestawWiez(), ...q });
const O = await zbuduj(), n = W.kule.length;
/** Stan wież bez decyzji: każda kula stoi tam, gdzie każe test. */
const stan = { KAT: new Float32Array(n), POCHYL: new Float32Array(n), KAT0: new Float32Array(n), POCHYL0: new Float32Array(n), TRYB: new Uint8Array(n).fill(1)};
/** Oko w osiach ringu: droga, bok, wysokość; kierunek patrzenia (wzdłuż lotu, ku kosmosowi, w górę). */
function kadr(Q, s, bok, z, k = [1, 0, -.25], wiersze = 1080, ulamek = .5) {
  const a = o.kat - s / o.r, R = o.r + bok, ca = Math.cos(a), sa = Math.sin(a), l = k ? Math.hypot(...k) : 1, oko = { x: S.x + R * ca, y: S.y + R * sa, z };
  Q.pozycja(oko, ulamek, 100, true, k && { przod: [(k[0] * sa + k[1] * ca) / l, (-k[0] * ca + k[1] * sa) / l, k[2] / l], fov: 50, aspect: 16 / 9, viewH: wiersze }); return oko;
}
const KADRY = [['start', -17974, 19100, 1500, [0, -1, -.13]], ['po skręcie', -21500, 60, 1500, [1, 0, -.27]], ['kanał km 121', 121000, 0, 700, [1, .35, -.1]], ['kanał km 165, pod prąd', 165000, 0, 700, [-1, .35, -.1]], ['z góry', 125000, 6000, 9500, [.1, .2, -1]], ['spod ringu', 125000, 9000, -8000, [.6, -.2, 1]], ['róg z bliska', 112000, 13000, 500, [0, -1, -.4]], ['brama z bliska', 144900, 17000, 0, [0, -1, 0]], ['orbita 130 km', 120000, 15000, 130000, [.45, 0, -1]], ['orbita 335 km', 120000, 15000, 330000, [.1, 0, -1]]];

test('każda wieża ma basztę i dwie takie same kule, u góry i u dołu, a żadna część nie wypada z listy', () => {
  assert.equal(O.stan.wieze, W.wieze.length); assert.equal(O.czesci.filter((q) => q.rodzaj === CZESC.baszta).length, W.wieze.length); assert.equal(O.czesci.filter((q) => q.rodzaj >= CZESC.kula).length, n); assert.deepEqual(O.stan.braki, []);
  assert.deepEqual(Object.keys(BUDZET_MODELI).sort(), [...MODELE_WIEZ].sort());
  for (const w of W.wieze) { const swoje = O.czesci.filter((q) => W.wieze[q.wieza] === w && q.rodzaj === CZESC.kula && q.db === 0 && q.ds === 0), zs = RODZAJE_WIEZ[w.rodzaj].zs; assert.equal(swoje.length, 2, w.id); assert.deepEqual(swoje.map((q) => q.strona).sort(), [-1, 1]); assert.equal(swoje[0].model, swoje[1].model); assert.ok(Math.abs((swoje[0].z + swoje[1].z) / 2 - zs) < 1e-6, w.id + ': kule nie są odbite względem płaszczyzny ringu'); assert.equal(W.kule[swoje[0].gora].strona, 'gora'); assert.equal(W.kule[swoje[0].gora + 1].strona, 'dol'); }
  for (const q of O.czesci) if (q.kula >= 0) assert.ok(Math.abs(q.skala * PROMIEN_MODELU[q.model] - W.kule[q.kula].R) < 1e-9);
});

test('Planeta 21: ta sama lista z jej układu, bez braków w locie wzdłuż miasta', async () => {
  const q = ring(5675000), P = await wczytajWieze({ orbita: q.o, wieze: q.W, uklad: { srodekRingu: q.S, poczatek: POCZATEK }, slonce, alfa: .1, arkusz: blachaTN(), technika: mapaTechnikiTN(), zestaw: zestawWiez() }); assert.ok(q.W.wieze.length > 80 && P.stan.wieze === q.W.wieze.length);
  for (let s = -60000; s < 305000; s += 7000) { const a = q.o.kat - s / q.o.r; P.pozycja({ x: q.S.x + q.o.r * Math.cos(a), y: q.S.y + q.o.r * Math.sin(a), z: 800 }, .5, 1, true, null); assert.equal(P.stan.brak, 0); assert.ok(P.stan.rysunki === 3 && P.stan.trojkaty > 10000, `s ${s}`); } P.dispose();
});

test('składanie: szczelina kuli patrzy w kierunku ze stanu, dolna kula to górna do góry nogami, a jarzmo nie podnosi się razem z nią', () => {
  for (const q of O.czesci.filter((c) => c.kula >= 0 && c.wieza < 12)) for (const [a, e] of [[0, 0], [1.1, .7], [-2.6, -.4], [3.1, 1.4]]) {
    const R = PROMIEN_MODELU[q.model], w = zlozPunkt(q, a, e, 0, 1.25 * R, 0).map((v) => v / (1.25 * R * q.skala)), jarzmo = q.rodzaj === CZESC.jarzmo, ce = jarzmo ? 1 : Math.cos(e), se = jarzmo ? 0 : Math.sin(e);
    assert.ok(Math.hypot(w[0] - Math.sin(a) * ce, w[1] - Math.cos(a) * ce, w[2] - se) < 1e-9, `${q.model} ${q.strona}: ${w}`);
    const gora = zlozPunkt(q, a, 0, 0, 0, R); assert.ok(Math.abs(gora[2] - q.strona * R * q.skala) < 1e-6, 'góra modelu dolnej kuli patrzy w dół');
    // obrót, nie lustro: wyznacznik dodatni, więc trójkąty zostają licem na zewnątrz
    const [x, y, z] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map((v) => zlozPunkt(q, a, e, ...v)), det = x[0] * (y[1] * z[2] - y[2] * z[1]) - x[1] * (y[0] * z[2] - y[2] * z[0]) + x[2] * (y[0] * z[1] - y[1] * z[0]); assert.ok(Math.abs(det - q.skala ** 3) < 1e-9);
  }
});

test('budżet: listy wystarczają w każdym kadrze i na każdym przęśle, trójkąty, rysunki i pamięć mieszczą się w umowie', () => {
  let naj = 0; O.krok(stan, 1);
  for (const [nazwa, s, b, z, k] of KADRY) for (const wiersze of [1080, 1600]) { kadr(O, s, b, z, k, wiersze); assert.equal(O.stan.brak, 0, `${nazwa}: zabrakło ${O.stan.brak}`); assert.ok(O.stan.rysunki <= 4 && O.stan.rysunki > 0, `${nazwa}: ${O.stan.rysunki} rysunków`); assert.ok(O.stan.trojkaty < 180000, `${nazwa}: ${O.stan.trojkaty}`); if (wiersze === 1080) console.log(`# ${nazwa}: ${(O.stan.trojkaty / 1e3).toFixed(0)} tys. trójkątów, ${O.stan.kawalki} kawałków`); }
  for (let k = -40; k < 165; k++) { kadr(O, (k + .5) * K, 9000, 600, null); assert.equal(O.stan.brak, 0); naj = Math.max(naj, O.stan.trojkaty); } console.log(`# bez odsiewu kadrem najwięcej ${(naj / 1e3) | 0} tys. trójkątów`); assert.ok(naj < 230000, String(naj));
  kadr(O, 5676000, 0, 600); assert.equal(O.stan.rysunki, 0, 'po drugiej stronie planety nic się nie rysuje'); assert.ok(O.siatki.every((m) => !m.visible)); kadr(O, 100000, 0, 900000); assert.equal(O.stan.rysunki, 0);
  console.log(`# na karcie ${(O.stan.bajty / 1048576).toFixed(2)} MB`); assert.ok(O.stan.bajty < 9 * 1048576);      // obrysy mają osobne wierzchołki na każdy trójkąt; prawdziwy zestaw sprawdza ostatni test
});

test('poziomy: część w kadrze ma jedną całą postać albo dwie sąsiednie w pasie progu', () => {
  const nazwy = new Map([...O.biblioteka.zakres].map(([k, [a]]) => [a, k]));
  for (const [s, b, z] of [[112000, 13000, 500], [141000, 9000, 2000], [60000, 0, 700]]) {
    kadr(O, s, b, z, null); const wg = new Map();
    for (const r of [O.listy.rBryly, O.listy.rProg]) for (let i = 0; i < r.l.ile; i++) { const od = r.l.d[2 * i] & 0xffffff, nr = r.l.d[2 * i + 1], klucz = nazwy.get(od); if (!klucz) continue; const cz = nr & 0xffff, p = nr >> 16; assert.equal(klucz, O.czesci[cz].model + 'z' + p); if (!wg.has(cz)) wg.set(cz, []); wg.get(cz).push([p, r === O.listy.rProg]); }
    let par = 0; for (const [cz, l] of wg) { l.sort((x, y) => x[0] - y[0]); for (let i = 1; i < l.length; i++) { assert.equal(l[i][0], l[i - 1][0] + 1, O.czesci[cz].model); assert.ok(l[i][1] && l[i - 1][1], 'para bez szumu'); par++; } }
    assert.ok(wg.size > 300 && par > 0, `${wg.size} części, ${par} par`);
    // próg zgadza się z odległością: część, której bryła mija próg, ma obie postacie
    for (const [cz, l] of wg) { const q = O.czesci[cz], a = o.kat - q.s / o.r, d = Math.hypot((o.r + q.bok) * Math.cos(a) - O.oko.x, (o.r + q.bok) * Math.sin(a) - O.oko.y, q.z - z), bl = PROGI_WIEZ.blisko * O.oko.q * KROTNOSC[q.model]; if (q.rodzaj >= CZESC.kula && Math.abs(d - bl) < bl * PAS) assert.ok(l.length >= 2 || l[0][0] === 1); }
  }
});

test('obrót: karta dostaje początek i koniec kroku, krótszą drogą, a żar szczeliny rośnie bez skoków', () => {
  const Q = O.bufory.katy; stan.TRYB.fill(1); stan.KAT0.fill(3.1); stan.KAT.fill(-3.1); stan.POCHYL0.fill(.1); stan.POCHYL.fill(.2); O.krok(stan, 2);
  for (const i of [0, 7, n - 1]) { assert.ok(Math.abs(Q[8 * i] - 3.1) < 1e-6); assert.ok(Math.abs(Q[8 * i + 1] - (2 * Math.PI - 6.2)) < 1e-5, 'kula obraca się krótszą drogą'); assert.ok(Math.abs(Q[8 * i + 3] - .1) < 1e-6); }
  // żar rośnie płynnie: koniec jednego kroku jest początkiem następnego
  stan.TRYB[0] = 3; let pop = null, t = 2; for (let k = 0; k < 90; k++) { O.krok(stan, t += 1 / 60); if (pop !== null) assert.ok(Math.abs(Q[4] - pop) < 1e-6); assert.ok(Math.abs(Q[5]) <= ZAR.tempo / 60 + 1e-6); pop = Q[4] + Q[5]; } assert.ok(Math.abs(pop - ZAR.stany[3]) < 1e-5);
  O.krok(stan, 1); assert.equal(Q[5], 0, 'F9: czas się cofnął, żar czeka'); stan.TRYB.fill(1);
  kadr(O, 121000, 0, 700, [1, .3, 0], 1080, .25); assert.equal(O.uniformy.alfa.value, .25); const w = O.stan.przebudowy; kadr(O, 121000, 0, 700, [1, .3, 0], 1080, .75); assert.equal(O.uniformy.alfa.value, .75); assert.equal(O.stan.przebudowy, w, 'sam obrót kul nie przebudowuje list');
});

test('miejsca: część na karcie stoi tam, gdzie w układzie, z dokładnością do centymetrów, także po zmianie początku', () => {
  const d = O.bufory.czesci; for (const s of [-60000, 121000, 300000]) { kadr(O, s, 0, 700, null); for (let i = 0; i < O.czesci.length; i += 13) { const q = O.czesci[i], a = o.kat - q.s / o.r, j = i * POLA_CZESCI; if (Math.abs(q.s - s) > 60000) continue; assert.ok(Math.hypot(d[j] + O.oko.x0 - (o.r + q.bok) * Math.cos(a), d[j + 1] + O.oko.y0 - (o.r + q.bok) * Math.sin(a)) < .02); } }
});

/** Zmienne WGSL czytane, zanim na pewno dostały wartość (także przypisane tylko w jednej gałęzi `if`): three buduje je bez błędu, a karta czyta zera (pułapki 36 i 39). */
function nieprzypisane(src) {
  const zle = [], stos = [{ m: new Set(), g: [] }], jest = (v) => stos.some((s) => s.m.has(v));
  for (const line of src.slice(src.indexOf('// code')).split('\n')) {
    const t = line.trim(); if (/^var /.test(t)) continue;
    if (t.startsWith('}')) { const s = stos.pop(); s.g.push(s.m); if (/^} else/.test(t)) { stos.push({ m: new Set(), g: s.g, inny: !/if/.test(t) }); continue; } if (s.inny) for (const v of s.g[0]) if (s.g.every((q) => q.has(v))) stos.at(-1).m.add(v); continue; }
    const lhs = t.match(/^(nodeVar\d+)(\.\w+)? = /), rhs = lhs ? t.slice(t.indexOf('=') + 1) : t; for (const m of rhs.matchAll(/\bnodeVar\d+\b/g)) if (!jest(m[0])) zle.push(m[0] + ': ' + t.slice(0, 120)); if (lhs) stos.at(-1).m.add(lhs[1]);
    if (t.endsWith('{')) stos.push({ m: new Set(), g: [], inny: false });
  }
  return zle;
}

const A = atrapaGpu(), renderer = new T.WebGPURenderer({ canvas: A.kanwa, device: A.device, context: A.kontekst }); await renderer.init();
test('materiały: WGSL się buduje i mieści w limitach karty', () => {
  for (const m of O.siatki) {
    const b = renderer.backend.createNodeBuilder(m, renderer), t0 = performance.now(); b.scene = new T.Scene(); b.camera = new T.PerspectiveCamera(); b.material = m.material; b.context.material = m.material; b.build(); const v = b.vertexShader, f = b.fragmentShader, nazwa = m.material.name; assert.deepEqual([...nieprzypisane(v), ...nieprzypisane(f)], [], nazwa); console.log(`# ${nazwa}: ${(f.length / 1024).toFixed(0)} KB, budowa ${(performance.now() - t0) | 0} ms`);
    assert.ok(!/\bNaN\b|\bInfinity\b|undefined/.test(v + f), nazwa); for (const kod of [v, f]) { assert.ok((kod.match(/var<uniform>/g) || []).length <= 12, nazwa); assert.ok((kod.match(/var<storage/g) || []).length <= 8, nazwa); assert.ok((kod.match(/: texture_/g) || []).length <= 16, nazwa); }
    for (const [, a, c] of (v + f).matchAll(/smoothstep\( (-?[\d.]+), (-?[\d.]+),/g)) assert.ok(+a < +c || +a === .16, `${nazwa}: smoothstep(${a}, ${c})`);      // .16 → −.22 ma `sterowniaTN`
    assert.ok(new Set(b.getAttributesArray().map((a) => a.name)).size <= 8, nazwa); assert.ok(new Set([...v.matchAll(/@location\( ?(\d+) ?\)[^,;]*:/g)].map((q) => q[1])).size <= 16, nazwa);
  }
});

test('rysunek na atrapie: po rozgrzewce żaden kadr nie tworzy pipeline’u, a kopie siatek znikają ze strony', () => {
  const potoki = []; for (const nazwa of ['createRenderPipeline', 'createRenderPipelineAsync']) { const f = A.device[nazwa]; A.device[nazwa] = (d) => { potoki.push(d.label); return f.call(A.device, d); }; }
  const scena = new T.Scene(), grupa = new T.Group(), kam = new T.PerspectiveCamera(50, 16 / 9, 1, 1e7); grupa.position.set(POCZATEK.x, POCZATEK.y, 0); grupa.add(...O.siatki); scena.add(grupa); kam.up.set(0, 0, 1);
  for (const m of O.siatki) { m.visible = true; WARIANT_INSTANCJI.apply(m); for (const [nazwa, a] of Object.entries(m.geometry.attributes)) assert.notEqual((a.data ?? a).usage, T.DynamicDrawUsage, m.name + ' ' + nazwa); }
  kam.position.set(S.x + 6e6, S.y, 0); kam.updateMatrixWorld(true); renderer.render(scena, kam); const po = potoki.length; assert.equal(potoki.filter((q) => q?.includes('Wieże ringu')).length, 3, potoki.join(', ')); assert.equal(O.oddajKopie(renderer), true); assert.equal(O.bufory.a, null);
  let t = 10; for (const [, s, b, z, k] of KADRY) for (let i = 0; i < 3; i++) { O.krok(stan, t += 1 / 60); const oko = kadr(O, s + i * 90, b, z, k); kam.position.set(oko.x, oko.y, oko.z); kam.lookAt(oko.x, oko.y, oko.z - 1); kam.updateMatrixWorld(true); grupa.updateMatrixWorld(true); renderer.render(scena, kam); }
  assert.equal(potoki.length, po, 'pipeline w biegu: ' + potoki.slice(po)); assert.deepEqual(A.zle, []);
});

test('bez śmieci w pamięci: lot wzdłuż muru z krokiem stanu w każdej klatce', async () => {
  const oko = { x: 0, y: 0, z: 700 }, cam = { przod: [0, 0, 0], fov: 50, aspect: 16 / 9, viewH: 1080 }; let nr = 0;
  const klatka = (i) => { const k = o.kat - (112000 + (i % 400) * 40) / o.r; oko.x = S.x + o.r * Math.cos(k); oko.y = S.y + o.r * Math.sin(k); cam.przod[0] = Math.sin(k); cam.przod[1] = -Math.cos(k); cam.przod[2] = -.05; O.krok(stan, 20 + nr++ / 60); O.pozycja(oko, .5, 100, true, cam); };
  for (let i = 0; i < 600; i++) klatka(i); const lim = 60 * 1200, b = await untilSteady(() => allocatedBytes(klatka, 60), (v) => v < lim, { warm: () => { for (let i = 0; i < 60; i++) klatka(i); }, rounds: 25 }); console.log(`# ${Math.round(b / 60)} B na klatkę`); assert.ok(b < lim, `${Math.round(b / 60)} B na klatkę`);
});

/** Okręt lustra fizyki w osiach ringu; prędkość [m/s] wzdłuż lotu, ku kosmosowi i w górę. */
const u = { X: S.x + 6.3e6, Y: S.y - 4e5 };
function okret(id, strona, s, bok, z, v = [0, 0, 0], q = {}) { const a = o.kat - s / o.r, R = o.r + bok, c = Math.cos(a), d = Math.sin(a); return { id, strona, dzialajacy: true, d: { klucz: 'fregata-mars', promien: 500 }, model: { bodies: [{ pos: { x: S.x + R * c - u.X, y: S.y + R * d - u.Y, z }, vel: { x: v[0] * d + v[1] * c, y: -v[0] * c + v[1] * d, z: v[2] } }] }, ...q }; }

test('cele: tylko działający wrogowie, w osiach ringu, z prędkością; gracz i sojusznik nigdy', () => {
  const gracz = okret(1, 'gracz', 120000, 13000, 0), lista = [gracz, okret(2, 'tn', 121000, 14000, 0), okret(3, 'piraci', 119000, 15000, -3000, [120, -40, 7]), okret(4, 'neutralny', 120000, 14000, 0), okret(5, 'piraci', 120000, 14000, 0, [0, 0, 0], { dzialajacy: false }), okret(6, 'piraci', 120000, 14000, 0, [0, 0, 0], { zniszczony: true }), okret(7, 'piraci', 120000, 900000, 0)], wy = buforCelow();
  assert.equal(zbierzCele(lista, gracz, o, S, u, wy), 1); assert.equal(wy[0], 3); for (const [i, v, d] of [[1, 119000, .01], [2, 15000, .01], [3, -3000, .01], [4, 120, .5], [5, -40, .1], [6, 7, 1e-9]]) assert.ok(Math.abs(wy[i] - v) < d, `${i}: ${wy[i]} zamiast ${v}`);
});

test('moduł gry: wieże patrolują, prowadzą wrogiego okrętu, a radar dostaje ich miejsca w układzie gry', async () => {
  const bylo = [modulStoczni.uklad, modulStoczni.obraz], grupa = new T.Group(), gracz = okret(1, 'gracz', 121000, 13000, 0), wrog = okret(9, 'piraci', 125000, 12000, 6000), fiz = { czas: 0, gracz, okrety: [gracz] }, uwagi = [], wpisy = [];
  const ctx = { fiz, u, okno: { W: 1920, H: 1080 }, Core3D: { pxScale: 1, renderer: null, warmup: { add: (w) => { wpisy.push(w); return { promise: Promise.resolve() }; } } }, zglos: (t) => uwagi.push(t) };
  modulStoczni.uklad = { droga: { orbita: o }, srodekRingu: S, poczatek: POCZATEK, alfaSlonca: .117 }; modulStoczni.obraz = { grupa, U: { slonce } };
  try {
    modulWiez.wczytaj = async () => ({ wczytajWieze: (q) => wczytajWieze({ ...q, zestaw: zestawWiez() }) }); await modulWiez.start(ctx); await null; assert.deepEqual(uwagi, []); assert.equal(grupa.children.length, 3); assert.equal(wpisy.length, 1); assert.equal(wpisy[0].variant, WARIANT_INSTANCJI);
    const H = modulWiez.hak(ctx), a = o.kat - 121000 / o.r, cam = { position: { x: S.x + (o.r + 15000) * Math.cos(a), y: S.y + (o.r + 15000) * Math.sin(a), z: 3000 }, przod: [-Math.cos(a), -Math.sin(a), -.2], fov: 50, aspect: 16 / 9 }, t = { cam, alpha: .5, dtGry: 1 / 60 };
    const graj = (sekund) => { for (let i = 0; i < sekund * 60; i++) { fiz.czas += 1 / 60; modulWiez.poKrokuFizyki(ctx); } modulWiez.poKamerze(ctx, t); };
    graj(2); assert.equal(modulWiez.obraz.stan.widoczny, true); const nr = 'M65:G', k0 = H.kula(nr); assert.equal(k0.tryb, 1, 'patrol'); assert.equal(H.stan().cele, 0); assert.ok(H.stan().tryby[0] > 100, 'dalekie wieże śpią');
    const przed = modulWiez.obraz.uniformy.alfa.value; assert.equal(przed, .5); t.dtGry = 0; modulWiez.poKamerze(ctx, t); assert.equal(modulWiez.obraz.uniformy.alfa.value, 1, 'pauza stoi na końcu kroku'); t.dtGry = 1 / 60;
    fiz.okrety.push(wrog); graj(30); const k = H.kula(nr); assert.ok(k.tryb >= 2, `kula ${nr} nie prowadzi celu, tryb ${k.tryb}`); assert.equal(k.cel, 9); const w = W.kule[k.nr], kat = Math.atan2(125000 - w.s, 12000 - w.bok) * 180 / Math.PI, pochyl = Math.atan2(6000 - w.z, Math.hypot(125000 - w.s, 12000 - w.bok)) * 180 / Math.PI; assert.ok(Math.abs(k.kat - kat) < 1 && Math.abs(k.pochyl - pochyl) < 1, `${k.kat}, ${k.pochyl} zamiast ${kat}, ${pochyl}`); assert.ok(H.stan().tryby[3] > 0);
    fiz.okrety.pop(); graj(8); assert.equal(H.kula(nr).cel, -1); H.cel({ s: 122000, bok: 16000, z: 2000 }); graj(1); assert.equal(H.stan().cele, 1); H.cel();
    const R = ctx.wiezeRadaru; assert.equal(R.length / 3, W.wieze.filter((q) => q.rodzaj !== 'molo').length); const b = o.kat - W.wieze[0].s / o.r; assert.ok(Math.abs(R[0] - (S.x + (o.r + W.wieze[0].bok) * Math.cos(b))) < .01 && Math.abs(R[1] + S.y + (o.r + W.wieze[0].bok) * Math.sin(b)) < .01 && R[2] === 1);
  } finally { [modulStoczni.uklad, modulStoczni.obraz] = bylo; modulWiez.obraz = null; }
});

test('radar: wieże to małe kropki na obrysie ringu, mur znika przy dużym zasięgu, a poza dyskiem nic się nie rysuje', () => {
  const we = utworzWejscie(), kropki = [], ctx = { beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, fill() {}, stroke() {}, arc(x, y, r) { kropki.push([x, y, r]); } }, wieze = []; ustawKadr(we.kadr, 315, 173, 1); const r = ustawRzut(we.kadr);
  for (const w of W.wieze) if (w.rodzaj !== 'molo') { const a = o.kat - w.s / o.r, R = o.r + w.bok; wieze.push(S.x + R * Math.cos(a), -S.y - R * Math.sin(a), w.rodzaj === 'rog' ? 1 : 0); }
  const a = o.kat - 121000 / o.r; we.okret.x = S.x + o.r * Math.cos(a); we.okret.y = -S.y - o.r * Math.sin(a); we.teren.pierscienie.push({ id: 'terra-nova', x: S.x, y: -S.y, rWew: o.r - 22100, rZew: o.r + 11800, kanal: null, wieze: Float64Array.from(wieze) });
  const ile = (zasieg) => { kropki.length = 0; we.zasieg = zasieg; rysujPodklad(ctx, r, we, 1, 0, 1); for (const [x, y, b] of kropki) assert.ok(x > 0 && x < 315 && y > 0 && y < 173 && b < 4); return kropki.length; };
  const bliskie = W.wieze.filter((w) => w.rodzaj !== 'molo' && Math.hypot(w.s - 121000, w.bok) < 19000).length; assert.ok(Math.abs(ile(20000) - bliskie) <= 1, `${ile(20000)} kropek, wież ${bliskie}`); assert.equal(ile(5000), 0); const szeroko = ile(60000); assert.ok(szeroko > 3 && szeroko < 20, String(szeroko)); assert.ok(szeroko < W.wieze.filter((w) => w.rodzaj !== 'molo' && Math.abs(w.s - 121000) < 56000).length, 'mur powinien zniknąć');
});

const ZESTAW = new URL('../assets/terra-nova/wieze21/wieze21.json', import.meta.url);
test('zestaw z gry: wszystkie modele, właściwe zero i osie, budżet trójkątów i pamięci', { skip: existsSync(ZESTAW) ? false : 'modele jeszcze się robią' }, async () => {
  const stare = globalThis.fetch; globalThis.self ??= globalThis; globalThis.fetch = async (u) => { try { return new Response(readFileSync(u)); } catch { return new Response('', { status: 404 }); } };
  let Q; const zle = []; try { Q = await zbuduj({ zestaw: undefined }); } finally { globalThis.fetch = stare; }
  assert.deepEqual(Q.stan.braki, []); const { wczytane } = Q; assert.ok(wczytane.size >= MODELE_WIEZ.length);
  for (const [id, m] of wczytane) {
    if (!BUDZET_MODELI[id]) continue; const p = m.poziomy[0].pudlo, R = PROMIEN_MODELU[id], tr = m.poziomy.map((g) => g?.trojkaty ?? 0); BUDZET_MODELI[id].forEach((b, i) => { if (tr[i] > b * 1.05 + 30) zle.push(`${id}: poziom ${i} ma ${tr[i]} trójkątów, wolno ${b}`); }); if (tr[0] < tr[1] || tr[1] < tr[2]) zle.push(`${id}: poziomy ${tr}`);
    if (R && !id.startsWith('jarzmo')) { if (Math.abs(p[4] / R - 1.25) > .03) zle.push(`${id}: czoło klina na ${(p[4] / R).toFixed(2)} R`); if (Math.max(-p[0], p[3], -p[2], p[5]) > 1.12 * R) zle.push(`${id}: szerzej niż kula`); }
    if (id.startsWith('baszta')) { const t = RODZAJE_WIEZ[id.slice(7)], dol = 2 * t.zs - t.podloga; if (p[5] > t.podloga + 40 || p[2] < dol - 40) zle.push(`${id}: wysokość ${p[2] | 0}…${p[5] | 0}`); if (id !== 'baszta-molo' && Math.max(-p[0], p[3]) > t.rk + 90) zle.push(`${id}: promień ${Math.max(-p[0], p[3]) | 0}`); }      // podpora wieży na molu sięga rogu mola
    for (const g of m.poziomy) if (g) for (let i = 3; i < g.kol.length; i += 4) if (Math.abs(g.kol[i] / 65535 - .35) < .012) { zle.push(id + ': okna mieszkań (.35)'); break; }
  }
  assert.deepEqual(zle, []); let naj = 0; for (const [nazwa, s, b, z, k] of KADRY) for (const wiersze of [1080, 1600]) { kadr(Q, s, b, z, k, wiersze); assert.equal(Q.stan.brak, 0, nazwa); naj = Math.max(naj, Q.stan.trojkaty); if (Q.stan.trojkaty > 90000) console.log(`# ${nazwa} ${wiersze}: ${(Q.stan.trojkaty / 1e3) | 0} tys.`); assert.ok(Q.stan.trojkaty < 180000, `${nazwa}: ${Q.stan.trojkaty}`); } let wszedzie = 0; for (let k = -36; k < 160; k++) for (const kier of [1, -1]) for (const [b, z, w] of [[0, 700, .3], [12500, 0, -.4], [9000, -6000, .1]]) { kadr(Q, (k + .5) * K, b, z, [kier, w, z < -1000 ? .4 : -.1], 1440); assert.equal(Q.stan.brak, 0); wszedzie = Math.max(wszedzie, Q.stan.trojkaty); } console.log(`# lot wzdłuż całego muru: najwięcej ${(wszedzie / 1e3) | 0} tys. trójkątów`); assert.ok(wszedzie < 180000, String(wszedzie));
  console.log(`# zestaw gry: najwięcej ${(naj / 1e3) | 0} tys. trójkątów, na karcie ${(Q.stan.bajty / 1048576).toFixed(2)} MB`); assert.ok(Q.stan.bajty < 4 * 1048576, `${Q.stan.bajty}`); Q.dispose();
});
