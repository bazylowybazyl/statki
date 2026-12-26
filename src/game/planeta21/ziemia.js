// Pole Ziemi do lotu, obrazu i fizyki.
import { AMPLITUDY, przygotujPole } from './pole.js';
import { rozpakujGory } from './goryPomiaru.js';
import { RAZY, rozpakujRzezbe } from './rzezbaPomiaru.js';
import { dopasujZiemie, R_ZIEMI, siatkaZiemi } from './ziemiaDane.js';

// Kształty od 4 km wzwyż są w pomiarze (`earth_rzezba.bin`, `earth_gory.bin`), więc największe oktawy szumu milkną, a następne słabną.
export const AMPLITUDY_ZIEMI = AMPLITUDY.map((a, i) => a * ([0, 0.03, 0.18, 0.5][i] ?? 1));

/**
 * Wszystko, od czego zależą shadery Ziemi: wymiary, cechy i profil, bez danych. `zRegul` — Ziemia z generatora: drobny pomiar w gruncie
 * (`wspolna`: jego teksturę ma już kula, więc teren nie wgrywa drugiej) i pogoda silnika zamiast mapy chmur.
 */
export const opisZiemi = (gryz = 0, chmuryGlobu = true, zRegul = false) => ({ w: 2048, h: 1024, R: R_ZIEMI, gryz,
  ...(zRegul ? { rzezba: { w: 2048 * RAZY, h: 1024 * RAZY, wys: null, wspolna: true }, gory: {}, jeziora: new Uint16Array(0), amplitudy: AMPLITUDY_ZIEMI } : {}),
  // Granie z odchylenia pomiaru zamiast z samej wysokości (dawne lądy leżą teraz na 5 km).
  graniePomiaru: true,
  // Barwy „zajechanej” Ziemi: szary pył zamiast rdzy, przybrudzone niebo, stoliwa niższe niż w pustyni Planety 21.
  profil: { grunt: [1.02, 0.8, 0.68], kurz: [0.55, 0.49, 0.42], zamglenie: [0.04, 0.036, 0.031], stoliwa: 0.62,
    // Ławice z mapy globu, 5 km wyżej niż na Planecie 21: tyle nad zerem leżą dawne lądy.
    chmuryGlobu: zRegul ? { wiatr: 25, unos: 5, pogoda: 'ziemia' } : chmuryGlobu && { wiatr: 25, unos: 5 },
    // Nocą chmury są szare w świetle księżyca, a nad miastem ciepłe od spodu. Granat silnika należy do Planety 21.
    ...(zRegul ? { chmury: { rzezba: 0.95, noc: { ksiezyc: [0.054, 0.057, 0.066], niebo: [0.75, 0.55, 0.36], powietrze: [0.009, 0.01, 0.012], luna: [0.17, 0.088, 0.034], zWierzchu: 0.04 } } } : {}),
    // Głazy i rumosz w barwie szarego gruntu, nie rdzawe jak na Planecie 21.
    kamienie: { bazalt: [[0.062, 0.058, 0.054], [0.2, 0.186, 0.168]], piaskowiec: [[0.1, 0.086, 0.07], [0.33, 0.287, 0.232]], glaz: [[0.082, 0.073, 0.063], [0.29, 0.256, 0.212]] },
    niebo: { zenit: [0.026, 0.092, 0.25], horyzont: [0.47, 0.6, 0.76], zachod: [0.93, 0.42, 0.2] } } });

/** `drobny` — rozpakowany `earth_rzezba.bin`: prawdziwe góry co 4,9 km w siatce, świetle i fizyce. Bez niego zostaje siatka 20 km. */
export function poleZiemi(bufor, { gryz = 0, drobny = null, gory = null } = {}) {
  const d = siatkaZiemi(bufor);
  const p = przygotujPole(d, R_ZIEMI, 21);
  p.zliczenia = dopasujZiemie(p, d.extra);
  // Wody nie ma, więc rzek też nie. Silnik robi wzdłuż każdej rzeki na suchym lądzie zieloną oazę z lasem.
  for (let j = 2; j < p.rzeki.length; j += 4) p.rzeki[j] = 0;
  const { graniePomiaru, profil } = opisZiemi(gryz, true, !!drobny);
  Object.assign(p, { graniePomiaru, profil, gryz });
  if (drobny) Object.assign(p, { rzezba: { ...rozpakujRzezbe(drobny).rzezba, wspolna: true }, jeziora: new Uint16Array(p.w * p.h), amplitudy: AMPLITUDY_ZIEMI });
  if (gory) p.gory = rozpakujGory(gory);
  p.zabudowa = d.extra.zabudowa.slice();
  p.dawne = d.extra.dawne.slice();
  return p;
}
