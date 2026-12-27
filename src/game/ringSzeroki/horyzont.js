// Układ lotu wokół obręczy. Ten sam pion prowadzi kadłub, stery i kamerę.
// Współrzędne w metrach od środka Ziemi, w osiach sceny.
import { DOL, GORA, LICO, PLECY } from './wymiary.js';
import { bazaLotu } from '../planeta21/uklad.js';

const SRODEK = (LICO + PLECY) / 2;
const ZASIEG = 38000; // od strony Ziemi kończymy jeszcze ponad KRES
const doJednego = t => Math.max(0, Math.min(1, t));

/** Obrót od +Z w ćwiartkach obrotu. Pod dolną krawędzią −2 i +2 to ten sam pion.
 * W porcie pozostaje poziom doków. Poza obręczą NaN oddaje ster zwykłemu horyzontowi. */
export function horyzontRingu(k, x, y, z) {
  const bok = Math.sqrt(x*x + y*y) - k.ladRingu.r;
  if (Math.abs(bok) >= ZASIEG || z > 12000 || z < DOL - ZASIEG) return NaN;
  if (z >= GORA) return 0;
  const a = bok - SRODEK, znak = a < 0 ? -1 : 1;
  if (z < DOL + 2000) {
    // Mijając spód, obracamy się wokół osi stycznej, przez −Z, w obie strony.
    return znak * (1 + Math.atan2(DOL + 2000 - z, Math.abs(a)) * (2 / Math.PI));
  }
  return znak * doJednego((GORA - z) / 14000);
}

// Krótszy łuk również przy przekraczaniu szwu na spodzie. Wspólny dla fizyki i interpolacji obrazu.
export function roznicaPionu(a, b) {
  const d = b - a;
  return d < -2 ? d + 4 : d > 2 ? d - 4 : d;
}

export function zawinPion(t) {
  return t < -2 ? t + 4 : t > 2 ? t - 4 : t;
}

// Na plecach pion biegnie od osi, więc nawet na dole nie ma składowej Z.
// Na odlocie płynnie wraca promień kuli. Wysokość zawsze mierzymy względem planety.
export function bazaLotuPrzyCiele(k, x, y, z, m, t) {
  let zPionu = z;
  if (k.ladRingu && t > 0) {
    const bok = Math.sqrt(x*x + y*y) - k.ladRingu.r;
    const poza = Math.max(Math.abs(bok) - ZASIEG, DOL - ZASIEG - z, z - 12000);
    zPionu *= doJednego(poza / 2000);
  }
  return bazaLotu(x, y, z, k.R, m, t, zPionu);
}
