// FAKTURA SKAŁY lądu ringu: bloki o płaskich ścianach, spękania i ławice. Kafel ma oś v do góry, więc na ścianie ławice leżą poziomo.
// RG — nachylenie, B — odcień, A — pęknięcie. Powstaje raz przy wczytaniu (ok. 0,2 s).
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RGBAFormat, RepeatWrapping } from 'three/webgpu';
import { oddajDanePoWyslaniu } from '../tsl/kopiaCpu.js';

const N = 512;
function los(x, y, sol) {
  let a = Math.imul(x, 0x7feb352d) ^ Math.imul(y, 0x846ca68b) ^ Math.imul(sol, 0x9e3779b1);
  a = Math.imul(a ^ (a >>> 16), 0x45d9f3b); a = Math.imul(a ^ (a >>> 15), 0x2c1b3c6d);
  return ((a ^ (a >>> 16)) >>> 0) / 4294967296;
}
const gl = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Szum wartości o okresie całego kafla. */
function szum(u, v, k, sol) {
  const x = u * k, y = v * k, i = Math.floor(x), j = Math.floor(y), a = gl(0, 1, x - i), b = gl(0, 1, y - j), g = (p, q) => los(((i + p) % k + k) % k, ((j + q) % k + k) % k, sol);
  return (g(0, 0) * (1 - a) + g(1, 0) * a) * (1 - b) + (g(0, 1) * (1 - a) + g(1, 1) * a) * b - .5;
}
/** Bloki: najbliższy środek w siatce kx × ky, skośna ściana bloku i odległość od spękania. */
function bloki(u, v, kx, ky, sol, out) {
  const x = u * kx, y = v * ky, i = Math.floor(x), j = Math.floor(y); let d1 = 9, d2 = 9, ci = 0, cj = 0, ex = 0, ey = 0;
  for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) {
    const a = ((i + p) % kx + kx) % kx, b = ((j + q) % ky + ky) % ky, dx = x - i - p - .12 - .76 * los(a, b, sol), dy = y - j - q - .12 - .76 * los(a, b, sol + 1);
    // Bloki są kanciaste: miara pomiędzy kwadratem a kołem.
    const d = .55 * Math.max(Math.abs(dx), Math.abs(dy)) + .45 * Math.sqrt(dx * dx + dy * dy);
    if (d < d1) { d2 = d1; d1 = d; ci = a; cj = b; ex = dx; ey = dy; } else if (d < d2) d2 = d;
  }
  const kat = 2 * Math.PI * los(ci, cj, sol + 2), sila = .35 + .65 * los(ci, cj, sol + 3);
  out.skos = (ex * Math.cos(kat) + ey * Math.sin(kat)) * sila; out.ton = los(ci, cj, sol + 4) - .5; out.styk = d2 - d1;
}

export function fakturaSkaly() {
  const pole = new Float32Array(N * N), rgba = new Uint8Array(4 * N * N), A = {}, B = {}, C = {};
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N, i = y * N + x, w1 = szum(u, v, 5, 11), w2 = szum(u, v, 13, 12), w3 = szum(u, v, 37, 13), w4 = szum(u, v, 110, 14);
    const w5 = szum(u, v, 7, 16), w6 = szum(u, v, 23, 17), w7 = szum(u, v, 61, 18);
    const pu = u + w1 * .085 + w2 * .030 + w3 * .013 + w7 * .006, pv = v + w1 * .040 + w2 * .024 + w3 * .011 + w4 * .004;
    bloki(pu, pv, 4, 6, 21, A); bloki(pu + .3 + w6 * .02, pv, 11, 17, 31, B); bloki(pu, pv + .4, 37, 43, 41, C);
    // Ławice: dziewięć na kafel, każda inaczej gruba i inaczej wystaje. Miejscami są zatarte.
    const l = pv * 9 + szum(u, v, 3, 15) * .8, nl = ((Math.floor(l) % 9) + 9) % 9, tl = l - Math.floor(l), wyst = los(nl, 3, 51), widac = gl(-.32, .12, w5 + w6 * .5), polka = 1 - (1 - gl(0, .14 + .16 * los(nl, 5, 51), tl)) * widac;
    // Spękanie widać tylko miejscami: gdzie indziej bloki stykają się samym załamaniem ściany.
    const r1 = gl(-.10, .30, w2 + w5 * .8), r2 = gl(-.02, .34, w6 + w1 * .6), p1 = 1 - (1 - gl(.004, .055, A.styk)) * r1, p2 = 1 - (1 - gl(.006, .085, B.styk)) * r2, p3 = gl(.02, .26, C.styk), szczelina = Math.min(p1, .35 + .65 * p2);
    pole[i] = A.skos * 118 + B.skos * 40 + C.skos * 8 - (1 - p1) * 9 - (1 - p2) * 3.4 - (1 - p3) * .8 + polka * (4 + 9 * wyst) * widac - tl * (3 + 5 * wyst) * widac + w2 * 13 + w6 * 9 + w3 * 5.5 + w7 * 4 + w4 * 2.4;
    const b = .53 + A.ton * .13 + B.ton * .13 + C.ton * .09 + (wyst - .5) * .20 * widac - (1 - p1) * .26 - (1 - p2) * .15 - (1 - polka) * .15 + w4 * .20 + w7 * .16 + w2 * .16 + w5 * .10;
    rgba[4 * i + 2] = Math.max(0, Math.min(255, b * 255)); rgba[4 * i + 3] = 255 * (1 - szczelina);
  }
  const m = N - 1, bajt = (q) => Math.max(0, Math.min(255, (.5 + q) * 255));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x; rgba[4 * i] = bajt((pole[y * N + ((x + 1) & m)] - pole[y * N + ((x - 1) & m)]) * .075); rgba[4 * i + 1] = bajt((pole[((y + 1) & m) * N + x] - pole[((y - 1) & m) * N + x]) * .075);
  }
  const t = new DataTexture(rgba, N, N, RGBAFormat);
  t.name = 'Terra Nova: skała lądu'; t.generateMipmaps = true; t.wrapS = t.wrapT = RepeatWrapping; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.anisotropy = 4;
  oddajDanePoWyslaniu(t); t.needsUpdate = true;
  return t;
}
