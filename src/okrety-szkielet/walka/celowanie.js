// NOWA GRA (krok 3) — MATEMATYKA CELOWANIA (moduł czysty: bez three, DOM i okna; rdzeń i strona).
//
// - `wyprzedzenie` — punkt celowania z wyprzedzeniem w 3D (jak `leadAim3D`, `src/game/weapons3D.js`: cel względem
//   strzelca, prędkość względna, prędkość pocisku → najmniejszy dodatni czas spotkania; bez rozwiązania — czas prostego
//   lotu); pocisk dziedziczy 100% prędkości strzelca, więc liczy się prędkość WZGLĘDNA.
// - `liniaPrzezKadlub` — czy odcinek przechodzi przez własny kadłub (mapa wysokości modelu w ramie P0 — wzór
//   `dema/miasto-lot/strzelanie.js`, decyzja użytkownika 2026-12-06: „uzbrojenie na górze strzelało w cele pod okrętem —
//   przez kadłub”).
// - `celKursora` — strona: promień kursora (układ fizyki) w okręty lustra po ich mapach wysokości (rama M): pierwszy
//   okręt na promieniu i punkt na jego powierzchni (rama M — cel jedzie z okrętem). Tylko odczyt lustra.

/** Linia ognia: próbki co `krok` j. nad prostokątem mapy, od `odLufy` j. za wylotem; ± `zapas` od powierzchni. */
export const LINIA_OGNIA = Object.freeze({ krok: 3, zapas: 1, odLufy: 2 });

/**
 * Wyprzedzenie: p — cel względem strzelca, v — prędkość celu względem strzelca, s — prędkość pocisku. out ← [x, y, z, t]
 * (punkt celowania względem strzelca, czas lotu). maxT — górna granica czasu [s].
 */
export function wyprzedzenie(px, py, pz, vx, vy, vz, s, out, maxT = 3) {
  _wp[0] = px; _wp[1] = py; _wp[2] = pz; _wp[3] = vx; _wp[4] = vy; _wp[5] = vz; _wp[6] = s;
  return wyprzedzenieT(_wp, out, maxT);
}
const _wp = new Float64Array(7);
/**
 * `wyprzedzenie` z wejściem w tablicy E = [px, py, pz, vx, vy, vz, s] — gorące pętle (bez liczb w argumentach). `maxT`
 * podawany zawsze: TurboFan nie wkleja funkcji z parametrem domyślnym, a wywołanie niewklejone pakowało liczby (pętla wież).
 */
export function wyprzedzenieT(E, out, maxT) {
  const px = E[0], py = E[1], pz = E[2], vx = E[3], vy = E[4], vz = E[5], s = E[6];
  const a = vx * vx + vy * vy + vz * vz - s * s, b = 2 * (px * vx + py * vy + pz * vz), c = px * px + py * py + pz * pz;
  let t = -1;
  if (Math.abs(a) < 1e-9) { if (Math.abs(b) > 1e-9) t = -c / b; }
  else {
    const D = b * b - 4 * a * c;
    if (D >= 0) {
      const q = Math.sqrt(D), t1 = (-b - q) / (2 * a), t2 = (-b + q) / (2 * a);
      t = t1 > 0 && t2 > 0 ? Math.min(t1, t2) : Math.max(t1, t2);
    }
  }
  if (!(t > 0)) t = s > 0 ? Math.sqrt(c) / s : 0;
  // AGENT: Math.min trzyma czas jako double. Przy warunkowym przypisaniu całkowitego
  // maxT V8 pakował ułamkowy czas lotu na stercie w każdej celującej wieży.
  t = Math.min(t, maxT);
  out[0] = px + vx * t; out[1] = py + vy * t; out[2] = pz + vz * t; out[3] = t;
  return out;
}

/**
 * Czy odcinek A → B (rama P0 okrętu — ta sama co mapa `M` = `d.mapa`) przechodzi przez kadłub: komórka pusta (top
 * −Infinity) wolna, punkt między spodem a górą (± zapas) — kadłub.
 */
export function liniaPrzezKadlub(M, ax, ay, az, bx, by, bz, krok = LINIA_OGNIA.krok, zapas = LINIA_OGNIA.zapas, odLufy = LINIA_OGNIA.odLufy) {
  _la[0] = ax; _la[1] = ay; _la[2] = az; _lb[0] = bx; _lb[1] = by; _lb[2] = bz;
  return liniaOgniaZajeta(M, _la, _lb, krok, zapas, odLufy);
}
const _la = new Float64Array(3), _lb = new Float64Array(3);

/**
 * `liniaPrzezKadlub` z punktami w tablicach A, B (rama P0) — dla gorących pętli: liczby nie idą argumentami (wywołanie
 * niewklejone przez kompilator pakuje każdy argument-liczbę na stercie).
 */
export function liniaOgniaZajeta(M, A, B, krok = LINIA_OGNIA.krok, zapas = LINIA_OGNIA.zapas, odLufy = LINIA_OGNIA.odLufy) {
  const ax = A[0], ay = A[1], az = A[2];
  const dx = B[0] - ax, dy = B[1] - ay, dz = B[2] - az;
  const L = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (L < 1e-6) return false;
  let t0 = Math.min(1, odLufy / L), t1 = 1;
  const X1 = M.x0 + (M.W - 1) * M.cell, Y1 = M.y0 + (M.H - 1) * M.cell;
  for (let os = 0; os < 2; os++) {
    const a = os ? ay : ax, d = os ? dy : dx, lo = os ? M.y0 : M.x0, hi = os ? Y1 : X1;
    if (Math.abs(d) < 1e-9) { if (a < lo || a > hi) return false; continue; }
    let ta = (lo - a) / d, tb = (hi - a) / d;
    if (ta > tb) { const q = ta; ta = tb; tb = q; }
    if (ta > t0) t0 = ta;
    if (tb < t1) t1 = tb;
  }
  if (t0 > t1) return false;
  const n = Math.max(1, Math.ceil(((t1 - t0) * L) * 4 / (krok * M.cell)));      // krok jest pod mapę co 4 j., rzadsza ma dłuższy
  for (let i = 0; i <= n; i++) {
    const t = t0 + ((t1 - t0) * i) / n;
    const ix = Math.round((ax + dx * t - M.x0) / M.cell), iy = Math.round((ay + dy * t - M.y0) / M.cell);
    if (ix < 0 || iy < 0 || ix >= M.W || iy >= M.H) continue;
    const p = iy * M.W + ix;
    const g = M.top[p];
    if (!(g > -Infinity)) continue;
    const z = az + dz * t;
    if (z > M.bot[p] - zapas && z < g + zapas) return true;
  }
  return false;
}

const _o = [0, 0, 0], _w = [0, 0, 0], _lo = [0, 0, 0], _hi = [0, 0, 0], _dd = [0, 0, 0];
const _wynik = { okret: null, id: -1, t: 0, lokalny: [0, 0, 0], swiat: [0, 0, 0] };

/**
 * Promień kursora (o, d — układ fizyki, d jednostkowy) w okręty sceny (lustro): marsz po mapie wysokości każdego okrętu
 * (rama M) w jego pudle; pierwszy punkt między spodem a górą. Wynik { okret (obiekt okrętu), id, t, lokalny [rama M],
 * swiat [fizyka] } albo null — JEDEN obiekt modułu (bez alokacji na klatkę; nie trzymaj go po kolejnym wywołaniu). pomin — okręt pominięty (gracz celuje „przez” siebie).
 */
export function celKursora(okrety, ox, oy, oz, dx, dy, dz, pomin = null, tMax = 2e5) {
  let best = null, bestT = tMax;
  const lo = _lo, hi = _hi, oo = _o, dd = _dd;
  for (const ok of okrety) {
    if (ok === pomin) continue;
    const m = ok.model, R = m.ramaM.R, M = ok.d.mapa, ob = ok.d.obrys;
    m.doRamy(ox, oy, oz, _o);
    const lx = R[0] * dx + R[3] * dy + R[6] * dz, ly = R[1] * dx + R[4] * dy + R[7] * dz, lz = R[2] * dx + R[5] * dy + R[8] * dz;
    // przedział parametru w pudle obrysu (rama M)
    let t0 = 0, t1 = bestT, pusto = false;
    lo[0] = ob.x0; lo[1] = ob.y0; lo[2] = ob.z0; hi[0] = ob.x1; hi[1] = ob.y1; hi[2] = ob.z1; dd[0] = lx; dd[1] = ly; dd[2] = lz;
    for (let q = 0; q < 3 && !pusto; q++) {
      if (Math.abs(dd[q]) < 1e-12) { if (oo[q] < lo[q] || oo[q] > hi[q]) pusto = true; continue; }
      let ta = (lo[q] - oo[q]) / dd[q], tb = (hi[q] - oo[q]) / dd[q];
      if (ta > tb) { const s = ta; ta = tb; tb = s; }
      if (ta > t0) t0 = ta; if (tb < t1) t1 = tb;
      if (t0 > t1) pusto = true;
    }
    if (pusto) continue;
    const krok = M.cell * 0.5, n = Math.min(4000, Math.ceil((t1 - t0) / krok) + 1);
    for (let i = 0; i <= n; i++) {
      const t = t0 + (t1 - t0) * i / n;
      const x = oo[0] + lx * t, y = oo[1] + ly * t, z = oo[2] + lz * t;
      const ix = Math.round((x - M.x0) / M.cell), iy = Math.round((y - M.y0) / M.cell);
      if (ix < 0 || iy < 0 || ix >= M.W || iy >= M.H) continue;
      const c = iy * M.W + ix, g = M.top[c];
      if (!(g > -Infinity)) continue;
      if (z <= g + 0.5 && z >= M.bot[c] - 0.5) {
        if (t < bestT) {
          bestT = t; best = _wynik; best.okret = ok; best.id = ok.id; best.t = t;
          best.lokalny[0] = x; best.lokalny[1] = y; best.lokalny[2] = z;
          best.swiat[0] = ox + dx * t; best.swiat[1] = oy + dy * t; best.swiat[2] = oz + dz * t;
        }
        break;
      }
    }
  }
  return best;
}

/** Punkt w ramie M okrętu → świat (fizyka) do `out`. */
export function punktOkretu(ok, lokalny, out = _w) { return ok.model.zRamy(lokalny[0], lokalny[1], lokalny[2], out); }
