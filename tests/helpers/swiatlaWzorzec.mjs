// Wzorzec snopu do testów: gęsty marsz po promieniu w double, bez wspólnego kodu z shaderem (brzegi sprawdza punkt po punkcie).
import { POLE } from '../../src/3d/swiatlaOkretow/styk.js';
const HG = (c, g) => (1 - g * g) / Math.pow(1 + g * g - 2 * g * c, 1.5);
const F = (c) => 0.75 * HG(c, 0.6) + 0.25;
/** Faza względem widoku z boku; w pustce (g = 0) spłaszczona do potęgi 0,22, od gęstości 0,5 pełna. */
export const fazaWzorca = (c, g = 1) => Math.pow(F(c) / F(0), 0.22 + 0.78 * Math.min(1, g / 0.5));
const P = (q, s, r) => (q >= 1 ? 0 : (1 - q) ** 2 * (r * Math.exp(-q / (2 * s * s)) + 1 - r));
const calka = (f, a, b, n = 4000) => { let s = 0; for (let i = 0; i < n; i++) s += f(a + (b - a) * (i + 0.5) / n); return s * (b - a) / n; };
const skal = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/**
 * `szklo` — najmniejszy promień szkła [j.] (z daleka 0,9 teksela snopu). Jasność [r, g, b] snopu z rekordu `o` na promieniu (oko, D) do odległości `tS`. `O` = { osrodek, widac(X) → 0…1 w SCENIE, moc }.
 */
export function wzorzecSnopu(rek, o, oko, D, tS, { osrodek = null, widac = null, moc = 1, probek = 20000, szklo = 0 } = {}) {
  const v = (k) => rek[o + POLE[k]], T = v('TB'), sz = Math.max(v('SZKLO'), szklo), b = sz / T, a = [v('AX'), v('AY'), v('AZ')], L = [v('X'), v('Y'), v('Z')], V = L.map((x, i) => x - a[i] * b), R = v('R');
  const O = oko.map((x, i) => x - V[i]), tp = -skal(O, D), Oc = O.map((x, i) => x + D[i] * tp), h = Math.sqrt(skal(Oc, Oc) + sz ** 2), s = 0.68 * v('SIGMA'), r = v('RDZEN');     // snop ma węższy rdzeń niż plama
  const K = v('J') * (v('SZKLO') / sz) ** 0.8 * moc * b / (T * calka((x) => P(x * x, s, r), -1, 1)), pw = osrodek?.powietrze ?? null;
  const gest = (X) => { let g = osrodek?.tlo ?? 0; if (pw) g += pw.gestosc * Math.exp(-(Math.hypot(X[0] - pw.x, X[1] - pw.y, X[2] - pw.z) - pw.R) / pw.h); for (const k of osrodek?.kule ?? []) { const x = 1 - ((X[0] - k.x) ** 2 + (X[1] - k.y) ** 2 + (X[2] - k.z) ** 2) / (k.r * k.r); if (x > 0) g += k.gestosc * x * x; } return Math.min(1, g); };
  const gasi = pw ? Math.min(1, pw.gestosc * Math.exp(-(Math.hypot(...L.map((x, i) => x + a[i] * R / 2 - [pw.x, pw.y, pw.z][i])) - pw.R) / pw.h)) / 6000 : 0;
  // kąt widziany z wierzchołka: tylko gęstość próbek, nie granice
  const k0 = Math.atan((0 - tp) / h), k1 = Math.atan((Math.min(tS, 1e9) - tp) / h);
  let suma = 0;
  for (let i = 0; i < probek; i++) {
    const tau = h * Math.tan(k0 + (k1 - k0) * (i + 0.5) / probek), t = tau + tp, X = Oc.map((x, q) => x + D[q] * tau), z = skal(X, a);
    if (z < b || t < 0 || t > tS) continue;
    const d2 = skal(X, X), d = Math.sqrt(d2), q = (d2 - z * z) / (z * z * T * T), u = (d - b) / R;
    if (q >= 1 || u >= 1) continue;
    const S = X.map((x, i2) => x + V[i2]);
    if (v('NX') * S[0] + v('NY') * S[1] + v('NZ') * S[2] + v('ND') < 0) continue;
    const w = widac ? widac(S) : 1;
    if (!w) continue;
    const g = osrodek ? gest(S) : 0;
    suma += P(q, s, r) * (1 - u ** 4) ** 2 * Math.pow(z / b, 0.2) * fazaWzorca(-skal(X, D) / d, g) * (1 + 4.4 * g) * w * (1 - Math.exp(-t / (0.16 * R))) * Math.exp(-gasi * (d - b + t)) / d2 * (h * h + tau * tau) / h;
  }
  const j = K * suma * (k1 - k0) / probek;
  return [j * v('CR'), j * v('CG'), j * v('CB')];
}

/** Prostopadłościan (środek, półboki) w SCENIE: przecięcie z półprostą → odległość wejścia albo Infinity. */
export function pudlo(c, h) {
  return (O, D) => { let a = 0, b = Infinity; for (let k = 0; k < 3; k++) { const l = c[k] - h[k] - O[k], g = c[k] + h[k] - O[k]; if (Math.abs(D[k]) < 1e-12) { if (l > 0 || g < 0) return Infinity; continue; } a = Math.max(a, Math.min(l / D[k], g / D[k])); b = Math.min(b, Math.max(l / D[k], g / D[k])); } return a < b ? a : Infinity; };
}
