// UKŁAD RINGU W NODE dla wypieku, przekrojów i testów kolizji: obie planety, z przerwą na tor i miastem rozrywki albo bez nich.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { zbudujUklad } from '../../src/gra/mapaUkladu.js';
import { zbudujDuzyUklad } from '../../src/gra/duzyUklad.js';
import { dodajPlanete } from '../../src/gra/planeta21/modul.js';
import { wejscieStoczni } from '../../src/gra/stocznia/stanStoczni.js';
import { ukladStoczni } from '../../src/game/ringStocznia/ukladStoczni.js';
import { ustawPrzerwe21 } from '../../src/game/tor21/przerwa21.js';
import { utworzUkladB } from '../../src/game/miastoB/uklad.js';
import { ustawMiastoB } from '../../src/game/miastoB/wyciecia21.js';
import { dworce21, zastepowane21 } from '../../src/game/dworzec21/miejsca21.js';

const plik = (n) => readFileSync(new URL('../../assets/terra-nova/miasto-b/' + n, import.meta.url));
export const PLANETY = Object.freeze({ Ziemia: () => zbudujDuzyUklad(1, 'wyl'), 'Planeta 21': () => { const u = zbudujUklad(1); dodajPlanete(u, 5675000, 'ring'); return u; } });

/** Układ stoczni jak w `modulStoczni.start`. Z przerwą na tor jest też tunel kolei pod miastem A i jej rampa w kanale przy porcie (`otworzPrzerwe`), chyba że `tunelA: false`. */
export function ukladRingu(planeta = 'Planeta 21', { przerwa = false, miastoB = false, dworce = false, tunelA = przerwa } = {}) {
  const we = wejscieStoczni(PLANETY[planeta](), [], 'C'), o = we.orbita;
  if (przerwa) { ustawPrzerwe21(o); o.tunelA = tunelA; }
  if (miastoB) ustawMiastoB(o, utworzUkladB({ orbita: o, dane: JSON.parse(plik('uklad.json')), mapy: new Uint8Array(gunzipSync(plik('uklad-mapy.bin'))), osiedla: JSON.parse(plik('osiedla.json')) }), { bastiony: true });
  const uklad = ukladStoczni(we), { montaz } = uklad.droga;
  if (dworce) for (const d of dworce21(o)) for (const { sektor, pole } of zastepowane21(d, montaz.pola)) montaz.ustaw(montaz.adres(sektor, pole), false);
  return uklad;
}
