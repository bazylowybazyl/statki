// Obraz z HULLFALL_LOD.blend. Dane gry wypieka scripts/hullfall-lod.mjs.
// Pozycje w ramie P0, identyfikatory płyt i materiałów pełnego modelu. Żadnych danych dla fizyki.
import { wagiSkory } from '../../okrety-szkielet/plyty/mocowania.js';

export const MAGIA_LOD = 0x314c4648; // HFL1
export const MAGIA_MASKI = 0x314d4c48; // HLM1
export const LOD_OKRETOW = Object.freeze({ pelny: 300, posredni: 115, sredni: 58 });
export const LOD_MASZYN = Object.freeze({ pelny: 54, sredni: 20 });

/** Powrót w stronę większej szczegółowości wymaga większego kadłuba. -1 = pierwszy wybór. */
export function poziomDetalu(px, poprzedni = -1, progi = LOD_OKRETOW) {
  const { pelny, posredni, sredni } = progi;
  const powrot = poprzedni < 0 ? 1 : 1.12, oddalanie = poprzedni < 0 ? 1 : 0.88;
  if (px >= pelny * (poprzedni <= 0 ? oddalanie : powrot)) return 0;
  if (posredni && px >= posredni * (poprzedni <= 0.5 ? oddalanie : powrot)) return 0.5;
  if (px >= sredni * (poprzedni <= 1 ? oddalanie : powrot)) return 1;
  return 2;
}

/** Rozmiar w px CSS. Pozycja okrętu względem początku grupy, oko w układzie sceny. */
export function dlugoscNaEkranie(cam, poczatek, p, dlugosc) {
  const f = cam.przod, e = cam.position;
  const x = poczatek.x - e.x + p[0], y = poczatek.y - e.y + p[1], z = poczatek.z - e.z + p[2];
  const g = x * f[0] + y * f[1] + z * f[2];
  // Za okiem może być jeszcze widoczny cień okrętu.
  return dlugosc * cam.pxNaJednostke * cam.odleglosc / Math.max(cam.near, g > 0 ? g : Math.sqrt(x*x + y*y + z*z));
}

// Po zmianie kolejności obiektów w eksporcie wolimy wrócić do pełnej geometrii.
export function podpisModelu(d) {
  const opis = [d.klucz, ...d.com, ...d.M.nazwa, ...d.glb.partie.map(p => p.material.name)].join('|');
  let h = 2166136261;
  for (let i = 0; i < opis.length; i++) h = Math.imul(h ^ opis.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Maska dotyczy dokładnie tej kolejności trójkątów po naprawie, przed fazą i ruchomym podziałem. */
export function podpisIndeksu(idx) {
  let h = 2166136261;
  for (let i = 0; i < idx.length; i++) h = Math.imul(h ^ idx[i], 16777619);
  return h >>> 0;
}

/** Nagłówek 16 B oraz po jednym bicie na trójkąt LOD 0. */
export function odczytajMaske(ab, d, podpis, n) {
  const v = new DataView(ab);
  if (ab.byteLength !== 16 + Math.ceil(n / 8) || v.getUint32(0, true) !== MAGIA_MASKI ||
      v.getUint32(4, true) !== podpisModelu(d) || v.getUint32(8, true) !== podpis ||
      v.getUint32(12, true) !== n) throw new Error('maska LOD 0,5 nie pasuje do kadłuba');
  return new Uint8Array(ab, 16);
}

export function indeksPosredni(idx, maska) {
  const n = idx.length / 3;
  let ile = 0;
  for (let t = 0; t < n; t++) ile += (maska[t >> 3] >> (t & 7)) & 1;
  if (!ile) throw new Error('pusta maska LOD 0,5');
  const out = new Uint32Array(ile * 3);
  for (let t = 0, i = 0; t < n; t++) {
    if (!(maska[t >> 3] & (1 << (t & 7)))) continue;
    const j = t * 3;
    out[i++] = idx[j]; out[i++] = idx[j + 1]; out[i++] = idx[j + 2];
  }
  return out;
}

/** Nagłówek 20 B, rekord 16 B (pozycja i16, normalna i8, materiał u8, płyta u16, kolor RGBA8), indeks u32. */
/** Sama bryła LOD, bez wag szkieletu i bez danych modelu (wątek hologramów): `podpis` = `podpisModelu(d)`. */
export function odczytajBryle(ab, podpis, objMat) {
  const v = new DataView(ab), n = v.getUint32(8, true), m = v.getUint32(12, true), krok = v.getFloat32(16, true);
  if (v.getUint32(0, true) !== MAGIA_LOD || v.getUint32(4, true) !== podpis) throw new Error('inny model lub kolejność płyt');
  if (!n || !m || m % 3 || !(krok > 0) || ab.byteLength !== 20 + 16 * n + 4 * m) throw new Error('uszkodzony LOD');
  const pos = new Float32Array(3 * n), nor = new Float32Array(3 * n), obj = new Float32Array(n), col = new Uint8Array(4 * n).fill(255);
  for (let i = 0; i < n; i++) {
    const b = 20 + 16 * i;
    obj[i] = v.getUint16(b + 10, true) + v.getUint8(b + 9) * objMat;
    for (let k = 0; k < 3; k++) { pos[i * 3 + k] = v.getInt16(b + 2 * k, true) * krok; nor[i * 3 + k] = v.getInt8(b + 6 + k) / 127; col[i * 4 + k] = v.getUint8(b + 12 + k); }
  }
  return { pos, nor, col, obj, idx: new Uint32Array(ab, 20 + 16 * n, m) };
}

export function odczytajLod(ab, d, objMat) {
  const v = new DataView(ab);
  if (v.getUint32(0, true) !== MAGIA_LOD || v.getUint32(4, true) !== podpisModelu(d)) throw new Error('inny model lub kolejność płyt');
  const n = v.getUint32(8, true), m = v.getUint32(12, true), krok = v.getFloat32(16, true);
  if (!n || !m || m % 3 || !(krok > 0) || !Number.isFinite(krok) || ab.byteLength !== 20 + 16 * n + 4 * m) throw new Error('uszkodzony LOD');
  const pos = new Float32Array(3 * n), nor = new Float32Array(3 * n), obj = new Float32Array(n);
  const col = new Uint8Array(4 * n), skinA = new Uint8Array(4 * n), skinB = new Uint8Array(4 * n);
  const w = new Float64Array(6), M = d.M;
  const idx = new Uint32Array(ab, 20 + 16 * n, m);
  let zapas = 0;
  for (let i = 0; i < n; i++) {
    const b = 20 + 16 * i, o = v.getUint16(b + 10, true), mat = v.getUint8(b + 9), j = 3 * i;
    if (o >= M.n || mat >= d.glb.partie.length) throw new Error('obca płyta lub materiał');
    obj[i] = o + mat * objMat;
    for (let k = 0; k < 3; k++) {
      pos[j + k] = v.getInt16(b + 2 * k, true) * krok;
      nor[j + k] = v.getInt8(b + 6 + k) / 127;
      col[i * 4 + k] = v.getUint8(b + 12 + k);
    }
    col[i * 4 + 3] = 255;
    wagiSkory(M, o, pos[j], pos[j + 1], pos[j + 2], w);
    for (let k = 0; k < 4; k++) skinA[i * 4 + k] = Math.round(w[k] * 255);
    skinB[i * 4] = Math.round(w[4] * 255);
    skinB[i * 4 + 1] = Math.round(w[5] * 255);
    // Uproszczony trójkąt może wystawać poza pudło swojej płyty, również po oderwaniu.
    const x = pos[j] - M.srodek[o * 3], y = pos[j + 1] - M.srodek[o * 3 + 1], z = pos[j + 2] - M.srodek[o * 3 + 2];
    zapas = Math.max(zapas, Math.sqrt(x * x + y * y + z * z) - M.rozmiar[o]);
  }
  for (let i = 0; i < m; i += 3) {
    const a = idx[i], b = idx[i + 1], c = idx[i + 2];
    if (a >= n || obj[a] !== obj[b] || obj[a] !== obj[c]) throw new Error('trójkąt łączy różne płyty');
  }
  return { pos, nor, col, obj, skA: skinA, skB: skinB, idx, zapas };
}

