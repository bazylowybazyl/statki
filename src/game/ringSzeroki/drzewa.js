// KĘPY DRZEW wokół oka (czyste): drzewo kwadratów po 16 × 16 miejsc. Bliżej miejsca są gęstsze, a rzadsze to zawsze podzbiór gęstszych,
// więc przy zmianie gęstości drzewa zostają na swoich miejscach. Czy w miejscu naprawdę rośnie drzewo, wie karta (maska lasu z okien).
import { ILE_JEDN } from './mapa.js';

/** Bok miejsca = 2^k jednostek dla k = 3 (10 m), 4, 5; zasięg [m], na którym kończy się dana gęstość. */
export const K_OD = 3, K_DO = 5, ZASIEG_DRZEW = [1200, 3000, 6400], W_KEPIE = 16, MAKS_KEP = 900;

// Stan jednego przebiegu w tablicy, bez funkcji i liczb tworzonych co klatkę.
const W = new Float64Array(9), FS = 0, FD = 1, FH = 2, CP = 3, SP = 4, X = 5, D = 6, H = 7, J = 8;
let wynik = null, ile = 0;

function wstaw(i, j, k) {
  const b = W_KEPIE << k, x = ((i + .5) * b - W[X]) * W[J], y = ((j + .5) * b - W[D]) * W[J], R = b * W[J] * .71 + 40, d2 = x * x + y * y + W[H] * W[H], d = Math.sqrt(d2);
  if (d - R > ZASIEG_DRZEW[2]) return;
  const wz = x * W[FS] + y * W[FD] - W[H] * W[FH];
  if (d > R && Math.sqrt(Math.max(0, d2 - wz * wz)) * W[CP] - wz * W[SP] > R * 1.2 + 60) return;
  if (k > K_OD && d - R < ZASIEG_DRZEW[k - K_OD - 1]) { for (let q = 0; q < 4; q++) wstaw(2 * i + (q & 1), 2 * j + (q >> 1), k - 1); return; }
  if (ile >= MAKS_KEP) return;
  const m = ILE_JEDN / b, o = 4 * ile++;
  wynik[o] = ((i % m) + m) % m; wynik[o + 1] = j; wynik[o + 2] = k; wynik[o + 3] = 0;
}

/** Wypełnia `out` (Float32Array 4 × MAKS_KEP): numer kępy po obwodzie, w głąb, k, 0. Zwraca ich liczbę. */
export function kepyDrzew(S, kam, lad, out) {
  const zas = ZASIEG_DRZEW[2], bok = W_KEPIE << K_DO, F = kam.przod, ca = Math.cos(S.kat), sa = Math.sin(S.kat);
  W[H] = Math.max(0, S.odl);
  if (W[H] > zas) return 0;
  W[J] = lad.jednostka; W[X] = S.X; W[D] = S.D; W[CP] = Math.cos(kam.polowa); W[SP] = Math.sin(kam.polowa);
  W[FS] = F[0] * sa - F[1] * ca; W[FD] = F[2]; W[FH] = -(F[0] * ca + F[1] * sa);
  const r = Math.ceil(zas / W[J] / bok), i0 = Math.floor(S.X / bok), j0 = Math.floor(S.D / bok), jMax = Math.floor(lad.szerokosc / W[J] / bok);
  wynik = out; ile = 0;
  for (let j = Math.max(0, j0 - r); j <= Math.min(jMax, j0 + r); j++) for (let i = i0 - r; i <= i0 + r; i++) wstaw(i, j, K_DO);
  return ile;
}
