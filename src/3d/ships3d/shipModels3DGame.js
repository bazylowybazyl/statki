// ============================================================
// Modele 3D okrętów i broni w grze 2D — od 2026-12-02 statki ZAWSZE 3D (decyzja użytkownika: „przechodzimy tylko
// na 3D”; dawna opcja nowej gry „Statki 2D / 3D” usunięta), bronie zawsze 3D (B3D, 2026-10-15). Rozgrywka bez
// zmian — model to tylko wygląd. Modele Terra Novy z Blendera (GLB, ships/shipGlb.js) zastępują dawne w rejestrze.
//
//  • Statki 3D: encja z modelem w rejestrze (ships/ships3D.js) i kadłubem na belkach (HullBodies, sprite)
//    rysuje się bryłą 3D zamiast skóry sprite'a (hexShips3D ją pomija — setBeamSkinSuppressor). Bryła jest
//    skórą FFD na węzłach kadłuba 2D (hullSkin3D.js): wgniecenia, dziury, rozpad i wraki jak na sprite'cie.
//    Wraki i odłamy dziedziczą model rodu (hull.dmgKey).
//  • Bronie 3D (zawsze): wieże 3D (weapons/weapons3D.js) w miejscach wieżyczek gry z rekordów Turret2D tej
//    klatki (kurs lufy, odrzut) — na modelu i na sprite'cie; kanwa wieżyczek nie rysuje (Turret2D to tylko
//    źródło rekordów). Rysunek w PARTIACH (turretBatch3D.js): jeden na rodzinę broni dla
//    wszystkich wież w kadrze — tu tylko stan wieży (pochylenie, wirnik, wylot) i jej rekord instancji.
//  • Dysze SIDE 3D (2026-10-07, każdy wariant wyglądu — sprite'y nie mają namalowanych dysz manewrowych): model
//    thrusters/sideThruster3D.js w markerze dyszy, dzwon za kierunkiem wydechu, farba frakcji kadłuba; pozycje,
//    kąty, ciąg i żar z listy SideNozzleFrame (pisze EngineVfxSystem w updateHexShips3D tej klatki), jedna partia
//    (thrusterBatch3D.js). Na modelu 3D oś dzwonu w połowie burty (skrzynki RCS kadłuba — wyłączone: rcs: false).
//
// Poza jak skóra sprite'a (hexShips3D): korzeń = początek ciała (pozycja renderu encji − R·kotwica lokalna),
// kąt θ = −(kąt + obrót sprite'a); grupa modelu w środku sprite'a (latticeMin + anchorD) ze skalą sprite'a.
// Kamera statków jest ortho z góry — głębię modeli pisze modelSlabDepth.js (cienka warstwa tam, gdzie
// leżała skóra sprite'a: pod pociskami, efektami i sprite'ami, nad skałami pasa). Dysze, światła pozycyjne,
// tarcze, mapa ran i efekty zostają z gry 2D.
// ============================================================
import * as THREE from 'three/webgpu';
import { loadImageBitmap } from '../canvas2d.js';
import { RenderWorld } from '../../render/renderWorld.js';
import { cameraTilt } from '../viewRoll.js';
import { ModelHeight } from '../modelHeight.js';
import { Fn, float, vec3, mix, normalize, positionLocal, max, dot, exp, pow, attribute, uniform, select, uv } from 'three/tsl';
import { navBlinkNode } from '../tsl/navBlink.js';
import { navBlinkCode, navPhaseOf } from '../../data/shipNavLights.js';
import { teksturaObiektu, teksturaZastepcza } from '../tsl/teksturaObiektu.js';
import { FLEET3D_PALETTES } from './ships/fleetHulls3D.js';
import { Core3D } from '../core3d.js';
import { buildShip3D, SHIP3D_MODELS } from './ships/ships3D.js';
import { WEAPON3D_FAMILY, weapon3DScale } from './weapons/weapons3D.js';
import { createShipMaterial, createDeckTexture, createDeckNormalTexture } from './shipMaterials3D.tsl.js';
import {
  hullSkinLattice, buildHullSkinGeometry, makeHullSkinMaterial, makeHullCutMaterial, ensureHullSkinSlot, releaseHullSkinSlot,
  writeHullSkinField, makeHullInteriorMaterial, makeHullSectionMaterial, hullContainTexture
} from './hullSkin3D.js';
// Wnętrze ran (2026-12-08): tylne ściany poszycia (wariant „ciemne”), ściany przekroju po konturze pola komórek z wypieczonego
// wnętrza modelu (wariant „przekrój”), rana od broni jako kula (rejestr wysokości ran po stronie renderu).
import { buildCutWalls, createCutWallBuffers } from './hullCutWalls.js';
import { loadShipInteriors, shipInteriorVolume, shipInteriorTexture, interiorVolumeRect } from './hullInterior3D.js';
import { HullWoundHeights } from '../hullWoundHeights.js';
import {
  applyModelSlabDepth, setSlab, setModelSlabDepthOn, SLAB_HULL, SLAB_HULL_UNDER, SLAB_HULL_OVER, SLAB_TURRET_ON_MODEL, SLAB_TURRET_ON_SPRITE,
  SLAB_NOZZLE_ON_MODEL, SLAB_NOZZLE_ON_SPRITE
} from './modelSlabDepth.js';
import { applySunShadowToBuiltinMaterial } from '../sunShadowMask.js';
// Światło modeli „bliżej Cycles” (2026-12-03): proporcja klucz / wypełnienie, niebo odbić, cień własny z mapy wysokości.
import {
  applyShipLighting, hullSelfShadowNode, HULL_SELF_SHADOW, hullHeightTexture, setShipSunSource, shipEnvColorNode, setShipLightLook, shipLightLook,
  SHIP_ENV_SKY
} from './shipLight3D.tsl.js';
import { HullBodies, hullSpriteRotation } from '../../game/hullBodies.js';
import { HullDamageMap } from '../hullDamageMap.js';
import { sceneOriginNearCamera } from '../sceneOrigin.js';
import { MASTER_WEAPONS } from '../../data/weapons.js';
import { entityCloakVisAt } from '../../game/cloakLook.js';
import {
  TurretBatchSet, createTurretBatchMaterial, buildTurretFamilyArrays, turretInstanceScratch,
  turretBatchWarmHolder
} from './turretBatch3D.js';
// Dysze SIDE 3D (wszystkie tryby wyglądu): lista klatki od EngineVfxSystem, jedna partia, farba frakcji kadłuba.
import { SideNozzleFrame } from '../sideNozzleFrame.js';
import { ProxyTurretFrame } from '../proxyTurretFrame.js';
// Modele 3D proxy statków ruchu v2 (2026-12-03): rekordy klatki od ShipProxyBatch3D, partia na model i poziom.
import { ProxyModelFrame } from '../proxyModelFrame.js';
import { ProxyModelBatch, createProxyModelMaterial, proxyModelInstanceScratch, proxyModelWarmHolder } from './proxyModelBatch3D.js';
import { ThrusterBatch, createThrusterBatchMaterial, sideThrusterInstanceScratch, thrusterBatchWarmHolder } from './thrusterBatch3D.js';
import {
  buildSideThrusterArrays, sideThrusterPaletteFor, SIDE_THRUSTER_AXIS_Z, SIDE_THRUSTER_HALF_WIDTH
} from './thrusters/sideThruster3D.js';
import { resolveEntityHullProfileId, getEntityWeaponTier } from '../../data/ships.js';
// Osie dysz MAIN na modelu (2026-12-03, hak NozzleAxis — struga MAIN z dzwonu modelu, nie z płaszczyzny gry).
import { NozzleAxis } from '../nozzleAxis.js';
import { MAIN_NOZZLE_AXES, MAIN_NOZZLE_AXIS_Z_GLB, nearestNozzleAxisZ } from '../../data/mainNozzleAxes.js';
// Modele broni z Blendera (GLB, weapons/weaponGlb.js): pliki idą w tle od importu (menu), gra czeka na nie
// przed ekranem ładowania (prepareShipModels3D) — buildWeapon3D pyta rejestr synchronicznie przy pierwszym użyciu.
import { loadWeaponGlbs, weaponGlbAutoLod, weaponGlbLodFor, weaponGlbFamilies } from './weapons/weaponGlb.js';
import { fighterModelsEnabled, loadFighterModels } from '../fighters/fighterModels.js';
// Modele okrętów z Blendera (GLB, 2026-12-02 — gra ma TYLKO statki 3D): pliki w tle od importu, jak bronie z GLB;
// malowanie per egzemplarz (piraci — czerwone) = paleta na wspólnym grafie (palIndex).
import {
  loadShipGlbs, shipGlbState, shipGlbEnabled, SHIP_GLB_PALETTES, SHIP_GLB_MODELS, shipGlbPaintOf, SHIP_GLB_LODS, shipGlbLodFor, skinEdgeCells,
  shipGlbQuality, SHIP_GEOMETRY_LEVELS, loadShipGlbFull, shipGlbFull, ShipGlbBuilder
} from './ships/shipGlb.js';
// Lampki gotowości przy wieżach (2026-11-11): kod z rekordu wieży (gra — Turret2D, pole `ready`), billboardy CargoLights.
import { TURRET_LAMP, TURRET_LAMP_TUNE, turretLampColor } from '../../data/turretReadyLamp.js';
// Stan zasilania okrętu na modelu (2026-12-04): kanały świateł z SAMEGO stanu i czasu fazy (encja gry albo lustro
// `shipPower { state, t }`) — czysta funkcja, ta sama co w grze i w hexShips3D.
import { shipPowerLook, SHIP_POWER_TUNE, powerAllowsEngines } from '../../game/shipPower.js';
// Żar wnętrz dysz modelu (E_ENGINE — w modelach z Blendera materiał `zar` dzwonów MAIN) za stanem silników okrętu:
// moc strugi z automatu zapłonu (czysta funkcja — ta sama co struga MAIN w engineVfxSystem).
import { enginePlumeScale } from '../../game/engineIgnition.js';
import { CARGO_LIGHT_VIEW, CargoLights } from '../cargo/drones.tsl.js';
import { WARIANT_INSTANCJI } from '../rozgrzewka.js';
import { SHIP_MODEL_LIGHTS, beginShipModelLights, noteShipModelLights, shipModelLightsStats } from './shipModelLights3D.js';

const DEG = Math.PI / 180;

// ---------------------------------------------------------------------------
// Ustawienia (gra: configureShipModels3D przy starcie i po zmianie opcji)
// ---------------------------------------------------------------------------
// Statki ZAWSZE 3D (decyzja użytkownika 2026-12-02: „przechodzimy tylko na 3D”) — opcja „Statki 2D / 3D” usunięta;
// `ships: false` zostaje tylko dla narzędzi (A/B ze skórą sprite'a).
const _cfg = { ships: true, modelIdOf: null, view3D: false };
// Obraz z WYSOKOŚCIĄ w tej klatce: kamery 3D (`view3D`) albo kamera gry pochylona (cam.tilt — ścięcie rzutu Core3D: punkt na
// wysokości z leży w kadrze 0,64·z j. wyżej). Wtedy lampki wież i wylot lufy (błysk, pocisk) idą na prawdziwą wysokość
// modelu; z góry (?izo=0) — dawne warstwy, obraz bit w bit. Liczone raz na klatkę w syncShipModels3D.
let _heightView = false;

// Frachtowce bez ramy (typ NPC) → profil kadłuba — jak FREIGHTER_HULL_BY_TYPE gry.
const FREIGHTER_MODEL_BY_TYPE = Object.freeze({
  'freighter-small': 'inter_station_shuttle',
  'freighter-medium': 'container_ship',
  'freighter-large': 'long_haul_freighter',
  'freighter-capital': 'long_haul_freighter'
});

/**
 * Id modelu encji bez haka gry (worker renderu — lustra encji, narzędzia): profil kadłuba z ramy (`shipFrame` /
 * `activeHullId`, jak resolveEntityHullProfileId), moduły megafrachtowca z typu; myśliwce i wraki — bez (wrak
 * dziedziczy model rodu). Strona podaje własny hak (model3DIdOf w index.html — ten sam wybór).
 */
export function defaultShipModel3DIdOf(e) {
  if (!e || e.isWreck || e.fighter || e.type === 'fighter') return null;
  // megafrachtowiec gracza = lokomotywa pociągu (jak model3DIdOf w index.html); model `megafreighter` — kadłub ruchu
  const own = e.model3DProfileId === 'megafreighter' ? 'megafreighter_front' : e.model3DProfileId;
  if (own && SHIP3D_MODELS[own]) return own;
  const type = String(e.type || '').toLowerCase();
  if (type.startsWith('megafreighter_') && SHIP3D_MODELS[type]) return type;
  if (!e.shipFrame && FREIGHTER_MODEL_BY_TYPE[type]) return FREIGHTER_MODEL_BY_TYPE[type];
  const id = resolveEntityHullProfileId(e);
  if (id === 'atlas' && type !== 'atlas' && String(e.shipFrame || e.activeHullId || '').toLowerCase() !== 'atlas') return null;
  return SHIP3D_MODELS[id] ? id : null;
}

/** modelIdOf(e) — id modelu encji (gracz, NPC) albo null. ships — tylko narzędzia (false = skóra sprite'a, A/B). */
export function configureShipModels3D({ ships = true, modelIdOf = null } = {}) {
  _cfg.ships = ships !== false;
  if (typeof modelIdOf === 'function') _cfg.modelIdOf = modelIdOf;
}

export function shipModels3DConfig() {
  return { ships: _cfg.ships, weapons: true, view3D: _cfg.view3D };
}

/**
 * Kamera 3D tej klatki (src/game/game3D.js, raz na klatkę przed updateHexShips3D): w perspektywie statki
 * i bronie są zawsze modelami (sprite i wieżyczki kanwy leżałyby płasko), a model pisze prawdziwą głębię
 * (bez warstwy passa ortho — modelSlabDepth.js).
 */
export function setShipModels3DView(active) {
  _cfg.view3D = !!active;
  setModelSlabDepthOn(!_cfg.view3D);
}
const shipsOn = () => _cfg.ships || _cfg.view3D;

// Model rodu kadłuba (hull.dmgKey): wrak i odłamy rysują się modelem statku, z którego powstały.
const _lineage = new Map();

function liveHull(e) {
  const h = e?.beamHull;
  return h && h.entity === e && h.body && !h.body.dead && h.body.activeNodes > 0 ? h : null;
}

/** Id modelu, którym encja rysuje się w tej klatce, albo null (skóra sprite'a: proxy ruchu, maskowanie, brak modelu). */
export function shipModel3DIdFor(e) {
  if (!shipsOn() || !e || e.dead) return null;
  // Widok proxy statku ruchu (E17b, dysze SIDE na sprite'cie proxy) — proxy nie ma modelu 3D.
  if (e.isTrafficProxy === true) return null;
  // Maskowanie (src/game/cloakLook.js): na czas efektu okręt rysuje skóra sprite'a z shaderem maskowania
  // (mozaika heksów, refrakcja w warstwie DIST). AGENT: rozpuszczanie samej bryły 3D tym samym wzorem.
  if (e.__cloakLook && e.__cloakLook.active) return null;
  // Fregata zwiadu w luku / nad Atlasem (src/3d/cargo/scoutBay3D.js: skala i wysokość obrazu) — skóra sprite'a.
  if (e.__renderScale !== undefined || e.__skinZ > 0) return null;
  const hull = liveHull(e);
  if (!hull) return null;
  let id = _cfg.modelIdOf ? _cfg.modelIdOf(e) : defaultShipModel3DIdOf(e);
  if (!id || !SHIP3D_MODELS[id]) id = _lineage.get(hull.dmgKey) || null;
  if (!id || !SHIP3D_MODELS[id]) return null;
  const a = modelAssets(id);
  if (!a || !a.ready) return null;
  if (_lineage.get(hull.dmgKey) !== id) _lineage.set(hull.dmgKey, id);
  return id;
}

/**
 * Model pod dyszami i strugą MAIN encji (oś dzwonu na wysokości modelu): encja — shipModel3DIdFor; widok proxy statku
 * ruchu (dysze, struga MAIN) — model proxy z Blendera tej klatki (`proxyModelId`, ShipProxyBatch3D), gdy gotowy.
 */
function heightModelIdOf(e) {
  if (e && e.isTrafficProxy === true) {
    const id = e.proxyModelId;
    if (!id || !shipsOn()) return null;
    const a = modelAssets(id);
    return a && a.ready ? id : null;
  }
  return shipModel3DIdFor(e);
}

// ---------------------------------------------------------------------------
// Zasoby per model (raz na grę): kadłub, geometria, tekstury pokładu, materiały
// ---------------------------------------------------------------------------
const _models = new Map();   // id → { hull, geometry, material, skinMaterial, skinGeo: Map(klucz → { geo, lat }) }

function loadImage(src) {
  return loadImageBitmap(src).catch(() => { throw new Error(`sprite ${src}`); });
}

// Materiał modelu w grze: mapa otoczenia, maska słońca (cień planet i ringu), światło modeli (shipLight3D.tsl.js — z cieniem
// własnym z mapy wysokości: jeden węzeł na wszystkie kadłuby, wartości per model / obiekt), głębia w warstwie.
let _selfShadow = null;
function selfShadowNode() {
  if (!_selfShadow) _selfShadow = hullSelfShadowNode();
  return _selfShadow;
}
setShipSunSource(() => Core3D._sunShadowLight || null);
function gameMaterial(mat, { self = true } = {}) {
  applyShipEnv(mat);
  applySunShadowToBuiltinMaterial(mat);
  applyShipLighting(mat, { selfShadow: self ? selfShadowNode() : null });
  applyModelSlabDepth(mat);
  return mat;
}

// Mapa wysokości modelu (cień własny): tekstura R16F raz na model, w `material.uniforms` każdego klonu modelu.
function heightOf(m) {
  if (m.height === undefined) m.height = hullHeightTexture(m.hull?.heightMap) || null;
  return m.height;
}
function attachHeight(mat, m) {
  if (!mat || !mat.uniforms) return mat;
  const h = heightOf(m);
  mat.uniforms.hullHeight = { value: h ? h.texture : null };
  mat.uniforms.hullHeightRect = { value: h ? h.rect : null };
  mat.uniforms.hullHeightInfo = { value: h ? h.info : null };
  return mat;
}

// MATERIAŁY MODELI — JEDEN GRAF NA WARIANT (2026-10-17, przestoje w bitwie): dawniej każdy model budował własne grafy
// (bryła, skóra; bez pokładu i z pokładem), a każdy graf to osobna budowa NodeBuildera (~110 ms CPU) w każdej kamerze —
// ~0,9 s na typ kadłuba, w trakcie gry (rozgrzewka 'after' i warmup.now przy nowym typie) jako długie zadania
// i klatki 115–190 ms (w workerze — opóźnienie stron 330–550 ms). WGSL był wspólny, NodeBuilder nie: klucz programu to
// id węzłów. Teraz cztery grafy (bez pokładu / z pokładem × bryła / skóra), model dostaje lekki klon (te same węzły):
// paleta z tablicy wszystkich palet (indeks `material.uniforms.palIndex`), pokład i jego normalne — tekstury per obiekt
// (`material.uniforms.deckMap` / `deckNormalMap`). Paleta spoza listy — dawny graf na model.
const SHARED_PALETTES = [null, ...Object.values(FLEET3D_PALETTES), ...Object.values(SHIP_GLB_PALETTES)];
const _sharedBases = new Map();
// Kanały zasilania okrętu w materiale modelu (shipMaterials3D.tsl.js — SHIP_POWER_LOOK): ciemność kanałów per obiekt
// (`userData.pwrA` / `pwrB` siatek egzemplarza — syncEntityPower), zera = praca (obiekt bez danych, rozgrzewka, przekrój
// w dziurach); zegar migotania — jeden na klatkę.
const PWR_ZERO = Object.freeze(new THREE.Vector4(0, 0, 0, 0));
let _powerNodes = null;
function powerNodes() {
  if (!_powerNodes) {
    _powerNodes = {
      a: uniform(new THREE.Vector4(0, 0, 0, 0)).onObjectUpdate(({ object }) => object?.userData?.pwrA || PWR_ZERO),
      b: uniform(new THREE.Vector4(0, 0, 0, 0)).onObjectUpdate(({ object }) => object?.userData?.pwrB || PWR_ZERO),
      time: uniform(0),
      // ostygnięcie wnętrz dysz (1 − żar; 0 = silniki pracują — pułapka 46 jak wyżej): `userData.pwrE.v`
      engDark: uniform(0).onObjectUpdate(({ object }) => object?.userData?.pwrE?.v || 0)
    };
  }
  return _powerNodes;
}
function _sharedBase(deck, skin, wounds = false) {
  // wounds: skóra okrętu z ranami (rana-kula, odkształcenie kroku D) — osobny graf, okręt bez ran rysuje dawny
  const key = (deck ? 2 : 0) + (skin ? 1 : 0) + (skin && wounds ? 4 : 0);
  let b = _sharedBases.get(key);
  if (b) return b;
  const o = {
    palettes: SHARED_PALETTES,
    shade: true, ..._shadeLook,
    power: powerNodes(),
    // wnętrza dysz (E_ENGINE) świecą żarem silników okrętu — zamiast wspólnego uniformu `engine` (stałe 1)
    engineNode: float(1).sub(powerNodes().engDark),
    paletteIndex: uniform(0).onObjectUpdate((frame) => frame.material?.uniforms?.palIndex?.value || 0),
    name: `okręt 3D${deck ? ' (pokład' + (skin ? ', skóra)' : ')') : (skin ? ' (skóra)' : '')}${skin && wounds ? ' z ranami' : ''}`
  };
  if (deck) {
    o.deckMapNode = teksturaObiektu('deckMap', teksturaZastepcza(128, 128, 128, 255, THREE.SRGBColorSpace), uv());
    o.deckNormalNode = teksturaObiektu('deckNormalMap', teksturaZastepcza(128, 128, 255, 255, THREE.NoColorSpace), uv());
  }
  let mat = createShipMaterial(o);
  if (skin) mat = makeHullSkinMaterial(mat, { wounds });
  b = gameMaterial(mat);
  _sharedBases.set(key, b);
  return b;
}
// Klon materiału na wspólnych węzłach. userData bazy (węzły uniformów) wspólne — Material.copy robi z userData kopię
// przez JSON (węzły się nie serializują).
function sharedModelMaterial(palette, skin, deck = null, deckN = null, wounds = false) {
  const palIndex = SHARED_PALETTES.indexOf(palette || null);
  if (palIndex < 0) return null;
  const base = _sharedBase(!!deck, skin, wounds);
  const ud = base.userData;
  base.userData = {};
  const mat = base.clone();
  base.userData = ud;
  mat.userData = ud;
  // Haki w polach materiału (setupLightingModel, customProgramCacheKey maski słońca) i węzły spoza listy
  // NodeMaterial.copy — z bazy (inaczej klon miałby inny program niż baza).
  for (const k of Object.keys(base)) {
    const v = base[k];
    if (mat[k] !== v && (typeof v === 'function' || (v && v.isNode === true))) mat[k] = v;
  }
  // flaga siatki świateł to pole logiczne (wchodzi do klucza programu) — bez niej klon nie czytałby siatki
  if (base.gridLights === true) mat.gridLights = true;
  mat.uniforms = { palIndex: { value: palIndex }, deckMap: { value: deck }, deckNormalMap: { value: deckN } };
  applyShipEnv(mat);
  return mat;
}

// TON I AO MODELI (atrybut `aShade`: x — ton panelu, y — AO; shipMaterials3D.tsl.js, o.shade): wspólne grafy modeli
// go czytają, więc MA GO każda geometria rysowana nimi (brak atrybutu = stała w WGSL = inny pipeline). Modele z Blendera
// — z COLOR_0 pliku (shipGlb.js), dawne modele z budowniczego — (0, 1): obraz jak bez atrybutu.
function withShade(geo) {
  if (geo && !geo.attributes.aShade) {
    const n = geo.attributes.position.count;
    const a = new Float32Array(n * 2);
    for (let i = 1; i < a.length; i += 2) a[i] = 1;
    geo.setAttribute('aShade', new THREE.BufferAttribute(a, 2));
  }
  return geo;
}
// Siły tonu, brudu i AO (A/B: `?statkiTon=0` — bez tonu i brudu, `?statkiAo=0` — bez AO; konsola strony:
// setShipModels3DLook({ tone, dirt, ao })) — wartości startowe wspólnych grafów.
const _shadeLook = {};
try {
  const q = RenderWorld.pageSearch ? new URLSearchParams(RenderWorld.pageSearch) : null;
  if (q && q.get('statkiTon') === '0') { _shadeLook.tone = 0; _shadeLook.dirt = 0; }
  if (q && q.get('statkiAo') === '0') _shadeLook.ao = 0;
  if (q && q.get('statkiBrud') === '0') _shadeLook.grime = 0;   // bez zużycia (brud zagłębień, plamy tonu)
} catch (e) { /* bez adresu */ }

// Model z pliku GLB, którego plik jeszcze idzie (worker przed `prepare`, strona przed startGame): zasób niegotowy, NIE
// zapamiętany — po dojściu pliku model zbuduje się z GLB (bez tego zostałby dawny model do końca sesji).
const _glbPending = Object.freeze({ ready: false, pending: true });

function modelAssets(id) {
  let m = _models.get(id);
  if (m) return m;
  const spec = SHIP3D_MODELS[id];
  if (!spec) return null;
  if (shipGlbState(id) === 'loading') return _glbPending;
  m = { id, hull: null, geometry: null, material: null, skinMaterial: null, skinGeo: new Map(), minZ: 0, maxZ: 1, ready: false, error: null };
  _models.set(id, m);
  try {
    // rcs: false — dysze SIDE rysuje partia dysz (thrusterBatch3D.js), nie nieruchome skrzynki w bryle kadłuba
    m.hull = buildShip3D(id, { rcs: false });
    m.geometry = withShade(m.hull.builder.toGeometry(THREE, m.hull.scale));
    m.geometry.computeBoundingSphere();
    m.geometry.computeBoundingBox();
    m.minZ = m.geometry.boundingBox.min.z;
    m.maxZ = m.geometry.boundingBox.max.z;
    // Poziomy szczegółów modelu z Blendera (shipGlb.js): geometria sztywna każdego poziomu (LOD0 = m.geometry) i długość
    // modelu [j. modelu] do wyboru poziomu wg ekranu.
    if (m.hull.lodBuilders && m.hull.lodBuilders.length > 1) {
      m.lodGeo = m.hull.lodBuilders.map((b, k) => (k === 0 ? m.geometry : withShade(b.toGeometry(THREE, m.hull.scale))));
      m.lenModel = m.geometry.boundingBox.max.x - m.geometry.boundingBox.min.x;
      addFullGeometry(m);
    }
  } catch (err) {
    m.error = err;
    console.warn('[ships3D] model', id, err);
    return m;
  }
  // Materiał bez tekstury od razu (bryła widoczna), pokład ze sprite'a po wczytaniu obrazu.
  m.material = sharedModelMaterial(m.hull.palette, false)
    || gameMaterial(createShipMaterial({ palette: m.hull.palette || null, shade: true, ..._shadeLook, name: `okręt 3D ${id}` }));
  m.skinMaterial = sharedModelMaterial(m.hull.palette, true)
    || gameMaterial(makeHullSkinMaterial(createShipMaterial({ palette: m.hull.palette || null, shade: true, ..._shadeLook, name: `okręt 3D ${id} (skóra)` })));
  // skóra okrętu z ranami (zabite komórki): rana-kula, krok D — graf osobny, okręt bez ran nie płaci
  m.skinMaterialW = sharedModelMaterial(m.hull.palette, true, null, null, true)
    || gameMaterial(makeHullSkinMaterial(createShipMaterial({ palette: m.hull.palette || null, shade: true, ..._shadeLook, name: `okręt 3D ${id} (skóra z ranami)` }), { wounds: true }));
  attachHeight(m.material, m);
  attachHeight(m.skinMaterial, m);
  attachHeight(m.skinMaterialW, m);
  m.ready = true;
  // Model z Blendera nie ma pokładu ze sprite'a (barwy z palety materiałów pliku) — graf bez pokładu od razu.
  if (spec.sprite && RenderWorld.isBrowser && m.hull.source !== 'glb') {
    loadImage(spec.sprite).then((img) => {
      const aniso = Math.min(8, Number(Core3D.getMaxAnisotropy?.()) || 8);
      const deck = createDeckTexture(img, aniso);
      const deckN = createDeckNormalTexture(img);
      const mat = sharedModelMaterial(m.hull.palette, false, deck, deckN)
        || gameMaterial(createShipMaterial({ deckMap: deck, deckNormalMap: deckN, palette: m.hull.palette || null, shade: true, ..._shadeLook, name: `okręt 3D ${id} (pokład)` }));
      const skin = sharedModelMaterial(m.hull.palette, true, deck, deckN)
        || gameMaterial(makeHullSkinMaterial(createShipMaterial({ deckMap: deck, deckNormalMap: deckN, palette: m.hull.palette || null, shade: true, ..._shadeLook, name: `okręt 3D ${id} (pokład, skóra)` })));
      const skinW = sharedModelMaterial(m.hull.palette, true, deck, deckN, true)
        || gameMaterial(makeHullSkinMaterial(createShipMaterial({ deckMap: deck, deckNormalMap: deckN, palette: m.hull.palette || null, shade: true, ..._shadeLook, name: `okręt 3D ${id} (pokład, skóra z ranami)` }), { wounds: true }));
      // Materiały z pokładem podmieniane dopiero po kompilacji w tle — bez przestoju klatki.
      const swap = () => {
        m.material = mat;
        m.skinMaterial = skin;
        m.skinMaterialW = skinW;
        for (const inst of _instances.values()) {
          if (inst.modelId !== id) continue;
          if (inst.hullMesh) inst.hullMesh.material = mat;
          if (inst.skinMesh) inst.skinMesh.material = inst.skinWounds ? skinW : skin;
        }
      };
      const w = Core3D.warmup;
      if (!w?.now) { swap(); return; }
      // z góry i w kamerach 3D (perspektywa = inny pipeline) — modele rysują też kamery 3D
      const holders = () => [_warmHolder(m.geometry, mat, true), _warmHolder(skinWarmGeometry(), skin, true), _warmHolder(skinWarmGeometry(), skinW, true)];
      Promise.all([w.now(holders(), { layer: 0 }), w.now(holders(), { layer: 0, ortho: false })]).then(swap, swap);
    }).catch((err) => console.warn('[ships3D]', err.message));
  }
  return m;
}

// Malowanie egzemplarza modelu z Blendera (shipGlb.js: 'tn' — biel floty, 'pirate' — czerwień): lekki klon materiału
// na wspólnym grafie z inną paletą (palIndex) — ten sam pipeline, bez rozgrzewki per malowanie. Dawne modele: 'tn'.
function paintOf(m, e) {
  // model z własną paletą (piraci z własnego modelu — hull.paint) nie zmienia malowania per egzemplarz
  return m?.hull?.source === 'glb' ? (m.hull.paint || shipGlbPaintOf(e)) : 'tn';
}
function paintMaterials(m, paint) {
  if (paint === (m?.hull?.paint || 'tn') || m?.hull?.source !== 'glb') return m;
  if (!m.paints) m.paints = new Map();
  let v = m.paints.get(paint);
  if (!v) {
    const pal = SHIP_GLB_PALETTES[paint] || m.hull.palette;
    v = {
      material: sharedModelMaterial(pal, false) || m.material, skinMaterial: sharedModelMaterial(pal, true) || m.skinMaterial,
      skinMaterialW: sharedModelMaterial(pal, true, null, null, true) || m.skinMaterialW
    };
    attachHeight(v.material, m);
    attachHeight(v.skinMaterial, m);
    attachHeight(v.skinMaterialW, m);
    m.paints.set(paint, v);
  }
  return v;
}

// Klucz geometrii skóry: obraz kadłuba (konstrukcja belek) i skala sprite'a.
const _imageIds = new WeakMap();
let _nextImageId = 1;
function skinKey(hull) {
  let id = _imageIds.get(hull.image);
  if (!id) { id = _nextImageId++; _imageIds.set(hull.image, id); }
  return `${id}|${hull.scale}|${hull.anchorDX}|${hull.anchorDY}`;
}

/** Geometria skóry modelu na kratownicy kadłuba (obraz i skala sprite'a encji) — dawne modele: od razu, w klatce. */
function skinGeometry(m, hull) {
  const key = skinKey(hull);
  let e = m.skinGeo.get(key);
  if (e) return e;
  const structure = HullBodies.structureFor(hull.image, hull.scale);
  if (!structure) return null;
  const lat = hullSkinLattice(structure, hull.anchorDX, hull.anchorDY);
  e = { key, lat, geo: buildHullSkinGeometry(m.geometry, lat, hull.scale) };
  m.skinGeo.set(key, e);
  return e;
}

// ---------------------------------------------------------------------------
// POZIOMY SZCZEGÓŁÓW modeli z Blendera (2026-12-03; shipGlb.js: SHIP_GLB_LOD, pliki *_lod1 / *_lod2): poziom egzemplarza
// wg długości okrętu na ekranie (histereza — shipGlbLodFor), skóra FFD per (poziom, kratownica) z podziałem krawędzi
// poziomu (`edgeCells` — z bliska drobniej, z daleka grubo). Skóry modelu z Blendera budują się PORCJAMI w budżecie czasu
// klatki (kolejka `_skinJobs`, `pumpSkinJobs` na początku syncShipModels3D — flagowiec LOD0 to ~0,5 s pracy CPU, który
// w jednej klatce stał obraz; w workerze nie ma wolnego czasu przeglądarki): do czasu zbudowania egzemplarz rysuje
// najbliższy gotowy poziom skóry, a bez żadnego — sztywną bryłę swojego poziomu (bez dziur, chwilę po pojawieniu się).
// ---------------------------------------------------------------------------
let _lodForce = null;
// GEOMETRIA OKRĘTÓW (opcja grafiki `shipGeometry`, shipGlb.js: SHIP_GLB_QUALITY): progi poziomów i pełna geometria z
// bliska. Slot geometrii egzemplarza (`inst.slot`): 0–2 = LOD0–2, FULL_SLOT = pełna (`<plik>_pelny.glb`, wczytywana
// dopiero przy „Wysokiej” — loadShipGlbFull). Ten sam układ atrybutów i materiał — ten sam pipeline.
const FULL_SLOT = SHIP_GLB_LODS;
// zapas skóry, gdy slot jeszcze się buduje: najbliższe poziomem, potem reszta
const SKIN_FALLBACK = Object.freeze([[1, FULL_SLOT, 2], [0, 2, FULL_SLOT], [1, 0, FULL_SLOT], [0, 1, 2]]);
let _geomQ = 'medium';
let _geomOverride = null;
/** Opcja grafiki „Geometria okrętów”: 'low' | 'medium' | 'high' (strona — applyGraphicsSettings, worker — applyGfx). */
export function setShipGeometryQuality(level) {
  const q = SHIP_GEOMETRY_LEVELS.includes(level) ? level : 'medium';
  _geomQ = q;
  if (shipGeometryQuality() === 'high') startFullGeometry();
  return _geomQ;
}
/** Ustawienie geometrii w użyciu (`?statkiGeometria=niska|srednia|wysoka` — A/B narzędzi, wygrywa z opcją). */
export function shipGeometryQuality() { return _geomOverride || _geomQ; }
function startFullGeometry() {
  if (!shipGlbEnabled(null, _shipGlbSearchEarly())) return;
  loadShipGlbFull({ onModel: (id) => { const m = _models.get(id); if (m) addFullGeometry(m); } });
}
// geometria sztywna pełnego poziomu (slot FULL_SLOT) — gdy plik jest wczytany
function addFullGeometry(m) {
  if (!m?.lodGeo || m.lodGeo[FULL_SLOT] || !m.hull) return;
  const data = shipGlbFull(m.id);
  if (!data) return;
  try {
    const g = new ShipGlbBuilder(data).toGeometry(THREE, m.hull.scale);
    // zakres wysokości warstwy głębi (setSlab) obejmuje też pełną geometrię (odchudzenie LOD0 bywa przycina drobne
    // elementy pod i nad bryłą — fregata −23 zamiast −16 j.)
    g.computeBoundingBox();
    m.minZ = Math.min(m.minZ, g.boundingBox.min.z);
    m.maxZ = Math.max(m.maxZ, g.boundingBox.max.z);
    m.lodGeo[FULL_SLOT] = g;
  } catch (err) {
    console.warn('[statki GLB] pełna geometria:', err?.message || err);
  }
}
function _shipGlbSearchEarly() { try { return RenderWorld.pageSearch || ''; } catch (e) { return ''; } }
// WARIANTY KOSZTU ZBLIŻENIA (2026-12-08, opcje grafiki do oceny użytkownika — graphicsQuality.js `shipFullPx`,
// `selfShadow`; domyślnie obraz jak dotąd): (B) pełna geometria z bliska dopiero od `_fullFromPx` px BUFORA długości
// okrętu (0 — od progu LOD0 ustawienia, jak dotąd; niżej plik LOD0), (D) cień własny okrętu dłuższego na ekranie niż
// `SELF_SHADOW_CHEAP_PX` px bufora z `_selfCheapSteps` próbkami promienia zamiast 20 (0 — wszystkie; uniform per obiekt
// w hullSelfShadowNode — ten sam pipeline, bez rozgrzewki).
export const SHIP_FULL_FROM_PX = Object.freeze({ std: 0, late: 1875 });
export const SELF_SHADOW_CHEAP_PX = 1000;
export const SELF_SHADOW_STEPS = Object.freeze({ full: 0, cheap: HULL_SELF_SHADOW.cheapSteps });
let _fullFromPx = 0;
let _selfCheapSteps = 0;
/** Warianty zbliżenia z opcji grafiki: { fullPx: 'std' | 'late' | liczba px, selfShadow: 'full' | 'cheap' | liczba próbek }. */
export function setShipCloseVariants(o = {}) {
  if ('fullPx' in o) {
    const v = o.fullPx in SHIP_FULL_FROM_PX ? SHIP_FULL_FROM_PX[o.fullPx] : Number(o.fullPx);
    _fullFromPx = Number.isFinite(v) && v > 0 ? v : 0;
  }
  if ('selfShadow' in o) {
    const v = o.selfShadow in SELF_SHADOW_STEPS ? SELF_SHADOW_STEPS[o.selfShadow] : Number(o.selfShadow);
    _selfCheapSteps = Number.isFinite(v) && v >= 1 ? Math.round(v) : 0;
  }
  return { fullFromPx: _fullFromPx, selfCheapSteps: _selfCheapSteps };
}
/** Poziom szczegółów modeli z Blendera: null — wg ekranu, 0 / 1 / 2 — wymuszony (A/B, harness). */
export function setShipGlbLodMode(mode) {
  _lodForce = mode === 0 || mode === 1 || mode === 2 ? mode : null;
  return _lodForce;
}
// A/B: `?statkiSkora=0` — modele z Blendera jako sztywna bryła poziomu (bez skóry FFD: bez wgnieceń i dziur).
let _glbSkinOff = false;
try {
  const q = RenderWorld.pageSearch ? new URLSearchParams(RenderWorld.pageSearch) : null;
  if (q && q.has('statkiLod')) setShipGlbLodMode(Number(q.get('statkiLod')));
  if (q && q.get('statkiSkora') === '0') _glbSkinOff = true;
  const g = q && q.get('statkiGeometria');
  if (g) _geomOverride = { niska: 'low', srednia: 'medium', wysoka: 'high', low: 'low', medium: 'medium', high: 'high' }[g] || null;
} catch (e) { /* bez adresu */ }

/** Budżet budowy skór na klatkę [ms] (co najmniej jedna porcja na klatkę — zegar sprawdzany po porcji). */
export const SKIN_BUILD_BUDGET_MS = 2.5;
const _skinJobs = [];
let _skinClock = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
/** Testy: zegar budżetu budowy skór. */
export function setSkinBuildClock(fn) { if (typeof fn === 'function') _skinClock = fn; }
const SKIN_ATTRS = Object.freeze([['position', 3], ['normal', 3], ['uv', 2], ['aMat', 1], ['aLat', 3], ['aOwn', 3], ['aShade', 2]]);

/**
 * Skóra poziomu `lod` (gotowa albo null); brak — praca w kolejce. `urgent` — praca na początek kolejki (wrak i odłam bez
 * żadnej gotowej skóry: do jej zbudowania okręt nie ma obrazu — zamiast pełnej sztywnej bryły).
 */
function skinLod(m, hull, lod, urgent = false) {
  const key = `${lod}|${skinKey(hull)}`;
  let e = m.skinGeo.get(key);
  if (e) {
    if (!e.geo && urgent && e.job && _skinJobs[0] !== e) {
      const i = _skinJobs.indexOf(e);
      if (i > 0) { _skinJobs.splice(i, 1); _skinJobs.unshift(e); }
    }
    if (urgent && !e.geo) e.urgent = true;
    return e.geo ? e : null;
  }
  const structure = HullBodies.structureFor(hull.image, hull.scale);
  if (!structure) return null;
  const lat = hullSkinLattice(structure, hull.anchorDX, hull.anchorDY);
  const src = m.lodGeo[lod];
  if (!src) return null;
  e = {
    key, lat, geo: null, lod,
    // krok podziału krawędzi: najdrobniejszy, przy którym skóra mieści się w przyroście poziomu (shipGlb.js, skinEdgeCells;
    // pełna geometria — przyrost LOD0)
    job: {
      src, scale: hull.scale, edge: skinEdgeCells(src.attributes.position.array, src.index.array, lat.cs, lod === FULL_SLOT ? 0 : lod, hull.scale),
      tri: 0, tris: src.index.count / 3, chunk: 600, parts: []
    }
  };
  m.skinGeo.set(key, e);
  if (urgent) { e.urgent = true; _skinJobs.unshift(e); } else _skinJobs.push(e);
  return null;
}

// Porcja: trójkąty [tri, tri + chunk) źródła indeksowanego → mała geometria bez indeksu → buildHullSkinGeometry (podział
// krawędzi i kotwice) → części wyniku; ostatnia porcja skleja części w jedną geometrię.
function skinJobStep(e) {
  const j = e.job, g = j.src, I = g.index.array;
  const t1 = Math.min(j.tris, j.tri + j.chunk);
  const n = t1 - j.tri;
  const part = new THREE.BufferGeometry();
  for (const [name, w] of [['position', 3], ['normal', 3], ['uv', 2], ['aMat', 1], ['aShade', 2]]) {
    const A = g.attributes[name].array;
    const out = new Float32Array(n * 3 * w);
    for (let c = 0; c < n * 3; c++) {
      const v = I[j.tri * 3 + c] * w;
      for (let k = 0; k < w; k++) out[c * w + k] = A[v + k];
    }
    part.setAttribute(name, new THREE.BufferAttribute(out, w));
  }
  const built = buildHullSkinGeometry(part, e.lat, j.scale, j.edge);
  j.parts.push(SKIN_ATTRS.map(([name]) => built.attributes[name].array));
  j.tri = t1;
  if (j.tri < j.tris) return false;
  const geo = new THREE.BufferGeometry();
  SKIN_ATTRS.forEach(([name, w], a) => {
    let len = 0;
    for (const p of j.parts) len += p[a].length;
    const arr = new Float32Array(len);
    let o = 0;
    for (const p of j.parts) { arr.set(p[a], o); o += p[a].length; }
    geo.setAttribute(name, new THREE.BufferAttribute(arr, w));
  });
  geo.computeBoundingSphere();
  e.geo = geo;
  e.job = null;
  return true;
}

/** Budowa skór w kolejce: porcje do wyczerpania budżetu (co najmniej jedna na klatkę). Zwraca liczbę porcji. */
export function pumpSkinJobs(budgetMs = SKIN_BUILD_BUDGET_MS) {
  let steps = 0;
  const t0 = _skinClock();
  while (_skinJobs.length && (steps === 0 || _skinClock() - t0 < budgetMs)) {
    const e = _skinJobs[0];
    // A/B harnessu (`setShipWoundLook({ skinBusy: true })`): kolejka zajęta innymi okrętami — idą tylko zadania pilne
    if (_woundLook.skinBusy && !e.urgent) break;
    const s0 = _skinClock();
    const done = skinJobStep(e);
    const dt = _skinClock() - s0;
    // porcja ~40% budżetu (czas na trójkąt źródła rośnie z podziałem krawędzi poziomu)
    if (e.job) e.job.chunk = Math.max(64, Math.min(20000, Math.round(e.job.chunk * (budgetMs * 0.4) / Math.max(0.05, dt))));
    if (done) _skinJobs.shift();
    steps++;
  }
  return steps;
}

/** Testy: skóra budowana porcjami (ta sama droga co kolejka) — wynik jak buildHullSkinGeometry jednym wywołaniem. */
export function buildSkinInChunks(src, lat, scale, edge, chunk = 600) {
  const e = { key: 'test', lat, geo: null, job: { src, scale, edge, tri: 0, tris: src.index.count / 3, chunk, parts: [] } };
  while (!skinJobStep(e)) { /* kolejne porcje */ }
  return e.geo;
}

/** Diagnostyka: skóry w kolejce (liczba, trójkąty źródła do zrobienia). */
export function shipSkinJobsStats() {
  let left = 0;
  for (const e of _skinJobs) left += e.job ? e.job.tris - e.job.tri : 0;
  return { jobs: _skinJobs.length, trisLeft: left };
}

// Geometria rozgrzewki skóry: jeden trójkąt z tym samym układem atrybutów (klucz pipeline'u).
let _skinWarmGeo = null;
function skinWarmGeometry() {
  if (_skinWarmGeo) return _skinWarmGeo;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(6), 2));
  g.setAttribute('aMat', new THREE.BufferAttribute(new Float32Array(3), 1));
  g.setAttribute('aLat', new THREE.BufferAttribute(new Float32Array(9), 3));
  g.setAttribute('aOwn', new THREE.BufferAttribute(new Float32Array(9), 3));
  g.setAttribute('aShade', new THREE.BufferAttribute(new Float32Array([0, 1, 0, 1, 0, 1]), 2));
  _skinWarmGeo = g;
  return g;
}

// Wieże w partiach (turretBatch3D.js): materiał partii (pozycja z rekordu wieży, warstwa głębi z rekordu) z mapą
// otoczenia i maską słońca jak reszta modeli; zestaw partii — jeden na grę, siatki w Core3D.scene.
let _turretMat = null;
function turretMaterial() {
  if (!_turretMat) {
    _turretMat = createTurretBatchMaterial();
    applyShipEnv(_turretMat);
    applySunShadowToBuiltinMaterial(_turretMat);
    applyShipLighting(_turretMat);
  }
  return _turretMat;
}
let _batches = null;
function turretBatches() {
  if (!_batches) _batches = new TurretBatchSet(Core3D.scene, turretMaterial());
  return _batches;
}

// Lampki gotowości wież (src/data/turretReadyLamp.js): zielona — gotowa, bursztynowa — przeładowanie / ładowanie,
// czerwona — pusta albo gniazdo zniszczone; okręt bez zasilania — bez lampki. Jedna pula billboardów addytywnych HDR
// (CargoLights — jeden rysunek na wszystkie lampki w kadrze), na tyle obudowy wieży, nad jej warstwą głębi.
const TURRET_LAMP_CAP = 2048;
let _lamps = null;
function turretLamps() {
  if (!_lamps && Core3D.scene) {
    _lamps = new CargoLights(Core3D.scene, TURRET_LAMP_CAP);
    _lamps.mesh.name = 'wieże 3D: lampki gotowości';
  }
  return _lamps;
}
const _lampRgb = [0, 0, 0];

// Dysze SIDE (thrusterBatch3D.js): materiał jak wieże (mapa otoczenia, maska słońca), jedna partia na grę.
let _nozzleMat = null;
function nozzleMaterial() {
  if (!_nozzleMat) {
    _nozzleMat = createThrusterBatchMaterial();
    applyShipEnv(_nozzleMat);
    applySunShadowToBuiltinMaterial(_nozzleMat);
    applyShipLighting(_nozzleMat);
  }
  return _nozzleMat;
}
let _nozzles = null;
function nozzleBatch() {
  if (!_nozzles) _nozzles = new ThrusterBatch(Core3D.scene, nozzleMaterial());
  return _nozzles;
}

// Mapa otoczenia modeli 3D (tylko materiały okrętów — reszta sceny bez zmian): w kosmosie bez niej
// metal kadłuba w cieniu jest czarny. PMREM z ciemnego gradientu z chłodnym pasem mgławicy i ciepłą
// „stroną słońca” — raz, po gotowości urządzenia, poza pętlą renderu.
let _env = null;
let _envPending = false;
const _envMats = new Set();
let SHIP3D_ENV_INTENSITY = 3.5; // A/B 2026-09-30: 1,6 — kadłub za ciemny w świetle sceny gry, 5 — prześwietlone jasne palety

/**
 * Strojenie wyglądu (konsola / harness): env — siła mapy otoczenia materiałów okrętów; tone / dirt / ao — siły tonu
 * paneli, brudu i AO wspólnych grafów modeli (uniformy, bez przebudowy).
 */
export function setShipModels3DLook({ env, tone, dirt, ao, grime, key, fill, spec, amb, aux, tint, self, grid, gridSun, gridGain, umbra, elev, aoDir, niebo, lamp, beams } = {}) {
  setShipLightLook({ key, fill, spec, amb, aux, tint, self, grid, gridSun, gridGain, umbra, elev, aoDir });
  // światła własne modeli w siatce (shipModelLights3D.js): moc lamp pokładowych, moc reflektorów i lamp nawigacyjnych
  if (Number.isFinite(lamp) && lamp >= 0) SHIP_MODEL_LIGHTS.lamp = lamp;
  if (Number.isFinite(beams) && beams >= 0) SHIP_MODEL_LIGHTS.beams = beams;
  // AGENT: niebo odbić tylko z adresu przy starcie (?statkiNiebo=1) — podmiana mapy PMREM w biegu nie zmieniała obrazu
  // (2026-12-03: warianty „z niebem Blendera” w narzędziu miały dawne niebo); `niebo` tu nic nie robi.
  void niebo;
  if (Number.isFinite(env) && env >= 0) {
    SHIP3D_ENV_INTENSITY = env;
    for (const mm of _envMats) mm.envMapIntensity = env;
  }
  const set = { tone, dirt, ao, grime };
  for (const k of Object.keys(set)) {
    if (!Number.isFinite(set[k])) continue;
    _shadeLook[k] = set[k];
    for (const b of _sharedBases.values()) if (b.userData.uniforms?.[k]) b.userData.uniforms[k].value = set[k];
    if (_proxyMat?.userData.uniforms?.[k]) _proxyMat.userData.uniforms[k].value = set[k];
  }
  const u = _sharedBases.values().next().value?.userData.uniforms;
  return {
    env: SHIP3D_ENV_INTENSITY, tone: u?.tone.value ?? _shadeLook.tone, dirt: u?.dirt.value ?? _shadeLook.dirt, ao: u?.ao.value ?? _shadeLook.ao, grime: u?.grime?.value ?? _shadeLook.grime,
    ...shipLightLook(), niebo: _envSky, lamp: SHIP_MODEL_LIGHTS.lamp, beams: SHIP_MODEL_LIGHTS.beams
  };
}
/** Mapa otoczenia modeli okrętów dla materiału spoza modułu (drony naprawcze — src/3d/repair/repairDrones3D.js). */
export function applyShip3DEnv(mat) { applyShipEnv(mat); }

function applyShipEnv(mat) {
  if (!mat) return;
  _envMats.add(mat);
  if (_env) { mat.envMap = _env; mat.envMapIntensity = SHIP3D_ENV_INTENSITY; mat.needsUpdate = true; return; }
  startShipEnv();
}

// Mapa otoczenia (PMREM — 4 pipeline'y kompilowane synchronicznie przy generacji) RAZ, zaraz po gotowości urządzenia —
// w menu, nie przy pierwszym materiale okrętu (dawniej na ekranie ładowania; gdy start gry się wydłużał — w grze).
const _envSky = SHIP_ENV_SKY; // niebo odbić (shipLight3D.tsl.js: 'gra' | 'blender', ?statkiNiebo=1)
function startShipEnv() {
  if (_envPending || _env || !Core3D.ready?.then) return;
  _envPending = true;
  Core3D.ready.then((ok) => {
    if (!ok || !Core3D.renderer) return;
    setTimeout(buildShipEnv, 0);
  });
}
function buildShipEnv() {
  try {
    const envScene = new THREE.Scene();
    const m = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide });
    m.colorNode = shipEnvColorNode(_envSky);
    envScene.add(new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), m));
    const pm = new THREE.PMREMGenerator(Core3D.renderer);
    const rt = pm.fromScene(envScene, 0.04, 0.1, 1000);
    pm.dispose();
    _env = rt.texture;
    for (const mm of _envMats) { mm.envMap = _env; mm.envMapIntensity = SHIP3D_ENV_INTENSITY; mm.needsUpdate = true; }
  } catch (err) {
    console.warn('[ships3D] mapa otoczenia:', err?.message || err);
  }
}

// receiveShadow wchodzi do klucza programu three — trzymacz kadłuba, skóry i przekroju musi go mieć jak prawdziwe siatki
// (bez tego model, który pojawił się w trakcie gry — np. wezwany holownik — kompilował skórę synchronicznie).
function _warmHolder(geometry, material, receiveShadow = false) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.receiveShadow = receiveShadow;
  return mesh;
}

// Światła modelu (lampy pozycyjne i reflektory z danych okrętu — w 2D rysuje je shader skóry sprite'a):
// kule HDR pod bloom. Geometria instancji RAZ na model (Mesh + InstancedBufferGeometry — nie InstancedMesh,
// którego uuid wchodzi do klucza programu), materiał raz na grę; miganie lamp w shaderze (navBlinkNode: ten sam
// zegar klatki i ta sama faza okrętu co billboardy lamp), stan świateł (L — reflektory, wraki) per obiekt.
let _lightMat = null;
let _lightBase = null;
function lightMaterial() {
  if (_lightMat) return _lightMat;
  const m = new THREE.MeshBasicNodeMaterial();
  m.name = 'światła okrętu 3D';
  const iPos = attribute('iPos', 'vec3');
  const iCol = attribute('iCol', 'vec4'); // rgb × moc, w: −1 — reflektor, inaczej kod migania lampy pozycyjnej
  const uT = uniform(0).onObjectUpdate(({ object }) => Number(object?.userData?.lightT) || 0);
  const uPhase = uniform(0).onObjectUpdate(({ object }) => Number(object?.userData?.navPhase) || 0);
  const uOn = uniform(1).onObjectUpdate(({ object }) => (object?.userData?.lightsOn === false ? 0 : 1));
  const uRoad = uniform(1).onObjectUpdate(({ object }) => (object?.userData?.roadOn === false ? 0 : 1));
  const road = iCol.w.lessThan(-0.5);
  m.positionNode = positionLocal.mul(select(road, 2.4, 2.0)).add(iPos);
  m.colorNode = Fn(() => {
    // Przypisane przed wyborem (zmienne migania powstają w miejscu pierwszego użycia — pułapka 39).
    const nav = float(0.0).toVar();
    nav.assign(navBlinkNode(uT, iCol.w, uPhase).mul(7).add(0.25));
    return iCol.xyz.mul(select(road, uRoad.mul(2.2), nav)).mul(uOn);
  })();
  applyModelSlabDepth(m);
  _lightMat = m;
  return m;
}

function lightsGeometry(m) {
  if (m.lightsGeo !== undefined) return m.lightsGeo;
  const list = m.hull?.lights || [];
  if (!list.length) { m.lightsGeo = null; return null; }
  if (!_lightBase) _lightBase = new THREE.SphereGeometry(1, 10, 8);
  const g = new THREE.InstancedBufferGeometry();
  g.index = _lightBase.index;
  g.setAttribute('position', _lightBase.attributes.position);
  g.setAttribute('normal', _lightBase.attributes.normal);
  g.setAttribute('uv', _lightBase.attributes.uv);
  const n = list.length;
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 4);
  const c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const l = list[i];
    pos[i * 3] = l.x; pos[i * 3 + 1] = l.y; pos[i * 3 + 2] = l.z;
    c.set(l.color || '#ff3030');
    const p = Number(l.power) || 1;
    col[i * 4] = c.r * p; col[i * 4 + 1] = c.g * p; col[i * 4 + 2] = c.b * p;
    col[i * 4 + 3] = l.kind === 'road' ? -1 : navBlinkCode(l.blink || 0, l.lag || 0);
  }
  g.setAttribute('iPos', new THREE.InstancedBufferAttribute(pos, 3));
  g.setAttribute('iCol', new THREE.InstancedBufferAttribute(col, 4));
  g.instanceCount = n;
  m.lightsGeo = g;
  return g;
}

// ---------------------------------------------------------------------------
// Wieża 3D
// ---------------------------------------------------------------------------
// Stan wieży między klatkami (rysuje ją partia rodziny — turretBatch3D.js): pochylenie lufy, kąt wirnika,
// wylot dla kamer 3D.
const TWO_PI = Math.PI * 2;
class TurretState {
  constructor(family, weaponId, hullTier) {
    const fa = buildTurretFamilyArrays(family);
    this.family = family;
    this.model = fa.model;
    this.height = fa.height;
    this.weaponId = weaponId;
    this.scale = weapon3DScale(MASTER_WEAPONS[weaponId] || null, hullTier);
    const m = this.model;
    // lufa poziomo (wyrzutnie — podniesione); od spoczynku `rest` z prędkością 1,6 rad/s
    this.pitchWant = Math.min(m.pitch[1] * DEG, Math.max(m.pitch[0] * DEG, m.launcher ? 25 * DEG : 0));
    this.pitchAngle = (m.rest || 0) * DEG;
    this.pitchCos = Math.cos(this.pitchAngle);
    this.pitchSin = Math.sin(this.pitchAngle);
    this.spin = 0;
    this.hasSpin = !!m.parts.spin;
    this.muzzleK = (m.trunnion?.[1] || 0) + (m.barrels?.[0]?.[1] || 0);
    // LOD wg rozmiaru na ekranie (rodzina z GLB w trybie AUTO — weaponGlb.js): -1 — jeszcze nie wybrany
    this.autoLod = weaponGlbAutoLod(family);
    this.lod = -1;
    this.slot = -1;   // slot geometrii: 0–2 = LOD0–2, FULL_SLOT = pełna
    this.key = '';
    this.seen = 0;
    this.shown = 0; // klatka, w której wieża trafiła do partii (widoczna)
    this.wx = 0;
    this.wy = 0;
    this.muzzleZ = 0;
    // Świecące akcenty (pasy E_*): 1 — świecą, przy wyłączonym okręcie gasną do TURRET_LAMP_TUNE.darkGlow; −1 — jeszcze
    // nie ustawione (nowa wieża bierze stan od razu, bez rozjarzenia).
    this.glow = -1;
  }

  /**
   * Akcenty do stanu z kodu lampki (TURRET_LAMP.DARK — przygaszone), wykładniczo ze stałą `glowTau`. Wieża, której nie
   * było w poprzedniej klatce (nowa, wraca z LOD, maskowania albo zza kadru), bierze stan od razu — inaczej rozjarzałaby
   * się albo gasła na oczach po wejściu w kadr.
   */
  glowTo(code, dt) {
    const want = code === TURRET_LAMP.DARK ? TURRET_LAMP_TUNE.darkGlow : 1;
    if (this.glow < 0 || this.shown !== _frame - 1) { this.glow = want; return want; }
    if (!(dt > 0)) return this.glow;
    this.glow += (want - this.glow) * (1 - Math.exp(-dt / Math.max(1e-3, TURRET_LAMP_TUNE.glowTau)));
    return this.glow;
  }

  /** recoil 0..1, dt → odrzut lufy (j. lokalne); pochylenie i wirnik jak dawne drzewo siatek wieży. */
  pose(recoil01, dt) {
    const m = this.model;
    const d = this.pitchWant - this.pitchAngle;
    if (d !== 0) {
      const step = 1.6 * dt;
      this.pitchAngle += Math.max(-step, Math.min(step, d));
      this.pitchCos = Math.cos(this.pitchAngle);
      this.pitchSin = Math.sin(this.pitchAngle);
    }
    if (this.hasSpin && recoil01 > 0.05) {
      this.spin += 30 * dt;
      if (this.spin > TWO_PI) this.spin -= TWO_PI * Math.floor(this.spin / TWO_PI);
    }
    return m.recoil * Math.max(0, Math.min(1, recoil01));
  }
}

// ---------------------------------------------------------------------------
// Egzemplarz (encja)
// ---------------------------------------------------------------------------
const _instances = new Map(); // encja → inst

function createInstance(entity) {
  const root = new THREE.Group();
  root.name = 'okręt 3D';
  const modelGroup = new THREE.Group();
  modelGroup.name = 'model';
  root.add(modelGroup);
  root.visible = false;
  Core3D.scene.add(root);
  const inst = {
    entity, modelId: null, assets: null, root, modelGroup,
    hullMesh: null, skinMesh: null, skinKey: null, lightMesh: null, slab: new THREE.Vector4(),
    turrets: new Map(), frame: 0, lod: -1, selfSteps: 0,
    // kanały zasilania okrętu dla materiału modelu (syncEntityPower): ciemność kanałów, zera = praca
    pwrA: new THREE.Vector4(0, 0, 0, 0), pwrB: new THREE.Vector4(0, 0, 0, 0), pwrBattle: -1, pwrAt: 0, pwrNav: true, pwrFlood: true,
    // żar wnętrz dysz (syncEngineGlow): v = 1 − żar
    pwrE: { v: 0, heat: -1, at: 0 }
  };
  _instances.set(entity, inst);
  return inst;
}

function setInstanceModel(inst, id) {
  const paint = id ? paintOf(modelAssets(id), inst.entity) : 'tn';
  if (inst.modelId === id && inst.paint === paint && (!id || inst.assets?.ready)) return;
  if (inst.hullMesh) { inst.modelGroup.remove(inst.hullMesh); inst.hullMesh = null; }
  if (inst.lightMesh) { inst.modelGroup.remove(inst.lightMesh); inst.lightMesh = null; }
  if (inst.skinMesh) { inst.root.remove(inst.skinMesh); inst.skinMesh = null; inst.skinKey = null; }
  inst.modelId = id;
  inst.paint = paint;
  inst.assets = id ? modelAssets(id) : null;
  if (!inst.assets?.ready) return;
  const geo0 = inst.assets.lodGeo ? (inst.assets.lodGeo[inst.slot] || inst.assets.lodGeo[inst.lod >= 0 ? inst.lod : 1]) : inst.assets.geometry;
  const mesh = new THREE.Mesh(geo0, paintMaterials(inst.assets, paint).material);
  mesh.name = 'kadłub 3D';
  mesh.receiveShadow = true;
  mesh.userData.slab = inst.slab;
  mesh.userData.hmScale = 1; // cień własny: geometria sztywna w układzie modelu
  mesh.userData.pwrA = inst.pwrA;
  mesh.userData.pwrB = inst.pwrB;
  mesh.userData.pwrE = inst.pwrE;
  mesh.layers.set(0);
  inst.modelGroup.add(mesh);
  inst.hullMesh = mesh;
  const lg = lightsGeometry(inst.assets);
  if (lg) {
    const lm = new THREE.Mesh(lg, lightMaterial());
    lm.name = 'światła okrętu 3D';
    lm.frustumCulled = false;
    lm.userData.slab = inst.slab;
    lm.userData.navPhase = navPhaseOf(inst.entity);
    lm.layers.set(0);
    inst.modelGroup.add(lm);
    inst.lightMesh = lm;
  }
}

function disposeInstance(inst) {
  if (inst.root.parent) inst.root.parent.remove(inst.root);
  _instances.delete(inst.entity);
}

// Skóra FFD na węzłach kadłuba (siatka w układzie ciała = korzeń egzemplarza). Model z poziomami szczegółów: skóra
// poziomu egzemplarza, a gdy jeszcze się buduje — najbliższy gotowy poziom; bez żadnego — false (sztywna bryła).
function syncSkin(inst, hull) {
  const m = inst.assets;
  let sg = null;
  // Wrak i odłam NIGDY nie rysują sztywnej bryły (pełny model bez ran — „wrak wraca do całego okrętu”, każdy odłam jako cały
  // okręt): bez skóry (budowa, brak miejsca w polu skóry, model bez kratownicy) — −1, kadłub tej części nie rysuje się wcale.
  const frag = hull.isFragment || inst.entity?.isWreck === true;
  const none = frag && !_woundLook.rigidBuild ? -1 : false;
  if (m.lodGeo) {
    if (_glbSkinOff) return false;
    const want = inst.slot >= 0 && m.lodGeo[inst.slot] ? inst.slot : (inst.lod >= 0 ? inst.lod : 1);
    sg = skinLod(m, hull, want);
    for (const k of SKIN_FALLBACK[want]) {
      if (sg) break;
      const e = m.skinGeo.get(`${k}|${skinKey(hull)}`);
      if (e?.geo) sg = e;
    }
    if (!sg) {
      // RANNY KADŁUB BEZ GOTOWEJ SKÓRY (2026-12-09, zgłoszenie z gry: „martwy statek przywraca pełny model”, „taran
      // zduplikował frachtowiec”): skóra FFD buduje się porcjami w kolejce (`pumpSkinJobs`, poziomy po kolei — okręt świeżo
      // w kadrze, po awansie z ruchu albo po zmianie poziomu czeka dziesiątki klatek), a do tej pory egzemplarz rysował
      // SZTYWNĄ bryłę — pełny model bez ran: tarany i wraki wyglądały na całe, a każdy odłam wraku (ten sam klucz skóry co
      // ród) był całym okrętem. Kadłub z ranami (odłam, wrak, mniej węzłów niż najwięcej widziane) dostaje PILNIE najtańszy
      // poziom (LOD2 — klatka, dwie), odłam i wrak do tej pory bez obrazu kadłuba, żywy okręt — sztywną bryłą jak dawniej.
      // Dawny obraz (A/B harnessu): `setShipWoundLook({ rigidBuild: true })`.
      // ranny = mniej węzłów niż komórek pierwotnej konstrukcji (kratownica zamówionej skóry — znana od zamówienia, także
      // dla okrętu, który wchodzi w kadr już ranny) albo niż najwięcej widziane w tym egzemplarzu
      const nodes = hull.body.activeNodes;
      if (!(inst.maxNodes >= nodes)) inst.maxNodes = nodes;
      const req = m.skinGeo.get(`${want}|${skinKey(hull)}`);
      const occN = req?.lat?.occ ? latticeOccCount(req.lat) : 0;
      if (!_woundLook.rigidBuild && (frag || nodes < inst.maxNodes || nodes < occN)) {
        sg = skinLod(m, hull, SHIP_GLB_LODS - 1, true);
        if (!sg) return none;
      } else return false;
    }
  }
  const key = sg ? sg.key : skinKey(hull);
  if (!inst.skinMesh || inst.skinKey !== key) {
    if (!sg) sg = skinGeometry(m, hull);
    if (!sg) return none;
    if (inst.skinMesh) inst.root.remove(inst.skinMesh);
    const mesh = new THREE.Mesh(sg.geo, paintMaterials(inst.assets, inst.paint || 'tn').skinMaterial);
    mesh.name = 'kadłub 3D (skóra belek)';
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.userData.slab = inst.slab;
    mesh.userData.lat = sg.lat;
    mesh.userData.pwrA = inst.pwrA;
    mesh.userData.pwrB = inst.pwrB;
    mesh.userData.pwrE = inst.pwrE;
    mesh.layers.set(0);
    inst.root.add(mesh);
    inst.skinMesh = mesh;
    inst.skinKey = key;
  }
  const body = hull.body;
  // Stan skóry przy CIELE (przeżywa przejście kadłuba na encję wraku — convertToWreck).
  if (body.__skin3DHull !== hull) {
    if (body.__skin3D) hull.__skin3D = body.__skin3D;
    body.__skin3DHull = hull;
  }
  let st = hull.__skin3D;
  if (!st || st.body !== body) {
    st = ensureHullSkinSlot(hull, inst.skinMesh.userData.lat.occ);
    body.__skin3D = st;
  }
  if (!st) { inst.skinMesh.visible = false; return none; }
  // rana od broni jako kula: martwe komórki w ranie dostają zakres wysokości (woundOf — null bez mapy wysokości modelu)
  writeHullSkinField(hull, woundOf(inst, hull));
  // WARIANT SKÓRY NA OKRĘT (2026-12-09): okręt bez zabitych komórek rysuje dawny graf (koszt jak przed wnętrzem ran),
  // okręt z ranami (odłam, wrak, zabite komórki) — graf z raną-kulą i krokiem D. Ten sam układ atrybutów, oba rozgrzane.
  const lat = inst.skinMesh.userData.lat;
  const wounds = !!(lat && (hull.isFragment || body.activeNodes < latticeOccCount(lat)));
  inst.skinWounds = wounds;
  const pm = paintMaterials(inst.assets, inst.paint || 'tn');
  const want = wounds && pm.skinMaterialW ? pm.skinMaterialW : pm.skinMaterial;
  if (inst.skinMesh.material !== want) inst.skinMesh.material = want;
  inst.skinMesh.userData.skin3D = st;
  // Mapa ran rodu (ten slot i uv co skóra sprite'a): bind co klatkę — widoczność dla LRU i stygnięcia w kadrze.
  const du = inst.dmgU || (inst.dmgU = {
    uDmgSlot: { value: new THREE.Vector4(0, 1, 1, 0) },
    uDmgWorld: { value: new THREE.Vector2(1, 1) },
    uv: new THREE.Vector4()
  });
  HullDamageMap.bind(hull.dmgKey, du);
  du.uv.set(hull.pixelPitch / hull.srcWidth, hull.pixelPitch / hull.srcHeight, hull.ny, 0);
  inst.skinMesh.userData.dmgSlot = du.uDmgSlot.value;
  inst.skinMesh.userData.dmgUv = du.uv;
  inst.skinMesh.userData.dmgWorld = du.uDmgWorld.value;
  // Otwarty luk ładowni (fregata zwiadu, src/3d/cargo/scoutBay3D.js): ten sam prostokąt uv co skóra sprite'a.
  inst.skinMesh.userData.bayCut = inst.entity?.__bayCut || null;
  inst.skinMesh.visible = true;
  return true;
}

// ---------------------------------------------------------------------------
// Ścianki przekroju w dziurach (kamery 3D; z góry stoją bokiem — w kamerze klasycznej schowane i nieliczone).
// Pionowy prostokąt na każdej krawędzi żywa ↔ zniszczona komórka (zniszczona = w pierwotnej konstrukcji, nie
// w tym ciele: dziura, odłam wraku), od dna do pokładu modelu (heightAt / bottomAt), na AKTUALNYCH pozycjach
// węzłów (idzie za wgnieceniem), normalna do środka dziury. Przebudowa tylko przy zmianie węzłów (revision).
// ---------------------------------------------------------------------------
let _cutMat = null;
function cutMaterial() {
  if (!_cutMat) _cutMat = gameMaterial(makeHullCutMaterial(), { self: false });
  return _cutMat;
}
const CUT_DIRS = [1, 0, -1, 0, 0, 1, 0, -1];

function syncCutWalls(inst, hull, show) {
  let cw = inst.cut;
  if (!show || !inst.skinMesh || !inst.skinMesh.visible) {
    if (cw?.mesh && cw.mesh.visible) cw.mesh.visible = false;
    return;
  }
  const body = hull.body;
  if (!cw) cw = inst.cut = { mesh: null, geo: null, rev: -1, body: null, cap: 0, count: 0, alive: null };
  if (cw.rev === hull.revision && cw.body === body) {
    if (cw.mesh) cw.mesh.visible = cw.count > 0;
    return;
  }
  cw.rev = hull.revision;
  cw.body = body;
  const lat = inst.skinMesh.userData.lat;
  const mh = inst.assets.hull;
  if (!lat || !mh?.heightAt || !mh?.bottomAt) return;
  const d = body.dims, st = body.nodeStore, W = d.x, H = d.y;
  if (!cw.alive || cw.alive.length !== W * H) cw.alive = new Int32Array(W * H);
  const alive = cw.alive;
  alive.fill(-1);
  for (let i = 0; i < st.count; i++) if (st.active[i] && st.iz[i] === 0) alive[st.ix[i] + st.iy[i] * W] = i;
  const occ = lat.occ;
  const cs = body.cellSize, lm = body.latticeMin, k = hull.scale;
  const scx = lm.x + hull.anchorDX, scy = lm.y + hull.anchorDY;
  // pierwszy przebieg: liczba ścianek (pojemność buforów)
  let n = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (alive[x + y * W] < 0) continue;
    for (let q = 0; q < 8; q += 2) {
      const nx = x + CUT_DIRS[q], ny = y + CUT_DIRS[q + 1];
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const j = nx + ny * W;
      if (occ[j] && alive[j] < 0) n++;
    }
  }
  if (n === 0) {
    cw.count = 0;
    if (cw.mesh) cw.mesh.visible = false;
    return;
  }
  if (n > cw.cap) {
    cw.cap = Math.ceil(n * 1.5) + 16;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(cw.cap * 18), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(cw.cap * 18), 3));
    g.setAttribute('aLat', new THREE.BufferAttribute(new Float32Array(cw.cap * 18), 3));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
    if (cw.mesh) { inst.root.remove(cw.mesh); cw.geo?.dispose(); }
    cw.geo = g;
    cw.mesh = new THREE.Mesh(g, cutMaterial());
    cw.mesh.name = 'przekrój kadłuba 3D';
    cw.mesh.frustumCulled = false;
    cw.mesh.receiveShadow = true;
    cw.mesh.layers.set(0);
    inst.root.add(cw.mesh);
  }
  const P = cw.geo.attributes.position.array, N = cw.geo.attributes.normal.array, L = cw.geo.attributes.aLat.array;
  let v = 0;
  const put = (px, py, pz, dx, dy, lx, ly) => {
    const o = v * 3;
    P[o] = px; P[o + 1] = py; P[o + 2] = pz;
    N[o] = dx; N[o + 1] = dy; N[o + 2] = 0;
    L[o] = lx; L[o + 1] = ly; L[o + 2] = 0;
    v++;
  };
  let walls = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = alive[x + y * W];
    if (i < 0) continue;
    for (let q = 0; q < 8; q += 2) {
      const dx = CUT_DIRS[q], dy = CUT_DIRS[q + 1];
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const j = nx + ny * W;
      if (!occ[j] || alive[j] >= 0) continue;
      // krawędź przy węźle (aktualna pozycja w układzie ciała), styczna ± pół komórki
      const ex = st.x[i] + dx * 0.5 * cs, ey = st.y[i] + dy * 0.5 * cs;
      const tx = -dy * 0.5 * cs, ty = dx * 0.5 * cs;
      const mx = (ex - scx) / k, my = (ey - scy) / k;
      const zt = mh.heightAt(mx, my) * k, zb = mh.bottomAt(mx, my) * k;
      if (!(Number.isFinite(zt) && Number.isFinite(zb)) || zt - zb < 1) continue;
      // kolejność B → A: normalna (dx, dy) — do środka dziury
      const ax = ex + tx, ay = ey + ty, bx = ex - tx, by = ey - ty;
      const lxa = x + 0.5 * dx - 0.5 * dy, lya = y + 0.5 * dy + 0.5 * dx;
      const lxb = x + 0.5 * dx + 0.5 * dy, lyb = y + 0.5 * dy - 0.5 * dx;
      put(bx, by, zb, dx, dy, lxb, lyb); put(ax, ay, zb, dx, dy, lxa, lya); put(ax, ay, zt, dx, dy, lxa, lya);
      put(bx, by, zb, dx, dy, lxb, lyb); put(ax, ay, zt, dx, dy, lxa, lya); put(bx, by, zt, dx, dy, lxb, lyb);
      walls++;
    }
  }
  cw.count = walls;
  cw.geo.setDrawRange(0, walls * 6);
  cw.geo.attributes.position.needsUpdate = true;
  cw.geo.attributes.normal.needsUpdate = true;
  cw.geo.attributes.aLat.needsUpdate = true;
  // mapa ran i warstwa głębi — te same holdery co skóra
  const ud = inst.skinMesh.userData;
  cw.mesh.userData.slab = inst.slab;
  cw.mesh.userData.dmgSlot = ud.dmgSlot;
  cw.mesh.userData.dmgUv = ud.dmgUv;
  cw.mesh.userData.dmgWorld = ud.dmgWorld;
  cw.mesh.visible = walls > 0;
}

// ---------------------------------------------------------------------------
// WNĘTRZE RAN (2026-12-08; zgłoszenie użytkownika z widoku z boku: „obrażenia od broni od boku … prostokąt na statku,
// a powinno być koło”, „przecinając statek w pół ukazują się takie »podłogi« nastackowane na sobie … efekt wydmuszki”).
// Opcja grafiki „Wnętrze ran” (`setShipWoundLook`): 'off' — dawny wygląd (ścianki przekroju tylko w kamerach 3D),
// 'dark' — tylne ściany poszycia ciemnym materiałem wnętrza (przez dziurę osmalona komora, nie kosmos i pusta skorupa)
// i ściany przekroju po konturze pola komórek w ciemnej blasze, 'section' (domyślnie) — to samo, a ściany cieniowane
// z wypieczonego wnętrza modelu (pancerz, kratownica, systemy, świecenie; model bez pliku — jak 'dark'). Opcja „Rany od
// broni”: 'sphere' (domyślnie) — rana od broni jako kula (hullWoundHeights.js: martwa komórka znika tylko w zakresie
// wysokości rany), 'column' — dawny słup. Koszt tylko okrętów z zabitymi komórkami (wnętrze i ściany — tylko wtedy),
// przebudowa ścian tylko przy zmianie kadłuba (rewizja, ciało, wersja ran, tryb), w klatce bez alokacji.
// ---------------------------------------------------------------------------
export const SHIP_WOUND_INTERIOR = Object.freeze(['section', 'dark', 'off']);
/** Zapas warstwy głębi (ułamek wysokości modelu nad i pod nim) przy włączonej głębi zgniotu (krok D). */
export const DEFORM_SLAB_MARGIN = 0.3;
export const SHIP_WEAPON_WOUND = Object.freeze(['sphere', 'column']);
const _woundLook = { interior: 'section', wound: 'sphere', depth: true, ver: 0, rigidBuild: false, skinBusy: false };
/** Wygląd ran modeli z opcji grafiki: { interior: 'section' | 'dark' | 'off', wound: 'sphere' | 'column' }. */
export function setShipWoundLook(o = {}) {
  if (o.interior !== undefined && SHIP_WOUND_INTERIOR.includes(o.interior) && o.interior !== _woundLook.interior) {
    _woundLook.interior = o.interior;
    _woundLook.ver++;
  }
  if (o.wound !== undefined && SHIP_WEAPON_WOUND.includes(o.wound)) HullWoundHeights.setMode(o.wound);
  // tylko A/B harnessu: false — kula w połowie wysokości także w głębi kadłuba (bez krateru od pokładu)
  if (o.bowl !== undefined) HullWoundHeights.setBowl(o.bowl);
  // tylko A/B harnessu: true — ranny kadłub bez gotowej skóry rysuje sztywną bryłę (dawny obraz, pełny model)
  if (o.rigidBuild !== undefined) _woundLook.rigidBuild = !!o.rigidBuild;
  // tylko A/B harnessu: true — kolejka skór „zajęta” (idą tylko zadania pilne; warunki bitwy z wieloma okrętami)
  if (o.skinBusy !== undefined) _woundLook.skinBusy = !!o.skinBusy;
  // krok D „Próba: głębia zgniotu”: 'on' | 'off' (zmiana — ponowny zapis pól skóry: siła płatków w martwych komórkach)
  if (o.depth !== undefined) {
    const on = o.depth === true || o.depth === 'on';
    if (on !== _woundLook.depth) { _woundLook.depth = on; _woundLook.ver++; HullWoundHeights.touch(); }
  }
  return shipWoundLook();
}
export function shipWoundLook() { return { interior: _woundLook.interior, wound: HullWoundHeights.mode(), depth: _woundLook.depth ? 'on' : 'off' }; }

// Odsunięcie głębi tylnych ścian (applyModelSlabDepth `bias`): ~2 j. modelu Bellatora w warstwie 5 j. / 201 j. wysokości.
// Wnętrze rysuje się z NAJNIŻSZEGO poziomu skóry (LOD2, 2026-12-09: z pełnej geometrii drugi rysunek kosztował z bliska
// +0,65 ms na jednym rannym Bellatorze przy 1600 × 900 — wierzchołki skóry FFD liczone drugi raz), więc jego tylne ściany
// odbiegają od przednich o błąd uproszczenia poziomu: odsunięcie ~12 j. modelu (warstwa: wysokość modelu z zapasem
// głębi zgniotu to ~8 j. warstwy). Przez dziurę widać przeciwległą burtę — dziesiątki j. dalej.
export const INTERIOR_DEPTH_BIAS = Object.freeze({ slab: 0.2, real: 8 });
/** Poziom szczegółów skóry, z którego rysuje się wnętrze ran (modele z poziomami; dawne modele — skóra egzemplarza). */
export const INTERIOR_SKIN_LOD = 2;
let _interiorMat = null;
function interiorMaterial() {
  if (_interiorMat) return _interiorMat;
  // oświetlenie awaryjne wnętrz przy zasilaniu: 1 − ciemność kanału reaktora (userData.pwrA siatki — jak kadłub)
  const m = makeHullInteriorMaterial({ power: float(1).sub(powerNodes().a.x) });
  applyModelSlabDepth(m, null, INTERIOR_DEPTH_BIAS);
  _interiorMat = m;
  return m;
}
// Klon wnętrza na model: mapa zawierania pełnego modelu (pokład / dno z rzutu z góry) w `material.uniforms.hullBox` —
// tylna ściana skorupy uproszczonej rysuje się tylko w objętości pełnego modelu (wnętrze widać wyłącznie przez dziurę).
function interiorMaterialFor(m) {
  if (m.interiorMat) return m.interiorMat;
  const base = interiorMaterial();
  const ud = base.userData;
  base.userData = {};
  const mat = base.clone();
  base.userData = ud;
  mat.userData = ud;
  for (const k of Object.keys(base)) {
    const v = base[k];
    if (mat[k] !== v && (typeof v === 'function' || (v && v.isNode === true))) mat[k] = v;
  }
  if (!m.contain) m.contain = hullContainTexture(m.hull?.heightMap || null);
  mat.uniforms = { hullBox: { value: m.contain.texture } };
  m.interiorMat = mat;
  return mat;
}
let _sectionBase = null;
function sectionBase() {
  if (!_sectionBase) _sectionBase = gameMaterial(makeHullSectionMaterial({ power: float(1).sub(powerNodes().a.x) }), { self: false });
  return _sectionBase;
}
// Materiał ścian przekroju modelu: lekki klon wspólnego grafu z teksturą wnętrza modelu w `material.uniforms.interiorVol`
// (ten sam pipeline dla wszystkich modeli; bez pliku — tekstura zastępcza, `userData.vol.on` = 0).
function sectionMaterialFor(m) {
  if (m.sectionMat) {
    // plik wnętrza doszedł po utworzeniu materiału (worker przed `prepare`) — tekstura od teraz
    const u = m.sectionMat.uniforms.interiorVol;
    if (!u.value) u.value = shipInteriorTexture(m.id);
    return m.sectionMat;
  }
  const base = sectionBase();
  const ud = base.userData;
  base.userData = {};
  const mat = base.clone();
  base.userData = ud;
  mat.userData = ud;
  for (const k of Object.keys(base)) {
    const v = base[k];
    if (mat[k] !== v && (typeof v === 'function' || (v && v.isNode === true))) mat[k] = v;
  }
  if (base.gridLights === true) mat.gridLights = true;
  mat.uniforms = { interiorVol: { value: shipInteriorTexture(m.id) } };
  applyShipEnv(mat);
  m.sectionMat = mat;
  return mat;
}
// Geometria ścian: bufory rosną przy przebudowie (nowa geometria przy wzroście pojemności, jak dawne ścianki).
function sectionGeometry(cap) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(cap * 3), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(cap * 3), 3));
  g.setAttribute('aLat', new THREE.BufferAttribute(new Float32Array(cap * 3), 3));
  g.setAttribute('aCut', new THREE.BufferAttribute(new Float32Array(cap * 4), 4));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
  return g;
}

/** Liczba komórek pierwotnej konstrukcji kratownicy (raz na kratownicę). */
function latticeOccCount(lat) {
  if (lat.occN === undefined) { let n = 0; for (let i = 0; i < lat.occ.length; i++) n += lat.occ[i]; lat.occN = n; }
  return lat.occN;
}

// Rana-kula w zapisie pola skóry (writeHullSkinField `wound`): zakres wysokości martwej komórki z rejestru ran rodu
// i wysokości modelu nad komórką (mapa wysokości z rzutu z góry, j. modelu × skala).
const _wr = new Float64Array(2);
// WYSOKOŚĆ KADŁUBA W KOMÓRCE (poprawka 2026-12-09): środek komórki brzegowej często leży poza obrysem modelu z góry
// (Bellator: 79 z 892 komórek — mapa wysokości daje tam NaN), a rejestr dostawał „brak wysokości” → cała wysokość, czyli
// prostokąt przy trafieniu w burtę. Próbka 3 × 3 w promieniu `r` [j. modelu]: najwyższy pokład i najniższe dno.
const _hp = new Float64Array(2);
export function probeHullHeights(mh, mx, my, r, out = _hp) {
  let top = -Infinity, bot = Infinity;
  for (let k = 0; k < 9; k++) {
    const x = mx + ((k % 3) - 1) * r, y = my + (((k / 3) | 0) - 1) * r;
    const t = mh.heightAt(x, y), b = mh.bottomAt(x, y);
    if (Number.isFinite(t) && t > top) top = t;
    if (Number.isFinite(b) && b < bot) bot = b;
  }
  out[0] = bot; out[1] = top;
  return top - bot > 0;
}
/** Czy punkt (mx, my) modelu leży przy brzegu obrysu: któryś z 8 punktów w odległości `d` poza modelem (burta). */
export function hullEdgeAt(mh, mx, my, d) {
  for (let k = 0; k < 8; k++) {
    const a = k * (Math.PI / 4);
    const x = mx + Math.cos(a) * d, y = my + Math.sin(a) * d;
    const t = mh.heightAt(x, y), b = mh.bottomAt(x, y);
    if (!(Number.isFinite(t) && Number.isFinite(b) && t - b > 1)) return true;
  }
  return false;
}
function woundOf(inst, hull) {
  const mh = inst.assets?.hull;
  if (!mh?.heightAt || !mh?.bottomAt) return null;
  let w = inst.wound;
  if (!w) {
    w = inst.wound = { ver: 0, key: 0, cs: 15, ax: 0, ay: 0, k: 1, mh: null, at: null, petal: null };
    // krok D: siła płatków brzegu z rodzaju zdarzenia (broń / zgniot / rzaz) — w stanie martwej komórki pola skóry
    w.petal = (ix, iy) => (_woundLook.depth ? HullWoundHeights.petalAt(w.key, ix, iy) : 0);
    w.at = (ix, iy, out) => {
      if (!HullWoundHeights.has(w.key)) return false;
      const mx = ((ix + 0.5) * w.cs - w.ax) / w.k, my = ((iy + 0.5) * w.cs - w.ay) / w.k;
      if (!probeHullHeights(w.mh, mx, my, 0.45 * w.cs / w.k, _hp)) return false;
      const zb = _hp[0] * w.k, zt = _hp[1] * w.k;
      if (!(zt - zb > 1)) return false;
      return HullWoundHeights.rangeAt(w.key, ix, iy, zb, zt, w.cs, out, hullEdgeAt(w.mh, mx, my, 1.5 * w.cs / w.k));
    };
  }
  w.key = hull.dmgKey; w.cs = hull.body.cellSize; w.ax = hull.anchorDX; w.ay = hull.anchorDY; w.k = hull.scale || 1; w.mh = mh;
  w.ver = HullWoundHeights.version(hull.dmgKey);
  return w;
}

function hideWoundInterior(inst) {
  const wi = inst.woundIn;
  if (!wi) return;
  if (wi.interior && wi.interior.visible) wi.interior.visible = false;
  if (wi.mesh && wi.mesh.visible) wi.mesh.visible = false;
}

function syncWoundInterior(inst, hull, show) {
  if (!show || !inst.skinMesh || !inst.skinMesh.visible) { hideWoundInterior(inst); return; }
  const body = hull.body;
  const sud = inst.skinMesh.userData;
  const lat = sud.lat;
  const mh = inst.assets.hull;
  if (!lat || !mh?.heightAt || !mh?.bottomAt) { hideWoundInterior(inst); return; }
  // koszt tylko okrętu z ranami: odłam / wrak (część kadłuba) albo żywy okręt z zabitymi komórkami
  const holes = hull.isFragment || body.activeNodes < latticeOccCount(lat);
  if (!holes) { hideWoundInterior(inst); return; }
  let wi = inst.woundIn;
  if (!wi) {
    wi = inst.woundIn = {
      interior: null, mesh: null, geo: null, buf: createCutWallBuffers(512), cap: 0, count: 0, alive: null, range: null,
      // podpis przebudowy (liczby — bez napisu w klatce): ciało, rewizja, strona węzłów, żywe węzły, rany, tryb, kratownica
      body: null, rev: -1, act: -1, wver: -1, look: -1, lat: null, volSet: null, hAt: null, bAt: null, mh: null, hr: 1,
      vol: { on: false, o: new THREE.Vector3(), inv: new THREE.Vector3(1, 1, 1), k: 1 }
    };
  }
  // tylne ściany poszycia: ta sama geometria i userData co skóra (pole, mapa ran, warstwa, zasilanie)
  if (!wi.interior) {
    const im = new THREE.Mesh(inst.skinMesh.geometry, interiorMaterialFor(inst.assets));
    im.name = 'wnętrze ran okrętu 3D';
    im.frustumCulled = false;
    im.layers.set(0);
    inst.root.add(im);
    wi.interior = im;
  }
  // geometria wnętrza: skóra najniższego poziomu (budowana w kolejce jak każda; do czasu — poziom 1, potem skóra egzemplarza)
  let ig = inst.skinMesh.geometry;
  const am = inst.assets;
  if (am.lodGeo) {
    const sg2 = skinLod(am, hull, INTERIOR_SKIN_LOD);
    const sg1 = sg2 ? null : am.skinGeo.get(`1|${skinKey(hull)}`);
    if (sg2?.geo) ig = sg2.geo; else if (sg1?.geo) ig = sg1.geo;
  }
  if (wi.interior.geometry !== ig) wi.interior.geometry = ig;
  const imat = interiorMaterialFor(am);
  if (wi.interior.material !== imat) wi.interior.material = imat;
  sud.boxRect = am.contain.rect;
  sud.boxK = hull.scale || 1;
  wi.interior.userData = sud;
  wi.interior.visible = true;
  // ściany przekroju: przebudowa przy zmianie kadłuba, ran albo trybu
  const wver = HullWoundHeights.version(hull.dmgKey);
  // geometria ścian zależy tylko od ZBIORU żywych węzłów i ran (położenia węzłów — FFD w shaderze, jak skóra)
  // (rewizja kadłuba rośnie też przy samym ruchu węzłów — liczba żywych węzłów i wpisów magazynu wystarcza)
  if (wi.body !== body || wi.rev !== body.nodeStore.count || wi.act !== body.activeNodes || wi.wver !== wver
      || wi.look !== _woundLook.ver || wi.lat !== lat) {
    wi.body = body; wi.rev = body.nodeStore.count; wi.act = body.activeNodes; wi.wver = wver;
    wi.look = _woundLook.ver; wi.lat = lat;
    const d = body.dims, st = body.nodeStore, W = d.x, H = d.y;
    if (lat.dims.x !== W || lat.dims.y !== H) { if (wi.mesh) wi.mesh.visible = false; return; }
    if (!wi.alive || wi.alive.length !== W * H) { wi.alive = new Int32Array(W * H); wi.range = new Float32Array(W * H * 2); }
    const alive = wi.alive, range = wi.range;
    alive.fill(-1);
    range.fill(NaN);
    const wd = woundOf(inst, hull);
    const anyWound = wd && HullWoundHeights.has(hull.dmgKey);
    for (let i = 0; i < st.count; i++) {
      if (st.iz[i] !== 0) continue;
      const c = st.ix[i] + st.iy[i] * W;
      if (st.active[i]) { alive[c] = i; continue; }
      // martwy wpis magazynu (krater na żywym okręcie) — rana-kula ma swój zakres wysokości
      if (anyWound && wd.at(st.ix[i], st.iy[i], _wr)) { range[c * 2] = _wr[0]; range[c * 2 + 1] = _wr[1]; }
    }
    const b = wi.buf;
    // wysokości przy brzegu kadłuba z próbki 3 × 3 (punkt konturu bywa poza obrysem modelu z góry — bez tego szczeliny)
    if (!wi.hAt) {
      wi.hAt = (mx, my) => (probeHullHeights(wi.mh, mx, my, wi.hr, _hp) ? _hp[1] : NaN);
      wi.bAt = (mx, my) => (probeHullHeights(wi.mh, mx, my, wi.hr, _hp) ? _hp[0] : NaN);
    }
    wi.mh = mh;
    wi.hr = 0.3 * body.cellSize / (hull.scale || 1);
    buildCutWalls({
      W, H, occ: lat.occ, alive, range: anyWound ? range : null, cs: body.cellSize, ax: hull.anchorDX, ay: hull.anchorDY,
      k: hull.scale || 1, heightAt: wi.hAt, bottomAt: wi.bAt, exactTop: mh.heightAt, exactBot: mh.bottomAt
    }, b);
    if (b.count > wi.cap || !wi.mesh) {
      wi.cap = Math.max(b.cap, 64);
      if (wi.mesh) { inst.root.remove(wi.mesh); wi.geo?.dispose(); }
      wi.geo = sectionGeometry(wi.cap);
      wi.mesh = new THREE.Mesh(wi.geo, sectionMaterialFor(inst.assets));
      wi.mesh.name = 'przekrój ran okrętu 3D';
      wi.mesh.frustumCulled = false;
      wi.mesh.receiveShadow = true;
      wi.mesh.layers.set(0);
      inst.root.add(wi.mesh);
    }
    const g = wi.geo;
    g.attributes.position.array.set(b.position.subarray(0, b.count * 3));
    g.attributes.normal.array.set(b.normal.subarray(0, b.count * 3));
    g.attributes.aLat.array.set(b.aLat.subarray(0, b.count * 3));
    g.attributes.aCut.array.set(b.aCut.subarray(0, b.count * 4));
    for (const name of ['position', 'normal', 'aLat', 'aCut']) g.attributes[name].needsUpdate = true;
    g.setDrawRange(0, b.count);
    wi.count = b.count;
  }
  if (!wi.mesh) return;
  // przekrój z wnętrza modelu (wariant 'section' i plik wnętrza) albo ciemna blacha
  const vol = shipInteriorVolume(inst.modelId);
  wi.vol.on = _woundLook.interior === 'section' && !!vol;
  if (vol && wi.volSet !== inst.modelId) { interiorVolumeRect(vol, wi.vol); wi.volSet = inst.modelId; }
  wi.vol.k = hull.scale || 1;
  if (wi.mesh.material !== sectionMaterialFor(inst.assets)) wi.mesh.material = sectionMaterialFor(inst.assets);
  sud.vol = wi.vol;
  wi.mesh.userData = sud;
  wi.mesh.visible = wi.count > 0;
}

// ---------------------------------------------------------------------------
// Klatka
// ---------------------------------------------------------------------------
let _frame = 0;

/**
 * Raz na klatkę renderu PO updateHexShips3D (rekordy Turret2D tej klatki). p:
 *   entities — encje renderu (gracz, NPC, wraki)
 *   poseOf(e) — { x, y, angle } interpolowana poza renderu (gracz) albo null
 *   turrets  — Turret2D (rekordy encji: recordsFor(e))
 *   inView(e) — encja w kadrze (bez niej — wszystkie)
 *   zoom     — zoom kamery (LOD wież: poniżej TURRET3D_HIDE_PX na ekranie wieży nie ma, jak w Turret2D)
 *   zoomAt(x, y) — px ekranu na jednostkę świata w punkcie (kamera 3D: rzut perspektywy); bez niej — zoom
 *   dt       — czas klatki
 */
// ZASILANIE OKRĘTU NA MODELU (2026-12-04; zgłoszenie użytkownika o wyłączonym Bellatorze: „dużo rzeczy jest włączone —
// biało-zielone światełka, rdzeń na środku świeci … mostek też się pali”): model z Blendera niesie mostek, rdzeń i lampy
// w geometrii, a dawny model mostka i obudowa reaktora są przy nim schowane (bridgeModelVisibility) — materiał modelu
// gasi światła palety kanałami stanu (shipMaterials3D.tsl.js, SHIP_POWER_LOOK). Ciemność kanałów do wektorów egzemplarza
// (zera = praca): reaktor, mostek, reflektory, nawigacyjne | poziom fali, migotanie, tryb bojowy, lampa awaryjna. Wrak —
// ciemny cały; utrata dowodzenia (hulk mostka) — okna gasną, zostaje lampa awaryjna. Tryb bojowy (światło bojowe floty,
// alarm) przechodzi w 1,2 s jak lampy kadłuba (hexShips3D POWER_BATTLE_FADE_S).
const _pwrLook = {};
const PWR_BATTLE_FADE_S = 1.2;
/** Kanały zasilania okrętu do wektorów egzemplarza (`inst`: pwrA, pwrB, pwrBattle, pwrAt, pwrNav, pwrFlood) — też testy. */
export function syncEntityPower(inst, e, nowMs) {
  const A = inst.pwrA, B = inst.pwrB;
  if (e.isWreck === true) {
    A.set(1, 1, 1, 1); B.set(1, 0, 0, 0);
    inst.pwrNav = false; inst.pwrFlood = false;
    return;
  }
  const pw = e.shipPower;
  const L = shipPowerLook(pw ? pw.state : -1, pw ? (Number(pw.t) || 0) : 0, _pwrLook);
  let bridge = L.bridge, emergency = L.emergency;
  if (e.isBridgeHulk === true || e.bridgeState?.commandLost === true) {
    bridge = 0;
    emergency = Math.max(emergency, SHIP_POWER_TUNE.emergency);
  }
  const goal = e.__battleLights === true || e.__alarmCode > 0 ? 1 : 0;
  if (inst.pwrBattle < 0) inst.pwrBattle = goal;
  else {
    const dt = Math.max(0, Math.min(0.25, (nowMs - inst.pwrAt) * 0.001));
    const s = dt / PWR_BATTLE_FADE_S;
    inst.pwrBattle += Math.max(-s, Math.min(s, goal - inst.pwrBattle));
  }
  inst.pwrAt = nowMs;
  // migotanie: faza świetlówek rozruchu (słabnie ku końcowi fazy) albo trafienie dużego kalibru (`__powerFlick` 0..1)
  let flick = 0;
  if (L.flicker > 0) {
    const u0 = SHIP_POWER_TUNE.floodAt[0], u1 = SHIP_POWER_TUNE.floodAt[1];
    const uu = ((Number(pw?.t) || 0) / SHIP_POWER_TUNE.startupTime - u0) / Math.max(1e-3, u1 - u0);
    flick = 1 - Math.max(0, Math.min(1, uu));
  }
  const hit = Number(e.__powerFlick) || 0;
  if (hit > flick) flick = hit;
  A.set(1 - L.reactor, 1 - bridge, 1 - L.flood, 1 - L.nav);
  B.set(1 - L.level, flick, inst.pwrBattle, emergency);
  inst.pwrNav = L.nav > 0.5;
  inst.pwrFlood = L.flood > 0.5;
}

// ŻAR DYSZ MODELU (2026-12-04, na prośbę użytkownika: żar w dzwonach dysz flagowca świecił przy wyłączonych silnikach):
// wnętrza dysz (E_ENGINE; w modelach z Blendera materiał `zar` dzwonów MAIN) świecą żarem silników — cel = moc strugi
// z automatu zapłonu (`enginePlumeScale`: praca 1, zapłon narasta, gaszenie opada, WYŁ. 0), bez zasilania, hulk mostka
// i wrak — 0. Żar ma bezwładność cieplną: rozgrzewa się szybko (`heatUp`), stygnie kilka sekund (`coolDown`) — jak
// stygnące gardło wylotu strugi MAIN. Okręt bez automatu silników (NPC poza dokiem) — praca.
export const ENGINE_GLOW_TUNE = { heatUp: 0.35, coolDown: 2.8 };
/** Żar wnętrz dysz egzemplarza (`inst.pwrE`: v = 1 − żar, heat, at) — też testy. */
export function syncEngineGlow(inst, e, nowMs) {
  const E = inst.pwrE;
  let goal = 1;
  if (e.isWreck === true || e.isBridgeHulk === true || e.bridgeState?.commandLost === true) goal = 0;
  else if (e.shipPower && !powerAllowsEngines(e)) goal = 0;
  else goal = Math.max(0, Math.min(1, enginePlumeScale(e)));
  if (E.heat < 0) E.heat = goal;
  else {
    const dt = Math.max(0, Math.min(0.25, (nowMs - E.at) * 0.001));
    const tau = goal > E.heat ? ENGINE_GLOW_TUNE.heatUp : ENGINE_GLOW_TUNE.coolDown;
    E.heat += (goal - E.heat) * (1 - Math.exp(-dt / Math.max(1e-3, tau)));
    if (Math.abs(goal - E.heat) < 0.01) E.heat = goal; // koniec wykładniczego ogona (bez wiecznego 0,5% żaru)
  }
  E.at = nowMs;
  E.v = 1 - E.heat;
}

const _org = { x: 0, y: 0 };
export function syncShipModels3D(p) {
  _gameDrawsProxyModels = true;
  _frame++;
  const nowMs = Core3D.frameNowMs();
  if (_powerNodes) _powerNodes.time.value = (nowMs * 0.001) % 3600;
  _heightView = _cfg.view3D || cameraTilt(RenderWorld.camera) > 0;
  ModelHeight.active = _heightView;   // rejestr wysokości obrazu dla efektów (src/3d/modelHeight.js)
  // skóry modeli z Blendera w kolejce — porcje w budżecie klatki (przed rysunkiem: gotowa skóra wchodzi od tej klatki)
  if (_skinJobs.length) pumpSkinJobs();
  let shown = 0;
  // Partie wież: liczniki na zero i początek przy kamerze (x, −y świata gry) — rekordy tej klatki względem niego.
  const batches = Core3D.scene ? turretBatches() : _batches;
  const lamps = batches ? turretLamps() : null;
  // światła własne modeli w siatce świateł (lampy pokładowe, reflektory, nawigacyjne) — kolejka tej klatki
  beginShipModelLights(RenderWorld.camera, p.zoom);
  if (batches) {
    sceneOriginNearCamera(_org);
    batches.begin(_org.x, _org.y);
    if (lamps) lamps.begin();
  }
  {
    const dt = Math.max(0, Number(p.dt) || 0);
    for (const e of p.entities) {
      if (!e || e.dead) continue;
      const hull = liveHull(e);
      const id = hull ? shipModel3DIdFor(e) : null;
      const recs = !e.isWreck && p.turrets?.recordsFor ? p.turrets.recordsFor(e) : null;
      const nRecs = recs ? recs.length : 0;
      e.__model3D = !!id;
      if (!id && nRecs === 0) continue;
      // drugi argument: egzemplarz był w kadrze w poprzedniej klatce (histereza zapasu kadru — worker, shipModelInView)
      if (p.inView && !p.inView(e, _instances.get(e)?.frame === _frame - 1)) continue;
      let inst = _instances.get(e);
      if (!inst) inst = createInstance(e);
      inst.frame = _frame;
      setInstanceModel(inst, id);
      // Poza: początek ciała i kąt jak skóra sprite'a (hexShips3D.updateBeamSkinMesh).
      const pose = p.poseOf ? p.poseOf(e) : null;
      const ex = pose ? pose.x : (e.pos ? e.pos.x : e.x);
      const ey = pose ? pose.y : (e.pos ? e.pos.y : e.y);
      const angle = pose ? pose.angle : (Number(e.angle) || 0);
      const theta = -(angle + hullSpriteRotation(e));
      const c = Math.cos(theta), s = Math.sin(theta);
      let ox = ex, oy = -ey, scx = 0, scy = 0, k = spriteScale(e);
      if (hull) {
        const ax = HullBodies.anchorLocalX(hull), ay = HullBodies.anchorLocalY(hull);
        ox = ex - (c * ax - s * ay);
        oy = -ey - (s * ax + c * ay);
        scx = hull.body.latticeMin.x + hull.anchorDX;
        scy = hull.body.latticeMin.y + hull.anchorDY;
        k = hull.scale;
      }
      inst.root.position.set(ox, oy, 0);
      inst.root.rotation.set(0, 0, theta);
      inst.modelGroup.position.set(scx, scy, 0);
      inst.modelGroup.scale.setScalar(k);
      // Kadłub: skóra FFD (zapas — bryła sztywna, gdy brak miejsca w polu).
      if (id && inst.assets?.ready) {
        // Holownik serwisowy pod statkiem na pokładzie (__skinZ < 0 / __carriedBy — serviceTugGame.js).
        const slab = e.__skinZ < 0 ? SLAB_HULL_UNDER : (e.__lightMate ? SLAB_HULL_OVER : SLAB_HULL);
        // poziom szczegółów wg długości okrętu na ekranie (px na j. świata w miejscu okrętu × długość modelu)
        const am = inst.assets;
        if (am.lodGeo) {
          const zpx = p.zoomAt ? p.zoomAt(ex, ey) : (Number(p.zoom) || 1);
          const Q = shipGlbQuality(shipGeometryQuality());
          const pxLen = am.lenModel * k * zpx;
          const lod = shipGlbLodFor(inst.lod, pxLen, _lodForce, Q);
          // długość okrętu w px BUFORA (skala renderu z opcji i rozdzielczości dynamicznej) — progi wariantów zbliżenia
          const bufLen = pxLen * (Core3D.pxScale || 1);
          // z bliska przy geometrii „Wysokiej” — pełna geometria (gdy plik już doszedł); wariant `shipFullPx`: dopiero od
          // `_fullFromPx` px bufora (niżej LOD0), histereza jak poziomów
          let slot = lod;
          if (lod === 0 && Q.full && am.lodGeo[FULL_SLOT]) {
            if (!(_fullFromPx > 0) || _lodForce === 0) slot = FULL_SLOT;
            else if (bufLen >= (inst.slot === FULL_SLOT ? _fullFromPx * (1 - Q.hysteresis) : _fullFromPx)) slot = FULL_SLOT;
          }
          // wariant `selfShadow`: mniej próbek cienia własnego okrętu dużego na ekranie (0 — liczba domyślna)
          inst.selfSteps = _selfCheapSteps > 0 && bufLen >= SELF_SHADOW_CHEAP_PX ? _selfCheapSteps : 0;
          inst.lod = lod;
          if (slot !== inst.slot) {
            inst.slot = slot;
            if (inst.hullMesh) inst.hullMesh.geometry = am.lodGeo[slot];
          }
        }
        // krok D: odgięte płatki i wybrzuszenie wychodzą ponad pokład / pod dno — warstwa głębi z zapasem (tylko z odkształceniem)
        const zm = _woundLook.depth && am.lodGeo ? DEFORM_SLAB_MARGIN * (inst.assets.maxZ - inst.assets.minZ) * k : 0;
        setSlab(inst.slab, inst.assets.minZ * k - zm, inst.assets.maxZ * k + zm, slab);
        const skinState = syncSkin(inst, hull);
        inst.skinState = skinState; inst.diagHull = hull;
        // -1 — wrak / odłam, którego skóra jeszcze się buduje: bez obrazu kadłuba (nie pełna sztywna bryła)
        const skinned = skinState === true;
        if (inst.hullMesh) inst.hullMesh.visible = skinState === false;
        if (skinState === -1 && inst.skinMesh) inst.skinMesh.visible = false;
        // cień własny (shipLight3D.tsl.js): pozycja geometrii → układ modelu; najmniejszy poziom szczegółów bez cienia
        const hmOn = !am.lodGeo || inst.lod < 2;
        if (inst.hullMesh) { inst.hullMesh.userData.hmScale = hmOn ? 1 : 0; inst.hullMesh.userData.selfSteps = inst.selfSteps; }
        if (inst.skinMesh) {
          inst.skinMesh.userData.hmScale = hmOn ? 1 / (k || 1) : 0; inst.skinMesh.userData.selfSteps = inst.selfSteps;
          // krok D: głębia zgniotu i ran tylko na skórze z dość gęstą siatką (LOD0 i pełna geometria modeli z Blendera)
          inst.skinMesh.userData.deform = _woundLook.depth && am.lodGeo && (inst.slot === 0 || inst.slot === FULL_SLOT) ? 1 : 0;
        }
        if (_woundLook.interior === 'off') {
          syncCutWalls(inst, hull, skinned && _cfg.view3D);
          hideWoundInterior(inst);
        } else {
          if (inst.cut?.mesh && inst.cut.mesh.visible) inst.cut.mesh.visible = false;
          syncWoundInterior(inst, hull, skinned);
        }
        // stan zasilania okrętu → światła palety modelu (okna mostka, rdzeń, lampy) i kule lamp modelu
        syncEntityPower(inst, e, nowMs);
        syncEngineGlow(inst, e, nowMs);
        // światła własne okrętu w siatce (poza renderu kadłuba — ta sama co model)
        noteShipModelLights(e, ex, ey, angle, inst);
        const lm = inst.lightMesh;
        if (lm) {
          lm.visible = !e.isWreck;
          lm.userData.lightT = nowMs * 0.001;
          lm.userData.lightsOn = !e.lightsOff && inst.pwrNav;
          lm.userData.roadOn = !e.roadLightsOff && inst.pwrFlood;
        }
      } else {
        if (inst.skinMesh) inst.skinMesh.visible = false;
        if (inst.cut?.mesh) inst.cut.mesh.visible = false;
        hideWoundInterior(inst);
      }
      // Wieże 3D (rekordy partii).
      if (nRecs > 0 && batches) syncTurrets(inst, e, recs, ox, oy, c, s, scx, scy, k, dt, !!id, Number(p.zoom) || 1, p.zoomAt || null);
      // Korzeń egzemplarza niesie tylko bryłę modelu — bez niej (wieże na sprite'cie) nie ma czego liczyć.
      const showRoot = !!(id && inst.assets?.ready);
      if (inst.root.visible !== showRoot) inst.root.visible = showRoot;
      if (showRoot) inst.root.updateMatrixWorld(true);
      shown++;
    }
  }
  // Wieże proxy statków ruchu v2 (E17b): rekordy w spoczynku z klatki proxy (src/3d/proxyTurretFrame.js — proxy
  // rysuje się wcześniej w tej klatce), ten sam LOD, rodziny i warstwa głębi co wieże na sprite'cie NPC.
  if (batches && ProxyTurretFrame.count > 0) {
    const dt = Math.max(0, Number(p.dt) || 0);
    const zoom = Number(p.zoom) || 1;
    const list = ProxyTurretFrame.list;
    for (let i = 0; i < ProxyTurretFrame.count; i++) {
      const g = list[i];
      // Proxy z modelem z Blendera (ShipProxyBatch3D: g.modelId, g.k): wieże na pokładzie modelu — wysokość z mapy
      // pokładu i warstwa głębi „na modelu”, jak NPC po awansie (poza: środek sprite'a, θ = −kąt).
      const am = g.modelId && shipsOn() ? modelAssets(g.modelId) : null;
      if (am && am.ready) {
        g.holder.assets = am;
        const th = -g.view.angle;
        syncTurrets(g.holder, g.view, g.recs, g.view.x, -g.view.y, Math.cos(th), Math.sin(th), 0, 0, g.k || 1, dt, true, zoom, p.zoomAt || null);
      } else {
        g.holder.assets = null;
        syncTurrets(g.holder, g.view, g.recs, 0, 0, 1, 0, 0, 0, 1, dt, false, zoom, p.zoomAt || null);
      }
    }
  }
  if (batches) batches.end();
  syncProxyModels(p);
  if (lamps) {
    // Billboardy w płaszczyźnie gry (osie i skala ekranu wspólne z resztą CargoLights: kapsuły, łup, przeładunek).
    if (lamps.count > 0) {
      CARGO_LIGHT_VIEW.right.value.set(1, 0, 0);
      CARGO_LIGHT_VIEW.up.value.set(0, 1, 0);
    }
    lamps.commit(null, Core3D.viewZoom ? Core3D.viewZoom(Core3D.activeCam1) : (Number(p.zoom) || 1));
    lamps.mesh.position.set(batches.orgX, batches.orgY, 0);
  }
  // Dysze SIDE 3D — w każdym wariancie wyglądu (lista klatki od EngineVfxSystem).
  syncSideNozzles(p);
  // Encje nieobecne w tej klatce (zniknęły, poza kadrem, opcje wyłączone) — chowamy; martwe po chwili zwalniamy.
  for (const inst of _instances.values()) {
    if (inst.frame === _frame) continue;
    if (inst.root.visible) inst.root.visible = false;
    const h = inst.entity?.beamHull;
    const dead = inst.entity?.dead || (h && h.body?.dead);
    if (dead || _frame - inst.frame > 600) {
      if (dead && h?.__skin3D) { releaseHullSkinSlot(h); if (h.body) h.body.__skin3D = null; }
      disposeInstance(inst);
    }
  }
  return shown;
}

function spriteScale(e) {
  const v = e?.visual;
  const sc = (v && typeof v.spriteScaleX === 'number') ? v.spriteScaleX : (v && typeof v.spriteScale === 'number') ? v.spriteScale : 1;
  return Number.isFinite(sc) && sc > 0 ? sc : 1;
}

// ---------------------------------------------------------------------------
// MODELE PROXY STATKÓW RUCHU v2 (2026-12-03, „statki ruchu muszą mieć modele”): kadłub ruchu z modelem z Blendera
// (ShipProxyBatch3D: rama TN kadłuba — piraci na modelu TN w czerwieni) rysuje się bryłą sztywną swojego poziomu
// szczegółów w partii (proxyModelBatch3D.js): jeden rysunek na model i poziom, jeden materiał i pipeline dla wszystkich.
// Poziom wg długości na ekranie z histerezą per proxy — te same progi co modele NPC (shipGlbLodFor), więc awans proxy →
// NPC i powrót nie zmieniają poziomu w kadrze. Bez skóry FFD (proxy nie ma kadłuba belek: bez wgnieceń i dziur —
// rany ma dopiero NPC po awansie, jak skóra sprite'a proxy). Paleta z listy wspólnego grafu (SHARED_PALETTES).
// ---------------------------------------------------------------------------
let _proxyMat = null;
function proxyModelMaterial() {
  if (!_proxyMat) {
    _proxyMat = createProxyModelMaterial(SHARED_PALETTES);
    // siły tonu, brudu i AO jak wspólne grafy modeli (flagi adresu, setShipModels3DLook)
    const pu = _proxyMat.userData.uniforms;
    for (const k of ['tone', 'dirt', 'ao', 'grime']) if (pu?.[k] && Number.isFinite(_shadeLook[k])) pu[k].value = _shadeLook[k];
    applyShipEnv(_proxyMat);
    applySunShadowToBuiltinMaterial(_proxyMat);
    // światło modeli (wariant D, shipLight3D.tsl.js) jak modele NPC — awans proxy → NPC nie zmienia światła w kadrze;
    // bez cienia własnego (partia bez mapy wysokości per model — jak wieże i dysze SIDE)
    applyShipLighting(_proxyMat);
  }
  return _proxyMat;
}
const _proxyBatches = new Map(); // `${id}@${lod}` → ProxyModelBatch
const _proxyRec = proxyModelInstanceScratch();
const _proxyOrg = { x: 0, y: 0 };
let _proxyShown = 0;
let _proxyDraws = 0;
const _proxyLods = [0, 0, 0];

function proxyBatch(id, lod, src) {
  const key = `${id}@${lod}`;
  let b = _proxyBatches.get(key);
  if (!b || b.src !== src) {
    if (b && b.mesh.parent) b.mesh.parent.remove(b.mesh);
    b = new ProxyModelBatch(Core3D.scene, proxyModelMaterial(), src, `proxy ruchu 3D: ${id} LOD${lod}`);
    _proxyBatches.set(key, b);
  }
  return b;
}

function paletteIndexOf(paint) {
  const i = SHARED_PALETTES.indexOf(SHIP_GLB_PALETTES[paint] || SHIP_GLB_PALETTES.tn);
  return i < 0 ? 0 : i;
}

function syncProxyModels(p) {
  _proxyShown = 0;
  _proxyLods[0] = _proxyLods[1] = _proxyLods[2] = 0;
  const F = ProxyModelFrame;
  if (!_proxyBatches.size && (F.count === 0 || !Core3D.scene)) return;
  sceneOriginNearCamera(_proxyOrg);
  for (const b of _proxyBatches.values()) b.begin(_proxyOrg.x, _proxyOrg.y);
  if (shipsOn() && Core3D.scene) {
    const T = _proxyRec;
    const zoom = Number(p.zoom) || 1;
    for (let i = 0; i < F.count; i++) {
      const r = F.list[i];
      const am = modelAssets(r.modelId);
      if (!am || !am.ready) continue;
      const k = r.k || 1;
      let src = am.geometry;
      if (am.lodGeo) {
        const zpx = p.zoomAt ? p.zoomAt(r.x, r.y) : zoom;
        r.lod = shipGlbLodFor(r.lod, am.lenModel * k * zpx, _lodForce);
        src = am.lodGeo[r.lod];
        _proxyLods[r.lod]++;
      }
      const th = -r.angle;
      T.x = r.x - _proxyOrg.x;
      T.y = -r.y - _proxyOrg.y;
      T.k = k;
      T.cos = Math.cos(th);
      T.sin = Math.sin(th);
      T.palette = paletteIndexOf(r.paint);
      T.zb = am.minZ * k;
      T.zt = Math.max(am.maxZ * k, T.zb + 1e-3);
      T.lo = SLAB_HULL.lo;
      T.hi = SLAB_HULL.hi;
      proxyBatch(r.modelId, am.lodGeo ? r.lod : 0, src).push(T);
      _proxyShown++;
    }
  }
  _proxyDraws = 0;
  for (const b of _proxyBatches.values()) { b.end(); _proxyDraws += b.draws; }
}

// Rysunek samodzielny (dema na Core3D bez syncShipModels3D — ShipProxyBatch3D.end woła go co klatkę): gra rysuje partie
// w syncShipModels3D (po wieżach, z zoomAt kamer 3D), więc po pierwszym jej wywołaniu hak nic nie robi.
let _gameDrawsProxyModels = false;
ProxyModelFrame.drawStandalone = (zoom) => {
  if (!_gameDrawsProxyModels) syncProxyModels({ zoom });
};

/** Partie modeli proxy (testy, harness): rysunki, proxy w kadrze, poziomy szczegółów. */
export function proxyModels3DStats() {
  return { shown: _proxyShown, draws: _proxyDraws, batches: _proxyBatches.size, lods: _proxyLods.slice() };
}

// Wieża mniejsza na ekranie (promień sylwetki Turret2D × zoom) — bez modelu, jak na kanwie (z daleka wieża ma
// 1–2 px, a jej wierzchołki i rekord nic nie wnoszą).
export const TURRET3D_HIDE_PX = 2.0; // = TURRET_HIDE_PX Turret2D (kanwa od tego progu też nie rysuje)

// Rekord instancji wieży (pola — bez wywołań z liczbami double w gorącej pętli).
const _rec = turretInstanceScratch();

/**
 * Klasa skali wieży 3D (WEAPON_TIER_SCALE): gracz — Capital; NPC — klasa kadłuba (decyzja użytkownika 2026-12-03),
 * ta sama co rekordy Turret2D i punkty wylotu, więc błysk wychodzi z końca lufy. Jedno źródło: `getEntityWeaponTier`
 * — strona liczy z encji gry (tryb off), worker czyta `weaponTier` lustra (migawka pakuje klasę policzoną na stronie),
 * proxy ruchu v2 — `weaponTier` widoku z kadłuba ruchu (shipProxyBatch3D.js). Liczona tylko przy tworzeniu stanu wieży.
 */
export function turretTier3D(e) {
  if (!e || e.isPlayer) return 'Capital';
  return e.weaponTier || getEntityWeaponTier(e);
}

function syncTurrets(inst, e, recs, ox, oy, c, s, scx, scy, k, dt, onModel, zoom, zoomAt) {
  const hull3D = onModel ? inst.assets?.hull : null;
  const slab = onModel ? SLAB_TURRET_ON_MODEL : SLAB_TURRET_ON_SPRITE;
  const B = _batches;
  const T = _rec;
  const lamps = _lamps;
  const LT = TURRET_LAMP_TUNE;
  // pierścień obraca się z kadłubem (θ), obudowa i lufy z kursem lufy
  T.hullCos = c;
  T.hullSin = s;
  // Wysokość obrazu okrętu (__skinZ: holownik pod statkiem, fregata zwiadu w luku / nad Atlasem) — wieże z nim.
  const dz = Number(e.__skinZ) || 0;
  T.lo = slab.lo + dz;
  T.hi = slab.hi + dz;
  for (let i = 0; i < recs.length; i++) {
    const rec = recs[i];
    const fam = WEAPON3D_FAMILY[rec.weaponId];
    if (!fam) continue;
    const z = zoomAt ? zoomAt(rec.wx, rec.wy) : zoom;
    // promień sylwetki wieży na ekranie [px] (Turret2D spec.r × skala × zoom; kamery 3D — z perspektywy w miejscu wieży)
    const rpx = (Number(rec.spec?.r) || 10) * (Number(rec.scale) || 1) * z;
    if (rpx < TURRET3D_HIDE_PX) continue;
    let t = inst.turrets.get(rec.key);
    if (!t || t.weaponId !== rec.weaponId) {
      t = new TurretState(fam, rec.weaponId, turretTier3D(e));
      t.key = rec.key;
      inst.turrets.set(rec.key, t);
    }
    t.seen = _frame;
    // Maskowanie: wieża znika razem z komórką kadłuba pod sobą (lustro wzoru z shadera).
    if (e.__cloakLook && entityCloakVisAt(e, rec.wx, rec.wy) < 0.5) continue;
    // Pokład pod wieżą (model): świat (x, −y) → układ ciała (odwrotny obrót) → grupa modelu (środek i skala sprite'a).
    let hzs = 0;
    if (hull3D && hull3D.heightAt) {
      const dx = rec.wx - ox, dy = -rec.wy - oy;
      const hz = hull3D.heightAt((c * dx + s * dy - scx) / k, (-s * dx + c * dy - scy) / k);
      if (Number.isFinite(hz)) hzs = hz;
    }
    const kick = Math.max(0.1, Number(rec.recoil) || 0.1);
    const recoil01 = rec.state ? (Number(rec.state.barrel) || 0) / kick : 0;
    const back = t.pose(recoil01, dt);
    const K = t.scale * k;
    const zb = hzs * k;
    // Kurs lufy z rekordu (świat gry, y w dół): α = −kąt w układzie sceny.
    T.x = rec.wx - B.orgX;
    T.y = -rec.wy - B.orgY;
    T.z = zb;
    T.scale = K;
    T.yawCos = Math.cos(rec.ang);
    T.yawSin = -Math.sin(rec.ang);
    T.pitchCos = t.pitchCos;
    T.pitchSin = t.pitchSin;
    T.back = back;
    T.spin = t.spin;
    T.zb = zb;
    T.zt = Math.max(zb + t.height * K, zb + 1e-3);
    // Lampka gotowości (kod z rekordu — gra): akcenty wyłączonego okrętu przygasają, lampka w kolorze stanu.
    const code = rec.ready | 0;
    T.glow = t.glowTo(code, dt);
    // wylot lufy nad płaszczyzną (turretMuzzleZ — błysk i pocisk w kamerach 3D i w kamerze pochylonej)
    t.wx = rec.wx;
    t.wy = rec.wy;
    t.muzzleZ = zb + t.muzzleK * K;
    t.shown = _frame;
    // Rodzina z Blendera w trybie AUTO: z bliska LOD0, przy oddalaniu LOD1 (histereza — weaponGlbLodFor).
    let lod = 0;
    if (t.autoLod) { lod = weaponGlbLodFor(t.lod, rpx); t.lod = lod; }
    B.family(fam, lod).push(T);
    if (lamps && rpx >= LT.minTurretPx && turretLampColor(code, _lampRgb)) {
      // Na tyle obudowy (wstecz od kursu lufy), nad wieżą: z góry — nad jej warstwą głębi (T.hi), kamery 3D i kamera
      // pochylona — nad bryłą (z warstwy przy pochyleniu wisiałaby 0,64·zt pod wieżą).
      const R2 = (Number(rec.spec?.r) || 10) * (Number(rec.scale) || 1);
      const back = LT.back * R2;
      const lz = _heightView ? T.zt + LT.lift : T.hi + LT.lift;
      // rozmiar ∝ wieży (bez stałego minimum, które przy oddaleniu robiło z lampki plamę większą od wieży), z daleka gaśnie
      const lr = Math.min(LT.maxPx, Math.max(LT.minPx, rpx * LT.frac)) / Math.max(1e-4, z);
      const fadeIn = Math.min(1, (rpx - LT.minTurretPx) / Math.max(1e-3, (LT.fullTurretPx || LT.minTurretPx) - LT.minTurretPx));
      const k = fadeIn > 0 ? fadeIn : 0;
      lamps.push(T.x - T.yawCos * back, T.y - T.yawSin * back, lz, lr, _lampRgb[0] * k, _lampRgb[1] * k, _lampRgb[2] * k, 0);
    }
  }
  // Stan wież niewidzianych od 300 klatek (zdjęta broń, odcięta część) — przegląd co 64 klatki.
  if ((_frame & 63) === 0) {
    for (const t of inst.turrets.values()) if (_frame - t.seen > 300) inst.turrets.delete(t.key);
  }
}

/**
 * Kamery 3D i kamera pochylona: wysokość lufy (z świata) wieży 3D encji najbliższej punktowi (x, y gry) — błysk wylotu
 * (WeaponFx.muzzleZOf) i start pocisku; bez wieży (broń wbudowana, np. Hexlance) — pokład modelu w punkcie (`heightAt`),
 * bez mapy wysokości — połowa wysokości modelu; w kamerze z góry 0 (tam wysokość efektu nie zmienia miejsca w kadrze).
 */
export function turretMuzzleZ(entity, x, y) {
  if (!_heightView || !entity) return 0;
  const inst = _instances.get(entity);
  if (!inst) return 0;
  let best = null, bd = Infinity;
  for (const t of inst.turrets.values()) {
    if (t.shown !== _frame || !Number.isFinite(t.muzzleZ)) continue;
    const dx = t.wx - x, dy = t.wy - y;
    const d = dx * dx + dy * dy;
    if (d < bd) { bd = d; best = t; }
  }
  if (best) return best.muzzleZ;
  return instDeckZ(inst, x, y);
}

/** Pokład modelu egzemplarza w punkcie (x, y gry), z świata: mapa wysokości rzutu z góry; bez niej — połowa wysokości. */
function instDeckZ(inst, x, y) {
  if (!inst.assets) return 0;
  const k = inst.modelGroup.scale.x || 1;
  const hull3D = inst.assets.hull;
  if (hull3D && hull3D.heightAt) {
    // świat (x, −y) → układ ciała (odwrotny obrót) → grupa modelu (środek i skala sprite'a) — jak pokład pod wieżą
    const th = inst.root.rotation.z, c = Math.cos(th), s = Math.sin(th);
    const dx = x - inst.root.position.x, dy = -y - inst.root.position.y;
    const hz = hull3D.heightAt((c * dx + s * dy - inst.modelGroup.position.x) / k, (-s * dx + c * dy - inst.modelGroup.position.y) / k);
    if (Number.isFinite(hz)) return Math.max(0, hz * k);
  }
  return Math.max(0, inst.assets.maxZ * 0.5 * k);
}

/**
 * Góra modelu encji w punkcie (x, y gry) — pokład pod punktem (trafienia, odłamki, łuki ran, obudowa rdzenia; rejestr
 * `ModelHeight.topFn`). Tylko obraz z wysokością (kamera pochylona, kamery 3D), encja z modelem w tej albo poprzedniej
 * klatce; inaczej 0. Wraki z modelem rodu — tak samo (egzemplarz encji wraku).
 */
export function modelTopAtImpl(entity, x, y) {
  if (!_heightView || !entity) return 0;
  const inst = _instances.get(entity);
  if (!inst || !inst.assets?.ready || _frame - inst.frame > 1) return 0;
  return instDeckZ(inst, x, y);
}
ModelHeight.topFn = modelTopAtImpl;
ModelHeight.muzzleFn = turretMuzzleZ;

// ---------------------------------------------------------------------------
// OSIE DYSZ MAIN (2026-12-03, prośba użytkownika: „dysze main wciąż są płaskie — przykład flagowiec”; hak
// src/3d/nozzleAxis.js). W obrazie z wysokością (kamera pochylona, kamery 3D) struga MAIN, wylot dzwonu i iskry
// wychodzą z osi dzwonu modelu, a głębię strugi liczy ta sama warstwa co kadłub (`minZ` / `maxZ` modelu). Oś pod markerem
// dyszy edytora: modele z Blendera — tabela wylotów z raportu eksportu (src/data/mainNozzleAxes.js; bez wpisu — oś
// eksportu z = 0), modele z budowniczego — ich lista dysz (`hull.nozzles`, z), bez dopasowania — połowa burty
// (jak dysze SIDE). Pamięć per źródło dyszy i model. Z góry (`?izo=0`) hak odpowiada „nie” — dawna struga.
// ---------------------------------------------------------------------------
const _mainAxis = new WeakMap(); // źródło dyszy MAIN → { id, z } (j. modelu)

function mainNozzleAxisShip(e, out) {
  if (!(_cfg.view3D || cameraTilt(RenderWorld.camera) > 0)) return false;
  const id = heightModelIdOf(e);
  if (!id) return false;
  const a = modelAssets(id);
  if (!a || !a.ready) return false;
  const hull = liveHull(e);
  out.id = id;
  out.k = e.isTrafficProxy === true ? (Number(e.proxyModelK) || 1) : hull ? hull.scale : spriteScale(e);
  out.zb = a.minZ;
  out.zt = a.maxZ;
  return true;
}

function mainNozzleAxisZ(id, src, ox, oy) {
  const c = src ? _mainAxis.get(src) : null;
  if (c && c.id === id) return c.z;
  const h = modelAssets(id)?.hull;
  let z = 0;
  if (h) {
    const mx = Number(ox) || 0, my = -(Number(oy) || 0);
    const glb = h.source === 'glb';
    const fromList = nearestNozzleAxisZ(glb ? MAIN_NOZZLE_AXES[id] : h.nozzles, mx, my);
    if (Number.isFinite(fromList)) z = fromList;
    else if (glb) z = MAIN_NOZZLE_AXIS_Z_GLB;
    else if (h.heightAt) {
      const deck = Number(h.deckZ) || 0;
      const top = h.heightAt(mx, my);
      z = 0.5 * Math.max(0, Math.min(Number.isFinite(top) ? top : deck, deck));
    }
  }
  if (src) _mainAxis.set(src, { id, z });
  return z;
}

NozzleAxis.ship = mainNozzleAxisShip;
NozzleAxis.mainZ = mainNozzleAxisZ;
// dysze SIDE: oś dzwonu modelu dyszy (syncSideNozzles: podstawa = oś − SIDE_THRUSTER_AXIS_Z · R; funkcja niżej, hoisting)
NozzleAxis.sideZ = (id, src, ox, oy) => nozzleAxisOnModel(id, src, ox, oy);

// ---------------------------------------------------------------------------
// Dysze SIDE 3D (model: thrusters/sideThruster3D.js, partia: thrusterBatch3D.js). Rekordy z SideNozzleFrame — oś
// obrotu (marker), kierunek podstawy i wydechu, promień wylotu, ciąg i żar liczy EngineVfxSystem w tej samej pętli co
// płomień SIDE (maskowanie i odpadanie z kadłubem już tam). Tu: kadr, LOD, wysokość i warstwa głębi (sprite / model),
// farba z profilu kadłuba.
// ---------------------------------------------------------------------------
/** Pół szerokości sponsonu na ekranie [px], poniżej której dysza nie ma modelu (jak wieże: TURRET3D_HIDE_PX). */
export const SIDE_NOZZLE3D_HIDE_PX = 2.0;
// Ten sam próg w promieniu wylotu — dla LOD przy źródle (EngineVfxSystem nie wpisuje na listę klatki dysz okrętu,
// które i tak odpadłyby niżej). Zapas 0,1% w dół: dysza z granicy trafia na listę i rozstrzyga ją test w
// syncSideNozzles (promień na liście jest we float32).
SideNozzleFrame.modelMinPx = 0.999 * SIDE_NOZZLE3D_HIDE_PX / SIDE_THRUSTER_HALF_WIDTH;
const _nozzleRec = sideThrusterInstanceScratch();
const _nozzleMount = new WeakMap(); // obiekt dyszy → { id, z } — oś dzwonu na modelu (j. modelu, skala 1)
const _nozzlePal = new WeakMap();   // encja → { pola profilu, pal }
let _nozzleSerial = -1;
let _nozzleShown = 0;
const _nozzleOrg = { x: 0, y: 0 };

// Farba z profilu kadłuba (Terra Nova biel, Atlas szary, frachtowce szary cywilny, piraci rdza). Pamięć per encja
// po polach profilu (dawniej klucz-napis składany dla każdego okrętu w każdej klatce).
function nozzlePalette(e) {
  const m = e.model3DProfileId, f = e.shipFrame, h = e.activeHullId, t = e.type, pir = !!e.isPirate;
  let c = _nozzlePal.get(e);
  if (!c || c.m !== m || c.f !== f || c.h !== h || c.t !== t || c.pir !== pir) {
    c = { m, f, h, t, pir, pal: sideThrusterPaletteFor(m || resolveEntityHullProfileId(e)) };
    _nozzlePal.set(e, c);
  }
  return c.pal;
}

// Oś dzwonu na modelu 3D: połowa wysokości burty pod markerem (z = 0 — płaszczyzna gry); raz na dyszę i model.
function nozzleAxisOnModel(id, src, ox, oy) {
  const c = src ? _nozzleMount.get(src) : null;
  if (c && c.id === id) return c.z;
  const h = modelAssets(id)?.hull;
  let z = 0;
  if (h?.heightAt) {
    const deck = Number(h.deckZ) || 0;
    const top = h.heightAt(ox, -oy);
    z = 0.5 * Math.max(0, Math.min(Number.isFinite(top) ? top : deck, deck));
  }
  if (src) _nozzleMount.set(src, { id, z });
  return z;
}

function syncSideNozzles(p) {
  const F = SideNozzleFrame;
  const fresh = F.serial !== _nozzleSerial;
  _nozzleSerial = F.serial;
  _nozzleShown = 0;
  if (!F.enabled || !fresh || F.count === 0 || !Core3D.scene) {
    if (_nozzles) { _nozzles.begin(0, 0); _nozzles.end(); }
    return;
  }
  const B = nozzleBatch();
  sceneOriginNearCamera(_nozzleOrg);
  B.begin(_nozzleOrg.x, _nozzleOrg.y);
  const T = _nozzleRec;
  const zoom = Number(p.zoom) || 1;
  const zoomAt = p.zoomAt || null;
  const height = buildSideThrusterArrays().height;
  let lastE = null, ok = false, modelId = null, k = 1, pal = 0;
  for (let i = 0; i < F.count; i++) {
    const e = F.entity[i];
    if (e !== lastE) {
      lastE = e;
      ok = !!e && !e.dead && (!p.inView || p.inView(e));
      if (ok) {
        modelId = heightModelIdOf(e);
        const h = liveHull(e);
        k = e.isTrafficProxy === true ? (Number(e.proxyModelK) || 1) : h ? h.scale : spriteScale(e);
        pal = nozzlePalette(e);
      }
    }
    if (!ok) continue;
    const R = F.radius[i];
    const zpx = zoomAt ? zoomAt(F.x[i], -F.y[i]) : zoom;
    if (R * SIDE_THRUSTER_HALF_WIDTH * zpx < SIDE_NOZZLE3D_HIDE_PX) continue;
    // Sprite: sponson na płaszczyźnie sprite'a. Model: oś dzwonu w połowie burty (sponson w kadłubie — z góry
    // warstwa głębi i tak kładzie dyszę nad kadłubem, z boku w kamerach 3D dzwon wychodzi z burty).
    let zb = 0;
    let slab = SLAB_NOZZLE_ON_SPRITE;
    if (modelId) {
      zb = nozzleAxisOnModel(modelId, F.source[i], F.ox[i], F.oy[i]) * k - SIDE_THRUSTER_AXIS_Z * R;
      slab = SLAB_NOZZLE_ON_MODEL;
    }
    T.x = F.x[i] - B.orgX;
    T.y = F.y[i] - B.orgY;
    T.z = zb;
    T.scale = R;
    T.baseCos = F.baseX[i];
    T.baseSin = F.baseY[i];
    T.dirCos = F.dirX[i];
    T.dirSin = F.dirY[i];
    T.throttle = F.throttle[i];
    T.heat = F.heat[i];
    T.palette = pal;
    T.zb = zb;
    T.zt = zb + height * R;
    T.lo = slab.lo;
    T.hi = slab.hi;
    B.push(T);
  }
  B.end();
  _nozzleShown = B.count;
}

// ---------------------------------------------------------------------------
// Rozgrzewka (rejestr Core3D.warmup, ekran ładowania): modele obecne w świecie (lista od gry) — bryła
// sztywna, skóra, partia wież (jeden program na wszystkie rodziny) i partia dysz SIDE, pass ortho (warstwa 0).
// ---------------------------------------------------------------------------
export function warmupShipModels3D(ids = []) {
  // Modele rysują też kamery 3D (niezależnie od opcji) — rozgrzewka zawsze.
  const out = [];
  {
    for (const id of ids) {
      const a = modelAssets(id);
      if (!a?.ready) continue;
      out.push(_warmHolder(a.geometry, a.material, true), _warmHolder(skinWarmGeometry(), a.skinMaterial, true));
      if (a.skinMaterialW) out.push(_warmHolder(skinWarmGeometry(), a.skinMaterialW, true));
      const lg = lightsGeometry(a);
      if (lg) out.push(_warmHolder(lg, lightMaterial()));
    }
    // ścianki przekroju (kamery 3D): ten sam układ atrybutów co syncCutWalls
    const cg = new THREE.BufferGeometry();
    cg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
    cg.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([1, 0, 0, 1, 0, 0, 1, 0, 0]), 3));
    cg.setAttribute('aLat', new THREE.BufferAttribute(new Float32Array(9), 3));
    out.push(_warmHolder(cg, cutMaterial(), true));
    // wnętrze ran (2026-12-08): tylne ściany poszycia (graf skóry na materiale wnętrza, strona tylna, bez cienia — jak
    // siatka syncWoundInterior) i ściany przekroju (układ atrybutów sectionGeometry; klony modeli — ten sam pipeline)
    out.push(_warmHolder(skinWarmGeometry(), interiorMaterial()));
    for (const id of ids) {
      const a = modelAssets(id);
      if (a?.ready) out.push(_warmHolder(skinWarmGeometry(), interiorMaterialFor(a)));
    }
    const sg = sectionGeometry(3);
    out.push(_warmHolder(sg, sectionBase(), true));
    for (const id of ids) {
      const a = modelAssets(id);
      if (a?.ready) out.push(_warmHolder(sg, sectionMaterialFor(a), true));
    }
  }
  {
    // partia wież: układ atrybutów i stan jak siatki partii (receiveShadow — w kluczu programu three)
    const fam = WEAPON3D_FAMILY.railgun_mk2 || Object.values(WEAPON3D_FAMILY).find(Boolean);
    if (fam) out.push(turretBatchWarmHolder(turretMaterial(), fam));
    // rodziny z Blendera w trybie AUTO: obie partie (LOD0 z bliska, LOD1 z daleka) — ten sam pipeline, ale geometria
    // rodziny (do ~47 tys. wierzchołków LOD0 Yamato) liczona i wysłana tu, nie w klatce pierwszego zbliżenia
    for (const f of weaponGlbFamilies().keys()) {
      if (!weaponGlbAutoLod(f)) continue;
      out.push(turretBatchWarmHolder(turretMaterial(), f, 0), turretBatchWarmHolder(turretMaterial(), f, 1));
    }
  }
  // partia dysz SIDE (rysowana w każdym wariancie wyglądu — sprite'y i modele)
  out.push(thrusterBatchWarmHolder(nozzleMaterial()));
  return out;
}

/**
 * Rozgrzewka partii modeli proxy statków ruchu: jeden pipeline (wspólny materiał i układ atrybutów wszystkich modeli i
 * poziomów) — trzymacz na geometrii pierwszego gotowego modelu z Blendera; przy okazji zasoby (geometrie poziomów)
 * wszystkich modeli z rejestru liczą się na ekranie ładowania, nie w klatce pierwszego statku ruchu w kadrze.
 */
export function warmupProxyModels3D() {
  let src = null;
  for (const id of Object.keys(SHIP_GLB_MODELS)) {
    if (shipGlbState(id) !== 'ready') continue;
    const a = modelAssets(id);
    if (a?.ready && !src) src = a.lodGeo ? a.lodGeo[SHIP_GLB_LODS - 1] : a.geometry;
  }
  return src ? [proxyModelWarmHolder(proxyModelMaterial(), src)] : [];
}

let _warmIds = () => [];
// Okręty z GLB: `?statkiGlb=0` — dawne modele ships3D (A/B).
let _shipGlbSearch = '';
try { _shipGlbSearch = RenderWorld.pageSearch || ''; } catch (e) { /* bez adresu */ }
// Myśliwce i bombowce z Blendera (assets/fighters3d, reguła `mysliwce`): bryły rodzajów przed wpisem rozgrzewki
// `myśliwce 3D` (faza 'after' — po tym czekaniu); `?mysliwceGlb=0` — bryły zastępcze.
const _glbLoad = Promise.all([
  loadWeaponGlbs(), loadShipGlbs({ enabled: shipGlbEnabled(null, _shipGlbSearch) }),
  loadFighterModels({ enabled: fighterModelsEnabled(_shipGlbSearch) }),
  loadShipInteriors({ enabled: shipGlbEnabled(null, _shipGlbSearch) })
]).then(([weapons, ships, fighters, interiors]) => ({ files: weapons.files, ships: ships.files, fighters: fighters.files, interiors: interiors.files }));
// `?statkiGeometria=wysoka` — pełna geometria od startu (bez czekania na opcję z rekordu obrazu)
if (shipGeometryQuality() === 'high') startFullGeometry();
// Mapa otoczenia modeli od razu przy imporcie (menu / init workera): materiał okrętu, który dostałby ją PO rozgrzewce,
// kompilowałby się od nowa (envMap zmienia program) — w grze, synchronicznie.
startShipEnv();

/**
 * Zasoby modeli przed startem gry (startGame, przed pierwszą klatką i rozgrzewką ekranu ładowania; worker — `prepare`):
 * pliki GLB broni i okrętów, modele myśliwców (fighterModels.js). Nie odrzuca; po `timeoutMs` gra rusza bez czekania (rodziny bez pliku — budowniczy
 * weapons3D.js; okręt, którego plik jeszcze idzie, rysuje skóra sprite'a, aż plik dojdzie).
 */
export function prepareShipModels3D({ timeoutMs = 8000 } = {}) {
  return Promise.race([_glbLoad, new Promise((r) => setTimeout(() => r({ timeout: true }), timeoutMs))]);
}
export function setShipModels3DWarmIds(fn) { if (typeof fn === 'function') _warmIds = fn; }
Core3D.warmup?.add({ name: 'modele 3D statków i broni', objects: () => warmupShipModels3D(_warmIds()), layer: 0, phase: 'loading' });
Core3D.warmup?.add({ name: 'modele 3D statków i broni (kamery 3D)', objects: () => warmupShipModels3D(_warmIds()), layer: 0, ortho: false, phase: 'loading' });
// Floty bojowe, które przylatują w trakcie gry (baza piratów misji 1, fale, wezwania wsparcia): materiały ich modeli
// (kamery 3D, „Statki 3D”). Pipeline'y wszystkich modeli są wspólne (stałe nazwy buforów palety —
// shipMaterials3D.tsl.js), zostaje sama budowa grafu (~1 s CPU na flotę) — w tle PO ekranie ładowania (phase
// 'after'): w kolejce ekranu ładowania wypierała za limit flush() skałę, bazę i niebo kamer 3D.
const WARM_FLEET = Object.keys(SHIP3D_MODELS).filter((id) => /^(terran|pirate)_/.test(id) || id === 'supercapital');
Core3D.warmup?.add({ name: 'modele 3D floty', objects: () => warmupShipModels3D(WARM_FLEET), layer: 0, phase: 'after' });
Core3D.warmup?.add({ name: 'modele 3D floty (kamery 3D)', objects: () => warmupShipModels3D(WARM_FLEET), layer: 0, ortho: false, phase: 'after' });
// Modele proxy statków ruchu (zapas floty w K-7 od pierwszej klatki kampanii) — ekran ładowania, obie kamery.
Core3D.warmup?.add({ name: 'modele 3D proxy ruchu', objects: warmupProxyModels3D, layer: 0, phase: 'loading', variant: WARIANT_INSTANCJI });
Core3D.warmup?.add({ name: 'modele 3D proxy ruchu (kamery 3D)', objects: warmupProxyModels3D, layer: 0, ortho: false, phase: 'loading', variant: WARIANT_INSTANCJI });
// Lampki gotowości wież: pula billboardów rysowana od pierwszej klatki gry (Atlas z wieżami) — ekran ładowania.
const lampWarm = () => { const l = turretLamps(); return l ? [l.mesh] : []; };
Core3D.warmup?.add({ name: 'lampki gotowości wież', objects: lampWarm, layer: 0, phase: 'loading', variant: WARIANT_INSTANCJI });
Core3D.warmup?.add({ name: 'lampki gotowości wież (kamery 3D)', objects: lampWarm, layer: 0, ortho: false, phase: 'loading', variant: WARIANT_INSTANCJI });

/** Stan ostatniej klatki: egzemplarze, widoczne (model albo wieże), wieże w partiach, skóry, rysunki partii. */
/**
 * Diagnostyka (harness `wnetrze-ran-gra.mjs`, etapy rozgrywki): egzemplarze tej klatki — czy kadłub rysuje SZTYWNA bryła
 * (`rigid` — pełny model bez ran), skóra FFD, stan `syncSkin` (true / false / −1), węzły ciała i komórki kratownicy skóry.
 */
export function shipModels3DDiag() {
  const out = [];
  for (const inst of _instances.values()) {
    if (inst.frame !== _frame || !inst.root.visible) continue;
    const h = inst.diagHull, e = inst.entity;
    out.push({
      model: inst.modelId, wrak: !!(e && (e.isWreck || e.wreck)), odlam: !!h?.isFragment, stan: inst.skinState,
      rigid: !!inst.hullMesh?.visible, skora: !!inst.skinMesh?.visible, wezly: h?.body?.activeNodes ?? null,
      komorek: inst.skinMesh?.userData?.lat ? latticeOccCount(inst.skinMesh.userData.lat) : null, lod: inst.lod, slot: inst.slot,
      x: Math.round(e?.x ?? e?.pos?.x ?? 0), y: Math.round(e?.y ?? e?.pos?.y ?? 0)
    });
  }
  return out;
}

export function shipModels3DStats() {
  let turrets = 0, skins = 0, visible = 0, hullTris = 0;
  const lods = [0, 0, 0, 0];
  const triOf = (g) => (g ? (g.index ? g.index.count : g.attributes.position.count) / 3 : 0);
  for (const inst of _instances.values()) {
    if (inst.frame !== _frame) continue;
    let n = 0;
    for (const t of inst.turrets.values()) if (t.shown === _frame) n++;
    if (!inst.root.visible && n === 0) continue;
    visible++;
    turrets += n;
    if (inst.skinMesh?.visible) { skins++; hullTris += triOf(inst.skinMesh.geometry); } else if (inst.hullMesh?.visible && inst.root.visible) hullTris += triOf(inst.hullMesh.geometry);
    if (inst.assets?.lodGeo && inst.root.visible && inst.slot >= 0) lods[inst.slot]++;
  }
  // skóry FFD zbudowane w pamięci (wszystkie modele, poziomy i kratownice — także okrętów poza kadrem): liczba i MB
  let skinGeos = 0, skinBytes = 0;
  for (const m of _models.values()) {
    if (!m?.skinGeo) continue;
    for (const e of m.skinGeo.values()) {
      if (!e?.geo) continue;
      skinGeos++;
      for (const a of Object.values(e.geo.attributes)) skinBytes += a.array ? a.array.byteLength : 0;
      if (e.geo.index) skinBytes += e.geo.index.array.byteLength;
    }
  }
  // wnętrze ran (2026-12-08): egzemplarze z tylnymi ścianami i ścianami przekroju w kadrze, wierzchołki ścian, rejestr ran-kul
  let woundInteriors = 0, woundWalls = 0, woundWallVerts = 0, woundSection = 0;
  for (const inst of _instances.values()) {
    const wi = inst.woundIn;
    if (!wi || inst.frame !== _frame || !inst.root.visible) continue;
    if (wi.interior?.visible) woundInteriors++;
    if (wi.mesh?.visible) { woundWalls++; woundWallVerts += wi.count || 0; if (wi.vol.on) woundSection++; }
  }
  const b = _batches;
  return {
    lights: { ...shipModelLightsStats() },
    skinGeos, skinMB: Math.round(skinBytes / 1048576),
    wounds: { look: shipWoundLook(), interiors: woundInteriors, walls: woundWalls, wallVerts: woundWallVerts, section: woundSection, registry: HullWoundHeights.stats() },
    instances: _instances.size, visible, turrets, skins, models: [..._models.keys()],
    // poziomy szczegółów modeli z Blendera (egzemplarze na LOD0 / 1 / 2 / pełnej), trójkąty kadłubów w klatce, kolejka
    // skór, ustawienie geometrii
    lods, hullTris, skinJobs: shipSkinJobsStats(), geometry: shipGeometryQuality(),
    turretDraws: b ? b.draws || 0 : 0, turretFamilies: b ? b.list.length : 0,
    proxyModels: _proxyShown, proxyModelDraws: _proxyDraws, proxyModelLods: _proxyLods.slice(),
    sideNozzles: _nozzleShown, sideNozzleDraws: _nozzles ? _nozzles.draws : 0
  };
}
