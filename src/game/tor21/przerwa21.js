// PRZERWA W MIEŚCIE RINGU TERRA NOVY (czyste): przęsła [od, do), na których zamiast miasta stoi odkryty tor szybkiego ruchu.
// `orbita.przerwa` = null albo brak: pełny ring, każda funkcja oddaje false i nic nie kosztuje. Kontrakt toru:
// docs/nowa-gra/KONTRAKT-tor-ringu-planety21.md. Nowy moduł miasta (partia, ruch, światła) pyta tutaj, zanim coś postawi.

/** Krawędzie miast: przęsła wypadają między okrągłymi osiedlami planu (przęsło 160 = km 302,7; 858 = km 1623,3). */
export const PRZERWA_21 = Object.freeze({ od: 160, do: 858 });

const zawin = (x, n) => x - n * Math.floor(x / n);

/** Włącza albo zdejmuje przerwę. Wołać zaraz po `planOrbity21`, przed budową miasta: listy miasta czytają ją przy budowie. */
export function ustawPrzerwe21(orbita, przerwa = PRZERWA_21) {
  if (przerwa && !(Number.isInteger(przerwa.od) && Number.isInteger(przerwa.do) && przerwa.od >= 0 && przerwa.od < przerwa.do && przerwa.do <= orbita.liczba))
    throw new RangeError('Przerwa w ringu: zły zakres przęseł');
  orbita.przerwa = przerwa ? { od: przerwa.od, do: przerwa.do } : null;
  return orbita;
}

/** Czy przęsło o numerze `k` (dowolne okrążenie) leży w przerwie. */
export function sektorWPrzerwie21(o, k) {
  const p = o.przerwa;
  if (!p) return false;
  const i = zawin(k, o.liczba);
  return i >= p.od && i < p.do;
}

/** Czy rzecz o promieniu `r` [m] ze środkiem na łuku `s` [m od R01] dotyka przerwy: co przecina krawędź, znika w całości. */
export function wPrzerwie21(o, s, r = 0) {
  const p = o.przerwa;
  if (!p) return false;
  const od = p.od * o.krok - r, szer = (p.do - p.od) * o.krok + 2 * r;
  return zawin(s - od, o.obwod) < szer;
}
