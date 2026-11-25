// src/game/zone/zoneBattle.js
//
// BITWA W STREFIE (etap 2, docs/PLAN-mapa-gwiezdna.md § „Model walki”, P4 i P5; reguła `strefa-w-grze`) — plan
// spotkania z bandą piratów: skład (`fleetComposition` minus straty), kadłuby gry (`src/data/fleetHulls.js`), fale
// (na polu najwyżej 12 okrętów wroga; kolejna fala, gdy na polu zostaje mniej niż 8), miejsca i kierunek przylotu (szyk
// klinem 8–14 km od Atlasa od strony pościgu), manifest łupu bandy (zapasy własne zawsze — ogniwa paliwa strefy,
// amunicja, części; ładunek zrabowany, gdy `loot === true`) podzielony na okręty, warunek ucieczki (żaden wróg bliżej
// niż 30 km) i wynik. Moduł czysty: liczby świata gry w j. (1 km = 1000 j.), losowanie tylko z hasza id floty.

import { hashU32, rngStep } from '../sector/sectorRandom.js';
import { fleetComposition } from '../sector/sectorFleets.js';
import { fleetHullFor, FLEET_COMBAT_CLASSES } from '../../data/fleetHulls.js';

export const ZONE_BATTLE = Object.freeze({
  /** Na polu naraz najwyżej tyle okrętów wroga. */
  maxOnField: 12,
  /** Kolejna fala, gdy na polu zostaje mniej niż tyle. */
  waveBelow: 8,
  /** Szyk wroga: wierzchołek klina tyle od Atlasa [j.]. */
  spawnMin: 8000,
  spawnMax: 14000,
  /** Klin: odstęp rzędów wstecz i boków [j.]. */
  wedgeBack: 1400,
  wedgeSide: 1300,
  /** Tunel przylotu wroga zaczyna się tyle za szykiem [j.] (od strony pościgu). */
  originDist: 400000,
  /** Ucieczka: start skoku z pola — żaden wrogi okręt bliżej niż tyle [j.]. */
  disengageRange: 30000,
  /** Histereza: w `charge` / `out` skoku z pola przerwanie dopiero, gdy wróg wejdzie bliżej niż tyle [j.]. */
  disengageAbortRange: 25000,
  /** Ogniwo paliwa strefy z łupu: tyle paliwa przy podniesieniu (bez miejsca w ładowni). */
  fuelCellFuel: 10,
  /** Odstęp fal [s] (najkrócej) — bez wezwań co klatkę przy szybkich zestrzeleniach. */
  waveCooldown: 4
});

/** Towary zrabowane (konwoje rdzenia) — pula ładunku bandy po napadzie. */
const PLUNDER_GOODS = Object.freeze(['steel', 'chips', 'polymer', 'optic_lens', 'titan_alloy', 'fusion_fuel', 'avionics', 'coolant']);

/** Skład floty bez strat: klasy kadłubów (prowadzący pierwszy); straty zdejmują okręty od końca składu. */
export function fleetCompositionAlive(fleet) {
  const comp = fleetComposition(fleet);
  const lost = Math.max(0, Math.min(comp.length, fleet?.losses | 0));
  return lost ? comp.slice(0, comp.length - lost) : comp;
}

/**
 * Manifest łupu bandy (D12 w wersji do czasu E19–E21): z hasza id floty — zapasy własne zawsze (ogniwa paliwa strefy,
 * amunicja, części), ładunek zrabowany (towary z `resources.js`), gdy `fleet.loot === true`. Zwraca
 * { fuelCells, cargo: { towar: sztuki } }.
 */
export function pirateLootManifest(fleet) {
  const s = Math.max(1, fleet?.strength | 0);
  const r = { rng: hashU32('łup bandy', String(fleet?.id || '')) };
  const cargo = {
    ammo_kinetic: 20 + 10 * s + Math.floor(rngStep(r) * 10),
    missile_round: 4 + 2 * s,
    hull_plate: 3 + s + Math.floor(rngStep(r) * 3)
  };
  if (fleet?.loot) {
    const kinds = 2 + Math.floor(rngStep(r) * 2);
    for (let k = 0; k < kinds; k++) {
      const id = PLUNDER_GOODS[Math.floor(rngStep(r) * PLUNDER_GOODS.length) % PLUNDER_GOODS.length];
      cargo[id] = (cargo[id] || 0) + 8 + Math.floor(rngStep(r) * 16) + 4 * s;
    }
  }
  return { fuelCells: 2 + s, cargo };
}

/**
 * Podział manifestu na `n` okrętów (część na okręt — wyrzuca ją zniszczony okręt): każda pozycja po równo, reszta po
 * kolei od pierwszego. Zwraca tablicę `n` × { fuelCells, cargo }.
 */
export function splitLootManifest(manifest, n) {
  const out = [];
  const count = Math.max(0, n | 0);
  for (let i = 0; i < count; i++) out.push({ fuelCells: 0, cargo: {} });
  if (!count) return out;
  const spread = (units, put) => {
    const base = Math.floor(units / count);
    const rest = units - base * count;
    for (let i = 0; i < count; i++) {
      const u = base + (i < rest ? 1 : 0);
      if (u > 0) put(out[i], u);
    }
  };
  spread(Math.max(0, manifest?.fuelCells | 0), (o, u) => { o.fuelCells += u; });
  for (const id of Object.keys(manifest?.cargo || {}).sort()) {
    spread(Math.max(0, manifest.cargo[id] | 0), (o, u) => { o.cargo[id] = (o.cargo[id] || 0) + u; });
  }
  return out;
}

/**
 * Plan spotkania z flotą `fleet` (rekord floty sektora). ŁUP raz na życie bandy (przegląd etapu 2, uwaga 1): manifest
 * dzielony na PEŁNY skład bojowy (`fleetComposition`), a żywe okręty — straty zdejmują skład od końca, więc indeksy
 * `< liczebność − losses` — niosą tylko swoje pierwotne części; łup zestrzelonych wcześniej (ucieczka gracza) nie wraca
 * w następnym spotkaniu. `opts`: `initiator` ('pirate' — przechwycenie, 'player' —
 * atak), `dirX`, `dirY` — kierunek, z którego przychodzi wróg (od Atlasa do floty w strefie; zerowy — zza rufy przy
 * przechwyceniu, przed dziobem przy ataku), `heading` — kurs Atlasa w strefie. Zwraca { fleetId, name, kind, initiator,
 * ships: [{ i, cls, key, mode, loot }], total, dirX, dirY, heading, waves: [] (numery okrętów fal — `nextWave`),
 * spawned, lootTotal }.
 */
export function planEncounter(fleet, opts = {}) {
  const full = fleetComposition(fleet);
  const alive = full.length - Math.max(0, Math.min(full.length, fleet?.losses | 0));
  // okręty bojowe pełnego składu (indeks w składzie — żywy, gdy < alive); kadłub z numeru okrętu bojowego
  const all = [];
  for (let i = 0; i < full.length; i++) {
    const cls = full[i];
    if (!FLEET_COMBAT_CLASSES.includes(cls)) continue;
    const hull = fleetHullFor(fleet, cls, all.length);
    if (hull) all.push({ at: i, cls, key: hull.key, mode: hull.mode });
  }
  const manifest = fleet?.kind === 'pirate' ? pirateLootManifest(fleet) : { fuelCells: 0, cargo: {} };
  const parts = splitLootManifest(manifest, all.length);
  const ships = [];
  for (let k = 0; k < all.length; k++) {
    const s = all[k];
    if (s.at >= alive) continue;
    ships.push({ i: ships.length, cls: s.cls, key: s.key, mode: s.mode, loot: parts[k] });
  }
  const heading = Number(opts.heading) || 0;
  let dx = Number(opts.dirX) || 0;
  let dy = Number(opts.dirY) || 0;
  const d = Math.sqrt(dx * dx + dy * dy);
  if (d > 1e-9) { dx /= d; dy /= d; }
  else {
    const back = opts.initiator === 'player' ? 0 : Math.PI;
    dx = Math.cos(heading + back);
    dy = Math.sin(heading + back);
  }
  return {
    fleetId: String(fleet?.id || ''),
    name: String(fleet?.name || ''),
    kind: String(fleet?.kind || ''),
    initiator: opts.initiator === 'player' ? 'player' : 'pirate',
    ships,
    total: ships.length,
    dirX: dx,
    dirY: dy,
    heading,
    waves: [],
    spawned: 0,
    lootTotal: manifest
  };
}

/** Brak fali — wspólna zamrożona tablica (klatka bitwy pyta o falę co klatkę; przegląd etapu 2, uwaga 9). */
export const NO_WAVE = Object.freeze([]);

/**
 * Następna fala: ile okrętów wezwać, gdy na polu żyje `alive` (0 — bez fali). Pierwsza fala — do `maxOnField`; kolejne,
 * gdy żywych < `waveBelow`, dopełniają do `maxOnField`. Zapisuje numery okrętów fali w `plan.waves` i przesuwa
 * `plan.spawned`; zwraca tablicę numerów (bez fali — wspólna `NO_WAVE`, bez alokacji).
 */
export function nextWave(plan, alive) {
  const left = plan.total - plan.spawned;
  if (left <= 0) return NO_WAVE;
  if (plan.spawned > 0 && alive >= ZONE_BATTLE.waveBelow) return NO_WAVE;
  const room = Math.max(0, ZONE_BATTLE.maxOnField - Math.max(0, alive | 0));
  const n = Math.min(left, room);
  if (n <= 0) return NO_WAVE;
  const list = [];
  for (let k = 0; k < n; k++) list.push(plan.spawned + k);
  plan.spawned += n;
  plan.waves.push(list);
  return list;
}

/**
 * Miejsca szyku fali (klin, prowadzący najbliżej Atlasa) → tablica { x, y, angle } dla `count` okrętów; `ox`, `oy` —
 * Atlas; odległość wierzchołka 8–14 km z hasza floty i numeru fali. `angle` — kurs na Atlasa. Źródło tunelu przylotu —
 * `encounterOrigin`.
 */
export function waveFormation(plan, waveIndex, count, ox, oy) {
  const B = ZONE_BATTLE;
  const h = hashU32('fala bitwy', plan.fleetId, waveIndex | 0);
  const dist = B.spawnMin + (h % 1000) / 1000 * (B.spawnMax - B.spawnMin);
  const ax = ox + plan.dirX * dist;
  const ay = oy + plan.dirY * dist;
  const px = -plan.dirY;
  const py = plan.dirX;
  const angle = Math.atan2(-plan.dirY, -plan.dirX);
  const out = [];
  for (let k = 0; k < count; k++) {
    const row = Math.ceil(k / 2);
    const side = k === 0 ? 0 : (k % 2 ? 1 : -1);
    out.push({
      x: ax + plan.dirX * row * B.wedgeBack + px * side * row * B.wedgeSide,
      y: ay + plan.dirY * row * B.wedgeBack + py * side * row * B.wedgeSide,
      angle
    });
  }
  return out;
}

/** Skąd leci tunel przylotu wroga (za szykiem, od strony pościgu). */
export function encounterOrigin(plan, ox, oy) {
  return { x: ox + plan.dirX * ZONE_BATTLE.originDist, y: oy + plan.dirY * ZONE_BATTLE.originDist };
}

/** Ucieczka możliwa: żaden żywy wróg z listy (x, y; `dead` pominięte) bliżej niż `disengageRange` od (px, py). */
export function canDisengage(px, py, enemies, range = ZONE_BATTLE.disengageRange) {
  const r2 = range * range;
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (!e || e.dead) continue;
    const ex = Number.isFinite(e.x) ? e.x : e.pos?.x;
    const ey = Number.isFinite(e.y) ? e.y : e.pos?.y;
    if (!Number.isFinite(ex) || !Number.isFinite(ey)) continue;
    if ((ex - px) ** 2 + (ey - py) ** 2 < r2) return false;
  }
  return true;
}

/**
 * Wynik spotkania: `victory` — cały skład zniszczony, `defeat` — Atlas zniszczony, `escape` — skok w strefę z żywym
 * wrogiem. `destroyed` — zniszczone okręty wroga.
 */
export function encounterOutcome(plan, destroyed, playerDead = false) {
  if (playerDead) return 'defeat';
  return destroyed >= plan.total ? 'victory' : 'escape';
}
