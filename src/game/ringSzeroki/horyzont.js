// Jedna strefa dla sterów, pozy startu i kamery, także podczas wymiany danych planety.
// x, y, z w metrach względem środka Ziemi, w osiach sceny. Poza pasem wynik NaN oddaje ster zwykłemu horyzontowi.
import { BOK_KOSMOS } from './wymiary.js';
import { KRES } from '../planeta21/uklad.js';

const ZASIEG = 60000;

export function horyzontRingu(k, x, y, z) {
  const P = k.probaRingu, bok = Math.sqrt(x*x + y*y) - P.r;
  const doZiemi = P.ksztalt === 'ziemia';
  const poza = doZiemi
    ? Math.max(Math.abs(z) - P.szerokosc / 2, Math.abs(bok) - ZASIEG)
    : Math.max(Math.abs(z) - ZASIEG, BOK_KOSMOS - P.szerokosc - bok, bok - BOK_KOSMOS);
  // Płaski 220 km kończy się tylko 6,8 km ponad orbitą 135 km. Tam lot planety musi już działać w pełni.
  const przejscie = doZiemi ? 18000 : 6000;
  if (poza >= przejscie) return NaN;
  // 0 = pokład poziomy, −1 = pion ku osi Ziemi. Po minięciu krawędzi przejście przez oś Z do lokalnego pionu.
  const poklad = doZiemi ? -1 : 0;
  if (poza <= 0) return poklad;
  const h = Math.sqrt(x*x + y*y + z*z) - k.R;
  const t = Math.max(0, Math.min(1, (KRES - h) / 15000));
  return poklad + (t - poklad) * (poza / przejscie);
}
