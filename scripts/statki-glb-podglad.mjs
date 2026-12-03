#!/usr/bin/env node
// PODGLĄD TONU PANELI I AO pliku gry okrętu z Blendera (assets/ships3d/<model>[_lodN].glb, scripts/statki-glb-gry.mjs) bez
// GPU: rzut z góry (wiersz 1) i z lewej burty (wiersz 2), kolumny: AO, ton panelu, światło (barwa × (1 + 0,17 · ton) ×
// (słońce + AO · otoczenie)). Ściany tyłem do widza odrzucone jak w grze (płyty otwarte mają kopię tyłem z ciemnym AO).
//
// Użycie:  node scripts/statki-glb-podglad.mjs <plik.glb> <wyjście.png> [px na j., domyślnie 2]
//          CULL=-1 — same ściany tyłem (sprawdzenie kopii)
import fs from 'node:fs';
import { parseShipGlb } from '../src/3d/ships3d/ships/shipGlb.js';
import { zapiszPng } from './statki-glb-gry.mjs';
const [plik, wyj, pxs] = process.argv.slice(2);
if (!plik || !wyj) { console.error('użycie: node scripts/statki-glb-podglad.mjs <plik.glb> <wyjście.png> [px/j]'); process.exit(1); }
const b = fs.readFileSync(plik);
const d = await parseShipGlb(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
const s = Number(pxs || 2);
const CULL = Number(process.env.CULL || 1);
const P = d.position, I = d.index, S = d.shade, Nn = d.normal;
const bb = d.bounds;
// widoki: 0 — z góry (x, -y; głębia z), 1 — z boku (x, z; głębia -y)
const widoki = [
  (i) => [P[i * 3] , -P[i * 3 + 1], P[i * 3 + 2]],
  (i) => [P[i * 3], -P[i * 3 + 2], -P[i * 3 + 1]],
];
const W = Math.ceil((bb.max[0] - bb.min[0]) * s) + 4;
const Hs = [Math.ceil((bb.max[1] - bb.min[1]) * s) + 4, Math.ceil((bb.max[2] - bb.min[2]) * s) + 4];
const kol = 3; // AO, ton, AO × światło
const H = Hs[0] + Hs[1];
const img = Buffer.alloc(W * kol * H * 4);
const L = [0.4, -0.3, 0.86]; { const l = Math.hypot(...L); for (let k = 0; k < 3; k++) L[k] /= l; }
for (let v = 0; v < 2; v++) {
  const H0 = v === 0 ? 0 : Hs[0], Hv = Hs[v];
  const oy = v === 0 ? -bb.max[1] : -bb.max[2];
  const zb = new Float32Array(W * Hv).fill(-Infinity);
  for (let t = 0; t < I.length; t += 3) {
    const pts = [0, 1, 2].map((k) => { const p = widoki[v](I[t + k]); return [(p[0] - bb.min[0]) * s + 2, (p[1] - oy) * s + 2, p[2]]; });
    const [a, b2, c] = pts;
    const area = (b2[0] - a[0]) * (c[1] - a[1]) - (b2[1] - a[1]) * (c[0] - a[0]);
    if (Math.abs(area) < 1e-9) continue;
    if (area * CULL > 0) continue;   // tył do widza (jak w grze)
    const inv = 1 / area;
    const x0 = Math.max(0, Math.floor(Math.min(a[0], b2[0], c[0]))), x1 = Math.min(W - 1, Math.ceil(Math.max(a[0], b2[0], c[0])));
    const y0 = Math.max(0, Math.floor(Math.min(a[1], b2[1], c[1]))), y1 = Math.min(Hv - 1, Math.ceil(Math.max(a[1], b2[1], c[1])));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = x + 0.5, py = y + 0.5;
      const l0 = ((b2[0] - px) * (c[1] - py) - (b2[1] - py) * (c[0] - px)) * inv;
      const l1 = ((c[0] - px) * (a[1] - py) - (c[1] - py) * (a[0] - px)) * inv;
      const l2 = 1 - l0 - l1;
      if (l0 < 0 || l1 < 0 || l2 < 0) continue;
      const z = l0 * a[2] + l1 * b2[2] + l2 * c[2];
      if (z <= zb[y * W + x]) continue;
      zb[y * W + x] = z;
      const ia = I[t], ib = I[t + 1], ic = I[t + 2];
      const ao = l0 * S[ia * 2 + 1] + l1 * S[ib * 2 + 1] + l2 * S[ic * 2 + 1];
      const ton = l0 * S[ia * 2] + l1 * S[ib * 2] + l2 * S[ic * 2];
      let n = [0, 1, 2].map((k) => l0 * Nn[ia * 3 + k] + l1 * Nn[ib * 3 + k] + l2 * Nn[ic * 3 + k]);
      const dif = Math.max(0, n[0] * L[0] + n[1] * L[1] + n[2] * L[2]);
      const albedo = 0.6 * (1 + 0.17 * ton);
      const lit = albedo * (0.55 * dif + 0.45 * ao);
      const vals = [ao, 0.5 + ton * 0.5, Math.min(1, lit)];
      for (let k = 0; k < kol; k++) {
        const o = ((H0 + y) * W * kol + k * W + x) * 4;
        const g = Math.round(Math.pow(vals[k], 1 / 2.2) * 255);
        img[o] = g; img[o + 1] = g; img[o + 2] = g; img[o + 3] = 255;
      }
    }
  }
}
fs.writeFileSync(wyj, await zapiszPng(W * kol, H, img));
let m = 0; for (let i = 1; i < S.length; i += 2) m += S[i];
console.log(wyj, W * kol, 'x', H, 'AO średnio', (m / (S.length / 2)).toFixed(3));
