// PLANSZA STREF (podgląd 2D, bez przeglądarki): odosobnione strefy zabudowy (`src/game/cityPlan/planszaStref.js`,
// kształty jak w tests/zabudowaStrefy.test.mjs) — koło, elipsa, prostokąt z łukiem ronda, klin, L, wklęsły wielokąt,
// wycinek pierścienia, prostokąt z otworem, pełny blok — wypełnionych `zabudujStrefe`; mapa PNG: bruk strefy, rzuty budynków
// wg roli (siatka, narożnik, pierzeja, wnętrze), obrys. Liczby stref w konsoli i JSON.
//
//   node scripts/miasto/plansza-stref.mjs [--out .tmp/strefy] [--px 2]
import { mkdirSync, writeFileSync } from 'node:fs';
import { odlKsztaltu, ramkaKsztaltu, naWielokaty } from '../../src/game/cityPlan/ksztalty.js';
import { zabudujStrefe } from '../../src/game/cityPlan/zabudowaStrefy.js';
import { strefyPlanszy } from '../../src/game/cityPlan/planszaStref.js';
import { encodePng } from '../webgpu/png.mjs';

const arg = (n, d) => { const k = process.argv.indexOf(`--${n}`); return k >= 0 ? process.argv[k + 1] : d; };
const OUT = arg('out', '.tmp/strefy');
const PX = Number(arg('px', 2));

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}` || process.argv[1]?.endsWith('plansza-stref.mjs')) {
  const strefy = strefyPlanszy();
  const wyniki = strefy.map((s) => {
    const t0 = performance.now();
    const w = zabudujStrefe(s, { ziarno: 7 });
    return { s, w, ms: performance.now() - t0 };
  });
  const Z = 2050, N = Math.ceil((2 * Z) / PX);
  const img = new Uint8Array(N * N * 4);
  const BARWY = { siatka: [235, 140, 70], naroznik: [230, 70, 160], pierzeja: [250, 200, 60], wnetrze: [90, 170, 235] };
  for (let k = 0; k < N * N; k++) { img[k * 4] = 24; img[k * 4 + 1] = 26; img[k * 4 + 2] = 30; img[k * 4 + 3] = 255; }
  const plot = (x, y, [r, g, b]) => {
    const ix = Math.floor((x + Z) / PX), iy = Math.floor((Z - y) / PX);
    if (ix < 0 || iy < 0 || ix >= N || iy >= N) return;
    const o = (iy * N + ix) * 4; img[o] = r; img[o + 1] = g; img[o + 2] = b;
  };
  for (const { s, w } of wyniki) {
    const r = ramkaKsztaltu(s.ksztalt);
    for (let y = r.y0; y <= r.y1; y += PX) for (let x = r.x0; x <= r.x1; x += PX) if (odlKsztaltu(s.ksztalt, x, y) < 0) plot(x, y, [92, 90, 86]);
    for (const b of w.budynki) {
      const c = Math.cos(b.obrot), sn = Math.sin(b.obrot);
      for (let a = -b.dl / 2; a <= b.dl / 2; a += PX * 0.7) for (let q = -b.gl / 2; q <= b.gl / 2; q += PX * 0.7) plot(b.x + c * a - sn * q, b.y + sn * a + c * q, BARWY[b.rola] || [200, 200, 200]);
    }
    for (const P of naWielokaty(s.ksztalt, { tol: 0.4 })) {
      for (let k = 0; k < P.p.length; k++) {
        const A = P.p[k], B = P.p[(k + 1) % P.p.length], L = Math.hypot(B[0] - A[0], B[1] - A[1]);
        for (let t = 0; t <= L; t += PX * 0.5) plot(A[0] + (B[0] - A[0]) * t / L, A[1] + (B[1] - A[1]) * t / L, P.zewn ? [240, 240, 240] : [120, 220, 255]);
      }
    }
  }
  mkdirSync(OUT, { recursive: true });
  writeFileSync(`${OUT}/plansza.png`, encodePng({ width: N, height: N, data: img }));
  const raport = wyniki.map(({ s, w, ms }) => ({ strefa: s.nazwa, ...w.liczby, ms: Math.round(ms), role: w.budynki.reduce((o, b) => ((o[b.rola] = (o[b.rola] || 0) + 1), o), {}) }));
  writeFileSync(`${OUT}/plansza.json`, JSON.stringify(raport, null, 1));
  for (const r of raport) console.log(`${r.strefa.padEnd(26)} budynki ${String(r.budynki).padStart(3)}  pokrycie ${(r.pokrycie * 100).toFixed(1).padStart(5)}%  front ${(r.front * 100).toFixed(1).padStart(5)}%  ${r.ms} ms  ${JSON.stringify(r.role)}`);
  console.log(`→ ${OUT}/plansza.png`);
}
