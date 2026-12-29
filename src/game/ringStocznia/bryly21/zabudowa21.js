// MIASTO, TOR, LEWA STRONA, DWORCE I MIASTO ROZRYWKI JAKO JEDNO POLE (czyste). Suma pięciu kawałków z tego katalogu, miasta wojskowego na lądzie i jego stoczni (`src/game/ringSzeroki/miastoZderzenia.js`, `stoczniaZderzenia.js`); kanał, bramy G i kadłub mają swoje pole
// (`kanal21.js`), a oba składa `utworzPoleRingu`. Umowa: docs/nowa-gra/KONTRAKT-kolizje-ringu.md.
//
//   const dane = odczytajZabudowe21({ miasto, tor, lewa, dworce, rozrywka });         // rozpakowane bajty plików z assets/terra-nova/bryly21; czego nie ma, tego pole nie zna
//   const pole = utworzZabudowe21({ orbita, montaz, dane, rozjazdy, dworce });  // orbita po `ustawPrzerwe21` i `ustawMiastoB`, montaż z odłączonymi miejscami dworców
//   pole.zbierz(Q)                                                              // Q = [luk, bok, z, najbliżej, nWzdłuż, nWPoprzek, nWGórę, rodzaj]
import { PEWNE_MIASTA, odczytajMiasto21, utworzMiasto21 } from './miasto21.js';
import { odczytajCegly } from './cegly21.js';
import { utworzTor21 } from './tor21.js';
import { utworzDworce21 } from './dworce21.js';
import { utworzLewaStrone21 } from './lewaStrona21.js';
import { odczytajRozrywke21, utworzRozrywke21 } from './rozrywka21.js';
import { utworzMiastoWojskowe } from '../../ringSzeroki/miastoZderzenia.js';
import { utworzStocznieWojskowa } from '../../ringSzeroki/stoczniaZderzenia.js';

export { PEWNE_MIASTA, RODZAJ_MIASTA21 } from './miasto21.js';
/** Pliki pola w `assets/terra-nova/bryly21/` (gzip) i kto ich potrzebuje: tor — ring z przerwą, rozrywka — ring z miastem Palma Nova, dworce — włączone dworce, stocznia — ring z lądem i miastem wojskowym. */
export const PLIKI_ZABUDOWY21 = Object.freeze({ miasto: 'miasto21.bin', tor: 'tor21.bin', lewa: 'lewa21.bin', dworce: 'dworce21.bin', rozrywka: 'rozrywka21.bin', stocznia: 'stocznia21.bin' });

export function odczytajZabudowe21({ miasto = null, tor = null, lewa = null, dworce = null, rozrywka = null, stocznia = null }) {
  return { miasto: miasto && odczytajMiasto21(miasto), tor: tor && odczytajCegly(tor), lewa: lewa && odczytajCegly(lewa), dworce: dworce && odczytajCegly(dworce), rozrywka: rozrywka && odczytajRozrywke21(rozrywka), stocznia: stocznia && odczytajCegly(stocznia) };
}

/** `dworce` — lista z `dworce21(orbita)` albo null, gdy gracz je wyłączył; `rozjazdy` — czy tor ma obwód i dodatkowe pasy; `trasa` — gotowa z `utworzTrase21`. */
export function utworzZabudowe21({ orbita, montaz, dane, rozjazdy = true, dworce = null, trasa = null }) {
  const kawalki = [
    dane.miasto && utworzMiasto21({ orbita, montaz, dane: dane.miasto }), dane.tor && utworzTor21({ orbita, dane: dane.tor, rozjazdy, trasa }),
    dane.dworce && dworce?.length ? utworzDworce21({ orbita, dane: dane.dworce, dworce }) : null, dane.rozrywka && orbita.miastoB ? utworzRozrywke21({ uklad: orbita.miastoB.uklad, dane: dane.rozrywka }) : null,
    dane.lewa ? utworzLewaStrone21({ orbita, dane: dane.lewa }) : null, orbita.ladRingu ? utworzMiastoWojskowe({ orbita }) : null,
    dane.stocznia && orbita.ladRingu ? utworzStocznieWojskowa({ orbita, dane: dane.stocznia }) : null
  ].filter(Boolean);
  const [miasto, k1 = null, k2 = null, k3 = null, k4 = null, k5 = null, k6 = null] = kawalki, Q = new Float64Array(8), pas = { bokOd: Infinity, bokDo: -Infinity, zOd: Infinity, zDo: -Infinity };
  for (const { pas: p } of kawalki) { pas.bokOd = Math.min(pas.bokOd, p.bokOd); pas.bokDo = Math.max(pas.bokDo, p.bokDo); pas.zOd = Math.min(pas.zOd, p.zOd); pas.zDo = Math.max(pas.zDo, p.zDo); }
  const pole = {
    kawalki, blad: 11, /** Miasto na lądzie liczy się z mapy lądu, więc staje dopiero, gdy worker ją dostanie. */
    zMapaLadu() { for (const k of kawalki) k.zMapaLadu?.(); }, pas: Object.freeze(pas),
    zbierz(Q) { if (miasto) miasto.zbierz(Q); if (k1 !== null) k1.zbierz(Q); if (k2 !== null) k2.zbierz(Q); if (k3 !== null) k3.zbierz(Q); if (k4 !== null) k4.zbierz(Q); if (k5 !== null) k5.zbierz(Q); if (k6 !== null) k6.zbierz(Q); },
    wPoblizu(luk, bok, z) { for (let i = 0; i < kawalki.length; i++) if (kawalki[i].wPoblizu(luk, bok, z)) return true; return false; },
    odstep(luk, bok, z, out) { Q[0] = luk; Q[1] = bok; Q[2] = z; Q[3] = PEWNE_MIASTA; Q[4] = Q[5] = Q[6] = Q[7] = 0; pole.zbierz(Q); if (out) { out.n[0] = Q[4]; out.n[1] = Q[5]; out.n[2] = Q[6]; out.rodzaj = Q[7]; } return Q[3]; },
    /** Wiele punktów naraz, bez śmieci: P — [luk, bok, z] × n, D — metry, N (opcjonalnie) — normalne × 3. */
    odstepy(P, n, D, N = null) { for (let i = 0; i < n; i++) { const p = 3 * i; Q[0] = P[p]; Q[1] = P[p + 1]; Q[2] = P[p + 2]; Q[3] = PEWNE_MIASTA; Q[4] = Q[5] = Q[6] = 0; pole.zbierz(Q); D[i] = Q[3]; if (N !== null) { N[p] = Q[4]; N[p + 1] = Q[5]; N[p + 2] = Q[6]; } } },
    odstepyN(P, n, D, N) { pole.odstepy(P, n, D, N); }
  };
  return pole;
}
