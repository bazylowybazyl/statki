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
// 6 × [narożnik xyz, 0]. Rama M okrętu (małe liczby).
import { wewnatrz, normalnaPola, binPunktu } from '../../okrety-szkielet/tarcze/ksztalt.js';

export const PLYTKA_VEC4 = 8;
export const PLYTKA_FLOAT = PLYTKA_VEC4 * 4;
const SQ3 = Math.sqrt(3);

/** Strojenie siatek płytek. */
export const PLYTKI_TARCZY = Object.freeze({
  udzialPuli: 0.9,       // docelowa liczba płytek / pojemność slotu
  dominacja: 1.0,        // oś zostaje, gdy |n_oś| ≥ dominacja × max(|n| pozostałych)
  bisekcja: 18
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

function siatka(K, h, out, cap) {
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
  const dane = new Float32Array(cap * PLYTKA_FLOAT);
  siatka(K, h, dane, cap);
  return { n, h, dane };
}
