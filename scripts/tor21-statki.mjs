#!/usr/bin/env node
// STATKI NA PASACH BOCZNYCH TORU: surowe kadłuby z Blendera → `assets/terra-nova/tor21-statki/` (krok 2 z 2).
// Krok 1: scripts/blender/tor21/statki_gry.py (polecenie w jego nagłówku). Ten sam zapis co zestaw toru (`tor21-gry.mjs`):
// plik na statek, siatki `poziom0…2`, atrybuty position, normal, color z kodem powierzchni w alfie. Wczytanie: `src/3d/tor21/zestaw21.js`.
//   node scripts/tor21-statki.mjs [jacht kurier …]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MeshoptSimplifier } from 'meshoptimizer';
import { czytajSurowe, gotowe, pudlo, spawaj, uporzadkuj, zapiszGlb } from './tor21-gry.mjs';

const KORZEN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), SUROWE = path.join(KORZEN, '.tmp/blender/tor21/statki-surowe');
export const STATKI = path.join(KORZEN, 'assets/terra-nova/tor21-statki');
/** Trójkąty poziomów: z kadru za rufą najbliższy statek stoi 2–3 km dalej, więc pełny model ma ok. 0,5 m na piksel. */
// Limit 220 dla niszczyciela dobiera w zgrubsza() siatkę komórek, która zachowuje smukły dziób.
export const BUDZET_STATKU = { jacht: [30000, 4800, 300], liniowiec: [24000, 4800, 300], niszczyciel: [20000, 4000, 220], fregata: [15000, 3200, 220], kurier: [9000, 2000, 160],
  atlas: [42000, 8000, 700], frachtowiec: [28000, 6000, 480], pancernik: [32000, 6500, 520], aquila: [46000, 8500, 760] };      // wielki pas powrotny: bryły do 1750 m, pełny model do ok. 16 km

/** Daleka bryła: siatka wielkich komórek, bo kadłub to tysiące osobnych części. Trójkąt dostaje średnią barwę i własną normalną. */
function zgrubsza(g, cel) {
  const [x0, y0, z0, x1, y1, z1] = pudlo(g); let kom = (x1 - x0) / 40, wyn = null;
  for (let proba = 0; proba < 40; proba++, kom *= 1.07) {
    const [kx, ky, kz] = [kom * 1.6, kom, kom], kl = new Map(), nr = new Int32Array(g.pos.length / 3), sr = [];
    for (let v = 0; v < nr.length; v++) { const k = `${Math.round((g.pos[v * 3] - x0) / kx)},${Math.round(g.pos[v * 3 + 1] / ky)},${Math.round((g.pos[v * 3 + 2] - z0) / kz)}`; let i = kl.get(k); if (i === undefined) { kl.set(k, i = sr.length); sr.push([0, 0, 0, 0]); } nr[v] = i; for (let q = 0; q < 3; q++) sr[i][q] += g.pos[v * 3 + q]; sr[i][3]++; }
    const tr = new Map();
    for (let t = 0; t < g.idx.length; t += 3) {
      const v = [g.idx[t], g.idx[t + 1], g.idx[t + 2]], a = v.map((q) => nr[q]); if (a[0] === a[1] || a[1] === a[2] || a[0] === a[2]) continue;
      const m = a.indexOf(Math.min(...a)), k = [a[m], a[(m + 1) % 3], a[(m + 2) % 3]].join(); let e = tr.get(k); if (!e) tr.set(k, e = { a, w: 0, c: [0, 0, 0] });
      const kod = g.kol[v[0] * 4 + 3], s = kod > .55 ? 2.94 : 1, okno = Math.abs(kod - .35) < .03; e.w++; for (let q = 0; q < 3; q++) e.c[q] += okno ? [.10, .07, .05][q] : g.kol[v[0] * 4 + q] * s;
    }
    wyn = { tr: [...tr.values()], sr: sr.map((q) => [q[0] / q[3], q[1] / q[3], q[2] / q[3]]) }; if (wyn.tr.length <= cel) break;
  }
  const n = wyn.tr.length * 3, o = { pos: new Float32Array(n * 3), nor: new Float32Array(n * 3), kol: new Float32Array(n * 4), uv: null, idx: Uint32Array.from({ length: n }, (_, i) => i) };
  wyn.tr.forEach((e, t) => {
    const P = e.a.map((i) => wyn.sr[i]), d = (i) => P[i].map((q, k) => q - P[0][k]), [u, v] = [d(1), d(2)], N = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...N) || 1;
    for (let i = 0; i < 3; i++) { o.pos.set(P[i], (t * 3 + i) * 3); o.nor.set(N.map((q) => q / l), (t * 3 + i) * 3); o.kol.set([...e.c.map((q) => Math.min(1, q / e.w)), 0], (t * 3 + i) * 4); }
  });
  return o;
}

/** Odchudzenie do `cel` trójkątów; okna i światła (kod w alfie) mają większą wagę niż ton blachy, bo po nich poznaje się statek. */
function odchudz(w, cel, daleki) {
  const g = spawaj(w), n = g.pos.length / 3, atr = new Float32Array(n * 7), rozm = MeshoptSimplifier.getScale(g.pos, 3), [wn, wb] = [.8, 2.5];
  if (g.idx.length / 3 <= cel) return g;
  if (daleki) return zgrubsza(g, cel);
  for (let i = 0; i < n; i++) { atr.set(g.nor.subarray(i * 3, i * 3 + 3), i * 7); atr.set(g.kol.subarray(i * 4, i * 4 + 4), i * 7 + 3); }
  const [idx] = MeshoptSimplifier.simplifyWithAttributes(g.idx, g.pos, 3, atr, 7, [wn, wn, wn, wb, wb, wb, wb * 4].map((q) => q / rozm), null, cel * 3, 1, ['Prune', 'Permissive']);
  return { ...g, idx };
}

await gotowe(); fs.mkdirSync(STATKI, { recursive: true });
const chce = process.argv.slice(2), plikSpisu = path.join(STATKI, 'statki.json'), czesci = fs.existsSync(plikSpisu) ? JSON.parse(fs.readFileSync(plikSpisu, 'utf8')).czesci : {};
for (const [nazwa, cele] of Object.entries(BUDZET_STATKU)) {
  if (chce.length && !chce.includes(nazwa)) continue;
  const { opis, warstwy } = czytajSurowe(nazwa, SUROWE), w = warstwy.bryla, n = w.n / 3, siatki = {}, id = `statek-${nazwa}`, plik = `${id}.glb`;
  const poziomy = cele.map((c, i) => { const g = uporzadkuj(odchudz(w, c, i === 2)), siatka = `poziom${i}`; siatki[siatka] = g; return { plik, siatka, trojkaty: g.idx.length / 3, prostokat: pudlo(g).map((q) => Math.round(q * 100) / 100) }; });
  const glb = zapiszGlb(siatki); fs.writeFileSync(path.join(STATKI, plik), glb);
  czesci[id] = { modul: 'statki', odmiana: nazwa, rodzaj: 'statek', dlugosc: opis.dlugosc, poziomy }; console.log(`${id}: ${n} → ${poziomy.map((p) => p.trojkaty).join(' / ')}, ${(glb.length / 1024).toFixed(0)} kB`);
}
fs.writeFileSync(plikSpisu, JSON.stringify({ wersja: 1, czesci }) + '\n');
