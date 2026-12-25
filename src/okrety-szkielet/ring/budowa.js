// ============================================================
// BUDOWA POLA RINGU W WORKERZE FIZYKI (moduł czysty): z danych strony i wypieków → pole ścian w scenie. Umowa: docs/nowa-gra/KONTRAKT-kolizje-ringu.md.
//
// Strona wysyła raz (`dane.js`): pliki pola po jednym (rozkaz `ringPlik`, bajty bez kopii), potem opis ringu (rozkaz `ring`, same liczby). Tutaj powstaje z nich
// ta sama orbita co na stronie, z przerwą na tor i miastem rozrywki, a z niej pole (`bryly21/pole21.js`). Wyłącznik w grze (`ringWl`) zdejmuje
// ściany ze sceny, ale zbudowane pole zostaje w pamięci, więc włączenie z powrotem nic nie kosztuje.
// ============================================================
import { odczytajPole21, utworzPoleRingu } from '../../game/ringStocznia/bryly21/pole21.js';
import { RODZAJ_KANALU } from '../../game/ringStocznia/bryly21/kanal21.js';
import { RODZAJ_MIASTA21 } from '../../game/ringStocznia/bryly21/miasto21.js';
import { ustawMiastoB } from '../../game/miastoB/wyciecia21.js';
import { utworzUkladB } from '../../game/miastoB/uklad.js';
import { dworce21 } from '../../game/dworzec21/miejsca21.js';
import { naObwodzie, naPowrocie, nrDrogi } from '../../game/tor21/trasa21.js';
import { ustawRing } from './stan.js';
import { plikiRingu } from './dane.js';

const NAZWY = Object.freeze({ kadlub: 'kadłub ringu', dno: 'dno kanału', zebro: 'ściana kanału', krawedz: 'krawędź kanału', wneka: 'wnęka', pasaz: 'pasaż', nabrzeze: 'zakład na nabrzeżu', kil: 'kil', brama: 'brama G', port: 'port', hala: 'hala C', mur: 'mur lewej strony', wiezaObrony: 'wieża obrony',
  grunt: 'grunt miasta', dom: 'dom', wieza: 'wieża', dach: 'dach miasta', oranzeria: 'oranżeria', tor: 'tor', czolo: 'czoło miasta', dworzec: 'dworzec', rozrywka: 'Palma Nova', woda: 'dno pod wodą' });
/** Numer rodzaju ściany z pola → nazwa. */
export const NAZWY_SCIAN = Object.freeze(Object.fromEntries([...Object.entries(RODZAJ_KANALU), ...Object.entries(RODZAJ_MIASTA21)].map(([k, nr]) => [nr, NAZWY[k] ?? k])));

/** Opis z rozkazu i odczytane pliki → argument `ustawRing`. */
export function zbudujRing(D, dane) {
  const o = { ...D.orbita }, M = D.miasto;
  if (M) ustawMiastoB(o, utworzUkladB({ orbita: o, dane: M.dane, mapy: M.mapy, osiedla: M.osiedla }), { bastiony: M.bastiony });
  for (const n of plikiRingu(o, D.dworce)) if (!dane[n]) throw new Error('pole ringu: brak pliku ' + n);
  const pole = utworzPoleRingu({ orbita: o, dane, dworce: D.dworce ? dworce21(o) : null, rozjazdy: D.rozjazdy });
  const tor = pole.zabudowa.kawalki.find((k) => typeof k.iglica === 'function') ?? null, T = tor?.trasa;
  return { pole, orbita: o, x: D.srodek.x, y: D.srodek.y, r: o.r, kat: o.kat, obwod: o.obwod,
    // Iglica zwrotnicy leży w szynie, dopóki platforma gracza nie wybrała powrotu, a iglice mostu — dopóki nie wraca z miasta B: tak samo pokazuje je strona (`src/gra/tor/rozjazd.js`).
    przedKrokiem: T?.obwod ? (sc) => {
      // zwrotnica jest przed platformą na ringu i na drogach, które z pokładu i spod miasta A prowadzą na ring (`odKanalu` w `siec21.js`)
      const t = sc.tor, jedzie = !!t?.trzyma, przed = jedzie && (nrDrogi(t.s) === 0 ? t.s < T.sRozjazdu : !!t.T.odcinek(t.s).odKanalu), w = jedzie && (naObwodzie(t.s) || przed && t.wybor !== 'zjazd'), m = jedzie && naPowrocie(t.s);
      if (w !== tor.podniesiona) tor.iglica(w);
      if (m !== tor.mostPodniesiony) tor.iglicaMostu(m);
    } : null };
}

/** Pole ringu jednej sceny: pliki, zbudowany opis i wyłącznik. Trzyma go worker obok sceny. */
export class BudowaRingu {
  constructor() { this.dane = {}; this.ring = null; this.wl = true; this.ms = { pliki: 0, budowa: 0 }; }

  /** Rozpakowane bajty jednego pliku pola. → ms odczytu. */
  plik(nazwa, bajty) {
    const t = performance.now();
    this.dane[nazwa] = odczytajPole21({ [nazwa]: bajty })[nazwa];
    const ms = performance.now() - t; this.ms.pliki += ms;
    return ms;
  }
  ma(nazwa) { return !!this.dane[nazwa]; }

  /** Rozkaz `ring`: opis → ściany w scenie; null — ringu nie ma. → { ok, ms }. */
  zbuduj(sc, D) {
    this.ring = null;
    if (!D) { ustawRing(sc, null); return { ok: false, ms: 0 }; }
    const t = performance.now();
    this.ring = zbudujRing(D, this.dane); this.dane = {};      // pole trzyma już wszystko, czego potrzebuje
    if (this.wl) ustawRing(sc, this.ring);
    this.ms.budowa = performance.now() - t;
    return { ok: true, ms: this.ms.budowa };
  }
  /** Rozkaz `ringWl` (przełącznik w grze). → czy ściany są w scenie. */
  ustaw(sc, wl) {
    this.wl = !!wl;
    return ustawRing(sc, this.wl ? this.ring : null);
  }
}
