// src/3d/shipProxyBatch3D.js
//
// Statki-proxy z bańki ruchu v2 (docs/PLAN-ruch-v2-w-grze.md § 3.1, zadanie Z4): lekki obraz kadłubów POZA npcs[] — bez
// kadłuba belkowego, fizyki i AI. RUCH CYWILNY TYLKO W 3D (2026-12-03, decyzja użytkownika: „cały ruch cywilny na 3D —
// trzeba wyrzucić te 2D”): każdy kadłub ruchu rysuje MODEL 3D z Blendera (src/data/trafficHullModels.js; rejestr
// SHIP_GLB_MODELS — kadłub ruchu pod własnym id albo okręt pod ramą NPC) — rekord na liście klatki ProxyModelFrame, partie
// modeli rysuje src/3d/ships3d/proxyModelBatch3D.js (syncShipModels3D w grze; w demach bez niego — rysunek samodzielny
// z końca klatki). Kwadów ze sprite'em nie ma; sprite kadłuba to maska fizyki (rzut modelu), proxy czyta go tylko do
// cienia SDF. Model w drodze (plik się wczytuje) — proxy bez obrazu (stats.waitingModel).
//  - Jak NPC z modelem: bez modelu mostka i obudowy rdzenia (nadbudówka i maszynownia są w modelu); wieże proxy, dysze SIDE
//    i struga MAIN na wysokości modelu; lampy pozycyjne (billboardy ShipLights3D) z bloku lamp edytora kadłuba.
//  - Precyzja float32 (AGENTS.md): pozy względem początku przy kamerze (sceneOriginNearCamera).
//  - Poza interpolowana między krokami bańki: prev + (bieżąca − prev) · alpha (jak actorRenderPose w materializedFlight.js).
//  - Dysze MAIN: widok encji na proxy (`engineEntities`) z `visual.mainThrusters` i `visual.engineFx` — EngineVfxSystem
//    rysuje je z pul MAIN jak dysze NPC, z budżetem i bez plazmy warpa.
//
// Kolejność w klatce (Z13, index.html → render, PRZED Core3D.render):
//   ShipProxyBatch3D.drawList(cam, rekordy, liczba, encjeHex)   // dysze → updateHexShips3D, modele → syncShipModels3D
// Obrazy masek (cień): setImageResolver((hullId, url) => loadHullSprite(url)?.image) — wspólny cache z index.html.
// Klik na proxy: pickAt(x, y) → awans do NPC.

import { Core3D } from './core3d.js';
import { sceneOriginNearCamera } from './sceneOrigin.js';
import { setProxyLightViews, setProxyNozzleSource, setProxyShadowSource } from './hexShips3D.js';
import { TRAFFIC_HULLS, resolveTrafficHullId, trafficHullRenderSize } from '../data/trafficHulls.js';
import { SHIP_EDITOR_DEFAULTS } from '../data/hardpointEditorDefaults.js';
import { buildEntityEngineFx } from '../data/engineFx.js';
import { navPhaseFromId } from '../data/shipNavLights.js';
import { RenderWorld } from '../render/renderWorld.js';
import { loadImageBitmap } from './canvas2d.js';
import { cameraRoll, cameraTilt, rolledHalfExtents } from './viewRoll.js';
import { RoofCover } from './roofCover.js';
import { buildSideThrusters } from '../data/editorEngines.js';
import { SideNozzleFrame, SIDE_NOZZLE_RADIUS } from './sideNozzleFrame.js';
import { getEngineVfxScaleForHullId } from './engineVfxScale.js';
import { ProxyTurretFrame } from './proxyTurretFrame.js';
import { TRAFFIC_PROXY_TURRETS } from '../data/trafficProxyTurrets.js';
// Modele 3D z Blendera na proxy (2026-12-03): rama kadłuba jak NPC po awansie (piraci → kadłub TN tej klasy), rejestr
// modeli i ich stan, lista klatki dla partii modeli (shipModels3DGame.js).
import { npcHullFrame, getWeaponTierForHull } from '../data/ships.js';
import { trafficHullIsPirate } from '../data/trafficHullModels.js';
import { SHIP_GLB_MODELS, shipGlbState } from './ships3d/ships/shipGlb.js';
import { ProxyModelFrame } from './proxyModelFrame.js';
// Moduł modeli (pliki GLB, partie proxy) — także w demach, które rysują statki ruchu tylko przez ten moduł.
import './ships3d/shipModels3DGame.js';

const _rollHalf = { hw: 0, hh: 0 };

const MAX_PICK = 2048;
// Poniżej tylu pikseli (dłuższy bok) kadłub nie ma sensu — sub-pikselowy kwad miga.
const MIN_DRAW_PX = 0.75;
const DRAW_MARGIN_PX = 96;
// Stan na kurs (wieże, rekord modelu) nieużywany tyle klatek → zapomniany.
const IDLE_DETACH_FRAMES = 600;
// Pula strug MAIN (MainExhaust3D, 4096 kwadów, ~12 na dyszę) jest wspólna z graczem
// i NPC — proxy dostają dysze najwyżej na tylu statkach, od największych na ekranie.
const ENGINE_PROXY_BUDGET = 48;
// Jak MainExhaust3D: dysza poniżej 0,35 px nie rysuje strug.
const ENGINE_MIN_PX = 0.35;
// Tyle trzeba lecieć, żeby dysze w ogóle pracowały (postój przy stanowisku = cisza).
const ENGINE_MIN_SPEED = 0.5;
// Warp bańki (DRIVE_MODES) — powyżej przelotu konwencjonalnego dysze na dopalaczu.
const WARP_BOOST_SPEED = 1200;

// Billboardy lamp pozycyjnych (ShipLights3D) od tego promienia kadłuba na ekranie — jak
// buildPositionLightWorldSprites (poniżej i tak pomija); widoków nie budujemy na zapas.
const LIGHT_VIEW_MIN_PX = 10;   // = NAV_SPRITE_FADE_PX[0] (shipLightRuntime.js — od tego promienia lampy w ogóle są)
// Lampy proxy w puli billboardów ShipLights3D (MAX_NAV_LIGHT_SPRITES, wspólna z NPC — pełne kadłuby idą pierwsze):
// setki cywilów przy porcie × 6 lamp to kilka razy więcej — przy nadmiarze zostają kadłuby największe na ekranie.
const PROXY_LIGHT_SPRITE_BUDGET = 384;

const hullInfos = new Map();      // unitClass / hullId → dane kadłuba
const ownImages = new Map();      // url → ImageBitmap | null (w drodze) — maska do cienia, gdy gra nie podała resolvera
const engineRecords = new Map();  // klucz proxy → { view, frame }
// Widoki lamp pozycyjnych tej klatki (pula obiektów wielokrotnego użytku) — billboardy w updateHexShips3D.
const lightViewPool = [];
const lightViews = [];
// Promień kadłuba widoku na ekranie [px], klucze sortu i znaczniki budżetu lamp (trimLightViews) — bez alokacji.
const lightViewPx = new Float32Array(MAX_PICK);
const lightViewKeys = new Float64Array(MAX_PICK);
const lightViewKeep = new Uint8Array(MAX_PICK);

// MODELE DYSZ SIDE na proxy (E17b): rekordy klatki jak SideNozzleFrame (poza dyszy w scenie, podstawa i kierunek
// wydechu, promień wylotu; ciąg i żar 0 — dysze w spoczynku), dopisywane do listy klatki przez hexShips3D zaraz po
// EngineVfxSystem.update (`setProxyNozzleSource`). Próg = próg rysownika (`SideNozzleFrame.modelMinPx`) — ten sam co
// u NPC, więc awans w kadrze dysz nie dokłada. Encja rekordu = widok proxy z puli (paleta z `shipFrame`, kadr).
const NOZZLE_CAP = 2048;
const nzX = new Float64Array(NOZZLE_CAP);
const nzY = new Float64Array(NOZZLE_CAP);
const nzOX = new Float32Array(NOZZLE_CAP);
const nzOY = new Float32Array(NOZZLE_CAP);
const nzBX = new Float32Array(NOZZLE_CAP);
const nzBY = new Float32Array(NOZZLE_CAP);
const nzDX = new Float32Array(NOZZLE_CAP);
const nzDY = new Float32Array(NOZZLE_CAP);
const nzR = new Float32Array(NOZZLE_CAP);
const nzEntity = new Array(NOZZLE_CAP).fill(null);
const nzSource = new Array(NOZZLE_CAP).fill(null);
let nzCount = 0;
let nzOwners = 0;
const nozzleViewPool = [];

function pushProxyNozzles() {
  const F = SideNozzleFrame;
  if (!F.enabled) return;
  let lastE = null;
  let from = F.count;
  for (let i = 0; i < nzCount; i++) {
    const e = nzEntity[i];
    if (e !== lastE) { lastE = e; from = F.count; }
    // zdublowane markery jednego kadłuba — jedna bryła (jak EngineVfxSystem)
    if (F.near(from, nzX[i], nzY[i], nzR[i] * 0.5)) continue;
    F.push(e, nzSource[i], nzX[i], nzY[i], nzOX[i], nzOY[i], nzBX[i], nzBY[i], nzDX[i], nzDY[i], nzR[i], 0, 0);
  }
}
setProxyNozzleSource(pushProxyNozzles);

// Dysze SIDE proxy w tej klatce: widok z puli (indeks właściciela) i rekordy dysz — bez alokacji.
function considerNozzles(info, x, y, angle) {
  const side = sideThrustersFor(info);
  if (!side || !SideNozzleFrame.enabled) return;
  const R = info.sideR * frame.sideWidthMul;
  if (!frame.free && R * frame.zoom < (Number(SideNozzleFrame.modelMinPx) || 0)) return;
  if (nzCount + side.length > NOZZLE_CAP) return;
  let view = nozzleViewPool[nzOwners];
  if (!view) {
    view = { x: 0, y: 0, angle: 0, radius: 0, shipFrame: '', dead: false, isTrafficProxy: true, proxyModelId: null, proxyModelK: 1 };
    nozzleViewPool[nzOwners] = view;
  }
  nzOwners++;
  view.x = x;
  view.y = y;
  view.angle = angle;
  view.radius = info.radius;
  view.shipFrame = info.hullId;
  // proxy z modelem: oś dzwonu w połowie burty modelu (shipModels3DGame.js, heightModelIdOf)
  view.proxyModelId = frame.model;
  view.proxyModelK = info.modelK || 1;
  const cA = Math.cos(-angle);
  const sA = Math.sin(-angle);
  const sy = -y;
  for (let n = 0; n < side.length; n++) {
    const t = side[n];
    const lx = t.offset.x;
    const ly = -t.offset.y;
    const k = nzCount++;
    nzX[k] = x + lx * cA - ly * sA;
    nzY[k] = sy + lx * sA + ly * cA;
    nzOX[k] = t.offset.x;
    nzOY[k] = t.offset.y;
    // wydech (−forward.x, forward.y) i podstawa (baseDeg — na zewnątrz burty) obrócone do sceny
    const dlx = -t.forward.x;
    const dly = t.forward.y;
    nzDX[k] = dlx * cA - dly * sA;
    nzDY[k] = dlx * sA + dly * cA;
    const bRad = (Number(t.baseDeg) || 0) * Math.PI / 180;
    const blx = -Math.sin(bRad);
    const bly = -Math.cos(bRad);
    nzBX[k] = blx * cA - bly * sA;
    nzBY[k] = blx * sA + bly * cA;
    nzR[k] = R;
    nzEntity[k] = view;
    nzSource[k] = t;
  }
}
setProxyLightViews(lightViews, (view) => view.__proxyGrid);

// Wieże okrętów ruchu (E17b): te same wieże co NPC po awansie w spoczynku (tabela src/data/trafficProxyTurrets.js —
// liczona kodem gry), grupa na proxy (stały klucz kursu: stan wież w uchwycie), lista klatki w ProxyTurretFrame dla
// partii wież (shipModels3DGame.js). Poniżej progu sylwetki wieży (2 px) całe proxy bez grupy.
const turretGroups = new Map();
const TURRET_HIDE_PX = 2.0;

function turretTableFor(info, pirate) {
  const t = info.turrets !== undefined ? info.turrets : (info.turrets = TRAFFIC_PROXY_TURRETS[info.hullId] || null);
  if (!t) return null;
  const rows = pirate ? t.pirate : t.terran;
  if (!rows || !rows.length) return null;
  return rows;
}

// Największy promień sylwetki zestawu (r × skala) — wstępny próg LOD całego proxy (tabela zamrożona: pamięć obok).
const turretMaxR = new WeakMap();
function turretRowsMaxR(rows) {
  let m = turretMaxR.get(rows);
  if (m === undefined) {
    m = 0;
    for (let i = 0; i < rows.length; i++) m = Math.max(m, rows[i][5] * rows[i][4]);
    turretMaxR.set(rows, m);
  }
  return m;
}

function considerTurrets(key, info, x, y, angle, opacity, pirate) {
  if (!(opacity > 0.01)) return;
  const rows = turretTableFor(info, pirate);
  if (!rows) return;
  if (!frame.free && turretRowsMaxR(rows) * frame.zoom < TURRET_HIDE_PX) return;
  let g = turretGroups.get(key);
  if (!g || g.rows !== rows) {
    const recs = new Array(rows.length);
    // weaponTier — klasa skali wież 3D (turretTier3D w shipModels3DGame.js) z kadłuba ruchu: ta sama co u NPC po awansie
    // i co skala rekordów tabeli (TRAFFIC_PROXY_TURRETS)
    const view = { x: 0, y: 0, angle: 0, isTrafficProxy: true, weaponTier: getWeaponTierForHull(info.hullId) };
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      recs[i] = { key: `proxy:${key}:${i}`, weaponId: r[0], spec: { r: r[5] }, scale: r[4], wx: 0, wy: 0, ang: 0,
        recoil: 0, state: null, entity: view };
    }
    g = { rows, recs, view, holder: { turrets: new Map(), assets: null }, seen: 0 };
    turretGroups.set(key, g);
  }
  g.seen = frameNo;
  g.view.x = x;
  g.view.y = y;
  g.view.angle = angle;
  // proxy z modelem: wieże na pokładzie modelu (shipModels3DGame.js — wysokość z mapy pokładu)
  g.modelId = frame.model;
  g.k = info.modelK || 1;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const rec = g.recs[i];
    rec.wx = x + r[1] * c - r[2] * s;
    rec.wy = y + r[1] * s + r[2] * c;
    rec.ang = angle + r[3];
  }
  const F = ProxyTurretFrame;
  F.list[F.count++] = g;
}

// Cień SDF proxy (E17b): siatka komórek rodzaju (bok jak siatka belek NPC, 15 j.) pokrywa cały sprite, sylwetkę tnie
// alfa sprite'a (HullShadowSdf: komórki ∩ alfa ≥ 0,5 — jak kadłub NPC, którego węzły powstały z tej alfy). Jedna
// warstwa na rodzaj (wpis szablonu HullShadowSdf), widoki tej klatki → kolejka okluderów updateHexShips3D (od
// największych, w zasięgu kadru + 30 tys. j. jak kadłuby — także proxy tuż poza kadrem).
const SHADOW_CELL = 15;
const SHADOW_MIN_SIZE = 40;
const shadowViews = [];
const shadowFrame = { list: shadowViews, count: 0 };
setProxyShadowSource(() => shadowFrame);

function shadowGridFor(info, image) {
  if (info.shadowGrid !== undefined && info.shadowGrid?.armorImage === image) return info.shadowGrid;
  const nx = Math.max(1, Math.ceil(info.w / SHADOW_CELL));
  const ny = Math.max(1, Math.ceil(info.h / SHADOW_CELL));
  const n = nx * ny;
  const cellX = new Float32Array(n);
  const cellY = new Float32Array(n);
  const sx = info.w / nx;
  const sy = info.h / ny;
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      cellX[i + j * nx] = (i + 0.5) * sx;
      cellY[i + j * nx] = (j + 0.5) * sy;
    }
  }
  info.shadowGrid = {
    cellX, cellY, cellActive: new Uint8Array(n).fill(1), cellCount: n,
    cellRadius: Math.max(sx, sy) * 0.72,
    srcWidth: info.w, srcHeight: info.h, pivot: { x: 0, y: 0 },
    armorImage: image, visualImage: image, isFragment: false, activeStructuralCount: n
  };
  return info.shadowGrid;
}

function considerShadow(info, x, y, angle, opacity) {
  if (!(opacity > 0.5) || frame.free) return;
  // Cień ramy kadłuba NPC (pirat bez własnego modelu — maska kadłuba TN tej klasy, jak NPC po awansie).
  const mid = modelIdFor(info);
  if (mid && mid !== info.hullId) info = hullInfoFor(mid) || info;
  const size = Math.max(info.w, info.h);
  if (size < SHADOW_MIN_SIZE) return;
  const image = spriteImageFor(info);
  if (!image) return;
  const reach = Math.max(frame.halfW, frame.halfH) + 30000;
  if (Math.abs(x - frame.camX) > reach || Math.abs(y - frame.camY) > reach) return;
  let v = shadowViews[shadowFrame.count];
  if (!v) {
    v = { x: 0, y: 0, angle: 0, grid: null, size: 0 };
    shadowViews[shadowFrame.count] = v;
  }
  shadowFrame.count++;
  v.x = x;
  v.y = y;
  v.angle = angle;
  v.grid = shadowGridFor(info, image);
  v.size = size;
}

// MODELE 3D PROXY (2026-12-03, zgłoszenie użytkownika: w hali K-7 na starcie kampanii okręty Terra Novy stały
// sprite'ami, choć mają modele z Blendera — „statki ruchu muszą mieć modele”). Kadłub ruchu, którego rama NPC
// (npcHullFrame: piraci → kadłub TN tej klasy, decyzja użytkownika 2026-12-02) ma wpis w SHIP_GLB_MODELS z gotowym
// plikiem, rysuje się modelem zamiast kwadu ze sprite'em: rekord na liście klatki ProxyModelFrame (stały obiekt na kurs —
// histereza poziomu szczegółów), partie rysuje syncShipModels3D. Nowy plik w rejestrze przełącza kadłub sam; plik
// jeszcze w drodze albo błąd — sprite. Jak NPC z modelem (bridgeModelVisibility / reactorModelVisibility gry): bez
// modelu mostka i obudowy rdzenia (nadbudówka jest w modelu); wieże, dysze SIDE i struga MAIN — na wysokości modelu.
// Skala: model z Blendera ma 1 j. = 1 j. gry (kadłub NPC: obraz fizyki 1 px = 1 j.) — k = 1.
const modelRecs = new Map();

// Model kadłuba: wpis rejestru pod id kadłuba ruchu (kadłuby cywilne i okręty spoza floty — src/data/trafficHullModels.js,
// model już ułożony na sprite'cie kadłuba) albo pod ramą NPC (okręty TN; piraci → kadłub TN tej klasy).
function modelIdFor(info) {
  if (info.modelId === undefined) {
    const frame = npcHullFrame(info.hullId);
    info.modelId = SHIP_GLB_MODELS[info.hullId] ? info.hullId : SHIP_GLB_MODELS[frame] ? frame : null;
    info.modelPirate = trafficHullIsPirate(info.hullId);
    info.modelK = 1;
  }
  return info.modelId && shipGlbState(info.modelId) === 'ready' ? info.modelId : null;
}

function considerModel(key, info, modelId, x, y, angle, pirate, empty) {
  let r = modelRecs.get(key);
  if (!r || r.modelId !== modelId) {
    r = { modelId, paint: 'tn', x: 0, y: 0, angle: 0, k: info.modelK, lod: -1, seen: 0, empty: false };
    modelRecs.set(key, r);
  }
  r.seen = frameNo;
  // model z własną paletą (wpis `paint` rejestru — Reaver piratów) nie bierze malowania per egzemplarz
  r.paint = SHIP_GLB_MODELS[modelId]?.paint || (pirate || info.modelPirate ? 'pirate' : 'tn');
  // pusty przebieg: bez kontenerów i pokryw ładowni (geometria modelu — atrybut aCargo, proxyModelBatch3D.js)
  r.empty = empty === true;
  r.x = x;
  r.y = y;
  r.angle = angle;
  r.k = info.modelK;
  ProxyModelFrame.list[ProxyModelFrame.count++] = r;
  stats.models++;
}

function pruneProxyCores() {
  for (const [key, g] of turretGroups) if (frameNo - g.seen > IDLE_DETACH_FRAMES) turretGroups.delete(key);
  for (const [key, r] of modelRecs) if (frameNo - r.seen > IDLE_DETACH_FRAMES) modelRecs.delete(key);
}
let imageResolver = null;
let engineLayoutResolver = null;
let frameNo = 0;

const origin = { x: 0, y: 0 };
const frame = {
  active: false,
  free: false,
  cull: true,
  camX: 0,
  camY: 0,
  zoom: 1,
  halfW: 0,
  halfH: 0,
  margin: 0,
  engines: true,
  zoomPx: 1,
  sideWidthMul: 1,
  // model z Blendera proxy w trakcie (_draw → considerTurrets / considerEngines / considerNozzles tego samego proxy) albo null
  model: null,
  t0: 0
};

// Instancje tej klatki (do pickAt): środek w świecie gry, promień, obiekt.
const pickX = new Float64Array(MAX_PICK);
const pickY = new Float64Array(MAX_PICK);
const pickR = new Float32Array(MAX_PICK);
const pickRef = new Array(MAX_PICK).fill(null);
let pickCount = 0;

// Kandydaci na dysze tej klatki (budżet): widok encji i jego promień dyszy w px.
const engineCand = [];
const engineCandPx = new Float32Array(MAX_PICK);
const engineCandSorted = new Float32Array(MAX_PICK);
let engineCandCount = 0;

const stats = {
  pushed: 0,
  drawn: 0,
  culled: 0,
  // proxy, których model jeszcze się wczytuje (bez obrazu); waitingImage — dawna nazwa (pętle gotowości dem i narzędzi)
  waitingModel: 0,
  waitingImage: 0,
  engines: 0,
  nozzles: 0,
  lights: 0,
  lightsDropped: 0,
  nozzles3D: 0,
  models: 0,
  turretProxies: 0,
  shadows: 0,
  cpuMs: 0,
  lastMs: 0
};

function wrapPi(a) {
  if (a > Math.PI || a < -Math.PI) a -= Math.PI * 2 * Math.round(a / (Math.PI * 2));
  return a;
}

function imageReady(img) {
  if (!img) return false;
  if (img.complete === false) return false;
  return (Number(img.naturalWidth ?? img.width) || 0) > 0 && (Number(img.height) || 0) > 0;
}

// Maska (cień SDF) przez fetch + createImageBitmap (canvas2d.js) — działa na stronie i w workerze renderu (bez DOM).
// Do czasu wczytania proxy bez cienia, błąd — jedno ostrzeżenie.
function defaultImage(url) {
  if (ownImages.has(url)) return ownImages.get(url);
  ownImages.set(url, null);
  loadImageBitmap(url).then((bitmap) => { ownImages.set(url, bitmap); }, (err) => {
    console.warn('[ShipProxyBatch3D] sprite', url, err?.message || err);
  });
  return null;
}

// ---------------------------------------------------------------- kadłuby

function hullInfoFor(key) {
  let info = hullInfos.get(key);
  if (info !== undefined) return info;
  const hullId = resolveTrafficHullId(key);
  const def = TRAFFIC_HULLS[hullId];
  const size = def ? trafficHullRenderSize(hullId) : null;
  info = def && size ? {
    hullId,
    def,
    url: def.sprite,
    w: size.w,
    h: size.h,
    radius: Math.hypot(size.w, size.h) * 0.5,
    // Siatka kadłuba NPC z tego sprite'a (getNpcHexInitSource: obraz fizyki w j. świata, 1 px = 1 j.) — lampy
    // i strefy dysz w jej pikselach.
    grid: { srcWidth: size.w, srcHeight: size.h, pivot: { x: 0, y: 0 } },
    lights: undefined,
    engine: undefined
  } : null;
  hullInfos.set(key, info);
  return info;
}

// Maska kadłuba (cień SDF): resolver gry albo własne wczytanie, null — jeszcze w drodze.
function spriteImageFor(info) {
  const img = imageResolver ? imageResolver(info.hullId, info.url) : defaultImage(info.url);
  return imageReady(img) ? img : null;
}

function forwardFromDeg(deg) {
  const rad = (Number(deg) || 0) * Math.PI / 180;
  return { x: Math.sin(rad), y: -Math.cos(rad) };
}

// Dysze MAIN kadłuba w układzie lokalnym encji (piksele PNG × skala renderu),
// jak npcHardpointRuntime.applyLayoutToNpc. Liczone raz na kadłub.
function buildEngineLayout(info) {
  if (engineLayoutResolver) {
    const custom = engineLayoutResolver(info.hullId, info);
    if (custom && Array.isArray(custom.mainThrusters) && custom.mainThrusters.length) return custom;
  }
  const def = info.def;
  const sx = info.w / def.png[0];
  const sy = info.h / def.png[1];
  let markers = null;
  let fxKey = info.hullId;
  let stored = null;
  let dRef = 0;
  if (def.editorKey) {
    const cfg = SHIP_EDITOR_DEFAULTS?.ships?.[def.editorKey];
    const raw = Array.isArray(cfg?.engines?.main) ? cfg.engines.main : [];
    markers = [];
    for (const m of raw) {
      const x = Number(m?.x);
      const y = Number(m?.y);
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      const deg = Number.isFinite(Number(m.nozzleDeg)) ? Number(m.nozzleDeg)
        : Number.isFinite(Number(m.deg)) ? Number(m.deg) : 90;
      markers.push([x + (Number(m.offsetX) || 0), y + (Number(m.offsetY) || 0), 0, deg]);
    }
    fxKey = def.editorKey;
    stored = cfg?.engineFx || null;
  } else if (Array.isArray(def.main)) {
    markers = [];
    for (const n of def.main) {
      markers.push([n[0], n[1], n[2], 90]);
      if (n[2] > dRef) dRef = n[2];
    }
    stored = { mainNozzle: dRef, ...(def.fx || {}) };
  }
  if (!markers || !markers.length) return null;
  const mainThrusters = markers.map(([x, y, d, deg]) => ({
    offset: { x: x * sx, y: y * sy },
    forward: forwardFromDeg(deg),
    mount: 'rear_center',
    baseDeg: deg,
    nozzleDeg: deg,
    gimbalMinDeg: -45,
    gimbalMaxDeg: 45,
    // Dysze jednego kadłuba różnej średnicy: promień z engineFx × vfxScale.
    vfxScale: d > 0 && dRef > 0 ? d / dRef : 1
  }));
  return { mainThrusters, engineFx: buildEntityEngineFx(fxKey, stored, (sx + sy) * 0.5) };
}

function engineLayoutFor(info) {
  if (info.engine === undefined) info.engine = buildEngineLayout(info);
  return info.engine;
}

// Wpis edytora kadłuba (klucz = rama kadłuba ruchu albo `editorKey`) — jak getEditorShipIdForNpc u NPC po awansie.
function editorEntryFor(info) {
  return SHIP_EDITOR_DEFAULTS?.ships?.[info.def.editorKey || info.hullId] || null;
}

// Blok lamp kadłuba jako widok encji (shipLightRuntime: `editorLights` + skala hardpointu px PNG → j. świata) —
// to samo, co NPC po awansie dostaje z edytora: okręt — lampy wpisu pełnego z reflektorami otoczenia, cywil (`sideOnly`)
// — te same światła nawigacyjne (src/data/shipNavLights.js) bez reflektorów (applySideOnlyLayout).
// Raz na kadłub; obiekt `editorLights` wspólny dla wszystkich widoków (pamięć normalizacji lamp po źródle).
function lightBlockFor(info) {
  if (info.lights !== undefined) return info.lights;
  const cfg = editorEntryFor(info);
  const L = cfg ? cfg.lights : null;
  const any = L && ((L.position?.length || 0) + (L.road?.length || 0) + (L.flood?.length || 0)) > 0;
  info.lights = any ? {
    editorLights: {
      position: Array.isArray(L.position) ? L.position : [],
      road: Array.isArray(L.road) ? L.road : [],
      flood: Array.isArray(L.flood) ? L.flood : []
    },
    sx: info.w / info.def.png[0],
    sy: info.h / info.def.png[1]
  } : null;
  return info.lights;
}

// Dysze SIDE z edytora — te same co u NPC po awansie (buildSideThrusters: offset w j. świata od środka sprite'a,
// kąt bazy i dyszy z gimbalem): strefy lakieru gasną przy wylotach, modele dysz (E17b) stoją w tych samych miejscach.
// Raz na kadłub; obiekty dysz to klucze pamięci mocowań rysownika (SideNozzleFrame.source).
function sideThrustersFor(info) {
  if (info.side !== undefined) return info.side;
  const raw = editorEntryFor(info)?.engines?.side;
  const list = Array.isArray(raw) && raw.length ? buildSideThrusters(raw, info.w / info.def.png[0], info.h / info.def.png[1]) : [];
  info.side = list.length ? list : null;
  // Promień wylotu dyszy przy skali sprite'a 1 (bez mnożnika szerokości z tunera) — jak engineVfxSystem.js.
  info.sideR = SIDE_NOZZLE_RADIUS * getEngineVfxScaleForHullId(info.hullId);
  return info.side;
}
function sideMarkersFor(info) {
  return sideThrustersFor(info);
}

// Widok lamp kadłuba (szablon billboardów ShipLights3D).
function lookSpecFor(info) {
  const block = lightBlockFor(info);
  return {
    // id kadłuba = `shipFrame` NPC po awansie: jego skóra czyta mapy proxy, póki własne się pieką (hexShips3D.js)
    hullId: info.hullId,
    lightView: block ? {
      x: 0, y: 0, angle: 0, radius: info.radius, dead: false, isTrafficProxy: true,
      editorLights: block.editorLights, __hardpointScaleX: block.sx, __hardpointScaleY: block.sy,
      __proxyGrid: info.grid, __lightN: block.editorLights.position.length
    } : null,
    grid: info.grid,
    main: engineLayoutFor(info)?.mainThrusters || null,
    side: sideMarkersFor(info)
  };
}

// ---------------------------------------------------------------- dysze

function engineRecordFor(key, info, layout) {
  let rec = engineRecords.get(key);
  if (!rec || rec.hullId !== info.hullId) {
    const view = {
      x: 0,
      y: 0,
      angle: 0,
      vx: 0,
      vy: 0,
      radius: info.radius,
      visual: { mainThrusters: layout.mainThrusters, engineFx: layout.engineFx, spriteScale: 1 },
      thrusterInput: { main: 0 },
      // Dopalacz MAIN zamiast plazmy warpa (resolveMainBoost w EngineVfxSystem):
      // pula WARP_PLUME_CAP zostaje dla gracza i pełnych NPC.
      __editorBoost: false,
      isTrafficProxy: true,
      proxyModelId: null,
      proxyModelK: 1,
      dead: false
    };
    rec = { view, hullId: info.hullId, frame: frameNo };
    engineRecords.set(key, rec);
  }
  rec.frame = frameNo;
  return rec;
}

function considerEngines(key, info, x, y, angle, vx, vy, throttle, speed, warp) {
  if (!frame.engines || (speed < ENGINE_MIN_SPEED && throttle <= 0.01)) return;
  const layout = engineLayoutFor(info);
  if (!layout || engineCandCount >= MAX_PICK) return;
  const nozzlePx = (Number(layout.engineFx?.nozzleRadius) || info.w * 0.0188) * frame.zoom;
  if (!frame.free && nozzlePx < ENGINE_MIN_PX) return;
  const rec = engineRecordFor(key, info, layout);
  const view = rec.view;
  view.x = x;
  view.y = y;
  view.angle = angle;
  view.vx = vx;
  view.vy = vy;
  view.thrusterInput.main = throttle;
  view.__editorBoost = warp;
  // proxy z modelem: struga MAIN z osi dzwonu modelu (NozzleAxis — shipModels3DGame.js)
  view.proxyModelId = frame.model;
  view.proxyModelK = info.modelK || 1;
  engineCand[engineCandCount] = view;
  engineCandPx[engineCandCount] = frame.free ? 1 : nozzlePx;
  engineCandCount++;
}

// Budżet lamp proxy (PROXY_LIGHT_SPRITE_BUDGET lamp): przy nadmiarze zostają widoki kadłubów największych na ekranie —
// klucz (−px) · 4096 + indeks w tablicy typowanej (sort bez komparatora i alokacji), kolejność widoków zachowana.
function trimLightViews() {
  const n = lightViews.length;
  let total = 0;
  for (let i = 0; i < n; i++) total += lightViews[i].__lightN;
  stats.lightsDropped = 0;
  if (total <= PROXY_LIGHT_SPRITE_BUDGET) return;
  const keys = lightViewKeys.subarray(0, n);
  for (let i = 0; i < n; i++) keys[i] = -Math.round(lightViewPx[i] * 16) * 4096 + i;
  keys.sort();
  lightViewKeep.fill(0, 0, n);
  let sum = 0;
  for (let k = 0; k < n; k++) {
    const i = ((keys[k] % 4096) + 4096) % 4096;
    sum += lightViews[i].__lightN;
    if (sum > PROXY_LIGHT_SPRITE_BUDGET) break;
    lightViewKeep[i] = 1;
  }
  let w = 0;
  for (let i = 0; i < n; i++) if (lightViewKeep[i]) lightViews[w++] = lightViews[i];
  stats.lightsDropped = n - w;
  lightViews.length = w;
}

// Budżet dysz: przy nadmiarze zostają największe na ekranie (próg z sortu typowanej
// tablicy — bez alokacji i komparatora).
function flushEngines(out) {
  out.length = 0;
  let minPx = -1;
  if (engineCandCount > ENGINE_PROXY_BUDGET) {
    const sorted = engineCandSorted.subarray(0, engineCandCount);
    sorted.set(engineCandPx.subarray(0, engineCandCount));
    sorted.sort();
    minPx = sorted[engineCandCount - ENGINE_PROXY_BUDGET];
  }
  let nozzles = 0;
  for (let i = 0; i < engineCandCount; i++) {
    if (engineCandPx[i] < minPx || out.length >= ENGINE_PROXY_BUDGET) continue;
    const view = engineCand[i];
    out.push(view);
    nozzles += view.visual.mainThrusters.length;
  }
  for (let i = 0; i < engineCandCount; i++) engineCand[i] = null;
  engineCandCount = 0;
  stats.engines = out.length;
  stats.nozzles = nozzles;
  // Widoki proxy, których nie było w tej klatce, odpadają (EngineVfxSystem wygasi
  // ich strugi, gdy znikną z listy encji).
  for (const [key, rec] of engineRecords) {
    if (rec.frame !== frameNo) engineRecords.delete(key);
  }
}

// ---------------------------------------------------------------- API

export const ShipProxyBatch3D = {
  /** Widoki encji z dyszami MAIN tej klatki — do listy encji updateHexShips3D. */
  engineEntities: [],
  stats,

  /**
   * `(hullId, url) → obraz | null` — skąd brać maski kadłubów (cień SDF). Gra podaje swój cache (loadHullSprite
   * w index.html) — ten sam obraz co kadłub NPC. Bez resolvera moduł ładuje obrazy sam.
   */
  setImageResolver(fn) {
    imageResolver = typeof fn === 'function' ? fn : null;
  },

  /**
   * `(hullId, info) → { mainThrusters, engineFx } | null` — układ dysz z edytora
   * gry (zapis użytkownika). Bez niego: trafficHulls.js i domyślne edytora.
   */
  setEngineLayoutResolver(fn) {
    engineLayoutResolver = typeof fn === 'function' ? fn : null;
    for (const info of hullInfos.values()) if (info) info.engine = undefined;
  },

  /**
   * Początek klatki: początek układu przy kamerze tej klatki i pudło widoku.
   * @param {object} camera kamera gry ({ x, y, zoom } albo free3d)
   * @param {object} [options]
   *   cull     false = bez przycinania do kadru (np. split-screen)
   *   engines  false = bez dysz
   *   sun      { x, y } zamiast RenderWorld.sun
   */
  begin(camera = Core3D.activeCam1, options = {}) {
    frame.t0 = performance.now();
    frameNo++;
    frame.active = true;
    sceneOriginNearCamera(origin, camera);
    frame.free = !!(camera && Core3D.isFreePerspectiveCamera(camera));
    frame.cull = options.cull !== false && !frame.free && !!camera;
    frame.engines = options.engines !== false;
    frame.zoom = Math.max(0.0001, Number(camera?.zoom) || 1);
    frame.camX = Number(camera?.x) || 0;
    frame.camY = Number(camera?.y) || 0;
    const viewW = Number(Core3D.width) || Number(RenderWorld.viewWidth) || 1920;
    const viewH = Number(Core3D.height) || Number(RenderWorld.viewHeight) || 1080;
    // obrót kadru (hipercruise — viewRoll.js): pudło osi świata wokół obróconego kadru
    const rh = rolledHalfExtents(viewW * 0.5 / frame.zoom, viewH * 0.5 / frame.zoom, cameraRoll(camera), _rollHalf, cameraTilt(camera));
    frame.halfW = rh.hw;
    frame.halfH = rh.hh;
    frame.margin = DRAW_MARGIN_PX / frame.zoom;

    pickCount = 0;
    engineCandCount = 0;
    stats.pushed = 0;
    stats.drawn = 0;
    stats.culled = 0;
    stats.waitingModel = 0;
    stats.waitingImage = 0;
    frame.zoomPx = frame.zoom * (Core3D.pixelRatio || 1);
    // szerokość dysz SIDE z tunera efektów (jak EngineVfxSystem: VFX_TUNE.sideW)
    frame.sideWidthMul = Math.max(0.05, Number(RenderWorld.vfxTune?.sideW) || 1);
    lightViews.length = 0;
    nzCount = 0;
    nzOwners = 0;
    ProxyTurretFrame.count = 0;
    ProxyModelFrame.count = 0;
    stats.models = 0;
    frame.model = null;
    shadowFrame.count = 0;
  },

  /**
   * Encja bańki ruchu (materializedFlight: x, y, angle, prevX, prevY, prevAngle,
   * vx, vy, speed, throttle, mode, unitClass, courseId) albo obiekt o tym kształcie
   * z `hullId`. alpha: 0 = poza z początku ostatniego kroku bańki, 1 = bieżąca.
   */
  pushActor(actor, alpha = 1) {
    if (!actor) return false;
    const info = hullInfoFor(actor.hullId || actor.unitClass);
    if (!info) return false;
    let x = Number(actor.x);
    let y = Number(actor.y);
    let angle = Number(actor.angle) || 0;
    const t = alpha >= 1 ? 1 : alpha > 0 ? alpha : 0;
    const px = actor.prevX;
    const py = actor.prevY;
    if (t < 1 && Number.isFinite(px) && Number.isFinite(py)) {
      x = px + (x - px) * t;
      y = py + (y - py) * t;
      const pa = actor.prevAngle;
      if (Number.isFinite(pa)) angle = pa + wrapPi(angle - pa) * t;
    }
    // cień SDF — także proxy tuż poza kadrem (cień wpada w kadr), przed przycięciem rysunku
    if (frame.active && Number.isFinite(x) && Number.isFinite(y)) considerShadow(info, x, y, angle, actor.proxyOpacity ?? 1);
    if (!this._draw(info, x, y, angle, actor.proxyOpacity ?? 1, actor, actor.pirate === true)) { frame.model = null; return false; }
    considerTurrets(actor.courseId ?? actor, info, x, y, angle, actor.proxyOpacity ?? 1, actor.pirate === true);
    const vx = Number(actor.vx) || 0;
    const vy = Number(actor.vy) || 0;
    const speed = Math.abs(Number.isFinite(actor.speed) ? actor.speed : Math.hypot(vx, vy));
    const throttle = Math.max(0, Math.min(1, Number(actor.throttle) || 0));
    const warp = actor.mode === 'warp' && speed > WARP_BOOST_SPEED;
    considerEngines(actor.courseId ?? actor, info, x, y, angle, vx, vy, throttle, speed, warp);
    frame.model = null;
    return true;
  },

  /**
   * Surowa poza (reda, testy): `key` — stały identyfikator (dysze), `hullOrClass`
   * — id kadłuba albo klasa kursu. opts: { opacity, vx, vy, throttle, ref }.
   */
  push(key, hullOrClass, x, y, angle, opts = null) {
    const info = hullInfoFor(hullOrClass);
    if (!info) return false;
    if (frame.active && Number.isFinite(x) && Number.isFinite(y)) considerShadow(info, x, y, angle || 0, opts?.opacity ?? 1);
    if (!this._draw(info, x, y, angle || 0, opts?.opacity ?? 1, opts?.ref ?? key, opts?.pirate === true)) { frame.model = null; return false; }
    considerTurrets(key, info, x, y, angle || 0, opts?.opacity ?? 1, opts?.pirate === true);
    if (opts && (opts.vx || opts.vy || opts.throttle)) {
      const vx = Number(opts.vx) || 0;
      const vy = Number(opts.vy) || 0;
      const throttle = Math.max(0, Math.min(1, Number(opts.throttle) || 0));
      considerEngines(key, info, x, y, angle || 0, vx, vy, throttle, Math.hypot(vx, vy), false);
    }
    frame.model = null;
    return true;
  },

  _draw(info, x, y, angle, opacity, ref, pirate = false) {
    frame.model = null;
    if (!frame.active) return false;
    stats.pushed++;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
    const r = info.radius;
    if (frame.cull) {
      if (Math.abs(x - frame.camX) > frame.halfW + r + frame.margin ||
          Math.abs(y - frame.camY) > frame.halfH + r + frame.margin) {
        stats.culled++;
        return false;
      }
      if (Math.max(info.w, info.h) * frame.zoom < MIN_DRAW_PX) {
        stats.culled++;
        return false;
      }
    }
    // Model 3D kadłuba (plik gotowy): rekord partii modeli. Model jest nieprzezroczysty — proxy w zaniku (krycie < 0,5)
    // znika w całości; plik jeszcze w drodze — bez obrazu.
    const modelId = modelIdFor(info);
    if (modelId) return this._drawModel(info, modelId, x, y, angle, opacity, ref, pirate);
    stats.waitingModel++;
    stats.waitingImage++;
    return false;
  },

  // Rekord listy klatki modeli (partie — proxyModelBatch3D.js), dysze SIDE, lampy pozycyjne (billboardy jak u NPC
  // z modelem), pick. Bez mostka i obudowy rdzenia (nadbudówka i maszynownia w modelu — jak NPC z modelem).
  _drawModel(info, modelId, x, y, angle, opacity, ref, pirate) {
    if (!(opacity >= 0.5)) return false;
    frame.model = modelId;
    const obj = typeof ref === 'object' && ref !== null;
    considerModel(obj ? (ref.courseId ?? ref) : ref, info, modelId, x, y, angle, pirate, obj && ref.empty === true);
    considerNozzles(info, x, y, angle);
    const navPhase = navPhaseFromId(typeof ref === 'object' && ref !== null ? (ref.courseId ?? ref.id) : ref);
    // widok lamp: blok lamp edytora kadłuba (lookSpecFor)
    if (info.modelLightView === undefined) info.modelLightView = lookSpecFor(info).lightView;
    this._lightsAndPick(info, info.modelLightView, x, y, angle, opacity, ref, navPhase);
    return true;
  },

  _lightsAndPick(info, lightView, x, y, angle, opacity, ref, navPhase) {
    // Lampy pozycyjne (billboardy FG): widok z pozą instancji — kadłuby z blokiem lamp (okręty, cywile — E17). Pod
    // zamkniętym dachem hali K-7 / zatoki (zapas floty na padach) kadłub zasłania dach, billboardów FG — nie: bez nich.
    const lightPx = info.radius * frame.zoom;
    if (lightView && lightPx >= LIGHT_VIEW_MIN_PX && opacity > 0.01 && lightViews.length < MAX_PICK && !RoofCover.covers(x, y)) {
      lightViewPx[lightViews.length] = lightPx;
      let view = lightViewPool[lightViews.length];
      if (!view) {
        view = { ...lightView };
        lightViewPool[lightViews.length] = view;
      } else if (view.editorLights !== lightView.editorLights) {
        Object.assign(view, lightView);
      }
      view.x = x;
      view.y = y;
      view.angle = angle;
      view.navPhase = navPhase;
      lightViews.push(view);
    }

    if (pickCount < MAX_PICK) {
      pickX[pickCount] = x;
      pickY[pickCount] = y;
      pickR[pickCount] = Math.min(info.w, info.h) * 0.5;
      pickRef[pickCount] = ref;
      pickCount++;
    }
    stats.drawn++;
  },

  /** Koniec klatki: dysze, lampy, wieże; modele — partie (syncShipModels3D albo rysunek samodzielny w demach). */
  end() {
    if (!frame.active) return;
    frame.active = false;
    for (let i = pickCount; i < MAX_PICK && pickRef[i] !== null; i++) pickRef[i] = null;
    flushEngines(this.engineEntities);
    trimLightViews();
    if ((frameNo & 255) === 0) pruneProxyCores();
    stats.lights = lightViews.length;
    stats.nozzles3D = nzCount;
    stats.turretProxies = ProxyTurretFrame.count;
    stats.shadows = shadowFrame.count;
    // Dema bez syncShipModels3D: partie modeli z tej klatki rysuje moduł modeli sam (shipModels3DGame.js).
    if (ProxyModelFrame.drawStandalone) ProxyModelFrame.drawStandalone(frame.zoom);
    const ms = performance.now() - frame.t0;
    stats.lastMs = ms;
    stats.cpuMs = stats.cpuMs > 0 ? stats.cpuMs * 0.9 + ms * 0.1 : ms;
  },

  /**
   * Cała klatka: encje bańki (np. getActorList) z interpolacją alpha.
   * Wołać PRZED Core3D.render, z kamerą tej klatki.
   */
  update(actors, alpha = 1, camera = Core3D.activeCam1, options = {}) {
    if (!Core3D.isInitialized) {
      this.engineEntities.length = 0;
      lightViews.length = 0;
      nzCount = 0;
      ProxyTurretFrame.count = 0;
      ProxyModelFrame.count = 0;
      shadowFrame.count = 0;
      return;
    }
    this.begin(camera, options);
    if (actors) {
      for (let i = 0; i < actors.length; i++) this.pushActor(actors[i], alpha);
    }
    this.end();
  },

  /**
   * Cała klatka z listy rekordów encji (pierwsze `count`, poza już w chwili klatki — alpha 1): bańka ruchu
   * v2 w grze (E6) — tryb `off` w index.html i worker renderu z bloku `traffic`. Dysze proxy dopisuje do
   * `entities` (lista kadłubów updateHexShips3D). Pusta lista po pustej klatce nic nie robi.
   */
  drawList(camera, list, count, entities = null) {
    if (!Core3D.isInitialized || (!(count > 0) && !stats.drawn)) {
      this.engineEntities.length = 0;
      lightViews.length = 0;
      nzCount = 0;
      ProxyTurretFrame.count = 0;
      ProxyModelFrame.count = 0;
      shadowFrame.count = 0;
      return;
    }
    this.begin(camera);
    for (let i = 0; i < count; i++) this.pushActor(list[i], 1);
    this.end();
    if (entities) {
      const engines = this.engineEntities;
      for (let i = 0; i < engines.length; i++) entities.push(engines[i]);
    }
  },

  /**
   * Proxy pod punktem świata gry z ostatniej klatki (najbliższy środek w promieniu
   * połowy krótszego boku + pad) — obiekt podany przy push (encja bańki) albo null.
   */
  pickAt(worldX, worldY, pad = 0) {
    let best = null;
    let bestD = Infinity;
    for (let i = 0; i < pickCount; i++) {
      const dx = pickX[i] - worldX;
      const dy = pickY[i] - worldY;
      const d2 = dx * dx + dy * dy;
      const r = pickR[i] + pad;
      if (d2 <= r * r && d2 < bestD) {
        bestD = d2;
        best = pickRef[i];
      }
    }
    return best;
  },

  /** Wymiary proxy klasy/kadłuba { w, h, hullId } — te same co kadłub pełnego NPC. */
  getHullSize(hullOrClass) {
    const info = hullInfoFor(hullOrClass);
    return info ? { w: info.w, h: info.h, hullId: info.hullId } : null;
  },

  getStats() {
    return stats;
  },

  dispose() {
    lightViews.length = 0;
    lightViewPool.length = 0;
    turretGroups.clear();
    modelRecs.clear();
    ProxyTurretFrame.count = 0;
    ProxyModelFrame.count = 0;
    shadowFrame.count = 0;
    hullInfos.clear();
    engineRecords.clear();
    this.engineEntities.length = 0;
    pickRef.fill(null);
    pickCount = 0;
  }
};
