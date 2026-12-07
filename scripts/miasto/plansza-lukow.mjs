// PLANSZA ŁUKÓW (podgląd 2D, bez przeglądarki): strefy planszy kształtów (`planszaStref.js`) i strefy przy rondach
// prawdziwego planu (stolica strony złożonej) zabudowane ŁUKAMI (`zabudowaLukow.js`): pierzeja gięta po linii zabudowy,
// pierścienie wewnętrzne, wieże w środku. Mapa PNG: obrys strefy, rzuty wygiętych elementów wg klasy (n — niska, w —
// wysoka, h — wieże pierścienia), wieże, kwartały siatki; liczby stref w konsoli i JSON.
//
//   node scripts/miasto/plansza-lukow.mjs [--out .tmp/strefy] [--px 2] [--rondo <nr>]
//   Katalog elementów: dema/budynki-miasta/lz/spis.json (rodzaj `pierzeja`), bez niego — wymiary planowanych elementów.
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { odlKsztaltu, ramkaKsztaltu, naWielokaty } from '../../src/game/cityPlan/ksztalty.js';
import { zabudujStrefeLukami } from '../../src/game/cityPlan/zabudowaLukow.js';
import { lancuchRzutu } from '../../src/game/cityPlan/giecieBudynkow.js';
import { KATALOG_STREF } from '../../src/game/cityPlan/zabudowaStrefy.js';
import { strefyPlanszy } from '../../src/game/cityPlan/planszaStref.js';
import { encodePng } from '../webgpu/png.mjs';

const arg = (n, d) => { const k = process.argv.indexOf(`--${n}`); return k >= 0 ? process.argv[k + 1] : d; };
const OUT = arg('out', '.tmp/strefy');
const PX = Number(arg('px', 2));

/** Katalog elementów pierzei: ze spisu lz (rodzaj `pierzeja`) albo z planowanych wymiarów (front L + cokół 2 × 2,6 m). */
export function katalogPierzei(spis) {
  const zSpisu = (spis?.modele || []).filter((m) => m.rodzaj === 'pierzeja' && m.luk);
  if (zSpisu.length) return zSpisu.map((m) => ({ klocek: m.nazwa, klasa: m.klasa, dl: m.rzut[0], gl: m.rzut[1], yF: m.luk.yF, xMin: m.luk.xMin, xMax: m.luk.xMax }));
  const out = [];
  for (const [kl, Ls] of [['n', [24, 32, 44, 60, 80]], ['w', [24, 32, 44, 60, 80]], ['h', [32, 44, 60]]]) {
    for (const L of Ls) out.push({ klocek: `lz-pz-${L}-${kl}`, klasa: kl, dl: L + 5.2, gl: 23.2, yF: -11.6, xMin: -(L + 5.2) / 2, xMax: (L + 5.2) / 2 });
  }
  return out;
}

if (process.argv[1]?.endsWith('plansza-lukow.mjs')) {
  const sciezkaSpisu = 'dema/budynki-miasta/lz/spis.json';
  const spis = existsSync(sciezkaSpisu) ? JSON.parse(readFileSync(sciezkaSpisu, 'utf8')) : null;
  const pierzeje = katalogPierzei(spis);
  const wieze = KATALOG_STREF.filter((k) => !k.siatka);
  const kwartal = KATALOG_STREF.find((k) => k.siatka);
  const strefy = strefyPlanszy();
  const wyniki = strefy.map((s) => {
    const t0 = performance.now();
    const w = zabudujStrefeLukami(s, { ziarno: 7, pierzeje, wieze, kwartal });
    return { s, w, ms: performance.now() - t0 };
  });
  const Z = 2050, N = Math.ceil((2 * Z) / PX);
  const img = new Uint8Array(N * N * 4);
  const BARWY = { n: [250, 200, 60], w: [240, 120, 60], h: [210, 70, 200], wieza: [90, 170, 235], kwartal: [150, 150, 150] };
  for (let k = 0; k < N * N; k++) { img[k * 4] = 24; img[k * 4 + 1] = 26; img[k * 4 + 2] = 30; img[k * 4 + 3] = 255; }
  const plot = (x, y, [r, g, b]) => {
    const ix = Math.floor((x + Z) / PX), iy = Math.floor((Z - y) / PX);
    if (ix < 0 || iy < 0 || ix >= N || iy >= N) return;
    const o = (iy * N + ix) * 4; img[o] = r; img[o + 1] = g; img[o + 2] = b;
  };
  const wypelnij = (q, barwa) => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of q) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    for (let y = y0; y <= y1; y += PX * 0.5) for (let x = x0; x <= x1; x += PX * 0.5) {
      let wew = false;
      for (let i = 0, j = q.length - 1; i < q.length; j = i++) if ((q[j][1] > y) !== (q[i][1] > y) && x < ((q[i][0] - q[j][0]) * (y - q[j][1])) / (q[i][1] - q[j][1]) + q[j][0]) wew = !wew;
      if (wew) plot(x, y, barwa);
    }
  };
  for (const { s, w } of wyniki) {
    const r = ramkaKsztaltu(s.ksztalt);
    for (let y = r.y0; y <= r.y1; y += PX) for (let x = r.x0; x <= r.x1; x += PX) if (odlKsztaltu(s.ksztalt, x, y) < 0) plot(x, y, [70, 68, 64]);
    for (const b of w.budynki) {
      if (b.luk) {
        const kl = /-([nwh])$/.exec(b.klocek)?.[1] || 'n';
        const qs = lancuchRzutu({ ...b, ...b.luk, gl: b.gl }, 3);
        for (const q of qs) wypelnij(q, BARWY[kl]);
        for (const q of qs) { const [a, c] = [q[0], q[1]]; for (let t = 0; t <= 1; t += 0.05) plot(a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t, [255, 255, 255]); }
      } else {
        const c = Math.cos(b.obrot), sn = Math.sin(b.obrot), hx = b.dl / 2, hy = b.gl / 2;
        wypelnij([[b.x - c * hx + sn * hy, b.y - sn * hx - c * hy], [b.x + c * hx + sn * hy, b.y + sn * hx - c * hy], [b.x + c * hx - sn * hy, b.y + sn * hx + c * hy], [b.x - c * hx - sn * hy, b.y - sn * hx + c * hy]], b.rola === 'siatka' ? BARWY.kwartal : BARWY.wieza);
      }
    }
    for (const P of naWielokaty(s.ksztalt, { tol: 0.4 })) {
      for (let k = 0; k < P.p.length; k++) {
        const A = P.p[k], B = P.p[(k + 1) % P.p.length], L = Math.hypot(B[0] - A[0], B[1] - A[1]);
        for (let t = 0; t <= L; t += PX * 0.5) plot(A[0] + (B[0] - A[0]) * t / L, A[1] + (B[1] - A[1]) * t / L, [120, 220, 255]);
      }
    }
  }
  mkdirSync(OUT, { recursive: true });
  writeFileSync(`${OUT}/plansza-lukow.png`, encodePng({ width: N, height: N, data: img }));
  const raport = wyniki.map(({ s, w, ms }) => ({ strefa: s.nazwa, ...w.liczby, ms: Math.round(ms), role: w.budynki.reduce((o, b) => ((o[b.rola] = (o[b.rola] || 0) + 1), o), {}) }));
  writeFileSync(`${OUT}/plansza-lukow.json`, JSON.stringify(raport, null, 1));
  for (const r of raport) console.log(`${r.strefa.padEnd(26)} budynki ${String(r.budynki).padStart(3)} (gięte ${String(r.giete).padStart(3)})  pokrycie ${(r.pokrycie * 100).toFixed(1).padStart(5)}%  front ${(r.front * 100).toFixed(1).padStart(5)}%  ${String(r.ms).padStart(5)} ms  ${JSON.stringify(r.role)}`);
  console.log(`→ ${OUT}/plansza-lukow.png`);
}
