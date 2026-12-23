// ============================================================
// KOMÓRKI BRYŁ DO ZDERZEŃ (moduł czysty): pamięć podręczna `brylyKomorki` dla fizyki.
//
// Bryły liczą się z ziarna, więc pamięć trzyma tylko komórki, o które ktoś ostatnio pytał: zestawy po `DROG` miejsc
// (najdawniej użyte ustępuje), stały limit i zero alokacji, gdy komórka już jest. W komórce bryły leżą w siatce 8 × 8, więc
// pocisk na odcinku kilkudziesięciu metrów ogląda kilka brył, a nie trzysta. Rozbita bryła ma promień 0.
// ============================================================
import { KLASY, POL_BRYLY, brylyKomorki } from '../../game/pierscienie/bryly.js';
import { profilPlanety } from '../../game/pierscienie/uklad.js';

const ZESTAWY = 128, DROG = 4, OCZKA = 8, MIEJSC = Math.max(...KLASY.map((K) => K.miejsc));
/** Najwięcej kandydatów jednego pytania. */
export const MAKS_KANDYDATOW = 4096;
const _surowe = new Float32Array(MIEJSC * POL_BRYLY), _ile = new Uint16Array(OCZKA * OCZKA + 1);

const nowaKomorka = () => ({ ip: -1, k: 0, i: 0, j: 0, takt: 0, n: 0, d: new Float32Array(MIEJSC * 4), m: new Uint16Array(MIEJSC), start: new Uint16Array(OCZKA * OCZKA + 1) });

export class Komorki {
  /** `rozbite(kom)` — zeruje promienie rozbitych brył świeżo policzonej komórki. */
  constructor(lista, rozbite) {
    this.lista = lista; this.rozbite = rozbite; this.takt = 0;
    this.miejsca = new Array(ZESTAWY * DROG).fill(null);
    this.licz = { policzone: 0 };
    // wynik `zbierz`: bryły w układzie dysku (u, v, h), promień i adres (klasa pytania, i, j, m)
    const N = MAKS_KANDYDATOW;
    this.n = 0;
    this.u = new Float64Array(N); this.v = new Float64Array(N); this.h = new Float64Array(N); this.r = new Float64Array(N);
    this.i = new Int32Array(N); this.j = new Int32Array(N); this.m = new Int32Array(N);
    /** Pudło pytania w układzie dysku: [u0, u1, v0, v1, h0, h1]. */
    this.pudlo = new Float64Array(6);
  }

  _zestaw(ip, k, i, j) { let h = Math.imul(i, 0x9e3779b1) ^ Math.imul(j, 0x85ebca77) ^ Math.imul(k * 8 + ip + 1, 0xc2b2ae3d); h ^= h >>> 15; return (h & (ZESTAWY - 1)) * DROG; }

  /** Komórka z pamięci albo null. */
  znajdz(ip, k, i, j) {
    const o = this._zestaw(ip, k, i, j), M = this.miejsca;
    for (let q = o; q < o + DROG; q++) { const c = M[q]; if (c !== null && c.i === i && c.j === j && c.k === k && c.ip === ip) return c; }
    return null;
  }

  daj(ip, k, i, j) {
    const c = this.znajdz(ip, k, i, j) || this._policz(ip, k, i, j);
    c.takt = ++this.takt;
    return c;
  }

  _policz(ip, k, i, j) {
    const o = this._zestaw(ip, k, i, j), M = this.miejsca;
    let w = o;
    for (let q = o; q < o + DROG; q++) { if (M[q] === null) { w = q; break; } if (M[q].takt < M[w].takt) w = q; }
    const c = M[w] || (M[w] = nowaKomorka()), P = this.lista[ip], B = _surowe, ok = OCZKA / KLASY[k].bok, S = c.start;
    c.ip = ip; c.k = k; c.i = i; c.j = j;
    const n = c.n = brylyKomorki(P, profilPlanety(P.id), k, i, j, B);
    this.licz.policzone++;
    S.fill(0);
    const oczko = (q) => Math.min(OCZKA - 1, Math.floor(B[q + 1] * ok)) * OCZKA + Math.min(OCZKA - 1, Math.floor(B[q] * ok));
    for (let q = 0; q < n; q++) S[oczko(q * POL_BRYLY) + 1]++;
    for (let q = 0; q < OCZKA * OCZKA; q++) S[q + 1] += S[q];
    _ile.set(S);
    for (let q = 0; q < n; q++) {
      const s = q * POL_BRYLY, g = _ile[oczko(s)]++;
      c.d[g * 4] = B[s]; c.d[g * 4 + 1] = B[s + 1]; c.d[g * 4 + 2] = B[s + 2]; c.d[g * 4 + 3] = B[s + 3]; c.m[g] = B[s + 4];
    }
    this.rozbite(c);
    return c;
  }

  /** Bryła rozbita: znika z komórki, jeśli ta jest w pamięci. */
  zgas(ip, k, i, j, m) { const c = this.znajdz(ip, k, i, j); if (c) for (let q = 0; q < c.n; q++) if (c.m[q] === m) c.d[q * 4 + 3] = 0; }
  wyczysc() { for (const c of this.miejsca) if (c) c.ip = -1; }

  /** Bryły klasy `k`, które dotykają pudła `pudlo` → pola `u … m`, zwraca ich liczbę. */
  zbierz(ip, k) {
    const K = KLASY[k], s = K.bok, B = this.pudlo, a = K.a1, os = s / OCZKA, u0 = B[0] - a, u1 = B[1] + a, v0 = B[2] - a, v1 = B[3] + a;
    const i0 = Math.floor(u0 / s), i1 = Math.floor(u1 / s), j0 = Math.floor(v0 / s), j1 = Math.floor(v1 / s);
    let n = 0;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const c = this.daj(ip, k, i, j);
      if (!c.n) continue;
      const x0 = i * s, y0 = j * s, d = c.d, S = c.start;
      const p0 = Math.max(0, Math.floor((u0 - x0) / os)), p1 = Math.min(OCZKA - 1, Math.floor((u1 - x0) / os));
      const w0 = Math.max(0, Math.floor((v0 - y0) / os)), w1 = Math.min(OCZKA - 1, Math.floor((v1 - y0) / os));
      for (let w = w0; w <= w1; w++) for (let q = S[w * OCZKA + p0], kon = S[w * OCZKA + p1 + 1]; q < kon; q++) {
        const r = d[q * 4 + 3];
        if (!(r > 0)) continue;
        const u = x0 + d[q * 4], v = y0 + d[q * 4 + 1], h = d[q * 4 + 2];
        if (u < B[0] - r || u > B[1] + r || v < B[2] - r || v > B[3] + r || h < B[4] - r || h > B[5] + r || n >= MAKS_KANDYDATOW) continue;
        this.u[n] = u; this.v[n] = v; this.h[n] = h; this.r[n] = r; this.i[n] = i; this.j[n] = j; this.m[n] = c.m[q]; n++;
      }
    }
    return (this.n = n);
  }
}
