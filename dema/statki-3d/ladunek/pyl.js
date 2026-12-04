// Generator statków 3D — ŁADUNEK RUDY: PYŁ Z ROZERWANYCH KONTENERÓW (część czysta: bez three, bez DOM; działa w Node).
//
// Wzór: pył „fizycznej rudy” huty (`dema/ring-dzielnice/huta/ruda/pyl.js` — kłęby w barwie rudy `dustColor`, rekord
// w pierścieniu pisany tylko przy narodzinach, animacja jako funkcja czasu w shaderze, losowość z haszu). Różnice — demo
// statków jest w PRÓŻNI: bez unoszenia i bez oporu (kłąb jedzie prędkością wysypu, rozszerza się i rzednie), a obraz
// (`ladunek/pylObraz.js`) to kula cieniowana światłem sceny, nie płaski krążek.
// ZDARZENIA: `LadunekRudy` (`ruda.js`) zgłasza każdy wysyp (`zdarzenie`): miejsce i prędkość wysypu, liczba ziaren, rodzaj
// (1 — rozerwanie komórki: pierwszy wysyp, duży kłąb; 0 — struga rozerwanej komórki albo rana / brzeg odłamu). Z nich
// powstają KŁĘBY:
//  - wielkość z liczby ziaren (√), rozszerzanie od `r0` do `r1` z wolniejącym tempem (1 − e^(−t / τ)), gęstość ∝ r0 / r
//    (krycie kwadu to gęstość × grubość — ∝ 1 / r² dawało pył niewidoczny po pół sekundy) × gaśnięcie pod koniec życia;
//  - ruch: prędkość wysypu (ruch komórki — bryłki z wyrzutem wylatują z kłębu) + mały rozrzut z haszu; bez hamowania;
//  - wysokość: środek wysokości ładunku komórki ± rozrzut (kłąb ma objętość nad i pod płaszczyzną gry).
// BUDŻET (koszt wypełnienia ekranu): tempo `tempo` kłębów/s (żetony, najwyżej `naKrok` na krok), w kroku zdarzenie bliżej niż
// `scalanie` j. od kłębu z tego kroku nie robi nowego — dokłada mu gęstości (przy dużym rozbiciu jedna zasłona, nie setki
// krążków), pierścień `cap` kłębów (nadpisuje najstarszy; `cap` > tempo × życie — nadpisany kłąb już zgasł).
// Bez alokacji w kroku (wejście przez tablicę typowaną — liczba zmiennoprzecinkowa w argumencie gorącego wywołania V8
// pakuje się na stercie).

/** Floatów na kłąb (3 × vec4): (p0, t0), (v, życie), (r0, r1, ziarno, gęstość). */
export const KLAB_FLOAT = 12;

export const NASTAWY_PYLU = Object.freeze({
  cap: 384,              // kłębów w pierścieniu
  tempo: 90,             // kłębów na sekundę (żetony)
  naKrok: 24,            // najwięcej nowych kłębów w kroku
  scalanie: 34,          // j. — zdarzenie bliżej kłębu z tego samego kroku tylko go zagęszcza
  zycieMin: 1.6, zycieMax: 3.2,  // s
  r0: 22, r0Na: 2.6,     // j. — promień startowy: r0 + r0Na · √ziaren (okręt dema ~600–900 j.: kłąb musi być widoczny)
  rosnie: 4,             // promień końcowy = start × rosnie (+ rozrzut)
  tau: 0.55,             // s — stała rozszerzania
  rozrzut: 16,           // j/s — prędkość kłębu względem wysypu (hasz)
  pion: 10,              // j. — rozrzut wysokości środka kłębu
  gestosc: 0.6,          // gęstość startowa (krycie środka kłębu)
  gestoscNa: 0.03,       // + na ziarno wysypu (do `gestoscMax`)
  gestoscMax: 0.95,
  struga: 0.5,           // mnożnik gęstości kłębów strugi i rany (rodzaj 0)
  rozerwanie: 1.35,      // …kłębu rozerwania (rodzaj 1)
});

function hasz(k, s) {
  let h = (k * 374761393 + s * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) & 0x3fffffff;
}
const h01 = (k, s) => hasz(k, s) / 1073741824;

export class PulaPylu {
  constructor(cap = NASTAWY_PYLU.cap, nastawy = NASTAWY_PYLU) {
    this.cap = cap;
    this.n = nastawy;
    this.dane = new Float32Array(cap * KLAB_FLOAT);
    this.glowa = 0;
    this.uzyte = 0;
    this.seria = 1;
    this.zetony = nastawy.naKrok;
    this._tKroku = -Infinity;
    this._kroku = new Int32Array(64);          // kłęby narodzone w bieżącym kroku (scalanie)
    this._ileKroku = 0;
    this.zm0 = Infinity; this.zm1 = -1;
    /** Wejście zdarzenia: x, y, z, vx, vy, vz, t0, ziaren, rodzaj. */
    this.wej = new Float64Array(9);
    this.licz = { zdarzenia: 0, klebyNowe: 0, scalone: 0, pominiete: 0 };
    this.wlaczony = true;
  }
  wyczysc() {
    this.dane.fill(0);
    this.glowa = 0; this.uzyte = 0; this.zetony = this.n.naKrok; this._ileKroku = 0; this._tKroku = -Infinity;
    this.zm0 = 0; this.zm1 = this.cap - 1;
    this.licz.zdarzenia = 0; this.licz.klebyNowe = 0; this.licz.scalone = 0; this.licz.pominiete = 0;
  }
  _zm(i) { if (i < this.zm0) this.zm0 = i; if (i > this.zm1) this.zm1 = i; }
  /** Zakres kłębów do wysyłki → [start, ile] albo null; zeruje zakres. */
  zakres(out) {
    if (this.zm1 < this.zm0) return null;
    out[0] = this.zm0; out[1] = this.zm1 - this.zm0 + 1;
    this.zm0 = Infinity; this.zm1 = -1;
    return out;
  }
  /**
   * Zdarzenie wysypu z wejściem w `this.wej` (x, y, z, vx, vy, vz, t0, ziaren, rodzaj). Nowy krok (inne t0) dokłada żetony
   * (tempo × upływ) i czyści listę scalania. Zwraca indeks kłębu (nowego albo zagęszczonego) albo −1.
   */
  zdarzenie() {
    if (!this.wlaczony) return -1;
    const W = this.wej, n = this.n, D = this.dane;
    const t0 = W[6];
    this.licz.zdarzenia++;
    if (t0 !== this._tKroku) {
      if (this._tKroku > -Infinity && t0 > this._tKroku) this.zetony = Math.min(n.naKrok, this.zetony + (t0 - this._tKroku) * n.tempo);
      this._tKroku = t0; this._ileKroku = 0;
    }
    const ziaren = W[7], rodzaj = W[8] | 0;
    const kR = rodzaj === 1 ? n.rozerwanie : n.struga;
    // scalanie: kłąb z tego kroku w pobliżu — gęstszy (i trochę większy)
    const S2 = n.scalanie * n.scalanie;
    for (let j = 0; j < this._ileKroku; j++) {
      const o = this._kroku[j] * KLAB_FLOAT;
      const dx = D[o] - W[0], dy = D[o + 1] - W[1], dz = D[o + 2] - W[2];
      if (dx * dx + dy * dy + dz * dz > S2) continue;
      D[o + 11] = Math.min(n.gestoscMax, D[o + 11] + n.gestoscNa * ziaren * kR * 0.5);
      D[o + 9] = Math.min(D[o + 9] * 1.04, D[o + 8] * n.rosnie * 1.8);
      this._zm(this._kroku[j]);
      this.licz.scalone++;
      return this._kroku[j];
    }
    if (this.zetony < 1 || this._ileKroku >= this._kroku.length) { this.licz.pominiete++; return -1; }
    this.zetony -= 1;
    const i = this.glowa;
    this.glowa = (this.glowa + 1) % this.cap;
    if (this.uzyte < this.cap) this.uzyte++;
    const s = this.seria++;
    const o = i * KLAB_FLOAT;
    // ruch: prędkość wysypu + rozrzut z kuli
    const u = h01(s, 1) * 2 - 1, a = h01(s, 2) * Math.PI * 2, rr = Math.sqrt(Math.max(0, 1 - u * u)), sp = n.rozrzut * (0.4 + 0.6 * h01(s, 3));
    D[o] = W[0]; D[o + 1] = W[1]; D[o + 2] = W[2] + (h01(s, 4) * 2 - 1) * n.pion; D[o + 3] = t0;
    D[o + 4] = W[3] + rr * Math.cos(a) * sp; D[o + 5] = W[4] + rr * Math.sin(a) * sp; D[o + 6] = W[5] + u * sp;
    D[o + 7] = n.zycieMin + (n.zycieMax - n.zycieMin) * h01(s, 5);
    const r0 = (n.r0 + n.r0Na * Math.sqrt(Math.max(1, ziaren))) * (rodzaj === 1 ? 1 : 0.8);
    D[o + 8] = r0; D[o + 9] = r0 * n.rosnie * (0.8 + 0.4 * h01(s, 6)) * (rodzaj === 1 ? 1.15 : 1);
    D[o + 10] = h01(s, 7);
    D[o + 11] = Math.min(n.gestoscMax, (n.gestosc + n.gestoscNa * ziaren) * kR);
    this._kroku[this._ileKroku++] = i;
    this._zm(i);
    this.licz.klebyNowe++;
    return i;
  }
  /** Promień i gęstość kłębu i w chwili t (te same wzory co shader) → out [r, gęstość, wiek / życie]; gęstość 0 — martwy. */
  stan(i, t, out) {
    const D = this.dane, o = i * KLAB_FLOAT, n = this.n;
    const wiek = t - D[o + 3], zycie = D[o + 7];
    if (!(zycie > 0) || wiek < 0 || wiek > zycie) { out[0] = 0; out[1] = 0; out[2] = 1; return out; }
    const u = wiek / zycie;
    const r = D[o + 8] + (D[o + 9] - D[o + 8]) * (1 - Math.exp(-wiek / n.tau));
    const rz = D[o + 8] / r;
    const zanik = Math.min(1, u / 0.06) * (1 - u) * (1 - u * 0.5);
    out[0] = r; out[1] = D[o + 11] * rz * zanik; out[2] = u;
    return out;
  }
  /** Kłęby żywe w chwili t. */
  zywe(t) {
    let n = 0;
    const D = this.dane;
    for (let i = 0; i < this.uzyte; i++) { const o = i * KLAB_FLOAT, w = t - D[o + 3]; if (D[o + 7] > 0 && w >= 0 && w <= D[o + 7]) n++; }
    return n;
  }
}
