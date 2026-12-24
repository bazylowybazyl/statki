// PALMA NOVA, WODA I GRUNT (czyste). Jedna funkcja poziomu wody dla obrazu, plusku i zderzeń, z rastrów `uklad-mapy.bin`
// (oczko 20 m, `scripts/blender/tor21/miasto-b/uklad_gry.py`). Zapadlisko liczy się wzorem, bo jego mury są pionowe.

/** Kody warstwy `woda`: 0 — sucho, 1 — laguna, 2 … 9 — zatoki palmy, 10 — dno Zapadliska; OBSZAR — miejsce należy do miasta. */
export const DNO = 10, OBSZAR = 16;

/** Bajty po rozpakowaniu → { brzeg, grunt: Int16Array [dm], woda: Uint8Array, nx, ny, krok, x0, g0 }. */
export function odczytajMapy(bajty, opis) {
  const { nx, ny, krok, x0, g0, warstwy } = opis, n = nx * ny;
  if (bajty.byteLength !== n * 2 * warstwy.length) throw new RangeError('uklad-mapy.bin: inny rozmiar niż w uklad.json');
  const d = new DataView(bajty.buffer, bajty.byteOffset, bajty.byteLength), wy = { nx, ny, krok, x0, g0 };
  for (let w = 0, o = 0; w < warstwy.length; w++) {
    const t = new Int16Array(n);
    // wiersz to różnice w x; Int16Array sam zawija sumę
    for (let j = 0, k = 0; j < ny; j++) for (let i = 0, a = 0; i < nx; i++, k++, o += 2) { a = (a + d.getInt16(o, true)) << 16 >> 16; t[k] = a; }
    wy[warstwy[w]] = warstwy[w] === 'woda' ? Uint8Array.from(t) : t;
  }
  return wy;
}

export function utworzWode(M, dane) {
  const { nx, ny, krok, x0, g0, brzeg: B, grunt: H, woda: W } = M, Z = dane.zapadlisko, A = Z.a, C = Z.b, P = Z.pietra;
  const { woda: LUSTRO, lustroDna: LUSTRO_DNA, palma: { dh: DH }, lej: L, kolo: K } = dane, osC = Math.cos(dane.os * Math.PI / 180), osS = Math.sin(dane.os * Math.PI / 180);
  const uciety = (v, n) => (v < 0 ? 0 : v > n ? n : v);

  /** Dwuliniowo z warstwy [dm] → metry; poza rastrem wartość z brzegu. */
  function czytaj(T, x, g) {
    const u = uciety((x - x0) / krok, nx - 1.001), v = uciety((g - g0) / krok, ny - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * nx + i;
    return ((T[k] * (1 - a) + T[k + 1] * a) * (1 - b) + (T[k + nx] * (1 - a) + T[k + nx + 1] * a) * b) * .1;
  }
  const kod = (x, g) => { const i = Math.round((x - x0) / krok), j = Math.round((g - g0) / krok); return i < 0 || j < 0 || i >= nx || j >= ny ? 0 : W[j * nx + i]; };

  function promienZapadu(x, g) { const a = (x - Z.x) / A, b = Math.max(g - Z.g, 0) / C; return Math.sqrt(a * a + b * b); }
  /** Jak `uklad.zapad` w projekcie: metry od krawędzi, dodatnie w środku. */
  function zapad(x, g) {
    const u = (x - Z.x) / A, v = Math.max(g - Z.g, 0) / C, k = Math.sqrt(u * u + v * v) + 1e-9, a = u / A, b = v / C;
    return k * (1 - k) / (Math.sqrt(a * a + b * b) + 1e-12);
  }
  /** Półka albo dno Zapadliska [m] i `null` poza nim; przed linią tarasu otwarte aż do dna kanału. */
  function dnoZapadu(x, g) {
    const q = promienZapadu(x, g);
    if (q >= 1) return null;
    let h = P[0][1];
    for (let i = 1; i < P.length; i++) if (q < P[i][0]) h = P[i][1];
    // rów w półkach pod dolnym łukiem Koła Fortuny
    const a = x - K.s[0], b = g - K.s[1], u = a * osC + b * osS, v = b * osC - a * osS, R = K.r + 240;
    return Math.abs(u) < 190 && Math.abs(v) < K.r + 220 ? Math.min(h, Math.max(K.h - Math.sqrt(R * R - v * v), P[P.length - 1][1])) : h;
  }
  const wLeju = (x, g) => { const a = x - L.s[0], b = g - L.s[1]; return a * a + b * b < (L.r + 4) * (L.r + 4); };

  /** Wysokość lustra wody [m nad tarasem] albo null. */
  function poziom(x, g) {
    const q = promienZapadu(x, g);
    if (q < 1) return q < P[P.length - 1][0] ? LUSTRO_DNA : null;
    const k = kod(x, g) & 15;
    // lustro z najbliższego oczka, linia brzegu z gładkiego pola: brzeg nie ma schodków 20 m
    if (!k) return czytaj(B, x, g) < 0 && !wLeju(x, g) ? sasiad(x, g) : null;
    return k === DNO || czytaj(B, x, g) >= 0 || wLeju(x, g) ? null : LUSTRO + DH * (k - 1);
  }
  function sasiad(x, g) {
    const i = Math.round((x - x0) / krok), j = Math.round((g - g0) / krok); let w = 0;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const p = i + a, q = j + b; if (p >= 0 && q >= 0 && p < nx && q < ny) { const k = W[q * nx + p] & 15; if (k && k < DNO && k > w) w = k; } }
    return w ? LUSTRO + DH * (w - 1) : null;
  }
  /** Metry od linii brzegu, dodatnie na lądzie. Między liśćmi palmy pole rośnie szybciej niż metry (projekt: DNO_STROME). */
  const brzeg = (x, g) => czytaj(B, x, g);
  /** Wysokość gruntu, lustra albo półki Zapadliska [m nad tarasem]: czego dotknie rzecz opuszczona z góry. Bez budowli. */
  function grunt(x, g) {
    const d = dnoZapadu(x, g);
    if (d !== null) return d === P[P.length - 1][1] ? LUSTRO_DNA : d;
    return czytaj(H, x, g);
  }
  /** Czy grunt miasta rozrywki z projektu obejmuje to miejsce (bez przesunięć na osiedla — te zna `granicaB`). */
  const wObszarze = (x, g) => (kod(x, g) & OBSZAR) !== 0;
  return { poziom, brzeg, grunt, wObszarze, zapad, promienZapadu, dnoZapadu, wLeju, kod };
}
