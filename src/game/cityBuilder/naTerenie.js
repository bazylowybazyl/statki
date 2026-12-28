// City builder — PŁASKI KAWAŁEK GRUNTU NA PRAWDZIWYM TERENIE (czysty JS, bez three i DOM).
//
// Drogi, płyty stref i chodniki powstają na z = 0 z trójkątami długimi na setki metrów. `polozNaTerenie` kładzie taki kawałek na wysokości miasta.
// Ziemia miasta to dwa płaskie trójkąty na oczko 8 m (`PoleZabudowy.ziemia`), więc kawałek tnie się dokładnie wzdłuż ich krawędzi i podnosi
// wierzchołki. Każda warstwa leży wtedy równolegle do tej samej ziemi: trawnik, chodnik i jezdnia zachowują odstęp z płaskiego projektu, a na
// załamaniu stoku nic nie wystaje. Dawny podział według długości krawędzi dawał przebicia na 1,7% powierzchni osiedli, do 20 cm. Podział nie zależy
// od wysokości, więc po zmianie gruntu wystarczy przestawić wierzchołki (`przelozNaTerenie`).

import { R as RODZ } from '../cityPlan/grunt/przekroje.js';

/** Kratka wysokości miasta [m]: bok oczka i położenie węzłów (`oczko · k + przes`). Przekątna oczka idzie od węzła (i, j) do (i + 1, j + 1). */
export const KRATKA = Object.freeze({ oczko: 8, przes: 4 });
/** Farba leży wyżej o tyle [m], żeby z daleka nie walczyła z jezdnią o ten sam piksel. */
const NAD_JEZDNIA = 0.03;
/** Wierzchołek bliżej linii niż tyle [oczka] leży na niej: bez tego błąd zaokrąglenia daje trójkąty cieńsze od włosa. */
const NA_LINII = 2e-5;

/** Wielokąty robocze: dla każdej z trzech rodzin linii (pionowe, poziome, przekątne) bieżący, następny i odcięty. */
const ROB = Array.from({ length: 3 }, () => [new Int32Array(24), new Int32Array(24), new Int32Array(24)]);

/**
 * `k` — kawałek { ox, oy, pozycje, normalne, pow, noc, indeksy, … }, `wysokosc(x, y)` w metrach miasta. Zwraca nowy kawałek
 * z polem `plaskie` (dane sprzed położenia) dla `przelozNaTerenie`. `dziury` — kratka z `wRamce(x0, y0, x1, y1, out)` oddającą wielokąty wypukłe
 * { p: [[x, y], …] } (przeciwnie do zegara), które mają zostać puste: tarasy domów (`tarasyOsiedla.js`).
 */
export function polozNaTerenie(k, wysokosc, dziury = null) { const g = krokiPolozenia(k, wysokosc, dziury); let r = g.next(); while (!r.done) r = g.next(); return r.value; }
/** To samo po kawałku pracy na krok (`yield`), wynik przez `return`: duża strefa z tarasami to do 40 ms, za dużo na jedną klatkę gry. */
export function* krokiPolozenia(k, wysokosc, dziury = null, naKrok = 3000) {
  const { ox, oy, indeksy: I } = k, n0 = k.pozycje.length / 3;
  let cap = Math.ceil(1.6 * n0) + 256, n = n0;
  let P = new Float32Array(3 * cap), N = new Float32Array(3 * cap), W = new Float32Array(4 * cap), C = new Float32Array(4 * cap);
  P.set(k.pozycje); N.set(k.normalne); W.set(k.pow); C.set(k.noc);
  /** Położenie wierzchołka w oczkach: U i V wzdłuż kratki, D = U − V w poprzek przekątnych. Linie cięcia to liczby całkowite. */
  let U = new Float64Array(cap), V = new Float64Array(cap), D = new Float64Array(cap);
  for (let i = 0; i < n0; i++) { U[i] = (P[3 * i] + ox - KRATKA.przes) / KRATKA.oczko; V[i] = (P[3 * i + 1] + oy - KRATKA.przes) / KRATKA.oczko; D[i] = U[i] - V[i]; }
  const wiekszy = (T) => { const t = new T.constructor(2 * T.length); t.set(T); return t; };
  // Przecięte krawędzie: tablica mieszająca (mniejszy koniec, większy koniec) → numer punktu. Krawędź przecina się raz, dalej tną się jej części.
  // `Map` kosztowała tu połowę czasu.
  let maska = 2048; while (maska < 2 * n0) maska *= 2;
  let hA = new Int32Array(maska).fill(-1), hB = new Int32Array(maska), hS = new Int32Array(maska), hT = new Float32Array(maska), zajete = 0;
  maska--;
  const miejsce = (a, b, t) => { let h = (Math.imul(a, 73856093) ^ Math.imul(b, 19349663)) & maska; while (hA[h] >= 0 && (hA[h] !== a || hB[h] !== b || Math.abs(hT[h] - t) > 1e-6)) h = (h + 1) & maska; return h; };
  /** Numer wierzchołka na krawędzi a–b (a < b) w udziale `t` jej długości. Wspólna krawędź dwóch trójkątów dostaje ten sam. */
  const naKrawedzi = (a, b, t) => {
    let h = miejsce(a, b, t);
    if (hA[h] >= 0) return hS[h];
    if (2 * ++zajete > maska) {
      const sA = hA, sB = hB, sS = hS, sT = hT;
      maska = 2 * maska + 1; hA = new Int32Array(maska + 1).fill(-1); hB = new Int32Array(maska + 1); hS = new Int32Array(maska + 1); hT = new Float32Array(maska + 1);
      for (let i = 0; i < sA.length; i++) if (sA[i] >= 0) { const g = miejsce(sA[i], sB[i], sT[i]); hA[g] = sA[i]; hB[g] = sB[i]; hS[g] = sS[i]; hT[g] = sT[i]; }
      h = miejsce(a, b, t);
    }
    if (n === cap) { P = wiekszy(P); N = wiekszy(N); W = wiekszy(W); C = wiekszy(C); U = wiekszy(U); V = wiekszy(V); D = wiekszy(D); cap *= 2; }
    const m = n++;
    for (let e = 0; e < 3; e++) { P[3 * m + e] = P[3 * a + e] + (P[3 * b + e] - P[3 * a + e]) * t; N[3 * m + e] = N[3 * a + e] + (N[3 * b + e] - N[3 * a + e]) * t; }
    for (let e = 0; e < 4; e++) { W[4 * m + e] = W[4 * a + e] + (W[4 * b + e] - W[4 * a + e]) * t; C[4 * m + e] = C[4 * a + e] + (C[4 * b + e] - C[4 * a + e]) * t; }
    U[m] = U[a] + (U[b] - U[a]) * t; V[m] = V[a] + (V[b] - V[a]) * t; D[m] = D[a] + (D[b] - D[a]) * t;
    hA[h] = a; hB[h] = b; hS[h] = m; hT[h] = t;
    return m;
  };
  /** Punkt, w którym krawędź a–b przecina linię `q` rodziny `r`. */
  const przeciecie = (a, b, r, q) => {
    if (a > b) { const t = a; a = b; b = t; }
    let F = r === 0 ? U : r === 1 ? V : D;
    const m = naKrawedzi(a, b, (q - F[a]) / (F[b] - F[a]));
    F = r === 0 ? U : r === 1 ? V : D; F[m] = q;
    return m;
  };
  let idx = new Uint32Array(Math.max(96, 3 * I.length)), ile = 0;
  /** Tnie wielokąt `p` o `m` wierzchołkach liniami rodziny `r`, potem następnych; ostatnia oddaje trójkąty. */
  const tnij = (p, m, r) => {
    if (r === 3) {
      if (ile + 3 * m > idx.length) idx = wiekszy(idx);
      for (let i = 2; i < m; i++) { idx[ile++] = p[0]; idx[ile++] = p[i - 1]; idx[ile++] = p[i]; }
      return;
    }
    let F = r === 0 ? U : r === 1 ? V : D, od = F[p[0]], doo = od;
    for (let i = 1; i < m; i++) { const f = F[p[i]]; if (f < od) od = f; else if (f > doo) doo = f; }
    let q = Math.floor(od + NA_LINII) + 1;
    if (q >= doo - NA_LINII) { tnij(p, m, r + 1); return; }
    let teraz = ROB[r][0], potem = ROB[r][1];
    const odciety = ROB[r][2];
    for (let i = 0; i < m; i++) teraz[i] = p[i];
    for (; q < doo - NA_LINII; q++) {
      let a = 0, b = 0;
      for (let i = 0; i < m; i++) {
        const x = teraz[i], y = teraz[i + 1 === m ? 0 : i + 1], fx = F[x] - q, fy = F[y] - q;
        if (fx <= NA_LINII) odciety[a++] = x;
        if (fx >= -NA_LINII) potem[b++] = x;
        if ((fx < -NA_LINII && fy > NA_LINII) || (fx > NA_LINII && fy < -NA_LINII)) { const z = przeciecie(x, y, r, q); odciety[a++] = z; potem[b++] = z; F = r === 0 ? U : r === 1 ? V : D; }
      }
      if (a > 2) { tnij(odciety, a, r + 1); F = r === 0 ? U : r === 1 ? V : D; }
      const t = teraz; teraz = potem; potem = t; m = b;
      if (m < 3) return;
    }
    tnij(teraz, m, r + 1);
  };
  // DZIURY: wielokąt minus każda z nich, zanim potną go linie kratki. Boki dziury tną kolejno: to, co za bokiem, zostaje, reszta idzie do następnego.
  const px = (i) => P[3 * i] + ox, py = (i) => P[3 * i + 1] + oy;
  const poza = (W, H) => {                       // czy jeden z boków rozdziela wielokąt od dziury (styk się nie liczy)
    for (const [A, B, wlasny] of [[H, null, false], [null, H, true]]) {
      const m = wlasny ? W.length : A.length;
      for (let i = 0; i < m; i++) {
        const ax = wlasny ? px(W[i]) : A[i][0], ay = wlasny ? py(W[i]) : A[i][1], j = i + 1 === m ? 0 : i + 1, bx = wlasny ? px(W[j]) : A[j][0], by = wlasny ? py(W[j]) : A[j][1];
        let nx = by - ay, ny = ax - bx; const l = Math.sqrt(nx * nx + ny * ny); if (l < 1e-6) continue; nx /= l; ny /= l;
        let w0 = Infinity, w1 = -Infinity, h0 = Infinity, h1 = -Infinity;
        for (let q = 0; q < W.length; q++) { const v = (px(W[q]) - ax) * nx + (py(W[q]) - ay) * ny; if (v < w0) w0 = v; if (v > w1) w1 = v; }
        for (const h of B || A) { const v = (h[0] - ax) * nx + (h[1] - ay) * ny; if (v < h0) h0 = v; if (v > h1) h1 = v; }
        if (w0 > h1 - 1e-3 || w1 < h0 + 1e-3) return true;
      }
    }
    return false;
  };
  const wytnij = (W, H, out) => {
    if (poza(W, H)) { out.push(W); return; }
    for (let i = 0; i < H.length && W.length > 2; i++) {
      const a = H[i], b = H[i + 1 === H.length ? 0 : i + 1], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.sqrt(dx * dx + dy * dy); if (l < 1e-6) continue;
      const w = (v) => (dx * (py(v) - a[1]) - dy * (px(v) - a[0])) / l, wew = [], zew = [];
      for (let q = 0; q < W.length; q++) {
        const x = W[q], y = W[q + 1 === W.length ? 0 : q + 1], fx = w(x), fy = w(y);
        if (fx >= -1e-4) wew.push(x);
        if (fx <= 1e-4) zew.push(x);
        if ((fx < -1e-4 && fy > 1e-4) || (fx > 1e-4 && fy < -1e-4)) { const m = x < y ? naKrawedzi(x, y, fx / (fx - fy)) : naKrawedzi(y, x, fy / (fy - fx)); wew.push(m); zew.push(m); }
      }
      if (zew.length > 2 && zew.some((v) => w(v) < -1e-4)) out.push(zew);
      W = wew;
    }
  };
  const T3 = new Int32Array(3), H0 = [];
  // krok kończy się po tylu indeksach z obu stron: gotowych albo przejrzanych
  let koniecI = naKrok, koniecW = naKrok;
  for (let t = 0; t < I.length; t += 3) {
    if (t >= koniecI || ile >= koniecW) { yield; koniecI = t + naKrok; koniecW = ile + naKrok; }
    const a = I[t], b = I[t + 1], c = I[t + 2];
    if (dziury) {
      const ax = px(a), ay = py(a), bx = px(b), by = py(b), cx = px(c), cy = py(c), H = dziury.wRamce(Math.min(ax, bx, cx), Math.min(ay, by, cy), Math.max(ax, bx, cx), Math.max(ay, by, cy), H0);
      if (H.length) {
        let K = [[a, b, c]]; for (const h of H) { const N = []; for (const W of K) wytnij(W, h.p, N); K = N; if (!K.length) break; }
        for (const W of K) tnij(W, W.length, 0);
        continue;
      }
    }
    // Większość trójkątów (krawężniki, latarnie, kreski) mieści się w jednym trójkącie oczka i przechodzi bez zmian.
    let x = U[a], y = U[b], z = U[c], od = x < y ? x : y, doo = x < y ? y : x; if (z < od) od = z; else if (z > doo) doo = z;
    let caly = doo <= Math.floor(od + NA_LINII) + 1 + NA_LINII;
    if (caly) { x = V[a]; y = V[b]; z = V[c]; od = x < y ? x : y; doo = x < y ? y : x; if (z < od) od = z; else if (z > doo) doo = z; caly = doo <= Math.floor(od + NA_LINII) + 1 + NA_LINII; }
    if (caly) { x = D[a]; y = D[b]; z = D[c]; od = x < y ? x : y; doo = x < y ? y : x; if (z < od) od = z; else if (z > doo) doo = z; caly = doo <= Math.floor(od + NA_LINII) + 1 + NA_LINII; }
    if (caly) { if (ile + 3 > idx.length) idx = wiekszy(idx); idx[ile++] = a; idx[ile++] = b; idx[ile++] = c; } else { T3[0] = a; T3[1] = b; T3[2] = c; tnij(T3, 3, 0); }
  }
  yield;
  const pozycje = P.slice(0, 3 * n), normalne = N.slice(0, 3 * n), pow = W.slice(0, 4 * n), plaskie = { z: new Float32Array(n), normalne: N.slice(0, 3 * n) };
  const wynik = { ...k, pozycje, normalne, pow, noc: C.slice(0, 4 * n), indeksy: n > 65535 ? idx.slice(0, ile) : new Uint16Array(idx.subarray(0, ile)), plaskie };
  for (let i = 0; i < n; i++) {
    if (i && i % naKrok === 0) yield;
    plaskie.z[i] = P[3 * i + 2] + (pow[4 * i] === RODZ.farba ? NAD_JEZDNIA : 0);
    poloz(wynik, i, wysokosc(P[3 * i] + ox, P[3 * i + 1] + oy), wysokosc);
  }
  return wynik;
}

/** Wierzchołek `i` położonego kawałka staje na wysokości `h`, jego normalna pochyla się z gruntem. */
function poloz(k, i, h, wysokosc) {
  const { pozycje, normalne, plaskie } = k, o = 3 * i, e = 2;
  pozycje[o + 2] = plaskie.z[i] + h;
  if (plaskie.normalne[o + 2] < 0.7) return;
  const x = pozycje[o] + k.ox, y = pozycje[o + 1] + k.oy;
  const nx = plaskie.normalne[o] - (wysokosc(x + e, y) - h) / e, ny = plaskie.normalne[o + 1] - (wysokosc(x, y + e) - h) / e, l = Math.sqrt(nx * nx + ny * ny + 1);
  normalne[o] = nx / l; normalne[o + 1] = ny / l; normalne[o + 2] = 1 / l;
}

/**
 * Grunt zmienił wysokość w ramce `r` { x0, y0, x1, y1 }: wierzchołki położonego kawałka, które tam leżą, przechodzą na nową, w miejscu.
 * Zwraca liczbę przestawionych.
 */
export function przelozNaTerenie(k, wysokosc, r) {
  const { ox, oy, pozycje } = k, n = pozycje.length / 3, x0 = r.x0 - ox - 2, x1 = r.x1 - ox + 2, y0 = r.y0 - oy - 2, y1 = r.y1 - oy + 2;
  let ile = 0;
  for (let i = 0; i < n; i++) {
    const x = pozycje[3 * i], y = pozycje[3 * i + 1];
    if (x < x0 || x > x1 || y < y0 || y > y1) continue;
    poloz(k, i, wysokosc(x + ox, y + oy), wysokosc);
    ile++;
  }
  return ile;
}
