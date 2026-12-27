import { gruntLadu } from '../ring/gruntLadu.js';
// ============================================================
// NOWA GRA — AUTOMAT NAPĘDU GRACZA (krok 2 planu `docs/PLAN-nowa-gra-3d.md`: lot od planety do planety). Moduł czysty
// (rdzeń symulacji: bez three, DOM i okna — strażnik `tests/rdzenCzysty.test.mjs`), liczony w workerze fizyki co krok
// 60 Hz (`wpiecie.js` → `ScenaSzkieletu.krok`). Strona wysyła rozkazy (cel, tryb, przerwij), czyta migawkę (`migawka()`).
//
// Napędy z jednej tabeli `src/data/driveModes.js` (decyzje użytkownika 2026-10-21/22): BOJOWY (model lotu `lot.js` —
// limit bojowy, dopalacz), HIPERCRUISE (silnik kadłuba — Atlas Mk I 20 tys. j/s; automat `src/game/flight/hypercruise.js`:
// rozruch → lot → wyjście; da się przerwać) i WARP (napęd kadłuba — Atlas Mk II 175 tys. j/s; nietykalny). Wzory skoku
// z gry (`src/game/warpDrive.js`): ładowanie 0,8 s z dociąganiem dzioba (`warpChargeTurn`, „kurs skoku stoi od
// ładowania”), prędkość przelotowa z planu (`planWarpCruise` — czas podróży jak w demie „Nurt”, przeskalowany do
// napędu), zwolnienie przy mijanych ciałach (`warpFlybyFactor` × strefa pasa, `warpSpeedFactor`), rampa wyjścia jak
// przylot NPC (`createWarpExitRamp`) i WYJŚCIE Z PĘDEM (decyzja użytkownika 2026-10-19: „lecenie à la Star Wars, a nie
// stanie pasywne” — rampa hamuje do k × prędkość bojowa (`WARP_EXIT_MOMENTUM.k` = 3), potem ŚLIZG zwykłym modelem lotu
// (regulator ścina nadmiar), potem hamulec. Punkt przylotu = KONIEC ślizgu i hamowania (droga liczona symulacją tego
// samego modelu lotu — `drogaPoWyjsciu`).
//
// JEDEN ŚWIAT 3D (decyzja użytkownika 2026-12-13): trasa nie wchodzi w kule ciał (`trasa.js`), skok kursem kończy się
// przed pierwszą kulą na kursie, hipercruise wychodzi przed kulą (bezpiecznik), cel przy ciele = punkt poza kulą
// i płytą ringu. Świat w skoku stoi (warp nie rusza świata — decyzja 2026-12-05): okręt leci naprawdę.
//
// TRAVEL TO (decyzja 2026-10-03: jeden rozkaz podróży): trasa odcinkami po prostej (`planujTrase`), na każdy odcinek
// napęd wg długości: ≥ `minWarp` — warp (obrót autopilotem w stożek, ładowanie, skok, rampa, ślizg, hamulec), ≥ próg
// hipercruise'u — hipercruise z celem (wyjście przed punktem, ślizg, hamulec), krótszy — dolot autopilotem bojowym.
// W skoku i w hipercruise'ie okręt jest PROWADZONY KINEMATYCZNIE (prędkość i obrót ciała z automatu, bez modelu lotu)
// i jest „duchem” — bez zderzeń (decyzja 2026-10-11: „warp ma być niewrażliwy”).
// Skok liczy WYSOKOŚĆ (2026-12-22): kierunek, plan, wyjście i ślizg są w 3D, dziób pochyla się ku celowi (`wyj.kat`), więc
// podróż znad bieguna planety też kończy się w punkcie dolotu, a trasa może iść górą.
// Układ: FIZYKA (X wschód, Y północ, Z w górę; kurs yaw od +X przeciwnie do zegara, kat — dziób nad poziomem).
// ============================================================
import { WARP_DRIVE, warpDriveSpeed, hypercruiseSpec, playerHullDrives, HYPERCRUISE_TUNE } from '../../data/driveModes.js';
import {
  planWarpCruise, warpTripTuneFor, warpTripTime, warpFlybySlowdown, warpSpeedFactor, createWarpExitRamp, sampleWarpExitRamp,
  warpExitRampDistance, WARP_EXIT_MOMENTUM, WARP_EXIT, WARP_EMERGENCY
} from '../../game/warpDrive.js';
import { warpChargeTurn, WARP_COURSE_TUNE } from '../../game/warpCourse.js';
import { TRAVEL_TUNE } from '../../game/travelNav.js';
import { engineBlocksDrive, igniteEngine } from '../../game/engineIgnition.js';
import { shipPowerOn } from '../../game/shipPower.js';
import {
  createHypercruise, configureHypercruise, engageHypercruise, dropHypercruise, stepHypercruise, resetHypercruise,
  hypercruiseStopDistance, HC_SPOOL, HC_ACTIVE, HC_DROP, HC_IDLE
} from '../../game/flight/hypercruise.js';
import { hypercruiseLegSpool } from '../../data/driveModes.js';
import { trasaPodrozy, punktPrzyCiele, promienDoKuli, TRASA } from './trasa.js';
import { pozaWarstwa } from './dysk.js';
import { SCIANY_NAPEDU } from './sciany.js';
import { nowyHiperReczny, startHipera, krokHiperaRecznego, odczytHipera } from './hiperReczny.js';

const DEG = Math.PI / 180;
const zawin = (a) => { a %= 2 * Math.PI; if (a > Math.PI) a -= 2 * Math.PI; else if (a < -Math.PI) a += 2 * Math.PI; return a; };

/** Strojenie automatu (liczby napędów — `driveModes.js`; tu tylko sterowanie i progi podróży). */
export const NAPED = Object.freeze({
  /** [j.] odcinek krótszy — bez warpa (TRAVEL_TUNE.minWarp gry) */
  minWarp: TRAVEL_TUNE.minWarp,
  /** [j.] cel osiągnięty (koniec podróży bez dolotu) */
  przylot: 1500,
  /** [rad] odchyłka dzioba, od której zaczyna się ładowanie skoku (resztę dociąga ładowanie — stożek gry ±20°) */
  stozekSkoku: WARP_COURSE_TUNE.cone,
  /** [rad] odchyłka dzioba, od której rusza hipercruise / dolot (autopilot obraca dokładnie) */
  stozekLotu: 3 * DEG,
  /** [rad/s] dociąganie dzioba w ładowaniu skoku — alignRate gry 72°/s (stała pętli starej gry w tagu, bez modułu do
   *  importu; `warpChargeTurn` przyjmuje go parametrem) */
  obrotLadowania: 72 * DEG,
  /** [j.] skok kursem (CapsLock / 9 bez celu): najdłuższy (skok awaryjny gry 400 tys. j.) */
  skokKursem: WARP_EMERGENCY.dist,
  /** [j.] zapas przed kulą na kursie skoku kursem i bezpiecznika hipercruise'u */
  zapasKuli: 4000,
  /** [j/s] koniec hamowania autopilotu */
  stoj: 4,
  /** [s] po ilu sekundach rampa wyjścia znika z migawki po zatrzymaniu (kamera i obraz — WARP_EXIT.settle + zapas) */
  rampaPoZatrzymaniu: WARP_EXIT.settle + 0.3,
  /** [s] komunikat w HUD */
  komunikatS: 5,
  /** wysokość w locie zwykłym: R / F autopilota poza pasem ± `pionTol` [j.]; tempo i hamowanie pionu jak `PION` w `lot.js` */
  pionTol: 60, pionLot: 280, pionHamuj: 240,
  /** [j.] najwyższy błąd wysokości przy końcu odcinka (resztę zdejmuje dolot) */
  przylotZ: 150,
  /** [rad] największe pochylenie dzioba w podróży (dalej kurs jest nieokreślony), odchyłka pochylenia przed skokiem i kąt,
   *  poniżej którego dziób zostaje w poziomie */
  maksKat: 82 * DEG, stozekKata: 6 * DEG, minKat: 0.2 * DEG,
  /** skok kursem idzie za pochylonym dziobem tylko poza płaszczyzną gry (|z| powyżej tylu j.) i od tego pochylenia */
  plaszczyzna: 1000, katSkoku: 2 * DEG,
  /** skok zaczęty bliżej niż tyle promieni omijania od dużej planety nie zwalnia przy niej */
  znadCiala: 1.5,
  /** [s] skok kończący się przy dużej planecie: odległość od jej środka maleje najwyżej e razy na tyle sekund, więc tarcza
   *  rośnie w kadrze kilka sekund, a nie w ostatniej chwili przed rampą */
  dolotTau: 1.5,
  /** hipercruise ręczny przy dużej planecie: najwyżej ×60 tabeli, dalej mnożnik rośnie z odległością od powierzchni [s przy
   *  prędkości z tabeli] do skali orbit */
  hiperPrzyCiele: 60, hiperTau: 6,
  /** odsunięcie od ścian ringu przed obrotem: [j.] tak blisko miejsca, [j/s] i tak wolno okręt ma tam być, najszybszy lot, [s] po tylu rezygnuje */
  odsun: Object.freeze({ blisko: 60, wolno: 12, v: 260, najdluzej: 25 })
});

/**
 * Droga i czas [j., s] z prędkości `v0` wzdłuż kursu do zatrzymania modelem lotu gracza: najpierw ŚLIZG bez sterów (regulator
 * ścina nadmiar do limitu bojowego — `slizg`), potem hamulec (S) do zera. `utworzLotSym()` → świeży stan lotu `lot.js`
 * z napędem kadłuba; `krokLotu`, `wejscieLotu` — funkcje modelu lotu (wstrzyknięte: automat nie importuje modelu lotu,
 * żeby testy mogły podać prosty model).
 */
export function drogaPoWyjsciu(v0, model, dt = 1 / 60) {
  const s = model.utworzLotSym();
  s.x = 0; s.y = 0; s.vx = v0; s.vy = 0; s.kurs = 0; s.omega = 0;
  const w = model.wejscieLotu();
  const lim = s.spec.maxSpeed + 1;
  let t = 0, tSlizg = 0;
  while (Math.sqrt(s.vx * s.vx + s.vy * s.vy) > lim && t < 120) { model.krokLotu(s, w, dt); t += dt; }
  const slizg = s.x; tSlizg = t;
  w.wstecz = true;
  while (Math.sqrt(s.vx * s.vx + s.vy * s.vy) > NAPED.stoj && t < 240) { model.krokLotu(s, w, dt); t += dt; }
  return { droga: s.x, slizg, czas: t, czasSlizgu: tSlizg };
}

/** Kroki tabeli ślizgu po wyjściu ze skoku: pochylenie 0…90° co 5°. */
const KROKI_SLIZGU = 18;

/** Droga ślizgu i hamowania po wyjściu z pędem `v0` pod kątem do poziomu: tabela [w poziomie, w pionie] co 5° [j.]. */
export function slizgPoWyjsciu(v0, model) {
  const t = new Float64Array(2 * (KROKI_SLIZGU + 1));
  for (let i = 0; i <= KROKI_SLIZGU; i++) {
    const kat = i / KROKI_SLIZGU * Math.PI / 2, vz = v0 * Math.sin(kat);
    t[2 * i] = model ? drogaPoWyjsciu(v0 * Math.cos(kat), model).droga : 0;
    t[2 * i + 1] = model ? vz * vz / (2 * NAPED.pionHamuj) : 0;
  }
  return t;
}

/** Nowy stan wyjścia z warpa / hipercruise'u dla migawki (pola jak `warp` gry — czyta je obraz skoku strony). */
function nowyWarp(chargeTime) {
  return {
    state: 'idle', charge: 0, chargeTime, chargeAngle: NaN, kat: 0, dir: { x: 1, y: 0, z: 0 }, speed: 0, cruise: 0, zone: 1, flybyFactor: 1,
    v: 0, prog: 0, vStart: 0, koniec: null, cel: { x: 0, y: 0, z: 0 }, cialoCelu: null, cialoStartu: null, cialoDolotu: null, kickT: -1, planCzas: 0, rodzaj: '', exitRamp: null, slide: false,
    vExit: 0
  };
}

/**
 * Automat napędu gracza. opcje: {
 *   spec — tabela lotu kadłuba (`naped.flightSpec`: maxSpeed, decel, turnRate, turnAccel, flightClass),
 *   dlugosc — długość kadłuba [j.] (rampa wyjścia), kadlub — id kadłuba w tabeli napędów (`atlas`),
 *   model — { utworzLotSym, krokLotu, wejscieLotu } (droga po wyjściu z pędem),
 *   warpDrive, hipercruise — id napędów (domyślnie z kadłuba: `playerHullDrives`) }.
 */
/** Komunikat blokady napędu przez zniszczone silniki główne (wnętrzności okrętu). */
export const BLOKADA_SILNIKOW = 'NAPĘD: silniki główne zniszczone — bez skoku i hipercruise\'u';

export class NapedGracza {
  constructor(o = {}) {
    this.spec = o.spec;
    this.postawa = null;          // tryb TARCZE gracza (`POSTAWA_TARCZ` — scena co krok): obrót i limit lotu autopilota
    this.dlugosc = Math.max(40, Number(o.dlugosc) || 1800);
    const drives = playerHullDrives(o.kadlub || 'atlas', this.spec?.flightClass || 'supercapital');
    this.warpDriveId = o.warpDrive || drives.warp;
    this.warpSpeed = warpDriveSpeed(this.warpDriveId);
    this.tuneSkoku = Object.freeze({ ...warpTripTuneFor(this.warpSpeed) });
    this.skala = 1;
    this.skokKursem = NAPED.skokKursem;
    this.hc = createHypercruise();
    this._lot3D = nowyHiperReczny();
    this.reczny3D = null;
    this._blokadaHipera = '';
    this.hiperId = o.hipercruise || drives.hypercruise;
    configureHypercruise(this.hc, this.hiperId, this.spec?.flightClass || 'supercapital');
    this.hiperSpec = hypercruiseSpec(this.hiperId, this.spec?.flightClass || 'supercapital');
    // WYJŚCIE Z PĘDEM: rampa kończy się na k × limit bojowy, dalej ślizg i hamulec modelu lotu (droga z symulacji)
    this.vWyjscia = WARP_EXIT_MOMENTUM.k * (this.spec?.maxSpeed || 500);
    this.model = o.model || null;
    this.poWarpie = this.model ? drogaPoWyjsciu(this.vWyjscia, this.model) : { droga: 0, slizg: 0, czas: 0, czasSlizgu: 0 };
    this.slizg = slizgPoWyjsciu(this.vWyjscia, this.model);
    this.poHiperze = this.model ? drogaPoWyjsciu(HYPERCRUISE_TUNE.exitSpeed, this.model) : { droga: 0, slizg: 0, czas: 0 };
    this.kule = [];
    this.gruntLadu = null;
    this.pas = null;              // { x, y, r0, r1 } — pierścień pasa asteroid (strefa warpa × 0,8)
    // okręty sceny poza graczem (kukły) jako strefy omijania trasy: { id, x, y, z, R, rOmin } — pisze wpięcie co krok
    this.przeszkody = [];
    this.warp = nowyWarp(WARP_DRIVE.chargeTime);
    this.podroz = null;
    this.cel = null;              // wybrany cel (TRAVEL TO rusza rozkazem `lec`)
    this.ostatniaPodroz = null;
    this.komunikat = null;
    // wnętrzności okrętu (`wnetrznosci/`): silniki główne zniszczone — skok i hipercruise nie startują (wpięcie co krok)
    this.blokadaSilnikow = false;
    this.czas = 0;
    // wyjście kroku (czyta wpięcie w scenę)
    this.wyj = { kinematyka: false, vx: 0, vy: 0, vz: 0, omega: 0, kat: 0, duch: false, stery: null };
    this._hiperCel = null; this._hiperKat = 0;     // odcinek hipercruise'u: punkt (3D) i pochylenie dzioba
    this._kier = { d: 0, poziom: 0, dz: 0, kurs: 0, kat: 0 };
    this._stery = { naprzod: false, wstecz: false, lewo: false, prawo: false, bokL: false, bokP: false, gora: false, dol: false, dopalacz: false };
    /** Ściany ringu (`sciany.js`) albo null; ustawia je wpięcie co krok. */
    this.sciany = null; this._D = { x: 1, y: 0, z: 0 }; this._hiperWyjscie = false; this._hamuje = false;      // `_hamuje` — po wyjściu przed ścianą okręt sam staje, dopóki pilot nie ruszy sterów
    this._ray = { t: Infinity, kula: null, dysk: false, wyjscie: 0 };
    this.licz = { skoki: 0, hiper: 0, podroze: 0 };
  }

  /**
   * Kule świata (fizyka; `trasa.js`) i pierścień pasa — od strony przy starcie (i gdy ciała się ruszą). `opcje.skala` —
   * skala orbit układu (podgląd `?orbity=N`, `ustawSkale`).
   */
  ustawKule(kule, pas = null, opcje = null) {
    this.kule = Array.isArray(kule) ? kule.map((k) => ({ ...k, z: k.z || 0 })) : [];
    this.gruntLadu = gruntLadu(this.kule.find(k => k.ladRingu));
    this.pas = pas ? { ...pas } : null;
    if (opcje && Number(opcje.skala) > 0) this.ustawSkale(Number(opcje.skala));
    return this.kule.length;
  }

  /**
   * SKALA ORBIT (podgląd `?orbity=N`, 2026-12-14): odległości między ciałami × N, rozmiary ciał bez zmian — prędkości warpa
   * i hipercruise'u × N, tak żeby CZAS podróży był jak w N = 1: warp — przelot, człon drogi, krótki odcinek i granice
   * prędkości planu skoku (`tuneSkokuSkali`), skok kursem × N; DAWNY hipercruise ręczny — prędkość, przyspieszenie
   * i hamowanie × N (ten sam profil w czasie). Odcinki hipercruise'u TRAVEL TO są krótsze niż `minWarp` (objazd ciała —
   * długość z rozmiaru ciał, bez skali) i lecą prędkością z tabeli (`_hcSkala(1)` przy starcie odcinka) — inaczej objazd
   * Ziemi skracał podróż o ~10 s. Tabela `driveModes.js` zostaje źródłem; mnożnik obok. Rampa wyjścia, ślizg i hamulec
   * — bez zmian (wyjście sprawdzane przed ruchem kroku, z drogą rampy w krokach — `_drogaRampy`).
   */
  ustawSkale(N = 1) {
    const n = N > 0 ? N : 1;
    this.skala = n;
    const baza = warpDriveSpeed(this.warpDriveId);
    this.warpSpeed = baza * n;
    this.tuneSkoku = tuneSkokuSkali(warpTripTuneFor(baza), n);
    this._hcSkala(n);
    this.skokKursem = NAPED.skokKursem * n;
    return n;
  }

  /** Hipercruise × k (prędkość, przyspieszenie, hamowanie z tabeli × k) — ustawiany przy starcie hipercruise'u. */
  _hcSkala(k) {
    const hc = this.hc, hb = this._hcBaza || (this._hcBaza = { vmax: hc.vmax, accel: hc.accel, decel: hc.decel });
    hc.vmax = hb.vmax * k; hc.accel = hb.accel * k; hc.decel = hb.decel * k;
  }

  /**
   * Mnożnik dawnego hipercruise'u ręcznego w miejscu `s`. Pełna skala orbit przy planecie przenosiłaby okręt na jej drugą stronę
   * w ułamku sekundy, a hamowanie zaczynałoby się półtora promienia Ziemi nad gruntem.
   */
  _skalaHiperu(s) {
    const N = this.skala, P = NAPED.hiperPrzyCiele;
    if (!(N > P)) return N;
    let d = Infinity;
    for (const k of this.kule) {
      if (!k.ladowanie) continue;
      const x = k.x - s.x, y = k.y - s.y, z = k.z - s.z;
      d = Math.min(d, Math.sqrt(x * x + y * y + z * z) - k.R);
    }
    return Math.min(N, Math.max(P, d / (NAPED.hiperTau * this._hcBaza.vmax)));
  }

  /** Nazwa przeszkody na kursie (`promienDoKuli`). */
  _przeszkoda(r) { const n = r.kula.nazwa || r.kula.id; return r.dysk ? `pierścienie (${n})` : n; }

  _zglos(tekst) { this.komunikat = { t: this.czas, tekst }; return tekst; }

  /** Nowy okręt gracza (reset sceny): napęd w spoczynku, bez podróży (cel i kule zostają). */
  resetuj() {
    this.warp = nowyWarp(WARP_DRIVE.chargeTime);
    resetHypercruise(this.hc);
    this.reczny3D = null;
    this._blokadaHipera = '';
    this.podroz = null; this._zadanie = null; this._startPodrozy = false; this._hiperRecznie = false; this._hiperWyjscie = this._hamuje = false;
  }

  /**
   * Blokada napędu przez zniszczone silniki główne (wnętrzności; wpięcie co krok): przy włączeniu trwający skok,
   * ładowanie, hipercruise i podróż TRAVEL TO kończą się (skok — rampą wyjścia), komunikat w panelu napędu.
   */
  ustawBlokadeSilnikow(wl) {
    wl = !!wl;
    if (wl && !this.blokadaSilnikow && (this.zajety() || this.podroz || this._zadanie || this._startPodrozy)) this.przerwij(BLOKADA_SILNIKOW);
    if (wl && !this.blokadaSilnikow) this._zglos(BLOKADA_SILNIKOW);
    this.blokadaSilnikow = wl;
  }

  /** Wynik wykrywania w scenie przed krokiem. Przechwyt działa także podczas zwykłego hamowania pod O. */
  blokadaHipera(powod) {
    this._blokadaHipera = HYPERCRUISE_TUNE.interruptible ? powod : '';
    if (!this._blokadaHipera || !this.reczny3D || this.hc.interrupted) return;
    dropHypercruise(this.hc, powod, true);
    this.hc.interrupted = true;
    this.hc.reason = powod;
    this._zglos(powod);
  }

  /** Zajęty skokiem albo hipercruise'em (prowadzenie kinematyczne lub ładowanie / rozruch). */
  zajety() {
    const w = this.warp;
    return w.state !== 'idle' || !!(w.exitRamp && w.exitRamp.active) || this.hc.state !== HC_IDLE;
  }

  // ------------------------------------------------------------------------------------------ rozkazy strony
  /** Rozkaz strony → wynik (tekst komunikatu albo dane). */
  rozkaz(nazwa, ...a) {
    switch (nazwa) {
      case 'kule': return this.ustawKule(a[0], a[1], a[2]);
      case 'cel': return this.ustawCel(a[0]);
      case 'lec': return this.lec(a[0]);
      case 'warp': return this.przelaczWarp(a[0]);
      case 'hiper': return this.przelaczHiper(a[0]);
      case 'przerwij': return this.przerwij(a[0] || 'przerwane');
      case 'stan': return this.migawka();
      default: return null;
    }
  }

  /** Cel podróży: { id } (kula — punkt dolotu przy ciele) albo { x, y, z, nazwa, kurs? } (punkt; `kurs` — dokąd ustawić dziób po
   *  przylocie). null — bez celu. */
  ustawCel(c) {
    if (!c) { this.cel = null; return null; }
    const k = c.id ? this.kule.find((q) => q.id === c.id) : null;
    this.cel = k ? { id: k.id, nazwa: k.nazwa || k.id, kula: k, x: NaN, y: NaN, z: 0 }
      : { id: c.id || null, nazwa: c.nazwa || 'punkt', kula: null, x: Number(c.x) || 0, y: Number(c.y) || 0, z: Number(c.z) || 0, kurs: c.kurs };
    return { nazwa: this.cel.nazwa };
  }

  /** Podczas zapłonu zachowaj tylko ostatni rozkaz, powtórzenie przełącznika go odwołuje. */
  _przygotujStart(zadanie) {
    if (!shipPowerOn(this._gracz) || this._gracz?.zniszczony) return this._zglos('Napęd bez zasilania');
    if (engineBlocksDrive(this._gracz)) {
      if (zadanie ? this._zadanie === zadanie : this._startPodrozy) return this.przerwij();
      igniteEngine(this._gracz);
    }
    this._zadanie = zadanie;
    this._startPodrozy = !zadanie;
    return null;
  }

  /** Okręt oddany przez dok albo stację kolei wisi, zamiast lecieć dalej z prędkością prowadzenia: hamuje sam, dopóki pilot nie ruszy sterów. */
  zatrzymaj(powod = '') { this._hamuje = true; if (powod) this._zglos(powod); }

  anulujPodrozPrzyGaszeniu() {
    if (this.podroz || this._zadanie || this._startPodrozy) this.przerwij('wyłączenie napędu');
  }

  /** TRAVEL TO do wybranego celu (albo podanego). Zwraca komunikat. */
  lec(c = null, stan = this._stan) {
    if (c) this.ustawCel(c);
    if (!this.cel) return this._zglos('TRAVEL TO: brak celu');
    if (this.blokadaSilnikow) return this._zglos(BLOKADA_SILNIKOW);
    if (this.zajety()) return this._zglos('TRAVEL TO: napęd zajęty (skok / hipercruise)');
    return this._przygotujStart(null) || this._zglos(`TRAVEL TO: ${this.cel.nazwa}`);
  }

  /** CapsLock / 9: w skoku — wyjście teraz; w ładowaniu — przerwanie; bez skoku — skok kursem w dziób. */
  przelaczWarp() {
    const w = this.warp;
    // ręczne wyjście w podróży = koniec CAŁEJ podróży (decyzja sesji prowadzącej 12-14; cel zostaje wybrany)
    if (w.state === 'active') { this._zadanie = 'wyjdzWarp'; if (this.podroz) this._koniecPodrozy(false, 'wyjście ręczne'); return this._zglos('WARP: wyjście'); }
    if (w.state === 'charging') { this._zadanie = 'anulujLadowanie'; return this._zglos('WARP: ładowanie przerwane'); }
    if (this.zajety()) return this._zglos('WARP: napęd zajęty');
    if (this.blokadaSilnikow) return this._zglos(BLOKADA_SILNIKOW);
    return this._przygotujStart('skokKursem') || 'WARP: skok kursem';
  }

  /** O: hipercruise kursem (bez celu) albo wyjście z niego. */
  przelaczHiper(tryb = 'swobodny') {
    if (this.hc.state !== HC_IDLE) { this._zadanie = 'wyjdzHiper'; return this._zglos('HIPERCRUISE: wyjście'); }
    if (this.zajety()) return this._zglos('HIPERCRUISE: napęd zajęty');
    if (this.blokadaSilnikow) return this._zglos(BLOKADA_SILNIKOW);
    if (!(this.hc.vmax > 0)) return this._zglos('HIPERCRUISE: brak silnika');
    if (tryb !== 'dawny' && this._blokadaHipera) return this._zglos(this._blokadaHipera);
    return this._przygotujStart(tryb === 'dawny' ? 'hiperKursem' : 'hiper3D') || 'HIPERCRUISE: rozruch';
  }

  /** Koniec podróży (cel zostaje wybrany); trwający skok wychodzi rampą, hipercruise — wyjściem. */
  przerwij(powod = 'przerwane') {
    this._startPodrozy = false; this._zadanie = null;
    if (this.podroz) this._koniecPodrozy(false, powod);
    if (this.warp.state === 'active') this._zadanie = 'wyjdzWarp';
    else if (this.warp.state === 'charging') this._zadanie = 'anulujLadowanie';
    else if (this.hc.state !== HC_IDLE) this._zadanie = 'wyjdzHiper';
    return this._zglos(`TRAVEL TO: ${powod}`);
  }

  // ------------------------------------------------------------------------------------------ krok
  /**
   * Krok 60 Hz. stan = { x, y, z, vx, vy, vz, yaw, omega, kat } okrętu gracza (fizyka, ciało główne; kat — dziób nad
   * poziomem [rad]); reka — stery gracza z rozkazu strony (`naprzod`, …). Wynik w `this.wyj`: kinematyka (prędkość i obrót
   * z automatu, bez modelu lotu), kat (pochylenie dzioba, do którego prowadzi scena), duch (bez zderzeń), stery (autopilot —
   * zastępują stery gracza w modelu lotu tego kroku) albo nic.
   */
  krok(stan, reka, dt) {
    this.czas += dt;
    this._stan = stan;
    const o = this.wyj;
    o.kinematyka = false; o.duch = false; o.stery = null; o.omega = stan.omega; o.kat = 0;
    o.reczny3D = null;
    o.vx = stan.vx; o.vy = stan.vy; o.vz = stan.vz;
    if (this.komunikat && this.czas - this.komunikat.t > NAPED.komunikatS) this.komunikat = null;
    if (!shipPowerOn(this._gracz) || engineBlocksDrive(this._gracz)) return o;
    // zadania strony (rozkazy między krokami)
    const z = this._zadanie; this._zadanie = null;
    if (z === 'wyjdzWarp' && this.warp.state === 'active') this._wyjdzWarp(stan, dt);
    else if (z === 'anulujLadowanie' && this.warp.state === 'charging') { this.warp.state = 'idle'; this.warp.charge = 0; if (this.podroz) this._koniecPodrozy(false, 'przerwane'); }
    else if (z === 'wyjdzHiper') this._wyjdzHiper('manual');
    else if (z === 'skokKursem') this._skokKursem(stan);
    else if (z === 'hiper3D' && this._blokadaHipera) this._zglos(this._blokadaHipera);
    else if (z === 'hiper3D') {
      if (this.podroz) this._koniecPodrozy(false, 'hipercruise ręczny');
      this.reczny3D = this._lot3D;
      startHipera(this.reczny3D, this.hc, stan);
      this.licz.hiper++;
    }
    else if (z === 'hiperKursem' && this._scianaNaKursie(stan, 'HIPERCRUISE')) { /* zostaje w locie zwykłym */ }
    else if (z === 'hiperKursem') { if (this.podroz) this._koniecPodrozy(false, 'hipercruise ręczny'); this._hcSkala(this.skala); this._hiperKat = this._katDziobu(stan); engageHypercruise(this.hc, {}); this.licz.hiper++; this._hiperRecznie = true; }
    if (this._startPodrozy) { this._startPodrozy = false; this._zacznijPodroz(stan); }
    // Stery przejmują zwykły lot podróży. S w dawnym ręcznym hipercruise = wyjście, w swobodnym zmniejsza prędkość.
    const rece = reka && (reka.naprzod || reka.wstecz || reka.lewo || reka.prawo || reka.bokL || reka.bokP ||
      reka.dziobGora || reka.dziobDol || reka.beczkaL || reka.beczkaP);
    const nietykalny = this.warp.state !== 'idle' || this._prowadzi() || this.hc.state === HC_SPOOL;
    if (rece && this.podroz && !nietykalny) this._koniecPodrozy(false, 'stery ręczne');
    // kurs z momentu dysz (gracz): bez dysz zwrotu w którąś stronę autopilot nie obróci albo nie zatrzyma okrętu
    const aK = this.alfaKursu;
    if (aK && this.podroz && !nietykalny && !(aK[0] > 0 && aK[1] > 0)) { this._koniecPodrozy(false, 'dysze zwrotu rozbite'); this._zglos('TRAVEL TO: dysze zwrotu rozbite'); }
    if (reka && reka.wstecz && this.hc.state === HC_ACTIVE && !this.podroz && !this.reczny3D) this._wyjdzHiper('brake');

    this._krokWarpa(stan, dt);
    this._krokHipera(stan, reka, dt);
    if (this.podroz && !o.kinematyka) this._krokPodrozy(stan, dt);
    if (this._hamuje && this.hc.state !== HC_DROP) {
      if (rece || reka?.gora || reka?.dol || this.podroz || this.zajety() || Math.sqrt(stan.vx * stan.vx + stan.vy * stan.vy) < NAPED.stoj) this._hamuje = false;
      else if (!o.kinematyka) this._hamujStery(this._steruj(), stan);
    }
    // rampa po zatrzymaniu: wiek rośnie (kamera i obraz skoku po rampie), potem znika
    const r = this.warp.exitRamp;
    if (r && !r.active) { r.age += dt; if (r.age > r.tHalt + NAPED.rampaPoZatrzymaniu) { this.warp.exitRamp = null; this.warp.slide = false; } }
    if (this.warp.slide) {
      const v = Math.sqrt(stan.vx * stan.vx + stan.vy * stan.vy);
      if (v <= (this.spec?.maxSpeed || 500) + 1) this.warp.slide = false;
    }
    return o;
  }

  /** Kierunek ku punktowi `q`: odległość 3D i pozioma, kurs i pochylenie. Prawie w pion kurs zostaje (kąt z resztek skacze). */
  _ku(s, q) {
    const k = this._kier, dx = q.x - s.x, dy = q.y - s.y, dz = (q.z || 0) - s.z;
    k.dz = dz; k.poziom = Math.sqrt(dx * dx + dy * dy); k.d = Math.sqrt(k.poziom * k.poziom + dz * dz);
    k.kurs = k.poziom > 0.02 * k.d ? Math.atan2(dy, dx) : s.yaw;
    const kat = Math.atan2(dz, k.poziom);
    k.kat = Math.abs(kat) < NAPED.minKat ? 0 : Math.max(-NAPED.maksKat, Math.min(NAPED.maksKat, kat));
    return k;
  }

  /** Automat prowadzi okręt kinematycznie (skok, rampa, hipercruise w locie / wyjściu). */
  _prowadzi() {
    const w = this.warp;
    return w.state === 'active' || !!(w.exitRamp && w.exitRamp.active) || this.hc.state === HC_ACTIVE || this.hc.state === HC_DROP;
  }

  // --- warp ---
  /** Start ładowania skoku do punktu `koniec` (fizyka, 3D); cialo — kula celu (zwolnienie bez niej). */
  _zacznijLadowanie(s, koniec, rodzaj, cialo = null) {
    const w = this.warp;
    w.state = 'charging'; w.charge = 0; w.koniec = { x: koniec.x, y: koniec.y, z: koniec.z || 0 };
    w.cialoCelu = cialo; w.rodzaj = rodzaj; w.exitRamp = null; w.slide = false;
    this._celujSkok(s);
    const k = this._ku(s, w.cel);
    w.chargeAngle = k.kurs; w.kat = k.kat;
  }

  /**
   * Punkt, w którym kończy się rampa wyjścia (`warp.cel`): od celu skoku odejmujemy ślizg i hamowanie modelu lotu, osobno
   * w poziomie i w pionie, bo pion hamują dysze pionowe. Zależy od pochylenia lotu, więc liczy się go kolejnymi przybliżeniami.
   */
  _celujSkok(s) {
    const w = this.warp, q = w.koniec, c = w.cel, T = this.slizg;
    c.x = q.x; c.y = q.y; c.z = q.z;
    for (let i = 0; i < 3; i++) {
      const dx = c.x - s.x, dy = c.y - s.y, dz = c.z - s.z, h = Math.sqrt(dx * dx + dy * dy);
      const f = Math.atan2(Math.abs(dz), h) / (Math.PI / 2) * KROKI_SLIZGU, j = Math.min(KROKI_SLIZGU - 1, Math.floor(f)), u = f - j;
      const poziom = T[2 * j] + (T[2 * j + 2] - T[2 * j]) * u, pion = T[2 * j + 1] + (T[2 * j + 3] - T[2 * j + 1]) * u;
      if (h > 1e-6) { c.x = q.x - dx / h * poziom; c.y = q.y - dy / h * poziom; }
      c.z = q.z - Math.sign(dz) * pion;
    }
  }

  _krokWarpa(s, dt) {
    const w = this.warp, o = this.wyj;
    if (w.state === 'charging') {
      w.charge += dt;
      // dziób dociąga się do kursu skoku; ruch postępowy trwa (kinematycznie — model lotu nie walczy z obrotem)
      o.kinematyka = true; o.kat = w.kat;
      o.omega = warpChargeTurn(s.yaw, s.omega, w.chargeAngle, NAPED.obrotLadowania, dt);
      if (w.charge >= w.chargeTime) this._kop(s);
      return;
    }
    if (w.state === 'active') {
      const reszta = (w.cel.x - s.x) * w.dir.x + (w.cel.y - s.y) * w.dir.y + (w.cel.z - s.z) * w.dir.z;
      // wejście (smoothstep) i gonienie prędkości przelotowej × strefa × przelot przy ciałach (jak simulateWarpLeg)
      const prog = Math.min(1, w.prog + dt / 0.9);
      const ease = prog * prog * (3 - 2 * prog);
      const zone = this._strefa(s.x, s.y);
      const fb = this._przelot(s, w.dir, w.cialoCelu, w.cialoStartu);
      let vmax = w.cruise * warpSpeedFactor(zone, fb);
      const K = w.cialoDolotu;
      if (K) {
        const kx = K.x - s.x, ky = K.y - s.y, kz = K.z - s.z;
        vmax = Math.min(vmax, Math.sqrt(kx * kx + ky * ky + kz * kz) / NAPED.dolotTau);
      }
      const vs = Math.min(w.vStart, vmax);
      const vNext = w.v + (vs + (vmax - vs) * ease - w.v) * Math.min(1, 6 * dt);
      // WYJŚCIE Z WYPRZEDZENIEM KROKU (przegląd 12-14): przy 400 tys. j/s krok to ~6,7 tys. j. — sprawdzenie przed ruchem
      // przestrzeliwało punkt wyjścia. Gdy po tym kroku zostałoby mniej niż droga rampy + ślizgu, wyjście TERAZ z prędkością
      // początku rampy dobraną tak, żeby rampa + ślizg skończyły się dokładnie w punkcie (najwyżej ~5% ponad bieżącą).
      // Przy szybkim wzroście przelotu (wylot ze strefy zwolnienia przed samym celem) rampa z `vNext` bywa już za długa,
      // a z prędkości poprzedniego kroku mieści się zawsze, bo to on ją sprawdził.
      if (reszta - vNext * dt <= this._drogaRampy(vNext, dt)) {
        w.v = this._v0Rampy(reszta, Math.min(w.v, vNext), dt);
        this._wyjscieWarp(s);
      } else {
        w.prog = prog; w.zone = zone; w.flybyFactor = fb;
        w.v = vNext;
        w.speed = w.v;
        o.kinematyka = true; o.duch = true; o.kat = w.kat;
        o.vx = w.dir.x * w.v; o.vy = w.dir.y * w.v; o.vz = w.dir.z * w.v; o.omega = 0;
        return;
      }
    }
    const r = w.exitRamp;
    if (r && r.active) {
      r.age += dt;
      const p = sampleWarpExitRamp(r, r.age, this._probka || (this._probka = {}));
      w.v = p.speed; w.speed = p.speed;
      o.kinematyka = true; o.duch = true; o.kat = w.kat;
      o.vx = r.dirX * p.speed; o.vy = r.dirY * p.speed; o.vz = r.dirZ * p.speed; o.omega = 0;
      if (r.age >= r.tHalt) {
        r.active = false; r.age = r.tHalt;
        w.slide = r.vEnd > (this.spec?.maxSpeed || 500) + 1;
        if (this.podroz) this.podroz.etap = 'slizg';
      }
    }
  }

  /**
   * Droga rampy wyjścia [j.] z prędkości `v` w krokach `dt`, tak jak ją przejdzie okręt: rampa prowadzi kinematycznie
   * prędkością z KOŃCA kroku (`sampleWarpExitRamp` po `age += dt`), więc przejdzie mniej niż całka o (v − vWyjścia) · dt / 2
   * (×1: ~1 tys. j.; przy skali orbit × 10: ~10 tys. j.). Prędkość kroku zostaje z końca — ślizg startuje dokładnie z vWyjścia.
   */
  _drogaRampy(v, dt) {
    return warpExitRampDistance(v, this.dlugosc, this.vWyjscia) - 0.5 * Math.max(0, v - this.vWyjscia) * dt;
  }

  /** Prędkość początku rampy wyjścia [j/s], przy której droga rampy (`_drogaRampy`) = `droga` (bisekcja, ≥ v). */
  _v0Rampy(droga, v, dt) {
    if (!(droga > this._drogaRampy(v, dt))) return v;
    let lo = v, hi = v * 2 + 1000;
    while (this._drogaRampy(hi, dt) < droga && hi < 1e8) hi *= 2;
    for (let i = 0; i < 40; i++) { const m = 0.5 * (lo + hi); if (this._drogaRampy(m, dt) < droga) lo = m; else hi = m; }
    return 0.5 * (lo + hi);
  }

  /** Kop skoku: kurs zamrożony, prędkość przelotowa z planu (czas podróży jak w demie, przeskalowany do napędu). */
  _kop(s) {
    const w = this.warp;
    w.state = 'active';
    // kurs z miejsca kopu (w ładowaniu okręt jeszcze płynie), więc skok trafia w punkt także po starcie w ruchu
    this._celujSkok(s);
    const dx = w.cel.x - s.x, dy = w.cel.y - s.y, dz = w.cel.z - s.z, D = w.dir; let dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (dist > 1e-6) { D.x = dx / dist; D.y = dy / dist; D.z = dz / dist; }
    else { D.x = Math.cos(w.chargeAngle); D.y = Math.sin(w.chargeAngle); D.z = 0; }
    // skok kończy się przed ringiem, nie w jego ścianie: rampa i ślizg mają mieć wolną drogę
    if (this.sciany !== null) { const t = this.sciany.wolnyKoniec(s, D, dist, this.poWarpie.droga, -1, Math.min(SCIANY_NAPEDU.szuka, 0.8 * dist)); if (t < dist) { dist = t; w.cel.x = s.x + D.x * t; w.cel.y = s.y + D.y * t; w.cel.z = s.z + D.z * t; } }
    w.vStart = Math.sqrt(s.vx * s.vx + s.vy * s.vy);
    w.v = w.vStart; w.prog = 0; w.kickT = this.czas;
    // ciała po drodze (bez celu) względem punktu skoku: zwolnienie przy mijanych; strefa pasa wzdłuż kursu
    // Bez planety, znad której okręt rusza: przy dużej kuli cały objazd leży w jej strefie zwolnienia i trwałby kilka razy dłużej.
    const bodies = [];
    w.cialoStartu = null; w.cialoDolotu = null;
    for (const k of this.kule) {
      if (k.ladowanie) {
        const cx = k.x - w.cel.x, cy = k.y - w.cel.y, cz = k.z - w.cel.z, z2 = (k.rOmin * NAPED.znadCiala) ** 2;
        const sx = k.x - s.x, sy = k.y - s.y, sz = k.z - s.z;
        if (cx * cx + cy * cy + cz * cz < z2 && sx * sx + sy * sy + sz * sz >= z2) w.cialoDolotu = k;
      }
      if (k === w.cialoCelu) continue;
      const ox = k.x - s.x, oy = k.y - s.y, oz = k.z - s.z, along = ox * D.x + oy * D.y + oz * D.z;
      if (k.ladowanie && ox * ox + oy * oy + oz * oz < (k.rOmin * NAPED.znadCiala) ** 2) { w.cialoStartu = k; continue; }
      bodies.push({ along, lateral: Math.sqrt(Math.max(0, ox * ox + oy * oy + oz * oz - along * along)), r: k.R, reach: 0 });
    }
    const zone = (d) => this._strefa(s.x + D.x * d, s.y + D.y * d);
    const plan = planWarpCruise({ dist, v0: w.vStart, hullLength: this.dlugosc, bodies, zone }, this.tuneSkoku);
    w.cruise = plan.speed; w.planCzas = plan.target;
    w.speed = w.v;
    this.licz.skoki++;
    if (this.podroz) this.podroz.etap = 'skok';
  }

  /** Rozkaz wyjścia w skoku: rampa zaczyna się teraz, a gdy skończyłaby się w ringu albo tuż przed jego ścianą, okręt leci do najbliższego wolnego miejsca na kursie. */
  _wyjdzWarp(s, dt) {
    const w = this.warp, D = w.dir, teraz = this._drogaRampy(w.v, dt), reszta = (w.cel.x - s.x) * D.x + (w.cel.y - s.y) * D.y + (w.cel.z - s.z) * D.z;
    const t = this.sciany === null ? teraz : this.sciany.wolnyKoniec(s, D, teraz, this.poWarpie.droga);
    if (t <= teraz || t === Infinity) { this._wyjscieWarp(s); return; }
    this._zglos('WARP: wyjście za ścianami ringu');
    if (t < reszta) { w.cel.x = s.x + D.x * t; w.cel.y = s.y + D.y * t; w.cel.z = s.z + D.z * t; }
  }

  /** Wyjście z hipercruise'u: od razu albo, gdy droga hamowania kończy się w ringu, dopiero za jego ścianami (`_krokHipera`). */
  _wyjdzHiper(powod) {
    if (this.reczny3D) { dropHypercruise(this.hc, powod); return; }
    if (this.sciany !== null && this.hc.state === HC_ACTIVE) this._hiperWyjscie = powod; else dropHypercruise(this.hc, powod, false);
  }

  /** Napęd bez celu nie rusza prosto w ścianę ringu: komunikat i true. */
  _scianaNaKursie(s, naped) {
    if (this.sciany === null || !this.sciany.blisko()) return false;
    const t = this.sciany.naKursie(this._kierunek(s, this._katDziobu(s)), SCIANY_NAPEDU.kurs); if (t === Infinity) return false;
    this._zglos(`${naped}: ściana ringu na kursie (${t < 950 ? `${Math.round(t / 50) * 50} m` : `${(t / 1000).toFixed(1).replace('.', ',')} km`}). Wyleć nad ring albo bramą G`);
    return true;
  }
  _kierunek(s, kat) { const D = this._D, c = Math.cos(kat); D.x = Math.cos(s.yaw) * c; D.y = Math.sin(s.yaw) * c; D.z = Math.sin(kat); return D; }

  /** Wyjście ze skoku: rampa przylotu z pędem (`createWarpExitRamp` — vEnd = k × limit bojowy). */
  _wyjscieWarp(s) {
    const w = this.warp;
    w.state = 'idle';
    w.exitRamp = createWarpExitRamp({ v0: w.v, hullLength: this.dlugosc, startTime: this.czas, vEnd: this.vWyjscia });
    w.exitRamp.dirX = w.dir.x; w.exitRamp.dirY = w.dir.y; w.exitRamp.dirZ = w.dir.z;
    w.vExit = this.vWyjscia;
    if (this.podroz) this.podroz.etap = 'rampa';
  }

  /**
   * Skok kursem (bez celu): w dziób, do 400 tys. j., koniec przed pierwszą kulą na kursie. W płaszczyźnie gry zostaje na
   * swojej wysokości, przy planecie (poza płaszczyzną) idzie za pochylonym dziobem.
   */
  _skokKursem(s) {
    const kat = this._katDziobu(s), c = Math.cos(kat), dx = Math.cos(s.yaw) * c, dy = Math.sin(s.yaw) * c, dz = Math.sin(kat);
    const r = promienDoKuli(s.x, s.y, s.z, dx, dy, dz, this.kule, this._ray);
    let d = this.skokKursem;
    if (r.kula && r.t < Infinity) d = Math.min(d, r.t - NAPED.zapasKuli);
    if (d < NAPED.minWarp || d < r.wyjscie) {
      this._zglos(r.kula ? `WARP: ${this._przeszkoda(r)} na kursie — za blisko na skok` : 'WARP: za krótki skok');
      return;
    }
    if (this._scianaNaKursie(s, 'WARP')) return;
    if (this.podroz) this._koniecPodrozy(false, 'skok ręczny');
    this._zacznijLadowanie(s, { x: s.x + dx * d, y: s.y + dy * d, z: s.z + dz * d }, 'kurs', null);
    this._zglos(`WARP: skok kursem ${(d / 1000).toFixed(0)} tys. j.${r.kula && d < this.skokKursem ? ` (przed: ${this._przeszkoda(r)})` : ''}`);
  }

  /** Pochylenie dzioba, za którym idzie napęd bez celu: tylko poza płaszczyzną gry i powyżej drobnego przechyłu. */
  _katDziobu(s) {
    const kat = s.kat || 0;
    return Math.abs(s.z) > NAPED.plaszczyzna && Math.abs(kat) > NAPED.katSkoku ? Math.max(-NAPED.maksKat, Math.min(NAPED.maksKat, kat)) : 0;
  }

  /**
   * Lot zwykły w podróży: R / F autopilota ku wysokości `zc`, liczone od miejsca, w którym pion stanie sam. Szybszego pionu
   * po skoku nie ruszamy: droga hamowania w planie skoku liczy same dysze trzymające wysokość.
   */
  _pionStery(st, zc, s) {
    if (Math.abs(s.vz) > NAPED.pionLot + 1) return;
    const d = (Number(zc) || 0) - s.z - s.vz * Math.abs(s.vz) / (2 * NAPED.pionHamuj);
    if (d > NAPED.pionTol) st.gora = true; else if (d < -NAPED.pionTol) st.dol = true;
  }

  _strefa(x, y) {
    const p = this.pas;
    if (!p) return 1;
    const dx = x - p.x, dy = y - p.y, d = Math.sqrt(dx * dx + dy * dy);
    return d >= p.r0 && d <= p.r1 ? WARP_DRIVE.zones.belt : 1;
  }

  _przelot(s, D, pomin, startu) {
    let f = 1;
    for (const k of this.kule) {
      if (k === pomin || k === startu) continue;
      const ox = k.x - s.x, oy = k.y - s.y, oz = k.z - s.z, along = ox * D.x + oy * D.y + oz * D.z;
      f *= warpFlybySlowdown(along, Math.sqrt(Math.max(0, ox * ox + oy * oy + oz * oz - along * along)), k.R, undefined, 0);
    }
    return f;
  }

  // --- hipercruise ---
  _krokHipera(s, reka, dt) {
    const hc = this.hc, o = this.wyj;
    if (hc.state === HC_IDLE) return;
    if (this.reczny3D) {
      const koniec = krokHiperaRecznego(this.reczny3D, hc, s, reka, dt, this.kule, this.sciany?.ring, o);
      if (koniec) {
        this.reczny3D = null;
        resetHypercruise(hc);
        if (koniec !== 'manual') this._zglos(koniec);
      }
      return;
    }
    if (!hc.target && hc.state !== HC_DROP) this._hcSkala(this._skalaHiperu(s));
    const v = Math.sqrt(s.vx * s.vx + s.vy * s.vy);
    const p = this.podroz;
    let reszta = Infinity, align = 1;
    // oś lotu = dziób w 3D; bez celu pochylenie tylko poza płaszczyzną gry (`_katDziobu`, brane przy starcie)
    const pochyl = hc.target ? (s.kat || 0) : this._hiperKat, cp = Math.cos(pochyl);
    const ox = Math.cos(s.yaw) * cp, oy = Math.sin(s.yaw) * cp, oz = Math.sin(pochyl);
    let kat = s.yaw, katCel = this._hiperKat;
    if (hc.target) {
      const q = this._hiperCel, k = this._ku(s, q);
      kat = k.kurs; katCel = k.kat;
      reszta = (q.x - s.x) * ox + (q.y - s.y) * oy + (q.z - s.z) * oz;
      const c = k.d > 1e-6 ? reszta / k.d : 1;
      align = c > 0 ? c * c : 0;
    }
    o.kat = katCel;
    // O i S zaczynają łagodniejsze hamowanie, a A/D wciąż może skierować dziób na kulę.
    let vWyjscia = HYPERCRUISE_TUNE.exitSpeed;
    if (hc.state === HC_ACTIVE || (hc.state === HC_DROP && !hc.target)) {
      const r = promienDoKuli(s.x, s.y, s.z, ox, oy, oz, this.kule, this._ray);
      if (r.kula && r.t < hypercruiseStopDistance(hc, true) + NAPED.zapasKuli + hc.speed * dt * 2) {
        if (!hc.interrupted) {
          if (hc.state === HC_ACTIVE) dropHypercruise(hc, 'kula', true);
          else { hc.interrupted = true; hc.reason = 'kula'; }
          this._zglos(`HIPERCRUISE: ${this._przeszkoda(r)} na kursie — wyjście`);
        }
        if (!hc.target) {
          // Po nagłym skręcie może zabraknąć miejsca nawet na hamowanie przechwytu.
          const wolne = Math.max(0, r.t - NAPED.zapasKuli);
          const a = hc.decel * HYPERCRUISE_TUNE.interruptDecelMul;
          if (wolne <= vWyjscia * dt) vWyjscia = 0;
          hc.speed = Math.min(hc.speed, Math.sqrt(vWyjscia * vWyjscia + 2 * a * wolne));
        }
      }
    }
    if (this.sciany !== null && hc.state === HC_ACTIVE) this._hiperPrzyRingu(s, ox, oy, oz, dt); else if (hc.state !== HC_ACTIVE) this._hiperWyjscie = false;
    const zdarzenie = stepHypercruise(hc, {
      speed: v, zone: this._strefa(s.x, s.y), remaining: reszta, stopMargin: this.poHiperze.droga,
      brake: false, align, thrust: 1, exitSpeed: vWyjscia
    }, dt);
    if (hc.state === HC_ACTIVE || hc.state === HC_DROP) {
      // kurs: z celem — dziób do celu (obrót × turnMul); bez celu — A / D gracza × turnMul
      const lim = (this.spec?.turnRate || 18) * DEG * (hc.turnMul || 0.5);
      let om;
      if (hc.target) om = warpChargeTurn(s.yaw, s.omega, kat, lim, dt);
      else {
        const ster = reka ? (reka.lewo ? 1 : 0) - (reka.prawo ? 1 : 0) : 0;
        om = ster * lim;
      }
      o.kinematyka = true; o.duch = true;
      o.vx = ox * hc.speed; o.vy = oy * hc.speed; o.vz = oz * hc.speed; o.omega = om;
    } else if (zdarzenie === 'arrive' || zdarzenie === 'exit') {
      // koniec prowadzenia: okręt wraca do modelu lotu z prędkością wyjścia wzdłuż dzioba
      o.kinematyka = true;
      const vv = Math.min(hc.speed, HYPERCRUISE_TUNE.exitSpeed);
      o.vx = ox * vv; o.vy = oy * vv; o.vz = oz * vv; o.omega = 0;
      resetHypercruise(hc);
      this._hiperRecznie = false;
      if (p) p.etap = 'slizg';
    } else if (hc.state === HC_SPOOL && p && p.etap === 'rozruch') {
      // rozruch: lot zwykły trwa — autopilot trzyma dziób na celu
      this._autopilotObrot(s, kat, dt);
    }
  }

  /**
   * Hipercruise przy ringu. Bez celu staje przed ścianą na kursie tak jak przed kulą planety. Zamówione wyjście czeka, aż droga hamowania skończy się w
   * wolnym miejscu. Odcinek podróży przelatuje przez ring jako duch, jego koniec sprawdza plan.
   */
  _hiperPrzyRingu(s, ox, oy, oz, dt) {
    const hc = this.hc, S = this.sciany, D = this._D; D.x = ox; D.y = oy; D.z = oz;
    if (this._hiperWyjscie) { const t = hypercruiseStopDistance(hc, false); if (S.koniecWolny(s.x + ox * t, s.y + oy * t, s.z + oz * t, D, this.poHiperze.droga)) { dropHypercruise(hc, this._hiperWyjscie, false); this._hiperWyjscie = false; return; } }
    if (hc.target) return;
    const dl = hypercruiseStopDistance(hc, true) + this.poHiperze.droga + SCIANY_NAPEDU.przed + hc.speed * dt * 2;
    if (S.naKursie(D, dl) >= dl) return;
    if (S.blisko() && S.wScianie()) { this._hiperWyjscie = this._hiperWyjscie || 'sciana'; return; }      // skręcił w ścianę: leci na drugą stronę i tam staje
    this._hiperWyjscie = false; dropHypercruise(hc, 'sciana', true); this._hamuje = true; this._zglos('HIPERCRUISE: ściana ringu na kursie — wyjście');
  }

  // --- podróż ---
  _zacznijPodroz(s) {
    const c = this.cel;
    if (!c) return;
    let cel = c.kula ? punktPrzyCiele(c.kula, s) : { x: c.x, y: c.y, z: c.z };
    // punkt celu w strefie okrętu (kukły) — wypchnięty na jej brzeg × 1,2 od strony celu (dolot nie w kadłub)
    for (const o of this.przeszkody) {
      const dx = cel.x - o.x, dy = cel.y - o.y, d = Math.sqrt(dx * dx + dy * dy);
      if (d < o.rOmin) { const k = (o.rOmin * 1.2) / (d > 1e-6 ? d : 1); cel.x = o.x + (d > 1e-6 ? dx : 0) * k; cel.y = o.y + (d > 1e-6 ? dy : -o.rOmin * 1.2) * (d > 1e-6 ? k : 1); }
    }
    cel = pozaWarstwa(cel, this.kule);
    const trasa = this._trasaDo(s, cel);
    this.podroz = { cel: { ...cel, nazwa: c.nazwa, id: c.id, kurs: c.kurs }, kula: c.kula || null, trasa, i: 0, etap: 'obrot', rodzaj: '', t0: this.czas,
      start: { x: s.x, y: s.y, z: s.z }, dystans: 0, skoki: 0 };
    let p = s, d = 0; for (const q of trasa) { d += Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z); p = q; }
    this.podroz.dystans = d;
    this.licz.podroze++;
    this._wybierzOdcinek(s);
  }

  /** Trasa z miejsca okrętu do `cel` omijająca ciała i okręty sceny. */
  _trasaDo(s, cel) {
    return trasaPodrozy({ x: s.x, y: s.y, z: s.z }, cel, this.kule, this.przeszkody);
  }

  /** Trasa od nowa z BIEŻĄCEGO miejsca do celu podróży (po zatrzymaniu: ślizg i hamulec zostawiają okręt obok punktu
   *  trasy, a prosta stamtąd do następnego punktu mogłaby przeciąć kulę). */
  _przeplanuj(s) {
    const p = this.podroz;
    if (!p) return;
    p.trasa = this._trasaDo(s, p.cel);
    p.i = 0; p.trasaMig = null; p.przeplanowania = (p.przeplanowania || 0) + 1;
  }

  _wybierzOdcinek(s) {
    const p = this.podroz;
    if (p.i >= p.trasa.length) { if (Number.isFinite(p.cel.kurs)) p.etap = 'ustaw'; else this._koniecPodrozy(true); return; }
    const q = p.trasa[p.i], { d, dz } = this._ku(s, q);
    const ostatni = p.i === p.trasa.length - 1;
    if (d < NAPED.przylot && (!ostatni || Math.abs(dz) < NAPED.przylotZ)) { p.i++; this._wybierzOdcinek(s); return; }
    const progHiper = HYPERCRUISE_TUNE.minLeg + this.poHiperze.droga;
    p.rodzaj = d >= NAPED.minWarp ? 'warp' : (d >= progHiper && this.hc.vmax > 0 ? 'hiper' : 'dolot');
    p.etap = p.rodzaj === 'dolot' ? 'dolot' : 'obrot';
    p.ostatni = ostatni;
  }

  _krokPodrozy(s, dt) {
    const p = this.podroz;
    if (!p) return;
    if (p.etap === 'odsun') { this._odsunOdScian(s, dt); return; }
    if (p.etap === 'ustaw') {
      if (this._zaCiasno(s, p, p.cel.kurs, 0, -1)) { this._koniecPodrozy(true); return; }      // przy ścianie dziób zostaje tak, jak przyleciał
      // na miejscu: dziób ku bramie, potem okręt wraca do gracza
      if (Math.abs(zawin(p.cel.kurs - s.yaw)) < NAPED.stozekLotu && Math.abs(s.omega) < 0.03) { this._koniecPodrozy(true); return; }
      this._pionStery(this._autopilotObrot(s, p.cel.kurs, dt), p.cel.z, s);
      return;
    }
    const q = p.trasa[p.i];
    if (!q) { this._koniecPodrozy(true); return; }
    const K = this._ku(s, q), d = K.d, kat = K.kurs, pochyl = K.kat;
    const v = Math.sqrt(s.vx * s.vx + s.vy * s.vy);
    if (p.etap === 'obrot') {
      if (this._zaCiasno(s, p, kat, pochyl, p.i)) {
        const m = (p.odsuniec = (p.odsuniec || 0) + 1) > 4 ? null : this.sciany.miejsceObrotu(kat, pochyl);
        if (!m) { this._koniecPodrozy(false, 'za ciasno na obrót. Wyleć nad zabudowę ringu'); return; }
        p.etap = 'odsun'; p.odsun = m; p.odCzasu = this.czas; p.wolno = NaN; this._odsunOdScian(s, dt); return;
      }
      const blad = Math.abs(zawin(kat - s.yaw)), bladKata = Math.abs(pochyl - (s.kat || 0));
      this.wyj.kat = pochyl;
      if (p.rodzaj === 'warp') {
        if (blad < NAPED.stozekSkoku && bladKata < NAPED.stozekKata && Math.abs(s.omega) < 0.1) {
          this._zacznijLadowanie(s, q, 'travel', p.ostatni ? p.kula : null);
          p.etap = 'ladowanie'; p.skoki++;
          return;
        }
      } else if (p.rodzaj === 'hiper') {
        if (blad < NAPED.stozekLotu && bladKata < NAPED.stozekLotu && Math.abs(s.omega) < 0.03) {
          this._hcSkala(1);   // odcinek TRAVEL TO (< minWarp — objazd ciała, rozmiar bez skali orbit): prędkość z tabeli
          engageHypercruise(this.hc, { target: { x: q.x, y: q.y }, spool: hypercruiseLegSpool(this.hc.spool, d) });
          this._hiperCel = q; this._hiperKat = pochyl;
          this.licz.hiper++;
          p.etap = 'rozruch';
          return;
        }
      }
      // pion w obrocie tylko się zatrzymuje: wysokość niesie skok albo hipercruise
      this._autopilotObrot(s, kat, dt);
      return;
    }
    if (p.etap === 'slizg') {
      // ślizg z pędem: bez sterów, aż regulator zetnie nadmiar; potem hamulec
      if (!this.warp.slide && v <= (this.spec?.maxSpeed || 500) + 1) p.etap = 'hamuj';
      else { this._pionStery(this._steruj(), q.z, s); return; }
    }
    if (p.etap === 'hamuj') {
      // zatrzymany: odcinek od nowa z bieżącego miejsca (blisko punktu — następny; daleko, np. hipercruise przerwany — dolot / skok)
      if (v <= NAPED.stoj && p.sciana) { this._koniecPodrozy(false, 'ściana ringu na drodze. Dalej sam'); return; }
      if (v <= NAPED.stoj && Math.abs(s.vz) <= NAPED.pionLot) { this._przeplanuj(s); this._wybierzOdcinek(s); return; }
      // Po skoku prawie w pion kurs zostaje dawny, więc resztka prędkości bywa skierowana do tyłu albo w bok. Do tyłu S
      // rozpędza, a hamuje W, w bok hamują Q i E.
      const st = this._steruj(); if (v > NAPED.stoj) this._hamujStery(st, s);
      this._pionStery(st, q.z, s);
      return;
    }
    if (p.etap === 'dolot') {
      // dolot silnikami bojowymi nie zna ringu: gdy ściana jest bliżej niż droga hamowania, okręt staje i oddaje stery
      if (this.sciany !== null && v > 60 && this.sciany.blisko()) { const D = this._D; D.x = s.vx / v; D.y = s.vy / v; D.z = 0; const h = v * v / (1.4 * Math.max(60, this.spec?.decel || 200)) + 250; if (this.sciany.naKursie(D, h) < h) { p.sciana = true; p.etap = 'hamuj'; return; } }
      this._autopilotDolot(s, q, K.poziom, kat, v, dt);
    }
  }

  /** Ster, który gasi większą składową prędkości: wzdłuż kadłuba S albo W, w bok Q albo E. */
  _hamujStery(st, s) {
    const c = Math.cos(s.yaw), n = Math.sin(s.yaw), wzdluz = s.vx * c + s.vy * n, wLewo = s.vy * c - s.vx * n;
    st[Math.abs(wLewo) > Math.abs(wzdluz) ? (wLewo > 0 ? 'bokP' : 'bokL') : wzdluz < 0 ? 'naprzod' : 'wstecz'] = true;
  }

  /** Czy obrót do kursu i pochylenia zahaczyłby o ring (raz na odcinek `nr`: okręt stoi albo płynie wolno). */
  _zaCiasno(s, p, kurs, kat, nr) {
    if (this.sciany === null || p.wolno === nr || !this.sciany.blisko()) return false;
    if (!this.sciany.obrotWolny(kurs, kat)) return true;
    p.wolno = nr; return false;
  }

  /** Autopilot: dyszami, bez obrotu, do miejsca `p.odsun`, w którym kadłub ma się jak obrócić. */
  _odsunOdScian(s, dt) {
    const p = this.podroz, m = p.odsun, O = NAPED.odsun, st = this._steruj(), c = Math.cos(s.yaw), n = Math.sin(s.yaw), dx = m.x - s.x, dy = m.y - s.y, dz = m.z - s.z;
    const wzdluz = dx * c + dy * n, wLewo = dy * c - dx * n, v = s.vx * c + s.vy * n, u = s.vy * c - s.vx * n;
    if (Math.abs(wzdluz) < O.blisko && Math.abs(wLewo) < O.blisko && Math.abs(dz) < O.blisko + NAPED.pionTol && Math.abs(v) + Math.abs(u) < O.wolno && Math.abs(s.vz) < O.wolno) { p.etap = 'obrot'; p.odsun = null; p.przeplanowania = (p.przeplanowania || 0) + 1; return; }
    if (this.czas - p.odCzasu > O.najdluzej) { this._koniecPodrozy(false, 'za ciasno na obrót. Wyleć nad zabudowę ringu'); return; }
    const chce = (d, a) => Math.sign(d) * Math.min(O.v, Math.sqrt(a * Math.max(0, Math.abs(d) - 0.4 * O.blisko))), a = Math.max(40, this.spec?.decel || 200) * 0.7, b = Math.max(20, this.spec?.strafeAccel || 40) * 0.7, ev = chce(wzdluz, a) - v, eu = chce(wLewo, b) - u;
    if (ev > 4) st.naprzod = true; else if (ev < -4) st.wstecz = true;
    if (eu > 4) st.bokL = true; else if (eu < -4) st.bokP = true;
    this._pionStery(st, m.z, s);
  }

  _steruj() {
    const st = this._stery;
    for (const k in st) st[k] = false;
    this.wyj.stery = st;
    return st;
  }

  /** Autopilot bojowy: obrót dzioba do kursu `kat` (klawisze A / D modelu lotu z przewidywaniem hamowania obrotu). */
  _autopilotObrot(s, kat, dt, st = this._steruj()) {
    const blad = zawin(kat - s.yaw);
    // tryb TARCZE gracza (scena podaje `this.postawa` = `POSTAWA_TARCZ` albo null): przyspieszenie obrotu × 0,45
    // gracz na momencie dysz: scena podaje `this.alfaKursu` [w lewo, w prawo] (żywe dysze, tryb TARCZE już wliczony) —
    // obrót w lewo hamują dysze skręcające w prawo i odwrotnie
    const w = s.omega, dysze = this.alfaKursu;
    const acc = dysze ? Math.max(1e-6, dysze[w > 0 ? 1 : 0]) : (this.spec?.turnAccel || 12) * DEG * (this.postawa ? this.postawa.obrot : 1);
    const stopKat = (w * w) / (2 * acc) + Math.abs(w) * dt * 2;
    // w stronę błędu, dopóki droga hamowania obrotu mniejsza niż błąd; potem puszczony ster gasi obrót
    if (Math.abs(blad) > 0.2 * DEG && (Math.sign(w) !== Math.sign(blad) || stopKat < Math.abs(blad))) {
      if (blad > 0) st.lewo = true; else st.prawo = true;
    }
    return st;
  }

  /** Autopilot bojowy: dolot do punktu q i zatrzymanie (profil prędkości z hamulca, dziób do celu); d — odległość w poziomie. */
  _autopilotDolot(s, q, d, kat, v, dt) {
    const st = this._autopilotObrot(s, kat, dt);
    this._pionStery(st, q.z, s);
    const blad = Math.abs(zawin(kat - s.yaw));
    const hamulec = Math.max(60, (this.spec?.decel || 200));
    const vMaks = (this.spec?.maxSpeed || 500) * (this.postawa ? this.postawa.lot : 1);   // tryb TARCZE: limit lotu × 0,4
    const vCel = Math.min(vMaks, Math.sqrt(2 * hamulec * 0.7 * Math.max(0, d - NAPED.przylot * 0.3)));
    // prędkość w kierunku celu
    const vk = d > 1e-6 ? (s.vx * (q.x - s.x) + s.vy * (q.y - s.y)) / d : 0;
    if (d < NAPED.przylot && v < 30) { st.wstecz = v > NAPED.stoj; if (v <= NAPED.stoj && Math.abs(q.z - s.z) < NAPED.przylotZ) { this.podroz.i++; this._wybierzOdcinek(s); } return; }
    if (v > vCel + 25 || (blad > 60 * DEG && v > 40)) st.wstecz = true;
    else if (blad < 15 * DEG && vk < vCel) st.naprzod = true;
  }

  _koniecPodrozy(ok, powod = '') {
    const p = this.podroz;
    if (!p) return;
    const s = this._stan;
    if (ok) {
      this.ostatniaPodroz = { cel: p.cel.nazwa, id: p.cel.id, czas: this.czas - p.t0, dystans: p.dystans, skoki: p.skoki,
        blad: s ? Math.hypot(s.x - p.cel.x, s.y - p.cel.y, s.z - p.cel.z) : null };
      this._zglos(`Przylot: ${p.cel.nazwa} (${(this.czas - p.t0).toFixed(1)} s)`);
    } else this._zglos(`TRAVEL TO: ${powod}`);
    this.podroz = null;
  }

  // ------------------------------------------------------------------------------------------ migawka
  /** Stan dla strony (HUD, obraz skoku, kamera): obiekt prosty (structured clone). */
  /**
   * Stan dla strony (pakiet kroku migawki — kopiuje go `postMessage`): JEDEN trwały obiekt pisany w miejscu co krok (bez
   * alokacji w workerze); pola opcjonalne (`koniec`, `exitRamp`, `podroz`, `cel`, `ostatniaPodroz`) to trwałe podobiekty
   * albo null. Trasa podróży — tablica przeliczana tylko przy nowej / przeplanowanej trasie. Nie trzymaj referencji do
   * podobiektów między krokami (w tym samym wątku — bez kopii — zmieniają się w miejscu).
   */
  migawka() {
    const w = this.warp, hc = this.hc, p = this.podroz, r = w.exitRamp;
    const m = this._mig || (this._mig = nowaMigawka());
    m.tryb = (w.state !== 'idle' || (r && r.active)) ? 'warp' : (hc.state !== HC_IDLE ? 'hiper' : 'bojowy');
    m.czas = this.czas;
    const mw = m.warp;
    mw.state = w.state; mw.charge = w.charge; mw.chargeTime = w.chargeTime; mw.chargeAngle = w.chargeAngle;
    mw.dir.x = w.dir.x; mw.dir.y = w.dir.y; mw.dir.z = w.dir.z;
    mw.speed = w.speed; mw.cruise = w.cruise; mw.zone = w.zone; mw.flybyFactor = w.flybyFactor; mw.kickT = w.kickT; mw.planCzas = w.planCzas;
    if (w.koniec) { const k = m._koniec; k.x = w.koniec.x; k.y = w.koniec.y; k.z = w.koniec.z || 0; mw.koniec = k; } else mw.koniec = null;
    mw.cialoCelu = w.cialoCelu ? w.cialoCelu.id : null; mw.rodzaj = w.rodzaj; mw.slide = w.slide; mw.vExit = w.vExit;
    if (r) { const R = m._rampa; for (const k of POLA_RAMPY) R[k] = r[k]; mw.exitRamp = R; } else mw.exitRamp = null;
    const h = m.hiper;
    h.state = hc.state; h.t = hc.t; h.spool = hc.spoolNow || hc.spool; h.speed = hc.speed; h.vmax = hc.vmax; h.vcap = hc.vcap; h.cel = !!hc.target;
    h.interrupted = hc.interrupted && hc.state === HC_DROP;
    odczytHipera(this.reczny3D, h);
    if (this.cel) { m._cel.id = this.cel.id; m._cel.nazwa = this.cel.nazwa; m.cel = m._cel; } else m.cel = null;
    if (p) {
      const P = m._podroz;
      P.cel = p.celMig || (p.celMig = { ...p.cel });
      P.etap = p.etap; P.rodzaj = p.rodzaj; P.i = p.i; P.n = p.trasa.length;
      P.trasa = p.trasaMig || (p.trasaMig = p.trasa.map((q) => ({ x: q.x, y: q.y, z: q.z || 0 })));
      P.t = this.czas - p.t0; P.dystans = p.dystans;
      m.podroz = P;
    } else m.podroz = null;
    const o = this.ostatniaPodroz;
    if (o) { const O = m._ostatnia; O.cel = o.cel; O.id = o.id; O.czas = o.czas; O.dystans = o.dystans; O.skoki = o.skoki; O.blad = o.blad; m.ostatniaPodroz = O; }
    else m.ostatniaPodroz = null;
    m.komunikat = this.komunikat ? this.komunikat.tekst : '';
    m.duch = this.wyj.duch;
    m.liczniki.skoki = this.licz.skoki; m.liczniki.hiper = this.licz.hiper; m.liczniki.podroze = this.licz.podroze;
    m.poWarpie.droga = this.poWarpie.droga; m.poWarpie.slizg = this.poWarpie.slizg;
    return m;
  }
}

/** Pola rampy wyjścia w migawce (obraz skoku strony czyta je jak `warp.exitRamp` gry). */
const POLA_RAMPY = ['active', 'age', 't0', 'v0', 'vArr', 'vEnd', 'hullLength', 'dirX', 'dirY', 'dirZ', 'slow', 'coast', 'brake', 'tSlowEnd', 'tBrake', 'tHalt', 'dist'];

/** Trwały obiekt migawki napędu (kształt czytany przez stronę; podobiekty `_*` — miejsca pól opcjonalnych). */
function nowaMigawka() {
  const rampa = {}; for (const k of POLA_RAMPY) rampa[k] = 0;
  const m = {
    tryb: 'bojowy', czas: 0,
    warp: { state: 'idle', charge: 0, chargeTime: 0, chargeAngle: NaN, dir: { x: 1, y: 0, z: 0 }, speed: 0, cruise: 0, zone: 1, flybyFactor: 1,
      kickT: -1, planCzas: 0, koniec: null, cialoCelu: null, rodzaj: '', slide: false, vExit: 0, exitRamp: null },
    hiper: { state: HC_IDLE, t: 0, spool: 0, speed: 0, vmax: 0, vcap: 0, cel: false },
    cel: null, podroz: null, ostatniaPodroz: null, komunikat: '', duch: false,
    liczniki: { skoki: 0, hiper: 0, podroze: 0 }, poWarpie: { droga: 0, slizg: 0 }
  };
  // miejsca pól opcjonalnych — niewyliczalne (kopia `postMessage` ich nie niesie)
  const ukryte = { _koniec: { x: 0, y: 0, z: 0 }, _rampa: rampa, _cel: { id: null, nazwa: '' },
    _podroz: { cel: null, etap: '', rodzaj: '', i: 0, n: 0, trasa: null, t: 0, dystans: 0 },
    _ostatnia: { cel: '', id: null, czas: 0, dystans: 0, skoki: 0, blad: null } };
  for (const k in ukryte) Object.defineProperty(m, k, { value: ukryte[k], enumerable: false });
  return m;
}

/**
 * Strojenie planu skoku dla skali orbit N (`ustawSkale`): odcinek N razy dłuższy leci tyle samo czasu co w N = 1 — człon
 * drogi / N, krótki odcinek × N, granice prędkości przelotowej × N; podstawa, minimum i sufit czasu bez zmian.
 */
export function tuneSkokuSkali(tune, N = 1) {
  if (!(N > 0) || N === 1) return tune;
  return Object.freeze({ ...tune, perUnit: tune.perUnit / N, shortDist: tune.shortDist * N, vMin: tune.vMin * N, vMax: tune.vMax * N });
}

/** Czas skoku z celem [s] dla odcinka `d` i napędu (HUD — szacunek). */
export function czasSkoku(d, warpSpeed) {
  return warpTripTime(d, warpTripTuneFor(warpSpeed));
}
export { TRASA };
