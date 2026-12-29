// Numery druku (`numeryDruku.js`) i partie budynków (`budynki3D.js`): park i domy drukują się naraz, nic nie wyskakuje gotowe.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { uniform } from 'three/tsl';
import { utworzNumeryDruku } from '../src/game/cityBuilder/numeryDruku.js';
import { drukLinia, opisGlowicy, planDruku } from '../src/game/cityBuilder/glowicaDruku.js';
import { DRUKOW } from '../dema/budowa-miasta/drukGlowica.tsl.js';
import { utworzBudynki } from '../dema/budowa-miasta/budynki3D.js';

test('numer należy do grupy, wraca po ostatnim z niej, a czekający dostają go po kolei', () => {
  const N = utworzNumeryDruku(4), park = Array.from({ length: 686 }, (_, i) => `park/${i}`);
  const p = new Set(park.map((id) => N.wez(id, 'park')));
  assert.equal(p.size, 1);
  const a = N.wez('a'), b = N.wez('b');
  assert.equal(new Set([...p, a, b]).size, 3);
  assert.deepEqual([N.wez('c'), N.wez('d1', 'd'), N.wez('d2', 'd')], [N.czeka, N.czeka, N.czeka]);
  assert.equal(N.wez('a'), a, 'drugi raz ten sam');
  for (const id of park.slice(1)) assert.equal(N.oddaj(id).wolny, 0);
  assert.deepEqual(N.oddaj(park[0]), { wolny: [...p][0], przejete: ['c'], nr: [...p][0] });
  assert.deepEqual(N.oddaj('b').przejete, ['d1', 'd2']);
  assert.equal(N.wez('e'), N.czeka);
  N.oddaj('e');                                           // zburzony, zanim się doczekał
  for (const id of ['a', 'c', 'd1', 'd2']) assert.deepEqual(N.oddaj(id).przejete, []);
  assert.deepEqual(N.stats(), { zajete: 0, czekaja: 0 });
  assert.equal(N.oddaj('nie-ma').wolny, 0);
});

test('park, 8 domów i 40 budowli naraz: każdy w druku do końca, zieleń parku ukryta, potem wszystkie numery wolne', async () => {
  const f = globalThis.fetch;
  globalThis.fetch = async (u) => new Response(readFileSync('.' + (u.url ?? u)));
  const uwagi = [], U = { uNoc: uniform(0), uZasilanie: uniform(1) };
  let B;
  try { B = await utworzBudynki({ mat: { U }, katalog: { pierzeje: [], wieze: [], dzialki: [] }, tn1: true, druk: true, zastepcze: [{ klocek: 'dom', typ: 'dw', dl: 30, gl: 16, h: 14 }], uwaga: (t) => uwagi.push(t) }); } finally { globalThis.fetch = f; }
  const P = B.partie.get('dom'), stawiaj = (n, przed) => Array.from({ length: n }, (_, i) => ({ id: `${przed}${i}`, klocek: 'dom', x: i * 40, y: 0, obrot: 0, dl: 30, gl: 16 }));
  /** id → numer druku w rekordzie partii (0 — gotowy). */
  const numery = () => { const w = {}; for (let k = 0; k < P.nZr; k++) w[P.ids[k]] = P.zrodlo[k * P.pa.rek + 10]; return w; };
  const domy = stawiaj(8, 'd'), park = stawiaj(686, 'park/'), zielen = stawiaj(20, 'park/z'), budowle = stawiaj(40, 'b');
  const linia = Object.assign(drukLinia(5), { t0: 0, tempo: 1 / 12 });
  for (const b of park) B.drukuj(b, linia, { grupa: 'park' });
  for (const b of zielen) B.drukuj(b, linia, { ukryty: true });
  for (const b of domy) B.drukuj(b, Object.assign(opisGlowicy(planDruku({ L: 30, W: 16, H: 14, T: 7 })), { t0: 0, tempo: 1 / 7 }));
  for (const b of budowle) B.drukuj(b, Object.assign(drukLinia(14), { t0: 0, tempo: 1 / 12 }));
  B.zmien([...domy, ...park, ...zielen, ...budowle], []);
  let w = numery();
  assert.equal(Object.keys(w).length, 754);
  assert.deepEqual(Object.entries(w).filter(([, n]) => !(n >= 1 && n <= DRUKOW)), [], 'żaden nie jest gotowy przed końcem druku');
  assert.equal(new Set(park.map((b) => w[b.id])).size, 1, 'park ma jeden numer');
  assert.equal(new Set(domy.map((b) => w[b.id])).size, 8);
  assert.ok(domy.every((b) => w[b.id] !== DRUKOW) && zielen.every((b) => w[b.id] === DRUKOW), 'domy się drukują, zieleń czeka ukryta');
  const czekalo = budowle.filter((b) => w[b.id] === DRUKOW).length;
  assert.equal(czekalo, 40 + 9 - (DRUKOW - 1));
  for (const b of domy) B.drukuj(b, null);
  B.zmien([], [domy[0]]);
  w = numery();
  assert.ok(!(domy[0].id in w) && domy.slice(1).every((b) => w[b.id] === 0), 'po końcu gotowe');
  assert.equal(budowle.filter((b) => w[b.id] === DRUKOW).length, czekalo - 8, 'zwolnione numery wzięli czekający');
  assert.ok(budowle.every((b) => w[b.id] > 0));
  B.zmien([], [budowle[0]]);                              // zburzona w trakcie druku
  for (const b of [...park, ...zielen, ...budowle]) B.drukuj(b, null);
  B.zmien([], []);
  assert.ok(Object.values(numery()).every((n) => n === 0));
  assert.deepEqual(B.numeryDruku(), { zajete: 0, czekaja: 0 });
  assert.equal(B.liczbaDrukow(), 0);
});
