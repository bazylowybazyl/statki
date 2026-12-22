// POLE WODY — ruchome lustro morza i jeziora pod okrętem (moduł czysty: bez three, DOM i losowości; worker fizyki).
//
// Siatka N × N próbek co `oczko` metrów wokół miejsca zderzenia: wychylenie lustra `eta` w środku oczka, przepływy `qu`, `qv` [m²/s]
// na ściankach między sąsiadami. Woda zmienia oczko tylko przez ściankę, więc objętości nie przybywa i nie ubywa, a wysokość z przepływem
// na przemian nie robi szachownicy. Kadłub spycha lustro (`wcisnij`), wyparta woda staje wałem dookoła CAŁEGO kadłuba i odjeżdża
// pierścieniem; puszczony lej zapada się od brzegów, w środku zbiega się w garb i oddaje następne pierścienie.
//
// PRĘDKOŚĆ FAL. Długa fala czuje dno: c = √(g · min(H, H_FAL)). Krótka jest wolniejsza (głęboka woda): ciśnienie to wychylenie minus
// to, co odsiewa filtr 1 / (1 + (kL)²) — z niego biorą się kolejne pierścienie i drgający środek; bez niego z leja wychodzi jeden
// garb. Filtr idzie po siatce co drugie oczko (cztery przejścia wykładnicze), więc kosztuje ułamek przebiegu pełnej.
//
// KOSZT. Fale liczą się 30 razy / s, praca rozłożona na dwa kroki fizyki (przepływy; lustro, filtr i piana), a przy obszarze
// ponad `DUZO` oczek 20 razy / s na trzy. Tylko w prostokącie czynnym: rośnie z falą i kurczy się za nią; poza nim wszystkie tablice są zerem —
// w spoczynku nie dzieje się nic. Kafle, w których fala nie sięga dna, idą krótszą pętlą (`_pasy`).
// AGENT: pętle wierszy są osobnymi funkcjami (dół pliku) — te same pętle wpisane w metodę V8 liczył trzy razy dłużej (za mało rejestrów).
//
// Głębokość 0 to ląd: ściana, od której fala się odbija. Niewypełniona głębokość też jest lądem — rdzeń wypełnia ją przed falą.

const CZESC = 1 / 60, DUZO = 60000;          // [s] odstęp części kroku fal; [oczka] obszar, od którego części są trzy, nie dwie
const BRZEG = 6, GABKA = 22;                 // [oczka] zerowy brzeg pola i pas, w którym fala gaśnie
const H_FAL = 150, DOLEK = 45, LEJ = 320;    // [m] od tej głębokości dno nie przyspiesza fal; zwykłe i najgłębsze zejście lustra
const ROZMYCIE = 48, ODSIEW = 0.93;          // [m] długość L filtru krótkich fal i √ jego udziału na głębokiej wodzie
const LEPKOSC = 0.085;                       // [s] gaszenie drobnej fali: ciśnienie wyprzedza ruch lustra o tyle
const WYSOKO = 52, WYZEJ = 72;               // [m] powyżej fala rozpływa się szybciej, a potem dużo szybciej (grzbiet się łamie)
const WAL = 62, PED_WALU = 0.45;             // [m] najwyższy wał z wypartej wody (reszta leci w powietrze: `zapas`) i jego pęd na zewnątrz
const OPAD = 2.6, RESZTA = 2000;             // [s] czas opadania wody z powietrza; [m³] tyle już się nie liczy
const WIR = 0.25 / 6000 ** 2;                // hamowanie prądu wirami rośnie z kwadratem: przy 40 m/s ćwierć na sekundę, zwykłej fali nie rusza
const NACISK = 25, LUZ = 1.5;                // [m] najwyższe ciśnienie pod wchodzącym kadłubem; tyle wody pod dnem wypycha samo ciśnienie
const SUCHO = 60;                            // [m] poniżej tylu metrów wody pilnujemy, ile oczko może oddać
const TARCIE_DNA = 0.24, PRAD = 60;          // [1/s] tarcie na płyciźnie; [m/s] najszybszy prąd od kadłuba (`pchnij`)
const RUCH = 50000;                          // [m³/s] mniej wypartej wody to kadłub, który już stoi: fale obok niego gasną
const CZOLO = 0.05, CISZA = 0.03;            // [m] wychylenie, które poszerza obszar czynny / pozwala go zwęzić (paczka ma krok 0,05 m)
const CO_PIANA = 8;                          // co który wiersz piany liczy się w jednym kroku
const KAFEL = 32, BIT = 5;
// Liczby zmiennoprzecinkowe do pętli wierszy i z powrotem idą przez tablicę `par`: podane wprost V8 pakuje przy każdym wywołaniu na stertę.
const P_SILA = 0, P_GAS = 1, P_WIR = 2, P_NAJ = 3, P_DZIEL = 4, P_LEP = 5, P_L4 = 6, BIEGUN = 7, KROK_T = 8, SKALA = 9, PCHA = 10, WYNIK = 11, SX = 12, DY = 13, Q2 = 14, DNO = 15, PREDKOSC = 16, BOK = 17, DU = 18, DV = 19, BIEL = 20;

export class PoleWody {
  constructor({ N = 512, oczko = 16, g = 9.80665 } = {}) {
    this.N = N; this.oczko = oczko; this.g = g;
    const n = N * N, M = N >> 1, K = N >> BIT;
    this.M = M; this.K = K;
    this.glebokosc = new Float32Array(n);
    this.eta = new Float32Array(n);
    this.piana = new Float32Array(n);
    this.qu = new Float32Array(n);           // przepływ przez ściankę (i, j) | (i + 1, j)
    this.qv = new Float32Array(n);           // … (i, j) | (i, j + 1)
    this.tlum = new Float32Array(n);         // mnożnik przepływu na krok: gąbka przy brzegu pola, tłumienie odbicia przy lądzie
    this.sito = new Float32Array(n);         // √ udziału filtru krótkich fal: 1 — głęboko, płycizna mniej
    this.cisn = new Float32Array(n);         // ciśnienie bez części długich fal [m słupa wody]
    this.cel = new Float32Array(n);          // lustro żądane przez kadłub w tym kroku (0 — nic)
    this.tempo = new Float32Array(n);        // [m/s] i jak szybko
    this.pod = new Float32Array(n);          // głębokość kadłuba nad oczkiem od ostatniego usypania wału (0 — nic)
    this.wal = new Float32Array(n);          // wagi wału (robocze)
    this.niskie = new Float32Array(M * M);   // długie fale (po filtrze), co drugie oczko
    this.niskie1 = new Float32Array(M * M);  // … i te z poprzedniego kroku (na przemian)
    this.wyparte = new Float32Array(M * M);  // wyparta woda, co drugie oczko; rozmyta staje się wagami wału
    this.robocze = new Float32Array(M * M);
    this.suma = new Float64Array(M);
    this.w0 = new Float64Array(N + 2); this.w1 = new Float64Array(N + 2);     // wiersze robocze
    this.x0 = new Float64Array(N + 2); this.x1 = new Float64Array(N + 2); this.h0 = new Float64Array(N + 2); this.h1 = new Float64Array(N + 2);
    // kafle 32 × 32: najpłytsze miejsce [m] (0 — ląd albo jeszcze nie policzony), 1 — w gąbce; kolejka do przeliczenia po zmianie głębokości
    this.dno = new Float32Array(K * K); this.wGabce = new Uint8Array(K * K); this.wKolejce = new Uint8Array(K * K); this.kolejka = new Int32Array(K * K); this.nKolejki = 0;
    this.pas = new Int32Array(3 * K);
    // brzeg pola: 1 w środku, 0 przy krawędzi
    this.okno = new Float32Array(N);
    for (let i = 0; i < N; i++) this.okno[i] = Math.min(1, Math.max(0, (Math.min(i, N - 1 - i) - BRZEG) / GABKA));
    // filtr 1 / (1 + L²k²) z dwóch przejść wykładniczych o biegunie a: L² = a / (1 − a)² [oczka rzadkiej siatki]
    const dl = ROZMYCIE / (2 * oczko), t = 1 + 1 / (2 * dl * dl);
    this.par = new Float64Array(21);
    this.par[BIEGUN] = t - Math.sqrt(t * t - 1); this.par[P_L4] = dl ** 4; this.par[P_LEP] = LEPKOSC / oczko;
    this.i0 = this.j0 = N; this.i1 = this.j1 = -1;   // obszar czynny, oba końce włącznie
    this.czynne = false;
    this.zapas = 0;                          // [m³] woda wyrzucona w powietrze, która jeszcze nie spadła
    this._kadlub = new Int32Array(4); this._rzut = new Int32Array(4); this._slad = new Int32Array(4); this._wyslane = new Int32Array(4);
    this._pusty(this._wyslane);
    this._zeruj();
  }

  _zeruj() {
    this._pusty(this._kadlub); this._pusty(this._rzut); this._pusty(this._slad);
    this._czas = 0; this._faza = 0; this._numer = 0; this._dt = 1 / 30; this._cisza = 0; this._odPaczki = 1; this._swieze = false;
    this._rMax = 0; this._dMax = 0; this._dolek = DOLEK; this._objetosc = 0; this._cien = false; this._rozmyte = false; this._miesci = 1;
    this.zapas = 0;
  }
  _pusty(p) { p[0] = p[1] = this.N; p[2] = p[3] = -1; }
  _dolacz(p, i0, j0, i1, j1) { if (i0 < p[0]) p[0] = i0; if (j0 < p[1]) p[1] = j0; if (i1 > p[2]) p[2] = i1; if (j1 > p[3]) p[3] = j1; }

  /** Nowe miejsce: lustro gładkie, głębokości puste (wszędzie ląd — rdzeń wypełnia je od nowa). */
  zakotwicz() {
    if (this.czynne) this._wyczysc(this.i0, this.j0, this.i1, this.j1);
    this.cel.fill(0); this.tempo.fill(0); this.pod.fill(0); this.wyparte.fill(0);
    this.glebokosc.fill(0); this.sito.fill(0); this.tlum.fill(0);
    this.dno.fill(0); this.wKolejce.fill(0); this.nKolejki = 0;
    this.czynne = false; this.i0 = this.j0 = this.N; this.i1 = this.j1 = -1;
    this._zeruj();
    this._pusty(this._wyslane);
  }

  /**
   * Okno pola idzie za okrętem: próbka (i, j) dostaje to, co miała (i + di, j + dj). Fale, piana, lej i głębokości zostają na swoim
   * miejscu w świecie; odsłonięty pas nie ma głębokości (ląd), dopóki nie wypełni go rdzeń. Przesunięcie parzyste (siatka filtru).
   * Następna paczka obejmuje cały obszar czynny — strona dostaje ją z nowym numerem zakotwiczenia, więc zaczyna od zera.
   */
  przesun(di, dj) {
    const { N, M, okno, tlum, eta, piana, qu, qv, cisn, glebokosc } = this, K = this.K, a = BRZEG, b = N - 1 - BRZEG;
    if ((di | dj) & 1) throw new Error('PoleWody.przesun: przesunięcie musi być parzyste');
    if (di === 0 && dj === 0) return;
    for (const t of [glebokosc, this.sito]) przesunTablice(t, N, di, dj, 0);
    for (const t of [eta, piana, qu, qv, cisn, this.cel, this.tempo, this.pod]) przesunTablice(t, N, di, dj, BRZEG);
    for (const t of [this.niskie, this.niskie1, this.wyparte]) przesunTablice(t, M, di / 2, dj / 2, BRZEG / 2);
    for (let j = 0; j < N; j++) for (let i = 0, k = N * j; i < N; i++, k++) {
      const w = okno[i] < okno[j] ? okno[i] : okno[j];
      tlum[k] = glebokosc[k] > 0 ? 1 - 0.075 * (1 - w) * (1 - w) : 0;
      if (w < 1) { eta[k] *= w; qu[k] *= w; qv[k] *= w; cisn[k] *= w; }   // fala na nowym brzegu bez progu
    }
    for (let q = 0; q < K; q++) for (let p = 0; p < K; p++) this._doKolejki(p, q);
    this.dno.fill(0);
    this._przesunProstokat(this._kadlub, di, dj, a, b); this._przesunProstokat(this._rzut, di, dj, a, b);
    this._przesunProstokat(this._slad, di / 2, dj / 2, a / 2, M - 1 - a / 2);
    if (this._slad[2] < 0) { this._rozmyte = false; if (this._rzut[2] < 0) this.zapas = this._objetosc = 0; }
    if (this._rzut[2] < 0) this._cien = false;
    this.i0 = Math.max(a, this.i0 - di); this.j0 = Math.max(a, this.j0 - dj); this.i1 = Math.min(b, this.i1 - di); this.j1 = Math.min(b, this.j1 - dj);
    if (!this.czynne || this.i1 < this.i0 + 7 || this.j1 < this.j0 + 7) {
      for (const t of [eta, piana, qu, qv, cisn, this.niskie, this.niskie1]) t.fill(0);
      this.czynne = false; this.i0 = this.j0 = N; this.i1 = this.j1 = -1; this._czas = 0; this._faza = 0;
    }
    this._pusty(this._wyslane); this._swieze = this.czynne; this._odPaczki = 1;
  }
  _przesunProstokat(p, di, dj, a, b) {
    if (p[2] < 0) return;
    p[0] = Math.max(a, p[0] - di); p[1] = Math.max(a, p[1] - dj); p[2] = Math.min(b, p[2] - di); p[3] = Math.min(b, p[3] - dj);
    if (p[2] < p[0] || p[3] < p[1]) this._pusty(p);
  }

  /** Głębokość wody w próbce [m]; 0 — ląd. Wolno zmieniać w biegu (grunt wypiętrzony albo wykopany). */
  ustawGlebokosc(k, d) {
    const { N, glebokosc } = this, stara = glebokosc[k];
    if (!(d > 0)) d = 0;
    glebokosc[k] = d;
    this.sito[k] = 1 - Math.exp(-d / 30);     // z tanh(kH) / kH fal o długości ~250 m; załamana prosta robiła na dnie widoczny szew
    if (this.eta[k] < -d) this.eta[k] = -d;
    if (this.cel[k] < -d) this.cel[k] = -d;   // kadłub wcisnął wodę w tym samym kroku
    if (d === stara || (d > H_FAL + LEJ && stara > H_FAL + LEJ)) return;
    const i = k % N, j = (k - i) / N, x = i & KAFEL - 1, y = j & KAFEL - 1, a = i >> BIT, b = j >> BIT;
    const w = Math.max(1 - this.okno[i], 1 - this.okno[j]);
    this.tlum[k] = d > 0 ? 1 - 0.075 * w * w : 0;
    this._doKolejki(a, b);
    if (x < 2) this._doKolejki(a - 1, b); else if (x > KAFEL - 3) this._doKolejki(a + 1, b);
    if (y < 2) this._doKolejki(a, b - 1); else if (y > KAFEL - 3) this._doKolejki(a, b + 1);
    if (d === 0) {                            // grunt wyszedł nad wodę
      this.eta[k] = this.piana[k] = this.qu[k] = this.qv[k] = this.cel[k] = this.pod[k] = 0;
      if (i > 0) this.qu[k - 1] = 0;
      if (j > 0) this.qv[k - N] = 0;
    }
  }
  _doKolejki(a, b) {
    const K = this.K, c = a + K * b;
    if (a < 0 || b < 0 || a >= K || b >= K || this.wKolejce[c] !== 0) return;
    this.wKolejce[c] = 1; this.dno[c] = 0; this.kolejka[this.nKolejki++] = c;
  }
  /** Kafel po zmianie głębokości: tłumienie przy lądzie i najpłytsze miejsce. */
  _kafel(c) {
    const { N, K, glebokosc: d, tlum, okno } = this, a = c % K, b = (c - a) / K;
    const i0 = Math.max(2, a * KAFEL), j0 = Math.max(2, b * KAFEL), i1 = Math.min(N - 3, a * KAFEL + KAFEL - 1), j1 = Math.min(N - 3, b * KAFEL + KAFEL - 1);
    let dno = Infinity, gabka = 0;
    for (let j = j0; j <= j1; j++) for (let i = i0, k = i0 + N * j; i <= i1; i++, k++) {
      const g = d[k];
      dno = Math.min(dno, g, d[k + 1], d[k + N], d[k - 1], d[k - N]);
      if (g <= 0) { tlum[k] = 0; continue; }
      const x = 1 - okno[i], y = 1 - okno[j], m = x > y ? x : y;
      let t = 1 - 0.075 * m * m;
      if (m > 0) gabka = 1;
      if (g < 30) t *= 1 - TARCIE_DNA / 30 * (30 / Math.max(3, g) - 1);
      if (d[k - 1] <= 0 || d[k + 1] <= 0 || d[k - N] <= 0 || d[k + N] <= 0) t *= 0.86;
      else if (d[k - 2] <= 0 || d[k + 2] <= 0 || d[k - 2 * N] <= 0 || d[k + 2 * N] <= 0) t *= 0.94;
      tlum[k] = t;
    }
    this.dno[c] = dno; this.wGabce[c] = gabka;
  }
  /** Odcinki kafli tego samego rodzaju w rzędzie b → `pas` (i0, i1, rodzaj: 0 — czuje dno, 1 — głęboko, 2 — głęboko w gąbce); zwraca ich liczbę. */
  _pasy(b) {
    const { pas, dno, wGabce, K, i0, i1 } = this, a1 = i1 >> BIT, prog = H_FAL + this._dolek;
    let n = 0;
    for (let a = i0 >> BIT; a <= a1; a++) {
      const p = dno[a + K * b] < prog ? 0 : 1 + wGabce[a + K * b];
      if (n > 0 && pas[3 * n - 1] === p) { pas[3 * n - 2] = Math.min(i1, a * KAFEL + KAFEL - 1); continue; }
      pas[3 * n] = Math.max(i0, a * KAFEL); pas[3 * n + 1] = Math.min(i1, a * KAFEL + KAFEL - 1); pas[3 * n + 2] = p; n++;
    }
    return n;
  }

  /** Obszar czynny obejmuje prostokąt (parzysty początek, nieparzysty koniec — siatka filtru). */
  _obudz(i0, j0, i1, j1) {
    const a = BRZEG, b = this.N - 1 - BRZEG;
    this.czynne = true;
    this.i0 = Math.min(this.i0, Math.max(a, i0 & ~1)); this.j0 = Math.min(this.j0, Math.max(a, j0 & ~1));
    this.i1 = Math.max(this.i1, Math.min(b, i1 | 1)); this.j1 = Math.max(this.j1, Math.min(b, j1 | 1));
  }

  /**
   * Kadłub spycha lustro w promieniu r [m] do `dno` [m względem lustra, ujemne; misa — przy brzegu płycej], nie szybciej niż
   * `predkosc` [m/s]. Wiele wywołań w kroku składa się w jeden kadłub; działa w najbliższym `krok`. Dopóki kadłub naciska, lej
   * się nie zapada.
   */
  wcisnij(u, v, r, dno, predkosc) {
    if (!(dno < 0) || !(predkosc > 0)) return;
    const { N, cel, tempo, glebokosc, okno, par } = this, x = u / this.oczko + N / 2, y = v / this.oczko + N / 2, q = Math.max(1.3, r / this.oczko), q2 = q * q;
    const j0 = Math.max(BRZEG, Math.ceil(y - q)), j1 = Math.min(N - 1 - BRZEG, Math.floor(y + q));
    let a0 = N, a1 = -1;
    par[SX] = x; par[Q2] = q2; par[PREDKOSC] = predkosc;
    for (let j = j0; j <= j1; j++) {
      const dy = (j - y) * (j - y), pol = Math.sqrt(q2 - dy > 0 ? q2 - dy : 0);
      const i0 = Math.max(BRZEG, Math.ceil(x - pol)), i1 = Math.min(N - 1 - BRZEG, Math.floor(x + pol));
      par[DY] = dy; par[DNO] = dno * okno[j];
      if (!wcisnijW(cel, tempo, glebokosc, okno, i0, i1, N * j, par)) continue;   // sam ląd
      if (i0 < a0) a0 = i0;
      if (i1 > a1) a1 = i1;
    }
    if (a1 < a0) return;
    this._dolacz(this._kadlub, a0, j0, a1, j1);
    if (r > this._rMax) this._rMax = r;
    if (-dno > this._dMax) this._dMax = -dno;
    if (-dno > this._dolek) this._dolek = Math.min(LEJ, -dno);
  }

  /** Kadłub ciągnie wodę: przyspieszenie (du, dv) [m/s²] w promieniu r przez dt sekund. Wzburzona zostaje biała (ślad za rufą). */
  pchnij(u, v, r, du, dv, dt) {
    const { N, par } = this, x = u / this.oczko + N / 2, y = v / this.oczko + N / 2, q = Math.max(1.3, r / this.oczko), q2 = q * q, a2 = du * du + dv * dv;
    const j0 = Math.max(BRZEG, Math.ceil(y - q)), j1 = Math.min(N - 2 - BRZEG, Math.floor(y + q));
    let a0 = N, a1 = -1;
    par[SX] = x; par[Q2] = 1 / q2; par[DU] = du * dt; par[DV] = dv * dt; par[BIEL] = 0.04 * dt * Math.sqrt(a2);
    for (let j = j0; j <= j1; j++) {
      const dy = (j - y) * (j - y), pol = Math.sqrt(q2 - dy > 0 ? q2 - dy : 0);
      const i0 = Math.max(BRZEG, Math.ceil(x - pol)), i1 = Math.min(N - 2 - BRZEG, Math.floor(x + pol));
      par[DY] = dy;
      if (!pchnijW(this.qu, this.qv, this.eta, this.glebokosc, this.piana, i0, i1, N * j, N, par)) continue;
      if (i0 < a0) a0 = i0;
      if (i1 > a1) a1 = i1;
    }
    if (a1 < a0) return;
    if (a0 - 6 < this.i0 || j0 - 6 < this.j0 || a1 + 7 > this.i1 || j1 + 7 > this.j1) this._obudz(a0 - 6, j0 - 6, a1 + 7, j1 + 7);
    if (a2 > 0.25) this._cisza = 0;
  }

  /** Dowolny krok czasu: fale zbierają czas i liczą się częściami co 1/60 s. */
  krok(dt) {
    this._odPaczki += dt;
    if (this.nKolejki > 0) for (let n = 0; n < 16 && this.nKolejki > 0; n++) { const c = this.kolejka[--this.nKolejki]; this.wKolejce[c] = 0; this._kafel(c); }
    if (this._kadlub[2] >= 0) this._zepchnij(dt);
    if (!this.czynne) return;
    this._czas += dt; this._cisza += dt;
    for (let n = 0; this._czas > CZESC - 1e-6; n++) {
      if (n >= 6) { this._czas = 0; break; }   // zacięty worker nie nadrabia fal
      this._czas -= CZESC;
      if (this._faza === 0) {
        this._dt = (this.i1 - this.i0 + 1) * (this.j1 - this.j0 + 1) > DUZO ? 1 / 20 : 1 / 30;
        this._przeplywy();
        this._faza = 1;
      } else if (this._faza === 1) {
        this._numer++;
        if (this._cien || this.zapas > 0) this._usypWal();
        this._lustro();
        if (this._dt > 0.04) this._faza = 2; else { this._dlugieFale(); this._piana(); this._faza = 0; }
        this._swieze = true;
        if (this._numer % 12 === 0) this._zwez();
        if (!this.czynne) return;
      } else { this._dlugieFale(); this._piana(); this._faza = 0; }
    }
  }

  /** Lustro pod kadłubem schodzi do `cel`; wyparta objętość czeka w `wyparte` na `_usypWal`. */
  _zepchnij(dt) {
    const p = this._kadlub, { N, M, par } = this, i0 = p[0], j0 = p[1], i1 = p[2], j1 = p[3];
    if (this._rozmyte) this._zapomnij();
    par[KROK_T] = dt; par[WYNIK] = 0;
    // Węzły szkieletu stoją rzadziej niż oczka: szpara między nimi to też kadłub. Bez tego wyparta woda stawała w szparach słupkami.
    for (let j = j0; j <= j1; j++) zaszyjW(this.cel, this.tempo, this.glebokosc, i0 + N * j, i1 - i0 + 1, 1);
    for (let i = i0; i <= i1; i++) zaszyjW(this.cel, this.tempo, this.glebokosc, i + N * j0, j1 - j0 + 1, N);
    this._obudz(i0 - 8, j0 - 8, i1 + 8, j1 + 8);
    for (let j = j0; j <= j1; j++) zepchnijW(this.eta, this.cisn, this.sito, this.cel, this.tempo, this.pod, this.piana, this.qu, this.qv, this.wyparte, i0, i1, N * j, M * (j >> 1), N, par);
    const ile = par[WYNIK] * this.oczko * this.oczko;
    this._objetosc += ile;
    if (ile > RUCH * dt) this._cisza = 0;
    this._dolacz(this._rzut, i0, j0, i1, j1);
    this._pusty(p);
    this._cien = true;
  }

  /** Średnia biegnąca o promieniu r w prostokącie rzadkiej siatki, wierszami i kolumnami (trzy razy ≈ dzwon). */
  _rozmyj(Z, i0, j0, i1, j1, r) {
    const { M, robocze: B, suma: S } = this, f = 1 / (2 * r + 1);
    for (let j = j0; j <= j1; j++) {
      const w = M * j;
      let s = 0;
      for (let i = i0; i < i0 + r && i <= i1; i++) s += Z[i + w];
      for (let i = i0; i <= i1; i++) {
        if (i + r <= i1) s += Z[i + r + w];
        if (i - r - 1 >= i0) s -= Z[i - r - 1 + w];
        B[i + w] = s * f;
      }
    }
    for (let i = i0; i <= i1; i++) { S[i] = 0; for (let j = j0; j < j0 + r && j <= j1; j++) S[i] += B[i + M * j]; }
    for (let j = j0; j <= j1; j++) {
      const w = M * j, dalej = j + r <= j1, bylo = j - r - 1 >= j0;
      for (let i = i0; i <= i1; i++) {
        let s = S[i];
        if (dalej) s += B[i + w + r * M];
        if (bylo) s -= B[i + w - (r + 1) * M];
        S[i] = s; Z[i + w] = s * f;
      }
    }
  }

  /**
   * Wyparta woda (i ta, która opada z powietrza) staje wałem poza kadłubem, tym bliżej, im bliżej ją wyparł, i od razu odjeżdża.
   * Wał ponad `WAL` się nie mieści: reszta leci w górę i opada później.
   */
  _usypWal() {
    const { N, M, oczko, glebokosc, pod, wal, wyparte: W, par } = this, z = this._rzut, s = this._slad, pole = oczko * oczko;
    const swieze = this._objetosc, h0 = BRZEG >> 1;
    if (swieze > 0) {
      const r = Math.round(Math.min(5, Math.max(1, (0.22 * this._rMax + 0.3 * this._dMax) / (2 * oczko)))), zas = 3 * r + 1;
      s[0] = Math.max(h0, (z[0] >> 1) - zas); s[1] = Math.max(h0, (z[1] >> 1) - zas);
      s[2] = Math.min(M - 1 - h0, (z[2] >> 1) + zas); s[3] = Math.min(M - 1 - h0, (z[3] >> 1) + zas);
      for (let n = 0; n < 3; n++) this._rozmyj(W, s[0], s[1], s[2], s[3], r);
      this._rozmyte = true; this._zasieg = 2 * r + 1; this._rMax = this._dMax = 0;
    }
    const razem = swieze + this.zapas;
    if (razem > 0 && s[2] >= 0) {
      const a0 = s[0], b0 = s[1], a1 = s[2], b1 = s[3], i0 = 2 * a0, i1 = 2 * a1 + 1, j0 = 2 * b0, j1 = 2 * b1 + 1;
      par[WYNIK] = 0;
      for (let j = j0; j <= j1; j++) {
        const b = j >> 1, c = Math.max(b0, Math.min(b1, j & 1 ? b + 1 : b - 1));
        wagiWalu(wal, W, pod, glebokosc, a0, a1, N * j, M * b, M * c, par);
      }
      const suma = par[WYNIK];
      par[WYNIK] = 0;
      // Pod kadłubem nie ma miejsca na wał; po jego odejściu woda opada wszędzie.
      if (suma > 1e-9) {
        const chce = swieze + this.zapas * (this._dt / OPAD);
        par[SKALA] = chce / (suma * pole);
        par[PCHA] = PED_WALU * Math.sqrt(this.g * H_FAL) * this._zasieg * this._miesci * swieze / (suma * pole);
        for (let j = j0; j <= j1; j++) walW(wal, this.eta, glebokosc, this.qu, this.qv, this.piana, i0, i1, N * j, N, par, j > j0);
        this._miesci = par[WYNIK] * pole / chce;     // pęd dostaje tylko ta część, która stanęła na wodzie (z poprzedniego kroku)
      }
      // Zalany albo zasypany do reszty staw: nie ma gdzie spaść, więc nie czeka bez końca.
      const zostaje = suma > 1e-9 || swieze > 0 ? razem - par[WYNIK] * pole : 0;
      this.zapas = zostaje > RESZTA ? zostaje : 0;
      this._objetosc = 0;
      this._obudz(i0, j0, i1, j1);
      if (this.zapas === 0 && this._rozmyte) this._zapomnij();
    }
  }
  _zapomnij() {
    const { M, wyparte, _slad: s } = this;
    for (let b = s[1]; b <= s[3]; b++) wyparte.fill(0, s[0] + M * b, s[2] + 1 + M * b);
    this._rozmyte = false; this._pusty(s);
  }

  /** Pierwsza część kroku: spadek ciśnienia rozpędza przepływy między oczkami. */
  _przeplywy() {
    const { N, eta, glebokosc, qu, qv, tlum, sito, cisn, pas, par, i0, j0, i1, j1 } = this, wiry = this._cisza < 15;
    par[P_SILA] = this.g * this._dt / this.oczko; par[P_NAJ] = this.oczko / (4 * this._dt); par[P_WIR] = this._dt * WIR; par[P_GAS] = this._gas();
    let A = this.w0, B = this.w1, X = this.x0, Y = this.x1, H = this.h0, G = this.h1, n = 0, rzad = -1, gotowy = -1;
    this._dlugie(j0, A);
    for (let j = j0; j <= j1; j++) {
      if (j >> BIT !== rzad) { rzad = j >> BIT; n = this._pasy(rzad); }
      this._dlugie(j < j1 ? j + 1 : j, B);
      let plytko = false;
      for (let p = 0; p < n; p++) if (pas[3 * p + 2] === 0) plytko = true;
      if (plytko) {                          // ciśnienie i słup wody tego wiersza (zwykle już policzone) i następnego
        if (gotowy !== j) slupW(X, H, cisn, sito, A, eta, glebokosc, i0, i1 + 1, N * j);
        slupW(Y, G, cisn, sito, B, eta, glebokosc, i0, i1 + 1, N * j + N);
      }
      for (let p = 0; p < n; p++) {
        const r = pas[3 * p + 2], a = pas[3 * p], b = pas[3 * p + 1];
        if (r === 1) { if (wiry) plywW(qu, qv, cisn, A, B, a, b, N * j, N, par); else plywCichoW(qu, qv, cisn, A, B, a, b, N * j, N, par); }
        else if (r === 2) plywGabkiW(qu, qv, tlum, cisn, A, B, a, b, N * j, N, par);
        else {
          plywPlytkoW(qu, glebokosc, tlum, X, X, H, H, a, b, N * j, 1, 1, par);
          plywPlytkoW(qv, glebokosc, tlum, X, Y, H, G, a, b, N * j, N, 0, par);
        }
      }
      qu[i1 + N * j] = 0;                    // krawędź obszaru czynnego jest zamknięta
      let x = A; A = B; B = x;
      if (plytko) { x = X; X = Y; Y = x; x = H; H = G; G = x; gotowy = j + 1; }
    }
    qv.fill(0, i0 + N * j1, i1 + 1 + N * j1);
  }
  /** Długie fale w wierszu j pełnej siatki. */
  _dlugie(j, A) {
    const b = j >> 1, c = Math.max(this.j0 >> 1, Math.min(this.j1 >> 1, j & 1 ? b + 1 : b - 1));
    dlugieW(A, this.niskie, this.i0 >> 1, this.i1 >> 1, this.M * b, this.M * c);
  }

  /**
   * Gaśnięcie na krok fal, to samo dla lustra i przepływów (sam prąd wirowy nie zmienia lustra i krążyłby bez końca). Równo wszędzie,
   * więc suma wychyleń, która jest zerem, zostaje zerem. Dawno po zderzeniu szybciej.
   */
  _gas() { return 1 - this._dt * (0.008 + 0.11 * Math.min(1, Math.max(0, (this._cisza - 22) / 30))); }

  /** Druga część: przepływy zmieniają lustro i ciśnienie; gąbka i obszar czynny. */
  _lustro() {
    const { N, eta, cisn, sito, qu, qv, pas, par, i0, j0, i1, j1 } = this, dt = this._dt;
    par[P_GAS] = this._gas(); par[P_DZIEL] = dt / this.oczko;
    this.zapas *= par[P_GAS];
    this._dolek = Math.max(DOLEK, this._dolek * (1 - 0.35 * dt));   // lej się zamyka
    let n = 0, rzad = -1;
    for (let j = j0; j <= j1; j++) {
      if (j >> BIT !== rzad) { rzad = j >> BIT; n = this._pasy(rzad); }
      for (let p = 0; p < n; p++) {
        const a = pas[3 * p] + N * j, b = pas[3 * p + 1] + N * j;
        if (pas[3 * p + 2] > 0) lustroW(eta, cisn, qu, qv, a, b, N, par);
        else lustroPlytkoW(eta, cisn, sito, this.glebokosc, qu, qv, a, b, N, par);
      }
    }
    this._gabka();
    this._rozszerz();
  }

  /** Trzecia (przy małym obszarze razem z drugą): filtr krótkich fal. */
  _dlugieFale() {
    const { N, M, eta, sito, i0, j0, i1, j1 } = this;
    // Filtr osobno po osiach robi z pierścienia romb. Dokładnie: (1 − L²∂²u)(1 − L²∂²v) F = źródło + L⁴ ∂²u ∂²v F; prawą stronę bierzemy
    // z F poprzedniego kroku i fala wychodzi okrągła. AGENT: ∂²u ∂²v składa się z różnic w narożnikach WEWNĄTRZ prostokąta (`rogiW`) —
    // z zerem za krawędzią rogi obszaru rozbiegały się do nieskończoności.
    const stare = this.niskie, Z = this.niskie1, a0 = i0 >> 1, a1 = i1 >> 1, b1 = j1 >> 1;
    this.niskie = Z; this.niskie1 = stare;
    let R = this.w0, G = this.w1;
    R.fill(0, a0, a1 + 2);
    for (let b = j0 >> 1; b <= b1; b++) {
      if (b < b1) rogiW(G, stare, a0, a1, M * b, M); else G.fill(0, a0, a1 + 2);
      zrodloW(Z, G, R, eta, sito, a0, a1, M * b, 2 * N * b, N, this.par);
      const x = R; R = G; G = x;
    }
    if (this._cien) this._podKadlubem(Z);
    this._sitoFal(Z);
  }

  /**
   * Filtr widzi pod kadłubem ciśnienie (wodę nad jego dnem), nie wgłębienie lustra. Z wgłębieniem ciśnienie przy burcie spadało i woda
   * piętrzyła się wzdłuż stojącego okrętu. To ostatnie użycie śladu kadłuba w kroku: `pod` jest dalej pusty.
   */
  _podKadlubem(Z) {
    const { N, M, pod, sito, _rzut: z } = this;
    for (let j = z[1]; j <= z[3]; j++) {
      const w = N * j, wm = M * (j >> 1);
      for (let i = z[0]; i <= z[2]; i++) { const c = pod[i + w]; if (c !== 0) { Z[(i >> 1) + wm] -= 0.25 * ODSIEW * sito[i + w] * c; pod[i + w] = 0; } }
    }
    this._cien = false; this._pusty(z);
  }

  /** Piana: na krok fal co `CO_PIANA` wiersz, z odpowiednio dłuższym czasem. */
  _piana() {
    const { N, par, i0, j0, i1, j1 } = this;
    par[KROK_T] = CO_PIANA * this._dt;
    for (let j = j0 + this._numer % CO_PIANA; j <= j1; j += CO_PIANA) pianaW(this.piana, this.eta, this.qu, this.qv, this.glebokosc, i0, i1, N * j, N, this.oczko, par);
  }

  /** Lustro w pasie przy brzegu pola: fala wychodzi i nie wraca. */
  _gabka() {
    const { N, eta, okno, par, i0, j0, i1, j1 } = this, a = BRZEG + GABKA, b = N - 1 - a;
    if (i0 >= a && j0 >= a && i1 <= b && j1 <= b) return;
    for (let j = j0; j <= j1; j++) {
      par[BOK] = 1 - okno[j];
      if (j < a || j > b) gabkaW(eta, okno, i0, i1, N * j, par);
      else { gabkaW(eta, okno, i0, Math.min(i1, a - 1), N * j, par); gabkaW(eta, okno, Math.max(i0, b + 1), i1, N * j, par); }
    }
  }

  /** Filtr 1 / (1 + (kL)²) wzdłuż obu osi: wykładniczo w przód i w tył. */
  _sitoFal(Z) {
    const { M, par } = this, a = par[BIEGUN], b = 1 - a, k0 = 1 / (1 + a), i0 = this.i0 >> 1, i1 = this.i1 >> 1, j0 = this.j0 >> 1, j1 = this.j1 >> 1;
    for (let j = j0; j <= j1; j++) filtrW(Z, i0 + M * j, i1 + M * j, par);
    for (let k = i0 + M * j0; k <= i1 + M * j0; k++) Z[k] *= b;
    for (let j = j0 + 1; j <= j1; j++) filtrK(Z, i0 + M * j, i1 + M * j, -M, par);
    for (let k = i0 + M * j1; k <= i1 + M * j1; k++) Z[k] *= k0;
    for (let j = j1 - 1; j >= j0; j--) filtrK(Z, i0 + M * j, i1 + M * j, M, par);
  }

  /** Fala o trzy oczka od krawędzi prostokąta poszerza go. */
  _rozszerz() {
    const { N, eta, i0, j0, i1, j1 } = this, w = i1 - i0 + 1, h = j1 - j0 + 1;
    const a = ruch(eta, i0 + N * (j0 + 3), 1, w), b = ruch(eta, i0 + N * (j1 - 3), 1, w);
    const c = ruch(eta, i0 + 3 + N * j0, N, h), d = ruch(eta, i1 - 3 + N * j0, N, h);
    if (a || b || c || d) this._obudz(c ? i0 - 8 : i0, a ? j0 - 8 : j0, d ? i1 + 8 : i1, b ? j1 + 8 : j1);
  }

  _cichy(k, krok, n) { return cichy(this.eta, this.qu, this.qv, this.piana, k, krok, n); }
  /** Wygasłe wiersze i kolumny odpadają z obszaru (z zapasem 8 oczek); pusty obszar kończy pracę pola. */
  _zwez() {
    if (this.zapas > 0) return;
    const N = this.N;
    let { i0, j0, i1, j1 } = this;
    while (j0 <= j1 && this._cichy(i0 + N * j0, 1, i1 - i0 + 1)) j0++;
    if (j0 > j1) {
      this._wyczysc(this.i0, this.j0, this.i1, this.j1);
      this.czynne = false; this.i0 = this.j0 = N; this.i1 = this.j1 = -1;
      this._czas = 0; this._faza = 0;
      if (this._cien) this._podKadlubem(this.niskie);
      this.niskie.fill(0);
      return;
    }
    while (this._cichy(i0 + N * j1, 1, i1 - i0 + 1)) j1--;
    while (this._cichy(i0 + N * j0, N, j1 - j0 + 1)) i0++;
    while (this._cichy(i1 + N * j0, N, j1 - j0 + 1)) i1--;
    i0 = Math.max(this.i0, i0 - 8 & ~1); j0 = Math.max(this.j0, j0 - 8 & ~1); i1 = Math.min(this.i1, i1 + 8 | 1); j1 = Math.min(this.j1, j1 + 8 | 1);
    if (j0 > this.j0) this._wyczysc(this.i0, this.j0, this.i1, j0 - 1);
    if (j1 < this.j1) this._wyczysc(this.i0, j1 + 1, this.i1, this.j1);
    if (i0 > this.i0) this._wyczysc(this.i0, j0, i0 - 1, j1);
    if (i1 < this.i1) this._wyczysc(i1 + 1, j0, this.i1, j1);
    this.i0 = i0; this.j0 = j0; this.i1 = i1; this.j1 = j1;
  }
  _wyczysc(i0, j0, i1, j1) {
    const { N, M, eta, cisn, piana, qu, qv, niskie, niskie1 } = this;
    for (let j = j0 >> 1; j <= j1 >> 1; j++) { const a = (i0 >> 1) + M * j, b = (i1 >> 1) + 1 + M * j; niskie.fill(0, a, b); niskie1.fill(0, a, b); }
    for (let j = j0; j <= j1; j++) { const a = i0 + N * j, b = i1 + 1 + N * j; eta.fill(0, a, b); cisn.fill(0, a, b); piana.fill(0, a, b); qu.fill(0, a, b); qv.fill(0, a, b); }
  }

  /** Wychylenie lustra [m] w (u, v), dwuliniowo; poza polem 0. */
  poziom(u, v) {
    if (!this.czynne) return 0;
    const N = this.N, x = u / this.oczko + N / 2, y = v / this.oczko + N / 2, i = Math.floor(x), j = Math.floor(y);
    if (!(i >= 0 && j >= 0 && i < N - 1 && j < N - 1)) return 0;
    const a = x - i, b = y - j, k = i + N * j, e = this.eta;
    return (e[k] * (1 - a) + e[k + 1] * a) * (1 - b) + (e[k + N] * (1 - a) + e[k + N + 1] * a) * b;
  }

  /**
   * Prostokąt dla strony (układ pakietu z kontraktu) albo null, gdy od poprzedniego nic się nie zmieniło; najwyżej 30 razy / s.
   * Obejmuje też miejsca, które od ostatniej paczki wygasły, więc na stronie nic nie zostaje.
   */
  pakuj() {
    if (!this._swieze || this._odPaczki < 1 / 30 - 1e-4) return null;
    const { N, eta, piana, czynne, _wyslane: s } = this;
    const i0 = Math.min(s[0], this.i0), j0 = Math.min(s[1], this.j0), i1 = Math.max(s[2], this.i1), j1 = Math.max(s[3], this.j1);
    this._swieze = false; this._odPaczki = 0;
    if (i1 < i0) return null;
    const w = i1 - i0 + 1, h = j1 - j0 + 1, E = new Int16Array(w * h), B = new Uint8Array(w * h);
    if (czynne) for (let j = this.j0; j <= this.j1; j++) paczkaW(E, B, eta, piana, this.i0 + N * j, this.i1 + N * j, this.i0 - i0 + w * (j - j0));
    this._pusty(s);
    if (czynne) { s[0] = this.i0; s[1] = this.j0; s[2] = this.i1; s[3] = this.j1; }
    return { i0, j0, w, h, eta: E, piana: B };
  }
}

/** T(i, j) = T(i + di, j + dj) w miejscu; spoza tablicy i w pasie `brzeg` przy krawędzi zero. */
function przesunTablice(T, n, di, dj, brzeg) {
  const a = Math.max(brzeg, -di), b = Math.min(n - brzeg, n - di), dol = dj >= 0;
  for (let r = 0; r < n; r++) {
    const j = dol ? r : n - 1 - r, w = n * j, z = j + dj;
    if (j < brzeg || j >= n - brzeg || z < 0 || z >= n || b <= a) { T.fill(0, w, w + n); continue; }
    T.copyWithin(w + a, n * z + a + di, n * z + b + di);
    T.fill(0, w, w + a); T.fill(0, w + b, w + n);
  }
}

// ── pętle wierszy ──────────────────────────────────────────────────────────────────────────────────────────────────────────

function wcisnijW(cel, tempo, d, okno, i0, i1, w, par) {
  const x = par[SX], dy = par[DY], q2 = par[Q2], dno = par[DNO], predkosc = par[PREDKOSC];
  let mokro = false;
  for (let i = i0; i <= i1; i++) {
    const k = i + w, g = d[k];
    if (g <= 0) continue;
    let c = dno * (1 - ((i - x) * (i - x) + dy) / q2) * okno[i];
    if (c < -g) c = -g;
    if (c < cel[k]) cel[k] = c;
    if (predkosc > tempo[k]) tempo[k] = predkosc;
    mokro = true;
  }
  return mokro;
}

/** Przerwy do dwóch oczek między wciśniętymi (wiersz albo kolumna, co `krok`) dostają kadłub sąsiadów. */
function zaszyjW(cel, tempo, d, k, n, krok) {
  let przerwa = 9;                            // oczka od ostatniego wciśniętego
  for (let i = 0; i < n; i++, k += krok) {
    if (cel[k] === 0) { przerwa++; continue; }
    if (przerwa === 1 || przerwa === 2) for (let q = k - krok, m = przerwa; m > 0; m--, q -= krok) {
      const p = k - (przerwa + 1) * krok, c = 0.5 * (cel[k] + cel[p]);
      if (d[q] > 0) { cel[q] = c < -d[q] ? -d[q] : c; tempo[q] = tempo[k] > tempo[p] ? tempo[k] : tempo[p]; }
    }
    przerwa = 0;
  }
}

function pchnijW(qu, qv, eta, d, piana, i0, i1, w, N, par) {
  const x = par[SX], dy = par[DY], r = par[Q2], du = par[DU], dv = par[DV], biel = par[BIEL];
  let mokro = false;
  for (let i = i0; i <= i1; i++) {
    const k = i + w, g = d[k];
    if (g <= 0) continue;
    const waga = 1 - ((i - x) * (i - x) + dy) * r, p = piana[k];
    let h = g + eta[k];
    h = h > H_FAL ? H_FAL : h > 0 ? h : 0;
    const s = waga * h, naj = PRAD * h;
    if (d[k + 1] > 0) { const q = qu[k] + du * s; qu[k] = q > naj ? naj : q < -naj ? -naj : q; }
    if (d[k + N] > 0) { const q = qv[k] + dv * s; qv[k] = q > naj ? naj : q < -naj ? -naj : q; }
    if (p < 0.8) { const b = waga * biel; piana[k] = p + (0.8 - p) * (b < 0.5 ? b : 0.5); }
    mokro = true;
  }
  return mokro;
}

function zepchnijW(eta, cisn, sito, cel, tempo, pod, piana, qu, qv, wyparte, i0, i1, w, wm, N, par) {
  const dt = par[KROK_T];
  let suma = 0;
  for (let i = i0; i <= i1; i++) {
    const k = i + w, c = cel[k];
    if (c === 0) continue;
    const e = eta[k], t = Math.min(e, Math.max(c + Math.min(LUZ, -0.15 * c), e - tempo[k] * dt)), s = ODSIEW * sito[k];
    cel[k] = 0; tempo[k] = 0;
    if (e < c) continue;                     // kadłub wisi nad wodą, która już opadła: zwykłe lustro
    // Kadłub zastępuje wodę, którą wyparł: pod nim ciśnienie jak pod gładkim lustrem, liczone od jego dna, a ścianą woda nie wpływa.
    // Bez tego wciąż wlewałaby się pod stojący kadłub, a wał dookoła rósł bez końca.
    pod[k] = c;
    cisn[k] = (1 - s * s) * Math.min(NACISK, 4 * (t - c));
    if (qu[k] < 0) qu[k] = 0; else qu[k] *= 0.9;
    if (qv[k] < 0) qv[k] = 0; else qv[k] *= 0.9;
    if (qu[k - 1] > 0) qu[k - 1] = 0; else qu[k - 1] *= 0.9;
    if (qv[k - N] > 0) qv[k - N] = 0; else qv[k - N] *= 0.9;
    eta[k] = t; suma += e - t;
    wyparte[(i >> 1) + wm] += e - t;
    if (piana[k] < 0.9) piana[k] += (0.9 - piana[k]) * Math.min(1, (e - t) * 0.12);
  }
  par[WYNIK] += suma;
}

/** Wagi wału z rozmytej wypartej wody (dwuliniowo z rzadkiej siatki); pod kadłubem i na lądzie zero. */
function wagiWalu(wal, W, pod, d, a0, a1, w, wb, wc, par) {
  let suma = 0;
  for (let a = a0; a <= a1; a++) {
    const p = a > a0 ? a - 1 : a, n = a < a1 ? a + 1 : a, s = 0.75 * (0.75 * W[a + wb] + 0.25 * W[a + wc]);
    let k = 2 * a + w, x = 0;
    if (pod[k] === 0 && d[k] > 0) { x = s + 0.25 * (0.75 * W[p + wb] + 0.25 * W[p + wc]); suma += x; }
    wal[k++] = x; x = 0;
    if (pod[k] === 0 && d[k] > 0) { x = s + 0.25 * (0.75 * W[n + wb] + 0.25 * W[n + wc]); suma += x; }
    wal[k] = x;
  }
  par[WYNIK] += suma;
}
/** Dokłada wodę według wag; różnica wag sąsiadów daje pęd na zewnątrz. */
function walW(wal, eta, d, qu, qv, piana, i0, i1, w, N, par, dol) {
  const skala = par[SKALA], pcha = par[PCHA];
  let dane = 0, lewo = 0;
  for (let i = i0; i <= i1; i++) {
    const k = i + w, waga = wal[k];
    if (waga <= 0) { lewo = 0; continue; }
    const e = eta[k], g = d[k], luz = ((g < 40 ? WAL * g / 40 : WAL) - e) * 0.05;
    const ile = waga * skala * (luz < 0 ? 0 : luz < 1 ? luz : 1);
    eta[k] = e + ile; dane += ile;
    if (lewo > 0) qu[k - 1] += (lewo - waga) * pcha;
    if (dol) { const y = wal[k - N]; if (y > 0) qv[k - N] += (y - waga) * pcha; }
    if (ile > 0.25 && piana[k] < 0.8) piana[k] += (0.8 - piana[k]) * Math.min(1, (ile - 0.25) * 0.08);
    lewo = waga;
  }
  par[WYNIK] += dane;
}

/** Długie fale jednego wiersza pełnej siatki × `ODSIEW`, dwuliniowo z rzadkiej. */
function dlugieW(A, Z, a0, a1, wb, wc) {
  const u = ODSIEW * 0.75, v = ODSIEW * 0.25;
  let x = u * Z[a0 + wb] + v * Z[a0 + wc], p = x;
  for (let a = a0; a <= a1; a++) {
    const n = a < a1 ? u * Z[a + 1 + wb] + v * Z[a + 1 + wc] : x;
    A[2 * a] = 0.75 * x + 0.25 * p; A[2 * a + 1] = 0.75 * x + 0.25 * n;
    p = x; x = n;
  }
}

/** Przepływy wiersza na głębokiej wodzie; ciśnienie = `cisn` + długie fale (A — ten wiersz, B — następny). */
function plywW(qu, qv, P, A, B, i0, i1, w, N, par) {
  const f = par[P_SILA] * H_FAL, g = par[P_GAS], c = par[P_WIR];
  let p = P[i0 + w] + A[i0];
  for (let i = i0; i <= i1; i++) {
    const k = i + w, n = P[k + 1] + A[i + 1];
    const x = qu[k] + f * (p - n), y = qv[k] + f * (p - P[k + N] - B[i]);
    const t = g - c * (x * x + y * y);
    qu[k] = x * t;
    qv[k] = y * t;
    p = n;
  }
}
/** … bez wirów: dawno po zderzeniu prądy są słabe. */
function plywCichoW(qu, qv, P, A, B, i0, i1, w, N, par) {
  const f = par[P_SILA] * H_FAL, g = par[P_GAS];
  let p = P[i0 + w] + A[i0];
  for (let i = i0; i <= i1; i++) {
    const k = i + w, n = P[k + 1] + A[i + 1];
    qu[k] = (qu[k] + f * (p - n)) * g;
    qv[k] = (qv[k] + f * (p - P[k + N] - B[i])) * g;
    p = n;
  }
}
/** … w gąbce przy brzegu pola. */
function plywGabkiW(qu, qv, tlum, P, A, B, i0, i1, w, N, par) {
  const f = par[P_SILA] * H_FAL, g = par[P_GAS];
  let p = P[i0 + w] + A[i0];
  for (let i = i0; i <= i1; i++) {
    const k = i + w, n = P[k + 1] + A[i + 1], t = tlum[k] * g;
    qu[k] = (qu[k] + f * (p - n)) * t;
    qv[k] = (qv[k] + f * (p - P[k + N] - B[i])) * t;
    p = n;
  }
}
/** Wiersz nad dnem: całe ciśnienie (na płyciźnie długie fale mają mniejszy udział) i słup wody w oczku. */
function slupW(X, H, P, sito, A, eta, d, i0, i1, w) {
  for (let i = i0; i <= i1; i++) { const k = i + w; X[i] = P[k] + sito[k] * A[i]; H[i] = d[k] + eta[k]; }
}
/**
 * Przepływy wiersza nad dnem w jedną stronę (`o` — odstęp sąsiada w polu, `s` — w wierszu; X, H — ciśnienie i słup oczka, Y, G — sąsiada).
 * W ściance stoi tyle wody, ile nad wyższym z dwóch den. Oczko prawie suche nie oddaje więcej, niż ma (prąd do V), więc woda nie
 * schodzi pod dno. Ląd to ściana.
 */
function plywPlytkoW(q, d, tlum, X, Y, H, G, i0, i1, w, o, s, par) {
  const f = par[P_SILA], naj = par[P_NAJ], gas = par[P_GAS], c = par[P_WIR];
  for (let i = i0; i <= i1; i++) {
    const k = i + w, g = d[k], n = d[k + o];
    if (g <= 0 || n <= 0) continue;
    const a = H[i], b = G[i + s];
    let h = 0.5 * (a + b - Math.abs(g - n));
    if (h > H_FAL) h = H_FAL; else if (h < 1) h = 1;
    let x = q[k] + f * h * (X[i] - Y[i + s]);
    if (a < SUCHO || b < SUCHO) {
      const m = (x > 0 ? a : b) * naj;
      if (m <= 0) x = 0; else if (x > m) x = m; else if (x < -m) x = -m;
    }
    q[k] = x * tlum[k] * (gas - c * x * x);
  }
}

/** Dodatkowe ciśnienie wysokiego grzbietu. Większa stromość rozbiegłaby się przy kroku 1/20 s. */
function grzbiet(e) { return e > WYZEJ ? 2 * (e - WYSOKO) + 6 * (e - WYZEJ) : 2 * (e - WYSOKO); }

/** Lustro z bilansu przepływów i ciśnienie: bez krótkich fal, wyprzedzone o ich ruch, sztywniejsze na wysokim grzbiecie. */
function lustroW(eta, P, qu, qv, k0, k1, N, par) {
  const f = par[P_DZIEL], gas = par[P_GAS], l = par[P_LEP];
  let x = qu[k0 - 1];
  for (let k = k0; k <= k1; k++) {
    const q = qu[k], b = q - x + qv[k] - qv[k - N], e = (eta[k] - f * b) * gas;
    eta[k] = e; x = q;
    P[k] = e > WYSOKO ? (1 - ODSIEW * ODSIEW) * e - 4 * l * b + grzbiet(e) : (1 - ODSIEW * ODSIEW) * e - l * b;
  }
}
/** … nad dnem: fala wyższa od połowy głębokości łamie się na płyciźnie, zamiast stać ścianą na plaży. */
function lustroPlytkoW(eta, P, sito, d, qu, qv, k0, k1, N, par) {
  const f = par[P_DZIEL], gas = par[P_GAS], l = par[P_LEP];
  let x = qu[k0 - 1];
  for (let k = k0; k <= k1; k++) {
    const q = qu[k], b = q - x + qv[k] - qv[k - N], e = (eta[k] - f * b) * gas, s = ODSIEW * sito[k], g = 3 + 0.5 * d[k], m = g < WYSOKO ? g : WYSOKO;
    eta[k] = e; x = q;
    P[k] = e > m ? e - s * s * e - 4 * l * b + grzbiet(e - m + WYSOKO) : e - s * s * e - l * b;
  }
}
function gabkaW(eta, okno, i0, i1, w, par) {
  const y = par[BOK];
  for (let i = i0; i <= i1; i++) { const x = 1 - okno[i], m = x > y ? x : y; eta[i + w] *= 1 - 0.075 * m * m - (m > 0.95 ? 0.4 : 0); }
}
/** Różnica mieszana w narożnikach nad wierszem rzadkiej siatki: G[a + 1] — między a i a + 1; na krawędziach zero. */
function rogiW(G, F, a0, a1, w, M) {
  G[a0] = 0; G[a1 + 1] = 0;
  let x = F[a0 + w] - F[a0 + w + M];
  for (let a = a0 + 1; a <= a1; a++) { const y = F[a + w] - F[a + w + M]; G[a] = x - y; x = y; }
}
/** Źródło filtru: średnia z czterech oczek i poprawka z narożników (G — nad wierszem, R — pod nim). */
function zrodloW(Z, G, R, eta, sito, a0, a1, wm, w, N, par) {
  const l4 = par[P_L4];
  let x = G[a0] - R[a0];
  for (let a = a0; a <= a1; a++) {
    const k = 2 * a + w, m = k + N, y = G[a + 1] - R[a + 1];
    Z[a + wm] = 0.25 * ODSIEW * (sito[k] * eta[k] + sito[k + 1] * eta[k + 1] + sito[m] * eta[m] + sito[m + 1] * eta[m + 1]) + l4 * (y - x);
    x = y;
  }
}
function filtrW(Z, k0, k1, par) {
  const a = par[BIEGUN], b = 1 - a;
  let y = 0;
  for (let k = k0; k <= k1; k++) { y = b * Z[k] + a * y; Z[k] = y; }
  y /= 1 + a; Z[k1] = y;
  for (let k = k1 - 1; k >= k0; k--) { y = b * Z[k] + a * y; Z[k] = y; }
}
function filtrK(Z, k0, k1, M, par) {
  const a = par[BIEGUN], b = 1 - a;
  for (let k = k0; k <= k1; k++) Z[k] = b * Z[k] + a * Z[k + M];
}

/** Piana, co `CO_PIANA` wiersz na krok: płynie z wodą, rodzi się na stromym i opadającym grzbiecie i w zalewanym leju. */
function pianaW(B, eta, qu, qv, d, i0, i1, w, N, oczko, par) {
  const dt = par[KROK_T], K = 0.5 * dt / oczko, KG = K / H_FAL, X = 0.25 / (oczko * oczko), gas = Math.exp(-dt / 9), R = 1 / oczko;
  let c = B[i0 - 1 + w], p = B[i0 + w], x = qu[i0 - 1 + w], f = eta[i0 - 1 + w], e = eta[i0 + w];
  for (let i = i0; i <= i1; i++) {
    const k = i + w, n = B[k + 1], y = qu[k], l = eta[k + 1], g = d[k];
    if (g > 0) {
      const u = qv[k - N], v = qv[k], h = g > H_FAL ? KG : g > 30 ? K / g : K / 30, a = (x + y) * h, b = (u + v) * h;
      let z = p;
      z -= a > 0 ? a * (p - c) : a * (n - p);
      z -= b > 0 ? b * (p - B[k - N]) : b * (B[k + N] - p);
      const ex = l - f, ey = eta[k + N] - eta[k - N], stok = (ex * ex + ey * ey) * X, wznos = (x - y + u - v) * R;
      let s = 0;
      if (stok > 0.05) s = (stok - 0.05) * 4;
      if (wznos < -5) { if (e > 3) s -= (wznos + 5) * 0.05; } else if (wznos > 7) { if (e < -5) s += (wznos - 7) * 0.06; }
      if (s > 0) { s *= dt; z += (1 - z) * (s < 0.5 ? s : 0.5); }
      z = z * gas - 0.0006;
      B[k] = z > 0 ? z < 1 ? z : 1 : 0;
    }
    c = p; p = n; x = y; f = e; e = l;
  }
}

function ruch(eta, k, krok, n) {
  for (let i = 0; i < n; i++, k += krok) { const e = eta[k]; if (e > CZOLO || e < -CZOLO) return true; }
  return false;
}
function cichy(eta, qu, qv, piana, k, krok, n) {
  for (let i = 0; i < n; i++, k += krok) {
    const e = eta[k], q = qu[k], v = qv[k];
    if (e > CISZA || e < -CISZA || q > 1.5 || q < -1.5 || v > 1.5 || v < -1.5 || piana[k] > 0.004) return false;
  }
  return true;
}
function paczkaW(E, B, eta, piana, k0, k1, m) {
  for (let k = k0; k <= k1; k++, m++) { const x = eta[k]; E[m] = (x * 20 + 32768.5 | 0) - 32768; B[m] = piana[k] * 255 + 0.5 | 0; }
}
