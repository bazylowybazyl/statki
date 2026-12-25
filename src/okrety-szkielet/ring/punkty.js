// ============================================================
// PUNKTY POSZYCIA DO STYKU Z RINGIEM (moduł czysty): przerzedzone próbki powierzchni okrętu (`fizyka/pole.js`) w drzewie kul.
//
// Styk okręt ↔ okręt używa próbek co 8–14 m (Atlas: 11 tysięcy). Ściana ringu jest gładka w skali kilkunastu metrów, więc
// wystarczy jedna próbka na kostkę o boku `rozstaw` (jacht 8 m, Atlas ok. 27 m), za to ta NAJBARDZIEJ WYSTAJĄCA w swoją stronę:
// czubek dziobu, skraj burty i spód stępki zostają na miejscu.
//
// Punkt jest KULKĄ o promieniu `kula`, wsuniętą pod poszycie: na płaskiej ścianie dotyka jej tak samo jak sam punkt, a słup albo
// żebro węższe od rozstawu nie wślizgnie się między dwie próbki.
//
// Kolejność punktów jest drzewem: kolejne `W_KLASTRZE` punktów leży obok siebie, kolejne `W_GRUPIE` klastrów też. Kadłub pyta
// pole ringu najpierw o kule grup, potem o kule klastrów, a o punkty tylko tam, gdzie ściana jest naprawdę blisko.
// ============================================================

export const W_KLASTRZE = 8, W_GRUPIE = 8;
/** Rozstaw punktów [m]: ułamek długości okrętu w granicach [najmniej, najwięcej]. */
export const ROZSTAW = Object.freeze({ ulamek: 0.0185, od: 8, do: 32 });

/** Promień kulki punktu w ułamku rozstawu. */
export const KULA = 0.3;

const _pamiec = new WeakMap();

/** Klasa kierunku próbki: 0 / 1 — ±X, 2 / 3 — ±Y, 4 / 5 — ±Z (największa składowa normalnej). */
function klasa(nx, ny, nz) {
  const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
  if (az >= ax && az >= ay) return nz >= 0 ? 4 : 5;
  if (ax >= ay) return nx >= 0 ? 0 : 1;
  return ny >= 0 ? 2 : 3;
}

/** Podział listy na pół wzdłuż najdłuższego boku, aż zostanie klaster; lewa część ma pełne grupy albo pełne klastry. */
function uloz(P, L, od, ile) {
  if (ile <= W_KLASTRZE) return;
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (let i = od; i < od + ile; i++) {
    const o = L[i] * 3;
    x0 = Math.min(x0, P[o]); x1 = Math.max(x1, P[o]); y0 = Math.min(y0, P[o + 1]); y1 = Math.max(y1, P[o + 1]); z0 = Math.min(z0, P[o + 2]); z1 = Math.max(z1, P[o + 2]);
  }
  const os = x1 - x0 >= y1 - y0 && x1 - x0 >= z1 - z0 ? 0 : y1 - y0 >= z1 - z0 ? 1 : 2;
  const cz = Array.from(L.subarray(od, od + ile)).sort((a, b) => P[a * 3 + os] - P[b * 3 + os] || a - b);
  for (let i = 0; i < ile; i++) L[od + i] = cz[i];
  const pelna = ile > W_KLASTRZE * W_GRUPIE ? W_KLASTRZE * W_GRUPIE : W_KLASTRZE;
  const lewa = Math.max(pelna, Math.min(Math.ceil(ile / pelna - 1) * pelna, Math.round(ile / 2 / pelna) * pelna));
  uloz(P, L, od, lewa); uloz(P, L, od + lewa, ile - lewa);
}

/**
 * Punkty modelu dla szkieletu `sz` (raz na wariant danych): { n, rozstaw, kula, wez, wag, off, rest, nrm, plyta } — jak `punktyStyku`, po cztery
 * węzły na punkt, w kolejności drzewa. `plyta` — obiekt płyt pod punktem, szukany dopiero przy pierwszym zadrapaniu (−2 — jeszcze nie).
 * `pk` — punkty styku okrętu, `obrys` — pudło kadłuba.
 */
export function punktyRingu(sz, pk, obrys) {
  let w = _pamiec.get(sz);
  if (w) return w;
  const L = obrys.x1 - obrys.x0, r = Math.max(ROZSTAW.od, Math.min(ROZSTAW.do, ROZSTAW.ulamek * L)), K = pk.K, kostki = new Map();
  for (let s = 0; s < pk.nProbek; s++) {
    const o = s * 3, x = pk.rest[o], y = pk.rest[o + 1], z = pk.rest[o + 2], nx = pk.nrm[o], ny = pk.nrm[o + 1], nz = pk.nrm[o + 2];
    // próbka zawieszona daleko od szkieletu (antena, maszt) nie ma czym przenieść siły
    if (pk.dist[s] > 4 * r + 40) continue;
    const klucz = `${Math.floor(x / r)},${Math.floor(y / r)},${Math.floor(z / r)},${klasa(nx, ny, nz)}`, wystaje = x * nx + y * ny + z * nz;
    const byl = kostki.get(klucz);
    if (!byl || wystaje > byl.wystaje + 1e-9) kostki.set(klucz, { s, wystaje });
  }
  // skrajne punkty obrysu zawsze: to nimi okręt dotyka ściany najpierw
  const skrajne = [-1, -1, -1, -1, -1, -1];
  for (let s = 0; s < pk.nProbek; s++) for (let q = 0; q < 3; q++) {
    const v = pk.rest[s * 3 + q];
    if (skrajne[q * 2] < 0 || v < pk.rest[skrajne[q * 2] * 3 + q]) skrajne[q * 2] = s;
    if (skrajne[q * 2 + 1] < 0 || v > pk.rest[skrajne[q * 2 + 1] * 3 + q]) skrajne[q * 2 + 1] = s;
  }
  const lista = Int32Array.from(new Set([...[...kostki.values()].map((k) => k.s), ...skrajne.filter((s) => s >= 0)]));
  uloz(pk.rest, lista, 0, lista.length);
  const n = lista.length;
  const kula = KULA * r;
  w = { n, K, rozstaw: r, kula, wez: new Int32Array(n * K), wag: new Float64Array(n * K), off: new Float64Array(n * 3), rest: new Float64Array(n * 3), nrm: new Float64Array(n * 3), plyta: new Int32Array(n).fill(-2) };
  for (let i = 0; i < n; i++) {
    const s = lista[i];
    for (let k = 0; k < K; k++) { w.wez[i * K + k] = pk.wez[s * K + k]; w.wag[i * K + k] = pk.wag[s * K + k]; }
    for (let q = 0; q < 3; q++) { const wsun = kula * pk.nrm[s * 3 + q]; w.off[i * 3 + q] = pk.off[s * 3 + q] - wsun; w.rest[i * 3 + q] = pk.rest[s * 3 + q] - wsun; w.nrm[i * 3 + q] = pk.nrm[s * 3 + q]; }
  }
  _pamiec.set(sz, w);
  return w;
}

/** Kule klastrów i grup dla `n` punktów `idx` z pozycjami `L` (3 na punkt) → `kul` { nk, K, ng, G } (środek i promień). */
export function kule(L, idx, n, kul) {
  const nk = Math.ceil(n / W_KLASTRZE), ng = Math.ceil(nk / W_GRUPIE);
  if (kul.K.length < nk * 4) { kul.K = new Float64Array(nk * 4 + 32); kul.G = new Float64Array(ng * 4 + 8); }
  if (kul.G.length < ng * 4) kul.G = new Float64Array(ng * 4 + 8);
  const K = kul.K, G = kul.G;
  for (let k = 0; k < nk; k++) {
    const a = k * W_KLASTRZE, b = Math.min(n, a + W_KLASTRZE);
    let x = 0, y = 0, z = 0, r2 = 0;
    for (let i = a; i < b; i++) { const o = idx[i] * 3; x += L[o]; y += L[o + 1]; z += L[o + 2]; }
    x /= b - a; y /= b - a; z /= b - a;
    for (let i = a; i < b; i++) { const o = idx[i] * 3, dx = L[o] - x, dy = L[o + 1] - y, dz = L[o + 2] - z, d = dx * dx + dy * dy + dz * dz; if (d > r2) r2 = d; }
    K[k * 4] = x; K[k * 4 + 1] = y; K[k * 4 + 2] = z; K[k * 4 + 3] = Math.sqrt(r2);
  }
  for (let g = 0; g < ng; g++) {
    const a = g * W_GRUPIE, b = Math.min(nk, a + W_GRUPIE);
    let x = 0, y = 0, z = 0, r = 0;
    for (let k = a; k < b; k++) { x += K[k * 4]; y += K[k * 4 + 1]; z += K[k * 4 + 2]; }
    x /= b - a; y /= b - a; z /= b - a;
    for (let k = a; k < b; k++) { const dx = K[k * 4] - x, dy = K[k * 4 + 1] - y, dz = K[k * 4 + 2] - z, d = Math.sqrt(dx * dx + dy * dy + dz * dz) + K[k * 4 + 3]; if (d > r) r = d; }
    G[g * 4] = x; G[g * 4 + 1] = y; G[g * 4 + 2] = z; G[g * 4 + 3] = r;
  }
  kul.nk = nk; kul.ng = ng;
  return kul;
}
