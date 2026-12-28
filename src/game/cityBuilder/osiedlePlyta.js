// City builder — PŁYTA STREFY BEZ DRÓG: trawnik albo nawierzchnia dzielnicy z wyciętą jezdnią osiedla. Czysty JS, bez three i DOM.
//
// Pod jezdnią trawnika nie ma: sięga tylko pod chodnik, bo z daleka 6 cm odstępu to za mało, żeby dwie warstwy nie walczyły o ten sam piksel.
// Płyta jest pocięta kratką wysokości terenu, bo na jej liniach grunt się załamuje, a między węzłami jest na nich prosty: styki oczek nie mają
// szpar, choć sąsiednie oczka są pocięte różnie.
import { KRATKA } from './naTerenie.js';

const { oczko: OCZKO, przes: PRZES } = KRATKA, EPS = 1e-6;

/** Część wielokąta wypukłego `P` po lewej (`znak` 1) albo po prawej (−1) stronie prostej przez (ax, ay) o kierunku (dx, dy). */
export function polowa(P, ax, ay, dx, dy, znak) {
  const out = [], n = P.length;
  for (let i = 0; i < n; i++) {
    const p = P[i], q = P[(i + 1) % n], a = znak * (dx * (p[1] - ay) - dy * (p[0] - ax)), b = znak * (dx * (q[1] - ay) - dy * (q[0] - ax));
    if (a >= -EPS) out.push(p);
    if ((a > EPS && b < -EPS) || (a < -EPS && b > EPS)) { const t = a / (a - b); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
  }
  return out.length > 2 ? out : null;
}
/** `P` minus wypukły `H.p` (przeciwnie do zegara): kawałki wypukłe trafiają do `out`. */
function odejmij(P, H, out) {
  for (const [ax, ay, dx, dy] of H.boki) {
    const poza = polowa(P, ax, ay, dx, dy, -1);
    if (poza && pole2(poza) > 1e-3) out.push(poza);
    P = polowa(P, ax, ay, dx, dy, 1);
    if (!P) return;
  }
}
const pole2 = (P) => { let a = 0; for (let i = 1; i + 1 < P.length; i++) a += (P[i][0] - P[0][0]) * (P[i + 1][1] - P[0][1]) - (P[i][1] - P[0][1]) * (P[i + 1][0] - P[0][0]); return Math.abs(a); };

/**
 * `tr` — { pozycje: [x, y, …], indeksy } płyty (`naTrojkaty`), `dziury` — wypukłe wielokąty [[x, y], …]. Zwraca płytę w tym samym kształcie danych.
 */
export function plytaBezDrog(tr, dziury) {
  const { pozycje: V, indeksy: I } = tr, wOczku = new Map(), klucz = (i, j) => (i + 32768) * 65536 + (j + 32768), nr = (v) => Math.floor((v - PRZES) / OCZKO);
  for (const p0 of dziury) {
    let s = 0; for (let i = 0; i < p0.length; i++) { const a = p0[i], b = p0[(i + 1) % p0.length]; s += a[0] * b[1] - a[1] * b[0]; }
    if (Math.abs(s) < 0.02) continue;
    // długie boki pierwsze: poprzeczne cięcia zostają wtedy w środku drogi, a nie na trawniku
    const p = s > 0 ? p0 : [...p0].reverse(), boki = p.map((a, i) => { const b = p[(i + 1) % p.length], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.sqrt(dx * dx + dy * dy); return [a[0], a[1], dx / (l || 1), dy / (l || 1), l]; }).filter((b) => b[4] > 1e-4).sort((a, b) => b[4] - a[4]), H = { p, boki };
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const [x, y] of p) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    for (let i = nr(x0); i <= nr(x1); i++) for (let j = nr(y0); j <= nr(y1); j++) {
      const cx = PRZES + (i + 0.5) * OCZKO, cy = PRZES + (j + 0.5) * OCZKO;
      if (boki.some(([ax, ay, dx, dy]) => dx * (cy - ay) - dy * (cx - ax) < -(Math.abs(dx) + Math.abs(dy)) * OCZKO / 2)) continue;
      const k = klucz(i, j); if (wOczku.has(k)) wOczku.get(k).push(H); else wOczku.set(k, [H]);
    }
  }
  const xy = [], idx = [], wierz = new Map();
  const w = (p) => { const k = (Math.round(p[0] * 200) + 2 ** 25) * 2 ** 26 + Math.round(p[1] * 200) + 2 ** 25; let n = wierz.get(k); if (n === undefined) { n = xy.length / 2; xy.push(p[0], p[1]); wierz.set(k, n); } return n; };
  const wydaj = (P) => { const n = P.map(w); for (let i = 1; i + 1 < n.length; i++) if (n[0] !== n[i] && n[i] !== n[i + 1] && n[0] !== n[i + 1]) idx.push(n[0], n[i], n[i + 1]); };
  const zDziurami = (P, lista) => { let K = [P]; for (const H of lista) { const N = []; for (const q of K) odejmij(q, H, N); K = N; if (!K.length) return; } for (const q of K) wydaj(q); };
  for (let t = 0; t < I.length; t += 3) {
    let T = [[V[2 * I[t]], V[2 * I[t] + 1]], [V[2 * I[t + 1]], V[2 * I[t + 1] + 1]], [V[2 * I[t + 2]], V[2 * I[t + 2] + 1]]];
    if ((T[1][0] - T[0][0]) * (T[2][1] - T[0][1]) - (T[1][1] - T[0][1]) * (T[2][0] - T[0][0]) < 0) T = [T[0], T[2], T[1]];
    // pasy poziome, w nich oczka
    for (let j = nr(Math.min(T[0][1], T[1][1], T[2][1])), j1 = nr(Math.max(T[0][1], T[1][1], T[2][1])); j <= j1; j++) {
      let P = polowa(T, 0, PRZES + j * OCZKO, 1, 0, 1); if (P) P = polowa(P, 0, PRZES + (j + 1) * OCZKO, 1, 0, -1);
      if (!P) continue;
      let a = Infinity, b = -Infinity; for (const q of P) { if (q[0] < a) a = q[0]; if (q[0] > b) b = q[0]; }
      for (let i = nr(a), i1 = nr(b); i <= i1 && P; i++) {
        const x1 = PRZES + (i + 1) * OCZKO, Q = polowa(P, x1, 0, 0, 1, 1);
        P = polowa(P, x1, 0, 0, 1, -1);
        if (!Q || pole2(Q) < 1e-3) continue;
        const H = wOczku.get(klucz(i, j));
        if (H) zDziurami(Q, H); else wydaj(Q);
      }
    }
  }
  return { pozycje: Float64Array.from(xy), indeksy: Uint32Array.from(idx) };
}
