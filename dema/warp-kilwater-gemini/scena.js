// dema/warp-kilwater-gemini/scena.js
//
// DEMO „WARP — KILWATER GEMINI” (dema/warp-kilwater-gemini.html), ETAP 1: kilwater z prototypu Gemini
// (.tmp/warp-gemini/kilwater.html) przeniesiony 1:1 na silnik gry — rysuje Core3D (kamera ortho pochylona 40°, K — z góry,
// roll zawsze 0), niebo gry (planet3d.assets.js, NebulaSystem), okręt = model Atlasa z Blendera rysowany partią modeli gry
// (shipModels3DGame.js: ProxyModelFrame — materiał, światło modeli, mapa otoczenia i poziomy LOD jak w grze), automat faz
// wzoru (gemini.js), tafla i strugi wzoru w TSL (kilwaterTSL.js) w kroku Core3D.fx. Etap 2: prawdziwe planety gry mijane
// w skoku (planety.js — ciała i strony z układu z ziarna świata, ruch i wielkość wg updateWarpedPlanetTransform wzoru;
// ringi „Halo” na kotwicach soczewki gry, pod taflą w passie `ringTilt`). Etap 3: przyloty i odloty „od planety do planety”
// (planety.js: łańcuch Ziemia → Mars → Jowisz → Saturn → Ziemia; postój przy planecie w skali gry, odlot i przylot
// przejściem skala gry ↔ krzywa wzoru) i wejście / wyjście z warpa gry (wejscieGry.js: WarpNurt gry, rampa wyjścia,
// wstrząsy; przycisk „Wejście i wyjście z gry”, `?gra=0` — wyłączone). Etap 4: druga scena „Przyloty i odloty obok”
// (przyloty.js). Kształt kilwatera w obu scenach (ksztalt.js — uwagi użytkownika: fala węższa, klin narasta od statku,
// fala doganiająca rośnie od wierzchołka): przyciski „Kilwater — szerokość fali” i „Narastanie od statku”.
// PRAWDZIWY ŚWIAT (swiat.js — uwaga użytkownika 2026-12-05: „nie manipulujmy światem gry”): planety i ringi gry w swoich
// miejscach i wielkościach, statek leci przez układ z planem skoku gry (łańcuch postojów etapu 3; ręczny kurs — skok bez
// celu jak klawisz warpa gry); krzywa Gemini planet (etap 2, planety.js: WarpedBodies) zostaje tylko pod `?planety=gemini`
// (A/B harnessu). Poniższe PRZELICZENIE dotyczy kadru, tafli i strug; ruch kadru w prawdziwym świecie — prędkość lotu.
//
// PRZELICZENIE WZORU NA ŚWIAT GRY: płaszczyzna XZ wzoru = płaszczyzna gry (X → x, Z → y, Y → z), jednostka wzoru = k j. gry,
// k = długość Atlasa / 5,035 (wzór: okręt od rufy −2,055 do szpicy dziobu +2,98 wzdłuż kursu — dziób Atlasa leży tam, gdzie
// szpica okrętu wzoru, rufa tam, gdzie jego dysze). Kadr: 96 j. wzoru na szerokość okna (zoom = szerokość / (96 k)) —
// ten sam udział statku w kadrze przy każdym oknie. Środek kadru = początek układu wzoru (kamera wzoru patrzy w (0, 0, 0)),
// statek przy środku z wychyleniem `camLagAlong` wzoru. Kurs wzoru h (0 = północ ekranu, 90° = wschód) = kąt gry h − 90°.
// Świat: początek kadru jedzie po kursie z prędkością warstwy gwiazd „mid” wzoru (starFlowSpeed · 1,05 · k) — niebo gry
// płynie z drogi statku (skyScroll.js); tafla i strugi liczą się względem początku kadru (jak we wzorze).
//
// Adres: ?test=1 — bez pętli rAF (harness: window.__demo).

import { Core3D, RING_TILT_RENDER_LAYER } from '../../src/3d/core3d.js';
import '../../src/3d/planet3d.assets.js';
import { prepareShipModels3D, warmupProxyModels3D, setShipGlbLodMode } from '../../src/3d/ships3d/shipModels3DGame.js';
import { ProxyModelFrame } from '../../src/3d/proxyModelFrame.js';
import { parseShipGlb, shipGlbUrl } from '../../src/3d/ships3d/ships/shipGlb.js';
import { SimClock } from '../../src/game/simClock.js';
import { SYSTEM_MAP_CONSTANTS } from '../../src/data/systemMap.js';
import { HaloRingWorld } from '../../src/game/haloRingWorld.js';
import { HaloRingGame } from '../../src/3d/haloRing/haloRingGame.js';
import { warpLensAnchorSlot } from '../../src/3d/warp/worldLens.js';
import { GameWarpLink, BIG_POOLS, LINK } from './wejscieGry.js';
const LINK_SQUEEZE = LINK.squeeze;       // ścieśnienie smugi przy wejściu i wyjściu z gry (×10)
import { UnitTraffic, UNIT_CLASSES, FLEET } from './przyloty.js';
import {
  KSZTALT, SZEROKOSCI, LADOWANIE, loadKilwaterOpts, saveKilwaterOpts, growEndOf, growSoftOf, overFrontOf, overSoftOf, overSpreadOf,
  surgeNarrowOf, chargeFxWeights, kickFxWeights, KONCE, LAGODNA, ending, settleState, gentleFade
} from './ksztalt.js';
import {
  RING_BODIES, SHOW_TARGETS, PLANET_SIZE_MULTIPLIER, WarpedBodies, buildRealSystem, buildChainRoutes, resolveDemoWorldSeed
} from './planety.js';
import { RealTravel } from './swiat.js';
import { playerHullDrives, warpDriveSpeed } from '../../src/data/driveModes.js';
import { SHIP_FLIGHT_SPECS } from '../../src/data/shipFlightSpecs.js';
import { WARP_EXIT_MOMENTUM } from '../../src/game/warpDrive.js';
import {
  PHASE, PHASE_NAMES, PHASE_KEYS, createGeminiState, enterPhase, updateSimulation, jumpNow, setManualHeadingDeg,
  toggleAutoCourse, toggleTilt, toggleSlowmo
} from './gemini.js';
import {
  U, SU, createBgCopyTexture, createWakePlane, createStreakLayer, streakAttributes, mulberry32
} from './kilwaterTSL.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const TEST = params.get('test') === '1';
// Scena (etap 4): wybór przyciskiem w panelu, zapamiętany w przeglądarce (przeładowanie strony); harness może podać ?scena=.
const SCENE_KEY = 'kilwaterGeminiScena';
let SCENE = 'skok';
try { SCENE = params.get('scena') || localStorage.getItem(SCENE_KEY) || 'skok'; } catch { SCENE = params.get('scena') || 'skok'; }
if (SCENE !== 'przyloty') SCENE = 'skok';
const S2 = SCENE === 'przyloty';
document.body.classList.toggle('s2', S2);
// Kształt kilwatera (ksztalt.js, obie sceny): szerokość fali i narastanie klina — przyciski w panelu, pamięć przeglądarki
let STORE = null;
try { STORE = window.localStorage; } catch { STORE = null; }
const KW = loadKilwaterOpts(params, STORE);
const DEG = Math.PI / 180;
const errEl = $('errors');
function reportError(text) {
  errEl.style.display = 'block';
  errEl.textContent += `${text}\n`;
  console.error(text);
}
window.addEventListener('error', (e) => reportError(`JS: ${e.message} @ ${e.filename}:${e.lineno}`));
window.addEventListener('unhandledrejection', (e) => reportError(`Promise: ${e.reason?.stack || e.reason}`));

// ---------------------------------------------------------------------------
// Stałe przeliczenia wzoru
// ---------------------------------------------------------------------------
const VIEW_WIDTH_BASE = 96;            // kadr wzoru [j. wzoru na szerokość okna]
const GEMINI_BOW = 2.98;               // szpica dziobu okrętu wzoru (leftTip: z −2,62, stożek 0,72) [j. wzoru przed środkiem]
const GEMINI_STERN = 2.055;            // tył dysz okrętu wzoru (mainNozzle: z 1,98 + 0,075) [j. wzoru za środkiem]
const GEMINI_SHIP_LEN = GEMINI_BOW + GEMINI_STERN;
const GEMINI_SHIP_Y = 0.06;            // okręt wzoru nad taflą (shipRoot.position.y)
const STAR_MID = 1.05;                 // warstwa gwiazd „mid” wzoru (midStars.offset: starFlowSpeed · 1,05)

// ---------------------------------------------------------------------------
// Okno i Core3D
// ---------------------------------------------------------------------------
let W = innerWidth;
let H = innerHeight;
const glCanvas = $('webgl-layer');
glCanvas.width = W;
glCanvas.height = H;
Core3D.init(glCanvas);
Core3D.resize(W, H);
window.Core3D = Core3D;
// Kopia celu sceny w środku passa świata (tło pod taflą) czyta rozwiązaną teksturę celu MSAA — rozwiązanie w każdym
// passie (przełącznik A/B Core3D; obraz passów bez zmian, więcej pracy GPU). Bez tego kopia brałaby obraz poprzedniej klatki.
Core3D.msaaResolveOnce = false;

// Świat: Słońce gry w środku świata (12 mln j.), planety z ziarna świata użytkownika (planety.js). Statek stoi daleko na
// północ od Słońca (35 AU) — Słońce na południe kadru (przy kamerze 40° najmniej nocy na tarczach planet i cienia na
// bryłach — notatki dem warpa), droga statku odjeżdża od początku najwyżej 1 mln j. (potem powrót).
const SUN_AT = 6_000_000;
const START = { x: SUN_AT, y: SUN_AT - 1_500_000 };
const SUN = {
  x: SUN_AT, y: SUN_AT, r: SYSTEM_MAP_CONSTANTS.sunRadius,
  color: { core: '#ffe88a', mid: '#ffbe3b', rim: '#ff8c1a' },
  corona: { rays: 72, jitter: 0.35, length: 0.85, pulse: 0.22, haze: 2.8 },
  seed: 93731
};
window.SUN = SUN;
// Lista planet gry (RenderWorld.planets) pusta: z niej niebo wycina gwiazdy pod tarczami, a maska liczona w kamerze tła nie
// pokrywa się z tarczą obrazu w rzucie ortho (czarna obwódka — notatka dema warp-kilwater-obraz). Tarcze zasłaniają tło same.
window.planets = [];

// Etap 2: układ gry z ziarna świata, trasy pokazu (Ziemia, Mars, Jowisz, Saturn), obrazy ciał skoku
const SEED_INFO = resolveDemoWorldSeed(location.search, window.localStorage);
const SYSTEM = buildRealSystem(SEED_INFO.seed, SUN);
window.WORLD_UNITS_PER_AU = SYSTEM.auInWorldUnits;
// Etap 3: przyloty i odloty „od planety do planety” — łańcuch postojów Ziemia → Mars → Jowisz → Saturn → Ziemia
const ROUTES = buildChainRoutes(SYSTEM.planets);
const bodies = new WarpedBodies(SYSTEM.planets, SEED_INFO.seed);
bodies.trips = true;
const routeFor = (jumpIdx) => (ROUTES.length ? ROUTES[(Math.max(1, jumpIdx) - 1) % ROUTES.length] : null);
// LOT PRZEZ PRAWDZIWY ŚWIAT (swiat.js — uwaga użytkownika 2026-12-05: „nie manipulujmy światem gry”): moduł planet dostaje
// KOPIE prawdziwych planet (te same id, miejsca i wielkości — z księżycami jak w grze; kopie, bo pokaz pod kurtyną na chwilę
// je przestawia, a świat ringów trzyma oryginały), ringi „Halo” na swoich planetach, statek leci przez układ z planem skoku
// gry. `?planety=gemini` — dawna krzywa Gemini (etapy 2–3; tylko A/B harnessu).
const REAL = params.get('planety') !== 'gemini';
const PLANET_DATA = SYSTEM.planets.map((p) => ({ ...p }));
const REAL_BY_ID = new Map(SYSTEM.planets.map((p, i) => [p.id, { real: p, data: PLANET_DATA[i] }]));
const STOPS = SHOW_TARGETS.filter((id) => SYSTEM.planets.some((p) => p.id === id));   // postoje łańcucha (etap 3)
const TRIP_AT = { i: 0 };          // indeks postoju w STOPS: przy którym statek stoi albo do którego leci
const nextStop = () => STOPS[(TRIP_AT.i + 1) % STOPS.length];
const stopAfter = (id) => STOPS[(STOPS.indexOf(id) + 1) % STOPS.length];
let TRAVEL = null;                 // RealTravel — po wymiarach Atlasa i ringach (start)
const _mv = { x: 0, y: 0 };
const MANUAL = { h: 0 };           // kurs ręczny [rad, kurs wzoru] — na następny skok (w skoku kurs stoi, jak w grze)
console.info(`[kilwater Gemini] ziarno świata ${SEED_INFO.seed} (${SEED_INFO.source}); trasy: ${ROUTES.map((r) => `${r.from}→${r.to} (mija ${r.target})`).join(', ')}`);
let haloWorld = null;
let haloRings = null;
let link = null;               // etap 3: wejście i wyjście z warpa gry (wejscieGry.js)
let units = null;              // etap 4: przyloty i odloty jednostek obok (przyloty.js) — scena 2
const VIEW = { cx: 0, cy: 0, hw: 1, hh: 1, px: 0, py: 0, L: 1 };
// KAMERA UŻYTKOWNIKA (uwaga 2026-12-06: „przyloty i odloty dzieją się czasem za daleko od statku, nie mogę objąć efektu”):
// mnożnik zbliżenia wobec kadru sceny (kółko myszy do kursora, przyciski, + / − / 0) i przesunięcie kadru [j. gry] —
// przeciąganie myszą w scenie 2 (w scenie 1 kadr zostaje przy statku: tafla i strugi wzoru są wokół środka kadru).
// Miejsca przylotów liczy kadr BAZOWY (VIEW) — zoom nie zmienia, gdzie jednostki się pojawiają.
const UCAM = { zoom: 1, panX: 0, panY: 0, min: S2 ? 0.25 : 0.6, max: S2 ? 5 : 2.5 };
const SHAKE = { x: 0, y: 0 };

const G = createGeminiState();
G.onJump = (n) => {
  if (!REAL) return bodies.randomizeForJump(n, routeFor(n), G.phase === PHASE.CRUISE);
  if (!TRAVEL || S2) return null;
  const J = TRAVEL.jump;
  if (G.autoCourse) {
    // pętla automatyczna: następny postój łańcucha („Skocz teraz” w locie — ten sam cel, od miejsca i prędkości tej chwili)
    const to = J.on && J.kind === 'trip' && G.phase === PHASE.CRUISE ? J.targetId : nextStop();
    TRIP_AT.i = STOPS.indexOf(to);
    TRAVEL.planJump(n, to, stopAfter(to), 0, -1);
  } else {
    // ręczny kurs: skok bez celu jak klawisz warpa gry (planWarpEmergency)
    const th = G.targetHeading;
    TRAVEL.planJump(n, null, null, Math.sin(th), -Math.cos(th));
  }
  G.targetHeading = Math.atan2(J.dirX, -J.dirY);   // dziób na kurs odcinka (dociąga się w ładowaniu i kopie)
  return J;
};
G.pickHeading = (n) => {
  if (!REAL) { const r = routeFor(n); return r ? r.headingDeg : NaN; }
  if (!TRAVEL || S2) return NaN;
  const to = nextStop();
  return TRAVEL.headingTo(to, stopAfter(to)) / DEG;
};
G.cruiseEnd = () => REAL && !S2 && !!TRAVEL && TRAVEL.cruiseDone(link && link.on ? link : null);
const cam = { x: START.x, y: START.y, zoom: 0.3, tilt: G.currentTiltRad, roll: 0 };
window.camera = cam;
const origin = { x: START.x, y: START.y };          // początek układu wzoru w świecie gry (środek kadru)
const shipMirror = { x: START.x, y: START.y, vx: 0, vy: 0, angle: 0, dead: false };
const shipPose = { x: START.x, y: START.y, angle: 0 };
window.ship = shipMirror;
window.__interpShipPose = shipPose;

// Wir iskier z gry przy odlocie gracza (jak u NPC — zawsze przy wejściu i wyjściu z gry; uwaga użytkownika 2026-12-06: „w skoku
// gracza nie ma wiru iskier, którą mają NPC”; dawniej efekt ładowania 7, domyślnie wyłączony): stan zbierania dla GameWarpLink
// (wejscieGry.js) — w ładowaniu siła = postęp (smoothstep jak build osi odlotu gry), po kopie gaśnie w 0,3 s.
// Od kopu wir stoi w świecie (uwaga użytkownika 2026-12-06: „postaw go tak, żeby wlatywać w jego środek”): statek rusza
// i przelatuje przez środek wiru (prędkość skoku rośnie od kopu — swiat.js: wejście ~0,9 s), wir gaśnie dopiero po przelocie
// środka kadłuba przez jego środek (GATHER.passFade s; najpóźniej GATHER.maxHold s po kopie).
const GATHER = { t: 0, fade: 0, kick: -1, passed: false, passFade: 0.2, maxHold: 1.2 };
function stepGather(d) {
  if (!link) return;
  const g = link.gather;
  const on = !S2 && link.on;
  const ang = Math.atan2(G.forward.y, G.forward.x);
  if (on && G.phase === PHASE.CHARGE) {
    const u = Math.max(0, Math.min(1, G.pNorm));
    GATHER.t = G.phaseTime;
    g.build = u * u * (3 - 2 * u);
    GATHER.fade = 1;
    GATHER.kick = -1;
    GATHER.passed = false;
    g.x = shipMirror.x; g.y = shipMirror.y;
    g.angle = ang;
  } else if (on && G.phase === PHASE.BURST && GATHER.fade > 0) {
    // wir w świecie (miejsce z ostatniego kroku ładowania); gaśnie po przelocie statku przez jego środek
    if (GATHER.kick < 0) GATHER.kick = 0;
    GATHER.kick += d;
    GATHER.t += d;
    const D = link._gatherD;
    if (!GATHER.passed && D) {
      const along = (shipMirror.x - D.cx) * Math.cos(g.angle) + (shipMirror.y - D.cy) * Math.sin(g.angle);
      if (along >= 0) GATHER.passed = true;
    }
    if (GATHER.passed || GATHER.kick > GATHER.maxHold) GATHER.fade = Math.max(0, GATHER.fade - d / GATHER.passFade);
  } else {
    GATHER.fade = 0;
    g.x = shipMirror.x; g.y = shipMirror.y;
    g.angle = ang;
  }
  g.on = on && GATHER.fade > 0.002;
  g.k = g.build * GATHER.fade;
  g.t = GATHER.t;
}

// ZAKOŃCZENIE „Osiadanie” gracza (ksztalt.js: settleState): w chwili hamowania (wejście w fazę BRAKE) wierzchołek klina zostaje
// w ośrodku — przesunięcie [j. wzoru] = droga początku kadru (statku w świecie) wzdłuż kursu + zmiana wysunięcia statku w kadrze
// (camLagAlong) od tej chwili; L0 — długość widocznego śladu (narastanie, najwyżej ~1,3 pół kadru).
const SETTLE = { phase: -1, ox: 0, oy: 0, lag: 0, shift: 0, L0: 0 };
const _settle = {};
function stepSettle() {
  if (G.phase === PHASE.BRAKE) {
    if (SETTLE.phase !== PHASE.BRAKE) {
      SETTLE.ox = origin.x; SETTLE.oy = origin.y; SETTLE.lag = G.camLagAlong;
      SETTLE.L0 = Math.min(KW.grow ? GW.D : KSZTALT.far, 1.3 * (VIEW_WIDTH_BASE * 0.5) / Math.max(0.25, UCAM.zoom));
    }
    SETTLE.shift = ((origin.x - SETTLE.ox) * G.forward.x + (origin.y - SETTLE.oy) * G.forward.y) / S.k + (G.camLagAlong - SETTLE.lag);
  } else SETTLE.shift = 0;
  SETTLE.phase = G.phase;
}

// Narastanie klina gracza (ksztalt.js): długość D od rufy [j. wzoru] — od kopu (wejście w fazę zrywu) rośnie z drogą żył
// kilwatera wzoru (faza fal × 1,45 / 0,26); bez kopu (stan ustawiony harnessem) — klin cały.
const GW = { D: KSZTALT.far, prev: -1, phase: 0 };
function stepGrow() {
  if (G.phase === PHASE.BURST && GW.prev !== PHASE.BURST) GW.D = 0;
  else {
    const dp = G.wakePhaseTime - GW.phase;
    if (dp > 0) GW.D = Math.min(KSZTALT.far, GW.D + dp * KSZTALT.veinFlow);
  }
  GW.prev = G.phase;
  GW.phase = G.wakePhaseTime;
}

const S = {
  k: 340, bowX: 900, sternX: -900, x0: 0,          // skala i dopasowanie Atlasa (z pliku modelu)
  last: -1, paused: false, frames: 0, showcase: false, time: 0, cx: 0, px: 0, py: 0, angle: 0, gameFx: true,
  syncPipes: 0, syncNames: [], ready: false
};

// ---------------------------------------------------------------------------
// Efekt: tafla i strugi (krok Core3D.fx — uniformy i poza siatek tej klatki)
// ---------------------------------------------------------------------------
const bgCopy = createBgCopyTexture();
// Kopia tła tylko w passie świata: compileAsync rozgrzewki też woła updateBefore węzłów (pułapka 31) — kopia celu poza
// renderem kończyła cudzy, zamknięty już pass („RenderPassEncoder was already ended”). Hak passa `ortho` uzbraja kopię.
const bgCopyArm = { on: false };
const plane = createWakePlane(bgCopy, bgCopyArm);
Core3D.addPassHook('ortho', () => { bgCopyArm.on = true; });
const rnd = mulberry32(1234567);
const lowerData = streakAttributes(115, -9.5, -1.2, rnd);
const upperData = streakAttributes(52, 1.5, 6.8, rnd);
const lowerStreaks = createStreakLayer(lowerData, 115, 0.58, true);
const upperStreaks = createStreakLayer(upperData, 52, 0.48, false);
const fxMeshes = [lowerStreaks, plane, upperStreaks];
for (const m of fxMeshes) Core3D.scene.add(m);

function placeFxMesh(m) {
  m.position.set(origin.x, -origin.y, 0);
  m.scale.setScalar(S.k);
  m.updateMatrixWorld(true);
}
function writeUniforms() {
  const s = G;
  U.uTime.value = s.time;
  U.uWakePhase.value = s.wakePhaseTime;
  U.uShipPos.value.set(s.shipX, s.shipZ);
  U.uForward.value.set(s.forward.x, s.forward.y);
  U.uRight.value.set(s.right.x, s.right.y);
  U.uWakeStrength.value = s.wakeStrength * (link && link.on ? link.squeeze.keep : 1);
  U.uChargeTension.value = s.chargeTension;
  U.uFlashIntensity.value = s.flashIntensity;
  U.uShockOrigin.value.set(s.shockOrigin.x, s.shockOrigin.y);
  U.uShockRadius.value = s.shockRingRadius;
  U.uShockAlpha.value = s.shockRingAlpha;
  U.uOvertakeOffset.value = s.overtakeOffset;
  U.uOvertakeStrength.value = s.overtakeStrength;
  U.uUserRefraction.value = s.userRefractionScale;
  U.uUserWake.value = s.userWakeScale;
  U.uWakeSqueeze.value = link && link.on ? link.squeeze.main : 1;
  U.uOverSqueeze.value = link && link.on ? link.squeeze.over : 1;
  // kształt (ksztalt.js): szerokość; narastanie — koniec klina w ośrodku, fala doganiająca rośnie od wierzchołka
  // (zamiast rozchylenia całej naraz: ścieśnienie fali doganiającej etapu 3 wtedy 1)
  U.uWideK.value = 1 / KW.width;
  U.uOverSpread.value = overSpreadOf(KW.width);     // fala przylotu nie poszerza się przy węższych ustawieniach
  U.uSurgeK.value = surgeNarrowOf(KW.width);        // … a jej czoło idzie przy ramionach klina
  const cs = KW.chargeSize || KSZTALT.chargeSize;   // pierścienie ładowania Gemini mniejsze (uwaga użytkownika; harness: A/B)
  U.uChargeSize.value = cs;
  U.uChargeWave.value = Math.sqrt(cs);
  // efekty ładowania do łączenia (panel „Ładowanie”): wagi, postęp ładowania; korytarz kursu — też strugi gracza
  chargeFxWeights(KW.charge, U.uChargeFxA.value, U.uChargeFxB.value);
  U.uChargeP.value = s.phase === PHASE.CHARGE ? s.pNorm : (s.phase === PHASE.BURST ? 1 : 0);
  // kop (panel „Kop”): pierścień Gemini na zewnątrz / refrakcja do wewnątrz; czas względem kopu — w ładowaniu ujemny (do kopu),
  // poza nim daleko (refrakcja do wewnątrz trwa w ostatnich IMPLOZJA.time s ładowania)
  kickFxWeights(KW.charge, U.uKickFx.value);
  U.uKickT.value = s.phase === PHASE.CHARGE ? s.phaseTime - s.phaseDuration : 1e3;
  // strugi tła NIE schodzą się do korytarza (uwaga użytkownika 2026-12-06: „rozciągnięte gwiazdy biorą się do środka
  // w ładowaniu — nie chcę tego objętościowego efektu; niech się po prostu pojawia w linii”) — korytarz to sam pas na tafli
  SU.uCorridor.value = 0;
  SU.uShipAlong.value = s.camLagAlong;
  // korytarz kursu kończy się w środku wiru odlotu gracza (punkt skoku gry: 4,5 L od środka kadłuba — wejscieGry.js)
  U.uVortexS.value = link && link.on && !S2 ? (S.cx - S.x0 + 4.5 * link.L) / S.k : 1e5;
  if (KW.grow) {
    U.uGrowEnd.value = growEndOf(GW.D);
    U.uGrowSoft.value = growSoftOf(GW.D);
    U.uOverFront.value = s.phase === PHASE.BRAKE ? overFrontOf(s.phaseTime) : KSZTALT.far;
    U.uOverSoft.value = overSoftOf(U.uOverFront.value);
    U.uOverSqueeze.value = 1;
  } else {
    U.uGrowEnd.value = -KSZTALT.far;
    U.uGrowSoft.value = 1;
    U.uOverFront.value = KSZTALT.far;
    U.uOverSoft.value = 1;
  }
  // ZAKOŃCZENIE przy hamowaniu (ksztalt.js: KONCE; uwaga użytkownika 2026-12-08: „jak się skończy efekt, to mocno leci do
  // przodu — zbyt agresywne”): osiadanie — klin w ośrodku, rozluźnienie, żyłki, ślad gaśnie od końca, podniesienie z samej
  // refrakcji, bez fali doganiającej; łagodna fala — amplituda maleje z drogą fali; fala Gemini — bez zmian
  const konc = ending(KW.konc);
  let overVis = s.overtakeStrength;
  U.uWakeShift.value = 0;
  U.uWakeDetail.value = 1;
  U.uSettle.value.set(0, 0);
  if (s.phase === PHASE.BRAKE && konc === 'osiadanie') {
    const st = settleState(s.phaseTime, link && link.on ? LINK_SQUEEZE : 1, SETTLE.L0, _settle);
    U.uWakeStrength.value = st.strength;
    U.uWakeSqueeze.value = st.squeeze;
    U.uWakeDetail.value = st.detail;
    U.uWakeShift.value = SETTLE.shift;
    U.uGrowEnd.value = st.growEnd;
    U.uGrowSoft.value = st.growSoft;
    U.uOvertakeStrength.value = 0;
    U.uSettle.value.set(st.bumpS, st.bumpA);
    overVis = 0;
  } else if (s.phase === PHASE.BRAKE && konc === 'lagodna') {
    U.uOvertakeStrength.value = s.overtakeStrength * gentleFade(s.overtakeOffset);
    overVis = U.uOvertakeStrength.value;
  }
  SU.uForwardXZ.value.set(s.forward.x, s.forward.y);
  SU.uRightXZ.value.set(s.right.x, s.right.y);
  SU.uStreamDist.value = s.streamDistance;
  SU.uWarpFactor.value = Math.max(s.warpSpeed, overVis * 0.45);
}
Core3D.addFxStep({
  name: 'kilwater Gemini',
  update() {
    if (!S.ready) return;      // uniformy zostają przy zerach do końca rozgrzewki (pułapka 46)
    writeUniforms();
    for (const m of fxMeshes) placeFxMesh(m);
  }
});

// ---------------------------------------------------------------------------
// Atlas: partia modeli gry (ProxyModelFrame), poza z automatu wzoru, pochylenie i przechył obrotem siatki partii
// ---------------------------------------------------------------------------
const shipRec = { modelId: 'atlas', paint: 'atlas', x: START.x, y: START.y, angle: 0, k: 1, lod: -1, seen: 0 };
let atlasBatches = [];
let atlasScan = -1;
const _q = { x: 0, y: 0, z: 0, w: 1 }, _qa = { x: 0, y: 0, z: 0, w: 1 }, _qb = { x: 0, y: 0, z: 0, w: 1 };
const _rp = { x: 0, y: 0, z: 0 };
function axisQuat(x, y, z, angle, out) {
  const h = angle * 0.5, s = Math.sin(h);
  out.x = x * s; out.y = y * s; out.z = z * s; out.w = Math.cos(h);
  return out;
}
function mulQuat(a, b, out) {
  const x = a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y;
  const y = a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x;
  const z = a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w;
  const w = a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z;
  out.x = x; out.y = y; out.z = z; out.w = w;
  return out;
}
function rotByQuat(q, x, y, z, out) {
  const ux = q.x, uy = q.y, uz = q.z, w = q.w;
  const cx = uy * z - uz * y, cy = uz * x - ux * z, cz = ux * y - uy * x;
  const dx = uy * cz - uz * cy, dy = uz * cx - ux * cz, dz = ux * cy - uy * cx;
  out.x = x + 2 * (w * cx + dx); out.y = y + 2 * (w * cy + dy); out.z = z + 2 * (w * cz + dz);
  return out;
}

/** Rysunek Atlasa tej klatki: poza z automatu wzoru (statek na tafli, kurs, pochylenie, przechył). */
const DRAWVIEW = { camX: 0, camY: 0, zoomPx: 1, hw: 1, hh: 1 };
function drawShip(px, py, angle) {
  // początek modelu: punkt środka okrętu wzoru leży na osi modelu w x0 (od dziobu wstecz o 2,98 k)
  const fx = Math.cos(angle), fy = Math.sin(angle);
  shipRec.x = px - fx * S.x0;
  shipRec.y = py - fy * S.x0;
  shipRec.angle = angle;
  ProxyModelFrame.list[0] = shipRec;
  let nRec = 1;
  if (units) {
    // kadr do LOD i odcinania tafli jednostek (partia): px bufora na j. świata, pół kadru w płaszczyźnie gry
    const zp = Core3D.viewZoom(cam);
    const rt = Core3D.composerTarget;
    DRAWVIEW.camX = cam.x; DRAWVIEW.camY = cam.y; DRAWVIEW.zoomPx = zp;
    DRAWVIEW.hw = (rt?.width || W) * 0.5 / zp;
    DRAWVIEW.hh = (rt?.height || H) * 0.5 / (zp * Math.max(0.2, Math.cos(cam.tilt)));
    nRec = S.showcase ? showcaseUnits(ProxyModelFrame.list, 1) : units.draw(ProxyModelFrame.list, 1, DRAWVIEW);
  }
  ProxyModelFrame.count = nRec;
  ProxyModelFrame.drawStandalone?.(cam.zoom);
  if (atlasScan !== Core3D.scene.children.length) {
    atlasScan = Core3D.scene.children.length;
    atlasBatches = Core3D.scene.children.filter((o) => o.isMesh && /^proxy ruchu 3D: atlas /.test(o.name || ''));
  }
  // Wzór: shipRoot.rotation.y = −kurs, tiltGroup.rotation (x = pochylenie, z = przechył; Euler XYZ → Rx · Rz).
  // Osie sceny: przód okrętu (fx, −fy, 0), prawa burta (fy... ) — przechył wokół przodu, pochylenie wokół prawej burty.
  const ax = fx, ay = -fy;                 // przód w osiach sceny
  const rx = -ay, ry = ax;                 // lewa burta w osiach sceny (z × przód)
  // wzór: +pochylenie unosi dziób (obrót wokół +X okrętu wzoru = jego prawej burty); +przechył unosi prawą burtę
  axisQuat(-rx, -ry, 0, G.shipPitch, _qb);   // wokół prawej burty: dziób w górę przy + (prawa burta = −lewa)
  axisQuat(ax, ay, 0, -G.shipBank, _qa);     // wokół przodu: +przechył wzoru unosi prawą burtę
  mulQuat(_qb, _qa, _q);
  const px0 = px, py0 = -py;              // punkt obrotu (środek okrętu wzoru) w osiach sceny
  for (const m of atlasBatches) {
    if (!m.visible) continue;
    m.quaternion.set(_q.x, _q.y, _q.z, _q.w);
    const lx = px0 - m.position.x, ly = py0 - m.position.y;
    rotByQuat(_q, lx, ly, 0, _rp);
    m.position.set(m.position.x + lx - _rp.x, m.position.y + ly - _rp.y, -_rp.z + GEMINI_SHIP_Y * S.k);
    m.updateMatrixWorld();
  }
}

// ---------------------------------------------------------------------------
// Klatka
// ---------------------------------------------------------------------------
// Pokaz pod kurtyną (scena 2): każdy model jednostek w kadrze (partie modeli i poziom szczegółów jak w scenie) i tafle
// kilwateru jednostek widoczne — pipeline'y powstają przed pętlą, nie w klatce pierwszego przylotu.
const _showRecs = [];
// Pokaz pod kurtyną w prawdziwym świecie: kopie planet modułu planet na chwilę w siatce przy środku kadru (małe tarcze —
// jak pokaz etapu 2), ringi kotwicami soczewki; po pokazie kopie wracają do prawdziwych miejsc i wielkości.
function showcaseReal(on) {
  PLANET_DATA.forEach((d, i) => {
    const p = SYSTEM.planets[i];
    if (!on) { d.x = p.x; d.y = p.y; d.r = p.r; d.ringWorldRadius = p.ringWorldRadius; return; }
    const col = i % 4, row = (i / 4) | 0;
    const D = 4.0 * S.k;
    d.x = origin.x + (col - 1.5) * 22 * S.k;
    d.y = origin.y + (row - 0.5) * 22 * S.k;
    if (RING_BODIES.has(p.id)) d.ringWorldRadius = D / Math.cos(cam.tilt);
    else d.r = D / PLANET_SIZE_MULTIPLIER;
  });
}

function showcaseUnits(list, start) {
  let n = start;
  UNIT_CLASSES.forEach((c, i) => {
    const m = units.models.get(c.model);
    if (!m) return;
    const r = _showRecs[i] || (_showRecs[i] = { modelId: c.model, paint: c.paint, x: 0, y: 0, angle: 0, k: 1, lod: -1, seen: 0 });
    r.x = origin.x + (i - 2.5) * 2600 - m.cx;
    r.y = origin.y + 3000;
    r.angle = 0;
    list[n++] = r;
  });
  units.planes.forEach((pl, i) => {
    const gk = pl.userData.gk;
    gk.charge = 0.5; gk.wake = 0.5; gk.rect.set(-20, 20, -10, 10); gk.rot.set(1, 0); gk.refrK = 1;
    pl.visible = true;
    pl.position.set(origin.x + (i - 2.5) * 2600, -(origin.y - 3000), 0);
    pl.scale.setScalar(200);
    pl.updateMatrixWorld(true);
  });
  return n;
}

function stepSim(dt) {
  if (REAL && TRAVEL && !S2) {
    // kurs w skoku stoi (gra: kurs od ładowania, w locie bez skrętu); w dryfie — kurs następnego skoku (pętla: następny
    // postój łańcucha, ręczny: wybrany kierunek)
    const J = TRAVEL.jump;
    if (G.phase !== PHASE.DRIFT && J.on) G.targetHeading = Math.atan2(J.dirX, -J.dirY);
    else if (G.phase === PHASE.DRIFT) G.targetHeading = G.autoCourse ? TRAVEL.headingTo(nextStop(), stopAfter(nextStop())) : MANUAL.h;
  }
  const d = updateSimulation(G, dt);
  stepGrow();                                // narastanie klina gracza (ksztalt.js)
  stepGather(d);                             // wir iskier z gry przed dziobem gracza (odlot jak u NPC)
  if (link) link.wir3d = KW.wir3d !== false; // wir stojący 3D / płaski z gry (też w krokach harnessu bez rysunku)
  // zakończenie kilwatera (ksztalt.js: KONCE): łagodna fala — fala doganiająca wolniej i krócej (automat wzoru)
  const konc = ending(KW.konc);
  G.overtakeSpeedK = konc === 'lagodna' ? LAGODNA.speedK : 1;
  G.overtakeCap = konc === 'lagodna' ? LAGODNA.cap : Infinity;
  if (link) link.koniec = konc;
  if (link) link.step(d);                    // etap 3: stan skoku gry, rampa, ślizg, wstrząsy (po automacie — jak gra)
  if (REAL) {
    // prawdziwy świat: statek (środek kadru) leci po odcinku skoku z prędkością planu gry; scena 2 — stoi
    if (TRAVEL && !S2) {
      TRAVEL.step(d, G.phase, link && link.on ? link : null, G.warpSpeed, _mv);
      origin.x = TRAVEL.x;
      origin.y = TRAVEL.y;
    }
  } else {
    bodies.step(G, S.k, G.currentTiltRad);    // postój przy planecie w chwili zmiany fazy (etap 3)
    // początek kadru po kursie (droga statku dla nieba gry): j. wzoru → j. gry, Z wzoru = y gry
    // scena 2: Atlas stoi — kadr i świat bez drogi (jednostki stoją w świecie)
    const v = S2 ? 0 : G.starFlow * STAR_MID * S.k;
    origin.x += G.forward.x * v * d;
    origin.y += G.forward.y * v * d;
    // świat obrazu bez końca: po 1 mln j. powrót (niebo traktuje skok jak cięcie; Słońce zostaje poza kadrem)
    const ox = origin.x - START.x, oy = origin.y - START.y;
    if (ox * ox + oy * oy > 1e12) { origin.x = START.x; origin.y = START.y; }
  }
  stepSettle();                              // osiadanie: kotwica klina w ośrodku (przesunięcie od chwili hamowania)
  S.time += d;
  updatePose();
  // scena 2: harmonogram, rejestr ruchu warpa gry, ruch i kilwater jednostek (kadr: pole przylotów w płaszczyźnie)
  if (units) units.step(d, VIEW);
  // efekty skoku gry w KAŻDYM kroku (kroki harnessu bez rysunku mają ten sam czas efektu co gra)
  if (link) link.frame(d, cam, shipMirror, units ? units.traffic.time : undefined);
  return d;
}

// Kamera i poza statku tej chwili: środek kadru = początek wzoru, kadr 96 j. wzoru na szerokość, pochylenie wzoru
// (płynne), bez obrotu kadru; wstrząs kamery gry (etap 3) w px ekranu. Statek w świecie (lustro dla nieba gry i dla
// efektów skoku gry — środek kadłuba Atlasa, długość i szerokość).
function updatePose() {
  // scena 2: kadr 2× bliżej (Atlas ~10% szerokości) — jednostki mniejsze od Atlasa czytelne
  const baseZoom = W / ((S2 ? VIEW_WIDTH_BASE * 0.5 : VIEW_WIDTH_BASE) * S.k);
  cam.zoom = baseZoom * UCAM.zoom;
  cam.tilt = G.currentTiltRad;
  cam.roll = 0;
  if (link) link.shakeOffset(S.time, SHAKE); else { SHAKE.x = 0; SHAKE.y = 0; }
  cam.x = origin.x + UCAM.panX + SHAKE.x / cam.zoom;
  cam.y = origin.y + UCAM.panY + SHAKE.y / cam.zoom;
  const px = origin.x + G.shipX * S.k;
  const py = origin.y + G.shipZ * S.k;
  const angle = Math.atan2(G.forward.y, G.forward.x);
  const v = REAL ? (TRAVEL ? TRAVEL.v : 0) : G.starFlow * STAR_MID * S.k;
  const c = S.cx - S.x0;                     // środek kadłuba Atlasa od punktu środka okrętu wzoru (wzdłuż osi)
  shipMirror.x = shipPose.x = px + G.forward.x * c;
  shipMirror.y = shipPose.y = py + G.forward.y * c;
  shipMirror.vx = G.forward.x * v;
  shipMirror.vy = G.forward.y * v;
  shipMirror.angle = shipPose.angle = angle;
  S.px = px; S.py = py; S.angle = angle;
  // kadr w płaszczyźnie gry (scena 2: pole przylotów jednostek)
  VIEW.cx = origin.x; VIEW.cy = origin.y;
  VIEW.hw = W / (2 * baseZoom);                      // kadr bazowy (bez zoomu użytkownika) — pole przylotów
  VIEW.hh = H / (2 * baseZoom * Math.max(0.2, Math.cos(cam.tilt)));
  VIEW.px = shipPose.x; VIEW.py = shipPose.y; VIEW.L = S.bowX - S.sternX;
  if (units) units.view = VIEW;
}

// Ringi „Halo” z obrazem planety: kotwica soczewki gry (worldLens.js — po updatePlanets3D, który kotwice czyści) =
// środek i skala obrazu planety; ring cały pod taflą — warstwa passa `ringTilt` (ortho, po planetach, przed światem gry)
// także dla części nad płaszczyzną (FG ringu leżałby nad statkiem i kilwaterem).
const RING_UNDER_LAYERS = Object.freeze({ default: RING_TILT_RENDER_LAYER, fg: RING_TILT_RENDER_LAYER });
function syncRings(d, nowMs) {
  if (!haloRings) return;
  for (const key of RING_BODIES) {
    // prawdziwy świat: ring na swojej planecie (kotwica tylko w pokazie pod kurtyną — bryła buduje się przed pętlą)
    const e = (REAL ? REAL_BY_ID : bodies.byId).get(key);
    const slot = warpLensAnchorSlot(key);
    const shown = REAL ? S.showcase && !!e : e && e.data.x !== -9e7;
    slot.on = !!shown;
    if (!shown) continue;
    slot.x = e.data.x;
    slot.y = e.data.y;
    slot.k = e.data.ringWorldRadius / e.real.ringWorldRadius;
    slot.rx = e.real.x;
    slot.ry = e.real.y;
    slot.real = 0;
    slot.vis = true;
    slot.q = null;
    slot.turned = false;
  }
  haloWorld.frame({ nowMs, gameDt: d, frameDt: d, ship: shipMirror, sun: SUN });
  haloRings.update(d, cam, { sun: SUN, ship: shipMirror, gameDt: d, quality: 'high', splitScreen: false });
  let any = false;
  for (const e of haloRings.entries) {
    if (!e.ring) continue;
    if (e.__kgMode !== e.layerMode) { e.ring.setLayers(RING_UNDER_LAYERS); e.__kgMode = e.layerMode; }
    if (e.visible) any = true;
  }
  if (any) Core3D.markRingTiltLayerActive();
}

// Czas CPU klatki (krok sceny + aktualizacje + wysłanie renderu) — test obciążenia floty: ostatnie 240 klatek [ms]
const CPU = { ring: new Float32Array(240), n: 0 };
function frame(nowMs, simDt) {
  const tCpu = performance.now();
  window.__frameNowMs = nowMs;
  const dtWall = S.last < 0 ? 0 : Math.min(0.1, Math.max(0, (nowMs - S.last) / 1000));
  S.last = nowMs;
  const dt = simDt !== undefined ? simDt : (S.paused ? 0 : dtWall);
  let d = 0;
  if (dt > 0) d = stepSim(dt);
  else updatePose();
  const px = S.px, py = S.py, angle = S.angle;
  SimClock.advance(d);
  SimClock.beginRender(1, 1 / 60, !(d > 0));
  // planety skoku (updateWarpedPlanetTransform wzoru → dane planet gry) — przed modułem planet
  if (!S.showcase && !REAL) bodies.place(G, origin, S.k, cam.tilt);
  Core3D.syncCamera(cam);
  window.updatePlanets3D(d, cam);
  syncRings(d, nowMs);
  drawShip(px, py, angle);
  Core3D.render();
  S.frames++;
  CPU.ring[CPU.n++ % CPU.ring.length] = performance.now() - tCpu;
  if (!TEST && (S.frames % 6) === 0) updateStatus();
}

function loop(now) {
  frame(now);
  requestAnimationFrame(loop);
}

// ---------------------------------------------------------------------------
// Panel
// ---------------------------------------------------------------------------
const KIERUNKI = [
  { deg: 315, label: '↖ NW' }, { deg: 0, label: '↑ N' }, { deg: 45, label: '↗ NE' }, { deg: 90, label: '→ E' },
  { deg: 270, label: '← W' }, { deg: 225, label: '↙ SW' }, { deg: 180, label: '↓ S' }, { deg: 135, label: '↘ SE' }
];
function updateStatus() {
  if (units) {
    const n = units.units.length;
    $('status').textContent = `Przyloty i odloty · jednostek ${n} · kilwater ${units.kilwater ? 'wł.' : 'wył.'}`;
    return;
  }
  const deg = ((Math.round(G.heading / DEG) % 360) + 360) % 360;
  let txt = `${PHASE_NAMES[G.phase]} · kurs ${String(deg).padStart(3, '0')}° · tempo ${G.timeScale.toFixed(2)}×`;
  if (REAL && TRAVEL && TRAVEL.jump.on && G.phase >= PHASE.BURST) {
    const J = TRAVEL.jump;
    const name = J.targetId ? (REAL_BY_ID.get(J.targetId)?.real.name || J.targetId) : 'skok bez celu';
    txt += ` · ${J.targetId ? '→ ' : ''}${name} ${(Math.max(0, TRAVEL.remaining()) / 1e6).toFixed(2).replace('.', ',')} mln j.`;
  }
  $('status').textContent = txt;
}
function syncPanel() {
  $('b-s1').classList.toggle('on', !S2);
  $('b-s2').classList.toggle('on', S2);
  const kj = !!(units && units.kilwater);
  $('b-kj').classList.toggle('on', kj);
  $('b-kj').textContent = `Kilwater: ${kj ? 'wł.' : 'wył.'}`;
  $('b-auto').classList.toggle('on', G.autoCourse);
  const t = ((Math.round((REAL && !G.autoCourse ? MANUAL.h : G.targetHeading) / DEG) % 360) + 360) % 360;
  for (const b of document.querySelectorAll('#kierunki button')) {
    const bd = Number(b.dataset.deg);
    b.classList.toggle('on', !G.autoCourse && Math.abs(((t - bd + 540) % 360) - 180) < 8);
  }
  const tilt = G.cameraTiltDeg > 10;
  $('b-tilt').classList.toggle('on', tilt);
  $('b-top').classList.toggle('on', !tilt);
  $('b-tempo').textContent = `Tempo: ${G.timeScale === 1 ? '1,0' : '0,28'}×`;
  $('b-tempo').classList.toggle('on', G.timeScale !== 1);
  const gra = !!(link && link.on);
  $('b-gra').classList.toggle('on', gra);
  $('b-gra').textContent = `Wejście i wyjście z gry: ${gra ? 'wł.' : 'wył.'}`;
  for (const b of document.querySelectorAll('#szerokosci button')) b.classList.toggle('on', Math.abs(Number(b.dataset.w) - KW.width) < 1e-6);
  for (const i of document.querySelectorAll('#ladowanie input')) i.checked = !!KW.charge[i.dataset.id];
  $('b-zoom-0').textContent = `Środek · ${UCAM.zoom.toFixed(UCAM.zoom < 1 ? 2 : 1).replace('.', ',')}×`;
  $('b-zoom-0').classList.toggle('on', Math.abs(UCAM.zoom - 1) > 1e-3 || UCAM.panX !== 0 || UCAM.panY !== 0);
  $('b-podglad').classList.toggle('on', !!G.chargeHold);
  $('b-podglad').textContent = `Ładowanie w pętli (bez skoku): ${G.chargeHold ? 'wł.' : 'wył.'}`;
  for (const b of document.querySelectorAll('#konce button')) b.classList.toggle('on', b.dataset.k === ending(KW.konc));
  $('b-wir').classList.toggle('on', KW.wir3d !== false);
  $('b-wir').textContent = `Wir odlotu: ${KW.wir3d !== false ? 'stojący 3D' : 'płaski (gra)'}`;
  $('b-nar').classList.toggle('on', KW.grow);
  $('b-nar').textContent = `Narastanie od statku: ${KW.grow ? 'wł.' : 'wył.'}`;
}
const ACTIONS = {
  kurs(deg) { MANUAL.h = deg * DEG; setManualHeadingDeg(G, deg); syncPanel(); },
  auto() { if (G.autoCourse) MANUAL.h = G.targetHeading; toggleAutoCourse(G); syncPanel(); },
  skok() { if (!S2) jumpNow(G); },
  scena(id) { try { localStorage.setItem(SCENE_KEY, id); } catch { /* bez pamięci */ } const q = new URLSearchParams(location.search); q.delete('scena'); location.search = q.toString(); },
  przylot() { if (units) units.arrive(); },
  // test obciążenia (przyloty.js: FLEET): 60 vs 60, kadr oddalony na obie floty; odlot wszystkich stojących
  flota(nA = 60, nB = 60) { if (!units) return 0; const n = units.fleet(nA, nB); UCAM.zoom = FLEET.zoom; UCAM.panX = 0; UCAM.panY = 0; syncPanel(); return n; },
  odlotFloty() { return units ? units.departAll() : 0; },
  odlot() { if (units) units.depart(); },
  fala() { if (units) units.wave(); },
  kilwaterJednostek(on) { if (units) units.kilwater = on === undefined ? !units.kilwater : !!on; syncPanel(); },
  tilt(on) { if ((G.cameraTiltDeg > 10) !== on) toggleTilt(G); syncPanel(); },
  tempo() { toggleSlowmo(G); syncPanel(); },
  gra(on) { if (link) { link.setOn(on === undefined ? !link.on : !!on); S.gameFx = link.on; } syncPanel(); },
  szerokosc(w) { if (w > 0 && w <= 1) { KW.width = w; saveKilwaterOpts(KW, STORE); } syncPanel(); },
  narastanie(on) { KW.grow = on === undefined ? !KW.grow : !!on; saveKilwaterOpts(KW, STORE); syncPanel(); },
  ladowanie(id, on) { if (id in KW.charge) { KW.charge[id] = on === undefined ? !KW.charge[id] : !!on; saveKilwaterOpts(KW, STORE); } syncPanel(); },
  podglad(on) { G.chargeHold = on === undefined ? !G.chargeHold : !!on; syncPanel(); },
  wir(on) { KW.wir3d = on === undefined ? KW.wir3d === false : !!on; saveKilwaterOpts(KW, STORE); syncPanel(); },
  koniec(id) { KW.konc = ending(id); saveKilwaterOpts(KW, STORE); syncPanel(); },
  zoom(factor, mx, my) { zoomAt(factor, mx, my); },
  srodek() { UCAM.zoom = 1; UCAM.panX = 0; UCAM.panY = 0; syncPanel(); }
};

/**
 * Zoom kamery o `factor` (> 1 — bliżej). Scena 2 z kursorem (mx, my [px okna]): punkt płaszczyzny gry pod kursorem zostaje pod
 * kursorem (kamera pochylona: pion płaszczyzny × cos pochylenia na ekranie). Scena 1 — do środka kadru.
 */
function zoomAt(factor, mx, my) {
  const nz = Math.max(UCAM.min, Math.min(UCAM.max, UCAM.zoom * factor));
  if (Math.abs(nz - UCAM.zoom) < 1e-6) return;
  if (S2 && Number.isFinite(mx) && Number.isFinite(my) && cam.zoom > 0) {
    const z0 = cam.zoom;
    const z1 = (z0 / UCAM.zoom) * nz;
    const ct = Math.max(0.2, Math.cos(cam.tilt));
    UCAM.panX += (mx - W / 2) * (1 / z0 - 1 / z1);
    UCAM.panY += (my - H / 2) * (1 / z0 - 1 / z1) / ct;
  }
  UCAM.zoom = nz;
  clampPan();
  syncPanel();
}
/** Przesunięcie kadru (scena 2) o (dx, dy) px ekranu. */
function panBy(dx, dy) {
  if (!S2 || !(cam.zoom > 0)) return;
  const ct = Math.max(0.2, Math.cos(cam.tilt));
  UCAM.panX -= dx / cam.zoom;
  UCAM.panY -= dy / (cam.zoom * ct);
  clampPan();
}
/** Kadr nie odjeżdża dalej niż dwa kadry bazowe od statku. */
function clampPan() {
  const lx = 2 * Math.max(1, VIEW.hw), ly = 2 * Math.max(1, VIEW.hh);
  UCAM.panX = Math.max(-lx, Math.min(lx, UCAM.panX));
  UCAM.panY = Math.max(-ly, Math.min(ly, UCAM.panY));
}
function buildPanel() {
  for (const k of KIERUNKI) {
    const b = document.createElement('button');
    b.textContent = k.label;
    b.dataset.deg = String(k.deg);
    b.addEventListener('click', () => ACTIONS.kurs(k.deg));
    $('kierunki').appendChild(b);
  }
  for (const o of SZEROKOSCI) {
    const b = document.createElement('button');
    b.textContent = o.label;
    b.dataset.w = String(o.w);
    b.title = `Szerokość fali kilwatera: ${o.w === 1 ? 'jak we wzorze Gemini' : `${o.label} szerokości wzoru`}`;
    b.addEventListener('click', () => ACTIONS.szerokosc(o.w));
    $('szerokosci').appendChild(b);
  }
  $('b-nar').addEventListener('click', () => ACTIONS.narastanie());
  for (const k of KONCE) {
    const b = document.createElement('button');
    b.textContent = k.label;
    b.dataset.k = k.id;
    b.title = k.id === 'osiadanie' ? 'Klin zostaje w ośrodku i gaśnie od końca — nic nie leci do przodu'
      : k.id === 'lagodna' ? 'Fala doganiająca wolniej, najdalej ~1,5 długości kadłuba przed dziobem' : 'Fala doganiająca wzoru Gemini (dawniej)';
    b.addEventListener('click', () => ACTIONS.koniec(k.id));
    $('konce').appendChild(b);
  }
  let group = '';
  for (const e of LADOWANIE) {
    if (e.hidden) continue;
    if ((e.group || '') !== group) {
      // podgrupa „Kop” — chwila skoku (koniec ładowania): zamiast pierścienia Gemini refrakcja do wewnątrz
      group = e.group || '';
      const h = document.createElement('div');
      h.className = 'sub';
      h.textContent = group === 'kop' ? 'Kop — chwila skoku' : '';
      $('ladowanie').appendChild(h);
    }
    const lab = document.createElement('label');
    const inp = document.createElement('input');
    inp.type = 'checkbox';
    inp.dataset.id = e.id;
    inp.addEventListener('change', () => ACTIONS.ladowanie(e.id, inp.checked));
    lab.appendChild(inp);
    lab.appendChild(document.createTextNode(` ${e.label}`));
    $('ladowanie').appendChild(lab);
  }
  $('b-podglad').addEventListener('click', () => ACTIONS.podglad());
  $('b-wir').addEventListener('click', () => ACTIONS.wir());
  $('b-zoom-').addEventListener('click', () => ACTIONS.zoom(1 / 1.3));
  $('b-zoom+').addEventListener('click', () => ACTIONS.zoom(1.3));
  $('b-zoom-0').addEventListener('click', () => ACTIONS.srodek());
  glCanvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    ACTIONS.zoom(Math.exp(-Math.max(-300, Math.min(300, e.deltaY)) * 0.0015), e.clientX, e.clientY);
  }, { passive: false });
  if (S2) {
    // przeciąganie kadru (lewy przycisk myszy); podwójne kliknięcie — środek
    let drag = null;
    glCanvas.style.cursor = 'grab';
    glCanvas.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      drag = { x: e.clientX, y: e.clientY };
      glCanvas.setPointerCapture(e.pointerId);
      glCanvas.style.cursor = 'grabbing';
    });
    glCanvas.addEventListener('pointermove', (e) => {
      if (!drag) return;
      panBy(e.clientX - drag.x, e.clientY - drag.y);
      drag.x = e.clientX; drag.y = e.clientY;
    });
    const end = (e) => { if (!drag) return; drag = null; glCanvas.style.cursor = 'grab'; try { glCanvas.releasePointerCapture(e.pointerId); } catch { /* już zwolniony */ } syncPanel(); };
    glCanvas.addEventListener('pointerup', end);
    glCanvas.addEventListener('pointercancel', end);
    glCanvas.addEventListener('dblclick', () => ACTIONS.srodek());
  }
  $('b-auto').addEventListener('click', () => ACTIONS.auto());
  $('b-skok').addEventListener('click', () => ACTIONS.skok());
  $('b-tilt').addEventListener('click', () => ACTIONS.tilt(true));
  $('b-top').addEventListener('click', () => ACTIONS.tilt(false));
  $('b-tempo').addEventListener('click', () => ACTIONS.tempo());
  $('b-gra').addEventListener('click', () => ACTIONS.gra());
  $('b-s1').addEventListener('click', () => ACTIONS.scena('skok'));
  $('b-s2').addEventListener('click', () => ACTIONS.scena('przyloty'));
  $('b-przylot').addEventListener('click', () => ACTIONS.przylot());
  $('b-flota').addEventListener('click', () => ACTIONS.flota());
  $('b-odlot-floty').addEventListener('click', () => ACTIONS.odlotFloty());
  $('b-odlot').addEventListener('click', () => ACTIONS.odlot());
  $('b-fala').addEventListener('click', () => ACTIONS.fala());
  $('b-kj').addEventListener('click', () => ACTIONS.kilwaterJednostek());
  $('b-panel').addEventListener('click', () => document.body.classList.toggle('clean'));
  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    const k = e.key.toLowerCase();
    if (k === 'k') ACTIONS.tilt(!(G.cameraTiltDeg > 10));
    else if (e.code === 'Space') { ACTIONS.skok(); e.preventDefault(); }
    else if (e.key === '+' || e.key === '=' || e.code === 'NumpadAdd') ACTIONS.zoom(1.3);
    else if (e.key === '-' || e.code === 'NumpadSubtract') ACTIONS.zoom(1 / 1.3);
    else if (e.key === '0' || e.code === 'Numpad0') ACTIONS.srodek();
    else if (k === 'h') document.body.classList.toggle('clean');
  });
  window.addEventListener('resize', () => {
    W = innerWidth;
    H = innerHeight;
    glCanvas.width = W;
    glCanvas.height = H;
    Core3D.resize(W, H);
  });
  syncPanel();
}

// Pipeline'y tworzone SYNCHRONICZNIE w zwykłym rysunku (nic ich nie rozgrzało) — po rozgrzewce ma być 0.
function hookPipelines() {
  const pu = Core3D.renderer?.backend?.pipelineUtils;
  if (!pu || pu.__kilwaterGeminiHook) return;
  pu.__kilwaterGeminiHook = true;
  const orig = pu.createRenderPipeline;
  pu.createRenderPipeline = function (ro, promises) {
    if (!promises) {
      S.syncPipes++;
      if (S.syncNames.length < 16) S.syncNames.push(`${ro?.material?.name || ro?.material?.type} @ ${ro?.object?.name || ro?.object?.type}`);
    }
    return orig.call(this, ro, promises);
  };
}

/** Wstawia dane strug (harness: te same strugi co wzór — tablice atrybutów wzoru po 7 wartości). */
function setStreakData(mesh, data, src) {
  const n = Math.min(src.lateral.length, data.length / 8);
  for (let i = 0; i < n; i++) {
    const o = i * 8;
    data[o] = src.lateral[i]; data[o + 1] = src.alongSeed[i]; data[o + 2] = src.yHeight[i]; data[o + 3] = src.length[i];
    data[o + 4] = src.width[i]; data[o + 5] = src.speedMul[i]; data[o + 6] = src.hueMix[i];
  }
  mesh.geometry.attributes.aA.data.needsUpdate = true;
}

// ---------------------------------------------------------------------------
// Harness (CDP): to samo API co hak wzoru (.tmp/warp-kilwater-gemini/wzor.html)
// ---------------------------------------------------------------------------
const rafOnce = () => new Promise((ok) => requestAnimationFrame(() => ok()));
let clockMs = 0;
window.__demo = {
  ready: false, error: null,
  get paused() { return S.paused; },
  set paused(v) { S.paused = !!v; },
  state: G, PHASE, S,
  /** Krok symulacji jak hak wzoru: n = sec · fps kroków po 1 / fps (bez rysunku). */
  advance(sec, fps = 60) {
    // czas spoza zakresu (NaN, Infinity — np. pusta lista jednostek w harnessie) zawiesiłby stronę w pętli kroków
    if (!(sec >= 0 && sec < 3600)) throw new Error(`advance: czas ${sec} s poza zakresem 0–3600`);
    const n = Math.round(sec * fps);
    for (let i = 0; i < n; i++) stepSim(1 / fps);
    return this.info();
  },
  info() {
    return {
      phase: PHASE_KEYS[G.phase], phaseTime: +G.phaseTime.toFixed(3), warpSpeed: +G.warpSpeed.toFixed(3),
      wake: +G.wakeStrength.toFixed(3), heading: +(G.heading / DEG).toFixed(1), cruiseCoord: +G.cruiseCoord.toFixed(4),
      main: bodies.frame.main && { id: bodies.frame.main.id, u: +bodies.frame.main.u.toFixed(3), r: +bodies.frame.main.radius.toFixed(2), lat: +bodies.frame.main.lateral.toFixed(2) },
      second: bodies.frame.second && { id: bodies.frame.second.id, u: +bodies.frame.second.u.toFixed(3), r: +bodies.frame.second.radius.toFixed(2), lat: +bodies.frame.second.lateral.toFixed(2) },
      depart: bodies.frame.depart && { id: bodies.frame.depart.id, u: +bodies.frame.depart.u.toFixed(3), b: +bodies.frame.depart.b.toFixed(3), r: +bodies.frame.depart.radius.toFixed(2) },
      arrive: bodies.frame.arrive && { id: bodies.frame.arrive.id, u: +bodies.frame.arrive.u.toFixed(3), b: +bodies.frame.arrive.b.toFixed(3), r: +bodies.frame.arrive.radius.toFixed(2) },
      jump: G.jumpCount,
      travel: TRAVEL ? TRAVEL.info() : null
    };
  },
  /** Ciała skoku jak we wzorze (harness porównań: ciało główne i drugie — przesunięcia i promienie z haka wzoru). */
  setBodies(o) {
    if (o.main) { if (o.main.id) bodies.main.id = o.main.id; Object.assign(bodies.main, { maxRadius: o.main.maxRadius, lateralOffset: o.main.lateralOffset, alongOffset: o.main.alongOffset ?? 0 }); }
    if (o.second) { if (o.second.id) bodies.second.id = o.second.id; Object.assign(bodies.second, { maxRadius: o.second.maxRadius, lateralOffset: o.second.lateralOffset, alongOffset: o.second.alongOffset }); }
    return { main: { ...bodies.main }, second: { ...bodies.second } };
  },
  routes: ROUTES, seed: SEED_INFO,
  /** Tor obrazów planet krok po kroku (1/60 s, bez rysunku): środek względem środka kadru i promień tarczy [j. wzoru]. */
  traceBodies(sec) {
    const out = [];
    const n = Math.round(sec * 60);
    for (let i = 0; i < n; i++) {
      stepSim(1 / 60);
      bodies.place(G, origin, S.k, G.currentTiltRad);
      const row = { t: i, phase: G.phase, jump: G.jumpCount };
      for (const d of bodies.data) {
        if (d.x === -9e7) continue;
        const ring = RING_BODIES.has(d.name);
        const D = ring ? d.ringWorldRadius * Math.cos(G.currentTiltRad) : d.r * 4.5;
        row[d.name] = [+((d.x - origin.x) / S.k).toFixed(3), +((d.y - origin.y) / S.k).toFixed(3), +(D / S.k).toFixed(3)];
      }
      out.push(row);
    }
    return out;
  },
  /** Gotowość obrazu planet: kolejka wgrywania tekstur Core3D pusta, ringi zbudowane. */
  texReady() {
    return { queue: Core3D._textureUploadQueue?.length || 0, rings: haloRings ? haloRings.entries.map((e) => `${e.key}:${e.ring ? (e.shadowReady ? 'ok' : 'buduje') : '-'}`) : [] };
  },
  setTilt(deg) { G.cameraTiltDeg = deg; G.targetTiltRad = deg * DEG; G.currentTiltRad = G.targetTiltRad; syncPanel(); },
  setHeading(deg) { setManualHeadingDeg(G, deg); G.heading = G.targetHeading; syncPanel(); },
  enterPhase(key) { enterPhase(G, typeof key === 'number' ? key : PHASE[key]); },
  /** Kroki 1/60 s aż warunek (wyrażenie na G — stan wzoru, w — rekord skoku gry, r — rampa) albo limit [s]. */
  stepUntil(expr, maxSec = 30) {
    const fn = new Function('G', 'w', 'r', `return (${expr});`);
    let t = 0;
    const w = () => (link ? link.warp : {});
    while (t < maxSec && !fn(G, w(), w().exitRamp || null)) { stepSim(1 / 60); t += 1 / 60; }
    return { ok: fn(G, w(), w().exitRamp || null), t: +t.toFixed(3) };
  },
  units: () => (units ? units.info() : null),
  unitAct(name, arg) { if (!units) return null; if (name === 'fleet') { ACTIONS.flota(...(Array.isArray(arg) ? arg : [])); return units.info(); } if (name === 'departAll') { units.departAll(arg > 0 ? arg : undefined); return units.info(); } if (name === 'kilwater') units.kilwater = !!arg; else if (name === 'arrive') return !!units.arrive(arg != null ? UNIT_CLASSES[arg] : null); else if (name === 'depart') return !!units.depart(); else if (name === 'wave') return units.wave(); else if (name === 'stopAuto') units.next = 1e9; else if (name === 'face') { const u = units.units.find((q) => q.state === 'standing'); if (u) u.entity.angle = Number(arg) * Math.PI / 180; } syncPanel(); return units.info(); },
  setGame(on) { ACTIONS.gra(!!on); return !!(link && link.on); },
  /** Kamera użytkownika: { zoom (mnożnik), panX, panY [j. gry] } — jak kółko myszy i przeciąganie. */
  setCam(o) { if (o && o.zoom > 0) UCAM.zoom = Math.max(UCAM.min, Math.min(UCAM.max, o.zoom)); if (o && Number.isFinite(o.panX)) UCAM.panX = o.panX; if (o && Number.isFinite(o.panY)) UCAM.panY = o.panY; clampPan(); syncPanel(); return { ...UCAM }; },
  /** Kształt kilwatera (ksztalt.js) bez zapisu w pamięci przeglądarki: { width, grow }. */
  setKilwater(o) {
    if (o && o.width > 0) KW.width = o.width;
    if (o && o.grow !== undefined) KW.grow = !!o.grow;
    if (o && o.chargeSize !== undefined) KW.chargeSize = o.chargeSize > 0 ? o.chargeSize : null;   // A/B rozmiaru ładowania
    if (o && o.charge) Object.assign(KW.charge, o.charge);                                          // efekty ładowania
    if (o && o.hold !== undefined) G.chargeHold = !!o.hold;
    if (o && o.wir3d !== undefined) KW.wir3d = !!o.wir3d;                                           // wir 3D / płaski
    if (o && o.konc !== undefined) KW.konc = ending(o.konc);                                         // zakończenie kilwatera
    syncPanel();
    return { ...KW, D: GW.D };
  },
  kilwater: () => ({ ...KW, D: +GW.D.toFixed(3), end: +growEndOf(GW.D).toFixed(3), soft: +growSoftOf(GW.D).toFixed(3) }),
  gameInfo() {
    if (!link) return null;
    const w = link.warp, r = w.exitRamp;
    return { on: link.on, warp: w.state, charge: +w.charge.toFixed(3), ramp: r ? +r.age.toFixed(3) : null, tBrake: r ? +r.tBrake.toFixed(3) : null,
      tHalt: r ? +r.tHalt.toFixed(3) : null, slide: link.slide.active, v: Math.round(link.speed()), squeeze: { ...link.squeeze },
      shakes: link.shakeLog.slice(-6), flashSkip: link.kickFlashSuppressed, fx: window.WarpNurt ? { mode: window.WarpNurt.player.mode, glows: window.WarpNurt.stats.glows } : null,
      wir: { on: link.wir3d, n: link.vortex.count, vis: link.vortex.mesh.visible, inScene: !!link.vortex.mesh.parent, gather: { ...link.gather } } };
  },
  setStreaks(lower, upper) { setStreakData(lowerStreaks, lowerData, lower); setStreakData(upperStreaks, upperData, upper); return true; },
  /** Pętla rAF bez ruchu symulacji (pomiar GPU na żywo przy stałym stanie; tryb ?test=1 pętli nie uruchamia). */
  live() { if (S.liveOn) return true; S.liveOn = true; S.paused = true; S.last = -1; requestAnimationFrame(loop); return true; },
  /** Okno pomiaru CPU klatki od nowa (stats().cpu — mediana, p90, max ostatnich klatek). */
  cpuReset() { CPU.n = 0; return true; },
  /** LOD tafli jednostek (partia): 'auto' | 'full' | 'cheap' (A/B); zwraca liczniki ostatniej klatki. */
  setLod(mode) { if (units && mode) units.lodMode = mode; return units ? { mode: units.lodMode, ...units.lodStats } : null; },
  /** Pomiar (A/B): tafle jednostek wł. / wył.; duszki i drobiny WarpNurt wł. / wył. */
  setFx(o) { if (units && o && o.planes !== undefined) units.planesOff = !o.planes; if (o && o.warp !== undefined && window.WarpNurt) { window.WarpNurt.glow.mesh.visible = !!o.warp; window.WarpNurt.sparks.mesh.visible = !!o.warp; } if (o && o.vortex !== undefined && link) link.vortex.mesh.visible = !!o.vortex && link.vortex.count > 0; return true; },
  /** Czas kroku sceny [ms] (bez rysunku): n kroków po 1/60 s. */
  simMs(n = 60) { const t0 = performance.now(); for (let i = 0; i < n; i++) stepSim(1 / 60); return +((performance.now() - t0) / n).toFixed(3); },
  /** Jedna rysowana klatka bez ruchu symulacji (po klatce rAF). */
  async render() {
    await rafOnce();
    clockMs += 1000 / 60;
    frame(clockMs, 0);
    await rafOnce();
    return true;
  },
  stats() {
    return {
      cpu: (() => { const n = Math.min(CPU.n, CPU.ring.length); const a = Array.from(CPU.ring.subarray(0, n)).sort((p, q) => p - q);
        return n ? { n, med: +a[n >> 1].toFixed(2), p90: +a[Math.floor(n * 0.9)].toFixed(2), max: +a[n - 1].toFixed(2) } : null; })(),
      units: units ? units.units.length : 0, lod: units ? { mode: units.lodMode, batch: units.batchOn, ...units.lodStats } : null,
      syncPipes: S.syncPipes, syncNames: S.syncNames.slice(), frames: S.frames, k: S.k, x0: S.x0, zoom: cam.zoom,
      gpuMs: +(Number(Core3D.gpuFrameMs) || 0).toFixed(2), atlas: atlasBatches.map((m) => m.name)
    };
  }
};

(async () => {
  try {
    if (!(await Core3D.ready)) {
      $('nogpu').style.display = 'flex';
      $('nogpu-detail').textContent = Core3D.gpuError || 'brak adaptera WebGPU';
      $('loading').style.display = 'none';
      window.__demo.error = 'webgpu';
      return;
    }
    // niebo i planety gry (stałe światła sceny przed pierwszą kompilacją — initPlanets3D); dane planet = obrazy skoku
    window.initPlanets3D(REAL ? PLANET_DATA : bodies.data, SUN);
    // Smugi cienia ciał (maska słońca) wyłączone: obraz planety stoi przy statku, a jej smuga cienia (Słońce na południe
    // kadru) szłaby przez kadr na kadłub i kilwater — w grze planeta nigdy nie stoi przy statku w skoku. Materiały dostają
    // pełne słońce (uSunShadowOn = 0), bez przebudowy (demo warp-kilwater-obraz).
    Core3D.perfToggles.shadowShafts = false;
    Core3D._applyPassToggles?.();
    window.updatePlanets3D(8, cam);
    // Ringi „Halo” (Ziemia, Mars, Jowisz): świat ringów z prawdziwych planet (kolidery, miejsca), obraz z kotwic soczewki
    haloWorld = new HaloRingWorld({ planets: SYSTEM.planets.filter((p) => RING_BODIES.has(p.id)) });
    haloRings = new HaloRingGame({ world: haloWorld, quality: 'high' });
    // postój przy planecie z ringiem: nad środkiem płyty ringu (jak przy porcie K-7)
    for (const e of haloWorld.entries) {
      const R = e.collider?.layout?.radii;
      if (R) bodies.ringMid[e.key] = R.floorMid > 0 ? R.floorMid : (R.min + R.max) * 0.5;
      if (R) bodies.ringOuter[e.key] = R.max;
    }
    // Atlas: wymiary z pliku modelu gry (ten sam plik co partia modeli), skala k wzoru
    const res = await fetch(shipGlbUrl('atlas'));
    if (!res.ok) throw new Error(`atlas.glb: HTTP ${res.status}`);
    const glb = await parseShipGlb(await res.arrayBuffer());
    S.bowX = glb.bounds.max[0];
    S.sternX = glb.bounds.min[0];
    S.k = (S.bowX - S.sternX) / GEMINI_SHIP_LEN;
    S.x0 = S.bowX - GEMINI_BOW * S.k;
    S.cx = (S.bowX + S.sternX) * 0.5;
    S.hullW = glb.bounds.max[1] - glb.bounds.min[1];
    shipMirror.w = S.bowX - S.sternX;     // długość i szerokość kadłuba dla efektów skoku gry (entityWarpHullLength)
    shipMirror.h = S.hullW;
    // Etap 3: efekty wejścia i wyjścia z warpa gry (WarpNurt gry bez starego warpa) — po planetach i ringach
    // Lot przez prawdziwy świat: napęd warp Atlasa z tabeli gry (Mk II), ślizg po wyjściu jak gracz (lot bojowy Atlasa)
    if (REAL) {
      const spec = SHIP_FLIGHT_SPECS.atlas;
      TRAVEL = new RealTravel({
        planets: SYSTEM.planets, sun: SUN, au: SYSTEM.auInWorldUnits, ringMid: bodies.ringMid, ringOuter: bodies.ringOuter,
        k: S.k, hullLength: S.bowX - S.sternX, driveSpeed: warpDriveSpeed(playerHullDrives('atlas').warp),
        vMax: spec.maxSpeed, decel: spec.decel * WARP_EXIT_MOMENTUM.slideDecelMul, vEnd: WARP_EXIT_MOMENTUM.k * spec.maxSpeed
      });
      G.realTravel = !S2;
    }
    link = new GameWarpLink(G, { length: S.bowX - S.sternX, width: S.hullW }).init({ pools: S2 ? BIG_POOLS : null });
    // wir odlotu stojący w 3D (wir3d.js): siatka w passie gry, rozgrzewka z rejestru
    Core3D.scene.add(link.vortex.mesh);
    link.wir3d = KW.wir3d !== false;
    Core3D.warmup.add({ name: 'kilwater Gemini: wir 3D', objects: () => link.vortex.warmupMeshes(), phase: 'loading' });
    if (REAL && !S2) link.speedNow = () => TRAVEL.v;   // rekord skoku gry i rampa wyjścia od prędkości lotu
    link.setOn(!S2 && params.get('gra') !== '0');
    S.gameFx = link.on;
    if (S2) {
      // Scena 2: jednostki obok (rejestr ruchu warpa gry, WarpNurt, partia modeli, kilwater jednostek)
      units = new UnitTraffic({ scene: Core3D.scene, bgCopy, arm: bgCopyArm, kPlayer: S.k, rnd: mulberry32((SEED_INFO.seed ^ 0x5eed51) >>> 0), opts: KW,
        batch: params.get('partia') !== '0' });
      await units.load();
      units.kilwater = params.get('kilwaterJednostek') !== '0';
      link.flashFilter = (frame, camX, camY) => units.filterFlashes(frame, camX, camY);
      link.allowWaves = () => !units.kilwater;
      Core3D.warmup.add({ name: 'kilwater Gemini: tafle jednostek', objects: () => units.warmupMeshes(), phase: 'loading' });
    }
    await prepareShipModels3D({ timeoutMs: 20000 });
    Core3D.warmup.add({ name: 'kilwater Gemini: partia modeli', objects: () => warmupProxyModels3D(), phase: 'loading' });
    Core3D.warmup.add({ name: 'kilwater Gemini: tafla i strugi', objects: () => fxMeshes, phase: 'loading' });
    Core3D.skyCacheEnabled = false;        // niebo wprost (pamięć nieba kompilowała się w klatce — demo warp-kilwater-obraz)
    buildPanel();
    // Pokaz pod kurtyną: wszystkie ciała i ringi w kadrze, aż bryły ringów będą gotowe (budowa w tle, rozgrzewka brył
    // przez rejestr gry) — pierwszy przelot nie buduje niczego w klatce.
    S.showcase = true;
    if (REAL) showcaseReal(true);
    else bodies.placeShowcase(origin, S.k, cam.tilt);
    const t0 = performance.now();
    for (;;) {
      await new Promise((ok) => requestAnimationFrame(ok));
      frame(performance.now(), 0);
      const done = haloRings.entries.length > 0 && haloRings.entries.every((e) => e.ring && e.shadowReady);
      if (done || performance.now() - t0 > 30000) break;
    }
    for (let i = 0; i < 3; i++) { await new Promise((ok) => requestAnimationFrame(ok)); frame(performance.now(), 0); }
    // Poziomy szczegółów modeli (partie LOD 0–2 Atlasa i jednostek; setShipGlbLodMode — przełącznik gry do A/B): każdy
    // poziom narysowany pod kurtyną — przy pierwszym zoomie kamery partia nowego poziomu nie powstaje w biegu (statek
    // znikał na 1–2 klatki, zanim jej rysunek ruszył)
    for (const lod of [0, 1, 2]) {
      setShipGlbLodMode(lod);
      for (let i = 0; i < 4; i++) { await new Promise((ok) => requestAnimationFrame(ok)); frame(performance.now(), 0); }
    }
    setShipGlbLodMode(null);
    for (let i = 0; i < 2; i++) { await new Promise((ok) => requestAnimationFrame(ok)); frame(performance.now(), 0); }
    S.showcase = false;
    if (REAL) showcaseReal(false);
    if (units) for (const pl of units.planes) pl.visible = false;
    if (S2) {
      // Scena 2: Atlas stoi przy Ziemi w skali gry (postój jak w scenie 1), bez skoków; kurs północ
      G.autoCourse = false;
      G.heading = G.targetHeading = 0;
      if (REAL) {
        // prawdziwa Ziemia: postój za zewnętrzną krawędzią ringu, kurs północ, planeta po prawej burcie
        TRAVEL.placeAt('earth', null, true);
        origin.x = TRAVEL.x;
        origin.y = TRAVEL.y;
      } else {
        bodies.main.id = null; bodies.second.id = null; bodies.depart.id = null;
        bodies.arrive.id = 'earth'; bodies.arrive.side = 1;
        bodies.parkOutside = true;
      }
      enterPhase(G, PHASE.DRIFT);
      G.phaseDuration = 1e9;
    } else {
      if (REAL) {
        // prawdziwy świat: statek stoi przy pierwszej planecie łańcucha (postój jak w etapie 3), kurs na następną
        TRIP_AT.i = 0;
        TRAVEL.placeAt(STOPS[0], STOPS[1]);
        origin.x = TRAVEL.x;
        origin.y = TRAVEL.y;
        G.heading = G.targetHeading = TRAVEL.headingTo(STOPS[1], stopAfter(STOPS[1]));
      } else {
        // pierwszy skok: kurs i ciała z trasy 1 (wzór: na starcie od razu ładowanie skoku)
        const r1 = ROUTES[0];
        if (r1) G.heading = G.targetHeading = r1.headingDeg * DEG;
      }
      enterPhase(G, PHASE.CHARGE);
    }
    frame(performance.now(), 0);
    await Core3D.warmup.flush?.({ timeoutMs: 15000 });
    hookPipelines();
    S.ready = true;
    $('loading').style.display = 'none';
    window.__demo.ready = true;
    if (!TEST) requestAnimationFrame(loop);
    else clockMs = performance.now();
  } catch (err) {
    reportError(err.stack || String(err));
    window.__demo.error = String(err?.stack || err);
  }
})();
