// Układ osiedli (dema/budynki-miasta/uklad.js) z planem miasta (src/game/cityPlan/): opcja `plan` tylko odbiera oczka
// zabudowie — plan z samą „zabudową” daje wynik identyczny jak bez planu; z prawdziwym planem żadna bryła nie stoi na
// oczku drogi, działki, placu ani wody. Cele: żywe `cityTargets` albo nagranie testów planu. Bez modeli GLB.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { planMiasta, UZYCIA } from '../src/game/cityPlan/planMiasta.js';
import { ukladMiasta } from '../dema/budynki-miasta/uklad.js';

const SIEGE = new URL('../src/3d/planetGen/planetGenSiege.js', import.meta.url);
const NAGRANIE = new URL('./helpers/cityPlanCele.json', import.meta.url);
const cityTargets = process.env.CITYPLAN_CELE !== 'nagrane' && existsSync(SIEGE) ? (await import(SIEGE.href)).cityTargets : null;
const LICZBY = { Infinity: Infinity, '-Infinity': -Infinity, NaN: NaN, '-0': -0 };
const NAGRANE = cityTargets ? null : JSON.parse(readFileSync(NAGRANIE, 'utf8'), (k, v) => (typeof v === 'string' && Object.hasOwn(LICZBY, v) ? LICZBY[v] : v));

// te same nazwy i rekordy co w tests/cityPlan.test.mjs (nagranie celów)
const PRZYPADKI = [
  { nazwa: 'neon stolica z morzem i rzeką', rek: { radiusKm: 9, sea: [0.8, -0.6], rot: 0.35, seed: 417.3, style: 'neon', capital: true, kind: 'ujscie' } },
  { nazwa: 'monument stolica z morzem', rek: { radiusKm: 10, sea: [-0.2, 0.98], rot: 1.1, seed: 88.25, style: 'monument', capital: true, kind: 'wybrzeze' } },
  { nazwa: 'neon miasto 6 km', rek: { radiusKm: 6, sea: [0.3, 0.95], rot: 0.9, seed: 712.6, style: 'neon', capital: false, kind: 'ujscie' } }
];
const celeDla = (p) => (cityTargets ? cityTargets([{ dir: [0, 0, 1], ...p.rek }], 6000) : structuredClone(NAGRANE[p.nazwa]));
const ZABUDOWA = UZYCIA.indexOf('zabudowa');
/** Rzut bryły w układzie siatki (u — długi bok kwartału): połowy wymiarów [m]. */
const POLOWY = { kwartal: [112, 77], kompleks: [360, 258], zespol: [235, 168], arkologia: [235, 168], wieza: [50, 50] };

for (const P of PRZYPADKI) {
  const rek = { dir: [0, 0, 1], ...P.rek };

  test(`układ osiedli z planem (${P.nazwa}): plan z samą zabudową = wynik bez planu`, () => {
    const plan = planMiasta(rek, celeDla(P));
    const pelny = { ...plan, oczka: { ...plan.oczka, uzycie: new Uint8Array(plan.oczka.uzycie.length).fill(ZABUDOWA) } };
    const bez = ukladMiasta(rek, celeDla(P));
    const z = ukladMiasta(rek, celeDla(P), { plan: pelny });
    assert.equal(JSON.stringify(z), JSON.stringify(bez));
  });

  test(`układ osiedli z planem (${P.nazwa}): bryły tylko na oczkach „zabudowa”`, () => {
    const plan = planMiasta(rek, celeDla(P));
    const u = ukladMiasta(rek, celeDla(P), { plan });
    const bez = ukladMiasta(rek, celeDla(P));
    const [ux, uy] = plan.siatka.u, [vx, vy] = plan.siatka.v, [OU, OV] = plan.siatka.oczko;
    const { N, W, uzycie } = plan.oczka;
    const naOczku = (x, y) => {
      const i = Math.round((x * ux + y * uy) / OU), j = Math.round((x * vx + y * vy) / OV);
      if (i < -N || i > N || j < -N || j > N) return -1;
      return uzycie[(i + N) * W + (j + N)];
    };
    let sprawdzone = 0;
    for (const p of u.pozycje) {
      if (p.rodzaj === 'nabrzeze') continue;               // pas nabrzeży leży za siatką oczek (przy brzegu)
      const [hu, hv] = POLOWY[p.rodzaj] || [40, 40];
      // próbki rzutu (bez 20 m marginesu — ulice między oczkami bloku należą do osiedla)
      for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) {
        const du = a * Math.max(0, hu - 20), dv = b * Math.max(0, hv - 20);
        const x = p.x + ux * du + vx * dv, y = p.y + uy * du + vy * dv;
        const kod = naOczku(x, y);
        assert.equal(kod, ZABUDOWA, `${p.rodzaj} (${p.x}, ${p.y}) na oczku „${UZYCIA[kod] ?? 'poza'}”`);
        sprawdzone++;
      }
    }
    assert.ok(sprawdzone > 200, `za mało brył: ${sprawdzone / 9}`);
    // plan odbiera zabudowę (drogi, działki, plac, woda), ale miasto zostaje miastem
    assert.ok(u.pozycje.length < bez.pozycje.length && u.pozycje.length > 0.5 * bez.pozycje.length, `pozycje: ${u.pozycje.length} z planem, ${bez.pozycje.length} bez`);
  });
}
