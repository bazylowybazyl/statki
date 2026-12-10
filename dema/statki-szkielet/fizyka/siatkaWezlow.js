// Demo „okręt na szkielecie z płytami” — SIATKA WĘZŁÓW okrętu na BIEŻĄCYCH pozycjach (moduł czysty, bez alokacji
// w biegu poza wzrostem buforów).
//
// Styk okręt ↔ okręt (`stykOkretow.js`) pyta dla każdego punktu drugiego okrętu o węzły ciała głównego w kuli R wokół
// punktu (przemieszczenie lokalne bryły i druga strona styku). Dawniej szło to przez indeks PUNKTÓW styku (`IndeksStyku`:
// próbki powierzchni + węzły, pozycje z ostatniej przebudowy, zapas na przemieszczenie i LINIOWY przegląd nadmiaru w każdym
// zapytaniu) — przy zgniocie trzech okrętów ~9 tys. zapytań, 3–5 mln sprawdzeń nadmiaru i 200–700 tys. zwróconych
// punktów (głównie próbek) na krok, 80–90% czasu kroku fizyki (pomiar 12-09, `.tmp/szkielet-opt/ETAP1.md`).
// Tu: tylko węzły ciała głównego, bieżące pozycje w ramie M (X), siatka CSR budowana od nowa w każdym kroku styku
// (O(n), ~0,05 ms przy 5 tys. węzłów) — zapytanie zwraca dokładnie węzły w kuli.
//
// KOLEJNOŚĆ wyniku = kolejność dawnego zapytania indeksu punktów (sumy zmiennoprzecinkowe i remisy wag w tej samej
// kolejności — wynik fizyki BIT W BIT): klucz węzła = komórka indeksu punktów z jego przebudowy · liczba punktów +
// numer punktu; punkty w nadmiarze indeksu na końcu, w kolejności listy nadmiaru. Zbiór ten sam: dawne zapytanie
// (pozycje z przebudowy ± zapas = największe przemieszczenie od przebudowy) było nadzbiorem, filtr e² ≤ R² na bieżących.
export class SiatkaWezlow {
  /** @param n liczba węzłów modelu, @param nPunktow liczba punktów styku (indeks punktów), @param cell bok komórki [j.] */
  constructor(n, nPunktow, cell = 18) {
    this.n = n; this.cell = cell;
    this.x0 = 0; this.y0 = 0; this.z0 = 0; this.W = 0; this.H = 0; this.D = 0;
    this.start = new Int32Array(1); this._wsk = new Int32Array(1);
    this.lista = new Int32Array(n); this.kom = new Int32Array(n);
    this.nadPos = new Int32Array(nPunktow);
    this.wynik = new Int32Array(64); this.klucz = new Float64Array(64); this.liczba = 0;
    this.licz = { budowy: 0, zapytania: 0, sprawdzone: 0 };
  }

  /**
   * Budowa z bieżących pozycji X (rama M; NaN — węzeł zniszczony), węzły ciała głównego (`model.indeksCiala(k) === 0`).
   * indeks — indeks punktów styku tego okrętu (`IndeksStyku`: komórki z przebudowy i nadmiar), nPrQ — liczba próbek
   * (punkt węzła k = nPrQ + k).
   */
  zbuduj(X, model, indeks, nPrQ) {
    const n = this.n, cell = this.cell, kom = this.kom;
    this.licz.budowy++;
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (let k = 0; k < n; k++) {
      const x = X[k * 3];
      if (!(x === x) || model.indeksCiala(k) !== 0) { kom[k] = -1; continue; }
      const y = X[k * 3 + 1], z = X[k * 3 + 2];
      kom[k] = 0;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z;
    }
    if (!(x0 <= x1)) { this.W = this.H = this.D = 0; return this; }
    this.x0 = x0; this.y0 = y0; this.z0 = z0;
    const W = this.W = Math.floor((x1 - x0) / cell) + 1, H = this.H = Math.floor((y1 - y0) / cell) + 1, D = this.D = Math.floor((z1 - z0) / cell) + 1;
    const nc = W * H * D;
    if (this.start.length < nc + 1) { this.start = new Int32Array(nc + 1); this._wsk = new Int32Array(nc); } else this.start.fill(0, 0, nc + 1);
    const st = this.start;
    for (let k = 0; k < n; k++) {
      if (kom[k] < 0) continue;
      const c = (Math.floor((X[k * 3 + 2] - z0) / cell) * H + Math.floor((X[k * 3 + 1] - y0) / cell)) * W + Math.floor((X[k * 3] - x0) / cell);
      kom[k] = c; st[c + 1]++;
    }
    for (let c = 0; c < nc; c++) st[c + 1] += st[c];
    const w = this._wsk;
    for (let c = 0; c < nc; c++) w[c] = st[c];
    for (let k = 0; k < n; k++) if (kom[k] >= 0) this.lista[w[kom[k]]++] = k;
    // kolejność dawnego zapytania: komórka punktu z przebudowy indeksu, nadmiar na końcu
    this._komPkt = indeks._komPkt; this._wNad = indeks.wNad; this._nPkt = indeks.n; this._nPrQ = nPrQ;
    for (let q = 0; q < indeks.nNad; q++) this.nadPos[indeks.nad[q]] = q;
    return this;
  }

  /**
   * Węzły w kuli (mx, my, mz, R) na pozycjach X → `this.wynik` (pierwsze `liczba`), w kolejności dawnego zapytania
   * indeksu punktów. Zwraca liczbę.
   */
  zapytaj(X, mx, my, mz, R) {
    this.licz.zapytania++;
    let nf = 0;
    if (this.W > 0) {
      const cell = this.cell;
      const ix0 = Math.max(0, Math.floor((mx - R - this.x0) / cell)), ix1 = Math.min(this.W - 1, Math.floor((mx + R - this.x0) / cell));
      const iy0 = Math.max(0, Math.floor((my - R - this.y0) / cell)), iy1 = Math.min(this.H - 1, Math.floor((my + R - this.y0) / cell));
      const iz0 = Math.max(0, Math.floor((mz - R - this.z0) / cell)), iz1 = Math.min(this.D - 1, Math.floor((mz + R - this.z0) / cell));
      // kula poza siatką (także NaN) — nic; bez tego odczyty poza tablicą komórek
      if (!(ix0 <= ix1 && iy0 <= iy1 && iz0 <= iz1)) { this.liczba = 0; return 0; }
      const R2 = R * R, st = this.start, li = this.lista, komPkt = this._komPkt, wNad = this._wNad, NP = this._nPkt, nPrQ = this._nPrQ;
      let sprawdzone = 0;
      for (let iz = iz0; iz <= iz1; iz++) for (let iy = iy0; iy <= iy1; iy++) {
        const row = (iz * this.H + iy) * this.W, a = st[row + ix0], b = st[row + ix1 + 1];
        sprawdzone += b - a;
        for (let q = a; q < b; q++) {
          const k = li[q];
          const ex = X[k * 3] - mx, ey = X[k * 3 + 1] - my, ez = X[k * 3 + 2] - mz;
          if (ex * ex + ey * ey + ez * ez > R2) continue;
          if (nf >= this.wynik.length) {
            const a2 = new Int32Array(nf * 2); a2.set(this.wynik); this.wynik = a2;
            const b2 = new Float64Array(nf * 2); b2.set(this.klucz); this.klucz = b2;
          }
          const pq = nPrQ + k;
          const key = wNad[pq] ? 4e15 + this.nadPos[pq] : komPkt[pq] * NP + pq;
          // wstawianie po kluczu (kilka–kilkadziesiąt węzłów)
          let j = nf++;
          const kl = this.klucz, wy = this.wynik;
          while (j > 0 && kl[j - 1] > key) { kl[j] = kl[j - 1]; wy[j] = wy[j - 1]; j--; }
          kl[j] = key; wy[j] = k;
        }
      }
      this.licz.sprawdzone += sprawdzone;
    }
    this.liczba = nf;
    return nf;
  }
}
