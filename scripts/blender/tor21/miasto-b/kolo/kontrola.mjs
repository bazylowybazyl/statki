// Raster kontroli: woła go kontrola.py. Wejście: katalog z kontrola.json i kontrola.bin (float32: położenie, normalna, barwa + kod na narożnik).
// Każdy model z trzech stron w tylu pikselach, ile zajmuje na ekranie 1080 wierszy z odległości progu, po 3 × 3 próbki na piksel.
import fs from 'node:fs'; import path from 'node:path'; import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads'; import { fileURLToPath } from 'node:url';
const KIER = [[-.80, -.52, .30], [.62, -.74, .26], [-.3, .85, .42]], SS = 3, PX = 1158;
// barwa, jaką powierzchnia ma średnio w dzień: okna i ekrany to nie sama farba
const barwa = (r, g, b, k) => Math.abs(k - .35) < .01 ? [.15, .135, .115] : k > .55 ? [Math.min(1.3, r * 1.6 + .1), Math.min(1.3, g * 1.6 + .1), Math.min(1.3, b * 1.6 + .1)] : [r, g, b];

function obraz(V, od, ile, kier, s, r, m) {
  const l = Math.hypot(...kier), k = kier.map(q => q / l), al = Math.hypot(k[0], k[1]), a = [-k[1] / al, k[0] / al, 0], b = [k[1] * a[2] - k[2] * a[1], k[2] * a[0] - k[0] * a[2], k[0] * a[1] - k[1] * a[0]], w = m * SS, Z = new Float32Array(w * w).fill(-1e9), ID = new Int32Array(w * w).fill(-1), f = w / (2 * r), q = new Float64Array(9);
  for (let t = 0; t < ile; t++) {
    for (let i = 0; i < 3; i++) { const o = (od + t * 3 + i) * 10, x = V[o] - s[0], y = V[o + 1] - s[1], z = V[o + 2] - s[2]; q[i * 3] = w / 2 + (x * a[0] + y * a[1] + z * a[2]) * f; q[i * 3 + 1] = w / 2 + (x * b[0] + y * b[1] + z * b[2]) * f; q[i * 3 + 2] = x * k[0] + y * k[1] + z * k[2]; }
    const ar = (q[3] - q[0]) * (q[7] - q[1]) - (q[4] - q[1]) * (q[6] - q[0]); if (Math.abs(ar) < 1e-10) continue; const ia = 1 / ar, x0 = Math.max(0, Math.ceil(Math.min(q[0], q[3], q[6]) - .5)), x1 = Math.min(w - 1, Math.floor(Math.max(q[0], q[3], q[6]) - .5)), y0 = Math.max(0, Math.ceil(Math.min(q[1], q[4], q[7]) - .5)), y1 = Math.min(w - 1, Math.floor(Math.max(q[1], q[4], q[7]) - .5));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const px = x + .5 - q[0], py = y + .5 - q[1], u = (px * (q[7] - q[1]) - py * (q[6] - q[0])) * ia, v = ((q[3] - q[0]) * py - (q[4] - q[1]) * px) * ia; if (u < 0 || v < 0 || u + v > 1) continue; const d = q[2] + u * (q[5] - q[2]) + v * (q[8] - q[2]), i = y * w + x; if (d > Z[i] + 1e-4) { Z[i] = d; ID[i] = t; } }
  }
  const P = new Float32Array(m * m * 4); let tyl = 0, razem = 0;
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { const t = ID[y * w + x]; if (t < 0) continue; razem++; const o = (od + t * 3) * 10, e1 = [V[o + 10] - V[o], V[o + 11] - V[o + 1], V[o + 12] - V[o + 2]], e2 = [V[o + 20] - V[o], V[o + 21] - V[o + 1], V[o + 22] - V[o + 2]], n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], ln = Math.hypot(...n) || 1; if ((n[0] * k[0] + n[1] * k[1] + n[2] * k[2]) / ln < -.02) tyl++; const j = (Math.floor(y / SS) * m + Math.floor(x / SS)) * 4, kod = V[o + 9], c = barwa(V[o + 6], V[o + 7], V[o + 8], kod), nn = [V[o + 3] + V[o + 13] + V[o + 23], V[o + 4] + V[o + 14] + V[o + 24], V[o + 5] + V[o + 15] + V[o + 25]], h = kod > .55 ? 1 : .55 + .25 * nn[2] / 3 + .30 * Math.max(0, -.45 * nn[0] - .5 * nn[1] + .74 * nn[2]) / 3; P[j] += c[0] * h; P[j + 1] += c[1] * h; P[j + 2] += c[2] * h; P[j + 3]++; }
  for (let i = 0; i < P.length; i++) P[i] /= SS * SS; return { P, tyl: tyl / Math.max(1, razem) };
}

// średnia 3 × 3 piksele: tyle zostaje z wzoru po przejściu szumem między poziomami
function gladz(P, m) { const Q = P.slice(); for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) for (let c = 0; c < 4; c++) { let s = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const X = x + i, Y = y + j; if (X >= 0 && Y >= 0 && X < m && Y < m) s += Q[(Y * m + X) * 4 + c]; } P[(y * m + x) * 4 + c] = s / 9; } }

if (isMainThread) {
  const kat = process.argv[2], M = JSON.parse(fs.readFileSync(path.join(kat, 'kontrola.json'))), B = fs.readFileSync(path.join(kat, 'kontrola.bin')), sab = new SharedArrayBuffer(B.length); new Uint8Array(sab).set(B); const wyn = {}; let nr = 0; const N = 6; M.sort((a, b) => b.poziomy[0][1] - a.poziomy[0][1]);
  await Promise.all(Array.from({ length: N }, () => new Promise((ok, zle) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: sab }); const daj = () => { if (nr < M.length) w.postMessage(M[nr++]); else { w.terminate(); ok(); } }; w.on('message', q => { wyn[q.id] = q; daj(); }); w.on('error', zle); daj(); })));
  fs.writeFileSync(path.join(kat, 'wynik.json'), JSON.stringify(wyn));
} else {
  const V = new Float32Array(workerData);
  parentPort.on('message', (e) => {
    const w = { id: e.id, tyl: [0, 0, 0], roz: [[0, 0], [0, 0]] };
    for (const z of [0, 1]) { const m = Math.max(12, Math.min(700, Math.ceil(2 * e.r / (e.progi[z] / PX)))); let dp = 0, dc = 0, po = 0, sw = 0, sb = 0; for (const k of KIER) { const a = obraz(V, ...e.poziomy[z], k, e.srodek, e.r, m), b = obraz(V, ...e.poziomy[z + 1], k, e.srodek, e.r, m); w.tyl[z] = Math.max(w.tyl[z], a.tyl); w.tyl[z + 1] = Math.max(w.tyl[z + 1], b.tyl); gladz(a.P, m); gladz(b.P, m); for (let i = 0; i < a.P.length; i += 4) { dp += Math.abs(a.P[i + 3] - b.P[i + 3]); po += a.P[i + 3]; dc += (Math.abs(a.P[i] - b.P[i]) + Math.abs(a.P[i + 1] - b.P[i + 1]) + Math.abs(a.P[i + 2] - b.P[i + 2])) / 3; sw += (a.P[i] + a.P[i + 1] + a.P[i + 2]) / 3; sb += (b.P[i] + b.P[i + 1] + b.P[i + 2]) / 3; } } w.roz[z] = [dp / po, dc / sw, sb / sw]; }
    parentPort.postMessage(w);
  });
}
