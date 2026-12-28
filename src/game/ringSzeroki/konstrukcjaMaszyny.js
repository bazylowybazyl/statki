// CO TRZYMA RING (czyste): maszynownia za filarami dolnej ściany. Przez wszystkie arkady biegnie rura wirnika, w której pędzi masa szybsza niż orbita, a magnesy
// w obręczach przenoszą na nią ciężar ringu. Między nimi żyroskopy w widełkach, naciągi z siłownikami albo reaktory. Projekt: `scripts/blender/ring_tn/maszyneria.py`.
// Układ jak w `konstrukcjaSiatki.js`: x od osi kolumny [km], y = bok (ku Ziemi ujemny, tam jest dół), z. Moduły bliskie mają szczegółowości 0 i 1, dalej rysuje się
// jedna bryła na odmianę arkady (`maszynyDal`), a `drobnica` (barierki, drabiny, wózki) tylko tuż przy oku.
import { Bufor, PI, dodaj, dot, gesta, il, norm, rowno, szereg, zaokr } from './konstrukcjaBufor.js';
import { T, wyb } from './konstrukcjaTworzywa.js';

const { PORC, PORC_C, GRAFIT, ZLOTO, RURA, CHLODNICA, GALERIA, CIEPLA, TECH, MIEDZ, WIRNIK, METAL, DROBNA, ROBOCZA, STRUMIEN, IMPULS } = T;
/** Komora: ściana tylna, dno (ku Ziemi) i strop [km]; oś (bok, z) i promień rury wirnika. */
export const TYL = -147, SPOD = -5.6, WIERZCH = 1.9, OS_WIRNIKA = Object.freeze([-2.15, -148.75]), RW = .66;
/** Filarów na przęsło: światło między sąsiednimi ma środek w całkowitej wielokrotności tego odstępu. */
export const FILAROW = 7;
/** Odmiany arkad od klamry do klamry: A cewki i zasilanie, B żyroskopy, C naciągi, D reaktory. Sąsiednie się różnią. K — przy klamrze, z generatorem tarczy (`konstrukcjaGenerator.js`). */
export const ODMIANY_ARKAD = 'KCADBACBDACBDCBACDBK';
export const odmianaArkady = (k) => ODMIANY_ARKAD[k];
/** Oś żyroskopu i jego środek (bok, z). */
export const ZYROSKOP = Object.freeze({ b: -2.35, z: -150.62, os: norm([Math.sin(34 * PI / 180), Math.sin(-12 * PI / 180), 1]), obrot: .09 });

const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], [OB, OZ] = OS_WIRNIKA, raz = (v, k) => [v[0] * k, v[1] * k, v[2] * k], sr = (a, b, t) => [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * t);
const prost = (T_, ku) => { const k = dot(ku, T_); return norm([0, 1, 2].map((i) => ku[i] - T_[i] * k)); };
/** Belka skrzynkowa ze ściętymi narożami; `ku` — kierunek szerokości. */
export function belka(B, a, b, w, g, mat, ku = X, w1 = w, g1 = g, prosta = false) {
  const T_ = norm(dodaj(b, a, -1)), U = prost(T_, ku), V = il(T_, U), f = .16, S = (p, q) => (prosta ? [[-p / 2, -q / 2], [p / 2, -q / 2], [p / 2, q / 2], [-p / 2, q / 2]] : [[-p / 2, -q * (.5 - f)], [-p * (.5 - f), -q / 2], [p * (.5 - f), -q / 2], [p / 2, -q * (.5 - f)], [p / 2, q * (.5 - f)], [p * (.5 - f), q / 2], [-p * (.5 - f), q / 2], [-p / 2, q * (.5 - f)]]);
  B.ksztalt([a, b], [U, U], [V, V], [S(w, g), S(w1, g1)], mat, [mat, mat]);
}
/** Walec między punktami. Długi ma wierzchołki także po drodze: światło lamp jest wypieczone w wierzchołkach, a same końce tkwią zwykle w innej bryle. */
export function walec(B, a, b, r, mat, m, kol = 0) {
  const v = dodaj(b, a, -1), d = Math.hypot(...v), n = Math.ceil(d / .8), sr = Array.from({ length: Math.max(0, n - 1) }, (_, i) => [r, d * (i + 1) / n]);
  B.toczenie(a, v, kol ? [[0, 0], [r + kol, 0], [r + kol, .07], [r, .07], ...sr, [r, d - .07], [r + kol, d - .07], [r + kol, d], [0, d]] : [[0, 0], [r, 0], ...sr, [r, d], [0, d]], kol ? [ZLOTO, ZLOTO, ZLOTO, ...sr.map(() => mat), mat, ZLOTO, ZLOTO, ZLOTO] : mat, m);
}
/** Prosty odcinek rury z punktami co ok. `co` km. */
const odcinek = (B, a, b, r, mat, m, co = 1.6, gora = Y) => B.rura(szereg(0, 1, Math.max(2, Math.ceil(Math.hypot(...dodaj(b, a, -1)) / co) + 1)).map((t) => sr(a, b, t)), r, mat, m, gora);
export const przewod = (B, P, r, mat, m, n) => B.rura(rowno(gesta(P, false, 10), n), r, mat, m);
export const lampka = (B, p, dl = .012, pol = .011, os = X, wbok = Y) => B.linia([dodaj(p, os, -dl), dodaj(p, os, dl)], [wbok, wbok], pol, DROBNA);

// ── Wspólne wyposażenie arkady ──
export function komora(krok, det) {
  const B = new Bufor(), m = wyb(det, 30, 16), kol = wyb(det, 20, 10), kr = krok / kol, P = [], M = [];
  for (let i = 0; i < kol; i++) { const x = i * kr; P.push([RW, x], [RW, x + kr - .3], [RW + .09, x + kr - .27], [RW + .09, x + kr - .17], [RW, x + kr - .14]); M.push(WIRNIK, ZLOTO, ZLOTO, ZLOTO, WIRNIK); } P.push([RW, krok]); B.toczenie([0, OB, OZ], X, P, M, m);
  for (const a of [-.62, .62]) { const b = OB + Math.sin(a) * (RW + .012), z = OZ - Math.cos(a) * (RW + .012); B.linia(szereg(0, krok, 15).map((x) => [x, b, z]), szereg(0, krok, 15).map(() => [0, Math.cos(a), Math.sin(a)]), .012, STRUMIEN); }
  const n = 14, kw = krok / n, dr = [[-150.45, WIERZCH - .18], ...zaokr([[-150.45, WIERZCH - .18], [TYL - .22, WIERZCH - .18], [TYL - .22, SPOD + .18], [-150.45, SPOD + .18]], .55, wyb(det, 3, 1)).filter((q) => q.bok === 1 || q.bok === 2).map((q) => q.p), [-150.45, SPOD + .18]], S = det ? [[-.17, -.2], [.17, -.2], [.17, .22], [-.17, .22]] : [[-.17, -.2], [.17, -.2], [.17, -.12], [.06, -.1], [.06, .12], [.17, .14], [.17, .22], [-.17, .22], [-.17, .14], [-.06, .12], [-.06, -.1], [-.17, -.12]];
  for (let i = 0; i < n; i++) {
    const x = (i + .5) * kw, C = dr.map(([z, b]) => [x, b, z]), St = C.map((_, j) => norm(dodaj(C[Math.min(C.length - 1, j + 1)], C[Math.max(0, j - 1)], -1))); B.ksztalt(C, C.map(() => X), St.map((t) => norm(il(t, X))), S, GRAFIT);
    for (const q of [.2, .35, .5, .65, .8]) for (const [b, z] of [[WIERZCH - .42, -150.2], [SPOD + .4, -150.05]]) lampka(B, [x + kw * q, b, z], .03, .02);
    if (i & 1) for (const b of [WIERZCH - .1, SPOD + .1]) B.linia([[x - kw * .36, b, -149], [x + kw * .36, b, -149]], [Z, Z], .07, ROBOCZA);      // światła w głębi, za maszynami
    if (!det) for (const [q, r, mt] of [[.26, .1, RURA], [.4, .06, MIEDZ], [.52, .13, RURA], [.7, .06, MIEDZ]]) { const xx = x + kw * q; if (xx < krok) B.rura([[xx, SPOD + .1, TYL - .16], [xx, -2.4, TYL - .16], [xx, WIERZCH - .1, TYL - .16]], r, mt, 6, X); }
  }
  for (const [b, z, r] of [[-4.75, -147.42, .2], [.95, -147.42, .2], [-4.25, -147.36, .11]]) odcinek(B, [0, b, z], [krok, b, z], r, RURA, wyb(det, 10, 5), 2.1); for (const z of [-149.55, -149.95]) for (let i = 0; i < 7; i++) B.pudlo([i * krok / 7, 1.38, z - .055], [(i + 1) * krok / 7 - .04, 1.7, z + .055], MIEDZ);
  if (!det) for (let i = 0; i < 14; i++) B.toczenie([(i + .5) * krok / 14, 1.7, -149.75], Y, [[.2, 0], [.12, .05], [.17, .09], [.11, .13], [.16, .18]], PORC, 8);
  // pomosty z rzędami drobnych świateł i szyny suwnic
  for (const [b, z] of [[-4.55, -149.95], [.62, -150.15]]) { for (let i = 0; i < 14; i++) B.pudlo([i * krok / 14, b + .06, z - .12], [(i + 1) * krok / 14 - .02, b + .09, z + .12], GRAFIT); const co = wyb(det, 84, 42); for (let i = 0; i < co; i++) lampka(B, [(i + .5) * krok / co, b + .115, z - .125]); }
  for (const b of [SPOD + .28, WIERZCH - .25]) for (let i = 0; i < 7; i++) B.pudlo([i * krok / 7, b - .08, -150.48], [(i + 1) * krok / 7 - .02, b + .08, -150.36], ZLOTO); return B;
}
/** Barierki, kratownice pomostów, drabiny i wózki serwisowe: mówią, jak wielka jest reszta. */
export function drobnica(krok) {
  const B = new Bufor();
  for (const [b, z] of [[-4.55, -149.95], [.62, -150.15]]) {
    const n = 100, k = krok / n; for (const y of [-.075, .075]) for (const q of [-.075, .075]) belka(B, [0, b + y, z + q], [krok, b + y, z + q], .022, .022, METAL, Y, .022, .022, true);
    for (let i = 0; i < n; i++) { const s = i & 1 ? 1 : -1, a = i * k, c = a + k; belka(B, [a, b - .075 * s, z - .075], [c, b + .075 * s, z - .075], .014, .014, METAL, Z, .014, .014, true); belka(B, [a, b - .075, z - .075 * s], [c, b - .075, z + .075 * s], .014, .014, METAL, Y, .014, .014, true); }
    for (let i = 0; i < 146; i++) { const x = (i + .5) * krok / 146; belka(B, [x, b + .09, z - .115], [x, b + .15, z - .115], .007, .007, ZLOTO, X, .007, .007, true); } for (const h of [.12, .15]) belka(B, [0, b + h, z - .115], [krok, b + h, z - .115], .007, .007, ZLOTO, Y, .007, .007, true);
  }
  for (let i = 0; i < FILAROW; i++) {
    const x = (i + .5) * krok / FILAROW + .34, z = -150.36; for (const q of [-.03, .03]) belka(B, [x + q, SPOD + .3, z], [x + q, WIERZCH - .3, z], .010, .010, METAL, X, .010, .010, true);
    for (let k = 0; k < 90; k++) { const y = SPOD + .35 + k * .076; belka(B, [x - .03, y, z], [x + .03, y, z], .008, .008, METAL, Y, .008, .008, true); } for (let k = 0; k < 9; k++) lampka(B, [x + .06, SPOD + .7 + k * .78, z - .01], .009, .009);
  }
  for (const [x, b, z] of [[3.1, -4.44, -149.95], [9.6, .73, -150.15], [17.9, -4.44, -149.95], [24.4, .73, -150.15], [13.2, 1.72, -149.75]]) { B.pudlo([x - .13, b, z - .045], [x + .13, b + .035, z + .045], GRAFIT); B.pudlo([x - .11, b + .035, z - .04], [x + .02, b + .1, z + .04], ZLOTO); B.pudlo([x + .03, b + .035, z - .035], [x + .115, b + .085, z + .035], PORC); for (const q of [-.135, .135]) lampka(B, [x + q, b + .05, z - .05], .008, .010); }
  return B;
}
/** Magnes na rurze: miedziane uzwojenie w stalowych jarzmach, cztery nogi do ścian komory. x = 0 w jego środku. */
export function obrecz(det, { r0 = .84, R = 1.3, w = .62, jarzma = 10, nogi = true } = {}) {
  const B = new Bufor(), m = wyb(det, 30, 16), h = w / 2, C = [0, OB, OZ], zw = wyb(det, 5, 1), P = [[r0, -h], [R - .08, -h]], M = [METAL]; for (let k = 0; k < zw; k++) for (const q of [.12, .88]) { P.push([R - .08 + (k & 1 ? .05 : 0), -h + w * (k + q) / zw]); M.push(MIEDZ); } P.push([R - .08, h], [r0, h], [r0, -h]); M.push(MIEDZ, METAL, GRAFIT); B.toczenie(C, X, P, M, m);
  const kat = szereg(0, 2 * PI, m + 1), pier = kat.map((a) => [0, OB + Math.sin(a) * (r0 - .012), OZ - Math.cos(a) * (r0 - .012)]); B.linia(pier, kat.map(() => X), .05, IMPULS);
  for (let j = 0; j < jarzma; j++) { const a = 2 * PI * (j + .5) / jarzma, d = [0, Math.sin(a), -Math.cos(a)]; belka(B, dodaj(C, d, r0 - .05), dodaj(C, d, R + .1), w + .2, .26, METAL, X, w + .2, .26, !!det); if (!det) for (const zn of [-1, 1]) for (const q of [.35, .75]) { const p = dodaj(dodaj(C, d, r0 + (R - r0) * q), X, zn * (h + .1)); walec(B, p, dodaj(p, X, zn * .035), .045, ZLOTO, 6); } }
  if (!nogi) return B;
  for (const [ab, az] of [[SPOD + .1, TYL - .1], [WIERZCH - .1, TYL - .1], [SPOD + .1, -150.25], [WIERZCH - .1, -150.25]]) {
    const d = norm([0, ab - OB, az - OZ]), a = dodaj(C, d, R - .02), b = [0, ab, az]; for (const zn of [-1, 1]) belka(B, dodaj(a, X, zn * .2), dodaj(b, X, zn * .42), .13, .34, METAL, X, .16, .56, !!det); if (det) continue;
    belka(B, dodaj(sr(a, b, .5), X, -.34), dodaj(sr(a, b, .5), X, .34), .12, .16, GRAFIT, d, .12, .16, true); walec(B, dodaj(a, X, -.36), dodaj(a, X, .36), .1, ZLOTO, 10); B.pudlo(dodaj(b, [.66, .1, .34], -1), dodaj(b, [.66, .1, .34]), GRAFIT);
  }
  if (!det) [-.18, 0, .18].forEach((q, k) => { const p = [q, OB + .92, OZ - .92]; przewod(B, [p, dodaj(p, [.05, .45, -.42]), [q * 1.8 + .4, 1.25, -150.02], [q * 1.8 + .9, 1.42, -149.75]], .062, k === 1 ? MIEDZ : GRAFIT, 6, 9); }); return B;
}

// ── Odmiany ──
/** Obracająca się część żyroskopu wokół osi z, środek w zerze. */
export function zyroskop(det) {
  const B = new Bufor(), m = wyb(det, 40, 20), O = [0, 0, 0], K = (a) => [Math.cos(a), Math.sin(a), 0];
  B.toczenie(O, Z, [[1.02, -.2], [1.1, -.3], [1.34, -.3], [1.42, -.2], [1.42, .2], [1.34, .3], [1.1, .3], [1.02, .2], [1.02, -.2]], [METAL, METAL, METAL, MIEDZ, METAL, METAL, METAL, GRAFIT], m);
  for (let k = 0; k < 12; k++) { const a = 2 * PI * (k + .5) / 12, d = K(a); belka(B, raz(d, 1.14), raz(d, 1.46), .17, .66, ZLOTO, il(Z, d), .17, .66, !!det); }
  const rr = [.4, .56, .8, 1.04], gg = [.34, .24, .17, .19], o = 8; for (let k = 0; k < o; k++) { const a0 = 2 * PI * (k - .24) / o, a1 = 2 * PI * (k + .24) / o, A = szereg(a0, a1, wyb(det, 4, 2)); for (const zn of [1, -1]) B.siec(A.map((a) => rr.map((r, i) => [Math.cos(a) * r, Math.sin(a) * r, zn * gg[i]])), METAL, null, zn > 0); for (const [a, zn] of [[a0, 1], [a1, -1]]) B.siec([-1, 1].map((q) => rr.map((r, i) => [Math.cos(a) * r, Math.sin(a) * r, q * gg[i]])), GRAFIT, null, zn > 0); }
  B.toczenie(O, Z, [[0, -.86], [.17, -.86], [.2, -.8], [.2, -.52], [.34, -.48], [.46, -.36], [.46, .36], [.34, .48], [.2, .52], [.2, .8], [.17, .86], [0, .86]], [ZLOTO, ZLOTO, METAL, GRAFIT, METAL, MIEDZ, METAL, GRAFIT, METAL, ZLOTO, ZLOTO], wyb(det, 16, 8)); return B;
}
/** Ramy kardana i widełki żyroskopu. x = 0 w jego osi. */
export function ramaZyroskopu(det) {
  const B = new Bufor(), m = wyb(det, 40, 20), C = [0, ZYROSKOP.b, ZYROSKOP.z], n = ZYROSKOP.os, u = norm(il(n, Y)), v = il(n, u);
  for (const zn of [-1, 1]) { const k = dodaj(C, n, zn * .8); for (const q of [1, -1]) belka(B, k, dodaj(dodaj(C, u, q * 1.6), n, zn * .52), .26, .22, METAL, v, .26, .22, !!det); walec(B, dodaj(k, n, -zn * .1), dodaj(k, n, zn * .14), .27, ZLOTO, wyb(det, 16, 8)); belka(B, dodaj(dodaj(C, u, zn * 1.6), n, -.54), dodaj(dodaj(C, u, zn * 1.6), n, .54), .22, .26, METAL, v, .22, .26, !!det); walec(B, dodaj(C, v, zn * 1.6), dodaj(C, v, zn * 1.92), .15, ZLOTO, wyb(det, 12, 6)); }
  B.toczenie(C, n, [[1.56, -.09], [1.7, -.13], [1.7, .13], [1.56, .09], [1.56, -.09]], [METAL, ZLOTO, METAL, GRAFIT], m); B.toczenie(C, Z, [[1.82, -.13], [1.98, -.13], [1.98, .13], [1.82, .13], [1.82, -.13]], [ZLOTO, PORC_C, GRAFIT, GRAFIT], m);
  for (const [zn, b] of [[1, WIERZCH - .05], [-1, SPOD + .05]]) { const c = dodaj(C, Y, zn * 2.02); walec(B, dodaj(c, Z, -.34), dodaj(c, Z, .34), .21, ZLOTO, wyb(det, 14, 7)); for (const s of [-1, 1]) { belka(B, dodaj(c, X, s * .18), [s * 1.15, b, -150], .3, .34, METAL, Z, .42, .62, !!det); if (!det) B.pudlo([s * 1.15 - .42, Math.min(b, b - zn * .14), -150.35], [s * 1.15 + .42, Math.max(b, b - zn * .14), -149.65], GRAFIT); } }
  for (let k = 0; k < 24; k++) { const a = 2 * PI * k / 24; lampka(B, dodaj(C, [Math.cos(a) * 1.9, Math.sin(a) * 1.9, -.14]), .010, .010); } return B;
}
/** Naciągi od kołyski pośrodku arkady do podstaw obu wież, przy wieżach siłowniki. */
export function naciagi(krok, det) {
  const B = new Bufor(), s0 = krok / 2, m = wyb(det, 16, 8);
  for (const zn of [-1, 1]) {
    for (const [b0, b1, z0, z1] of [[.95, -1.05, -150.25, -149.75], [-.35, -1.55, -149.95, -149.6], [-3.55, -2.75, -149.95, -149.6], [-4.95, -3.25, -150.25, -149.75]]) {
      const A = [s0 + zn * (s0 - 1.25), b0, z0], D = [s0 + zn * 1.75, b1, z1], v = dodaj(D, A, -1), d = Math.hypot(...v), t = norm(v), p = (q) => dodaj(A, t, q); walec(B, p(0), p(.5), .26, GRAFIT, m); walec(B, p(.35), p(3), .3, METAL, m + 4, .06); walec(B, p(1.55), p(1.75), .345, ZLOTO, m + 4); walec(B, p(2.9), p(4.25), .17, ZLOTO, m); walec(B, p(4.1), p(4.65), .28, GRAFIT, m, det ? 0 : .04);
      const U = norm(il(t, Z)), V = il(t, U), r = .058; if (det) odcinek(B, p(4.6), p(d), r * 2.4, METAL, 5, 2.4); else for (let k = 0; k < 7; k++) { const q = k === 6 ? [0, 0, 0] : [0, 1, 2].map((i) => (U[i] * Math.cos(k * PI / 3) + V[i] * Math.sin(k * PI / 3)) * r * 2.02); odcinek(B, dodaj(p(4.6), q), dodaj(p(d), q), r, METAL, 4, 2.4); }
      for (let q = 5.1; q < d - .2; q += wyb(det, 1.9, 3.8)) walec(B, p(q - .1), p(q + .1), r * 3.5, ZLOTO, wyb(det, 10, 6)); if (!det) { const n = norm(il(t, [.2, 0, 1])); przewod(B, [dodaj(p(.6), n, .3), dodaj(p(1), n, .52), dodaj(p(2.2), n, .52), dodaj(p(2.7), n, .3)], .045, MIEDZ, 5, 8); } for (let k = 0; k < 5; k++) lampka(B, dodaj(p(.7 + k * .5), [0, 0, -.33]), .012, .012);
    }
    for (const b of [WIERZCH - .3, SPOD + .3]) belka(B, [s0 + zn * 2, b, -149.9], [s0 + zn * .95, OB + (b > 0 ? 1.35 : -1.35), -149.5], .5, .4, METAL, Z, .5, .4, !!det);
  }
  return B;
}
export function reaktor(det) {
  const B = new Bufor(), C = [0, 0, -150.38], m = wyb(det, 26, 14), P = [[0, -4.75], [.45, -4.7], [.78, -4.4], [.84, -4], [.84, -3.55], [.92, -3.5], [.92, -3.3], [.84, -3.25], [.84, -1.55], [.92, -1.5], [.92, -1.3], [.84, -1.25], [.84, -.25], [.78, .15], [.45, .45], [.22, .52], [.22, 1.3]];
  B.toczenie(C, Y, P, [GRAFIT, METAL, METAL, GRAFIT, ZLOTO, ZLOTO, ZLOTO, METAL, ZLOTO, ZLOTO, ZLOTO, GRAFIT, METAL, METAL, ZLOTO, RURA], m);
  for (let k = 0; k < 12; k++) { if (det && k % 2) continue; const a = 2 * PI * (k + .5) / 12, d = [Math.cos(a), 0, Math.sin(a)], q = (r, y) => dodaj(C, [d[0] * r, y, d[2] * r]); B.rura([q(.5, .4), q(.88, .16), q(.98, -.3), q(.98, -4), q(.86, -4.42), q(.5, -4.66)], k % 3 ? .055 : .09, k % 3 ? MIEDZ : RURA, wyb(det, 6, 4), [d[2], 0, -d[0]]); }
  for (const b of [-2.85, -2.35, -1.95]) { B.toczenie(dodaj(C, [0, b, -.84]), [0, 0, -1], [[.13, -.03], [.13, .06], [.07, .06]], ZLOTO, wyb(det, 12, 6)); B.linia([[-.055, b, -151.285], [.055, b, -151.285]], [Y, Y], .055, CIEPLA); }
  for (const zn of [-1, 1]) { belka(B, dodaj(C, [zn * .75, -4.2, .1]), [zn * 1.35, SPOD + .1, -150], .34, .26, METAL, Z, .34, .26, !!det); przewod(B, [[zn * .1, 1.15, -150.38], [zn * .55, 1.12, -150.2], [zn * .9, 1.12, -149.9]], .17, RURA, wyb(det, 8, 5), wyb(det, 7, 3)); przewod(B, [[zn * .85, -3.4, -150.38], [zn * 1.35, -3.4, -150.3], [zn * 2.1, -3.4, -150.28]], .13, MIEDZ, wyb(det, 8, 5), 4); przewod(B, [[zn * .85, -.8, -150.38], [zn * 1.35, -.72, -150.3], [zn * 2.1, -.65, -150.28]], .13, RURA, wyb(det, 8, 5), 4); }
  for (let k = 0; k < 20; k++) { const a = 2 * PI * k / 20; for (const b of [-3.4, -1.4]) lampka(B, dodaj(C, [Math.cos(a) * .95, b, Math.sin(a) * .95]), .010, .010); } return B;
}
/** Leżący wymiennik ciepła: karbowany pakiet żeber i kolektory. Środek w (0, 0, −150,25), bok nadaje układ. */
export function wymiennik(det) {
  const B = new Bufor(), L = 1.45, n = wyb(det, 22, 8), C = [0, 0, -150.25], P = []; for (let k = 0; k <= n; k++) { const x = -L + 2 * L * k / n; P.push([.36, x], ...(k < n ? [[.46, x + L / n * .5], [.46, x + L / n * 1.1]] : [])); } B.toczenie(C, X, P, CHLODNICA, wyb(det, 14, 8));
  for (const zn of [-1, 1]) B.toczenie(dodaj(C, X, zn * L), raz(X, zn), [[.3, -.02], [.5, 0], [.5, .08], [.42, .1], [.38, .3], [.14, .42], [.14, .55]], [ZLOTO, ZLOTO, ZLOTO, METAL, METAL, RURA], wyb(det, 16, 8)); return B;
}
export function rurociagi(krok, det) { const B = new Bufor(); for (const [b, z, r] of [[1.12, -149.8, .2], [-4.95, -150.15, .16]]) for (let s = 0; s < 14; s++) walec(B, [s * krok / 14, b, z], [(s + 1) * krok / 14, b, z], r, RURA, wyb(det, 12, 6), det ? 0 : .045); return B; }
export function suwnica(det) {
  const B = new Bufor(); for (const q of [-.22, .22]) { belka(B, [q, SPOD + .3, -150.28], [q, WIERZCH - .3, -150.28], .2, .2, ZLOTO, X, .2, .2, true); for (let k = 0; k < 14; k++) lampka(B, [q, SPOD + .6 + k * .48, -150.39], .010, .010); }
  for (const b of [SPOD + .3, WIERZCH - .28]) B.pudlo([-.55, b - .1, -150.46], [.55, b + .1, -150.14], METAL); B.pudlo([-.42, -.62, -150.55], [.42, -.02, -150.12], METAL); B.pudlo([-.3, -.52, -150.62], [.3, -.14, -150.55], ZLOTO); if (!det) for (const q of [-.2, .2]) B.rura([[q, -.62, -150.35], [q, -1.32, -150.35]], .016, METAL, 4); B.pudlo([-.5, -1.6, -150.47], [.5, -1.32, -150.23], MIEDZ); return B;
}
/** Jedyne okna w ścianie: mała sterownia przy podstawie wieży. */
export function sterownia() { const B = new Bufor(); B.pudlo([2.45, -.42, -150.95], [4.35, 1.85, -149.7], PORC_C); B.pudlo([2.4, -.5, -151.02], [4.4, -.42, -149.65], ZLOTO); B.siec([[[2.6, -.32, -150.955], [2.6, .36, -150.955]], [[4.2, -.32, -150.955], [4.2, .36, -150.955]]], GALERIA, (i, j) => [i * 1.6, .62 + j * 1.24], true); return B; }

/** Cała arkada z daleka: ta sama sylwetka w kilkuset trójkątach. */
export function maszynyDal(krok, typ, det, dodatek = null) {
  const B = new Bufor(), m = wyb(det, 0, 0, 10, 6), F = krok / FILAROW; B.toczenie([0, OB, OZ], X, [[RW, 0], [RW, krok]], WIRNIK, m); for (const a of [-.62]) B.linia([[0, OB + Math.sin(a) * .68, OZ - Math.cos(a) * .68], [krok, OB + Math.sin(a) * .68, OZ - Math.cos(a) * .68]], [Y, Y], .012, STRUMIEN);
  const ob = (x) => B.toczenie([x, OB, OZ], X, [[RW, -.31], [1.3, -.31], [1.3, .31], [RW, .31]], [METAL, MIEDZ, METAL], m), ZY = (x) => { B.toczenie([x, ZYROSKOP.b, ZYROSKOP.z], ZYROSKOP.os, [[.5, -.3], [1.7, -.3], [1.7, .3], [.5, .3]], [METAL, ZLOTO, GRAFIT], m); };
  if (typ === 'A') for (let k = 1; k < 7; k++) ob(k * F); if (typ === 'B') { for (const k of [1, 3, 4, 6]) ZY(k * F); for (const k of [2, 5]) ob(k * F); } if (typ === 'C') { for (const k of [1, 2, 3.3, 3.7, 5, 6]) ob(k * F); for (const zn of [-1, 1]) for (const [b0, b1] of [[.95, -1.05], [-4.95, -3.25]]) belka(B, [krok / 2 + zn * (krok / 2 - 1.25), b0, -150.2], [krok / 2 + zn * 1.75, b1, -149.7], .4, .4, METAL, Z, .3, .3, true); }
  if (typ === 'D') { for (const k of [2, 5]) B.toczenie([k * F, 0, -150.38], Y, [[.4, -4.7], [.9, -4], [.9, -.25], [.4, .45]], [METAL, GRAFIT, METAL], m); for (const k of [1, 3, 4, 6]) for (const b of [-3.4, -.65]) B.toczenie([k * F, b, -150.25], X, [[.46, -1.6], [.46, 1.6]], CHLODNICA, 5); }
  if (typ === 'K') { ob(F); ob(5 * F); ob(6 * F); dodatek?.(B, 3 * F, det); }
  if (det < 3) for (const [b, z] of [[1.9 - .42, -150.2], [-4.43, -150.07]]) B.linia([[0, b, z], [krok, b, z]], [Y, Y], .004, DROBNA); return B;
}
/** Co stoi w arkadzie danej odmiany: [{ modul, x, b, obrot?, os? }] w [km]; `przy` — z której strony stoi klamra. */
export function wyposazenieArkady(typ, krok) {
  const F = krok / FILAROW, w = [{ modul: 'komora' }, { modul: 'drobnica' }, { modul: 'maszyny-' + typ }, ...(typ === 'K' ? [] : [{ modul: 'sterownia' }])], ob = (k) => w.push({ modul: 'obrecz', x: k * F });
  if (typ === 'A') { for (let k = 1; k < 7; k++) ob(k); w.push({ modul: 'suwnica', x: 3.5 * F + .9 }); }
  if (typ === 'B') { for (const k of [1, 3, 4, 6]) w.push({ modul: 'zyroskop-rama', x: k * F }, { modul: 'zyroskop', x: k * F, b: ZYROSKOP.b, z: ZYROSKOP.z, os: ZYROSKOP.os, obrot: ZYROSKOP.obrot * (k % 2 ? 1 : -1) }); for (const k of [.35, 2, 5, 6.65]) ob(k); }
  if (typ === 'C') { w.push({ modul: 'naciagi' }); for (const k of [1, 2, 3.5 - .95 / F, 3.5 + .95 / F, 5, 6]) ob(k); }
  if (typ === 'D') { w.push({ modul: 'rurociagi' }); for (const k of [2, 5]) w.push({ modul: 'reaktor', x: k * F }); for (const [k, a, b] of [[1, -3.35, -.55], [6, -3.35, -.55], [3, -.75, -3.55], [4, -.75, -3.55]]) w.push({ modul: 'wymiennik', x: k * F, b: a }, { modul: 'wymiennik', x: k * F, b }); for (const k of [.4, 1.5, 3, 4, 5.5, 6.6]) ob(k); }
  if (typ === 'K') { w.push({ modul: 'generator', x: 3 * F, b: -2.62 }, { modul: 'generator-wirnik', x: 3 * F, b: -2.62, obrot: .16 }); for (const k of [1, 5, 6]) ob(k); }
  return w;
}
