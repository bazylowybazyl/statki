// src/3d/warp/kilwater/kilwaterGracza.js — KILWATER SKOKU GRACZA w grze (wdrożenie dema `dema/warp-kilwater-gemini`,
// 2026-12-08; opis, decyzje użytkownika i miejsca w grze: docs/WARP-KILWATER-wdrozenie.md, reguła `warp-efekty`).
//
// Obraz bez zmian względem dema (scena 1 „Skok gracza” z „Wejściem i wyjściem z gry: wł.”): tafla przestrzeni i strugi
// wzoru Gemini (kilwaterTSL.js), automat faz (src/render/kilwaterAutomat.js), kształt — szerokość 0,5, narastanie, zakończenie „Osiadanie”
// (ksztalt.js), efekty ładowania 1 + 2 + 4 i kop „refrakcja do wewnątrz” (KILWATER_LADOWANIE_GRY), wir odlotu stojący 3D
// (wir3d.js) i drobiny gracza recepturami NPC (wir zbierania w punkcie skoku, nić zwiastuna, ślad wlotu, snop hamowania).
// Sprzęg z warpem gry jak `GameWarpLink` dema (wejscieGry.js), ale stan skoku czyta z gry, nie ustawia go:
//   • FAZY z WarpPlayerFx (player.js — ten sam zegar efektu WarpNurt.time co błysk i blask hamowania, smugi „jak w Gwiezdnych
//     Wojnach” i żar kadłuba): ładowanie (`charging`, postęp `charge` × chargeTime gry) → CHARGE, kop (`warp`, kickT) → BURST
//     (czas od kopu) → CRUISE, wyjście (`exit`, exitT — wiek rampy gry) → EXIT do `tBrake` rampy, potem BRAKE (czas od
//     hamowania), przerwane ładowanie → DRIFT; prędkość strug w wyjściu i hamowaniu z rampy (sampleWarpExitRamp) i ślizgu gry
//     (warp.exitSlide) ÷ prędkość skoku przy wyjściu;
//   • POZA z gry: środek kadłuba = poza renderu gracza (RenderWorld.playerPose — WarpNurt: entityPose), kurs = kurs skoku
//     (w ładowaniu dziób), skala k = długość kadłuba / 5,035 (jak Atlas w demie). Tafla TRZYMA SIĘ STATKU: początek układu
//     wzoru = środek okrętu wzoru − kurs · camLagAlong · k (w demie środek kadru) — statek leży w układzie wzoru tam, gdzie
//     w demie, niezależnie od kadru kamery gry (rig przesuwa statek w kadrze); osiadanie: przesunięcie klina = droga statku
//     wzdłuż kursu od hamowania (demo: droga początku kadru + zmiana camLagAlong — to samo);
//   • CZAS: dt WarpNurt (czas gry od strony — w workerze przyrost zegara efektu strony `warpFxDt`; pauza stoi), automat
//     i zegary tafli z niego — obraz w trybie `off` i w workerze z tych samych liczb migawki.
// Rysunek: tafla i dolne strugi w passie Core3D `kilwater` (przed passem gry — tafla łamie kopię tła; core3d.js:
// _runKilwaterPass), górne strugi i wir 3D na warstwie 0. Uniformy i siatki ustawia krok Core3D.fx „kilwater gracza”
// (zgłasza pass — setKilwaterLayerActive). Tylko kamera z góry jednego gracza (`lensAllowed` WarpNurt) — podzielony ekran
// i kamery 3D bez tafli, strug i wiru (efekt wyłączony; fale i błysk kopu gry też zdjęte — WarpPlayerFx.kilwater).
// Hipercruise bez zmian (efekt hipercruise'u — reguła `hipercruise`).

import { Core3D, KILWATER_UNDER_LAYER, KILWATER_PLANE_LAYER } from '../../core3d.js';
import { RenderWorld } from '../../../render/renderWorld.js';
import { warpKilwaterFromSearch } from '../../../render/warpKilwaterMode.js';
import { warpLensChargeBeta, WARP_LENS_PHASE } from '../../../render/warpLensPhase.js';
import { U, SU, createWakePlane, createStreakLayer, streakAttributes, mulberry32 } from './kilwaterTSL.js';
import { PHASE, createGeminiState, enterPhase, updateSimulation } from '../../../render/kilwaterAutomat.js';
import {
  KSZTALT, kilwaterOptsFromSearch, growEndOf, growSoftOf, overFrontOf, overSoftOf, overSpreadOf, surgeNarrowOf,
  chargeFxWeights, kickFxWeights, ending, settleState, LAGODNA, gentleFade
} from './ksztalt.js';
import { Vortex3D, isGameVortexRecord } from './wir3d.js';
import { KilwaterJednostek } from './kilwaterJednostek.js';
import { KILWATER_STAN } from './stan.js';
import { createWarpDeparture, warpSizeScale, sampleWarpExitRamp } from '../../../game/warpDrive.js';
import { sparksDepartGather, sparksArrivalHerald, sparksArrivalTrail, sparksArrivalBrake, warpSparkStyle } from '../sparkRecipes.js';
import { warpPalette } from '../palette.js';
import { WARP_SW } from '../warpSW.js';
import { rolledHalfExtents } from '../../../render/viewRoll.js';

/** Strojenie sprzęgu (jak LINK w wejscieGry.js dema — nie ze wzoru i nie z gry). */
export const KILWATER_LINK = Object.freeze({
  heraldRise: 0.45,               // nić zwiastuna przylotu gracza: pełna siła po … s od wyjścia
  heraldGain: 1.4,                // … i jasność drobin nici × (Atlas dłuższy od Bellatora, kadr dalszy)
  squeeze: 10,                    // ścieśnienie kilwateru „w smugę” (×10 w poprzek kursu: ramiona przy osi)
  openTime: WARP_SW.kickTime,     // kilwater rozchyla się z osi w czasie gaśnięcia smugi kopu gry (0,35 s)
  overOpen: 0.4                   // fala doganiająca odrywa się od osi i rozchyla w 0,4 s od hamowania
});
/** Okręt wzoru: szpica dziobu przed środkiem i długość [j. wzoru] (scena.js dema: GEMINI_BOW, GEMINI_SHIP_LEN). */
const GEMINI_BOW = 2.98;
const GEMINI_SHIP_LEN = 2.98 + 2.055;
/** Środek kadłuba przed środkiem okrętu wzoru [j. wzoru] (demo: S.cx − S.x0 = (BOW − LEN / 2) · k). */
const HULL_AHEAD = GEMINI_BOW - GEMINI_SHIP_LEN * 0.5;
/** Ułamek pół kadru na długość widocznego śladu przy osiadaniu (scena.js dema: SETTLE.L0 — 1,3 pół kadru). */
const SETTLE_VIEW = 1.3;
/** Wir iskier odlotu gracza (scena.js dema: GATHER). */
const GATHER_TUNE = Object.freeze({ passFade: 0.2, maxHold: 1.2 });
/** LOD gradientu tafli (kilwaterTSL.js: U.uLod): pełny (demo), auto (trzy próbki na treści), tani (z pochodnych ekranu). */
export const KILWATER_LOD = Object.freeze({ full: 1, auto: 2, cheap: 3 });
/** Górny limit slotów tafli jednostek z pełnym gradientem (preset grafiki — GFX_EFFECTS.warpKilwaterFull). */
export const UNIT_FULL_MAX = 32;

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth01 = (x) => { const t = clamp01(x); return t * t * (3 - 2 * t); };

/**
 * Droga rampy wyjścia gry od wieku `age` do końca hamowania [j.] — analitycznie z profilu sampleWarpExitRamp (wejscieGry.js
 * dema: rampRemaining). R — kopia pól rampy.
 */
export function rampRemaining(R, age) {
  const a = Math.max(0, age);
  let rem = 0;
  if (a < R.tSlowEnd) {
    const u = a / Math.max(1e-6, R.slow);
    const done = R.v0 * a + (R.vArr - R.v0) * R.slow * (u * u * u - 0.5 * u * u * u * u);
    rem += R.slow * (R.v0 + R.vArr) * 0.5 - done;
  }
  if (a < R.tBrake) rem += R.vArr * (R.tBrake - Math.max(a, R.tSlowEnd));
  if (a < R.tHalt) {
    const b0 = Math.max(a, R.tBrake);
    const vb = R.vArr + (R.vEnd - R.vArr) * ((b0 - R.tBrake) / Math.max(1e-6, R.brake));
    rem += (R.tHalt - b0) * (vb + R.vEnd) * 0.5;
  }
  return Math.max(0, rem);
}

/**
 * Udział prawdziwego widoku pola pasa w skoku gracza ze stanu WarpPlayerFx (stan.js: fieldVis): ładowanie — krzywa dawnego
 * „wstawania świata” (warpLensChargeBeta / chargeBeta), od kopu do zatrzymania 0, potem 1 (powrót — stepWarpFieldFade pasa).
 */
export function kilwaterFieldVisibility(mode, charge, exitAge, tHalt) {
  if (mode === 'charging') return clamp01(1 - warpLensChargeBeta(charge) / Math.max(1e-3, WARP_LENS_PHASE.chargeBeta));
  if (mode === 'warp') return 0;
  if (mode === 'exit') return exitAge < tHalt ? 0 : 1;
  return 1;
}

export class KilwaterGracza {
  constructor() {
    this.G = createGeminiState();
    this.G.realTravel = true;     // lot trwa do wyjścia gry (CRUISE bez limitu wzoru 6,6 s)
    this.G.cruiseEnd = null;      // wyjście prowadzi gra (EXIT z WarpPlayerFx)
    this.G.autoCourse = false;
    this.opts = kilwaterOptsFromSearch('');
    this._optsSearch = null;
    this.on = true;               // nowy warp (`?warp=stary` — false)
    this.lod = KILWATER_LOD.auto;
    this.visible = false;         // tafla, strugi i wir w tej klatce (krok Core3D.fx)
    this.clock = 0;               // zegar efektu WarpNurt.time
    this.k = 1;
    this.L = 1700;
    this.W = 600;
    this.shipX = 0; this.shipY = 0; this.angle = 0;
    this.origin = { x: 0, y: 0 };
    this.zoom = 1;
    this.halfW = 1;
    // sprzęg automatu (gemini.js: state.game)
    this._ramp = { tBrake: 1.15 };
    this._vRef = 1;
    this._speed = 0;
    this._sampleOut = { speed: 0, phase: 'done', tb: 0 };
    this._arrRamp = null;
    const self = this;
    this.link = {
      chargeTime: 0.8,
      onExit() { return self._ramp.tBrake; },
      speedFrac() { return Math.max(0.02, self._speed / Math.max(1, self._vRef)); }
    };
    this.G.game = this.link;
    this.squeeze = { main: 1, over: 1, keep: 1 };
    this.GW = { D: KSZTALT.far, prev: -1, phase: 0 };
    this.settle = { phase: -1, x0: 0, y0: 0, shift: 0, L0: 0 };
    this._settle = {};
    this.gather = { on: false, x: 0, y: 0, angle: 0, t: 0, k: 0, build: 0, fade: 0, kick: -1, passed: false };
    this._gatherD = null;
    this.arr = null;
    this._arrPal = warpPalette('terran');
    this._arrStyle = warpSparkStyle(null);
    this._exitSeen = false;
    this.meshes = null;
    // kilwater jednostek (etap B — przyloty i odloty NPC, floty; kilwaterJednostek.js)
    this.units = new KilwaterJednostek();
    this.unitsOn = false;         // tafle jednostek w tej klatce (nowy warp, kamera z góry jednego gracza)
    this._unitHalf = { hw: 0, hh: 0 };
    this.stats = { frames: 0, visible: 0, phase: 'DRIFT', vortex: 0, units: 0, unitSlots: 0, unitVortex: 0 };
  }

  /** Siatki, rozgrzewka i krok Core3D.fx (raz — WarpNurt.init po Core3D.init). */
  attach(scene) {
    if (this.meshes || !scene || !Core3D.kilwaterBackdrop) return this;
    const plane = createWakePlane(Core3D.kilwaterBackdrop.texture);
    plane.layers.set(KILWATER_PLANE_LAYER);
    // strugi wzoru: te same atrybuty (generator i ziarno dema: mulberry32(1234567), dolne 115, górne 52)
    const rnd = mulberry32(1234567);
    const lowerData = streakAttributes(115, -9.5, -1.2, rnd);
    const upperData = streakAttributes(52, 1.5, 6.8, rnd);
    const lower = createStreakLayer(lowerData, 115, 0.58, true);
    const upper = createStreakLayer(upperData, 52, 0.48, false);
    lower.layers.set(KILWATER_UNDER_LAYER);
    upper.layers.set(0);
    const vortex = new Vortex3D();
    for (const m of [plane, lower, upper]) { m.visible = false; scene.add(m); }
    scene.add(vortex.mesh);
    this.meshes = { plane, lower, upper, list: [lower, plane, upper] };
    this.vortex = vortex;
    const units = this.units.attach(scene, Core3D.kilwaterBackdrop.texture);
    const W = Core3D.warmup;
    W?.add({ name: 'kilwater: partia tafli jednostek', objects: () => units.warmupMeshes(), layer: KILWATER_PLANE_LAYER, phase: 'loading' });
    W?.add({ name: 'kilwater: tafla', objects: () => [plane], layer: KILWATER_PLANE_LAYER, phase: 'loading' });
    W?.add({ name: 'kilwater: strugi dolne', objects: () => [lower], layer: KILWATER_UNDER_LAYER, phase: 'loading' });
    W?.add({ name: 'kilwater: strugi górne', objects: () => [upper], layer: 0, phase: 'loading' });
    W?.add({ name: 'kilwater: wir 3D', objects: () => vortex.warmupMeshes(), layer: 0, phase: 'loading' });
    Core3D.addFxStep({ name: 'kilwater gracza', update: () => this._fxUpdate() });
    return this;
  }

  /**
   * LOD gradientu tafli z presetu grafiki (graphicsQuality.js: GFX_EFFECTS.warpKilwaterLod) i limit slotów tafli jednostek
   * z pełnym gradientem (GFX_EFFECTS.warpKilwaterFull; LOD „tani” — 0: wszystkie z pochodnych ekranu).
   */
  setLod(lod, fullMax) {
    const v = Number(lod);
    this.lod = v === KILWATER_LOD.full || v === KILWATER_LOD.cheap ? v : KILWATER_LOD.auto;
    const f = Number(fullMax);
    if (Number.isFinite(f)) this.units.fullMax = Math.max(0, Math.min(UNIT_FULL_MAX, Math.round(f)));
    if (this.lod === KILWATER_LOD.cheap) this.units.fullMax = 0;
    return this.lod;
  }

  /**
   * Klatka jednostek (WarpNurt.update, po _updateArrivals — pozy i widoczność jednostek tej klatki): automat w czasie osi
   * rejestru t, sloty partii z cullingiem i LOD wokół kamery (camX, camY), zoom [px bufora / j.], view — WarpNurt._viewParams,
   * o — klatka „Nurtu”.
   * Rysuje tylko nowy warp w kamerze z góry jednego gracza (`lensAllowed`) — inaczej jednostki gasną (automat idzie dalej).
   */
  unitsFrame(N, o, t, camX, camY, zoom, view) {
    const U8 = this.units;
    const on = this.on && !!o && o.lensAllowed !== false;
    this.unitsOn = on;
    U8.step(t, this.opts, on);
    this.stats.units = U8.units.size;
    if (!on || U8.units.size === 0) {
      U8.commit(camX, camY, 0, 0, 0, 1);
      this.stats.unitSlots = 0;
      return;
    }
    const z = Math.max(1e-6, zoom);
    const bufW = Math.max(1, Number(view?.bufW) || 1), bufH = Math.max(1, Number(view?.bufH) || 1);
    const h = rolledHalfExtents(bufW * 0.5 / z, bufH * 0.5 / z, N._roll || 0, this._unitHalf, N._tilt || 0);
    this.stats.unitSlots = U8.commit(camX, camY, z, h.hw, h.hh, bufW);
  }

  /** Nowy warp włączony (adres strony — `?warp=stary` wyłącza); woła WarpNurt na początku klatki. */
  syncMode() {
    this._syncOpts();
    KILWATER_STAN.on = this.on;
    return this.on;
  }

  _syncOpts() {
    const search = typeof RenderWorld.pageSearch === 'string' ? RenderWorld.pageSearch : '';
    if (search === this._optsSearch) return;
    this._optsSearch = search;
    this.on = warpKilwaterFromSearch(search);
    this.opts = kilwaterOptsFromSearch(search);
  }

  /**
   * Klatka (WarpNurt.update, po WarpPlayerFx.advance / fill): stan automatu ze skoku gry, poza i zegary.
   * N — WarpNurt, o — klatka „Nurtu”, t / dt — zegar efektu, zoom — px bufora na j. świata, live — skok gracza (nie
   * hipercruise, gracz żywy).
   */
  frame(N, o, t, dt, zoom, live) {
    this.syncMode();
    this.clock = t;
    const p = N.player;
    p.kilwater = this.on;
    const g = N._playerGame;
    if (!this.on || !live) {
      KILWATER_STAN.fieldVis = 1;
      this._idle();
      return;
    }
    KILWATER_STAN.fieldVis = kilwaterFieldVisibility(p.mode, p.charge, t - p.exitT, p.ramp.tHalt);
    const G = this.G;
    const d = Math.max(0, Math.min(0.05, Number(dt) || 0));
    this.L = Math.max(40, Number(g.length) || 1700);
    this.W = Math.max(16, Number(g.width) || this.L * 0.45);
    this.k = this.L / GEMINI_SHIP_LEN;
    this.zoom = Math.max(1e-6, zoom);
    this.halfW = Math.max(1, Number(N._view?.bufW) || 1) * 0.5;
    this.link.chargeTime = Math.max(0.05, Number(g.chargeTime) || 0.8);
    // kurs skoku (gra: w ładowaniu dziób dociąga się do kursu, w locie stoi) → kurs wzoru (0 = północ ekranu)
    const ang = Number(g.angle) || 0;
    G.heading = G.targetHeading = Math.atan2(Math.cos(ang), -Math.sin(ang));
    this._phaseFromGame(G, p, g, t, d, o.warp);
    // zakończenie „Łagodna fala” (ksztalt.js: LAGODNA) — fala doganiająca wolniej i krócej (automat wzoru); reszta — wzór
    const konc = ending(this.opts.konc);
    G.overtakeSpeedK = konc === 'lagodna' ? LAGODNA.speedK : 1;
    G.overtakeCap = konc === 'lagodna' ? LAGODNA.cap : Infinity;
    const dd = updateSimulation(G, d);
    this._stepGrow(G);
    // poza: środek kadłuba (poza renderu), środek okrętu wzoru i początek układu wzoru (statek w nim jak w demie)
    this.shipX = g.x; this.shipY = g.y; this.angle = ang;
    const fx = G.forward.x, fy = G.forward.y;
    const cx = g.x - fx * HULL_AHEAD * this.k;
    const cy = g.y - fy * HULL_AHEAD * this.k;
    this.origin.x = cx - fx * G.camLagAlong * this.k;
    this.origin.y = cy - fy * G.camLagAlong * this.k;
    this._stepSettle(G);
    this._stepSqueeze(G);
    this._stepGather(G, dd);
    this.visible = o.lensAllowed !== false && (G.phase !== PHASE.DRIFT || G.chargeTension > 1e-3 || G.wakeStrength > 1e-3
      || G.overtakeStrength > 1e-3 || G.flashIntensity > 1e-3);
    this.stats.frames++;
    this.stats.phase = PHASE_NAME[G.phase];
  }

  _idle() {
    this.visible = false;
    this.gather.on = false;
    this.arr = null;
    const G = this.G;
    if (G.phase !== PHASE.DRIFT) enterPhase(G, PHASE.DRIFT);
    G.chargeTension = 0; G.wakeStrength = 0; G.overtakeStrength = 0; G.flashIntensity = 0; G.shockRingAlpha = 0;
    G.camLagAlong = 0;
  }

  // Faza automatu ze stanu WarpPlayerFx (zegar efektu): czasy faz przepisane z gry PRZED krokiem automatu (krok dodaje d).
  _phaseFromGame(G, p, g, t, d, warp) {
    const mode = p.mode;
    if (mode === 'charging') {
      if (G.phase !== PHASE.CHARGE) enterPhase(G, PHASE.CHARGE);
      G.phaseDuration = this.link.chargeTime;
      G.phaseTime = Math.min(clamp01(p.charge) * G.phaseDuration, G.phaseDuration * 0.9999) - d;
      this._exitSeen = false;
    } else if (mode === 'warp') {
      if (G.phase !== PHASE.BURST && G.phase !== PHASE.CRUISE) enterPhase(G, PHASE.BURST);
      if (G.phase === PHASE.BURST) G.phaseTime = Math.max(0, t - p.kickT) - d;
      this._exitSeen = false;
    } else if (mode === 'exit') {
      const R = p.ramp;
      const age = Math.max(0, t - p.exitT);
      this._ramp.tBrake = R.tBrake;
      if (!this._exitSeen) {
        this._exitSeen = true;
        this._vRef = Math.max(1, Number(R.v0) || 1);
        const gr = warp && warp.exitRamp;
        this._planArrival(gr && gr.active !== undefined ? gr : null, G);
      }
      this._speed = age < R.tHalt ? sampleWarpExitRamp(this._rampSample(R), age, this._sampleOut).speed
        : (warp && warp.exitSlide && warp.exitSlide.active ? Number(warp.exitSlide.speed) || 0 : (Number(g.speed) || 0));
      if (age < R.tBrake) {
        if (G.phase !== PHASE.EXIT) enterPhase(G, PHASE.EXIT);
        G.phaseDuration = Math.max(0.05, R.tBrake);
        G.phaseTime = age - d;
      } else {
        if (G.phase !== PHASE.BRAKE) enterPhase(G, PHASE.BRAKE);
        G.phaseTime = (age - R.tBrake) - d;
      }
    } else {
      // bezczynność: przerwane ładowanie i skok bez wyjścia (teleport, śmierć) → dryf; hamowanie dobiega samo
      if (G.phase === PHASE.CHARGE || G.phase === PHASE.BURST || G.phase === PHASE.CRUISE || G.phase === PHASE.EXIT) enterPhase(G, PHASE.DRIFT);
      if (G.phase === PHASE.BRAKE) {
        const sl = warp && warp.exitSlide && warp.exitSlide.active ? Number(warp.exitSlide.speed) || 0 : (Number(g.speed) || 0);
        this._speed = sl;
      }
      if (G.phase === PHASE.DRIFT) G.phaseTime = 0;   // dryf wzoru nie przechodzi sam w ładowanie (ładowanie daje gra)
    }
  }

  _rampSample(R) {
    const s = this._rampS || (this._rampS = {});
    s.slow = R.slow; s.coast = R.coast; s.brake = R.brake; s.v0 = R.v0; s.vArr = R.vArr;
    s.vEnd = Number.isFinite(this._arrRamp?.vEnd) ? this._arrRamp.vEnd : 0;
    s.tSlowEnd = R.slow; s.tBrake = R.tBrake; s.tHalt = R.tHalt;
    return s;
  }

  // Narastanie klina (scena.js dema: stepGrow): od kopu długość rośnie z drogą żył kilwatera wzoru.
  _stepGrow(G) {
    const W = this.GW;
    if (G.phase === PHASE.BURST && W.prev !== PHASE.BURST) W.D = 0;
    else {
      const dp = G.wakePhaseTime - W.phase;
      if (dp > 0) W.D = Math.min(KSZTALT.far, W.D + dp * KSZTALT.veinFlow);
    }
    W.prev = G.phase;
    W.phase = G.wakePhaseTime;
  }

  // Osiadanie (scena.js dema: stepSettle): klin zakotwiczony w ośrodku w chwili hamowania — przesunięcie = droga statku
  // wzdłuż kursu od tej chwili [j. wzoru]; L0 — długość widocznego śladu (najwyżej 1,3 pół kadru).
  _stepSettle(G) {
    const S = this.settle;
    if (G.phase === PHASE.BRAKE) {
      if (S.phase !== PHASE.BRAKE) {
        S.x0 = this.shipX; S.y0 = this.shipY;
        const halfPattern = this.halfW / (this.zoom * this.k);
        S.L0 = Math.min(this.opts.grow ? this.GW.D : KSZTALT.far, SETTLE_VIEW * halfPattern);
      }
      S.shift = ((this.shipX - S.x0) * G.forward.x + (this.shipY - S.y0) * G.forward.y) / this.k;
    } else S.shift = 0;
    S.phase = G.phase;
  }

  // Ścieśnienie kilwatera (wejscieGry.js dema: step) — zalążek ze smugi kopu, zwinięcie w wyjściu, fala doganiająca z osi.
  _stepSqueeze(G) {
    const M = KILWATER_LINK.squeeze;
    let main = 1, over = 1, keep = 1;
    const konc = ending(this.opts.konc);
    if (G.phase === PHASE.BURST) main = 1 + (M - 1) * (1 - smooth01(G.phaseTime / KILWATER_LINK.openTime));
    else if (G.phase === PHASE.EXIT) main = 1 + (M - 1) * smooth01(G.phaseTime / G.phaseDuration);
    else if (G.phase === PHASE.BRAKE && konc === 'osiadanie') main = M;
    else if (G.phase === PHASE.BRAKE) {
      main = M;
      over = 1 + (M - 1) * (1 - smooth01(G.phaseTime / KILWATER_LINK.overOpen));
      const brake = this._arrRamp ? this._arrRamp.brake : 0;
      const snap = Math.max(0.03, Math.min(WARP_SW.brakeSnapMax, brake > 0 ? brake : WARP_SW.brakeSnapMax));
      keep = 1 - smooth01(G.phaseTime / snap);
    }
    this.squeeze.main = main;
    this.squeeze.over = over;
    this.squeeze.keep = keep;
  }

  // Wir iskier odlotu gracza (scena.js dema: stepGather): w ładowaniu siła = postęp, od kopu wir stoi w świecie i gaśnie
  // po przelocie środka kadłuba przez jego środek (najpóźniej maxHold s po kopie).
  _stepGather(G, d) {
    const g = this.gather;
    const ang = Math.atan2(G.forward.y, G.forward.x);
    if (G.phase === PHASE.CHARGE) {
      const u = clamp01(G.pNorm);
      g.t = G.phaseTime;
      g.build = u * u * (3 - 2 * u);
      g.fade = 1;
      g.kick = -1;
      g.passed = false;
      g.x = this.shipX; g.y = this.shipY;
      g.angle = ang;
    } else if (G.phase === PHASE.BURST && g.fade > 0) {
      if (g.kick < 0) g.kick = 0;
      g.kick += d;
      g.t += d;
      const D = this._gatherD;
      if (!g.passed && D) {
        const along = (this.shipX - D.cx) * Math.cos(g.angle) + (this.shipY - D.cy) * Math.sin(g.angle);
        if (along >= 0) g.passed = true;
      }
      if (g.passed || g.kick > GATHER_TUNE.maxHold) g.fade = Math.max(0, g.fade - d / GATHER_TUNE.passFade);
    } else {
      g.fade = 0;
      g.x = this.shipX; g.y = this.shipY;
      g.angle = ang;
    }
    g.on = g.fade > 0.002;
    g.k = g.build * g.fade;
  }

  // Oś przylotu gracza z rampy wyjścia gry (wejscieGry.js dema: _planArrival) — czasy w zegarze efektu od exitT.
  _planArrival(r, G) {
    if (!r) { this.arr = null; this._arrRamp = null; return; }
    const f = G.forward;
    const p = { v0: Number(r.v0) || 0, vArr: Number(r.vArr) || 1, vEnd: Number(r.vEnd) || 0, slow: Number(r.slow) || 0,
      tSlowEnd: Number(r.tSlowEnd) || 0, tBrake: Number(r.tBrake) || 0, tHalt: Number(r.tHalt) || 0, brake: Number(r.brake) || 0 };
    this._arrRamp = p;
    this.arr = {
      pending: true, t0: 0, tAppear: 0, tBrake: 0, tHalt: 0, herald: 0,
      hullLength: this.L, hullWidth: this.W, sizeScale: warpSizeScale(this.L),
      dirX: f.x, dirY: f.y, angle: Math.atan2(f.y, f.x), v0: p.vArr, pirate: false,
      sx: NaN, sy: NaN, x0: NaN, y0: NaN, bx: NaN, by: NaN, ramp: p
    };
  }

  /**
   * Duszki klatki „Nurtu” (WarpNurt._commitSprites, przed rysunkiem): stan osi przylotu (miejsce zatrzymania, siła
   * zwiastuna, poświata punktu zbierania) i rdzeń wiru odlotu (wejscieGry.js dema: _arrivalUpdate, poświata punktu skoku).
   */
  commitSprites(N, frame, camX, camY) {
    if (!this.on || !this.visible) return;
    const exitT = N.player.exitT;
    if (this.arr) this._arrivalUpdate(frame, camX, camY, exitT);
    const g = this.gather;
    if (g.on && g.k > 0.002 && this._gatherD) {
      const d = this._gatherD;
      const pulse = 0.85 + 0.15 * Math.sin(this.clock * (8 + 22 * g.build) + 2.3);
      frame.addFlash(d.cx - camX, d.cy - camY, this.L * (0.08 + 0.18 * g.build),
        (0.35 + 1.6 * g.build * g.build) * pulse * (g.k / Math.max(1e-3, g.build)), this._arrPal, true);
    }
  }

  _arrivalUpdate(frame, camX, camY, exitT) {
    const A = this.arr;
    const t = this.clock;
    if (A.pending) {
      A.t0 = exitT;
      A.tAppear = A.t0 + A.ramp.tSlowEnd;
      A.tBrake = A.t0 + A.ramp.tBrake;
      A.tHalt = A.t0 + A.ramp.tHalt;
      A.pending = false;
    }
    if (t < A.tBrake || !Number.isFinite(A.sx)) {
      const rem = rampRemaining(A.ramp, t - A.t0);
      A.sx = this.shipX + A.dirX * rem;
      A.sy = this.shipY + A.dirY * rem;
    }
    const u = clamp01((t - A.t0) / Math.max(0.05, Math.min(KILWATER_LINK.heraldRise, 0.9 * (A.tBrake - A.t0))));
    A.herald = u * u * (3 - 2 * u) * (t < A.tBrake ? 1 : Math.exp(-(t - A.tBrake) / 0.12));
    if (A.herald > 0.002 && t < A.tBrake + 0.6) {
      const pulse = 0.85 + 0.15 * Math.sin(t * 17 + 1.7);
      const k = (0.4 + 1.4 * A.herald * A.herald) * pulse;
      frame.addFlash(A.sx - camX, A.sy - camY, this.L * (0.08 + 0.12 * A.herald), k, this._arrPal, true);
    }
  }

  /**
   * Drobiny klatki „Nurtu” (WarpNurt._commitSparks, przed wysłaniem rekordów): drobiny przylotu gracza (receptury NPC — nić
   * zwiastuna, ślad wlotu, snop hamowania) i wir zbierania odlotu jako wir stojący 3D (rekordy gracza dopisane do klatki
   * drobin i od razu z niej wyjęte; `?kwWir=plaski` — płaski wir gry).
   */
  commitSparks(frame, camX, camY, zoom, view) {
    const V = this.vortex;
    if (V) V.begin();
    // wir odlotu jednostek (etap B; demo: wejscieGry.js — rekordy wiru gry → wir stojący 3D, wyjęte z klatki drobin);
    // pula wiru pełna — rekord zostaje płaskim wirem gry
    const P0 = frame && frame.sparks;
    let unitVortex = 0;
    if (V && P0 && this.on && this.unitsOn && this.opts.wir3d !== false) {
      for (let i = 0; i < P0.count; i++) {
        const r = P0.items[i];
        if (!isGameVortexRecord(r) || !V.fromGameRecord(r, zoom)) continue;
        const last = P0.count - 1;
        P0.items[i] = P0.items[last];
        P0.items[last] = r;
        P0.count = last;
        i--;
        unitVortex++;
      }
    }
    this.stats.unitVortex = unitVortex;
    if (this.on && this.visible && frame && typeof frame.addSparks === 'function') {
      if (this.arr) this._arrivalSparks(frame, camX, camY);
      const g = this.gather;
      if (g.on) {
        const d = this._gatherD || (this._gatherD = createWarpDeparture({ x: g.x, y: g.y, angle: g.angle, hullLength: this.L, startTime: 0 }));
        d.x = g.x; d.y = g.y; d.angle = g.angle;
        d.dirX = Math.cos(g.angle); d.dirY = Math.sin(g.angle);
        d.cx = d.x + d.dirX * d.mouth;
        d.cy = d.y + d.dirY * d.mouth;
        const P = frame.sparks;
        const n0 = P ? P.count : 0;
        sparksDepartGather(frame, d, g.t, g.k, g.build, camX, camY, 17, warpSparkStyle(d));
        if (V && P && this.opts.wir3d !== false) {
          for (let i = n0; i < P.count; i++) V.fromGameRecord(P.items[i], zoom);
          P.count = n0;
        }
      }
    }
    if (V) {
      V.commit(camX, camY, zoom, view ? view.bufW : 1, view ? view.bufH : 1);
      if (!this.visible && unitVortex === 0) V.mesh.visible = false;
      this.stats.vortex = V.count;
    }
  }

  _arrivalSparks(frame, camX, camY) {
    const A = this.arr;
    if (A.pending || !Number.isFinite(A.sx)) return;
    const t = this.clock;
    const st = this._arrStyle;
    if (A.herald > 0.002 && t < A.tBrake + 0.6) sparksArrivalHerald(frame, A, t, A.herald * KILWATER_LINK.heraldGain, camX, camY, 11, st);
    if (t >= A.tAppear) {
      const V = A.ramp.vArr;
      if (!Number.isFinite(A.x0)) {
        const back = V * (t - A.tAppear);
        A.x0 = this.shipX - A.dirX * back;
        A.y0 = this.shipY - A.dirY * back;
      }
      const dist = V * (A.ramp.tBrake - A.ramp.tSlowEnd);
      sparksArrivalTrail(frame, A, t, A.x0, A.y0, V, dist, dist, 1, camX, camY, 11 + 7919, st);
    }
    if (t >= A.tBrake) {
      if (!Number.isFinite(A.bx)) { A.bx = A.sx + A.dirX * this.L * 0.5; A.by = A.sy + A.dirY * this.L * 0.5; }
      sparksArrivalBrake(frame, A, t, A.bx, A.by, 1, camX, camY, 11 + 2 * 7919, st);
    }
    if (t > A.tBrake + 1.3) this.arr = null;
  }

  // Krok Core3D.fx „kilwater gracza”: uniformy tafli i strug (scena.js dema: writeUniforms), siatki w początku wzoru,
  // zgłoszenie passa `kilwater`.
  _fxUpdate() {
    const M = this.meshes;
    if (!M) return;
    const on = this.on && this.visible;
    for (const m of M.list) m.visible = on;
    this.stats.visible = on ? 1 : 0;
    // tafle jednostek (partia ustawiona w unitsFrame): pierwsze użycie — kompilacja w tle jak u gracza, zgłoszenie passa
    const B = this.units.batch;
    if (B && this.units.visible) {
      if (!this._unitsCompiled && Core3D.warmup && typeof Core3D.warmup.compileNow === 'function') {
        this._unitsCompiled = true;
        Core3D.warmup.compileNow([B.mesh], { name: 'kilwater: partia tafli jednostek (pierwszy przylot)', layer: KILWATER_PLANE_LAYER });
      }
      Core3D.setKilwaterLayerActive(true);
    }
    if (!on) return;
    // pierwsza klatka z kilwaterem: siatki, których rejestr jeszcze nie rozgrzał (kolejka w tle po ekranie ładowania czeka
    // na wolny czas — strona bez limitu klatek go nie ma), kompilują się teraz w tle zamiast synchronicznie w rysunku
    // (Core3D.warmup.compileNow — rysunek z pipeline'em w budowie pomija osłona Core3D; rozgrzane wcześniej — pominięte)
    if (!this._firstCompiled && Core3D.warmup && typeof Core3D.warmup.compileNow === 'function') {
      this._firstCompiled = true;
      const W = Core3D.warmup;
      W.compileNow([M.plane], { name: 'kilwater: tafla (pierwszy skok)', layer: KILWATER_PLANE_LAYER });
      W.compileNow([M.lower], { name: 'kilwater: strugi dolne (pierwszy skok)', layer: KILWATER_UNDER_LAYER });
      W.compileNow([M.upper], { name: 'kilwater: strugi górne (pierwszy skok)', layer: 0 });
      if (this.vortex) W.compileNow(this.vortex.warmupMeshes(), { name: 'kilwater: wir 3D (pierwszy skok)', layer: 0 });
    }
    this._writeUniforms();
    const ox = this.origin.x, oy = this.origin.y, k = this.k;
    for (const m of M.list) {
      m.position.set(ox, -oy, 0);
      m.scale.setScalar(k);
      m.updateMatrixWorld(true);
    }
    Core3D.setKilwaterLayerActive(true);
  }

  _writeUniforms() {
    const s = this.G;
    const O = this.opts;
    const link = this.squeeze;
    U.uVis.value = 1;
    U.uLod.value = this.lod;
    U.uRefrK.value = 1;
    U.uTime.value = s.time;
    U.uWakePhase.value = s.wakePhaseTime;
    U.uShipPos.value.set(s.shipX, s.shipZ);
    U.uForward.value.set(s.forward.x, s.forward.y);
    U.uRight.value.set(s.right.x, s.right.y);
    U.uWakeStrength.value = s.wakeStrength * link.keep;
    U.uChargeTension.value = s.chargeTension;
    U.uFlashIntensity.value = s.flashIntensity;
    U.uShockOrigin.value.set(s.shockOrigin.x, s.shockOrigin.y);
    U.uShockRadius.value = s.shockRingRadius;
    U.uShockAlpha.value = s.shockRingAlpha;
    U.uOvertakeOffset.value = s.overtakeOffset;
    U.uOvertakeStrength.value = s.overtakeStrength;
    U.uUserRefraction.value = s.userRefractionScale;
    U.uUserWake.value = s.userWakeScale;
    U.uWakeSqueeze.value = link.main;
    U.uOverSqueeze.value = link.over;
    U.uWideK.value = 1 / O.width;
    U.uOverSpread.value = overSpreadOf(O.width);
    U.uSurgeK.value = surgeNarrowOf(O.width);
    const cs = O.chargeSize || KSZTALT.chargeSize;
    U.uChargeSize.value = cs;
    U.uChargeWave.value = Math.sqrt(cs);
    chargeFxWeights(O.charge, U.uChargeFxA.value, U.uChargeFxB.value);
    U.uChargeP.value = s.phase === PHASE.CHARGE ? s.pNorm : (s.phase === PHASE.BURST ? 1 : 0);
    kickFxWeights(O.charge, U.uKickFx.value);
    U.uKickT.value = s.phase === PHASE.CHARGE ? s.phaseTime - s.phaseDuration : 1e3;
    SU.uCorridor.value = 0;
    SU.uShipAlong.value = s.camLagAlong;
    // korytarz kursu kończy się w środku wiru odlotu (punkt skoku gry: 4,5 L przed środkiem kadłuba)
    U.uVortexS.value = HULL_AHEAD + 4.5 * GEMINI_SHIP_LEN;
    if (O.grow) {
      U.uGrowEnd.value = growEndOf(this.GW.D);
      U.uGrowSoft.value = growSoftOf(this.GW.D);
      U.uOverFront.value = s.phase === PHASE.BRAKE ? overFrontOf(s.phaseTime) : KSZTALT.far;
      U.uOverSoft.value = overSoftOf(U.uOverFront.value);
      U.uOverSqueeze.value = 1;
    } else {
      U.uGrowEnd.value = -KSZTALT.far;
      U.uGrowSoft.value = 1;
      U.uOverFront.value = KSZTALT.far;
      U.uOverSoft.value = 1;
    }
    const konc = ending(O.konc);
    let overVis = s.overtakeStrength;
    U.uWakeShift.value = 0;
    U.uWakeDetail.value = 1;
    U.uSettle.value.set(0, 0);
    if (s.phase === PHASE.BRAKE && konc === 'osiadanie') {
      const st = settleState(s.phaseTime, KILWATER_LINK.squeeze, this.settle.L0, this._settle);
      U.uWakeStrength.value = st.strength;
      U.uWakeSqueeze.value = st.squeeze;
      U.uWakeDetail.value = st.detail;
      U.uWakeShift.value = this.settle.shift;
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
}

const PHASE_NAME = Object.freeze(['DRIFT', 'CHARGE', 'BURST', 'CRUISE', 'BRAKE', 'EXIT']);
