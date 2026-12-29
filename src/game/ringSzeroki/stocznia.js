// STOCZNIA WOJSKOWA TERRA NOVY: miejsce i miary (czyste, metry). Stoi na pokładzie górnej krawędzi ringu, za kanałem portu, naprzeciw wylotu alei miasta wojskowego.
// Osie stoczni: x wzdłuż obwodu od `s` (dodatnie z ruchem w kanale, ku portowi R01), b od osi kanału ku kosmosowi, z w górę, poziom gry to 0. Te same miary ma projekt
// (`scripts/blender/stocznia_wojskowa/miary.py`). Stąd czytają układ pokładu (`lewa21.js`: w tych przęsłach nie ma zwykłych doków), pole ścian, dok gracza i miejsce startu.
import { S_WOJSKA } from './doki.js';

export const STOCZNIA_W = Object.freeze({
  /** Początek osi x [m drogi od R01]. Droga z bramy stoczni biegnie prosto (x + b = 9700) przez kanał w wylot alei, a brama G obok zostaje wolna. */
  s: S_WOJSKA - 4300,
  /** Odcinek pokładu, który zajmuje: od końca zwykłych doków do bramy G. */
  od: -13000, do: 9600,
  /** Otwór w pokładzie na basen i jego dno. Boki leżą na kolumnach siatki pokładu (`src/3d/lewa21/wiersze.js`). */
  basen: Object.freeze({ od: -7620, do: 6300, b0: 4440, b1: 10600, dno: -1500 }),
  /** Pirs patrolowy: płaszczyzna wylotów, środek stanowiska, gniazda co `co` w stronę kanału. Pierwsze jest gracza. */
  pirs: Object.freeze({ wylot: -6000, postoj: -6175, b: 6200, co: 460, ile: 5, szer: 300, dno: -95 }),
  /** Brama do kanału: środek i kierunek lotu przez nią [°] od osi x ku kosmosowi. */
  brama: Object.freeze({ x: 5800, b: 3900, kat: -45, szer: 860, wys: 560 })
});
/** Czy przęsło ze środkiem w `s` [m] należy do stoczni. `o` — orbita; stocznia stoi tylko przy ringu z lądem. */
export function przesloStoczni(o, s) {
  if (!o.ladRingu) return false; const d = s - STOCZNIA_W.s, x = d - o.obwod * Math.round(d / o.obwod); return x > STOCZNIA_W.od && x < STOCZNIA_W.do;
}
/** Punkt stoczni (x, b) → [droga od R01, bok]. */
export const naRinguStoczni = (x, b) => [STOCZNIA_W.s + x, b];

/**
 * Reda: gdzie zaczyna okręt za duży na gniazdo. Wisi nad pokładem za pirsem, dziobem wzdłuż złotej linii, z basenem przed sobą. Najwięksi (Olimp, Augusta) stoją wyżej, nad szponami pochylni.
 * `dl` — długość okrętu [m] → [x, b, z].
 */
export const redaStoczni = (dl) => (dl < 2600 ? [-9400, 6200, 900] : [-10200, 6200, 2350]);
