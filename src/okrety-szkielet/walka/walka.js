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
import { bronOkretu, RODZAJ, RODZINY_WIEZ, lotBroni, nastawyWalki } from './bronie.js';
import { wiezeModelu } from './gniazda.js';
import { SiatkaTrafien, promienOdcinka } from './trafienia.js';
import { parametryRakiety, stanRakiety, wystrzel, krokRakiety } from './rakietyLot.js';
import { wyprzedzenie, liniaPrzezKadlub } from './celowanie.js';
import { POZA_FLOAT } from '../plyty/plyty.js';
import { MAX_MOC } from '../plyty/mocowania.js';
import { prng, DT } from '../stale.js';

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

const _M = new Float64Array(9), _P = new Float64Array(3), _a = new Float64Array(4), _q0 = [0, 0, 0], _q1 = [0, 0, 0], _v = [0, 0, 0];
const _wy = new Float64Array(3), _kd = new Float64Array(3), _cel = new Float64Array(3);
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
  ok.model.zRamy(qx, qy, qz, P);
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
    this.strzelec = new Int32Array(N); this.mocObj = new Int32Array(N);
    this.serial = new Uint32Array(N); this.rak = new Int16Array(N).fill(-1);
    this.nastSerial = 1;
    // rakiety (obiekty stanu `rakietyLot.js` — pula raz) i ich cele
    this.rakiety = Array.from({ length: WALKA.maksRakiet }, () => stanRakiety());
    this.rakWolne = []; for (let i = WALKA.maksRakiet - 1; i >= 0; i--) this.rakWolne.push(i);
    this.rakCel = new Int32Array(WALKA.maksRakiet).fill(-1);
    this.rakLok = new Float64Array(WALKA.maksRakiet * 3);
    this.parRak = new Map();                   // id broni → [parametry, parametry z zapalnikiem okrętu]
    // zdarzenia kroku
    this.strzaly = new Float64Array(WALKA.maksZdarzen * ZD_STRZAL); this.nStrzalow = 0;
    this.trafienia = new Float64Array(WALKA.maksZdarzen * ZD_TRAF); this.nTrafien = 0;
    this.tarczeZd = new Float64Array(WALKA.maksZdarzen * ZD_TARCZA); this.nTarcz = 0;
    this._pkt = new Float64Array(3);           // punkt ostatniego trafienia `_zderzenie` (kadłub albo pole) — koniec wiązki
    this.los = prng(0x3c0a7);
    this._bezRuchu = false;
    this.krokId = 0;
    this.licz = { strzaly: 0, trafienia: 0, pudla: 0, msKrok: 0, msMax: 0, testyOkretow: 0, promienie: 0, msPromienie: 0,
      trafieniaTarcz: 0, testyTarcz: 0, msTarcze: 0 };
  }

  /** Wieże okrętu (leniwie — okręt dodany w biegu dostaje je przy pierwszym kroku). */
  wiezeOkretu(ok) {
    if (!ok.walka) { ok.walka = new WiezeOkretu(ok); ok.walka.zapiszRame(); }
    return ok.walka;
  }
  /** Tarcza okrętu (leniwie; null — model bez tarczy). Ta sama klasa w workerze i w lustrze (migawka pisze jej pola). */
  tarczaOkretu(ok) {
    if (ok.tarcza === undefined) { const def = tarczaModelu(ok.d.klucz); ok.tarcza = def ? new TarczaOkretu(ok, def) : null; }
    return ok.tarcza;
  }
  /** Pole okrętu istnieje: przełącznik sceny i okręt działa (wrak — bez tarczy; gracz zawsze). */
  _poleIstnieje(ok) { return !!this.sc.tarczeWl && (ok === this.sc.gracz || ok.dzialajacy); }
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
    this.nStrzalow = 0; this.nTrafien = 0; this.nTarcz = 0;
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
        if (cid >= 0) { const c = this.okretId(cid); if (c) { c.model.zRamy(this.rakLok[ri * 3], this.rakLok[ri * 3 + 1], this.rakLok[ri * 3 + 2], _v); r.cx = _v[0]; r.cy = _v[1]; r.cz = _v[2]; } }
        let wyb = krokRakiety(r, DT / 2, 0, -Infinity);
        if (!wyb) wyb = krokRakiety(r, DT / 2, 0, -Infinity);
        x1 = r.zyje ? r.x : r.wx; y1 = r.zyje ? r.y : r.wy; z1 = r.zyje ? r.z : r.wz;
        this.vx[i] = r.vx; this.vy[i] = r.vy; this.vz[i] = r.vz;
        if (wyb && !this._zderzenie(i, x0, y0, z0, x1, y1, z1)) {
          // zapalnik zbliżeniowy w próżni — wybuch bez celu (obraz: trafienie w przestrzeń)
          this._zdTraf(x1, y1, z1, 0, 0, 0, 0, 0, 0, this.bron[i], -1, 0, RODZAJ.RAKIETA, this.strzelec[i]);
          this._usun(i); continue;
        }
        if (wyb) { this._usun(i); continue; }
      } else {
        x1 = x0 + this.vx[i] * DT; y1 = y0 + this.vy[i] * DT; z1 = z0 + this.vz[i] * DT;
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
      this.strzelec[i] = this.strzelec[j]; this.mocObj[i] = this.mocObj[j]; this.serial[i] = this.serial[j]; this.rak[i] = this.rak[j];
    }
    this.rak[j] = -1;
  }

  /**
   * Odcinek pocisku i (świat: a z początku kroku → b z końca) w okręty: ruch względny każdego okrętu (a w ramie z
   * początku kroku, b — z końca), pudło, siatka, promień. Najbliższe trafienie → prawo trafienia, zdarzenie; true.
   */
  _zderzenie(i, ax, ay, az, bx, by, bz) {
    const L = this.sc.okrety;
    const lx0 = Math.min(ax, bx), ly0 = Math.min(ay, by), lz0 = Math.min(az, bz), lx1 = Math.max(ax, bx), ly1 = Math.max(ay, by), lz1 = Math.max(az, bz);
    let best = null, bestU = Infinity, bestOk = null, bestT = null;
    const t0 = performance.now();
    for (let k = 0; k < L.length; k++) {
      const ok = L[k], W = ok.walka, B = W.obrys, T = ok.tarcza, pole = !!T && T.blokuje();
      if (ok === this._duch) continue;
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
      if (pole) {
        const tt = performance.now();
        this.licz.testyTarcz++;
        _seg[0] = _q0[0]; _seg[1] = _q0[1]; _seg[2] = _q0[2]; _seg[3] = _q1[0]; _seg[4] = _q1[1]; _seg[5] = _q1[2];
        const wchodzi = wejscieOdcinkaT(T.K, _seg), u = _seg[6];
        this.licz.msTarcze += performance.now() - tt;
        if (wchodzi) {
          const hx = _q0[0] + ddx * u, hy = _q0[1] + ddy * u, hz = _q0[2] + ddz * u;
          if (!T.dziuraW(hx, hy, hz)) {
            if (u < bestU) { bestU = u; best = null; bestOk = ok; bestT = T; _tp[0] = hx; _tp[1] = hy; _tp[2] = hz; }
            continue;
          }
        }
      }
      if (!W.siatka) W.siatka = new SiatkaTrafien(ok);
      const pomin = this.strzelec[i] === ok.id && this.wiek[i] < WALKA.wykluczS ? this.mocObj[i] : -1;
      this.licz.promienie++;
      const traf = promienOdcinka(ok, W.siatka, this.krokId, _q0[0], _q0[1], _q0[2], ddx / len, ddy / len, ddz / len, len, pomin);
      if (traf) { const u = traf.t / len; if (u < bestU) { bestU = u; best = traf; bestOk = ok; bestT = null; } }
    }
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
      t.model.zRamy(c.x, c.y, c.z, _v); _cel[0] = _v[0]; _cel[1] = _v[1]; _cel[2] = _v[2];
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
    const blokada = ok === this.sc.gracz ? blokadaNapedu(this.sc.naped) : !ok.dzialajacy;
    const b0 = ok.model.bodies[0], vb = b0.vel, wb = b0.angVel;
    let celOk = null;
    if (W.cel.tryb === 2) celOk = this.okretId(W.cel.celId);
    for (let i = 0; i < W.n; i++) {
      const w = W.def[i], B = W.bron[i];
      if (W.zyje[i]) { if (!this._zyje(ok, w)) { W.zyje[i] = 0; W.salwa[i] = 0; } }
      if (!W.zyje[i]) continue;
      if (W.przel[i] > 0) W.przel[i] = Math.max(0, W.przel[i] - DT);
      if (W.salwaT[i] > 0) W.salwaT[i] = Math.max(0, W.salwaT[i] - DT);
      ramaWiezy(ok, w, _P, _M);
      // salwa rakiet w toku — wychodzi niezależnie od spustu
      if (W.salwa[i] > 0) { if (W.salwaT[i] <= 0) this._rakieta(ok, W, i, B, celOk, maCel); continue; }
      if (!maCel) { W.blad[i] = 9; continue; }
      // punkt celowania z wyprzedzeniem (pocisk dziedziczy prędkość strzelca → prędkość względna celu)
      let tx = _cel[0], ty = _cel[1], tz = _cel[2];
      if (celOk && B.rodzaj === RODZAJ.POCISK && B.predkosc > 0) {
        const vp = this.lot(B).predkosc;
        const cv = celOk.model.bodies[0].vel;
        wyprzedzenie(tx - _P[0], ty - _P[1], tz - _P[2], cv.x - vb.x, cv.y - vb.y, cv.z - vb.z, vp, _a);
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
      if (!W.ogien[w.grupa] || W.przel[i] > 0 || blokada) continue;
      // wieże NPC z AI (`W.tylkoWZasiegu`, krok 5): spust tylko na cel w zasięgu broni tej wieży
      // zasięg po nastawach (`this.lot(B)` — ta sama droga co życie pocisku i mózg AI), nie `B.zasieg` z karty
      if (W.tylkoWZasiegu) { const zs = this.lot(B).zasieg; if ((tx - _P[0]) ** 2 + (ty - _P[1]) ** 2 + (tz - _P[2]) ** 2 > zs * zs) continue; }
      if (B.rodzaj === RODZAJ.RAKIETA) { W.salwa[i] = B.salwa; W.salwaT[i] = 0; this._rakieta(ok, W, i, B, celOk, maCel); continue; }
      if (bl > WALKA.progCelowania) continue;
      // linia ognia przez własny kadłub (rama M ≈ P0 mapy modelu)
      wylotLufy(w, W.yaw[i], W.pitch[i], 0, _P, _M, _wy, _kd);
      ok.model.doRamy(_wy[0], _wy[1], _wy[2], _q0); ok.model.doRamy(tx, ty, tz, _q1);
      if (liniaPrzezKadlub(ok.d.mapa, _q0[0], _q0[1], _q0[2], _q1[0], _q1[1], _q1[2])) { W.blad[i] = Math.max(bl, WALKA.progCelowania * 1.01); continue; }
      this._strzal(ok, W, i, B, vb, wb);
      W.przel[i] = B.przeladowanie * (1 + (this.los() * 2 - 1) * WALKA.rozrzutPrzeladowania);
    }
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
      wylotLufy(w, W.yaw[i], W.pitch[i], k, _P, _M, _wy, _kd);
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
    this.bron[j] = bi; this.rodzaj[j] = RODZAJ.WIAZKA; this.strzelec[j] = ok.id; this.mocObj[j] = w.o; this.wiek[j] = 0;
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
    if (this.n >= WALKA.maksPociskow || !this.rakWolne.length) return;
    // wylot: lufa / port k (wyrzutnia z modelem — kierunek lufy; komora — „góra” mocowania)
    wylotLufy(w, W.yaw[i], w.rodzina ? Math.max(W.pitch[i], 0.7) : 0, k, _P, _M, _wy, _kd);
    const pos = ok.model.bodies[0].pos;
    this._vPunktu(ok.model.bodies[0].vel, ok.model.bodies[0].angVel, pos, _wy[0], _wy[1], _wy[2], _v);
    // cel: punkt celu okrętu; bez celu — 3000 j. wzdłuż wylotu
    let cx = _wy[0] + _kd[0] * 3000, cy = _wy[1] + _kd[1] * 3000, cz = _wy[2] + _kd[2] * 3000;
    if (maCel) { cx = _cel[0]; cy = _cel[1]; cz = _cel[2]; }
    const ri = this.rakWolne.pop(), r = this.rakiety[ri];
    const lot = this.lot(B), par = this._parRakiety(B.id, !!celOk, lot.zycie);
    wystrzel(r, par, _wy[0], _wy[1], _wy[2], _kd[0], _kd[1], _kd[2], _v[0], _v[1], _v[2], cx, cy, cz, k, B.salwa, this.los);
    this.rakCel[ri] = celOk ? celOk.id : -1;
    if (celOk) { const c = W.cel; this.rakLok[ri * 3] = c.x; this.rakLok[ri * 3 + 1] = c.y; this.rakLok[ri * 3 + 2] = c.z; }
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
