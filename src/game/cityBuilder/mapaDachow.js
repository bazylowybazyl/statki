// MAPA DACHÓW budowli osobnej: jak wysoko musi być kamera nad każdym miejscem jej działki. Bez niej cała działka liczy się jak bryła
// o wysokości najwyższego czubka, więc przy pałacu z kartami na kopule (46 m) kamera nie schodziła niżej niż 54 m w promieniu 91 m
// i nikt nie widział wejścia ani sali za szkłem. Czysty moduł: bez three i strony.
//
// Siatka trzyma wysokości w WĘZŁACH, a odczyt miesza cztery najbliższe, więc granica jest ciągła. Jedna wysokość na całe pole dawała
// skok kamery o kilka metrów na każdej krawędzi pola. Siatka wychodzi poza działkę tak daleko, aż granica opadnie do gruntu.

/** `oczko` — bok pola [m]; `zapas` — o tyle od ściany kamera trzyma się już jak nad dachem [m]; `odBoku` — mapę dostają działki o takim boku [m]. */
export const MAPA_DACHOW = Object.freeze({ oczko: 2, zapas: 3, odBoku: 52 });

/** Każde pole dostaje największą wartość z okna ±r pól. */
function rozszerz(z, nx, ny, r) {
  const w = new Float32Array(nx * ny), t = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { let m = 0; for (let p = Math.max(0, i - r); p <= Math.min(nx - 1, i + r); p++) m = Math.max(m, z[j * nx + p]); t[j * nx + i] = m; }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { let m = 0; for (let q = Math.max(0, j - r); q <= Math.min(ny - 1, j + r); q++) m = Math.max(m, t[q * nx + i]); w[j * nx + i] = m; }
  return w;
}

/** Opadanie o `krok` na pole (po skosie √2 razy więcej): dwa przejścia po siatce zamiast przeglądania całego otoczenia. */
function opadaj(z, nx, ny, krok) {
  const skos = krok * Math.SQRT2;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i; let m = z[k];
    if (i > 0) m = Math.max(m, z[k - 1] - krok);
    if (j > 0) { m = Math.max(m, z[k - nx] - krok); if (i > 0) m = Math.max(m, z[k - nx - 1] - skos); if (i < nx - 1) m = Math.max(m, z[k - nx + 1] - skos); }
    z[k] = m;
  }
  for (let j = ny - 1; j >= 0; j--) for (let i = nx - 1; i >= 0; i--) {
    const k = j * nx + i; let m = z[k];
    if (i < nx - 1) m = Math.max(m, z[k + 1] - krok);
    if (j < ny - 1) { m = Math.max(m, z[k + nx] - krok); if (i < nx - 1) m = Math.max(m, z[k + nx + 1] - skos); if (i > 0) m = Math.max(m, z[k + nx - 1] - skos); }
    z[k] = m;
  }
}

/**
 * Mapa z trójkątów modelu (`pos` — x, y, z w metrach, Z w górę; `idx` — indeksy bez pary). Zwraca { x0, y0, nx, ny, oczko, h, szczyt }:
 * `h` to wysokości (nx + 1) × (ny + 1) węzłów. Trójkąt podnosi pola swojego prostokąta do wysokości swojej płaszczyzny, najwyżej do
 * własnego szczytu, więc stok kopuły nie liczy się jak pudełko, a pionowa ściana zostaje ścianą.
 */
export function mapaDachow(pos, idx, { oczko = MAPA_DACHOW.oczko, zapas = MAPA_DACHOW.zapas, zbocze = 3 } = {}) {
  let ax = Infinity, bx = -Infinity, ay = Infinity, by = -Infinity, szczyt = 0;
  for (let k = 0; k < idx.length; k++) { const i = idx[k] * 3, x = pos[i], y = pos[i + 1], z = pos[i + 2]; if (x < ax) ax = x; if (x > bx) bx = x; if (y < ay) ay = y; if (y > by) by = y; if (z > szczyt) szczyt = z; }
  if (!(bx > ax && by > ay)) return null;
  const brzeg = Math.ceil((zapas + szczyt / Math.max(zbocze, 1e-6)) / oczko) + 2, x0 = ax - brzeg * oczko, y0 = ay - brzeg * oczko;
  const nx = Math.max(1, Math.ceil((bx - ax) / oczko)) + 2 * brzeg, ny = Math.max(1, Math.ceil((by - ay) / oczko)) + 2 * brzeg, surowa = new Float32Array(nx * ny);
  const pole = (v, od, n) => Math.max(0, Math.min(n - 1, Math.floor((v - od) / oczko)));
  for (let k = 0; k < idx.length; k += 3) {
    const a = idx[k] * 3, b = idx[k + 1] * 3, c = idx[k + 2] * 3, zMax = Math.max(pos[a + 2], pos[b + 2], pos[c + 2]);
    const i0 = pole(Math.min(pos[a], pos[b], pos[c]), x0, nx), i1 = pole(Math.max(pos[a], pos[b], pos[c]), x0, nx), j0 = pole(Math.min(pos[a + 1], pos[b + 1], pos[c + 1]), y0, ny), j1 = pole(Math.max(pos[a + 1], pos[b + 1], pos[c + 1]), y0, ny);
    let gx = 0, gy = 0, plaska = false;
    if (i1 > i0 || j1 > j0) {
      const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2], nz = ux * vy - uy * vx;
      if (Math.abs(nz) > 1e-3) { gx = -(uy * vz - uz * vy) / nz; gy = -(uz * vx - ux * vz) / nz; plaska = true; }
    }
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      let z = zMax;
      if (plaska) { const x = x0 + (i + (gx > 0 ? 1 : 0)) * oczko, y = y0 + (j + (gy > 0 ? 1 : 0)) * oczko; z = Math.min(zMax, pos[a + 2] + (x - pos[a]) * gx + (y - pos[a + 1]) * gy); }
      if (z > surowa[j * nx + i]) surowa[j * nx + i] = z;
    }
  }
  // podział na pola, węzły i zaokrąglenie same odsuwają granicę o 1–2 pola od ściany; tu dochodzi tylko reszta zapasu
  const r0 = Math.ceil((zapas - 1.5 * oczko) / oczko), pola = r0 > 0 ? rozszerz(surowa, nx, ny, r0) : surowa;
  opadaj(pola, nx, ny, zbocze * oczko);
  // węzeł bierze najwyższe z czterech pól wokół, więc mieszanie nigdzie nie schodzi poniżej pola; potem brzeg dachu i podnóże się zaokrąglają
  const wx = nx + 1, wy = ny + 1, w = new Float32Array(wx * wy);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const z = pola[j * nx + i]; for (const k of [j * wx + i, j * wx + i + 1, (j + 1) * wx + i, (j + 1) * wx + i + 1]) if (z > w[k]) w[k] = z; }
  const r = rozszerz(w, wx, wy, 1), h = new Float32Array(wx * wy);
  for (let j = 0; j < wy; j++) for (let i = 0; i < wx; i++) {
    let s = 0;
    for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) s += r[Math.max(0, Math.min(wy - 1, j + q)) * wx + Math.max(0, Math.min(wx - 1, i + p))] * (2 - Math.abs(p)) * (2 - Math.abs(q));
    h[j * wx + i] = s / 16;
  }
  return { x0, y0, nx, ny, oczko, h, szczyt };
}

/** Wysokość dla kamery w punkcie (x, y) układu modelu, bez skoków. Poza siatką jest grunt. */
export function wysokoscZMapy(m, x, y) {
  const u = (x - m.x0) / m.oczko, v = (y - m.y0) / m.oczko;
  if (!(u > 0 && v > 0 && u < m.nx && v < m.ny)) return 0;
  const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, w = m.nx + 1, k = j * w + i, h = m.h;
  return (h[k] * (1 - a) + h[k + 1] * a) * (1 - b) + (h[k + w] * (1 - a) + h[k + w + 1] * a) * b;
}
