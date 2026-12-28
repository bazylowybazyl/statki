// FILARY TORU GŁÓWNEGO (czyste): kwiat Terra Novy pod szyną. Trzon jak łodyga wyrasta z gruntu albo z dna morza, przechodzi przez złotą obręcz
// i rozchyla się w płatki, które niosą tor. Są dwa rodzaje: niska podpora na równinie co trzy przęsła i wysoki filar nad morzem i doliną co dziewięć.
// Tam, gdzie szyna wchodzi w wykop albo tunel, nie ma żadnego. Wysokość toru bierze się z profilu (`profilToru.js`).
// Obraz stawia je w `src/3d/ringSzeroki/podpory.js`, rdzeń zatrzymuje na nich okręt (`ring/filaryLadu.js`).
import { D_TORU, tunelToru, wysokoscToru } from '../tor21/profilToru.js';

/** ile — miejsc na pełny obwód (co trzy przęsła), coIle — co które miejsce stoi wysoki filar, kil — zejście kila pod oś szyny [m], wysoki — od tej wysokości pod kilem. */
export const FILARY = { ile: 7440, coIle: 3, kil: 860, wysoki: 1750 };
/** Wysokość kwiatu nad obręczą [m]: wysokiego filaru i niskiej podpory. */
export const KORONA = 1500, KORONA_NISKA = 470;

/** Promień trzonu na ułamku wysokości t (0 grunt, 1 obręcz) i głębokość żłobień. */
export const promienTrzonu = (t) => 138 + 330 * Math.pow(1 - t, 3.4) + 34 * Math.exp(-(((t - 1) / .09) ** 2));
export const zlobienie = (t) => .055 + .30 * Math.pow(1 - t, 6);

/**
 * Płatki: cztery punkty krzywej Béziera [wzdłuż toru, w poprzek, wysokość względem kila] i półwymiary przekroju [w łuku, w poprzek] na początku i końcu.
 * Trzy pary niosą szynę coraz dalej, płatki boczne obejmują ją z obu stron.
 */
export const PLATKI = [], PLATKI_NISKIE = [];
// Wysoki filar ma ponad wodą ok. dwóch kilometrów, więc kwiat zajmuje połowę wysokości.
for (const a of [-1, 1]) for (const b of [-1, 1]) for (const [x, w, y] of [[620, -880, 190], [1500, -620, 270], [2600, -400, 330]])
  PLATKI.push({ p: [[a * 50, b * 52, -KORONA], [a * (80 + x * .08), b * 110, w - 260], [a * x * .52, b * y, -170 - x * .05], [a * x, b * y, -12]], od: [92, 74], do: [40, 54], niesie: true });
for (const b of [-1, 1]) PLATKI.push({ p: [[0, b * 60, -KORONA], [0, b * 520, -1230], [0, b * 1500, -640], [0, b * 1120, 90]], od: [92, 190], do: [15, 46], niesie: false });
// Niska podpora to szeroki, przysadzisty kwiat: zwykły wiadukt widziany z daleka.
for (const a of [-1, 1]) for (const b of [-1, 1]) PLATKI_NISKIE.push({ p: [[a * 60, b * 60, -KORONA_NISKA], [a * 170, b * 150, -300], [a * 560, b * 380, -120], [a * 1080, b * 430, -10]], od: [112, 104], do: [52, 66], niesie: true });
for (const b of [-1, 1]) PLATKI_NISKIE.push({ p: [[0, b * 70, -KORONA_NISKA], [0, b * 430, -360], [0, b * 1090, -210], [0, b * 1040, 80]], od: [84, 170], do: [18, 52], niesie: false });
export function punktPlatka(q, u, out) {
  const v = 1 - u, a = v * v * v, b = 3 * v * v * u, c = 3 * v * u * u, d = u * u * u, p = q.p;
  for (let k = 0; k < 3; k++) out[k] = a * p[0][k] + b * p[1][k] + c * p[2][k] + d * p[3][k];
  return out;
}

/** Miejsca filarów na całym obwodzie: `s` [m], `d` od dolnej krawędzi, `kil` — wysokość kila, `grunt` pod stopą, `lustro` wody i `wysoki`. Miejsce bez filaru to null. */
export function filary(lad) {
  const out = new Array(FILARY.ile).fill(null), q = {}, krok = lad.obwod / FILARY.ile;
  for (let k = 0; k < FILARY.ile; k++) {
    const s = k * krok; if (tunelToru(s, 1200)) continue;
    const kil = wysokoscToru(s) - FILARY.kil; lad.probka(lad.przekroj(s), D_TORU, q);
    const grunt = Math.min(q.grunt, q.h), wys = kil - Math.max(grunt, q.woda > 0 ? q.lustro : -1e4), wysoki = wys > FILARY.wysoki;
    if (wys < 330 || wysoki && k % FILARY.coIle) continue;
    out[k] = { s, d: D_TORU, kil, grunt: Math.min(grunt, kil - KORONA_NISKA - 90) - 60, lustro: q.woda > 0 ? q.lustro : -1e4, wysoki };
  }
  return out;
}
/** Bryły kwiatu do zderzeń: [dół, góra względem kila, półwymiar wzdłuż toru, w poprzek]. */
export const BRYLY_KORONY = [[-KORONA, -950, 260, 260], [-950, -420, 700, 330], [-420, 0, 1800, 360], [-900, 60, 130, 1240]];
export const BRYLY_NISKIE = [[-KORONA_NISKA, 0, 820, 420], [-360, 60, 130, 1060]];
