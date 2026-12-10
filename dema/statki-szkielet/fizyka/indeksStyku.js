// Demo „okręt na szkielecie z płytami” — INDEKS PRZESTRZENNY punktów styku (moduł czysty).
//
// Próba liczyła styk pełnym przeglądem 4,2–5,4 tys. punktów co krok (0,32 ms na parę). Tu: siatka jednorodna nad
// POZYCJAMI SPOCZYNKOWYMI punktów w ramie M (P0), CSR (początek komórki + lista punktów). Zapytanie: pudło w ramie M
// powiększone o zapas = największe przemieszczenie węzła ciała głównego od spoczynku (punkt jest kombinacją wypukłą
// swoich węzłów, więc odjeżdża od spoczynku najwyżej tyle) → komórki pudła → kandydaci. Wynik zapytania jest
// NADZBIOREM punktów, które naprawdę leżą w pudle (test dokładny robi styk na bieżących pozycjach).
// Bez alokacji w zapytaniu (bufor wyniku rośnie tylko, gdy brakuje miejsca).
// NADMIAR (2026-12-09, koszt zderzenia Atlasa): punkt, którego węzeł odjechał od pozycji z budowy siatki, wypada z siatki
// do krótkiej listy z BIEŻĄCĄ pozycją (`dodajNadmiar` / `ustawNadmiar`), sprawdzanej liniowo w każdym zapytaniu —
// zgniot dotyka kilkuset punktów, a przebudowa całej siatki Atlasa (~40 tys. punktów) kosztowała 0,4–1,5 ms prawie
// co krok zgniotu. Przebudowa całości dopiero, gdy nadmiar urośnie (`styk.js`).

export class IndeksStyku {
  /**
   * @param rest   Float64Array 3n — pozycje spoczynkowe punktów
   * @param n      liczba punktów
   * @param cell   bok komórki [j.]
   */
  constructor(rest, n, cell = 16) {
    this.n = n; this.cell = cell;
    this.wNad = new Uint8Array(n);
    this.nad = new Int32Array(Math.min(n, 1024)); this.nNad = 0;
    this.posNad = new Float64Array(n * 3);
    this.przebuduj(rest);
    this.wynik = new Int32Array(256);
    this.liczba = 0;
  }
  /** Punkt i wypada z siatki do nadmiaru (pozycję podaje `ustawNadmiar`). */
  dodajNadmiar(i) {
    if (this.wNad[i]) return;
    this.wNad[i] = 1;
    if (this.nNad >= this.nad.length) { const nw = new Int32Array(this.nad.length * 2); nw.set(this.nad); this.nad = nw; }
    this.nad[this.nNad++] = i;
    this.posNad[i * 3] = NaN;
  }
  ustawNadmiar(i, x, y, z) { const p = this.posNad; p[i * 3] = x; p[i * 3 + 1] = y; p[i * 3 + 2] = z; }
  /** Siatka od nowa z podanych pozycji (np. bieżących, gdy okręt mocno odkształcony). NaN — punkt poza siatką. */
  przebuduj(rest) {
    const n = this.n, cell = this.cell;
    for (let q = 0; q < this.nNad; q++) this.wNad[this.nad[q]] = 0;
    this.nNad = 0;
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (let i = 0; i < n; i++) {
      const x = rest[i * 3], y = rest[i * 3 + 1], z = rest[i * 3 + 2];
      if (!(x === x)) continue;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z;
    }
    this.x0 = x0; this.y0 = y0; this.z0 = z0;
    const W = this.W = Math.max(1, Math.floor((x1 - x0) / cell) + 1);
    const H = this.H = Math.max(1, Math.floor((y1 - y0) / cell) + 1);
    const D = this.D = Math.max(1, Math.floor((z1 - z0) / cell) + 1);
    const nc = W * H * D;
    const start = this.start = (this.start && this.start.length >= nc + 1) ? this.start : new Int32Array(nc + 1);
    start.fill(0, 0, nc + 1);
    const kom = this._komPkt = (this._komPkt && this._komPkt.length >= n) ? this._komPkt : new Int32Array(n);
    let ile = 0;
    for (let i = 0; i < n; i++) {
      if (!(rest[i * 3] === rest[i * 3])) { kom[i] = -1; continue; }
      const c = this._kom(rest[i * 3], rest[i * 3 + 1], rest[i * 3 + 2]);
      kom[i] = c; start[c + 1]++; ile++;
    }
    for (let c = 0; c < nc; c++) start[c + 1] += start[c];
    const lista = this.lista = (this.lista && this.lista.length >= n) ? this.lista : new Int32Array(n);
    const wsk = this._wsk = (this._wsk && this._wsk.length >= nc) ? this._wsk : new Int32Array(nc);
    wsk.set(start.subarray(0, nc));
    for (let i = 0; i < n; i++) if (kom[i] >= 0) lista[wsk[kom[i]]++] = i;
    this.wPunktow = ile;
  }
  _kom(x, y, z) {
    const ix = Math.min(this.W - 1, Math.max(0, Math.floor((x - this.x0) / this.cell)));
    const iy = Math.min(this.H - 1, Math.max(0, Math.floor((y - this.y0) / this.cell)));
    const iz = Math.min(this.D - 1, Math.max(0, Math.floor((z - this.z0) / this.cell)));
    return (iz * this.H + iy) * this.W + ix;
  }
  /**
   * Punkty, których pozycja spoczynkowa leży w pudle [min − zapas, max + zapas] (ramie M). Wynik w `this.wynik`
   * (pierwsze `this.liczba` pozycji); zwraca liczbę. Komórki przeglądane = pudło ∩ siatka (poza siatką — nic).
   */
  zapytaj(minX, minY, minZ, maxX, maxY, maxZ, zapas = 0) {
    const c = this.cell;
    const ix0 = Math.max(0, Math.floor((minX - zapas - this.x0) / c)), ix1 = Math.min(this.W - 1, Math.floor((maxX + zapas - this.x0) / c));
    const iy0 = Math.max(0, Math.floor((minY - zapas - this.y0) / c)), iy1 = Math.min(this.H - 1, Math.floor((maxY + zapas - this.y0) / c));
    const iz0 = Math.max(0, Math.floor((minZ - zapas - this.z0) / c)), iz1 = Math.min(this.D - 1, Math.floor((maxZ + zapas - this.z0) / c));
    let n = 0;
    const st = this.start, li = this.lista, wNad = this.wNad, nNad = this.nNad;
    if (ix0 <= ix1 && iy0 <= iy1 && iz0 <= iz1) for (let iz = iz0; iz <= iz1; iz++) for (let iy = iy0; iy <= iy1; iy++) {
      const wiersz = (iz * this.H + iy) * this.W;
      const a = st[wiersz + ix0], b = st[wiersz + ix1 + 1];
      if (b <= a) continue;
      if (n + (b - a) > this.wynik.length) {
        const nw = new Int32Array(Math.max(this.wynik.length * 2, n + (b - a)));
        nw.set(this.wynik.subarray(0, n)); this.wynik = nw;
      }
      if (nNad) { for (let q = a; q < b; q++) { const i = li[q]; if (!wNad[i]) this.wynik[n++] = i; } }
      else for (let q = a; q < b; q++) this.wynik[n++] = li[q];
    }
    if (nNad) {
      const P = this.posNad, ax = minX - zapas, ay = minY - zapas, az = minZ - zapas, bx = maxX + zapas, by = maxY + zapas, bz = maxZ + zapas;
      if (n + nNad > this.wynik.length) { const nw = new Int32Array(n + nNad + 256); nw.set(this.wynik.subarray(0, n)); this.wynik = nw; }
      for (let q = 0; q < nNad; q++) {
        const i = this.nad[q], x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
        if (x >= ax && x <= bx && y >= ay && y <= by && z >= az && z <= bz) this.wynik[n++] = i;
      }
    }
    this.liczba = n;
    return n;
  }
}
