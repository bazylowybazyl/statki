// HUTA — BATERIA TRZECH PIECÓW: CAŁOŚĆ MODELU (czysty JS, bez three i DOM; testy: tests/hutaBateriaModel.test.mjs).
//
// Etap 2+3 budowy baterii (`.tmp/huta/bateria/RAMY.md`, `STAN.md`; projekt `.tmp/huta/kompleks/bateria/PROJEKT-bateria.md`
// § 1, 4, 5, 6). Trzy kotły (`KOTLY`: K-N glin, K-S stal, K-P miedź) pracują na zmianę i leją PO KOLEI (`KOLEJNOSC`: stal
// → miedź → glin → …) do JEDNEJ linii przez rury gałęzi, zawory gałęzi i kolektor (`createFormingLine({ branches })`);
// trzy stanowiska rudy karmią kotły przez trzy przesypy; trzy kominy biorą gaz, wspólny separator i trzy zbiorniki oparu;
// JEDNA KSIĘGA MASY (`ksiega.js` `batteryAudit`) — bilans 0 po każdym kroku. Obrazu tu nie ma: stan dla obrazu — `image()`
// (gdzie co czytać); strona z workerami rudy podłącza baterię przez `createBatteryOreController` (tryb 'external').
//
// KROK 1/60 s = CZTERY CZĘŚCI (`stepPart(k)`; `step()` = części 0…3 po kolei): k = 0, 1, 2 — kocioł k (przesyp → komora →
// zawór dyszy, dok żużla → gaz do komina → sterownik wsadu, zator), k = 3 — linia z gałęziami, dzieleniem i magazynem,
// wspólne zbiorniki separatora, STEROWNIK BATERII (zrzuty, zamówienia „na czas”, programy wyrobów), arbiter pasa dokowego.
// Wszystko, co przechodzi między częściami, idzie przez BUFORY PARZYSTOŚCI KROKU: linia w kroku n bierze wyjście kotłów
// z kroku n − 1 (opóźnienie wejścia linii o jeden krok — jak styk z rudą), kotły w kroku n wykonują rozkazy sterownika
// z kroku n − 1. Dlatego wynik nie zależy od kolejności części w kroku (strona może je wołać w kolejnych klatkach w dowolnym
// porządku; test „stepPart = step”). Stanowiska rudy idą L kroków przed stroną (jak w kompleksie): rozkazy z kroku n
// (zamówienie, zator, tryb szybki, zgoda na pas) wchodzą na stanowisko przed jego krokiem n + L + 1.
//
// STEROWNIK BATERII:
//   ZRZUT następnego kotła (`tap()`) — gdy w błonie z rurą i strugą zostaje vmin + Q · D (D — zmierzony czas od zgody do
//     pierwszego metalu na wardze TEGO kotła, `GALEZIE[i].zgodaWarga` nadpisywany pomiarem z każdego zrzutu), żaden inny
//     zrzut nie trwa, a gałęzie pozostałych kotłów są puste;
//   ZAMÓWIENIE WSADU „NA CZAS” — kocioł gotowy `margin` s przed przewidzianym zrzutem: zamówienie kupy, gdy teraz ≥
//     t_zrzutu − margin − P (P — zamówienie → gotowość: taśma swojego stanowiska `JAZDA_ZIARNA` + proces, nadpisywane
//     pomiarem z obiegu); t_zrzutu z bieżącej błony i partii przed nim (partia = 240 t / przepływ linii przy jej metalu);
//   PROGRAMY WYROBÓW (D-13, `createDivider({ metale })`): stal — na zmianę kasety i kręgi co partię, miedź — kręgi, glin —
//     kasety; zmiana metalu przez błonę (złom mieszany do przetopu).
// ROZBIEG (pod kurtyną): stanowiska w trybie szybkim, kocioł stali zamawia wsad od razu, linia rusza gorąca (zapas 250 t
// stali) przy początku jego TOPIENIA, reszta kotłów zamawia „na czas”; koniec rozbiegu przy pierwszym metalu z pierwszego
// zrzutu na wardze — wtedy każdy kocioł jest w innym stanie (stal leje, miedź w procesie, glin pusty), linia ma pasmo,
// kopce są usypane, w składach stoi zapas.
// (etap 7b) MAGAZYN TRZECH METALI w układzie baterii (`MAGAZYN_BATERII`: tor kasety po węzłach do składu K, strefy metali
// w składach K i R, zamówienia na towar) z KOSZEM ZŁOMU (`KOSZ_ZLOMU`) — wyrób nie znika na końcu toru WYJAZD: stoi w strefie
// swojego metalu, stygnie i jest wydawany; złom z przetopu ląduje w koszu. Konta kosza i metali w `batteryAudit`.
import { LICZNIK, PHASE, PHASE_NAMES, STAN, UNITS_PER_TON, createMeltChamber } from '../wytop/komora.js';
import { GAZ_SLOTS, GAZ_STRIDE } from '../wytop/gaz.js';
import { KOMORA } from '../wytop/geometria.js';
import { GAL, GAL_N, LIN_LICZNIK, LIN_STAN, LIN_WEJ, LIN_WEJ_N, PASMO, TRYB, createFormingLine } from '../formowanie/linia.js';
import { createRollingMill } from '../formowanie/walcownia.js';
import { createNozzleValve, createSlagDock } from '../formowanie/stanZlozenia.js';
import { MZ, PROGRAM, createDivider } from '../dzielenie/model.js';
import { traitFromHash, tonsToGrains } from '../ruda/rudy.js';
import { LANE, RES_W, SHIP_POSE, SHIP_TUNE, TUNE as RUDA_TUNE, buildShipManeuver, createOreStation, laneReservation } from '../ruda/stanowisko.js';
import { RUN_CMD, RUN_CN, stationOptionsFrom } from '../ruda/ruda.worker.js';
import { KOMPLEKS } from './uklad.js';
import { DROGI_GAZU, GALEZIE, JAZDA_ZIARNA, KOLEJNOSC, KOSZ_ZLOMU, KOTLY, MAGAZYN_BATERII, STANOWISKA, shipPathB, stationInitB } from './ukladBaterii.js';
import { PRZ, createTransfer } from './przesyp.js';
import { PLAN, createChargeController } from './sterownik.js';
import { AUD_R, auditObject, batteryAuditInto, createBatteryAuditWork } from './ksiega.js';
import { KOM, createSeparatorTanks, createStack } from './komin.js';
import { MG, MG_CAP, MG_N, createWarehouse } from './magazyn.js';

const DT = KOMPLEKS.DT;
const UT = UNITS_PER_TON;
const NK = 3;

/**
 * NASTAWY BATERII:
 *   margin     kocioł gotowy tyle sekund przed swoim zrzutem (projekt § 4: ok. 30 s; trzymanie ≤ ok. 45 s)
 *   vmin       błona (+ rura + struga) przy wejściu metalu następnego kotła [t] (projekt § 4: ok. 8 t)
 *   procBase   zamówienie → gotowość BEZ jazdy taśmy [s] (pierwsza ocena; potem pomiar z obiegu kotła)
 *   batch      metal z jednego wsadu [t] (360 t rudy × 8/12 — stal, miedź i glin)
 *   prefill    zapas startowy linii [t] (rozbieg, jak kompleks)
 *   startLine  faza pierwszego kotła, przy której rusza linia (rozbieg)
 */
export const NASTAWY_B = Object.freeze({ margin: 30, vmin: 8, procBase: 83, batch: 240, prefill: 250, startLine: PHASE.MELT });
/** Górne granice przepływu linii na metal (× Q_nom): stal 1,4, miedź 1,3, glin 1,5 (`PASMO.regHi*`, etap 1). */
const HI_S = PASMO.regHi; const HI_C = PASMO.regHiCu; const HI_A = PASMO.regHiAl;
const HI_M = Float64Array.of(HI_S, HI_C, HI_A);
/** Przepływ nominalny [t/s] — stała modułu (odczyt pola zamrożonej tabeli w gorącej funkcji V8 pakuje liczbę na stercie). */
const QNOM = PASMO.qNom;
/** Reszta wsadu najwyżej tyle zapasu dostępnego stanowiska (przewidywanie odbioru do sucha 2–10 % poniżej rzeczywistego). */
const RESZTA_ZAPAS = 0.97;
/** Metal z tony rudy (podział ziarna stali, miedzi i glinu: 8 jednostek metalu z 12). */
const METAL_Z_RUDY = 8 / 12;

/** Rozkazy z części 3 do części kotła (bufor parzystości): zgoda na zrzut, żądanie zamówienia kupy. */
const CB = Object.freeze({ tap: 0, order: 1, n: 2 });
/** Migawka kotła dla części 3 (bufor parzystości). */
const CS = Object.freeze({ phase: 0, waiting: 1, impactT: 2, metal: 3, busy: 4, orderT: 5, temp: 6, cycle: 7, charge: 8, rest: 9, n: 10 });
/** Stan kotła w sterowniku baterii (część 3; Float64 na kocioł). */
const KB = Object.freeze({
  tapT: 0,        // chwila ostatniej zgody na zrzut [s] (−1)
  readyT: 1,      // chwila gotowości w tym obiegu (pierwszy krok z `waiting` = 1) [s] (−1)
  D: 2,           // zgoda → metal na wardze [s] (z tabeli, potem pomiar)
  P: 3,           // zamówienie → gotowość [s] (ocena, potem pomiar)
  reqT: 4,        // chwila wysłania żądania zamówienia [s] (−1 — brak)
  lip: 5,         // czeka na pierwszy metal na wardze po zgodzie (1)
  lipT0: 6,       // czas linii w chwili zgody
  seenDrop: 7,    // obieg w zrzucie (widziano fazę ZRZUT)
  holdMax: 8,
  pours: 9,
  lastDel: 10,    // `delivered` komory przy poprzednim kroku (część kotła)
  jam: 11,        // ostatni wysłany zator (część kotła)
  fedLine: 12,    // metal podany linii [jedn.] (część 3)
  restPend: 13,   // (K1, D-16, opcja `restWait`) reszta wsadu odłożona do czasu zapasu dostępnego [t] (0 — brak)
  restT0: 14,     //   chwila odłożenia [s]
  n: 16
});
/** Rejestry całości. */
const RG = Object.freeze({ n: 0, parts: 1, runUp: 2, next: 3, pour: 4, lastTap: 5, starve: 6, modeBad: 7, steelBatches: 8, lineOn: 9, firstLip: 10, size: 16 });

/** (K1, W11) Pojemność list statystyk baterii (zrzut co ok. 90 s — 256 wpisów to ok. 6 h). */
export const STAT_CAP = 256;
/** Lista statystyk: zwykła tablica (odczyt jak dotąd) z licznikiem `total` wszystkich wpisów. */
export function statList() { const a = []; a.total = 0; return a; }
/** Rekord do wypełnienia: nowy, dopóki lista nie jest pełna, potem najstarszy (przesunięty na koniec) — bez wzrostu. */
export function capRec(a) {
  a.total++;
  if (a.length < STAT_CAP) { const o = {}; a.push(o); return o; }
  const o = a[0];
  a.copyWithin(0, 1);
  a[a.length - 1] = o;
  return o;
}
/** Liczba na koniec listy (pełna — najstarsza wypada). */
export function capNum(a, v) {
  a.total++;
  if (a.length < STAT_CAP) { a.push(v); return; }
  a.copyWithin(0, 1);
  a[a.length - 1] = v;
}

// ======================================================================================================================
// ŹRÓDŁA RUDY NA WĄTKU (Node, testy): ten sam tryb kroków na zamówienie co gospodarz workera (`ruda.worker.js` `run`)
/**
 * STANOWISKO RUDY na wątku: `run(to, cmds, nc, out)` — kroki do `to` z rozkazami (`RUN_CMD`) przed krokiem o swoim numerze,
 * przyjścia z końca taśmy (`counts`, cechy w `traits`) i liczniki `RUN_CN` w `out.cn` — jak `createRudaHost` w trybie `run`
 * (test: te same przyjścia i liczniki). Daje też pozę statku (`shipPose`).
 */
function createOreDriver(so) {
  const st = createOreStation(stationOptionsFrom(so));
  let stepNo = 0;
  const taken0 = st.counters().taken;
  const traits = new Uint8Array(1 << 16);
  const counts = new Int32Array(64);
  const scratch = new Float32Array(256 * 5);
  const SHIP_CODE = { away: 0, approach: 1, dock: 2, depart: 3 };
  function counters(o) {
    const c = st.counters();
    o[RUN_CN.loaded] = c.loaded; o[RUN_CN.hold] = c.hold; o[RUN_CN.suction] = c.suction; o[RUN_CN.pipe] = c.pipe;
    o[RUN_CN.air] = c.air; o[RUN_CN.bunker] = c.bunker; o[RUN_CN.belt] = c.belt; o[RUN_CN.furnace] = c.furnace;
    o[RUN_CN.taken] = c.taken; o[RUN_CN.live] = c.live; o[RUN_CN.want] = st.want; o[RUN_CN.jam] = st.hold ? 1 : 0;
    o[RUN_CN.dry] = st.gatesDry; o[RUN_CN.ship] = SHIP_CODE[st.shipState]; o[RUN_CN.time] = st.time; o[RUN_CN.fast] = st.fast ? 1 : 0;
    o[RUN_CN.bal] = st.balance(); o[RUN_CN.trips] = st.state().ship.trips; o[RUN_CN.taken0] = taken0;
    o[RUN_CN.lane] = st.wantsLane; o[RUN_CN.laneActive] = st.laneActive; o[RUN_CN.leg] = st.state().ship.leg; o[RUN_CN.laneWaitMax] = st.laneWait.max;
  }
  return {
    station: st, traits, counts,
    get step() { return stepNo; },
    /** Kroki do `to`; zwraca liczbę kroków (przyjścia w `counts[0…]`, cechy w `traits[0…]`). */
    run(to, cmds, nc, cn) {
      let arrN = 0;
      let k = 0;
      while (stepNo < to) {
        const s = stepNo + 1;
        for (let i = 0; i < nc; i++) {
          if (cmds[i * 3] !== s) continue;
          const kind = cmds[i * 3 + 1];
          const v = cmds[i * 3 + 2];
          if (kind === RUN_CMD.ORDER) st.order(v);
          else if (kind === RUN_CMD.HOLD) st.setHold(v > 0);
          else if (kind === RUN_CMD.FAST) st.setFast(v > 0);
          else if (kind === RUN_CMD.LANE) st.grantLane();
        }
        st.step(1 / 60);
        const got = st.drainOutlet(traits, traits.length - arrN, arrN);
        arrN += got;
        counts[k++] = got;
        stepNo = s;
        st.drainEvents(scratch);
      }
      counters(cn);
      return k;
    },
    shipPose(out) { return st.shipPose(out); },
    hash() { return st.hash(); }
  };
}

/**
 * PROSTE ŹRÓDŁO ZIARNA (szybkie testy rytmu, bez prawdziwego stanowiska): zamówienie → zasuwy 9 t/s → taśma o czasie
 * jazdy stanowiska (`JAZDA_ZIARNA`) → koniec taśmy; zator zatrzymuje zasuwy i taśmę. Ten sam styk (`run`, `RUN_CN`).
 * Ziarna „materializują się” przy zamówieniu (konto zasieku) — księga jak przy stanowisku.
 */
function createSimpleOre(idx) {
  const NB = Math.max(2, Math.round(JAZDA_ZIARNA[idx] / DT));
  const bin = new Int32Array(NB);
  const traits = new Uint8Array(1 << 12);
  const counts = new Int32Array(64);
  // [0] zamówione niewypuszczone, [1] weszło (narastająco), [2] na taśmie, [3] wydane, [4] ułamek zasuw, [5] zator,
  // [6] głowa pierścienia, [7] numer ziarna
  const R = new Float64Array(8);
  const GATE = 9 * 128 * DT;
  let stepNo = 0;
  return {
    station: null, traits, counts,
    get step() { return stepNo; },
    run(to, cmds, nc, cn) {
      let arrN = 0;
      let k = 0;
      while (stepNo < to) {
        const s = stepNo + 1;
        for (let i = 0; i < nc; i++) {
          if (cmds[i * 3] !== s) continue;
          const kind = cmds[i * 3 + 1];
          if (kind === RUN_CMD.ORDER) { const g = tonsToGrains(cmds[i * 3 + 2]); R[0] += g; R[1] += g; } else if (kind === RUN_CMD.HOLD) R[5] = cmds[i * 3 + 2] > 0 ? 1 : 0;
        }
        let got = 0;
        if (R[5] === 0) {
          const h = R[6] | 0;
          got = bin[h];
          for (let q = 0; q < got && arrN < traits.length; q++) {
            let x = Math.imul((R[7] + 1) ^ (idx * 0x9E3779B9), 0x85EBCA6B);
            x ^= x >>> 13; x = Math.imul(x, 0xC2B2AE35); x ^= x >>> 16;
            traits[arrN++] = traitFromHash(x >>> 0, 0);
            R[7]++;
          }
          R[2] -= got; R[3] += got;
          let rel = 0;
          if (R[0] > 0) { R[4] += GATE; rel = Math.floor(R[4]); if (rel > R[0]) rel = R[0]; R[4] -= rel; } else R[4] = 0;
          R[0] -= rel;
          bin[h] = rel;
          R[2] += rel;
          R[6] = (h + 1) % NB;
        }
        counts[k++] = got;
        stepNo = s;
      }
      cn.fill(0);
      cn[RUN_CN.loaded] = R[1]; cn[RUN_CN.bunker] = R[0]; cn[RUN_CN.belt] = R[2]; cn[RUN_CN.taken] = R[3];
      cn[RUN_CN.want] = R[0]; cn[RUN_CN.jam] = R[5]; cn[RUN_CN.live] = 1e9; cn[RUN_CN.time] = stepNo * DT;
      return k;
    },
    shipPose(out) { out.fill(0); return out; },
    hash() { let h = 2166136261; for (let k = 0; k < R.length; k++) h = Math.imul(h ^ (Math.round(R[k]) >>> 0), 16777619); for (let k = 0; k < NB; k++) h = Math.imul(h ^ bin[k], 16777619); return h >>> 0; }
  };
}

// ======================================================================================================================
/**
 * @param {object} [o]
 * @param {number|string} [o.q]   przepływ linii po rozbiegu: liczba × Q_nom (z granicą metalu: stal 1,4, miedź 1,3, glin 1,5)
 *                                albo 'reg' — regulator linii (`reg.vref` 125, jak kompleks)
 * @param {string} [o.ore]        'host' — trzy prawdziwe stanowiska rudy na wątku (Node; tryb kroków jak worker), 'simple' —
 *                                proste źródło ziarna z tym samym opóźnieniem taśmy (szybkie testy rytmu), 'external' — strona
 *                                (workery) podaje `arrived(i, m)` i wysyła rozkazy `cmds(i)` / `nCmds(i)` na krok `cmdsTo`
 * @param {boolean} [o.full]      stanowiska w trybie pełnym (ciała) od końca rozbiegu; false — szybkim (ta sama księga i rytm)
 * @param {number} [o.seed]       ziarno komór (kocioł i: seed + 13 · i)
 * @param {number} [o.margin]     zapas gotowości kotła przed jego zrzutem [s]
 * @param {number} [o.vmin]       błona przy wejściu nowego metalu [t]
 * @param {boolean} [o.events]    zapis zdarzeń (zrzuty, gotowość, zamówienia, zmiany metalu) w `events`
 * @param {boolean} [o.dolot]     (K1) statki rudy wlatują spoza kadru i wylatują poza kadr (`shipPathB(i, { dolot })`, `DOLOT_X`);
 *                                false — manewr od granicy dzielnicy (porównania); strona stanowisk musi mieć tę samą drogę
 */
export function createBattery({ q = 1, ore = 'host', full = false, seed = 7, L = KOMPLEKS.L, margin = NASTAWY_B.margin, vmin = NASTAWY_B.vmin, events = true, stationOverrides = null, dolot = true, restWait = 0 } = {}) {
  const chambers = KOTLY.map((K, i) => createMeltChamber({ seed: seed + 13 * i, metal: K.metalIdx, feeder: false, auto: false }));
  const transfers = KOTLY.map(() => createTransfer());
  const sters = KOTLY.map(() => createChargeController({ external: true }));
  const valves = KOTLY.map(() => createNozzleValve());
  const slagDocks = KOTLY.map(() => createSlagDock());
  const gasBufs = KOTLY.map(() => new Float32Array(GAZ_SLOTS * GAZ_STRIDE));
  const stacks = KOTLY.map((K, i) => createStack({ chamber: chambers[i], gasBuf: gasBufs[i], separator: true, tanks: 'shared', preLen: DROGI_GAZU[i].zbiorcza, ductLen: DROGI_GAZU[i].kanal }));
  const sepTanks = createSeparatorTanks();
  const cn = KOTLY.map(() => new Float64Array(RUN_CN.size));
  // rozkazy dla stanowisk (krok, rodzaj, wartość) na krok strony; `cmdsTo` — do którego kroku stanowisko ma iść
  const CMD = KOTLY.map(() => new Float64Array(3 * 32));
  const NC = new Int32Array(NK);
  // bufory parzystości kroku (część kotła ↔ część 3)
  const LIN2 = new Float64Array(2 * NK * LIN_WEJ_N);
  const LINV = [LIN2.subarray(0, NK * LIN_WEJ_N), LIN2.subarray(NK * LIN_WEJ_N)];
  const CHS2 = new Float64Array(2 * NK * CS.n);
  const OPAR2 = new Float64Array(2 * NK);
  const CMD2 = new Float64Array(2 * NK * CB.n);
  const KBR = new Float64Array(NK * KB.n);
  const R = new Float64Array(RG.size);
  // rejestry robocze części 3 (liczby zmiennoprzecinkowe nie idą argumentami gorących wywołań — V8 pakuje je na stercie):
  // [0] masa błony z rurą i strugą V [t], [1] przepływ do partii [t/s], [2] suma czasów partii [s]
  const SC = new Float64Array(4);
  // (etap 6, obraz) iskry szczeliny noża z ostatniego kroku dzielenia (`divider.takeSparks()`) — tylko dla obrazu, poza
  // haszem i księgą (jak `K.sparks` kompleksu jednego kotła)
  const SPK = new Int32Array(1);
  R[RG.runUp] = 1; R[RG.pour] = -1; R[RG.lastTap] = -1; R[RG.firstLip] = -1;
  for (let i = 0; i < NK; i++) {
    const o = i * KB.n;
    KBR[o + KB.tapT] = -1; KBR[o + KB.readyT] = -1; KBR[o + KB.reqT] = -1;
    KBR[o + KB.D] = GALEZIE[i].zgodaWarga;
    KBR[o + KB.P] = NASTAWY_B.procBase + JAZDA_ZIARNA[i];
  }
  const POS = new Int8Array(NK);             // pozycja kotła w kolejności
  for (let k = 0; k < NK; k++) POS[KOLEJNOSC[k]] = k;
  const qNum = typeof q === 'number' ? q : 0;
  const lineReg = qNum > 0 ? null : { vref: 125 };
  let mill = null;
  let divider = null;
  let line = null;
  let yard = null;
  // magazyn — metal wyrobu (`MG_CAP` miejsc puli magazynu): indeks metalu głównego, udział; −1 — wolne. (etap 7b) Magazyn
  // trzech metali zna metal wyrobu sam (`MG.metal`, `MG.udzial`) — tablice to kopia z widoku po kroku (dawne API obrazu).
  const WM = new Int8Array(MG_CAP).fill(-1);
  const WU = new Float64Array(MG_CAP);
  // ŹRÓDŁA RUDY
  const drivers = ore === 'external' ? null : KOTLY.map((K, i) => (ore === 'simple' ? createSimpleOre(i) : createOreDriver(stationInitB(i, { fast: true, shipPath: shipPathB(i, { dolot }), ...(stationOverrides || {}) }))));
  // ARBITER PASA DOKOWEGO (stanowiska z pasem — 'host' / 'external'): plany rezerwacji z geometrii (bez stanu symulacji)
  const lanes = ore === 'simple' ? null : KOTLY.map((K, i) => {
    const st = STANOWISKA[i];
    const path = shipPathB(i, { dolot });
    const mk = (kind) => laneReservation(buildShipManeuver(kind, st.geo, path, SHIP_TUNE, kind === LANE.in ? RUDA_TUNE.shipLoad : 0), st.geo, path, SHIP_TUNE);
    return [null, mk(LANE.in), mk(LANE.out)];
  });
  const LQ = new Float64Array(8 * 3);         // kolejka zgłoszeń: [stanowisko, rodzaj, chwila]
  const LQN = new Int32Array(1);
  const LG = new Float64Array(8 * 3);         // przyznane: [stanowisko, rodzaj, początek manewru (czas stanowiska)]
  const LGN = new Int32Array(1);
  const LP = new Int8Array(NK);               // zgoda wysłana, manewr jeszcze nie ruszył
  const LANE_STATS = { grants: 0, waitMax: 0, waitSum: 0 };
  const log = [];
  // (K1, W11) STATYSTYKI O STAŁYM ROZMIARZE: listy zdarzeń to pierścienie `STAT_CAP` ostatnich wpisów (`capRec` / `capNum` —
  // po zapełnieniu najstarszy rekord jest użyty ponownie, bez alokacji), `lista.total` — wszystkie wpisy od startu
  const stats = {
    pours: statList(), ready: statList(), orders: statList(), lips: statList(), holds: [statList(), statList(), statList()],
    proc: [statList(), statList(), statList()], metalChange: statList(),
    starveT: 0, modeBadT: 0, vMin: Infinity, vMax: 0, lane: LANE_STATS, orderStock: statList(), dryOrders: 0, short: statList(), restStock: statList()
  };
  const ev = (o) => { if (events) log.push(o); };

  function cmd(i, s, kind, v) {
    const k = NC[i];
    const C = CMD[i];
    C[k * 3] = s; C[k * 3 + 1] = kind; C[k * 3 + 2] = v;
    NC[i] = k + 1;
  }

  /** Linia, walcownia, dzielenie (D-13: zmiana metalu), magazyn — start gorący (rozbieg). */
  function startLine() {
    if (line) return;
    const f0 = KOLEJNOSC[0];
    mill = createRollingMill();
    divider = createDivider({ seed: 17, odbior: 'auto', chwyt: true, chwytKregu: true, metale: true });
    // programy wyrobów (projekt § 4): miedź — kręgi, glin — kasety, stal — na zmianę (zapas startowy linii — kasety)
    divider.setMetalProgram(0, PROGRAM.ARKUSZE);
    divider.setMetalProgram(1, PROGRAM.KREGI);
    divider.setMetalProgram(2, PROGRAM.ARKUSZE);
    // (etap 7b) MAGAZYN TRZECH METALI w układzie baterii (raport 7a, przepis podłączenia): tor kasety po węzłach do składu K,
    // strefy metali w składach K i R, zamówienia na towar, KOSZ ZŁOMU przy wylocie tunelu przetopu (bierze konto PRZETOP
    // dzielenia od swojego pierwszego kroku — przetop sprzed magazynu zostaje w dzieleniu, `view.ko[KO.base]`)
    yard = createWarehouse({ layout: MAGAZYN_BATERII, metale: true, kosz: KOSZ_ZLOMU, zapas: true, zamowienia: true });
    line = createFormingLine({ seed: 11, metal: KOTLY[f0].metalIdx, cold: false, kin: mill, divider, reg: lineReg, descale: true, branches: GALEZIE, prefillTons: NASTAWY_B.prefill });
    warehouseMetal();
    R[RG.lineOn] = 1;
    ev({ t: R[RG.n] * DT, e: 'linia' });
  }

  // ---------------------------------------------------------------------------------------------------- część kotła
  /** (etap 8) Pierwsza połowa części kotła i: rozkazy z kroku n − 1, przesyp, początek kroku komory i pierwszy podkrok. */
  function partChamberA(i, n) {
    const pp = (n & 1) ^ 1;
    const ch = chambers[i];
    const t = n * DT;
    // rozkazy sterownika baterii z kroku n − 1
    const cb = (pp * NK + i) * CB.n;
    if (CMD2[cb + CB.tap] > 0) ch.tap();
    if (CMD2[cb + CB.order] > 0) sters[i].request(t);
    transfers[i].pull(n);
    // przesyp podaje ziarno tylko w obiegu (od zamówienia kupy do rafinacji): ruda spóźniona względem obiegu (zasuwy suche —
    // brak dostępnego zapasu w zasieku) czeka w leju i na stojącej taśmie na następny obieg, zamiast zebrać się w małą kulę
    const pl = sters[i].plan;
    if (pl === PLAN.GAP || pl === PLAN.WAIT) transfers[i].feed(ch);
    ch.stepBegin(DT, 1);
  }
  /** (etap 8) Druga połowa części kotła i: reszta kroku komory, zawór, dok żużla, gaz, komin, wyjście dla linii, sterownik wsadu. */
  function partChamber(i, n) {
    const p = n & 1;
    const pp = p ^ 1;
    const ch = chambers[i];
    const S = ch.view.stan;
    const C = ch.counters;
    const t = n * DT;
    const ob = i * KB.n;
    ch.stepRest();
    valves[i].step(DT, S[STAN.impactT], C[LICZNIK.funnel]);
    slagDocks[i].step(DT, C[LICZNIK.slagOut] * ch.split[1] / UT);
    ch.takeGas(gasBufs[i]);
    stacks[i].step();
    OPAR2[p * NK + i] = stacks[i].view.st[KOM.oparOut];
    // wyjście kotła dla linii (krok n + 1)
    const o = (p * NK + i) * LIN_WEJ_N;
    LIN2[o + LIN_WEJ.units] = C[LICZNIK.delivered] - KBR[ob + KB.lastDel];
    KBR[ob + KB.lastDel] = C[LICZNIK.delivered];
    LIN2[o + LIN_WEJ.tempT] = S[STAN.temp];
    LIN2[o + LIN_WEJ.head] = S[STAN.level] - KOMORA.funnel.throatY;
    LIN2[o + LIN_WEJ.metal] = KOTLY[i].metalIdx;
    LIN2[o + LIN_WEJ.impactT] = S[STAN.impactT];
    LIN2[o + LIN_WEJ.funnelUnits] = C[LICZNIK.funnel];
    LIN2[o + LIN_WEJ.twist] = S[STAN.twist];
    LIN2[o + LIN_WEJ.valve] = valves[i].state.open;
    // sterownik wsadu: kupa na żądanie (część 3), reszta za nią; zator przesypu
    const s = n + L + 1;
    const heap = sters[i].plan === PLAN.HEAP;
    let tons = sters[i].step(t, S[STAN.phase], false);
    const c = (p * NK + i) * CS.n;
    // RESZTA WSADU w granicach zapasu DOSTĘPNEGO stanowiska (nad martwym stożkiem; ruda bez pokrycia wyszłaby z zasuw
    // dopiero po następnym statku — komora skończyłaby dokarmianie wcześniej i reszta czekałaby na następny obieg): wsad
    // niepełny, partia metalu mniejsza (jak `piec liczy zapas dostępny` stanowiska)
    // (K1, D-16) opcja `restWait` (domyślnie 0 — bez zmian; tylko do porównań): reszta, której zapas dostępny nie pokrywa,
    // czeka najwyżej `restWait` s na dosypanie przez statek przy pirsie (zamawiana, gdy zapas wystarczy albo czas minie).
    // ODRZUCONE (`.tmp/huta/bateria/k1/RAPORT.md`, E): komora kończy dokarmianie bez reszty — partie 80 t, linia poza PRACĄ
    if (restWait > 0 && ore !== 'simple') {
      if (tons > 0 && !heap && Math.floor(cn[i][RUN_CN.live] / 128 * RESZTA_ZAPAS) < tons) { KBR[ob + KB.restPend] = tons; KBR[ob + KB.restT0] = t; tons = 0; }
      else if (tons === 0 && KBR[ob + KB.restPend] > 0 && (Math.floor(cn[i][RUN_CN.live] / 128 * RESZTA_ZAPAS) >= KBR[ob + KB.restPend] || t - KBR[ob + KB.restT0] >= restWait)) {
        tons = KBR[ob + KB.restPend]; KBR[ob + KB.restPend] = 0;
      }
    }
    if (tons > 0 && !heap && ore !== 'simple') {
      const avail = Math.floor(cn[i][RUN_CN.live] / 128 * RESZTA_ZAPAS);
      // (K1, D-16) zapas dostępny stanowiska przy zamówieniu reszty wsadu (pełna reszta = 240 t)
      { const o = capRec(stats.restStock); o.t = t; o.i = i; o.want = tons; o.avail = avail; o.bunker = cn[i][RUN_CN.bunker] / 128; }
      if (avail < tons) { const o = capRec(stats.short); o.t = t; o.i = i; o.want = tons; o.avail = avail; tons = avail > 0 ? avail : 0; }
    }
    // wsad tego obiegu [t] (kupa + reszta) — partia metalu w przewidywaniu zrzutów
    const cPrev = CHS2[(pp * NK + i) * CS.n + CS.charge];
    CHS2[c + CS.charge] = tons > 0 && heap ? tons : cPrev + tons;
    // reszta wsadu tego obiegu już zamówiona (0 / 1)
    CHS2[c + CS.rest] = tons > 0 ? (heap ? 0 : 1) : CHS2[(pp * NK + i) * CS.n + CS.rest];
    if (tons > 0) {
      cmd(i, s, RUN_CMD.ORDER, tons);
      // zapas dostępny stanowiska przy zamówieniu (liczniki po kroku n + L) — zamówienie bez pokrycia wyjdzie z zasuw później
      const live = cn[i][RUN_CN.live] / 128;
      if (heap) { const o = capRec(stats.orderStock); o.t = t; o.i = i; o.live = live; o.dry = cn[i][RUN_CN.dry]; }
      if (live < tons && ore !== 'simple') stats.dryOrders++;
    }
    // chwila zamówienia kupy (120 t) tego obiegu — przepisywana z kroku na krok
    CHS2[c + CS.orderT] = tons > 0 && heap ? t : CHS2[(pp * NK + i) * CS.n + CS.orderT];
    const jam = transfers[i].jam(DT) ? 1 : 0;
    if (jam !== KBR[ob + KB.jam]) { cmd(i, s, RUN_CMD.HOLD, jam); KBR[ob + KB.jam] = jam; }
    // migawka kotła dla części 3 (krok n + 1)
    CHS2[c + CS.phase] = S[STAN.phase];
    CHS2[c + CS.waiting] = S[STAN.waiting];
    CHS2[c + CS.impactT] = S[STAN.impactT];
    CHS2[c + CS.metal] = C[LICZNIK.metal] + C[LICZNIK.funnel];
    CHS2[c + CS.busy] = sters[i].busy ? 1 : 0;
    CHS2[c + CS.temp] = S[STAN.temp];
    CHS2[c + CS.cycle] = S[STAN.cycle];
  }

  // ---------------------------------------------------------------------------------------------------- część 3
  /**
   * Partia metalu kotła f na linii [s] (dodawana do `SC[2]`; przepływ bieżący w `SC[1]`): metal wsadu (zamówionego w tym
   * obiegu albo — przed zamówieniem — 360 t rudy, nie więcej niż zapas dostępny stanowiska) / przepływ przy jego metalu.
   */
  function batchTime(f, pp) {
    const Qnow = SC[1];
    const c = (pp * NK + f) * CS.n;
    const live = cn[f][RUN_CN.live] < 1e8 ? cn[f][RUN_CN.live] / 128 * RESZTA_ZAPAS : 1e9;
    let charge;
    if (CHS2[c + CS.busy] === 1) {
      charge = CHS2[c + CS.charge];
      if (CHS2[c + CS.rest] === 0) charge += live < 240 ? live : 240;
    } else charge = live < 360 ? live : 360;
    const metal = charge * METAL_Z_RUDY;
    if (qNum > 0 && R[RG.runUp] === 0) {
      const m = KOTLY[f].metalIdx;
      const k = qNum < HI_M[m] ? qNum : HI_M[m];
      SC[2] += metal / (QNOM * k);
      return;
    }
    SC[2] += metal / (Qnow > 0.3 ? Qnow : QNOM);
  }
  /** Wszystkie gałęzie poza gałęzią kotła f puste (kolumna poprzedniego kotła spłynęła). */
  function othersEmpty(f) {
    const BS = line.view.branches;
    for (let b = 0; b < NK; b++) if (b !== f && BS[b * GAL_N + GAL.mass] > 0) return false;
    return true;
  }

  function partLine(n) {
    const p = n & 1;
    const pp = p ^ 1;
    const s = n + L + 1;
    // rozkazy do kotłów na krok n + 1: od zera
    for (let k = 0; k < NK * CB.n; k++) CMD2[p * NK * CB.n + k] = 0;
    // --- rozbieg: linia przy początku topienia pierwszego kotła
    if (!line && CHS2[(pp * NK + KOLEJNOSC[0]) * CS.n + CS.phase] === NASTAWY_B.startLine) startLine();
    if (line) {
      const LS = line.view.stan;
      const LC = line.view.counters;
      const IN = LINV[pp];
      for (let i = 0; i < NK; i++) KBR[i * KB.n + KB.fedLine] += IN[i * LIN_WEJ_N + LIN_WEJ.units];
      // przepływ: nominał (rozbieg) / zadany z granicą metalu / regulator
      if (LS[LIN_STAN.mode] === TRYB.PRACA) {
        if (R[RG.runUp] === 1) line.setQ(1);
        else if (qNum > 0) {
          // wypływ zadany przy metalu linii (× Q_nom) z granicą metalu
          const hi = HI_S + (HI_C - HI_S) * LS[LIN_STAN.resX] + (HI_A - HI_S) * LS[LIN_STAN.resAl];
          line.setQ(qNum < hi ? qNum : hi);
        }
      }
      line.step(DT, IN);
      if (divider) { SPK[0] = divider.takeSparks(); yard.step(divider, DT); warehouseMetal(); }
      SC[0] = (LS[LIN_STAN.resV] + LC[LIN_LICZNIK.pipe] + LC[LIN_LICZNIK.jet]) / UT;
      if (R[RG.runUp] === 0) {
        if (LS[LIN_STAN.mode] === TRYB.PRACA && LS[LIN_STAN.resV] / UT < 1) stats.starveT += DT;
        if (LS[LIN_STAN.mode] !== TRYB.PRACA) stats.modeBadT += DT;
        if (LS[LIN_STAN.resV] / UT < stats.vMin) stats.vMin = LS[LIN_STAN.resV] / UT;
        if (LS[LIN_STAN.resV] / UT > stats.vMax) stats.vMax = LS[LIN_STAN.resV] / UT;
      }
      control(n, s, LS);
    } else {
      // przed linią: tylko zamówienie pierwszego kotła (rozbieg)
      SC[0] = 0;
      controlOrders(n, null);
    }
    // --- wspólne zbiorniki separatora: opar kotłów z kroku n − 1, oddanie pełnego do sieci
    for (let i = 0; i < NK; i++) { const u = OPAR2[pp * NK + i]; if (u > 0) sepTanks.put(u); }
    sepTanks.drain();
    // --- pas dokowy
    if (lanes) laneArbiter(n, s);
  }

  /** Sterownik baterii (część 3): pomiar gotowości i trzymania, zgoda na zrzut, metal na wardze, zamówienia „na czas”. */
  function control(n, s, LS) {
    const t = n * DT;
    const V = SC[0];
    const pp = (n & 1) ^ 1;
    const BS = line.view.branches;
    for (let i = 0; i < NK; i++) {
      const c = (pp * NK + i) * CS.n;
      const ob = i * KB.n;
      // gotowość (pierwszy krok z kulą czekającą na zgodę)
      if (CHS2[c + CS.waiting] === 1 && KBR[ob + KB.readyT] < 0 && R[RG.pour] !== i) {
        KBR[ob + KB.readyT] = t;
        const ot = CHS2[c + CS.orderT];
        if (ot > 0) { KBR[ob + KB.P] = t - ot; capNum(stats.proc[i], t - ot); }
        { const o = capRec(stats.ready); o.t = t; o.i = i; }
        ev({ t, e: 'gotowy', i, P: ot > 0 ? t - ot : null });
      }
      if (CHS2[c + CS.phase] === PHASE.DROP) KBR[ob + KB.seenDrop] = 1;
      // koniec zrzutu: komora pusta po fazie ZRZUT
      if (R[RG.pour] === i && KBR[ob + KB.seenDrop] === 1 && CHS2[c + CS.phase] === PHASE.EMPTY) { R[RG.pour] = -1; KBR[ob + KB.seenDrop] = 0; }
      // pierwszy metal na wardze po zgodzie: pomiar D (zgoda → warga), błona przy wejściu nowego metalu
      const g = i * GAL_N;
      if (KBR[ob + KB.lip] === 1 && BS[g + GAL.tIn0] > KBR[ob + KB.lipT0] && BS[g + GAL.tLip0] >= 0) {
        KBR[ob + KB.lip] = 0;
        const D = t - KBR[ob + KB.tapT];
        KBR[ob + KB.D] = D;
        const rec = capRec(stats.lips);
        rec.t = t; rec.i = i; rec.D = D; rec.blona = LS[LIN_STAN.resV] / UT; rec.V = V; rec.front = BS[g + GAL.tLip0] - BS[g + GAL.tIn0];
        ev({ t, e: 'warga', ...rec });
        if (R[RG.firstLip] < 0) R[RG.firstLip] = t;
        if (R[RG.runUp] === 1) endRunUp(n, s);
      }
    }
    // --- ZGODA NA ZRZUT następnego kotła
    const f = KOLEJNOSC[R[RG.next]];
    const cf = (pp * NK + f) * CS.n;
    if (R[RG.pour] < 0 && CHS2[cf + CS.waiting] === 1 && othersEmpty(f)) {
      const Q = LS[LIN_STAN.Q] > 0.3 ? LS[LIN_STAN.Q] : 0.3;
      const D = KBR[f * KB.n + KB.D];
      if (V - Q * D <= vmin || V < vmin) {
        CMD2[((n & 1) * NK + f) * CB.n + CB.tap] = 1;
        const ob = f * KB.n;
        const hold = t - KBR[ob + KB.readyT];
        capNum(stats.holds[f], hold);
        if (hold > KBR[ob + KB.holdMax]) KBR[ob + KB.holdMax] = hold;
        KBR[ob + KB.tapT] = t;
        KBR[ob + KB.readyT] = -1;
        KBR[ob + KB.lip] = 1;
        KBR[ob + KB.lipT0] = LS[LIN_STAN.time];
        KBR[ob + KB.pours]++;
        R[RG.pour] = f;
        R[RG.lastTap] = t;
        R[RG.next] = (R[RG.next] + 1) % NK;
        // program stali na zmianę: kasety / kręgi co partię stali
        if (KOTLY[f].metalIdx === 0) {
          R[RG.steelBatches]++;
          divider.setMetalProgram(0, R[RG.steelBatches] % 2 === 1 ? PROGRAM.KREGI : PROGRAM.ARKUSZE);
        }
        const rec = capRec(stats.pours);
        rec.t = t; rec.i = f; rec.metal = KOTLY[f].metal; rec.V = V; rec.Q = Q; rec.D = D; rec.hold = hold; rec.runUp = R[RG.runUp] === 1;
        ev({ t, e: 'zrzut', ...rec });
      }
    }
    controlOrders(n, LS);
  }

  /**
   * ZAMÓWIENIA „NA CZAS”: kocioł pusty (bez zamówionego wsadu) zamawia kupę, gdy teraz ≥ przewidziany zrzut − margin − P.
   * Przewidziany zrzut: następny kocioł w kolejce — z błony (V + metal zrzutu w toku − vmin − Q · D) / Q, każdy dalszy —
   * o partię później. Przed linią (rozbieg): pierwszy kocioł zamawia od razu.
   */
  function controlOrders(n, LS) {
    const t = n * DT;
    const V = SC[0];
    const pp = (n & 1) ^ 1;
    const p = n & 1;
    for (let i = 0; i < NK; i++) {
      const c = (pp * NK + i) * CS.n;
      const ob = i * KB.n;
      if (CHS2[c + CS.busy] === 1) { KBR[ob + KB.reqT] = -1; continue; }
      if (KBR[ob + KB.reqT] >= 0 || R[RG.pour] === i || CHS2[c + CS.phase] !== PHASE.EMPTY) continue;
      // przed linią (rozbieg) zamawia tylko pierwszy kocioł (`begin`)
      if (!LS) continue;
      let want = false;
      {
        const Q = LS[LIN_STAN.Q] > 0.3 ? LS[LIN_STAN.Q] : QNOM;
        const fn = KOLEJNOSC[R[RG.next]];
        let rem = 0;
        if (R[RG.pour] >= 0) rem = CHS2[(pp * NK + R[RG.pour]) * CS.n + CS.metal] / UT;
        SC[1] = Q;
        SC[2] = t + Math.max(0, (V + rem - vmin - Q * KBR[fn * KB.n + KB.D]) / Q);
        const k = (POS[i] - R[RG.next] + NK) % NK;
        for (let j = 0; j < k; j++) batchTime(KOLEJNOSC[(R[RG.next] + j) % NK], pp);
        want = t >= SC[2] - margin - KBR[ob + KB.P];
      }
      if (want) {
        CMD2[(p * NK + i) * CB.n + CB.order] = 1;
        KBR[ob + KB.reqT] = t;
        { const o = capRec(stats.orders); o.t = t; o.i = i; }
        ev({ t, e: 'zamowienie', i });
      }
    }
  }

  /** Koniec rozbiegu: stanowiska w tryb pełny (opcja `full`). */
  function endRunUp(n, s) {
    R[RG.runUp] = 0;
    // regulator linii (tryb 'reg'): koniec wymuszonego nominału rozbiegu
    if (qNum === 0 && line) line.setQ(0);
    if (full) for (let i = 0; i < NK; i++) cmd(i, s, RUN_CMD.FAST, 0);
    ev({ t: n * DT, e: 'koniec rozbiegu' });
  }

  /** (etap 7b) Metal wyrobów magazynu z jego widoku (magazyn trzech metali liczy go ze składu arkuszy / kręgu). */
  function warehouseMetal() {
    const P = yard.view.p;
    for (let i = 0; i < MG_CAP; i++) {
      const o = i * MG_N;
      if (P[o + MG.st] === 0) { WM[i] = -1; WU[i] = 0; continue; }
      WM[i] = P[o + MG.metal]; WU[i] = P[o + MG.udzial];
    }
  }

  // ---------------------------------------------------------------------------------------------------- pas dokowy
  /** Rezerwacja stanowiska i (rodzaj `kind`, początek t0) nachodzi na przyznaną innego stanowiska (czas × x). */
  function laneConflict(i, kind, t0, skip) {
    const rows = lanes[i][kind];
    const dxa = STANOWISKA[i].dx;
    for (let g = 0; g < LGN[0]; g++) {
      if (g === skip) continue;
      const j = LG[g * 3];
      if (j === i) continue;
      const rb = lanes[j][LG[g * 3 + 1]];
      const tb = LG[g * 3 + 2];
      const dxb = STANOWISKA[j].dx;
      for (let a = 0; a < rows.length; a += RES_W) {
        const ta0 = t0 + rows[a]; const ta1 = t0 + rows[a + 1];
        for (let b = 0; b < rb.length; b += RES_W) {
          if (tb + rb[b + 1] <= ta0 || tb + rb[b] >= ta1) continue;
          if (rb[b + 3] + dxb > rows[a + 2] + dxa && rb[b + 2] + dxb < rows[a + 3] + dxa) return true;
        }
      }
    }
    return false;
  }
  /**
   * ARBITER PASA (D-8: jeden pas, wjazd i odjazd na zachód): zgłoszenia stanowisk w kolejności; zgoda, gdy rezerwacja
   * (`lanePlan` — bloki czas × x od chwili zgody) nie nachodzi na przyznane, a późniejsze zgłoszenie nie wyprzedza
   * wcześniejszego, któremu by przeszkodziło. Manewr rusza na stanowisku w kroku s (początek w chwili (s − 1) · DT).
   */
  function laneArbiter(n, s) {
    const t = n * DT;
    const t0 = (s - 1) * DT;
    // zgłoszenia (cn — stan stanowisk po kroku n + L); zgoda, która ruszyła, wychodzi z oczekiwania
    for (let i = 0; i < NK; i++) {
      const C = cn[i];
      if (LP[i] && (C[RUN_CN.laneActive] !== 0 || C[RUN_CN.lane] === 0)) LP[i] = 0;
      const w = C[RUN_CN.lane];
      if (w === 0 || LP[i]) continue;
      let queued = false;
      for (let e = 0; e < LQN[0]; e++) if (LQ[e * 3] === i) queued = true;
      if (!queued && LQN[0] < 8) { const e = LQN[0]++; LQ[e * 3] = i; LQ[e * 3 + 1] = w; LQ[e * 3 + 2] = t; }
    }
    // przyznane, które się skończyły
    for (let g = LGN[0] - 1; g >= 0; g--) {
      const rows = lanes[LG[g * 3]][LG[g * 3 + 1]];
      if (LG[g * 3 + 2] + rows[rows.length - 3] < (n + L) * DT) {
        for (let k = g; k < LGN[0] - 1; k++) { LG[k * 3] = LG[k * 3 + 3]; LG[k * 3 + 1] = LG[k * 3 + 4]; LG[k * 3 + 2] = LG[k * 3 + 5]; }
        LGN[0]--;
      }
    }
    for (let e = 0; e < LQN[0]; e++) {
      const i = LQ[e * 3];
      const kind = LQ[e * 3 + 1];
      if (laneConflict(i, kind, t0, -1)) continue;
      // nie wyprzedzaj wcześniejszego zgłoszenia, któremu ten ruch by przeszkodził
      let blocks = false;
      if (e > 0) {
        const g = LGN[0]++;
        LG[g * 3] = i; LG[g * 3 + 1] = kind; LG[g * 3 + 2] = t0;
        for (let f = 0; f < e && !blocks; f++) if (laneConflict(LQ[f * 3], LQ[f * 3 + 1], t0, -1)) blocks = true;
        LGN[0]--;
      }
      if (blocks) continue;
      const g = LGN[0]++;
      LG[g * 3] = i; LG[g * 3 + 1] = kind; LG[g * 3 + 2] = t0;
      cmd(i, s, RUN_CMD.LANE, 1);
      LP[i] = 1;
      const w = t - LQ[e * 3 + 2];
      LANE_STATS.grants++; LANE_STATS.waitSum += w;
      if (w > LANE_STATS.waitMax) LANE_STATS.waitMax = w;
      for (let k = e; k < LQN[0] - 1; k++) { LQ[k * 3] = LQ[k * 3 + 3]; LQ[k * 3 + 1] = LQ[k * 3 + 4]; LQ[k * 3 + 2] = LQ[k * 3 + 5]; }
      LQN[0]--;
      e--;
    }
  }

  // ---------------------------------------------------------------------------------------------------- kroki
  /** Koniec kroku n: stanowiska rudy idą do kroku n + L + 1 z rozkazami tego kroku (tryb wątku). */
  function endStep(n) {
    if (!drivers) return;
    const to = n + L + 1;
    for (let i = 0; i < NK; i++) {
      const D = drivers[i];
      const from = D.step + 1;
      const k = D.run(to, CMD[i], NC[i], cn[i]);
      let at = 0;
      for (let j = 0; j < k; j++) { transfers[i].push(from + j, D.counts[j], D.traits, at); at += D.counts[j]; }
      NC[i] = 0;
    }
  }

  /** Pierwsze żądanie (krok 0): zamówienie pierwszego kotła, stanowiska do kroku L + 1. */
  function begin() {
    CMD2[(0 * NK + KOLEJNOSC[0]) * CB.n + CB.order] = 1;
    KBR[KOLEJNOSC[0] * KB.n + KB.reqT] = 0;
    ev({ t: 0, e: 'zamowienie', i: KOLEJNOSC[0] });
    { const o = capRec(stats.orders); o.t = 0; o.i = KOLEJNOSC[0]; }
    endStep(0);
  }

  /**
   * (etap 8) JEDNOSTKA u kroku: u = 2·i — pierwsza połowa części kotła i (rozkazy, przesyp, początek kroku komory, jej pierwszy
   * podkrok), u = 2·i + 1 — druga połowa (reszta kroku komory i część kotła), u = 6 — linia z całością. Każda jednostka raz na
   * krok, w dowolnej kolejności, byle połowa „a” kotła przed jego połową „b” (wynik jak `step()` — test). Koniec kroku po
   * siódmej jednostce.
   */
  function stepUnit(u) {
    const n = R[RG.n] + 1;
    const bit = 1 << u;
    if (R[RG.parts] & bit) throw new Error(`bateria: jednostka ${u} kroku ${n} już policzona`);
    if (u < 2 * NK) {
      const i = u >> 1;
      if (u & 1) {
        if (!(R[RG.parts] & (1 << (u - 1)))) throw new Error(`bateria: druga połowa kotła ${i} kroku ${n} przed pierwszą`);
        partChamber(i, n);
      } else partChamberA(i, n);
    } else partLine(n);
    R[RG.parts] |= bit;
    if (R[RG.parts] === 127) { R[RG.parts] = 0; R[RG.n] = n; endStep(n); }
  }
  /** Część k kroku (0…2 — kocioł k, obie połowy; 3 — linia z całością); każda część raz na krok, w dowolnej kolejności. */
  function stepPart(k) {
    if (k < NK) {
      const n = R[RG.n] + 1;
      if (R[RG.parts] & (3 << (2 * k))) throw new Error(`bateria: część ${k} kroku ${n} już policzona`);
      stepUnit(2 * k);
      stepUnit(2 * k + 1);
    } else {
      if (R[RG.parts] & 64) throw new Error(`bateria: część ${k} kroku ${R[RG.n] + 1} już policzona`);
      stepUnit(2 * NK);
    }
  }
  function step() { for (let k = 0; k < 4; k++) stepPart(k); }

  /** Odpowiedź stanowiska i (tryb 'external'): przyjścia kroków from…to, liczniki po `to`. */
  function arrived(i, m) {
    let at = 0;
    for (let j = 0; j < m.counts.length; j++) { transfers[i].push(m.from + j, m.counts[j], m.traits, at); at += m.counts[j]; }
    cn[i].set(m.cn);
  }

  // (K1, W5) KSIĘGA BEZ ALOKACJI: źródła i bufory raz na baterię; `auditCheck()` co krok (bilans, styki, elementy w buforach
  // `AW`), `audit()` — ten sam rachunek jako obiekt (na żądanie)
  const AW = createBatteryAuditWork(NK);
  const AS = {
    cn, transfers, chambers, line: null, divider: null, stacks, sepTanks, yard: null,
    lineFed: new Float64Array(NK), linePending: new Float64Array(NK), oparPending: new Float64Array(1)
  };
  function auditFill() { return batteryAuditInto(auditSource(), AW); }
  /** Źródła księgi po kroku (moduły i bufory kroku) — wspólne dla `audit()` i `auditCheck()` (testy porównania). */
  function auditSource() {
    AS.line = line; AS.divider = divider; AS.yard = yard;
    const pb = (R[RG.n] & 1) * NK;
    let op = 0;
    for (let i = 0; i < NK; i++) {
      AS.lineFed[i] = KBR[i * KB.n + KB.fedLine];
      // bufory kroku (po pełnym kroku n): wyjście kotłów i opar z kroku n — linia i zbiorniki wezmą je w kroku n + 1
      AS.linePending[i] = LIN2[(pb + i) * LIN_WEJ_N + LIN_WEJ.units];
      op += OPAR2[pb + i];
    }
    AS.oparPending[0] = op;
    return AS;
  }
  function audit() { return auditObject(auditFill(), NK); }
  /** Księga po kroku bez alokacji → bufory (`r[AUD_R.ok]`, `r[AUD_R.balance]`, `r[AUD_R.stykAbs]`, `styk`, `el`, `kot`, `t`). */
  function auditCheck() { return auditFill(); }

  function hash() {
    const parts = [];
    for (let i = 0; i < NK; i++) parts.push(chambers[i].hash(), transfers[i].hash(), sters[i].hash());
    let h = 2166136261;
    const mix = (v) => { h = Math.imul(h ^ (Math.round(v * 1000) >>> 0), 16777619); };
    for (const a of [LIN2, CHS2, OPAR2, CMD2, KBR, R, LG, LQ]) for (let k = 0; k < a.length; k++) mix(a[k]);
    for (let i = 0; i < NK; i++) { const st = stacks[i].view.st; for (let k = 0; k < st.length; k++) mix(st[k]); }
    if (yard) { const V = yard.view; for (const P of [V.p, V.ko, V.kz, V.kb]) for (let k = 0; k < P.length; k++) mix(P[k]); }
    parts.push(h >>> 0, sepTanks.hash(), line ? line.hash() : '-', divider ? divider.hash() : '-');
    if (drivers) for (let i = 0; i < NK; i++) parts.push(drivers[i].hash());
    return parts.join(':');
  }

  /** Poza statku stanowiska i w układzie kompleksu (`SHIP_POSE`; x + dx stanowiska). Tryb 'external' — z migawki strony. */
  function shipPose(i, out) {
    if (!drivers) return out;
    drivers[i].shipPose(out);
    out[SHIP_POSE.x] += STANOWISKA[i].dx;
    return out;
  }

  const IMG = {
    kotly: chambers.map((c) => c.view), gaz: gasBufs, zawory: valves.map((v) => v.state), zuzel: slagDocks.map((d) => d.state),
    przesypy: transfers.map((tr) => tr.counters), kominy: stacks.map((s) => s.view), separator: sepTanks.view,
    get linia() { return line ? line.view : null; },
    get dzielenie() { return divider ? divider.view : null; },
    get magazyn() { return yard ? yard.view : null; },
    metalWyrobu: { metal: WM, share: WU }
  };
  return {
    chambers, transfers, sters, valves, slagDocks, gasBufs, stacks, sepTanks, cn, drivers, stats, events: log, L,
    /** Rozkazy stanowiska i z ostatniego kroku (tryb 'external': strona wysyła je z `run` do kroku `cmdsTo`). */
    cmds: CMD, nCmds: (i) => NC[i], get cmdsTo() { return R[RG.n] + L + 1; },
    clearCmds() { NC.fill(0); },
    get line() { return line; },
    get mill() { return mill; },
    get divider() { return divider; },
    get yard() { return yard; },
    get steps() { return R[RG.n]; },
    get time() { return R[RG.n] * DT; },
    get runUp() { return R[RG.runUp] === 1; },
    get next() { return KOLEJNOSC[R[RG.next]]; },
    get pouring() { return R[RG.pour]; },
    get firstLip() { return R[RG.firstLip]; },
    /** (etap 6, obraz) Iskry szczeliny noża z ostatniego kroku (liczba; wizualia kroku strony jak `K.sparks` kompleksu). */
    get sparks() { return SPK[0]; },
    /** Sterownik baterii na kocioł: zgoda → warga D [s], zamówienie → gotowość P [s], najdłuższe trzymanie, zrzutów. */
    furnace(i) { const o = i * KB.n; return { D: KBR[o + KB.D], P: KBR[o + KB.P], holdMax: KBR[o + KB.holdMax], pours: KBR[o + KB.pours], tapT: KBR[o + KB.tapT], readyT: KBR[o + KB.readyT] }; },
    /** Metal wyrobów w magazynie (miejsce puli magazynu → indeks metalu głównego, udział). */
    warehouseMetal: { metal: WM, share: WU },
    /** Pas dokowy: kolejka zgłoszeń, przyznane rezerwacje, zgoda w drodze. */
    laneState: { queue: LQ, queueN: LQN, granted: LG, grantedN: LGN, pending: LP },
    begin, step, stepPart, stepUnit, arrived, audit, auditCheck, auditSource, hash, shipPose,
    /** (K1) Indeksy skalarów `auditCheck().r` (`AUD_R`). */
    AUD_R,
    /** (etap 8) Jednostki bieżącego (niedokończonego) kroku — maska bitów `stepUnit` (0 — krok nie zaczęty). */
    get unitsDone() { return R[RG.parts]; },
    /**
     * KOLEKTOR (obraz): metal w kolektorze i na wspólnym odcinku do wargi (konta `GAL.kolU` gałęzi) → out = [masa [t],
     * temperatura [K], udział miedzi, udział glinu, gałąź (kocioł), która go niesie (−1 — pusty)]. Bez alokacji.
     */
    kolektor(out) {
      out[0] = 0; out[1] = 0; out[2] = 0; out[3] = 0; out[4] = -1;
      if (!line) return out;
      const BS = line.view.branches;
      let best = 0;
      for (let b = 0; b < NK; b++) {
        const u = BS[b * GAL_N + GAL.kolU];
        if (u <= 0) continue;
        out[0] += u / UT;
        if (u > best) { best = u; out[1] = BS[b * GAL_N + GAL.T]; out[2] = BS[b * GAL_N + GAL.cu]; out[3] = BS[b * GAL_N + GAL.al]; out[4] = b; }
      }
      return out;
    },
    /** Czy są przyjścia ze stanowisk na następny krok. */
    canStep() { const n = R[RG.n] + 1; for (let i = 0; i < NK; i++) if (!transfers[i].has(n)) return false; return true; },
    phaseName(i) { return PHASE_NAMES[chambers[i].view.stan[STAN.phase]]; },
    image
  };

  /**
   * STAN DLA OBRAZU — gdzie co czytać (obiekt raz na baterię; same odwołania do widoków modułów, bez kopii):
   *   kotly[i]     widok komory kotła i (`createMeltChamber().view`: faza, kula, kupa, ziarna, gaz — jak w kompleksie)
   *   gaz[i]       bufor gazu komory dla kroku gazu GPU (`GAZ_SLOTS` × `GAZ_STRIDE`)
   *   zawory[i]    zawór dyszy pod gardzielą (`state`, otwarcie z `impactT`); żużel[i] — dok żużla (`state`)
   *   przesypy[i]  liczniki przesypu (`createTransfer().counters`, układ `PRZ`: przyjęte z taśmy, zdjęte do leja, podane komorze, zator)
   *   kominy[i]    komin kotła (`view.st` — konta `KOM`: wejście, przed separatorem, kanał, emisja `KOM.oparOut`…)
   *   separator    wspólne zbiorniki oparu (`view.st`, `view.tank`)
   *   linia        widok linii (`view`: pasmo, struga, rura; GAŁĘZIE — `branches` (`GAL` × 3: masa, czoło, ogon, zawór, warga,
   *                skład), `branchPipe` / `branchRing` (pakiety czoła), profil wypełnienia `line.branchFill(b, out)`) — od startu linii
   *   dzielenie    widok dzielenia (`view`: arkusze, kasety z metalem `kasMetal`, zamknięte niepełne `kasClose`, programy metali)
   *   magazyn      widok magazynu (`view.p`) + metal wyrobu na miejscu (`metalWyrobu.metal[k]`, `.share[k]`)
   *   kolektor(out), shipPose(i, out), furnace(i), laneState, audit() — metody baterii (obok)
   */
  function image() { return IMG; }
}

/**
 * STEROWNIK STANOWISK STRONY dla baterii w trybie 'external': obiekt `{ step(n, ctl) }` do
 * `createOreStations(…).setController(…)` (`kompleks/rudaBaterii.js`, interfejs `ctl`). W kroku strony n: przyjścia z końca
 * taśmy (`ctl.take`) i liczniki stanowisk po kroku n (`ctl.cn`) → bateria, krok baterii n (części 0…3), rozkazy baterii
 * (zamówienia, zator, tryb szybki, zgody pasa) → `ctl` na krok n + L + 1. Bateria z `ore: 'external'` i tym samym L.
 * Różnica wobec trybu 'host': liczniki stanowisk (kopiec, zgłoszenie pasa) są z kroku n, nie n + L — przebieg nie jest
 * bit w bit ten sam co 'host' (arbiter pasa i przycięcie reszty widzą stan o L kroków starszy).
 */
export function createBatteryOreController(bat, { prof = null } = {}) {
  const traits = new Uint8Array(1 << 14);
  const counts = new Int32Array(1);
  const cnBuf = new Float64Array(RUN_CN.size);
  const msg = { from: 0, counts, traits, cn: cnBuf };
  const now = () => performance.now();
  /** (etap 8) Jednostka kroku `u` z pomiarem (prof[1] — komory, prof[2] — linia, prof[6] — liczba jednostek). */
  function unitTimed(u) {
    if (!prof) { bat.stepUnit(u); return; }
    const t0 = now();
    bat.stepUnit(u);
    prof[u === 6 ? 2 : 1] += now() - t0;
    prof[6]++;
  }
  const C = {
    battery: bat,
    /** (etap 8) Początek kroku n: przyjścia z końca taśm i liczniki stanowisk (krok 0 — pierwsze żądanie baterii). */
    begin(n, ctl) {
      if (ctl.L !== bat.L) throw new Error(`bateria: L stanowisk ${ctl.L} ≠ L baterii ${bat.L}`);
      // krok 0 (pierwsze żądanie) nie ma przyjść — stanowiska kroczą od kroku 1
      for (let i = 0; i < NK && n > 0; i++) {
        counts[0] = ctl.take(i, traits);
        for (let k = 0; k < RUN_CN.size; k++) cnBuf[k] = ctl.cn(i, k);
        msg.from = n;
        bat.arrived(i, msg);
      }
      if (n === 0) bat.begin();
      else if (bat.steps !== n - 1) throw new Error(`bateria: krok strony ${n}, bateria po kroku ${bat.steps}`);
    },
    /** (etap 8) Jednostka kroku (`stepUnit`; rozkład kroku na klatki). */
    unit: unitTimed,
    /** (etap 8) Koniec kroku n: rozkazy baterii → stanowiska (na krok n + L + 1). */
    finish(n, ctl) { forward(ctl); },
    step(n, ctl) {
      C.begin(n, ctl);
      if (n > 0) {
        if (prof) for (let u = 0; u < 7; u++) unitTimed(u);
        else bat.step();
      }
      forward(ctl);
    }
  };
  function forward(ctl) {
    {
      for (let i = 0; i < NK; i++) {
        const C = bat.cmds[i];
        const m = bat.nCmds(i);
        for (let k = 0; k < m; k++) {
          const kind = C[k * 3 + 1];
          const v = C[k * 3 + 2];
          if (kind === RUN_CMD.ORDER) ctl.order(i, v);
          else if (kind === RUN_CMD.HOLD) ctl.hold(i, v > 0);
          else if (kind === RUN_CMD.FAST) ctl.fast(i, v > 0);
          else if (kind === RUN_CMD.LANE) ctl.grantLane(i);
        }
      }
      bat.clearCmds();
    }
  }
  return C;
}
