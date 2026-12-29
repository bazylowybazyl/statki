// POPRZECZNY SILNIK MARSA — RUCH MECHANIZMU (czysty moduł). Słowa użytkownika 2026-12-27 o pierwszej wersji ze szczękami: „wyszedł jak
// złomiarz (…) ma taki złomiarski styl przez »prymitywny« niefuturystyczny sposób zamykania. Musisz stworzyć nowy silnik i inne zamykanie
// dla Marsa, na pewno węższe”. Dlatego nic tu nie uderza o siebie i nie widać siłowników: w wylocie stoi rząd pionowych lameli, które
// w ciągu prowadzą gaz, a przy hamowaniu obracają się falą od środka do brzegów i składają w gładką ścianę.
//   gaz przygasa → fala lameli → w jej połowie unoszą się wargi szczelin nad i pod komorą → ściana szczelna → gaz do przodu.
// Pola stanu mają te same nazwy co w `mechanizm.js` (`drzwi` = lamele, `zamki` = wargi, `iglica` = pierścienie pola).
import { STREF, clamp, dazy, grzej, krokPlomienia, polaPlomienia, rusz } from './mechanizm.js';

export const LAMELE = Object.freeze({
  gazNarasta: 8, gazGasnie: 10,
  lamele: [1.85, 9], wargi: [3, 18], pierscienie: [1.5, 6],
  lamelePrzy: 0.42,                       // fala rusza, gdy ciąg spadnie do tylu
  wargiPrzy: 0.45, wsteczPrzy: 0.985,
  pierscienCiag: 0.55, pierscienDopalacz: 1, pierscienHamowanie: 0,
  rozruch: 1.8, wygaszenie: 1.1
});
/** Strefy żaru. */
export const STREFY_L = Object.freeze({ ZIMNA: 0, KOMORA: 1, GARDZIEL: 2, LAMELE: 3, KANAL: 4, LOPATKI: 5, WARGI: 6, PIERSCIENIE: 7 });
const TEMPO = [[1, 1], [1.2, 0.38], [0.9, 0.2], [1.3, 0.3], [0.8, 0.3], [1.9, 0.42], [1.4, 0.36], [1.1, 0.4]];

export function utworzLamele() {
  return { wlaczony: true, gaz: 0, dopalacz: false, hamulec: false, komora: 0, czolo: 0, ciag: 0, moc: 0, wstecz: 0, zamki: 0, vZamki: 0, plaszcz: 0, vPlaszcz: 0, drzwi: 0, vDrzwi: 0, iglica: 0, vIglica: 0, platki: 0,
    drganie: 0, fazaDrgania: 0, para: 0, fazaCewek: 0, fazaGazu: 0, fazaWstecz: 0, wirnik: 0, sruba: 0, ...polaPlomienia(), zar: new Float64Array(STREF), czas: 0 };
}

export function krokLameli(s, dt) {
  const T = LAMELE;
  if (!(dt > 0)) return s;
  dt = Math.min(dt, 0.05);
  s.czas += dt;
  const praca = s.wlaczony && s.czolo >= 1, chceWstecz = s.wlaczony && s.hamulec, gaz = clamp(s.gaz);
  s.czolo = clamp(s.czolo + (s.wlaczony ? dt / T.rozruch : -dt / T.wygaszenie));

  const maLamele = chceWstecz ? (s.ciag < T.lamelePrzy ? 1 : s.drzwi) : (s.zamki < 0.55 ? 0 : s.drzwi);
  if (maLamele === s.drzwi && maLamele > 0 && maLamele < 1) { s.vDrzwi = dazy(s.vDrzwi, 0, 12, dt); s.drzwi = clamp(s.drzwi + s.vDrzwi * dt); }
  else [s.drzwi, s.vDrzwi] = rusz(s.drzwi, s.vDrzwi, maLamele, T.lamele[0], T.lamele[1], dt);
  const maWargi = chceWstecz ? (s.drzwi > T.wargiPrzy ? 1 : s.zamki) : (s.wstecz < 0.25 ? 0 : s.zamki);
  [s.zamki, s.vZamki] = rusz(s.zamki, s.vZamki, maWargi, T.wargi[0], T.wargi[1], dt);

  // gaz: do tyłu tylko przez otwarte lamele, do przodu tylko przy szczelnej ścianie
  const doTylu = praca && !s.hamulec && s.drzwi < 0.06 ? gaz : 0, doPrzodu = praca && chceWstecz && s.drzwi > T.wsteczPrzy && s.zamki > T.wsteczPrzy ? 1 : 0;
  s.ciag = dazy(s.ciag, doTylu, doTylu > s.ciag ? T.gazNarasta : T.gazGasnie, dt);
  s.wstecz = dazy(s.wstecz, doPrzodu, doPrzodu ? 9 : 12, dt);
  s.moc = dazy(s.moc, s.dopalacz && doTylu > 0.5 ? 1 : 0, s.dopalacz ? 8 : 4, dt);
  if (s.ciag < 1e-4) s.ciag = 0;
  if (s.wstecz < 1e-4) s.wstecz = 0;
  const komora = s.czolo > 0 ? 0.24 + 0.76 * Math.max(s.ciag, s.wstecz) + 0.4 * s.moc : 0;
  s.komora = dazy(s.komora, komora, komora > s.komora ? 5 : 3, dt);

  // pierścienie pola pływają w szynach: ciąg ściska plazmę ku rufie, hamowanie oddaje ją do szczelin
  const pier = T.pierscienCiag * Math.min(1, s.ciag * 1.3) + (T.pierscienDopalacz - T.pierscienCiag) * s.moc;
  [s.iglica, s.vIglica] = rusz(s.iglica, s.vIglica, pier * (1 - s.drzwi) + T.pierscienHamowanie * s.drzwi, T.pierscienie[0], T.pierscienie[1], dt);

  const praca01 = Math.max(s.ciag + 0.6 * s.moc, s.wstecz);
  s.fazaCewek = (s.fazaCewek + dt * (s.czolo > 0 ? 0.5 + 4 * praca01 : 0)) % 1024;
  s.fazaGazu = (s.fazaGazu + dt * (0.8 + 15 * s.ciag + 7 * s.moc + 12 * s.wstecz)) % 1024;
  krokPlomienia(s, doTylu, doPrzodu > 0, dt);
  s.wirnik = (s.wirnik + dt * (s.czolo * 2.5 + 16 * s.komora)) % (2 * Math.PI);

  const c = s.ciag, w = s.wstecz, m = s.moc, Z = s.zar, k = clamp(s.komora), g = (i, x) => grzej(Z, i, x, dt, TEMPO);
  g(1, 0.25 * k + 0.45 * k * k + 0.16 * m);
  g(2, clamp(0.2 * k + 0.6 * Math.max(c, w) + 0.2 * m));
  g(3, 0.5 * c + 0.3 * m + 0.42 * w);
  g(4, 0.34 * c + 0.3 * w + 0.3 * m);
  g(5, 0.08 * c + 0.82 * w);
  g(6, 0.45 * c + 0.5 * w + 0.3 * m);
  g(7, 0.3 * k + 0.35 * Math.max(c, w) + 0.25 * m);
  return s;
}
/** Udział pełnej siły hamowania (jak `silaHamowania` gondoli). */
export const silaLameli = (s) => (s.hamulec ? 0.25 + 0.2 * s.drzwi + 0.1 * s.zamki + 0.45 * s.wstecz : 0);
/** Postęp jednej części w fali 0…1: `odl` — odległość od środka w udziale szerokości. Ten sam wzór liczy shader (`material.js`). */
export const FALA = 0.55;
export function wFali(postep, odl) { const p = clamp(postep * (1 + FALA) - FALA * clamp(odl)); return p * p * (3 - 2 * p); }
