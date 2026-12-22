// Zestaw do budowy brył Terra Novy: przeciąganie profilu po ramach, obrót wokół osi, płyty, płatki, wieże. Wszystko trafia
// do jednej siatki o wspólnym układzie wierzchołka (pozycja, normalna, uv w jednostkach ramy, `aPart`).
import { BufferAttribute, BufferGeometry, ShapeUtils, Vector2 } from 'three/webgpu';
import { RODZAJ } from './uklad.js';

const TAU = Math.PI * 2;
/** Obwód okrągłych brył zaokrąglamy do wielokrotności tej miary: wzory materiału domykają się bez szwu. */
export const OKRES = 0.016;
export const v3 = {
  dod: (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k],
  ode: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  il: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  x: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  dl: a => Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]),
  n: a => { const l = Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
};
export const kierunek = phi => [Math.cos(phi), 0, -Math.sin(phi)];
export const styczna = phi => [-Math.sin(phi), 0, -Math.cos(phi)];
export const GORA = [0, 1, 0];

/** Punkt profilu: x, y, rodzaj odcinka zaczynającego się w punkcie, { b: blask, g: gładkie przejście, p: parametr, v: 1 = v rośnie z y }. */
export const pt = (x, y, k = 0, o = {}) => ({ x, y, k, b: o.b ?? 0, g: !!o.g, p: o.p ?? 0, v: o.v ?? (k === RODZAJ.FASADA ? 1 : 0) });

/** Łuk profilu między kątami [stopnie], gładki. */
export function lukPt(cx, cy, rx, ry, od, doK, n, k, o = {}) {
  const w = [];
  for (let i = 0; i <= n; i++) {
    const a = (od + (doK - od) * i / n) * Math.PI / 180;
    w.push(pt(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, k, { ...o, g: i > 0 && i < n }));
  }
  return w;
}

export class Bryly {
  constructor(pojemnosc = 1 << 19) {
    this.v = 0; this.n = 0; this.max = pojemnosc;
    this.P = new Float32Array(pojemnosc * 3); this.N = new Float32Array(pojemnosc * 3);
    this.U = new Float32Array(pojemnosc * 2); this.A = new Float32Array(pojemnosc * 4);
    this.I = new Uint32Array(pojemnosc * 5);
  }
  _rosnij() {
    const wieksza = (a, n) => { const w = new a.constructor(n); w.set(a); return w; };
    this.max *= 2;
    this.P = wieksza(this.P, this.max * 3); this.N = wieksza(this.N, this.max * 3);
    this.U = wieksza(this.U, this.max * 2); this.A = wieksza(this.A, this.max * 4);
  }
  // Ziarno zapisujemy jako całe 0…256: ułamek po interpolacji drży i rozsypuje hasze okien.
  w(p, n, u, v, k, ziarno, par, blask) {
    if (this.v >= this.max) this._rosnij();
    const i = this.v++;
    this.P.set(p, i * 3); this.N.set(n, i * 3);
    this.U[i * 2] = u; this.U[i * 2 + 1] = v;
    const a = i * 4;
    this.A[a] = k; this.A[a + 1] = Math.round(ziarno * 256); this.A[a + 2] = par; this.A[a + 3] = blask;
    return i;
  }
  /** Trójkąt zwrócony zgodnie z normalną pierwszego wierzchołka. Zdegenerowane pomija. */
  t(a, b, c) {
    const P = this.P, N = this.N, A = a * 3, B = b * 3, C = c * 3;
    const ux = P[B] - P[A], uy = P[B + 1] - P[A + 1], uz = P[B + 2] - P[A + 2];
    const wx = P[C] - P[A], wy = P[C + 1] - P[A + 1], wz = P[C + 2] - P[A + 2];
    const x = uy * wz - uz * wy, y = uz * wx - ux * wz, z = ux * wy - uy * wx;
    if (x * x + y * y + z * z < 1e-22) return;
    if (this.n + 3 > this.I.length) { const w = new Uint32Array(this.I.length * 2); w.set(this.I); this.I = w; }
    const s = x * (N[A] + N[B] + N[C]) + y * (N[A + 1] + N[B + 1] + N[C + 1]) + z * (N[A + 2] + N[B + 2] + N[C + 2]);
    this.I[this.n++] = a; this.I[this.n++] = s >= 0 ? b : c; this.I[this.n++] = s >= 0 ? c : b;
  }
  /**
   * Profil przeciągnięty po ramach. `profil` — punkty `pt` (idąc wzdłuż profilu bryła jest po LEWEJ) albo funkcja
   * (indeks ramy) → punkty tej samej długości. Rama: { P, X, Y, s, Xn } (s — droga wzdłuż, staje się u; Xn — kierunek
   * normalnej, gdy X jest rozciągnięte). `pion` zamienia uv: u po obwodzie profilu, v po drodze (wieże: v to wysokość).
   */
  ciag(profil, ramy, { ziarno = 0, zamknij = false, denka = -1, pion = false } = {}) {
    const f = typeof profil === 'function' ? profil : () => profil;
    const m = ramy.length, wzor = f(0), odc = zamknij ? wzor.length : wzor.length - 1;
    const start = new Int32Array(odc);
    let poprz = null;
    for (let i = 0; i < m; i++) {
      const q = f(i), { P, X, Y, s } = ramy[i], Xn = ramy[i].Xn ?? X, nx = [], ny = [];
      let droga = 0;
      for (let j = 0; j < odc; j++) {
        const a = q[j], b = q[(j + 1) % q.length], dx = b.x - a.x, dy = b.y - a.y, l = Math.sqrt(dx * dx + dy * dy);
        // Odcinek ściśnięty do zera (pokład w przerwie tarasu) patrzy w górę.
        nx.push(l ? dy / l : 0); ny.push(l ? -dx / l : 1);
      }
      const biez = new Int32Array(odc * 2);
      for (let j = 0; j < odc; j++) {
        const a = q[j], b = q[(j + 1) % q.length], przed = (j + odc - 1) % odc, za = (j + 1) % odc;
        const dl = Math.sqrt((b.x - a.x) ** 2 + (b.y - a.y) ** 2), dol = Math.min(a.y, b.y);
        const wsp = [[a, przed, a.g && (j > 0 || zamknij), 0], [b, za, b.g && (j < odc - 1 || zamknij), 1]];
        for (let e = 0; e < 2; e++) {
          const [c, sasiad, gladko] = wsp[e];
          let ax = nx[j], ay = ny[j];
          if (gladko) {
            const x = ax + nx[sasiad], y = ay + ny[sasiad], l = Math.sqrt(x * x + y * y);
            // Na ostrzu ściany patrzą w przeciwne strony i średnia znika: zostaje własna normalna.
            if (l > 0.1) { ax = x / l; ay = y / l; }
          }
          const u = typeof s === 'function' ? s((a.x + b.x) / 2) : s;
          biez[j * 2 + e] = this.w(
            [P[0] + X[0] * c.x + Y[0] * c.y, P[1] + X[1] * c.x + Y[1] * c.y, P[2] + X[2] * c.x + Y[2] * c.y],
            [Xn[0] * ax + Y[0] * ay, Xn[1] * ax + Y[1] * ay, Xn[2] * ax + Y[2] * ay],
            pion ? droga + e * dl : u, pion ? s : a.v ? c.y - dol : e * dl, a.k, ziarno, a.p, e ? (b.b ?? 0) : a.b);
        }
        droga += dl;
      }
      if (poprz) for (let j = 0; j < odc; j++) {
        const a = poprz[j * 2], b = poprz[j * 2 + 1], c = biez[j * 2], d = biez[j * 2 + 1];
        this.t(a, b, c); this.t(b, d, c);
      }
      poprz = biez;
    }
    if (denka >= 0) for (const i of [0, m - 1]) {
      const { P, X, Y } = ramy[i], q = f(i), S = i ? ramy[m - 2] : ramy[1];
      const n = v3.n(v3.ode(P, S.P));
      this.wielokat(q.map(c => [c.x, c.y]), P, X, Y, n, denka, ziarno);
    }
    return this;
  }
  /** Bryła obrotowa: profil (promień, wysokość) wokół osi przez `srodek` wzdłuż Y. */
  obrot(profil, seg, { srodek = [0, 0, 0], od = 0, doK = TAU, ziarno = 0, X = null, Y = GORA, Z = null, kwadrat = 0, obrot = 0 } = {}) {
    const ramy = [], pelny = doK - od > TAU - 1e-6;
    for (let i = 0; i <= seg; i++) {
      const a = od + (doK - od) * i / seg, c = Math.cos(a), s = Math.sin(a);
      const kier = X ? [X[0] * c + Z[0] * s, X[1] * c + Z[1] * s, X[2] * c + Z[2] * s] : kierunek(a);
      let Xr = kier, Xn = null;
      if (kwadrat) {
        // Zaokrąglony kwadrat (superelipsa |x|^n + |z|^n = 1): promień i prawdziwa normalna.
        const o = a - obrot, co = Math.cos(o), si = Math.sin(o), n = kwadrat;
        const f = (Math.abs(co) ** n + Math.abs(si) ** n) ** (-1 / n);
        const gx = Math.abs(co) ** (n - 1) * Math.sign(co), gz = Math.abs(si) ** (n - 1) * Math.sign(si), an = Math.atan2(gz, gx) + obrot;
        Xr = kier.map(q => q * f);
        Xn = X ? [0, 1, 2].map(j => X[j] * Math.cos(an) + Z[j] * Math.sin(an)) : kierunek(an);
      }
      ramy.push({ P: srodek, X: Xr, Xn, Y, s: r => (pelny ? Math.max(1, Math.round(TAU * Math.abs(r) / OKRES)) * OKRES : TAU * Math.abs(r)) * a / TAU });
    }
    return this.ciag(profil, ramy, { ziarno });
  }
  /** Płaski wielokąt (także wklęsły) w układzie X, Y punktu P. */
  wielokat(obrys, P, X, Y, n, k, ziarno = 0, par = 0, blask = 0) {
    const pkt = obrys.map(q => new Vector2(q[0], q[1])), baza = this.v;
    for (const q of obrys) this.w([P[0] + X[0] * q[0] + Y[0] * q[1], P[1] + X[1] * q[0] + Y[1] * q[1], P[2] + X[2] * q[0] + Y[2] * q[1]], n, q[0], q[1], k, ziarno, par, blask);
    for (const [a, b, c] of ShapeUtils.triangulateShape(ShapeUtils.isClockWise(pkt) ? pkt.slice().reverse() : pkt, [])) {
      const m = i => baza + (ShapeUtils.isClockWise(pkt) ? pkt.length - 1 - i : i);
      this.t(m(a), m(b), m(c));
    }
    return this;
  }
  /** Płyta: wielokąt pogrubiony wzdłuż Z = X × Y o `grub`. Boki `kBok`, brzeg `kBrzeg`. */
  plyta(obrys, P, X, Y, grub, kBok, kBrzeg, { ziarno = 0, par = 0, blask = 0, gladki = false } = {}) {
    const Z = v3.n(v3.x(X, Y));
    for (const s of [1, -1]) this.wielokat(obrys, v3.dod(P, Z, s * grub / 2), X, Y, Z.map(q => q * s), kBok, ziarno, par, blask);
    let pole = 0;
    obrys.forEach((a, i) => { const b = obrys[(i + 1) % obrys.length]; pole += a[0] * b[1] - b[0] * a[1]; });
    const q = (pole > 0 ? obrys : obrys.slice().reverse()).map(a => pt(a[0], a[1], kBrzeg, { g: gladki, b: blask, v: 0 }));
    return this.ciag(q, [-1, 1].map(s => ({ P: v3.dod(P, Z, s * grub / 2), X, Y, s: s * grub / 2 })), { ziarno, zamknij: true });
  }
  /** Ramy wzdłuż łamanej: Y — „góra” profilu w punkcie (funkcja albo wektor), X = Y × kierunek biegu. */
  static ramy(punkty, gora) {
    let s = 0;
    return punkty.map((P, i) => {
      const a = punkty[Math.max(0, i - 1)], b = punkty[Math.min(punkty.length - 1, i + 1)], T = v3.n(v3.ode(b, a));
      if (i) s += v3.dl(v3.ode(P, punkty[i - 1]));
      const g = typeof gora === 'function' ? gora(i, P, T) : gora, X = v3.n(v3.x(g, T)), Y = v3.x(T, X);
      return { P, X, Y, s, T };
    });
  }
  /** Rura po łamanej. */
  rura(punkty, r, bok, k, { ziarno = 0, par = 0, blask = 0 } = {}) {
    const q = [];
    for (let i = 0; i < bok; i++) { const a = -i / bok * TAU; q.push(pt(Math.cos(-a) * r, Math.sin(-a) * r, k, { g: true, p: par, b: blask, v: 0 })); }
    return this.ciag(q, Bryly.ramy(punkty, (i, P, T) => Math.abs(T[1]) > 0.9 ? [1, 0, 0] : GORA), { ziarno, zamknij: true });
  }
  geometria(macierz = null) {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(this.P.slice(0, this.v * 3), 3));
    g.setAttribute('normal', new BufferAttribute(this.N.slice(0, this.v * 3), 3));
    g.setAttribute('uv', new BufferAttribute(this.U.slice(0, this.v * 2), 2));
    g.setAttribute('aPart', new BufferAttribute(this.A.slice(0, this.v * 4), 4));
    g.setIndex(new BufferAttribute(this.I.slice(0, this.n), 1));
    if (macierz) g.applyMatrix4(macierz);
    g.computeBoundingSphere();
    return g;
  }
}

/** Zaokrąglony prostokąt: punkty profilu od prawego dolnego rogu przeciwnie do zegara (bryła po lewej). */
export function zaokraglony(w, h, r, n, k, o = {}) {
  const q = [];
  for (const [sx, sy, od] of [[1, -1, -90], [1, 1, 0], [-1, 1, 90], [-1, -1, 180]])
    for (let i = 0; i <= n; i++) {
      const a = (od + 90 * i / n) * Math.PI / 180;
      q.push(pt(sx * (w / 2 - r) + Math.cos(a) * r, sy * (h / 2 - r) + Math.sin(a) * r, typeof k === 'function' ? k(sx, sy, i === n) : k, { ...o, g: true, v: 0 }));
    }
  return q;
}
