// PRZEKROJE POLA KOLIZJI na tle trójkątów modeli: obrazek PNG do obejrzenia. Czerwone — bryła, szare do białego — wolne (prążek co 50 m),
// czarna linia — ściana pola (zero), zielone — prawdziwe trójkąty w płaszczyźnie przekroju.
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const CRC = Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
export function zapiszPng(plik, w, h, rgb) {
  const wiersze = Buffer.alloc((w * 3 + 1) * h); for (let y = 0; y < h; y++) Buffer.from(rgb.buffer, rgb.byteOffset + y * w * 3, w * 3).copy(wiersze, y * (w * 3 + 1) + 1);
  const kaw = (typ, d) => { const o = Buffer.alloc(12 + d.length); o.writeUInt32BE(d.length, 0); o.write(typ, 4, 'latin1'); d.copy(o, 8); o.writeUInt32BE(crc(o.subarray(4, 8 + d.length)), 8 + d.length); return o; };
  const g = Buffer.alloc(13); g.writeUInt32BE(w, 0); g.writeUInt32BE(h, 4); g[8] = 8; g[9] = 2;
  mkdirSync(dirname(plik), { recursive: true }); writeFileSync(plik, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), kaw('IHDR', g), kaw('IDAT', deflateSync(wiersze, { level: 6 })), kaw('IEND', Buffer.alloc(0))]));
}

/**
 * `f(x, y, z)` → metry. `os` — oś stała (0 lot, 1 bok, 2 góra) i jej wartość `c`, `okno` — [a0, a1, b0, b1] w dwóch pozostałych osiach
 * (pozioma: niższa oś, pionowa: wyższa). `trojkaty` — Float32Array × 9 w tych samych osiach.
 */
export function przekroj(plik, f, { os, c, okno, trojkaty = null, metrow = null, szer = 1600, punkty = [] }) {
  const [a0, a1, b0, b1] = okno, m = metrow ?? (a1 - a0) / szer, w = Math.round((a1 - a0) / m), h = Math.round((b1 - b0) / m), rgb = new Uint8Array(w * h * 3), D = new Float32Array(w * h), u = os === 0 ? 1 : 0, v = os === 2 ? 1 : 2, p = [0, 0, 0]; p[os] = c;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { p[u] = a0 + (i + .5) * m; p[v] = b1 - (j + .5) * m; D[i + w * j] = f(p[0], p[1], p[2]); }
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const d = D[i + w * j], o = 3 * (i + w * j); let k;
    if (d < 0) { const s = Math.max(0, 1 + d / 200); k = [150 + 90 * s, 60 + 70 * s, 50 + 60 * s]; } else { const s = Math.min(1, d / 400), pr = Math.floor(d / 50) & 1 ? 10 : 0; k = [255 - 60 * s - pr, 255 - 40 * s - pr, 255 - 15 * s - pr]; }
    if ((i + 1 < w && D[i + 1 + w * j] < 0 !== d < 0) || (j + 1 < h && D[i + w * (j + 1)] < 0 !== d < 0)) k = [0, 0, 0];
    rgb[o] = k[0]; rgb[o + 1] = k[1]; rgb[o + 2] = k[2];
  }
  const kreska = (x0, y0, x1, y1, kolor) => { const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)))); if (n > 8000) return; for (let q = 0; q <= n; q++) { const i = Math.floor(x0 + (x1 - x0) * q / n), j = Math.floor(y0 + (y1 - y0) * q / n); if (i >= 0 && j >= 0 && i < w && j < h) { const o = 3 * (i + w * j); rgb[o] = kolor[0]; rgb[o + 1] = kolor[1]; rgb[o + 2] = kolor[2]; } } };
  if (trojkaty) for (let o = 0; o < trojkaty.length; o += 9) {
    const s = [0, 3, 6].map((q) => trojkaty[o + q + os] - c); if ((s[0] > 0 && s[1] > 0 && s[2] > 0) || (s[0] < 0 && s[1] < 0 && s[2] < 0)) continue;
    const r = []; for (let e = 0; e < 3; e++) { const A = e, B = (e + 1) % 3; if ((s[A] > 0) === (s[B] > 0)) continue; const t = s[A] / (s[A] - s[B]), q = (k) => trojkaty[o + 3 * A + k] + (trojkaty[o + 3 * B + k] - trojkaty[o + 3 * A + k]) * t; r.push((q(u) - a0) / m, (b1 - q(v)) / m); }
    if (r.length === 4 && Math.max(r[0], r[2]) > -2000 && Math.min(r[0], r[2]) < w + 2000) kreska(r[0], r[1], r[2], r[3], [0, 150, 40]);
  }
  for (const [x, y, promien, kolor] of punkty) { const n = 80; for (let q = 0; q < n; q++) { const a = 2 * Math.PI * q / n, b = 2 * Math.PI * (q + 1) / n; kreska((x + promien * Math.cos(a) - a0) / m, (b1 - y - promien * Math.sin(a)) / m, (x + promien * Math.cos(b) - a0) / m, (b1 - y - promien * Math.sin(b)) / m, kolor ?? [30, 60, 220]); } }
  zapiszPng(plik, w, h, rgb); return { w, h };
}
