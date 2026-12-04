import { migratePirateSpriteLayout } from '../data/pirateSpriteMigration.js';
import { buildEntityEngineFx } from '../data/engineFx.js';
import { WORK_HULL_IDS } from '../data/workHulls.js';
import {
  forwardFromEditorDeg, normalizeEditorEngineDeg, inferEditorEngineMount, normalizeEditorEngineMount, normalizeEditorEngineGimbal, clampNozzleDegToGimbal, inferEditorEngineSide,
  resolveEditorEngineOffset, normalizeEditorHardpoint, normalizeEditorCore, normalizeEditorEngine, buildMainThrusters, buildSideThrusters
} from '../data/editorEngines.js';

const DEFAULT_HP = Object.freeze({
  MAIN: 'main',
  MISSILE: 'missile',
  AUX: 'aux',
  HANGAR: 'hangar',
  SPECIAL: 'special',
  SPECIAL_MISSILE: 'special_missile',
  BUILTIN: 'builtin'
});

const DEFAULT_COLORS = Object.freeze({
  main: '#53a7ff',
  missile: '#65e58e',
  aux: '#f8bd53',
  hangar: '#be7fff',
  special: '#ff6a6a',
  special_missile: '#ff7ae6',
  builtin: '#7ee7ff'
});

function normalizeHpEnum(hardpointEnum) {
  return {
    MAIN: hardpointEnum?.MAIN || DEFAULT_HP.MAIN,
    MISSILE: hardpointEnum?.MISSILE || DEFAULT_HP.MISSILE,
    AUX: hardpointEnum?.AUX || DEFAULT_HP.AUX,
    HANGAR: hardpointEnum?.HANGAR || DEFAULT_HP.HANGAR,
    SPECIAL: hardpointEnum?.SPECIAL || DEFAULT_HP.SPECIAL,
    SPECIAL_MISSILE: hardpointEnum?.SPECIAL_MISSILE || DEFAULT_HP.SPECIAL_MISSILE,
    BUILTIN: hardpointEnum?.BUILTIN || DEFAULT_HP.BUILTIN
  };
}


// Frachtowce cywilne (wpisy edytora `sideOnly` — same dysze SIDE). Wpis = sprite, który gra rysuje: rama kadłuba
// (profil frachtowca — kadłuby dev i ruchu), bez ramy — typ jak FREIGHTER_HULL_BY_TYPE w index.html (lustro,
// pilnuje test). Furgony ładunku (materializeCargoOrder: rama terran_frigate) rysują się sprite'em fregaty, więc
// dysz frachtowca nie dostają.
// Od E13 (2026-10-22) — wszystkie kadłuby ruchu v2 z własnym wpisem edytora (klucz = rama): cywile `sideOnly`,
// okręty (przemytnik, rajder, łowca, kuter policji) z gniazdami. Pilnuje tests/trafficHullData.test.mjs.
const FREIGHTER_EDITOR_FRAMES = new Set([
  'inter_station_shuttle', 'container_ship', 'long_haul_freighter', 'heavy_freighter',
  'heavy_harvester', 'belter', 'surveyor', 'refinery_tender', 'tanker', 'salvage_hauler', 'construction_tug',
  'smuggler', 'pirate_raider', 'distress_beacon_ship', 'repair_drone', 'bounty_hunter', 'police_cutter', 'rescue_ship',
  // Promy z ludźmi (workforce W7).
  'crew_shuttle', 'crew_liner', 'colony_liner',
  // Statki robocze złomowania z kreatora kadłubów (src/data/workHulls.js).
  ...WORK_HULL_IDS
]);
export const TRAFFIC_EDITOR_FRAMES = FREIGHTER_EDITOR_FRAMES;
const FREIGHTER_HULL_BY_TYPE = Object.freeze({
  'freighter-small': 'inter_station_shuttle',
  'freighter-medium': 'container_ship',
  'freighter-large': 'long_haul_freighter',
  'freighter-capital': 'long_haul_freighter'
});

function getEditorShipIdForNpc(npc) {
  if (!npc) return null;
  const shipFrame = String(npc.shipFrame || '').toLowerCase();
  if (shipFrame === 'atlas') return 'atlas';
  if (shipFrame === 'terran_carrier') return 'terran_carrier';
  if (shipFrame === 'terran_supercapital') return 'terran_supercapital';
  if (shipFrame === 'terran_flagship') return 'terran_flagship';
  if (shipFrame === 'pirate_supercapital') return 'pirate_supercapital';
  // Jawna rama piracka (proxy statku ruchu ze sprite'em pirackim, kadłub zdobyczny) — gniazda pirackiego sprite'a. NPC piratów
  // dostają ramę TN (ships.js, npcHullFrame) i gniazda TN z gałęzi typu niżej.
  if (shipFrame === 'pirate_frigate' || shipFrame === 'pirate_destroyer' || shipFrame === 'pirate_battleship') return shipFrame;
  if (FREIGHTER_EDITOR_FRAMES.has(shipFrame)) return shipFrame;
  // Holownik serwisowy: pełny wpis edytora (dysze MAIN i SIDE, światła) — src/game/serviceTug.js.
  if (shipFrame === 'service_tug') return 'service_tug';
  const type = String(npc.type || '').toLowerCase();
  if (!shipFrame && FREIGHTER_HULL_BY_TYPE[type]) return FREIGHTER_HULL_BY_TYPE[type];
  // Megafrachtowiec: dysze SIDE ma lokomotywa (jak mostek), wagony i ogon to ładunek bez napędu.
  if (type === 'megafreighter_front') return 'megafreighter_front';
  if (type === 'atlas') return 'atlas';
  // Piraci na kadłubach Terra Novy (ships.js, PIRATE_HULL_AS_TERRAN, 2026-12-02): gniazda kadłuba TN tej klasy; superkapitał
  // TN i piracki — gniazda flagowca (flagowiec = dopracowany Colossus, 2026-12-03).
  if (type === 'pirate_supercapital') return 'terran_flagship';
  if (type === 'supercapital') return 'terran_flagship';
  if (type === 'carrier') return 'terran_carrier';
  // pancernik piratów ma własny model (Iron Skull z Blendera, 2026-12-04) — rama `pirate_battleship`
  // (jawna rama TN — statek ruchu pirata po awansie — zostaje przy gniazdach TN)
  if (type === 'battleship') return npc.isPirate === true && shipFrame !== 'terran_battleship' ? 'pirate_battleship' : 'battleship';
  // niszczyciel piratów ma własny model (Reaver z Blendera, 2026-12-03) — rama `pirate_destroyer`
  // (jawna rama TN — statek ruchu pirata po awansie — zostaje przy gniazdach TN)
  if (type === 'destroyer') return npc.isPirate === true && shipFrame !== 'terran_destroyer' ? 'pirate_destroyer' : 'destroyer';
  if (type.includes('frigate')) return 'frigate';
  return null;
}

function cloneShipsMap(ships) {
  if (!ships || typeof ships !== 'object') return {};
  try {
    return JSON.parse(JSON.stringify(ships));
  } catch {
    return {};
  }
}

function mergeShipsDefaults(defaultShips, loadedShips) {
  const merged = cloneShipsMap(defaultShips);
  if (!loadedShips || typeof loadedShips !== 'object') return merged;
  for (const [shipId, savedCfg] of Object.entries(loadedShips)) {
    const shipCfg = migratePirateSpriteLayout(shipId, savedCfg);
    if (!shipCfg || typeof shipCfg !== 'object') continue;
    const base = merged[shipId] && typeof merged[shipId] === 'object' ? merged[shipId] : {};
    merged[shipId] = {
      ...base,
      ...shipCfg,
      hardpoints: Array.isArray(shipCfg.hardpoints) ? shipCfg.hardpoints : (Array.isArray(base.hardpoints) ? base.hardpoints : []),
      cores: Array.isArray(shipCfg.cores) ? shipCfg.cores : (Array.isArray(base.cores) ? base.cores : []),
      engines: {
        ...(base.engines && typeof base.engines === 'object' ? base.engines : {}),
        ...(shipCfg.engines && typeof shipCfg.engines === 'object' ? shipCfg.engines : {})
      },
      lights: {
        ...(base.lights && typeof base.lights === 'object' ? base.lights : {}),
        ...(shipCfg.lights && typeof shipCfg.lights === 'object' ? shipCfg.lights : {})
      }
    };
  }
  return merged;
}

function pickNpcHardpoint(owner, preferredType) {
  const list = Array.isArray(owner?.editorHardpoints) ? owner.editorHardpoints : null;
  if (!list || !list.length) return null;
  const typed = list.filter(h => h && h.type === preferredType);
  const pool = typed.length ? typed : list;
  owner.editorHardpointCursor = owner.editorHardpointCursor || {};
  const key = typed.length ? preferredType : 'all';
  const idx = Number(owner.editorHardpointCursor[key]) || 0;
  owner.editorHardpointCursor[key] = (idx + 1) % pool.length;
  return pool[idx % pool.length] || null;
}

function getOwnerHardpointScale(owner) {
  const scaleXRaw = Number(owner?.__hardpointScaleX);
  const scaleYRaw = Number(owner?.__hardpointScaleY);
  const uniformRaw = Number(owner?.__hardpointScale);
  const uniform = (Number.isFinite(uniformRaw) && uniformRaw > 0) ? uniformRaw : 1;
  return {
    x: (Number.isFinite(scaleXRaw) && scaleXRaw > 0) ? scaleXRaw : uniform,
    y: (Number.isFinite(scaleYRaw) && scaleYRaw > 0) ? scaleYRaw : uniform
  };
}

export function createNpcHardpointRuntime({
  hardpointEnum = DEFAULT_HP,
  storageKey = 'hpEditor.v1',
  defaultShips = {},
  pollInterval = 0.35
} = {}) {
  const HP = normalizeHpEnum(hardpointEnum);
  const validTypes = [HP.MAIN, HP.MISSILE, HP.AUX, HP.HANGAR, HP.SPECIAL, HP.SPECIAL_MISSILE, HP.BUILTIN];
  const colors = {
    [HP.MAIN]: DEFAULT_COLORS.main,
    [HP.MISSILE]: DEFAULT_COLORS.missile,
    [HP.AUX]: DEFAULT_COLORS.aux,
    [HP.HANGAR]: DEFAULT_COLORS.hangar,
    [HP.SPECIAL]: DEFAULT_COLORS.special,
    [HP.SPECIAL_MISSILE]: DEFAULT_COLORS.special_missile,
    [HP.BUILTIN]: DEFAULT_COLORS.builtin
  };

  const state = {
    raw: '',
    version: 0,
    defaultShips: cloneShipsMap(defaultShips),
    ships: cloneShipsMap(defaultShips),
    pollTimer: 0
  };

  function refreshCache(force = false) {
    if (typeof localStorage === 'undefined') return false;
    let raw = '';
    try {
      raw = localStorage.getItem(storageKey) || '';
    } catch {
      return false;
    }
    if (!force && raw === state.raw) return false;
    state.raw = raw;
    state.version += 1;
    if (!raw) {
      state.ships = cloneShipsMap(state.defaultShips);
      return true;
    }
    try {
      const parsed = JSON.parse(raw);
      const ships = parsed?.ships;
      state.ships = mergeShipsDefaults(state.defaultShips, ships && typeof ships === 'object' ? ships : {});
    } catch {
      state.ships = cloneShipsMap(state.defaultShips);
    }
    return true;
  }

  function pollCache(dt) {
    state.pollTimer -= dt;
    if (state.pollTimer > 0) return false;
    state.pollTimer = pollInterval;
    return refreshCache(false);
  }

  // Kadłub cywilny (wpis `sideOnly` — frachtowce, lokomotywa megafrachtowca): z edytora SAME dysze SIDE — modele 3D
  // i strugi, sam wygląd (bez dysz MAIN npcHasPhysicalThrusters nie przełącza ścieżki lotu) — oraz lampy pozycyjne
  // (E17). Gniazd i rdzeni NPC nie dotyka, więc idzie też przy disableEditorLayout (lokomotywa — staticDummy). Dysze dopiero
  // z kadłubem: skala markerów z obrazu kadłuba (__hardpointScaleX/Y — index.html przy budowie kadłuba), bez niej
  // offsety w px PNG wypadałyby daleko za sprite'em.
  function applySideOnlyLayout(npc, editorShipId, cfg) {
    const hpScaleX = Number(npc.__hardpointScaleX);
    const hpScaleY = Number(npc.__hardpointScaleY);
    if (!(hpScaleX > 0 && hpScaleY > 0)) return false;
    if (npc.__editorLayoutVersion === state.version && npc.__editorLayoutShipId === editorShipId &&
        npc.__editorEngineScaleX === hpScaleX && npc.__editorEngineScaleY === hpScaleY) {
      return true;
    }
    const sideThrusters = buildSideThrusters(cfg.engines?.side, hpScaleX, hpScaleY);
    npc.visual = npc.visual || {};
    if (sideThrusters.length) npc.visual.torqueThrusters = sideThrusters;
    else delete npc.visual.torqueThrusters;
    // Dysze MAIN cywila (E13): strugi i strefy lakieru — sam obraz. `mainVisualOnly` trzyma ścieżkę lotu
    // (npcHasPhysicalThrusters → false); NPC bez kadłuba z tego wpisu (lokomotywa) ich nie ma.
    const mainThrusters = buildMainThrusters(cfg.engines?.main, hpScaleX, hpScaleY);
    if (mainThrusters.length && !npc.disableEditorLayout) {
      npc.visual.mainThrusters = mainThrusters;
      npc.visual.mainVisualOnly = true;
      npc.visual.engineFx = buildEntityEngineFx(editorShipId, cfg.engineFx, (hpScaleX + hpScaleY) * 0.5);
    }
    // Światła nawigacyjne cywila (src/data/shipNavLights.js) — z wpisu, także lokomotywa megafrachtowca. Nowy obiekt tylko
    // przy zmianie wersji edytora (pamięć lamp po źródle).
    const L = cfg.lights && typeof cfg.lights === 'object' ? cfg.lights : null;
    npc.editorLights = L && Array.isArray(L.position) && L.position.length
      ? {
          position: L.position,
          road: Array.isArray(L.road) ? L.road : [],
          flood: Array.isArray(L.flood) ? L.flood : []
        }
      : null;
    npc.__editorEngineScaleX = hpScaleX;
    npc.__editorEngineScaleY = hpScaleY;
    npc.__editorLayoutShipId = editorShipId;
    npc.__editorLayoutVersion = state.version;
    return true;
  }

  function applyLayoutToNpc(npc) {
    if (!npc || npc.dead) return false;
    const editorShipId = getEditorShipIdForNpc(npc);
    const cfg = editorShipId ? state.ships?.[editorShipId] : null;
    if (cfg && cfg.sideOnly === true) return applySideOnlyLayout(npc, editorShipId, cfg);
    if (npc.disableEditorLayout) {
      npc.editorHardpoints = [];
      npc.editorCores = [];
      npc.editorLights = null;
      npc.editorHardpointCursor = {};
      if (npc.visual) {
        delete npc.visual.mainThrusters;
        delete npc.visual.torqueThrusters;
        delete npc.visual.engineFx;
      }
      npc.__editorEngineScaleX = 1;
      npc.__editorEngineScaleY = 1;
      npc.__editorLayoutShipId = 'disabled';
      npc.__editorLayoutVersion = state.version;
      return true;
    }
    if (!editorShipId) return false;
    if (!cfg || typeof cfg !== 'object') return false;

    const hpScaleX = (Number.isFinite(Number(npc.__hardpointScaleX)) && Number(npc.__hardpointScaleX) > 0) ? Number(npc.__hardpointScaleX) : 1;
    const hpScaleY = (Number.isFinite(Number(npc.__hardpointScaleY)) && Number(npc.__hardpointScaleY) > 0) ? Number(npc.__hardpointScaleY) : 1;

    if (npc.__editorLayoutVersion === state.version && npc.__editorLayoutShipId === editorShipId &&
        npc.__editorEngineScaleX === hpScaleX && npc.__editorEngineScaleY === hpScaleY) {
      return true;
    }

    const hardpointsRaw = Array.isArray(cfg.hardpoints) ? cfg.hardpoints : [];
    const hardpoints = [];
    for (let i = 0; i < hardpointsRaw.length; i++) {
      const hp = normalizeEditorHardpoint(hardpointsRaw[i], i, HP, validTypes);
      if (hp) hardpoints.push(hp);
    }
    npc.editorHardpoints = hardpoints;
    const coresRaw = Array.isArray(cfg.cores) ? cfg.cores : [];
    const cores = [];
    for (let i = 0; i < coresRaw.length; i++) {
      const core = normalizeEditorCore(coresRaw[i], i);
      if (core) cores.push(core);
    }
    npc.editorCores = cores;
    npc.editorLights = cfg.lights && typeof cfg.lights === 'object'
      ? {
          position: Array.isArray(cfg.lights.position) ? cfg.lights.position : [],
          road: Array.isArray(cfg.lights.road) ? cfg.lights.road : [],
          flood: Array.isArray(cfg.lights.flood) ? cfg.lights.flood : []
        }
      : null;
    npc.editorHardpointCursor = {};

    const enginesMainRaw = Array.isArray(cfg?.engines?.main) ? cfg.engines.main : [];
    const enginesSideRaw = Array.isArray(cfg?.engines?.side) ? cfg.engines.side : [];

    if (enginesMainRaw.length || enginesSideRaw.length) {
      npc.engines = npc.engines || {};
      npc.visual = npc.visual || {};
    }

    if (enginesMainRaw.length) {
      const mainThrusters = buildMainThrusters(enginesMainRaw, hpScaleX, hpScaleY);
      if (mainThrusters.length) {
        npc.visual.mainThrusters = mainThrusters;
        delete npc.visual.mainVisualOnly;
        // Rozmiar i palety silników tego kadłuba (edytor: blok engineFx) —
        // dysza w pikselach PNG przez tę samą skalę co pozycje markerów.
        npc.visual.engineFx = buildEntityEngineFx(editorShipId, cfg.engineFx, (hpScaleX + hpScaleY) * 0.5);
        const mainEngine = mainThrusters[0];
        npc.engines.main = Object.assign({}, npc.engines.main || {}, {
          vfxOffset: { x: mainEngine.offset.x, y: mainEngine.offset.y },
          vfxForward: { ...mainEngine.forward },
          vfxYNudge: Number(mainEngine.yNudge) || 0,
          vfxLengthMin: Number(mainEngine.vfxLengthMin) || 10,
          vfxLengthMax: Number(mainEngine.vfxLengthMax) || 180,
          mount: mainEngine.mount,
          baseDeg: mainEngine.baseDeg,
          nozzleDeg: mainEngine.nozzleDeg,
          gimbalMinDeg: mainEngine.gimbalMinDeg,
          gimbalMaxDeg: mainEngine.gimbalMaxDeg
        });
      }
    }

    if (enginesSideRaw.length) {
      const sideThrusters = buildSideThrusters(enginesSideRaw, hpScaleX, hpScaleY);
      if (sideThrusters.length) {
        npc.visual.torqueThrusters = sideThrusters;
      }
    }

    npc.__editorEngineScaleX = hpScaleX;
    npc.__editorEngineScaleY = hpScaleY;
    npc.__editorLayoutShipId = editorShipId;
    npc.__editorLayoutVersion = state.version;
    return true;
  }

  function resolveWeaponHardpointType(weaponDef, opts = {}) {
    const explicit = String(opts.hardpointType || '').toLowerCase();
    if (validTypes.includes(explicit)) return explicit;
    const mountType = String(weaponDef?.mountType || '').toLowerCase();
    if (validTypes.includes(mountType)) return mountType;

    const kind = String(opts.type || '').toLowerCase();
    if (kind === 'rocket' || kind.includes('missile')) return HP.MISSILE;
    if (kind === 'ciws' || kind === 'flak' || kind === 'aux') return HP.AUX;

    const key = `${weaponDef?.id || ''} ${weaponDef?.name || ''}`.toLowerCase();
    if (key.includes('missile') || key.includes('rocket')) return HP.MISSILE;
    if (key.includes('ciws') || key.includes('pd') || key.includes('flak') || key.includes('autocannon')) return HP.AUX;
    if (key.includes('hangar') || key.includes('bay')) return HP.HANGAR;
    return HP.MAIN;
  }

  function resolveOwnerHardpointOrigin(owner, weaponDef, opts = {}) {
    if (!owner || opts.useHardpoint === false) return null;
    if (!owner.editorHardpoints || !owner.editorHardpoints.length) return null;
    const type = resolveWeaponHardpointType(weaponDef, opts);
    const hp = pickNpcHardpoint(owner, type);
    if (!hp) return null;

    const hpScale = getOwnerHardpointScale(owner);
    const localX = (Number(hp.x) || 0) * hpScale.x;
    const localY = (Number(hp.y) || 0) * hpScale.y;
    const baseX = Number.isFinite(owner.x) ? owner.x : (owner.pos?.x || 0);
    const baseY = Number.isFinite(owner.y) ? owner.y : (owner.pos?.y || 0);
    const angle = (owner.angle || 0) + (Number(owner.capitalProfile?.spriteRotation) || 0);
    const c = Math.cos(angle);
    const s = Math.sin(angle);

    return {
      x: baseX + localX * c - localY * s,
      y: baseY + localX * s + localY * c,
      rot: Number.isFinite(Number(hp?.rot)) ? normalizeEditorEngineDeg(hp.rot, 90) : 0
    };
  }

  return {
    colors,
    refreshCache,
    pollCache,
    applyLayoutToNpc,
    resolveOwnerHardpointOrigin,
    resolveWeaponHardpointType,
    get version() {
      return state.version;
    }
  };
}
