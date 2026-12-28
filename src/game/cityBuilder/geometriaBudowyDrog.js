// City builder — GEOMETRIA DROGI W BUDOWIE (2026-12-27, ocena użytkownika: „obecna nie umie zrobic ukosa drogi”). Droga
// kładziona przez drony to TA SAMA siatka, która zostanie po budowie: różnica gruntu „z drogą” minus grunt „bez niej”
// (`gruntMiasta` + dodatki, ronda, mosty). Ukos, naroża skrzyżowania, krawężnik i chodnik zgadzają się od pierwszej
// klatki, a podmiana na gotowy grunt niczego nie przesuwa.
//
// Każdy wierzchołek dostaje położenie na OSI zadania: `s` — długość wzdłuż osi (czoło kładzenia to linia s = const,
// prostopadła do osi także na łuku: kierunek osi zmienia się między wierzchołkami łamanej płynnie), `w` — bok jako część
// szerokości drogi w tym miejscu (−1 … 1, dalej wyspa ronda i przejścia na starej drodze). Czysty JS (przeglądarka i Node), bez three, DOM i Math.random; wynik zależy
// tylko od wejścia.
import { R } from '../cityPlan/grunt/przekroje.js';

/** Stałe [m]: krok tabeli szerokości, najdłuższy bok trójkąta, dopuszczalne wygięcie s na boku, uniesienie nad starą drogą, najdalszy bok poza pasem (naroża), o ile belka dronu wychodzi poza pas. */
export const GEOMETRIA_BUDOWY = Object.freeze({ krok: 2, bok: 30, bokTerenu: 6, nadTerenem: 0.03, wygiecie: 0.12, nadStara: 0.17, zejscie: 6, zapas: 45, maksSkos: 60, wygladz: 3, maksBelka: 6 });

// ------------------------------------------------------------------------------------------------ oś

/**
 * Oś zadania z łamanej `p` [[x, y, z]]: długości, kierunki w wierzchołkach (dwusieczna sąsiednich odcinków).
 * `zamknieta` — pierścień ronda (ostatni punkt = pierwszy). `wysokosc(x, y)` — wysokość miasta [m]: `z` punktu jest względem
 * niej; odcinek w gruncie idzie po terenie, most i tunel — prosto między końcami.
 */
export function osBudowy(p, zamknieta = false, wysokosc = null) {
  const q = [];
  for (const a of p) { const o = q[q.length - 1]; if (!o || Math.abs(o[0] - a[0]) + Math.abs(o[1] - a[1]) > 1e-3) q.push([a[0], a[1], a[2] || 0]); }
  const n = q.length, cum = new Float64Array(n), dx = new Float64Array(Math.max(1, n - 1)), dy = new Float64Array(Math.max(1, n - 1));
  for (let i = 1; i < n; i++) {
    const x = q[i][0] - q[i - 1][0], y = q[i][1] - q[i - 1][1], l = Math.sqrt(x * x + y * y);
    cum[i] = cum[i - 1] + l; dx[i - 1] = x / l; dy[i - 1] = y / l;
  }
  const tx = new Float64Array(n), ty = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let a = i - 1, b = i;
    if (a < 0) a = zamknieta ? n - 2 : 0;
    if (b > n - 2) b = zamknieta ? 0 : Math.max(0, n - 2);
    const x = (dx[a] ?? 1) + (dx[b] ?? 1), y = (dy[a] ?? 0) + (dy[b] ?? 0), l = Math.sqrt(x * x + y * y) || 1;
    tx[i] = x / l; ty[i] = y / l;
  }
  const za = new Float64Array(n);
  for (let i = 0; i < n; i++) za[i] = q[i][2] + (wysokosc ? wysokosc(q[i][0], q[i][1]) : 0);
  return { p: q, n, cum, L: cum[n - 1] || 0, tx, ty, za, wysokosc, zamknieta };
}

/** Punkt osi w `s` (poza końcami — przedłużenie; pierścień — w koło): out [x, y, z, kierunek x, kierunek y]. */
export function punktOsi(o, s, out = [0, 0, 0, 1, 0]) {
  const { p, cum, n, L, za } = o;
  if (n < 2) { out[0] = p[0][0]; out[1] = p[0][1]; out[2] = za[0]; out[3] = 1; out[4] = 0; return out; }
  if (o.zamknieta) s = ((s % L) + L) % L;
  let lo = 1, hi = n - 1;
  while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < s) lo = m + 1; else hi = m; }
  const i = lo, l = cum[i] - cum[i - 1] || 1, u = (s - cum[i - 1]) / l, v = u < 0 ? 0 : u > 1 ? 1 : u;
  out[0] = p[i - 1][0] + (p[i][0] - p[i - 1][0]) * u;
  out[1] = p[i - 1][1] + (p[i][1] - p[i - 1][1]) * u;
  out[2] = o.wysokosc && Math.abs(p[i - 1][2]) < 0.05 && Math.abs(p[i][2]) < 0.05 ? o.wysokosc(out[0], out[1]) : za[i - 1] + (za[i] - za[i - 1]) * v;
  const x = o.tx[i - 1] + (o.tx[i] - o.tx[i - 1]) * v, y = o.ty[i - 1] + (o.ty[i] - o.ty[i - 1]) * v, d = Math.sqrt(x * x + y * y) || 1;
  out[3] = x / d; out[4] = y / d;
  return out;
}

/**
 * Położenie punktu (x, y) względem osi: out [s, bok (+ w lewo od kierunku)]. Szuka odcinka, na którym punkt leży na
 * prostopadłej do kierunku osi; poza końcami — przedłużenie skrajnego kierunku. `sTu` — podpowiedź (pierścień: s ciągłe).
 */
export function rzutNaOs(o, x, y, out = [0, 0], sTu = null, sObok = sTu) {
  const { p, cum, tx, ty, n } = o;
  let bs = 0, bb = 0, best = Infinity, i0 = 1, i1 = n - 1;
  // długa oś z podpowiedzią (punkty jednego trójkąta): tylko odcinki w pobliżu `sTu`; pusty wynik — cała oś
  if (sTu !== null && n > 40) {
    const s = o.zamknieta ? ((sTu % o.L) + o.L) % o.L : sTu, Z = Math.max(60, o.L * 0.12);
    if (!o.zamknieta || (s > Z && s < o.L - Z)) { while (i0 < n - 1 && cum[i0] < s - Z) i0++; while (i1 > i0 && cum[i1 - 1] > s + Z) i1--; }
  }
  for (let i = i0; i <= i1; i++) {
    const ax = p[i - 1][0], ay = p[i - 1][1], ex = p[i][0] - ax, ey = p[i][1] - ay, l = cum[i] - cum[i - 1];
    // f(u) = (P − C(u)) · T(u) — zero to prostopadła; na krótkim odcinku łuku dwa kroki Newtona wystarczają
    const f = (u) => (x - ax - ex * u) * (tx[i - 1] + (tx[i] - tx[i - 1]) * u) + (y - ay - ey * u) * (ty[i - 1] + (ty[i] - ty[i - 1]) * u);
    let f0 = f(0), f1 = f(1), u;
    if (f0 >= 0 && f1 <= 0) {
      let a = 0, b = 1; u = f0 - f1 > 1e-12 ? f0 / (f0 - f1) : 0.5;
      for (let k = 0; k < 12; k++) { const v = f(u); if (Math.abs(v) < 1e-4) break; if (v > 0) { a = u; f0 = v; } else { b = u; f1 = v; } u = a + (b - a) * (f0 - f1 > 1e-12 ? Math.min(0.95, Math.max(0.05, f0 / (f0 - f1))) : 0.5); }
    } else if (!o.zamknieta && i === 1 && f0 < 0) u = f0 / l;
    else if (!o.zamknieta && i === n - 1 && f1 > 0) u = 1 + f1 / l;
    else continue;
    const cx = ax + ex * u, cy = ay + ey * u, d = (x - cx) * (x - cx) + (y - cy) * (y - cy);
    if (d < best) {
      best = d; bs = cum[i - 1] + u * l;
      const v = u < 0 ? 0 : u > 1 ? 1 : u, kx = tx[i - 1] + (tx[i] - tx[i - 1]) * v, ky = ty[i - 1] + (ty[i] - ty[i - 1]) * v;
      bb = (kx * (y - cy) - ky * (x - cx)) >= 0 ? Math.sqrt(d) : -Math.sqrt(d);
    }
  }
  if (best === Infinity && (i0 > 1 || i1 < n - 1)) return rzutNaOs(o, x, y, out, null, sTu);
  if (best === Infinity) {
    // wnętrze ciasnego zakrętu za środkiem krzywizny — najbliższy wierzchołek
    for (let i = 0; i < n; i++) { const d = (x - p[i][0]) ** 2 + (y - p[i][1]) ** 2; if (d < best) { best = d; bs = cum[i]; bb = (tx[i] * (y - p[i][1]) - ty[i] * (x - p[i][0])) >= 0 ? Math.sqrt(d) : -Math.sqrt(d); } }
  }
  if (sObok !== null && o.zamknieta) bs += Math.round((sObok - bs) / o.L) * o.L;
  out[0] = bs; out[1] = bb;
  return out;
}

/** Oś pierścienia ronda `r` ({ x, y, a, b, obrot }) od kąta `phi0`, przeciwnie do zegara; `z(x, y)` — wysokość. */
export function osRonda(r, phi0 = 0, z = () => 0) {
  const n = 96, c = Math.cos(r.obrot || 0), s = Math.sin(r.obrot || 0), p = [];
  for (let i = 0; i <= n; i++) {
    const f = phi0 + ((i % n) / n) * 2 * Math.PI, lx = r.a * Math.cos(f), ly = r.b * Math.sin(f);
    const x = r.x + lx * c - ly * s, y = r.y + lx * s + ly * c;
    p.push([x, y, z(x, y)]);
  }
  return p;
}

// ------------------------------------------------------------------------------------------------ różnica gruntu

const POMIN = new Set([R.teren, R.woda]);
/** Klucz trójkąta: wierzchołki z dokładnością 5 cm (pion 1 cm) i rodzaj; kolejność bez znaczenia. */
function klucz(k, a, b, c) {
  const P = k.pozycje, w = (i) => `${Math.round((P[3 * i] + k.ox) * 20)},${Math.round((P[3 * i + 1] + k.oy) * 20)},${Math.round(P[3 * i + 2] * 100)}`;
  let x = w(a), y = w(b), z = w(c), t;
  if (x > y) { t = x; x = y; y = t; } if (y > z) { t = y; y = z; z = t; } if (x > y) { t = x; x = y; y = t; }
  return `${x}|${y}|${z}#${k.pow[4 * a]}`;
}
/** Poziome trójkąty starego gruntu w kratce: pytanie „co leży w (x, y)” → [z wierzchu, rodzaj] albo null. */
class StaryGrunt {
  constructor(kawalki, pomin) {
    this.m = new Map(); this.K = 12;
    for (const k of kawalki) {
      const P = k.pozycje, I = k.indeksy;
      for (let i = 0; i < I.length; i += 3) {
        const a = I[i], b = I[i + 1], c = I[i + 2], rodz = k.pow[4 * a];
        if (pomin.has(rodz) || k.normalne[3 * a + 2] < 0.5) continue;
        const t = [P[3 * a] + k.ox, P[3 * a + 1] + k.oy, P[3 * a + 2], P[3 * b] + k.ox, P[3 * b + 1] + k.oy, P[3 * b + 2], P[3 * c] + k.ox, P[3 * c + 1] + k.oy, P[3 * c + 2], rodz];
        const x0 = Math.floor(Math.min(t[0], t[3], t[6]) / 12), x1 = Math.floor(Math.max(t[0], t[3], t[6]) / 12), y0 = Math.floor(Math.min(t[1], t[4], t[7]) / 12), y1 = Math.floor(Math.max(t[1], t[4], t[7]) / 12);
        for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) { const q = (x + 4096) * 8192 + y + 4096; const l = this.m.get(q); if (l) l.push(t); else this.m.set(q, [t]); }
      }
    }
  }
  /** Czy (x, y) leży na trójkącie rodzaju `rodz` na wysokości `z` (± 3 cm); `rodz` −1 — na czymkolwiek. */
  jest(x, y, z, rodz) {
    const l = this.m.get((Math.floor(x / 12) + 4096) * 8192 + Math.floor(y / 12) + 4096);
    if (!l) return false;
    for (const t of l) {
      if (rodz >= 0 && t[9] !== rodz) continue;
      const d = (t[4] - t[7]) * (t[0] - t[6]) + (t[6] - t[3]) * (t[1] - t[7]);
      const u = ((t[4] - t[7]) * (x - t[6]) + (t[6] - t[3]) * (y - t[7])) / d, v = ((t[7] - t[1]) * (x - t[6]) + (t[0] - t[6]) * (y - t[7])) / d, w = 1 - u - v;
      if (u < -1e-3 || v < -1e-3 || w < -1e-3) continue;
      if (rodz < 0 || Math.abs(t[2] * u + t[5] * v + t[8] * w - z) < 0.03) return true;
    }
    return false;
  }
}

/** Odległość (x, y) od osi starych dróg `drogi` [[ax, ay, bx, by, pół szerokości]] minus ich pół szerokości. */
function odStarych(drogi, x, y) {
  let m = Infinity;
  for (const [ax, ay, bx, by, w] of drogi) {
    const ex = bx - ax, ey = by - ay, l = ex * ex + ey * ey || 1, u = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / l));
    const d = Math.sqrt((ax + ex * u - x) ** 2 + (ay + ey * u - y) ** 2) - w;
    if (d < m) m = d;
  }
  return m;
}

/**
 * SIATKA DROGI W BUDOWIE. `po` / `przed` — kawałki gruntu (`gruntMiasta(…).kawalki`, dodatki, mosty) z drogą i bez niej,
 * `wysokosc(x, y)` — teren pod miastem: płaskie kawałki kładą się na nim jak w `naTerenie.js` (kawałki `bezwzgledne` — mosty —
 * mają już swoją wysokość). `os` — `osBudowy`, `pol` — pół szerokości pasa drogi [m], `stare` — osie dróg, które już stoją [[ax, ay, bx, by, pół]].
 *
 * Wchodzi wszystko nowe w pasie drogi i w jej narożach; poza pasem tylko to, czego stary grunt tam nie ma (droga pocięta od
 * nowa przez skrzyżowanie nie jest „budowana”). Nad starą drogą siatka jest uniesiona o `nadStara` (stary krawężnik nie
 * wystaje z nowej jezdni do czasu podmiany), obok schodzi do swojej wysokości.
 *
 * Zwraca { v (liczba wierzchołków), pozycje, normalne, pow, noc, bud (s, w, farba, 0), indeksy, od, do, szer } albo null.
 * `szer` = { od, krok, n, d } — cztery liczby na przekrój: lewa połowa [od, do] i prawa [od, do] w metrach od osi.
 */
export function geometriaBudowyDrog({ po, przed, os, pol, stare = [], wysokosc = null, stale = GEOMETRIA_BUDOWY }) {
  const G = stale, stareK = new Set();
  for (const k of przed) for (let i = 0; i < k.indeksy.length; i += 3) stareK.add(klucz(k, k.indeksy[i], k.indeksy[i + 1], k.indeksy[i + 2]));
  const pod = new StaryGrunt(przed, POMIN);
  const pos = [], nor = [], pow = [], noc = [], bud = [], idx = [], e = [0, 0];
  let od = Infinity, dO = -Infinity;
  const zakres = os.zamknieta ? null : [-G.maksSkos, os.L + G.maksSkos];
  let bok2 = G.bok * G.bok;
  // robocza lista wierzchołków jednego trójkąta źródłowego: [x, y, z, nx, ny, nz, pow×4, noc×4, s, bok]
  let V = [], srodki = new Map(), sTu = 0;
  const lacz = (i, j) => {
    const kl = i < j ? i * 65536 + j : j * 65536 + i;
    let m = srodki.get(kl);
    if (m === undefined) {
      const a = V[i], b = V[j], q = new Array(16);
      for (let c = 0; c < 14; c++) q[c] = (a[c] + b[c]) / 2;
      rzutNaOs(os, q[0], q[1], e, sTu); q[14] = e[0]; q[15] = e[1];
      m = V.length; V.push(q); srodki.set(kl, m);
    }
    return m;
  };
  // bok do podziału: za długi albo s i bok na środku odbiegają od średniej końców (łuk) — zależy tylko od boku, więc
  // sąsiednie trójkąty dzielą wspólny bok tak samo (bez szczelin)
  const dlugi = (i, j) => {
    const a = V[i], b = V[j], l2 = (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
    if (l2 < 2.25) return 0;
    if (l2 > bok2) return l2;
    rzutNaOs(os, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, e, sTu);
    // daleko od osi (wyspa ronda) dokładność czoła nie jest potrzebna
    const w = G.wygiecie * (1 + Math.max(0, Math.min(Math.abs(a[15]), Math.abs(b[15])) - pol) * 0.6);
    return Math.abs(e[0] - (a[14] + b[14]) / 2) > w || Math.abs(e[1] - (a[15] + b[15]) / 2) > w ? l2 : 0;
  };
  const wyjscie = [];
  const dziel = (a, b, c, gl) => {
    const ab = dlugi(a, b), bc = dlugi(b, c), ca = dlugi(c, a), m = Math.max(ab, bc, ca);
    if (!m || gl > 9) { wyjscie.push(a, b, c); return; }
    if (m === ab) { const q = lacz(a, b); dziel(a, q, c, gl + 1); dziel(q, b, c, gl + 1); } else if (m === bc) { const q = lacz(b, c); dziel(a, b, q, gl + 1); dziel(a, q, c, gl + 1); } else { const q = lacz(c, a); dziel(a, b, q, gl + 1); dziel(q, b, c, gl + 1); }
  };
  for (const k of po) {
    const P = k.pozycje, N = k.normalne, W = k.pow, C = k.noc, teren = wysokosc && !k.bezwzgledne ? wysokosc : null;
    bok2 = teren ? G.bokTerenu * G.bokTerenu : G.bok * G.bok;
    for (let i = 0; i < k.indeksy.length; i += 3) {
      const t = [k.indeksy[i], k.indeksy[i + 1], k.indeksy[i + 2]], rodz = W[4 * t[0]];
      if (POMIN.has(rodz) || stareK.has(klucz(k, t[0], t[1], t[2]))) continue;
      const sx = (P[3 * t[0]] + P[3 * t[1]] + P[3 * t[2]]) / 3 + k.ox, sy = (P[3 * t[0] + 1] + P[3 * t[1] + 1] + P[3 * t[2] + 1]) / 3 + k.oy;
      rzutNaOs(os, sx, sy, e); sTu = e[0];
      V = []; srodki = new Map(); wyjscie.length = 0;
      for (const a of t) {
        const x = P[3 * a] + k.ox, y = P[3 * a + 1] + k.oy;
        rzutNaOs(os, x, y, e, sTu);
        V.push([x, y, P[3 * a + 2], N[3 * a], N[3 * a + 1], N[3 * a + 2], W[4 * a], W[4 * a + 1], W[4 * a + 2], W[4 * a + 3], C[4 * a], C[4 * a + 1], C[4 * a + 2], C[4 * a + 3], e[0], e[1]]);
      }
      dziel(0, 1, 2, 0);
      const nr = new Int32Array(V.length).fill(-1);
      for (let q = 0; q < wyjscie.length; q += 3) {
        const A = V[wyjscie[q]], B = V[wyjscie[q + 1]], D = V[wyjscie[q + 2]];
        const mx = (A[0] + B[0] + D[0]) / 3, my = (A[1] + B[1] + D[1]) / 3, ms = (A[14] + B[14] + D[14]) / 3, mb = Math.abs(A[15] + B[15] + D[15]) / 3;
        if (zakres && (ms < zakres[0] || ms > zakres[1])) continue;
        const wPasie = mb <= pol + 0.05 && (os.zamknieta || (ms > -pol && ms < os.L + pol));
        if (!wPasie && (mb > pol + G.zapas || (A[5] > 0.5 ? pod.jest(mx, my, (A[2] + B[2] + D[2]) / 3, rodz) : pod.jest(mx, my, 0, -1)))) continue;
        for (let r = 0; r < 3; r++) {
          const w = wyjscie[q + r], X = V[w];
          if (nr[w] < 0) {
            nr[w] = pos.length / 3;
            const o = stare.length ? odStarych(stare, X[0], X[1]) : Infinity, u = o >= G.zejscie ? 0 : o <= 0.5 ? 1 : 1 - (o - 0.5) / (G.zejscie - 0.5);
            const zT = teren ? teren(X[0], X[1]) + G.nadTerenem + (rodz === R.farba ? 0.03 : 0) : 0;
            pos.push(X[0], X[1], X[2] + zT + G.nadStara * u * u * (3 - 2 * u));
            if (teren && X[5] > 0.7) {
              const nx = X[3] - (teren(X[0] + 2, X[1]) - teren(X[0] - 2, X[1])) / 4, ny = X[4] - (teren(X[0], X[1] + 2) - teren(X[0], X[1] - 2)) / 4, l = Math.sqrt(nx * nx + ny * ny + 1);
              nor.push(nx / l, ny / l, 1 / l);
            } else nor.push(X[3], X[4], X[5]);
            pow.push(X[6], X[7], X[8], X[9]); noc.push(X[10], X[11], X[12], X[13]);
            bud.push(X[14], X[15], rodz === R.farba || rodz === R.kreska || rodz === R.zebra ? 1 : 0, 0);
            if (X[14] < od) od = X[14]; if (X[14] > dO) dO = X[14];
          }
          idx.push(nr[w]);
        }
      }
    }
  }
  if (!idx.length) return null;
  if (os.zamknieta) { od = 0; dO = os.L; for (let i = 0; i < bud.length; i += 4) bud[i] = Math.max(0, Math.min(os.L, bud[i])); }
  // tunel ma siatkę tylko przy wylotach (resztę rysuje inny moduł) — drony i tak przechodzą całą oś
  if (od > 0) od = 0;
  if (dO < os.L) dO = os.L;
  const szer = szerokosci(bud, idx, od, dO, G, pol + G.maksBelka);
  // bok wierzchołka jako część szerokości w tym przekroju (obrzeże placu, bieg pasów ducha)
  const p4 = [0, 0, 0, 0];
  for (let i = 0; i < bud.length; i += 4) { szerokoscW(szer, bud[i], p4); const b = bud[i + 1]; bud[i + 1] = b >= 0 ? b / Math.max(1, p4[1]) : -b / Math.min(-1, p4[2]); }
  return {
    v: pos.length / 3, pozycje: Float32Array.from(pos), normalne: Float32Array.from(nor), pow: Float32Array.from(pow), noc: Float32Array.from(noc),
    bud: Float32Array.from(bud), indeksy: Uint32Array.from(idx), od, do: dO, szer
  };
}

/** Tabela szerokości: co `krok` m zasięg nowej nawierzchni po obu stronach osi, wygładzona (belka dronu nie skacze). */
function szerokosci(bud, idx, od, dO, G, maks) {
  const n = Math.max(2, Math.ceil((dO - od) / G.krok) + 1), L1 = new Float32Array(n), P1 = new Float32Array(n);
  for (let i = 0; i < idx.length; i += 3) {
    let s0 = Infinity, s1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (let r = 0; r < 3; r++) { const s = bud[4 * idx[i + r]], b = bud[4 * idx[i + r] + 1]; if (s < s0) s0 = s; if (s > s1) s1 = s; if (b < b0) b0 = b; if (b > b1) b1 = b; }
    if (b0 > maks || b1 < -maks) continue;      // przejście dla pieszych na ramieniu starej drogi — poza belką
    b1 = Math.min(b1, maks); b0 = Math.max(b0, -maks);
    // długi trójkąt prosty: zasięg boku na całej długości (przekrój drogi jest stały), ukośny — przycięty wygładzeniem
    for (let j = Math.max(0, Math.floor((s0 - od) / G.krok)); j <= Math.min(n - 1, Math.ceil((s1 - od) / G.krok)); j++) { if (b1 > L1[j]) L1[j] = b1; if (b0 < P1[j]) P1[j] = b0; }
  }
  // przekrój bez siatki (nad tunelem): belka na szerokość pasa
  for (let j = 0; j < n; j++) if (L1[j] < 0.5 && P1[j] > -0.5) { L1[j] = maks - G.maksBelka; P1[j] = G.maksBelka - maks; }
  const gl = (T) => { let A = T; for (let k = 0; k < G.wygladz; k++) { const B = new Float32Array(n); for (let j = 0; j < n; j++) B[j] = (A[Math.max(0, j - 1)] + 2 * A[j] + A[Math.min(n - 1, j + 1)]) / 4; A = B; } return A; };
  const l = gl(L1), p = gl(P1), d = new Float32Array(n * 4);
  for (let j = 0; j < n; j++) { d[4 * j] = 0; d[4 * j + 1] = l[j]; d[4 * j + 2] = p[j]; d[4 * j + 3] = 0; }
  return { od, krok: G.krok, n, d };
}
/** Przekrój tabeli w `s` → out [lewa od, lewa do, prawa od, prawa do]. */
export function szerokoscW(T, s, out = [0, 0, 0, 0]) {
  const x = Math.max(0, Math.min(T.n - 1.0001, (s - T.od) / T.krok)), i = Math.floor(x), f = x - i;
  for (let k = 0; k < 4; k++) out[k] = T.d[4 * i + k] + (T.d[4 * i + 4 + k] - T.d[4 * i + k]) * f;
  return out;
}
