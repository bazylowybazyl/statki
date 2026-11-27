// src/3d/sector/zoneCloudNoise.js — KAFLE SZUMU CHMUR strefy (czysty JS: bez three i DOM; liczy narzędzie
// `scripts/strefa-szum.mjs` do plików `public/assets/strefa/chmury-*.png`, a gra tylko jako zapas, gdy pliku nie ma).
//
// Dwa kafle 512 × 512, powtarzalne w obu osiach (kraty szumu zawijają się modulo okres), RGB 8 bit, dane LINIOWE:
//   A: R — wysokość kłębów H (kopuły na komórkach Worleya w czterech skalach, dziedzina pofalowana szumem
//      Perlina — duże kłęby z mniejszymi na grzbietach, ostre zagłębienia między nimi: chmura kłębiasta z góry),
//      G, B — gradient H po u i v (0,5 ± g / CLOUD_NOISE.gradScale; światło reliefu bez dodatkowych próbek);
//   B: R — drobne komórki Worleya (erozja brzegów, strzępy), G, B — dwa gładkie szumy (przesunięcie dziedziny, barwa).
// Hasz całkowity (lowbias32) — ten sam wynik w Node i w przeglądarce, bit w bit (strażnik `tests/zoneView.test.mjs`).

export const CLOUD_NOISE = Object.freeze({
  size: 512,
  /** Zmiana wzoru albo kodowania = +1 (pliki do policzenia od nowa; wchodzi do stempla). */
  version: 2,
  /** Gradient H [na jednostkę uv] zapisany jako 0,5 + 0,5 · g / gradScale. */
  gradScale: 24,
  /** Średnia wysokość kłębów H w kaflu A (środek falowania brzegu; strażnik w tests/zoneView.test.mjs). */
  meanH: 0.78,
  files: Object.freeze(['chmury-a.png', 'chmury-b.png'])
});

function mix32(x) {
  x >>>= 0;
  x ^= x >>> 16;
  x = Math.imul(x, 0x7feb352d);
  x ^= x >>> 15;
  x = Math.imul(x, 0x846ca68b);
  x ^= x >>> 16;
  return x >>> 0;
}
const cell = (x, y, seed) => mix32((Math.imul(x | 0, 0x8da6b343) ^ Math.imul(y | 0, 0xd8163841) ^ seed) >>> 0);

/** Szum gradientowy (Perlin) o okresie `p` komórek na kafel; u, v ∈ [0, 1) → ok. [−0,7; 0,7]. */
function perlin(u, v, p, seed) {
  const x = u * p;
  const y = v * p;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const x0 = ix % p;
  const y0 = iy % p;
  const x1 = (x0 + 1) % p;
  const y1 = (y0 + 1) % p;
  const g = (cx, cy, dx, dy) => {
    const a = cell(cx, cy, seed) * (Math.PI * 2 / 4294967296);
    return Math.cos(a) * dx + Math.sin(a) * dy;
  };
  const sx = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
  const sy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const a = g(x0, y0, fx, fy);
  const b = g(x1, y0, fx - 1, fy);
  const c = g(x0, y1, fx, fy - 1);
  const d = g(x1, y1, fx - 1, fy - 1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

/** Odległość F1 Worleya o okresie `p` komórek (w komórkach). */
function worleyF1(u, v, p, seed) {
  const x = u * p;
  const y = v * p;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  let best = 9;
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      const cx = ((ix + i) % p + p) % p;
      const cy = ((iy + j) % p + p) % p;
      const h = cell(cx, cy, seed);
      const px = ix + i + (h & 0xffff) / 65536;
      const py = iy + j + (h >>> 16) / 65536;
      const dx = px - x;
      const dy = py - y;
      const d = dx * dx + dy * dy;
      if (d < best) best = d;
    }
  }
  return Math.sqrt(best);
}

/** Worley F1 o okresie `p` komórek: 1 − odległość do najbliższego punktu (w komórkach), przycięte do [0, 1]. */
function worley(u, v, p, seed) {
  const d = worleyF1(u, v, p, seed);
  return d > 1 ? 0 : 1 - d;
}

/** Kopuła na komórce Worleya: półkula o promieniu 0,8 komórki wokół najbliższego punktu → [0, 1]. */
function dome(u, v, p, seed) {
  const d = worleyF1(u, v, p, seed) / 0.8;
  return d >= 1 ? 0 : Math.sqrt(1 - d * d);
}

/** Kłęby: kopuły w czterech skalach (okresy p0, 2·p0 + 1…), większe niosą mniejsze. */
function billows(u, v, p0, seed) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let p = p0;
  for (let o = 0; o < 4; o++) {
    sum += dome(u, v, p, (seed + Math.imul(o, 0x9e3779b9)) >>> 0) * amp;
    norm += amp;
    amp *= 0.52;
    p = p * 2 + 1;
  }
  return sum / norm;
}

function fbmPerlin(u, v, p0, oct, seed) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let p = p0;
  for (let o = 0; o < oct; o++) {
    sum += perlin(u, v, p, (seed + Math.imul(o, 0x9e3779b9)) >>> 0) * amp;
    norm += amp;
    amp *= 0.5;
    p *= 2;
  }
  return sum / norm;
}

function fbmWorley(u, v, p0, oct, seed) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let p = p0;
  for (let o = 0; o < oct; o++) {
    sum += worley(u, v, p, (seed + Math.imul(o, 0x9e3779b9)) >>> 0) * amp;
    norm += amp;
    amp *= 0.5;
    p *= 2;
  }
  return sum / norm;
}

/** Rozciągnięcie pola do [0, 1] (minimum i maksimum całego kafla — bez przycinania). */
function normalize(f) {
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < f.length; i++) { if (f[i] < lo) lo = f[i]; if (f[i] > hi) hi = f[i]; }
  const k = 1 / Math.max(1e-9, hi - lo);
  for (let i = 0; i < f.length; i++) f[i] = (f[i] - lo) * k;
  return f;
}

/**
 * Kafle szumu chmur: { size, a, b } — RGBA8 (alfa 255), wiersz 0 = v 0. `stats` — udział przyciętych gradientów.
 */
export function buildCloudNoise(size = CLOUD_NOISE.size) {
  const n = size * size;
  const H = new Float32Array(n);
  const W = new Float32Array(n);
  const S1 = new Float32Array(n);
  const S2 = new Float32Array(n);
  for (let y = 0; y < size; y++) {
    const v = (y + 0.5) / size;
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size;
      const i = y * size + x;
      // kłęby: kopuły w dziedzinie pofalowanej szumem (bez regularnej siatki komórek)
      const du = fbmPerlin(u, v, 4, 3, 0x1a2b3c4d) * 0.07;
      const dv = fbmPerlin(u, v, 4, 3, 0x5e6f7a8b) * 0.07;
      let uu = u + du;
      let vv = v + dv;
      uu -= Math.floor(uu);
      vv -= Math.floor(vv);
      H[i] = billows(uu, vv, 4, 0x243f6a88);
      W[i] = fbmWorley(u, v, 14, 3, 0x0badc0de);
      S1[i] = fbmPerlin(u, v, 3, 4, 0x31415926);
      S2[i] = fbmPerlin(u, v, 3, 4, 0x27182818);
    }
  }
  normalize(H);
  normalize(W);
  normalize(S1);
  normalize(S2);
  const a = new Uint8Array(n * 4);
  const b = new Uint8Array(n * 4);
  const q = (t) => { const k = Math.round(t * 255); return k < 0 ? 0 : k > 255 ? 255 : k; };
  const gs = CLOUD_NOISE.gradScale;
  let clipped = 0;
  for (let y = 0; y < size; y++) {
    const yu = ((y + size - 1) % size) * size;
    const yd = ((y + 1) % size) * size;
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const gx = (H[y * size + (x + 1) % size] - H[y * size + (x + size - 1) % size]) * 0.5 * size;
      const gy = (H[yd + x] - H[yu + x]) * 0.5 * size;
      if (Math.abs(gx) > gs || Math.abs(gy) > gs) clipped++;
      const o = i * 4;
      a[o] = q(H[i]);
      a[o + 1] = q(0.5 + 0.5 * gx / gs);
      a[o + 2] = q(0.5 + 0.5 * gy / gs);
      a[o + 3] = 255;
      b[o] = q(W[i]);
      b[o + 1] = q(S1[i]);
      b[o + 2] = q(S2[i]);
      b[o + 3] = 255;
    }
  }
  return { size, a, b, stats: { clipped: clipped / n } };
}
