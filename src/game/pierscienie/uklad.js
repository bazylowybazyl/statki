// ============================================================
// UKŁAD PIERŚCIENI W ŚWIECIE (moduł czysty): oś planety, płaszczyzna dysku, granice w metrach.
//
// Osie jak w scenie i fizyce: X wschód, Y północ, Z w górę (y gry = −Y). Środek planety leży w płaszczyźnie gry (z = 0),
// więc dysk przecina ją wzdłuż linii węzłów. Baza (e1, e2, n) jest prawoskrętna, n = północny biegun planety.
// ============================================================
import { PIERSCIENIE, maPierscienie } from '../../data/pierscienie.js';
import { zbudujProfil } from './profil.js';

const RAD = Math.PI / 180;
const PROFILE = new Map();

/** Profil planety, liczony raz na wątek. */
export function profilPlanety(id) {
  let p = PROFILE.get(id);
  if (!p) PROFILE.set(id, p = zbudujProfil(PIERSCIENIE[id]));
  return p;
}

/** Baza dysku dla planety, od której Słońce widać w kierunku (sx, sy) sceny. Pora roku ustala, jak wysoko świeci nad dyskiem. */
export function bazaDysku(w, sx, sy) {
  const d = Math.sqrt(sx * sx + sy * sy) || 1, a = Math.atan2(sy / d, sx / d) + w.poraRoku * RAD, i = w.nachylenie * RAD;
  const c = Math.cos(a), s = Math.sin(a), si = Math.sin(i), ci = Math.cos(i);
  // e2 — linia węzłów (leży w płaszczyźnie gry), e1 — najstromszy spadek dysku
  return { n: [si * c, si * s, ci], e1: [ci * c, ci * s, -si], e2: [-s, c, 0] };
}

/**
 * Pierścienie planety w świecie albo null. (x, y) — środek planety w układzie GRY, R — promień planety [m],
 * (sunX, sunY) — Słońce w układzie gry. Wynik: { id, x, y (scena), R, od, dokad [m], pol (pół grubości), n, e1, e2, L, mu0 }.
 */
export function pierscienieSwiata(id, x, y, R, sunX, sunY) {
  if (!maPierscienie(id)) return null;
  const w = PIERSCIENIE[id], sx = sunX - x, sy = -(sunY - y), d = Math.sqrt(sx * sx + sy * sy) || 1, b = bazaDysku(w, sx, sy);
  const L = [sx / d, sy / d, 0];
  return { id, x, y: -y, R, od: R * w.od / w.promienKm, dokad: R * w.dokad / w.promienKm, pol: w.grubosc / 2, odlSlonca: d,
    ziarno: w.ziarno, doPlanety: w.dolot === 'planeta', ...b, L, mu0: L[0] * b.n[0] + L[1] * b.n[1] };
}

/** Punkt sceny → układ dysku: out = [u wzdłuż e1, v wzdłuż e2, h nad dyskiem]. Liczby w double. */
export function doDysku(P, X, Y, Z, out) {
  const x = X - P.x, y = Y - P.y;
  out[0] = x * P.e1[0] + y * P.e1[1] + Z * P.e1[2];
  out[1] = x * P.e2[0] + y * P.e2[1] + Z * P.e2[2];
  out[2] = x * P.n[0] + y * P.n[1] + Z * P.n[2];
  return out;
}
/** Układ dysku → punkt sceny. */
export function zDysku(P, u, v, h, out) {
  out[0] = P.x + u * P.e1[0] + v * P.e2[0] + h * P.n[0];
  out[1] = P.y + u * P.e1[1] + v * P.e2[1] + h * P.n[1];
  out[2] = u * P.e1[2] + v * P.e2[2] + h * P.n[2];
  return out;
}
