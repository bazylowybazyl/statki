// ============================================================
// ŚWIATŁA OKRĘTÓW — ROZKŁAD ŚWIATŁA LAMPY. Jeden wzór dla plamy na powierzchni, snopu i soczewki, na CPU i w TSL.
//
//   P(q) = (1 − q)² · (RDZEN · e^(−q / (2·SIGMA²)) + 1 − RDZEN),  q = kwadrat odległości od osi w ułamkach brzegu wiązki.
// Gorący środek, miękki spadek i zero (razem ze spadkiem) na brzegu: jak odbłyśnik prawdziwego reflektora.
// ============================================================
import { exp, float, max, min, pow, sqrt } from 'three/tsl';

export const SIGMA_DOM = 0.27, RDZEN_DOM = 0.82;
/** Snop ma węższy gorący środek niż plama: w objętości widać rdzeń światła i słabą otoczkę, a nie równą rurę. */
export const SNOP_WEZEJ = 0.75;

/** Rozkład na CPU. */
export function profil(q, sigma = SIGMA_DOM, rdzen = RDZEN_DOM) {
  if (!(q < 1)) return 0;
  const w = 1 - q;
  return w * w * (rdzen * Math.exp(-q / (2 * sigma * sigma)) + 1 - rdzen);
}

/** Współczynnik wykładnika dla shadera: −1 / (2·SIGMA²). Rekord bez podanej szerokości dostaje domyślną. */
export const wykladnikProfilu = (sigma) => -0.5 / Math.max(1e-3, sigma > 0 ? sigma * sigma : SIGMA_DOM * SIGMA_DOM);

/** Rozkład w TSL: `m` z `wykladnikProfilu`. Poza wiązką (q ≥ 1) zero. */
export const profilTSL = (q, m, rdzen) => {
  const w = max(float(1).sub(q), 0);
  return w.mul(w).mul(rdzen.mul(exp(q.mul(m))).add(1).sub(rdzen));
};

const KROKI = 24;
let _s = NaN, _r = NaN, _c = 0;
/** C_P = ∫ P(r²) dr po średnicy wiązki [−1, 1] (Simpson). Ostatni wynik zostaje w pamięci: lampy zwykle mają ten sam rozkład. */
export function calkaProfilu(sigma = SIGMA_DOM, rdzen = RDZEN_DOM) {
  if (sigma === _s && rdzen === _r) return _c;
  let suma = profil(0, sigma, rdzen);     // P(1) = 0
  for (let i = 1; i < KROKI; i++) { const r = i / KROKI; suma += (i & 1 ? 4 : 2) * profil(r * r, sigma, rdzen); }
  _s = sigma; _r = rdzen;
  return _c = 2 * suma / (3 * KROKI);
}

// ------------------------------------------------------------------------------------------ rozproszenie światła w ośrodku
/** Mocno do przodu (pod światło) i trochę równo we wszystkie strony. Do tyłu prawie nic: oko w snopie patrzące za światłem widzi to, na co ono pada. */
export const PLATY = Object.freeze({ przod: 0.5, tyl: 0, udzial: 0.8 });
const hg = (c, g) => { const x = 1 + g * g - 2 * g * c; return (1 - g * g) / (x * Math.sqrt(x)); };
/** Ile światła idzie w stronę oka; `c` — cosinus kąta między biegiem światła a kierunkiem do oka (1 = pod światło). */
export const faza = (c) => PLATY.udzial * hg(c, PLATY.przod) + (1 - PLATY.udzial) * hg(c, PLATY.tyl);
export const FAZA_Z_BOKU = faza(0);
/**
 * W pustce światło rozprasza rzadki, gruby pył: pod światło snop jaśnieje półtora raza, a nie 8 razy, bo inaczej reflektor świecący w oczy zalewałby
 * cały ekran szarą mgłą. Od gęstości `PELNA_FAZA_OD` faza jest pełna. Z boku (kąt 90°) nic się nie zmienia.
 */
export const FAZA_PROZNI = 0.22, PELNA_FAZA_OD = 0.5;
/** Jasność względem widoku z boku; `g` — gęstość ośrodka 0…1. */
export const fazaOsrodka = (c, g) => Math.pow(faza(c) / FAZA_Z_BOKU, FAZA_PROZNI + (1 - FAZA_PROZNI) * Math.min(1, g / PELNA_FAZA_OD));

const hgTSL = (c, g) => { const x = max(float(1 + g * g).sub(c.mul(2 * g)), 1e-3).toVar(); return float(1 - g * g).div(x.mul(sqrt(x))); };
export const fazaTSL = (c) => hgTSL(c, PLATY.przod).mul(PLATY.udzial).add(hgTSL(c, PLATY.tyl).mul(1 - PLATY.udzial));
export const fazaOsrodkaTSL = (c, g) => pow(fazaTSL(c).div(FAZA_Z_BOKU), min(g.div(PELNA_FAZA_OD), 1).mul(1 - FAZA_PROZNI).add(FAZA_PROZNI));
