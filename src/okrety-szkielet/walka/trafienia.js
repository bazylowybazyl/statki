// NOWA GRA (krok 3) — SIATKA TRAFIEŃ OKRĘTU: kandydaci do promienia pocisku (moduł czysty: bez three, DOM i okna).
//
// Promień w okręt (`promienWObiekty` + `promienWBelki`) przegląda wszystkie obiekty płyt i belki — 0,07–0,16 ms na okręt
// nawet przy pudle (pomiar 12-13: Bellator 1687 obiektów, Iron Skull 4301). Pocisk leci przez kulę okrętu kilka kroków
// (pocisk Atlasa zaczyna W jego kuli), więc 200 pocisków w walce dawało ~20 ms na krok. Tu: płaska siatka w rzucie XY
// RAMY M okrętu (komórka `KOMORKA` j.) z obiektami przypiętymi (pudło w ramie M z pozy) i belkami (odcinek ± przekrój);
// promień kroku pocisku przechodzi tylko komórki pod swoim odcinkiem i testuje ich kandydatów. Płyty w locie (stan 1)
// oraz odgięte są poza siatką. Zmiana zawiasu w połowie salwy nie wymaga przebudowy.
// ODŚWIEŻANIE: przy zapytaniu (raz na krok okrętu) przegląd dryfu — przesunięcie początku pozy obiektu albo węzła od
// chwili budowy > `ZAPAS` / 2, zmiana stanu obiektu albo zerwanie belki → przebudowa (~0,3–1 ms; w spoczynku i ruchu
// sztywnym rama M stoi, więc siatka żyje długo). Pudła i odcinki mają zapas `ZAPAS`, więc dryf poniżej progu nie gubi
// trafień.
import { SiatkaWolnych } from './siatkaWolnych.js';
import { POZA_FLOAT } from '../plyty/plyty.js';
import { promienWObiekty } from '../plyty/bron.js';
import { promienWBelki, STROJ_BELEK_BRONI } from '../plyty/bronBelki.js';

export const SIATKA_TRAFIEN = Object.freeze({ komorka: 32, zapas: 6 });

export class SiatkaTrafien {
  constructor(ok) {
    this.ok = ok;
    const n = ok.stan.n, m = ok.sz.a.length, nw = ok.sz.n;
    this.zbud = false;
    this.krok = -1;
    this.wolne = new SiatkaWolnych(n);
    this.tObj = new Float32Array(n * 3);          // początek pozy obiektu przy budowie
    this.stObj = new Uint8Array(n);               // stan obiektu przy budowie
    this.zapasObj = new Float32Array(n);
    this.Xb = new Float64Array(nw * 3);           // węzły przy budowie
    this.zerwB = new Uint8Array(m);
    this.znakO = new Uint32Array(n); this.znakB = new Uint32Array(m); this.znak = 0;
    this.kandO = new Int32Array(n); this.kandB = new Int32Array(m);
    this.licz = { przebudowy: 0, zapytania: 0, kandydaci: 0 };
  }

  /** Raz na krok: dryf → przebudowa. */
  odswiez(krokId) {
    if (this.krok === krokId && this.zbud) return;
    this.krok = krokId;
    if (!this.zbud || this._dryf()) this._buduj();
  }

  _dryf() {
    const ok = this.ok, st = ok.stan, P = st.poza, n = st.n, T = this.tObj, S = this.stObj, lim2 = (SIATKA_TRAFIEN.zapas * 0.5) ** 2;
    for (let o = 0; o < n; o++) {
      const s = st.stan[o];
      if (s !== S[o]) return true;
      if (s !== 0 || st.odgiecia.lok[o] >= 0) continue;
      if (st.zapasPozy[o] - this.zapasObj[o] > SIATKA_TRAFIEN.zapas * 0.5) return true;
      const b = o * POZA_FLOAT, dx = P[b + 3] - T[o * 3], dy = P[b + 7] - T[o * 3 + 1], dz = P[b + 11] - T[o * 3 + 2];
      if (dx * dx + dy * dy + dz * dz > lim2) return true;
    }
    const X = ok.X, Xb = this.Xb, z = ok.zerw, zb = this.zerwB;
    for (let e = 0; e < z.length; e++) if (z[e] !== zb[e]) return true;
    for (let k = 0; k < X.length; k += 3) {
      const a = X[k];
      if (!(a === a)) { if (Xb[k] === Xb[k]) return true; continue; }
      const dx = a - Xb[k], dy = X[k + 1] - Xb[k + 1], dz = X[k + 2] - Xb[k + 2];
      if (dx * dx + dy * dy + dz * dz > lim2) return true;
    }
    return false;
  }

  _buduj() {
    const ok = this.ok, st = ok.stan, P = st.poza, n = st.n, A = ok.d.glb.trafienia.aabb, sz = ok.sz, X = ok.X, m = sz.a.length;
    const Z = SIATKA_TRAFIEN.zapas, C = SIATKA_TRAFIEN.komorka;
    this.licz.przebudowy++;
    this.zbud = true;
    this.Xb.set(X); this.zerwB.set(ok.zerw); this.stObj.set(st.stan);
    this.zapasObj.set(st.zapasPozy);
    // pudła obiektów (rama M) i odcinków belek → obrys siatki
    const bo = this._bo && this._bo.length >= n * 4 ? this._bo : (this._bo = new Float64Array(n * 4));
    const bb = this._bb && this._bb.length >= m * 4 ? this._bb : (this._bb = new Float64Array(m * 4));
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let o = 0; o < n; o++) {
      const b = o * POZA_FLOAT, a = o * 6;
      this.tObj[o * 3] = P[b + 3]; this.tObj[o * 3 + 1] = P[b + 7]; this.tObj[o * 3 + 2] = P[b + 11];
      if (st.stan[o] !== 0 || st.odgiecia.lok[o] >= 0 || A[a] > 1e8) { bo[o * 4] = NaN; continue; }
      // pudło lokalne → rama M: środek + |R| · półwymiary
      const cx = (A[a] + A[a + 3]) * 0.5, cy = (A[a + 1] + A[a + 4]) * 0.5, cz = (A[a + 2] + A[a + 5]) * 0.5;
      const hx = (A[a + 3] - A[a]) * 0.5, hy = (A[a + 4] - A[a + 1]) * 0.5, hz = (A[a + 5] - A[a + 2]) * 0.5;
      const mx = P[b] * cx + P[b + 1] * cy + P[b + 2] * cz + P[b + 3];
      const my = P[b + 4] * cx + P[b + 5] * cy + P[b + 6] * cz + P[b + 7];
      const z = Z + st.zapasPozy[o];
      const ex = Math.abs(P[b]) * hx + Math.abs(P[b + 1]) * hy + Math.abs(P[b + 2]) * hz + z;
      const ey = Math.abs(P[b + 4]) * hx + Math.abs(P[b + 5]) * hy + Math.abs(P[b + 6]) * hz + z;
      bo[o * 4] = mx - ex; bo[o * 4 + 1] = my - ey; bo[o * 4 + 2] = mx + ex; bo[o * 4 + 3] = my + ey;
      if (mx - ex < x0) x0 = mx - ex; if (my - ey < y0) y0 = my - ey; if (mx + ex > x1) x1 = mx + ex; if (my + ey > y1) y1 = my + ey;
    }
    const nw = sz.niewid;
    for (let e = 0; e < m; e++) {
      const ia = sz.a[e] * 3, ib = sz.b[e] * 3;
      if (ok.zerw[e] || (nw && nw[e]) || !(X[ia] === X[ia]) || !(X[ib] === X[ib])) { bb[e * 4] = NaN; continue; }
      const r = 0.5 * Math.sqrt(sz.przekroj[e]) + STROJ_BELEK_BRONI.zapasTrafienia + Z;
      const ax = Math.min(X[ia], X[ib]) - r, ay = Math.min(X[ia + 1], X[ib + 1]) - r, bx = Math.max(X[ia], X[ib]) + r, by = Math.max(X[ia + 1], X[ib + 1]) + r;
      bb[e * 4] = ax; bb[e * 4 + 1] = ay; bb[e * 4 + 2] = bx; bb[e * 4 + 3] = by;
      if (ax < x0) x0 = ax; if (ay < y0) y0 = ay; if (bx > x1) x1 = bx; if (by > y1) y1 = by;
    }
    if (!(x1 >= x0)) { x0 = y0 = 0; x1 = y1 = C; }
    const W = Math.max(1, Math.ceil((x1 - x0) / C)), H = Math.max(1, Math.ceil((y1 - y0) / C));
    this.x0 = x0; this.y0 = y0; this.W = W; this.H = H;
    // CSR: liczniki → przesunięcia → wpisy (obiekty: wartość o, belki: −1 − e); dwa przejścia bez domknięć
    const nc = W * H;
    const cnt = this._cnt && this._cnt.length >= nc + 1 ? this._cnt : (this._cnt = new Int32Array(nc + 1));
    cnt.fill(0, 0, nc + 1);
    const ileO = n, ileB = m;
    for (let przejscie = 0; przejscie < 2; przejscie++) {
      const wp = przejscie ? this._wp : null;
      for (let k = 0; k < ileO + ileB; k++) {
        const ob = k < ileO, src = ob ? bo : bb, q = (ob ? k : k - ileO) * 4;
        const ax = src[q];
        if (!(ax === ax)) continue;
        const i0 = Math.max(0, Math.floor((ax - x0) / C)), i1 = Math.min(W - 1, Math.floor((src[q + 2] - x0) / C));
        const j0 = Math.max(0, Math.floor((src[q + 1] - y0) / C)), j1 = Math.min(H - 1, Math.floor((src[q + 3] - y0) / C));
        const v = ob ? k : -1 - (k - ileO);
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const c = j * W + i; if (przejscie) wp[cnt[c]++] = v; else cnt[c + 1]++; }
      }
      if (!przejscie) {
        for (let c = 0; c < nc; c++) cnt[c + 1] += cnt[c];
        const suma = cnt[nc];
        if (!this._off || this._off.length < nc + 1) this._off = new Int32Array(nc + 1);
        this._off.set(cnt.subarray(0, nc + 1));
        if (!this._wp || this._wp.length < suma) this._wp = new Int32Array(Math.max(16, suma * 1.25 | 0));
      }
    }
    const off = this._off, wp = this._wp;
    this.off = off; this.wp = wp;
  }

  /**
   * Kandydaci odcinka (rama M) o → o + d·L: obiekty → `kandO[0..nO)`, belki → `kandB[0..nB)`. Komórki pod odcinkiem
   * (DDA po rzucie XY), bez powtórzeń (znaczniki). Zwraca [nO, nB] w `out`.
   */
  kandydaci(ox, oy, oz, dx, dy, dz, L, out) {
    this.licz.zapytania++;
    const C = SIATKA_TRAFIEN.komorka, W = this.W, H = this.H, x0 = this.x0, y0 = this.y0, off = this._off, wp = this._wp;
    let zn = ++this.znak;
    if (zn >= 0xffffffff) { this.znakO.fill(0); this.znakB.fill(0); zn = this.znak = 1; }
    const ZO = this.znakO, ZB = this.znakB, KO = this.kandO, KB = this.kandB;
    let nO = 0, nB = 0;
    // komórki pod odcinkiem: przejście DDA po siatce w rzucie XY (Amanatides–Woo) — tylko komórki, które odcinek przecina
    let ci = Math.floor((ox - x0) / C), cj = Math.floor((oy - y0) / C);
    const ex = ox + dx * L, ey = oy + dy * L;
    const ci1 = Math.floor((ex - x0) / C), cj1 = Math.floor((ey - y0) / C);
    const si = dx > 0 ? 1 : -1, sj = dy > 0 ? 1 : -1;
    // 1e300, nie `Infinity`: zmienna pętli z literałem Infinity w kodzie zoptymalizowanym jest liczbą w pudełku (16 B na komórkę)
    const tdx = Math.abs(dx) > 1e-12 ? C / Math.abs(dx) : 1e300, tdy = Math.abs(dy) > 1e-12 ? C / Math.abs(dy) : 1e300;
    let tmx = Math.abs(dx) > 1e-12 ? ((dx > 0 ? (ci + 1) * C + x0 - ox : ox - (ci * C + x0)) / Math.abs(dx)) : 1e300;
    let tmy = Math.abs(dy) > 1e-12 ? ((dy > 0 ? (cj + 1) * C + y0 - oy : oy - (cj * C + y0)) / Math.abs(dy)) : 1e300;
    for (let guard = 0; guard < 4096; guard++) {
      if (ci >= 0 && cj >= 0 && ci < W && cj < H) {
        const c = cj * W + ci;
        for (let k = off[c]; k < off[c + 1]; k++) {
          const v = wp[k];
          if (v >= 0) { if (ZO[v] !== zn) { ZO[v] = zn; KO[nO++] = v; } }
          else { const e = -1 - v; if (ZB[e] !== zn) { ZB[e] = zn; KB[nB++] = e; } }
        }
      }
      if (ci === ci1 && cj === cj1) break;
      if (tmx < tmy) { if (tmx > L) break; tmx += tdx; ci += si; } else { if (tmy > L) break; tmy += tdy; cj += sj; }
    }
    // płyty w locie — własna siatka (`siatkaWolnych.js`), budowana raz na krok w `promienOdcinka`
    const st = this.ok.stan, L2 = st.wolne;
    if (L2.length) nO = this.wolne.kandydaci(st, ox, oy, oz, dx, dy, dz, L, ZO, zn, KO, nO);
    // Kolejny pocisk w TYM SAMYM kroku widzi już wystający brzeg, nawet w innej komórce.
    const od = st.odgiecia;
    const ile = od.n ? od.kandydaci(ox, oy, -1e30, ex, ey, 1e30) : 0;
    for (let i = 0; i < ile; i++) { const o = od.kand[i]; if (ZO[o] !== zn) { ZO[o] = zn; KO[nO++] = o; } }
    this.licz.kandydaci += nO + nB;
    out[0] = nO; out[1] = nB;
    return out;
  }
}

const _n = [0, 0];
// wykluczenia promienia bez domknięcia na zapytanie (gorąca pętla pocisków): stan okrętu i obiekt pominięty
let _wSt = null, _wO = -1;
const _wyk = (o) => _wSt[o] >= 2 || o === _wO;

/**
 * Promień odcinka w okręt (rama M): najbliższe trafienie płyty / części albo belki w [0, L]. Jak
 * `ScenaSzkieletu._promien`, ale z siatką kandydatów i długością. `pominObiekt` — obiekt pominięty (mocowanie własnej
 * wieży tuż po wylocie; −1 — żaden). Wynik w formacie `_promien` (z `ro`, `rd`) albo null.
 */
/**
 * `promienOdcinka` z punktem O [3] i kierunkiem w `D[3..5]` (tablice — gorąca pętla wież: liczby nie idą argumentami).
 */
export function promienOdcinkaT(ok, siatka, krokId, O, D, L, pominObiekt) {
  return promienOdcinka(ok, siatka, krokId, O[0], O[1], O[2], D[3], D[4], D[5], L, pominObiekt);
}

export function promienOdcinka(ok, siatka, krokId, ox, oy, oz, dx, dy, dz, L, pominObiekt = -1) {
  siatka.odswiez(krokId);
  if (ok.stan.wolne.length && (ok._wolneKrok !== krokId || siatka.wolne.nBud < 0 || siatka.wolne.nBud > ok.stan.wolne.length)) {
    const aktywne = ok.stan.pozyWolnychDoPromienia(ok.model);
    siatka.wolne.buduj(ok.stan, ok.d.glb.trafienia.aabb, ok.stan.doTrafien, aktywne);
    ok._wolneKrok = krokId;
  }
  siatka.kandydaci(ox, oy, oz, dx, dy, dz, L, _n);
  const nO = _n[0], nB = _n[1];
  if (!nO && !nB) return null;
  const st = ok.stan;
  _wSt = st.stan; _wO = pominObiekt;
  const tp = nO ? promienWObiekty(st, ok.d.glb.trafienia, ox, oy, oz, dx, dy, dz, _wyk, L, siatka.kandO, nO) : null;
  const tb = nB ? promienWBelki(ok.sz, ok.X, ok.zerw, ox, oy, oz, dx, dy, dz, tp ? tp.t : L, siatka.kandB, nB) : null;
  let traf = tp;
  if (tb && (!tp || tb.t < tp.t)) traf = { o: -1, belka: tb.e, t: tb.t, x: tb.x, y: tb.y, z: tb.z, nx: -dx, ny: -dy, nz: -dz };
  if (!traf || traf.t > L) return null;
  traf.ro = [ox, oy, oz]; traf.rd = [dx, dy, dz];
  return traf;
}
