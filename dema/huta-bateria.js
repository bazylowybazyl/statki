// Demo: HUTA — BATERIA TRZECH PIECÓW (`.tmp/huta/bateria/RAMY.md`, `STAN.md` D-1). Jeden Core3D, jedna pętla.
//   /dema/huta-bateria.html — CAŁA BATERIA NA ŻYWO (etap 6 „montaż całości”): jeden działający zakład sterowany modelem
//   `kompleks/bateria.js` — statek z rudą → ssawa → kopiec → taśma pod górę → przesyp → SWÓJ kocioł → zrzut → GAŁĄŹ RURY
//   (przewód pola) → kolektor → wylewka → struga → rękaw → walcownia → odzgorzanie → nóż / zwijarki → wyjazd z hali; trzy
//   kotły leją na zmianę (stal → miedź → glin), trzy kominy dymią za swoimi kotłami, księga masy z bilansem 0 (klawisz B).
//   (etap 7b) Magazyn trzech metali i kosz złomu na żywo: tor kasety po węzłach do składu K, strefy metali, suwnice,
//   podnośniki, stoły wydawania z klapami, kosz złomu przy wylocie tunelu przetopu; panel — zapas stref, kosz, wydane na
//   towar; API `magazyn()`, `magazynSlad(id)`, `kosz()`.
// PARAMETRY: ?zywa=0 — sama scena stała (podgląd układu z etapu U; ?opis=1 — podpisy 2D, ?wnetrza=0 — bez wnętrz komór),
//   ?worker=0 — stanowiska rudy na wątku strony (ten sam protokół co workery — sprawdzanie powtarzalności), ?tempo=0.25|1|2,
//   ?gaz=0, ?gazJakosc=0|1|2, ?drganie=0, ?pyl=0, ?ogon=10 (sekundy rozbiegu z obrazem), ?view=1|2|3|X|C|V|N|K|G,
//   (etap 8) ?rozklad=0 — krok baterii bez rozkładu na klatki (A/B), ?scal=0 — budowle stanowisk i kominy osobno (A/B),
//   (K2-P) ?rudaBufor=0 — obraz rudy bez podwójnego bufora, ?liniaWczesniej=0 — linia w klatce końca kroku (A/B),
//   ?kopceGora=1 — stosy zasieków przed resztą passa, ?kopceDal=1 — D-20: z daleka tylko wierzchnia warstwa kopca,
//   ?shot=1 — bez panelu i pętli: klatki z API `window.__bateria`.
// KLAWISZE: 1 / 2 / 3 / X — kamera gry z góry (całość, strona rudy, rząd kotłów z kolektorem, magazyny), C / V / N / K —
//   z ukosa, G — zoomy gry, L — lot Atlasem (bryły baterii i statki rudy w ruchu są bryłami kolizji), B — księga,
//   Spacja — pauza.
// API (`scripts/webgpu/huta-bateria.mjs`): `ready`, `errors`, `view(k)`, `gameCam(i)`, `camera`, `cine`, `simulate(s)`,
//   `until(warunek, max)` (zdarzenie modelu: 'zrzut:K-P', 'zmiana-metalu', 'statek-obrot:S-B', 'warga:K-N', 'gotowy:K-S'…),
//   `renderFrames(n)`, `stats()` (rysunki z rozbiciem, pipeline'y, sync po starcie), `battery()`, `audit()`, `ledger()`,
//   `events()`, `hash()`, `project()`, `drawBreakdown()`, `chambers()`, `ore()`, `prof()`, Atlas (`atlas*`).
// Układ: `ring-dzielnice/huta/kompleks/ukladBaterii.js` (liczby), montaż: `kompleks/montazBaterii.js`, gałęzie:
// `kompleks/galezieObraz.js`. Kamera gry pionowo z góry z tymi samymi regułami co `dema/huta.js` (FOV 35°, obrót kadru).
// UKŁADY: kompleks (x wzdłuż ringu, z = v, wysokości K-7); świat gry: początek daleko od zera (precyzja float32 jak w grze)
// w ramce linii baterii (P0 ↔ LINIA_B).
import * as THREE from 'three';
import { Core3D } from '../src/3d/core3d.js';
import { drawHexShips3D, initHexShips3D, resizeHexShips3D, updateHexShips3D } from '../src/3d/hexShips3D.js';
import { Fx3D } from '../src/3d/fxParticles3D.js';
import { ShipProxyBatch3D } from '../src/3d/shipProxyBatch3D.js';
import { SimClock } from '../src/game/simClock.js';
import { rollToScreen, rollToWorld, rolledHalfExtents } from '../src/3d/viewRoll.js';
import { K7CollisionWorld } from '../src/3d/haloRing/haloPortK7Layout.js';
import { ATLAS_FLIGHT_KEYS, createDemoAtlas } from './ring-dzielnice/kit/atlas.js';
import { resolvePortBuildingStyle } from '../src/3d/portBuildings/portBuildingStyle.js';
import { mapZ } from './ring-dzielnice/huta/kompleks/wysokosci.js';
import { PANEL_PX, frameTop } from './ring-dzielnice/huta/kompleks/widoki.js';
import { sceneHeight } from './ring-dzielnice/huta/kompleks/uklad.js';
import { createBatteryMount } from './ring-dzielnice/huta/kompleks/montazBaterii.js';
import { eventMatcher } from './ring-dzielnice/huta/kompleks/rudaBaterii.js';
import { PROGRAM } from './ring-dzielnice/huta/dzielenie/model.js';
import { LIN_STAN, TRYB } from './ring-dzielnice/huta/formowanie/linia.js';
import { KOM } from './ring-dzielnice/huta/kompleks/komin.js';
import {
  IS, IS_N, IS_ST_NAMES, KB, KB_CAP, KB_N, KO, KO_ST_NAMES, KZ, KZ_CAP, KZ_N, KZ_ST_NAMES, LF, LF_CAP, LF_N, LF_ST_NAMES, LM, LM_N, LS, LS_N,
  MG, MG_CAP, MG_F, MG_N, MG_ST, MG_ST_NAMES, ML, SW, SW_CAP, SW_N, SW_PH_NAMES
} from './ring-dzielnice/huta/kompleks/magazyn.js';
import {
  KADRY_B, KINO_B, KOLEKTOR, KOMINY_B, KOTLY, LINIA_B, MAG_K, MAG_R, OBRYS_B, OBRYS_PAS, PAS, SEPARATOR_B, STANOWISKA,
  UKLAD_BATERII, batterySolids, fillOf, shipPoly
} from './ring-dzielnice/huta/kompleks/ukladBaterii.js';
import { installBatteryPanel } from './huta-bateria-panel.js';

// (K1) panel baterii z jednego modułu — ta sama strona pod `huta-bateria.html` i `huta.html` (bez pobierania drugiej strony)
installBatteryPanel(document);
const params = new URLSearchParams(location.search);
const shotMode = params.get('shot') === '1';
const zywa = params.get('zywa') !== '0';
const useWorker = params.get('worker') !== '0';
const gasPreset = Math.max(0, Math.min(2, params.get('gazJakosc') === null ? 1 : Number(params.get('gazJakosc')) | 0));
let opisOn = params.get('opis') === '1';
if (shotMode) document.body.classList.add('shot');
if (!zywa) document.body.classList.add('podglad');
const $ = (id) => document.getElementById(id);
const DEG = Math.PI / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const XL = LINIA_B.x;
const ZL = LINIA_B.z;
const DT = 1 / 60;

// ---------------------------------------------------------------------------
// Błędy na ekranie
const errors = [];
function reportError(text) {
  errors.push(String(text).slice(0, 2000));
  const el = $('errors');
  el.style.display = 'block';
  el.textContent = errors.join('\n\n');
  console.error(text);
}
addEventListener('error', (e) => reportError(`JS: ${e.message} @ ${e.filename}:${e.lineno}`));
addEventListener('unhandledrejection', (e) => reportError(`Promise: ${e.reason?.stack || e.reason}`));

// ---------------------------------------------------------------------------
// Core3D jak w grze (kanwa WebGPU pod spodem, klatka kopiowana na 2D)
const canvas2d = $('c');
const ctx2d = canvas2d.getContext('2d');
const glCanvas = $('webgl-layer');
let W = canvas2d.width = innerWidth;
let H = canvas2d.height = innerHeight;
glCanvas.width = W;
glCanvas.height = H;
initHexShips3D({ canvas: glCanvas });
addEventListener('resize', () => {
  W = canvas2d.width = innerWidth;
  H = canvas2d.height = innerHeight;
  resizeHexShips3D(W, H);
  if (state.mode === 'top' && window.__bateria?.ready && !flight.on && state.view !== 'G') applyView(state.view);
});

// Początek układu daleko od zera = początek RAMKI LINII baterii. Jedno słońce (jak `dema/huta.js`: 31° nad pokładem).
const P0 = Object.freeze({ x: 7_080_000, y: 6_290_000 });
window.SUN = { x: P0.x - 1_000_000, y: P0.y - 640_000, r: 2600 };
const SUN_ELEVATION = 31;
const SUN_OPTS = { sun: window.SUN, at: P0, elevationDeg: SUN_ELEVATION };
const ORE_SUN_OPTS = { sun: window.SUN, at: { x: P0.x - XL, y: P0.y - ZL }, elevationDeg: SUN_ELEVATION };

(function addStars() {
  const n = 3200;
  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  let seed = 9173;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < n; i++) {
    pos[i * 3] = (rnd() - 0.5) * 900000;
    pos[i * 3 + 1] = (rnd() - 0.5) * 620000;
    pos[i * 3 + 2] = -90000 - rnd() * 40000;
    const b = Math.pow(rnd(), 6) * 1.2 + 0.05;
    const tint = rnd();
    col[i * 3] = b * (0.85 + 0.15 * tint);
    col[i * 3 + 1] = b * 0.92;
    col[i * 3 + 2] = b * (1.05 - 0.15 * tint);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true, depthWrite: false }));
  pts.frustumCulled = false;
  pts.position.set(P0.x, -P0.y, 0);
  pts.layers.set(1);
  Core3D.scene.add(pts);
})();

const host = new THREE.Group();
host.name = 'Bateria huty (gospodarz)';
host.position.set(P0.x, -P0.y, 0);
Core3D.scene.add(host);
const complexRoot = new THREE.Group();
complexRoot.name = 'Bateria (układ kompleksu)';
complexRoot.position.set(-XL, ZL, 0);
host.add(complexRoot);
const style = resolvePortBuildingStyle('earth');
function sunDir(sun, at, elDeg) {
  const az = Math.atan2(-(sun.y - at.y), sun.x - at.x);
  const el = elDeg * DEG;
  return [Math.cos(el) * Math.cos(az), Math.sin(el), -Math.cos(el) * Math.sin(az)];
}
const toWorld = (x, z, out) => { out[0] = P0.x + x - XL; out[1] = P0.y + z - ZL; return out; };
const toLocal = (gx, gy, out) => { out[0] = gx - P0.x + XL; out[1] = gy - P0.y + ZL; return out; };
const X = createBatteryMount({
  root: complexRoot, style, toLocal, toWorld, zywa, worker: useWorker,
  gasOn: params.get('gaz') !== '0', gasPreset, heatOn: params.get('drganie') !== '0', pyl: params.get('pyl') !== '0',
  ogon: params.get('ogon') === null ? undefined : Math.max(1, Number(params.get('ogon'))),
  sunChamber: () => sunDir(window.SUN, P0, SUN_ELEVATION), sunStation: () => sunDir(window.SUN, P0, SUN_ELEVATION),
  sunOpts: SUN_OPTS, oreSunOpts: ORE_SUN_OPTS, layers: { bg: 1, fg: 2 }, interiors: params.get('wnetrza') !== '0',
  rozklad: params.get('rozklad') !== '0', scal: params.get('scal') !== '0',
  rudaBufor: params.get('rudaBufor') !== '0', liniaWczesniej: params.get('liniaWczesniej') !== '0',
  kopceGora: params.get('kopceGora') === '1', kopceDal: params.get('kopceDal') === '1',
  // (O1) obudowa kotłów do oceny kształtu: `?obudowa=1` (bez nóg), `?obudowa=2` (+ suwnica nad otworem); domyślnie bez
  obudowa: Math.max(0, Math.min(2, Number(params.get('obudowa')) | 0)),
  onError: (t) => reportError(t),
  onProgress: (t) => { if (!shotMode) $('load').textContent = t; }
});

// ---------------------------------------------------------------------------
// ATLAS GRACZA z bryłami kolizji baterii (`batterySolids`) i wielokątami statków rudy w ruchu (poza z modelu stanowiska —
// co klatkę). Układ Atlasa = świat gry − P0 (ramka linii). Klawisz L — lot (jak `huta.js`).
let atlas = null;
let atlasCollision = null;
const flight = { on: false, zoom: 1, T: 0 };
const shipSolids = [];
if (zywa) {
  const collision = atlasCollision = new K7CollisionWorld();
  for (const q of batterySolids(-XL, -ZL)) collision.addPolygon(q.id, q.points.map(([x, z]) => ({ x, z })), 0, 150);
  for (const st of STANOWISKA) {
    const item = collision.addPolygon(`statek rudy ${st.id}`, [{ x: 0, z: 0 }, { x: 0, z: 0 }, { x: 0, z: 0 }, { x: 0, z: 0 }], 0, 150);
    collision.refresh(item, true);
    shipSolids.push(item);
  }
  // postój Atlasa: na wschód od pasa dokowego, za okręgiem obrotu S-C i na południe od płyt kotłów — dziobem na zachód
  const ATLAS_START = Object.freeze({ x: 5300 - XL, z: 12950 - ZL, angle: Math.PI });
  atlas = createDemoAtlas({ scene: Core3D.scene, collision, P0, sun: () => window.SUN, start: { ...ATLAS_START } });
}
/** Wielokąty statków rudy w kolizjach Atlasa z póz tej klatki (statek poza dzielnicą — wyłączony). */
function syncShipSolids(list) {
  for (const item of shipSolids) item.__seen = false;
  for (const s of list) {
    const k = STANOWISKA.findIndex((st) => s.id === `rudowiec-${st.id}`);
    if (k < 0 || !s.pose) continue;
    const item = shipSolids[k];
    const poly = shipPoly(s.pose.x - XL, s.pose.z - ZL, s.pose.heading);
    for (let q = 0; q < 4; q++) { item.polygon[q].x = poly[q][0]; item.polygon[q].z = poly[q][1]; }
    item.__seen = true;
  }
  for (const item of shipSolids) item.off = !item.__seen;
  for (const item of shipSolids) if (item.__seen) atlasCollision.refresh(item, false);
}
function setFlight(on) {
  if (!atlas) return;
  flight.on = !!on;
  if (flight.on) { state.mode = 'top'; state.cam.roll = 0; state.cam.zoom = flight.zoom; }
  if (!shotMode) $('viewSub').textContent = flight.on ? 'LOT ATLASEM (L — koniec): W / S — ciąg, A / D — obrót, Spacja — hamulec, Shift — dopalacz. Statki rudy w ruchu są bryłami kolizji.' : '';
}
function stepAtlas(dt) {
  if (dt <= 0 || !atlas) return;
  flight.T += dt;
  atlas.step(dt);
  if (flight.on && state.mode === 'top') {
    const p = atlas.player;
    const k = 1 - Math.exp(-4.5 * dt);
    state.cam.x += (P0.x + p.x + p.vx * 0.55 - state.cam.x) * k;
    state.cam.y += (P0.y + p.z + p.vz * 0.55 - state.cam.y) * k;
  }
}

// ---------------------------------------------------------------------------
// Widoki: kadry kamery gry (KADRY_B), kino (KINO_B), zoomy gry (G)
const VIEWS = [
  ...KADRY_B.map((v) => ({ key: v.key, name: v.name, top: v })),
  ...KINO_B.map((v) => ({ key: v.key, name: v.name, cine: v }))
];
/** Zoomy gry (Core3D: FOV 35°, wysokość kamery 1,5858 · H / zoom): cel [x, z] w kompleksie i zoom. */
const GAME_CAMS = Object.freeze([
  { target: 'kocioł K-S', x: KOTLY[1].x, z: KOTLY[1].z, zoom: 3.2 },
  { target: 'kocioł K-S', x: KOTLY[1].x, z: KOTLY[1].z, zoom: 1 },
  { target: 'kolektor', x: XL + KOLEKTOR.x, z: ZL, zoom: 1 },
  { target: 'rząd kotłów', x: KOTLY[1].x + 300, z: KOTLY[1].z, zoom: 0.33 },
  { target: 'stanowisko S-B z pasem', x: STANOWISKA[1].dx, z: 11500, zoom: 0.4 },
  { target: 'kominy', x: KOMINY_B[1].stack.x, z: KOMINY_B[1].stack.z - 400, zoom: 1 },
  { target: 'całość (Atlas daleko)', x: (OBRYS_B[0] + OBRYS_B[2]) / 2, z: (OBRYS_B[1] + OBRYS_PAS[3]) / 2, zoom: 0.035 }
]);
const state = { view: '1', mode: 'top', cam: { x: P0.x, y: P0.y, zoom: 0.2, roll: 0 }, fps: 60, speed: Number(params.get('tempo')) > 0 ? Number(params.get('tempo')) : 1, paused: false };
const cine = { persp: new THREE.PerspectiveCamera(42, 1, 5, 400000), target: new THREE.Vector3(), at: [0, 0, 0], az: 1, el: 0.6, dist: 900, cam: null };
cine.persp.up.set(0, 0, 1);
const _ft = { zoom: 1, x: 0, z: 0, roll: 0 };
let gameCamIdx = -1;
/** Kadr opisowy (`?opis=1`, kadr 1): z marginesem na lico rzędu zewnętrznego (v 6 300) i autostradę (v 14 000) z podpisami. */
const OPIS_VOL = Object.freeze([[OBRYS_PAS[0], 5900, OBRYS_PAS[2], 14420, 0, 0]]);
function applyTop(v) {
  const vol = opisOn && v.key === '1' ? [...v.vol, ...OPIS_VOL] : v.vol;
  frameTop(v.top, v.roll, W, H, shotMode ? 0 : PANEL_PX, _ft, vol);
  state.cam.zoom = _ft.zoom;
  state.cam.roll = _ft.roll;
  state.cam.x = P0.x + _ft.x - XL;
  state.cam.y = P0.y + _ft.z - ZL;
}
function applyView(key) {
  const v = VIEWS.find((q) => q.key === String(key).toUpperCase()) || VIEWS[0];
  if (flight.on) setFlight(false);
  state.view = v.key;
  if (v.top) { state.mode = 'top'; applyTop(v.top); } else {
    state.mode = 'cine';
    cine.at = v.cine.at.slice(); cine.az = v.cine.az; cine.el = v.cine.el; cine.dist = v.cine.dist;
  }
  if (!shotMode) $('viewSub').textContent = v.name;
  for (const b of viewButtons) b.classList.toggle('on', b.dataset.view === v.key);
  return v.name;
}
function applyGameCam(i) {
  const g = GAME_CAMS[i];
  if (!g) return null;
  if (flight.on) setFlight(false);
  gameCamIdx = i;
  state.view = 'G';
  state.mode = 'top';
  state.cam.x = P0.x + g.x - XL;
  state.cam.y = P0.y + g.z - ZL;
  state.cam.zoom = g.zoom;
  state.cam.roll = 0;
  const camH = (H * 0.5) / Math.tan(17.5 * DEG) / g.zoom;
  if (!shotMode) $('viewSub').textContent = `KAMERA GRY: ${g.target}, zoom ${g.zoom} — kamera ${camH.toFixed(0)} j. nad płaszczyzną gry`;
  for (const b of viewButtons) b.classList.toggle('on', b.dataset.view === 'G');
  return { ...g, camH };
}
function cineCamera() {
  const p = cine.persp;
  const ce = Math.cos(cine.el);
  // punkt kompleksu: wysokość K-7 → nad płaszczyzną gry → rysunek w konwencji gry
  cine.target.set(P0.x + cine.at[0] - XL, -(P0.y + cine.at[2] - ZL), mapZ(sceneHeight(cine.at[1]), 0.42));
  p.aspect = W / Math.max(1, H);
  p.near = Math.max(5, cine.dist * 0.03);
  p.updateProjectionMatrix();
  p.position.set(cine.target.x + Math.cos(cine.az) * ce * cine.dist, cine.target.y - Math.sin(cine.az) * ce * cine.dist, cine.target.z + Math.sin(cine.el) * cine.dist);
  p.lookAt(cine.target);
  p.updateMatrixWorld();
  if (!cine.cam) cine.cam = { mode: 'free3d', position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), fov: 42, near: 5, far: 400000, zoom: 1 };
  cine.cam.near = p.near;
  cine.cam.position.copy(p.position);
  cine.cam.quaternion.copy(p.quaternion);
  cine.cam.x = p.position.x;
  cine.cam.y = -p.position.y;
  return cine.cam;
}

// ---------------------------------------------------------------------------
// UI
const viewButtons = [...VIEWS.map((v) => ({ key: v.key, name: v.name })), { key: 'G', name: 'Kamera gry (zoomy gry)' }].map((v) => {
  const b = document.createElement('button');
  b.dataset.view = v.key;
  b.textContent = `${v.key} · ${v.name}`;
  b.addEventListener('click', () => { if (v.key === 'G') applyGameCam((gameCamIdx + 1) % GAME_CAMS.length); else applyView(v.key); canvas2d.focus(); });
  $('views').appendChild(b);
  return b;
});
const SPEEDS = [['pauza', 0], ['×¼', 0.25], ['×1', 1], ['×2', 2]];
const speedButtons = SPEEDS.map(([label, s]) => {
  const b = document.createElement('button');
  b.textContent = label;
  b.addEventListener('click', () => { setSpeed(s); canvas2d.focus(); });
  $('speeds').appendChild(b);
  return b;
});
function setSpeed(s) {
  state.paused = s === 0;
  if (s > 0) state.speed = s;
  speedButtons.forEach((b, i) => b.classList.toggle('on', state.paused ? SPEEDS[i][1] === 0 : SPEEDS[i][1] === state.speed));
}
let dragging = false;
let lastX = 0;
let lastY = 0;
const _rw = { x: 0, y: 0 };
const _rh = { hw: 0, hh: 0 };
canvas2d.addEventListener('contextmenu', (e) => e.preventDefault());
canvas2d.addEventListener('pointerdown', (e) => { dragging = true; lastX = e.clientX; lastY = e.clientY; canvas2d.setPointerCapture(e.pointerId); canvas2d.focus(); });
canvas2d.addEventListener('pointerup', () => { dragging = false; });
canvas2d.addEventListener('pointermove', (e) => {
  if (!dragging) return;
  const dx = e.clientX - lastX;
  const dy = e.clientY - lastY;
  lastX = e.clientX;
  lastY = e.clientY;
  if (state.mode === 'cine') { cine.az += dx * 0.005; cine.el = clamp(cine.el + dy * 0.004, 0.08, 1.5); return; }
  rollToWorld(dx, dy, state.cam.roll, _rw);
  state.cam.x -= _rw.x / state.cam.zoom;
  state.cam.y -= _rw.y / state.cam.zoom;
});
canvas2d.addEventListener('wheel', (e) => {
  e.preventDefault();
  if (state.mode === 'cine') { cine.dist = clamp(cine.dist * Math.exp(e.deltaY * 0.001), 60, 40000); return; }
  const k = Math.exp(-e.deltaY * 0.0012);
  const z0 = state.cam.zoom;
  const z1 = clamp(z0 * k, 0.035, 3.2);
  rollToWorld(e.clientX - W / 2, e.clientY - H / 2, state.cam.roll, _rw);
  state.cam.x += _rw.x / z0 - _rw.x / z1;
  state.cam.y += _rw.y / z0 - _rw.y / z1;
  state.cam.zoom = z1;
  if (flight.on) flight.zoom = z1;
}, { passive: false });
const ksiegaEl = $('ksiega');
addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement) return;
  if (atlas && e.code === 'KeyL') { setFlight(!flight.on); return; }
  if (atlas && flight.on && ATLAS_FLIGHT_KEYS.includes(e.code)) { atlas.keys.add(e.code); e.preventDefault(); return; }
  if (e.code === 'KeyB') { ksiegaEl.open = !ksiegaEl.open; updateHud(); return; }
  if (e.code === 'Space') { setSpeed(state.paused ? state.speed : 0); e.preventDefault(); return; }
  const k = e.code.startsWith('Digit') ? e.code.slice(5) : e.code.startsWith('Key') ? e.code.slice(3) : '';
  if (k === 'G') applyGameCam((gameCamIdx + 1) % GAME_CAMS.length);
  else if (VIEWS.some((v) => v.key === k)) applyView(k);
});
addEventListener('keyup', (e) => { if (atlas) atlas.keys.delete(e.code); });
addEventListener('blur', () => { if (atlas) atlas.keys.clear(); });

// ---------------------------------------------------------------------------
// PANEL: kotły (metal, faza, który leje, następny zrzut), linia, wyroby, statki, kominy; KSIĘGA (B)
const PROGRAM_NAMES = ['ARKUSZE', 'KRĘGI'];
const SHIP_NAMES = ['w drodze', 'podchodzi', 'przy pirsie', 'odpływa'];
const TRYB_NAMES = Object.fromEntries(Object.entries(TRYB).map(([k, v]) => [v, k.toLowerCase()]));
const t1 = (v) => (+v).toFixed(1).padStart(7);
const lastInfo = { calls: 0, triangles: 0 };
function updateHud() {
  if (shotMode || !zywa || !X.built) return;
  const b = X.battery();
  if (!b) return;
  const rows = [];
  for (const k of b.kotly) {
    const K = KOTLY.find((q) => q.id === k.id);
    let st = k.faza;
    if (k.leje) st = `<b class="hot">LEJE</b> · ${k.faza}`;
    else if (k.gotowy) st = `gotowy, kula trzyma ${k.trzyma.toFixed(0)} s`;
    const gal = k.galaz && k.galaz.t > 0.05 ? ` · gałąź ${k.galaz.t.toFixed(0)} t` : '';
    rows.push(`<span class="m m${K.metalIdx}">PIEC ${K.numer} ${K.metal}</span> ${st}${gal}`);
  }
  rows.push(`<span class="dim">następny zrzut: ${b.nastepny} (${KOTLY.find((q) => q.id === b.nastepny).metal}) · zrzutów ${b.stats.zrzutow}</span>`);
  if (b.linia) rows.push(`<span class="dim">linia: ${b.linia.metal || '—'} · rękaw ${b.linia.blonaT.toFixed(0)} t · ${(b.linia.Q).toFixed(2)} t/s · ${TRYB_NAMES[b.linia.tryb] || b.linia.tryb}</span>`);
  if (b.programy) rows.push(`<span class="dim">wyroby: stal ${PROGRAM_NAMES[b.programy[0]]}, miedź ${PROGRAM_NAMES[b.programy[1]]}, glin ${PROGRAM_NAMES[b.programy[2]]} · teraz ${PROGRAM_NAMES[b.program] || '—'}</span>`);
  if (b.statki) rows.push(`<span class="dim">statki: ${b.statki.map((s) => `${STANOWISKA[s.i].id} ${SHIP_NAMES[s.statek] || s.statek} (kopiec ${s.kopiecT.toFixed(0)} t)`).join(' · ')}</span>`);
  rows.push(`<span class="dim">kominy: ${b.kotly.map((k) => `${k.id} ${(k.komin * 60).toFixed(2)} t/s`).join(' · ')}</span>`);
  // (etap 7b) magazyn: zapas stref (sztuki / pojemność), kosz złomu, wydane na towar
  const mg = magazynPanel();
  if (mg) {
    const zs = (bay) => mg.strefy.filter((z) => z.bay === bay).map((z) => `<span class="m m${z.metal}">${z.nazwa}</span> ${z.n}/${z.cap}`).join(' · ');
    rows.push(`<span class="dim">skład K: ${zs(0)} · skład R: ${zs(1)}</span>`);
    rows.push(`<span class="dim">kosz złomu ${mg.kosz.t.toFixed(1)} t (${mg.kosz.stan}) · wywieziono ${mg.kosz.wywiezione.toFixed(0)} t · wydane: stal ${mg.wydane.steel.toFixed(0)} t, miedź ${mg.wydane.copper_wire.toFixed(0)} t, glin ${mg.wydane.aluminum.toFixed(0)} t</span>`);
  }
  const T = X.timing;
  rows.push(`<span class="dim">${state.fps.toFixed(0)} kl/s · krok ${T.stepMs.toFixed(2)} ms · rys. ${lastInfo.calls} · ×${state.paused ? 0 : state.speed}</span>`);
  rows.push(flight.on ? `<span class="dim">Atlas ${Math.hypot(atlas.player.vx, atlas.player.vz).toFixed(0)} j./s (L — koniec lotu)</span>` : '<span class="dim">L — lot Atlasem · B — księga</span>');
  $('summary').innerHTML = rows.join('\n');
  if (!ksiegaEl.open) return;
  const a = X.audit();
  const To = a.tony;
  const lines = [
    `wejście        <b>${t1(To.wejscie)}</b> t`,
    ...a.kotly.map((k, i) => `${KOTLY[i].id} ruda ${k.ruda.toFixed(0)} · przesyp ${k.przesyp.toFixed(0)} · komora ${k.komora.toFixed(0)}\n      gałąź ${k.galaz.toFixed(1)} · komin ${k.komin.toFixed(1)} · żużel ${k.zuzel.toFixed(1)}`),
    `gałęzie        <b>${t1(To.galezie)}</b> t`,
    `kolektor       <b>${t1(To.kolektor)}</b> t`,
    `linia          <b>${t1(To.linia)}</b> t`,
    `dzielenie      <b>${t1(To.dzielenie)}</b> t`,
    `magazyn        <b>${t1(To.magazyn)}</b> t`,
    ...(To.koszZlomu !== undefined ? [`kosz złomu     <b>${t1(To.koszZlomu)}</b> t · pole ${To.polKosza.toFixed(1)} t`, `wywieziony złom<b>${t1(To.wywiezionyZlom)}</b> t`] : []),
    `wydane K / R   <b>${t1(To.wydaneKasety)}</b> / ${To.wydaneKregi.toFixed(1)} t`,
    `przetop        <b>${t1(To.przetop)}</b> t`,
    `żużel          <b>${t1(To.zuzel)}</b> t`,
    `komin          <b>${t1(To.komin)}</b> t`,
    `zbiorniki      <b>${t1(To.zbiorniki)}</b> t · tlen ${To.tlen.toFixed(1)} t`,
    `zgorzelina     <b>${t1(To.zgorzelina)}</b> t`,
    `<span class="dim">bilans ${a.bilans} · styki ${a.styki.join('/')}</span>`,
    `<span class="dim">złych kroków ${a.zlychKrokow} z ${a.krokow} · najgorszy bilans ${a.najgorszyBilans}</span>`
  ];
  $('counters').innerHTML = lines.join('\n');
}

// ---------------------------------------------------------------------------
// Podpisy 2D (`?opis=1`): rzut punktów układu kompleksu bieżącą kamerą
const _pv = new THREE.Vector3();
function projectPoint(x, h, z, out = [0, 0, 0]) {
  const camObj = state.mode === 'cine' ? cine.persp : Core3D.cameraPersp;
  if (!camObj) { out[0] = out[1] = NaN; out[2] = 0; return out; }
  camObj.updateMatrixWorld();
  _pv.set(P0.x + x - XL, -(P0.y + z - ZL), h);
  const front = _pv.clone().applyMatrix4(camObj.matrixWorldInverse).z < 0 ? 1 : 0;
  _pv.project(camObj);
  out[0] = (_pv.x + 1) * 0.5 * W; out[1] = (1 - _pv.y) * 0.5 * H; out[2] = front;
  return out;
}
const LABELS = [
  ...KOTLY.map((K) => ({ t: `${K.id} · PIEC ${K.numer} ${K.metal}`, x: K.x + 1080, h: 0, z: K.z - 330, c: '#ffd27a' })),
  ...STANOWISKA.map((s) => ({ t: `${s.id} → ${s.kociol}`, x: s.dx, h: 0, z: (s.zasiek[1] + s.zasiek[3]) / 2, c: '#9fd3ff' })),
  { t: 'KOLEKTOR', x: XL + KOLEKTOR.x + 380, h: -522, z: ZL + 330, c: '#ffb070' },
  { t: 'LINIA (pokład −940)', x: XL + 2600, h: -940, z: ZL - 520, c: '#c9d3d9' },
  { t: 'KOMINY (3)', x: KOMINY_B[1].stack.x, h: 0, z: KOMINY_B[1].stack.z + 280, c: '#d6d6d6' },
  { t: 'SEPARATOR + 3 ZBIORNIKI', x: (SEPARATOR_B.x0 + SEPARATOR_B.x1) / 2 + 200, h: -800, z: SEPARATOR_B.z - 170, c: '#a8e0ff' },
  { t: 'SKŁAD K (kasety)', x: (MAG_K.x0 + MAG_K.x1) / 2, h: 0, z: (MAG_K.rails[0] + MAG_K.rails[1]) / 2, c: '#ffffff' },
  { t: 'SKŁAD R (kręgi)', x: (MAG_R.x0 + MAG_R.x1) / 2, h: 0, z: (MAG_R.rails[0] + MAG_R.rails[1]) / 2, c: '#ffffff' },
  { t: 'RZĄD ZEWNĘTRZNY (v ≤ 6 300)', x: (OBRYS_B[0] + OBRYS_B[2]) / 2, h: 0, z: 6150, c: '#ff9a9a' },
  { t: 'PAS DOKOWY (v 12 990 ± 360)', x: PAS.x0 + 900, h: 0, z: PAS.v - 470, c: '#7fe3a0' },
  { t: 'AUTOSTRADA (v ≥ 14 000)', x: (OBRYS_B[0] + OBRYS_B[2]) / 2, h: 0, z: 14180, c: '#ff9a9a' }
];
function drawOpis() {
  const c = ctx2d;
  const p = [0, 0, 0];
  const q = [0, 0, 0];
  c.save();
  const line = (x0, z0, x1, z1, col, dash = []) => {
    projectPoint(x0, 0, z0, p); projectPoint(x1, 0, z1, q);
    c.strokeStyle = col; c.lineWidth = 2; c.setLineDash(dash);
    c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]); c.stroke();
  };
  const xa = Math.min(OBRYS_PAS[0], PAS.x0) - 400;
  const xb = OBRYS_PAS[2] + 400;
  line(xa, 6300, xb, 6300, '#ff6a6a', [14, 8]);
  line(xa, 14000, xb, 14000, '#ff6a6a', [14, 8]);
  line(PAS.x0, PAS.v - PAS.half, STANOWISKA[2].dx, PAS.v - PAS.half, '#5fd38a', [8, 6]);
  line(PAS.x0, PAS.v + PAS.half, STANOWISKA[2].dx, PAS.v + PAS.half, '#5fd38a', [8, 6]);
  c.setLineDash([]);
  for (const s of STANOWISKA) {
    c.strokeStyle = '#5fd38a'; c.lineWidth = 1.5; c.beginPath();
    for (let k = 0; k <= 64; k++) {
      const a = (k / 64) * Math.PI * 2;
      projectPoint(s.obrot.x + Math.cos(a) * s.obrot.r, 0, s.obrot.z + Math.sin(a) * s.obrot.r, p);
      if (k) c.lineTo(p[0], p[1]); else c.moveTo(p[0], p[1]);
    }
    c.stroke();
  }
  const fs = Math.round(clamp(H / 48, 12, 30));
  c.font = `600 ${fs}px "Segoe UI", system-ui, sans-serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  for (const L of LABELS) {
    projectPoint(L.x, L.h, L.z, p);
    if (!p[2]) continue;
    const w = c.measureText(L.t).width;
    c.fillStyle = 'rgba(4,6,9,0.72)';
    c.fillRect(p[0] - w / 2 - 8, p[1] - fs * 0.75, w + 16, fs * 1.5);
    c.fillStyle = L.c;
    c.fillText(L.t, p[0], p[1]);
  }
  c.restore();
}

// ---------------------------------------------------------------------------
// Klatka
const cullInfo = { x: 0, y: 0, drawHalfW: 0, drawHalfH: 0, halfW: 0, halfH: 0 };
const view = { mode: 'top', cam: null, persp: null, cineDist: 0, W: 0, H: 0, fov: 35, pxScale: 1, realDt: 0, simDt: 0, stepLive: false, heatOn: true, rollToScreen };
const shipList = [];
let warmShip = 0;
const WARM_SHIP_OPTS = Object.freeze({ opacity: 1, vx: 0, vy: 0, throttle: 0.5 });
/** Pętla na żywo (bez `?shot=1`): krok strony z zegarem strony (tempo, pauza). */
let liveLoop = false;
/** (etap 8) Klatki na żywo z zegarem wstrzykniętym (`framesLive`): krok z `simDt` także bez pętli rAF. */
let forceLive = false;
function render(realDt) {
  const cam = state.mode === 'cine' ? cineCamera() : state.cam;
  view.mode = state.mode;
  view.cam = state.cam;
  view.persp = cine.persp;
  view.cineDist = cine.dist;
  view.W = W;
  view.H = H;
  view.fov = state.mode === 'cine' ? 42 : (Core3D.cameraPersp?.fov || 35);
  view.pxScale = Core3D.pxScale || 1;
  view.realDt = realDt;
  view.stepLive = zywa && (liveLoop || forceLive) && !state.paused;
  view.simDt = view.stepLive ? realDt * state.speed : 0;
  if (X.built) X.frame(view);
  ShipProxyBatch3D.begin(cam);
  X.ships(toWorld, shipList);
  for (const s of shipList) ShipProxyBatch3D.push(s.id, s.hull, s.x, s.y, s.angle, warmShip ? WARM_SHIP_OPTS : (s.opts || null));
  ShipProxyBatch3D.end();
  if (atlas) {
    if (X.built) syncShipSolids(shipList);
    if (liveLoop && flight.on) stepAtlas(realDt);
    atlas.place(flight.T);
  }
  const zoom = state.mode === 'cine' ? 1 : cam.zoom;
  cullInfo.x = cam.x;
  cullInfo.y = cam.y;
  rolledHalfExtents(W * 0.5 / zoom, H * 0.5 / zoom, state.mode === 'cine' ? 0 : state.cam.roll, _rh);
  cullInfo.drawHalfW = _rh.hw + 600;
  cullInfo.drawHalfH = _rh.hh + 600;
  cullInfo.halfW = cullInfo.drawHalfW * 3;
  cullInfo.halfH = cullInfo.drawHalfH * 3;
  SimClock.advance(realDt);
  Fx3D.update(view.simDt);
  updateHexShips3D(cam, ShipProxyBatch3D.engineEntities, cullInfo);
  drawHexShips3D(ctx2d, W, H);
  if (opisOn) drawOpis();
  const r = Core3D.lastFrameRenderInfo?.total || Core3D.renderer?.info?.render || null;
  lastInfo.calls = r ? r.calls || 0 : 0;
  lastInfo.triangles = r ? r.triangles || 0 : 0;
}
let lastMs = performance.now();
let hudAt = 0;
function loop(now) {
  const realDt = Math.min(0.1, Math.max(0, (now - lastMs) / 1000));
  lastMs = now;
  state.fps = state.fps * 0.95 + (realDt > 0 ? 1 / realDt : 60) * 0.05;
  liveLoop = true;
  try { render(realDt); } catch (err) { reportError(err.stack || String(err)); return; }
  if (now - hudAt > 250) {
    hudAt = now;
    if (zywa) updateHud();
    else {
      const sync = pipes.list.slice(pipes.atReady).filter((p) => p.sync).length;
      $('info').textContent = `${state.fps.toFixed(0)} kl/s · rysunki ${lastInfo.calls}\npipeline'y sync po starcie: ${sync}`;
    }
  }
  requestAnimationFrame(loop);
}

// ---------------------------------------------------------------------------
// Pipeline'y: licznik tworzonych synchronicznie (rysunek bez rozgrzewki) — ma być 0 po starcie
const pipes = { list: [], atReady: 0, compute: [], computeAtReady: 0, pending: 0 };
function hookPipelines() {
  const pu = Core3D.renderer?.backend?.pipelineUtils;
  if (!pu || pu.__bateriaHook) return;
  pu.__bateriaHook = true;
  const orig = pu.createRenderPipeline;
  pu.createRenderPipeline = function (ro, promises) {
    if (pipes.list.length < 4096) pipes.list.push({ sync: !promises, name: `${ro?.material?.name || ro?.material?.type || '?'} @ ${ro?.object?.name || ro?.object?.type || '?'}` });
    const n0 = promises ? promises.length : 0;
    const r = orig.call(this, ro, promises);
    // pipeline'y w budowie (asynchronicznie): klatki rozgrzewki czekają, aż wszystkie wrócą (osłona Core3D pomija rysunek
    // z pipeline'em w budowie — pierwszy kadr bez kadłubów statków)
    if (promises) for (let k = n0; k < promises.length; k++) { pipes.pending++; Promise.resolve(promises[k]).finally(() => { pipes.pending--; }); }
    return r;
  };
  const origC = pu.createComputePipeline;
  if (origC) {
    pu.createComputePipeline = function (pipeline, bindings) {
      if (pipes.compute.length < 4096) pipes.compute.push(pipeline?.computeProgram?.name || pipeline?.computeProgram?.stage || '?');
      return origC.call(this, pipeline, bindings);
    };
  }
}
/** Grupa rysunku po nazwie siatki i przodkach (rozbicie rysunków klatki). */
function drawGroup(o, kettle) {
  const n = o?.name || o?.type || '?';
  if (kettle && /^(Kociol_|Wytop_|Gaz)/.test(n)) return `kocioł ${kettle}`;
  if (/^Kociol_/.test(n)) return 'kotły';
  if (/^Magazyn_/.test(n)) return 'magazyn i kosz (wyroby, suwnice, stoły, kosz)';
  if (/^(Wytop_gaz|Gaz)/.test(n) || /gaz/i.test(n)) return 'gaz komór';
  if (/^Galezie_/.test(n)) return 'gałęzie i kolektor';
  if (/^(Formowanie_|Odzgorzanie_|Walcownia_)/.test(n)) return 'linia (struga, rękaw, pasmo, walcownia)';
  if (/^(Dzielenie_|Zwijanie|Zwijarka|Krag|Kreg|Tasma_kregu)/i.test(n)) return 'dzielenie i zwijanie';
  if (/^(Ruda_|Tasma_)/.test(n)) return 'ruda (partia, stanowiska, taśmy)';
  if (n === 'Huta_smuga') return 'smuga';
  for (let q = o; q; q = q.parent) {
    const pn = q.name || '';
    if (/^(Zasiek|Pirs|Odkurzacz|Szew baterii|Kominy baterii)/.test(pn)) return 'budowle zestawu';
    if (/Atlas/.test(pn)) return 'Atlas';
  }
  if (/ShipProxy|Proxy|SHIP|MainExhaust|shipNav/i.test(n)) return 'statki';
  return `inne: ${n}`;
}
/** Rysunki jednej klatki z rozbiciem na grupy, kotły i nazwy siatek (hak `backend.draw` na czas jednej klatki). */
function drawBreakdown() {
  const be = Core3D.renderer?.backend;
  if (!be) return null;
  const tally = {};
  const groups = {};
  const per = { 'K-N': 0, 'K-S': 0, 'K-P': 0, reszta: 0 };
  const orig = be.draw;
  be.draw = function (ro, info) {
    const o = ro.object;
    let tag = '';
    for (let q = o; q; q = q.parent) { const m = /^Kocioł (K-[NSP])/.exec(q.name || ''); if (m) { tag = m[1]; break; } }
    const key = `${tag ? `${tag} · ` : ''}${o?.name || o?.type || '?'}`;
    tally[key] = (tally[key] || 0) + 1;
    const g = drawGroup(o, tag);
    groups[g] = (groups[g] || 0) + 1;
    if (tag) per[tag]++; else per.reszta++;
    return orig.call(this, ro, info);
  };
  try { render(0); } finally { be.draw = orig; }
  return { suma: Object.values(tally).reduce((a, b) => a + b, 0), grupy: groups, naKociol: per, rysunki: tally };
}

// ---------------------------------------------------------------------------
// (etap 7b) MAGAZYN TRZECH METALI I KOSZ ZŁOMU — stan dla panelu i API (tylko odczyt modelu)
const METAL_NAZWY = ['STAL', 'MIEDŹ', 'GLIN'];
function magazynPanel() {
  const G = X.bat && X.bat.yard;
  if (!G) return null;
  const V = G.view;
  const strefy = G.streams.map((S, s) => {
    const q = s * LS_N;
    return { bay: S.bay, metal: S.metal, nazwa: METAL_NAZWY[S.metal], towar: S.towar, n: V.ls[q + LS.n], cap: V.ls[q + LS.cap], zam: V.ls[q + LS.zam], wyd: V.ls[q + LS.wyd], przelew: V.ls[q + LS.przelew], czeka: V.ls[q + LS.czeka], max: V.ls[q + LS.max], min: V.ls[q + LS.min] };
  });
  const K = V.ko;
  const wyd = (m) => V.lm[m * LM_N + LM.wyd] / 1536;
  return {
    strefy,
    kosz: { t: K[KO.units] / 1536, stan: KO_ST_NAMES[K[KO.st]], wywiezione: K[KO.wydU] / 1536, wymian: K[KO.nWym] },
    wydane: { steel: wyd(0), copper_wire: wyd(1), aluminum: wyd(2) }
  };
}
function koszState() {
  const G = X.bat && X.bat.yard;
  if (!G) return null;
  const V = G.view;
  const K = V.ko;
  const r = (v, d = 2) => +(+v).toFixed(d);
  const pole = [];
  for (let k = 0; k < KZ_CAP; k++) {
    const o = k * KZ_N;
    if (V.kz[o + KZ.st] === 0) continue;
    pole.push([KZ_ST_NAMES[V.kz[o + KZ.st]], V.kz[o + KZ.seq], r(V.kz[o + KZ.x]), r(V.kz[o + KZ.y]), r(V.kz[o + KZ.z]), r(V.kz[o + KZ.vx], 3), r(V.kz[o + KZ.vy], 3), r(V.kz[o + KZ.ax], 3), r(V.kz[o + KZ.ay], 3), r(V.kz[o + KZ.T], 0), r(V.kz[o + KZ.units] / 1536), r(V.kz[o + KZ.cu], 3), r(V.kz[o + KZ.al], 3)]);
  }
  const stos = [];
  for (let j = 0; j < KB_CAP; j++) {
    const b = j * KB_N;
    if (V.kb[b + KB.st] === 0) continue;
    stos.push([V.kb[b + KB.seq], r(V.kb[b + KB.dx]), r(V.kb[b + KB.dz]), r(V.kb[b + KB.y]), r(V.kb[b + KB.T], 0), r(V.kb[b + KB.cu], 3), r(V.kb[b + KB.al], 3)]);
  }
  return {
    czas: r(G.time), stan: KO_ST_NAMES[K[KO.st]], x: r(K[KO.x]), z: r(K[KO.z]), y: r(K[KO.y]), vx: r(K[KO.vx], 3), vz: r(K[KO.vz], 3), ax: r(K[KO.ax], 3), az: r(K[KO.az], 3),
    t: r(K[KO.units] / 1536), kawalki: K[KO.n], drobneT: r(K[KO.fines] / 1536), Tsr: r(K[KO.Tavg], 0), Tdrobnych: r(K[KO.Tf], 0), wypelnienie: r(K[KO.fill], 1),
    wymian: K[KO.nWym], wywiezione: r(K[KO.wydU] / 1536), Twywozu: r(K[KO.Twyd], 0), najwiecej: r(K[KO.maxU] / 1536), przepelnienie: K[KO.overflow], ujemneDrobne: K[KO.negFines],
    trzymaneMax: K[KO.nHeldMax], hamowanieMax: r(K[KO.aBrake], 1), przyjete: K[KO.nIn], pole, stos, obraz: X.mob ? { ...X.mob.stats } : null
  };
}
function magazynState() {
  const G = X.bat && X.bat.yard;
  if (!G) return null;
  const V = G.view;
  const r = (v, d = 2) => +(+v).toFixed(d);
  const wyroby = [];
  for (let i = 0; i < MG_CAP; i++) {
    const o = i * MG_N;
    if (V.p[o + MG.st] === MG_ST.WOLNY) continue;
    wyroby.push([V.p[o + MG.id], V.p[o + MG.typ], MG_ST_NAMES[V.p[o + MG.st]], r(V.p[o + MG.x]), r(V.p[o + MG.y]), r(V.p[o + MG.z]), r(V.p[o + MG.vx], 3), r(V.p[o + MG.vy], 3), r(V.p[o + MG.vz], 3), r(V.p[o + MG.ax], 3), r(V.p[o + MG.ay], 3), r(V.p[o + MG.az], 3), r(V.p[o + MG.Tavg], 1), r(G.time - V.p[o + MG.born], 1), V.p[o + MG.loc], V.p[o + MG.metal], r(V.p[o + MG.udzial], 4), V.p[o + MG.flag], V.p[o + MG.half], V.p[o + MG.n], r(V.p[o + MG.Tin], 0)]);
  }
  const suwnice = [];
  for (let k = 0; k < SW_CAP; k++) {
    const o = k * SW_N;
    const Wv = V.sw;
    suwnice.push([r(Wv[o + SW.x]), r(Wv[o + SW.z]), r(Wv[o + SW.y]), r(Wv[o + SW.vx], 3), r(Wv[o + SW.vz], 3), r(Wv[o + SW.vy], 3), r(Wv[o + SW.ax], 3), r(Wv[o + SW.az], 3), r(Wv[o + SW.ay], 3), SW_PH_NAMES[Wv[o + SW.ph]], Wv[o + SW.job], Wv[o + SW.prod], r(Wv[o + SW.field], 3)]);
  }
  const podnosniki = [];
  for (let k = 0; k < LF_CAP; k++) { const o = k * LF_N; podnosniki.push([r(V.lf[o + LF.y]), r(V.lf[o + LF.vy], 3), r(V.lf[o + LF.ay], 3), LF_ST_NAMES[V.lf[o + LF.st]], V.lf[o + LF.prod]]); }
  const stoly = [];
  for (let s = 0; s * IS_N < V.is.length; s++) { const o = s * IS_N; stoly.push([IS_ST_NAMES[V.is[o + IS.st]], r(V.is[o + IS.y]), r(V.is[o + IS.vy], 3), r(V.is[o + IS.ay], 3), r(V.is[o + IS.a], 4), r(V.is[o + IS.va], 4)]); }
  const metale = [0, 1, 2].map((m) => {
    const q = m * LM_N;
    return { tor: V.lm[q + LM.nTor], pod: V.lm[q + LM.nPod], sw: V.lm[q + LM.nSw], miejsca: V.lm[q + LM.nMag], stol: V.lm[q + LM.nIs], wydane: V.lm[q + LM.nWyd], wydaneT: r(V.lm[q + LM.wyd] / 1536, 1), wejscie: V.lm[q + LM.nWej], nietypowe: V.lm[q + LM.nietyp] };
  });
  const Lv = V.l;
  const a = G.audit();
  const p = magazynPanel();
  return {
    czas: r(G.time), strefy: p.strefy, metale, wydane: p.wydane, przelew: Lv[ML.przelew], awaria: Lv[ML.awaria], odlozen: Lv[ML.odlozen],
    ksiega: { bilans: a.balance, niezgodnosc: a.mismatch, metale: a.metale, kosz: a.kosz },
    wezly: Array.from(V.nocc), wyroby, suwnice, podnosniki, stoly, kosz: koszState(), obraz: X.mob ? { ...X.mob.stats } : null,
    liczniki: X.yardCounters ? X.yardCounters() : null,
    flagi: { PRZELEW: MG_F.PRZELEW, ZAPAS: MG_F.ZAPAS, NIETYP: MG_F.NIETYP }
  };
}
function magazynTrace(id) {
  const G = X.bat && X.bat.yard;
  if (!G) return null;
  const V = G.view;
  let w = null;
  for (let i = 0; i < MG_CAP; i++) {
    const o = i * MG_N;
    if (V.p[o + MG.st] === MG_ST.WOLNY || V.p[o + MG.id] !== id) continue;
    w = [V.p[o + MG.st], V.p[o + MG.x], V.p[o + MG.y], V.p[o + MG.z], V.p[o + MG.vx], V.p[o + MG.vy], V.p[o + MG.vz], V.p[o + MG.ax], V.p[o + MG.ay], V.p[o + MG.az], V.p[o + MG.Tavg], V.p[o + MG.metal]];
  }
  const sw = [];
  for (let k = 0; k < SW_CAP; k++) {
    const o = k * SW_N;
    const Wv = V.sw;
    sw.push([Wv[o + SW.x], Wv[o + SW.z], Wv[o + SW.y], Wv[o + SW.vx], Wv[o + SW.vz], Wv[o + SW.vy], Wv[o + SW.ax], Wv[o + SW.az], Wv[o + SW.ay], Wv[o + SW.ph], Wv[o + SW.prod] >= 0 ? V.p[Wv[o + SW.prod] * MG_N + MG.id] : -1, Wv[o + SW.job]]);
  }
  const lf = [];
  for (let k = 0; k < LF_CAP; k++) { const o = k * LF_N; lf.push([V.lf[o + LF.y], V.lf[o + LF.vy], V.lf[o + LF.ay], V.lf[o + LF.prod] >= 0 ? V.p[V.lf[o + LF.prod] * MG_N + MG.id] : -1]); }
  const is = [];
  for (let s = 0; s * IS_N < V.is.length; s++) { const o = s * IS_N; is.push([V.is[o + IS.st], V.is[o + IS.y], V.is[o + IS.a]]); }
  const K = V.ko;
  return { t: G.time, w, sw, lf, is, kosz: [K[KO.st], K[KO.x], K[KO.z], K[KO.vx], K[KO.vz], K[KO.ax], K[KO.az], K[KO.units] / 1536], wezly: Array.from(V.nocc) };
}

// ---------------------------------------------------------------------------
// API (scripts/webgpu/huta-bateria.mjs). Współrzędne w UKŁADZIE KOMPLEKSU (x, z; y — K-7, h — wysokość w scenie).
const nextTask = () => new Promise((ok) => setTimeout(ok, 0));
let startMs = 0;
window.__bateria = {
  ready: false,
  get errors() { return errors.slice(); },
  views() { return [...VIEWS.map((v) => ({ key: v.key, name: v.name, rodzaj: v.top ? 'z góry' : 'kino' })), { key: 'G', name: 'Kamera gry (zoomy gry)', rodzaj: 'z góry' }]; },
  view(k) { return String(k).toUpperCase() === 'G' ? applyGameCam(0) : applyView(k); },
  gameCam(i) { return applyGameCam(i); },
  gameCams() { return GAME_CAMS.map((g) => ({ ...g })); },
  camera(x, z, zoom, roll = 0) { if (flight.on) setFlight(false); state.mode = 'top'; state.cam.x = P0.x + x - XL; state.cam.y = P0.y + z - ZL; state.cam.zoom = zoom; state.cam.roll = roll; },
  cine(az, el, dist, x, y, z) {
    state.mode = 'cine';
    if (Number.isFinite(az)) cine.az = az;
    if (Number.isFinite(el)) cine.el = el;
    if (Number.isFinite(dist)) cine.dist = dist;
    if (Number.isFinite(x)) cine.at = [x, y, z];
  },
  speed(k) { setSpeed(k); },
  /** `seconds` symulacji bez zegara ściany (zrzuty); migawki rudy z ostatnich `tail` kroków. */
  async simulate(seconds, tail = 30) {
    const n = Math.max(0, Math.round(seconds / DT));
    const t0 = performance.now();
    const done = await X.stepN(n, tail);
    return { steps: done, ms: performance.now() - t0, czas: X.bat ? X.bat.time : 0 };
  },
  /**
   * Krokuje (po `krok` s) do pierwszego NOWEGO zdarzenia spełniającego warunek ('zrzut:K-P', 'zmiana-metalu',
   * 'statek-obrot:S-B', 'statek-przy-pirsie:S-A', 'warga:K-N', 'gotowy:K-S', 'zamowienie:K-N' albo funkcja zdarzenia), najwyżej
   * `max` s. Wynik: { ok, czekano [s], czas modelu, zdarzenie }.
   */
  async until(cond, max = 400, krok = 0.1) {
    const match = eventMatcher(cond);
    const from = X.ev.n;
    let t = 0;
    const find = () => X.ev.since(from, match);
    let hit = find();
    while (!hit && t < max) {
      await X.stepN(Math.max(1, Math.round(krok / DT)), 0);
      t += krok;
      hit = find();
    }
    await X.stepN(X.ore ? X.ore.B.L + 2 : 1, 8);
    return { ok: !!hit, czekano: +t.toFixed(2), czas: X.bat ? +X.bat.time.toFixed(2) : 0, zdarzenie: hit || null };
  },
  events(fromN = 0) { return X.ev.after(fromN); },
  battery() { return X.battery(); },
  audit() { return X.audit(); },
  /** Księga na żywo: próbki co 1 s (konta, kotły, błona, przepływ), złe kroki, najgorszy bilans. */
  ledger() { const L = X.ledger; return { probki: L.samples.slice(), zlychKrokow: L.bad, krokow: L.steps, najgorszyBilans: L.worst, najgorszeStyki: L.worstStyk, pierwszyZly: L.firstBad }; },
  ledgerReset() { const L = X.ledger; L.samples.length = 0; L.bad = 0; L.steps = 0; L.worst = 0; L.worstStyk = 0; L.firstBad = null; },
  /** Statystyki modelu baterii (zrzuty, gotowość, zamówienia, wargi, trzymania, pas). */
  batteryStats() { const s = X.bat.stats; return { zrzuty: s.pours.map((p) => ({ t: +p.t.toFixed(2), kociol: KOTLY[p.i].id, metal: p.metal, trzymanie: +p.hold.toFixed(1), V: +p.V.toFixed(1), D: +p.D.toFixed(2) })), wargi: s.lips.map((l) => ({ t: +l.t.toFixed(2), kociol: KOTLY[l.i].id, D: +l.D.toFixed(2), blona: +l.blona.toFixed(1) })), glodS: s.starveT, poZaPraca: s.modeBadT, blonaMin: s.vMin, blonaMax: s.vMax, pas: { ...s.lane }, krotkie: s.short.length, zamowien: s.orders.length }; },
  async hash() {
    // liczniki stanowisk z tej samej chwili: czekanie, aż workery odpowiedzą na wszystkie żądania (krok n + L + 1)
    const B = X.ore.B;
    for (let g = 0; g < 4000 && B.st.some((S) => S.lastTo < B.steps + B.L + 1); g++) await new Promise((ok) => setTimeout(ok, 1));
    return X.hash();
  },
  chambers() { return X.chambers(); },
  ore() { return X.oreStats(); },
  /** Pozy statków rudy (układ kompleksu; z migawek stanowisk) i wielokąty obrysu — sprawdzanie przenikania. */
  shipPoses() {
    if (!X.ore) return [];
    return X.ore.B.st.map((S) => { const p = S.poseL; return { i: S.i, widoczny: p[14] > 0.5, x: p[0] + S.dx, z: p[1], kurs: p[2], obrys: shipPoly(p[0] + S.dx, p[1], p[2]) }; });
  },
  profReset() { X.profReset(); },
  prof() { const s = X.stats(); return { klatka: s.kosztKlatki, krok: s.kosztKroku, krokStrony: s.krok, ruda: X.ore ? { kosztStrony: X.oreStats().kosztStrony, migawki: X.ore.B.profile() } : null }; },
  atlas(x, z, angle = 0, fly = true) {
    if (!atlas) return null;
    atlas.teleport(x - XL, z - ZL, angle);
    setFlight(fly);
    state.cam.x = P0.x + x - XL; state.cam.y = P0.y + z - ZL;
    return this.atlasState();
  },
  atlasState() { return atlas ? { x: atlas.player.x + XL, z: atlas.player.z + ZL, angle: atlas.player.angle, speed: Math.hypot(atlas.player.vx, atlas.player.vz), lot: flight.on, uderzenia: atlasCollision.hits, ostatnie: atlasCollision.lastHit } : null; },
  atlasFly(seconds, keys = ['KeyW']) {
    if (!atlas) return null;
    atlas.keys.clear();
    for (const k of keys) atlas.keys.add(k);
    const n = Math.round(seconds * 120);
    const tor = [];
    for (let i = 0; i <= n; i++) {
      if (i) stepAtlas(1 / 120);
      if (i % 30 === 0) tor.push([+(i / 120).toFixed(2), +(atlas.player.x + XL).toFixed(1), +(atlas.player.z + ZL).toFixed(1), +atlas.player.angle.toFixed(3)]);
    }
    atlas.keys.clear();
    return { tor, ...this.atlasState() };
  },
  drawBreakdown() { return drawBreakdown(); },
  /**
   * (etap 7b) MAGAZYN TRZECH METALI (serie): wyroby [id, typ, stan, x, y, z, vx, vy, vz, ax, ay, az, T śr., wiek, miejsce,
   * metal, udział, flagi, połowa, liczba arkuszy, T przy wjeździe], suwnice, podnośniki, stoły, strefy (zapas / pojemność,
   * zamówione, wydane, przelew, czeka), konta metali, liczniki, kosz, obraz. Współrzędne kompleksu (x, z), wysokości K-7.
   */
  magazyn() { return magazynState(); },
  /** (etap 7b) Ślad co krok: wyrób `id` [stan, x, y, z, vx, vy, vz, ax, ay, az, T, metal], suwnice, podnośniki, stoły, kosz. */
  magazynSlad(id = -1) { return magazynTrace(id); },
  /** (etap 7b) Kosz złomu: stan, położenie, zawartość, kawałki w polu i na stosie. */
  kosz() { return koszState(); },
  /**
   * (etap 8) Klatki NA ŻYWO z zegarem wstrzykniętym (`fps`), aż model dojdzie do kroku `+kroki` (sprawdzenie rozkładu kroku:
   * ten sam skrót co `simulate`). Między klatkami zadanie w tle (odpowiedzi workerów rudy). Wynik: klatki, kroki, jednostki
   * na klatkę (największa liczba), zatrzymania.
   */
  async framesLive(kroki, fps = 240) {
    // (K2-P) koniec po kroku STRONY (`stepFinish` — klatka końca kroku): z linią przed klatką końca kroku krok baterii
    // kończy się klatkę wcześniej, a obraz i stanowiska dostają go dopiero w klatce końca
    const PB = X.ore.B;
    const target = PB.steps + kroki;
    let frames = 0; let maxUnits = 0;
    forceLive = true;
    try {
      for (let g = 0; PB.steps < target && g < kroki * 64; g++) {
        render(1 / fps);
        frames++;
        if (X.fp[6] > maxUnits) maxUnits = X.fp[6];
        if (frames % 8 === 0 || X.fp[7] === 0) await nextTask();
      }
    } finally { forceLive = false; }
    return { klatek: frames, krok: X.bat.steps, jednostekNaKlatkeMax: maxUnits, zaczete: X.spreader ? X.spreader.done : 0, zatrzymania: X.ore.B.stalls };
  },
  /**
   * (etap 8) A/B W BIEGU (ta sama strona, ta sama chwila): `dynCache` — pamięć bryły ruchomej komór (`WytopObraz`),
   * `rozklad` — rozkład kroku na klatki. Bez argumentu — stan; `dyn` — liczba przebudów bryły ruchomej na komorę.
   */
  ab(o = {}) {
    if (o.dynCache !== undefined) for (const c of X.wnetrza) c.w.dynCache = !!o.dynCache;
    if (o.rozklad !== undefined) X.setRozklad(!!o.rozklad);
    // (K2-P) podwójny bufor rudy, linia przed klatką końca kroku, kopce (stosy przed resztą passa, D-20)
    if (o.rudaBufor !== undefined) X.setRudaBufor(!!o.rudaBufor);
    if (o.liniaWczesniej !== undefined) X.setLiniaWczesniej(!!o.liniaWczesniej);
    if (o.kopceGora !== undefined) X.setKopceGora(!!o.kopceGora);
    if (o.kopceDal !== undefined) X.setKopceDal(!!o.kopceDal);
    // obraz gazu komór (marsz przez pole) wyłączony — tylko do pomiaru kosztu GPU obrazu gazu (krok pola liczy się dalej)
    if (o.gazObraz !== undefined) for (const c of X.wnetrza) if (c.gasFrame) c.gasFrame.on = !!o.gazObraz;
    // (pomiar) grupa obrazu ukryta — udział grupy w koszcie GPU / CPU rysunku: 'ruda' | 'wnetrza' | 'kotly' | 'linia' | 'budowle'
    if (o.ukryj !== undefined) {
      const groups = {
        ruda: () => (X.ore ? [X.ore.root, ...X.tasmy.map((c) => c.mesh)] : []),
        tasmy: () => X.tasmy.map((c) => c.mesh),
        rudaPartia: () => (X.ore ? X.ore.partia.meshes || [X.ore.partia.bgGroup, X.ore.partia.fgGroup] : []),
        rudaPartiaSiatki: () => { const out = []; if (X.ore) for (const g of [X.ore.partia.bgGroup, X.ore.partia.fgGroup]) g.traverse((m) => { if (m.isMesh) out.push(m); }); return out; },
        wnetrza: () => X.wnetrza.flatMap((c) => c.w.meshes),
        kotly: () => X.kotly.map((k) => k.kociol.mesh),
        linia: () => [...(X.linia ? X.linia.meshes || [] : []), ...(X.dz ? X.dz.meshes || [] : []), ...(X.mob ? X.mob.meshes || [] : []), ...(X.zl ? X.zl.meshes || [] : [])],
        budowle: () => X.B.map((b) => b.root)
      };
      if (!X._hidden) X._hidden = [];
      for (const ob of X._hidden) ob.visible = true;
      X._hidden = [];
      let list = groups[o.ukryj] ? groups[o.ukryj]() : [];
      // 'nazwa:<wyrażenie>' — siatki baterii o nazwie pasującej do wyrażenia
      if (String(o.ukryj).startsWith('nazwa:')) { const re = new RegExp(String(o.ukryj).slice(6)); list = []; complexRoot.traverse((m) => { if (m.isMesh && re.test(m.name || '')) list.push(m); }); }
      for (const ob of list) if (ob && ob.visible) { ob.visible = false; X._hidden.push(ob); }
    }
    return {
      dynCache: X.wnetrza.map((c) => c.w.dynCache !== false), rozklad: !!X.spreader, dyn: X.wnetrza.map((c) => c.w.dynBuilds || 0),
      rudaBufor: !!(X.ore && X.ore.B.double && X.ore.B.buffered), liniaWczesniej: !!X.liniaW, kopceGora: X.kopce.gora, kopceDal: X.kopce.dal, kopceTylkoWierzch: X.kopce.tylkoWierzch
    };
  },
  async renderFrames(n = 1, dt = 1 / 60) {
    for (let i = 0; i < n; i++) { render(dt); if (i + 1 < n) await nextTask(); }
    return { ...lastInfo };
  },
  /** Rzut punktu układu kompleksu (x, h — wysokość w scenie nad płaszczyzną gry, z) albo listy [[x, h, z], …] na ekran. */
  project(x, h, z) {
    if (Array.isArray(x)) return x.map(([a, b, c]) => projectPoint(a, b, c, [0, 0, 0]).map((v) => +v.toFixed(2)));
    return projectPoint(x, h, z, [0, 0, 0]).map((v) => +v.toFixed(2));
  },
  stats() {
    const sync = pipes.list.filter((p) => p.sync);
    const after = pipes.list.slice(pipes.atReady).filter((p) => p.sync);
    return {
      ...lastInfo, view: state.view, mode: state.mode, cam: { ...state.cam }, W, H, fps: +state.fps.toFixed(1), zywa, worker: useWorker,
      pipelines: {
        total: pipes.list.length, sync: sync.length, syncAfterReady: after.length, syncAfterReadyList: after.slice(0, 12).map((p) => p.name), syncList: sync.slice(0, 12).map((p) => p.name),
        compute: pipes.compute.length, computeAfterReady: pipes.compute.length - pipes.computeAtReady, computeAfterReadyList: pipes.compute.slice(pipes.computeAtReady, pipes.computeAtReady + 12),
        pending: pipes.pending
      },
      rozklad: X.spreader ? { kroki: X.spreader.steps, zatrzymania: X.spreader.stalls } : null, scal: params.get('scal') !== '0',
      startMs, mount: X.stats(), waiting: ShipProxyBatch3D.stats.waitingImage, gpuMs: Core3D.gpuFrameMs || 0, errors: errors.slice()
    };
  },
  fill(key, Wv = W, Hv = H) { const f = fillOf(key, Wv, Hv, key === '1' ? OBRYS_PAS : OBRYS_B); return { cols: +f.cols.toFixed(3), rows: +f.rows.toFixed(3), zoom: +f.cam.zoom.toFixed(4) }; },
  solids() { return batterySolids().map((q) => ({ id: q.id, points: q.points.map(([x, z]) => [+x.toFixed(1), +z.toFixed(1)]) })); },
  snapshot(type = 'image/jpeg', quality = 0.9) { render(0); return canvas2d.toDataURL(type, quality); },
  opis(on) { opisOn = !!on; if (state.mode === 'top' && state.view !== 'G') applyView(state.view); return opisOn; },
  get layout() { return JSON.parse(JSON.stringify(UKLAD_BATERII, (k, v) => (k === 'geo' || k === 'path' ? undefined : v))); },
  get state() { return state; },
  get mount() { return X; },
  /** Stałe dla harnessu (gałęzie, kotły). */
  consts: { LIN_STAN, KOM, PROGRAM }
};

// ---------------------------------------------------------------------------
// Start
const pageT0 = performance.now();
try {
  if (!(await Core3D.ready)) throw new Error(`WebGPU: ${Core3D.gpuError || 'brak urządzenia — demo wymaga przeglądarki z WebGPU'}`);
  hookPipelines();
  await X.build();
  // ROZBIEG pod kurtyną (model do pierwszego metalu na wardze, potem ogon z obrazem)
  await X.runUp();
  setSpeed(state.speed);
  {
    const vq = params.get('view');
    if (vq && vq.toUpperCase() === 'G') applyGameCam(0);
    else applyView(vq && VIEWS.some((q) => q.key === vq.toUpperCase()) ? vq.toUpperCase() : '1');
  }
  // klatki rozgrzewki: kule rysowane także przy pustej komorze, proxy statków z ciągiem (obraz kadłuba wczytuje się w tle),
  // Atlas z płomieniami dysz
  for (const c of X.wnetrza) c.w.forceBall = true;
  warmShip = 1;
  if (atlas) { atlas.thrustMain = 1; atlas.thrustRetro = 1; }
  for (let k = 0; k < 200; k++) {
    render(0);
    if (ShipProxyBatch3D.stats.waitingImage === 0 && (!atlas || atlas.texturesReady()) && pipes.pending === 0 && k > 4) break;
    await new Promise((ok) => setTimeout(ok, 40));
  }
  if (atlas) { atlas.thrustMain = 0; atlas.thrustRetro = 0; }
  for (const c of X.wnetrza) c.w.forceBall = false;
  warmShip = 0;
  render(0);
  pipes.atReady = pipes.list.length;
  pipes.computeAtReady = pipes.compute.length;
  startMs = Math.round(performance.now() - pageT0);
  $('load').style.display = 'none';
  window.__bateria.ready = true;
  if (!shotMode) { lastMs = performance.now(); requestAnimationFrame(loop); }
} catch (err) {
  reportError(err.stack || String(err));
}
