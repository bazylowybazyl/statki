// node scripts/hullfall-lod-posredni.mjs [klucz…]
// LOD 0,5 z pełnego kadłuba gry. Wypiek tylko listy trójkątów, bez zmian kształtu,
// normalnych, numerów płyt ani świateł. Wejście identyczne z obrazem przed fazowaniem.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { kierunkiSfery } from './statki-glb-gry.mjs';
import { MODELE_SZKIELETU, plikiModelu } from '../src/okrety-szkielet/modele.js';
import { parsujGlb } from '../src/okrety-szkielet/obraz/glb.js';
import { daneModelu } from '../src/okrety-szkielet/scena.js';
import { wiezeModelu } from '../src/okrety-szkielet/walka/gniazda.js';
import { OBJ_MAT, ZasobyPlyt } from '../src/3d/okretySzkielet/partia.js';
import { MAGIA_MASKI, podpisModelu } from '../src/3d/okretySzkielet/lod.js';

// W każdym rzucie zapisujemy numer najbliższego trójkąta w pikselu. Kadłub jest
// dwustronny. Uwzględniamy także kadry dokładnie z góry, z dołu i z obu burt.
const widoki = [...kierunkiSfery(36), [0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0], [1, 0, 0], [-1, 0, 0]];
function widocznosc(pos, idx, h, zachowaj) {
  const N = pos.length / 3;
  const X = new Float32Array(N), Y = new Float32Array(N), Z = new Float32Array(N);
  for (const [a, b, c] of widoki) {
    const r = Math.hypot(a, b);
    const ux = r ? -b / r : 1, uy = r ? a / r : 0;
    const vx = -c * uy, vy = c * ux, vz = a * uy - b * ux;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < N; i++) {
      const x = pos[3 * i], y = pos[3 * i + 1], z = pos[3 * i + 2];
      X[i] = (ux * x + uy * y) / h; Y[i] = (vx * x + vy * y + vz * z) / h;
      Z[i] = a * x + b * y + c * z;
      x0 = Math.min(x0, X[i]); x1 = Math.max(x1, X[i]);
      y0 = Math.min(y0, Y[i]); y1 = Math.max(y1, Y[i]);
    }
    const w = Math.ceil(x1 - x0) + 2, n = w * (Math.ceil(y1 - y0) + 2);
    const zb = new Float32Array(n).fill(-Infinity), numery = new Int32Array(n).fill(-1);
    for (let j = 0; j < idx.length; j += 3) {
      const i0 = idx[j], i1 = idx[j + 1], i2 = idx[j + 2];
      const ax = X[i0] - x0, bx = X[i1] - x0, cx = X[i2] - x0;
      const ay = Y[i0] - y0, by = Y[i1] - y0, cy = Y[i2] - y0;
      const xMin = Math.ceil(Math.min(ax, bx, cx) - 0.5), xMax = Math.floor(Math.max(ax, bx, cx) - 0.5);
      const yMin = Math.ceil(Math.min(ay, by, cy) - 0.5), yMax = Math.floor(Math.max(ay, by, cy) - 0.5);
      if (xMax < xMin || yMax < yMin) continue;
      const pole = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      if (Math.abs(pole) < 1e-10) continue;
      for (let y = yMin; y <= yMax; y++) for (let x = xMin; x <= xMax; x++) {
        const u = ((x + 0.5 - ax) * (cy - ay) - (y + 0.5 - ay) * (cx - ax)) / pole;
        const v = ((bx - ax) * (y + 0.5 - ay) - (by - ay) * (x + 0.5 - ax)) / pole;
        if (u < 0 || v < 0 || u + v > 1) continue;
        const g = Z[i0] * (1 - u - v) + Z[i1] * u + Z[i2] * v, p = y * w + x;
        if (g > zb[p]) { zb[p] = g; numery[p] = j / 3; }
      }
    }
    for (const t of numery) if (t >= 0) zachowaj[t] = 1;
  }
}

function wypiecz(d) {
  const zasoby = new ZasobyPlyt({ obiekty: 1, wektoryPbr: 256, nowyWyglad: true });
  const ukryte = new Set(wiezeModelu(d).filter(w => w.ukryjCzesc).map(w => w.o));
  const G = zasoby.geometria(d, ukryte, { naprawa: true, faza: false, lod: true });
  const pos = G.geo.attributes.position.array, obj = G.geo.attributes.obj.array;
  const idx = G.indeksLod, n = idx.length / 3, zachowaj = new Uint8Array(n);
  const h = (d.obrys.x1 - d.obrys.x0) / 400;
  widocznosc(pos, idx, h, zachowaj);
  // Pełne działa wbudowane w GLB, ich podstawy, światła i duże ściany również
  // po odsłonięciu przez trafienie. Ruchome wieże mają swój niezależny model.
  const chronione = d.M.nazwa.map(n => /^czesc__(bron-|gniazdo-|barbeta-|wieza-|silos-)/.test(n));
  const buf = Buffer.alloc(16 + Math.ceil(n / 8));
  buf.writeUInt32LE(MAGIA_MASKI, 0); buf.writeUInt32LE(podpisModelu(d), 4);
  buf.writeUInt32LE(G.podpis, 8); buf.writeUInt32LE(n, 12);
  let ile = 0;
  for (let t = 0; t < n; t++) {
    const a = idx[3 * t], kod = obj[a];
    if (!zachowaj[t] && !chronione[kod % OBJ_MAT] && !G.pbr.emisyjne[Math.floor(kod / OBJ_MAT)]) {
      const i = a * 3, j = idx[3 * t + 1] * 3, k = idx[3 * t + 2] * 3;
      const x = pos[j] - pos[i], y = pos[j+1] - pos[i+1], z = pos[j+2] - pos[i+2];
      const u = pos[k] - pos[i], v = pos[k+1] - pos[i+1], w = pos[k+2] - pos[i+2];
      const pole2 = Math.hypot(y*w - z*v, z*u - x*w, x*v - y*u);
      if (pole2 < 2 * h * h) continue;
    }
    buf[16 + (t >> 3)] |= 1 << (t & 7);
    ile++;
  }
  console.log(d.klucz, n, '→', ile, 'trójkątów', Math.round(100 * ile / n) + '%', buf.length, 'B');
  return buf;
}

const wybrane = process.argv.slice(2);
mkdirSync('assets/lod3d', { recursive: true });
for (const nazwa of wybrane.length ? wybrane : [...Object.keys(MODELE_SZKIELETU).filter(k => !MODELE_SZKIELETU[k].probny), 'bellator-grodzie']) {
  const grodzie = nazwa === 'bellator-grodzie', klucz = grodzie ? 'bellator' : nazwa;
  const p = plikiModelu(klucz, grodzie), b = readFileSync('.' + p.glb);
  const glb = parsujGlb(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  const json = plik => JSON.parse(readFileSync('.' + plik, 'utf8'));
  const d = daneModelu(json(p.szkielet), json(p.plyty), glb, { klucz, uklad: MODELE_SZKIELETU[klucz].uklad });
  writeFileSync(`assets/lod3d/${nazwa}-lod0.5.bin`, wypiecz(d));
}
