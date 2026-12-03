// src/3d/shipProxyBatch3D.js
//
// Statki-proxy z bańki ruchu v2 (docs/PLAN-ruch-v2-w-grze.md § 3.1, zadanie Z4):
// lekki render kadłubów POZA npcs[] — bez kadłuba belkowego, fizyki i AI.
//
//  - Jedna siatka (Mesh + InstancedBufferGeometry) na teksturę kadłuba (sprite z src/data/trafficHulls.js),
//    warstwa 0, pass ortho jak kadłuby (renderOrder 10). Z resolverem obrazków gry tekstura i mapy to
//    TE SAME obiekty, co kadłub pełnego NPC z tego obrazka (licznik referencji, hexShips3D); bez resolvera
//    (gra go dziś nie podaje, worker renderu) moduł ładuje obrazki sam. Pusty rodzaj: visible = false
//    (zero draw calli), dłużej nieużywany odpina się od sceny (obchód grafu).
//  - Precyzja float32 (AGENTS.md): początek przy kamerze w mesh.position
//    (sceneOriginNearCamera, wzór Bridge3D._setOrigin), instancje względem niego
//    liczone w double, węzeł modelViewMatrix three (highPrecision).
//  - Materiał w TSL (shipProxyBatch3D.tsl.js): graf raz na moduł, rodzaj = lekki
//    ShipProxyNodeMaterial z teksturami w `uniforms` (sprite, mapa powierzchni, kształt lakieru).
//  - WYGLĄD PEŁNEGO KADŁUBA (E17, zgłoszenie „statki w doku szare, jakby nieżywe; dopiero z bliska się
//    wybudzają” — to był awans do NPC): fragment skóry belek (hullProxyFragmentNode z hexShips3D.tsl.js) —
//    oświetlenie v2 z mapą powierzchni (normalne paneli, AO, samocień, niebo), lakier (odbicie kosmosu,
//    odblask słońca, strefy dysz), glow, maska słońca i mrok pola, ośrodek pasa; WŁASNE LAMPY statku na
//    blasze (slot HullLightStore rodzaju) i billboardy lamp pozycyjnych (ShipLights3D — widoki lamp
//    do updateHexShips3D). Wygląd rodzaju: acquireProxyHullLook (hexShips3D.js) — mapy mniejsze niż NPC.
//    Bez mapy ran, świateł efektów, maskowania, warpa, żaru, cienia SDF, mostka, rdzenia, wież i modeli
//    dysz SIDE — to ma dopiero NPC po awansie (docs/E17-grafika-ruchu.md).
//  - Poza interpolowana między krokami bańki: prev + (bieżąca − prev) · alpha
//    (jak actorRenderPose w materializedFlight.js).
//  - Dysze MAIN: widok encji na proxy (`engineEntities`) z `visual.mainThrusters`
//    i `visual.engineFx` — EngineVfxSystem rysuje je z pul MAIN jak dysze NPC.
//    Z budżetem (pula strug jest wspólna dla całej floty) i bez plazmy warpa.
//
// Kolejność w klatce (Z13, index.html → render, PRZED Core3D.render):
//   ShipProxyBatch3D.update(getActorList(bańka), alpha, cam);
//   encjeHex.push(...ShipProxyBatch3D.engineEntities);   // → updateHexShips3D
// Obrazki: setImageResolver((hullId, url) => loadHullSprite(url)?.image) — wspólny
// cache obrazków z index.html. Klik na proxy: pickAt(x, y) → awans do NPC.
// Instancja = PROXY_INSTANCE_STRIDE (20) liczb w buforze z przeplotem (`kind.buffer`, układ w shipProxyBatch3D.tsl.js):
// [0..1] oś x × szerokość, [4..5] oś y × wysokość, [8..11] (cos, sin, krycie, skóra luku),
// [12..13] środek względem początku, [14] lampy w shaderze, [15] odblask lakieru, [16..18] slot lamp, strefy, lakier.

import * as THREE from 'three/webgpu';
import { Core3D } from './core3d.js';
import { sceneOriginNearCamera } from './sceneOrigin.js';
import { zbierzZakres } from './zakresyWysylki.js';
import { PROXY_SHARED, PROXY_INSTANCE_STRIDE, ShipProxyNodeMaterial, createProxyGeometry } from './shipProxyBatch3D.tsl.js';
import {
  acquireProxyHullLook, refreshProxyHullLook, releaseProxyHullLook, hullLacquerGlintAt, setProxyLightViews, setProxyNozzleSource,
  setProxyShadowSource, PROXY_LIGHT_SHADER_MIN_PX
} from './hexShips3D.js';
import { TRAFFIC_HULLS, resolveTrafficHullId, trafficHullRenderSize } from '../data/trafficHulls.js';
import { SHIP_EDITOR_DEFAULTS } from '../data/hardpointEditorDefaults.js';
import { buildEntityEngineFx } from '../data/engineFx.js';
import { navPhaseFromId } from '../data/shipNavLights.js';
import { RenderWorld } from '../render/renderWorld.js';
import { loadImageBitmap, createCanvas2D } from './canvas2d.js';
import { WARIANT_INSTANCJI } from './rozgrzewka.js';
import { cameraRoll, cameraTilt, rolledHalfExtents } from './viewRoll.js';
import { RoofCover } from './roofCover.js';
import { buildSideThrusters } from '../data/editorEngines.js';
import { SideNozzleFrame, SIDE_NOZZLE_RADIUS } from './sideNozzleFrame.js';
import { getEngineVfxScaleForHullId } from './engineVfxScale.js';
import { createFramedReactorCore, setFramedReactorCoreSource } from './reactor3D.js';
import { Bridge3D } from './bridge3D.js';
import { ProxyTurretFrame } from './proxyTurretFrame.js';
import { TRAFFIC_PROXY_TURRETS } from '../data/trafficProxyTurrets.js';
import { REACTOR_CORE_COLORS, reactorModelParams, trafficCoreMarker } from '../data/reactorCores.js';
// Modele 3D z Blendera na proxy (2026-12-03): rama kadłuba jak NPC po awansie (piraci → kadłub TN tej klasy), rejestr
// modeli i ich stan, lista klatki dla partii modeli (shipModels3DGame.js).
import { npcHullFrame } from '../data/ships.js';
import { trafficHullIsPirate } from '../data/trafficHullModels.js';
import { SHIP_GLB_MODELS, shipGlbState } from './ships3d/ships/shipGlb.js';
import { ProxyModelFrame } from './proxyModelFrame.js';

const _rollHalf = { hw: 0, hh: 0 };

const INITIAL_CAPACITY = 32;
const MAX_CAPACITY = 1024;
const MAX_PICK = 2048;
// Poniżej tylu pikseli (dłuższy bok) kadłub nie ma sensu — sub-pikselowy kwad miga.
const MIN_DRAW_PX = 0.75;
const DRAW_MARGIN_PX = 96;
// Rodzaj bez instancji tyle klatek → odpięty od sceny (updateMatrixWorld chodzi
// po wszystkich dzieciach, także niewidocznych).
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

// Wspólne węzły uniformów (grupa renderu) — jeden zapis na klatkę dla wszystkich rodzajów.
const lightUniforms = PROXY_SHARED;

let quadGeometry = null;
const kinds = new Map();          // url sprite'a → rodzaj (mesh + tekstura)
const kindList = [];
const hullInfos = new Map();      // unitClass / hullId → dane kadłuba
const ownImages = new Map();      // url → ImageBitmap | null (w drodze) — gdy gra nie podała resolvera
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

// Obudowy rdzeni reaktora proxy (E17b): rdzeń z własną ramą na encję (klucz = numer kursu — stały między klatkami:
// ziarno i fazy plazmy w rekordzie reactor3D), lista tej klatki dla modelu reaktora (setFramedReactorCoreSource —
// sync rysuje je po rdzeniach gry, z tym samym cullingiem kadru i progiem minPx co u NPC). Barwa i rodzaj modelu
// jak u NPC po awansie (reactorColorFor: piraci po frakcji albo kadłubie; rodzaj z markera, bez niego z kadłuba).
const proxyCores = new Map();
const proxyCoreList = [];
setFramedReactorCoreSource(() => proxyCoreList);

// Marker rdzenia kadłuba w j. świata od środka sprite'a (y w dół, jak NPC: reactorCoreFrame z pozą renderu).
function coreMarkerFor(info) {
  if (info.core !== undefined) return info.core;
  const m = trafficCoreMarker(info.hullId);
  const sx = info.w / info.def.png[0];
  const sy = info.h / info.def.png[1];
  const uniform = (sx + sy) * 0.5;
  info.core = m ? {
    ox: (Number(m.x) || 0) * sx,
    oy: (Number(m.y) || 0) * sy,
    R: (Number(m.r) || 0) * uniform,
    // siatka belek NPC: 15 j. na komórkę (HULL_BODY_CONFIG.cellPx przy 1 px = 1 j.) — tylko maska sektorów
    cs: 15,
    params: reactorModelParams(m, uniform)
  } : null;
  if (info.core && !(info.core.R > 0)) info.core = null;
  return info.core;
}

function considerCore(key, info, x, y, angle, opacity, pirate) {
  // proxy z modelem: obudowa rdzenia schowana jak u NPC z modelem (reactorModelVisibility gry)
  if (!(opacity > 0.01) || frame.model) return;
  const cm = coreMarkerFor(info);
  if (!cm) return;
  let core = proxyCores.get(key);
  if (!core || core.__hullId !== info.hullId) {
    const p = cm.params;
    // rodzaj modelu: z markera; rdzeń z automatu — jak resolveReactorKind u NPC (piraci po kadłubie albo frakcji)
    const kind = p?.kind || (pirate || info.hullId.includes('pirate') ? 'pirate' : 'terran');
    core = createFramedReactorCore({
      uid: `proxy:${key}`,
      model: { housingR: p?.housingR || 0, housing: p ? p.housing : true, kind, tier: p?.tier || null },
      color: pirate ? REACTOR_CORE_COLORS.pirate : REACTOR_CORE_COLORS.terran,
      gridR: cm.R
    });
    core.__hullId = info.hullId;
    proxyCores.set(key, core);
  }
  core.__seen = frameNo;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const f = core.frame;
  f.x = x + c * cm.ox - s * cm.oy;
  f.y = y + s * cm.ox + c * cm.oy;
  f.axX = c * cm.R; f.axY = s * cm.R;
  f.ayX = -s * cm.R; f.ayY = c * cm.R;
  f.R = cm.R;
  f.cs = cm.cs;
  proxyCoreList.push(core);
}

// Mostki proxy (E17b): widoki tej klatki dla Bridge3D.drawProxyBridges (na końcu klatki proxy — Bridge3D.update idzie
// wcześniej); model w strefie kadłuba ruchu jak u NPC po awansie, rekord na kadłub w bridge3D.js.
const bridgeViews = [];
let bridgeViewCount = 0;

function considerBridge(info, x, y, angle) {
  let v = bridgeViews[bridgeViewCount];
  if (!v) {
    v = { hullId: '', x: 0, y: 0, angle: 0, w: 0, h: 0, pngW: 0, pngH: 0, isTrafficProxy: true };
    bridgeViews[bridgeViewCount] = v;
  }
  bridgeViewCount++;
  v.hullId = info.hullId;
  v.x = x;
  v.y = y;
  v.angle = angle;
  v.w = info.w;
  v.h = info.h;
  v.pngW = info.def.png[0];
  v.pngH = info.def.png[1];
}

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
    const view = { x: 0, y: 0, angle: 0, isTrafficProxy: true };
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
  // Proxy z modelem: cień ramy kadłuba NPC (pirat — sprite kadłuba TN tej klasy, jak NPC po awansie); obraz bez rodzaju
  // sprite'a (rodzaju z teksturą i mapami model nie potrzebuje).
  const mid = modelIdFor(info);
  if (mid && mid !== info.hullId) info = hullInfoFor(mid) || info;
  const size = Math.max(info.w, info.h);
  if (size < SHADOW_MIN_SIZE) return;
  const image = info.kind ? info.kind.image : spriteImageFor(info);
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
// A/B: `?proxyModele=0` (strona i worker — adres strony) albo ShipProxyBatch3D.setModelsEnabled(false) — dawne sprite'y.
// AGENT: tymczasowo false (2026-12-03, ruch cywilny 3D w toku) — rysownik partii modeli (syncProxyModels w
// shipModels3DGame.js) wchodzi osobno; bez niego rekordy ProxyModelFrame nikt nie rysuje.
let modelsOn = false;
try {
  const q = RenderWorld.pageSearch ? new URLSearchParams(RenderWorld.pageSearch) : null;
  if (q && q.get('proxyModele') === '0') modelsOn = false;
} catch (e) { /* bez adresu */ }

// Model kadłuba: wpis rejestru pod id kadłuba ruchu (kadłuby cywilne i okręty spoza floty — src/data/trafficHullModels.js,
// model już ułożony na sprite'cie kadłuba) albo pod ramą NPC (okręty TN; piraci → kadłub TN tej klasy).
function modelIdFor(info) {
  if (!modelsOn) return null;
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
  for (const [key, core] of proxyCores) if (frameNo - core.__seen > IDLE_DETACH_FRAMES) proxyCores.delete(key);
  for (const [key, g] of turretGroups) if (frameNo - g.seen > IDLE_DETACH_FRAMES) turretGroups.delete(key);
  for (const [key, r] of modelRecs) if (frameNo - r.seen > IDLE_DETACH_FRAMES) modelRecs.delete(key);
}
let imageResolver = null;
let engineLayoutResolver = null;
/** (ref encji) → { x: u0, y: v0, z: u1, w: v1 } otwartego luku w uv sprite'a albo null (E12, przeładunek). */
let bayCutResolver = null;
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
  // model z Blendera proxy w trakcie (_draw → considerCore / considerTurrets / considerEngines tego samego proxy) albo null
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
  waitingImage: 0,
  kinds: 0,
  drawCalls: 0,
  engines: 0,
  nozzles: 0,
  lights: 0,
  lightsDropped: 0,
  nozzles3D: 0,
  cores: 0,
  bridges: 0,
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

// Obraz przez fetch + createImageBitmap (canvas2d.js) — działa na stronie i w workerze renderu (bez DOM).
// Do czasu wczytania rodzaj czeka (stats.waitingImage), błąd zostawia rodzaj pusty z jednym ostrzeżeniem.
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
    kind: null,
    engine: undefined
  } : null;
  hullInfos.set(key, info);
  return info;
}

// Obraz sprite'a bez rodzaju (cień proxy z modelem): resolver gry albo własne wczytanie, null — jeszcze w drodze.
function spriteImageFor(info) {
  const img = imageResolver ? imageResolver(info.hullId, info.url) : defaultImage(info.url);
  return imageReady(img) ? img : null;
}

function resolveKind(info) {
  if (info.kind) return info.kind;
  let kind = kinds.get(info.url);
  if (!kind) {
    const img = imageResolver ? imageResolver(info.hullId, info.url) : defaultImage(info.url);
    if (!imageReady(img)) return null;
    kind = createKind(info.url, img, info);
    if (!kind) return null;
  }
  info.kind = kind;
  return kind;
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

// Wygląd rodzaju (acquireProxyHullLook): widok lamp (szablon — także dla billboardów), siatka, dysze stref lakieru.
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

// ---------------------------------------------------------------- rodzaje

function ensureQuad() {
  if (!quadGeometry) quadGeometry = new THREE.PlaneGeometry(1, 1);
  return quadGeometry;
}

// Mesh + InstancedBufferGeometry, nie InstancedMesh: uuid InstancedMesh wchodzi do klucza
// programu (osobny NodeBuilder na rodzaj). Bez DynamicDrawUsage — wysyłka zakresem (commitMatrices).
function makeMesh(kind, capacity) {
  const { geometry, buffer } = createProxyGeometry(ensureQuad(), capacity);
  const mesh = new THREE.Mesh(geometry, kind.material);
  mesh.visible = false;
  mesh.frustumCulled = false;
  mesh.renderOrder = 10;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.name = `shipProxy:${kind.url.split('/').pop()}`;
  mesh.userData.shipProxyBuffer = buffer;
  kind.buffer = buffer;
  return mesh;
}

function createKind(url, image, info) {
  if (!Core3D.isInitialized || !Core3D.scene) return null;
  const look = acquireProxyHullLook(image, lookSpecFor(info));
  const material = new ShipProxyNodeMaterial(look.uniforms);
  const kind = {
    url,
    image,
    look,
    material,
    mesh: null,
    buffer: null,
    capacity: INITIAL_CAPACITY,
    count: 0,
    attached: false,
    lastUsed: frameNo,
  };
  kind.mesh = makeMesh(kind, kind.capacity);
  kinds.set(url, kind);
  kindList.push(kind);
  prewarmKind(kind);
  return kind;
}

// Pipeline passa ortho w tle (compileAsync). Rodzaje dzielą graf i klucz programu, więc
// kompiluje się raz; bez tego pierwszy rysunek tworzyłby pipeline synchronicznie.
// compileAsync pomija niewidoczne — widoczność tylko na czas (synchronicznej) projekcji.
function prewarmKind(kind) {
  if (!Core3D.gpuReady || typeof Core3D.prewarmPass !== 'function') return;
  const mesh = kind.mesh;
  const wasVisible = mesh.visible;
  mesh.visible = true;
  try {
    Core3D.prewarmPass(mesh, 0);
  } finally {
    mesh.visible = wasVisible;
  }
}

// Rozgrzewka (E6): rodzaje dzielą graf i klucz programu, więc jedna siatka z teksturą zastępczą tego samego
// rodzaju (createManagedTexture z obrazu — jak sprite) kompiluje pipeline passa ortho dla wszystkich kadłubów
// na ekranie ładowania. Bez niej pierwszy statek ruchu w kadrze czekał na prewarmKind w trakcie gry.
let warmKind = null;
function warmupMeshes() {
  if (!Core3D.isInitialized || !Core3D.scene) return null;
  if (!warmKind) {
    const canvas = createCanvas2D(4, 4);
    const ctx = canvas.getContext('2d');
    if (ctx) { ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, 4, 4); }
    const look = acquireProxyHullLook(canvas, null);
    warmKind = { url: 'rozgrzewka', image: canvas, look, material: new ShipProxyNodeMaterial(look.uniforms), mesh: null, buffer: null };
    warmKind.mesh = makeMesh(warmKind, 2);
  }
  return [warmKind.mesh];
}
Core3D.warmup?.add?.({ name: 'proxy statków ruchu', objects: warmupMeshes, phase: 'loading', variant: WARIANT_INSTANCJI });

// Pełny rodzaj: nowa siatka ×2 (rzadko — pojemność zostaje na zawsze).
function growKind(kind) {
  if (kind.capacity >= MAX_CAPACITY) return false;
  const capacity = Math.min(MAX_CAPACITY, kind.capacity * 2);
  const old = kind.mesh;
  const oldBuffer = kind.buffer;
  const mesh = makeMesh(kind, capacity);
  kind.buffer.array.set(oldBuffer.array.subarray(0, kind.count * PROXY_INSTANCE_STRIDE));
  if (old.parent) {
    old.parent.remove(old);
    Core3D.scene.add(mesh);
  }
  old.geometry.dispose();
  kind.mesh = mesh;
  kind.capacity = capacity;
  return true;
}

function commitMatrices(kind) {
  // Zakres zbierany (zakresyWysylki.js): siatka nierysowana w tej klatce nie zgubi zmiany.
  zbierzZakres(kind.buffer, 0, kind.count * PROXY_INSTANCE_STRIDE);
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
  /** Rdzenie reaktora proxy tej klatki (rdzenie z własną ramą — reactor3D czyta je przez źródło; testy, narzędzia). */
  reactorCores: proxyCoreList,
  stats,

  /**
   * `(hullId, url) → obraz | null` — skąd brać obrazki kadłubów. Gra podaje swój
   * cache (loadHullSprite w index.html), żeby proxy i pełny NPC miały jeden obraz,
   * a więc jedną teksturę. Bez resolvera moduł ładuje obrazki sam. Ustawić przed
   * pierwszym update — rodzaj zapamiętuje obraz, z którym powstał.
   */
  /**
   * Otwarte luki ładowni (E12, przeładunek w bańce — src/3d/cargo/portCargo3D.js): fn(ref encji) →
   * prostokąt otworu w uv sprite'a (x u0, y v0, z u1, w v1, skin — skóra w otworze 0…1 przy domykaniu wrót) albo null —
   * skóra proxy ma tam dziurę.
   */
  setBayCutResolver(fn) {
    bayCutResolver = typeof fn === 'function' ? fn : null;
  },

  /** A/B: false — proxy kadłubów z modelem z Blendera rysują się dawnym sprite'em (true — modelem, domyślnie). */
  setModelsEnabled(on) {
    modelsOn = on !== false;
    return modelsOn;
  },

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

    for (let k = 0; k < kindList.length; k++) kindList[k].count = 0;
    pickCount = 0;
    engineCandCount = 0;
    stats.pushed = 0;
    stats.drawn = 0;
    stats.culled = 0;
    stats.waitingImage = 0;

    const sun = options.sun || RenderWorld.sun;
    if (sun && Number.isFinite(Number(sun.x)) && Number.isFinite(Number(sun.y))) {
      lightUniforms.uSunRel.value.set(Number(sun.x) - origin.x, -Number(sun.y) - origin.y);
      lightUniforms.uHasSun.value = 1;
    } else {
      lightUniforms.uHasSun.value = 0;
    }
    // Strojenie światła i lakieru — wspólne węzły kadłubów (HULL_SHARED, HullLighting, HullLacquer: updateHexShips3D).
    frame.zoomPx = frame.zoom * (Core3D.pixelRatio || 1);
    // szerokość dysz SIDE z tunera efektów (jak EngineVfxSystem: VFX_TUNE.sideW)
    frame.sideWidthMul = Math.max(0.05, Number(RenderWorld.vfxTune?.sideW) || 1);
    lightViews.length = 0;
    nzCount = 0;
    nzOwners = 0;
    proxyCoreList.length = 0;
    bridgeViewCount = 0;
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
    considerCore(actor.courseId ?? actor, info, x, y, angle, actor.proxyOpacity ?? 1, actor.pirate === true);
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
    considerCore(key, info, x, y, angle || 0, opts?.opacity ?? 1, opts?.pirate === true);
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
    // Model z Blendera (rama TN kadłuba, plik gotowy): rekord partii modeli zamiast kwadu ze sprite'em. Model jest
    // nieprzezroczysty — proxy w zaniku (krycie < 0,5) znika w całości.
    const modelId = modelIdFor(info);
    if (modelId) return this._drawModel(info, modelId, x, y, angle, opacity, ref, pirate);
    // AGENT: rysunek ze sprite'a (niżej) — tylko do czasu, aż każdy kadłub ruchu ma model (ruch cywilny 3D, 2026-12-03).
    const kind = resolveKind(info);
    if (!kind) {
      stats.waitingImage++;
      return false;
    }
    if (kind.count >= kind.capacity && !growKind(kind)) return false;

    const n = kind.count++;
    kind.lastUsed = frameNo;
    // Układ sceny: (x, −y), obrót −kąt (jak mesh kadłuba), środek względem początku.
    const c = Math.cos(-angle);
    const s = Math.sin(-angle);
    const w = info.w;
    const h = info.h;
    const M = kind.buffer.array;
    const o = n * PROXY_INSTANCE_STRIDE;
    // Luk ładowni otwarty (E12): prostokąt uv otworu z resolvera przeładunku (portCargo3D) — albo pusty.
    const cut = bayCutResolver ? bayCutResolver(ref) : null;
    // Promień kadłuba na ekranie (px bufora): lampy na blasze od PROXY_LIGHT_SHADER_MIN_PX i odblask lakieru — jak
    // kadłub NPC (syncEntityLightUniforms, syncEntityLacquer).
    const bodyPx = Math.max(w, h) * 0.5 * frame.zoomPx;
    const look = kind.look;
    M[o] = c * w; M[o + 1] = s * w; M[o + 2] = cut ? cut.x : 0; M[o + 3] = cut ? cut.y : 0;
    M[o + 4] = -s * h; M[o + 5] = c * h; M[o + 6] = cut ? cut.z : 0; M[o + 7] = cut ? cut.w : 0;
    M[o + 8] = c; M[o + 9] = s; M[o + 10] = opacity; M[o + 11] = cut ? (cut.skin || 0) : 0;
    M[o + 12] = x - origin.x; M[o + 13] = -y - origin.y;
    M[o + 14] = bodyPx >= PROXY_LIGHT_SHADER_MIN_PX ? look.lightCount : 0;
    M[o + 15] = hullLacquerGlintAt(bodyPx);
    // Faza migania okrętu (slot lamp jest wspólny dla rodzaju): z kursu encji, bez alokacji napisu.
    const navPhase = navPhaseFromId(typeof ref === 'object' && ref !== null ? (ref.courseId ?? ref.id) : ref);
    M[o + 16] = look.lightBase; M[o + 17] = look.zoneCount; M[o + 18] = 1; M[o + 19] = navPhase;

    // Modele dysz SIDE i mostek (E17b) — od progów rysowników jak u NPC.
    if (opacity > 0.01) {
      considerNozzles(info, x, y, angle);
      considerBridge(info, x, y, angle);
    }

    this._lightsAndPick(info, look.lightView, x, y, angle, opacity, ref, navPhase);
    return true;
  },

  // Proxy z modelem z Blendera: rekord listy klatki modeli (partie — shipModels3DGame.js), dysze SIDE, lampy pozycyjne
  // (billboardy jak u NPC z modelem), pick. Bez mostka (nadbudówka w modelu — jak NPC z modelem).
  _drawModel(info, modelId, x, y, angle, opacity, ref, pirate) {
    if (!(opacity >= 0.5)) return false;
    frame.model = modelId;
    const obj = typeof ref === 'object' && ref !== null;
    considerModel(obj ? (ref.courseId ?? ref) : ref, info, modelId, x, y, angle, pirate, obj && ref.empty === true);
    considerNozzles(info, x, y, angle);
    const navPhase = navPhaseFromId(typeof ref === 'object' && ref !== null ? (ref.courseId ?? ref.id) : ref);
    // widok lamp jak rodzaj sprite'a (lookSpecFor) — bez tekstury: blok lamp edytora kadłuba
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

  /** Koniec klatki: zakresy buforów, widoczność rodzajów, dysze. */
  end() {
    if (!frame.active) return;
    frame.active = false;
    let drawCalls = 0;
    let live = 0;
    for (let k = 0; k < kindList.length; k++) {
      const kind = kindList[k];
      const mesh = kind.mesh;
      if (kind.count > 0) {
        refreshProxyHullLook(kind.look);
        if (!kind.attached) {
          Core3D.scene.add(mesh);
          kind.attached = true;
        }
        mesh.position.set(origin.x, origin.y, 0);
        mesh.geometry.instanceCount = kind.count;
        commitMatrices(kind);
        if (!mesh.visible) mesh.visible = true;
        drawCalls++;
      } else {
        mesh.geometry.instanceCount = 0;
        if (mesh.visible) mesh.visible = false;
        if (kind.attached && frameNo - kind.lastUsed > IDLE_DETACH_FRAMES) {
          Core3D.scene.remove(mesh);
          kind.attached = false;
        }
      }
      if (kind.attached) live++;
    }
    for (let i = pickCount; i < MAX_PICK && pickRef[i] !== null; i++) pickRef[i] = null;
    flushEngines(this.engineEntities);
    trimLightViews();
    if (bridgeViewCount > 0) Bridge3D.drawProxyBridges(bridgeViews, bridgeViewCount);
    if ((frameNo & 255) === 0) pruneProxyCores();
    stats.lights = lightViews.length;
    stats.nozzles3D = nzCount;
    stats.cores = proxyCoreList.length;
    stats.bridges = bridgeViewCount;
    stats.turretProxies = ProxyTurretFrame.count;
    stats.shadows = shadowFrame.count;
    stats.kinds = live;
    stats.drawCalls = drawCalls;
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
      proxyCoreList.length = 0;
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
      proxyCoreList.length = 0;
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
    for (const kind of kindList) {
      if (kind.mesh.parent) kind.mesh.parent.remove(kind.mesh);
      kind.mesh.geometry.dispose();
      kind.material.dispose();
      releaseProxyHullLook(kind.look);
    }
    lightViews.length = 0;
    lightViewPool.length = 0;
    proxyCoreList.length = 0;
    proxyCores.clear();
    turretGroups.clear();
    modelRecs.clear();
    ProxyTurretFrame.count = 0;
    ProxyModelFrame.count = 0;
    shadowFrame.count = 0;
    kindList.length = 0;
    kinds.clear();
    hullInfos.clear();
    engineRecords.clear();
    this.engineEntities.length = 0;
    pickRef.fill(null);
    pickCount = 0;
    if (quadGeometry) {
      quadGeometry.dispose();
      quadGeometry = null;
    }
  }
};
