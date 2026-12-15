// NOWA GRA (krok 3 planu `docs/PLAN-nowa-gra-3d.md`) — WALKA W RDZENIU: wieże każdego okrętu i pociski jako byty świata
// (moduł czysty: bez three, DOM i okna; liczony w workerze fizyki razem z `ScenaSzkieletu`).
//
// WIEŻE (cecha KAŻDEGO okrętu — `gniazda.js`): stoją na obiektach płyt, mocowanie = poza obiektu (rama M) × rama M okrętu
// (pełny obrót: przechył, pochylenie i kurs kadłuba), wieża dolna do góry nogami. Kurs i pochylenie lufy w układzie
// mocowania, obrót ograniczony szybkością z karty, pochylenie zakresem modelu. Cel okrętu (`celuj`): punkt świata albo
// punkt w ramie M innego okrętu (jedzie z nim) — celowanie z wyprzedzeniem (`wyprzedzenie`, prędkość względna). Ogień
// grupami (`ogien(okret, grupa, trzymaj)`): wieża grupy strzela, gdy ma przeładowane, lufa patrzy w cel (błąd <
// `progCelowania`) i linia od wylotu do celu nie idzie przez własny kadłub (`liniaPrzezKadlub` na mapie modelu). Wieża
// ginie z obiektem (oderwany, rozbity, na odciętej części) — nie celuje i nie strzela.
//
// POCISKI (pula w tablicach typowanych, krok 60 Hz po kroku fizyki okrętów): prędkość broni wzdłuż lufy (+ rozrzut)
// + 100% prędkości punktu wylotu (ciało + ω × r) — dziedziczenie prędkości; lot prosty w 3D (rakiety — `rakietyLot.js` bez
// grawitacji i gruntu, cel jedzie z okrętem). Trafienie: odcinek kroku w RUCHU WZGLĘDNYM każdego okrętu (początek w ramie
// z początku kroku, koniec — z końca) → pudło okrętu (wszystkie ciała) → siatka trafień (`trafienia.js`) → promień o
// długości odcinka w płyty i belki; najbliższe trafienie wśród okrętów — także WŁASNY okręt (bez mocowania własnej wieży
// przez `WALKA.wykluczS` s). Prawo trafienia jak strzał dema (`ScenaSzkieletu._trafienie`: `strzal` + `belkiStrzalu`).
// Wiązki (rodzaj 2) — promień natychmiast do zasięgu.
// AUTOMAT (kierowanie ogniem gracza, `automat.js`): grupa na automacie (`autoGrup`) — każda wieża wybiera cel sama (cele
// wskazane `celeWskazane` w kolejności listy, bez nich najbliższy wróg) i strzela tą samą drogą co spust ręczny i NPC;
// salwa rakiet w cele (`salwaRakiet`) — wyrzutnie dzielone między cele, każda leci w swój.
//
// ZDARZENIA kroku (dla obrazu, migawka `migawkaWalki.js`): strzały (wylot, kierunek, prędkość strzelca, broń, okręt,
// wieża, koniec wiązki) i trafienia (punkt, normalna, prędkość celu, broń, okręt, oderwane płyty, rodzaj).
// Losowość — `prng` sceny (ziarno stałe), deterministyczna w workerze.
//
// TARCZE (`../tarcze/`): okręt z tarczą (`TARCZE_MODELI`) ma `ok.tarcza` (leniwie, jak wieże); krok tarcz przed lotem
// pocisków (`sc.tarczeWl` — przełącznik „Tarcze”; wrak pola nie ma). W `_zderzenie` odcinek w ramie M (ten sam ruch
// względny co kadłub) najpierw w POLE (`wejscieOdcinka` — początek odcinka wewnątrz pola nie wchodzi: pocisk z własnego
// pola, po przelocie przez dziurę); wejście poza dziurą zatrzymuje pocisk, rakietę albo wiązkę na polu (zdarzenie
// `ZD_TARCZA`, obrażenia do HP tarczy, energia do przebicia), kadłub tego okrętu się nie liczy.
import { MASTER_WEAPONS, shieldImpactClass } from '../../data/weapons.js';
import { TarczaOkretu, tarczaModelu, KLASA_TARCZY } from '../tarcze/tarcza.js';
import { wejscieOdcinka, wejscieOdcinkaT, normalnaPola } from '../tarcze/ksztalt.js';
import { bronOkretu, RODZAJ, RODZINY_WIEZ, GRUPY, lotBroni, nastawyWalki } from './bronie.js';
import { wiezeModelu } from './gniazda.js';
import { SiatkaTrafien, promienOdcinka } from './trafienia.js';
import { parametryRakiety, stanRakiety, wystrzel, krokRakiety } from './rakietyLot.js';
import { wyprzedzenieT, liniaOgniaZajeta } from './celowanie.js';
import { AUTOMAT, wybierzCelWiezy, wskazanyWazny, wrogAutomatu, celeSalwy, punktSrodkaKadluba } from './automat.js';
import { POZA_FLOAT } from '../plyty/plyty.js';
import { MAX_MOC } from '../plyty/mocowania.js';
import { prng, DT } from '../stale.js';
import { wrogie, STRONY } from '../ai/strony.js';

export const WALKA = Object.freeze({
  maksPociskow: 4096, maksRakiet: 512, maksZdarzen: 1024,
  progCelowania: 0.04,       // [rad] |Δ kursu| + |Δ pochylenia| — wieża strzela
  // czas życia pocisku i rakiety, zasięg po mnożniku nowej gry — `lotBroni` (`bronie.js`, nastawy `Walka.nastawy`)
  wykluczS: 0.12,            // [s] mocowanie własnej wieży nie łapie pocisku tuż po wylocie
  rozrzutPrzeladowania: 0.06 // przeładowanie × (1 ± tyle) — wieże okrętu nie strzelają w tej samej klatce
});

/** Indeks broni w migawce (stała kolejność kart gry). */
export const ID_BRONI = Object.freeze(Object.keys(MASTER_WEAPONS));
const INDEKS_BRONI = new Map(ID_BRONI.map((id, i) => [id, i]));
export const indeksBroni = (id) => INDEKS_BRONI.get(id) ?? -1;

/** Rozmiary rekordów zdarzeń (Float64Array). */
export const ZD_STRZAL = 15;    // wylot 3, kierunek 3, prędkość strzelca 3, broń, okręt, wieża, koniec wiązki 3 (NaN)
export const ZD_TRAF = 14;      // punkt 3, normalna 3, prędkość celu 3, broń, okręt, oderwane, rodzaj, strzelec
/**
 * Trafienie w POLE (16 liczb): okręt, punkt ramy M 3, normalna ramy M 3, obrażenia, klasa (`KLASA_TARCZY`), rodzaj, broń,
 * punkt świata 3, HP tarczy po trafieniu (udział 0…1), strzelec.
 */
export const ZD_TARCZA = 16;
/** Klasa trafienia tarczy na indeks broni (`shieldImpactClass` karty — „special” tylko ciężki wolny strzał). */
const KLASA_BRONI = Object.freeze(ID_BRONI.map((id) => KLASA_TARCZY[shieldImpactClass(id)] ?? KLASA_TARCZY.main));
/**
 * Klasa trafienia tarczy broni TESTOWEJ sceny (`BRONIE` dema: `strzelSwiat`, F7) — z karty broni, którą udaje (ta sama
 * reguła `shieldImpactClass` co wieże): lekka = Tempest Mk II, ciężka = Yamato L Atlasa, rakieta = Cruise Missile Rack.
 */
export const KLASA_BRONI_TESTOWEJ = Object.freeze({
  lekka: KLASA_TARCZY[shieldImpactClass('railgun_mk2')] ?? KLASA_TARCZY.main,
  ciezka: KLASA_TARCZY[shieldImpactClass('special_yamato_l')] ?? KLASA_TARCZY.main,
  rakieta: KLASA_TARCZY[shieldImpactClass('missile_rack')] ?? KLASA_TARCZY.main
});

const TWO_PI = Math.PI * 2;

/** Broń gracza zablokowana przez napęd: duch (skok, rampa, hipercruise) albo warp poza spoczynkiem (ładowanie). */
export function blokadaNapedu(n) {
  if (!n) return false;
  if (n.wyj && n.wyj.duch) return true;
  return !!(n.warp && n.warp.state && n.warp.state !== 'idle');
}
const zawin = (a) => { a %= TWO_PI; if (a > Math.PI) a -= TWO_PI; else if (a < -Math.PI) a += TWO_PI; return a; };

/** Stan wież jednego okrętu (rdzeń; lustro trzyma te same tablice z migawki). */
export class WiezeOkretu {
  constructor(ok) {
    this.ok = ok;
    this.def = wiezeModelu(ok.d);
    const n = this.n = this.def.length;
    this.yaw = new Float32Array(n); this.pitch = new Float32Array(n);
    this.przel = new Float32Array(n);          // przeładowanie pozostałe [s]
    this.salwa = new Uint8Array(n); this.salwaT = new Float32Array(n);
    this.zyje = new Uint8Array(n).fill(1);
    this.blad = new Float32Array(n).fill(9);   // błąd celowania [rad]
    this.bron = this.def.map((w) => bronOkretu(w.bron));
    for (let i = 0; i < n; i++) this.yaw[i] = this.def[i].yaw0;
    // cel okrętu: 0 brak, 1 punkt świata (x, y, z), 2 okręt `celId` + punkt w jego ramie M (x, y, z)
    this.cel = { tryb: 0, x: 0, y: 0, z: 0, celId: -1 };
    this.ogien = new Uint8Array(8);           // grupa → trzymany spust
    this.tylkoWZasiegu = false;                // AI (krok 5): wieża strzela tylko na cel w swoim zasięgu
    // AUTOMAT (`automat.js`): grupy na automacie, cele wskazane (id w kolejności), cel automatu i salwy rakiet na wieżę
    this.auto = new Uint8Array(8); this.autoMaska = 0;
    this.wsk = new Int32Array(AUTOMAT.maksWskazanych); this.nWsk = 0;
    this.celA = new Int32Array(n).fill(-1); this.celL = new Float64Array(n * 3); this.celT = new Float32Array(n); this.celNowy = new Uint8Array(n);
    this.rakC = new Int32Array(n).fill(-1); this.rakL = new Float64Array(n * 3);
    this.salwaNr = 0; this.salwaCele = 0; this.salwaWyrz = 0;   // ostatnia salwa w cele: numer, cele (−1 blokada), wyrzutnie
    this.siatka = null;                        // siatka trafień (rdzeń, leniwie)
    this.poprz = { pos: new Float64Array(3), R: new Float64Array(9), sh: new Float64Array(3), ok: false };
    this.obrys = new Float64Array(6);
  }
  /** Rama M z końca kroku → początek odcinków ruchu względnego w następnym. */
  zapiszRame() {
    const r = this.ok.model.ramaM, p = this.poprz;
    for (let q = 0; q < 3; q++) { p.pos[q] = r.pos[q]; p.sh[q] = r.sh[q]; }
    for (let q = 0; q < 9; q++) p.R[q] = r.R[q];
    p.ok = true;
  }
}

const _M = new Float64Array(9), _P = new Float64Array(3), _a = new Float64Array(4), _q0 = new Float64Array(3), _q1 = new Float64Array(3), _v = [0, 0, 0];
const _qr = new Float64Array(3), _tq = new Float64Array(3), _yp = new Float64Array(2);
const _wy = new Float64Array(3), _kd = new Float64Array(3), _cel = new Float64Array(3), _ca = new Float64Array(3), _celLok = new Float64Array(3), _wE = new Float64Array(7);
const _tp = new Float64Array(3), _tn = [0, 0, 0], _seg = new Float64Array(7);

/**
 * Rama wieży i w świecie: czop → P (3), osie wieży (kolumny: przód, lewo, góra) → M (3×3 wierszami). Mocowanie: poza
 * obiektu `def.o` (rama M) i rama M okrętu; wieża dolna — obrót o 180° wokół osi przód.
 */
export function ramaWiezy(ok, w, P = _P, M = _M) {
  const rm = ok.model.ramaM, Rm = rm.R, A = ok.stan.poza, b = w.o * POZA_FLOAT;
  const p = w.p;
  // czop w ramie M: Ro p + to
  const qx = A[b] * p[0] + A[b + 1] * p[1] + A[b + 2] * p[2] + A[b + 3];
  const qy = A[b + 4] * p[0] + A[b + 5] * p[1] + A[b + 6] * p[2] + A[b + 7];
  const qz = A[b + 8] * p[0] + A[b + 9] * p[1] + A[b + 10] * p[2] + A[b + 11];
  _qr[0] = qx; _qr[1] = qy; _qr[2] = qz;
  ok.model.zRamyT(_qr, 0, P);
  // osie: Rm · Ro · B, B = diag(1, g, g)
  const g = w.gora;
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
    const s = Rm[r * 3] * A[b + c] + Rm[r * 3 + 1] * A[b + 4 + c] + Rm[r * 3 + 2] * A[b + 8 + c];
    M[r * 3 + c] = c === 0 ? s : s * g;
  }
  return P;
}

/**
 * Wylot lufy k wieży (świat) i kierunek lufy przy kursie yaw i pochyleniu pitch (układ wieży): z ramy (P, M) i układu
 * modelu (`RODZINY_WIEZ`, × skala). Wyrzutnia bez modelu (komora Atlasa) — wylot nad czopem, kierunek „góra” mocowania.
 */
export function wylotLufy(w, yaw, pitch, k, P, M, outP, outD) {
  _ypW[0] = yaw; _ypW[1] = pitch;
  return wylotLufyT(w, _ypW, k, P, M, outP, outD);
}
const _ypW = new Float64Array(2);
/** `wylotLufy` z kursem i pochyleniem w tablicy YP = [yaw, pitch] (gorąca pętla — bez liczb w argumentach). */
export function wylotLufyT(w, YP, k, P, M, outP, outD) {
  const yaw = YP[0], pitch = YP[1];
  const R = w.rodzina ? RODZINY_WIEZ[w.rodzina] : null, s = w.skala;
  let lx, ly, lz, dx, dy, dz;
  if (!R) {
    // komora pionowa: porty wzdłuż osi przód (−5, 0, 5 j. × skala), 2 j. nad czopem
    lx = ((k % 3) - 1) * 5 * s; ly = 0; lz = 2; dx = 0; dy = 0; dz = 1;
  } else {
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const fx = cp * cy, fy = cp * sy, fz = sp;            // lufa
    const sx = -sy, syy = cy;                             // bok (lewo)
    const ux = -sp * cy, uy = -sp * sy, uz = cp;          // góra lufy
    const L = R.lufy[k % R.lufy.length], dl = R.wylot + (R.przes ? R.przes[k % R.przes.length] : 0);
    lx = (R.t[0] * cy + fx * dl + sx * L[0] + ux * L[1]) * s;
    ly = (R.t[0] * sy + fy * dl + syy * L[0] + uy * L[1]) * s;
    lz = (R.t[1] + fz * dl + uz * L[1]) * s;
    dx = fx; dy = fy; dz = fz;
  }
  outP[0] = P[0] + M[0] * lx + M[1] * ly + M[2] * lz;
  outP[1] = P[1] + M[3] * lx + M[4] * ly + M[5] * lz;
  outP[2] = P[2] + M[6] * lx + M[7] * ly + M[8] * lz;
  outD[0] = M[0] * dx + M[1] * dy + M[2] * dz;
  outD[1] = M[3] * dx + M[4] * dy + M[5] * dz;
  outD[2] = M[6] * dx + M[7] * dy + M[8] * dz;
}

export class Walka {
  constructor(sc, nastawy = undefined) {
    this.sc = sc;
    // nastawy zasięgu (`bronie.js`: `nastawyWalki`, `lotBroni`) — rozkaz `nastawyWalki`; reset sceny je przenosi
    this.nastawy = nastawyWalki(nastawy);
    this._loty = new Map();                    // id broni → lot po nastawach (pamięć do zmiany nastaw)
    const N = WALKA.maksPociskow;
    // pula pocisków (zwarta: [0, n))
    this.n = 0;
    this.px = new Float64Array(N); this.py = new Float64Array(N); this.pz = new Float64Array(N);
    this.vx = new Float64Array(N); this.vy = new Float64Array(N); this.vz = new Float64Array(N);
    this.ivx = new Float32Array(N); this.ivy = new Float32Array(N); this.ivz = new Float32Array(N);
    this.wiek = new Float32Array(N); this.zycie = new Float32Array(N);
    this.bron = new Int16Array(N); this.rodzaj = new Uint8Array(N);
    // IFF pocisku MASZYNY (`mysliwce/`): indeks strony strzelca (`STRONY`) — omija okręty i maszyny niewrogie (dawne
    // `friendlyFire.js`), trafia maszyny wroga (hak `sc.mysliwce.trafOdcinek`); −1 — pocisk wieży okrętu (maszyn nie trafia:
    // działa okrętów nie biorą myśliwców — decyzja użytkownika; obrona punktowa — kontrakt małych celów)
    this.iff = new Int8Array(N).fill(-1);
    // przyspieszenie pionowe pocisku [j/s²] (bomba lotnicza maszyny — spadek ku kadłubowi celu; reszta 0): tor dokładny w kroku
    this.az = new Float32Array(N);
    this.strzelec = new Int32Array(N); this.mocObj = new Int32Array(N);
    this.serial = new Uint32Array(N); this.rak = new Int16Array(N).fill(-1);
    this.nastSerial = 1;
    // rakiety (obiekty stanu `rakietyLot.js` — pula raz) i ich cele
    this.rakiety = Array.from({ length: WALKA.maksRakiet }, () => stanRakiety());
    this.rakWolne = []; for (let i = WALKA.maksRakiet - 1; i >= 0; i--) this.rakWolne.push(i);
    this.rakCel = new Int32Array(WALKA.maksRakiet).fill(-1);
    this.rakGen = new Uint32Array(WALKA.maksRakiet);    // cel-maszyna rakiety: generacja slotu (`mysliwce/`) — slot użyty ponownie nie przejmuje rakiety
    this.rakLok = new Float64Array(WALKA.maksRakiet * 3);
    this.parRak = new Map();                   // id broni → [parametry, parametry z zapalnikiem okrętu]
    this._celeS = new Int32Array(32); this._celeD = new Float64Array(32);   // cele salwy rakiet (bez alokacji)
    // zdarzenia kroku
    this.strzaly = new Float64Array(WALKA.maksZdarzen * ZD_STRZAL); this.nStrzalow = 0;
    this.trafienia = new Float64Array(WALKA.maksZdarzen * ZD_TRAF); this.nTrafien = 0;
    this.tarczeZd = new Float64Array(WALKA.maksZdarzen * ZD_TARCZA); this.nTarcz = 0;
    this._pkt = new Float64Array(3);           // punkt ostatniego trafienia `_zderzenie` (kadłub albo pole) — koniec wiązki
    this.los = prng(0x3c0a7);
    this._bezRuchu = false;
    this.krokId = 0;
    this.licz = { strzaly: 0, trafienia: 0, pudla: 0, msKrok: 0, msMax: 0, testyOkretow: 0, promienie: 0, msPromienie: 0,
      trafieniaTarcz: 0, testyTarcz: 0, msTarcze: 0, maszynySpodPola: 0, maszynyPrzezDziure: 0, maszynyBezPola: 0 };
  }

  /** Wieże okrętu (leniwie — okręt dodany w biegu dostaje je przy pierwszym kroku). */
  wiezeOkretu(ok) {
    if (!ok.walka) { ok.walka = new WiezeOkretu(ok); ok.walka.zapiszRame(); }
    return ok.walka;
  }
  /**
   * Tarcza okrętu (null — model bez tarczy albo tarcze sceny nigdy niewłączone). Powstaje leniwie DOPIERO przy włączonych
   * tarczach sceny (`sc.tarczeWl`) — rdzeń bez rozkazu `tarcze` (demo szkieletu, testy, narzędzia) nie buduje pól ani
   * kształtów; raz zbudowana zostaje (wyłączenie przełącznika gasi pole, HP się odbudowuje). Ta sama klasa w workerze
   * i w lustrze (migawka pisze jej pola).
   */
  tarczaOkretu(ok) {
    const T = ok.tarcza;
    if (T !== undefined) return T;
    return this.sc.tarczeWl ? this.utworzTarcze(ok) : null;
  }
  /** Tarcza okrętu bez pytania o przełącznik sceny (lustro: worker ją już ma — migawka niesie jej stan). */
  utworzTarcze(ok) {
    if (ok.tarcza === undefined) { const def = tarczaModelu(ok.d.klucz); ok.tarcza = def ? new TarczaOkretu(ok, def) : null; }
    return ok.tarcza;
  }
  /** Zdarzenia kroku od nowa: na początku kroku i w workerze PRZED rozkazem z wynikiem (wynik niesie tylko zdarzenia
   *  rozkazu — inaczej zdarzenia ostatniego kroku szły do strony drugi raz). */
  zerujZdarzenia() { this.nStrzalow = 0; this.nTrafien = 0; this.nTarcz = 0; }
  /** Pole okrętu istnieje: przełącznik sceny i okręt działa (wrak — bez tarczy; gracz zawsze). */
  _poleIstnieje(ok) { return !!this.sc.tarczeWl && (ok === this.sc.gracz ? !ok.zniszczony : ok.dzialajacy); }   // gracz zniszczony (wnętrzności) — bez pola
  /** Lot broni po nastawach (pamięć id → lot; bez alokacji w kroku). */
  lot(B) {
    let l = this._loty.get(B.id);
    if (!l) { l = lotBroni(B, this.nastawy); this._loty.set(B.id, l); }
    return l;
  }
  /**
   * Nastawy zasięgu (rozkaz `nastawyWalki`; pola pominięte — bez zmian). Pociski i rakiety w locie zostają z prędkością,
   * życiem i parametrami lotu z chwili strzału.
   */
  ustawNastawy(n) {
    this.nastawy = nastawyWalki(n, this.nastawy);
    this._loty.clear(); this.parRak.clear();
    return this.nastawy;
  }
  okretId(id) { const L = this.sc.okrety; for (let i = 0; i < L.length; i++) if (L[i].id === id) return L[i]; return null; }

  // ------------------------------------------------------------------------------------------------- rozkazy

  /** Cel okrętu: null — brak; { punkt: [x, y, z] } (świat fizyki) albo { okret: id, lokalny: [x, y, z] } (rama M celu). */
  celuj(okretId, cel) {
    const ok = this.okretId(okretId);
    if (!ok) return false;
    const W = this.wiezeOkretu(ok), c = W.cel;
    if (!cel) { c.tryb = 0; return true; }
    if (cel.okret != null && Array.isArray(cel.lokalny)) { c.tryb = 2; c.celId = cel.okret; c.x = cel.lokalny[0]; c.y = cel.lokalny[1]; c.z = cel.lokalny[2]; }
    else if (Array.isArray(cel.punkt)) { c.tryb = 1; c.celId = -1; c.x = cel.punkt[0]; c.y = cel.punkt[1]; c.z = cel.punkt[2]; }
    return true;
  }
  /** Spust grupy broni okrętu (trzymaj true / false); opcjonalnie od razu cel. */
  ogien(okretId, grupa, trzymaj = true, cel = undefined) {
    const ok = this.okretId(okretId);
    if (!ok) return false;
    const W = this.wiezeOkretu(ok);
    if (grupa === 0) W.ogien.fill(0);
    else if (grupa > 0 && grupa < W.ogien.length) W.ogien[grupa] = trzymaj ? 1 : 0;
    if (cel !== undefined) this.celuj(okretId, cel);
    return true;
  }
  /**
   * Grupy na automacie (bit g maski = grupa g; rakiety pomijane — salwa `salwaRakiet`). Wieże wybierają cel od nowa.
   */
  autoGrup(okretId, maska) {
    const ok = this.okretId(okretId);
    if (!ok) return false;
    const W = this.wiezeOkretu(ok);
    W.autoMaska = maska | 0;
    for (let g = 0; g < W.auto.length; g++) W.auto[g] = g !== GRUPY.RAKIETY && ((maska >> g) & 1) ? 1 : 0;
    W.celA.fill(-1); W.celT.fill(0);
    return true;
  }
  /** Cele wskazane okrętu: id okrętów w kolejności (pierwszy — namiar T / Tab); najwyżej `AUTOMAT.maksWskazanych`. */
  celeWskazane(okretId, ids) {
    const ok = this.okretId(okretId);
    if (!ok) return false;
    const W = this.wiezeOkretu(ok);
    W.nWsk = 0;
    if (ids) for (let k = 0; k < ids.length && W.nWsk < W.wsk.length; k++) if (Number.isFinite(ids[k])) W.wsk[W.nWsk++] = ids[k] | 0;
    W.celT.fill(0);
    return true;
  }
  /**
   * Salwa rakiet w cele (klawisz 3): gotowe wyrzutnie grupy RAKIETY po kolei między cele wskazane w zasięgu rakiet po
   * mnożniku, bez nich — wrogów w tym zasięgu (`celeSalwy`). Wynik: `W.salwaNr` (+1), `W.salwaCele` (liczba celów; −1
   * broń zablokowana, −2 — brak żywych wyrzutni), `W.salwaWyrz` (wyrzutnie, które poszły). Rakiety wychodzą od najbliższego kroku walki.
   */
  salwaRakiet(okretId) {
    const ok = this.okretId(okretId);
    if (!ok) return 0;
    const W = this.wiezeOkretu(ok);
    W.salwaNr++; W.salwaCele = 0; W.salwaWyrz = 0;
    if (ok === this.sc.gracz ? (blokadaNapedu(this.sc.naped) || ok.zniszczony) : !ok.dzialajacy) { W.salwaCele = -1; return 0; }
    let zas = 0;
    for (let i = 0; i < W.n; i++) if (W.def[i].grupa === GRUPY.RAKIETY && W.zyje[i]) { const z = this.lot(W.bron[i]).zasieg; if (z > zas) zas = z; }
    if (!(zas > 0)) { W.salwaCele = -2; return 0; }
    const nap = this.sc.naped, duch = nap && nap.wyj && nap.wyj.duch ? this.sc.gracz : null;
    const n = celeSalwy(this, ok, W, zas, duch, this._celeS, this._celeD);
    W.salwaCele = n;
    if (!n) return 0;
    let k = 0;
    for (let i = 0; i < W.n; i++) {
      if (W.def[i].grupa !== GRUPY.RAKIETY || !W.zyje[i] || W.salwa[i] > 0 || W.przel[i] > 0) continue;
      const t = this.okretId(this._celeS[k % n]);
      k++;
      if (!t) continue;
      W.rakC[i] = t.id;
      punktSrodkaKadluba(t.d.obrys, this.los, 0, _v);
      W.rakL[i * 3] = _v[0]; W.rakL[i * 3 + 1] = _v[1]; W.rakL[i * 3 + 2] = _v[2];
      W.salwa[i] = W.bron[i].salwa; W.salwaT[i] = 0;
    }
    W.salwaWyrz = k;
    return k;
  }
  /** Okręt usunięty ze sceny: pociski i rakiety lecą dalej (strzelec bez okrętu), cele rakiet w niego — wolne. */
  usunietoOkret(ok) {
    for (let i = 0; i < WALKA.maksRakiet; i++) if (this.rakCel[i] === ok.id) this.rakCel[i] = -1;
    ok.walka = null;
  }

  // ------------------------------------------------------------------------------------------------- krok

  /** Krok 60 Hz po kroku fizyki okrętów (ramy i płyty z końca kroku). */
  krok() {
    const t0 = performance.now();
    this.krokId++;
    this.zerujZdarzenia();
    // gracz-duch (skok, rampa, hipercruise — warp niewrażliwy): pociski przez niego przechodzą (krok 5 — AI go nie trafia)
    const nap = this.sc.naped;
    this._duch = nap && nap.wyj && nap.wyj.duch ? this.sc.gracz : null;
    const L = this.sc.okrety;
    for (let i = 0; i < L.length; i++) this._obrys(this.wiezeOkretu(L[i]));
    // tarcze: stany, odbudowa, stygnięcie (przed lotem — trafienia tego kroku liczą się z bieżącym stanem pola)
    for (let i = 0; i < L.length; i++) { const T = this.tarczaOkretu(L[i]); if (T) T.krok(DT, this._poleIstnieje(L[i])); }
    this._lotPociskow();
    for (let i = 0; i < L.length; i++) this._wieze(L[i]);
    for (let i = 0; i < L.length; i++) L[i].walka.zapiszRame();
    const d = performance.now() - t0;
    this.licz.msKrok = d; if (d > this.licz.msMax) this.licz.msMax = d;
  }

  // pudło okrętu w świecie: wszystkie żywe ciała (pos ± promień)
  _obrys(W) {
    const B = W.obrys, bodies = W.ok.model.bodies;
    B[0] = B[1] = B[2] = Infinity; B[3] = B[4] = B[5] = -Infinity;
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      if (b.dead) continue;
      const r = (b.radius || 50) + 20, p = b.pos;
      if (p.x - r < B[0]) B[0] = p.x - r; if (p.y - r < B[1]) B[1] = p.y - r; if (p.z - r < B[2]) B[2] = p.z - r;
      if (p.x + r > B[3]) B[3] = p.x + r; if (p.y + r > B[4]) B[4] = p.y + r; if (p.z + r > B[5]) B[5] = p.z + r;
    }
  }

  /**
   * Parametry lotu rakiety MASZYNY (Żądło, Grom, torpeda lotnicza): dawny lot pocisków maszyn — prosto na punkt celu
   * z naprowadzaniem karty, bez zimnego wyrzutu, wachlarza salwy okrętowej, kluczenia i łuku przelotowego (torpeda ze
   * skrętem 22°/s po wachlarzu 30° uciekała w bok i nie trafiała); zapłon od razu, prędkość wylotu = prędkość karty.
   */
  _parMaszyny(id, naOkret, czasLotu, v) {
    const k = id + (naOkret ? ':o' : ':m');
    let p = this.parRak.get(k);
    if (!p) {
      const a = this._parRakiety(id, naOkret, czasLotu);
      p = Object.freeze({ ...a, wyrzut: v, zaplon: 0, wachlarz: 0, czasWachlarza: 0, kluczenie: 0, luk: 0, skretStart: a.skret });
      this.parRak.set(k, p);
    }
    return p;
  }

  _parRakiety(id, naOkret, czasLotu) {
    let p = this.parRak.get(id);
    if (!p) {
      const a = parametryRakiety(id, czasLotu);
      // cel na okręcie: zapalnik zbliżeniowy prawie wyłączony — wybuch z trafienia odcinkiem w płyty (zapalnik 30 j. przed
      // powierzchnią wysadzał rakietę w próżni)
      p = [a, Object.freeze({ ...a, zapalnik: 2 })];
      this.parRak.set(id, p);
    }
    return p[naOkret ? 1 : 0];
  }

  _lotPociskow() {
    const L = this.sc.okrety, R = this.rakiety;
    let i = 0;
    while (i < this.n) {
      const ri = this.rak[i];
      let x0 = this.px[i], y0 = this.py[i], z0 = this.pz[i], x1, y1, z1;
      if (ri >= 0) {
        const r = R[ri];
        // cel rakiety na okręcie: punkt w jego ramie M → świat (naprowadzanie na ruchomy cel)
        const cid = this.rakCel[ri];
        if (cid >= 0) { const c = this.okretId(cid); if (c) { c.model.zRamyT(this.rakLok, ri * 3, _v); r.cx = _v[0]; r.cy = _v[1]; r.cz = _v[2]; } }
        else if (cid <= -2 && this.sc.mysliwce) {   // cel — maszyna (slot, generacja); zginęła albo slot ma nową maszynę — rakieta leci na ostatni punkt
          if (this.sc.mysliwce.punktMaszyny(-2 - cid, this.rakGen[ri], _v)) { r.cx = _v[0]; r.cy = _v[1]; r.cz = _v[2]; } else this.rakCel[ri] = -1;
        }
        let wyb = krokRakiety(r, DT / 2, 0, -Infinity);
        if (!wyb) wyb = krokRakiety(r, DT / 2, 0, -Infinity);
        x1 = r.zyje ? r.x : r.wx; y1 = r.zyje ? r.y : r.wy; z1 = r.zyje ? r.z : r.wz;
        this.vx[i] = r.vx; this.vy[i] = r.vy; this.vz[i] = r.vz;
        if (wyb && !this._zderzenie(i, x0, y0, z0, x1, y1, z1)) {
          // zapalnik zbliżeniowy w próżni — wybuch bez celu (obraz: trafienie w przestrzeń); rakieta maszyny rani maszyny wroga w promieniu
          if (this.iff[i] >= 0 && this.sc.mysliwce) { const d = MASTER_WEAPONS[ID_BRONI[this.bron[i]]]; if (d) this.sc.mysliwce.wybuch(x1, y1, z1, Number(d.explosionRadius) || 40, Number(d.baseDamage) || 100, this.iff[i]); }
          this._zdTraf(x1, y1, z1, 0, 0, 0, 0, 0, 0, this.bron[i], -1, 0, RODZAJ.RAKIETA, this.strzelec[i]);
          this._usun(i); continue;
        }
        if (wyb) { this._usun(i); continue; }
      } else {
        x1 = x0 + this.vx[i] * DT; y1 = y0 + this.vy[i] * DT; z1 = z0 + this.vz[i] * DT;
        const az = this.az[i];
        if (az !== 0) { z1 += 0.5 * az * DT * DT; this.vz[i] += az * DT; }   // bomba: spadek ze stałym przyspieszeniem (dokładnie)
      }
      // pocisk maszyny w maszyny wroga (kula w ruchu względnym) — okręt bliżej na odcinku wygrywa
      if (this.iff[i] >= 0 && this.sc.mysliwce && this.sc.mysliwce.n) {
        const u = this.sc.mysliwce.trafOdcinek(x0, y0, z0, x1, y1, z1, this.iff[i]);
        if (u >= 0) {
          const hx = x0 + (x1 - x0) * u, hy = y0 + (y1 - y0) * u, hz = z0 + (z1 - z0) * u, slot = this.sc.mysliwce._traf;
          if (this._zderzenie(i, x0, y0, z0, hx, hy, hz)) { this._usun(i); continue; }
          this._trafMaszyne(i, slot, hx, hy, hz);
          this._usun(i); continue;
        }
      }
      if (this._zderzenie(i, x0, y0, z0, x1, y1, z1)) { this._usun(i); continue; }
      this.px[i] = x1; this.py[i] = y1; this.pz[i] = z1;
      this.wiek[i] += DT;
      if (this.wiek[i] > this.zycie[i]) { this.licz.pudla++; this._usun(i); continue; }
      i++;
    }
    void L;
  }

  _usun(i) {
    const j = --this.n;
    const ri = this.rak[i];
    if (ri >= 0) { this.rakWolne.push(ri); this.rakCel[ri] = -1; this.rakiety[ri].zyje = false; }
    if (i !== j) {
      this.px[i] = this.px[j]; this.py[i] = this.py[j]; this.pz[i] = this.pz[j];
      this.vx[i] = this.vx[j]; this.vy[i] = this.vy[j]; this.vz[i] = this.vz[j];
      this.ivx[i] = this.ivx[j]; this.ivy[i] = this.ivy[j]; this.ivz[i] = this.ivz[j];
      this.wiek[i] = this.wiek[j]; this.zycie[i] = this.zycie[j]; this.bron[i] = this.bron[j]; this.rodzaj[i] = this.rodzaj[j];
      this.strzelec[i] = this.strzelec[j]; this.mocObj[i] = this.mocObj[j]; this.serial[i] = this.serial[j]; this.rak[i] = this.rak[j]; this.iff[i] = this.iff[j]; this.az[i] = this.az[j];
    }
    this.rak[j] = -1; this.iff[j] = -1; this.az[j] = 0;
  }

  /**
   * Odcinek pocisku i (świat: a z początku kroku → b z końca) w okręty: ruch względny każdego okrętu (a w ramie z
   * początku kroku, b — z końca), pudło, siatka, promień. Najbliższe trafienie → prawo trafienia, zdarzenie; true.
   */
  _zderzenie(i, ax, ay, az, bx, by, bz) {
    const L = this.sc.okrety;
    const lx0 = Math.min(ax, bx), ly0 = Math.min(ay, by), lz0 = Math.min(az, bz), lx1 = Math.max(ax, bx), ly1 = Math.max(ay, by), lz1 = Math.max(az, bz);
    let best = null, bestU = Infinity, bestOk = null, bestT = null, bestPole = 0;
    const iffS = this.iff[i] >= 0 ? STRONY[this.iff[i]] : null;
    const t0 = performance.now();
    for (let k = 0; k < L.length; k++) {
      const ok = L[k], W = ok.walka, B = W.obrys, T = ok.tarcza, pole = !!T && T.blokuje();
      if (ok === this._duch) continue;
      // pocisk maszyny przez swoich i neutralnych — poza okrętem WSKAZANYM przez gracza (rozkaz: maszyny gracza go biją)
      if (iffS !== null && !wrogie(iffS, ok.strona) && !(iffS === 'gracz' && ok !== this.sc.gracz && this.sc.mysliwce && this.sc.mysliwce.wskazany(ok.id))) continue;
      const m = pole ? 40 + T.K.odstep : 40;
      if (lx1 < B[0] - m || lx0 > B[3] + m || ly1 < B[1] - m || ly0 > B[4] + m || lz1 < B[2] - m || lz0 > B[5] + m) continue;
      this.licz.testyOkretow++;
      // początek w ramie z początku kroku, koniec w ramie z końca (ruch względny)
      const p = W.poprz;
      if (p.ok && !this._bezRuchu) {
        const dx = ax - p.pos[0], dy = ay - p.pos[1], dz = az - p.pos[2], Rp = p.R;
        _q0[0] = Rp[0] * dx + Rp[3] * dy + Rp[6] * dz - p.sh[0]; _q0[1] = Rp[1] * dx + Rp[4] * dy + Rp[7] * dz - p.sh[1]; _q0[2] = Rp[2] * dx + Rp[5] * dy + Rp[8] * dz - p.sh[2];
      } else ok.model.doRamy(ax, ay, az, _q0);
      ok.model.doRamy(bx, by, bz, _q1);
      const ddx = _q1[0] - _q0[0], ddy = _q1[1] - _q0[1], ddz = _q1[2] - _q0[2];
      const len = Math.sqrt(ddx * ddx + ddy * ddy + ddz * ddz);
      if (len < 1e-6) continue;
      // POLE przed kadłubem: wejście odcinka (początek wewnątrz — nie), poza dziurą przebicia; kadłub tego okrętu pomijany
      let spodPola = 0;
      if (pole) {
        // czas testu pola: PRÓBKA co 16. test (× 16) — dwa odczyty zegara na każdy test kosztowały tyle co sam test
        const probka = (this.licz.testyTarcz++ & 15) === 0, tt = probka ? performance.now() : 0;
        _seg[0] = _q0[0]; _seg[1] = _q0[1]; _seg[2] = _q0[2]; _seg[3] = _q1[0]; _seg[4] = _q1[1]; _seg[5] = _q1[2];
        const wchodzi = wejscieOdcinkaT(T.K, _seg), u = _seg[6];
        if (probka) this.licz.msTarcze += (performance.now() - tt) * 16;
        if (wchodzi) {
          const hx = _q0[0] + ddx * u, hy = _q0[1] + ddy * u, hz = _q0[2] + ddz * u;
          if (!T.dziuraW(hx, hy, hz)) {
            if (u < bestU) { bestU = u; best = null; bestOk = ok; bestT = T; _tp[0] = hx; _tp[1] = hy; _tp[2] = hz; }
            continue;
          }
          spodPola = 2;
        } else spodPola = 1;
      }
      if (!W.siatka) W.siatka = new SiatkaTrafien(ok);
      const pomin = this.strzelec[i] === ok.id && this.wiek[i] < WALKA.wykluczS ? this.mocObj[i] : -1;
      this.licz.promienie++;
      const traf = promienOdcinka(ok, W.siatka, this.krokId, _q0[0], _q0[1], _q0[2], ddx / len, ddy / len, ddz / len, len, pomin);
      if (traf) { const u = traf.t / len; if (u < bestU) { bestU = u; best = traf; bestOk = ok; bestT = null; bestPole = spodPola; } }
    }
    // pocisk maszyny w kadłub okrętu z polem: 1 — początek odcinka już w polu (spod pola), 2 — przez dziurę pola
    if (best && bestT === null && this.iff[i] >= 0) { if (bestPole === 1) this.licz.maszynySpodPola++; else if (bestPole === 2) this.licz.maszynyPrzezDziure++; else this.licz.maszynyBezPola++; }
    this.licz.msPromienie += performance.now() - t0;
    if (bestT) {
      // trafienie w pole: punkt świata na odcinku (u), obrażenia broni do HP tarczy
      const bi = this.bron[i], bronT = bronOkretu(ID_BRONI[bi]);
      this._pkt[0] = ax + (bx - ax) * bestU; this._pkt[1] = ay + (by - ay) * bestU; this._pkt[2] = az + (bz - az) * bestU;
      this.trafTarcze(bestOk, _tp[0], _tp[1], _tp[2], bronT ? bronT.obrazenia : 0, KLASA_BRONI[bi] ?? KLASA_TARCZY.main, this.rodzaj[i], bi,
        this._pkt[0], this._pkt[1], this._pkt[2], this.strzelec[i]);
      return true;
    }
    if (!best) return false;
    const bron = bronOkretu(ID_BRONI[this.bron[i]]);
    const w = this.sc._trafienie(bestOk, best, bron, best.rd, t0, performance.now());
    const v = bestOk.model.bodies[0].vel;
    this._pkt[0] = w.swiat[0]; this._pkt[1] = w.swiat[1]; this._pkt[2] = w.swiat[2];
    this._zdTraf(w.swiat[0], w.swiat[1], w.swiat[2], w.nSw[0], w.nSw[1], w.nSw[2], v.x, v.y, v.z, this.bron[i], bestOk.id, w.oderwane.length, this.rodzaj[i], this.strzelec[i]);
    this.licz.trafienia++;
    return true;
  }

  /**
   * Trafienie w pole okrętu ok: punkt (x, y, z) ramy M, obrażenia, klasa (`KLASA_TARCZY`), rodzaj pocisku, indeks broni,
   * punkt świata (wx, wy, wz), strzelec → HP tarczy, przebicie, zdarzenie `ZD_TARCZA`. Woła też strzał testowy sceny.
   */
  trafTarcze(ok, x, y, z, obrazenia, klasa, rodzaj, bi, wx, wy, wz, strzelec) {
    const T = ok.tarcza;
    if (!T) return 0;
    const a = T.trafienie(x, y, z, obrazenia, klasa);
    ok.ostatniStyk = this.sc.czas;
    this.licz.trafieniaTarcz++;
    if (this.nTarcz >= WALKA.maksZdarzen) return a;
    normalnaPola(T.K, x, y, z, _tn);
    const Z = this.tarczeZd, o = this.nTarcz++ * ZD_TARCZA;
    Z[o] = ok.id; Z[o + 1] = x; Z[o + 2] = y; Z[o + 3] = z; Z[o + 4] = _tn[0]; Z[o + 5] = _tn[1]; Z[o + 6] = _tn[2];
    Z[o + 7] = obrazenia; Z[o + 8] = klasa; Z[o + 9] = rodzaj; Z[o + 10] = bi; Z[o + 11] = wx; Z[o + 12] = wy; Z[o + 13] = wz;
    Z[o + 14] = T.udzial(); Z[o + 15] = strzelec;
    return a;
  }

  /**
   * Promień w pola okrętów (strzał testowy sceny — `strzelSwiat`): o, d (jednostkowy) w świecie, długość dl, lista okrętów.
   * → { ok, t, x, y, z (rama M) } najbliższego wejścia poza dziurą albo null. Rzadkie — wynik nowym obiektem.
   */
  promienWPola(okrety, ox, oy, oz, dx, dy, dz, dl) {
    let best = null;
    for (const ok of okrety) {
      const T = this.tarczaOkretu(ok);
      if (!T || !T.blokuje()) continue;
      ok.model.doRamy(ox, oy, oz, _q0); ok.model.doRamy(ox + dx * dl, oy + dy * dl, oz + dz * dl, _q1);
      const u = wejscieOdcinka(T.K, _q0[0], _q0[1], _q0[2], _q1[0], _q1[1], _q1[2]);
      if (u < 0) continue;
      const x = _q0[0] + (_q1[0] - _q0[0]) * u, y = _q0[1] + (_q1[1] - _q0[1]) * u, z = _q0[2] + (_q1[2] - _q0[2]) * u;
      if (T.dziuraW(x, y, z)) continue;
      if (!best || u * dl < best.t) best = { ok, t: u * dl, x, y, z };
    }
    return best;
  }

  // ------------------------------------------------------------------------------------------------- broń maszyn

  /** Trafienie pocisku i w maszynę (slot `sc.mysliwce`): obrażenia karty (20% dotyczy działek w OKRĘTY), zdarzenie. */
  _trafMaszyne(i, slot, x, y, z) {
    const M = this.sc.mysliwce, def = MASTER_WEAPONS[ID_BRONI[this.bron[i]]];
    const dmg = Number(def?.baseDamage) || 10;
    M.przyjmijObrazenia(slot, dmg);
    const f = M.pula[slot], l = Math.sqrt(this.vx[i] * this.vx[i] + this.vy[i] * this.vy[i] + this.vz[i] * this.vz[i]) || 1;
    this._zdTraf(x, y, z, -this.vx[i] / l, -this.vy[i] / l, -this.vz[i] / l, f.vx, f.vy, f.vz, this.bron[i], -1, 0, this.rodzaj[i], this.strzelec[i]);
    if (this.rodzaj[i] === RODZAJ.RAKIETA && def) M.wybuch(x, y, z, Number(def.explosionRadius) || 40, dmg, this.iff[i], slot);   // trafiona wprost — raz
    this.licz.trafienia++;
  }

  /**
   * Pocisk MASZYNY (`mysliwce/`): broń `id` karty, wylot (px, py, pz), prędkość (z prędkością maszyny), prędkość odziedziczona,
   * życie [s], IFF (indeks strony). Zdarzenie strzału bez okrętu (okręt −1, wieża −1) — obraz: błysk i smuga jak u wież.
   */
  pociskZewnetrzny(id, px, py, pz, vx, vy, vz, ivx, ivy, ivz, zycie, iff) {
    if (this.n >= WALKA.maksPociskow) return -1;
    const bi = indeksBroni(id);
    if (bi < 0) return -1;
    const j = this.n++;
    this.px[j] = px; this.py[j] = py; this.pz[j] = pz; this.vx[j] = vx; this.vy[j] = vy; this.vz[j] = vz;
    this.ivx[j] = ivx; this.ivy[j] = ivy; this.ivz[j] = ivz; this.wiek[j] = 0; this.zycie[j] = zycie;
    this.bron[j] = bi; this.rodzaj[j] = RODZAJ.POCISK; this.strzelec[j] = -1; this.mocObj[j] = -1;
    this.serial[j] = this.nastSerial++; this.rak[j] = -1; this.iff[j] = iff;
    const ex = vx - ivx, ey = vy - ivy, ez = vz - ivz, l = Math.sqrt(ex * ex + ey * ey + ez * ez) || 1;
    this._zdStrzal(px, py, pz, ex / l, ey / l, ez / l, ivx, ivy, ivz, bi, -1, -1);
    this.licz.strzaly++;
    return j;
  }

  /**
   * BOMBA LOTNICZA maszyny (`fighter_bomb`): wylot, prędkość bombowca (V — prędkość bomby na starcie), przyspieszenie pionowe
   * `az` (spadek ku kadłubowi celu), IFF, życie [s]. Trafienie tą samą drogą co pociski (pole, płyty, belki, rdzeń reaktora
   * przez wnętrzności); bomba jest pociskiem bez zdarzenia strzału (obraz rysuje ją sam — partia bomb).
   */
  bombaZewnetrzna(id, px, py, pz, V, az, iff, zycie) {
    if (this.n >= WALKA.maksPociskow) return -1;
    const bi = indeksBroni(id);
    if (bi < 0) return -1;
    const j = this.n++;
    this.px[j] = px; this.py[j] = py; this.pz[j] = pz; this.vx[j] = V[0]; this.vy[j] = V[1]; this.vz[j] = V[2];
    this.ivx[j] = V[0]; this.ivy[j] = V[1]; this.ivz[j] = V[2]; this.wiek[j] = 0; this.zycie[j] = zycie;
    this.bron[j] = bi; this.rodzaj[j] = RODZAJ.POCISK; this.strzelec[j] = -1; this.mocObj[j] = -1;
    this.serial[j] = this.nastSerial++; this.rak[j] = -1; this.iff[j] = iff; this.az[j] = az;
    this.licz.strzaly++;
    return j;
  }

  /** Wiązka MASZYNY (laser): promień natychmiast do zasięgu — najbliższa maszyna wroga albo okręt (pole, płyty). */
  wiazkaZewnetrzna(id, px, py, pz, dx, dy, dz, zasieg, iff, vx, vy, vz) {
    const bi = indeksBroni(id);
    if (bi < 0 || this.n >= WALKA.maksPociskow) return;
    const x1 = px + dx * zasieg, y1 = py + dy * zasieg, z1 = pz + dz * zasieg;
    const j = this.n;     // tymczasowy pocisk na końcu puli (bez zwiększania n)
    this.bron[j] = bi; this.rodzaj[j] = RODZAJ.WIAZKA; this.strzelec[j] = -1; this.mocObj[j] = -1; this.wiek[j] = 0; this.iff[j] = iff;
    this.vx[j] = dx; this.vy[j] = dy; this.vz[j] = dz;
    const M = this.sc.mysliwce;
    let u = -1;
    if (M && M.n) u = M.trafOdcinek(px, py, pz, x1, y1, z1, iff);
    const slot = u >= 0 ? M._traf : -1;
    const kx = u >= 0 ? px + (x1 - px) * u : x1, ky = u >= 0 ? py + (y1 - py) * u : y1, kz = u >= 0 ? pz + (z1 - pz) * u : z1;
    this._bezRuchu = true;
    const traf = this._zderzenie(j, px, py, pz, kx, ky, kz);
    this._bezRuchu = false;
    let ex = kx, ey = ky, ez = kz;
    if (traf) { ex = this._pkt[0]; ey = this._pkt[1]; ez = this._pkt[2]; }
    else if (slot >= 0) this._trafMaszyne(j, slot, kx, ky, kz);
    this.iff[j] = -1;
    this._zdStrzal(px, py, pz, dx, dy, dz, vx, vy, vz, bi, -1, -1, ex, ey, ez);
    this.licz.strzaly++;
  }

  /**
   * Rakieta MASZYNY: broń `id`, wylot, kierunek, prędkość maszyny V (3), IFF; cel — okręt `okId` + punkt w jego ramie M
   * (`lok`) albo maszyna `slot` (`sc.mysliwce` — rakieta goni ją co krok); (cx, cy, cz) — punkt celu przy wyrzucie.
   */
  rakietaZewnetrzna(id, px, py, pz, dx, dy, dz, V, iff, okId, lok, slot, cx, cy, cz) {
    if (this.n >= WALKA.maksPociskow || !this.rakWolne.length) return -1;
    const bi = indeksBroni(id), def = MASTER_WEAPONS[id];
    if (bi < 0 || !def) return -1;
    const ri = this.rakWolne.pop(), r = this.rakiety[ri];
    const zasieg = Number(def.baseRange) || 2000, v = Number(def.baseSpeed) || 2000, zycie = zasieg / v + 1.3;
    const par = this._parMaszyny(id, okId >= 0, zycie, v);
    wystrzel(r, par, px, py, pz, dx, dy, dz, V[0], V[1], V[2], cx, cy, cz, 0, 1, this.los);
    this.rakCel[ri] = okId >= 0 ? okId : (slot >= 0 ? -2 - slot : -1);
    this.rakGen[ri] = slot >= 0 && this.sc.mysliwce ? this.sc.mysliwce.pula[slot].gen : 0;
    if (okId >= 0 && lok) { this.rakLok[ri * 3] = lok[0]; this.rakLok[ri * 3 + 1] = lok[1]; this.rakLok[ri * 3 + 2] = lok[2]; }
    const j = this.n++;
    this.px[j] = px; this.py[j] = py; this.pz[j] = pz; this.vx[j] = r.vx; this.vy[j] = r.vy; this.vz[j] = r.vz;
    this.ivx[j] = V[0]; this.ivy[j] = V[1]; this.ivz[j] = V[2]; this.wiek[j] = 0; this.zycie[j] = zycie + 0.5;
    this.bron[j] = bi; this.rodzaj[j] = RODZAJ.RAKIETA; this.strzelec[j] = -1; this.mocObj[j] = -1;
    this.serial[j] = this.nastSerial++; this.rak[j] = ri; this.iff[j] = iff;
    this._zdStrzal(px, py, pz, dx, dy, dz, V[0], V[1], V[2], bi, -1, -1);
    this.licz.strzaly++;
    return j;
  }

  _zdTraf(x, y, z, nx, ny, nz, vx, vy, vz, b, okId, oderwane, rodzaj, strzelec) {
    if (this.nTrafien >= WALKA.maksZdarzen) return;
    const T = this.trafienia, o = this.nTrafien++ * ZD_TRAF;
    T[o] = x; T[o + 1] = y; T[o + 2] = z; T[o + 3] = nx; T[o + 4] = ny; T[o + 5] = nz; T[o + 6] = vx; T[o + 7] = vy; T[o + 8] = vz;
    T[o + 9] = b; T[o + 10] = okId; T[o + 11] = oderwane; T[o + 12] = rodzaj; T[o + 13] = strzelec;
  }
  _zdStrzal(px, py, pz, dx, dy, dz, vx, vy, vz, b, okId, wieza, ex = NaN, ey = NaN, ez = NaN) {
    if (this.nStrzalow >= WALKA.maksZdarzen) return;
    const S = this.strzaly, o = this.nStrzalow++ * ZD_STRZAL;
    S[o] = px; S[o + 1] = py; S[o + 2] = pz; S[o + 3] = dx; S[o + 4] = dy; S[o + 5] = dz; S[o + 6] = vx; S[o + 7] = vy; S[o + 8] = vz;
    S[o + 9] = b; S[o + 10] = okId; S[o + 11] = wieza; S[o + 12] = ex; S[o + 13] = ey; S[o + 14] = ez;
  }

  // punkt celu okrętu (świat) → _cel; false — brak celu
  _punktCelu(W) {
    const c = W.cel;
    if (c.tryb === 1) { _cel[0] = c.x; _cel[1] = c.y; _cel[2] = c.z; return true; }
    if (c.tryb === 2) {
      const t = this.okretId(c.celId);
      if (!t) { c.tryb = 0; return false; }
      _tq[0] = c.x; _tq[1] = c.y; _tq[2] = c.z;
      t.model.zRamyT(_tq, 0, _cel);
      return true;
    }
    return false;
  }

  /** Żywotność wieży: obiekt przypięty (stan 0) i jego węzły mocowania w ciele głównym. */
  _zyje(ok, w) {
    if (ok.stan.stan[w.o] !== 0) return false;
    const M = ok.d.M, m = ok.model;
    let gl = 0, wsz = 0;
    for (let j = 0, nr = M.nRozne[w.o]; j < nr; j++) { const k = M.rozne[w.o * MAX_MOC + j]; const c = m.indeksCiala(k); if (c < 0) continue; wsz++; if (c === 0) gl++; }
    return wsz > 0 && gl * 2 >= wsz;
  }

  _wieze(ok) {
    const W = ok.walka;
    if (!W.n) return;
    const maCel = this._punktCelu(W);
    // gracz w skoku, w ładowaniu skoku albo w hipercruise'ie (napęd kroku 2): wieże celują, ale spust jest ignorowany
    // (decyzja sesji prowadzącej 12-14); pociski już wystrzelone lecą dalej
    // okręt NPC, który przestał działać (wrak), nie strzela (krok 5); wieże celują dalej (obraz)
    const blokada = ok === this.sc.gracz ? (blokadaNapedu(this.sc.naped) || ok.zniszczony) : !ok.dzialajacy;   // gracz zniszczony (wnętrzności) — milczy
    const b0 = ok.model.bodies[0], vb = b0.vel, wb = b0.angVel;
    let celOk = null;
    if (W.cel.tryb === 2) celOk = this.okretId(W.cel.celId);
    for (let i = 0; i < W.n; i++) {
      const w = W.def[i], B = W.bron[i];
      if (W.zyje[i]) { if (!this._zyje(ok, w)) { W.zyje[i] = 0; W.salwa[i] = 0; W.rakC[i] = -1; W.celA[i] = -1; this.sc.wnetrznosci?.stanowisko(ok, w, B); } }   // wnętrzności: urwane stanowisko
      if (!W.zyje[i]) continue;
      if (W.przel[i] > 0) W.przel[i] = Math.max(0, W.przel[i] - DT);
      if (W.salwaT[i] > 0) W.salwaT[i] = Math.max(0, W.salwaT[i] - DT);
      ramaWiezy(ok, w, _P, _M);
      // salwa rakiet w toku — wychodzi niezależnie od spustu
      if (W.salwa[i] > 0) { if (ok.zniszczony) { W.salwa[i] = 0; continue; } if (W.salwaT[i] <= 0) this._rakieta(ok, W, i, B, celOk, maCel); continue; }   // zniszczony (wnętrzności) — salwa urwana
      // cel wieży: grupa na AUTOMACIE — własny cel wieży (`automat.js`; bez celu celuje w cel okrętu, nie strzela), inaczej
      // cel okrętu (kursor gracza, mózg NPC) i spust grupy
      const auto = W.auto[w.grupa] === 1 && B.rodzaj !== RODZAJ.RAKIETA;
      // (pętla mała: kompilator wkleja `wyprzedzenie` — wywołanie niewklejone pakuje argumenty-liczby na stercie)
      let tOk = celOk, spust = W.ogien[w.grupa], src = _cel;
      if (auto) { const t = this._celAuto(ok, W, i, B); spust = t ? 1 : 0; if (t) { tOk = t; src = _ca; } }
      if (src === _cel && !maCel) { W.blad[i] = 9; continue; }
      let tx = src[0], ty = src[1], tz = src[2];
      // punkt celowania z wyprzedzeniem (pocisk dziedziczy prędkość strzelca → prędkość względna celu)
      if (tOk && B.rodzaj === RODZAJ.POCISK && B.predkosc > 0) {
        const vp = this.lot(B).predkosc;
        const cv = tOk.model.bodies[0].vel;
        _wE[0] = tx - _P[0]; _wE[1] = ty - _P[1]; _wE[2] = tz - _P[2]; _wE[3] = cv.x - vb.x; _wE[4] = cv.y - vb.y; _wE[5] = cv.z - vb.z; _wE[6] = vp;
        wyprzedzenieT(_wE, _a, 3);
        tx = _P[0] + _a[0]; ty = _P[1] + _a[1]; tz = _P[2] + _a[2];
      }
      // do układu wieży: l = Mᵀ (t − P)
      const ex = tx - _P[0], ey = ty - _P[1], ez = tz - _P[2];
      const lx = _M[0] * ex + _M[3] * ey + _M[6] * ez, ly = _M[1] * ex + _M[4] * ey + _M[7] * ez, lz = _M[2] * ex + _M[5] * ey + _M[8] * ez;
      const R = w.rodzina ? RODZINY_WIEZ[w.rodzina] : null;
      let bl = 0;
      if (R) {
        const yawD = Math.atan2(ly, lx);
        const hz = Math.max(1, Math.sqrt(lx * lx + ly * ly) - R.t[0] * w.skala);
        const pitchD = Math.atan2(lz - R.t[1] * w.skala, hz);
        const pc = Math.min(B.katMax, Math.max(B.katMin, pitchD));
        const dy = zawin(yawD - W.yaw[i]), my = B.obrot * DT;
        W.yaw[i] = zawin(W.yaw[i] + (dy > my ? my : dy < -my ? -my : dy));
        const dp = pc - W.pitch[i], mp = B.obrotPion * DT;
        W.pitch[i] += dp > mp ? mp : dp < -mp ? -mp : dp;
        bl = Math.abs(zawin(yawD - W.yaw[i])) + Math.abs(pitchD - W.pitch[i]);
      }
      W.blad[i] = bl;
      if (!spust || W.przel[i] > 0 || blokada) continue;
      // wieże NPC z AI (`W.tylkoWZasiegu`, krok 5) i automat: spust tylko na cel w zasięgu broni tej wieży
      // zasięg po nastawach (`this.lot(B)` — ta sama droga co życie pocisku i mózg AI), nie `B.zasieg` z karty
      if (W.tylkoWZasiegu || auto) { const zs = this.lot(B).zasieg; if ((tx - _P[0]) ** 2 + (ty - _P[1]) ** 2 + (tz - _P[2]) ** 2 > zs * zs) continue; }
      if (B.rodzaj === RODZAJ.RAKIETA) { W.salwa[i] = B.salwa; W.salwaT[i] = 0; this._rakieta(ok, W, i, B, celOk, maCel); continue; }
      if (bl > WALKA.progCelowania) continue;
      // linia ognia przez własny kadłub (rama M ≈ P0 mapy modelu)
      _yp[0] = W.yaw[i]; _yp[1] = W.pitch[i];
      wylotLufyT(w, _yp, 0, _P, _M, _wy, _kd);
      _tq[0] = tx; _tq[1] = ty; _tq[2] = tz;
      ok.model.doRamyT(_wy, 0, _q0); ok.model.doRamyT(_tq, 0, _q1);
      if (liniaOgniaZajeta(ok.d.mapa, _q0, _q1)) { W.blad[i] = Math.max(bl, WALKA.progCelowania * 1.01); continue; }
      this._strzal(ok, W, i, B, vb, wb);
      W.przel[i] = B.przeladowanie * (1 + (this.los() * 2 - 1) * WALKA.rozrzutPrzeladowania);
      if (auto) W.celNowy[i] = 1;     // następny wybór celu — nowy punkt na kadłubie (ogień nie wybija jednej dziury)
    }
  }

  /**
   * Cel wieży i grupy na automacie: dotychczasowy, jeśli ważny (wskazany — działa; inny — wróg dla automatu) i w zasięgu;
   * wybór od nowa (`wybierzCelWiezy`) co `AUTOMAT.odswiezS` (kolejność listy wskazanych, bliższy wróg) i od razu, gdy cel
   * przestał być ważny. Wieża BEZ celu szuka dopiero po upływie zegara — wybór kosztuje linię ognia na kandydata
   * (setki próbek mapy), a wróg za własnym kadłubem tylnych wież nie pojawi się w każdym kroku.
   */
  _celAuto(ok, W, i, B) {
    let t = W.celA[i] >= 0 ? this.okretId(W.celA[i]) : null, szukaj = false;
    W.celT[i] -= DT;
    if (W.celA[i] >= 0 && !t) szukaj = true;      // cel zniknął ze świata
    if (t) {
      let wsk = false;
      for (let k = 0; k < W.nWsk; k++) if (W.wsk[k] === t.id) { wsk = true; break; }
      if (!(wsk ? wskazanyWazny(this.sc, t, this._duch) : wrogAutomatu(this.sc, ok, t, this._duch))) t = null;
      else {
        const q = t.model.bodies[0].pos, zs = this.lot(B).zasieg + t.d.promien;
        if ((q.x - _P[0]) ** 2 + (q.y - _P[1]) ** 2 + (q.z - _P[2]) ** 2 > zs * zs) t = null;
      }
      if (!t) szukaj = true;                       // cel przestał być ważny — od razu następny
    }
    if (szukaj || W.celT[i] <= 0) {
      W.celT[i] = AUTOMAT.odswiezS;
      t = wybierzCelWiezy(this, ok, W, i, B, _P, _M, this._duch);
    }
    // punkt celu wieży (rama M celu → świat) → _ca
    if (t) t.model.zRamyT(W.celL, i * 3, _ca);
    return t;
  }

  // prędkość punktu (świat) okrętu ok: ciało główne + ω × r
  _vPunktu(vb, wb, pos, x, y, z, out) {
    const rx = x - pos.x, ry = y - pos.y, rz = z - pos.z;
    out[0] = vb.x + wb.y * rz - wb.z * ry; out[1] = vb.y + wb.z * rx - wb.x * rz; out[2] = vb.z + wb.x * ry - wb.y * rx;
    return out;
  }

  _strzal(ok, W, i, B, vb, wb) {
    const w = W.def[i], pos = ok.model.bodies[0].pos, bi = indeksBroni(B.id), lot = this.lot(B);
    for (let k = 0; k < B.lufy; k++) {
      _yp[0] = W.yaw[i]; _yp[1] = W.pitch[i];
      wylotLufyT(w, _yp, k, _P, _M, _wy, _kd);
      // rozrzut: odchylenie w płaszczyźnie ⟂ lufy (dwie osie)
      let dx = _kd[0], dy = _kd[1], dz = _kd[2];
      if (B.rozrzut > 0) {
        const ux = Math.abs(dz) < 0.9 ? 0 : 1, uy = 0, uz = Math.abs(dz) < 0.9 ? 1 : 0;
        let ax = dy * uz - dz * uy, ay = dz * ux - dx * uz, az = dx * uy - dy * ux;
        const al = Math.sqrt(ax * ax + ay * ay + az * az) || 1; ax /= al; ay /= al; az /= al;
        const bx = dy * az - dz * ay, by = dz * ax - dx * az, bz = dx * ay - dy * ax;
        const r1 = (this.los() * 2 - 1) * B.rozrzut * 0.5, r2 = (this.los() * 2 - 1) * B.rozrzut * 0.5;
        dx += ax * r1 + bx * r2; dy += ay * r1 + by * r2; dz += az * r1 + bz * r2;
        const l = Math.sqrt(dx * dx + dy * dy + dz * dz); dx /= l; dy /= l; dz /= l;
      }
      this._vPunktu(vb, wb, pos, _wy[0], _wy[1], _wy[2], _v);
      if (B.rodzaj === RODZAJ.WIAZKA) { this._wiazka(ok, w, i, B, bi, _wy, dx, dy, dz, _v); continue; }
      if (this.n >= WALKA.maksPociskow) return;
      const j = this.n++;
      this.px[j] = _wy[0]; this.py[j] = _wy[1]; this.pz[j] = _wy[2];
      this.vx[j] = dx * lot.predkosc + _v[0]; this.vy[j] = dy * lot.predkosc + _v[1]; this.vz[j] = dz * lot.predkosc + _v[2];
      this.ivx[j] = _v[0]; this.ivy[j] = _v[1]; this.ivz[j] = _v[2];
      this.wiek[j] = 0; this.zycie[j] = lot.zycie;
      this.bron[j] = bi; this.rodzaj[j] = RODZAJ.POCISK; this.strzelec[j] = ok.id; this.mocObj[j] = w.o;
      this.serial[j] = this.nastSerial++; this.rak[j] = -1;
      this._zdStrzal(_wy[0], _wy[1], _wy[2], dx, dy, dz, _v[0], _v[1], _v[2], bi, ok.id, i);
      this.licz.strzaly++; ok.strzalyLicz++;
    }
  }

  _wiazka(ok, w, i, B, bi, P, dx, dy, dz, v) {
    // promień natychmiast do zasięgu (wszystkie okręty, bez ruchu względnego): wykorzystuje odcinek pocisku
    const zs = this.lot(B).zasieg;
    const x1 = P[0] + dx * zs, y1 = P[1] + dy * zs, z1 = P[2] + dz * zs;
    if (this.n >= WALKA.maksPociskow) return;
    const j = this.n;     // tymczasowy pocisk na końcu puli (bez zwiększania n)
    this.bron[j] = bi; this.rodzaj[j] = RODZAJ.WIAZKA; this.strzelec[j] = ok.id; this.mocObj[j] = w.o; this.wiek[j] = 0; this.iff[j] = -1;
    // wiązka jest natychmiastowa: WSZYSTKIE okręty w ramie z końca kroku (bez ruchu względnego); koniec — kadłub albo pole
    this._bezRuchu = true;
    const traf = this._zderzenie(j, P[0], P[1], P[2], x1, y1, z1);
    this._bezRuchu = false;
    const ex = traf ? this._pkt[0] : x1, ey = traf ? this._pkt[1] : y1, ez = traf ? this._pkt[2] : z1;
    this._zdStrzal(P[0], P[1], P[2], dx, dy, dz, v[0], v[1], v[2], bi, ok.id, i, ex, ey, ez);
    this.licz.strzaly++; ok.strzalyLicz++;
  }

  _rakieta(ok, W, i, B, celOk, maCel) {
    const w = W.def[i];
    const k = B.salwa - W.salwa[i];
    W.salwa[i]--;
    W.salwaT[i] = B.odstepSalwy;
    if (W.salwa[i] === 0) W.przel[i] = B.przeladowanie * (1 + (this.los() * 2 - 1) * WALKA.rozrzutPrzeladowania);
    if (this.n >= WALKA.maksPociskow || !this.rakWolne.length) { if (W.salwa[i] === 0) W.rakC[i] = -1; return; }
    // wylot: lufa / port k (wyrzutnia z modelem — kierunek lufy; komora — „góra” mocowania)
    _yp[0] = W.yaw[i]; _yp[1] = w.rodzina ? Math.max(W.pitch[i], 0.7) : 0;
    wylotLufyT(w, _yp, k, _P, _M, _wy, _kd);
    const pos = ok.model.bodies[0].pos;
    this._vPunktu(ok.model.bodies[0].vel, ok.model.bodies[0].angVel, pos, _wy[0], _wy[1], _wy[2], _v);
    // cel: salwa w cele (`salwaRakiet` — okręt i punkt na wyrzutnię) albo punkt celu okrętu; bez celu — 3000 j. wzdłuż wylotu
    let cx = _wy[0] + _kd[0] * 3000, cy = _wy[1] + _kd[1] * 3000, cz = _wy[2] + _kd[2] * 3000;
    let lok = null, lo = 0;
    if (W.rakC[i] >= 0) {
      celOk = this.okretId(W.rakC[i]);
      if (celOk) { lok = W.rakL; lo = i * 3; celOk.model.zRamyT(lok, lo, _ca); cx = _ca[0]; cy = _ca[1]; cz = _ca[2]; }
      if (W.salwa[i] === 0) W.rakC[i] = -1;
    } else if (maCel) { cx = _cel[0]; cy = _cel[1]; cz = _cel[2]; if (celOk) { lok = _celLok; lo = 0; _celLok[0] = W.cel.x; _celLok[1] = W.cel.y; _celLok[2] = W.cel.z; } }
    const ri = this.rakWolne.pop(), r = this.rakiety[ri];
    const lot = this.lot(B), par = this._parRakiety(B.id, !!celOk, lot.zycie);
    wystrzel(r, par, _wy[0], _wy[1], _wy[2], _kd[0], _kd[1], _kd[2], _v[0], _v[1], _v[2], cx, cy, cz, k, B.salwa, this.los);
    this.rakCel[ri] = celOk ? celOk.id : -1;
    if (celOk) { this.rakLok[ri * 3] = lok[lo]; this.rakLok[ri * 3 + 1] = lok[lo + 1]; this.rakLok[ri * 3 + 2] = lok[lo + 2]; }
    const j = this.n++, bi = indeksBroni(B.id);
    this.px[j] = _wy[0]; this.py[j] = _wy[1]; this.pz[j] = _wy[2];
    this.vx[j] = r.vx; this.vy[j] = r.vy; this.vz[j] = r.vz;
    this.ivx[j] = _v[0]; this.ivy[j] = _v[1]; this.ivz[j] = _v[2];
    this.wiek[j] = 0; this.zycie[j] = lot.zycie + 0.5;
    this.bron[j] = bi; this.rodzaj[j] = RODZAJ.RAKIETA; this.strzelec[j] = ok.id; this.mocObj[j] = w.o;
    this.serial[j] = this.nastSerial++; this.rak[j] = ri;
    this._zdStrzal(_wy[0], _wy[1], _wy[2], _kd[0], _kd[1], _kd[2], _v[0], _v[1], _v[2], bi, ok.id, i);
    this.licz.strzaly++; ok.strzalyLicz++;
  }
}
