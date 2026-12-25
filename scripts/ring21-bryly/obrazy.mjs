#!/usr/bin/env node
// OBRAZKI PRZEKROJU pola kanału na tle prawdziwych trójkątów: `node scripts/ring21-bryly/obrazy.mjs [nazwa …] [--przerwa] [--miasto] [--dworce]`
//   → .tmp/kolizje/przekroj-<nazwa>.png. Kolory: `przekroj.mjs`. Bez nazw rysuje wszystkie ujęcia z listy.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { odczytajDrzewa } from '../../src/game/ringStocznia/bryly21/drzewo21.js';
import { utworzKanal21 } from '../../src/game/ringStocznia/bryly21/kanal21.js';
import { lukBramy21 } from '../../src/game/ringStocznia/bramy21.js';
import { okolica } from './swiat.mjs';
import { przekroj } from './przekroj.mjs';
import { ukladRingu } from './uklady.mjs';
import { REPO } from './siatki.mjs';

const arg = process.argv.slice(2), nazwy = arg.filter((a) => !a.startsWith('--')), F = { przerwa: arg.includes('--przerwa'), miastoB: arg.includes('--miasto'), dworce: arg.includes('--dworce') };
const uklad = ukladRingu(arg.includes('--ziemia') ? 'Ziemia' : 'Planeta 21', F), o = uklad.droga.orbita, plik = arg.find((a) => a.endsWith('.bin')) ?? join(REPO, 'assets/terra-nova/bryly21/kanal21.bin');
const K = utworzKanal21({ orbita: o, bryly: odczytajDrzewa(new Uint8Array(gunzipSync(readFileSync(plik)))), dworce: F.dworce }), g = lukBramy21(o, 0), s = 60 * o.krok, wB = (p) => p * o.krok;
/** [nazwa, luk środka, połowa okna wzdłuż, oś (0 lot, 1 bok, 2 góra), wartość osi (łuk względem środka), okno a0, a1, b0, b1]. */
const UJECIA = [
  ['kanal', s + 473, 500, 0, 0, -2600, 2600, -2900, 200], ['kanal-z', s, 2000, 2, -640, -2000, 2000, -2400, 2400], ['kanal-z2', s, 2000, 2, -1500, -2000, 2000, -2400, 2400], ['nabrzeze', s + 946, 500, 0, 0, -2600, 12600, -5600, 1200], ['nabrzeze-z', s, 3000, 2, -300, -3000, 3000, 1500, 12600],
  ['brama-z', g, 3200, 2, 0, -3200, 3200, -2400, 15600], ['brama-y', g, 3200, 1, 8000, -3200, 3200, -3000, 3400], ['brama-y1', g, 3200, 1, 2500, -3200, 3200, -3000, 3400], ['brama-x', g, 500, 0, 0, -2400, 15600, -3000, 3400],
  ['r01-z', 0, 11000, 2, 0, -11000, 11000, -4000, 13600], ['r01-x', 0, 4000, 0, 3110, -3000, 13600, -4200, 4000], ['r01-y', 0, 9000, 1, 8000, -9000, 9000, -4200, 4000], ['r01-zg', 0, 11000, 2, 1700, -11000, 11000, -4000, 13600], ['tunel-x', 11900, 1000, 0, 0, -4000, 3000, -2900, 2600], ['tunel-z', 12000, 6000, 2, 100, -5000, 7000, -4000, 3000],
  ['h02-z', o.porty.H02, 8000, 2, 200, -8000, 8000, -4000, 13600], ['h02-y', o.porty.H02, 8000, 1, 8000, -8000, 8000, -4200, 5000], ['m03-z', o.porty.M03, 8000, 2, 200, -8000, 8000, -4000, 13600], ['p04-z', o.porty.P04, 8000, 2, 200, -8000, 8000, -4000, 13600], ['zatoka-x', o.przeladunek, 1200, 0, 0, -2600, 2600, -2900, 200],
  ['hala-z', o.hala, 9200, 2, 0, -9200, 9200, -5800, 13400], ['hala-x', o.hala, 1000, 0, 0, -5800, 13400, -3000, 4200], ['hala-y', o.hala, 9200, 1, 0, -9200, 9200, -3000, 4200],
  ...(F.przerwa ? [['brzegA', wB(160), 4000, 1, 0, -14000, 6000, -5600, 400], ['brzegA-z', wB(160), 4000, 2, -3700, -8000, 4000, -5000, 5000], ['brzegB', wB(858), 6000, 1, 0, -4000, 8000, -5600, 400], ['rampa', wB(1000), 9000, 1, 0, -9000, 9000, -4600, 0], ['klapa', wB(153) + 1500, 3000, 1, 0, -4000, 4000, -4600, 0]] : []),
  ...(F.miastoB ? [['ujscie-z', wB(1009.5), 6000, 2, -1500, -6000, 6000, -7000, 2500], ['ujscie-x', wB(1009.5), 1000, 0, 0, -7000, 2500, -3000, 400], ['laguna-x', wB(1005.5), 1000, 0, 0, -3000, 2500, -3000, 400], ['ujscie-y', wB(1009.5), 6000, 1, -1900, -7000, 7000, -3000, 400]] : []),
  ...(F.dworce ? [['dworzec-z', wB(148), 9000, 2, -1500, -10000, 10000, -2400, 2400], ['dworzec-konc', wB(144), 2500, 2, -900, -2500, 2500, -2400, 2400]] : [])
];
for (const [nazwa, luk, pol, os, c, a0, a1, b0, b1] of UJECIA) {
  if (nazwy.length && !nazwy.includes(nazwa)) continue;
  const s0 = Math.floor(luk - pol), T = await okolica(uklad, s0, s0 + 2 * pol, F), sr = luk - s0, okno = os === 0 ? [a0, a1, b0, b1] : [a0 + sr, a1 + sr, b0, b1], plikW = join(REPO, `.tmp/kolizje/przekroj-${nazwa}.png`);
  const r = przekroj(plikW, (x, y, z) => K.odstep(s0 + x, y, z, null), { os, c: os === 0 ? c + sr : c, okno, trojkaty: T.t, szer: 1500 }); console.log(plikW, r.w, r.h);
}
