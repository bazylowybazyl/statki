// Generator statków 3D — fizyka okrętu: STAN KOMÓREK DLA SHADERA (żywe zniszczenia; moduł czysty: bez three, bez DOM).
//
// Bufor storage materiałów (`obraz/materialy.js`, `s3dKomorki`) ma na komórkę CZTERY wiersze vec4 (WIERSZE_KOMORKI):
//   0: (kod, dx, dy, dz)   kod — `StanCiala.cialo` (−2 poza szablonem, −1 martwa, 0 okręt, k ≥ 1 wrak);
//                          dx, dy — wgniecenie węzła (silnik, układ okrętu; martwa: ostatnie sprzed śmierci);
//                          dz — FAŁD (reguła obrazu, niżej)
//   1: (t, vx, vy, vz)     t — czas śmierci [s] (−1e4 = nigdy), prędkość kawałków w świecie dema [j/s]; ŻYWA komórka
//                          z zerwanym pancerzem (stopnie zniszczenia, `fizyka/rany.js`) — chwila i prędkość zerwania
//   2: (c, s, tx, ty)      poza właściciela w chwili śmierci (żywa z zerwanym pancerzem — w chwili zerwania): punkt
//                          okrętu → świat dema
//   3: (k, los, bryła, 0)  k — skala okrętu (`fizyka/skala.js`; 0 = skala 1): kawałki komórek lecą w świecie, ich
//                          wysokość nad płaszczyzną i obrót mnoży shader przez k; los i nr bryły w tabeli brył — ZŁOM
//                          (`fizyka/zlom.js`, pole `st.zlom`; bez niego 0, 0)
// Okręt nr j zajmuje komórki od `baza` = j · nx · ny (uniform obiektu `s3dBaza`) — dwa okręty dzielą bufor.
//
// FAŁD (zgniot w pionie): fizyka jest płaska, więc z kamery z góry samo przesunięcie w płaszczyźnie prawie nie widać.
// Lokalne ŚCIŚNIĘCIE (−dywergencja wgniecenia), ścinanie i odchyłka od sąsiadów (wgniecenie względem otoczenia) dają
// miarę zgniotu g ∈ [0, 1], wygładzoną po sąsiadach tego samego ciała; dz = cs · FALD · g · σ, gdzie σ to łagodny wzór
// po komórkach (−1…+0,45: płyta przeważnie się ZAPADA, miejscami wybrzusza — fałdy, nie równe obniżenie). Pole dz
// interpoluje shader jak dx, dy (ciągłe między komórkami) — normalne po odkształceniu idą z jakobianu tego pola.

export const WIERSZE_KOMORKI = 4;

/** Pochodna składowej `skl` wgniecenia różnicą centralną (a, b — sąsiedzi albo −1; jednostronna przy brzegu). */
function pochodna(prz, k, a, b, skl, inv) {
  if (a >= 0 && b >= 0) return (prz[b * 2 + skl] - prz[a * 2 + skl]) * 0.5 * inv;
  if (b >= 0) return (prz[b * 2 + skl] - prz[k * 2 + skl]) * inv;
  if (a >= 0) return (prz[k * 2 + skl] - prz[a * 2 + skl]) * inv;
  return 0;
}
/** Ile j. fałdu na 1 j. komórki przy pełnym zgniocie (g = 1). */
export const FALD = 0.55;

/**
 * Zapisuje stan jednego okrętu do bufora shadera (bez alokacji: `tmp` — Float32Array(2 · nx · ny) wołającego).
 * @param {object} st  StanCiala (`fizyka/cialo.js`)
 * @param {Float32Array} out  bufor (≥ (baza + nx·ny) · 16)
 * @param {number} baza  numer pierwszej komórki okrętu w buforze
 * @param {Float32Array} tmp
 * @param {{ fald?: number, przesun?: Float32Array }} [o]
 * @returns {number} największy zgniot g okrętu (diagnostyka)
 */
export function zapiszKomorki(st, out, baza, tmp, o = {}) {
  const nx = st.nx, ny = st.ny, N = nx * ny, cs = st.cs;
  const fald = Number.isFinite(o.fald) ? o.fald : FALD;
  // `o.przesun` — pole wgnieceń OBRAZU (filtr i interpolacja `fizyka/gladko.js`) zamiast surowego `st.przesun`
  const kod = st.cialo, prz = o.przesun || st.przesun, ost = st.przesunOst;
  const g = tmp, gs = tmp.subarray(N, 2 * N);
  const inv = 1 / cs;
  // — miara zgniotu komórki (sąsiedzi tego samego ciała)
  let gMax = 0;
  for (let iy = 0; iy < ny; iy++) for (let ix = 0; ix < nx; ix++) {
    const k = ix + iy * nx, c = kod[k];
    g[k] = 0;
    if (c < 0) continue;
    const L = ix > 0 && kod[k - 1] === c ? k - 1 : -1, R = ix < nx - 1 && kod[k + 1] === c ? k + 1 : -1;
    const D = iy > 0 && kod[k - nx] === c ? k - nx : -1, U = iy < ny - 1 && kod[k + nx] === c ? k + nx : -1;
    const dxk = prz[k * 2], dyk = prz[k * 2 + 1];
    const exx = pochodna(prz, k, L, R, 0, inv), eyy = pochodna(prz, k, D, U, 1, inv);
    const exy = 0.5 * (pochodna(prz, k, D, U, 0, inv) + pochodna(prz, k, L, R, 1, inv));
    // odchyłka od średniej sąsiadów (lokalne wgniecenie, nie ruch sztywny)
    let sx = 0, sy = 0, n = 0;
    if (L >= 0) { sx += prz[L * 2]; sy += prz[L * 2 + 1]; n++; }
    if (R >= 0) { sx += prz[R * 2]; sy += prz[R * 2 + 1]; n++; }
    if (D >= 0) { sx += prz[D * 2]; sy += prz[D * 2 + 1]; n++; }
    if (U >= 0) { sx += prz[U * 2]; sy += prz[U * 2 + 1]; n++; }
    let lap = 0;
    if (n > 0) { const ex = dxk - sx / n, ey = dyk - sy / n; lap = Math.sqrt(ex * ex + ey * ey) * inv; }
    const sc = Math.max(0, -(exx + eyy));
    const v = 1.5 * sc + 0.8 * Math.abs(exy) + 0.9 * lap - 0.025;
    g[k] = v > 0 ? (v < 1 ? v : 1) : 0;
  }
  // — wygładzenie po sąsiadach (3 × 3, to samo ciało)
  for (let iy = 0; iy < ny; iy++) for (let ix = 0; ix < nx; ix++) {
    const k = ix + iy * nx, c = kod[k];
    gs[k] = 0;
    if (c < 0) continue;
    let s = g[k], w = 1;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      if (!i && !j) continue;
      const x = ix + i, y = iy + j;
      if (x < 0 || y < 0 || x >= nx || y >= ny) continue;
      const q = x + y * nx;
      if (kod[q] !== c) continue;
      s += g[q] * 0.6; w += 0.6;
    }
    gs[k] = s / w;
    if (gs[k] > gMax) gMax = gs[k];
  }
  // — zapis wierszy
  const sm = st.smierc, sp = st.smiercPoza;
  const skala = st.skala > 0 && st.skala !== 1 ? st.skala : 0;
  const zl = st.zlom && st.zlom.N === N ? st.zlom : null;
  const zw = st.zerwanie || null, zp = st.zerwaniePoza || null;
  for (let k = 0; k < N; k++) {
    const o4 = (baza + k) * 16;
    const c = kod[k];
    const ix = k % nx, iy = (k - ix) / nx;
    out[o4] = c;
    if (c >= 0) {
      const sig = -0.27 + 0.72 * Math.cos(ix * 1.71 + iy * 1.13) * Math.cos(ix * 0.53 - iy * 1.37);
      out[o4 + 1] = prz[k * 2]; out[o4 + 2] = prz[k * 2 + 1];
      out[o4 + 3] = cs * fald * gs[k] * (sig < -1 ? -1 : sig);
    } else {
      out[o4 + 1] = ost[k * 2]; out[o4 + 2] = ost[k * 2 + 1]; out[o4 + 3] = 0;
    }
    if (zw && c >= 0 && zw[k * 4] > -1e3) {
      // STOPNIE ZNISZCZENIA (`fizyka/rany.js`): żywa komórka z zerwanym pancerzem — wiersze 1–2 niosą chwilę, prędkość
      // i pozę zerwania (kopia odłamków rysuje odlatujące płyty tym samym torem co kawałki martwych komórek)
      out[o4 + 4] = zw[k * 4]; out[o4 + 5] = zw[k * 4 + 1]; out[o4 + 6] = zw[k * 4 + 2]; out[o4 + 7] = zw[k * 4 + 3];
      out[o4 + 8] = zp[k * 4]; out[o4 + 9] = zp[k * 4 + 1]; out[o4 + 10] = zp[k * 4 + 2]; out[o4 + 11] = zp[k * 4 + 3];
    } else {
      out[o4 + 4] = sm[k * 4]; out[o4 + 5] = sm[k * 4 + 1]; out[o4 + 6] = sm[k * 4 + 2]; out[o4 + 7] = sm[k * 4 + 3];
      out[o4 + 8] = sp[k * 4]; out[o4 + 9] = sp[k * 4 + 1]; out[o4 + 10] = sp[k * 4 + 2]; out[o4 + 11] = sp[k * 4 + 3];
    }
    out[o4 + 12] = skala; out[o4 + 13] = 0; out[o4 + 14] = 0; out[o4 + 15] = 0;
    if (zl && c < 0) zl.wiersz3(k, out, o4 + 12);
  }
  return gMax;
}
