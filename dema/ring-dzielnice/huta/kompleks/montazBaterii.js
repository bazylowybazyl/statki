// HUTA — BATERIA TRZECH PIECÓW: MONTAŻ W SCENIE.
//
// TRYB NA ŻYWO (`zywa: true`, domyślny — etap 6 „montaż całości na żywo”): JEDEN DZIAŁAJĄCY ZAKŁAD sterowany modelem
// baterii (`kompleks/bateria.js`, `createBattery({ ore: 'external', full: true })`). Trzy stanowiska rudy liczą się w trzech
// workerach (`rudaBaterii.js` `createOreStations`, `?worker=0` — ten sam protokół na wątku strony), sterownikiem stanowisk
// jest model baterii (`createBatteryOreController`) — KROK STRONY to krok stanowisk (`O.B.step`), w którym sterownik robi
// krok baterii (komory, przesypy, linia z gałęziami, dzielenie, kominy, separator, arbiter pasa); po nim — WIZUALIA KROKU
// (`afterStep`: iskry linii, zgorzelina, iskry noża, wejście pól gazu trzech komór, kłęby smugi z trzech kominów i pył
// trzech kominków dmuchaw, księga baterii po każdym kroku). Obraz czyta stan wyłącznie przez `bat.image()` (i metody
// baterii `kolektor`, `furnace`, `laneState`), więc krok można później rozłożyć na części (`stepPart`) bez zmian obrazu.
//   • TRZY KOTŁY: `KociolObraz` (jeden graf) + `WytopObraz` na komorach MODELU (`bat.chambers[i]`) + pole gazu każdej komory
//     (`createWytopGaz` — kernele i obraz wspólne, pola osobne); lampy i żar kotła ze stanu jego komory;
//   • LINIA w ramce linii: otoczenie z opcją `battery` (rury gałęzi, kolektor i zawory gałęzi rysuje `GalezieObraz`),
//     struga, rękaw, walcownia, dzielenie i zwijanie — te same moduły obrazu co `montaz.js`; metal linii ze SKŁADU błony
//     (`setLineComposition`), stan kotła widziany z linii (czas, żar gardzieli) — z kotła, który leje (albo ostatnio lał);
//   • GAŁĘZIE RUR, KOLEKTOR I ZAWORY GAŁĘZI (`galezieObraz.js`): przewody pola z metalem ze stanu gałęzi modelu, listwy
//     zbiorników separatora;
//   • STANOWISKA RUDY (obraz z etapu 5b — partia stanowisk, statki z pozy modelu), taśmy, budowle szwu i kominów;
//   • SMUGA: jedna partia kłębów z sześcioma wylotami — trzy kominy (gaz SWOJEGO kotła, barwa jego metalu) i trzy kominki
//     dmuchaw rudy (pył w barwie rudy swojego stanowiska, D-14).
//   • (etap 7b) MAGAZYN TRZECH METALI I KOSZ ZŁOMU (`magazynObraz.js` z układem baterii, w ramce linii): wyroby z modelu
//     (`bat.yard`) jadą torem kasety po węzłach do składu K i z sań do składu R, suwnice, podnośniki, stoły wydawania
//     z klapami, przesuwy ze świecącą szyną pola; barwa wyrobu ze składu (stal, miedź, glin) i temperatury (`cleanGlow`);
//     kosz złomu przy wylocie tunelu przetopu (kawałki w polu kosza, stos, drobne, wymiana pod osłoną odbioru). Bryły stałe
//     składów — bez suwnic stałych, ze strefami metali na posadzce i częściami stałymi kosza.
//
// PODGLĄD UKŁADU (`zywa: false`, `?zywa=0` — etap U): bryły stałe, wnętrza komór w spoczynku, statki w pozach podglądu.
//
// UKŁAD: `root` — grupa three w UKŁADZIE KOMPLEKSU (x → +X sceny, z → −Y sceny, wysokość nad płaszczyzną gry → +Z), jak
// `kompleks/montaz.js`; liczby: `ukladBaterii.js`. Wysokości „jak w grze” (hak wierzchołków dla modułów elementów, bryły
// zestawu wprost); zestaw świateł sceny stały od startu; wszystko w rozgrzewce przed pierwszą klatką.
import * as THREE from 'three';
import { Core3D } from '../../../../src/3d/core3d.js';
import { WARIANT_INSTANCJI } from '../../../../src/3d/rozgrzewka.js';
import { portHubMatrixElements, portModuleFrame } from '../../../../src/3d/portBuildings/portModuleTraffic.js';
import { PortBuilding3D, PORT_SPACE_LIGHT } from '../../../../src/3d/portBuildings/portBuildings3D.js';
import { k7HeightToZ } from '../../../../src/3d/haloRing/haloPortK7Layout.js';
import { fxRandom } from '../../../../src/3d/fx/fxRandom.js';
import { createConveyor3D } from '../../kit/tasmociag3d.js';
import { bellSceneZ, buildOrePierScene, buildOreVacScene, buildOreYardScene } from '../ruda/scena.js';
import { KOMORA } from '../wytop/geometria.js';
import { DSP, PHASE_NAMES, STAN, UNITS_PER_TON, createMeltChamber } from '../wytop/komora.js';
import { WYTOP_KOCIOL_DLA_LINII, copyWytopValues, createWytopValues, setLineComposition } from '../wytop/wspolneTSL.js';
import { WytopObraz } from '../wytop/obraz.js';
import { GAZ } from '../wytop/gaz.js';
import { createWytopGaz } from '../wytop/gazKrok.js';
import { createGasInput, createGasPacker, gasBodyOf } from '../wytop/gazWejscie.js';
import { METALE, metalOf } from '../wytop/metale.js';
import { buildMeltDeckScene } from '../wytop/scena.js';
import { ZlozenieObraz } from '../formowanie/obrazZlozenia.js';
import { LiniaObraz } from '../formowanie/obrazLinii.js';
import { createLineSparks } from '../formowanie/iskry.js';
import { createScaleDebris } from '../formowanie/zgorzelina.js';
import { GAL, GAL_N, LIN_STAN, metalShare } from '../formowanie/linia.js';
import { NOZ } from '../dzielenie/model.js';
import { DzielenieObraz } from '../dzielenie/obraz.js';
import { PASS_Y as DZ_PASS_Y } from '../dzielenie/geometria.js';
import { KociolObraz } from '../kociol/obraz.js';
import { KOMPLEKS } from './uklad.js';
import { heightFactor, hutaZOf, installHeightHook, mapZ, unmapZ } from './wysokosci.js';
import { buildBatteryChimneyScene, buildBatterySeamScene, buildBatteryWarehouseScene } from './bateriaBryly.js';
import {
  GAZ_B, KOLEKTOR, KOMINY_B, KOMINY_WYLOT, KOSZ_ZLOMU, KOTLY, LINIA_B, MAGAZYN_BATERII, RUDA_STANOWISK, RURY, STANOWISKA, STATEK, STATKI_PODGLAD, ZAWORY,
  stationInitB
} from './ukladBaterii.js';
import { MagazynObraz } from './magazynObraz.js';
import { KO, MG, MG_CAP, MG_N, MG_ST, ML } from './magazyn.js';
import { KOM, KOMIN } from './komin.js';
import { createBattery, createBatteryOreController } from './bateria.js';
import { createEventLog, createOreStations, localOreTransport, profStat } from './rudaBaterii.js';
import { RudaObraz, RudaPartia, holdPoseXform } from '../ruda/obraz.js';
import { RudaPyl, RudaPylPartia } from '../ruda/pyl.js';
import { GRAIN, TRAIT_SCALES, oreOf } from '../ruda/rudy.js';
import { SHIP_POSE, STATE as RS, TUNE as RTUNE } from '../ruda/stanowisko.js';
import { CIAG, createShipThrust, shipMass } from './ciagStatku.js';
import { RUN_CN, SNAP } from '../ruda/ruda.worker.js';
import { createPlume } from './smuga.js';
import { SmugaObraz } from './smugaTSL.js';
import { GalezieObraz } from './galezieObraz.js';
import { createStepSpreader } from './rozkladKroku.js';
import { createLineFreeze } from './zamrozenieLinii.js';
import { VAC_GROUPS, mergedVacScenes } from './scalBudowli.js';

const DEG = Math.PI / 180;
const LIFT = KOMPLEKS.LIFT;
const YK = KOMPLEKS.YK;
const L = KOMPLEKS.L;
/** Krok symulacji [s] (jak strony elementu i kompleksu). */
const DT = KOMPLEKS.DT;
const UT = UNITS_PER_TON;
/** Komin stacji dmuchawy rudy: udział pyłu uchodzącego z cyklonu (jak `montaz.js`). */
const PYL_UDZIAL = 0.004;
/**
 * ROZBIEG STRONY (tryb na żywo): model baterii w swoim rozbiegu (stanowiska w trybie szybkim, bez obrazu, gazu i wizualiów)
 * do ZGODY na pierwszy zrzut (stal, ok. 110 s symulacji); od zgody z obrazem (stanowiska w trybie pełnym — ciała w kadrze od
 * pierwszej klatki, pola gazu, iskry, zgorzelina, kłęby smugi) do pierwszego metalu na wardze (koniec rozbiegu modelu) i OGON
 * `OGON_S` s dalej (migawki rudy z ostatnich L + 2 kroków). Pierwsza klatka: stal leje gałęzią, miedź w procesie, glin czeka.
 */
export const OGON_S = 2.5;
/**
 * (etap 8) WIDOK KOMORY ZAMROŻONY NA KOŃCU KROKU: obraz komory (`WytopObraz.apply` / `frame`) czyta tę kopię, nie widok
 * komory liczony w biegu — przy rozkładzie kroku na klatki komora liczy już krok n + 1, a obraz wszystkich podsystemów
 * przenika parę (n − 1, n). Kopiowane pola czytane przez `WytopObraz.frame` i liczniki instancji; bufory instancji (ziarna,
 * granulki, krople, iskry, błyski) to tablice komory — wysyłka zakresów tylko w `apply` (koniec kroku), a widok komory pisze
 * je dopiero na końcu następnego kroku (`writeView` w drugiej połowie), więc GPU ma stan z końca kroku.
 */
function frozenViewOf(V) {
  const copy = (a) => new a.constructor(a.length);
  return {
    metal: V.metal, stan: copy(V.stan), stanPrev: copy(V.stanPrev), counters: copy(V.counters), mody: copy(V.mody),
    ziarna: V.ziarna, nZiarna: 0, nTasma: 0, nLot: 0, nKupa: 0, kry: copy(V.kry), nKry: 0,
    granulki: V.granulki, nGranulki: 0, krople: V.krople, nKrople: 0, iskry: V.iskry, nIskry: 0,
    masa: copy(V.masa), masaPrev: copy(V.masaPrev), masaOn: 0, blyski: copy(V.blyski), zmarszczki: copy(V.zmarszczki), gaz: V.gaz, gazRura: copy(V.gazRura)
  };
}
/** Kopia widoku komory `V` do widoku zamrożonego `F` (koniec kroku; bez alokacji). */
function freezeView(F, V) {
  F.stan.set(V.stan); F.stanPrev.set(V.stanPrev); F.counters.set(V.counters); F.mody.set(V.mody);
  F.nZiarna = V.nZiarna; F.nTasma = V.nTasma; F.nLot = V.nLot; F.nKupa = V.nKupa;
  F.kry.set(V.kry); F.nKry = V.nKry; F.nGranulki = V.nGranulki; F.nKrople = V.nKrople; F.nIskry = V.nIskry;
  F.masaOn = V.masaOn;
  if (V.masaOn) { F.masa.set(V.masa); F.masaPrev.set(V.masaPrev); }
  F.blyski.set(V.blyski); F.zmarszczki.set(V.zmarszczki); F.gazRura.set(V.gazRura);
}
/** Wysokość komory `yk` (układ komory) nad płaszczyzną gry w scenie (1:1). */
const chamberZ = (yk) => yk - KOMORA.deckY + LIFT;
const nextTask = () => new Promise((ok) => setTimeout(ok, 0));

/**
 * Montaż baterii w scenie Core3D. `root` — grupa w układzie kompleksu; `toLocal(gx, gy, out)` — świat gry → kompleks
 * (kamera); `toWorld(x, z, out)` — kompleks → świat gry; `sunChamber()` / `sunStation()` — kierunek ku słońcu (x, y w górę,
 * z) w układzie komory / stanowiska; `sunOpts` / `oreSunOpts` — słońce budowli zestawu; `layers` — warstwy BG / FG.
 * `zywa` — bateria na żywo (domyślnie) albo podgląd układu; `worker` — stanowiska rudy w workerach (false — ten sam
 * protokół na wątku strony); `gasOn` / `gasPreset` — pola gazu komór; `heatOn` — drganie gorąca z góry; `pyl` — pył rudy;
 * `ogon` — sekundy rozbiegu z obrazem; `interiors` (podgląd) — wnętrza komór w spoczynku.
 * (etap 8) `rozklad` — krok baterii rozłożony na klatki (`rozkladKroku.js`; false — pełne kroki jak przed etapem, A/B
 * `?rozklad=0`); `scal` — odkurzacze trzech stanowisk rudy jako jedna budowla zestawu (te same instancje, bez lamp —
 * oświetlenie bez zmian; 3 rysunki zamiast 9; false — osobno, A/B `?scal=0`).
 * (K2-P, wydajność bez zmiany obrazu) `rudaBufor` — podwójny bufor obrazu rudy: migawki stanowisk liczą się do kopii
 * roboczych w klatkach przed końcem kroku, w klatce końca kroku zostaje zamiana buforów i wysyłka (`?rudaBufor=0` —
 * dawna ścieżka; w biegu `setRudaBufor`); `liniaWczesniej` — jednostka linii (linia, dzielenie, magazyn, separator,
 * sterownik) w klatce przed końcem kroku, obraz linii z kopii stanu z końca kroku (`zamrozenieLinii.js`;
 * `?liniaWczesniej=0`, w biegu `setLiniaWczesniej`); `kopceGora` — stosy zasieków przed resztą rysunków passa (domyślnie
 * wyłączone, `?kopceGora=1`); `kopceDal` — D-20: z daleka (ziarno < ok. 1,5 px) tylko wierzchnia warstwa stosu
 * zasieku (domyślnie wyłączone, `?kopceDal=1` — zmienia obraz, czeka na kadry w rozrzucie bazy).
 * Wynik: { build(), runUp(), frame(view), advance(simDt), stepN(n, tail), ships(), battery(), audit(), stats(), … }.
 */
export function createBatteryMount({
  root, style, toLocal, toWorld = null, sunChamber, sunStation, sunOpts, oreSunOpts, layers = { bg: 1, fg: 2 },
  zywa = true, worker = true, gasOn = true, gasPreset = 1, heatOn = true, pyl = true, ogon = OGON_S, interiors = true,
  rozklad = true, scal = true, rudaBufor = true, liniaWczesniej = true, kopceGora = false, kopceDal = false,
  obudowa = 0,
  onProgress = null, onError = (t) => console.error(t)
}) {
  installHeightHook();
  const HZ = heightFactor('gra', 'true');
  const FRAME = portModuleFrame(0, 0, -Math.PI / 2);
  const TICK = { daylight: 0.35, lampPower: 1.15 };
  const X = {
    root, zywa, B: [], kotly: [], wnetrza: [], tasmy: [], stacje: [], zl: null, lineU: null, deck: null, built: false, buildMs: {},
    live: false, alpha: 1, visuals: false, bat: null, ore: null, oreMs: 0, linia: null, dz: null, galezie: null, smuga: null, plume: null,
    lineKettle: 1, lineMetalNow: -1,
    // KSIĘGA NA ŻYWO: złe kroki (bilans / styki / elementy ≠ 0), najgorszy bilans, próbki co 1 s (konta, rytm)
    ledger: { on: true, bad: 0, firstBad: null, worst: 0, worstStyk: 0, steps: 0, every: 60, samples: [], max: 2400 },
    // ZDARZENIA (kolejka `until` strony): zrzuty, zmiany metalu, obroty statków, gotowość, wargi — narastające numery
    ev: createEventLog(400), seenEv: 0,
    timing: { stepMs: 0, stepMax: 0, steps: 0, runUpMs: 0, tailMs: 0, runUpSteps: 0, stalls: 0 },
    prof: { page: new Float64Array(1024), n: 0, step: new Float64Array(1024), sn: 0 },
    // (etap 8) ROZBICIE KLATKI [ms] (zerowane na początku `frame`; czyta sonda harnessu): 0 — krok (wszystko w `advance`),
    // 1 — komory (jednostki kotłów), 2 — linia z całością, 3 — wizualia kroku i księga (`afterStep`), 4 — klatka rudy
    // (migawki, maszyny, obraz stanowisk), 5 — cała klatka montażu, 6 — jednostek kroku w klatce, 7 — kroków skończonych
    fp: new Float64Array(8),
    // (etap 8) ROZKŁAD KROKU NA KLATKI (`rozkladKroku.js`) i stan obrazu z końca kroku (komory, doki żużla)
    spreader: zywa && rozklad ? createStepSpreader({ dt: DT, lineEarly: liniaWczesniej }) : null,
    docFill: new Float64Array(3), docHeat: new Float64Array(3),
    // (K2-P) linia przed klatką końca kroku: stan linii dla obrazu zamrożony na końcu kroku (`useFrozen` — obraz czyta kopię)
    liniaW: !!(zywa && liniaWczesniej), lf: createLineFreeze(), useFrozen: false,
    // (K2-P) kopce: stosy zasieków przed resztą passa (`gora`), D-20 — z daleka tylko wierzchnia warstwa (`dal`)
    kopce: { gora: !!kopceGora, dal: !!kopceDal, tylkoWierzch: false, ziarnoPx: 0, przelaczen: 0 }
  };

  /** Grupa ramki (początek w środku komory / linii, podniesiona o LIFT, hak wysokości) z układem komory w środku. */
  function chamberFrame(x, z, name) {
    const host = new THREE.Group();
    host.name = name;
    host.position.set(x, -z, LIFT);
    host.userData.hutaZ = HZ;
    root.add(host);
    const inner = new THREE.Group();
    inner.name = `${name} (układ komory)`;
    inner.matrixAutoUpdate = false;
    inner.matrix.fromArray(portHubMatrixElements(FRAME)).multiply(new THREE.Matrix4().makeTranslation(0, -KOMORA.deckY, 0));
    host.add(inner);
    return inner;
  }
  function mkBuilding(scene, name, parent = root) {
    const b = new PortBuilding3D({ layout: { id: name }, scene, style, frame: FRAME, name });
    for (const set of Object.values(b.meshes)) for (const m of set) m.frustumCulled = false;
    parent.add(b.root);
    b.setLayers(layers.bg, layers.fg);
    X.B.push(b);
    return b;
  }
  /**
   * (etap 8) Odkurzacz w budowli scalonej (`vac.dx` — przesunięcie stanowiska): macierze grup liczone w układzie stanowiska
   * sprzężone z przesunięciem, M' = T(dx) · M · T(−dx) (instancje scalonej budowli leżą o dx dalej wzdłuż x).
   */
  const _cj = new THREE.Matrix4();
  const _cjb = new THREE.Matrix4();
  function vacShift(vac) {
    if (!vac.dx) return;
    const R = vac.scene.rig;
    const G = vac.uniforms.uGroup.value;
    _cjb.makeTranslation(-vac.dx, 0, 0);
    for (const k of VAC_GROUPS) {
      const M = G[R[k]];
      _cj.makeTranslation(vac.dx, 0, 0).multiply(M).multiply(_cjb);
      M.copy(_cj);
    }
  }
  /** Odkurzacz w pozycji spoczynkowej (podgląd): suwnica i wózek w postoju, dzwon pod wysięgnikiem; zrębnica przy statku. */
  function vacAtRest(vac, geo, shipAtBerth) {
    const R = vac.scene.rig;
    const G = vac.uniforms.uGroup.value;
    G[R.gantry].identity();
    G[R.trolley].identity();
    const bellZ = bellSceneZ(geo.bell.parkY);
    G[R.bell].makeTranslation(0, bellZ, 0);
    const hoseTopZ = k7HeightToZ(R.ref.hoseTop);
    const len = Math.max(4, hoseTopZ - (bellZ + R.ref.hoseEnd));
    G[R.hose].makeScale(1, len / 0.42, 1).setPosition(R.ref.trolleyX, hoseTopZ, R.ref.gantryZ);
    const pipeLen = R.ref.pipeEndX - (R.ref.trolleyX + 14);
    G[R.boomPipe].makeScale(Math.max(1e-3, pipeLen), 1, 1).setPosition(R.ref.trolleyX + 14, 0, 0);
    if (shipAtBerth) G[R.ship].identity(); else G[R.ship].makeScale(0, 0, 0);
    vacShift(vac);
  }

  // ---------------------------------------------------------------------------------------------------------------------
  // MODEL (tryb na żywo): bateria w trybie 'external' — stanowiska rudy strony podaje sterownik stanowisk
  const bat = zywa ? createBattery({ q: 1, ore: 'external', full: true }) : null;
  X.bat = bat;
  const IMG = bat ? bat.image() : null;
  // wizualia kroku (jak w `montaz.js`): iskry i zgorzelina linii, iskry szczeliny noża, wejście pól gazu
  const lineSparks = createLineSparks(23);
  const scaleDebris = createScaleDebris(31);
  const kerfSpark = new Float64Array(2);
  const kolOut = new Float64Array(5);
  const shareOut = new Float64Array(2);
  // SMUGA: wyloty — trzy kominy (gaz procesu kotła i) i trzy kominki dmuchaw rudy (pył stanowiska i)
  const PLUME_EMITTERS = [
    ...KOTLY.map((K, i) => ({ x: KOMINY_WYLOT[i][0], y: KOMINY_WYLOT[i][1], z: KOMINY_WYLOT[i][2], r: KOMIN.stack.mouthR, kind: 0 })),
    ...STANOWISKA.map((st) => ({ x: st.geo.blower.x + 104 + st.dx, y: 418, z: st.geo.blower.z - 44, r: 13, kind: 1 }))
  ];
  const plume = zywa ? createPlume({ rng: fxRandom, emitters: PLUME_EMITTERS }) : null;
  X.plume = plume;
  const dustSt = STANOWISKA.map(() => ({ last: -1, flow: 0 }));
  X.dustSt = dustSt;

  // ---------------------------------------------------------------------------------------------------------------------
  // BUDOWA
  async function build() {
    const progress = (t) => { if (onProgress) onProgress(t); };
    let tb = performance.now();
    const lap = (name) => { const t = performance.now(); X.buildMs[name] = +(t - tb).toFixed(1); tb = t; };
    // (etap 8, start) workery stanowisk rudy budują stanowiska RÓWNOLEGLE z budową obrazu na wątku strony
    if (zywa) oreStart();
    // --- RAMKA LINII: otoczenie z opcją baterii (zestaw wartości LINII — osobny egzemplarz; materiały linii, otoczenia
    // i światło linii pod kotłami czytają go z `userData.wytop`)
    const lineRoot = chamberFrame(LINIA_B.x, LINIA_B.z, 'Linia baterii (ramka linii, nad płaszczyzną gry o LIFT)');
    X.lineRoot = lineRoot;
    const U = createWytopValues();
    U.sunColor.value.set(...PORT_SPACE_LIGHT.sunColor);
    U.ambient.value.set(0.1, 0.12, 0.165);
    U.light.value.set(0, 0, 0, 0);
    if (zywa) setLineComposition(U, METALE, 0, 0);
    X.lineU = U;
    lineRoot.userData.wytop = U;
    X.zl = new ZlozenieObraz({
      root: lineRoot, U, bayInlet: true, exitOpen: true, vessel: false,
      battery: {
        kettles: KOTLY.map((K) => ({ dx: K.dx, dz: K.dz })),
        gasUnderY: GAZ_B.y + YK,
        branches: RURY.map((R) => ({ path: R.path, cx: R.pts[0][0], cz: R.pts[0][2], lip: KOTLY[R.kociol].dz === 0, supports: R.podpory })),
        collector: KOLEKTOR, valves: ZAWORY,
        // (etap 6) rury gałęzi jako przewody pola, kolektor i zawory gałęzi rysuje `GalezieObraz` — w otoczeniu zostaje
        // zamknięta rura pod kołnierzem kotła (do `fieldFrom` drogi) i wylewka K-S od kolektora
        // i każdy z trzech doków żużla pokazuje wypełnienie ze swojego kotła (`docks3`)
        ...(zywa ? { fieldFrom: GalezieObraz.OPEN_FROM, fieldKol: true, docks3: true } : {})
      }
    });
    X.zl.setLayers(layers.bg);
    X.zl.frame(0, 0, 0, 0, 0);
    lap('otoczenie i linia');
    // --- TRZY KOTŁY: wzorzec wyglądu (jeden graf), wnętrza komór (na żywo — komory modelu; podgląd — w spoczynku)
    for (const K of KOTLY) {
      const kRoot = chamberFrame(K.x, K.z, `Kocioł ${K.id} ${K.metal} (ramka komory)`);
      const kociol = new KociolObraz({ root: kRoot, numer: K.numer, metal: K.metalIdx, line: { U, LU: X.zl.LU }, offset: [K.dx, 0, K.dz], obudowa });
      kociol.setLayers(layers.bg);
      const rec = { K, kociol, kRoot, c: null };
      X.kotly.push(rec);
      if (!zywa && !interiors) continue;
      const sim = zywa ? bat.chambers[K.i] : createMeltChamber({ seed: 7 + K.i, metal: K.metalIdx, auto: false, feeder: false });
      const w = new WytopObraz({ root: kRoot, sim });
      w.oxygen.visible = false;
      w.setLayers(layers.bg);
      const c = { K, sim, w, live: zywa, M: metalOf(K.metalIdx), gaz: null, fv: zywa ? frozenViewOf(sim.view) : null };
      if (zywa && gasOn) {
        c.gaz = createWytopGaz(Core3D, { root: kRoot, preset: gasPreset, layer: layers.bg, metal: c.M });
        c.gasIn = createGasInput();
        c.gasPacker = createGasPacker();
        c.gasBody = new Float64Array(5);
        c.gasMach = new Float64Array(6);
        c.gasHeat = { x: 0, y: 0, size: 1, time: 0, strength: 1 };
        c.gasFrame = { cam: [0, 0, 0], alpha: 1, frame: 0, body: c.gasBody, on: true, heat: null, mach: c.gasMach };
      }
      X.wnetrza.push(c);
      rec.c = c;
    }
    lap('kotły');
    // --- LINIA NA ŻYWO: struga, rękaw, pasmo, walcownia, dzielenie, zwijanie (te same moduły co `montaz.js`)
    if (zywa) {
      const wsp = X.wnetrza[1].w;
      X.linia = new LiniaObraz({ root: lineRoot, U, zl: X.zl, sparkMaterial: wsp.sparks.mesh.material, sparkData: lineSparks.data, scaleData: scaleDebris.data });
      X.linia.setLayers(layers.bg);
      X.dz = new DzielenieObraz({ root: lineRoot, U, LM: X.linia.LM, zl: X.zl, stations: X.linia.ST.array });
      X.dz.setLayers(layers.bg);
      // GAŁĘZIE, KOLEKTOR, ZAWORY GAŁĘZI, LISTWY ZBIORNIKÓW (konstrukcja w materiale strefy huty — ramka kotła K-S, metal
      // i pole — ramka linii)
      X.galezie = new GalezieObraz({ lineRoot, kRoot: X.kotly[1].kRoot, kettleMaterial: X.kotly[1].kociol.material, kettleState: X.kotly[1].kociol.state, lineU: U });
      X.galezie.setLayers(layers.bg);
      // (etap 7b) MAGAZYN TRZECH METALI I KOSZ ZŁOMU: ramka linii (układ komory linii — wyroby, suwnice, stoły, kosz
      // przesunięte o środek ramki linii w kompleksie), materiały partii dzielenia (0 nowych materiałów)
      X.mob = new MagazynObraz({ root: lineRoot, dz: X.dz, layout: MAGAZYN_BATERII, origin: [LINIA_B.x, LINIA_B.z], kosz: KOSZ_ZLOMU });
      X.mob.setLayers(layers.bg);
      lap('linia i gałęzie');
    }
    // --- STANOWISKA RUDY i TAŚMY
    const beltLight = {
      sunDir: { value: new THREE.Vector3(0.4, 0.3, 0.87).normalize() }, sunColor: { value: new THREE.Vector3(...PORT_SPACE_LIGHT.sunColor) },
      ambient: { value: new THREE.Vector3(0.11, 0.118, 0.14) }, light: { value: new THREE.Vector4(1, 1, 1, 0) }
    };
    X.beltLight = beltLight;
    for (const st of STANOWISKA) {
      const g = new THREE.Group();
      g.name = `Stanowisko rudy ${st.id}`;
      g.position.x = st.dx;
      root.add(g);
      const yard = mkBuilding(buildOreYardScene(st.geo, style, { galeria: false, nearZ: st.platform[1] }), `Zasiek ${st.id}`, g);
      const pier = mkBuilding(buildOrePierScene(st.geo), `Pirs ${st.id}`, g);
      // (etap 8) odkurzacze trzech stanowisk — jedna budowla (niżej), tu widok stanowiska: rig z grupami scalonej budowli
      const vac = scal ? { scene: { rig: null }, uniforms: null, dx: st.dx } : mkBuilding(buildOreVacScene(st.geo), `Odkurzacz ${st.id}`, g);
      for (const b of [yard, pier, vac]) if (b.setSun) b.setSun(oreSunOpts);
      const beltRoot = new THREE.Group();
      beltRoot.name = `Taśma ${st.id}`;
      beltRoot.matrixAutoUpdate = false;
      beltRoot.matrix.fromArray(portHubMatrixElements(FRAME));
      g.add(beltRoot);
      const c = createConveyor3D({ track: st.geo.belt.track, name: `Tasma_${st.id}`, mapY: (y) => (y > 116 ? (y - 116) * 0.42 : y - 116), light: beltLight });
      c.mesh.layers.set(layers.bg);
      beltRoot.add(c.mesh);
      X.tasmy.push(c);
      X.stacje.push({ st, yard, pier, vac });
    }
    if (scal) {
      // ODKURZACZE TRZECH STANOWISK — jedna budowla zestawu (bez lamp, kanałów i napisów: oświetlenie bez zmian), 3 rysunki
      // zamiast 9; macierze grup ustawia `vacAtRest` / `oreMachines` w układzie stanowiska, sprzężone z przesunięciem
      const M = mergedVacScenes(STANOWISKA.map((st) => buildOreVacScene(st.geo)), STANOWISKA.map((st) => st.dx));
      const b = mkBuilding(M.scene, 'Odkurzacze stanowisk rudy');
      b.setSun(oreSunOpts);
      X.vacs = b;
      X.stacje.forEach((s, i) => { s.vac.scene.rig = M.rigs[i]; s.vac.uniforms = b.uniforms; });
    }
    for (const s of X.stacje) vacAtRest(s.vac, s.st.geo, !zywa && STATKI_PODGLAD.some((q) => q.x === s.st.dx && q.heading === -Math.PI / 2));
    beltLight.sunDir.value.copy(X.stacje[0].yard.uniforms.uSunDirW.value);
    lap('stanowiska rudy');
    // --- SZEW BATERII z magazynami (jedna budowla) i KOMINY
    {
      const sc = buildBatterySeamScene(style, { liveTanks: zywa });
      // (etap 7b) na żywo suwnice rysuje obraz magazynu; strefy metali i części stałe kosza złomu — w obu trybach
      const mg = buildBatteryWarehouseScene(style, { cranes: !zywa, strefy: true, kosz: true });
      for (const [set, kinds] of Object.entries(mg.sets)) for (const [kind, list] of Object.entries(kinds)) for (let i = 0; i < list.length; i++) sc.sets[set][kind].push(list[i]);
      sc.plates.push(...mg.plates);
      sc.labels.push(...mg.labels);
      for (const l of mg.lamps) if (sc.lamps.length < 8) sc.lamps.push(l);
      X.seamScene = sc;
      X.magScene = mg;
      // (kominów do szwu nie scalamy: 8 lamp szwu sięga ich instancji — scalenie zmieniłoby oświetlenie kominów)
      X.seam = mkBuilding(sc, 'Szew baterii');
    }
    X.chim = mkBuilding(buildBatteryChimneyScene(style), 'Kominy baterii');
    for (const b of [X.seam, X.chim]) b.setSun(oreSunOpts);
    // pokład wytopu (budowla zestawu poza sceną): niesie tylko kierunek słońca sceny dla taśm komór
    X.deck = new PortBuilding3D({ layout: { id: 'wytop' }, scene: buildMeltDeckScene(style), style, frame: FRAME, name: 'Pokład wytopu (słońce)' });
    X.deck.setSun(sunOpts);
    const sc = sunChamber();
    for (const { w } of X.wnetrza) w.setSun(...sc, X.deck.uniforms.uSunDirW.value);
    U.sunDir.value.set(sc[0], sc[1], sc[2]).normalize();
    for (const { kociol } of X.kotly) kociol.setSun(sc, [U.sunColor.value.x, U.sunColor.value.y, U.sunColor.value.z], [U.ambient.value.x, U.ambient.value.y, U.ambient.value.z]);
    if (X.galezie) X.galezie.setSun(sc);
    lap('budowle');
    // --- STANOWISKA RUDY NA ŻYWO (workery, sterownik = model baterii), obraz rudy (partia stanowisk), SMUGA
    if (zywa) {
      progress('stanowiska rudy: workery');
      await buildOre();
      lap('stanowiska rudy (workery, obraz)');
      // (etap 8, start) ROZBIEG MODELU (część bez obrazu) równolegle z rozgrzewką pipeline'ów niżej — kompilacja idzie w
      // procesie GPU, wątek strony czeka; ten sam przebieg (kroki do zgody na pierwszy zrzut nie zależą od chwili)
      phase1 = runUpPhase1();
    }
    // --- ROZGRZEWKA (wszystko przed pierwszą klatką)
    root.updateMatrixWorld(true);
    root.traverse((o) => { if ((o.isMesh || o.isPoints || o.isLine) && hutaZOf(o) !== 1) o.frustumCulled = false; });
    progress('rozgrzewka: budowle');
    const bm = [];
    for (const b of X.B) for (const set of Object.values(b.meshes)) bm.push(...set);
    await Core3D.warmup.now(bm, { name: 'bateria: budowle' }); lap('rozgrzewka: budowle');
    await Core3D.warmup.now(X.tasmy.map((c) => c.mesh), { name: 'bateria: taśmy rudy' }); lap('rozgrzewka: taśmy');
    await Core3D.warmup.now(X.zl.warmupMeshes(), { name: 'bateria: otoczenie' }); lap('rozgrzewka: otoczenie');
    await Core3D.warmup.now(X.kotly.flatMap((k) => k.kociol.warmupMeshes()), { name: 'bateria: kotły' }); lap('rozgrzewka: kotły');
    progress('rozgrzewka: wnętrza komór');
    for (const { w, K, gaz } of X.wnetrza) {
      const wm = w.warmupMeshes();
      await Core3D.warmup.now(wm.plain, { name: `bateria: komora ${K.id}` });
      await Core3D.warmup.now(wm.instanced, { name: `bateria: komora ${K.id} — partie`, variant: WARIANT_INSTANCJI });
      if (gaz) {
        root.updateMatrixWorld(true);
        await Core3D.warmup.now(gaz.meshes.volume, { name: `bateria: gaz ${K.id}` });
        await Core3D.warmup.now(gaz.meshes.heat, { name: `bateria: gaz ${K.id} — drganie` });
      }
    }
    lap('rozgrzewka: wnętrza');
    if (zywa) {
      progress('rozgrzewka: linia, dzielenie, gałęzie, ruda, smuga');
      root.updateMatrixWorld(true);
      await Core3D.warmup.now(X.linia.warmupMeshes(), { name: 'bateria: pasmo' });
      await Core3D.warmup.now(X.linia.warmupInstanced(), { name: 'bateria: iskry linii', variant: WARIANT_INSTANCJI });
      await Core3D.warmup.now(X.dz.warmupMeshes(), { name: 'bateria: ostrze' });
      await Core3D.warmup.now(X.dz.warmupInstanced(), { name: 'bateria: arkusze', variant: WARIANT_INSTANCJI });
      await Core3D.warmup.now(X.galezie.warmupMeshes(), { name: 'bateria: gałęzie rur' });
      await Core3D.warmup.now(X.mob.warmupInstanced(), { name: 'bateria: magazyn i kosz', variant: WARIANT_INSTANCJI });
      const O = X.ore;
      await Core3D.warmup.now([...O.partia.warmupMeshes(), ...(O.pylPartia ? O.pylPartia.warmupMeshes() : []), ...O.obrazy.flatMap((o) => o.warmupMeshes()), ...X.smuga.warmupMeshes()], { name: 'bateria: ruda (partia, podkłady, ładownie, pył), smuga', variant: WARIANT_INSTANCJI });
      lap('rozgrzewka: linia i ruda');
    }
    X.built = true;
  }

  // ---------------------------------------------------------------------------------------------------------------------
  // STANOWISKA RUDY NA ŻYWO + SMUGA
  /** (etap 8, start) Workery stanowisk rudy: utworzenie i budowa stanowisk w tle (obraz — `buildOre`). */
  function oreStart() {
    const sunSt = sunStation();
    const O = { B: null, ctl: null, obrazy: [], pyly: [], partia: null, pylPartia: null, cost: { page: new Float64Array(512), compose: new Float64Array(512), n: 0 } };
    X.ore = O;
    O.controller = createBatteryOreController(bat, { prof: X.fp });
    // pył dmuchaw z migawki (po zapisie migawki do obrazu — jak dotąd)
    const dust = (i, v, q) => {
      const x = v.extra;
      if (O.pyly[i] && x[SNAP.nEvents] > 0) {
        const s = v.state;
        O.jet[0] = s[RS.jetX]; O.jet[1] = s[RS.jetY]; O.jet[2] = s[RS.jetZ];
        O.pyly[i].spawn(v.events, x[SNAP.nEvents], q.t1, O.jet, q.dt);
      }
    };
    O.B = createOreStations({
      count: STANOWISKA.length, initOf: (i) => stationInitB(i, { fast: true }), sun: sunSt, transport: worker ? null : localOreTransport(),
      controller: O.controller, onError,
      // (K2-P) podwójny bufor obrazu rudy: przygotowanie migawki (kopie robocze) przed klatką końca kroku, zamiana w niej
      ...(rudaBufor ? {
        onPrepare: (i, v) => O.obrazy[i].prepareSnapshot(v),
        onCommit: (i, v, q) => { O.obrazy[i].commitSnapshot(); dust(i, v, q); }
      } : {
        onSnap: (i, v, q) => { O.obrazy[i].applySnapshot(v); dust(i, v, q); }
      })
    });
    O.jet = [0, 0, -1];
    O.ctl = O.B.ctl;
    O.B.deferSnaps = true;
    O.B.init();
  }
  async function buildOre() {
    const sunSt = sunStation();
    if (!X.ore) oreStart();
    const O = X.ore;
    await O.B.ready;
    const oreRoot = new THREE.Group();
    oreRoot.name = 'Ruda stanowisk (partia)';
    oreRoot.matrixAutoUpdate = false;
    oreRoot.matrix.fromArray(portHubMatrixElements(FRAME));
    root.add(oreRoot);
    O.root = oreRoot;
    const capFg = RTUNE.bodiesHold + RTUNE.pipeCap;
    let capBg = 0;
    for (const S of O.B.st) capBg = Math.max(capBg, S.layout.movingLen / 12 - capFg);
    O.partia = new RudaPartia({ root: oreRoot, geo: STANOWISKA[0].geo, caps: { fg: capFg, bg: capBg }, slots: STANOWISKA.length });
    if (pyl) O.pylPartia = new RudaPylPartia({ bgGroup: O.partia.bgGroup, fgGroup: O.partia.fgGroup, slots: STANOWISKA.length });
    for (const st of STANOWISKA) {
      const g = new THREE.Group();
      g.name = `Ruda ${st.id}`;
      g.position.set(st.dx, 0, 0);
      oreRoot.add(g);
      O.partia.setOffset(st.i, st.dx);
      const ob = new RudaObraz({ root: g, geo: st.geo, tune: RTUNE, sunDir: X.stacje[st.i].yard.uniforms.uSunDirW.value, layout: O.B.st[st.i].layout, belt: false, partia: O.partia, slot: st.i, double: rudaBufor });
      ob.setSun(...sunSt);
      ob.setLayers(layers.bg, layers.fg);
      const ore = oreOf(RUDA_STANOWISK[st.i]);
      ob.setOre(ore);
      O.obrazy.push(ob);
      if (O.pylPartia) {
        O.pylPartia.setOffset(st.i, st.dx);
        const p = new RudaPyl({ bgGroup: ob.bgGroup, fgGroup: ob.fgGroup, partia: O.pylPartia, slot: st.i });
        p.setOre(ore);
        O.pyly.push(p);
      }
    }
    oreRoot.userData.ruda = O.obrazy[0].V;
    // (K2-P) kopce: wielkość ziarna do progu D-20 (największa ruda × średnia skala cech — miara shadera: r · 1,7 · ppu)
    O.grainRef = O.obrazy.map((ob) => ob.U.grain.value.x * (TRAIT_SCALES[0] + TRAIT_SCALES[3]) / 2);
    if (X.kopce.gora) O.partia.setStacksFirst(true);
    O.B.deferSnaps = false;
    O.B.pump();
    // SMUGA: jedna partia — dym trzech kominów (barwa metalu kotła) i pył trzech kominków dmuchaw (barwa rudy, D-14)
    const smRoot = new THREE.Group();
    smRoot.name = 'Smuga kominów i dmuchaw';
    smRoot.matrixAutoUpdate = false;
    smRoot.matrix.fromArray(portHubMatrixElements(FRAME));
    root.add(smRoot);
    X.smuga = new SmugaObraz({ root: smRoot, cap: plume.cap, above: HZ, dustAbove: HZ, perSource: PLUME_EMITTERS.length });
    X.smuga.setLayers(layers.bg);
    const M0 = metalOf(1);
    X.smuga.setColors(M0.gasSmoke, M0.gasFume, oreOf(RUDA_STANOWISK[1]).dustColor);
    for (let i = 0; i < KOTLY.length; i++) { const M = metalOf(KOTLY[i].metalIdx); X.smuga.setSourceColors(i, M.gasSmoke, M.gasFume, oreOf(RUDA_STANOWISK[i]).dustColor); }
    for (let i = 0; i < STANOWISKA.length; i++) { const M = metalOf(KOTLY[i].metalIdx); X.smuga.setSourceColors(KOTLY.length + i, M.gasSmoke, M.gasFume, oreOf(RUDA_STANOWISK[i]).dustColor); }
    X.smuga.setSun(...sunSt);
    O.plumeCam = [0, 0, 0];
    O.B.afterStep = afterStep;
  }

  // ---------------------------------------------------------------------------------------------------------------------
  // KROK STRONY: `O.B.step(snap)` → sterownik stanowisk = krok baterii; po nim wizualia i księga (`afterStep`)
  const pin = plume ? plume.inp : null;
  /** Wizualia kroku, gaz, smuga i księga po kroku baterii n (wołane z kroku stanowisk — bez rozkazów). */
  function afterStep(n, ctl) {
    if (!bat || bat.steps !== n) return;
    const tA = performance.now();
    afterStepBody(n, ctl);
    X.fp[3] += performance.now() - tA;
  }
  function afterStepBody(n, ctl) {
    // (etap 8) obraz komór i doków żużla ze stanu KOŃCA kroku n (komory mogą liczyć już krok n + 1 w następnych klatkach)
    for (const c of X.wnetrza) if (c.fv) freezeView(c.fv, c.sim.view);
    for (let i = 0; i < KOTLY.length; i++) { X.docFill[i] = bat.slagDocks[i].fill(); X.docHeat[i] = bat.slagDocks[i].state.heat; }
    // (K2-P) linia przed klatką końca kroku: obraz linii, dzielenia, magazynu i separatora ze stanu KOŃCA kroku n (kopia —
    // jednostka linii kroku n + 1 liczy się w następnych klatkach); po wyłączeniu obraz wraca do modelu dopiero teraz
    // (model linii = stan końca kroku n — w tym kroku jednostka linii mogła już pójść wcześniej)
    if (X.liniaW && X.visuals) X.lf.freeze(bat);
    X.useFrozen = X.liniaW && X.visuals && X.lf.ready;
    // (rozbieg strony) stanowiska w tryb pełny od zgody na pierwszy zrzut — rozkaz na krok n + L + 1 (model wyśle go jeszcze
    // raz przy końcu swojego rozbiegu — `full`; tryb szybki i pełny mają tę samą księgę i rytm)
    if (X.wantFull) { X.wantFull = false; for (let i = 0; i < STANOWISKA.length; i++) ctl.fast(i, false); }
    // pył z kominów dmuchaw: przepływ ziaren przez cyklon (liczniki stanowiska po kroku n)
    for (let i = 0; i < STANOWISKA.length; i++) {
      const d0 = dustSt[i];
      const down = ctl.cn(i, RUN_CN.air) + ctl.cn(i, RUN_CN.bunker) + ctl.cn(i, RUN_CN.belt) + ctl.cn(i, RUN_CN.furnace) + ctl.cn(i, RUN_CN.taken);
      const d = d0.last < 0 ? 0 : Math.max(0, down - d0.last);
      d0.last = down;
      d0.flow += (d / GRAIN.perTon / DT - d0.flow) * (1 - Math.exp(-DT / 0.4));
    }
    if (X.visuals) {
      visualsStep();
      // gałęzie: profil i stan każdego kroku (obraz przenika dwa ostatnie kroki ułamkiem kroku)
      if (X.galezie) X.galezie.takeStep(bat);
    }
    ledgerStep(n);
  }
  function visualsStep() {
    const line = bat.line;
    const divider = bat.divider;
    if (line) {
      scaleDebris.step(DT, bat.mill, line);
      if (divider) {
        const ns = bat.sparks;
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
    // pola gazu trzech komór: rekordy gazu kroku (komora wypełnia je w swojej części kroku) → wejście pola
    for (const c of X.wnetrza) {
      if (!c.gaz) continue;
      c.gasPacker.pack(c.sim, IMG.gaz[c.K.i], c.gasIn, c.M);
      if (X.live) c.gaz.submit(c.gasIn); else c.gaz.stepNow(c.gasIn);
    }
    // smuga: emisja kroku z komina KAŻDEGO kotła (gaz jego odciągu z opóźnieniem drogi), pył z kominków dmuchaw
    for (let i = 0; i < KOTLY.length; i++) {
      const ks = IMG.kominy[i].st;
      pin[0] = ks[KOM.emitStep] / UT; pin[1] = ks[KOM.vExit]; pin[2] = ks[KOM.tGas]; pin[3] = ks[KOM.dym];
      plume.feed(i);
    }
    for (let i = 0; i < STANOWISKA.length; i++) {
      const f = dustSt[i].flow;
      if (f > 0.05) { pin[0] = f * PYL_UDZIAL * DT; pin[1] = 40 + 6 * Math.min(8, f); pin[2] = 330; pin[3] = 1; plume.feed(KOTLY.length + i); }
    }
    plume.step(DT);
  }

  /** Zdarzenie (kolejka strony `until`): { n — numer, t, e — rodzaj, … }. */
  function pushEvent(o) { X.ev.push(o); }
  const shipPrev = new Int8Array(3).fill(-1);
  const legPrev = new Int8Array(3).fill(-1);
  /** KSIĘGA po każdym kroku (bilans, styki, elementy), próbki co 1 s, zdarzenia modelu i stanowisk. */
  function ledgerStep(n) {
    const Lg = X.ledger;
    // zdarzenia modelu (zrzuty, gotowość, wargi, zamówienia) — dziennik baterii
    const log = bat.events;
    while (X.seenEv < log.length) {
      const e = log[X.seenEv++];
      if (e.e === 'zrzut') pushEvent({ t: e.t, e: 'zrzut', kociol: KOTLY[e.i].id, metal: KOTLY[e.i].metal, hold: +e.hold.toFixed(1), V: +e.V.toFixed(1) });
      else if (e.e === 'warga') pushEvent({ t: e.t, e: 'warga', kociol: KOTLY[e.i].id, D: +e.D.toFixed(2), blona: +e.blona.toFixed(1) });
      else if (e.e === 'gotowy') pushEvent({ t: e.t, e: 'gotowy', kociol: KOTLY[e.i].id });
      else if (e.e === 'zamowienie') pushEvent({ t: e.t, e: 'zamowienie', kociol: KOTLY[e.i].id });
      else pushEvent({ t: e.t, e: e.e });
    }
    if (log.length > 4096 && X.seenEv === log.length) { log.length = 0; X.seenEv = 0; }
    // zmiana metalu na linii: metal główny błony (rękaw) — inny niż dotąd
    const line = bat.line;
    if (line) {
      const LS = line.view.stan;
      metalShare(LS[LIN_STAN.resX], LS[LIN_STAN.resAl], shareOut);
      const m = shareOut[1] >= 0.5 ? shareOut[0] : X.lineMetalNow;
      if (m !== X.lineMetalNow) {
        if (X.lineMetalNow >= 0) pushEvent({ t: bat.time, e: 'zmiana-metalu', z: METALE[X.lineMetalNow].id, na: METALE[m].id });
        X.lineMetalNow = m;
      }
    }
    // statki: obrót (etap manewru 2) i postój przy pirsie — z liczników stanowisk po kroku n
    if (X.ore) {
      const ctl = X.ore.ctl;
      for (let i = 0; i < STANOWISKA.length; i++) {
        const ship = ctl.cn(i, RUN_CN.ship) | 0;
        const leg = ctl.cn(i, RUN_CN.leg) | 0;
        if (leg !== legPrev[i] && leg === 2) pushEvent({ t: bat.time, e: 'statek-obrot', stanowisko: STANOWISKA[i].id });
        if (ship !== shipPrev[i] && ship === 2) pushEvent({ t: bat.time, e: 'statek-przy-pirsie', stanowisko: STANOWISKA[i].id });
        shipPrev[i] = ship; legPrev[i] = leg;
      }
    }
    yardStep();
    if (!Lg.on) return;
    // (K1, W5) księga po KAŻDYM kroku bez alokacji (bufory baterii `auditCheck`); obiekt księgi tylko przy próbce co `every`
    // kroków i przy pierwszym złym kroku
    const w = bat.auditCheck();
    const AR = bat.AUD_R;
    const wr = w.r;
    Lg.steps++;
    const bal = wr[AR.balance] < 0 ? -wr[AR.balance] : wr[AR.balance];
    const sty = wr[AR.stykAbs];
    if (bal > Lg.worst) Lg.worst = bal;
    if (sty > Lg.worstStyk) Lg.worstStyk = sty;
    if (wr[AR.ok] !== 1) { Lg.bad++; if (!Lg.firstBad) { const a = bat.audit(); Lg.firstBad = { krok: n, t: bat.time, bilans: a.balance, styk: a.styk, elementy: a.elements, niezgodnosc: a.mismatch }; } }
    if (n % Lg.every === 0) {
      const a = bat.audit();
      const T = a.tony;
      const LS = line ? line.view.stan : null;
      Lg.samples.push({
        t: +bat.time.toFixed(2), bilans: a.balance, ok: a.ok ? 1 : 0, rozbieg: bat.runUp ? 1 : 0,
        konta: { wejscie: +T.wejscie.toFixed(2), linia: +T.linia.toFixed(2), galezie: +T.galezie.toFixed(2), kolektor: +T.kolektor.toFixed(2), dzielenie: +T.dzielenie.toFixed(2), magazyn: +T.magazyn.toFixed(2), zbiorniki: +T.zbiorniki.toFixed(2), tlen: +T.tlen.toFixed(2), przetop: +T.przetop.toFixed(2), wydaneKasety: +T.wydaneKasety.toFixed(2), wydaneKregi: +T.wydaneKregi.toFixed(2), zuzel: +T.zuzel.toFixed(2), komin: +T.komin.toFixed(2), zgorzelina: +T.zgorzelina.toFixed(2) },
        kotly: a.kotly.map((k, i) => ({ faza: bat.phaseName(i), ruda: +k.ruda.toFixed(1), komora: +k.komora.toFixed(1), galaz: +k.galaz.toFixed(1), komin: +k.komin.toFixed(2) })),
        blona: LS ? +(LS[LIN_STAN.resV] / UT).toFixed(2) : 0, Q: LS ? +LS[LIN_STAN.Q].toFixed(3) : 0, tryb: LS ? LS[LIN_STAN.mode] : -1,
        leje: bat.pouring, nastepny: bat.next
      });
      if (Lg.samples.length > Lg.max) Lg.samples.shift();
    }
  }

  // (etap 7b) LICZNIKI MAGAZYNU NA ŻYWO (harness, panel): najdłuższe czekanie kasety na torze (postój w węźle albo na końcu
  // toru ponad postój zakrętu), najwięcej kaset na torze, przelew, awaria toru, przepełnienie kosza — po każdym kroku
  const YS = { trackWaitMax: 0, trackMax: 0, waitSince: new Float64Array(MG_CAP).fill(-1), ids: new Float64Array(MG_CAP).fill(-1), steps: 0 };
  X.yardStats = YS;
  function yardStep() {
    const Y = bat.yard;
    if (!Y) return;
    const P = Y.view.p;
    const t = Y.time;
    let onTrack = 0;
    YS.steps++;
    for (let i = 0; i < MG_CAP; i++) {
      const o = i * MG_N;
      const st = P[o + MG.st];
      if (st === MG_ST.WOLNY || P[o + MG.typ] !== 0) { YS.waitSince[i] = -1; continue; }
      if (P[o + MG.id] !== YS.ids[i]) { YS.ids[i] = P[o + MG.id]; YS.waitSince[i] = -1; }
      const track = st === MG_ST.TOR || st === MG_ST.BUFOR;
      if (track || st === MG_ST.PRZESUW) onTrack++;
      if (track) { if (YS.waitSince[i] < 0) YS.waitSince[i] = t; else if (t - YS.waitSince[i] > YS.trackWaitMax) YS.trackWaitMax = t - YS.waitSince[i]; } else YS.waitSince[i] = -1;
    }
    if (onTrack > YS.trackMax) YS.trackMax = onTrack;
  }
  /** (etap 7b) Liczniki magazynu: czekanie na torze, kolejka, przelew, awaria, kosz (przepełnienie, ujemne drobne, wymiany). */
  function yardCounters() {
    const Y = bat && bat.yard;
    if (!Y) return null;
    const L = Y.view.l; const K = Y.view.ko;
    return {
      czekanieNaToruMaxS: +YS.trackWaitMax.toFixed(2), kasetNaToruMax: YS.trackMax, przelew: L[ML.przelew], awaria: L[ML.awaria],
      koszPrzepelnienie: K[KO.overflow], koszUjemneDrobne: K[KO.negFines], koszWymian: K[KO.nWym], koszNajwiecejT: +(K[KO.maxU] / UT).toFixed(1),
      koszTrzymaneMax: K[KO.nHeldMax], koszHamowanieMax: +K[KO.aBrake].toFixed(1), krokow: YS.steps
    };
  }
  X.yardCounters = yardCounters;

  /** Po krokach: stan komór do obrazu (wymieszany prev → cur), iskry i zgorzelina linii. */
  function afterSteps(n) {
    if (n <= 0) return;
    for (const c of X.wnetrza) c.w.apply(c.fv || c.sim.view);
    if (X.linia) { X.linia.applySparks(lineSparks.count); X.linia.applyScale(scaleDebris.count); }
  }

  /**
   * ROZBIEG pod kurtyną: (1) model w swoim rozbiegu bez obrazu (stanowiska w trybie szybkim) do pierwszego metalu na wardze,
   * (2) OGON `ogon` s z obrazem (stanowiska w trybie pełnym od końca rozbiegu modelu, pola gazu, wizualia, migawki rudy
   * z ostatnich L + 2 kroków).
   */
  /** (1) Rozbieg: model bez obrazu do ZGODY NA PIERWSZY ZRZUT (stal) — od etapu 8 rusza w `build` razem z rozgrzewką. */
  let phase1 = null;
  async function runUpPhase1() {
    const progress = (t) => { if (onProgress) onProgress(t); };
    const B = X.ore.B;
    const T = X.timing;
    const t0 = performance.now();
    X.live = false;
    B.live = false;
    B.begin();
    let k = 0;
    while (bat.runUp && bat.stats.pours.length === 0) {
      if (!B.canStep()) { T.stalls++; await B.nextEvent(); continue; }
      B.step(0);
      if (++k % 240 === 0) { progress(`Bateria rusza: ${bat.time.toFixed(0)} s procesu (stal ${bat.phaseName(1)})…`); await nextTask(); }
    }
    T.runUpMs = performance.now() - t0;
    T.runUpSteps = bat.steps;
    return k;
  }
  async function runUp() {
    if (!zywa) return;
    const progress = (t) => { if (onProgress) onProgress(t); };
    const B = X.ore.B;
    const T = X.timing;
    X.live = false;
    B.live = false;
    if (!phase1) phase1 = runUpPhase1();
    let k = await phase1;
    // (2) od zgody (ok. 10 s przed pierwszym metalem na wardze) z OBRAZEM: pola gazu (poza klatką Core3D — bez znaczników
    // czasu GPU), iskry, smuga, stanowiska rudy w trybie pełnym (ciała w kadrze od pierwszej klatki); do pierwszego metalu na
    // wardze (koniec rozbiegu modelu) i `ogon` s dalej — pierwsza klatka: stal leje gałęzią, miedź w procesie, glin czeka
    progress('Bateria: zrzut stali — rozbieg z obrazem…');
    const t1 = performance.now();
    X.visuals = true;
    X.wantFull = true;
    const be = Core3D.renderer?.backend;
    const ts = untimed(be);
    try {
      while (bat.runUp) {
        if (!B.canStep()) { T.stalls++; await B.nextEvent(); continue; }
        B.step(0);
        if (++k % 120 === 0) { progress(`Bateria: zrzut stali, ${bat.time.toFixed(0)} s procesu…`); await nextTask(); }
      }
      const nTail = Math.max(L + 2, Math.round(ogon / DT));
      await B.stepN(nTail, L + 2, (d) => progress(`Bateria: obraz, ${(d * DT).toFixed(0)} / ${ogon} s`));
    } finally { timed(be, ts); }
    afterSteps(1);
    T.tailMs = performance.now() - t1;
    B.pump();
  }
  /** `n` kroków bez zegara ściany (zrzuty, `__bateria.simulate`): migawki rudy z ostatnich `tail` kroków. */
  async function stepN(n, tail = 30) {
    if (!zywa || n <= 0) return 0;
    flushSpread();
    X.live = false;
    X.ore.B.live = false;
    const be = Core3D.renderer?.backend;
    const ts = untimed(be);
    let done = 0;
    try { done = await X.ore.B.stepN(n, Math.min(n, tail)); } finally { timed(be, ts); }
    afterSteps(done);
    X.ore.B.pump();
    return done;
  }
  /**
   * (etap 8) Jednostki kroku dla harmonogramu rozkładu: początek kroku stanowisk (przyjścia do baterii), jednostka baterii,
   * koniec kroku (rozkazy, wizualia, księga, wysyłka do stanowisk; migawka obrazu rudy po każdym kroku jak w `advance`).
   */
  const spApi = {
    canStep: () => X.ore.B.canStep(),
    begin: () => X.ore.B.stepBegin(),
    unit: (u) => X.ore.controller.unit(u),
    finish: () => X.ore.B.stepFinish(2)
  };
  /** Zaczęty krok rozkładu dokończony przed krokami bez zegara (API, zrzuty) — te same jednostki, ten sam wynik. */
  function flushSpread() { if (X.spreader && X.spreader.done > 0) afterSteps(X.spreader.flush(spApi)); }
  /** (etap 8, A/B w biegu) Rozkład kroku na klatki włączony / wyłączony; zaległość czasu przechodzi między zegarami. */
  let spreaderOff = null;
  function setRozklad(on) {
    if (!zywa || !X.ore) return false;
    const B = X.ore.B;
    if (on && !X.spreader) { X.spreader = spreaderOff || createStepSpreader({ dt: DT }); X.spreader.lineEarly = X.liniaW; X.spreader.acc = B.acc; B.acc = 0; }
    else if (!on && X.spreader) { flushSpread(); B.acc = X.spreader.acc; X.spreader.acc = 0; spreaderOff = X.spreader; X.spreader = null; }
    return !!X.spreader;
  }
  /**
   * (K2-P, A/B w biegu) Linia przed klatką końca kroku włączona / wyłączona. Włączenie: kopia stanu linii teraz (model linii
   * = koniec ostatniego kroku — bez tej opcji jednostka linii liczy się tylko w klatce końca kroku), chyba że jednostka linii
   * bieżącego kroku już poszła (wtedy zostaje kopia z końca kroku); wyłączenie: obraz wraca do modelu w najbliższym końcu
   * kroku (`afterStepBody`).
   */
  function setLiniaWczesniej(on) {
    if (!zywa) return false;
    on = !!on;
    if (on && !X.liniaW && X.visuals && !(bat.unitsDone & (1 << 6))) { X.lf.freeze(bat); X.useFrozen = X.lf.ready; }
    X.liniaW = on;
    if (X.spreader) X.spreader.lineEarly = on;
    if (spreaderOff) spreaderOff.lineEarly = on;
    return X.liniaW;
  }
  /** (K2-P, A/B w biegu) Przygotowanie migawek rudy przed klatką końca kroku (wymaga podwójnego bufora — `rudaBufor`). */
  function setRudaBufor(on) { return X.ore ? X.ore.B.setBuffered(on) : false; }
  /** (K2-P, A/B w biegu) Stosy zasieków przed resztą rysunków passa. */
  function setKopceGora(on) { X.kopce.gora = !!on; if (X.ore && X.ore.partia) X.ore.partia.setStacksFirst(X.kopce.gora); return X.kopce.gora; }
  /** (K2-P, A/B w biegu; D-20) Z daleka tylko wierzchnia warstwa stosu zasieku. */
  function setKopceDal(on) { X.kopce.dal = !!on; return X.kopce.dal; }
  /** Na żywo: `simDt` s symulacji (tempo wliczone) — kroki stanowisk i baterii z zegarem strony (≤ 8 na klatkę). */
  function advance(simDt) {
    if (!zywa) return 0;
    const t0 = performance.now();
    X.live = true;
    const B = X.ore.B;
    B.live = true;
    let n;
    if (X.spreader) {
      // ROZKŁAD: jednostki komór w klatkach przed końcem kroku, linia i koniec kroku w klatce, w której acc ≥ DT
      const S = X.spreader;
      const st0 = S.stalls;
      n = S.frame(simDt, spApi);
      B.stalls += S.stalls - st0;
      B.alpha = S.alpha;
    } else n = B.advance(simDt);
    afterSteps(n);
    X.alpha = B.alpha;
    const ms = performance.now() - t0;
    X.fp[0] = ms;
    X.fp[7] = n;
    const T = X.timing;
    T.accMs = (T.accMs || 0) + ms;
    if (n > 0) {
      // koszt kroku: cała praca od końca poprzedniego kroku (z jednostkami w klatkach przed końcem)
      T.stepMs += (T.accMs / n - T.stepMs) * 0.05;
      T.steps += n;
      T.accMs = 0;
    }
    if (n > 0 || X.fp[6] > 0) {
      T.stepMax = Math.max(T.stepMax * 0.998, ms);
      X.prof.step[X.prof.sn++ % 1024] = ms;
    }
    return n;
  }
  /**
   * Kroki pola gazu POZA klatką Core3D (rozbieg, tryb zrzutów) bez znaczników czasu GPU: pula zapytań three rozwiązuje się
   * na końcu klatki, a setki `renderer.compute` bez klatki ją przepełniały („Maximum number of queries exceeded”).
   */
  function untimed(be) {
    if (!be) return null;
    const st = [be.trackTimestamp, be.timestampQueryPool?.compute?.trackTimestamp];
    be.trackTimestamp = false;
    if (be.timestampQueryPool?.compute) be.timestampQueryPool.compute.trackTimestamp = false;
    return st;
  }
  function timed(be, st) {
    if (!be || !st) return;
    be.trackTimestamp = st[0];
    if (be.timestampQueryPool?.compute && st[1] !== undefined) be.timestampQueryPool.compute.trackTimestamp = st[1];
  }

  // ---------------------------------------------------------------------------------------------------------------------
  // STANOWISKA RUDY: maszyny, obraz, statki
  const _m4 = new THREE.Matrix4();
  const _m4b = new THREE.Matrix4();
  const _xf = new Float64Array(4);
  function oreMachines(i) {
    const S = X.ore.B.st[i];
    const s = S.lerpS;
    const geo = STANOWISKA[i].geo;
    const { vac, yard } = X.stacje[i];
    const gz = s[RS.gantryZ];
    const tx = s[RS.trolleyX];
    const R = vac.scene.rig;
    const G = vac.uniforms.uGroup.value;
    G[R.gantry].makeTranslation(0, 0, gz - R.ref.gantryZ);
    G[R.trolley].makeTranslation(tx - R.ref.trolleyX, 0, gz - R.ref.gantryZ);
    const bellZ = bellSceneZ(s[RS.bellY]);
    G[R.bell].makeTranslation(tx - R.ref.trolleyX, bellZ, gz - R.ref.gantryZ);
    const hoseTopZ = k7HeightToZ(R.ref.hoseTop);
    const len = Math.max(4, hoseTopZ - (bellZ + R.ref.hoseEnd));
    G[R.hose].makeScale(1, len / 0.42, 1).setPosition(tx, hoseTopZ, gz);
    const pipeLen = R.ref.pipeEndX - (tx + 14);
    G[R.boomPipe].makeScale(Math.max(1e-3, pipeLen), 1, 1).setPosition(tx + 14, 0, gz - R.ref.gantryZ);
    // zrębnica ładowni jedzie pozą statku (ciało sztywne — ten sam wzór co krata ładowni w obrazie)
    const p = S.poseL;
    if (!p[SHIP_POSE.visible]) G[R.ship].makeScale(0, 0, 0);
    else {
      const xf = holdPoseXform(p[SHIP_POSE.x], p[SHIP_POSE.z], p[SHIP_POSE.heading], geo.berthZ, _xf);
      G[R.ship].set(xf[0], 0, -xf[1], xf[2], 0, 1, 0, 0, xf[1], 0, xf[0], xf[3], 0, 0, 0, 1);
    }
    // (etap 8) odkurzacz w budowli scalonej: grupy sprzężone z przesunięciem stanowiska; rura wysuwna schowana (w = 0) po tym
    vacShift(vac);
    if (pipeLen < 2) G[R.boomPipe].elements[15] = 0;
    const Y = yard.scene.rig;
    const Gy = yard.uniforms.uGroup.value;
    for (let k = 0; k < Y.gates.length; k++) Gy[Y.gates[k]].makeTranslation(0, 0, s[RS.gate0 + k] * Y.gateTravel);
    const sp = Y.spout;
    _m4.makeTranslation(sp[0], 0, sp[2]);
    _m4b.makeRotationY(-s[RS.spoutYaw]);
    _m4.multiply(_m4b);
    _m4b.makeTranslation(-sp[0], 0, -sp[2]);
    Gy[Y.flap].copy(_m4).multiply(_m4b);
    yard._setChan(0, S.curS[RS.spoutFlow] > 40 ? 1 : 0);
    yard._setChan(1, S.curS[RS.beltRun] > 0.5 ? 1 : 0);
  }
  const oreArgs = { alpha: 1, pxK: 1, shipOff: 0, beltTravel: 0, minPx: 1.5, shipVisible: true, bellX: 0, bellSurf: 0, bellZ: 0, bellOn: 0, shipPose: null };
  const orePose = [{ x: 0, z: 0, heading: 0 }, { x: 0, z: 0, heading: 0 }, { x: 0, z: 0, heading: 0 }];
  const bellShade = new Float64Array(3);
  const _sv = new THREE.Vector3();
  const _rw = { x: 0, y: 0 };
  /** Klatka rudy: migawki do obrazu (krok n + L z ułamkiem), maszyny, obraz stanowisk, partia, taśmy, pył. */
  function oreFrame(view, pxK, dt) {
    const O = X.ore;
    const t0 = performance.now();
    const B = O.B;
    // (K2-P) kroków skończonych w tej klatce: 0 — klatka przed końcem kroku (przygotowanie migawek następnego kroku)
    B.pump(X.live ? X.fp[7] : -1);
    const top = view.mode !== 'cine';
    const pxScale = view.pxScale || 1;
    const ppu = !top ? pxK / Math.max(1, view.cineDist || 1000) : view.cam.zoom * pxScale;
    const far = ppu < 0.75;
    if (far !== O.partia.lodFar) { O.partia.setLod(far); for (const ob of O.obrazy) ob.setLod(far); }
    // (K2-P, D-20 — opcja `kopceDal`) z daleka tylko wierzchnia warstwa stosu zasieku, gdy ziarno każdego zasieku ma na
    // ekranie < ok. 1,5 px (miara shadera: r · 1,7 · ppu wobec `minPx`), z histerezą ±8 % (bez migania przy zoomie)
    {
      const K = X.kopce;
      let s = 0;
      for (let i = 0; i < O.grainRef.length; i++) { const v = O.grainRef[i] * 1.7 * ppu; if (v > s) s = v; }
      K.ziarnoPx = s / pxScale;
      const thr = 1.5 * pxScale;
      const want = K.dal && far && (K.tylkoWierzch ? s < thr * 1.08 : s < thr * 0.92);
      if (want !== K.tylkoWierzch) { K.tylkoWierzch = want; K.przelaczen++; O.partia.setTopOnly(want); }
    }
    const sd = X.stacje[0].yard.uniforms.uSunDirW.value;
    if (!top) _sv.copy(sd).transformDirection(view.persp.matrixWorldInverse);
    else if (view.rollToScreen) { view.rollToScreen(sd.x, -sd.y, view.cam.roll || 0, _rw); _sv.set(_rw.x, -_rw.y, 0); } else _sv.set(sd.x, sd.y, 0);
    const sl = Math.sqrt(_sv.x * _sv.x + _sv.y * _sv.y) || 1;
    for (let i = 0; i < O.obrazy.length; i++) {
      const S = B.st[i];
      if (!S.cur.has) continue;
      oreMachines(i);
      const s = S.lerpS;
      const cs = S.curS;
      const sucking = cs[RS.vacOn] > 0.5 && (cs[RS.ship] | 0) === 2;
      bellShade[i] += ((sucking ? 1 : 0) - bellShade[i]) * (dt > 0 ? 1 - Math.exp(-8 * dt) : 1);
      const p = S.poseL;
      const pose = orePose[i];
      pose.x = p[SHIP_POSE.x]; pose.z = p[SHIP_POSE.z]; pose.heading = p[SHIP_POSE.heading];
      oreArgs.alpha = S.alpha;
      oreArgs.pxK = pxK;
      oreArgs.shipOff = s[RS.shipOff];
      oreArgs.beltTravel = s[RS.beltTravel];
      oreArgs.minPx = 1.5 * pxScale;
      oreArgs.shipVisible = p[SHIP_POSE.visible] > 0.5;
      oreArgs.bellX = s[RS.trolleyX];
      oreArgs.bellZ = s[RS.gantryZ];
      oreArgs.bellSurf = s[RS.bellY] - RTUNE.bellClear;
      oreArgs.bellOn = bellShade[i];
      oreArgs.shipPose = pose;
      O.obrazy[i].frame(oreArgs);
      // (K1) ciąg dysz z ruchu statku (przyspieszenia pozy i masa); (K2-W, część 2) bezwładność dysz w CZASIE SYMULACJI
      // stanowiska (chwila obrazu pozy), nie w czasie klatki: w zrzutach (`simulate` bez klatek) i przy tempie > 1 stan dysz
      // stał przy przyspieszeniu sprzed skoku (MAIN świecił przy hamowaniu i przy pirsie); na żywo przy tempie 1 — to samo
      const tPose = S.cur.t0 + S.alpha * S.cur.dt;
      const dts = Number.isFinite(thrustT[i]) ? tPose - thrustT[i] : 0;
      thrustT[i] = tPose;
      thrustIo[0] = dts > 1 ? 1 : dts > 0 ? dts : 0;
      shipThrust[i].step(p, shipMass(p), thrustIo);
      X.tasmy[i].setTravel(s[RS.beltTravel]);
      if (O.pyly[i]) O.pyly[i].frame(S.cur.t0 + S.alpha * S.cur.dt, _sv.x / sl, _sv.y / sl);
    }
    const tf = performance.now();
    O.partia.flush();
    O.cost.compose[O.cost.n % 512] = performance.now() - tf;
    const ms = performance.now() - t0;
    O.cost.page[O.cost.n++ % 512] = ms;
    return ms;
  }
  /**
   * Pozy statków rudy (świat gry przez `toWorld`): widoczne statki z pozy stanowiska. (K1, W2) DYSZE Z RUCHU: ciąg MAIN =
   * poziom kanału MAIN z `ciagStatku.js` (siła naprzód potrzebna do przyspieszenia pozy przy masie statku, z bezwładnością
   * rozruchu i gaśnięcia); proxy statków (`ShipProxyBatch3D.push`) zna tylko ciąg MAIN — prędkość idzie jako 0 (inaczej
   * `EngineVfxSystem` dokłada płomień z samej prędkości: 0,48 przy 600 j./s, także przy hamowaniu), a widok dysz żyje przez
   * cały ruch statku (zrzucony w ruchu zostawiałby strugi w ostatnim miejscu — W1). Przy pirsie, w ssaniu i w postoju
   * widoku dysz nie ma (zostają lampy). Kanały WSTECZNE, BOCZNE i obrotu liczą się (`ships()[k].thrust`), ale proxy ich nie
   * rysuje (brak wejścia w `src/3d/shipProxyBatch3D.js`).
   */
  const shipThrust = STANOWISKA.map((st) => createShipThrust({ length: STATEK.length, width: STATEK.width }));
  const thrustIo = new Float64Array(1);
  /** (K2-W) chwila symulacji ostatniego kroku ciągu każdego statku (NaN — jeszcze nie było) */
  const thrustT = new Float64Array(STANOWISKA.length).fill(NaN);
  const shipRecs = STANOWISKA.map((st, i) => ({
    id: `rudowiec-${st.id}`, hull: 'heavy_freighter', x: 0, y: 0, angle: 0, stan: 0, opts: null,
    moveOpts: { opacity: 1, vx: 0, vy: 0, throttle: 0 }, pose: { x: 0, z: 0, heading: 0 }, thrust: shipThrust[i].state
  }));
  /** Najmniejszy ciąg podawany proxy, żeby widok dysz żył w ruchu (próg `considerEngines` 0,01; obraz — płomyk dyżurny). */
  const KEEP_THROTTLE = 0.011;
  const _sw = [0, 0];
  function oreShips(toWorldFn, out) {
    const O = X.ore;
    for (const S of O.B.st) {
      const p = S.poseL;
      if (!(p[SHIP_POSE.visible] > 0.5)) continue;
      const r = shipRecs[S.i];
      toWorldFn(p[SHIP_POSE.x] + S.dx, p[SHIP_POSE.z], _sw);
      const moving = Math.abs(p[SHIP_POSE.vx]) + Math.abs(p[SHIP_POSE.vz]) > 1 || Math.abs(p[SHIP_POSE.omega]) > 0.005;
      const state = p[SHIP_POSE.state] | 0;
      r.x = _sw[0]; r.y = _sw[1]; r.angle = p[SHIP_POSE.heading]; r.stan = state;
      r.pose.x = p[SHIP_POSE.x] + S.dx; r.pose.z = p[SHIP_POSE.z]; r.pose.heading = p[SHIP_POSE.heading];
      const main = r.thrust[CIAG.main];
      if (moving || main > 0.005) {
        const mo = r.moveOpts;
        mo.vx = 0; mo.vy = 0; mo.throttle = main > KEEP_THROTTLE ? main : KEEP_THROTTLE;
        r.opts = mo;
      } else r.opts = null;
      out.push(r);
    }
    return out;
  }

  // ---------------------------------------------------------------------------------------------------------------------
  // KLATKA: budowle (lampy), kamery w układach komór i linii, kotły, wnętrza, gaz, linia, dzielenie, gałęzie, smuga
  const _l = [0, 0];
  const camK = [0, 0, 0];
  const kF = { cam: camK, pxK: 1, time: 0, belt: 0, heat: 0, grav: 0, zeroG: 0, light: [0, 0, 0, 0], ballY: 0, ballR: 200, wallHeat: 0, throatHeat: 0 };
  const wA = { alpha: 1, cam: [0, 0, 0], pxK: 1, ppuBall: 1, minPx: 1.5, viewW: 1, viewH: 1 };
  const kLight = [0, 0, 0, 0];
  const _w = [0, 0];
  const plumeCam = [0, 0, 0];
  let time = 0;
  let gasFrameNo = 0;
  /** Stan kotła ze stanu komory (lampy pomostu, żar kuli na koronie i w leju) — jak `montaz.js`. */
  function kettleFromChamber(c) {
    const S = c.w.S;
    const U = c.w.U;
    kF.belt = S[STAN.beltRun]; kF.heat = S[STAN.coilGlow]; kF.grav = S[STAN.grav]; kF.zeroG = S[STAN.dsp] === DSP.RUN ? 1 : 0;
    const lt = U.light.value;
    kLight[0] = lt.x; kLight[1] = lt.y; kLight[2] = lt.z; kLight[3] = lt.w * U.t3.value.z;
    kF.light = kLight;
    kF.ballY = U.off.value.y; kF.ballR = U.heap.value.z;
    kF.wallHeat = U.fun.value.z; kF.throatHeat = U.fun.value.w;
  }
  const NO_LIGHT = Object.freeze([0, 0, 0, 0]);
  /** Kocioł z komorą w spoczynku (podgląd): żar wyłączony. */
  function kettleAtRest() {
    kF.belt = 0; kF.heat = 0; kF.grav = 0; kF.zeroG = 0; kF.light = NO_LIGHT; kF.ballY = 0; kF.ballR = 200; kF.wallHeat = 0; kF.throatHeat = 0;
  }
  /**
   * `view`: { mode 'top' | 'cine', cam { x, y, zoom, roll } (świat gry), persp (kamera kina), W, H, fov, pxScale, realDt,
   * simDt (krok na żywo: czas symulacji tej klatki — tempo wliczone; 0 — bez kroków), stepLive, heatOn, rollToScreen }.
   */
  function frame(view) {
    const dt = view.realDt || 0;
    const tF = performance.now();
    X.fp.fill(0);
    time += dt;
    if (zywa && view.stepLive) advance(view.simDt || 0);
    else X.alpha = 1;
    const alpha = X.alpha;
    for (const b of X.B) b.tick(dt, TICK);
    const pxScale = view.pxScale || 1;
    const pxK = (view.H * pxScale * 0.5) / Math.tan(view.fov * 0.5 * DEG);
    if (X.ore) X.oreMs = oreFrame(view, pxK, dt);
    // kamera w kompleksie: (cx, cz) i wysokość rysunku nad płaszczyzną gry
    const top = view.mode !== 'cine';
    let cx; let cz; let camZ;
    if (!top) {
      const p = view.persp.position;
      toLocal(p.x, -p.y, _l);
      cx = _l[0]; cz = _l[1]; camZ = p.z;
    } else {
      camZ = (view.H * 0.5) / Math.tan(view.fov * 0.5 * DEG) / view.cam.zoom;
      toLocal(view.cam.x, view.cam.y, _l);
      cx = _l[0]; cz = _l[1];
    }
    const yCam = unmapZ(camZ, HZ) + KOMORA.deckY - LIFT;
    // linia (otoczenie, pasmo, dzielenie, gałęzie): kamera w układzie linii
    X.lineU.cam.value.set(cx - LINIA_B.x, yCam, cz - LINIA_B.z);
    X.lineU.frame.value.set(alpha, pxK, 1.5 * pxScale, 1);
    const projK = (yk) => camZ / (camZ - mapZ(chamberZ(yk), HZ));
    const heatField = heatOn && view.heatOn !== false && top && Core3D.fxDistortion ? Core3D.fxDistortion() : null;
    for (const c of X.wnetrza) {
      const { K, w } = c;
      wA.alpha = c.live ? alpha : 1;
      wA.cam[0] = cx - K.x; wA.cam[1] = yCam; wA.cam[2] = cz - K.z;
      wA.pxK = pxK;
      wA.minPx = 1.5 * pxScale;
      wA.viewW = view.W * pxScale;
      wA.viewH = view.H * pxScale;
      const d = Math.sqrt(wA.cam[0] * wA.cam[0] + wA.cam[1] * wA.cam[1] + wA.cam[2] * wA.cam[2]);
      wA.ppuBall = pxK / Math.max(1, d);
      w.frame(wA);
      if (!c.live) continue;
      if (toWorld) toWorld(K.x, K.z, _w);
      if (c.gaz) {
        const gf = c.gasFrame;
        gf.cam[0] = wA.cam[0]; gf.cam[1] = wA.cam[1]; gf.cam[2] = wA.cam[2];
        gf.alpha = wA.alpha;
        gf.frame = gasFrameNo;
        gasBodyOf(w.S, c.gasBody);
        const m = c.gasMach;
        m[0] = w.S[STAN.mach]; m[1] = w.S[STAN.machY]; m[2] = w.S[STAN.cageX]; m[3] = w.S[STAN.cageY]; m[4] = w.S[STAN.cageZ]; m[5] = w.S[STAN.headX];
        gf.heat = null;
        if (heatField && toWorld) {
          const k = projK(150);
          const h = c.gasHeat;
          h.x = view.cam.x + (_w[0] - view.cam.x) * k;
          h.y = -(view.cam.y + (_w[1] - view.cam.y) * k);
          h.size = GAZ.size * k;
          h.time = w.S[STAN.time];
          gf.heat = h;
        }
        c.gaz.frame(gf);
      }
      if (heatField && heatField.heat && toWorld && w.ball.visible && !(w.S[STAN.impactT] >= 0)) {
        const k = projK(0);
        const T = w.S[STAN.temp];
        heatField.heat(view.cam.x + (_w[0] - view.cam.x) * k, view.cam.y + (_w[1] - view.cam.y) * k, w.S[STAN.radius] * 1.55 * k, 2.2 * Math.max(0, Math.min(1, T - 0.3)));
      }
    }
    gasFrameNo++;
    // kotły: kamera w układzie każdego kotła, lampy pomostu; żar i kanały ze stanu komory
    for (const { K, kociol, c } of X.kotly) {
      camK[0] = cx - K.x; camK[1] = yCam; camK[2] = cz - K.z;
      kF.pxK = pxK;
      kF.time = time;
      if (c && c.live) kettleFromChamber(c); else kettleAtRest();
      kociol.frame(kF);
    }
    if (zywa) lineFrame(view, alpha, dt, cx, cz, camZ, top);
    const msF = performance.now() - tF;
    X.prof.page[X.prof.n++ % 1024] = msF;
    X.fp[4] = X.oreMs;
    X.fp[5] = msF;
  }
  /** Linia z trzech kotłów: metal ze składu błony, stan kotła dla linii, pasmo, dzielenie, otoczenie, gałęzie, smuga. */
  function lineFrame(view, alpha, dt, cx, cz, camZ, top) {
    // (K2-P) źródło obrazu: kopia z końca kroku (linia liczona przed klatką końca kroku) albo model
    const fz = X.useFrozen ? X.lf : null;
    const line = fz ? fz.line : bat.line;
    const mill = fz ? fz.mill : bat.mill;
    const divider = fz ? fz.divider : bat.divider;
    const yard = fz ? fz.yard : bat.yard;
    const pouring = fz ? fz.pouring : bat.pouring;
    const U = X.lineU;
    // KOCIOŁ DLA LINII: ten, który leje (albo ostatnio lał) — czas komory (migotanie strugi w wylewce), żar gardzieli
    if (pouring >= 0) X.lineKettle = pouring;
    const kc = X.wnetrza[X.lineKettle];
    if (kc) copyWytopValues(U, kc.w.U, WYTOP_KOCIOL_DLA_LINII);
    if (line) {
      const LS = line.view.stan;
      setLineComposition(U, METALE, LS[LIN_STAN.resX], LS[LIN_STAN.resAl]);
      const linia = X.linia;
      linia.frame(line, mill, alpha, DT, dt);
      if (divider) X.dz.frame(divider, line, alpha, DT, dt, linia.flash);
      // (etap 7b) magazyn trzech metali i kosz złomu (ułamek kroku na żywo jak w `montaz.js`)
      if (X.mob && yard) X.mob.frame(yard, divider, X.live ? alpha * DT : 0, dt > 0 ? dt : 0);
      // doki żużla: wypełnienie każdego z jego kotła (`docks3`), świeżość granulatu — najświeższy dok
      // (etap 8) ze stanu końca kroku (`afterStep`) — część kotła liczy dok żużla już w następnym kroku
      let heat = 0;
      for (let i = 0; i < KOTLY.length; i++) heat = Math.max(heat, X.docHeat[i]);
      X.zl.frame(LiniaObraz.valveAngleOf(line), 0, heat, linia.spoutHeat, linia.pipeHeat);
      X.zl.docks(X.docFill[0], X.docFill[1], X.docFill[2]);
    }
    // GAŁĘZIE, KOLEKTOR, ZAWORY, LISTWY ZBIORNIKÓW: stan modelu z ułamkiem kroku
    if (X.galezie) {
      bat.kolektor(kolOut);
      X.galezie.frame(bat, alpha, dt, kolOut, fz ? fz.sep : IMG.separator.st);
    }
    // SMUGA: kamera w układzie „hub” kompleksu (x, wysokość sceny, z) — kolejność kłębów od najdalszego
    if (X.smuga) {
      if (!top) { const p = view.persp.position; plumeCam[0] = cx; plumeCam[1] = p.z; plumeCam[2] = cz; } else { plumeCam[0] = cx; plumeCam[1] = camZ; plumeCam[2] = cz; }
      X.smuga.frame(plume, X.live ? alpha : 1, plumeCam);
    }
  }

  /** Pozy statków (świat gry przez `toWorld`): na żywo — z pozy modelu stanowisk, podgląd — pozy stałe z układu. */
  function ships(toWorldFn, out = []) {
    out.length = 0;
    if (X.ore) return oreShips(toWorldFn, out);
    const w = [0, 0];
    for (const s of STATKI_PODGLAD) { toWorldFn(s.x, s.z, w); out.push({ id: s.id, hull: 'heavy_freighter', x: w[0], y: w[1], angle: s.heading, stan: s.stan }); }
    return out;
  }

  // ---------------------------------------------------------------------------------------------------------------------
  // STAN (panel, API, harness)
  /** Stan baterii w skrócie: kotły (metal, faza, leje, gotowość, zrzuty), linia, wyroby, statki, gałęzie, kominy. */
  function battery() {
    if (!bat) return null;
    const line = bat.line;
    const LS = line ? line.view.stan : null;
    const BS = line ? line.view.branches : null;
    const out = {
      czas: +bat.time.toFixed(2), kroki: bat.steps, rozbieg: bat.runUp, leje: bat.pouring >= 0 ? KOTLY[bat.pouring].id : null, nastepny: KOTLY[bat.next].id,
      kotly: KOTLY.map((K, i) => {
        const f = bat.furnace(i);
        const S = bat.chambers[i].view.stan;
        return {
          id: K.id, metal: K.metal, faza: bat.phaseName(i), wFazie: +S[STAN.phaseT].toFixed(1), leje: bat.pouring === i, gotowy: f.readyT >= 0,
          trzyma: f.readyT >= 0 ? +(bat.time - f.readyT).toFixed(1) : 0, zrzutow: f.pours, D: +f.D.toFixed(2), P: +f.P.toFixed(1), trzymanieMax: +f.holdMax.toFixed(1),
          galaz: BS ? { t: +(BS[i * GAL_N + GAL.mass] / UT).toFixed(2), czolo: +BS[i * GAL_N + GAL.head].toFixed(0), ogon: +BS[i * GAL_N + GAL.tail].toFixed(0), zawor: +BS[i * GAL_N + GAL.valve].toFixed(2), kolumna: BS[i * GAL_N + GAL.pipeOn] } : null,
          komin: +IMG.kominy[i].st[KOM.emitStep].toFixed(3)
        };
      }),
      linia: LS ? { blonaT: +(LS[LIN_STAN.resV] / UT).toFixed(1), Q: +LS[LIN_STAN.Q].toFixed(3), tryb: LS[LIN_STAN.mode], cu: +LS[LIN_STAN.resX].toFixed(3), al: +LS[LIN_STAN.resAl].toFixed(3), metal: X.lineMetalNow >= 0 ? METALE[X.lineMetalNow].id : null } : null,
      programy: bat.divider ? Array.from(bat.divider.view.metalProgram) : null,
      program: bat.divider ? bat.divider.program : -1,
      stats: { zrzutow: bat.stats.pours.length, glodS: +bat.stats.starveT.toFixed(2), poZaPraca: +bat.stats.modeBadT.toFixed(2), blonaMin: Number.isFinite(bat.stats.vMin) ? +bat.stats.vMin.toFixed(1) : null, blonaMax: +bat.stats.vMax.toFixed(1), pas: { ...bat.stats.lane } },
      kolektor: Array.from(bat.kolektor(kolOut), (v) => +v.toFixed(2)),
      statki: X.ore ? X.ore.B.stations().map((s) => ({ i: s.i, statek: s.statek, etap: s.etap, kopiecT: s.kopiecT, dostepneT: s.dostepneT, ladowniaT: s.ladowniaT, tasmaT: s.tasmaT, rejsy: s.rejsy, poza: s.poza })) : null
    };
    return out;
  }
  /** Księga baterii (teraz) i stan księgi na żywo (złe kroki, najgorszy bilans, liczba próbek). */
  function audit() {
    if (!bat) return null;
    const a = bat.audit();
    const Lg = X.ledger;
    return { bilans: a.balance, styki: a.styk, elementy: a.elements, niezgodnosc: a.mismatch, ok: a.ok, tony: a.tony, kotly: a.kotly, zlychKrokow: Lg.bad, krokow: Lg.steps, najgorszyBilans: Lg.worst, najgorszeStyki: Lg.worstStyk, pierwszyZly: Lg.firstBad };
  }
  /** Stan stanowisk (harness, panel). */
  function oreStats() {
    if (!X.ore) return null;
    const O = X.ore;
    return {
      stanowiska: O.B.stations(), kroki: O.B.steps, zatrzymania: O.B.stalls,
      partia: { ...O.partia.counts }, kosztStrony: profStat(O.cost.page, O.cost.n), kosztZlozenia: profStat(O.cost.compose, O.cost.n), migawki: O.B.profile(),
      obraz: O.obrazy.map((o) => ({ ...o.counts }))
    };
  }
  /** Skrót stanu (powtarzalność worker ↔ wątek strony): hasz baterii i liczniki stanowisk po kroku. */
  function hash() {
    if (!bat) return null;
    const st = X.ore.B.stations();
    return `${bat.steps}|${bat.hash()}|${st.map((s) => `${s.krok}:${s.kopiecT}:${s.tasmaT}:${s.statek}:${s.etap}`).join(',')}`;
  }
  /** Liczby obrazu (siatki, wierzchołki otoczenia, kotła i gałęzi). */
  function stats() {
    let meshes = 0;
    root.traverse((o) => { if (o.isMesh) meshes++; });
    return {
      siatki: meshes, otoczenieWierzcholki: X.zl ? X.zl.verts : 0, kociolWierzcholki: X.kotly.length ? X.kotly[0].kociol.verts : 0,
      galezieWierzcholki: X.galezie ? X.galezie.verts : null, wnetrza: X.wnetrza.length, budowle: X.B.length, czasyBudowy: { ...X.buildMs },
      kosztKlatki: profStat(X.prof.page, X.prof.n), kosztKroku: profStat(X.prof.step, X.prof.sn), krok: { ...X.timing },
      // (K2-P) stan opcji wydajności: podwójny bufor rudy, linia przed końcem kroku (kopia obrazu), kopce
      k2p: {
        rudaBufor: X.ore ? { podwojny: X.ore.B.double, wlaczony: X.ore.B.buffered } : null,
        liniaWczesniej: { wlaczona: X.liniaW, kopia: X.useFrozen, kopii: X.lf.freezes, rozkladLinia: X.spreader ? X.spreader.lineEarly : null },
        kopce: { ...X.kopce }
      }
    };
  }
  function meshes() { const list = []; root.traverse((o) => { if (o.isMesh) list.push(o); }); return list; }
  /**
   * (etap 4b-b) Warstwy rysunku po budowie (wtyczka dzielnicy: gospodarz przenosi FG na BG w kinie): budowle zestawu
   * i obraz rudy (stosy, ładownie, ziarna w ruchu, pył) — BG / FG, moduły elementów — BG (jak `montaz.js` `setLayers`).
   */
  function setLayers(bg, fg) {
    layers = { bg, fg };
    for (const b of X.B) b.setLayers(bg, fg);
    for (const c of X.tasmy) c.mesh.layers.set(bg);
    for (const { kociol } of X.kotly) kociol.setLayers(bg);
    for (const { w } of X.wnetrza) w.setLayers(bg);
    for (const o of [X.zl, X.linia, X.dz, X.galezie, X.mob, X.smuga]) if (o) o.setLayers(bg);
    const O = X.ore;
    if (O) {
      for (const ob of O.obrazy) ob.setLayers(bg, fg);
      for (const p of O.pyly) p.setLayers(bg, fg);
      if (O.partia) O.partia.setLayers(bg, fg);
      if (O.pylPartia) O.pylPartia.setLayers(bg, fg);
    }
  }
  function profReset() { X.prof.n = 0; X.prof.sn = 0; if (X.ore) { X.ore.B.profReset(); X.ore.cost.n = 0; } }
  return Object.assign(X, {
    build, runUp, frame, advance, stepN, ships, battery, audit, oreStats, hash, stats, meshes, profReset, afterSteps, setLayers, flushSpread, setRozklad,
    setLiniaWczesniej, setRudaBufor, setKopceGora, setKopceDal,
    /** Stan komór (harness): faza, czas w fazie, promień kuli, pole gazu. */
    chambers() {
      return X.wnetrza.map((c) => {
        const S = c.sim.view.stan;
        const g = c.gaz;
        return {
          id: c.K.id, metal: c.M.id, faza: PHASE_NAMES[S[STAN.phase]], wFazie: +S[STAN.phaseT].toFixed(2), promien: +S[STAN.radius].toFixed(1), temperatura: +S[STAN.temp].toFixed(3),
          kula: c.w.ball.visible, masa: c.w.mass.visible, nitka: c.w.thread.visible,
          gaz: g ? { spi: g.asleep, kroki: g.stats.steps, masaPola: +g.stats.mass.toFixed(3), cel: +g.stats.target.toFixed(3) } : null
        };
      });
    },
    dispose() { if (X.ore) X.ore.B.dispose(); }
  });
}

