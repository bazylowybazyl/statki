// City builder — ROZRYWKA W DOBIE: o której zaczynają się imprezy i kiedy ludzie idą do parku, wesołego miasteczka i kasyna. Czysty JS.
//
// Decyzja użytkownika 2026-12-28: doba trwa 30 minut przy 1×, niebo zmienia się razem z nią. Godzinę podaje gospodarka (`G.godzina`, zegar
// miasta); tu jest tylko jej związek z czasem gry `G.czas`. Miasto bez zegara (testy, stare wywołania) liczy godzinę od
// `GODZINA_STARTU`, a wizyty rozkłada po równo, tak samo jak prąd.
//
// Rytm zmienia tylko WYJAZDY i to, ilu gości widać. Pieniądze, potrzeby i zadowolenie liczą się dalej ze średniej doby: miesiąc budżetu
// trwa 2 minuty, więc z rytmem kasyno raz miałoby miesiąc złoty, a raz pusty, i bilans skakałby bez powodu.
import { AGENCI } from './agenciLiczby.js';
import { GODZINA_STARTU, godzinaDoby, roznicaGodzin } from './dobaMiasta.js';

export const DOBA_S = AGENCI.doba;
const NA_S = 24 / DOBA_S;

/** Chwila [s czasu gry, 0…doba), w której zegar pokazał północ. Pamiętana, żeby zaokrąglenia godziny nie ruszały terminów o sekundę. */
function polnoc(G) {
  const R = G.rozrywka, h = Number.isFinite(G.godzina) ? G.godzina : godzinaDoby(GODZINA_STARTU + G.czas * NA_S);
  if (R.polnoc === null || Math.abs(roznicaGodzin((G.czas - R.polnoc) * NA_S, h)) > 2 * NA_S) R.polnoc = Math.round((((G.czas - h / NA_S) % DOBA_S) + DOBA_S) % DOBA_S);
  return R.polnoc;
}
/** Godzina 0–24 w chwili `czas` [s czasu gry], też przyszłej. */
export const godzinaO = (G, czas) => godzinaDoby((czas - polnoc(G)) * NA_S);
/** Najbliższa chwila od `od`, w której jest godzina `h`. */
export function chwilaGodziny(G, od, h) { const p = polnoc(G) + h / NA_S; return p + Math.ceil((od - p) / DOBA_S - 1e-9) * DOBA_S; }
/** „21:00” z godziny 0–24. */
export function zegarek(h) { const m = Math.round(godzinaDoby(h) * 60) % 1440; return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; }
const DNI = ['dziś', 'jutro', 'pojutrze'];
/** „dziś 21:00”, „jutro 13:00” — dla chwili `czas`. */
export function kiedyO(G, czas) {
  const p = polnoc(G), n = Math.floor((czas - p) / DOBA_S) - Math.floor((G.czas - p) / DOBA_S);
  return `${DNI[n] ?? `za ${n} dni`} ${zegarek(godzinaO(G, czas))}`;
}

/** Kiedy ludzie przychodzą [godzina, waga], między punktami prosto. Parki w dzień, miasteczko po południu i wieczorem, kasyna wieczorem i nocą. */
const RYTM = {
  park: [[0, 0], [6, 0], [9, 1], [13, 2], [18, 1.8], [21, 0.5], [22.5, 0], [24, 0]],
  miasteczko: [[0, 0], [10, 0], [14, 1], [17, 2], [20, 2.4], [22.5, 1], [23.5, 0], [24, 0]],
  kasyno: [[0, 2.3], [3, 1.3], [6, 0.2], [12, 0.1], [17, 0.8], [20, 1.8], [23, 2.6], [24, 2.3]]
};
const pole = (K) => K.reduce((s, [h, w], i) => (i ? s + ((h - K[i - 1][0]) * (w + K[i - 1][1])) / 2 : 0), 0) / 24;
const SREDNIE = Object.fromEntries(Object.entries(RYTM).map(([k, K]) => [k, pole(K)]));
/** Waga pory `h` dla celu wizyty; średnia całej doby to 1. Cel bez rytmu — zawsze 1. */
export function rytm(poCo, h) {
  const K = RYTM[poCo];
  if (!K) return 1;
  let i = 1;
  while (i < K.length - 1 && K[i][0] < h) i++;
  const [a, wa] = K[i - 1], [b, wb] = K[i];
  return (wa + ((wb - wa) * (h - a)) / (b - a)) / SREDNIE[poCo];
}
/** Rytm miejsca teraz: bez zegara miasta obowiązuje średnia. */
export const rytmTeraz = (G, poCo) => (Number.isFinite(G.godzina) ? rytm(poCo, G.godzina) : 1);
