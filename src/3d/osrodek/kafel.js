// KAFEL ROZORANEJ ZIEMI — jedna mała tekstura, z której wierzchołek i piksel biorą bryły, szczeliny i osypiska świeżego wykopu.
// Powtarza się bez szwu i ma mipmapy, więc szczegół drobniejszy od piksela gaśnie sam. Czytana w kilku skalach naraz
// (od 900 m do 3 m na kafel), dlatego nie widać powtórzeń. Liczona raz na stronę (kilkadziesiąt ms), bez losowości gry.
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat } from 'three/webgpu';

export const KAFEL_N = 256;
/** Pochodna wysokości kafla po uv zapisana w bajcie: ±SKALA_POCH na cały zakres. */
export const SKALA_POCH = 14;

const los = (x, y, z) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647 ^ 61) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
const mod = (a, n) => (a % n + n) % n;

// Tablice komórek zamiast losowania przy każdym tekselu: kafel powstaje przy starcie strony.
const tablice = new Map();
function tablica(p, z, ile, licz) {
  const klucz = p * 1000 + z;
  let t = tablice.get(klucz);
  if (!t) { t = new Float32Array(ile * p * p); for (let j = 0; j < p; j++) for (let i = 0; i < p; i++) licz(t, ile * (j * p + i), i, j); tablice.set(klucz, t); }
  return t;
}

/** Szum gradientowy o okresie `p` komórek. */
function szum(x, y, p, z) {
  const T = tablica(p, z, 2, (t, o, i, j) => { const k = 6.2831853 * los(i, j, z); t[o] = Math.cos(k); t[o + 1] = Math.sin(k); });
  const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * a * (a * (a * 6 - 15) + 10), v = b * b * b * (b * (b * 6 - 15) + 10);
  const i0 = mod(i, p), i1 = (i0 + 1) % p, j0 = mod(j, p) * p, j1 = (j0 + p) % (p * p);
  const A = 2 * (j0 + i0), B = 2 * (j0 + i1), C = 2 * (j1 + i0), D = 2 * (j1 + i1);
  const g0 = T[A] * a + T[A + 1] * b, g1 = T[B] * (a - 1) + T[B + 1] * b, g2 = T[C] * a + T[C + 1] * (b - 1), g3 = T[D] * (a - 1) + T[D + 1] * (b - 1);
  return 1.5 * (g0 + (g1 - g0) * u + (g2 - g0) * v + (g0 - g1 - g2 + g3) * u * v);
}

const _b = { h: 0, szczelina: 0 };
/** Odłamane bryły: każda komórka to pochylona płaszczyzna o własnej wysokości, na styku komórek zostaje szczelina. */
function bryly(x, y, p, z, pochyl) {
  const T = tablica(p, z, 6, (t, o, i, j) => {
    const k = 6.2831853 * los(i, j, z + 3);
    t[o] = 0.12 + 0.76 * los(i, j, z); t[o + 1] = 0.12 + 0.76 * los(i, j, z + 1); t[o + 2] = (0.8 + 0.4 * los(i, j, z + 2)) ** 2;
    t[o + 3] = los(i, j, z + 4); t[o + 4] = pochyl * Math.cos(k); t[o + 5] = pochyl * Math.sin(k);
  });
  const i = Math.floor(x), j = Math.floor(y);
  let d1 = 9, d2 = 9, h = 0;
  for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
    const o = 6 * (mod(j + dj, p) * p + mod(i + di, p)), dx = x - i - di - T[o], dy = y - j - dj - T[o + 1], d = (dx * dx + dy * dy) * T[o + 2];
    if (d < d1) { d2 = d1; d1 = d; h = T[o + 3] + dx * T[o + 4] + dy * T[o + 5]; } else if (d < d2) d2 = d;
  }
  const s = Math.min(1, (Math.sqrt(d2) - Math.sqrt(d1)) / 0.16);
  _b.h = h; _b.szczelina = 1 - s * s * (3 - 2 * s);
  return _b;
}

/** RGBA8: wysokość, pochodna po u, pochodna po v, odcień. */
export function pieczKafel(n = KAFEL_N) {
  const h = new Float32Array(n * n), ton = new Float32Array(n * n);
  let min = Infinity, max = -Infinity;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const u = i / n, v = j / n;
    // Lekkie wygięcie siatki komórek, żeby bryły nie leżały w rzędach.
    const wx = 0.30 * szum(u * 5, v * 5, 5, 11) + 0.10 * szum(u * 13, v * 13, 13, 12), wy = 0.30 * szum(u * 5, v * 5, 5, 13) + 0.10 * szum(u * 13, v * 13, 13, 14);
    // Garby i osypiska: fałdy szumu o ostrych bruzdach.
    let f = 0, am = 0.5, k = 4;
    for (let o = 0; o < 4; o++) { f += am * (0.42 - Math.abs(szum(u * k + 0.3 * wx, v * k + 0.3 * wy, k, 51 + o))); am *= 0.5; k *= 2; }
    // Bryły sterczą tylko miejscami, między nimi leży miał.
    const skupiska = Math.min(1, Math.max(0, 0.5 + 1.5 * szum(u * 4, v * 4, 4, 61)));
    const a = bryly(u * 6 + wx, v * 6 + wy, 6, 21, 0.9), za = skupiska * (0.42 * a.h - 0.20 * a.szczelina);
    const b = bryly(u * 14 + 1.4 * wx, v * 14 + 1.4 * wy, 14, 31, 1.0), bh = b.h, zb = (0.35 + 0.65 * skupiska) * (0.19 * bh - 0.10 * b.szczelina);
    const c = bryly(u * 31 + 2 * wx, v * 31 + 2 * wy, 31, 41, 1.0), z = 1.35 * f + za + zb + 0.075 * c.h - 0.04 * c.szczelina;
    h[j * n + i] = z; min = Math.min(min, z); max = Math.max(max, z);
    ton[j * n + i] = 0.5 + 0.3 * szum(u * 7 + wx, v * 7 + wy, 7, 71) + 0.22 * (bh - 0.5) + 0.2 * (c.h - 0.5);
  }
  const d = new Uint8Array(4 * n * n), bajt = x => Math.max(0, Math.min(255, Math.round(255 * x)));
  for (let k = 0; k < h.length; k++) h[k] = (h[k] - min) / (max - min);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i, o = 4 * k, gx = 0.5 * n * (h[j * n + (i + 1) % n] - h[j * n + (i + n - 1) % n]), gy = 0.5 * n * (h[(j + 1) % n * n + i] - h[(j + n - 1) % n * n + i]);
    d[o] = bajt(h[k]); d[o + 1] = bajt(0.5 + 0.5 * gx / SKALA_POCH); d[o + 2] = bajt(0.5 + 0.5 * gy / SKALA_POCH); d[o + 3] = bajt(ton[k]);
  }
  tablice.clear();
  return d;
}

let wspolny = null;
/** Jeden kafel na stronę. */
export function kafelZiemi() {
  if (wspolny) return wspolny;
  const t = wspolny = new DataTexture(pieczKafel(), KAFEL_N, KAFEL_N, RGBAFormat);
  t.name = 'Ośrodek — rozorana ziemia';
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}
