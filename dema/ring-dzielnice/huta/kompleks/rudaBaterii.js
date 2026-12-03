// HUTA — BATERIA TRZECH PIECÓW: TRZY STANOWISKA RUDY NA ŻYWO (etap 5b; czysty JS strony — bez three i DOM).
//
// Każde stanowisko liczy się we własnym workerze rudy (`ruda/ruda.worker.js`, tryb kroków na zamówienie) z pełnego opisu
// egzemplarza `stationInitB(i)` (ruda, ziarno, tor taśmy z `via`, pierścień 1 536, pas dokowy ze zgodą z zewnątrz).
// Rytm jak w kompleksie jednego kotła (`kompleks.js`): stanowiska idą L kroków PRZED stroną — krok strony n bierze
// przyjścia z końca taśmy i liczniki z kroku n każdego stanowiska, a rozkazy, które z niego wychodzą, wchodzą na
// stanowisko przed jego krokiem n + L + 1. Przebieg nie zależy od chwili odpowiedzi workerów (strona czeka, gdy przyjść
// jeszcze nie ma) — ten sam w workerach, na wątku strony i w teście (atrapa transportu).
//
// STEROWANIE STANOWISKAMI (`ctl`, cienki interfejs dla modelu baterii): w kroku strony n sterownik (`controller.step(n,
// ctl)`) dostaje
//   take(i, out?)        — ziarna, które w kroku n zeszły z końca taśmy stanowiska i (liczba; cechy do `out`)
//   cn(i, k)             — licznik stanowiska po kroku n (układ `RUN_CN`: kopiec, zapas dostępny, statek, zgłoszenie pasa…)
//   wantsLane(i)         — zgłoszenie pasa (LANE: 1 podejście, 2 odjazd) po kroku n; laneActive(i) — trwający manewr
//   lanePlan(i, kind)    — rezerwacja pasa manewru (wiersze [t0, t1, x0, x1]: czas od początku manewru, x w KOMPLEKSIE)
//   laneStartTime()      — chwila (czas stanowiska), od której liczy się manewr ze zgody wydanej w tym kroku
// i wydaje rozkazy na krok n + L + 1:
//   order(i, t)          — zamówienie wsadu [t] (zasuwy pod kopcem → taśma)
//   hold(i, on)          — zator taśmy (taśma staje, zasuwy nie wypuszczają)
//   grantLane(i)         — zgoda na zgłoszony ruch po pasie
//   fast(i, on)          — tryb szybki stanowiska (rozbieg)
// Model baterii (`createBattery`, równoległy etap) podmienia tylko sterownik (`setController`) — bez zmian tutaj.
// TYMCZASOWY STEROWNIK DEMONSTRACYJNY (`createDemoController`, `?rudy=1` na stronie baterii): statki według stanu kopca
// (sterownik statków stanowiska), arbiter pasa (zgoda, gdy rezerwacja nie nachodzi w czasie × x na przyznane ani na
// wcześniejsze zgłoszenie), zamówienia wsadu co ok. 92–100 s przesunięte w fazie, ziarno z końca taśmy znika w zatoce
// kotła (licznik — komory podłączy montaż całości).
import { RUN_CMD, RUN_CN, SNAP, createRudaHost, snapViews } from '../ruda/ruda.worker.js';
import { LANE, RES_W, SHIP_POSE, SHIP_TUNE, STATE as RS, TUNE as RTUNE, buildShipManeuver, laneReservation } from '../ruda/stanowisko.js';
import { STANOWISKA, shipPathB, stationInitB } from './ukladBaterii.js';
import { KOMPLEKS } from './uklad.js';

const DT = KOMPLEKS.DT;
const RING = 1024;                 // kroki w pierścieniu przyjść i liczników (stanowisko idzie ≤ L + 1 kroków przed stroną)
const RMASK = RING - 1;
const TR_CAP = 1 << 17;            // cechy ziaren w pierścieniu przyjść (wsad 120 t = 15 360 ziaren)
const TR_MASK = TR_CAP - 1;
const CMD_CAP = 64;
const PROF_N = 512;

/** Rozbieg: tyle sekund przed jego końcem stanowiska przechodzą w tryb pełny (ciała w kadrze od pierwszej klatki). */
export const RUDA_PELNY_PRZED = 8;

/** Próbki czasu [ms] (pierścień, ostatnie `n`): mediana, p95, średnia, szczyt. */
export function profStat(arr, n) {
  const m = Math.min(n, arr.length);
  if (!m) return { mediana: 0, p95: 0, srednia: 0, szczyt: 0, probek: 0 };
  const a = Array.from(arr.subarray(0, m)).sort((x, y) => x - y);
  let s = 0;
  for (const v of a) s += v;
  return { mediana: +a[m >> 1].toFixed(3), p95: +a[Math.min(m - 1, Math.floor(m * 0.95))].toFixed(3), srednia: +(s / m).toFixed(3), szczyt: +a[m - 1].toFixed(3), probek: m };
}

/**
 * Stan startowy stanowisk (różne fazy po rozbiegu): S-A — statek przy pirsie (rozładunek trwa ok. 60 s), S-B — statek
 * zgłasza wjazd od razu (podejście ok. 32 s), S-C — wjazd po 25 s (w rozbiegu 45 s jeszcze w manewrze).
 */
export const RUDA_START = Object.freeze([
  Object.freeze({ start: 'dock' }), Object.freeze({ start: 'away', shipDelay: 0 }), Object.freeze({ start: 'away', shipDelay: 25 })
]);
/** Rozbieg strony baterii [s symulacji]. */
export const RUDA_ROZBIEG = 45;

/** Transport „gospodarz na wątku strony” (`?worker=0`, testy): ten sam kod co w workerze, wiadomości bez kopiowania. */
export function localOreTransport() {
  return (i, onMsg) => {
    const h = createRudaHost((m) => onMsg(m));
    return (m) => h.handle(m);
  };
}

/**
 * Trzy (`count`) stanowiska rudy w workerach. `transport(i, onMessage)` → `post(wiadomość, przekazywane)` (domyślnie
 * moduł workera; w teście — atrapa albo gospodarz na wątku), `init(i)` — opis egzemplarza, `sun` — kierunek ku słońcu
 * w układzie stanowiska, `onSnap(i, migawka, q)` — migawka obrazu (przed zwrotem bufora), `onError(tekst)`.
 */
export function createOreStations({
  count = STANOWISKA.length, initOf = (i) => stationInitB(i, RUDA_START[i] || {}), L = KOMPLEKS.L, sun = [-0.6, 0.75, 0.25], transport = null,
  onSnap = null, onPrepare = null, onCommit = null, buffered = true, onError = (t) => { throw new Error(t); }, controller = null
} = {}) {
  const GEN = 1;
  const st = [];
  const waiters = [];
  let readyN = 0;
  let readyResolve = null;
  const ready = new Promise((ok) => { readyResolve = ok; });
  const B = {
    count, L, steps: 0, live: false, acc: 0, alpha: 1, controller, stalls: 0, deferSnaps: false,
    // (K2-P) PODWÓJNY BUFOR OBRAZU RUDY: obraz ma `onPrepare` / `onCommit` (migawka do kopii roboczych / zamiana buforów
    // i wysyłka); `buffered` — migawki przygotowują się w klatkach BEZ końca kroku (`pump(kroków w klatce)`), a w klatce
    // końca kroku zostaje zamiana. Bez `buffered` (A/B w biegu) albo gdy migawka nie zdążyła — przygotowanie i zamiana
    // razem przy odbiorze (jak `onSnap`). Para stanów obrazu zmienia się, jak dotąd, w klatce, w której krok strony się kończy.
    double: !!(onPrepare && onCommit), buffered: !!buffered, prepNext: 0, alphaPrev: 0, alphaInc: 0.25,
    // koszt strony [ms CPU]: odbiór migawek (obraz) na klatkę — próbki (mediana i szczyt w `profile()`); (K2-P) przygotowania
    // migawek przed klatką końca kroku (`prepEarly`), w klatce odbioru (`prepLate`), czas przygotowania (`prep`)
    prof: {
      pump: new Float64Array(PROF_N), pumpN: 0, perSt: Array.from({ length: count }, () => new Float64Array(PROF_N)), perN: new Int32Array(count),
      prep: new Float64Array(PROF_N), prepN: 0, prepEarly: 0, prepLate: 0, prepLive: 0
    }
  };

  for (let i = 0; i < count; i++) {
    const S = {
      i, layout: null, initMs: 0, dx: STANOWISKA[i] ? STANOWISKA[i].dx : 0,
      lastTo: 0, cnRing: new Float64Array(RING * RUN_CN.size), cntRing: new Int32Array(RING), offRing: new Int32Array(RING), tr: new Uint8Array(TR_CAP), trHead: 0,
      cmds: new Float64Array(CMD_CAP * 3), nCmds: 0, arrived: 0, taken: 0,
      oreQ: [], lastSnapStep: -1, snaps: 0, prepQ: null,
      cur: { has: false, t0: 0, t1: 0, dt: 0, step: -1 },
      prevS: new Float64Array(32), curS: new Float64Array(32), lerpS: new Float64Array(32),
      poseP: new Float64Array(SHIP_POSE.size), poseC: new Float64Array(SHIP_POSE.size), poseL: new Float64Array(SHIP_POSE.size),
      post: null, worker: null, plans: [null, null, null]
    };
    const onMsg = (m) => onHost(S, m);
    if (transport) S.post = transport(i, onMsg);
    else {
      S.worker = new Worker(new URL('../ruda/ruda.worker.js', import.meta.url), { type: 'module' });
      S.worker.onmessage = (e) => onMsg(e.data);
      S.worker.onerror = (e) => onError(`Worker rudy ${i}: ${e.message || e}`);
      S.post = (m, tr) => S.worker.postMessage(m, tr || []);
    }
    st.push(S);
  }
  const recycle = (S, buf) => S.post({ type: 'recycle', buf }, [buf]);
  function onHost(S, m) {
    if (m.type === 'arrived') {
      if (m.gen !== GEN) return;
      arrived(S, m);
      while (waiters.length) waiters.shift()();
    } else if (m.type === 'snap') {
      if (m.gen !== GEN || !S.layout) { recycle(S, m.buf); return; }
      const v = snapViews(m.buf, S.layout);
      S.oreQ.push({ v, step: m.step, t1: v.state[RS.time], dt: v.extra[SNAP.stepSim] });
      if (m.step > S.lastSnapStep) S.lastSnapStep = m.step;
      // poza pętlą na żywo (zrzuty, rozbieg) migawka idzie do obrazu od razu i bufor wraca do workera (pula 4 buforów)
      // (deferSnaps — obraz jeszcze nie gotowy: migawki czekają w kolejce, pierwsza niesie całe kraty)
      if (!B.live && !B.deferSnaps) while (S.oreQ.length) takeSnap(S);
      while (waiters.length) waiters.shift()();
    } else if (m.type === 'ready') {
      S.layout = m.layout;
      S.initMs = m.initMs;
      if (++readyN === count) readyResolve();
    } else if (m.type === 'error') onError(`Symulacja rudy ${S.i}: ${m.text}`);
  }
  /** Przyjścia kroków from…to (liczby i cechy ziaren) do pierścienia, liczniki stanowiska po `to` na każdy z tych kroków. */
  function arrived(S, m) {
    let at = 0;
    for (let k = 0; k < m.counts.length; k++) {
      const s = m.from + k;
      const n = m.counts[k];
      const slot = s & RMASK;
      S.cntRing[slot] = n;
      S.offRing[slot] = S.trHead;
      for (let q = 0; q < n; q++) S.tr[(S.trHead + q) & TR_MASK] = m.traits[at + q];
      S.trHead = (S.trHead + n) & TR_MASK;
      at += n;
      S.cnRing.set(m.cn, slot * RUN_CN.size);
      S.arrived += n;
    }
    S.lastTo = m.to;
  }
  const nextEvent = () => new Promise((ok) => waiters.push(ok));

  // ---------------------------------------------------------------------------------------------------------------
  // STEROWANIE STANOWISKAMI (interfejs dla sterownika: demonstracyjnego albo modelu baterii)
  let curN = 0;
  function cmd(S, kind, v) {
    if (S.nCmds >= CMD_CAP) { onError(`stanowisko ${S.i}: za dużo rozkazów w kroku`); return; }
    const o = S.nCmds * 3;
    S.cmds[o] = curN + L + 1; S.cmds[o + 1] = kind; S.cmds[o + 2] = v;
    S.nCmds++;
  }
  const ctl = {
    get count() { return count; },
    /** Bieżący krok strony (n). */
    get step() { return curN; },
    L,
    /** Przesunięcie stanowiska w kompleksie (x osi toru). */
    dx: (i) => st[i].dx,
    order(i, tons) { cmd(st[i], RUN_CMD.ORDER, tons); },
    hold(i, on) { cmd(st[i], RUN_CMD.HOLD, on ? 1 : 0); },
    fast(i, on) { cmd(st[i], RUN_CMD.FAST, on ? 1 : 0); },
    grantLane(i) { cmd(st[i], RUN_CMD.LANE, 1); },
    /** Licznik `RUN_CN` stanowiska po kroku n. */
    cn(i, k) { return st[i].cnRing[(curN & RMASK) * RUN_CN.size + k]; },
    wantsLane(i) { return st[i].cnRing[(curN & RMASK) * RUN_CN.size + RUN_CN.lane]; },
    laneActive(i) { return st[i].cnRing[(curN & RMASK) * RUN_CN.size + RUN_CN.laneActive]; },
    /** Chwila stanowiska [s], od której liczy się manewr ze zgody wydanej w kroku n (początek kroku n + L + 1). */
    laneStartTime() { return (curN + L) * DT; },
    /**
     * Rezerwacja pasa manewru `kind` stanowiska i: { rows: Float64Array [t0, t1, x0, x1]… (czas od początku manewru,
     * x w układzie KOMPLEKSU), n, total } — liczona tu (`buildShipManeuver` + `laneReservation`, te same liczby co
     * `station.lanePlan`), raz na rodzaj.
     */
    lanePlan(i, kind) {
      const S = st[i];
      if (S.plans[kind]) return S.plans[kind];
      const s0 = STANOWISKA[i];
      const path = shipPathB(i);
      const man = buildShipManeuver(kind, s0.geo, path, SHIP_TUNE, kind === LANE.in ? RTUNE.shipLoad : 0);
      const rows = laneReservation(man, s0.geo, path, SHIP_TUNE);
      for (let k = 0; k < rows.length; k += RES_W) { rows[k + 2] += S.dx; rows[k + 3] += S.dx; }
      S.plans[kind] = { rows, n: rows.length / RES_W, total: man.total, legs: man.legs };
      return S.plans[kind];
    },
    /** Ziarna z końca taśmy stanowiska i w kroku n (liczba); `out` (Uint8Array) — ich cechy po kolei. */
    take(i, out = null) {
      const S = st[i];
      const slot = curN & RMASK;
      const n = S.cntRing[slot];
      if (out && n) { const o = S.offRing[slot]; for (let q = 0; q < n && q < out.length; q++) out[q] = S.tr[(o + q) & TR_MASK]; }
      S.taken += n;
      return n;
    }
  };

  // ---------------------------------------------------------------------------------------------------------------
  // Kroki
  /** Nowe stanowiska w workerach (opis egzemplarza `initOf(i)`); gotowe — `ready` (układy migawek). */
  function init() {
    for (const S of st) S.post({ type: 'init', gen: GEN, sun, speed: 1, live: false, run: true, station: initOf(S.i) });
  }
  function flushCmds(S, to, snap) {
    const n = S.nCmds;
    S.post({ type: 'run', gen: GEN, to, cmds: n ? Array.from(S.cmds.subarray(0, n * 3)) : null, snap });
    S.nCmds = 0;
  }
  /** Pierwsze żądanie: krok strony 0 (sterownik bez przyjść) → stanowiska kroczą od 1 do L + 1. */
  function begin() {
    curN = 0;
    B.steps = 0;
    if (B.controller) B.controller.step(0, ctl);
    for (const S of st) flushCmds(S, L + 1, 0);
  }
  /** Czy są przyjścia z kroku n + 1 wszystkich stanowisk. */
  function canStep() {
    const need = B.steps + 1;
    for (const S of st) if (S.lastTo < need) return false;
    return true;
  }
  /** Krok strony n (wymaga `canStep()`): sterownik, rozkazy na krok n + L + 1; `snap` — migawka obrazu (0 / 1 / 2). */
  function step(snap = 0) {
    const n = B.steps + 1;
    B.steps = n;
    curN = n;
    if (n === B.fullAtStep) for (let i = 0; i < count; i++) ctl.fast(i, false);
    if (B.controller) B.controller.step(n, ctl);
    // obraz kroku (np. pył z kominów dmuchaw z liczników stanowisk) — po sterowniku, bez rozkazów
    if (B.afterStep) B.afterStep(n, ctl);
    for (const S of st) flushCmds(S, n + L + 1, snap);
  }
  /**
   * (etap 8) KROK W CZĘŚCIACH (rozkład kroku baterii na klatki — `rozkladKroku.js`): `stepBegin()` — początek kroku strony
   * n = steps + 1 (wymaga `canStep()`): rozkaz trybu pełnego z rozbiegu i przyjścia ze stanowisk do sterownika
   * (`controller.begin`); potem jednostki kroku sterownika (`controller.unit(u)` — woła strona, w kolejnych klatkach);
   * `stepFinish(snap)` — rozkazy sterownika (`controller.finish`), obraz kroku (`afterStep`), wysyłka rozkazów do stanowisk
   * na krok n + L + 1 i KONIEC kroku (`steps = n` — dopiero teraz obraz rudy bierze migawki kroku n + L). Ten sam przebieg co
   * `step(snap)` (te same rozkazy w tej samej kolejności).
   */
  function stepBegin() {
    const n = B.steps + 1;
    curN = n;
    B.pending = n;
    if (n === B.fullAtStep) for (let i = 0; i < count; i++) ctl.fast(i, false);
    if (B.controller) B.controller.begin(n, ctl);
  }
  function stepFinish(snap = 0) {
    const n = B.pending;
    if (!(n > 0)) throw new Error('rudaBaterii: stepFinish bez stepBegin');
    curN = n;
    if (B.controller) B.controller.finish(n, ctl);
    if (B.afterStep) B.afterStep(n, ctl);
    for (const S of st) flushCmds(S, n + L + 1, snap);
    B.steps = n;
    B.pending = 0;
  }
  /**
   * `n` kroków bez zegara ściany (zrzuty, rozbieg): czeka na przyjścia; migawki z ostatnich `tail` kroków, na końcu
   * migawka bieżącego stanu każdego stanowiska (`snapnow`) — obraz dochodzi do kroku n + L + 1.
   */
  async function stepN(nSteps, tail = 30, onBatch = null) {
    let done = 0;
    while (done < nSteps) {
      if (!canStep()) { B.stalls++; await nextEvent(); continue; }
      step(nSteps - done <= tail ? 2 : 0);
      done++;
      if (done % 240 === 0) { if (onBatch) onBatch(done); await new Promise((ok) => setTimeout(ok, 0)); }
    }
    if (tail > 0) {
      const want = B.steps + L + 1;
      for (const S of st) S.post({ type: 'snapnow', gen: GEN });
      for (let g = 0; g < 4000 && st.some((S) => S.lastSnapStep < want); g++) await nextEvent();
    }
    return done;
  }
  /**
   * ROZBIEG pod kurtyną: `seconds` s symulacji od kroku 0 (stanowiska w trybie szybkim z opisu egzemplarza), ostatnie
   * `RUDA_PELNY_PRZED` s w trybie pełnym (ciała), migawki z ostatnich L + 2 kroków.
   */
  async function runUp(seconds, onBatch = null) {
    const total = Math.max(1, Math.round(seconds / DT));
    B.fullAtStep = Math.max(1, total - Math.round(RUDA_PELNY_PRZED / DT));
    begin();
    const t0 = performance.now();
    await stepN(total, L + 2, onBatch);
    B.runUpMs = performance.now() - t0;
    return total;
  }
  /** Na żywo: `simDt` s symulacji w krokach 1/60 s (najwyżej 8 na klatkę); migawka po każdym kroku. */
  function advance(simDt) {
    B.acc += simDt;
    let n = 0;
    while (B.acc >= DT && n < 8) {
      if (!canStep()) { B.stalls++; break; }
      step(2);
      B.acc -= DT;
      n++;
    }
    if (B.acc > 8 * DT) B.acc = 8 * DT;
    B.alpha = Math.min(1, B.acc / DT);
    return n;
  }

  /** Migawka stanowiska → stan maszyn (poprzedni / bieżący), poza statku, obraz (`onSnap`); bufor wraca do workera. */
  function takeSnap(S) {
    const q = S.oreQ.shift();
    const v = q.v;
    const t0 = performance.now();
    if (!S.cur.has) { S.prevS.set(v.state); if (v.ship) S.poseP.set(v.ship); } else { S.prevS.set(S.curS); S.poseP.set(S.poseC); }
    S.curS.set(v.state);
    if (v.ship) S.poseC.set(v.ship);
    // statek, który dopiero wjeżdża (niewidoczny → widoczny) albo zaczyna nowy manewr: bez przenikania z dawnej pozy
    if (v.ship && S.poseP[SHIP_POSE.visible] === 0 && S.poseC[SHIP_POSE.visible] !== 0) S.poseP.set(S.poseC);
    if (B.double) {
      // (K2-P) migawka przygotowana wcześniej — sama zamiana buforów; inaczej przygotowanie i zamiana teraz
      if (S.prepQ === q) S.prepQ = null;
      else {
        if (B.live) B.prof.prepLate++;
        prepareOne(S, q);
      }
      onCommit(S.i, v, q);
    } else if (onSnap) onSnap(S.i, v, q);
    S.cur.has = true;
    S.cur.t1 = q.t1;
    S.cur.dt = q.dt;
    S.cur.t0 = q.t1 - q.dt;
    S.cur.step = q.step;
    S.snaps++;
    recycle(S, v.buf);
    const ms = performance.now() - t0;
    const k = B.prof.perN[S.i]++ % PROF_N;
    B.prof.perSt[S.i][k] = ms;
    return ms;
  }
  /**
   * Obraz w kroku stanowiska n + L (n — krok strony; na żywo — migawka kroku n + L + 1 czeka na następny krok strony),
   * ułamek kroku `alpha`; poza pętlą na żywo — najnowsza migawka. Stan maszyn i poza statku przenikane (`lerpS`, `poseL`).
   */
  /** (K2-P) Migawka `q` stanowiska S do kopii roboczych obrazu (bez zmiany obrazu). */
  function prepareOne(S, q) {
    const t0 = performance.now();
    onPrepare(S.i, q.v, q);
    B.prof.prep[B.prof.prepN++ % PROF_N] = performance.now() - t0;
  }
  /**
   * (K2-P) PRZYGOTOWANIE MIGAWEK PRZED KLATKĄ KOŃCA KROKU (tylko w klatce, w której żaden krok się nie skończył): pierwsza
   * oczekująca migawka stanowiska (jeszcze nie do obrazu — krok > n + L) → kopie robocze obrazu. Jedno stanowisko na klatkę
   * (po kolei), wszystkie zaległe w klatce, po której (przy tym samym przyroście ułamka kroku `inc`) krok się skończy.
   */
  function prepareAhead(D, inc) {
    let todo = 0;
    for (const S of st) if (S.cur.has && S.oreQ.length && S.prepQ !== S.oreQ[0] && S.oreQ[0].step > D) todo++;
    if (!todo) return 0;
    const all = B.alpha + inc >= 0.999;
    let done = 0;
    for (let k = 0; k < count && (all || done === 0); k++) {
      const S = st[(B.prepNext + k) % count];
      if (!S.cur.has || !S.oreQ.length) continue;
      const q = S.oreQ[0];
      if (S.prepQ === q || q.step <= D) continue;
      prepareOne(S, q);
      S.prepQ = q;
      B.prof.prepEarly++;
      done++;
      if (!all) B.prepNext = (S.i + 1) % count;
    }
    return done;
  }
  /**
   * Obraz klatki (`pump`): migawki kroków ≤ n + L do obrazu; (K2-P) `stepsFrame` — liczba kroków strony skończonych w tej
   * klatce (0 — klatka przed końcem kroku: tu przygotowują się migawki następnego kroku; −1 — nieznana: bez przygotowania).
   */
  function pump(stepsFrame = -1) {
    const t0 = performance.now();
    const D = B.live ? B.steps + L : Infinity;
    for (const S of st) {
      while (S.oreQ.length && (S.oreQ[0].step <= D || !S.cur.has)) takeSnap(S);
      const a = B.live && S.cur.step === D ? B.alpha : 1;
      S.alpha = a;
      for (let k = 0; k < 32; k++) S.lerpS[k] = S.prevS[k] + (S.curS[k] - S.prevS[k]) * a;
      for (let k = 0; k < SHIP_POSE.size; k++) S.poseL[k] = S.poseP[k] + (S.poseC[k] - S.poseP[k]) * a;
      // pola stanu (etap, stan, widoczność) bez przenikania
      S.poseL[SHIP_POSE.state] = S.poseC[SHIP_POSE.state];
      S.poseL[SHIP_POSE.leg] = S.poseC[SHIP_POSE.leg];
      S.poseL[SHIP_POSE.visible] = S.poseC[SHIP_POSE.visible];
    }
    // przyrost ułamka kroku na klatkę (w klatce bez końca kroku: różnica ułamków dwóch kolejnych klatek)
    if (stepsFrame === 0 && B.alpha > B.alphaPrev) B.alphaInc = B.alpha - B.alphaPrev;
    B.alphaPrev = B.alpha;
    if (B.double && B.buffered && B.live && stepsFrame === 0) prepareAhead(D, B.alphaInc);
    const ms = performance.now() - t0;
    B.prof.pump[B.prof.pumpN++ % PROF_N] = ms;
    return ms;
  }
  /** Mediana i szczyt próbek [ms] (ostatnie 512). */
  function profile() {
    const P = B.prof;
    return {
      pump: profStat(P.pump, P.pumpN), migawka: st.map((S) => profStat(P.perSt[S.i], P.perN[S.i])), zatrzymania: B.stalls,
      bufor: B.double ? { wlaczony: B.buffered, przygotowanie: profStat(P.prep, P.prepN), wczesniej: P.prepEarly, przyOdbiorze: P.prepLate } : null
    };
  }
  function profReset() { B.prof.pumpN = 0; B.prof.perN.fill(0); B.prof.prepN = 0; B.prof.prepEarly = 0; B.prof.prepLate = 0; B.stalls = 0; }
  /** (K2-P, A/B w biegu) Przygotowanie migawek przed klatką końca kroku włączone / wyłączone (obraz ten sam). */
  function setBuffered(on) { B.buffered = !!on; return B.double && B.buffered; }

  /** Stan stanowisk (panel, harness): liczniki po ostatnim przyjściu, statek, etap manewru, przyjścia, kroki. */
  function stations() {
    return st.map((S) => {
      const c = S.cnRing.subarray((S.lastTo & RMASK) * RUN_CN.size, (S.lastTo & RMASK) * RUN_CN.size + RUN_CN.size);
      return {
        i: S.i, krok: S.lastTo, czas: +(c[RUN_CN.time] || 0).toFixed(2), kopiecT: +(c[RUN_CN.bunker] / 128).toFixed(1), dostepneT: +(c[RUN_CN.live] / 128).toFixed(1),
        ladowniaT: +((c[RUN_CN.hold] + c[RUN_CN.suction]) / 128).toFixed(1), tasmaT: +(c[RUN_CN.belt] / 128).toFixed(1), statek: c[RUN_CN.ship] | 0,
        pas: c[RUN_CN.lane] | 0, manewr: c[RUN_CN.laneActive] | 0, etap: c[RUN_CN.leg] | 0, rejsy: c[RUN_CN.trips] | 0, czekanieMax: +(c[RUN_CN.laneWaitMax] || 0).toFixed(2),
        bilans: c[RUN_CN.bal] | 0, przyjscia: S.arrived, odebrane: S.taken, migawki: S.snaps, poza: [+S.poseL[0].toFixed(1), +S.poseL[1].toFixed(1), +S.poseL[2].toFixed(4)]
      };
    });
  }

  function dispose() { for (const S of st) if (S.worker) S.worker.terminate(); }

  Object.assign(B, {
    st, ctl, ready, init, begin, canStep, step, stepBegin, stepFinish, stepN, runUp, advance, pump, takeSnap, stations, profile, profReset, setBuffered, dispose, fullAtStep: -1, runUpMs: 0, pending: 0,
    setController(c) { B.controller = c; },
    nextEvent
  });
  return B;
}

// ---------------------------------------------------------------------------------------------------------------------
// (etap 6) ZDARZENIA BATERII NA STRONIE: kolejka narastająco numerowanych zdarzeń (zrzut, warga, gotowość, zamówienie,
// zmiana metalu na linii, obrót statku, statek przy pirsie) i warunek `until` strony

/** Kolejka zdarzeń: `push({ t, e, … })` nadaje numer `n` (rosnący), `since(n, match)` — pierwsze nowsze pasujące. */
export function createEventLog(cap = 400) {
  const L = {
    list: [], n: 0,
    push(o) { o.n = ++L.n; L.list.push(o); if (L.list.length > cap) L.list.shift(); return o; },
    since(n, match) { for (const e of L.list) if (e.n > n && match(e)) return e; return null; },
    after(n) { return L.list.filter((e) => e.n > n); }
  };
  return L;
}
/**
 * Warunek `until` strony: 'rodzaj[:kto]' ('zrzut:K-P', 'zmiana-metalu', 'zmiana-metalu:glin', 'statek-obrot:S-B', 'warga',
 * 'gotowy:K-S') → funkcja zdarzenia; `kto` — kocioł, stanowisko, metal docelowy albo metal zrzutu. Funkcja — bez zmian.
 */
export function eventMatcher(cond) {
  if (typeof cond === 'function') return cond;
  const [e, who] = String(cond).split(':');
  return (ev) => ev.e === e && (!who || ev.kociol === who || ev.stanowisko === who || ev.na === who || ev.metal === who);
}

// ---------------------------------------------------------------------------------------------------------------------
// TYMCZASOWY STEROWNIK DEMONSTRACYJNY

/** Zamówienia wsadu demonstracyjnego sterownika: pierwsze [s], okres [s] i wsad [t] na stanowisko (S-A, S-B, S-C). */
export const DEMO_ZAMOWIENIA = Object.freeze({ first: Object.freeze([4, 12, 20]), period: Object.freeze([96, 92, 100]), tons: 120 });

/**
 * ARBITER PASA: zgłoszenia w kolejności; zgoda, gdy rezerwacja (od początku manewru w kroku n + L + 1, x w kompleksie)
 * nie nachodzi w czasie × x na żadną przyznaną ani na rezerwację wcześniejszego czekającego zgłoszenia (późniejsze nie
 * wyprzedza wcześniejszego, któremu by przeszkodziło). Rezerwacje przyznane — Float64Array [t0, t1, x0, x1] w czasie
 * stanowisk (wspólnym: stanowiska kroczą razem od zera).
 */
export function createLaneArbiter({ count = 3, L = KOMPLEKS.L } = {}) {
  const queue = [];                          // { i, kind, since }
  const granted = [];                        // { i, kind, rows, t1 }
  const pendingUntil = new Int32Array(count);
  const log = [];
  const overlaps = (a, b) => {
    for (let p = 0; p < a.length; p += RES_W) {
      for (let q = 0; q < b.length; q += RES_W) {
        if (a[p] < b[q + 1] && b[q] < a[p + 1] && a[p + 2] < b[q + 3] && b[q + 2] < a[p + 3]) return true;
      }
    }
    return false;
  };
  const shifted = (rows, t) => { const r = Float64Array.from(rows); for (let k = 0; k < r.length; k += RES_W) { r[k] += t; r[k + 1] += t; } return r; };
  function step(n, ctl) {
    const now = n * DT;
    for (let g = granted.length - 1; g >= 0; g--) if (granted[g].t1 < now) granted.splice(g, 1);
    for (let i = 0; i < count; i++) {
      const w = ctl.wantsLane(i);
      const qi = queue.findIndex((q) => q.i === i);
      if (n < pendingUntil[i]) continue;                         // zgoda wydana, stanowisko jeszcze jej nie wzięło
      if (w !== LANE.none && qi < 0) queue.push({ i, kind: w, since: n });
      else if (w === LANE.none && qi >= 0) queue.splice(qi, 1);
    }
    if (!queue.length) return;
    const t0 = ctl.laneStartTime();
    const blocking = [];
    for (let k = 0; k < queue.length; k++) {
      const q = queue[k];
      const rows = shifted(ctl.lanePlan(q.i, q.kind).rows, t0);
      let free = true;
      for (const g of granted) if (overlaps(rows, g.rows)) { free = false; break; }
      if (free) for (const b of blocking) if (overlaps(rows, b)) { free = false; break; }
      if (!free) { blocking.push(rows); continue; }
      ctl.grantLane(q.i);
      let t1 = 0;
      for (let p = 0; p < rows.length; p += RES_W) if (rows[p + 1] > t1) t1 = rows[p + 1];
      granted.push({ i: q.i, kind: q.kind, rows, t1 });
      pendingUntil[q.i] = n + L + 2;
      log.push([n, q.i, q.kind, n - q.since]);
      if (log.length > 256) log.shift();
      queue.splice(k, 1);
      k--;
    }
  }
  return { step, queue, granted, log, overlaps };
}

/**
 * Sterownik demonstracyjny (do czasu modelu baterii): ziarno z końca taśmy znika w zatoce kotła (licznik), zamówienia
 * wsadu co `period` s od `first` s (przesunięte w fazie), arbiter pasa. Statki według stanu kopca robi sterownik statków
 * stanowiska (`autoShips`: statek zgłasza wjazd, gdy zasiek ma miejsce).
 */
export function createDemoController({ count = 3, L = KOMPLEKS.L, orders = DEMO_ZAMOWIENIA } = {}) {
  const arbiter = createLaneArbiter({ count, L });
  const next = Float64Array.from(orders.first.slice(0, count));
  const C = {
    arbiter, zatoka: new Float64Array(count), zamowienia: new Int32Array(count), zamowioneT: new Float64Array(count),
    step(n, ctl) {
      const t = n * DT;
      for (let i = 0; i < count; i++) {
        C.zatoka[i] += ctl.take(i);
        if (t >= next[i]) {
          ctl.order(i, orders.tons);
          C.zamowienia[i]++;
          C.zamowioneT[i] += orders.tons;
          next[i] += orders.period[i];
        }
      }
      arbiter.step(n, ctl);
    }
  };
  return C;
}
