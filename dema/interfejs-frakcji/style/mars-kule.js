// MARS — planety mapy jako prawdziwe kule: powierzchnia z szumu wypiekana raz do małej mapy, światło od Słońca liczone w każdym pikselu tarczy.
import { granice } from './mars-rys.js';

const TW = 256, TH = 128;
const hasz = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647 ^ 98561); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function szum(x, y, z) { const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), a = x - X, b = y - Y, c = z - Z, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), w = c * c * (3 - 2 * c); let s = 0; for (let i = 0; i < 8; i++) { const p = i & 1, q = (i >> 1) & 1, r = i >> 2; s += hasz(X + p, Y + q, Z + r) * (p ? u : 1 - u) * (q ? v : 1 - v) * (r ? w : 1 - w); } return s; }
const fbm = (x, y, z, n = 5) => { let s = 0, a = .5, k = 0; for (let i = 0; i < n; i++) { s += a * szum(x, y, z); k += a; a *= .5; x = x * 2.03 + 7.1; y = y * 2.03 + 3.7; z = z * 2.03 + 1.9; } return s / k; };
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), st = (a, b, x) => { const t = granice((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** Rodzaj powierzchni: (x, y, z — kierunek na kuli, z = biegun) → [r, g, b]. */
const POW = {
  skala: (c, zr) => { const L = Array.from({ length: 46 }, (_, i) => { const a = hasz(i, zr, 1) * 6.283, z = hasz(i, zr, 2) * 2 - 1, r = Math.sqrt(1 - z * z); return [Math.cos(a) * r, Math.sin(a) * r, z, .05 + .2 * hasz(i, zr, 3) ** 3]; }); return (x, y, z) => { let v = .55 + .75 * fbm(x * 2.6 + zr, y * 2.6, z * 2.6); for (const k of L) { const d = Math.acos(granice(x * k[0] + y * k[1] + z * k[2], -1, 1)) / k[3]; if (d < 1.25) v *= d < .82 ? .74 : 1 + .3 * (1 - Math.abs(d - 1) / .25); } return c.map((q) => q * v); }; },
  mars: (c) => (x, y, z) => { const n = fbm(x * 2 + 4, y * 2, z * 2), m = fbm(x * 6, y * 6 + 3, z * 6); let w = mix([92, 40, 26], [226, 122, 70], st(.32, .66, n)); w = w.map((q) => q * (.75 + .5 * m)); return mix(w, [236, 226, 218], st(.86, .94, Math.abs(z) + .06 * (m - .5))); },
  ziemia: () => (x, y, z) => { const n = fbm(x * 1.7 + 2, y * 1.7 + 5, z * 1.7), m = fbm(x * 5, y * 5, z * 5), ch = fbm(x * 3 + 9, y * 3, z * 6); let w = mix([14, 44, 92], [30, 92, 140], st(.38, .53, n)); w = mix(w, mix([86, 92, 52], [150, 122, 84], m), st(.53, .55, n)); w = mix(w, [236, 240, 244], st(.84, .92, Math.abs(z))); return mix(w, [240, 242, 245], .85 * st(.54, .7, ch)); },
  chmury: (c) => (x, y, z) => { const t = fbm(x * 1.6, y * 1.6, z * 4 + 2 * fbm(x * 2, y * 2, z * 2)); return c.map((q) => q * (.72 + .5 * t)); },
  pasy: (c, zr, sila) => { const j = c.map((q) => Math.min(255, q * 1.22)), t = c.map((q, i) => q * [.74, .58, .46][i]); return (x, y, z) => { const f = fbm(x * 2.2, y * 2.2, z * 7 + zr), l = z * 7.5 + (f - .5) * 1.7, p = .5 + .5 * Math.sin(l * 2.1 + zr) * Math.cos(l * .83); let w = mix(t, j, .5 + (p - .5) * sila); if (zr === 1) { const a = Math.atan2(y, x), d = Math.hypot((a - .8) / .24, (z + .36) / .1); w = mix(w, [186, 74, 44], .9 * st(1, .75, d)); } return w; }; }
};
const rodzaj = (id, barwa) => { const c = rgb(barwa); return ({ mercury: () => POW.skala(c, 3), luna: () => POW.skala(c, 5), mars: () => POW.mars(c), earth: () => POW.ziemia(), venus: () => POW.chmury(c), jupiter: () => POW.pasy(c, 1, 1), saturn: () => POW.pasy(c, 2, .6), uranus: () => POW.pasy(c, 3, .16), neptune: () => POW.pasy(c, 4, .55) }[id] || (() => POW.skala(c, id.length + id.charCodeAt(1))))(); };
const POWIETRZE = { earth: [110, 170, 255], venus: [255, 226, 170], mars: [255, 150, 110], uranus: [170, 235, 240], neptune: [110, 150, 255], jupiter: [255, 214, 170], saturn: [255, 232, 180] };

export class Kule {
  constructor(dok) { this.dok = dok; this.mapy = new Map(); this.tarcze = new Map(); }
  _mapa(id, barwa) {
    let m = this.mapy.get(id); if (m) return m; m = new Uint8ClampedArray(TW * TH * 3); const f = rodzaj(id, barwa);
    for (let j = 0; j < TH; j++) { const la = ((j + .5) / TH - .5) * Math.PI, z = Math.sin(la), r = Math.cos(la); for (let i = 0; i < TW; i++) { const lo = i / TW * Math.PI * 2, w = f(Math.cos(lo) * r, Math.sin(lo) * r, z), k = (j * TW + i) * 3; m[k] = w[0]; m[k + 1] = w[1]; m[k + 2] = w[2]; } }
    this.mapy.set(id, m); return m;
  }
  /** Kula na kanwie: (x, y) środek, `r` px, `L` — kierunek do Słońca w osiach widoku [w prawo, w górę, ku oku], `k` — obrót mapy. */
  rysuj(g, id, barwa, x, y, r, L, k, spin) {
    const n = Math.max(8, Math.min(256, Math.ceil(r * 2 / 8) * 8)), T = this._mapa(id, barwa), pow = POWIETRZE[id]; let t = this.tarcze.get(id);
    if (!t || t.n !== n) { const c = this.dok.createElement('canvas'); c.width = c.height = n; const h = c.getContext('2d'); t = { n, c, h, d: h.createImageData(n, n) }; this.tarcze.set(id, t); }
    const D = t.d.data, R = n / 2 - .6, sp = spin / (Math.PI * 2);
    for (let j = 0, q = 0; j < n; j++) for (let i = 0; i < n; i++, q += 4) {
      const a = (i + .5 - n / 2) / R, b = -(j + .5 - n / 2) / R, d2 = a * a + b * b, kr = (1.0 - Math.sqrt(d2)) * R + .5; if (kr <= 0) { D[q + 3] = 0; continue; }
      const c = Math.sqrt(Math.max(0, 1 - d2)), bb = b * k.sk - c * k.ck, dz = b * k.ck + c * k.sk, dx = a * k.ca + bb * k.sa, dy = -a * k.sa + bb * k.ca;
      let u = Math.atan2(dy, dx) / (Math.PI * 2) + sp; u -= Math.floor(u); const v = Math.asin(granice(dz, -1, 1)) / Math.PI + .5, m = (Math.min(TH - 1, v * TH | 0) * TW + (u * TW | 0) % TW) * 3;
      const nl = a * L[0] + b * L[1] + c * L[2], s = granice(nl * 1.05 + .12, 0, 1), sw = .3 + .12 * c + .82 * Math.pow(s, .8), o = pow ? Math.pow(1 - c, 3) * granice(nl + .35, 0, 1) * .75 : 0;
      D[q] = T[m] * sw + (pow ? pow[0] * o : 0); D[q + 1] = T[m + 1] * sw + (pow ? pow[1] * o : 0); D[q + 2] = T[m + 2] * sw + (pow ? pow[2] * o : 0); D[q + 3] = granice(kr, 0, 1) * 255;
    }
    t.h.putImageData(t.d, 0, 0); g.drawImage(t.c, x - r, y - r, 2 * r, 2 * r);
    if (r > 5) { g.lineWidth = granice(r * .05, 1, 2); g.strokeStyle = 'rgba(255,226,212,.3)'; g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.stroke(); }   // cienka obwódka: nocna strona nie ginie w tle
  }
}
/** Kierunek świata → osie widoku mapy [w prawo, w górę, ku oku]. */
export const naWidok = (k, x, y, z) => { const b = x * k.sa + y * k.ca; return [x * k.ca - y * k.sa, b * k.sk + z * k.ck, -(b * k.ck - z * k.sk)]; };
export { hasz, szum };
