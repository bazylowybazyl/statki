// HUTA — KOMPLEKS: CAŁOŚĆ PO STRONIE STRONY (czysty JS, bez three i DOM; testy: tests/hutaKompleks.test.mjs).
//
// Jedna pętla stałego kroku 1/60 s (D-26). Stanowisko rudy liczy się osobno — w workerze albo w gospodarzu na wątku
// (`ruda/ruda.worker.js`, tryb `run`) — i idzie L kroków PRZED stroną: krok strony n bierze przyjścia z końca taśmy
// rudy z kroku n stanowiska, a rozkazy, które z niego wychodzą (zamówienie wsadu, zator, tryb szybki), wchodzą na
// stanowisko przed jego krokiem n + L + 1. Przebieg nie zależy od tego, kiedy worker odpowie (strona czeka, gdy
// przyjść jeszcze nie ma) — ten sam w workerze, na wątku strony i w teście.
//
// Krok strony n (kolejność jak `stepSim` dema wytopu):
//   przesyp (przyjścia z kroku n → lej → ogon taśmy komory) → komora → program wyrobu → zawór wylewki, dok żużla →
//   linia z walcownią i dzieleniem → gaz komory do pola (obraz) → komin (etap 5: kanał, wentylator, trzon — `komin.js`)
//   → sterownik wsadu → zator → rozbieg.
// ROZBIEG (D-30, zmieniony w etapach 2 i 3 — `ROZBIEG`): stanowisko startuje w trybie szybkim, komora pusta z
// `feeder: false`; przy początku TOPIENIA (kupa zebrana i dociśnięta) startuje linia gorąca (zapas startowy 250 t jak
// w demie wytopu — konto WEJŚCIA); przy pierwszym zrzucie stanowisko wraca do trybu pełnego (ciała), a rozbieg kończy
// się, gdy ruszy pierwszy krąg (etap 3: na pierwszej klatce pracuje wszystko). Przy 62 % kupy (jak `prewarm`
// komory dema wytopu) linia wybiegała przed pierwszym zrzutem: pierwszy obieg kompleksu jest ok. 12 s dłuższy (kupa
// jedzie taśmą rudy), a zapas 250 t starcza na ok. 70–75 s; od początku topienia do zrzutu jest ok. 64 s.
import { DSP, LICZNIK, PHASE, PHASE_NAMES, PROCES, STAN, UNITS_PER_TON, createMeltChamber } from '../wytop/komora.js';
import { GAZ_SLOTS, GAZ_STRIDE } from '../wytop/gaz.js';
import { metalOf } from '../wytop/metale.js';
import { KOMORA } from '../wytop/geometria.js';
import { LIN_WEJ, LIN_WEJ_N, createFormingLine } from '../formowanie/linia.js';
import { createRollingMill } from '../formowanie/walcownia.js';
import { createNozzleValve, createSlagDock } from '../formowanie/stanZlozenia.js';
import { PROGRAM, createDivider } from '../dzielenie/model.js';
import { ZW, ZW_N, ZW_ST } from '../dzielenie/zwijanie.js';
import { GRAIN } from '../ruda/rudy.js';
import { RUN_CMD, RUN_CN } from '../ruda/ruda.worker.js';
import { KOMPLEKS } from './uklad.js';
import { PRZ, createTransfer } from './przesyp.js';
import { createChargeController } from './sterownik.js';
import { complexAudit } from './ksiega.js';
import { createStack } from './komin.js';
import { createYard } from './odbior.js';
import { createWarehouse } from './magazyn.js';

const DT = KOMPLEKS.DT;
const now = () => performance.now();
/** Profil kroku całości (strona włącza na czas pomiaru: `PROF.on = true`). */
export const PROF = { on: false };
/**
 * Rozbieg (etap 3 — STAN STARTOWY „wszystko pracuje od pierwszej klatki”):
 *   phase    — faza komory, przy której rusza linia (gorąca, zapas startowy 250 t) — jak w etapie 2;
 *   do       — 'produkty' (domyślnie): rozbieg trwa przez pierwszy zrzut, aż ruszy pierwszy KRĄG (program po zrzucie
 *              przełącza się na KRĘGI, pełna kaseta arkuszy z pierwszego wsadu jedzie do odbioru) — na pierwszej klatce:
 *              kopiec usypany, statek przy pirsie w trakcie ssania, masa po zrzucie w leju i rękawie, taśma stali na
 *              linii, kaseta w drodze do P-K, krąg na zwijarce (oś czasu `.tmp/huta/kompleks/etap3/os-stal.txt`: ok. 106 s
 *              symulacji); 'topienie' — rozbieg z etapu 2 (koniec przy początku topienia);
 *   arkusze  — przy programie bez kręgów (`?program=arkusze`) koniec tyle sekund po pierwszym zrzucie;
 *   full     — stanowisko rudy przechodzi do trybu pełnego (ciała) w chwili pierwszego zrzutu (ok. 10 s przed końcem
 *              rozbiegu — strumień z cyklonu, ssawa i taśma mają na pierwszej klatce ciała, nie „start od zera”);
 *   maxSteps — limit awaryjny.
 */
export const ROZBIEG = Object.freeze({ phase: PHASE.MELT, do: 'produkty', arkusze: 8, maxSteps: 60 * 160 });

/**
 * NASTAWY całości (etap 2, z przebiegów `.tmp/huta/kompleks/etap2/`):
 *   heapDelay — kupa zamawiana 2 s po początku zrzutu (zamawiana od razu dojeżdżała do zamkniętej bramy 0 g: zator taśmy
 *               rudy 2,8–4,8 s na obieg; z 2 s: 0,2–1,5 s, komora czeka na kupę tyle co dziś — 1,2 s);
 *   lineVref  — zapas odniesienia błony w regulatorze linii [t] (publiczna nastawa `reg.vref` linii, dziś 100): obieg
 *               kompleksu trwa ok. 96–98 s (wsad jedzie zasuwami 9 t/s, komora z `feeder: false` kończy dokarmianie po
 *               3 s bez ziaren), a linię strojono pod obieg 91,9 s — przy 100 t błona pustoszała tuż przed zrzutem, linia
 *               odcinała pasmo i ruszała od nowa (przelot ok. 700 t do przetopu w 5 obiegach). Przy 125 t linia zwalnia
 *               wcześniej i pracuje bez przerwy (przetop jak w demie wytopu: ok. 8 t na 5 obiegów).
 */
// (runda 2) heapDelay −0,5: taśma rudy pod górę wiezie ziarno od zasuw do przesypu 11,9 s zamiast 9,4 s — kupa zamawiana
// 0,5 s PRZED zrzutem (w odsuwie) dojeżdża tak jak dawniej zamawiana 2 s po nim (przy 2 s komora czekała pusta 3,7 s).
export const NASTAWY = Object.freeze({ heapDelay: -0.5, lineVref: 125 });

/**
 * Opcje stanowiska rudy dla gospodarza (`init` z `run: true`): przedłużenie taśmy, wylot, piec woła przez kompleks,
 * statki według kopca, rozbieg w trybie szybkim.
 */
export function stationInitOptions() {
  // (runda 2) taśma pod górę: pierścień 1 024 komórek; (runda 4) ziarna na taśmie w konwencji gry (× 0,42 nad płaszczyzną)
  return { tail: { ...KOMPLEKS.tail }, outlet: true, autoFurnace: false, autoShips: true, fast: true, beltCells: KOMPLEKS.beltCells, beltTrueHeight: false };
}

/**
 * @param {object} [o]
 * @param {number} [o.metal]    0 stal, 1 miedź (`?metal=`): ruda stanowiska, metal komory, linii i dzielenia
 * @param {number} [o.seed]     ziarno komory (linia 11, dzielenie 17 — jak w demie wytopu)
 * @param {number} [o.L]        opóźnienie styku [kroki]
 * @param {string} [o.program]  'zmiana' (arkusze ↔ kręgi co wsad), 'arkusze', 'kregi'
 * @param {string} [o.odbior]   'auto' | 'stop' (dzielenie)
 * @param {boolean} [o.lineOn]  false — bez linii (komora oddaje metal do… nikąd: tylko testy samej komory)
 * @param {number} [o.heapDelay] kupa zamawiana tyle sekund po zrzucie (sterownik)
 * @param {boolean} [o.fullAfterRunUp] true — po rozbiegu stanowisko w trybie pełnym (ciała; strona), false — zostaje
 *                               szybkie (długie testy: ta sama księga i ten sam rytm, bez ciał)
 * @param {string} [o.runUpTo]  koniec rozbiegu: 'produkty' (domyślnie) albo 'topienie' (etap 2) — `ROZBIEG`
 * @param {boolean} [o.magazyn] (runda 2, etap 2) true — MAGAZYN WYROBÓW (`magazyn.js`: podnośniki, suwnice, miejsca,
 *                               wydawanie); false — place odbioru z etapu 7 (`odbior.js`, A/B `?magazyn=0`)
 * @param {boolean} [o.zapas]   zapas startowy magazynu (po 5 kaset i kręgów)
 * @param {boolean} [o.zamowienia] false — magazyn bez zamówień (test pełnego magazynu: wydanie z marszu)
 * @param {boolean} [o.separator] (runda 2, etap 4) true — separator dzieli gaz z odciągu: opar do zbiorników tlenu, dym
 *                               do komina (SPEC § 9); false — cały gaz do komina (etap 5, A/B `?separator=0`)
 */
export function createComplex({ metal = 0, seed = 7, L = KOMPLEKS.L, program = 'zmiana', odbior = 'auto', lineOn = true, heapDelay = NASTAWY.heapDelay, fullAfterRunUp = true, lineReg = { vref: NASTAWY.lineVref }, runUpTo = ROZBIEG.do, magazyn = true, zapas = true, zamowienia = true, separator = true } = {}) {
  const M = metalOf(metal);
  const chamber = createMeltChamber({ seed, metal, feeder: false, auto: true });
  const S = chamber.view.stan;
  const C = chamber.counters;
  const transfer = createTransfer();
  const TC = transfer.counters;
  const ster = createChargeController({ heapDelay });
  const valve = createNozzleValve();
  const slagDock = createSlagDock();
  const gasBuf = new Float32Array(GAZ_SLOTS * GAZ_STRIDE);
  // (etap 5) KOMIN: gaz zebrany przez odciąg od separatora komory przez kanał, wentylator z filtrem i trzon do wylotu
  // (runda 2, etap 4) separator: opar do zbiorników tlenu, dym do komina (SPEC § 9; `separator: false` — etap 5)
  const stack = createStack({ chamber, gasBuf, separator });
  const linIn = new Float64Array(LIN_WEJ_N);
  const cn = new Float64Array(RUN_CN.size);          // liczniki stanowiska z ostatniej odpowiedzi (krok `cnStep`)
  const cmds = new Float64Array(16);
  const programMode = { mode: ['arkusze', 'kregi'].includes(program) ? program : 'zmiana', batches: 0, lastImpact: -1 };
  // profil kroku (pomiar strony, `PROF.on`): sumy [ms] przesyp, komora, linia z walcownią i dzieleniem (+ zawór, dok),
  // gaz + rytm + sterownik; [4] — kroków
  const prof = new Float64Array(6);          // [5] — (runda 2, etap 2) krok magazynu wyrobów (część [2])
  // stan (liczby w tablicach — krok nie alokuje)
  const R = new Float64Array(16);
  const RN = 0;            // kroków strony
  const RJAM = 1;          // ostatni wysłany zator (0 / 1)
  const RUP = 2;           // rozbieg trwa (1 / 0)
  const RCN = 3;           // krok stanowiska liczników `cn`
  const RGAS = 4;          // gaz zabrany z komory do pola [jedn.]
  const RSPARK = 5;        // iskry szczeliny noża w ostatnim kroku
  const RDEL = 6;          // `delivered` komory przy ostatnim kroku linii
  const RNC = 7;           // rozkazów w `cmds`
  const RFULL = 8;         // stanowisko przełączone na tryb pełny (0 / 1) — wizualia kroku strony od tej chwili
  const RIMP = 9;          // chwila pierwszego zrzutu w rozbiegu [s] (−1 — jeszcze nie)
  R[RUP] = 1;
  R[RIMP] = -1;
  let mill = null;
  let divider = null;
  let line = null;
  // (etap 7) PLACE ODBIORU: wyrób wydany przez dzielenie stoi na stole placu do odbioru (`odbior.js`)
  let yard = null;
  // RYTM (pomiary do testu i panelu): obiegi komory, czas pustej komory, zator taśmy rudy na obieg, najmniejszy zapas
  // dostępny, największy zasiek, lej
  const rhythm = { cycles: [], cycleStart: 0, lastCycle: 0, emptyT: 0, jamT0: 0, minLive: Infinity, maxBunker: 0, dryAtOrder: 0, orders: 0 };

  /** Linia, walcownia i dzielenie (po rozbiegu): start gorący jak w demie wytopu. */
  function startLine() {
    if (line || !lineOn) return;
    mill = createRollingMill();
    divider = createDivider({ seed: 17, odbior, chwyt: true, chwytKregu: true });
    // (runda 2, etap 2) magazyn wyrobów zamiast placów odbioru (ten sam styk: `step(divider, dt)`, `held`, `pickedK/R`)
    yard = magazyn ? createWarehouse({ metal, zapas, zamowienia }) : createYard();
    if (programMode.mode === 'kregi') divider.setProgram(PROGRAM.KREGI);
    line = createFormingLine({ seed: 11, metal, cold: false, kin: mill, divider, reg: lineReg, descale: true });
    R[RDEL] = C[LICZNIK.delivered];
  }

  /** Rozkaz dla stanowiska (krok stanowiska `s`). */
  function cmd(s, kind, v) {
    const k = R[RNC];
    cmds[k * 3] = s; cmds[k * 3 + 1] = kind; cmds[k * 3 + 2] = v;
    R[RNC] = k + 1;
  }
  /** Sterownik wsadu i zator po kroku strony `n` → rozkazy na krok stanowiska n + L + 1. */
  function control(n) {
    const s = n + L + 1;
    const tons = ster.step(n * DT, S[STAN.phase], n === 0);
    if (tons > 0) {
      cmd(s, RUN_CMD.ORDER, tons);
      rhythm.orders++;
      if (cn[RUN_CN.dry] > 0) rhythm.dryAtOrder++;
    }
    const jam = transfer.jam(n === 0 ? 0 : DT) ? 1 : 0;
    if (jam !== R[RJAM]) { cmd(s, RUN_CMD.HOLD, jam); R[RJAM] = jam; }
    if (R[RUP] === 1) runUp(n, s);
  }

  /** Rozbieg (`ROZBIEG`): linia rusza przy topieniu, tryb pełny stanowiska przy pierwszym zrzucie, koniec przy kręgu. */
  function runUp(n, s) {
    const limit = n >= ROZBIEG.maxSteps;
    if (!line && (limit || S[STAN.phase] === ROZBIEG.phase)) startLine();
    let done = limit;
    if (runUpTo === 'topienie') done = done || S[STAN.phase] === ROZBIEG.phase;
    else {
      if (R[RIMP] < 0 && S[STAN.impactT] >= 0) R[RIMP] = n * DT;
      if (R[RIMP] >= 0 && R[RFULL] === 0 && fullAfterRunUp) { cmd(s, RUN_CMD.FAST, 0); R[RFULL] = 1; }
      if (R[RIMP] >= 0) {
        if (!divider) done = true;
        else if (programMode.mode === 'arkusze') done = done || n * DT - R[RIMP] >= ROZBIEG.arkusze;
        else done = done || coilWinding();
      }
    }
    if (!done) return;
    R[RUP] = 0;
    if (R[RFULL] === 0 && fullAfterRunUp) { cmd(s, RUN_CMD.FAST, 0); R[RFULL] = 1; }
    startLine();
  }
  /** Któraś zwijarka zwija (pierwszy krąg w drodze). */
  function coilWinding() {
    const Z = divider.coiler.view.zw;
    return Z[ZW.st] === ZW_ST.ZWIJA || Z[ZW_N + ZW.st] === ZW_ST.ZWIJA;
  }

  /** Rozkazy pierwszego żądania (krok strony 0 → stanowisko kroczy od 1 do L + 1). */
  function begin() {
    R[RNC] = 0;
    control(0);
    return R[RNC];
  }

  /** Krok strony (wymaga przyjść z kroku n + 1: `canStep()`); rozkazy w `cmds[0 … 3 · nCmds)`. Zwraca liczbę rozkazów. */
  function step() {
    const n = R[RN] + 1;
    R[RN] = n;
    R[RNC] = 0;
    const t0 = PROF.on ? now() : 0;
    transfer.pull(n);
    transfer.feed(chamber);
    const t1 = PROF.on ? now() : 0;
    chamber.step(DT);
    const t2 = PROF.on ? now() : 0;
    // program wyrobu na granicy wsadu: nowy zrzut z komory = nowy wsad → zmiana ARKUSZE ↔ KRĘGI (jak w demie wytopu)
    if (divider && programMode.mode === 'zmiana') {
      const it = S[STAN.impactT];
      if (it >= 0 && programMode.lastImpact < 0) { programMode.batches++; divider.setProgram(programMode.batches % 2 === 1 ? PROGRAM.KREGI : PROGRAM.ARKUSZE); }
      programMode.lastImpact = it;
    }
    valve.step(DT, S[STAN.impactT], C[LICZNIK.funnel]);
    slagDock.step(DT, C[LICZNIK.slagOut] * chamber.split[1] / UNITS_PER_TON);
    R[RSPARK] = 0;
    if (line) {
      linIn[LIN_WEJ.units] = C[LICZNIK.delivered] - R[RDEL];
      R[RDEL] = C[LICZNIK.delivered];
      linIn[LIN_WEJ.tempT] = S[STAN.temp];
      linIn[LIN_WEJ.head] = S[STAN.level] - KOMORA.funnel.throatY;
      linIn[LIN_WEJ.metal] = metal;
      linIn[LIN_WEJ.impactT] = S[STAN.impactT];
      linIn[LIN_WEJ.funnelUnits] = C[LICZNIK.funnel];
      linIn[LIN_WEJ.twist] = S[STAN.twist];
      linIn[LIN_WEJ.valve] = valve.state.open;
      line.step(DT, linIn);
      if (divider) { R[RSPARK] = divider.takeSparks(); const ty = PROF.on ? now() : 0; yard.step(divider, DT); if (PROF.on) prof[5] += now() - ty; }
    }
    const t3 = PROF.on ? now() : 0;
    R[RGAS] += chamber.takeGas(gasBuf);
    stack.step();
    measure(n);
    control(n);
    if (PROF.on) {
      const t4 = now();
      prof[0] += t1 - t0; prof[1] += t2 - t1; prof[2] += t3 - t2; prof[3] += t4 - t3; prof[4]++;
    }
    return R[RNC];
  }

  function measure(n) {
    const cyc = S[STAN.cycle];
    if (cyc !== rhythm.lastCycle) {
      const t = n * DT;
      rhythm.cycles.push({ n: cyc, t, dur: t - rhythm.cycleStart, empty: rhythm.emptyT, jam: TC[PRZ.jamTime] - rhythm.jamT0 });
      rhythm.lastCycle = cyc;
      rhythm.cycleStart = t;
      rhythm.emptyT = 0;
      rhythm.jamT0 = TC[PRZ.jamTime];
    }
    if (S[STAN.phase] === PHASE.EMPTY) rhythm.emptyT += DT;
    if (R[RUP] === 0 && cyc >= 1) {
      if (cn[RUN_CN.live] < rhythm.minLive) rhythm.minLive = cn[RUN_CN.live];
      const b = cn[RUN_CN.bunker] + cn[RUN_CN.air] + cn[RUN_CN.pipe];
      if (b > rhythm.maxBunker) rhythm.maxBunker = b;
    }
  }

  /**
   * Odpowiedź gospodarza rudy (`arrived`): przyjścia kroków from…to do kolejki styku, liczniki stanowiska po `to`.
   */
  function arrived(m) {
    let at = 0;
    for (let i = 0; i < m.counts.length; i++) {
      const k = m.counts[i];
      transfer.push(m.from + i, k, m.traits, at);
      at += k;
    }
    cn.set(m.cn);
    R[RCN] = m.to;
  }

  /** Bilans całości (księga, `ksiega.js`). */
  function audit() {
    return complexAudit({ cn, pools: transfer.pools(), fed: TC[PRZ.fed], chamber, line, divider, stack, yard });
  }

  /** Skrót stanu strony (komora bez gazu, linia, dzielenie, przesyp, sterownik) — powtarzalność. */
  function hash() {
    return [chamber.hash(), line ? line.hash() : '-', divider ? divider.hash() : '-', transfer.hash(), ster.hash()].join(':');
  }

  return {
    metal: M, L, chamber, transfer, ster, valve, slagDock, gasBuf, stack, cmds, cn, rhythm, programMode, prof,
    get line() { return line; },
    get mill() { return mill; },
    get divider() { return divider; },
    /** (etap 7) Place odbioru wyrobów (`odbior.js`; null przed startem linii); (runda 2) magazyn wyrobów (`magazyn.js`). */
    get yard() { return yard; },
    /** (runda 2, etap 2) Magazyn wyrobów (null przy `magazyn: false` albo przed startem linii). */
    get magazyn() { return magazyn ? yard : null; },
    get steps() { return R[RN]; },
    get time() { return R[RN] * DT; },
    get runUp() { return R[RUP] === 1; },
    /** Stanowisko w trybie pełnym (ostatnie sekundy rozbiegu i praca) — strona liczy wtedy wizualia kroku. */
    get warm() { return R[RFULL] === 1 || R[RUP] === 0; },
    /** Chwila pierwszego zrzutu w rozbiegu [s] (−1 — brak). */
    get firstImpact() { return R[RIMP]; },
    get jam() { return R[RJAM] === 1; },
    get gasTaken() { return R[RGAS]; },
    get sparks() { return R[RSPARK]; },
    get cnStep() { return R[RCN]; },
    get nCmds() { return R[RNC]; },
    /** Czy są przyjścia z kroku n + 1 (strona może kroczyć). */
    canStep() { return transfer.has(R[RN] + 1); },
    begin, step, arrived, audit, hash, startLine,
    /** Przełączenie programu ręcznie (klawisz P) — koniec samoczynnych zmian. */
    toggleProgram() {
      if (!divider) return;
      programMode.mode = 'reka';
      divider.setProgram(divider.view.cfg[3] === PROGRAM.KREGI ? PROGRAM.ARKUSZE : PROGRAM.KREGI);
    },
    phaseName() { return PHASE_NAMES[S[STAN.phase]]; },
    gravityRun: () => S[STAN.dsp] === DSP.RUN
  };
}
