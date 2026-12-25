// POLE ODLEGŁOŚCI W CEGŁACH (czyste): odczyt wypieków kolizji ringu z `assets/terra-nova/bryly21/`. Piecze je `scripts/kolizje21/pieczenie.mjs`.
//
// Jedno pole to jeden model w swoich osiach [m]. Pudło dzieli się na bloki po 8 oczek: w rogach bloków stoi wartość zgrubna, a blok przy ścianie ma
// cegłę 3³, 5³ albo 9³ wartości, zależnie od detalu. Wartość to metry do najbliższej ściany (+ na zewnątrz, − w bryle) zapisane jednym bajtem: przy ścianie co 0,4 m, dalej rzadziej,
// najwyżej ± 400. Pliki są wspólnym workiem cegieł, więc te same kawałki różnych modeli leżą w pamięci raz.
//
//   const W = odczytajCegly(bajty);              // bajty po rozpakowaniu; W.pola: { nazwa: pole }
//   const d = czytajCegly(W.pola.wieza, x, y, z, G)  // metry; G[0…2] — gradient (nieznormowany, ok. 1), gdy podany; w kroku fizyki `pytajCegly`
const BL = 8;

/** Bajt + 128 → metry. Krok rośnie z odległością: 0,4 m przy ścianie, ok. 6 m przy 400. */
export const LICZBY = (() => { const t = new Float64Array(256); for (let i = 0; i < 256; i++) { const q = i - 128, a = Math.abs(q); t[i] = Math.sign(q) * Math.min(400, .4 * a + .0217 * a * a); } return t; })();
/** Metry → bajt. Zaokrągla w dół powyżej ćwierci metra: zapisana odległość nie może być większa od prawdziwej. */
export function kodOdleglosci(m) {
  const a = Math.min(400, Math.abs(m)); let q = Math.round((Math.sqrt(.16 + 4 * .0217 * a) - .4) / (2 * .0217)); q = q > 127 ? 127 : q; if (m < 0) q = -q;
  return LICZBY[q + 128] > m + .25 && q > -127 ? q - 1 : q;
}

const ZGADNIETY = Int8Array.from({ length: 6401 }, (_, i) => kodOdleglosci((i - 3200) / 8));
/**
 * Kod wartości cegły zgadywany z siedmiu już znanych sąsiadów (pole przy ścianie jest prawie liniowe): plik trzyma tylko resztę. `b` = `m` na wiersz,
 * `w` = `m`² na warstwę. Zapis i odczyt muszą liczyć tak samo, dlatego metry idą na kod przez tabelę co 1/8 m.
 */
export function przewidywanie(T, i, a, b, c, m, w) {
  if (!a && !b) return c ? T[i - w] : 0; if (!a && !c) return T[i - m]; if (!b && !c) return T[i - 1];
  const L = LICZBY; let v;
  if (a && b && c) v = L[T[i - 1] + 128] + L[T[i - m] + 128] + L[T[i - w] + 128] - L[T[i - 1 - m] + 128] - L[T[i - 1 - w] + 128] - L[T[i - m - w] + 128] + L[T[i - 1 - m - w] + 128];
  else if (a && b) v = L[T[i - 1] + 128] + L[T[i - m] + 128] - L[T[i - 1 - m] + 128];
  else if (a) v = L[T[i - 1] + 128] + L[T[i - w] + 128] - L[T[i - 1 - w] + 128];
  else v = L[T[i - m] + 128] + L[T[i - w] + 128] - L[T[i - m - w] + 128];
  v = v * 8 + 3200.5 | 0; return ZGADNIETY[v < 0 ? 0 : v > 6400 ? 6400 : v];
}

/** Rozpakowuje jedną cegłę o boku `m` od miejsca `i`; oddaje miejsce następnej. Wnętrze cegły (większość bajtów) ma wzór rozpisany w miejscu. */
function cegla(T, bajty, dane, i, m) {
  const w = m * m, L = LICZBY;
  for (let c = 0; c < m; c++) for (let b = 0; b < m; b++) {
    if (!b || !c) { for (let a = 0; a < m; a++, i++) T[i] = przewidywanie(T, i, a, b, c, m, w) + bajty[dane + i]; continue; }
    T[i] = przewidywanie(T, i, 0, b, c, m, w) + bajty[dane + i]; let x = L[T[i] + 128], y1 = L[T[i - m] + 128], z1 = L[T[i - w] + 128], yz1 = L[T[i - m - w] + 128]; i++;
    for (let a = 1; a < m; a++, i++) { const y = L[T[i - m] + 128], z = L[T[i - w] + 128], yz = L[T[i - m - w] + 128]; let v = (x + y + z - y1 - z1 - yz + yz1) * 8 + 3200.5 | 0; v = v < 0 ? 0 : v > 6400 ? 6400 : v; T[i] = ZGADNIETY[v] + bajty[dane + i]; x = L[T[i] + 128]; y1 = y; z1 = z; yz1 = yz; }
  }
  return i;
}

/**
 * Plik: linia JSON { pola: [{ nazwa, oczko, od, bloki, … }], cegiel, worek } + '\n' + dla każdego pola: wartości zgrubne (bajty), adresy cegieł (Int32 LE jako
 * różnice w czterech płaszczyznach bajtów), rodzaje cegieł i ich
 * bajty jako reszty wobec `przewidywanie`. Adres cegły to 4 · miejsce w worku + rodzaj (0, 1, 2: bok 2, 4, 8 oczek), −1 — blok bez cegły.
 */
export function odczytajCegly(bajty) {
  const k = bajty.indexOf(10), opis = JSON.parse(new TextDecoder().decode(bajty.subarray(0, k))), pola = {}; let o = k + 1;
  const cegly = new Int8Array(opis.worek);
  for (const p of opis.pola) {
    const [bx, by, bz] = p.bloki, nz = (bx + 1) * (by + 1) * (bz + 1), na = bx * by * bz, zgrubne = new Int8Array(nz), adres = new Int32Array(na);
    for (let i = 0, a = 0; i < nz; i++) { a = (a + bajty[o + i]) & 255; zgrubne[i] = a << 24 >> 24; } o += nz;
    for (let i = 0, a = 0; i < na; i++) { a = (a + (bajty[o + i] | bajty[o + na + i] << 8 | bajty[o + 2 * na + i] << 16 | bajty[o + 3 * na + i] << 24)) | 0; adres[i] = a; } o += 4 * na;
    const { nazwa, oczko, od, bloki, ...dane } = p, w = BL * oczko;
    pola[nazwa] = { nazwa, oczko, x0: od[0], y0: od[1], z0: od[2], x1: od[0] + bx * w, y1: od[1] + by * w, z1: od[2] + bz * w, nx: bx, ny: by, nz: bz, odwr: 1 / oczko, zgrubne, adres, cegly, dane };
  }
  // rodzaje cegieł w kolejności worka: bajt na cegłę, potem reszty wobec przewidywania z sąsiadów
  const ile = opis.cegiel, dane = o + ile; if (bajty.length - dane !== cegly.length) throw new RangeError('bryly21: zły rozmiar pliku');
  for (let q = 0, i = 0; q < ile; q++) i = cegla(cegly, bajty, dane, i, (2 << bajty[o + q]) + 1);
  return { opis, pola, cegly };
}

/** [x, y, z] pytania i odpowiedź [3] metry. Liczby idą tablicą: argument ułamkowy zwykłego wywołania to za każdym razem obiekt na stercie. */
export const PYT = new Float64Array(4);
/**
 * Metry od punktu PYT[0…2] w osiach modelu do jego najbliższej ściany → PYT[3]. Poza pudłem: odległość z brzegu pudła złożona z drogą do niego, nigdy nie za
 * duża. `G` dostaje gradient [x, y, z] w tym miejscu (metry na metr, przybliżony).
 */
export function pytajCegly(P, G) {
  const x = PYT[0], y = PYT[1], z = PYT[2];
  let a = x < P.x0 ? P.x0 : x > P.x1 ? P.x1 : x, b = y < P.y0 ? P.y0 : y > P.y1 ? P.y1 : y, c = z < P.z0 ? P.z0 : z > P.z1 ? P.z1 : z;
  const wx = x - a, wy = y - b, wz = z - c, q = P.odwr;
  a = (a - P.x0) * q; b = (b - P.y0) * q; c = (c - P.z0) * q;
  let bx = a / BL | 0, by = b / BL | 0, bz = c / BL | 0; if (bx === P.nx) bx--; if (by === P.ny) by--; if (bz === P.nz) bz--;
  const ad = P.adres[bx + P.nx * (by + P.ny * bz)];
  let T, i, dj, dk, u, v, w, sk;
  if (ad >= 0) {
    const t = ad & 3, m = 2 << t, bok = m + 1, r = m / BL; a = (a - bx * BL) * r; b = (b - by * BL) * r; c = (c - bz * BL) * r;
    let ia = a | 0, ib = b | 0, ic = c | 0; if (ia === m) ia--; if (ib === m) ib--; if (ic === m) ic--;
    u = a - ia; v = b - ib; w = c - ic; T = P.cegly; dj = bok; dk = bok * bok; i = (ad >> 2) + ia + dj * ib + dk * ic; sk = q * r;
  } else {
    u = a / BL - bx; v = b / BL - by; w = c / BL - bz; T = P.zgrubne; dj = P.nx + 1; dk = dj * (P.ny + 1); i = bx + dj * by + dk * bz; sk = q / BL;
  }
  const L = LICZBY, f0 = L[T[i] + 128], f1 = L[T[i + 1] + 128], f2 = L[T[i + dj] + 128], f3 = L[T[i + dj + 1] + 128], f4 = L[T[i + dk] + 128], f5 = L[T[i + dk + 1] + 128], f6 = L[T[i + dk + dj] + 128], f7 = L[T[i + dk + dj + 1] + 128];
  const e0 = f0 + (f1 - f0) * u, e1 = f2 + (f3 - f2) * u, e2 = f4 + (f5 - f4) * u, e3 = f6 + (f7 - f6) * u, g0 = e0 + (e1 - e0) * v, g1 = e2 + (e3 - e2) * v; let d = g0 + (g1 - g0) * w;
  const poza = wx !== 0 || wy !== 0 || wz !== 0;
  {
    let gx = (((f1 - f0) * (1 - v) + (f3 - f2) * v) * (1 - w) + ((f5 - f4) * (1 - v) + (f7 - f6) * v) * w) * sk, gy = ((e1 - e0) * (1 - w) + (e3 - e2) * w) * sk, gz = (g1 - g0) * sk;
    if (poza) { const m = d > 0 ? d : 0; gx = wx + gx * m; gy = wy + gy * m; gz = wz + gz * m; const l = Math.sqrt(gx * gx + gy * gy + gz * gz); if (l > 1e-9) { gx /= l; gy /= l; gz /= l; } }
    G[0] = gx; G[1] = gy; G[2] = gz;
  }
  if (poza) { const r = wx * wx + wy * wy + wz * wz, m = d > 0 ? d : 0; d = Math.sqrt(r + m * m); }
  PYT[3] = d;
}

/** To samo dla narzędzi i testów: metry wprost, gradient tylko, gdy podany. */
export function czytajCegly(P, x, y, z, G = SMIEC) { PYT[0] = x; PYT[1] = y; PYT[2] = z; pytajCegly(P, G); return PYT[3]; }
const SMIEC = new Float64Array(3);

/** Najmniejsza możliwa odległość od pudła pola: gdy już jest coś bliżej, pola nie trzeba czytać. */
export function odPudla(P, x, y, z) {
  const a = x < P.x0 ? P.x0 - x : x > P.x1 ? x - P.x1 : 0, b = y < P.y0 ? P.y0 - y : y > P.y1 ? y - P.y1 : 0, c = z < P.z0 ? P.z0 - z : z > P.z1 ? z - P.z1 : 0;
  return a === 0 && b === 0 && c === 0 ? -1 : Math.sqrt(a * a + b * b + c * c);
}
