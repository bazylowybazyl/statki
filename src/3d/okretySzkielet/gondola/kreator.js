// KREATOR BRYŁ GONDOLI — geometria wokół osi silnika (oś +X ku rufie, promień r, kąt φ: y = r·cos φ, z = r·sin φ).
// Czysty JS i `ShapeUtils`: działa w Node (testy). Wierzchołek niesie, z której RUCHOMEJ części jest i gdzie ma zawias, więc cała
// gondola to jeden rysunek, a ruch składa shader (`material.js`):
//   aCz   = [część, φ zawiasu, x zawiasu, r zawiasu]
//   aStan = [materiał + 32 · (zdejmowana obudowa), strefa żaru, udział żaru 0…1, AO]
import { ShapeUtils, Vector2 } from 'three/webgpu';

/** Części ruchome (jak się ruszają — `material.js`). */
export const CZESC = Object.freeze({ STALA: 0, IGLICA: 1, PLASZCZ: 2, PLATEK_ZEW: 3, PLATEK_WEW: 4, DRZWI: 5, ZAMEK: 6, SRUBA: 7, WIRNIK: 8, OBRECZ: 9 });
/** Materiały (barwy i połysk — `material.js`). */
export const MAT = Object.freeze({ PANCERZ: 0, GRANAT: 1, ZLOTO: 2, GRAFIT: 3, STAL: 4, POLER: 5, MIEDZ: 6, ZARO: 7, CERAMIKA: 8, PRZEWOD: 9, GWINT: 10, LAMPA: 11 });

const TAU = 2 * Math.PI;
const norm = (a) => { const l = Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const poleZnak = (P) => { let s = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };

/** Wypukły wielokąt zsunięty do środka o `d`. */
function zwez(P, d) {
  const n = P.length, out = [];
  for (let i = 0; i < n; i++) {
    const a = P[(i + n - 1) % n], b = P[i], c = P[(i + 1) % n];
    const l1 = Math.sqrt((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2) || 1, l2 = Math.sqrt((c[0] - b[0]) ** 2 + (c[1] - b[1]) ** 2) || 1;
    const n1 = [-(b[1] - a[1]) / l1, (b[0] - a[0]) / l1], n2 = [-(c[1] - b[1]) / l2, (c[0] - b[0]) / l2];
    const k = d / Math.max(0.25, 1 + n1[0] * n2[0] + n1[1] * n2[1]);
    out.push([b[0] + (n1[0] + n2[0]) * k, b[1] + (n1[1] + n2[1]) * k]);
  }
  return out;
}

/**
 * LŻEJSZE WERSJE na dalszy plan, z tych samych przepisów: krotność kroku po obwodzie, udział odcinków, najmniejszy walec i rura (promień),
 * najmniejsza płytka (dłuższy bok), dokładność obrysu [j. wzorca]. 0 — pełny detal, bez zmian.
 */
export const DETAL = Object.freeze([null, Object.freeze({ krok: 2.1, seg: 0.6, walec: 1.1, rura: 0.8, plytka: 2.4, obrys: 0.45 }), Object.freeze({ krok: 6.5, seg: 0.3, walec: 4.2, rura: 2, plytka: 13, obrys: 2.2 })]);
/** Obrys bez punktów, które leżą bliżej niż `d` od prostej między sąsiadami (Douglas–Peucker po dwóch połówkach). */
function uprosc(P, d) {
  if (P.length < 5) return P;
  const zostaje = new Uint8Array(P.length), n = P.length;
  const idz = (a, b) => {
    const p = P[a], q = P[b % n], ux = q[0] - p[0], uy = q[1] - p[1], l = Math.sqrt(ux * ux + uy * uy);
    let m = -1, dm = d;
    for (let i = a + 1; i < b; i++) { const x = P[i][0] - p[0], y = P[i][1] - p[1], e = l > 1e-6 ? Math.abs(x * uy - y * ux) / l : Math.sqrt(x * x + y * y); if (e > dm) { dm = e; m = i; } }
    if (m > 0) { zostaje[m] = 1; idz(a, m); idz(m, b); }
  };
  let daleki = 1, dd = 0;
  for (let i = 1; i < n; i++) { const e = (P[i][0] - P[0][0]) ** 2 + (P[i][1] - P[0][1]) ** 2; if (e > dd) { dd = e; daleki = i; } }
  zostaje[0] = zostaje[daleki] = 1; idz(0, daleki); idz(daleki, n);
  const W = P.filter((_, i) => zostaje[i]);
  return W.length >= 3 ? W : P;
}

export class Kreator {
  constructor(detal = 0) {
    this.detal = DETAL[detal];
    this.pos = []; this.nrm = []; this.uv = []; this.cz = []; this.st = []; this.idx = [];
    this.f = 0; this.c = 1; this.s = 0;
    this.stan = { czesc: 0, px: 0, pr: 0, fz: null, mat: MAT.STAL, strefa: 0, zar: 0, zdejmij: 0 };
  }
  /** fn() z podmienionymi cechami: część, zawias (px, pr, fz), materiał, strefa i żar (liczba albo (x, r) → 0…1), zdejmij. */
  z(cechy, fn) { const s = this.stan; this.stan = { ...s, ...cechy }; fn(); this.stan = s; return this; }
  /** fn() w układzie obróconym na kąt φ: punkty podaje się jako [x wzdłuż, t po obwodzie, r od osi]. */
  kat(f, fn) { const p = [this.f, this.c, this.s]; this.f = f; this.c = Math.cos(f); this.s = Math.sin(f); fn(f); [this.f, this.c, this.s] = p; return this; }
  dookola(n, fn, od = 0) { for (let i = 0; i < n; i++) this.kat(od + i / n * TAU, () => fn(i)); return this; }
  P(x, t, r) { return [x, r * this.c - t * this.s, r * this.s + t * this.c]; }
  static biegun(x, f, r) { return [x, r * Math.cos(f), r * Math.sin(f)]; }

  v(p, n, u, w, xr = null) {
    const S = this.stan, x = xr ? xr[0] : p[0], r = xr ? xr[1] : Math.sqrt(p[1] * p[1] + p[2] * p[2]);
    this.pos.push(p[0], p[1], p[2]); this.nrm.push(n[0], n[1], n[2]); this.uv.push(u, w);
    this.cz.push(S.czesc, S.fz ?? this.f, S.px, S.pr);
    this.st.push(S.mat + 32 * S.zdejmij, S.strefa, typeof S.zar === 'function' ? Math.min(1, Math.max(0, S.zar(x, r))) : S.zar, 1);
    return this.pos.length / 3 - 1;
  }
  /** Trójkąt z kolejnością zgodną z normalną wierzchołków. */
  tri(a, b, c) {
    const P = this.pos, N = this.nrm, A = [P[a * 3], P[a * 3 + 1], P[a * 3 + 2]], n = cross(sub([P[b * 3], P[b * 3 + 1], P[b * 3 + 2]], A), sub([P[c * 3], P[c * 3 + 1], P[c * 3 + 2]], A));
    const d = n[0] * (N[a * 3] + N[b * 3] + N[c * 3]) + n[1] * (N[a * 3 + 1] + N[b * 3 + 1] + N[c * 3 + 1]) + n[2] * (N[a * 3 + 2] + N[b * 3 + 2] + N[c * 3 + 2]);
    if (d >= 0) this.idx.push(a, b, c); else this.idx.push(a, c, b);
  }
  /** Płaska ściana (wypukła). */
  sciana(pts, na) {
    let n = [0, 0, 0];
    for (let i = 1; i < pts.length - 1; i++) n = add(n, cross(sub(pts[i], pts[0]), sub(pts[i + 1], pts[0])));
    n = norm(n);
    if (dot(n, na) < 0) n = mul(n, -1);
    const u = norm(Math.abs(n[0]) > 0.8 ? cross(n, [0, 0, 1]) : sub([1, 0, 0], mul(n, n[0]))), w = cross(n, u);
    const b = pts.map((p) => this.v(p, n, dot(p, u), dot(p, w)));
    for (let i = 1; i < b.length - 1; i++) this.tri(b[0], b[i], b[i + 1]);
  }

  /**
   * ŁUK: zamknięty przekrój [[x, r], …] obiegnięty dookoła osi od `od` do `do` [rad] (bez nich — pełny pierścień).
   * `gladko` — kąt [°], poniżej którego sąsiednie boki przekroju mają wspólną normalną; `dx` — najdłuższy bok przed podziałem.
   */
  luk(P, o = {}) {
    const T0 = this.detal;
    if (T0) P = uprosc(P, T0.obrys);
    if (poleZnak(P) < 0) P = P.slice().reverse();
    const dx = (o.dx || 1e9) * (T0 ? T0.krok * 1.5 : 1), Q = [];
    for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[(i + 1) % P.length], n = Math.max(1, Math.ceil(Math.sqrt((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2) / dx));
      for (let k = 0; k < n; k++) Q.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]);
    }
    const n = Q.length, pelny = o.od === undefined, od = o.od ?? 0, doo = o.do ?? TAU, rMax = Math.max(...Q.map((q) => q[1]));
    const seg = T0 ? Math.max(pelny ? 10 : 1, Math.round((doo - od) * rMax / (Math.max(3.6, o.krok || 4.2) * T0.krok))) : o.seg || Math.max(1, Math.round((doo - od) * rMax / (o.krok || 4.2))), lim = Math.cos((o.gladko ?? 32) * Math.PI / 180);
    const E = Q.map((a, i) => { const b = Q[(i + 1) % n], l = Math.sqrt((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l, l]; });
    const wsp = (e, g) => { if (e[0] * g[0] + e[1] * g[1] < lim) return e; const l = Math.sqrt((e[0] + g[0]) ** 2 + (e[1] + g[1]) ** 2); return [(e[0] + g[0]) / l, (e[1] + g[1]) / l]; };
    let droga = 0;
    for (let i = 0; i < n; i++) {
      const a = Q[i], b = Q[(i + 1) % n], e = E[i], na = wsp(e, E[(i + n - 1) % n]), nb = wsp(e, E[(i + 1) % n]);
      if (e[2] < 1e-6 || (a[1] < 1e-6 && b[1] < 1e-6)) continue;
      let p0 = -1, p1 = -1;
      for (let j = 0; j <= seg; j++) {
        const f = this.f + od + (doo - od) * j / seg, c = Math.cos(f), s = Math.sin(f), w = f * rMax;
        const q0 = this.v([a[0], a[1] * c, a[1] * s], [na[0], na[1] * c, na[1] * s], droga, w, a), q1 = this.v([b[0], b[1] * c, b[1] * s], [nb[0], nb[1] * c, nb[1] * s], droga + e[2], w, b);
        if (j) { if (a[1] > 1e-6) this.tri(p0, q0, p1); if (b[1] > 1e-6) this.tri(q0, q1, p1); }
        p0 = q0; p1 = q1;
      }
      droga += e[2];
    }
    if (!pelny && o.konce !== false) {
      const T = ShapeUtils.triangulateShape(Q.map((q) => new Vector2(q[0], q[1])), []);
      for (const [f, zn] of [[this.f + od, -1], [this.f + doo, 1]]) {
        const c = Math.cos(f), s = Math.sin(f), N = [0, -s * zn, c * zn], b = Q.map((q) => this.v([q[0], q[1] * c, q[1] * s], N, q[0], q[1], q));
        for (const t of T) this.tri(b[t[0]], b[t[1]], b[t[2]]);
      }
    }
    return this;
  }
  /** Pierścień o prostokątnym przekroju ze ściętymi krawędziami. */
  obrecz(x0, x1, r0, r1, faza = 0.4, o = {}) {
    const f = Math.min(faza, (x1 - x0) / 2.2, (r1 - r0) / 2.2);
    return this.luk(f > 0 ? [[x0 + f, r0], [x1 - f, r0], [x1, r0 + f], [x1, r1 - f], [x1 - f, r1], [x0 + f, r1], [x0, r1 - f], [x0, r0 + f]] : [[x0, r0], [x1, r0], [x1, r1], [x0, r1]], o);
  }

  /** Płyta z obrysu wypukłego [[x, t], …] od promienia r0 do r1, z fazą górnych krawędzi. */
  plyta(P, r0, r1, faza = 0, o = {}) {
    if (this.detal) {
      let x0 = 1e9, x1 = -1e9, t0 = 1e9, t1 = -1e9;
      for (const q of P) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); t0 = Math.min(t0, q[1]); t1 = Math.max(t1, q[1]); }
      const b = [x1 - x0, t1 - t0, r1 - r0].sort((a, c) => a - c);
      if (b[2] < this.detal.plytka || b[1] < this.detal.plytka * 0.3) return this;
      faza = 0;
    }
    if (poleZnak(P) < 0) P = P.slice().reverse();
    const f = Math.min(faza, (r1 - r0) * 0.8), G = f > 0 ? zwez(P, f) : P, n = P.length;
    for (let i = 0; i < n; i++) {
      const a = P[i], b = P[(i + 1) % n], N = [b[1] - a[1], -(b[0] - a[0])], na = sub(this.P(N[0], N[1], 0), this.P(0, 0, 0));
      this.sciana([this.P(a[0], a[1], r0), this.P(b[0], b[1], r0), this.P(b[0], b[1], r1 - f), this.P(a[0], a[1], r1 - f)], na);
      if (f > 0) { const c = G[i], d = G[(i + 1) % n]; this.sciana([this.P(a[0], a[1], r1 - f), this.P(b[0], b[1], r1 - f), this.P(d[0], d[1], r1), this.P(c[0], c[1], r1)], add(norm(na), this.P(0, 0, 1))); }
    }
    this.sciana(G.map((q) => this.P(q[0], q[1], r1)), this.P(0, 0, 1));
    if (o.spod !== false) this.sciana(P.map((q) => this.P(q[0], q[1], r0)), this.P(0, 0, -1));
    return this;
  }
  klocek(x0, x1, t0, t1, r0, r1, faza = 0, o = {}) {
    const c = o.naroze || 0;
    return this.plyta(c ? [[x0 + c, t0], [x1 - c, t0], [x1, t0 + c], [x1, t1 - c], [x1 - c, t1], [x0 + c, t1], [x0, t1 - c], [x0, t0 + c]] : [[x0, t0], [x1, t0], [x1, t1], [x0, t1]], r0, r1, faza, o);
  }

  /** Walec albo stożek między punktami [x, t, r]. */
  walec(A, B, ra, rb = ra, o = {}) {
    if (this.detal) { if (Math.max(ra, rb) < this.detal.walec) return this; o = { ...o, seg: Math.max(5, Math.round((o.seg || 12) * this.detal.seg)) }; }
    const a = this.P(...A), b = this.P(...B), d = norm(sub(b, a)), L = Math.sqrt(dot(sub(b, a), sub(b, a))), u = norm(cross(Math.abs(d[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0], d)), w = cross(d, u);
    const n = o.seg || 12, sk = (ra - rb) / (L || 1), E = [];
    for (let i = 0; i <= n; i++) { const f = i / n * TAU; E.push(add(mul(u, Math.cos(f)), mul(w, Math.sin(f)))); }
    let p0 = -1, p1 = -1;
    for (let i = 0; i <= n; i++) {
      const N = norm(add(E[i], mul(d, sk))), v = i / n * TAU * Math.max(ra, rb), q0 = this.v(add(a, mul(E[i], ra)), N, 0, v), q1 = this.v(add(b, mul(E[i], rb)), N, L, v);
      if (i) { this.tri(p0, q0, p1); this.tri(q0, q1, p1); }
      p0 = q0; p1 = q1;
    }
    if (o.konce !== false) for (const [c, r, zn] of [[a, ra, -1], [b, rb, 1]]) if (r > 1e-6) this.sciana(E.slice(0, n).map((e) => add(c, mul(e, r))), mul(d, zn));
    return this;
  }
  /** Rura po gładkiej krzywej przez punkty XYZ (podaj `P(...)` albo `biegun(...)`). */
  rura(pkt, r, o = {}) {
    if (this.detal) {
      if (r < this.detal.rura) return this;
      o = { ...o, seg: Math.max(5, Math.round((o.seg || 8) * this.detal.seg)), odcinki: Math.max(2, Math.round((o.odcinki || 5) * this.detal.seg)) };
      if (o.petla) { const co = Math.max(1, Math.round(this.detal.krok)); pkt = pkt.filter((_, i) => i % co === 0); }
    }
    const n = pkt.length, ile = o.odcinki || 5, C = [], seg = o.seg || 8;
    if (o.petla) for (let i = 0; i < n; i++) C.push(pkt[i]);
    else {
      const g = (i) => pkt[Math.min(n - 1, Math.max(0, i))];
      for (let i = 0; i < n - 1; i++) for (let k = 0; k < ile; k++) {
        const t = k / ile, a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2), q = [0, 0, 0];
        for (let m = 0; m < 3; m++) q[m] = 0.5 * (2 * b[m] + (c[m] - a[m]) * t + (2 * a[m] - 5 * b[m] + 4 * c[m] - d[m]) * t * t + (3 * b[m] - a[m] - 3 * c[m] + d[m]) * t * t * t);
        C.push(q);
      }
      C.push(pkt[n - 1]);
    }
    const m = C.length, wokol = !!o.petla;
    let u = null, pop = null, droga = 0;
    for (let i = 0; i <= (wokol ? m : m - 1); i++) {
      const c = C[i % m], d = norm(sub(wokol ? C[(i + 1) % m] : C[Math.min(m - 1, i + 1)], wokol ? C[(i + m - 1) % m] : C[Math.max(0, i - 1)]));
      u = u ? norm(sub(u, mul(d, dot(u, d)))) : norm(cross(Math.abs(d[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0], d));
      const w = cross(d, u), wier = [];
      if (i) { const q = sub(c, C[(i - 1) % m]); droga += Math.sqrt(dot(q, q)); }
      for (let k = 0; k <= seg; k++) { const f = k / seg * TAU, e = add(mul(u, Math.cos(f)), mul(w, Math.sin(f))); wier.push(this.v(add(c, mul(e, r)), e, droga, k / seg * TAU * r)); }
      if (pop) for (let k = 0; k < seg; k++) { this.tri(pop[k], pop[k + 1], wier[k]); this.tri(pop[k + 1], wier[k + 1], wier[k]); }
      pop = wier;
    }
    return this;
  }
  /** Łeb śruby sześciokątnej: `os` 'r' (na obwodzie) albo 'x' (na czole). */
  sruba(x, t, r, s, h, os = 'r') { return os === 'r' ? this.walec([x, t, r], [x, t, r + h], s, s * 0.86, { seg: 6 }) : this.walec([x, t, r], [x + h, t, r], s, Math.abs(s * 0.86), { seg: 6 }); }

  /**
   * PŁAT: wygięta blacha od x0 do x1 (d = 0…1), pół szerokości `pol(d)`, promień `r(d)`, krzywizna wokół osi o promieniu `R`
   * (0 — płaska), grubość `g(d)` do środka. Płatki dyszy, przesłony, łuski.
   */
  plat({ x0, x1, pol, r, g, R = 0, nx = 6, nt = 4 }) {
    if (this.detal) { nx = Math.max(2, Math.round(nx * this.detal.seg * 0.8)); nt = Math.max(1, Math.round(nt * this.detal.seg * 0.7)); }
    const L = x1 - x0, siatka = (w) => {
      const S = [];
      for (let i = 0; i <= nx; i++) { const d = i / nx, W = []; for (let j = 0; j <= nt; j++) { const t = (j / nt * 2 - 1) * pol(d), rr = r(d) - w * g(d); W.push(this.P(x0 + L * d, t, R ? rr - R + Math.sqrt(Math.max(0, R * R - t * t)) : rr)); } S.push(W); }
      return S;
    };
    const Z = siatka(0), W = siatka(1), os = this.P(0, 0, 1);
    for (const [S, zn] of [[Z, 1], [W, -1]]) {
      const I = S.map((w, i) => w.map((p, j) => {
        const a = sub(S[Math.min(nx, i + 1)][j], S[Math.max(0, i - 1)][j]), b = sub(w[Math.min(nt, j + 1)], w[Math.max(0, j - 1)]);
        let N = cross(a, b);
        N = dot(N, N) < 1e-9 ? mul(os, zn) : norm(N);
        if (dot(N, os) * zn < 0) N = mul(N, -1);
        return this.v(p, N, L * i / nx, (j / nt * 2 - 1) * pol(i / nx));
      }));
      for (let i = 0; i < nx; i++) for (let j = 0; j < nt; j++) { this.tri(I[i][j], I[i + 1][j], I[i][j + 1]); this.tri(I[i + 1][j], I[i + 1][j + 1], I[i][j + 1]); }
    }
    const srodek = this.P((x0 + x1) / 2, 0, r(0.5));
    const bok = (a, b, c, d) => { const s = mul(add(add(a, b), add(c, d)), 0.25); this.sciana([a, b, c, d], sub(s, srodek)); };
    for (let i = 0; i < nx; i++) { bok(Z[i][0], Z[i + 1][0], W[i + 1][0], W[i][0]); bok(Z[i][nt], Z[i + 1][nt], W[i + 1][nt], W[i][nt]); }
    for (let j = 0; j < nt; j++) { bok(Z[0][j], Z[0][j + 1], W[0][j + 1], W[0][j]); if (pol(1) > 1e-3) bok(Z[nx][j], Z[nx][j + 1], W[nx][j + 1], W[nx][j]); }
    return this;
  }

  // ------------------------------------------------------------------------------------------ kształty płaskiego silnika
  // Oś X ku rufie, wysokość Y, szerokość Z. W układzie `kat(0)` punkt P(x, t, r) to [x, y = r, z = t], w `kat(π)` lustro dla dolnej połowy.

  /** Obwód zaokrąglonego prostokąta (pół wysokości, pół szerokości, promień rogu): [y, z, normalna y, normalna z, droga]. */
  static obwod(hy, hz, rog, segRog = 6, krok = 18) {
    const S = [], a = hy - rog, b = hz - rog;
    for (const [cy, cz, f0] of [[a, b, 0], [a, -b, -Math.PI / 2], [-a, -b, -Math.PI], [-a, b, -1.5 * Math.PI]]) for (let i = 0; i <= segRog; i++) { const f = f0 + Math.PI / 2 - i / segRog * Math.PI / 2; S.push([cy + rog * Math.cos(f), cz + rog * Math.sin(f), Math.cos(f), Math.sin(f)]); }
    const W = [];
    for (let i = 0; i < S.length; i++) { const p = S[i], q = S[(i + 1) % S.length], l = Math.sqrt((q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2), n = Math.max(1, Math.ceil(l / krok)); for (let k = 0; k < n; k++) W.push([p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n, p[2], p[3]]); }
    let d = 0; for (let i = 0; i < W.length; i++) { const q = W[(i + 1) % W.length]; W[i].push(d); d += Math.sqrt((q[0] - W[i][0]) ** 2 + (q[1] - W[i][1]) ** 2); }
    W.dlugosc = d;
    return W;
  }
  /** Zamknięty przekrój [[x, odsunięcie na zewnątrz], …] obiegnięty wzdłuż obwodu (cewki, ramy). */
  obiegnij(P, S, o = {}) {
    if (poleZnak(P) < 0) P = P.slice().reverse();
    const n = P.length, m = S.length, lim = Math.cos((o.gladko ?? 32) * Math.PI / 180);
    const E = P.map((a, i) => { const b = P[(i + 1) % n], l = Math.sqrt((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l, l]; });
    const wsp = (e, g) => { if (e[0] * g[0] + e[1] * g[1] < lim) return e; const l = Math.sqrt((e[0] + g[0]) ** 2 + (e[1] + g[1]) ** 2); return [(e[0] + g[0]) / l, (e[1] + g[1]) / l]; };
    let dr = 0;
    for (let i = 0; i < n; i++) {
      const a = P[i], b = P[(i + 1) % n], e = E[i], na = wsp(e, E[(i + n - 1) % n]), nb = wsp(e, E[(i + 1) % n]);
      let p0 = -1, p1 = -1;
      for (let j = 0; j <= m; j++) {
        const s = S[j % m], w = j === m ? S.dlugosc : s[4], q0 = this.v([a[0], s[0] + s[2] * a[1], s[1] + s[3] * a[1]], [na[0], na[1] * s[2], na[1] * s[3]], dr, w, a), q1 = this.v([b[0], s[0] + s[2] * b[1], s[1] + s[3] * b[1]], [nb[0], nb[1] * s[2], nb[1] * s[3]], dr + e[2], w, b);
        if (j) { this.tri(p0, q0, p1); this.tri(q0, q1, p1); }
        p0 = q0; p1 = q1;
      }
      dr += e[2];
    }
    return this;
  }
  /** Kanał o przekroju zaokrąglonego prostokąta: stacje [[x, hy, hz, rog], …], grubość ściany `g`; od środka i od zewnątrz. */
  kanal(St, g, o = {}) {
    const R = St.map(([, hy, hz, rog]) => Kreator.obwod(hy, hz, rog, o.segRog || 5, 1e9)), m0 = R[0].length;
    const podzial = R.map((S) => { const W = []; for (let i = 0; i < m0; i++) { const p = S[i], q = S[(i + 1) % m0], prosto = i % ((o.segRog || 5) + 1) === (o.segRog || 5), n = prosto ? (o.proste || 8) : 1; for (let k = 0; k < n; k++) W.push([p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n, p[2], p[3]]); } return W; });
    const m = podzial[0].length, pkt = (i, j, w) => { const s = podzial[i][j % m]; return [St[i][0], s[0] + s[2] * w, s[1] + s[3] * w]; };
    for (const [w, zn] of [[0, -1], [g, 1]]) {
      const I = podzial.map((S, i) => Array.from({ length: m + 1 }, (_, j) => {
        const u = sub(pkt(Math.min(St.length - 1, i + 1), j, w), pkt(Math.max(0, i - 1), j, w)), z = [0, -podzial[i][j % m][3], podzial[i][j % m][2]];
        let N = norm(cross(u, z));
        if (N[1] * podzial[i][j % m][2] + N[2] * podzial[i][j % m][3] < 0) N = mul(N, -1);
        const p = pkt(i, j, w);
        return this.v(p, mul(N, zn), St[i][0], j / m * 600, [St[i][0], w]);
      }));
      for (let i = 0; i + 1 < St.length; i++) for (let j = 0; j < m; j++) { this.tri(I[i][j], I[i + 1][j], I[i][j + 1]); this.tri(I[i + 1][j], I[i + 1][j + 1], I[i][j + 1]); }
    }
    for (const [i, zn] of [[0, -1], [St.length - 1, 1]]) for (let j = 0; j < m; j++) this.sciana([pkt(i, j, 0), pkt(i, j + 1, 0), pkt(i, j + 1, g), pkt(i, j, g)], [zn, 0, 0]);
    return this;
  }
  /** Pełna płyta w poprzek osi (zaokrąglony prostokąt) od x0 do x1. */
  tarcza(x0, x1, hy, hz, rog, faza = 0) {
    const S = Kreator.obwod(hy, hz, rog, 5, 1e9), n = S.length, T = (x, w) => S.map((s) => [x, s[0] - s[2] * w, s[1] - s[3] * w]), A = T(x0, 0), B = T(x1 - faza, 0), C = T(x1, faza);
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, N = [0, S[i][2] + S[j][2], S[i][3] + S[j][3]]; this.sciana([A[i], A[j], B[j], B[i]], N); if (faza) this.sciana([B[i], B[j], C[j], C[i]], add(norm(N), [1, 0, 0])); }
    this.sciana(A, [-1, 0, 0]); this.sciana(C, [1, 0, 0]);
    return this;
  }
  /** Przekrój [[x, r], …] (może być wklęsły) wyciągnięty w poprzek od t0 do t1. */
  wyciagnij(P, t0, t1, o = {}) {
    if (poleZnak(P) < 0) P = P.slice().reverse();
    const n = P.length, lim = Math.cos((o.gladko ?? 32) * Math.PI / 180), ile = Math.max(1, Math.ceil((t1 - t0) / (o.dt || 1e9)));
    const E = P.map((a, i) => { const b = P[(i + 1) % n], l = Math.sqrt((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l, l]; });
    const wsp = (e, g) => { if (e[0] * g[0] + e[1] * g[1] < lim) return e; const l = Math.sqrt((e[0] + g[0]) ** 2 + (e[1] + g[1]) ** 2); return [(e[0] + g[0]) / l, (e[1] + g[1]) / l]; }, kier = (e) => sub(this.P(e[0], 0, e[1]), this.P(0, 0, 0));
    let dr = 0;
    for (let i = 0; i < n; i++) {
      const a = P[i], b = P[(i + 1) % n], na = kier(wsp(E[i], E[(i + n - 1) % n])), nb = kier(wsp(E[i], E[(i + 1) % n]));
      let p0 = -1, p1 = -1;
      for (let j = 0; j <= ile; j++) { const t = t0 + (t1 - t0) * j / ile, q0 = this.v(this.P(a[0], t, a[1]), na, dr, t, a), q1 = this.v(this.P(b[0], t, b[1]), nb, dr + E[i][2], t, b); if (j) { this.tri(p0, q0, p1); this.tri(q0, q1, p1); } p0 = q0; p1 = q1; }
      dr += E[i][2];
    }
    const T = ShapeUtils.triangulateShape(P.map((q) => new Vector2(q[0], q[1])), []);
    for (const [t, zn] of [[t0, -1], [t1, 1]]) { const N = sub(this.P(0, zn, 0), this.P(0, 0, 0)), b = P.map((q) => this.v(this.P(q[0], t, q[1]), N, q[0], q[1], q)); for (const q of T) this.tri(b[q[0]], b[q[1]], b[q[2]]); }
    return this;
  }
  /** Wycinek pierścienia wokół zawiasu (cx, cr) w płaszczyźnie x–r jako przekrój do `wyciagnij`: kąty w stopniach od osi X. */
  static wycinek(cx, cr, r0, r1, a0, a1, seg = 12) {
    const P = [], k = Math.PI / 180, pk = (r, a) => [cx + r * Math.cos(a * k), cr + r * Math.sin(a * k)];
    for (let i = 0; i <= seg; i++) P.push(pk(r1, a0 + (a1 - a0) * i / seg));
    for (let i = seg; i >= 0; i--) P.push(pk(r0, a0 + (a1 - a0) * i / seg));
    return P;
  }

  // ------------------------------------------------------------------------------------------ AO
  /** Zasłonięcie otoczenia z siatki sześcianów (bok `b`) w pozie wyjściowej: `ile` promieni na wierzchołek do `zasieg`. */
  policzAO({ b = 1.6, ile = 26, zasieg = 46 } = {}) {
    const P = this.pos, I = this.idx, mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
    for (let i = 0; i < P.length; i++) { const k = i % 3; if (P[i] < mn[k]) mn[k] = P[i]; if (P[i] > mx[k]) mx[k] = P[i]; }
    const o = mn.map((v) => v - 2 * b), D = mx.map((v, k) => Math.ceil((v - o[k]) / b) + 3), W = new Uint8Array(D[0] * D[1] * D[2]);
    for (let i = 0; i < I.length; i += 3) {
      const a = I[i] * 3, c = I[i + 1] * 3, d = I[i + 2] * 3, dl = (p, q) => Math.sqrt((P[p] - P[q]) ** 2 + (P[p + 1] - P[q + 1]) ** 2 + (P[p + 2] - P[q + 2]) ** 2);
      const n = Math.max(1, Math.ceil(Math.max(dl(a, c), dl(a, d), dl(c, d)) / (b * 0.7)));
      for (let u = 0; u <= n; u++) for (let w = 0; w <= n - u; w++) {
        const x = u / n, y = w / n, z = 1 - x - y;
        const ix = ((P[a] * z + P[c] * x + P[d] * y - o[0]) / b) | 0, iy = ((P[a + 1] * z + P[c + 1] * x + P[d + 1] * y - o[1]) / b) | 0, iz = ((P[a + 2] * z + P[c + 2] * x + P[d + 2] * y - o[2]) / b) | 0;
        W[(iz * D[1] + iy) * D[0] + ix] = 1;
      }
    }
    const K = [];
    for (let i = 0; i < ile * 2; i++) { const z = 1 - (2 * i + 1) / (2 * ile), f = i * 2.399963, s = Math.sqrt(1 - z * z); K.push([s * Math.cos(f), s * Math.sin(f), z]); }
    const N = this.nrm, S = this.st, pamiec = new Map();
    for (let i = 0; i < P.length; i += 3) {
      const klucz = `${P[i].toFixed(1)},${P[i + 1].toFixed(1)},${P[i + 2].toFixed(1)},${N[i].toFixed(1)},${N[i + 1].toFixed(1)},${N[i + 2].toFixed(1)}`;
      let ao = pamiec.get(klucz);
      if (ao === undefined) {
        let sw = 0, ww = 0;
        for (const k of K) {
          const c = k[0] * N[i] + k[1] * N[i + 1] + k[2] * N[i + 2];
          if (c <= 0.05) continue;
          ww += c;
          let t = b * 1.9, wolne = 1;
          for (; t < zasieg; t += b * 0.95) {
            const x = ((P[i] + N[i] * b * 0.9 + k[0] * t - o[0]) / b) | 0, y = ((P[i + 1] + N[i + 1] * b * 0.9 + k[1] * t - o[1]) / b) | 0, z = ((P[i + 2] + N[i + 2] * b * 0.9 + k[2] * t - o[2]) / b) | 0;
            if (x < 0 || y < 0 || z < 0 || x >= D[0] || y >= D[1] || z >= D[2]) break;
            if (W[(z * D[1] + y) * D[0] + x]) { wolne = 0.55 * (t / zasieg); break; }
          }
          sw += c * wolne;
        }
        pamiec.set(klucz, ao = ww > 0 ? sw / ww : 1);
      }
      S[i / 3 * 4 + 3] = ao;
    }
    return this;
  }
  dane() {
    const n = this.pos.length / 3;
    return { position: Float32Array.from(this.pos), normal: Float32Array.from(this.nrm), uv: Float32Array.from(this.uv), aCz: Float32Array.from(this.cz), aStan: Float32Array.from(this.st),
      index: n > 65535 ? Uint32Array.from(this.idx) : Uint16Array.from(this.idx), wierzcholkow: n, trojkatow: this.idx.length / 3 };
  }
}
