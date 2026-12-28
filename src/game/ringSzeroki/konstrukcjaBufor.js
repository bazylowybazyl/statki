// SIATKI Z PRZEKROJÓW (czyste): zbiera płaty w kilometrach, oddaje jedną siatkę w metrach z normalnymi, UV i numerem tworzywa.
// Krawędź ostrzejsza niż `OSTRO` zostaje ostra, reszta gładka: normalna narożnika to średnia ścian dookoła punktu, które różnią się od jego ściany mniej niż o ten kąt.
const OSTRO = Math.cos(34 * Math.PI / 180);
export const PI = Math.PI;
export const norm = (v) => { const d = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1; return [v[0] / d, v[1] / d, v[2] / d]; };
export const il = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const dodaj = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const odl = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += (a[i] - b[i]) ** 2; return Math.sqrt(s); };
export const gladko = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const szereg = (a, b, n) => Array.from({ length: n }, (_, i) => a + (b - a) * i / (n - 1));

/** Gęsta krzywa Catmulla-Roma (dośrodkowa) przez punkty dowolnego wymiaru. */
export function gesta(P, zamknieta = false, ile = 40) {
  const n = P.length, lu = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), Q = zamknieta ? [P[n - 1], ...P, P[0], P[1]] : [lu(P[1], P[0], 2), ...P, lu(P[n - 2], P[n - 1], 2)], wy = [];
  for (let i = 1; i < Q.length - 2; i++) {
    const [a, b, c, d] = Q.slice(i - 1, i + 3), t0 = 0, t1 = t0 + Math.sqrt(odl(a, b)), t2 = t1 + Math.sqrt(odl(b, c)), t3 = t2 + Math.sqrt(odl(c, d));
    for (let k = 0; k < ile; k++) { const t = t1 + (t2 - t1) * k / ile, m = (p, q, u, v) => p.map((x, j) => (x * (v - t) + q[j] * (t - u)) / (v - u)), a1 = m(a, b, t0, t1), a2 = m(b, c, t1, t2), a3 = m(c, d, t2, t3), b1 = m(a1, a2, t0, t2), b2 = m(a2, a3, t1, t3); wy.push(m(b1, b2, t1, t2)); }
  }
  wy.push((zamknieta ? P[0] : P[n - 1]).slice()); return wy;
}
/** Punkty krzywej tak rzadko, jak pozwala strzałka łuku `blad` [km], liczona na pierwszych `w` składowych. */
export function rzadko(P, blad, w = P[0].length) {
  const wy = [P[0]]; let a = 0; const strzalka = (i, j) => { let m = 0; const A = P[i], B = P[j], L = odl(A.slice(0, w), B.slice(0, w)) || 1e-9; for (let k = i + 1; k < j; k++) { let t = 0; for (let q = 0; q < w; q++) t += (P[k][q] - A[q]) * (B[q] - A[q]); t /= L * L; let d = 0; for (let q = 0; q < w; q++) d += (P[k][q] - A[q] - (B[q] - A[q]) * t) ** 2; if (d > m) m = d; } return Math.sqrt(m); };
  while (a < P.length - 1) { let b = a + 1; while (b < P.length - 1 && strzalka(a, b + 1) <= blad) b++; wy.push(P[b]); a = b; }
  return wy;
}
/** n punktów równo po długości. */
export function rowno(P, n) {
  const d = [0]; for (let i = 1; i < P.length; i++) d.push(d[i - 1] + odl(P[i], P[i - 1])); let k = 1;
  return szereg(0, d[d.length - 1], n).map((t) => { while (k < d.length - 1 && d[k] < t) k++; const f = (t - d[k - 1]) / ((d[k] - d[k - 1]) || 1); return P[k].map((v, i) => P[k - 1][i] + (v - P[k - 1][i]) * f); });
}
export const styczne = (P, petla = false) => P.map((_, i) => { const n = P.length, a = petla && (i === 0 || i === n - 1) ? P[n - 2] : P[Math.max(0, i - 1)], b = petla && (i === 0 || i === n - 1) ? P[1] : P[Math.min(n - 1, i + 1)]; return norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]); });

/** Zamknięty wielokąt z zaokrąglonymi narożami → [{ p, bok }], bok = numer krawędzi, która zaczyna się w punkcie. */
export function zaokr(pts, r, n) {
  const m = pts.length, wy = [];
  pts.forEach((b, i) => {
    const a = pts[(i + m - 1) % m], c = pts[(i + 1) % m], u = [a[0] - b[0], a[1] - b[1]], v = [c[0] - b[0], c[1] - b[1]], lu = Math.hypot(...u), lv = Math.hypot(...v), q = Math.min(Array.isArray(r) ? r[i] : r, lu * .48, lv * .48), ile = Array.isArray(n) ? n[i] : n;
    if (q <= 1e-6 || !ile) { wy.push({ p: b, bok: i }); return; }
    const k0 = [b[0] + u[0] / lu * q, b[1] + u[1] / lu * q], k1 = [b[0] + v[0] / lv * q, b[1] + v[1] / lv * q]; for (let k = 0; k <= ile; k++) { const t = k / ile, s = 1 - t; wy.push({ p: [s * s * k0[0] + 2 * t * s * b[0] + t * t * k1[0], s * s * k0[1] + 2 * t * s * b[1] + t * t * k1[1]], bok: i }); }
  });
  return wy;
}

export class Bufor {
  constructor() { this.p = []; this.uv = []; this.f = []; this.m = []; this.w = []; this.sam = 0; }
  /** Siatka punktów P[i][j] = [x, y, z]; `mat` — numer albo lista na kolumny. `uv` — funkcja (i, j) → [u, v] km; bez niej długości po siatce. `na`: 'odwroc' zmienia stronę lica. */
  siec(P, mat, uv = null, odwroc = false) {
    const n = P.length, m = P[0].length, od = this.p.length; let U = null;
    if (!uv) { const su = [0], sv = [0]; for (let i = 1; i < n; i++) { let s = 0; for (let j = 0; j < m; j++) s += odl(P[i][j], P[i - 1][j]); su.push(su[i - 1] + s / m); } for (let j = 1; j < m; j++) { let s = 0; for (let i = 0; i < n; i++) s += odl(P[i][j], P[i][j - 1]); sv.push(sv[j - 1] + s / n); } U = [su, sv]; }
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { this.p.push(P[i][j]); this.uv.push(uv ? uv(i, j) : [U[0][i], U[1][j]]); }
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < m - 1; j++) { const a = od + i * m + j, b = a + m, k = Array.isArray(mat) ? mat[j] : mat; if (k < 0) continue; if (odwroc) this._cz(a, a + 1, b + 1, b, k); else this._cz(a, b, b + 1, a + 1, k); }
    return this;
  }
  _cz(a, b, c, d, k) { this.f.push([a, b, c], [a, c, d]); this.m.push(k, k); }
  /** Wachlarz od środka; lico w stronę `ku`. */
  wielokat(P, mat, ku) {
    const c = [0, 0, 0]; for (const p of P) for (let k = 0; k < 3; k++) c[k] += p[k] / P.length; let N = [0, 0, 0]; for (let i = 0; i < P.length; i++) N = dodaj(N, il(dodaj(P[i], c, -1), dodaj(P[(i + 1) % P.length], c, -1))); const znak = dot(N, ku) < 0, u = norm(dodaj(P[0], c, -1)), v = norm(il(norm(ku), u)), od = this.p.length;
    for (const p of [...P, c]) { const e = dodaj(p, c, -1); this.p.push(p); this.uv.push([dot(e, u), dot(e, v)]); } const s = od + P.length; for (let i = 0; i < P.length; i++) { const j = (i + 1) % P.length; this.f.push(znak ? [s, od + j, od + i] : [s, od + i, od + j]); this.m.push(mat); } return this;
  }
  /** Zamknięty przekrój `S[i]` = [[u, v] …] prowadzony po C z osiami U, V; `mat` na bok przekroju, `konce` — tworzywo denek albo null. Lico zawsze na zewnątrz przekroju. */
  ksztalt(C, U, V, S, mat, konce = [null, null], uv0 = 0) {
    const n = C.length, sek = (i) => (S.length === n && Array.isArray(S[0][0]) ? S[i] : S), P = C.map((c, i) => { const q = sek(i), w = q.map(([a, b]) => dodaj(dodaj(c, U[i], a), V[i], b)); w.push(w[0]); return w; });
    let pole = 0; const s0 = sek(n >> 1); for (let j = 0; j < s0.length; j++) { const a = s0[j], b = s0[(j + 1) % s0.length]; pole += a[0] * b[1] - b[0] * a[1]; }
    const i0 = Math.max(0, (n >> 1) - 1), T = norm(dodaj(C[i0 + 1], C[i0], -1)), prawo = dot(il(U[i0], V[i0]), T) * pole, su = [uv0], sv = [0]; for (let i = 1; i < n; i++) su.push(su[i - 1] + odl(C[i], C[i - 1])); for (let j = 1; j < P[0].length; j++) { let s = 0; for (let i = 0; i < n; i++) s += odl(P[i][j], P[i][j - 1]); sv.push(sv[j - 1] + s / n); }
    this.siec(P, mat, (i, j) => [su[i], sv[j]], prawo > 0); konce.forEach((k, e) => { if (k !== null && k !== undefined) { const i = e ? n - 1 : 0, w = P[i].slice(0, -1); this.wielokat(w, k, norm(dodaj(C[i], C[e ? n - 2 : 1], -1))); } }); return P;
  }
  rura(C, r, mat, m, gora = [0, 1, 0]) { const T = styczne(C), U = T.map((t) => norm(il(gora, t))), V = T.map((t, i) => il(t, U[i])); this.ksztalt(C, U, V, C.map((_, i) => Array.from({ length: m }, (_, k) => { const a = 2 * PI * k / m, R = Array.isArray(r) ? r[i] : r; return [Math.cos(a) * R, Math.sin(a) * R]; })), mat); return this; }
  /** Profil [[r, h] …] obrócony wokół osi `os` w punkcie C; lico od osi (`odwroc` — do osi). */
  toczenie(C, os, prof, mat, m, { ref = null, odwroc = false } = {}) {
    const k = norm(os), u = norm(il(k, ref ?? (Math.abs(k[2]) < .9 ? [0, 0, 1] : [1, 0, 0]))), v = il(k, u), P = szereg(0, 2 * PI, m + 1).map((a) => prof.map(([r, h]) => dodaj(dodaj(dodaj(C, k, h), u, Math.cos(a) * r), v, Math.sin(a) * r))), ro = Math.max(.05, prof.reduce((s, q) => s + q[0], 0) / prof.length), dl = [0]; for (let i = 1; i < prof.length; i++) dl.push(dl[i - 1] + Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]));
    return this.siec(P, mat, (i, j) => [2 * PI * i / m * ro, dl[j]], odwroc);
  }
  pudlo([x0, y0, z0], [x1, y1, z1], mat, bez = '') {
    const g = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]; this.ksztalt([[0, 0, z0], [0, 0, z1]], [[1, 0, 0], [1, 0, 0]], [[0, 1, 0], [0, 1, 0]], g, [bez.includes('d') ? -1 : mat, mat, mat, mat], [mat, mat]); return this;
  }
  /** Linia światła: odcinek [a, b] z normalną, pół szerokości [km], tworzywo (rodzaj linii). Rysuje ją osobny materiał, który nie pozwala jej zwęzić się poniżej piksela. */
  linia(P, wbok, pol, mat) { for (let i = 0; i < P.length - 1; i++) this.w.push([P[i], P[i + 1], wbok[i], wbok[i + 1], pol, mat]); return this; }
  dolacz(b, f = (p) => p) { const od = this.p.length; for (const p of b.p) this.p.push(f(p)); this.uv.push(...b.uv); for (const t of b.f) this.f.push([t[0] + od, t[1] + od, t[2] + od]); this.m.push(...b.m); const o = f([0, 0, 0]); for (const q of b.w) this.w.push([f(q[0]), f(q[1]), dodaj(f(q[2]), o, -1), dodaj(f(q[3]), o, -1), q[4], q[5]]); return this; }

  /** → { pos: Float32 × 3 [m], nor: Float32 × 3, uv: Float32 × 2 [m], mat: Uint8, idx: Uint32, linie } */
  siatka() {
    const { p, uv, f, m } = this, klucz = new Map(), zesp = new Int32Array(p.length); let ile = 0;
    p.forEach((q, i) => { const k = `${Math.round(q[0] * 2e4)},${Math.round(q[1] * 2e4)},${Math.round(q[2] * 2e4)}`; let n = klucz.get(k); if (n === undefined) klucz.set(k, n = ile++); zesp[i] = n; });
    const F = [], N = [], mat = [], przy = Array.from({ length: ile }, () => []);
    f.forEach((t, i) => { const g = [zesp[t[0]], zesp[t[1]], zesp[t[2]]]; if (g[0] === g[1] || g[1] === g[2] || g[2] === g[0]) return; const n = il(dodaj(p[t[1]], p[t[0]], -1), dodaj(p[t[2]], p[t[0]], -1)), d = Math.hypot(...n); if (d < 1e-9) return; const nr = F.length; F.push(t); N.push([n[0] / d, n[1] / d, n[2] / d, d]); mat.push(m[i]); for (const v of g) przy[v].push(nr); });
    const V = new Map(), pos = [], nor = [], tex = [], mt = [], idx = [];
    F.forEach((t, i) => { for (const v of t) {
      let n = [0, 0, 0]; const a = N[i]; for (const j of przy[zesp[v]]) { const b = N[j]; if (a[0] * b[0] + a[1] * b[1] + a[2] * b[2] > OSTRO) { n[0] += b[0] * b[3]; n[1] += b[1] * b[3]; n[2] += b[2] * b[3]; } } n = norm(n);
      const k = `${zesp[v]},${Math.round(n[0] * 200)},${Math.round(n[1] * 200)},${Math.round(n[2] * 200)},${mat[i]},${Math.round(uv[v][0] * 500)},${Math.round(uv[v][1] * 500)}`; let o = V.get(k); if (o === undefined) { V.set(k, o = V.size); pos.push(p[v][0] * 1000, p[v][1] * 1000, p[v][2] * 1000); nor.push(...n); tex.push(uv[v][0] * 1000, uv[v][1] * 1000); mt.push(mat[i]); } idx.push(o);
    } });
    return { pos: Float32Array.from(pos), nor: Float32Array.from(nor), uv: Float32Array.from(tex), mat: Uint8Array.from(mt), idx: Uint32Array.from(idx), linie: linie(this.w), n: mt.length, trojkaty: idx.length / 3 };
  }
}
/** Linie → płaskie paski: pos na OSI pasa, nor — kierunek na zewnątrz × 1, pół szerokości [m] osobno. */
function linie(w) {
  if (!w.length) return null; const pos = [], nor = [], pol = [], mat = [], idx = []; let v = 0;
  for (const [a, b, na, nb, s, m] of w) { for (const [p, n, z] of [[a, na, 1], [a, na, -1], [b, nb, 1], [b, nb, -1]]) { pos.push(p[0] * 1000, p[1] * 1000, p[2] * 1000); nor.push(n[0] * z, n[1] * z, n[2] * z); pol.push(s * 1000); mat.push(m); } idx.push(v, v + 1, v + 2, v + 2, v + 1, v + 3); v += 4; }
  return { pos: Float32Array.from(pos), nor: Float32Array.from(nor), pol: Float32Array.from(pol), mat: Uint8Array.from(mat), idx: Uint32Array.from(idx), n: v, trojkaty: idx.length / 3 };
}
