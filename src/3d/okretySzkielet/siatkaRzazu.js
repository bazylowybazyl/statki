// ŚCIANA ZAKRZEPŁEGO METALU w przekroju po cięciu gorącą wiązką (`okrety-szkielet/walka/rzaz.js`). Geometria bez three i DOM.
// Siatka leży na brzegu wypalonej objętości: przy szczelinie dwie płaskie ściany, przy tunelu jego rura. Obrys idzie po mapie wysokości
// kadłuba (oczko 4 j.), więc zasklepia dokładnie to, co wiązka otworzyła. Powierzchnia jest nierówna, a przy poszyciu dochodzi do blach.
import { TYP_RZAZU, chwilaRzazu, plaskaRana } from '../../okrety-szkielet/walka/rzaz.js';

const OCZKO = [6, 16], NA_DLUGOSC = 90, COFNIETA = 3.2, WYPUKLOSC = 4.2, RANT = 16;
/** Dane wierzchołka dla materiału: miejsce wzdłuż i w poprzek ruchu wiązki, odległość od poszycia, chwila stopienia. */
export const NA_RANT = 4;

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const jedn = (a) => { const l = Math.sqrt(dot(a, a)) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** Czy punkt (P0) leży w bryle kadłuba. */
export function wKadlubie(m, x, y, z) {
  const i = Math.floor((x - m.x0) / m.cell), j = Math.floor((y - m.y0) / m.cell);
  if (i < 0 || j < 0 || i >= m.W || j >= m.H) return false;
  const c = j * m.W + i;
  return z > m.bot[c] + 0.8 && z < m.top[c] - 0.8;
}

/** Nierówności: suma fal o niewspółmiernych okresach, −1…1. */
const fale = (u, v, k) => (Math.sin(u * 0.083 + 1.7 * Math.sin(v * 0.061 + k)) + Math.sin(v * 0.117 + 1.3 * Math.sin(u * 0.071 + 2 * k)) + 0.6 * Math.sin(u * 0.31 + v * 0.05 + k)) / 2.6;

/**
 * Ściana rany `z` po stronie `strona` (+1 / −1; tunel: 1). `mapa` — mapa wysokości modelu, `obrys` — jego pudło.
 * → { pos, nor, dane, idx } albo null, gdy wiązka omija kadłub.
 */
export function siatkaRzazu(z, mapa, obrys, strona) {
  const plaska = plaskaRana(z), N = jedn(z.N), C = z.C;
  // osie parametrów: szczelina — wzdłuż wiązki i w kierunku zamiatania; tunel — wzdłuż osi i po obwodzie
  let E2 = z.typ === TYP_RZAZU.NADCIECIE ? (Math.abs(N[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]) : Array.from(z.S), E1;      // nadcięcie nie ma kierunku zamiatania
  const q = dot(E2, N);
  E2 = plaska ? jedn([E2[0] - q * N[0], E2[1] - q * N[1], E2[2] - q * N[2]]) : jedn(cross(N, Math.abs(N[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]));
  E1 = cross(E2, N);
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (let k = 0; k < 8; k++) {
    const p = [(k & 1 ? obrys.x1 : obrys.x0) - C[0], (k & 2 ? obrys.y1 : obrys.y0) - C[1], (k & 4 ? obrys.z1 : obrys.z0) - C[2]];
    const u = dot(p, plaska ? E1 : N), v = dot(p, E2);
    u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
  }
  const g = Math.max(OCZKO[0], Math.min(OCZKO[1], (u1 - u0) / NA_DLUGOSC));
  if (!plaska) { v0 = 0; v1 = 2 * Math.PI * z.r; }
  const n = Math.ceil((u1 - u0) / g) + 1, m = Math.ceil((v1 - v0) / g) + 1, du = (u1 - u0) / (n - 1), dv = (v1 - v0) / (m - 1);
  const P = [0, 0, 0];
  /** Punkt ściany odsunięty o h w głąb metalu. */
  const punkt = (u, v, h) => {
    if (plaska) { const w = strona * (z.r + h); for (let i = 0; i < 3; i++) P[i] = C[i] + E1[i] * u + E2[i] * v + N[i] * w; return P; }
    const a = v / z.r, r = z.r + h, c = r * Math.cos(a), s = r * Math.sin(a);
    for (let i = 0; i < 3; i++) P[i] = C[i] + N[i] * u + E1[i] * c + E2[i] * s;
    return P;
  };
  const srodek = (u, v) => { punkt(u, v, COFNIETA); return wKadlubie(mapa, P[0], P[1], P[2]); };
  const W = new Uint8Array(n * m), odl = new Float32Array(n * m);
  let jest = 0;
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const w = srodek(u0 + i * du, v0 + j * dv) ? 1 : 0; W[j * n + i] = w; jest += w; odl[j * n + i] = w ? 1e6 : 0; }
  if (!jest) return null;
  // odległość od obrysu: dwa przejścia po siatce
  const min = (k, i, j, d) => { if (i < 0 || j < 0 || i >= n || j >= m) { if (plaska || i < 0 || i >= n) odl[k] = Math.min(odl[k], d); return; } odl[k] = Math.min(odl[k], odl[j * n + i] + d); };
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) if (W[j * n + i]) { const k = j * n + i; min(k, i - 1, j, g); min(k, i, j - 1, g); min(k, i - 1, j - 1, 1.41 * g); min(k, i + 1, j - 1, 1.41 * g); }
  for (let j = m - 1; j >= 0; j--) for (let i = n - 1; i >= 0; i--) if (W[j * n + i]) { const k = j * n + i; min(k, i + 1, j, g); min(k, i, j + 1, g); min(k, i + 1, j + 1, 1.41 * g); min(k, i - 1, j + 1, 1.41 * g); }
  // tablice z góry na wszystkie rogi i boki oczek: siatka powstaje w klatce gry
  const maks = 3 * n * m, pos = new Float32Array(3 * maks), dane = new Float32Array(NA_RANT * maks), idx = new Uint32Array(12 * n * m), nr = new Int32Array(maks).fill(-1);
  let nW = 0, nI = 0;
  const dodaj = (k, u, v, d) => {
    const t = Math.min(1, d / RANT), a = 3 * nW, b = NA_RANT * nW;
    punkt(u, v, COFNIETA * (0.35 + 0.65 * t) + WYPUKLOSC * t * fale(u, v, z.nr * 1.9 + strona));
    pos[a] = P[0]; pos[a + 1] = P[1]; pos[a + 2] = P[2];
    dane[b] = u; dane[b + 1] = v; dane[b + 2] = d; dane[b + 3] = chwilaRzazu(z, P[0], P[1], P[2]);
    return nr[k] = nW++;
  };
  const rog = (i, j) => { const k = j * n + i; return nr[k] >= 0 ? nr[k] : dodaj(k, u0 + i * du, v0 + j * dv, odl[k]); };
  /** Punkt obrysu na boku oczka między rogiem w metalu (i, j) a pustym (k, l). */
  const brzeg = (i, j, k, l) => {
    const klucz = n * m * (i === k ? 1 : 2) + Math.min(j * n + i, l * n + k);
    if (nr[klucz] >= 0) return nr[klucz];
    let t0 = 0, t1 = 1;
    for (let q = 0; q < 6; q++) { const t = 0.5 * (t0 + t1); if (srodek(u0 + (i + (k - i) * t) * du, v0 + (j + (l - j) * t) * dv)) t0 = t; else t1 = t; }
    return dodaj(klucz, u0 + (i + (k - i) * t0) * du, v0 + (j + (l - j) * t0) * dv, 0);
  };
  const w4 = new Int32Array(8);
  for (let j = 0; j + 1 < m; j++) for (let i = 0; i + 1 < n; i++) {
    let ile = 0;
    for (let q = 0; q < 4; q++) {
      const a = i + (q === 1 || q === 2 ? 1 : 0), b = j + (q >= 2 ? 1 : 0), c = i + (q === 0 || q === 1 ? 1 : 0), d = j + (q === 1 || q === 2 ? 1 : 0);
      const A = W[b * n + a], B = W[d * n + c];
      if (A) w4[ile++] = rog(a, b);
      if (A && !B) w4[ile++] = brzeg(a, b, c, d); else if (B && !A) w4[ile++] = brzeg(c, d, a, b);
    }
    for (let q = 2; q < ile; q++) { idx[nI++] = w4[0]; idx[nI++] = w4[q - 1]; idx[nI++] = w4[q]; }
  }
  // normalne z trójkątów, zwrócone do wnętrza rany
  const nor = new Float32Array(3 * nW);
  for (let t = 0; t < nI; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, w = ux * vy - uy * vx;
    nor[a] += x; nor[a + 1] += y; nor[a + 2] += w; nor[b] += x; nor[b + 1] += y; nor[b + 2] += w; nor[c] += x; nor[c + 1] += y; nor[c + 2] += w;
  }
  for (let k = 0; k < nor.length; k += 3) {
    // kierunek ku ranie: przy szczelinie jej normalna, w tunelu do osi
    let rx = -strona * N[0], ry = -strona * N[1], rz = -strona * N[2];
    if (!plaska) {
      const a = pos[k] - C[0], b = pos[k + 1] - C[1], c = pos[k + 2] - C[2], s = a * N[0] + b * N[1] + c * N[2], l = Math.sqrt(Math.max(1e-9, a * a + b * b + c * c - s * s));
      rx = (s * N[0] - a) / l; ry = (s * N[1] - b) / l; rz = (s * N[2] - c) / l;
    }
    const l = Math.sqrt(nor[k] * nor[k] + nor[k + 1] * nor[k + 1] + nor[k + 2] * nor[k + 2]) || 1, d = (nor[k] * rx + nor[k + 1] * ry + nor[k + 2] * rz) / l;
    if (Math.abs(d) < 0.05) { nor[k] = rx; nor[k + 1] = ry; nor[k + 2] = rz; continue; }      // okruch obrysu bez pola
    const q = (d < 0 ? -1 : 1) / l;
    nor[k] *= q; nor[k + 1] *= q; nor[k + 2] *= q;
  }
  return { pos: pos.slice(0, 3 * nW), nor, dane: dane.slice(0, NA_RANT * nW), idx: idx.slice(0, nI) };
}
