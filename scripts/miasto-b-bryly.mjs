// Budowle Palma Nova dla lotu: `node scripts/miasto-b-bryly.mjs` → assets/terra-nova/miasto-b/bryly.bin (pole odległości, kilkanaście sekund).
// Uruchom po zmianie zestawu (`eksport.py`); klej pisze w konsoli, gdy pole powstało z innego zestawu niż wczytany.
//
// Pole to metry do najbliższej ściany w oczkach po KR metrów planu (x, g, h), z uproszczonych brył (poziom 2) większych budowli na ich
// miejscach. Rzeczy ruchome, łodzie i drobne modele pomija. Plik: gzip, w nim { nagłówek JSON, '\n', bajty: metry / KROK, od najszybszej osi
// x, g, h, każdy wiersz x zapisany różnicami }.
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';
import { KATALOG, plikiZKatalogu, ukladTestowy } from './miastoB-scena.mjs';
import { STRIDE } from '../src/3d/miastoB/zestawPliki.js';
import { ustawEgzemplarze } from '../src/3d/miastoB/zestawListy.js';

const KR = 64, KROK = 4, OD = [-1100, -1300, -2240], DO = [38000, 11500, 2560], NAJMNIEJSZA = 45, GESTO = 26, [nx, ny, nz] = OD.map((v, i) => Math.round((DO[i] - v) / KR) + 1);
const U = ukladTestowy(), Z = await plikiZKatalogu(KATALOG), E = ustawEgzemplarze(Z.modele, Z.miejsca, U), P = new Uint16Array(Z.wierzcholki.buffer, Z.wierzcholki.byteOffset, Z.wierzcholki.byteLength / 2);
const zajete = new Uint8Array(nx * ny * nz), w = {}, a = new Float64Array(9); let egz = 0, tr = 0;
for (let i = 0; i < E.n; i++) {
  const m = Z.modele[E.model[i]], D = E.dane, o = i * 16, sk = [D[o + 8], D[o + 9], D[o + 10]];
  if (m.ruch || m.r * Math.max(...sk) < NAJMNIEJSZA) continue;
  const q = m.poziomy[2], pud = q.pudlo, s = [0, 1, 2].map((k) => (pud[k + 3] - pud[k]) / 65535), [qx, qy, qz, qw] = [4, 5, 6, 7].map((k) => D[o + k]); egz++;
  for (let t = q.od; t < q.od + q.ile; t += 3) {
    for (let k = 0; k < 3; k++) {
      const v = (Z.indeksy[t + k] + q.baza) * (STRIDE / 2), x = (P[v] * s[0] + pud[0]) * sk[0], y = (P[v + 1] * s[1] + pud[1]) * sk[1], z = (P[v + 2] * s[2] + pud[2]) * sk[2], tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x);
      U.zRamy(x + qw * tx + qy * tz - qz * ty + D[o], y + qw * ty + qz * tx - qx * tz + D[o + 1], z + qw * tz + qx * ty - qy * tx + D[o + 2], w); a[k * 3] = w.x; a[k * 3 + 1] = w.g; a[k * 3 + 2] = w.h;
    }
    const dl = (i_, j) => Math.hypot(a[j] - a[i_], a[j + 1] - a[i_ + 1], a[j + 2] - a[i_ + 2]), n = Math.max(1, Math.ceil(Math.max(dl(0, 3), dl(3, 6), dl(6, 0)) / GESTO)); tr++;
    for (let u = 0; u <= n; u++) for (let v = 0; v <= n - u; v++) {
      const f = u / n, g = v / n, h = 1 - f - g, c = [0, 1, 2].map((k) => Math.round((a[k] * h + a[k + 3] * f + a[k + 6] * g - OD[k]) / KR));
      if (c[0] >= 0 && c[1] >= 0 && c[2] >= 0 && c[0] < nx && c[1] < ny && c[2] < nz) zajete[c[0] + nx * (c[1] + ny * c[2])] = 1;
    }
  }
}
// dokładna odległość środków oczek (Felzenszwalb po trzech osiach), od niej pół oczka na samą ścianę
const pole = new Float32Array(zajete.length).map((_, i) => (zajete[i] ? 0 : 1e9)), N = Math.max(nx, ny, nz), f = new Float64Array(N), v = new Int32Array(N), z = new Float64Array(N + 1);
const os = (od, krok, n) => {
  for (let q = 0; q < n; q++) f[q] = pole[od + q * krok];
  let k = 0; v[0] = 0; z[0] = -1e18; z[1] = 1e18;
  for (let q = 1; q < n; q++) { let s; do { const p = v[k]; s = (f[q] + q * q - f[p] - p * p) / (2 * (q - p)); } while (s <= z[k] && --k >= 0); v[++k] = q; z[k] = s; z[k + 1] = 1e18; }
  k = 0; for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; pole[od + q * krok] = (q - v[k]) ** 2 + f[v[k]]; }
};
for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) os(i + nx * j, nx * ny, nz);
for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) os(i + nx * ny * k, nx, ny);
for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) os(nx * (j + ny * k), 1, nx);
const b = new Uint8Array(pole.length); let ile = 0;
for (let i = 0; i < b.length; i++) { ile += zajete[i]; b[i] = Math.min(255, Math.round(Math.max(0, Math.sqrt(pole[i]) * KR - KR / 2) / KROK)); }
for (let i = b.length - 1; i > 0; i--) if (i % nx) b[i] = b[i] - b[i - 1] & 255;
const opis = JSON.parse(readFileSync(join(KATALOG, 'miasto-b.json'), 'utf8')), odcisk = Object.entries(opis.czesci).map(([k, c]) => `${k}:${c.odcisk}`).sort().join(' ');
const plik = gzipSync(Buffer.concat([Buffer.from(JSON.stringify({ od: OD, n: [nx, ny, nz], oczko: KR, krok: KROK, odcisk }) + '\n'), b]), { level: 9 }); plik.fill(0, 4, 8);
writeFileSync(join(KATALOG, 'bryly.bin'), plik);
console.log(`bryly.bin ${(plik.length / 1024).toFixed(0)} kB: ${egz} budowli, ${tr} trójkątów, zajętych oczek ${ile} z ${zajete.length}`);
