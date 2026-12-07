// dema/warp-tunel-obraz/scena.js
//
// DEMO „TUNEL WG OBRAZÓW” (2026-12-04): skok warp Atlasa w rzucie izometrycznym gry (kamera ortho pochylona 40°, bez obrotu
// kadru — cam.roll zawsze 0) w wijącym się tunelu odtwarzającym obrazy-wzory (.tmp/warp-inspiracje/tunel-*.png):
// koryto z ciemnogranatowej włóknistej materii z niebieskimi żyłami płynącymi ku rufie, rzadkie łuki nad statkiem, okno
// przy planecie (ściana rzednie w smugi, prawdziwa planeta w prawdziwej skali), wyjście — rozdarcie przy dziobie, błysk,
// jedna fala refrakcji. Własna scena od zera na dzisiejszej grze: Core3D, planety i niebo gry (planet3d.assets.js), model
// Atlasa z Blendera, fizyka skoku z src/game/warpDrive.js (skok.js), napędy z src/data/driveModes.js.
//
// Pętla: fizyka 60 Hz (krok stały), obraz z pozy interpolowanej (ta sama dla modelu, tunelu, kamery i świateł), czas klatki
// z znacznika rAF (window.__frameNowMs → Core3D.frameNowMs()). Harness (`?test=1`): window.__tunel — klatki wirtualne.

import * as THREE from 'three/webgpu';
import { Core3D } from '../../src/3d/core3d.js';
import '../../src/3d/planet3d.assets.js';
import { buildSystemMap, SYSTEM_MAP_CONSTANTS } from '../../src/data/systemMap.js';
import { BELT_DEFINITIONS, getOutermostBeltEdgeAu } from '../../src/data/asteroidTypes.js';
import { DEFAULT_PLANET_SCALE } from '../../src/config/constants.js';
import { WARP_DRIVES, WARP_DRIVE } from '../../src/data/driveModes.js';
import { WARP_FLYBY_DEFAULTS, WARP_SLOW_FLOOR } from '../../src/game/warpDrive.js';
import {
  TUNEL_OS, TUNEL_FAZY, ZAKRETY, ZAKRETY_IDS, visibleSpeed, bendModes, shipImagePose, bodyWindow, mouthFront,
  closeFront, tearFront, smoother01, clamp01
} from './tunelOs.js';
import { SkokAtlasa, FAZA, SKOK, budujTrase, placeTarget, KURSY, SLONCE, TARGET_ID } from './skok.js';
import { setShipLightLook } from '../../src/3d/ships3d/shipLight3D.tsl.js';
import { Tunel3D } from './tunel3d.js';
import { Atlas3D } from './atlas3d.js';
import { fxRandom } from '../../src/3d/fx/fxRandom.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const TEST = params.get('test') === '1';
const DEG = Math.PI / 180;
const TILT = 40 * DEG;

// ---------------------------------------------------------------------------
// Błędy (harness czyta window.__tunel.errors)
// ---------------------------------------------------------------------------
const errors = [];
function reportError(text) {
  errors.push(String(text).slice(0, 2000));
  const el = $('err');
  if (el) { el.style.display = 'block'; el.textContent += `${text}\n`; }
  console.error(text);
}
addEventListener('error', (e) => reportError(`JS: ${e.message} @ ${e.filename}:${e.lineno}`));
addEventListener('unhandledrejection', (e) => reportError(`Promise: ${e.reason?.stack || e.reason}`));

// ---------------------------------------------------------------------------
// Stan dema (przyciski)
// ---------------------------------------------------------------------------
/** Głębsze zwolnienie przy planecie (wariant do oceny — stałe gry bez zmian): 5% prędkości zamiast 15%. */
export const FLYBY_GLEBSZE = Object.freeze({ ...WARP_FLYBY_DEFAULTS, depth: 0.95 });
export const FLOOR_GLEBSZE = 0.05;

const opts = {
  kurs: KURSY[params.get('kurs')] ? params.get('kurs') : 'skos',
  trasa: params.get('trasa') === 'proznia' ? 'proznia' : 'planeta',
  naped: WARP_DRIVES[params.get('naped')] ? params.get('naped') : 'warp_mk2',
  zakrety: ZAKRETY_IDS.includes(params.get('zakrety')) ? params.get('zakrety') : 'plynie',
  zwolnienie: params.get('zwolnienie') === 'glebsze' ? 'glebsze' : 'gra',
  kamera: params.get('kamera') === 'zgory' ? 'zgory' : 'pochylona',
  panel: 'widoczny',
  pauza: false
};

// ---------------------------------------------------------------------------
// Świat: Słońce i planety gry (dane z mapy układu — promienie jak w grze), miejsca z trasy dema
// ---------------------------------------------------------------------------
const SUN = {
  x: SLONCE.x, y: SLONCE.y, r: SYSTEM_MAP_CONSTANTS.sunRadius,
  color: { core: '#ffe88a', mid: '#ffbe3b', rim: '#ff8c1a' },
  corona: { rays: 72, jitter: 0.35, length: 0.85, pulse: 0.22, haze: 2.8 },
  seed: 93731
};
function planetData() {
  const belt = getOutermostBeltEdgeAu(BELT_DEFINITIONS);
  const { planets, auInWorldUnits } = buildSystemMap(belt, { planetScale: DEFAULT_PLANET_SCALE, sunRadius: SUN.r });
  window.WORLD_UNITS_PER_AU = auInWorldUnits;
  window.AU_IN_WORLD_UNITS = auInWorldUnits;
  const pick = (id, label) => {
    const p = planets.find((q) => q.id === id);
    if (p.baseR == null) p.baseR = p.r;
    p.label = label;
    return p;
  };
  return { neptune: pick('neptune', 'Neptun'), target: pick(TARGET_ID, 'Saturn') };
}

// ---------------------------------------------------------------------------
// Kanwa, kamera
// ---------------------------------------------------------------------------
const glCanvas = $('webgl-layer');
let W = innerWidth;
let H = innerHeight;
const cam = { x: 0, y: 0, zoom: 0.14, targetZoom: 0.14, tilt: TILT, roll: 0, mode: 'ship', addShake() {} };
let zoomMul = 1;
window.camera = cam;
window.SUN = SUN;
window.warp = { state: 'idle', isBusy() { return false; } };
const shipView = { x: 0, y: 0, pos: { x: 0, y: 0 }, vel: { x: 0, y: 0 }, angle: 0, w: 1700, h: 600 };
window.ship = shipView;

/** Zoom: Atlas ≈ 22% wysokości kadru (wzory: ~1/8 szerokości kadru 16:9). */
function baseZoom(h) { return 0.222 * h / 1700; }

// ---------------------------------------------------------------------------
// Moduły
// ---------------------------------------------------------------------------
const skok = new SkokAtlasa({ driveId: opts.naped });
const tunel = new Tunel3D();
const atlas = new Atlas3D();
let planets = null;
let route = null;

// Stan obrazu (CPU, czas klatki)
const vis = {
  flow: 0, bendPhase: 0, tilt: TILT, lastNowMs: NaN, simAcc: 0,
  prevX: 0, prevY: 0, prevV: 0, prevT: 0,
  director: 'idle', holdT: 0, loops: 0,
  win: { open: 0, factor: 1, gate: 0, u: 0, half: 1000, soft: 1000 },
  pose: { yaw: 0, bank: 0, lat: 0 },
  flashDone: false,
  planetInFrame: 0, planetSeenT: 0,
  last: { x: 0, y: 0, v: 0, tR: 0, kickAge: NaN, vVis: 0, amp: 0, frameLen: 0 }
};
const _view = { cosT: 1, halfW: 1, halfH: 1 };
const _bm = { amp: 0, wP: 0, wS: 0, near: 0, far: 0 };

function applyRoute() {
  route = budujTrase(opts.kurs, opts.trasa);
  skok.setDrive(opts.naped);
  if (opts.zwolnienie === 'glebsze') skok.setFlyby(FLYBY_GLEBSZE, FLOOR_GLEBSZE);
  else skok.setFlyby(WARP_FLYBY_DEFAULTS, WARP_SLOW_FLOOR);
  skok.setRoute(route);
  placePlanets();
  vis.prevX = skok.x; vis.prevY = skok.y; vis.prevV = skok.speed; vis.prevT = skok.t;
  vis.simAcc = 0;
  vis.flow = 0;
  // nowy skok — inne zakręty i łuki (fxRandom, nie Math.random)
  vis.bendPhase = 7000 + Math.floor(fxRandom.next() * 60000);
  tunel.reseedArcs(vis.bendPhase);
  vis.flashDone = false;
  vis.planetInFrame = 0;
  vis.director = 'idle';
  vis.holdT = 0;
}

/** Planety w miejscach trasy: Neptun z boku kursu (okno), Saturn przed dziobem w chwili przylotu (miejsce z pochylenia kamery). */
function placePlanets() {
  if (!planets || !route) return;
  planets.neptune.x = route.fly.x; planets.neptune.y = route.fly.y;
  if (route.rodzaj === 'proznia') { planets.target.x = route.target.x; planets.target.y = route.target.y; return; }
  const p = placeTarget(route, opts.kamera === 'zgory' ? 0 : TILT, SLONCE);
  planets.target.x = p.x; planets.target.y = p.y;
}

// ---------------------------------------------------------------------------
// Klatka: fizyka (60 Hz) → poza renderu → rekord tunelu → kamera → Core3D
// ---------------------------------------------------------------------------
const IDLE_HOLD = 1.3;       // [s] przed skokiem — przestrzeń bez tunelu
const FIRST_HOLD = 0.5;      // [s] pierwszy skok po otwarciu
const AFTER_HOLD = 3.4;      // [s] po przylocie (od zdarzenia przylotu) — potem pętla od nowa

function stepSim(dt) {
  if (opts.pauza) return;
  vis.simAcc += dt;
  let n = 0;
  while (vis.simAcc >= SKOK.dt && n < 12) {
    vis.prevX = skok.x; vis.prevY = skok.y; vis.prevV = skok.speed; vis.prevT = skok.t;
    skok.step(SKOK.dt);
    vis.simAcc -= SKOK.dt;
    n++;
    // reżyser pętli (czas symulacji)
    if (vis.director === 'idle') {
      vis.holdT += SKOK.dt;
      if (vis.holdT >= (vis.loops === 0 ? FIRST_HOLD : IDLE_HOLD)) { skok.jump(); vis.director = 'jump'; }
    } else if (vis.director === 'jump' && skok.tBrake >= 0 && skok.t - skok.tBrake >= AFTER_HOLD) {
      vis.loops++;
      applyRoute();
      return;
    }
  }
  if (n >= 12) vis.simAcc = 0;
}

function frameRecord(dtFrame, nowMs) {
  const fr = tunel.fr;
  const a = clamp01(vis.simAcc / SKOK.dt);
  const x = vis.prevX + (skok.x - vis.prevX) * a;
  const y = vis.prevY + (skok.y - vis.prevY) * a;
  const v = vis.prevV + (skok.speed - vis.prevV) * a;
  const tR = vis.prevT + (skok.t - vis.prevT) * a;
  const dirX = skok.dirX;
  const dirY = skok.dirY;
  const L = skok.L;
  // kadr (j. ekranu; płaszczyzna: pion / cos)
  const tilt = vis.tilt;
  const cosT = Math.cos(tilt);
  const zoom = cam.zoom;
  const halfW = W * 0.5 / zoom;
  const halfH = H * 0.5 / zoom;
  const hy = halfH / Math.max(0.2, cosT);
  const frameLen = 2 * (Math.abs(dirX) * halfW + Math.abs(dirY) * hy);
  const halfAcross = Math.abs(dirY) * halfW + Math.abs(dirX) * hy;
  // okno przy mijanej planecie (funkcja zwolnienia gry + bramka kadru)
  const w = vis.win;
  const flying = skok.faza === FAZA.FLIGHT || skok.faza === FAZA.EXIT;
  if (route && route.bodies.length && flying) {
    _view.cosT = cosT; _view.halfW = halfW; _view.halfH = halfH;
    bodyWindow(route.fly, x, y, dirX, dirY, _view, skok.flyby, w);
  } else { w.open = 0; w.factor = 1; w.gate = 0; }
  // czas planety w kadrze (raport)
  if (route && route.bodies.length) {
    const ox = Math.max(0, Math.abs(route.fly.x - x) - halfW);
    const oy = Math.max(0, Math.abs((route.fly.y - y) * cosT) - halfH);
    if (Math.sqrt(ox * ox + oy * oy) < route.fly.rDisp && flying) vis.planetInFrame += dtFrame;
  }
  // prędkość widoczna, fazy wzoru i zakrętów (całkowane na CPU czasem klatki)
  const vVis = visibleSpeed(v, w.open);
  const kickAge = skok.tKick >= 0 ? tR - skok.tKick : NaN;
  const tunnelLive = skok.faza === FAZA.CHARGE || skok.faza === FAZA.FLIGHT || skok.faza === FAZA.EXIT
    || (skok.tBrake >= 0 && tR - skok.tBrake < TUNEL_FAZY.tearTime + TUNEL_FAZY.tearFade + 0.2);
  if (tunnelLive && !opts.pauza) {
    vis.flow += vVis * dtFrame;
    vis.bendPhase += vVis * TUNEL_OS.bendFrac * dtFrame;
  }
  const mode = ZAKRETY_IDS.indexOf(opts.zakrety);
  const bm = bendModes(mode, kickAge, skok.exitIn, w.open, TUNEL_OS, _bm, 0.45 * frameLen);
  const amp = bm.amp;
  shipImagePose(vis.bendPhase, amp, mode, vVis * TUNEL_OS.bendFrac, TUNEL_OS, vis.pose, bm.wP);
  // fazy
  fr.on = tunnelLive;
  fr.x = x; fr.y = y; fr.dirX = dirX; fr.dirY = dirY; fr.hullLen = L;
  fr.time = nowMs * 0.001;
  fr.tilt = tilt; fr.jPerPx = 1 / zoom; fr.frameLen = frameLen; fr.halfAcross = halfAcross;
  fr.flow = vis.flow; fr.bendPhase = vis.bendPhase; fr.amp = amp; fr.mode = mode; fr.wP = bm.wP; fr.wS = bm.wS;
  fr.near = bm.near; fr.far = bm.far;
  fr.winOpen = w.open; fr.winU = w.u; fr.winHalf = w.half; fr.winSoft = w.soft;
  fr.tearOn = 0; fr.tearFront = 1e7; fr.tearAge = 0;
  fr.flashK = 0; fr.shockOn = false; fr.rimK = 0;
  fr.presSoft = 1600;
  if (skok.faza === FAZA.CHARGE) {
    const c = clamp01(skok.charge / WARP_DRIVE.chargeTime);
    fr.presEdge = mouthFront(c, frameLen, L);
    fr.wallAlpha = smoother01(c * 1.25);
    fr.veilAlpha = 0.55 * smoother01(c);
    fr.rimU = fr.presEdge; fr.rimW = 600; fr.rimK = 1.0 * smoother01(c * 2);
    fr.lightK = 0.5 * c;
  } else if (kickAge >= 0) {
    fr.presEdge = closeFront(kickAge, frameLen, L);
    fr.wallAlpha = 1;
    fr.veilAlpha = 1;
    const edgeInFrame = fr.presEdge > -0.5 * frameLen - 2000;
    fr.rimU = fr.presEdge; fr.rimW = 550; fr.rimK = edgeInFrame ? 0.9 : 0;
    fr.lightK = 1;
    const tearAge = skok.tBrake >= 0 ? tR - skok.tBrake : -1;
    if (tearAge >= 0) {
      fr.tearOn = 1;
      fr.tearAge = tearAge;
      fr.tearFront = tearFront(tearAge, frameLen, L);
      fr.tearSpeed = (L * 0.5 + 0.6 * frameLen) / TUNEL_FAZY.tearTime;
      fr.lightK = Math.max(0, 1 - tearAge / 0.5);
      // błysk przy dziobie i jedna fala refrakcji — w chwili przylotu (jedno zdarzenie)
      const fl = Math.max(0, 1 - tearAge / TUNEL_FAZY.flashTime);
      fr.flashK = 4.2 * fl * fl;
      fr.flashR = L * 0.3;
      fr.flashU = L * 0.5 + 60;
      fr.flashZ = 140;
      if (!vis.flashDone) { fr.flashEvent = true; vis.flashDone = true; }
      const sa = tearAge / 0.75;
      if (sa < 1) {
        fr.shockOn = true;
        fr.shockR = L * (0.66 + 1.9 * Math.sqrt(sa));
        fr.shockW = L * 0.24;
        fr.shockPx = 22 * (1 - sa) * (1 - sa);
      }
    }
  } else {
    fr.presEdge = 1e7; fr.wallAlpha = 0; fr.veilAlpha = 0; fr.lightK = 0;
  }
  const last = vis.last;
  last.x = x; last.y = y; last.v = v; last.tR = tR; last.kickAge = kickAge; last.vVis = vVis; last.amp = amp; last.frameLen = frameLen;
  return last;
}

function updateCamera(dtFrame, x, y) {
  const target = opts.kamera === 'zgory' ? 0 : TILT;
  vis.tilt += (target - vis.tilt) * (1 - Math.exp(-dtFrame / 0.12));
  if (Math.abs(target - vis.tilt) < 1e-4) vis.tilt = target;
  cam.tilt = vis.tilt;
  cam.roll = 0;
  cam.zoom = baseZoom(H) * zoomMul;
  cam.targetZoom = cam.zoom;
  cam.x = x;
  cam.y = y;
}

function tick(dtFrame, nowMs, render = true) {
  // zegar klatki: znacznik rAF strony → Core3D.frameNowMs() — ten sam czas dla fizyki dema, tunelu, kroków efektów i modelu
  window.__frameNowMs = nowMs;
  nowMs = Core3D.frameNowMs();
  stepSim(dtFrame);
  const r = frameRecord(dtFrame, nowMs);
  updateCamera(dtFrame, r.x, r.y);
  // model: poza renderu (fizyka) + obraz w zakręcie
  const angle = Math.atan2(skok.dirY, skok.dirX);
  atlas.setPose(r.x, r.y, angle, vis.pose.yaw, vis.pose.bank);
  // żar dysz i struga: lot — pełna, ładowanie — narasta, wyjście i ślizg — gaśnie do przelotowej
  const c01 = clamp01(skok.charge / WARP_DRIVE.chargeTime);
  let eng = 0.75; let pp = 0.45; let pl = 240;
  if (skok.faza === FAZA.CHARGE) { eng = 0.75 + 0.85 * c01; pp = 0.45 + 0.75 * c01; pl = 240 + 500 * c01; }
  else if (skok.faza === FAZA.FLIGHT) { eng = 1.6; pp = 1.25; pl = 980; }
  else if (skok.faza === FAZA.EXIT) { const k = clamp01((r.tR - skok.tExit) / 1.2); eng = 1.6 - 0.7 * k; pp = 1.25 - 0.6 * k; pl = 980 - 560 * k; }
  atlas.setEngine(eng, pp, pl);
  shipView.x = shipView.pos.x = r.x; shipView.y = shipView.pos.y = r.y;
  shipView.vel.x = skok.dirX * r.v; shipView.vel.y = skok.dirY * r.v; shipView.angle = angle;
  if (!render) return;
  Core3D.syncCamera(cam);
  window.updatePlanets3D(dtFrame, cam);
  Core3D.render();
}

function loop(t) {
  window.__frameNowMs = t;
  const now = Core3D.frameNowMs();
  const dt = Number.isFinite(vis.lastNowMs) ? Math.min(0.1, Math.max(0, (now - vis.lastNowMs) * 0.001)) : 1 / 60;
  vis.lastNowMs = now;
  try { tick(dt, now, true); } catch (err) { reportError(err?.stack || String(err)); return; }
  updateHud();
  requestAnimationFrame(loop);
}

// ---------------------------------------------------------------------------
// Panel
// ---------------------------------------------------------------------------
const GROUPS = [
  { key: 'kurs', label: 'Kurs', items: Object.entries(KURSY).map(([id, k]) => [id, k.label]) },
  { key: 'trasa', label: 'Trasa', items: [['planeta', 'Przelot przy planecie'], ['proznia', 'Lot w próżni']] },
  { key: 'naped', label: 'Napęd', items: Object.entries(WARP_DRIVES).map(([id, d]) => [id, d.short]) },
  { key: 'zakrety', label: 'Zakręty', items: [['plynie', 'Statek płynie zakrętami'], ['prosto', 'Statek prosto, tunel prostuje się'], ['prosty', 'Tunel prosty']] },
  { key: 'zwolnienie', label: 'Zwolnienie przy planecie', items: [['gra', 'Jak w grze (15%)'], ['glebsze', 'Głębsze (5%)']] },
  { key: 'kamera', label: 'Kamera (K)', items: [['pochylona', 'Pochylona 40°'], ['zgory', 'Z góry']] }
];
function buildPanel() {
  const root = $('panel-groups');
  for (const g of GROUPS) {
    const box = document.createElement('div');
    box.className = 'grp';
    const lab = document.createElement('div');
    lab.className = 'lab';
    lab.textContent = g.label;
    box.appendChild(lab);
    const row = document.createElement('div');
    row.className = 'row';
    for (const [id, text] of g.items) {
      const b = document.createElement('button');
      b.textContent = text;
      b.dataset.key = g.key;
      b.dataset.val = id;
      b.addEventListener('click', () => setOpt(g.key, id));
      row.appendChild(b);
    }
    box.appendChild(row);
    root.appendChild(box);
  }
  $('btn-skok').addEventListener('click', () => jumpNow());
  refreshPanel();
}
function refreshPanel() {
  for (const b of document.querySelectorAll('#panel button[data-key]')) b.classList.toggle('on', opts[b.dataset.key] === b.dataset.val);
}
function setOpt(key, val) {
  if (!(key in opts) || opts[key] === val) return;
  opts[key] = val;
  // zmiana trasy, kursu, napędu, zwolnienia — skok od nowa (od razu widać); zakręty i kamera — w biegu
  if (key === 'kurs' || key === 'trasa' || key === 'naped' || key === 'zwolnienie') { applyRoute(); vis.holdT = IDLE_HOLD - 0.35; }
  if (key === 'kamera') placePlanets();
  if (key === 'panel') $('panel').classList.toggle('ukryty', val === 'ukryty');
  refreshPanel();
}
function jumpNow() {
  if (skok.faza === FAZA.IDLE) { skok.jump(); vis.director = 'jump'; return; }
  applyRoute();
  skok.jump();
  vis.director = 'jump';
}
const FAZA_PL = { idle: 'przed skokiem', charge: 'ładowanie', flight: 'lot', exit: 'wyjście', slide: 'ślizg', after: 'po przylocie' };
let hudN = 0;
function updateHud() {
  if (++hudN % 6) return;
  const el = $('hud');
  if (!el) return;
  const r = vis.last || { v: 0 };
  const okno = vis.win.open > 0.01 ? ` · okno ${(vis.win.open * 100).toFixed(0)}%` : '';
  el.textContent = `${FAZA_PL[skok.faza] || skok.faza} · ${Math.round(r.v).toLocaleString('pl-PL')} j/s${okno}`;
}

addEventListener('keydown', (e) => {
  if (e.code === 'KeyK') setOpt('kamera', opts.kamera === 'pochylona' ? 'zgory' : 'pochylona');
  else if (e.code === 'KeyH') $('panel').classList.toggle('ukryty');
  else if (e.code === 'Space') { opts.pauza = !opts.pauza; e.preventDefault(); }
  else if (e.code === 'Enter') jumpNow();
});
addEventListener('wheel', (e) => {
  zoomMul = Math.max(0.5, Math.min(2.2, zoomMul * Math.exp(-e.deltaY * 0.0012)));
}, { passive: true });
addEventListener('resize', () => {
  W = innerWidth; H = innerHeight;
  Core3D.resize(W, H);
});

// ---------------------------------------------------------------------------
// Harness (?test=1): klatki wirtualne, rysunek tylko ostatniej (pułapka 44)
// ---------------------------------------------------------------------------
let vNow = 0;
const harness = {
  ready: false,
  errors,
  opts,
  get skok() { return skok; },
  get vis() { return vis; },
  get tunel() { return tunel; },
  set(o) { for (const [k, v] of Object.entries(o)) setOpt(k, v); return { ...opts }; },
  jumpNow,
  /** n klatek po dtMs (domyślnie 1000/60), rysunek tylko ostatniej po rAF. */
  async frames(n = 1, dtMs = 1000 / 60) {
    for (let i = 0; i < n - 1; i++) { vNow += dtMs; tick(dtMs * 0.001, vNow, false); }
    await new Promise((ok) => requestAnimationFrame(ok));
    vNow += dtMs;
    tick(dtMs * 0.001, vNow, true);
    return harness.state();
  },
  /** Klatki aż warunek (funkcja stanu) da prawdę albo minie limit [s]; rysuje ostatnią. */
  async until(cond, limitS = 40, dtMs = 1000 / 60) {
    let t = 0;
    while (t < limitS) {
      vNow += dtMs; t += dtMs * 0.001;
      tick(dtMs * 0.001, vNow, false);
      if (cond(harness.state())) break;
    }
    return harness.frames(1, dtMs);
  },
  restart() { vis.loops = 1; applyRoute(); vis.holdT = 0; return harness.state(); },
  state() {
    const r = vis.last || {};
    return {
      faza: skok.faza, t: skok.t, charge01: skok.charge / WARP_DRIVE.chargeTime, v: r.v, kickAge: r.kickAge, tearAge: skok.tBrake >= 0 ? skok.t - skok.tBrake : null,
      open: vis.win.open, factor: vis.win.factor, gate: vis.win.gate, winU: vis.win.u, amp: r.amp, yaw: vis.pose.yaw, bank: vis.pose.bank,
      cruise: skok.cruise, flyby: skok.flybyFactor, planetInFrame: vis.planetInFrame, tunnel: tunel.fr.on,
      presEdge: tunel.fr.presEdge, frameLen: r.frameLen, arcs: tunel.stats.arcsVisible, zoom: cam.zoom, tilt: cam.tilt,
      target: planets ? { x: planets.target.x, y: planets.target.y } : null, x: r.x, y: r.y
    };
  },
  core: Core3D
};
window.__tunel = harness;

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------
(async () => {
  try {
    Core3D.init(glCanvas);
    Core3D.resize(W, H);
    if (!(await Core3D.ready)) {
      $('nogpu').style.display = 'flex';
      $('nogpu-detail').textContent = Core3D.gpuError || 'brak adaptera WebGPU';
      $('loading').style.display = 'none';
      harness.blad = 'webgpu';
      return;
    }
    Core3D.resize(W, H);
    // światła siatki efektów (niebieska poświata tunelu) na modelu także w słońcu — w tunelu świat jest zasłonięty
    setShipLightLook({ gridSun: 1 });
    planets = planetData();
    window.planets = [planets.neptune, planets.target];
    applyRoute();
    window.initPlanets3D([planets.neptune, planets.target], SUN);
    await atlas.load();
    atlas.buildEnv(Core3D.renderer);
    Core3D.scene.add(atlas.root);
    Core3D.warmup.add({ name: 'Atlas (demo tunelu)', objects: () => [atlas.mesh, atlas.plume], phase: 'loading' });
    tunel.attach(Core3D.scene);
    // pierwsza klatka (poza, kamera) przed rozgrzewką — kompilacja w tym stanie, co rysunek
    tick(1 / 60, performance.now(), false);
    Core3D.syncCamera(cam);
    await Core3D.warmup.flush?.({ timeoutMs: 8000 });
    buildPanel();
    $('loading').style.display = 'none';
    harness.ready = true;
    if (!TEST) requestAnimationFrame(loop);
    else { vNow = performance.now(); }
  } catch (err) {
    reportError(err?.stack || String(err));
  }
})();

void THREE;
