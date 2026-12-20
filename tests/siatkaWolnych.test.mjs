// Siatka płyt w locie (`src/okrety-szkielet/walka/siatkaWolnych.js`): nie gubi żadnej płyty, w której pudło wchodzi odcinek
// pocisku (zgodność z pełnym przeglądem), płyty oderwane po budowie i duże też są kandydatkami, rozbite — nie.
// node --test tests/siatkaWolnych.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { SiatkaWolnych } from '../src/okrety-szkielet/walka/siatkaWolnych.js';
import { BrylyOkretow } from '../src/okrety-szkielet/plyty/lotOdlamkow.js';
import { POZA_FLOAT } from '../src/okrety-szkielet/plyty/plyty.js';
import { prng } from '../src/okrety-szkielet/stale.js';

function chmura(n, los, rozrzut) {
  const poza = new Float32Array(n * POZA_FLOAT), aabb = new Float32Array(n * 6), stan = new Uint8Array(n).fill(1), zapasPozy = new Float32Array(n), wolne = [];
  for (let o = 0; o < n; o++) {
    const q = [los() - 0.5, los() - 0.5, los() - 0.5, los() - 0.5], d = Math.hypot(...q), [w, x, y, z] = q.map((v) => v / d), b = o * POZA_FLOAT;
    const R = [1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y), 2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x), 2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)];
    for (let r = 0; r < 3; r++) { for (let k = 0; k < 3; k++) poza[b + r * 4 + k] = R[r * 3 + k]; poza[b + r * 4 + 3] = (los() - 0.5) * rozrzut * (r === 2 ? 0.2 : 1); }
    const duza = o % 97 === 0 ? 12 : 1;
    for (let k = 0; k < 3; k++) { const s = (los() - 0.5) * 20, h = (2 + los() * 30) * duza; aabb[o * 6 + k] = s - h; aabb[o * 6 + 3 + k] = s + h; }
    wolne.push(o);
  }
  return { st: { poza, stan, zapasPozy, wolne }, aabb };
}
/** Odcinek w pudło płyty (układ obiektu, ten sam test co `promienWObiekty`). */
function trafia(st, A, o, p, d, L) {
  const P = st.poza, b = o * POZA_FLOAT; let t0 = 0, t1 = L;
  for (let k = 0; k < 3; k++) {
    let l = 0, v = 0; for (let r = 0; r < 3; r++) { l += P[b + r * 4 + k] * (p[r] - P[b + r * 4 + 3]); v += P[b + r * 4 + k] * d[r]; }
    const mn = A[o * 6 + k] - 0.5, mx = A[o * 6 + 3 + k] + 0.5;
    if (Math.abs(v) < 1e-12) { if (l < mn || l > mx) return false; continue; }
    const a = (mn - l) / v, c = (mx - l) / v; t0 = Math.max(t0, Math.min(a, c)); t1 = Math.min(t1, Math.max(a, c)); if (t0 > t1) return false;
  }
  return true;
}

test('odłamek i 41 brył: te same pudła i kolejność co przy pełnym przeglądzie, bez zawyżania luzu', () => {
  const los = prng(1217);
  const okrety = Array.from({ length: 41 }, (_, id) => ({
    id, model: { ramaM: { R: [1,0,0,0,1,0,0,0,1], sh: [0,0,0],
      pos: [(id % 7 - 3) * 780, (Math.floor(id / 7) - 3) * 512, los() * 60] } },
    obrys: { x0: -270, x1: 270, y0: -140, y1: 140, z0: -55, z1: 55 }, mapa: { cell: 4 }
  }));
  const szybkie = new BrylyOkretow(okrety), pelne = new BrylyOkretow(okrety);
  szybkie.poKrokuSilnika(); pelne.poKrokuSilnika();
  pelne._siatka = false;
  const a = [], b = [];
  szybkie._odcinek = (s) => { a.push(s.id); return Infinity; };
  pelne._odcinek = (s) => { b.push(s.id); return Infinity; };
  let ile = 0;
  for (let k = 0; k < 1500; k++) {
    const x = (los() - 0.5) * 5500, y = (los() - 0.5) * 4000, z = (los() - 0.5) * 250;
    const skok = k % 10 ? 500 : 8000;
    const odcinek = [x, y, z, x + (los() - 0.5) * skok, y + (los() - 0.5) * skok, z + 15];
    a.length = b.length = 0;
    szybkie.zderzenie(...odcinek, {}); pelne.zderzenie(...odcinek, {});
    assert.deepEqual(a, b);
    assert.ok(szybkie.luz <= pelne.luz + 1e-8);
    ile += b.length;
  }
  assert.ok(ile > 100);
  assert.ok(szybkie.licz.testyPudel < pelne.licz.testyPudel / 3);
  szybkie.usun(okrety[0].model);
  assert.equal(szybkie._siatka, false);
  szybkie.poczatekKroku();
  okrety[1].model.ramaM.pos[0] += 1e6;
  szybkie.poKrokuSilnika();
  assert.equal(szybkie._siatka, false, 'przeskok na drugi koniec świata');
});

test('siatka płyt w locie: żadna trafiona płyta nie ginie, kandydatów jest wielokrotnie mniej niż płyt', () => {
  const los = prng(20261217), n = 1200, { st, aabb } = chmura(n, los, 6000), S = new SiatkaWolnych(n);
  const pozne = st.wolne.splice(n - 20);                     // oderwane dopiero po budowie siatki
  for (let o = 5; o < n; o += 50) st.stan[o] = 2;            // rozbite
  S.buduj(st, aabb);
  st.wolne.push(...pozne);
  const ZO = new Uint32Array(n), KO = new Int32Array(n); let trafien = 0, kand = 0;
  for (let i = 1; i <= 3000; i++) {
    const p = [0, 1, 2].map((k) => (los() - 0.5) * 7000 * (k === 2 ? 0.2 : 1)), f = los() * 2 * Math.PI, e = (los() - 0.5) * (i % 7 ? 0.6 : 3), d = [Math.cos(f) * Math.cos(e), Math.sin(f) * Math.cos(e), Math.sin(e)], L = 20 + los() * 1500;
    const m = S.kandydaci(st, ...p, ...d, L, ZO, i, KO, 0), zb = new Set(KO.subarray(0, m));
    assert.equal(zb.size, m, 'bez powtórzeń'); kand += m;
    for (const o of st.wolne) {
      if (st.stan[o] !== 1) { assert.ok(!zb.has(o), 'rozbita nie jest kandydatką'); continue; }
      if (trafia(st, aabb, o, p, d, L)) { trafien++; assert.ok(zb.has(o), `zgubiona płyta ${o}, odcinek ${i}`); }
    }
  }
  assert.ok(trafien > 200, `trafień ${trafien}`);
  assert.ok(kand / 3000 < n / 12, `średnio ${(kand / 3000).toFixed(0)} kandydatów z ${n}`);
});
