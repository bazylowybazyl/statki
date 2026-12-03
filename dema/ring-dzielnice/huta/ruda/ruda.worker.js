// HUTA — fizyczna ruda: SYMULACJA W WĄTKU ROBOCZYM (Web Worker modułowy) i format migawki dla obrazu.
//
// Ten sam kod gospodarza symulacji działa w dwóch miejscach:
//   • w workerze (`new Worker(new URL('./ruda.worker.js', import.meta.url), { type: 'module' })`) — plik sam podpina
//     `onmessage`, gdy wykryje zakres workera;
//   • na wątku strony (`createRudaHost(post)`, awaryjnie: ?worker=0) — te same wiadomości, bez kopiowania.
//
// MIGAWKA to jeden ArrayBuffer o stałym układzie (`snapLayout`): stan maszyn i liczniki (Float64), rekordy ruchomych
// ziaren 12 × f32 (ciała ładowni | ciała zasieku | rura w oknach | taśma), zdarzenia pyłu 5 × f32, zmienione kolumny
// obu krat (indeksy Int32 + rekordy 8 × u32). `station.snapshot()` pisze WPROST do widoków tego bufora; bufor idzie
// do strony przez przekazanie własności (bez kopii) i wraca wiadomością `recycle` — pula 4 buforów jest też hamulcem:
// gdy strona nie odbiera (karta w tle), worker nie ma bufora i nie kroczy.
//
// Wiadomości do gospodarza:
//   { type: 'init', gen, ore, seed, sun: [x, y, z], speed, live }   nowe stanowisko (rozbieg ~1 s), potem migawka t = 0
//   { type: 'speed', value }   tempo (0 = pauza);   { type: 'live', on }   kroki w czasie rzeczywistym
//   { type: 'advance', id, seconds, tail }   kroki „ile fabryka dała” (zrzuty): migawki tylko z ostatnich `tail` kroków
//   { type: 'recycle', buf }   zwrot bufora migawki
// Wiadomości od gospodarza:
//   { type: 'ready', gen, layout, ore, initMs }   { type: 'snap', gen, buf }   { type: 'advanced', id, steps, ms }
//
// Krok na żywo: co 1/60 s czasu ściany `station.step(tempo / 60)` (tempo ≥ 1) albo co (1/60) / tempo s krok 1/60 s
// (zwolnienie) — rekord ziarna niesie pozycję z początku i z końca TEGO kroku, obraz interpoluje między nimi.
//
// TRYB KROKÓW NA ZAMÓWIENIE (kompleks huty, `huta/kompleks/`): `init` z `run: true` i `station` (opcje stanowiska:
// `tail` — przedłużenie taśmy, `outlet`, `autoFurnace`, `fast`, `beltCells`, `beltTrueHeight`) — worker nie kroczy sam. Strona wysyła
//   { type: 'run', gen, to, cmds: [krok, rodzaj, wartość, …], snap: 0 | 1 | 2 }
// — stanowisko kroczy po 1/60 s do kroku `to`; rozkazy (`RUN_CMD`: zamówienie wsadu [t], zator, tryb szybki)
// wchodzą PRZED krokiem o swoim numerze; po każdym kroku koniec taśmy oddaje ziarna (`drainOutlet`). Odpowiedź
//   { type: 'arrived', gen, from, to, counts: Int32Array (ziarna na krok), traits: Uint8Array (cechy po kolei), cn }
// (`cn` — liczniki stanowiska po kroku `to`, układ `RUN_CN`). Migawki obrazu: snap 0 — żadnej, 1 — po ostatnim kroku,
// 2 — po każdym (`snap` niesie numer kroku `step`). Ten sam przebieg w workerze i na wątku strony (rozkazy z numerem
// kroku, krok stały) — powtarzalność z ziarna.
//
// BATERIA PIECÓW (etap 5a): `station` niesie PEŁNY opis egzemplarza (`stationOptionsFrom`): ruda (`ore` — id albo
// indeks; ma pierwszeństwo przed `m.ore`), ziarno (`seed`), Z0 geometrii, tor taśmy z `tail.via`, `beltCells`, pas
// dokowy (`shipPath`, `laneGrant: 'external'`) i przesunięcie stanowiska w kompleksie `dx` (tylko dla strony — symulacja
// liczy w układzie stanowiska). Rozkaz `RUN_CMD.LANE` — zgoda sterownika baterii na zgłoszony ruch po pasie (przed
// krokiem o swoim numerze); `arrived.cn` niesie zgłoszenie (`RUN_CN.lane`), trwający manewr i etap. Poza statku w
// migawce: sekcja `ship` (SHIP_POSE) na końcu bufora — układ wcześniejszych sekcji bez zmian.
import { COUNTER, SHIP_POSE, STATE, createOreStation } from './stanowisko.js';
import { createStationGeometry } from './geometria.js';

/** Rodzaje rozkazów trybu `run` (LANE — zgoda na ruch po pasie dokowym, wartość bez znaczenia). */
export const RUN_CMD = Object.freeze({ ORDER: 0, HOLD: 1, FAST: 2, LANE: 3 });
/** Układ liczników w odpowiedzi `arrived` (ziarna; `want` — zamówione niewypuszczone, `dry` — zasuwy suche [s]). */
export const RUN_CN = Object.freeze({
  loaded: 0, hold: 1, suction: 2, pipe: 3, air: 4, bunker: 5, belt: 6, furnace: 7, taken: 8, live: 9, want: 10,
  jam: 11, dry: 12, ship: 13, time: 14, fast: 15,
  /** bilans ziaren stanowiska z jego pul (`balance()`: weszło − (jest + wydane)) — ma być 0 */
  bal: 16, trips: 17,
  /** wydane przed pierwszym krokiem (rozbieg stanowiska: krater po jednym wsadzie trafił do dawnej galerii) */
  taken0: 18,
  /** (bateria) zgłoszenie pasa (LANE), trwający manewr (LANE), etap manewru (SHIP_LEG), najdłuższe czekanie na zgodę [s] */
  lane: 19, laneActive: 20, leg: 21, laneWaitMax: 22,
  size: 23
});

/**
 * Opcje `createOreStation` z opisu egzemplarza `so` (wiadomość `init`, pole `station`) i rudy `ore` z wiadomości.
 * Bez opisu — stanowisko dema rudy.
 */
export function stationOptionsFrom(so, ore, seed) {
  if (!so) return { ore: ore | 0, seed: seed === undefined ? 7 : seed };
  const geo = so.tail || so.Z0 !== undefined ? createStationGeometry({ ...(so.Z0 !== undefined ? { Z0: so.Z0 } : {}), ...(so.tail ? { tail: so.tail } : {}) }) : undefined;
  return {
    ore: so.ore !== undefined ? so.ore : ore | 0, seed: so.seed !== undefined ? so.seed : seed === undefined ? 7 : seed,
    geometry: geo,
    outlet: !!so.outlet, autoFurnace: so.autoFurnace, autoShips: so.autoShips, fast: !!so.fast, tune: so.tune || undefined,
    beltCells: so.beltCells, beltTrueHeight: !!so.beltTrueHeight,
    ...(so.shipPath ? { shipPath: so.shipPath, laneGrant: so.laneGrant || 'auto' } : {}),
    ...(so.start ? { start: so.start } : {}), ...(so.shipDelay !== undefined ? { shipDelay: so.shipDelay } : {})
  };
}

/**
 * Układ nagłówka migawki (indeksy Float64): stan 0…31 (STATE), liczniki 32…47 (COUNTER), dodatki od 48.
 * JEDEN WORKER = JEDNO STANOWISKO: strona przy zmianie rudy kończy worker i tworzy nowy. Drugie stanowisko w tym samym
 * izolacie V8 alokuje w kroku (ok. 70 B na krok — domknięcia przestają być „jedyne”), pierwsze nie alokuje wcale.
 */
export const SNAP = Object.freeze({
  state: 0, counters: 32, extra: 48, headWords: 64,
  // dodatki (indeksy w `extra`)
  nHold: 0, nBunker: 1, nPipe: 2, nBelt: 3, nEvents: 4, holdAll: 5, holdCount: 6, bunkerAll: 7, bunkerCount: 8,
  stepSim: 9, stepMs: 10, snapMs: 11, seq: 12, gen: 13, speed: 14, bodiesPeak: 15
});

/** Układ bufora migawki z pojemności stanowiska (bajty; każda sekcja wyrównana do 8). */
export function snapLayout(probe) {
  const L = { head: 0 };
  let o = SNAP.headWords * 8;
  const put = (name, bytes) => { L[name] = o; o += (bytes + 7) & ~7; };
  L.movingLen = probe.moving.length;
  L.eventsLen = probe.events.length;
  L.holdN = probe.hold.cols.length;
  L.bunkerN = probe.bunker.cols.length;
  put('moving', L.movingLen * 4);
  put('events', L.eventsLen * 4);
  put('holdCols', L.holdN * 4);
  put('holdRec', probe.hold.rec.length * 4);
  put('bunkerCols', L.bunkerN * 4);
  put('bunkerRec', probe.bunker.rec.length * 4);
  L.holdRecLen = probe.hold.rec.length;
  L.bunkerRecLen = probe.bunker.rec.length;
  // (bateria) poza statku — na końcu: sekcje wcześniejsze bez zmian
  put('ship', SHIP_POSE.size * 8);
  L.bytes = o;
  return L;
}

/** Widoki migawki na buforze (ten sam kształt co `station.createSnapshot()` + `extra`). */
export function snapViews(buf, L) {
  return {
    buf,
    state: new Float64Array(buf, SNAP.state * 8, 32),
    counters: new Float64Array(buf, SNAP.counters * 8, 16),
    extra: new Float64Array(buf, SNAP.extra * 8, 16),
    moving: new Float32Array(buf, L.moving, L.movingLen),
    nHold: 0, nBunker: 0, nPipe: 0, nBelt: 0,
    events: new Float32Array(buf, L.events, L.eventsLen), nEvents: 0,
    // `recF` — te same bajty rekordów jako f32 (słowo 7 rekordu to wysokość ziarna)
    hold: { all: false, count: 0, cols: new Int32Array(buf, L.holdCols, L.holdN), rec: new Uint32Array(buf, L.holdRec, L.holdRecLen), recF: new Float32Array(buf, L.holdRec, L.holdRecLen) },
    bunker: { all: false, count: 0, cols: new Int32Array(buf, L.bunkerCols, L.bunkerN), rec: new Uint32Array(buf, L.bunkerRec, L.bunkerRecLen), recF: new Float32Array(buf, L.bunkerRec, L.bunkerRecLen) },
    /** (bateria) poza statku (SHIP_POSE): położenie, kurs, prędkości, etap manewru, widoczność */
    ship: L.ship !== undefined ? new Float64Array(buf, L.ship, SHIP_POSE.size) : null
  };
}

const POOL = 4;
const now = () => performance.now();

/**
 * Gospodarz symulacji: `post(wiadomość, przekazywane)` wysyła do strony; zwraca `{ handle(wiadomość) }`.
 */
export function createRudaHost(post) {
  let st = null;
  let layout = null;
  let gen = 0;
  let seq = 0;
  let speed = 1;
  let live = false;
  let busy = false;                 // trwa `advance`
  let nextDue = 0;
  let timer = null;
  const pool = [];
  const waiters = [];
  const scratch = new Float32Array(256 * 5);
  // tryb kroków na zamówienie (kompleks)
  let runMode = false;
  let stepNo = 0;
  let taken0 = 0;
  const runQ = [];
  const arrTr = new Uint8Array(1 << 16);
  let arrN = 0;
  let arrFrom = 0;
  const arrCounts = [];
  const SHIP_CODE = { away: 0, approach: 1, dock: 2, depart: 3 };

  function emit(stepSim, stepMs) {
    const buf = pool.pop();
    const snap = snapViews(buf, layout);
    const t0 = now();
    st.snapshot(snap, true);
    const x = snap.extra;
    x[SNAP.nHold] = snap.nHold; x[SNAP.nBunker] = snap.nBunker; x[SNAP.nPipe] = snap.nPipe; x[SNAP.nBelt] = snap.nBelt;
    x[SNAP.nEvents] = snap.nEvents;
    x[SNAP.holdAll] = snap.hold.all ? 1 : 0; x[SNAP.holdCount] = snap.hold.count;
    x[SNAP.bunkerAll] = snap.bunker.all ? 1 : 0; x[SNAP.bunkerCount] = snap.bunker.count;
    x[SNAP.stepSim] = stepSim; x[SNAP.stepMs] = stepMs; x[SNAP.snapMs] = now() - t0;
    x[SNAP.seq] = seq++; x[SNAP.gen] = gen; x[SNAP.speed] = speed;
    x[SNAP.bodiesPeak] = st.bodies.bunker.peak;
    post({ type: 'snap', gen, buf, step: stepNo }, [buf]);
  }

  /** Liczniki stanowiska dla odpowiedzi `arrived` (układ RUN_CN). */
  function runCounters() {
    const c = st.counters();
    const o = new Float64Array(RUN_CN.size);
    o[RUN_CN.loaded] = c.loaded; o[RUN_CN.hold] = c.hold; o[RUN_CN.suction] = c.suction; o[RUN_CN.pipe] = c.pipe;
    o[RUN_CN.air] = c.air; o[RUN_CN.bunker] = c.bunker; o[RUN_CN.belt] = c.belt; o[RUN_CN.furnace] = c.furnace;
    o[RUN_CN.taken] = c.taken; o[RUN_CN.live] = c.live; o[RUN_CN.want] = st.want; o[RUN_CN.jam] = st.hold ? 1 : 0;
    o[RUN_CN.dry] = st.gatesDry; o[RUN_CN.ship] = SHIP_CODE[st.shipState]; o[RUN_CN.time] = st.time; o[RUN_CN.fast] = st.fast ? 1 : 0;
    o[RUN_CN.bal] = st.balance(); o[RUN_CN.trips] = st.state().ship.trips; o[RUN_CN.taken0] = taken0;
    o[RUN_CN.lane] = st.wantsLane; o[RUN_CN.laneActive] = st.laneActive; o[RUN_CN.leg] = st.state().ship.leg; o[RUN_CN.laneWaitMax] = st.laneWait.max;
    return o;
  }
  /** Kroki na zamówienie: kolejka wiadomości `run` po kolei; czeka tylko na bufor migawki (zwrot ze strony). */
  function pumpRuns() {
    while (runQ.length) {
      const m = runQ[0];
      if ((m.gen | 0) !== gen || !st) { runQ.shift(); continue; }
      if (m.snapNow) {
        if (pool.length === 0) { waiters.push(pumpRuns); return; }
        emit(0, 0);
        runQ.shift();
        continue;
      }
      if (m.from === undefined) { m.from = stepNo + 1; arrN = 0; arrCounts.length = 0; arrFrom = m.from; }
      while (stepNo < m.to) {
        const s = stepNo + 1;
        const wantSnap = m.snap === 2 || (m.snap === 1 && s === m.to);
        if (wantSnap && pool.length === 0) { waiters.push(pumpRuns); return; }
        const cmds = m.cmds;
        if (cmds) {
          for (let i = 0; i + 2 < cmds.length; i += 3) {
            if (cmds[i] !== s) continue;
            const kind = cmds[i + 1];
            const v = cmds[i + 2];
            if (kind === RUN_CMD.ORDER) st.order(v);
            else if (kind === RUN_CMD.HOLD) st.setHold(v > 0);
            else if (kind === RUN_CMD.FAST) st.setFast(v > 0);
            else if (kind === RUN_CMD.LANE) st.grantLane();
          }
        }
        const t0 = now();
        st.step(1 / 60);
        const ms = now() - t0;
        const k = st.drainOutlet(arrTr, arrTr.length - arrN, arrN);
        arrN += k;
        arrCounts.push(k);
        stepNo = s;
        if (wantSnap) emit(1 / 60, ms); else st.drainEvents(scratch);
      }
      runQ.shift();
      post({ type: 'arrived', gen, from: arrFrom, to: m.to, counts: Int32Array.from(arrCounts), traits: arrTr.slice(0, arrN), cn: runCounters() });
    }
  }

  function stepOnce(simDt) {
    const t0 = now();
    st.step(simDt);
    return now() - t0;
  }

  function tick() {
    timer = null;
    if (st && live && !busy && speed > 0) {
      const t = now();
      const stepSim = speed >= 1 ? speed / 60 : 1 / 60;
      const stepReal = (stepSim / speed) * 1000;
      let guard = 0;
      while (t >= nextDue && pool.length > 0 && guard < 2) {
        emit(stepSim, stepOnce(stepSim));
        nextDue += stepReal;
        guard++;
      }
      if (t - nextDue > 120) nextDue = t;          // zaległość (karta w tle, brak buforów) przepada
    }
    schedule();
  }
  function schedule() {
    if (timer === null && st && live) timer = setTimeout(tick, 2);
  }

  function init(m) {
    if (timer !== null) { clearTimeout(timer); timer = null; }
    const t0 = now();
    // (kompleks) opcje stanowiska: przedłużenie taśmy, wylot, sterowniki, tryb szybki — bez nich stanowisko dema rudy;
    // (bateria) pełny opis egzemplarza: ruda, ziarno, Z0, tor taśmy, pierścień, pas dokowy (`stationOptionsFrom`)
    st = createOreStation(stationOptionsFrom(m.station || null, m.ore, m.seed));
    if (m.sun) st.setSun(m.sun[0], m.sun[1], m.sun[2]);
    if (!layout) {
      layout = snapLayout(st.createSnapshot());
      for (let i = 0; i < POOL; i++) pool.push(new ArrayBuffer(layout.bytes));
    }
    gen = m.gen | 0;
    seq = 0;
    speed = m.speed === undefined ? 1 : +m.speed;
    runMode = !!m.run;
    stepNo = 0;
    taken0 = st.counters().taken;
    runQ.length = 0;
    live = runMode ? false : !!m.live;
    busy = false;
    post({ type: 'ready', gen, layout, ore: st.ore.index, initMs: now() - t0 });
    waitBuffer().then(() => { if ((m.gen | 0) === gen) { emit(0, 0); nextDue = now(); schedule(); } });
  }

  function waitBuffer() {
    if (pool.length > 0) return Promise.resolve();
    return new Promise((ok) => waiters.push(ok));
  }

  async function advance(m) {
    if (!st) return;
    const myGen = gen;
    busy = true;
    const steps = Math.max(0, Math.round(m.seconds * 60));
    const tail = Math.min(steps, m.tail === undefined ? 120 : m.tail | 0);
    const t0 = now();
    let sum = 0;
    let worst = 0;
    for (let i = 0; i < steps - tail; i++) {
      const ms = stepOnce(1 / 60);
      sum += ms;
      if (ms > worst) worst = ms;
      st.drainEvents(scratch);                    // pył sprzed ogona nie doczeka zrzutu
    }
    for (let i = 0; i < tail && myGen === gen; i++) {
      await waitBuffer();
      const ms = stepOnce(1 / 60);
      sum += ms;
      if (ms > worst) worst = ms;
      emit(1 / 60, ms);
    }
    if (steps === 0 && myGen === gen) { await waitBuffer(); emit(0, 0); }
    busy = false;
    nextDue = now();
    post({ type: 'advanced', id: m.id, gen: myGen, steps, ms: now() - t0, stepMs: steps ? sum / steps : 0, stepMax: worst });
  }

  function handle(m) {
    switch (m.type) {
      case 'init': init(m); break;
      case 'run': runQ.push(m); if (runQ.length === 1) pumpRuns(); break;
      // (kompleks) migawka bieżącego stanu bez kroku — po kolejce `run` (obraz po krokach bez migawek, zrzuty)
      case 'snapnow': runQ.push({ type: 'run', gen: m.gen, to: -1, snapNow: true }); if (runQ.length === 1) pumpRuns(); break;
      case 'speed': speed = +m.value || 0; nextDue = now(); break;
      case 'live': if (!runMode) { live = !!m.on; nextDue = now(); schedule(); } break;
      case 'advance': advance(m); break;
      case 'recycle':
        if (m.buf && m.buf.byteLength === (layout ? layout.bytes : -1)) pool.push(m.buf);
        if (waiters.length && pool.length) waiters.shift()();
        break;
      default: break;
    }
  }
  return { handle };
}

export { COUNTER, STATE };

// ---- zakres workera: podpięcie wiadomości
const scope = typeof self !== 'undefined' ? self : null;
if (scope && typeof scope.WorkerGlobalScope !== 'undefined' && scope instanceof scope.WorkerGlobalScope) {
  const host = createRudaHost((msg, transfer) => scope.postMessage(msg, transfer || []));
  scope.onmessage = (e) => {
    try { host.handle(e.data); } catch (err) { scope.postMessage({ type: 'error', text: String(err && err.stack ? err.stack : err) }); }
  };
}
