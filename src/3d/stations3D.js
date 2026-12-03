import * as THREE from 'three';
import { RenderWorld } from '../render/renderWorld.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { Core3D } from './core3d.js';
import { Destruction3D } from '../vfx/destruction3D.js';
// Losowość warstwy efektów (zadanie 23): wizualia nie zużywają Math.random gry — przebieg rozgrywki nie zależy od obrazu.
import { fxRandom } from './fx/fxRandom.js';
import { requestIdle } from './harmonogram.js';
import { WARP_WORLD_LENS, WARP_LENS_ANCHORS, lensAnchorPoint, lensWorldInFrame } from './warp/worldLens.js';

const loader = new GLTFLoader();
const templateCache = new Map();
const stationRecords = new Map();
// prepareStations3D / warmStationTemplates3D już było — szablon wczytany później rozgrzewa się w wolnej chwili.
let stationsWarmRequested = false;
// Faza wpisów rozgrzewki szablonów: ekran ładowania (prepareStations3D, przed flush) — bez fazy; szablony
// rozgrzewane w tle (tryb worker, szablon wczytany po limicie) — 'after'.
let stationsWarmPhase = null;

let stationKeySequence = 0;
const STATION_KEY_PROP = '__station3DKey';

const MODEL_URLS = {
  earth: [
    new URL('../stations/earth-station.glb', import.meta.url).href,
    new URL('../stations/Earth-station.glb', import.meta.url).href
  ],
  mars: [
    new URL('../stations/mars-station.glb', import.meta.url).href,
    new URL('../stations/Mars-station.glb', import.meta.url).href
  ],
  jupiter: [
    new URL('../stations/jupiter-station.glb', import.meta.url).href,
    new URL('../stations/Jupiter-station.glb', import.meta.url).href
  ],
  neptune: [
    new URL('../stations/neptune-station.glb', import.meta.url).href,
    new URL('../stations/Neptune-station.glb', import.meta.url).href
  ],
  // Stolica Unii Pasa na Ceres (src/data/smallBodies.js, 2026-10-12): bryła stacji Marsa — w grze wolna, bo port
  // ringu „Halo” zastąpił stację tej planety. Porównanie z góry (scripts/webgpu/male-ciala-gra.mjs): model Jowisza
  // czytał się jak ciemne „H” z bloków, model Marsa to wielka konstrukcja z kratownicami i oświetlonymi oknami —
  // stolica nie wygląda jak stacje Wenus czy Saturna (model Ziemi). Bryła Marsa jest ~7× większa od `r` stacji
  // (normalizacja obwiedni GLB), stąd małe `r` stolicy w smallBodies.js. Westa (huta) bierze model domyślny — kolejny
  // szablon GLB to ~20 MB więcej na ekranie ładowania (prepareStations3D).
  ceres: [
    new URL('../stations/mars-station.glb', import.meta.url).href,
    new URL('../stations/Mars-station.glb', import.meta.url).href
  ]
};

const STATION_PIVOT_DEFAULTS = Object.freeze({
  earth: Object.freeze({ x: 0, y: 0, z: 0 })
});

function isUse3DEnabled() {
  if (typeof window === 'undefined') return true;
  return window.USE_PLANET_STATIONS_3D !== false;
}

function getTemplate(stationId, path) {
  if (templateCache.has(path)) {
    return templateCache.get(path);
  }

  // loaded — Promise<boolean> (true = szablon gotowy, false = błąd): na nią czeka prepareStations3D (ekran ładowania).
  let resolveLoaded = null;
  const placeholder = { scene: null, materials: [], error: false, loading: true, warmed: false, loaded: null };
  placeholder.loaded = new Promise((resolve) => { resolveLoaded = resolve; });
  templateCache.set(path, placeholder);

  loader.load(
    path,
    (gltf) => {
      const scene = gltf.scene;
      const maxAnisotropy = Core3D.getMaxAnisotropy();

      const toRemove = [];

      scene.traverse((o) => {
        if (!o.isMesh) return;

        const name = o.name.toLowerCase();
        const isBackground = name.includes('planet') || name.includes('earth') ||
          name.includes('mars') || name.includes('jupiter') ||
          name.includes('neptune') || name.includes('clouds') ||
          name.includes('atmosphere') || name.includes('bg_') ||
          name.includes('background') || name.includes('sphere');

        if (isBackground && !name.includes('station') && !name.includes('base') && !name.includes('hub')) {
          toRemove.push(o);
          return;
        }

        o.castShadow = true;
        o.receiveShadow = false;
        o.frustumCulled = true;
        // Zasób szablonu: SkeletonUtils.clone współdzieli geometrię i materiały
        // między wszystkimi stacjami z tego modelu — destrukcja nie może ich
        // modyfikować ani zwalniać (Destruction3D klonuje materiały przed
        // wygaszaniem, DebrisManager pomija dispose oznaczonych zasobów).
        if (o.geometry) o.geometry.userData.__sharedTemplateAsset = true;

        const materials = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of materials) {
          if (!m) continue;
          m.userData.__sharedTemplateAsset = true;
          if (m.map) m.map.anisotropy = maxAnisotropy;

          m.roughness = 0.4;
          m.metalness = 0.6;
          m.envMapIntensity = 0.0;
          m.needsUpdate = true;
        }
      });

      toRemove.forEach(obj => {
        if (obj.parent) obj.parent.remove(obj);
      });

      placeholder.scene = scene;
      placeholder.materials = [];
      placeholder.loading = false;
      // wczytany po ekranie ładowania (limit prepareStations3D) — rozgrzewka w tle, zanim stacja wejdzie w kadr
      // (wypiek rozpadu szablonu to ~100 ms CPU — w wolnej chwili, nie w callbacku wczytania w środku klatki)
      if (stationsWarmRequested) requestIdle(() => warmStationTemplate(placeholder, path), { timeout: 2000 });
      resolveLoaded(true);
    },
    undefined,
    (err) => {
      console.warn('GLTFLoader error loading station:', path, err);
      placeholder.error = true;
      placeholder.loading = false;
      resolveLoaded(false);
    }
  );

  return placeholder;
}

// ── Rozgrzewka stacji na ekranie ładowania (zadanie 25a) ──────────────────────────────────────────
// Pierwsza stacja danego modelu w kadrze kompilowała w grze materiały GLB (pass FG i pass mapy cienia — pipeline'y
// synchronicznie, budowy NodeBuilder), wypiekała rozpad (~115 ms CPU w pierwszej klatce gry) i zlecała rozgrzewkę
// rozpadu, której pipeline'y proces GPU kompilował jeszcze kilkanaście klatek później (przestoje 120–210 ms).
// Klony (SkeletonUtils.clone) dzielą z szablonem geometrię i materiały, więc wszystko to robi się RAZ na szablonie:
// warstwa FG jak klony (klucze rozgrzewki rozpadu zawierają warstwę), wypiek + rozgrzewka rozpadu
// (Destruction3D.prebake), pass FG szablonu i pass mapy cienia (rejestr Core3D.warmup — flush() ekranu ładowania
// czeka na pipeline'y; tekstury GLB wgrywa kompilacja wiązań). Potem bryły stacji (initStations3D) — pierwsza
// klatka gry tylko je ustawia. Szablon nigdy nie trafia do sceny.
function warmStationTemplate(entry, path) {
  if (!entry || entry.warmed || !entry.scene) return false;
  entry.warmed = true;
  const root = entry.scene;
  Core3D.enableForeground3D(root);
  root.updateMatrixWorld(true);
  Destruction3D.prebake(root);
  const reg = Core3D.warmup;
  if (reg && typeof reg.add === 'function') {
    const name = String(path).split('/').pop();
    const phase = stationsWarmPhase ? { phase: stationsWarmPhase } : null;
    const a = reg.add({ name: `stacje: bryła ${name}`, objects: root, layer: 2, ...phase });
    const b = reg.add({ name: `stacje: cień ${name}`, objects: root, shadow: true, ...phase });
    // pass FG i cień szablonu gotowe — wolno dołożyć klon w biegu (stacja gracza, playerStationTemplateReady)
    Promise.all([a?.promise, b?.promise]).then(() => { entry.warmDone = true; }, () => { entry.warmDone = true; });
  } else {
    entry.warmDone = true;
  }
  return true;
}

/**
 * Stacja gracza (E7, `style: 'player'`, zakładana w biegu — `DevEconomy.foundStation`): bryła z modelu stacji
 * (`getModelUrlsForStation` — domyślnie model Ziemi, jak stacje Merkurego, Wenus i Westy). Klon (SkeletonUtils.clone)
 * dzieli z szablonem geometrię i materiały, więc pipeline'y z rozgrzewki szablonu (pass FG, cień, rozpad) wystarczają —
 * klon powstaje dopiero, gdy wpisy rejestru szablonu są gotowe. Szablon, którego żadna stacja nie używała przy starcie,
 * wczytuje się i rozgrzewa w tle (faza 'after'); do tego czasu stacja nie ma bryły (HUD: nazwa i doki na kanwie).
 * Ekran ładowania (`prepareStations3D`, zapis ekonomii po F5 odtworzył stację) — wystarczy zgłoszona rozgrzewka:
 * `flush()` czeka na jej pipeline'y przed pierwszą klatką.
 */
function playerStationTemplateReady(path) {
  stationsWarmRequested = true;
  const entry = getTemplate(null, path);
  if (!entry || entry.error || !entry.scene) return false;
  if (!entry.warmed) {
    const prev = stationsWarmPhase;
    stationsWarmPhase = 'after';
    warmStationTemplate(entry, path);
    stationsWarmPhase = prev;
  }
  return entry.warmDone === true || (stationsLoadingBuild && entry.warmed === true);
}
// initStations3D wołane z prepareStations3D (ekran ładowania, przed flush) — patrz playerStationTemplateReady.
let stationsLoadingBuild = false;

/**
 * Ekran ładowania (startGame, przed Core3D.warmup.flush): szablony GLB modeli używanych przez stacje gry —
 * czeka na wczytanie (zaczęte w initStations3D przy DOMContentLoaded; limit czasu), rozgrzewa je i składa bryły
 * stacji. Zwraca liczbę rozgrzanych szablonów.
 */
export async function prepareStations3D(stations, { timeoutMs = 10000 } = {}) {
  if (!Core3D.isInitialized || !Array.isArray(stations)) return 0;
  stationsWarmRequested = true;
  const byPath = new Map();
  for (const station of stations) {
    if (!station || isPirateStation(station) || station.ringPort) continue;
    const urls = getModelUrlsForStation(station);
    const path = urls ? urls.find(Boolean) : null;
    if (path && !byPath.has(path)) byPath.set(path, getTemplate(station.id, path));
  }
  if (!byPath.size) return 0;
  let timer = 0;
  await Promise.race([
    Promise.all([...byPath.values()].map((entry) => entry.loaded)),
    new Promise((resolve) => { timer = setTimeout(resolve, timeoutMs); })
  ]);
  clearTimeout(timer);
  let warmed = 0;
  const build = () => {
    for (const [path, entry] of byPath) if (warmStationTemplate(entry, path)) warmed++;
    stationsLoadingBuild = true;
    try { initStations3D(null, stations); } finally { stationsLoadingBuild = false; }
  };
  // pomiar CPU wypieku rozpadu i składania brył (wpis rejestru; kompilacje idą kolejką rejestru)
  if (typeof Core3D.warmup?.run === 'function') Core3D.warmup.run('wypiek stacji: szablony i bryły', build);
  else build();
  return warmed;
}

/**
 * Szablony GLB modeli stacji w tle, BEZ składania brył (faza rozgrzewki 'after'). Tryb worker: strona nie woła
 * prepareStations3D (stacje rysuje worker z luster, bryły powstają leniwie przy wejściu w kadr) — bez tego pierwsza
 * stacja modelu w kadrze (teleport do odległego portu) wczytywała GLB i kompilowała pass FG i cień w klatce. Worker
 * woła to przy przygotowaniu sceny po klatce zero (lustra stacji już są) i czeka na wczytanie z limitem — wypiek
 * rozpadu i kompilacje idą pod kurtyną ładowania; szablon wczytany później — w wolnej chwili. Zwraca obietnicę
 * wczytania szablonów (true, gdy wszystkie gotowe przed limitem `timeoutMs`).
 */
export async function warmStationTemplates3D(stations, { timeoutMs = 10000 } = {}) {
  if (!Core3D.isInitialized || !Array.isArray(stations)) return false;
  stationsWarmRequested = true;
  stationsWarmPhase = 'after';
  const byPath = new Map();
  for (const station of stations) {
    if (!station || isPirateStation(station) || station.ringPort) continue;
    const urls = getModelUrlsForStation(station);
    const path = urls ? urls.find(Boolean) : null;
    if (path && !byPath.has(path)) byPath.set(path, getTemplate(station.id, path));
  }
  if (!byPath.size) return true;
  let timer = 0;
  const all = Promise.all([...byPath.values()].map((entry) => entry.loaded));
  const done = await Promise.race([all.then(() => true), new Promise((resolve) => { timer = setTimeout(() => resolve(false), timeoutMs); })]);
  clearTimeout(timer);
  for (const [path, entry] of byPath) warmStationTemplate(entry, path);
  return done;
}

function cloneTemplate(stationId, path) {
  const cacheEntry = getTemplate(stationId, path);
  if (!cacheEntry || cacheEntry.error || !cacheEntry.scene) {
    return null;
  }
  const scene = SkeletonUtils.clone(cacheEntry.scene);
  return { scene, materials: [] };
}

function getStationKey(station) {
  if (!station) return null;
  if (!Object.prototype.hasOwnProperty.call(station, STATION_KEY_PROP)) {
    const suffix = (++stationKeySequence).toString(36);
    const baseId = station.id != null ? String(station.id) : `station-${suffix}`;
    const key = `${baseId}__${suffix}`;
    Object.defineProperty(station, STATION_KEY_PROP, {
      value: key,
      configurable: true,
      enumerable: false,
      writable: false
    });
  }
  return station[STATION_KEY_PROP];
}

function getModelUrlsForStation(station) {
  const tryStr = (v) => (typeof v === 'string' ? v.toLowerCase() : '');
  const id = tryStr(station?.id);
  const name = tryStr(station?.name);
  const style = tryStr(station?.style);
  const planet = tryStr(station?.planet?.name) || tryStr(station?.planet?.id);
  const orbit = tryStr(station?.orbit?.name);
  const host = tryStr(station?.host) || tryStr(station?.home);

  const candidates = [id, name, style, planet, orbit, host].filter(Boolean).join(' ');
  const keys = Object.keys(MODEL_URLS);

  const hit = keys.find((k) => candidates.includes(k));
  if (hit) return MODEL_URLS[hit];

  if (!isPirateStation(station)) {
    return MODEL_URLS.earth;
  }
  return null;
}

/**
 * Stacja gracza (E7, `style: 'player'` — pole lustra stacji): bryła z modelu stacji dopiero z rozgrzanego szablonu
 * (`playerStationTemplateReady` — stacja powstaje w biegu, klon nie może kompilować pipeline'ów w klatce).
 */
function isPlayerStation(station) {
  return station?.style === 'player';
}

function isPirateStation(station) {
  if (!station) return false;
  const name = typeof station.name === 'string' ? station.name.toLowerCase() : '';
  const style = typeof station.style === 'string' ? station.style.toLowerCase() : '';
  const piratey = /\bpir(?:ate)?\b/;
  return (
    station.isPirate === true ||
    String(station.type).toLowerCase() === 'pirate' ||
    style === 'pirate' ||
    piratey.test(name)
  );
}

// Skala stacji z panelu dev (`Dev.station3DScale`, pirackie — `DevTuning.pirateStationScale`) jest już w promieniu stacji
// gry: `stationScaleFor` w index.html ustawia r = baseR × skala co krok, a obraz bierze r. Mnożona drugi raz dawała w trybie
// off (strona ma `Dev`) stacje 2,7 × większe niż w workerze (bez `Dev`), w którym gra gracz, i niż ich promień w
// rozgrywce (przegląd po 2D, 2026-12-03). Obraz = promień gry × 2,8 (normalizacja obwiedni GLB) × skala per stacja.
function getDevScale() {
  return 1;
}

// Skale i osie per stacja: nastawy sprzed wczytania (RenderWorld.config) i strojenie z konsoli (DevTuning).
function getPerStationScaleMap() {
  const devTuning = RenderWorld.devTuning;
  const tun = (devTuning && devTuning.stationScaleById) || {};
  const fb = RenderWorld.config.stationScaleById || {};
  return Object.assign({}, fb, tun);
}

function getPerStationPivotMap() {
  const devTuning = RenderWorld.devTuning;
  const tun = (devTuning && devTuning.stationPivotById) || {};
  const fb = RenderWorld.config.stationPivotById || {};
  return Object.assign({}, fb, tun);
}

function getStationIdKey(station) {
  if (!station) return null;
  if (station.id != null) return String(station.id).toLowerCase();
  if (station.name) return String(station.name).toLowerCase();
  if (station?.planet?.id != null) return String(station.planet.id).toLowerCase();
  if (station?.planet?.name) return String(station.planet.name).toLowerCase();
  return null;
}

function getStationPivot(station) {
  const idKey = getStationIdKey(station);
  const defaults = (idKey && STATION_PIVOT_DEFAULTS[idKey]) || null;
  const byId = getPerStationPivotMap();
  const custom = (idKey && byId[idKey]) || null;
  const pivot = {
    x: Number(custom?.x ?? defaults?.x ?? 0) || 0,
    y: Number(custom?.y ?? defaults?.y ?? 0) || 0,
    z: Number(custom?.z ?? defaults?.z ?? 0) || 0
  };
  return pivot;
}

function removeRecord(record) {
  if (!record) return;
  const group = record.group;
  if (group && group.parent) {
    group.parent.remove(group);
  }
  if (record.stationRef) {
    if (record.stationRef._mesh3d === group) delete record.stationRef._mesh3d;
    if (Object.prototype.hasOwnProperty.call(record.stationRef, STATION_KEY_PROP)) {
      delete record.stationRef[STATION_KEY_PROP];
    }
  }
  record.group = null;
  record.modelGroup = null;
  record.stationRef = null;
  record.lastPivotKey = null;
  record.modelBaseX = 0;
  record.modelBaseY = 0;
  record.modelBaseZ = 0;
}

function ensureStationRecord(station) {
  const key = getStationKey(station);
  if (!key) return null;
  let record = stationRecords.get(key);
  if (!record) {
    record = {
      key,
      stationRef: station,
      group: null,
      modelGroup: null,
      geometryRadius: 1,
      spinOffset: fxRandom.next() * Math.PI * 2,
      lastRenderedScale: null,
      lastTargetRadius: null,
      lastPivotKey: null,
      modelBaseX: 0,
      modelBaseY: 0,
      modelBaseZ: 0
    };
    stationRecords.set(key, record);
  } else {
    record.stationRef = station;
  }
  return record;
}

const STATION_LENS_MIN_PX = 3;     // [px bufora] promień obrazu stacji w soczewce, od którego się rysuje (projekt D § 5.3)
// Warstwa stacji w soczewce: pass TŁA (Core3D renderPassBg — warstwa 1, kamera perspektywy jak pass FG, rysowany przed
// passem gry). Ta sama projekcja co FG — przełączenie nie przestawia wysokich części bryły (perspektywa → ortho dawała
// skok z · odstęp / camZ), zmienia się tylko kolejność: stacja pod statkiem (E3, wzór HALO_GAME.lensLayers).
const STATION_LENS_LAYER = 1;
const _lensPt = { x: 0, y: 0, k: 1 };

/** Kotwica soczewki ciała stacji (planeta / małe ciało — `station.planet.id`; lustro workera: opis `planet: { id }`). */
function stationLensAnchor(station) {
  const id = station?.planet?.id;
  if (id == null) return null;
  const a = WARP_LENS_ANCHORS[String(id)];
  if (!a || !a.on) return null;
  // zasięg rzeczy przypiętych — decyzja wejścia ciała w soczewkę widzi stację w kadrze (worldLens.js: attachR)
  const dx = (Number(station.x) || 0) - a.rx;
  const dy = (Number(station.y) || 0) - a.ry;
  const reach = Math.sqrt(dx * dx + dy * dy) + Math.max(0, Number(station.r) || Number(station.baseR) || 0) * 2.8;
  if (reach > a.reach) a.reach = reach;
  return a.real < 0.999 ? a : null;
}

/** Warstwy stacji w soczewce: pass tła (1 — pod kadłubami, ta sama perspektywa co FG), poza nią FG (2). Tylko przy zmianie. */
function setStationLensLayers(record, group, on) {
  if (!!record.lensLayers === on) return;
  record.lensLayers = on;
  if (on) group.traverse((child) => { child.layers.set(STATION_LENS_LAYER); });
  else Core3D.enableForeground3D(group);
}

function updateRecordTransform(record, station, devScale, visible) {
  const group = record.group;
  if (!group || !Core3D.scene) return;
  if (group.userData?.destructionOwned || station?._destroyed3D) {
    group.visible = true;
    station._mesh3d = group;
    return;
  }
  const modelGroup = record.modelGroup || group;

  if (group.parent !== Core3D.scene) {
    Core3D.scene.add(group);
    // STACJA NA WIERZCH!
    Core3D.enableForeground3D(group);
    group.userData.fgCategory = 'stations';
    record.lensLayers = false;
  }

  const geometryRadius = record.geometryRadius || group.userData.geometryRadius || 1;
  const desiredRadiusRaw = (Number.isFinite(station.r) ? station.r : station.baseR) ?? 1;
  const desiredRadius = Number.isFinite(desiredRadiusRaw) && desiredRadiusRaw > 0 ? desiredRadiusRaw : 1;
  const baseScale = desiredRadius / geometryRadius;

  const perMap = getPerStationScaleMap();
  const idKey = getStationIdKey(station);
  const perScale = Number(perMap[idKey]) || 1;
  const globalScalar = Number.isFinite(devScale) && devScale > 0 ? devScale : 1;
  const effectiveScale = baseScale * globalScalar * perScale * 2.8;

  const pivot = getStationPivot(station);
  const pivotKey = `${pivot.x}|${pivot.y}|${pivot.z}`;
  if (record.lastPivotKey !== pivotKey && modelGroup) {
    modelGroup.position.set(
      (Number(record.modelBaseX) || 0) - pivot.x,
      (Number(record.modelBaseY) || 0) - pivot.y,
      (Number(record.modelBaseZ) || 0) - pivot.z
    );
    record.lastPivotKey = pivotKey;
  }

  // SOCZEWKA ŚWIATA (DECYZJE E1, etap 3A): stacja przy planecie / małym ciele jedzie w skoku za obrazem swojego ciała
  // (kotwica worldLens.js: WARP_LENS_ANCHORS[id ciała] — ta sama skala i punkt co ring i dok portu) i schodzi pod
  // statek: pass tła (STATION_LENS_LAYER — perspektywa jak FG, przed passem gry; FG rysuje się nad kadłubami — E3),
  // z jak poza soczewką (rzut bez zmian). Obraz mniejszy niż STATION_LENS_MIN_PX (3 px) — schowany (stolica Unii przy
  // Ceres ~14 px, reszta ~2 px).
  const lens = stationLensAnchor(station);
  if (lens) {
    lensAnchorPoint(lens, station.x, station.y, _lensPt);
    const k = Math.max(0, _lensPt.k);
    const worldR = effectiveScale * geometryRadius * k;
    group.scale.setScalar(Math.max(1e-6, effectiveScale * k));
    group.position.set(_lensPt.x, -_lensPt.y, -100);
    setStationLensLayers(record, group, true);
    const zoom = Number(WARP_WORLD_LENS.zoom) || 0;
    visible = visible && worldR * zoom >= STATION_LENS_MIN_PX && lensWorldInFrame(WARP_WORLD_LENS, _lensPt.x, _lensPt.y, worldR);
  } else {
    setStationLensLayers(record, group, false);
    group.scale.setScalar(effectiveScale);
    group.position.set(station.x, -station.y, -100);
  }

  const baseAngle = typeof station.angle === 'number' ? station.angle : 0;
  record.spinOffset += 0.002;
  group.rotation.set(0, 0, -baseAngle);
  if (modelGroup) {
    modelGroup.rotation.set(Math.PI * 0.5, record.spinOffset, 0);
  }

  group.visible = visible;
  station._mesh3d = group;
  record.lastTargetRadius = desiredRadius;
}

export function initStations3D(_sceneIgnored, stations) {
  if (!Core3D.isInitialized || !Array.isArray(stations)) return;

  const activeKeys = new Set();

  for (const station of stations) {
    // port ringu (Ziemia, Mars) zastępuje stację — bez bryły 3D (haloRingPlanets.js)
    if (!station || isPirateStation(station) || station.ringPort) continue;

    const urls = getModelUrlsForStation(station);
    if (!urls) continue;
    const path = urls.find(Boolean);
    if (!path) continue;

    const record = ensureStationRecord(station);
    if (!record) continue;
    activeKeys.add(record.key);

    // stacja gracza: bryła dopiero z rozgrzanego szablonu (inaczej później — updateStations3D)
    if (!record.group && isPlayerStation(station) && !playerStationTemplateReady(path)) continue;

    if (record.group) {
      if (record.group.parent !== Core3D.scene) {
          Core3D.scene.add(record.group);
          // STACJA NA WIERZCH!
          Core3D.enableForeground3D(record.group);
          record.group.userData.fgCategory = 'stations';
          record.lensLayers = false;   // warstwy soczewki skoku ustawia od nowa updateRecordTransform
      }
      station._mesh3d = record.group;
      continue;
    }

    const clone = cloneTemplate(station.id, path);
    if (!clone) continue;

    const { scene: modelGroup } = clone;
    modelGroup.visible = true;

    const bbox = new THREE.Box3().setFromObject(modelGroup);
    const center = bbox.getCenter(new THREE.Vector3());
    modelGroup.children.forEach(child => {
      child.position.sub(center);
    });
    modelGroup.position.set(0, 0, 0);
    modelGroup.updateMatrixWorld(true);
    record.modelBaseX = 0;
    record.modelBaseY = 0;
    record.modelBaseZ = 0;

    bbox.setFromObject(modelGroup);
    const sphere = bbox.getBoundingSphere(new THREE.Sphere());
    const geometryRadius = sphere?.radius && sphere.radius > 0 ? sphere.radius : 1;

    const pivotGroup = new THREE.Group();
    pivotGroup.visible = false;
    pivotGroup.add(modelGroup);
    Core3D.scene.add(pivotGroup);

    // STACJA NA WIERZCH!
    Core3D.enableForeground3D(pivotGroup);
    pivotGroup.userData.fgCategory = 'stations';
    pivotGroup.userData.destructionPreset = 'civilian';

    // Pre-bake shatter geometry — amortised cost, no lag at explosion time
    Destruction3D.prebake(modelGroup);

    record.group = pivotGroup;
    record.modelGroup = modelGroup;
    record.geometryRadius = geometryRadius;
    station._mesh3d = pivotGroup;
  }

  for (const [key, record] of stationRecords) {
    if (!activeKeys.has(key)) {
      removeRecord(record);
      stationRecords.delete(key);
    }
  }
}

export function updateStations3D(stations, cullInfo = null) {
  if (!Core3D.isInitialized || !Array.isArray(stations)) return;

  const devScale = getDevScale();
  const visible = isUse3DEnabled();
  const activeKeys = new Set();

  for (const station of stations) {
    // port ringu (Ziemia, Mars) zastępuje stację — bez bryły 3D (haloRingPlanets.js)
    if (!station || isPirateStation(station) || station.ringPort) continue;
    const urls = getModelUrlsForStation(station);
    if (!urls) continue;
    const path = urls.find(Boolean);
    if (!path) continue;

    const record = ensureStationRecord(station);
    if (!record) continue;
    activeKeys.add(record.key);

    const stationCullRadius = Math.max(1, ((Number.isFinite(station.r) ? station.r : station.baseR) || 1) * devScale * 2.8);
    const inCull = !cullInfo || (
      Math.abs(((Number(station.x) || 0) - cullInfo.x)) <= cullInfo.halfW + stationCullRadius &&
      Math.abs(((Number(station.y) || 0) - cullInfo.y)) <= cullInfo.halfH + stationCullRadius
    );
    if (!visible || !inCull) {
      if (record.group) record.group.visible = false;
      continue;
    }

    // stacja gracza (zakładana w biegu): klon dopiero z rozgrzanego szablonu — bez kompilacji w klatce
    if (!record.group && isPlayerStation(station) && !playerStationTemplateReady(path)) continue;

    if (!record.group) {
      const clone = cloneTemplate(station.id, path);
      if (clone) {
        const { scene: modelGroup } = clone;
        modelGroup.visible = true;

        const bbox = new THREE.Box3().setFromObject(modelGroup);
        const center = bbox.getCenter(new THREE.Vector3());
        modelGroup.children.forEach(child => {
          child.position.sub(center);
        });
        modelGroup.position.set(0, 0, 0);
        modelGroup.updateMatrixWorld(true);
        record.modelBaseX = 0;
        record.modelBaseY = 0;
        record.modelBaseZ = 0;

        bbox.setFromObject(modelGroup);
        const sphere = bbox.getBoundingSphere(new THREE.Sphere());
        record.geometryRadius = sphere?.radius > 0 ? sphere.radius : 1;
        const pivotGroup = new THREE.Group();
        pivotGroup.visible = false;
        pivotGroup.add(modelGroup);
        Core3D.scene.add(pivotGroup);

        // STACJA NA WIERZCH!
        Core3D.enableForeground3D(pivotGroup);
        pivotGroup.userData.fgCategory = 'stations';
        pivotGroup.userData.destructionPreset = 'civilian';

        // Pre-bake shatter geometry — amortised cost, no lag at explosion time
        Destruction3D.prebake(modelGroup);

        record.group = pivotGroup;
        record.modelGroup = modelGroup;
        station._mesh3d = pivotGroup;
      }
    }

    updateRecordTransform(record, station, devScale, visible);
  }

  for (const [key, record] of stationRecords) {
    if (!activeKeys.has(key)) {
      removeRecord(record);
      stationRecords.delete(key);
    }
  }
}

export function drawStations3D(ctx, cam, worldToScreen) { }

/**
 * Trigger 3D destruction for a station entity.
 * Call this when the station's HP reaches 0 (before removing it from the game state).
 *
 * @param {object} station    Game station entity (must have _mesh3d)
 * @param {object} [opts]     Passed to Destruction3D.shatter() — supports all options
 *                            including preset:'pirate'|'civilian', onImpactStart, etc.
 */
export function destroyStation3D(station, opts = {}) {
  const mesh = station?._mesh3d;
  if (!mesh) return;

  const preset = opts.preset ??
    (station.type === 'pirate' || station.faction === 'pirate' ? 'pirate' : 'civilian');

  // Normalise fragmentDrift so death explosion is ~400 world units
  // regardless of the GLB model's geometry scale.
  let normalizedDrift;
  if (!opts.fragmentDrift) {
    const worldScale = new THREE.Vector3();
    mesh.getWorldScale(worldScale);
    const modelScale = Math.max(0.001, worldScale.x);
    normalizedDrift = 400 / modelScale;
  }

  Destruction3D.shatter(mesh, {
    preset,
    debrisStyle: opts.debrisStyle ?? 'panelHybrid',
    shockwave: true,
    ...(normalizedDrift !== undefined ? { fragmentDrift: normalizedDrift } : {}),
    ...opts,
  });
}

export function detachPlanetStations3D(_sceneIgnored) {
  for (const record of stationRecords.values()) {
    if (record.group && Core3D.scene && record.group.parent === Core3D.scene) {
      Core3D.scene.remove(record.group);
    }
    if (record.stationRef && record.stationRef._mesh3d === record.group) {
      delete record.stationRef._mesh3d;
    }
    record.group = null;
    record.modelGroup = null;
    record.stationRef = null;
    record.lastPivotKey = null;
    record.modelBaseX = 0;
    record.modelBaseY = 0;
    record.modelBaseZ = 0;
  }
  stationRecords.clear();
}

if (typeof window !== 'undefined') {
  window.initStations3D = initStations3D;
  window.updateStations3D = updateStations3D;
  window.drawStations3D = drawStations3D;
  window.detachPlanetStations3D = detachPlanetStations3D;
  if (typeof window.USE_PLANET_STATIONS_3D === 'undefined') {
    window.USE_PLANET_STATIONS_3D = true;
  }
}
