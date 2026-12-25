// ============================================================
// KONTAKT KADŁUBA ZE ŚCIANĄ RINGU (moduł czysty): z kontaktów jednego ciała w jednym kroku → impuls, odsunięcie od ściany i zgniot.
//
// Kontakty idą w GRUPY (miejsce wzdłuż kadłuba i strona ściany), bo jeden uśredniony kontakt nie umie obrócić okrętu ani trzymać go
// między dwiema ścianami. Grupy rozwiązują się razem, po kolei i kilka razy (impulsy narastające): dziób i rufa oparte o przeciwne
// burty kanału zatrzymują obrót, ale nie zlewają się w jedną normalną równą zeru.
//
// PRAWO. Ściana zabiera zbliżanie, tarcie najwyżej ułamek tego, co zabrała ściana. Do `bezSzkody` całe w jednym kroku i bez śladu.
// Szybciej kadłub zachowuje v · e^(−dt / τ) − siła zgniotu, a resztę drogi bierze zgniot. τ rośnie z prędkością: 60 m/s to wgniecenie
// kilku metrów blach, 500 m/s ponad sto metrów dziobu. Impuls nigdy nie odpycha szybciej, niż okręt nadleciał, więc energia nie rośnie.
// Zgniot przesuwa węzły bez prędkości (jak styk okrętów): pęd niesie tylko impuls.
//
// Liczy w osiach ringu względem środka masy ciała: wzdłuż, w poprzek, w górę. Bez alokacji.
// ============================================================
import { activateNode } from '../../game/beamActiveRegion3D.js';

/** Strojenie; zwykły obiekt, bo próby w Node zmieniają je w biegu. */
export const PRAWO_RINGU = {
  /** [m/s] zbliżanie, które kadłub znosi bez śladu */
  bezSzkody: 25,
  /** stała czasowa zgniotu [s] przy `bezSzkody` i od prędkości `tauV` w górę */
  tau: [0.05, 0.36], tauV: 260,
  /** to samo dla małego okrętu, który ociera się o burtę kanału (`GLADKA` w `stan.js`): ściana odbija go od razu, więc gnie się tylko skraj poszycia. Okręt o promieniu do `rOtarcia[0]` m ma pierwszą liczbę, od `rOtarcia[1]` drugą: Bellator jest cięższy i dłużej się wgniata. Dotyczy ściany, której normalna ma wzdłuż ringu mniej niż `otarcieSkos` */
  tauOtarcia: [0.012, 0.15], rOtarcia: [300, 370], otarcieSkos: 0.3,
  /** granica zgniotu: jak w styku okrętów (`PRAWO_BELLATORA`, wgryzanie ×0,25); `wysokosc` — ile metrów wysokości burty przypada na metr frontu */
  crushStrength: 300000, pancerz: 3, masaPola: 1.19, granica: 0.25, wysokosc: 64,
  tarcie: 0.2, tarcieZgniotu: 0.32,
  /** odsuwanie od ściany: luz [m], udział głębokości na krok, najwyżej tyle [m/s] */
  luz: 0.3, odsun: 0.2, odsunMaks: 30,
  /** największe przesunięcie węzła zgniotem w kroku: stała [m] + udział drogi zbliżania */
  zgniotKrok: 2, zgniotDroga: 1.5,
  /** belki przy ścianie pękają przy tylu ułamkach zwykłej granicy: [do tej prędkości cała, ułamek, od tej prędkości] */
  kruszy: [90, 0.15, 300],
  rund: 10
};

const MAKS_GRUP = 48, WIERSZ = 30;

export class Kontakt {
  constructor() {
    this.P = PRAWO_RINGU;
    this.n = 0;
    this._miejsce(1024);
    // ciało: macierz do osi ringu, prędkości przed i po
    this.M = new Float64Array(9); this.V = new Float64Array(3); this.O = new Float64Array(3); this.Vp = new Float64Array(3); this.Op = new Float64Array(3);
    /** odsunięcie i obrót ciała w tym kroku [m], [rad] */
    this.X = new Float64Array(3); this.Y = new Float64Array(3);
    this.J = new Float64Array(9);
    this.A = new Float64Array(MAKS_GRUP * WIERSZ);   // wiersze grup, opis w `_wiersz`
    this.gn = new Int32Array(MAKS_GRUP); this.gd = new Float64Array(MAKS_GRUP); this.gv = new Float64Array(MAKS_GRUP); this.cel = new Float64Array(MAKS_GRUP); this.zachowane = new Float64Array(MAKS_GRUP);
    this.jn = new Float64Array(MAKS_GRUP); this.ja = new Float64Array(MAKS_GRUP); this.jb = new Float64Array(MAKS_GRUP); this.mu = new Float64Array(MAKS_GRUP);
    this.zg = new Uint8Array(MAKS_GRUP); this.mapa = new Int16Array(MAKS_GRUP).fill(-1); this.ng = 0;
    this.acc = new Float64Array(0); this.maks = new Float64Array(0); this.pred = new Float64Array(0); this.znak = new Uint8Array(0); this.lista = new Int32Array(0);
    // wynik dla iskier i zdarzeń
    this.impuls = 0; this.zblizanie = 0; this.poslizg = 0; this.zgniot = 0; this.pekniete = 0;
    /** mały okręt sunie wzdłuż burty kanału (ustawia wołający przed `rozwiaz`) */
    this.otarcie = false;
    this.srodek = new Float64Array(3); this.normalna = new Float64Array(3);
  }

  _miejsce(n) {
    const w = (T, k, s) => { const a = new T(k * n); if (s) a.set(s); return a; };
    this.kto = w(Int32Array, 1, this.kto); this.r = w(Float64Array, 3, this.r); this.nn = w(Float64Array, 3, this.nn); this.d = w(Float64Array, 1, this.d); this.g = w(Uint8Array, 1, this.g);
  }
  /** Miejsce na następny kontakt; liczby wpisuje wołający. */
  nowy() { if (this.n === this.kto.length) this._miejsce(this.n * 2); return this.n++; }

  /**
   * Kontakty `0 … n` ciała `b` okrętu `ok`: `W` — punkty modelu, `L` — ich miejsca w układzie ciała, `gnie` — ciało ma się czym gnieść.
   * Wynik: `V`, `O` (prędkości po styku), `X`, `Y` (odsunięcie), węzły przesunięte zgniotem.
   */
  rozwiaz(D, ok, b, W, L, dt, gnie, kruche) {
    const P = this.P, n = this.n, M = this.M, I = b.invInertiaLocal, J = this.J, V = this.V, O = this.O, iM = 1 / b.mass;
    this.impuls = this.zblizanie = this.poslizg = 0; this.zgniot = this.pekniete = 0;
    this.X.fill(0); this.Y.fill(0);
    // odwrotność bezwładności w osiach ringu: M · I · Mᵀ
    for (let i = 0; i < 3; i++) {
      const a = M[i * 3], c = M[i * 3 + 1], e = M[i * 3 + 2], x = a * I[0] + c * I[3] + e * I[6], y = a * I[1] + c * I[4] + e * I[7], z = a * I[2] + c * I[5] + e * I[8];
      for (let j = 0; j < 3; j++) J[i * 3 + j] = x * M[j * 3] + y * M[j * 3 + 1] + z * M[j * 3 + 2];
    }
    this._grupy(b, L);
    const A = this.A, ng = this.ng, tw = ok.d.twardosc || 1, front = W.rozstaw * W.rozstaw / P.wysokosc;
    const sila = P.crushStrength * P.pancerz * (kruche ? Math.min(1, tw) : tw) * P.masaPola * P.granica * front * dt;
    const [r0, r1] = P.rOtarcia, tauO = P.tauOtarcia[0] + (P.tauOtarcia[1] - P.tauOtarcia[0]) * Math.max(0, Math.min(1, (b.radius - r0) / (r1 - r0)));
    let zgniata = false;
    for (let g = 0; g < ng; g++) {
      this._wiersz(g, iM);
      const o = g * WIERSZ, slizg = this.otarcie && Math.abs(A[o + 3]) < P.otarcieSkos, v = -(V[0] * A[o + 3] + V[1] * A[o + 4] + V[2] * A[o + 5] + O[0] * A[o + 12] + O[1] * A[o + 13] + O[2] * A[o + 14]);
      this.gv[g] = v; this.jn[g] = this.ja[g] = this.jb[g] = 0;
      this.zg[g] = gnie && v > P.bezSzkody ? 1 : 0;
      this.cel[g] = 0; this.mu[g] = P.tarcie;
      if (this.zg[g]) {
        const t = Math.min(1, (v - P.bezSzkody) / (P.tauV - P.bezSzkody)), tau = slizg ? tauO : P.tau[0] + (P.tau[1] - P.tau[0]) * t;
        this.cel[g] = -Math.max(0, v * Math.exp(-dt / tau) - sila * this.gn[g] * A[o + 27]);
        this.mu[g] = P.tarcieZgniotu; zgniata = true;
      }
      this.zachowane[g] = -this.cel[g];
      if (v > this.zblizanie) this.zblizanie = v;
    }
    this._impulsy(iM);
    this._odsun(iM, dt);
    let naj = -1;
    for (let g = 0; g < ng; g++) { this.impuls += this.jn[g]; if (this.jn[g] > 0 && (naj < 0 || this.jn[g] > this.jn[naj])) naj = g; }
    if (naj >= 0) {
      const o = naj * WIERSZ, Q = this.Vp, w = this.Op, x = A[o], y = A[o + 1], z = A[o + 2], nx = A[o + 3], ny = A[o + 4], nz = A[o + 5];
      const vx = Q[0] + w[1] * z - w[2] * y, vy = Q[1] + w[2] * x - w[0] * z, vz = Q[2] + w[0] * y - w[1] * x, vn = vx * nx + vy * ny + vz * nz;
      this.poslizg = Math.sqrt(Math.max(0, vx * vx + vy * vy + vz * vz - vn * vn));
      this.srodek[0] = x; this.srodek[1] = y; this.srodek[2] = z; this.normalna[0] = nx; this.normalna[1] = ny; this.normalna[2] = nz;
    }
    if (zgniata) this._zgniec(D, ok.model, b, W, dt);
  }

  /** Grupy: osiem odcinków wzdłuż kadłuba razy sześć stron ściany. Środek i normalna ważone głębokością. */
  _grupy(b, L) {
    const n = this.n, r = this.r, N = this.nn, A = this.A, mapa = this.mapa, d = this.d, skala = 4 / Math.max(1, b.radius);
    mapa.fill(-1); this.ng = 0;
    for (let i = 0; i < n; i++) {
      const o = i * 3, nx = N[o], ny = N[o + 1], nz = N[o + 2], ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
      const kl = ax >= ay && ax >= az ? (nx > 0 ? 0 : 1) : ay >= az ? (ny > 0 ? 2 : 3) : nz > 0 ? 4 : 5;
      const s = Math.max(0, Math.min(7, Math.floor(L[this.kto[i] * 3] * skala + 4))), klucz = s * 6 + kl;
      let g = mapa[klucz];
      if (g < 0) { g = mapa[klucz] = this.ng++; this.gn[g] = 0; this.gd[g] = 0; const w = g * WIERSZ; for (let k = 0; k < 7; k++) A[w + k] = 0; }
      const w = g * WIERSZ, q = Math.max(0, d[i]) + 0.5;
      A[w] += r[o] * q; A[w + 1] += r[o + 1] * q; A[w + 2] += r[o + 2] * q; A[w + 3] += nx * q; A[w + 4] += ny * q; A[w + 5] += nz * q; A[w + 6] += q;
      this.gn[g]++; if (d[i] > this.gd[g]) this.gd[g] = d[i];
      this.g[i] = g;
    }
    for (let g = 0; g < this.ng; g++) {
      const w = g * WIERSZ, q = 1 / A[w + 6], l = 1 / (Math.sqrt(A[w + 3] * A[w + 3] + A[w + 4] * A[w + 4] + A[w + 5] * A[w + 5]) || 1);
      A[w] *= q; A[w + 1] *= q; A[w + 2] *= q; A[w + 3] *= l; A[w + 4] *= l; A[w + 5] *= l;
    }
  }

  /**
   * Wiersz grupy: 0 ramię, 3 normalna, 6 styczna a, 9 styczna b, 12 / 15 / 18 — ramię × kierunek, 21 / 24 (i 27…29) — skutek obrotowy
   * normalnej i odwrotności mas. Styczna a idzie wzdłuż poślizgu, więc tarcie działa dokładnie przeciw niemu.
   */
  _wiersz(g, iM) {
    const A = this.A, o = g * WIERSZ, V = this.V, O = this.O, J = this.J, x = A[o], y = A[o + 1], z = A[o + 2], nx = A[o + 3], ny = A[o + 4], nz = A[o + 5];
    const vx = V[0] + O[1] * z - O[2] * y, vy = V[1] + O[2] * x - O[0] * z, vz = V[2] + O[0] * y - O[1] * x, vn = vx * nx + vy * ny + vz * nz;
    let ax = vx - vn * nx, ay = vy - vn * ny, az = vz - vn * nz, l = Math.sqrt(ax * ax + ay * ay + az * az);
    if (l < 1e-3) { if (Math.abs(nz) < 0.7) { ax = -ny; ay = nx; az = 0; } else { ax = 0; ay = nz; az = -ny; } l = Math.sqrt(ax * ax + ay * ay + az * az); }
    ax /= l; ay /= l; az /= l;
    const bx = ny * az - nz * ay, by = nz * ax - nx * az, bz = nx * ay - ny * ax;
    A[o + 6] = ax; A[o + 7] = ay; A[o + 8] = az; A[o + 9] = bx; A[o + 10] = by; A[o + 11] = bz;
    for (let k = 0; k < 3; k++) {
      const e = o + 3 + 3 * k, dx = A[e], dy = A[e + 1], dz = A[e + 2], f = o + 12 + 3 * k;
      const rx = A[f] = y * dz - z * dy, ry = A[f + 1] = z * dx - x * dz, rz = A[f + 2] = x * dy - y * dx;
      A[o + 27 + k] = iM + rx * (J[0] * rx + J[1] * ry + J[2] * rz) + ry * (J[3] * rx + J[4] * ry + J[5] * rz) + rz * (J[6] * rx + J[7] * ry + J[8] * rz);
    }
  }

  /** Impuls `j` wiersza `o` w kierunku `k` (0 — normalna, 1, 2 — styczne) na prędkości `v`, `w`. */
  _impulsy(iM) {
    const A = this.A, J = this.J, V = this.V, O = this.O, ng = this.ng, jn = this.jn, ja = this.ja, jb = this.jb;
    for (let runda = 0; runda < this.P.rund; runda++) {
      let zmiana = 0;
      for (let g = 0; g < ng; g++) {
        const o = g * WIERSZ, m = this.mu[g];
        for (let k = 0; k < 3; k++) {
          const e = o + 3 + 3 * k, f = o + 12 + 3 * k, dx = A[e], dy = A[e + 1], dz = A[e + 2], rx = A[f], ry = A[f + 1], rz = A[f + 2];
          const v = V[0] * dx + V[1] * dy + V[2] * dz + O[0] * rx + O[1] * ry + O[2] * rz;
          let j;
          if (k === 0) { const s = Math.max(0, jn[g] + (this.cel[g] - v) / A[o + 27]); j = s - jn[g]; jn[g] = s; }
          else {
            const T = k === 1 ? ja : jb, lim = m * jn[g], s = Math.max(-lim, Math.min(lim, T[g] - v / A[o + 27 + k]));
            j = s - T[g]; T[g] = s;
          }
          if (j === 0) continue;
          V[0] += dx * j * iM; V[1] += dy * j * iM; V[2] += dz * j * iM;
          O[0] += (J[0] * rx + J[1] * ry + J[2] * rz) * j; O[1] += (J[3] * rx + J[4] * ry + J[5] * rz) * j; O[2] += (J[6] * rx + J[7] * ry + J[8] * rz) * j;
          zmiana = Math.max(zmiana, Math.abs(j) * iM);
        }
      }
      if (zmiana < 1e-4) break;
    }
  }

  /** Zanurzenie bez zgniotu: ciało odsuwa się od ściany (przesunięcie i obrót), prędkość się nie zmienia. */
  _odsun(iM, dt) {
    const A = this.A, J = this.J, X = this.X, Y = this.Y, P = this.P, ng = this.ng, S = this.cel, ja = this.ja;
    let jest = false;
    for (let g = 0; g < ng; g++) { S[g] = this.zg[g] ? 0 : Math.min(P.odsunMaks * dt, P.odsun * (this.gd[g] - P.luz)); ja[g] = 0; if (S[g] > 0) jest = true; }
    if (!jest) return;
    for (let runda = 0; runda < 6; runda++) for (let g = 0; g < ng; g++) {
      if (!(S[g] > 0)) continue;
      const o = g * WIERSZ, dx = A[o + 3], dy = A[o + 4], dz = A[o + 5], rx = A[o + 12], ry = A[o + 13], rz = A[o + 14];
      const v = X[0] * dx + X[1] * dy + X[2] * dz + Y[0] * rx + Y[1] * ry + Y[2] * rz, s = Math.max(0, ja[g] + (S[g] - v) / A[o + 27]), j = s - ja[g];
      if (j === 0) continue;
      ja[g] = s;
      X[0] += dx * j * iM; X[1] += dy * j * iM; X[2] += dz * j * iM;
      Y[0] += (J[0] * rx + J[1] * ry + J[2] * rz) * j; Y[1] += (J[3] * rx + J[4] * ry + J[5] * rz) * j; Y[2] += (J[6] * rx + J[7] * ry + J[8] * rz) * j;
    }
  }

  /** Węzły pod kontaktami grup w zgniocie wypchnięte ze ściany (układ ciała), a belki przeciążone przy nich pękają od razu. */
  _zgniec(D, m, b, W, dt) {
    const s = b.nodeStore, P = this.P, K = W.K, M = this.M, N = this.nn, gB = m._gdzieB, gI = m._gdzieI, bi = m.bodies.indexOf(b), iM = s.invMass;
    if (this.acc.length < s.count * 3) { const c = Math.max(s.count, 512); this.acc = new Float64Array(3 * c); this.maks = new Float64Array(c); this.pred = new Float64Array(c); this.znak = new Uint8Array(c); this.lista = new Int32Array(c); }
    const acc = this.acc, maks = this.maks, pred = this.pred, znak = this.znak, lista = this.lista;
    let nl = 0;
    for (let i = 0; i < this.n; i++) {
      const g = this.g[i], d = this.d[i];
      if (!this.zg[g] || !(d > 0)) continue;
      const k0 = this.kto[i] * K, o = i * 3, nx = M[0] * N[o] + M[3] * N[o + 1] + M[6] * N[o + 2], ny = M[1] * N[o] + M[4] * N[o + 1] + M[7] * N[o + 2], nz = M[2] * N[o] + M[5] * N[o + 1] + M[8] * N[o + 2];
      let w2 = 0;
      for (let k = k0; k < k0 + K; k++) { const w = W.wez[k]; if (w >= 0 && gB[w] === bi) w2 += W.wag[k] * W.wag[k] * iM[gI[w]]; }
      if (!(w2 > 0)) continue;
      const lam = d / w2;
      for (let k = k0; k < k0 + K; k++) {
        const w = W.wez[k];
        if (w < 0 || gB[w] !== bi) continue;
        const j = gI[w], f = W.wag[k] * iM[j] * lam;
        if (!(f > 0)) continue;
        if (!znak[j]) { znak[j] = 1; lista[nl++] = j; acc[j * 3] = acc[j * 3 + 1] = acc[j * 3 + 2] = 0; maks[j] = pred[j] = 0; }
        acc[j * 3] += nx * f; acc[j * 3 + 1] += ny * f; acc[j * 3 + 2] += nz * f;
        if (f > maks[j]) maks[j] = f;
        if (this.zachowane[g] > pred[j]) pred[j] = this.zachowane[g];
      }
      this.zgniot++;
    }
    // suma od wielu punktów wokół węzła nie może go wystrzelić dalej, niż sięga najgłębszy z nich
    const sufit = P.zgniotKrok + this.zblizanie * dt * P.zgniotDroga;
    for (let q = 0; q < nl; q++) {
      const j = lista[q], o = j * 3;
      znak[j] = 0;
      const l = Math.sqrt(acc[o] * acc[o] + acc[o + 1] * acc[o + 1] + acc[o + 2] * acc[o + 2]), lim = Math.min(maks[j], sufit), f = l > lim && l > 0 ? lim / l : 1;
      s.x[j] += acc[o] * f; s.y[j] += acc[o + 1] * f; s.z[j] += acc[o + 2] * f;
      if (l > 1e-6) {      // węzeł przy ścianie stoi względem niej, a kadłub jeszcze jedzie: bez tego belki wypychały go z powrotem w ścianę
        const ax = acc[o] / l, ay = acc[o + 1] / l, az = acc[o + 2] / l, k = pred[j] - (s.vx[j] * ax + s.vy[j] * ay + s.vz[j] * az);
        if (k > 0) { s.vx[j] += ax * k; s.vy[j] += ay * k; s.vz[j] += az * k; }
      }
      activateNode(b, j);
    }
    // Uderzenie o nieruchomą ścianę jest gwałtowne: belki pękają, zanim zdążą się ugiąć, i przednia część naprawdę się rozsypuje.
    if (nl) { b._hashTick = -1; b.meshDirty = true; this.pekniete = this._pekaj(D, b, lista, nl); }
  }

  _pekaj(D, b, lista, nl) {
    const [od, ulamek, pelna] = this.P.kruszy, cfg = D.config, cala = cfg.globalBreakMul;
    cfg.globalBreakMul = cala * (1 - (1 - ulamek) * Math.max(0, Math.min(1, (this.zblizanie - od) / (pelna - od))));
    const ile = D._breakOverloaded(b, lista, nl);
    cfg.globalBreakMul = cala;
    return ile;
  }
}
