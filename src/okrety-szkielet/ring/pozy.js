// ============================================================
// CZY KADŁUB SIĘ TU ZMIEŚCI (moduł czysty): pytania o cały okręt w dowolnej pozie, zadawane temu samemu polu ścian, z którym się zderza.
// Styk liczy `stan.js`. Stąd biorą odpowiedź ci, którzy prowadzą okręt między ścianami, zanim się w nich znajdzie:
//   - wyprowadzanie okrętu puszczonego w bryle (`stan.js`): najbliższe miejsce, w którym cały kadłub jest wolny,
//   - dok R01 i stacja kolei (`straz.js`): którą oś wolno teraz ruszyć,
//   - automat napędu (`naped/sciany.js`): czy jest miejsce na obrót, co stoi na kursie, gdzie skończyć skok.
//
// POZA `Z` = [x, y, z, R00 … R22]: środek ciała głównego i jego obrót (wierszami) w układzie fizyki. Kadłub to punkty poszycia w drzewie kul
// (`punkty.js`), takie, jakie są teraz, więc rozbity okręt pyta o swój prawdziwy kształt. Kula daleko od ściany skreśla 64 punkty naraz.
// ============================================================
import { W_GRUPIE, W_KLASTRZE } from './punkty.js';

const { sqrt, abs, max, min } = Math, ZA_PASEM = 1500, ZASIEG = 9000;
/** Kierunki, w których szuka się wyjścia z bryły, w osiach ringu: [wzdłuż, w bok, w górę, waga drogi]. W dół i wzdłuż ringu wychodzi się niechętnie. */
const KIERUNKI = [];
for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
  const l = Math.hypot(a, b, c); if (l > 0) KIERUNKI.push(a / l, b / l, c / l, (c < 0 ? 1.7 : c > 0 ? 1 : 1.05) * (a !== 0 ? 1.25 : 1));
}
const ILE = KIERUNKI.length / 4;
/** Przekrój samego ringu [m]: dalej droga idzie długimi krokami. Obwód toru wisi 181 km niżej i ma własne prowadzenie. */
const PRZEKROJ = Object.freeze({ bokOd: -23500, bokDo: 16500, zOd: -6500, zDo: 6000 });

export class PozyRingu {
  constructor(ring) {
    this.ring = ring; this.F = new Float64Array(8); this._n(1024);
    this.Z = new Float64Array(12); this.Z1 = new Float64Array(12); this.K = new Float64Array(12);
    this._p = { x: 0, y: 0, z: 0 };
    /** ostatnie `wyjscie`: przesunięcie w osiach ringu [m] i jego długość */
    this.W = new Float64Array(4);
    this.licz = { poz: 0, pytan: 0 };
  }
  _n(n) { this.P = new Float64Array(3 * n); this.D = new Float64Array(n); this.I = new Int32Array(n); this.J = new Int32Array(n); this.B = new Float64Array(n); }

  /** Część główna okrętu z aktualnymi punktami albo null (wrak bez niej, okręt bez punktów styku). */
  cialo(ok) {
    this.ring.przygotuj(ok); const S = ok.ring; if (S === null || ok.model.bodies[0].dead) return null;
    S.odswiez(ok); const c = S.ciala[0]; if (!c || c.bi !== 0 || c.n < 3) return null;
    if (this.I.length < c.n + 8) this._n(c.n + 256);
    return c;
  }
  /** Dzisiejsza poza okrętu → `Z`. */
  dzisiaj(ok, Z = this.Z) { const b = ok.model.bodies[0], R = ok.model.D._refreshRot(b); Z[0] = b.pos.x; Z[1] = b.pos.y; Z[2] = b.pos.z; for (let i = 0; i < 9; i++) Z[3 + i] = R[i]; return Z; }

  _osie(Z) {
    const g = this.ring, F = this.F, dx = Z[0] - g.x, dy = Z[1] - g.y, R = sqrt(dx * dx + dy * dy) || 1; let a = g.kat - Math.atan2(dy, dx); a -= 2 * Math.PI * Math.floor(a / (2 * Math.PI) + 0.5);
    F[0] = dx / R; F[1] = dy / R; F[2] = R; F[3] = a * g.r; F[4] = R - g.r; F[5] = Z[2]; F[6] = R / g.r; F[7] = 0.5 / R;
  }
  /** Kule `T` (co cztery liczby) o numerach `I[0 … n)` albo wszystkie → odległości od ściany w `D`. */
  _kule(T, krok, I, n, Z, idx = null) {
    const F = this.F, P = this.P, c = F[0], s = F[1], ka = F[6], krz = F[7];
    for (let q = 0; q < n; q++) {
      const i = I === null ? q : I[q], o = (idx === null ? i : idx[i]) * krok, x = T[o], y = T[o + 1], z = T[o + 2];
      const X = Z[3] * x + Z[4] * y + Z[5] * z, Y = Z[6] * x + Z[7] * y + Z[8] * z, a = s * X - c * Y;
      P[3 * q] = F[3] + a / ka; P[3 * q + 1] = F[4] + c * X + s * Y + a * a * krz; P[3 * q + 2] = F[5] + Z[9] * x + Z[10] * y + Z[11] * z;
    }
    this.licz.pytan += n; this.ring._odstepy(P, n, this.D);
  }

  /** Najmniejszy prześwit poszycia w pozie `Z` [m], ujemny w bryle. Powyżej `dosc` nie szuka i oddaje `dosc`. */
  przeswit(ok, c, Z, dosc = 390) {
    const kul = c.kul, S = ok.ring, kula = S.W.kula, D = this.D, B = this.B, I = this.I, J = this.J; this.licz.poz++;
    this._osie(Z); this._kule(kul.G, 4, null, kul.ng, Z); let n = 0, naj = dosc;
    for (let g = 0; g < kul.ng; g++) if (D[g] - kul.G[4 * g + 3] - kula < naj) for (let k = g * W_GRUPIE, e = min(kul.nk, k + W_GRUPIE); k < e; k++) I[n++] = k;
    if (!n) return naj;
    this._kule(kul.K, 4, I, n, Z); let m = 0;
    // najpierw najgłębsze klastry: ich punkty skreślają resztę
    for (let q = 0; q < n; q++) { B[q] = D[q] - kul.K[4 * I[q] + 3] - kula; }
    for (;;) {
      let q0 = -1; for (let q = 0; q < n; q++) if (B[q] < naj && (q0 < 0 || B[q] < B[q0])) q0 = q;
      if (q0 < 0) return naj;
      const k = I[q0]; B[q0] = Infinity; m = 0; for (let i = c.od + k * W_KLASTRZE, e = min(c.od + c.n, i + W_KLASTRZE); i < e; i++) J[m++] = i;
      this._kule(S.L, 3, J, m, Z, S.idx); for (let q = 0; q < m; q++) if (D[q] - kula < naj) naj = D[q] - kula;
    }
  }

  /** O ile metrów co najmniej trzeba przesunąć kadłub z pozy `Z`, żeby był wolny z luzem `luz`; 0 — już jest. Szybkie „jeszcze nie” z samych kul. */
  brakuje(ok, c, Z, luz) {
    const kul = c.kul, S = ok.ring, kula = S.W.kula, D = this.D, I = this.I, J = this.J; this.licz.poz++;
    this._osie(Z); this._kule(kul.G, 4, null, kul.ng, Z); let n = 0, w = 0;
    for (let g = 0; g < kul.ng; g++) { const r = kul.G[4 * g + 3]; w = max(w, luz - D[g] - r); if (D[g] < r + kula + luz) for (let k = g * W_GRUPIE, e = min(kul.nk, k + W_GRUPIE); k < e; k++) I[n++] = k; }
    if (w > 12 || !n) return w;
    this._kule(kul.K, 4, I, n, Z); let m = 0;
    for (let q = 0; q < n; q++) { const k = I[q], r = kul.K[4 * k + 3]; w = max(w, luz - D[q] - r); if (D[q] < r + kula + luz) for (let i = c.od + k * W_KLASTRZE, e = min(c.od + c.n, i + W_KLASTRZE); i < e; i++) J[m++] = i; }
    if (w > 12 || !m) return w;
    this._kule(S.L, 3, J, m, Z, S.idx); for (let q = 0; q < m; q++) w = max(w, luz - D[q] + kula);
    return w;
  }

  /**
   * Najbliższe miejsce, w którym cały kadłub jest wolny: z pozy `Z` prosto w jednym z 26 kierunków. Kierunki rosną razem, zawsze ten, który na
   * razie wymaga najmniej drogi, więc pierwszy wolny jest najbliższy. → 1 i `W` = [wzdłuż, w bok, w górę, droga]; 0 — w `ZASIEG` m nic nie ma;
   * −1 — jeszcze nie wiadomo: szukanie idzie porcjami po `ile` pytań do pola, następna z tym samym `T` (`noweSzukanie`) i tą samą pozą.
   */
  wyjscie(ok, c, Z, T, luz = 5, ile = Infinity) {
    const W = this.W, Q = this.Z1, K = this.K, koniec = this.licz.pytan + ile; for (let i = 3; i < 12; i++) Q[i] = Z[i];
    if (T[0] < 0) { const w0 = this.brakuje(ok, c, Z, luz); if (w0 <= 0) { W[0] = W[1] = W[2] = W[3] = 0; return 1; } T.fill(w0); }
    this._osie(Z); const co = this.F[0], si = this.F[1];
    while (this.licz.pytan < koniec) {
      let i = 0; for (let k = 1; k < ILE; k++) if (T[k] * KIERUNKI[4 * k + 3] < T[i] * KIERUNKI[4 * i + 3]) i = k;
      const t = T[i], a = KIERUNKI[4 * i] * t, b = KIERUNKI[4 * i + 1] * t, d = KIERUNKI[4 * i + 2] * t; if (t > ZASIEG) return 0;
      Q[0] = Z[0] + si * a + co * b; Q[1] = Z[1] - co * a + si * b; Q[2] = Z[2] + d;
      const w = this.brakuje(ok, c, Q, luz);
      if (w <= 0) { W[0] = a; W[1] = b; W[2] = d; W[3] = t; for (let k = 0; k < 12; k++) K[k] = Q[k]; if (this._otwarte(ok, c, K, co, si)) return 1; for (let k = 0; k < 12; k++) Q[k] = K[k]; T[i] = t + 120; } else T[i] = t + max(6, w);
    }
    return -1;
  }
  /** Czy z pozy `K` jest prosta droga na otwartą przestrzeń: w górę, w stronę kosmosu, planety albo wzdłuż ringu. Wolna komora w środku budowli nie jest wyjściem. */
  _otwarte(ok, c, K, co, si) {
    return this.droga(ok, c, K, 0, 0, 1, 0, 1500, 2, 40) === Infinity || this.droga(ok, c, K, si, -co, 0, 0, 3500, 2, 40) === Infinity || this.droga(ok, c, K, -si, co, 0, 0, 3500, 2, 40) === Infinity
      || this.droga(ok, c, K, co, si, 0, 0, 2600, 2, 40) === Infinity || this.droga(ok, c, K, -co, -si, 0, 0, 2600, 2, 40) === Infinity;
  }

  /**
   * Droga kadłuba po prostej z pozy `Z` w kierunku (dx, dy, dz): → metry, po których do ściany zostaje mniej niż `luz`, albo Infinity, gdy do `doo` nic nie
   * stoi (`ile` — najwyżej tyle poz, w szczelinie krok jest mały). Okręt, który już jest bliżej ściany niż `luz`, może się przy niej ruszyć, byle nie bliżej; stojący w bryle nie ma drogi.
   */
  droga(ok, c, Z, dx, dy, dz, od, doo, luz, ile = 4000) {
    const Q = this.Z1, g = this.ring, p = this._p, blad = g.blad, r = ok.model.bodies[0].radius + 400, C = PRZEKROJ; for (let i = 3; i < 12; i++) Q[i] = Z[i];
    let L = luz; for (let t = od, n = 0; t <= doo;) {
      p.x = Q[0] = Z[0] + dx * t; p.y = Q[1] = Z[1] + dy * t; p.z = Q[2] = Z[2] + dz * t;
      const bx = p.x - g.x, by = p.y - g.y, bok = sqrt(bx * bx + by * by) - g.r; if (bok < C.bokOd - r || bok > C.bokDo + r || p.z < C.zOd - r || p.z > C.zDo + r) { t += ZA_PASEM; continue; }
      const w = this.przeswit(ok, c, Q, 390); if (t === od && w < luz) L = w > -20 ? min(luz, w - 1) : luz; if (w < L || ++n > ile) return t;
      t += max(8, 0.92 * (w - L) - 0.5 * blad);
    }
    return Infinity;
  }

  /** Obrót w miejscu od pozy `Z` do kursu `kurs + dKurs` i pochylenia `kat`: czy dziób i rufa niczego po drodze nie dotkną z luzem `luz`. */
  obrot(ok, c, Z, kurs, dKurs, kat0, kat, luz) {
    const Q = this.Z1, r = ok.model.bodies[0].radius, dK = kat - kat0, calosc = max(abs(dKurs), abs(dK)); Q[0] = Z[0]; Q[1] = Z[1]; Q[2] = Z[2]; let L = luz;
    for (let a = 0; ;) {
      const u = calosc > 1e-6 ? a / calosc : 1; poza(Q, kurs + dKurs * u, kat0 + dK * u); const w = this.przeswit(ok, c, Q, 390);
      if (a === 0 && w < luz) L = min(luz, w - 1); if (w < L) return false; if (a >= calosc) return true;
      a = min(calosc, a + max(0.01, 0.9 * (w - L) / r / (dK !== 0 && dKurs !== 0 ? 1.4 : 1)));
    }
  }
}

/** Stan szukania wyjścia z bryły; `T[0] < 0` — od początku. */
export const noweSzukanie = () => new Float64Array(ILE).fill(-1);

/** Obrót okrętu bez przechyłu, o kursie i pochyleniu dzioba [rad] → `Z[3 … 11]`. */
export function poza(Z, kurs, kat) {
  const c = Math.cos(kurs), s = Math.sin(kurs), p = Math.cos(kat), w = Math.sin(kat);
  Z[3] = c * p; Z[4] = -s; Z[5] = -c * w; Z[6] = s * p; Z[7] = c; Z[8] = -s * w; Z[9] = w; Z[10] = 0; Z[11] = p; return Z;
}
