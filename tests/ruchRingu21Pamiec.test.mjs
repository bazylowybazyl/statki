// Ruch w ringu (`src/game/ringStocznia/ruchRingu21.js`, `ustepowanie21.js`): ile śmieci zostawia klatka obrazu i krok rdzenia. Osobny plik, bo
// V8 dobiera kod do tego, co już widział: w grze każda strona ma jeden egzemplarz modułu, a w testach ruchu powstają ich dziesiątki.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { describePlanet } from '../src/3d/planetGen/planetGenSpec.js';
import { ukladStoczni } from '../src/game/ringStocznia/ukladStoczni.js';
import { utworzRuchRingu21 } from '../src/game/ringStocznia/ruchRingu21.js';
import { utworzUstepowanie21 } from '../src/game/ringStocznia/ustepowanie21.js';
import { zbudujUklad } from '../src/gra/mapaUkladu.js';
import { dodajPlanete } from '../src/gra/planeta21/modul.js';
import { wejscieStoczni } from '../src/gra/stocznia/stanStoczni.js';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';

const DT = 1 / 60, m = zbudujUklad(undefined, { orbity: 10 }); dodajPlanete(m, describePlanet({ type: 'terran', seed: 21 }).rKm * 1000, 'ring');
const { orbita, montaz } = ukladStoczni(wejscieStoczni(m, [], 'C')).droga, K = 60 * orbita.krok;
const nowy = () => { const R = utworzRuchRingu21({ orbita, montaz }); return { R, U: utworzUstepowanie21(R) }; };
const gdzie = (R, czas, s, bok = 0, z = 0) => { R.WE[0] = czas; R.WE[1] = s; R.WE[2] = bok; R.WE[3] = z; return R.zbierz(); };

test('mało śmieci: klatka obrazu i krok rdzenia w środku ruchu', async () => {
  const { R } = nowy(), b = nowy(); let t = 100;
  const klatka = () => { t += DT; gdzie(R, t, K + 300 * t, 0, -300); }, krok = () => { t += DT; const s = K + 200 * t; b.U.przeszkoda(0, s, 300 * Math.sin(t / 9), -1110, .1 * Math.sin(t / 7), 925, 300, 180, 200, 30 * Math.cos(t / 9), 0); b.U.stan.ile = 1; b.R.WE[0] = t; b.R.WE[1] = s; b.R.WE[3] = -1110; b.U.krok(DT); };
  for (const [nazwa, f, prog] of [['klatka', klatka, 700], ['krok', krok, 1200]]) { for (let i = 0; i < 3000; i++) f(); const a = await untilSteady(() => allocatedBytes(f, 200) / 200, (v) => v < prog, { warm: () => { for (let i = 0; i < 1500; i++) f(); } }); assert.ok(a < prog, `${nazwa}: ${a.toFixed(0)} B`); }
});
