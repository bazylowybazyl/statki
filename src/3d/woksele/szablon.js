// Szablon wokseli budynku z siatki modelu (lot Bellatorem nad miastem, etap 2: strzelanie i zniszczenia; strona
// `dema/miasto-razem.html`, moduły `dema/miasto-lot/`). Moduł czysty: bez three, DOM i window — wątek budowy
// (`budowa.worker.js`, wiadomość `szablon`) i testy w Node (`tests/wokseleSzablon.test.mjs`).
//
// Model budynku (GLB z kupionego generatora: `lz-…`, `ccg-…`; X, Y rzutu, Z w górę, środek rzutu na gruncie)
//  → mapa dachów: rzut trójkątów z góry na kratkę dx / 4 (najwyższy punkt w komórce),
//  → kolumny wokseli: PRYZMAT — w kolumnie dx × dx zajęte warstwy od gruntu do wysokości, którą przekracza co najmniej
//    `prog` próbek mapy (cienkie iglice i maszty poniżej pół komórki znikają, nadwieszenia wypełniają się do gruntu),
//  → układ konstrukcji jak `wieza()` z `ukladMiasta(dx)` (plan LOD, próba 1: lita kostka przewraca się w całości):
//    stropy dwuwarstwowe co `pietroCo` warstw, słupy `kolGrub` × `kolGrub` co `kolCo` komórek, dach dwuwarstwowy na
//    wierzchu każdej kolumny; obwód warstwy między stropami to FASADA ZAMKNIĘTA (bez okien: obraz kładzie na nią skórę
//    budynku, a klasa fasady jest słaba — kLin 0,02 w statyce — więc pęka pierwsza i nie robi z budynku sztywnej rury),
//  → węzły bez drogi do gruntu po wiązaniach odpadają (sieroty spadałyby od razu),
//  → CZĘŚCI: podest i wieże (spójne grupy wysokich kolumn) jako ciągłe zakresy węzłów — przewrót wieży idzie przez
//    `solver.puscCzesc` po zakresie części,
//  → wypiek `zbuduj` (statyka CG po budynku, materiał miasta `MATERIAL_MIASTA` + `KLASY_MIASTA` + nakładka sceny),
//  → bity ścian na brzegu pryzmatu (tę stronę rysuje siatka modelu, wnętrze — beton przełomu),
//  → SIATKA MODELU POCIĘTA na kawałki węzłów (płaszczyzny komórek): obraz rysuje kawałek w ramie węzła, więc
//    obudzony budynek w spoczynku wygląda jak bryła GLB, a po rozpadzie fasada jedzie z gruzem.
// Szablon leży w układzie MODELU; miejsce i obrót nadaje dopisanie do puli solvera (`solver.pula.dopisz`).
// BUDYNEK GIĘTY (element pierzei giętej `lz-pz-…` z zabudowy łukami, opcja `giecie` = { kappa, yF }): układ, części
// i kolumny jak w prostym modelu, ale wypiek (długości wiązań, statyka i sprężenie) liczy się na pozycjach węzłów
// WYGIĘTYCH po łuku — budynek stoi wygięty w równowadze (bez tego wysoki element pełzał: megaramię 437 m przy promieniu
// 120 m przechylało się ~2 m/s). Wynik dokłada `posModelu` (pozycje w prostym modelu — dane obrazu kawałków),
// `katWiazan` (κ · x środka wiązania — kierunek projektowy sprężenia po łuku, `solver.pula.dopisz`) i `b0Luk`
// (krzywizna spoczynkowa linii zginania osi x: solver z flagą `zginLuk` zgina od niej, nie od prostej — inaczej
// element o promieniu ≤ 60 m rozsypywał się sam). Opcja `konce` = { xMin, xMax, szczelina }: kontakt węzłów końców
// elementu przycięty do połowy szczeliny między elementami (`przytnijKontaktyKoncow`).
import { KIND, MATERIAL_MIASTA } from './scena.js';
import { KLASY_MIASTA } from './scenaMiasta.js';
import { zbuduj, parametry, KIER, ND, STRONA } from './budowa.js';

/** Bok woksela miasta przy kamerze lotu (plan LOD: dx = 10 przy Atlasie — budynek 88 px, rama czytelna). */
export const DX_SZABLONU = 10;
/** Układ konstrukcji szablonu przy dx = 10 (jak `ukladMiasta(10)`): piętro 3 warstwy, strop 2, słupy 2 × 2 co 3, dach 2. */
export const UKLAD_SZABLONU = Object.freeze({ pietroCo: 3, grubStropu: 2, kolCo: 3, kolGrub: 2, dach: 2 });

/**
 * Mapa dachów: rzut trójkątów z góry na kratkę `c` [j.] — w komórce najwyższy punkt siatki (−Infinity: pusto).
 * Wierzchołki zawsze (pionowe ściany i trójkąty mniejsze od komórki), wnętrza trójkątów przez współrzędne barycentryczne.
 * Wynik: { x0, y0, c, W, H, gora: Float32Array(W · H) } — próbka (ix, iy) w punkcie (x0 + ix · c, y0 + iy · c).
 */
export function mapaDachow(pozycje, indeksy, c) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < pozycje.length; i += 3) {
    const x = pozycje[i], y = pozycje[i + 1];
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  if (!(x1 >= x0)) return { x0: 0, y0: 0, c, W: 1, H: 1, gora: new Float32Array([-Infinity]) };
  const W = Math.max(1, Math.ceil((x1 - x0) / c) + 1), H = Math.max(1, Math.ceil((y1 - y0) / c) + 1);
  const gora = new Float32Array(W * H).fill(-Infinity);
  const wstaw = (ix, iy, z) => {
    if (ix < 0 || iy < 0 || ix >= W || iy >= H) return;
    const p = iy * W + ix;
    if (z > gora[p]) gora[p] = z;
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
  return { x0, y0, c, W, H, gora };
}

/**
 * Kolumny wokseli z mapy dachów: siatka nx × ny komórek dx wyśrodkowana na rzucie mapy (nx = round(szerokość / dx)),
 * w kolumnie liczba zajętych warstw od gruntu: wysokość, którą przekracza co najmniej `prog` próbek kolumny (pusta
 * próbka = 0), warstwa k zajęta, gdy jej środek (k + ½) · dx nie wystaje ponad tę wysokość.
 * Wynik: { nx, ny, gx0, gy0, dx, wys: Uint16Array(nx · ny), nz } — komórka (i, j) od (gx0 + i · dx, gy0 + j · dx).
 */
export function kolumnyWokseli(mapa, dx, { prog = 0.5 } = {}) {
  const sx = (mapa.W - 1) * mapa.c, sy = (mapa.H - 1) * mapa.c;
  const nx = Math.max(1, Math.round(sx / dx)), ny = Math.max(1, Math.round(sy / dx));
  const gx0 = mapa.x0 + sx / 2 - (nx * dx) / 2, gy0 = mapa.y0 + sy / 2 - (ny * dx) / 2;
  const listy = Array.from({ length: nx * ny }, () => []);
  for (let iy = 0; iy < mapa.H; iy++) {
    const j = Math.floor((mapa.y0 + iy * mapa.c - gy0) / dx);
    if (j < 0 || j >= ny) continue;
    for (let ix = 0; ix < mapa.W; ix++) {
      const i = Math.floor((mapa.x0 + ix * mapa.c - gx0) / dx);
      if (i < 0 || i >= nx) continue;
      const z = mapa.gora[iy * mapa.W + ix];
      listy[j * nx + i].push(Number.isFinite(z) ? Math.max(0, z) : 0);
    }
  }
  const wys = new Uint16Array(nx * ny);
  let nz = 0;
  for (let q = 0; q < listy.length; q++) {
    const l = listy[q];
    if (!l.length) continue;
    l.sort((a, b) => b - a);
    const h = l[Math.max(0, Math.ceil(prog * l.length) - 1)];
    const k = Math.max(0, Math.floor(h / dx + 0.5));
    wys[q] = k;
    if (k > nz) nz = k;
  }
  return { nx, ny, gx0, gy0, dx, wys, nz };
}

/**
 * Układ konstrukcji w kolumnach (klasy `KIND`): dach — `dach` najwyższych warstw kolumny (STROP), strop — warstwy
 * k % pietroCo < grubStropu (STROP), między stropami obwód (sąsiad w poziomie pusty) — FASADA (zamknięta), słup —
 * (i % kolCo, j % kolCo) < kolGrub (KOLUMNA), reszta pusta. Węzły bez drogi do warstwy k = 0 po wiązaniach (18 kierunków
 * `KIER`) odpadają. Wynik: { n, pos, kind, ijk } w układzie modelu (środki komórek), kolejność k, j, i rosnąco.
 */
export function ukladSzablonu(kol, o = UKLAD_SZABLONU) {
  const { nx, ny, gx0, gy0, dx, wys } = kol;
  const { pietroCo, grubStropu, kolCo, kolGrub, dach } = { ...UKLAD_SZABLONU, ...o };
  const nz = Math.max(1, kol.nz);
  const zaj = (i, j, k) => i >= 0 && j >= 0 && i < nx && j < ny && k >= 0 && k < wys[j * nx + i];
  const klasa = (i, j, k) => {
    const top = wys[j * nx + i];
    if (k >= top) return -1;
    if (k >= top - dach) return KIND.STROP;
    if (k % pietroCo < grubStropu) return KIND.STROP;
    if (!zaj(i - 1, j, k) || !zaj(i + 1, j, k) || !zaj(i, j - 1, k) || !zaj(i, j + 1, k)) return KIND.FASADA;
    if (i % kolCo < kolGrub && j % kolCo < kolGrub) return KIND.KOLUMNA;
    return -1;
  };
  const N = nx * ny * nz;
  const kod = new Int8Array(N).fill(-1);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) kod[(k * ny + j) * nx + i] = klasa(i, j, k);
  // Spójność z gruntem: BFS od warstwy 0 po kierunkach wiązań.
  const odw = new Uint8Array(N);
  const kolejka = new Int32Array(N);
  let a = 0, b = 0;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const q = j * nx + i;
    if (kod[q] >= 0) { odw[q] = 1; kolejka[b++] = q; }
  }
  while (a < b) {
    const q = kolejka[a++];
    const i = q % nx, j = Math.floor(q / nx) % ny, k = Math.floor(q / (nx * ny));
    for (let d = 0; d < ND; d++) {
      const ii = i + KIER[d][0], jj = j + KIER[d][1], kk = k + KIER[d][2];
      if (ii < 0 || jj < 0 || kk < 0 || ii >= nx || jj >= ny || kk >= nz) continue;
      const p = (kk * ny + jj) * nx + ii;
      if (odw[p] || kod[p] < 0) continue;
      odw[p] = 1;
      kolejka[b++] = p;
    }
  }
  let n = 0, sieroty = 0;
  for (let q = 0; q < N; q++) if (kod[q] >= 0) { if (odw[q]) n++; else sieroty++; }
  const pos = new Float32Array(3 * n), kind = new Uint8Array(n), ijk = new Int32Array(3 * n);
  let w = 0;
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const q = (k * ny + j) * nx + i;
    if (kod[q] < 0 || !odw[q]) continue;
    pos[3 * w] = gx0 + (i + 0.5) * dx; pos[3 * w + 1] = gy0 + (j + 0.5) * dx; pos[3 * w + 2] = (k + 0.5) * dx;
    ijk[3 * w] = i; ijk[3 * w + 1] = j; ijk[3 * w + 2] = k;
    kind[w] = kod[q];
    w++;
  }
  return { n, pos, kind, ijk, sieroty };
}

/**
 * Części budynku do PRZEWROTU (`solver.puscCzesc` puszcza ciągły zakres węzłów): PODEST — niskie kolumny i dół
 * wysokich, WIEŻE — spójne (4-sąsiedztwo) grupy kolumn wyższych niż `progWys` × najwyższa (co najmniej `minWarstw`
 * warstw), od wysokości podestu wokół grupy w górę. Budynek niski albo taki, w którym wysokie kolumny zajmują co
 * najmniej `cala` rzutu (wieża bez podestu) — jedna część „wieza” od gruntu. Grupa mniejsza niż `minKolumn` kolumn
 * albo wystająca nad podest mniej niż `minNad` warstw zostaje w podeście.
 */
export const CZESCI_SZABLONU = Object.freeze({ progWys: 0.4, minWarstw: 8, cala: 0.6, minKolumn: 2, minNad: 4 });

/**
 * Podział kolumn na części: { cala, kolCzesc: Int16Array(nx · ny) — numer wieży kolumny albo −1 (podest),
 * wieze: [{ kb — pierwsza warstwa wieży (wysokość podestu przy niej), kt — wierzch, i0, i1, j0, j1, kolumn }] }.
 */
export function czesciKolumn(kol, o = CZESCI_SZABLONU) {
  const { nx, ny, wys } = kol;
  const C = { ...CZESCI_SZABLONU, ...o };
  let kMax = 0, zaj = 0;
  for (let q = 0; q < nx * ny; q++) if (wys[q] > 0) { zaj++; if (wys[q] > kMax) kMax = wys[q]; }
  const prog = Math.max(C.minWarstw, Math.round(C.progWys * kMax));
  const kolCzesc = new Int16Array(nx * ny).fill(-1);
  let wysokich = 0;
  for (let q = 0; q < nx * ny; q++) if (wys[q] > prog) wysokich++;
  if (kMax <= C.minWarstw || wysokich >= C.cala * zaj) {
    kolCzesc.fill(0);
    return { cala: true, kolCzesc, wieze: [{ kb: 0, kt: kMax, i0: 0, i1: nx - 1, j0: 0, j1: ny - 1, kolumn: zaj }] };
  }
  const wieze = [];
  const stos = [];
  const zn = new Int16Array(nx * ny).fill(-1);
  for (let q0 = 0; q0 < nx * ny; q0++) {
    if (wys[q0] <= prog || zn[q0] >= 0) continue;
    const t = wieze.length;
    const g = { kb: 0, kt: 0, i0: nx, i1: -1, j0: ny, j1: -1, kolumn: 0, komorki: [] };
    zn[q0] = t;
    stos.push(q0);
    while (stos.length) {
      const q = stos.pop();
      const i = q % nx, j = (q / nx) | 0;
      g.komorki.push(q);
      g.kt = Math.max(g.kt, wys[q]);
      g.i0 = Math.min(g.i0, i); g.i1 = Math.max(g.i1, i); g.j0 = Math.min(g.j0, j); g.j1 = Math.max(g.j1, j);
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ii = i + di, jj = j + dj;
        if (ii < 0 || jj < 0 || ii >= nx || jj >= ny) continue;
        const p = jj * nx + ii;
        if (wys[p] > prog && zn[p] < 0) { zn[p] = t; stos.push(p); }
      }
    }
    wieze.push(g);
  }
  const wynik = [];
  for (const g of wieze) {
    if (g.komorki.length < C.minKolumn) continue;
    // podest wokół grupy: najwyższa niska kolumna obok (bez niej wieża stoi od gruntu)
    let kb = 0;
    for (const q of g.komorki) {
      const i = q % nx, j = (q / nx) | 0;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ii = i + di, jj = j + dj;
        if (ii < 0 || jj < 0 || ii >= nx || jj >= ny) continue;
        const p = jj * nx + ii;
        if (wys[p] <= prog) kb = Math.max(kb, wys[p]);
      }
    }
    kb = Math.min(kb, prog);
    if (g.kt - kb < C.minNad) continue;           // ledwie ponad podestem — zostaje w nim
    const t = wynik.length;
    for (const q of g.komorki) kolCzesc[q] = t;
    wynik.push({ kb, kt: g.kt, i0: g.i0, i1: g.i1, j0: g.j0, j1: g.j1, kolumn: g.komorki.length });
  }
  if (!wynik.length) {
    kolCzesc.fill(0);
    return { cala: true, kolCzesc, wieze: [{ kb: 0, kt: kMax, i0: 0, i1: nx - 1, j0: 0, j1: ny - 1, kolumn: zaj }] };
  }
  return { cala: false, kolCzesc, wieze: wynik };
}

/**
 * Węzły układu przestawione częściami (podest, potem kolejne wieże — każda część to ciągły zakres), w części kolejność
 * jak w układzie. Wynik: { pos, kind, ijk, czesci: [{ start, n, rodzaj: 'podest' | 'wieza', wieza (numer grupy
 * kolumn z `kolCzesc`, −1 — podest), kb, kt, i0, i1, j0, j1 }] }.
 */
export function przestawCzesci(u, kol, cz) {
  const { nx } = kol;
  const n = u.n;
  const doCzesci = new Int16Array(n);
  for (let q = 0; q < n; q++) {
    const i = u.ijk[3 * q], j = u.ijk[3 * q + 1], k = u.ijk[3 * q + 2];
    const t = cz.kolCzesc[j * nx + i];
    doCzesci[q] = t >= 0 && k >= cz.wieze[t].kb ? t : -1;
  }
  const kolejnosc = [];
  const czesci = [];
  const dodaj = (t) => {
    const start = kolejnosc.length;
    for (let q = 0; q < n; q++) if (doCzesci[q] === t) kolejnosc.push(q);
    const ile = kolejnosc.length - start;
    if (!ile) return;
    if (t < 0) {
      let kt = 0;
      for (let p = start; p < kolejnosc.length; p++) kt = Math.max(kt, u.ijk[3 * kolejnosc[p] + 2] + 1);
      czesci.push({ start, n: ile, rodzaj: 'podest', wieza: -1, kb: 0, kt, i0: 0, i1: kol.nx - 1, j0: 0, j1: kol.ny - 1, kolumn: 0 });
    } else {
      const g = cz.wieze[t];
      czesci.push({ start, n: ile, rodzaj: 'wieza', wieza: t, kb: g.kb, kt: g.kt, i0: g.i0, i1: g.i1, j0: g.j0, j1: g.j1, kolumn: g.kolumn });
    }
  };
  dodaj(-1);
  for (let t = 0; t < cz.wieze.length; t++) dodaj(t);
  const pos = new Float32Array(3 * n), kind = new Uint8Array(n), ijk = new Int32Array(3 * n);
  for (let p = 0; p < n; p++) {
    const q = kolejnosc[p];
    pos[3 * p] = u.pos[3 * q]; pos[3 * p + 1] = u.pos[3 * q + 1]; pos[3 * p + 2] = u.pos[3 * q + 2];
    ijk[3 * p] = u.ijk[3 * q]; ijk[3 * p + 1] = u.ijk[3 * q + 1]; ijk[3 * p + 2] = u.ijk[3 * q + 2];
    kind[p] = u.kind[q];
  }
  return { pos, kind, ijk, czesci };
}

/**
 * Bity ścian węzła leżących na brzegu PRYZMATU budynku (sąsiednia komórka poza kolumnami: obok rzutu, nad kolumną,
 * pod gruntem) — w kolejności `KIER` (0 +x, 1 −x, 2 +y, 3 −y, 4 +z, 5 −z). Tę stronę rysuje kawałek siatki modelu;
 * ściany do pustych komórek W ŚRODKU pryzmatu (pomieszczenia między stropami) są wnętrzem budynku.
 */
export function bityPryzmatu(kol, ijk, n) {
  const { nx, ny, wys } = kol;
  const out = new Uint8Array(n);
  for (let q = 0; q < n; q++) {
    const i = ijk[3 * q], j = ijk[3 * q + 1], k = ijk[3 * q + 2];
    let b = 0;
    for (let d = 0; d < 6; d++) {
      const ii = i + KIER[d][0], jj = j + KIER[d][1], kk = k + KIER[d][2];
      if (ii < 0 || jj < 0 || ii >= nx || jj >= ny || kk < 0 || kk >= wys[jj * nx + ii]) b |= 1 << d;
    }
    out[q] = b;
  }
  return out;
}

/** Punkt siatki z atrybutami (pozycja, normalna — bez normalizacji, uv) — wierzchołek cięcia. */
const punkt = (x, y, z, nx, ny, nz, u, v) => ({ p: [x, y, z], n: [nx, ny, nz], t: [u, v] });
const mniejszy = (A, B) => A.p[0] < B.p[0] || (A.p[0] === B.p[0] && (A.p[1] < B.p[1] || (A.p[1] === B.p[1] && A.p[2] < B.p[2])));
/** Przecięcie krawędzi z płaszczyzną os = c: końce w stałej kolejności, więc dwa trójkąty ze wspólną krawędzią dostają ten sam punkt. */
function przetnij(A, B, os, c) {
  const P = mniejszy(A, B) ? A : B, Q = P === A ? B : A;
  const t = (c - P.p[os]) / (Q.p[os] - P.p[os]);
  const l = (a, b) => a + (b - a) * t;
  const X = punkt(l(P.p[0], Q.p[0]), l(P.p[1], Q.p[1]), l(P.p[2], Q.p[2]), l(P.n[0], Q.n[0]), l(P.n[1], Q.n[1]), l(P.n[2], Q.n[2]), l(P.t[0], Q.t[0]), l(P.t[1], Q.t[1]));
  X.p[os] = c;
  return X;
}
/** Wielokąt wypukły → [pod płaszczyzną os = c, nad nią] (Sutherland–Hodgman, kolejność wierzchołków zachowana). */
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
 * SIATKA MODELU POCIĘTA NA KAWAŁKI WĘZŁÓW: trójkąty przycięte płaszczyznami siatki komórek szablonu (x = gx0 + i · dx,
 * y = gy0 + j · dx, z = k · dx), każdy kawałek należy do węzła swojej komórki (komórka bez węzła — najbliższy węzeł po
 * komórkach, BFS). Obraz rysuje kawałek w ramie swojego węzła: w spoczynku to dokładnie siatka modelu (te same
 * pozycje, normalne i uv), po rozpadzie fasada jedzie z gruzem. o: { pozycje, indeksy, normalne, uv }, kol — kolumny,
 * n, ijk — węzły (kolejność końcowa). Wynik: { pos, nor, uv (Float32Array, trójkąty bez indeksu), wezel (Float32Array —
 * numer węzła wierzchołka), nTroj, maKawalek (Uint8Array n) }.
 */
export function pocietaSiatka(o, kol, n, ijk) {
  const { nx, ny, gx0, gy0, dx } = kol;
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
  const P = o.pozycje, N = o.normalne, T = o.uv, I = o.indeksy;
  const nV = I ? I.length : P.length / 3;
  const pos = [], nor = [], uvs = [], wez = [];
  const licz = new Uint32Array(n);
  const plaszczyzny = (os, lo, hi) => {
    const base = os === 0 ? gx0 : os === 1 ? gy0 : 0;
    const ile = os === 0 ? nx : os === 1 ? ny : nz;
    const out = [];
    for (let m = Math.max(1, Math.ceil((lo - base) / dx)); m <= Math.min(ile - 1, Math.floor((hi - base) / dx)); m++) {
      const c = base + m * dx;
      if (c > lo + 1e-5 && c < hi - 1e-5) out.push(c);
    }
    return out;
  };
  const wierz = (v) => punkt(P[3 * v], P[3 * v + 1], P[3 * v + 2], N ? N[3 * v] : 0, N ? N[3 * v + 1] : 0, N ? N[3 * v + 2] : 1, T ? T[2 * v] : 0, T ? T[2 * v + 1] : 0);
  for (let t = 0; t + 2 < nV; t += 3) {
    const v0 = I ? I[t] : t, v1 = I ? I[t + 1] : t + 1, v2 = I ? I[t + 2] : t + 2;
    let lista = [[wierz(v0), wierz(v1), wierz(v2)]];
    for (let os = 0; os < 3; os++) {
      const nowa = [];
      for (const w of lista) {
        let lo = Infinity, hi = -Infinity;
        for (const X of w) { lo = Math.min(lo, X.p[os]); hi = Math.max(hi, X.p[os]); }
        let reszta = w;
        for (const c of plaszczyzny(os, lo, hi)) {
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
      const k = Math.min(nz - 1, Math.max(0, Math.floor(cz / dx)));
      const q = wl[(k * ny + j) * nx + i];
      if (q < 0) continue;
      for (let e = 1; e + 1 < w.length; e++) {
        const A = w[0], B = w[e], Cc = w[e + 1];
        const ux = B.p[0] - A.p[0], uy = B.p[1] - A.p[1], uz = B.p[2] - A.p[2];
        const vx = Cc.p[0] - A.p[0], vy = Cc.p[1] - A.p[1], vz = Cc.p[2] - A.p[2];
        const cr = (uy * vz - uz * vy) ** 2 + (uz * vx - ux * vz) ** 2 + (ux * vy - uy * vx) ** 2;
        if (cr < 1e-12) continue;
        for (const X of [A, B, Cc]) { pos.push(X.p[0], X.p[1], X.p[2]); nor.push(X.n[0], X.n[1], X.n[2]); uvs.push(X.t[0], X.t[1]); wez.push(q); }
        licz[q]++;
      }
    }
  }
  const maKawalek = new Uint8Array(n);
  for (let q = 0; q < n; q++) maKawalek[q] = licz[q] > 0 ? 1 : 0;
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), uv: new Float32Array(uvs), wezel: new Float32Array(wez), nTroj: wez.length / 3, maKawalek };
}

/**
 * Gięcie punktu modelu po łuku — ten sam wzór co `wygnijPunkt` w `src/game/cityPlan/giecieBudynkow.js` (moduł renderu
 * nie importuje gry; zgodność pilnuje `tests/wokseleBudynkiGiete.test.mjs`). Front x wzdłuż łuku na y = yF, y − yF w głąb.
 */
function wygnijWezel(x, y, kappa, yF, out) {
  const k = Math.abs(kappa) < 1e-6 ? (kappa < 0 ? -1e-6 : 1e-6) : kappa;
  const a = k * x, s = Math.sin(a), c = Math.cos(a), h = Math.sin(a / 2);
  const d = y - yF;
  out[0] = s / k - s * d;
  out[1] = yF + (2 * h * h) / k + c * d;
  return out;
}

/**
 * KONTAKT KOŃCÓW ELEMENTU (pierzeja: sąsiednie elementy stoją `szczelina` od siebie): promień sfery kontaktu węzła
 * `rk` nie sięga dalej niż do połowy szczeliny za koniec elementu (xMin, xMax — zasięg frontu w PROSTYM modelu),
 * z gięciem — odległość do końca × skala wzdłuż frontu 1 − κ·(y − yF). Bez tego węzły końców dwóch obudzonych
 * sąsiadów (4–5 m od końca, sfera 4,05–4,95) zachodziły na siebie i odpychały elementy przy pobudce. Najmniej 0,5.
 * `pos` — pozycje w prostym modelu, `rk` zmieniany w miejscu.
 */
export function przytnijKontaktyKoncow(pos, n, rk, xMin, xMax, kappa = 0, yF = 0, szczelina = 0.3) {
  for (let q = 0; q < n; q++) {
    const x = pos[3 * q], y = pos[3 * q + 1];
    const s = Math.max(0, 1 - kappa * (y - yF));
    const lim = Math.max(0.5, s * Math.min(x - xMin, xMax - x) + szczelina / 2);
    if (rk[q] > lim) rk[q] = lim;
  }
  return rk;
}

/**
 * Pełny szablon budynku: siatka modelu → mapa dachów → kolumny → układ → części (podest, wieże — ciągłe zakresy
 * węzłów) → wypiek `zbuduj` z materiałem miasta (budynek gięty: na pozycjach wygiętych) → bity ścian na brzegu
 * pryzmatu → siatka modelu pocięta na kawałki węzłów (gdy są normalne).
 * o: { pozycje (Float32Array xyz modelu, Z w górę), indeksy (Uint32Array | Uint16Array | null), normalne, uv (do
 * kawałków), dx, g (grawitacja sceny, materiał skaluje się z nią), nakladka (parametry budowy ponad materiał miasta),
 * klucz (nazwa modelu), prog, uklad (UKLAD_SZABLONU), czesci (CZESCI_SZABLONU), giecie ({ kappa, yF } — budynek gięty),
 * konce ({ xMin, xMax, szczelina } — element pierzei) }. Wynik: { klucz, dx, n, nx, ny, nz, gx0, gy0, wys (kolumny —
 * promień kursora po stronie CPU), w (wypiek: tablice na węzeł i wiązanie, stałe sceny; gięty — także `katWiazan`,
 * `b0Luk`), posModelu (pozycje węzłów w prostym modelu), czesci, kolCzesc, zewn (bity ścian brzegu pryzmatu), siatka
 * (albo null), sieroty, giecie, czasMs }. Kolumny, części, ijk i kolejność węzłów nie zależą od gięcia.
 */
export function szablonBudynku(o) {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const dx = o.dx ?? DX_SZABLONU;
  const mapa = mapaDachow(o.pozycje, o.indeksy ?? null, dx / 4);
  const kol = kolumnyWokseli(mapa, dx, { prog: o.prog ?? 0.5 });
  const u0 = ukladSzablonu(kol, o.uklad ?? UKLAD_SZABLONU);
  const cz = czesciKolumn(kol, o.czesci ?? CZESCI_SZABLONU);
  const u = { ...u0, ...przestawCzesci(u0, kol, cz) };
  const klucz = o.klucz ?? 'model';
  const kappa = o.giecie?.kappa ?? 0, yF = o.giecie?.yF ?? 0, giety = kappa !== 0;
  let posW = u.pos;
  if (giety) {
    posW = new Float32Array(u.pos.length);
    const t = [0, 0];
    for (let q = 0; q < u.n; q++) {
      wygnijWezel(u.pos[3 * q], u.pos[3 * q + 1], kappa, yF, t);
      posW[3 * q] = t[0]; posW[3 * q + 1] = t[1]; posW[3 * q + 2] = u.pos[3 * q + 2];
    }
  }
  const scena = {
    n: u.n, dx, pos: posW, kind: u.kind, ijk: u.ijk, grupa: new Uint8Array(u.n), vel0: null,
    g: o.g ?? 400, gruntZ: 0, kotwice: true, kluczStatyki: `szablon:${klucz}:dx${dx}${giety ? `:k${kappa}:yF${yF}` : ''}`,
    meta: { typ: 'miasto', dx, nz: Math.max(1, kol.nz), h: kol.nz * dx, budynki: [{ start: 0, n: u.n, klucz }], grupy: [{ nazwa: 'wieza', start: 0, n: u.n }] },
  };
  const par = parametry({ ...MATERIAL_MIASTA, klasy: KLASY_MIASTA, ...(o.nakladka ?? {}) });
  const w = zbuduj(scena, par);
  if (giety) {
    // kąt wiązania = κ · x środka (prosty model), krzywizna spoczynkowa linii osi x przez węzeł: |x_a + x_b − 2 x| na łuku
    // o promieniu ρ = 1/κ − (y − yF) przy kroku dx — 2 |ρ| (1 − cos κ·dx)
    const katWiazan = new Float32Array(STRONA * u.n), b0Luk = new Float32Array(u.n);
    const c1 = 1 - Math.cos(kappa * dx);
    for (let q = 0; q < u.n; q++) {
      b0Luk[q] = 2 * Math.abs(1 / kappa - (u.pos[3 * q + 1] - yF)) * c1;
      for (let d = 0; d < STRONA; d++) {
        const j = w.nbr[STRONA * q + d];
        if (j >= 0) katWiazan[STRONA * q + d] = kappa * 0.5 * (u.pos[3 * q] + u.pos[3 * j]);
      }
    }
    w.katWiazan = katWiazan;
    w.b0Luk = b0Luk;
    // ŚCIŚNIĘTY TYŁ (κ > 0): węzły co drugą komórkę wzdłuż łuku (para spoza sąsiedztwa ijk, bez wyjątku kontaktu) stoją
    // 2 · dx · s · sin(κ dx)/(κ dx) od siebie — przy s ≈ 0,46 (wieża `h` na łuku 42 m) ~9,3 m, a sfery kontaktu to do
    // 9,9 m: budynek odpychał sam siebie i wybuchał. Sfera najwyżej s · dx · 0,99 − 0,05.
    for (let q = 0; q < u.n; q++) {
      const sq = 1 - kappa * (u.pos[3 * q + 1] - yF);
      if (sq < 1) w.rk[q] = Math.min(w.rk[q], Math.max(0.5, sq * dx * 0.99 - 0.05));
    }
  }
  if (o.konce) przytnijKontaktyKoncow(u.pos, u.n, w.rk, o.konce.xMin, o.konce.xMax, kappa, yF, o.konce.szczelina ?? 0.3);
  const zewn = bityPryzmatu(kol, u.ijk, u.n);
  const siatka = o.normalne ? pocietaSiatka(o, kol, u.n, u.ijk) : null;
  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return {
    klucz, dx, n: u.n, nx: kol.nx, ny: kol.ny, nz: kol.nz, gx0: kol.gx0, gy0: kol.gy0, wys: kol.wys, w,
    posModelu: u.pos, czesci: u.czesci, kolCzesc: cz.kolCzesc, zewn, siatka, sieroty: u.sieroty,
    giecie: giety ? { kappa, yF } : null, czasMs: t1 - t0,
  };
}

/** Bufory szablonu do przeniesienia między wątkami (postMessage, lista transfer). */
export function buforySzablonu(sz) {
  const w = sz.w, out = new Set();
  for (const k of ['pos', 'kind', 'ijk', 'grupa', 'nbr', 'R0', 'Ft', 'Fc', 'iT', 'iC', 'klasaW', 'iN0', 'aLos', 'rozlewW', 'szokW', 'kUd', 'bMax2W', 'rk', 'bezG', 'ziarnoW', 'flagi', 'L', 'F0', 'f0', 'maska', 'etyk', 'nieruchomy', 'lutKier', 'kruszTab', 'wa', 'wb', 'wd', 'katWiazan', 'b0Luk']) {
    if (w[k]?.buffer) out.add(w[k].buffer);
  }
  for (const a of [sz.wys, sz.kolCzesc, sz.zewn, sz.posModelu, sz.siatka?.pos, sz.siatka?.nor, sz.siatka?.uv, sz.siatka?.wezel, sz.siatka?.maKawalek]) if (a?.buffer) out.add(a.buffer);
  return [...out];
}
