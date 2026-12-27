// RING W FIZYCE: CO STRONA WYSYŁA DO WORKERA (moduł czysty, bez kodu pola: czyta go strona). Rozkazy `ringPlik` i `ring`, budowa po stronie workera:
// `budowa.js`. Umowa: docs/nowa-gra/KONTRAKT-kolizje-ringu.md.
import { liczbyOrbity21 } from '../../game/ringStocznia/orbita21.js';

/** Wypieki w `assets/terra-nova/bryly21/` (gzip), te same co `PLIKI_POLA21` w `src/game/ringStocznia/bryly21/pole21.js` (pilnuje test `kolizjeRinguRdzen`). */
export const PLIKI_RINGU = Object.freeze({ kanal: 'kanal21.bin', miasto: 'miasto21.bin', tor: 'tor21.bin', lewa: 'lewa21.bin', dworce: 'dworce21.bin', rozrywka: 'rozrywka21.bin' });

/** Pliki, których potrzebuje ten ring, od najlżejszego: tor jest największy (23 MB) i idzie tylko przy włączonym torze szybkiego ruchu. */
export const plikiRingu = (o, dworce) => ['dworce', 'lewa', 'miasto', 'kanal', 'rozrywka', 'tor'].filter((n) => {
  // Wypiek miasta zawiera falę i domy na całym obwodzie. Kanał, porty, tor, dworce i Palma mają własne pola.
  if (n === 'miasto') return o.proba?.ksztalt !== 'plaski';
  return n === 'tor' ? !!o.przerwa : n === 'rozrywka' ? !!o.miastoB : n === 'dworce' ? !!dworce : true;
});

/**
 * Opis ringu do rozkazu `ring`, same liczby i tablice. `orbita` po `ustawPrzerwe21` i `ustawMiastoB`, `srodek` — środek ringu w scenie, `u` — początek układu
 * fizyki, `dworce` — czy gra je stawia, `rozjazdy` — czy tor ma obwód i dodatkowe pasy.
 */
export function daneRingu(orbita, srodek, u, { dworce = false, rozjazdy = true } = {}) {
  const B = orbita.miastoB, U = B?.uklad;
  return { orbita: liczbyOrbity21(orbita), srodek: { x: srodek.x - u.X, y: srodek.y - u.Y }, dworce: !!dworce, rozjazdy: !!rozjazdy,
    miasto: U ? { dane: U.dane, mapy: U.mapy, osiedla: U.osiedla ?? null, bastiony: !!B.bastiony } : null };
}
