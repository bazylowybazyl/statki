// Układ zabudowy wycinka habitatu ringu (demo `dema/ring-miasto.html`, `dema/ring-miasto/uklad.js`): powtarzalny z ziarna,
// zabudowa w obrysie wycinka, budynki się nie nakładają, osiedla jednej rodziny, poziomy maleją od środka, bez pustych kwartałów.
// Katalog modeli Terra Novy z migawki `tests/helpers/ringMiastoKatalog.json` (katalog `dema/budynki-miasta/tn2/` nie jest w repo).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { katalogZRaportow, naroznikiRzutu, ukladRingMiasto, UKLAD_RING_MIASTO } from '../dema/ring-miasto/uklad.js';

const kat = katalogZRaportow(JSON.parse(readFileSync(new URL('./helpers/ringMiastoKatalog.json', import.meta.url), 'utf8')).modele);
const WYC = { dl: 9000, vMin: 0, vMax: 5400 };

test('katalog: modele umowy tn-1 rozpoznane z nazw', () => {
  assert.ok(kat.length >= 150, `modeli: ${kat.length}`);
  for (const t of ['os', 'kw', 'hc', 'wp', 'dw', 'pz', 'sz', 'hs', 'hz', 'zg']) assert.ok(kat.some((e) => e.typ === t), `brak typu ${t}`);
});

test('powtarzalny z ziarna, inne ziarno — inny układ', () => {
  const a = ukladRingMiasto(WYC, kat, { ziarno: 7 });
  const b = ukladRingMiasto(WYC, kat, { ziarno: 7 });
  const c = ukladRingMiasto(WYC, kat, { ziarno: 8 });
  assert.deepEqual(a, b);
  assert.notDeepEqual(a.budynki.map((x) => x.model), c.budynki.map((x) => x.model));
});

for (const skala of [1, 1.5, 2]) {
  test(`skala ${skala}: zabudowa w obrysie wycinka, bez nakładania, gęsto`, () => {
    const U = ukladRingMiasto(WYC, kat, { ziarno: 3, skala });
    assert.ok(U.budynki.length > 300, `budynków: ${U.budynki.length}`);
    // w obrysie (z marginesem od ścian)
    const m = UKLAD_RING_MIASTO.margines * skala;
    for (const b of U.budynki) {
      for (const [u, v] of naroznikiRzutu(b)) {
        assert.ok(Math.abs(u) <= WYC.dl / 2 + 1, `u ${u}`);
        assert.ok(v >= WYC.vMin + m - 1 && v <= WYC.vMax - m + 1, `v ${v}`);
      }
    }
    // bez nakładania: rzuty zmniejszone o 1,2 m (cokoły elementów pierzei stykają się) — test osi rozdzielających
    const rz = U.budynki.map((b) => naroznikiRzutu({ ...b, dl: b.dl - 1.2 * skala, gl: b.gl - 1.2 * skala }));
    const osie = (p) => [0, 1].map((k) => { const dx = p[k + 1][0] - p[k][0], dy = p[k + 1][1] - p[k][1]; const l = Math.hypot(dx, dy); return [-dy / l, dx / l]; });
    const rozdzielone = (p, q) => [...osie(p), ...osie(q)].some(([ax, ay]) => {
      const pr = (P) => P.map(([x, y]) => x * ax + y * ay);
      const a = pr(p), b = pr(q);
      return Math.max(...a) <= Math.min(...b) || Math.max(...b) <= Math.min(...a);
    });
    const poKwartale = new Map();
    U.budynki.forEach((b, i) => { if (!poKwartale.has(b.kwartal)) poKwartale.set(b.kwartal, []); poKwartale.get(b.kwartal).push(i); });
    for (const lista of poKwartale.values()) {
      for (let x = 0; x < lista.length; x++) for (let y = x + 1; y < lista.length; y++) {
        const i = lista[x], j = lista[y];
        assert.ok(rozdzielone(rz[i], rz[j]), `nakładają się ${U.budynki[i].model} i ${U.budynki[j].model} (kwartał ${U.budynki[i].kwartal})`);
      }
    }
    // kwartały: każdy zabudowany (bez pustych), sąsiednie kwartały rozdziela ulica — budynki różnych kwartałów się nie stykają
    assert.equal(U.kwartaly.filter((k) => k.rodzaj === 'pusty').length, 0);
    for (const k of U.kwartaly) assert.ok(U.budynki.some((b) => b.kwartal === U.kwartaly.indexOf(k)));
  });
}

test('poziomy maleją od środka wycinka; osiedle — jedna rodzina na rodzaj', () => {
  const U = ukladRingMiasto(WYC, kat, { ziarno: 5 });
  const sr = (p) => { const l = U.osiedla.filter((o) => o.poziom === p).map((o) => Math.abs(o.u)); return l.reduce((a, b) => a + b, 0) / Math.max(1, l.length); };
  for (const p of [1, 2, 3, 4]) assert.ok(U.osiedla.some((o) => o.poziom === p), `brak poziomu ${p}`);
  assert.ok(sr(4) < sr(3) && sr(3) < sr(2) && sr(2) < sr(1));
  // osiedla z pojedynczym modelem na kwartał (os, kw, centrum): kwartały osiedla z jednej rodziny
  for (const [n, o] of U.osiedla.entries()) {
    if (!['os', 'kw', 'centrum', 'centrumW'].includes(o.rodzaj)) continue;
    const kw = U.kwartaly.map((k, i) => ({ k, i })).filter(({ k }) => k.osiedle === n && k.rodzaj === o.rodzaj);
    const rodz = new Set(kw.flatMap(({ i }) => U.budynki.filter((b) => b.kwartal === i).map((b) => b.model.replace(/-z\d+$/, ''))));
    assert.ok(rodz.size <= 1, `osiedle ${n}: rodziny ${[...rodz]}`);
  }
});

test('maska: kwartały na przeszkodzie bez zabudowy, reszta bez zmian', () => {
  const bez = ukladRingMiasto(WYC, kat, { ziarno: 4 });
  const przeszkoda = (u, v, bok) => Math.abs(u) < 900 + bok / 2 && v < 2500 + bok / 2;
  const U = ukladRingMiasto(WYC, kat, { ziarno: 4, maska: przeszkoda });
  assert.ok(U.liczby.zablokowane > 10);
  for (const b of U.budynki) assert.ok(!(Math.abs(b.u) < 900 - 60 && b.v < 2500 - 60), `budynek ${b.model} na przeszkodzie (${b.u}, ${b.v})`);
  const klucz = (b) => `${b.model}@${b.u.toFixed(2)},${b.v.toFixed(2)}`;
  const zBez = new Set(bez.budynki.map(klucz));
  for (const b of U.budynki) assert.ok(zBez.has(klucz(b)), 'reszta układu jak bez maski');
});
