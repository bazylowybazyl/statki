// OGIEŃ W ATMOSFERZE — odległość od kadłuba w każdym punkcie wokół okrętu, policzona raz na model z jego trójkątów
// (wieże, mostek i nadbudówki też). Gaz przylega dzięki temu do prawdziwej bryły i kończy się na niej, a nie na pudle.
// Drugi kanał to odległość od pancerza podniesionego jako klapy. Czysty moduł bez three i DOM: liczy go worker
// (`poleOdleglosci.worker.js`), testy wprost. Układ płyt P0: dziób +X, lewa burta +Y, góra +Z, metry.

import { naF16 } from '../fazaKrawedzi.js';

export const KOMOREK_NA_DLUGOSC = 224;   // przy superkapitale komórka ma ok. 7,5 m
const MARGINES = 9;                      // [komórki] tyle wolnego miejsca wokół bryły
export const KRES_ODLEGLOSCI = 40;       // [komórki] dalej wartość już nie rośnie

const DALEKO = 1e6;

/** Dokładna transformata odległości w jednej osi (Felzenszwalb i Huttenlocher): f — kwadraty odległości, n liczb co `krok` od `od`. */
function os1(F, od, krok, n, f, v, z) {
  for (let i = 0; i < n; i++) f[i] = F[od + i * krok];
  let k = 0;
  v[0] = 0; z[0] = -Infinity; z[1] = Infinity;
  for (let q = 1; q < n; q++) {
    let s = (f[q] + q * q - f[v[k]] - v[k] * v[k]) / (2 * (q - v[k]));
    while (s <= z[k]) { k--; s = (f[q] + q * q - f[v[k]] - v[k] * v[k]) / (2 * (q - v[k])); }
    v[++k] = q; z[k] = s; z[k + 1] = Infinity;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    const d = q - v[k];
    F[od + q * krok] = d * d + f[v[k]];
  }
}
function odleglosci(F, W, H, D) {
  const n = Math.max(W, H, D), f = new Float64Array(n), v = new Int32Array(n + 1), z = new Float64Array(n + 2);
  for (let k = 0; k < D; k++) for (let j = 0; j < H; j++) os1(F, (k * H + j) * W, 1, W, f, v, z);
  for (let k = 0; k < D; k++) for (let i = 0; i < W; i++) os1(F, k * H * W + i, W, H, f, v, z);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) os1(F, j * W + i, W * H, D, f, v, z);
  return F;
}

/** Wymiary i położenie siatki, znane od razu, zanim policzą się odległości. `komorek` — ile na długość (bryła krępa jak Iglica: mniej). */
export function siatkaPola(obrys, komorek = KOMOREK_NA_DLUGOSC) {
  const cell = (obrys.x1 - obrys.x0) / komorek, m = MARGINES * cell, bok = (a, b) => Math.ceil((b - a + m) / cell) + MARGINES;
  return { W: bok(obrys.x0, obrys.x1), H: bok(obrys.y0, obrys.y1), D: bok(obrys.z0, obrys.z1), cell, x0: obrys.x0 - m, y0: obrys.y0 - m, z0: obrys.z0 - m };
}

/**
 * T — { pos, tri, triStart } (trójkąty po obiektach), `obrys` — { x0, x1, y0, y1, z0, z1 }, `klapy` — lista `klapyModelu`;
 * wpis z `osobna: true` to dorobiona klapa { h, os, m, n, dl, szer, kat }: prostokąt na zawiasie, kadłuba nie rusza.
 * → { W, H, D, cell, x0, y0, z0, dane } — dane: Float32Array 2 × W·H·D [komórki]: odległość od kadłuba (ujemna w środku) i od
 * otwartych klap. x0, y0, z0 — róg siatki, środek komórki leży pół komórki dalej.
 */
export function poleOdleglosci(T, obrys, klapy = [], komorek = KOMOREK_NA_DLUGOSC) {
  const { W, H, D, cell, x0, y0, z0 } = siatkaPola(obrys, komorek), iv = 1 / cell;
  const n = W * H * D, A = new Float32Array(n).fill(DALEKO), B = new Float32Array(n).fill(DALEKO), P = T.pos;
  // obrót płyt klap do pełnego otwarcia
  const naKlapie = new Map();
  for (const k of klapy) if (!k.osobna) for (const o of [k.o, ...k.z]) naKlapie.set(o, k);
  const obroc = (k, p) => {
    const c = Math.cos(k.kat), s = Math.sin(k.kat), a = k.os, x = p[0] - k.h[0], y = p[1] - k.h[1], z = p[2] - k.h[2], d = (a[0] * x + a[1] * y + a[2] * z) * (1 - c);
    return [k.h[0] + x * c + (a[1] * z - a[2] * y) * s + a[0] * d, k.h[1] + y * c + (a[2] * x - a[0] * z) * s + a[1] * d, k.h[2] + z * c + (a[0] * y - a[1] * x) * s + a[2] * d];
  };
  const wpisz = (F, a, b, c) => {
    const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], cx = c[0] - a[0], cy = c[1] - a[1], cz = c[2] - a[2];
    const l2 = Math.max(bx * bx + by * by + bz * bz, cx * cx + cy * cy + cz * cz, (bx - cx) ** 2 + (by - cy) ** 2 + (bz - cz) ** 2);
    const m = Math.max(1, Math.ceil(Math.sqrt(l2) * iv * 1.4)), s = 1 / m, ax = a[0] - x0, ay = a[1] - y0, az = a[2] - z0;
    for (let p = 0; p <= m; p++) for (let q = 0; q <= m - p; q++) {
      const f = p * s, g = q * s, i = (ax + bx * f + cx * g) * iv | 0, j = (ay + by * f + cy * g) * iv | 0, k = (az + bz * f + cz * g) * iv | 0;
      if (i >= 0 && j >= 0 && k >= 0 && i < W && j < H && k < D) F[(k * H + j) * W + i] = 0;
    }
  };
  const a = [0, 0, 0], b = [0, 0, 0], c = [0, 0, 0], wez = (v, i) => { const o = T.tri[i] * 3; v[0] = P[o]; v[1] = P[o + 1]; v[2] = P[o + 2]; };
  for (let o = 0; o + 1 < T.triStart.length; o++) {
    const kl = naKlapie.get(o);
    for (let t = T.triStart[o]; t < T.triStart[o + 1]; t += 3) {
      wez(a, t); wez(b, t + 1); wez(c, t + 2);
      wpisz(A, a, b, c);
      if (kl) wpisz(B, obroc(kl, a), obroc(kl, b), obroc(kl, c));
    }
  }
  for (const k of klapy) {
    if (!k.osobna) continue;
    const co = Math.cos(k.kat) * k.dl, si = Math.sin(k.kat) * k.dl;
    const rog = (e, f) => [0, 1, 2].map(i => k.h[i] + (k.n[i] * si - k.m[i] * co) * e + k.os[i] * k.szer * f), p = rog(0, -0.5), q = rog(1, 0.5);
    wpisz(B, p, rog(1, -0.5), q); wpisz(B, p, q, rog(0, 0.5));
  }
  // wnętrze: puste komórki, do których nie da się dojść z brzegu siatki
  const poza = new Uint8Array(n), stos = new Int32Array(n);
  let ile = 0;
  const wejdz = i => { if (!poza[i] && A[i] !== 0) { poza[i] = 1; stos[ile++] = i; } };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { wejdz(j * W + i); wejdz(((D - 1) * H + j) * W + i); }
  while (ile) {
    const q = stos[--ile], i = q % W, r = (q - i) / W, j = r % H, k = (r - j) / H;
    if (i > 0) wejdz(q - 1);
    if (i < W - 1) wejdz(q + 1);
    if (j > 0) wejdz(q - W);
    if (j < H - 1) wejdz(q + W);
    if (k > 0) wejdz(q - W * H);
    if (k < D - 1) wejdz(q + W * H);
  }
  odleglosci(A, W, H, D);
  if (klapy.length) odleglosci(B, W, H, D);
  const dane = new Float32Array(2 * n);
  for (let i = 0; i < n; i++) {
    const s = Math.sqrt(A[i]);
    dane[2 * i] = Math.min(KRES_ODLEGLOSCI, poza[i] ? s - 0.5 : -0.5 - s);
    dane[2 * i + 1] = Math.min(KRES_ODLEGLOSCI, Math.sqrt(B[i]) - 0.5);
  }
  return { W, H, D, cell, x0, y0, z0, dane };
}

/** Dane tekstury RG16F (w workerze, bo to miliony liczb). */
export function polowki(dane) {
  const w = new Uint16Array(dane.length);
  for (let i = 0; i < w.length; i++) w[i] = naF16(dane[i]);
  return w;
}
