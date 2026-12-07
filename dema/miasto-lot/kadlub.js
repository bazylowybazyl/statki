// Lot Bellatorem nad miastem — KADŁUB W SOLVERZE WOKSELI (etap 2: taran). Czysty moduł: bez three i DOM.
//
// Solver z flagą `statekZ` (`src/3d/woksele/solver.js`, kernel kStatek) bierze kadłub jako pole na prostokącie rzutu
// 2·hx × 2·hy (STATEK_SDF.szer × wys tekseli, kolumna 0 — rufa lx = −hx, wiersz 0 — ly = −hy): r — odległość od obrysu
// rzutu [j., ujemna wewnątrz], g — wierzch, b — spód kadłuba w tej kolumnie [j., układ kadłuba, z od osi]. Rzut i zakres
// wysokości z mapy wysokości modelu (`buildHeightMap` z `src/3d/ships3d/ships/shipGlb.js`: najwyższy i najniższy punkt
// siatki w komórce), więc taran czuje dziób, nadbudówkę i spód, a nie płytę.

/**
 * Pole kadłuba z mapy wysokości `mapa` ({ x0, y0, cell, W, H, top, bot } — buildHeightMap) na prostokąt szer × wys:
 * { pole: Float32Array(4 · szer · wys), hx, hy, hz, zakres: [zMin, zMax] }. `zapas` [j.] — margines prostokąta wokół
 * kadłuba (pole odległości ma tam dodatnie wartości, więc węzeł czuje burtę z promieniem kontaktu).
 */
export function poleKadluba(mapa, { szer = 256, wys = 128, zapas = 24 } = {}) {
  const xMin = mapa.x0, xMax = mapa.x0 + (mapa.W - 1) * mapa.cell;
  const yMin = mapa.y0, yMax = mapa.y0 + (mapa.H - 1) * mapa.cell;
  const hx = Math.max(Math.abs(xMin), Math.abs(xMax)) + zapas;
  const hy = Math.max(Math.abs(yMin), Math.abs(yMax)) + zapas;
  const tx = (2 * hx) / szer, ty = (2 * hy) / wys;
  const wn = new Uint8Array(szer * wys);
  const gora = new Float32Array(szer * wys), dol = new Float32Array(szer * wys);
  let zMin = Infinity, zMax = -Infinity;
  for (let v = 0; v < wys; v++) {
    const y = -hy + (v + 0.5) * ty;
    const iy = Math.round((y - mapa.y0) / mapa.cell);
    for (let u = 0; u < szer; u++) {
      const x = -hx + (u + 0.5) * tx;
      const ix = Math.round((x - mapa.x0) / mapa.cell);
      if (ix < 0 || iy < 0 || ix >= mapa.W || iy >= mapa.H) continue;
      const p = iy * mapa.W + ix;
      const t = mapa.top[p], b = mapa.bot[p];
      if (!Number.isFinite(t) || !Number.isFinite(b)) continue;
      const k = v * szer + u;
      wn[k] = 1;
      gora[k] = t; dol[k] = b;
      if (t > zMax) zMax = t;
      if (b < zMin) zMin = b;
    }
  }
  // Pole odległości do brzegu (środki tekseli, w j.): dwuprzebiegowa transformata odległości (Felzenszwalb) po obu stronach.
  const dzew = edt(wn, szer, wys, tx, ty, 0), dwew = edt(wn, szer, wys, tx, ty, 1);
  const pole = new Float32Array(4 * szer * wys);
  for (let k = 0; k < szer * wys; k++) {
    // wewnątrz: −odległość do najbliższego zewnętrznego środka + pół teksela (granica leży między środkami)
    const r = wn[k] ? -Math.max(0, dwew[k] - 0.5 * Math.min(tx, ty)) : Math.max(0, dzew[k] - 0.5 * Math.min(tx, ty));
    pole[4 * k] = r;
    pole[4 * k + 1] = wn[k] ? gora[k] : 0;
    pole[4 * k + 2] = wn[k] ? dol[k] : 0;
  }
  const hz = Math.max(Math.abs(zMin), Math.abs(zMax), 1);
  return { pole, hx, hy, hz, szer, wys, zakres: [zMin, zMax] };
}

/** Odległość euklidesowa [j.] każdego teksela do najbliższego teksela, w którym maska ≠ `cel` (Felzenszwalb, osobno skala x, y). */
export function edt(maska, W, H, tx, ty, cel) {
  const INF = 1e20;
  const f = new Float64Array(W * H);
  for (let k = 0; k < W * H; k++) f[k] = maska[k] === cel ? INF : 0;
  // Dolna obwiednia parabol (x − p)² · s² + wej[p] po próbkach 0…n−1 (wzór Felzenszwalba–Huttenlochera).
  const d1 = (wej, n, s, out) => {
    const v = new Int32Array(n), z = new Float64Array(n + 1);
    let k = 0;
    v[0] = 0; z[0] = -Infinity; z[1] = Infinity;
    const przec = (q, p) => ((wej[q] + (q * s) ** 2) - (wej[p] + (p * s) ** 2)) / (2 * s * s * (q - p));
    for (let q = 1; q < n; q++) {
      let sv = przec(q, v[k]);
      while (sv <= z[k]) { k--; sv = przec(q, v[k]); }
      k++;
      v[k] = q; z[k] = sv; z[k + 1] = Infinity;
    }
    k = 0;
    for (let q = 0; q < n; q++) {
      while (z[k + 1] < q) k++;
      out[q] = (q - v[k]) ** 2 * s * s + wej[v[k]];
    }
  };
  const kol = new Float64Array(H), wy = new Float64Array(Math.max(W, H));
  for (let u = 0; u < W; u++) {
    for (let v = 0; v < H; v++) kol[v] = f[v * W + u];
    d1(kol, H, ty, wy);
    for (let v = 0; v < H; v++) f[v * W + u] = wy[v];
  }
  const wiersz = new Float64Array(W);
  for (let v = 0; v < H; v++) {
    for (let u = 0; u < W; u++) wiersz[u] = f[v * W + u];
    d1(wiersz, W, tx, wy);
    for (let u = 0; u < W; u++) f[v * W + u] = Math.sqrt(Math.min(wy[u], INF));
  }
  return f;
}
