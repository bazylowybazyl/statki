// Głębia widoków z las_buk.py. Rzut z najdokładniejszych grup zapisanych w buk.bin,
// więc do odtworzenia danych nie trzeba plików roboczych Blendera.
// Po zmianie buka: node scripts/las-grupy.mjs, potem node scripts/las-glebia.mjs.
import { readFileSync, writeFileSync } from 'node:fs';
import { readPng } from './webgpu/png.mjs';

const katalog = 'assets/las/';
const opis = JSON.parse(readFileSync(katalog + 'buk.json', 'utf8')), o = opis.obrazki;
const bin = readFileSync(katalog + 'buk.bin'), tab = (n, T = Float32Array) => {
  const [offset, liczba] = opis.bufory[n];
  return new T(bin.buffer, bin.byteOffset + offset, liczba);
};
const G = tab('grupy'), K = tab('kartki'), V = tab('kora'), I = tab('indeks', Uint32Array);
const liscie = readPng(katalog + 'liscie.png'), rzad = opis.atlas.rzad;
const bok = o.klatka / 2, n = bok * 4, szer = bok * o.azymuty;
const dane = new Uint8Array(szer * bok * o.elewacje.length * o.odmiany.length);
const z = new Float32Array(n * n);

// Bufor najbliższych trafień. Trzeci wymiar jest skierowany do oka, w jednostkach boku kadru.
function trojkat(a, b, c, kafel = -1) {
  const ux = b[0] - a[0], uy = b[1] - a[1], vx = c[0] - a[0], vy = c[1] - a[1];
  const det = ux * vy - uy * vx;
  if (Math.abs(det) < 1e-8) return;
  const x0 = Math.max(0, Math.ceil(Math.min(a[0], b[0], c[0]))), x1 = Math.min(n - 1, Math.max(a[0], b[0], c[0]));
  const y0 = Math.max(0, Math.ceil(Math.min(a[1], b[1], c[1]))), y1 = Math.min(n - 1, Math.max(a[1], b[1], c[1]));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const u = ((x - a[0]) * vy - (y - a[1]) * vx) / det, v = (ux * (y - a[1]) - uy * (x - a[0])) / det;
    if (u < 0 || v < 0 || u + v > 1) continue;
    const d = a[2] + u * (b[2] - a[2]) + v * (c[2] - a[2]), i = y * n + x;
    if (d <= z[i]) continue;
    if (kafel >= 0) {
      const uv = k => a[k] * (1 - u - v) + b[k] * u + c[k] * v;
      const s = Math.floor((kafel % rzad + Math.min(0.99999, uv(3))) * liscie.width / rzad);
      const t = Math.floor((Math.floor(kafel / rzad) + Math.min(0.99999, uv(4))) * liscie.height / rzad);
      if (liscie.data[4 * (t * liscie.width + s) + 3] < 115) continue;
    }
    z[i] = d;
  }
}

for (const [j, widok] of o.odmiany.entries()) {
  const [od, ile] = opis.odmiany[j].grupy;
  for (const [e, kat] of o.elewacje.entries()) for (let a = 0; a < o.azymuty; a++) {
    const el = kat * Math.PI / 180, az = 2 * Math.PI * a / o.azymuty;
    const ca = Math.cos(az), sa = Math.sin(az), ce = Math.cos(el), se = Math.sin(el);
    function rzut(p, u, v) {
      const [x, y, h] = p.map((w, i) => (w - widok.srodek[i]) / widok.bok);
      const w = x * ca + y * sa;
      return [(0.5 + y * ca - x * sa) * n - 0.5, (0.5 + w * se - h * ce) * n - 0.5, w * ce + h * se, u, v];
    }
    z.fill(-1);
    for (let g = od * 12; g < (od + ile) * 12; g += 12) {
      if (G[g + 8] !== 0) continue;
      for (let t = G[g + 4]; t < G[g + 4] + G[g + 5]; t++) {
        if (G[g + 6]) {
          const k = 16 * t, pol = Math.abs(K[k + 3]);
          const rog = (x, y) => rzut([0, 1, 2].map(i => K[k + i] + pol * (x * K[k + 4 + i] + y * K[k + 8 + i])), (x + 1) / 2, (1 - y) / 2);
          const A = rog(-1, -1), B = rog(1, -1), C = rog(1, 1), D = rog(-1, 1);
          trojkat(A, B, C, K[k + 7]); trojkat(A, C, D, K[k + 7]);
        } else {
          const bark = i => { const k = I[3 * t + i] * 12; return rzut([V[k], V[k + 1], V[k + 2]]); };
          trojkat(bark(0), bark(1), bark(2));
        }
      }
    }
    // Pokrycie niesie atlas barwy. Prześwity pomijamy w średniej, a pusty teksel
    // ma neutralną głębię, żeby filtrowanie nie wyciągało tła przed koronę.
    const start = (j * o.elewacje.length + e) * bok * szer + a * bok;
    for (let y = 0; y < bok; y++) for (let x = 0; x < bok; x++) {
      let suma = 0, trafienia = 0;
      for (let v = 0; v < 4; v++) for (let u = 0; u < 4; u++) {
        const d = z[(4 * y + v) * n + 4 * x + u];
        if (d > -1) { suma += d; trafienia++; }
      }
      dane[start + y * szer + x] = Math.round(255 * (0.5 + suma / Math.max(1, trafienia)));
    }
  }
}
writeFileSync(katalog + 'glebia.bin', dane);
console.log('Głębia buków R8', szer, '×', dane.length / szer);
