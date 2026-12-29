// NOWA GRA — MYŚLIWCE W RDZENIU (moduł czysty: bez three, DOM i okna; liczony w workerze fizyki razem z `ScenaSzkieletu`).
// Reguła `mysliwce-gra`.
//
// Maszyny (myśliwce, bombowce — role z kart eskadr `src/data/fighterSquadrons.js`) to LEKKIE BYTY świata: nie mają
// szkieletu ani płyt, latają w pełnym 3D. Decyzje i lot są dawnego systemu, PRZENIESIONE, nie napisane od nowa:
//  - MÓZG — `src/ai/fighterBrain.js` (role, doktryny, kocioł, przeloty, powrót, wysokość w 3D, bramka ognia 3D) w takcie
//    20 Hz (`ticksAt120(6)`, faza z numeru maszyny — mózgi rozłożone na kroki), świat przez adapter `swiatMozgu.js`;
//  - PILOT — `src/game/flight/fighterFlight.js` w KAŻDYM kroku 60 Hz (zamiar → lot z ograniczonym przeciążeniem, kanał
//    pionowy, awaryjne wypchnięcie z pasa kadłuba — myśliwiec nie rozbija się o kadłub); pozycję całkuje ten moduł;
//  - START z wyrzutni (`fighterLaunch.js`: katapulta burtą, klin przy burcie, kolejka co 0,26 s na wyrzutnię) — wyrzutnie
//    z danych kadłuba (`hangary.js`).
// UKŁAD MÓZGU: x, y — fizyka (X wschód, Y północ); z — wysokość nad POZIOMEM WALKI sceny (`sc.poziom`), tym samym, od
// którego liczy się granica wysokości okrętów (± `LOT_3D.granicaZ`). Sufit pilota (`altCeil`) = granica + 600 (dawny zakres
// lotu maszyn nad najwyżej lecącym okrętem). Przelot, lądowanie i kocioł — względem wysokości NOSICIELA (`altRef`).
// Świat → maszyna: okręty widzi mózg przez WIDOKI (`_widoki`: środek obrysu, kurs ramy M, półosie obrysu mapy, pas
// wysokości z obrysu i ramy, prędkość ciała) — trwały obiekt na okręt, odświeżany co krok.
// BROŃ (`strzal`): pociski, wiązki i rakiety maszyn idą PULĄ WALKI (`walka.js`: `pociskZewnetrzny`, `wiazkaZewnetrzna`,
// `rakietaZewnetrzna`) — ta sama droga trafień w tarczę i płyty co pociski wież, te same efekty obrazu. Pocisk maszyny niesie
// stronę (IFF — nie rani swoich: dawne `friendlyFire.js`), trafia maszyny wroga (kula w ruchu względnym, `trafOdcinek`) —
// hak pętli pocisków walki. Działka maszyn w okręty — 20% obrażeń (`bronOkretu`: decyzja użytkownika 2026-12-03).
// Pociski wież okrętów maszyn NIE trafiają (działa główne nie biorą myśliwców — decyzja użytkownika); obrona punktowa —
// kontrakt małych celów (`stanMalegoCelu`, `przyjmijObrazenia`).
// ESKADRY GRACZA (rozkaz `z` — klawisz Z): bezczynne → START z hangarów Atlasa i ESKORTA → ATAK (cel z namiaru T / cele
// wskazane pierwsze) → POWRÓT (lądowanie w wyrzutniach startu) → ESKORTA… (dawne `wpn.fighters`). Po wylądowaniu wszystkich
// przy POWROCIE — bezczynne, następne Z startuje to, co jest w hangarach (stan na wyrzutnię, straty — odbudowa co 15 s).
// WROGIE NOSICIELE (`wrogNosiciele`): okręt piratów z AI, który działa, wypuszcza partię maszyn (skład `CARRIER_WING_MIX`
// piratów ze starej gry), gdy wróg jest w zasięgu — dawne `updateNpcHangars`; hangar z zapasem i odbudową jak u gracza.
// STYKI: TRAVEL TO (skok / hipercruise), ładowanie skoku, rozruch hipercruise'u — POWRÓT; w skoku (duch) maszyny, które
// nie zdążyły, znikają z błyskiem i wracają do hangaru BEZ straty;
// zniszczony nosiciel gracza — maszyny zostają w szyku przy wraku, Z nie wydaje POWROTU; zniszczony nosiciel wroga —
// maszyny walczą dalej bez nosiciela; reset sceny (F9) czyści wszystko.
// BEZ ALOKACJI w kroku (pula obiektów maszyn, tablice typowane siatki i zdarzeń); alokuje start eskadry (kolejka).
import { DT, prng } from '../stale.js';
import { shipPowerOn } from '../../game/shipPower.js';
import { ticksAt120 } from '../../game/stepDecay.js';
import { runAdvancedFighterAI, ustawSwiatMozgu } from '../../ai/fighterBrain.js';
import { stepFighterFlight, fighterFlightSpec, FIGHTER_FLIGHT_TUNE } from '../../game/flight/fighterFlight.js';
import { getFighterSquadronDef } from '../../data/fighterSquadrons.js';
import { chevronFormationOffset, computeLaunchVector, FIGHTER_LAUNCH } from '../../game/fighterLaunch.js';
import { leadAim3D, shipAimHeight, segmentSphereToi } from '../../game/weapons3D.js';
import { bombFallTime, FIGHTER_BOMB_FALL_ACCEL } from '../../game/fighterBombs.js';
import { MASTER_WEAPONS } from '../../data/weapons.js';
import { wrogie, indeksStrony, STRONY } from '../ai/strony.js';
import { utworzSwiatMozgu } from './swiatMozgu.js';
import { wyrzutnieModelu } from './hangary.js';
import { RODZAJ_MALEGO } from '../walka/maleCele.js';
import { duchSceny } from '../walka/walka.js';
import { POZIOM } from '../poziom.js';

export const MYSLIWCE = Object.freeze({
  maks: 512,                 // pula maszyn sceny
  taktMozgu120: 6,           // mózg 20 Hz (jak dawniej)
  komorka: 600,              // siatka maszyn [j.] (trafienia, zapytania mózgu)
  sufitNad: 600,             // sufit pilota = granica wysokości okrętów + tyle
  wyrzutnieAtlasa: 6,        // 3 na burtę (dawne 6 hardpointów 'hangar' Atlasa)
  promienPocisku: 2,
  /** Skład hangarów gracza (eskadra na wyrzutnię, kolejność wyrzutni od dziobu, naprzemiennie burty). */
  sklady: Object.freeze({
    mysliwce: Object.freeze(['multirole', 'multirole', 'multirole', 'multirole', 'multirole', 'multirole']),
    mieszany: Object.freeze(['multirole', 'multirole', 'multirole', 'multirole', 'bomber', 'bomber'])
  }),
  /** Wrogi nosiciel (dawne `updateNpcHangars`): zatoki, maszyny na zatokę, partia startu, przerwa [s], zasięg wroga [j.]
   *  (dawne 9 km → zasięg wykrycia AI nowej gry 12 km). */
  wrog: Object.freeze({ zatoki: 2, naZatoke: 4, partia: 4, przerwa: 4.5, przerwaRozrzut: 2.5, zasieg: 12000 }),
  /** Skład grupy lotniczej piratów (dawne `CARRIER_WING_MIX.pirate`). */
  mixPiratow: Object.freeze(['interceptor', 'interceptor', 'gunship', 'interceptor', 'bomber', 'multirole', 'torpedo', 'interceptor']),
  /** Działka maszyn w okręty — ułamek obrażeń karty (decyzja użytkownika 2026-12-03 „zostaw 20%”). */
  dzialkaWOkrety: 0.2,
  /** Odbudowa strat hangaru gracza [s]: jedna maszyna na wyrzutnię co tyle (decyzja prowadzącego 2026-12-15 — straty nie
   *  uzupełniają się od ręki; maszyna wylądowana wraca do zapasu, zniszczona i zostawiona w skoku — odbudowa). */
  odbudowaS: 15,
  /** Przy ścianach ringu (`_odRingu`): odstęp [m], hamowanie ku ścianie [m/s²], najszybsze odsuwanie [m/s]. */
  ring: Object.freeze({ luz: 30, a: 700, odsuwa: 120 })
});

/** Rodzaj obrazu na doktrynę (kolejność `FIGHTER_KINDS` obrazu: myśliwiec, przechwytujący, szturmowy, bombowiec, torpedowiec, kanonierka). */
export const RODZAJ_MASZYNY = Object.freeze({ fighter: 0, interceptor: 1, strike: 2, bomber: 3, torpedo: 4, gunship: 5 });
/** Stan mózgu → kod migawki. */
export const STAN_MASZYNY = Object.freeze({ guard: 0, engage_formation: 1, dogfight3D: 2, strafe: 3, bomb_run: 4, torp_run: 5, orbit: 6, rearm: 7, rtb: 8 });
/** Rozkaz eskadr gracza → kod. */
export const ROZKAZ = Object.freeze({ idle: 0, escort: 1, attack: 2, return: 3 });
/** Wynik rozkazu Z (migawka `wynik`). */
export const WYNIK_Z = Object.freeze({ START: 1, ESKORTA: 2, ATAK: 3, POWROT: 4, START_TRWA: 0, BRAK_HANGAROW: -1, WYLACZONE: -2, ZNISZCZONY: -3, SKOK: -4, PUSTE_HANGARY: -5, ZASILANIE: -6 });

/**
 * Rekord maszyny w migawce (Float64): id, x, y, z (świat), vx, vy, vz, kurs, PRZECHYŁ [rad] (ω · v / przeciążenie karty ×
 * 65° — dawne `fighterBankTarget`), rodzaj, strona, hp (0…1), stan, flagi, nosiciel, pochylenie, ciąg (0,25 + 0,75 · v / v_max).
 */
export const POLA_MASZYNY = 17;
const PRZECHYL_MAKS = 65 * Math.PI / 180;
/** Zdarzenie (Float64): typ (`ZD_TYP`), x, y, z (świat), vx, vy, vz, rodzaj, strona. */
export const ZD_MYS = 9;
export const ZD_TYP = Object.freeze({ START: 1, LADOWANIE: 2, SMIERC: 3, ZNIKNIECIE: 4 });
/** Flagi rekordu; MARS — maszyna z hangaru okrętu Marsa (obraz: modele Marsa zamiast maszyn TN / piratów). */
const FLAGA = Object.freeze({ GRACZ: 1, START: 2, POWROT: 4, PIRAT: 8, MARS: 16 });
/** Okręt zbudowany przez Marsa — klucz modelu kończy się na `-mars` (`supercapital-mars`, `pancernik-mars`…). */
export const okretMarsa = (klucz) => typeof klucz === 'string' && klucz.endsWith('-mars');

const HASH = 4096;

/**
 * LENIWE POLA mózgu i pilota (fighterBrain.js, fighterFlight.js) zadeklarowane z góry — jeden kształt obiektu i pola liczbowe
 * od początku liczbowe: pole zerowane na `undefined` przy ponownym użyciu obiektu z puli staje się polem ogólnym i każdy
 * zapis liczby pakuje ją na stercie (pomiar: pilot ~650 B, zapytanie siatki ~1–2 KB na wywołanie). Wartości o tej samej
 * semantyce co brak pola: 0 dla `(pole || 0)` i pól ustawianych przed odczytem, NaN dla `Number.isFinite(pole)`, Infinity
 * dla sufitów (`__flTurn`, `__flVzMax`), null dla obiektów. `__setupAway` zostaje `undefined` (mózg pyta `=== undefined`).
 */
export const POLA_LENIWE = Object.freeze({
  __flSpec: null, __fighterEnv: null, __aiClock: 0, __bombCd: 0, __defCd: 0, targetCommitT: 0, subT: 0, retargetTimer: 0, dogfightTime: 0,
  __altSq: 0, __altOwn: 0, __altSeedOn: false, __flOn: false, __flWx: 0, __flWy: 0, __flTurn: Infinity, __flFace: NaN, __flWz: 0,
  __flVzMax: Infinity, __flOmega: 0, angVel: 0, desiredAngle: 0, __obOn: false, __obX: 0, __obY: 0, __obVx: 0, __obVy: 0, __obC: 1,
  __obS: 0, __obHL: 0, __obHW: 0, __obZb: 0, __obZt: 0, __obAge: 0, __flPushDir: 0, __flPushN: 0, sub: '', __runInit: false,
  __threat: null, __defSide: 0, __jinkAt: 0, __defZ: NaN, __mergeSide: 0, __turnSide: 0, __breakSide: 0, __orbDir: 0, __strPass: 0,
  __strOff: 0, __strBelow: false, __strTarget: null, __bombsPass: 0, __bombRuns: 0, __bombTarget: null, __rearmT: 0, __rearmCx: NaN,
  __rearmCy: NaN, __runDx: 0, __runDy: 0, __runHalf: 0, __beamX: 0, __beamY: 0, __outAng: 0, __orbTarget: null, __torpTarget: null,
  __rtbPh: 0, __mslAmmoMax: 0, turretAngle: NaN, __turAim: NaN, __setupAway: undefined
});

/** Pola bazowe maszyny + leniwe pola mózgu i pilota (`POLA_LENIWE`); obce pola — zerowane przy ponownym użyciu obiektu z puli. */
function nowaMaszyna(slot) {
  return {
    slot, id: 0, gen: 0, dead: true, landed: false, destroyed: false,
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, angle: 0,
    fighter: true, type: 'fighter', squadronId: 'multirole', squadronName: '', fighterDoctrine: 'fighter', __docSq: null,
    strona: 'gracz', friendly: true, isPirate: false, playerOwned: false, mars: false,
    hp: 1, maxHp: 1, accel: 0, maxSpeed: 0, turn: 0, turnAccel: 0, radius: 12, mass: 1, separationRange: 30,
    gun: '', msl: '', mslAmmo: 0, gunCD: 0, mslCD: 0,
    squad: { leader: null, type: 'fighter', squadronId: '' }, squadronIndex: 0, formIndex: 0,
    formationOffset: { x: 0, y: 0, z: 0 }, __tubeLocal: null, __tubeL: { x: 0, y: 0 },
    __launchFrom: null, __launchT: 0, __carrierParent: null,
    target: null, forceTarget: null, state: 'guard',
    faza: 0, nosicielId: -1, iff: 0, eskadra: -1, maly: -1, malyGen: 0, zrodlo: 0,
    ...POLA_LENIWE
  };
}
const BAZA = new Set(Object.keys(nowaMaszyna(0)));
const LENIWE = Object.keys(POLA_LENIWE);

export class Mysliwce {
  /** K — stałe sceny { granicaZ } (bez importu `scena.js` — cykl modułów). */
  constructor(sc, K = {}) {
    this.sc = sc;
    this.granicaZ = Number(K.granicaZ) || 1000;
    this.wl = true;                // przełącznik w grze „Myśliwce”
    this.sklad = 'mysliwce';
    this.wrogNosiciele = false;    // rdzeń domyślnie bez (testy AI okrętów, dema); gra — przełącznik „Wróg wypuszcza myśliwce”
    this.takt = ticksAt120(MYSLIWCE.taktMozgu120, DT);
    const N = MYSLIWCE.maks;
    this.pula = Array.from({ length: N }, (_, i) => nowaMaszyna(i));
    this.wolne = []; for (let i = N - 1; i >= 0; i--) this.wolne.push(i);
    this.lista = [];
    this.rozkazGracza = { order: 'idle' };
    this.cele = [];                // id okrętów: namiar T pierwszy, potem wskazane (strona — `ctx.celeWalki`)
    this.widoki = new Map(); this.widokiLista = [];
    this.kolejka = [];
    this.los = prng(0x5f17e);
    this.zRef = 0;
    this.nastId = 1;
    // siatka maszyn (2D, komórka `komorka`): kubełki z łańcuchem, komórka zapisana — bez duplikatów przy kolizji haszy
    this.glowa = new Int32Array(HASH).fill(-1); this.nast = new Int32Array(N); this.kx = new Int32Array(N); this.ky = new Int32Array(N);
    this._kubly = new Int32Array(HASH); this._nKubly = 0;
    this.zd = new Float64Array(256 * ZD_MYS); this.nZd = 0;
    this.wynikNr = 0; this.wynikKod = 0;
    // HANGARY GRACZA (na wyrzutnię Atlasa): zapas w hangarze i zegar odbudowy strat
    this.zapas = new Int16Array(MYSLIWCE.wyrzutnieAtlasa); this.odbudowa = new Float64Array(MYSLIWCE.wyrzutnieAtlasa);
    this._jest = new Int16Array(MYSLIWCE.wyrzutnieAtlasa);
    this._wypelnijHangary();
    this._skok = 0;                // stan skoku gracza w poprzednim kroku (`_stanSkoku`)
    this.licz = { starty: 0, ladowania: 0, smierci: 0, strzaly: 0, trafienia: 0, bomby: 0, msKrok: 0, msMax: 0, msMozg: 0, msPilot: 0, mozgi: 0, odbudowane: 0, znikniecia: 0, trafieniaPd: 0, zestrzelonePd: 0, pdWlasne: 0, pdObrona: 0, odbudowaneWroga: 0, stratyPd: 0, stratyMaszyny: 0, stratyInne: 0 };
    // BOMBY LOTNICZE (mózg bombowca: `SW.FighterBombs` — punkt upadku i zrzut; wzór `fighterBombs.js`, prawdziwy spadek E4)
    this.bomby = { impactPoint: (b, t, out, def) => this._punktUpadku(b, t, out, def), drop: (b, t, def) => this._zrzut(b, t, def) };
    this.SW = utworzSwiatMozgu(this);
    this._traf = -1;
    this._lead = new Float64Array(4);
    this._v = new Float64Array(3); this._v2 = new Float64Array(3);
    this._p = [0, 0, 0]; this._qR = new Float64Array(7);
    this.lustro = null;            // strona: ostatni pakiet migawki
    // MAŁE CELE (`walka/maleCele.js`, obrona punktowa): rejestr sceny (`sc.walka.male` — nowy po każdym resecie, obsługi
    // zapinane przy zmianie), slot i wcielenie na maszynę (`f.maly`, `f.malyGen`); funkcje obsług stałe (bez domknięć w kroku)
    this._male = null;
    this._naTrafienie = (s, wl, obrazenia, sprawca) => this._trafionaPd(s, wl, obrazenia, sprawca);
    this._naSmierc = (s, wl) => this._zestrzelonaPd(s, wl);
  }

  get n() { return this.lista.length; }

  // --------------------------------------------------------------------------------------------- rozkazy

  rozkaz(nazwa, ...a) {
    switch (nazwa) {
      case 'z': return this.z();
      case 'rozkaz': { const o = a[0]; if (ROZKAZ[o] !== undefined && o !== 'idle') this.rozkazGracza.order = o; return this.rozkazGracza.order; }
      case 'cele': this.cele = Array.isArray(a[0]) ? a[0].filter(Number.isFinite) : []; return this.cele.length;
      case 'wl': this.wl = !!a[0]; if (!this.wl) this.wyczysc(); return this.wl;
      case 'sklad': if (MYSLIWCE.sklady[a[0]] && a[0] !== this.sklad) { this.sklad = a[0]; this._wypelnijHangary(); } return this.sklad;
      case 'wrogNosiciele': this.wrogNosiciele = !!a[0]; return this.wrogNosiciele;
      case 'wrogaEskadra': return this.wrogaEskadra(a[0] || {});
      default: return null;
    }
  }

  _wynik(kod) { this.wynikNr++; this.wynikKod = kod; return kod; }

  /** Klawisz Z: start → eskorta → atak → powrót → eskorta (dawne `wpn.fighters`). */
  z() {
    const g = this.sc.gracz;
    if (!this.wl) return this._wynik(WYNIK_Z.WYLACZONE);
    if (!g) return this._wynik(WYNIK_Z.BRAK_HANGAROW);
    if (!shipPowerOn(g)) return this._wynik(WYNIK_Z.ZASILANIE);
    if (this._stanSkoku()) return this._wynik(WYNIK_Z.SKOK);
    const R = this.rozkazGracza;
    if (this.kolejka.some((q) => q.gracz)) return this._wynik(WYNIK_Z.START_TRWA);
    let wLocie = 0; for (const f of this.lista) if (f.playerOwned) wLocie++;
    if (R.order === 'idle' || wLocie === 0) {
      if (g.zniszczony) return this._wynik(WYNIK_Z.ZNISZCZONY);
      const n = this.startGracza();
      if (n < 0) return this._wynik(WYNIK_Z.BRAK_HANGAROW);
      if (!n) return this._wynik(WYNIK_Z.PUSTE_HANGARY);
      R.order = 'escort';
      return this._wynik(WYNIK_Z.START);
    }
    if (R.order === 'escort') { R.order = 'attack'; return this._wynik(WYNIK_Z.ATAK); }
    if (R.order === 'attack') {
      if (g.zniszczony) { R.order = 'escort'; return this._wynik(WYNIK_Z.ZNISZCZONY); }
      R.order = 'return'; return this._wynik(WYNIK_Z.POWROT);
    }
    R.order = 'escort';
    return this._wynik(WYNIK_Z.ESKORTA);
  }

  /** Wyrzutnie okrętu (raz na model; pamięć w danych modelu). */
  wyrzutnie(ok, ile) {
    const d = ok.d, k = `_wyrzutnie${ile}`;
    return d[k] || (d[k] = wyrzutnieModelu(d, ile));
  }

  /** Pojemność hangaru wyrzutni `ti` (eskadra składu). */
  pojemnosc(ti) {
    const sklad = MYSLIWCE.sklady[this.sklad] || MYSLIWCE.sklady.mysliwce;
    return Math.max(1, getFighterSquadronDef(sklad[ti % sklad.length]).squadSize | 0);
  }

  /**
   * Hangary pełne względem maszyn poza nimi (start, F9 — w locie nic; ZMIANA SKŁADU — maszyny w locie i w kolejce zostają
   * swoje: zapas = pojemność − w locie − w kolejce, straty się nie dopełniają), zegary odbudowy od zera.
   */
  _wypelnijHangary() {
    const J = this._jest;
    this._poza(J);
    for (let ti = 0; ti < this.zapas.length; ti++) { this.zapas[ti] = Math.max(0, this.pojemnosc(ti) - J[ti]); this.odbudowa[ti] = 0; }
  }

  /** Maszyny gracza poza hangarem na wyrzutnię (w locie + w kolejce startu) → J. */
  _poza(J) {
    J.fill(0);
    for (let i = 0; i < this.lista.length; i++) { const f = this.lista[i]; if (f.playerOwned && f.eskadra >= 0 && f.eskadra < J.length) J[f.eskadra]++; }
    for (let i = 0; i < this.kolejka.length; i++) { const q = this.kolejka[i]; if (q.gracz && q.eskadra >= 0 && q.eskadra < J.length) J[q.eskadra]++; }
  }

  /** Odbudowa strat: wyrzutnia z brakiem (pojemność − zapas − w locie − w kolejce) dostaje jedną maszynę co `odbudowaS`. */
  _odbudujHangary() {
    const Z = this.zapas, O = this.odbudowa, J = this._jest;
    this._poza(J);
    for (let ti = 0; ti < Z.length; ti++) J[ti] += Z[ti];
    for (let ti = 0; ti < Z.length; ti++) {
      if (J[ti] >= this.pojemnosc(ti)) { O[ti] = 0; continue; }
      O[ti] += DT;
      if (O[ti] >= MYSLIWCE.odbudowaS) { O[ti] = 0; Z[ti]++; this.licz.odbudowane++; }
    }
  }

  /** Start eskadr gracza z wyrzutni Atlasa — tyle maszyn, ile jest w hangarach. → liczba maszyn w kolejce (−1: brak wyrzutni). */
  startGracza() {
    const g = this.sc.gracz;
    const tubes = this.wyrzutnie(g, MYSLIWCE.wyrzutnieAtlasa);
    if (!tubes.length) return -1;
    const sklad = MYSLIWCE.sklady[this.sklad] || MYSLIWCE.sklady.mysliwce;
    let n = 0;
    for (let ti = 0; ti < tubes.length; ti++) {
      const def = getFighterSquadronDef(sklad[ti % sklad.length]);
      const ile = Math.max(0, Math.min(this.zapas[ti] | 0, def.squadSize | 0));
      this.zapas[ti] -= ile;
      for (let s = 0; s < ile; s++) {
        this.kolejka.push({ gracz: true, nosiciel: g.id, tube: tubes[ti], def, slot: s, ile, eskadra: ti,
          strona: 'gracz', delay: s * FIGHTER_LAUNCH.INTERVAL + (tubes.length > 1 ? (ti / tubes.length) * FIGHTER_LAUNCH.INTERVAL * 0.5 : 0) });
        n++;
      }
    }
    return n;
  }

  /**
   * Wroga eskadra (narzędzia / klawisz deweloperski): { x, y, z (fizyka; domyślnie 6 km przed dziobem gracza), rola, ile,
   * strona, mars (maszyny Marsa — narzędzia: porównanie obrazu z maszynami TN w tej samej bitwie) }. → liczba.
   */
  wrogaEskadra(o) {
    const g = this.sc.gracz;
    const def = getFighterSquadronDef(o.rola || 'multirole');
    const ile = Math.max(1, Math.min(24, o.ile | 0 || def.squadSize || 6));
    let x = o.x, y = o.y, z = o.z;
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      if (!g) return 0;
      const b = g.model.bodies[0], yaw = g.kurs();
      x = b.pos.x + Math.cos(yaw) * 6000; y = b.pos.y + Math.sin(yaw) * 6000; z = b.pos.z + 300;
    }
    if (!Number.isFinite(z)) z = this.zRef + 300;
    const ang = g ? Math.atan2(g.model.bodies[0].pos.y - y, g.model.bodies[0].pos.x - x) : 0;
    let lider = null;
    for (let i = 0; i < ile; i++) {
      const f = this._nowa(def, o.strona || 'piraci');
      if (!f) break;
      const row = Math.ceil(i / 2), wing = i === 0 ? 0 : (i % 2 ? -1 : 1);
      const lx = -row * 140, ly = wing * row * 110, c = Math.cos(ang), s = Math.sin(ang);
      f.x = x + lx * c - ly * s; f.y = y + lx * s + ly * c; f.z = z - this.zRef;
      f.vx = c * def.maxSpeed * 0.6; f.vy = s * def.maxSpeed * 0.6; f.vz = 0; f.angle = ang;
      f.mars = !!o.mars;
      if (!lider) lider = f;
      f.squad.leader = lider; f.formationOffset.x = lx; f.formationOffset.y = ly; f.formationOffset.z = -wing * row * 18;
      this._zdarzenie(ZD_TYP.START, f);
    }
    return ile;
  }

  // --------------------------------------------------------------------------------------------- pula

  _nowa(def, strona) {
    if (!this.wolne.length) return null;
    const f = this.pula[this.wolne.pop()];
    for (let i = 0; i < LENIWE.length; i++) f[LENIWE[i]] = POLA_LENIWE[LENIWE[i]];   // leniwe pola z poprzedniego życia
    for (const k in f) if (!BAZA.has(k)) f[k] = undefined;        // pola spoza listy (rzadkie gałęzie mózgu)
    // obiekt bywał celem, liderem albo zagrożeniem innych maszyn — odwołania do niego nie mogą ożyć z nową maszyną
    for (const o of this.lista) {
      if (o.target === f) o.target = null; if (o.forceTarget === f) o.forceTarget = null;
      if (o.squad.leader === f) o.squad.leader = null; if (o.__threat === f) o.__threat = null;
    }
    f.id = this.nastId++; f.gen++;
    f.dead = false; f.landed = false; f.destroyed = false;
    f.x = f.y = f.z = f.vx = f.vy = f.vz = 0; f.angle = 0;
    f.type = def.id === 'interceptor' ? 'interceptor' : 'fighter';
    f.squadronId = def.id; f.squadronName = def.name; f.fighterDoctrine = def.doctrine || 'fighter'; f.__docSq = def.id;
    f.strona = strona; f.friendly = strona === 'gracz' || strona === 'tn'; f.isPirate = strona === 'piraci'; f.playerOwned = strona === 'gracz';
    f.mars = false;
    f.hp = def.hp; f.maxHp = def.hp; f.accel = def.accel; f.maxSpeed = def.maxSpeed; f.turn = def.turn; f.turnAccel = def.turn * 4;
    f.radius = def.radius; f.mass = def.mass; f.separationRange = def.separationRange;
    f.gun = def.weaponId; f.msl = def.missileId; f.mslAmmo = def.missileAmmo; f.gunCD = 0.5; f.mslCD = 0;
    f.squad.leader = null; f.squad.squadronId = def.id; f.squadronIndex = 0; f.formIndex = 0;
    f.formationOffset.x = f.formationOffset.y = f.formationOffset.z = 0;
    f.__tubeLocal = null; f.__launchFrom = null; f.__launchT = 0; f.__carrierParent = null;
    f.target = null; f.forceTarget = null; f.state = 'guard';
    f.faza = (f.slot * 7) % this.takt; f.nosicielId = -1; f.iff = indeksStrony(strona); f.eskadra = -1; f.zrodlo = 0;
    this.lista.push(f);
    return f;
  }

  _zwolnij(k) {
    const f = this.lista[k];
    f.dead = true;
    if (f.maly >= 0) { if (this._male) this._male.usun(f.maly, f.malyGen); f.maly = -1; }
    const L = this.lista, j = L.length - 1;
    if (k !== j) L[k] = L[j];
    L.length = j;
    this.wolne.push(f.slot);
  }

  /** Wszystkie maszyny i kolejka startów od nowa (reset sceny, przełącznik wył.). */
  /** Maszyny i kolejki NPC zostają na polu bitwy. */
  zmienNosiciela() {
    for (let i = this.lista.length - 1; i >= 0; i--) {
      const f = this.lista[i];
      if (f.nosicielId !== this.sc.gracz.id) continue;
      f.dead = true;
      if (f.maly >= 0) { this._male?.usun(f.maly, f.malyGen); f.maly = -1; }
      this.wolne.push(f.slot);
      this.lista.splice(i, 1);
    }
    this.kolejka = this.kolejka.filter(q => !q.gracz);
    this.rozkazGracza.order = 'idle';
    this._wypelnijHangary();
    this._skok = 0;
  }

  wyczysc() {
    for (const f of this.lista) {
      f.dead = true; this.wolne.push(f.slot);
      if (f.maly >= 0) { if (this._male) this._male.usun(f.maly, f.malyGen); f.maly = -1; }
    }
    this.lista.length = 0;
    this.kolejka.length = 0;
    this.rozkazGracza.order = 'idle';
    this.widoki.clear(); this.widokiLista.length = 0;
    this.glowa.fill(-1);
    this.nZd = 0;
    // F9 = świeża scena: losowanie, numery maszyn i kolejność wolnych slotów od nowa, hangary pełne
    this.los = prng(0x5f17e); this.nastId = 1;
    this.wolne.length = 0; for (let i = this.pula.length - 1; i >= 0; i--) this.wolne.push(i);
    this._wypelnijHangary(); this._skok = 0;
  }

  // --------------------------------------------------------------------------------------------- widoki okrętów

  /** Widoki okrętów dla mózgu (środek obrysu, kurs, półosie, pas, prędkość) — co krok, bez alokacji poza nowym okrętem. */
  _widoki() {
    const sc = this.sc, L = sc.okrety;
    for (const w of this.widokiLista) w._jest = false;
    let zmiana = false;
    for (let i = 0; i < L.length; i++) {
      const ok = L[i];
      let w = this.widoki.get(ok.id);
      if (!w || w.ok !== ok) {
        const ob = ok.d.obrys, cx = (ob.x0 + ob.x1) / 2, cy = (ob.y0 + ob.y1) / 2;
        const halfLen = (ob.x1 - ob.x0) / 2, halfWid = (ob.y1 - ob.y0) / 2;
        w = { __widok: true, ok, id: ok.id, x: 0, y: 0, pos: { x: 0, y: 0 }, vx: 0, vy: 0, z: 0, zOdn: 0, angle: 0,
          radius: Math.sqrt(halfLen * halfLen + halfWid * halfWid), geomR: Math.sqrt(halfLen * halfLen + halfWid * halfWid), halfLen, halfWid,
          cxL: cx, cyL: cy, czL: (ob.z0 + ob.z1) / 2, zSrW: 0,
          dead: false, destroyed: false, isCapitalShip: true, fighter: false, type: 'okret', strona: 'neutralny', friendly: false, isPirate: false,
          model3DProfileId: 'szkielet', shipFrame: undefined, __hullBand: null, wrak: false, aktywny: false, wskazany: false, _jest: true };
        w.__hullBand = { zBot: 0, zTop: 0, id: 'szkielet', m: 'szkielet', f: undefined, t: 'okret', p: false };
        this.widoki.set(ok.id, w);
        zmiana = true;
      }
      w._jest = true;
      const P = this._p;
      ok.model.zRamy(w.cxL, w.cyL, w.czL, P);
      w.x = w.pos.x = P[0]; w.y = w.pos.y = P[1]; w.zSrW = P[2];
      const r = ok.model.ramaM, b = ok.model.bodies[0];
      w.angle = Math.atan2(r.R[3], r.R[0]);
      w.vx = b.vel.x; w.vy = b.vel.y;
      w.zOdn = r.o[2] - this.zRef;
      const ob = ok.d.obrys, hb = w.__hullBand;
      hb.zBot = P[2] - w.czL + ob.z0 - this.zRef; hb.zTop = P[2] - w.czL + ob.z1 - this.zRef;
      w.z = (hb.zBot + hb.zTop) * 0.5;
      // wrak (rozbity / zniszczony): neutralny dla mózgu — nie cel, ale dalej przeszkoda (prześwit); maszyny przestają go bić
      const wrak = ok === sc.gracz ? !!ok.zniszczony : !ok.dzialajacy;
      const strona = wrak ? 'neutralny' : (ok.strona || 'neutralny');
      if (wrak && !w.wrak) this._zapomnijCel(w);
      w.wrak = wrak;
      // cel dla mózgu: gracz, okręt z AI albo okręt wskazany (cele walki gracza); bierne kukły — tylko wskazane
      w.wskazany = ok !== sc.gracz && !wrak && this.cele.indexOf(ok.id) >= 0;
      w.aktywny = ok === sc.gracz || !!(ok.ai && ok.ai.wl) || w.wskazany;
      if (w.strona !== strona) { w.strona = strona; w.friendly = strona === 'gracz' || strona === 'tn'; w.isPirate = strona === 'piraci'; hb.p = w.isPirate; }
    }
    for (let i = this.widokiLista.length - 1; i >= 0; i--) {
      const w = this.widokiLista[i];
      if (w._jest) continue;
      w.dead = true; w.destroyed = true;
      this.widoki.delete(w.id);
      this._zapomnijCel(w);
      for (const f of this.lista) { if (f.squad.leader === w) f.squad.leader = null; if (f.__carrierParent === w) f.__carrierParent = null; if (f.__launchFrom === w) f.__launchFrom = null; }
      zmiana = true;
    }
    if (zmiana) { this.widokiLista.length = 0; for (const w of this.widoki.values()) this.widokiLista.push(w); }
    // nosiciel wroga stał się wrakiem — jego maszyny walczą dalej bez nosiciela (gracz: zostają w szyku przy wraku)
    for (const f of this.lista) {
      const c = f.__carrierParent;
      if (c && c.wrak && !f.playerOwned) { f.__carrierParent = null; if (f.squad.leader === c) f.squad.leader = null; }
    }
  }

  _zapomnijCel(w) {
    for (const f of this.lista) { if (f.target === w) f.target = null; if (f.forceTarget === w) f.forceTarget = null; }
  }

  widokOkretu(id) { return this.widoki.get(id) || null; }

  _duchGracza() { return !!duchSceny(this.sc); }

  /**
   * Skok gracza: 0 — nic, 1 — zapowiedź (TRAVEL TO ze skokiem albo hipercruise'em — już w obrocie przed nim, ładowanie skoku,
   * rozruch hipercruise'u), 2 — w skoku (duch napędu). Ładowanie skoku trwa 0,8 s (`driveModes.js` `chargeTime`) — POWRÓT
   * idzie od rozkazu podróży, żeby maszyny miały czas dolecieć (decyzja prowadzącej 2026-12-15).
   */
  _stanSkoku() {
    // platforma toru szybkiego ruchu (`naped/tor.js`): 30 km/s, maszyny za nią nie nadążą
    const tor = this.sc.tor;
    if (tor?.trzyma) return tor.stan === 'czeka' ? 1 : 2;
    const n = this.sc.naped;
    if (!n) return 0;
    if (n.wyj && n.wyj.duch) return 2;
    const p = n.podroz;
    if (p && (p.rodzaj === 'warp' || p.rodzaj === 'hiper' || p.rodzaj === '')) return 1;
    if (n._startPodrozy) return 1;
    return (n.warp && n.warp.state !== 'idle') || (n.hc && n.hc.state !== 'idle') ? 1 : 0;
  }

  /** Okręt wskazany przez gracza (cele walki: namiar T i wskazane) — maszyny gracza biją go jak wieże, każdej strony. */
  wskazany(okId) { return this.cele.indexOf(okId) >= 0; }

  // --------------------------------------------------------------------------------------------- świat mózgu

  /** Cel z namiaru gracza (pierwszy z listy celów strony, działający — także neutralny: rozkaz gracza, jak wieże). */
  celNamiaru() {
    for (let i = 0; i < this.cele.length; i++) {
      const w = this.widoki.get(this.cele[i]);
      if (w && !w.dead && !w.wrak && w.wskazany) return w;
    }
    return null;
  }

  wysokoscOdniesienia(f) {
    const c = f.__carrierParent || f.squad.leader;
    if (c && c.__widok) return c.zOdn;
    return 0;
  }

  /** Punkt (x, y) nad kadłubem okrętu: komórka mapy wysokości z bryłą (rama M na wysokości środka obrysu). */
  nadKadlubem(t, x, y) {
    if (!t) return false;
    if (!t.__widok) { const dx = x - t.x, dy = y - t.y, r = Math.max(20, t.radius || 12); return dx * dx + dy * dy <= r * r; }
    const ok = t.ok, m = ok.d.mapa, q = this._p;
    ok.model.doRamy(x, y, t.zSrW, q);
    const cx = Math.floor((q[0] - m.x0) / m.cell), cy = Math.floor((q[1] - m.y0) / m.cell);
    if (cx < 0 || cy < 0 || cx >= m.W || cy >= m.H) return false;
    return Number.isFinite(m.top[cy * m.W + cx]);
  }

  /** Ściana ringu blisko maszyny: ku niej najwyżej tyle, ile zdąży wyhamować, więc maszyna skręca wzdłuż ściany i się o nią nie rozbija. */
  _odRingu(f, G) {
    const Q = this._qR, M = MYSLIWCE.ring; Q[0] = f.x; Q[1] = f.y; Q[2] = f.z + this.zRef; G.odstepT(Q, true); const d = Q[3];
    if (d >= 399) return;
    const vn = f.vx * Q[4] + f.vy * Q[5] + f.vz * Q[6], wolno = d > M.luz ? -Math.sqrt(2 * M.a * (d - M.luz)) : Math.min(M.odsuwa, 3 * (M.luz - d));
    if (vn >= wolno) return;
    const w = wolno - vn; f.vx += w * Q[4]; f.vy += w * Q[5]; f.vz += w * Q[6];
  }

  /** Zapytanie siatki (2D): maszyny i okręty w promieniu r → buf, zwraca liczbę. */
  zapytaj(x, y, r, buf) {
    let n = 0;
    const C = MYSLIWCE.komorka, r2 = r * r;
    const x0 = (Math.floor((x - r) / C) | 0), x1 = (Math.floor((x + r) / C) | 0), y0 = (Math.floor((y - r) / C) | 0), y1 = (Math.floor((y + r) / C) | 0);
    for (let cx = x0; cx <= x1; cx++) for (let cy = y0; cy <= y1; cy++) {
      for (let i = this.glowa[this._hasz(cx, cy)]; i >= 0; i = this.nast[i]) {
        if (this.kx[i] !== cx || this.ky[i] !== cy) continue;
        const f = this.pula[i];
        if (f.dead) continue;
        const dx = f.x - x, dy = f.y - y;
        if (dx * dx + dy * dy <= r2) buf[n++] = f;
      }
    }
    for (const w of this.widokiLista) {
      if (w.dead) continue;
      const dx = w.x - x, dy = w.y - y, rr = r + w.geomR;
      if (dx * dx + dy * dy <= rr * rr) buf[n++] = w;
    }
    return n;
  }

  _hasz(cx, cy) { return (Math.imul(cx, 73856093) ^ Math.imul(cy, 19349663)) & (HASH - 1); }

  _siatka() {
    for (let k = 0; k < this._nKubly; k++) this.glowa[this._kubly[k]] = -1;
    this._nKubly = 0;
    const C = MYSLIWCE.komorka;
    for (const f of this.lista) {
      const cx = Math.floor(f.x / C) | 0, cy = Math.floor(f.y / C) | 0, h = this._hasz(cx, cy), i = f.slot;
      this.kx[i] = cx; this.ky[i] = cy;
      if (this.glowa[h] < 0 && this._nKubly < HASH) this._kubly[this._nKubly++] = h;
      this.nast[i] = this.glowa[h]; this.glowa[h] = i;
    }
  }

  /** Wybór celu (wzór `aiUtils.aiPickBestTarget`): okręty i maszyny wrogie w zasięgu, najlepsza ocena. */
  najlepszyCel(self, zasieg) {
    const SW = this.SW, r2 = zasieg * zasieg;
    let best = null, bestS = -Infinity;
    for (const w of this.widokiLista) {
      if (!SW.isEnemyUnit(self, w)) continue;
      const dx = w.x - self.x, dy = w.y - self.y;
      if (dx * dx + dy * dy > r2) continue;
      const s = SW.scoreAiTarget(self, w, true);
      if (s > bestS) { bestS = s; best = w; }
    }
    for (const u of this.lista) {
      if (!SW.isEnemyUnit(self, u)) continue;
      const dx = u.x - self.x, dy = u.y - self.y;
      if (dx * dx + dy * dy > r2) continue;
      const s = SW.scoreAiTarget(self, u, true);
      if (s > bestS) { bestS = s; best = u; }
    }
    return best;
  }

  /** Separacja (wzór dawnej `applySeparationForces` dla par maszyn, w 3D). → out { ax, ay }. */
  separacja(npc, out) {
    out.ax = 0; out.ay = 0;
    const C = MYSLIWCE.komorka, R = 450, inCombat = !!npc.target;
    const x0 = (Math.floor((npc.x - R) / C) | 0), x1 = (Math.floor((npc.x + R) / C) | 0), y0 = (Math.floor((npc.y - R) / C) | 0), y1 = (Math.floor((npc.y + R) / C) | 0);
    const myR = npc.radius || 20, gain = 1 / Math.max(1, npc.mass || 1);
    for (let cx = x0; cx <= x1; cx++) for (let cy = y0; cy <= y1; cy++) {
      for (let i = this.glowa[this._hasz(cx, cy)]; i >= 0; i = this.nast[i]) {
        if (this.kx[i] !== cx || this.ky[i] !== cy) continue;
        const o = this.pula[i];
        if (o === npc || o.dead) continue;
        const dx = npc.x - o.x, dy = npc.y - o.y, dz = npc.z - o.z, d2 = dx * dx + dy * dy + dz * dz;
        const pr = myR + (o.radius || 20), enemy = wrogie(npc.strona, o.strona);
        const safe = enemy ? pr + 10 : pr + (inCombat ? 22 : 46);
        if (!(d2 < safe * safe)) continue;
        const d = Math.sqrt(d2) || 1, f = (safe - d) * (enemy ? 6 : (inCombat ? 8 : 12)) * gain;
        out.ax += (dx / d) * f; out.ay += (dy / d) * f;
      }
    }
    return out;
  }

  // --------------------------------------------------------------------------------------------- broń

  /** Strzał maszyny (mózg: `spawnBulletAdapter`) — pocisk, wiązka albo rakieta przez pulę walki. */
  strzal(npc, target, def) {
    const W = this.sc.walka;
    if (!W || !def || !target || npc.dead) return;
    const zW = npc.z + this.zRef;
    const L = this._lead, V = this._v;
    // punkt celu (świat) i jego prędkość
    let tx, ty, tz, tvx, tvy, tvz = 0;
    if (target.__widok) {
      tx = target.x; ty = target.y; tvx = target.vx; tvy = target.vy;
      const hb = target.__hullBand, dx = tx - npc.x, dy = ty - npc.y, dh = Math.sqrt(dx * dx + dy * dy);
      const vh = Math.sqrt(npc.vx * npc.vx + npc.vy * npc.vy);
      let tanP = npc.vz / Math.max(vh, 1); if (tanP > 6) tanP = 6; else if (tanP < -6) tanP = -6;
      tz = shipAimHeight(zW, dh, tanP, hb.zBot + this.zRef, hb.zTop + this.zRef);
    } else { tx = target.x; ty = target.y; tz = target.z + this.zRef; tvx = target.vx; tvy = target.vy; tvz = target.vz; }
    const rakieta = def.category === 'rocket' || def.category === 'torpedo';
    const wiazka = !rakieta && !Number.isFinite(Number(def.baseSpeed));
    const speed = rakieta || wiazka ? Infinity : Number(def.baseSpeed) || 2000;
    leadAim3D(tx - npc.x, ty - npc.y, tz - zW, tvx - npc.vx, tvy - npc.vy, tvz - npc.vz, speed, L);
    let dl = Math.sqrt(L[0] * L[0] + L[1] * L[1] + L[2] * L[2]) || 1;
    let dx = L[0] / dl, dy = L[1] / dl, dz = L[2] / dl;
    const sp = Number(def.spread) || 0;
    if (sp > 0 && !rakieta) {
      // rozrzut w dwóch osiach ⟂ kierunku (jak wieże walki)
      const ux = Math.abs(dz) < 0.9 ? 0 : 1, uz = Math.abs(dz) < 0.9 ? 1 : 0;
      let ax = dy * uz, ay = dz * ux - dx * uz, az = -dy * ux;
      const al = Math.sqrt(ax * ax + ay * ay + az * az) || 1; ax /= al; ay /= al; az /= al;
      const bx = dy * az - dz * ay, by = dz * ax - dx * az, bz = dx * ay - dy * ax;
      const r1 = (this.los() * 2 - 1) * sp * 0.5, r2 = (this.los() * 2 - 1) * sp * 0.5;
      dx += ax * r1 + bx * r2; dy += ay * r1 + by * r2; dz += az * r1 + bz * r2;
      dl = Math.sqrt(dx * dx + dy * dy + dz * dz); dx /= dl; dy /= dl; dz /= dl;
    }
    const r0 = (npc.radius || 12) + 2;
    const px = npc.x + dx * r0, py = npc.y + dy * r0, pz = zW + dz * r0;
    this.licz.strzaly++;
    if (rakieta) {
      V[0] = npc.vx; V[1] = npc.vy; V[2] = npc.vz;
      if (target.__widok) {
        const q = this._p;
        target.ok.model.doRamy(target.x, target.y, tz, q);
        // punkt celu rakiety / torpedy — środek grubości kadłuba w tym miejscu (mapa wysokości); wysokość z pasu całego
        // obrysu wisiała nad niskim pokładem i rakieta wybuchała w próżni
        const m = target.ok.d.mapa, cx = Math.floor((q[0] - m.x0) / m.cell) | 0, cy = Math.floor((q[1] - m.y0) / m.cell) | 0;
        if (cx >= 0 && cy >= 0 && cx < m.W && cy < m.H && Number.isFinite(m.top[cy * m.W + cx])) q[2] = (m.top[cy * m.W + cx] + m.bot[cy * m.W + cx]) * 0.5;
        { const P = this._v2; target.ok.model.zRamyT(q, 0, P); tx = P[0]; ty = P[1]; tz = P[2]; }
        W.rakietaZewnetrzna(def.id, px, py, pz, dx, dy, dz, V, npc.iff, target.ok.id, q, -1, tx, ty, tz);
      } else W.rakietaZewnetrzna(def.id, px, py, pz, dx, dy, dz, V, npc.iff, -1, null, target.slot, tx, ty, tz);
      return;
    }
    if (wiazka) { W.wiazkaZewnetrzna(def.id, px, py, pz, dx, dy, dz, Number(def.baseRange) || 1000, npc.iff, npc.vx, npc.vy, npc.vz); return; }
    const zycie = (Number(def.baseRange) || 1200) / speed * 1.05;
    W.pociskZewnetrzny(def.id, px, py, pz, dx * speed + npc.vx, dy * speed + npc.vy, dz * speed + npc.vz, npc.vx, npc.vy, npc.vz, zycie, npc.iff);
  }

  /**
   * Punkt upadku bomby zrzuconej teraz (dawne `FighterBombs.impactPoint`, spadek 3D): bomba niesie prędkość bombowca
   * i spada ku brzegowi pasa kadłuba celu po swojej stronie z przyspieszeniem broni (`fallAccel` / 720 j/s²); punkt
   * w ruchu względnym (cel jedzie swoją prędkością). → out { x, y, t }; false — cel nie jest okrętem.
   */
  _punktUpadku(npc, t, out, def) {
    if (!npc || !t || !t.__widok || t.dead) return false;
    const hb = t.__hullBand, z = npc.z, down = z >= (hb.zBot + hb.zTop) * 0.5;
    const h = down ? z - hb.zTop : hb.zBot - z, v0 = (down ? -1 : 1) * npc.vz;
    const a = Number(def?.fallAccel) || FIGHTER_BOMB_FALL_ACCEL;
    const tf = bombFallTime(h, v0, a);
    out.x = npc.x + (npc.vx - t.vx) * tf; out.y = npc.y + (npc.vy - t.vy) * tf; out.t = tf;
    return true;
  }

  /** Zrzut bomby (dawne `FighterBombs.drop`): pocisk puli walki z przyspieszeniem ku kadłubowi celu, rozrzut karty. */
  _zrzut(npc, t, def) {
    const W = this.sc.walka;
    if (!W || !npc || !t || !t.__widok || t.dead || !def) return false;
    const hb = t.__hullBand, down = npc.z >= (hb.zBot + hb.zTop) * 0.5;
    const a = Number(def.fallAccel) || FIGHTER_BOMB_FALL_ACCEL;
    let x = npc.x, y = npc.y;
    const sc = Number(def.bombScatter) || 0;
    if (sc > 0) { const ang = this.los() * Math.PI * 2, r = sc * Math.sqrt(this.los()); x += Math.cos(ang) * r; y += Math.sin(ang) * r; }
    const V = this._v; V[0] = npc.vx; V[1] = npc.vy; V[2] = npc.vz;
    const r0 = (npc.radius || 16) * 0.6;
    const j = W.bombaZewnetrzna(def.id, x, y, npc.z + this.zRef + (down ? -r0 : r0), V, down ? -a : a, npc.iff, 4);
    if (j < 0) return false;
    this.licz.bomby++;
    return true;
  }

  /**
   * Odcinek pocisku (świat; a — początek kroku, b — koniec) w maszyny strony wrogiej `iff` (indeks `STRONY`): kula maszyny
   * w RUCHU WZGLĘDNYM (maszyna w kroku z p do p + v·DT — walka liczy się przed krokiem maszyn). → ułamek odcinka [0, 1]
   * najbliższego trafienia albo −1; maszyna w `this._traf`. Bez alokacji.
   */
  trafOdcinek(ax, ay, az, bx, by, bz, iff) {
    this._traf = -1;
    if (!this.lista.length || iff < 0) return -1;
    const strona = STRONY[iff], C = MYSLIWCE.komorka, zR = this.zRef, pad = 80;
    const x0 = (Math.floor((Math.min(ax, bx) - pad) / C) | 0), x1 = (Math.floor((Math.max(ax, bx) + pad) / C) | 0);
    const y0 = (Math.floor((Math.min(ay, by) - pad) / C) | 0), y1 = (Math.floor((Math.max(ay, by) + pad) / C) | 0);
    let best = 2;
    for (let cx = x0; cx <= x1; cx++) for (let cy = y0; cy <= y1; cy++) {
      for (let i = this.glowa[this._hasz(cx, cy)]; i >= 0; i = this.nast[i]) {
        if (this.kx[i] !== cx || this.ky[i] !== cy) continue;
        const f = this.pula[i];
        if (f.dead || f.hp <= 0 || !wrogie(strona, f.strona)) continue;
        const fz = f.z + zR;
        // ruch względny: początek względem p, koniec względem p + v·DT
        const u = segmentSphereToi(ax - f.x, ay - f.y, az - fz, bx - f.x - f.vx * DT, by - f.y - f.vy * DT, bz - fz - f.vz * DT, 0, 0, 0, (f.radius || 12) + MYSLIWCE.promienPocisku);
        if (u >= 0 && u < best) { best = u; this._traf = i; }
      }
    }
    return best <= 1 ? best : -1;
  }

  /** Kontrakt małego celu: przyjęcie obrażeń przez maszynę (slot). */
  przyjmijObrazenia(slot, obrazenia) {
    const f = this.pula[slot];
    if (!f || f.dead || f.hp <= 0) return false;      // zestrzelona w tym kroku — dalsze pociski przez nią przelatują
    f.hp -= obrazenia; f.zrodlo = 2;
    this.licz.trafienia++;
    return true;
  }

  /** Pozycja maszyny (slot, generacja z chwili namiaru) w świecie → out (3); false — nie żyje albo slot ma już inną maszynę. */
  punktMaszyny(slot, gen, out) {
    const f = this.pula[slot];
    if (!f || f.dead || f.gen !== gen) return false;
    out[0] = f.x; out[1] = f.y; out[2] = f.z + this.zRef;
    return true;
  }

  /** Wybuch (rakieta) w świecie: maszyny strony wrogiej `iff` w promieniu dostają obrażenia z zanikiem liniowym;
   *  `pomin` — slot trafiony wprost (obrażenia już przyjęte). */
  wybuch(x, y, z, promien, obrazenia, iff, pomin = -1) {
    if (!this.lista.length || !(promien > 0)) return;
    const strona = iff >= 0 ? STRONY[iff] : null, zR = this.zRef;
    for (const f of this.lista) {
      if (f.dead || f.slot === pomin || (strona && !wrogie(strona, f.strona))) continue;
      const dx = f.x - x, dy = f.y - y, dz = f.z + zR - z, r = promien + (f.radius || 12);
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > r * r) continue;
      f.hp -= obrazenia * (1 - Math.sqrt(d2) / r * 0.5); f.zrodlo = 2;
      this.licz.trafienia++;
    }
  }

  /** Lądowanie maszyny (mózg: `landFighter`) — znika w hangarze nosiciela. */
  laduj(npc) {
    if (!npc || npc.dead) return false;
    npc.landed = true;
    return true;
  }

  // --------------------------------------------------------------------------------------------- krok

  /**
   * Płaszczyzna, od której mózg liczy wysokość (`zRef`): poziom walki (`poziom.js`). Maszyny w locie zostają na swoim miejscu
   * w świecie. Gdy gracz odleciał od wszystkich, walczą dalej tam, gdzie były.
   */
  _plaszczyzna() {
    const sc = this.sc, z = sc.poziom ?? sc.zStartu ?? 0, p = sc.gracz ? sc.gracz.model.bodies[0].pos : null;
    if (z === this.zRef) return;
    if (p && this.lista.length) {
      let blisko = false;
      for (const f of this.lista) { const x = f.x - p.x, y = f.y - p.y, h = f.z + this.zRef - p.z; if (x * x + y * y + h * h < POZIOM.spotkanie * POZIOM.spotkanie) { blisko = true; break; } }
      if (!blisko) return;
      for (const f of this.lista) f.z += this.zRef - z;
    }
    this.zRef = z;
  }

  /** Krok 60 Hz po walce (ramy okrętów z końca kroku, trafienia pocisków tego kroku już na maszynach). */
  krok() {
    const t0 = performance.now(), sc = this.sc;
    this.nZd = 0;
    if (!this.wl) { if (this.lista.length) this.wyczysc(); return; }
    if (sc.gracz && !sc.gracz.zniszczony && shipPowerOn(sc.gracz)) this._odbudujHangary();
    if (!this.lista.length && !this.kolejka.length && !this.wrogNosiciele) return;
    // sufit pilota: granica wysokości okrętów + 600 (AGENT: wspólne strojenie modułu pilota — rdzeń nowej gry podnosi je
    // raz; stara gra i jej testy liczą w osobnym wątku / procesie z dawnymi 600 j.)
    FIGHTER_FLIGHT_TUNE.altCeil = this.granicaZ + MYSLIWCE.sufitNad;
    ustawSwiatMozgu(this.SW);
    this._plaszczyzna();
    this._widoki();
    const SW = this.SW, g = sc.gracz;
    const wg = g ? this.widoki.get(g.id) : null;
    const skok = this._stanSkoku();
    SW.ship = wg && !g.zniszczony && skok !== 2 ? wg : null;
    SW.__aiDecisionTickId = sc._krokSwiata;
    // SKOK / HIPERCRUISE GRACZA (decyzja prowadzącej 2026-12-15): rozkaz podróży / ładowanie — POWRÓT raz (maszyny lecą do
    // wyrzutni, napęd nie czeka); skok (duch) — maszyny, które nie zdążyły, ZNIKAJĄ (zdarzenie — obraz: krótki błysk)
    // i wracają do hangaru BEZ straty; kolejka startów gracza przepada (maszyny wracają do zapasu)
    if (skok === 1 && this._skok === 0 && this.rozkazGracza.order !== 'idle') this.rozkazGracza.order = 'return';
    if (skok === 2 || !shipPowerOn(g)) {
      for (let i = this.kolejka.length - 1; i >= 0; i--) {
        const q = this.kolejka[i];
        if (!q.gracz) continue;
        if (q.eskadra >= 0 && q.eskadra < this.zapas.length) this.zapas[q.eskadra]++;
        this.kolejka.splice(i, 1);
      }
    }
    if (skok === 2) {
      for (let k = this.lista.length - 1; k >= 0; k--) {
        const f = this.lista[k];
        if (!f.playerOwned) continue;
        if (f.eskadra >= 0 && f.eskadra < this.zapas.length) this.zapas[f.eskadra] = Math.min(this.pojemnosc(f.eskadra), this.zapas[f.eskadra] + 1);
        this._zdarzenie(ZD_TYP.ZNIKNIECIE, f); this.licz.znikniecia++; this._zwolnij(k);
      }
      if (this.rozkazGracza.order !== 'idle') this.rozkazGracza.order = 'idle';
    }
    this._skok = skok;
    this._kolejkaStartow();
    if (this.wrogNosiciele) this._nosicieleWroga();
    // mózgi w takcie (faza na maszynę), pilot co krok, całkowanie pozycji
    const tm = performance.now(), takt = this.takt, kS = sc._krokSwiata, dtM = takt * DT;
    let mozgi = 0;
    for (let i = 0; i < this.lista.length; i++) {
      const f = this.lista[i];
      if (f.dead || f.landed || f.hp <= 0) continue;
      if ((kS + f.faza) % takt === 0) { runAdvancedFighterAI(f, dtM); mozgi++; }
    }
    const tp = performance.now();
    for (let i = 0; i < this.lista.length; i++) {
      const f = this.lista[i];
      if (f.dead || f.landed) continue;
      stepFighterFlight(f, DT);
      if (sc.ring !== null) this._odRingu(f, sc.ring);
      f.x += f.vx * DT; f.y += f.vy * DT; f.z += f.vz * DT;
    }
    const tk = performance.now();
    // śmierć, lądowanie, koniec rozkazu POWRÓT
    this._podlaczMale();
    for (let k = this.lista.length - 1; k >= 0; k--) {
      const f = this.lista[k];
      if (f.hp <= 0) {
        this._zdarzenie(ZD_TYP.SMIERC, f); this.licz.smierci++;
        // straty gracza według ostatniego ciosu: obrona punktowa okrętu, broń maszyn wroga, inne (fala bomby, test)
        if (f.playerOwned) { if (f.zrodlo === 1) this.licz.stratyPd++; else if (f.zrodlo === 2) this.licz.stratyMaszyny++; else this.licz.stratyInne++; }
        this._zwolnij(k); continue;
      }
      if (f.landed) {
        this._zdarzenie(ZD_TYP.LADOWANIE, f); this.licz.ladowania++;
        if (f.playerOwned && f.eskadra >= 0 && f.eskadra < this.zapas.length) this.zapas[f.eskadra] = Math.min(this.pojemnosc(f.eskadra), this.zapas[f.eskadra] + 1);
        else if (!f.playerOwned && f.nosicielId >= 0) { const c = this.sc.walka.okretId(f.nosicielId); if (c && c.__hangar) c.__hangar.zapas++; }
        this._zwolnij(k);
      }
    }
    this._maleCele();
    if (this.rozkazGracza.order === 'return') {
      let w = 0;
      for (let i = 0; i < this.kolejka.length; i++) if (this.kolejka[i].gracz) w++;
      for (let i = 0; i < this.lista.length; i++) if (this.lista[i].playerOwned) w++;
      if (!w) this.rozkazGracza.order = 'idle';
    }
    this._siatka();
    const d = performance.now() - t0;
    this.licz.msKrok = d; if (d > this.licz.msMax) this.licz.msMax = d;
    this.licz.msMozg = tp - tm; this.licz.msPilot = tk - tp; this.licz.mozgi = mozgi;
  }

  _kolejkaStartow() {
    const Q = this.kolejka;
    if (!Q.length) return;
    let w = 0;
    for (let i = 0; i < Q.length; i++) {
      const q = Q[i];
      q.delay -= DT;
      if (q.delay > 0) { Q[w++] = q; continue; }
      this._startZWyrzutni(q);
    }
    Q.length = w;
  }

  /** Start jednej maszyny z wyrzutni nosiciela (dawne `spawnFighterFromTube` / `spawnCarrierFighter`). */
  _startZWyrzutni(q) {
    const ok = this.sc.okrety.find((o) => o.id === q.nosiciel);
    const w = ok ? this.widoki.get(ok.id) : null;
    if (!ok || !w || w.wrak) return null;
    if (!shipPowerOn(ok)) {
      if (ok.__hangar) ok.__hangar.zapas++;
      return null;
    }
    const f = this._nowa(q.def, q.strona);
    if (!f) return null;
    const ob = ok.d.obrys, tube = q.tube;
    const halfBeam = Math.max(Math.abs(ob.y0), Math.abs(ob.y1), Math.abs(tube.local.y) * 1.05, 120);
    // punkt wyrzutni w świecie (rama M → świat), katapulta burtą (wektor z `computeLaunchVector` w kursie ramy)
    const r = ok.model.ramaM, b = ok.model.bodies[0], P = this._p;
    ok.model.zRamy(0, 0, tube.z, P);
    const nosiciel = { x: P[0], y: P[1], vx: b.vel.x, vy: b.vel.y, angle: Math.atan2(r.R[3], r.R[0]) };
    const lv = computeLaunchVector(nosiciel, tube, halfBeam);
    f.x = lv.x; f.y = lv.y; f.z = P[2] - this.zRef; f.vx = lv.vx; f.vy = lv.vy; f.vz = b.vel.z; f.angle = lv.angle;
    f.__launchFrom = w; f.__launchT = 0;
    f.__carrierParent = w; f.nosicielId = ok.id; f.mars = okretMarsa(ok.d.klucz);
    f.squad.leader = w; f.squadronIndex = q.eskadra; f.eskadra = q.eskadra; f.formIndex = q.slot;
    const fo = chevronFormationOffset(tube.sideRank || 0, tube.side, q.slot, q.ile, halfBeam);
    // klin liczony względem środka obrysu (punkt odniesienia widoku), nie początku ramy
    f.formationOffset.x = fo.x; f.formationOffset.y = fo.y; f.formationOffset.z = fo.z;
    const landClear = Math.max(FIGHTER_LAUNCH.MIN_CLEARANCE, (halfBeam - Math.abs(tube.local.y)) * 0.75);
    f.__tubeL.x = tube.local.x - w.cxL; f.__tubeL.y = tube.local.y + tube.side * landClear - w.cyL;
    f.__tubeLocal = f.__tubeL;
    this.licz.starty++;
    this._zdarzenie(ZD_TYP.START, f);
    return f;
  }

  /** Wrogie nosiciele (dawne `updateNpcHangars`): okręt piratów z AI wypuszcza partię, gdy wróg jest w zasięgu. */
  _nosicieleWroga() {
    const K = MYSLIWCE.wrog, L = this.sc.okrety;
    for (let i = 0; i < L.length; i++) {
      const ok = L[i];
      if (ok.strona !== 'piraci' || !ok.dzialajacy || !ok.ai || !ok.ai.wl || !shipPowerOn(ok)) continue;
      const maks = K.zatoki * K.naZatoke;
      // HANGAR WROGA jak u gracza (decyzja prowadzącej 2026-12-15): `zapas` w hangarze, straty odbudowane po jednej maszynie
      // na zatokę co `odbudowaS`, wylądowana wraca do zapasu (`laduj`); start bierze z zapasu
      const H = ok.__hangar || (ok.__hangar = { cd: 1 + this.los() * 2, seq: 0, zapas: maks, odb: 0, t: 0 });
      H.cd -= DT; H.t += DT;
      if (H.cd > 0) continue;
      H.cd = 0.5;
      const dt = H.t; H.t = 0;
      let zywe = 0; for (const f of this.lista) if (f.nosicielId === ok.id && !f.dead) zywe++;
      for (const q of this.kolejka) if (q.nosiciel === ok.id) zywe++;
      if (H.zapas + zywe < maks) {
        H.odb += dt;
        while (H.odb >= MYSLIWCE.odbudowaS && H.zapas + zywe < maks) {
          H.odb -= MYSLIWCE.odbudowaS;
          const d = Math.min(K.zatoki, maks - zywe - H.zapas);
          H.zapas += d; this.licz.odbudowaneWroga += d;
        }
      } else H.odb = 0;
      if (zywe >= maks || H.zapas <= 0 || !this._wrogBlisko(ok, K.zasieg)) continue;
      const tubes = this.wyrzutnie(ok, K.zatoki);
      if (!tubes.length) continue;
      const ile = Math.min(K.partia, maks - zywe, H.zapas);
      H.zapas -= ile;
      const perTube = new Array(tubes.length).fill(0);
      for (let k = 0; k < ile; k++) {
        const ti = k % tubes.length, def = getFighterSquadronDef(MYSLIWCE.mixPiratow[H.seq++ % MYSLIWCE.mixPiratow.length]);
        this.kolejka.push({ gracz: false, nosiciel: ok.id, tube: tubes[ti], def, slot: Math.floor(zywe / tubes.length) + perTube[ti], ile: K.naZatoke,
          eskadra: -1, strona: 'piraci', delay: perTube[ti] * FIGHTER_LAUNCH.INTERVAL + ti * 0.08 });
        perTube[ti]++;
      }
      H.cd = K.przerwa + this.los() * K.przerwaRozrzut;
    }
  }

  _wrogBlisko(ok, r) {
    const p = ok.model.bodies[0].pos, L = this.sc.okrety;
    for (let i = 0; i < L.length; i++) {
      const o = L[i];
      if (o === ok || !wrogie(ok.strona, o.strona)) continue;
      if (o === this.sc.gracz ? (o.zniszczony || this._duchGracza()) : !o.dzialajacy) continue;
      const q = o.model.bodies[0].pos, dx = q.x - p.x, dy = q.y - p.y, dz = q.z - p.z;
      if (dx * dx + dy * dy + dz * dz <= r * r) return true;
    }
    return false;
  }

  _zdarzenie(typ, f) {
    if (this.nZd >= this.zd.length / ZD_MYS) return;
    const Z = this.zd, o = this.nZd++ * ZD_MYS;
    Z[o] = typ; Z[o + 1] = f.x; Z[o + 2] = f.y; Z[o + 3] = f.z + this.zRef; Z[o + 4] = f.vx; Z[o + 5] = f.vy; Z[o + 6] = f.vz;
    Z[o + 7] = RODZAJ_MASZYNY[f.fighterDoctrine] ?? 0; Z[o + 8] = indeksStrony(f.strona);
  }

  // --------------------------------------------------------------------------------------------- kontrakt małych celów

  /** Rejestr małych celów sceny (nowy po resecie): obsługi trafienia i śmierci MYŚLIWCA, stare sloty zapomniane. */
  _podlaczMale() {
    const R = this.sc.walka ? this.sc.walka.male : null;
    if (R === this._male) return;
    this._male = R;
    for (let i = 0; i < this.pula.length; i++) this.pula[i].maly = -1;
    if (!R) return;
    R.obsluga(RODZAJ_MALEGO.MYSLIWIEC, this._naSmierc);
    R.obslugaTrafienia(RODZAJ_MALEGO.MYSLIWIEC, this._naTrafienie);
  }

  /**
   * Maszyny w rejestrze małych celów (po ruchu kroku): nowa — `dodaj` (strona, promień, hp, nosiciel, cel), żywa — `przesun`
   * (pozycja z końca ruchu, świat), `ustawHp` (JEDNA prawda punktów życia: `f.hp`; rejestr ma lustro — trafienia innych broni
   * `przyjmijObrazenia` / `wybuch` idą w `f.hp`, trafienia PD rejestr odejmuje u siebie i podaje obsłudze trafienia)
   * i cel (`cel` — id atakowanego okrętu: jego obrona punktowa bierze maszynę pierwszą).
   */
  _maleCele() {
    const R = this._male;
    if (!R) return;
    const zR = this.zRef;
    for (let i = 0; i < this.lista.length; i++) {
      const f = this.lista[i];
      if (f.dead || f.landed || f.hp <= 0) continue;
      const t = f.target, cel = t && t.__widok ? t.id : -1;
      if (f.maly < 0) {
        const s = R.dodaj(RODZAJ_MALEGO.MYSLIWIEC, f.slot, f.iff, f.radius || 12, f.hp, f.x, f.y, f.z + zR, f.vx, f.vy, f.vz, f.nosicielId, cel);
        if (s < 0) continue;
        f.maly = s; f.malyGen = R.gen[s];
        R.ustawHp(s, f.malyGen, f.hp, f.maxHp);
        continue;
      }
      R.przesun(f.maly, f.malyGen, f.x, f.y, f.z + zR, f.vx, f.vy, f.vz);
      R.ustawHp(f.maly, f.malyGen, f.hp);
      R.cel[f.maly] = cel;
    }
  }

  /** Obsługa trafienia PD (rejestr odjął już swoje `hp`): ta sama strata w `f.hp`. */
  _trafionaPd(s, wl, obrazenia, sprawca) {
    const f = this.pula[wl];
    if (!f || f.dead || f.maly !== s) return;
    f.hp -= obrazenia; f.zrodlo = 1;
    this.licz.trafieniaPd++;
    // narzędzia: trafienie PD od okrętu niewrogiego maszynie, który NIE jest jej celem (ma być 0 — filtr stron
    // `trafienieMalych`); okręt neutralny / sojuszniczy atakowany przez maszynę (wskazany gracza) broni się — to nie błąd
    const o = this.sc.walka.okretId(sprawca);
    if (o && !wrogie(o.strona || 'neutralny', f.strona)) { if (this._male && this._male.cel[s] === sprawca) this.licz.pdObrona++; else this.licz.pdWlasne++; }
  }

  /** Obsługa śmierci od PD: slot rejestru już wolny — zapomniany; maszyna ginie w kroku maszyn (zdarzenie, strata eskadry). */
  _zestrzelonaPd(s, wl) {
    const f = this.pula[wl];
    if (!f || f.maly !== s) return;
    f.maly = -1;
    if (f.hp > 0) f.hp = 0;
    this.licz.zestrzelonePd++;
  }

  /** Stan maszyny jako małego celu (obrona punktowa): out { x, y, z, vx, vy, vz, r, strona, hp, zyje } (świat). */
  stanMalegoCelu(slot, out) {
    const f = this.pula[slot];
    out.zyje = !!f && !f.dead && !f.landed;
    if (!out.zyje) return out;
    out.x = f.x; out.y = f.y; out.z = f.z + this.zRef; out.vx = f.vx; out.vy = f.vy; out.vz = f.vz;
    out.r = f.radius || 12; out.strona = f.strona; out.hp = f.hp;
    return out;
  }

  // --------------------------------------------------------------------------------------------- odczyt

  /** Liczniki eskadr gracza: w locie, w kolejce startu, w hangarze (pełny skład − w locie). */
  stanGracza() {
    let wLocie = 0, wrogie_ = 0;
    for (const f of this.lista) { if (f.playerOwned) wLocie++; else if (f.isPirate) wrogie_++; }
    let wKolejce = 0; for (const q of this.kolejka) if (q.gracz) wKolejce++;
    let pelny = 0, wHangarze = 0; for (let i = 0; i < this.zapas.length; i++) { pelny += this.pojemnosc(i); wHangarze += this.zapas[i]; }
    return { wLocie, wKolejce, pelny, wHangarze, wrogie: wrogie_, rozkaz: this.rozkazGracza.order };
  }
}

// ------------------------------------------------------------------------------------------------- migawka

/** Pakiet kroku (worker → strona): maszyny (rekordy `POLA_MASZYNY`), zdarzenia kroku, stan eskadr gracza, wynik Z. */
export function zbierzMysliwce(sc) {
  const M = sc.mysliwce;
  if (!M) return null;
  const n = M.lista.length, dane = n ? new Float64Array(n * POLA_MASZYNY) : null, zR = M.zRef;
  for (let k = 0; k < n; k++) {
    const f = M.lista[k], o = k * POLA_MASZYNY;
    const vh = Math.sqrt(f.vx * f.vx + f.vy * f.vy);
    dane[o] = f.id; dane[o + 1] = f.x; dane[o + 2] = f.y; dane[o + 3] = f.z + zR; dane[o + 4] = f.vx; dane[o + 5] = f.vy; dane[o + 6] = f.vz;
    const spec = fighterFlightSpec(f), sp = Math.sqrt(vh * vh + f.vz * f.vz);
    let bank = (Number(f.__flOmega) || 0) * vh / Math.max(1, spec.latAccel); bank = bank > 1 ? 1 : bank < -1 ? -1 : bank;
    dane[o + 7] = f.angle; dane[o + 8] = bank * PRZECHYL_MAKS; dane[o + 9] = RODZAJ_MASZYNY[f.fighterDoctrine] ?? 0;
    dane[o + 10] = indeksStrony(f.strona); dane[o + 11] = f.maxHp > 0 ? Math.max(0, f.hp / f.maxHp) : 0; dane[o + 12] = STAN_MASZYNY[f.state] ?? 0;
    dane[o + 13] = (f.playerOwned ? FLAGA.GRACZ : 0) | (f.__launchFrom ? FLAGA.START : 0) | (f.state === 'rtb' ? FLAGA.POWROT : 0) | (f.isPirate ? FLAGA.PIRAT : 0) | (f.mars ? FLAGA.MARS : 0);
    dane[o + 14] = f.nosicielId; dane[o + 15] = Math.atan2(f.vz, Math.max(vh, 1));
    dane[o + 16] = Math.min(1, 0.25 + 0.75 * sp / Math.max(1, spec.maxSpeed));
  }
  const s = M.stanGracza();
  return {
    n, dane, zRef: zR,
    nZd: M.nZd, zd: M.nZd ? M.zd.slice(0, M.nZd * ZD_MYS) : null,
    // stan eskadr gracza: w locie, w kolejce, pełny skład, rozkaz, wrogie, w hangarach, numer i kod wyniku Z
    gracz: Float64Array.of(s.wLocie, s.wKolejce, s.pelny, ROZKAZ[s.rozkaz] ?? 0, s.wrogie, s.wHangarze, M.wynikNr, M.wynikKod),
    wl: M.wl, sklad: M.sklad, wrogNosiciele: M.wrogNosiciele,
    // liczniki (narzędzia, hak) — co 30 kroków; lustro trzyma ostatnie
    licz: (sc._krokSwiata | 0) % 30 === 0 || M.nZd ? { ...M.licz } : null
  };
}

/**
 * Bufory pakietu maszyn kroku do `transfer` (bez kopii przy `postMessage`): rekordy maszyn, zdarzenia, stan eskadr. Pakiet
 * kroku musi być nowy na każdy krok (paczka niesie kilka kroków naraz), więc tablice powstają co krok — przekazanie zamiast
 * kopii zdejmuje drugą alokację po stronie odbiorcy.
 */
export function buforyMysliwcow(k, out) {
  if (!k) return out;
  if (k.dane) out.push(k.dane.buffer);
  if (k.zd) out.push(k.zd.buffer);
  if (k.gracz) out.push(k.gracz.buffer);
  return out;
}

/** Lustro strony: ostatni pakiet maszyn (`sc.mysliwce.lustro`) + poprzedni (interpolacja obrazu). */
export function zastosujMysliwce(sc, k) {
  const M = sc.mysliwce;
  if (!M) return;
  M.poprz = M.lustro;
  if (k && !k.licz && M.poprz) k.licz = M.poprz.licz;
  M.lustro = k || null;
}

export { FLAGA as FLAGI_MASZYNY };
