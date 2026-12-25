// POLE BRYŁ RINGU TERRA NOVY: kanał i porty (`kanal21.js`) z pustymi miejscami na kolej (`wnetrza21.js`) razem z miastem, torem, lewą stroną, dworcami i Palma Nova (`zabudowa21.js`). Jedno źródło prawdy o tym,
// gdzie stoi ściana: pytają je okręty, pociski, AI i kamera. Umowa: docs/nowa-gra/KONTRAKT-kolizje-ringu.md. Czyste: bez three, DOM i okna.
//
//   const pole = utworzPoleRingu({ orbita, dane: odczytajPole21({ kanal, miasto, tor, lewa, dworce, rozrywka }), dworce: dworce21(orbita), rozjazdy });
//   `orbita` po `ustawPrzerwe21` i `ustawMiastoB`; bajty plików rozpakowane.
import { PEWNE_MIASTA, PLIKI_ZABUDOWY21, odczytajZabudowe21, utworzZabudowe21 } from './zabudowa21.js';
import { odczytajDrzewa } from './drzewo21.js';
import { utworzKanal21 } from './kanal21.js';
import { utworzWnetrza21 } from './wnetrza21.js';
import { montazOrbity21 } from '../orbita21.js';
import { zastepowane21 } from '../../dworzec21/miejsca21.js';
import DZIALKI from '../../dworzec21/dzialki21.json' with { type: 'json' };

/** Pliki pola w `assets/terra-nova/bryly21/` (gzip). */
export const PLIKI_POLA21 = Object.freeze({ kanal: 'kanal21.bin', ...PLIKI_ZABUDOWY21 });
/** Rozpakowane bajty plików → dane pola. Czego nie ma (ring bez toru, bez Palma Nova), to zostaje puste. */
export function odczytajPole21({ kanal = null, ...reszta }) { return { kanal: kanal && odczytajDrzewa(kanal), ...odczytajZabudowe21(reszta) }; }

/**
 * Montaż samego pola (worker nie ma montażu strony): odłączone przęsła i działki, które zastępują dworce, jak w `src/gra/dworzec/modul.js`. Strona, która ma już
 * swój montaż z obrazem, podaje go w `montaz` i wtedy odbudowane albo odłączone miejsce zmienia też pole (kanał: `pole.kanal.odswiez()`).
 */
export function montazPola21(orbita, dworce) {
  const m = montazOrbity21(orbita); m.zarejestrujDzielnice(0x80000);
  for (const d of dworce ?? []) { for (const { sektor, pole } of zastepowane21(d, m.pola)) m.ustaw(m.adres(sektor, pole), false); if (d.rodzaj === 'miejski') for (const i of DZIALKI.dzialki) m.ustaw(m.dzialka(d.okres, i), false); }
  return m;
}

/** `dworce` — lista `dworce21(orbita)` albo null, gdy gracz je wyłączył; `rozjazdy` — czy tor ma obwód i dodatkowe pasy (F2). */
export function utworzPoleRingu({ orbita, dane, dworce = null, montaz = montazPola21(orbita, dworce), rozjazdy = true, trasa = null }) {
  const kanal = dane.kanal ? utworzKanal21({ orbita, bryly: dane.kanal, dworce: !!dworce?.length, montaz }) : null, zabudowa = utworzZabudowe21({ orbita, montaz, dane, rozjazdy, dworce, trasa }), wnetrza = kanal && utworzWnetrza21(orbita), Q = new Float64Array(8), A = kanal?.pas ?? zabudowa.pas, B = zabudowa.pas;
  const pole = {
    kanal, zabudowa, blad: Math.max(kanal?.blad ?? 0, zabudowa.blad), pas: Object.freeze({ bokOd: Math.min(A.bokOd, B.bokOd), bokDo: Math.max(A.bokDo, B.bokDo), zOd: Math.min(A.zOd, B.zOd), zDo: Math.max(A.zDo, B.zDo) }),
    zbierz(Q) { if (wnetrza !== null) { wnetrza.przed(Q); kanal.zbierz(Q); wnetrza.po(Q); } else if (kanal !== null) kanal.zbierz(Q); zabudowa.zbierz(Q); },
    wPoblizu(luk, bok, z) { return (kanal !== null && kanal.wPoblizu(luk, bok, z)) || zabudowa.wPoblizu(luk, bok, z); },
    odstep(luk, bok, z, out) { Q[0] = luk; Q[1] = bok; Q[2] = z; Q[3] = PEWNE_MIASTA; Q[4] = Q[5] = Q[6] = Q[7] = 0; pole.zbierz(Q); if (out) { out.n[0] = Q[4]; out.n[1] = Q[5]; out.n[2] = Q[6]; out.rodzaj = Q[7]; } return Q[3]; },
    odstepy(P, n, D, N = null) { for (let i = 0; i < n; i++) { const p = 3 * i; Q[0] = P[p]; Q[1] = P[p + 1]; Q[2] = P[p + 2]; Q[3] = PEWNE_MIASTA; Q[4] = Q[5] = Q[6] = 0; pole.zbierz(Q); D[i] = Q[3]; if (N !== null) { N[p] = Q[4]; N[p + 1] = Q[5]; N[p + 2] = Q[6]; } } },
    odstepyN(P, n, D, N) { pole.odstepy(P, n, D, N); }
  };
  return pole;
}
