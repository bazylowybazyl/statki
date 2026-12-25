// POLE ODLEGŁOŚCI W DRZEWIE KOMÓREK (czyste: bez three, DOM i okna; czyta je worker fizyki). Wspólny format wypieków kolizji ringu.
//
// Pudło modelu dzieli się na komórki korzenia, a każda komórka na ósemki tak długo, aż odległość policzona trójliniowo z ośmiu narożników
// zgadza się z modelem co do kilku metrów. Gładka ściana kończy się na dużej komórce, detal na najmniejszej, więc plik jest mały,
// a odczyt to jedno zejście i osiem bajtów. Normalna wychodzi z tych samych ośmiu liczb.
//
//   const zestaw = odczytajDrzewa(bajty)            // rozpakowany plik (`scripts/ring21-bryly.mjs`) → { nazwa: Drzewo21 }
//   zestaw.brama.czytaj(A)                          // A = [x, y, z] w osiach modelu → A[3] metry do ściany (− w bryle), A[4…6] normalna
//
// Plik (po rozpakowaniu gzip): nagłówek JSON, '\n', potem dla każdego pola trzy strumienie: wartości na narożnikach korzeni, bity podziału i różnice
// nowych punktów wobec wartości pośredniej z rodzica. Komórki idą poziomami (wszystkie korzenie, wszystkie ich dzieci, …), a punkt wspólny dla
// sąsiadów jest zapisany raz. Kod odległości: `DEKODER21`.

/** Pół metra na kod przy ścianie (do 6 m), potem coraz rzadziej: przy 20 m co 1,3 m, przy 100 m co 3 m, na końcu 400 m. */
export const PEWNE21 = 400;
const GESTE = 12, POL = .5, KRZYWA = (PEWNE21 - POL * 127) / ((127 - GESTE) * (127 - GESTE));
const metry = (c) => (c <= GESTE ? c * POL : c * POL + KRZYWA * (c - GESTE) * (c - GESTE));
/** Bajt → metry (kod w uzupełnieniu do dwóch). */
export const DEKODER21 = Float32Array.from({ length: 256 }, (_, i) => { const c = i < 128 ? i : i - 256; return c < 0 ? -metry(Math.min(127, -c)) : metry(c); });
/** Metry → kod −127 … 127. */
export function koduj21(d) {
  const a = Math.abs(d); let c;
  if (a <= GESTE * POL) c = Math.round(a / POL);
  else { const p = POL / (2 * KRZYWA); c = Math.min(127, Math.round(GESTE - p + Math.sqrt(p * p + (a - GESTE * POL) / KRZYWA))); }
  return d < 0 ? -c : c;
}

/** Punkty siatki 3 × 3 × 3 dziecka, których nie ma w narożnikach rodzica: [numer w siatce, waga x, y, z w połówkach]. */
export const NOWE21 = [];
for (let k = 0; k < 3; k++) for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) if (i === 1 || j === 1 || k === 1) NOWE21.push(i + 3 * j + 9 * k, i, j, k);
const N19 = Int32Array.from(NOWE21);
/** Pierwszy narożnik ósemki `d` w siatce 3 × 3 × 3 i liczba jedynek w bajcie. */
const ROG = Int32Array.of(0, 1, 3, 4, 9, 10, 12, 13), JEDYNEK = Uint8Array.from({ length: 256 }, (_, i) => { let n = 0; for (; i; i >>= 1) n += i & 1; return n; });
/** Wartości rodzica (metry) → przewidywana wartość punktu 3 × 3 × 3. */
export function posrednia21(v, i, j, k) {
  const a = i / 2, b = j / 2, c = k / 2, p = (v[0] * (1 - a) + v[1] * a) * (1 - b) + (v[2] * (1 - a) + v[3] * a) * b, q = (v[4] * (1 - a) + v[5] * a) * (1 - b) + (v[6] * (1 - a) + v[7] * a) * b;
  return p * (1 - c) + q * c;
}

/**
 * Jedno pole w pamięci. Podział zajmuje 32 bajty w `wezly`: 27 kodów siatki 3 × 3 × 3, maska dzieci, które dzielą się dalej, i numer pierwszego z nich
 * (dzieci jednej komórki leżą obok siebie). Komórka niepodzielona nie ma własnego miejsca: jej narożniki są w siatce rodzica, a w korzeniu w `naroza`.
 */
export class Drzewo21 {
  constructor({ od, komorka, n, glebokosc, lustro = 0, pelne = 0 }, korzenie, naroza, wezly) {
    this.x0 = od[0]; this.y0 = od[1]; this.z0 = od[2]; this.ix = 1 / komorka[0]; this.iy = 1 / komorka[1]; this.iz = 1 / komorka[2]; this.n0 = n[0]; this.n1 = n[1]; this.n2 = n[2];
    this.x1 = od[0] + n[0] * komorka[0]; this.y1 = od[1] + n[1] * komorka[1]; this.z1 = od[2] + n[2] * komorka[2]; this.glebokosc = glebokosc;
    /** Upieczona połowa: 1 — x ≥ 0, 2 — y ≥ 0, druga jest jej odbiciem (0 — całość). Czy pole ma w sobie wszystko, co w tym miejscu stoi razem z kadłubem. */
    this.lustro = lustro; this.pelne = pelne === 1;
    this.korzenie = korzenie; this.naroza = naroza; this.wezly = wezly; this.pierwsze = new Int32Array(wezly.buffer);
    this.nx = 0; this.ny = 0; this.nz = 0; this.A = null;
  }

  /**
   * `A` — Float64Array [x, y, z, metry, nx, ny, nz]: czyta miejsce (punkt spoza pudła dociska do brzegu), pisze odległość i jednostkową normalną od
   * ściany (zera, gdy pole jest tam płaskie, czyli daleko od wszystkiego). Tablica, bo ułamki w argumentach zostawiają śmieci na stercie.
   */
  czytaj(A) {
    let a = (A[0] - this.x0) * this.ix, b = (A[1] - this.y0) * this.iy, c = (A[2] - this.z0) * this.iz;
    const n0 = this.n0, n1 = this.n1, n2 = this.n2;
    let i = a | 0, j = b | 0, k = c | 0;
    if (a <= 0) i = a = 0; else if (i >= n0) { i = n0 - 1; a = n0; }
    if (b <= 0) j = b = 0; else if (j >= n1) { j = n1 - 1; b = n1; }
    if (c <= 0) k = c = 0; else if (k >= n2) { k = n2 - 1; c = n2; }
    a -= i; b -= j; c -= k;
    let w = this.korzenie[k + n2 * (j + n1 * i)], s = 1, S = this.naroza, o, dx, dy, dz;
    if (w < 0) { dy = n2 + 1; dx = dy * (n1 + 1); dz = 1; o = k + dy * j + dx * i; } else {
      const W = this.wezly, F = this.pierwsze; S = W; dx = 1; dy = 3; dz = 9;
      for (;;) {
        let d = 0; a += a; b += b; c += c; s += s;
        if (a >= 1) { a -= 1; d = 1; }
        if (b >= 1) { b -= 1; d |= 2; }
        if (c >= 1) { c -= 1; d |= 4; }
        const m = W[(w << 5) + 27];
        if ((m >> d & 1) === 0) { o = (w << 5) + ROG[d]; break; }
        w = F[(w << 3) + 7] + JEDYNEK[m & (1 << d) - 1];
      }
    }
    const D = DEKODER21, v0 = D[S[o]], v1 = D[S[o + dx]], v2 = D[S[o + dy]], v3 = D[S[o + dx + dy]]; o += dz;
    const v4 = D[S[o]], v5 = D[S[o + dx]], v6 = D[S[o + dy]], v7 = D[S[o + dx + dy]];
    const p0 = v0 + (v1 - v0) * a, p1 = v2 + (v3 - v2) * a, p2 = v4 + (v5 - v4) * a, p3 = v6 + (v7 - v6) * a, q0 = p0 + (p1 - p0) * b, q1 = p2 + (p3 - p2) * b;
    const e = 1 - b, f = 1 - c;
    let gx = (((v1 - v0) * e + (v3 - v2) * b) * f + ((v5 - v4) * e + (v7 - v6) * b) * c) * this.ix * s, gy = ((p1 - p0) * f + (p3 - p2) * c) * this.iy * s, gz = (q1 - q0) * this.iz * s;
    const g = gx * gx + gy * gy + gz * gz;
    if (g > 1e-3) { const m = 1 / Math.sqrt(g); gx *= m; gy *= m; gz *= m; } else gx = gy = gz = 0;
    A[3] = q0 + (q1 - q0) * c; A[4] = gx; A[5] = gy; A[6] = gz;
  }
  /** To samo z liczb, dla narzędzi: metry, normalna w `nx`, `ny`, `nz`. */
  odczyt(x, y, z) { const A = this.A ??= new Float64Array(7); A[0] = x; A[1] = y; A[2] = z; this.czytaj(A); this.nx = A[4]; this.ny = A[5]; this.nz = A[6]; return A[3]; }
}

const BRAK = 128;      // kod −128 nie występuje: w kostce punktów znaczy „jeszcze nieznany”
/**
 * Kody nowych punktów jednego poziomu drzewa w kostkach 8 × 8 × 8. Punkt poziomu nigdy nie jest punktem poziomu wyżej (ma nieparzystą współrzędną), więc
 * każdy poziom zaczyna od pustych kostek, a sąsiednie komórki trafiają w tę samą kostkę.
 */
class Kostki21 {
  constructor() { this.klucze = new Int32Array(0); this.nr = new Int32Array(0); this.dane = new Uint8Array(1 << 20); }
  zacznij(komorek) { let n = 256; while (n < komorek) n *= 2; if (this.klucze.length < 3 * n) { this.klucze = new Int32Array(3 * n); this.nr = new Int32Array(n); } this.maska = this.nr.length - 1; this.nr.fill(-1); this.ile = 0; this.a = this.b = this.c = -1; this.baza = 0; }
  /** Miejsce w `dane` kostki z punktem (i, j, k) liczonym w krokach poziomu. */
  kostka(a, b, c) {
    if (a === this.a && b === this.b && c === this.c) return this.baza;
    const K = this.klucze, N = this.nr, M = this.maska; let m = (Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791)) & M;
    while (N[m] >= 0 && (K[3 * m] !== a || K[3 * m + 1] !== b || K[3 * m + 2] !== c)) m = (m + 1) & M;
    if (N[m] < 0) {
      N[m] = this.ile++; K[3 * m] = a; K[3 * m + 1] = b; K[3 * m + 2] = c;
      if (this.ile * 512 > this.dane.length) { const d = new Uint8Array(2 * this.dane.length); d.set(this.dane); this.dane = d; }
      this.dane.fill(BRAK, N[m] * 512, N[m] * 512 + 512);
    }
    this.a = a; this.b = b; this.c = c; return this.baza = N[m] * 512;
  }
}

/** Rozpakowane bajty pliku → { nazwa: Drzewo21 }. Nagłówek zostaje w `opis`. */
export function odczytajDrzewa(bajty) {
  const koniec = bajty.indexOf(10), opis = JSON.parse(new TextDecoder().decode(bajty.subarray(0, koniec))), wynik = {}, v = new Float32Array(8), P = new Kostki21(), D = DEKODER21, S3 = [0, 2, 6, 8, 18, 20, 24, 26];
  let o = koniec + 1;
  for (const p of opis.pola) {
    const [n0, n1, n2] = p.n, m1 = n1 + 1, m2 = n2 + 1, nk = n0 * n1 * n2, ng = (n0 + 1) * m1 * m2;
    const N = bajty.slice(o, o += ng), B = bajty.subarray(o, o += Math.ceil(p.bity / 8)), R = bajty.subarray(o, o += p.reszty), W = new Uint8Array(32 * p.podzialy), F = new Int32Array(W.buffer), korzenie = new Int32Array(nk).fill(-1);
    for (let i = 1; i < ng; i++) if (i % m2) N[i] = N[i] + N[i - 1];
    // Poziom drzewa: miejsce każdej komórki w krokach tego poziomu i jej adres u rodzica (8 · numer + ósemka; w korzeniu numer korzenia).
    let ile = nk, M = new Int32Array(4 * nk), ib = 0, ir = 0, iw = 0;
    for (let i = 0, q = 0; i < n0; i++) for (let j = 0; j < n1; j++) for (let k = 0; k < n2; k++, q++) { M[4 * q] = 2 * i; M[4 * q + 1] = 2 * j; M[4 * q + 2] = 2 * k; M[4 * q + 3] = q; }
    for (let g = 0; g < p.glebokosc && ile; g++) {
      let podzialy = 0; for (let q = 0; q < ile; q++) podzialy += B[ib + q >> 3] >> (ib + q & 7) & 1;
      const M1 = new Int32Array(32 * podzialy); let nast = 0; P.zacznij(2 * podzialy);
      for (let q = 0; q < ile; q++) {
        if ((B[ib >> 3] >> (ib++ & 7) & 1) === 0) continue;
        const x = M[4 * q], y = M[4 * q + 1], z = M[4 * q + 2], cel = M[4 * q + 3], nr = iw++, t = 32 * nr;
        if (g === 0) {
          korzenie[cel] = nr; const b = z / 2 + m2 * (y / 2 + m1 * (x / 2));
          for (let d = 0; d < 8; d++) W[t + S3[d]] = N[b + (d >> 2) + m2 * (d >> 1 & 1) + m1 * m2 * (d & 1)];
        } else {
          const rodzic = cel >> 3, b = 32 * rodzic + ROG[cel & 7]; if (W[32 * rodzic + 27] === 0) F[8 * rodzic + 7] = nr; W[32 * rodzic + 27] |= 1 << (cel & 7);
          for (let d = 0; d < 8; d++) W[t + S3[d]] = W[b + ROG[d]];
        }
        for (let d = 0; d < 8; d++) v[d] = D[W[t + S3[d]]];
        for (let r = 0; r < 76; r += 4) {
          const a = N19[r + 1], b = N19[r + 2], c = N19[r + 3], i = x + a, j = y + b, k = z + c, w = P.kostka(i >> 3, j >> 3, k >> 3) + (i & 7) + 8 * (j & 7) + 64 * (k & 7); let kod = P.dane[w];
          if (kod === BRAK) P.dane[w] = kod = koduj21(posrednia21(v, a, b, c)) + R[ir++] & 255;
          W[t + N19[r]] = kod;
        }
        for (let d = 0; d < 8; d++, nast += 4) { M1[nast] = 2 * (x + (d & 1)); M1[nast + 1] = 2 * (y + (d >> 1 & 1)); M1[nast + 2] = 2 * (z + (d >> 2)); M1[nast + 3] = 8 * nr + d; }
      }
      M = M1; ile = nast / 4;
    }
    if (iw !== p.podzialy || ib !== p.bity || ir !== p.reszty) throw new RangeError('Pole ' + p.nazwa + ': niezgodny plik');
    wynik[p.nazwa] = new Drzewo21(p, korzenie, N, W);
  }
  if (o !== bajty.length) throw new RangeError('Pola odległości: zły rozmiar pliku');
  Object.defineProperty(wynik, 'opis', { value: opis });
  return wynik;
}
