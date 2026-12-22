// SZYBY POCIĘTE NA ODŁAMKI (czysta geometria: bez three; raz na model z szybami, przy wczytaniu).
//
// Każda tafla dostaje siatkę rozrzuconych punktów. Komórki Woronoja wokół nich to kawałki szkła, przycięte do prawdziwych
// trójkątów tafli, więc ich suma jest dokładnie tą samą szybą (kształt, krzywizna, normalne, wagi skórowania). Te same punkty
// czyta karta: pajęczyna pęknięć na całej jeszcze tafli to krawędzie tych komórek (`pekniecieTSL`), a po stłuczeniu dokładnie
// po nich rozpadają się kawałki (`odlamkiSzyb.js`).
import { prng } from '../../okrety-szkielet/stale.js';

export const PODZIAL_SZYB = Object.freeze({
  rozmiar: 2.0,           // [j.] odstęp punktów — typowy kawałek
  najmniej: 7,            // komórek siatki na taflę, choćby była mała
  najwiecej: 110,
  drobnica: 0.26,         // tyle komórek siatki dostaje dodatkowe dwa punkty (gniazda drobnych kawałków)
  rozrzut: 0.4,           // przesunięcie punktu w komórce siatki (× odstęp)
  zostaje: 0.3            // tyle kawałków przy ramie zostaje w niej po stłuczeniu
});
/** Miejsc na punkty w komórce siatki; puste — daleko poza taflą. */
export const PUNKTOW = 3;
const PUSTY = 1e6;
/** Wektory nagłówka tafli w puli: oś U i początek u, oś V i początek v, (1/hx, 1/hy, nx, ny), (pierwszy wektor punktów, 0, 0, 0). */
export const NAGLOWEK = 4;

const SKORA = 8;          // wagi skórowania na wierzchołek
/** Wektory kawałka w puli: (środek, ziarno), (normalna, rozmiar). */
export const NA_KAWALEK = 2;

/**
 * G — szyby modelu: { pos, nor, skA, skB, obj, idx } (trójkąty szkła, `obj` = numer obiektu + materiał · objMat).
 * Wynik: geometria kawałków { pos, nor (int8 ×4), skA, skB, obj, kaw (numer kawałka), idx, start, lotne, ile } — tafla `o` ma
 * w indeksie zakres [start[o], start[o] + ile[o]), najpierw `lotne[o]` kawałków, które odlatują, potem te, które zostają w ramie;
 * `kawOd[o]`, `kawIle[o]` — numery kawałków tafli; `pula` — wektory dla karty: numery tafli obiektów (4 na wektor), nagłówki tafli, punkty (2 na wektor), kawałki (środek, ziarno;
 * ziarno + 2 — zostaje w ramie; normalna, rozmiar); `kawalkiOd` — pierwszy wektor kawałków. `tylko` — maska obiektów, które się tłuką.
 */
export function rozbijTafle(G, nOb, objMat, tylko = null, ziarno = 0x5e11a) {
  const S = PODZIAL_SZYB, poObiekcie = new Map();
  for (let t = 0; t < G.idx.length; t += 3) {
    const o = G.obj[G.idx[t]] % objMat;
    if (tylko && !tylko[o]) continue;
    let L = poObiekcie.get(o);
    if (!L) poObiekcie.set(o, L = []);
    L.push(t);
  }
  const nT = poObiekcie.size, wTab = Math.ceil(nOb / 4), pula = new Array((wTab + nT * NAGLOWEK) * 4).fill(0);
  for (let o = 0; o < nOb; o++) pula[o] = -1;
  const wy = { pos: [], nor: [], sk: [], obj: [], kaw: [], idx: [] }, kawalki = [];
  const start = new Int32Array(nOb), lotne = new Int32Array(nOb), ile = new Int32Array(nOb), kawOd = new Int32Array(nOb), kawIle = new Int32Array(nOb);
  let nr = 0;
  for (const [o, T] of poObiekcie) {
    const los = prng(ziarno + o * 7919), tafla = rzutTafli(G, T), W = woronoj(tafla, los);
    pula[o] = nr;
    const h = (wTab + nr * NAGLOWEK) * 4;
    pula.splice(h, 16, ...tafla.U, tafla.x0, ...tafla.V, tafla.y0, 1 / W.hx, 1 / W.hy, W.nx, W.ny, pula.length / 4, 0, 0, 0);
    for (const p of W.punkty) pula.push(p[0], p[1]);
    while (pula.length % 4) pula.push(PUSTY);
    nr++;
    const doRamy = [], doLotu = [];
    for (const K of W.komorki) {
      const czesci = [];
      let sx = 0, sy = 0, sz = 0, pole = 0, przyRamie = false;
      for (const t of tafla.trojkaty) {
        if (t.x0 > K.x1 || t.x1 < K.x0 || t.y0 > K.y1 || t.y1 < K.y0) continue;
        const w = przytnij(t, K);
        if (!w) continue;
        czesci.push(w);
        for (let i = 1; i + 1 < w.length; i++) {
          const A = Math.abs((w[i].x - w[0].x) * (w[i + 1].y - w[0].y) - (w[i + 1].x - w[0].x) * (w[i].y - w[0].y)) * 0.5;
          const a = w[0].v, b = w[i].v, c = w[i + 1].v;
          sx += A * (a[0] + b[0] + c[0]) / 3; sy += A * (a[1] + b[1] + c[1]) / 3; sz += A * (a[2] + b[2] + c[2]) / 3; pole += A;
        }
        for (const p of w) if (p.k === 2) przyRamie = true;
      }
      if (pole < 1e-4) continue;
      const q = { czesci, s: [sx / pole, sy / pole, sz / pole], los: los(), zostaje: przyRamie && los() < S.zostaje };
      (q.zostaje ? doRamy : doLotu).push(q);
    }
    const kod = G.obj[G.idx[T[0]]];
    start[o] = wy.idx.length; kawOd[o] = kawalki.length / 4 / NA_KAWALEK; kawIle[o] = doLotu.length + doRamy.length;
    for (const q of doLotu) zapisz(wy, q, kod, kawalki);
    lotne[o] = wy.idx.length - start[o];
    for (const q of doRamy) zapisz(wy, q, kod, kawalki);
    ile[o] = wy.idx.length - start[o];
  }
  const n = wy.obj.length, skA = new Uint8Array(n * 4), skB = new Uint8Array(n * 4), P = new Float32Array(pula.length + kawalki.length);
  for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { skA[i * 4 + k] = wy.sk[i * SKORA + k]; skB[i * 4 + k] = wy.sk[i * SKORA + 4 + k]; }
  P.set(pula); P.set(kawalki, pula.length);
  return { n, kawalki: kawalki.length / NA_KAWALEK / 4, kawalkiOd: pula.length / 4, naglowkiOd: wTab, pula: P, pos: Float32Array.from(wy.pos), nor: Int8Array.from(wy.nor), skA, skB,
    obj: Float32Array.from(wy.obj), kaw: Float32Array.from(wy.kaw), idx: Uint32Array.from(wy.idx), start, lotne, ile, kawOd, kawIle };
}

/** Tafla na płaszczyźnie (średnia normalna, oś wzdłuż najdłuższego boku) z trójkątami i znakiem krawędzi na obrzeżu. */
function rzutTafli(G, T) {
  const P = G.pos, I = G.idx, krawedzie = new Map();
  let nx = 0, ny = 0, nz = 0;
  const klucz = (i) => `${P[i * 3].toFixed(2)},${P[i * 3 + 1].toFixed(2)},${P[i * 3 + 2].toFixed(2)}`;
  const nazwy = new Map(), nazwa = (i) => { let k = nazwy.get(i); if (!k) nazwy.set(i, k = klucz(i)); return k; };
  for (const t of T) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    nx += uy * vz - uz * vy; ny += uz * vx - ux * vz; nz += ux * vy - uy * vx;
    for (let q = 0; q < 3; q++) {
      const p = nazwa(I[t + q]), r = nazwa(I[t + (q + 1) % 3]), k = p < r ? p + '|' + r : r + '|' + p;
      krawedzie.set(k, (krawedzie.get(k) || 0) + 1);
    }
  }
  const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
  nx /= l; ny /= l; nz /= l;
  // oś U: rzut najdłuższej osi pudła na płaszczyznę tafli
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const t of T) for (let q = 0; q < 3; q++) for (let k = 0; k < 3; k++) { const v = P[I[t + q] * 3 + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
  const osie = [0, 1, 2].sort((a, b) => hi[b] - lo[b] - (hi[a] - lo[a]));
  let U = [1, 0, 0];
  for (const k of osie) {
    const e = [0, 0, 0]; e[k] = 1;
    const d = e[0] * nx + e[1] * ny + e[2] * nz, ux = e[0] - d * nx, uy = e[1] - d * ny, uz = e[2] - d * nz, ul = Math.sqrt(ux * ux + uy * uy + uz * uz);
    if (ul > 0.3) { U = [ux / ul, uy / ul, uz / ul]; break; }
  }
  const V = [ny * U[2] - nz * U[1], nz * U[0] - nx * U[2], nx * U[1] - ny * U[0]];
  const R = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9, pole: 0, trojkaty: [], U, V };
  for (const t of T) {
    const w = [];
    for (let q = 0; q < 3; q++) {
      const i = I[t + q], x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], s = new Array(SKORA);
      for (let k = 0; k < 4; k++) { s[k] = G.skA[i * 4 + k]; s[4 + k] = G.skB[i * 4 + k]; }
      const p = nazwa(i), r = nazwa(I[t + (q + 1) % 3]);
      w.push({ x: x * U[0] + y * U[1] + z * U[2], y: x * V[0] + y * V[1] + z * V[2],
        v: [x, y, z, G.nor[i * 3], G.nor[i * 3 + 1], G.nor[i * 3 + 2], ...s], k: krawedzie.get(p < r ? p + '|' + r : r + '|' + p) === 1 ? 2 : 0 });
    }
    let A = (w[1].x - w[0].x) * (w[2].y - w[0].y) - (w[2].x - w[0].x) * (w[1].y - w[0].y);
    if (Math.abs(A) < 1e-7) continue;
    if (A < 0) {          // stały obieg: obcinanie liczy stronę z iloczynu, a krawędź należy do wierzchołka, od którego się zaczyna
      const [a, b, c] = w;
      w.length = 0; w.push({ ...a, k: c.k }, { ...c, k: b.k }, { ...b, k: a.k });
      A = -A;
    }
    const tr = { w, x0: Math.min(w[0].x, w[1].x, w[2].x), x1: Math.max(w[0].x, w[1].x, w[2].x), y0: Math.min(w[0].y, w[1].y, w[2].y), y1: Math.max(w[0].y, w[1].y, w[2].y) };
    R.trojkaty.push(tr); R.pole += A * 0.5;
    R.x0 = Math.min(R.x0, tr.x0); R.x1 = Math.max(R.x1, tr.x1); R.y0 = Math.min(R.y0, tr.y0); R.y1 = Math.max(R.y1, tr.y1);
  }
  return R;
}

/** Punkty rozrzucone po tafli (po `PUNKTOW` na komórkę siatki nx × ny, u i v od rogu tafli) i komórki Woronoja { x0…y1, pol: [[a, b, c], …] } — półpłaszczyzny a·x + b·y ≤ c. */
function woronoj(R, los) {
  const S = PODZIAL_SZYB, szer = R.x1 - R.x0, wys = R.y1 - R.y0;
  const n = Math.min(S.najwiecej, Math.max(S.najmniej, R.pole / (S.rozmiar * S.rozmiar))), h = Math.sqrt(Math.max(R.pole, 0.05) / n);
  const nx = Math.max(1, Math.round(szer / h)), ny = Math.max(1, Math.round(wys / h)), hx = szer / nx, hy = wys / ny;
  const P = [], siatka = new Map();
  const punkty = [];
  const dodaj = (x, y, i, j) => { const k = i * 4096 + j; let L = siatka.get(k); if (!L) siatka.set(k, L = []); L.push(P.length); P.push({ x: R.x0 + x, y: R.y0 + y, i, j }); punkty.push([x, y]); };
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    dodaj((i + 0.5 + (los() - 0.5) * 2 * S.rozrzut) * hx, (j + 0.5 + (los() - 0.5) * 2 * S.rozrzut) * hy, i, j);
    if (los() < S.drobnica) for (let q = 1; q < PUNKTOW; q++) dodaj((i + los()) * hx, (j + los()) * hy, i, j);
    while (punkty.length % PUNKTOW) punkty.push([PUSTY, PUSTY]);
  }
  const out = [];
  for (let p = 0; p < P.length; p++) {
    const A = P[p];
    let W = [[R.x0 - 1, R.y0 - 1], [R.x1 + 1, R.y0 - 1], [R.x1 + 1, R.y1 + 1], [R.x0 - 1, R.y1 + 1]];
    const pol = [];
    for (let di = -2; di <= 2 && W.length; di++) for (let dj = -2; dj <= 2 && W.length; dj++) {
      const L = siatka.get((A.i + di) * 4096 + A.j + dj);
      if (!L) continue;
      for (const q of L) {
        if (q === p) continue;
        const B = P[q], a = B.x - A.x, b = B.y - A.y, l = Math.sqrt(a * a + b * b);
        if (l < 1e-6) continue;
        const na = a / l, nb = b / l, c = na * (A.x + B.x) * 0.5 + nb * (A.y + B.y) * 0.5;
        const N = [];
        let ciete = false;
        for (let i = 0; i < W.length; i++) {
          const u = W[i], v = W[(i + 1) % W.length], du = na * u[0] + nb * u[1] - c, dv = na * v[0] + nb * v[1] - c;
          if (du <= 0) N.push(u); else ciete = true;
          if ((du < 0) !== (dv < 0) && du !== dv) { const t = du / (du - dv); N.push([u[0] + (v[0] - u[0]) * t, u[1] + (v[1] - u[1]) * t]); }
        }
        if (ciete) { W = N; pol.push([na, nb, c]); }
      }
    }
    if (W.length < 3) continue;
    const K = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9, pol };
    for (const [x, y] of W) { K.x0 = Math.min(K.x0, x); K.x1 = Math.max(K.x1, x); K.y0 = Math.min(K.y0, y); K.y1 = Math.max(K.y1, y); }
    out.push(K);
  }
  return { komorki: out, punkty, nx, ny, hx, hy };
}

/** Trójkąt tafli obcięty do komórki; `k` wierzchołka opisuje krawędź do następnego: 0 — wewnątrz tafli, 1 — pęknięcie, 2 — rama. */
function przytnij(t, K) {
  let W = t.w;
  for (const [a, b, c] of K.pol) {
    const N = [];
    for (let i = 0; i < W.length; i++) {
      const u = W[i], v = W[(i + 1) % W.length], du = a * u.x + b * u.y - c, dv = a * v.x + b * v.y - c;
      if (du <= 1e-9) N.push(dv > 1e-9 || du < -1e-9 ? u : { ...u });
      if ((du < -1e-9 && dv > 1e-9) || (du > 1e-9 && dv < -1e-9)) {
        const s = du / (du - dv), w = new Array(u.v.length);
        for (let q = 0; q < w.length; q++) w[q] = u.v[q] + (v.v[q] - u.v[q]) * s;
        // wyjście z komórki zaczyna krawędź pęknięcia, wejście wraca na krawędź trójkąta
        N.push({ x: u.x + (v.x - u.x) * s, y: u.y + (v.y - u.y) * s, v: w, k: du < 0 ? 1 : u.k });
      }
    }
    if (N.length < 3) return null;
    W = N;
  }
  return W;
}

/** Kawałek → wachlarze jego części; wierzchołki części wspólne w indeksie. */
function zapisz(wy, q, kod, kawalki) {
  const nr = kawalki.length / 4 / NA_KAWALEK, N = [0, 0, 0];
  let r2 = 0;
  for (const W of q.czesci) for (const { v } of W) {
    N[0] += v[3]; N[1] += v[4]; N[2] += v[5];
    r2 = Math.max(r2, (v[0] - q.s[0]) ** 2 + (v[1] - q.s[1]) ** 2 + (v[2] - q.s[2]) ** 2);
  }
  const nl = Math.sqrt(N[0] * N[0] + N[1] * N[1] + N[2] * N[2]) || 1;
  kawalki.push(q.s[0], q.s[1], q.s[2], q.zostaje ? q.los + 2 : q.los, N[0] / nl, N[1] / nl, N[2] / nl, Math.sqrt(r2));
  for (const W of q.czesci) {
    const w0 = wy.obj.length;
    for (const { v } of W) {
      const l = Math.sqrt(v[3] * v[3] + v[4] * v[4] + v[5] * v[5]) || 1;
      wy.pos.push(v[0], v[1], v[2]);
      wy.nor.push(Math.round(v[3] / l * 127), Math.round(v[4] / l * 127), Math.round(v[5] / l * 127), 0);
      for (let k = 0; k < SKORA; k++) wy.sk.push(Math.round(v[6 + k]));
      wy.obj.push(kod); wy.kaw.push(nr);
    }
    for (let i = 1; i + 1 < W.length; i++) wy.idx.push(w0, w0 + i, w0 + i + 1);
  }
}
