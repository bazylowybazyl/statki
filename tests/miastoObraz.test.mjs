// Obraz miasta wojskowego bez karty: shadery się budują, listy mieszczą się w budżecie, kwartały dochodzą najwyżej po dwa na klatkę i ruch oka nie tworzy obiektów.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import './helpers/ladRingu.mjs';
import { zbuduj } from './helpers/swiatlaProbne.mjs';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';
import { ustawTrybCieniCial3D } from '../src/3d/sunShadowMask.js';
import { MAX, utworzMiasto } from '../src/3d/ringSzeroki/miasto/miasto.js';
import { DZIELNICE } from '../src/game/ringSzeroki/miastoBarwy.js';
import { S_WOJSKA } from '../src/game/ringSzeroki/doki.js';
import { czytajPlik } from '../src/game/ringSzeroki/miastoModele.js';
import { doPracy, objetosci, pracaMiasta } from '../src/game/ringSzeroki/miastoPraca.js';
import { miastoNaLadzie } from '../src/game/ringSzeroki/miastoStale.js';
import { RODZAJE } from '../src/game/ringSzeroki/miastoWojsko.js';
import { stopnieKwartalu, uliceKwartalu, zabudowaKwartalu } from '../src/game/ringSzeroki/miastoKwartal.js';
import { utworzLad } from '../src/game/ringSzeroki/teren.js';

ustawTrybCieniCial3D(true);
const o = { ladRingu: { r: 6721000, kat: 1.0044487790733476, seed: 20261213 } }, lad = utworzLad(o), srodek = { x: 31e6, y: -56e6 }, domy = czytajPlik(new Uint8Array(gunzipSync(readFileSync(new URL('../assets/terra-nova/miasto-w/domy.bin', import.meta.url)))));
const O = utworzMiasto({ lad, s0: S_WOJSKA, srodek, M: miastoNaLadzie(lad, S_WOJSKA), domy }), praca = pracaMiasta({ kwartaly: O.M.kwartaly.map(doPracy), front: O.front, drzewa: O.drzewa, objetosc: objetosci(O.modele.lista) }); O.naZadanie((id) => O.przyjmij(id, praca.licz(id)));
/** Oko w miejscu miasta x, y [m] na wysokości h, patrzy wzdłuż (dx, dy, dh). */
const widok = (x, y, h, dx, dy, dh) => { const a = lad.kat - (S_WOJSKA + x) / lad.r, R = lad.r - 6000 - h, l = Math.hypot(dx, dy, dh), c = Math.cos(a), s = Math.sin(a); return [{ x: srodek.x + R * c, y: srodek.y + R * s, z: y }, { przod: [(s * dx - c * dh) / l, (-c * dx - s * dh) / l, dy / l], fov: 50, aspect: 1.78, viewH: 1080 }]; };

test('każdy rodzaj kwartału ma barwę, a kratka ulic na dachu nie wymaga układania domów', () => {
  for (const r of Object.keys(RODZAJE)) assert.ok(DZIELNICE[r], r);
  for (const k of O.M.kwartaly.filter((_, i) => i % 97 === 0)) { const a = uliceKwartalu(k, stopnieKwartalu(k)), b = zabudowaKwartalu(k).ulice; if (b) for (const q of ['kat', 'x', 'z', 'co']) assert.ok(Math.abs(a[q] - b[q]) < 1e-6, `${k.id} ${q}`); }
});

test('shadery miasta budują się, piszą pełną zasłonę i mieszczą się w limicie buforów karty', () => {
  for (const s of O.siatki) { const b = zbuduj(s); assert.ok(b.vertexShader.length > 1500 && b.fragmentShader.length > 3000, s.name); for (const k of [b.vertexShader, b.fragmentShader]) { const n = (k.match(/var<storage/g) ?? []).length; assert.ok(n <= 10, `${s.name}: ${n} buforów`); } assert.doesNotMatch(b.fragmentShader, /\bdiscard\b/, s.name); }
});

test('kwartały wchodzą najwyżej po dwa na klatkę, a kadry mieszczą się w budżecie', () => {
  const [oko, cam] = widok(-2000, -100000, 1200, 0, 1, -.05); let przed = 0; for (let i = 0; i < 160; i++) { O.ustaw(oko, cam, i / 60); assert.ok(O.stan.kwartaly - przed <= 2, `klatka ${i}`); przed = O.stan.kwartaly; } assert.ok(O.stan.kwartaly > 90, `${O.stan.kwartaly} kwartałów`);
  for (const [x, y, h, dx, dy, dh] of [[-2000, -100000, 1200, 0, 1, -.05], [0, -82000, 1200, 0, 1, 0], [-19000, -134000, 1500, 1, -.4, -.2], [30000, -60000, 2500, -1, -.2, -.2], [0, -75000, 75000, 0, .01, -1], [-40000, -30000, 3000, .8, -1, -.3]]) {
    const [p, c] = widok(x, y, h, dx, dy, dh); for (let i = 0; i < 200; i++) O.ustaw(p, c, 5); const s = O.stan; assert.equal(s.brak, 0, `${x} ${y}: brakło miejsca ${JSON.stringify(s)}`); assert.ok(s.kawalki <= MAX.para && s.trojkaty < 3.6e6, `${x} ${y}: ${s.trojkaty} trójkątów z modeli`); assert.ok(s.pudla < 2600, `${s.pudla} bloków pudeł`);
  }
  assert.ok(O.stan.bajty < 100e6, `${(O.stan.bajty / 1e6).toFixed(0)} MB`);
});

test('ruch oka nad miastem nie tworzy obiektów', async () => {
  const [p, c] = widok(0, -75000, 3000, 1, 0, -.2); for (let i = 0; i < 200; i++) O.ustaw(p, c, 1); const x0 = p.x, krok = (i) => { p.x = x0 + (i % 5) * 41; O.ustaw(p, c, i / 60); };
  const b = await untilSteady(() => allocatedBytes(krok, 200) / 200, (x) => x < 600, { warm: () => { for (let i = 0; i < 200; i++) krok(i); }, rounds: 25 }); assert.ok(b < 1500, `${b} B na klatkę`);
});

test('dalekie miasto znika z rysunku, a po powrocie stoi', () => {
  const [p, c] = widok(3e6, -75000, 5000, 1, 0, 0); O.ustaw(p, c, 1); assert.ok(O.siatki.every((s) => !s.visible)); const [q, d] = widok(0, -75000, 20000, 0, .1, -1); O.ustaw(q, d, 1); assert.ok(O.siatki[3].visible);
});

test('klej gry: worker dostaje zlecenia, domy wchodzą do sceny, ląd oddaje miejsce posadzce, rozgrzewka zna obie grupy', async () => {
  const poczta = [], dawne = { fetch: globalThis.fetch, Worker: globalThis.Worker, self: globalThis.self }; let w = null;
  globalThis.fetch = async (u) => new Response(readFileSync(new URL(u))); globalThis.Worker = class { constructor() { w = this; } postMessage(m) { poczta.push(m); } terminate() {} };
  globalThis.self = { postMessage: (m) => w.onmessage({ data: m }) };
  try {
    const { wepnijMiasto } = await import('../src/gra/ringSzeroki/miasto.js'), dodane = [], rozgrzewka = []; let bezLadu = null; await import('../src/gra/ringSzeroki/miastoWorker.js');
    const m = await wepnijMiasto({ Core3D: { scene: { add: (s) => dodane.push(s) }, warmup: { add: (q) => rozgrzewka.push(q) } } }, lad, srodek, { zMiastem: (wl) => { bezLadu = wl; } }), [p, c] = widok(0, -75000, 1500, 1, 0, -.1);
    assert.equal(bezLadu, true); assert.equal(dodane.length, 4); assert.deepEqual(rozgrzewka.flatMap((q) => q.objects()).map((s) => s.name).sort(), dodane.map((s) => s.name).sort());
    for (let i = 0; i < 40; i++) { m.klatka({ position: p, ...c }, i / 60); while (poczta.length) { const q = poczta.shift(); if (!q.wysokie) globalThis.self.onmessage({ data: q }); } } assert.ok(m.obraz.stan.kwartaly > 30, `${m.obraz.stan.kwartaly}`); m.dispose();
  } finally { Object.assign(globalThis, dawne); }
});

test('pylony w odbiciu kanałów stoją tam, gdzie prawdziwe', async () => {
  const { PYLONY } = await import('../src/3d/ringSzeroki/miasto/woda.js'), { OSIE } = await import('../src/game/ringSzeroki/miastoWojsko.js'), nr = O.modele.nr.get('pylon'), m = O.A.miejsca.array; let ile = 0;
  for (let i = 0; i < 4 * 64 * O.U.stale; i += 4) {
    if (m[i + 2] < -1e5 || (m[i + 3] >> 10 & 255) !== nr) continue; const x = m[i], y = m[i + 1];
    const kto = [['aleja', OSIE.aleja, x, y], ['dokiG', OSIE.dokiG, y, x], ['dokiD', OSIE.dokiD, y, x]].map(([id, f, p, w]) => { let t = w; for (let q = 0; q < 6; q++) { const s = (f(t + 40) - f(t - 40)) / 80, k = 1 / Math.sqrt(1 + s * s); t = w + (p - f(t)) * s * k * k; } const s = (f(t + 40) - f(t - 40)) / 80; return { id, t, bok: Math.abs(Math.abs(p - f(t)) / Math.sqrt(1 + s * s) - PYLONY.bok) }; }).sort((a, b) => a.bok - b.bok)[0];
    const r = (kto.t - PYLONY.faza[kto.id]) / PYLONY.co, d = Math.abs(r - Math.round(r)) * PYLONY.co; assert.ok(d < 60, `${kto.id} ${kto.t | 0}: ${d | 0} m`); ile++;
  }
  assert.ok(ile > 300, `${ile} pylonów`);
});
