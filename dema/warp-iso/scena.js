// SCENA DEMÓW WARPA W RZUCIE IZOMETRYCZNYM (2026-12-04, napisana od zera pod rzut izometryczny) — wspólna dla porównania
// nowych efektów skoku: dema/warp-kilwater.html (kilwater na tafli + soczewka osiowa) i dema/warp-tunel.html.
//
// Z gry bierze tylko to, co aktualne: Core3D z kamerą ortho pochyloną 40° (K — z góry; kadr nigdy się nie obraca),
// planety, księżyce, słońce i niebo (planet3d.assets.js), model Atlasa z Blendera (sam model — partia modeli gry
// ProxyModelFrame, bez kadłuba na belkach), fizykę skoku (src/game/warpDrive.js: plan przelotu, zwolnienie przy ciałach,
// rampa wyjścia z pędem) i napędy (src/data/driveModes.js). Własne: szkielet strony, pętla, panel, HUD, kamera, trasy.
// Starego warpa (soczewka worldLens, „Nurt”, boki kadru, kamera skoku z cameraRig.js, smugi gwiazd) scena nie dotyka.
//
// EFEKT podaje strona dema: `effect.init(api)` (po planetach, przed rozgrzewką — tu dopisuje wpisy Core3D.warmup i krok
// Core3D.addFxStep) i `effect.setFrame(fr)` co klatkę przed Core3D.render (rekord `fr` — `makeFrame`).
// SOCZEWKĘ (opcjonalnie): obiekt `{ frame(ctx), image(kind, id, x, y, r, out), reset(), params }` (src/3d/warp/axialLens.js)
// — scena podpina go pod hak `BODY_IMAGE` planet3d.assets.js; przycisk „Świat prawdziwy” wyłącza go (β = 0).
// OBRAZ STATKU: `opts.shipImage(fr, out)` — przesunięcie i obrót SAMEGO OBRAZU modelu (out.dx, out.dy [j. świata],
// out.dz [j. w górę], out.yaw, out.bank, out.pitch [rad]); fizyka bez zmian. PANEL: `opts.groups` — grupy przycisków efektu
// (`{ title, cols, buttons: [{ label, small, kbd, on(), click() }] }`), `api.panelBox` — kontener na własny DOM,
// `api.addGroup(...)`. HUD: `opts.hudLines(lines, fr)`.
//
// Klatka: fizyka w podkrokach ≤ 1/120 s z czasu klatki (poza renderu = stan statku — efekt, model, kamera i soczewka
// w tej samej pozie), zegar efektów Core3D.fxNowMs = zegar sceny (pauza i zwolnienie obejmują efekty).
import { Core3D } from '../../src/3d/core3d.js';
import { BODY_IMAGE } from '../../src/3d/planet3d.assets.js';
import { prepareShipModels3D } from '../../src/3d/ships3d/shipModels3DGame.js';
import { ProxyModelFrame } from '../../src/3d/proxyModelFrame.js';
import { RING_PLANET_WORLD_RADII } from '../../src/3d/ringScale.js';
import { SimClock } from '../../src/game/simClock.js';
import {
  planWarpCruise, warpFlybyFactor, warpSpeedFactor, createWarpExitRamp, sampleWarpExitRamp, warpExitRampDistance,
  warpTripTuneFor, WARP_FLYBY_DEFAULTS
} from '../../src/game/warpDrive.js';
import { WARP_DRIVES, WARP_DRIVE, HYPERCRUISE_ENGINES, HYPERCRUISE_TUNE, hypercruiseClass } from '../../src/data/driveModes.js';
import { buildSystemMap, SYSTEM_MAP_CONSTANTS } from '../../src/data/systemMap.js';
import { BELT_DEFINITIONS, getOutermostBeltEdgeAu } from '../../src/data/asteroidTypes.js';
import { DEFAULT_PLANET_SCALE } from '../../src/config/constants.js';
import { SHIP_FLIGHT_SPECS } from '../../src/data/shipFlightSpecs.js';

const DEG = Math.PI / 180;
const TILT = 40 * DEG;                       // kamera gry (viewRoll.js: CAMERA_TILT_DEFAULT_DEG)
const PHYS_MAX_DT = 1 / 120;
const FLIGHT = SHIP_FLIGHT_SPECS.atlas;      // bojowa ~507 j/s, przyspieszenie 160, hamowanie 200 j/s², obrót 18°/s
// Atlas: model z Blendera leży na sprite'cie kadłuba 1 : 1 (shipGlb.js) — pudło 1800 × 806 j., kadłub ~0,8 szerokości.
export const HULL_LEN = 1800;
export const HULL_WID = 806 * 0.8;

// ---------------------------------------------------------------------------------------------------------------------
// Trasy i układ planet (mapa układu gry: te same odległości i promienie; kąty pod trasę). Kierunek kursu na ekranie —
// cały układ obrócony wokół startu trasy (kamera się nie obraca).
export const ROUTES = Object.freeze({
  jowisz: Object.freeze({ label: 'Ziemia → Jowisz', small: 'Mars 75 tys. j. z boku kursu', from: 'earth', to: 'jupiter', marsLateral: 75000 }),
  nad: Object.freeze({ label: 'Przelot nad Marsem', small: 'Mars na kursie — tarcza pod statkiem', from: 'earth', to: 'jupiter', marsLateral: 0 }),
  proznia: Object.freeze({ label: 'Krótki skok w próżni', small: '700 tys. j. między orbitami, cel = punkt', from: null, to: null, marsLateral: 75000 })
});
export const COURSE_DIRS = Object.freeze({
  gora: Object.freeze({ label: '↑', small: 'w górę', angle: -90 * DEG }),
  prawo: Object.freeze({ label: '→', small: 'w prawo', angle: 0 }),
  dol: Object.freeze({ label: '↓', small: 'w dół', angle: 90 * DEG }),
  skos: Object.freeze({ label: '↗', small: 'skos', angle: -38 * DEG })
});
export const DRIVES = Object.freeze(['mk1', 'mk2', 'mk3']);
const EARTH_ANGLE = -0.62;
const JUPITER_ANGLE = EARTH_ANGLE + 1.2;
const OTHER_ANGLES = { mercury: 2.3, venus: 2.0, saturn: 2.9, uranus: -2.5, neptune: -1.6 };
const START_GAP = 2600;      // [j.] start nad brzegiem RYSOWANEJ tarczy planety startu (rufą do niej) — tarcza w kadrze
const STOP_GAP = 6000;       // [j.] koniec ślizgu przed brzegiem tarczy celu
const VOID_LEN = 700000;     // [j.] skok w próżni
const HOLD_START = 1.2;      // [s] postój przed ładowaniem
const HOLD_END = 3.0;        // [s] po zatrzymaniu, potem pętla
const EXIT_MOMENTUM = 3;     // wyjście z pędem: rampa hamuje do 3 × prędkość bojowa (jak gra: WARP_EXIT_MOMENTUM)
// HIPERCRUISE (tryb dema „Hipercruise”): dane gry — silnik Mk I–III (`HYPERCRUISE_ENGINES`, przycisk napędu), klasa lotu
// Atlasa (`hypercruiseClass`: rozruch, rozpęd, hamowanie × decelMul do `HYPERCRUISE_TUNE.exitSpeed`); bez soczewki.
const HYPER_HOLD = 3.0;      // [s] lot z pełną prędkością przed wyjściem (demo)

const SUN_BASE = Object.freeze({ x: 6_000_000, y: 6_000_000 });

export function bodyRadius(p) {
  // jak gra (warpBodyRadius): planety z ringiem „Halo” — tarcza ringu, reszta × 4,5 (planet3d.assets.js)
  return RING_PLANET_WORLD_RADII[p.id] || (Number(p.r) || 100) * 4.5;
}
// Kula, którą WIDAĆ: planeta z ringiem przy kamerze pochylonej ma promień × cos (planet3d.assets.js: ringPlanetTiltFit).
export function drawnRadius(p, tilt) {
  return RING_PLANET_WORLD_RADII[p.id] ? bodyRadius(p) * Math.cos(tilt) : bodyRadius(p);
}
/**
 * Droga od środka ciała do brzegu jego SYLWETKI wzdłuż kursu (dirX, dirY) [j. płaszczyzny gry]. Kamera pochylona: kula ma
 * na ekranie koło o promieniu kuli, a odcinek płaszczyzny wzdłuż kursu skraca się × |(dx, dy · cos)| — przy kursie w górę
 * ekranu brzeg leży dalej niż promień kuli.
 */
export function limbDistance(p, dirX, dirY, tilt) {
  const sl = Math.hypot(dirX, dirY * Math.cos(tilt)) || 1;
  return drawnRadius(p, tilt) / sl;
}

/** Punkt orbity Marsa w odległości `lateral` od prostej Ziemia → Jowisz, po stronie dalszej od Słońca. */
function marsAngle(rE, rM, rJ, lateral) {
  const ex = rE * Math.cos(EARTH_ANGLE), ey = rE * Math.sin(EARTH_ANGLE);
  const jx = rJ * Math.cos(JUPITER_ANGLE), jy = rJ * Math.sin(JUPITER_ANGLE);
  const dx = jx - ex, dy = jy - ey;
  const a = dx * dx + dy * dy;
  const b = 2 * (ex * dx + ey * dy);
  const c = ex * ex + ey * ey - rM * rM;
  const t = (-b + Math.sqrt(Math.max(0, b * b - 4 * a * c))) / (2 * a);
  const px = ex + dx * t, py = ey + dy * t;
  const len = Math.sqrt(a);
  let nx = -dy / len, ny = dx / len;
  if (nx * px + ny * py < 0) { nx = -nx; ny = -ny; }
  const phi = Math.atan2(ny, nx);
  const k = Math.max(-1, Math.min(1, (nx * ex + ny * ey + lateral) / rM));
  const a0 = Math.atan2(py, px);
  const th1 = phi + Math.acos(k);
  const th2 = phi - Math.acos(k);
  const near = (th) => Math.abs(Math.atan2(Math.sin(th - a0), Math.cos(th - a0)));
  return near(th1) <= near(th2) ? th1 : th2;
}

function systemLayout(marsLateral) {
  const belt = getOutermostBeltEdgeAu(BELT_DEFINITIONS);
  const opts = { planetScale: DEFAULT_PLANET_SCALE, sunRadius: SYSTEM_MAP_CONSTANTS.sunRadius };
  const radii = {};
  for (const p of buildSystemMap(belt, { ...opts, angleFor: () => 0 }).planets) radii[p.id] = p.orbitRadius;
  const angles = {
    ...OTHER_ANGLES, earth: EARTH_ANGLE, jupiter: JUPITER_ANGLE,
    mars: marsAngle(radii.earth, radii.mars, radii.jupiter, marsLateral)
  };
  return buildSystemMap(belt, { ...opts, angleFor: (def) => angles[def.id] ?? 0 });
}

// ---------------------------------------------------------------------------------------------------------------------
// Oś udziału soczewki (czysta): ładowanie 0 → 0,9 (świat ściska się wzdłuż kursu), kop → 1, lot 1, wyjście 1 → 0 do
// chwili zatrzymania (przylot = jedno zdarzenie). j — rekord fazy skoku (`fr.jump`).
export const ISO_LENS_PHASE = Object.freeze({ chargeBeta: 0.9, kickTime: 0.45 });
const smooth01 = (x) => { const t = x < 0 ? 0 : x > 1 ? 1 : x; return t * t * (3 - 2 * t); };
export function isoLensBeta(j, P = ISO_LENS_PHASE) {
  if (!j) return 0;
  if (j.mode === 'charge') return P.chargeBeta * smooth01(j.charge01);
  if (j.mode === 'flight') {
    const k = Math.min(1, Math.max(0, j.kickAge / P.kickTime));
    const e = 1 - (1 - k) * (1 - k) * (1 - k);
    return P.chargeBeta + (1 - P.chargeBeta) * e;
  }
  if (j.mode === 'exit') return 1 - smooth01(j.exitAge / Math.max(0.05, j.tBrake));
  return 0;
}

// ---------------------------------------------------------------------------------------------------------------------
// KAMERA (własna, prosta): środek = statek + wyprzedzenie wzdłuż kursu w px ekranu, zoom w logarytmie — sprężyny
// krytycznie tłumione. Postój: zwykły kadr, statek w środku; ładowanie: lekkie oddalenie; lot: dalszy kadr, statek
// odsunięty przeciw kursowi (więcej widać przed dziobem); wyjście i po przylocie: brzeg tarczy celu w kadrze przed dziobem,
// potem powrót wyprzedzenia do zera. Kamera pochylona: pion ekranu = pion płaszczyzny × cos.
export const ISO_CAMERA = Object.freeze({
  hullFrac: 0.3,       // postój: długość kadłuba / wysokość kadru
  flightFrac: 0.075,   // lot: długość kadłuba / wysokość kadru
  hyperFrac: 0.16,     // hipercruise: długość kadłuba / wysokość kadru (bliżej niż skok)
  chargeOut: 0.25,     // ładowanie: część drogi logarytmu zoomu do kadru lotu
  leadFlight: 0.42,    // wyprzedzenie w locie (ułamek drogi środek → krawędź kadru wzdłuż kursu)
  leadExit: 0.3,       // wyjście i dolot
  targetFill: 0.8,     // przylot: brzeg tarczy celu na tym ułamku drogi statek → krawędź kadru przed dziobem
  omegaZoom: 2.6,      // [1/s] sprężyna zoomu
  omegaLead: 3.2,      // [1/s] sprężyna wyprzedzenia
  zoomMin: 0.004
});

function spring(st, key, velKey, target, omega, h) {
  const x0 = st[key] - target;
  const v0 = st[velKey];
  const e = Math.exp(-omega * h);
  const k = v0 + omega * x0;
  st[key] = target + (x0 + k * h) * e;
  st[velKey] = (v0 - k * omega * h) * e;
}

// ---------------------------------------------------------------------------------------------------------------------
// Strona: szkielet DOM i styl (cała strona dema to <body> ze skryptem)
const CSS = `
:root { --ink: #d9e4ea; --muted: #7f929c; --line: #9fc6d626; --panel: #060c12e8; --accent: #6fd8ff; --warn: #f0b060; --good: #7be0a0; }
* { box-sizing: border-box; }
html, body { margin: 0; height: 100%; background: #020305; overflow: hidden; color: var(--ink); font: 12px/1.4 "Segoe UI", system-ui, sans-serif; }
#wi-gl { position: fixed; inset: 0; width: 100%; height: 100%; display: block; outline: none; }
#wi-title { position: fixed; left: 14px; top: 12px; z-index: 40; pointer-events: none; text-shadow: 0 0 8px #000; }
#wi-title .n { font: 600 15px/1.2 "Segoe UI", system-ui, sans-serif; letter-spacing: .12em; text-transform: uppercase; }
#wi-title .h { margin-top: 4px; color: var(--muted); max-width: 560px; }
#wi-hud { position: fixed; left: 14px; bottom: 14px; z-index: 40; padding: 8px 11px; background: var(--panel); border: 1px solid var(--line); border-radius: 6px; font: 11px/1.5 ui-monospace, Consolas, monospace; min-width: 340px; pointer-events: none; white-space: pre; }
#wi-hud b { color: var(--accent); font-weight: 600; } #wi-hud .warn { color: var(--warn); } #wi-hud .good { color: var(--good); }
#wi-panel { position: fixed; right: 12px; top: 12px; z-index: 40; width: 300px; max-height: calc(100vh - 24px); overflow-y: auto; padding: 10px 12px; background: var(--panel); border: 1px solid var(--line); border-radius: 6px; }
#wi-panel h1 { font-size: 13px; margin: 0 0 2px; letter-spacing: .08em; }
#wi-panel .sub { color: var(--muted); margin-bottom: 8px; }
#wi-panel h2 { font-size: 11px; text-transform: uppercase; letter-spacing: .08em; color: var(--muted); margin: 12px 0 6px; font-weight: 600; }
.wi-btns { display: grid; grid-template-columns: repeat(var(--cols, 1), 1fr); gap: 4px; }
.wi-btns button { background: #0d1822; color: var(--ink); border: 1px solid #2a4252; border-radius: 4px; padding: 5px 8px; font: inherit; cursor: pointer; text-align: left; }
.wi-btns.c4 button, .wi-btns.c3 button { text-align: center; padding: 5px 4px; }
.wi-btns button kbd { float: right; color: var(--muted); font: 11px ui-monospace, Consolas, monospace; }
.wi-btns button small { display: block; color: var(--muted); font-size: 11px; }
.wi-btns button:hover { border-color: var(--accent); }
.wi-btns button.on { background: #0f2633; border-color: var(--accent); color: #fff; }
.wi-btns button.on small { color: #a9cbd8; }
.wi-btns button.big { font-weight: 600; text-align: center; padding: 8px; }
#wi-panel .hint { color: var(--muted); font-size: 11px; margin-top: 8px; }
#wi-errors { position: fixed; left: 50%; bottom: 12px; transform: translateX(-50%); z-index: 60; max-width: 60vw; max-height: 40vh; overflow: auto; padding: 8px; background: #2a0b0bee; border: 1px solid #a33; border-radius: 6px; font: 11px ui-monospace, monospace; white-space: pre-wrap; display: none; }
#wi-loading { position: fixed; left: 50%; top: 50%; transform: translate(-50%, -50%); z-index: 70; padding: 12px 18px; background: var(--panel); border: 1px solid var(--line); border-radius: 6px; }
#wi-nogpu { position: fixed; inset: 0; z-index: 80; display: none; align-items: center; justify-content: center; background: #020305f2; font-size: 15px; text-align: center; }
body.clean #wi-panel, body.clean #wi-hud, body.clean #wi-title { display: none; }
`;

function el(tag, attrs = {}, html = '') {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (html) e.innerHTML = html;
  return e;
}

function buildPage(opts) {
  document.head.appendChild(el('style', {}, CSS));
  const gl = el('canvas', { id: 'wi-gl', tabindex: '0', 'aria-label': opts.ariaLabel || 'Demo warpa w rzucie izometrycznym' });
  document.body.appendChild(gl);
  document.body.appendChild(el('div', { id: 'wi-title' }, `<div class="n">${opts.title || 'Warp'}</div><div class="h">${opts.hint || ''}</div>`));
  document.body.appendChild(el('div', { id: 'wi-hud' }, 'ładowanie…'));
  document.body.appendChild(el('div', { id: 'wi-loading' }, 'Ładowanie planet, Atlasa i shaderów…'));
  document.body.appendChild(el('div', { id: 'wi-errors' }));
  document.body.appendChild(el('div', { id: 'wi-nogpu' }, '<div>Demo wymaga przeglądarki z WebGPU.<br><span id="wi-nogpu-detail" style="color:#7f929c"></span></div>'));
  const panel = el('div', { id: 'wi-panel' }, `<h1>${opts.panelTitle || opts.title || 'WARP'}</h1><div class="sub">${opts.panelSub || ''}</div>`);
  document.body.appendChild(panel);
  return { gl, panel, hud: document.getElementById('wi-hud') };
}

// Kwaterniony (bez three — scena obraca tylko siatkę partii modelu Atlasa)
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
  // v' = v + 2w (u × v) + 2 u × (u × v)
  const ux = q.x, uy = q.y, uz = q.z, w = q.w;
  const cx = uy * z - uz * y, cy = uz * x - ux * z, cz = ux * y - uy * x;
  const dx = uy * cz - uz * cy, dy = uz * cx - ux * cz, dz = ux * cy - uy * cx;
  out.x = x + 2 * (w * cx + dx);
  out.y = y + 2 * (w * cy + dy);
  out.z = z + 2 * (w * cz + dz);
  return out;
}

/**
 * Start sceny (zwraca harness `window.__warpIso`). opts: { title, hint, panelTitle, panelSub, route, effect, lens,
 * lensSmall, groups, hudLines(lines, fr), shipImage(fr, out), flyby (parametry zwolnienia przy ciałach — nadpisują
 * WARP_FLYBY_DEFAULTS gry), hyper (true — przycisk „Napęd skoku: Warp / Hipercruise” i `?tryb=hiper`; efekt dostaje
 * `fr.hyper`) }.
 */
export async function startWarpIsoScene(opts = {}) {
  const params = new URLSearchParams(location.search);
  const TEST = params.get('test') === '1';
  const page = buildPage(opts);
  if (params.get('clean') === '1') document.body.classList.add('clean');
  const errorsEl = document.getElementById('wi-errors');
  const reportError = (text) => {
    errorsEl.style.display = 'block';
    errorsEl.textContent += `${text}\n`;
    console.error(text);
  };
  window.addEventListener('error', (e) => reportError(`JS: ${e.message} @ ${e.filename}:${e.lineno}`));
  window.addEventListener('unhandledrejection', (e) => reportError(`Promise: ${e.reason?.stack || e.reason}`));

  const effect = opts.effect || { init() {}, setFrame() {} };
  const lens = opts.lens || null;
  const camTune = { ...ISO_CAMERA };   // kółko zmienia kadr postoju (hullFrac)

  // -------------------------------------------------------------------------------------------------------------------
  // Stan
  const S = {
    paused: false, timeScale: 1, frame: 0, time: 0, fxMs: 0, frameMs: 16, cpuMs: 0,
    route: ROUTES[params.get('trasa')] ? params.get('trasa') : (ROUTES[opts.route] ? opts.route : 'jowisz'),
    dir: COURSE_DIRS[params.get('kurs')] ? params.get('kurs') : 'gora',
    drive: DRIVES.includes(params.get('naped')) ? params.get('naped') : 'mk2',
    tilt: params.get('izo') === '0' ? 0 : TILT,
    lead: params.get('kadr') !== 'srodek',
    lensOn: !!lens && params.get('soczewka') !== '0',
    loop: true,
    kind: opts.hyper === true && params.get('tryb') === 'hiper' ? 'hyper' : 'warp',   // 'warp' | 'hyper' (hipercruise)
    keys: { w: false, s: false, a: false, d: false },
    flyby: { ...WARP_FLYBY_DEFAULTS, ...(opts.flyby || {}) }
  };
  const driveSpeed = () => WARP_DRIVES[`warp_${S.drive}`].speed;

  // Statek (rozgrywka demo: punkt z prędkością i kursem; obraz — model z Blendera). Pola pos / vel — niebo gry.
  const ship = { x: 0, y: 0, vx: 0, vy: 0, angle: 0, angVel: 0, vel: { x: 0, y: 0 }, pos: { x: 0, y: 0 }, dead: false };
  // Automat skoku (plan, strefa, zwolnienie, rampa).
  const warp = {
    state: 'idle', charge: 0, chargeTime: WARP_DRIVE.chargeTime, cruise: 0, zone: 1, flybyFactor: 1,
    dirX: 1, dirY: 0, entry: 0, entryTime: 0.9, entryV: 0, ramp: null, plan: null,
    hyper: false, accel: 0, decel: 0, holdT: 0,
    busy() { return this.state !== 'idle' || !!(this.ramp && this.ramp.active); }
  };
  const trip = {
    phase: 'start', t: 0, from: null, to: null, startX: 0, startY: 0, endX: 0, endY: 0, limbX: 0, limbY: 0,
    angle: 0, dirX: 1, dirY: 0, kickT: -1, exitT: -1, planTime: 0
  };
  const jump = { mode: 'idle', charge01: 0, kickAge: 0, exitAge: 0, tBrake: 1.15, speedFrac: 0 };
  const flyBodies = [];     // { id, label, x, y, r, reach } — ciała zwolnienia (bez startu i celu)
  let nFly = 0;
  const rampSample = { speed: 0, phase: 'done', tb: 0 };
  let planets = [];
  const SUN = {
    x: SUN_BASE.x, y: SUN_BASE.y, r: SYSTEM_MAP_CONSTANTS.sunRadius,
    color: { core: '#ffe88a', mid: '#ffbe3b', rim: '#ff8c1a' },
    corona: { rays: 72, jitter: 0.35, length: 0.85, pulse: 0.22, haze: 2.8 },
    seed: 93731
  };
  window.SUN = SUN;
  window.ship = ship;                   // niebo gry: prędkość statku (RenderWorld.ship)
  const pose = { x: 0, y: 0, angle: 0 };
  window.__interpShipPose = pose;       // niebo gry: droga statku (RenderWorld.playerPose)

  // -------------------------------------------------------------------------------------------------------------------
  // Render
  let W = innerWidth, H = innerHeight;
  page.gl.width = W; page.gl.height = H;
  Core3D.init(page.gl);
  Core3D.resize(W, H);
  window.Core3D = Core3D;
  const cam = { x: 0, y: 0, zoom: 0.2, roll: 0, tilt: S.tilt };
  window.camera = cam;                  // RenderWorld.camera (modele, niebo)
  const camState = { logZoom: Math.log(0.2), vZoom: 0, leadX: 0, leadY: 0, vLeadX: 0, vLeadY: 0 };
  const baseZoom = () => camTune.hullFrac * H / HULL_LEN;
  const flightZoom = () => camTune.flightFrac * H / HULL_LEN;

  // Model Atlasa: rekord partii modeli gry (shipModels3DGame.js — ProxyModelFrame, rysunek samodzielny).
  const shipRec = { modelId: 'atlas', paint: 'atlas', x: 0, y: 0, angle: 0, k: 1, lod: -1, seen: 0 };
  const shipImg = { dx: 0, dy: 0, dz: 0, yaw: 0, bank: 0, pitch: 0 };
  const _q = { x: 0, y: 0, z: 0, w: 1 }, _qa = { x: 0, y: 0, z: 0, w: 1 }, _qb = { x: 0, y: 0, z: 0, w: 1 };
  const _rp = { x: 0, y: 0, z: 0 };

  // -------------------------------------------------------------------------------------------------------------------
  // Strefy skoku jak gra: studnia planety × 0,3, pas główny × 0,8.
  const wellR = new Map();
  let beltIn = 0, beltOut = 0;
  function gravityWellRadius(p) {
    let w = wellR.get(p);
    if (w !== undefined) return w;
    const r = Number.isFinite(p.r) ? p.r : 100;
    if (RING_PLANET_WORLD_RADII[p.id]) w = bodyRadius(p) * 1.4 + 12000;
    else if (p.orbitZone) w = p.orbitZone.gravity || r * 8;
    else w = Math.max(r * 2.2, r + 1500) + 10000;
    wellR.set(p, w);
    return w;
  }
  function zoneAt(x, y) {
    for (let i = 0; i < planets.length; i++) {
      const p = planets[i];
      const dx = x - p.x, dy = y - p.y;
      const w = gravityWellRadius(p);
      if (dx * dx + dy * dy <= w * w) return WARP_DRIVE.zones.planet;
    }
    if (beltOut > 0) {
      const sx = x - SUN.x, sy = y - SUN.y;
      const rr = Math.sqrt(sx * sx + sy * sy);
      if (rr >= beltIn && rr <= beltOut) return WARP_DRIVE.zones.belt;
    }
    return 1;
  }

  // -------------------------------------------------------------------------------------------------------------------
  // Trasa + kierunek kursu → układ (obrót wokół startu), start i koniec
  function applyLayout() {
    const R = ROUTES[S.route];
    const { planets: list, auInWorldUnits } = systemLayout(R.marsLateral);
    window.WORLD_UNITS_PER_AU = auInWorldUnits;
    window.AU_IN_WORLD_UNITS = auInWorldUnits;
    const base = {};
    for (const p of list) base[p.id] = { x: SUN_BASE.x + Math.cos(p.angle) * p.orbitRadius, y: SUN_BASE.y + Math.sin(p.angle) * p.orbitRadius, orbit: p.orbitRadius };
    let sx, sy, ex, ey;
    if (R.from) {
      const f = base[R.from], t = base[R.to];
      let dx = t.x - f.x, dy = t.y - f.y;
      const d = Math.hypot(dx, dy); dx /= d; dy /= d;
      // kierunek kursu na ekranie po obrocie układu = kierunek z przycisku (brzeg sylwetki zależy od niego)
      const cd = COURSE_DIRS[S.dir].angle;
      const fr0 = limbDistance(planets.find((p) => p.id === R.from), Math.cos(cd), Math.sin(cd), S.tilt);
      sx = f.x + dx * (fr0 + START_GAP); sy = f.y + dy * (fr0 + START_GAP);
      ex = t.x; ey = t.y;
    } else {
      const ang = EARTH_ANGLE + 2.4;
      const rr = (base.earth.orbit + base.mars.orbit) * 0.5;
      sx = SUN_BASE.x + Math.cos(ang) * rr; sy = SUN_BASE.y + Math.sin(ang) * rr;
      ex = sx - Math.sin(ang) * VOID_LEN; ey = sy + Math.cos(ang) * VOID_LEN;
    }
    const phi = COURSE_DIRS[S.dir].angle - Math.atan2(ey - sy, ex - sx);
    const c = Math.cos(phi), s = Math.sin(phi);
    const rotX = (x, y) => sx + c * (x - sx) - s * (y - sy);
    const rotY = (x, y) => sy + s * (x - sx) + c * (y - sy);
    for (const p of planets) {
      const b = base[p.id];
      if (!b) continue;
      p.x = rotX(b.x, b.y); p.y = rotY(b.x, b.y);
    }
    SUN.x = rotX(SUN_BASE.x, SUN_BASE.y); SUN.y = rotY(SUN_BASE.x, SUN_BASE.y);
    wellR.clear();
    const main = BELT_DEFINITIONS.find((b) => b.id === 'main' && b.shape === 'ring');
    beltIn = main ? Math.max(50, main.innerAU * auInWorldUnits) : 0;
    beltOut = main ? main.outerAU * auInWorldUnits : 0;
    trip.from = R.from ? planets.find((p) => p.id === R.from) : null;
    trip.to = R.to ? planets.find((p) => p.id === R.to) : null;
    trip.angle = COURSE_DIRS[S.dir].angle;
    trip.dirX = Math.cos(trip.angle); trip.dirY = Math.sin(trip.angle);
    trip.startX = sx; trip.startY = sy;
    if (trip.to) {
      const dd = (trip.to.x - sx) * trip.dirX + (trip.to.y - sy) * trip.dirY;
      const rT = Math.max(bodyRadius(trip.to), limbDistance(trip.to, trip.dirX, trip.dirY, S.tilt));
      trip.limbX = sx + trip.dirX * (dd - rT); trip.limbY = sy + trip.dirY * (dd - rT);
    } else {
      trip.limbX = sx + trip.dirX * VOID_LEN; trip.limbY = sy + trip.dirY * VOID_LEN;
    }
    const vEnd = EXIT_MOMENTUM * FLIGHT.maxSpeed;
    const glide = (vEnd * vEnd - FLIGHT.maxSpeed * FLIGHT.maxSpeed) / (2 * FLIGHT.decel);
    const gap = (trip.to ? STOP_GAP : 0) + glide;
    trip.endX = trip.limbX - trip.dirX * gap; trip.endY = trip.limbY - trip.dirY * gap;
    nFly = 0;
    for (const p of planets) {
      if (p === trip.from || p === trip.to) continue;
      let b = flyBodies[nFly];
      if (!b) { b = { id: '', label: '', x: 0, y: 0, r: 1, reach: 0 }; flyBodies[nFly] = b; }
      b.id = p.id; b.label = p.label; b.x = p.x; b.y = p.y; b.r = bodyRadius(p); b.reach = 0;
      nFly++;
    }
    flyBodies.length = nFly;
  }

  function restartTrip(chargeNow = false) {
    ship.x = trip.startX; ship.y = trip.startY;
    ship.vx = 0; ship.vy = 0; ship.angle = trip.angle; ship.angVel = 0;
    warp.state = 'idle'; warp.charge = 0; warp.ramp = null; warp.flybyFactor = 1; warp.zone = 1; warp.cruise = 0; warp.plan = null;
    warp.hyper = S.kind === 'hyper';
    warp.dirX = trip.dirX; warp.dirY = trip.dirY;
    trip.phase = 'start'; trip.t = 0; trip.kickT = -1; trip.exitT = -1; trip.planTime = 0;
    camState.leadX = 0; camState.leadY = 0; camState.vLeadX = 0; camState.vLeadY = 0;
    camState.logZoom = Math.log(baseZoom()); camState.vZoom = 0;
    if (chargeNow) beginCharge();
  }

  function beginCharge() {
    if (warp.state !== 'idle') return;
    trip.phase = 'skok';
    warp.state = 'charging';
    warp.charge = 0;
    warp.hyper = S.kind === 'hyper';
    warp.chargeTime = warp.hyper ? hypercruiseClass(FLIGHT.flightClass).spool : WARP_DRIVE.chargeTime;
    const a = Math.atan2(trip.endY - ship.y, trip.endX - ship.x);
    warp.dirX = Math.cos(a); warp.dirY = Math.sin(a);
  }

  function engage() {
    if (warp.hyper) {
      // hipercruise: rozpęd i hamowanie z klasy lotu (dane gry), bez planu przelotu
      const eng = HYPERCRUISE_ENGINES[`hypercruise_${S.drive}`];
      const cls = hypercruiseClass(FLIGHT.flightClass);
      warp.cruise = eng.vmax;
      warp.accel = HYPERCRUISE_TUNE.refVmax / cls.accelTime * eng.accelMul;
      warp.decel = warp.accel * cls.decelMul;
      warp.holdT = 0;
      warp.state = 'active';
      warp.plan = null;
      trip.kickT = S.time;
      trip.planTime = eng.vmax / warp.accel + HYPER_HOLD;
      return;
    }
    const dirX = warp.dirX, dirY = warp.dirY;
    const dist = (trip.endX - ship.x) * dirX + (trip.endY - ship.y) * dirY;
    const bodies = [];
    for (let i = 0; i < nFly; i++) {
      const b = flyBodies[i];
      const ox = b.x - ship.x, oy = b.y - ship.y;
      bodies.push({ along: ox * dirX + oy * dirY, lateral: oy * dirX - ox * dirY, r: b.r });
    }
    const v0 = Math.hypot(ship.vx, ship.vy);
    const zone = (sd) => zoneAt(ship.x + dirX * sd, ship.y + dirY * sd);
    const tune = { ...warpTripTuneFor(driveSpeed()), vMax: driveSpeed() };
    const plan = planWarpCruise({ dist, v0, hullLength: HULL_LEN, bodies, zone, entry: warp.entryTime, lag: 6, dt: 1 / 30 }, tune);
    warp.cruise = plan.speed;
    warp.plan = { dist: Math.round(dist), speed: Math.round(plan.speed), time: +plan.time.toFixed(2) };
    warp.state = 'active';
    warp.entry = 0;
    warp.entryV = v0;
    trip.kickT = S.time;
    trip.planTime = plan.time;
  }

  function exitWarp() {
    const v = Math.hypot(ship.vx, ship.vy);
    if (warp.hyper) {
      // hamowanie hipercruise'u do exitSpeed (tBrake — chwila „przylotu”), dalej ślizg jak po warpie
      const tB = Math.max(0.3, (v - HYPERCRUISE_TUNE.exitSpeed) / Math.max(1, warp.decel));
      warp.ramp = { active: true, hyper: true, age: 0, v0: v, tBrake: tB, tSlowEnd: tB * 0.6, tHalt: tB, dirX: warp.dirX, dirY: warp.dirY };
      warp.state = 'idle';
      trip.exitT = S.time;
      return;
    }
    warp.ramp = createWarpExitRamp({ v0: v, hullLength: HULL_LEN, dirX: warp.dirX, dirY: warp.dirY, vEnd: EXIT_MOMENTUM * FLIGHT.maxSpeed });
    warp.state = 'idle';
    trip.exitT = S.time;
  }

  // Stery między skokami: W / S — ciąg wzdłuż dzioba, A / D — obrót (tabela lotu Atlasa).
  function manual(dt) {
    const K = S.keys;
    const want = ((K.d ? 1 : 0) - (K.a ? 1 : 0)) * FLIGHT.turnRate * DEG;
    const step = FLIGHT.turnAccel * DEG * dt;
    ship.angVel += Math.max(-step, Math.min(step, want - ship.angVel));
    ship.angle += ship.angVel * dt;
    if (K.w) { ship.vx += Math.cos(ship.angle) * FLIGHT.accel * dt; ship.vy += Math.sin(ship.angle) * FLIGHT.accel * dt; }
    if (K.s) {
      const v = Math.hypot(ship.vx, ship.vy);
      if (v > 0) { const nv = Math.max(0, v - FLIGHT.decel * dt); ship.vx *= nv / v; ship.vy *= nv / v; }
    }
  }

  function physicsStep(dt) {
    S.time += dt;
    trip.t += dt;
    if (warp.state === 'charging') {
      warp.charge = Math.min(warp.chargeTime, warp.charge + dt);
      // dziób do kursu (tłumienie krytyczne), prędkość gaśnie
      const ca = Math.atan2(warp.dirY, warp.dirX);
      const da = Math.atan2(Math.sin(ca - ship.angle), Math.cos(ca - ship.angle));
      ship.angle += da * (1 - Math.exp(-9 * dt));
      ship.angVel = 0;
      const k = Math.exp(-2 * dt);
      ship.vx *= k; ship.vy *= k;
      if (warp.charge >= warp.chargeTime) { ship.angle = ca; engage(); }
    } else if (warp.state === 'active' && warp.hyper) {
      const v0 = Math.hypot(ship.vx, ship.vy);
      const v = Math.min(warp.cruise, v0 + warp.accel * dt);
      ship.vx = warp.dirX * v; ship.vy = warp.dirY * v;
      if (v >= warp.cruise - 1) warp.holdT += dt;
      if (warp.holdT >= HYPER_HOLD) exitWarp();
    } else if (warp.state === 'active') {
      warp.entry = Math.min(1, warp.entry + dt / warp.entryTime);
      warp.flybyFactor = warpFlybyFactor(ship.x, ship.y, warp.dirX, warp.dirY, flyBodies, nFly, S.flyby);
      warp.zone = zoneAt(ship.x, ship.y);
      // jak gra (physicsStep): przelotowa × warpSpeedFactor(strefa, zwolnienie) — z podłogą WARP_SLOW_FLOOR 0,15
      const maxV = warp.cruise * warpSpeedFactor(warp.zone, warp.flybyFactor);
      const startV = Math.min(warp.entryV, maxV);
      const target = startV + (maxV - startV) * smooth01(warp.entry);
      const k = Math.min(1, 6 * dt);
      ship.vx += (warp.dirX * target - ship.vx) * k;
      ship.vy += (warp.dirY * target - ship.vy) * k;
      const rem = (trip.endX - ship.x) * warp.dirX + (trip.endY - ship.y) * warp.dirY;
      if (rem <= warpExitRampDistance(Math.hypot(ship.vx, ship.vy), HULL_LEN, EXIT_MOMENTUM * FLIGHT.maxSpeed)) exitWarp();
    } else if (warp.ramp && warp.ramp.active && warp.ramp.hyper) {
      const r = warp.ramp;
      r.age += dt;
      const v = Math.max(HYPERCRUISE_TUNE.exitSpeed, r.v0 - warp.decel * r.age);
      ship.vx = r.dirX * v; ship.vy = r.dirY * v;
      if (r.age >= r.tBrake) r.active = false;
    } else if (warp.ramp && warp.ramp.active) {
      const r = warp.ramp;
      r.age += dt;
      const smp = sampleWarpExitRamp(r, r.age, rampSample);
      ship.vx = r.dirX * smp.speed;
      ship.vy = r.dirY * smp.speed;
      if (smp.phase === 'done') r.active = false;
    } else {
      // ślizg z pędem (nadmiar ponad bojową zbiera hamowanie), stery ręczne poza skokiem
      if (trip.phase !== 'skok') manual(dt);
      const v = Math.hypot(ship.vx, ship.vy);
      if (v > FLIGHT.maxSpeed) { const nv = Math.max(FLIGHT.maxSpeed, v - FLIGHT.decel * dt); ship.vx *= nv / v; ship.vy *= nv / v; }
    }
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
    ship.vel.x = ship.vx; ship.vel.y = ship.vy; ship.pos.x = ship.x; ship.pos.y = ship.y;
    SimClock.advance(dt);
    // pętla podróży
    if (trip.phase === 'start' && S.loop && trip.t >= HOLD_START) beginCharge();
    else if (trip.phase === 'skok' && warp.state === 'idle' && warp.ramp && !warp.ramp.active
      && Math.hypot(ship.vx, ship.vy) <= FLIGHT.maxSpeed + 1) { trip.phase = 'po'; trip.t = 0; }
    else if (trip.phase === 'po' && S.loop && trip.t >= HOLD_END) restartTrip();
  }

  function updateJump() {
    const v = Math.hypot(ship.vx, ship.vy);
    jump.speedFrac = warp.cruise > 0 ? Math.min(1, v / warp.cruise) : 0;
    jump.charge01 = 0; jump.kickAge = 0; jump.exitAge = 0;
    const r = warp.ramp;
    if (warp.state === 'charging') {
      jump.mode = 'charge';
      jump.charge01 = warp.charge / warp.chargeTime;
    } else if (warp.state === 'active') {
      jump.mode = 'flight';
      jump.kickAge = Math.max(0, S.time - trip.kickT);
    } else if (r && trip.exitT >= 0 && S.time - trip.exitT < r.tBrake + 1.5) {
      jump.mode = 'exit';
      jump.exitAge = S.time - trip.exitT;
      jump.tBrake = r.tBrake;
    } else jump.mode = 'idle';
  }

  // -------------------------------------------------------------------------------------------------------------------
  // Kamera
  function stepCamera(dt) {
    const C = camTune;
    const ct = Math.cos(S.tilt);
    const z0 = baseZoom(), zF = flightZoom();
    let zt = z0, lead = 0;
    // kierunek kursu na ekranie i droga środek → krawędź kadru wzdłuż niego [px]
    const sdx = warp.dirX, sdy = warp.dirY * ct;
    const sl = Math.hypot(sdx, sdy) || 1;
    const ux = sdx / sl, uy = sdy / sl;
    const reach = Math.min(Math.abs(ux) > 1e-6 ? (W * 0.5) / Math.abs(ux) : Infinity, Math.abs(uy) > 1e-6 ? (H * 0.5) / Math.abs(uy) : Infinity);
    if (jump.mode === 'charge') {
      zt = Math.exp(Math.log(z0) + (Math.log(zF) - Math.log(z0)) * C.chargeOut * smooth01(jump.charge01));
    } else if (jump.mode === 'flight') {
      zt = warp.hyper ? z0 * C.hyperFrac / C.hullFrac : zF;
      lead = C.leadFlight;
    } else if (warp.hyper && (jump.mode === 'exit' || trip.phase === 'po' || (trip.phase === 'skok' && warp.state === 'idle'))) {
      zt = Math.exp(Math.log(z0) + (Math.log(z0 * C.hyperFrac / C.hullFrac) - Math.log(z0)) * (jump.mode === 'exit' ? 1 - smooth01(jump.exitAge / Math.max(0.05, jump.tBrake)) : 0));
      lead = C.leadExit * (trip.phase === 'po' ? Math.max(0, 1 - trip.t / HOLD_END) : 1);
    } else if (jump.mode === 'exit' || trip.phase === 'po' || (trip.phase === 'skok' && warp.state === 'idle')) {
      // przylot: brzeg prawdziwej tarczy celu na targetFill drogi do krawędzi przed dziobem (bez celu — zwykły kadr)
      lead = C.leadExit * (trip.phase === 'po' ? Math.max(0, 1 - trip.t / HOLD_END) : 1);
      if (trip.to) {
        // droga statek → brzeg sylwetki celu na ekranie przy zoomie 1 (kula — koło o promieniu kuli)
        const dPx = Math.hypot(trip.to.x - ship.x, trip.to.y - ship.y) * sl - drawnRadius(trip.to, S.tilt);
        const aheadPx = reach * (1 + lead) * C.targetFill;
        zt = Math.min(z0, Math.max(zF * 0.4, aheadPx / Math.max(1, dPx)));
      }
    }
    if (!S.lead) lead = 0;
    const h = Math.max(0, dt);
    spring(camState, 'logZoom', 'vZoom', Math.log(Math.max(C.zoomMin, zt)), C.omegaZoom, h);
    spring(camState, 'leadX', 'vLeadX', lead * reach * ux, C.omegaLead, h);
    spring(camState, 'leadY', 'vLeadY', lead * reach * uy, C.omegaLead, h);
    const zoom = Math.exp(camState.logZoom);
    pose.x = ship.x; pose.y = ship.y; pose.angle = ship.angle;
    cam.x = ship.x + camState.leadX / zoom;
    cam.y = ship.y + camState.leadY / (zoom * ct);
    cam.zoom = zoom; cam.tilt = S.tilt; cam.roll = 0;
  }

  // -------------------------------------------------------------------------------------------------------------------
  // Soczewka (hak obrazu ciał planet3d.assets.js)
  const lensCtx = { beta: 0, exiting: false, angle: 0, shipX: 0, shipY: 0, camX: 0, camY: 0, zoom: 1, W: 1, H: 1, tiltCos: 1, targetId: null, hullHalf: 0, sl: 1 };
  let lensBeta = 0;
  if (lens) BODY_IMAGE.fn = (kind, id, x, y, r, out) => lens.image(kind, id, x, y, r, out);
  function commitLens() {
    const beta = S.lensOn && !warp.hyper ? isoLensBeta(jump) : 0;
    lensBeta = beta;
    if (!lens) return;
    if (!(beta > 1e-6)) { lens.reset(); return; }
    lensCtx.beta = beta;
    lensCtx.exiting = jump.mode === 'exit';
    lensCtx.angle = Math.atan2(warp.dirY, warp.dirX);
    lensCtx.shipX = pose.x; lensCtx.shipY = pose.y;
    lensCtx.camX = cam.x; lensCtx.camY = cam.y;
    lensCtx.zoom = cam.zoom;
    lensCtx.W = W; lensCtx.H = H; lensCtx.tiltCos = Math.cos(S.tilt);
    lensCtx.targetId = trip.to ? trip.to.id : null;
    // kieszeń kadłuba (planeta startu nie wchodzi tarczą pod kadłub): pół kadłuba + 15% długości, skrót kursu na ekranie
    lensCtx.hullHalf = HULL_LEN * 0.65;
    lensCtx.sl = Math.hypot(warp.dirX, warp.dirY * Math.cos(S.tilt));
    lens.frame(lensCtx);
  }

  // -------------------------------------------------------------------------------------------------------------------
  // Rekord klatki dla efektu (jeden obiekt, przepisywany co klatkę)
  const bodiesRec = [];
  const fr = {
    time: 0, dt: 0, x: 0, y: 0, angle: 0, hullLen: HULL_LEN, hullWid: HULL_WID,
    course: 0, ux: 1, uy: 0, jump, hyper: false, speed: 0, cruise: 0, driveSpeed: 0, flybyFactor: 1, zoneFactor: 1,
    beta: 0, lensOn: false, lensS: 1, imageSpeed: 0,
    camX: 0, camY: 0, zoom: 1, tilt: 0, viewW: 1, viewH: 1,
    route: { key: '', fromId: null, toId: null, startX: 0, startY: 0, endX: 0, endY: 0 },
    bodies: bodiesRec, flyBodies
  };
  function putBody(n, id, label, kind, x, y, r) {
    let b = bodiesRec[n];
    if (!b) { b = { id: '', label: '', kind: '', x: 0, y: 0, r: 0, along: 0, lateral: 0, isTarget: false, isOrigin: false }; bodiesRec[n] = b; }
    const ox = x - pose.x, oy = y - pose.y;
    b.id = id; b.label = label; b.kind = kind; b.x = x; b.y = y; b.r = r;
    b.along = ox * warp.dirX + oy * warp.dirY;
    b.lateral = -ox * warp.dirY + oy * warp.dirX;
    b.isTarget = !!trip.to && trip.to.id === id;
    b.isOrigin = !!trip.from && trip.from.id === id;
  }
  function makeFrame(dt) {
    const v = Math.hypot(ship.vx, ship.vy);
    fr.time = S.time; fr.dt = dt;
    fr.x = pose.x; fr.y = pose.y; fr.angle = pose.angle;
    fr.course = Math.atan2(warp.dirY, warp.dirX); fr.ux = warp.dirX; fr.uy = warp.dirY;
    fr.speed = v; fr.cruise = warp.cruise; fr.driveSpeed = driveSpeed(); fr.hyper = warp.hyper;
    fr.flybyFactor = warp.state === 'active' ? warp.flybyFactor : 1;
    fr.zoneFactor = warp.state === 'active' ? warp.zone : 1;
    fr.beta = lensBeta; fr.lensOn = lensBeta > 1e-6;
    // prędkość obrazu wzdłuż kursu: świat w soczewce przy statku płynie F'(0) · v = ((1 − β) + β · s) · v
    fr.lensS = lens && lens.params ? lens.params.s : 1;
    fr.imageSpeed = v * ((1 - lensBeta) + lensBeta * fr.lensS);
    fr.camX = cam.x; fr.camY = cam.y; fr.zoom = cam.zoom; fr.tilt = S.tilt; fr.viewW = W; fr.viewH = H;
    const rt = fr.route;
    rt.key = S.route; rt.fromId = trip.from ? trip.from.id : null; rt.toId = trip.to ? trip.to.id : null;
    rt.startX = trip.startX; rt.startY = trip.startY; rt.endX = trip.endX; rt.endY = trip.endY;
    let n = 0;
    for (let i = 0; i < planets.length; i++) { const p = planets[i]; putBody(n++, p.id, p.label, 'planet', p.x, p.y, bodyRadius(p)); }
    putBody(n++, 'sun', 'Słońce', 'sun', SUN.x, SUN.y, SUN.r);
    bodiesRec.length = n;
    return fr;
  }

  // -------------------------------------------------------------------------------------------------------------------
  // Obraz statku: model z Blendera w pozie renderu + przesunięcie / obrót samego obrazu
  let atlasBatches = [];
  let atlasScan = -1;
  function drawShip() {
    shipImg.dx = 0; shipImg.dy = 0; shipImg.dz = 0; shipImg.yaw = 0; shipImg.bank = 0; shipImg.pitch = 0;
    if (opts.shipImage) opts.shipImage(fr, shipImg);
    shipRec.x = pose.x + shipImg.dx;
    shipRec.y = pose.y + shipImg.dy;
    shipRec.angle = pose.angle + shipImg.yaw;
    ProxyModelFrame.list[0] = shipRec;
    ProxyModelFrame.count = 1;
    ProxyModelFrame.drawStandalone?.(cam.zoom);
    // przechył i pochylenie: obrót siatki partii Atlasa wokół środka obrazu (w partii jest tylko ten jeden okręt)
    if (atlasScan !== Core3D.scene.children.length) {
      atlasScan = Core3D.scene.children.length;
      atlasBatches = Core3D.scene.children.filter((o) => o.isMesh && /^proxy ruchu 3D: atlas /.test(o.name || ''));
    }
    const bank = shipImg.bank, pitch = shipImg.pitch, dz = shipImg.dz;
    for (const m of atlasBatches) {
      if (!(bank || pitch) || !m.visible) {
        let dirty = false;
        if (m.quaternion.w !== 1) { m.quaternion.set(0, 0, 0, 1); dirty = true; }
        if (dz && m.visible) { m.position.z = dz; dirty = true; }
        if (dirty) m.updateMatrixWorld();
        continue;
      }
      // q = obrót wokół osi kursu (scena: x, −y) o bank · obrót wokół osi w poprzek o pitch
      const ax = Math.cos(shipRec.angle), ay = -Math.sin(shipRec.angle);
      axisQuat(ax, ay, 0, bank, _qa);
      axisQuat(-ay, ax, 0, pitch, _qb);
      mulQuat(_qa, _qb, _q);
      m.quaternion.set(_q.x, _q.y, _q.z, _q.w);
      // środek obrazu w układzie partii (P) zostaje w miejscu: pozycja = początek + P − R·P (początek ustawia partia)
      const px = shipRec.x - m.position.x, py = -shipRec.y - m.position.y;
      rotByQuat(_q, px, py, 0, _rp);
      m.position.set(m.position.x + px - _rp.x, m.position.y + py - _rp.y, -_rp.z + dz);
      m.updateMatrixWorld();
    }
  }

  function frame(realDt) {
    const t0 = performance.now();
    S.frame++;
    const gameDt = S.paused ? 0 : realDt * S.timeScale;
    S.fxMs += gameDt * 1000;
    if (gameDt > 0) {
      const n = Math.max(1, Math.ceil(gameDt / PHYS_MAX_DT - 1e-9));
      const h = gameDt / n;
      for (let i = 0; i < n; i++) physicsStep(h);
    }
    updateJump();
    stepCamera(gameDt);
    SimClock.beginRender(1, PHYS_MAX_DT, S.paused || gameDt <= 0);
    Core3D.fxNowMs = S.fxMs;
    // klatka efektów = klatka sceny (jak worker: numer strony) — krok Core3D.fx biegnie raz na każdą klatkę sceny, także
    // gdy harness liczy kilka klatek w jednym zadaniu (inaczej raz na klatkę rAF)
    Core3D.fxFrameKey = S.frame;
    commitLens();
    Core3D.syncCamera(cam);
    window.updatePlanets3D(gameDt, cam);
    makeFrame(gameDt);
    effect.setFrame(fr);
    drawShip();
    Core3D.render();
    updateHud();
    S.cpuMs = S.cpuMs * 0.9 + (performance.now() - t0) * 0.1;
  }

  // -------------------------------------------------------------------------------------------------------------------
  // HUD
  function phaseLabel() {
    if (warp.state === 'charging') return 'ŁADOWANIE';
    if (warp.state === 'active') {
      if (S.time - trip.kickT < 0.45) return 'KOP';
      return warp.flybyFactor < 0.6 ? 'LOT · przelot przy ciele (zwolnienie)' : 'LOT';
    }
    const r = warp.ramp;
    if (r && r.active) return r.age < r.tSlowEnd ? 'WYJŚCIE · zwolnienie' : (r.age < r.tBrake ? 'WYJŚCIE · wlot' : 'WYJŚCIE · hamowanie');
    if (trip.phase === 'skok' || trip.phase === 'po') return Math.hypot(ship.vx, ship.vy) > FLIGHT.maxSpeed + 1 ? 'ŚLIZG Z PĘDEM' : 'PO PRZYLOCIE';
    return 'POSTÓJ';
  }
  let hudN = 0;
  function updateHud() {
    if (++hudN % 6) return;
    const v = Math.hypot(ship.vx, ship.vy);
    const info = Core3D.lastFrameRenderInfo?.total || Core3D.renderer?.info?.render || {};
    const L = [];
    L.push(`<b>${(1000 / Math.max(1, S.frameMs)).toFixed(0)} FPS</b> · CPU ${S.cpuMs.toFixed(2)} ms · GPU ${(Number(Core3D.gpuFrameMs) || 0).toFixed(2)} ms · draw ${info.drawCalls ?? info.calls ?? 0}${S.paused ? ' · <span class="warn">PAUZA</span>' : ''}${S.timeScale !== 1 ? ` · czas ×${S.timeScale}` : ''}`);
    L.push(`faza       ${phaseLabel()}`);
    L.push(`prędkość   ${v >= 10000 ? `${(v / 1000).toFixed(1)} tys.` : v.toFixed(0)} j/s${warp.state === 'active' ? `  (przelot ${(warp.cruise / 1000).toFixed(0)} tys. × strefa ${warp.zone.toFixed(1)} × zwolnienie ${warp.flybyFactor.toFixed(2)})` : ''}`);
    L.push(`trasa      ${ROUTES[S.route].label} · kurs ${COURSE_DIRS[S.dir].small} · plan ${trip.planTime.toFixed(1)} s · do końca ${(Math.hypot(trip.endX - ship.x, trip.endY - ship.y) / 1000).toFixed(0)} tys. j.`);
    L.push(S.kind === 'hyper'
      ? `napęd      ${HYPERCRUISE_ENGINES[`hypercruise_${S.drive}`].label} — ${(HYPERCRUISE_ENGINES[`hypercruise_${S.drive}`].vmax / 1000).toFixed(0)} tys. j/s (hipercruise)`
      : `napęd      ${WARP_DRIVES[`warp_${S.drive}`].label} — ${(driveSpeed() / 1000).toFixed(0)} tys. j/s`);
    L.push(`kamera     ${S.tilt > 0 ? 'pochylona 40°' : 'z góry'} · ${S.lead ? 'kadr lotu z odsunięciem' : 'statek w środku'} · zoom ${cam.zoom.toFixed(4)}`);
    if (lens) L.push(`świat      ${S.lensOn ? `soczewka · β ${lensBeta.toFixed(2)}` : '<span class="warn">prawdziwy (bez soczewki)</span>'}`);
    if (opts.hudLines) opts.hudLines(L, fr);
    page.hud.innerHTML = L.join('\n');
  }

  // -------------------------------------------------------------------------------------------------------------------
  // Panel
  const allButtons = [];
  let panelBox = null;
  function addGroup(title, cols, buttons, parent = page.panel) {
    if (title) parent.appendChild(el('h2', {}, title));
    const box = el('div', { class: `wi-btns c${cols}`, style: `--cols:${cols}` });
    for (const b of buttons) {
      const btn = el('button', b.title ? { title: b.title } : {}, `${b.label}${b.kbd ? `<kbd>${b.kbd}</kbd>` : ''}${b.small ? `<small>${b.small}</small>` : ''}`);
      if (b.big) btn.classList.add('big');
      btn.addEventListener('click', () => { b.click(); syncPanel(); });
      box.appendChild(btn);
      allButtons.push({ btn, on: b.on || null });
    }
    parent.appendChild(box);
    return box;
  }
  function syncPanel() { for (const b of allButtons) if (b.on) b.btn.classList.toggle('on', !!b.on()); }

  const api = {
    route(key) { if (!ROUTES[key]) return false; S.route = key; applyLayout(); restartTrip(); syncPanel(); return true; },
    dir(key) { if (!COURSE_DIRS[key]) return false; S.dir = key; applyLayout(); restartTrip(); syncPanel(); return true; },
    drive(key) { if (!DRIVES.includes(key)) return false; S.drive = key; restartTrip(); syncPanel(); return true; },
    tilt(on) { S.tilt = on ? TILT : 0; syncPanel(); return S.tilt; },
    lead(on) { S.lead = !!on; syncPanel(); return S.lead; },
    lensOn(on) { S.lensOn = !!lens && !!on; syncPanel(); return S.lensOn; },
    kind(k) {
      if (k !== 'warp' && (k !== 'hyper' || opts.hyper !== true)) return false;
      S.kind = k; restartTrip(); syncPanel(); return true;
    },
    flyby(p) { Object.assign(S.flyby, p || {}); return { ...S.flyby }; },
    jumpNow() {
      if (trip.phase === 'start' && warp.state === 'idle') beginCharge();
      else restartTrip(true);
      syncPanel();
    },
    loop(on) { S.loop = on === undefined ? !S.loop : !!on; syncPanel(); return S.loop; },
    pause(on) { S.paused = on === undefined ? !S.paused : !!on; syncPanel(); return S.paused; },
    slow(on) { S.timeScale = (on === undefined ? S.timeScale === 1 : !!on) ? 0.25 : 1; syncPanel(); return S.timeScale; },
    clean() { document.body.classList.toggle('clean'); },
    syncPanel,
    addGroup: (title, cols, buttons) => addGroup(title, cols, buttons, panelBox || page.panel),
    get panelBox() { return panelBox; }
  };

  function buildPanel() {
    addGroup(null, 2, [
      { label: 'Skocz teraz', kbd: 'spacja', big: true, click: api.jumpNow },
      { label: 'Pętla skoków', small: 'wył. — lot ręczny po przylocie', on: () => S.loop, click: () => api.loop() }
    ]);
    if (opts.hyper === true) {
      addGroup('Napęd skoku', 2, [
        { label: 'Warp', small: 'skok z soczewką', on: () => S.kind === 'warp', click: () => api.kind('warp') },
        { label: 'Hipercruise', small: 'przelot, bez soczewki', on: () => S.kind === 'hyper', click: () => api.kind('hyper') }
      ]);
    }
    addGroup('Kierunek kursu na ekranie', 4, Object.entries(COURSE_DIRS).map(([k, d], i) => ({
      label: d.label, small: d.small, title: `klawisz ${i + 1}`, on: () => S.dir === k, click: () => api.dir(k)
    })));
    addGroup('Trasa', 1, Object.entries(ROUTES).map(([k, r]) => ({
      label: r.label, small: r.small, kbd: { jowisz: 'J', nad: 'M', proznia: 'P' }[k], on: () => S.route === k, click: () => api.route(k)
    })));
    if (lens) {
      addGroup('Świat', 2, [
        { label: 'Soczewka', kbd: 'L', small: opts.lensSmall || 'daleko mała, przy mijaniu duża', on: () => S.lensOn, click: () => api.lensOn(true) },
        { label: 'Świat prawdziwy', kbd: 'L', small: 'bez soczewki (porównanie)', on: () => !S.lensOn, click: () => api.lensOn(false) }
      ]);
    }
    // miejsce na grupy efektu
    panelBox = el('div', { class: 'wi-effect' });
    page.panel.appendChild(panelBox);
    for (const g of opts.groups || []) addGroup(g.title, g.cols || 1, g.buttons, panelBox);
    addGroup('Napęd', 3, DRIVES.map((k) => ({
      label: `Mk ${k === 'mk1' ? 'I' : k === 'mk2' ? 'II' : 'III'}`, small: `${(WARP_DRIVES[`warp_${k}`].speed / 1000).toFixed(0)} tys. j/s`,
      on: () => S.drive === k, click: () => api.drive(k)
    })));
    addGroup('Kamera', 2, [
      { label: 'Pochylona 40°', kbd: 'K', small: 'jak w grze', on: () => S.tilt > 0, click: () => api.tilt(true) },
      { label: 'Z góry', kbd: 'K', small: 'bez pochylenia', on: () => !(S.tilt > 0), click: () => api.tilt(false) },
      { label: 'Kadr lotu', kbd: 'F', small: 'statek odsunięty przeciw kursowi', on: () => S.lead, click: () => api.lead(true) },
      { label: 'Statek w środku', kbd: 'F', small: 'bez odsunięcia', on: () => !S.lead, click: () => api.lead(false) }
    ]);
    addGroup('Czas', 2, [
      { label: 'Pauza', kbd: 'Esc', on: () => S.paused, click: () => api.pause() },
      { label: 'Zwolnienie ×0,25', kbd: 'T', on: () => S.timeScale !== 1, click: () => api.slow() },
      { label: 'Bez paneli', kbd: 'H', click: api.clean }
    ]);
    page.panel.appendChild(el('div', { class: 'hint' }, 'Między skokami: W / S — ciąg wzdłuż dzioba, A / D — obrót. Kółko — kadr postoju.'));
    syncPanel();
  }

  function bindInput() {
    addEventListener('keydown', (e) => {
      if (e.target && e.target.tagName === 'INPUT') return;
      const k = e.key.toLowerCase();
      if (k in S.keys) { S.keys[k] = true; e.preventDefault(); return; }
      if (e.repeat) return;
      const map = {
        ' ': api.jumpNow, k: () => api.tilt(!(S.tilt > 0)), l: () => api.lensOn(!S.lensOn), f: () => api.lead(!S.lead),
        1: () => api.dir('gora'), 2: () => api.dir('prawo'), 3: () => api.dir('dol'), 4: () => api.dir('skos'),
        j: () => api.route('jowisz'), m: () => api.route('nad'), p: () => api.route('proznia'),
        escape: () => api.pause(), t: () => api.slow(), h: api.clean
      };
      const a = map[k];
      if (a) { e.preventDefault(); a(); syncPanel(); }
    });
    addEventListener('keyup', (e) => { const k = e.key.toLowerCase(); if (k in S.keys) S.keys[k] = false; });
    addEventListener('blur', () => { for (const k in S.keys) S.keys[k] = false; });
    page.gl.addEventListener('wheel', (e) => {
      e.preventDefault();
      camTune.hullFrac = Math.max(0.05, Math.min(0.9, camTune.hullFrac * Math.exp(-e.deltaY * 0.0012)));
    }, { passive: false });
    addEventListener('resize', () => {
      W = innerWidth; H = innerHeight;
      page.gl.width = W; page.gl.height = H;
      Core3D.resize(W, H);
    });
  }

  // -------------------------------------------------------------------------------------------------------------------
  // Pętla, harness, start
  let lastNow = 0;
  function loop(now) {
    const dt = lastNow ? Math.min(0.1, (now - lastNow) / 1000) : 1 / 60;
    lastNow = now;
    S.frameMs = S.frameMs * 0.9 + dt * 1000 * 0.1;
    frame(dt);
    if (!TEST) requestAnimationFrame(loop);
  }

  const harness = {
    ready: false, S, warp, trip, jump, ship, api, effect, lens, frameRecord: fr, camTune,
    get cam() { return { ...cam }; },
    get beta() { return lensBeta; },
    keys(state) { Object.assign(S.keys, state || {}); return { ...S.keys }; },
    /** n klatek po 1/fps s (zegar z tego wywołania; co 8 klatek oddaje wątek). */
    async runFrames(n = 1, fps = 60) {
      for (let i = 0; i < n; i++) {
        frame(1 / fps);
        if ((i % 8) === 7) await new Promise((ok) => requestAnimationFrame(() => ok()));
      }
      return true;
    },
    /** Klatki aż do spełnienia warunku albo limitu; zwraca liczbę klatek (−1 — limit). */
    async until(cond, max = 4000, fps = 60) {
      for (let i = 0; i < max; i++) {
        if (cond(this)) return i;
        frame(1 / fps);
        if ((i % 8) === 7) await new Promise((ok) => requestAnimationFrame(() => ok()));
      }
      return -1;
    },
    stats() {
      return {
        phase: phaseLabel(), mode: jump.mode, time: +S.time.toFixed(2), v: Math.round(Math.hypot(ship.vx, ship.vy)),
        beta: +lensBeta.toFixed(3), cruise: Math.round(warp.cruise), planTime: +trip.planTime.toFixed(2),
        flyby: +warp.flybyFactor.toFixed(3), zoom: +cam.zoom.toFixed(5), gpuMs: +(Number(Core3D.gpuFrameMs) || 0).toFixed(3),
        lens: lens && lens.stats ? { ...lens.stats } : null
      };
    }
  };
  window.__warpIso = harness;

  try {
    if (!(await Core3D.ready)) {
      document.getElementById('wi-nogpu').style.display = 'flex';
      document.getElementById('wi-nogpu-detail').textContent = Core3D.gpuError || 'brak adaptera WebGPU';
      document.getElementById('wi-loading').style.display = 'none';
      harness.error = 'webgpu';
      return harness;
    }
    // planety (obiekty danych stałe — trasa i kurs przestawiają ich x, y)
    const { planets: list, auInWorldUnits } = systemLayout(ROUTES.jowisz.marsLateral);
    window.WORLD_UNITS_PER_AU = auInWorldUnits;
    for (const p of list) {
      if (p.baseR == null) p.baseR = p.r;
      p.x = SUN_BASE.x + Math.cos(p.angle) * p.orbitRadius;
      p.y = SUN_BASE.y + Math.sin(p.angle) * p.orbitRadius;
      p.label = p.name.charAt(0).toUpperCase() + p.name.slice(1);
    }
    planets = list;
    window.planets = planets;
    window.initPlanets3D(planets, SUN);
    // efekt po planetach (stałe światła sceny przed pierwszą kompilacją — reguła webgpu-tsl), przed rozgrzewką
    effect.init(api);
    await prepareShipModels3D({ timeoutMs: 20000 });
    applyLayout();
    restartTrip();
    buildPanel();
    bindInput();
    frame(1 / 60);
    await Core3D.warmup.flush?.({ timeoutMs: 15000 });
    document.getElementById('wi-loading').style.display = 'none';
    harness.ready = true;
    if (!TEST) requestAnimationFrame(loop);
  } catch (err) {
    reportError(err.stack || String(err));
  }
  return harness;
}
