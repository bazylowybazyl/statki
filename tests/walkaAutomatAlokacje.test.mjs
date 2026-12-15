// Nowa gra — kierowanie ogniem: krok wież z automatem (wybór celu wieży, cele wskazane, wyprzedzenie) bez alokacji
// w stanie ustalonym (osobny plik — własny proces node, jak `aiGryAlokacje`).
import test from 'node:test';
import assert from 'node:assert/strict';
import { saDaneOkretow, scenaAi } from './helpers/aiScena.mjs';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';

const BEZ = saDaneOkretow ? {} : { skip: 'brak danych okrętów (assets/statki-szkielet)' };

test('wieże gracza na automacie (cele wskazane i wróg) — krok wież bez alokacji', BEZ, async () => {
  const sc = await scenaAi('atlas', []);
  sc.walka.ustawNastawy({ zasiegDzial: 4 });
  sc.ai.krok = () => {};
  const g = sc.gracz, p = g.model.ramaM.o;
  const a = sc.dodajOkret('bellator', { x: p[0] + 1500, y: p[1] + 5000, z: p[2], kurs: 0, strona: 'piraci', ai: true });
  const b = sc.dodajOkret('frachtowiec', { x: p[0] - 1500, y: p[1] + 4500, z: p[2], kurs: 0, strona: 'neutralny' });
  sc.ai.rozkaz('wlacz', a, true);
  sc.walka.autoGrup(g.id, (1 << 1) | (1 << 2));
  sc.walka.celeWskazane(g.id, [b]);
  for (let k = 0; k < 60; k++) sc.krok();
  const W = sc.walka;
  // krok wież samego gracza: wybór celu automatu W KAŻDYM wywołaniu (zegar wyboru zerowany), celowanie z wyprzedzeniem,
  // wieże w przeładowaniu (strzał to zdarzenie: liczba losowa przeładowania z `prng` wychodzi w pudełku — 16 B na strzał)
  const T = W.wiezeOkretu(g);
  const f = () => { T.celT.fill(0); T.przel.fill(5); W._wieze(g); };
  const bajty = await untilSteady(() => allocatedBytes(f, 600), (x) => x < 2048, { warm: () => { for (let i = 0; i < 2000; i++) f(); } });
  assert.ok(bajty < 2048, `alokacje kroku wież z automatem (wybór celu co wywołanie): ${bajty} B na 600`);
  // ze strzałami (pula pełna — strzał nie dokłada pocisku): nic na wieżę i krok; na STRZAŁ (zdarzenie) — liczba losowa
  // przeładowania i zapytanie toru lufy po siatce trafień (`_torWlasny`: ta sama ścieżka co krok lecącego pocisku przy
  // okręcie — promień w płyty alokuje ~2–3,5 KB, dług tej ścieżki, reguła `walka-3d`)
  W.n = W.px.length;
  const f2 = () => { W._wieze(g); };
  const BUDZET_ZAPYTANIA = 5000;   // pomiar 12-15: 2,4–3,7 KB na zapytanie
  const mierz2 = () => { const q0 = W.licz.torTesty, b = allocatedBytes(f2, 600); return b - BUDZET_ZAPYTANIA * (W.licz.torTesty - q0); };
  const b2 = await untilSteady(mierz2, (x) => x < 600 * 64, { warm: () => { for (let i = 0; i < 2000; i++) f2(); } });
  assert.ok(b2 < 600 * 64, `alokacje kroku wież ze strzałami (po odjęciu budżetu zapytań toru): ${b2} B na 600`);
});
