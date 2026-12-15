// NOWA GRA — PŁYTKI TARCZY 3D (moduł czysty: bez three i GPU; obraz `shieldPool3D.js` wgrywa wynik raz na model).
//
// Dawna pula (`shieldPool.js`) kładła płytki-heksy na siatce w płaszczyźnie gry (czasza nad obrysem r(θ)). Tu pole jest
// zamkniętą powierzchnią 3D (`src/okrety-szkielet/tarcze/ksztalt.js` — ta sama tablica, którą rdzeń testuje trafienia),
// więc płytki pochodzą z TRZECH PŁASKICH SIATEK HEKSÓW (osie x, y, z ramy M; każda dla obu zwrotów): punkt siatki
// rzutowany wzdłuż osi na powierzchnię pola po swojej stronie środka; płytka zostaje, gdy ta oś DOMINUJE w normalnej pola
// (pokład i dno — siatka osi z, burty — y, dziób i rufa — x). Czysty plaster miodu na dużych płaszczyznach, szew między
// obszarami na zaokrągleniach pola (płytki obu siatek zachodzą tam na siebie — przy polu widocznym tylko w miejscu
// trafienia to nie przeszkadza). Narożniki płytki też rzutowane na powierzchnię — sąsiednie płytki dzielą narożniki.
// Odstęp siatki dobrany do pola powierzchni tak, żeby płytek było ~`udzialPuli` × pojemność slotu.
//
// REKORD PŁYTKI (`PLYTKA_VEC4` × vec4 = 32 liczby): [środek xyz, bin przebicia], [normalna xyz, ziarno 0…1],
// 6 × [narożnik xyz, w] — w pierwszego narożnika: współrzędna CZOŁA ROZRUCHU t (0 — szczyt pola, 1 — dno; kąt od osi +z
// w przestrzeni ścieśnionej / π), reszta 0. Rama M okrętu (małe liczby).
// SĄSIEDZI (`sasiedziPlytek`): do 6 najbliższych płytek w 3D (rozrzut kierunków w płaszczyźnie stycznej) — siatka fali,
// ciała miękkiego i rozpływu energii dawnej puli (`shieldPool.js`) na polu 3D; szwy obszarów osi łączą się sąsiedztwem.
import { wewnatrz, normalnaPola, binPunktu } from '../../okrety-szkielet/tarcze/ksztalt.js';

export const PLYTKA_VEC4 = 8;
export const PLYTKA_FLOAT = PLYTKA_VEC4 * 4;
const SQ3 = Math.sqrt(3);

/** Strojenie siatek płytek. */
export const PLYTKI_TARCZY = Object.freeze({
  udzialPuli: 0.9,       // docelowa liczba płytek / pojemność slotu
  dominacja: 1.0,        // oś zostaje, gdy |n_oś| ≥ dominacja × max(|n| pozostałych)
  bisekcja: 18,
  szew: 0.6              // × odstęp: płytki różnych osi bliżej niż to — zostaje lepiej dopasowana
});

// punkt powierzchni na prostej (b = u, c = v, oś a od środka w stronę s): t ∈ [0, tMax] — wewnątrz przy t = 0 wymagane
function rzut(K, a, s, u, v, out) {
  const b = (a + 1) % 3, c = (a + 2) % 3;
  out[b] = u; out[c] = v; out[a] = K.c[a];
  if (!wewnatrz(K, out[0], out[1], out[2])) return false;
  let lo = 0, hi = K.e[a] * K.maxR * 1.05;
  for (let k = 0; k < PLYTKI_TARCZY.bisekcja; k++) {
    const m = (lo + hi) * 0.5;
    out[a] = K.c[a] + s * m;
    if (wewnatrz(K, out[0], out[1], out[2])) lo = m; else hi = m;
  }
  out[a] = K.c[a] + s * lo;
  return true;
}

function hash(i) {
  let t = (i * 0x9e3779b1 + 0x7f4a7c15) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function siatka(K, h, out, cap, dom = null) {
  const P = [0, 0, 0], n = [0, 0, 0], q = [0, 0, 0];
  const Rh = h / SQ3, dyRow = h * SQ3 / 2;
  let ile = 0;
  for (let a = 0; a < 3; a++) {
    const b = (a + 1) % 3, c = (a + 2) % 3;
    const ub0 = K.c[b] - K.e[b] * K.maxR, ub1 = K.c[b] + K.e[b] * K.maxR;
    const vc0 = K.c[c] - K.e[c] * K.maxR, vc1 = K.c[c] + K.e[c] * K.maxR;
    const nj = Math.ceil((vc1 - vc0) / dyRow) + 1, ni = Math.ceil((ub1 - ub0) / h) + 2;
    for (const s of [1, -1]) {
      for (let j = 0; j < nj; j++) {
        const v = vc0 + j * dyRow;
        for (let i = 0; i < ni; i++) {
          const u = ub0 + (i + (j & 1 ? 0.5 : 0)) * h;
          if (!rzut(K, a, s, u, v, P)) continue;
          normalnaPola(K, P[0], P[1], P[2], n);
          const na = n[a] * s, nb = Math.abs(n[b]), nc = Math.abs(n[c]);
          if (!(na > 0) || na < PLYTKI_TARCZY.dominacja * Math.max(nb, nc)) continue;
          // remis osi (|n_a| = |n_b|) — płytka tylko z osi o mniejszym indeksie
          if ((na === nb && b < a) || (na === nc && c < a)) continue;
          if (dom && ile < cap) { dom[ile * 2] = na / Math.max(nb, nc, 1e-9); dom[ile * 2 + 1] = a; }
          if (out && ile < cap) {
            const o = ile * PLYTKA_FLOAT;
            out[o] = P[0]; out[o + 1] = P[1]; out[o + 2] = P[2]; out[o + 3] = binPunktu(K, P[0], P[1], P[2]);
            out[o + 4] = n[0]; out[o + 5] = n[1]; out[o + 6] = n[2]; out[o + 7] = hash(ile * 7 + a * 131 + (s > 0 ? 0 : 17));
            for (let k = 0; k < 6; k++) {
              const ang = Math.PI / 6 + k * Math.PI / 3;
              const cu = u + Rh * Math.cos(ang), cv = v + Rh * Math.sin(ang);
              const oc = o + 8 + k * 4;
              const ok = rzut(K, a, s, cu, cv, q);
              if (ok && (q[0] - P[0]) ** 2 + (q[1] - P[1]) ** 2 + (q[2] - P[2]) ** 2 < 4.84 * Rh * Rh) { out[oc] = q[0]; out[oc + 1] = q[1]; out[oc + 2] = q[2]; }
              else {
                // narożnik poza polem (brzeg obszaru osi): płaszczyzna styczna płytki
                const du = cu - u, dv = cv - v;
                q[b] = cu; q[c] = cv; q[a] = P[a] - (n[b] * du + n[c] * dv) / n[a];
                out[oc] = q[0]; out[oc + 1] = q[1]; out[oc + 2] = q[2];
              }
              out[oc + 3] = 0;
            }
            // czoło rozruchu: kąt od szczytu pola w przestrzeni ścieśnionej
            { const qx = (P[0] - K.c[0]) / K.e[0], qy = (P[1] - K.c[1]) / K.e[1], qz = (P[2] - K.c[2]) / K.e[2];
              const ql = Math.sqrt(qx * qx + qy * qy + qz * qz) || 1;
              out[o + 11] = Math.acos(Math.max(-1, Math.min(1, qz / ql))) / Math.PI; }
          }
          ile++;
        }
      }
    }
  }
  return ile;
}

/**
 * Płytki pola kształtu K (`ksztaltTarczy`) dla slotu o pojemności cap → { n, h, dane: Float32Array(cap × PLYTKA_FLOAT) }.
 * Deterministyczne (te same dane → te same płytki).
 */
export function plytkiTarczy(K, cap) {
  const cel = Math.max(16, Math.floor(cap * PLYTKI_TARCZY.udzialPuli));
  let h = Math.sqrt(K.polePowierzchni / (cel * SQ3 / 2));
  // dwa przebiegi liczenia: odstęp z pola powierzchni → poprawka z liczby płytek
  for (let it = 0; it < 3; it++) {
    const n = siatka(K, h, null, 0);
    if (n <= cap && n >= cel * 0.85) break;
    h *= Math.sqrt(n / cel);
  }
  let n = siatka(K, h, null, 0);
  while (n > cap) { h *= 1.03; n = siatka(K, h, null, 0); }
  const surowe = new Float32Array(n * PLYTKA_FLOAT), dom = new Float32Array(n * 2);
  siatka(K, h, surowe, n, dom);
  // SZEW obszarów osi: płytki dwóch siatek nakładają się na zaokrągleniu (dwie płytki prawie w jednym miejscu — podwójny
  // rysunek i podwójna sprężyna). Z pary płytek RÓŻNYCH osi bliżej niż `szew` × h zostaje ta, której oś lepiej pasuje do
  // normalnej (większy stosunek |n_oś| / max(pozostałe)); remis — mniejszy indeks.
  const zostaje = szewOsi(surowe, dom, n, h);
  const dane = new Float32Array(cap * PLYTKA_FLOAT);
  let m = 0;
  for (let i = 0; i < n && m < cap; i++) {
    if (!zostaje[i]) continue;
    dane.set(surowe.subarray(i * PLYTKA_FLOAT, (i + 1) * PLYTKA_FLOAT), m * PLYTKA_FLOAT);
    m++;
  }
  return { n: m, h, dane, usunieteNaSzwie: n - m };
}

function szewOsi(D, dom, n, h) {
  const zostaje = new Uint8Array(n).fill(1);
  const kom = h * PLYTKI_TARCZY.szew, R2 = kom * kom, F = PLYTKA_FLOAT;
  const mapa = new Map(), klucz = (x, y, z) => (x * 73856093) ^ (y * 19349663) ^ (z * 83492791);
  for (let i = 0; i < n; i++) {
    const k = klucz(Math.floor(D[i * F] / kom), Math.floor(D[i * F + 1] / kom), Math.floor(D[i * F + 2] / kom));
    let l = mapa.get(k); if (!l) { l = []; mapa.set(k, l); } l.push(i);
  }
  for (let i = 0; i < n; i++) {
    if (!zostaje[i]) continue;
    const x = D[i * F], y = D[i * F + 1], z = D[i * F + 2], ix = Math.floor(x / kom), iy = Math.floor(y / kom), iz = Math.floor(z / kom);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
      const l = mapa.get(klucz(ix + a, iy + b, iz + c));
      if (!l) continue;
      for (const j of l) {
        if (j === i || !zostaje[j] || dom[j * 2 + 1] === dom[i * 2 + 1]) continue;
        const dx = D[j * F] - x, dy = D[j * F + 1] - y, dz = D[j * F + 2] - z;
        if (dx * dx + dy * dy + dz * dz >= R2) continue;
        const wygrywaI = dom[i * 2] > dom[j * 2] || (dom[i * 2] === dom[j * 2] && i < j);
        if (wygrywaI) zostaje[j] = 0; else { zostaje[i] = 0; break; }
      }
      if (!zostaje[i]) break;
    }
  }
  return zostaje;
}

/**
 * Sąsiedzi płytek (dane z `plytkiTarczy`, n płytek, odstęp h) → Int32Array(cap × 6): indeksy w modelu, −1 — brak. Do 6
 * najbliższych w promieniu 1,45 h, kierunki w płaszczyźnie stycznej płytki rozstawione co najmniej o 35° (siatka
 * heksów: 6 sąsiadów co 60°; na szwach obszarów osi — najbliższe płytki drugiej siatki). Deterministyczne.
 */
export function sasiedziPlytek(dane, n, h, cap = n) {
  const out = new Int32Array(cap * 6).fill(-1);
  const kom = h * 1.45, R2 = kom * kom, F = PLYTKA_FLOAT;
  const mapa = new Map();
  const klucz = (ix, iy, iz) => (ix * 73856093) ^ (iy * 19349663) ^ (iz * 83492791);
  for (let i = 0; i < n; i++) {
    const o = i * F, k = klucz(Math.floor(dane[o] / kom), Math.floor(dane[o + 1] / kom), Math.floor(dane[o + 2] / kom));
    let l = mapa.get(k); if (!l) { l = []; mapa.set(k, l); } l.push(i);
  }
  const kand = [], cosMin = Math.cos(35 * Math.PI / 180);
  for (let i = 0; i < n; i++) {
    const o = i * F, x = dane[o], y = dane[o + 1], z = dane[o + 2], nx = dane[o + 4], ny = dane[o + 5], nz = dane[o + 6];
    const ix = Math.floor(x / kom), iy = Math.floor(y / kom), iz = Math.floor(z / kom);
    kand.length = 0;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
      const l = mapa.get(klucz(ix + a, iy + b, iz + c));
      if (l) for (const j of l) {
        if (j === i) continue;
        const q = j * F, dx = dane[q] - x, dy = dane[q + 1] - y, dz = dane[q + 2] - z, d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < R2 && d2 > 1e-6) kand.push(d2, j);
      }
    }
    // najbliższe najpierw (pary d², j), remis — mniejszy indeks
    const idx = []; for (let q = 0; q < kand.length; q += 2) idx.push(q);
    idx.sort((p, r) => kand[p] - kand[r] || kand[p + 1] - kand[r + 1]);
    const kier = []; let m = 0;
    for (const q of idx) {
      if (m >= 6) break;
      const j = kand[q + 1], p = j * F;
      let dx = dane[p] - x, dy = dane[p + 1] - y, dz = dane[p + 2] - z;
      const dn = dx * nx + dy * ny + dz * nz; dx -= dn * nx; dy -= dn * ny; dz -= dn * nz;
      const l = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (!(l > 1e-6)) continue;
      dx /= l; dy /= l; dz /= l;
      let blisko = false;
      for (let t = 0; t < kier.length; t += 3) if (kier[t] * dx + kier[t + 1] * dy + kier[t + 2] * dz > cosMin) { blisko = true; break; }
      if (blisko) continue;
      kier.push(dx, dy, dz);
      out[i * 6 + m++] = j;
    }
  }
  return out;
}
