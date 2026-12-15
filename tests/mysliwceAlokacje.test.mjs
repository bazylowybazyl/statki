// Nowa gra — MYŚLIWCE: STRAŻNIK REGRESJI ALOKACJI kroku maszyn w stanie ustalonym (osobny plik — własny proces node:
// kształty obiektów z innych testów robią odczyty polimorficzne). To NIE jest test „zero alokacji”: progi dopuszczają
// pakowanie liczb w argumentach niewklejonych wywołań — pilot ≤ 64 B na maszynę na krok (JIT: 0 albo ~48 B), siatka < 4 KB
// na 500 przebiegów, zapytanie mózgu i separacja ≤ 48 B na maszynę, trafienie odcinka ≤ 80 B na wywołanie, mózg (takt 20 Hz)
// < 1 KB na takt (dawny mózg starej gry pakuje liczby — `Math.hypot`, wyniki niewklejonych funkcji; dług wspólny ze starą
// grą, reguła `mysliwce-gra`). Łapie alokację na kandydata, na parę albo obiekt na maszynę.
import test from 'node:test';
import assert from 'node:assert/strict';
import { saDaneOkretow, scenaAi } from './helpers/aiScena.mjs';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';

const BEZ = saDaneOkretow ? {} : { skip: 'brak danych okrętów (assets/statki-szkielet)' };

test('alokacje kroku maszyn w progach (pilot ≤ 64 B / maszynę, zapytania ≤ 48 B, trafienia ≤ 80 B, mózg < 1 KB / takt)', BEZ, async () => {
  const { runAdvancedFighterAI } = await import('../src/ai/fighterBrain.js');
  const { stepFighterFlight } = await import('../src/game/flight/fighterFlight.js');
  const sc = await scenaAi('atlas', []);
  const M = sc.mysliwce;
  M.rozkaz('z'); for (let i = 0; i < 300; i++) sc.krok();
  const p = sc.gracz.model.bodies[0].pos;
  M.rozkaz('wrogaEskadra', { x: p.x + 3000, y: p.y, z: p.z + 300, ile: 9 }); for (let i = 0; i < 240; i++) sc.krok();
  const L = M.lista, o = { ax: 0, ay: 0 }, buf = [], Z = M.zRef;
  // całe pętle (bez argumentów-liczb z zewnątrz — te pakuje sam pomiar)
  const pilot = () => { for (let i = 0; i < L.length; i++) { const f = L[i]; stepFighterFlight(f, 1 / 60); f.x -= f.vx / 60; f.y -= f.vy / 60; } };
  const siatka = () => M._siatka();
  const zapytania = () => { for (let i = 0; i < L.length; i++) { M.zapytaj(L[i].x, L[i].y, 3000, buf); M.separacja(L[i], o); } };
  const trafienia = () => { for (let i = 0; i < L.length; i++) { const f = L[i]; M.trafOdcinek(f.x - 40, f.y, f.z + Z, f.x + 40, f.y, f.z + Z, 3); } };
  const mierz = (fn, n, prog) => untilSteady(() => allocatedBytes(fn, n), (x) => x < prog, { warm: () => { for (let i = 0; i < 2000; i++) fn(); } });
  // pilot (dawny moduł `fighterFlight.js`): zależnie od decyzji wklejania JIT bywa 0 albo ~48 B na maszynę na krok (liczby
  // w argumentach pomocników pionu niewklejonych w danym przebiegu — dwa przebiegi tego samego kodu dają oba wyniki);
  // strażnik łapie regresję rzędu obiektu na maszynę
  const progP = 200 * L.length * 64;
  const bp = await mierz(pilot, 200, progP);
  assert.ok(bp < progP, `pilot ${L.length} maszyn: ${bp} B na 200 kroków`);
  const bs = await mierz(siatka, 500, 4096);
  assert.ok(bs < 4096, `siatka: ${bs} B na 500`);
  // zapytanie z liczbami w argumentach (jak `SW.queryAIGrid(npc.x, npc.y, r)` mózgu): pakowanie argumentów przy wywołaniu
  // niewklejonym (~32 B) — dopuszczone; strażnik łapie alokację NA KANDYDATA (dziesiątki maszyn w zasięgu)
  const progZ = 100 * L.length * 48;
  const bz = await mierz(zapytania, 100, progZ);
  assert.ok(bz < progZ, `zapytania i separacja: ${bz} B na 100 przebiegów × ${L.length} maszyn`);
  const progT = 100 * L.length * 80;   // 7 liczb w argumentach (pakowanie przy wywołaniu z pomiaru; walka woła z liczb lokalnych)
  const bt = await mierz(trafienia, 100, progT);
  assert.ok(bt < progT, `trafienia: ${bt} B na 100 przebiegów × ${L.length} maszyn`);
  const f = L[3];
  const bm = await untilSteady(() => allocatedBytes(() => runAdvancedFighterAI(f, 0.05), 1000), (x) => x < 1000 * 1024,
    { warm: () => { for (let i = 0; i < 3000; i++) runAdvancedFighterAI(f, 0.05); } });
  assert.ok(bm < 1000 * 1024, `mózg: ${bm} B na 1000 taktów`);
});
