// BASENY DOKÓW MIASTA WOJSKOWEGO (czyste): między pirsami grunt schodzi do dna, a przed pirsami leży równe nabrzeże. Z tych liczb czytają teren rdzenia (`teren.js`),
// ten sam teren na karcie (`terenTSL.js`), ściany nabrzeży w obrazie i zderzenia. Metry od środka miasta: x wzdłuż obwodu, d od dolnej krawędzi ringu (z = d − 150000).
import { MIASTA_RINGU } from './miasta.js';
import { ALEJA, OSIE } from './miastoWojsko.js';
import { TARAS } from './wymiary.js';

const SZER = 150000, gladko = (t) => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
/** Środek miasta wojskowego [m drogi od R01]. */
export const S_WOJSKA = MIASTA_RINGU.find((m) => m.id === 'wojsko').s * 1000;
/** Do tylu metrów od środka miasta w obie strony ląd oddaje miejsce posadzce miasta. Najwęższy skraj zabudowy ma 54,2 km. */
export const LAD_BEZ_MIASTA = 53500;
/** Wysokości nad zerem lądu [m]: pokład nabrzeża i dno basenu, na dole i na górze miasta. */
export const NABRZEZE = Object.freeze({ dol: 320, gora: 150, dnoDol: 130, dnoGora: -40 });
/** Baseny kończą się tyle od środka miasta, a wylot alei idzie groblą o takiej połowie szerokości [m]. */
export const BASENY_X = 61500, GROBLA = 1900;
/** Skarpa pod ścianą nabrzeża, równy pas za nią i pas, w którym grunt wraca do zwykłej wysokości [m]. */
export const SKARPA = 60, APRON = 420, ZEJSCIE = 2600;
/** Odsunięcie ściany nabrzeża od osi alei przydokowej [m]: przeładunek, okręty, dworzec portowy. */
export const ODSUNIECIE = Object.freeze({ przeladunek: 3300, okrety: 3900, dworzec: 5600 });

const wzdluz = (x, gora) => { const z = gora ? -10000 : -140000; return x < OSIE.towar(z) ? ODSUNIECIE.przeladunek : x < OSIE.ludzie(z) ? ODSUNIECIE.okrety : ODSUNIECIE.dworzec; };
/** Ściana nabrzeża w miejscu x [m od dolnej krawędzi]. */
export const sciana = (x, gora) => SZER + (gora ? OSIE.dokiG(x) : OSIE.dokiD(x)) + (gora ? 1 : -1) * (ALEJA / 2 + wzdluz(x, gora));
/** Czy za ścianą jest basen. Grobla alei i odcinki za końcem doków zostają pełne. */
export const jestBasen = (x, gora) => Math.abs(x) < BASENY_X && Math.abs(x - OSIE.aleja(gora ? -10000 : -140000)) >= GROBLA;

/** Tabela dla terenu, po pięć liczb co 2^KROK_LOG jednostek siatki lądu: ściana dolna, ściana górna, wysokość tarasu przy krawędzi,
 *  stan dołu i stan góry (0 — zwykły ląd, 1 — równe nabrzeże, 2 — nabrzeże z basenem). */
export const KROK_LOG = 7, POL_DOKOW = 78000, W_DOKU = 5;
let tabela = null;
export function tabelaDokow(jednostka) {
  if (tabela) return tabela; const krok = 2 ** KROK_LOG, i0 = Math.floor((S_WOJSKA - POL_DOKOW) / jednostka / krok) * krok, n = Math.ceil(2 * POL_DOKOW / jednostka / krok) + 1, t = new Float32Array(W_DOKU * n);
  for (let i = 0; i < n; i++) {
    const x = (i0 + i * krok) * jednostka - S_WOJSKA, kraj = Math.abs(x), o = W_DOKU * i, plyta = 1 - gladko((kraj - 63000) / 7000);
    t[o] = sciana(x, false); t[o + 1] = sciana(x, true); t[o + 2] = NABRZEZE.dol + (TARAS.h - NABRZEZE.dol) * gladko((kraj - 63500) / 11000); t[o + 3] = plyta + (jestBasen(x, false) ? 1 : 0); t[o + 4] = plyta + (jestBasen(x, true) ? 1 : 0);
  }
  return tabela = Object.freeze({ i0, krok, n, t });
}
