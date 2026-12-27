// KSZTAŁT CZĘŚCI WRAKU W STRUMIENIU POWIETRZA — czyste liczenie na stronie, bez three.
//
// Wrak zmienia się co chwilę (odpadają płyty, kadłub pęka), więc pole odległości liczone raz na model (`poleOdleglosci.js`) tu nie
// pasuje. Ogień potrzebuje mniej: dla każdej nitki powietrza wystarczy wiedzieć, gdzie wpada na bryłę i gdzie ją opuszcza.
// `kafelCzesci` rzutuje węzły szkieletu wzdłuż wiatru na mały kafel: początek, koniec, krycie i ile tu jest do spalenia.
//
// Migawka nie mówi, do której części należy węzeł. `Skladowe` odtwarza to z niezerwanych belek i łączy składowe z częściami
// z `spadki` po środku masy.

export const KAFEL = 32, POLA_KAFLA = 4;
const ILE = KAFEL * KAFEL;
const _w = new Float32Array(ILE), _p = new Float32Array(ILE), _k = new Float32Array(ILE), _g = new Float32Array(ILE), _b = new Float32Array(ILE * POLA_KAFLA);

const odstepy = new WeakMap();
/** Średnia długość belki szkieletu: jak rzadko stoją węzły. */
export function odstepWezlow(sz) {
  let o = odstepy.get(sz);
  if (o === undefined) {
    let s = 0;
    for (let e = 0; e < sz.a.length; e++) {
      const a = sz.a[e] * 3, b = sz.b[e] * 3, x = sz.pos[b] - sz.pos[a], y = sz.pos[b + 1] - sz.pos[a + 1], z = sz.pos[b + 2] - sz.pos[a + 2];
      s += Math.sqrt(x * x + y * y + z * z);
    }
    odstepy.set(sz, o = s / Math.max(1, sz.a.length));
  }
  return o;
}

/** Spójne kawałki szkieletu jednego okrętu. Numer składowej to jej miejsce na liście: węzły `wezly[od[k] … od[k + 1])`. */
export class Skladowe {
  constructor(n) {
    this.nr = new Int32Array(n); this.widac = new Uint8Array(n); this.wezly = new Int32Array(n); this.od = new Int32Array(n + 1); this.ile = 0;
    this._srodki = new Float64Array(3 * n); this._zajeta = new Uint8Array(n); this._miejsce = new Int32Array(n);
  }

  /**
   * Składowe po niezerwanych belkach. `widac` — węzły, przy których gra coś rysuje: belkę (`sz.niewid` to belki samej fizyki) albo
   * przypiętą płytę. Bez tego ogień owijał puste miejsce przed kratownicą.
   */
  licz(sz, zerw, plyty = null) {
    const nr = this.nr, n = nr.length, od = this.od, M = this._miejsce, W = this.widac, nw = sz.niewid, P = plyty?.M;
    W.fill(0);
    for (let e = 0; e < zerw.length; e++) if (!zerw[e] && !(nw && nw[e])) W[sz.a[e]] = W[sz.b[e]] = 1;
    if (P) for (let o = 0, na = P.rozne.length / P.n; o < P.n; o++) if (plyty.stan[o] === 0) for (let q = 0; q < P.nRozne[o]; q++) W[P.rozne[o * na + q]] = 1;
    for (let i = 0; i < n; i++) nr[i] = i;
    for (let e = 0; e < zerw.length; e++) {
      if (zerw[e]) continue;
      let a = sz.a[e], b = sz.b[e];
      while (nr[a] !== a) a = nr[a] = nr[nr[a]];
      while (nr[b] !== b) b = nr[b] = nr[nr[b]];
      if (a < b) nr[b] = a; else nr[a] = b;
    }
    // Korzeń ma najmniejszy numer w składowej, więc jeden przebieg nadaje numery i liczy węzły.
    let ile = 0;
    od.fill(0);
    for (let i = 0; i < n; i++) { let k = i; while (nr[k] !== k) k = nr[k]; if (k === i) M[i] = ile++; od[M[k] + 1]++; }
    for (let i = n - 1; i >= 0; i--) { let k = i; while (nr[k] !== k) k = nr[k]; if (k !== i) nr[i] = k; }
    for (let k = 0; k < ile; k++) od[k + 1] += od[k];
    this._srodki.fill(0);
    for (let i = 0; i < n; i++) { const k = M[nr[i]]; this.wezly[od[k] + this._srodki[k]++] = i; }
    for (let i = 0; i < n; i++) this._zajeta[i] = 0;
    this.ile = ile;
    return this;
  }

  /**
   * Która składowa jest częścią o środku masy `S` (rama M, po 3 liczby) i promieniu `R`: `out[część]` = numer składowej albo −1.
   * Części podane od największej, każda składowa pasuje do jednej.
   */
  dopasuj(X, ile, S, R, out) {
    const Q = this._srodki, od = this.od, L = this.wezly;
    for (let k = 0; k < this.ile; k++) {
      let x = 0, y = 0, z = 0, m = 0;
      this._zajeta[k] = 1;
      if (od[k + 1] - od[k] < 4) continue;
      for (let j = od[k]; j < od[k + 1]; j++) { const i = L[j] * 3; if (X[i] === X[i]) { x += X[i]; y += X[i + 1]; z += X[i + 2]; m++; } }
      if (m < 4) continue;
      Q[k * 3] = x / m; Q[k * 3 + 1] = y / m; Q[k * 3 + 2] = z / m; this._zajeta[k] = 0;
    }
    for (let c = 0; c < ile; c++) {
      let naj = Infinity, kto = -1;
      for (let k = 0; k < this.ile; k++) {
        if (this._zajeta[k]) continue;
        const x = Q[k * 3] - S[c * 3], y = Q[k * 3 + 1] - S[c * 3 + 1], z = Q[k * 3 + 2] - S[c * 3 + 2], d = x * x + y * y + z * z;
        if (d < naj) { naj = d; kto = k; }
      }
      // Środek masy i środek węzłów to nie to samo miejsce, ale leżą blisko siebie.
      out[c] = kto >= 0 && naj < 0.36 * R[c] * R[c] ? kto : -1;
      if (out[c] >= 0) this._zajeta[kto] = 1;
    }
    return out;
  }
}

/**
 * Zasięg składowej `kto` w osiach wiatru `E` (9 liczb: e1, e2, e3 w ramie M), względem środka `sx, sy, sz` → `Z`:
 * [x0, x1, y0, y1, z0, z1, liczba węzłów].
 */
export function zasiegCzesci(Sk, X, kto, E, sx, sy, sz, Z) {
  Z[0] = Z[2] = Z[4] = Infinity; Z[1] = Z[3] = Z[5] = -Infinity; Z[6] = 0;
  for (let j = Sk.od[kto]; j < Sk.od[kto + 1]; j++) {
    const i = Sk.wezly[j];
    if (!Sk.widac[i]) continue;
    const x = X[i * 3] - sx, y = X[i * 3 + 1] - sy, z = X[i * 3 + 2] - sz;
    if (x !== x) continue;
    for (let q = 0; q < 3; q++) {
      const v = E[q * 3] * x + E[q * 3 + 1] * y + E[q * 3 + 2] * z;
      if (v < Z[q * 2]) Z[q * 2] = v;
      if (v > Z[q * 2 + 1]) Z[q * 2 + 1] = v;
    }
    Z[6]++;
  }
  return Z;
}

/**
 * Kafel składowej `kto`. `B` = [x0, x1, środek y, środek z, pół y, pół z] — pudło kafla w osiach wiatru; `odstep` — odstęp węzłów.
 * `T` (Float32Array, KAFEL² · 4) dostaje w każdej komórce: początek i koniec bryły na nitce (0…1 między x0 i x1), krycie,
 * paliwo. `waga` 0…1 miesza nowy kafel ze starym, więc odpadająca płyta nie robi skoku.
 */
export function kafelCzesci(Sk, X, kto, E, sx, sy, sz, B, odstep, T, waga = 1) {
  const dl = Math.max(1, B[1] - B[0]), ky = KAFEL / (2 * B[4]), kz = KAFEL / (2 * B[5]);
  const ry = Math.max(1.3, 0.8 * odstep * ky), rz = Math.max(1.3, 0.8 * odstep * kz);
  _w.fill(0); _g.fill(0); _p.fill(1e9); _k.fill(-1e9);
  for (let j = Sk.od[kto]; j < Sk.od[kto + 1]; j++) {
    const i = Sk.wezly[j];
    if (!Sk.widac[i]) continue;
    const x = X[i * 3] - sx, y = X[i * 3 + 1] - sy, z = X[i * 3 + 2] - sz;
    if (x !== x) continue;
    const u = E[0] * x + E[1] * y + E[2] * z, a = (E[3] * x + E[4] * y + E[5] * z - B[2] + B[4]) * ky - 0.5, b = (E[6] * x + E[7] * y + E[8] * z - B[3] + B[5]) * kz - 0.5;
    // Pali się w kilku miejscach, a nie równo na całym kadłubie: co piąty węzeł jest ogniskiem.
    const los = (Math.imul(i + 1, 2654435761) >>> 0) / 4294967296 < 0.2 ? 1 : 0.12;
    const a0 = Math.max(0, Math.ceil(a - ry)), a1 = Math.min(KAFEL - 1, Math.floor(a + ry)), b0 = Math.max(0, Math.ceil(b - rz)), b1 = Math.min(KAFEL - 1, Math.floor(b + rz));
    for (let q = b0; q <= b1; q++) for (let p = a0; p <= a1; p++) {
      const da = (p - a) / ry, db = (q - b) / rz, w = 1 - da * da - db * db, c = q * KAFEL + p;
      if (w <= 0) continue;
      _w[c] += w * w; _g[c] += w * w * los;
      if (w > 0.12) { if (u < _p[c]) _p[c] = u; if (u > _k[c]) _k[c] = u; }
    }
  }
  // Rozmycie 3 × 3 z wagą krycia: puste komórki przy brzegu biorą położenie od sąsiadów, więc brzeg nie skacze.
  for (let c = 0; c < ILE; c++) if (_w[c] > 0) { _g[c] /= _w[c]; _w[c] = _k[c] > -1e8 ? 1 - Math.exp(-2.2 * _w[c]) : 0; }
  for (let q = 0; q < KAFEL; q++) for (let p = 0; p < KAFEL; p++) {
    let s = 0, kr = 0, po = 0, ko = 0, pa = 0, sw = 0;
    for (let dq = -1; dq <= 1; dq++) for (let dp = -1; dp <= 1; dp++) {
      const m = (dq ? 1 : 2) * (dp ? 1 : 2);
      s += m;
      const y = q + dq, x = p + dp;
      if (y < 0 || x < 0 || y >= KAFEL || x >= KAFEL) continue;
      const c = y * KAFEL + x, w = m * _w[c];
      if (w === 0) continue;
      kr += w; po += w * _p[c]; ko += w * _k[c]; pa += w * _g[c]; sw += w;
    }
    const o = (q * KAFEL + p) * POLA_KAFLA;
    _b[o] = sw > 0 ? (po / sw - B[0]) / dl : -1; _b[o + 1] = sw > 0 ? (ko / sw - B[0]) / dl : -1; _b[o + 2] = kr / s; _b[o + 3] = sw > 0 ? pa / sw : 0.5;
  }
  for (let o = 0; o < ILE * POLA_KAFLA; o += 4) {
    if (_b[o] < 0 && _b[o + 1] < 0) { _b[o] = T[o] || 0.5; _b[o + 1] = T[o + 1] || 0.5; }
    for (let q = 0; q < 4; q++) T[o + q] += (_b[o + q] - T[o + q]) * waga;
  }
  return T;
}
