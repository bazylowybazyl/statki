// WYSOKOŚĆ TORU GŁÓWNEGO nad zerem lądu (czyste). Jedno źródło dla rdzenia (`lad21.js`), szyn, filarów, tuneli i terenu, który wycina pod nim wykopy
// i zamyka go w górach. Same liczby stoją w `profilGlownego.js`; układa je wypiek z gotowej rzeźby (`scripts/ring-teren/profil-toru.mjs`).
import { PROFIL } from './profilGlownego.js';
import { lagodnie, lagodnie1 } from './obwod21.js';

/** Wymiary rury i wykopu względem osi szyny [m]: strop, dno, połowa szerokości dna, nachylenie ścian wykopu. */
export const TUNEL_LADU = { strop: 1180, dno: -1000, pol: 1380, zbocze: 1.25, nadklad: 170 };
/** Oś toru leży tyle metrów od dolnej krawędzi lądu. */
export const D_TORU = 75000;
export const OBWOD_TORU = PROFIL.obwod;
export const TUNELE_LADU = PROFIL.tunele;

// Początek liczenia tam, gdzie nic się nie zmienia: przejścia przez zero kilometrów nie dzielą się wtedy na dwa.
const S0 = 1000000, wOkres = (s) => { const x = (s - S0) % OBWOD_TORU; return x < 0 ? x + OBWOD_TORU : x; };
const RUCHY = PROFIL.ruchy.map(([d, od, dl]) => ({ d, od: wOkres(od), dl })).sort((a, b) => a.od - b.od), BAZA = PROFIL.nizina;

/** Wysokość osi nad zerem lądu w miejscu `s` [m od R01]. */
export function wysokoscToru(s) {
  const x = wOkres(s); let h = BAZA;
  for (let i = 0; i < RUCHY.length; i++) { const r = RUCHY[i]; if (x <= r.od) break; h += r.d * lagodnie((x - r.od) / r.dl); }
  return h;
}
/** Pochodna wysokości po s. */
export function spadekToru(s) {
  const x = wOkres(s); let h = 0;
  for (let i = 0; i < RUCHY.length; i++) { const r = RUCHY[i]; if (x <= r.od) break; if (x < r.od + r.dl) h += r.d / r.dl * lagodnie1((x - r.od) / r.dl); }
  return h;
}
/** Czy na odcinku [a, b] tor zmienia wysokość. */
export function zmieniaWysokosc(a, b) {
  const x = wOkres(a), y = x + b - a;
  for (let i = 0; i < RUCHY.length; i++) if (RUCHY[i].od < y && RUCHY[i].od + RUCHY[i].dl > x) return true;
  return false;
}
/** Tunel, w którym leży `s`, albo null. `zapas` [m] poszerza go w obie strony. */
export function tunelToru(s, zapas = 0) {
  let x = s % OBWOD_TORU; if (x < 0) x += OBWOD_TORU;
  for (let i = 0; i < TUNELE_LADU.length; i++) { const t = TUNELE_LADU[i]; if (x > t[0] - zapas && x < t[1] + zapas) return t; }
  return null;
}

/** Ta sama wysokość w tabeli dla terenu: tyle samo próbek czyta karta, więc wykop trafia w to samo miejsce co do milimetra. */
export const PROBEK_TORU = 16384;
let tabela = null;
export function tabelaToru() {
  if (tabela) return tabela;
  tabela = new Float32Array(PROBEK_TORU);
  for (let i = 0; i < PROBEK_TORU; i++) tabela[i] = wysokoscToru(i * OBWOD_TORU / PROBEK_TORU);
  return tabela;
}
/** Odczyt tabeli krzywą Catmulla i Roma: miejsce w próbkach stoi w `q[k]` i tam trafia wynik, bez liczb pakowanych na stercie. Ten sam wzór ma `terenTSL.js`. */
export function zTabeliToru(q, k) {
  const T = tabela ?? tabelaToru(), x = q[k], i = Math.floor(x), t = x - i, m = PROBEK_TORU - 1, a = T[(i - 1) & m], b = T[i & m], c = T[(i + 1) & m], d = T[(i + 2) & m];
  q[k] = b + .5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
}
/** Portale w jednostkach siatki lądu, wielokrotność czterech: tyle dokładności niesie liczba pojedynczej precyzji na całym obwodzie. */
let portale = null;
export const portaleToru = (jednostka) => (portale ??= Float64Array.from(TUNELE_LADU.flatMap(([a, b]) => [Math.round(a / jednostka / 4) * 4, Math.round(b / jednostka / 4) * 4])));
