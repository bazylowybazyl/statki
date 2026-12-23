// ============================================================
// BRYŁY LODU W PIERŚCIENIU (moduł czysty): deterministyczne komórki w płaszczyźnie dysku.
//
// Bryły nie są nigdzie zapisane. Komórka (klasa, i, j) z ziarna planety daje zawsze te same bryły, więc obraz na stronie
// i zderzenia w workerze fizyki widzą ten sam świat bez przesyłania list. Istnienie KAŻDEJ bryły rozstrzyga profil w jej
// własnym promieniu (`tauBryl`): brzeg przerwy Cassiniego z bliska leży dokładnie tam, gdzie brzeg pasma na dysku.
//
// KLASY to przedziały wielkości. Liczba brył rośnie jak a^−2, czyli każda klasa zakrywa podobną część nieba, a zasięg
// rysowania rośnie z wielkością: obraz jest podobny do siebie w każdej skali, a brył naraz jest stała, skończona liczba.
// Bryły stoją względem planety. Prawdziwe krążenie (ok. 20 km/s) jest wspólne dla sąsiadów, więc okręt przy dysku i tak
// widziałby je nieruchome; różnica prędkości sąsiednich torów to milimetry na sekundę.
// ============================================================
import { tauBryl } from './profil.js';
import { skupiska } from './szum.js';

/** Część nieba zakryta przez bryły na jednostkę ln(promień) przy tau = 1. */
export const UDZIAL = 0.065;
/** Powyżej tego tau dokładanie brył niczego nie zmienia w obrazie, a mnoży ich liczbę. */
export const TAU_MAX = 2.6;

const klasa = (a0, a1, zasieg) => {
  const ln = Math.log(a1 / a0), sr2 = 2 * ln / (1 / (a0 * a0) - 1 / (a1 * a1)), bok = zasieg / 5;
  const naTau = UDZIAL * ln / (Math.PI * sr2) * bok * bok;          // brył w komórce przy tau = 1
  return Object.freeze({ a0, a1, zasieg, bok, miejsc: Math.ceil(naTau * TAU_MAX), szansa: naTau / Math.ceil(naTau * TAU_MAX) });
};
/** Promienie brył [m] i zasięg rysowania [m]; od największych. */
export const KLASY = Object.freeze([
  klasa(120, 230, 60000), klasa(45, 120, 26000), klasa(16, 45, 10000), klasa(5.5, 16, 3600), klasa(1.8, 5.5, 1200)
]);
/** Klasy, z którymi zderza się okręt (najmniejsze są tylko obrazem). */
export const KLASY_ZDERZEN = 4;
/** Liczb na bryłę w tablicy komórki: u, v (od rogu komórki), h (nad dyskiem), promień, numer miejsca, 3 losowe 0…1. */
export const POL_BRYLY = 8;

/** Ziarno komórki: 32 bity z (planeta, klasa, i, j). */
export function ziarnoKomorki(ziarno, k, i, j) {
  let h = Math.imul(ziarno | 0, 0x9e3779b1) ^ Math.imul(k + 1, 0x85ebca77) ^ Math.imul(i | 0, 0xc2b2ae3d) ^ Math.imul(j | 0, 0x27d4eb2f);
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 13; h = Math.imul(h, 0x297a2d39); return (h ^ (h >>> 16)) >>> 0;
}

/**
 * Bryły komórki (k, i, j) do `out` (Float32Array ≥ miejsc · POL_BRYLY). Zwraca ich liczbę.
 * P — pierścienie w świecie (`uklad.js`), prof — profil planety. Losowania są stałe na miejsce, więc zmiana gęstości
 * w profilu dokłada albo zabiera bryły, a pozostałe stoją tam, gdzie stały.
 */
export function brylyKomorki(P, prof, k, i, j, out) {
  const K = KLASY[k], s = K.bok, u0 = i * s, v0 = j * s;
  // cała komórka poza dyskiem: bez losowania
  const du = Math.max(u0, 0, -(u0 + s)), dv = Math.max(v0, 0, -(v0 + s)), bliski = Math.sqrt(du * du + dv * dv);
  const fu = Math.max(Math.abs(u0), Math.abs(u0 + s)), fv = Math.max(Math.abs(v0), Math.abs(v0 + s)), daleki = Math.sqrt(fu * fu + fv * fv);
  if (bliski > P.dokad || daleki < P.od) return 0;
  let t = ziarnoKomorki(P.ziarno, k, i, j), n = 0;
  const los = () => { t = (t + 0x6d2b79f5) | 0; let r = Math.imul(t ^ (t >>> 15), 1 | t); r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r; return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
  const w = 1 - (K.a0 / K.a1) ** 2;
  for (let m = 0; m < K.miejsc; m++) {
    const u = los() * s, v = los() * s, h = los() + los() + los(), wielkosc = los(), jest = los(), a = los(), b = los(), c = los();
    const x = u0 + u, y = v0 + v, r = Math.sqrt(x * x + y * y) / P.R;
    const gest = Math.min(TAU_MAX, tauBryl(prof, r)) * K.szansa;
    // skupiska dopiero dla kandydatów, którzy mają szansę: szum jest droższy niż losowanie
    if (jest >= gest * 2.6 || jest >= gest * 0.86 * skupiska(x, y)) continue;
    const o = n * POL_BRYLY;
    out[o] = u; out[o + 1] = v;
    out[o + 2] = (h / 1.5 - 1) * P.pol;                            // dzwon: gęsto przy płaszczyźnie, rzadko przy brzegach warstwy
    out[o + 3] = K.a0 / Math.sqrt(1 - wielkosc * w);
    out[o + 4] = m; out[o + 5] = a; out[o + 6] = b; out[o + 7] = c;
    n++;
  }
  return n;
}

/** Klucz bryły (tekst) — do listy rozbitych, wspólnej dla fizyki i obrazu. */
export const kluczBryly = (k, i, j, m) => `${k},${i},${j},${m}`;
export const kluczKomorki = (k, i, j) => (k * 2097152 + (i + 1048576)) * 2097152 + (j + 1048576);
