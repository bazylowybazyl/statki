// HUTA — KOMPLEKS: MONTAŻ W SCENIE (wspólny dla strony `dema/huta.html` i wtyczki dzielnicy `dema/ring-dzielnice/huta`;
// runda 3, etap 2 „Huta na ringu”). Kod przeniesiony bez zmian działania ze strony `dema/huta.js`: stanowisko rudy w
// workerze (albo na wątku strony) w trybie kroków na zamówienie, krok całości, migawki rudy do obrazu, budowle zestawu
// portowego (stanowisko, pirs, odkurzacz, szew z magazynem, komin, pokład wytopu), obraz elementów (ruda, pył, komora,
// otoczenie, linia, dzielenie, magazyn, smuga, gaz), rozgrzewka i rozbieg. Strona (kamera, widoki, panel, API) zostaje
// u gospodarza: `dema/huta.js` albo gospodarz dzielnic `dema/ring-dzielnica.js` przez wtyczkę.
//
// UKŁAD: `root` — grupa three w UKŁADZIE KOMPLEKSU (x → +X sceny, z → −Y sceny, wysokość nad płaszczyzną gry → +Z;
// `kompleks/uklad.js`); montaż wkłada w nią grupę komory podniesioną o LIFT. Gra (kamera, statek, pole drgania) liczy w
// świecie gry: `toWorld(x, z, out)` / `toLocal(gx, gy, out)` — punkt kompleksu ↔ świat gry, `heading(h)` — kurs w świecie,
// `angle` — obrót kompleksu w świecie (rad, kurs gry; 0 — kompleks równoległy do osi).
// TRYBY: `live: true` — symulacja (rozbieg, kroki, migawki); `live: false` — BRYŁY BEZ SYMULACJI (złożenie całego ringu):
// bez stanowiska rudy, gazu i smugi, obraz z jednego stanu (zapas startowy magazynu, pusta komora), bez pracy co klatkę.
import * as THREE from 'three';
import { Core3D } from '../../../../src/3d/core3d.js';
import { WARIANT_INSTANCJI } from '../../../../src/3d/rozgrzewka.js';
import { portHubMatrixElements, portModuleFrame } from '../../../../src/3d/portBuildings/portModuleTraffic.js';
import { PortBuilding3D } from '../../../../src/3d/portBuildings/portBuildings3D.js';
import { k7HeightToZ } from '../../../../src/3d/haloRing/haloPortK7Layout.js';
import { fxRandom } from '../../../../src/3d/fx/fxRandom.js';

import { GRAIN, ORES } from '../ruda/rudy.js';
import { createStationGeometry } from '../ruda/geometria.js';
import { STATE as RS, TUNE as RTUNE } from '../ruda/stanowisko.js';
import { RUN_CN, SNAP, createRudaHost, snapViews } from '../ruda/ruda.worker.js';
import { RudaObraz } from '../ruda/obraz.js';
import { RudaPyl } from '../ruda/pyl.js';
import { bellSceneZ, buildOrePierScene, buildOreVacScene, buildOreYardScene } from '../ruda/scena.js';

import { KOMORA } from '../wytop/geometria.js';
import { DSP, PHASE_NAMES, STAN, UNITS_PER_TON } from '../wytop/komora.js';
import { GAZ } from '../wytop/gaz.js';
import { createWytopGaz } from '../wytop/gazKrok.js';
import { createGasInput, createGasPacker, gasBodyOf } from '../wytop/gazWejscie.js';
import { metalOf } from '../wytop/metale.js';
import { WytopObraz } from '../wytop/obraz.js';
import { createWytopValues, setLineMetal, syncLineValues } from '../wytop/wspolneTSL.js';
import { buildMeltDeckScene } from '../wytop/scena.js';
import { HALA, LINIA, NACZYNIE, PATH } from '../formowanie/geometria.js';
import { ZlozenieObraz } from '../formowanie/obrazZlozenia.js';
import { KociolObraz } from '../kociol/obraz.js';
import { LIN_STAN } from '../formowanie/linia.js';
import { LiniaObraz } from '../formowanie/obrazLinii.js';
import { createLineSparks } from '../formowanie/iskry.js';
import { createScaleDebris } from '../formowanie/zgorzelina.js';
import { NOZ } from '../dzielenie/model.js';
import { DzielenieObraz } from '../dzielenie/obraz.js';
import { PASS_Y as DZ_PASS_Y } from '../dzielenie/geometria.js';

import { KOMPLEKS, STANOWISKO } from './uklad.js';
import { createComplex, stationInitOptions } from './kompleks.js';
import { buildComplexSeamScene } from './szew.js';
import { KOM, KOMIN, KOMIN_WYLOT } from './komin.js';
import { buildChimneyScene } from './kominBryly.js';
import { createPlume } from './smuga.js';
import { SmugaObraz } from './smugaTSL.js';
import { OdbiorObraz } from './odbiorObraz.js';
import { buildWarehouseScene } from './magazynBryly.js';
import { MagazynObraz } from './magazynObraz.js';
import { heightFactor, hutaZOf, installHeightHook, mapZ, parseHeightVariant, unmapZ } from './wysokosci.js';

const DEG = Math.PI / 180;
const DT = KOMPLEKS.DT;
const L = KOMPLEKS.L;
const XC = KOMPLEKS.XC;
const ZC = KOMPLEKS.ZC;
const LIFT = KOMPLEKS.LIFT;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const nextTask = () => new Promise((ok) => setTimeout(ok, 0));
/** Komin stacji dmuchawy rudy (pył, gdy pracuje ssawa): układ kompleksu, wysokość K-7 (sceny rudy × 0,42). */
const PYL_UDZIAL = 0.004;
/** Wysokość punktu komory (yk) w scenie nad płaszczyzną gry. */
export const chamberZ = (yk) => yk - KOMORA.deckY + LIFT;

/**
 * Montaż kompleksu w scenie Core3D (opis w nagłówku). Wynik: obiekt z polami stanu (K, S, C, M, geo, timing, ledger, sim,
 * cur, curS, lerpS, obrazy) i metodami `build()`, `runUp()`, `advance(dt)`, `pump()`, `frame(view)`, `stepN(n, tail)`,
 * `shipPose(out)`, `setLayers(bg, fg)`, `meshes()`, `dispose()`.
 */
export function createComplexMount({
  root, style, metal = 0, program = 'zmiana', odbior = 'auto', magazyn = true, plac = false, separator = true,
  worker: useWorker = true, gas = true, gasPreset = 1, plume: plumeOn = true, heat = true, tanksFromChamber = false,
  heightVariant: heightParam = 'gra', live: liveMode = true, rozbieg = true, kociol: kociolParam = 'nowy', obudowa = 0,
  toWorld, toLocal, heading = (h) => h, angle = 0,
  sunChamber, sunStation, sunOpts, oreSunOpts, layers = { bg: 1, fg: 2 },
  onError = (t) => console.error(t), onProgress = null
}) {
  // (runda 4) WYSOKOŚCI: konwencja gry (domyślnie) albo porównanie 1:1 (`?wysokosc=1`) — opis w `kompleks/wysokosci.js`;
  // hak wierzchołków przed budową materiałów modułów elementów (`build`)
  const heightVariant = parseHeightVariant(heightParam);
  const TRUE1 = heightVariant === '1';
  installHeightHook();
  const HZ_TRUE = heightFactor(heightVariant, 'true');
  const HZ_K7 = heightFactor(heightVariant, 'k7');
  const TICK = { daylight: 0.35, lampPower: 1.1 };
  const TICK_ORE = { daylight: 0.35, lampPower: 1.15 };
  const FRAME = portModuleFrame(0, 0, -Math.PI / 2);
  const geo = createStationGeometry({ tail: KOMPLEKS.tail });
  const M = metalOf(metal);
  const gasOn = gas && liveMode;
  const smugaOn = plumeOn && liveMode;
  // WZORZEC WYGLĄDU KOTŁA (`../kociol/`): bryła, materiał i światło kotła z pomostem; `kociol: 'stary'` — makieta (porównanie)
  const kociolNowy = kociolParam !== 'stary';

  // grupy: komora (podniesiona o LIFT, początek w środku komory) i stanowisko rudy (układ kompleksu = `root`)
  const chamberHost = new THREE.Group();
  chamberHost.name = 'Komora i linia (nad płaszczyzną gry o LIFT)';
  chamberHost.position.set(XC, -ZC, LIFT);
  chamberHost.userData.hutaZ = HZ_TRUE;
  root.add(chamberHost);
  const oreHost = root;

  // ---------------------------------------------------------------------------
  // Całość (kompleks): komora, przesyp, linia, dzielenie — wątek strony; stanowisko rudy — worker
  const K = createComplex({ metal, program, odbior, magazyn, separator });
  const S = K.chamber.view.stan;
  const C = K.chamber.counters;
  const X = {
    K, S, C, M, geo, root, chamberHost, liveMode,
    live: false, acc: 0, alpha: 1, warmShip: 0,
    timing: { stepMs: 0, stepMax: 0, steps: 0, stalls: 0, bad: 0, firstBad: null, runUpMs: 0, runUpSteps: 0, runUpWaits: 0 },
    ledger: { t: [], konta: [], rytm: [], every: 15 },
    sim: { stepMs: 0, stepMax: 0, snaps: 0, applyMs: 0 },
    cur: { has: false, t0: 0, t1: 0, dt: 0, step: -1 },
    prevS: new Float64Array(32), curS: new Float64Array(32), lerpS: new Float64Array(32), oreCn: new Float64Array(16),
    lastSnapStep: -1, layout: null,
    pageProf: new Float64Array(8), overList: [],
    B: { ore: [], all: [] },
    yard: null, vac: null, seam: null, deck: null, chim: null, pier: null,
    obraz: null, pyl: null, wobraz: null, zl: null, kociol: null, linia: null, dz: null, odb: null, mob: null, smuga: null, gaz: null,
    hz: { variant: heightVariant, true: HZ_TRUE, k7: HZ_K7 },
    tanksFromChamber, separator, plac, magazyn, gasOn, smugaOn
  };
  const { timing, ledger, sim, cur, prevS, curS, lerpS, oreCn, B } = X;

  // --- wizualia kroku (te same co w demie wytopu): iskry i zgorzelina linii, iskry szczeliny noża, wejście pola gazu
  const lineSparks = createLineSparks(23);
  // (wzorzec wyglądu kotła) bufory klatki obrazu kotła — bez alokacji w pętli
  const kociolF = { cam: null, pxK: 0, time: 0, belt: 0, heat: 0, grav: 0, zeroG: 0, light: null, ballY: 0, ballR: 0, wallHeat: 0, throatHeat: 0 };
  const kociolSun = [0, 1, 0];
  const kociolCol = [1, 1, 1];
  const kociolAmb = [0, 0, 0];
  const kociolLight = [0, 0, 0, 0];
  const scaleDebris = createScaleDebris(31);
  const kerfSpark = new Float64Array(2);
  const gasIn = createGasInput();
  const gasPacker = createGasPacker();
  const gasBody = new Float64Array(5);
  const gasMach = new Float64Array(6);
  const gasFrame = { cam: null, alpha: 1, frame: 0, body: gasBody, on: true, heat: null, mach: gasMach };
  const gasHeat = { x: 0, y: 0, size: 1, time: 0, strength: 1 };
  let frameNo = 0;
  // SMUGA: wyloty — komin komory (gaz procesu) i komin stacji dmuchawy rudy (pył, gdy pracuje ssawa: przepływ ziaren
  // przez cyklon × udział pyłu uchodzącego z cyklonu, bez masy w księdze — jak pył `ruda/pyl.js`)
  const ORE_STACK = Object.freeze({ x: geo.blower.x + 104, y: 416, z: geo.blower.z - 44, r: 13 });
  const plume = createPlume({
    rng: fxRandom,
    emitters: [
      { x: KOMIN_WYLOT[0], y: KOMIN_WYLOT[1], z: KOMIN_WYLOT[2], r: KOMIN.stack.mouthR, kind: 0 },
      { x: ORE_STACK.x, y: ORE_STACK.y + 2, z: ORE_STACK.z, r: ORE_STACK.r, kind: 1 }
    ]
  });
  const dustSt = { last: -1, flow: 0 };
  const plumeCam = [0, 0, 0];
  Object.assign(X, { lineSparks, scaleDebris, plume, dustSt, ORE_STACK });

  // ---------------------------------------------------------------------------
  // Stanowisko rudy: worker (albo gospodarz na wątku strony) w trybie kroków na zamówienie
  const GEN = 1;
  let post = () => {};
  let workerObj = null;
  const oreQ = [];                 // migawki czekające na swój krok obrazu: { v, step, t1, dt }
  const jet = [0, 0, -1];
  const arrivalWaiters = [];
  let readyResolve = null;
  if (liveMode) {
    if (useWorker) {
      workerObj = new Worker(new URL('../ruda/ruda.worker.js', import.meta.url), { type: 'module' });
      workerObj.onmessage = (e) => onHost(e.data);
      workerObj.onerror = (e) => onError(`Worker rudy: ${e.message || e}`);
      post = (m, transfer) => workerObj.postMessage(m, transfer || []);
    } else {
      const local = createRudaHost((m) => onHost(m));
      post = (m) => local.handle(m);
    }
  }
  const recycle = (buf) => post({ type: 'recycle', buf }, [buf]);
  function onHost(m) {
    if (m.type === 'arrived') {
      if (m.gen !== GEN) return;
      K.arrived(m);
      while (arrivalWaiters.length) arrivalWaiters.shift()();
    } else if (m.type === 'snap') {
      if (m.gen !== GEN || !X.layout) { recycle(m.buf); return; }
      const v = snapViews(m.buf, X.layout);
      oreQ.push({ v, step: m.step, t1: v.state[RS.time], dt: v.extra[SNAP.stepSim] });
      if (m.step > X.lastSnapStep) X.lastSnapStep = m.step;
      // poza pętlą na żywo (zrzuty, rozbieg) migawka idzie do obrazu od razu i bufor wraca do workera — pula 4 buforów
      // nie może się wyczerpać, gdy strona kroczy bez rysowania (worker czekałby na bufor, strona na przyjścia)
      if (!X.live) while (oreQ.length) takeOre();
    } else if (m.type === 'ready') {
      X.layout = m.layout;
      if (readyResolve) { const r = readyResolve; readyResolve = null; r(); }
    } else if (m.type === 'error') onError(`Symulacja rudy: ${m.text}`);
  }
  const nextArrival = () => new Promise((ok) => arrivalWaiters.push(ok));

  /** Migawka rudy → obraz, pył, stan maszyn; bufor wraca do workera. */
  function takeOre() {
    const q = oreQ.shift();
    const v = q.v;
    const t0 = performance.now();
    if (!cur.has) prevS.set(v.state); else prevS.set(curS);
    curS.set(v.state);
    oreCn.set(v.counters);
    const x = v.extra;
    if (X.obraz) X.obraz.applySnapshot(v);
    jet[0] = v.state[RS.jetX]; jet[1] = v.state[RS.jetY]; jet[2] = v.state[RS.jetZ];
    if (X.pyl && x[SNAP.nEvents] > 0) {
      // (runda 4) pył na końcu taśmy rudy: taśma, okap i pył w tej samej konwencji (K-7) — zdarzenie bez przeliczenia
      const ev = v.events;
      X.pyl.spawn(ev, x[SNAP.nEvents], q.t1, jet, q.dt);
    }
    const ms = x[SNAP.stepMs];
    sim.stepMs += (ms - sim.stepMs) * 0.05;
    sim.stepMax = Math.max(sim.stepMax * 0.995, ms);
    sim.snaps++;
    cur.has = true;
    cur.t1 = q.t1;
    cur.dt = q.dt;
    cur.t0 = q.t1 - q.dt;
    cur.step = q.step;
    recycle(v.buf);
    sim.applyMs += (performance.now() - t0 - sim.applyMs) * 0.05;
  }
  /** Obraz rudy w kroku stanowiska n + L (n — krok strony): migawki do tego kroku po kolei. */
  function pumpOre() {
    // na żywo: krok n + L (obraz płynny — migawka kroku n + L + 1 czeka na następny krok strony); w zrzutach — najnowsza
    const D = X.live ? K.steps + L : Infinity;
    while (oreQ.length && (oreQ[0].step <= D || !cur.has)) takeOre();
    const a = X.live && cur.step === D ? X.alpha : 1;
    for (let i = 0; i < 32; i++) lerpS[i] = prevS[i] + (curS[i] - prevS[i]) * a;
    return a;
  }

  // ---------------------------------------------------------------------------
  // Krok całości
  /** Jeden krok strony (przyjścia z kroku n są) + rozkazy do stanowiska + wizualia kroku. `snap` — migawka rudy. */
  function doStep(snap) {
    const t0 = performance.now();
    const n = K.step();
    const t1 = performance.now();
    post({ type: 'run', gen: GEN, to: K.steps + L + 1, cmds: n ? K.cmds.slice(0, n * 3) : null, snap });
    const t2 = performance.now();
    // wizualia kroku (jak w demie wytopu): zgorzelina i iskry przy chwycie walców, iskry szczeliny noża, iskry linii
    // (etap 3) wizualia liczą się od przejścia stanowiska w tryb pełny (ostatnie ok. 10 s rozbiegu): na pierwszej klatce
    // są iskry, płatki zgorzeliny i gaz komory z bieżącego procesu, nie „start od zera”
    const line = K.line;
    const warm = K.warm;
    if (line && warm) {
      scaleDebris.step(DT, K.mill, line);
      const divider = K.divider;
      if (divider) {
        const ns = K.sparks;
        const NZ = divider.view.noz;
        const zEnd = NZ[NOZ.sparkZ];
        const dK = NZ[NOZ.sparkDir];
        const zFrom = dK === kerfSpark[1] ? kerfSpark[0] : -100 * dK;
        if (ns > 0) {
          scaleDebris.emitKerf(NZ[NOZ.sparkX], DZ_PASS_Y, zEnd, NZ[NOZ.vStrip], ns, dK, NZ[NOZ.sparkT], NZ[NOZ.sparkEnd], zFrom, DT);
          kerfSpark[0] = zEnd; kerfSpark[1] = dK;
        }
      }
      lineSparks.step(DT, line);
    }
    const t3 = performance.now();
    if (X.gaz && warm) {
      gasPacker.pack(K.chamber, K.gasBuf, gasIn, M);
      if (X.live) X.gaz.submit(gasIn); else X.gaz.stepNow(gasIn);
    }
    // (etap 5) smuga: emisja kroku z komina komory, pył z komina stacji dmuchawy (przepływ ziaren przez cyklon)
    {
      const cn = K.cn;
      const down = cn[RUN_CN.air] + cn[RUN_CN.bunker] + cn[RUN_CN.belt] + cn[RUN_CN.furnace] + cn[RUN_CN.taken];
      const d = dustSt.last < 0 ? 0 : Math.max(0, down - dustSt.last);
      dustSt.last = down;
      dustSt.flow += (d / GRAIN.perTon / DT - dustSt.flow) * (1 - Math.exp(-DT / 0.4));
      if (smugaOn && warm) {
        const ks = K.stack.view.st;
        const pin = plume.inp;
        pin[0] = ks[KOM.emitStep] / UNITS_PER_TON; pin[1] = ks[KOM.vExit]; pin[2] = ks[KOM.tGas]; pin[3] = ks[KOM.dym];
        plume.feed(0);
        if (dustSt.flow > 0.05) { pin[0] = dustSt.flow * PYL_UDZIAL * DT; pin[1] = 40 + 6 * Math.min(8, dustSt.flow); pin[2] = 330; pin[3] = 1; plume.feed(1); }
        plume.step(DT);
      }
    }
    const t4 = performance.now();
    // księga całości po KAŻDYM kroku
    const a = K.audit();
    if (!a.ok) { timing.bad++; if (!timing.firstBad) timing.firstBad = { step: K.steps, balance: a.balance, styk: a.styk, elements: a.elements, mismatch: a.mismatch }; }
    if (K.steps % ledger.every === 0) {
      ledger.t.push(+K.time.toFixed(2));
      ledger.konta.push(a.tony);
      // (etap 3) rytm: kopiec i zapas dostępny [t], lej [ziarna], statek (0 w drodze … 3 odpływa), faza i obieg komory,
      // program (0 arkusze, 1 kręgi), zator, rozbieg
      const cn = K.cn;
      ledger.rytm.push([+(cn[RUN_CN.bunker] / 128).toFixed(2), +(cn[RUN_CN.live] / 128).toFixed(2), K.transfer.pools().hopper, cn[RUN_CN.ship] | 0, S[STAN.phase], S[STAN.cycle], K.divider ? K.divider.program : -1, K.jam ? 1 : 0, K.runUp ? 1 : 0]);
      if (ledger.t.length > 4800) { ledger.t.shift(); ledger.konta.shift(); ledger.rytm.shift(); }
    }
    const t5 = performance.now();
    const ms = t5 - t0;
    timing.stepMs += (ms - timing.stepMs) * 0.05;
    timing.stepMax = Math.max(timing.stepMax * 0.998, ms);
    timing.steps++;
    // profil (sumy od `profReset`): krok całości, rozkaz do workera, wizualia, gaz, księga; kroki ponad budżet 240 Hz
    const P = X.pageProf;
    P[0] += t1 - t0; P[1] += t2 - t1; P[2] += t3 - t2; P[3] += t4 - t3; P[4] += t5 - t4; P[5] += ms; P[6]++;
    if (ms > 1000 / 240) { P[7]++; if (X.overList.length < 24) X.overList.push([K.steps, +ms.toFixed(2), +(t1 - t0).toFixed(2), +(t5 - t4).toFixed(2), PHASE_NAMES[S[STAN.phase]], X.live ? 1 : 0]); }
  }
  function profReset() { X.pageProf.fill(0); K.prof.fill(0); X.overList.length = 0; }
  function afterSteps(n) {
    if (n <= 0) return;
    if (X.wobraz) X.wobraz.apply(K.chamber.view);
    if (X.linia) { X.linia.applySparks(lineSparks.count); X.linia.applyScale(scaleDebris.count); }
  }
  /**
   * `n` kroków bez zegara ściany (zrzuty, rozbieg): czeka na przyjścia z workera; migawki rudy z ostatnich `tail` kroków
   * (pył, ciała), a na końcu migawka bieżącego stanu stanowiska (`snapnow`) — obraz rudy dochodzi do kroku n + L + 1.
   */
  async function stepN(n, tail = 30) {
    if (!liveMode) return 0;
    let done = 0;
    while (done < n) {
      if (!K.canStep()) { timing.stalls++; await nextArrival(); continue; }
      doStep(n - done <= tail ? 2 : 0);
      done++;
      if (done % 240 === 0) await new Promise((ok) => setTimeout(ok, 0));
    }
    afterSteps(done);
    if (tail > 0) {
      const want = K.steps + L + 1;
      post({ type: 'snapnow', gen: GEN });
      for (let g = 0; g < 2000 && X.lastSnapStep < want; g++) await new Promise((ok) => setTimeout(ok, 1));
    }
    return done;
  }
  /** Na żywo: `simDt` sekund symulacji (tempo już wliczone) w krokach 1/60 s (najwyżej 8 na klatkę). */
  function advance(simDt) {
    X.acc += simDt;
    let n = 0;
    while (X.acc >= DT && n < 8) {
      if (!K.canStep()) { timing.stalls++; break; }
      doStep(2);
      X.acc -= DT;
      n++;
    }
    if (X.acc > 8 * DT) X.acc = 8 * DT;
    afterSteps(n);
    X.alpha = Math.min(1, X.acc / DT);
    return n;
  }

  // ---------------------------------------------------------------------------
  // Budowle rudy (zestaw portowy) i grupy ruchome; bryły szwu
  function mkOre(scene, name) {
    const b = new PortBuilding3D({ layout: { id: name }, scene, style, frame: FRAME, name });
    for (const set of Object.values(b.meshes)) for (const m of set) m.frustumCulled = false;
    oreHost.add(b.root);
    B.ore.push(b);
    B.all.push(b);
    return b;
  }
  const _m4 = new THREE.Matrix4();
  const _m4b = new THREE.Matrix4();
  function updateMachines() {
    const s = lerpS;
    const gz = s[RS.gantryZ];
    const tx = s[RS.trolleyX];
    const bellY = s[RS.bellY];
    const vac = X.vac;
    const yard = X.yard;
    const R = vac.scene.rig;
    const G = vac.uniforms.uGroup.value;
    G[R.gantry].makeTranslation(0, 0, gz - R.ref.gantryZ);
    G[R.trolley].makeTranslation(tx - R.ref.trolleyX, 0, gz - R.ref.gantryZ);
    const bellZ = bellSceneZ(bellY);
    G[R.bell].makeTranslation(tx - R.ref.trolleyX, bellZ, gz - R.ref.gantryZ);
    const hoseTopZ = k7HeightToZ(R.ref.hoseTop);
    const len = Math.max(4, hoseTopZ - (bellZ + R.ref.hoseEnd));
    G[R.hose].makeScale(1, len / 0.42, 1).setPosition(tx, hoseTopZ, gz);
    const pipeLen = R.ref.pipeEndX - (tx + 14);
    G[R.boomPipe].makeScale(Math.max(1e-3, pipeLen), 1, 1).setPosition(tx + 14, 0, gz - R.ref.gantryZ);
    if (pipeLen < 2) G[R.boomPipe].elements[15] = 0;
    if ((curS[RS.ship] | 0) === 0) G[R.ship].makeScale(0, 0, 0); else G[R.ship].makeTranslation(0, 0, s[RS.shipOff]);
    const Y = yard.scene.rig;
    const Gy = yard.uniforms.uGroup.value;
    for (let k = 0; k < Y.gates.length; k++) Gy[Y.gates[k]].makeTranslation(0, 0, s[RS.gate0 + k] * Y.gateTravel);
    const sp = Y.spout;
    _m4.makeTranslation(sp[0], 0, sp[2]);
    _m4b.makeRotationY(-s[RS.spoutYaw]);
    _m4.multiply(_m4b);
    _m4b.makeTranslation(-sp[0], 0, -sp[2]);
    Gy[Y.flap].copy(_m4).multiply(_m4b);
    yard._setChan(0, curS[RS.spoutFlow] > 40 ? 1 : 0);
    yard._setChan(1, curS[RS.beltRun] > 0.5 ? 1 : 0);
  }

  /** Warstwy rysunku: budowle i obraz rudy — BG / FG, obraz elementów — BG (jak w demach elementów). */
  function setLayers(bg, fg) {
    layers = { bg, fg };
    for (const b of B.all) b.setLayers(bg, fg);
    if (X.obraz) X.obraz.setLayers(bg, fg);
    if (X.pyl) X.pyl.setLayers(bg, fg);
    for (const o of [X.wobraz, X.zl, X.linia, X.dz, X.mob, X.smuga]) if (o) o.setLayers(bg);
  }

  // ---------------------------------------------------------------------------
  // Budowa i rozgrzewka (wszystko przed pierwszą klatką)
  async function build() {
    const progress = (t) => { if (onProgress) onProgress(t); };
    // czasy budowy [ms] (pomiar startu strony): budowle, obraz, rozgrzewka po grupach
    const bt = X.buildMs = {};
    let tb = performance.now();
    const lap = (name) => { const t = performance.now(); bt[name] = +(t - tb).toFixed(1); tb = t; };
    const ready = liveMode ? new Promise((ok) => { readyResolve = ok; }) : null;
    // stanowisko rudy (worker): tryb kroków na zamówienie, przedłużenie taśmy, wylot, piec woła przez kompleks
    if (liveMode) post({ type: 'init', gen: GEN, ore: M.ore, seed: 7, sun: sunStation(), speed: 1, live: false, run: true, station: stationInitOptions() });
    // bryły rudy (bez galerii pieca; platforma stanowiska od lica 50 j. przed murem zasieku — etap 4: osobna budowla na
    // słupach nad otwartym pokładem) i szew (pokład, podbudowa, estakada, okap, place odbioru)
    X.yard = mkOre(buildOreYardScene(geo, style, { galeria: false, nearZ: STANOWISKO.z0 }), 'Zasiek i nabrzeże');
    X.pier = mkOre(buildOrePierScene(geo), 'Pirs rudy');
    X.vac = mkOre(buildOreVacScene(geo), 'Odkurzacz');
    // bryły stanowiska rudy są zbudowane w konwencji gry (× 0,42) — w porównaniu 1:1 rozciąga je hak
    if (HZ_K7 !== 1) for (const b of [X.yard, X.pier, X.vac]) b.root.userData.hutaZ = HZ_K7;
    // (runda 2, etap 2) bryły stałe magazynu w tej samej budowli co szew (jedna budowla zestawu — mniej rysunków)
    {
      const sc = buildComplexSeamScene(geo, style, { plac: !magazyn, trueHeights: TRUE1 });
      if (magazyn) {
        const mg = buildWarehouseScene(style, { trueHeights: TRUE1 });
        for (const [set, kinds] of Object.entries(mg.sets)) for (const [kind, list] of Object.entries(kinds)) for (let i = 0; i < list.length; i++) sc.sets[set][kind].push(list[i]);
        sc.plates.push(...mg.plates);
        sc.labels.push(...mg.labels);
        for (const l of mg.lamps) if (sc.lamps.length < 8) sc.lamps.push(l);
      }
      X.seam = mkOre(sc, 'Szew kompleksu');
    }
    // (runda 4) szew, magazyn i komin wprost w konwencji gry (porównanie: 1:1 z rejestratora, `trueHeights`) — bez haka
    X.chim = mkOre(buildChimneyScene(style, { trueHeights: TRUE1 }), 'Komin');
    for (const b of B.ore) { b.setLayers(layers.bg, layers.fg); b.setSun(oreSunOpts); }
    // pokład komory (zestaw portowy) i grupa komory: początek w środku kuli
    const deck = new PortBuilding3D({ layout: { id: 'wytop' }, scene: buildMeltDeckScene(style), style, frame: FRAME, name: 'Pokład wytopu' });
    for (const set of Object.values(deck.meshes)) for (const m of set) m.frustumCulled = false;
    // (runda 4) pokład wytopu to zestaw portowy (× 0,42 względem kołnierza) — bez haka (`hutaZ` 1), na kołnierzu narysowanym:
    // kołnierz 1:1 na LIFT, rysunek na mapZ(LIFT); rzecz h nad kołnierzem → mapZ(LIFT) + 0,42 · h (konwencja gry)
    const deckHost = new THREE.Group();
    deckHost.name = 'Pokład wytopu (na kołnierzu narysowanym)';
    X.deckDrop = mapZ(LIFT, HZ_TRUE) - LIFT;
    deckHost.position.z = X.deckDrop;
    deckHost.userData.hutaZ = 1;
    chamberHost.add(deckHost);
    // (wzorzec wyglądu kotła) pomost rysuje bryła kotła — budowla zestawu zostaje poza sceną (niesie tylko słońce sceny)
    if (!kociolNowy) deckHost.add(deck.root);
    deck.setLayers(layers.bg, layers.fg);
    deck.setSun(sunOpts);
    if (!kociolNowy) B.all.push(deck);
    X.deck = deck;
    lap('budowle');
    if (ready) await ready;
    lap('stanowisko rudy (init)');
    root.updateMatrixWorld(true);
    // obraz rudy (taśma po całym przedłużonym torze) — tylko z symulacją (układ ziaren przychodzi ze stanowiska)
    if (liveMode) {
      const oreRoot = new THREE.Group();
      oreRoot.name = 'Ruda';
      oreRoot.matrixAutoUpdate = false;
      oreRoot.matrix.fromArray(portHubMatrixElements(FRAME));
      // taśma i ziarna na niej w konwencji gry (`beltTrueHeight: false`) — cały obraz rudy × 0,42 nad płaszczyzną (w porównaniu
      // 1:1 rozciąga go hak)
      if (HZ_K7 !== 1) oreRoot.userData.hutaZ = HZ_K7;
      oreHost.add(oreRoot);
      root.updateMatrixWorld(true);
      X.obraz = new RudaObraz({ root: oreRoot, geo, tune: RTUNE, sunDir: X.yard.uniforms.uSunDirW.value, layout: X.layout, beltTrueHeight: false });
      X.obraz.setSun(...sunStation());
      X.pyl = new RudaPyl({ bgGroup: X.obraz.bgGroup, fgGroup: X.obraz.fgGroup });
      X.obraz.setLayers(layers.bg, layers.fg);
      X.pyl.setLayers(layers.bg, layers.fg);
      X.obraz.setOre(ORES[M.ore]);
      X.pyl.setOre(ORES[M.ore]);
    }
    const wRoot = new THREE.Group();
    wRoot.name = 'Wytop';
    wRoot.matrixAutoUpdate = false;
    wRoot.matrix.fromArray(portHubMatrixElements(FRAME)).multiply(new THREE.Matrix4().makeTranslation(0, -KOMORA.deckY, 0));
    chamberHost.add(wRoot);
    root.updateMatrixWorld(true);
    // komora, otoczenie (z otworem taśmy rudy w zatoce), linia, dzielenie
    X.wobraz = new WytopObraz({ root: wRoot, sim: K.chamber });
    X.wobraz.setLayers(layers.bg);
    // (etap 0 baterii) zestaw wartości LINII: kopia sceny, kamery i stanu kotła w każdej klatce (`syncLineValues`), metal
    // linii = metal przebiegu; siatki linii bez własnego stanu biorą go z grupy
    X.lineU = setLineMetal(createWytopValues(), M);
    wRoot.userData.wytop = X.lineU;
    syncLineValues(X.lineU, X.wobraz.U);
    X.zl = new ZlozenieObraz({ root: wRoot, U: X.lineU, bayInlet: true, exitOpen: plac || magazyn, vessel: !kociolNowy });
    X.zl.setLayers(layers.bg);
    if (kociolNowy) {
      X.kociol = new KociolObraz({ root: wRoot, numer: 1, metal: M.index, line: { U: X.lineU, LU: X.zl.LU }, obudowa });
      X.kociol.setLayers(layers.bg);
    }
    X.linia = new LiniaObraz({ root: wRoot, U: X.lineU, zl: X.zl, sparkMaterial: X.wobraz.sparks.mesh.material, sparkData: lineSparks.data, scaleData: scaleDebris.data });
    X.linia.setLayers(layers.bg);
    X.dz = new DzielenieObraz({ root: wRoot, U: X.lineU, LM: X.linia.LM, zl: X.zl, stations: X.linia.ST.array });
    X.dz.setLayers(layers.bg);
    if (plac) X.odb = new OdbiorObraz({ dz: X.dz, zl: X.zl });
    if (magazyn) { X.mob = new MagazynObraz({ root: wRoot, dz: X.dz }); X.mob.setLayers(layers.bg); }
    X.wobraz.setSun(...sunChamber(), deck.uniforms.uSunDirW.value);
    lap('obraz elementów');
    // (etap 5) smuga dymu: grupa „hub” jak obraz rudy (układ kompleksu, wysokości K-7)
    if (smugaOn) {
      const smRoot = new THREE.Group();
      smRoot.name = 'Smuga';
      smRoot.matrixAutoUpdate = false;
      smRoot.matrix.fromArray(portHubMatrixElements(FRAME));
      oreHost.add(smRoot);
      // (runda 4) symulacja kłębów w K-7 1:1, rysunek w konwencji wariantu mnożnikiem w shaderze: dym i pył × 0,42 (gra)
      // albo oba 1:1 (porównanie) — pył komina dmuchawy rudy liczy się w K-7 jak bryły stanowiska
      X.smuga = new SmugaObraz({ root: smRoot, cap: plume.cap, above: HZ_TRUE, dustAbove: TRUE1 ? 1 : HZ_TRUE });
      X.smuga.setLayers(layers.bg);
      X.smuga.setColors(M.gasSmoke, M.gasFume, ORES[M.ore].dustColor);
      X.smuga.setSun(...sunStation());
      root.updateMatrixWorld(true);
    }
    // ROZGRZEWKA (wszystko przed pierwszą klatką): budowle rudy i szwu, ziarna, pokład, komora, partie, otoczenie,
    // pasmo, iskry, ostrze, arkusze, gaz
    // hak przesuwa wierzchołki modułów elementów (mnożnik ≠ 1) po budowie bryły — kula widzenia z geometrii 1:1 nie obejmuje
    // obrazu, więc te siatki bez odcinania; bryły zestawu (wprost w konwencji gry) odcinają się jak zwykle
    const noCull = () => root.traverse((o) => { if ((o.isMesh || o.isPoints || o.isLine) && hutaZOf(o) !== 1) o.frustumCulled = false; });
    noCull();
    progress('rozgrzewka: budowle');
    const oreMeshes = [];
    for (const b of B.ore) for (const set of Object.values(b.meshes)) oreMeshes.push(...set);
    await Core3D.warmup.now(oreMeshes, { name: 'ruda: budowle + kompleks: szew' }); lap('ruda: budowle + kompleks: szew');
    if (X.obraz) await Core3D.warmup.now([...X.obraz.warmupMeshes(), ...X.pyl.warmupMeshes()], { name: 'ruda: ziarna', variant: WARIANT_INSTANCJI }); lap('ruda: ziarna');
    const deckMeshes = [];
    for (const set of Object.values(deck.meshes)) deckMeshes.push(...set);
    if (!kociolNowy) await Core3D.warmup.now(deckMeshes, { name: 'wytop: pokład' });
    else await Core3D.warmup.now(X.kociol.warmupMeshes(), { name: 'kocioł: wzorzec' });
    lap('wytop: pokład');
    progress('rozgrzewka: komora, linia, dzielenie');
    const wm = X.wobraz.warmupMeshes();
    await Core3D.warmup.now(wm.plain, { name: 'wytop: komora' }); lap('wytop: komora');
    await Core3D.warmup.now(wm.instanced, { name: 'wytop: partie', variant: WARIANT_INSTANCJI }); lap('wytop: partie');
    await Core3D.warmup.now(X.zl.warmupMeshes(), { name: 'formowanie: otoczenie' }); lap('formowanie: otoczenie');
    await Core3D.warmup.now(X.linia.warmupMeshes(), { name: 'formowanie: pasmo' }); lap('formowanie: pasmo');
    await Core3D.warmup.now(X.linia.warmupInstanced(), { name: 'formowanie: iskry', variant: WARIANT_INSTANCJI }); lap('formowanie: iskry');
    await Core3D.warmup.now(X.dz.warmupMeshes(), { name: 'dzielenie: ostrze' }); lap('dzielenie: ostrze');
    await Core3D.warmup.now(X.dz.warmupInstanced(), { name: 'dzielenie: arkusze', variant: WARIANT_INSTANCJI }); lap('dzielenie: arkusze');
    if (X.mob) await Core3D.warmup.now(X.mob.warmupInstanced(), { name: 'kompleks: magazyn', variant: WARIANT_INSTANCJI }); lap('kompleks: magazyn');
    if (X.smuga) await Core3D.warmup.now(X.smuga.warmupMeshes(), { name: 'kompleks: smuga', variant: WARIANT_INSTANCJI }); lap('kompleks: smuga');
    if (gasOn) {
      X.gaz = createWytopGaz(Core3D, { root: wRoot, preset: clamp(gasPreset | 0, 0, GAZ.presets.length - 1), layer: layers.bg, metal: M });
      noCull();
      root.updateMatrixWorld(true);
      await Core3D.warmup.now(X.gaz.meshes.volume, { name: 'wytop: gaz' }); lap('wytop: gaz');
      await Core3D.warmup.now(X.gaz.meshes.heat, { name: 'wytop: gaz — drganie' }); lap('wytop: gaz — drganie');
    }
  }

  /**
   * ROZBIEG pod kurtyną (D-30): stanowisko w trybie szybkim, kompleks kroczy, aż komora zaczyna topienie; potem
   * stanowisko w trybie pełnym, linia gorąca. `rozbieg: false` — bez rozbiegu i bez kroków: stanowisko w kroku 0 (ten
   * sam stan co strona rudy po starcie — para kontrolna obrazu rudy; komora pusta, linii jeszcze nie ma).
   * (etap 3) rozbieg trwa przez pierwszy zrzut do pierwszego kręgu (`kompleks.js` ROZBIEG) — ok. 105 s symulacji.
   */
  async function runUp() {
    if (!liveMode) return;
    const tRun0 = performance.now();
    if (rozbieg) {
      const n0 = K.begin();
      post({ type: 'run', gen: GEN, to: L + 1, cmds: K.cmds.slice(0, n0 * 3), snap: 0 });
      while (K.runUp) {
        if (!K.canStep()) { timing.runUpWaits++; await nextArrival(); continue; }
        doStep(0);
        if (K.steps % 240 === 0) {
          if (onProgress) onProgress(`Kompleks rusza: ${K.phaseName()}, ${K.time.toFixed(0)} s procesu…`);
          await nextTask();
        }
      }
      // kilka kroków z migawkami rudy (obraz rudy dochodzi do kroku n + L)
      await stepN(L + 2, L + 2);
    } else {
      X.live = false;
      for (let g = 0; g < 4000 && X.lastSnapStep < 0; g++) await new Promise((ok) => setTimeout(ok, 2));
    }
    timing.runUpMs = performance.now() - tRun0;
  }

  // ---------------------------------------------------------------------------
  // Klatka (część kompleksu): budowle, maszyny stanowiska, obraz rudy i pyłu, komora, linia, dzielenie, magazyn, gaz,
  // pole drgania, smuga. `view`: { mode 'top' | 'cine', cam { x, y, zoom, roll } (świat gry), persp (kamera kina,
  // scena), W, H, fov, pxScale, realDt, simDt, heatOn, rollToScreen (fn — rzut kierunku słońca na ekran z obrotem kadru) }.
  const oreArgs = { alpha: 1, pxK: 1, shipOff: 0, beltTravel: 0, minPx: 1.5, shipVisible: true, bellX: 0, bellSurf: 0, bellZ: 0, bellOn: 0 };
  const wArgs = { alpha: 1, cam: [0, 2000, 0], pxK: 1, ppuBall: 1, minPx: 1.5, viewW: 1, viewH: 1 };
  let bellShade = 0;
  const _sv = new THREE.Vector3();
  const _rw = { x: 0, y: 0 };
  const _w = [0, 0];
  const _l = [0, 0];
  const G0X = LINIA.gates[0].x;
  let oa = 1;
  /** Obraz rudy w bieżącym kroku (przed kamerą strony — kino „za dzwonem” czyta `lerpS`). */
  function pump() {
    if (!X.live) X.alpha = X.live ? X.alpha : 1;
    oa = liveMode ? pumpOre() : 1;
    return oa;
  }
  function frame(view) {
    const { realDt = 0, simDt = 0 } = view;
    const top = view.mode !== 'cine';
    const cam = view.cam;
    const persp = view.persp;
    for (const b of B.ore) { b.setSun(oreSunOpts); b.tick(simDt, TICK_ORE); }
    if (cur.has) updateMachines();
    const deck = X.deck;
    if (deck) {
      deck.setSun(sunOpts);
      deck.tick(Math.max(0, S[STAN.spin] * 0.5 - deck.time), TICK);
      deck._setChan(0, S[STAN.beltRun]);
      deck._setChan(1, S[STAN.coilGlow]);
      deck._setChan(2, S[STAN.grav]);
      deck._setChan(3, S[STAN.dsp] === DSP.RUN ? 1 : 0);
    }
    const fov = view.fov;
    const pxScale = view.pxScale || 1;
    const pxK = (view.H * pxScale * 0.5) / Math.tan(fov * 0.5 * DEG);
    // --- ruda: ziarna (szczegółowość z wielkości ziarna na ekranie), pył
    const ppu = !top ? pxK / Math.max(1, view.cineDist || 1000) : cam.zoom * pxScale;
    if (X.obraz && cur.has) {
      const far = ppu < 0.75;
      if (far !== X.obraz.lodFar) X.obraz.setLod(far);
      const sucking = curS[RS.vacOn] > 0.5 && (curS[RS.ship] | 0) === 2;
      bellShade += ((sucking ? 1 : 0) - bellShade) * (realDt > 0 ? 1 - Math.exp(-8 * realDt) : 1);
      oreArgs.alpha = oa;
      oreArgs.pxK = pxK;
      oreArgs.shipOff = lerpS[RS.shipOff];
      oreArgs.beltTravel = lerpS[RS.beltTravel];
      oreArgs.minPx = 1.5 * pxScale;
      oreArgs.shipVisible = (curS[RS.ship] | 0) !== 0;
      oreArgs.bellX = lerpS[RS.trolleyX];
      oreArgs.bellZ = lerpS[RS.gantryZ];
      oreArgs.bellSurf = lerpS[RS.bellY] - RTUNE.bellClear;
      oreArgs.bellOn = bellShade;
      X.obraz.frame(oreArgs);
    }
    if (X.pyl && cur.has) {
      const sd = X.yard.uniforms.uSunDirW.value;
      if (!top) _sv.copy(sd).transformDirection(persp.matrixWorldInverse);
      else if (view.rollToScreen) { view.rollToScreen(sd.x, -sd.y, cam.roll || 0, _rw); _sv.set(_rw.x, -_rw.y, 0); } else _sv.set(sd.x, sd.y, 0);
      const l = Math.sqrt(_sv.x * _sv.x + _sv.y * _sv.y) || 1;
      X.pyl.frame(cur.t0 + oa * cur.dt, _sv.x / l, _sv.y / l);
    }
    // --- komora, linia, dzielenie, otoczenie, gaz (jak w demie wytopu)
    const wobraz = X.wobraz;
    if (!wobraz) return;
    const alpha = X.alpha;
    const fa = wArgs;
    fa.alpha = alpha;
    fa.pxK = pxK;
    fa.minPx = 1.5 * pxScale;
    fa.viewW = view.W * pxScale;
    fa.viewH = view.H * pxScale;
    // kamera w układzie komory (yk = wysokość w scenie − LIFT + deckY); `camZ` — wysokość kamery w scenie nad płaszczyzną gry
    let camZ;
    if (!top) {
      const p = persp.position;
      camZ = p.z;
      toLocal(p.x, -p.y, _l);
      fa.cam[0] = _l[0] - XC; fa.cam[1] = unmapZ(p.z, HZ_TRUE) + KOMORA.deckY - LIFT; fa.cam[2] = _l[1] - ZC;
    } else {
      camZ = (view.H * 0.5) / Math.tan(fov * 0.5 * DEG) / cam.zoom;
      toLocal(cam.x, cam.y, _l);
      fa.cam[0] = _l[0] - XC;
      // (runda 3) wariant wysokości: kamera w układzie komory przed odwzorowaniem rysunku (marsz gazu, LOD kuli)
      fa.cam[1] = unmapZ(camZ, HZ_TRUE) + KOMORA.deckY - LIFT;
      fa.cam[2] = _l[1] - ZC;
    }
    /** Kamera z góry: punkt na wysokości komory `yk` → jego rzut na płaszczyznę z = 0 sceny (skala od osi kamery). */
    const projK = (yk) => camZ / (camZ - mapZ(chamberZ(yk), HZ_TRUE));
    const dist = Math.sqrt(fa.cam[0] * fa.cam[0] + fa.cam[1] * fa.cam[1] + fa.cam[2] * fa.cam[2]);
    fa.ppuBall = pxK / Math.max(1, dist);
    wobraz.frame(fa);
    syncLineValues(X.lineU, wobraz.U);
    // (etap 7) zbiorniki tlenu w kompleksie: obraz zbiorników komory (`?zbiorniki=1` — jak w demie wytopu) zastępuje stan
    // kompleksu. (runda 2, etap 4 — SPEC § 9) SEPARATOR: listwy pokazują zbiorniki separatora (opar z księgi kompleksu),
    // odgałęzienie świeci do napełnianego, rozdzielacz do swojego końca (dym idzie dalej kanałem do komina); bez
    // separatora (`?separator=0`) listwy puste, odgałęzienia ciemne. Shader i symulacja gazu — bez zmian.
    if (!tanksFromChamber) {
      const U = wobraz.U;
      U.oxy3.value.y = KOMORA.gaz.pipe.z1;
      if (separator) {
        const ks = K.stack.view.st;
        const tf = ks[KOM.tankFill] | 0;
        U.oxy.value.y = tf;
        U.oxy2.value.set(ks[KOM.tank0], ks[KOM.tank1], ks[KOM.tank2], ks[KOM.tankDrain]);
        U.oxy3.value.x = wobraz.oxyLen[tf] || wobraz.oxyLen[0];
        U.oxy3.value.w = Math.min(1, ks[KOM.oparFlow] / 1.2);
      } else {
        U.oxy.value.y = -1;
        U.oxy2.value.set(0, 0, 0, -1);
        U.oxy3.value.w = 0;
      }
    }
    const line = K.line;
    const linia = X.linia;
    if (linia && line) linia.frame(line, K.mill, alpha, DT, realDt > 0 ? realDt : 0);
    if (X.dz && K.divider) X.dz.frame(K.divider, line, alpha, DT, realDt > 0 ? realDt : 0, linia ? linia.flash : 0);
    if (X.odb && K.yard && K.divider) X.odb.frame(K.yard, K.divider, alpha * DT);
    if (X.mob && K.magazyn) X.mob.frame(K.magazyn, K.divider, X.live ? alpha * DT : 0, realDt > 0 ? realDt : 0);
    if (X.zl) X.zl.frame(line ? LiniaObraz.valveAngleOf(line) : K.valve.angle(), K.slagDock.fill(), K.slagDock.state.heat, linia ? linia.spoutHeat : 0, linia ? linia.pipeHeat : 0);
    if (X.kociol) {
      // wzorzec wyglądu kotła: słońce i niebo komory, kamera w układzie komory, kanały lamp i żar z tych samych uniformów co komora
      const U = wobraz.U;
      const sd = U.sunDir.value; const sc = U.sunColor.value; const am = U.ambient.value;
      kociolSun[0] = sd.x; kociolSun[1] = sd.y; kociolSun[2] = sd.z;
      kociolCol[0] = sc.x; kociolCol[1] = sc.y; kociolCol[2] = sc.z;
      kociolAmb[0] = am.x; kociolAmb[1] = am.y; kociolAmb[2] = am.z;
      X.kociol.setSun(kociolSun, kociolCol, kociolAmb);
      const lt = U.light.value;
      kociolF.cam = fa.cam;
      kociolF.pxK = pxK;
      kociolF.time = S[STAN.time];
      kociolF.belt = S[STAN.beltRun]; kociolF.heat = S[STAN.coilGlow]; kociolF.grav = S[STAN.grav]; kociolF.zeroG = S[STAN.dsp] === DSP.RUN ? 1 : 0;
      kociolLight[0] = lt.x; kociolLight[1] = lt.y; kociolLight[2] = lt.z; kociolLight[3] = lt.w * U.t3.value.z;
      kociolF.light = kociolLight;
      kociolF.ballY = U.off.value.y; kociolF.ballR = U.heap.value.z;
      kociolF.wallHeat = U.fun.value.z; kociolF.throatHeat = U.fun.value.w;
      X.kociol.frame(kociolF);
    }
    const heatOn = heat && view.heatOn !== false;
    // środek komory w świecie gry (pole drgania nad kulą i nad pasem — rzut z kamery z góry)
    toWorld(XC, ZC, _w);
    if (X.gaz) {
      gasFrame.cam = fa.cam;
      gasFrame.alpha = alpha;
      gasFrame.frame = frameNo++;
      gasBodyOf(wobraz.S, gasBody);
      gasMach[0] = wobraz.S[STAN.mach]; gasMach[1] = wobraz.S[STAN.machY];
      gasMach[2] = wobraz.S[STAN.cageX]; gasMach[3] = wobraz.S[STAN.cageY]; gasMach[4] = wobraz.S[STAN.cageZ];
      gasMach[5] = wobraz.S[STAN.headX];
      gasFrame.heat = null;
      if (top && heatOn) {
        const k = projK(150);
        gasHeat.x = cam.x + (_w[0] - cam.x) * k;
        gasHeat.y = -(cam.y + (_w[1] - cam.y) * k);
        gasHeat.size = GAZ.size * k;
        gasHeat.time = wobraz.S[STAN.time];
        gasFrame.heat = gasHeat;
      }
      X.gaz.frame(gasFrame);
    }
    if (top && heatOn && liveMode && wobraz.ball.visible && !(wobraz.S[STAN.impactT] >= 0)) {
      const field = Core3D.fxDistortion ? Core3D.fxDistortion() : null;
      if (field && field.heat) {
        const k = projK(0);
        const R = wobraz.S[STAN.radius];
        const T = wobraz.S[STAN.temp];
        field.heat(cam.x + (_w[0] - cam.x) * k, cam.y + (_w[1] - cam.y) * k, R * 1.55 * k, 2.2 * clamp(T - 0.3, 0, 1));
      }
    }
    if (line && linia && top && heatOn) {
      const field = Core3D.fxDistortion ? Core3D.fxDistortion() : null;
      if (field && field.heat) {
        const k = projK(HALA.passY);
        const LS = line.stan;
        const V = LS[LIN_STAN.resV] / UNITS_PER_TON;
        // pas widać spoza kołnierza naczynia (kołnierz na wysokości komory 400 — w rzucie skala kF, pas — k); kamera
        // w układzie komory (_l − środek komory)
        const kF = projK(KOMORA.deckY);
        const cxl = _l[0] - XC;
        const zpl = (_l[1] - ZC) * (kF - k);
        const Rf = (NACZYNIE.flange.rOut + 60) * kF;
        const xVis = Math.abs(zpl) >= Rf ? -1e9 : (Math.sqrt(Rf * Rf - zpl * zpl) - cxl * (kF - k)) / k;
        const heatAt = (x, r, s1, s2, aspect) => {
          toWorld(XC + x, ZC, _w);
          field.heat(cam.x + (_w[0] - cam.x) * k, cam.y + (_w[1] - cam.y) * k, r, s1, 1, angle, aspect);
        };
        if (V > 1) {
          const xb = Math.max(xVis, LS[LIN_STAN.memXb]);
          const half = (G0X - xb) * 0.5;
          if (half > 30) heatAt(xb + half, Math.min(half, LS[LIN_STAN.memW] * 1.1) * 1.1 * k, 1.6, 0, Math.max(1, half / Math.max(LS[LIN_STAN.memW], 30)));
        }
        const fs = LS[LIN_STAN.frontSolid];
        if (LS[LIN_STAN.attached] > 0 && fs > 0) {
          const x0 = Math.max(G0X, xVis);
          const len = fs - PATH.xOff - x0;
          if (len > 40) heatAt(x0 + len * 0.5, len * 0.5 * k, 1.1, 0, 2.6);
        }
      }
    }
    if (X.smuga) {
      // kamera w układzie „hub” kompleksu (x, wysokość sceny, z) — kolejność kłębów od najdalszego
      if (!top) {
        const p = persp.position;
        toLocal(p.x, -p.y, _l);
        plumeCam[0] = _l[0]; plumeCam[1] = p.z; plumeCam[2] = _l[1];
      } else {
        toLocal(cam.x, cam.y, _l);
        plumeCam[0] = _l[0];
        plumeCam[1] = (view.H * 0.5) / Math.tan(fov * 0.5 * DEG) / cam.zoom;
        plumeCam[2] = _l[1];
      }
      X.smuga.frame(plume, X.live ? alpha : 1, plumeCam);
    }
  }

  /**
   * Poza statku rudy w świecie gry (proxy ruchu — prawdziwy sprite): `out` { show, id, hull, x, y, angle, opts } (opts —
   * null przy postoju albo { opacity, vx, vy, throttle } w ruchu); `simDt` — do prędkości z przesunięcia; `map` / `hd` —
   * inny układ niż świat gry (wtyczka dzielnicy: układ dzielnicy dla `api.proxy`).
   */
  let lastOff = 0;
  const shipOpts = { opacity: 1, vx: 0, vy: 0, throttle: 0 };
  function shipPose(out, simDt = 0, map = toWorld, hd = heading) {
    const ship = curS[RS.ship] | 0;
    const off = lerpS[RS.shipOff];
    map(geo.ship.x, geo.ship.z + off, _w);
    out.id = 'rudowiec';
    out.hull = 'heavy_freighter';
    out.x = _w[0];
    out.y = _w[1];
    out.angle = hd(geo.ship.heading);
    out.show = false;
    out.opts = null;
    const ha = hd(-Math.PI / 2) + Math.PI / 2;                // obrót osi kompleksu w układzie `map` (prędkość w −z kompleksu)
    const setV = (vz, thr) => { shipOpts.vx = -Math.sin(ha) * vz; shipOpts.vy = Math.cos(ha) * vz; shipOpts.throttle = thr; out.opts = shipOpts; };
    if (X.warmShip > 0) { out.show = true; setV(-300, 0.6); } else if (cur.has && ship !== 0) {
      out.show = true;
      const v = simDt > 0 ? (off - lastOff) / simDt : 0;
      if (ship === 1 || ship === 3) setV(clamp(v, -600, 600), ship === 1 ? 0.14 : 0.06);
    }
    lastOff = off;
    return out;
  }

  /** Siatki montażu (pomiary, odcinanie). */
  function meshes() {
    const list = [];
    root.traverse((o) => { if (o.isMesh) list.push(o); });
    return list;
  }

  Object.assign(X, {
    build, runUp, advance, pump, frame, stepN, shipPose, setLayers, meshes, profReset, afterSteps, doStep,
    post: (m) => post(m), nextArrival, takeOre, pumpOre,
    get GEN() { return GEN; },
    dispose() { if (workerObj) workerObj.terminate(); }
  });
  return X;
}
