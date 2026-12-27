// Demo „okręt na szkielecie z płytami” — POWIERZCHNIA STYKU (próba 7 `.tmp/szkielet-fizyka/lib/pole.mjs`).
// Moduł czysty (bez three i DOM).
//
// Mapa wysokości modelu (ten sam algorytm co `buildHeightMap` w src/3d/ships3d/ships/shipGlb.js — kopia, bo tamten
// moduł ciągnie GLTFLoader) → próbki powierzchni: burty (brzeg rzutu × wysokości od spodu do wierzchu co `krokBok`),
// pokład i dno (wnętrze rzutu co `krokPlyta`). Każda próbka przypięta do K najbliższych węzłów szkieletu (wagi
// ~ 1/(d² + c²), suma 1) — jedzie z ich przemieszczeniem, siła na próbce idzie na te węzły z tymi wagami. Same węzły
// też są punktami styku (taran, który przebił burtę, trafia w kręgosłup i ramy).

/** Mapa wysokości z trójkątów (pozycje x, y, z). Zwraca { x0, y0, cell, W, H, top, bot } (−∞ / +∞ — pusto). */
export function mapaWysokosci(position, index, cell = 4, obiekty = null) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < position.length; i += 3) {
    const x = position[i], y = position[i + 1];
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  const W = Math.max(1, Math.ceil((x1 - x0) / cell) + 1), H = Math.max(1, Math.ceil((y1 - y0) / cell) + 1);
  const top = new Float32Array(W * H).fill(-Infinity), bot = new Float32Array(W * H).fill(Infinity);
  const mapa = { x0, y0, cell, W, H, top, bot };
  // Do stałej bryły należą płyty i barbety. Lufy zastępowane ruchomą wieżą
  // nie wystają na stałe w kierunku z eksportu. Pełna siatka trafień zostaje.
  let od = 0;
  if (obiekty) for (let o = 0; o < obiekty.czesc.length; o++) {
    // Grodź widziana przez szczelinę w poszyciu nie zmienia powierzchni taranowania.
    const c = obiekty.czesc[o];
    if (!c.ruchomaWieza && c.klasa !== 'grodz' && c.klasa !== 'modul') continue;
    rasteryzuj(mapa, position, index, od, obiekty.triStart[o]);
    od = obiekty.triStart[o + 1];
  }
  rasteryzuj(mapa, position, index, od, index.length);
  return mapa;
}

function rasteryzuj(mapa, position, index, od, doKonca) {
  const { x0, y0, cell, W, H, top, bot } = mapa;
  const put = (ix, iy, z) => {
    if (ix < 0 || iy < 0 || ix >= W || iy >= H) return;
    const p = iy * W + ix;
    if (z > top[p]) top[p] = z;
    if (z < bot[p]) bot[p] = z;
  };
  for (let t = od; t < doKonca; t += 3) {
    const a = index[t] * 3, b = index[t + 1] * 3, c = index[t + 2] * 3;
    const ax = (position[a] - x0) / cell, ay = (position[a + 1] - y0) / cell, az = position[a + 2];
    const bx = (position[b] - x0) / cell, by = (position[b + 1] - y0) / cell, bz = position[b + 2];
    const cx = (position[c] - x0) / cell, cy = (position[c + 1] - y0) / cell, cz = position[c + 2];
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    put(Math.round(ax), Math.round(ay), az); put(Math.round(bx), Math.round(by), bz); put(Math.round(cx), Math.round(cy), cz);
    if (Math.abs(area) < 1e-9) continue;
    const ix0 = Math.floor(Math.min(ax, bx, cx)), ix1 = Math.ceil(Math.max(ax, bx, cx));
    const iy0 = Math.floor(Math.min(ay, by, cy)), iy1 = Math.ceil(Math.max(ay, by, cy));
    const inv = 1 / area;
    for (let iy = iy0; iy <= iy1; iy++) for (let ix = ix0; ix <= ix1; ix++) {
      const l0 = ((bx - ix) * (cy - iy) - (by - iy) * (cx - ix)) * inv;
      const l1 = ((cx - ix) * (ay - iy) - (cy - iy) * (ax - ix)) * inv;
      const l2 = 1 - l0 - l1;
      if (l0 < -1e-4 || l1 < -1e-4 || l2 < -1e-4) continue;
      put(ix, iy, l0 * az + l1 * bz + l2 * cz);
    }
  }
}

export function polePowierzchni(mapa) {
  let n = 0;
  for (let i = 0; i < mapa.top.length; i++) if (Number.isFinite(mapa.top[i])) n++;
  return n * mapa.cell * mapa.cell;
}

/** Kolumna mapy pod punktem (x, y) układu modelu: { top, bot } albo null. */
export function kolumna(mapa, x, y, out) {
  const ix = Math.round((x - mapa.x0) / mapa.cell), iy = Math.round((y - mapa.y0) / mapa.cell);
  if (ix < 0 || iy < 0 || ix >= mapa.W || iy >= mapa.H) return null;
  const p = iy * mapa.W + ix, t = mapa.top[p];
  if (!Number.isFinite(t)) return null;
  out.top = t; out.bot = mapa.bot[p];
  return out;
}

/** Próbki powierzchni z mapy: { n, rest: Float64Array(3n), nrm, rodzaj: Uint8Array (0 burta, 1 pokład, 2 dno) }. */
export function probkiPowierzchni(mapa, { krokBok = 8, krokPlyta = 14 } = {}) {
  const { W, H, cell, x0, y0, top, bot } = mapa;
  const zaj = (ix, iy) => ix >= 0 && iy >= 0 && ix < W && iy < H && Number.isFinite(top[iy * W + ix]);
  const rest = [], nrm = [], rodzaj = [];
  const bylo = new Set();
  const co = Math.max(1, Math.round(krokBok / cell));
  for (let iy = 0; iy < H; iy++) for (let ix = 0; ix < W; ix++) {
    if (!zaj(ix, iy)) continue;
    let nx = 0, ny = 0, brzeg = false;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if ((dx || dy) && !zaj(ix + dx, iy + dy)) { nx += dx; ny += dy; if (!dx || !dy) brzeg = true; }
    }
    if (!brzeg) continue;
    const k = Math.floor(ix / co) * 100003 + Math.floor(iy / co);
    if (bylo.has(k)) continue;
    bylo.add(k);
    const x = x0 + ix * cell, y = y0 + iy * cell, p = iy * W + ix;
    const L = Math.hypot(nx, ny) || 1;
    const zt = top[p], zb = bot[p];
    const m = Math.max(1, Math.round((zt - zb) / krokBok));
    for (let s = 0; s <= m; s++) { rest.push(x, y, zb + (zt - zb) * s / m); nrm.push(nx / L, ny / L, 0); rodzaj.push(0); }
  }
  const cp = Math.max(1, Math.round(krokPlyta / cell));
  for (let iy = 0; iy < H; iy += cp) for (let ix = 0; ix < W; ix += cp) {
    if (!zaj(ix, iy)) continue;
    const x = x0 + ix * cell, y = y0 + iy * cell, p = iy * W + ix;
    rest.push(x, y, top[p]); nrm.push(0, 0, 1); rodzaj.push(1);
    rest.push(x, y, bot[p]); nrm.push(0, 0, -1); rodzaj.push(2);
  }
  return { n: rodzaj.length, rest: Float64Array.from(rest), nrm: Float64Array.from(nrm), rodzaj: Uint8Array.from(rodzaj) };
}

/**
 * Przypięcie punktów (rest, ten sam układ co pos węzłów) do K najbliższych węzłów. Zwraca { K, wez, wag, dist }.
 * Siatka 24 j. (× `oczko` modelu) z kluczem liczbowym, szukanie w rosnących sześcianach (do 6 komórek).
 */
export function przypnijDoWezlow(rest, nPkt, pos, nWez, { K = 4, c = 4, oczko = 1 } = {}) {
  const cell = 24 * oczko;
  const siatka = new Map();
  const kk = (x, y, z) => ((x + 512) * 1024 + (y + 512)) * 1024 + (z + 512);
  for (let i = 0; i < nWez; i++) {
    const k = kk(Math.floor(pos[i * 3] / cell), Math.floor(pos[i * 3 + 1] / cell), Math.floor(pos[i * 3 + 2] / cell));
    let l = siatka.get(k); if (!l) siatka.set(k, (l = []));
    l.push(i);
  }
  const wez = new Int32Array(nPkt * K), wag = new Float64Array(nPkt * K), dist = new Float64Array(nPkt);
  const best = [];
  for (let s = 0; s < nPkt; s++) {
    const x = rest[s * 3], y = rest[s * 3 + 1], z = rest[s * 3 + 2];
    const cx = Math.floor(x / cell), cy = Math.floor(y / cell), cz = Math.floor(z / cell);
    for (let r = 1; r <= 8; r++) {
      best.length = 0;
      for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) for (let dz = -r; dz <= r; dz++) {
        const l = siatka.get(kk(cx + dx, cy + dy, cz + dz));
        if (!l) continue;
        for (const i of l) {
          const d2 = (pos[i * 3] - x) ** 2 + (pos[i * 3 + 1] - y) ** 2 + (pos[i * 3 + 2] - z) ** 2;
          best.push(d2, i);
        }
      }
      if (best.length >= 2 * K) break;
    }
    // sortowanie par (d², i) — K najmniejszych wybieraniem
    const n = best.length / 2;
    let sw = 0;
    for (let k = 0; k < K; k++) {
      let bj = -1, bd = Infinity;
      for (let j = 0; j < n; j++) if (best[j * 2] < bd) { bd = best[j * 2]; bj = j; }
      if (bj < 0) { wez[s * K + k] = wez[s * K]; wag[s * K + k] = 0; continue; }
      const w = 1 / (bd + c * c);
      wez[s * K + k] = best[bj * 2 + 1]; wag[s * K + k] = w; sw += w;
      if (k === 0) dist[s] = Math.sqrt(bd);
      best[bj * 2] = Infinity;
    }
    for (let k = 0; k < K; k++) wag[s * K + k] /= sw || 1;
  }
  return { K, wez, wag, dist };
}

/**
 * Punkty styku okrętu: próbki powierzchni (K węzłów) + węzły szkieletu (K = 1, waga 1). Pozycje spoczynkowe w ramie
 * P0 (próbki przesunięte o środek masy). Zwraca { n, K, wez, wag, off (rest − Σ w·P0), rest, nProbek }.
 */
export function punktyStyku(pr, P0, nWez, com, { K = 4, c = 4, zWezlami = true, oczko = 1 } = {}) {
  const nS = pr.n;
  const restP = new Float64Array(3 * nS);
  for (let s = 0; s < nS; s++) for (let q = 0; q < 3; q++) restP[s * 3 + q] = pr.rest[s * 3 + q] - com[q];
  const pp = przypnijDoWezlow(restP, nS, P0, nWez, { K, c, oczko });
  const n = nS + (zWezlami ? nWez : 0);
  const wez = new Int32Array(n * K).fill(-1), wag = new Float64Array(n * K), off = new Float64Array(3 * n), rest = new Float64Array(3 * n);
  // normalne powierzchni próbek (rama P0; węzły — zero: punkt bez powierzchni) — styk okręt ↔ okręt
  const nrm = new Float64Array(3 * n);
  if (pr.nrm) nrm.set(pr.nrm.subarray(0, 3 * nS));
  for (let s = 0; s < nS; s++) {
    let ox = restP[s * 3], oy = restP[s * 3 + 1], oz = restP[s * 3 + 2];
    rest[s * 3] = ox; rest[s * 3 + 1] = oy; rest[s * 3 + 2] = oz;
    for (let k = 0; k < K; k++) {
      const i = pp.wez[s * K + k], w = pp.wag[s * K + k];
      wez[s * K + k] = i; wag[s * K + k] = w;
      ox -= w * P0[i * 3]; oy -= w * P0[i * 3 + 1]; oz -= w * P0[i * 3 + 2];
    }
    off[s * 3] = ox; off[s * 3 + 1] = oy; off[s * 3 + 2] = oz;
  }
  if (zWezlami) for (let i = 0; i < nWez; i++) {
    const s = nS + i;
    wez[s * K] = i; wag[s * K] = 1;
    rest[s * 3] = P0[i * 3]; rest[s * 3 + 1] = P0[i * 3 + 1]; rest[s * 3 + 2] = P0[i * 3 + 2];
  }
  return { n, K, wez, wag, off, rest, nrm, nProbek: nS, dist: pp.dist };
}
