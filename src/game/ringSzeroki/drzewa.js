// KĘPY DRZEW wokół oka (czyste): drzewo kwadratów po 16 × 16 miejsc. Bliżej miejsca są gęstsze, a rzadsze to zawsze podzbiór gęstszych,
// więc przy zmianie gęstości drzewa zostają na swoich miejscach. Czy w miejscu naprawdę rośnie drzewo, wie karta (maska lasu z okien).
import { ILE_JEDN } from './mapa.js';

/** Bok miejsca = 2^k jednostek dla k = 3 (10 m), 4, 5; zasięg [m], na którym kończy się dana gęstość. */
export const K_OD = 3, K_DO = 5, ZASIEG_DRZEW = [1200, 3000, 6400], W_KEPIE = 16, MAKS_KEP = 900;

/** Wypełnia `out` (Float32Array 4 × MAKS_KEP): numer kępy po obwodzie, w głąb, k, 0. Zwraca ich liczbę. */
export function kepyDrzew(S, kam, lad, out) {
  const J = lad.jednostka, H = Math.max(0, S.odl), bok = W_KEPIE << K_DO, zas = ZASIEG_DRZEW[2];
  if (H > zas) return 0;
  const ca = Math.cos(S.kat), sa = Math.sin(S.kat), F = kam.przod, fs = F[0] * sa - F[1] * ca, fd = F[2], fh = -(F[0] * ca + F[1] * sa), cp = Math.cos(kam.polowa), sp = Math.sin(kam.polowa);
  const r = Math.ceil(zas / J / bok), i0 = Math.floor(S.X / bok), j0 = Math.floor(S.D / bok), jMax = Math.floor(lad.szerokosc / J / bok);
  let n = 0;
  const wstaw = (i, j, k) => {
    const b = W_KEPIE << k, x = ((i + .5) * b - S.X) * J, y = ((j + .5) * b - S.D) * J, R = b * J * .71 + 40, d2 = x * x + y * y + H * H, d = Math.sqrt(d2);
    if (d - R > zas) return;
    const wz = x * fs + y * fd - H * fh;
    if (d > R && Math.sqrt(Math.max(0, d2 - wz * wz)) * cp - wz * sp > R * 1.2 + 60) return;
    if (k > K_OD && d - R < ZASIEG_DRZEW[k - K_OD - 1]) { for (let q = 0; q < 4; q++) wstaw(2 * i + (q & 1), 2 * j + (q >> 1), k - 1); return; }
    if (n >= MAKS_KEP) return;
    const m = ILE_JEDN / b; out[4 * n] = ((i % m) + m) % m; out[4 * n + 1] = j; out[4 * n + 2] = k; out[4 * n + 3] = 0; n++;
  };
  for (let j = Math.max(0, j0 - r); j <= Math.min(jMax, j0 + r); j++) for (let i = i0 - r; i <= i0 + r; i++) wstaw(i, j, K_DO);
  return n;
}
