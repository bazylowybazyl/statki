// src/game/sector/sectorGen.js
//
// GENERATOR SEKTORA — mapa gwiezdna (strefa międzygwiezdna, po której gracz lata między układami, jak
// nadprzestrzeń w Starsectorze). Z jednego ziarna: układy (położenie, klasa gwiazdy, podwójne, skrót
// planet i pasów), podział na zamieszkany RDZEŃ i POGRANICZE, właściciele (frakcje `src/data/factions.js`),
// mgławice i burze, szlaki handlowe rdzenia, bramy warp, kryjówki piratów.
//
// Jednostka strefy: ROK ŚWIETLNY [ly] (liczby małe — float32 w shaderach bez kłopotu; świat układu
// 0–12 mln j. to osobne pudło, reguła `mapa-gwiezdna`). Osie jak w grze 2D: x w prawo, y W DÓŁ.
// Układ Słoneczny — stały rdzeń w (0, 0), id `sol`; prawdziwi sąsiedzi Słońca (Alfa Centauri, Syriusz,
// Tau Ceti…) w stałych miejscach (odległości prawie prawdziwe, kierunek rzutu dobrany); reszta proceduralna.
//
// Rozkład gwiazd nie jest równy: gęstość = tło + RAMIONA (pasma wzdłuż krzywych) + GROMADY − PUSTKI,
// losowanie z odrzuceniem i najmniejszym odstępem (`minSpacing`). Id układów: nazwane — po nazwie
// (`alfa-centauri`), proceduralne — katalog `hf-NNNN` numerowany od Słońca (bliżej = mniejszy numer);
// planety `<idUkładu>:p<n>` (= globalBodyId), pasy `<idUkładu>:pas<n>`, mgławice `mg-<n>`, burze `burza-<n>` — unikalne
// w całym sektorze. Moduł czysty (bez three i DOM), testy: `tests/sector.test.mjs`.

import { FACTION } from '../../data/factions.js';
import { STAR_CLASSES, BINARY_CHANCE, pickStarClass, pickCompanionClass, spectralFor } from './sectorStars.js';
import { generateSystemBodies, solBodies } from './sectorBodies.js';
import { SectorRng, hashU32 } from './sectorRandom.js';
import { CLOUD_FIELD, CLOUD_SCALE } from './sectorZone.js';

/** Wersja układu danych sektora — zapis gracza trzyma ją obok ziarna (inna wersja = inna mapa). */
export const SECTOR_VERSION = 3;

/**
 * Nastawy sektora. 160 × 100 ly, 160 układów: mediana odległości do najbliższego sąsiada ~4–5 ly,
 * przelot do sąsiada ~20–30 s przy prędkości przelotowej 0,2 ly/s (`SECTOR_FLIGHT`), przelot przez
 * cały sektor ~13 min — „minuty, nie godziny” jak w Starsectorze.
 */
export const SECTOR_DEFAULTS = Object.freeze({
  seed: 1,
  count: 160,
  bounds: Object.freeze({ x0: -64, y0: -50, x1: 96, y1: 50 }),
  /** Najmniejszy odstęp gwiazd [ly]. */
  minSpacing: 2.4,
  /** Margines od brzegu sektora [ly]. */
  edgeMargin: 2,
  /** Zamieszkany rdzeń: proceduralne układy bliżej Słońca niż tyle [ly] (nazwani sąsiedzi — zawsze). */
  coreRadius: 21,
  nebulae: 14,
  /** Ławice chmur — teren strefy (wolniej, trudniej wykryć); skupiska w ławicy: `CLOUD_GEN`. */
  cloudShoals: 14,
  pirateBases: 7,
  /** Najdłuższy szlak handlowy rdzenia [ly]. */
  laneMaxLength: 12.5
});

/**
 * Prawdziwi sąsiedzi Słońca — rdzeń stały. `d` — odległość [ly] (prawdziwa; Altair, Wega i Fomalhaut
 * przysunięte do ~17–20 ly, żeby rdzeń był zwarty — prawdziwe 16,7 / 25 / 25,1), `deg` — kierunek rzutu na
 * mapę (y w dół), `star` / `companion` — klasy (Alfa Centauri A+B, Syriusz A+B, Procjon A+B, 61 Cygni
 * A+B), `spectral` — prawdziwe widmo gwiazdy głównej, `faction` — właściciel (siedziby frakcji w strefie),
 * `gate` — brama warp.
 */
export const NAMED_CORE = Object.freeze([
  { id: 'alfa-centauri', spectral: 'G2V', name: 'Alfa Centauri', d: 4.37, deg: 200, star: 'G', companion: 'K', faction: FACTION.TERRA_NOVA, gate: true },
  { id: 'barnard', spectral: 'M4V', name: 'Gwiazda Barnarda', d: 5.96, deg: 95, star: 'M', faction: FACTION.TERRA_NOVA },
  { id: 'wolf-359', spectral: 'M6V', name: 'Wolf 359', d: 7.86, deg: 20, star: 'M', faction: FACTION.MARS, gate: true },
  { id: 'lalande', spectral: 'M2V', name: 'Lalande 21185', d: 8.31, deg: 300, star: 'M', faction: FACTION.MARS },
  { id: 'syriusz', spectral: 'A1V', name: 'Syriusz', d: 8.6, deg: 150, star: 'A', companion: 'D', faction: FACTION.INNER_CONSORTIUM, gate: true },
  { id: 'epsilon-eridani', spectral: 'K2V', name: 'Epsilon Eridani', d: 10.5, deg: 250, star: 'K', faction: FACTION.BELT_UNION, gate: true },
  { id: 'procjon', spectral: 'F5V', name: 'Procjon', d: 11.46, deg: 55, star: 'F', companion: 'D', faction: FACTION.INNER_CONSORTIUM },
  { id: '61-cygni', spectral: 'K5V', name: '61 Cygni', d: 11.4, deg: 330, star: 'K', companion: 'K', faction: FACTION.OUTER_CONSORTIUM, gate: true },
  { id: 'tau-ceti', spectral: 'G8V', name: 'Tau Ceti', d: 11.9, deg: 178, star: 'G', faction: FACTION.BELT_UNION },
  { id: 'epsilon-indi', spectral: 'K5V', name: 'Epsilon Indi', d: 11.87, deg: 222, star: 'K', faction: FACTION.OUTER_CONSORTIUM },
  { id: 'kapteyn', spectral: 'M1V', name: 'Gwiazda Kapteyna', d: 12.8, deg: 118, star: 'M', faction: FACTION.MARS },
  { id: 'altair', spectral: 'A7V', name: 'Altair', d: 16.7, deg: 8, star: 'A', faction: FACTION.INNER_CONSORTIUM },
  { id: 'wega', spectral: 'A0V', name: 'Wega', d: 19.5, deg: 345, star: 'A', faction: FACTION.OUTER_CONSORTIUM, gate: true },
  { id: 'fomalhaut', spectral: 'A3V', name: 'Fomalhaut', d: 19.8, deg: 160, star: 'A', faction: FACTION.BELT_UNION }
].map((s) => Object.freeze(s)));

/** Frakcje handlowe rdzenia (piraci — pogranicze). */
export const CORE_FACTIONS = Object.freeze([
  FACTION.TERRA_NOVA, FACTION.MARS, FACTION.INNER_CONSORTIUM, FACTION.BELT_UNION, FACTION.OUTER_CONSORTIUM
]);

// ── nazwy układów pogranicza (sylaby; unikalne) ─────────────────────────────────────────────────────
const NAME_A = ['Ka', 'Ve', 'Mor', 'Tal', 'Ar', 'Ser', 'Lu', 'Dra', 'Ne', 'Or', 'Ze', 'Kwa', 'Ri', 'Tor', 'Ila', 'Ce',
  'Vo', 'Har', 'Mi', 'Ost', 'Bel', 'Ky', 'Ae', 'Ga', 'Fen', 'Iz', 'Ro', 'Su', 'Vel', 'Nor', 'Est', 'Ul', 'Ja', 'Pra', 'Sko'];
const NAME_B = ['ra', 'li', 'no', 've', 'sa', 'ta', 'ri', 'ma', 'lo', 'de', 'ka', 'zo', 'ne', 'vi', 'ro', 'mi', ''];
const NAME_C = ['n', 's', 'r', 'th', 'x', 'ra', 'ia', 'on', 'us', 'ar', 'is', 'el', 'or', 'um', 'ae', 'ek', 'ys', 'an', 'et'];
const NAME_SUFFIX = ['', '', '', '', ' Prima', ' Minor', ' Major', ' II', ' Vel'];
const NEBULA_KINDS = Object.freeze([['emisyjna', 0.42], ['pylowa', 0.24], ['ciemna', 0.16], ['fioletowa', 0.18]]);
/**
 * CHMURY — SKALA LOTU (decyzja użytkownika 2026-11-30: „mniejsze skupiska na warstwie gameplayowej”, nie obłoki wielkości
 * mgławic). Wszystkie rozmiary w ly. `scale` — JEDEN mnożnik skali skupiska: mnoży promień skupisk (a z nim kłębów i
 * burz) i przesmyki, a skalę szumu brzegu dzieli (`ZONE.cloudNoiseScale`, `CLOUD_SCALE` w sectorZone.js) — zmiana tej
 * liczby to cała zmiana skali chmur (+ `SECTOR_VERSION`, bo mapa się zmienia). Promienie ławic się nie skalują.
 */
export const CLOUD_GEN = Object.freeze({
  scale: CLOUD_SCALE,
  /** Promień docelowy ławicy: zwykła, największa (pierwsza), graniczna przy starcie (druga). */
  shoalR: Object.freeze([4.5, 8.5]),
  shoalBigR: Object.freeze([10, 12.5]),
  shoalNearR: Object.freeze([5.5, 7.5]),
  /** Ławice nie zlewają się: odstęp środków ≥ (r1 + r2) · tyle. */
  shoalOverlap: 0.7,
  /** Czysty rdzeń: okrąg ławicy i każdego skupiska nie bliżej Słońca niż tyle; ławica graniczna — bliżej, najdalej `nearMaxDist`. */
  coreClear: 22,
  coreClearNear: 14,
  nearMaxDist: 40,
  /** Promień docelowy skupiska (× scale) — średnica ~1,6–5 ly; kłęby wychodzą z form (0,25–0,5 promienia). */
  clusterR: Object.freeze([0.8, 2.4]),
  /**
   * Skupisk w ławicy: promień ławicy² · `perR2` (÷ scale²; w granicach min / max), prób na skupisko `triesPer`
   * (przesmyk, rdzeń i mgławice odrzucają część), rozrzut wokół środka płata ławicy (× promień płata).
   */
  perR2: 0.5,
  triesPer: 60,
  jitter: 1.0,
  /**
   * Odstęp skupisk jednej ławicy: środki nie bliżej niż (r1 + r2) · `pack` + `gap` (× scale). Okrąg opisany jest
   * luźniejszy niż widoczna chmura, więc `pack` < 1 daje przesmyki ~0,5–1,5 ly zamiast pustych pól.
   */
  pack: 0.72,
  gap: 0.3,
  minPerShoal: 4,
  maxPerShoal: 36,
  /** Najwięcej skupisk w sektorze (× 12 kłębów × 16 B mieści się w buforze uniformów 64 KB). */
  maxClouds: 320,
  /** Burze: szansa skupiska, szansa drugiej burzy, promień i krążenie względem promienia kłębu, okres [s]. */
  stormChance: 0.2,
  stormSecond: 0.25,
  stormR: Object.freeze([1.1, 1.7]),
  stormOrbit: Object.freeze([0.15, 0.4]),
  stormPeriod: Object.freeze([45, 120]),
  /** Układ „w chmurach” (pola `cloud` / `cloudDensity`): gwiazda w skupisku albo do tylu ly od jego okręgu. */
  systemShade: 1.6
});
/** Formy skupiska (kłęby — `makeCloudLobes`): zwarty kłąb najczęściej, czasem łuk albo pasmo. */
const CLUSTER_FORMS = Object.freeze([['klab', 0.6], ['luk', 0.2], ['pasmo', 0.2]]);
/** Formy ŁAWIC po kolei (rozmieszczenie skupisk — makeCloudLobes): każda forma jest na mapie, kłąb najczęściej. */
const CLOUD_FORMS = Object.freeze(['luk', 'klab', 'pasmo', 'klab', 'pierscien', 'luk', 'pasmo']);

function makeName(rng) {
  const base = rng.pick(NAME_A) + rng.pick(NAME_B) + rng.pick(NAME_C);
  return base + rng.pick(NAME_SUFFIX);
}

function slug(s) {
  return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/g, 'l')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// ── gęstość gwiazd ────────────────────────────────────────────────────────────────────────────────
/** Układ gęstości z ziarna: ramiona, gromady, pustki. */
function makeLayout(seed, B) {
  const rng = new SectorRng(hashU32(seed, 'układ-gęstości'));
  const arms = [
    // Ramię przez rdzeń (jak Ramię Oriona) — Słońce leży przy jego osi.
    { y0: rng.range(-3, 3), slope: rng.range(-0.32, -0.18), amp: rng.range(3, 7), freq: rng.range(0.03, 0.06), ph: rng.range(0, 6.283), w: rng.range(4.2, 5.6), k: 1.5 },
    // Ramię południowe (y w dół) i słabsze północne.
    { y0: rng.range(28, 36), slope: rng.range(-0.3, -0.15), amp: rng.range(3, 8), freq: rng.range(0.025, 0.05), ph: rng.range(0, 6.283), w: rng.range(3.6, 5), k: 1.3 },
    { y0: rng.range(-42, -32), slope: rng.range(-0.25, -0.1), amp: rng.range(2, 6), freq: rng.range(0.03, 0.05), ph: rng.range(0, 6.283), w: rng.range(3, 4.2), k: 0.9 }
  ];
  const clusters = [];
  for (let i = 0; i < 9; i++) {
    let x;
    let y;
    do {
      x = rng.range(B.x0 + 8, B.x1 - 8);
      y = rng.range(B.y0 + 8, B.y1 - 8);
    } while (x * x + y * y < 22 * 22);
    clusters.push({ x, y, s: rng.range(2.4, 4.4), k: rng.range(3, 6) });
  }
  const voids = [];
  for (let i = 0; i < 5; i++) {
    let x;
    let y;
    do {
      x = rng.range(B.x0 + 10, B.x1 - 10);
      y = rng.range(B.y0 + 10, B.y1 - 10);
    } while (x * x + y * y < 30 * 30);
    voids.push({ x, y, r: rng.range(9, 16) });
  }
  return { arms, clusters, voids };
}

function armDistance(arm, x, y) {
  const yc = arm.y0 + arm.slope * x + arm.amp * Math.sin(arm.freq * x + arm.ph);
  return Math.abs(y - yc) / Math.sqrt(1 + arm.slope * arm.slope);
}

/** Gęstość gwiazd w punkcie (względna, ~0,1 … 4). */
export function starDensityAt(layout, x, y) {
  let d = 0.035;
  for (const a of layout.arms) {
    const dist = armDistance(a, x, y);
    d += a.k * Math.exp(-(dist * dist) / (2 * a.w * a.w));
  }
  for (const c of layout.clusters) {
    const dx = x - c.x;
    const dy = y - c.y;
    d += c.k * Math.exp(-(dx * dx + dy * dy) / (2 * c.s * c.s));
  }
  // Rdzeń: łagodne zgęszczenie wokół Słońca (sąsiedzi rdzenia do wypełnienia między nazwanymi gwiazdami).
  d += 0.35 * Math.exp(-(x * x + y * y) / (2 * 16 * 16));
  for (const v of layout.voids) {
    const r = Math.sqrt((x - v.x) ** 2 + (y - v.y) ** 2) / v.r;
    d *= 0.06 + 0.94 * smooth(0.55, 1.0, r);
  }
  return d;
}

/** Siatka do testu odstępu (komórka = odstęp). */
class SpacingGrid {
  constructor(B, cell) {
    this.cell = cell;
    this.x0 = B.x0;
    this.y0 = B.y0;
    this.nx = Math.ceil((B.x1 - B.x0) / cell) + 1;
    this.ny = Math.ceil((B.y1 - B.y0) / cell) + 1;
    this.cells = new Map();
  }

  _key(ix, iy) { return iy * this.nx + ix; }

  add(x, y) {
    const k = this._key(Math.floor((x - this.x0) / this.cell), Math.floor((y - this.y0) / this.cell));
    let list = this.cells.get(k);
    if (!list) this.cells.set(k, (list = []));
    list.push(x, y);
  }

  free(x, y, minD) {
    const ix = Math.floor((x - this.x0) / this.cell);
    const iy = Math.floor((y - this.y0) / this.cell);
    const m2 = minD * minD;
    for (let j = iy - 1; j <= iy + 1; j++) {
      for (let i = ix - 1; i <= ix + 1; i++) {
        const list = this.cells.get(this._key(i, j));
        if (!list) continue;
        for (let n = 0; n < list.length; n += 2) {
          const dx = list[n] - x;
          const dy = list[n + 1] - y;
          if (dx * dx + dy * dy < m2) return false;
        }
      }
    }
    return true;
  }
}

/**
 * Sektor z ziarna. Zwraca obiekt zamrożony (układy, mgławice, burze, szlaki, bramy) + indeksy
 * (`byId`, `indexOf`, `laneNext`). Ten sam `opts` → ten sam sektor (bit w bit).
 */
export function generateSector(opts = {}) {
  const O = { ...SECTOR_DEFAULTS, ...opts, bounds: { ...SECTOR_DEFAULTS.bounds, ...(opts.bounds || {}) } };
  const seed = O.seed >>> 0;
  const B = O.bounds;
  const layout = makeLayout(seed, B);
  const grid = new SpacingGrid(B, O.minSpacing);

  // ── 1. rdzeń stały: Słońce i nazwani sąsiedzi ─────────────────────────────────────────────────
  const raw = [];
  raw.push({ id: 'sol', name: 'Układ Słoneczny', x: 0, y: 0, star: 'G', spectral: 'G2V', companion: null, named: true, faction: FACTION.TERRA_NOVA, gate: true });
  for (const n of NAMED_CORE) {
    const a = n.deg * Math.PI / 180;
    raw.push({ id: n.id, name: n.name, x: round3(n.d * Math.cos(a)), y: round3(n.d * Math.sin(a)), star: n.star, spectral: n.spectral, companion: n.companion || null, named: true, faction: n.faction, gate: !!n.gate });
  }
  for (const s of raw) grid.add(s.x, s.y);

  // ── 2. reszta: losowanie z odrzuceniem wg gęstości, z odstępem ───────────────────────────────
  const rngPos = new SectorRng(hashU32(seed, 'pozycje'));
  const target = Math.max(0, O.count - raw.length);
  const maxD = 4.5;
  const m = O.edgeMargin;
  let placed = 0;
  let attempts = 0;
  const procedural = [];
  while (placed < target && attempts < 600_000) {
    attempts++;
    const x = rngPos.range(B.x0 + m, B.x1 - m);
    const y = rngPos.range(B.y0 + m, B.y1 - m);
    if (rngPos.next() * maxD > starDensityAt(layout, x, y)) continue;
    if (!grid.free(x, y, O.minSpacing)) continue;
    grid.add(x, y);
    procedural.push({ x: round3(x), y: round3(y) });
    placed++;
  }
  // Katalog od Słońca: bliżej = mniejszy numer (stabilny porządek niezależny od kolejności losowania).
  procedural.sort((a, b) => (a.x * a.x + a.y * a.y) - (b.x * b.x + b.y * b.y) || a.x - b.x || a.y - b.y);
  const rngStar = new SectorRng(hashU32(seed, 'gwiazdy'));
  const rngName = new SectorRng(hashU32(seed, 'nazwy'));
  const usedNames = new Set(raw.map((s) => slug(s.name)));
  procedural.forEach((p, i) => {
    const star = pickStarClass(rngStar);
    const companion = rngStar.chance(BINARY_CHANCE) ? pickCompanionClass(star, rngStar) : null;
    let name = makeName(rngName);
    for (let k = 0; usedNames.has(slug(name)) && k < 50; k++) name = makeName(rngName);
    if (usedNames.has(slug(name))) name = `${name} ${i + 1}`;
    usedNames.add(slug(name));
    const num = String(i + 1).padStart(4, '0');
    raw.push({ id: `hf-${num}`, catalog: `HF ${num}`, name, x: p.x, y: p.y, star, companion, named: false, faction: null, gate: false });
  });

  // ── 3. rdzeń i pogranicze, właściciele ──────────────────────────────────────────────────────
  const seats = raw.filter((s) => s.named);
  for (const s of raw) {
    s.distSol = round3(Math.sqrt(s.x * s.x + s.y * s.y));
    s.zone = s.named || s.distSol <= O.coreRadius ? 'core' : 'frontier';
    if (s.zone === 'core' && !s.faction) {
      let best = null;
      let bd = Infinity;
      for (const t of seats) {
        if (t.id === 'sol') continue;
        const d = (t.x - s.x) ** 2 + (t.y - s.y) ** 2;
        if (d < bd) { bd = d; best = t; }
      }
      s.faction = best ? best.faction : FACTION.TERRA_NOVA;
    }
  }

  // ── 4a. mgławice — OZDOBA mapy (te same miejsca, rozmiary i rodzaje co przed chmurami; bez wpływu na grę) ──
  const nebulae = [];
  const rngNeb = new SectorRng(hashU32(seed, 'mgławice'));
  for (let i = 0, tries = 0; i < O.nebulae && tries < 4000; tries++) {
    const big = i === 0;
    const rx = big ? rngNeb.range(15, 20) : rngNeb.range(4.5, 12);
    const ry = rx * rngNeb.range(0.48, 0.82);
    const x = rngNeb.range(B.x0 + rx * 0.5, B.x1 - rx * 0.5);
    const y = rngNeb.range(B.y0 + ry * 0.5, B.y1 - ry * 0.5);
    const dSol = Math.sqrt(x * x + y * y);
    // Rdzeń czysty (szlaki handlowe), jedna mgławica graniczna widoczna od startu (i = 1).
    if (dSol - rx < (i === 1 ? 14 : 22)) continue;
    if (i === 1 && dSol > 40) continue;
    // Mgławice w ramionach częściej (gęstość gwiazd jako szansa).
    if (rngNeb.next() * 2.2 > starDensityAt(layout, x, y) + 0.3) continue;
    let overlap = false;
    for (const n of nebulae) {
      const d = Math.sqrt((n.x - x) ** 2 + (n.y - y) ** 2);
      if (d < (n.rx + rx) * 0.72) { overlap = true; break; }
    }
    if (overlap) continue;
    const kind = rngNeb.weighted(NEBULA_KINDS);
    const id = `mg-${i + 1}`;
    const neb = {
      id,
      name: `Mgławica ${makeName(rngName)}`,
      kind,
      x: round3(x),
      y: round3(y),
      rx: round3(rx),
      ry: round3(ry),
      angle: round3(rngNeb.range(0, Math.PI)),
      density: round3(kind === 'ciemna' ? rngNeb.range(0.8, 1.0) : rngNeb.range(0.6, 0.95)),
      seed: hashU32(seed, id),
      storms: []
    };
    // Dawniej burze mgławicy (dziś burze należą do chmur): losowania zostają — rozmieszczenie mgławic jak w wersji 1.
    if (kind !== 'ciemna' && rx > 7 && rngNeb.chance(0.65)) {
      const ns = rngNeb.int(1, big ? 3 : 2);
      for (let k = 0; k < ns * 7; k++) rngNeb.next();
    }
    neb.storms = Object.freeze(neb.storms);
    nebulae.push(Object.freeze(neb));
    i++;
  }

  // ── 4b. chmury (teren strefy: wolniej i trudniej wykryć) i burze ──────────────────────────────────
  // SKALA LOTU (decyzja użytkownika 2026-11-30): ŁAWICA (rozmieszczenie w jednej z form `CLOUD_FORMS`) = kilka–kilkanaście
  // małych SKUPISK z przesmykami; skupisko (`sector.clouds`) = kilka kłębów-kół, mieści się w kadrze lotu. Liczby:
  // `CLOUD_GEN`. Gęstość liczy `cloudDensityAt` (sectorZone.js). Chmury omijają mgławice (ozdoba ma być widać).
  const G = CLOUD_GEN;
  const clouds = [];
  const shoals = [];
  const storms = [];
  const rngCl = new SectorRng(hashU32(seed, 'chmury'));
  const formShift = rngCl.int(0, CLOUD_FORMS.length - 1);
  for (let i = 0, tries = 0; i < O.cloudShoals && tries < 8000; tries++) {
    const big = i === 0;
    const R = big ? rngCl.range(G.shoalBigR[0], G.shoalBigR[1]) : i === 1 ? rngCl.range(G.shoalNearR[0], G.shoalNearR[1]) : rngCl.range(G.shoalR[0], G.shoalR[1]);
    const form = big ? 'klab' : CLOUD_FORMS[(i + formShift) % CLOUD_FORMS.length];
    // kształt ławicy z WŁASNEGO strumienia próby — strojenie form nie przesuwa rozmieszczenia
    const shape = makeCloudLobes(new SectorRng(hashU32(seed, 'chmury-ławica', tries)), form, R);
    const r = shape.r;
    const x = rngCl.range(B.x0 + r * 0.6, B.x1 - r * 0.6);
    const y = rngCl.range(B.y0 + r * 0.6, B.y1 - r * 0.6);
    const dSol = Math.sqrt(x * x + y * y);
    // Rdzeń czysty (szlaki handlowe), jedna ławica graniczna niedaleko startu (i = 1).
    const coreClear = i === 1 ? G.coreClearNear : G.coreClear;
    if (dSol - r < coreClear) continue;
    if (i === 1 && dSol > G.nearMaxDist) continue;
    // Chmury w ramionach częściej (gęstość gwiazd jako szansa).
    if (rngCl.next() * 2.2 > starDensityAt(layout, x, y) + 0.3) continue;
    let overlap = false;
    for (const sh of shoals) {
      const d = Math.sqrt((sh.x - x) ** 2 + (sh.y - y) ** 2);
      if (d < (sh.r + r) * G.shoalOverlap) { overlap = true; break; }
    }
    if (overlap) continue;
    const shoalId = `law-${i + 1}`;
    const shoalName = `Obłoki ${makeName(rngName)}`;
    const shoalSeed = hashU32(seed, shoalId);
    // skupiska: losowe miejsca w płatach ławicy (większy płat — częściej), z przesmykiem między obrysami, do liczby
    // docelowej z pola ławicy
    const rngS = new SectorRng(hashU32(seed, 'chmury-skupiska', shoalId));
    const mine = [];
    const gap = G.gap * G.scale;
    const pos = shape.lobes.filter((l) => l.w > 0);
    const wsum = pos.reduce((acc, l) => acc + l.r * l.r, 0);
    const target = Math.max(G.minPerShoal, Math.min(G.maxPerShoal, Math.round(R * R * G.perR2 / (G.scale * G.scale))));
    for (let t2 = 0; mine.length < target && t2 < target * G.triesPer; t2++) {
      let pickW = rngS.next() * wsum;
      let lobe = pos[pos.length - 1];
      for (const l of pos) { pickW -= l.r * l.r; if (pickW < 0) { lobe = l; break; } }
      // więcej małych skupisk niż dużych (losowanie kwadratem)
      const ru = rngS.next();
      const rT = (G.clusterR[0] + (G.clusterR[1] - G.clusterR[0]) * ru * ru) * G.scale;
      const cform = rngS.weighted(CLUSTER_FORMS);
      const cs = makeCloudLobes(rngS, cform, rT);
      const a = rngS.range(0, Math.PI * 2);
      const dd = Math.sqrt(rngS.next()) * lobe.r * G.jitter;
      const cx = x + lobe.x + Math.cos(a) * dd;
      const cy = y + lobe.y + Math.sin(a) * dd;
      const density = rngS.range(0.78, 1.0);
      const stormRoll = rngS.next();
      if (cx - cs.r < B.x0 || cx + cs.r > B.x1 || cy - cs.r < B.y0 || cy + cs.r > B.y1) continue;
      if (Math.sqrt(cx * cx + cy * cy) - cs.r < coreClear) continue;
      let bad = false;
      for (const m of mine) {
        if (Math.sqrt((m.x - cx) ** 2 + (m.y - cy) ** 2) < (m.r + cs.r) * G.pack + gap) { bad = true; break; }
      }
      // mgławica nie pod chmurą: skupisko poza elipsą mgławicy
      for (let q = 0; q < nebulae.length && !bad; q++) {
        const nb = nebulae[q];
        if (nebulaDensityRaw(nb, cx, cy) > 0.02 || Math.sqrt((nb.x - cx) ** 2 + (nb.y - cy) ** 2) < cs.r + nb.ry * 0.5) bad = true;
      }
      if (bad) continue;
      mine.push({ x: cx, y: cy, r: cs.r, shape: cs, form: cform, density, stormRoll });
    }
    if (mine.length < G.minPerShoal) continue;
    // sufit liczby skupisk sektora (obraz trzyma kłęby w jednej tablicy uniformów)
    if (clouds.length + mine.length > G.maxClouds) mine.length = Math.max(0, G.maxClouds - clouds.length);
    if (mine.length < G.minPerShoal) break;
    const first = clouds.length;
    let bound = 0;
    for (const m of mine) bound = Math.max(bound, Math.sqrt((m.x - x) ** 2 + (m.y - y) ** 2) + m.r);
    const ids = [];
    for (const m of mine) {
      const id = `ch-${clouds.length + 1}`;
      const lobes = [];
      for (const l of m.shape.lobes) lobes.push(round3(m.x + l.x), round3(m.y + l.y), round3(l.r), round3(l.w));
      const neb = {
        id,
        name: shoalName,
        shoal: shoalId,
        form: m.form,
        x: round3(m.x),
        y: round3(m.y),
        // Promień okręgu opisanego na kłębach [ly] (z zapasem na zaokrąglenia) — poza nim gęstość 0.
        r: round3(m.r + 0.004),
        // Elipsa obwiedni (oś główna `angle`) — układ odniesienia burz.
        rx: round3(m.shape.rx),
        ry: round3(m.shape.ry),
        angle: round3(m.shape.angle),
        density: round3(m.density),
        seed: hashU32(seed, id),
        // Ziarno ławicy — wspólna barwa skupisk jednej ławicy w obrazie.
        shoalSeed,
        lobes: Object.freeze(lobes),
        storms: []
      };
      if (m.stormRoll < G.stormChance) {
        const rngSt = new SectorRng(hashU32(seed, 'chmury-burze', id));
        const cA = Math.cos(neb.angle);
        const sA = Math.sin(neb.angle);
        // środki burz tylko w gęstych kłębach (pustka obok nie zjada pola)
        const field = (px, py) => {
          let q = 0;
          for (const l of m.shape.lobes) {
            const t = ((px - l.x) ** 2 + (py - l.y) ** 2) / (l.r * l.r);
            if (t < 1) q += l.w * (1 - t) * (1 - t);
          }
          return q;
        };
        let pos = m.shape.lobes.filter((l) => l.w > 0 && field(l.x, l.y) >= 0.8);
        if (!pos.length) pos = m.shape.lobes.filter((l) => l.w > 0);
        const ns = rngSt.chance(G.stormSecond) ? 2 : 1;
        for (let k = 0; k < ns; k++) {
          const sid = `burza-${storms.length + 1}`;
          const l = pos[rngSt.int(0, pos.length - 1)];
          const st = {
            id: sid,
            cloud: id,
            // Środek krążenia w układzie skupiska (u, v — ułamki półosi obwiedni), promień i okres krążenia.
            u: round3((l.x * cA + l.y * sA) / neb.rx),
            v: round3((-l.x * sA + l.y * cA) / neb.ry),
            r: round3(l.r * rngSt.range(G.stormR[0], G.stormR[1])),
            orbit: round3(l.r * rngSt.range(G.stormOrbit[0], G.stormOrbit[1])),
            period: round3(rngSt.range(G.stormPeriod[0], G.stormPeriod[1])),
            phase: round3(rngSt.range(0, Math.PI * 2)),
            spin: rngSt.chance(0.5) ? 1 : -1
          };
          storms.push(Object.freeze(st));
          neb.storms.push(sid);
        }
      }
      neb.storms = Object.freeze(neb.storms);
      clouds.push(Object.freeze(neb));
      ids.push(id);
    }
    // `first` / `count` — skupiska ławicy leżą w `sector.clouds` jedno za drugim; `bound` — okrąg obejmujący je wszystkie
    // (szybkie odrzucenie całej ławicy w `zoneAt`)
    shoals.push(Object.freeze({
      id: shoalId, name: shoalName, form, x: round3(x), y: round3(y), r: round3(r), bound: round3(bound + 0.01), seed: shoalSeed,
      first, count: ids.length, clouds: Object.freeze(ids)
    }));
    i++;
  }

  // ── 5. kryjówki piratów (pogranicze, rozrzucone, nie w gęstej mgławicy) ──────────────────────
  const rngPir = new SectorRng(hashU32(seed, 'piraci'));
  const frontierIdx = raw.map((s, i) => i).filter((i) => raw[i].zone === 'frontier' && raw[i].distSol > 26 && raw[i].distSol < 60);
  const pirates = [];
  for (let tries = 0; pirates.length < O.pirateBases && tries < 2000; tries++) {
    const i = rngPir.pick(frontierIdx);
    if (i === undefined) break;
    const s = raw[i];
    if (pirates.some((j) => (raw[j].x - s.x) ** 2 + (raw[j].y - s.y) ** 2 < 13 * 13)) continue;
    pirates.push(i);
    s.faction = FACTION.PIRATES;
    s.pirateBase = true;
  }

  // ── 6. ciała, mgławica układu ───────────────────────────────────────────────────────────────
  const systems = raw.map((s) => {
    const bodies = s.id === 'sol' ? solBodies() : generateSystemBodies(seed, s);
    // mgławica-ozdoba przy gwieździe (informacja na karcie układu) i skupisko chmur (rozgrywka: czujniki)
    let nebula = null;
    let nd = 0;
    for (const n of nebulae) {
      const d = nebulaDensityRaw(n, s.x, s.y);
      if (d > nd) { nd = d; nebula = n.id; }
    }
    if (nd < 0.2) nebula = null;
    let cloud = null;
    let cd = 0;
    for (const n of clouds) {
      const d = cloudShadeRaw(n, s.x, s.y);
      if (d > cd) { cd = d; cloud = n.id; }
    }
    if (cd < 0.2) cloud = null;
    const cls = STAR_CLASSES[s.star];
    const tradeWeight = s.zone !== 'core' ? 0 : s.id === 'sol' ? 5 : s.named ? 2.5 : 1;
    return Object.freeze({
      id: s.id,
      name: s.name,
      catalog: s.catalog || s.name,
      x: s.x,
      y: s.y,
      star: s.star,
      starLabel: cls.label,
      // Widmo: nazwani — prawdziwe, reszta — klasa + podklasa z ziarna układu.
      spectral: s.spectral || spectralFor(s.star, hashU32(seed, s.id, 'widmo') % 10),
      companion: s.companion,
      zone: s.zone,
      faction: s.faction || null,
      distSol: s.distSol,
      inhabited: s.zone === 'core',
      named: !!s.named,
      pirateBase: !!s.pirateBase,
      gate: !!s.gate,
      tradeWeight,
      nebula,
      cloud,
      cloudDensity: round3(cd),
      // nazwa sprzed chmur (czyta ją stan strefy gry): gęstość TERENU przy gwieździe = chmury
      nebulaDensity: round3(cd),
      planets: bodies.planets,
      belts: bodies.belts
    });
  });

  // ── 7. szlaki handlowe rdzenia (graf Gabriela ≤ laneMaxLength + MST — spójny) ──────────────────
  const core = [];
  systems.forEach((s, i) => { if (s.zone === 'core') core.push(i); });
  const lanes = buildLanes(systems, core, O.laneMaxLength);
  const laneNext = buildNextHop(systems.length, core, lanes, systems);

  const byId = new Map(systems.map((s) => [s.id, s]));
  const indexOf = new Map(systems.map((s, i) => [s.id, i]));
  const gates = systems.filter((s) => s.gate).map((s) => Object.freeze({ id: `brama:${s.id}`, system: s.id, faction: s.faction }));
  return Object.freeze({
    version: SECTOR_VERSION,
    seed,
    options: Object.freeze({ ...O, bounds: Object.freeze({ ...B }) }),
    bounds: Object.freeze({ ...B }),
    systems: Object.freeze(systems),
    nebulae: Object.freeze(nebulae),
    clouds: Object.freeze(clouds),
    cloudShoals: Object.freeze(shoals),
    storms: Object.freeze(storms),
    lanes: Object.freeze(lanes.map((l) => Object.freeze(l))),
    gates: Object.freeze(gates),
    core: Object.freeze(core),
    pirateBases: Object.freeze(pirates.slice().sort((a, b) => a - b)),
    layout: Object.freeze(layout),
    byId,
    indexOf,
    laneNext,
    nebulaById: new Map(nebulae.map((n) => [n.id, n])),
    cloudById: new Map(clouds.map((n) => [n.id, n])),
    stormById: new Map(storms.map((s) => [s.id, s])),
    placedProcedural: placed
  });
}

function round3(v) { return Math.round(v * 1000) / 1000; }

/** Gęstość mgławicy bez szumu (elipsa z miękkim brzegiem) — przy generacji (mgławica układu). */
function nebulaDensityRaw(n, x, y) {
  const c = Math.cos(n.angle);
  const s = Math.sin(n.angle);
  const dx = x - n.x;
  const dy = y - n.y;
  const u = (dx * c + dy * s) / n.rx;
  const v = (-dx * s + dy * c) / n.ry;
  const r = Math.sqrt(u * u + v * v);
  return n.density * (1 - smooth(0.55, 1.1, r));
}

/**
 * „Cień” skupiska na układzie (pola `cloud` / `cloudDensity` — start ukryty i trudniejsze wykrycie układu): pełna
 * gęstość w obrębie okręgu skupiska, zanik do zera `CLOUD_GEN.systemShade` ly dalej. Przy małych skupiskach gwiazda
 * rzadko leży w samym kłębie, a ma znaczenie, że stoi w ławicy.
 */
function cloudShadeRaw(n, x, y) {
  const d = Math.sqrt((x - n.x) ** 2 + (y - n.y) ** 2);
  return n.density * (1 - smooth(n.r * 0.8, n.r + CLOUD_GEN.systemShade, d));
}

/**
 * Płaty skupiska chmur w formie `form` o promieniu docelowym `rT` [ly] → { lobes: [{ x, y, r, w }] względem środka
 * okręgu opisanego, r (promień opisany), rx / ry / angle (obwiednia w osi głównej) }. Formy: kłąb (zwarta masa), łuk (półksiężyc z zatoką), pierścień (bańka z pustką), pasmo (ściana).
 * Najwyżej `CLOUD_FIELD.lobesMax` płatów.
 */
function makeCloudLobes(rng, form, rT) {
  const L = [];
  if (form === 'luk') {
    const n = rng.int(8, 10);
    const span = rng.range(2.5, 3.9);
    const rho = rT * 0.62;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const a = -span / 2 + span * t;
      const rr = rho + rT * rng.range(-0.12, 0.12);
      L.push({ x: Math.cos(a) * rr, y: Math.sin(a) * rr, r: rT * (0.31 + 0.14 * Math.sin(Math.PI * t)) * rng.range(0.74, 1.26), w: rng.range(0.8, 1) });
    }
    L.push({ x: rT * 0.05, y: 0, r: rT * 0.44, w: -0.8 });
  } else if (form === 'pierscien') {
    const n = rng.int(9, 10);
    const gap = rng.chance(0.55) ? rng.int(0, n - 1) : -1;
    const a0 = rng.range(0, Math.PI * 2);
    const squash = rng.range(0.68, 0.95);
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * Math.PI * 2 + rng.range(-0.2, 0.2);
      const rr = rT * rng.range(0.47, 0.66);
      const lr = rT * rng.range(0.25, 0.45);
      const w = rng.range(0.75, 1);
      if (i !== gap) L.push({ x: Math.cos(a) * rr, y: Math.sin(a) * rr * squash, r: lr, w });
    }
    L.push({ x: 0, y: 0, r: rT * 0.36, w: -1 });
  } else if (form === 'pasmo') {
    const n = rng.int(7, 9);
    const f = rng.range(0.6, 1.1);
    const ph = rng.range(0, Math.PI * 2);
    const amp = rT * rng.range(0.12, 0.24);
    for (let i = 0; i < n; i++) {
      const t = -1 + 2 * i / (n - 1);
      L.push({ x: t * rT * 0.76, y: amp * Math.sin(t * Math.PI * f + ph), r: rT * rng.range(0.26, 0.36), w: rng.range(0.8, 1) });
    }
    const buds = rng.int(1, 2);
    for (let k = 0; k < buds; k++) {
      const src = L[rng.int(1, n - 2)];
      const side = rng.chance(0.5) ? 1 : -1;
      L.push({ x: src.x + rT * rng.range(-0.08, 0.08), y: src.y + side * rT * rng.range(0.22, 0.3), r: rT * rng.range(0.2, 0.28), w: rng.range(0.7, 0.95) });
    }
  } else {
    // kłąb: płat środkowy i wieniec mniejszych, czasem wyrwa
    const n = rng.int(6, 9);
    L.push({ x: 0, y: 0, r: rT * rng.range(0.46, 0.54), w: 1 });
    const a0 = rng.range(0, Math.PI * 2);
    for (let i = 1; i < n; i++) {
      const a = a0 + (i / (n - 1)) * Math.PI * 2 + rng.range(-0.4, 0.4);
      const d = rT * rng.range(0.3, 0.6);
      L.push({ x: Math.cos(a) * d, y: Math.sin(a) * d, r: rT * rng.range(0.25, 0.4), w: rng.range(0.7, 1) });
    }
    if (rng.chance(0.4)) {
      const a = rng.range(0, Math.PI * 2);
      L.push({ x: Math.cos(a) * rT * 0.34, y: Math.sin(a) * rT * 0.34, r: rT * rng.range(0.16, 0.22), w: -0.9 });
    }
  }
  // kłębki przy brzegu (osobne chmurki wokół skupiska), póki jest miejsce w limicie płatów
  const sats = Math.min(CLOUD_FIELD.lobesMax - L.length, rng.int(1, 2));
  for (let k = 0; k < sats; k++) {
    const src = L[rng.int(0, L.length - 1)];
    const a = rng.range(0, Math.PI * 2);
    const d = Math.abs(src.r) * rng.range(1.0, 1.35);
    L.push({ x: src.x + Math.cos(a) * d, y: src.y + Math.sin(a) * d, r: rT * rng.range(0.12, 0.2), w: rng.range(0.8, 1) });
  }
  // obrót całości, środek okręgu opisanego w (0, 0)
  const angle = rng.range(0, Math.PI);
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const rot = (p) => { const x = p.x * c - p.y * s; const y = p.x * s + p.y * c; p.x = x; p.y = y; };
  for (const l of L) rot(l);
  let x0 = Infinity;
  let x1 = -Infinity;
  let y0 = Infinity;
  let y1 = -Infinity;
  for (const l of L) {
    if (l.w <= 0) continue;
    x0 = Math.min(x0, l.x - l.r); x1 = Math.max(x1, l.x + l.r);
    y0 = Math.min(y0, l.y - l.r); y1 = Math.max(y1, l.y + l.r);
  }
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  let r = 0;
  let rx = 0;
  let ry = 0;
  for (const l of L) {
    l.x -= cx; l.y -= cy;
    if (l.w <= 0) continue;
    r = Math.max(r, Math.sqrt(l.x * l.x + l.y * l.y) + l.r);
    rx = Math.max(rx, Math.abs(l.x * c + l.y * s) + l.r);
    ry = Math.max(ry, Math.abs(-l.x * s + l.y * c) + l.r);
  }
  return { lobes: L, r, rx, ry, angle };
}

/** Szlaki: graf Gabriela na układach rdzenia (krawędź, gdy w kole na niej nie ma innej gwiazdy) ≤ maxLen, + MST. */
function buildLanes(systems, core, maxLen) {
  const key = (a, b) => (a < b ? `${a}-${b}` : `${b}-${a}`);
  const set = new Map();
  const d2 = (i, j) => (systems[i].x - systems[j].x) ** 2 + (systems[i].y - systems[j].y) ** 2;
  for (let a = 0; a < core.length; a++) {
    for (let b = a + 1; b < core.length; b++) {
      const i = core[a];
      const j = core[b];
      const dd = d2(i, j);
      if (dd > maxLen * maxLen) continue;
      const mx = (systems[i].x + systems[j].x) / 2;
      const my = (systems[i].y + systems[j].y) / 2;
      const rr = dd / 4;
      let ok = true;
      for (const k of core) {
        if (k === i || k === j) continue;
        if ((systems[k].x - mx) ** 2 + (systems[k].y - my) ** 2 < rr) { ok = false; break; }
      }
      if (ok) set.set(key(i, j), [i, j]);
    }
  }
  // MST (Prim) — spójność rdzenia także przy dziurach dłuższych niż maxLen.
  const inTree = new Set([core[0]]);
  while (inTree.size < core.length) {
    let best = null;
    let bd = Infinity;
    for (const i of inTree) {
      for (const j of core) {
        if (inTree.has(j)) continue;
        const dd = d2(i, j);
        if (dd < bd) { bd = dd; best = [i, j]; }
      }
    }
    if (!best) break;
    inTree.add(best[1]);
    set.set(key(best[0], best[1]), best);
  }
  return [...set.values()].map(([i, j]) => [Math.min(i, j), Math.max(i, j), round3(Math.sqrt(d2(i, j)))])
    .sort((p, q) => p[0] - q[0] || p[1] - q[1]);
}

/** Następny przystanek najkrótszej trasy po szlakach: `next[from * N + to]` (Int16, −1 = brak). Dijkstra z każdego węzła rdzenia. */
function buildNextHop(N, core, lanes, systems) {
  const next = new Int16Array(N * N).fill(-1);
  const adj = new Map(core.map((i) => [i, []]));
  for (const [i, j, len] of lanes) {
    adj.get(i).push([j, len]);
    adj.get(j).push([i, len]);
  }
  for (const src of core) {
    const dist = new Map(core.map((i) => [i, Infinity]));
    const first = new Map();
    dist.set(src, 0);
    const done = new Set();
    while (done.size < core.length) {
      let u = -1;
      let bd = Infinity;
      for (const i of core) if (!done.has(i) && dist.get(i) < bd) { bd = dist.get(i); u = i; }
      if (u < 0) break;
      done.add(u);
      for (const [v, len] of adj.get(u)) {
        const nd = bd + len;
        if (nd < dist.get(v)) {
          dist.set(v, nd);
          first.set(v, u === src ? v : first.get(u));
        }
      }
    }
    for (const [dst, hop] of first) next[src * N + dst] = hop;
  }
  void systems;
  return next;
}

/** Trasa po szlakach (indeksy układów, od `from` do `to` włącznie) — UI i testy. */
export function lanePath(sector, from, to) {
  const N = sector.systems.length;
  const path = [from];
  let cur = from;
  for (let k = 0; cur !== to && k < N; k++) {
    cur = sector.laneNext[cur * N + to];
    if (cur < 0) return null;
    path.push(cur);
  }
  return cur === to ? path : null;
}

/** Statystyki sektora (raport, testy): liczby, odstępy do najbliższego sąsiada [ly]. */
export function sectorSummary(sector) {
  const S = sector.systems;
  const nn = S.map((a, i) => {
    let best = Infinity;
    for (let j = 0; j < S.length; j++) {
      if (j === i) continue;
      const d = Math.sqrt((S[j].x - a.x) ** 2 + (S[j].y - a.y) ** 2);
      if (d < best) best = d;
    }
    return best;
  }).sort((a, b) => a - b);
  const q = (p) => nn[Math.min(nn.length - 1, Math.floor(p * nn.length))];
  const classes = {};
  let planets = 0;
  let binaries = 0;
  for (const s of S) {
    classes[s.star] = (classes[s.star] || 0) + 1;
    planets += s.planets.length;
    if (s.companion) binaries++;
  }
  return {
    systems: S.length,
    core: sector.core.length,
    frontier: S.length - sector.core.length,
    planets,
    binaries,
    classes,
    nebulae: sector.nebulae.length,
    clouds: sector.clouds.length,
    cloudShoals: sector.cloudShoals.length,
    storms: sector.storms.length,
    lanes: sector.lanes.length,
    gates: sector.gates.length,
    pirateBases: sector.pirateBases.length,
    nnMin: round3(nn[0]),
    nnMedian: round3(q(0.5)),
    nnP90: round3(q(0.9)),
    nnMax: round3(nn[nn.length - 1])
  };
}
