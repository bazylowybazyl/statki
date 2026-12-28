// Demo „okręt na szkielecie z płytami” — STAN PŁYT I CZĘŚCI (bez three i DOM; obraz czyta `poza` i zakres zmian).
//
// Obiekt PRZYPIĘTY: co krok fizyki punkty mocowania w ramie M (`mocowania.js`), a gdy się ruszyły — nowa poza i reszty
// (wygięcie) do bufora `poza` (wiersze R | t, 6 reszt vec4, 3 vec4 łuku w układzie obiektu) i warunek oderwania.
// Zespół, którego węzły odpadły jako osobne ciało silnika, jedzie z nim sam z siebie (punkty mocowania liczą się
// z węzłów, gdziekolwiek są).
// Obiekt WOLNY (oderwany): bryła sztywna w świecie w kształcie z chwili zerwania (reszty zamrożone): środek pw, obrót
// kwaternionem, prędkość z węzłów mocowania w chwili zerwania + kopnięcie z przyczyny, koziołkowanie (prędkość kątowa
// z odkształcenia i z kopnięcia). LOT ANALITYCZNY między zdarzeniami (12-09): stan startowy (chwila t0, środek p0,
// obrót q0, prędkość v, prędkość kątowa ω) — p(t) = p0 + v (t − t0), q(t) = obrót o ω (t − t0) · q0. Ten sam rekord
// (`lot`, 5 × vec4 na obiekt) czyta karta (obraz liczy lot sam, bez wysyłki póz co klatkę); procesor w kroku liczy tylko
// środek i ZDERZENIA (`lotOdlamkow.js`: bryła każdego okrętu, odcinek ruchu względnego, wejście w bryłę) — odbicie albo
// rozbicie drobnego odłamka (stan 3: znika ze snopem iskier na stronie — decyzja użytkownika 12-09) przestawia rekord.
import {
  LUK, MAX_MOC, MIN_PARA, POZA_FLOAT, PRZYCZYNA, PROG_ROZCIAGNIECIA, dopasujPoze, kwatNaMacierz, punktyBiezace, rozciagniecie
} from './mocowania.js';
import { STROJ_LOTU } from './lotOdlamkow.js';
import { Odgiecia } from './odgiecia.js';
import { SzkloPlyt } from './szklo.js';

export { POZA_FLOAT };
/** Rekord lotu na obiekt: [p0 − kotwica, t0 − tBazy], [v, flaga: 0 przypięty / 1 w locie / 2 rozbity], [q0 (w, x, y, z)],
 *  [ω, czas oderwania płyty − tBazy (część bez żaru: −1e6)], [środek obiektu (geometria), rozmiar (cień płyt w locie)]. */
export const LOT_FLOAT = 20;
/** Co ile sekund czas rekordów przesuwa się do nowej bazy (float32 na karcie: t − t0 bez utraty dokładności). */
export const BAZA_CZASU_S = 300;
/** [j.] kotwica rekordów lotu przeskakuje na ramę okrętu dalej niż tyle od niej (float32 na karcie — krok 2, lot daleko). */
export const KOTWICA_ZA_OKRETEM = 4000;
/** [s] tak długo odłamki stłuczonej tafli lecą w obrazie z jej rekordu lotu. */
export const ODLAMKI_SZKLA_S = 14;
export const SPREZYSTOSC = STROJ_LOTU.sprezystosc, TARCIE = STROJ_LOTU.tarcie, OBROT_ZOSTAJE = STROJ_LOTU.obrotZostaje;
/** Kopnięcie oderwanej płyty od kadłuba [j/s] (płyta nie zostaje w miejscu, w którym siedziała) i rozrzut obrotu. */
export const ODSKOK = 6, KOZIOL = 0.35;
/** Rozciągnięcie ponad próg musi trwać tyle kroków z rzędu (fala sprężysta w szkielecie mija, rozdarcie zostaje). */
export const KROKI_ROZCIAGNIECIA = 10;
/** Nastawy oderwania (strojenie z dema i prób): próg rozciągnięcia przy wytrzymałości 1, kroki z rzędu. */
const PROG_RUCHU2 = 0.04 * 0.04;
/** [j.] od tej długości płyta trzymana po obu stronach pęknięcia rozdziera się (`_cialoPlyty`). */
const DLUGI_PAS = 170;
// rozcTwardy (12-09, „płyty rozciągają się zamiast zerwać”): rozciągnięcie mocowań ponad 30% — płyta zrywa się w tym
// kroku (bez czekania krokiRozc), więc nigdy nie rysuje się rozciągnięta ponad ~1,3 ×
export const STROJ_PLYT = { progRozc: PROG_ROZCIAGNIECIA, krokiRozc: KROKI_ROZCIAGNIECIA, zgniot: 0.5, rozcTwardy: 0.3 };
// AGENT: zgniot — wygięcie (największa reszta) ponad ten udział rozmiaru obiektu liczy się jak rozdarcie (zmięta blacha
// nie wisi dalej na mocowaniach; bez progu płyty przy taranie bez stężeń wyginały się o ~100 j.)

const _q = new Float64Array(MAX_MOC * 3), _r = new Float64Array(MAX_MOC * 3), _p = new Float64Array(12);
const _R = new Float64Array(9), _Rw = new Float64Array(9), _v = [0, 0, 0], _c = { top: 0, bot: 0 }, _w = { d: 0, nx: 0, ny: 0, nz: 0 };

export class StanPlyt {
  /**
   * @param M       mocowania (`mocowaniaZJson`)
   * @param o       { P0, stopnie (Int32Array węzłów), masy węzłów, mapa (mapa wysokości w układzie modelu), com,
   *                  klasy: { klasyPancerza, rodzajeCzesci } z plyty.json, los (PRNG 0…1) }
   */
  constructor(M, o) {
    this.M = M; this.n = M.n;
    this.P0 = o.P0; this.stopnie = o.stopnie; this.mapa = o.mapa; this.com = o.com; this.los = o.los;
    // twardość okrętu (rejestr `modele.js`): próg rozciągnięcia i wygięcia mocowań, HP płyt (broń)
    this.twardosc = o.twardosc > 0 ? o.twardosc : 1;
    this._rozcTwardy = STROJ_PLYT.rozcTwardy * Math.min(1, this.twardosc);
    const n = this.n;
    this.czesciami = false;                        // płyta na pęknięciu idzie z częścią, która trzyma większość jej mocowań (`walka/lamanie.js`)
    this.rzazy = null;                             // cięcia gorącą wiązką (`walka/rzaz.js`), od pierwszego strzału superbroni
    this.dziury = null;                            // dziury w płytach (`dziury.js`), od pierwszego krateru na brzegu płyty
    this.stan = new Uint8Array(n);                 // 0 przypięta, 1 wolna, 2 ukryta, 3 rozbita
    this.szklo = SzkloPlyt.dla(M, o.klasy?.obiekty);   // kruche tafle (`szklo.js`) albo null
    this.przyczyna = new Uint8Array(n);
    this.kwat = new Float64Array(n * 4);
    for (let i = 0; i < n; i++) this.kwat[i * 4] = 1;
    this.poza = new Float32Array(n * POZA_FLOAT);
    this.odgiecia = new Odgiecia(o.lustro ? 0 : n, o.aabb, o.trafienia);
    this.zapasPozy = new Float32Array(n);          // promień reszt skóry do testów trafień
    this.ugiecie = new Float32Array(n);            // największa reszta [j.] (miara wygięcia)
    this.przeciazenie = new Uint8Array(n);         // kroki z rzędu ponad progiem rozciągnięcia
    this._czekajace = 0;                           // obiekty ponad progiem, które jeszcze nie odpadły
    this._qOst = new Float64Array(n * MAX_MOC * 3).fill(NaN);
    for (let i = 0; i < n; i++) this._zapiszPoze(i, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0], null);
    // Eksport dopisuje grodzie i moduły na końcu. Zerowa poza tylko w lustrze chowa je w szczelinach
    // do pierwszej wyrwy. W fizyce od początku mają pełną geometrię, mocowania i trafienia.
    this.grodzieOd = n;
    while (this.grodzieOd) {
      const k = M.klasa[this.grodzieOd - 1];
      if (k !== 'grodz' && k !== 'modul') break;
      this.grodzieOd--;
    }
    if (o.lustro) this.poza.fill(0, this.grodzieOd * POZA_FLOAT);
    this.brudLo = 0; this.brudHi = n;               // zakres obiektów do wysłania [lo, hi)
    this.brudne = new Uint8Array(n).fill(1);
    this.brudN = n;
    // HP i pochłanianie z klasy (broń)
    this.hp = new Float64Array(n); this.hpMax = new Float64Array(n); this.pochlanianie = new Float64Array(n);
    const kp = o.klasy?.klasyPancerza || {}, rc = o.klasy?.rodzajeCzesci || {};
    for (let i = 0; i < n; i++) {
      const plyta = M.typ[i] === 0;
      const k = plyta ? kp[M.klasa[i]] : rc[M.klasa[i]];
      const wytrz = M.wytrz[i];
      const grub = plyta && Number.isFinite(k?.grubosc) ? k.grubosc : 2.4;
      // płyta: HP z grubości i wytrzymałości mocowania (pas burtowy 3,2 j. × 1,3 — najtwardszy); część: z masy
      this.hpMax[i] = (plyta ? 70 * grub * wytrz : Math.min(900, 40 + Math.sqrt(M.masa[i]) * 2.2 * wytrz)) * this.twardosc;
      this.hp[i] = this.hpMax[i];
      // pancerz pochłania większość energii trafienia, część systemów mniej (reszta idzie w węzły)
      this.pochlanianie[i] = plyta ? Math.min(0.85, 0.45 + 0.1 * grub) : 0.35;
    }
    // węzeł → udział zerwanych belek (z silnika co krok, gdy coś pękło)
    this.zerwaneWezla = new Float32Array(this.P0.length / 3);
    this.zerwaneWersja = -1;
    // wolne
    this.wolne = [];                                // indeksy obiektów w locie (kolejność oderwania)
    this.wp = new Float64Array(n * 3); this.wq = new Float64Array(n * 4); this.wv = new Float64Array(n * 3); this.ww = new Float64Array(n * 3);
    this.wpPrev = new Float64Array(n * 3); this.wqPrev = new Float64Array(n * 4);
    this.czasOderwania = new Float64Array(n);
    this.zdarzenia = [];                            // oderwania tego kroku: { o, przyczyna, x, y, z (świat), vx, vy, vz }
    this.rozbicia = [];                             // rozbicia drobnych odłamków w tym kroku: { o, x, y, z, nx, ny, nz, hx, hy, hz, vx, vy, vz }
    // lot analityczny: stan startowy (procesor, double) i rekord dla karty (float32, względem kotwicy i bazy czasu)
    this.lotT0 = new Float64Array(n); this.lotP0 = new Float64Array(n * 3); this.lotQ0 = new Float64Array(n * 4);
    this.wodaOd = new Float32Array(o.lustro ? 0 : n);
    this.tOderwania = new Float64Array(n);
    this.powroty = new Uint32Array(n);
    this.odbiciaO = new Uint8Array(n); this.krokOderw = new Int32Array(n).fill(-1); this._krokNr = 0;
    this.lot = new Float32Array(n * LOT_FLOAT);
    this.kotwica = new Float64Array(3); this.kotwicaUst = false; this.tBazy = 0;
    this.lotBrud = new Int32Array(n); this.lotBrudN = 0; this._lotZnak = new Uint8Array(n); this.lotWszystko = false;
    this.licz = { oderwane: 0, odbicia: 0, dopasowania: 0, czasMs: 0, czasMaxMs: 0, kroki: 0, ostMs: 0, msPrzypiete: 0, msLot: 0, msZerwane: 0,
      rozbite: 0, odbiciaOkretow: 0, poruszoneFala: 0 };
    this._hit = { okret: -1, s: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, hx: 0, hy: 0, hz: 0 };
    // AGENT: pola leniwe od razu (stały kształt obiektu — bez deoptymalizacji gorących pętli płyt)
    this._Xpop = null; this._ruch = null; this._rotCache = null; this._rotWer = -1; this._rotFn = null;
    // [s] płyta w locie dłużej niż tyle od ostatniego zdarzenia lotu (oderwanie, odbicie, powrót) przestaje się zderzać — leci już
    // tylko w obrazie (rekord analityczny), rdzeń jej nie liczy. Infinity — zawsze (demo, testy); nowa gra z wnętrznościami
    // ustawia skończony (`wnetrznosci.js` — każda śmierć okrętu dokłada setki płyt, ~10 µs na płytę na krok)
    this.zderzeniaDoS = Infinity;
    this._czasLotu = 0;
    // naprawa w doku (`dok/odbudowa.js`): obiekty w drodze na swoje miejsce (tablica dopiero przy naprawie), wstrzymane odpadanie płyt,
    // liczniki zmian, których nie widać w `licz` (powrót płyty) — migawka wysyła wtedy stan i listę `wolne` od nowa
    this.montaz = null; this.wNaprawie = false; this.wersjaStanu = 0; this.wersjaWolnych = 0;
    this.doTrafien = new Int32Array(n);    // aktywne płyty w kolejności oderwania
  }

  _brud(o) {
    if (this.brudne[o]) return;
    this.brudne[o] = 1; this.brudN++;
    if (o < this.brudLo) this.brudLo = o;
    if (o + 1 > this.brudHi) this.brudHi = o + 1;
  }
  /** Zakres do wysłania [lo, hi) i wyzerowanie (lo ≥ hi — nic). */
  wezBrud(out = null) {
    if (out) { out[0] = this.brudLo; out[1] = this.brudHi; }
    if (this.brudN) this.brudne.fill(0, this.brudLo, this.brudHi);
    this.brudN = 0; this.brudLo = this.n; this.brudHi = 0;
    return out;
  }

  _zapiszPoze(o, p12, reszty18) {
    const b = o * POZA_FLOAT, P = this.poza;
    for (let i = 0; i < 12; i++) P[b + i] = p12[i];
    for (let k = 0; k < MAX_MOC; k++) {
      const q = b + 12 + k * 4;
      if (reszty18) { P[q] = reszty18[k * 3]; P[q + 1] = reszty18[k * 3 + 1]; P[q + 2] = reszty18[k * 3 + 2]; } else { P[q] = P[q + 1] = P[q + 2] = 0; }
      P[q + 3] = 0;
    }
    this.zapasPozy[o] = Math.max(0, this.ugiecie[o]);
    if (this.szklo !== null && this.szklo.jest[o]) { this.szklo.wpisz(P, o); return; }
    if (this.odgiecia.lok[o] >= 0) {
      this.odgiecia.naloz(this, o, b);
    }
  }

  odgnij(o, x, y, z, nx, ny, nz, sila = 1, traf = null) {
    if (this.szklo !== null && this.szklo.jest[o]) { this.szklo.trafienie(this, o, x, y, z, traf); return; }   // szkło się nie gnie, tylko pęka
    this.odgiecia.traf(this, o, o * POZA_FLOAT, x, y, z, nx, ny, nz, sila, traf);
  }

  /**
   * Krok fizyki płyt (po kroku silnika). model — ModelSilnik, X — pozycje węzłów w ramie M, czas [s],
   * zerw — Uint8Array zerwanych belek szkieletu (`stanBelek`), sz — szkielet, nowe — czy w tym kroku coś pękło,
   * taran — bryła taranu albo null, dt.
   */
  krok(model, X, czas, zerw, sz, nowe, taran, dt, spokoj = false, bryly = null) {
    const t0 = performance.now();
    this.zdarzenia.length = 0; this.rozbicia.length = 0; this._krokNr++;
    if (this.odgiecia.nDrga) this.odgiecia.krok(this, dt);
    const M = this.M, n = this.n, P0 = this.P0;
    if (nowe) {
      // udział zerwanych belek każdego węzła
      const zw = this.zerwaneWezla;
      zw.fill(0);
      for (let e = 0; e < sz.a.length; e++) if (zerw[e]) { zw[sz.a[e]]++; zw[sz.b[e]]++; }
      for (let k = 0; k < zw.length; k++) zw[k] = this.stopnie[k] > 0 ? zw[k] / this.stopnie[k] : 0;
    }
    if (spokoj && !nowe && this._czekajace === 0) {
      this._lot(model, taran, dt, czas, bryly);
      const d0 = performance.now() - t0;
      this.licz.czasMs += d0; this.licz.kroki++; this.licz.ostMs = d0;
      return;
    }
    let czekajace = 0;
    const zw = this.zerwaneWezla;
    const zerwanyWezel = (k) => !(X[k * 3] === X[k * 3]) || zw[k] >= 0.34;
    const rotWezla = this._rotWezlaFn(model), podzielony = this.czesciami && model.bodies.length > 1;
    // węzły poruszone od poprzedniego kroku (rama M) — obiekt bez poruszonego węzła nie potrzebuje nowej pozy
    const nW = X.length / 3;
    if (!this._Xpop) { this._Xpop = new Float64Array(X.length).fill(NaN); this._ruch = new Uint8Array(nW); }
    const Xp = this._Xpop, ruchW = this._ruch;
    for (let k = 0; k < nW; k++) {
      const a = X[k * 3], b = Xp[k * 3];
      let r = 0;
      if ((a === a) !== (b === b)) r = 1;
      else if (a === a) {
        const dx = a - b, dy = X[k * 3 + 1] - Xp[k * 3 + 1], dz = X[k * 3 + 2] - Xp[k * 3 + 2];
        // próg ruchu 0,04 j. (12-09): drgania sprężyste całego kadłuba przy zderzeniu ruszały co krok wszystkie płyty
        // o setne części jednostki — niewidoczne, a każda płyta to dopasowanie pozy; Xp trzyma pozycję z ostatniego
        // dopasowania, więc błąd się nie sumuje (najwyżej 0,04 j.)
        if (dx * dx + dy * dy + dz * dz > PROG_RUCHU2) r = 1;
      }
      ruchW[k] = r;
      if (r) { Xp[k * 3] = a; Xp[k * 3 + 1] = X[k * 3 + 1]; Xp[k * 3 + 2] = X[k * 3 + 2]; }
    }
    const tA = performance.now();
    for (let o = 0; o < n; o++) {
      if (this.stan[o] !== 0) continue;
      let ruszony = 0;
      for (let j = 0, nr = M.nRozne[o]; j < nr; j++) ruszony |= ruchW[M.rozne[o * MAX_MOC + j]];
      // WĘZŁY: po zerwaniach — tani test dla wszystkich (bez punktów mocowania)
      if (nowe && !this.wNaprawie) {
        const nr = M.nRozne[o];
        let zr = 0;
        for (let j = 0; j < nr; j++) if (zerwanyWezel(M.rozne[o * MAX_MOC + j])) zr++;
        // nadgryziona płyta trzyma się, dopóki żyje choć jedno mocowanie: inaczej brzeg dziury biegłby po szwach, nie po ranie
        if (zr * 2 > nr && (((this.dziury === null || !this.dziury.nr[o]) && (this.rzazy === null || !this.rzazy.plyta[o])) || this._bezMocowan(o, X))) { this.przeciazenie[o] = 0; this.oderwij(model, o, PRZYCZYNA.WEZLY, 0, 0, 0, czas); continue; }
      }
      if (!ruszony && this.przeciazenie[o] === 0) continue;
      punktyBiezace(M, o, X, P0, rotWezla, _q);
      const cialo = podzielony ? this._cialoPlyty(model, o, _q) : -1;
      const base = o * MAX_MOC * 3;
      let zm = 0;
      const m = M.nMoc[o];
      for (let k = 0; k < m * 3; k++) {
        const a = _q[k], b = this._qOst[base + k];
        if (a === a && b === b) { const d = a - b; zm += d < 0 ? -d : d; } else if ((a === a) !== (b === b)) zm += 1e9;
      }
      if (zm > 1e-3) {
        for (let k = 0; k < m * 3; k++) this._qOst[base + k] = _q[k];
        const Rprior = cialo >= 0 ? (cialo > 0 ? this._rotCache[cialo] : null) : this._priorObiektu(model, o);
        this.ugiecie[o] = dopasujPoze(M, o, _q, this.kwat, Rprior, _p, _r);
        this._zapiszPoze(o, _p, _r);
        // AGENT: UGIĘCIE TYLKO CIAŁA GŁÓWNEGO (12-10): znacznik w wolnym polu pozy (w pierwszej reszty) — płyta przy odciętej
        // części (ciało ≠ główne) nie ugina się postaciami drgań kadłuba (`obraz/partia.js`, `zUgieciem` z wagą)
        this.poza[o * POZA_FLOAT + 15] = Rprior ? 1 : 0;
        this._brud(o);
        this.licz.dopasowania++;
      } else if (this.przeciazenie[o] === 0) continue;
      // w naprawie szkielet prostuje się pasami, więc płyta na granicy pasów bywa rozciągnięta, ale nikt jej nie zrywa
      if (this.wNaprawie) { this.przeciazenie[o] = 0; continue; }
      // ROZCIĄGNIĘCIE (trwałe przez krokiRozc kroków) albo ZGNIOT (wygięcie ponad udział rozmiaru)
      const r = rozciagniecie(M, o, _q);
      if (this.szklo !== null && this.szklo.jest[o]) { this.szklo.sprawdzRame(this, model, o, r, _r, czas); continue; }
      // twardy próg nie rośnie ponad 30% (płyta nie rysuje się rozciągnięta ponad ~1,3 ×), maleje z miękkością
      if (r > this._rozcTwardy) { this.przeciazenie[o] = 0; this.oderwij(model, o, PRZYCZYNA.ROZCIAGNIECIE, 0, 0, 0, czas); continue; }
      const tw = this.twardosc;
      const rozc = r > STROJ_PLYT.progRozc * M.wytrz[o] * tw || this.ugiecie[o] > STROJ_PLYT.zgniot * M.rozmiar[o] * tw;
      if (rozc) {
        if (++this.przeciazenie[o] >= STROJ_PLYT.krokiRozc) this.oderwij(model, o, PRZYCZYNA.ROZCIAGNIECIE, 0, 0, 0, czas);
        else czekajace++;
      } else this.przeciazenie[o] = 0;
    }
    this._czekajace = czekajace;
    const tL = performance.now();
    this._lot(model, taran, dt, czas, bryly);
    this.licz.msPrzypiete = tL - tA; this.licz.msLot = performance.now() - tL; this.licz.msZerwane = tA - t0;
    const dtMs = performance.now() - t0;
    this.licz.czasMs += dtMs; this.licz.kroki++; this.licz.ostMs = dtMs;
    if (dtMs > this.licz.czasMaxMs) this.licz.czasMaxMs = dtMs;
  }

  /**
   * Płyta z mocowaniami w kilku częściach złamanego kadłuba: numer części z większością mocowań, punkty w pozostałych znikają (NaN).
   * Bez tego odjeżdżająca część rozciągała każdą płytę, która sięgała mocowaniem przez pęknięcie, i traciła poszycie: z odłamanej
   * gondoli zostawał goły, czarny środek. Długi pas poszycia (Mars ma je na 480 j.) mocno trzymany po obu stronach rozdziera się i odpada
   * jak dawniej, zamiast sterczeć z odłamu. Płyty przeciętej wiązką to nie dotyczy: jej druga połowa została po drugiej stronie.
   */
  _cialoPlyty(model, o, q) {
    const M = this.M, m = M.nMoc[o], od = o * MAX_MOC;
    let naj = -1, ile = 0, wsz = 0;
    for (let k = 0; k < m; k++) {
      const c = model.indeksCiala(M.wezel[od + k]);
      if (c < 0) continue;
      let n = 0;
      for (let j = 0; j < m; j++) if (model.indeksCiala(M.wezel[od + j]) === c) n++;
      wsz++;
      if (n > ile) { ile = n; naj = c; }
    }
    if (ile < wsz && (M.rozmiar[o] < DLUGI_PAS || ile >= 0.8 * wsz || (this.rzazy !== null && this.rzazy.plyta[o]))) for (let k = 0; k < m; k++) if (model.indeksCiala(M.wezel[od + k]) !== naj) q[k * 3] = q[k * 3 + 1] = q[k * 3 + 2] = NaN;
    return naj;
  }

  /** Wszystkie węzły mocowania płyty zniszczone albo prawie bez belek. */
  _bezMocowan(o, X) {
    const M = this.M, zw = this.zerwaneWezla;
    for (let j = 0, nr = M.nRozne[o]; j < nr; j++) { const k = M.rozne[o * MAX_MOC + j]; if (X[k * 3] === X[k * 3] && zw[k] < 0.85) return false; }
    return true;
  }

  // obrót ciała węzła względem ramy M (ciało główne — null)
  _rotWezlaFn(model) {
    const R0 = model.ramaM.R;
    if (!this._rotCache) { this._rotCache = []; this._rotWer = -1; }
    const cache = this._rotCache;
    cache.length = model.bodies.length;
    for (let bi = 1; bi < model.bodies.length; bi++) {
      const Rb = model.D._refreshRot(model.bodies[bi]);
      let c = cache[bi];
      if (!c) c = cache[bi] = new Float64Array(9);
      // R_rel = R0ᵀ Rb
      for (let r = 0; r < 3; r++) for (let q = 0; q < 3; q++) c[r * 3 + q] = R0[r] * Rb[q] + R0[3 + r] * Rb[3 + q] + R0[6 + r] * Rb[6 + q];
    }
    if (!this._rotFn) this._rotFn = (k) => { const bi = model.indeksCiala(k); return bi > 0 ? cache[bi] : null; };
    return this._rotFn;
  }
  _priorObiektu(model, o) {
    // obrót ciała, które trzyma pierwszy żywy węzeł obiektu (ciało główne — jednostkowy)
    for (let j = 0; j < this.M.nRozne[o]; j++) {
      const k = this.M.rozne[o * MAX_MOC + j];
      const bi = model.indeksCiala(k);
      if (bi < 0) continue;
      return bi > 0 ? this._rotCache[bi] : null;
    }
    return null;
  }

  /**
   * Oderwanie obiektu o: od teraz bryła w locie w kształcie z tej chwili. (kx, ky, kz) — dodatkowe kopnięcie [j/s]
   * w świecie (broń); prędkość z węzłów mocowania (ruch kadłuba w tym punkcie + wgniecenie).
   */
  /**
   * Obiekt UKRYTY (stan 2): bez rysunku (poza zerowa — trójkąty zdegenerowane), bez trafień, bez odrywania i lotu.
   * 12-09: części `czesc__kratownica` (konstrukcja pocięta w komórki 56 × 56 j., nie belka po belce) zastępują bryły
   * belek fizyki — „nie może zostać nic, co wygląda jak konstrukcja, a nią nie jest”.
   */
  ukryj(o) {
    if (this.stan[o] === 2) return;
    this.odgiecia.zdejmij(o);
    this.stan[o] = 2;
    const b = o * POZA_FLOAT, P = this.poza;
    for (let i = 0; i < POZA_FLOAT; i++) P[b + i] = 0;
    this._brud(o);
    const osprzet = this.M.osprzet?.[o];
    if (osprzet) for (let j = 0; j < osprzet.length; j++) {
      if (this.stan[osprzet[j]] === 0) this.ukryj(osprzet[j]);
    }
  }

  oderwij(model, o, przyczyna, kx, ky, kz, czas) {
    if (this.stan[o] !== 0) return false;
    if (this.szklo !== null && this.szklo.jest[o]) return this._stlucz(model, o, przyczyna, kx, ky, kz, czas);
    this.odgiecia.zdejmij(o);
    const M = this.M, b = o * POZA_FLOAT, P = this.poza, rm = model.ramaM;
    this.stan[o] = 1; this.przyczyna[o] = przyczyna; this.czasOderwania[o] = czas;
    // kształt z chwili zerwania, z wygięciem najwyżej STROJ_PLYT.zgniot × rozmiar (skala jednolita reszt)
    {
      let mx = 0;
      for (let k = 0; k < MAX_MOC; k++) { const q = b + 12 + k * 4; mx = Math.max(mx, Math.hypot(P[q], P[q + 1], P[q + 2])); }
      const lim = STROJ_PLYT.zgniot * M.rozmiar[o];
      if (mx > lim) { const sk = lim / mx; for (let k = 0; k < MAX_MOC; k++) { const q = b + 12 + k * 4; P[q] *= sk; P[q + 1] *= sk; P[q + 2] *= sk; } this.ugiecie[o] = lim; }
    }
    // AGENT: ODŁAMEK BEZ ROZCIĄGNIĘCIA (12-10, strażnik rozciągnięć w obrazie, `.tmp/szkielet-opt/rzadki/straz.mjs`):
    // zamrożone reszty odłamka czytają obraz i trafienia (R (v + Σ w r) + t), a kształt z chwili zerwania bywał
    // rozciągnięty do 1,6× (para mocowań: |P_j + r_j − P_i − r_i| / |P_j − P_i|) — płyta przypięta odpada przy 1 + rozcTwardy,
    // ale w kroku taranu węzły skaczą dalej. Reszty skalowane jednolicie tak, żeby żadna para nie przekraczała tej granicy
    // (zgniecenie — skrócenie pary — zostaje). Fizyka bez zmian: lot jest bryłą sztywną ze środka i obrotu.
    przytnijRozciagniecie(M, o, P, b + 12, 1 + STROJ_PLYT.rozcTwardy);
    this._brud(o);
    // poza w ramie M → świat: Rw = Rm · Ro, środek obiektu (M) → świat
    for (let r = 0; r < 3; r++) for (let q = 0; q < 3; q++) _R[r * 3 + q] = P[b + r * 4 + q];
    const Rm = rm.R;
    for (let r = 0; r < 3; r++) for (let q = 0; q < 3; q++) _Rw[r * 3 + q] = Rm[r * 3] * _R[q] + Rm[r * 3 + 1] * _R[3 + q] + Rm[r * 3 + 2] * _R[6 + q];
    const cx = M.srodek[o * 3], cy = M.srodek[o * 3 + 1], cz = M.srodek[o * 3 + 2];
    const mx = _R[0] * cx + _R[1] * cy + _R[2] * cz + P[b + 3];
    const my = _R[3] * cx + _R[4] * cy + _R[5] * cz + P[b + 7];
    const mz = _R[6] * cx + _R[7] * cy + _R[8] * cz + P[b + 11];
    model.zRamy(mx, my, mz, _v);
    this.wp[o * 3] = _v[0]; this.wp[o * 3 + 1] = _v[1]; this.wp[o * 3 + 2] = _v[2];
    // macierz → kwaternion (bez importu: mała wersja)
    macierzNaKwatLok(_Rw, this.wq, o * 4);
    // prędkość: średnia prędkości węzłów mocowania
    let vx = 0, vy = 0, vz = 0, c = 0;
    for (let j = 0; j < M.nRozne[o]; j++) {
      const k = M.rozne[o * MAX_MOC + j];
      if (model.indeksCiala(k) < 0) continue;
      model.predkosc(k, _v); vx += _v[0]; vy += _v[1]; vz += _v[2]; c++;
    }
    if (c) { vx /= c; vy /= c; vz /= c; }
    else { const bd = model.bodies[0]; vx = bd.vel.x; vy = bd.vel.y; vz = bd.vel.z; }
    // odskok od kadłuba: od środka okrętu na zewnątrz (w ramie M → świat) + kopnięcie przyczyny
    let ox = mx, oy = my, oz = mz * 0.5;
    const ol = Math.sqrt(ox * ox + oy * oy + oz * oz) || 1;
    ox /= ol; oy /= ol; oz /= ol;
    const ux = Rm[0] * ox + Rm[1] * oy + Rm[2] * oz, uy = Rm[3] * ox + Rm[4] * oy + Rm[5] * oz, uz = Rm[6] * ox + Rm[7] * oy + Rm[8] * oz;
    const odskok = ODSKOK * (0.6 + 0.8 * this.los());
    this.wv[o * 3] = vx + ux * odskok + kx; this.wv[o * 3 + 1] = vy + uy * odskok + ky; this.wv[o * 3 + 2] = vz + uz * odskok + kz;
    // koziołkowanie: losowa oś, tempo z kopnięcia i rozmiaru (duże płyty obracają się wolniej)
    const kk = Math.sqrt(kx * kx + ky * ky + kz * kz) + odskok;
    const om = KOZIOL * (0.5 + this.los()) * Math.min(3, kk / Math.max(8, M.rozmiar[o] * 0.5));
    let ax = this.los() - 0.5, ay = this.los() - 0.5, az = this.los() - 0.5;
    const al = Math.sqrt(ax * ax + ay * ay + az * az) || 1;
    const bw = model.bodies[0].angVel;
    this.ww[o * 3] = bw.x + ax / al * om; this.ww[o * 3 + 1] = bw.y + ay / al * om; this.ww[o * 3 + 2] = bw.z + az / al * om;
    this.wpPrev[o * 3] = this.wp[o * 3]; this.wpPrev[o * 3 + 1] = this.wp[o * 3 + 1]; this.wpPrev[o * 3 + 2] = this.wp[o * 3 + 2];
    for (let q = 0; q < 4; q++) this.wqPrev[o * 4 + q] = this.wq[o * 4 + q];
    // lot analityczny od chwili oderwania (pierwsze oderwanie ustawia kotwicę rekordów karty — początek ramy okrętu)
    if (!this.kotwicaUst) { this.kotwica[0] = rm.o[0]; this.kotwica[1] = rm.o[1]; this.kotwica[2] = rm.o[2]; this.kotwicaUst = true; this.tBazy = Math.floor(czas / BAZA_CZASU_S) * BAZA_CZASU_S; }
    this.krokOderw[o] = this._krokNr;
    this.tOderwania[o] = czas;
    this.powroty[o] = 0;
    this._kotwicz(o, czas);
    this.wolne.push(o);
    this.licz.oderwane++;
    this.zdarzenia.push({ o, przyczyna, x: this.wp[o * 3], y: this.wp[o * 3 + 1], z: this.wp[o * 3 + 2], vx: this.wv[o * 3], vy: this.wv[o * 3 + 1], vz: this.wv[o * 3 + 2] });
    const osprzet = M.osprzet?.[o];
    if (osprzet) for (let j = 0; j < osprzet.length; j++) {
      this.oderwij(model, osprzet[j], przyczyna, kx, ky, kz, czas);
    }
    return true;
  }

  /**
   * SZKŁO nie odpada, tylko rozpryskuje się w miejscu: stan 3 od razu, a odłamki rysuje strona. Rekord lotu niesie chwilę i pozę
   * tafli w świecie, prędkość ramy z kopnięciem, w miejscu obrotu — punkt, od którego poszły pęknięcia, a we fladze (2…2,5) —
   * ciśnienie za szybą (`szklo.cisnienie`, dopisuje je krok przedziałów). Zdarzenie w `rozbicia` ma `szklo: true`.
   */
  _stlucz(model, o, przyczyna, kx, ky, kz, czas) {
    const M = this.M, S = this.szklo, b = o * POZA_FLOAT, b3 = o * 3, P = this.poza, rm = model.ramaM, Rm = rm.R, N = S.normalna;
    this.stan[o] = 3; this.przyczyna[o] = przyczyna; this.czasOderwania[o] = czas; this.przeciazenie[o] = 0;
    if (S.rysa[o] > 0) S.zarysowane--;
    else S.zarysuj(this, o, 1, S.punkt[b3], S.punkt[b3 + 1], S.punkt[b3 + 2]), S.zarysowane--;
    S.rysa[o] = 1; S.wpisz(P, o); S.stluczone++; this.licz.rozbite++; this._brud(o);
    for (let r = 0; r < 3; r++) for (let q = 0; q < 3; q++) _R[r * 3 + q] = P[b + r * 4 + q];
    for (let r = 0; r < 3; r++) for (let q = 0; q < 3; q++) _Rw[r * 3 + q] = Rm[r * 3] * _R[q] + Rm[r * 3 + 1] * _R[3 + q] + Rm[r * 3 + 2] * _R[6 + q];
    const cx = M.srodek[b3], cy = M.srodek[b3 + 1], cz = M.srodek[b3 + 2];
    model.zRamy(_R[0] * cx + _R[1] * cy + _R[2] * cz + P[b + 3], _R[3] * cx + _R[4] * cy + _R[5] * cz + P[b + 7], _R[6] * cx + _R[7] * cy + _R[8] * cz + P[b + 11], _v);
    const x = this.wp[b3] = _v[0], y = this.wp[b3 + 1] = _v[1], z = this.wp[b3 + 2] = _v[2];
    macierzNaKwatLok(_Rw, this.wq, o * 4);
    let vx = 0, vy = 0, vz = 0, c = 0;
    for (let j = 0; j < M.nRozne[o]; j++) {
      const k = M.rozne[o * MAX_MOC + j];
      if (model.indeksCiala(k) < 0) continue;
      model.predkosc(k, _v); vx += _v[0]; vy += _v[1]; vz += _v[2]; c++;
    }
    if (c) { vx /= c; vy /= c; vz /= c; } else { const v = model.bodies[0].vel; vx = v.x; vy = v.y; vz = v.z; }
    this.wv[b3] = vx + kx; this.wv[b3 + 1] = vy + ky; this.wv[b3 + 2] = vz + kz;
    for (let q = 0; q < 3; q++) this.ww[b3 + q] = S.punkt[b3 + q];
    if (!this.kotwicaUst) { this.kotwica[0] = rm.o[0]; this.kotwica[1] = rm.o[1]; this.kotwica[2] = rm.o[2]; this.kotwicaUst = true; this.tBazy = Math.floor(czas / BAZA_CZASU_S) * BAZA_CZASU_S; }
    this.tOderwania[o] = czas;
    this._kotwicz(o, czas);
    this.rozbicia.push({ o, szklo: true, x, y, z, hx: vx, hy: vy, hz: vz, vx: this.wv[b3], vy: this.wv[b3 + 1], vz: this.wv[b3 + 2],
      nx: _Rw[0] * N[b3] + _Rw[1] * N[b3 + 1] + _Rw[2] * N[b3 + 2], ny: _Rw[3] * N[b3] + _Rw[4] * N[b3 + 1] + _Rw[5] * N[b3 + 2], nz: _Rw[6] * N[b3] + _Rw[7] * N[b3 + 1] + _Rw[8] * N[b3 + 2] });
    return true;
  }

  /** Świeżo stłuczone tafle: ich odłamki lecą z tego samego rekordu, więc idą za nową bazą czasu i kotwicą jak płyty w locie. */
  _odswiezOdlamkiSzkla(t) {
    if (this.szklo === null || !this.szklo.stluczone) return;
    const L = this.szklo.lista;
    for (let i = 0; i < L.length; i++) if (this.stan[L[i]] === 3 && t - this.lotT0[L[i]] < ODLAMKI_SZKLA_S) this._zapiszLot(L[i]);
  }

  /** Stan startowy lotu = bieżący (wp, wq, wv, ww) w chwili t; rekord karty do wysyłki. */
  _kotwicz(o, t) {
    if (this.prog) this.prog[o] = 0;      // zmiana toru — odstęp od okrętów (`_lot`) liczony od nowa
    this.lotT0[o] = t;
    this.wodaOd[o] = 0;
    for (let q = 0; q < 3; q++) this.lotP0[o * 3 + q] = this.wp[o * 3 + q];
    for (let q = 0; q < 4; q++) this.lotQ0[o * 4 + q] = this.wq[o * 4 + q];
    this._zapiszLot(o);
  }
  _zapiszLot(o) {
    const L = this.lot, b = o * LOT_FLOAT, K = this.kotwica, M = this.M;
    L[b] = this.lotP0[o * 3] - K[0]; L[b + 1] = this.lotP0[o * 3 + 1] - K[1]; L[b + 2] = this.lotP0[o * 3 + 2] - K[2]; L[b + 3] = this.lotT0[o] - this.tBazy;
    L[b + 4] = this.wv[o * 3]; L[b + 5] = this.wv[o * 3 + 1]; L[b + 6] = this.wv[o * 3 + 2]; L[b + 7] = this.stan[o] === 1 ? 1 : this.stan[o] === 3 ? 2 + (this.szklo !== null ? 0.5 * this.szklo.cisnienie[o] : 0) : 0;
    for (let q = 0; q < 4; q++) L[b + 8 + q] = this.lotQ0[o * 4 + q];
    L[b + 12] = this.ww[o * 3]; L[b + 13] = this.ww[o * 3 + 1]; L[b + 14] = this.ww[o * 3 + 2];
    L[b + 15] = M.typ[o] === 0 ? this.tOderwania[o] - this.tBazy : -1e6;
    L[b + 16] = M.srodek[o * 3]; L[b + 17] = M.srodek[o * 3 + 1]; L[b + 18] = M.srodek[o * 3 + 2]; L[b + 19] = M.rozmiar[o];
    if (!this._lotZnak[o]) { this._lotZnak[o] = 1; this.lotBrud[this.lotBrudN++] = o; }
  }
  /** Rekordy lotu do wysyłki (obraz): wywołuje f(lista, n, wszystko) i zeruje listę. */
  wezLotBrud(f) {
    f(this.lotBrud, this.lotBrudN, this.lotWszystko);
    for (let i = 0; i < this.lotBrudN; i++) this._lotZnak[this.lotBrud[i]] = 0;
    this.lotBrudN = 0; this.lotWszystko = false;
  }
  /** Środek i obrót obiektu w locie w chwili t (z rekordu startowego) → wp, wq. */
  _wChwili(o, t) {
    const d = t - this.lotT0[o], b3 = o * 3, b4 = o * 4;
    this.wp[b3] = this.lotP0[b3] + this.wv[b3] * d; this.wp[b3 + 1] = this.lotP0[b3 + 1] + this.wv[b3 + 1] * d; this.wp[b3 + 2] = this.lotP0[b3 + 2] + this.wv[b3 + 2] * d;
    obrotZOmega(this.lotQ0, b4, this.ww[b3], this.ww[b3 + 1], this.ww[b3 + 2], d, this.wq, b4);
  }

  // Fala wracająca przecina tor odłamka. Zmienia składową promieniową i obrót tylko raz.
  // Przywrócenie lotu z rekordu działa też na starych płytach bez bieżących zderzeń.
  powrotFali(f, t, dt, r0, r1) {
    const V = this.wv, W = this.ww, P = this.lotP0;
    for (let i = 0; i < this.wolne.length; i++) {
      const o = this.wolne[i];
      if (this.stan[o] !== 1 || (this.montaz !== null && this.montaz[o])) continue;
      if (f.u === 0) this.powroty[o] &= ~f.bit;
      if (this.powroty[o] & f.bit) continue;
      const b = o * 3, wiek = t - this.lotT0[o];
      const x = P[b] - f.x + wiek * V[b], y = P[b + 1] - f.y + wiek * V[b + 1], z = P[b + 2] - f.z + wiek * V[b + 2];
      const d2 = x * x + y * y + z * z;
      if (d2 < r1 * r1 || d2 < 1e-8) continue;
      const h = Math.min(dt, wiek);
      const x0 = x - h * V[b], y0 = y - h * V[b + 1], z0 = z - h * V[b + 2];
      if (x0 * x0 + y0 * y0 + z0 * z0 > r0 * r0) continue;
      this.powroty[o] |= f.bit;
      this._wChwili(o, t);
      const d = Math.sqrt(d2), nx = x / d, ny = y / d, nz = z / d;
      const v = V[b] * nx + V[b + 1] * ny + V[b + 2] * nz;
      const lekkosc = 1 / (1 + this.M.rozmiar[o] / 48);
      // Drobina zawraca, duża płyta przede wszystkim wyhamowuje. W środku impuls słabnie.
      const udzial = lekkosc * Math.min(1, d / (0.18 * f.R));
      const dv = udzial * (Math.min(96, 0.21 * f.R) + 0.88 * Math.min(220, Math.max(0, v)));
      V[b] -= nx * dv; V[b + 1] -= ny * dv; V[b + 2] -= nz * dv;
      // Nierówny chwyt za brzeg, moment prostopadły do promienia, bez losowania w kroku.
      const k = (o & 1 ? 1 : -1) * 2.4 * udzial;
      W[b] += k * (ny - 0.4 * nz); W[b + 1] += k * (0.6 * nz - nx); W[b + 2] += k * (0.4 * nx - 0.6 * ny);
      this._kotwicz(o, t);
      this.licz.poruszoneFala++;
    }
  }

  // lot wolnych do końca kroku (czas + dt) i zderzenia: bryły okrętów (`bryly`, odcinek ruchu względnego), taran
  _lot(model, taran, dt, czas, bryly) {
    const L = this.wolne, n = L.length, t1 = czas + dt, H = this._hit;
    this._czasLotu = t1;
    if (this.kotwicaUst && t1 - this.tBazy > BAZA_CZASU_S) {
      // nowa baza czasu rekordów karty (dokładność float32): wszystkie rekordy od nowa
      this.tBazy += BAZA_CZASU_S;
      for (let i = 0; i < n; i++) if (this.stan[L[i]] === 1) this._zapiszLot(L[i]);
      this._odswiezOdlamkiSzkla(t1);
      this.lotWszystko = true;
    }
    // AGENT (krok 2 — dług FLOAT32, 2026-12-13): KOTWICA ZA OKRĘTEM — rekord karty (p0 − kotwica) i uniform obrazu (rama −
    // kotwica) to float32; okręt, który odleciał od miejsca pierwszego oderwania (lot planeta–planeta: miliony j.), dawał
    // drgania płyt w locie (krok float32 przy 1e6 j. ~0,06 j.). Kotwica przeskakuje na ramę okrętu, rekordy w locie od nowa.
    if (this.kotwicaUst) {
      const o = model.ramaM.o, K = this.kotwica, ax = o[0] - K[0], ay = o[1] - K[1], az = o[2] - K[2];
      if (ax * ax + ay * ay + az * az > KOTWICA_ZA_OKRETEM * KOTWICA_ZA_OKRETEM) {
        K[0] = o[0]; K[1] = o[1]; K[2] = o[2];
        // tylko płyty w locie: `_zapiszLot` wpisuje je na listę zmian (migawka `lotO` / `lot`, obraz — zakresy), nie cała karta
        // (w skoku kotwica przeskakuje co ~2 kroki — `lotWszystko` kopiowało i wysyłało wszystkie rekordy okrętu)
        for (let i = 0; i < n; i++) if (this.stan[L[i]] === 1) this._zapiszLot(L[i]);
        this._odswiezOdlamkiSzkla(t1);
      }
    }
    // próg luzu płyty (`BrylyOkretow.ruch` / `luz`): póki ruch okrętów + droga płyty < próg, zderzenie jest niemożliwe
    if (!this.prog || this.prog.length < this.stan.length) this.prog = new Float64Array(this.stan.length);
    const prog = this.prog, ruch = bryly ? bryly.ruch : 0;
    if (bryly && this._luzWersja !== bryly.wersja) { prog.fill(0); this._luzWersja = bryly.wersja; }
    for (let i = 0; i < n; i++) {
      const o = L[i];
      if (this.stan[o] !== 1) continue;
      if (!this.lotAktywny(o)) continue;
      const b3 = o * 3, b4 = o * 4;
      this.wpPrev[b3] = this.wp[b3]; this.wpPrev[b3 + 1] = this.wp[b3 + 1]; this.wpPrev[b3 + 2] = this.wp[b3 + 2];
      for (let q = 0; q < 4; q++) this.wqPrev[b4 + q] = this.wq[b4 + q];
      this._wChwili(o, t1);
      // krok oderwania: początek odcinka liczony z ramy bieżącej — bez testu (odłam i tak startuje przy kadłubie)
      if (bryly && this.krokOderw[o] !== this._krokNr) {
        const vm = Math.max(Math.abs(this.wv[b3]), Math.abs(this.wv[b3 + 1]), Math.abs(this.wv[b3 + 2])) * 1.0001;
        if (!(ruch + vm * t1 < prog[o])) {
          if (bryly.zderzenie(this.wpPrev[b3], this.wpPrev[b3 + 1], this.wpPrev[b3 + 2], this.wp[b3], this.wp[b3 + 1], this.wp[b3 + 2], H)) {
            this._zderzenie(o, H, t1);
            prog[o] = 0;
            if (this.stan[o] !== 1) continue;
          } else prog[o] = bryly.luz > 1 ? bryly.luz - 0.5 + ruch + vm * t1 : 0;
        }
      }
      if (taran && taran.aktywny && taran.wnikniecie(this.wp[b3], this.wp[b3 + 1], this.wp[b3 + 2], _w)) this._odbijOdTaranu(taran, o, _w, t1);
    }
  }

  /** Zderzenie z bryłą okrętu (`lotOdlamkow.js`): drobny i szybki (albo po kilku odbiciach) — rozbicie, inaczej odbicie. */
  _zderzenie(o, H, t) {
    const b3 = o * 3, S = STROJ_LOTU;
    const ux = this.wv[b3] - H.hx, uy = this.wv[b3 + 1] - H.hy, uz = this.wv[b3 + 2] - H.hz;
    const vn = ux * H.nx + uy * H.ny + uz * H.nz;
    this.wp[b3] = H.x; this.wp[b3 + 1] = H.y; this.wp[b3 + 2] = H.z;
    this.licz.odbiciaOkretow++;
    const liczone = -vn > S.vOdbiciaLiczonego;
    if (this.M.rozmiar[o] < S.drobny && (-vn > S.vRozbicia || (liczone && this.odbiciaO[o] + 1 >= S.odbiciaDoRozbicia))) {
      this.stan[o] = 3; this.licz.rozbite++;
      // Po rozbiciu ostatniego egzemplarza model zwalnia gęste trójkąty.
      const luk = o * POZA_FLOAT + LUK + 3;
      if (this.poza[luk]) { this.poza[luk] = 0; this._brud(o); }
      this.rozbicia.push({ o, x: H.x, y: H.y, z: H.z, nx: H.nx, ny: H.ny, nz: H.nz, hx: H.hx, hy: H.hy, hz: H.hz, vx: this.wv[b3], vy: this.wv[b3 + 1], vz: this.wv[b3 + 2] });
      this._zapiszLot(o);
      return;
    }
    if (liczone && this.odbiciaO[o] < 255) this.odbiciaO[o]++;
    if (vn < 0) {
      this._odbij(o, H.nx, H.ny, H.nz, H.hx, H.hy, H.hz);
      // uderzenie dokłada koziołkowania (losowa oś, tempo z prędkości normalnej i rozmiaru)
      const sp = Math.min(2, -vn / Math.max(8, this.M.rozmiar[o])) * 0.5;
      this.ww[b3] += (this.los() - 0.5) * sp; this.ww[b3 + 1] += (this.los() - 0.5) * sp; this.ww[b3 + 2] += (this.los() - 0.5) * sp;
    }
    this._kotwicz(o, t);
  }
  _odbijOdTaranu(T, o, w, t) {
    const b3 = o * 3;
    T.predkoscPunktu(this.wp[b3], this.wp[b3 + 1], _v);
    this._odbij(o, w.nx, w.ny, w.nz, _v[0], _v[1], _v[2]);
    this.wp[b3] += w.nx * w.d; this.wp[b3 + 1] += w.ny * w.d; this.wp[b3 + 2] += w.nz * w.d;
    this._kotwicz(o, t);
  }
  _odbij(o, nx, ny, nz, hx, hy, hz) {
    const b3 = o * 3;
    const ux = this.wv[b3] - hx, uy = this.wv[b3 + 1] - hy, uz = this.wv[b3 + 2] - hz;
    const vn = ux * nx + uy * ny + uz * nz;
    if (vn >= 0) return;
    const tx = ux - vn * nx, ty = uy - vn * ny, tz = uz - vn * nz;
    const k = 1 - TARCIE, e = -SPREZYSTOSC * vn;
    this.wv[b3] = hx + tx * k + nx * e; this.wv[b3 + 1] = hy + ty * k + ny * e; this.wv[b3 + 2] = hz + tz * k + nz * e;
    this.ww[b3] *= OBROT_ZOSTAJE; this.ww[b3 + 1] *= OBROT_ZOSTAJE; this.ww[b3 + 2] *= OBROT_ZOSTAJE;
    this.licz.odbicia++;
  }

  /** Kopnięcie obiektu w locie (trafienie bronią) w chwili `czas`: pęd / masa + obrót; nowy stan startowy lotu. */
  kopnijWolny(o, jx, jy, jz, czas = null) {
    if (this.stan[o] !== 1) return;
    const m = this.M.masa[o] * 0.6, b3 = o * 3;
    if (czas !== null) this._wChwili(o, czas);
    this.wv[b3] += jx / m; this.wv[b3 + 1] += jy / m; this.wv[b3 + 2] += jz / m;
    const s = Math.min(2, Math.sqrt(jx * jx + jy * jy + jz * jz) / m / Math.max(8, this.M.rozmiar[o]));
    this.ww[b3] += (this.los() - 0.5) * s; this.ww[b3 + 1] += (this.los() - 0.5) * s; this.ww[b3 + 2] += (this.los() - 0.5) * s;
    this._kotwicz(o, czas !== null ? czas : this.lotT0[o]);
  }

  // Po upływie limitu wp i wq są zamrożone. Ponowne zakotwiczenie (np. fala) odnawia lotT0.
  lotAktywny(o) { return this._czasLotu - this.lotT0[o] <= this.zderzeniaDoS && (this.montaz === null || !this.montaz[o]); }

  /** Pozy dla trafień bronią w ramie M. Zwraca długość listy doTrafien. */
  pozyWolnychDoPromienia(model) {
    const L = this.wolne, P = this.poza, M = this.M, rm = model.ramaM, Rm = rm.R, pm = rm.pos, sh = rm.sh;
    const aktywne = this.doTrafien;
    let n = 0;
    for (let i = 0; i < L.length; i++) {
      const o = L[i];
      if (this.stan[o] !== 1 || !this.lotAktywny(o)) continue;
      aktywne[n++] = o;
      const b3 = o * 3, b4 = o * 4;
      kwatNaMacierz(this.wq, b4, _Rw);
      for (let r = 0; r < 3; r++) for (let q = 0; q < 3; q++) _R[r * 3 + q] = Rm[r] * _Rw[q] + Rm[3 + r] * _Rw[3 + q] + Rm[6 + r] * _Rw[6 + q];
      const dx = this.wp[b3] - pm[0], dy = this.wp[b3 + 1] - pm[1], dz = this.wp[b3 + 2] - pm[2];
      const cx = M.srodek[b3], cy = M.srodek[b3 + 1], cz = M.srodek[b3 + 2], b = o * POZA_FLOAT;
      for (let r = 0; r < 3; r++) {
        const t = Rm[r] * dx + Rm[3 + r] * dy + Rm[6 + r] * dz - sh[r] - (_R[r * 3] * cx + _R[r * 3 + 1] * cy + _R[r * 3 + 2] * cz);
        P[b + r * 4] = _R[r * 3]; P[b + r * 4 + 1] = _R[r * 3 + 1]; P[b + r * 4 + 2] = _R[r * 3 + 2]; P[b + r * 4 + 3] = t;
      }
    }
    return n;
  }

  /** Pęd obiektów w locie (masy względne z plyty.json — tylko do opisu). */
  wLocie() { return this.wolne.length - this.licz.rozbite; }
}

/** q ← obrót o kąt |ω|·d wokół osi ω (świat) · q0 (kwaterniony w, x, y, z). */
export function obrotZOmega(q0, o0, wx, wy, wz, d, out, o1) {
  const wl = Math.sqrt(wx * wx + wy * wy + wz * wz), a = 0.5 * wl * d;
  const c = Math.cos(a), s = wl > 1e-12 ? Math.sin(a) / wl : 0.5 * d;
  const dw = c, dx = wx * s, dy = wy * s, dz = wz * s;
  const bw = q0[o0], bx = q0[o0 + 1], by = q0[o0 + 2], bz = q0[o0 + 3];
  let w = dw * bw - dx * bx - dy * by - dz * bz;
  let x = dw * bx + bw * dx + (dy * bz - dz * by);
  let y = dw * by + bw * dy + (dz * bx - dx * bz);
  let z = dw * bz + bw * dz + (dx * by - dy * bx);
  const l = Math.sqrt(w * w + x * x + y * y + z * z) || 1;
  out[o1] = w / l; out[o1 + 1] = x / l; out[o1 + 2] = y / l; out[o1 + 3] = z / l;
}

function macierzNaKwatLok(R, q, o) {
  const tr = R[0] + R[4] + R[8];
  let w, x, y, z;
  if (tr > 0) { const s = Math.sqrt(tr + 1) * 2; w = 0.25 * s; x = (R[7] - R[5]) / s; y = (R[2] - R[6]) / s; z = (R[3] - R[1]) / s; }
  else if (R[0] > R[4] && R[0] > R[8]) { const s = Math.sqrt(1 + R[0] - R[4] - R[8]) * 2; w = (R[7] - R[5]) / s; x = 0.25 * s; y = (R[1] + R[3]) / s; z = (R[2] + R[6]) / s; }
  else if (R[4] > R[8]) { const s = Math.sqrt(1 + R[4] - R[0] - R[8]) * 2; w = (R[2] - R[6]) / s; x = (R[1] + R[3]) / s; y = 0.25 * s; z = (R[5] + R[7]) / s; }
  else { const s = Math.sqrt(1 + R[8] - R[0] - R[4]) * 2; w = (R[3] - R[1]) / s; x = (R[2] + R[6]) / s; y = (R[5] + R[7]) / s; z = 0.25 * s; }
  const l = Math.sqrt(w * w + x * x + y * y + z * z) || 1;
  q[o] = w / l; q[o + 1] = x / l; q[o + 2] = y / l; q[o + 3] = z / l;
}

/** q ← q + ½ (0, ω) q · dt (ω w świecie), normalizacja. */
export function calkujKwat(q, o, wx, wy, wz, dt) {
  const qw = q[o], qx = q[o + 1], qy = q[o + 2], qz = q[o + 3], h = 0.5 * dt;
  const nw = qw + h * (-wx * qx - wy * qy - wz * qz);
  const nx = qx + h * (wx * qw + wy * qz - wz * qy);
  const ny = qy + h * (-wx * qz + wy * qw + wz * qx);
  const nz = qz + h * (wx * qy - wy * qx + wz * qw);
  const l = Math.sqrt(nw * nw + nx * nx + ny * ny + nz * nz) || 1;
  q[o] = nw / l; q[o + 1] = nx / l; q[o + 2] = ny / l; q[o + 3] = nz / l;
}

/**
 * Jednolite skalowanie reszt obiektu o (P od `off`, co 4 liczby: r_k) tak, żeby kształt przy punktach mocowania
 * (P_k + r_k) nie rozciągał żadnej pary (rest ≥ MIN_PARA) ponad `lim` × długość spoczynkową. Zwraca użytą skalę (1 — bez zmian).
 */
export function przytnijRozciagniecie(M, o, P, off, lim) {
  const m = M.nMoc[o], Pk = M.punkt, pb = o * MAX_MOC * 3;
  let s = 1;
  for (let i = 0; i < m; i++) for (let j = i + 1; j < m; j++) {
    const ax = Pk[pb + j * 3] - Pk[pb + i * 3], ay = Pk[pb + j * 3 + 1] - Pk[pb + i * 3 + 1], az = Pk[pb + j * 3 + 2] - Pk[pb + i * 3 + 2];
    const aa = ax * ax + ay * ay + az * az;
    if (aa < MIN_PARA * MIN_PARA) continue;
    const qi = off + i * 4, qj = off + j * 4;
    const dx = P[qj] - P[qi], dy = P[qj + 1] - P[qi + 1], dz = P[qj + 2] - P[qi + 2];
    const L2 = lim * lim * aa, ex = ax + dx, ey = ay + dy, ez = az + dz;
    if (ex * ex + ey * ey + ez * ez <= L2) continue;
    // |a + t d|² = L² → t > 0 (w t = 0: |a|² < L²)
    const A = dx * dx + dy * dy + dz * dz, B = 2 * (ax * dx + ay * dy + az * dz), C = aa - L2;
    const t = (-B + Math.sqrt(Math.max(0, B * B - 4 * A * C))) / (2 * A);
    if (t < s) s = Math.max(0, t);
  }
  if (s < 1) for (let k = 0; k < MAX_MOC; k++) { const q = off + k * 4; P[q] *= s; P[q + 1] *= s; P[q + 2] *= s; }
  return s;
}
