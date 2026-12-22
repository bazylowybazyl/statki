// ============================================================
// NOWA GRA — WEJŚCIE RADARU TAKTYCZNEGO (`env` dla `radarFeed.collect`) i CZUJNIKI (moduł czysty: bez three, DOM).
//
// Obraz w kopule wybiera przełącznik „Radar kokpitu” (`radar3d.js`): dwa warianty 3D (`src/ui/radar3d/`) albo dawna tarcza
// 2D (`src/ui/radar/`) — rzut Z GÓRY; dane z tego modułu są dla nich te same. Na tarczy 2D
// wysokość kontaktu WZGLĘDEM GRACZA pokazuje grot ▲ / ▼ przy symbolu od |Δz| ≥ `RADAR_TUNE.altMarkMin` (mechanizm
// myśliwców 3D, rozszerzony na wszystkie okręty — `radarFeed` / `radarTracker` / `radarDisplay`); dokładna liczba —
// w karcie celu kokpitu i w podpisie skanu.
// Źródła: encje interfejsu (`encje.js`: okręty → `npcs`, skupiska części → `wrecks`), podkład terenu z kul świata
// (`kuleSwiata` → `features`: Słońce i planety), ring „Halo” (`haloWorld.entries`), pole pasa (`beltWorld`).
// Czujniki: `SensorSystem` starej gry (świadomość `_sensorAwareness` dla znaczników krawędzi, duchy) w kroku fizyki,
// MGŁA WOJNY WYŁĄCZONA (`setFogEnabled(false)` — post mgły na ścieżce jednego świata nie działa; reguła `gra-3d`).
// ============================================================
import { wymiaryKadluba, afiliacja } from './encje.js';
import { czujnikiOkretu } from './skaner.js';
import { RADAR_RANGES } from '../../ui/radar/radarConfig.js';

/** Zasięg radaru na start [j.] (kopuła, H-UP) — przyciski kokpitu zmieniają go w `RADAR_RANGES`. */
export const ZASIEG_RADARU = RADAR_RANGES[2];

/** Cechy podkładu terenu z kul świata: Słońce i planety (`features` radaru). */
export function cechyTerenu(uklad, kule) {
  const out = [];
  for (const k of kule) {
    const ent = k.id === 'sun' ? uklad.SUN : (uklad.planets.find((p) => p.id === k.id) || { x: k.x, y: k.y });
    out.push({ id: k.id, type: k.id === 'sun' ? 'sun' : 'planet', label: k.nazwa, entity: ent, radius: k.R, outerRadius: k.R + (k.atm || 0) });
  }
  return out;
}

/**
 * `env` radaru (obiekt trwały — `odswiezEnv` co ~10 Hz). opcje: { cechy, ringi, pas, ukryty(e), nazwaStacji }.
 */
export function utworzEnvRadaru(opcje = {}) {
  const _hm = { worldW: 0, worldH: 0 };
  return {
    ship: null, npcs: null, stations: null, wrecks: null, coldWrecks: null, loot: null, pods: null, rockets: null, drones: null,
    player2: null, lockedTargets: null, selectedTarget: null, storyTargets: null, travelTarget: null,
    features: opcje.cechy || null, jumpPoints: null, guardMarks: null, rings: opcje.ringi || null, belt: opcje.pas || null, bodies: null,
    weaponRanges: [], massSignatures: null, ghosts: null, vision: 0,
    range: ZASIEG_RADARU, pingSerial: 0, pingSpeed: 60000, pingRange: 90000, paused: false,
    hides: opcje.ukryty || (() => false),
    cloaked: () => false,
    isHostile: (e) => afiliacja(e) === 'hostile',
    outOfAction: (e) => !!e?.isWreck,
    hullMetrics: (e) => wymiaryKadluba(e, _hm),
    spriteOf: () => null,
    spriteRotOf: () => 0,
    nameOf: (e) => String(e?.nazwa || '').toUpperCase(),
    stationName: (st) => String(st?.name || 'STACJA')
  };
}

/**
 * Odświeżenie `env` z świata interfejsu (`encje.js`), skanera, namiaru i zasięgu kokpitu.
 * we = { swiat, skaner, namiar, zasieg, pauza, napedCel: { x, y, label } | null, zasiegiBroni: [{ r, label, rgb }] }.
 */
export function odswiezEnv(env, we) {
  const sw = we.swiat;
  env.ship = sw.gracz;
  // okręty + maszyny (myśliwce, `sw.maszyny`) — jedna tablica trwała, składana w rytmie radaru (10 Hz)
  const M = sw.maszyny;
  if (M && M.length) {
    const L = sw._npcsRadaru || (sw._npcsRadaru = []);
    L.length = 0;
    for (let i = 0; i < sw.npcs.length; i++) L.push(sw.npcs[i]);
    for (let i = 0; i < M.length; i++) L.push(M[i]);
    env.npcs = L;
  } else env.npcs = sw.npcs;
  env.wrecks = sw.czesci;
  env.lockedTargets = we.namiar ? we.namiar.zablokowane : null;
  env.selectedTarget = we.namiar ? we.namiar.cel : null;
  env.range = we.zasieg || ZASIEG_RADARU;
  env.paused = !!we.pauza;
  env.travelTarget = we.napedCel || null;
  env.weaponRanges.length = 0;
  if (Array.isArray(we.zasiegiBroni)) for (const w of we.zasiegiBroni) if (w && w.r > 0) env.weaponRanges.push(w);
  if (sw.gracz) {
    const cz = czujnikiOkretu(sw.gracz);
    env.pingSpeed = cz.scanWaveSpeed;
    env.pingRange = cz.activeRange;
  }
  env.pingSerial = we.skaner ? we.skaner.pingSerial : 0;
  return env;
}

/**
 * Krok czujników (rytm fizyki): `SensorSystem.update` na encjach interfejsu (bez mgły — świadomość w kole
 * czujników pasywnych × sygnatura), `dt` [s]. `SensorSystem` podaje się z zewnątrz (moduł starej gry, singleton).
 */
export function krokCzujnikow(SensorSystem, sw, dt, numerKlatki = 0) {
  if (!sw.gracz) return;
  SensorSystem.update(dt, sw.gracz, sw.npcs, null, null, numerKlatki, { wrecks: sw.czesci });
}
