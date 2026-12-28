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
//
// WODA PLANETY (`wodaPlanety.js`, tylko z `sc.planeta21`): lustro przecięte przez odcinek kroku albo wiązkę skraca go — okręt
// i maszyna przed wodą dalej obrywają, za nią nie; pocisk ginie ze zdarzeniem `ZD_WODA`.
import { MASTER_WEAPONS, shieldImpactClass } from '../../data/weapons.js';
import { shipPowerOn } from '../../game/shipPower.js';
import { TarczaOkretu, tarczaModelu, KLASA_TARCZY } from '../tarcze/tarcza.js';
import { wejscieOdcinka, wejscieOdcinkaT, normalnaPola } from '../tarcze/ksztalt.js';
import { bronOkretu, RODZAJ, RODZINY_WIEZ, GRUPY, lotBroni, nastawyWalki } from './bronie.js';
import { wiezeModelu } from './gniazda.js';
import { CZESC, punktCzesci } from './czesci.js';
import { SiatkaTrafien, promienOdcinka, promienOdcinkaT } from './trafienia.js';
import { parametryRakiety, stanRakiety, wystrzel, krokRakiety, wypuscMikrorakiete } from './rakietyLot.js';
import { wyprzedzenieT, liniaOgniaZajeta } from './celowanie.js';
import { AUTOMAT, wybierzCelWiezy, wskazanyWazny, wrogAutomatu, celeSalwy, punktSrodkaKadluba, punktWKolumnie } from './automat.js';
import { MaleCele, RODZAJ_MALEGO, MALE_CELE, wrogieI } from './maleCele.js';
import { hpRakiety, promienRakiety, wiezaPd, wiezaPdBezCelu, krokObronyOkretu, stanObrony, PD_BRONI, PD_OBRAZENIA, trafienieMalych,
  promienWMale, TRYB_PD, PD_FLAK, odlamkiFlaku } from './obronaPunktowa.js';
import { indeksStrony } from '../ai/strony.js';
import { OdlamkiWWodzie, WodaPlanety, ZD_WODA } from './wodaPlanety.js';
import { ZasobyOkretu } from './zasoby.js';
const STRONA_GRACZA = indeksStrony('gracz');
import { POZA_FLOAT } from '../plyty/plyty.js';
import { MAX_MOC } from '../plyty/mocowania.js';
import { prng, DT } from '../stale.js';

export const WALKA = Object.freeze({
  maksPociskow: 4096, maksRakiet: 1024, maksZdarzen: 1024,
  lufNaKrok: 12,             // łamanie okrętów włączone: tyle luf okrętu strzela w jednym kroku, reszta gotowych w następnych
  progCelowania: 0.04,       // [rad] |Δ kursu| + |Δ pochylenia| — wieża strzela
  // czas życia pocisku i rakiety, zasięg po mnożniku nowej gry — `lotBroni` (`bronie.js`, nastawy `Walka.nastawy`)
  wykluczS: 0.12,            // [s] mocowanie własnej wieży nie łapie pocisku tuż po wylocie
  rozrzutPrzeladowania: 0.06 // przeładowanie × (1 ± tyle) — wieże okrętu nie strzelają w tej samej klatce
});

/** Indeks broni w migawce (stała kolejność kart gry). */
export const ID_BRONI = Object.freeze(Object.keys(MASTER_WEAPONS));
const INDEKS_BRONI = new Map(ID_BRONI.map((id, i) => [id, i]));
export const indeksBroni = (id) => INDEKS_BRONI.get(id) ?? -1;
/** Broń MASZYN (karta `mountType: 'fighter'`, rdzeń `mysliwce/`) po indeksie broni: pocisk maszyny — strona `stronaP`,
 *  omija okręty i maszyny niewrogie, trafia maszyny wroga (`sc.mysliwce.trafOdcinek`). */
export const BRON_MASZYN = Uint8Array.from(ID_BRONI, (id) => (MASTER_WEAPONS[id]?.mountType === 'fighter' ? 1 : 0));

/** Rozmiary rekordów zdarzeń (Float64Array). */
export const ZD_STRZAL = 15;    // wylot 3, kierunek 3, prędkość strzelca 3, broń, okręt, wieża, koniec wiązki XYZ lub [NaN, NaN, nr lufy działa]
export const ZD_TRAF = 15;      // punkt 3, normalna 3, prędkość celu 3, broń, okręt, oderwane, rodzaj, strzelec, płyta (−1 bez płyty)
/**
 * Rodzaj zdarzenia trafienia (pole 12 `ZD_TRAF`) „mały cel zestrzelony w locie” (obrona punktowa): punkt = miejsce celu,
 * prędkość = prędkość celu, broń = broń celu (rakieta), okręt −1, strzelec = okręt, którego PD go zestrzelił. Pozostałe
 * wartości pola — `RODZAJ` pocisku (`bronie.js`: 0 pocisk, 1 rakieta, 2 wiązka).
 */
export const ZD_ZESTRZELENIE = 3;
/** Rozdział Hydry, pole 12 ZD_TRAF. Pozycja, prędkość i broń nosiciela, okręt −1, strzelec wyrzutni. */
export const ZD_ROZDZIAL = 4;
/**
 * Trafienie w POLE (16 liczb): okręt, punkt ramy M 3, normalna ramy M 3, obrażenia, klasa (`KLASA_TARCZY`), rodzaj, broń,
 * punkt świata 3, HP tarczy po trafieniu (udział 0…1), strzelec.
 */
export const ZD_TARCZA = 16;
/** Klasa trafienia tarczy na indeks broni (`shieldImpactClass` karty — „special” tylko ciężki wolny strzał). */
// PROMIEŃ WYBUCHU rakiety [j.] — `explosionRadius` karty (stara gra: obrażenia obszarowe w tym promieniu, `_applyBlastDamage`)
const WYBUCH_BRONI = Float64Array.from(ID_BRONI, (id) => Math.max(24, Number(MASTER_WEAPONS[id].explodeRadius) || Number(MASTER_WEAPONS[id].explosionRadius) || 48));
const KLASA_BRONI = Object.freeze(ID_BRONI.map((id) => KLASA_TARCZY[shieldImpactClass(id)] ?? KLASA_TARCZY.main));
/**
 * Klasa trafienia tarczy broni TESTOWEJ sceny (`BRONIE` dema: `strzelSwiat`, F7) — z karty broni, którą udaje (ta sama
 * reguła `shieldImpactClass` co wieże): lekka = Tempest Mk II, ciężka = Yamato L, rakieta = Cruise Missile Rack.
 */
export const KLASA_BRONI_TESTOWEJ = Object.freeze({
  lekka: KLASA_TARCZY[shieldImpactClass('railgun_mk2')] ?? KLASA_TARCZY.main,
  ciezka: KLASA_TARCZY[shieldImpactClass('special_yamato_l')] ?? KLASA_TARCZY.main,
  rakieta: KLASA_TARCZY[shieldImpactClass('missile_rack')] ?? KLASA_TARCZY.main
});

const TWO_PI = Math.PI * 2;

/** W ręcznym hipercruise szybki okręt pomija styki fizyczne, ale pozostaje celem dla AI i broni. */
export function duchSceny(sc) {
  const o = sc.naped?.wyj;
  return o?.duch && !o.reczny3D ? sc.gracz : null;
}

/** Broń gracza zablokowana przez skok, ładowanie albo hipercruise (również podczas hamowania). */
export function blokadaNapedu(n) {
  if (!n) return false;
  if (n.wyj && (n.wyj.duch || n.wyj.reczny3D)) return true;
  return !!(n.warp && n.warp.state && n.warp.state !== 'idle');
}

/** Stan wież jednego okrętu (rdzeń; lustro trzyma te same tablice z migawki). */
export class WiezeOkretu {
  constructor(ok) {
    this.ok = ok;
    this.def = wiezeModelu(ok.d);
    const n = this.n = this.def.length;
    this.yaw = new Float32Array(n); this.pitch = new Float32Array(n);
    this.przel = new Float32Array(n);          // przeładowanie pozostałe [s]
    this.ladowanie = new Float32Array(n);      // postęp ładowania działa szynowego (0…1)
    this.lufa = new Uint8Array(n);             // następna lufa wieży bijącej na przemian
    this.salwa = new Uint8Array(n); this.salwaT = new Float32Array(n);
    this.zyje = new Uint8Array(n).fill(1);
    this.blad = new Float32Array(n).fill(9);   // błąd celowania [rad]
    this.bron = this.def.map((w) => bronOkretu(w.bron));
    this.bi = Int16Array.from(this.def, (w) => indeksBroni(w.bron));   // indeks broni w kolejności kart (zdarzenia, PD)
    this.zasoby = new ZasobyOkretu(ok.d.klucz, this.bron);              // energia z reaktora i amunicja (nastawa `zasoby`)
    for (let i = 0; i < n; i++) { this.yaw[i] = this.def[i].yaw0; this.pitch[i] = this.bron[i].katWyrzutu; }
    // OBRONA PUNKTOWA (`obronaPunktowa.js`): wieże grupy OBRONA same biją małe cele — stan tylko, gdy model je ma
    this.nPd = 0; for (const w of this.def) if (w.grupa === GRUPY.OBRONA) this.nPd++;
    this.pd = this.nPd ? stanObrony(n) : null;
    // cel okrętu: 0 brak, 1 punkt świata (x, y, z), 2 okręt `celId` + punkt w jego ramie M (x, y, z)
    this.cel = { tryb: 0, x: 0, y: 0, z: 0, celId: -1 };
    this.ogien = new Uint8Array(8);           // grupa → trzymany spust
    this.tylkoWZasiegu = false;                // AI (krok 5): wieża strzela tylko na cel w swoim zasięgu
    // AUTOMAT (`automat.js`): grupy na automacie, cele wskazane (id w kolejności), cel automatu i salwy rakiet na wieżę
    this.auto = new Uint8Array(8); this.autoMaska = 0;
    this.wsk = new Int32Array(AUTOMAT.maksWskazanych); this.nWsk = 0;
    this.celA = new Int32Array(n).fill(-1); this.celL = new Float64Array(n * 3); this.celT = new Float32Array(n); this.celNowy = new Uint8Array(n);
    this.rakC = new Int32Array(n).fill(-1); this.rakL = new Float64Array(n * 3);
    // SKUPIENIE OGNIA (`czesci.js`): automat i salwa biją w jedną część okrętu `skupCel` (−1 — brak), aż padnie. `skupP` — jej miejsce
    // w ramie M celu, `rakS` — wyrzutnia leci dokładnie w część (bez przesuwania punktu w głąb kadłuba)
    this.skupCel = -1; this.skupRodzaj = 0; this.skupNr = 0; this.skupP = new Float64Array(3); this.rakS = new Uint8Array(n);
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

  /** Początek lotu w ramie sprzed ruchu celu. Koniec odcinka już w bieżącej ramie M. */
  doPoprzedniejRamy(x, y, z, out) {
    const p = this.poprz, R = p.R;
    const dx = x - p.pos[0], dy = y - p.pos[1], dz = z - p.pos[2];
    out[0] = R[0]*dx + R[3]*dy + R[6]*dz - p.sh[0];
    out[1] = R[1]*dx + R[4]*dy + R[7]*dz - p.sh[1];
    out[2] = R[2]*dx + R[5]*dy + R[8]*dz - p.sh[2];
  }
}

const _M = new Float64Array(9), _P = new Float64Array(3), _a = new Float64Array(4), _q0 = new Float64Array(3), _q1 = new Float64Array(3), _v = [0, 0, 0];
const _q2 = new Float64Array(3), _td = new Float64Array(6);
const _qr = new Float64Array(3), _tq = new Float64Array(3), _yp = new Float64Array(2);
const _wy = new Float64Array(3), _kd = new Float64Array(3), _cel = new Float64Array(3), _ca = new Float64Array(3), _celLok = new Float64Array(3), _wE = new Float64Array(7);
const _lokR = new Float64Array(3);   // punkt celu rakiety w kolumnie kadłuba (`punktWKolumnie`)
const _tp = new Float64Array(3), _tn = [0, 0, 0], _seg = new Float64Array(7);

/**
 * Rama wieży i w świecie: czop → P (3), osie wieży (kolumny: przód, lewo, góra) → M (3×3 wierszami). Mocowanie: poza
 * obiektu `def.o` (rama M) i rama M okrętu; wieża dolna — obrót o 180° wokół osi przód; mocowanie pochylone (`w.osie`,
 * 3×3 wierszami w ramie P0: kolumny przód, lewo, oś obrotu = normalna płyty) — pełny obrót zamiast znaku `gora`.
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
  // osie: Rm · Ro · B, B = diag(1, g, g) — albo pełna orientacja pochylonego mocowania (`w.osie`, gniazda.js)
  const g = w.gora, O = w.osie;
  if (O) {
    for (let r = 0; r < 3; r++) {
      const s0 = Rm[r * 3] * A[b] + Rm[r * 3 + 1] * A[b + 4] + Rm[r * 3 + 2] * A[b + 8];
      const s1 = Rm[r * 3] * A[b + 1] + Rm[r * 3 + 1] * A[b + 5] + Rm[r * 3 + 2] * A[b + 9];
      const s2 = Rm[r * 3] * A[b + 2] + Rm[r * 3 + 1] * A[b + 6] + Rm[r * 3 + 2] * A[b + 10];
      M[r * 3] = s0 * O[0] + s1 * O[3] + s2 * O[6];
      M[r * 3 + 1] = s0 * O[1] + s1 * O[4] + s2 * O[7];
      M[r * 3 + 2] = s0 * O[2] + s1 * O[5] + s2 * O[8];
    }
    return P;
  }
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
    // komora pionowa: porty wzdłuż osi przód (−5, 0, 5 j. × skala), 2 j. nad czopem; tuba (wyloty torped M-14): dwa porty
    // w poprzek, 1 j. przed czołem, wylot w osi przód mocowania
    if (w.tuba) { lx = 1; ly = (k & 1 ? 1.5 : -1.5) * s; lz = (k & 2 ? 0.5 : -0.5) * (w.rozstawRzedow || 0); dx = 1; dy = 0; dz = 0; }
    else { lx = ((k % 3) - 1) * 5 * s; ly = 0; lz = 2; dx = 0; dy = 0; dz = 1; }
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

/** Tor z punktu P [3] w kierunku D [3] (świat) przez własny okręt `ok` wieży `w` (test i narzędzia; `Walka._torWlasny`). */
export function torPrzezWlasnyOkret(walka, ok, w, P, D) {
  _wy[0] = P[0]; _wy[1] = P[1]; _wy[2] = P[2]; _td[0] = D[0]; _td[1] = D[1]; _td[2] = D[2];
  return walka._torWlasny(ok, walka.wiezeOkretu(ok), w);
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
    // rakieta uzbrojona: wyszła z obrysu własnego okrętu (przedtem go nie trafia — skręca do celu, tor przy wyjściu nic nie mówi)
    this.uzbr = new Uint8Array(N);
    // przyspieszenie pionowe pocisku [j/s²] (bomba lotnicza maszyny — spadek ku kadłubowi celu; reszta 0): tor dokładny w kroku
    this.az = new Float32Array(N);
    this.nastSerial = 1;
    // rakiety (obiekty stanu `rakietyLot.js` — pula raz) i ich cele
    this.rakiety = Array.from({ length: WALKA.maksRakiet }, () => stanRakiety());
    this.rakWolne = []; for (let i = WALKA.maksRakiet - 1; i >= 0; i--) this.rakWolne.push(i);
    this.rakCel = new Int32Array(WALKA.maksRakiet).fill(-1);
    this.rakLok = new Float64Array(WALKA.maksRakiet * 3);
    this.parRak = new Map();                   // id broni → [parametry, parametry z zapalnikiem okrętu]
    // MAŁE CELE (`maleCele.js`): rakiety w locie są w rejestrze (slot na rakietę), obrona punktowa je zestrzeliwuje
    this.male = new MaleCele();
    this.rakSlot = new Int32Array(WALKA.maksRakiet).fill(-1);
    this.rakGen = new Uint32Array(WALKA.maksRakiet);            // wcielenie slotu rakiety (`usun` / `przesun` z `gen`)
    // cel-maszyna rakiety (`rakCel` = −2 − slot puli `sc.mysliwce`): generacja slotu maszyny — slot użyty ponownie nie przejmuje rakiety
    this.rakGenM = new Uint32Array(WALKA.maksRakiet);
    this.rakBron = new Int16Array(WALKA.maksRakiet);
    this.rakZestrzel = new Uint8Array(WALKA.maksRakiet);   // zestrzelona — pocisk puli zdejmie się w swoim przebiegu
    this._rakietaZestrzelona = (s, ri, sprawca) => this.rakietaZestrzelona(ri, sprawca);
    this.male.obsluga(RODZAJ_MALEGO.RAKIETA, this._rakietaZestrzelona);
    // obrona punktowa: przełącznik (rozkaz `obronaPunktowa`, przeżywa reset sceny), pociski PD w locie
    this.pdTryb = TRYB_PD.WSZYSCY;
    this.nPd = 0;
    // STRONA POCISKU (indeks `indeksStrony` strony strzelca w chwili strzału) — KAŻDY pocisk, rakieta i wiązka: JEDNO pole
    // strony pocisku dla wszystkich filtrów (PD: małe cele i okręty tylko wrogie; przy myśliwcach — ich IFF bez drugiej tablicy)
    this.stronaP = new Uint8Array(N);
    this._pdIdx = new Int32Array(MALE_CELE.maks).fill(-1);
    this._mw = new Float64Array(2); this._segPd = new Float64Array(6); this._segWody = new Float64Array(6);
    this._pdZycie = new Float64Array(1);
    this._pdDlugosc = new Float64Array(1);              // długość następnej wiązki PD [j.] (do celu z zapasem; 0 — zasięg broni)                // życie następnego pocisku PD [s] (do celu z zapasem; 0 — lot broni)
    this._zestrzWLocie = 0;                             // rakiety zestrzelone w pętli pocisków (zdjęcie na jej końcu)
    this._wLocie = false;                               // trwa pętla pocisków (`_lotPociskow`) — zestrzelenie bez `_usun`
    this._pdLos = new Uint32Array([0x9e3779b9]);     // losowość PD (`losPd`: rozrzut, przeładowanie) — własny strumień
    this._celeS = new Int32Array(32); this._celeD = new Float64Array(32);   // cele salwy rakiet (bez alokacji)
    // zdarzenia kroku
    this.strzaly = new Float64Array(WALKA.maksZdarzen * ZD_STRZAL); this.nStrzalow = 0;
    this.trafienia = new Float64Array(WALKA.maksZdarzen * ZD_TRAF); this.nTrafien = 0;
    this.tarczeZd = new Float64Array(WALKA.maksZdarzen * ZD_TARCZA); this.nTarcz = 0;
    this.woda = new WodaPlanety(N);
    this.odlamkiWody = new OdlamkiWWodzie();
    this.wodaZd = new Float64Array(WALKA.maksZdarzen * ZD_WODA); this.nWody = 0;
    this._pkt = new Float64Array(3);           // punkt ostatniego trafienia `_zderzenie` (kadłub albo pole) — koniec wiązki
    this.los = prng(0x3c0a7);
    this._bezRuchu = false;
    this.krokId = 0;
    this.licz = { strzaly: 0, trafienia: 0, pudla: 0, msKrok: 0, msMax: 0, testyOkretow: 0, promienie: 0, msPromienie: 0, wlasnyTor: 0, torTesty: 0,
      trafieniaTarcz: 0, testyTarcz: 0, msTarcze: 0, zestrzelone: 0, pdStrzaly: 0, pdTrafienia: 0, pdLimit: 0, pdWlasnyTor: 0, pdLinia: 0,
      // los rakiet (narzędzia: salwa policzona do końca — wystrzelone = zestrzelone + kadłub + tarcza + próżnia + koniec życia)
      rakWystrzelone: 0, rakKadlub: 0, rakTarcza: 0, rakProznia: 0, rakKoniec: 0, rakObok: 0, rakRozdzielone: 0, rakWoda: 0, woda: 0, bryly: 0, ring: 0,
      maszynySpodPola: 0, maszynyPrzezDziure: 0, maszynyBezPola: 0 };
  }

  /** Wieże okrętu (leniwie — okręt dodany w biegu dostaje je przy pierwszym kroku). */
  wiezeOkretu(ok) {
    if (!ok.walka) { ok.walka = new WiezeOkretu(ok); ok.walka.zapiszRame(); if (ok === this.sc.gracz) this.sc.nalozWyposazenie?.(ok); }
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
    if (ok.tarcza === undefined) {
      const def = tarczaModelu(ok.d.klucz);
      ok.tarcza = def ? new TarczaOkretu(ok, def, this.sc.tarczeMocne) : null;
    }
    return ok.tarcza;
  }
  /** Zdarzenia kroku od nowa: na początku kroku i w workerze PRZED rozkazem z wynikiem (wynik niesie tylko zdarzenia
   *  rozkazu — inaczej zdarzenia ostatniego kroku szły do strony drugi raz). */
  zerujZdarzenia() { this.nStrzalow = 0; this.nTrafien = 0; this.nTarcz = 0; this.nWody = 0; this.odlamkiWody.n = 0; }
  /** Pole okrętu istnieje: przełącznik sceny i okręt działa (wrak — bez tarczy; gracz zawsze). */
  _poleIstnieje(ok) { return !!this.sc.tarczeWl && shipPowerOn(ok) && (ok === this.sc.gracz ? !ok.zniszczony : ok.dzialajacy); }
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
  /** Obrona punktowa (`TRYB_PD`: wszyscy / gracz / wrogowie / wył.) — rozkaz `obronaPunktowa`; zły tryb — bez zmian. */
  ustawObrone(tryb) {
    for (const k in TRYB_PD) if (TRYB_PD[k] === tryb) { this.pdTryb = tryb; break; }
    return this.pdTryb;
  }
  /** Obrona punktowa okrętu `id` jawnie: true — działa także bez AI (narzędzia, sceny pomiaru PD), false / null — zwykła reguła. */
  obronaOkretu(id, wl) {
    const ok = this.okretId(id);
    if (!ok) return false;
    ok.pdJawna = !!wl;
    return true;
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
    if (!ok || (trzymaj && grupa > 0 && !shipPowerOn(ok))) return false;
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
   * Skupienie ognia na części okrętu `celId` (−1 — koniec): rodzaj i numer z `CZESC`, a dla zwykłego punktu kadłuba x, y, z w ramie M celu.
   * Działa na wieże na automacie i salwy rakiet, dopóki okręt jest na liście wskazanych. Kończy się samo, gdy część padnie.
   */
  skupienie(okretId, celId, rodzaj = CZESC.PUNKT, nr = 0, x = 0, y = 0, z = 0) {
    const ok = this.okretId(okretId);
    if (!ok) return false;
    const W = this.wiezeOkretu(ok), t = celId >= 0 ? this.okretId(celId) : null;
    W.skupCel = t && t !== ok ? t.id : -1; W.skupRodzaj = rodzaj | 0; W.skupNr = nr | 0;
    W.skupP[0] = x; W.skupP[1] = y; W.skupP[2] = z;
    W.celT.fill(0); W.celNowy.fill(1);
    return W.skupCel >= 0;
  }
  /** Raz na krok: miejsce części z bieżącej pozy. Cel zniknął albo część padła — wieże wracają do zwykłego wyboru punktu. */
  _krokSkupienia(W) {
    const t = this.okretId(W.skupCel);
    if (t && wskazanyWazny(this.sc, t, this._duch) && (W.skupRodzaj === CZESC.PUNKT || punktCzesci(this.sc, t, W.skupRodzaj, W.skupNr, W.skupP))) return;
    W.skupCel = -1; W.celT.fill(0); W.celNowy.fill(1);
  }
  /**
   * Salwa rakiet w cele (klawisz 3): gotowe wyrzutnie grupy RAKIETY po kolei między cele wskazane w zasięgu rakiet po
   * mnożniku, bez nich — wrogów w tym zasięgu (`celeSalwy`). Wynik: `W.salwaNr` (+1), `W.salwaCele` (liczba celów; −1
   * broń zablokowana, −2 — brak żywych wyrzutni, −3 — żadna gotowa wyrzutnia nie dostała energii albo jest pusta),
   * `W.salwaWyrz` (wyrzutnie, które poszły). Rakiety wychodzą od najbliższego kroku walki.
   */
  salwaRakiet(okretId) {
    const ok = this.okretId(okretId);
    if (!ok) return 0;
    const W = this.wiezeOkretu(ok);
    W.salwaNr++; W.salwaCele = 0; W.salwaWyrz = 0;
    if (!shipPowerOn(ok) || (ok === this.sc.gracz ? (blokadaNapedu(this.sc.naped) || ok.zniszczony) : !ok.dzialajacy)) { W.salwaCele = -1; return 0; }
    let zas = 0;
    for (let i = 0; i < W.n; i++) if (W.def[i].grupa === GRUPY.RAKIETY && W.zyje[i]) { const z = this.lot(W.bron[i]).zasieg; if (z > zas) zas = z; }
    if (!(zas > 0)) { W.salwaCele = -2; return 0; }
    const duch = duchSceny(this.sc);
    const n = celeSalwy(this, ok, W, zas, duch, this._celeS, this._celeD);
    W.salwaCele = n;
    if (!n) return 0;
    const Z = this.nastawy.zasoby ? W.zasoby : null;
    let k = 0, puste = 0;
    for (let i = 0; i < W.n; i++) {
      if (W.def[i].grupa !== GRUPY.RAKIETY || !W.zyje[i] || W.salwa[i] > 0 || W.przel[i] > 0) continue;
      const t = this.okretId(this._celeS[k % n]);
      if (Z && !Z.bierz(i)) { puste++; continue; }
      if (Z) Z.wystrzelone(i);
      k++;
      if (!t) continue;
      W.rakC[i] = t.id;
      W.rakS[i] = t.id === W.skupCel ? 1 : 0;
      if (W.rakS[i]) { _v[0] = W.skupP[0]; _v[1] = W.skupP[1]; _v[2] = W.skupP[2]; } else punktSrodkaKadluba(t.d.obrys, this.los, 0, _v);
      W.rakL[i * 3] = _v[0]; W.rakL[i * 3 + 1] = _v[1]; W.rakL[i * 3 + 2] = _v[2];
      W.salwa[i] = W.bron[i].salwa; W.salwaT[i] = 0;
    }
    W.salwaWyrz = k;
    if (!k && puste) W.salwaCele = -3;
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
    this._duch = duchSceny(this.sc);
    const L = this.sc.okrety;
    for (let i = 0; i < L.length; i++) this._obrys(this.wiezeOkretu(L[i]));
    // tarcze: stany, odbudowa, stygnięcie (przed lotem — trafienia tego kroku liczą się z bieżącym stanem pola)
    for (let i = 0; i < L.length; i++) { const T = this.tarczaOkretu(L[i]); if (T) T.krok(DT, this._poleIstnieje(L[i])); }
    this._lotPociskow();
    this.odlamkiWody.krok(this.sc);
    for (let i = 0; i < L.length; i++) this._wieze(L[i]);
    this.sc.superbronie?.krok();   // Hexlance potrzebuje jeszcze ram z początku kroku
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
    // Gracz może w jednym kroku przelecieć przez pocisk. Test wstępny obejmuje całą drogę do testu w ruchu względnym.
    if (W.ok === this.sc.gracz && this.sc.naped?.wyj?.reczny3D && W.poprz.ok) {
      const pos = W.ok.model.ramaM.pos;
      for (let i = 0; i < 3; i++) {
        const d = W.poprz.pos[i] - pos[i];
        B[d < 0 ? i : i + 3] += d;
      }
    }
  }

  /**
   * Rakieta `ri` zestrzelona w locie (obsługa rejestru małych celów — `MaleCele.zadaj`): zdarzenie `ZD_ZESTRZELENIE`
   * (mały wybuch w miejscu rakiety, bez obrażeń dla celu), rakieta gaśnie; pocisk puli zdejmuje się w swoim przebiegu.
   */
  rakietaZestrzelona(ri, sprawca) {
    const r = this.rakiety[ri];
    this.rakSlot[ri] = -1; this.rakZestrzel[ri] = 1;
    if (!r.zyje) return;
    r.zyje = false;
    this.licz.zestrzelone++;
    this._zdTraf(r.x, r.y, r.z, 0, 0, 0, r.vx, r.vy, r.vz, this.rakBron[ri], -1, 0, ZD_ZESTRZELENIE, sprawca);
    // poza pętlą pocisków (laser PD w kroku wież): pocisk rakiety zdjęty od razu — migawka tego kroku już go nie niesie
    // (inaczej rysowałby się jeszcze krok); w pętli pocisków zdejmuje go jego własny przebieg (`rakZestrzel`)
    if (!this._wLocie) { for (let j = 0; j < this.n; j++) if (this.rak[j] === ri) { this._usun(j); break; } }
    else this._zestrzWLocie++;   // w pętli pocisków — zdjęcie na jej końcu (migawka kroku bez zestrzelonej: smuga kończy się tu)
  }

  /**
   * WYBUCH OBOK KADŁUBA: rakieta odpaliła bez trafienia (zapalnik na punkcie celu we wnęce, przerwie między modułami,
   * dziurze po wcześniejszych trafieniach) — odcinek dalej po torze na promień wybuchu karty (`WYBUCH_BRONI`); kadłub albo
   * pole na nim — trafienie tam (te same prawa i liczniki co trafienie w locie). Odpowiednik obrażeń obszarowych starej
   * gry w promieniu `explosionRadius`, bez kuli: jeden punkt, ten, w który wybuch idzie.
   */
  _wybuchObok(i, x, y, z) {
    const vx = this.vx[i], vy = this.vy[i], vz = this.vz[i];
    const v = Math.sqrt(vx * vx + vy * vy + vz * vz);
    if (v < 1e-6) return false;
    const s = WYBUCH_BRONI[this.bron[i]] / v;
    this._bezRuchu = true;
    const t = this._zderzenie(i, x, y, z, x + vx * s, y + vy * s, z + vz * s);
    this._bezRuchu = false;
    if (t) this.licz.rakObok++;
    return t;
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
    this._wLocie = true;
    const wp = this.sc.planeta21?.pole ? this.sc.planeta21 : null, wk = this.woda.kiedy, SG = this._segPd;
    let i = 0;
    while (i < this.n) {
      const ri = this.rak[i];
      let mokro = false;
      let x0 = this.px[i], y0 = this.py[i], z0 = this.pz[i], x1, y1, z1;
      if (ri >= 0) {
        // zestrzelona przez obronę punktową (zdarzenie już poszło w `rakietaZestrzelona`) — bez wybuchu na celu
        if (this.rakZestrzel[ri]) { this._usun(i); continue; }
        const r = R[ri];
        // cel rakiety na okręcie: punkt w jego ramie M → świat (naprowadzanie na ruchomy cel)
        const cid = this.rakCel[ri];
        if (cid >= 0) { const c = this.okretId(cid); if (c) { c.model.zRamyT(this.rakLok, ri * 3, _v); r.cx = _v[0]; r.cy = _v[1]; r.cz = _v[2]; } }
        else if (cid <= -2 && this.sc.mysliwce) {   // cel — maszyna (slot, generacja); zginęła albo slot ma nową maszynę — rakieta leci na ostatni punkt
          if (this.sc.mysliwce.punktMaszyny(-2 - cid, this.rakGenM[ri], _v)) { r.cx = _v[0]; r.cy = _v[1]; r.cz = _v[2]; } else this.rakCel[ri] = -1;
        }
        // Rozdział przed ruchem. Pierwszy krok mikrorakiet zastępuje krok nosiciela, także po zamianie slotu w _usun.
        if (r.par.rodzaj === 'hydra' && r.faza >= 2 && this.uzbr[i] && this._rozdzielHydre(i, ri, r)) {
          this._usun(i); continue;
        }
        let wyb = krokRakiety(r, DT / 2, 0, -Infinity);
        if (!wyb) wyb = krokRakiety(r, DT / 2, 0, -Infinity);
        x1 = r.zyje ? r.x : r.wx; y1 = r.zyje ? r.y : r.wy; z1 = r.zyje ? r.z : r.wz;
        if (!this.uzbr[i]) this._uzbroj(i, x1, y1, z1);
        this.vx[i] = r.vx; this.vy[i] = r.vy; this.vz[i] = r.vz;
        if (this.rakSlot[ri] >= 0) this.male.przesun(this.rakSlot[ri], this.rakGen[ri], x1, y1, z1, r.vx, r.vy, r.vz);
        if (wp && (wyb || this.wiek[i] >= Math.abs(wk[i]))) {
          SG[0] = x0; SG[1] = y0; SG[2] = z0; SG[3] = x1; SG[4] = y1; SG[5] = z1;
          mokro = this.woda.odcinek(wp, i, this.wiek[i], SG, 1200);
          if (mokro) { x1 = SG[3]; y1 = SG[4]; z1 = SG[5]; }
        }
        if (wyb && !mokro && !this._zderzenie(i, x0, y0, z0, x1, y1, z1) && !this._wybuchObok(i, x1, y1, z1)) {
          // zapalnik zbliżeniowy w próżni — wybuch bez celu (obraz: trafienie w przestrzeń); rakieta maszyny
          // rani maszyny wroga w promieniu
          if (BRON_MASZYN[this.bron[i]] && this.sc.mysliwce) { const d = MASTER_WEAPONS[ID_BRONI[this.bron[i]]]; if (d) this.sc.mysliwce.wybuch(x1, y1, z1, Number(d.explosionRadius) || 40, Number(d.baseDamage) || 100, this.stronaP[i]); }
          this._zdTraf(x1, y1, z1, 0, 0, 0, 0, 0, 0, this.bron[i], -1, 0, RODZAJ.RAKIETA, this.strzelec[i]);
          this.licz.rakProznia++;
          if (wp) this._wybuchNadWoda(wp, i, x1, y1, z1);
          this._usun(i); continue;
        }
        if (wyb && !mokro) { this._usun(i); continue; }
      } else {
        x1 = x0 + this.vx[i] * DT; y1 = y0 + this.vy[i] * DT; z1 = z0 + this.vz[i] * DT;
        const az = this.az[i];
        if (az !== 0) { z1 += 0.5 * az * DT * DT; this.vz[i] += az * DT; }   // bomba: spadek ze stałym przyspieszeniem (dokładnie)
        // pocisk obrony punktowej: najpierw małe cele wrogie strzelcowi (ruch względny, zapalnik CIWS w myśliwce), okręty —
        // tylko do miejsca trafienia (tarcza / kadłub obcego okrętu przed celem zatrzymuje pocisk jak każdy inny)
        const bi = this.bron[i];
        SG[0] = x0; SG[1] = y0; SG[2] = z0; SG[3] = x1; SG[4] = y1; SG[5] = z1;
        if (wp && this.wiek[i] >= Math.abs(wk[i])) {
          mokro = this.woda.odcinek(wp, i, this.wiek[i], SG, 0);
          if (mokro) { x1 = SG[3]; y1 = SG[4]; z1 = SG[5]; }
        }
        const maly = PD_BRONI[bi] && this.male.ile > 0 && trafienieMalych(this.male, this.stronaP[i], bi, SG, this._mw, this.strzelec[i]);
        const zegar = PD_FLAK[bi] && this.wiek[i] + DT >= this.zycie[i];
        if (maly || zegar) {
          const s = this._mw[0], u = Math.min(maly ? this._mw[1] : 1, zegar ? (this.zycie[i] - this.wiek[i]) / DT : 1);
          const hx = x0 + (x1 - x0) * u, hy = y0 + (y1 - y0) * u, hz = z0 + (z1 - z0) * u;
          if (!this._zderzenie(i, x0, y0, z0, hx, hy, hz)) {
            const M = this.male;
            if (PD_FLAK[bi]) {
              this._zdTraf(hx, hy, hz, 0, 0, 0, 0, 0, 0, bi, -1, 0, RODZAJ.POCISK, this.strzelec[i]);
              this.licz.pdTrafienia += odlamkiFlaku(M, this.stronaP[i], bi, this.strzelec[i], hx, hy, hz, u);
            } else {
              this._zdTraf(hx, hy, hz, 0, 0, 0, M.vx[s], M.vy[s], M.vz[s], bi, -1, 0, RODZAJ.POCISK, this.strzelec[i]);
              this.licz.pdTrafienia++;
              M.zadaj(s, PD_OBRAZENIA[bi], this.strzelec[i]);
            }
          }
          this._usun(i); continue;
        }
      }
      // pocisk MASZYNY (broń `BRON_MASZYN`, strona `stronaP`) w maszyny wroga (kula w ruchu względnym) — okręt bliżej na odcinku
      // wygrywa; BOMBA (przyspieszenie `az` ≠ 0) maszyn nie trafia — spada na okręt
      if (BRON_MASZYN[this.bron[i]] && this.az[i] === 0 && this.sc.mysliwce && this.sc.mysliwce.n) {
        const u = this.sc.mysliwce.trafOdcinek(x0, y0, z0, x1, y1, z1, this.stronaP[i]);
        if (u >= 0) {
          const hx = x0 + (x1 - x0) * u, hy = y0 + (y1 - y0) * u, hz = z0 + (z1 - z0) * u, slot = this.sc.mysliwce._traf;
          if (this._zderzenie(i, x0, y0, z0, hx, hy, hz)) { this._usun(i); continue; }
          this._trafMaszyne(i, slot, hx, hy, hz);
          this._usun(i); continue;
        }
      }
      if (this._zderzenie(i, x0, y0, z0, x1, y1, z1)) { this._usun(i); continue; }
      if (mokro) { if (ri >= 0) this.licz.rakWoda++; this._zdWoda(i, x1, y1, z1, 1); this._usun(i); continue; }
      this.px[i] = x1; this.py[i] = y1; this.pz[i] = z1;
      this.wiek[i] += DT;
      if (this.wiek[i] > this.zycie[i]) { this.licz.pudla++; if (ri >= 0) this.licz.rakKoniec++; this._usun(i); continue; }
      i++;
    }
    this._wLocie = false;
    // rakiety zestrzelone w tej pętli, których przebieg już minął (wcześniej w puli niż pocisk PD) — precz teraz, nie w kroku
    // następnym: migawka tego kroku ich nie niesie, więc smuga rakiety kończy się w miejscu zestrzelenia
    if (this._zestrzWLocie > 0) {
      this._zestrzWLocie = 0;
      for (let j = 0; j < this.n;) { const r = this.rak[j]; if (r >= 0 && this.rakZestrzel[r]) this._usun(j); else j++; }
    }
    void L;
  }

  /** Rakieta i w punkcie (x, y, z) poza obrysem własnego okrętu (+ 30 j.) → uzbrojona; strzelca nie ma — też. */
  _uzbroj(i, x, y, z) {
    const s = this.okretId(this.strzelec[i]);
    const B = s && s.walka ? s.walka.obrys : null, m = 30;
    if (!B || x < B[0] - m || x > B[3] + m || y < B[1] - m || y > B[4] + m || z < B[2] - m || z > B[5] + m) this.uzbr[i] = 1;
  }

  _usun(i) {
    const j = --this.n;
    const ri = this.rak[i];
    if (this.rodzaj[i] === RODZAJ.POCISK && PD_BRONI[this.bron[i]]) this.nPd--;
    if (ri >= 0) {
      this.rakWolne.push(ri); this.rakCel[ri] = -1; this.rakiety[ri].zyje = false;
      if (this.rakSlot[ri] >= 0) { this.male.usun(this.rakSlot[ri], this.rakGen[ri]); this.rakSlot[ri] = -1; }
    }
    if (i !== j) {
      this.px[i] = this.px[j]; this.py[i] = this.py[j]; this.pz[i] = this.pz[j];
      this.vx[i] = this.vx[j]; this.vy[i] = this.vy[j]; this.vz[i] = this.vz[j];
      this.ivx[i] = this.ivx[j]; this.ivy[i] = this.ivy[j]; this.ivz[i] = this.ivz[j];
      this.wiek[i] = this.wiek[j]; this.zycie[i] = this.zycie[j]; this.bron[i] = this.bron[j]; this.rodzaj[i] = this.rodzaj[j];
      this.strzelec[i] = this.strzelec[j]; this.mocObj[i] = this.mocObj[j]; this.serial[i] = this.serial[j]; this.rak[i] = this.rak[j]; this.uzbr[i] = this.uzbr[j];
      this.stronaP[i] = this.stronaP[j]; this.az[i] = this.az[j];
    }
    this.rak[j] = -1; this.az[j] = 0; this.woda.przenies(i, j);
  }

  /**
   * Odcinek pocisku i (świat: a z początku kroku → b z końca) w okręty: ruch względny każdego okrętu (a w ramie z
   * początku kroku, b — z końca), pudło, siatka, promień. Najbliższe trafienie → prawo trafienia, zdarzenie; true.
   */
  _zderzenie(i, ax, ay, az, bx, by, bz) {
    const L = this.sc.okrety;
    const lx0 = Math.min(ax, bx), ly0 = Math.min(ay, by), lz0 = Math.min(az, bz), lx1 = Math.max(ax, bx), ly1 = Math.max(ay, by), lz1 = Math.max(az, bz);
    let best = null, bestU = Infinity, bestOk = null, bestT = null, bestPole = 0;
    // zegar promieni tylko przy pocisku w pudle okrętu: `performance.now()` oddaje liczbę w pudełku — dwa odczyty na KAŻDY pocisk
    // w KAŻDYM kroku to ~100 B na pocisk (salwa z obroną punktową: setki pocisków, setki KB na krok)
    let t0 = -1;
    // pocisk obrony punktowej trafia TYLKO okręty wrogie swojej stronie (`stronaP`): własny okręt, sojusznicy i neutralni —
    // pomijani (pudło CIWS wymierzone w rakietę nie rani okrętu, który ta rakieta goni; strzał szedł przez wolną linię ognia);
    // strona okrętu (odczyt z mapy) sprawdzana dopiero po tanim teście pudła
    const stPd = PD_BRONI[this.bron[i]] ? this.stronaP[i] : -1;
    // pocisk MASZYNY (`BRON_MASZYN`): tak samo przez swoich i neutralnych — poza okrętem WSKAZANYM przez gracza (rozkaz: maszyny
    // gracza biją go jak wieże); strona okrętu po tanim teście pudła
    const stM = BRON_MASZYN[this.bron[i]] ? this.stronaP[i] : -1;
    for (let k = 0; k < L.length; k++) {
      const ok = L[k], W = ok.walka, B = W.obrys, T = ok.tarcza, pole = !!T && T.blokuje();
      if (ok === this._duch) continue;
      const m = 40 + Math.max(pole ? T.K.odstep : 0, ok.stan.odgiecia.zapas);
      if (lx1 < B[0] - m || lx0 > B[3] + m || ly1 < B[1] - m || ly0 > B[4] + m || lz1 < B[2] - m || lz0 > B[5] + m) continue;
      if (stPd >= 0 && !wrogieI(stPd, indeksStrony(ok.strona || 'neutralny'))) continue;
      if (stM >= 0 && !wrogieI(stM, indeksStrony(ok.strona || 'neutralny'))
        && !(stM === STRONA_GRACZA && ok !== this.sc.gracz && this.sc.mysliwce && this.sc.mysliwce.wskazany(ok.id))) continue;
      if (t0 < 0) t0 = performance.now();
      this.licz.testyOkretow++;
      // początek w ramie z początku kroku, koniec w ramie z końca (ruch względny)
      if (W.poprz.ok && !this._bezRuchu) W.doPoprzedniejRamy(ax, ay, az, _q0);
      else ok.model.doRamy(ax, ay, az, _q0);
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
      // WŁASNY OKRĘT: pocisk i wiązka wychodzą tylko z toru sprawdzonego po siatce trafień (`_torWlasny`), więc przez
      // `wykluczS` nie trafiają strzelca wcale (w kroku po wyjściu zwrot i drgania płyt przesuwają kadłub o ułamek jednostki
      // wobec toru — dawne „trafienie własne w pierwszym odcinku”); rakieta — dopóki nie wyszła z jego obrysu (`uzbr`)
      if (this.strzelec[i] === ok.id && (this.rak[i] >= 0 ? !this.uzbr[i] : this.wiek[i] < WALKA.wykluczS)) continue;
      if (!W.siatka) W.siatka = new SiatkaTrafien(ok);
      this.licz.promienie++;
      const traf = promienOdcinka(ok, W.siatka, this.krokId, _q0[0], _q0[1], _q0[2], ddx / len, ddy / len, ddz / len, len, -1);
      if (traf) { const u = traf.t / len; if (u < bestU) { bestU = u; best = traf; bestOk = ok; bestT = null; bestPole = spodPola; } }
    }
    if (t0 >= 0) this.licz.msPromienie += performance.now() - t0;
    // bryła lodu w pierścieniu planety bliżej niż okręt zabiera pocisk (`pierscienie/stan.js`)
    const PR = this.sc.pierscienie;
    if (PR) {
      const S = PR.seg;
      S[0] = ax; S[1] = ay; S[2] = az; S[3] = bx; S[4] = by; S[5] = bz;
      if (PR.odcinek(this, i, bestU, bronOkretu(ID_BRONI[this.bron[i]]))) { this.licz.bryly++; return true; }
    }
    // ściana ringu bliżej niż okręt (`ring/stan.js`): pocisk ginie na niej z iskrą, rakieta wybucha
    const RG = this.sc.ring;
    if (RG) {
      const S = RG.seg;
      S[0] = ax; S[1] = ay; S[2] = az; S[3] = bx; S[4] = by; S[5] = bz;
      if (RG.odcinek(this, i, bestU)) { this.licz.ring++; return true; }
    }
    // pocisk maszyny w kadłub okrętu z polem: 1 — początek odcinka już w polu (spod pola), 2 — przez dziurę pola
    if (best && bestT === null && stM >= 0) { if (bestPole === 1) this.licz.maszynySpodPola++; else if (bestPole === 2) this.licz.maszynyPrzezDziure++; else this.licz.maszynyBezPola++; }
    if (bestT) {
      // trafienie w pole: punkt świata na odcinku (u), obrażenia broni do HP tarczy
      const bi = this.bron[i], bronT = bronOkretu(ID_BRONI[bi]);
      this._pkt[0] = ax + (bx - ax) * bestU; this._pkt[1] = ay + (by - ay) * bestU; this._pkt[2] = az + (bz - az) * bestU;
      this.trafTarcze(bestOk, _tp[0], _tp[1], _tp[2], bronT ? bronT.obrazeniaTarczy : 0, KLASA_BRONI[bi] ?? KLASA_TARCZY.main, this.rodzaj[i], bi,
        this._pkt[0], this._pkt[1], this._pkt[2], this.strzelec[i]);
      if (this.rodzaj[i] === RODZAJ.RAKIETA) this.licz.rakTarcza++;
      return true;
    }
    if (!best) return false;
    const bron = bronOkretu(ID_BRONI[this.bron[i]]);
    const w = this.sc._trafienie(bestOk, best, bron, best.rd, t0, performance.now());
    const v = bestOk.model.bodies[0].vel;
    this._pkt[0] = w.swiat[0]; this._pkt[1] = w.swiat[1]; this._pkt[2] = w.swiat[2];
    this._zdTraf(w.swiat[0], w.swiat[1], w.swiat[2], w.nSw[0], w.nSw[1], w.nSw[2], v.x, v.y, v.z, this.bron[i], bestOk.id, w.oderwane.length, this.rodzaj[i], this.strzelec[i], best.o);
    this.licz.trafienia++;
    if (this.rodzaj[i] === RODZAJ.RAKIETA) this.licz.rakKadlub++;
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
    ok.ostatniStyk = ok.ostatnieTrafienie = this.sc.czas;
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
    if (this.rodzaj[i] === RODZAJ.RAKIETA && def) M.wybuch(x, y, z, Number(def.explosionRadius) || 40, dmg, this.stronaP[i], slot);   // trafiona wprost — raz
    this.licz.trafienia++;
  }

  /**
   * Pocisk spoza wież (maszyny, Deimos). Prędkość z prędkością strzelca, prędkość odziedziczona,
   * życie [s], strona (`indeksStrony` — `stronaP`). Maszyna strzela bez okrętu (−1).
   */
  pociskZewnetrzny(id, px, py, pz, vx, vy, vz, ivx, ivy, ivz, zycie, strona, strzelec = -1, lufa = NaN) {
    if (this.n >= WALKA.maksPociskow) return -1;
    const bi = indeksBroni(id);
    if (bi < 0) return -1;
    const j = this.n++;
    this.px[j] = px; this.py[j] = py; this.pz[j] = pz; this.vx[j] = vx; this.vy[j] = vy; this.vz[j] = vz;
    this.ivx[j] = ivx; this.ivy[j] = ivy; this.ivz[j] = ivz; this.wiek[j] = 0; this.zycie[j] = zycie;
    this.bron[j] = bi; this.rodzaj[j] = RODZAJ.POCISK; this.strzelec[j] = strzelec; this.mocObj[j] = -1;
    this.serial[j] = this.nastSerial++; this.rak[j] = -1; this.uzbr[j] = 1; this.stronaP[j] = strona; this.az[j] = 0;
    const ex = vx - ivx, ey = vy - ivy, ez = vz - ivz, l = Math.sqrt(ex * ex + ey * ey + ez * ez) || 1;
    this._zdStrzal(px, py, pz, ex / l, ey / l, ez / l, ivx, ivy, ivz, bi, strzelec, -1, NaN, NaN, lufa);
    this.licz.strzaly++;
    return j;
  }

  /** Osiowa lufa Deimosa / Grota. Kierunek jednostkowy w świecie, zasięg superbroni niezależny od nastaw dział. */
  strzalDeimosa(ok, numerLufy, x, y, z, dx, dy, dz) {
    const b = ok.model.bodies[0], d = ok.deimos?.cfg.karta || MASTER_WEAPONS.mars_deimos, v = d.baseSpeed;
    this._vPunktu(b.vel, b.angVel, b.pos, x, y, z, _v);
    const j = this.pociskZewnetrzny(d.id, x, y, z, dx * v + _v[0], dy * v + _v[1], dz * v + _v[2],
      _v[0], _v[1], _v[2], 2 * d.baseRange / v, indeksStrony(ok.strona || 'neutralny'), ok.id, numerLufy);
    if (j < 0) return false;
    ok.strzalyLicz++;
    return true;
  }

  /**
   * BOMBA LOTNICZA maszyny (`fighter_bomb`): wylot, prędkość bombowca (V — prędkość bomby na starcie), przyspieszenie pionowe
   * `az` (spadek ku kadłubowi celu), strona, życie [s]. Trafienie tą samą drogą co pociski (pole, płyty, belki, rdzeń reaktora
   * przez wnętrzności); bomba jest pociskiem bez zdarzenia strzału (obraz rysuje ją sam — partia bomb).
   */
  bombaZewnetrzna(id, px, py, pz, V, az, strona, zycie) {
    if (this.n >= WALKA.maksPociskow) return -1;
    const bi = indeksBroni(id);
    if (bi < 0) return -1;
    const j = this.n++;
    this.px[j] = px; this.py[j] = py; this.pz[j] = pz; this.vx[j] = V[0]; this.vy[j] = V[1]; this.vz[j] = V[2];
    this.ivx[j] = V[0]; this.ivy[j] = V[1]; this.ivz[j] = V[2]; this.wiek[j] = 0; this.zycie[j] = zycie;
    this.bron[j] = bi; this.rodzaj[j] = RODZAJ.POCISK; this.strzelec[j] = -1; this.mocObj[j] = -1;
    this.serial[j] = this.nastSerial++; this.rak[j] = -1; this.uzbr[j] = 1; this.stronaP[j] = strona; this.az[j] = az;
    this.licz.strzaly++;
    return j;
  }

  /** Wiązka MASZYNY (laser): promień natychmiast do zasięgu — najbliższa maszyna wroga albo okręt (pole, płyty). */
  wiazkaZewnetrzna(id, px, py, pz, dx, dy, dz, zasieg, strona, vx, vy, vz) {
    const bi = indeksBroni(id);
    if (bi < 0 || this.n >= WALKA.maksPociskow) return;
    let x1 = px + dx * zasieg, y1 = py + dy * zasieg, z1 = pz + dz * zasieg;
    const j = this.n;     // tymczasowy pocisk na końcu puli (bez zwiększania n)
    const SW = this._segPd;
    SW[0] = px; SW[1] = py; SW[2] = pz; SW[3] = x1; SW[4] = y1; SW[5] = z1;
    const mokro = this._wiazkaWWode(j, SW);
    if (mokro) { x1 = SW[3]; y1 = SW[4]; z1 = SW[5]; }
    this.bron[j] = bi; this.rodzaj[j] = RODZAJ.WIAZKA; this.strzelec[j] = -1; this.mocObj[j] = -1; this.wiek[j] = 0;
    this.stronaP[j] = strona; this.rak[j] = -1; this.uzbr[j] = 1;
    this.vx[j] = dx; this.vy[j] = dy; this.vz[j] = dz;
    const M = this.sc.mysliwce;
    let u = -1;
    if (M && M.n) u = M.trafOdcinek(px, py, pz, x1, y1, z1, strona);
    const slot = u >= 0 ? M._traf : -1;
    const kx = u >= 0 ? px + (x1 - px) * u : x1, ky = u >= 0 ? py + (y1 - py) * u : y1, kz = u >= 0 ? pz + (z1 - pz) * u : z1;
    this._bezRuchu = true;
    const traf = this._zderzenie(j, px, py, pz, kx, ky, kz);
    this._bezRuchu = false;
    let ex = kx, ey = ky, ez = kz;
    if (traf) { ex = this._pkt[0]; ey = this._pkt[1]; ez = this._pkt[2]; }
    else if (slot >= 0) this._trafMaszyne(j, slot, kx, ky, kz);
    else if (mokro) this._zdWoda(j, x1, y1, z1, 1);
    this._zdStrzal(px, py, pz, dx, dy, dz, vx, vy, vz, bi, -1, -1, ex, ey, ez);
    this.licz.strzaly++;
  }

  /**
   * Rakieta MASZYNY: broń `id`, wylot, kierunek, prędkość maszyny V (3), strona (indeks); cel — okręt `okId` + punkt w jego
   * ramie M (`lok`) albo maszyna `slot` (`sc.mysliwce` — rakieta goni ją co krok); (cx, cy, cz) — punkt celu przy wyrzucie.
   * Rakieta maszyny jest MAŁYM CELEM (obrona punktowa okrętu, w który leci, bierze ją pierwszą) — jak rakieta okrętu.
   */
  rakietaZewnetrzna(id, px, py, pz, dx, dy, dz, V, strona, okId, lok, slot, cx, cy, cz) {
    if (this.n >= WALKA.maksPociskow || !this.rakWolne.length) return -1;
    const bi = indeksBroni(id), def = MASTER_WEAPONS[id];
    if (bi < 0 || !def) return -1;
    const ri = this.rakWolne.pop(), r = this.rakiety[ri];
    const zasieg = Number(def.baseRange) || 2000, v = Number(def.baseSpeed) || 2000, zycie = zasieg / v + 1.3;
    const par = this._parMaszyny(id, okId >= 0, zycie, v);
    wystrzel(r, par, px, py, pz, dx, dy, dz, V[0], V[1], V[2], cx, cy, cz, 0, 1, this.los);
    this.rakCel[ri] = okId >= 0 ? okId : (slot >= 0 ? -2 - slot : -1);
    this.rakGenM[ri] = slot >= 0 && this.sc.mysliwce ? this.sc.mysliwce.pula[slot].gen : 0;
    if (okId >= 0 && lok) { this.rakLok[ri * 3] = lok[0]; this.rakLok[ri * 3 + 1] = lok[1]; this.rakLok[ri * 3 + 2] = lok[2]; }
    this.rakBron[ri] = bi; this.rakZestrzel[ri] = 0;
    this.rakSlot[ri] = this.male.dodaj(RODZAJ_MALEGO.RAKIETA, ri, strona, promienRakiety(id), hpRakiety(id), r.x, r.y, r.z, r.vx, r.vy, r.vz, -1, okId);
    if (this.rakSlot[ri] >= 0) this.rakGen[ri] = this.male.gen[this.rakSlot[ri]];
    const j = this.n++;
    this.px[j] = px; this.py[j] = py; this.pz[j] = pz; this.vx[j] = r.vx; this.vy[j] = r.vy; this.vz[j] = r.vz;
    this.ivx[j] = V[0]; this.ivy[j] = V[1]; this.ivz[j] = V[2]; this.wiek[j] = 0; this.zycie[j] = zycie + 0.5;
    this.bron[j] = bi; this.rodzaj[j] = RODZAJ.RAKIETA; this.strzelec[j] = -1; this.mocObj[j] = -1;
    this.serial[j] = this.nastSerial++; this.rak[j] = ri; this.uzbr[j] = 1; this.stronaP[j] = strona; this.az[j] = 0;
    this._zdStrzal(px, py, pz, dx, dy, dz, V[0], V[1], V[2], bi, -1, -1);
    this.licz.strzaly++;
    return j;
  }

  /** Pocisk (albo wiązka) i wpada w wodę w punkcie świata: zdarzenie `ZD_WODA`; siła < 1 — wybuch nad lustrem. */
  _zdWoda(i, x, y, z, sila) {
    this.licz.woda++;
    if (this.nWody >= WALKA.maksZdarzen) return;
    const Z = this.wodaZd, o = this.nWody++ * ZD_WODA, vx = this.vx[i], vy = this.vy[i], vz = this.vz[i];
    const v = Math.sqrt(vx * vx + vy * vy + vz * vz), k = v > 1e-6 ? 1 / v : 0;
    Z[o] = x; Z[o + 1] = y; Z[o + 2] = z; Z[o + 3] = vx * k; Z[o + 4] = vy * k; Z[o + 5] = vz * k; Z[o + 6] = v;
    Z[o + 7] = this.bron[i]; Z[o + 8] = this.rodzaj[i]; Z[o + 9] = this.strzelec[i]; Z[o + 10] = sila; Z[o + 11] = this.woda.poziom;
  }
  /** Zapalnik rakiety odpalił nad wodą: podmuch wzbija ją, gdy lustro jest w promieniu wybuchu (słabiej z wysokością). */
  _wybuchNadWoda(wp, i, x, y, z) {
    const S = this._segPd, zas = 1.5 * WYBUCH_BRONI[this.bron[i]];
    S[3] = x; S[4] = y; S[5] = z;
    const d = this.woda.podPunktem(wp, S, zas);
    if (d >= 0) this._zdWoda(i, S[3], S[4], S[5], 1 - 0.8 * d / zas);
  }
  /** Wiązka pocisku tymczasowego j do lustra wody: skraca koniec w `S` (6), true — kończy się na wodzie. */
  _wiazkaWWode(j, S) {
    const wp = this.sc.planeta21;
    if (!wp?.pole) return false;
    const P = this._segWody;
    for (let q = 0; q < 6; q++) P[q] = S[q];
    if (!this.woda.promien(wp, P)) return false;
    S[3] = P[3]; S[4] = P[4]; S[5] = P[5];
    return true;
  }

  _zdTraf(x, y, z, nx, ny, nz, vx, vy, vz, b, okId, oderwane, rodzaj, strzelec, plyta = -1) {
    if (this.nTrafien >= WALKA.maksZdarzen) return;
    const T = this.trafienia, o = this.nTrafien++ * ZD_TRAF;
    T[o] = x; T[o + 1] = y; T[o + 2] = z; T[o + 3] = nx; T[o + 4] = ny; T[o + 5] = nz; T[o + 6] = vx; T[o + 7] = vy; T[o + 8] = vz;
    T[o + 9] = b; T[o + 10] = okId; T[o + 11] = oderwane; T[o + 12] = rodzaj; T[o + 13] = strzelec; T[o + 14] = plyta;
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
  mocowanieZyje(ok, w) {
    if (ok.stan.stan[w.o] !== 0) return false;
    const M = ok.d.M, m = ok.model;
    let gl = 0, wsz = 0;
    for (let j = 0, nr = M.nRozne[w.o]; j < nr; j++) { const k = M.rozne[w.o * MAX_MOC + j]; const c = m.indeksCiala(k); if (c < 0) continue; wsz++; if (c === 0) gl++; }
    return wsz > 0 && gl * 2 >= wsz;
  }

  _wieze(ok) {
    const W = ok.walka;
    if (!W.n) return;
    const fala = this.sc.lamanie === 'jak2d';
    let wyszlo = 0;
    const maCel = this._punktCelu(W);
    if (W.skupCel >= 0) this._krokSkupienia(W);
    // gracz w skoku, w ładowaniu skoku albo w hipercruise'ie (napęd kroku 2): wieże celują, ale spust jest ignorowany
    // (decyzja sesji prowadzącej 12-14); pociski już wystrzelone lecą dalej
    // okręt NPC, który przestał działać (wrak), nie strzela (krok 5); wieże celują dalej (obraz)
    const zasilanie = shipPowerOn(ok);
    const blokada = !zasilanie || (ok === this.sc.gracz ? (blokadaNapedu(this.sc.naped) || ok.zniszczony) : !ok.dzialajacy);
    const b0 = ok.model.bodies[0], vb = b0.vel, wb = b0.angVel;
    let celOk = null;
    if (W.cel.tryb === 2) celOk = this.okretId(W.cel.celId);
    // obrona punktowa: zagrożenia okrętu raz na krok (wieże PD niżej wybierają z nich cele)
    const pdAkt = W.pd ? krokObronyOkretu(this, ok, W, blokada) : false;
    const Z = this.nastawy.zasoby ? W.zasoby : null, wn = ok.wn;
    if (Z) Z.krok(DT, zasilanie && !ok.zniszczony, wn && wn.hpMax > 0 ? Math.max(0, wn.hp / wn.hpMax) : 1);
    for (let i = 0; i < W.n; i++) {
      const w = W.def[i], B = W.bron[i];
      // Przerwa w celowaniu, blokada lub zwolnienie spustu gasi ładowanie.
      const ladunek = W.ladowanie[i];
      if (ladunek) W.ladowanie[i] = 0;
      else if (Z && Z.oplacone[i] > 0) Z.oddaj(i);         // ładowanie przerwane przed strzałem
      if (W.zyje[i] && !this.mocowanieZyje(ok, w)) {
        W.zyje[i] = 0; W.salwa[i] = 0; W.rakC[i] = -1; W.celA[i] = -1;
        // Lista zagrożeń uwzględniła tę lufę. Zwolnij jej cel przed wyborem kolejnej wieży.
        if (W.pd && W.pd.cel[i] >= 0) wiezaPdBezCelu(this, W, i);
        this.sc.wnetrznosci?.stanowisko(ok, w, B);
      }
      if (!W.zyje[i]) continue;
      if (!zasilanie) { W.salwa[i] = 0; continue; }
      if (W.przel[i] > 0) W.przel[i] = Math.max(0, W.przel[i] - DT);
      if (W.salwaT[i] > 0) W.salwaT[i] = Math.max(0, W.salwaT[i] - DT);
      // obrona punktowa — własny cel (mały cel wroga), bez spustu i celu okrętu (`obronaPunktowa.js`); obrona wyłączona albo
      // nic w zasięgu okrętu — bez ramy wieży i obrotu (koszt kroku jak przed obroną punktową)
      if (W.pd && w.grupa === GRUPY.OBRONA) { wiezaPd(this, ok, W, i, w, B, vb, wb, pdAkt); continue; }
      ramaWiezy(ok, w, _P, _M);
      // Salwa artyleryjska utrzymuje nastawę wieży. Każda lufa ma własny tor z bieżącej pozy okrętu.
      if (W.salwa[i] > 0 && B.odstepLuf > 0) {
        if (blokada) W.salwa[i] = 0;
        else if (W.salwaT[i] <= 0) {
          this._strzal(ok, W, i, B, vb, wb, B.lufy - W.salwa[i], 1);
          W.salwa[i]--;
          W.salwaT[i] = B.odstepLuf;
        }
        continue;
      }
      // salwa rakiet w toku — wychodzi niezależnie od spustu
      if (W.salwa[i] > 0 && B.rodzaj === RODZAJ.RAKIETA) { if (ok.zniszczony) { W.salwa[i] = 0; continue; } if (W.salwaT[i] <= 0) this._rakieta(ok, W, i, B, celOk, maCel); continue; }   // zniszczony (wnętrzności) — salwa urwana
      // cel wieży: grupa na AUTOMACIE — własny cel wieży (`automat.js`; bez celu celuje w cel okrętu, nie strzela), inaczej
      // cel okrętu (kursor gracza, mózg NPC) i spust grupy
      const auto = W.auto[w.grupa] === 1 && B.rodzaj !== RODZAJ.RAKIETA;
      // (pętla mała: kompilator wkleja `wyprzedzenie` — wywołanie niewklejone pakuje argumenty-liczby na stercie)
      let tOk = celOk, spust = W.ogien[w.grupa], src = _cel;
      if (auto) { const t = this._celAuto(ok, W, i, B); spust = t ? 1 : 0; if (t) { tOk = t; src = _ca; } }
      if (src === _cel && !maCel) { W.blad[i] = 9; W.salwa[i] = 0; continue; }     // bez celu gaśnie też trwająca wiązka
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
        const pitchD = B.katWyrzutu || Math.atan2(lz - R.t[1] * w.skala, hz);
        const pc = Math.min(R.katMax, Math.max(R.katMin, pitchD));
        // Jak w wiezaPd: V8 w dużej pętli nie zawsze wkleja zawin i alokuje po dwie liczby na wieżę.
        let dy = (yawD - W.yaw[i]) % TWO_PI;
        if (dy > Math.PI) dy -= TWO_PI; else if (dy < -Math.PI) dy += TWO_PI;
        const my = B.obrot * DT;
        let ny = (W.yaw[i] + (dy > my ? my : dy < -my ? -my : dy)) % TWO_PI;
        if (ny > Math.PI) ny -= TWO_PI; else if (ny < -Math.PI) ny += TWO_PI;
        W.yaw[i] = ny;
        const dp = pc - W.pitch[i], mp = B.obrotPion * DT;
        W.pitch[i] += dp > mp ? mp : dp < -mp ? -mp : dp;
        let ry = (yawD - W.yaw[i]) % TWO_PI;
        if (ry > Math.PI) ry -= TWO_PI; else if (ry < -Math.PI) ry += TWO_PI;
        // Tolerancja nadążania lufy nie poszerza mechanicznego pola ostrzału.
        bl = pc === pitchD ? Math.abs(ry) + Math.abs(pitchD - W.pitch[i]) : 9;
      }
      W.blad[i] = bl;
      // WIĄZKA W TOKU (Orbis): wieża dalej prowadzi cel, kolejne impulsy idą bez spustu aż do końca serii. Gaśnie z blokadą okrętu
      // i gdy cel wyszedł poza mechaniczne pole ostrzału albo automat został bez celu (nie zamiata wtedy nieba w stronę kursora).
      if (W.salwa[i] > 0) {
        if (blokada || ok.zniszczony || bl >= 9 || (auto && !spust)) W.salwa[i] = 0;
        else if (W.salwaT[i] <= 0) {
          this._strzal(ok, W, i, B, vb, wb, W.lufa[i], 1);
          W.salwa[i]--;
          W.salwaT[i] = B.odstepSalwy;
        }
        continue;
      }
      if (!spust || W.przel[i] > 0 || blokada) continue;
      // wieże NPC z AI (`W.tylkoWZasiegu`, krok 5) i automat: spust tylko na cel w zasięgu broni tej wieży
      // zasięg po nastawach (`this.lot(B)` — ta sama droga co życie pocisku i mózg AI), nie `B.zasieg` z karty
      if (W.tylkoWZasiegu || auto) { const zs = this.lot(B).zasieg; if ((tx - _P[0]) ** 2 + (ty - _P[1]) ** 2 + (tz - _P[2]) ** 2 > zs * zs) continue; }
      if (B.rodzaj === RODZAJ.RAKIETA) {
        if (Z) { if (!Z.bierz(i)) continue; Z.wystrzelone(i); }
        W.salwa[i] = B.salwa; W.salwaT[i] = 0; this._rakieta(ok, W, i, B, celOk, maCel); continue;
      }
      if (bl > WALKA.progCelowania) continue;
      // duża salwa wychodzi falą przez kilka kroków: każda lufa sprawdza tor przez własny okręt, a 64 naraz to skok ~14 ms
      if (fala && wyszlo >= WALKA.lufNaKrok && !(B.ladowanie > 0 && ladunek + DT / B.ladowanie < 1 - 1e-6)) { if (ladunek) W.ladowanie[i] = ladunek; continue; }
      // linia ognia przez własny kadłub (rama M ≈ P0 mapy modelu)
      _yp[0] = W.yaw[i]; _yp[1] = W.pitch[i];
      wylotLufyT(w, _yp, W.lufa[i], _P, _M, _wy, _kd);
      _tq[0] = tx; _tq[1] = ty; _tq[2] = tz;
      ok.model.doRamyT(_wy, 0, _q0); ok.model.doRamyT(_tq, 0, _q1);
      if (liniaOgniaZajeta(ok.d.mapa, _q0, _q1)) { W.blad[i] = Math.max(bl, WALKA.progCelowania * 1.01); continue; }
      if (Z && !ladunek && !Z.bierz(i)) continue;          // energia schodzi na początku ładowania
      if (B.ladowanie > 0) {
        const postep = ladunek + DT / B.ladowanie;
        if (postep < 1 - 1e-6) { W.ladowanie[i] = postep; continue; }
      }
      if (B.odstepLuf > 0) {
        W.salwa[i] = B.lufy - 1;
        W.salwaT[i] = B.odstepLuf;
      }
      if (B.rodzaj === RODZAJ.WIAZKA && B.salwa > 1) {
        W.salwa[i] = B.salwa - 1;
        W.salwaT[i] = B.odstepSalwy;
      }
      if (Z) Z.wystrzelone(i);
      wyszlo += B.odstepLuf > 0 ? 1 : B.lufy;
      this._strzal(ok, W, i, B, vb, wb, W.lufa[i], B.odstepLuf > 0 ? 1 : B.lufy);
      if (B.naprzemienne) W.lufa[i] = (W.lufa[i] + 1) % R.lufy.length;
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

  /**
   * Czy tor pocisku z wylotu `_wy` w kierunku `_td` (świat) przecina WŁASNY okręt: promień w ramie M (pocisk dziedziczy
   * prędkość punktu wylotu, więc względem okrętu leci wzdłuż lufy) po siatce trafień okrętu — płyty, belki, inne wieże —
   * bez obiektu mocowania tej wieży, na długość okrętu. Bez alokacji, dopóki tor jest wolny (trafienie — obiekt wyniku).
   */
  _torWlasny(ok, W, w) {
    const R = ok.model.ramaM.R;
    ok.model.doRamyT(_wy, 0, _q2);
    const lx = R[0] * _td[0] + R[3] * _td[1] + R[6] * _td[2], ly = R[1] * _td[0] + R[4] * _td[1] + R[7] * _td[2], lz = R[2] * _td[0] + R[5] * _td[1] + R[8] * _td[2];
    if (!W.siatka) W.siatka = new SiatkaTrafien(ok);
    this.licz.torTesty++;
    _td[3] = lx; _td[4] = ly; _td[5] = lz;
    return !!promienOdcinkaT(ok, W.siatka, this.krokId, _q2, _td, 2 * (ok.d.promien || 400) + 100, w.o);
  }

  _strzal(ok, W, i, B, vb, wb, pierwsza, ile) {
    const w = W.def[i], pos = ok.model.bodies[0].pos, bi = indeksBroni(B.id), lot = this.lot(B);
    for (let k = pierwsza; k < pierwsza + ile; k++) {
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
      // TOR PRZEZ WŁASNY OKRĘT (po rozrzucie, ta sama siatka trafień co pocisk): ten pocisk nie wychodzi — mapa wysokości
      // przed spustem nie widzi belek, wież obok ani rozrzutu luf
      _td[0] = dx; _td[1] = dy; _td[2] = dz;
      if (this._torWlasny(ok, W, w)) { this.licz.wlasnyTor++; continue; }
      this._vPunktu(vb, wb, pos, _wy[0], _wy[1], _wy[2], _v);
      if (B.rodzaj === RODZAJ.WIAZKA) { this._wiazka(ok, w, i, B, bi, _wy, dx, dy, dz, _v); continue; }
      if (this.n >= WALKA.maksPociskow) return;
      const j = this.n++;
      this.px[j] = _wy[0]; this.py[j] = _wy[1]; this.pz[j] = _wy[2];
      this.vx[j] = dx * lot.predkosc + _v[0]; this.vy[j] = dy * lot.predkosc + _v[1]; this.vz[j] = dz * lot.predkosc + _v[2];
      this.ivx[j] = _v[0]; this.ivy[j] = _v[1]; this.ivz[j] = _v[2];
      this.wiek[j] = 0; this.zycie[j] = lot.zycie;
      this.bron[j] = bi; this.rodzaj[j] = RODZAJ.POCISK; this.strzelec[j] = ok.id; this.mocObj[j] = w.o;
      this.serial[j] = this.nastSerial++; this.rak[j] = -1; this.uzbr[j] = 1; this.stronaP[j] = indeksStrony(ok.strona || 'neutralny');
      this._zdStrzal(_wy[0], _wy[1], _wy[2], dx, dy, dz, _v[0], _v[1], _v[2], bi, ok.id, i, NaN, NaN, k);
      this.licz.strzaly++; ok.strzalyLicz++;
    }
  }

  /**
   * Strzał wieży obrony punktowej (`obronaPunktowa.js`): pocisk z wylotu P w kierunku D (jednostkowy, tablica) — prędkość
   * lotu broni + prędkość punktu wylotu v; wiązka (laser PD) — `_wiazka`. Strona pocisku = strona okrętu (małe cele wrogie
   * jej). Punkty i kierunek w tablicach (gorąca pętla — bez liczb w argumentach).
   */
  strzalPd(ok, w, i, B, bi, P, D, v) {
    const dx = D[0], dy = D[1], dz = D[2];
    if (B.rodzaj === RODZAJ.WIAZKA) { this.licz.pdStrzaly++; this._wiazka(ok, w, i, B, bi, P, dx, dy, dz, v); return; }
    if (this.n >= WALKA.maksPociskow) return;            // pula pełna — strzału nie ma (licznik go nie liczy)
    this.licz.pdStrzaly++;
    const lot = this.lot(B), j = this.n++;
    this.px[j] = P[0]; this.py[j] = P[1]; this.pz[j] = P[2];
    this.vx[j] = dx * lot.predkosc + v[0]; this.vy[j] = dy * lot.predkosc + v[1]; this.vz[j] = dz * lot.predkosc + v[2];
    this.ivx[j] = v[0]; this.ivy[j] = v[1]; this.ivz[j] = v[2];
    // życie: do celu (odległość do punktu wyprzedzenia `_pdZycie[0]` [s] — `obronaPunktowa.js`) z zapasem, nie dłużej niż lot broni
    const zc = this._pdZycie[0];
    this._pdZycie[0] = 0;                                // jednorazowo (strzał spoza wieży PD — pełny lot broni)
    this.wiek[j] = 0; this.zycie[j] = zc > 0 && zc < lot.zycie ? zc : lot.zycie;
    this.bron[j] = bi; this.rodzaj[j] = RODZAJ.POCISK; this.strzelec[j] = ok.id; this.mocObj[j] = w.o;
    this.serial[j] = this.nastSerial++; this.rak[j] = -1; this.uzbr[j] = 1; this.stronaP[j] = indeksStrony(ok.strona || 'neutralny');
    this.nPd++;
    // zdarzenie strzału wprost do tablicy (`_zdStrzal` ma parametry domyślne — niewklejone wywołanie pakowało 9 liczb)
    if (this.nStrzalow < WALKA.maksZdarzen) {
      const S = this.strzaly, o = this.nStrzalow++ * ZD_STRZAL;
      S[o] = P[0]; S[o + 1] = P[1]; S[o + 2] = P[2]; S[o + 3] = dx; S[o + 4] = dy; S[o + 5] = dz; S[o + 6] = v[0]; S[o + 7] = v[1]; S[o + 8] = v[2];
      S[o + 9] = bi; S[o + 10] = ok.id; S[o + 11] = i; S[o + 12] = NaN; S[o + 13] = NaN; S[o + 14] = ok.walka.lufa[i];
    }
    this.licz.strzaly++; ok.strzalyLicz++;
  }

  _wiazka(ok, w, i, B, bi, P, dx, dy, dz, v) {
    // promień natychmiast do zasięgu (wszystkie okręty, bez ruchu względnego): wykorzystuje odcinek pocisku; laser PD —
    // do celu + zapas (`_pdDlugosc[0]` z wieży PD, jednorazowo): pudło nie świeci do pełnego zasięgu we wrogi kadłub
    let zs = this.lot(B).zasieg;
    const dpd = this._pdDlugosc[0];
    this._pdDlugosc[0] = 0;
    if (PD_BRONI[bi] && dpd > 0 && dpd < zs) zs = dpd;
    let x1 = P[0] + dx * zs, y1 = P[1] + dy * zs, z1 = P[2] + dz * zs;
    if (this.n >= WALKA.maksPociskow) return;
    // laser obrony punktowej: najpierw małe cele wrogie strzelcowi (w swoim miejscu teraz); trafiony — koniec wiązki na nim
    let maly = -1;
    const SG = this._segPd;
    SG[0] = P[0]; SG[1] = P[1]; SG[2] = P[2]; SG[3] = x1; SG[4] = y1; SG[5] = z1;
    const mokro = this._wiazkaWWode(this.n, SG);
    if (mokro) { x1 = SG[3]; y1 = SG[4]; z1 = SG[5]; }
    if (PD_BRONI[bi] && this.male.ile > 0 && promienWMale(this.male, indeksStrony(ok.strona || 'neutralny'), SG, this._mw, ok.id)) {
      maly = this._mw[0]; const u = this._mw[1];
      x1 = P[0] + (x1 - P[0]) * u; y1 = P[1] + (y1 - P[1]) * u; z1 = P[2] + (z1 - P[2]) * u;
    }
    const j = this.n;     // tymczasowy pocisk na końcu puli (bez zwiększania n)
    this.bron[j] = bi; this.rodzaj[j] = RODZAJ.WIAZKA; this.strzelec[j] = ok.id; this.mocObj[j] = w.o; this.wiek[j] = 0;
    this.stronaP[j] = indeksStrony(ok.strona || 'neutralny');   // laser PD: okręty tylko wrogie (`_zderzenie`)
    // wiązka jest natychmiastowa: WSZYSTKIE okręty w ramie z końca kroku (bez ruchu względnego); koniec — kadłub albo pole
    this._bezRuchu = true;
    const traf = this._zderzenie(j, P[0], P[1], P[2], x1, y1, z1);
    this._bezRuchu = false;
    if (maly >= 0 && !traf) {
      const M = this.male;
      this._zdTraf(x1, y1, z1, 0, 0, 0, M.vx[maly], M.vy[maly], M.vz[maly], bi, -1, 0, RODZAJ.WIAZKA, ok.id);
      this.licz.pdTrafienia++;
      M.zadaj(maly, PD_OBRAZENIA[bi], ok.id);
    } else if (mokro && !traf) { this.vx[j] = dx; this.vy[j] = dy; this.vz[j] = dz; this._zdWoda(j, x1, y1, z1, 1); }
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
    // Pojedyncze torpedy wychodzą kolejno z czterech rur kasety. Numer w salwie nadal steruje lotem rakiety.
    const port = w.rozstawRzedow ? W.lufa[i] : k;
    if (w.rozstawRzedow) W.lufa[i] = (port + 1) & 3;
    wylotLufyT(w, _yp, port, _P, _M, _wy, _kd);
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
    // punkt celu rakiety w kolumnie kadłuba celu (zapalnik na punkcie celu — punkt nad pokładem dawał wybuch w próżni)
    if (lok && celOk && !(lok === W.rakL && W.rakS[i])) { punktWKolumnie(celOk.d.obrys, celOk.d.mapa, lok, lo, _lokR); lok = _lokR; lo = 0; celOk.model.zRamyT(lok, 0, _ca); cx = _ca[0]; cy = _ca[1]; cz = _ca[2]; }
    const ri = this.rakWolne.pop(), r = this.rakiety[ri];
    const lot = this.lot(B), par = this._parRakiety(B.id, !!celOk, lot.zycie);
    wystrzel(r, par, _wy[0], _wy[1], _wy[2], _kd[0], _kd[1], _kd[2], _v[0], _v[1], _v[2], cx, cy, cz, k, B.salwa, this.los);
    const bi = indeksBroni(B.id);
    this._wstawRakiete(ri, bi, ok.id, w.o, indeksStrony(ok.strona || 'neutralny'), celOk ? celOk.id : -1, lok, lo, false);
    this._zdStrzal(_wy[0], _wy[1], _wy[2], _kd[0], _kd[1], _kd[2], _v[0], _v[1], _v[2], bi, ok.id, i, NaN, NaN, port);
    this.licz.strzaly++; ok.strzalyLicz++;
  }

  /** Rejestr pocisków i slot obrony punktowej są wspólne dla startu z wieży i rozdziału w locie. */
  _wstawRakiete(ri, bi, strzelec, moc, strona, cel, lok, lo, uzbrojona) {
    const r = this.rakiety[ri], id = ID_BRONI[bi];
    this.rakCel[ri] = cel;
    this.rakBron[ri] = bi; this.rakZestrzel[ri] = 0;
    this.rakSlot[ri] = this.male.dodaj(RODZAJ_MALEGO.RAKIETA, ri, strona, promienRakiety(id), hpRakiety(id),
      r.x, r.y, r.z, r.vx, r.vy, r.vz, strzelec, cel);
    if (this.rakSlot[ri] >= 0) this.rakGen[ri] = this.male.gen[this.rakSlot[ri]];
    if (cel >= 0) { this.rakLok[ri * 3] = lok[lo]; this.rakLok[ri * 3 + 1] = lok[lo + 1]; this.rakLok[ri * 3 + 2] = lok[lo + 2]; }
    const j = this.n++;
    this.px[j] = r.x; this.py[j] = r.y; this.pz[j] = r.z;
    this.vx[j] = r.vx; this.vy[j] = r.vy; this.vz[j] = r.vz;
    this.ivx[j] = r.ox; this.ivy[j] = r.oy; this.ivz[j] = r.oz;
    this.wiek[j] = 0; this.zycie[j] = r.par.czasLotu + 0.5;
    this.bron[j] = bi; this.rodzaj[j] = RODZAJ.RAKIETA; this.strzelec[j] = strzelec; this.mocObj[j] = moc;
    this.serial[j] = this.nastSerial++; this.rak[j] = ri; this.uzbr[j] = uzbrojona ? 1 : 0; this.stronaP[j] = strona;
    this.licz.rakWystrzelone++;
  }

  _rozdzielHydre(i, ri, r) {
    const d = MASTER_WEAPONS.mars_hydra, n = d.splitCount;
    if ((r.cx - r.x) ** 2 + (r.cy - r.y) ** 2 + (r.cz - r.z) ** 2 > d.splitRange ** 2) return false;
    // Pełna pula → nosiciel kontynuuje lot i nadal może trafić lub zostać zestrzelony.
    if (this.rakWolne.length < n || this.n + n > WALKA.maksPociskow || this.male.ile + n > this.male.maks) return false;
    const B = bronOkretu('mars_hydra_sub'), bi = indeksBroni(B.id), cel = this.rakCel[ri];
    const par = this._parRakiety(B.id, cel >= 0, this.lot(B).zycie);
    this._zdTraf(r.x, r.y, r.z, 0, 0, 0, r.vx, r.vy, r.vz, this.bron[i], -1, 0, ZD_ROZDZIAL, this.strzelec[i]);
    for (let k = 0; k < n; k++) {
      const slot = this.rakWolne.pop();
      wypuscMikrorakiete(this.rakiety[slot], par, r, k, n, this.los);
      this._wstawRakiete(slot, bi, this.strzelec[i], this.mocObj[i], this.stronaP[i], cel, this.rakLok, ri * 3, true);
    }
    this.licz.rakRozdzielone++;
    return true;
  }
}
