// WZORY LEWEJ STRONY RINGU: pasy i spoiny uśrednione po szerokości piksela, wspólne dla pokładu (`poklad.js`) i brył, które na nim stoją (`material.js`).
// Podział płyt liczy się z drogi i boku, więc spoiny kei, parkingów i pokładu biegną w jednej linii.
import { clamp, float, floor, fract, max, min } from 'three/tsl';

/** Podział rysunku [m]: przęsło Ziemi; na Planecie 21 jest o 3 cm krótsze. */
export const KROK_WZORU = 1891.99;
/** Płyty pokładu: duża 118 × 100 m i jej czwarta część w obie strony. */
export const PLYTY = Object.freeze({ dl: KROK_WZORU / 16, szer: 100, dlMala: KROK_WZORU / 64, szerMala: 25 });
/** Gładki próg; działa też z odwróconymi krawędziami. */
export const prog = (a, b, x) => { const t = clamp(float(x).sub(a).div(float(b).sub(a)), 0, 1); return t.mul(t).mul(float(3).sub(t.mul(2))); };
/** Jaką część piksela o szerokości `px` zajmuje pas a…b. */
export const tasma = (x, a, b, px) => clamp(min(x.sub(a), float(b).sub(x)).div(px).add(.5), 0, 1).mul(min(float(b).sub(a).div(px), 1));
/** Pas o szerokości `w` co `okres`, uśredniony po pikselu: z daleka jego udział zamiast migotania. */
export const co = (x, okres, w, px) => { const s = max(px, okres * .002).div(okres), a = x.div(okres), d = w / okres, calka = (q) => floor(q).mul(d).add(clamp(fract(q), 0, d)); return clamp(calka(a.add(s.mul(.5))).sub(calka(a.sub(s.mul(.5)))).div(s), 0, 1); };
