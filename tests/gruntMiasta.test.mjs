// Grunt i drogi miasta (src/game/cityPlan/grunt/): powtarzalność, siatki bez NaN i zdegenerowanych trójkątów, jezdnie
// poza polami celów i działkami, ciągłość pasów ruchu (łączniki na skrzyżowaniach, przejścia na skos), estakady nad
// przecinanymi drogami z prześwitem, łącznice węzłów. Bez pomiaru czasu ściany.
import test from 'node:test';
import { DLUGI } from './helpers/dlugie.mjs';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { planMiasta } from '../src/game/cityPlan/planMiasta.js';
import { prostokatDzialki } from '../src/game/cityPlan/zapytaniaPlanu.js';
import { gruntMiasta } from '../src/game/cityPlan/grunt/gruntMiasta.js';
import { R, WYS, PRZESWIT_MIN } from '../src/game/cityPlan/grunt/przekroje.js';

// cele: żywe `cityTargets` (nieśledzony moduł sesji miasta), gdy jest, inaczej nagranie testów planu (te same nazwy)
const SIEGE = new URL('../src/3d/planetGen/planetGenSiege.js', import.meta.url);
const NAGRANIE = new URL('./helpers/cityPlanCele.json', import.meta.url);
const cityTargets = process.env.CITYPLAN_CELE !== 'nagrane' && existsSync(SIEGE) ? (await import(SIEGE.href)).cityTargets : null;
const LICZBY = { Infinity: Infinity, '-Infinity': -Infinity, NaN: NaN, '-0': -0 };
const NAGRANE = cityTargets ? null : JSON.parse(readFileSync(NAGRANIE, 'utf8'), (k, v) => (typeof v === 'string' && Object.hasOwn(LICZBY, v) ? LICZBY[v] : v));

const PRZYPADKI = [
  { nazwa: 'neon stolica z morzem i rzeką', rek: { radiusKm: 9, sea: [0.8, -0.6], rot: 0.35, seed: 417.3, style: 'neon', capital: true, kind: 'ujscie' } },
  { nazwa: 'ziemski stolica bez morza', rek: { radiusKm: 9, sea: null, rot: 0.35, seed: 417.3, style: 'ziemski', capital: true } },
  { nazwa: 'neon miasto 6 km', rek: { radiusKm: 6, sea: [0.3, 0.95], rot: 0.9, seed: 712.6, style: 'neon', capital: false, kind: 'ujscie' } }
];
const celeDla = (p) => (cityTargets ? cityTargets([{ dir: [0, 0, 1], ...p.rek, sea: p.rek.sea || [1, 0] }], 6000) : structuredClone(NAGRANE[p.nazwa]));
const _cache = new Map();
const dla = (p) => {
  if (!_cache.has(p.nazwa)) {
    const plan = planMiasta({ dir: [0, 0, 1], ...p.rek }, celeDla(p));
    _cache.set(p.nazwa, { plan, g: gruntMiasta(plan) });
  }
  return _cache.get(p.nazwa);
};
const odl = (ax, ay, bx, by) => Math.sqrt((bx - ax) ** 2 + (by - ay) ** 2);
const odlOdc = (px, py, ax, ay, bx, by) => {
  const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
  const t = L2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L2)) : 0;
  return odl(px, py, ax + dx * t, ay + dy * t);
};

for (const P of PRZYPADKI) {
  test(`grunt miasta (${P.nazwa}): ten sam wynik dla tego samego planu`, DLUGI, () => {
    const { plan, g } = dla(P);
    const h = gruntMiasta(plan);
    assert.deepEqual(h.liczby, g.liczby);
    assert.equal(h.kawalki.length, g.kawalki.length);
    for (let k = 0; k < g.kawalki.length; k++) {
      const a = g.kawalki[k], b = h.kawalki[k];
      assert.equal(`${a.warstwa}|${a.ix},${a.iy}`, `${b.warstwa}|${b.ix},${b.iy}`);
      for (const pole of ['pozycje', 'normalne', 'pow', 'noc', 'indeksy']) {
        assert.ok(Buffer.from(a[pole].buffer).equals(Buffer.from(b[pole].buffer)), `kawałek ${k}: ${pole}`);
      }
    }
    assert.equal(JSON.stringify(h.pasy.map((p) => [p.krawedz, p.kier, p.k, Array.from(p.punkty)])), JSON.stringify(g.pasy.map((p) => [p.krawedz, p.kier, p.k, Array.from(p.punkty)])));
  });

  test(`grunt miasta (${P.nazwa}): siatki bez NaN i bez zdegenerowanych trójkątów`, () => {
    const { g } = dla(P);
    assert.ok(g.kawalki.length > 20 && g.liczby.trojkaty > 50000);
    for (const k of g.kawalki) {
      for (const pole of ['pozycje', 'normalne', 'pow', 'noc']) for (const v of k[pole]) assert.ok(Number.isFinite(v), `${pole}: ${v}`);
      const Pp = k.pozycje, I = k.indeksy, nW = Pp.length / 3;
      assert.equal(I.length % 3, 0);
      for (let t = 0; t < I.length; t += 3) {
        const [a, b, c] = [I[t], I[t + 1], I[t + 2]];
        assert.ok(a < nW && b < nW && c < nW);
        const ux = Pp[3 * b] - Pp[3 * a], uy = Pp[3 * b + 1] - Pp[3 * a + 1], uz = Pp[3 * b + 2] - Pp[3 * a + 2];
        const wx = Pp[3 * c] - Pp[3 * a], wy = Pp[3 * c + 1] - Pp[3 * a + 1], wz = Pp[3 * c + 2] - Pp[3 * a + 2];
        const pole = 0.5 * Math.hypot(uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx);
        assert.ok(pole > 5e-5, `trójkąt zdegenerowany (pole ${pole}) w kawałku ${k.warstwa} ${k.ix},${k.iy}`);
      }
    }
  });

  test(`grunt miasta (${P.nazwa}): jezdnie, chodniki i krawężniki bez długich trójkątów (nic nie ucieka przez miasto)`, () => {
    const { g } = dla(P);
    const drogowe = new Set([R.jezdnia, R.chodnik, R.kraweznik, R.zielen, R.farba, R.kreska, R.zebra]);
    for (const k of g.kawalki) {
      const Pp = k.pozycje, I = k.indeksy;
      for (let t = 0; t < I.length; t += 3) {
        if (!drogowe.has(k.pow[4 * I[t]])) continue;
        if (k.normalne[3 * I[t] + 2] < 0.5) continue;      // ściany (lica płyt bloków mają 250 m) — tylko nawierzchnie
        for (const [a, b] of [[I[t], I[t + 1]], [I[t + 1], I[t + 2]], [I[t + 2], I[t]]]) {
          const d = odl(Pp[3 * a], Pp[3 * a + 1], Pp[3 * b], Pp[3 * b + 1]);
          assert.ok(d < 250, `krawędź trójkąta ${d.toFixed(0)} m (rodzaj ${k.pow[4 * a]}) w kawałku ${k.warstwa} ${k.ix},${k.iy} przy (${(Pp[3 * a] + k.ox).toFixed(0)}, ${(Pp[3 * a + 1] + k.oy).toFixed(0)})`);
        }
      }
    }
  });

  test(`grunt miasta (${P.nazwa}): jezdnie nie wchodzą na pola celów ani na działki`, DLUGI, () => {
    const { plan, g } = dla(P);
    const [ux, uy] = plan.siatka.u, [vx, vy] = plan.siatka.v;
    // prostokąt działki bez ulicy brzegowej (siatka gęsta: oczka w położeniach z szerokościami linii) − 0,5 m
    const prost = plan.dzialki.filter((d) => d.rodzaj !== 'wezel').map((d) => { const [u0, u1, v0, v1] = prostokatDzialki(plan, d, false); return [u0 + 0.5, u1 - 0.5, v0 + 0.5, v1 - 0.5, d]; });
    let n = 0;
    for (const k of g.kawalki) {
      if (k.warstwa !== 'grunt') continue;
      for (let i = 0; i < k.pow.length / 4; i++) {
        if (k.pow[4 * i] !== R.jezdnia || k.pozycje[3 * i + 2] > WYS.jezdnia + 0.05) continue;
        const x = k.pozycje[3 * i] + k.ox, y = k.pozycje[3 * i + 1] + k.oy;
        n++;
        for (const c of plan.cele) assert.ok(odl(x, y, c.x, c.y) >= c.r - 0.5, `jezdnia w polu celu ${c.kind} #${c.id} (${x.toFixed(1)}, ${y.toFixed(1)})`);
        const cu = x * ux + y * uy, cv = x * vx + y * vy;
        for (const [u0, u1, v0, v1, d] of prost) assert.ok(!(cu > u0 && cu < u1 && cv > v0 && cv < v1), `jezdnia na działce ${d.rodzaj} #${d.id} (${x.toFixed(1)}, ${y.toFixed(1)})`);
      }
    }
    assert.ok(n > 1000);
  });

  test(`grunt miasta (${P.nazwa}): pasy ruchu ciągłe — łączniki na skrzyżowaniach, przejścia na skos`, () => {
    const { g } = dla(P);
    const koniec = (p) => { const a = p.punkty, n = a.length; return [a[n - 3], a[n - 2], a[n - 1]]; };
    const poczatek = (p) => [p.punkty[0], p.punkty[1], p.punkty[2]];
    let bez = 0;
    for (const p of g.pasy) {
      if (p.typ !== 'droga') continue;
      assert.ok(p.punkty.length >= 6);
      if (!p.nastepne.length) { bez++; continue; }
      for (const nx of p.nastepne) {
        if (nx.lacznik < 0) {
          const a = koniec(p), b = poczatek(g.pasy[nx.pas]);
          assert.ok(odl(a[0], a[1], b[0], b[1]) < 0.05, `pas ${p.id} → ${nx.pas}: przerwa ${odl(a[0], a[1], b[0], b[1]).toFixed(3)} m`);
        } else {
          const L = g.laczniki[nx.lacznik];
          if (L.rodzaj === 'zjazd') {
            // zjazd na łącznicę odchodzi ze środka pasa skrajnego: początek przy osi pasa (odsunięcie łącznicy od jezdni)
            let d = Infinity;
            for (let q = 3; q < p.punkty.length; q += 3) d = Math.min(d, odlOdc(L.punkty[0], L.punkty[1], p.punkty[q - 3], p.punkty[q - 2], p.punkty[q], p.punkty[q + 1]));
            assert.ok(d < 12, `zjazd ${L.id}: ${d.toFixed(1)} m od pasa`);
            continue;
          }
          const a = koniec(p), b = poczatek(g.pasy[L.do]);
          assert.ok(odl(L.punkty[0], L.punkty[1], a[0], a[1]) < 1e-3, `łącznik ${L.id}: początek poza końcem pasu`);
          const n = L.punkty.length;
          assert.ok(odl(L.punkty[n - 3], L.punkty[n - 2], b[0], b[1]) < 1e-3, `łącznik ${L.id}: koniec poza początkiem pasu`);
        }
      }
    }
    // pas bez dalszej drogi tylko wyjątkowo (łata, w której każde inne ramię wymaga zawracania)
    const drog = g.pasy.filter((p) => p.typ === 'droga').length;
    assert.ok(bez <= drog * 0.002, `pasy bez kontynuacji: ${bez} z ${drog}`);
    // skręty w obie strony istnieją
    assert.ok(g.laczniki.some((l) => l.skret === 'lewo') && g.laczniki.some((l) => l.skret === 'prawo'));
  });

  test(`grunt miasta (${P.nazwa}): estakada nad przecinaną drogą z prześwitem, łącznice węzłów`, () => {
    const { plan, g } = dla(P);
    const ileWiaduktow = plan.mosty.filter((m) => m.typ === 'wiadukt').length;
    assert.equal(g.wiadukty.length, ileWiaduktow);
    for (const w of g.wiadukty) assert.ok(w.przeswit >= PRZESWIT_MIN, `wiadukt (${w.x}, ${w.y}) nad ${w.klasaPod}: prześwit ${w.przeswit} m`);
    // każdy węzeł o 4 ramionach ma 8 łącznic (4 łącznice i 4 pętle), półkoniczyna — co najmniej 2
    for (const w of plan.wezly) {
      const L = g.lacznice.filter((l) => l.wezel === w.wezel);
      const ram = w.ramiona.length;
      // węzeł ściśnięty przez pole celu traci łącznice, które weszłyby na pole (gruntMiasta) — wtedy co najmniej 2
      const celBlisko = plan.cele.some((c) => odl(c.x, c.y, w.x, w.y) < c.r + 1.6 * w.r + 120);
      if (ram >= 4 && !celBlisko) assert.equal(L.length, 8, `węzeł ${w.typ} (${w.x}, ${w.y}): ${L.length} łącznic`);
      else if (ram >= 4) assert.ok(L.length >= 2, `węzeł ${w.typ} przy celu (${w.x}, ${w.y}): ${L.length} łącznic`);
      else if (ram === 3) assert.ok(L.length >= 2, `półkoniczyna (${w.x}, ${w.y}): ${L.length} łącznic`);
      // łącznica łączy poziomy: początek i koniec na wysokości jezdni głównej (grunt ↔ estakada)
      for (const l of L) {
        const z0 = l.punkty[0][2], z1 = l.punkty[l.punkty.length - 1][2];
        assert.ok(Number.isFinite(z0) && Number.isFinite(z1));
        for (const q of l.punkty) assert.ok(q[2] > -0.01 && q[2] < WYS.estakada + 0.5);
      }
    }
  });
}
