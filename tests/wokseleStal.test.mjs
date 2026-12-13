// Stal (`src/3d/woksele/stal.js`) i obraz z części (`dema/miasto-lot/szablonOkretu.js`: skórowanie, części) — budowla pokazowa
// w demie miasta (`dema/miasto-lot/budowlaStalowa.js`).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stalNaWypieku, tabelaStali, STAL } from '../src/3d/woksele/stal.js';
import { szablonBudynku } from '../src/3d/woksele/szablon.js';
import { createWokseleSolver, KLASA_CIAGLA } from '../src/3d/woksele/solver.js';
import { STRONA, PARAMETRY } from '../src/3d/woksele/budowa.js';
import { skorPunktow, plytyModelu } from '../dema/miasto-lot/szablonOkretu.js';
import { wiezaKratowa } from '../dema/miasto-lot/budowlaStalowa.js';
import { ZNISZCZENIA } from '../dema/miasto-lot/zniszczenia.js';

const wieza = () => {
  const d = wiezaKratowa({ bok: 40, wys: 80, pietro: 20 });
  const sz = szablonBudynku({ pozycje: d.position, indeksy: d.index, normalne: null, dx: 10, g: 400, nakladka: ZNISZCZENIA.material, klucz: 'test-wieza' });
  return { d, sz };
};

test('stal: wszystkie wiązania w klasach ciągliwych 12–17, wytrzymałości × sila, wypiek betonu bez zmian', () => {
  const { sz } = wieza();
  const w = sz.w;
  const kopia = { klasaW: w.klasaW.slice(), Ft: w.Ft.slice(), Fc: w.Fc.slice(), szokW: w.szokW.slice() };
  const s = stalNaWypieku(w);
  let ile = 0;
  for (let q = 0; q < STRONA * w.n; q++) {
    if (w.nbr[q] < 0) continue;
    ile++;
    assert.ok(s.klasaW[q] >= KLASA_CIAGLA && s.klasaW[q] < KLASA_CIAGLA + 6);
    assert.equal(s.klasaW[q] - KLASA_CIAGLA, w.klasaW[q] % 6);
    assert.ok(Math.abs(s.Ft[q] - w.Ft[q] * STAL.sila) <= 1e-3 * Math.abs(w.Ft[q]) + 1e-6);
  }
  assert.ok(ile > 0);
  // beton nietknięty
  assert.deepEqual(w.klasaW, kopia.klasaW);
  assert.deepEqual(w.Ft, kopia.Ft);
  assert.deepEqual(w.Fc, kopia.Fc);
  assert.deepEqual(w.szokW, kopia.szokW);
  // tabela 12–17: twardy limit i mięknięcie z ciągliwości, bez kruszenia
  const t = tabelaStali(w);
  assert.equal(t.krusz, 0);
  assert.ok(Math.abs(t.twardy - (1 + STAL.ciagl * PARAMETRY.rozcHard)) < 1e-9);
  assert.equal(s.ciagl.iT.length, 6);
  assert.equal(s.kruszTab.length, 18);
});

test('solver: klasy ciągliwe tylko z flagą `ciagliwe` (bez niej pula jak dotąd)', () => {
  const a = createWokseleSolver({ maxNodes: 256 });
  const b = createWokseleSolver({ maxNodes: 256, ciagliwe: true });
  assert.equal(a.ciagliwe, false);
  assert.equal(b.ciagliwe, true);
  assert.deepEqual(Object.keys(a.kernele), Object.keys(b.kernele));
});

test('obraz z części: każda część z listą węzłów, wagi skóry sumują się do 1, część z tablicy `czesc` (bez zlewania)', () => {
  const { d, sz } = wieza();
  sz.z0 = 0;
  const sk = skorPunktow(sz, d.position);
  const m = d.position.length / 3;
  for (let v = 0; v < m; v++) {
    let s = 0;
    for (let t = 0; t < 4; t++) if (sk.idx[4 * v + t] >= 0) { s += sk.wag[4 * v + t]; assert.ok(sk.idx[4 * v + t] < sz.n); }
    assert.ok(Math.abs(s - 1) < 1e-5, `wierzchołek ${v}: suma wag ${s}`);
  }
  const pl = plytyModelu(sz, d, sk);
  assert.equal(pl.nP, d.nCzesci);
  for (let p = 0; p < pl.nP; p++) assert.ok(pl.defs[20 * p] >= 1, `część ${p} bez węzła`);
});
