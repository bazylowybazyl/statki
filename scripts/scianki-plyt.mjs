// node scripts/scianki-plyt.mjs <katalog zestawu> <model źródłowy.glb> [--sucho] [--raport plik.json] [--watki 4]
//
// ŚCIANKI PŁYT WEDŁUG MODELU SPRZED CIĘCIA. Eksport tnie okręt na płyty i zamyka każde cięcie jednym wielokątem na całym brzegu.
// Brzeg rzadko jest płaski, więc zwykły podział łączy odległe rogi: klin wystaje z gładkiej blachy albo pokrywa zasłania wnękę.
// W całym okręcie sąsiednie kawałki się stykają, czyli z zewnątrz ma być widać dokładnie to, co w modelu źródłowym — i według tego
// (obraz gry po `naprawTrojkaty`, 32 kierunki) każdy taki wielokąt dostaje podział, który najmniej odchodzi od źródła:
//   plik   — podział z eksportu (prawdziwa, lekko niepłaska ściana modelu),
//   pole   — najmniejsze pole (ścianka cięcia biegnie wzdłuż blachy; zwykły wybór, gdy nic nie widać),
//   zrodlo — najmniejsze pole poza powierzchnią modelu (ściana zrośnięta z zaślepką),
//   bez    — jak `zrodlo`, ale bez trójkątów poza powierzchnią modelu (pokrywa na wnęce).
// ŁATY: kawałek ściany zgubiony przy cięciu (z zewnątrz widać dziurę, obok jest reszta tej samej ściany) wraca z modelu źródłowego.
// Podziały i łaty nie ruszają brył ani mocowań, więc szkielet pasuje dalej. Po zapisie: hullfall-lod.mjs i hullfall-lod-posredni.mjs.
// Zestaw: `<katalog>/<nazwa katalogu>-plyty.glb`, `plyty.json`, `rzadki/plyty.json` (poprawiane są w nich liczby trójkątów).
// Obraz liczą 4 wątki (`--watki N`): ~20–40 s na okręt.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { basename, join } from 'node:path';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { naprawTrojkaty } from '../src/okrety-szkielet/obraz/naprawaTrojkatow.js';
import { kierunkiSfery } from './statki-glb-gry.mjs';

const KAT = Math.cos(35 * Math.PI / 180);         // trójkąt odchylony od normalnej wielokąta o więcej — wielokąt do oceny
const OBJ_MAT = 8192, WIEZE = /bron-|wieza-glowna|^Bateria |^Obrona /, NAKLEJKI = /naklejk|napis/;
const LICO = 0.12, TOL_Z = 0.3, TOL_N = 0.9, TOL_BARWY = 0.3, PROG = 2;   // j., j., cos, suma |sRGB|, j.² (suma z kierunków)
const WERSJE = ['plik', 'pole', 'zrodlo', 'bez'];

// ---------------------------------------------------------------- GLB
const TYP = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const ILE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
function czytaj(plik) {
  const b = readFileSync(plik), n = b.readUInt32LE(12), js = JSON.parse(b.toString('utf8', 20, 20 + n)), p0 = b.byteOffset + 28 + n;
  const tab = js.accessors.map((a) => {
    const v = js.bufferViews[a.bufferView], T = TYP[a.componentType], k = ILE[a.type], w = T.BYTES_PER_ELEMENT * k, s = v.byteStride || w, o = p0 + (v.byteOffset || 0) + (a.byteOffset || 0);
    if (s === w) return new T(b.buffer.slice(o, o + a.count * w));
    const out = new Uint8Array(a.count * w), src = new Uint8Array(b.buffer, o, (a.count - 1) * s + w);
    for (let i = 0; i < a.count; i++) out.set(src.subarray(i * s, i * s + w), i * w);
    return new T(out.buffer);
  });
  return { js, tab };
}
/** Jeden bufor, po jednym widoku na tablicę (tak zapisuje Blender); tylko tablice używane przez siatki. */
function zapisz(plik, js, tab) {
  const uzyte = [...new Set(js.meshes.flatMap((m) => m.primitives.flatMap((p) => [...Object.values(p.attributes), p.indices])))].sort((a, b) => a - b), nr = new Map(uzyte.map((i, k) => [i, k]));
  for (const m of js.meshes) for (const p of m.primitives) { for (const k in p.attributes) p.attributes[k] = nr.get(p.attributes[k]); p.indices = nr.get(p.indices); }
  const kaw = [], widoki = []; let o = 0;
  const acc = uzyte.map((i, nrW) => {
    const a = { ...js.accessors[i] }, t = tab[i], k = ILE[a.type], cel = js.bufferViews[a.bufferView].target, b = Buffer.from(t.buffer, t.byteOffset, t.byteLength), z = (4 - b.length % 4) % 4;
    widoki.push({ buffer: 0, byteOffset: o, byteLength: b.length, ...(cel ? { target: cel } : {}) }); kaw.push(b, Buffer.alloc(z)); o += b.length + z;
    a.bufferView = nrW; a.count = t.length / k; delete a.byteOffset;
    if (a.min) { a.min = Array(k).fill(Infinity); a.max = Array(k).fill(-Infinity); for (let j = 0; j < t.length; j++) { const e = j % k; if (t[j] < a.min[e]) a.min[e] = t[j]; if (t[j] > a.max[e]) a.max[e] = t[j]; } }
    return a;
  });
  js.accessors = acc; js.bufferViews = widoki; js.buffers = [{ byteLength: o }];
  let t = Buffer.from(JSON.stringify(js), 'utf8'); t = Buffer.concat([t, Buffer.alloc((4 - t.length % 4) % 4, 32)]);
  const g = Buffer.alloc(20), h = Buffer.alloc(8); g.write('glTF', 0, 'latin1'); g.writeUInt32LE(2, 4); g.writeUInt32LE(28 + t.length + o, 8); g.writeUInt32LE(t.length, 12); g.write('JSON', 16, 'latin1'); h.writeUInt32LE(o, 0); h.write('BIN\0', 4, 'latin1');
  writeFileSync(plik, Buffer.concat([g, t, h, ...kaw]));
}
const mnoz = (a, b) => { const o = new Float64Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
function macierz(w) {
  if (w.matrix) return Float64Array.from(w.matrix);
  const [tx, ty, tz] = w.translation || [0, 0, 0], [x, y, z, q] = w.rotation || [0, 0, 0, 1], [a, b, c] = w.scale || [1, 1, 1];
  return Float64Array.from([(1 - 2 * (y * y + z * z)) * a, 2 * (x * y + z * q) * a, 2 * (x * z - y * q) * a, 0, 2 * (x * y - z * q) * b, (1 - 2 * (x * x + z * z)) * b, 2 * (y * z + x * q) * b, 0,
    2 * (x * z + y * q) * c, 2 * (y * z - x * q) * c, (1 - 2 * (x * x + y * y)) * c, 0, tx, ty, tz, 1]);
}
/** Siatki sceny z macierzą węzła; układ modelu gry: +X dziób, +Y lewa burta, +Z góra (glTF: y w górę). */
function siatki({ js }) {
  const out = [], idz = (i, r) => { const w = js.nodes[i], m = r ? mnoz(r, macierz(w)) : macierz(w); if (w.mesh !== undefined) out.push({ nazwa: w.name || js.meshes[w.mesh].name, mesh: w.mesh, m }); for (const c of w.children || []) idz(c, m); };
  for (const i of js.scenes[js.scene || 0].nodes) idz(i, null);
  return out;
}
const wUkladzie = (m, x, y, z, w, o, i) => { const a = m[0] * x + m[4] * y + m[8] * z + m[12] * w, b = m[1] * x + m[5] * y + m[9] * z + m[13] * w, c = m[2] * x + m[6] * y + m[10] * z + m[14] * w; o[i] = a; o[i + 1] = -c; o[i + 2] = b; };
const barwa = (m) => (m?.pbrMetallicRoughness?.baseColorFactor || [0.8, 0.8, 0.8]).slice(0, 3).map((v) => v ** (1 / 2.2));

// ---------------------------------------------------------------- wielokąty eksportu
/** Trójkąty o jednej normalnej, połączone krawędziami (ten sam punkt = ten sam numer) = jeden wielokąt. Tylko te z odchylonym trójkątem. */
function zleWielokaty(P, N, I) {
  const n = I.length / 3, plaski = new Uint8Array(n), zly = new Uint8Array(n); let sa = false;
  for (let t = 0; t < n; t++) {
    const [a, b, c] = [I[3 * t] * 3, I[3 * t + 1] * 3, I[3 * t + 2] * 3]; let r = 0;
    for (let e = 0; e < 3; e++) r = Math.max(r, Math.abs(N[a + e] - N[b + e]), Math.abs(N[a + e] - N[c + e]));
    if (r > 1e-3) continue; plaski[t] = 1;
    const [x, y, z, l] = iloczyn(P, a, b, c), m = Math.hypot(N[a], N[a + 1], N[a + 2]);
    if (l / 2 > 0.01 && (x * N[a] + y * N[a + 1] + z * N[a + 2]) < KAT * l * m) { zly[t] = 1; sa = true; }
  }
  if (!sa) return [];
  const kr = new Map(), nW = P.length / 3; for (let t = 0; t < n; t++) if (plaski[t]) for (let q = 0; q < 3; q++) kr.set(I[3 * t + q] * nW + I[3 * t + (q + 1) % 3], t);
  const byl = new Uint8Array(n), out = [];
  for (let t = 0; t < n; t++) {
    if (!zly[t] || byl[t]) continue; const g = [t]; byl[t] = 1;
    for (let i = 0; i < g.length; i++) for (let q = 0; q < 3; q++) { const s = kr.get(I[3 * g[i] + (q + 1) % 3] * nW + I[3 * g[i] + q]); if (s !== undefined && !byl[s]) { byl[s] = 1; g.push(s); } }
    out.push(g.sort((a, b) => a - b));
  }
  return out;
}
function iloczyn(P, a, b, c) { const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; return [x, y, z, Math.sqrt(x * x + y * y + z * z)]; }
/** Obwód wielokąta z jego trójkątów (obrót wokół punktu — obwód może przejść przez ten sam punkt dwa razy); null — nie jeden obwód. */
function obwod(I, g) {
  const nast = new Map(), k = (a, b) => a + ',' + b; for (const t of g) for (let q = 0; q < 3; q++) nast.set(k(I[3 * t + q], I[3 * t + (q + 1) % 3]), I[3 * t + (q + 2) % 3]);
  const wolne = []; for (const e of nast.keys()) { const [a, b] = e.split(','); if (!nast.has(k(b, a))) wolne.push([+a, +b]); }
  if (nast.size !== 3 * g.length || wolne.length !== g.length + 2) return null;
  const [a0, b0] = wolne[0], o = []; let a = a0, b = b0;
  while (o.length <= wolne.length) { o.push(a); let c = nast.get(k(a, b)); while (nast.has(k(c, b))) c = nast.get(k(c, b)); a = b; b = c; if (a === a0 && b === b0) return o.length === wolne.length ? o : null; }
  return null;
}
/** Obwód bez punktów leżących na prostych krawędziach: { rogi, miedzy[i] — punkty pominięte za rogiem i }. */
function rogi(Q, o) {
  let L = o.map((v) => ({ v, m: [] })), zm = true;
  while (zm && L.length > 3) {
    zm = false;
    for (let i = 0; i < L.length && L.length > 3; i++) {
      const p = L[(i + L.length - 1) % L.length], s = L[i], q = L[(i + 1) % L.length], a = 3 * p.v, b = 3 * s.v, c = 3 * q.v;
      const x = Q[c] - Q[a], y = Q[c + 1] - Q[a + 1], z = Q[c + 2] - Q[a + 2], l2 = x * x + y * y + z * z, f = l2 > 1e-12 ? ((Q[b] - Q[a]) * x + (Q[b + 1] - Q[a + 1]) * y + (Q[b + 2] - Q[a + 2]) * z) / l2 : -1;
      if (f <= 0 || f >= 1 || Math.hypot(Q[b] - Q[a] - f * x, Q[b + 1] - Q[a + 1] - f * y, Q[b + 2] - Q[a + 2] - f * z) > 0.004) continue;
      p.m.push(s.v, ...s.m); L.splice(i, 1); zm = true; i--;
    }
  }
  return { rogi: L.map((e) => e.v), miedzy: L.map((e) => e.m) };
}
/** Podział obwodu o najmniejszym koszcie; koszt(a, b, c) w punktach; dłuższe krawędzie odrobinę droższe (rozstrzyga na płaskim). */
function podziel(Q, { rogi: R, miedzy }, koszt) {
  const n = R.length, W = new Float64Array(n * n), K = new Int32Array(n * n), L = (i, j) => { const a = 3 * R[i], b = 3 * R[j]; return (Q[a] - Q[b]) ** 2 + (Q[a + 1] - Q[b + 1]) ** 2 + (Q[a + 2] - Q[b + 2]) ** 2; };
  for (let s = 2; s < n; s++) for (let i = 0; i + s < n; i++) { const j = i + s; let naj = Infinity, kn = i + 1; for (let k = i + 1; k < j; k++) { const w = W[i * n + k] + W[k * n + j]; if (w >= naj) continue; const c = w + koszt(3 * R[i], 3 * R[k], 3 * R[j]) + 1e-4 * (L(i, k) + L(k, j)); if (c < naj) { naj = c; kn = k; } } W[i * n + j] = naj; K[i * n + j] = kn; }
  const T = [], stos = [[0, n - 1]];
  while (stos.length) { const [i, j] = stos.pop(); if (j - i < 2) continue; const k = K[i * n + j]; T.push([i, k, j]); stos.push([i, k], [k, j]); }
  // punkty pominięte na prostych krawędziach wracają: trójkąt dzielony wachlarzem, bez styków T
  const out = [];
  for (const [i, k, j] of T) {
    const [x, y, z, l] = iloczyn(Q, 3 * R[i], 3 * R[k], 3 * R[j]), nn = l > 1e-9 ? [x / l, y / l, z / l] : null, w = (a, b) => ((b - a + n) % n === 1 ? miedzy[a] : []), tr = (a, b, c, ab, bc, ca) => {
      if (ab.length) { const p = [a, ...ab, b]; for (let e = 0; e + 1 < p.length; e++) tr(p[e], p[e + 1], c, [], e + 2 === p.length ? bc : [], e ? [] : ca); } else if (bc.length) tr(b, c, a, bc, ca, []); else if (ca.length) tr(c, a, b, ca, [], []); else out.push({ t: [a, b, c], n: nn });
    };
    tr(R[i], R[k], R[j], w(i, k), w(k, j), w(j, i));
  }
  return out;
}

// ---------------------------------------------------------------- siatka przestrzenna: czy punkt leży na powierzchni
class Powierzchnia {
  constructor(P, n, bok = 7) {
    this.P = P; this.bok = bok; const lo = this.lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < 9 * n; i++) { const e = i % 3; if (P[i] < lo[e]) lo[e] = P[i]; if (P[i] > hi[e]) hi[e] = P[i]; }
    for (let e = 0; e < 3; e++) lo[e] -= 1; this.d = [0, 1, 2].map((e) => Math.floor((hi[e] + 1 - lo[e]) / bok) + 1); const [dx, dy, dz] = this.d;
    this.N = new Float32Array(3 * n); for (let t = 0; t < n; t++) { const [x, y, z, l] = iloczyn(P, 9 * t, 9 * t + 3, 9 * t + 6); if (l > 1e-9) { this.N[3 * t] = x / l; this.N[3 * t + 1] = y / l; this.N[3 * t + 2] = z / l; } }
    const ile = new Uint32Array(dx * dy * dz + 1), po = (f) => { for (let t = 0; t < n; t++) {
      const i = 9 * t, a = [0, 1, 2].map((e) => Math.floor((Math.min(P[i + e], P[i + 3 + e], P[i + 6 + e]) - 0.2 - lo[e]) / bok)), b = [0, 1, 2].map((e) => Math.floor((Math.max(P[i + e], P[i + 3 + e], P[i + 6 + e]) + 0.2 - lo[e]) / bok)), duzy = (b[0] - a[0] + 1) * (b[1] - a[1] + 1) * (b[2] - a[2] + 1) > 8, N = this.N, D = N[3 * t] * P[i] + N[3 * t + 1] * P[i + 1] + N[3 * t + 2] * P[i + 2];
      for (let z = a[2]; z <= b[2]; z++) for (let y = a[1]; y <= b[1]; y++) for (let x = a[0]; x <= b[0]; x++) { if (duzy && Math.abs(N[3 * t] * (lo[0] + (x + 0.5) * bok) + N[3 * t + 1] * (lo[1] + (y + 0.5) * bok) + N[3 * t + 2] * (lo[2] + (z + 0.5) * bok) - D) > bok * 0.87 + 0.2) continue; f((z * dy + y) * dx + x, t); }
    } };
    po((k) => { ile[k + 1]++; }); for (let k = 0; k < ile.length - 1; k++) ile[k + 1] += ile[k]; const w = ile.slice(), L = new Uint32Array(ile[ile.length - 1]); po((k, t) => { L[w[k]++] = t; }); this.od = ile; this.L = L;
  }
  /** Trójkąt o normalnej równoległej do n (cos > 0,95) w odległości r od punktu. */
  blisko(x, y, z, nx, ny, nz, r = LICO) {
    const [dx, dy, dz] = this.d, { lo, bok, P, N } = this, a = Math.floor((x - lo[0]) / bok), b = Math.floor((y - lo[1]) / bok), c = Math.floor((z - lo[2]) / bok); if (a < 0 || b < 0 || c < 0 || a >= dx || b >= dy || c >= dz) return false;
    const k = (c * dy + b) * dx + a;
    for (let i = this.od[k]; i < this.od[k + 1]; i++) {
      const t = this.L[i], u = N[3 * t], v = N[3 * t + 1], w = N[3 * t + 2]; if (Math.abs(u * nx + v * ny + w * nz) < 0.95) continue; const q = 9 * t, h = u * (x - P[q]) + v * (y - P[q + 1]) + w * (z - P[q + 2]); if (Math.abs(h) > r) continue;
      let wew = true; for (let e = 0; e < 3 && wew; e++) { const A = q + 3 * e, B = q + 3 * ((e + 1) % 3), ex = P[B] - P[A], ey = P[B + 1] - P[A + 1], ez = P[B + 2] - P[A + 2], fx = x - P[A], fy = y - P[A + 1], fz = z - P[A + 2]; if (u * (ey * fz - ez * fy) + v * (ez * fx - ex * fz) + w * (ex * fy - ey * fx) < -0.05 * Math.sqrt(ex * ex + ey * ey + ez * ez)) wew = false; }
      if (wew) return true;
    }
    return false;
  }
}

// ---------------------------------------------------------------- obraz z kierunków (wątki)
function raster(S, [ux, uy, vx, vy, vz, a, b, c], [x0, y0, w, H], h) {
  const zb = new Float32Array(w * H).fill(-1e9), nr = new Int32Array(w * H).fill(-1), { P, n } = S;
  for (let i = 0, t = 0; t < n; t++, i += 9) {
    const ax = (ux * P[i] + uy * P[i + 1]) / h - x0, bx = (ux * P[i + 3] + uy * P[i + 4]) / h - x0 - ax, cx = (ux * P[i + 6] + uy * P[i + 7]) / h - x0 - ax, xa = Math.max(0, Math.ceil(ax + Math.min(0, bx, cx) - 0.5)), xb = Math.min(w - 1, Math.floor(ax + Math.max(0, bx, cx) - 0.5)); if (xa > xb) continue;
    const ay = (vx * P[i] + vy * P[i + 1] + vz * P[i + 2]) / h - y0, by = (vx * P[i + 3] + vy * P[i + 4] + vz * P[i + 5]) / h - y0 - ay, cy = (vx * P[i + 6] + vy * P[i + 7] + vz * P[i + 8]) / h - y0 - ay, ya = Math.max(0, Math.ceil(ay + Math.min(0, by, cy) - 0.5)), yb = Math.min(H - 1, Math.floor(ay + Math.max(0, by, cy) - 0.5)); if (ya > yb) continue;
    const q = bx * cy - by * cx; if (Math.abs(q) < 1e-9) continue; const d0 = a * P[i] + b * P[i + 1] + c * P[i + 2], d1 = a * P[i + 3] + b * P[i + 4] + c * P[i + 5] - d0, d2 = a * P[i + 6] + b * P[i + 7] + c * P[i + 8] - d0;
    for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) { const px = x + 0.5 - ax, py = y + 0.5 - ay, s = (px * cy - py * cx) / q, r = (bx * py - by * px) / q; if (s < 0 || r < 0 || s + r > 1) continue; const k = d0 + s * d1 + r * d2, j = y * w + x; if (k > zb[j]) { zb[j] = k; nr[j] = t; } }
  }
  return { zb, nr };
}
/** Dla kierunków: pole [j.²] obrazu innego niż źródło na wielokąt i wersję (piksele, w których widać go w którejś wersji)
 *  oraz dziury na trójkąt źródła: widać go w modelu, a w ostatniej wersji jest tam coś głębiej albo nic ([suma pól, największe pole z jednego kierunku]). */
function patrz({ zrodlo, sceny, kierunki, PX }) {
  const blad = new Map(), dziury = new Map(), norm = (P, t) => { const [x, y, z, l] = iloczyn(P, 9 * t, 9 * t + 3, 9 * t + 6); return [x / l, y / l, z / l]; }, ost = sceny.length - 1;
  for (const [a, b, c] of kierunki) {
    const r = Math.hypot(a, b), ux = r > 1e-6 ? -b / r : 1, uy = r > 1e-6 ? a / r : 0, B = [ux, uy, -c * uy, c * ux, a * uy - b * ux, a, b, c], { P, n } = sceny[0]; let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < 9 * n; i += 3) { const x = B[0] * P[i] + B[1] * P[i + 1], y = B[2] * P[i] + B[3] * P[i + 1] + B[4] * P[i + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    const okno = [Math.floor(x0 / PX) - 1, Math.floor(y0 / PX) - 1, Math.ceil((x1 - x0) / PX) + 3, Math.ceil((y1 - y0) / PX) + 3], S = raster(zrodlo, B, okno, PX), R = sceny.map((s) => raster(s, B, okno, PX));
    const teraz = new Map();
    for (let j = 0; j < S.nr.length; j++) {
      const s = S.nr[j]; if (s >= 0 && (R[ost].nr[j] < 0 || R[ost].zb[j] < S.zb[j] - TOL_Z)) teraz.set(s, (teraz.get(s) || 0) + PX * PX);
      let widac = 0; for (let v = 0; v < R.length; v++) if (R[v].nr[j] >= 0 && sceny[v].I[R[v].nr[j]]) { widac = 1; break; } if (!widac) continue;
      const nS = s >= 0 ? norm(zrodlo.P, s) : null, kS = s >= 0 ? zrodlo.kol[zrodlo.M[s]] : null, zle = R.map((w, v) => { const t = w.nr[j]; if (t < 0 || s < 0) return t >= 0 || s >= 0; if (Math.abs(w.zb[j] - S.zb[j]) > TOL_Z) return true; const m = norm(sceny[v].P, t), k = sceny[v].kol[sceny[v].M[t]]; return Math.abs(m[0] * nS[0] + m[1] * nS[1] + m[2] * nS[2]) < TOL_N || Math.abs(k[0] - kS[0]) + Math.abs(k[1] - kS[1]) + Math.abs(k[2] - kS[2]) > TOL_BARWY; });
      const byly = []; for (let v = 0; v < R.length; v++) { const t = R[v].nr[j], q = t >= 0 ? sceny[v].I[t] : 0; if (!q || byly.includes(q)) continue; byly.push(q); let e = blad.get(q); if (!e) blad.set(q, e = new Float64Array(R.length)); for (let u = 0; u < R.length; u++) if (zle[u]) e[u] += PX * PX; }
    }
    dopiszDziury(dziury, teraz, (p) => [p, p]);
  }
  return { blad, dziury };
}
function dopiszDziury(do_, z, f = (e) => e) { for (const [t, p] of z) { const [s, m] = f(p), e = do_.get(t); if (e) { e[0] += s; e[1] = Math.max(e[1], m); } else do_.set(t, [s, m]); } }
const wspolna = (T) => { const w = new T.constructor(new SharedArrayBuffer(T.byteLength)); w.set(T); return w; };   // tablica widoczna w wątkach bez kopii
const KIERUNKI = [...kierunkiSfery(26), [0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0], [1, 0, 0], [-1, 0, 0]];

if (!isMainThread) { const { blad, dziury } = patrz(workerData); parentPort.postMessage({ blad: [...blad], dziury: [...dziury] }); } else await glowna();

async function glowna() {
const arg = process.argv.slice(2), sucho = arg.includes('--sucho'), opcja = (n) => { const i = arg.indexOf(n); return i >= 0 ? arg.splice(i, 2)[1] : null; }, plikRaportu = opcja('--raport'), watki = +(opcja('--watki') || 4);
const [katalog, plikZrodla] = arg.filter((a) => !a.startsWith('--'));
if (!katalog || !plikZrodla) throw new Error('node scripts/scianki-plyt.mjs <katalog zestawu> <model źródłowy.glb> [--sucho] [--raport plik.json] [--watki 4]');
const nazwa = basename(katalog), plikPlyt = join(katalog, `${nazwa}-plyty.glb`);

// ---------------------------------------------------------------- wczytanie
const t0 = performance.now(), sek = () => ((performance.now() - t0) / 1000).toFixed(0) + ' s';
const G = czytaj(plikPlyt), wezly = siatki(G), Z = czytaj(plikZrodla), uzyteSiatki = new Set();
const zrodlo = (() => { // zupa trójkątów modelu źródłowego bez wież i naklejek
  const P = [], M = []; for (const w of siatki(Z)) { if (WIEZE.test(w.nazwa) || NAKLEJKI.test(w.nazwa)) continue; for (const p of Z.js.meshes[w.mesh].primitives) { if (NAKLEJKI.test(Z.js.materials[p.material]?.name || '')) continue; const A = Z.tab[p.attributes.POSITION], I = Z.tab[p.indices], v = [0, 0, 0]; for (let i = 0; i < I.length; i++) { const k = 3 * I[i]; wUkladzie(w.m, A[k], A[k + 1], A[k + 2], 1, v, 0); P.push(v[0], v[1], v[2]); if (i % 3 === 0) M.push(p.material); } } }
  return { P: wspolna(Float32Array.from(P)), n: M.length, I: wspolna(new Uint32Array(1)), M: wspolna(Uint16Array.from(M)), kol: Z.js.materials.map(barwa) };
})();
const prym = [], wiel = [];
wezly.forEach((w, ob) => { if (uzyteSiatki.has(w.mesh)) throw new Error(`${w.nazwa}: siatka wspólna dla kilku obiektów`); uzyteSiatki.add(w.mesh);
  for (const p of G.js.meshes[w.mesh].primitives) {
    const A = G.tab[p.attributes.POSITION], B = G.tab[p.attributes.NORMAL], I = G.tab[p.indices], P = new Float32Array(A.length), N = new Float32Array(A.length); for (let i = 0; i < A.length; i += 3) { wUkladzie(w.m, A[i], A[i + 1], A[i + 2], 1, P, i); wUkladzie(w.m, B[i], B[i + 1], B[i + 2], 0, N, i); }
    const e = { ob, nazwa: w.nazwa, p, P, N, I, ruszone: new Uint8Array(I.length / 3), wiel: [], laty: [] }; prym.push(e);
    if (!WIEZE.test(w.nazwa)) for (const g of zleWielokaty(P, N, I)) { const W = { nr: wiel.length + 1, e, g }; for (const t of g) e.ruszone[t] = 1; e.wiel.push(W); wiel.push(W); }
  } });

// ---------------------------------------------------------------- podziały
const Zr = new Powierzchnia(zrodlo.P, zrodlo.n);
const reszta = (() => { const L = []; for (const e of prym) for (let t = 0; t < e.ruszone.length; t++) if (!e.ruszone[t] && !WIEZE.test(e.nazwa)) for (let q = 0; q < 3; q++) { const k = 3 * e.I[3 * t + q]; L.push(e.P[k], e.P[k + 1], e.P[k + 2]); } return new Powierzchnia(Float32Array.from(L), L.length / 9); })();
const PROBKI = [[1 / 3, 1 / 3, 1 / 3], [0.7, 0.15, 0.15], [0.15, 0.7, 0.15], [0.15, 0.15, 0.7]];
/** Udział trójkąta [na wolnej powierzchni modelu, na powierzchni zajętej przez inną ścianę, w środku lub w powietrzu]. */
function udzial(P, a, b, c, n) { let l = 0, d = 0; for (const [u, v, w] of PROBKI) { const x = P[a] * u + P[b] * v + P[c] * w, y = P[a + 1] * u + P[b + 1] * v + P[c + 1] * w, z = P[a + 2] * u + P[b + 2] * v + P[c + 2] * w; if (reszta.blisko(x, y, z, ...n)) d++; else if (Zr.blisko(x, y, z, ...n)) l++; } return [l / 4, d / 4, 1 - (l + d) / 4]; }
for (const W of wiel) {
  const { P, N, I } = W.e, nW = N.subarray(3 * I[3 * W.g[0]], 3 * I[3 * W.g[0]] + 3); let l = 0, s = 0;
  W.plik = W.g.map((t) => ({ t: [I[3 * t], I[3 * t + 1], I[3 * t + 2]], n: null }));
  for (const { t: [a, b, c] } of W.plik) { const [x, y, z, d] = iloczyn(P, 3 * a, 3 * b, 3 * c); if (d < 1e-6) continue; s += d / 2; l += d / 2 * udzial(P, 3 * a, 3 * b, 3 * c, [x / d, y / d, z / d])[0]; }
  W.pole0 = s; W.lico = s > 0 ? l / s : 1; const o = obwod(I, W.g); W.r = o && rogi(P, o); W.nW = [...nW];
  W.pole = W.r && W.r.rogi.length > 2 ? podziel(P, W.r, (a, b, c) => iloczyn(P, a, b, c)[3] / 2) : W.plik;
}
/** Podział według źródła: ściana modelu prawie za darmo, wnętrze po cenie pola, druga warstwa na cudzej ścianie drogo. */
function wedlugZrodla(W) {
  const { P } = W.e; if (!W.r || W.r.rogi.length < 4 || W.r.rogi.length > 130) return W.pole;
  return podziel(P, W.r, (a, b, c) => { const [x, y, z, d] = iloczyn(P, a, b, c); if (d < 1e-4) return d / 2; const [l, dub, w] = udzial(P, a, b, c, [x / d, y / d, z / d]); return d / 2 * (0.02 * l + 3 * dub + w); });
}
const bezZaslepek = (W, T) => T.filter(({ t: [a, b, c] }) => { const { P } = W.e, [x, y, z, d] = iloczyn(P, 3 * a, 3 * b, 3 * c); return d > 1e-4 && udzial(P, 3 * a, 3 * b, 3 * c, [x / d, y / d, z / d])[0] >= 0.5; });

// ---------------------------------------------------------------- obraz gry i ocena
const typOb = Uint8Array.from(wezly, (w) => (/^czesc__/.test(w.nazwa) ? 1 : 0)), kolG = G.js.materials.map(barwa), emis = G.js.materials.map((m) => (m.emissiveFactor || [0, 0, 0]).some((v) => v > 0));
/** Trójkąty całego okrętu po naprawie z gry (`partia.js`): położenie, normalna, barwa, numer wielokąta (0 — nieruszany). */
function obraz(wybor, laty = false) {
  let nW = 0, nT = 0; const L = prym.filter((e) => !WIEZE.test(e.nazwa)).map((e) => { const T = e.wiel.map((W) => ({ W, T: wybor(W) })), n = e.ruszone.reduce((s, v) => s + (v ? 0 : 1), 0) + T.reduce((s, v) => s + v.T.length, 0); const d = T.reduce((s, v) => s + (v.T === v.W.plik ? 0 : v.T.length), 0); const lt = laty ? e.laty.length : 0; nW += e.P.length / 3 + 3 * (d + lt); nT += n + lt; return { e, T }; });
  const pos = new Float32Array(3 * nW), nor = new Float32Array(3 * nW), id = new Uint32Array(nW), obj = new Float32Array(nW), idx = new Uint32Array(3 * nT); let w = 0, i = 0;
  for (const { e, T } of L) {
    const w0 = w, kod = e.ob + e.p.material * OBJ_MAT, k = e.P.length / 3; pos.set(e.P, 3 * w); nor.set(e.N, 3 * w); obj.fill(kod, w, w + k); w += k;
    for (let t = 0; t < e.ruszone.length; t++) if (!e.ruszone[t]) for (let q = 0; q < 3; q++) idx[i++] = w0 + e.I[3 * t + q];
    for (const { W, T: tr } of T) for (const { t, n } of tr) { if (tr === W.plik) { for (const v of t) { id[w0 + v] = W.nr; idx[i++] = w0 + v; } continue; } for (const v of t) { pos.set(e.P.subarray(3 * v, 3 * v + 3), 3 * w); nor.set(n || W.nW, 3 * w); obj[w] = kod; id[w] = W.nr; idx[i++] = w++; } }
    if (laty) for (const { p, n } of e.laty) for (const v of p) { pos.set(v, 3 * w); nor.set(n, 3 * w); obj[w] = kod; idx[i++] = w++; }
  }
  const zero = new Uint8Array(4 * nW), r = naprawTrojkaty({ pos, nor, col: new Uint8Array(id.buffer), skA: zero, skB: zero, obj, idx }, { objMat: OBJ_MAT, emisyjny: (m) => emis[m], typ: typOb }).g, n = r.idx.length / 3, nr = new Uint32Array(r.col.buffer, r.col.byteOffset, r.col.byteLength / 4), P = new Float32Array(new SharedArrayBuffer(36 * n)), I = new Uint32Array(new SharedArrayBuffer(4 * n)), M = new Uint16Array(new SharedArrayBuffer(2 * n));
  for (let t = 0; t < n; t++) { for (let q = 0; q < 3; q++) { const v = 3 * r.idx[3 * t + q]; P[9 * t + 3 * q] = r.pos[v]; P[9 * t + 3 * q + 1] = r.pos[v + 1]; P[9 * t + 3 * q + 2] = r.pos[v + 2]; } I[t] = nr[r.idx[3 * t]]; M[t] = Math.floor(r.obj[r.idx[3 * t]] / OBJ_MAT); }
  return { P, n, I, M, kol: kolG };
}
const dlugosc = (() => { let a = Infinity, b = -Infinity; for (const e of prym) for (let i = 0; i < e.P.length; i += 3) { if (e.P[i] < a) a = e.P[i]; if (e.P[i] > b) b = e.P[i]; } return b - a; })(), PX = Math.max(0.35, dlugosc / 1300);
/** `patrz` ze wszystkich kierunków w kilku wątkach. */
async function ocena(sceny) {
  const blad = new Map(), dziury = new Map(), kaw = Array.from({ length: watki }, (_, w) => KIERUNKI.filter((_, i) => i % watki === w)), lekka = ({ P, n, I, M, kol }) => ({ P, n, I, M, kol });
  await Promise.all(kaw.map((kierunki) => new Promise((ok, zle) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: { zrodlo: lekka(zrodlo), sceny: sceny.map(lekka), kierunki, PX }, execArgv: ['--no-warnings'] }); w.once('message', (r) => {
    for (const [q, e] of r.blad) { const s = blad.get(q); if (!s) blad.set(q, e); else for (let v = 0; v < e.length; v++) s[v] += e[v]; } dopiszDziury(dziury, r.dziury); ok(); }); w.once('error', zle); })));
  return { blad, dziury };
}
const suma = (b, v) => { let s = 0; for (const e of b.values()) s += e[v]; return s; };

// ---------------------------------------------------------------- wybór
const { blad: b1 } = await ocena([obraz((W) => W.plik), obraz((W) => W.pole)]), sporne = wiel.filter((W) => { const e = b1.get(W.nr); return e && Math.min(e[0], e[1]) > PROG; });
for (const W of wiel) { const e = b1.get(W.nr) || [0, 0]; W.kol = W.lico > 0.97 ? ['plik', 'pole'] : ['pole', 'plik']; W.wybor = W.kol.find((k) => e[WERSJE.indexOf(k)] <= Math.min(e[0], e[1]) + PROG); }
if (sporne.length) {
  for (const W of sporne) { W.zrodlo = wedlugZrodla(W); W.bez = bezZaslepek(W, W.zrodlo); }
  const S = new Set(sporne), { blad: b2 } = await ocena(WERSJE.map((k) => obraz((W) => (S.has(W) ? W[k] : W[W.wybor]))));
  for (const W of sporne) { const e = b2.get(W.nr); if (!e) continue; W.bledy = [...e]; const naj = Math.min(...e); W.wybor = [...W.kol, 'zrodlo', 'bez'].find((k) => e[WERSJE.indexOf(k)] <= naj + PROG + 0.02 * naj); }
}
// łaty: trójkąty źródła, w których widać dziurę (z jednej strony co najmniej ćwierć brakującego pola — nie skrawek przez szparę), bez części
// przykrytej płytami; tylko przy reszcie tej samej ściany (płaszczyzna, farba, wspólny brzeg) i nie węższe niż 2 j. (węższe to szczeliny
// i fazy płyt). Zginął cały kawałek: jego sąsiednie ściany i fazy (ta sama farba, wspólna krawędź) wracają za przyjętą łatą
const plaskie = (() => { // trójkąty płyt po wyborze, po płaszczyźnie i farbie
  const m = new Map(); for (const e of prym) { if (WIEZE.test(e.nazwa)) continue; const L = []; for (let t = 0; t < e.ruszone.length; t++) if (!e.ruszone[t]) L.push([e.I[3 * t], e.I[3 * t + 1], e.I[3 * t + 2]]); for (const W of e.wiel) for (const { t } of W[W.wybor]) L.push(t);
    for (const t of L) { const [x, y, z, l] = iloczyn(e.P, 3 * t[0], 3 * t[1], 3 * t[2]); if (l < 0.02) continue; const n = [x / l, y / l, z / l], d = n[0] * e.P[3 * t[0]] + n[1] * e.P[3 * t[0] + 1] + n[2] * e.P[3 * t[0] + 2], w = { e, t, n, d }; const k = Math.round(d / 2); for (const q of [k - 1, k, k + 1]) { let g = m.get(q); if (!g) m.set(q, g = []); g.push(w); } } }
  return m; })();
/** Wielokąt wypukły bez trójkąta (oba w płaszczyźnie [u, v]) → wypukłe resztki. */
function odejmij(Q, T) {
  const out = []; let srodek = Q; const s = Math.sign((T[1][0] - T[0][0]) * (T[2][1] - T[0][1]) - (T[1][1] - T[0][1]) * (T[2][0] - T[0][0])) || 1;
  for (let e = 0; e < 3 && srodek.length > 2; e++) { const [ax, ay] = T[e], [bx, by] = T[(e + 1) % 3], l = Math.hypot(bx - ax, by - ay) || 1, od = (p) => s * ((bx - ax) * (p[1] - ay) - (by - ay) * (p[0] - ax)) / l, w = [], z = [];
    for (let i = 0; i < srodek.length; i++) { const p = srodek[i], q = srodek[(i + 1) % srodek.length], dp = od(p), dq = od(q); if (dp >= -0.003) w.push(p); if (dp <= 0.003) z.push(p); if ((dp > 0.003 && dq < -0.003) || (dp < -0.003 && dq > 0.003)) { const f = dp / (dp - dq), x = [p[0] + f * (q[0] - p[0]), p[1] + f * (q[1] - p[1])]; w.push(x); z.push(x); } }
    if (z.length > 2) out.push(z); srodek = w; }
  return out;
}
/** Odległość punktu od brzegu trójkąta w płaszczyźnie. */
const odcinek = (c, T) => Math.min(...[0, 1, 2].map((e) => { const [ax, ay] = T[e], [bx, by] = T[(e + 1) % 3], dx = bx - ax, dy = by - ay, f = Math.max(0, Math.min(1, ((c[0] - ax) * dx + (c[1] - ay) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(c[0] - ax - f * dx, c[1] - ay - f * dy); }));
const poleW = (Q) => { let s = 0; for (let i = 0; i < Q.length; i++) { const p = Q[i], q = Q[(i + 1) % Q.length]; s += p[0] * q[1] - p[1] * q[0]; } return Math.abs(s) / 2; }, obwW = (Q) => Q.reduce((s, p, i) => s + Math.hypot(p[0] - Q[(i + 1) % Q.length][0], p[1] - Q[(i + 1) % Q.length][1]), 0);
let poleLat = 0, ileLat = 0; const kandydaci = [], { dziury } = await ocena([obraz((W) => W[W.wybor])]), farbyG = new Map(G.js.materials.map((m, i) => [m.name, i]));
for (const [t, [, widac]] of dziury) {
  if (widac < 2) continue; const P = zrodlo.P, a = 9 * t, [x, y, z, l] = iloczyn(P, a, a + 3, a + 6); if (l < 0.2) continue; const n = [x / l, y / l, z / l], d = n[0] * P[a] + n[1] * P[a + 1] + n[2] * P[a + 2], farba = farbyG.get(Z.js.materials[zrodlo.M[t]].name);
  const u = Math.abs(n[0]) < 0.7 ? [0, -n[2], n[1]] : [n[2], 0, -n[0]], lu = Math.hypot(...u); for (let e = 0; e < 3; e++) u[e] /= lu; const v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]], rz = (A, i) => [A[i] * u[0] + A[i + 1] * u[1] + A[i + 2] * u[2], A[i] * v[0] + A[i + 1] * v[1] + A[i + 2] * v[2]];
  const T0 = [rz(P, a), rz(P, a + 3), rz(P, a + 6)], lo = [0, 1].map((e) => Math.min(...T0.map((p) => p[e])) - 0.1), hi = [0, 1].map((e) => Math.max(...T0.map((p) => p[e])) + 0.1), obok = [];
  for (const s of [1, -1]) for (const w of plaskie.get(Math.round(s * d / 2)) || []) { if (Math.abs(w.n[0] * n[0] + w.n[1] * n[1] + w.n[2] * n[2] - s) > 0.002 || Math.abs(w.d - s * d) > 0.08) continue; const q = w.t.map((k) => rz(w.e.P, 3 * k)); if ([0, 1].some((e) => q.every((p) => p[e] < lo[e]) || q.every((p) => p[e] > hi[e]))) continue; obok.push({ w, q }); }
  let reszty = [T0]; for (const { q } of obok) { reszty = reszty.flatMap((Q) => odejmij(Q, q)); if (reszty.length > 400) break; }
  reszty = reszty.filter((Q) => poleW(Q) >= 0.05 && 2 * poleW(Q) / obwW(Q) >= 0.03); const pole = reszty.reduce((s, Q) => s + poleW(Q), 0); if (!reszty.length || widac < 0.1 * pole) continue;
  const styk = (q) => reszty.reduce((s, Q) => s + Q.reduce((w, p, i) => { const r = Q[(i + 1) % Q.length], l = Math.hypot(r[0] - p[0], r[1] - p[1]); return w + (l > 0.05 && [p, r].every((c) => odcinek(c, q) < 0.05) ? l : 0); }, 0), 0);
  const wzor = obok.filter(({ w }) => w.e.p.material === farba).map((o) => ({ ...o, l: styk(o.q) })).filter((o) => o.l > 0.5).sort((g, h) => h.l - g.l)[0];
  const zg = (T0[1][0] - T0[0][0]) * (T0[2][1] - T0[0][1]) - (T0[1][1] - T0[0][1]) * (T0[2][0] - T0[0][0]) > 0, kaw = reszty.map((Q) => { const p = Q.map((c) => [0, 1, 2].map((e) => c[0] * u[e] + c[1] * v[e] + d * n[e])); let w = 0; for (let i = 0; i < Q.length; i++) { const c = Q[i], r = Q[(i + 1) % Q.length]; w += c[0] * r[1] - c[1] * r[0]; } return w > 0 === zg ? p : p.reverse(); }), pk = kaw.flat();
  kandydaci.push({ w: wzor?.w, n, farba, kaw, pole, wraca: !!wzor && widac >= 0.25 * pole && reszty.some((Q) => poleW(Q) >= 6 && 2 * poleW(Q) / obwW(Q) >= 1), lo: [0, 1, 2].map((e) => Math.min(...pk.map((c) => c[e])) - 0.5), hi: [0, 1, 2].map((e) => Math.max(...pk.map((c) => c[e])) + 0.5) });
}
const krawedzie = (k) => k.kaw.flatMap((p) => p.map((c, i) => [c, p[(i + 1) % p.length]])), przy = (c, [a, b]) => { const v = [0, 1, 2].map((e) => b[e] - a[e]), f = Math.max(0, Math.min(1, [0, 1, 2].reduce((s, e) => s + (c[e] - a[e]) * v[e], 0) / (v[0] ** 2 + v[1] ** 2 + v[2] ** 2 || 1))); return Math.hypot(...[0, 1, 2].map((e) => c[e] - a[e] - f * v[e])) < 0.1; };
const stykaja = (k, q) => { const A = krawedzie(k), B = krawedzie(q), dlugie = ([a, b]) => Math.hypot(...[0, 1, 2].map((e) => a[e] - b[e])) > 0.5; return A.some((x) => dlugie(x) && B.some((y) => x.every((c) => przy(c, y)))) || B.some((y) => dlugie(y) && A.some((x) => y.every((c) => przy(c, x)))); };
for (let zm = true; zm;) { zm = false; for (const k of kandydaci) { if (k.wraca) continue; const q = kandydaci.find((c) => c.wraca && c.farba === k.farba && [0, 1, 2].every((e) => c.lo[e] < k.hi[e] && k.lo[e] < c.hi[e]) && stykaja(k, c)); if (q) { k.wraca = zm = true; k.w ||= q.w; } } }
for (const k of kandydaci) if (k.wraca) { poleLat += k.pole; for (const p of k.kaw) for (let i = 1; i + 1 < p.length; i++) { k.w.e.laty.push({ p: [p[0], p[i], p[i + 1]], n: k.n, wzor: k.w.t[0] }); ileLat++; } }
const { blad: b3, dziury: d3 } = await ocena([obraz((W) => W.plik), obraz((W) => W[W.wybor], true)]), ile = Object.fromEntries(WERSJE.map((k) => [k, wiel.filter((W) => W.wybor === k).length]));
console.log(`${nazwa}: wielokątów ${wiel.length} (${WERSJE.map((k) => `${k} ${ile[k]}`).join(', ')}); obraz inny niż model źródłowy: ${suma(b3, 0).toFixed(0)} -> ${suma(b3, 1).toFixed(0)} j.² (suma z ${KIERUNKI.length} kierunków); łaty ${ileLat} tr., ${poleLat.toFixed(0)} j.², dziury ${[dziury, d3].map((m) => [...m.values()].reduce((s, v) => s + v[0], 0).toFixed(0)).join(' -> ')} j.²; ${sek()}`);
const zostalo = [...b3].map(([nr, e]) => ({ W: wiel[nr - 1], przed: e[0], po: e[1] })).sort((a, b) => b.po - a.po);
const opisW = ({ W, przed, po }) => { const s = [0, 0, 0]; for (const t of W.g) for (let q = 0; q < 3; q++) for (let e = 0; e < 3; e++) s[e] += W.e.P[3 * W.e.I[3 * t + q] + e] / W.g.length / 3; return { obiekt: W.e.nazwa, material: G.js.materials[W.e.p.material].name, srodek: s.map(Math.round), wybor: W.wybor, przed: +przed.toFixed(1), po: +po.toFixed(1), bledy: W.bledy?.map((v) => +v.toFixed(1)), lico: +W.lico.toFixed(2), trojkatow: W.g.length }; };
for (const z of zostalo.slice(0, 6)) if (z.po > 20) { const o = opisW(z); console.log(`   zostało ${o.po} (było ${o.przed}) ${o.obiekt} [${o.material}] przy ${o.srodek.join(', ')}, wybór ${o.wybor}`); }
const opisL = (e) => { const P = e.laty.flatMap((l) => l.p), pole = e.laty.reduce((s, l) => s + iloczyn(l.p.flat(), 0, 3, 6)[3] / 2, 0); return { obiekt: e.nazwa, material: G.js.materials[e.p.material].name, trojkatow: e.laty.length, pole: +pole.toFixed(1), od: [0, 1, 2].map((c) => +Math.min(...P.map((v) => v[c])).toFixed(1)), do: [0, 1, 2].map((c) => +Math.max(...P.map((v) => v[c])).toFixed(1)) }; };
if (plikRaportu) writeFileSync(plikRaportu, JSON.stringify({ wielokaty: zostalo.map(opisW), laty: prym.filter((e) => e.laty.length).map(opisL).sort((a, b) => b.pole - a.pole) }, null, 1));

// ---------------------------------------------------------------- zapis
if (!sucho) {
  const ubylo = new Map(), dodaj = (n, u) => u && ubylo.set(n, (ubylo.get(n) || 0) + u); let zmian = 0;
  for (const e of prym) {
    const zm = e.wiel.filter((W) => W.wybor !== 'plik' && W[W.wybor] !== W.plik); if (!zm.length && !e.laty.length) continue; zmian += zm.length; dodaj(e.nazwa, -e.laty.length);
    const nowe = new Set(zm.flatMap((W) => W.g)), wpisy = [], I = []; let odwr = null; { const m = wezly[e.ob].m, det = m[0] * (m[5] * m[10] - m[6] * m[9]) - m[4] * (m[1] * m[10] - m[2] * m[9]) + m[8] * (m[1] * m[6] - m[2] * m[5]); odwr = (x, y, z) => { const gx = x, gy = z, gz = -y, v = [m[0] * gx + m[1] * gy + m[2] * gz, m[4] * gx + m[5] * gy + m[6] * gz, m[8] * gx + m[9] * gy + m[10] * gz], l = Math.hypot(...v) || 1; if (det < 0) throw new Error('odbita siatka'); return v.map((c) => c / l); }; }
    const kl = new Map(), punkt = (v, n) => { const k = n ? `${v}|${n.map((c) => Math.round(c * 1000)).join()}` : `${v}`; let i = kl.get(k); if (i === undefined) { kl.set(k, i = wpisy.length); wpisy.push({ v, n: n && odwr(...n) }); } return i; };
    for (let t = 0; t < e.ruszone.length; t++) if (!nowe.has(t)) for (let q = 0; q < 3; q++) I.push(punkt(e.I[3 * t + q], null));
    for (const W of zm) { for (const { t, n } of W[W.wybor]) for (const v of t) I.push(punkt(v, n || W.nW)); dodaj(e.nazwa, W.g.length - W[W.wybor].length); }
    const mw = wezly[e.ob].m, miejsce = ([x, y, z]) => { const g = [x - mw[12], z - mw[13], -y - mw[14]]; return [0, 1, 2].map((c) => g[0] * mw[4 * c] + g[1] * mw[4 * c + 1] + g[2] * mw[4 * c + 2]); };
    for (const { p, n, wzor } of e.laty) for (const v of p) { I.push(wpisy.length); wpisy.push({ v: wzor, n: odwr(...n), p: miejsce(v) }); }
    for (const [k, i] of [...Object.entries(e.p.attributes), ['indices', e.p.indices]]) {
      const a = G.js.accessors[i], s = ILE[a.type], T = k === 'indices' ? (wpisy.length < 65536 ? Uint16Array : Uint32Array) : TYP[a.componentType], t = k === 'indices' ? T.from(I) : new T(wpisy.length * s);
      if (k !== 'indices') wpisy.forEach(({ v, n, p }, j) => t.set(k === 'NORMAL' && n ? n : k === 'POSITION' && p ? p : G.tab[i].subarray(s * v, s * v + s), s * j));
      G.js.accessors.push({ ...a, componentType: k === 'indices' ? (T === Uint16Array ? 5123 : 5125) : a.componentType }); G.tab.push(t); if (k === 'indices') e.p.indices = G.tab.length - 1; else e.p.attributes[k] = G.tab.length - 1;
    }
  }
  // najpierw gotowe opisy, potem zapis: błąd w opisie nie zostawia płyt bez zgodnych liczb
  const opisy = []; if (ubylo.size) for (const p of ['plyty.json', 'rzadki/plyty.json'].map((f) => join(katalog, f)).filter(existsSync)) {
    let t = readFileSync(p, 'utf8'), r = 0; const licz = (wz, od, u) => { const m = new RegExp(wz, 'g'); m.lastIndex = od; const x = m.exec(t); if (!x) throw new Error(`${p}: brak ${wz}`); t = t.slice(0, x.index) + x[0].replace(x[1], +x[1] - u) + t.slice(m.lastIndex); };
    for (const [n, u] of ubylo) { const i = t.indexOf(`"nazwa":${JSON.stringify(n)}`, t.indexOf('"obiekty":[')); if (i < 0) throw new Error(`${p}: brak ${n}`); licz('"trojkaty":(\\d+)', i, u); r += u; } licz('"razemTrojkaty":(\\d+)', 0, r); JSON.parse(t); opisy.push([p, t]);
  }
  if (zmian || ileLat) zapisz(plikPlyt, G.js, G.tab); for (const [p, t] of opisy) writeFileSync(p, t);
  console.log(`   zapisane: zmienionych wielokątów ${zmian}, trójkątów mniej o ${[...ubylo.values()].reduce((s, v) => s + v, 0)}, ${sek()}`);
}
}
