// ============================================================
// SKUPISKA W PIERŚCIENIU (moduł czysty): jeden nieruchomy szum dla dysku na karcie i dla brył w fizyce i obrazie.
//
// Karta dostaje te bajty jako teksturę, a generator brył czyta je tu tym samym wzorem, więc zagęszczenie widoczne na dysku
// z 300 km jest po zbliżeniu tą samą kępą brył, z którą zderzy się okręt.
// ============================================================
import { hasz } from './profil.js';

/**
 * Bok wspólnego okresu [m] i skale jako macierze całkowite [a, b; −b, a]: smugi z orbity, skupiska, kępy przy warstwie. Kępy to średnia
 * dwóch ostatnich, bo jeden kafel 3,5 km powtarzał się od spodu dysku równymi kolumnami.
 */
export const OKRES_SZUMU = 196608, KAFLE = Object.freeze([Object.freeze([1, 0]), Object.freeze([6, 3]), Object.freeze([47, 31]), Object.freeze([-29, 46])]);
/** Rozsunięcie próbek smugi [m] dla dwóch większych skal i siła skal w wykładniku gęstości. */
export const SMUGA = Object.freeze([5500, 700]), SILA = Object.freeze([0.75, 1.5, 2.3]);
/** Przesunięcie najdrobniejszej skali przez skalę skupisk [m]: bez niego jej kafel (3,5 km) powtarza się pasami przy ostrym kącie. */
export const SKRET = Object.freeze([1500, -2100]);
/** Miejsca próbek smugi w krokach (każda to odczyt tekstury na plaster i piksel). */
export const SMUGA_K = Object.freeze([-1.1, 0, 1.1]);
export const BOK_SZUMU = 512;

const FAL = 150;
let KLEBY = null;
/**
 * Kłęby 512² bez szwu (Float32, średnia 0,5, odchylenie 0,19): suma fal o losowym kierunku i fazie. Szum z siatki komórek miał stały
 * odstęp plam i od spodu dysku układał się w równe żebra, a fale nie mają żadnej siatki.
 */
export function klebySzumu() {
  if (KLEBY) return KLEBY;
  const N = BOK_SZUMU, s = new Float32Array(N * N), W = 2 * Math.PI / N;
  for (let m = 0; m < FAL; m++) {
    // długości fal równo na oktawę: od ćwiartki kafla do kilku tekseli
    const k = 3 * Math.pow(40, (m + hasz(21, m)) / FAL), kat = hasz(22, m) * 2 * Math.PI, kx = Math.round(k * Math.cos(kat)), ky = Math.round(k * Math.sin(kat));
    const amp = Math.pow(Math.max(1, Math.sqrt(kx * kx + ky * ky)), -0.72), faza = hasz(23, m) * 2 * Math.PI, dc = Math.cos(kx * W), ds = Math.sin(kx * W);
    for (let y = 0; y < N; y++) {
      let c = amp * Math.cos(faza + ky * y * W), d = amp * Math.sin(faza + ky * y * W);
      for (let x = 0, o = y * N; x < N; x++, o++) { s[o] += c; const e = c * dc - d * ds; d = c * ds + d * dc; c = e; }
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
  return Math.exp((z0 / n - 0.5) * SILA[0] + q * SILA[1] + ((wez(S, u + SKRET[0] * q, v + SKRET[1] * q, KAFLE[2]) + wez(S, u, v, KAFLE[3])) * 0.5 - 0.5) * SILA[2] * 1.4);
}
