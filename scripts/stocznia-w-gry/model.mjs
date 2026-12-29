// Pakowanie obrazu stoczni wojskowej: `wypiek.npz` i `wypiek.json` z Blendera → `assets/terra-nova/stocznia-w/stocznia.bin` (gzip). Układ pliku czyta `src/3d/ringSzeroki/stocznia/plik.js`.
import fs from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { STOCZNIA_W } from '../../src/game/ringSzeroki/stocznia.js';
import { zbudujDuzyUklad } from '../../src/gra/duzyUklad.js';
import { DANE, MODEL, REPO, czytajNpz } from './wspolne.mjs';

const oct = (x, y, z) => { const s = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1; let u = x / s, v = y / s; if (z < 0) { const a = (1 - Math.abs(v)) * (u >= 0 ? 1 : -1), b = (1 - Math.abs(u)) * (v >= 0 ? 1 : -1); u = a; v = b; } return [Math.round((u * .5 + .5) * 4095), Math.round((v * .5 + .5) * 4095)]; };
/** Światło HDR w 32 bitach: trzy mantysy po 8 bitów i wspólny wykładnik. */
const rgbe = (r, g, b) => { const m = Math.max(r, g, b); if (!(m > 1e-5)) return 0; const e = Math.ceil(Math.log2(m) + 1e-9), k = 255 / 2 ** e, q = (v) => Math.max(0, Math.min(255, Math.round(v * k))); return (q(r) | q(g) << 8 | q(b) << 16 | (e + 128) << 24) >>> 0; };
/** Połowa szerokości świecącego paska w bajcie: 2 cm … 40 m, w skali logarytmicznej. */
export const kodPaska = (m) => Math.max(1, Math.min(255, Math.round(Math.log2(Math.max(m, .02) / .02) * 23.2)));

/**
 * Trójkąty świecące dostają zamiast normalnej kierunek w poprzek paska: z daleka shader poszerza go do szerokości piksela (`material.js`). Wierzchołek na boku paska jedzie na zewnątrz, więc pasek
 * rośnie w swojej płaszczyźnie. → { K: kierunki, polowa: metry }.
 */
export function paski(P, I, swieci) {
  const n = P.length / 3, K = new Float32Array(3 * n), polowa = new Float32Array(n).fill(Infinity), ile = new Uint16Array(n), v = (i) => [P[3 * i], P[3 * i + 1], P[3 * i + 2]], od = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], il = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], dl = (a) => Math.sqrt(il(a, a));
  for (let t = 0; t < I.length; t += 3) {
    if (!swieci(I[t])) continue; const R = [v(I[t]), v(I[t + 1]), v(I[t + 2])]; let naj = 0, k0 = 0; for (let k = 0; k < 3; k++) { const d = dl(od(R[(k + 1) % 3], R[k])); if (d > naj) { naj = d; k0 = k; } } if (naj < 1e-6) continue;
    // pasek to para trójkątów; najdłuższym bokiem bywa przekątna, więc kierunek paska bierze się z dłuższego z dwóch pozostałych
    const a = (k0 + 1) % 3, b = (k0 + 2) % 3, e1 = od(R[b], R[a]), e2 = od(R[k0], R[b]), t0 = dl(e1) > dl(e2) ? e1 : e2, l = dl(t0) || 1, T = t0.map((q) => q / l), S = [0, 1, 2].map((k) => (R[0][k] + R[1][k] + R[2][k]) / 3), pole = dl([e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]), pol = pole / l / 2;
    for (let k = 0; k < 3; k++) { const i = I[t + k], d = od(R[k], S), w = il(d, T), q = d.map((x, c) => x - T[c] * w), m = dl(q) || 1; for (let c = 0; c < 3; c++) K[3 * i + c] += q[c] / m; polowa[i] = Math.min(polowa[i], pol); ile[i]++; }
  }
  for (let i = 0; i < n; i++) if (ile[i]) { const l = Math.hypot(K[3 * i], K[3 * i + 1], K[3 * i + 2]) || 1; for (let c = 0; c < 3; c++) K[3 * i + c] /= l; } return { K, polowa };
}

/** Dane jednego poziomu → strefy pliku. `kSlonca` — natężenie Słońca, przez które mnoży się wypieczone odbicie. */
function strefyPoziomu(Z, k, paleta, kSlonca, doklej) {
  const [P, N, M, S, I, L, E, O] = ['P', 'N', 'M', 'S', 'I', 'L', 'E', 'O'].map((n) => Z[n + k].dane), wy = [], swieci = (i) => !!paleta[M[i]].em, W = paski(P, I, swieci), nowy = new Int32Array(P.length / 3);
  for (let st = 0; st < 9; st++) {
    const lista = [], idx = []; nowy.fill(-1); for (let t = 0; t < I.length; t += 3) if (S[I[t]] === st) for (let q = 0; q < 3; q++) { const i = I[t + q]; if (nowy[i] < 0) { nowy[i] = lista.length; lista.push(i); } idx.push(nowy[i]); } if (!lista.length) continue;
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (const i of lista) for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], P[3 * i + c]); hi[c] = Math.max(hi[c], P[3 * i + c]); } const krok = lo.map((v, c) => Math.max((hi[c] - v) / 65535, 1e-6)), V = new Uint32Array(4 * lista.length);
    lista.forEach((i, j) => {
      const q = [0, 1, 2].map((c) => Math.round((P[3 * i + c] - lo[c]) / krok[c])), em = swieci(i), A = em ? W.K : N, [u, v] = oct(A[3 * i], A[3 * i + 1], A[3 * i + 2]);
      V[4 * j] = q[0] | q[1] << 16; V[4 * j + 1] = (q[2] | M[i] << 16 | Math.max(0, Math.min(255, Math.round(E[i] * 230))) << 24) >>> 0; V[4 * j + 2] = (u | v << 12 | (em ? kodPaska(W.polowa[i]) : 0) << 24) >>> 0; V[4 * j + 3] = rgbe(...[0, 1, 2].map((c) => L[3 * i + c] + O[3 * i + c] * kSlonca[c]));
    });
    wy.push({ nr: st, ile: lista.length, trojkaty: idx.length / 3, od: lo, krok, pudlo: [...lo, ...hi], V: doklej(V), I: doklej(lista.length > 65535 ? Uint32Array.from(idx) : Uint16Array.from(idx)), szeroki: lista.length > 65535 });
  }
  return wy;
}

/** Kierunek ku Słońcu w osiach stoczni, policzony z układu gry: Słońce stoi w skończonej odległości, więc przy stoczni świeci pod innym kątem niż przy porcie R01. */
export function slonceStoczni() {
  const u = zbudujDuzyUklad(), { orbita: o, srodek: S } = u.planets.find((p) => p.ringTN).ringTN.plan, a = o.kat - STOCZNIA_W.s / o.r, c = Math.cos(a), s = Math.sin(a), dx = u.SUN.x - S.x - o.r * c, dy = -u.SUN.y - S.y - o.r * s, l = Math.hypot(dx, dy); return [(dx * s - dy * c) / l, (dx * c + dy * s) / l, 0];
}
/** Gniazdo gracza ma własny, sześć razy gęstszy kawałek mapy: łuki nad okrętem są cieńsze niż trzy teksele dużej. `box` — gdzie obowiązuje [x0, y0, z0, x1, y1, z1]. */
function cienGniazda(L) { const box = [-6640, 5930, -250, -5820, 6480, 360], rogi = [[0, 1], [0, 4], [3, 1], [3, 4]], K = rogi.map(([a, b]) => box[a] * L[1] - box[b] * L[0]), N = rogi.map(([a, b]) => box[a] * L[0] + box[b] * L[1]); return { szer: 1024, wys: 640, u: [Math.min(...K) - 4, Math.max(...K) + 4], z: [box[2] - 4, box[5] + 4], s: [Math.min(...N) - 20, Math.max(...N) + 40], box }; }
const CIEN = Object.freeze({ szer: 4096, wys: 768, u: [-8600, 15600], z: [-1900, 2640] }), GESCIEJ = 4;
/**
 * Mapa cienia, dwa bajty na teksel: 13 bitów to droga najbliższej Słońcu powierzchni wzdłuż promieni (0 — nic), 3 bity to część teksela, którą ta powierzchnia zajmuje (1/8…1). Dzięki części
 * brzeg cienia leży tam, gdzie krawędź bryły, a nie na granicy teksela. Kolumny rosną z `u` w poprzek promieni, wiersze z wysokością. Rysuje ją procesor z trójkątów poziomu 0, szesnaście próbek na teksel.
 */
export function mapaCienia(P, I, L, okno = CIEN) {
  const { szer, wys, u, z } = okno, W = szer * GESCIEJ, H = wys * GESCIEJ, D = new Float32Array(W * H).fill(-Infinity), kx = W / (u[1] - u[0]), ky = H / (z[1] - z[0]), X = [0, 0, 0], Y = [0, 0, 0], S = [0, 0, 0]; let s = okno.s; if (!s) { let a = Infinity, b = -Infinity; for (let i = 0; i < P.length; i += 3) { const q = P[i] * L[0] + P[i + 1] * L[1]; if (q < a) a = q; if (q > b) b = q; } s = [Math.floor(a) - 20, Math.ceil(b) + 20]; }
  for (let t = 0; t < I.length; t += 3) {
    for (let k = 0; k < 3; k++) { const i = 3 * I[t + k]; X[k] = (P[i] * L[1] - P[i + 1] * L[0] - u[0]) * kx; Y[k] = (P[i + 2] - z[0]) * ky; S[k] = P[i] * L[0] + P[i + 1] * L[1]; }
    const po = (X[1] - X[0]) * (Y[2] - Y[0]) - (Y[1] - Y[0]) * (X[2] - X[0]); if (Math.abs(po) < 1e-9) continue; const x0 = Math.max(0, Math.ceil(Math.min(...X) - .5)), x1 = Math.min(W - 1, Math.floor(Math.max(...X) - .5)), y0 = Math.max(0, Math.ceil(Math.min(...Y) - .5)), y1 = Math.min(H - 1, Math.floor(Math.max(...Y) - .5));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const px = x + .5, py = y + .5, a = ((px - X[0]) * (Y[2] - Y[0]) - (py - Y[0]) * (X[2] - X[0])) / po, b = ((X[1] - X[0]) * (py - Y[0]) - (Y[1] - Y[0]) * (px - X[0])) / po; if (a < 0 || b < 0 || a + b > 1) continue; const d = S[0] + (S[1] - S[0]) * a + (S[2] - S[0]) * b, i = y * W + x; if (d > D[i]) D[i] = d; }
  }
  const w = new Uint8Array(2 * szer * wys); for (let y = 0; y < wys; y++) for (let x = 0; x < szer; x++) {
    let d = -Infinity; for (let j = 0; j < GESCIEJ; j++) for (let i = 0; i < GESCIEJ; i++) d = Math.max(d, D[(y * GESCIEJ + j) * W + x * GESCIEJ + i]); if (d === -Infinity) continue;
    let n = 0, suma = 0; for (let j = 0; j < GESCIEJ; j++) for (let i = 0; i < GESCIEJ; i++) { const q = D[(y * GESCIEJ + j) * W + x * GESCIEJ + i]; if (q > d - 40) { n++; suma += q; } }
    const q = Math.max(1, Math.min(8191, Math.round((suma / n - s[0]) / (s[1] - s[0]) * 8191))) * 8 + Math.max(0, Math.round(n / GESCIEJ ** 2 * 8) - 1), i = 2 * (y * szer + x); w[i] = q & 255; w[i + 1] = q >> 8;
  }
  return { ...okno, s, L, dane: w };
}

export function model() {
  const Q = JSON.parse(fs.readFileSync(path.join(DANE, 'wypiek.json'), 'utf8')), Z = czytajNpz(path.join(DANE, 'wypiek.npz')), czesci = []; let dl = 0;
  const doklej = (a) => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), od = dl; czesci.push(b); const reszta = (4 - b.length % 4) % 4; if (reszta) czesci.push(Buffer.alloc(reszta)); dl += b.length + reszta; return [od, a.length]; };
  const S = [1.62, 1.55, 1.42], poziomy = [0, 1, 2].map((k) => strefyPoziomu(Z, k, Q.paleta, S, doklej)), L = Q.slonce, C = mapaCienia(Z.P0.dane, Z.I0.dane, L), cien = { ...C, dane: doklej(C.dane) }, CG = mapaCienia(Z.P0.dane, Z.I0.dane, L, cienGniazda(L)), cienG = { ...CG, dane: doklej(CG.dane) };
  const wGrze = slonceStoczni(); if (L.reduce((q, v, i) => q + v * wGrze[i], 0) < Math.cos(.03)) console.warn('UWAGA: model wypieczony dla innego kierunku Słońca niż w układzie tej kopii gry (skala orbit?)', L, wGrze);
  const naglowek = Buffer.from(JSON.stringify({ wersja: 1, paleta: Q.paleta.map((p) => ({ r: p.rodzaj, b: p.barwa.map((v) => +v.toFixed(4)), c: +p.szorst.toFixed(3), m: +p.metal.toFixed(3), e: p.em?.map((v) => +v.toFixed(3)) ?? null, p: p.plyta })), poziomy, cien, cienG, slonce: L }) + '\n'), g = gzipSync(Buffer.concat([naglowek, ...czesci]), { level: 9 });
  fs.mkdirSync(path.dirname(MODEL), { recursive: true }); fs.writeFileSync(MODEL, g);
  for (const [k, L] of poziomy.entries()) console.log('poziom', k, 'wierzchołków', L.reduce((s, q) => s + q.ile, 0), 'trójkątów', L.reduce((s, q) => s + q.trojkaty, 0), L.map((q) => `${q.nr}: ${q.trojkaty}`).join(', ')); console.log('zapisano', path.relative(REPO, MODEL), (g.length / 1e6).toFixed(1), 'MB, na karcie', (dl / 1e6).toFixed(1), 'MB');
}
