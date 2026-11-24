// ============================================================
// Przejścia strefy międzygwiezdnej — DEMO efektów (dema/przejscia-strefy.html), do oceny przed wpięciem w grę.
//
// Co jest czym:
//   • EFEKTY — moduły do gry: src/3d/zoneFx/ (`zoneFxLook` — oś czasu z stanu przejścia, `ZoneFxOverlay` — nakładka
//     TSL i refrakcja, `drawZoneLoading` — ekran ładowania). Demo tylko podaje im stan przejścia i widok.
//   • STEROWNIK — ./przejscia-strefy-sterownik.js: stan płaski { kind, phase, u, t, seed, cover, dirX, dirY, tintR,
//     tintG, tintB, reload, p6, p7 } jak automat gry; `cover` liczy sterownik funkcją efektu z rejestru, scena
//     przełącza się TYLKO w `hold` (hak `onHold`), gdy `cover` = 1. Napisy (nazwa celu…) trzyma strona (`D.texts`).
//   • STREFA — moduły dema mapy gwiezdnej (obraz, floty) + moduł danych sektora; kamera lotu jak w demie mapy,
//     × `look.zoomMul`, z udziałem celu `look.focus`.
//   • UKŁAD / BITWA — scena zastępcza (./przejscia-strefy-uklad.js) i jej ruch (`stageFrame`): udaje skok gracza gry.
//   • POST dema: pass sceny (strefa albo scena zastępcza — podmiana `scene` passa) → refrakcja (`fx.distortNode`)
//     → bloom gry → ACES gry → sRGB. W grze: nakładka w scenie Core3D, refrakcja przez warstwę DIST.
// Losowość: ziarna przejść z `fxRandom`; reszta deterministyczna (harness: scripts/webgpu/przejscia-demo.mjs).
// ============================================================
import * as THREE from 'three/webgpu';
import { abs, max, nodeObject, pass, screenUV, texture, vec2, vec3, vec4 } from 'three/tsl';
import {
  generateSector, createFleets, stepFleets, advanceFleets, createShip, stepShip, createExploration, jumpPointPosition,
  zoneExitFromWorld, turnRateAt, EXPLORE, FLEET_MODE, JUMP_CORNERS, STAR_CLASSES, starColorRgb, SECTOR_FLIGHT, ZONE,
  PLANET_TYPE_LABELS
} from '../src/game/sector/index.js';
import { FACTIONS } from '../src/data/factions.js';
import { fxRandom } from '../src/3d/fx/fxRandom.js';
import { acesGry, linearDoSrgb } from '../src/3d/tsl/kolorGry.js';
import { BloomGry } from '../src/3d/tsl/postGry.js';
import { BLOOM_DEFAULTS } from '../src/3d/bloomConfig.js';
import { StarMapImage, STAR_SIZE } from './mapa-gwiezdna-obraz.js';
import { FleetImage, TRAIL } from './mapa-gwiezdna-floty.js';
import {
  ZoneFxOverlay, zoneFxLook, newZoneFxLook, ZONE_FX_TIMING, ZONE_FX_ZOOM, drawZoneLoading, ZoneLoadingLook
} from '../src/3d/zoneFx/index.js';
import { TransitionDriver } from './przejscia-strefy-sterownik.js';
import { SystemStage } from './przejscia-strefy-uklad.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const TEST = params.get('test') === '1';
const SEED = Number(params.get('seed') || 1) >>> 0;
const errEl = $('err');
window.__przejscia = { ready: false, error: null };
function showError(text) { errEl.style.display = 'block'; errEl.textContent += `${text}\n`; console.error(text); window.__przejscia.error = text; }
window.addEventListener('error', (e) => showError(`JS: ${e.message} @ ${e.filename}:${e.lineno}`));
window.addEventListener('unhandledrejection', (e) => showError(`Promise: ${e.reason?.stack || e.reason}`));

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const sm = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const wrapPi = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const lerpAngle = (a, b, t) => a + wrapPi(b - a) * t;

// ── renderer ──────────────────────────────────────────────────────────────────────────────────────
if (!navigator.gpu || !(await navigator.gpu.requestAdapter())) {
  showError('Brak WebGPU — demo wymaga przeglądarki z WebGPU.');
  throw new Error('brak WebGPU');
}
const renderer = new THREE.WebGPURenderer({ antialias: false });
const DPR = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
renderer.setPixelRatio(DPR);
renderer.setSize(innerWidth, innerHeight);
renderer.setClearColor(0x000000, 1);
$('root').appendChild(renderer.domElement);
await renderer.init();

// ── świat strefy (moduły dema mapy) ───────────────────────────────────────────────────────────────
const sector = generateSector({ seed: SEED });
const S0 = sector.systems;
const fleets = createFleets(sector);
advanceFleets(fleets, sector, 90);
const exp = createExploration(sector);
for (let i = 0; i < exp.level.length; i++) exp.level[i] = S0[i].zone === 'core' ? EXPLORE.VISITED : EXPLORE.SCANNED;
const HOME = sector.indexOf.get('sol');
const exit0 = zoneExitFromWorld(sector, 'sol', 5.9e6, -5.9e6);
const ship = createShip(exit0.x, exit0.y, exit0.heading);
const image = new StarMapImage(renderer, sector);
image.setExploration(exp);
const fleetImage = new FleetImage(image.scene, fleets, image.U);
const STRIDE = TRAIL.samples + 2;
image.bakeAll().then((b) => { window.__przejscia.bakes = b; }).catch((e) => showError(`wypiek: ${e?.stack || e}`));

/** Układ docelowy przylotu: nazwany sąsiad Słońca; punkt skoku = ten od strony Słońca. */
const TARGET = sector.indexOf.get('alfa-centauri') ?? S0.findIndex((s, i) => i !== HOME && s.zone === 'core');
const targetCorner = (() => {
  let best = 0;
  let bd = Infinity;
  const p = { x: 0, y: 0 };
  for (let c = 0; c < 4; c++) {
    jumpPointPosition(S0[TARGET], c, p);
    const d = (p.x - S0[HOME].x) ** 2 + (p.y - S0[HOME].y) ** 2;
    if (d < bd) { bd = d; best = c; }
  }
  return best;
})();
/** Miejsce pościgu: pogranicze, czysta przestrzeń; banda piratów z danych flot (prowadzona skryptem dema). */
const CHASE_SYS = S0.findIndex((q) => q.zone === 'frontier' && q.distSol > 14 && q.nebulaDensity < 0.1) >= 0
  ? S0.findIndex((q) => q.zone === 'frontier' && q.distSol > 14 && q.nebulaDensity < 0.1) : TARGET;
const BAND = Math.max(0, fleets.fleets.findIndex((f) => f.kind === 'pirate'));
const BAND_TINT = [1.0, 0.17, 0.09];
const linTint = (cls) => starColorRgb(cls).map((v) => v ** 2.2);
/** Promień blasku gwiazdy układu [ly] × rozmiar klasy. */
const GLARE_LY = 0.085;

// ── scena zastępcza, nakładka efektów, post ───────────────────────────────────────────────────────
const stage = new SystemStage();
const fx = new ZoneFxOverlay();
image.scene.add(fx.createMesh());
stage.scene.add(fx.createMesh());
const scenePass = pass(image.scene, image.camera, { samples: 4 });
const sceneTex = scenePass.getTextureNode('output');
const pipeline = new THREE.RenderPipeline(renderer);
{
  // Refrakcja: próbka sceny z przesunięciem [px bufora] (w grze — warstwa DIST postu Core3D).
  const uvD = screenUV.add(fx.distortNode.div(fx.U.res));
  const col = texture(sceneTex, vec2(1.0).sub(abs(vec2(1.0).sub(abs(uvD)))));
  const bloom = nodeObject(new BloomGry(col, BLOOM_DEFAULTS.strength, BLOOM_DEFAULTS.radius, BLOOM_DEFAULTS.threshold));
  const lin = col.rgb.add(bloom.rgb);
  pipeline.outputNode = vec4(linearDoSrgb(acesGry(max(lin, vec3(0.0)))), 1.0);
  pipeline.outputColorTransform = false;
}

// ── stan dema ─────────────────────────────────────────────────────────────────────────────────────
const driver = new TransitionDriver(ZONE_FX_TIMING);
const LOOK = newZoneFxLook();
const D = {
  /** 'system' | 'battle' (scena zastępcza) | 'zone' (mapa). */
  mode: 'system',
  t: 0,
  paused: false,
  /** Układ strony (scena zastępcza i mapa układu). */
  sys: HOME,
  /** Podgląd mapy gwiezdnej z układu (kamera w gwieździe układu). */
  preview: false,
  /** Mapa układu (CIC) otwarta + jej wejście / wyjście (demo). */
  cic: false,
  cicFade: 0,
  /** Kurtyna cięcia dema (czerń między scenariuszami). */
  curtain: 1,
  curtainTo: 1,
  curtainRate: 4,
  /** Wariant z ekranem ładowania (przeładowanie strony) dla P2 / P4. */
  reload: true,
  /** Pościg: banda prowadzona skryptem (odległość od Atlasa [ly]). */
  chase: null,
  /** Alarm HUD strefy. */
  alarmText: '',
  /** Sterowanie statkiem strefy: kurs zadany albo null (prosto), nurt. */
  steer: null,
  burn: false,
  zoneFrozen: true,
  /** Miejsce bitwy w strefie (powrót P5), kierunek smug ekranu ładowania (kurs z końca `out`), zapamiętana banda. */
  battleAt: null,
  loadDir: { x: 0, y: -1 },
  /** Napisy przejścia (nazwa celu, klasa gwiazdy, właściciel, banda) — po stronie strony, nie w stanie renderu. */
  texts: {},
  bandSaved: null
};
/** Scena zastępcza: stan „gry” (kurs, obrót kadru, kamera w polu gwiazd, wrogowie). */
const G = {
  battle: false, heading: -0.6, h0: -0.6, course: exit0.heading, roll: 0, camX: 0, camY: 0,
  sun: null, enemies: [], enemyClock: -1, idleSpeed: 70
};

// ── strefa: statek, floty, kamera ─────────────────────────────────────────────────────────────────
const view = { x: ship.x, y: ship.y, z: ZONE_FX_ZOOM.flight };
const cam = { x: ship.x, y: ship.y, vx: 0, vy: 0, zoomMul: 1, velX: 0, velY: 0, prevX: 0, prevY: 0, init: false };
const CAMERA = Object.freeze({ omega: 2.6, lead: 2.5, leadMax: 0.22, zoomSpeed: 0.1, zoomBurn: 0.07, zoomRate: 1.2 });
const input = { thrust: 0, turn: 0, burn: false };
const player = { x: 0, y: 0, sensorMul: 1, active: false };
const P = { x: 0, y: 0 };
const P2 = { x: 0, y: 0 };

function toScreen(x, y, out) {
  out.x = (x - view.x) * view.z + innerWidth / 2;
  out.y = (y - view.y) * view.z + innerHeight / 2;
  return out;
}

/** Statek strefy w miejscu, z prędkością przelotową (albo stojący) i świeżym ogonem. */
function placeShip(x, y, heading, moving = true) {
  const v = moving ? SECTOR_FLIGHT.cruise : 0;
  Object.assign(ship, { x, y, heading, omega: 0, slide: 0, vx: Math.cos(heading) * v, vy: Math.sin(heading) * v, drive: moving ? 1 : 0, speed: v, burn: false });
  cam.init = false;
  resetTail(fleetImage.playerRow, x, y, heading);
}
function resetTail(row, x, y, heading) {
  const h = fleetImage.hist;
  const o = row * STRIDE * 4;
  for (let i = 1; i < STRIDE; i++) h.set([x, y, heading, i === 1 ? D.t : -1e6], o + i * 4);
}

function stepZone(dt) {
  if (!D.zoneFrozen) {
    input.thrust = 1;
    input.turn = 0;
    input.burn = D.burn;
    if (D.steer != null) {
      const diff = wrapPi(D.steer - ship.heading);
      const wMax = Math.max(0.05, turnRateAt(ship.speed));
      input.turn = Math.max(-1, Math.min(1, (1.6 * diff - 0.5 * ship.omega) / wMax));
    }
    stepShip(ship, input, dt, sector, D.t);
  }
  player.x = ship.x;
  player.y = ship.y;
  stepFleets(fleets, sector, dt, player);
  // Banda pościgu: skrypt dema nadpisuje rekord floty (położenie, kurs, tryb) — obraz mapy rysuje ją jak każdą.
  const ch = D.chase;
  const f = fleets.fleets[BAND];
  if (ch && f) {
    ch.dist += (ch.to - ch.dist) * (1 - Math.exp(-dt * ch.rate));
    const a = ship.heading + Math.PI - 0.55;
    const nx = ship.x + Math.cos(a) * ch.dist;
    const ny = ship.y + Math.sin(a) * ch.dist;
    if (ch.init) { ch.px = nx; ch.py = ny; ch.init = false; resetTail(BAND, nx, ny, ship.heading); }
    // Obraz flot ekstrapoluje położenie o resztę kroku 10 Hz (x + vx · acc) — rekord dostaje położenie cofnięte o nią.
    const acc = fleets.acc || 0;
    f.vx = dt > 0 ? (nx - ch.px) / dt : 0;
    f.vy = dt > 0 ? (ny - ch.py) / dt : 0;
    ch.px = nx;
    ch.py = ny;
    f.x = nx - f.vx * acc;
    f.y = ny - f.vy * acc;
    f.heading = Math.atan2(ship.y + ship.vy * 0.6 - ny, ship.x + ship.vx * 0.6 - nx);
    f.mode = FLEET_MODE.HUNT;
    f.target = -2;
  }
}

/** Początek i koniec pościgu dema: rekord bandy z danych flot jest zapamiętany i oddany po scenie. */
function beginChase() {
  endChase();
  D.bandSaved = { ...fleets.fleets[BAND] };
  D.chase = { dist: 0.95, to: 0.3, rate: 0.75, init: true, px: 0, py: 0 };
}
function endChase() {
  if (D.bandSaved) Object.assign(fleets.fleets[BAND], D.bandSaved);
  D.bandSaved = null;
  D.chase = null;
  D.alarmText = '';
}
/** Położenie bandy na obrazie (bez cofnięcia o resztę kroku). */
function bandPos(out) {
  const ch = D.chase;
  const f = fleets.fleets[BAND];
  out.x = ch ? ch.px : f.x;
  out.y = ch ? ch.py : f.y;
  return out;
}

function updateZoneCamera(dt) {
  const C = CAMERA;
  let lx = ship.vx * C.lead;
  let ly = ship.vy * C.lead;
  const maxL = C.leadMax * Math.min(innerWidth, innerHeight) / Math.max(1, view.z);
  const ll = Math.sqrt(lx * lx + ly * ly);
  if (ll > maxL) { lx *= maxL / ll; ly *= maxL / ll; }
  const tx = ship.x + lx;
  const ty = ship.y + ly;
  if (!cam.init) {
    Object.assign(cam, { x: tx, y: ty, vx: 0, vy: 0, init: true, zoomMul: 1 - C.zoomSpeed * Math.min(1, ship.speed / SECTOR_FLIGHT.cruise), velX: 0, velY: 0 });
    cam.prevX = NaN;
  } else if (dt > 0) {
    const w = C.omega;
    cam.vx += (w * w * (tx - cam.x) - 2 * w * cam.vx) * dt;
    cam.vy += (w * w * (ty - cam.y) - 2 * w * cam.vy) * dt;
    cam.x += cam.vx * dt;
    cam.y += cam.vy * dt;
    const zm = 1 - C.zoomSpeed * Math.min(1, ship.speed / SECTOR_FLIGHT.cruise) - (ship.burn ? C.zoomBurn : 0);
    cam.zoomMul += (zm - cam.zoomMul) * (1 - Math.exp(-C.zoomRate * dt));
  }
}

/** Cel kadru i efektów w strefie: gwiazda układu (wylot, przylot, mapa) albo środek Atlas–banda (pościg). */
const anchor = { x: 0, y: 0, star: -1 };
function zoneAnchor() {
  const tr = driver.state;
  if (D.chase) {
    anchor.x = (ship.x + D.chase.px) / 2;
    anchor.y = (ship.y + D.chase.py) / 2;
    anchor.star = -1;
  } else {
    const i = tr && tr.p6 >= 0 ? tr.p6 : D.sys;
    anchor.x = S0[i].x;
    anchor.y = S0[i].y;
    anchor.star = i;
  }
  return anchor;
}

function zoneFrame(dt, look) {
  updateZoneCamera(dt);
  const a = zoneAnchor();
  const focus = D.preview ? 1 : look.focus;
  view.z = ZONE_FX_ZOOM.flight * (D.preview ? 1 : cam.zoomMul) * look.zoomMul;
  view.x = cam.x + (a.x - cam.x) * focus;
  view.y = cam.y + (a.y - cam.y) * focus;
  if (dt > 0 && Number.isFinite(cam.prevX)) {
    const k = 1 - Math.exp(-dt * 8);
    cam.velX += (Math.max(-1, Math.min(1, (view.x - cam.prevX) / dt)) - cam.velX) * k;
    cam.velY += (Math.max(-1, Math.min(1, (view.y - cam.prevY) / dt)) - cam.velY) * k;
  }
  cam.prevX = view.x;
  cam.prevY = view.y;
  const dust = 1 + 2.2 * ship.zone.nebula + 3 * ship.zone.storm;
  const v = image.setView(view.x, view.y, view.z, innerWidth, innerHeight, DPR, D.t, cam.velX, cam.velY, dust);
  fleetImage.update(dt, D.t, ship, sector, view.z);
  image.updateFlashes(dt, D.t, v);
}

// ── scena zastępcza: ruch „gry” w przejściach ─────────────────────────────────────────────────────
const SHIP_LEN = 190;
const rollFor = (course) => wrapPi(course + Math.PI / 2);

/** Scena układu: Atlas w punkcie skoku, gwiazda układu za plecami kursu wylotu. */
function setupSystem(sysIndex, { course, heading, sunAhead = false, battle = false }) {
  D.mode = battle ? 'battle' : 'system';
  D.sys = sysIndex;
  G.battle = battle;
  G.course = course;
  G.heading = heading;
  G.h0 = heading;
  G.roll = 0;
  G.camX = 0;
  G.camY = 0;
  G.enemies = [];
  G.enemyClock = -1;
  const s = S0[sysIndex];
  const dist = sunAhead ? 2300 : 300;
  const sign = sunAhead ? 1 : -1;
  G.sun = battle ? null : {
    wx: Math.cos(course) * dist * sign + (sunAhead ? 0 : Math.cos(course + 1.57) * 430),
    wy: Math.sin(course) * dist * sign + (sunAhead ? 0 : Math.sin(course + 1.57) * 430),
    r: 70 * STAR_CLASSES[s.star].mapSize, tint: linTint(s.star)
  };
}

const stageShip = { x: 0, y: 0, dirX: 0, dirY: -1 };
function stageFrame(dt, look) {
  const W = innerWidth;
  const H = innerHeight;
  const tr = driver.state;
  let speed = G.idleSpeed;
  let stretch = 0;
  let gain = 1;
  let light = 0;
  let drive = 0.3;
  let kick = -1;
  let snap = -1;
  let stopFlash = 0;
  let nudge = 0;
  const full = rollFor(G.course);
  if (tr && (tr.kind === 'depart' || tr.kind === 'disengage') && tr.phase !== 'in' && tr.phase !== 'settle') {
    const u = tr.u;
    if (tr.phase === 'charge') {
      G.heading = lerpAngle(G.h0, G.course, sm(0, 0.65, u));
      G.roll = full * sm(0.2, 1, u);
      stretch = 14 * u * u;
      drive = 0.3 + 0.7 * u;
      speed = G.idleSpeed * (1 - 0.6 * u);
    } else {
      const uu = tr.phase === 'out' ? u : 1;
      const e = 1 - (1 - uu) * (1 - uu) * (1 - uu);
      G.heading = G.course;
      G.roll = full;
      stretch = 14 + 560 * e;
      gain = 1 + 1.6 * sm(0, 0.5, uu);
      speed = 300 + 9000 * e;
      kick = uu * ZONE_FX_TIMING[tr.kind].durations.out;
      light = 0.5 * sm(0, 0.15, uu);
      drive = 1;
      nudge = -46 * sm(0, 0.12, uu) * (1 - 0.5 * sm(0.3, 1, uu));
    }
  } else if (tr && (tr.kind === 'arrive' || tr.kind === 'intercept') && (tr.phase === 'in' || tr.phase === 'hold')) {
    // Wyjście z warpa: zwolnienie, wlot, hamowanie — smuga za rufą zatrzaskuje się w kadłub razem z błyskiem.
    const u = tr.phase === 'in' ? tr.u : 0;
    const slow = sm(0, 0.46, u);
    G.heading = G.course;
    G.roll = full * (1 - sm(0.6, 1, u));
    stretch = 560 * (1 - slow) * (1 - slow);
    gain = 1 + 1.6 * (1 - slow);
    speed = 9000 * (1 - slow) * (1 - slow) + 520 * (1 - sm(0.46, 1, u)) + G.idleSpeed;
    snap = clamp01((u - 0.3) / 0.16);
    light = 0.6 * (1 - sm(0.44, 0.56, u));
    drive = 0.3 + 0.7 * (1 - slow);
    stopFlash = u >= 0.46 ? Math.max(0, 1 - (u - 0.46) / 0.1) : 0;
    nudge = 60 * (1 - sm(0, 0.5, u));
  }
  // Kamera w polu gwiazd jedzie kursem; statek stoi w środku kadru (kop — lekkie wysunięcie).
  const hd = stretch > 1 ? G.course : G.heading;
  G.camX += Math.cos(hd) * speed * dt;
  G.camY += Math.sin(hd) * speed * dt;
  const ang = G.heading - G.roll;
  const dirX = Math.cos(ang);
  const dirY = Math.sin(ang);
  const sx = W / 2 - dirX * nudge;
  const sy = H / 2 - dirY * nudge;
  stageShip.x = sx;
  stageShip.y = sy;
  stageShip.dirX = Math.cos(G.course - G.roll);
  stageShip.dirY = Math.sin(G.course - G.roll);
  let sun = null;
  if (G.sun) {
    const rx = G.sun.wx - G.camX;
    const ry = G.sun.wy - G.camY;
    const c = Math.cos(-G.roll);
    const s = Math.sin(-G.roll);
    sun = { x: W / 2 + rx * c - ry * s, y: H / 2 + rx * s + ry * c, r: G.sun.r, i: 1, tint: G.sun.tint };
  }
  stage.begin({
    width: W, height: H, pxScale: DPR, roll: G.roll, camX: G.camX, camY: G.camY, course: G.course, stretch, starGain: gain, sun,
    haze: G.battle ? [0.34, 0.12, 0.3, 0.085] : null
  });
  // Wrogowie (bitwa): przylot z warpa ze smugą zatrzaskującą się w kadłub, błysk.
  if (G.enemyClock >= 0) {
    G.enemyClock += dt;
    for (const en of G.enemies) {
      const p = (G.enemyClock - en.t0) / 0.55;
      if (p <= 0) continue;
      const ex = W / 2 + en.x;
      const ey = H / 2 + en.y;
      const cx = Math.cos(en.a);
      const cy = Math.sin(en.a);
      const lit = 1 - sm(0.75, 1.5, p);
      if (p < 1) {
        const hl = 3.2 * en.len * (1 - p) + 10;
        stage.light(ex - cx * (hl + en.len * 0.4), ey - cy * (hl + en.len * 0.4), en.a, hl, 5, 3 * (1 - 0.5 * p), 1.0, 0.24, 0.12);
      }
      const fl = p >= 0.9 ? Math.max(0, 1 - (p - 0.9) / 0.5) : 0;
      if (fl > 0) stage.light(ex, ey, 0, en.len * 1.3, en.len * 1.3, 1.5 * fl, 1.0, 0.2, 0.1, true);
      stage.sprite(1, ex, ey, en.a, en.len, sm(0.55, 1, p), lit, 1);
    }
  }
  // Atlas: dysze, kop (smuga w przód 6 L, 0,35 s), smuga przylotu, błysk zatrzymania.
  const sternX = sx - dirX * SHIP_LEN * 0.5;
  const sternY = sy - dirY * SHIP_LEN * 0.5;
  stage.light(sternX - dirX * (14 + 30 * drive), sternY - dirY * (14 + 30 * drive), ang, 22 + 44 * drive, 13, 0.7 + 1.9 * drive, 0.5, 0.75, 1.0);
  if (kick >= 0 && kick < 0.35) {
    const k = 1 - kick / 0.35;
    stage.light(sx + dirX * SHIP_LEN * 3.4, sy + dirY * SHIP_LEN * 3.4, ang, SHIP_LEN * 3, 8, 3.2 * k, 0.62, 0.8, 1.0);
  }
  if (snap >= 0 && snap < 1) {
    const hl = SHIP_LEN * 3.4 * (1 - snap) + 12;
    stage.light(sternX - dirX * hl, sternY - dirY * hl, ang, hl, 9, 2.8, 0.62, 0.8, 1.0);
  }
  if (stopFlash > 0) stage.light(sx + dirX * SHIP_LEN * 0.5, sy + dirY * SHIP_LEN * 0.5, 0, 230, 230, 2.0 * stopFlash, 0.7, 0.85, 1.0, true);
  stage.sprite(0, sx, sy, ang, SHIP_LEN, 1, light, 0);
  stage.end();
}

// ── przejścia: start i praca w `hold` ─────────────────────────────────────────────────────────────
const newSeed = () => Math.floor(fxRandom.next() * 4294967296) >>> 0;

/** Liczby stanu przejścia: kurs na ekranie, barwa, przeładowanie, p6 = układ-kotwica, p7 = flota-kotwica. */
const fields = (tint, dir, o = {}) => ({
  dirX: Math.cos(dir), dirY: Math.sin(dir), tintR: tint[0], tintG: tint[1], tintB: tint[2], reload: o.reload ? 1 : 0, p6: o.system ?? -1, p7: o.fleet ?? -1
});

function startDepart() {
  const tint = linTint(S0[D.sys].star);
  driver.start('depart', {
    seed: newSeed(), fields: fields(tint, exit0.heading, { system: D.sys }),
    onHold: () => {
      // Układ zamrożony, scena → strefa, statek w punkcie wyjścia, kurs na zewnątrz, prędkość przelotowa.
      D.mode = 'zone';
      D.zoneFrozen = false;
      D.steer = exit0.heading;
      D.burn = false;
      placeShip(exit0.x, exit0.y, exit0.heading, true);
    }
  });
}

function startArrive() {
  const sys = S0[TARGET];
  const tint = linTint(sys.star);
  const course = Math.atan2(sys.y - ship.y, sys.x - ship.x);
  D.steer = course;
  D.texts = { targetName: sys.name, starClass: STAR_CLASSES[sys.star].label, owner: FACTIONS[sys.faction]?.name || 'bez właściciela' };
  driver.start('arrive', {
    seed: newSeed(),
    holdTime: D.reload ? 4.4 : 0,
    fields: fields(tint, course, { system: TARGET, reload: D.reload }),
    onHold: () => {
      // Odmrożenie układu (albo nowa strona): Atlas w rogu, kurs na gwiazdę.
      D.loadDir = { x: Math.cos(ship.heading), y: Math.sin(ship.heading) };
      D.zoneFrozen = true;
      D.burn = false;
      setupSystem(TARGET, { course, heading: course, sunAhead: true });
      const jp = jumpPointPosition(sys, targetCorner, { x: 0, y: 0 });
      placeShip(jp.x, jp.y, course, false);
    }
  });
}

function startIntercept() {
  const f = fleets.fleets[BAND];
  D.chase.to = 0.035;
  D.chase.rate = 1.55;
  D.texts = { bandName: f.name };
  driver.start('intercept', {
    seed: newSeed(),
    holdTime: D.reload ? 3.6 : 0,
    fields: fields(BAND_TINT, ship.heading, { reload: D.reload, fleet: BAND }),
    onHold: () => {
      // Budowa spotkania: świat pustki, Atlas wychodzi z warpa swoim kursem, wróg od strony pościgu.
      D.battleAt = { x: ship.x, y: ship.y, heading: ship.heading };
      D.loadDir = { x: Math.cos(ship.heading), y: Math.sin(ship.heading) };
      D.zoneFrozen = true;
      endChase();
      setupSystem(D.sys, { course: ship.heading, heading: ship.heading, battle: true });
      scheduleEnemies(ship.heading);
    }
  });
}

/** Wrogowie wychodzą z warpa w szyku od strony pościgu (za rufą, z lewej), po `settle` — fale co ~0,35 s. */
function scheduleEnemies(course) {
  G.enemies = [];
  const base = course + Math.PI - 0.55;
  for (let i = 0; i < 8; i++) {
    const row = i < 3 ? 0 : i < 6 ? 1 : 2;
    const k = i < 3 ? i - 1 : i < 6 ? i - 4 : i - 6.5;
    const r = 300 + row * 105;
    const a = base + k * (0.34 - row * 0.04);
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    G.enemies.push({ x, y, a: Math.atan2(-y, -x), len: i === 1 ? 104 : 76, t0: 0.5 + i * 0.36 });
  }
  G.enemyClock = -1;
}

function startDisengage() {
  const at = D.battleAt || { x: ship.x, y: ship.y, heading: G.course };
  G.h0 = G.heading;
  G.course = at.heading;
  driver.start('disengage', {
    seed: newSeed(), fields: fields([0.62, 0.8, 1.0], at.heading),
    onHold: () => {
      // Wynik do flot sektora, sprzątnięcie świata bitwy; statek strefy nad miejscem bitwy, ten sam kurs.
      D.mode = 'zone';
      D.zoneFrozen = false;
      D.steer = at.heading;
      G.enemies = [];
      G.enemyClock = -1;
      placeShip(at.x, at.y, at.heading, true);
    }
  });
}

function startMapOpen() {
  const tint = linTint(S0[D.sys].star);
  driver.start('mapOpen', {
    seed: newSeed(), fields: fields(tint, -Math.PI / 2, { system: D.sys }),
    onHold: () => { D.mode = 'zone'; D.preview = true; D.cic = false; cam.init = false; }
  });
}
function startMapClose() {
  const tint = linTint(S0[D.sys].star);
  driver.start('mapClose', {
    seed: newSeed(), fields: fields(tint, -Math.PI / 2, { system: D.sys }),
    onHold: () => { D.mode = 'system'; D.preview = false; D.cic = true; D.cicFade = 1; }
  });
}
driver.onPhase = (kind, phase) => {
  if (kind === 'intercept' && phase === 'settle') G.enemyClock = 0;
  if (kind === 'arrive' && phase === 'out') D.burn = true;
};

// ── scenariusze dema ──────────────────────────────────────────────────────────────────────────────
const idle = () => !driver.active;
const SCENARIOS = [
  {
    key: '1', name: 'P1 · wylot — układ → strefa',
    setup() {
      D.zoneFrozen = true;
      endChase();
      D.preview = false;
      D.cic = false;
      setupSystem(HOME, { course: exit0.heading, heading: exit0.heading + 1.9 });
      placeShip(exit0.x, exit0.y, exit0.heading, false);
    },
    steps: [{ wait: 1.4 }, { call: startDepart }, { until: idle }, { wait: 2.6 }]
  },
  {
    key: '2', name: 'P2 · przylot — strefa → układ',
    setup() {
      D.mode = 'zone';
      D.zoneFrozen = false;
      endChase();
      D.preview = false;
      D.cic = false;
      D.sys = TARGET;
      const sys = S0[TARGET];
      const jp = jumpPointPosition(sys, targetCorner, { x: 0, y: 0 });
      const out = Math.atan2(jp.y - sys.y, jp.x - sys.x);
      // Dolot do punktu skoku z zewnątrz, lekko z boku — w `charge` statek dociąga kurs na gwiazdę.
      const a = out + 0.5;
      placeShip(jp.x + Math.cos(a) * 0.5, jp.y + Math.sin(a) * 0.5, a + Math.PI, true);
      D.steer = a + Math.PI;
      D.burn = false;
      D.jp = jp;
    },
    steps: [
      { until: () => (ship.x - D.jp.x) ** 2 + (ship.y - D.jp.y) ** 2 < 0.05 * 0.05 || D.scT > 4 },
      { call: startArrive }, { until: idle }, { wait: 2.4 }
    ]
  },
  {
    key: '3', name: 'P3 · mapa układu ↔ mapa gwiezdna',
    setup() {
      D.zoneFrozen = true;
      endChase();
      D.preview = false;
      const sys = S0[TARGET];
      const course = Math.atan2(sys.y - D.jp0.y, sys.x - D.jp0.x);
      if (D.mode !== 'system' || D.sys !== TARGET) {
        setupSystem(TARGET, { course, heading: course, sunAhead: true });
        placeShip(D.jp0.x, D.jp0.y, course, false);
      }
      D.cic = false;
      D.cicFade = 0;
    },
    steps: [
      { wait: 0.9 }, { call: () => { D.cic = true; } }, { wait: 1.5 }, { call: startMapOpen }, { until: idle }, { wait: 2.4 },
      { call: startMapClose }, { until: idle }, { wait: 1.5 }, { call: () => { D.cic = false; } }, { wait: 0.9 }
    ]
  },
  {
    key: '4', name: 'P4 · przechwycenie — strefa → bitwa',
    setup() {
      D.mode = 'zone';
      D.zoneFrozen = false;
      D.preview = false;
      D.cic = false;
      D.sys = CHASE_SYS;
      const sys = S0[CHASE_SYS];
      const a = -0.35;
      placeShip(sys.x - Math.cos(a) * 3.1, sys.y - Math.sin(a) * 3.1 + 0.9, a, true);
      D.steer = a;
      D.burn = false;
      beginChase();
    },
    steps: [
      { wait: 0.8 }, { call: () => { D.alarmText = 'POŚCIG'; D.burn = true; } }, { wait: 2.6 },
      { call: startIntercept }, { until: idle }, { wait: 0.6 }
    ]
  },
  {
    key: '5', name: 'P5 · powrót z bitwy do strefy',
    setup() {
      // Po bitwie (zwycięstwo): wrogów nie ma, Atlas zwrócony inaczej niż kurs skoku.
      D.zoneFrozen = true;
      endChase();
      D.preview = false;
      D.cic = false;
      const sys = S0[CHASE_SYS];
      D.sys = CHASE_SYS;
      if (!D.battleAt) D.battleAt = { x: sys.x - 2.2, y: sys.y + 1.6, heading: -0.35 };
      setupSystem(CHASE_SYS, { course: D.battleAt.heading, heading: D.battleAt.heading + 2.3, battle: true });
      placeShip(D.battleAt.x, D.battleAt.y, D.battleAt.heading, false);
    },
    steps: [{ wait: 1.4 }, { call: startDisengage }, { until: idle }, { wait: 2.6 }]
  }
];
D.jp0 = jumpPointPosition(S0[TARGET], targetCorner, { x: 0, y: 0 });

const run = { index: 0, step: 0, wait: 0, single: params.get('p') ? Math.max(0, Math.min(4, Number(params.get('p')) - 1)) : -1, cut: null };
D.scT = 0;

/** Czy scenariusz `i` zaczyna się w scenie, w której jesteśmy (bez cięcia dema)? */
function continuous(i) {
  return i === 2 && D.mode === 'system' && D.sys === TARGET && !D.cic;
}

function beginScenario(i, withCut = true) {
  driver.cancel();
  const go = () => {
    run.index = i;
    run.step = 0;
    run.wait = 0;
    D.scT = 0;
    SCENARIOS[i].setup();
    updateCaption();
  };
  if (withCut && !continuous(i) && D.curtain < 0.99) {
    run.cut = go;
    D.curtainTo = 1;
  } else {
    go();
    D.curtainTo = 0;
  }
}

function stepScenario(dt) {
  // Kurtyna cięcia dema.
  if (D.curtain !== D.curtainTo) {
    const d = D.curtainRate * dt;
    D.curtain = D.curtainTo > D.curtain ? Math.min(D.curtainTo, D.curtain + d) : Math.max(D.curtainTo, D.curtain - d);
  }
  if (run.cut) {
    if (D.curtain >= 1) { const f = run.cut; run.cut = null; f(); D.curtainTo = 0; }
    return;
  }
  D.scT += dt;
  const sc = SCENARIOS[run.index];
  let budget = dt;
  for (let guard = 0; guard < 16; guard++) {
    const st = sc.steps[run.step];
    if (!st) {
      const next = run.single >= 0 ? run.single : (run.index + 1) % SCENARIOS.length;
      if (run.single < 0 && next === 0) D.reload = !D.reload;
      beginScenario(next);
      return;
    }
    if (st.wait !== undefined) {
      run.wait += budget;
      budget = 0;
      if (run.wait < st.wait) return;
      run.wait = 0;
      run.step++;
    } else if (st.until) {
      if (!st.until()) return;
      run.step++;
    } else {
      st.call();
      run.step++;
    }
  }
}

// ── nakładka 2D: HUD strefy, HUD układu, mapa układu (CIC), ekran ładowania, kurtyna ──────────────
const hud = $('hud');
const g = hud.getContext('2d');
function resize() {
  renderer.setSize(innerWidth, innerHeight);
  hud.width = Math.round(innerWidth * DPR);
  hud.height = Math.round(innerHeight * DPR);
}
addEventListener('resize', resize);
resize();

const starSizePx = (cls) => Math.min(STAR_SIZE.max, Math.max(STAR_SIZE.min, view.z * STAR_SIZE.k)) * STAR_CLASSES[cls].mapSize;
const PLANET_COLORS = { terran: '#5cc77a', ocean: '#3f86e0', desert: '#dba65c', rocky: '#a0958b', ice: '#c4e6f2', volcanic: '#e85f3c', barren: '#858585', toxic: '#bccd4c', gas: '#dcb88e', ice_giant: '#82bfe0' };

function drawZoneHud(alpha) {
  if (alpha <= 0.01) return;
  const W = innerWidth;
  const H = innerHeight;
  const z = view.z;
  g.save();
  g.globalAlpha = alpha;
  // Punkty skoku i etykiety układów w kadrze.
  for (let i = 0; i < S0.length; i++) {
    const s = S0[i];
    toScreen(s.x, s.y, P);
    const m = ZONE.jumpRadius * z + 60;
    if (P.x < -m || P.x > W + m || P.y < -m || P.y > H + m) continue;
    if (z >= 60) {
      g.strokeStyle = 'rgba(140, 200, 255, 0.4)';
      g.setLineDash([3, 5]);
      g.lineWidth = 1;
      g.beginPath();
      g.arc(P.x, P.y, ZONE.jumpRadius * z, 0, Math.PI * 2);
      g.stroke();
      g.setLineDash([]);
      g.fillStyle = 'rgba(130, 200, 255, 0.6)';
      for (let c = 0; c < 4; c++) {
        jumpPointPosition(s, c, P2);
        toScreen(P2.x, P2.y, P2);
        g.beginPath();
        g.moveTo(P2.x, P2.y - 4.5);
        g.lineTo(P2.x + 4.5, P2.y);
        g.lineTo(P2.x, P2.y + 4.5);
        g.lineTo(P2.x - 4.5, P2.y);
        g.closePath();
        g.fill();
        if (z > 140) {
          g.font = '10px system-ui, sans-serif';
          g.textAlign = 'center';
          g.fillText(JUMP_CORNERS[c].key, P2.x, P2.y + (JUMP_CORNERS[c].dy > 0 ? 17 : -10));
        }
      }
    }
    const off = starSizePx(s.star) * 1.3 + 6;
    g.textAlign = 'left';
    g.font = `500 ${s.named ? 12 : 11}px system-ui, sans-serif`;
    g.fillStyle = 'rgba(225, 235, 255, 0.92)';
    g.fillText(s.name, P.x + off, P.y - 2);
    if (z >= 70) {
      g.font = '10px system-ui, sans-serif';
      g.fillStyle = 'rgba(150, 165, 190, 0.8)';
      g.fillText(STAR_CLASSES[s.star].label, P.x + off, P.y + 11);
    }
  }
  // Atlas (albo podpis podglądu z układu).
  toScreen(ship.x, ship.y, P);
  g.font = '600 11px system-ui, sans-serif';
  g.fillStyle = 'rgba(200, 240, 255, 0.9)';
  g.textAlign = 'center';
  g.fillText('ATLAS', P.x, P.y + 30);
  // Pościg: linia bandy i alarm.
  if (D.chase) {
    const f = fleets.fleets[BAND];
    bandPos(P2);
    toScreen(P2.x, P2.y, P2);
    g.strokeStyle = 'rgba(255, 110, 90, 0.6)';
    g.setLineDash([4, 4]);
    g.beginPath();
    g.moveTo(P2.x, P2.y);
    g.lineTo(P.x, P.y);
    g.stroke();
    g.setLineDash([]);
    g.font = '10px system-ui, sans-serif';
    g.fillStyle = 'rgba(255, 140, 125, 0.95)';
    g.fillText(`${f.name} — pościg`, P2.x, P2.y - 26);
    if (D.alarmText) {
      const eta = Math.max(0, (D.chase.dist - 0.18) / 0.13);
      const tr = driver.state;
      const txt = tr ? 'PRZECHWYCENIE' : `POŚCIG: ${f.name.toUpperCase()} — KONTAKT ZA ~${Math.ceil(eta)} s`;
      g.font = '600 13px system-ui, sans-serif';
      if ('letterSpacing' in g) g.letterSpacing = '2px';
      g.fillStyle = `rgba(255, 120, 100, ${0.7 + 0.3 * Math.sin(D.t * 9)})`;
      g.fillText(txt, W / 2, 64);
      if ('letterSpacing' in g) g.letterSpacing = '0px';
    }
  }
  if (D.preview) {
    g.font = '600 12px system-ui, sans-serif';
    g.fillStyle = 'rgba(200, 220, 245, 0.85)';
    if ('letterSpacing' in g) g.letterSpacing = '3px';
    g.fillText('MAPA GWIEZDNA', W / 2, 54);
    if ('letterSpacing' in g) g.letterSpacing = '0px';
  }
  g.restore();
}

function drawStageHud(alpha) {
  if (alpha <= 0.01) return;
  const W = innerWidth;
  const H = innerHeight;
  g.save();
  g.globalAlpha = alpha;
  g.textAlign = 'center';
  g.font = '600 12px system-ui, sans-serif';
  if ('letterSpacing' in g) g.letterSpacing = '3px';
  g.fillStyle = 'rgba(190, 215, 245, 0.8)';
  const s = S0[D.sys];
  g.fillText(G.battle ? 'STREFA MIĘDZYGWIEZDNA — BITWA' : `UKŁAD ${s.name.toUpperCase()}`, W / 2, 54);
  if ('letterSpacing' in g) g.letterSpacing = '0px';
  g.font = '11px system-ui, sans-serif';
  g.fillStyle = 'rgba(150, 170, 200, 0.75)';
  const foes = G.enemyClock >= 0 && G.enemies.length > 0;
  g.fillText(G.battle ? (foes ? `kontakt: ${D.texts.bandName || 'banda piratów'}` : 'skok w strefę dostępny — brak wrogów w 30 km') : 'punkt skoku — strefa międzygwiezdna', W / 2, 72);
  // znacznik statku
  g.strokeStyle = 'rgba(140, 210, 255, 0.35)';
  g.lineWidth = 1;
  g.beginPath();
  g.arc(stageShip.x, stageShip.y, 132, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = 'rgba(200, 240, 255, 0.85)';
  g.font = '600 11px system-ui, sans-serif';
  g.fillText('ATLAS', stageShip.x, stageShip.y + 152);
  g.restore();
  void H;
}

/** Mapa układu (CIC) — zastępcza: gwiazda, orbity i planety z danych sektora; kurczy się do punktu gwiazdy. */
function drawCic(back, alpha, scale) {
  if (back <= 0.005) return;
  const W = innerWidth;
  const H = innerHeight;
  const s = S0[D.sys];
  const cx = W / 2;
  const cy = H / 2;
  g.save();
  g.globalAlpha = back;
  g.fillStyle = 'rgb(2, 4, 9)';
  g.fillRect(0, 0, W, H);
  g.globalAlpha = back * alpha;
  g.translate(cx, cy);
  g.scale(scale, scale);
  const maxAu = Math.max(8, ...s.planets.map((p) => p.orbitAU));
  const k = Math.min(W, H) * 0.43 / maxAu;
  // siatka
  g.strokeStyle = 'rgba(90, 130, 190, 0.1)';
  g.lineWidth = 1 / scale;
  for (let r = 1; r <= 4; r++) { g.beginPath(); g.arc(0, 0, Math.min(W, H) * 0.12 * r, 0, Math.PI * 2); g.stroke(); }
  const [sr, sg, sb] = starColorRgb(s.star).map((v) => Math.round(v * 255));
  s.planets.forEach((p, i) => {
    const r = p.orbitAU * k;
    g.strokeStyle = 'rgba(120, 165, 225, 0.32)';
    g.beginPath();
    g.arc(0, 0, r, 0, Math.PI * 2);
    g.stroke();
    const a = (i * 2.399 + 0.6) % (Math.PI * 2);
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    g.fillStyle = PLANET_COLORS[p.type] || '#aaa';
    g.beginPath();
    g.arc(px, py, 5 + Math.min(5, p.r / 9000), 0, Math.PI * 2);
    g.fill();
    g.font = '10px system-ui, sans-serif';
    g.fillStyle = 'rgba(170, 190, 220, 0.8)';
    g.textAlign = 'left';
    g.fillText(PLANET_TYPE_LABELS[p.type] || p.type, px + 11, py + 3);
  });
  const glow = g.createRadialGradient(0, 0, 0, 0, 0, 46);
  glow.addColorStop(0, `rgba(${sr}, ${sg}, ${sb}, 1)`);
  glow.addColorStop(0.25, `rgba(${sr}, ${sg}, ${sb}, 0.55)`);
  glow.addColorStop(1, `rgba(${sr}, ${sg}, ${sb}, 0)`);
  g.fillStyle = glow;
  g.beginPath();
  g.arc(0, 0, 46, 0, Math.PI * 2);
  g.fill();
  // rogi świata = punkty skoku; Atlas w rogu wejścia
  const half = Math.min(W, H) * 0.46;
  g.strokeStyle = 'rgba(130, 200, 255, 0.25)';
  g.strokeRect(-half, -half, half * 2, half * 2);
  JUMP_CORNERS.forEach((c, i) => {
    g.fillStyle = i === targetCorner ? 'rgba(160, 240, 255, 0.95)' : 'rgba(130, 200, 255, 0.55)';
    g.beginPath();
    g.arc(c.dx * half, c.dy * half, i === targetCorner ? 5 : 3.5, 0, Math.PI * 2);
    g.fill();
  });
  g.restore();
  // tytuł (bez skali, gaśnie z mapą)
  g.save();
  g.globalAlpha = back * alpha * clamp01((scale - 0.5) * 2);
  g.textAlign = 'center';
  g.font = '600 12px system-ui, sans-serif';
  if ('letterSpacing' in g) g.letterSpacing = '3px';
  g.fillStyle = 'rgba(200, 220, 245, 0.85)';
  g.fillText(`MAPA UKŁADU — ${s.name.toUpperCase()}`, W / 2, 54);
  if ('letterSpacing' in g) g.letterSpacing = '0px';
  g.restore();
}

function draw2D(look) {
  const W = innerWidth;
  const H = innerHeight;
  g.setTransform(DPR, 0, 0, DPR, 0, 0);
  g.clearRect(0, 0, W, H);
  const tr = driver.state;
  const before = tr && (tr.phase === 'charge' || tr.phase === 'out');
  const hudA = !tr ? 1 : before ? look.hudFrom : look.hudTo;
  const isMap = tr && (tr.kind === 'mapOpen' || tr.kind === 'mapClose');
  if (D.mode === 'zone') drawZoneHud(hudA);
  else if (!D.cic) drawStageHud(isMap ? 1 : hudA);
  if (D.cic) drawCic(D.cicFade, isMap ? look.cic : 1, isMap ? look.cicScale : 1);
  // Ekran ładowania przejścia (wariant z przeładowaniem strony): kanwa 2D nad obrazem GPU.
  if (tr && tr.phase === 'hold' && tr.reload && ZoneLoadingLook[tr.kind]) {
    const th = driver.holdElapsed;
    const T = driver.holdTime;
    drawZoneLoading(g, W, H, {
      kind: tr.kind, t: th, seed: tr.seed, progress: Math.pow(clamp01(th / (T - 0.55)), 0.8), reveal: sm(0, 0.5, th), exit: sm(T - 0.45, T - 0.05, th),
      dirX: D.loadDir.x, dirY: D.loadDir.y, tint: [tr.tintR, tr.tintG, tr.tintB], ...D.texts
    });
  }
  if (D.curtain > 0.003) {
    g.globalAlpha = D.curtain;
    g.fillStyle = '#000';
    g.fillRect(0, 0, W, H);
    g.globalAlpha = 1;
  }
}

const PHASE_PL = { charge: 'charge', out: 'out', hold: 'hold', in: 'in', settle: 'settle' };
let captionKey = '';
function updateCaption() {
  const tr = driver.state;
  const sc = SCENARIOS[run.index];
  const ph = tr ? ` · <i>${PHASE_PL[tr.phase]}</i>` : '';
  const variant = (run.index === 1 || run.index === 3) ? (D.reload ? ' (z ekranem ładowania)' : ' (bez przeładowania)') : '';
  const key = `${run.index}|${tr ? tr.phase : ''}|${D.reload}|${D.paused}|${run.single}`;
  if (key === captionKey) return;
  captionKey = key;
  $('podpis').innerHTML = `<b>${sc.name}</b>${variant}${ph} &nbsp;·&nbsp; 1–5 przejście · 0 pętla · spacja ${D.paused ? 'wznów' : 'pauza'}`;
}

// ── klatka ────────────────────────────────────────────────────────────────────────────────────────
const fxView = { width: 0, height: 0, pxScale: DPR, shipX: 0, shipY: 0, anchorX: 0, anchorY: 0, dirX: 0, dirY: -1, starX: 0, starY: 0, starRadius: 0, seed: 0 };

function sim(dt) {
  D.t += dt;
  stepScenario(dt);
  driver.step(dt);
  stepZone(dt);
  const target = D.cic ? 1 : 0;
  D.cicFade += (target - D.cicFade) * (1 - Math.exp(-dt * 7));
}

function frame(dt, draw = true) {
  const look = zoneFxLook(driver.state, LOOK);
  const tr = driver.state;
  const zone = D.mode === 'zone';
  scenePass.scene = zone ? image.scene : stage.scene;
  scenePass.camera = zone ? image.camera : stage.camera;
  // Mapa żyje także poza trybem strefy (floty liczą się na żywo, ogony mają historię).
  zoneFrame(dt, zone ? look : REST);
  fxView.width = innerWidth;
  fxView.height = innerHeight;
  fxView.seed = tr ? tr.seed : 0;
  if (zone) {
    toScreen(ship.x, ship.y, P);
    const a = zoneAnchor();
    toScreen(a.x, a.y, P2);
    fxView.shipX = P.x;
    fxView.shipY = P.y;
    fxView.dirX = Math.cos(ship.heading);
    fxView.dirY = Math.sin(ship.heading);
    fxView.anchorX = P2.x;
    fxView.anchorY = P2.y;
    fxView.starX = P2.x;
    fxView.starY = P2.y;
    fxView.starRadius = a.star >= 0 ? GLARE_LY * STAR_CLASSES[S0[a.star].star].mapSize * view.z : 0;
  } else {
    stageFrame(dt, look);
    fxView.shipX = stageShip.x;
    fxView.shipY = stageShip.y;
    fxView.dirX = stageShip.dirX;
    fxView.dirY = stageShip.dirY;
    fxView.anchorX = stageShip.x;
    fxView.anchorY = stageShip.y;
    fxView.starX = stageShip.x;
    fxView.starY = stageShip.y;
    fxView.starRadius = 0;
  }
  fx.apply(look, fxView);
  if (!draw) return;
  pipeline.render();
  draw2D(look);
  updateCaption();
}
const REST = zoneFxLook(null, newZoneFxLook());

// ── wejście ───────────────────────────────────────────────────────────────────────────────────────
addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (e.code === 'Space') { D.paused = !D.paused; captionKey = ''; e.preventDefault(); return; }
  const n = e.code.startsWith('Digit') ? Number(e.code.slice(5)) : e.code.startsWith('Numpad') ? Number(e.code.slice(6)) : NaN;
  if (n >= 1 && n <= 5) {
    if (run.single === n - 1 && (n === 2 || n === 4)) D.reload = !D.reload;
    run.single = n - 1;
    D.paused = false;
    beginScenario(n - 1);
  } else if (n === 0) {
    run.single = -1;
    D.paused = false;
    captionKey = '';
  }
});

// ── rozgrzewka: obie sceny raz przez pass (pipeline'y przed pierwszym przejściem), pod kurtyną ────
async function warm() {
  const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));
  const lookW = zoneFxLook({ kind: 'intercept', phase: 'out', u: 0.5, t: 1, seed: 1 }, newZoneFxLook());
  setupSystem(HOME, { course: exit0.heading, heading: exit0.heading, battle: false });
  G.enemies = [{ x: 200, y: 0, a: 0, len: 76, t0: 0 }];
  G.enemyClock = 1;
  for (const mode of ['system', 'zone']) {
    D.mode = mode;
    frame(0, false);
    fx.apply(lookW, fxView);
    await nextFrame();
    pipeline.render();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#000';
    g.fillRect(0, 0, hud.width, hud.height);
    await nextFrame();
  }
  G.enemies = [];
  G.enemyClock = -1;
}

let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  if (!TEST) {
    if (!D.paused) sim(dt);
    frame(D.paused ? 0 : dt);
  }
  requestAnimationFrame(loop);
}

// ── haki harnessu (scripts/webgpu/przejscia-demo.mjs) ─────────────────────────────────────────────
Object.assign(window.__przejscia, {
  D, G, driver, ship, sector, fleets, image, fleetImage, fx, renderer, SCENARIOS,
  waitBakes: () => new Promise((res) => {
    const check = () => (window.__przejscia.bakes ? res(window.__przejscia.bakes) : setTimeout(check, 100));
    check();
  }),
  waitShips: () => fleetImage.loading.then(() => fleetImage.loaded),
  /** Scenariusz od początku (bez cięcia dema), wariant ładowania. */
  play(index, reload = true) {
    D.reload = !!reload;
    run.single = index;
    D.curtain = 0;
    D.curtainTo = 0;
    run.cut = null;
    beginScenario(index, false);
    return this.info();
  },
  /** Krok symulacji bez rysunku. */
  advance(seconds, fps = 60) {
    const n = Math.max(0, Math.round(seconds * fps));
    for (let i = 0; i < n; i++) { sim(1 / fps); frame(1 / fps, false); }
    return this.info();
  },
  /** Do chwili (rodzaj, faza, u ≥ cel) bieżącego scenariusza — najwyżej `limit` s; false, gdy nie doszło. */
  runUntil(kind, phase, u = 0, limit = 30, fps = 60) {
    const order = ['charge', 'out', 'hold', 'in', 'settle'];
    for (let i = 0; i < limit * fps; i++) {
      const tr = driver.state;
      if (tr && tr.kind === kind) {
        const a = order.indexOf(tr.phase);
        const b = order.indexOf(phase);
        if (a > b || (a === b && tr.u >= u)) return this.info();
      }
      sim(1 / fps);
      frame(1 / fps, false);
    }
    return false;
  },
  /** Rysunek bieżącego stanu w nowej klatce rAF (pass sceny renderuje się raz na klatkę rAF). */
  async draw() {
    await new Promise((r) => requestAnimationFrame(() => r()));
    frame(0, true);
    await new Promise((r) => requestAnimationFrame(() => r()));
    return this.info();
  },
  info() {
    const tr = driver.state;
    return {
      scenario: run.index, mode: D.mode, t: Math.round(D.scT * 1000) / 1000,
      transition: tr ? { kind: tr.kind, phase: tr.phase, u: Math.round(tr.u * 1000) / 1000, t: Math.round(tr.t * 1000) / 1000 } : null,
      cover: Math.round(LOOK.cover * 1000) / 1000, zoom: Math.round(view.z * 10) / 10, reload: D.reload,
      overlay: fx.meshes.some((m) => m.visible)
    };
  }
});

await warm();
beginScenario(run.single >= 0 ? run.single : 0, false);
D.curtain = 1;
D.curtainTo = 0;
frame(0);
window.__przejscia.ready = true;
requestAnimationFrame(loop);
