// ROZKŁAD JAZDY I ZEGAR DWORCÓW: wszystko z czasu gry, bez stanu i bez losowania w biegu (czysty moduł).
// Pociąg na torze to przebieg droga(czas): wjazd ze stałą prędkością, hamowanie, postój, rozbieg. Kolejny kurs jedzie tym samym torem po
// `odstep` sekundach. Tablice i zegary czytają te same liczby co obraz pociągów, więc o godzinie z tablicy drzwi naprawdę się zamykają.
import { DLUGOSC_SKLADU, DWORCE_21, PRZYSTANKI_21 } from './miejsca21.js';

export const JAZDA = Object.freeze({ v: 92, a: 1.15, postoj: 44, odstep: 156, drzwi: 5 });
const HAM = JAZDA.v / JAZDA.a, DROGA_HAM = JAZDA.v * JAZDA.v / (2 * JAZDA.a);
/** Godzina na zegarach w chwili 0 czasu gry [s od północy]. */
export const POCZATEK_DOBY = 10 * 3600 + 8 * 60;
const DOBA = 86400, mod = (a, n) => a - Math.floor(a / n) * n;
const los = (a, b = 0) => { const h = Math.imul((a * 73856093) ^ (b * 19349663) ^ 0x9e3779b9, 0x6bb9837b) >>> 0; return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };

/** Czas gry [s] → { h, m, s } na zegarze dworca. Sekundy z ułamkiem. */
export function zegar21(czas, w = {}) {
  const t = mod(POCZATEK_DOBY + czas, DOBA); w.h = Math.floor(t / 3600); w.m = Math.floor(t / 60) % 60; w.s = t % 60; return w;
}
/** Kąty wskazówek [rad, zgodnie z ruchem zegara od góry]: godzinowa, minutowa (skacze z sekundą), sekundowa. */
export function wskazowki21(czas, w = []) {
  const t = mod(POCZATEK_DOBY + czas, DOBA), T = 2 * Math.PI; w[0] = t % 43200 / 43200 * T; w[1] = t % 3600 / 3600 * T; w[2] = t % 60 / 60 * T; return w;
}
export const godzina21 = (czas) => { const z = zegar21(czas); return `${String(z.h).padStart(2, '0')}:${String(z.m).padStart(2, '0')}`; };

/** Faza toru: chwila przyjazdu kursu nr 0. Tory jednego dworca rozłożone złotym podziałem, żeby przyjazdy nie zbiegały się w czasie. */
export const fazaToru = (nr) => mod(nr * .6180339887 + .13, 1) * JAZDA.odstep;

/** Droga względem miejsca postoju [m, dodatnia po odjeździe] w chwili `t` od zatrzymania. */
export function drogaKursu(t) {
  if (t >= 0 && t <= JAZDA.postoj) return 0;
  const x = t < 0 ? -t : t - JAZDA.postoj, d = x < HAM ? .5 * JAZDA.a * x * x : DROGA_HAM + JAZDA.v * (x - HAM);
  return t < 0 ? -d : d;
}
/** Prędkość kursu [m/s], zawsze nieujemna. */
export function predkoscKursu(t) { if (t >= 0 && t <= JAZDA.postoj) return 0; return Math.min(JAZDA.v, JAZDA.a * (t < 0 ? -t : t - JAZDA.postoj)); }
/** Czas przejazdu od miejsca postoju na odległość d [s]. */
export const czasNaDroge = (d) => (d < DROGA_HAM ? Math.sqrt(2 * d / JAZDA.a) : HAM + (d - DROGA_HAM) / JAZDA.v);

/** Numer ostatniego kursu, który do chwili `czas` stanął na torze, i czas od jego zatrzymania. */
export function kursPrzyPeronie(nrToru, czas, w = {}) { const t = czas - fazaToru(nrToru); w.kurs = Math.floor(t / JAZDA.odstep); w.t = t - w.kurs * JAZDA.odstep; return w; }

/**
 * Pociągi widoczne na torach dworca w chwili `czas`: f(tor, kurs, s środka składu, prędkość ze znakiem kierunku, czas od zatrzymania).
 * Skład należy do dworca, dopóki choć jeden jego człon jest między skrajnymi wieżami.
 */
export function pociagi21(d, czas, f) {
  const pol = DLUGOSC_SKLADU / 2;
  for (const T of d.tory) {
    const przed = T.kier > 0 ? T.stoi - d.od : d.do - T.stoi, po = d.dl - przed, t0 = czas - fazaToru(T.nr), tWjazd = czasNaDroge(przed + pol), tWyjazd = JAZDA.postoj + czasNaDroge(po + pol);
    // kurs k stoi w chwili k · odstep: widać kursy, dla których −tWjazd < t0 − k · odstep < tWyjazd
    for (let k = Math.ceil((t0 - tWyjazd) / JAZDA.odstep); k <= Math.floor((t0 + tWjazd) / JAZDA.odstep); k++) {
      const t = t0 - k * JAZDA.odstep; f(T, k, T.stoi + T.kier * drogaKursu(t), T.kier * predkoscKursu(t), t);
    }
  }
}

/** Kierunki: w stronę lotu i pod prąd, od najbliższych. */
const CELE = (() => {
  const m = [...DWORCE_21.filter((d) => d.przesla).map((d) => ({ nazwa: d.skrot, przeslo: (d.przesla[0] + d.przesla[1]) / 2, id: d.id })), ...PRZYSTANKI_21.map((p) => ({ nazwa: p.nazwa, przeslo: p.przeslo, id: p.id }))].sort((a, b) => a.przeslo - b.przeslo);
  return m;
})();
/** Cel kursu: im dalszy, tym rzadszy. Zależy tylko od dworca, toru i numeru kursu. */
export function celKursu(d, tor, kurs) {
  if (d.cele) { const c = d.cele[tor.kier > 0 ? 0 : 1]; return c[Math.floor(los(kurs + 5000, tor.nr) * c.length) % c.length]; }
  const sr = (d.przesla[0] + d.przesla[1]) / 2, w = CELE.filter((c) => c.id !== d.id && Math.sign(c.przeslo - sr) === tor.kier).sort((a, b) => Math.abs(a.przeslo - sr) - Math.abs(b.przeslo - sr));
  if (!w.length) return 'DOOKOŁA RINGU';      // w tę stronę nie ma już miast: kurs okrężny
  return w[Math.floor(los(kurs + 5000, tor.nr) ** 1.3 * w.length) % w.length].nazwa;
}
/** Najbliższe odjazdy po chwili `czas`: [{ czas, godzina, cel, peron, stoi }], posortowane. */
export function odjazdy21(d, czas, ile = 8, brzeg = 0) {
  const w = [];
  for (const T of d.tory) {
    if (brzeg && T.brzeg !== brzeg) continue;
    const t0 = czas - fazaToru(T.nr); let k = Math.ceil((t0 - JAZDA.postoj) / JAZDA.odstep);
    for (let i = 0; i < 3; i++, k++) { const odj = fazaToru(T.nr) + k * JAZDA.odstep + JAZDA.postoj; w.push({ czas: odj, godzina: godzina21(odj), cel: celKursu(d, T, k), peron: T.peron, stoi: t0 >= k * JAZDA.odstep }); }
  }
  return w.sort((a, b) => a.czas - b.czas || a.peron - b.peron).slice(0, ile);
}
