// dema/warp-kilwater-gemini/wejscieGry.js
//
// ETAP 3 — WEJŚCIE I WYJŚCIE Z WARPA Z GRY połączone z kilwaterem Gemini (przycisk „Wejście i wyjście z gry”).
//
// CO WOŁA Z GRY (kod gry, nie odwzorowania):
//   • efekty skoku gracza — WarpNurt (src/3d/warp/warpNurt.js) z WarpPlayerFx (player.js) i wyglądem „jak w Gwiezdnych
//     Wojnach” (warpSW.js): smuga za rufą przy kopie, przy hamowaniu błysk dziobu, blask i smuga zatrzaskująca się
//     w kadłub (PRZYLOT = JEDNO ZDARZENIE); dostaje stan skoku podany przez demo (rekord jak `window.warp` gry);
//   • rampa wyjścia — createWarpExitRamp / sampleWarpExitRamp (src/game/warpDrive.js: zwolnienie → wlot → hamowanie
//     na 0,9 długości kadłuba → pęd vEnd = WARP_EXIT_MOMENTUM.k × prędkość bojowa), potem ślizg do prędkości bojowej
//     z opóźnieniem jak w grze (index.html: startPlayerWarpSlide — decel × WARP_EXIT_MOMENTUM.slideDecelMul);
//   • wstrząsy kamery — stepWarpShakes (src/game/warpShakes.js: kop 18 / 0,3 s, wyjście 8 / 0,4 s, hamowanie 22 / 0,3 s)
//     i obraz wstrząsu gry (src/game/cameraRig.js: cameraShakeAmplitudePx, sampleCameraShakePx — px ekranu).
// CZEGO Z GRY NIE BIERZE (stary warp — poza zakresem): soczewka świata, boki kadru (W1–W3), smugi gwiazd i zgięcie tła
// „Nurtu”, ośrodek drobin (w skoku gracza i tak śpi), obrót i zbliżenie kadru rigu kamery. WarpNurt dostaje w tym demie
// puste wersje tych kroków (_commitWorldLens, _commitStars, _commitSky, _commitEdge).
// JEDEN OBRAZ NA ZDARZENIE (zamiast sumy dwóch): fale refrakcji gry (kop w punkcie skoku i mała fala przed dziobem przy
// hamowaniu — _commitWaves) zastępują pierścień kopu i fala doganiająca Gemini na tafli; z dwóch błysków kopu zostaje
// większy — Gemini (wokół statku, ~22 j. wzoru), błysk gry (przy rufie, R · 0,5) nie rysuje się. Przy hamowaniu Gemini
// nie ma błysku — zostaje błysk i blask dziobu gry.
// DROBINY JAK U NPC (uwaga użytkownika 2026-12-06: „w skoku gracza nie ma wiru iskier i tej końcowej linii na przylocie do
// miejsca, którą mają NPC; nie widzę też wiru na odlocie”): gra rysuje drobiny (sparkRecipes.js) tylko przylotom i odlotom
// NPC — tu dostaje je też skok gracza, tymi samymi recepturami: ODLOT — wir zbierania w punkcie skoku przed dziobem
// (sparksDepartGather, oś createWarpDeparture: 4 L przed dziobem) przez całe ładowanie, zawsze (dawniej efekt ładowania 7,
// domyślnie wyłączony); PRZYLOT — oś przylotu z rampy wyjścia gry (_planArrival): nić zwiastuna wzdłuż kursu do miejsca
// zatrzymania z punktem zbierania (sparksArrivalHerald + poświata punktu jak w arrivals.js) od początku wyjścia, ślad wlotu
// (sparksArrivalTrail) od końca zwolnienia, snop hamowania z dziobu (sparksArrivalBrake) od hamowania. Ślad rozpędu
// i wystrzał odlotu NPC (sparksDepartWake / Gone) graczowi nie — kamera jedzie ze statkiem z prędkością skoku, drobiny
// zostałyby za kadrem w jednej klatce.
// WIR STOJĄCY W 3D (uwaga użytkownika 2026-12-06: „wir jest płaski — przystosowany do kamery gry — postaw go tak, żeby
// wlatywać w jego środek w 3D”): rekordy wiru gry z klatki drobin (gracza i jednostek — arrivals.js) zamieniane na wir 3D
// (wir3d.js: Vortex3D) i wyjmowane z klatki drobin gry; `wir3d = false` — płaski wir gry jak dotąd.
// ZEGAR: automat Gemini (gemini.js, `G.game = sprzęg`) jedzie ze stanu skoku gry: ładowanie = warp.chargeTime gry
// (0,8 s), kop Gemini = kop gry, faza EXIT = zwolnienie i wlot rampy, hamowanie Gemini rusza w chwili hamowania rampy.
// Kilwater rozchyla się z osi smugi kopu (0,35 s — czas smugi gry) i zwija do osi w zwolnieniu i wlocie (ścieśnienie
// w poprzek kursu, kilwaterTSL.js: uWakeSqueeze / uOverSqueeze; 1 — wzór bez zmian).

import { WarpNurt } from '../../src/3d/warp/warpNurt.js';
import { WARP_SW } from '../../src/3d/warp/warpSW.js';
import { createWarpExitRamp, sampleWarpExitRamp, WARP_EXIT_MOMENTUM, createWarpDeparture, warpSizeScale } from '../../src/game/warpDrive.js';
import {
  sparksDepartGather, sparksArrivalHerald, sparksArrivalTrail, sparksArrivalBrake, warpSparkStyle
} from '../../src/3d/warp/sparkRecipes.js';
import { warpPalette } from '../../src/3d/warp/palette.js';
import { Vortex3D, isGameVortexRecord } from './wir3d.js';
import { Core3D } from '../../src/3d/core3d.js';
import { WarpFrame, WARP_FRAME_CAPS } from '../../src/3d/warp/frame.js';
import { GlowSprites } from '../../src/3d/warp/sprites.js';
import { WarpSparks } from '../../src/3d/warp/sparks.js';

/**
 * Pule efektów WarpNurt sceny 2 (flota 60 vs 60 — przyloty.js: FLEET). Gra: klatka 128 rekordów drobin (3 na okręt),
 * 64 smugi, 64 błyski, 16 blasków, 24 fale, 256 duszków — przy 120 okrętach naraz efekty ponad pulę przepadają bez śladu
 * (Pool.add → null). Demo podmienia pule na większe (bez zmian w plikach gry) przed rozgrzewką.
 */
export const BIG_POOLS = Object.freeze({
  frame: Object.freeze({ sparks: 384, streaks: 160, flashes: 220, glares: 64, waves: 64 }),
  glow: 640,
  sparks: 384     // rekordy w bloku uniformów drobin: 384 × 10 vec4 = 61 440 B (limit wiązania 64 KiB)
});
import { createWarpShakeState, stepWarpShakes } from '../../src/game/warpShakes.js';
import { cameraRigTune, cameraShakeAmplitudePx, sampleCameraShakePx } from '../../src/game/cameraRig.js';
import { WARP_DRIVE, WARP_DRIVES } from '../../src/data/driveModes.js';
import { SHIP_FLIGHT_SPECS } from '../../src/data/shipFlightSpecs.js';
import { PHASE } from './gemini.js';

/** Strojenie sprzęgu (nie ze wzoru i nie z gry — przejścia między nimi). */
export const LINK = Object.freeze({
  // nić zwiastuna przylotu gracza (receptura NPC): kamera jedzie ze statkiem, więc miejsce zatrzymania wjeżdża w kadr
  // dopiero ~0,75 s przed hamowaniem (NPC — kamera stoi, nić widać ~2 s) — zwiastun ma pełną siłę już po heraldRise s
  // od wyjścia, a jasność drobin nici × heraldGain: Atlas (1700 j.) jest ~3 × dłuższy od Bellatora, a kadr sceny 1 — 2 ×
  // dalszy, więc ta sama liczba drobin leży na ~1,4 × dłuższym odcinku ekranu (gęstość jak u NPC)
  heraldRise: 0.45,
  heraldGain: 1.4,
  squeeze: 10,                    // ścieśnienie kilwateru „w smugę” (×10 w poprzek kursu: ramiona przy osi)
  openTime: WARP_SW.kickTime,     // kilwater rozchyla się z osi w czasie gaśnięcia smugi kopu gry (0,35 s)
  overOpen: 0.4,                  // fala doganiająca odrywa się od osi i rozchyla w 0,4 s od hamowania
  drive: 'warp_mk1'               // napęd skoku (prędkość przed wyjściem — rampa gry)
});
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth01 = (x) => { const t = clamp01(x); return t * t * (3 - 2 * t); };
const NOOP = () => {};

/**
 * Droga rampy wyjścia gry od wieku `age` do końca hamowania [j.] — analitycznie z profilu sampleWarpExitRamp (zwolnienie
 * smoothstepem v0 → wlot, wlot ze stałą prędkością, hamowanie liniowe do vEnd). R — kopia pól rampy (_planArrival).
 */
function rampRemaining(R, age) {
  const a = Math.max(0, age);
  let rem = 0;
  if (a < R.tSlowEnd) {
    const U = a / Math.max(1e-6, R.slow);
    const done = R.v0 * a + (R.vArr - R.v0) * R.slow * (U * U * U - 0.5 * U * U * U * U);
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

export class GameWarpLink {
  /**
   * G — stan automatu Gemini, hull — { length, width } kadłuba [j. gry]. Prędkość skoku: napęd LINK.drive z tabeli gry,
   * pęd i ślizg z prędkości bojowej Atlasa (SHIP_FLIGHT_SPECS.atlas).
   */
  constructor(G, hull) {
    this.G = G;
    this.on = false;
    this.L = hull.length;
    this.W = hull.width;
    this.chargeTime = Number(WARP_DRIVE.chargeTime) || 0.8;
    this.v0 = WARP_DRIVES[LINK.drive].speed;
    const spec = SHIP_FLIGHT_SPECS.atlas;
    this.vMax = spec.maxSpeed;
    this.decel = spec.decel * WARP_EXIT_MOMENTUM.slideDecelMul;
    this.vEnd = WARP_EXIT_MOMENTUM.k * this.vMax;
    // rekord skoku jak `window.warp` gry (czyta go WarpNurt.update)
    this.warp = { state: 'idle', charge: 0, chargeTime: this.chargeTime, dir: { x: 1, y: 0 }, exitRamp: null, flybyFactor: 1, cruise: this.v0, speed: this.v0 };
    this._idle = { state: 'idle', charge: 0, chargeTime: this.chargeTime, dir: { x: 1, y: 0 }, exitRamp: null, flybyFactor: 1, cruise: 0, speed: 0 };
    this.slide = { active: false, speed: 0 };
    this._rampNew = false;
    this._sample = { speed: 0, phase: 'done', tb: 0 };
    this.shakeState = createWarpShakeState();
    this.shake = { mag: 0, time: 0, dur: 0 };
    this.shakeLog = [];
    this._shakeInput = { alive: true, jumping: false, hyper: false, charging: false, ramp: null };
    this._emit = (mag, dur) => {
      this.shake.mag = mag; this.shake.time = dur; this.shake.dur = dur;
      if (this.shakeLog.length < 64) this.shakeLog.push({ m: mag, d: dur, phase: this.G.phase, t: +this.G.phaseTime.toFixed(3) });
    };
    this._shakePx = { x: 0, y: 0 };
    this.squeeze = { main: 1, over: 1, keep: 1 };
    this.kickFlashSuppressed = 0;
    this.allowWaves = null;      // () → bool: fale refrakcji gry (scena 2, kilwater jednostek wyłączony)
    // lot przez prawdziwy świat (swiat.js): () → prędkość lotu sceny [j/s] — w skoku prędkość rekordu gry, rampa wyjścia
    // od prędkości tej chwili (gra: exitWarp — rampa od prędkości statku); null — prędkość napędu LINK.drive (etap 3)
    this.speedNow = null;
    this.vRef = null;
    // EFEKT ŁADOWANIA 7 (ksztalt.js: LADOWANIE — „wir iskier z gry” dla gracza): punkt skoku przed dziobem zbiera drobiny
    // po spirali jak u odlatujących jednostek (sparkRecipes.js: sparksDepartGather, oś createWarpDeparture gry — punkt skoku
    // 4 L przed dziobem); scena pisze stan co krok: on, x, y (środek kadłuba), angle, t (czas ładowania), k, build
    this.gather = { on: false, x: 0, y: 0, angle: 0, t: 0, k: 0, build: 0 };
    this._gatherD = null;
    this.flashFilter = null;     // (frame, camX, camY): filtr błysków klatki WarpNurt (scena 2)
    // PRZYLOT JAK U NPC: oś przylotu gracza z rampy wyjścia (pola jak oś przylotu NPC, które czytają receptury drobin)
    this.clock = 0;              // zegar efektu [s] (suma kroków klatki WarpNurt)
    this.arr = null;
    this._ship = null;
    this._arrPal = warpPalette('terran');
    this._arrStyle = warpSparkStyle(null);
    // wir odlotu stojący w 3D (wir3d.js) — siatkę do sceny i rozgrzewki dokłada scena; false — płaski wir gry
    this.vortex = new Vortex3D();
    this.wir3d = true;
    this.koniec = 'osiadanie';   // zakończenie kilwatera przy hamowaniu (ksztalt.js: KONCE) — pisze scena
  }

  /**
   * Raz, przy gotowym Core3D (po planetach — stałe światła sceny przed kompilacją): WarpNurt gry bez starego warpa.
   * opts.pools — większe pule efektów (BIG_POOLS; scena 2).
   */
  init(opts = {}) {
    const N = WarpNurt.init();
    const self = this;
    if (!N.initialized) throw new Error('WarpNurt: brak inicjalizacji');
    // Gra od etapu A wdrożenia (2026-12-08) ma w WarpNurt WŁASNY kilwater skoku gracza (KilwaterGracza: tafla, strugi, wir 3D,
    // drobiny; WarpPlayerFx bez fali i błysku kopu). Demo rysuje swój — kilwater gry wyłączony, WarpPlayerFx jak przed
    // wdrożeniem (inaczej w skoku gracza dwie tafle, dwa wiry, podwójne drobiny). `?graKilwater=1` — z nim (A/B).
    if (N.kilwater && !/[?&]graKilwater=1(?:&|$)/.test(location.search)) N.kilwater = null;
    if (opts.pools) this._bigPools(N, opts.pools);
    // stary warp poza zakresem dema: soczewka świata, smugi gwiazd, zgięcie tła, boki kadru — puste kroki
    N._commitWorldLens = NOOP;
    N._commitStars = NOOP;
    N._commitSky = NOOP;
    N._commitEdge = NOOP;
    // jeden obraz na zdarzenie: fale refrakcji gry zastępuje tafla Gemini (pierścień kopu, fala doganiająca); scena 2 przy
    // wyłączonym kilwaterze jednostek (sam wygląd z gry) — fale gry wracają (allowWaves)
    const commitWaves = N._commitWaves;
    N._commitWaves = function (camX, camY, zoom) {
      if (typeof self.allowWaves === 'function' && self.allowWaves()) return commitWaves.call(this, camX, camY, zoom);
      return undefined;
    };
    // błysk kopu gry (przy rufie, R · 0,5) mniejszy niż błysk Gemini (wokół statku) — w locie gry jedyny błysk to kop
    // efekt ładowania 7: drobiny zbierania gracza dopisane do klatki drobin WarpNurt tuż przed jej wysłaniem
    const commitSparks = N._commitSparks;
    N._commitSparks = function (camX, camY, zoom, view) {
      if (self.arr && self.on && this.frame && typeof this.frame.addSparks === 'function') self._arrivalSparks(this.frame, camX, camY);
      const g = self.gather;
      if (g.on && this.frame && typeof this.frame.addSparks === 'function') {
        const d = self._gatherD || (self._gatherD = createWarpDeparture({ x: g.x, y: g.y, angle: g.angle, hullLength: self.L, startTime: 0 }));
        d.x = g.x; d.y = g.y; d.angle = g.angle;
        d.dirX = Math.cos(g.angle); d.dirY = Math.sin(g.angle);
        d.cx = d.x + d.dirX * d.mouth;
        d.cy = d.y + d.dirY * d.mouth;
        sparksDepartGather(this.frame, d, g.t, g.k, g.build, camX, camY, 17, warpSparkStyle(d));
      }
      // wir 3D: rekordy wiru gry (gracz i jednostki) → wir stojący, wyjęte z klatki drobin gry
      const V = self.vortex;
      V.begin();
      const P = this.frame && this.frame.sparks;
      if (self.wir3d && P) {
        for (let i = 0; i < P.count; i++) {
          const r = P.items[i];
          if (!isGameVortexRecord(r) || !V.fromGameRecord(r, zoom)) continue;
          const last = P.count - 1;
          P.items[i] = P.items[last];
          P.items[last] = r;
          P.count = last;
          i--;
        }
      }
      const vw = view || this._viewParams(zoom);
      V.commit(camX, camY, zoom, vw.bufW, vw.bufH);
      return commitSparks.call(this, camX, camY, zoom, view);
    };
    const commitSprites = N._commitSprites;
    N._commitSprites = function (camX, camY, zoom) {
      if (self.on && this.player && this.player.mode === 'warp' && this.frame.flashes.count > 0) {
        self.kickFlashSuppressed++;
        this.frame.flashes.count = 0;
      }
      // przylot jak u NPC: stan osi tej klatki (miejsce zatrzymania, siła zwiastuna) i poświata punktu zbierania
      if (self.arr && self.on) self._arrivalUpdate(this.frame, camX, camY);
      // wir odlotu gracza: rdzeń punktu skoku jaśnieje jak u odlatujących NPC (arrivals.js: poświata punktu skoku)
      const g = self.gather;
      if (g.on && g.k > 0.002 && self._gatherD) {
        const d = self._gatherD;
        const pulse = 0.85 + 0.15 * Math.sin(self.clock * (8 + 22 * g.build) + 2.3);
        this.frame.addFlash(d.cx - camX, d.cy - camY, self.L * (0.08 + 0.18 * g.build), (0.35 + 1.6 * g.build * g.build) * pulse * (g.k / Math.max(1e-3, g.build)),
          self._arrPal, true);
      }
      if (typeof self.flashFilter === 'function') self.flashFilter(this.frame, camX, camY);   // scena 2: błyski kopu odlotu NPC
      return commitSprites.call(this, camX, camY, zoom);
    };
    return this;
  }

  /** Większe pule WarpNurt: klatka, duszki, drobiny (stare siatki z sceny — rozgrzewka gry bierze nowe, `this.*` w chwili wpisu). */
  _bigPools(N, P) {
    N.frame = new WarpFrame({ ...WARP_FRAME_CAPS, ...P.frame });
    const oldGlow = N.glow;
    N.glow = new GlowSprites(P.glow);
    N.glow.mesh.layers.set(0);
    Core3D.scene.add(N.glow.mesh);
    if (oldGlow) Core3D.scene.remove(oldGlow.mesh);
    const oldSparks = N.sparks;
    N.sparks = new WarpSparks(P.sparks);
    if (oldSparks) N.sparks.setPerRecord(oldSparks.K);
    Core3D.scene.add(N.sparks.mesh);
    if (oldSparks) Core3D.scene.remove(oldSparks.mesh);
    this.pools = P;
  }

  setOn(on) {
    this.on = !!on;
    this.G.game = this.on ? this : null;
    if (!this.on) { this.warp.state = 'idle'; this.warp.exitRamp = null; this.slide.active = false; this.shake.time = 0; }
  }

  // ── interfejs dla automatu Gemini (gemini.js: state.game) ──
  /** Początek fazy EXIT: rampa wyjścia gry z prędkości skoku; zwraca czas do hamowania rampy [s]. */
  onExit() {
    const f = this.G.forward;
    const v0 = typeof this.speedNow === 'function' ? Math.max(1, this.speedNow()) : this.v0;
    this.vRef = typeof this.speedNow === 'function' ? v0 : null;
    this.warp.exitRamp = createWarpExitRamp({ v0, hullLength: this.L, dirX: f.x, dirY: f.y, vEnd: Math.min(v0, this.vEnd) });
    this.slide.active = false;
    this._rampNew = true;
    this._planArrival(this.warp.exitRamp);
    return this.warp.exitRamp.tBrake;
  }

  /**
   * Oś przylotu gracza z rampy wyjścia (pola jak oś przylotu NPC — planWarpArrivalAxis — które czytają receptury drobin):
   * zwiastun od początku wyjścia, „pojawienie się” (ślad wlotu) = koniec zwolnienia, hamowanie = hamowanie rampy, prędkość
   * wlotu = wlot rampy. Czasy w zegarze efektu ustala pierwsza klatka po wyjściu (wiek rampy = t − t0).
   */
  _planArrival(r) {
    const f = this.G.forward;
    this.arr = {
      pending: true, t0: 0, tAppear: 0, tBrake: 0, tHalt: 0, herald: 0,
      hullLength: this.L, hullWidth: this.W, sizeScale: warpSizeScale(this.L),
      dirX: f.x, dirY: f.y, angle: Math.atan2(f.y, f.x), v0: r.vArr, pirate: false,
      sx: NaN, sy: NaN, x0: NaN, y0: NaN, bx: NaN, by: NaN,
      ramp: { v0: r.v0, vArr: r.vArr, vEnd: r.vEnd, slow: r.slow, tSlowEnd: r.tSlowEnd, tBrake: r.tBrake, tHalt: r.tHalt, brake: r.brake }
    };
  }

  /** Stan osi przylotu w tej klatce (przed duszkami): miejsce zatrzymania, siła zwiastuna, poświata punktu zbierania. */
  _arrivalUpdate(frame, camX, camY) {
    const A = this.arr;
    const r = this.warp.exitRamp;
    const t = this.clock;
    const ship = this._ship;
    if (!ship) return;
    if (A.pending) {
      if (!r) { this.arr = null; return; }
      A.t0 = t - r.age;
      A.tAppear = A.t0 + A.ramp.tSlowEnd;
      A.tBrake = A.t0 + A.ramp.tBrake;
      A.tHalt = A.t0 + A.ramp.tHalt;
      A.pending = false;
    }
    // miejsce zatrzymania (koniec hamowania, środek kadłuba): do hamowania przewidywane z pozy statku tej klatki i drogi
    // rampy, która została (krok sceny całkuje prędkość rampy — przewidywanie poprawia się samo), od hamowania stoi
    if (t < A.tBrake || !Number.isFinite(A.sx)) {
      const rem = rampRemaining(A.ramp, t - A.t0);
      A.sx = ship.x + A.dirX * rem;
      A.sy = ship.y + A.dirY * rem;
    }
    // zwiastun: narasta od początku wyjścia (smoothstep jak oś NPC, pełny po LINK.heraldRise s), po hamowaniu gaśnie (τ 0,12 s)
    const u = clamp01((t - A.t0) / Math.max(0.05, Math.min(LINK.heraldRise, 0.9 * (A.tBrake - A.t0))));
    A.herald = u * u * (3 - 2 * u) * (t < A.tBrake ? 1 : Math.exp(-(t - A.tBrake) / 0.12));
    if (A.herald > 0.002 && t < A.tBrake + 0.6) {
      // poświata punktu zbierania w miejscu zatrzymania (arrivals.js: zwiastun 'thread')
      const pulse = 0.85 + 0.15 * Math.sin(t * 17 + 1.7);
      const k = (0.4 + 1.4 * A.herald * A.herald) * pulse;
      frame.addFlash(A.sx - camX, A.sy - camY, this.L * (0.08 + 0.12 * A.herald), k, this._arrPal, true);
    }
  }

  /** Drobiny przylotu (receptury NPC): nić zwiastuna, ślad wlotu, snop hamowania. */
  _arrivalSparks(frame, camX, camY) {
    const A = this.arr;
    const ship = this._ship;
    if (A.pending || !ship || !Number.isFinite(A.sx)) return;
    const t = this.clock;
    const st = this._arrStyle;
    if (A.herald > 0.002 && t < A.tBrake + 0.6) sparksArrivalHerald(frame, A, t, A.herald * LINK.heraldGain, camX, camY, 11, st);
    if (t >= A.tAppear) {
      const V = A.ramp.vArr;
      if (!Number.isFinite(A.x0)) {
        // punkt „pojawienia się” (koniec zwolnienia) cofnięty o drogę od niego do tej klatki
        const back = V * (t - A.tAppear);
        A.x0 = ship.x - A.dirX * back;
        A.y0 = ship.y - A.dirY * back;
      }
      const dist = V * (A.ramp.tBrake - A.ramp.tSlowEnd);
      sparksArrivalTrail(frame, A, t, A.x0, A.y0, V, dist, dist, 1, camX, camY, 11 + 7919, st);
    }
    if (t >= A.tBrake) {
      if (!Number.isFinite(A.bx)) { A.bx = A.sx + A.dirX * this.L * 0.5; A.by = A.sy + A.dirY * this.L * 0.5; }
      sparksArrivalBrake(frame, A, t, A.bx, A.by, 1, camX, camY, 11 + 2 * 7919, st);
    }
    if (t > A.tBrake + 1.3) this.arr = null;   // po najdłuższym życiu drobin śladu i snopu
  }
  /** Prędkość obecna [j/s]: rampa, ślizg, skok. */
  speed() {
    const r = this.warp.exitRamp;
    if (r && r.active) return sampleWarpExitRamp(r, r.age, this._sample).speed;
    if (this.slide.active) return this.slide.speed;
    const G = this.G;
    if (G.phase === PHASE.BURST || G.phase === PHASE.CRUISE) return typeof this.speedNow === 'function' ? this.speedNow() : this.v0;
    return 0;
  }
  /** Prędkość dla strug i przepływu Gemini (warpSpeed 0…1): prędkość rampy / ślizgu ÷ prędkość skoku, nie mniej niż dryf wzoru. */
  speedFrac() {
    return Math.max(0.02, this.speed() / (this.vRef || this.v0));
  }

  /** Krok gry po kroku automatu Gemini (scena: stepSim): rekord skoku, rampa, ślizg, wstrząsy. */
  step(dt) {
    const G = this.G;
    const w = this.warp;
    if (!this.on) return;
    const ph = G.phase;
    if (ph === PHASE.CHARGE) {
      w.state = 'charging';
      w.charge = Math.min(this.chargeTime, G.phaseTime);
      w.exitRamp = null;
      this.slide.active = false;
    } else if (ph === PHASE.BURST || ph === PHASE.CRUISE) {
      w.state = 'active';
      w.charge = this.chargeTime;
      w.exitRamp = null;
    } else {
      w.state = 'idle';
      const r = w.exitRamp;
      if (r && r.active) {
        if (this._rampNew) this._rampNew = false;     // krok, w którym rampa powstała: wiek 0 (jak faza EXIT)
        else r.age += dt;
        if (r.age >= r.tHalt) {
          r.active = false;
          const s = sampleWarpExitRamp(r, r.age, this._sample).speed;
          if (s > 1) { this.slide.active = true; this.slide.speed = s; }
        }
      } else if (this.slide.active) {
        this.slide.speed = Math.max(this.vMax, this.slide.speed - this.decel * dt);
        if (this.slide.speed <= this.vMax + 1) this.slide.active = false;
      }
    }
    w.dir.x = G.forward.x;
    w.dir.y = G.forward.y;
    w.speed = this.speed();
    // wstrząsy skoku gracza (gra: po automacie warpa, czas gry)
    const inp = this._shakeInput;
    inp.jumping = w.state === 'active';
    inp.charging = w.state === 'charging';
    inp.ramp = w.exitRamp;
    stepWarpShakes(this.shakeState, inp, dt, this._emit);
    if (this.shake.time > 0) this.shake.time = Math.max(0, this.shake.time - dt);
    // ścieśnienie kilwateru (zalążek ze smugi kopu, zwinięcie w wyjściu, fala doganiająca z osi)
    const M = LINK.squeeze;
    let main = 1, over = 1, keep = 1;
    if (ph === PHASE.BURST) main = 1 + (M - 1) * (1 - smooth01(G.phaseTime / LINK.openTime));
    else if (ph === PHASE.EXIT) main = 1 + (M - 1) * smooth01(G.phaseTime / G.phaseDuration);
    else if (ph === PHASE.BRAKE && this.koniec === 'osiadanie') {
      // zakończenie „Osiadanie” (ksztalt.js: settleState — scena.js): klin nie gaśnie z zatrzaskiem smugi gry, fala
      // doganiająca nie rusza; ścieśnienie ramion, jasność i koniec śladu pisze scena
      main = M;
    } else if (ph === PHASE.BRAKE) {
      main = M;
      over = 1 + (M - 1) * (1 - smooth01(G.phaseTime / LINK.overOpen));
      // zwinięty klin („smuga”) gaśnie razem z zatrzaskiem smugi gry w kadłub (warpSW.js: warpSWBrake — snap =
      // min(brakeSnapMax, czas hamowania rampy)) — jeden obraz smugi, nie dwa
      const r = w.exitRamp;
      const snap = Math.max(0.03, Math.min(WARP_SW.brakeSnapMax, r && r.brake > 0 ? r.brake : WARP_SW.brakeSnapMax));
      keep = 1 - smooth01(G.phaseTime / snap);
    }
    this.squeeze.main = main;
    this.squeeze.over = over;
    this.squeeze.keep = keep;
  }

  /** Przesunięcie kamery od wstrząsu gry [px ekranu] w chwili `timeSec` (obraz wstrząsu z cameraRig.js gry). */
  shakeOffset(timeSec, out) {
    const s = this.shake;
    const mag = this.on && s.dur > 0 ? s.mag * Math.max(0, s.time / s.dur) : 0;
    out.x = 0; out.y = 0;
    if (!(mag > 0)) return out;
    const amp = cameraShakeAmplitudePx(mag, 0, cameraRigTune, 0);
    if (amp > 0) sampleCameraShakePx(amp, timeSec, cameraRigTune, out);
    return out;
  }

  /** Klatka efektów skoku gry (raz na klatkę renderu, przed Core3D.render): WarpNurt ze stanem skoku dema. */
  frame(dt, cam, ship, trafficTime) {
    this.clock += Math.max(0, Math.min(0.1, Number(dt) || 0));   // jak zegar WarpNurt (dt ≤ 0,1 s)
    this._ship = ship;
    WarpNurt.update({
      dt, cam, camFollow: true, ship, warp: this.on ? this.warp : this._idle, hyper: null,
      lensAllowed: true, lensPhase: null, trafficTime
    });
  }
}
