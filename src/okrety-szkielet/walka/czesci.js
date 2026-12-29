// NOWA GRA — CZĘŚCI OKRĘTU, W KTÓRE DA SIĘ CELOWAĆ (moduł czysty rdzenia: bez three, DOM i okna).
//
// Użytkownik 2026-12-27: hologram namierzonego okrętu, klik w część = automat i rakiety biją w nią, aż padnie. Część to wieża albo
// wyrzutnia (numer jak w `Walka`), działo osiowe kadłuba, silnik, reaktor albo zwykły punkt kadłuba. Stronie wystarczają miejsca
// spoczynkowe (rama P0, w niej rysuje hologram), rdzeń liczy miejsce z bieżącej pozy części (`punktCzesci`).
//
// REAKTOR jest celem dopiero, gdy poszycie nad nim jest rozbite: od komory biegną promienie do burt, pokładu i dna, a odsłania ją pierwszy,
// na którego końcu nie ma już zewnętrznych płyt (oderwane, odcięte albo z dziurą w tym miejscu). Głębsze warstwy i grodzie dalej ją
// chronią przed pociskami, ale nie zasłaniają: przy warunku na wszystkie warstwy reaktora Marsa nie było widać do końca walki.
// Zraniony reaktor też widać: pocisk, który do niego doszedł, przebił poszycie po drodze (strzał od rufy omija te promienie).
import { POZA_FLOAT } from '../plyty/plyty.js';
import { wnetrznosciModelu } from '../wnetrznosci/dane.js';
import { obiektWKadlubie } from '../wnetrznosci/wnetrznosci.js';
import { wiezeModelu } from './gniazda.js';

/** Rodzaj części. Numer (`nr`): wieża w `ok.walka`, silnik w `wnetrznosciModelu`, 0 / 1 — komora reaktora albo działo osiowe (Deimos / superlaser). */
export const CZESC = Object.freeze({ PUNKT: 0, BRON: 1, DZIALO: 2, SILNIK: 3, RDZEN: 4 });

/** Promienie od komory reaktora: [początek wzdłuż kadłuba (udział promienia komory), odchylenie ku dziobowi], kierunki w przekroju, grubość zewnętrznego poszycia [j. × oczko]. */
const PROMIENIE = [[-0.45, 0], [0, 0], [0.45, 0], [0, -0.45], [0, 0.45]], KIERUNKOW = 16, SKORA = 14;

const _pam = new WeakMap();

/**
 * Części modelu dla szkieletu okrętu (raz na wariant): { n, rodzaj, nr, o (obiekt płyt, −1 — reaktor), p (rama P0, 3 na część), r [j.] }.
 */
export function czesciOkretu(ok) {
  let C = _pam.get(ok.sz);
  if (C) return C;
  const { d } = ok, M = d.M, wn = wnetrznosciModelu(d, ok.sz, ok.model.P0), L = [];
  const obiekt = (rodzaj, nr, o) => { if (o >= 0) L.push([rodzaj, nr, o, M.srodek[o * 3], M.srodek[o * 3 + 1], M.srodek[o * 3 + 2], M.rozmiar[o] * 0.5]); };
  wiezeModelu(d).forEach((w, i) => obiekt(CZESC.BRON, i, w.o));
  obiekt(CZESC.DZIALO, 0, ok.deimos?.o ?? -1);
  obiekt(CZESC.DZIALO, 1, ok.superlaser?.o ?? -1);
  for (let i = 0; i < wn.silniki.n; i++) obiekt(CZESC.SILNIK, i, wn.silniki.o[i]);
  for (let W = wn, k = 0; W; W = W.druga, k++) L.push([CZESC.RDZEN, k, -1, W.rdzen.x, W.rdzen.y, W.rdzen.z, W.rdzen.r]);
  C = Object.freeze({ n: L.length, rodzaj: Uint8Array.from(L, (q) => q[0]), nr: Int16Array.from(L, (q) => q[1]), o: Int32Array.from(L, (q) => q[2]),
    p: Float32Array.from(L.flatMap((q) => [q[3], q[4], q[5]])), r: Float32Array.from(L, (q) => q[6]) });
  _pam.set(ok.sz, C);
  return C;
}

/** Numer części w liście `czesciOkretu` albo −1. */
export function indeksCzesci(C, rodzaj, nr) { for (let i = 0; i < C.n; i++) if (C.rodzaj[i] === rodzaj && C.nr[i] === nr) return i; return -1; }

/**
 * Rdzeń: miejsce części w ramie M z bieżącej pozy → `out`; false — części już nie ma (urwana, na odciętym kawałku, reaktor zniszczony).
 * `sc` — scena (reaktor liczą wnętrzności).
 */
export function punktCzesci(sc, ok, rodzaj, nr, out) {
  if (rodzaj === CZESC.RDZEN) {
    const s = ok.wn;
    if (!s || s.rdzenZniszczony) return false;
    const W = nr ? s.W.druga : s.W;
    return !!W && sc.wnetrznosci._srodekKomory(ok, s, out, W);
  }
  const C = czesciOkretu(ok), i = indeksCzesci(C, rodzaj, nr);
  if (i < 0 || (rodzaj === CZESC.BRON && ok.walka && !ok.walka.zyje[nr])) return false;
  const o = C.o[i];
  if (!obiektWKadlubie(ok, o)) return false;
  const A = ok.stan.poza, b = o * POZA_FLOAT, S = ok.d.M.srodek, x = S[o * 3], y = S[o * 3 + 1], z = S[o * 3 + 2];
  out[0] = A[b] * x + A[b + 1] * y + A[b + 2] * z + A[b + 3];
  out[1] = A[b + 4] * x + A[b + 5] * y + A[b + 6] * z + A[b + 7];
  out[2] = A[b + 8] * x + A[b + 9] * y + A[b + 10] * z + A[b + 11];
  return true;
}

const _oslony = new WeakMap();

/** Czy promień (o, kierunek d) przechodzi przez pudło obiektu (`A` — sześć liczb od i). */
function wPudle(ox, oy, oz, dx, dy, dz, A, i) {
  let t0 = 0, t1 = Infinity;
  for (let q = 0; q < 3; q++) {
    const o = q === 0 ? ox : q === 1 ? oy : oz, d = q === 0 ? dx : q === 1 ? dy : dz, lo = A[i + q], hi = A[i + 3 + q];
    if (d > -1e-9 && d < 1e-9) { if (o < lo || o > hi) return false; continue; }
    const a = (lo - o) / d, b = (hi - o) / d;
    if (a < b) { if (a > t0) t0 = a; if (b < t1) t1 = b; } else { if (b > t0) t0 = b; if (a < t1) t1 = a; }
    if (t0 > t1) return false;
  }
  return true;
}
/** Promień (o, kierunek d) w trójkąt a, b, c → odległość albo −1. */
function wTrojkat(ox, oy, oz, dx, dy, dz, P, a, b, c) {
  const ax = P[a], ay = P[a + 1], az = P[a + 2], ux = P[b] - ax, uy = P[b + 1] - ay, uz = P[b + 2] - az, vx = P[c] - ax, vy = P[c + 1] - ay, vz = P[c + 2] - az;
  const px = dy * vz - dz * vy, py = dz * vx - dx * vz, pz = dx * vy - dy * vx, w = ux * px + uy * py + uz * pz;
  if (w > -1e-9 && w < 1e-9) return -1;
  const f = 1 / w, sx = ox - ax, sy = oy - ay, sz = oz - az, u = f * (sx * px + sy * py + sz * pz);
  if (u < 0 || u > 1) return -1;
  const qx = sy * uz - sz * uy, qy = sz * ux - sx * uz, qz = sx * uy - sy * ux, v = f * (dx * qx + dy * qy + dz * qz);
  return v < 0 || u + v > 1 ? -1 : f * (vx * qx + vy * qy + vz * qz);
}

/**
 * Osłony komór reaktora: lista na komorę, w niej lista promieni, a promień to zewnętrzne płyty na jego końcu [obiekt, x, y, z (P0)…]. Promień bez płyt
 * (okno w pokładzie, otwarty szyb) pomijamy. Raz na wariant szkieletu, przy pierwszym podglądzie modelu.
 */
export function oslonyRdzenia(ok) {
  let L = _oslony.get(ok.sz);
  if (L) return L;
  const { d } = ok, M = d.M, { pos, tri, triStart, aabb } = d.glb.trafienia, doO = ok.stan.grodzieOd;
  L = [];
  for (let W = wnetrznosciModelu(d, ok.sz, ok.model.P0); W; W = W.druga) {
    const { x, y, z, r } = W.rdzen, prom = PROMIENIE.flatMap(([q, w]) => Array.from({ length: KIERUNKOW }, (_, k) => {
      const kat = k / KIERUNKOW * 2 * Math.PI, c = Math.cos(w);
      return { x: x + q * r, dx: Math.sin(w), dy: c * Math.cos(kat), dz: c * Math.sin(kat), plyty: [], od: [] };
    }));
    for (let o = 0; o < doO; o++) {
      if (M.typ[o] !== 0) continue;
      for (const q of prom) {
        if (aabb && !wPudle(q.x, y, z, q.dx, q.dy, q.dz, aabb, o * 6)) continue;
        for (let t = triStart[o]; t < triStart[o + 1]; t += 3) {
          const od = wTrojkat(q.x, y, z, q.dx, q.dy, q.dz, pos, tri[t] * 3, tri[t + 1] * 3, tri[t + 2] * 3);
          if (od > 0) { q.plyty.push(o, q.x + q.dx * od, y + q.dy * od, z + q.dz * od); q.od.push(od); }
        }
      }
    }
    L.push(prom.filter((q) => q.od.length).map((q) => { const m = Math.max(...q.od) - SKORA * (d.oczko || 1); return q.plyty.filter((_, j) => q.od[j >> 2] >= m); }));
  }
  _oslony.set(ok.sz, L);
  return L;
}

/** Rdzeń: które komory reaktora widać przez rozbite poszycie (bit 0 — pierwsza, bit 1 — druga). Komora bez żadnej osłony jest odsłonięta od początku. */
export function odslonieteRdzenie(ok) {
  const L = oslonyRdzenia(ok), st = ok.stan, D = st.dziury;
  const wolna = (o, x, y, z) => st.stan[o] !== 0 || (D !== null && D.nr[o] !== 0 && D.wewnatrz(o, x, y, z)) || !obiektWKadlubie(ok, o);
  const ranny = !!ok.wn && ok.wn.hp < ok.wn.hpMax;
  let bity = 0;
  for (let k = 0; k < L.length; k++) {
    let widac = ranny || !L[k].length;
    for (let i = 0; i < L[k].length && !widac; i++) {
      const Q = L[k][i];
      widac = true;
      for (let j = 0; j < Q.length && widac; j += 4) widac = wolna(Q[j], Q[j + 1], Q[j + 2], Q[j + 3]);
    }
    if (widac) bity |= 1 << k;
  }
  return bity;
}
