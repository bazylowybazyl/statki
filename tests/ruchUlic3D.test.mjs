// Agenci na ulicach w obrazie: mieszanie dwóch stanów, wysokość jezdni, zmiana agenta na tym samym miejscu i światła nocą.
import test from 'node:test';
import assert from 'node:assert/strict';
import { barwyPojazdu, utworzRuchUlic } from '../dema/budowa-miasta/ruchUlic3D.js';
import { R, REKORD, SW } from '../dema/pojazdy-miasta/dane.js';
import { GDZIE_JEST, nowyStan, utworzBufor, wpisz, zajmij, zwolnij } from '../src/game/cityBuilder/agenciBufor.js';

/** Pula pojazdów bez karty graficznej: te same pola, których używa moduł. */
function pula(pojemnosc = 8) {
  const M = ['miejski', 'rodzinny', 'lotny'].map((nazwa) => ({ nazwa, rodzaj: nazwa === 'lotny' ? 'latajacy' : 'jezdzacy' })), rek = new Float32Array(pojemnosc * REKORD), wolne = [], zywe = new Set();
  let koniec = 0;
  return { M, rek, zywe, dodaj(m, p) { const s = wolne.length ? wolne.pop() : koniec < pojemnosc ? koniec++ : -1; if (s < 0) return s; rek.fill(0, s * REKORD, (s + 1) * REKORD); for (const k in p) rek[s * REKORD + R[k]] = p[k]; rek[s * REKORD + R.model] = m; zywe.add(s); return s; }, usun(s) { zywe.delete(s); wolne.push(s); } };
}
const auto = (B, model = 0, ziarno = 12345) => zajmij(B, { klasa: 1, grupa: 0, cel: 0, model, ziarno, numer: 7 });
const blisko = (a, b, e = 1e-4) => assert.ok(Math.abs(a - b) < e, `${a} zamiast ${b}`);

test('auto stoi między dwoma stanami, na wysokości gruntu i nachylone ze stokiem', () => {
  const poj = pula(), B = utworzBufor(4), i = auto(B), stok = (x) => 0.1 * x, ruch = utworzRuchUlic({ poj, wysokosc: stok });
  wpisz(B, i, GDZIE_JEST.ulica, 10, 5, NaN, 0, 0, 0, SW.pozycyjne);
  nowyStan(B, 0.1); wpisz(B, i, GDZIE_JEST.ulica, 11, 5, NaN, 0, 1, 0, SW.pozycyjne);
  ruch.klatka(B, { a: 0.25 });
  blisko(poj.rek[R.x], 10.25); blisko(poj.rek[R.z], 0.1 * 10.25 + 0.03); blisko(poj.rek[R.pochylenie], Math.atan(0.1)); blisko(poj.rek[R.przechyl], 0); blisko(poj.rek[R.obrot], 0.25);
  assert.equal(poj.rek[R.swiatla], SW.pozycyjne);
  ruch.klatka(B, { a: 1, noc: 1 });
  assert.equal(poj.rek[R.swiatla] & SW.glowne, SW.glowne);
});

test('na moście liczy się wysokość od agentów, a wjazd z drogi nie skacze', () => {
  const poj = pula(), B = utworzBufor(4), i = auto(B), ruch = utworzRuchUlic({ poj, wysokosc: () => 2 });
  wpisz(B, i, GDZIE_JEST.ulica, 0, 0, NaN, 0, 0, 0, 0);
  nowyStan(B, 0.1); wpisz(B, i, GDZIE_JEST.ulica, 1, 0, 2.13, 0, 1, 0, 0);
  ruch.klatka(B, { a: 0.5 }); blisko(poj.rek[R.z], 2.08);
  nowyStan(B, 0.2); wpisz(B, i, GDZIE_JEST.ulica, 2, 0, 2.23, 0, 2, 0, 0);
  ruch.klatka(B, { a: 1 }); blisko(poj.rek[R.z], 2.23); blisko(poj.rek[R.pochylenie], Math.atan(0.1), 1e-3);
});

test('działko straży: kąt z listy gaszących trafia do rekordu tego wozu, a wóz bez modelu niczego nie psuje', () => {
  const poj = pula(), B = utworzBufor(4), ruch = utworzRuchUlic({ poj }), a = auto(B, 0), b = auto(B, 1), bez = auto(B, 40);
  for (const i of [a, b, bez]) wpisz(B, i, GDZIE_JEST.osiedle, i, 0, NaN, 0, 0, 0, 0);
  ruch.klatka(B, { dzialka: [{ slot: b, kat: -1.2 }, { slot: bez, kat: 2 }] }); const kat = (i) => { for (const s of poj.zywe) if (Math.abs(poj.rek[s * REKORD + R.x] - i) < 1e-6) return poj.rek[s * REKORD + R.wychyl]; return NaN; }; blisko(kat(b), -1.2); blisko(kat(a), 0);
  ruch.klatka(B, { dzialka: [{ slot: b, kat: 0.4 }] }); blisko(kat(b), 0.4); ruch.klatka(B);
});

test('nowy agent na tym samym miejscu dostaje nowe auto, garaż i pieszy bez modelu się nie rysują', () => {
  const poj = pula(), B = utworzBufor(4), ruch = utworzRuchUlic({ poj });
  let i = auto(B, 0);
  wpisz(B, i, GDZIE_JEST.ulica, 0, 0, NaN, 0, 0, 0, 0); ruch.klatka(B);
  assert.equal(poj.zywe.size, 1);
  zwolnij(B, i); i = auto(B, 1, 99); wpisz(B, i, GDZIE_JEST.ulica, 500, 0, NaN, 0, 0, 0, 0); ruch.klatka(B, { a: 0 });
  assert.equal(poj.zywe.size, 1); assert.equal(poj.rek[R.model], 1); blisko(poj.rek[R.x], 500);
  B.ukryty[i] = 1; ruch.klatka(B); assert.equal(poj.zywe.size, 0);
  const p = zajmij(B, { klasa: 3, grupa: 0, cel: 0, model: 40, ziarno: 1, numer: 9 });
  wpisz(B, p, GDZIE_JEST.chodnik, 0, 0, NaN, 0, 0, 1, 0);
  assert.equal(ruch.klatka(B).bezModelu, 1); assert.equal(poj.zywe.size, 0);
  assert.equal(ruch.klatka(utworzBufor(2)).agenci, 0);
});

test('pełna pula niczego nie psuje, a barwy są powtarzalne', () => {
  const poj = pula(2), B = utworzBufor(8), ruch = utworzRuchUlic({ poj });
  for (let k = 0; k < 4; k++) wpisz(B, auto(B, 0, k * 1e9), GDZIE_JEST.ulica, k, 0, NaN, 0, 0, 0, 0);
  assert.equal(ruch.klatka(B).rysowane, 2);
  assert.deepEqual(barwyPojazdu('rodzinny', 4e9), barwyPojazdu('rodzinny', 4e9));
  assert.notEqual(barwyPojazdu('policja', 1)[0], undefined);
  assert.notDeepEqual(barwyPojazdu('aerotaxi', 1, 4), barwyPojazdu('aerotaxi', 1, 2), 'karetka lotnicza nie wygląda jak taksówka');
  assert.deepEqual(barwyPojazdu('policja', 1, 4), barwyPojazdu('policja', 1));
  assert.equal(ruch.agentPrzy(B, (x) => [x * 100, 0], 104, 0), 1);
});
