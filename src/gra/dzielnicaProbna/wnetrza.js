// WNĘTRZA BIUR NOCĄ (czyste): biurowce buildera mają za szybami prawdziwe piętra z meblami, a nocą na planecie nic ich nie oświetla poza lampami. Na ringu świeci z góry dzienna strona Ziemi
// i bez tego podziału oświetlałaby też środek domu: wszystkie sale miały jasność ściany i biurowiec wyglądał jak w pochmurny dzień. Tu każdy wierzchołek pod dachem dostaje numer piętra,
// a materiał (`material.js`) odcina mu niebo i zapala część sal.

/** Od tego numeru lokalu w górę to wnętrze biura: `POKOJE` + piętro. Numery lokali buildera są dużo mniejsze. */
export const POKOJE = 100000;
const SWIATLO = 11, OKO = 1;

/** Mapa dachów i wysokości stropów z bryły dalekiej: { x0, y0, w, h, dach: Float32Array, stropy: [z] } albo null, gdy model nie ma wnętrza za szkłem. */
export function mapaWnetrz(geo) {
  if (!geo.userData.szyby) return null; const p = geo.attributes.position.array, I = geo.index.array, F = geo.attributes._rola.data.array, kon = geo.userData.szyby.od; let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < p.length; i += 3) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]); }
  x0 -= OKO; y0 -= OKO; const w = Math.ceil((x1 - x0) / OKO) + 2, h = Math.ceil((y1 - y0) / OKO) + 2, dach = new Float32Array(w * h).fill(-1e9), suma = new Map();
  for (let t = 0; t < kon; t += 3) {
    const [a, b, c] = [3 * I[t], 3 * I[t + 1], 3 * I[t + 2]], rola = Math.floor(F[7 * I[t] + 2] + .5) % 32, D = (p[b] - p[a]) * (p[c + 1] - p[a + 1]) - (p[c] - p[a]) * (p[b + 1] - p[a + 1]);
    const X = [p[a], p[b], p[c]], Y = [p[a + 1], p[b + 1], p[c + 1]], plaski = Math.abs(p[a + 2] - p[b + 2]) + Math.abs(p[a + 2] - p[c + 2]) < .02;
    if (plaski && D < 0 && rola === SWIATLO) { const k = Math.round(p[a + 2] * 5) / 5; suma.set(k, (suma.get(k) ?? 0) - D / 2); }
    if (Math.abs(D) < .05 || rola === SWIATLO && !(plaski && D < 0)) continue;      // liście, ludzie i meble dachu nie robią
    const i0 = Math.floor((Math.min(...X) - x0) / OKO), i1 = Math.ceil((Math.max(...X) - x0) / OKO), j0 = Math.floor((Math.min(...Y) - y0) / OKO), j1 = Math.ceil((Math.max(...Y) - y0) / OKO);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = x0 + i * OKO, y = y0 + j * OKO, u = ((x - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (y - Y[0])) / D, v = ((X[1] - X[0]) * (y - Y[0]) - (x - X[0]) * (Y[1] - Y[0])) / D; if (u < -.02 || v < -.02 || u + v > 1.02) continue;
      const z = p[a + 2] + u * (p[b + 2] - p[a + 2]) + v * (p[c + 2] - p[a + 2]); if (z > dach[j * w + i]) dach[j * w + i] = z;
    }
  }
  const stropy = [...suma].filter(([, m]) => m > 60).map(([z]) => z).sort((a, b) => a - b).filter((z, i, S) => !i || z - S[i - 1] > 1.5); return stropy.length ? { x0, y0, w, h, dach, stropy } : null;
}
/** Piętro punktu wnętrza (0, 1, …) albo −1, gdy punkt jest pod gołym niebem. */
export function pietroWnetrza(M, x, y, z) {
  const i = Math.round((x - M.x0) / OKO), j = Math.round((y - M.y0) / OKO); if (i < 0 || j < 0 || i >= M.w || j >= M.h) return -1; const S = M.stropy; let k = 0;
  while (k < S.length && S[k] < z - .12) k++; const sufit = k < S.length && Math.abs(S[k] - z) <= .12; if (!sufit && M.dach[j * M.w + i] < z + 1) return -1; return k;
}
/** Dopisuje numery pięter do spakowanych słów `slowaTn` (16 na wierzchołek): rola `swiatlo` pod dachem staje się wnętrzem lokalu (+32). → ile wierzchołków. */
export function oznaczWnetrza(M, geo, cel, od) {
  const p = geo.attributes.position.array, F = geo.attributes._rola.data.array, f = new Float32Array(cel.buffer, cel.byteOffset, cel.length), n = p.length / 3; let ile = 0;
  for (let v = 0; v < n; v++) { if (Math.floor(F[7 * v + 2] + .5) !== SWIATLO || F[7 * v + 6] < 1.5) continue; const k = pietroWnetrza(M, p[3 * v], p[3 * v + 1], p[3 * v + 2]); if (k < 0) continue; f[od + 16 * v + 3] = F[7 * v + 2] + 32; f[od + 16 * v + 7] = POKOJE + k; ile++; } return ile;
}
