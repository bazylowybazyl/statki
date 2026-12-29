// Stany budowli z gospodarki: prom dotyka płyty w chwili przylotu, stoi i zdąży odlecieć przed następnym; pola baterii w magazynie
// energii zapalają się po kolei, a pusty i pełny pasek znaczą dokładnie pusty i pełny magazyn.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PROM, RATUSZ, plynnyCzas, stanBudowli, stanMagazynu, stanPromu, stanRatusza } from '../src/game/cityBuilder/stanyBudowli.js';
const CO = 45, prom = (czas, t = 145, nr = 4, przylecialo = undefined, B = []) => ({ ...stanPromu({ t, nr, przylecialo }, czas, CO, B) });
const gladko = (d) => d * d * (3 - 2 * d);                    // tak karta liczy drogę części z pola `dach`

test('prom siada dokładnie w chwili przylotu, a cały pobyt mieści się między statkami', () => {
  assert.deepEqual(prom(100, 100, 3), { scena: 2, dach: 0, cien: true });
  assert.deepEqual(prom(100), { scena: 1, dach: 0, cien: false });     // ta sama chwila po doliczeniu ludzi
  assert.ok(2 * PROM.lot + PROM.postoj < 1);
});

test('wysokość zmienia się płynnie przez cały obieg, a prom znika i pojawia się tylko na górze', () => {
  let p = null;
  for (let k = 0; k <= 4500; k++) {
    const s = prom(100 + k / 100), stoi = s.scena === 1;
    assert.ok(s.dach >= 0 && s.dach <= 1);
    if (stoi) s.dach = 0;                                     // na płycie pole niesie postęp wysiadania, prom ani drgnie
    assert.equal(s.cien, s.scena === 2 && s.dach < PROM.cien, 'cień co klatkę tylko nisko nad płytą');
    if (p) {
      assert.ok(Math.abs(s.dach - p.dach) < 0.01, `skok w ${k / 100} s`);
      if ((s.scena === 0) !== (p.scena === 0)) assert.ok(s.dach > 0.98 && p.dach > 0.98, 'znika na dole');
      if ((s.scena === 1) !== (p.scena === 1)) assert.ok(s.dach < 0.01 && p.dach < 0.01, 'postój nie na płycie');
    }
    p = s;
  }
});

test('na płycie wysiada tylu ludzi, ilu doliczyła gospodarka: grupa na każde 72 osoby, a dwa porty dzielą się po równo', () => {
  const port = { typ: 'usluga', kl: 'port-kolonistow', prad: 1, woda: 1 }, scena = (osoby, B) => prom(105, 145, 4, osoby, B).scena;
  assert.deepEqual([0, 1, 72, 73, 144, 145, 216, 217, 270, undefined].map((n) => scena(n)), [3, 4, 4, 5, 5, 6, 6, 1, 1, 1]);
  assert.deepEqual([270, 200, 140, 0].map((n) => scena(n, [null, port, { typ: 'handlowa' }, port])), [5, 5, 4, 3]);
});

test('ludzie idą równo, ruszają po dotknięciu płyty, a prom startuje, gdy ostatni jest już w hali', () => {
  const S = PROM.postoj * CO, postep = (s) => gladko(prom(100 + s).dach);
  assert.equal(postep(0.5), 0); assert.equal(postep(S - 0.5), 1); assert.equal(prom(100 + S + 0.01).scena, 2);
  for (let s = PROM.idaOd * S; s < PROM.idaDo * S - 1; s += 0.25) assert.ok(Math.abs(postep(s + 1) - postep(s) - 1 / ((PROM.idaDo - PROM.idaOd) * S)) < 1e-9, `nierówno w ${s} s`);
});

test('do portu bez prądu prom nie leci, a brak prądu w czasie postoju go nie zdejmuje', () => {
  const port = { typ: 'usluga', kl: 'port-kolonistow', prad: 0, woda: 1 }, G = { statek: { t: 100, nr: 3, przylecialo: 90 }, czas: 95, reszta: 0, faza: 0, B: [port], mapa: new Map([['p9', 0]]) };
  const scena = (czas, t = 100, nr = 3) => { G.czas = czas; Object.assign(G.statek, { t, nr }); return stanBudowli({ id: 'p9', rodzaj: 'port-kolonistow' }, G, CO).scena; };
  assert.equal(scena(95), 0); port.prad = 1; assert.deepEqual([scena(98), scena(105, 145, 4)], [0, 0], 'włączony port czeka na następny statek');
  assert.equal(scena(140, 145, 4), 2); port.prad = 0; assert.deepEqual([scena(144, 145, 4), scena(150, 190, 5), scena(170, 190, 5)], [2, 5, 2], 'ten, który już leciał, kończy postój');
  assert.equal(scena(185, 190, 5), 0);
});

test('bez zapowiedzi pusto, a pierwszy statek tylko przylatuje', () => {
  assert.equal(prom(5, null, 0).scena, 0);
  assert.equal(prom(2, 45, 0).scena, 0);
  assert.equal(prom(40, 45, 0).scena, 2);
});

test('płynny zegar rośnie równo i zgadza się z chwilą, w której gospodarka dolicza ludzi', () => {
  // ta sama pętla co w `krokGospodarki`: sześć części kroku, `czas` rośnie w pierwszej, statek przylatuje w ostatniej
  const G = { czas: 0, reszta: 0, faza: 0 }, T = 3; let p = plynnyCzas(G), przylot = null;
  for (let k = 0; k < 900; k++) {
    G.reszta += 1 / 144;
    while (G.reszta >= 1 / 6 - 1e-9) { G.reszta -= 1 / 6; if (G.faza === 0) G.czas += 1; if (G.faza === 5 && przylot === null && G.czas >= T) przylot = (k + 1) / 144; G.faza = (G.faza + 1) % 6; }
    const c = plynnyCzas(G); assert.ok(Math.abs(c - p - 1 / 144) < 1e-6, `skok zegara w kroku ${k}`); p = c;
  }
  assert.ok(Math.abs(przylot - T) < 0.02, `przylot w ${przylot} s`);
});

test('pola baterii rosną z naładowaniem; pusty pasek to pusty magazyn, a pełny — pełny', () => {
  const pola = (ile) => stanMagazynu(ile).scena - 1;
  let p = 0;
  for (let k = 0; k <= 1000; k++) { const n = pola(k / 1000); assert.ok(n >= p && n - p <= 1, `skok pól przy ${k / 1000}`); p = n; }
  assert.deepEqual([0, 0.001, 0.25, 0.5, 0.75, 0.99, 1, null].map(pola), [0, 1, 2, 3, 5, 5, 6, 0]);
});

test('zegary ratusza pokazują godzinę miasta po wygładzeniu drogi na karcie, a rada obraduje w godzinach pracy', () => {
  for (let m = 0; m < 1440; m += 7) {
    const { dach: d, scena } = stanRatusza(m / 60 + 0.004), droga = d * d * (3 - 2 * d);
    // kąt wskazówki od godziny 12: spoczynek 10:10 i pełne obroty przez dobę
    const kat = (obroty, od) => ((od + droga * obroty * 360) % 360 + 360) % 360, blad = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
    assert.ok(blad(kat(24, 60), (m % 60) * 6) < 0.05, `minutowa o ${m}`);
    assert.ok(blad(kat(2, RATUSZ.spoczynek * 30), (m / 60) * 30) < 0.01, `godzinowa o ${m}`);
    assert.equal(scena, m >= 480 && m < 1020 ? 2 : 1);
  }
  assert.deepEqual({ ...stanRatusza(null) }, { scena: 0, dach: 0, cien: false });
});

test('stan mają port, magazyn energii, ratusz i stacja aut, reszta nie', () => {
  const G = { statek: { t: 145, nr: 4 }, czas: 100, reszta: 0, faza: 0 }, energia = (id) => ({ m1: 1 })[id] ?? null;
  assert.equal(stanBudowli({ id: 'p', rodzaj: 'port-kolonistow' }, G, CO, energia).scena, 1);
  assert.equal(stanBudowli({ id: 'm1', rodzaj: 'magazyn-energii' }, G, CO, energia).scena, 7);
  assert.equal(stanBudowli({ id: 'x', rodzaj: 'turbina' }, G, CO, energia), null);
  { const { scena, dach } = stanBudowli({ id: 's', rodzaj: 'stacja-aut' }, G, CO, energia); assert.deepEqual([scena, dach], [1, 0]); }
  assert.equal(stanBudowli({ id: 'r', rodzaj: 'ratusz' }, G, CO, energia, 12).scena, 2);
});
