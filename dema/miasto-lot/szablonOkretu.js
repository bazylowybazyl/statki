// Lot Bellatorem nad miastem — PRÓBA „OKRĘT NA WOKSELACH”: SZABLON WOKSELI OKRĘTU z siatki GLB (moduł czysty: bez three,
// DOM i window — strona i testy w Node). Ta sama droga co budynek (`src/3d/woksele/szablon.js`), z trzema różnicami:
//
//  - KOLUMNY OD SPODU DO WIERZCHU: mapa rzutu z góry niesie górę i dół bryły w każdej komórce (jak `buildHeightMap`
//    z `shipGlb.js`), kolumna dx × dx zajmuje warstwy między nimi (budynek — od gruntu).
//  - UKŁAD KADŁUBA zamiast ramy budynku: POSZYCIE (węzeł z pustym sąsiadem — klasa fasady), POKŁADY co `pokladCo`
//    warstw (strop), GRODZIE poprzeczne co `grodzCo` komórek i wzdłużna w osi (rdzeń); między nimi pusto (przedziały).
//  - KOTWICE: RAMA okrętu (klasa KOTWICA) — KIL w osi na wysokości osi dysz (z ≈ 0 modelu) i krzyże WRĘGÓW co
//    `wregCo` komórek. Wypiek idzie grupą „dysk” (`budowa.js`): węzły połączone z kotwicą NIE WAŻĄ (antygrawitacja
//    okrętu), etykieta = odległość od ramy, a część odcięta od ramy (etykieta = cap) dostaje grawitację i spada;
//    bez sprężenia (nie ma obciążenia projektowego), wytrzymałości z podłogi klas ×SF (nakładka). Rama stoi w miejscu
//    (cel nieruchomy) albo jedzie z pozą okrętu (flaga solvera `ramy`, cel w ruchu).
//
// ODCINKI wzdłuż kadłuba (rufa → dziób): węzły ułożone odcinkami (ciągłe zakresy — `solver.puscCzesc`), każdy ma pulę
// obrażeń; padnięty odcinek przełamuje okręt (`celeOkretow.js`).
// SIATKA POCIĘTA jak budynku (płaszczyzny komórek, kawałek na węzeł), ale niesie też atrybuty modeli gry `aMat`
// (materiał palety) i `aShade` (ton, AO), bo kawałki rysuje materiał kadłubów gry (`kawalkiOkretu.js`).
import { zbuduj, parametry, KIER, ND } from '../../src/3d/woksele/budowa.js';
import { KIND, MATERIAL_MIASTA, BRAK_GRUNTU } from '../../src/3d/woksele/scena.js';
import { KLASY_MIASTA } from '../../src/3d/woksele/scenaMiasta.js';

/**
 * METAL okrętu (iteracja 2: „blachy się gną, nie kostki”): węzły kadłuba w klasie „dysk” — własny wiersz tabeli mięknięcia
 * puli (budynki miasta jej nie używają, więc wzór puli może ją nadpisać bez zmiany budynków). Długi zakres plastyczny:
 * po przekroczeniu granicy długość spoczynkowa wiązania płynie (trwałe wgniecenie), zrywa się po `dT` / `dC` · dx · skala
 * (~4 j. przy dx 10) albo na twardym limicie rozciągnięcia; granica gięcia linii `zlom` wysoka (blacha się gnie, nie
 * pęka na linii), małe kruszenie od szkody, mały szok. Wytrzymałość z podłogi `eMin` × SF (bez obciążenia projektowego).
 */
export const METAL_OKRETU = Object.freeze({ SF: 6, eMin: 0.01, rozc: 1, dT: 0.6, dC: 0.6, rozrzut: 0.15, krusz: 0.25, rozlew: 0.3, zlom: 0.6, szok: 0.3, kontaktSzok: 0.08 });

/** Układ kadłuba w komórkach (dx = 10): pokład co 4 warstwy, grodzie co 6 komórek, wręgi ramy co 6, odcinki 5. */
export const UKLAD_OKRETU = Object.freeze({ pokladCo: 4, grodzCo: 6, wregCo: 6, wregJ: 3, wregK: 2, odcinki: 5, prog: 0.5, zKilu: 0 });

/** Mapa rzutu z góry na kratkę c: w komórce najwyższy i najniższy punkt siatki (±Infinity — pusto). */
export function mapaKadluba(pozycje, indeksy, c) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < pozycje.length; i += 3) {
    const x = pozycje[i], y = pozycje[i + 1];
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  const W = Math.max(1, Math.ceil((x1 - x0) / c) + 1), H = Math.max(1, Math.ceil((y1 - y0) / c) + 1);
  const gora = new Float32Array(W * H).fill(-Infinity), dol = new Float32Array(W * H).fill(Infinity);
  const wstaw = (ix, iy, z) => {
    if (ix < 0 || iy < 0 || ix >= W || iy >= H) return;
    const p = iy * W + ix;
    if (z > gora[p]) gora[p] = z;
    if (z < dol[p]) dol[p] = z;
  };
  const n = indeksy ? indeksy.length : pozycje.length / 3;
  const idx = (t) => (indeksy ? indeksy[t] : t) * 3;
  for (let t = 0; t + 2 < n; t += 3) {
    const a = idx(t), b = idx(t + 1), d = idx(t + 2);
    const ax = (pozycje[a] - x0) / c, ay = (pozycje[a + 1] - y0) / c, az = pozycje[a + 2];
    const bx = (pozycje[b] - x0) / c, by = (pozycje[b + 1] - y0) / c, bz = pozycje[b + 2];
    const cx = (pozycje[d] - x0) / c, cy = (pozycje[d + 1] - y0) / c, cz = pozycje[d + 2];
    wstaw(Math.round(ax), Math.round(ay), az); wstaw(Math.round(bx), Math.round(by), bz); wstaw(Math.round(cx), Math.round(cy), cz);
    const pole = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (Math.abs(pole) < 1e-9) continue;
    const odw = 1 / pole;
    const ix0 = Math.floor(Math.min(ax, bx, cx)), ix1 = Math.ceil(Math.max(ax, bx, cx));
    const iy0 = Math.floor(Math.min(ay, by, cy)), iy1 = Math.ceil(Math.max(ay, by, cy));
    for (let iy = iy0; iy <= iy1; iy++) {
      for (let ix = ix0; ix <= ix1; ix++) {
        const l0 = ((bx - ix) * (cy - iy) - (by - iy) * (cx - ix)) * odw;
        const l1 = ((cx - ix) * (ay - iy) - (cy - iy) * (ax - ix)) * odw;
        const l2 = 1 - l0 - l1;
        if (l0 < -1e-4 || l1 < -1e-4 || l2 < -1e-4) continue;
        wstaw(ix, iy, l0 * az + l1 * bz + l2 * cz);
      }
    }
  }
  return { x0, y0, c, W, H, gora, dol };
}

/**
 * Kolumny wokseli kadłuba: w komórce (i, j) dx × dx warstwy [kb, kt) od z0 (najniższy spód, wielokrotność dx). Komórka
 * zajęta, gdy co najmniej `prog` próbek mapy ma bryłę; wierzch — wysokość, którą przekracza `prog` próbek, spód — ta,
 * poniżej której jest `prog` próbek. Wynik: { nx, ny, gx0, gy0, z0, dx, kb, kt (Uint16Array nx · ny), nz }.
 */
export function kolumnyKadluba(mapa, dx, { prog = 0.5 } = {}) {
  const sx = (mapa.W - 1) * mapa.c, sy = (mapa.H - 1) * mapa.c;
  const nx = Math.max(1, Math.round(sx / dx)), ny = Math.max(1, Math.round(sy / dx));
  const gx0 = mapa.x0 + sx / 2 - (nx * dx) / 2, gy0 = mapa.y0 + sy / 2 - (ny * dx) / 2;
  const T = Array.from({ length: nx * ny }, () => []), B = Array.from({ length: nx * ny }, () => []);
  const wszystkie = new Uint16Array(nx * ny);
  for (let iy = 0; iy < mapa.H; iy++) {
    const j = Math.floor((mapa.y0 + iy * mapa.c - gy0) / dx);
    if (j < 0 || j >= ny) continue;
    for (let ix = 0; ix < mapa.W; ix++) {
      const i = Math.floor((mapa.x0 + ix * mapa.c - gx0) / dx);
      if (i < 0 || i >= nx) continue;
      const q = j * nx + i, p = iy * mapa.W + ix;
      wszystkie[q]++;
      if (Number.isFinite(mapa.gora[p])) { T[q].push(mapa.gora[p]); B[q].push(mapa.dol[p]); }
    }
  }
  const gora = new Float32Array(nx * ny).fill(NaN), dol = new Float32Array(nx * ny).fill(NaN);
  let zMin = Infinity;
  for (let q = 0; q < nx * ny; q++) {
    const t = T[q], b = B[q];
    if (!t.length || t.length < prog * wszystkie[q]) continue;
    t.sort((u, v) => v - u); b.sort((u, v) => u - v);
    const k = Math.max(0, Math.ceil(prog * t.length) - 1);
    gora[q] = t[k]; dol[q] = b[k];
    if (dol[q] < zMin) zMin = dol[q];
  }
  const z0 = Math.floor(zMin / dx) * dx;
  const kb = new Uint16Array(nx * ny), kt = new Uint16Array(nx * ny);
  let nz = 0;
  for (let q = 0; q < nx * ny; q++) {
    if (!Number.isFinite(gora[q])) continue;
    const a = Math.max(0, Math.round((dol[q] - z0) / dx));
    const b = Math.max(a + 1, Math.round((gora[q] - z0) / dx));
    kb[q] = a; kt[q] = b;
    if (b > nz) nz = b;
  }
  return { nx, ny, gx0, gy0, z0, dx, kb, kt, nz };
}

/**
 * Układ kadłuba (klasy KIND): poszycie (komórka z pustym sąsiadem w 6 kierunkach) — FASADA, pokład (k % pokladCo = 0)
 * — STROP, gródź poprzeczna (i % grodzCo = 0) i wzdłużna (j = jc) — RDZEN, rama (kil i wręgi) — KOTWICA, reszta pusta.
 * Węzły bez drogi do ramy po wiązaniach (18 kierunków) odpadają. Wynik: { n, pos (układ modelu), kind, ijk, sieroty,
 * kotwic, czesci (odcinki: { start, n, i0, i1, kotwic }) } — węzły ułożone odcinkami wzdłuż x.
 */
export function ukladKadluba(kol, o = UKLAD_OKRETU) {
  const U = { ...UKLAD_OKRETU, ...o };
  const { nx, ny, gx0, gy0, z0, dx, kb, kt } = kol;
  const nz = Math.max(1, kol.nz);
  const zaj = (i, j, k) => i >= 0 && j >= 0 && i < nx && j < ny && kt[j * nx + i] > 0 && k >= kb[j * nx + i] && k < kt[j * nx + i];
  // oś wzdłużna: kolumna j najbliżej y = 0, warstwa kilu najbliżej z = zKilu
  const jc = Math.min(ny - 1, Math.max(0, Math.floor((0 - gy0) / dx)));
  const kk = Math.min(nz - 1, Math.max(0, Math.floor((U.zKilu - z0) / dx)));
  let iMin = nx, iMax = -1;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (kt[j * nx + i] > 0) { iMin = Math.min(iMin, i); iMax = Math.max(iMax, i); }
  const klasa = (i, j, k) => {
    if (!zaj(i, j, k)) return -1;
    // rama: kil (jc, kk) na całej długości; wręg — krzyż w płaszczyźnie grodzi co wregCo komórek
    if (j === jc && k === kk) return KIND.KOTWICA;
    if ((i - iMin) % U.wregCo === 0 && ((Math.abs(j - jc) <= U.wregJ && k === kk) || (j === jc && Math.abs(k - kk) <= U.wregK))) return KIND.KOTWICA;
    if (!zaj(i - 1, j, k) || !zaj(i + 1, j, k) || !zaj(i, j - 1, k) || !zaj(i, j + 1, k) || !zaj(i, j, k - 1) || !zaj(i, j, k + 1)) return KIND.FASADA;
    if (k % U.pokladCo === 0) return KIND.STROP;
    if ((i - iMin) % U.grodzCo === 0 || j === jc) return KIND.RDZEN;
    return -1;
  };
  const N = nx * ny * nz;
  const kod = new Int8Array(N).fill(-1);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) kod[(k * ny + j) * nx + i] = klasa(i, j, k);
  // spójność z ramą: BFS od kotwic po kierunkach wiązań
  const odw = new Uint8Array(N);
  const kolejka = new Int32Array(N);
  let a = 0, b = 0;
  for (let q = 0; q < N; q++) if (kod[q] === KIND.KOTWICA) { odw[q] = 1; kolejka[b++] = q; }
  while (a < b) {
    const q = kolejka[a++];
    const i = q % nx, j = Math.floor(q / nx) % ny, k = Math.floor(q / (nx * ny));
    for (let d = 0; d < ND; d++) {
      const ii = i + KIER[d][0], jj = j + KIER[d][1], k2 = k + KIER[d][2];
      if (ii < 0 || jj < 0 || k2 < 0 || ii >= nx || jj >= ny || k2 >= nz) continue;
      const p = (k2 * ny + jj) * nx + ii;
      if (odw[p] || kod[p] < 0) continue;
      odw[p] = 1;
      kolejka[b++] = p;
    }
  }
  // odcinki wzdłuż x (rufa → dziób), w odcinku kolejność k, j, i
  const S = Math.max(1, U.odcinki);
  const dl = (iMax - iMin + 1) / S;
  const odcinek = (i) => Math.min(S - 1, Math.max(0, Math.floor((i - iMin) / dl)));
  let sieroty = 0;
  const listy = Array.from({ length: S }, () => []);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const q = (k * ny + j) * nx + i;
    if (kod[q] < 0) continue;
    if (!odw[q]) { sieroty++; continue; }
    listy[odcinek(i)].push(q);
  }
  const n = listy.reduce((s, l) => s + l.length, 0);
  const pos = new Float32Array(3 * n), kind = new Uint8Array(n), ijk = new Int32Array(3 * n);
  const czesci = [];
  let w = 0, kotwic = 0;
  for (let s = 0; s < S; s++) {
    const start = w;
    let kot = 0;
    for (const q of listy[s]) {
      const i = q % nx, j = Math.floor(q / nx) % ny, k = Math.floor(q / (nx * ny));
      pos[3 * w] = gx0 + (i + 0.5) * dx; pos[3 * w + 1] = gy0 + (j + 0.5) * dx; pos[3 * w + 2] = z0 + (k + 0.5) * dx;
      ijk[3 * w] = i; ijk[3 * w + 1] = j; ijk[3 * w + 2] = k;
      kind[w] = kod[q];
      if (kod[q] === KIND.KOTWICA) kot++;
      w++;
    }
    kotwic += kot;
    czesci.push({ start, n: w - start, i0: Math.ceil(iMin + s * dl), i1: Math.min(iMax, Math.ceil(iMin + (s + 1) * dl) - 1), kotwic: kot });
  }
  return { n, pos, kind, ijk, sieroty, kotwic, czesci, jc, kk, iMin, iMax };
}

/** Bity ścian na brzegu bryły kadłuba (sąsiednia komórka poza kolumnami) w kolejności KIER 0–5 — tę stronę rysuje kawałek siatki. */
export function bityKadluba(kol, ijk, n) {
  const { nx, ny, kb, kt } = kol;
  const out = new Uint8Array(n);
  for (let q = 0; q < n; q++) {
    const i = ijk[3 * q], j = ijk[3 * q + 1], k = ijk[3 * q + 2];
    let b = 0;
    for (let d = 0; d < 6; d++) {
      const ii = i + KIER[d][0], jj = j + KIER[d][1], k2 = k + KIER[d][2];
      const p = jj * nx + ii;
      if (ii < 0 || jj < 0 || ii >= nx || jj >= ny || kt[p] === 0 || k2 < kb[p] || k2 >= kt[p]) b |= 1 << d;
    }
    out[q] = b;
  }
  return out;
}

// — cięcie siatki z atrybutami (jak `pocietaSiatka` w szablon.js, plus aMat i aShade)
const punkt = (p, n, t, m, s) => ({ p, n, t, m, s });
const mniejszy = (A, B) => A.p[0] < B.p[0] || (A.p[0] === B.p[0] && (A.p[1] < B.p[1] || (A.p[1] === B.p[1] && A.p[2] < B.p[2])));
function przetnij(A, B, os, c) {
  const P = mniejszy(A, B) ? A : B, Q = P === A ? B : A;
  const t = (c - P.p[os]) / (Q.p[os] - P.p[os]);
  const l = (a, b) => a + (b - a) * t;
  const X = punkt([l(P.p[0], Q.p[0]), l(P.p[1], Q.p[1]), l(P.p[2], Q.p[2])], [l(P.n[0], Q.n[0]), l(P.n[1], Q.n[1]), l(P.n[2], Q.n[2])],
    [l(P.t[0], Q.t[0]), l(P.t[1], Q.t[1])], P.m, [l(P.s[0], Q.s[0]), l(P.s[1], Q.s[1])]);
  X.p[os] = c;
  return X;
}
function podziel(wiel, os, c) {
  const pod = [], nad = [];
  for (let e = 0; e < wiel.length; e++) {
    const A = wiel[e], B = wiel[(e + 1) % wiel.length];
    const da = A.p[os] - c, db = B.p[os] - c;
    if (da <= 0) pod.push(A);
    if (da >= 0) nad.push(A);
    if ((da < 0 && db > 0) || (da > 0 && db < 0)) { const X = przetnij(A, B, os, c); pod.push(X); nad.push(X); }
  }
  return [pod, nad];
}

/**
 * Siatka kadłuba pocięta płaszczyznami komórek szablonu (x = gx0 + i·dx, y = gy0 + j·dx, z = z0 + k·dx); kawałek
 * należy do węzła swojej komórki (bez węzła — najbliższy po komórkach). o: { pozycje, indeksy, normalne, uv, mat,
 * shade }. Wynik: trójkąty bez indeksu { pos, nor, uv, mat, shade, wezel, nTroj, maKawalek }.
 */
export function pocietyKadlub(o, kol, n, ijk) {
  const { nx, ny, gx0, gy0, z0, dx } = kol;
  const nz = Math.max(1, kol.nz);
  const NC = nx * ny * nz;
  const wl = new Int32Array(NC).fill(-1);
  const kolejka = new Int32Array(NC);
  let a = 0, b = 0;
  for (let q = 0; q < n; q++) {
    const c = (ijk[3 * q + 2] * ny + ijk[3 * q + 1]) * nx + ijk[3 * q];
    if (wl[c] < 0) { wl[c] = q; kolejka[b++] = c; }
  }
  while (a < b) {
    const c = kolejka[a++];
    const i = c % nx, j = ((c / nx) | 0) % ny, k = (c / (nx * ny)) | 0;
    for (let d = 0; d < 6; d++) {
      const ii = i + KIER[d][0], jj = j + KIER[d][1], kk = k + KIER[d][2];
      if (ii < 0 || jj < 0 || kk < 0 || ii >= nx || jj >= ny || kk >= nz) continue;
      const p = (kk * ny + jj) * nx + ii;
      if (wl[p] < 0) { wl[p] = wl[c]; kolejka[b++] = p; }
    }
  }
  const P = o.pozycje, N = o.normalne, T = o.uv, I = o.indeksy, M = o.mat, Sh = o.shade;
  const nV = I ? I.length : P.length / 3;
  const pos = [], nor = [], uvs = [], mat = [], sh = [], wez = [];
  const licz = new Uint32Array(n);
  const baza = [gx0, gy0, z0], ile = [nx, ny, nz];
  const plaszczyzny = (os, lo, hi, out) => {
    out.length = 0;
    for (let m = Math.max(1, Math.ceil((lo - baza[os]) / dx)); m <= Math.min(ile[os] - 1, Math.floor((hi - baza[os]) / dx)); m++) {
      const c = baza[os] + m * dx;
      if (c > lo + 1e-5 && c < hi - 1e-5) out.push(c);
    }
    return out;
  };
  const wierz = (v) => punkt([P[3 * v], P[3 * v + 1], P[3 * v + 2]], [N[3 * v], N[3 * v + 1], N[3 * v + 2]], [T ? T[2 * v] : 0, T ? T[2 * v + 1] : 0],
    M ? M[v] : 0, [Sh ? Sh[2 * v] : 0, Sh ? Sh[2 * v + 1] : 1]);
  const pl = [];
  for (let t = 0; t + 2 < nV; t += 3) {
    const v0 = I ? I[t] : t, v1 = I ? I[t + 1] : t + 1, v2 = I ? I[t + 2] : t + 2;
    let lista = [[wierz(v0), wierz(v1), wierz(v2)]];
    for (let os = 0; os < 3; os++) {
      const nowa = [];
      for (const w of lista) {
        let lo = Infinity, hi = -Infinity;
        for (const X of w) { lo = Math.min(lo, X.p[os]); hi = Math.max(hi, X.p[os]); }
        let reszta = w;
        for (const c of plaszczyzny(os, lo, hi, pl)) {
          const [pod, nad] = podziel(reszta, os, c);
          if (pod.length >= 3) nowa.push(pod);
          reszta = nad;
          if (reszta.length < 3) break;
        }
        if (reszta.length >= 3) nowa.push(reszta);
      }
      lista = nowa;
    }
    for (const w of lista) {
      let cx = 0, cy = 0, cz = 0;
      for (const X of w) { cx += X.p[0]; cy += X.p[1]; cz += X.p[2]; }
      cx /= w.length; cy /= w.length; cz /= w.length;
      const i = Math.min(nx - 1, Math.max(0, Math.floor((cx - gx0) / dx)));
      const j = Math.min(ny - 1, Math.max(0, Math.floor((cy - gy0) / dx)));
      const k = Math.min(nz - 1, Math.max(0, Math.floor((cz - z0) / dx)));
      const q = wl[(k * ny + j) * nx + i];
      if (q < 0) continue;
      for (let e = 1; e + 1 < w.length; e++) {
        const A = w[0], B = w[e], Cc = w[e + 1];
        const ux = B.p[0] - A.p[0], uy = B.p[1] - A.p[1], uz = B.p[2] - A.p[2];
        const vx = Cc.p[0] - A.p[0], vy = Cc.p[1] - A.p[1], vz = Cc.p[2] - A.p[2];
        const cr = (uy * vz - uz * vy) ** 2 + (uz * vx - ux * vz) ** 2 + (ux * vy - uy * vx) ** 2;
        if (cr < 1e-12) continue;
        for (const X of [A, B, Cc]) { pos.push(X.p[0], X.p[1], X.p[2]); nor.push(X.n[0], X.n[1], X.n[2]); uvs.push(X.t[0], X.t[1]); mat.push(X.m); sh.push(X.s[0], X.s[1]); wez.push(q); }
        licz[q]++;
      }
    }
  }
  const maKawalek = new Uint8Array(n);
  for (let q = 0; q < n; q++) maKawalek[q] = licz[q] > 0 ? 1 : 0;
  return {
    pos: new Float32Array(pos), nor: new Float32Array(nor), uv: new Float32Array(uvs), mat: new Float32Array(mat), shade: new Float32Array(sh),
    wezel: new Float32Array(wez), nTroj: wez.length / 3, maKawalek,
  };
}

/**
 * Pełny szablon okrętu: siatka → mapa → kolumny → układ kadłuba z ramą → wypiek `zbuduj` (grupa „dysk”: antygrawitacja,
 * etykieta od ramy) → bity ścian → pocięta siatka. o: { pozycje, indeksy, normalne, uv, mat, shade, dx, g, nakladka
 * (parametry budowy ponad materiał miasta — ta sama co wzór puli: K, podkroki i tabela klas są wspólne), uklad,
 * bezSiatki }. Wynik: { dx, n, nx, ny, nz, gx0, gy0, z0, kb, kt, w (wypiek), czesci, zewn, siatka, sieroty, kotwic,
 * jc, kk, czasMs }.
 */
export function szablonOkretu(o) {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const dx = o.dx ?? 10;
  const U = { ...UKLAD_OKRETU, ...(o.uklad ?? {}) };
  const mapa = mapaKadluba(o.pozycje, o.indeksy ?? null, dx / 4);
  const kol = kolumnyKadluba(mapa, dx, { prog: U.prog });
  const u = ukladKadluba(kol, U);
  // metal: wszystkie węzły poza ramą w klasie „dysk” (METAL_OKRETU w nakładce wzoru puli i szablonu)
  if (o.metal) for (let i = 0; i < u.n; i++) if (u.kind[i] !== KIND.KOTWICA) u.kind[i] = KIND.DYSK;
  const scena = {
    n: u.n, dx, pos: u.pos, kind: u.kind, ijk: u.ijk, grupa: new Uint8Array(u.n), vel0: null,
    g: o.g ?? 400, gruntZ: BRAK_GRUNTU, kotwice: false,
    meta: { typ: 'okret', dx, nz: Math.max(1, kol.nz), h: kol.nz * dx, dysk: { nz: -999 }, grupy: [{ nazwa: 'dysk', start: 0, n: u.n }] },
  };
  const par = parametry({ ...MATERIAL_MIASTA, klasy: KLASY_MIASTA, ...(o.nakladka ?? {}) });
  const w = zbuduj(scena, par);
  const zewn = bityKadluba(kol, u.ijk, u.n);
  const siatka = o.normalne && !o.bezSiatki ? pocietyKadlub(o, kol, u.n, u.ijk) : null;
  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return {
    dx, n: u.n, nx: kol.nx, ny: kol.ny, nz: kol.nz, gx0: kol.gx0, gy0: kol.gy0, z0: kol.z0, kb: kol.kb, kt: kol.kt, w,
    czesci: u.czesci, zewn, siatka, sieroty: u.sieroty, kotwic: u.kotwic, jc: u.jc, kk: u.kk, iMin: u.iMin, iMax: u.iMax,
    info: w.info, czasMs: t1 - t0,
  };
}

/**
 * Promień (O, D) w układzie okrętu przeciw kolumnom szablonu: t wejścia w bryłę albo Infinity. Marsz krokiem pół
 * komórki po odcinku w pudle kadłuba (CPU, tylko śpiący cel).
 */
export function promienKadluba(sz, O, D, tMax = Infinity) {
  const { nx, ny, gx0, gy0, z0, dx, kb, kt } = sz;
  const x1 = gx0 + nx * dx, y1 = gy0 + ny * dx, z1 = z0 + sz.nz * dx;
  let tA = 0, tB = tMax;
  const lo = [gx0, gy0, z0], hi = [x1, y1, z1];
  for (let a = 0; a < 3; a++) {
    if (Math.abs(D[a]) < 1e-12) { if (O[a] < lo[a] || O[a] > hi[a]) return Infinity; continue; }
    let ta = (lo[a] - O[a]) / D[a], tb = (hi[a] - O[a]) / D[a];
    if (ta > tb) { const s = ta; ta = tb; tb = s; }
    tA = Math.max(tA, ta); tB = Math.min(tB, tb);
    if (tA > tB) return Infinity;
  }
  const krok = 0.4 * dx;
  for (let t = tA; t <= tB; t += krok) {
    const x = O[0] + D[0] * t, y = O[1] + D[1] * t, z = O[2] + D[2] * t;
    const i = Math.floor((x - gx0) / dx), j = Math.floor((y - gy0) / dx);
    if (i < 0 || j < 0 || i >= nx || j >= ny) continue;
    const q = j * nx + i;
    if (!kt[q]) continue;
    const k = (z - z0) / dx;
    if (k >= kb[q] && k < kt[q]) return t;
  }
  return Infinity;
}

/**
 * SKÓROWANIE do kratownicy (iteracja 2): punkt modelu p → najwyżej 4 węzły szablonu z wagami trójliniowymi po środkach
 * komórek (narożniki sześcianu środków wokół p, tylko komórki z węzłem, 4 największe wagi, suma 1); bez żadnego —
 * najbliższy węzeł po komórkach (BFS). Wynik: { idx: Float32Array(4 · m) (−1 — brak), wag: Float32Array(4 · m) }.
 */
export function skorPunktow(sz, P, m = P.length / 3) {
  const { nx, ny, gx0, gy0, dx } = sz;
  const z0 = sz.z0 ?? 0;              // szablon budynku: warstwy od gruntu
  const nz = Math.max(1, sz.nz);
  const NC = nx * ny * nz;
  const wl = new Int32Array(NC).fill(-1);
  const ijk = sz.w.ijk;
  for (let q = 0; q < sz.n; q++) wl[(ijk[3 * q + 2] * ny + ijk[3 * q + 1]) * nx + ijk[3 * q]] = q;
  const bl = new Int32Array(NC).fill(-1);
  const kol = new Int32Array(NC);
  let a = 0, b = 0;
  for (let c = 0; c < NC; c++) if (wl[c] >= 0) { bl[c] = wl[c]; kol[b++] = c; }
  while (a < b) {
    const c = kol[a++];
    const i = c % nx, j = ((c / nx) | 0) % ny, k = (c / (nx * ny)) | 0;
    for (let d = 0; d < 6; d++) {
      const ii = i + KIER[d][0], jj = j + KIER[d][1], kk = k + KIER[d][2];
      if (ii < 0 || jj < 0 || kk < 0 || ii >= nx || jj >= ny || kk >= nz) continue;
      const e = (kk * ny + jj) * nx + ii;
      if (bl[e] < 0) { bl[e] = bl[c]; kol[b++] = e; }
    }
  }
  const idx = new Float32Array(4 * m).fill(-1), wag = new Float32Array(4 * m);
  const ci = new Int32Array(8), cw = new Float32Array(8);
  const cl = (v, n) => Math.min(n - 1, Math.max(0, v));
  for (let v = 0; v < m; v++) {
    const gx = (P[3 * v] - gx0) / dx - 0.5, gy = (P[3 * v + 1] - gy0) / dx - 0.5, gz = (P[3 * v + 2] - z0) / dx - 0.5;
    const i0 = Math.floor(gx), j0 = Math.floor(gy), k0 = Math.floor(gz);
    const fx = gx - i0, fy = gy - j0, fz = gz - k0;
    let nc = 0;
    for (let c = 0; c < 8; c++) {
      const i = i0 + (c & 1), j = j0 + ((c >> 1) & 1), k = k0 + ((c >> 2) & 1);
      if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) continue;
      const q = wl[(k * ny + j) * nx + i];
      if (q < 0) continue;
      const w = ((c & 1) ? fx : 1 - fx) * (((c >> 1) & 1) ? fy : 1 - fy) * (((c >> 2) & 1) ? fz : 1 - fz);
      if (w <= 1e-6) continue;
      ci[nc] = q; cw[nc] = w; nc++;
    }
    // 4 największe
    let s = 0;
    for (let t = 0; t < Math.min(4, nc); t++) {
      let best = t;
      for (let u = t + 1; u < nc; u++) if (cw[u] > cw[best]) best = u;
      const qi = ci[t], qw = cw[t]; ci[t] = ci[best]; cw[t] = cw[best]; ci[best] = qi; cw[best] = qw;
      idx[4 * v + t] = ci[t]; wag[4 * v + t] = cw[t]; s += cw[t];
    }
    if (s < 1e-6) {
      const c = (cl(Math.round(gz), nz) * ny + cl(Math.round(gy), ny)) * nx + cl(Math.round(gx), nx);
      idx[4 * v] = bl[c]; wag[4 * v] = 1; for (let t = 1; t < 4; t++) { idx[4 * v + t] = -1; wag[4 * v + t] = 0; }
    } else for (let t = 0; t < 4; t++) wag[4 * v + t] /= s;
  }
  return { idx, wag };
}

/** Węzłów na płytę w liście stanu płyty (kernel płyt czyta tyle). */
export const WEZLY_PLYTY = 16;

/**
 * PŁYTY modelu: spójne składowe siatki (wierzchołki zespawane po pozycji, 1 mm) — w modelu z Blendera każda płyta i część
 * to osobna bryła. Na płytę: lista do WEZLY_PLYTY węzłów o największej łącznej wadze skórowania jej wierzchołków i środek
 * w spoczynku. Wynik: { plyta: Float32Array(m) (numer płyty wierzchołka), defs: Float32Array(20 · nP) — [n0, cx, cy, cz,
 * q0 … q15 (−1 — brak)], nP, troj: Int32Array(nP) }.
 */
export function plytyModelu(sz, d, skor) {
  const P = d.position, I = d.index, m = P.length / 3;
  if (d.czesc) return plytyZCzesci(d, skor);
  const id = new Int32Array(m);
  const mapa = new Map();
  let u = 0;
  for (let i = 0; i < m; i++) {
    const k = `${Math.round(P[3 * i] * 1000)},${Math.round(P[3 * i + 1] * 1000)},${Math.round(P[3 * i + 2] * 1000)}`;
    let x = mapa.get(k);
    if (x === undefined) { x = u++; mapa.set(k, x); }
    id[i] = x;
  }
  const par = new Int32Array(u);
  for (let i = 0; i < u; i++) par[i] = i;
  const f = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
  for (let t = 0; t + 2 < I.length; t += 3) {
    const a = f(id[I[t]]), b = f(id[I[t + 1]]), c = f(id[I[t + 2]]);
    par[b] = a; par[f(c)] = a;
  }
  const nr = new Map();
  const plyta = new Float32Array(m);
  for (let i = 0; i < m; i++) {
    const r = f(id[i]);
    let p = nr.get(r);
    if (p === undefined) { p = nr.size; nr.set(r, p); }
    plyta[i] = p;
  }
  const nP = nr.size;
  const defs = new Float32Array(20 * nP);
  const troj = new Int32Array(nP);
  for (let t = 0; t < I.length; t += 3) troj[plyta[I[t]]]++;
  const wagi = Array.from({ length: nP }, () => new Map());
  const sr = new Float64Array(4 * nP);
  for (let v = 0; v < m; v++) {
    const p = plyta[v];
    sr[4 * p] += P[3 * v]; sr[4 * p + 1] += P[3 * v + 1]; sr[4 * p + 2] += P[3 * v + 2]; sr[4 * p + 3]++;
    for (let t = 0; t < 4; t++) {
      const q = skor.idx[4 * v + t];
      if (q < 0) continue;
      const W = wagi[p];
      W.set(q, (W.get(q) || 0) + skor.wag[4 * v + t]);
    }
  }
  for (let p = 0; p < nP; p++) {
    const lista = [...wagi[p].entries()].sort((a, b) => b[1] - a[1]).slice(0, WEZLY_PLYTY);
    const o = 20 * p;
    defs[o] = lista.length;
    defs[o + 1] = sr[4 * p] / sr[4 * p + 3]; defs[o + 2] = sr[4 * p + 1] / sr[4 * p + 3]; defs[o + 3] = sr[4 * p + 2] / sr[4 * p + 3];
    for (let t = 0; t < WEZLY_PLYTY; t++) defs[o + 4 + t] = t < lista.length ? lista[t][0] : -1;
  }
  return { plyta, defs, nP, troj };
}

/** Płyty z numeru części na wierzchołek (`d.czesc` — model złożony w kodzie: części ze wspólnymi punktami nie zlewają się). */
function plytyZCzesci(d, skor) {
  const P = d.position, I = d.index, m = P.length / 3;
  const plyta = Float32Array.from(d.czesc);
  let nP = 0;
  for (let v = 0; v < m; v++) nP = Math.max(nP, plyta[v] + 1);
  const defs = new Float32Array(20 * nP), troj = new Int32Array(nP);
  for (let t = 0; t < I.length; t += 3) troj[plyta[I[t]]]++;
  const wagi = Array.from({ length: nP }, () => new Map());
  const sr = new Float64Array(4 * nP);
  for (let v = 0; v < m; v++) {
    const p = plyta[v];
    sr[4 * p] += P[3 * v]; sr[4 * p + 1] += P[3 * v + 1]; sr[4 * p + 2] += P[3 * v + 2]; sr[4 * p + 3]++;
    for (let t = 0; t < 4; t++) {
      const q = skor.idx[4 * v + t];
      if (q >= 0) wagi[p].set(q, (wagi[p].get(q) || 0) + skor.wag[4 * v + t]);
    }
  }
  for (let p = 0; p < nP; p++) {
    const lista = [...wagi[p].entries()].sort((a, b) => b[1] - a[1]).slice(0, WEZLY_PLYTY);
    const o = 20 * p, n = Math.max(1, sr[4 * p + 3]);
    defs[o] = lista.length;
    defs[o + 1] = sr[4 * p] / n; defs[o + 2] = sr[4 * p + 1] / n; defs[o + 3] = sr[4 * p + 2] / n;
    for (let t = 0; t < WEZLY_PLYTY; t++) defs[o + 4 + t] = t < lista.length ? lista[t][0] : -1;
  }
  return { plyta, defs, nP, troj };
}
