// Obraz dworców ringu (src/3d/dworzec21) bez karty: budżet kadrów, poziomy bez dziur, miejsca na łuku, tłum i zegary zgodne z rozkładem,
// WGSL z budowy three i rysunek na atrapie urządzenia. Reguła `dworzec-ringu`.
import './helpers/bezKarty.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three/webgpu';
import { uniform } from 'three/tsl';
import { atrapaGpu } from './helpers/atrapaGpu.mjs';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';
import { planOrbity21 } from '../src/game/ringStocznia/orbita21.js';
import { wczytajDworce21, PROGI_DWORCA } from '../src/3d/dworzec21/dworzec21.js';
import { PAS, POLA } from '../src/3d/dworzec21/material.js';
import { WARIANT_INSTANCJI } from '../src/3d/rozgrzewka.js';

globalThis.self ??= globalThis;
globalThis.fetch = async (u) => { try { return new Response(readFileSync(u)); } catch { return new Response('', { status: 404 }); } };
const HALA = { dlugosc: 1, gruboscBramy: 1, odRingu: 0, polowaObrysu: 1 }, SLONCE = { x: 5.9e7, y: 2.4e7 };
const plan = planOrbity21({ x: 3e6, y: -2e6, R: 5675000 }, SLONCE, HALA), o = plan.orbita, S = plan.srodek, POCZATEK = { x: S.x + 9e5, y: S.y - 7e5 };
const t0 = performance.now(), slonce = uniform(new T.Vector3(.4, .2, .89).normalize()), t = await wczytajDworce21({ orbita: o, uklad: { srodekRingu: S, poczatek: POCZATEK }, slonce, tarcza: SLONCE }), wczytanie = performance.now() - t0;
/** Oko w osiach ringu: droga s, bok od osi kanału, wysokość; kierunek patrzenia (wzdłuż lotu, ku kosmosowi, w górę). */
function kadr(s, bok, z, [a = 1, b = 0, c = -.1] = [], czas = 100, fov = 50) {
  const k = o.kat - s / o.r, R = o.r + bok, n = Math.hypot(a, b, c), oko = { x: S.x + R * Math.cos(k), y: S.y + R * Math.sin(k), z }, przod = [(a * Math.sin(k) + b * Math.cos(k)) / n, (-a * Math.cos(k) + b * Math.sin(k)) / n, c / n]; t.pozycja(oko, czas, true, { przod, fov, aspect: 16 / 9, wiersze: 1080 }); return { oko, przod };
}
const C = t.dworce.find((q) => q.d.id === 'TN-C'), partia = (n) => t.listy.partie.find((p) => p.mesh.name.endsWith(':' + n));

test('wczytanie: komplet części, pięć dworców, rozsądny czas', () => { assert.deepEqual(t.stan.braki, []); assert.equal(t.dworce.length, 5); console.log(`# wczytanie ${wczytanie | 0} ms, siatek ${t.siatki.length}`); });

test('budżet: w każdym kadrze list wystarcza, a trójkątów jest najwyżej 1,9 mln', () => {
  let naj = 0, gdzie = '', rys = 0, opis = ''; const widoki = [['kanał', -3400, 0, 500, [1, 0, -.12]], ['kanał środek', 0, 0, 500, [1, 0, -.12]], ['nad', 0, 0, 5200, [.5, 0, -1]], ['hala', 0, 1940, -640, [1, 0, 0]], ['galeria', 0, 1330, -1310, [1, -.3, -.1]], ['tarasy', 0, -2600, 900, [.6, .8, -.7]], ['peron', 200, -1390, -1365, [1, 0, 0]], ['molo', 1000, 4200, 300, [-.4, -1, -.3]], ['daleko', -40000, 0, 900, [1, 0, -.05]], ['bardzo daleko', -200000, 0, 3000, [1, 0, 0]]];
  for (const D of t.dworce) if (D.miejski) { for (const [s, b, z, k] of [[-430, 300, 105, [1, -.6, -.2]], [-120, -30, 13, [1, .2, 0]], [-3000, 3000, 2000, [1, -1, -.6]], [-20000, 6000, 6000, [1, -.3, -.25]]]) { kadr(D.s + s, D.d.bok + b, D.d.z + z, k); if (t.stan.trojkaty > naj) { naj = t.stan.trojkaty; gdzie = D.d.id; } assert.equal(t.stan.brak, 0); if (s > -5000) assert.ok(t.stan.pociagi >= 2 && t.stan.trojkaty > 9000, `${D.d.id}: ${t.stan.trojkaty} trójkątów`); console.log(`# ${D.d.id} ${s}: ${t.stan.trojkaty} trójkątów, rysunków ${t.stan.rysunki}, pasów ludzi ${t.stan.ludzie}`); } } else for (const [n, s, b, z, k] of widoki) for (const q of [k, [-k[0], k[1], k[2]]]) { kadr(D.s + s, D.d.brzegi.includes(1) ? b : Math.min(b, 0), z, q); if (t.stan.trojkaty > naj) { naj = t.stan.trojkaty; gdzie = D.d.id + ' ' + n; opis = t.listy.partie.filter((p) => p.l.ile && p.mesh.visible).map((p) => [p.mesh.name.split(':').slice(2).join(':'), p.l.ile, Math.round(p.l.ile * p.trojkaty / 1000)]).sort((a, b) => b[2] - a[2]).slice(0, 12).map((x) => x.join(' ')).join(', '); } rys = Math.max(rys, t.stan.rysunki); assert.equal(t.stan.brak, 0, `${D.d.id} ${n}: brak miejsca`); }
  console.log(`# najwięcej ${(naj / 1e6).toFixed(2)} mln trójkątów (${gdzie}), rysunków ${rys}; tys. trójkątów: ${opis}`); assert.ok(naj < 1.9e6, `${naj} w ${gdzie}`); assert.ok(rys < 90, 'rysunki ' + rys);
});

test('poziomy: każdy moduł w kadrze ma w każdym miejscu jedną całą postać albo parę w pasie progu', () => {
  for (const s of [-6000, -1500, 300, 4000]) {
    kadr(C.s + s, 0, 500); const q = 1, da = PROGI_DWORCA.daleko * q; let ile = 0;
    for (const m of C.moduly) {
      const c = m.czesc, p = c.partie; if (c.sam || c.id === 'hala-meble') continue; const pasy = [];
      for (const [k, l] of Object.entries(p)) if (/^l[01]P?$/.test(k)) for (let i = 0; i < l.l.ile; i++) { const d = l.l.d.subarray(i * POLA, i * POLA + POLA); if (Math.abs(d[8] - m.u) < .5 && Math.sign(Math.cos(d[11])) === m.brzeg) pasy.push([d[4], d[5]]); }
      if (!pasy.length) continue; ile++; pasy.push([da, 1e9]);      // dalej stoi scalony dworzec
      const ex = t.uniformy.oko.value, oz = 500, d0 = Math.max(0, Math.hypot(...['x', 'y'].map((k) => 0)));      // próbki odległości na całym zakresie modułu
      const B = c.poziomy[0].pudlo, kx = m.kx, ky = m.ky, R = m.kr, oko = kadr(C.s + s, 0, 500).oko, sr = Math.hypot(oko.x - S.x - kx, oko.y - S.y - ky, oz - m.kz); void ex; void d0; void B;
      const lx = (oko.x - S.x - m.x) * m.ck + (oko.y - S.y - m.y) * m.sk, ly = (oko.y - S.y - m.y) * m.ck - (oko.x - S.x - m.x) * m.sk, dl = (v, a, b) => (v < a ? a - v : v > b ? v - b : 0), dMin = Math.hypot(dl(lx, B[0], B[3]), dl(ly, B[1], B[4]), dl(oz, B[2], B[5]));
      for (let k = 0; k <= 10; k++) { const d = dMin + (sr + R - dMin) * k / 10, widac = pasy.filter(([a, b]) => (a === 0 || d > a * (1 - PAS)) && d < b * (1 + PAS)), pewne = pasy.filter(([a, b]) => (a === 0 || d >= a * (1 + PAS)) && d <= b * (1 - PAS)); assert.ok(widac.length > 0, `dziura w ${c.id} przy ${d | 0} m`); assert.ok(pewne.length <= 1, `dwie postacie ${c.id} przy ${d | 0} m: ${JSON.stringify(pasy)}`); }
    }
    assert.ok(ile > 20, 'modułów ' + ile);
  }
});

// Zostają liczby przekazywane do wywołań zwrotnych ruchu i przebudowa list co 40 m. Pętla `for…of` po partiach dawała tu 30 kB na klatkę.
test('mało śmieci pamięci: lot przez dworzec i postój na peronie do 12 kB na klatkę', async () => {
  const oko = { x: 0, y: 0, z: 0 }, cam = { przod: [0, 0, 0], fov: 50, aspect: 16 / 9, wiersze: 1080 }, R = o.r; let krok = 0;
  const klatka = (s, bok, z) => { const k = o.kat - s / R; oko.x = S.x + (R + bok) * Math.cos(k); oko.y = S.y + (R + bok) * Math.sin(k); oko.z = z; cam.przod[0] = Math.sin(k); cam.przod[1] = -Math.cos(k); cam.przod[2] = -.05; t.pozycja(oko, 100 + (krok++ % 600) / 60, true, cam); };
  for (const [nazwa, f] of [['lot', (i) => klatka(C.s - 4000 + (i % 400) * 8, 0, 400)], ['peron', (i) => klatka(C.s + 200 + (i % 50) * .02, -1390, -1365)]]) {
    for (let i = 0; i < 400; i++) f(i); const prog = 60 * 12000, b = await untilSteady(() => allocatedBytes(f, 60), (v) => v < prog, { warm: () => { for (let i = 0; i < 60; i++) f(i); }, rounds: 25 }); assert.ok(b < prog, `${nazwa}: ${Math.round(b / 60)} B na klatkę`); console.log(`# ${nazwa}: ${Math.round(b / 60)} B na klatkę`);
  }
});

test('węzeł pod Palma Novą: perony stoją w nawie tylko w ringu z torem i widać je tylko spod dna kanału', async () => {
  const { ustawPrzerwe21 } = await import('../src/game/tor21/przerwa21.js'), q = { ...o }; ustawPrzerwe21(q); const w = await wczytajDworce21({ orbita: q, uklad: { srodekRingu: S, poczatek: POCZATEK }, slonce, tarcza: SLONCE, zestaw: t.zestaw, cienie: false }), D = w.dworce.find((x) => x.d.id === 'PN'), l = w.listy.partie.filter((p) => /perla-wezel/.test(p.mesh.name));
  assert.equal(D.wezly.length, 4); assert.equal(t.dworce.reduce((n, x) => n + x.wezly.length, 0), 0, 'pełny ring nie ma nawy');
  const ile = (z) => { const k = q.kat - 991.9 * q.krok / q.r; w.pozycja({ x: S.x + q.r * Math.cos(k), y: S.y + q.r * Math.sin(k), z }, 50, true, { przod: [Math.sin(k), -Math.cos(k), 0], fov: 50, aspect: 16 / 9, wiersze: 1080 }); return l.reduce((n, p) => n + (p.mesh.visible ? p.l.ile : 0), 0); };
  assert.ok(ile(-3400) >= 4, 'z tunelu'); assert.ok(w.stan.ludzie > 0); assert.equal(ile(300), 0, 'z kanału'); w.dispose();
});

test('dno: z żeber ringu zostają same płyty, w tych samych miejscach i postaciach co w sąsiednim przęśle', async () => {
  const { dnoDworca } = await import('../src/3d/dworzec21/dno.js'), mat = new T.MeshBasicNodeMaterial(), zebra = ['Pylon', 'Pylon-M', 'Pylon-LOD'].map((n) => { const g = new T.BufferGeometry(); for (const k of ['position', 'normal', 'color']) g.setAttribute(k, new T.BufferAttribute(new Float32Array(k === 'position' ? [0, 0, -2619, 9, 0, -2619, 0, 9, -2619, 0, 0, -2619, 9, 0, -500, 0, 9, -500] : 6 * (k === 'color' ? 4 : 3)), k === 'color' ? 4 : 3)); g.setIndex([0, 1, 2, 3, 4, 5]); const m = new T.Mesh(g, mat); m.name = 'RingStocznia:21:' + n; return m; });
  const miejsca = [100, 101, 103, 107].map((sektor) => ({ sektor, t: (sektor + .25) * o.krok, obrot: 0 })), D = dnoDworca({ zebra, miejsca, orbita: o, srodek: S, poczatek: POCZATEK }), k = o.kat - 100.5 * o.krok / o.r, x = Math.round(o.r * Math.cos(k)), y = Math.round(o.r * Math.sin(k)); D.ustaw(x, y, 100);
  assert.deepEqual(D.postacie.map((p) => p.ile), [2, 1, 1]); for (const m of D.siatki) { assert.equal(m.geometry.index.count, 3); assert.equal(m.material, mat); }
  const b = D.postacie[1].bufor, a = o.kat - miejsca[2].t / o.r; assert.ok(Math.hypot(b.getX(0) + x - o.r * Math.cos(a), b.getY(0) + y - o.r * Math.sin(a)) < .05); assert.ok(Math.abs(b.getW(0) - a + Math.PI / 2) < 1e-6);
  const wersja = b.version; D.ustaw(x + 1000, y, 100); assert.equal(b.version, wersja, 'ten sam sektor: bez wysyłki'); D.ustaw(x, y, 104); assert.deepEqual(D.postacie.map((p) => p.ile), [1, 2, 1]); D.pokaz(true); assert.ok(D.siatki.every((m) => m.visible)); D.dispose();
});

test('pociągi: człony stoją jeden za drugim na torze, a nic nie wystaje poza końce dworca', () => {
  kadr(C.s, 0, 900, [1, 0, -.2], 777); let ile = 0;
  for (const n of ['wagon-0', 'wagon-1', 'wagon-2', 'czlo-0', 'czlo-1', 'czlo-2']) { const l = partia(n).l; for (let i = 0; i < l.ile; i++) { const d = l.d.subarray(i * POLA, i * POLA + POLA); ile++; assert.ok(Math.abs(d[8]) < C.d.dl / 2 + 61); assert.ok(C.d.tory.some((q) => Math.abs(q.bok - d[9]) < .01 && Math.abs(q.z + 2.2 - d[10]) < .01), 'tor ' + d[9]); } }
  assert.ok(ile > 60 && t.stan.pociagi > 10, `${ile} członów, ${t.stan.pociagi} składów`);
});

const A = atrapaGpu(), renderer = new T.WebGPURenderer({ canvas: A.kanwa, device: A.device, context: A.kontekst }); await renderer.init();

test('materiały: WGSL się buduje i mieści w limitach karty', () => {
  const kody = new Map(); kadr(C.s, 0, 500);
  for (const m of new Map(t.siatki.map((q) => [q.material, q])).values()) {
    const b = renderer.backend.createNodeBuilder(m, renderer); b.scene = new T.Scene(); b.camera = new T.PerspectiveCamera(); b.material = m.material; b.context.material = m.material; b.build(); const v = b.vertexShader, f = b.fragmentShader, n = m.material.name; kody.set(n, v + f);
    assert.ok(!/\bNaN\b|\bInfinity\b|undefined/.test(v + f), n); for (const kod of [v, f]) { assert.ok((kod.match(/var<uniform>/g) || []).length <= 12, n + ': bufory uniformów'); assert.ok((kod.match(/var<storage/g) || []).length <= 8, n + ': bufory'); }
    // odwrócony próg ze stałymi krawędziami to błąd budowy shadera na karcie
    for (const [, a, c] of (v + f).matchAll(/smoothstep\( (-?[\d.]+), (-?[\d.]+),/g)) assert.ok(+a < +c, `${n}: smoothstep(${a}, ${c})`);
    const atrybuty = new Set(b.getAttributesArray().map((a) => a.name)); assert.ok(atrybuty.size <= 8, `${n}: ${[...atrybuty]}`);
  }
  assert.ok(kody.size >= 10, [...kody.keys()].join(', '));
});

test('rysunek na atrapie: po rozgrzewce żaden kadr nie tworzy pipeline’u', () => {
  const potoki = []; for (const n of ['createRenderPipeline', 'createRenderPipelineAsync']) { const f = A.device[n]; A.device[n] = (d) => { potoki.push(d.label); return f.call(A.device, d); }; }
  const scena = new T.Scene(), grupa = new T.Group(), kam = new T.PerspectiveCamera(50, 16 / 9, 1, 1e7); grupa.position.set(POCZATEK.x, POCZATEK.y, 0); grupa.add(...t.siatki); scena.add(grupa); kam.up.set(0, 0, 1);
  for (const m of t.siatki) { m.visible = true; m.frustumCulled = false; WARIANT_INSTANCJI.apply(m); for (const [n, a] of Object.entries(m.geometry.attributes)) assert.notEqual((a.data ?? a).usage, T.DynamicDrawUsage, m.name + ' ' + n); }
  kam.position.set(S.x + 6e6, S.y, 0); kam.updateMatrixWorld(true); renderer.render(scena, kam); const po = potoki.length; assert.ok(po > 0 && po < 30, 'pipeline’y rozgrzewki ' + po);
  for (const [s, b, z] of [[-9000, 0, 500], [-2000, 0, 500], [0, 1940, -640], [100, -1390, -1365], [500, -2300, -300], [-60000, 0, 900]]) for (const D of t.dworce) { const { oko } = kadr(D.s + s, D.miejski ? D.d.bok + 200 : b, z, [1, 0, -.1], 50 + s); kam.position.set(oko.x, oko.y, oko.z); kam.updateMatrixWorld(true); grupa.updateMatrixWorld(true); renderer.render(scena, kam); }
  assert.equal(potoki.length, po, 'pipeline w biegu'); assert.deepEqual(A.zle, []);
});
