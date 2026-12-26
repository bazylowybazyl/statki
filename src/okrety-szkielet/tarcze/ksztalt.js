// NOWA GRA — KSZTAŁT TARCZY 3D (moduł czysty: bez three, DOM i okna; rdzeń i obraz liczą z tej samej tablicy).
//
// Tarcza to zamknięta powierzchnia otulająca bryłę okrętu z odstępem (`odstep`) — trójwymiarowy odpowiednik dawnego
// obrysu r(θ) z `shieldSystem.js` (tam: biny kątowe wokół środka sprite'a, ta sama krzywa dla gry i czaszy). Tu:
//  • PRZESTRZEŃ ŚCIŚNIĘTA: punkt ramy M (q) → q' = (q − c) / e, c — środek pudła mapy wysokości, e — połowy wymiarów
//    + odstęp. Okręt wydłużony (Atlas 1704 × 600 × 376) jest w niej prawie kulą, więc kierunki rozkładają się równo
//    i dziób / rufa nie gubią rozdzielczości;
//  • PROMIEŃ PO KIERUNKU R'(u') w MAPIE SZEŚCIANU: 6 ścian × N × N binów (+ pas jednego binu z kierunkami sąsiednich
//    ścian — interpolacja dwuliniowa bez szwów); wartość binu = najdalsze wyjście promienia ze środka z sumy kul
//    o promieniu `odstep` wokół próbek kadłuba (góra i dół kolumn mapy wysokości, burty co ≤ 0,8 · odstęp), potem
//    domknięcie (max z sąsiadów) i trzy przejścia wygładzenia — jak dylatacja i wygładzenie binów dawnego obrysu;
//  • ZAWIERANIE: |q'| ≤ R'(q' / |q'|); WEJŚCIE ODCINKA (`wejscieOdcinka`): odcinek a → b, którego początek leży POZA
//    polem — pierwszy punkt wewnątrz (marsz po cięciwie kuli-obwiedni i bisekcja, wzór `getEntityShieldRayEnter`);
//    początek wewnątrz (pocisk z własnego pola, pocisk po przelocie przez dziurę) — brak wejścia.
// BINY = też siatka nagrzewania przebicia (`tarcza.js`): bin kierunku punktu (`binKierunku`) i środki binów na
// powierzchni (`srodkiBinow`, rama M).
// Budowa raz na mapę wysokości modelu (pamięć `WeakMap` po `d.mapa` — warianty szkieletu dzielą mapę); w workerze
// i na stronie z tych samych danych → ta sama tablica (test). Koszt ~10–40 ms na model.

/** Strojenie kształtu. `bok` — biny na bok ściany sześcianu. */
export const KSZTALT_TARCZY = Object.freeze({
  bok: 24,
  // odstęp pola od kadłuba [j.]: 0,06 × połowa największego wymiaru + 12 (jak dawne `pad` = 1,6 · heks + 0,06 · r),
  // w granicach odstepMin…odstepMax (górna × komórka mapy / 4 j.: okręt z rzadką mapą jest wiele razy większy)
  odstepUdzial: 0.06, odstepStaly: 12, odstepMin: 24, odstepMax: 54,
  probka: 0.8,          // odstęp próbek kadłuba ≤ probka × odstęp
  wygladzenie: 3,       // przejścia wygładzenia binów (po domknięciu)
  // MARSZ po cięciwie (wejście odcinka): krok ≤ marszKrok × odstęp DŁUGOŚCI ŚWIATA (rama M) — krok w przestrzeni
  // ścieśnionej rozciągał się wzdłuż długiej osi (Atlas: do ~0,9 × odstępu) i odcinek po skosie przeskakiwał cienki
  // fragment pola; marszMax — bezpiecznik (cięciwa obwiedni Atlasa ~2,3 tys. j. = ~110 kroków)
  marszKrok: 0.4,
  marszMax: 160,
  bisekcja: 12
});

const _cache = new WeakMap();

// --------------------------------------------------------------------------------------------- mapa sześcianu

// ściana f = 2 · oś + (ujemna ? 1 : 0); u, v — dwie pozostałe osie (oś + 1, oś + 2 mod 3) / |składowa osi|
function kierunekTekselu(N, f, i, j, out) {
  const a = f >> 1, s = f & 1 ? -1 : 1;
  const u = -1 + (i - 0.5) * (2 / N), v = -1 + (j - 0.5) * (2 / N);
  out[a] = s; out[(a + 1) % 3] = u; out[(a + 2) % 3] = v;
  const l = Math.sqrt(1 + u * u + v * v);
  out[0] /= l; out[1] /= l; out[2] /= l;
  return out;
}

/**
 * Kształt tarczy dla danych modelu `d` (mapa wysokości `d.mapa`, obrys `d.obrys` — rama M). Wynik (zamrożony obiekt
 * z tablicami typowanymi): c, e, odstep, N, M (bok z pasem = N + 2), r (Float32Array 6·M·M — promień ścieśniony),
 * maxR, minR, nBinow (6·N²), srodki (Float32Array 3·nBinow — środki binów na powierzchni, rama M), polePowierzchni.
 */
export function ksztaltTarczy(d) {
  const klucz = d && d.mapa;
  if (!klucz) return null;
  let K = _cache.get(klucz);
  if (!K) { K = zbudujKsztalt(d.mapa, d.obrys); _cache.set(klucz, K); }
  return K;
}

function zbudujKsztalt(mapa, obrys) {
  const T = KSZTALT_TARCZY, N = T.bok, M = N + 2;
  const ob = obrys || { x0: mapa.x0, x1: mapa.x0 + mapa.W * mapa.cell, y0: mapa.y0, y1: mapa.y0 + mapa.H * mapa.cell, z0: -10, z1: 10 };
  const polMax = Math.max(ob.x1 - ob.x0, ob.y1 - ob.y0, ob.z1 - ob.z0) / 2;
  const pad = Math.min(T.odstepMax * mapa.cell / 4, Math.max(T.odstepMin, T.odstepUdzial * polMax + T.odstepStaly));
  const c = [(ob.x0 + ob.x1) / 2, (ob.y0 + ob.y1) / 2, (ob.z0 + ob.z1) / 2];
  const e = [(ob.x1 - ob.x0) / 2 + pad, (ob.y1 - ob.y0) / 2 + pad, (ob.z1 - ob.z0) / 2 + pad];
  // Wysoka wieża dowodzenia potrafi wynieść środek pudła ponad kadłub („Olimp” ma tam otwarty kanał lasera). Pole liczone z punktu
  // poza bryłą zapadało się w lej aż do niego, więc środek schodzi wtedy w połowę kadłuba pod sobą.
  const kol = Math.floor((c[1] - mapa.y0) / mapa.cell) * mapa.W + Math.floor((c[0] - mapa.x0) / mapa.cell), gora = mapa.top[kol], dol = mapa.bot[kol];
  if (Number.isFinite(gora) && Number.isFinite(dol) && (c[2] > gora || c[2] < dol)) {
    c[2] = (gora + dol) / 2;
    e[2] = Math.max(ob.z1 - c[2], c[2] - ob.z0) + pad;
  }

  // próbki kadłuba: bloki st × st komórek mapy — najwyższa góra i najniższy dół bloku w jego środku; burty (blok
  // z pustym sąsiadem) — punkty co ≤ krok w pionie
  const cell = mapa.cell, W = mapa.W, H = mapa.H, top = mapa.top, bot = mapa.bot;
  const krok = T.probka * pad;
  const st = Math.max(1, Math.floor(krok / cell));
  const BW = Math.ceil(W / st), BH = Math.ceil(H / st);
  const bTop = new Float64Array(BW * BH).fill(-Infinity), bBot = new Float64Array(BW * BH).fill(Infinity);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const k = y * W + x, t = top[k];
    if (!Number.isFinite(t)) continue;
    const b = Math.floor(y / st) * BW + Math.floor(x / st);
    if (t > bTop[b]) bTop[b] = t;
    if (bot[k] < bBot[b]) bBot[b] = bot[k];
  }
  const pts = [];
  for (let by = 0; by < BH; by++) for (let bx = 0; bx < BW; bx++) {
    const b = by * BW + bx;
    if (!(bTop[b] > -Infinity)) continue;
    const px = mapa.x0 + (Math.min(W, bx * st + st / 2)) * cell, py = mapa.y0 + (Math.min(H, by * st + st / 2)) * cell;
    pts.push(px, py, bTop[b], px, py, bBot[b]);
    let brzeg = false;
    for (let q = 0; q < 4 && !brzeg; q++) {
      const nx = bx + (q === 0 ? 1 : q === 1 ? -1 : 0), ny = by + (q === 2 ? 1 : q === 3 ? -1 : 0);
      if (nx < 0 || ny < 0 || nx >= BW || ny >= BH || !(bTop[ny * BW + nx] > -Infinity)) brzeg = true;
    }
    if (brzeg) {
      const h = bTop[b] - bBot[b], n = Math.ceil(h / krok);
      for (let s = 1; s < n; s++) pts.push(px, py, bBot[b] + h * s / n);
    }
  }
  const P = new Float64Array(pts), nP = P.length / 3;
  // względem środka
  for (let i = 0; i < nP; i++) { P[i * 3] -= c[0]; P[i * 3 + 1] -= c[1]; P[i * 3 + 2] -= c[2]; }

  // promień ścieśniony każdego tekselu (z pasem — kierunki sąsiednich ścian liczone wprost)
  const r = new Float32Array(6 * M * M);
  const pad2 = pad * pad, u = [0, 0, 0];
  for (let f = 0; f < 6; f++) for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
    kierunekTekselu(N, f, i, j, u);
    // kierunek rzeczywisty
    let dx = u[0] * e[0], dy = u[1] * e[1], dz = u[2] * e[2];
    const dl = Math.sqrt(dx * dx + dy * dy + dz * dz); dx /= dl; dy /= dl; dz /= dl;
    let R = 0;
    for (let p = 0; p < nP; p++) {
      const wx = P[p * 3], wy = P[p * 3 + 1], wz = P[p * 3 + 2];
      const a = wx * dx + wy * dy + wz * dz;
      if (a + pad <= R) continue;
      const q2 = wx * wx + wy * wy + wz * wz - a * a;
      if (q2 >= pad2) continue;
      const t = a + Math.sqrt(pad2 - q2);
      if (t > R) R = t;
    }
    // ścieśniony: |R·d / e|
    const sx = R * dx / e[0], sy = R * dy / e[1], sz = R * dz / e[2];
    r[(f * M + j) * M + i] = Math.sqrt(sx * sx + sy * sy + sz * sz);
  }
  // kierunki bez trafienia (wklęsłości przy środku) — z sąsiadów, w ostateczności 1
  wypelnijPuste(r, N, M);
  // domknięcie (max z sąsiadów 3 × 3) i wygładzenie — wnętrza ścian; pas odświeżany z sąsiedniej ściany po każdym
  const tmp = new Float32Array(r.length);
  przejscie(r, tmp, N, M, true); odswiezPas(r, N, M);
  for (let k = 0; k < T.wygladzenie; k++) { przejscie(r, tmp, N, M, false); odswiezPas(r, N, M); }

  const K = { c, e, odstep: pad, N, M, r, maxR: 0, minR: Infinity, nBinow: 6 * N * N, srodki: null, polePowierzchni: 0, nProbek: nP };
  // obwiednia: skan próbek gęstszych niż biny (dwuliniowa nie przekracza wartości tekseli, ale trzymamy zapas)
  for (let k = 0; k < r.length; k++) { if (r[k] > K.maxR) K.maxR = r[k]; if (r[k] < K.minR) K.minR = r[k]; }
  K.maxR *= 1.0001;
  // środki binów na powierzchni (rama M) i pole powierzchni (suma płatów binów)
  const S = new Float32Array(K.nBinow * 3);
  let pole = 0;
  for (let f = 0; f < 6; f++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const b = (f * N + j) * N + i;
    kierunekTekselu(N, f, i + 1, j + 1, u);
    const R = r[(f * M + j + 1) * M + i + 1];
    S[b * 3] = c[0] + u[0] * R * e[0]; S[b * 3 + 1] = c[1] + u[1] * R * e[1]; S[b * 3 + 2] = c[2] + u[2] * R * e[2];
  }
  // pole: siatka 4 × gęstsza po ścianach, trójkąty między punktami powierzchni
  {
    const G = N * 2, A = new Float64Array((G + 1) * (G + 1) * 3), q = [0, 0, 0];
    for (let f = 0; f < 6; f++) {
      const a = f >> 1, s = f & 1 ? -1 : 1;
      for (let j = 0; j <= G; j++) for (let i = 0; i <= G; i++) {
        q[a] = s; q[(a + 1) % 3] = -1 + 2 * i / G; q[(a + 2) % 3] = -1 + 2 * j / G;
        const l = Math.sqrt(q[0] * q[0] + q[1] * q[1] + q[2] * q[2]);
        const R = promienScisniety(K, q[0] / l, q[1] / l, q[2] / l);
        const o = (j * (G + 1) + i) * 3;
        for (let k = 0; k < 3; k++) A[o + k] = c[k] + q[k] / l * R * e[k];
      }
      for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
        const o00 = (j * (G + 1) + i) * 3, o10 = o00 + 3, o01 = o00 + (G + 1) * 3, o11 = o01 + 3;
        pole += poleTrojkata(A, o00, o10, o11) + poleTrojkata(A, o00, o11, o01);
      }
    }
  }
  K.srodki = S;
  K.polePowierzchni = pole;
  return Object.freeze(K);
}

function poleTrojkata(A, a, b, c) {
  const ux = A[b] - A[a], uy = A[b + 1] - A[a + 1], uz = A[b + 2] - A[a + 2];
  const vx = A[c] - A[a], vy = A[c + 1] - A[a + 1], vz = A[c + 2] - A[a + 2];
  const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
  return 0.5 * Math.sqrt(x * x + y * y + z * z);
}

function wypelnijPuste(r, N, M) {
  for (let it = 0; it < 8; it++) {
    let puste = 0;
    for (let f = 0; f < 6; f++) for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
      const k = (f * M + j) * M + i;
      if (r[k] > 0) continue;
      let m = 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const ii = i + di, jj = j + dj;
        if (ii < 0 || jj < 0 || ii >= M || jj >= M) continue;
        const v = r[(f * M + jj) * M + ii]; if (v > m) m = v;
      }
      if (m > 0) r[k] = m; else puste++;
    }
    if (!puste) return;
  }
  for (let k = 0; k < r.length; k++) if (!(r[k] > 0)) r[k] = 1;
}

// jedno przejście 3 × 3 na wnętrzach ścian (pas — sąsiednie ściany): max (domknięcie) albo wagi 1-2-1
function przejscie(r, tmp, N, M, maks) {
  tmp.set(r);
  for (let f = 0; f < 6; f++) for (let j = 1; j <= N; j++) for (let i = 1; i <= N; i++) {
    const k = (f * M + j) * M + i;
    if (maks) {
      let m = 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const v = r[k + dj * M + di]; if (v > m) m = v; }
      tmp[k] = m;
    } else {
      let s = 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const w = (di === 0 ? 2 : 1) * (dj === 0 ? 2 : 1);
        s += r[k + dj * M + di] * w;
      }
      tmp[k] = s / 16;
    }
  }
  r.set(tmp);
}

// pas tekseli każdej ściany = wartość najbliższego binu wnętrza ściany, w którą wskazuje kierunek tekselu
function odswiezPas(r, N, M) {
  const u = [0, 0, 0];
  for (let f = 0; f < 6; f++) for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
    if (i > 0 && j > 0 && i <= N && j <= N) continue;
    kierunekTekselu(N, f, i, j, u);
    const b = binWnetrza(N, u[0], u[1], u[2]);
    const fb = (b / (N * N)) | 0, rest = b - fb * N * N, jb = (rest / N) | 0, ib = rest - jb * N;
    r[(f * M + j) * M + i] = r[(fb * M + jb + 1) * M + ib + 1];
  }
}

// najbliższy bin wnętrza dla kierunku (dowolna długość)
function binWnetrza(N, x, y, z) {
  const ax = Math.abs(x), ay = Math.abs(y), az = Math.abs(z);
  let a, m;
  if (ax >= ay && ax >= az) { a = 0; m = ax; } else if (ay >= az) { a = 1; m = ay; } else { a = 2; m = az; }
  const p = a === 0 ? x : a === 1 ? y : z;
  const f = a * 2 + (p < 0 ? 1 : 0);
  const uu = (a === 0 ? y : a === 1 ? z : x) / m, vv = (a === 0 ? z : a === 1 ? x : y) / m;
  let i = Math.floor((uu + 1) * 0.5 * N), j = Math.floor((vv + 1) * 0.5 * N);
  if (i < 0) i = 0; else if (i >= N) i = N - 1;
  if (j < 0) j = 0; else if (j >= N) j = N - 1;
  return (f * N + j) * N + i;
}

/** Promień ścieśniony R'(kierunek ścieśniony; dowolna długość, ≠ 0) — dwuliniowo z tekseli ściany (z pasem). */
export function promienScisniety(K, x, y, z) {
  const N = K.N, M = K.M, r = K.r;
  const ax = Math.abs(x), ay = Math.abs(y), az = Math.abs(z);
  let a, m;
  if (ax >= ay && ax >= az) { a = 0; m = ax; } else if (ay >= az) { a = 1; m = ay; } else { a = 2; m = az; }
  if (!(m > 0)) return K.minR;
  const p = a === 0 ? x : a === 1 ? y : z;
  const f = a * 2 + (p < 0 ? 1 : 0);
  const uu = (a === 0 ? y : a === 1 ? z : x) / m, vv = (a === 0 ? z : a === 1 ? x : y) / m;
  // współrzędna tekselu: środek tekselu i (z pasem) leży w u = −1 + (i − 0,5)·2/N
  let fx = (uu + 1) * 0.5 * N + 0.5, fy = (vv + 1) * 0.5 * N + 0.5;
  if (fx > N + 0.999) fx = N + 0.999; if (fy > N + 0.999) fy = N + 0.999;
  if (fx < 0) fx = 0; if (fy < 0) fy = 0;
  const i0 = fx | 0, j0 = fy | 0, tx = fx - i0, ty = fy - j0;
  const o = (f * M + j0) * M + i0;
  const a0 = r[o] + (r[o + 1] - r[o]) * tx, a1 = r[o + M] + (r[o + M + 1] - r[o + M]) * tx;
  return a0 + (a1 - a0) * ty;
}

/** Bin kierunku punktu ramy M (siatka nagrzewania). */
export function binPunktu(K, x, y, z) {
  return binWnetrza(K.N, (x - K.c[0]) / K.e[0], (y - K.c[1]) / K.e[1], (z - K.c[2]) / K.e[2]);
}

/** Funkcja pola w punkcie ramy M: |q'| − R'(q') (< 0 — wewnątrz pola; jednostki ścieśnione). */
export function polePunktu(K, x, y, z) {
  const sx = (x - K.c[0]) / K.e[0], sy = (y - K.c[1]) / K.e[1], sz = (z - K.c[2]) / K.e[2];
  const l = Math.sqrt(sx * sx + sy * sy + sz * sz);
  if (l < 1e-9) return -K.minR;
  return l - promienScisniety(K, sx, sy, sz);
}

/** Punkt ramy M wewnątrz pola. */
export function wewnatrz(K, x, y, z) { return polePunktu(K, x, y, z) <= 0; }

/**
 * Punkt powierzchni pola w kierunku (dx, dy, dz) ramy M ze środka `c` (dowolna długość) → out [x, y, z] (rama M).
 */
export function punktPowierzchni(K, dx, dy, dz, out) {
  const sx = dx / K.e[0], sy = dy / K.e[1], sz = dz / K.e[2];
  const l = Math.sqrt(sx * sx + sy * sy + sz * sz) || 1;
  const R = promienScisniety(K, sx, sy, sz) / l;
  out[0] = K.c[0] + sx * R * K.e[0]; out[1] = K.c[1] + sy * R * K.e[1]; out[2] = K.c[2] + sz * R * K.e[2];
  return out;
}

/** Normalna pola w punkcie ramy M (gradient funkcji pola różnicami — rama M, jednostkowa) → out. */
export function normalnaPola(K, x, y, z, out) {
  const h = 0.5;
  const gx = (polePunktu(K, x + h, y, z) - polePunktu(K, x - h, y, z));
  const gy = (polePunktu(K, x, y + h, z) - polePunktu(K, x, y - h, z));
  const gz = (polePunktu(K, x, y, z + h) - polePunktu(K, x, y, z - h));
  const l = Math.sqrt(gx * gx + gy * gy + gz * gz);
  if (l > 1e-12) { out[0] = gx / l; out[1] = gy / l; out[2] = gz / l; }
  else { const dx = x - K.c[0], dy = y - K.c[1], dz = z - K.c[2], m = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1; out[0] = dx / m; out[1] = dy / m; out[2] = dz / m; }
  return out;
}

/** Ślizg iskry po polu: odstęp od pola [j.], hamowanie [1/s], próbka gradientu (przestrzeń ścieśniona). */
export const ISKRA_POLA = Object.freeze({ nadPolem: 1.5, opor: 2, probka: 0.05 });

/**
 * KROK ISKRY sunącej po polu — lustro CPU kernela iskier (`_buildSparks` w `tarczaDawna3D.js`), dla testów. `p`, `v`
 * (rama M) zmieniane w miejscu. Iskra wraca na pole WZDŁUŻ jego prawdziwej normalnej (gradient, nie normalna elipsoidy)
 * i zachowuje prędkość. Dociąganie po promieniu ze środka okrętu zabierało iskry do środka: na płaskim polu promień idzie
 * prawie wzdłuż powierzchni, więc każda poprawka o ułamek jednostki przesuwała iskrę o kilka, i to w każdej klatce.
 */
export function krokIskryPola(K, p, v, dt) {
  const I = ISKRA_POLA, q = [0, 0, 0], g = [0, 0, 0];
  for (let i = 0; i < 3; i++) { p[i] += v[i] * dt; q[i] = (p[i] - K.c[i]) / K.e[i]; }
  const l = Math.sqrt(q[0] * q[0] + q[1] * q[1] + q[2] * q[2]) || 1e-4;
  for (let i = 0; i < 3; i++) {
    const s = q[i];
    q[i] = s + I.probka; const a = promienScisniety(K, q[0], q[1], q[2]);
    q[i] = s - I.probka; const b = promienScisniety(K, q[0], q[1], q[2]);
    q[i] = s; g[i] = (s / l - (a - b) / (2 * I.probka)) / K.e[i];
  }
  const gl = Math.sqrt(g[0] * g[0] + g[1] * g[1] + g[2] * g[2]) || 1e-6;
  const od = (l - promienScisniety(K, q[0], q[1], q[2])) / gl - I.nadPolem;
  const vl = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]), vn = (v[0] * g[0] + v[1] * g[1] + v[2] * g[2]) / gl;
  for (let i = 0; i < 3; i++) { p[i] -= g[i] / gl * od; v[i] -= g[i] / gl * vn; }
  const k = vl * Math.exp(-dt * I.opor) / Math.max(1e-3, Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]));
  v[0] *= k; v[1] *= k; v[2] *= k;
}

/** Kierunki próbkowania płata pola i długość jego zapisu: osie styczne u, w (rama M), potem [zasięg, a, b] na kierunek. */
export const AZYMUTY_PLATA = 8, PLAT_POLA = 6 + 3 * AZYMUTY_PLATA;

/**
 * PŁAT POLA wokół punktu powierzchni (rama M, normalna jednostkowa): jak głęboko pole opada pod płaszczyznę styczną,
 * gdy odchodzi się o g od punktu — h(g) = a·g² + b·g⁴ w ośmiu kierunkach (dopasowane w połowie i na końcu zasięgu).
 * Zasięg kierunku kończy się tam, gdzie pole opada (dalej jest już druga strona okrętu) albo wznosi się średnio o więcej
 * niż 0,6 drogi.
 * Obraz prowadzi po tym rozbryzgi: pole jest długie i płaskie, kula o promieniu „odległość od środka” wchodzi w kadłub.
 */
export function platPola(K, x, y, z, nx, ny, nz, zasieg, out) {
  let ux = Math.abs(nz) < 0.9 ? ny : 0, uy = Math.abs(nz) < 0.9 ? -nx : nz, uz = Math.abs(nz) < 0.9 ? 0 : -ny;
  const l = Math.sqrt(ux * ux + uy * uy + uz * uz); ux /= l; uy /= l; uz /= l;
  const wx = ny * uz - nz * uy, wy = nz * ux - nx * uz, wz = nx * uy - ny * ux;
  out[0] = ux; out[1] = uy; out[2] = uz; out[3] = wx; out[4] = wy; out[5] = wz;
  for (let i = 0; i < AZYMUTY_PLATA; i++) {
    const k = i * 2 * Math.PI / AZYMUTY_PLATA, c = Math.cos(k), s = Math.sin(k);
    const tx = ux * c + wx * s, ty = uy * c + wy * s, tz = uz * c + wz * s;
    let G = zasieg;
    for (let n = 0; n < 8; n++) {
      const h = 0.6 * G, px = x + tx * G, py = y + ty * G, pz = z + tz * G;
      if (polePunktu(K, px - nx * h, py - ny * h, pz - nz * h) <= 0 && polePunktu(K, px + nx * h, py + ny * h, pz + nz * h) > 0) break;
      G *= 0.75;
    }
    let h1 = 0, h2 = 0;
    for (let p = 1; p <= 2; p++) {
      const g = G * p / 2, px = x + tx * g, py = y + ty * g, pz = z + tz * g;
      let a = -0.6 * g, b = 0.6 * g;             // a — nad polem, b — pod nim
      for (let n = 0; n < 10; n++) {
        const h = (a + b) / 2;
        if (polePunktu(K, px - nx * h, py - ny * h, pz - nz * h) > 0) a = h; else b = h;
      }
      if (p === 1) h1 = (a + b) / 2; else h2 = (a + b) / 2;
    }
    const o = 6 + 3 * i, A = (16 * h1 - h2) / (3 * G * G);
    out[o] = G; out[o + 1] = A; out[o + 2] = (h2 - A * G * G) / (G * G * G * G);
  }
  return out;
}

/** Płat w kierunku stycznym s → out [zasięg, a, b]: pole leży a·g² + b·g⁴ pod płaszczyzną styczną (między azymutami liniowo). */
export function wzdluzPlata(P, sx, sy, sz, out) {
  const k = Math.atan2(sx * P[3] + sy * P[4] + sz * P[5], sx * P[0] + sy * P[1] + sz * P[2]) / (2 * Math.PI) * AZYMUTY_PLATA;
  const d = Math.floor(k), f = k - d, i = 6 + 3 * ((d + AZYMUTY_PLATA) % AZYMUTY_PLATA), j = 6 + 3 * ((d + 1 + AZYMUTY_PLATA) % AZYMUTY_PLATA);
  for (let n = 0; n < 3; n++) out[n] = P[i + n] + (P[j + n] - P[i + n]) * f;
  out[0] = Math.min(P[i], P[j]);
  return out;
}

/**
 * Wejście odcinka a → b (rama M) w pole: ułamek u ∈ [0, 1] pierwszego punktu wewnątrz albo −1 (pudło, odcinek
 * zaczyna się wewnątrz pola). Wygodne API (testy, rzadkie wywołania); gorąca ścieżka — `wejscieOdcinkaT`.
 */
export function wejscieOdcinka(K, ax, ay, az, bx, by, bz) {
  const s = _seg1;
  s[0] = ax; s[1] = ay; s[2] = az; s[3] = bx; s[4] = by; s[5] = bz;
  return wejscieOdcinkaT(K, s) ? s[6] : -1;
}
const _seg1 = new Float64Array(7);

/**
 * Wejście odcinka BEZ ALOKACJI (walka: odcinek pocisku na krok): seg = Float64Array(7) — [ax, ay, az, bx, by, bz]
 * (rama M) na wejściu, seg[6] = u na wyjściu. Zwraca true, gdy odcinek wchodzi w pole (V8 pakuje liczby przekazywane
 * do funkcji i z niej zwracane w obiekty — stąd tablica).
 */
export function wejscieOdcinkaT(K, seg) {
  seg[6] = -1;
  const ax = seg[0], ay = seg[1], az = seg[2], bx = seg[3], by = seg[4], bz = seg[5];
  const e0 = K.e[0], e1 = K.e[1], e2 = K.e[2];
  const px = (ax - K.c[0]) / e0, py = (ay - K.c[1]) / e1, pz = (az - K.c[2]) / e2;
  const dx = (bx - ax) / e0, dy = (by - ay) / e1, dz = (bz - az) / e2;
  // cięciwa kuli-obwiedni (ścieśnionej) w parametrze u
  const dd = dx * dx + dy * dy + dz * dz;
  if (dd < 1e-18) return false;
  const R = K.maxR, pd = px * dx + py * dy + pz * dz, pp = px * px + py * py + pz * pz;
  const disc = pd * pd - dd * (pp - R * R);
  if (disc <= 0) return false;
  const sq = Math.sqrt(disc);
  let u0 = (-pd - sq) / dd, u1 = (-pd + sq) / dd;
  if (u1 < 0 || u0 > 1) return false;
  // początek odcinka wewnątrz pola — nie wejście (pocisk z własnego pola, po przelocie przez dziurę)
  if (pp < R * R && (_sp[0] = px, _sp[1] = py, _sp[2] = pz, wewnatrzS(K))) return false;
  if (u0 < 0) u0 = 0; if (u1 > 1) u1 = 1;
  if ((_sp[0] = px + dx * u0, _sp[1] = py + dy * u0, _sp[2] = pz + dz * u0, wewnatrzS(K))) { seg[6] = u0; return true; }
  const wx = bx - ax, wy = by - ay, wz = bz - az;
  const span = u1 - u0, dlugSwiat = Math.sqrt(wx * wx + wy * wy + wz * wz) * span;
  const T = KSZTALT_TARCZY;
  const n = Math.min(T.marszMax, Math.max(6, Math.ceil(dlugSwiat / (T.marszKrok * K.odstep))));
  const du = span / n;
  let prev = u0;
  for (let s = 1; s <= n; s++) {
    const u = u0 + du * s;
    if ((_sp[0] = px + dx * u, _sp[1] = py + dy * u, _sp[2] = pz + dz * u, wewnatrzS(K))) {
      let lo = prev, hi = u;
      for (let k = 0; k < T.bisekcja; k++) {
        const m = (lo + hi) * 0.5;
        if ((_sp[0] = px + dx * m, _sp[1] = py + dy * m, _sp[2] = pz + dz * m, wewnatrzS(K))) hi = m; else lo = m;
      }
      { seg[6] = hi; return true; }
    }
    prev = u;
  }
  return false;
}

// Punkt przestrzeni ścieśnionej wewnątrz pola — wynik logiczny i odczyt tekseli w miejscu: gorąca ścieżka testu odcinka
// (marsz i bisekcja) bez liczb zmiennoprzecinkowych zwracanych z funkcji (V8 pakuje je w obiekty — alokacja na wywołanie).
// Ta sama arytmetyka co `promienScisniety` (test pilnuje zgodności). Punkt w `_sp` (tablica typowana — bez pakowania
// argumentów liczbowych).
const _sp = new Float64Array(3);
function wewnatrzS(K) {
  const x = _sp[0], y = _sp[1], z = _sp[2];
  const l2 = x * x + y * y + z * z;
  if (l2 < 1e-18) return true;
  const N = K.N, M = K.M, r = K.r;
  const ax = Math.abs(x), ay = Math.abs(y), az = Math.abs(z);
  let a = 2, m = az, p = z, uu = x, vv = y;
  if (ax >= ay && ax >= az) { a = 0; m = ax; p = x; uu = y; vv = z; } else if (ay >= az) { a = 1; m = ay; p = y; uu = z; vv = x; }
  const f = a * 2 + (p < 0 ? 1 : 0);
  let fx = (uu / m + 1) * 0.5 * N + 0.5, fy = (vv / m + 1) * 0.5 * N + 0.5;
  if (fx > N + 0.999) fx = N + 0.999; if (fy > N + 0.999) fy = N + 0.999;
  if (fx < 0) fx = 0; if (fy < 0) fy = 0;
  const i0 = fx | 0, j0 = fy | 0, tx = fx - i0, ty = fy - j0;
  const o = (f * M + j0) * M + i0;
  const a0 = r[o] + (r[o + 1] - r[o]) * tx, a1 = r[o + M] + (r[o + M + 1] - r[o + M]) * tx;
  const R = a0 + (a1 - a0) * ty;
  return l2 <= R * R;
}
