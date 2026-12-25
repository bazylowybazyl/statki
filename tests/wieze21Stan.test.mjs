// Stan wież lewej strony ringu (`src/game/wieze21/stan.js`): patrol, wybór celu i prowadzenie. Bez karty; duża Ziemia, miasto przy starcie.
// Umowa: docs/nowa-gra/KONTRAKT-ksztalt-lewej-strony.md, punkty 3.3 i 4.3.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ukladRingu } from '../scripts/ring21-bryly/uklady.mjs';
import { SEKTOROW_MASKI, wiezeOrbity21 } from '../src/game/ringStocznia/wieze21.js';
import { LICZB_CELU, RUCH_KUL, jestCelem21, utworzStanWiez21 } from '../src/game/wieze21/stan.js';
import { stronaInterfejsu } from '../src/gra/interfejs/encje.js';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';

const DT = 1 / 60, D = 180 / Math.PI, OKO = 122000, o = ukladRingu('Ziemia', { przerwa: true }).droga.orbita, W = wiezeOrbity21(o); W.liczMaski(OKO, Infinity);
const BLISKIE = W.kule.filter((k) => Math.abs(k.s - OKO) < 60000), ruchKuli = (k) => RUCH_KUL[k.strona === 'sciana' ? 'sciana' : k.model === 'dzialko' ? 'dzialko' : k.R];
const kula = (id) => W.kule.find((k) => k.id === id), nowy = () => utworzStanWiez21(W, { dt: DT }), lista = () => new Float64Array(64 * LICZB_CELU);
const wpisz = (T, j, id, s, bok, z, v = [0, 0, 0], waga = 1) => T.set([id, s, bok, z, ...v, waga], LICZB_CELU * j);
/** 1: kula patrzy w dozwolony kierunek, 2: kierunek jest zamknięty na każdej wysokości, 0: przez ring. */
function wPolu(S, nr) { const m = W.maska(nr), i = ((Math.round(S.KAT[nr] * SEKTOROW_MASKI / (2 * Math.PI)) % SEKTOROW_MASKI) + SEKTOROW_MASKI) % SEKTOROW_MASKI, e = S.POCHYL[nr] * D + 90; return m[3 * i] > m[3 * i + 1] ? 2 : e >= m[3 * i] - .05 && e <= m[3 * i + 1] + .05 ? 1 : 0; }

test('Patrol: każda kula się rusza, sama z siebie nigdy nie patrzy przez ring i trzyma się swojej prędkości', () => {
  const S = nowy(), C = lista(), zakres = new Map(BLISKIE.map((k) => [k.nr, [9, -9, 9, -9]])); let t = 40;
  for (let i = 0; i < 60 * 75; i++) {
    t += DT; S.krok(t, C, 0, OKO);
    for (const k of BLISKIE) {
      const q = zakres.get(k.nr), r = ruchKuli(k); assert.equal(S.TRYB[k.nr], 1); assert.equal(S.CEL[k.nr], -1); assert.notEqual(wPolu(S, k.nr), 0, `${k.id} patrzy przez ring`);
      if (i > 0) { assert.ok(Math.abs(S.KAT[k.nr] - S.KAT0[k.nr]) * D / DT < r[0] + .1, `${k.id} obraca się za szybko`); assert.ok(Math.abs(S.POCHYL[k.nr] - S.POCHYL0[k.nr]) * D / DT < r[1] + .1, `${k.id} podnosi się za szybko`); }
      q[0] = Math.min(q[0], S.KAT[k.nr]); q[1] = Math.max(q[1], S.KAT[k.nr]); q[2] = Math.min(q[2], S.POCHYL[k.nr]); q[3] = Math.max(q[3], S.POCHYL[k.nr]);
    }
  }
  const stoi = BLISKIE.filter((k) => { const q = zakres.get(k.nr); return q[1] - q[0] < .15; }); assert.ok(stoi.length <= BLISKIE.length * .03, `stoją: ${stoi.map((k) => k.id)}`);
  // górna i dolna kula tej samej wieży patrzą niezależnie, górne w górę, dolne w dół
  for (const w of W.wieze) if (zakres.has(w.kule[0])) { const [g, d] = w.kule, a = S.KAT[g] - S.KAT[d]; assert.ok(zakres.get(g)[3] > 0 && zakres.get(d)[2] < 0, w.id); assert.ok(Math.abs(a) > 1e-4, `${w.id}: obie kule jak jedna`); }
});

test('Ten sam przebieg daje te same kąty, a cofnięcie czasu (F9) zaczyna patrol od nowa', () => {
  const przebieg = (S, od) => { const C = lista(); let t = od; for (let i = 0; i < 900; i++) { t += DT; wpisz(C, 0, 7, 118000 + 2 * i, 17000 - i, 2500, [120, -60, 0]); S.krok(t, C, i > 200 && i < 700 ? 1 : 0, OKO); } return [Array.from(S.KAT), Array.from(S.POCHYL), Array.from(S.TRYB), Array.from(S.CEL)]; };
  const S = nowy(), a = przebieg(S, 0); assert.deepEqual(przebieg(nowy(), 0), a); assert.ok(a[2].includes(1)); przebieg(S, 5000); assert.deepEqual(przebieg(S, 0), a);
});

test('Cel nad ringiem biorą górne kule, pod ringiem dolne; na celu stoją dokładnie i nigdy przez ring', () => {
  const S = nowy(), C = lista(), nad = new Set(), pod = new Set(); let t = 0, naCelu = 0;
  for (let i = 0; i < 60 * 60; i++) {
    t += DT; const u = i * DT; wpisz(C, 0, 101, 118000 + 60 * u, 16500, 6000 - 20 * u, [60, 0, -20]); wpisz(C, 1, 102, 128000 - 40 * u, 13500, -9500 + 10 * u, [-40, 0, 10]); S.krok(t, C, 2, OKO);
    for (const k of BLISKIE) if (S.TRYB[k.nr] === 3) {
      const p = LICZB_CELU * (S.CEL[k.nr] - 101); naCelu++; assert.ok(W.wolno(k.nr, C[p + 1], C[p + 2], C[p + 3]), `${k.id} celuje tam, gdzie nie wolno`);
      if (i % 20 === 0) { const w = S.wylot(k.nr, []), d = [C[p + 1] - k.s, C[p + 2] - k.bok, C[p + 3] - k.z], l = Math.hypot(...d); assert.ok((w[3] * d[0] + w[4] * d[1] + w[5] * d[2]) / l > Math.cos(.55 / D), `${k.id}: wiązka obok celu`); assert.ok(Math.abs(Math.hypot(w[0] - k.s, w[1] - k.bok, w[2] - k.z) - 1.25 * k.R) < .01); }
      (S.CEL[k.nr] === 101 ? nad : pod).add(k.strona);
    }
  }
  assert.ok(naCelu > 20000, `kroków na celu ${naCelu}`); assert.ok(nad.has('gora') && !nad.has('dol')); assert.ok(pod.has('dol') && !pod.has('gora'));
  // cele znikają: wszystkie wracają na patrol, płynnie
  for (let i = 0; i < 60 * 45; i++) { t += DT; S.krok(t, C, 0, OKO); for (const k of BLISKIE) assert.ok(Math.abs(S.KAT[k.nr] - S.KAT0[k.nr]) * D / DT < ruchKuli(k)[0] + .1); }
  for (const k of BLISKIE) { const w = S.spoczynek(k.nr, t, []); assert.equal(S.TRYB[k.nr], 1); assert.ok(Math.abs(w[0] - S.KAT[k.nr]) < 1e-3 && Math.abs(w[1] - S.POCHYL[k.nr]) < 1e-3, `${k.id} nie wróciła na patrol`); }
});

test('Gracz, sojusznik i wrak nigdy nie są celem', () => {
  for (const strona of ['gracz', 'tn', 'neutralny']) assert.equal(jestCelem21(stronaInterfejsu(strona, 'bellator')), false, strona);
  assert.equal(jestCelem21(stronaInterfejsu('piraci', 'custos')), true); assert.equal(jestCelem21('wrog', false), false);
  // nawet wpisany na listę z wagą zero nie pociąga żadnej kuli
  const S = nowy(), C = lista(); let t = 0; for (let i = 0; i < 300; i++) { t += DT; wpisz(C, 0, 1, OKO, 9000, 1500, [0, 0, 0], 0); S.krok(t, C, 1, OKO); } assert.ok(S.CEL.every((c) => c === -1) && !S.TRYB.includes(2) && !S.TRYB.includes(3));
});

test('Cel w martwym polu i dwa równe cele: kula nie skacze między nimi', () => {
  const S = nowy(), C = lista(); let t = 0; const zmian = new Map(BLISKIE.map((k) => [k.nr, 0])), byl = S.CEL.slice(), zaZakretem = new Map();
  // dwa cele krążą blisko siebie, raz jeden, raz drugi bliżej; co chwilę któryś chowa się za głowicą bramy albo pod ringiem
  for (let i = 0; i < 60 * 60; i++) {
    t += DT; const u = i * DT; for (let j = 0; j < 2; j++) { const f = .7 * u + j * Math.PI; wpisz(C, j, 11 + j, 126000 + 900 * Math.sin(f), 13500 + 900 * Math.cos(f), -1200 + 1500 * Math.sin(.4 * u), [630 * Math.cos(f), -630 * Math.sin(f), 600 * Math.cos(.4 * u)]); } S.krok(t, C, 2, OKO);
    for (const k of BLISKIE) if (S.CEL[k.nr] !== byl[k.nr]) { if (S.CEL[k.nr] >= 0) { zmian.set(k.nr, zmian.get(k.nr) + 1); const z = zaZakretem.get(k.nr); assert.ok(z === undefined || t - z >= .4, `${k.id} zmieniła cel po ${(t - z).toFixed(2)} s`); zaZakretem.set(k.nr, t); } byl[k.nr] = S.CEL[k.nr]; }
  }
  assert.ok(Math.max(...zmian.values()) > 0); for (const [nr, z] of zmian) assert.ok(z <= 21, `${W.kule[nr].id}: ${z} zmian celu w minutę`);
});

test('Wieża poza zasięgiem oka śpi, po obudzeniu nic nie skacze', () => {
  const S = nowy(), C = lista(); let t = 0; const dal = W.kule.filter((k) => k.s > 250000); W.liczMaski(280000, Infinity);
  for (let i = 0; i < 200; i++) { t += DT; S.krok(t, C, 0, OKO); } for (const k of dal) assert.equal(S.TRYB[k.nr], 0);
  const przed = S.KAT.slice(); let najwiecej = 0;
  for (let i = 0; i < 120; i++) { t += DT; S.krok(t, C, 0, 280000); for (const k of dal) { najwiecej = Math.max(najwiecej, i ? Math.abs(S.KAT[k.nr] - S.KAT0[k.nr]) : 0); assert.equal(S.TRYB[k.nr], 1); } }
  assert.ok(najwiecej * D < 1.1, `skok ${(najwiecej * D).toFixed(2)}°`); assert.ok(dal.some((k) => Math.abs(S.KAT[k.nr] - przed[k.nr]) > .01));
});

test('Maska gotowa w trakcie: kula rusza z miejsca, a bez maski stoi', () => {
  const p = ukladRingu('Ziemia', { przerwa: true }).droga.orbita, V = wiezeOrbity21(p), S = utworzStanWiez21(V), C = lista(), blisko = V.kule.filter((k) => Math.abs(k.s - OKO) < 60000); let t = 0;
  for (let i = 0; i < 60; i++) { t += DT; S.krok(t, C, 0, OKO); } for (const k of blisko) assert.ok(V.maska(k.nr) === null && S.KAT[k.nr] === Math.fround(k.kurs));
  let porcji = 0; for (let i = 0; i < 3000; i++) { t += DT; if (!V.liczMaski(OKO, 8)) porcji++; S.krok(t, C, 0, OKO); for (const k of blisko) assert.ok(Math.abs(S.KAT[k.nr] - S.KAT0[k.nr]) * D / DT < ruchKuli(k)[0] + .1, `${k.id} skoczyła`); }
  assert.ok(porcji > 500 && porcji < 3000, `porcji ${porcji}`); assert.ok(blisko.every((k) => V.maska(k.nr) !== null));
  const maski = blisko.map((k) => Array.from(V.maska(k.nr))); assert.deepEqual(maski, blisko.map((k) => Array.from(W.maska(k.nr))), 'maski nie zależą od porcji');
});

test('Krok i odczyt nie tworzą śmieci', async () => {
  const S = nowy(), C = lista(), w = new Float64Array(6); let t = 0, i = 0; for (let j = 0; j < 12; j++) wpisz(C, j, 200 + j, 100000 + 4000 * j, 15000 + 300 * j, j % 2 ? -5000 : 4000, [20, 10, 5]);
  const krok = () => { t += DT; i++; S.krok(t, C, i % 600 < 400 ? 12 : 0, OKO); S.wylot(i % W.kule.length, w); };
  for (let j = 0; j < 1500; j++) krok(); const n = 4000, bajty = await untilSteady(() => allocatedBytes(krok, n), (b) => b / n < 160, { warm: () => { for (let j = 0; j < 800; j++) krok(); } });
  assert.ok(bajty / n < 160, `${(bajty / n).toFixed(0)} B na krok`);      // zostają ułamki w argumentach samego kroku, nic na kulę
});
