// src/3d/warp/warpNurt.js
//
// Warp „Nurt” w grze (zadanie 22 portu WebGPU; demo: dema/warp-webgpu.html, opis
// docs/webgpu/DEMO-WARP.md). Sterownik: co klatkę renderu (index.html, przed updatePlanets3D)
// czyta stan gry — automat warpa gracza (GameState.warp: ładowanie → skok → lot → wyjście),
// rekordy ruchu warpa NPC (przyloty, odloty, warp-in piratów — rejestr gry src/game/warpTraffic.js, rekordy WARP_*
// strumienia rozkazów, RW-28) — i rozdaje efekt do Core3D:
//   • OŚRODEK (medium.js): krok compute 1/240 s w kroku efektów Core3D (addFxStep — klatka efektów
//     przed passami), render w passie warstwy 8 (Core3D.renderPassWarp). Bez baniek i wzbudzenia
//     (~4 s po ostatniej) ośrodek ŚPI: zero dispatchy i zero draw calli; skok gracza go nie budzi
//     (DECYZJE O1 — A/B `?warpOsrodek=1`), budzą przyloty i odloty NPC oraz hipercruise z `?hcOsrodek=1`;
//   • BŁYSKI i linie blasku (sprites.js: GlowSprites) — warstwa 0 (ortho), jeden draw call;
//   • SOCZEWKA ŚWIATA (worldLens.js: WARP_WORLD_LENS — oś β z gry, rozstawia planet3d.assets.js);
//   • GWIAZDY (stars.js: WARP_STARS) i ZGIĘCIE TŁA (skyBend.js — materiał mgławicy: soczewka bańki);
//   • FALE — przezroczysta refrakcja, źródła zniekształceń „uber” (Core3D.fxDistortion().shock);
//   • KADŁUB — odsłanianie, szew, żar brzegu (entity.__warpHullU → materiał kadłuba, 04) i plazma
//     WARP z dysz (entity.__warpNurtMode → engineVfxSystem / warpPlume3D, 13);
//   • BOKI KADRU w skoku gracza (warpEdgeFx.js, 2026-10-29 — haze DIST, drobiny pędu, zorza krawędzi; `?warpFx=`);
//   • PRZYLOT I WYLOT „jak w Gwiezdnych Wojnach” (warpSW.js, 2026-10-30, domyślnie; dawny wygląd `?warpSW=0`) — smugi za rufą
//     (kształt GLOW_STREAK duszków) i kadłub ze światła (szew `hullWarp`), bez nowych pipeline'ów i pól migawki;
//   • DROBINY przylotów i odlotów NPC (sparks.js + sparkRecipes.js, 2026-11-08, domyślnie; dawne przegródki ośrodka
//     `?warpDrobiny=0`) — własne drobiny każdego okrętu, tor ze wzoru (nic ich nie popycha), jedna siatka w passie gry;
//     przylot NPC nie budzi wtedy ośrodka;
//   • KILWATER skoku gracza (kilwater/kilwaterGracza.js, 2026-12-08 — domyślny obraz skoku gracza; dawny `?warp=stary`):
//     tafla przestrzeni z klinem, strugi, efekty ładowania, wir odlotu 3D, drobiny gracza. Przy nim (WarpPlayerFx.kilwater)
//     skok gracza NIE ma soczewki świata (_commitWorldLens), smug gwiazd skoku i limitu kamery gwiazd (_commitStars),
//     boków kadru (_commitEdge), fali i błysku kopu ani małej fali przed dziobem przy hamowaniu (player.js: fill) —
//     hipercruise, przyloty i odloty NPC bez zmian.
// Rozgrywka bez zmian: efekt tylko słucha stanu gry (automat warpa, pozycje encji, osie rekordów ruchu warpa — harmonogram,
// prowadzenie okrętów w tunelu, duch i onGone liczy gra w czasie gry).
//
// PRZESTRZEŃ WIDOCZNA. Warp gry leci setki tysięcy j/s (napędy Mk I–III × strefa); ośrodek
// płynie z prędkością WIDOCZNĄ (21 tys. j/s — player.js: WARP_FLOW), jak
// w demie. Kamera ośrodka (camM) idzie za kamerą gry z prędkością obciętą do tej granicy; drobiny
// żyją względem niej (kotwica = kamera — przesunięcie na krok), efekty zawieszone w przestrzeni
// widocznej (punkt skoku) też. Gwiazdy: limit przesuwu wzoru 14 tys. j/s (demo) w warpie.

import { Core3D } from '../core3d.js';
import { RenderWorld } from '../../render/renderWorld.js';
import { WarpMedium, BUBBLE_CAP, MEDIUM_COUNT_DEFAULT } from './medium.js';
import { GlowSprites, GLOW_ROUND, GLOW_LINE, GLOW_STREAK } from './sprites.js';
import { WarpFrame, newWarpSlot, cullWarpFrameToView } from './frame.js';
import { WarpPlayerFx } from './player.js';
import { HyperFlow, hyperFlowEnvelope } from './hyperFlow.js';
import { warpArrivalFxState, warpDepartureFxState, dressWarpArrival, dressWarpDeparture } from './arrivals.js';
import { entityWarpHullLength as entityHullLength, entityWarpHullWidth as entityHullWidth } from '../../game/warpTraffic.js';
import { WARP_WORLD_LENS, WARP_LENS_SHARED, WARP_LENS_GAME_HF, resetWarpWorldLens, setWarpLensAnchor, parseWarpLensTilt } from './worldLens.js';
import { warpLensBeta } from '../../render/warpLensPhase.js';
import { WARP_STARS, WARP_STAR_CAMERA, resetWarpStars } from './stars.js';
import { KilwaterGracza } from './kilwater/kilwaterGracza.js';
import { writeWarpSkyBend, clearWarpSkyBend } from './skyBend.js';
import { entityWarpPaletteId } from './palette.js';
import { WarpEdgeFx } from './warpEdgeFx.js';
import { WARP_SW, warpSWOn } from './warpSW.js';
import { WarpSparks, sparksPerRecord } from './sparks.js';
import { warpSparksOn } from './sparkRecipes.js';
import { WARIANT_INSTANCJI } from '../rozgrzewka.js';
import { isEntityHiddenForRender } from '../hexShips3D.js';
import { cameraRoll, cameraTilt, rolledHalfExtents } from '../viewRoll.js';
import * as THREE from 'three/webgpu';

export const WARP_STEP = 1 / 240;
const MAX_STEPS_PER_FRAME = 16;        // 1/15 s — dłuższa przerwa (zacięcie) nie nadrabia kroków
const MEDIUM_SLEEP_AFTER = 4.0;        // [s] od ostatniej bańki / szczeliny / poświaty
const MEDIUM_TAIL_FADE = 1.6;          // [s] końcówka przed uśpieniem — gaszenie resztek wzbudzenia
const CAMERA_JUMP = 60000;             // [j.] skok kamery (teleport, RTS) = nowa kotwica bez przepływu
const IDLE_FLOW_CAP = 60000;           // [j/s] poza warpem ośrodek nadąża za zwykłym ruchem kamery
const STAR_SPEED_CAP = 14000;          // [j/s] demo: kamera gwiazd w warpie

const _v4 = () => new THREE.Vector4();

/** Poza encji w świecie (gracz: poza interpolowana renderu; NPC: x/y — kanoniczne). */
function entityPose(e, out) {
  const isPlayer = e && e === RenderWorld.ship;
  const ip = isPlayer ? RenderWorld.playerPose : null;
  if (ip && Number.isFinite(ip.x)) {
    out.x = ip.x; out.y = ip.y; out.angle = ip.angle;
  } else if (Number.isFinite(e?.x) && Number.isFinite(e?.y)) {
    // NPC: x/y kanoniczne (pos/vel to lustro — memory „x kanoniczne”).
    out.x = e.x; out.y = e.y; out.angle = Number(e.angle) || 0;
  } else {
    out.x = Number(e?.pos?.x) || 0;
    out.y = Number(e?.pos?.y) || 0;
    out.angle = Number(e?.angle) || 0;
  }
  out.vx = Number(Number.isFinite(e?.vx) ? e.vx : e?.vel?.x) || 0;
  out.vy = Number(Number.isFinite(e?.vy) ? e.vy : e?.vel?.y) || 0;
  out.visible = !(e?.dead);
  return out;
}

export const WarpNurt = {
  initialized: false,
  enabled: true,
  time: 0,
  medium: null,
  glow: null,
  frame: null,
  player: null,
  count: MEDIUM_COUNT_DEFAULT,
  // przestrzeń widoczna (ośrodek)
  camMX: 0, camMY: 0, prevCamMX: 0, prevCamMY: 0,
  anchorMX: 0, anchorMY: 0,
  prevCamX: NaN, prevCamY: NaN,
  // kamera gry względem statku gracza w poprzedniej klatce (offset riga w j. świata)
  _camOffX: NaN, _camOffY: NaN,
  flow: 0, flowX: 0, flowY: 0,
  stepAcc: 0,
  wakeT: 0,
  awake: false,
  // Ośrodek od nowa (jednorodne pudło) przed następnym krokiem: po przebudzeniu i po skoku kamery.
  _reseed: false,
  lastBusyT: -1e9,
  // przegródki ośrodka: stałe indeksy przez życie przegródki
  _slotBubble: new Array(BUBBLE_CAP).fill(null),
  _slotFreedAt: new Array(BUBBLE_CAP).fill(-1e9),
  _slotOf: new Map(),
  _slotStamp: 0,
  _packed: Array.from({ length: BUBBLE_CAP }, () => ({ x: 0, y: 0, dx: 1, dy: 0, R: 1, asp: 1, A: 0, front: 3, vx: 0, vy: 0, strain: 0, turb: 0, pullR: 1, pullGain: 0, release: false, jetSpeed: 0, heraldLen: 0, heraldGain: 0, excite: 1, rear: false })),
  _packedList: new Array(BUBBLE_CAP).fill(null),
  _releaseStep: new Int32Array(BUBBLE_CAP),
  _rearStep: new Int32Array(BUBBLE_CAP),
  // plan kroków tej klatki (wykonuje krok efektów Core3D)
  _steps: Array.from({ length: MAX_STEPS_PER_FRAME }, () => ({ sx: 0, sy: 0, t: 0, back: 0 })),
  _stepCount: 0,
  // przyloty / odloty NPC: wygląd rekordów ruchu warpa gry (oś — rejestr gry, src/game/warpTraffic.js; RW-28)
  arrivals: [],
  _trafficAt: null,
  _pose: { x: 0, y: 0, angle: 0, vx: 0, vy: 0, visible: true },
  _hullTouched: new Set(),
  _hullTouchedPrev: new Set(),
  _lensPx: Array.from({ length: 8 }, () => ({ x: 0, y: 0, ax: 1, ay: 0, a: 1, b: 1, amp: 0, front: 3 })),
  _col: [0, 0, 0],
  // topDown — kamera z góry jednego gracza (`o.lensAllowed`; smugi `?warpSW=1` gracza tylko w niej)
  _playerGame: { state: 'idle', charge: 0, speed: 0, angle: 0, x: 0, y: 0, length: 0, width: 0, palette: 'magenta', vRelX: 0, vRelY: 0, flyby: 1, cruise: 0, hyper: false, lens: null, topDown: true },
  _map: { camX: 0, camY: 0 },
  _view: { bufW: 1, bufH: 1, focal: 1, camZ: 1 },
  // Obrót kadru kamery (cam.roll — src/3d/viewRoll.js) tej klatki i pudło osi świata obróconego kadru [px].
  _roll: 0,
  // Pochylenie kamery (cam.tilt) tej klatki — px celu rzeczy na płaszczyźnie gry w pionie × cos (soczewka bańki na mgławicy).
  _tilt: 0,
  _rollHalf: { hw: 0, hh: 0 },
  _medCtx: { camMX: 0, camMY: 0, flow: 0, flowX: 0, flowY: 0 },
  _fxStep: null,
  // Boki kadru w skoku gracza (warpEdgeFx.js): moduł i rekord wejścia klatki (bez alokacji).
  edge: null,
  _edgeCtx: { on: false, t: 0, dt: 0, player: null, zoom: 1, roll: 0, W: 1, H: 1, shipX: 0, shipY: 0, hullWidth: 0, palette: '' },
  // Wstrząsy skoku gracza i wyrzutów NPC zgłasza GRA (src/game/warpShakes.js — te same chwile i wartości, także
  // w workerze renderu); dawny hak `onShake` sterownika zniknął (etap W nowego warpa, 2026-10-25).
  stats: { awake: false, steps: 0, stepsTotal: 0, releases: 0, bubbles: 0, glows: 0, waves: 0, arrivals: 0, flow: 0, lens: 0, sparks: 0 },

  // Opcje grafiki („Szczegóły efektów”): liczba drobin ośrodka, najwyżej pojemność z init. setCount losuje
  // wszystkie drobiny od nowa, więc zmiana czeka, aż ośrodek uśnie (update) — w trakcie skoku nic nie skacze.
  _wantCount: 0,
  setMediumCount(n) {
    this._wantCount = Math.max(4096, Math.floor(Number(n) || MEDIUM_COUNT_DEFAULT));
    // drobiny przylotów: bez stanu — od następnej klatki (ten sam preset: `warpParticles`)
    this.sparks?.setPerRecord(sparksPerRecord(this._wantCount));
    if (!this.awake) this._applyWantCount();
    return this._wantCount;
  },

  _applyWantCount() {
    const medium = this.medium;
    const renderer = Core3D.gpuReady ? Core3D.renderer : null;
    if (!medium || !medium.initialized || !renderer) return;   // przed rozgrzewką: _warm weźmie this.count
    const n = Math.min(medium.capacity, this._wantCount);
    this._wantCount = 0;
    this.count = n;
    if (n !== medium.count) medium.setCount(renderer, n, 1);
  },

  /** Tworzy zasoby i rejestruje krok compute (raz). Wołać po Core3D.init(). */
  init(opts = {}) {
    if (this.initialized || !Core3D.isInitialized || !Core3D.scene) return this;
    this.count = Math.max(4096, Math.floor(Number(opts.count) || this.count));
    this.medium = new WarpMedium({ count: this.count });
    this.glow = new GlowSprites();
    this.frame = new WarpFrame();
    this.player = new WarpPlayerFx();
    this.player.bubble = newWarpSlot();
    this.player.push = newWarpSlot();
    Core3D.scene.add(this.medium.mesh);
    this.glow.mesh.layers.set(0);
    Core3D.scene.add(this.glow.mesh);
    // Drobiny przylotów i odlotów NPC (sparks.js — tor ze wzoru, bez compute): drobin na rekord z opcji grafiki.
    this.sparks = new WarpSparks();
    this.sparks.setPerRecord(sparksPerRecord(this._wantCount || this.count));
    Core3D.scene.add(this.sparks.mesh);
    Core3D.warmup?.add({ name: 'warp: drobiny przylotu', objects: () => this.sparks.warmupMeshes(), layer: 0, phase: 'loading', variant: WARIANT_INSTANCJI });
    this._fxStep = {
      name: 'warpNurt',
      warm: (ctx) => this._warm(ctx),
      update: (ctx) => this._runSteps(ctx)
    };
    Core3D.addFxStep(this._fxStep);
    // Boki kadru w skoku gracza: siatki (DIST, pass tła), wpisy rozgrzewki i krok zgłaszający warstwę DIST.
    this.edge = new WarpEdgeFx().attach(Core3D.scene);
    // Kilwater skoku gracza: siatki (pass `kilwater` Core3D i warstwa 0), rozgrzewka, krok Core3D.fx.
    this.kilwater = new KilwaterGracza().attach(Core3D.scene);
    this.initialized = true;
    if (typeof window !== 'undefined') window.WarpNurt = this;
    return this;
  },

  // Rozgrywka potoków przy gotowym urządzeniu: drobiny od razu na GPU (ziarno stałe —
  // powtarzalnie), kernele i materiały skompilowane — pierwszy skok bez przestoju.
  _warm(ctx) {
    const renderer = ctx.renderer;
    if (!renderer || !this.medium) return;
    this.medium.setCount(renderer, this.count, 1);
    this.medium.warm(renderer);
    const med = this.medium.mesh;
    Core3D.prewarmPass(med, 8);
    const glow = this.glow;
    glow.geo.instanceCount = 1;
    glow.mesh.visible = true;
    const hide = () => { if (glow.count === 0) { glow.geo.instanceCount = 0; glow.mesh.visible = false; } };
    Promise.resolve(Core3D.prewarmPass(glow.mesh, 0)).finally(hide);
    hide();
  },

  /**
   * Klatka efektu. o = { dt (czas gry — 0 w pauzie), cam (kamera gry bez wstrząsu: x, y, zoom),
   * camShake (kamera renderu, ze wstrząsem), camFollow (kamera statku bez przejścia — kamera =
   * statek + offset riga), ship, warp (GameState.warp), hyper (GameState.hyper — hipercruise gracza w kształcie
   * warpa: rozruch = ładowanie, lot = skok; E5 2026-10-22), trafficTime (zegar rejestru ruchu warpa gry — osie
   * przylotów i odlotów NPC), zoneWarpMul, lensPhase (oś β soczewki świata z gry — src/render/warpLensPhase.js),
   * anchorSX / anchorSY (kotwica kadru skoku, px CSS — DECYZJE M3), lensAllowed }.
   */
  update(o) {
    if (!this.initialized || !this.enabled) { resetWarpWorldLens(); return; }
    const dt = Math.max(0, Math.min(0.1, Number(o.dt) || 0));
    this.time += dt;
    const t = this.time;
    const cam = o.cam;
    const camX = Number(cam?.x) || 0;
    const camY = Number(cam?.y) || 0;
    // px BUFORA na j. świata (Core3D.viewZoom — skala renderu z opcji grafiki): ośrodek, fale,
    // gwiazdy i soczewka liczą położenia w px celu sceny.
    const zoom = Core3D.viewZoom(cam);
    // Obrót kadru (viewRoll.js): piksele celu liczone w osiach EKRANU — przesunięcia ze świata obracane o −roll.
    this._roll = cameraRoll(cam);
    // Pochylenie kamery (viewRoll.js: ekran = zoom · (u, v·cos − z·sin)) — px celu rzecz na płaszczyźnie gry: pion × cos.
    this._tilt = cameraTilt(cam);
    const frame = this.frame;
    frame.reset();
    // Smugi (`?warpSW=1`) odcinane do kadru przy zgłoszeniu: pudło osi świata obróconego kadru wokół kamery [j.] (+10% —
    // wstrząs kamery renderu). Tylko kamera z góry jednego gracza: duszki warstwy 0 rysuje KAŻDY widok (drugi gracz
    // podzielonego ekranu, kamery 3D) — tam smugi idą bez odcinania.
    if (o.lensAllowed !== false) {
      const sv = this._viewParams(zoom);
      const svh = rolledHalfExtents(sv.bufW * 0.5, sv.bufH * 0.5, this._roll, this._rollHalf);
      frame.setStreakView(svh.hw * 1.1 / zoom, svh.hh * 1.1 / zoom);
    }

    const player = this.player;
    // Obraz skoku gracza: nowy warp (kilwater) albo dawny (`?warp=stary`) — przed advance / fill tej klatki.
    player.kilwater = this.kilwater ? this.kilwater.syncMode() : false;
    const map = this._map;
    map.camX = camX;
    map.camY = camY;
    const med = this._medCtx;
    med.camMX = this.camMX;
    med.camMY = this.camMY;

    // --- skok gracza: przejścia automatu (przed ruchem kamery ośrodka — prędkość widoczna) ---
    const ship = o.ship;
    const warp = o.warp;
    const g = this._playerGame;
    const hasPlayer = !!(ship && !ship.dead && warp);
    // Hipercruise (E5, decyzja użytkownika 2026-10-22: „obecny silnik warp będzie hypercruise”): ten sam efekt
    // skoku gracza (bańka, ośrodek, smugi, fale, żar), gdy warp stoi; efekt trzyma się hipercruise'u do końca
    // wyjścia (player.hyper). Warp ma pierwszeństwo — jego wygląd bez zmian.
    const hyper = o.hyper;
    const warpBusy = !!warp && (warp.state !== 'idle' || !!(warp.exitRamp && warp.exitRamp.active));
    const hyperOn = !!hyper && (hyper.state === 'charging' || hyper.state === 'active');
    const useHyper = hasPlayer && !warpBusy && (hyperOn || (player.hyper && player.mode !== 'idle'));
    if (hasPlayer && useHyper) {
      const pose = entityPose(ship, this._pose);
      g.state = hyperOn ? hyper.state : 'idle';
      g.charge = Math.min(1, Math.max(0, Number(hyper.charge) || 0));
      g.chargeTime = Number(hyper.chargeTime) || 4;
      g.speed = Math.sqrt(pose.vx * pose.vx + pose.vy * pose.vy);
      g.angle = hyper.state === 'active' && Number.isFinite(hyper.dir) ? hyper.dir : pose.angle;
      g.x = pose.x;
      g.y = pose.y;
      g.length = entityHullLength(ship);
      g.width = entityHullWidth(ship);
      g.palette = entityWarpPaletteId(ship);
      g.entity = ship;
      g.exitRamp = null;
      g.flyby = 1;
      g.cruise = Number(hyper.speed) || 0;
      g.hyper = true;
      g.lens = null;
      g.topDown = o.lensAllowed !== false;
      player.advance(t, dt, g, map, med);
      // OPŁYW hipercruise'u (hyperFlow.js, 2026-10-29): otoczka wzdłuż burt i strugi dysz na warstwie DIST — siła z fazy
      // efektu i prędkości prowadzonej; tylko kamera z góry jednego gracza (jak soczewka świata).
      const env = hyperFlowEnvelope(player.mode, t, player.kickT, player.exitT, player.charge, g.cruise,
        Number(hyper.vmax) || 0, this._hyperFlowHold || (this._hyperFlowHold = { sheath: 0, wake: 0 }),
        this._hyperFlowEnv || (this._hyperFlowEnv = { sheath: 0, wake: 0 }));
      if (o.lensAllowed !== false) {
        HyperFlow.setShip(pose.x, pose.y, pose.angle, g.length, g.width, env.sheath, env.wake, g.cruise, t, zoom);
      }
    } else if (hasPlayer) {
      const pose = entityPose(ship, this._pose);
      g.state = warp.state;
      g.charge = warp.chargeTime > 0 ? Math.min(1, (Number(warp.charge) || 0) / warp.chargeTime) : 0;
      g.chargeTime = Number(warp.chargeTime) || 0.8;
      g.speed = Math.sqrt(pose.vx * pose.vx + pose.vy * pose.vy);
      g.angle = warp.state === 'active' && warp.dir && (warp.dir.x || warp.dir.y) ? Math.atan2(warp.dir.y, warp.dir.x) : pose.angle;
      g.x = pose.x;
      g.y = pose.y;
      g.length = entityHullLength(ship);
      g.width = entityHullWidth(ship);
      g.palette = entityWarpPaletteId(ship);
      g.entity = ship;
      g.exitRamp = warp.exitRamp || null;
      g.flyby = Number.isFinite(warp.flybyFactor) ? warp.flybyFactor : 1;
      g.cruise = Number(warp.cruise) || Number(warp.speed) || 0;
      g.hyper = false;
      // oś β soczewki świata z gry (warpLensPhase.js: rekord strony gry — off: index.html, worker: migawka)
      g.lens = o.lensPhase || null;
      g.topDown = o.lensAllowed !== false;
      player.advance(t, dt, g, map, med);
    } else {
      player.reset();
    }

    // --- przestrzeń widoczna: kamera ośrodka ---
    // W skoku i przy wyjściu prędkość WIDOCZNA wzdłuż kursu (player.js — demo: 900 → bieg w 0,45 s,
    // przy wyjściu do ~0 w 0,25 s), poza nimi prawdziwy ruch kamery gry (z sufitem).
    this.prevCamMX = this.camMX;
    this.prevCamMY = this.camMY;
    let dx = camX - this.prevCamX;
    let dy = camY - this.prevCamY;
    let jumped = false;
    if (!Number.isFinite(dx) || !Number.isFinite(dy) || dx * dx + dy * dy > CAMERA_JUMP * CAMERA_JUMP) {
      // Inne miejsce świata: ślad poprzedniego skoku (rozrzedzenie, warkocz) nie może tu zostać.
      dx = 0; dy = 0;
      this._reseed = true;
      jumped = true;
    }
    this.prevCamX = camX;
    this.prevCamY = camY;
    // Kamera gry względem statku (rig kamery: wyprzedzenie, kop warpa — zadanie 22-B). W skoku
    // kamera ośrodka = widoczna droga STATKU + zmiana tego offsetu, jak w demie (kamera = statek +
    // kurs · (wyprzedzenie − cofnięcie)): przy kopie statek odskakuje od drobin, a kamera go dogania,
    // i statek względem ośrodka jedzie gładko. Bańka dostaje prędkość STATKU (przepływ kamery +
    // ruch statku w kadrze, vRel = −zmiana offsetu / dt), smugi drobin — prędkość kamery (demo:
    // bańka = ship.vx, smugi = prędkość kotwicy). Tylko przy kamerze statku bez przejścia (camFollow).
    let offDX = 0;
    let offDY = 0;
    if (hasPlayer) {
      const offX = camX - g.x;
      const offY = camY - g.y;
      if (o.camFollow && !jumped && Number.isFinite(this._camOffX)) {
        offDX = offX - this._camOffX;
        offDY = offY - this._camOffY;
      }
      this._camOffX = offX;
      this._camOffY = offY;
      g.vRelX = dt > 0 ? -offDX / dt : 0;
      g.vRelY = dt > 0 ? -offDY / dt : 0;
    } else {
      this._camOffX = NaN;
      this._camOffY = NaN;
    }
    const vis = hasPlayer ? player.visibleFlow(t) : null;
    if (vis !== null) {
      dx = Math.cos(player.angle) * vis * dt + offDX;
      dy = Math.sin(player.angle) * vis * dt + offDY;
    } else {
      const cap = IDLE_FLOW_CAP * dt;
      const dl = Math.sqrt(dx * dx + dy * dy);
      if (dl > cap) { const k = cap / dl; dx *= k; dy *= k; }
    }
    this.camMX += dx;
    this.camMY += dy;
    if (dt > 0) {
      this.flowX = dx / dt;
      this.flowY = dy / dt;
      this.flow = Math.sqrt(this.flowX * this.flowX + this.flowY * this.flowY);
    }
    med.camMX = this.camMX;
    med.camMY = this.camMY;
    med.flow = this.flow;
    med.flowX = this.flowX;
    med.flowY = this.flowY;

    if (hasPlayer) {
      player.fill(t, g, frame, map, med);
      this._applyHull(ship, player.hull);
    }

    // --- przyloty i odloty NPC: wygląd rekordów ruchu warpa (osie w czasie gry rejestru) ---
    this._updateArrivals(Number.isFinite(o.trafficTime) ? o.trafficTime : t, frame, camX, camY);

    // --- ośrodek: budzenie / sen, plan kroków ---
    // Tylko przegródki w zasięgu pudła ośrodka wokół kamery (daleki przylot go nie budzi).
    const view = this._viewParams(zoom);
    // Kilwater skoku gracza: automat faz ze stanu WarpPlayerFx (po advance / fill), poza, zegary (rysunek — krok Core3D.fx).
    if (this.kilwater) this.kilwater.frame(this, o, t, dt, zoom, hasPlayer && !useHyper);
    // Kilwater jednostek (etap B): automat przylotów i odlotów NPC w czasie osi rejestru, partia z LOD i cullingiem.
    if (this.kilwater) this.kilwater.unitsFrame(this, o, Number.isFinite(o.trafficTime) ? o.trafficTime : t, camX, camY, zoom, view);
    this._commitWorldLens(o, t, dt, camX, camY, zoom, view, hasPlayer);
    const vh = rolledHalfExtents(view.bufW * 0.5, view.bufH * 0.5, this._roll, this._rollHalf);
    cullWarpFrameToView(frame, vh.hw, vh.hh, view.focal, view.camZ);
    const busy = frame.bubbles.length > 0 || frame.warpVis > 0.001;
    if (busy) {
      this.lastBusyT = t;
      if (!this.awake) this._wake();
    }
    const idleFor = t - this.lastBusyT;
    if (this.awake && idleFor > MEDIUM_SLEEP_AFTER) this.awake = false;
    if (this._wantCount > 0 && !this.awake) this._applyWantCount();
    let fade = frame.mediumFade;
    if (!busy && idleFor > MEDIUM_SLEEP_AFTER - MEDIUM_TAIL_FADE) fade = Math.max(fade, 3);
    this.medium.setFade(fade);
    this._stepCount = 0;
    if (this.awake && this.medium.initialized) this._planSteps(t, dt, frame);
    const drawMedium = this.awake && this.medium.initialized;
    Core3D.setWarpLayerActive(drawMedium);
    if (drawMedium) this._viewMedium(o, t, zoom);

    // --- rysowane w passie gry, fale, tło, gwiazdy ---
    this._commitSprites(camX, camY, zoom);
    this._commitSparks(camX, camY, zoom, view);
    this._commitWaves(camX, camY, zoom);
    this._commitSky(o, camX, camY, zoom);
    this._commitStars(o, camX, camY, zoom, ship);
    this._finishHulls();
    this._commitEdge(o, t, dt, camX, camY, zoom, hasPlayer);

    const s = this.stats;
    s.awake = drawMedium;
    s.steps = this._stepCount;
    s.bubbles = frame.bubbles.length;
    s.glows = this.glow.count;
    s.waves = frame.waves.count;
    s.arrivals = this.arrivals.length;
    s.flow = Math.round(this.flow);
    s.lens = frame.lens.count;
  },

  _wake() {
    this.awake = true;
    // Po śnie ośrodek od nowa: drobiny nie wracają same do równej gęstości (rozrzedzenie za
    // bańką czy zebrana nić zostałyby w tym miejscu na zawsze), a pudło mogło zmienić rozmiar.
    this._reseed = true;
    this.wakeT = this.time;
    // Kotwica = kamera ośrodka: drobiny (jednorodne pudło wokół kamery) zostają, gdzie były.
    this.anchorMX = this.camMX;
    this.anchorMY = this.camMY;
    this.stepAcc = 0;
  },

  _planSteps(t, dt, frame) {
    // Przegródki: stałe indeksy (tożsamość obiektu), zwolnione czekają 0,05 s (ośrodek je
    // „dogasza” w pustej przegródce).
    this._syncSlots(frame.bubbles, t);
    const accPrev = this.stepAcc;
    const n0 = dt > 0 ? Math.floor((accPrev + dt) / WARP_STEP) : 0;
    this.stepAcc = dt > 0 ? accPrev + dt - n0 * WARP_STEP : accPrev;
    let n = n0;
    // Ostatni krok przed klatką był w t0 − accPrev; kroki co WARP_STEP. Zacięcie (za dużo
    // kroków): ostatnie MAX kroków kończy się w chwili klatki (bez nadrabiania).
    let tFirst = t - dt - accPrev + WARP_STEP;
    if (n > MAX_STEPS_PER_FRAME) {
      n = MAX_STEPS_PER_FRAME;
      this.stepAcc = 0;
      tFirst = t - (n - 1) * WARP_STEP;
    }
    const t0 = t - dt;
    const invDt = dt > 0 ? 1 / dt : 0;
    for (let k = 0; k < BUBBLE_CAP; k++) { this._releaseStep[k] = -1; this._rearStep[k] = -1; }
    for (let i = 0; i < n; i++) {
      // Czas kroku i kamera ośrodka w nim (liniowo między klatkami).
      const ts = tFirst + i * WARP_STEP;
      const f = Math.min(1, Math.max(0, (ts - t0) * invDt));
      const cx = this.prevCamMX + (this.camMX - this.prevCamMX) * f;
      const cy = this.prevCamMY + (this.camMY - this.prevCamMY) * f;
      const st = this._steps[i];
      // Scena: x w prawo, y w górę (świat gry: y w dół). Zegar ośrodka od przebudzenia (mały —
      // faza zawirowań `prędkość · czas` bez utraty precyzji float32).
      st.sx = cx - this.anchorMX;
      st.sy = -(cy - this.anchorMY);
      st.t = ts - this.wakeT;
      // Przegródki (pakowane niżej raz na klatkę) mają pozycje z chwili t — krok cofa je o tyle.
      st.back = Math.max(0, t - ts);
      this.anchorMX = cx;
      this.anchorMY = cy;
      const tPrev = ts - WARP_STEP;
      for (let k = 0; k < BUBBLE_CAP; k++) {
        const b = this._slotBubble[k];
        if (!b) continue;
        if (this._releaseStep[k] < 0 && b.releaseT > tPrev && b.releaseT <= ts) this._releaseStep[k] = i;
        if (this._rearStep[k] < 0 && b.rearT > tPrev && b.rearT <= ts) this._rearStep[k] = i;
      }
    }
    this._stepCount = n;
    // Przegródki względem kamery ośrodka (scena).
    for (let k = 0; k < BUBBLE_CAP; k++) {
      const b = this._slotBubble[k];
      if (!b) { this._packedList[k] = null; continue; }
      const p = this._packed[k];
      p.x = b.x;
      p.y = -b.y;
      p.dx = Math.cos(b.angle);
      p.dy = -Math.sin(b.angle);
      p.R = b.R;
      p.asp = b.asp;
      p.A = b.A;
      p.front = b.front;
      p.vx = b.vx;
      p.vy = -b.vy;
      p.strain = b.strain;
      p.turb = b.turb;
      p.pullR = b.pullR;
      p.pullGain = b.pullGain;
      p.jetSpeed = b.jetSpeed;
      p.heraldLen = b.heraldLen;
      p.heraldGain = b.heraldGain;
      p.excite = b.excite;
      p.release = false;
      p.rear = false;
      this._packedList[k] = p;
    }
    // Kamera ośrodka w krokach tej klatki jedzie liniowo (cx, cy wyżej) — z tą prędkością
    // (scena: y w górę) krok cofa przegródki do swojej chwili (medium.js: bubbleBack).
    this.medium.setBubbleFlow(this.flowX, -this.flowY);
    this.medium.setCloudOrigin(this.camMX, -this.camMY);
    this.stats.stepsTotal += n;
  },

  // Krok efektów Core3D (raz na klatkę, przed passami): dispatche zaplanowanych kroków.
  _runSteps(ctx) {
    const n = this._stepCount;
    if (!n || !this.medium?.initialized) return;
    const renderer = ctx.renderer;
    const medium = this.medium;
    if (this._reseed) {
      // Jeden dispatch na całe pudło (to samo ziarno — powtarzalnie); kotwica = kamera ośrodka.
      medium.reset(renderer);
      this._reseed = false;
    }
    for (let i = 0; i < n; i++) {
      let flags = false;
      for (let k = 0; k < BUBBLE_CAP; k++) {
        const p = this._packedList[k];
        if (!p) continue;
        const rel = this._releaseStep[k] === i;
        const rear = this._rearStep[k] === i;
        if (p.release !== rel || p.rear !== rear) { p.release = rel; p.rear = rear; flags = true; }
        if (rel || rear) this.stats.releases++;
      }
      if (i === 0 || flags) medium.setBubbles(this._packedList, BUBBLE_CAP);
      const st = this._steps[i];
      medium.step(renderer, WARP_STEP, st.t, st.sx, st.sy, st.back);
    }
    this._stepCount = 0;
  },

  _syncSlots(list, t) {
    const stamp = ++this._slotStamp;
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      let k = this._slotOf.get(b);
      if (k === undefined) {
        k = -1;
        for (let j = 0; j < BUBBLE_CAP; j++) {
          if (!this._slotBubble[j] && t - this._slotFreedAt[j] > 0.05) { k = j; break; }
        }
        if (k < 0) continue;
        this._slotBubble[k] = b;
        this._slotOf.set(b, k);
      }
      b._stamp = stamp;
    }
    for (let j = 0; j < BUBBLE_CAP; j++) {
      const b = this._slotBubble[j];
      if (b && b._stamp !== stamp) {
        this._slotOf.delete(b);
        this._slotBubble[j] = null;
        this._slotFreedAt[j] = t;
      }
    }
  },

  // Widok ośrodka: siatka w kamerze gry, przesunięcie kamery ośrodka, dosunięcie, pudła.
  // Cel renderu [px], ogniskowa kamery perspektywy [px] i jej odległość od płaszczyzny gry [j.].
  // Soczewka świata (worldLens.js): planety i księżyce w skoku gracza — stan klatki, który
  // planet3d.assets.js (updatePlanets3D, po tym kroku) rozstawia na scenie. Kamera bez wstrząsu (tę
  // samą dostają planety), statek w pozie renderu; cel — planeta przy końcu odcinka (index.html:
  // planPlayerWarp). Bez skoku albo poza kamerą z góry jednego gracza (`lensAllowed`) — wyłączona.
  // Oś β i wyjście z ZEGARA GRY (src/render/warpLensPhase.js — rekord strony gry `o.lensPhase`, w workerze z migawki;
  // bez niego — rekord własny WarpPlayerFx z zegara efektu, demo): β = warpLensBeta(rekord), wiek wyjścia, koniec
  // zwolnienia i zatrzymanie rampy, dolot (ślizg), kadr soczewki z kamery gry (zoom odniesienia, kadr skoku, ułamek kadru
  // przylotu — px CSS → px bufora × Core3D.pxScale), kotwica kadru (o.anchorSX / SY — px CSS), ciało startu.
  _commitWorldLens(o, t, dt, camX, camY, zoom, view, hasPlayer) {
    // Nowy warp (kilwater): bez soczewki świata — planety, ringi i stacje w prawdziwych miejscach i wielkościach (decyzja
    // użytkownika 2026-12-05: „nie manipulujmy światem gry”).
    if (this.player && this.player.kilwater) { resetWarpWorldLens(); return; }
    // Pochylenie mapy O1: w grze płaskie (WARP_LENS_GAME_HF), z adresu `?warpSoczewka=` (worldLens.js: parseWarpLensTilt);
    // ustawiane przy zmianie adresu, więc wpis z konsoli (WARP_LENS_SHARED.params.hf) zostaje do następnej zmiany.
    const search = typeof RenderWorld.pageSearch === 'string' ? RenderWorld.pageSearch : '';
    if (search !== this._lensTiltSearch) {
      this._lensTiltSearch = search;
      const hf = parseWarpLensTilt(search);
      WARP_LENS_SHARED.params.hf = hf > 0 ? hf : WARP_LENS_GAME_HF;
    }
    const p = this.player;
    const lensOk = hasPlayer && o.lensAllowed !== false && !p.hyper;
    const ph = lensOk ? p.lensPhase(t) : null;
    const beta = ph ? warpLensBeta(ph) : 0;
    const L = WARP_WORLD_LENS;
    // Przylot (worldLens.js: WarpWorldLens._arrivalHold): po wyjściu soczewka żyje, póki trzyma cel przy krawędzi
    // (targetHold z poprzedniej klatki), choć β wyjścia już opadło — reszta ciał stoi wtedy na prawdziwych miejscach.
    // Wiek wyjścia z gry jest ciągły do zatrzymania + WARP_LENS_EXIT_SPAN (warpLensPhase.js) — rampa gry znika wcześniej.
    const ea = ph ? Number(ph.exitAge) : -1;
    const exitAge = ea >= 0 ? ea : -1;
    const arriving = exitAge >= 0;
    if (!(beta > 0.0005) && !(arriving && L.targetHold > 0.0005)) { resetWarpWorldLens(); return; }
    const g = this._playerGame;
    L.active = true;
    L.beta = beta;
    L.exitAge = exitAge;
    L.exitSlow = Number(ph.exitSlow) > 0 ? Number(ph.exitSlow) : 0;
    L.exitHalt = Math.max(0, Number(ph.exitHalt) || 0);
    L.arriving = ph.arriving === true || ph.arriving === false ? ph.arriving : null;
    // px CSS → px bufora (kamera gry i kotwica riga są w px CSS)
    const pxs = Number(Core3D.pxScale) > 0 ? Number(Core3D.pxScale) : 1;
    L.arrivalFill = Number(ph.arrivalFill) > 0 ? Number(ph.arrivalFill) : NaN;
    L.zoomRef = Number(ph.zoomRef) > 0 ? Number(ph.zoomRef) * pxs : NaN;
    L.zoomJump = Number(ph.zoomJump) > 0 ? Number(ph.zoomJump) * pxs : NaN;
    setWarpLensAnchor(L, o.anchorSX, o.anchorSY, pxs);
    L.originBody = o.warp?.originBody || null;
    L.speed = Math.max(1, Number(g.cruise) || 0);
    L.driveSpeed = Number(o.warp?.speed) > 0 ? Number(o.warp.speed) : NaN;   // napęd Mk I–III (skala mapy O1 — worldLens.js: speedRef)
    L.velAngle = p.angle;
    L.zoom = zoom;
    L.W = view.bufW;
    L.H = view.bufH;
    L.focal = view.focal;
    L.camZ = view.camZ;
    L.camX = camX;
    L.camY = camY;
    L.shipX = g.x;
    L.shipY = g.y;
    // Obrót kadru (viewRoll.js): soczewka liczy w osiach ekranu (WarpWorldLens obraca wejścia o −roll,
    // planet3d.assets.js — rozstawienie o +roll); statek od środka kadru — już w osiach ekranu.
    const roll = this._roll;
    const rc = roll ? Math.cos(roll) : 1;
    const rs = roll ? Math.sin(roll) : 0;
    const wx = g.x - camX;
    const wy = g.y - camY;
    L.roll = roll;
    L.shipSx = (rc * wx + rs * wy) * zoom;
    L.shipSy = (-rs * wx + rc * wy) * zoom;
    L.hullHalfLen = Math.max(0, Number(g.length) || 0) * zoom * 0.5;
    L.hullHalfWid = Math.max(0, Number(g.width) || 0) * zoom * 0.5;
    L.dt = dt;
    L.target = o.warp?.targetBody || null;
  },

  _viewParams(zoom) {
    const v = this._view;
    const rt = Core3D.composerTarget;
    v.bufW = Math.max(1, rt?.width || Core3D.width || 1);
    v.bufH = Math.max(1, rt?.height || Core3D.height || 1);
    const persp = Core3D.cameraPersp;
    v.focal = (v.bufH * 0.5) / Math.tan(THREE.MathUtils.degToRad((persp?.fov || 35) * 0.5));
    v.camZ = v.focal / Math.max(1e-4, zoom);
    return v;
  },

  _viewMedium(o, t, zoom) {
    const medium = this.medium;
    const cam = o.cam;
    const { bufW, bufH, focal, camZ } = this._view;
    // Obrócony kadr (viewRoll.js) — pudła osi świata obejmują go (rogi kadru nie zostają bez drobin). Bez zapasu
    // rulonu (dawne × 1,4 na czas zwinięcia — skok gracza nie zwija świata od sprzątania S1).
    const bh = rolledHalfExtents(bufW * 0.5, bufH * 0.5, this._roll, this._rollHalf);
    medium.setBoxes(zoom, bh.hw * 2, bh.hh * 2, focal, 1);
    const mesh = medium.mesh;
    mesh.position.set(Number(cam.x) || 0, -(Number(cam.y) || 0), 0);
    // Przesunięcie kamery ośrodka względem ostatniego kroku (scena: y w górę).
    const offX = this.anchorMX - this.camMX;
    const offY = -(this.anchorMY - this.camMY);
    medium.setView(this.flowX, -this.flowY, offX, offY, this.stepAcc, bufW * 0.5, bufH * 0.5, zoom, camZ, t - this.wakeT, this.frame.warpVis);
  },

  // Błyski, linie blasku i smugi (`?warpSW=1` — kształt GLOW_STREAK: głowa przy +kierunku, ten sam graf i rysunek) — scena
  // względem kamery (mesh.position = kamera gry).
  _commitSprites(camX, camY, zoom) {
    const frame = this.frame;
    const glow = this.glow;
    // kilwater skoku gracza: poświata punktu zatrzymania (zwiastun przylotu) i rdzeń wiru odlotu
    if (this.kilwater) this.kilwater.commitSprites(this, frame, camX, camY);
    glow.begin();
    for (let i = 0; i < frame.flashes.count; i++) {
      const f = frame.flashes.items[i];
      const col = f.pal ? (f.raw ? f.pal.core : f.pal.glow) : FLASH_WHITE;
      const k = f.k * (f.raw ? 1.6 : 4.0);
      glow.add(f.x, -f.y, 8, f.size, col[0] * k, col[1] * k, col[2] * k, GLOW_ROUND);
    }
    for (let i = 0; i < frame.glares.count; i++) {
      const g = frame.glares.items[i];
      const col = g.pal.core;
      const thick = Math.max(1.6 / zoom, g.len * 0.004);
      const k = 3.2 * g.k;
      glow.add(g.x, -g.y, 9, thick, col[0] * k, col[1] * k, col[2] * k, GLOW_LINE, Math.cos(g.angle), -Math.sin(g.angle), g.len / thick, 0.5);
    }
    for (let i = 0; i < frame.streaks.count; i++) {
      const s = frame.streaks.items[i];
      // środek kwadu: głowa − kierunek · ½ długości; wydłużenie = długość / szerokość (kwad: szerokość × długość)
      const cx = s.x - s.dirX * s.len * 0.5;
      const cy = s.y - s.dirY * s.len * 0.5;
      const width = Math.max(1.2 / zoom, s.width);
      glow.add(cx, -cy, 7, width, s.r, s.g, s.b, GLOW_STREAK, s.dirX, -s.dirY, Math.max(1, s.len / width), 0.2);
    }
    glow.commit(camX, -camY);
  },

  // Drobiny przylotów i odlotów NPC (sparks.js): rekordy klatki → blok uniformów; rekord poza kadrem (zasięg od pudła osi
  // świata obróconego kadru) nie zajmuje miejsca. Kamera gry (bez wstrząsu — jak duszki), px bufora na j. = zoom.
  _commitSparks(camX, camY, zoom, view) {
    const sp = this.sparks;
    if (!sp) return;
    // kilwater skoku gracza: drobiny przylotu gracza (receptury NPC) i wir zbierania jako wir stojący 3D
    if (this.kilwater) this.kilwater.commitSparks(this.frame, camX, camY, zoom, view);
    const vh = rolledHalfExtents(view.bufW * 0.5, view.bufH * 0.5, this._roll, this._rollHalf);
    const k = 1.1 / Math.max(1e-5, zoom);
    sp.commit(this.frame, camX, camY, zoom, vh.hw * k, vh.hh * k);
    this.stats.sparks = sp.count;
  },

  _commitWaves(camX, camY, zoom) {
    const frame = this.frame;
    if (!frame.waves.count) return;
    const D = Core3D.fxDistortion?.();
    if (!D) return;
    for (let i = 0; i < frame.waves.count; i++) {
      const w = frame.waves.items[i];
      if (!(w.amp > 0.05)) continue;
      // Demo: szerokość ≥ 6 px, fala bez dyspersji (przesuwa wszystkie kanały razem).
      D.shock(camX + w.x, camY + w.y, w.r, Math.max(6 / zoom, w.width), w.amp, 0);
    }
  },

  // Zgięcie tła (mgławica): soczewka bańki gracza w pikselach celu (y w dół). Blok szczelin materiału mgławicy
  // (skyBend.js) zostaje pusty — szczeliny usunięte w sprzątaniu S1 (zmiana WGSL mgławicy — C2).
  _commitSky(o, camX, camY, zoom) {
    const frame = this.frame;
    const nl = frame.lens.count;
    if (!nl) { clearWarpSkyBend(); return; }
    const rt = Core3D.composerTarget;
    const bufW = Math.max(1, rt?.width || 1);
    const bufH = Math.max(1, rt?.height || 1);
    const shake = o.camShake || o.cam;
    const sx0 = camX - (Number(shake?.x) || camX);
    const sy0 = camY - (Number(shake?.y) || camY);
    // Obrót kadru (viewRoll.js): przesunięcie ze świata → osie ekranu R(−roll), kąty − roll.
    const roll = this._roll;
    const rc = roll ? Math.cos(roll) : 1;
    const rs = roll ? Math.sin(roll) : 0;
    // Kamera pochylona: środek bańki (płaszczyzna gry) w kadrze v·cos — px w pionie × cos (z góry — dawny zoom).
    const zoomY = this._tilt ? zoom * Math.cos(this._tilt) : zoom;
    const lens = this._lensPx;
    let li = 0;
    for (let i = 0; i < nl && li < lens.length; i++) {
      const l = frame.lens.items[i];
      if (!(l.amp > 0.01)) continue;
      const d = lens[li++];
      const wx = l.x + sx0;
      const wy = l.y + sy0;
      d.x = bufW * 0.5 + (rc * wx + rs * wy) * zoom;
      d.y = bufH * 0.5 + (-rs * wx + rc * wy) * zoomY;
      d.ax = Math.cos(l.angle - roll);
      d.ay = Math.sin(l.angle - roll);
      d.a = l.a * zoom;
      d.b = l.b * zoom;
      d.amp = l.amp;
      d.front = l.front;
    }
    writeWarpSkyBend(lens, li, null, 0);
  },

  _commitStars(o, camX, camY, zoom, ship) {
    const st = this.frame.stars;
    const W = WARP_STARS;
    // Nowy warp (kilwater): w skoku gracza bez smug gwiazd i bez limitu kamery gwiazd (jak demo — niebo płynie z prawdziwej
    // drogi statku); hipercruise i zwykły lot — dawna ścieżka.
    const pk = this.player;
    if (pk && pk.kilwater && !pk.hyper && (pk.active || pk.mode === 'exit')) {
      if (W.stretch.value !== 0) resetWarpStars();
      WARP_STAR_CAMERA.speedCap = 0;
      return;
    }
    if (st.stretch > 0.0005) {
      const shake = o.camShake || o.cam;
      const scx = Number(shake?.x) || camX;
      const scy = Number(shake?.y) || camY;
      W.stretch.value = st.stretch;
      // Kurs i statek w osiach ekranu (y w górę) — obrót kadru (viewRoll.js): kąt − roll, przesunięcie R(−roll).
      const roll = this._roll;
      W.heading.value.set(Math.cos(st.angle - roll), -Math.sin(st.angle - roll));
      W.frontOn.value = st.frontOn;
      W.frontPx.value = st.frontS * zoom;
      const wx = st.refX + camX - scx;
      const wy = st.refY + camY - scy;
      const rc = roll ? Math.cos(roll) : 1;
      const rs = roll ? Math.sin(roll) : 0;
      W.shipPx.value.set((rc * wx + rs * wy) * zoom, -(-rs * wx + rc * wy) * zoom);
      W.warpTint.value = st.warpTint;
    } else if (W.stretch.value !== 0) {
      resetWarpStars();
    }
    // Kamera gwiazd: w warpie (i póki statek po wyjściu leci szybciej) wzór nie szaleje.
    const p = this.player;
    let cap = 0;
    if (p.active || p.mode === 'exit') cap = STAR_SPEED_CAP;
    else if (ship && ship.vel && ship.vel.x * ship.vel.x + ship.vel.y * ship.vel.y > STAR_SPEED_CAP * STAR_SPEED_CAP) cap = STAR_SPEED_CAP;
    WARP_STAR_CAMERA.speedCap = cap;
  },

  // Boki kadru w skoku gracza (warpEdgeFx.js — haze DIST, drobiny pędu, zorza krawędzi; `?warpFx=`): przepływ równoległy
  // do kursu (bez punktu zbiegu soczewki); stan skoku z WarpPlayerFx (fazy, kop, wyjście, przepływ — hipercruise daje 0),
  // kadr (px bufora, obrót kadru), statek i szerokość kadłuba (czysta kolumna osi kursu), tylko kamera z góry jednego
  // gracza (`lensAllowed`).
  _commitEdge(o, t, dt, camX, camY, zoom, hasPlayer) {
    const e = this.edge;
    if (!e) return;
    const c = this._edgeCtx;
    const g = this._playerGame;
    // nowy warp (kilwater): bez boków kadru w skoku gracza (hipercruise ma je i tak wygaszone — obwiednia 0)
    c.on = hasPlayer && o.lensAllowed !== false && !(this.player && this.player.kilwater && !this.player.hyper);
    c.t = t;
    c.dt = dt;
    c.player = this.player;
    c.zoom = zoom;
    c.roll = this._roll;
    c.W = this._view.bufW;
    c.H = this._view.bufH;
    c.shipX = g.x - camX;
    c.shipY = g.y - camY;
    c.hullWidth = Number(g.width) || 0;
    c.palette = g.palette;
    e.update(c);
  },

  /** Kadłub encji: odsłanianie / szew / żar (fx w j. świata) → Vector4 materiału (px sprite'a). */
  _applyHull(entity, fx) {
    if (!entity || !fx || !fx.on) return;
    const hull = entity.beamHull;
    const scale = hull && hull.scale > 0 ? hull.scale : 0;
    if (!(scale > 0)) return;
    let u = entity.__warpHullU;
    if (!u) u = entity.__warpHullU = { a: _v4(), b: _v4(), c: _v4() };
    const k = 1 / scale;
    const mode = fx.revealMode || 0;
    if (mode) u.a.set(fx.revealLine * k, mode, fx.seamLine * k, Math.max(0.5, fx.seamW * k));
    else u.a.set(-1e6, 1, fx.seamLine * k, Math.max(0.5, fx.seamW * k));
    const sk = fx.seam || 0;
    const rimPx = Math.max(1, fx.rimW * k);
    u.b.set(fx.seamRGB[0] * sk, fx.seamRGB[1] * sk, fx.seamRGB[2] * sk, Math.max(0, Math.min(8, Math.log2(rimPx))));
    u.c.set(fx.heatRGB[0], fx.heatRGB[1], fx.heatRGB[2], 1);
    this._hullTouched.add(entity);
  },

  // Encje, którym efekt zdjął odsłanianie / żar w tej klatce — trzymacze materiału wracają do „off”.
  _finishHulls() {
    for (const e of this._hullTouchedPrev) {
      if (!this._hullTouched.has(e) && e.__warpHullU) e.__warpHullU = null;
    }
    const prev = this._hullTouchedPrev;
    this._hullTouchedPrev = this._hullTouched;
    this._hullTouched = prev;
    this._hullTouched.clear();
  },

  // ── Przyloty i odloty NPC (wygląd) ──────────────────────────────────────────
  // Rekord gry (oś, encja) przychodzi rekordami WARP_* (src/3d/warp/warpTrafficCommands.js): BEGIN — ubiór (barwy,
  // przegródki ośrodka, kadłub), ATTACH — encja, END / CLEAR — koniec. Poza okrętu, duch i onGone — gra.

  /** WARP_BEGIN: nowy rekord ruchu warpa (fx — oś z rejestru gry). */
  warpBegin(id, kind, fx, entity) {
    if (!fx) return null;
    const departure = kind === 'departure';
    const v = { id, kind, fx, entity: entity || null, dress: null };
    v.dress = departure ? dressWarpDeparture(fx) : dressWarpArrival(fx);
    // nowy warp „kilwater” (etap B): tafla kilwatera jednostki zastępuje fale hamowania i kopu oraz błysk kopu gry
    v.dress.kilwater = !!(this.kilwater && this.kilwater.syncMode());
    if (v.dress.kilwater) this.kilwater.units.begin(id, kind, fx);
    this.arrivals.push(v);
    return v;
  },

  /** WARP_ATTACH: okręt podpięty do zaplanowanego przylotu. */
  warpAttach(id, entity) {
    const v = this._visual(id);
    if (v) v.entity = entity || null;
  },

  /** WARP_END: rekord gry skończony — plazma okrętu gaśnie, kadłub wraca do „off” (_finishHulls). */
  warpEnd(id) {
    const list = this.arrivals;
    for (let i = list.length - 1; i >= 0; i--) {
      if (list[i].id !== id) continue;
      const e = list[i].entity;
      if (e) e.__warpNurtMode = null;
      list.splice(i, 1);
      this.kilwater?.units.end(id);
      return;
    }
  },

  _visual(id) {
    const list = this.arrivals;
    for (let i = list.length - 1; i >= 0; i--) if (list[i].id === id) return list[i];
    return null;
  },

  // Widoczność encji dla wyglądu przylotu / odlotu (domyślnego i `?warpSW=1`) — mgła wojny i soczewka skoku (ten sam
  // predykat co skóra kadłuba: hexShips3D.isEntityHiddenForRender) i maskowanie (widoczność całego okrętu z wyglądu
  // maskowania): ukryty wróg nie zdradza się zwiastunem, błyskiem, falą ani przegródką ośrodka (arrivals.js).
  _swVis(e) {
    if (isEntityHiddenForRender(e)) return 0;
    const cl = e.__cloakLook;
    if (cl && cl.active) {
      const vis = Number(cl.vis);
      return vis > 0 ? (vis < 1 ? vis : 1) : 0;
    }
    return 1;
  },

  // Wstrząsy wyrzutów zgłasza gra (warpShakes.js: stepWarpBurstShakes) — wynik `shake` osi efektu tu nieczytany.
  _updateArrivals(t, frame, camX, camY) {
    const list = this.arrivals;
    const sw = list.length && warpSWOn() ? WARP_SW : null;
    // drobiny okrętów (domyślnie) albo dawne przegródki ośrodka (`?warpDrobiny=0`)
    const sparks = list.length > 0 && warpSparksOn();
    for (let i = list.length - 1; i >= 0; i--) {
      const v = list[i];
      const fx = v.fx;
      if (v.kind === 'arrival') {
        // Okręt zniszczony w tunelu — gra zdjęła go z rekordu (warpTraffic); wygląd dalej bez kadłuba.
        if (v.entity && v.entity.dead) v.entity = null;
        const en = v.entity;
        const pose = en ? entityPose(en, this._pose) : null;
        // widoczność encji (mgła wojny, soczewka, maskowanie) — każdy wygląd; przed attach zostaje 1 (zwiastun planu)
        if (en) v.dress.swVis = this._swVis(en);
        // kilwater jednostki (etap B): poza i widoczność tej klatki (przed attach — bez pozy)
        if (v.dress.kilwater) this.kilwater.units.frame(v.id, t, pose, en ? v.dress.swVis : 0);
        warpArrivalFxState(fx, t, frame, camX, camY, pose, v.dress, sw, sparks);
        if (en) {
          if (t < fx.tAppear) this._hideHull(en);
          else this._applyHull(en, v.dress.hull);
          en.__warpNurtMode = v.dress.plasmaMode;
        }
      } else {
        const e = v.entity;
        const alive = !!(e && !e.dead);
        const pose = alive ? entityPose(e, this._pose) : null;
        // widoczność encji — każdy wygląd; po zniknięciu encji zostaje ostatnia (błysk i fala w punkcie skoku)
        if (alive) v.dress.swVis = this._swVis(e);
        // kilwater jednostki (etap B): po zniknięciu encji — ostatnia poza i widoczność (klin gaśnie w punkcie skoku)
        if (v.dress.kilwater) this.kilwater.units.frame(v.id, t, pose, v.dress.swVis);
        warpDepartureFxState(fx, t, frame, camX, camY, pose, v.dress, sw, sparks);
        if (alive) {
          this._applyHull(e, v.dress.hull);
          e.__warpNurtMode = v.dress.plasmaMode;
        }
        // Po zniknięciu w punkcie skoku kadłub zostaje schowany, dopóki gra go nie usunie (onGone — w kroku gry,
        // przed renderem: okręt bywa już martwy, a jego kadłub jeszcze w liście rysowanych).
        if (e && t >= fx.tGone) this._hideHull(e);
      }
    }
  },

  _hideHull(e) {
    const hull = e.beamHull;
    if (!hull || !(hull.scale > 0)) return;
    let u = e.__warpHullU;
    if (!u) u = e.__warpHullU = { a: _v4(), b: _v4(), c: _v4() };
    u.a.set(-1e6, -1, -1e6, 1);   // tryb −1, linia daleko za rufą: nic nie widać
    u.b.set(0, 0, 0, 4);
    u.c.set(0, 0, 0, 1);
    this._hullTouched.add(e);
  },

  /** Wygląd do zera (WARP_CLEAR, nowa gra; skok gracza też). */
  clear() {
    for (const v of this.arrivals) if (v.entity) { v.entity.__warpNurtMode = null; v.entity.__warpHullU = null; }
    this.arrivals.length = 0;
    this.kilwater?.units.clear();
    this.player?.reset();
    this.lastBusyT = -1e9;
    this._reseed = true;
  },

  /** WARP_CLEAR: rekordy gry wyczyszczone — sam wygląd przylotów i odlotów do zera (skok gracza zostaje). */
  warpClear() {
    for (const v of this.arrivals) if (v.entity) { v.entity.__warpNurtMode = null; v.entity.__warpHullU = null; }
    this.arrivals.length = 0;
    this.kilwater?.units.clear();
  }
};

const FLASH_WHITE = Object.freeze([0.55, 0.85, 1.0]);
