// POLE GRUNTU — trwałe odkształcenie terenu pod okrętem: siatka N × N próbek co `oczko` metrów, zakotwiczona w ramie planety przy
// miejscu zderzenia. Kadłub zgarnia materiał (`wygniec`), część odkłada się wałem na brzegu (`usyp`), a zbyt strome ściany
// osypują się do kąta stoku naturalnego (`osyp`). Obraz dostaje zmieniony prostokąt (`pakuj`), kształt liczy wyłącznie rdzeń.
import { geografia } from '../../game/planeta21/uklad.js';
import { teren } from '../../game/planeta21/teren.js';
import { czyWoda } from '../przyziemienie.js';

export const N = 512, OCZKO = 16, BRZEG_POLA = 6;
/** Rodzaj podłoża: 0 ziemia, 1 piasek, 2 śnieg / lód, 3 skała, 4 dno wody (muł), 5 dziura gryzu Ziemi (nie kopie się). 0–3 idą do obrazu wyrzutu. */
export const RODZAJ_GRUNTU = Object.freeze({ ZIEMIA: 0, PIASEK: 1, SNIEG: 2, SKALA: 3, MUL: 4, GRYZ: 5 });
/**
 * Prawo przebijania (Poncelet): ciśnienie na czole = `sigma` + `opor` · gęstość · v². sigma [kPa] — nośność przy powierzchni,
 * gestosc [t/m³], stok — tangens kąta stoku naturalnego, tarcie — ślizg kadłuba po podłożu.
 */
export const PODLOZE = [
  { sigma: 3000, gestosc: 1.8, stok: 0.95, tarcie: 0.42 },
  { sigma: 1900, gestosc: 1.7, stok: 0.66, tarcie: 0.46 },
  { sigma: 1100, gestosc: 0.75, stok: 0.85, tarcie: 0.16 },
  { sigma: 26000, gestosc: 2.6, stok: 1.9, tarcie: 0.5 },
  { sigma: 700, gestosc: 1.6, stok: 0.3, tarcie: 0.3 },
  { sigma: 60000, gestosc: 2.6, stok: 1e9, tarcie: 0.5 }
];
const NN = N * N, POL = N / 2, GLEBIEJ = -1200, WYZEJ = 500;
const PYTAN = 250;                   // nowych próbek terenu na jedno osypywanie (każda to kilkanaście oktaw szumu)
/** Kres siatki, w którym wolno czytać próbki [m]. */
export const KRES_POLA = (POL - BRZEG_POLA - 2) * OCZKO;
/** Numery zakotwiczeń nie powtarzają się w całej grze: po nich strona poznaje nowe miejsce. */
let NUMER = 0;

export class PoleGruntu {
  constructor(k, pole) {
    this.k = k; this.pole = pole;
    // Szczyty Planety 21 są skaliste. Inne ciała liczą wysokość od swojego poziomu (Luna od najniższego punktu) i skałę znają z danych.
    this.skalyOd = pole?.profil ? Infinity : 3400;
    this.baza = new Float64Array(9); this.nr = 0;
    this.dz = new Float32Array(NN);         // odkształcenie [m]
    this.slad = new Float32Array(NN);       // świeżo ruszona ziemia 0…1
    this.h0 = new Float32Array(NN);         // rzędna terenu (na wodzie dno), NaN — jeszcze nie pytana
    this.lustro = new Float32Array(NN);     // rzędna lustra wody, −1e9 — ląd
    this.rodzaj = new Uint8Array(NN);
    this.geo = {}; this.g = {};
    // Rejestry `probka`: wejście u, v; wynik rzędna, spadki naturalne wzdłuż osi. Liczby zmiennoprzecinkowe w argumentach
    // i wynikach niewklejonej funkcji to obiekt na stercie przy każdym węźle.
    this.r = new Float64Array(5); this.c = 0;
    this.brud = new Int32Array(4); this.sypie = new Int32Array(4); this.dalej = new Int32Array(4);
    this.los = 1; this.luzne = 0; this.pytania = 0;
    this._od_nowa();
  }

  _pusty(p) { p[0] = p[1] = N; p[2] = p[3] = -1; }
  _od_nowa() {
    this._pusty(this.brud); this._pusty(this.sypie); this._pusty(this.dalej);
    this.wiersz = -1; this.los = 1; this.pusty = true;      // pusty — nikt jeszcze nie ruszył ziemi
  }
  nowyNumer() { this.nr = ++NUMER; }

  /** Nowe miejsce: `x, y, z` w ramie planety, oś u wzdłuż kierunku (tx, ty, tz), środek `naprzod` metrów dalej. */
  zakotwicz(x, y, z, tx, ty, tz, naprzod) {
    const b = this.baza;
    let r = Math.sqrt(x * x + y * y + z * z);
    this._osie(x / r, y / r, z / r, tx, ty, tz);
    x += b[0] * naprzod; y += b[1] * naprzod; z += b[2] * naprzod;
    r = Math.sqrt(x * x + y * y + z * z);
    this._osie(x / r, y / r, z / r, b[0], b[1], b[2]);
    this.dz.fill(0); this.slad.fill(0); this.h0.fill(NaN);
    this._od_nowa(); this.nowyNumer();
  }
  _osie(nx, ny, nz, tx, ty, tz) {
    const b = this.baza, d = tx * nx + ty * ny + tz * nz;
    let ux = tx - d * nx, uy = ty - d * ny, uz = tz - d * nz, l = Math.sqrt(ux * ux + uy * uy + uz * uz);
    if (l < 1e-3) { ux = -ny; uy = nx; uz = 0; l = Math.sqrt(ux * ux + uy * uy); if (l < 1e-3) { ux = 1; uy = uz = 0; l = 1; } }
    b[0] = ux / l; b[1] = uy / l; b[2] = uz / l;
    b[3] = ny * b[2] - nz * b[1]; b[4] = nz * b[0] - nx * b[2]; b[5] = nx * b[1] - ny * b[0];
    b[6] = nx; b[7] = ny; b[8] = nz;
  }

  /**
   * Okno jedzie za okrętem o całe oczka: wspólna część zostaje, reszta śladu przepada. Osie po przesunięciu o 4 km różnią się od
   * dawnych o centymetry, więc próbek nie trzeba przeliczać.
   */
  przesun(di, dj) {
    const b = this.baza, R = this.k.R, u = di * OCZKO, v = dj * OCZKO;
    const x = b[0] * u + b[3] * v + b[6] * R, y = b[1] * u + b[4] * v + b[7] * R, z = b[2] * u + b[5] * v + b[8] * R, r = Math.sqrt(x * x + y * y + z * z);
    this._osie(x / r, y / r, z / r, b[0], b[1], b[2]);
    przesunTablice(this.dz, di, dj, 0); przesunTablice(this.slad, di, dj, 0); przesunTablice(this.h0, di, dj, NaN);
    przesunTablice(this.lustro, di, dj, -1e9); przesunTablice(this.rodzaj, di, dj, 0);
    this._pusty(this.brud); this._pusty(this.sypie); this._pusty(this.dalej); this.wiersz = -1;
    const { dz, slad } = this;
    for (let j = 0; j < N; j++) for (let i = 0, c = N * j; i < N; i++, c++) {
      if (slad[c] === 0) continue;
      if (i < BRZEG_POLA || j < BRZEG_POLA || i >= N - BRZEG_POLA || j >= N - BRZEG_POLA) { dz[c] = slad[c] = 0; continue; }
      this._zasieg(this.brud, i, j, i, j);
    }
    const p = this.brud;
    if (p[2] >= p[0]) this._zasieg(this.sypie, p[0] - 1, p[1] - 1, p[2] + 1, p[3] + 1);
    this.nowyNumer();
  }

  losuj() { return (this.los = Math.imul(this.los, 48271) >>> 0 || 1) / 4294967296; }
  wPolu(u, v, zapas = 0) { const g = KRES_POLA - zapas; return u > -g && u < g && v > -g && v < g; }

  /** Teren w próbce, pytany raz: kilkanaście oktaw szumu na odczyt. */
  _teren(i, j, c) {
    const b = this.baza, R = this.k.R, u = (i - POL) * OCZKO, v = (j - POL) * OCZKO, g = this.g;
    geografia(b[0] * u + b[3] * v + b[6] * R, b[1] * u + b[4] * v + b[7] * R, b[2] * u + b[5] * v + b[8] * R, this.geo);
    teren(this.pole, this.geo.lon, this.geo.lat, g);
    const woda = czyWoda(g);
    this.pytania++;
    this.lustro[c] = woda ? g.h : -1e9;
    this.rodzaj[c] = g.gryz ? 5 : woda ? 4 : g.snieg > 0.5 || g.kra > 0.4 || g.lodowiec > 0.3 ? 2 : g.stoliwo > 40 || g.skalna > 0.62 || g.h > this.skalyOd ? 3 : g.piasek > 0.45 || g.sol > 0.5 ? 1 : 0;
    this.h0[c] = woda ? g.teren : g.h;
  }
  wys(i, j) {
    const c = i + N * j;
    if (this.h0[c] !== this.h0[c]) this._teren(i, j, c);
    return this.h0[c] + this.dz[c];
  }

  /**
   * Rzędna gruntu z odkształceniem w miejscu `r[0]`, `r[1]` → `r[2]`, najbliższa próbka `c`. Spadki `r[3]`, `r[4]` są z NATURALNEGO
   * terenu: na rampie, którą kadłub sam przed sobą usypał, normalna odchylała pęd w górę i wrak odbijał się od ziemi jak kaczka od wody.
   */
  probka() {
    const r = this.r, h = this.h0, dz = this.dz, x = r[0] / OCZKO + POL, y = r[1] / OCZKO + POL, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, c = i + N * j;
    if (h[c] !== h[c]) this._teren(i, j, c);
    if (h[c + 1] !== h[c + 1]) this._teren(i + 1, j, c + 1);
    if (h[c + N] !== h[c + N]) this._teren(i, j + 1, c + N);
    if (h[c + N + 1] !== h[c + N + 1]) this._teren(i + 1, j + 1, c + N + 1);
    const p = h[c], q = h[c + 1], s = h[c + N], t = h[c + N + 1], xy = p + t - q - s;
    r[3] = (q - p + xy * b) / OCZKO; r[4] = (s - p + xy * a) / OCZKO;
    r[2] = p + a * (q - p) + b * (s - p) + a * b * xy + (dz[c] * (1 - a) + dz[c + 1] * a) * (1 - b) + (dz[c + N] * (1 - a) + dz[c + N + 1] * a) * b;
    this.c = c + (a >= 0.5 ? 1 : 0) + (b >= 0.5 ? N : 0);
  }
  /** To samo dla rzadkich pytań: zwraca rzędną. */
  probkaW(u, v) { this.r[0] = u; this.r[1] = v; this.probka(); return this.r[2]; }
  /** Samo odkształcenie [m] (dwuliniowo); poza polem 0. */
  zmiana(u, v) {
    const x = u / OCZKO + POL, y = v / OCZKO + POL, i = Math.floor(x), j = Math.floor(y);
    if (!(i >= 0 && j >= 0 && i < N - 1 && j < N - 1)) return 0;
    const a = x - i, b = y - j, c = i + N * j, d = this.dz;
    return (d[c] * (1 - a) + d[c + 1] * a) * (1 - b) + (d[c + N] * (1 - a) + d[c + N + 1] * a) * b;
  }

  _zasieg(p, i0, j0, i1, j1) { if (i0 < p[0]) p[0] = i0; if (j0 < p[1]) p[1] = j0; if (i1 > p[2]) p[2] = i1; if (j1 > p[3]) p[3] = j1; }
  _ruszone(i0, j0, i1, j1) {
    this.pusty = false;
    this._zasieg(this.brud, i0, j0, i1, j1);
    this._zasieg(this.sypie, i0 - 1, j0 - 1, i1 + 1, j1 + 1); this._zasieg(this.dalej, i0 - 1, j0 - 1, i1 + 1, j1 + 1);
  }

  /**
   * Kadłub w miejscu (u, v) sięga rzędnej `dno`: grunt w promieniu r schodzi do niego (misa, przy brzegu płytsza). Zwraca wykopaną
   * objętość [m³], w `luzne` jest jej część usypana wcześniej.
   */
  wygniec(u, v, r, dno) {
    const x = u / OCZKO + POL, y = v / OCZKO + POL, q = r / OCZKO, { dz, slad, rodzaj } = this;
    const i0 = Math.max(BRZEG_POLA, Math.ceil(x - q)), i1 = Math.min(N - 1 - BRZEG_POLA, Math.floor(x + q));
    const j0 = Math.max(BRZEG_POLA, Math.ceil(y - q)), j1 = Math.min(N - 1 - BRZEG_POLA, Math.floor(y + q));
    let suma = 0, luz = 0;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const d2 = ((i - x) * (i - x) + (j - y) * (j - y)) / (q * q);
      if (d2 >= 1) continue;
      const c = i + N * j, ile = Math.min(this.wys(i, j) - dno - 0.42 * r * d2 * d2, dz[c] - GLEBIEJ);
      if (ile <= 0 || rodzaj[c] === 5) continue;
      if (dz[c] > 0) luz += Math.min(ile, dz[c]);
      dz[c] -= ile; suma += ile;
      slad[c] = Math.min(1, slad[c] + 0.25 + ile * 0.2);
    }
    if (suma > 0) this._ruszone(i0, j0, i1, j1);
    this.luzne = luz * OCZKO * OCZKO;
    return suma * OCZKO * OCZKO;
  }

  /** Odkłada `obj` m³ materiału kopczykiem o promieniu r. */
  usyp(u, v, r, obj) {
    const x = u / OCZKO + POL, y = v / OCZKO + POL, q = Math.max(1.5, r / OCZKO), { dz, slad, rodzaj, h0 } = this;
    const i0 = Math.max(BRZEG_POLA, Math.ceil(x - q)), i1 = Math.min(N - 1 - BRZEG_POLA, Math.floor(x + q));
    const j0 = Math.max(BRZEG_POLA, Math.ceil(y - q)), j1 = Math.min(N - 1 - BRZEG_POLA, Math.floor(y + q));
    // Objętość czaszy (1 − d²)² to π r² / 3.
    const h = obj * 3 / (Math.PI * q * q * OCZKO * OCZKO);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const w = 1 - ((i - x) * (i - x) + (j - y) * (j - y)) / (q * q), c = i + N * j;
      if (w <= 0 || h0[c] === h0[c] && rodzaj[c] === 5) continue;
      const ile = h * w * w;
      dz[c] = Math.min(WYZEJ, dz[c] + ile);
      slad[c] = Math.min(1, slad[c] + Math.min(0.8, ile * 0.35));
    }
    if (j1 >= j0 && i1 >= i0) this._ruszone(i0, j0, i1, j1);
  }

  /** Krater po wybuchu: misa o promieniu r i głębokości g z wałem dookoła. Na dnie gotowego wykopu poszerza go, zamiast wiercić studnię. */
  krater(u, v, r, g) {
    const H = this.probkaW(u, v), dno = Math.min(H - 0.15 * g, Math.max(H - g, this.h0[this.c] - 1.35 * g)), obj = this.wygniec(u, v, r, dno), n = 14;
    for (let i = 0; i < n; i++) {
      const a = (i + this.losuj()) * 2 * Math.PI / n, d = r * (0.98 + 0.34 * this.losuj());
      this.usyp(u + Math.cos(a) * d, v + Math.sin(a) * d, r * (0.32 + 0.26 * this.losuj()), obj * 0.4 * (0.5 + this.losuj()) / n);
    }
    return obj;
  }

  /**
   * Osypywanie zbyt stromych ścian: najwyżej `limit` próbek na krok, pasami po kolei. Po pełnym przejściu zostaje tylko prostokąt,
   * w którym coś się ruszyło, a gdy nic, praca się kończy.
   */
  osyp(limit = 6000) {
    const p = this.sypie, nast = this.dalej;
    if (p[2] < p[0]) return;
    const i0 = Math.max(BRZEG_POLA + 1, p[0]), i1 = Math.min(N - 2 - BRZEG_POLA, p[2]), j0 = Math.max(BRZEG_POLA + 1, p[1]), j1 = Math.min(N - 2 - BRZEG_POLA, p[3]);
    const szer = i1 - i0 + 1, wys = j1 - j0 + 1;
    if (szer <= 0 || wys <= 0) { this._pusty(p); return; }
    const ile = Math.min(wys, Math.max(4, Math.floor(limit / szer))), { dz, slad, rodzaj, h0 } = this;
    if (this.wiersz < j0 || this.wiersz > j1) { this.wiersz = j0; this._pusty(nast); }
    this.pytania = 0;
    let j = this.wiersz, a0 = N, b0 = N, a1 = -1, b1 = -1, koniec = false;
    for (let n = 0; n < ile; n++) {
      for (let i = i0; i <= i1; i++) {
        const c = i + N * j;
        if (slad[c] === 0) continue;
        if (h0[c] !== h0[c]) { if (this.pytania >= PYTAN) { this._zasieg(nast, i, j, i, j); continue; } this._teren(i, j, c); }
        const prog = PODLOZE[rodzaj[c]].stok * OCZKO;
        for (let k = 0; k < 4; k++) {
          const e = k === 0 ? c + 1 : k === 1 ? c - 1 : k === 2 ? c + N : c - N;
          if (h0[e] !== h0[e]) { if (this.pytania >= PYTAN) { this._zasieg(nast, i, j, i, j); continue; } this._teren(k === 0 ? i + 1 : k === 1 ? i - 1 : i, k === 2 ? j + 1 : k === 3 ? j - 1 : j, e); }
          if (rodzaj[e] === 5) continue;
          // Naturalne zbocza i urwiska stoją: osypuje się tylko to, co jest bardziej strome, niż było.
          const nat = h0[c] - h0[e], d = nat + dz[c] - dz[e];
          let ile = 0;
          if (d > prog) ile = d - (nat > prog ? nat : prog);
          else if (d < -prog && slad[e] === 0) ile = d + (nat < -prog ? -nat : prog);
          if (ile < 0.02 && ile > -0.02 || (ile > 0) !== (d > 0)) continue;
          ile *= 0.17;
          dz[c] -= ile; dz[e] += ile;
          if (slad[e] < 0.9) slad[e] = Math.min(0.9, slad[e] + Math.min(0.3, Math.abs(ile)));
          if (i - 1 < a0) a0 = i - 1; if (i + 1 > a1) a1 = i + 1; if (j - 1 < b0) b0 = j - 1; if (j + 1 > b1) b1 = j + 1;
        }
      }
      if (++j > j1) { j = j0; koniec = true; break; }
    }
    this.wiersz = j;
    if (a1 >= a0) { this._zasieg(this.brud, a0, b0, a1, b1); this._zasieg(nast, a0 - 1, b0 - 1, a1 + 1, b1 + 1); }
    if (koniec) { p[0] = nast[0]; p[1] = nast[1]; p[2] = nast[2]; p[3] = nast[3]; this._pusty(nast); this.wiersz = -1; }
  }
  /** Czy ziemia jeszcze się rusza. */
  get czynne() { return this.sypie[2] >= this.sypie[0]; }

  /** Zmieniony prostokąt dla strony (tablice idą transferem) albo null. */
  pakuj() {
    const p = this.brud;
    if (p[2] < p[0]) return null;
    const i0 = Math.max(0, p[0]), j0 = Math.max(0, p[1]), w = Math.min(N - 1, p[2]) - i0 + 1, h = Math.min(N - 1, p[3]) - j0 + 1;
    const dz = new Int16Array(w * h), slad = new Uint8Array(w * h);
    for (let j = 0, q = 0; j < h; j++) for (let i = 0, c = i0 + N * (j0 + j); i < w; i++, c++, q++) {
      dz[q] = Math.max(-32767, Math.min(32767, Math.round(this.dz[c] * 20)));
      slad[q] = Math.round(this.slad[c] * 255);
    }
    this._pusty(p);
    return { i0, j0, w, h, dz, slad };
  }
}

/** Tablica N × N przesunięta o (di, dj): próbka (i, j) dostaje dawną (i + di, j + dj), odsłonięte — `pusto`. */
export function przesunTablice(A, di, dj, pusto) {
  const wGore = dj < 0;
  for (let q = 0; q < N; q++) {
    const j = wGore ? N - 1 - q : q, z = j + dj;
    if (z < 0 || z >= N || Math.abs(di) >= N) { A.fill(pusto, N * j, N * j + N); continue; }
    const i0 = Math.max(0, -di), i1 = Math.min(N, N - di);
    A.copyWithin(N * j + i0, N * z + i0 + di, N * z + i1 + di);
    if (i0 > 0) A.fill(pusto, N * j, N * j + i0);
    if (i1 < N) A.fill(pusto, N * j + i1, N * j + N);
  }
}
