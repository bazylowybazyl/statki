// Szerokie ulice dawnego miasta, które dochodzą do granicy Palma Nova: `node scripts/miasto-b-ulice.mjs` → assets/terra-nova/miasto-b/ulice-granicy.json.
// Aleje ogrodów (`src/game/miastoB/przejscie.js`) zaczynają się dokładnie na ich końcach, więc ulica nie urywa się na trawniku. Plan ulic powtarza
// się wzdłuż ringu z okresem zależnym od promienia planety, dlatego każda planeta ma własną listę. Uruchom po zmianie planera Terra Novy albo granicy.
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { planOrbity21 } from '../src/game/ringStocznia/orbita21.js';
import { rozwiniecie21 } from '../src/game/ringStocznia/dzielnice21.js';
import { utworzUkladB } from '../src/game/miastoB/uklad.js';
import { daneMiasta } from '../tests/helpers/miastoB.mjs';

const PLANETY = { ziemia: 6371000, planeta21: 5675000 }, SZEROKA = 25, W_GLAB = 760;
const z = readFileSync(new URL('../assets/terra-nova/miasto-21.bin', import.meta.url)), b = z[0] === 0x1f ? gunzipSync(z) : z, n = b.readUInt32LE(12), k = b.readUInt32LE(16);
const D = new Float32Array(b.buffer.slice(b.byteOffset + 32 + n * 32, b.byteOffset + 32 + n * 32 + k * 48)), wy = {};
for (const [nazwa, R] of Object.entries(PLANETY)) {
  const plan = planOrbity21({ x: 0, y: 0, R }, { x: 6.2e7, y: 2.6e7 }, { dlugosc: 1, gruboscBramy: 1, odRingu: 0, polowaObrysu: 1 }), d = daneMiasta(), U = utworzUkladB({ orbita: plan.orbita, dane: d.dane, mapy: d.mapy, osiedla: d.osiedla }), u = rozwiniecie21(U.orbita), [xL, xP] = [-750, 37800], odc = [], konce = new Map();
  const klucz = (x, t) => `${Math.round(x / 3)},${Math.round(t / 3)}`;
  for (let j = 0; j < D.length; j += 12) {
    if (D[j + 8] < SZEROKA || D[j + 1] > 8800 || Math.abs(D[j + 3] - D[j]) > 3000) continue;
    for (let q = Math.floor((U.s0 - 5000) / u.okres) - 1; q <= Math.ceil((U.s0 + 42000) / u.okres) + 1; q++) {
      const x0 = q * u.okres + D[j] * u.skala - U.s0, x1 = q * u.okres + D[j + 3] * u.skala - U.s0; if (Math.min(Math.abs(x0 - xL), Math.abs(x0 - xP)) > 1500) continue;
      const o = { a: [x0, D[j + 1]], b: [x1, D[j + 4]], sz: D[j + 8] }; odc.push(o); for (const p of [o.a, o.b]) for (const kk of [klucz(...p)]) (konce.get(kk) ?? konce.set(kk, []).get(kk)).push(o);
    }
  }
  const lista = [];
  for (const o of odc) {
    const da = U.granica.odlegloscRdzenia(o.a[0], Math.max(o.a[1], 1)), db = U.granica.odlegloscRdzenia(o.b[0], Math.max(o.b[1], 1)); if (!(da < 0 !== db < 0) || o.a[1] < 1200) continue;
    // idziemy od granicy w głąb dawnego miasta, zawsze najbardziej na wprost
    let p = da < 0 ? o.a : o.b, q = da < 0 ? o.b : o.a, od = o, dl = 0; if (Math.abs(q[0] - p[0]) < Math.abs(q[1] - p[1]) * .7) continue; const L = [p, q];
    while (dl < W_GLAB) { dl += Math.hypot(q[0] - p[0], q[1] - p[1]); const e = [q[0] - p[0], q[1] - p[1]], le = Math.hypot(...e) || 1; let naj = null, w = .8; for (const s of konce.get(klucz(...q)) ?? []) { if (s === od) continue; const c = Math.hypot(s.a[0] - q[0], s.a[1] - q[1]) < 5 ? s.b : s.a, f = [c[0] - q[0], c[1] - q[1]], cs = (f[0] * e[0] + f[1] * e[1]) / le / (Math.hypot(...f) || 1); if (cs > w) { w = cs; naj = [s, c]; } } if (!naj) break; p = q; q = naj[1]; od = naj[0]; L.push(q); }
    lista.push({ szer: Math.round(o.sz), p: L.map((v) => v.map((c) => Math.round(c * 10) / 10)) });
  }
  lista.sort((p, q) => p.p[0][0] - q.p[0][0] > 9000 ? 1 : p.p[0][0] - q.p[0][0] < -9000 ? -1 : p.p[0][1] - q.p[0][1]); wy[nazwa] = { przesuniecie: Math.round(U.przesuniecie), ulice: lista }; console.log(nazwa, U.przesuniecie.toFixed(1), lista.length, 'ulic:', lista.map((q) => `${q.p[0][0] | 0},${q.p[0][1] | 0}/${q.szer}m/${q.p.length}`).join('  '));
}
writeFileSync(new URL('../assets/terra-nova/miasto-b/ulice-granicy.json', import.meta.url), JSON.stringify({ opis: 'ulice szersze niż 25 m od granicy Palma Nova w głąb dawnego miasta, punkty (x, t) planu', ...wy }) + '\n');
