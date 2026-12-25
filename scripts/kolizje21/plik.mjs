// Zapis pól z `pieczenie.mjs` do pliku, który czyta `src/game/ringStocznia/bryly21/cegly21.js`: wspólny worek cegieł, różnice w wierszach, gzip.
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { gzipSync } from 'node:zlib';
import { przewidywanie } from '../../src/game/ringStocznia/bryly21/cegly21.js';

/** `lista` — [{ nazwa, dane?, pole: wynik `upiecz` }]. Oddaje { bajty: rozpakowane, worek: ile zajmują cegły }. */
export function zlozCegly(lista, opis = {}) {
  const spis = new Map(), kawalki = [], cegly = [], pola = []; let worek = 0;
  for (const { nazwa, pole: p, dane = {} } of lista) {
    const adres = new Int32Array(p.adres.length);
    for (let i = 0; i < adres.length; i++) {
      const a = p.adres[i]; if (a < 0) { adres[i] = -1; continue; }
      const t = a & 3, dl = ((2 << t) + 1) ** 3, c = p.cegly.subarray(a >> 2, (a >> 2) + dl), k = Buffer.from(c.buffer, c.byteOffset, dl).toString('latin1'); let q = spis.get(k);
      if (q === undefined) { q = worek * 4 + t; worek += dl; cegly.push(c); spis.set(k, q); } adres[i] = q;
    }
    pola.push({ nazwa, oczko: p.oczko, od: p.od.map((v) => +v.toFixed(3)), bloki: p.bloki, ...dane });
    const z = new Uint8Array(p.zgrubne.length); for (let i = 0, a = 0; i < z.length; i++) { z[i] = p.zgrubne[i] - a; a = p.zgrubne[i]; } kawalki.push(z);
    const n = adres.length, A = new Uint8Array(4 * n); for (let i = 0, a = 0; i < n; i++) { const d = adres[i] - a; a = adres[i]; for (let q = 0; q < 4; q++) A[i + q * n] = d >> (8 * q) & 255; } kawalki.push(A);
  }
  const R = new Uint8Array(cegly.length), C = new Uint8Array(worek); let o = 0;
  cegly.forEach((c, n) => { const m = Math.round(Math.cbrt(c.length)), w = m * m; R[n] = Math.log2(m - 1) - 1; for (let k = 0, i = 0; k < m; k++) for (let j = 0; j < m; j++) for (let q = 0; q < m; q++, i++) C[o++] = c[i] - przewidywanie(c, i, q, j, k, m, w); }); kawalki.push(R, C);
  return { bajty: Buffer.concat([Buffer.from(JSON.stringify({ ...opis, pola, cegiel: cegly.length, worek }) + '\n'), ...kawalki]), worek };
}
export function zapiszGzip(plik, bajty) { const g = gzipSync(bajty, { level: 9 }); g.fill(0, 4, 8); mkdirSync(dirname(plik), { recursive: true }); writeFileSync(plik, g); return g.length; }
