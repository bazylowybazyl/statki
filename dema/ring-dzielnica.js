// Demo: DZIELNICE RINGU ZIEMI (prototypy 2026-11-13) — jedna strona dla całego ringu albo jednej dzielnicy.
//   /dema/ring-dzielnica.html            — CAŁOŚĆ: port ze stocznią w środku, po lewej fabryki, huta, elektronika, po prawej
//                                           zbrojownia, składy, dworzec — obok siebie na jednym łuku ringu (bez szpar)
//   /dema/ring-dzielnica.html?d=huta     — jedna dzielnica; ?d=huta,fabryki — wybrane obok siebie
// Dzielnica to wtyczka `dema/ring-dzielnice/<id>/index.js` (układ + bryły + opcjonalny ruch); gospodarz daje resztę:
// potok renderu gry (Core3D), ścianę ringu i drogę z kratownicą na całym łuku, zatoki ciężarówek i przystanki kolei,
// statki w dokach (proxy ruchu v2), Atlasa 1:1 z kolizjami, kamerę, panel. Złożenie: `kit/zlozenie.js` — każda dzielnica
// dostaje obrót wokół środka ringu, jej budowle własną ramkę. Kontrakt wtyczki: dema/ring-dzielnice/README.md.
// Serwowanie: `npm run dev` (?view=1…9, ?shot=1 — bez panelu, do zrzutów).
import * as THREE from 'three';
import { Core3D } from '../src/3d/core3d.js';
import { drawHexShips3D, initHexShips3D, resizeHexShips3D, updateHexShips3D } from '../src/3d/hexShips3D.js';
import { Fx3D } from '../src/3d/fxParticles3D.js';
import { ShipProxyBatch3D } from '../src/3d/shipProxyBatch3D.js';
import { CargoContainers3D } from '../src/3d/cargoContainers3D.js';
import { CargoDrones3D } from '../src/3d/cargoDrones3D.js';
import { CARGO_DRONE, CARGO_DRONE_STRIDE } from '../src/game/cargoPortOps.js';
import { resolvePortBuildingStyle } from '../src/3d/portBuildings/portBuildingStyle.js';
import { portModuleFrame } from '../src/3d/portBuildings/portModuleTraffic.js';
import { PortBuilding3D } from '../src/3d/portBuildings/portBuildings3D.js';
import { HULL_BUILD_Y, PortHullBuild3D } from '../src/3d/portBuildings/portHullBuild3D.js';
import { hullBuildFront } from '../src/3d/portBuildings/portShipyardLayout.js';
import { trafficHullRenderSize } from '../src/data/trafficHulls.js';
import { K7CollisionWorld, K7RoofFade, K7_ATLAS, k7HeightToZ } from '../src/3d/haloRing/haloPortK7Layout.js';
import { createDemoAtlas } from './ring-dzielnice/kit/atlas.js';
import { yardPoint, yardRadial, yardTangent, yardToArc } from './ring-dzielnice/kit/uklad.js';
import { buildBandScene, buildDistrictRoadScene, buildHangarRoofScene } from './ring-dzielnice/kit/sceny.js';
import { RING_ORDER, chainOffsets, composeRing } from './ring-dzielnice/kit/zlozenie.js';
import { TworzywoRecorder } from './ring-dzielnice/kit/tworzywo.js';
import { Tworzywo3D } from './ring-dzielnice/kit/tworzywo3d.js';
import { createGameRing, thetaToS } from './ring-dzielnice/kit/ringGry.js';
import { buildRingPylonScene, pylonOutline, pylonPlan } from './ring-dzielnice/kit/pylonyRingu.js';
import { ringPortElements, ringSlabSolids, ringTransitFit, sToTheta, transitOpening } from './ring-dzielnice/kit/ringGryUklad.js';
import { buildPassageRoofScene, buildPassageScene, carveScene, carveSolids, passageAt, passagePlan } from './ring-dzielnice/kit/przejscieTranzytu.js';
import { createRingSmoke } from './ring-dzielnice/kit/dym3d.js';
import { createRingRail } from './ring-dzielnice/kit/kolej3d.js';
import { planHabitatLine } from './ring-dzielnice/kit/kolejSiec.js';

const params = new URLSearchParams(location.search);
const shotMode = params.get('shot') === '1';
// Ring Ziemi z gry (kit/ringGry.js) zamiast zastępczego pasu „Ściana ringu”: ?ring=0 — stary pas;
// ?portRingu=1 — zostaw port ringu gry (hale K-7, zatoki) pod dzielnicami (porównanie); ?jakosc=low|medium|high|ultra.
const RING_FROM_URL = params.get('ring') !== '0';
const SHOW_RING_PORT = params.get('portRingu') === '1';
const RING_QUALITY = params.get('jakosc') || 'high';
// Strefa przemysłowa na podłodze habitatu pod łukiem dzielnic (opcja ringu `floorSites`); ?strefa=0 — habitat jak w grze.
const RING_INDUSTRY = params.get('strefa') !== '0';
if (shotMode) document.body.classList.add('shot');
const $ = (id) => document.getElementById(id);
const DEG = Math.PI / 180;
const wanted = (params.get('d') || 'ring').replace(/[^a-z0-9,-]/gi, '');
const WHOLE = wanted === 'ring';

// ---------------------------------------------------------------------------
// Błędy na ekranie (shadery, wyjątki) — demo ma je pokazywać, nie połykać.
const errors = [];
function reportError(text) {
  errors.push(String(text).slice(0, 2000));
  const el = $('errors');
  el.style.display = 'block';
  el.textContent = errors.join('\n\n');
  console.error(text);
}
window.addEventListener('error', (e) => reportError(`JS: ${e.message} @ ${e.filename}:${e.lineno}`));
window.addEventListener('unhandledrejection', (e) => reportError(`Promise: ${e.reason?.stack || e.reason}`));

// ---------------------------------------------------------------------------
// Core3D jak w grze (kanwa WebGPU pod spodem, klatka kopiowana na 2D)
const canvas2d = $('c');
const ctx2d = canvas2d.getContext('2d');
const glCanvas = $('webgl-layer');
let W = canvas2d.width = innerWidth;
let Hh = canvas2d.height = innerHeight;
glCanvas.width = W;
glCanvas.height = Hh;
initHexShips3D({ canvas: glCanvas });
// GŁĘBIA PRZY DALEKIM ODDALENIU: kamera z góry stoi tym dalej, im mniejszy zoom (przy całym ringu ~120 tys. j.), a bliska
// płaszczyzna kamery Core3D jest stała (100 j.). Rozdzielczość głębi spada wtedy do kilku jednostek i dach budowli
// (2,5 j. nad korpusem) na zmianę wygrywa i przegrywa z korpusem — całe płaszczyzny czernieją przy niektórych
// oddaleniach. Demo odsuwa bliską płaszczyznę razem z kamerą (Core3D ustawia ją w syncCamera w każdym passie).
const DEPTH_FIX = new URLSearchParams(location.search).get('glebia') !== '0';      // ?glebia=0 — bez poprawki (A/B)
const syncCamera0 = Core3D.syncCamera.bind(Core3D);
Core3D.syncCamera = (cam, w, h, off = 0) => {
  const out = syncCamera0(cam, w, h, off);
  if (cam && cam.mode !== 'free3d' && DEPTH_FIX) {
    const near = Math.max(100, 0.4 * (Core3D.cameraPersp.position.z - 2500));
    if (near !== Core3D.cameraPersp.near) { Core3D.cameraPersp.near = near; Core3D.cameraPersp.updateProjectionMatrix(); }
  }
  return out;
};
CargoContainers3D.attach(Core3D.scene);
CargoDrones3D.attach(Core3D.scene);
addEventListener('resize', () => {
  W = canvas2d.width = innerWidth;
  Hh = canvas2d.height = innerHeight;
  resizeHexShips3D(W, Hh);
});

// Początek układu (krawędź ścian ringu, s = 0 złożenia) daleko od zera — precyzja float32 jak w grze.
const P0 = Object.freeze({ x: 7_080_000, y: 6_290_000 });
window.SUN = { x: P0.x - 1_150_000, y: P0.y + 420_000, r: 2600 };

(function addStars() {
  const n = 4200;
  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  let seed = 4242;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < n; i++) {
    pos[i * 3] = P0.x + (rnd() - 0.5) * 1100000;
    pos[i * 3 + 1] = -P0.y + (rnd() - 0.5) * 760000;
    pos[i * 3 + 2] = -90000 - rnd() * 40000;
    const b = Math.pow(rnd(), 6) * 1.3 + 0.06;
    const tint = rnd();
    col[i * 3] = b * (0.85 + 0.15 * tint);
    col[i * 3 + 1] = b * 0.92;
    col[i * 3 + 2] = b * (1.05 - 0.15 * tint);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true, depthWrite: false }));
  pts.frustumCulled = false;
  pts.layers.set(1);
  Core3D.scene.add(pts);
})();

const host = new THREE.Group();
host.name = 'RingZiemi (gospodarz)';
host.position.set(P0.x, -P0.y, 0);
Core3D.scene.add(host);
const LAYER_BG = 1;
const LAYER_FG = 2;
// Ramka wspólna: x lokalne = +X sceny, z lokalne = −Y sceny (= +y gry, w dół ekranu) — układ lokalny = przesunięcie gry.
const FRAME = portModuleFrame(0, 0, -Math.PI / 2);

const state = {
  showShips: true,
  roofsOff: false,
  cam: { x: P0.x, y: P0.y + 2200, zoom: 0.05 },
  follow: false,
  mode: 'game',               // game | cine
  view: 1,
  fps: 60,
  T: 0,
  speed: 1,
  ringOn: RING_FROM_URL,
  marks: params.get('znaczniki') === '1'     // znaczniki 2D elementów ringu z gry (tranzyty, port ringu)
};

// Ring z gry: tworzony po Core3D.ready (przed pierwszą klatką), przy ?ring=0 — dopiero po włączeniu w panelu.
let gameRing = null;
let gameRingPending = null;
// Atlas dla wycięcia dachu ringu nad statkiem (kit/ringGry.js — `setShip`, wzór gry): świat gry, pola co klatkę w render()
const ringShip = { x: 0, y: 0, w: K7_ATLAS.w };
function ensureGameRing() {
  if (gameRing || gameRingPending) return gameRingPending;
  gameRingPending = createGameRing({
    P0, arcMin: ring.merged.roadMin, arcMax: ring.merged.roadMax, showPort: SHOW_RING_PORT, quality: RING_QUALITY, sun: window.SUN,
    industry: RING_INDUSTRY ? railIndustryRange() : null
  }).then((g) => { gameRing = g; g.setOn(state.ringOn); g.setShip(ringShip); return g; })
    .catch((err) => { reportError(`Ring z gry: ${err.stack || err}`); return null; });
  return gameRingPending;
}
function setRingOn(v) {
  state.ringOn = !!v;
  if (state.ringOn) ensureGameRing();
  if (gameRing) gameRing.setOn(state.ringOn);
}
const gameRingShown = () => !!(gameRing && state.ringOn && gameRing.ready);

// Pylony od podłogi habitatu do rzędu przy ringu (decyzja użytkownika 2026-11-13): budowane, gdy ring jest gotowy (wiadomo,
// gdzie stoją kopuły i megabudowle habitatu), widoczne tylko z ringiem z gry.
let pylonBuilding = null;
let pylonList = [];
// KOLEJ RINGU (2026-11-22, kit/kolej3d.js): pylony kolei habitatu rysuje kolej (dźwigar otwarty, portal w boku stopy) —
// budowla pylonów je pomija; pylon kolei spoza złożenia (za ostatnią dzielnicą) dostaje tu zwykły obrys kolizji.
let kolej = null;
function buildPylons() {
  const g = gameRing;
  const fm = g.layout.radii.floorMid;
  const k = ring.merged.R0 / fm;
  const skip = g.elements.filter((e) => e.kind === 'tranzyt').map((e) => [e.s0 - 600, e.s1 + 600]);
  for (const pl of PASSAGES) skip.push([pl.rowCut[0] - 200, pl.rowCut[1] + 200]);
  const obstacles = [...(g.ring.domes || []), ...(g.ring.landmarks || [])]
    .map((o) => ({ s: thetaToS(o.theta), halfS: (o.reachA || o.r || 600) * k, z: o.z, halfZ: o.reachQ || o.r || 600 }));
  pylonList = pylonPlan({ sMin: ring.merged.sMin, sMax: ring.merged.sMax, skip, obstacles });
  const railPylons = new Set((kolej?.railPylons || []).map(Math.round));
  pylonBuilding = mk(buildRingPylonScene(pylonList.filter((s) => !railPylons.has(Math.round(s)))), 'Pylony ringu');
  // pylony stoją w habitacie, który z ringiem z gry jest wolny (kolizje: płyta ringu, nie pas zastępczy) — własne bryły
  const O = pylonOutline();
  const R0 = ring.merged.R0;
  for (const s of [...pylonList, ...(kolej?.extraPylons || [])]) {
    for (const poly of O.polys) addRingCollision('PYLON RINGU', poly.map(([x, v]) => yardPoint(s + (x * R0) / (R0 + v), v)));
  }
  applyLayers();
}
// Otwory w dachu ringu nad tunelami wszystkich tranzytów (kit/ringGryUklad.js — transitOpening): z góry widać, dokąd
// prowadzi przejście; koło nad Atlasem dokłada kit/ringGry.js (`setShip`), jak gra nad statkiem gracza.
function ringCuts() {
  if (!gameRing) return;
  gameRing.setCuts(gameRing.elements.filter((e) => e.kind === 'tranzyt').map((e) => transitOpening(e.s, TRANSIT_FIT)));
}
function setMarks(v) { state.marks = !!v; }

// Znaczniki 2D (kamera z góry): zakres elementu ringu wzdłuż łuku po stronie Ziemi i podpis.
const MARK_COLOR = { tranzyt: '#5fe3ff', 'hala K-7': '#ff6a5a', zatoka: '#ffb347' };
function drawRingMarks(cam) {
  if (!state.marks || !gameRing || state.mode !== 'game') return;
  const z = cam.zoom;
  const toS = (s, v) => { const [x, zz] = yardPoint(s, v); return [(P0.x + x - cam.x) * z + W / 2, (P0.y + zz - cam.y) * z + Hh / 2]; };
  ctx2d.save();
  ctx2d.lineWidth = 3;
  ctx2d.font = '600 13px Segoe UI, system-ui, sans-serif';
  ctx2d.textAlign = 'center';
  for (const e of gameRing.elements) {
    const hidden = e.complex >= 0 && gameRing.hiddenComplexes.has(e.complex);
    const col = MARK_COLOR[e.kind] || '#fff';
    const vLine = -2350;
    ctx2d.strokeStyle = col;
    ctx2d.setLineDash(hidden ? [8, 6] : []);
    ctx2d.beginPath();
    const n = 24;
    for (let i = 0; i <= n; i++) {
      const [x, y] = toS(e.s0 + ((e.s1 - e.s0) * i) / n, vLine);
      if (i) ctx2d.lineTo(x, y); else ctx2d.moveTo(x, y);
    }
    for (const sEdge of [e.s0, e.s1]) { const [x0, y0] = toS(sEdge, vLine); const [x1, y1] = toS(sEdge, vLine + 500); ctx2d.moveTo(x0, y0); ctx2d.lineTo(x1, y1); }
    ctx2d.stroke();
    const [lx, ly] = toS(e.s, vLine - 260 - 14 / z);
    if (lx < -200 || lx > W + 200 || ly < -40 || ly > Hh + 40) continue;
    const text = `${e.id}${hidden ? ' (schowana w demie)' : e.kind === 'tranzyt' ? ' — przelot przez ring' : ''}`;
    ctx2d.setLineDash([]);
    ctx2d.lineWidth = 4;
    ctx2d.strokeStyle = 'rgba(0,0,0,0.75)';
    ctx2d.strokeText(text, lx, ly);
    ctx2d.fillStyle = col;
    ctx2d.fillText(text, lx, ly);
    ctx2d.lineWidth = 3;
  }
  ctx2d.restore();
}

// ---------------------------------------------------------------------------
// Wtyczki dzielnic i złożenie na łuku ringu
const style = resolvePortBuildingStyle('earth');
const order = WHOLE ? [...RING_ORDER.left.slice().reverse(), RING_ORDER.center, ...RING_ORDER.right] : wanted.split(',').filter(Boolean);
const loaded = {};
for (const id of order) {
  try {
    const plugin = (await import(/* @vite-ignore */ `./ring-dzielnice/${id}/index.js`)).default;
    // (runda 3 huty) `whole` — złożenie całego ringu (wtyczka może wtedy pokazać bryły bez symulacji), `params` — adres strony
    loaded[id] = { plugin, built: await plugin.build({ style, whole: WHOLE, params }) };
  } catch (err) {
    reportError(`Dzielnica „${id}”: ${err.stack || err}`);
  }
}
const ids = order.filter((id) => loaded[id]);
if (!ids.length) throw new Error('brak dzielnic do pokazania');
const layouts = Object.fromEntries(ids.map((id) => [id, loaded[id].built.layout]));
const chain = WHOLE && loaded[RING_ORDER.center]
  ? { center: RING_ORDER.center, left: RING_ORDER.left.filter((id) => loaded[id]), right: RING_ORDER.right.filter((id) => loaded[id]) }
  : { center: ids[0], left: [], right: ids.slice(1) };
const offsets = chainOffsets(layouts, chain);
const ring = composeRing(ids.map((id) => ({ id, name: loaded[id].plugin.name, layout: layouts[id], S: offsets[id] })));
const parts = ring.parts;
for (const p of parts) { p.plugin = loaded[p.id].plugin; p.built = loaded[p.id].built; p.buildings = []; }
const partById = Object.fromEntries(parts.map((p) => [p.id, p]));
const MULTI = parts.length > 1;
const title = MULTI ? 'Ring Ziemi — dzielnice' : parts[0].plugin.name;
document.title = `${title} — prototyp`;
$('title').textContent = MULTI ? 'RING ZIEMI — WSZYSTKIE DZIELNICE' : `DZIELNICA RINGU — ${String(title).toUpperCase()}`;
$('sub').textContent = MULTI
  ? 'Port ze stocznią i dzielnice ringu obok siebie na jednym łuku: fabryki przy stoczni, zbrojownia przy suchym doku floty. Jedna droga z kratownicą przez całość. Klawisze 2–8 — kolejne dzielnice (ponowne naciśnięcie: następne miejsce w tej dzielnicy).'
  : (parts[0].plugin.sub || '');

// Przejścia do tranzytów ringu z gry pod dzielnicami (kit/przejscieTranzytu.js, decyzja użytkownika 2026-11-13: „przejście —
// dodaj drogę, zabudowany skręt do tranzytu”): wycięcie rzędu przy ringu i korytarza w habitacie, ściany, skosy i bloki
// przejścia w kolizjach, bez bramownic nad drogą i bez zatok / przystanków w wycięciu. Tylko z ringiem z gry (?ring=0 — jak dawniej).
const PASSAGES = RING_FROM_URL
  ? ringPortElements().filter((e) => e.kind === 'tranzyt' && e.s > ring.merged.sMin && e.s < ring.merged.sMax)
    .map((e) => ({ ...passagePlan(e.s), name: e.id.split(' ').pop() }))
  : [];
const passageDropped = [];
if (PASSAGES.length) {
  const carved = carveSolids(ring.solids, PASSAGES, ring.merged.v);
  ring.solids.splice(0, ring.solids.length, ...carved);
  // tylko punkty przy licu rzędu przy ringu (side −1); zasięg wzdłuż łuku z długości
  const inCut = (q) => q.side < 0 && PASSAGES.some((pl) => q.s + (q.len || 0) / 2 > pl.rowCut[0] && q.s - (q.len || 0) / 2 < pl.rowCut[1]);
  for (const pl of PASSAGES) ring.merged.openings.push({ s0: pl.rowCut[0], s1: pl.rowCut[1], label: `przejście ${pl.name}`, part: null });
  for (const key of ['truckBays', 'railStops']) {
    const list = ring.merged[key];
    const keep = list.filter((q) => !inCut(q));
    for (const q of list) if (!keep.includes(q)) passageDropped.push(`${key === 'truckBays' ? 'zatoka ciężarówek' : 'przystanek kolei'} ${q.id || q.label || ''} (${q.part}, s ${Math.round(q.s)})`.replace('  ', ' '));
    list.splice(0, list.length, ...keep);
  }
}
// KOLIZJE: bryły złożenia; zastępczy pas ściany ringu (zone 'RING', v −1 500…0 — wąwóz habitatu ringu z gry) działa
// tylko bez ringu z gry. Z ringiem z gry przeszkodą jest jak w grze PŁYTA ringu (kadłub i podłoga z terenem, v ≈ −1 966
// … −1 467) z przelotami tranzytów, słupy portali tranzytów i pylony rzędu, a habitat nad podłogą jest wolny
// (2026-11-22, zgłoszenie użytkownika: „statek wlatuje w podłogę ringu, a nie w dziurę — dziury mają złą lokalizację”).
const collision = new K7CollisionWorld();
const bandItems = [];
// bryły dzielnic po id złożenia („dzielnica: id bryły”) — hak `api.moveSolid` (bryła zmieniająca kształt, np. skrzydło wrót)
const solidItems = new Map();
for (const s of ring.solids) {
  const item = collision.addPolygon(s.id, s.points.map(([x, z]) => ({ x, z })), 0, 150);
  if (s.zone === 'RING') bandItems.push(item);
  if (s.part) { const list = solidItems.get(s.id); if (list) list.push(item); else solidItems.set(s.id, [item]); }
}
const _moveSolidPt = [0, 0];
const _moveSolidWarned = new Set();
/**
 * Nowy kształt bryły kolizji dzielnicy `p` (api.moveSolid): `points` — wielokąt wypukły w układzie dzielnicy
 * ([[x, z], …], jak `layout.solids`) albo null (bryła wyłączona). Punkty pozycji kolizji przepisane w miejscu (te same
 * obiekty { x, z }), obwiednia przeliczona. Tylko kolizje Atlasa — obraz i `ring.solids` (raster przeszkód dymu, testy)
 * zostają przy układzie z `build()`. Bryła rozcięta przy przejściu do tranzytu nie ma już tego id — ostrzeżenie raz.
 */
function moveSolid(p, id, points) {
  const key = `${p.id}: ${id}`;
  const list = solidItems.get(key);
  if (!list || list.length !== 1) {
    if (!_moveSolidWarned.has(key)) { _moveSolidWarned.add(key); console.warn(`[dzielnica] moveSolid: ${list ? 'kilka brył' : 'brak bryły'} „${key}”`); }
    return false;
  }
  const item = list[0];
  if (points) {
    const poly = item.polygon;
    while (poly.length < points.length) poly.push({ x: 0, z: 0 });
    poly.length = points.length;
    for (let i = 0; i < points.length; i++) {
      p.toWorld(points[i][0], points[i][1], _moveSolidPt);
      poly[i].x = _moveSolidPt[0];
      poly[i].z = _moveSolidPt[1];
    }
  }
  collision.refresh(item, !points);
  return true;
}
const _movingPt = [0, 0];
/**
 * (etap 4b-b huty) RUCHOMA bryła kolizji dzielnicy `p` (api.movingSolid — np. statek rudy w manewrze): wielokąt wypukły
 * o `n` wierzchołkach POZA `layout.solids` (tylko kolizje Atlasa — bez rastra przeszkód dymu, pokrywy głębi i testów
 * układu); na starcie wyłączona. `set(points)` — wierzchołki w układzie dzielnicy ([[x, z], …], bez alokacji),
 * `off()` — wyłączona. Dzielnice, które jej nie wołają, liczą kolizje jak dotąd.
 */
function movingSolid(p, id, n) {
  const poly = [];
  for (let i = 0; i < n; i++) poly.push({ x: 0, z: 0 });
  const item = collision.addPolygon(`${p.id}: ${id}`, poly, 0, 150);
  collision.refresh(item, true);
  return {
    item,
    set(points) {
      for (let i = 0; i < n; i++) {
        p.toWorld(points[i][0], points[i][1], _movingPt);
        poly[i].x = _movingPt[0];
        poly[i].z = _movingPt[1];
      }
      collision.refresh(item, false);
    },
    off() { if (!item.off) collision.refresh(item, true); }
  };
}
const TRANSIT_FIT = ringTransitFit();
const ringCollision = { items: [], game: null, built: false };
function addRingCollision(id, points) {
  const item = collision.addPolygon(id, points.map(([x, z]) => ({ x, z })), 0, 150);
  collision.refresh(item, ringCollision.game === false);
  ringCollision.items.push(item);
  return item;
}
// Płyta na całym obwodzie z przelotami wszystkich tranzytów (kit/ringGryUklad.js — ringSlabSolids); wierzch płyty na
// terenie podłogi z mapy ringu (kolider świata ringu), więc dopiero po zbudowaniu ringu.
function buildRingCollision() {
  const g = gameRing;
  const C = g.world.entries[0].collider;
  const fm = g.layout.radii.floorMid;
  const heightAt = C.terrainHeightAt ? (s) => { const th = sToTheta(s); return C.terrainHeightAt(fm * Math.cos(th), fm * Math.sin(th)); } : null;
  const transits = g.elements.filter((e) => e.kind === 'tranzyt').map((e) => e.s);
  for (const q of ringSlabSolids({ fit: TRANSIT_FIT, transits, heightAt })) addRingCollision(q.id, q.points);
  ringCollision.built = true;
}
/** Raz na klatkę: pas zastępczy bez ringu z gry, płyta, portale i pylony z ringiem. */
function syncRingCollision() {
  const game = gameRingShown();
  if (game && !ringCollision.built) buildRingCollision();
  if (ringCollision.game === game) return;
  ringCollision.game = game;
  for (const it of bandItems) collision.refresh(it, game);
  for (const it of ringCollision.items) collision.refresh(it, !game);
}

// Statki w dokach stoją; ziarno z położenia. Wtyczka może podać `hulls(berth)`: id kadłuba, null (puste) albo undefined.
const DEFAULT_HULLS = {
  s: ['inter_station_shuttle', 'belter', 'police_cutter'],
  m: ['container_ship', 'heavy_harvester', 'rescue_ship'],
  l: ['long_haul_freighter', 'tanker', 'refinery_tender'],
  carrier: [],
  capital: ['heavy_freighter'],
  mega: ['megafreighter']
};
const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const parked = [];
for (const p of parts) p.occupied = new Set();
const _arcB = {};
for (const b of ring.berths) {
  if (PASSAGES.length) {
    yardToArc(b.x, b.z, _arcB);
    if (_arcB.v < ring.merged.v.inner1 + 100 && PASSAGES.some((pl) => _arcB.s > pl.rowCut[0] && _arcB.s < pl.rowCut[1])) { passageDropped.push(`stanowisko ${b.id} (${b.part})`); continue; }
  }
  const p = partById[b.part];
  let hullId = typeof p.built.hulls === 'function' ? p.built.hulls(b.local) : undefined;
  if (hullId === undefined) {
    const pool = DEFAULT_HULLS[b.cls] || [];
    hullId = pool.length && hash(b.local.s * 0.013 + b.local.v * 0.07) < 0.62 ? pool[Math.floor(hash(b.local.s * 0.031 + 2.5) * pool.length)] : null;
  }
  if (!hullId) continue;
  parked.push({ id: `p-${p.id}-${b.id}`, hullId, x: P0.x + b.x, y: P0.y + b.z, angle: b.heading });
  p.occupied.add(b.id);
}

// ---------------------------------------------------------------------------
// Budowle
const B = { list: [], byName: new Map(), status: [], roofs: [] };
// Tworzywo dzielnic (kit/tworzywo.js): bryły ruchome procesu — powstaje przy pierwszym użyciu `api.tworzywo`.
const tworzywa = [];
function mk(scene, name, frame = FRAME, part = null) {
  const b = new PortBuilding3D({ layout: { id: name }, scene, style, frame, name });
  host.add(b.root);
  B.list.push(b);
  B.byName.set(name, b);
  b.part = part;
  if (scene.rig?.status?.length) B.status.push(b);
  return b;
}
function applyLayers() {
  const fg = state.mode === 'cine' ? LAYER_BG : LAYER_FG;
  for (const b of B.list) b.setLayers(LAYER_BG, fg);
  for (const t of tworzywa) t.view.setLayers(LAYER_BG, fg);
  smoke.setLayers(LAYER_BG, fg);
  if (kolej) kolej.setLayers(LAYER_BG, fg);
  // (runda 3 huty) wtyczka z własnymi obiektami sceny (kompleks huty) dostaje te same warstwy
  for (const p of parts) if (p.built && p.built.layers) p.built.layers(LAYER_BG, fg);
  const cineOn = state.mode === 'cine';
  CargoContainers3D.setLayer(cineOn ? LAYER_BG : 0);
  CargoDrones3D.setLayers(cineOn ? LAYER_BG : 0, cineOn ? LAYER_BG : LAYER_FG);
}

/** Kadłub w budowie (PortHullBuild3D) w ramce `{ at(wzdłuż, w poprzek) → [x, z] }` — dla dzielnic, które coś składają. */
class YardHull extends PortHullBuild3D {
  constructor(building, frame, key, along = 0) {
    super({ slip: { x: 0, z: 0, index: key, id: `kadlub-${key}`, padLength: 100, padBeam: 100 }, building });
    this.line = frame;
    this.along = along;
    this.mesh.frustumCulled = false;
    building.root.add(this.mesh);
    building.meshes.bg.push(this.mesh);
    this._write();
  }
  _placeQuad(len, beam) {
    this.hullLength = len;
    this.hullBeam = beam;
    if (this.line) this._write();
  }
  moveTo(along) {
    if (along === this.along) return;
    this.along = along;
    this._write();
  }
  _write() {
    const L = this.line;
    const y = k7HeightToZ(HULL_BUILD_Y);
    const hl = this.hullLength / 2;
    const hb = this.hullBeam / 2;
    const p = this.pos;
    const put = (i, along, across) => { const q = L.at(along, across); p[i] = q[0]; p[i + 1] = y; p[i + 2] = q[1]; };
    put(0, this.along - hl, -hb);
    put(3, this.along + hl, -hb);
    put(6, this.along + hl, hb);
    put(9, this.along - hl, hb);
    this.mesh.geometry.attributes.position.needsUpdate = true;
  }
}

// ---------------------------------------------------------------------------
// Ruch dzielnic (wtyczki): statki jako proxy, drony z renderera gry. Wtyczka podaje współrzędne SWOJEJ dzielnicy.
const proxies = [];
// (runda 3 huty) rozgrzewka strug dysz (klatki przed `ready`)
let warmJets = false;
const warmJetOpts = { opacity: 1, vx: 300, vy: 0, throttle: 0.6 };
const droneRec = new Float32Array(CARGO_DRONE_STRIDE);
const dronePose = { x: 0, y: 0, angle: 0 };
const _w = [0, 0];
let droneCount = 0;
/** (runda 3 huty) Kamera tej klatki dla wtyczek z własnymi obiektami sceny (świat gry; kino — kamera perspektywiczna). */
const viewInfo = { mode: 'game', cam: null, persp: null, cineDist: 0, W: 0, H: 0, fov: 35, pxScale: 1, realDt: 0, simDt: 0, heatOn: true };
function currentView(realDt = 0, simDt = 0) {
  viewInfo.mode = state.mode === 'cine' ? 'cine' : 'top';
  viewInfo.cam = state.cam;
  viewInfo.persp = cine.persp;
  viewInfo.cineDist = cine.dist;
  viewInfo.W = W;
  viewInfo.H = Hh;
  viewInfo.fov = state.mode === 'cine' ? 42 : (Core3D.cameraPersp?.fov || 35);
  viewInfo.pxScale = Core3D.pxScale || 1;
  viewInfo.realDt = realDt;
  viewInfo.simDt = simDt;
  return viewInfo;
}
function makeApi(p) {
  return {
    THREE, layout: p.layout, style, P0, hash, state, CARGO_DRONE, YardHull, hullBuildFront, trafficHullRenderSize, yardPoint,
    // (runda 3 huty) wtyczka z własnymi obiektami sceny: Core3D, grupa gospodarza (scena: x = P0.x + x świata, y = −(P0.y + z)),
    // przekształcenie dzielnicy w złożeniu (`part.toWorld` / `toLocal` / `heading`, `theta`), kamera tej klatki, tryb zrzutów
    Core3D, host, part: p, shot: shotMode, params, reportError,
    get view() { return viewInfo; },
    progress: (text) => { const el = $('hud'); if (el && !window.__dzielnica?.ready) el.textContent = text; },
    buildings: p.buildings,
    building: (name) => B.byName.get(name) || null,
    occupied: p.occupied,
    /**
     * Bryła kolizji dzielnicy zmieniająca kształt (np. skrzydło wrót): `id` jak w `layout.solids`, `points` — wielokąt
     * wypukły w układzie dzielnicy ([[x, z], …]) albo null (bryła wyłączona); true, gdy bryła jest. Tylko kolizje Atlasa.
     */
    moveSolid: (id, points) => moveSolid(p, id, points),
    /** (etap 4b-b huty) Ruchoma bryła kolizji poza układem (statek w manewrze): `{ set(points), off() }`, opis przy `movingSolid`. */
    movingSolid: (id, n = 4) => movingSolid(p, id, n),
    /** Kolej ringu gospodarza działa (kit/kolej3d.js) — wtyczka chowa wtedy własne składy (dworzec). */
    get kolej() { return !!(kolej && kolej.active); },
    get time() { return state.T; },
    /**
     * Rejestrator brył ruchomych procesu (bryłki rudy, kopce, żar, kręgi, pojazdy) w układzie dzielnicy — zapisuj co
     * klatkę we `frame(api)`: `api.tworzywo.box / cyl / roll / cone(zestaw 'bg' | 'fg', …)`; opis: kit/tworzywo.js.
     */
    get tworzywo() {
      if (!p.tworzywo) {
        const recorder = new TworzywoRecorder();
        p.tworzywo = { recorder, view: new Tworzywo3D({ recorder, frame: p.pbFrame, host, sunDir: B.list[0].uniforms.uSunDirW.value }) };
        tworzywa.push(p.tworzywo);
        applyLayers();
      }
      return p.tworzywo.recorder;
    },
    /** Statek w ruchu (proxy ruchu v2): poza w układzie dzielnicy; opts: { opacity, vx, vz, throttle }. */
    proxy(id, hullId, x, z, angle, opts = null) {
      p.toWorld(x, z, _w);
      const a = p.heading(angle);
      const v = opts ? Math.hypot(opts.vx || 0, opts.vz || 0) : 0;
      proxies.push({ id: `${p.id}:${id}`, hullId, x: P0.x + _w[0], y: P0.y + _w[1], angle: a, opacity: opts?.opacity ?? 1, vx: Math.cos(a) * v, vy: Math.sin(a) * v, throttle: opts?.throttle || 0 });
    },
    droneRec,
    /** Dron z renderera gry: `pose` { x, z, angle } w układzie dzielnicy (rama U / V rekordu), rekord z `droneRec`. Tylko w `drones(api)`. */
    drone(pose, size = { L: 46, W: 40, H: 13 }) {
      p.toWorld(pose.x, pose.z, _w);
      dronePose.x = P0.x + _w[0];
      dronePose.y = P0.y + _w[1];
      dronePose.angle = p.heading(pose.angle);
      if (CargoDrones3D.pushDrone(dronePose, droneRec, 0, size, state.T)) droneCount++;
    }
  };
}

let bandBuilding = null;
let passageRemoved = 0;
function buildWorld() {
  for (const pl of PASSAGES) {
    mk(buildPassageScene(pl, pl.name, style), `Przejście do tranzytu ${pl.name}`);
    const roof = mk(buildPassageRoofScene(pl), `Dach przejścia ${pl.name}`);
    roof.roofFadeModel = new K7RoofFade(pl.footprint);
    B.roofs.push(roof);
  }
  bandBuilding = mk(buildBandScene(ring.merged, style), 'Ściana ringu');
  mk(buildDistrictRoadScene(ring.merged, style), 'Droga i kratownica');
  for (const p of parts) {
    const frame = portModuleFrame(p.frame.x, p.frame.y, p.frame.angle);
    p.pbFrame = frame;
    for (const def of p.built.buildings) {
      if (PASSAGES.length) passageRemoved += carveScene(def.scene, p.toWorld, PASSAGES.map((pl) => pl.rowCut), ring.merged.v);
      p.buildings.push(mk(def.scene, def.name, frame, p));
    }
    for (const pit of p.layout.pits) {
      if (pit.kind !== 'hangar' || pit.orient !== 'arc') continue;
      const b = mk(buildHangarRoofScene(p.layout, pit, style), `Dach hangaru ${p.id} ${pit.id}`, frame, p);
      b.roofFadeModel = new K7RoofFade([[pit.s0, pit.v0], [pit.s1, pit.v0], [pit.s1, pit.v1], [pit.s0, pit.v1]].map(([s, v]) => { const q = yardPoint(s + p.S, v); return { x: q[0], z: q[1] }; }));
      B.roofs.push(b);
    }
    p.api = makeApi(p);
  }
  // kominy zakładów (kit/dym.js — katalog KOMINY): budowle na bryłach dzielnic
  smoke.addBuildings(mk, portModuleFrame);
  applyLayers();
  for (const p of parts) if (p.built.init) p.built.init(p.api);
}

// ---------------------------------------------------------------------------
// Atlas gracza: model lotu z dema K-7 (stały krok 120 Hz, kolizje z wielokątami układu), sprite i płomienie dysz —
// zestaw wspólny `kit/atlas.js` (runda 3 huty: ten sam statek na stronie `dema/huta.html`)
// Opis miejsca Atlasa (HUD, czynnik „w porcie” modelu lotu): złożenie dzielnic, a z ringiem z gry pod łukiem ringu —
// habitat (nad podłogą, wolny jak w grze), płyta, strona Ziemi (przestrzeń); w przejściu „PRZEJŚCIE T-0x”, w tunelu
// „TRANZYT T-0x” (kit/przejscieTranzytu.js — passageAt, czynnik jak na drodze).
const _arcPlace = {};
function locatePlace(x, z, out) {
  ring.locate(x, z, out);
  out.passage = null;
  if (out.place === 'ring' && gameRingShown()) {
    yardToArc(x, z, _arcPlace);
    out.place = _arcPlace.v < TRANSIT_FIT.vBack ? 'space' : _arcPlace.v > TRANSIT_FIT.vFloor ? 'habitat' : 'ring';
  }
  if (PASSAGES.length) passageAt(PASSAGES, x, z, out);
  return out;
}
const atlas = createDemoAtlas({ scene: Core3D.scene, collision, P0, sun: () => window.SUN, start: { x: 0, z: 14000, angle: -Math.PI / 2 }, locate: locatePlace });
const player = atlas.player;
const keys = atlas.keys;
const where = atlas.where;
const teleport = atlas.teleport;
const stepPlayer = (dt) => atlas.step(dt);
const placePlayer = () => atlas.place(state.T);

// ---------------------------------------------------------------------------
// DYM ZAKŁADÓW (2026-11-20, kit/dym.js + kit/dym3d.js): kominy fabryk, kuźni, stoczni i huty, warstwa dymu w płaszczyźnie gry
// (gaz przestrzeni z gry, scena `smoke` — jak pył i gaz ringu Jowisza), kłęby nad kominami; A/B `?dym=0`, `?dymPole=0`, `?dymKleby=0`
const smoke = createRingSmoke({
  Core3D, host, FRAME, P0, ring, parts, params, whole: WHOLE, atlas,
  sunDir: () => B.list[0]?.uniforms.uSunDirW.value || null
});
const smokeView = { mode: 'top', cam: null, W: 0, H: 0, fov: 35, cineTarget: { x: 0, z: 0 }, cineDist: 0, cinePos: null };

// ---------------------------------------------------------------------------
// KOLEJ RINGU (2026-11-22, prośba użytkownika: system transportowy pociągowy; kit/kolejSiec.js, kolejRuch.js, kolejObraz.js,
// kolej3d.js): magistrala na kratownicy pod drogą — pociągi towarowe między przystankami dzielnic, pętle nawrotne z halami
// zdawczymi, obejście wózków stoczni; kolej habitatu przez pylony — skład obraca się w pylonie i wyjeżdża bokiem stopy na
// podłogę ringu, zbiera ludzi na przystankach habitatu i wiezie na dworzec. Pociągi wtyczki dworca chowają się, gdy działa
// kolej (`api.kolej`). ?kolej=0 — bez kolei.
const RAIL_ON = params.get('kolej') !== '0';
const railFollow = { id: -1, kind: '' };
/** Siatka pylonów złożenia bez przeszkód ringu z gry (tranzyty i przejścia pominięte jak w buildPylons). */
function railLattice() {
  const skip = ringPortElements().filter((e) => e.kind === 'tranzyt').map((e) => [e.s0 - 600, e.s1 + 600]);
  for (const pl of PASSAGES) skip.push([pl.rowCut[0] - 200, pl.rowCut[1] + 200]);
  return pylonPlan({ sMin: ring.merged.sMin, sMax: ring.merged.sMax, skip });
}
/** Pas przemysłowy na podłodze habitatu: łuk dzielnic ± 2 000 i tor kolei habitatu (pylon wjazdowy bywa za ostatnią dzielnicą). */
function railIndustryRange() {
  const r = { s0: ring.merged.sMin - 2000, s1: ring.merged.sMax + 2000 };
  if (!RAIL_ON) return r;
  const hab = planHabitatLine({ merged: ring.merged, railStops: ring.merged.railStops, pylons: railLattice(), passages: PASSAGES });
  if (hab) { r.s0 = Math.min(r.s0, hab.down - 1500); r.s1 = Math.max(r.s1, hab.up + 1500); }
  return r;
}
/** s skrzyżowania ulicy stoczni z drogą ringu (węzeł toru wózków na osi drogi) — tam i dalej ku portowi obejście wózków. */
function sledJunctionS() {
  const port = partById.port;
  const tri = port?.layout?.yard?.tri;
  if (!tri?.sledNodes) return null;
  let best = Infinity;
  let s = null;
  const a = {};
  const w = [0, 0];
  for (const n of tri.sledNodes) {
    port.toWorld(n.x ?? n[0], n.z ?? n[1], w);
    yardToArc(w[0], w[1], a);
    const d = Math.abs(a.v - ring.merged.v.road);
    if (d < best) { best = d; s = a.s; }
  }
  return best < 300 ? s : null;
}
function createRail() {
  if (!RAIL_ON) return;
  try {
    kolej = createRingRail({
      ring, passages: PASSAGES, pylons: railLattice(), mk, frame: FRAME, host, style,
      sunDir: B.list[0].uniforms.uSunDirW.value, sledJunction: sledJunctionS(),
      addCollision: (id, points) => addRingCollision(id, points)
    });
  } catch (err) { kolej = null; reportError(`Kolej ringu: ${err.stack || err}`); }
}
/** Liczniki promów dworca (wtyczka dworca): odloty zabierają ludzi z poczekalni, przyloty przywożą wracających. */
function dworzecFerries() {
  const p = partById.dworzec;
  if (!p || !p.built.stats || !p.api) return null;
  const st = p.built.stats(p.api);
  return st && Number.isFinite(st.departures) ? st : null;
}
/** Kamera za pociągiem (kolejne wywołanie z tym samym rodzajem — następny skład). */
function followRail(kind) {
  const ids = kolej ? kolej.trainsOf(kind) : [];
  if (!ids.length) return;
  const i = railFollow.kind === kind ? (ids.indexOf(railFollow.id) + 1) % ids.length : 0;
  railFollow.id = ids[i];
  railFollow.kind = kind;
  state.mode = 'game';
  state.follow = false;
  state.cam.zoom = Math.max(state.cam.zoom, 0.24);
  applyLayers();
}
/** Panel „Kolej ringu”: miejsca kolei i kamera za składem. */
function buildRailPanel() {
  if (!kolej) return;
  const h2 = document.createElement('h2');
  h2.textContent = 'Kolej ringu';
  const box = document.createElement('div');
  box.className = 'views';
  const hab = kolej.net.habitat;
  const add = (name, sub, fn) => {
    const b = document.createElement('button');
    b.innerHTML = `${name}<small>${sub}</small>`;
    b.addEventListener('click', () => { railFollow.id = -1; fn(); $('caption').textContent = `Kolej ringu — ${name}: ${sub}`; canvas2d.focus(); });
    box.appendChild(b);
  };
  if (hab) {
    add('Pylon zjazdowy — na ring', 'skład obraca się w pylonie i wyjeżdża bokiem stopy na podłogę ringu', () => { const [x, z] = yardPoint(hab.down + 250, -650); centerXZ(x, z, 0.3); });
    add('Kolej habitatu', 'przystanki na podłodze ringu — ludzie wsiadają do składu', () => { const [x, z] = yardPoint(hab.stations[Math.min(1, hab.stations.length - 1)], -1150); centerXZ(x, z, 0.36); });
    add('Pylon wjazdowy — z ringu', 'z podłogi przez pylon na magistralę, przed peronami dworca', () => { const [x, z] = yardPoint(hab.up - 300, 0); centerXZ(x, z, 0.2); });
    add('Kino: obrót w pylonie', 'kamera z ukosa przy pylonie zjazdowym', () => { setCine(yardPoint(hab.down, -800)); cine.az = -Math.PI / 2 + hab.down / ring.merged.R0 + 0.9; cine.el = 0.55; cine.dist = 4200; });
  }
  const crew = ring.merged.railStops.filter((q) => q.goods === 'workforce');
  if (crew.length) add('Dworzec — perony', 'ludzie z habitatu wysiadają, wracający z kontraktów wsiadają', () => { const s = crew.reduce((a, q) => a + q.s, 0) / crew.length; const [x, z] = yardPoint(s, 1600); centerXZ(x, z, 0.1); });
  add('Za pociągiem osobowym', 'kamera za składem (kolejne kliknięcie — następny)', () => followRail('passenger'));
  add('Za pociągiem towarowym', 'kamera za składem (kolejne kliknięcie — następny)', () => followRail('freight'));
  if (kolej.net.bypassCore) add('Obejście stoczni', 'tory pod płozami wózków z kadłubami', () => { const [x, z] = yardPoint(kolej.net.bypassCore[0] - 600, ring.merged.v.road); centerXZ(x, z, 0.2); });
  add('Hala zdawcza', 'pętla nawrotna — styk z resztą ringu (import, eksport)', () => { const [x, z] = yardPoint(kolej.net.sEast + 1900, ring.merged.v.road); centerXZ(x, z, 0.14); });
  $('toggles').after(h2, box);
}

// ---------------------------------------------------------------------------
// Miejsca (widoki): kadr albo teleport Atlasa (współrzędne wspólne)
const V = ring.merged.v;
function gotoXZ(x, z, heading, zoom) {
  teleport(x, z, heading);
  state.mode = 'game';
  state.follow = true;
  state.cam.zoom = zoom;
  state.cam.x = P0.x + x;
  state.cam.y = P0.y + z;
  applyLayers();
}
function goto(s, v, heading, zoom) {
  const [x, z] = yardPoint(s, v);
  gotoXZ(x, z, heading, zoom);
}
function centerXZ(x, z, zoom) {
  state.mode = 'game';
  state.follow = false;
  state.cam.x = P0.x + x;
  state.cam.y = P0.y + z;
  state.cam.zoom = zoom;
  applyLayers();
}
/** Kadr swobodny obejmujący punkty (układ wspólny), obok panelu. */
function frameBox(pts, k = 1.08) {
  let x0 = Infinity;
  let x1 = -Infinity;
  let z0 = Infinity;
  let z1 = -Infinity;
  for (const [x, z] of pts) {
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (z < z0) z0 = z;
    if (z > z1) z1 = z;
  }
  const panel = shotMode ? 0 : 350;
  const zoom = Math.max(0.004, Math.min((Math.max(W, 640) - panel) / ((x1 - x0) * k), Math.max(Hh, 360) / ((z1 - z0) * k)));
  state.mode = 'game';
  state.follow = false;
  state.cam.zoom = zoom;
  state.cam.x = P0.x + (x0 + x1) / 2 + panel / 2 / zoom;
  state.cam.y = P0.y + (z0 + z1) / 2;
  applyLayers();
}
const partPoints = (p) => {
  const pts = [];
  for (const q of ring.solids) if (q.part === p.id) for (const pt of q.points) pts.push(pt);
  pts.push(yardPoint(p.sMin, -200), yardPoint(p.sMax, -200));
  return pts;
};
/** Widok wtyczki przeniesiony do układu wspólnego. */
function applyPluginView(p, v) {
  if (v.frame) { frameBox(v.frame.map(([x, z]) => p.toWorld(x, z)), v.margin || 1.08); return; }
  const [s, vv] = v.at;
  if (Number.isFinite(v.heading)) { goto(s + p.S, vv, p.heading(v.heading), v.zoom || 0.2); return; }
  const [x, z] = yardPoint(s + p.S, vv);
  centerXZ(x, z, v.zoom || 0.12);
}
function startPose() {
  const port = partById.port;
  if (port) { const lane = port.layout.gate.laneIn; return { s: lane.s + port.S, v: V.outer1 + 4200, heading: yardRadial(lane.s + port.S) + Math.PI }; }
  const s = parts[0].sMin + 900;
  return { s, v: V.road + 650, heading: yardTangent(s) };
}
const VIEWS = [];
VIEWS.push({ name: MULTI ? 'Cały ring' : 'Cała dzielnica', sub: MULTI ? 'wszystkie dzielnice obok siebie na łuku ringu' : 'ring, rząd przy ringu, droga, rząd zewnętrzny i to, co odstaje', caption: MULTI ? 'Od lewej: elektronika, huta, fabryki, port ze stocznią, zbrojownia, składy, dworzec — jedna droga z kratownicą przez całość' : (parts[0].plugin.sub || ''),
  apply: () => { const pts = []; for (const p of parts) pts.push(...partPoints(p)); frameBox(pts, 1.06); } });
if (MULTI) {
  for (const p of parts) {
    const own = p.built.views || [];
    const v = { name: p.plugin.name, sub: p.plugin.sub || '', caption: p.plugin.sub || '', step: -1 };
    v.apply = () => {
      // kolejne naciśnięcie tego samego klawisza: następne miejsce w dzielnicy
      v.step = state.view === v.key ? (v.step + 1) % (own.length + 1) : 0;
      if (v.step === 0) { frameBox(partPoints(p), 1.08); v.caption = p.plugin.sub || ''; return; }
      const pv = own[v.step - 1];
      applyPluginView(p, pv);
      v.caption = `${pv.name}${pv.caption ? ' — ' + pv.caption : ''}`;
    };
    VIEWS.push(v);
  }
} else {
  const p = parts[0];
  VIEWS.push({ name: 'Droga', sub: 'Atlas na pasie od strony przestrzeni, kurs wzdłuż ringu', caption: 'Droga 2600 j. nad kratownicą: środkiem pasy statków, poboczami ciężarówki, pod spodem kolej',
    apply: () => { const s = p.sMin + 900; goto(s, V.road + 650, yardTangent(s), 0.2); } });
  for (const pv of p.built.views || []) VIEWS.push({ name: pv.name, sub: pv.sub || '', caption: pv.caption || '', apply: () => applyPluginView(p, pv) });
}
while (VIEWS.length > 8) VIEWS.pop();
VIEWS.push({ name: 'Kino: z ukosa', sub: 'wolna kamera wokół Atlasa (lot działa dalej)', caption: 'Kamera z ukosa wokół Atlasa: przeciąganie = orbita, kółko = odległość', cine: true, apply: () => setCine() });
VIEWS.forEach((v, i) => { v.key = v.cine ? 9 : i + 1; });
// 0 · Styk z ringiem: rząd przy ringu i krawędź ścian prawdziwego ringu z bliska (kolejne naciśnięcia — kolejne ujęcia)
{
  const portPart = partById.port || parts[Math.floor(parts.length / 2)];
  const sPort = portPart.S + 3200;
  const transit = () => {
    const el = gameRing?.elements?.find((e) => e.kind === 'tranzyt' && e.s > ring.merged.sMin && e.s < ring.merged.sMax);
    return el ? el.s : parts[0].sMin + 2000;
  };
  const cineAt = (s, v, turn) => {
    const [x, z] = yardPoint(s, v);
    setCine([x, z]);
    cine.az = -Math.PI / 2 + s / ring.merged.R0 + turn;
    cine.el = 0.3;
    cine.dist = 9000;
  };
  const shots = [
    { caption: 'z góry: rząd przy ringu przy krawędzi ścian, za nią habitat ringu (płaszczyzna gry w połowie wysokości wstęgi)', apply: () => { const [x, z] = yardPoint(sPort, -700); centerXZ(x, z, 0.14); } },
    { caption: 'z ukosa od strony przestrzeni: rząd przy ringu w wylocie habitatu, nad nim i pod nim ściany ringu', apply: () => cineAt(sPort, 300, 0.75) },
    { caption: 'z ukosa wzdłuż ringu: ściany ringu (±2 700…2 950) nad i pod rzędami dzielnic', apply: () => cineAt(sPort - 6000, 500, 1.25) },
    { caption: 'od strony Ziemi: tranzyt ringu (przelot przez płytę) pod dzielnicą — przez tunel i przejście statek wychodzi na drogę', apply: () => cineAt(transit(), -1900, Math.PI + 0.35) }
  ];
  const v = { key: 0, name: 'Styk z ringiem', sub: 'rząd przy ringu i ściany prawdziwego ringu z bliska', caption: '', step: -1 };
  v.apply = () => {
    v.step = state.view === 0 ? (v.step + 1) % shots.length : 0;
    shots[v.step].apply();
    v.caption = `ujęcie ${v.step + 1}/${shots.length} — ${shots[v.step].caption}`;
  };
  VIEWS.push(v);
}

// anchor: punkt (układ wspólny x, z), wokół którego krąży kino zamiast Atlasa (widok „Styk z ringiem”); null — Atlas
const cine = { cam: null, persp: new THREE.PerspectiveCamera(42, 1, 20, 600000), target: new THREE.Vector3(), dist: 7600, az: -1.05, el: 0.52, anchor: null };
cine.persp.up.set(0, 0, 1);
function setCine(anchor = null) {
  cine.anchor = anchor;
  state.mode = 'cine';
  applyLayers();
}
function cineCamera() {
  const p = cine.persp;
  const ce = Math.cos(cine.el);
  const ax = cine.anchor ? cine.anchor[0] : player.x;
  const az = cine.anchor ? cine.anchor[1] : player.z;
  cine.target.set(P0.x + ax, -(P0.y + az), 0);
  p.aspect = W / Math.max(1, Hh);
  p.updateProjectionMatrix();
  p.position.set(cine.target.x + Math.cos(cine.az) * ce * cine.dist, cine.target.y + Math.sin(cine.az) * ce * cine.dist, cine.target.z + Math.sin(cine.el) * cine.dist);
  p.lookAt(cine.target);
  p.updateMatrixWorld();
  if (!cine.cam) cine.cam = { mode: 'free3d', position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), fov: 42, near: 20, far: 600000, zoom: 1 };
  // kino: bliska płaszczyzna rośnie z odległością kamery (rozdzielczość głębi z daleka)
  cine.cam.near = Math.max(20, cine.dist * 0.08);
  cine.cam.position.copy(p.position);
  cine.cam.quaternion.copy(p.quaternion);
  cine.cam.x = p.position.x;
  cine.cam.y = -p.position.y;
  return cine.cam;
}
function applyView(key) {
  railFollow.id = -1;
  const v = VIEWS.find((q) => q.key === key) || VIEWS[0];
  if (!v.cine) cine.anchor = null;
  v.apply();
  state.view = v.key;
  for (const b of viewButtons) b.classList.toggle('on', Number(b.dataset.view) === v.key);
  $('caption').textContent = `${v.key} · ${v.name}${v.caption ? ' — ' + v.caption : ''}`;
}

// ---------------------------------------------------------------------------
// UI
const viewButtons = VIEWS.map((v) => {
  const b = document.createElement('button');
  b.dataset.view = String(v.key);
  b.innerHTML = `${v.key} · ${v.name}<small>${v.sub}</small>`;
  b.addEventListener('click', () => { applyView(v.key); canvas2d.focus(); });
  $('views').appendChild(b);
  return b;
});
const TOGGLES = [
  ['ring z gry (Ziemia) — R', () => state.ringOn, (v) => setRingOn(v)],
  ['znaczniki ringu: tranzyty, port gry — M', () => state.marks, (v) => setMarks(v)],
  ['statki w dokach', () => state.showShips, (v) => { state.showShips = v; }],
  ['dachy hangarów zdjęte', () => state.roofsOff, (v) => { state.roofsOff = v; }],
  ['dym zakładów (kominy, uliczki)', () => smoke.visible, (v) => smoke.setVisible(v)],
  ['pociągi — kolej ringu', () => !!kolej?.visible, (v) => { if (kolej) kolej.setVisible(v); }]
];
const toggleInputs = [];
function syncToggles() { for (const [c, get] of toggleInputs) c.checked = get(); }
for (const [label, get, set] of TOGGLES) {
  const l = document.createElement('label');
  const c = document.createElement('input');
  toggleInputs.push([c, get]);
  c.type = 'checkbox';
  c.checked = get();
  c.addEventListener('change', () => { set(c.checked); canvas2d.focus(); });
  l.append(c, label);
  $('toggles').appendChild(l);
}
const SPEEDS = [1, 4, 12];
const speedButtons = SPEEDS.map((k) => {
  const b = document.createElement('button');
  b.textContent = `×${k}`;
  b.addEventListener('click', () => { setSpeed(k); canvas2d.focus(); });
  $('speed').appendChild(b);
  return b;
});
function setSpeed(k) {
  state.speed = k;
  speedButtons.forEach((b, i) => b.classList.toggle('on', SPEEDS[i] === k));
}
(function infoTable() {
  const c = { s: 0, m: 0, l: 0, carrier: 0, capital: 0, mega: 0 };
  for (const b of ring.berths) c[b.cls]++;
  const arc = ring.merged.sMax - ring.merged.sMin;
  const rows = [['dzielnice', parts.length], ['długość łuku [tys. j.]', (arc / 1000).toFixed(1)], ['doki S', c.s], ['doki M', c.m], ['doki L', c.l], ['nosiciel', c.carrier], ['capital', c.capital],
    ['pasy MEGA (z zewnątrz)', c.mega], ['zatoki ciężarówek', ring.merged.truckBays.length], ['przystanki kolei', ring.merged.railStops.length]];
  $('info').innerHTML = rows.filter(([, n]) => n > 0).map(([k, n]) => `<tr><td>${k}</td><td>${n}</td></tr>`).join('');
  $('note').textContent = MULTI ? `Łuk ${(arc / 1000).toFixed(0)} tys. j. to ${Math.round((arc / (2 * Math.PI * ring.merged.R0)) * 360)}° ringu. Jedna dzielnica osobno: ?d=nazwa (${ids.join(', ')}).` : (parts[0].built.note || parts[0].plugin.note || '');
})();

let dragging = 0;
let lastX = 0;
let lastY = 0;
canvas2d.addEventListener('contextmenu', (e) => e.preventDefault());
canvas2d.addEventListener('pointerdown', (e) => { dragging = 1; lastX = e.clientX; lastY = e.clientY; canvas2d.setPointerCapture(e.pointerId); canvas2d.focus(); });
canvas2d.addEventListener('pointerup', () => { dragging = 0; });
canvas2d.addEventListener('pointermove', (e) => {
  if (!dragging) return;
  const dx = e.clientX - lastX;
  const dy = e.clientY - lastY;
  lastX = e.clientX;
  lastY = e.clientY;
  if (state.mode === 'cine') {
    cine.az -= dx * 0.005;
    cine.el = Math.max(0.12, Math.min(1.45, cine.el + dy * 0.004));
    return;
  }
  if (Math.abs(dx) + Math.abs(dy) > 0) { state.follow = false; railFollow.id = -1; }
  state.cam.x -= dx / state.cam.zoom;
  state.cam.y -= dy / state.cam.zoom;
});
canvas2d.addEventListener('wheel', (e) => {
  e.preventDefault();
  if (state.mode === 'cine') {
    cine.dist = Math.max(1200, Math.min(90000, cine.dist * Math.exp(e.deltaY * 0.001)));
    return;
  }
  const k = Math.exp(-e.deltaY * 0.0012);
  const z0 = state.cam.zoom;
  const z1 = Math.max(0.004, Math.min(1.6, z0 * k));
  if (!state.follow) {
    const mx = e.clientX - W / 2;
    const my = e.clientY - Hh / 2;
    state.cam.x += mx / z0 - mx / z1;
    state.cam.y += my / z0 - my / z1;
  }
  state.cam.zoom = z1;
}, { passive: false });
const FLIGHT_KEYS = new Set(['KeyW', 'KeyS', 'KeyA', 'KeyD', 'Space', 'ShiftLeft', 'ShiftRight']);
addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement) return;
  if (FLIGHT_KEYS.has(e.code)) {
    keys.add(e.code);
    if (state.mode === 'game' && !state.follow && e.code !== 'ShiftLeft' && e.code !== 'ShiftRight') { state.follow = true; if (state.cam.zoom < 0.1) state.cam.zoom = 0.2; }
    e.preventDefault();
    return;
  }
  if (/^Digit[0-9]$/.test(e.code)) applyView(Number(e.code.slice(5)));
  if (e.code === 'KeyF') { state.mode = 'game'; state.follow = true; applyLayers(); }
  if (e.code === 'KeyC') { if (state.mode === 'cine') { state.mode = 'game'; state.follow = true; applyLayers(); } else setCine(); }
  if (e.code === 'KeyR') { setRingOn(!state.ringOn); syncToggles(); }
  if (e.code === 'KeyM') { setMarks(!state.marks); syncToggles(); }
});
addEventListener('keyup', (e) => { keys.delete(e.code); });
addEventListener('blur', () => keys.clear());

// ---------------------------------------------------------------------------
// Klatka
const cullInfo = { x: 0, y: 0, drawHalfW: 0, drawHalfH: 0, halfW: 0, halfH: 0 };
const TICK = { daylight: 0.35, lampPower: 1.15 };
const SUN_OPTS = { sun: window.SUN, at: P0 };
let lastInfo = { calls: 0, triangles: 0 };

function simulate(dt) {
  state.T += dt;
  stepPlayer(dt);
  for (const p of parts) if (p.built.step) p.built.step(dt * state.speed, p.api);
  if (kolej) kolej.step(dt * state.speed, { ferryCounts: dworzecFerries() });
  if (state.mode === 'game' && state.follow) {
    const tx = P0.x + player.x + player.vx * 0.55;
    const ty = P0.y + player.z + player.vz * 0.55;
    const k = 1 - Math.exp(-4.5 * dt);
    state.cam.x += (tx - state.cam.x) * k;
    state.cam.y += (ty - state.cam.y) * k;
  } else if (state.mode === 'game' && railFollow.id >= 0 && kolej) {
    const h = kolej.headXZ(railFollow.id);
    if (h) {
      const k = 1 - Math.exp(-5 * dt);
      state.cam.x += (P0.x + h[0] - state.cam.x) * k;
      state.cam.y += (P0.y + h[1] - state.cam.y) * k;
    }
  }
}

const portSun = { dir: null, daylight: 1 };
function pushDrones(cam) {
  portSun.dir = B.list[0].uniforms.uSunDirW.value;
  if (state.mode === 'cine') {
    const p = cine.persp.position;
    const d = p.distanceTo(cine.target);
    CargoContainers3D.begin({
      camera: { x: p.x, y: -p.y, zoom: 1 }, origin: { x: p.x, y: p.y }, perspective: true,
      pxPerUnit: (Hh * 0.5) / Math.tan(21 * DEG) / Math.max(1, d), sun: window.SUN, portSun, time: state.T
    });
  } else {
    CargoContainers3D.begin({
      camera: cam, cameraHeight: (Hh / 2) / Math.tan(Core3D.cameraPersp.fov * 0.5 * DEG) / cam.zoom, pxPerUnit: cam.zoom,
      viewHalfW: (W / 2) / cam.zoom, viewHalfH: (Hh / 2) / cam.zoom, sun: window.SUN, portSun, time: state.T
    });
  }
  CargoDrones3D.begin({ camera3: state.mode === 'cine' ? cine.persp : Core3D.cameraPersp });
  droneCount = 0;
  for (const p of parts) if (p.built.drones) p.built.drones(p.api);
  CargoContainers3D.end();
  CargoDrones3D.end();
}

function render(realDt, simDt) {
  const cam = state.mode === 'cine' ? cineCamera() : state.cam;
  for (const b of B.list) {
    b.setSun(SUN_OPTS);
    b.tick(simDt, TICK);
  }
  // lampy stanu doków: zielona = wolne (statek w doku albo Atlas na polu → czerwona)
  for (const b of B.status) {
    const occ = b.part ? b.part.occupied : null;
    for (const st of b.scene.rig.status) {
      const mine = where.part === b.part && where.pit && where.pit.berth && where.pit.berth.id === st.berthId;
      b._setChan(st.ch, (occ && occ.has(st.berthId)) || mine ? 0 : 1);
    }
  }
  const hull = player.polygon();
  for (const b of B.roofs) {
    const fade = b.roofFadeModel.update(hull, realDt, realDt <= 0);
    b._applyRoofFade(state.roofsOff ? 1 : fade);
  }

  proxies.length = 0;
  for (const t of tworzywa) t.recorder.begin();
  currentView(realDt, simDt);
  for (const p of parts) if (p.built.frame) p.built.frame(p.api);
  for (const t of tworzywa) t.view.commit();
  if (kolej) kolej.frame({ ringShown: gameRingShown() });
  ShipProxyBatch3D.begin(cam);
  if (state.showShips) for (const p of parked) ShipProxyBatch3D.push(p.id, p.hullId, p.x, p.y, p.angle);
  for (const p of proxies) ShipProxyBatch3D.push(p.id, p.hullId, p.x, p.y, p.angle, p);
  // (runda 3 huty) rozgrzewka: statek z ciągiem przy Atlasie (pipeline'y strug dysz MAIN — inaczej pierwszy statek w ruchu
  // po starcie kompiluje je w klatce)
  if (warmJets) ShipProxyBatch3D.push('rozgrzewka-dysz', 'heavy_freighter', P0.x + player.x + 3000, P0.y + player.z, 0, warmJetOpts);
  ShipProxyBatch3D.end();
  placePlayer();
  pushDrones(cam);

  const zoom = state.mode === 'cine' ? 1 : cam.zoom;
  cullInfo.x = cam.x;
  cullInfo.y = cam.y;
  cullInfo.drawHalfW = W * 0.5 / zoom + 600;
  cullInfo.drawHalfH = Hh * 0.5 / zoom + 600;
  cullInfo.halfW = cullInfo.drawHalfW * 3;
  cullInfo.halfH = cullInfo.drawHalfH * 3;
  // ring z gry (Ziemia, ring, hale) z kamerą TEJ klatki; zastępczy pas ściany tylko, gdy prawdziwego ringu nie widać.
  // Atlas — wycięcie dachu ringu nad statkiem pod górną ścianą (jak w grze; poza otworami nad tunelami tranzytów).
  ringShip.x = P0.x + player.x;
  ringShip.y = P0.y + player.z;
  if (gameRing) gameRing.frame(realDt, cam, simDt);
  if (bandBuilding) bandBuilding.root.visible = !gameRingShown();
  if (gameRingShown() && !pylonBuilding) { buildPylons(); ringCuts(); }
  if (pylonBuilding) pylonBuilding.root.visible = gameRingShown();
  syncRingCollision();
  Fx3D.update(simDt);
  updateHexShips3D(cam, ShipProxyBatch3D.engineEntities, cullInfo);
  // dym: po liście dysz tej klatki (dysze Atlasa rozpychają dym), przed rysunkiem (krok „gaz przestrzeni” Core3D)
  smokeView.mode = state.mode === 'cine' ? 'cine' : 'top';
  smokeView.cam = state.cam;
  smokeView.W = W;
  smokeView.H = Hh;
  smokeView.fov = Core3D.cameraPersp?.fov || 35;
  smokeView.cineTarget.x = cine.target.x - P0.x;
  smokeView.cineTarget.z = -cine.target.y - P0.y;
  smokeView.cineDist = cine.dist;
  smokeView.cinePos = cine.persp.position;
  smoke.frame({ view: smokeView, dt: realDt, follow: state.follow, sun: window.SUN });
  drawHexShips3D(ctx2d, W, Hh);
  drawRingMarks(cam);
  const r = Core3D.lastFrameRenderInfo?.total || Core3D.renderer?.info?.render || {};
  lastInfo = { calls: r.calls || 0, triangles: r.triangles || 0 };
}

let lastMs = performance.now();
let hudAt = 0;
function frame(now) {
  const realDt = Math.min(0.1, Math.max(0, (now - lastMs) / 1000));
  lastMs = now;
  state.fps = state.fps * 0.93 + (realDt > 0 ? 1 / realDt : 60) * 0.07;
  simulate(realDt);
  render(realDt, realDt);
  if (now - hudAt > 120) { hudAt = now; updateHud(); }
}
function loop(now) {
  try { frame(now); } catch (err) { reportError(err.stack || String(err)); }
  if (!shotMode) requestAnimationFrame(loop);
}

const PLACE = { space: 'PRZESTRZEŃ', ring: 'RING', habitat: 'HABITAT RINGU', passage: 'PRZEJŚCIE', transit: 'TRANZYT', road: 'DROGA', pit: 'DOK', drydock: 'SUCHY DOK', hangar: 'HANGAR' };
function updateHud() {
  const speed = Math.hypot(player.vx, player.vz);
  const p = where.part;
  const labels = p ? { ...PLACE, district: String(p.plugin.name).toUpperCase(), ...(p.layout.placeLabels || {}) } : PLACE;
  let place = labels[where.place] || String(where.place || '').toUpperCase();
  if (where.pit) place += ` ${where.pit.id.split('-').pop()}`;
  if (where.passage) place += ` ${where.passage}`;
  if (MULTI && p && where.place !== 'space') place = `${String(p.plugin.name).toUpperCase()} · ${place}`;
  const camLine = state.mode === 'cine' ? 'kino z ukosa (C — wróć)' : state.follow ? 'za statkiem' : 'swobodna (F — za statkiem)';
  const lines = [
    `<span class="place">${place}</span>`,
    `<b>prędkość</b> ${speed.toFixed(0).padStart(4)} j./s   <b>kamera</b> ${camLine}`,
    `<b>FPS</b> ${state.fps.toFixed(0).padStart(3)}   <b>rysunki</b> ${lastInfo.calls}   <b>zoom</b> ${state.cam.zoom.toFixed(3)}   <b>tempo</b> ×${state.speed}`
  ];
  // wiersz dzielnicy, w której jest Atlas (albo jedynej)
  if (state.ringOn) lines.push(`<b>ring z gry</b> ${!gameRing ? 'ładowanie…' : gameRing.ready ? `gotowy, ${gameRing.rings.stats.updateMs.toFixed(1)} ms CPU` : 'budowa (mapy, bryły)…'}`);
  const q = p || (MULTI ? null : parts[0]);
  const extra = q && q.built.hud ? q.built.hud(q.api) : '';
  if (extra) lines.push(extra);
  if (kolej) lines.push(kolej.hud());
  $('hud').innerHTML = lines.join('\n');
}

// ---------------------------------------------------------------------------
// Pipeline'y: licznik tworzonych synchronicznie (rysunek bez rozgrzewki) — ma być 0 po starcie (runda 3 huty)
const pipes = { list: [], atReady: 0 };
function hookPipelines() {
  const pu = Core3D.renderer?.backend?.pipelineUtils;
  if (!pu || pu.__dzielnicaHook) return;
  pu.__dzielnicaHook = true;
  const orig = pu.createRenderPipeline;
  pu.createRenderPipeline = function (ro, promises) {
    if (pipes.list.length < 4096) pipes.list.push({ sync: !promises, name: `${ro?.material?.name || ro?.material?.type || '?'} @ ${ro?.object?.name || ro?.object?.type || '?'}` });
    return orig.call(this, ro, promises);
  };
}

// ---------------------------------------------------------------------------
// API zrzutów i narzędzi
window.__dzielnica = {
  ready: false,
  id: wanted,
  get errors() { return errors.slice(); },
  view(i) { applyView(i); const v = VIEWS.find((q) => q.key === i); return v ? `${v.name}${v.caption ? ' — ' + v.caption : ''}` : undefined; },
  views: () => VIEWS.map((v) => `${v.key} · ${v.name}`),
  districts: () => parts.map((p) => ({ id: p.id, name: p.plugin.name, sMin: Math.round(p.sMin), sMax: Math.round(p.sMax) })),
  roofs(off) { state.roofsOff = !!off; },
  /** Ring z gry: włącz / wyłącz (bez argumentu — stan), raport dopasowania i elementów pod dzielnicami. */
  ringOn(v) { if (v !== undefined) { setRingOn(v); syncToggles(); } return { on: state.ringOn, ready: !!gameRing?.ready }; },
  ringReport: () => (gameRing ? {
    ...gameRing.report(parts.map((p) => ({ id: p.id, sMin: p.sMin, sMax: p.sMax }))), pylons: pylonList.map(Math.round),
    passages: PASSAGES.map((pl) => ({ name: pl.name, s: Math.round(pl.sT), rowCut: pl.rowCut.map(Math.round), under: parts.filter((p) => pl.sT > p.sMin && pl.sT < p.sMax).map((p) => p.id) })),
    passageDropped: passageDropped.slice(), passageRemovedInstances: passageRemoved
  } : null),
  /** Teleport Atlasa do przejścia tranzytu (i = 0, 1): na drodze przed wylotem, dziobem ku tranzytowi. */
  passage(i = 0, zoom = 0.16) { const pl = PASSAGES[i]; if (!pl) return null; goto(pl.sT, ring.merged.v.road - 650, yardRadial(pl.sT) + Math.PI, zoom); return pl.name; },
  marks(on) { setMarks(on); syncToggles(); },
  get gameRing() { return gameRing; },
  speed(k) { setSpeed(k); },
  ships(on) { state.showShips = !!on; },
  teleport(s, v, heading, zoom = state.cam.zoom) { goto(s, v, heading, zoom); },
  center(s, v, zoom) { const [x, z] = yardPoint(s, v); centerXZ(x, z, zoom); },
  centerXZ,
  /** Kino; s, v — punkt łuku, wokół którego krąży kamera (bez nich — Atlas). */
  cine(az, el, dist, s, v = 0) { setCine(Number.isFinite(s) ? yardPoint(s, v) : null); if (Number.isFinite(az)) cine.az = az; if (Number.isFinite(el)) cine.el = el; if (Number.isFinite(dist)) cine.dist = dist; },
  key(code, down) { if (down) keys.add(code); else keys.delete(code); },
  simulate(seconds, step = 1 / 60) { const n = Math.round(seconds / step); for (let i = 0; i < n; i++) simulate(step); },
  renderFrames(n = 1, dt = 1 / 60) { for (let i = 0; i < n; i++) { simulate(dt); render(dt, dt); } updateHud(); return { ...lastInfo }; },
  /** Zapis kanwy jako obraz (data URL) — do zrzutów bez widocznego panelu przeglądarki. */
  snapshot(type = 'image/jpeg', quality = 0.9) { render(1 / 60, 0); return canvas2d.toDataURL(type, quality); },
  stats() {
    return {
      ...lastInfo,
      place: where.place, part: where.part?.id || null, pit: where.pit?.id || null, passage: where.passage || null, inside: atlas.inside,
      player: { x: player.x, z: player.z, angle: player.angle, speed: Math.hypot(player.vx, player.vz) },
      // kolizje ringu: 'płyta' (ring z gry: płyta z przelotami, portale, pylony) albo 'pas' (zastępczy, bez ringu z gry)
      collision: { ring: ringCollision.game ? 'płyta' : 'pas', ringItems: ringCollision.items.length, hits: collision.hits, lastHit: collision.lastHit },
      proxies: { ...ShipProxyBatch3D.stats }, moving: proxies.length, drones: droneCount,
      buildings: B.list.map((b) => ({ name: b.root.name, drawCalls: b.drawCalls, instances: b.scene.instances })),
      parked: parked.length, solids: ring.solids.length,
      pipelines: {
        total: pipes.list.length, sync: pipes.list.filter((q) => q.sync).length,
        syncAfterReady: pipes.list.slice(pipes.atReady).filter((q) => q.sync).length,
        syncAfterReadyList: pipes.list.slice(pipes.atReady).filter((q) => q.sync).slice(0, 12).map((q) => q.name)
      },
      gpuMs: Core3D.gpuFrameMs || 0, gpuComputeMs: Core3D.gpuComputeMs || 0, fps: state.fps,
      district: Object.fromEntries(parts.filter((p) => p.built.stats).map((p) => [p.id, p.built.stats(p.api)])),
      dym: smoke.stats(),
      kolej: kolej ? kolej.stats() : null,
      errors: errors.slice()
    };
  },
  /** (runda 3 huty) Wynik `build()` wtyczki (np. `part('huta').mount()` — kompleks huty, `stepAsync(s)`). */
  part: (id) => partById[id]?.built || null,
  /** Kroki wtyczek bez zegara ściany (zrzuty): `stepAsync(sekundy)` każdej, która go ma. */
  async stepAsync(seconds) { const out = {}; for (const p of parts) if (p.built.stepAsync) out[p.id] = await p.built.stepAsync(seconds, p.api); return out; },
  async renderFramesAsync(n = 1, dt = 1 / 60) { for (let i = 0; i < n; i++) { simulate(dt); render(dt, dt); if (i + 1 < n) await new Promise((ok) => setTimeout(ok, 0)); } updateHud(); return { ...lastInfo }; },
  ring, parts, B, player, state,
  /** Dym zakładów (kit/dym3d.js): `dym.chimneys`, `dym.stats()`, `dym.tune`, `dym.setVisible(v)`. */
  dym: smoke,
  /** Kolej ringu (kit/kolej3d.js): `kolej.net` (sieć), `kolej.traffic` (składy, przystanki, bilans), `kolej.stats()`. */
  get kolej() { return kolej; },
  /** Kamera za składem: 'passenger' | 'freight' (kolejne wywołanie — następny skład). */
  followRail: (kind = 'passenger') => followRail(kind),
  get layout() { return parts[0].layout; },
  get api() { return parts[0].api; }
};

// ---------------------------------------------------------------------------
// Start
if (!(await Core3D.ready)) {
  reportError(`WebGPU: ${Core3D.gpuError || 'brak urządzenia — demo wymaga przeglądarki z WebGPU'}`);
  throw new Error('WebGPU niedostępne');
}
if (state.ringOn) await ensureGameRing();
hookPipelines();
buildWorld();
// kolej ringu: sieć, bryły, składy (przed rozgrzewką — tworzywo kolei rysuje się w klatkach pod kurtyną)
createRail();
buildRailPanel();
syncToggles();
// (runda 3 huty) wtyczki z własnymi obiektami sceny: budowa, rozgrzewka i rozbieg przed pierwszą klatką
for (const p of parts) {
  if (!p.built.prepare) continue;
  try { await p.built.prepare(p.api); } catch (err) { reportError(`Dzielnica „${p.id}” (prepare): ${err.stack || err}`); }
}
// dym: pole gazu, warstwy i kłęby — rozgrzane przed pierwszą klatką
try { await smoke.prepare(); } catch (err) { reportError(`Dym (prepare): ${err.stack || err}`); }
applyLayers();
// Dachy hangarów i przejść do tranzytów: drugi stan materiału (przezroczysty, bez zapisu głębi — zanik nad Atlasem,
// PortBuilding3D._applyRoofFade) rozgrzany przed pierwszą klatką; bez tego pierwszy wlot pod dach (np. przejście do
// tranzytu) kompilował dwa pipeline'y w klatce. Napisy (mieszanie własne) mają jeden stan.
const ROOF_FADE_VARIANT = {
  apply(mesh) {
    const m = mesh.material;
    if (!m || m.blending === THREE.CustomBlending) return null;
    const t = m.transparent;
    const d = m.depthWrite;
    m.transparent = true;
    m.depthWrite = false;
    return () => { m.transparent = t; m.depthWrite = d; };
  }
};
try { await Core3D.warmup.now(B.roofs.flatMap((b) => b.meshes.roof), { variant: ROOF_FADE_VARIANT }); } catch (err) { reportError(`Rozgrzewka dachów: ${err.stack || err}`); }
setSpeed(1);
{ const p = startPose(); const [x, z] = yardPoint(p.s, p.v); teleport(x, z, p.heading); }
applyView(Math.max(1, Math.min(9, Number(params.get('view')) || 1)));
if (params.has('zoom')) state.cam.zoom = Number(params.get('zoom'));
const texturesReady = () => atlas.texturesReady();
// (runda 3 huty) klatki rozgrzewki wtyczek (`warm(true)`: np. kula komory rysowana przy pustej komorze, statek z ciągiem)
// do chwili, gdy tekstury i obrazy kadłubów są wczytane; potem `ready` i licznik pipeline'ów „po starcie”
for (const p of parts) if (p.built.warm) p.built.warm(true);
if (kolej) kolej.warm(true);
let warmLeft = 160;
warmJets = true;
const wait = () => {
  render(1 / 60, 0);
  const done = texturesReady() && ShipProxyBatch3D.stats.waitingImage === 0 && (!state.ringOn || gameRing?.ready || errors.length);
  if (done || --warmLeft <= 0) {
    // płomienie dysz Atlasa (MAIN i wsteczne): klatka z ciągiem pod kurtyną — pierwsze W po starcie kompilowało je w klatce
    atlas.thrustMain = 1;
    atlas.thrustRetro = 1;
    render(1 / 60, 0);
    atlas.thrustMain = 0;
    atlas.thrustRetro = 0;
    // klatka kina pod kurtyną: pipeline'y kamery perspektywicznej (niebo ringu z gry, bryły) przed `ready`
    const mode0 = state.mode;
    setCine();
    render(1 / 60, 0);
    state.mode = mode0;
    applyLayers();
    warmJets = false;
    for (const p of parts) if (p.built.warm) p.built.warm(false);
    if (kolej) kolej.warm(false);
    if (shotMode) window.__dzielnica.renderFrames(3); else render(1 / 60, 0);
    pipes.atReady = pipes.list.length;
    window.__dzielnica.ready = true;
    for (const p of parts) if (p.built.started) p.built.started(p.api);
    if (!shotMode) { lastMs = performance.now(); requestAnimationFrame(loop); }
  } else setTimeout(wait, 60);
};
wait();
