// Druk pod głowicą (`src/game/cityBuilder/glowicaDruku.js`): materiał i drukarka biorą wszystko z jednej tabeli przejazdów, a głowica
// jedzie tylko nad tym, co na danej wysokości naprawdę stoi (`obrysyDruku.js`, `dema/budynki-miasta/tn2/druk.json`).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DYSZ, GLOWICA, chwilaDruku, drukLinia, goraWarstwy, miejsceGlowicy, opisGlowicy, planDruku, postepDruku, szczytDruku, warstwaDruku, warstwaOd } from '../src/game/cityBuilder/glowicaDruku.js';
import { MASKA, czytajObrys, odstep, polaczCzesci, stoi } from '../src/game/cityBuilder/obrysyDruku.js';

const MODELE = JSON.parse(readFileSync(new URL('../dema/budynki-miasta/tn2/druk.json', import.meta.url), 'utf8')).modele;
const los = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
const cz = (x0, x1, y0, y1, m = null) => ({ r: [x0, x1, y0, y1], m });
const zPliku = (n) => { const o = czytajObrys(MODELE[n]), r = o.p[0].c.map((c) => c.r), X = Math.max(...r.map((v) => v[1])) - Math.min(...r.map((v) => v[0])), Y = Math.max(...r.map((v) => v[3])) - Math.min(...r.map((v) => v[2])); return { obrys: o, os: X >= Y ? 0 : 1, L: Math.max(X, Y), W: Math.min(X, Y), H: o.h, T: 3 + 0.2 * o.h + 0.0025 * X * Y }; };
const WIEZE = { h: 60, p: [{ od: 0, do: 12, c: [cz(-30, 30, -12, 12)] }, { od: 12, do: 60, c: [cz(-28, -12, -8, 8), cz(10, 28, -9, 9)] }] };
const SCHODKI = { h: 40, p: [{ od: 0, do: 10, c: [cz(-24, 24, -12, 12)] }, { od: 10, do: 20, c: [cz(-24, 12, -12, 12)] }, { od: 20, do: 30, c: [cz(-24, 0, -12, 12)] }, { od: 30, do: 40, c: [cz(-24, -12, -12, 6)] }] };
const DOMY = [
  ['dom bez obrysu', { L: 24, W: 14, H: 14, T: 6.6 }],
  ['fabryka z kominem', zPliku('tn-fz-52x54-d-z1')],
  ['kombinat z sześcioma wieżami, dwie drukarki', { ...zPliku('tn-fk-156x156-w-z1'), plan: 2 }, 3],
  ['kombinat, dwie od startu', { ...zPliku('tn-fk-156x156-w-z1'), plan: 2 }, 0],
  ['dwie wieże na cokole', { obrys: WIEZE, L: 60, W: 24, H: 60, T: 18 }],
  ['dwie wieże, druga drukarka od czwartej warstwy', { obrys: WIEZE, L: 60, W: 24, H: 60, T: 18, plan: 2 }, 4],
  ['schodkowy', { obrys: SCHODKI, L: 48, W: 24, H: 40, T: 14 }],
  ['kwartał z dziedzińcem', zPliku('tn-kw-78x78-n-z1')],
  ['wieżowiec, dwie drukarki', { L: 40, W: 40, H: 120, T: 31, plan: 2 }, 3],
  ['jazda wzdłuż y', { obrys: { h: 30, p: [{ od: 0, do: 30, c: [cz(-9, 11, -25, 27)] }] }, L: 52, W: 20, H: 30, T: 11, os: 1, cx: 1, cy: 1 }]
];
const uklad = ([, o, od2]) => Object.assign(opisGlowicy(planDruku(o)), { t0: 0, tempo: 1 / o.T }, od2 === undefined ? {} : { od2 });
/** Losowy punkt materiału: (a, l, z) w układzie jazdy. */
function punkt(o, D) {
  const z = los() * D.H * 0.9999;
  if (!o.obrys) return [(los() - 0.5) * o.L, (los() - 0.5) * o.W, z];
  const p = o.obrys.p.find((q) => z < q.do) ?? o.obrys.p.at(-1);
  for (;;) {
    const q = p.c[Math.floor(los() * p.c.length)], x = q.r[0] + los() * (q.r[1] - q.r[0]), y = q.r[2] + los() * (q.r[3] - q.r[2]);
    if (stoi(q, x, y)) return D.os ? [y - D.cy, D.cx - x, z] : [x - D.cx, y - D.cy, z];
  }
}
/** Czy w promieniu `e` od punktu jest pełna komórka części. */
function blisko(c, x, y, e) {
  const [x0, x1, y0, y1] = c.r, dx = (x1 - x0) / MASKA, dy = (y1 - y0) / MASKA;
  if (x < x0 - e || x > x1 + e || y < y0 - e || y > y1 + e) return false;
  if (!c.m) return true;
  for (let j = 0; j < MASKA; j++) for (let i = 0; i < MASKA; i++) if (c.m[j] >> i & 1 && x > x0 + i * dx - e && x < x0 + (i + 1) * dx + e && y > y0 + j * dy - e && y < y0 + (j + 1) * dy + e) return true;
  return false;
}
/** Dysza nad `l` świeci. */
const swieci = (h, l) => { const k = Math.floor(((l - h.l) / (2 * h.pol) + 0.5) * DYSZ); return k >= 0 && k < DYSZ && ((k < 16 ? h.m0 >> k : h.m1 >> (k - 16)) & 1) === 1; };

for (const q of DOMY) {
  const D = uklad(q), [nazwa, o] = q, P = D.P;
  test(`${nazwa}: w chwili powstania punktu głowica jest nad nim, a dysza nad nim pracuje`, () => {
    const h = {};
    let ciemne = 0;
    for (let i = 0; i < 4000; i++) {
      const [a, l, z] = punkt(o, D), p = chwilaDruku(D, a, l, z), w = warstwaDruku(D, p);
      assert.ok(p >= 0 && p <= 1 && z >= P.z[w] - 1e-6 && z <= P.z[w + 1] + 1e-6, 'w swojej warstwie');
      let blisko = null;
      for (const slot of [0, 1]) {
        miejsceGlowicy(D, p, slot, h);
        const czolo = GLOWICA.czolo * (P.z[w + 1] - P.z[w]);
        if (!blisko?.pracuje && Math.abs(a - h.a) <= czolo + 0.05 && Math.abs(l - h.l) <= h.pol + 0.05) blisko = { pracuje: h.pracuje, swieci: swieci(h, l), f: (z - P.z[w]) / (P.z[w + 1] - P.z[w]) };
      }
      assert.ok(blisko, `nikogo nad a=${a.toFixed(1)} l=${l.toFixed(1)} z=${z.toFixed(1)}`);
      // góra warstwy powstaje za czołem, więc przy samej krawędzi głowica bywa już za ścianą
      if (blisko.f < 0.05 && !(blisko.pracuje && blisko.swieci)) ciemne++;
    }
    assert.ok(ciemne < 12, `punktów przy krawędzi komórki: ${ciemne}`);
  });
  test(`${nazwa}: dysza świeci tylko nad materiałem, a pusta droga jest krótka`, () => {
    let praca = 0, puste = 0;
    const N = 3000, h = {};
    for (let i = 0; i < N; i++) {
      const p = (i + 0.5) / N, w = warstwaDruku(D, p);
      for (const slot of [0, 1]) {
        miejsceGlowicy(D, p, slot, h);
        if (!h.pracuje) { if (!slot) puste++; continue; }
        praca++;
        for (let k = 0; k < DYSZ; k++) {
          if (!((k < 16 ? h.m0 >> k : h.m1 >> (k - 16)) & 1)) continue;
          const l = h.l + ((k + 0.5) / DYSZ - 0.5) * 2 * h.pol, x = D.os ? D.cx - l : D.cx + h.a, y = D.os ? D.cy + h.a : D.cy + l;
          if (!o.obrys) { assert.ok(Math.abs(h.a) <= o.L / 2 && Math.abs(l) <= o.W / 2); continue; }
          // materiał gdzieś w tej warstwie, z dokładnością do komórki maski największej części
          const e = 1.5 * Math.max(o.L, o.W) / MASKA + 0.3, jest = o.obrys.p.some((v) => v.od < P.z[w + 1] && v.do > P.z[w] && v.c.some((c) => blisko(c, x, y, e)));
          assert.ok(jest, `dysza nad pustym: x=${x.toFixed(1)} y=${y.toFixed(1)} warstwa ${P.z[w].toFixed(1)}–${P.z[w + 1].toFixed(1)}`);
        }
      }
    }
    assert.ok(praca > 0.4 * N && puste < (o.plan === 2 ? 0.68 : 0.5) * N, `praca ${praca}, puste ${puste}`);
  });
  test(`${nazwa}: głowica jedzie bez skoków, wysokość warstw i kolejność się zgadzają`, () => {
    for (const slot of [0, 1]) {
      let p = null;
      const N = Math.ceil(o.T * 120);
      for (let i = 0; i <= N; i++) {
        const h = miejsceGlowicy(D, i / N, slot);
        if (p) assert.ok(Math.hypot(h.a - p.a, h.l - p.l) < 2.6 && Math.abs(h.z - p.z) < 2, `skok w ${(i / 120).toFixed(2)} s (${slot}): ${Math.hypot(h.a - p.a, h.l - p.l).toFixed(1)} m, ${(h.z - p.z).toFixed(1)} m w górę`);
        p = h;
      }
    }
    for (let i = 0; i < P.n; i++) { assert.ok(P.z[i + 1] > P.z[i] && P.p[i + 1] > P.p[i]); assert.ok(P.jedna[i].length, 'pusta warstwa nie dostaje przejazdu'); }
    assert.ok(Math.abs(P.z[P.n] - Math.max(1, o.H)) < 1e-9 && P.p[P.n] === 1);
    for (const t of [0.02, 0.4, 0.93]) assert.ok(goraWarstwy(D, t) >= P.z[warstwaDruku(D, t)] - 1e-9 && szczytDruku(D, t) <= D.H + 1e-9);
  });
}

test('komin i wieże: krótkie ruchy nad częścią, przelot z wyłączoną dyszą, cienkie warstwy szybciej', () => {
  const [, o] = DOMY[1], P = planDruku(o), hala = P.jedna[1][0], komin = P.jedna[P.n - 2];
  assert.ok(hala.a1 - hala.a0 > 40 && komin.length === 1 && komin[0].a1 - komin[0].a0 < 9, 'nad kominem głowica nie jeździ po całej fabryce');
  assert.ok((P.p[P.n - 1] - P.p[P.n - 2]) < 0.6 * (P.p[2] - P.p[1]), 'warstwa komina idzie szybciej niż piętro hali');
  const D = uklad(DOMY[4]), w = 5, h = {};
  assert.equal(D.P.jedna[w].length, 2);
  let przelot = 0;
  for (let i = 0; i < 400; i++) { miejsceGlowicy(D, D.P.p[w] + (D.P.p[w + 1] - D.P.p[w]) * i / 400, 0, h); if (h.a > -10 && h.a < 8) { przelot++; assert.ok(!h.pracuje && h.m0 === 0 && h.m1 === 0, 'między wieżami dysza jest wyłączona'); } }
  assert.ok(przelot > 3, 'przelot widać');
});

test('dwie drukarki: osobne części rozdzielone, długa na pół, a w tej samej chwili nigdy jedna na drugiej', () => {
  for (const q of DOMY.filter((v) => v[1].plan === 2)) {
    const D = uklad(q), a = {}, b = {};
    for (let i = 0; i <= 4000; i++) {
      miejsceGlowicy(D, i / 4000, 0, a); miejsceGlowicy(D, i / 4000, 1, b);
      if (Math.abs(a.z - b.z) < 6 && a.pracuje && b.pracuje) assert.ok(Math.abs(a.a - b.a) > 6 || Math.abs(a.l - b.l) > 6, `${q[0]}: razem przy ${i / 4000}`);
    }
    assert.ok(warstwaOd(D, 0) === 0 && warstwaOd(D, D.P.p[2] + 1e-4) === 3 && warstwaOd(D, 1) === D.P.n);
  }
});

test('wysokość z siatki, nie z obłokiem pary: nad kominem nie ma pustych przejazdów', () => {
  const [, o] = DOMY[1], P = planDruku({ ...o, H: o.H + 15 });
  assert.equal(P.H, o.obrys.h); assert.equal(P.n, planDruku(o).n);
});

test('rozbiórka to ten sam ruch wstecz', () => {
  const D = uklad(DOMY[1]), R = { ...D, t0: 10, tempo: -D.tempo };
  assert.ok(postepDruku(R, 10) < 1e-12); assert.equal(postepDruku(R, -1e4), 1);
  assert.ok(Math.abs(postepDruku(R, 10 - 5) - postepDruku({ ...D, t0: 0 }, 5)) < 1e-12);
});

test('wszystkie modele: tabela mieści się na karcie, głowica nie pędzi, prostokąty są rozłączne', () => {
  for (const n of Object.keys(MODELE)) {
    const o = zPliku(n), P = planDruku({ ...o, plan: 2 }), ile = P.jedna.flat().length + P.tory.flat(2).length;
    assert.ok(P.n <= GLOWICA.warstw && ile <= GLOWICA.przejazdow, `${n}: ${P.n} warstw, ${ile} przejazdów`);
    for (const p of o.obrys.p) for (let i = 0; i < p.c.length; i++) for (let j = i + 1; j < p.c.length; j++) assert.ok(odstep(p.c[i].r, p.c[j].r) > -0.21, `${n}: części na sobie`);
    let naj = 0; for (let i = 0; i < P.n; i++) for (const j of P.jedna[i]) naj = Math.max(naj, 2 * j.half / ((j.t1 - j.t0) * (P.p[i + 1] - P.p[i]) * o.T));
    assert.ok(naj <= 85, `${n}: średnio w przejeździe ${naj.toFixed(0)} m/s`);
    assert.ok(P.pieter <= 5, `${n}: ${P.pieter} pięter naraz`);
  }
});

test('duże modele z dwiema drukarkami: nie wpadają na siebie i nie pędzą, a mały przejazd widać', () => {
  const a = {}, b = {}, N = 1500;
  for (const n of Object.keys(MODELE)) {
    const o = zPliku(n);
    if (o.L * o.W < 4000 && o.H < 70) continue;
    const Tmin = 0.55 * o.T, D = Object.assign(opisGlowicy(planDruku({ ...o, Tmin, plan: 2 })), { od2: 0 }), P = D.P;
    let pa = null, blisko = Infinity, szybko = 0;
    for (let i = 0; i <= N; i++) {
      miejsceGlowicy(D, i / N, 0, a); miejsceGlowicy(D, i / N, 1, b);
      blisko = Math.min(blisko, Math.hypot(a.a - b.a, a.l - b.l, a.z - b.z));
      if (pa) szybko = Math.max(szybko, Math.hypot(a.a - pa[0], a.l - pa[1]), Math.hypot(b.a - pa[2], b.l - pa[3]));
      pa = [a.a, a.l, b.a, b.l];
    }
    assert.ok(blisko > 2.5 && szybko * N / Tmin < 180, `${n}: ${blisko.toFixed(1)} m, ${(szybko * N / Tmin).toFixed(0)} m/s`);
    for (let i = 0; i < P.n; i++) for (const s of [0, 1]) for (const j of P.tory[s][i]) assert.ok((j.t1 - j.t0) * (P.p[i + 1] - P.p[i]) * Tmin > 0.35, `${n}: przejazd ${((j.t1 - j.t0) * (P.p[i + 1] - P.p[i]) * Tmin).toFixed(2)} s`);
  }
});

test('fabryka z kominem i dwiema drukarkami: spokojne ruchy nad kominem, a słupek przy hali nie dostaje osobnego lotu', () => {
  const o = zPliku('tn-fz-78x54-d-z1'), Tmin = 0.55 * o.T, P = planDruku({ ...o, Tmin, plan: 2 });
  let kominy = 0;
  for (let i = 0; i < P.n; i++) for (const s of [0, 1]) for (const j of P.tory[s][i]) {
    const dt = (j.t1 - j.t0) * (P.p[i + 1] - P.p[i]) * Tmin, bok = Math.max(j.a1 - j.a0, 2 * j.pol);
    if (P.z[i] > 14) { kominy++; assert.ok(dt > 0.6 && 2 * j.half / dt < 20, `komin: ${dt.toFixed(2)} s, ${(2 * j.half / dt).toFixed(0)} m/s`); } else assert.ok(bok > GLOWICA.drobiazg.bok, `osobny lot do ${bok.toFixed(1)} m na ${P.z[i]}`);
  }
  assert.ok(kominy >= 3 && P.n >= 8, `${kominy} ruchów nad kominem, ${P.n} warstw`);
});

test('łączenie części i dawna linia', () => {
  assert.deepEqual(polaczCzesci([[0, 4, 0, 4], [5, 9, 0, 4], [30, 34, 0, 4]]), [[0, 9, 0, 4], [30, 34, 0, 4]]);
  assert.equal(polaczCzesci(Array.from({ length: 20 }, (_, i) => [i * 10, i * 10 + 3, 0, 3])).length, 6);
  const D = drukLinia(30);
  assert.equal(chwilaDruku(D, -20, 3, 15), chwilaDruku(D, 20, -3, 15));
  D.t0 = 10; D.tempo = 0.1;
  assert.equal(postepDruku(D, 15), 0.5); assert.equal(postepDruku(D, 100), 1);
});
