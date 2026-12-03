// Demo EFEKTÓW ZNISZCZEŃ KADŁUBA na WebGPU — nowa wersja efektów z dema/damage-fx-demo.html (hardpoint, silnik,
// rozszczelnienie), na silniku gry: Core3D (WebGPU, TSL, bloom, ACES), kadłub Atlasa na belkach (HullBodies + skóra
// hexShips3D, mapa ran), pule efektów broni gry i nowy moduł src/3d/damageFx/ (pula „gaz w próżni”).
// Element 1 z 3: ROZSZCZELNIENIE z upustem powietrza. Po otwarciu od razu: wyrwa w burcie Atlasa.
//
// Serwowanie: `npm run dev` → /dema/zniszczenia-webgpu.html   ?clean=1 (bez paneli)   ?test=1 (klatki z
// __zniszczenia.runFrames — zegar wirtualny)   ?auto=0 (bez pokazu po otwarciu)
import { Core3D } from '../src/3d/core3d.js';
import { initHexShips3D, updateHexShips3D, drawHexShips3D, resizeHexShips3D, prewarmHexShips3D } from '../src/3d/hexShips3D.js';
import { HULL_LACQUER_DEFAULTS } from '../src/3d/hullLacquer.js';
import { SparkSystem3D } from '../src/3d/sparkSystem3D.js';
import { WeaponFx } from '../src/3d/weapons/weaponFx.js';
import { HullDamageMap } from '../src/3d/hullDamageMap.js';
import { DamageFx } from '../src/3d/damageFx/damageFx.js';
import { syncShipModels3D } from '../src/3d/ships3d/shipModels3DGame.js';
import { WEAPON3D_FAMILY } from '../src/3d/ships3d/weapons/weapons3D.js';
import { MASTER_WEAPONS } from '../src/data/weapons.js';
import { HullBodies } from '../src/game/hullBodies.js';
import { stepEngineDamage, destroyMainEngines, repairEngines, engineDamageState, mainEngineCounts } from '../src/game/engineDamage.js';
import { raiseHullHpForRegrowth } from '../src/game/hullIntegrity.js';
import { SimClock } from '../src/game/simClock.js';
import { World, loadHullAssets } from './mostki-webgpu/swiat.js';
import { createBackdrop } from './rdzen-webgpu/tlo.js';

const params = new URLSearchParams(location.search);
const TEST = params.get('test') === '1';
if (params.get('clean') === '1') document.body.classList.add('clean');
const $ = (id) => document.getElementById(id);
function reportError(text) {
  const el = $('errors');
  el.style.display = 'block';
  el.textContent += `${text}\n`;
  console.error(text);
}
window.addEventListener('error', (e) => reportError(`JS: ${e.message} @ ${e.filename}:${e.lineno}`));
window.addEventListener('unhandledrejection', (e) => reportError(`Promise: ${e.reason?.stack || e.reason}`));

const PHYS_DT = 1 / 120;

const S = {
  paused: false, timeScale: 1, acc: 0, frame: 0, fxMs: 1000,
  cam: { x: 0, y: 0, zoom: 0.5 }, camTo: null,
  mouse: { x: 0, y: 0, wx: 0, wy: 0, pan: false, lastX: 0, lastY: 0 },
  moving: false, auto: params.get('auto') !== '0' && !TEST, autoT: 0.7, autoN: 0,
  engDead: new Uint8Array(8), engForce: false, engOpts: null,   // dysze, dla których efekt już poszedł
  mounts: [], recs: [],   // stanowiska broni Atlasa (gniazda edytora) i rekordy wież 3D tej klatki
  last: null,           // ostatnia wyrwa (slot emitera)
  queue: [],            // seria: { t, along, side }
  frameMs: 16, cpuMs: 0
};
window.camera = {
  get x() { return S.cam.x; }, get y() { return S.cam.y; }, get zoom() { return S.cam.zoom; },
  shakeMag: 0, shakeDur: 0, addShake() {}
};

// ---------------------------------------------------------------------------
// Render: Core3D + hexShips3D, efekty gry
const canvas2d = $('c');
const ctx2d = canvas2d.getContext('2d');
let W = Math.max(1, innerWidth), H = Math.max(1, innerHeight);
canvas2d.width = W; canvas2d.height = H;
const glCanvas = $('webgl-layer');
glCanvas.width = W; glCanvas.height = H;
window.__hullLacquerTune = { ...HULL_LACQUER_DEFAULTS, skyUrl: '../assets/reflections/lacquer-sky.png' };
initHexShips3D({ canvas: glCanvas });
window.Core3D = Core3D;
window.DamageFx = DamageFx;
// Styl obrazu nowych zdarzeń: „gaz” (strugi) albo „impuls” (błysk, refrakcja, iskry) — ?styl=impuls, klawisz Q.
const STYLE_NAME = { gaz: 'Gaz — strugi gazu, ognia i plazmy', impuls: 'Impuls — błysk, refrakcja, iskry i łuki' };
function setStyle(style) {
  DamageFx.style = style === 'impuls' ? 'impuls' : 'gaz';
  $('btn-style-gaz')?.classList.toggle('on', DamageFx.style === 'gaz');
  $('btn-style-impuls')?.classList.toggle('on', DamageFx.style === 'impuls');
}
setStyle(params.get('styl'));
window.SUN = { x: -52000, y: -30000, r: 823 };
// Jak w grze (index.html): mapa ran z kraterów, punkty kadłuba rosną z odrostem.
HullBodies.onImpact = HullDamageMap.onHullImpact;
HullBodies.onRepair = HullDamageMap.onHullRepair;
HullBodies.onNodeLost = HullDamageMap.onHullNodeLost;
HullBodies.onRegrow = raiseHullHpForRegrowth;

let world = null;
let atlas = null;
let backdrop = null;
const cullInfo = { x: 0, y: 0, halfW: 1e5, halfH: 1e5, drawHalfW: 1e5, drawHalfH: 1e5 };
const renderList = [];

function setupFx() {
  backdrop = createBackdrop(Core3D);
  SparkSystem3D.init(Core3D.scene);
  window.SparkSystem3D = SparkSystem3D;
  WeaponFx.ensure();
  DamageFx.ensure();
}

// ---------------------------------------------------------------------------
// Scena: Atlas na ciągu przelotowym
function hullLength(e) {
  const h = e?.beamHull;
  return h ? Math.max(h.srcWidth, h.srcHeight) * h.scale : 1800;
}

function setupScene() {
  world = new World({});
  atlas = world.add('atlas', { x: 0, y: 0, angle: -0.18, label: 'Atlas', throttle: 0.4 });
  atlas.hp = atlas.maxHp = 12000;
  stepEngineDamage(atlas);
  setupMounts();
  fit();
}

function fit() {
  const free = W > 900 ? W - 320 : W;
  const z = Math.min(2, Math.max(0.06, free * 0.5 / hullLength(atlas)));
  S.cam.x = atlas.x; S.cam.y = atlas.y; S.cam.zoom = z;
  S.camTo = null;
}

function closeOnBreach() {
  const v = S.last;
  if (!v || !v.active) return;
  S.camTo = { x: v.x + v.nx * 6.5 * v.radius, y: v.y + v.ny * 6.5 * v.radius, zoom: Math.min(1.5, Math.max(0.5, H / (22 * v.radius))) };
}

// ---------------------------------------------------------------------------
// Silniki: dysza MAIN ginie jak w grze (src/game/engineDamage.js — komórka kadłuba pod dyszą martwa albo zniszczenie
// z zewnątrz → zatrzask i flaga `__destroyed`, strugę gasi obraz dysz), a demo dokłada efekt utraty kontencji.
const _nz = { x: 0, y: 0, dx: -1, dy: 0, r: 45 };

/** Wylot i kierunek wydechu dyszy MAIN `k` w świecie gry (jak engineVfxSystem: offset w układzie kadłuba, wydech przeciwnie do `forward`). */
function nozzlePose(k, out = _nz) {
  const t = atlas.visual.mainThrusters[k];
  const a = atlas.angle || 0, c = Math.cos(a), s = Math.sin(a);
  const ox = Number(t.offset?.x) || 0, oy = Number(t.offset?.y) || 0;
  out.x = atlas.x + ox * c - oy * s;
  out.y = atlas.y + ox * s + oy * c;
  const fx = -(Number(t.forward?.x) || 0), fy = -(Number(t.forward?.y) || 0);
  const dx = fx * c - fy * s, dy = fx * s + fy * c, L = Math.hypot(dx, dy);
  out.dx = L > 1e-6 ? dx / L : -c;
  out.dy = L > 1e-6 ? dy / L : -s;
  const r = Number(atlas.visual.engineFx?.nozzleRadius) * (Number(atlas.visual.spriteScale) || 1);
  out.r = r > 4 ? r : 45;
  return out;
}

/** Dysza `k` właśnie padła (zatrzask w stanie uszkodzeń) — efekt z jej wylotu. */
function engineLost(k, opts = null) {
  const n = nozzlePose(k);
  // reach / width — styl „Impuls”: przepięcie biegnie po kadłubie od dyszy (prawie cała długość, pas w poprzek)
  const h = atlas.beamHull;
  const v = DamageFx.engine(atlas, n.x, n.y, n.dx, n.dy, {
    radius: n.r, palette: atlas.visual.engineFx?.mainPalette,
    reach: hullLength(atlas) * 0.85, width: Math.min(h.srcWidth, h.srcHeight) * h.scale * 0.7, ...opts
  });
  if (v) S.last = v;
  return v;
}

/** Nowo zatrzaśnięte dysze po ocenie uszkodzeń (gra dostaje tylko liczbę — indeksy z różnicy zatrzasków). */
function watchEngines() {
  const lost = stepEngineDamage(atlas);
  const st = engineDamageState(atlas);
  if (!st) return;
  if (S.engDead.length < st.count) S.engDead = new Uint8Array(st.count);
  if (!lost && !S.engForce) return;
  S.engForce = false;
  for (let k = 0; k < st.count; k++) {
    if (st.latched[k] && !S.engDead[k]) { S.engDead[k] = 1; engineLost(k, S.engOpts); }
  }
  S.engOpts = null;
}

/** Zniszczenie dyszy `k`: trafienie od rufy w dzwon (krater na mapie ran) i zatrzask dyszy. */
function killEngine(k, opts = null) {
  const st = engineDamageState(atlas);
  if (!st || k < 0 || k >= st.count || st.latched[k]) return false;
  const n = nozzlePose(k);
  const hit = hitFrom(n.x + n.dx * 420, n.y + n.dy * 420, n.x - n.dx * 260, n.y - n.dy * 260);
  if (hit) {
    HullDamageMap.setSource('armata_mk1');
    try { HullBodies.impact(atlas, hit.x, hit.y, 500, { x: hit.dx * 2600, y: hit.dy * 2600 }, { craterRadius: 26 }); }
    finally { HullDamageMap.clearSource(); }
  }
  destroyMainEngines(atlas, [k]);
  S.engForce = true;
  S.engOpts = opts;
  return true;
}

function aliveEngines() {
  const st = engineDamageState(atlas);
  const out = [];
  if (st) for (let k = 0; k < st.count; k++) if (!st.latched[k]) out.push(k);
  return out;
}

function randomEngine() {
  const live = aliveEngines();
  return live.length ? killEngine(live[(Math.random() * live.length) | 0]) : false;
}

// ---------------------------------------------------------------------------
// Stanowiska broni: gniazda Atlasa z edytora (jak w grze) z wieżami 3D gry (syncShipModels3D — partie wież na
// sprite'cie; rekordy jak z Turret2D). Zniszczone stanowisko: wieża znika (rekord przestaje iść), krater pod nią
// i efekt DamageFx.hardpoint w odmianie zależnej od broni.
const MOUNT_WEAPONS = {
  main: ['armata_mk1', 'helios_lance_l'],
  special: ['special_goliath_autocannon', 'special_yamato_cannon'],
  aux: ['ciws_mk1', 'laser_pd_mk1'],
  missile: ['missile_rack'],
  special_missile: ['supernova_missile']
};
const MOUNT_RADIUS = { S: 15, M: 22, L: 32, Capital: 46 };
const KIND_NAME = { kinetic: 'naboje', energy: 'ogniwa', rocket: 'rakiety' };

function weaponKind(w) {
  const c = w?.category;
  if (c === 'rocket' || c === 'torpedo') return 'rocket';
  if (c === 'plasma' || c === 'beam' || c === 'rail' || c === 'superweapon') return 'energy';
  return 'kinetic';
}

function setupMounts() {
  S.mounts.length = 0;
  const kx = atlas.__hardpointScaleX || 1, ky = atlas.__hardpointScaleY || 1;
  const perType = {};
  for (const hp of atlas.editorHardpoints || []) {
    const list = MOUNT_WEAPONS[hp.type];
    if (!list) continue;
    const n = perType[hp.type] = (perType[hp.type] || 0) + 1;
    // pary lewa / prawa burta dostają tę samą broń (gniazda idą parami)
    const weaponId = list[Math.floor((n - 1) / 2) % list.length];
    const w = MASTER_WEAPONS[weaponId];
    if (!w || !WEAPON3D_FAMILY[weaponId]) continue;
    const ly = hp.y * ky;
    const m = {
      id: hp.id, type: hp.type, weaponId, kind: weaponKind(w), radius: MOUNT_RADIUS[w.size] || 26,
      lx: hp.x * kx, ly, alive: true,
      // lufy burtowych stanowisk patrzą za burtę, osiowych — w dziób
      aim: Math.abs(ly) < 40 ? 0 : (ly < 0 ? -Math.PI / 2 : Math.PI / 2), sway: Math.random() * 6.28,
      rec: null
    };
    m.rec = { key: m.id, weaponId, wx: 0, wy: 0, ang: 0, scale: 1, spec: { r: m.radius * 0.6 }, recoil: 0.1, state: null, ready: 0 };
    S.mounts.push(m);
  }
  refreshMountRecs();
}

function refreshMountRecs() {
  S.recs.length = 0;
  for (const m of S.mounts) if (m.alive) S.recs.push(m.rec);
}

const _mp = { x: 0, y: 0, nx: 0, ny: 1 };
/** Gniazdo w świecie gry i kierunek „za burtę” (osiowe — w losową burtę). */
function mountPose(m, out = _mp) {
  const a = atlas.angle || 0, c = Math.cos(a), s = Math.sin(a);
  out.x = atlas.x + m.lx * c - m.ly * s;
  out.y = atlas.y + m.lx * s + m.ly * c;
  const side = Math.abs(m.ly) < 40 ? (Math.random() < 0.5 ? -1 : 1) : Math.sign(m.ly);
  const tilt = (Math.random() - 0.5) * 0.7;
  const lx = Math.sin(tilt), ly = side * Math.cos(tilt);
  out.nx = lx * c - ly * s;
  out.ny = lx * s + ly * c;
  return out;
}

/** Rekordy wież tej klatki: miejsce z pozy kadłuba, lufa z lekkim kołysaniem. */
const turretSource = { recordsFor: (e) => (e === atlas ? S.recs : null) };
function syncMounts(time) {
  const a = atlas.angle || 0, c = Math.cos(a), s = Math.sin(a);
  for (const m of S.mounts) {
    if (!m.alive) continue;
    const r = m.rec;
    r.wx = atlas.x + m.lx * c - m.ly * s;
    r.wy = atlas.y + m.lx * s + m.ly * c;
    r.ang = a + m.aim + 0.22 * Math.sin(time * 0.35 + m.sway);
  }
}

/** Zniszczenie stanowiska: krater pod wieżą (mapa ran), wieża znika, efekt w odmianie broni (albo wymuszonej). */
function killMount(m, opts = null) {
  if (!m || !m.alive) return null;
  m.alive = false;
  refreshMountRecs();
  const p = mountPose(m);
  HullDamageMap.setSource('armata_mk1');
  try { HullBodies.impact(atlas, p.x, p.y, 420, { x: -p.nx * 2200, y: -p.ny * 2200 }, { craterRadius: m.radius * 0.75 }); }
  finally { HullDamageMap.clearSource(); }
  const v = DamageFx.hardpoint(atlas, p.x, p.y, p.nx, p.ny, { kind: m.kind, radius: m.radius, ...opts });
  if (v) { v.label = `${MASTER_WEAPONS[m.weaponId]?.name || m.weaponId} — ${KIND_NAME[opts?.kind || m.kind]}`; S.last = v; }
  return v;
}

/** Losowe żywe stanowisko z bronią danego rodzaju; gdy takich już nie ma — dowolne żywe z wymuszoną odmianą efektu. */
function randomMount(kind) {
  const live = S.mounts.filter((m) => m.alive);
  if (!live.length) return null;
  const same = live.filter((m) => m.kind === kind);
  const pool = same.length ? same : live;
  return killMount(pool[(Math.random() * pool.length) | 0], same.length ? null : { kind });
}

/** Stanowisko pod kursorem albo null. */
function mountNear(wx, wy) {
  const a = atlas.angle || 0, c = Math.cos(a), s = Math.sin(a);
  let best = null, bd = Infinity;
  for (const m of S.mounts) {
    if (!m.alive) continue;
    const d = Math.hypot(wx - (atlas.x + m.lx * c - m.ly * s), wy - (atlas.y + m.lx * s + m.ly * c));
    if (d < Math.max(34, m.radius * 1.3) && d < bd) { bd = d; best = m; }
  }
  return best;
}

/** Dysza pod kursorem (klik w dzwon albo w strugę tuż za nim) albo −1. */
function engineNear(wx, wy) {
  let best = -1, bd = Infinity;
  for (const k of aliveEngines()) {
    const n = nozzlePose(k);
    // punkt odniesienia: pół promienia za wylotem (klik w strugę też trafia)
    const d = Math.hypot(wx - (n.x + n.dx * n.r * 0.5), wy - (n.y + n.dy * n.r * 0.5));
    if (d < Math.max(55, n.r * 1.5) && d < bd) { bd = d; best = k; }
  }
  return best;
}

// ---------------------------------------------------------------------------
// Wyrwy: krater w kadłubie (silnik belek + mapa ran, jak trafienie w grze) i upust powietrza z dna krateru
const _n = { nx: 0, ny: 0 };

/** Punkt na poszyciu od strzału z (x0, y0) w stronę (x1, y1). */
function hitFrom(x0, y0, x1, y1) {
  const sw = HullBodies.sweep(atlas, x0, y0, x1, y1, 0);
  if (!sw) return null;
  const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1;
  return { x: sw.worldX, y: sw.worldY, dx: dx / L, dy: dy / L };
}

/** Wyrwa w burcie: along — miejsce wzdłuż kadłuba [j. od środka], side — burta (±1). */
function hitSide(along, side) {
  const a = atlas.angle || 0, c = Math.cos(a), s = Math.sin(a);
  const nx = -s * side, ny = c * side, px = atlas.x + c * along, py = atlas.y + s * along, L = 1400;
  return hitFrom(px + nx * L, py + ny * L, px - nx * L, py - ny * L);
}

/** Najbliższa burta od punktu kliknięcia: w kadłubie — najkrótsza droga na zewnątrz, poza nim — strzał w środek. */
function hitNear(wx, wy) {
  if (!HullBodies.probe(atlas, wx, wy)) return hitFrom(wx, wy, atlas.x, atlas.y);
  let bd = Infinity, bx = 0, by = 0;
  for (let k = 0; k < 32; k++) {
    const a = (k / 32) * Math.PI * 2, dx = Math.cos(a), dy = Math.sin(a);
    for (let d = 14; d < bd && d <= 900; d += 14) {
      if (!HullBodies.probe(atlas, wx + dx * d, wy + dy * d)) { bd = d; bx = dx; by = dy; break; }
    }
  }
  if (!Number.isFinite(bd)) return null;
  return hitFrom(wx + bx * (bd + 260), wy + by * (bd + 260), wx, wy);
}

function breach(hit, opts = null) {
  if (!hit || !HullBodies.hasHull(atlas)) return null;
  // normalna PRZED kraterem (krater zabija węzły)
  const n = HullBodies.surfaceNormal(atlas, hit.x, hit.y, hit.dx, hit.dy);
  _n.nx = n.nx; _n.ny = n.ny;
  const craterR = opts?.crater ?? (34 + 22 * Math.random());
  HullDamageMap.setSource('armata_mk1');
  try { HullBodies.impact(atlas, hit.x, hit.y, 600, { x: hit.dx * 2600, y: hit.dy * 2600 }, { craterRadius: craterR }); }
  finally { HullDamageMap.clearSource(); }
  const v = DamageFx.breach(atlas, hit.x - _n.nx * craterR * 0.3, hit.y - _n.ny * craterR * 0.3, _n.nx, _n.ny, { radius: craterR * 0.9, ...opts });
  if (v) S.last = v;
  return v;
}

function randomBreach() {
  const L = hullLength(atlas);
  for (let k = 0; k < 6; k++) {
    const v = breach(hitSide((Math.random() - 0.5) * 0.78 * L, Math.random() < 0.5 ? -1 : 1));
    if (v) return v;
  }
  return null;
}

function salvo() {
  const L = hullLength(atlas);
  for (let k = 0; k < 4; k++) S.queue.push({ t: world.time + k * 0.55 + Math.random() * 0.2, along: (Math.random() - 0.5) * 0.78 * L, side: k % 2 ? 1 : -1 });
}

function repair() {
  DamageFx.reset();
  HullBodies.restoreHull(atlas);
  repairEngines(atlas);
  S.engDead.fill(0);
  for (const m of S.mounts) m.alive = true;
  refreshMountRecs();
  atlas.hp = atlas.maxHp;
  S.last = null;
  S.queue.length = 0;
}

// ---------------------------------------------------------------------------
// Klatka
function physicsStep(dt) {
  if (S.moving) {
    atlas.vx = Math.cos(atlas.angle) * 380;
    atlas.vy = Math.sin(atlas.angle) * 380;
    atlas.angVel = 0.14;
  } else {
    const f = Math.exp(-2 * dt);
    atlas.vx *= f; atlas.vy *= f; atlas.angVel *= f;
  }
  world.step(dt);
  watchEngines();
  for (let i = S.queue.length - 1; i >= 0; i--) {
    const q = S.queue[i];
    if (world.time < q.t) continue;
    S.queue.splice(i, 1);
    breach(hitSide(q.along, q.side));
  }
  if (S.auto) {
    S.autoT -= dt;
    if (S.autoT <= 0) {
      // pokaz po otwarciu: wyrwa w prawej burcie, po chwili silnik, potem na zmianę
      const n = S.autoN++;
      if (n === 0) { breach(hitSide(-120, 1), { seed: 20261125, fire: 0.8 }); S.autoT = 3.2; }
      else if (n === 1) { randomEngine(); S.autoT = 4.5; }
      else if (n % 3 === 2) { randomMount(['kinetic', 'rocket', 'energy'][((n - 2) / 3 | 0) % 3]); S.autoT = 8; }
      else if (n % 3 === 0 && aliveEngines().length > 1) { randomEngine(); S.autoT = 8; }
      else { randomBreach(); S.autoT = 8; }
    }
  }
}

// Rozmiar kanw za oknem — sprawdzany co klatkę (strona otwarta w ukrytym panelu startuje z oknem 0 × 0 i nie
// dostaje potem zdarzenia resize).
function syncSize() {
  const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight);
  if (w === W && h === H) return;
  W = w; H = h;
  canvas2d.width = W; canvas2d.height = H;
  glCanvas.width = W; glCanvas.height = H;
  resizeHexShips3D(W, H);
}

function frame(realDt) {
  const t0 = performance.now();
  syncSize();
  S.frame++;
  const simDt = S.paused ? 0 : realDt * S.timeScale;
  // zegar efektów idzie czasem pokazu (zwolnienie i pauza obejmują też cząstki)
  S.fxMs += simDt * 1000;
  Core3D.fxNowMs = S.fxMs;
  S.acc += simDt;
  let steps = 0;
  while (S.acc >= PHYS_DT && steps < 16) {
    physicsStep(PHYS_DT);
    S.acc -= PHYS_DT;
    steps++;
  }
  if (steps >= 16) S.acc = 0;
  render(realDt, simDt);
  S.cpuMs = S.cpuMs * 0.9 + (performance.now() - t0) * 0.1;
}

function render(realDt, simDt) {
  if (S.camTo) {
    const k = 1 - Math.exp(-5 * realDt), c = S.camTo;
    S.cam.x += (c.x - S.cam.x) * k; S.cam.y += (c.y - S.cam.y) * k;
    S.cam.zoom *= Math.exp(Math.log(c.zoom / S.cam.zoom) * k);
    if (Math.abs(c.zoom / S.cam.zoom - 1) < 0.004) S.camTo = null;
  } else if (S.moving) {
    const k = 1 - Math.exp(-4 * realDt);
    S.cam.x += (atlas.x - S.cam.x) * k; S.cam.y += (atlas.y - S.cam.y) * k;
  }
  S.mouse.wx = S.cam.x + (S.mouse.x - W * 0.5) / S.cam.zoom;
  S.mouse.wy = S.cam.y + (S.mouse.y - H * 0.5) / S.cam.zoom;
  Core3D.beginPlanetLayerFrame?.();
  SimClock.beginRender(1, PHYS_DT, S.paused || simDt <= 0);
  const cam = { x: S.cam.x, y: S.cam.y, zoom: S.cam.zoom };
  cullInfo.x = cam.x; cullInfo.y = cam.y;
  cullInfo.drawHalfW = W * 0.5 / cam.zoom + 600; cullInfo.drawHalfH = H * 0.5 / cam.zoom + 600;
  cullInfo.halfW = cullInfo.drawHalfW * 3; cullInfo.halfH = cullInfo.drawHalfH * 3;
  renderList.length = 0;
  for (const e of world.entities()) renderList.push(e);
  backdrop.sync(cam, W, H);
  updateHexShips3D(cam, renderList, cullInfo);
  // wieże 3D na gniazdach (jak w grze: po updateHexShips3D, rekordy tej klatki)
  syncMounts(world.time);
  _models.entities = renderList; _models.zoom = cam.zoom; _models.dt = simDt;
  syncShipModels3D(_models);
  drawHexShips3D(ctx2d, W, H);
  updateHud();
}

const _models = { entities: null, poseOf: null, turrets: turretSource, zoom: 1, dt: 0 };
let hudAcc = 0;
const _engCount = { live: 0, total: 0 };
function updateHud() {
  if (++hudAcc % 6) return;
  const info = Core3D.lastFrameRenderInfo?.total || Core3D.renderer?.info?.render || {};
  const st = DamageFx.stats;
  const v = S.last;
  const lines = [];
  lines.push(`<b>${(1000 / Math.max(1, S.frameMs)).toFixed(0)} FPS</b> · CPU ${S.cpuMs.toFixed(1)} ms · GPU ${(Number(Core3D.gpuFrameMs) || 0).toFixed(1)} ms · draw ${info.drawCalls ?? info.calls ?? 0}${S.paused ? ' · <span class="warn">PAUZA</span>' : ''}${S.timeScale !== 1 ? ' · <span class="warn">×0,25</span>' : ''}`);
  const eng = mainEngineCounts(atlas, _engCount);
  lines.push(`upusty <b>${st.vents}</b> · rozerwane silniki <b>${st.engines}</b> (sprawne dysze ${eng.live}/${eng.total}) · płonące stanowiska <b>${st.hardpoints}</b> (wieże ${S.recs.length}/${S.mounts.length}${st.rockets ? `, zerwane rakiety ${st.rockets}` : ''})`);
  lines.push(`styl nowych zdarzeń: <b>${STYLE_NAME[DamageFx.style]}</b> (Q)`);
  lines.push(`porcje gazu na klatkę ${st.spawned} · żywa pula ${DamageFx.jet?.pool.used ?? 0}${st.dropped ? ` · <span class="warn">odrzucone ${st.dropped}</span>` : ''}`);
  if (v && v.active && 'cook' in v) lines.push(`ostatnie: stanowisko (${v.label || '—'}) — moc <b>${v.power.toFixed(2)}</b> · ${v.age.toFixed(1)} / ${v.dur.toFixed(1)} s (odpalanie ${v.cook.toFixed(1)} s)`);
  else if (v && v.active && 'leak' in v) lines.push(`ostatnie: silnik — moc <b>${v.power.toFixed(2)}</b> · ${v.age.toFixed(1)} / ${v.dur.toFixed(1)} s (wyciek ${v.leak.toFixed(1)} s) · dysza ${v.radius.toFixed(0)} j.`);
  else lines.push(v && v.active ? `ostatnie: wyrwa — ciśnienie <b>${v.pressure.toFixed(2)}</b> · ${v.age.toFixed(1)} / ${v.prof.dur.toFixed(1)} s · otwór ${v.radius.toFixed(0)} j.${v.fire > 0.05 ? ' · pożar za poszyciem' : ''}` : 'ostatnie: cisza');
  $('hud').innerHTML = lines.join('\n');
  $('btn-move').classList.toggle('on', S.moving);
  $('btn-pause').classList.toggle('on', S.paused);
  $('btn-slow').classList.toggle('on', S.timeScale !== 1);
}

let lastT = performance.now();
function loop(nowMs) {
  const realDt = Math.min(0.1, Math.max(0, (nowMs - lastT) / 1000));
  lastT = nowMs;
  S.frameMs = S.frameMs * 0.9 + realDt * 1000 * 0.1;
  if (!TEST) frame(realDt);
  requestAnimationFrame(loop);
}

// ---------------------------------------------------------------------------
// Wejście i panel
const ACTIONS = {
  1: () => { S.auto = false; randomBreach(); },
  2: () => { S.auto = false; salvo(); },
  3: () => { S.auto = false; randomEngine(); },
  4: () => { S.auto = false; randomMount('kinetic'); },
  5: () => { S.auto = false; randomMount('energy'); },
  6: () => { S.auto = false; randomMount('rocket'); },
  z: () => closeOnBreach(),
  m: () => { S.moving = !S.moving; S.camTo = null; },
  r: () => repair(),
  ' ': () => { S.paused = !S.paused; },
  t: () => { S.timeScale = S.timeScale === 1 ? 0.25 : 1; },
  f: () => fit(),
  h: () => document.body.classList.toggle('clean'),
  q: () => setStyle(DamageFx.style === 'gaz' ? 'impuls' : 'gaz')
};
function bindPanel() {
  const map = { 'btn-breach': '1', 'btn-salvo': '2', 'btn-engine': '3', 'btn-hp-kin': '4', 'btn-hp-en': '5', 'btn-hp-rkt': '6', 'btn-close': 'z', 'btn-move': 'm', 'btn-repair': 'r', 'btn-pause': ' ', 'btn-slow': 't', 'btn-fit': 'f', 'btn-clean': 'h' };
  for (const [id, k] of Object.entries(map)) $(id)?.addEventListener('click', () => ACTIONS[k]());
  $('btn-style-gaz')?.addEventListener('click', () => setStyle('gaz'));
  $('btn-style-impuls')?.addEventListener('click', () => setStyle('impuls'));
  setStyle(DamageFx.style);
  for (const key of ['density', 'opacity', 'bands', 'ice', 'glow', 'ventTime']) {
    const el = $(`s-${key}`), out = $(`v-${key}`);
    const apply = () => { DamageFx.look[key] = parseFloat(el.value); out.textContent = DamageFx.look[key].toFixed(key === 'ventTime' ? 1 : 2); };
    el.addEventListener('input', apply);
    apply();
  }
}
function bindInput() {
  canvas2d.addEventListener('mousemove', (e) => {
    const m = S.mouse;
    if (m.pan) {
      S.cam.x -= (e.clientX - m.lastX) / S.cam.zoom;
      S.cam.y -= (e.clientY - m.lastY) / S.cam.zoom;
      S.camTo = null;
    }
    m.x = e.clientX; m.y = e.clientY; m.lastX = e.clientX; m.lastY = e.clientY;
  });
  canvas2d.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas2d.addEventListener('mousedown', (e) => {
    const m = S.mouse;
    m.lastX = e.clientX; m.lastY = e.clientY;
    if (e.button === 1 || (e.button === 0 && e.altKey)) { m.pan = true; e.preventDefault(); return; }
    if (e.button === 0) {
      S.auto = false;
      const wx = S.cam.x + (e.clientX - W * 0.5) / S.cam.zoom, wy = S.cam.y + (e.clientY - H * 0.5) / S.cam.zoom;
      const k = engineNear(wx, wy);
      const mount = k >= 0 ? null : mountNear(wx, wy);
      if (k >= 0) killEngine(k); else if (mount) killMount(mount); else breach(hitNear(wx, wy));
    }
  });
  window.addEventListener('mouseup', () => { S.mouse.pan = false; });
  canvas2d.addEventListener('wheel', (e) => {
    e.preventDefault();
    S.camTo = null;
    const bx = S.cam.x + (e.clientX - W * 0.5) / S.cam.zoom, by = S.cam.y + (e.clientY - H * 0.5) / S.cam.zoom;
    S.cam.zoom = Math.min(8, Math.max(0.04, S.cam.zoom * Math.exp(-e.deltaY * 0.0012)));
    S.cam.x = bx - (e.clientX - W * 0.5) / S.cam.zoom;
    S.cam.y = by - (e.clientY - H * 0.5) / S.cam.zoom;
  }, { passive: false });
  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (ACTIONS[k]) { ACTIONS[k](); e.preventDefault(); }
  });
  window.addEventListener('resize', syncSize);
}

// API konsoli / harnessu.
window.__zniszczenia = {
  ready: false, S,
  get world() { return world; }, get atlas() { return atlas; },
  /** Styl nowych zdarzeń: 'gaz' | 'impuls'. */
  style(s) { if (s) setStyle(s); return DamageFx.style; },
  act(k) { ACTIONS[k]?.(); return true; },
  /** Wyrwa w burcie: along [j. od środka], side ±1; opts jak DamageFx.breach + crater. */
  breachSide(along, side, opts) { const v = breach(hitSide(along, side), opts); return v ? { x: v.x, y: v.y, nx: v.nx, ny: v.ny, radius: v.radius, dur: v.prof.dur } : null; },
  /** Zniszczenie dyszy MAIN `k` (efekt rusza w najbliższym kroku fizyki); opts jak DamageFx.engine. Zwraca wylot i kierunek wydechu. */
  engineKill(k, opts) { if (!killEngine(k, opts)) return null; const n = nozzlePose(k); return { x: n.x, y: n.y, dx: n.dx, dy: n.dy, r: n.r }; },
  engines() { return aliveEngines(); },
  /** Stanowiska: [{ i, type, weaponId, kind, alive }]. */
  mounts() { return S.mounts.map((m, i) => ({ i, type: m.type, weaponId: m.weaponId, kind: m.kind, alive: m.alive, lx: m.lx, ly: m.ly })); },
  /** Zniszczenie stanowiska `i`; opts jak DamageFx.hardpoint (kind wymusza odmianę). Zwraca miejsce i kierunek. */
  mountKill(i, opts) { const v = killMount(S.mounts[i], opts); return v ? { x: v.x, y: v.y, nx: v.nx, ny: v.ny, radius: v.radius, cook: v.cook, dur: v.dur } : null; },
  // Każda klatka w osobnym takcie rAF: klatka efektów Core3D idzie raz na takt pętli renderera (kilka klatek dema
  // w jednym zadaniu JS dałoby efektom jeden krok ≤ 0,1 s — czas efektów rozjechałby się z czasem symulacji).
  async runFrames(n = 1, fps = 60) {
    for (let i = 0; i < n; i++) {
      frame(1 / fps);
      await new Promise((ok) => requestAnimationFrame(() => ok()));
    }
    return true;
  },
  setCamera(x, y, zoom) { S.camTo = null; S.cam.x = x; S.cam.y = y; S.cam.zoom = zoom; return true; },
  stats() {
    const v = S.last;
    return {
      time: world.time, vents: DamageFx.stats.vents, engines: DamageFx.stats.engines, hardpoints: DamageFx.stats.hardpoints, rockets: DamageFx.stats.rockets,
      turrets: S.recs.length, spawned: DamageFx.stats.spawned, dropped: DamageFx.stats.dropped,
      used: DamageFx.jet?.pool.used ?? 0, last: v ? { active: v.active, age: v.age, pressure: v.pressure ?? v.power, dur: 'dur' in v ? v.dur : v.prof.dur } : null,
      gpuMs: Number(Core3D.gpuFrameMs) || 0, warmup: Core3D.warmup?.stats ? { ...Core3D.warmup.stats } : null
    };
  }
};

(async () => {
  try {
    await loadHullAssets(['atlas']);
    if (!(await Core3D.ready)) {
      $('nogpu').style.display = 'flex';
      $('nogpu-detail').textContent = Core3D.gpuError || 'brak adaptera WebGPU';
      $('loading').style.display = 'none';
      window.__zniszczenia.error = 'webgpu';
      return;
    }
    await Core3D.warmup.run('kadłuby, mapa ran, broń (hexShips3D)', () => prewarmHexShips3D({ canvas: glCanvas }));
    setupFx();
    setupScene();
    bindPanel();
    bindInput();
    await Core3D.warmup.flush?.({ timeoutMs: 6000 });
    $('loading').style.display = 'none';
    for (let k = 0; k < 20; k++) world.step(PHYS_DT);
    window.__zniszczenia.ready = true;
    requestAnimationFrame(loop);
  } catch (err) {
    reportError(err.stack || String(err));
  }
})();
