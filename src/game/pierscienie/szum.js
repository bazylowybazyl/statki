// ============================================================
// SKUPISKA W PIERŚCIENIU (moduł czysty): jeden nieruchomy szum dla dysku na karcie i dla brył w fizyce i obrazie.
//
// Karta dostaje te bajty jako teksturę, a generator brył czyta je tu tym samym wzorem, więc zagęszczenie widoczne na dysku
// z 300 km jest po zbliżeniu tą samą kępą brył, z którą zderzy się okręt.
// ============================================================
import { hasz } from './profil.js';

/** Bok wspólnego okresu [m] i trzy skale jako macierze całkowite [a, b; −b, a]: smugi z orbity, skupiska, kępy przy warstwie. */
export const OKRES_SZUMU = 196608, KAFLE = Object.freeze([Object.freeze([1, 0]), Object.freeze([6, 3]), Object.freeze([47, 31])]);
/** Rozsunięcie próbek smugi [m] dla dwóch większych skal i siła skal w wykładniku gęstości. */
export const SMUGA = Object.freeze([5500, 700]), SILA = Object.freeze([0.75, 1.5, 2.3]);
/** Przesunięcie najdrobniejszej skali przez skalę skupisk [m]: bez niego jej kafel (3,5 km) powtarza się pasami przy ostrym kącie. */
export const SKRET = Object.freeze([9000, -12500]);
/** Miejsca próbek smugi w krokach (każda to odczyt tekstury na plaster i piksel). */
export const SMUGA_K = Object.freeze([-1.1, 0, 1.1]);
export const BOK_SZUMU = 512;

let KLEBY = null;
/** Kłęby 512² bez szwu (Float32, średnia 0,5, odchylenie 0,19). */
export function klebySzumu() {
  if (KLEBY) return KLEBY;
  const N = BOK_SZUMU, s = new Float32Array(N * N);
  for (let o = 0, K = 4, amp = 1; o < 6; o++, K *= 2, amp *= 0.62) {
    const siatka = new Float32Array(K * K), skok = K / N;
    for (let i = 0; i < siatka.length; i++) siatka[i] = hasz(11 + o, i) - 0.5;
    for (let y = 0; y < N; y++) {
      const fy = y * skok, y0 = Math.floor(fy), ty = fy - y0, wy = ty * ty * (3 - 2 * ty), a = (y0 % K) * K, b = ((y0 + 1) % K) * K;
      for (let x = 0; x < N; x++) {
        const fx = x * skok, x0 = Math.floor(fx), tx = fx - x0, wx = tx * tx * (3 - 2 * tx), c = x0 % K, d = (x0 + 1) % K;
        s[y * N + x] += amp * ((siatka[a + c] * (1 - wx) + siatka[a + d] * wx) * (1 - wy) + (siatka[b + c] * (1 - wx) + siatka[b + d] * wx) * wy);
      }
    }
  }
  let sr = 0, kw = 0;
  for (const v of s) sr += v;
  sr /= s.length;
  for (const v of s) kw += (v - sr) ** 2;
  const k = 0.19 / Math.sqrt(kw / s.length);
  KLEBY = new Float32Array(s.length);
  // jak w teksturze 8-bitowej: te same poziomy po obu stronach
  for (let i = 0; i < s.length; i++) KLEBY[i] = Math.max(0, Math.min(255, Math.round((0.5 + (s[i] - sr) * k) * 255))) / 255;
  return KLEBY;
}

const wez = (S, u, v, K) => {
  const N = BOK_SZUMU, q = N / OKRES_SZUMU, x = (u * K[0] + v * K[1]) * q - 0.5, y = (v * K[0] - u * K[1]) * q - 0.5, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j;
  const i0 = ((i % N) + N) % N, i1 = (i0 + 1) % N, j0 = (((j % N) + N) % N) * N, j1 = ((((j + 1) % N) + N) % N) * N;
  return (S[j0 + i0] * (1 - a) + S[j0 + i1] * a) * (1 - b) + (S[j1 + i0] * (1 - a) + S[j1 + i1] * a) * b;
};
/** Mnożnik gęstości w punkcie (u, v) dysku [m od środka planety]: ten sam wzór co w `dysk.tsl.js`. */
export function skupiska(u, v) {
  const S = klebySzumu(), r = Math.sqrt(u * u + v * v) || 1, tx = -v / r, ty = u / r, sx = tx * 0.94 + u / r * 0.34, sy = ty * 0.94 + v / r * 0.34;
  let z0 = 0, z1 = 0;
  for (const k of SMUGA_K) {
    z0 += wez(S, u + tx * k * SMUGA[0], v + ty * k * SMUGA[0], KAFLE[0]);
    z1 += wez(S, u + sx * k * SMUGA[1], v + sy * k * SMUGA[1], KAFLE[1]);
  }
  const n = SMUGA_K.length, q = z1 / n - 0.5;
  return Math.exp((z0 / n - 0.5) * SILA[0] + q * SILA[1] + (wez(S, u + SKRET[0] * q, v + SKRET[1] * q, KAFLE[2]) - 0.5) * SILA[2]);
}
