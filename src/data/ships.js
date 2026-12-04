import { FIGHTER_SQUADRON_DEFS } from './fighterSquadrons.js';
import { flightTemplateStats } from './shipFlightSpecs.js';
import { workHullRows } from './workHulls.js';

export const SHIP_SENSOR_PROFILES = {
  fighter_combat: { passiveRange: 8000, activeRange: 10000, lockRange: 8000, asteroidScanRange: 8000, scanWaveSpeed: 12000, role: 'combat' },
  frigate_combat: { passiveRange: 18000, activeRange: 24000, lockRange: 20000, asteroidScanRange: 10000, scanWaveSpeed: 18000, role: 'combat' },
  destroyer_combat: { passiveRange: 30000, activeRange: 38000, lockRange: 34000, asteroidScanRange: 12000, scanWaveSpeed: 26000, role: 'combat' },
  battleship_combat: { passiveRange: 45000, activeRange: 55000, lockRange: 50000, asteroidScanRange: 14000, scanWaveSpeed: 36000, role: 'combat' },
  capital_combat: { passiveRange: 60000, activeRange: 70000, lockRange: 62000, asteroidScanRange: 16000, scanWaveSpeed: 46000, role: 'combat' },
  atlas_combat: { passiveRange: 80000, activeRange: 90000, lockRange: 75000, asteroidScanRange: 18000, scanWaveSpeed: 60000, role: 'combat' },
  frigate_radar: { passiveRange: 42000, activeRange: 52000, lockRange: 28000, asteroidScanRange: 18000, scanWaveSpeed: 34000, role: 'radar' }
};

function fighterStatsFromSquadron(def) {
  return {
    hp: def.hp,
    accel: def.accel,
    maxSpeed: def.maxSpeed,
    turn: def.turn,
    radius: def.radius,
    mass: def.mass,
    separationRange: def.separationRange
  };
}

export const SHIPS = {
  atlas: {
    id: 'atlas',
    name: 'Atlas-class',
    sensors: { ...SHIP_SENSOR_PROFILES.atlas_combat },
    spec: { main: 24, missile: 8, aux: 8, hangar: 4, special: 1 },
    hardpointLayout: {
      type: 'atlas_broadside',
      rows: 4,
      rotate: 'ccw',
      leftX: -0.230,
      rightX: 0.240,
      spreadX: 0.028,
      depthY: 0.018,
      startY: -0.400,
      gapY: 0.110
    }
  },
  corvus: {
    id: 'corvus',
    name: 'Corvus-class',
    sensors: { ...SHIP_SENSOR_PROFILES.frigate_radar },
    spec: { main: 2, missile: 12, aux: 4, hangar: 2, special: 1 },
    hardpointLayout: {
      type: 'lines',
      rotate: 'cw',
      lines: [
        { type: 'main', count: 2, start: { x: -0.2, y: -0.5 }, end: { x: 0.2, y: -0.5 } },
        { type: 'missile', count: 6, start: { x: -0.5, y: -0.25 }, end: { x: -0.5, y: 0.25 } },
        { type: 'missile', count: 6, start: { x: 0.5, y: -0.25 }, end: { x: 0.5, y: 0.25 } },
        { type: 'aux', count: 4, start: { x: 0, y: -0.2 }, end: { x: 0, y: 0.2 } },
        { type: 'hangar', count: 2, start: { x: -0.15, y: 0.5 }, end: { x: 0.15, y: 0.5 } }
      ],
      specials: [{ type: 'special', pos: { x: 0, y: 0 } }]
    }
  },
  terran_frigate: {
    id: 'terran_frigate',
    name: 'Custos-class',
    sensors: { ...SHIP_SENSOR_PROFILES.frigate_combat },
    spec: { main: 4, missile: 2, aux: 2, hangar: 1, special: 1 },
    hardpointLayout: {
      type: 'lines',
      rotate: 'cw',
      lines: [
        { type: 'main', count: 4, start: { x: -0.1, y: -0.45 }, end: { x: 0.1, y: -0.45 } },
        { type: 'missile', count: 2, start: { x: -0.36, y: -0.2 }, end: { x: 0.36, y: -0.2 } },
        { type: 'aux', count: 2, start: { x: -0.14, y: 0.0 }, end: { x: 0.14, y: 0.0 } },
        { type: 'hangar', count: 1, start: { x: 0.0, y: 0.36 }, end: { x: 0.0, y: 0.36 } }
      ],
      specials: [{ type: 'special', pos: { x: 0, y: -0.05 } }]
    }
  },
  terran_destroyer: {
    id: 'terran_destroyer',
    name: 'Hasta-class',
    sensors: { ...SHIP_SENSOR_PROFILES.destroyer_combat },
    spec: { main: 10, missile: 4, aux: 4, hangar: 1, special: 1 },
    hardpointLayout: {
      type: 'lines',
      rotate: 'cw',
      lines: [
        { type: 'main', count: 6, start: { x: -0.34, y: -0.48 }, end: { x: 0.34, y: -0.48 } },
        { type: 'main', count: 4, start: { x: -0.22, y: -0.3 }, end: { x: 0.22, y: -0.3 } },
        { type: 'missile', count: 2, start: { x: -0.42, y: -0.1 }, end: { x: -0.42, y: 0.24 } },
        { type: 'missile', count: 2, start: { x: 0.42, y: -0.1 }, end: { x: 0.42, y: 0.24 } },
        { type: 'aux', count: 4, start: { x: -0.2, y: 0.02 }, end: { x: 0.2, y: 0.02 } },
        { type: 'hangar', count: 1, start: { x: 0.0, y: 0.42 }, end: { x: 0.0, y: 0.42 } }
      ],
      specials: [{ type: 'special', pos: { x: 0, y: -0.1 } }]
    }
  },
  terran_battleship: {
    id: 'terran_battleship',
    name: 'Bellator-class',
    sensors: { ...SHIP_SENSOR_PROFILES.battleship_combat },
    spec: { main: 12, missile: 6, aux: 6, hangar: 2, special: 1 },
    // Wielkie działo w osi z modelu z Blendera (wieża główna przed mostkiem) = Yamato L, dwie lufy (decyzja użytkownika
    // 2026-12-02: „Bellatorowi dwulufowe”) — gniazdo special w edytorze (`battleship`), uzbrojenie NPC (equipNpcWeapons).
    defaultNpcLoadout: { special: 'special_yamato_l' },
    hardpointLayout: {
      type: 'lines',
      rotate: 'cw',
      lines: [
        { type: 'main', count: 6, start: { x: -0.34, y: -0.5 }, end: { x: 0.34, y: -0.5 } },
        { type: 'main', count: 6, start: { x: -0.3, y: -0.34 }, end: { x: 0.3, y: -0.34 } },
        { type: 'missile', count: 3, start: { x: -0.46, y: -0.16 }, end: { x: -0.46, y: 0.24 } },
        { type: 'missile', count: 3, start: { x: 0.46, y: -0.16 }, end: { x: 0.46, y: 0.24 } },
        { type: 'aux', count: 6, start: { x: -0.26, y: -0.02 }, end: { x: 0.26, y: -0.02 } },
        { type: 'hangar', count: 2, start: { x: -0.12, y: 0.44 }, end: { x: 0.12, y: 0.44 } }
      ],
      specials: [{ type: 'special', pos: { x: 0, y: -0.12 } }]
    }
  },
  terran_carrier: {
    id: 'terran_carrier',
    name: 'Citadella-class',
    sensors: { ...SHIP_SENSOR_PROFILES.capital_combat },
    spec: { main: 8, missile: 4, aux: 8, hangar: 4, special: 1 },
    hardpointLayout: {
      type: 'lines',
      rotate: 'cw',
      lines: [
        { type: 'main', count: 4, start: { x: 0.34, y: -0.34 }, end: { x: 0.34, y: 0.34 } },
        { type: 'main', count: 4, start: { x: -0.18, y: -0.42 }, end: { x: -0.18, y: 0.42 } },
        { type: 'missile', count: 4, start: { x: 0.02, y: -0.28 }, end: { x: 0.02, y: 0.28 } },
        { type: 'aux', count: 8, start: { x: -0.42, y: -0.36 }, end: { x: -0.42, y: 0.36 } },
        { type: 'hangar', count: 4, start: { x: -0.08, y: -0.35 }, end: { x: -0.08, y: 0.35 } }
      ],
      specials: [{ type: 'special', pos: { x: 0.38, y: 0 } }]
    }
  },
  terran_supercapital: {
    id: 'terran_supercapital',
    name: 'Colossus-class',
    // Poza rynkiem gracza od 2026-12-03 — superkapitał TN to flagowiec (terran_flagship); rama zostaje w danych (kreator).
    npcOnly: true,
    sensors: { ...SHIP_SENSOR_PROFILES.atlas_combat },
    spec: { main: 16, missile: 8, aux: 10, hangar: 2, special: 1, builtin: 1 },
    // Wbudowana wieża superlasera na dziobie (gniazdo `builtin` z edytora, 2026-10-20 — decyzja użytkownika:
    // promień śmierci tylko na supercapitalu Terra Nova, nie w slocie special). Uzbrojenie NPC (equipNpcWeapons).
    defaultNpcLoadout: { builtin: 'death_ray' },
    hardpointLayout: {
      type: 'lines',
      rotate: 'cw',
      lines: [
        { type: 'main', count: 8, start: { x: 0.38, y: -0.42 }, end: { x: 0.38, y: 0.42 } },
        { type: 'main', count: 8, start: { x: 0.08, y: -0.46 }, end: { x: 0.08, y: 0.46 } },
        { type: 'missile', count: 8, start: { x: -0.14, y: -0.44 }, end: { x: -0.14, y: 0.44 } },
        { type: 'aux', count: 10, start: { x: -0.42, y: -0.38 }, end: { x: -0.42, y: 0.38 } },
        { type: 'hangar', count: 2, start: { x: -0.24, y: -0.20 }, end: { x: -0.24, y: 0.20 } }
      ],
      specials: [{ type: 'special', pos: { x: 0.46, y: 0 } }]
    }
  }
};

function cloneFactionFrame(baseFrameId, id, name) {
  const base = SHIPS[baseFrameId];
  const layout = base?.hardpointLayout || {};
  return {
    ...base,
    id,
    name,
    sensors: base?.sensors ? { ...base.sensors } : undefined,
    spec: base?.spec ? { ...base.spec } : {},
    hardpointLayout: {
      ...layout,
      lines: Array.isArray(layout.lines)
        ? layout.lines.map(line => ({
          ...line,
          start: line.start ? { ...line.start } : undefined,
          end: line.end ? { ...line.end } : undefined
        }))
        : [],
      specials: Array.isArray(layout.specials)
        ? layout.specials.map(entry => ({ ...entry, pos: entry.pos ? { ...entry.pos } : undefined }))
        : []
    }
  };
}

// Faction hulls share the frame catalog used by the editor and NPC weapons.
// Captured hulls are playable; npcOnly frames have no hangar market entry.
Object.assign(SHIPS, {
  pirate_frigate: cloneFactionFrame('terran_frigate', 'pirate_frigate', 'Marauder-class'),
  pirate_destroyer: cloneFactionFrame('terran_destroyer', 'pirate_destroyer', 'Reaver-class'),
  pirate_battleship: cloneFactionFrame('terran_battleship', 'pirate_battleship', 'Iron Skull-class'),
  pirate_supercapital: {
    ...cloneFactionFrame('terran_supercapital', 'pirate_supercapital', 'Iron Skull — Supercapital'),
    npcOnly: true,
    spec: { main: 6, missile: 0, aux: 4, hangar: 0, special: 9 },
    defaultNpcLoadout: { special: 'special_goliath_autocannon' }
  },
  // FLAGOWIEC TERRA NOVY (model z Blendera `flagowiec-tn`, 2026-12-02 — okręt gracza zamiast Atlasa, decyzja użytkownika:
  // „Atlasa chwilowo nie ma — graczowi dajemy flagowiec”). Sloty jak Colossus (raport eksportu: „dane gry
  // terran_supercapital”) bez wbudowanego superlasera (superlasery tylko u Marsa); dwa wielkie działa w osi = special
  // z Yamato, trzy lufy (decyzja użytkownika 2026-12-02: „flagowcowi trzylufowe”). Sprite = rzut modelu z góry
  // (scripts/statki-glb-gry.mjs), gniazda z raportu eksportu (hardpointEditorDefaults: terran_flagship).
  terran_flagship: {
    ...cloneFactionFrame('terran_supercapital', 'terran_flagship', 'Flagowiec-class'),
    npcOnly: false,
    spec: { main: 16, missile: 8, aux: 10, hangar: 2, special: 2 },
    defaultNpcLoadout: { special: 'special_yamato_cannon' }
  },
  megafreighter: {
    id: 'megafreighter',
    name: 'Megafreighter-class',
    sensors: { ...SHIP_SENSOR_PROFILES.capital_combat },
    spec: { main: 0, missile: 0, aux: 0, hangar: 0, special: 0 },
    hardpointLayout: { type: 'lines', rotate: 'cw', lines: [], specials: [] }
  }
});

const DEFAULT_RENDER_ASPECT = 1.6;
const MIN_RENDER_SIZE = 64;
export const HULL_RENDER_WORLD_SCALE = 0.6;

export const HULL_RENDER_PROFILES = {
  atlas: { id: 'atlas', length: 3000, radius: 500 },
  corvus: { id: 'corvus', length: 360, radius: 130 },
  megafreighter: { id: 'megafreighter', length: 4600, radius: 760 },
  supercapital: { id: 'supercapital', length: 2000, radius: 500 },
  terran_frigate: { id: 'terran_frigate', length: 320, radius: 120 },
  terran_destroyer: { id: 'terran_destroyer', length: 480, radius: 170 },
  terran_battleship: { id: 'terran_battleship', length: 1040, radius: 220 },
  terran_carrier: { id: 'terran_carrier', length: 1800, radius: 320 },
  terran_supercapital: { id: 'terran_supercapital', length: 2600, radius: 500 },
  // Flagowiec: płótno sprite'a 1600 × 480 j. (rzut modelu ±800 × ±240 j.) — 2667 × 0,6 = 1600.
  terran_flagship: { id: 'terran_flagship', length: 2667, radius: 500 },
  pirate_frigate: { id: 'pirate_frigate', length: 320, radius: 120 },
  pirate_destroyer: { id: 'pirate_destroyer', length: 600, radius: 170 },
  pirate_battleship: { id: 'pirate_battleship', length: 1200, radius: 220 },
  pirate_supercapital: { id: 'pirate_supercapital', length: 2000, radius: 500 },
  // Frachtowce cywilne — sylwetki celowo inne niż okrętów bojowych, żeby
  // transportu nie dało się pomylić z celem w walce. Rozmiary skalowane
  // pojemnością ładowni (60 / 160 / 380 jednostek masy).
  inter_station_shuttle: { id: 'inter_station_shuttle', length: 200, radius: 80 },
  container_ship: { id: 'container_ship', length: 520, radius: 180 },
  long_haul_freighter: { id: 'long_haul_freighter', length: 900, radius: 260 },
  // Ogniwo między frachtowcem dalekiego zasięgu (900) a megafrachtowcem (4600).
  // Bez niego nic w całej flocie nie mieści się w stanowisku klasy `capital`:
  // frachtowiec wchodzi na `l`, a megafrachtowiec wymaga już `mega`.
  heavy_freighter: { id: 'heavy_freighter', length: 3000, radius: 550 },
  // Gotowe sprite'y z assets/ dla ruchu v2 (rejestr: src/data/trafficHulls.js).
  // Płótna 2:1 (tanker 1780 × 884, dron 1536 × 1024). Belter, boja i dron
  // zajmują ~2/3 szerokości płótna, więc w grze są krótsze niż length × 0,6.
  // Klasa stanowiska z length × 2·radius (× 0,6) musi mieścić się w padzie K-7
  // tej klasy (tests/haloPortTraffic.test.mjs).
  heavy_harvester: { id: 'heavy_harvester', length: 600, radius: 216 },
  belter: { id: 'belter', length: 300, radius: 110 },
  surveyor: { id: 'surveyor', length: 320, radius: 110 },
  refinery_tender: { id: 'refinery_tender', length: 800, radius: 260 },
  tanker: { id: 'tanker', length: 900, radius: 260 },
  salvage_hauler: { id: 'salvage_hauler', length: 700, radius: 240 },
  // Statki robocze złomowania z kreatora kadłubów (src/data/workHulls.js — plik generowany z presetów).
  ...workHullRows((v, id) => ({ id, length: v.length, radius: v.radius })),
  construction_tug: { id: 'construction_tug', length: 360, radius: 140 },
  pirate_raider: { id: 'pirate_raider', length: 480, radius: 170 },
  smuggler: { id: 'smuggler', length: 360, radius: 130 },
  // 160, nie 110: getHullRenderSize trzyma krótszy bok ≥ 64 j., więc dron
  // (płótno 3:2) przy 110 rysowałby się 66 × 64 zamiast 66 × 44.
  repair_drone: { id: 'repair_drone', length: 160, radius: 60 },
  // Jak statek ratunkowy z Z11 (rescue_ship), którego zastępuje: kadłub bez
  // masztu 1179 × 410 px płótna 1774 → w grze ~160 × 55.
  distress_beacon_ship: { id: 'distress_beacon_ship', length: 400, radius: 150 },
  // Role ruchu v2 z własnymi sprite'ami Z11 (assets/ships/*.prompt.md, E13 2026-10-22): łowca nagród i kuter
  // policji (uzbrojone — mostek, gniazda) oraz statek ratunkowy (cywilny).
  bounty_hunter: { id: 'bounty_hunter', length: 440, radius: 150 },
  police_cutter: { id: 'police_cutter', length: 300, radius: 110 },
  rescue_ship: { id: 'rescue_ship', length: 400, radius: 150 },
  // Promy z ludźmi (workforce W7): gabaryty frachtowca tej samej ładowni — te same stanowiska, obrys doku i kolizje
  // (do PNG z generatora rysują się jego sprite'em, D14).
  crew_shuttle: { id: 'crew_shuttle', length: 200, radius: 80 },
  crew_liner: { id: 'crew_liner', length: 520, radius: 180 },
  colony_liner: { id: 'colony_liner', length: 900, radius: 260 },
  // Holownik serwisowy (2026-10-08, src/game/serviceTug.js): naprawia rojem dronów i zabiera „na pakę” statek bez
  // napędu — pokład (ładownia sprite'a, 648 × 344 px płótna 1774) mieści Atlasa (1800 × ~600 j.): 8300 × 0,6 =
  // 4980 j. kadłuba, ~1820 × 970 j. pokładu. Za duży na stanowiska portu (berthClassForHull → null) — przy K-7 stoi
  // przed bramą, ładunek zjeżdża pasem do stanowiska. Sprite zastępczy: przebarwiony heavy_freighter_empty.png.
  service_tug: { id: 'service_tug', length: 8300, radius: 1520 }
};

export const HULL_RENDER_PROFILE_ALIASES = {
  player: 'atlas',
  frigate: 'terran_frigate',
  destroyer: 'terran_destroyer',
  battleship: 'terran_battleship',
  carrier: 'terran_carrier'
};

export function resolveHullRenderProfileId(hullId) {
  const raw = String(hullId || '').trim().toLowerCase();
  if (!raw) return 'atlas';
  if (HULL_RENDER_PROFILES[raw]) return raw;
  if (HULL_RENDER_PROFILE_ALIASES[raw]) return HULL_RENDER_PROFILE_ALIASES[raw];
  return 'atlas';
}

export function getHullRenderProfile(hullId) {
  return HULL_RENDER_PROFILES[resolveHullRenderProfileId(hullId)] || HULL_RENDER_PROFILES.atlas;
}

// ===========================================================================
// WEAPON SIZE TIERS (S / M / L / Capital)
// ---------------------------------------------------------------------------
// The same weapon can be mounted on any hull, but its turret, muzzle flash and
// projectile scale with the SHIP CLASS that carries it. A Tempest Ion looks
// full-size on the Atlas ("as now") and much smaller on a frigate.
//   Frigate              -> S
//   Destroyer            -> M
//   Battleship / Carrier -> L
//   Atlas / Supercapital -> Capital (reference size, unchanged)
// `turret` multiplies the 3D turret mesh (and its attached muzzle flash) scale.
// `bullet` multiplies the projectile trail / core / spark thickness.
// ===========================================================================
export const WEAPON_TIER_SCALE = Object.freeze({
  S:       { turret: 0.50, bullet: 0.55 },
  M:       { turret: 0.70, bullet: 0.74 },
  L:       { turret: 0.88, bullet: 0.90 },
  Capital: { turret: 1.00, bullet: 1.00 }
});

export const WEAPON_TIER_BY_HULL = Object.freeze({
  corvus: 'S',
  terran_frigate: 'S',
  pirate_frigate: 'S',
  terran_destroyer: 'M',
  pirate_destroyer: 'M',
  terran_battleship: 'L',
  terran_carrier: 'L',
  terran_supercapital: 'Capital',
  terran_flagship: 'Capital',
  pirate_supercapital: 'Capital',
  pirate_battleship: 'L',
  // Kadłuby ruchu v2 z uzbrojeniem po awansie do NPC (bez wpisu: Capital).
  pirate_raider: 'M',
  smuggler: 'S',
  bounty_hunter: 'S',
  police_cutter: 'S',
  megafreighter: 'Capital',
  supercapital: 'Capital',
  atlas: 'Capital'
});

export function getWeaponTierForHull(hullProfileId) {
  return WEAPON_TIER_BY_HULL[resolveHullRenderProfileId(hullProfileId)] || 'Capital';
}

// Classify an in-game entity (player ship or NPC) to its hull profile id.
// Mirrors getNpcHullRenderProfileId() in index.html so weapon tiers stay in
// sync with the rendered hull. Fighters/interceptors have no dedicated hull
// profile, so they fall back to the smallest (frigate) tier.
// PIRACI NA KADŁUBACH TERRA NOVY (decyzja użytkownika 2026-12-02, przejście na same statki 3D: „jednostki pirackie na
// razie pomalowane na czerwono Terra Nova”): okręt NPC piratów dostaje RAMĘ kadłuba TN tej samej klasy — sprite i maska
// silnika belek, gniazda, dysze, mostek, rdzeń i światła TN (model 3D z Blendera leży na kratownicy z maski TN), obraz
// w czerwonym malowaniu (src/3d/ships3d/ships/shipGlb.js). Tożsamość pirata zostaje: frakcja, AI, systemy F i broń
// (z typu + isPirate), osiągi lotu (npcFlightHullId). Kadłuby pirackie gracza (zdobyczne, playerHullCatalog) — bez zmian.
// FLAGOWIEC ZAMIAST COLOSSUSA (decyzja użytkownika 2026-12-03: „zamiast Colossusa jest flagowiec — flagowiec = dopracowany
// Colossus”): superkapitał Terra Novy NPC (wezwania, flota, piracki Iron Skull SC na ramie TN) lata ramą flagowca
// (terran_flagship — sprite z rzutu modelu, gniazda z raportu eksportu; wpis lotu z liczbami Colossusa); rama Colossusa
// (terran_supercapital) zostaje w danych (kreator kadłubów, dawne zapisy), jak Atlas — poza rynkiem gracza (`npcOnly`).
export const PIRATE_HULL_AS_TERRAN = Object.freeze({
  pirate_frigate: 'terran_frigate',
  // (niszczyciel piratów — poza tabelą od 2026-12-03: własny model z Blendera `niszczyciel-piraci` na ramie `pirate_destroyer`;
  // pancernik — od 2026-12-04: `pancernik-piraci` „Iron Skull” na ramie `pirate_battleship`)
  pirate_supercapital: 'terran_flagship'
});
/** Kadłuby TN NPC zastąpione nowym modelem: rama dawna → rama nowa. */
export const NPC_HULL_REPLACED = Object.freeze({ terran_supercapital: 'terran_flagship' });
const PIRATE_FLIGHT_OF_FRAME = Object.freeze(Object.fromEntries(
  Object.entries(PIRATE_HULL_AS_TERRAN).map(([p, t]) => [t, p])
));

/** Rama kadłuba NPC: kadłub piracki → kadłub TN tej klasy (PIRATE_HULL_AS_TERRAN), Colossus → flagowiec, reszta bez zmian. */
export function npcHullFrame(hullId) {
  const id = String(hullId || '');
  const tn = PIRATE_HULL_AS_TERRAN[id] || id;
  return NPC_HULL_REPLACED[tn] || (tn === id ? hullId : tn);
}

/** Osiągi lotu NPC: pirat na ramie TN — dawny kadłub piracki tej klasy; reszta i gracz — rama bez zmian. */
export function npcFlightHullId(entity, hullId) {
  if (!entity || entity.isPlayer) return hullId;
  if (entity.isPirate === true && PIRATE_FLIGHT_OF_FRAME[hullId]) return PIRATE_FLIGHT_OF_FRAME[hullId];
  return hullId;
}

export function resolveEntityHullProfileId(entity) {
  if (!entity) return 'atlas';
  const type = String(entity.type || '').toLowerCase();
  if (type.includes('fighter') || type.includes('interceptor')) return 'terran_frigate';
  // Explicit ship frame — set on both player ships and classified NPCs.
  if (entity.shipFrame) return resolveHullRenderProfileId(entity.shipFrame);
  if (entity.activeHullId) return resolveHullRenderProfileId(entity.activeHullId);
  // NPC bez ramy: piraci na kadłubach TN (PIRATE_HULL_AS_TERRAN).
  // pancernik piratów ma własny model (Iron Skull z Blendera, 2026-12-04) — rama `pirate_battleship`
  if (type === 'battleship') return entity.isPirate === true ? 'pirate_battleship' : 'terran_battleship';
  // niszczyciel piratów ma własny model (Reaver z Blendera, 2026-12-03) — rama `pirate_destroyer`
  if (type === 'destroyer') return entity.isPirate === true ? 'pirate_destroyer' : 'terran_destroyer';
  if (type.includes('frigate')) return 'terran_frigate';
  if (type === 'megafreighter' || type.startsWith('megafreighter_')) return 'megafreighter';
  // superkapitał TN i piracki — rama flagowca (flagowiec = dopracowany Colossus, 2026-12-03)
  if (type === 'supercapital') return 'terran_flagship';
  if (type === 'pirate_supercapital') return 'terran_flagship';
  if (type === 'carrier') return 'terran_carrier';
  if (entity.isCapitalShip) return 'terran_carrier';
  return 'atlas';
}

export function getEntityWeaponTier(entity) {
  return getWeaponTierForHull(resolveEntityHullProfileId(entity));
}

export function getHullRenderSize(hullId, sourceWidth = 0, sourceHeight = 0) {
  const profile = getHullRenderProfile(hullId);
  const baseLength = Math.max(MIN_RENDER_SIZE, Number(profile?.length) || 0 || MIN_RENDER_SIZE);
  const targetLength = Math.max(MIN_RENDER_SIZE, Math.round(baseLength * HULL_RENDER_WORLD_SCALE));
  const srcW = Math.max(0, Number(sourceWidth) || 0);
  const srcH = Math.max(0, Number(sourceHeight) || 0);

  let width = targetLength;
  let height = Math.max(MIN_RENDER_SIZE, Math.round(targetLength / DEFAULT_RENDER_ASPECT));

  if (srcW > 0 && srcH > 0) {
    if (srcW >= srcH) {
      width = targetLength;
      height = Math.max(MIN_RENDER_SIZE, Math.round(targetLength * (srcH / srcW)));
    } else {
      height = targetLength;
      width = Math.max(MIN_RENDER_SIZE, Math.round(targetLength * (srcW / srcH)));
    }
  }

  return {
    id: profile.id,
    length: targetLength,
    radius: Math.max(20, Math.round((Number(profile?.radius) || 20) * HULL_RENDER_WORLD_SCALE)),
    w: Math.max(MIN_RENDER_SIZE, Math.round(width)),
    h: Math.max(MIN_RENDER_SIZE, Math.round(height))
  };
}

export const SUPPORT_SHIP_TEMPLATES = {
  fighter: {
    color: FIGHTER_SQUADRON_DEFS.multirole.color,
    count: FIGHTER_SQUADRON_DEFS.multirole.squadSize,
    sensors: { ...SHIP_SENSOR_PROFILES.fighter_combat },
    squadronId: 'multirole',
    stats: fighterStatsFromSquadron(FIGHTER_SQUADRON_DEFS.multirole),
    spawnOffset: { x: -60, y: 0 },
    configureId: 'fighter'
  },
  interceptor: {
    color: FIGHTER_SQUADRON_DEFS.interceptor.color,
    count: FIGHTER_SQUADRON_DEFS.interceptor.squadSize,
    sensors: { ...SHIP_SENSOR_PROFILES.fighter_combat },
    squadronId: 'interceptor',
    stats: fighterStatsFromSquadron(FIGHTER_SQUADRON_DEFS.interceptor),
    configureId: 'interceptor'
  },
  // Role eskadr (2026-10-14, src/data/fighterSquadrons.js): typ encji 'fighter' (supportType) — wszystko, co
  // rozpoznaje myśliwce po typie, działa bez zmian; rolę niesie squadronId / fighterDoctrine.
  bomber: {
    color: FIGHTER_SQUADRON_DEFS.bomber.color,
    count: FIGHTER_SQUADRON_DEFS.bomber.squadSize,
    sensors: { ...SHIP_SENSOR_PROFILES.fighter_combat },
    squadronId: 'bomber',
    supportType: 'fighter',
    stats: fighterStatsFromSquadron(FIGHTER_SQUADRON_DEFS.bomber),
    configureId: 'bomber'
  },
  torpedo_bomber: {
    color: FIGHTER_SQUADRON_DEFS.torpedo.color,
    count: FIGHTER_SQUADRON_DEFS.torpedo.squadSize,
    sensors: { ...SHIP_SENSOR_PROFILES.fighter_combat },
    squadronId: 'torpedo',
    supportType: 'fighter',
    stats: fighterStatsFromSquadron(FIGHTER_SQUADRON_DEFS.torpedo),
    configureId: 'torpedo_bomber'
  },
  gunship: {
    color: FIGHTER_SQUADRON_DEFS.gunship.color,
    count: FIGHTER_SQUADRON_DEFS.gunship.squadSize,
    sensors: { ...SHIP_SENSOR_PROFILES.fighter_combat },
    squadronId: 'gunship',
    supportType: 'fighter',
    stats: fighterStatsFromSquadron(FIGHTER_SQUADRON_DEFS.gunship),
    configureId: 'gunship'
  },
  frigate_pd: {
    shield: { max: 650, val: 650, regenRate: 130, regenDelay: 3.6, impacts: [], state: 'activating' },
    sensors: { ...SHIP_SENSOR_PROFILES.frigate_combat },
    stats: {
      hp: 1200,
      ...flightTemplateStats('terran_frigate'),
      radius: 45,
      mass: 10000,
      rammingMass: 1000,
      friction: 0.985,
      separationRange: 160
    },
    configureId: 'frigate_pd'
  },
  frigate_laser: {
    shield: { max: 900, val: 900, regenRate: 140, regenDelay: 3.8, impacts: [], state: 'activating' },
    sensors: { ...SHIP_SENSOR_PROFILES.frigate_combat },
    stats: {
      hp: 1800,
      ...flightTemplateStats('terran_frigate'),
      radius: 45,
      mass: 10000,
      rammingMass: 1200,
      friction: 0.985,
      separationRange: 150
    },
    configureId: 'frigate_laser'
  },
  destroyer: {
    shield: { max: 2200, val: 2200, regenRate: 200, regenDelay: 4.5, impacts: [], state: 'activating' },
    sensors: { ...SHIP_SENSOR_PROFILES.destroyer_combat },
    stats: {
      hp: 4200,
      ...flightTemplateStats('terran_destroyer'),
      radius: 35,
      mass: 25000,
      rammingMass: 5000,
      friction: 0.986,
      separationRange: 120
    },
    configureId: 'destroyer'
  },
  battleship: {
    shield: { max: 7200, val: 7200, regenRate: 320, regenDelay: 5.2, impacts: [], state: 'activating' },
    sensors: { ...SHIP_SENSOR_PROFILES.battleship_combat },
    stats: {
      hp: 12000,
      ...flightTemplateStats('terran_battleship'),
      radius: 140,
      mass: 50000,
      rammingMass: 8000,
      friction: 0.99,
      separationRange: 440
    },
    configureId: 'battleship'
  },
  pirate_battleship: {
    shield: { max: 7200, val: 7200, regenRate: 320, regenDelay: 5.2, impacts: [], state: 'activating' },
    sensors: { ...SHIP_SENSOR_PROFILES.battleship_combat },
    stats: {
      hp: 12000,
      ...flightTemplateStats('pirate_battleship'),
      radius: 140,
      mass: 50000,
      rammingMass: 8000,
      friction: 0.99,
      separationRange: 440
    },
    configureId: 'battleship',
    supportType: 'battleship',
    pirate: true
  }
};

export const CAPITAL_SHIP_TEMPLATES = {
  carrier: {
    id: 'carrier',
    faction: 'terran',
    shipName: 'Citadella',
    classId: 'carrier',
    displayName: 'Citadella',
    sensors: { ...SHIP_SENSOR_PROFILES.capital_combat },
    roleText: 'Carrier - Terra Nova',
    hull: 42000,
    mass: 100000,
    rammingMass: 15000,
    shield: 28000,
    shieldRegen: 260,
    shieldDelay: 6,
    ...flightTemplateStats('terran_carrier'),
    radius: 192,
    hardpoints: { large: 2, medium: 2 },
    formationOffset: { x: -820, y: 380 },
    weaponRange: 2300,
    weapons: {
      mainCannons: [
        { id: 'port', offset: { x: 0.42, y: -0.18 }, cooldown: 3.4, projectileSpeed: 1700, damage: 210, spread: 0.0038, arc: Math.PI / 2.2 },
        { id: 'starboard', offset: { x: 0.42, y: 0.18 }, cooldown: 3.4, projectileSpeed: 1700, damage: 210, spread: 0.0038, arc: Math.PI / 2.2 }
      ],
      dorsalBatteries: [
        { id: 'dorsal', offset: { x: 0.18, y: 0 }, cooldown: 1.6, projectileSpeed: 1300, damage: 38, spread: 0.012, arc: Math.PI / 1.6 }
      ]
    },
    profile: {
      lengthScale: 1.0,
      widthScale: 4.0,
      hullColor: '#5a7dbe',
      deckColor: '#243150',
      accentColor: '#9dc5ff',
      engineColor: 'rgba(130,200,255,0.9)',
      hangarGlow: 'rgba(160,200,255,0.45)',
      spriteSrc: 'src/assets/ships/citadella-tn.png',
      spriteScale: 1.0,
      spriteRotation: 0,
      shieldRotation: Math.PI / 2,
      spriteOffset: { x: 0, y: 0 },
      spriteLayer: 2,
      spriteEngineGlow: false,
      engineOffsets: [
        { x: -0.44, y: -0.18 },
        { x: -0.44, y: 0.18 },
        { x: -0.48, y: 0 }
      ],
      engineGlowSize: 0.28,
      engineOffsetMode: 'relative'
    }
  },
  supercapital: {
    id: 'supercapital',
    faction: 'terran',
    shipName: 'Colossus',
    classId: 'supercapital',
    displayName: 'Colossus',
    sensors: { ...SHIP_SENSOR_PROFILES.atlas_combat },
    roleText: 'Supercapital - Terra Nova',
    hull: 85000,
    mass: 200000,
    rammingMass: 800000,
    shield: 52000,
    shieldRegen: 400,
    shieldDelay: 8,
    ...flightTemplateStats('terran_supercapital'),
    radius: 300,
    hardpoints: { large: 4, medium: 4 },
    formationOffset: { x: -1200, y: -500 },
    weaponRange: 3200,
    weapons: {},
    profile: {
      lengthScale: 2.1,
      widthScale: 1.2,
      hullColor: '#3d5a8a',
      deckColor: '#1a2940',
      accentColor: '#7ab5ff',
      engineColor: 'rgba(100, 200, 255, 0.85)',
      spriteSrc: 'src/assets/ships/terransupercapital.png',
      spriteScale: 1.0,
      spriteRotation: 0,
      spriteOffset: { x: 0, y: 0 },
      spriteLayer: 2,
      spriteEngineGlow: false,
      engineOffsets: [
        { x: -0.42, y: -0.15 },
        { x: -0.42, y: 0.15 },
        { x: -0.45, y: 0 }
      ],
      engineGlowSize: 0.35,
      engineOffsetMode: 'relative'
    }
  },
  atlas: {
    id: 'atlas',
    faction: 'independent',
    shipName: 'Atlas',
    classId: 'supercapital',
    displayName: 'Atlas',
    sensors: { ...SHIP_SENSOR_PROFILES.atlas_combat },
    roleText: 'Independent Supercapital',
    hull: 85000,
    mass: 200000,
    rammingMass: 800000,
    shield: 52000,
    shieldRegen: 400,
    shieldDelay: 8,
    ...flightTemplateStats('atlas'),
    radius: 300,
    hardpoints: { large: 4, medium: 4 },
    formationOffset: { x: -1200, y: -500 },
    weaponRange: 3200,
    weapons: {},
    disableSupportWing: true,
    profile: {
      lengthScale: 2.1,
      widthScale: 1.2,
      hullColor: '#3d5a8a',
      deckColor: '#1a2940',
      accentColor: '#eeb763',
      engineColor: 'rgba(238, 183, 99, 0.85)',
      spriteSrc: 'assets/capital_ship_rect_v1.png',
      spriteScale: 1.0,
      spriteRotation: 0,
      spriteOffset: { x: 0, y: 0 },
      spriteLayer: 2,
      spriteEngineGlow: false,
      engineOffsets: [
        { x: -0.42, y: -0.15 },
        { x: -0.42, y: 0.15 },
        { x: -0.45, y: 0 }
      ],
      engineGlowSize: 0.35,
      engineOffsetMode: 'relative'
    }
  },
  megafreighter: {
    id: 'megafreighter',
    faction: 'independent',
    displayName: 'Megafreighter',
    sensors: { ...SHIP_SENSOR_PROFILES.capital_combat },
    roleText: 'Megafreighter train',
    hull: 160000,
    mass: 900000,
    rammingMass: 900000,
    shield: 0,
    shieldRegen: 0,
    shieldDelay: 0,
    // Bez autonomicznego AI i uzbrojenia, ale z napędem dla komend RTS.
    // Wagony dostają ruch wyłącznie przez fizyczne sprzęgi.
    accel: 38,
    maxSpeed: 165,
    turn: 0.075,
    radius: 760,
    hardpoints: { large: 0, medium: 0 },
    formationOffset: { x: -2200, y: 900 },
    weaponRange: 0,
    weapons: {},
    staticDummy: true,
    disableEditorLayout: true,
    disableSupportWing: true,
    profile: {
      lengthScale: 4.8,
      widthScale: 1.65,
      hullColor: '#4f6573',
      deckColor: '#1c2b32',
      accentColor: '#b8c5bd',
      spriteSrc: new URL('../../assets/megafreighterfront.png', import.meta.url).href,
      spriteScale: 1.0,
      spriteRotation: 0,
      spriteOffset: { x: 0, y: 0 },
      spriteLayer: 2,
      spriteEngineGlow: false,
      engineOffsets: [],
      engineGlowSize: 0,
      engineOffsetMode: 'relative'
    }
  }
};

// Osobna jednostka piracka; geometria i uzbrojenie pochodzą z jej układu edytora.
CAPITAL_SHIP_TEMPLATES.pirate_supercapital = {
  ...CAPITAL_SHIP_TEMPLATES.supercapital,
  id: 'pirate_supercapital', faction: 'pirate', pirate: true,
  shipName: 'Iron Skull', displayName: 'Iron Skull — Supercapital',
  roleText: 'Supercapital — Piraci',
  ...flightTemplateStats('pirate_supercapital'),
  hardpoints: { large: 15, medium: 4 },
  profile: {
    ...CAPITAL_SHIP_TEMPLATES.supercapital.profile,
    hullColor: '#4a4440', deckColor: '#39332f', accentColor: '#a64a32',
    engineColor: 'rgba(255, 125, 55, 0.85)',
    spriteSrc: 'src/assets/ships/piratecapital.png',
    engineOffsets: []
  }
};
