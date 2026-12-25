// Efekty dział ciężkich nowej gry: Yamato, Valkyrie, Deimos, Grot i Rozpruwacz. Wystrzał, ślad po pocisku i rozbicie.
//
// Bryły idą do wspólnej partii `Dziala3D` (jeden rysunek), refrakcja do puli fal kulistych bomb. Układ SCENY
// (x, −y gry, z), czas obrazu w sekundach, więc pauza zatrzymuje wszystko.
//
// ŚLAD. Pocisk leci 21–80 tys. j/s, na klatkę robi 350–1300 j. — bryła stałej długości miga w oderwanych miejscach.
// Ślad to jeden odcinek od wylotu do czoła. Czas od przelotu w każdym jego punkcie liczy shader (droga / prędkość), więc
// linia rośnie razem z pociskiem, najstarszy koniec gaśnie pierwszy i nic nie zależy od liczby klatek. Po trafieniu
// koniec zostaje w punkcie styku i dryfuje z prędkością odziedziczoną po strzelcu.
import { fxRandom } from '../fx/fxRandom.js';
import { AZYMUTY_PLATA, PLAT_POLA } from '../../okrety-szkielet/tarcze/ksztalt.js';
import { RDZEN, STRUGA, SLAD, OGIEN, profilDziala, snop } from './dziala3D.js';

const SLADY = 256, ZDARZENIA = 320, KONTAKTY = 64, SNOP = 32;
/** Wyjście z pauzy cofa czas obrazu o ułamek kroku fizyki. Dopiero większy spadek wieku znaczy nowy pocisk [s]. */
const COFKA = 0.03;
const DYM = OGIEN + 0.45;    // kłąb ognia, po którym zostaje dym (krycie w ułamku typu)
/** Pocisk, który zniknął z migawki, szuka styku blisko swojej osi: odległość od osi [j.] i czas drogi [s]. */
const STYK = { obok: 110, przed: 0.075, za: 0.05 };

/** Rozmiary w j. świata dla klasy Capital. Barwy w liniowym HDR. `wieza` — skala mocowania, dla której dobrano wylot. */
const YAMATO = {
  rodzaj: 'plazma', k: 1, r: 0.05, g: 2.3, b: 2.35, sr: 0.03, sg: 1.0, sb: 1.18,
  glowa: 17, dlugosc: 120, px: 6, plaszcz: 0.011,
  slad: 0.62, sladR: 38, sladPx: 1.05, sladMoc: 0.56, wieza: 0.72
};
const VALKYRIE = {
  rodzaj: 'szyna', k: 0.92, r: 2.7, g: 0.14, b: 3.1, sr: 1.35, sg: 0.07, sb: 1.75,
  glowa: 9, dlugosc: 190, px: 5, plaszcz: 0.009,
  slad: 0.62, sladR: 28, sladPx: 1, sladMoc: 0.72, wieza: 0.633
};
// Czterolufowa wieża superkapitału: te same pociski, grubsze. `wieza` 1 — model wieży jest w jednostkach okrętu.
const VALKYRIE4 = { ...VALKYRIE, k: 1.35, glowa: 13, dlugosc: 240, px: 6, slad: 0.7, sladR: 34, sladPx: 1.2, wieza: 1 };
const DEIMOS = {
  rodzaj: 'szyna', k: 1.6, r: 4.4, g: 0.62, b: 0.07, sr: 2.1, sg: 0.3, sb: 0.04,
  glowa: 17, dlugosc: 200, px: 7, plaszcz: 0.011,
  slad: 0.74, sladR: 36, sladPx: 1.4, sladMoc: 0.72, wieza: 0
};
const GROT = { ...DEIMOS, k: 1.12, glowa: 12, dlugosc: 170, px: 6, slad: 0.66, sladR: 34, sladPx: 1.2 };
const ROZPRUWACZ = {
  rodzaj: 'proch', k: 0.88, r: 3.7, g: 0.62, b: 0.07, sr: 1.5, sg: 0.24, sb: 0.035,
  glowa: 12, dlugosc: 95, px: 5, plaszcz: 0.012,
  slad: 0.42, sladR: 28, sladPx: 1, sladMoc: 0.6, wieza: 0.5195
};

/** Nastawy przełącznika w grze (F2 „Działa ciężkie”). */
export const NASTAWY_DZIAL = Object.freeze({
  mocne: Object.freeze({ rozmiar: 1, jasnosc: 1, slad: 1 }),
  umiarkowane: Object.freeze({ rozmiar: 0.74, jasnosc: 0.72, slad: 0.72 }),
  dotychczasowe: null
});

const PARY = new Map([
  [profilDziala('yamato'), YAMATO], [profilDziala('valkyrie', 'mars_valkyrie'), VALKYRIE], [profilDziala('valkyrie', 'mars_valkyrie4'), VALKYRIE4],
  [profilDziala('valkyrie', 'mars_deimos'), DEIMOS], [profilDziala('valkyrie', 'mars_grot'), GROT],
  [profilDziala('armata', 'pirate_ripper'), ROZPRUWACZ]
]);
const wyjscie = (u) => { const f = 1 - (u < 1 ? u : 1); return 1 - f * f * f; };
const kwadrat = (v) => (v > 0 ? v * v : 0);

export class DzialaCiezkie {
  /**
   * `fale` — pula fal kulistych w grupie `grupa` albo null, `pxNaJ(x, y, z)` — px ekranu na jednostkę w punkcie sceny,
   * `wysokosc()` — px bufora.
   */
  constructor(partia, { fale = null, grupa = null, pxNaJ = null, wysokosc = null } = {}) {
    this.grupa = grupa;
    this.partia = partia;
    this.fale = fale;
    this.pxNaJ = pxNaJ;
    this.wysokosc = wysokosc;
    this.nastawa = NASTAWY_DZIAL.mocne;
    this._skora = new Float64Array(3);
    this.slady = Array.from({ length: SLADY }, () => ({
      W: null, st: null, zywy: false, zajety: false, k: 1, ziarno: 0, v: 0, L: 0, ostatni: 0, koniec: 0, wiek: 0, klatka: 0,
      x: 0, y: 0, z: 0, dx: 1, dy: 0, dz: 0, ix: 0, iy: 0, iz: 0
    }));
    this.zdarzenia = Array.from({ length: ZDARZENIA }, () => ({
      W: null, traf: false, tarcza: false, pole: 340, maPlat: false, plat: new Float32Array(PLAT_POLA), pelne: false, srodek: false, czas: 0, zycie: 0, k: 1, jasne: 1, sila: 1, ziarno: 0,
      x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 1, vx: 0, vy: 0, vz: 0, n: 0, strugi: new Float32Array(SNOP * 4)
    }));
    this.kontakty = Array.from({ length: KONTAKTY }, () => ({ W: null, czas: -1, x: 0, y: 0, z: 0, uzyty: true }));
    this.reset();
  }

  get wlaczone() { return this.nastawa !== null; }

  /** Wygląd działa ciężkiego dla profilu partii (`profilDziala`) albo undefined. */
  wyglad(profil) { return PARY.get(profil); }

  /** Wartość przełącznika (`NASTAWY_DZIAL`). Zmiana czyści efekty w toku, żeby warianty się nie mieszały. */
  ustaw(nazwa) {
    this.nastawa = nazwa in NASTAWY_DZIAL ? NASTAWY_DZIAL[nazwa] : NASTAWY_DZIAL.mocne;
    this.reset();
  }

  reset() {
    for (const s of this.slady) { s.zajety = s.zywy = false; s.st = null; }
    for (const e of this.zdarzenia) e.W = null;
    for (const c of this.kontakty) { c.czas = -1; c.uzyty = true; }
    this.nastSlad = this.glowa = this.nastKontakt = 0;
    this.nSladow = this.nZdarzen = this.nrKlatki = 0;
    this.fale?.wyczysc();
  }

  // ------------------------------------------------------------------------------------------------- zdarzenia

  _nowe(W, rozmiar, traf, czas, x, y, z, dx, dy, dz, vx, vy, vz, pelne) {
    const e = this.zdarzenia[this.glowa];
    this.glowa = (this.glowa + 1) % ZDARZENIA;
    const l = Math.sqrt(dx * dx + dy * dy + dz * dz);
    e.dx = l > 1e-6 ? dx / l : 0; e.dy = l > 1e-6 ? dy / l : 0; e.dz = l > 1e-6 ? dz / l : 1;
    e.x = x; e.y = y; e.z = z; e.vx = vx; e.vy = vy; e.vz = vz;
    e.W = W; e.traf = traf; e.tarcza = false; e.pelne = pelne; e.czas = czas; e.jasne = e.sila = 1;
    e.k = W.k * (rozmiar === 'Capital' ? 1 : 0.74) * this.nastawa.rozmiar;
    e.ziarno = fxRandom.next();
    return e;
  }

  /** Wylot lufy: (x, y, z) i kierunek w scenie, prędkość strzelca, `lufa` — numer (−1 nieznany), `wieza` — skala mocowania. */
  wylot(W, rozmiar, czas, x, y, z, dx, dy, dz, vx, vy, vz, pelne, lufa, wieza = 0) {
    const e = this._nowe(W, rozmiar, false, czas, x, y, z, dx, dy, dz, vx, vy, vz, pelne);
    // Większa wieża strzela mocniej, ale łagodnie: lufa na Aquili jest 3,6 raza dłuższa niż na Atlasie.
    if (wieza > 0 && W.wieza > 0) e.k *= Math.max(0.75, Math.min(1.3, Math.sqrt(wieza / W.wieza)));
    // Wspólny gaz, fala i światło raz na wieżę: trzy sąsiednie lufy leżą na ekranie co 1–2 px.
    // Rozpruwacz strzela lufami po kolei co 0,12 s, a szyny Deimosa stoją daleko od siebie: tam każda lufa ma własny, trochę mniejszy wystrzał.
    const osobne = W === ROZPRUWACZ || W === DEIMOS;
    e.srodek = lufa < 0 || osobne || lufa === (W === YAMATO ? 1 : 0);
    if (osobne && lufa >= 0) e.k *= 0.86;
    if (W === YAMATO && rozmiar !== 'Capital') e.srodek = lufa <= 0;
    e.zycie = !pelne ? 0.12 : W.rodzaj === 'szyna' ? 0.42 : 0.5;
    e.n = pelne && e.srodek ? 10 : 0;
    if (e.n) snop(e);
  }

  /**
   * Rozbicie pocisku o kadłub (`tarcza` = false) albo o pole. `oderwane` — płyty zerwane tym trafieniem, `pole` —
   * odległość punktu od środka tarczy (przybliżona krzywizna, gdy nie ma płata), `plat` — kształt pola wokół styku
   * (`platPola` z osiami w scenie).
   * Bliskie trafienia jednej salwy wzmacniają pierwszy wybuch, każde kolejne dokłada własny błysk.
   */
  trafienie(W, rozmiar, czas, x, y, z, nx, ny, nz, vx, vy, vz, pelne, tarcza = false, oderwane = 0, pole = 0, plat = null) {
    const c = this.kontakty[this.nastKontakt];
    this.nastKontakt = (this.nastKontakt + 1) % KONTAKTY;
    c.W = W; c.czas = czas; c.x = x; c.y = y; c.z = z; c.uzyty = false;
    const zasieg = 130 * W.k * this.nastawa.rozmiar;
    let obok = 0, wspolny = null;
    for (let i = 0; i < ZDARZENIA; i++) {
      const o = this.zdarzenia[i], t = czas - o.czas;
      if (!o.W || !o.traf || !o.pelne || !(t >= 0) || t > 0.32) continue;
      const a = x - o.x - t * o.vx, b = y - o.y - t * o.vy, d = z - o.z - t * o.vz, d2 = a * a + b * b + d * d;
      if (d2 < 9 * zasieg * zasieg) obok++;
      if (t < 0.07 && o.W === W && o.tarcza === tarcza && d2 < zasieg * zasieg && o.dx * nx + o.dy * ny + o.dz * nz > 0) wspolny = o;
    }
    if (wspolny) {
      wspolny.sila = Math.min(1.45, wspolny.sila + 0.16);
      if (oderwane > 0) wspolny.n = SNOP;
      pelne = false;
    }
    const e = this._nowe(W, rozmiar, true, czas, x, y, z, nx, ny, nz, vx, vy, vz, pelne);
    e.tarcza = tarcza;
    e.pole = Math.max(150, Math.min(900, 1.3 * (pole || 260)));
    e.maPlat = plat !== null;
    if (plat) e.plat.set(plat);
    // Kolejne wybuchy tej samej bitwy w jednym miejscu są ciemniejsze i mniejsze, bo suma świateł zalewała cel bielą.
    e.jasne = 1 / (1 + 0.42 * obok);
    e.k *= Math.max(0.68, 1 / (1 + 0.09 * obok));
    e.zycie = !pelne ? 0.2 : tarcza ? 0.5 : 1.2;
    // Snop losuje od razu wszystkie odłamki. Bez wyrwanej płyty leci ich mniej.
    e.n = !pelne ? 0 : tarcza ? 16 : SNOP;
    if (e.n) snop(e, nx * nx + ny * ny + nz * nz < 1e-6);
    if (e.n === SNOP && !(oderwane > 0)) e.n = 21;
  }

  // ------------------------------------------------------------------------------------------------- lot

  /**
   * Pocisk w tej klatce. (vx, vy, vz) — prędkość względem strzelca, (ix, iy, iz) — odziedziczona, `st` — stały stan pocisku
   * z `WeaponFx` (klucz śladu).
   */
  pocisk(W, rozmiar, czas, x, y, z, vx, vy, vz, wiek, ziarno, st, ix, iy, iz) {
    const v = Math.sqrt(vx * vx + vy * vy + vz * vz);
    if (!(v > 0) || !(wiek > 0)) return;
    const dx = vx / v, dy = vy / v, dz = vz / v, droga = v * wiek;
    const N = this.nastawa, k = W.k * (rozmiar === 'Capital' ? 1 : 0.74);
    const D = this.partia, m = N.jasnosc;
    const r = W.glowa * k * N.rozmiar, a = Math.min(droga, W.dlugosc * k) * 0.5;
    const h = Math.min(droga, Math.max(W.dlugosc * k * 2, v * W.plaszcz)) * 0.5;
    const szyna = W.rodzaj === 'szyna', c = szyna ? a * 0.45 : a;
    // Rozżarzone czoło, za nim płaszcz długości ułamka drogi. Resztę linii niesie ślad. Długi pocisk szynowy ma środek
    // blisko dziobu, inaczej najjaśniejszy punkt jechał za ciemnym końcem linii.
    D._bryla(x - dx * c, y - dy * c, z - dz * c, dx, dy, dz, a, r, RDZEN, W.r * m, W.g * m, W.b * m, W.px * N.rozmiar, wiek, ziarno, 3.4 * m);
    D._bryla(x - dx * h, y - dy * h, z - dz * h, dx, dy, dz, h, r * 0.72, STRUGA, W.r * 0.5 * m, W.g * 0.5 * m, W.b * 0.5 * m,
      W.px * 0.44, wiek, ziarno, szyna ? 1.2 * m : 0.5 * m);
    if (W.rodzaj === 'plazma') {
      const o = r * 1.9;
      D._bryla(x - dx * o, y - dy * o, z - dz * o, dx, dy, dz, r * 3.4, r * 2.1, OGIEN, 0.05 * m, 1.3 * m, 1.7 * m, 0, 0.3, ziarno + wiek * 2.3, 0.6 * m);
    }
    D.swiatla.point(x, -y, W.r, W.g, W.b, 2.2 * m, 260 * k, z);
    // Ślad
    let s = st?.sladC;
    if (!s || !s.zywy || s.st !== st || wiek < s.wiek - COFKA) {
      s = this._nowySlad();
      s.W = W; s.st = st; s.k = k; s.ziarno = ziarno;
      if (st) st.sladC = s;
    }
    s.x = x; s.y = y; s.z = z; s.dx = dx; s.dy = dy; s.dz = dz; s.v = v; s.L = droga; s.wiek = wiek;
    s.ix = ix; s.iy = iy; s.iz = iz; s.ostatni = s.koniec = czas; s.klatka = this.nrKlatki;
  }

  _nowySlad() {
    // Pierścień z pominięciem pocisków w locie. Gdy wszystkie lecą, oddaje najstarszy wpis.
    for (let i = 0; i < SLADY; i++) {
      const s = this.slady[(this.nastSlad + i) % SLADY];
      if (s.zajety && s.zywy) continue;
      this.nastSlad = (this.nastSlad + i + 1) % SLADY;
      s.zajety = s.zywy = true;
      return s;
    }
    const s = this.slady[this.nastSlad];
    this.nastSlad = (this.nastSlad + 1) % SLADY;
    s.zajety = s.zywy = true;
    return s;
  }

  /** Pocisk zniknął: koniec śladu w najbliższym punkcie styku przed czołem albo tam, gdzie był w ostatniej klatce. */
  _zamknij(s, czas) {
    s.zywy = false;
    if (s.st && s.st.sladC === s) s.st.sladC = null;
    s.st = null;
    let naj = null, odl = STYK.obok * STYK.obok, wzdluz = 0;
    for (let i = 0; i < KONTAKTY; i++) {
      const c = this.kontakty[i];
      if (c.uzyty || c.W !== s.W || c.czas < s.ostatni - STYK.przed || c.czas > czas + 0.05) continue;
      const a = c.x - s.x, b = c.y - s.y, d = c.z - s.z, l = a * s.dx + b * s.dy + d * s.dz;
      if (l < -s.v * STYK.za || l > s.v * STYK.przed || l < -s.L) continue;
      const p = a * a + b * b + d * d - l * l;
      if (p < odl) { odl = p; naj = c; wzdluz = l; }
    }
    if (!naj) return;
    naj.uzyty = true;
    s.x += s.dx * wzdluz; s.y += s.dy * wzdluz; s.z += s.dz * wzdluz;
    s.L += wzdluz;
    s.koniec = s.ostatni + wzdluz / s.v;
  }

  /** Strzał z bliska: pocisk powstał i trafił między klatkami, więc migawka go nie pokazała. Ślad z wylotu do styku. */
  _zPrzylozenia() {
    for (let i = 0; i < KONTAKTY; i++) {
      const c = this.kontakty[i];
      if (c.uzyty) continue;
      c.uzyty = true;      // styki pocisków, które było widać, zabrało już `_zamknij` w tej samej klatce
      let naj = null, odl = 60 * 60, L = 0;
      for (let j = 0; j < ZDARZENIA; j++) {
        const e = this.zdarzenia[j];
        if (e.W !== c.W || e.traf || c.czas < e.czas || c.czas - e.czas > 0.07) continue;
        const a = c.x - e.x, b = c.y - e.y, d = c.z - e.z, l = a * e.dx + b * e.dy + d * e.dz;
        const p = a * a + b * b + d * d - l * l;
        if (l > 1 && l < 4500 && p < odl) { odl = p; naj = e; L = l; }
      }
      if (!naj) continue;
      const s = this._nowySlad();
      s.zywy = false; s.st = null; s.W = naj.W; s.k = naj.k / this.nastawa.rozmiar; s.ziarno = naj.ziarno;
      s.x = c.x; s.y = c.y; s.z = c.z; s.dx = naj.dx; s.dy = naj.dy; s.dz = naj.dz;
      s.v = 40000; s.L = L; s.ostatni = s.koniec = c.czas; s.wiek = 0;
      s.ix = naj.vx; s.iy = naj.vy; s.iz = naj.vz;
    }
  }

  // ------------------------------------------------------------------------------------------------- klatka

  /** Raz na klatkę, po pociskach, przed wysłaniem partii. */
  klatka(czas) {
    this.fale?.poczatek();
    this.nSladow = this.nZdarzen = 0;
    if (!this.nastawa) return;
    if (this.grupa) {
      this.grupa.position.set(this.partia.ox, this.partia.oy, 0);
      this.grupa.updateMatrixWorld(true);
    }
    for (let i = 0; i < SLADY; i++) {
      const s = this.slady[i];
      if (!s.zajety) continue;
      if (s.zywy && s.klatka !== this.nrKlatki) this._zamknij(s, czas);
    }
    this.nrKlatki++;
    this._zPrzylozenia();
    for (let i = 0; i < SLADY; i++) if (this.slady[i].zajety) this._slad(this.slady[i], czas);
    // Od najstarszego: dym poprzedniego trafienia nie przygasza świeżego błysku.
    for (let i = 0; i < ZDARZENIA; i++) {
      const e = this.zdarzenia[(this.glowa + i) % ZDARZENIA];
      if (!e.W) continue;
      const t = czas - e.czas;
      if (t >= e.zycie || t < -0.2) { e.W = null; continue; }
      this.nZdarzen++;
      const s = t > 0 ? t : 0, x = e.x + e.vx * t, y = e.y + e.vy * t, z = e.z + e.vz * t;
      if (!e.traf) this._wylot(e, s, x, y, z);
      else if (e.tarcza) this._pole(e, s, x, y, z);
      else this._kadlub(e, s, x, y, z);
    }
  }

  _slad(s, czas) {
    const W = s.W, T = W.slad, wiek = Math.max(0, czas - s.koniec) / T;
    if (wiek >= 1) { s.zajety = s.zywy = false; return; }
    if (!(s.L > 1)) return;
    const N = this.nastawa, m = W.sladMoc * N.slad, t = czas - s.ostatni, a = s.L * 0.5;
    this.nSladow++;
    this.partia._bryla(s.x + s.ix * t - s.dx * a, s.y + s.iy * t - s.dy * a, s.z + s.iz * t - s.dz * a, s.dx, s.dy, s.dz,
      a, W.sladR * s.k * Math.sqrt(N.slad), SLAD, W.sr * m, W.sg * m, W.sb * m, W.sladPx, wiek, s.ziarno, s.L / (s.v * T));
  }

  _refrakcja(x, y, z, R, szer, sila, ziarno) {
    if (!this.fale || !(R > 1) || !(sila > 0.02)) return;
    const H = this.wysokosc ? this.wysokosc() : 1080, px = this.pxNaJ ? this.pxNaJ(x, y, z) : 0.2;
    // Kula większa niż ~3/4 ekranu znaczy, że oko jest przy niej albo w środku.
    const blisko = Math.max(0, Math.min(1, (0.75 - R * px / H) * 4));
    const A = Math.min(sila * H / 1440, 0.085 * R * px) * blisko;
    if (A > 0.08) this.fale.ustaw(x - this.partia.ox, y - this.partia.oy, z, R, szer, A, 0, 0.18, ziarno);
  }

  _wylot(e, t, x, y, z) {
    const D = this.partia, W = e.W, k = e.k, m = this.nastawa.jasnosc, dx = e.dx, dy = e.dy, dz = e.dz, zi = e.ziarno;
    const szyna = W.rodzaj === 'szyna';
    if (!e.pelne) {
      const f = kwadrat(1 - t / 0.12) * m;
      D._bryla(x, y, z, dx, dy, dz, 26 * k, 20 * k, RDZEN, W.r * f, W.g * f, W.b * f, 4, t, zi, 3 * f);
      return;
    }
    // Język plazmy w osi lufy: wystrzela, potem cofa się do wylotu.
    const q = Math.max(0, 1 - t / (szyna ? 0.15 : 0.17));
    if (q > 0) {
      const f = q * q * m, a = k * (szyna ? 34 + 120 * wyjscie(t / 0.05) : 20 + 58 * wyjscie(t / 0.06));
      D._bryla(x + dx * a, y + dy * a, z + dz * a, -dx, -dy, -dz, a, k * (szyna ? 6.5 : 10), STRUGA,
        W.r * f, W.g * f, W.b * f, 2.4, t, zi, 2.8 * f);
    }
    if (!e.srodek) return;
    // Błysk: najpierw biel, po ~2 klatkach barwa.
    const b = Math.max(0, 1 - t / 0.095);
    if (b > 0) {
      const f = b * b * m, r = k * (40 + 30 * (1 - b)), h = k * (szyna ? 10 : 34);
      D._bryla(x + dx * h, y + dy * h, z + dz * h, dx, dy, dz, szyna ? r * 0.55 : r * 1.7, r, RDZEN,
        W.r * 0.8 * f, W.g * 0.8 * f, W.b * 0.8 * f, 8 * this.nastawa.rozmiar, t, zi, 3.6 * f * b);
      D.swiatla.point(x, -y, W.r, W.g, W.b, 9 * f, 520 * k, z);
    }
    // Gaz z lufy: kłęby hamują i stygną, każdy dalszy większy.
    const n = szyna ? 2 : 3, prochowy = W.rodzaj === 'proch';
    for (let i = 0; i < n; i++) {
      const u = (t - i * 0.012) / (0.34 + 0.07 * i);
      if (!(u >= 0) || u >= 1) continue;
      const w = e.strugi[i * 4 + 3], j = i * 4, o = (szyna ? 0.7 : 1) * k;
      const h = o * (22 + 26 * i + (46 + 62 * i) * (1 - Math.exp(-4.5 * u)));
      const r = o * (17 + 5 * i + (20 + 11 * i) * Math.sqrt(u)), bok = r * 0.34 * u, f = m * (prochowy ? 1.15 : 0.9);
      D._bryla(x + dx * h + e.strugi[j] * bok, y + dy * h + e.strugi[j + 1] * bok, z + dz * h + e.strugi[j + 2] * bok, dx, dy, dz,
        r * 1.45, r, OGIEN, W.r * f, W.g * f, W.b * f, 1.5, u, zi + w, 2.6 * m * kwadrat(1 - u * 1.8 < 0 ? 0 : 1 - u * 1.8));
    }
    // Iskry w stożku ~25° wokół osi.
    for (let i = 2; i < e.n; i++) {
      const j = i * 4, w = e.strugi[j + 3], u = t / (0.16 + 0.26 * w);
      if (u >= 1 || t <= 0) continue;
      const sx = dx * 1.9 + e.strugi[j], sy = dy * 1.9 + e.strugi[j + 1], sz = dz * 1.9 + e.strugi[j + 2];
      const l = 1 / Math.sqrt(sx * sx + sy * sy + sz * sz), g = k * 290 * w * (1 - Math.exp(-2.6 * u)), f = kwadrat(1 - u) * m;
      D._bryla(x + sx * l * g, y + sy * l * g, z + sz * l * g, sx * l, sy * l, sz * l, Math.min(g, k * 15 * (1 - u) + 1), k * 1.3, STRUGA,
        (1.4 + W.r) * f, (0.9 + W.g) * f, (0.7 + W.b) * f, 1.05, u, w, 1.2 * f);
    }
    const g = t / 0.2;
    if (g < 1) this._refrakcja(x + dx * 60 * k, y + dy * 60 * k, z + dz * 60 * k, k * (18 + 200 * wyjscie(g)), k * 34, 5.5 * kwadrat(1 - g) * this.nastawa.rozmiar, zi);
  }

  /** Błysk uderzenia i plazma rozlana po powierzchni, wspólne dla kadłuba i pola. */
  _uderzenie(e, t, x, y, z, R, T) {
    const D = this.partia, W = e.W, k = e.k * e.sila, m = this.nastawa.jasnosc * e.jasne, dx = e.dx, dy = e.dy, dz = e.dz;
    const b = Math.max(0, 1 - t / (e.pelne ? 0.1 : 0.075));
    if (b > 0) {
      const f = b * b * this.nastawa.jasnosc * (e.pelne ? 0.4 + 0.6 * e.jasne : 0.55), r = k * (e.pelne ? 54 + 44 * (1 - b) : 30);
      D._bryla(x + dx * r * 0.2, y + dy * r * 0.2, z + dz * r * 0.2, dx, dy, dz, r * 0.8, r, RDZEN, W.r * 0.75 * f, W.g * 0.75 * f, W.b * 0.75 * f,
        (e.pelne ? 9 : 5) * this.nastawa.rozmiar, t, e.ziarno, (e.pelne ? 4.6 : 3) * f * b);
    }
    const u = t / T;
    if (!e.pelne || u >= 1) return;
    const r = R * k * (0.16 + 0.84 * wyjscie(u)), f = (1 - u) * m;
    D._bryla(x + dx * r * 0.09, y + dy * r * 0.09, z + dz * r * 0.09, dx, dy, dz, r * 0.17, r, OGIEN, W.r * f, W.g * f, W.b * f, 0,
      0.1 + 0.8 * u, e.ziarno, 1.8 * f * (1 - u));
  }

  _kadlub(e, t, x, y, z) {
    // Kłęby z dymem przed błyskiem i odłamkami: partia rysuje w kolejności wpisów.
    if (e.pelne) this._ogien(e, t, x, y, z);
    this._uderzenie(e, t, x, y, z, 190, 0.32);
    if (e.pelne) this._metal(e, t, x, y, z);
  }

  _ogien(e, t, x, y, z) {
    const D = this.partia, W = e.W, k = e.k * e.sila, m = this.nastawa.jasnosc * e.jasne, dx = e.dx, dy = e.dy, dz = e.dz, v = e.strugi;
    // Kula ognia odrywa się od poszycia, stygnie i zostawia dym.
    let u = t / 1.15;
    if (u < 1) {
      const p = wyjscie(t / 0.62), h = k * (16 + 74 * p + 30 * u), r = k * (34 + 84 * p + 26 * u), f = m * 1.05;
      D._bryla(x + dx * h, y + dy * h, z + dz * h, dx, dy, dz, r * 0.92, r, DYM, W.r * f, W.g * f, W.b * f, 3, u, e.ziarno, 2.2 * m * kwadrat(1 - u));
      u = Math.min(1, t / 0.62);
      D.swiatla.point(x + dx * h, -(y + dy * h), W.r + 0.5, W.g + 0.12, W.b, 11 * m * kwadrat(1 - u), 760 * k, z + dz * h);
    }
    // Odrzucone kłęby: na przemian płonący metal i plazma pocisku. Płynne przejście turkusu w pomarańcz dawało szarość.
    for (let i = 0; i < 5; i++) {
      const j = i * 4, w = v[j + 3];
      u = (t - 0.012 * i) / (0.72 + 0.42 * w);
      if (!(u > 0) || u >= 1) continue;
      const g = k * w * (30 + 175 * (1 - Math.exp(-5 * u))), r = k * (0.55 + 0.6 * w) * (15 + 40 * Math.sqrt(u)), f = m * 0.9, metal = i % 2 === 0;
      D._bryla(x + v[j] * g, y + v[j + 1] * g, z + v[j + 2] * g, v[j], v[j + 1], v[j + 2], r * 1.25, r, DYM,
        (metal ? 3.4 : W.r) * f, (metal ? 0.78 : W.g) * f, (metal ? 0.07 : W.b) * f, 1.5, u, e.ziarno + w, 1.4 * m * kwadrat(1 - u * 1.4 < 0 ? 0 : 1 - u * 1.4));
    }
  }

  _metal(e, t, x, y, z) {
    const D = this.partia, k = e.k * e.sila, dx = e.dx, dy = e.dy, dz = e.dz, v = e.strugi;
    // Roztopione poszycie: od bieli przez pomarańcz do ciemnej czerwieni.
    for (let i = 5; i < e.n; i++) {
      const j = i * 4, w = v[j + 3];
      const u = t / (0.3 + 0.85 * w * w);
      if (!(u > 0) || u >= 1) continue;
      const g = k * (60 + 360 * w) * (1 - Math.exp(-2.3 * u)), f = (1 - u) * (0.45 + 0.55 * w) * Math.min(1, t * 60) * this.nastawa.jasnosc * (0.45 + 0.55 * e.jasne);
      D._bryla(x + v[j] * g, y + v[j + 1] * g, z + v[j + 2] * g, v[j], v[j + 1], v[j + 2], Math.min(g, k * (4 + 30 * w * (1 - u))), k * 1.9, STRUGA,
        4.4 * f, (3 * (1 - u) * (1 - u) + 0.32) * f, 1.6 * kwadrat(1 - 1.6 * u < 0 ? 0 : 1 - 1.6 * u) * f, 1.35, u, w, 2.2 * f * (1 - u));
    }
    // Rana w poszyciu dogasa najdłużej i jedzie z celem.
    const z1 = Math.exp(-t / 0.42) * (1 - t / e.zycie) * this.nastawa.jasnosc;
    D._bryla(x, y, z, dx, dy, dz, 9 * k, 25 * k, RDZEN, 2.6 * z1, 0.62 * z1, 0.09 * z1, 2.6, t, e.ziarno, 1.1 * z1 * z1);
    const u = t / 0.3;
    if (u < 1) this._refrakcja(x, y, z, k * (24 + 330 * wyjscie(u)), k * 52, 9 * kwadrat(1 - u) * this.nastawa.rozmiar * (0.5 + 0.5 * e.jasne), e.ziarno);
  }

  /** Pole w kierunku stycznym s: do `_skora` trafia [zasięg, a, b], pole leży a·g² + b·g⁴ pod płaszczyzną styczną. */
  _wzdluzPola(e, sx, sy, sz) {
    const o = this._skora, P = e.plat;
    if (!e.maPlat) { o[0] = e.pole * 0.9; o[1] = 0.5 / e.pole; o[2] = 0; return o; }
    const k = Math.atan2(sx * P[3] + sy * P[4] + sz * P[5], sx * P[0] + sy * P[1] + sz * P[2]) / (2 * Math.PI) * AZYMUTY_PLATA;
    const d = Math.floor(k), f = k - d, i = 6 + 3 * ((d + AZYMUTY_PLATA) % AZYMUTY_PLATA), j = 6 + 3 * ((d + 1 + AZYMUTY_PLATA) % AZYMUTY_PLATA);
    for (let n = 0; n < 3; n++) o[n] = P[i + n] + (P[j + n] - P[i + n]) * f;
    o[0] = Math.min(P[i], P[j]);
    return o;
  }

  /** Pole tarczy: pocisk rozlewa się po powierzchni. Bez stopionego metalu i kuli ognia, samo pole rysuje moduł tarcz. */
  _pole(e, t, x, y, z) {
    this._uderzenie(e, t, x, y, z, 96, 0.3);
    if (!e.pelne) return;
    const D = this.partia, W = e.W, k = e.k * e.sila, m = this.nastawa.jasnosc * e.jasne, dx = e.dx, dy = e.dy, dz = e.dz, v = e.strugi;
    let u = t / 0.36;
    if (u < 1) {
      const h = k * 26 * wyjscie(u), r = k * (30 + 44 * wyjscie(u));
      D._bryla(x + dx * h, y + dy * h, z + dz * h, dx, dy, dz, r * 0.6, r, OGIEN, W.r * m, W.g * m, W.b * m, 3, u, e.ziarno + 0.4, 2.6 * m * kwadrat(1 - u));
      D.swiatla.point(x + dx * 40 * k, -(y + dy * 40 * k), W.r, W.g, W.b, 7 * m * kwadrat(1 - u), 620 * k, z + dz * 40 * k);
    }
    // Plazma ślizga się po krzywiźnie pola. Jeden duży płaski krążek wisiał w próżni obok tarczy.
    for (let i = 0; i < 7; i++) {
      const j = i * 4, w = v[j + 3];
      u = t / (0.26 + 0.2 * w);
      if (!(u > 0) || u >= 1) continue;
      const c = v[j] * dx + v[j + 1] * dy + v[j + 2] * dz;
      let sx = v[j] - dx * c, sy = v[j + 1] - dy * c, sz = v[j + 2] - dz * c;
      const l = Math.sqrt(sx * sx + sy * sy + sz * sz);
      if (l < 1e-3) continue;
      sx /= l; sy /= l; sz /= l;
      const S = this._wzdluzPola(e, sx, sy, sz), g = Math.min(S[0], k * (34 + 104 * w) * (1 - Math.exp(-3.2 * u)));
      const q = g * (2 * S[1] + 4 * S[2] * g * g), h = g * g * (S[1] + S[2] * g * g) - 5 * k;
      const r = k * (13 + 24 * Math.sqrt(u)), f = m * 0.85, nl = 1 / Math.sqrt(1 + q * q);
      D._bryla(x + sx * g - dx * h, y + sy * g - dy * h, z + sz * g - dz * h, (dx + sx * q) * nl, (dy + sy * q) * nl, (dz + sz * q) * nl,
        r * 0.42, r, OGIEN, W.r * f, W.g * f, W.b * f, 1.5, 0.08 + 0.86 * u, e.ziarno + w, 1.2 * m * kwadrat(1 - u));
    }
    for (let i = 0; i < e.n; i++) {
      const j = i * 4, w = v[j + 3];
      u = t / (0.2 + 0.28 * w);
      if (!(u > 0) || u >= 1) continue;
      // Kierunek styczny do pola z małym odbiciem na zewnątrz.
      const c = v[j] * dx + v[j + 1] * dy + v[j + 2] * dz;
      let sx = v[j] - dx * c * 0.86, sy = v[j + 1] - dy * c * 0.86, sz = v[j + 2] - dz * c * 0.86;
      const l = 1 / Math.max(1e-4, Math.sqrt(sx * sx + sy * sy + sz * sz));
      sx *= l; sy *= l; sz *= l;
      // Kierunek płata bez składowej odbicia: pole mierzone jest wzdłuż powierzchni.
      const S = this._wzdluzPola(e, sx, sy, sz), g = Math.min(S[0], k * (40 + 190 * w) * (1 - Math.exp(-2.4 * u)));
      const q = g * (2 * S[1] + 4 * S[2] * g * g), h = g * g * (S[1] + S[2] * g * g), f = kwadrat(1 - u) * m;
      const px = x + sx * g - dx * h, py = y + sy * g - dy * h, pz = z + sz * g - dz * h, nl = 1 / Math.sqrt(1 + q * q);
      sx = (sx - dx * q) * nl; sy = (sy - dy * q) * nl; sz = (sz - dz * q) * nl;
      D._bryla(px, py, pz, sx, sy, sz, Math.min(g, k * (3 + 28 * w * (1 - u))), k * 1.7, STRUGA,
        (W.r + 0.7) * f, (W.g + 0.6) * f, (W.b + 0.6) * f, 1.25, u, w, 1.6 * f);
    }
  }
}
