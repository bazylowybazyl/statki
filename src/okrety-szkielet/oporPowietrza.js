// OPÓR POWIETRZA dużego okrętu gracza (czysty moduł: bez three, DOM i okna; bez alokacji w kroku). Prośba użytkownika (2026-12-23):
// „dodaj opór powietrza - statki kosmiczne wolniej latają w atmosferze, ciężej manewrują”.
//
// - PRĘDKOŚĆ: opór bryły dokłada się do wzoru `oplyw` (`aerodynamika.js`) i rośnie z kwadratem prędkości, więc ciąg (W, dopalacz,
//   R / F) ustala się tam, gdzie go zrównoważy. Limity gazu 1550 / 5100 m/s zostają i wiążą dopiero w rzadkim powietrzu.
//   Szybszy okręt zwalnia oporem, nigdy obcięciem.
// - MANEWRY: dysze obracają okręt i przesuwają go w bok słabiej, a tempo obrotu ma niższy sufit.
// - W próżni (orbita, ciało bez powietrza, gryz Ziemi) wszystko zostaje co do bitu jak bez tego modułu.
//
// Przełącznik w grze „Opór powietrza” (`ScenaSzkieletu.ustawOpor`): `p.oporDawny` na strefie planety wyłącza całość.
import { gestoscOdczuwalna, powietrzeCiala } from '../game/planeta21/powietrzeCial.js';

/** Strojenie. Gęstości w udziałach ziemskiej przy gruncie, współczynniki w skali Cd wzoru `oplyw`. */
export const OPOR_POWIETRZA = Object.freeze({
  gestosc: 1.225,        // kg/m³ — udział 1
  bryla: 0.54,           // opór bryły daleko nad prędkością dźwięku
  dzwiekowy: 1.05,       // i dodatek, który maleje z liczbą Macha (przy Ma 2 — połowa)
  // Dodatki za rozerwany opływ. Własny opór klap liczy `oplyw`, a własną siłę ciągu wstecznego jego moduł, dlatego są małe.
  klapy: 0.2, rewers: 0.25,
  // Manewry: przy gruncie Ziemi moment dysz i bok × 0,5, sufit tempa × 0,6, w bardzo gęstym powietrzu najwyżej do `dno`
  dno: 0.3, moment: 2.5, tempo: 1.33,
  tlumienie: 0.35        // 1/s — bez stabilizacji obrót gaśnie w powietrzu, zamiast trwać jak w próżni
});

/** Współczynnik wzoru `oplyw`: hamowanie [m/s²] = NAPOR · gęstość · Cd · v². */
const NAPOR = 0.00043;
const _pow = {};

/** Udział gęstości powietrza z odczytu gęstości [kg/m³]: 0 w próżni, 1 przy gruncie Ziemi. */
const udzial = rho => gestoscOdczuwalna(rho) / OPOR_POWIETRZA.gestosc;

/**
 * W oporze liczy się PIERWIASTEK z gęstości: rzadkie powietrze hamuje mocniej, niż wynika z gęstości, więc okręt z orbity zwalnia od ok.
 * 40 km w dół, a nie na ostatnich kilkunastu (słabsze i dłuższe hamowanie, prędkość ustalona rośnie z wysokością bez „ściany”).
 */
const wOporze = rho => NAPOR * OPOR_POWIETRZA.gestosc * Math.sqrt(udzial(rho));

/**
 * Opór bryły [1/m] do dodania w `oplyw`: hamowanie = wynik · v². Nie zależy od ustawienia kadłuba (brzuch, burtę i dziób różnicuje
 * wzór `oplyw`). Czyta z migawki strefy gęstość, liczbę Macha, klapy (0…1) i ciąg wsteczny (0…1).
 */
export function oporBryly(p) {
  const a = p.stan, O = OPOR_POWIETRZA;
  if (p.oporDawny || !(a.rho > 0)) return 0;
  const cd = O.bryla + O.dzwiekowy / (1 + 0.25 * a.mach * a.mach) + O.klapy * a.klapy + O.rewers * (a.rewers ?? 0);
  return wOporze(a.rho) * cd;
}

/**
 * Manewry w kroku lotu, po `postawaLotu` (ona ustawia mnożniki od nowa): moment dysz i sufit tempa obrotu, ciąg boczny Q / E,
 * tłumienie obrotu okrętu bez stabilizacji. p — strefa planety albo null (kosmos).
 */
export function manewryWPowietrzu(s, p) {
  s.bokPowietrza = 1; s.tlumObrotu = 0;
  if (!p || p.oporDawny || p.stan.wGryzie) return;
  const O = OPOR_POWIETRZA, x = udzial(powietrzeCiala(p.k, p.stan.h, _pow).rho);
  if (!(x > 0)) return;
  const k = O.dno + (1 - O.dno) / (1 + O.moment * x);
  s.bokPowietrza = k; s.tlumObrotu = O.tlumienie * x;
  s.obrotPostawa *= k;
  s.obrotMaksPostawa *= O.dno + (1 - O.dno) / (1 + O.tempo * x);
}

const KROKI = 8;
/**
 * Czy okręt, który opada z prędkością `vz` < 0, zdąży stanąć na drodze `d` [m], hamując siłą `sila` [m/s²]. Opór rośnie ku ziemi,
 * więc drogę dzielimy na równe kawałki i w każdym rozwiązujemy d(v²)/dz = −2 (siła + k v²) dokładnie. Bez powietrza to v² / 2a.
 */
export function zdazyStanac(p, vz, d, sila) {
  if (d <= 0) return false;
  const a = p.stan, dz = d / KROKI;
  let v2 = vz * vz;
  if (p.oporDawny || a.wGryzie) return v2 <= 2 * sila * d;
  for (let i = 0; i < KROKI; i++) {
    const { rho } = powietrzeCiala(p.k, a.h - (i + 0.5) * dz, _pow);
    // najmniejszy opór bryły (bez dodatku dźwiękowego i klap) — ostrzeżenie woli się pospieszyć niż spóźnić
    const k = rho > 0 ? wOporze(rho) * OPOR_POWIETRZA.bryla : 0;
    if (k > 0) { const s = sila / k; v2 = (v2 + s) * Math.exp(-2 * k * dz) - s; } else v2 -= 2 * sila * dz;
    if (v2 <= 0) return true;
  }
  return false;
}
