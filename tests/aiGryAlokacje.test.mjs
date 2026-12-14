// Nowa gra, krok 5 — AI OKRĘTÓW: mózg i stery pilota bez alokacji w stanie ustalonym (osobny plik: własny proces node —
// atrapy ciał z innych testów robią odczyty polimorficzne, a te pakują liczby). Model lotu `krokLotu` (`driveTransmission`)
// alokuje ~180 B na krok — dług wspólny z lotem gracza (reguła `ai-gry`), poza pomiarem.
import test from 'node:test';
import assert from 'node:assert/strict';
import { saDaneOkretow, scenaAi } from './helpers/aiScena.mjs';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';

const BEZ = saDaneOkretow ? {} : { skip: 'brak danych okrętów (assets/statki-szkielet)' };
const kroki = (sc, s) => { for (let k = 0, n = Math.round(s * 60); k < n; k++) sc.krok(); };
function wrog(sc, odl, dz = 0, model = 'bellator', dy = 0) {
  const p = sc.gracz.model.ramaM.o;
  const id = sc.dodajOkret(model, { x: p[0] + odl, y: p[1] + dy, z: p[2] + dz, kurs: Math.PI, strona: 'piraci', ai: true });
  return sc.okrety.find((o) => o.id === id);
}

test('mózg i stery pilota bez alokacji w stanie ustalonym (model lotu `krokLotu` — dług wspólny z graczem, poza pomiarem)', BEZ, async () => {
  const { decyzja } = await import('../src/okrety-szkielet/ai/mozg.js');
  const { steryZZamiaru } = await import('../src/okrety-szkielet/ai/pilot.js');
  const sc = await scenaAi('atlas', []);
  const b = wrog(sc, 3000); wrog(sc, 3500, 100, 'iron-skull', 1500);
  kroki(sc, 3);
  const A = b.ai, B = b.model.bodies[0];
  const mierz = (f) => untilSteady(() => allocatedBytes(f, 1200), (x) => x < 2048, { warm: () => { for (let i = 0; i < 3000; i++) f(); } });
  // decyzja (10 Hz): kilkadziesiąt B (liczby w pudełkach V8 z funkcji warstwy decyzji; wynik zależy od JIT) — strażnik
  // łapie regresję rzędu obiektu na wieżę na decyzję (20 wież × ≥ 16 B); pomiar w stanie ustalonym 70–150 B
  const bd = await untilSteady(() => allocatedBytes(() => decyzja(sc, b, A, 0.1, sc.ai.ust, sc.ai.K), 1200), (x) => x < 1200 * 256,
    { warm: () => { for (let i = 0; i < 3000; i++) decyzja(sc, b, A, 0.1, sc.ai.ust, sc.ai.K); } });
  assert.ok(bd < 1200 * 256, `alokacje decyzji: ${bd} B na 1200`);
  const bs = await mierz(() => steryZZamiaru(A.zam, B, 0.3, A.lot.spec, A.wej));
  assert.ok(bs < 2048, `alokacje sterów: ${bs} B na 1200`);
});

