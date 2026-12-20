// Nowa gra — obrona punktowa: KROK WALKI z pociskami PD w locie (pętla pocisków, trafienia w małe cele, wieże PD z celami
// i strzałami, tor przez własny okręt po rozrzucie) w stanie ustalonym JIT — pamięć na krok (osobny plik: własny
// proces node; po innych pomiarach w tym samym procesie JIT jest w innym stanie i liczby skaczą ×3).
// Liczby 2026-12-15 (Node, trzy Bellatory, 36 rakiet, po czterech salwach rozgrzewki): bez PD ~4,7 KB na krok (lot rakiet),
// z PD ~8,6 KB — z tego ~2 KB to zapytania toru po siatce trafień (`promienOdcinka` → `promienWObiekty`, ~4–5 KB na zapytanie,
// ~0,45 zapytania na krok — dług kodu promienia sesji broni, reguła `obrona-punktowa-gra`). Próg łapie powrót dawnych
// kosztów (zegar na każdy pocisk w `_zderzenie`, wylot lufy bez optymalizacji, zdarzenie przez parametry domyślne — ~13 KB).
import test from 'node:test';
import assert from 'node:assert/strict';
import { saDaneOkretow, scenaAi } from './helpers/aiScena.mjs';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';
import { DLUGI } from './helpers/dlugie.mjs';

const BEZ = saDaneOkretow ? {} : { skip: 'brak danych okrętów (assets/statki-szkielet)' };

test('krok walki z pociskami PD w locie (stan ustalony): pamięć na krok w budżecie', BEZ.skip ? BEZ : DLUGI, async () => {
  const { NASTAWY_GRY } = await import('../src/okrety-szkielet/walka/bronie.js');
  const sc = await scenaAi('atlas', []);
  sc.ai.krok = () => {};
  let W, gp;
  const ids = [];
  const ustawOkrety = () => {
    W = sc.walka;
    W.ustawNastawy(NASTAWY_GRY);
    const g = sc.gracz, p = g.model.ramaM.o;
    gp = g.model.bodies[0].pos;
    ids.length = 0;
    for (const dx of [-1800, 0, 1800]) {
      const id = sc.dodajOkret('bellator', { x: p[0] + dx, y: p[1] + 12000, z: p[2], kurs: 0, strona: 'piraci', ai: true });
      sc.ai.rozkaz('wlacz', id, true); W.celeWskazane(id, [g.id]); ids.push(id);
    }
  };
  ustawOkrety();
  const salwa = () => { for (const id of ids) { const ok = sc.okrety.find((o) => o.id === id), T = W.wiezeOkretu(ok); for (let i = 0; i < T.n; i++) if (T.def[i].grupa === 3) { T.przel[i] = 0; T.salwa[i] = 0; } W.salwaRakiet(id); } };
  const dmin = () => { let d = Infinity; for (let s = 0; s < W.male.hi; s++) if (W.male.zyje[s]) d = Math.min(d, Math.hypot(W.male.x[s] - gp.x, W.male.y[s] - gp.y, W.male.z[s] - gp.z)); return d; };
  const doKonca = () => { for (let k = 0; k < 2000; k++) { sc.krok(); if (k > 60 && W.male.ile === 0) break; } };
  for (let r = 0; r < 4; r++) { salwa(); doKonca(); }
  let ost = null, najl = null;
  // runda = salwa, dolot do zasięgu PD, pomiar 30 kroków walki, koniec salwy; runda bez ognia PD (Atlas rozbity kolejnymi
  // salwami — obrona milczy) się nie liczy
  const runda = () => {
    if (sc.gracz.zniszczony) return Infinity;
    salwa();
    for (let k = 0; k < 2000; k++) { sc.krok(); if (dmin() < 3300) break; }
    const s0 = W.licz.pdStrzaly; let pd = 0;
    // Tak jak w ScenaSzkieletu.krok każda próbka radarowa należy do nowego kroku.
    const b = allocatedBytes(() => { W.male.nowyKrok(); W.krok(); pd += W.nPd; }, 30) / 30;
    ost = { b: Math.round(b), strzaly: W.licz.pdStrzaly - s0, pd: +(pd / 30).toFixed(1) };
    doKonca();
    if (ost.strzaly <= 5 || !(ost.pd > 0)) return Infinity;
    if (!najl || b < najl.b) najl = ost;
    return b;
  };
  // Przy opóźnionej kompilacji Atlas traci stanowiska przed ustaleniem się JIT.
  // Po sześciu salwach odtwórz tę samą próbę z nowymi okrętami poza pomiarem.
  let salwy = 0;
  const b = await untilSteady(() => {
    if (salwy >= 6 || sc.gracz.zniszczony) { sc.reset(); ustawOkrety(); salwy = 0; }
    salwy++;
    return runda();
  }, (x) => x < 12 * 1024);
  assert.ok(najl, `żadna runda z ogniem PD (ostatnia: ${JSON.stringify(ost)})`);
  assert.ok(b < 12 * 1024, `pamięć kroku walki z PD: ${Math.round(b)} B na krok (${JSON.stringify(najl)})`);
});
