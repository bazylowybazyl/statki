// Nowa gra — obrona punktowa: krok wież PD (zagrożenia okrętu, wybór celu wieży z linią ognia, wyprzedzenie, strzał) i test
// pocisku PD w małe cele bez alokacji w stanie ustalonym (osobny plik — własny proces node, jak `walkaAutomatAlokacje`).
import test from 'node:test';
import { DLUGI } from './helpers/dlugie.mjs';
import assert from 'node:assert/strict';
import { saDaneOkretow, scenaAi } from './helpers/aiScena.mjs';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';

const BEZ = saDaneOkretow ? {} : { skip: 'brak danych okrętów (assets/statki-szkielet)' };

test('wieże PD Atlasa przy salwie wroga w zasięgu — krok wież i test pocisku w małe cele bez alokacji', { ...BEZ, skip: BEZ.skip || DLUGI.skip }, async () => {
  const { NASTAWY_GRY } = await import('../src/okrety-szkielet/walka/bronie.js');
  const { trafienieMalych } = await import('../src/okrety-szkielet/walka/obronaPunktowa.js');
  const { indeksBroni } = await import('../src/okrety-szkielet/walka/walka.js');
  const sc = await scenaAi('atlas', []);
  sc.ai.krok = () => {};
  const W = sc.walka;
  W.ustawNastawy(NASTAWY_GRY);
  const g = sc.gracz, p = g.model.ramaM.o;
  const ws = [-1800, 0, 1800].map((dx) => {
    const id = sc.dodajOkret('bellator', { x: p[0] + dx, y: p[1] + 8000, z: p[2], kurs: 0, strona: 'piraci', ai: true });
    sc.ai.rozkaz('wlacz', id, true);
    return sc.okrety.find((q) => q.id === id);
  });
  W.ustawObrone('wyl');
  for (const b of ws) { W.celeWskazane(b.id, [g.id]); W.salwaRakiet(b.id); }
  // rakiety w zasięgu PD Atlasa (CIWS ×2 — 3 tys. j.), obrona dopiero teraz włączona
  const gp = g.model.bodies[0].pos;
  for (let k = 0; k < 600; k++) {
    sc.krok();
    let dmin = Infinity;
    for (let s = 0; s < W.male.hi; s++) if (W.male.zyje[s]) dmin = Math.min(dmin, Math.hypot(W.male.x[s] - gp.x, W.male.y[s] - gp.y, W.male.z[s] - gp.z));
    if (dmin < 2500) break;
  }
  W.ustawObrone('wszyscy');
  assert.ok(W.male.ile >= 20, `rakiety w locie: ${W.male.ile}`);
  const T = W.wiezeOkretu(g);
  // wybór celu w KAŻDYM wywołaniu (zegary zerowane), wieże w przeładowaniu
  const f = () => { T.pd.t.fill(0); T.przel.fill(5); W._wieze(g); };
  const b1 = await untilSteady(() => allocatedBytes(f, 600), (x) => x < 2048, { warm: () => { for (let i = 0; i < 2000; i++) f(); } });
  assert.ok(T.pd.nZ > 10 && [...T.pd.cel].some((s) => s >= 0), `zagrożenia ${T.pd.nZ}, wieże z celem`);
  assert.ok(b1 < 2048, `alokacje kroku wież PD (wybór celu co wywołanie): ${b1} B na 600`);
  // ze strzałami (pula pełna — strzał nie dokłada pocisku): najwyżej liczby losowe strzału (rozrzut 2, przeładowanie 1 —
  // `prng` sceny oddaje liczbę w pudełku, 16 B) — 64 B na STRZAŁ, nic na wieżę i krok
  const n0 = W.n; W.n = W.px.length;
  const f2 = () => { T.przel.fill(0); W._wieze(g); };
  let strzalyNaWyw = 0;
  const b2 = await untilSteady(() => {
    const s0 = T.pd.strzaly, b = allocatedBytes(f2, 600);   // strzały wieży (pula pełna — `licz.pdStrzaly` ich nie liczy)
    strzalyNaWyw = (T.pd.strzaly - s0) / 600;
    return b;
  }, (x) => x < 600 * 64 * Math.max(1, strzalyNaWyw), { warm: () => { for (let i = 0; i < 2000; i++) f2(); } });
  W.n = n0;
  assert.ok(strzalyNaWyw >= 3, `wieże PD strzelają: ${strzalyNaWyw} strzałów na wywołanie`);
  assert.ok(b2 < 600 * 64 * strzalyNaWyw, `alokacje kroku wież PD ze strzałami: ${b2} B na 600 (${strzalyNaWyw} strzałów na wywołanie)`);
  // pocisk PD w małe cele (pętla po rejestrze)
  const out = new Float64Array(2), bi = indeksBroni('ciws_mk1'), st = 1;
  const SG = new Float64Array(6);
  const f3 = (i) => { SG[0] = gp.x; SG[1] = gp.y + i; SG[2] = gp.z + 100; SG[3] = gp.x + 50; SG[4] = gp.y + 4000; SG[5] = gp.z + 300; trafienieMalych(W.male, st, bi, SG, out, -1); };
  const b3 = await untilSteady(() => allocatedBytes(f3, 2000), (x) => x < 4096, { warm: () => { for (let i = 0; i < 4000; i++) f3(i); } });
  assert.ok(b3 < 4096, `alokacje testu pocisku PD w małe cele: ${b3} B na 2000 (pudełko = 16 B na wywołanie)`);
});

