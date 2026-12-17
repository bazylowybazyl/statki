// SIATKA PŁYT W LOCIE jednego okrętu (czysty moduł): kandydaci odcinka pocisku spośród oderwanych płyt.
// Po co: w dużej bitwie (40 okrętów, 90 s) lata ~20 tys. płyt, a test każdej z nich dla każdego odcinka pocisku zajmował
// ponad połowę kroku fizyki (pomiar 2026-12-17: 57 z 82 ms). Tu: raz na krok okrętu płyty w locie trafiają do kubełków siatki
// XY ramy M (skrót komórki — chmura odłamków bywa rozległa), zapytanie idzie po komórkach pod odcinkiem i odrzuca płyty
// dalej od niego niż promień ich kuli. Nie gubi trafień: kula obejmuje pudło płyty z zapasem pozy (test — zgodność z pełnym
// przeglądem). Płyty oderwane PO zbudowaniu siatki w tym samym kroku (lista tylko rośnie) sprawdzane są wprost.
import { POZA_FLOAT } from '../plyty/plyty.js';

const KOMORKA = 160, KUBELKI = 2048, MASKA = KUBELKI - 1, ZAPAS = 1;
const skrot = (i, j) => (Math.imul(i, 73856093) ^ Math.imul(j, 19349663)) & MASKA;

export class SiatkaWolnych {
  constructor(n) {
    this.kula = new Float64Array(n * 4);      // środek (rama M) i promień kuli płyty
    this.off = new Int32Array(KUBELKI + 1);
    this.wp = new Int32Array(1024);
    this.duze = new Int32Array(64); this.nDuze = 0;      // płyty większe niż kilka komórek — zawsze kandydatki
    this.nBud = -1;                           // długość listy `wolne` przy budowie
  }

  /** Kubełki z bieżących póz (`pozyWolnychDoPromienia` tego kroku). `A` — pudła lokalne obiektów (6 na obiekt). */
  buduj(st, A) {
    const L = st.wolne, P = st.poza, K = this.kula, off = this.off, zp = st.zapasPozy;
    off.fill(0); this.nDuze = 0; this.nBud = L.length;
    for (let przejscie = 0; przejscie < 2; przejscie++) {
      for (let q = 0; q < L.length; q++) {
        const o = L[q];
        if (st.stan[o] !== 1) continue;
        const k = o * 4;
        if (przejscie === 0) {
          const a = o * 6, b = o * POZA_FLOAT;
          const cx = (A[a] + A[a + 3]) * 0.5, cy = (A[a + 1] + A[a + 4]) * 0.5, cz = (A[a + 2] + A[a + 5]) * 0.5;
          const hx = (A[a + 3] - A[a]) * 0.5, hy = (A[a + 4] - A[a + 1]) * 0.5, hz = (A[a + 5] - A[a + 2]) * 0.5;
          K[k] = P[b] * cx + P[b + 1] * cy + P[b + 2] * cz + P[b + 3];
          K[k + 1] = P[b + 4] * cx + P[b + 5] * cy + P[b + 6] * cz + P[b + 7];
          K[k + 2] = P[b + 8] * cx + P[b + 9] * cy + P[b + 10] * cz + P[b + 11];
          K[k + 3] = Math.sqrt(hx * hx + hy * hy + hz * hz) + (zp ? zp[o] * 1.75 : 0) + ZAPAS;
        }
        const r = K[k + 3];
        if (!(r < KOMORKA * 2)) {
          if (przejscie === 0) { if (this.nDuze === this.duze.length) { const d = new Int32Array(this.nDuze * 2); d.set(this.duze); this.duze = d; } this.duze[this.nDuze++] = o; }
          continue;
        }
        const i0 = Math.floor((K[k] - r) / KOMORKA), i1 = Math.floor((K[k] + r) / KOMORKA), j0 = Math.floor((K[k + 1] - r) / KOMORKA), j1 = Math.floor((K[k + 1] + r) / KOMORKA);
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
          const h = skrot(i, j);
          if (przejscie === 0) off[h + 1]++; else this.wp[--off[h + 1]] = o;
        }
      }
      if (przejscie === 0) {
        for (let h = 0; h < KUBELKI; h++) off[h + 1] += off[h];
        if (this.wp.length < off[KUBELKI]) this.wp = new Int32Array(Math.max(1024, off[KUBELKI] * 1.5 | 0));
        // drugie przejście wypełnia kubełek h od końca: off[h + 1] schodzi do początku kubełka h
      }
    }
    // off[h + 1] = początek kubełka h → przesunięcie do zwykłej postaci: kubełek h = [off[h], off[h + 1])
    const suma = this._suma(L, st);
    for (let h = 0; h < KUBELKI; h++) off[h] = off[h + 1];
    off[KUBELKI] = suma;
  }

  _suma(L, st) {
    let s = 0; const K = this.kula;
    for (let q = 0; q < L.length; q++) {
      const o = L[q]; if (st.stan[o] !== 1) continue;
      const k = o * 4, r = K[k + 3]; if (!(r < KOMORKA * 2)) continue;
      s += (Math.floor((K[k] + r) / KOMORKA) - Math.floor((K[k] - r) / KOMORKA) + 1) * (Math.floor((K[k + 1] + r) / KOMORKA) - Math.floor((K[k + 1] - r) / KOMORKA) + 1);
    }
    return s;
  }

  /** Dopisuje kandydatów odcinka o → o + d·L do `KO` od `nO` (znaczniki `ZO` — bez powtórzeń). Zwraca nową liczbę. */
  kandydaci(st, ox, oy, oz, dx, dy, dz, L, ZO, zn, KO, nO) {
    const W = st.wolne, S = st.stan, K = this.kula, off = this.off, wp = this.wp;
    for (let q = this.nBud; q < W.length; q++) { const o = W[q]; if (S[o] === 1 && ZO[o] !== zn) { ZO[o] = zn; KO[nO++] = o; } }
    for (let q = 0; q < this.nDuze; q++) { const o = this.duze[q]; if (S[o] === 1 && ZO[o] !== zn) { ZO[o] = zn; KO[nO++] = o; } }
    let ci = Math.floor(ox / KOMORKA), cj = Math.floor(oy / KOMORKA);
    const ci1 = Math.floor((ox + dx * L) / KOMORKA), cj1 = Math.floor((oy + dy * L) / KOMORKA);
    const si = dx > 0 ? 1 : -1, sj = dy > 0 ? 1 : -1, ax = Math.abs(dx), ay = Math.abs(dy);
    const tdx = ax > 1e-12 ? KOMORKA / ax : 1e300, tdy = ay > 1e-12 ? KOMORKA / ay : 1e300;
    let tmx = ax > 1e-12 ? (dx > 0 ? (ci + 1) * KOMORKA - ox : ox - ci * KOMORKA) / ax : 1e300;
    let tmy = ay > 1e-12 ? (dy > 0 ? (cj + 1) * KOMORKA - oy : oy - cj * KOMORKA) / ay : 1e300;
    for (let guard = 0; guard < 4096; guard++) {
      const h = skrot(ci, cj);
      for (let q = off[h]; q < off[h + 1]; q++) {
        const o = wp[q];
        if (ZO[o] === zn || S[o] !== 1) continue;
        const k = o * 4, px = K[k] - ox, py = K[k + 1] - oy, pz = K[k + 2] - oz;
        let t = px * dx + py * dy + pz * dz; if (t < 0) t = 0; else if (t > L) t = L;
        const ex = px - dx * t, ey = py - dy * t, ez = pz - dz * t, r = K[k + 3];
        if (ex * ex + ey * ey + ez * ez > r * r) continue;
        ZO[o] = zn; KO[nO++] = o;
      }
      if (ci === ci1 && cj === cj1) break;
      if (tmx < tmy) { if (tmx > L) break; tmx += tdx; ci += si; } else { if (tmy > L) break; tmy += tdy; cj += sj; }
    }
    return nO;
  }
}
