// ============================================================
// CIAŁO ZA SŁOŃCEM: ZNACZNIK PUSTKI BEZ BUFORA GŁĘBI (nowa gra; reguła `slonce-gry`, „SMUGI”).
//
// Planeta po drugiej stronie Słońca nie zasłania poświaty, bo poświata leży przed nią. Rozstrzygał to kwadrat w płaszczyźnie środka
// Słońca (`materialTlaZaSloncem`) testem głębi. Krok bufora głębi to odległość² / (bliska płaszczyzna · 2²⁴): przy orbitach ×600 Słońce
// widać znad Ziemi z 634 tys. km, więc krok ma ok. 240 tys. km, a Merkury krąży 203 tys. km od Słońca. Test wypadał przypadkowo i na nocnej
// stronie planety zostawały rzędy czarnych kresek. Dlatego materiał ciała sam liczy, po której stronie płaszczyzny leży piksel, i pisze
// w alfę znacznik pustki albo zwykłą jedynkę. Kwadrat zostaje dla reszty (ringi, skały), odsunięty tak, żeby nie ruszał ciał przed Słońcem.
//
// Wartość w = 0 (dema, dawne Słońce, Słońce wyłączone) — alfa 1, jak dawniej.
// ============================================================
import { Vector4 } from 'three/webgpu';
import { Fn, cameraWorldMatrix, dot, float, positionView, renderGroup, select, uniform, vec4 } from 'three/tsl';
import { ZNACZNIK_PUSTKI } from './slonceWybory.js';

/** xyz — środek Słońca względem oka [j., osie świata], w — 1: klatka z nowym Słońcem. Ustawia `SlonceNowe.update`. */
export const SLONCE_OD_OKA = uniform(new Vector4(0, 0, 0, 0)).setGroup(renderGroup);

/** Czy punkt `p` leży za płaszczyzną środka Słońca prostopadłą do linii oko → środek. Oba wektory względem oka. Lustro shadera. */
export const zaSloncemCpu = (p, s) => p[0] * s[0] + p[1] * s[1] + p[2] * s[2] > s[0] * s[0] + s[1] * s[1] + s[2] * s[2];

/** float: alfa nieprzezroczystego ciała niebieskiego. Tylko fragmenty siatek. */
export const alfaCiala = () => Fn(() => {
  const p = cameraWorldMatrix.mul(vec4(positionView, 0.0)).xyz, S = SLONCE_OD_OKA;
  return select(S.w.greaterThan(0.5).and(dot(p, S.xyz).greaterThan(dot(S.xyz, S.xyz))), float(ZNACZNIK_PUSTKI), float(1.0));
})();
