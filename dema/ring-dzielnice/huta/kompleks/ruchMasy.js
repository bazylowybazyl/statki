// HUTA — KOMPLEKS, RUNDA 2, ETAP 2: RUCH CIAŁ Z MASĄ W MAGAZYNIE WYROBÓW (czysty JS, bez three i DOM; bez alokacji).
//
// SPEC kompleksu § 8 pkt 2 i SPEC formowania § 12.1 B („nie jak na gumie”): każdy ruch suwnicy, podnośnika i przesuwu to
// ruch OD SPOCZYNKU DO SPOCZYNKU z ograniczoną prędkością, przyspieszeniem i zrywem, liczony ANALITYCZNIE w chwili t od
// początku (położenie, prędkość, przyspieszenie i zryw z tego samego wzoru — wzór: `dzielenie/lot.js`). Profil: RAMPA S5
// PRĘDKOŚCI — v(t) = V · S5(t / Ta) w rozpędzie, V w biegu ustalonym, V · (1 − S5) w hamowaniu (S5(u) = u³(6u² − 15u + 10)):
//   a_max = 1,875 V / Ta, |j|_max = 5,7735 V / Ta² (zryw ciągły, 0 na końcach ramp), droga rampy V · Ta / 2;
//   Ta = max(1,875 V / a_max, √(5,7735 V / j_max)); gdy 2 rampy nie mieszczą się w drodze D — V mniejsze (V · Ta(V) = D).
// Bez cofania (prędkość ≥ 0 na całym ruchu), prędkość względna 0 na obu końcach (chwyt i odłożenie w spoczynku).
// Plan: P = [V, Ta, Tc, T, D]. Ruch po prostej w płaszczyźnie (suwnica: most i wózek naraz) — `planLine` z granicami osi.

/** ∫₀ᵘ S5 = u⁶ − 3u⁵ + 2,5u⁴ (∫₀¹ = 1/2). */
const IS5 = (u) => u * u * u * u * (u * (u - 3) + 2.5);
const S5 = (u) => u * u * u * (u * (6 * u - 15) + 10);
const S5d = (u) => 30 * u * u * (u - 1) * (u - 1);
const S5dd = (u) => 60 * u * (2 * u * u - 3 * u + 1);
/** Szczyt S5' (u = 1/2) i |S5''| (u = 1/2 ± √3/6). */
export const S5_DMAX = 1.875;
export const S5_DDMAX = 5.773502691896258;

/** Czas rampy dla prędkości V przy granicach a, j. */
function rampTime(V, aMax, jMax) {
  const ta = S5_DMAX * V / aMax;
  const tj = Math.sqrt(S5_DDMAX * V / jMax);
  return ta > tj ? ta : tj;
}

/**
 * Plan ruchu od spoczynku do spoczynku na drodze D ≥ 0 (vMax, aMax, jMax > 0) → P (≥ 5): [V, Ta, Tc, T, D]. Zwraca T [s].
 * Bez alokacji.
 */
export function planRamp(D, vMax, aMax, jMax, P) {
  P[4] = D;
  if (D <= 1e-9) { P[0] = 0; P[1] = 0; P[2] = 0; P[3] = 0; return 0; }
  let V = vMax;
  let Ta = rampTime(V, aMax, jMax);
  if (V * Ta > D) {
    // V · Ta(V) rośnie z V — połowienie
    let lo = 0;
    let hi = vMax;
    for (let it = 0; it < 60; it++) {
      const m = 0.5 * (lo + hi);
      if (m * rampTime(m, aMax, jMax) > D) hi = m; else lo = m;
    }
    V = lo;
    Ta = rampTime(V, aMax, jMax);
    // dokładnie: Ta z V, a droga ramp = D (bieg ustalony 0)
    Ta = D / V;
  }
  const Tc = Math.max(0, (D - V * Ta) / V);
  P[0] = V; P[1] = Ta; P[2] = Tc; P[3] = 2 * Ta + Tc;
  return P[3];
}

/** Stan ruchu w chwili t od początku planu P: out = [s, v, a, j] (przed — 0, po T — D w spoczynku). Bez alokacji. */
export function evalRamp(P, t, out) {
  const V = P[0];
  const Ta = P[1];
  const Tc = P[2];
  const T = P[3];
  if (t <= 0 || T <= 0) { out[0] = 0; out[1] = 0; out[2] = 0; out[3] = 0; return out; }
  if (t >= T) { out[0] = P[4]; out[1] = 0; out[2] = 0; out[3] = 0; return out; }
  if (t < Ta) {
    const u = t / Ta;
    out[0] = V * Ta * IS5(u); out[1] = V * S5(u); out[2] = V * S5d(u) / Ta; out[3] = V * S5dd(u) / (Ta * Ta);
    return out;
  }
  if (t < Ta + Tc) {
    out[0] = 0.5 * V * Ta + V * (t - Ta); out[1] = V; out[2] = 0; out[3] = 0;
    return out;
  }
  const u = (t - Ta - Tc) / Ta;
  out[0] = 0.5 * V * Ta + V * Tc + V * Ta * (u - IS5(u));
  out[1] = V * (1 - S5(u)); out[2] = -V * S5d(u) / Ta; out[3] = -V * S5dd(u) / (Ta * Ta);
  return out;
}

/**
 * (bateria, etap 7a) HAMOWANIE od prędkości v0 > 0 do spoczynku na drodze D > 0 (pole kosza złomu łapie kawałek lecący
 * z tunelu PRZETOP): v(t) = v0 · (1 − S5(t / T)), T = 2D / v0 (droga hamowania = v0 · T / 2); a_max = 1,875 v0 / T,
 * |j|_max = 5,7735 v0 / T². Prędkość względna 0 na końcu, bez cofania, przyspieszenie 0 na początku i na końcu (zryw
 * ciągły — bez skoku siły pola w chwili chwytu). Plan: P = [v0, T, D]. Zwraca T [s]. Bez alokacji.
 */
export function planBrake(D, v0, P) {
  P[0] = v0; P[2] = D;
  P[1] = v0 > 1e-9 && D > 1e-9 ? 2 * D / v0 : 0;
  return P[1];
}
/** Stan hamowania w chwili t od chwytu: out = [s, v, a, j] (po T — D w spoczynku). Bez alokacji. */
export function evalBrake(P, t, out) {
  const v0 = P[0];
  const T = P[1];
  if (T <= 0 || t >= T) { out[0] = P[2]; out[1] = 0; out[2] = 0; out[3] = 0; return out; }
  if (t <= 0) { out[0] = 0; out[1] = v0; out[2] = 0; out[3] = 0; return out; }
  const u = t / T;
  out[0] = v0 * T * (u - IS5(u)); out[1] = v0 * (1 - S5(u)); out[2] = -v0 * S5d(u) / T; out[3] = -v0 * S5dd(u) / (T * T);
  return out;
}

/**
 * Ruch po prostej w płaszczyźnie z granicami osi (a — oś mostu, b — oś wózka): ruch (da, db) → plan na długości L
 * z granicami takimi, że każda oś mieści się w swoich (v, a, j osi ≤ granica osi). `lim` = [vA, aA, jA, vB, aB, jB].
 * P — plan (`planRamp`), P[5] = cos (oś a), P[6] = sin (oś b) kierunku. Zwraca T.
 */
export function planLine(da, db, lim, P) {
  const L = Math.sqrt(da * da + db * db);
  const ca = L > 1e-9 ? da / L : 1;
  const cb = L > 1e-9 ? db / L : 0;
  const fa = Math.abs(ca) > 1e-9 ? 1 / Math.abs(ca) : Infinity;
  const fb = Math.abs(cb) > 1e-9 ? 1 / Math.abs(cb) : Infinity;
  const v = Math.min(lim[0] * fa, lim[3] * fb);
  const a = Math.min(lim[1] * fa, lim[4] * fb);
  const j = Math.min(lim[2] * fa, lim[5] * fb);
  const T = planRamp(L, v, a, j, P);
  P[5] = ca; P[6] = cb;
  return T;
}
