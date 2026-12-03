// Generator statków 3D — fizyka okrętu: PRZYPIĘCIE OBRAZU DO KOMÓREK (moduł czysty: bez three, bez DOM, bez silnika).
//
// Zasada: komórka siatki fizyki (`fizyka/siatka.js`) zabiera wszystko, co leży NAD nią (kolumna w osi Z). Zniszczona
// komórka — znika jej geometria; komórka odcięta z wrakiem — jej geometria jedzie z pozą wraku (`StanCiala.ciala`).
// Geometria poza szablonem (okapy płyt, beczki silników, lufy, maszty) dostaje najbliższą komórkę szablonu.
//
//  - `przypnijSzkielet(szkielet, s, ind)` — graf belek (`semantyka.szkielet` / `szkielet.json`): węzeł → komórka,
//    belka → ODCINKI po komórkach (rzut belki pocięty liniami siatki; każdy odcinek ma jedną komórkę), więc belka nad
//    granicą dziury pęka dokładnie na linii komórek, a nie wisi.
//  - `komorkiTrojkatow(pos, idx, s, ind)` — trójkąt → komórka pod środkiem (tablica na trójkąt). Trójkąt nad granicą
//    komórek należy do jednej z nich w całości: po zniszczeniu sąsiedniej komórki albo odcięciu jego wierzchołki
//    wystają nad cudzą komórkę („rozdarcie”, liczy `rozdarteTrojkaty`).
//  - `przytnijDoSiatki(czesc, s, ind)` — część kontraktu (pos / nor / idx / dane / dane2) pocięta liniami siatki: każdy
//    trójkąt leży nad jedną komórką, wierzchołki powielone na granicach komórek; wynik niesie `komorka` na wierzchołek
//    (Float32Array — atrybut dla shadera) i na trójkąt. Zero rozdarć z konstrukcji, kosztem trójkątów.
import { kotwicaPunktu, odlegloscOdKomorki, ixZ, iyZ } from './siatka.js';

const EPS = 1e-4;   // j. — linia siatki bliżej wierzchołka niż to nie tnie trójkąta

/**
 * Graf belek → komórki.
 * @param {{ wezly: ArrayLike<number>, belki: { a: number, b: number }[] }} szkielet  węzły w układzie okrętu (x, y, z)
 * @returns {{ wezelKomorka: Int32Array, wezelOdl: Float32Array, odcBelka: Int32Array, odcT0: Float32Array,
 *             odcT1: Float32Array, odcKomorka: Int32Array, odcOdl: Float32Array, belkaOdc0: Int32Array }}
 *   wezelOdl / odcOdl — odległość węzła / środka odcinka od kwadratu kotwicy (0 — leży nad nią);
 *   odcinki belki b: odc[belkaOdc0[b] … belkaOdc0[b+1]), t0..t1 — część długości belki (od a do b)
 */
export function przypnijSzkielet(szkielet, s, ind) {
  const W = szkielet.wezly, nW = Math.floor(W.length / 3);
  const wezelKomorka = new Int32Array(nW), wezelOdl = new Float32Array(nW);
  for (let i = 0; i < nW; i++) {
    const x = W[i * 3], y = W[i * 3 + 1];
    const k = kotwicaPunktu(s, ind, x, y);
    wezelKomorka[i] = k;
    wezelOdl[i] = odlegloscOdKomorki(s, k, x, y);
  }
  const nB = szkielet.belki.length;
  const belkaOdc0 = new Int32Array(nB + 1);
  const ob = [], o0 = [], o1 = [], ok = [], od = [];
  const ts = [];
  for (let bi = 0; bi < nB; bi++) {
    belkaOdc0[bi] = ob.length;
    const { a, b } = szkielet.belki[bi];
    const ax = W[a * 3], ay = W[a * 3 + 1], bx = W[b * 3], by = W[b * 3 + 1];
    // parametry przecięć rzutu z liniami siatki
    ts.length = 0; ts.push(0, 1);
    const dx = bx - ax, dy = by - ay;
    if (Math.abs(dx) > EPS) {
      const i0 = Math.ceil((Math.min(ax, bx) - s.X0) / s.cs), i1 = Math.floor((Math.max(ax, bx) - s.X0) / s.cs);
      for (let i = i0; i <= i1; i++) { const t = (s.X0 + i * s.cs - ax) / dx; if (t > 1e-6 && t < 1 - 1e-6) ts.push(t); }
    }
    if (Math.abs(dy) > EPS) {
      const j0 = Math.ceil((Math.min(ay, by) - s.Y0) / s.cs), j1 = Math.floor((Math.max(ay, by) - s.Y0) / s.cs);
      for (let j = j0; j <= j1; j++) { const t = (s.Y0 + j * s.cs - ay) / dy; if (t > 1e-6 && t < 1 - 1e-6) ts.push(t); }
    }
    ts.sort((p, q) => p - q);
    let tPrev = 0, kPrev = -2;
    for (let q = 1; q < ts.length; q++) {
      const t1 = ts[q];
      if (t1 - tPrev < 1e-9) continue;
      const tm = (tPrev + t1) * 0.5, mx = ax + dx * tm, my = ay + dy * tm;
      const k = kotwicaPunktu(s, ind, mx, my);
      if (k === kPrev && ob.length > belkaOdc0[bi]) {
        o1[o1.length - 1] = t1;                    // ta sama kotwica (np. kilka komórek poza szablonem) — jeden odcinek
      } else {
        ob.push(bi); o0.push(tPrev); o1.push(t1); ok.push(k); od.push(odlegloscOdKomorki(s, k, mx, my));
      }
      kPrev = k; tPrev = t1;
    }
  }
  belkaOdc0[nB] = ob.length;
  return {
    wezelKomorka, wezelOdl,
    odcBelka: Int32Array.from(ob), odcT0: Float32Array.from(o0), odcT1: Float32Array.from(o1),
    odcKomorka: Int32Array.from(ok), odcOdl: Float32Array.from(od), belkaOdc0,
  };
}

/**
 * Trójkąt → komórka pod jego środkiem (poza szablonem — najbliższa komórka szablonu).
 * @returns {{ komorka: Int32Array, odl: Float32Array }}  odl — odległość środka od kwadratu kotwicy
 */
export function komorkiTrojkatow(pos, idx, s, ind) {
  const n = Math.floor(idx.length / 3);
  const komorka = new Int32Array(n), odl = new Float32Array(n);
  for (let t = 0; t < n; t++) {
    const a = idx[t * 3] * 3, b = idx[t * 3 + 1] * 3, c = idx[t * 3 + 2] * 3;
    const x = (pos[a] + pos[b] + pos[c]) / 3, y = (pos[a + 1] + pos[b + 1] + pos[c + 1]) / 3;
    const k = kotwicaPunktu(s, ind, x, y);
    komorka[t] = k;
    odl[t] = odlegloscOdKomorki(s, k, x, y);
  }
  return { komorka, odl };
}

/**
 * Część kontraktu przypięta do komórek BEZ cięcia (wariant A obrazu): trójkąt należy do komórki pod swoim środkiem
 * (`komorkiTrojkatow`), a wierzchołek wspólny dla trójkątów RÓŻNYCH komórek jest powielany — każdy trójkąt ma więc trzy
 * wierzchołki z tą samą komórką i shader może go zwinąć w punkt w całości (nic się nie rozciąga). Atrybuty kopii są
 * identyczne z oryginałem. Wierzchołki bez trójkąta dostają komórkę pod sobą.
 * @param {{ pos: Float32Array, nor: Float32Array, idx: ArrayLike<number>, dane?: Float32Array, dane2?: Float32Array }} czesc
 * @returns {{ pos: Float32Array, nor: Float32Array, idx: Uint32Array, dane: Float32Array | null, dane2: Float32Array | null,
 *             komorka: Float32Array, komorkaTr: Int32Array, powielone: number }}
 */
export function przypnijCzesc(czesc, s, ind) {
  const P = czesc.pos, N = czesc.nor, I = czesc.idx, D = czesc.dane || null, D2 = czesc.dane2 || null;
  const n = Math.floor(P.length / 3), nT = Math.floor(I.length / 3);
  const { komorka: komTr } = komorkiTrojkatow(P, I, s, ind);
  const kw = new Int32Array(n).fill(-3);          // komórka wierzchołka (−3 — jeszcze bez trójkąta)
  const kopie = new Map();                        // v · 65536 + (k + 1) → nowy wierzchołek
  const zrodlo = [];                              // nowe wierzchołki ponad n: indeks wierzchołka wejścia
  const kom = [];                                 // …i ich komórki
  const idx = new Uint32Array(nT * 3);
  for (let t = 0; t < nT; t++) {
    const k = komTr[t];
    for (let j = 0; j < 3; j++) {
      const v = I[t * 3 + j];
      let o = v;
      if (kw[v] === -3) kw[v] = k;
      else if (kw[v] !== k) {
        const klucz = v * 65536 + (k + 1);
        o = kopie.get(klucz);
        if (o === undefined) { o = n + zrodlo.length; zrodlo.push(v); kom.push(k); kopie.set(klucz, o); }
      }
      idx[t * 3 + j] = o;
    }
  }
  const m = n + zrodlo.length;
  const pos = new Float32Array(m * 3), nor = new Float32Array(m * 3);
  const dane = D ? new Float32Array(m * 4) : null, dane2 = D2 ? new Float32Array(m * 4) : null;
  const komorka = new Float32Array(m);
  pos.set(P.subarray(0, n * 3)); nor.set(N.subarray(0, n * 3));
  if (dane) dane.set(D.subarray(0, n * 4));
  if (dane2) dane2.set(D2.subarray(0, n * 4));
  for (let v = 0; v < n; v++) komorka[v] = kw[v] !== -3 ? kw[v] : kotwicaPunktu(s, ind, P[v * 3], P[v * 3 + 1]);
  for (let i = 0; i < zrodlo.length; i++) {
    const v = zrodlo[i], o = n + i;
    pos[o * 3] = P[v * 3]; pos[o * 3 + 1] = P[v * 3 + 1]; pos[o * 3 + 2] = P[v * 3 + 2];
    nor[o * 3] = N[v * 3]; nor[o * 3 + 1] = N[v * 3 + 1]; nor[o * 3 + 2] = N[v * 3 + 2];
    if (dane) for (let c = 0; c < 4; c++) dane[o * 4 + c] = D[v * 4 + c];
    if (dane2) for (let c = 0; c < 4; c++) dane2[o * 4 + c] = D2[v * 4 + c];
    komorka[o] = kom[i];
  }
  return { pos, nor, idx, dane, dane2, komorka, komorkaTr: komTr, powielone: zrodlo.length };
}

/**
 * KAWAŁKI komórki (żywe zniszczenia — obraz rozrywa zabitą komórkę na kawałki, `obraz/materialy.js`): w części już
 * przypiętej (`przypnijCzesc` — każdy trójkąt ma jedną komórkę na wszystkich wierzchołkach) trójkąty jednej komórki
 * łączą się w spójne kawałki (wierzchołki sklejone po położeniu, 0,02 j. — siatki z płaskimi normalnymi mają ściany
 * na osobnych wierzchołkach); kawałek większy niż `bokMax` j. (płyta przez całą komórkę, kratownica sklejona w węzłach)
 * dzieli się na ćwiartki komórki i pasy wysokości `pasZ` j. Każda część rysuje się osobną siatką na materiał, więc płyty
 * pancerza, belki i rury lecą osobno. Wierzchołek wspólny dla trójkątów różnych kawałków jest powielany (atrybuty bez
 * zmian), więc kawałek obraca się w całości.
 * Wynik: część z polem `kawalek` (Float32Array 4n — środek kawałka x, y, z w układzie okrętu i jego promień [j.]).
 * @param {{ pos: Float32Array, nor: Float32Array, idx: ArrayLike<number>, dane?: Float32Array, dane2?: Float32Array, komorka: Float32Array }} czesc
 * @param {{ X0: number, Y0: number, cs: number }} s
 */
export function kawalkiCzesci(czesc, s, { bokMax = 16, pasZ = 12, kwant = 0.02 } = {}) {
  const P = czesc.pos, I = czesc.idx, K = czesc.komorka;
  const n = Math.floor(P.length / 3), nT = Math.floor(I.length / 3);
  // — sklejenie po położeniu w obrębie komórki: tablica mieszająca z adresowaniem otwartym
  let cap = 1; while (cap < n * 2) cap <<= 1;
  const tab = new Int32Array(cap).fill(-1);
  const rep = new Int32Array(n);
  const q = (v) => Math.round(v / kwant);
  for (let v = 0; v < n; v++) {
    const qx = q(P[v * 3]), qy = q(P[v * 3 + 1]), qz = q(P[v * 3 + 2]), kk = K[v] | 0;
    let h = Math.imul(qx, 73856093) ^ Math.imul(qy, 19349663) ^ Math.imul(qz, 83492791) ^ Math.imul(kk + 7, 2654435761);
    h = (h >>> 0) & (cap - 1);
    for (;;) {
      const u = tab[h];
      if (u < 0) { tab[h] = v; rep[v] = v; break; }
      if ((K[u] | 0) === kk && q(P[u * 3]) === qx && q(P[u * 3 + 1]) === qy && q(P[u * 3 + 2]) === qz) { rep[v] = u; break; }
      h = (h + 1) & (cap - 1);
    }
  }
  // — spójne składowe trójkątów (zbiory rozłączne na reprezentantach)
  const par = new Int32Array(n);
  for (let v = 0; v < n; v++) par[v] = v;
  const znajdz = (x) => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
  const polacz = (a, b) => { a = znajdz(a); b = znajdz(b); if (a !== b) par[a < b ? b : a] = a < b ? a : b; };
  for (let t = 0; t < nT; t++) {
    const a = rep[I[t * 3]], b = rep[I[t * 3 + 1]], c = rep[I[t * 3 + 2]];
    polacz(a, b); polacz(a, c);
  }
  // pudła składowych (indeks: korzeń)
  const bx0 = new Float32Array(n).fill(Infinity), bx1 = new Float32Array(n).fill(-Infinity);
  const by0 = new Float32Array(n).fill(Infinity), by1 = new Float32Array(n).fill(-Infinity);
  const bz0 = new Float32Array(n).fill(Infinity), bz1 = new Float32Array(n).fill(-Infinity);
  const korzen = new Int32Array(nT);
  for (let t = 0; t < nT; t++) {
    const r = znajdz(rep[I[t * 3]]);
    korzen[t] = r;
    for (let j = 0; j < 3; j++) {
      const v = I[t * 3 + j], x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2];
      if (x < bx0[r]) bx0[r] = x; if (x > bx1[r]) bx1[r] = x;
      if (y < by0[r]) by0[r] = y; if (y > by1[r]) by1[r] = y;
      if (z < bz0[r]) bz0[r] = z; if (z > bz1[r]) bz1[r] = z;
    }
  }
  // — kawałek trójkąta: składowa, a duża — ćwiartka komórki × pas wysokości (środek trójkąta)
  const id = new Map();
  const kawTr = new Int32Array(nT);
  const h = s.cs * 0.5;
  for (let t = 0; t < nT; t++) {
    const r = korzen[t];
    let pod = 0;
    if (Math.max(bx1[r] - bx0[r], by1[r] - by0[r], bz1[r] - bz0[r]) > bokMax) {
      const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
      const mx = (P[a] + P[b] + P[c]) / 3, my = (P[a + 1] + P[b + 1] + P[c + 1]) / 3, mz = (P[a + 2] + P[b + 2] + P[c + 2]) / 3;
      const sx = Math.floor((mx - s.X0) / h) & 1, sy = Math.floor((my - s.Y0) / h) & 1;
      const sz = Math.min(15, Math.max(0, Math.floor((mz - bz0[r]) / pasZ)));
      pod = 1 + sx + 2 * sy + 4 * sz;
    }
    const klucz = r * 128 + pod;
    let k = id.get(klucz);
    if (k === undefined) { k = id.size; id.set(klucz, k); }
    kawTr[t] = k;
  }
  // — środek (ważony polem) i promień kawałka
  const nK = id.size;
  const sx = new Float64Array(nK), sy = new Float64Array(nK), sz = new Float64Array(nK), sw = new Float64Array(nK);
  const kx0 = new Float32Array(nK).fill(Infinity), kx1 = new Float32Array(nK).fill(-Infinity);
  const ky0 = new Float32Array(nK).fill(Infinity), ky1 = new Float32Array(nK).fill(-Infinity);
  const kz0 = new Float32Array(nK).fill(Infinity), kz1 = new Float32Array(nK).fill(-Infinity);
  for (let t = 0; t < nT; t++) {
    const k = kawTr[t];
    const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
    const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
    const w = Math.sqrt(cx * cx + cy * cy + cz * cz) * 0.5 + 1e-6;
    sx[k] += w * (P[a] + P[b] + P[c]) / 3; sy[k] += w * (P[a + 1] + P[b + 1] + P[c + 1]) / 3; sz[k] += w * (P[a + 2] + P[b + 2] + P[c + 2]) / 3;
    sw[k] += w;
    for (const o of [a, b, c]) {
      if (P[o] < kx0[k]) kx0[k] = P[o]; if (P[o] > kx1[k]) kx1[k] = P[o];
      if (P[o + 1] < ky0[k]) ky0[k] = P[o + 1]; if (P[o + 1] > ky1[k]) ky1[k] = P[o + 1];
      if (P[o + 2] < kz0[k]) kz0[k] = P[o + 2]; if (P[o + 2] > kz1[k]) kz1[k] = P[o + 2];
    }
  }
  // — powielenie wierzchołków na granicach kawałków (jak przypnijCzesc)
  const kw = new Int32Array(n).fill(-1);
  const kopie = new Map();
  const zrodlo = [], kawKopii = [];
  const idx = new Uint32Array(nT * 3);
  for (let t = 0; t < nT; t++) {
    const k = kawTr[t];
    for (let j = 0; j < 3; j++) {
      const v = I[t * 3 + j];
      let o = v;
      if (kw[v] === -1) kw[v] = k;
      else if (kw[v] !== k) {
        const klucz = v * 4194304 + k;
        o = kopie.get(klucz);
        if (o === undefined) { o = n + zrodlo.length; zrodlo.push(v); kawKopii.push(k); kopie.set(klucz, o); }
      }
      idx[t * 3 + j] = o;
    }
  }
  const m = n + zrodlo.length;
  const kopiuj = (src, w) => {
    if (!src) return null;
    const out = new Float32Array(m * w);
    out.set(src.subarray(0, n * w));
    for (let i = 0; i < zrodlo.length; i++) for (let c = 0; c < w; c++) out[(n + i) * w + c] = src[zrodlo[i] * w + c];
    return out;
  };
  const kawalek = new Float32Array(m * 4);
  const piszKaw = (o, k) => {
    const w = sw[k] || 1;
    kawalek[o * 4] = sx[k] / w; kawalek[o * 4 + 1] = sy[k] / w; kawalek[o * 4 + 2] = sz[k] / w;
    kawalek[o * 4 + 3] = Math.max(0.5, 0.5 * Math.max(kx1[k] - kx0[k], ky1[k] - ky0[k], kz1[k] - kz0[k]));
  };
  for (let v = 0; v < n; v++) {
    if (kw[v] >= 0) piszKaw(v, kw[v]);
    else { kawalek[v * 4] = P[v * 3]; kawalek[v * 4 + 1] = P[v * 3 + 1]; kawalek[v * 4 + 2] = P[v * 3 + 2]; kawalek[v * 4 + 3] = 0.5; }
  }
  for (let i = 0; i < zrodlo.length; i++) piszKaw(n + i, kawKopii[i]);
  return {
    ...czesc,
    pos: kopiuj(P, 3), nor: kopiuj(czesc.nor, 3), idx,
    dane: kopiuj(czesc.dane || null, 4), dane2: kopiuj(czesc.dane2 || null, 4), komorka: kopiuj(K, 1),
    kawalek, liczbaKawalkow: nK, powieloneKawalki: zrodlo.length,
  };
}

/** Wierzchołek → komórka pod nim (poza szablonem — najbliższa komórka szablonu). Float32Array — atrybut dla shadera. */
export function komorkiWierzcholkow(pos, s, ind) {
  const n = Math.floor(pos.length / 3), out = new Float32Array(n);
  for (let v = 0; v < n; v++) out[v] = kotwicaPunktu(s, ind, pos[v * 3], pos[v * 3 + 1]);
  return out;
}

/**
 * Trójkąty „rozdarte” w danym stanie: trójkąt przypięty do komórki A, którego wierzchołek (przesunięty o 1e-3 j. ku
 * środkowi trójkąta) leży nad komórką szablonu należącą TERAZ do innego ciała niż A albo martwą (lub odwrotnie: A martwa,
 * a wierzchołek nad żywą). `cialo` — `StanCiala.cialo`. Zwraca liczniki i pudło rozdarć w układzie okrętu.
 */
export function rozdarteTrojkaty(pos, idx, komTr, s, cialo) {
  const n = Math.floor(idx.length / 3);
  let doMartwej = 0, doInnegoCiala = 0, martweNadZywa = 0;
  const pudlo = [Infinity, Infinity, -Infinity, -Infinity];
  const nad = (x, y) => {
    const ix = ixZ(s, x), iy = iyZ(s, y);
    if (ix < 0 || iy < 0 || ix >= s.nx || iy >= s.ny) return -2;
    return cialo[ix + iy * s.nx];
  };
  for (let t = 0; t < n; t++) {
    const kA = komTr[t];
    const cA = kA >= 0 ? cialo[kA] : -2;
    const i0 = idx[t * 3] * 3, i1 = idx[t * 3 + 1] * 3, i2 = idx[t * 3 + 2] * 3;
    const mx = (pos[i0] + pos[i1] + pos[i2]) / 3, my = (pos[i0 + 1] + pos[i1 + 1] + pos[i2 + 1]) / 3;
    let roz = 0;
    for (const v of [i0, i1, i2]) {
      let x = pos[v], y = pos[v + 1];
      const dx = mx - x, dy = my - y, d = Math.sqrt(dx * dx + dy * dy);
      if (d > 1e-9) { x += dx / d * 1e-3; y += dy / d * 1e-3; }
      const c = nad(x, y);
      if (c === -2) continue;                                   // poza szablonem — nie ma czego porównać
      if (cA >= 0 && c === -1) { roz = 1; break; }
      if (cA >= 0 && c >= 0 && c !== cA) { roz = 2; break; }
      if (cA === -1 && c >= 0) { roz = 3; break; }
    }
    if (!roz) continue;
    if (roz === 1) doMartwej++; else if (roz === 2) doInnegoCiala++; else martweNadZywa++;
    if (mx < pudlo[0]) pudlo[0] = mx; if (my < pudlo[1]) pudlo[1] = my;
    if (mx > pudlo[2]) pudlo[2] = mx; if (my > pudlo[3]) pudlo[3] = my;
  }
  return { doMartwej, doInnegoCiala, martweNadZywa, razem: doMartwej + doInnegoCiala + martweNadZywa, pudlo };
}

// ------------------------------------------------------------------------------------------ cięcie liniami siatki

/** Wielokąt (lista wierzchołków-tablic atrybutów) przecięty linią oś = c → [≤ c, ≥ c]. */
function podzielWielokat(w, os, c, A) {
  const lewy = [], prawy = [];
  for (let i = 0, n = w.length; i < n; i++) {
    const p = w[i], q = w[(i + 1) % n];
    const dp = p[os] - c, dq = q[os] - c;
    if (dp <= 0) lewy.push(p);
    if (dp >= 0) prawy.push(p);
    if ((dp < 0 && dq > 0) || (dp > 0 && dq < 0)) {
      const t = dp / (dp - dq);
      const r = new Float64Array(A);
      for (let k = 0; k < A; k++) r[k] = p[k] + (q[k] - p[k]) * t;
      r[os] = c;
      // kanały dyskretne (id płyty, rodzaj lica, ziarno wzoru) z pierwszego wierzchołka — nie interpolowane
      r[8] = p[8]; r[9] = p[9]; if (A > 13) r[13] = p[13];
      lewy.push(r); prawy.push(r);
    }
  }
  return [lewy, prawy];
}

/**
 * Część kontraktu pocięta liniami siatki komórek: każdy trójkąt wyniku leży nad JEDNĄ komórką (kotwica — komórka pod
 * środkiem trójkąta albo najbliższa komórka szablonu), a wierzchołek wspólny dla trójkątów różnych komórek jest
 * powielany. Trójkąty bez linii siatki w pudle zachowują swoje wierzchołki (z powieleniem tylko na granicy kotwic).
 * Atrybuty interpolowane liniowo (normalna — znormalizowana); `dane.z`, `dane.w`, `dane2.w` (kanały dyskretne) — z
 * wierzchołka trójkąta.
 * @param {{ pos: Float32Array, nor: Float32Array, idx: ArrayLike<number>, dane: Float32Array, dane2?: Float32Array }} czesc
 * @returns {{ pos: Float32Array, nor: Float32Array, idx: Uint32Array, dane: Float32Array, dane2: Float32Array | null,
 *             komorka: Float32Array, komorkaTr: Int32Array, odlTr: Float32Array, zrodloTr: Int32Array, pociete: number }}
 *   komorka — kotwica na wierzchołek (atrybut), komorkaTr / odlTr — na trójkąt, zrodloTr — trójkąt części wejściowej,
 *   pociete — ile trójkątów wejścia przecięła siatka
 */
export function przytnijDoSiatki(czesc, s, ind) {
  const P = czesc.pos, Nn = czesc.nor, I = czesc.idx, D = czesc.dane, D2 = czesc.dane2 || null;
  const A = D2 ? 14 : 10;
  const pos = [], nor = [], dane = [], dane2 = D2 ? [] : null, kom = [];
  const idx = [], komTr = [], odlTr = [], zrTr = [];
  const mapa = new Map();               // wierzchołek wejścia · 2^20 + komórka → wierzchołek wyjścia
  const zrodlo = new WeakMap();         // atrybuty wierzchołka wejścia (w cięciu) → jego indeks
  const wspolne = new Map();            // punkt cięcia (obiekt) → (komórka → wierzchołek wyjścia), w obrębie trójkąta
  let nV = 0, pociete = 0;
  const atr = (v) => {
    const r = new Float64Array(A);
    r[0] = P[v * 3]; r[1] = P[v * 3 + 1]; r[2] = P[v * 3 + 2];
    r[3] = Nn[v * 3]; r[4] = Nn[v * 3 + 1]; r[5] = Nn[v * 3 + 2];
    r[6] = D[v * 4]; r[7] = D[v * 4 + 1]; r[8] = D[v * 4 + 2]; r[9] = D[v * 4 + 3];
    if (D2) { r[10] = D2[v * 4]; r[11] = D2[v * 4 + 1]; r[12] = D2[v * 4 + 2]; r[13] = D2[v * 4 + 3]; }
    return r;
  };
  const dopisz = (r, k) => {
    pos.push(r[0], r[1], r[2]);
    let l = Math.sqrt(r[3] * r[3] + r[4] * r[4] + r[5] * r[5]);
    if (!(l > 1e-12)) l = 1;
    nor.push(r[3] / l, r[4] / l, r[5] / l);
    dane.push(r[6], r[7], r[8], r[9]);
    if (dane2) dane2.push(r[10], r[11], r[12], r[13]);
    kom.push(k);
    return nV++;
  };
  const kopiuj = (v, k) => {
    const klucz = v * 1048576 + (k + 1);
    let o = mapa.get(klucz);
    if (o === undefined) {
      o = nV;
      pos.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]);
      nor.push(Nn[v * 3], Nn[v * 3 + 1], Nn[v * 3 + 2]);
      dane.push(D[v * 4], D[v * 4 + 1], D[v * 4 + 2], D[v * 4 + 3]);
      if (dane2) dane2.push(D2[v * 4], D2[v * 4 + 1], D2[v * 4 + 2], D2[v * 4 + 3]);
      kom.push(k);
      nV++;
      mapa.set(klucz, o);
    }
    return o;
  };
  const nT = Math.floor(I.length / 3);
  for (let t = 0; t < nT; t++) {
    const a = I[t * 3], b = I[t * 3 + 1], c = I[t * 3 + 2];
    const xs = [P[a * 3], P[b * 3], P[c * 3]], ys = [P[a * 3 + 1], P[b * 3 + 1], P[c * 3 + 1]];
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const lx = [], ly = [];
    for (let i = Math.ceil((x0 + EPS - s.X0) / s.cs), i1 = Math.floor((x1 - EPS - s.X0) / s.cs); i <= i1; i++) lx.push(s.X0 + i * s.cs);
    for (let j = Math.ceil((y0 + EPS - s.Y0) / s.cs), j1 = Math.floor((y1 - EPS - s.Y0) / s.cs); j <= j1; j++) ly.push(s.Y0 + j * s.cs);
    if (!lx.length && !ly.length) {
      const mx = (xs[0] + xs[1] + xs[2]) / 3, my = (ys[0] + ys[1] + ys[2]) / 3;
      const k = kotwicaPunktu(s, ind, mx, my);
      idx.push(kopiuj(a, k), kopiuj(b, k), kopiuj(c, k));
      komTr.push(k); odlTr.push(odlegloscOdKomorki(s, k, mx, my)); zrTr.push(t);
      continue;
    }
    pociete++;
    const ra = atr(a), rb = atr(b), rc = atr(c);
    zrodlo.set(ra, a); zrodlo.set(rb, b); zrodlo.set(rc, c);
    wspolne.clear();
    let wiel = [[ra, rb, rc]];
    for (const [os, linie] of [[0, lx], [1, ly]]) {
      for (const cl of linie) {
        const nowe = [];
        for (const w of wiel) {
          const [l, p] = podzielWielokat(w, os, cl, A);
          if (l.length >= 3) nowe.push(l);
          if (p.length >= 3) nowe.push(p);
        }
        wiel = nowe;
      }
    }
    for (const w of wiel) {
      let mx = 0, my = 0;
      for (const p of w) { mx += p[0]; my += p[1]; }
      mx /= w.length; my /= w.length;
      // wielokąt zdegenerowany (pole ~0) — pomijany
      let pole = 0;
      for (let i = 1; i + 1 < w.length; i++) {
        const ux = w[i][0] - w[0][0], uy = w[i][1] - w[0][1], uz = w[i][2] - w[0][2];
        const vx = w[i + 1][0] - w[0][0], vy = w[i + 1][1] - w[0][1], vz = w[i + 1][2] - w[0][2];
        const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
        pole += Math.sqrt(cx * cx + cy * cy + cz * cz) * 0.5;
      }
      if (!(pole > 1e-8)) continue;
      const k = kotwicaPunktu(s, ind, mx, my);
      // wierzchołek wejścia → wspólny z trójkątami niepociętymi tej komórki; punkt cięcia → wspólny w obrębie trójkąta
      const o = w.map((p) => {
        const v = zrodlo.get(p);
        if (v !== undefined) return kopiuj(v, k);
        let m = wspolne.get(p);
        if (!m) { m = new Map(); wspolne.set(p, m); }
        let q = m.get(k);
        if (q === undefined) { q = dopisz(p, k); m.set(k, q); }
        return q;
      });
      const odl = odlegloscOdKomorki(s, k, mx, my);
      for (let i = 1; i + 1 < o.length; i++) { idx.push(o[0], o[i], o[i + 1]); komTr.push(k); odlTr.push(odl); zrTr.push(t); }
    }
  }
  return {
    pos: Float32Array.from(pos), nor: Float32Array.from(nor), idx: Uint32Array.from(idx),
    dane: Float32Array.from(dane), dane2: dane2 ? Float32Array.from(dane2) : null,
    komorka: Float32Array.from(kom), komorkaTr: Int32Array.from(komTr), odlTr: Float32Array.from(odlTr),
    zrodloTr: Int32Array.from(zrTr), pociete,
  };
}
