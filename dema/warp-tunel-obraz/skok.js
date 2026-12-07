// dema/warp-tunel-obraz/skok.js
//
// AUTOMAT SKOKU ATLASA dema „Tunel wg obrazów” — prosty, własny, na funkcjach GRY (src/game/warpDrive.js, napędy
// src/data/driveModes.js, tabela lotu src/data/shipFlightSpecs.js): ładowanie (WARP_DRIVE.chargeTime) → kop (plan prędkości
// planWarpCruise jak planPlayerWarp w index.html) → lot ze zwolnieniem przy ciałach (warpFlybyFactor × warpSpeedFactor
// z podłogą WARP_SLOW_FLOOR, wejście `entry` 0,9 s, gonienie 6 / s) → automat wyjścia (droga rampy + ślizgu jak
// playerWarpExitPlan) → rampa wyjścia z pędem (createWarpExitRamp, vEnd = k × prędkość bojowa) → ślizg do prędkości bojowej.
// Krok stały (60 Hz — PHYS_HZ gry), bez alokacji w kroku. Pozycja w osiach gry (y w dół), double.
//
// Trasa dema (budujTrase): punkt skoku, kurs na ekranie, mijana planeta (Neptun — okno) i planeta celu (Jowisz — przed
// dziobem po wyjściu). Planety stoją tam, gdzie poda trasa (obiekty danych planet gry z polami x, y).

import {
  planWarpCruise, warpTripTuneFor, warpFlybyFactor, warpSpeedFactor, warpExitRampDistance, createWarpExitRamp,
  sampleWarpExitRamp, WARP_FLYBY_DEFAULTS, WARP_SLOW_FLOOR, WARP_EXIT_MOMENTUM
} from '../../src/game/warpDrive.js';
import { WARP_DRIVES, WARP_DRIVE } from '../../src/data/driveModes.js';
import { playerFlightSpec } from '../../src/data/shipFlightSpecs.js';

/** Długość kadłuba Atlasa z modelu Blendera (assets/ships3d/atlas.glb: x −841…857) [j.]. */
export const ATLAS_HULL_LENGTH = 1700;
/** Promień rysowanej kuli planety bez ringu = r · 4,5 (planet3d.assets.js: PLANET_SIZE_MULTIPLIER; gra: warpBodyRadius). */
export const PLANET_SIZE_MUL = 4.5;
/** Promień świata planety z ringiem (src/3d/ringScale.js: RING_PLANET_WORLD_RADII.jupiter). */
export const JUPITER_WORLD_R = 48000;
/** Planeta celu dema: Saturn (systemMap: r 3700 → kula 16 650 j.; bez ringu „Halo” — tarcza na ekranie = promień kuli). */
export const TARGET_ID = 'saturn';
export const TARGET_R = 3700 * 4.5;

export const SKOK = Object.freeze({
  dt: 1 / 60,
  entry: 0.9,          // warp.entryDuration gry
  lag: 6,              // gonienie prędkości [1/s] (gra: clamp(6 · dt))
  planDt: 1 / 30       // krok planu prędkości (planPlayerWarp)
});

export const FAZA = Object.freeze({ IDLE: 'idle', CHARGE: 'charge', FLIGHT: 'flight', EXIT: 'exit', SLIDE: 'slide', AFTER: 'after' });

const _ramp = { speed: 0, phase: 'done', tb: 0 };

export class SkokAtlasa {
  constructor({ hullLength = ATLAS_HULL_LENGTH, driveId = 'warp_mk2' } = {}) {
    this.L = hullLength;
    const spec = playerFlightSpec('atlas');
    this.vCombat = Number(spec?.maxSpeed) || 507;     // prędkość bojowa (tabela lotu Atlasa)
    this.decel = Number(spec?.decel) || 200;           // hamowanie ślizgu (gra: driveState.brakeAccel Atlasa = 200)
    this.momentumK = WARP_EXIT_MOMENTUM.k;
    this.driveId = WARP_DRIVES[driveId] ? driveId : 'warp_mk2';
    this.flyby = WARP_FLYBY_DEFAULTS;
    this.floor = WARP_SLOW_FLOOR;
    this.route = null;
    this.bodies = [];            // ciała zwolnienia w osiach gry: { x, y, r, reach }
    this.planBodies = [];        // te same względem punktu skoku: { along, lateral, r, reach }
    this.t = 0;
    this.x = 0; this.y = 0; this.dirX = 1; this.dirY = 0;
    this.speed = 0;
    this.faza = FAZA.IDLE;
    this.charge = 0;
    this.entry = 0;
    this.entryBase = 0;
    this.cruise = 0;
    this.flybyFactor = 1;
    this.tKick = NaN; this.tExit = NaN; this.tBrake = NaN; this.tHalt = NaN; this.tStop = NaN;
    this.ramp = null;
    this.vEnd = 0;
    this.plan = null;
    this.endX = NaN; this.endY = NaN;
    this.travelled = 0;
  }

  /** Napęd Mk I / II / III (id z WARP_DRIVES) — od następnego skoku. */
  setDrive(id) { if (WARP_DRIVES[id]) this.driveId = id; }
  get driveSpeed() { return WARP_DRIVES[this.driveId].speed; }

  /** Parametry zwolnienia przy ciałach (domyślnie gry) i podłoga łącznego zwolnienia — wariant „głębsze zwolnienie”. */
  setFlyby(params = WARP_FLYBY_DEFAULTS, floor = WARP_SLOW_FLOOR) { this.flyby = params; this.floor = floor; }

  /** Trasa: { x0, y0, dirX, dirY, dist, bodies: [{ x, y, r, reach }] } (punkt końca ślizgu = start + kurs · dist). */
  setRoute(route) {
    this.route = route;
    this.bodies.length = 0;
    for (const b of route.bodies || []) this.bodies.push({ x: b.x, y: b.y, r: b.r, reach: b.reach || 0 });
    this.reset();
  }

  /** Statek w punkcie skoku, lot z prędkością bojową, przed ładowaniem. */
  reset() {
    const r = this.route;
    this.t = 0;
    this.x = r ? r.x0 : 0;
    this.y = r ? r.y0 : 0;
    this.dirX = r ? r.dirX : 1;
    this.dirY = r ? r.dirY : 0;
    this.endX = r ? r.x0 + r.dirX * r.dist : NaN;
    this.endY = r ? r.y0 + r.dirY * r.dist : NaN;
    this.speed = this.vCombat;
    this.faza = FAZA.IDLE;
    this.charge = 0;
    this.entry = 0;
    this.flybyFactor = 1;
    this.tKick = NaN; this.tExit = NaN; this.tBrake = NaN; this.tHalt = NaN; this.tStop = NaN;
    this.ramp = null;
    this.plan = null;
    this.travelled = 0;
  }

  /** Ładowanie skoku (tylko z bezczynności). */
  jump() {
    if (this.faza !== FAZA.IDLE && this.faza !== FAZA.AFTER) return false;
    this.faza = FAZA.CHARGE;
    this.charge = 0;
    return true;
  }

  /** Droga od decyzji o wyjściu do końca ślizgu przy prędkości v (gra: playerWarpExitPlan(v).total). */
  exitDistance(v) {
    const vEnd = this.momentumK > 0 ? Math.min(Math.max(0, v), this.momentumK * this.vCombat) : 0;
    const ramp = warpExitRampDistance(v, this.L, vEnd);
    const slide = vEnd > this.vCombat ? (vEnd * vEnd - this.vCombat * this.vCombat) / (2 * this.decel) : 0;
    return ramp + slide;
  }

  /** Do końca trasy wzdłuż kursu [j.]. */
  get distLeft() { return (this.endX - this.x) * this.dirX + (this.endY - this.y) * this.dirY; }

  /** Szacunek: s do początku wyjścia (lot); 0 po wyjściu, Infinity przed kopem. */
  get exitIn() {
    if (this.faza === FAZA.FLIGHT) return Math.max(0, (this.distLeft - this.exitDistance(this.speed)) / Math.max(1, this.speed));
    if (this.faza === FAZA.IDLE || this.faza === FAZA.CHARGE) return Infinity;
    return 0;
  }

  _engage() {
    const r = this.route;
    this.planBodies.length = 0;
    for (const b of this.bodies) {
      const ox = b.x - this.x;
      const oy = b.y - this.y;
      this.planBodies.push({ along: ox * this.dirX + oy * this.dirY, lateral: oy * this.dirX - ox * this.dirY, r: b.r, reach: b.reach });
    }
    const dist = Math.max(0, this.distLeft);
    const planIn = {
      dist, v0: this.speed, hullLength: this.L, bodies: this.planBodies, entry: SKOK.entry, lag: SKOK.lag, dt: SKOK.planDt,
      flyby: this.flyby, floor: this.floor
    };
    const plan = planWarpCruise(planIn, warpTripTuneFor(this.driveSpeed));
    this.plan = plan;
    this.cruise = plan.speed;
    this.entry = 0;
    this.entryBase = this.speed;
    this.flybyFactor = 1;
    this.faza = FAZA.FLIGHT;
    this.tKick = this.t;
    void r;
  }

  _exit() {
    const v0 = this.speed;
    this.vEnd = this.momentumK > 0 ? Math.min(v0, this.momentumK * this.vCombat) : 0;
    this.ramp = createWarpExitRamp({ v0, hullLength: this.L, dirX: this.dirX, dirY: this.dirY, vEnd: this.vEnd, startTime: this.t });
    this.faza = FAZA.EXIT;
    this.tExit = this.t;
    this.tBrake = this.t + this.ramp.tBrake;
    this.tHalt = this.t + this.ramp.tHalt;
  }

  /** Krok fizyki (stały dt). */
  step(dt = SKOK.dt) {
    this.t += dt;
    switch (this.faza) {
      case FAZA.IDLE:
      case FAZA.AFTER:
        this.speed = this.vCombat;
        break;
      case FAZA.CHARGE:
        this.speed = this.vCombat;
        this.charge += dt;
        if (this.charge >= WARP_DRIVE.chargeTime) this._engage();
        break;
      case FAZA.FLIGHT: {
        this.entry = Math.min(1, this.entry + dt / SKOK.entry);
        const e = this.entry * this.entry * (3 - 2 * this.entry);
        this.flybyFactor = warpFlybyFactor(this.x, this.y, this.dirX, this.dirY, this.bodies, this.bodies.length, this.flyby);
        const vmax = this.cruise * warpSpeedFactor(1, this.flybyFactor, this.floor);
        const vs = Math.min(this.entryBase, vmax);
        const target = vs + (vmax - vs) * e;
        this.speed += (target - this.speed) * Math.min(1, SKOK.lag * dt);
        break;
      }
      case FAZA.EXIT: {
        const r = this.ramp;
        r.age += dt;
        const s = sampleWarpExitRamp(r, r.age, _ramp);
        this.speed = s.speed;
        if (s.phase === 'done') {
          r.active = false;
          this.faza = this.speed > this.vCombat + 1 ? FAZA.SLIDE : FAZA.AFTER;
          if (this.faza === FAZA.AFTER) this.tStop = this.t;
        }
        break;
      }
      case FAZA.SLIDE:
        this.speed = Math.max(this.vCombat, this.speed - this.decel * dt);
        if (this.speed <= this.vCombat + 1e-6) { this.faza = FAZA.AFTER; this.tStop = this.t; }
        break;
      default:
        break;
    }
    this.x += this.dirX * this.speed * dt;
    this.y += this.dirY * this.speed * dt;
    this.travelled += this.speed * dt;
    // automat wyjścia przy punkcie trasy (gra: stepWarpCourse — warpCourseExitDue z drogą rampy i ślizgu)
    if (this.faza === FAZA.FLIGHT && this.route && this.distLeft <= this.exitDistance(this.speed)) this._exit();
  }
}

// ---------------------------------------------------------------------------
// Trasa dema
// ---------------------------------------------------------------------------

/** Kierunki kursu na ekranie (osie gry, y w dół; kadr bez obrotu). */
export const KURSY = Object.freeze({
  gora: Object.freeze({ label: '↑', x: 0, y: -1 }),
  skos: Object.freeze({ label: '↗', x: Math.SQRT1_2, y: -Math.SQRT1_2 }),
  prawo: Object.freeze({ label: '→', x: 1, y: 0 }),
  skosDol: Object.freeze({ label: '↘', x: Math.SQRT1_2, y: Math.SQRT1_2 }),
  dol: Object.freeze({ label: '↓', x: 0, y: 1 })
});

/** Słońce gry (jak w grze: środek świata, promień SYSTEM_MAP_CONSTANTS.sunRadius). */
export const SLONCE = Object.freeze({ x: 6_000_000, y: 6_000_000, r: 200000 });

export const TRASA = Object.freeze({
  srodek: Object.freeze({ x: 7_650_000, y: 7_350_000 }),   // środek trasy (~2,1 mln j. od Słońca — strefa Jowisza)
  dist: 900000,          // [j.] od punktu skoku do końca ślizgu
  flyAlong: 300000,      // [j.] mijana planeta od punktu skoku
  flyClear: 3800,        // [j.] odstęp kursu od brzegu tarczy mijanej planety (w stronę dołu ekranu)
  neptuneR: 2000,        // promień gry Neptuna (systemMap: r) — kula 9000 j.
  jupGap: 5200,          // [j. ekranu] brzeg tarczy planety celu od statku w chwili przylotu …
  jupTurn: 38            // [°] … w kierunku kursu obróconym o tyle (na stronę dalszą od Słońca; wzór: planeta przed dziobem, z boku)
});

/**
 * Droga od zdarzenia przylotu (początek hamowania rampy) do końca ślizgu [j.]: hamowanie WARP_RUSH.brakeDist × L do
 * k × prędkość bojowa, potem ślizg do prędkości bojowej (gra: playerWarpExitPlan). Wyjście z dowolnej prędkości skoku
 * (≫ k × prędkość bojowa) ma tę drogę stałą.
 */
export function tearToEnd(L = ATLAS_HULL_LENGTH) {
  const spec = playerFlightSpec('atlas');
  const vC = Number(spec?.maxSpeed) || 507;
  const dec = Number(spec?.decel) || 200;
  const vE = WARP_EXIT_MOMENTUM.k * vC;
  return 0.9 * L + (vE * vE - vC * vC) / (2 * dec);
}

/**
 * Miejsce planety celu: brzeg tarczy `jupGap` od statku w chwili przylotu, w kierunku kursu na ekranie obróconym
 * o ±`jupTurn` — na stronę dalszą od Słońca (`sun`: { x, y }), żeby planeta nie rzucała cienia na kadłub.
 * tilt — pochylenie kamery (kula na ekranie = koło promienia kuli; planeta z ringiem „Halo” — R · cos tilt).
 */
export function placeTarget(route, tilt, sun = SLONCE, out = { x: 0, y: 0 }, T = TRASA) {
  const c = Math.cos(tilt);
  const rS = route.target && route.target.rWorld === JUPITER_WORLD_R ? JUPITER_WORLD_R * (tilt > 0 ? c : 1) : TARGET_R;
  const tx = route.x0 + route.dirX * (route.dist - tearToEnd());
  const ty = route.y0 + route.dirY * (route.dist - tearToEnd());
  // kurs w osiach ekranu (y w dół): (dirX, dirY · cos); obrót ku górze ekranu = przeciwnie do ruchu wskazówek
  let sx = route.dirX;
  let sy = route.dirY * c;
  const l = Math.sqrt(sx * sx + sy * sy) || 1;
  sx /= l; sy /= l;
  const D = rS + T.jupGap;
  // kierunek do Słońca od punktu przylotu (osie ekranu)
  let ux = sun.x - tx;
  let uy = (sun.y - ty) * c;
  const ul = Math.sqrt(ux * ux + uy * uy) || 1;
  ux /= ul; uy /= ul;
  let best = -Infinity;
  for (const sg of [-1, 1]) {
    const a = sg * T.jupTurn * Math.PI / 180;
    const nx = sx * Math.cos(a) - sy * Math.sin(a);
    const ny = sx * Math.sin(a) + sy * Math.cos(a);
    const score = -(nx * ux + ny * uy);    // dalej od Słońca = lepiej
    if (score > best) { best = score; out.x = tx + nx * D; out.y = ty + ny * D / Math.max(0.2, c); }
  }
  return out;
}

/**
 * Bok kursu „w stronę dołu ekranu” (osie gry): prostopadła do kursu z y > 0; kurs pionowy — w prawo.
 * Wynik w `out` (x, y), znak względem lewej normalnej gry (dirY, −dirX) w `out.sign`.
 */
export function bokKursu(dirX, dirY, out = { x: 0, y: 0 }) {
  let px = -dirY;
  let py = dirX;
  if (py < -1e-9 || (Math.abs(py) <= 1e-9 && px < 0)) { px = -px; py = -py; }
  out.x = px; out.y = py;
  return out;
}

/**
 * Trasa dema: { x0, y0, dirX, dirY, dist, bodies (zwolnienie), fly (mijana planeta: { id, x, y, r, rDisp }),
 * target (planeta celu: { id, x, y, rWorld }) }. kurs — klucz KURSY, rodzaj — 'planeta' | 'proznia'.
 * W próżni planety stoją daleko od trasy (poza kadrem przez cały skok).
 */
export function budujTrase(kurs = 'skos', rodzaj = 'planeta', T = TRASA) {
  const k = KURSY[kurs] || KURSY.skos;
  const dx = k.x;
  const dy = k.y;
  const side = bokKursu(dx, dy);
  const x0 = T.srodek.x - dx * T.dist * 0.5;
  const y0 = T.srodek.y - dy * T.dist * 0.5;
  const ex = x0 + dx * T.dist;
  const ey = y0 + dy * T.dist;
  const rFly = T.neptuneR * PLANET_SIZE_MUL;
  const lat = rFly + T.flyClear;
  const fly = {
    id: 'neptune', r: rFly, rDisp: rFly,
    x: x0 + dx * T.flyAlong + side.x * lat,
    y: y0 + dy * T.flyAlong + side.y * lat
  };
  // planeta celu przed dziobem po wyjściu (miejsce zależy od pochylenia kamery — placeTarget; tu dla kamery pochylonej 40°)
  const target = { id: TARGET_ID, rWorld: TARGET_R, x: 0, y: 0 };
  void ex; void ey;
  if (rodzaj === 'proznia') {
    // daleko od kursu (poza kadrem i bez zwolnienia: rozmiar z kursu < minSize)
    fly.x = T.srodek.x + side.x * 900000; fly.y = T.srodek.y + side.y * 900000;
    target.x = T.srodek.x - side.x * 1200000; target.y = T.srodek.y - side.y * 1200000;
  }
  const route = {
    kurs, rodzaj, x0, y0, dirX: dx, dirY: dy, dist: T.dist,
    bodies: rodzaj === 'proznia' ? [] : [{ x: fly.x, y: fly.y, r: fly.r, reach: 0 }],
    fly, target
  };
  if (rodzaj !== 'proznia') placeTarget(route, 40 * Math.PI / 180, SLONCE, target, T);
  return route;
}

// ---------------------------------------------------------------------------
// Pomiar: ile sekund mijana planeta jest w kadrze
// ---------------------------------------------------------------------------

/**
 * Symulacja skoku po trasie (bez obrazu): czas [s], przez który tarcza mijanej planety (koło promienia rDisp na ekranie)
 * dotyka kadru kamery prowadzonej za statkiem. view: { w, h } [px], zoom [px / j.], tilt [rad].
 * Zwraca { inFrame, minSpeed, cruise, kickToFly, total }.
 */
export function czasPlanetyWKadrze(route, { driveId = 'warp_mk2', w = 1920, h = 1080, zoom = 0.14, tilt = 40 * Math.PI / 180,
  flyby = WARP_FLYBY_DEFAULTS, floor = WARP_SLOW_FLOOR } = {}) {
  const s = new SkokAtlasa({ driveId });
  s.setFlyby(flyby, floor);
  s.setRoute(route);
  s.jump();
  const halfW = w / 2 / zoom;
  const halfH = h / 2 / zoom;
  const cosT = Math.cos(tilt);
  const fly = route.fly;
  let inFrame = 0;
  let minSpeed = Infinity;
  let first = NaN;
  let total = 0;
  for (let i = 0; i < 60 * 90 && s.faza !== FAZA.AFTER; i++) {
    s.step(SKOK.dt);
    total += SKOK.dt;
    const ox = Math.max(0, Math.abs(fly.x - s.x) - halfW);
    const oy = Math.max(0, Math.abs((fly.y - s.y) * cosT) - halfH);
    if (Math.sqrt(ox * ox + oy * oy) < fly.rDisp) {
      inFrame += SKOK.dt;
      if (!(first >= 0)) first = s.t - s.tKick;
      if (s.speed < minSpeed) minSpeed = s.speed;
    }
  }
  return { inFrame, minSpeed: Number.isFinite(minSpeed) ? minSpeed : NaN, cruise: s.cruise, kickToFly: first, total };
}
