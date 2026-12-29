// ŚWIATŁO MIASTA NA PROCESORZE: wzorzec dla testów i podglądu bez karty. Te same wzory co kernele `dema/budowa-miasta/swiatloMiasta.js`,
// ale marsz idzie prosto po oczkach 2 m, bez pięter.
import { PRZED_ZRODLEM, SIATKA } from './swiatloMiasta.js';

/** Sonda schowana w bryle staje tyle metrów nad jej dachem. */
export const NAD_DACHEM = 0.6;
/** Pierwsza przeszkoda na drodze `d` (jednostkowy) od `P`, nie dalej niż `dal`: odległość [m] albo Infinity. */
export function przeszkoda(S, P, d, dal) {
  const o = SIATKA.OCZKO, X0 = SIATKA.X0; let t = 0;
  for (let n = 0; n < 4096 && t < dal; n++) {
    const e = t + 1e-4, x = P[0] + d[0] * e, y = P[1] + d[1] * e;
    const i = Math.floor((x - X0) / o), j = Math.floor((y - X0) / o);
    const tx = d[0] ? (X0 + (i + (d[0] > 0 ? 1 : 0)) * o - P[0]) / d[0] : Infinity, ty = d[1] ? (X0 + (j + (d[1] > 0 ? 1 : 0)) * o - P[1]) / d[1] : Infinity;
    const te = Math.min(Math.max(Math.min(tx, ty), t + 1e-4), dal), zn = Math.min(P[2] + d[2] * t, P[2] + d[2] * te);
    const h = S.wysokosc(x, y);
    if (h > 0 && zn < h) return t;
    if (zn < 0) return -P[2] / d[2];
    t = te;
    if (d[2] > 0 && P[2] + d[2] * t > 700) break;
  }
  return Infinity;
}
/** Okno zasięgu: źródło gaśnie do zera na końcu, więc na brzegu bloku nie ma skoku. */
export const okno = (d, R) => { const q = (d / R) ** 4; return q >= 1 ? 0 : (1 - q) ** 2; };
/** Światło źródeł w punkcie: { c: [r, g, b], m: [[x, y, z] × rgb] } — średnia po kuli i wektor, jak w teksturach karty. */
export function swiatloZrodel(S, P, zrodla) {
  const c = [0, 0, 0], m = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let o = 0; o < zrodla.length; o += 12) {
    const dx = zrodla[o] - P[0], dy = zrodla[o + 1] - P[1], dz = zrodla[o + 2] - P[2], d2 = dx * dx + dy * dy + dz * dz, d = Math.sqrt(d2), R = zrodla[o + 7];
    if (d >= R || d < 1e-3) continue;
    const l = [dx / d, dy / d, dz / d], cosZ = -(l[0] * zrodla[o + 4] + l[1] * zrodla[o + 5] + l[2] * zrodla[o + 6]);
    if (cosZ <= 0) continue;
    if (d > PRZED_ZRODLEM && przeszkoda(S, P, l, d - PRZED_ZRODLEM) < Infinity) continue;
    const e = cosZ / (d2 + zrodla[o + 3]) * okno(d, R) / 4;
    for (let k = 0; k < 3; k++) { const v = e * zrodla[o + 8 + k]; c[k] += v; for (let q = 0; q < 3; q++) m[k][q] += v * l[q]; }
  }
  return { c, m };
}
/** Natężenie / π na powierzchni o normalnej `n` (odtworzenie z średniej i wektora). */
export function natezenie({ c, m }, n) {
  return c.map((v, k) => {
    if (v < 1e-7) return 0;
    const dl = Math.sqrt(m[k][0] ** 2 + m[k][1] ** 2 + m[k][2] ** 2), r = Math.min(1, dl / v), q = dl > 1e-9 ? 0.5 + 0.5 * (m[k][0] * n[0] + m[k][1] * n[1] + m[k][2] * n[2]) / dl : 0.5;
    const a = (1 - r) / (1 + r), p = 1 + 2 * r;
    return v * (a + (1 - a) * (p + 1) * q ** p);
  });
}
/**
 * Punkt w bryle: najpierw wolne oczko obok, potem nad dach, gdy dach jest niżej niż następna warstwa sond (`wyzej`), potem dalsze
 * oczka (do `maks`), a na końcu i tak nad dach. Sonda zakopana i pusta robiła czarne plamy na szerokich niskich dachach.
 */
export function wolnyPunkt(S, x, y, h, maks = 4, wyzej = 0) {
  const dach = S.wysokosc(x, y);
  if (dach <= h) return [x, y, h];
  for (let r = 1; r <= maks; r++) { if (r === 2 && dach < wyzej) break; for (const [a, b] of KIERUNKI) if (S.wysokosc(x + a * r * 2, y + b * r * 2) <= h) return [x + a * r * 2, y + b * r * 2, h]; }
  return [x, y, dach + NAD_DACHEM];
}
export const KIERUNKI = Object.freeze([[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]]);
