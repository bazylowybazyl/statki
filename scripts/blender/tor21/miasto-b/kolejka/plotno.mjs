// WIELKA KOLEJKA · płótno na procesorze: rasteryzacja trójkątów z testem głębi, nadpróbkowanie, poświata i krzywa tonów jak w grze (ACES), PNG.
// Służy podglądom modeli (`podglad.mjs`) i kadrom gry bez karty (`scripts/miastoB-kolejka-rysunek.mjs`).
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';

export function kamera({ oko, cel, gora = [0, 0, 1], fov = 50, w, h }) {
  const n = (v) => { const d = Math.hypot(...v); return v.map((x) => x / d); }, k = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const p = n([0, 1, 2].map((i) => cel[i] - oko[i])), r = n(k(p, gora)), u = k(r, p), f = h / 2 / Math.tan(fov * Math.PI / 360);
  return { oko, p, r, u, f, w, h, fov };
}

/** `cieniuj(px, wy)`: px = { x, y, z (względem oka), nx, ny, nz, a: Float64Array atrybutów }, wy = [r, g, b]. */
export class Plotno {
  constructor(w, h, ss = 2) { this.w = w; this.h = h; this.ss = ss; this.W = w * ss; this.H = h * ss; this.kol = new Float32Array(this.W * this.H * 3); this.gl = new Float32Array(this.W * this.H).fill(Infinity); }
  tlo(f) { const { W, H, kol } = this, o = [0, 0, 0]; for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i += 3) { f(x / this.ss, y / this.ss, o); kol[i] = o[0]; kol[i + 1] = o[1]; kol[i + 2] = o[2]; } }

  /** V — Float64Array n × (3 + A): punkt względem oka w osiach świata i A atrybutów (pierwsze trzy to normalna). Trójkąty po trzy. */
  trojkaty(cam, V, A, ile, cieniuj, { odTylu = false, dodaj = false } = {}) {
    const { W, H, kol, gl, ss } = this, S = 3 + A, f = cam.f * ss, cx = W / 2, cy = H / 2, blisko = .5, wie = new Float64Array(4 * S * 2), px = { x: 0, y: 0, z: 0, a: new Float64Array(A), d: 0, piksel: 0 }, wy = [0, 0, 0]; let narys = 0;
    const [rx, ry, rz] = cam.r, [ux, uy, uz] = cam.u, [qx, qy, qz] = cam.p, E = [new Float64Array(S), new Float64Array(S), new Float64Array(S), new Float64Array(S), new Float64Array(S), new Float64Array(S)], gle = new Float64Array(6);
    for (let t = 0; t < ile; t++) {
      const o = t * 3 * S; let n = 0; const d = [0, 0, 0];
      for (let k = 0; k < 3; k++) { const i = o + k * S; d[k] = V[i] * qx + V[i + 1] * qy + V[i + 2] * qz; }
      if (d[0] < blisko && d[1] < blisko && d[2] < blisko) continue;
      for (let k = 0; k < 3; k++) {                                         // przycięcie bliską płaszczyzną
        const l = (k + 1) % 3, i = o + k * S, j = o + l * S;
        if (d[k] >= blisko) { for (let q = 0; q < S; q++) E[n][q] = V[i + q]; gle[n++] = d[k]; }
        if ((d[k] >= blisko) !== (d[l] >= blisko)) { const m = (blisko - d[k]) / (d[l] - d[k]); for (let q = 0; q < S; q++) E[n][q] = V[i + q] + (V[j + q] - V[i + q]) * m; gle[n++] = blisko; }
      }
      for (let k = 1; k + 1 < n; k++) {
        const P = [E[0], E[k], E[k + 1]], D = [gle[0], gle[k], gle[k + 1]], X = [0, 0, 0], Y = [0, 0, 0];
        for (let i = 0; i < 3; i++) { const v = P[i], s = f / D[i]; X[i] = cx + (v[0] * rx + v[1] * ry + v[2] * rz) * s; Y[i] = cy - (v[0] * ux + v[1] * uy + v[2] * uz) * s; }
        let pole = (X[1] - X[0]) * (Y[2] - Y[0]) - (Y[1] - Y[0]) * (X[2] - X[0]); if (pole > 0 && !odTylu) continue; if (Math.abs(pole) < 1e-9) continue;      // oś Y w dół: przód ma pole ujemne
        const x0 = Math.max(0, Math.floor(Math.min(...X))), x1 = Math.min(W - 1, Math.ceil(Math.max(...X))), y0 = Math.max(0, Math.floor(Math.min(...Y))), y1 = Math.min(H - 1, Math.ceil(Math.max(...Y))); if (x0 > x1 || y0 > y1) continue; narys++;
        const w0 = 1 / D[0], w1 = 1 / D[1], w2 = 1 / D[2], ip = 1 / pole;
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
          const sx = x + .5, sy = y + .5, b1 = ((sx - X[0]) * (Y[2] - Y[0]) - (sy - Y[0]) * (X[2] - X[0])) * ip, b2 = ((X[1] - X[0]) * (sy - Y[0]) - (Y[1] - Y[0]) * (sx - X[0])) * ip, b0 = 1 - b1 - b2;
          if (b0 < -1e-9 || b1 < -1e-9 || b2 < -1e-9) continue;
          const iw = b0 * w0 + b1 * w1 + b2 * w2, dd = 1 / iw, i = y * W + x; if (dd >= gl[i]) continue;
          const c0 = b0 * w0 * dd, c1 = b1 * w1 * dd, c2 = b2 * w2 * dd;
          px.x = P[0][0] * c0 + P[1][0] * c1 + P[2][0] * c2; px.y = P[0][1] * c0 + P[1][1] * c1 + P[2][1] * c2; px.z = P[0][2] * c0 + P[1][2] * c1 + P[2][2] * c2; for (let q = 0; q < A; q++) px.a[q] = P[0][q + 3] * c0 + P[1][q + 3] * c1 + P[2][q + 3] * c2; px.d = dd; px.piksel = dd / f; px.sx = x; px.sy = y;
          const k3 = cieniuj(px, wy); if (k3 === false) continue;
          if (dodaj) { kol[3 * i] = kol[3 * i] * (k3 ?? 1) + wy[0]; kol[3 * i + 1] = kol[3 * i + 1] * (k3 ?? 1) + wy[1]; kol[3 * i + 2] = kol[3 * i + 2] * (k3 ?? 1) + wy[2]; } else { gl[i] = dd; kol[3 * i] = wy[0]; kol[3 * i + 1] = wy[1]; kol[3 * i + 2] = wy[2]; }
        }
      }
    }
    return narys;
  }

  /** Poświata (próg 0,9) i krzywa tonów; zwraca RGB 8 bitów. `ekspozycja` jak w grze 1. */
  obraz({ poswiata = .55, ekspozycja = 1 } = {}) {
    const { w, h, ss, W, kol } = this, C = new Float32Array(w * h * 3), q = 1 / (ss * ss);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) { let s = 0; for (let j = 0; j < ss; j++) for (let i = 0; i < ss; i++) s += Math.min(30, kol[3 * ((y * ss + j) * W + x * ss + i) + c]); C[3 * (y * w + x) + c] = s * q; }
    if (poswiata > 0) {
      let a = 4; const w4 = Math.ceil(w / a), h4 = Math.ceil(h / a), B = new Float32Array(w4 * h4 * 3);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = 3 * (y * w + x), j = 3 * ((y / a | 0) * w4 + (x / a | 0)), l = Math.max(C[i], C[i + 1], C[i + 2]), k = l > .9 ? (l - .9) / l / 16 : 0; B[j] += C[i] * k; B[j + 1] += C[i + 1] * k; B[j + 2] += C[i + 2] * k; }
      const suma = new Float32Array(w4 * h4 * 3), rozm = (r) => { const T = new Float32Array(B.length), U = new Float32Array(B.length), g = []; let s = 0; for (let i = -3 * r; i <= 3 * r; i++) { const v = Math.exp(-i * i / (2 * r * r)); g.push(v); s += v; }
        for (let y = 0; y < h4; y++) for (let x = 0; x < w4; x++) for (let i = -3 * r; i <= 3 * r; i++) { const X = Math.min(w4 - 1, Math.max(0, x + i)), v = g[i + 3 * r] / s; for (let c = 0; c < 3; c++) T[3 * (y * w4 + x) + c] += B[3 * (y * w4 + X) + c] * v; }
        for (let y = 0; y < h4; y++) for (let x = 0; x < w4; x++) for (let i = -3 * r; i <= 3 * r; i++) { const Y = Math.min(h4 - 1, Math.max(0, y + i)), v = g[i + 3 * r] / s; for (let c = 0; c < 3; c++) U[3 * (y * w4 + x) + c] += T[3 * (Y * w4 + x) + c] * v; } return U; };
      for (const [r, m] of [[1, .5], [3, .3], [9, .2]]) { const U = rozm(r); for (let i = 0; i < suma.length; i++) suma[i] += U[i] * m; }
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const fx = Math.min(w4 - 1.001, Math.max(0, (x + .5) / a - .5)), fy = Math.min(h4 - 1.001, Math.max(0, (y + .5) / a - .5)), X = fx | 0, Y = fy | 0, u = fx - X, v = fy - Y, X1 = Math.min(w4 - 1, X + 1), Y1 = Math.min(h4 - 1, Y + 1); for (let c = 0; c < 3; c++) C[3 * (y * w + x) + c] += poswiata * 1.6 * ((suma[3 * (Y * w4 + X) + c] * (1 - u) + suma[3 * (Y * w4 + X1) + c] * u) * (1 - v) + (suma[3 * (Y1 * w4 + X) + c] * (1 - u) + suma[3 * (Y1 * w4 + X1) + c] * u) * v); }
    }
    const wy = new Uint8Array(w * h * 3), aces = (r, g, b) => {                  // ACESFilmic three: wejście × 1/0,6
      const k = ekspozycja / .6, R = r * k, G = g * k, Bb = b * k, a0 = .59719 * R + .35458 * G + .04823 * Bb, a1 = .076 * R + .90834 * G + .01566 * Bb, a2 = .0284 * R + .13383 * G + .83777 * Bb, m = (v) => (v * (v + .0245786) - .000090537) / (v * (.983729 * v + .4329510) + .238081), x = m(a0), y = m(a1), z = m(a2);
      return [1.60475 * x - .53108 * y - .07367 * z, -.10208 * x + 1.10813 * y - .00605 * z, -.00327 * x - .07276 * y + 1.07602 * z]; };
    for (let i = 0; i < w * h; i++) { const q3 = aces(C[3 * i], C[3 * i + 1], C[3 * i + 2]); for (let c = 0; c < 3; c++) { const v = Math.min(1, Math.max(0, q3[c])); wy[3 * i + c] = 255 * (v <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055) + .5; } }
    return wy;
  }
}

const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c; } return t; })();
export function zapiszPng(plik, rgb, w, h) {
  const kaw = (typ, d) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length, 0); b.write(typ, 4, 'latin1'); d.copy(b, 8); let c = 0xffffffff; for (let i = 4; i < 8 + d.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); b.writeUInt32BE((c ^ 0xffffffff) >>> 0, 8 + d.length); return b; };
  const s = Buffer.alloc(h * (w * 3 + 1)); for (let y = 0; y < h; y++) Buffer.from(rgb.buffer, rgb.byteOffset + y * w * 3, w * 3).copy(s, y * (w * 3 + 1) + 1);
  const n = Buffer.alloc(13); n.writeUInt32BE(w, 0); n.writeUInt32BE(h, 4); n[8] = 8; n[9] = 2;
  writeFileSync(plik, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), kaw('IHDR', n), kaw('IDAT', deflateSync(s, { level: 6 })), kaw('IEND', Buffer.alloc(0))]));
}
