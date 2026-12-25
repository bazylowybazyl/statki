// ============================================================
// ŚWIATŁA OKRĘTÓW — ILE ŚWIATŁA GAŚNIE W DYMIE (moduł czysty: bez three i DOM). Kłąb ma gęstość g·(1 − r²)², więc całka po cięciwie
// ma wzór wprost. Jedna miara dla soczewek (lampa → oko) i snopów (lampa → miejsce w snopie → oko).
// ============================================================
import { MAX_KUL } from './styk.js';

/** Dym o gęstości 1: grubość optyczna przez środek kłębu. */
export const DYM = 1.5;

/** Ile kłębów liczy się w tej klatce. */
export const ileKlebow = (O) => Math.min(MAX_KUL, O.n | 0, O.kule.length);

/**
 * Grubość optyczna dymu na odcinku `A` = [początek (3), kierunek jednostkowy (3), długość] → dodana do `out[i]`. Liczby idą tablicami:
 * V8 pakuje do pamięci ułamki podawane jako argumenty i wyniki.
 */
export function gruboscDymu(O, n, A, out, i) {
  const x = A[0], y = A[1], z = A[2], dx = A[3], dy = A[4], dz = A[5], odl = A[6];
  for (let q = 0; q < n; q++) {
    const k = O.kule[q], cx = k.x - x, cy = k.y - y, cz = k.z - z, w = cx * dx + cy * dy + cz * dz, d2 = cx * cx + cy * cy + cz * cz - w * w, r2 = k.r * k.r;
    if (!(d2 < r2) || !(k.gestosc > 0)) continue;
    // ∫ (h − t²)² dt po cięciwie w promieniach kłębu, obcięta do odcinka
    const h = 1 - Math.max(0, d2) / r2, pol = Math.sqrt(h), t0 = Math.max(-pol, -w / k.r), t1 = Math.min(pol, (odl - w) / k.r);
    if (t1 > t0) out[i] += DYM * k.gestosc * (15 / 16) * (h * h * (t1 - t0) - (2 * h / 3) * (t1 * t1 * t1 - t0 * t0 * t0) + (t1 * t1 * t1 * t1 * t1 - t0 * t0 * t0 * t0 * t0) / 5);
  }
}
