// BARWY KORON DRZEW LIŚCIASTYCH („różnokolorowe”, prośba użytkownika 2026-12-12) — wspólne dla drzew z kartek
// (`dema/budynki-miasta/drzewaLiscie3D.js`) i barwy koron z daleka na gruncie (`gruntMiasta3D.js`, opcja `barwyKoron`):
// ta sama paleta i ten sam wybór z miejsca, więc las przy oddaleniu (korony na gruncie) i na skraju okna drzew ma te same
// plamy barw. Czysty TSL, bez stanu gry.
import * as THREE from 'three/webgpu';
import { Fn, dot, float, floor, fract, int, mix, step, uniformArray, vec2 } from 'three/tsl';

/**
 * Paleta: barwa docelowa liści (liniowo — średnia korony z teksturą) i udział. Kolejność ma znaczenie: sąsiednie wpisy są
 * podobne (zieleń ciemna → … → oliwka → złota → pomarańczowa → ruda → purpurowa), a sąsiednie drzewa dostają bliskie
 * miejsca palety — las w plamach barw, bez „konfetti”. Wpis „zieleń” = wygląd sprzed palety.
 */
export const PALETA_KORON = Object.freeze([
  Object.freeze({ nazwa: 'zieleń ciemna', barwa: Object.freeze([0.062, 0.14, 0.042]), udzial: 0.15 }),
  Object.freeze({ nazwa: 'zieleń', barwa: Object.freeze([0.113, 0.202, 0.06]), udzial: 0.17 }),
  Object.freeze({ nazwa: 'zieleń jasna', barwa: Object.freeze([0.16, 0.25, 0.05]), udzial: 0.14 }),
  Object.freeze({ nazwa: 'oliwka', barwa: Object.freeze([0.15, 0.17, 0.045]), udzial: 0.1 }),
  Object.freeze({ nazwa: 'złota', barwa: Object.freeze([0.34, 0.26, 0.03]), udzial: 0.13 }),
  Object.freeze({ nazwa: 'pomarańczowa', barwa: Object.freeze([0.38, 0.15, 0.025]), udzial: 0.12 }),
  Object.freeze({ nazwa: 'ruda', barwa: Object.freeze([0.3, 0.07, 0.03]), udzial: 0.11 }),
  Object.freeze({ nazwa: 'purpurowa', barwa: Object.freeze([0.13, 0.04, 0.05]), udzial: 0.08 })
]);
/** Barwa „zieleń” palety — odniesienie mnożników (barwa wpisu / zieleń). */
export const ZIELEN_KORON = PALETA_KORON[1].barwa;
/** Plamy barw: skale szumu [m] (duża, drobna), mnożnik szumu i domieszka ziarna egzemplarza. */
export const PLAMY_KORON = Object.freeze({ duza: 70, drobna: 20, k: 2.0, egzemplarz: 0.2 });

/** Uniform palety (w = udział narastająco, znormalizowany) — jeden węzeł na materiał albo wspólny. */
export function uniformPaletyKoron() {
  let suma = 0;
  const pal = PALETA_KORON.map((p) => { suma += p.udzial; return new THREE.Vector4(p.barwa[0], p.barwa[1], p.barwa[2], suma); });
  for (const v of pal) v.w /= suma;
  return uniformArray(pal, 'vec4').setName('barwyKoron');
}

const hasz2 = (p) => { const q = fract(p.mul(vec2(0.1031, 0.103))); const r = q.add(dot(q, q.yx.add(33.33))); return fract(r.x.add(r.y).mul(r.x)); };
/** Szum wartości 2D (0…1) — wołany w `Fn`. */
function szum2(p) {
  const i = floor(p).toVar(), f = fract(p).toVar();
  const u = f.mul(f).mul(f.mul(-2.0).add(3.0)).toVar();
  return mix(mix(hasz2(i), hasz2(i.add(vec2(1, 0))), u.x), mix(hasz2(i.add(vec2(0, 1))), hasz2(i.add(vec2(1, 1))), u.x), u.y);
}

/**
 * Barwa korony w miejscu (x, y) [m] dla ziarna egzemplarza 0…1 (grunt — 0,5): vec3 z palety. Węzły nowe przy każdym
 * wołaniu (bez wspólnych węzłów etapów — pułapki 36 / 39).
 */
export function barwaKoron(uPaleta, x, y, ziarno) {
  return Fn(() => {
    const P = PLAMY_KORON;
    const p = vec2(x, y).toVar();
    const n = szum2(p.div(P.duza)).mul(0.72).add(szum2(p.div(P.drobna)).mul(0.28)).toVar();
    const u = fract(n.mul(P.k).add(float(ziarno).mul(P.egzemplarz))).toVar();
    const k = float(0.0).toVar();
    for (let i = 0; i < PALETA_KORON.length - 1; i++) k.addAssign(step(uPaleta.element(i).w, u));
    return uPaleta.element(int(k)).xyz;
  })();
}
