// SIEĆ KOLEI RINGU (czyste: bez three, DOM i okna): miasta, odcinki drogi, zwrotnice i cele. Trasa (`trasa21.js`) zna ring, obwód i powrót z miasta B; ten plik dokłada kolej w mieście A:
// stacje na lewym pokładzie, tor główny pod kanałem i powrót do portu. Umowa: docs/nowa-gra/KONTRAKT-lewa-strona-i-kolej.md, punkt 11.
//
// Droga to numer odcinka × 1e8 + metry w stronę jazdy:
//   0 ring, 1 obwód, 2 powrót z Palma Nova · 3 tor główny pod miastem A · 4 powrót do portu · 5 zjazd na ląd · 6 tor główny na lądzie · 10 PORT, 11…15 M1…M5 · 20 zarezerwowany (tajny zjazd).
//
// NASTĘPNE MIASTO to wiersz w `MIASTA_KOLEI` (numery dziesiątkami) i w `MIASTA_LEWEJ` (`lewa21.js`, z niego liczą się stacje). Nic tutaj, w rdzeniu ani w panelu nie zna liczby miast.
import { HALA_C21, PORTY_C21, PRZELADUNEK, WYSOKOSC_C21 } from '../ringStocznia/orbita21.js';
import { planBram21 } from '../ringStocznia/bramy21.js';
import { utworzLewa21 } from '../ringStocznia/lewa21.js';
import { MOST_A, RUCH_TUNELU_A, utworzPowrotDoPortu, utworzTorGlowny } from './tunelA21.js';
import { PASMO_DROGI, PRZESLO_BRAMY, PRZESLO_KLIFU, PRZESLO_STARTU, Z_TORU, utworzTrase21 } from './trasa21.js';
import { utworzTorLadu } from './lad21.js';
import { utworzZbiorczy } from './zbiorcze21.js';

/**
 * Miasta przy torze. `glowny` i `powrot` — numery toru głównego i powrotu do portu, `blokuje` — stacje, których kolejka stoi, gdy gracz jedzie torem głównym: wjeżdżają na niego.
 * `tajny` — zjazd, którego nie ma na znaku, w panelu ani na liście celów (`jawny: false`); rdzeń odmawia go bez `wymaga`. Zapisane jest samo miejsce: odcinka 20 jeszcze nie ma.
 */
export const MIASTA_KOLEI = Object.freeze([
  Object.freeze({ id: 'TN', nazwa: 'Terra Nova', brama: PRZESLO_BRAMY, glowny: 3, powrot: 4, blokuje: Object.freeze(['A']) }),
  Object.freeze({ id: 'PN', nazwa: 'Palma Nova', klif: PRZESLO_KLIFU, stacja: 'B',
    tajny: Object.freeze({ id: 'stary-pas', nr: 20, jawny: false, wymaga: 'kod', od: 866, bok: -1550, dl: 263000, konczy: 'dok', najwiekszaPol: 317 }) })
]);
/** Odkryte tory między miastami. */
export const TORY_MIEDZY = Object.freeze([Object.freeze({ z: 'TN', do: 'PN', wzor: 'dzisiejszy' })]);
/** Cele podróży z miasta A: `wybor` — kierunek na zwrotnicy przed miastem B, który do nich prowadzi. Pierwszy jest domyślny. */
export const CELE_KOLEI = Object.freeze([Object.freeze({ id: 'PN', nazwa: 'Palma Nova', wybor: 'zjazd' }), Object.freeze({ id: 'dookola', nazwa: 'Dookoła, do portu', wybor: 'prosto' })]);
export const CELE_Z_LADEM = Object.freeze([...CELE_KOLEI, Object.freeze({ id: 'lad', nazwa: 'Na ląd', wybor: 'lad' })]);
export const celKolei = (id) => CELE_Z_LADEM.find((c) => c.id === id) ?? null;
export const DROGI_LADU = Object.freeze({ zjazd: 5, glowny: 6, wjazdRonda: 7, rondo: 8, wyjazdRonda: 9, odnoga: 16 });

/**
 * Miejsca na dwanaście odkrytych torów dookoła ringu dużej Ziemi: przęsła [od, do) kolejnych przerw w mieście, dobrane tak, żeby krawędzie wypadały między osiedlami planu.
 * Pierwsza to dzisiejsza `PRZERWA_21`. To propozycja na później: nic w grze ich nie czyta.
 */
export const PRZERWY_12 = Object.freeze([[160, 858], [2108, 2806], [4055, 4753], [5983, 6682], [7951, 8649], [9762, 10460], [11612, 12310], [13423, 14122], [15235, 15933], [17048, 17744], [18857, 19555], [20669, 21367]].map(Object.freeze));

/** Orbita z samych liczb rozkazu `tor('trasa')`: tyle, ile potrzebuje układ lewej strony. Worker nie dostaje planu ringu, bo `postMessage` nie skopiuje jego funkcji. */
export function orbitaZLiczb({ r, kat, krok, obwod, liczba, przerwa }) {
  const o = { r, kat, krok, obwod, liczba, przerwa: przerwa ? { od: przerwa.od, do: przerwa.do } : null, wysokosc: WYSOKOSC_C21, przeladunek: PRZELADUNEK, hala: HALA_C21, porty: PORTY_C21 };
  o.wloty = planBram21(o); return o;
}

/** Wyjścia zwrotnicy, które wolno pokazać: znak, panel i lista celów biorą tylko te. */
export const wyjsciaJawne = (z) => z.wyjscia.filter((w) => w.jawny !== false);
/**
 * Czy wolno ustawić zwrotnicę `z` na `id`. `klucze` — co gracz ma (np. 'kod'). Tajne wyjście bez klucza brzmi tak samo jak nieistniejące, żeby odmowa go nie zdradziła.
 * → { ok, powod? }
 */
export function sprawdzWyjscie(z, id, klucze = []) {
  const w = z.wyjscia.find((q) => q.id === id);
  if (!w || w.jawny === false && !klucze.includes(w.wymaga)) return { ok: false, powod: 'Nie ma takiego zjazdu' };
  return w.gotowe === false ? { ok: false, powod: 'Zjazd jest zamknięty' } : { ok: true };
}

/** Miejsce na obwodzie [m od rozjazdu], w którym pas powrotny mija drogę ringu `s`. */
function naPasie(O, s) { let a = O.uPowrotu, b = O.koniec; for (let i = 0; i < 80; i++) { const m = (a + b) / 2; if (O.naRing(m) > s) a = m; else b = m; } return (a + b) / 2; }

/**
 * Trasa razem z siecią: ta sama co `utworzTrase21(orbita, { rozjazdy: true })`, a do tego odcinki 3, 4 i 10…15. Ma pole `siec`: { lewa (układ lewej strony), odcinki, zwrotnice, stacje (odcinki ze stacją),
 * port, miasto }. Bez przerwy na tor lewa strona nie ma szyn i `siec` jest null.
 *
 * ZWROTNICA: { id, nr (odcinek), s (droga), pole ('wybor' albo 'wyjscie' w stanie jazdy), domyslne, wyjscia: [{ id, nazwa, jawny?, wymaga?, gotowe? }] }.
 */
export function utworzTraseSieci21(orbita, { start = PRZESLO_STARTU, lewa = utworzLewa21(orbita), lad = !!orbita.ladRingu } = {}) {
  if (!lewa.odcinki.length) return utworzTrase21(orbita, { start, rozjazdy: true });
  return utworzTrase21(orbita, { start, rozjazdy: true, siec(B) {
    const M = MIASTA_KOLEI[0], PN = MIASTA_KOLEI[1], K = B.o.krok, V = RUCH_TUNELU_A, glowny = utworzTorGlowny(B, M.glowny, M.blokuje), powrot = utworzPowrotDoPortu(B, M.powrot, M.blokuje);
    const stacje = lewa.odcinki.map((q) => utworzZbiorczy(B.o, q, { glowny: M.glowny, kres: B.sKorony, etapy: B.etapy, blokuje: M.blokuje })), O = B.obwod, u = naPasie(O, MOST_A.przeslo * K);
    const port = Object.freeze({ u, v: V.most, hamulec: V.przedMostem, dl: powrot.dl, wejdz: (w) => powrot.s0 + powrot.sMostu - O.naRing(w) }), T0 = PN.tajny;
    const zwrotnice = [
      { id: 'rozjazd', nr: 0, s: O.s0, pole: 'wybor', domyslne: 'prosto', wyjscia: [{ id: 'zjazd', nazwa: 'Palma Nova' }, { id: 'prosto', nazwa: 'Dookoła' }] },
      { id: 'port', nr: 1, s: PASMO_DROGI + u, pole: 'wyjscie', domyslne: 'port', wyjscia: [{ id: 'port', nazwa: 'Port R01' }, { id: 'prosto', nazwa: 'Brama miasta' }] },
      { id: T0.id, nr: 0, s: T0.od * K, pole: 'skret', domyslne: 'prosto', wyjscia: [{ id: 'prosto', nazwa: 'Palma Nova' }, { id: T0.id, nr: T0.nr, jawny: T0.jawny, wymaga: T0.wymaga, gotowe: false }] }
    ];
    const L = lad ? utworzTorLadu(B.o, PASMO_DROGI, Z_TORU, DROGI_LADU) : null;
    if (L) zwrotnice.unshift({
      id: 'lad', nr: 0, s: L.zwrotnica, pole: 'wybor', domyslne: 'zjazd',
      wyjscia: [{ id: 'zjazd', nazwa: 'Miasta' }, { id: 'lad', nazwa: 'Na ląd' }]
    });
    if (L) zwrotnice.push({
      id: 'rondo', nr: L.glowny.nr, s: L.rozjazdRonda, pole: 'wyjscie', domyslne: 'glowny',
      wyjscia: [{ id: 'glowny', nazwa: 'Tor główny' }, { id: 'rondo', nazwa: 'Rondo' }]
    });
    if (L) zwrotnice.push({
      id: 'odnoga', nr: L.rondo.nr, s: L.rozjazdOdnogi, pole: 'wyjscie', domyslne: 'glowny',
      wyjscia: [{ id: 'glowny', nazwa: 'Tor główny' }, { id: 'odnoga', nazwa: 'Przez plecy' }]
    });
    return { lewa, miasto: M, odcinki: [glowny, powrot, ...stacje, ...(L?.odcinki ?? [])], glowny, powrot, stacje, port, zwrotnice, lad: L };
  } });
}

/** Następna zwrotnica przed platformą na drodze `s`, na której jest co wybierać (co najmniej dwa jawne wyjścia), albo null. */
export function nastepnaZwrotnica(T, s) {
  const S = T.siec;
  if (!S) return null;
  let naj = null, od = Infinity;
  for (let i = 0; i < S.zwrotnice.length; i++) {
    const z = S.zwrotnice[i];
    let jawne = 0;
    for (let j = 0; j < z.wyjscia.length; j++) if (z.wyjscia[j].jawny !== false) jawne++;
    if (jawne < 2) continue;
    const d = odlegloscZwrotnicy(T, s, z);
    if (d > 0 && d < od) { naj = z; od = d; }
  }
  return naj;
}

/** Odległość do znaku i do blokady kierunku, także na dojeździe z innego odcinka. */
export function odlegloscZwrotnicy(T, s, z) {
  const q = T.odcinek(s);
  if (z.nr === q.nr) return z.s - s;
  const L = T.siec.lad;
  if (L && q === L.zjazd && z.nr === L.glowny.nr) return q.s0 + q.dl - s + z.s - L.wjazd;
  if (z.nr === 0 && q.odKanalu || z.nr === 1 && q.nr === 2) return T.doKonca(s, 'prosto') - T.doKonca(z.s, 'prosto');
  return Infinity;
}
