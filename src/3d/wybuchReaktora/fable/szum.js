// WYBUCH REAKTORA (Fable) — SZUM 3D chmury i smug dymu. Moduł czysty (dane, bez three): kostka N³ RGBA8, zawijana.
//   R, G, B — „kłęby” (odwrócony Worley: 1 w środku komórki, dołek na styku — okrągłe guzy z bruzdami, kalafior) o 4, 8
//             i 16 komórkach na bok; A — gładki fBm (4, 8, 16) rozciągnięty do 0…1 (dziury, sadza, strzępy).
// Liczone porcjami po warstwie z (`liczSzum3D` jest generatorem) — ekran ładowania nie staje.

const mieszaj = (x, y, z, s) => {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1274126177) + Math.imul(s, 974711)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
  h = Math.imul(h, 2246822519); h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
};

/** Punkty komórek Worleya k³ (zawijane): 3 liczby na komórkę, w jednostkach komórki. */
function punkty(k, s) {
  const P = new Float32Array(3 * k * k * k);
  for (let z = 0, i = 0; z < k; z++) for (let y = 0; y < k; y++) for (let x = 0; x < k; x++, i += 3) {
    // środek ±0,38: komórki o zbliżonym rozmiarze (pełny los daje plamy i pustki zamiast guzów)
    P[i] = x + 0.5 + 0.76 * (mieszaj(x, y, z, s) - 0.5);
    P[i + 1] = y + 0.5 + 0.76 * (mieszaj(x, y, z, s + 1) - 0.5);
    P[i + 2] = z + 0.5 + 0.76 * (mieszaj(x, y, z, s + 2) - 0.5);
  }
  return P;
}
function worley(P, k, x, y, z) {
  const cx = Math.floor(x), cy = Math.floor(y), cz = Math.floor(z);
  let m = 9;
  for (let dz = -1; dz <= 1; dz++) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const ix = cx + dx, iy = cy + dy, iz = cz + dz;
    const wx = ((ix % k) + k) % k, wy = ((iy % k) + k) % k, wz = ((iz % k) + k) % k, i = 3 * ((wz * k + wy) * k + wx);
    const a = P[i] + (ix - wx) - x, b = P[i + 1] + (iy - wy) - y, c = P[i + 2] + (iz - wz) - z, d = a * a + b * b + c * c;
    if (d < m) m = d;
  }
  return m;
}
function siatka(k, s) {
  const G = new Float32Array(k * k * k);
  for (let z = 0, i = 0; z < k; z++) for (let y = 0; y < k; y++) for (let x = 0; x < k; x++) G[i++] = mieszaj(x, y, z, s);
  return G;
}
function wartosciowy(G, k, x, y, z) {
  const x0 = Math.floor(x), y0 = Math.floor(y), z0 = Math.floor(z);
  let a = x - x0, b = y - y0, c = z - z0;
  a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); c = c * c * (3 - 2 * c);
  const X0 = x0 % k, X1 = (x0 + 1) % k, Y0 = (y0 % k) * k, Y1 = ((y0 + 1) % k) * k, Z0 = (z0 % k) * k * k, Z1 = ((z0 + 1) % k) * k * k;
  const d = (Z, Y) => G[Z + Y + X0] * (1 - a) + G[Z + Y + X1] * a;
  return (d(Z0, Y0) * (1 - b) + d(Z0, Y1) * b) * (1 - c) + (d(Z1, Y0) * (1 - b) + d(Z1, Y1) * b) * c;
}

/** Generator: po każdej warstwie z oddaje sterowanie (`yield`); wynik — Uint8Array(4 · N³). */
export function* liczSzum3D(N = 64, ziarno = 20261216) {
  const out = new Uint8Array(4 * N * N * N), K = [4, 8, 16];
  const W = K.map((k, i) => punkty(k, ziarno + 10 * i)), G = K.map((k, i) => siatka(k, ziarno + 100 + i));
  const b = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let z = 0, o = 0; z < N; z++) {
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, o += 4) {
      const u = (x + 0.5) / N, v = (y + 0.5) / N, w = (z + 0.5) / N;
      // 1 − d² : szczyt guza okrągły (kula), bruzda ostra
      for (let c = 0; c < 3; c++) out[o + c] = b(1 - 1.15 * worley(W[c], K[c], u * K[c], v * K[c], w * K[c]));
      let f = 0, a = 0.55;
      for (let c = 0; c < 3; c++) { f += a * wartosciowy(G[c], K[c], u * K[c], v * K[c], w * K[c]); a *= 0.5; }
      out[o + 3] = b(0.5 + (f / 0.9625 - 0.5) * 1.9);
    }
    yield z;
  }
  return out;
}

/** Cała kostka naraz (testy). */
export function szum3D(N, ziarno) {
  const g = liczSzum3D(N, ziarno);
  for (;;) { const r = g.next(); if (r.done) return r.value; }
}
