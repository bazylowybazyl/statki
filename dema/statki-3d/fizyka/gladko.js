// Generator statków 3D — fizyka okrętu: GŁADKI OBRAZ (moduł czysty: bez three, bez DOM; działa w Node).
//
// Fizyka kroczy 60 Hz, obraz rysuje się w takcie monitora (240 Hz). Bez interpolacji pozy ciał i rama obrazu skaczą co
// krok, a kawałki odłamków (zegar obrazu płynie co klatkę) lecą płynnie — względem ramy drżą piłą v / 60.
// Tu JEDEN ZEGAR OBRAZU dla ramy, póz, kawałków i cienia (strona `dema/statki-3d.js`, `pozyFizyki`):
//  - POZA OBRAZU ciała = interpolacja między dwoma ostatnimi krokami po filtrze FIR2 (średnia dwóch kolejnych kroków):
//      S_k = ½ (P_k + P_{k−1}),  R(α) = S_{N−1} + α (S_N − S_{N−1}),  α = akumulator · 60 ∈ [0, 1]
//    (P_N — poza po ostatnim kroku, P_{N−1}, P_{N−2} — zapisane przed krokami: `st.cialaPrzed`, `st.cialaPrzed2`).
//    FIR2 zabiera naprzemienne drganie póz w styku (ciało pchane drga co krok — prawo zgniotu silnika, pomiar
//    `.tmp/statki-3d/styk/d2.mjs`) kosztem pół kroku opóźnienia (8 ms) całego obrazu — rama jedzie z tym samym
//    opóźnieniem, więc kadr go nie widzi.
//  - ZEGAR OBRAZU tR = t_{N−1} − 1/120 + α / 60 (czas pozy S_{N−1} plus ułamek kroku).
//  - ŚMIERĆ KOMÓRKI w kroku N (albo akcją między krokami) dostaje czas t_{N−1} − 1/120 i pozę właściciela S_{N−1}:
//    kawałek startuje w tej samej bazie czasu i z tego samego miejsca co ciało w obrazie (`cialo.js`, `bryla.js` —
//    pole `gladko`).
//  - WGNIECENIA (pole węzłów w układzie okrętu): FIR3 ¼ (d_k + 2 d_{k−1} + d_{k−2}) i interpolacja tak samo —
//    naprzemienne drganie węzłów frontu w styku (do ~9 j. co krok przy pchaniu) nie idzie do obrazu; opóźnienie
//    wgnieceń 1 krok (17 ms) nie rozjeżdża się z pozami (pole jest w układzie okrętu). Komórka, która w historii
//    zmieniła ciało albo zginęła, bierze wartość bieżącą.

/** Pół kroku fizyki 60 Hz [s] — opóźnienie obrazu z FIR2. */
export const POL_KROKU = 0.5 / 60;

/** Pusty rekord pozy ciała płaskiego (pola jak `StanCiala.ciala`). */
export function rekordPozy() {
  return { nr: 0, zywe: 0, c: 1, s: 0, tx: 0, ty: 0, x: 0, y: 0, kat: 0, vx: 0, vy: 0, w: 0 };
}
/** Pusty rekord pozy bryły (pola jak `StanBryly.ciala`). */
export function rekordPozyBryly() {
  return { nr: 0, zywe: 0, qx: 0, qy: 0, qz: 0, qw: 1, m: new Float64Array(9), tx: 0, ty: 0, tz: 0, x: 0, y: 0, z: 0 };
}

/** Kopia pozy płaskiej a → out. */
export function kopiujPoze(a, out) {
  out.c = a.c; out.s = a.s; out.tx = a.tx; out.ty = a.ty; out.x = a.x; out.y = a.y; out.kat = a.kat;
  out.vx = a.vx; out.vy = a.vy; out.w = a.w;
  return out;
}

/** Średnia pozy płaskiej: wa · a + wb · b, obrót znormalizowany (× skala `k`). */
export function mieszajPoze(a, wa, b, wb, out, k = 1) {
  let c = a.c * wa + b.c * wb, s = a.s * wa + b.s * wb;
  const l = Math.sqrt(c * c + s * s) || 1;
  c /= l; s /= l;
  out.c = c * k; out.s = s * k;
  out.tx = a.tx * wa + b.tx * wb; out.ty = a.ty * wa + b.ty * wb;
  out.x = a.x * wa + b.x * wb; out.y = a.y * wa + b.y * wb;
  out.kat = Math.atan2(s, c);
  return out;
}

const _s0 = rekordPozy(), _s1 = rekordPozy();
/**
 * Pozy OBRAZU ciał płaskiego okrętu (`StanCiala` z historią `cialaPrzed`, `cialaPrzed2`) w chwili α ∈ [0, 1] między
 * krokami: R(α) = S_{N−1} + α (S_N − S_{N−1}), S_k = ½ (P_k + P_{k−1}); (c, s) × `k` (okręt w skali — `fizyka/skala.js`).
 * `fir` = false — sama interpolacja P_{N−1} → P_N. Wynik w `out` ({ liczbaCial, ciala: [] } — rekordy dopisywane raz).
 */
export function pozyGladkie(st, alfa, k, out, fir = true) {
  const L = st.liczbaCial, P1 = st.cialaPrzed || [], P2 = st.cialaPrzed2 || [];
  while (out.ciala.length < L) { const r = rekordPozy(); r.nr = out.ciala.length; out.ciala.push(r); }
  for (let n = 0; n < L; n++) {
    const a = st.ciala[n], o = out.ciala[n];
    o.zywe = a.zywe;
    if (!a.zywe) continue;
    const p1 = P1[n] && P1[n].zywe ? P1[n] : a, p2 = P2[n] && P2[n].zywe ? P2[n] : p1;
    if (fir) {
      mieszajPoze(a, 0.5, p1, 0.5, _s1);          // S_N
      mieszajPoze(p1, 0.5, p2, 0.5, _s0);         // S_{N−1}
      mieszajPoze(_s0, 1 - alfa, _s1, alfa, o, k);
    } else {
      mieszajPoze(p1, 1 - alfa, a, alfa, o, k);
    }
    o.vx = a.vx; o.vy = a.vy; o.w = a.w;
  }
  out.liczbaCial = L;
  return out;
}

/** Wiersze macierzy obrotu (świat ← model) z kwaternionu jednostkowego — układ `StanBryly.ciala[k].m`. */
export function macierzKwat(qx, qy, qz, qw, m) {
  const xx = qx * qx, yy = qy * qy, zz = qz * qz, xy = qx * qy, xz = qx * qz, yz = qy * qz, wx = qw * qx, wy = qw * qy, wz = qw * qz;
  m[0] = 1 - 2 * (yy + zz); m[1] = 2 * (xy - wz); m[2] = 2 * (xz + wy);
  m[3] = 2 * (xy + wz); m[4] = 1 - 2 * (xx + zz); m[5] = 2 * (yz - wx);
  m[6] = 2 * (xz - wy); m[7] = 2 * (yz + wx); m[8] = 1 - 2 * (xx + yy);
  return m;
}

/** Kopia pozy bryły a → out (z macierzą). */
export function kopiujPozeBryly(a, out) {
  out.qx = a.qx; out.qy = a.qy; out.qz = a.qz; out.qw = a.qw;
  out.tx = a.tx; out.ty = a.ty; out.tz = a.tz; out.x = a.x; out.y = a.y; out.z = a.z;
  for (let i = 0; i < 9; i++) out.m[i] = a.m[i];
  return out;
}

/** Średnia pozy bryły (nlerp kwaternionów na tej samej półkuli, przesunięcia liniowo) → out z macierzą. */
export function mieszajPozeBryly(a, wa, b, wb, out) {
  const zn = a.qx * b.qx + a.qy * b.qy + a.qz * b.qz + a.qw * b.qw < 0 ? -1 : 1;
  let qx = a.qx * wa + b.qx * wb * zn, qy = a.qy * wa + b.qy * wb * zn, qz = a.qz * wa + b.qz * wb * zn, qw = a.qw * wa + b.qw * wb * zn;
  const l = Math.sqrt(qx * qx + qy * qy + qz * qz + qw * qw) || 1;
  qx /= l; qy /= l; qz /= l; qw /= l;
  out.qx = qx; out.qy = qy; out.qz = qz; out.qw = qw;
  out.tx = a.tx * wa + b.tx * wb; out.ty = a.ty * wa + b.ty * wb; out.tz = a.tz * wa + b.tz * wb;
  out.x = a.x * wa + b.x * wb; out.y = a.y * wa + b.y * wb; out.z = a.z * wa + b.z * wb;
  macierzKwat(qx, qy, qz, qw, out.m);
  return out;
}

const _b0 = rekordPozyBryly(), _b1 = rekordPozyBryly();
/** Pozy OBRAZU ciał bryły (`StanBryly` z historią) — jak `pozyGladkie`, obrót kwaternionem. */
export function pozyGladkieBryly(st, alfa, out, fir = true) {
  const L = st.liczbaCial, P1 = st.cialaPrzed || [], P2 = st.cialaPrzed2 || [];
  while (out.ciala.length < L) { const r = rekordPozyBryly(); r.nr = out.ciala.length; out.ciala.push(r); }
  for (let n = 0; n < L; n++) {
    const a = st.ciala[n], o = out.ciala[n];
    o.zywe = a.zywe;
    if (!a.zywe) continue;
    const p1 = P1[n] && P1[n].zywe ? P1[n] : a, p2 = P2[n] && P2[n].zywe ? P2[n] : p1;
    if (fir) {
      mieszajPozeBryly(a, 0.5, p1, 0.5, _b1);
      mieszajPozeBryly(p1, 0.5, p2, 0.5, _b0);
      mieszajPozeBryly(_b0, 1 - alfa, _b1, alfa, o);
    } else {
      mieszajPozeBryly(p1, 1 - alfa, a, alfa, o);
    }
  }
  out.liczbaCial = L;
  return out;
}

/**
 * Historia wgnieceń okrętu (stan OBRAZU — `przesun` / `cialo` w układzie komórek obrazu) do filtru FIR3 i interpolacji.
 * `zapisz(st, krok)` — po krokach fizyki (`krok` = true: przesunięcie historii) albo po akcji bez kroku (podmiana
 * ostatniego wpisu). `mieszaj(alfa, out)` — pole obrazu do `out` (Float32Array 2N); zwraca true, gdy historia nie stoi
 * (pole trzeba przepisywać co klatkę). Bez alokacji po konstrukcji.
 */
export class HistoriaWgniecen {
  /**
   * @param {number} N
   * @param {number} [wymiar]
   * @param {{ c1?: boolean }} [opcje]  c1 — pole obrazu GŁADKIE W PRĘDKOŚCI (złom stylu 2, `fizyka/zlom.js`): kwadratowy
   *   B-spline po wyjściach FIR3, Q(α) = ½ (1 − α)² S_{N−2} + (½ + α − α²) S_{N−1} + ½ α² S_N — położenie i prędkość ciągłe
   *   na granicy kroków (liniowa interpolacja S_{N−1} → S_N ma załamanie prędkości w każdym kroku: przy 240 Hz drga
   *   front zgniotu i złom przyparty do ściany), za cenę ½ kroku (8 ms) opóźnienia wgnieceń. Bez opcji — jak dotąd.
   */
  constructor(N, wymiar = 2, opcje = {}) {
    this.N = N; this.w = wymiar;
    this.c1 = !!opcje.c1;
    const n = this.c1 ? 5 : 4;
    this.d = Array.from({ length: n }, () => new Float32Array(N * wymiar));     // d[0] — najnowszy
    this.c = Array.from({ length: n }, () => new Int16Array(N).fill(-3));
    this.ile = 0;
    this.ruch = false;
  }
  zapisz(st, krok) {
    const { d, c, N, w } = this;
    if (krok) {
      const L = d.length - 1;
      const td = d[L], tc = c[L];
      for (let j = L; j > 0; j--) { d[j] = d[j - 1]; c[j] = c[j - 1]; }
      d[0] = td; c[0] = tc;
      this.ile = Math.min(d.length, this.ile + 1);
    }
    else if (this.ile === 0) this.ile = 1;
    d[0].set(st.przesun.subarray(0, N * w));
    c[0].set(st.cialo.subarray(0, N));
    // historia „stoi”, gdy wszystkie wpisy są takie same (pole obrazu = bieżące)
    let ruch = false;
    if (this.ile >= 2) {
      for (let j = 1; j < this.ile && !ruch; j++) {
        const a = d[0], b = d[j];
        for (let i = 0; i < N * w; i++) if (Math.abs(a[i] - b[i]) > 1e-3) { ruch = true; break; }
      }
    }
    this.ruch = ruch;
    return ruch;
  }
  mieszaj(alfa, out, st) {
    const { d, c, N, w } = this;
    const cur = st.przesun;
    if (this.ile < 4) { out.set(cur.subarray(0, N * w)); return false; }
    if (this.c1 && this.ile >= 5) return this._mieszajC1(alfa, out, cur);
    const d0 = d[0], d1 = d[1], d2 = d[2], d3 = d[3], c0 = c[0], c1 = c[1], c2 = c[2], c3 = c[3];
    const a = 1 - alfa;
    for (let k = 0; k < N; k++) {
      const kod = c0[k];
      if (kod < 0 || c1[k] !== kod || c2[k] !== kod || c3[k] !== kod) {
        for (let j = 0; j < w; j++) out[k * w + j] = cur[k * w + j];
        continue;
      }
      for (let j = 0; j < w; j++) {
        const i = k * w + j;
        // F_N = ¼ (d0 + 2 d1 + d2), F_{N−1} = ¼ (d1 + 2 d2 + d3)
        out[i] = (a * (d1[i] + 2 * d2[i] + d3[i]) + alfa * (d0[i] + 2 * d1[i] + d2[i])) * 0.25;
      }
    }
    return this.ruch;
  }
  /** Tryb c1: kwadratowy B-spline po S_{N−2}, S_{N−1}, S_N (opis przy konstruktorze). */
  _mieszajC1(alfa, out, cur) {
    const { d, c, N, w } = this;
    const d0 = d[0], d1 = d[1], d2 = d[2], d3 = d[3], d4 = d[4];
    const c0 = c[0], c1 = c[1], c2 = c[2], c3 = c[3], c4 = c[4];
    const a2 = 0.5 * (1 - alfa) * (1 - alfa), a1 = 0.5 + alfa - alfa * alfa, a0 = 0.5 * alfa * alfa;
    for (let k = 0; k < N; k++) {
      const kod = c0[k];
      if (kod < 0 || c1[k] !== kod || c2[k] !== kod || c3[k] !== kod || c4[k] !== kod) {
        for (let j = 0; j < w; j++) out[k * w + j] = cur[k * w + j];
        continue;
      }
      for (let j = 0; j < w; j++) {
        const i = k * w + j;
        const sN = d0[i] + 2 * d1[i] + d2[i], sN1 = d1[i] + 2 * d2[i] + d3[i], sN2 = d2[i] + 2 * d3[i] + d4[i];
        out[i] = (a2 * sN2 + a1 * sN1 + a0 * sN) * 0.25;
      }
    }
    return this.ruch;
  }
}
