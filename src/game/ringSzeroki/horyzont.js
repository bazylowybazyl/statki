// Jedna strefa dla sterów, pozy startu i kamery, także podczas wymiany danych planety.
// x, y, z w metrach względem środka Ziemi, w osiach sceny. Poza pasem wynik NaN oddaje ster zwykłemu horyzontowi.
import { BOK_KOSMOS, kierunekRingu } from './wymiary.js';
import { bazaLotu, KRES } from '../planeta21/uklad.js';

const ZASIEG = 60000, PRZEJSCIE_WALCA = 18000;

const pozaWalcem = (P, bok, z) => Math.max(Math.abs(z) - P.szerokosc / 2, Math.abs(bok) - ZASIEG);

// Przy zewnętrznym pokładzie pion biegnie od osi, więc nawet na skraju pasa nie ma składowej Z.
// Dalej płynnie wraca promień kuli. Ujemny pion wewnętrznego pokładu obsługuje już sama bazaLotu.
export function bazaLotuPrzyCiele(k, x, y, z, m, t) {
  const P = k.probaRingu;
  let zPionu = z;
  if (kierunekRingu(P) > 0) {
    const poza = pozaWalcem(P, Math.sqrt(x*x + y*y) - P.r, z);
    zPionu *= Math.max(0, Math.min(1, poza / PRZEJSCIE_WALCA));
  }
  return bazaLotu(x, y, z, k.R, m, t, zPionu);
}

export function horyzontRingu(k, x, y, z) {
  const P = k.probaRingu, bok = Math.sqrt(x*x + y*y) - P.r;
  const poklad = kierunekRingu(P);
  const poza = poklad
    ? pozaWalcem(P, bok, z)
    : Math.max(Math.abs(z) - ZASIEG, BOK_KOSMOS - P.szerokosc - bok, bok - BOK_KOSMOS);
  // Płaski 220 km kończy się tylko 6,8 km ponad orbitą 135 km. Tam lot planety musi już działać w pełni.
  const przejscie = poklad ? PRZEJSCIE_WALCA : 6000;
  if (poza >= przejscie) return NaN;
  // 0 = pokład poziomy, −1 = ku osi, +1 = od osi. Za krawędzią wraca lokalny horyzont.
  if (poza <= 0) return poklad;
  const h = Math.sqrt(x*x + y*y + z*z) - k.R;
  const t = Math.max(0, Math.min(1, (KRES - h) / 15000));
  return poklad + (t - poklad) * (poza / przejscie);
}
