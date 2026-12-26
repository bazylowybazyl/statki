// Sieć spływu i panwie solne Ziemi z samych wysokości (`earth_rzezba.bin`), bez żadnego obrazu.
//
//   node scripts/planety/ziemia-splyw.mjs [--podglad .tmp/bez-map/splyw]
//
// Wynik: `public/assets/planety/solar/earth/earth_splyw.bin` (gzip), siatka 4096 × 2048 (komórka 9,8 km, wiersz 0 = biegun południowy, kolumna 0 = 180° W):
//   1. bajt: 3 bity kierunku do odbiorcy (0 = wschód, dalej przeciwnie do zegara), 5 bitów przepływu w skali logarytmicznej, 0 = morze albo dno panwi,
//   2. bajt: wysokość nad brzegiem panwi solnej + 64 [2 m], 255 = zlewnia uchodzi do morza,
//   3. bajt: 3 bity kierunku, z którego wpada największy nurt, bit 3 = jest taki, bit 4 = ta komórka jest dopływem (jej odbiorca ma większy nurt).
// Z trzeciego bajtu rzeka jest łukiem przez węzły, a nie łamaną.
// Rzeki sprzed katastrofy i ścieki dawnego dna to jedno drzewo: od gór przez dawny brzeg do szczątkowych mórz albo do dna zamkniętej niecki.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { rozpakujRzezbe } from '../../src/game/planeta21/rzezbaPomiaru.js';
import { stok, szum3D } from '../../src/game/planeta21/pole.js';
import { poleProwincji } from '../../src/3d/ziemiaLot/regulyZiemi.js';

const K = 'public/assets/planety/solar/earth/', W = 4096, H = 2048, n = W * H, R = 6371000, D = Math.PI / 180, t0 = performance.now();
const log = m => console.log(`[${((performance.now() - t0) / 1000).toFixed(1)} s] ${m}`);
const b = gunzipSync(readFileSync(K + 'earth_rzezba.bin')), { rzezba } = rozpakujRzezbe(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)), szum = szum3D(21), prow = poleProwincji();
const h = new Float32Array(n), krokNS = Math.PI * R / H, cosy = Float64Array.from({ length: H }, (_, y) => Math.max(0.02, Math.cos(((y + 0.5) / H - 0.5) * Math.PI)));
const DAWNE = 4905, DX = [1, 1, 0, -1, -1, -1, 0, 1], DY = [0, 1, 1, 1, 0, -1, -1, -1];
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const f = 2 * y * rzezba.w + 2 * x, z = (rzezba.wys[f] + rzezba.wys[f + 1] + rzezba.wys[f + rzezba.w] + rzezba.wys[f + rzezba.w + 1]) / 4;
  // Na równinach decyduje łagodny szum, inaczej spływ biegnie po prostych.
  const lat = ((y + 0.5) / H - 0.5) * Math.PI, lon = 2 * Math.PI * (x + 0.5) / W, px = -R * Math.cos(lat) * Math.cos(lon), py = R * Math.sin(lat), pz = R * Math.cos(lat) * Math.sin(lon);
  h[y * W + x] = z <= 0 ? z : Math.max(1, z + 40 * stok(szum, px / 90000, py / 90000, pz / 90000) + 16 * stok(szum, pz / 31000, px / 31000, py / 31000));
}
log('wysokości');

// Koszt przejścia przez zalane zagłębienie jest losowy: przy równym spływ biegłby po prostych, od linijki.
const koszt = new Float32Array(n);
for (let i = 0; i < n; i++) { let q = Math.imul(i ^ 0x5bd1e995, 0x9e3779b1); q ^= q >>> 15; q = Math.imul(q, 0x85ebca77); q ^= q >>> 13; const u = (q >>> 0) / 4294967296; koszt[i] = 0.004 + 0.12 * u * u * u; }

/** Zalewanie od nasion w górę: zwraca wysokość zalania i kolejność. */
function zalej(nasiona) {
  const zal = new Float32Array(n).fill(Infinity), kolejnosc = new Int32Array(n), stan = new Uint8Array(n), kopiec = new Int32Array(n + 1);
  let ile = 0, m = 0;
  const wloz = i => { let k = ++ile; const v = zal[i]; while (k > 1) { const r = k >> 1; if (zal[kopiec[r]] <= v) break; kopiec[k] = kopiec[r]; k = r; } kopiec[k] = i; };
  const zdejmij = () => { const w = kopiec[1], o = kopiec[ile--], v = zal[o]; let k = 1; for (;;) { let d = 2 * k; if (d > ile) break; if (d < ile && zal[kopiec[d + 1]] < zal[kopiec[d]]) d++; if (zal[kopiec[d]] >= v) break; kopiec[k] = kopiec[d]; k = d; } kopiec[k] = o; return w; };
  for (const i of nasiona) { zal[i] = h[i]; stan[i] = 1; wloz(i); }
  while (ile) {
    const i = zdejmij(), x = i % W, y = (i - x) / W; kolejnosc[m++] = i;
    for (let k = 0; k < 8; k++) {
      const yy = y + DY[k]; if (yy < 0 || yy >= H) continue;
      const j = yy * W + (x + DX[k] + W) % W; if (stan[j]) continue;
      stan[j] = 1; zal[j] = Math.max(h[j], zal[i] + koszt[j]); wloz(j);
    }
  }
  return { zal, kolejnosc };
}
const morza = []; for (let i = 0; i < n; i++) if (h[i] <= 0) morza.push(i);
const pierwsze = zalej(morza); log('pierwsze zalanie');

// Zamknięte niecki głębsze niż 90 m nie przelewały się do mórz: wyschły w panwie.
const etykieta = new Int32Array(n), stos = new Int32Array(n), niecki = [];
for (let s = 0; s < n; s++) {
  if (etykieta[s] || pierwsze.zal[s] - h[s] < 90) continue;
  const nr = niecki.length + 1; let g = 0, dno = s, km2 = 0; stos[g++] = s; etykieta[s] = nr;
  while (g) {
    const i = stos[--g], x = i % W, y = (i - x) / W; if (h[i] < h[dno]) dno = i; km2 += krokNS * krokNS * cosy[y] / 1e6;
    for (let k = 0; k < 8; k++) { const yy = y + DY[k]; if (yy < 0 || yy >= H) continue; const j = yy * W + (x + DX[k] + W) % W; if (!etykieta[j] && pierwsze.zal[j] - h[j] >= 90) { etykieta[j] = nr; stos[g++] = j; } }
  }
  niecki.push({ dno, km2 });
}
const duze = niecki.filter(q => q.km2 > 1500); log(`niecek ${niecki.length}, dużych ${duze.length}`);
const { zal, kolejnosc } = zalej([...morza, ...duze.map(q => q.dno)]); log('drugie zalanie');

const kier = new Uint8Array(n).fill(255), miejsce = new Int32Array(n), korzen = new Int32Array(n).fill(-1), woda = new Float32Array(n);
const dnoPanwi = new Map(duze.map((q, i) => [q.dno, i]));
for (let m = 0; m < n; m++) miejsce[kolejnosc[m]] = m;
for (let m = 0; m < n; m++) {
  const i = kolejnosc[m], x = i % W, y = (i - x) / W, pr = 4 * (((y * prow.h / H) | 0) * prow.w + ((x * prow.w / W) | 0));
  woda[i] = krokNS * krokNS * cosy[y] / 1e6 * (h[i] < DAWNE ? 0.05 : 0.3 + 0.7 * prow.dane[pr] / 255 - 0.24 * prow.dane[pr + 1] / 255);
  if (h[i] <= 0) continue;
  if (dnoPanwi.has(i)) { korzen[i] = dnoPanwi.get(i); continue; }
  let naj = -1, k0 = 0;
  for (let k = 0; k < 8; k++) {
    const yy = y + DY[k]; if (yy < 0 || yy >= H) continue;
    const j = yy * W + (x + DX[k] + W) % W; if (miejsce[j] >= m) continue;
    const d = Math.hypot(DX[k] * cosy[y], DY[k]), los = Math.abs(Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1, spad = (zal[i] - zal[j] + 0.02) / d * (0.75 + 0.5 * los);
    if (spad > naj) { naj = spad; k0 = k; }
  }
  kier[i] = k0; korzen[i] = korzen[(y + DY[k0]) * W + (x + DX[k0] + W) % W];
}
for (let m = n - 1; m >= 0; m--) { const i = kolejnosc[m], k = kier[i]; if (k === 255) continue; const x = i % W, y = (i - x) / W; woda[(y + DY[k]) * W + (x + DX[k] + W) % W] += woda[i]; }
log('przepływ');

// Brzeg panwi: poziom, przy którym dno zajmuje kilkaset do kilkunastu tysięcy km², najwyżej 70 m nad najniższym punktem.
const poleNiecki = duze.map(() => []);
for (let i = 0; i < n; i++) if (korzen[i] >= 0) poleNiecki[korzen[i]].push(i);
const brzeg = duze.map((q, nr) => {
  const w = poleNiecki[nr].sort((a, b2) => h[a] - h[b2]), cel = Math.min(26000, 900 + 0.07 * q.km2); let km2 = 0, poziom = h[q.dno] + 6;
  for (const i of w) { km2 += krokNS * krokNS * cosy[(i / W) | 0] / 1e6; if (km2 > cel || h[i] > h[q.dno] + 70) break; poziom = h[i]; }
  return poziom;
});
const glowny = new Int32Array(n).fill(-1);
for (let i = 0; i < n; i++) { if (kier[i] === 255) continue; const x = i % W, y = (i - x) / W, j = (y + DY[kier[i]]) * W + (x + DX[kier[i]] + W) % W; if (glowny[j] < 0 || woda[i] > woda[glowny[j]]) glowny[j] = i; }
const wynik = new Uint8Array(3 * n);
for (let i = 0; i < n; i++) {
  let b3 = 0; const x = i % W, y = (i - x) / W;
  if (glowny[i] >= 0) b3 = ((kier[glowny[i]] + 4) & 7) | 8;
  if (kier[i] !== 255 && glowny[(y + DY[kier[i]]) * W + (x + DX[kier[i]] + W) % W] !== i) b3 |= 16;
  wynik[2 * n + i] = b3;
}
let panwi = 0;
for (let i = 0; i < n; i++) {
  wynik[i] = kier[i] === 255 ? 0 : kier[i] | Math.min(31, Math.max(1, 1 + Math.round((Math.log2(woda[i]) - 2) * 1.5))) << 3;
  const z = korzen[i] >= 0 ? (h[i] - brzeg[korzen[i]]) / 2 + 64 : 255; wynik[n + i] = Math.min(255, Math.max(0, Math.round(z))); if (z < 64) panwi += cosy[(i / W) | 0];
}
const plik = gzipSync(wynik, { level: 7 }); writeFileSync(K + 'earth_splyw.bin', plik);
log(`${(plik.length / 1e6).toFixed(2)} MB, panwie ${(100 * panwi / cosy.reduce((a, c) => a + c) / W).toFixed(2)}% kuli, największy przepływ ${Math.round(woda.reduce((a, c) => Math.max(a, c), 0))}`);
if (process.argv.includes('--podglad')) {
  const out = process.argv[process.argv.indexOf('--podglad') + 1]; mkdirSync(out, { recursive: true });
  const rgb = Buffer.alloc(3 * n); for (let i = 0; i < n; i++) { const j = 3 * ((H - 1 - ((i / W) | 0)) * W + i % W), q = wynik[i] >> 3, s = h[i] <= 0; rgb[j] = s ? 20 : wynik[n + i] < 64 ? 255 : 40 + Math.max(0, q - 9) * 9; rgb[j + 1] = s ? 60 : 40 + h[i] / 80; rgb[j + 2] = s ? 90 : wynik[n + i] < 64 ? 230 : 40; }
  writeFileSync(out + '/splyw.rgb', rgb);
}
