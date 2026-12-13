// STAL — drugi rodzaj materiału wiązanych wokseli obok betonu (moduł czysty: bez three i DOM).
//
// Beton („stoi albo pęka”): po przekroczeniu granicy wiązanie mięknie na krótkiej drodze (dT, dC klas ~0,05–0,15 dx · skala)
// i pęka, linia zginania łamie się ponad granicą gięcia, szkoda kruszy sąsiednie wiązania. STAL używa klas ciągliwych
// solvera (klasa betonu + 12, `KLASA_CIAGLA` w `solver.js`, flaga solvera `ciagliwe`): własny rząd tabeli puli —
//  - trwałe odkształcenie: ponad granicą długość spoczynkowa wiązania płynie (trwałe wydłużenie / skrócenie, wgniecenie),
//    a mięknięcie trwa długo (`ciagl` · rozcHard · dx), więc zrywa się dopiero daleko dalej (twardy limit 1 + ciagl ·
//    rozcHard długości spoczynkowej) — także przy ściskaniu (zgniot zamiast kruszenia),
//  - linia zginania przez wiązanie ciągliwe nie łamie się, a ponad granicą plastyczną nie ma siły powrotnej — zgięcie
//    zostaje (kąt spoczynkowy płynie),
//  - bez kruszenia od szkody, słabszy szok od wstrząsu.
// Wybór na budowlę / część: szablon budowli przechodzi przez `stalNaWypieku` (klasy wiązań + 12, wytrzymałości × sila).
// Pula solvera potrzebuje flagi `ciagliwe` i rzędów 12–17 w tabeli (`w.ciagl` wzoru puli — `tabelaStali`). Bez stali
// solver i wypieki jak dotąd (strażnik: `tests/wokseleStal.test.mjs`).
import { PARAMETRY, STRONA } from './budowa.js';

/** Stal: `ciagl` — wydłużenie plastyczne do zerwania w rozcHard (1,2 → 60 % długości), `sila` — wytrzymałości × tyle, `szok` — szok × tyle. */
export const STAL = Object.freeze({ ciagl: 1.2, sila: 1.5, szok: 0.3 });

/** Rzędy tabeli klas 12–17 puli (wzór puli z budowlami stalowymi): { twardy, iT, iC, krusz }. */
export function tabelaStali(w, opcje = {}) {
  const op = { ...STAL, ...opcje };
  const par = w.par ?? PARAMETRY;
  const dl = op.ciagl * par.rozcHard;
  const iT = new Float32Array(6), iC = new Float32Array(6);
  for (let k = 0; k < 6; k++) { iT[k] = 1 / (dl * w.dx); iC[k] = 1 / (dl * w.dx); }
  return { twardy: 1 + dl, iT, iC, krusz: 0 };
}

/**
 * Wypiek budowli w stali: płytka kopia z klasami wiązań + 12 (klasa wnętrza ziarna 6–11 → ta sama klasa stali),
 * wytrzymałościami × sila, szokiem węzłów × szok i tabelą klas 12–17 (`ciagl`). Wypiek `w` zostaje bez zmian.
 */
export function stalNaWypieku(w, opcje = {}) {
  const op = { ...STAL, ...opcje };
  const klasaW = w.klasaW.slice(), Ft = w.Ft.slice(), Fc = w.Fc.slice();
  for (let q = 0; q < STRONA * w.n; q++) {
    if (w.nbr[q] < 0) continue;
    klasaW[q] = (w.klasaW[q] % 6) + 12;
    Ft[q] *= op.sila; Fc[q] *= op.sila;
  }
  const szokW = w.szokW.slice();
  for (let i = 0; i < w.n; i++) szokW[i] *= op.szok;
  const kruszTab = new Float32Array(18);
  kruszTab.set(w.kruszTab.subarray(0, 12));
  return { ...w, klasaW, Ft, Fc, szokW, kruszTab, ciagl: tabelaStali(w, op), stal: op };
}
