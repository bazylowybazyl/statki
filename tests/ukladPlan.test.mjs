// Układ osiedli (dema/budynki-miasta/uklad.js) z planem miasta (src/game/cityPlan/): opcja `plan` tylko odbiera oczka
// zabudowie — plan z samą „zabudową” daje wynik identyczny jak bez planu; z prawdziwym planem żadna bryła nie stoi na
// oczku drogi, działki, placu ani wody; ziemia przy łukach rond (strefy nieregularne planu) jest zabudowana. Cele: żywe
// `cityTargets` albo nagranie testów planu. Bez modeli GLB.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { planMiasta, UZYCIA } from '../src/game/cityPlan/planMiasta.js';
import { oczkoW } from '../src/game/cityPlan/zapytaniaPlanu.js';
import { wKsztalcie } from '../src/game/cityPlan/ksztalty.js';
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
// spis budowli łączonych kupionego generatora (migawka, bez modeli GLB) — tryb domyślny strony złożonej
const SPIS_LZ = JSON.parse(readFileSync(new URL('./helpers/lzSpis.json', import.meta.url), 'utf8')).modele;
/** Rzut bryły w układzie siatki (u — długi bok kwartału): połowy wymiarów [m]. */
const POLOWY = { kwartal: [112, 77], kompleks: [360, 258], zespol: [235, 168], arkologia: [235, 168], wieza: [50, 50] };

for (const P of PRZYPADKI) {
  const rek = { dir: [0, 0, 1], ...P.rek };

  test(`układ osiedli z planem (${P.nazwa}): plan z samą zabudową = wynik bez planu`, () => {
    const plan = planMiasta(rek, celeDla(P));
    // plan na siatce stałej (bez `linie`) z samą zabudową — sam filtr oczek, bez siatki gęstej
    const pelny = { ...plan, siatka: { ...plan.siatka, linie: undefined }, strefyZabudowy: [], oczka: { ...plan.oczka, uzycie: new Uint8Array(plan.oczka.uzycie.length).fill(ZABUDOWA) } };
    const bez = ukladMiasta(rek, celeDla(P));
    const z = ukladMiasta(rek, celeDla(P), { plan: pelny });
    assert.equal(JSON.stringify(z), JSON.stringify(bez));
  });

  test(`układ osiedli z planem (${P.nazwa}): bryły tylko na oczkach „zabudowa”`, () => {
    const plan = planMiasta(rek, celeDla(P));
    const u = ukladMiasta(rek, celeDla(P), { plan });
    const bez = ukladMiasta(rek, celeDla(P));
    const [ux, uy] = plan.siatka.u, [vx, vy] = plan.siatka.v;
    const { N, W, uzycie } = plan.oczka;
    const naOczku = (x, y) => {
      const { i, j } = oczkoW(plan, x, y);
      if (i < -N || i > N || j < -N || j > N) return -1;
      return uzycie[(i + N) * W + (j + N)];
    };
    let sprawdzone = 0;
    for (const p of u.pozycje) {
      if (p.rodzaj === 'nabrzeze') continue;               // pas nabrzeży leży za siatką oczek (przy brzegu)
      if (p.pierzeja) continue;                             // zabudowa strefy nieregularnej (klin, łuk) — poza siatką oczek
      if (p.zastepczy) { assert.equal(UZYCIA[naOczku(p.x, p.y)], 'dzialka', `zastępczy ${p.zastepczy} poza działką`); continue; }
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
    // siatka gęsta: szerokie drogi biorą tylko swoją szerokość, działki mają zabudowę zastępczą, kliny i łuki — zabudowę
    // stref nieregularnych; klocków co najmniej tyle, co bez planu
    assert.ok(u.pozycje.length >= bez.pozycje.length, `pozycje: ${u.pozycje.length} z planem, ${bez.pozycje.length} bez`);
    assert.ok(u.liczby.strefy.budynki > 0 && Object.keys(u.liczby.zastepcze).length > 0);
  });

  test(`układ osiedli z planem (${P.nazwa}): ziemia przy łukach rond zabudowana`, (t) => {
    const plan = planMiasta(rek, celeDla(P));
    // tryb domyślny strony złożonej: `lz` z wieżami `ccg` w strefach nieregularnych
    const u = ukladMiasta(rek, celeDla(P), { plan, lz: { modele: SPIS_LZ } });
    const reszty = plan.strefyZabudowy.filter((z) => z.reszta);
    const strefowe = u.pozycje.filter((p) => p.pierzeja);
    // próbki 30 m za krawędzią pierścienia ronda (co 5°): próbka w reszcie strefy = ziemia przy łuku; najbliższy
    // budynek strefy w 90 m (front pierzei przy łuku — rzut do ~100 × 76 m)
    let przyLuku = 0, zabudowane = 0;
    for (const r of plan.ronda) {
      const c = Math.cos(r.obrot), sn = Math.sin(r.obrot);
      for (let k = 0; k < 72; k++) {
        const f = (k / 72) * Math.PI * 2, a = r.a + r.pas / 2 + 30, b = r.b + r.pas / 2 + 30;
        const lx = a * Math.cos(f), ly = b * Math.sin(f), x = r.x + c * lx - sn * ly, y = r.y + sn * lx + c * ly;
        if (!reszty.some((z) => wKsztalcie(z.reszta, x, y))) continue;
        przyLuku++;
        if (strefowe.some((p) => (p.x - x) ** 2 + (p.y - y) ** 2 < 90 * 90)) zabudowane++;
      }
    }
    t.diagnostic(`ronda ${plan.ronda.length}, próbki przy łuku ${przyLuku}, zabudowane ${zabudowane}`);
    if (plan.ronda.length) assert.ok(przyLuku > 0, 'brak ziemi stref przy łukach rond');
    assert.ok(zabudowane >= 0.9 * przyLuku, `przy łukach zabudowane ${zabudowane} z ${przyLuku}`);
  });
}
