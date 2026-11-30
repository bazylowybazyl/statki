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
export const SECTOR_VERSION = 4;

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
  /** Chmury — pojedyncze przeszkody na trasach (teren strefy: wolniej, trudniej wykryć); rozmiary: `CLOUD_GEN`. */
  clouds: 40,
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
 * CHMURY — PRZESZKODY NA DRODZE (decyzja użytkownika 2026-11-30: „mają być »przeszkodą na drodze«, nie skupiskami…
 * jedna duża o nieregularnym kształcie; gdzieniegdzie małe też spoko — ujednolicić”). Chmura = POJEDYNCZY obiekt, jedna
 * ciągła masa; duża i mała to ten sam rodzaj obiektu w dwóch rozmiarach. Wszystkie rozmiary w ly. `scale` — JEDEN
 * mnożnik skali chmur: mnoży wymiary chmur (a z nimi kłębów i burz) i odstępy, a skalę szumu brzegu dzieli
 * (`ZONE.cloudNoiseScale`, `CLOUD_SCALE` w sectorZone.js) — zmiana tej liczby to cała zmiana skali chmur
 * (+ `SECTOR_VERSION`, bo mapa się zmienia).
 */
export const CLOUD_GEN = Object.freeze({
  scale: CLOUD_SCALE,
  /** Co która chmura jest mała (4 → trzy duże na jedną małą). */
  smallEvery: 4,
  /** Duża: najdłuższy wymiar i szerokość widocznej masy. Mała: najdłuższy wymiar, szerokość = długość · `smallAspect`. */
  bigLength: Object.freeze([5, 9]),
  bigWidth: Object.freeze([2.5, 5]),
  smallLength: Object.freeze([1.5, 3]),
  smallAspect: Object.freeze([0.55, 0.8]),
  /**
   * Budowa masy (`makeCloudBody`): kłęby-koła wzdłuż krętego grzbietu co `spacing` promienia (≤ 0,85 — pole między
   * sąsiadami nie spada poniżej progu: jedna ciągła masa), skręt grzbietu na krok [rad], do `arms` odnóg (ramiona),
   * promień kłębu = szerokość / `widthPerR`.
   */
  spacing: 0.62,
  bend: 0.42,
  arms: 3,
  widthPerR: 1.9,
  /** „Na drodze”: środek na odcinku między sąsiednimi układami (2 najbliższe; długość odcinka), w tej części odcinka. */
  routeLength: Object.freeze([3.5, 16]),
  routeAt: Object.freeze([0.35, 0.65]),
  /** Oś długa w poprzek trasy ± tyle [rad]. */
  across: 0.6,
  /** Czysta okolica startu: żaden kłąb bliżej Słońca niż tyle (reszta sektora, także rdzeń — z chmurami). */
  clearStart: 6,
  /** Chmury osobno, nie w grupach: przerwa brzeg–brzeg między chmurami co najmniej tyle. */
  gapEdge: 5,
  /** Gwiazda nie w środku masy: pole kłębów w miejscu gwiazdy najwyżej tyle (układ na skraju chmury — tak). */
  starMaxField: 0.75,
  /** Burze: duża chmura — szansa i liczba, mała — szansa jednej; promień i krążenie względem promienia kłębu, okres [s]. */
  stormBig: 0.8,
  stormBigCount: Object.freeze([1, 3]),
  stormSmall: 0.15,
  stormR: Object.freeze([0.55, 0.85]),
  stormOrbit: Object.freeze([0.2, 0.5]),
  stormPeriod: Object.freeze([60, 160]),
  /** Układ „w chmurach” (pola `cloud` / `cloudDensity`): gwiazda w masie albo do tylu ly od jej brzegu. */
  systemShade: 1.0
});
/** Style wyglądu chmur w obrazie (`n.look` — indeks): jeden styl na część mapy (region = najbliższa mgławica-ozdoba). */
export const CLOUD_LOOKS = Object.freeze(['a', 'b', 'c']);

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
  // PRZESZKODY NA DRODZE (decyzja użytkownika 2026-11-30): chmura to pojedyncza, ciągła masa (`makeCloudBody`) leżąca na
  // odcinku między sąsiednimi układami, osią długą w poprzek trasy; chmury stoją osobno (nie w grupach), w całym
  // sektorze poza okolicą startu. Liczby: `CLOUD_GEN`. Gęstość liczy `cloudDensityAt` (sectorZone.js).
  const G = CLOUD_GEN;
  const clouds = [];
  const storms = [];
  const rngCl = new SectorRng(hashU32(seed, 'chmury'));
  // odcinki tras: każdy układ z dwoma najbliższymi sąsiadami (bez powtórzeń), długość w `routeLength`
  const routes = [];
  {
    const seen = new Set();
    for (let i = 0; i < raw.length; i++) {
      let b1 = -1;
      let b2 = -1;
      let d1 = Infinity;
      let d2 = Infinity;
      for (let j = 0; j < raw.length; j++) {
        if (j === i) continue;
        const d = (raw[j].x - raw[i].x) ** 2 + (raw[j].y - raw[i].y) ** 2;
        if (d < d1) { d2 = d1; b2 = b1; d1 = d; b1 = j; } else if (d < d2) { d2 = d; b2 = j; }
      }
      for (const j of [b1, b2]) {
        if (j < 0) continue;
        const key = i < j ? i * 4096 + j : j * 4096 + i;
        if (seen.has(key)) continue;
        seen.add(key);
        const len = Math.sqrt((raw[j].x - raw[i].x) ** 2 + (raw[j].y - raw[i].y) ** 2);
        if (len >= G.routeLength[0] && len <= G.routeLength[1]) routes.push(i < j ? [i, j] : [j, i]);
      }
    }
  }
  const made = [];
  for (let i = 0, tries = 0; i < O.clouds && tries < 12000 && routes.length; tries++) {
    // co `smallEvery`-ta chmura mała, reszta duże (po kolei — odrzucanie prób nie zmienia proporcji)
    const big = (i % G.smallEvery) !== G.smallEvery - 1;
    const route = routes[rngCl.int(0, routes.length - 1)];
    const A = raw[route[0]];
    const Bs = raw[route[1]];
    const at = rngCl.range(G.routeAt[0], G.routeAt[1]);
    const x = A.x + (Bs.x - A.x) * at;
    const y = A.y + (Bs.y - A.y) * at;
    const len = (big ? rngCl.range(G.bigLength[0], G.bigLength[1]) : rngCl.range(G.smallLength[0], G.smallLength[1])) * G.scale;
    const wid = big ? Math.min(len * 0.8, rngCl.range(G.bigWidth[0], G.bigWidth[1]) * G.scale) : len * rngCl.range(G.smallAspect[0], G.smallAspect[1]);
    const angle = Math.atan2(Bs.y - A.y, Bs.x - A.x) + Math.PI / 2 + rngCl.range(-G.across, G.across);
    const density = rngCl.range(0.85, 1.0);
    const stormRoll = rngCl.next();
    // kształt z WŁASNEGO strumienia próby — strojenie budowy masy nie przesuwa rozmieszczenia
    const shape = makeCloudBody(new SectorRng(hashU32(seed, 'chmury-kształt', tries)), len, wid, angle);
    const r = shape.r;
    if (x - r < B.x0 || x + r > B.x1 || y - r < B.y0 || y + r > B.y1) continue;
    let bad = false;
    for (const l of shape.lobes) {
      const lx = x + l.x;
      const ly = y + l.y;
      // czysta okolica startu
      if (Math.sqrt(lx * lx + ly * ly) - l.r < G.clearStart) { bad = true; break; }
      // mgławica nie pod chmurą
      for (const nb of nebulae) if (nebulaDensityRaw(nb, lx, ly) > 0.02) { bad = true; break; }
      if (bad) break;
    }
    if (bad) continue;
    // gwiazda nie w środku masy
    for (let q = 0; q < raw.length && !bad; q++) {
      if ((raw[q].x - x) ** 2 + (raw[q].y - y) ** 2 > r * r) continue;
      if (bodyField(shape.lobes, raw[q].x - x, raw[q].y - y) > G.starMaxField) bad = true;
    }
    // chmury osobno: przerwa brzeg–brzeg (brzeg widocznej masy ~0,8 promienia kłębu)
    for (let q = 0; q < made.length && !bad; q++) {
      const m = made[q];
      const dc = Math.sqrt((m.x - x) ** 2 + (m.y - y) ** 2);
      if (dc - m.r - r >= G.gapEdge * G.scale) continue;
      for (const l1 of shape.lobes) {
        for (const l2 of m.shape.lobes) {
          const d = Math.sqrt((x + l1.x - m.x - l2.x) ** 2 + (y + l1.y - m.y - l2.y) ** 2) - 0.8 * (l1.r + l2.r);
          if (d < G.gapEdge * G.scale) { bad = true; break; }
        }
        if (bad) break;
      }
    }
    if (bad) continue;
    made.push({ x, y, r, shape, big, density, stormRoll, route });
    i++;
  }
  // styl wyglądu i barwa: region = najbliższa mgławica-ozdoba; style rozdane regionom tak, żeby każdy styl miał podobną
  // liczbę chmur (regiony od największego, każdy dostaje styl z najmniejszą dotąd liczbą)
  const regionOf = made.map((m) => {
    let best = -1;
    let bd = Infinity;
    for (let q = 0; q < nebulae.length; q++) {
      const d = (nebulae[q].x - m.x) ** 2 + (nebulae[q].y - m.y) ** 2;
      if (d < bd) { bd = d; best = q; }
    }
    return best;
  });
  const regionCount = nebulae.map((_, q) => regionOf.filter((v) => v === q).length);
  const regionLook = nebulae.map(() => 0);
  {
    const order = nebulae.map((_, q) => q).sort((p1, p2) => regionCount[p2] - regionCount[p1] || p1 - p2);
    const total = CLOUD_LOOKS.map(() => 0);
    for (const q of order) {
      let k = 0;
      for (let j = 1; j < total.length; j++) if (total[j] < total[k]) k = j;
      regionLook[q] = k;
      total[k] += regionCount[q];
    }
  }
  made.forEach((m, mi) => {
    const id = `ch-${mi + 1}`;
    const lobes = [];
    for (const l of m.shape.lobes) lobes.push(round3(m.x + l.x), round3(m.y + l.y), round3(l.r), round3(l.w));
    const region = regionOf[mi];
    const neb = {
      id,
      name: `Chmura ${makeName(rngName)}`,
      size: m.big ? 'duza' : 'mala',
      x: round3(m.x),
      y: round3(m.y),
      // Promień okręgu opisanego na kłębach [ly] (z zapasem na zaokrąglenia) — poza nim gęstość 0.
      r: round3(m.r + 0.004),
      // Obwiednia w osi długiej (`angle`) — układ odniesienia burz; `rx` wzdłuż, `ry` w poprzek.
      rx: round3(m.shape.rx),
      ry: round3(m.shape.ry),
      angle: round3(m.shape.angle),
      density: round3(m.density),
      seed: hashU32(seed, id),
      // Trasa, na której leży chmura (id układów), region (mgławica-ozdoba) i styl wyglądu regionu (`CLOUD_LOOKS`).
      between: Object.freeze([raw[m.route[0]].id, raw[m.route[1]].id]),
      region: region >= 0 ? nebulae[region].id : null,
      regionSeed: region >= 0 ? nebulae[region].seed : hashU32(seed, 'region'),
      look: region >= 0 ? regionLook[region] : 0,
      lobes: Object.freeze(lobes),
      storms: []
    };
    const want = m.big ? (m.stormRoll < G.stormBig ? 1 : 0) : (m.stormRoll < G.stormSmall ? 1 : 0);
    if (want) {
      const rngSt = new SectorRng(hashU32(seed, 'chmury-burze', id));
      const cA = Math.cos(neb.angle);
      const sA = Math.sin(neb.angle);
      // środki burz na kłębach grzbietu (gęsty środek masy)
      const spine = m.shape.lobes.slice(0, m.shape.spine);
      const ns = m.big ? rngSt.int(G.stormBigCount[0], G.stormBigCount[1]) : 1;
      for (let k = 0; k < ns; k++) {
        const sid = `burza-${storms.length + 1}`;
        const l = spine[rngSt.int(0, spine.length - 1)];
        const st = {
          id: sid,
          cloud: id,
          // Środek krążenia w układzie chmury (u, v — ułamki półosi obwiedni), promień i okres krążenia.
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
  });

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
 * „Cień” chmury na układzie (pola `cloud` / `cloudDensity` — start ukryty i trudniejsze wykrycie układu): pełna gęstość
 * w masie, zanik do zera `CLOUD_GEN.systemShade` ly od jej brzegu (brzeg ~0,8 promienia kłębu).
 */
function cloudShadeRaw(n, x, y) {
  if ((x - n.x) ** 2 + (y - n.y) ** 2 > (n.r + CLOUD_GEN.systemShade) ** 2) return 0;
  const L = n.lobes;
  let edge = Infinity;
  for (let i = 0; i < L.length; i += 4) {
    if (L[i + 3] <= 0) continue;
    const d = Math.sqrt((x - L[i]) ** 2 + (y - L[i + 1]) ** 2) - 0.8 * L[i + 2];
    if (d < edge) edge = d;
  }
  return n.density * (1 - smooth(0, CLOUD_GEN.systemShade, Math.max(0, edge)));
}

/** Pole kłębów masy w punkcie względem jej środka (jak `cloudFieldAt`, na kłębach przed zaokrągleniem). */
function bodyField(lobes, x, y) {
  let q = 0;
  for (const l of lobes) {
    const t = ((x - l.x) ** 2 + (y - l.y) ** 2) / (l.r * l.r);
    if (t < 1) q += l.w * (1 - t) * (1 - t);
  }
  return q;
}

/**
 * Masa chmury: JEDNA ciągła bryła o nieregularnym obrysie. Kłęby-koła wzdłuż krętego grzbietu (odstęp `spacing`
 * promienia — pole między sąsiadami zostaje wysoko ponad progiem, więc masa się nie rozpada), grubsza w środku, z
 * krótkimi odnogami (ramiona; każdy kłąb odnogi zachodzi na poprzedni tak samo). Bez osobnych kłębków wokół i bez
 * pustek. `len` — najdłuższy wymiar widocznej masy [ly], `wid` — szerokość, `angle` — kierunek osi długiej.
 * → { lobes: [{ x, y, r, w }] względem środka okręgu opisanego (grzbiet pierwszy — `spine` kłębów), r, rx (wzdłuż osi),
 * ry (w poprzek), angle }. Najwyżej `CLOUD_FIELD.lobesMax` kłębów.
 */
function makeCloudBody(rng, len, wid, angle) {
  const G = CLOUD_GEN;
  const rb = wid / G.widthPerR;
  // grzbiet krótszy od masy o czapy końców (kłęby końcowe są cieńsze), dłuższy o zapas na zakręty
  const run = Math.max(0, (len - rb * 0.9) * 1.08);
  const maxSpine = CLOUD_FIELD.lobesMax - 2;
  const n = Math.max(2, Math.min(maxSpine, Math.ceil(run / (G.spacing * rb)) + 1));
  const step = n > 1 ? run / (n - 1) : 0;
  const L = [];
  let th = rng.range(-0.3, 0.3);
  let px = 0;
  let py = 0;
  for (let i = 0; i < n; i++) {
    const t = n > 1 ? i / (n - 1) : 0.5;
    // grubsza w środku, cieńsze końce; nierówno
    const r = rb * (0.72 + 0.4 * Math.sin(Math.PI * t)) * rng.range(0.85, 1.15);
    L.push({ x: px, y: py, r, w: rng.range(0.85, 1), th });
    th += rng.range(-G.bend, G.bend);
    px += Math.cos(th) * step;
    py += Math.sin(th) * step;
  }
  // odnogi: z kłębów grzbietu (nie z końców) w bok, 1–2 kłęby
  const arms = Math.min(G.arms, CLOUD_FIELD.lobesMax - n, n > 3 ? rng.int(1, G.arms) : rng.int(0, 1));
  for (let k = 0; k < arms && L.length < CLOUD_FIELD.lobesMax; k++) {
    const src = L[n > 2 ? rng.int(1, n - 2) : 0];
    const side = rng.chance(0.5) ? 1 : -1;
    let a = src.th + side * (Math.PI / 2 + rng.range(-0.5, 0.5));
    let cx = src.x;
    let cy = src.y;
    let r = src.r;
    const cnt = rng.int(1, 2);
    for (let j = 0; j < cnt && L.length < CLOUD_FIELD.lobesMax; j++) {
      const nr = r * rng.range(0.62, 0.82);
      const d = (r + nr) * 0.5 * (G.spacing + 0.25);
      cx += Math.cos(a) * d;
      cy += Math.sin(a) * d;
      L.push({ x: cx, y: cy, r: nr, w: rng.range(0.8, 1), th: a });
      a += rng.range(-0.5, 0.5);
      r = nr;
    }
  }
  // oś długa: kierunek od pierwszego do ostatniego kłębu grzbietu → obrót całości na `angle`
  const ax = L[n - 1].x - L[0].x;
  const ay = L[n - 1].y - L[0].y;
  const rot = angle - (ax * ax + ay * ay > 1e-9 ? Math.atan2(ay, ax) : 0);
  const cr = Math.cos(rot);
  const sr = Math.sin(rot);
  for (const l of L) {
    const x = l.x * cr - l.y * sr;
    const y = l.x * sr + l.y * cr;
    l.x = x;
    l.y = y;
  }
  let x0 = Infinity;
  let x1 = -Infinity;
  let y0 = Infinity;
  let y1 = -Infinity;
  for (const l of L) {
    x0 = Math.min(x0, l.x - l.r); x1 = Math.max(x1, l.x + l.r);
    y0 = Math.min(y0, l.y - l.r); y1 = Math.max(y1, l.y + l.r);
  }
  const mx = (x0 + x1) / 2;
  const my = (y0 + y1) / 2;
  const c = Math.cos(angle);
  const sn = Math.sin(angle);
  let r = 0;
  let rx = 0;
  let ry = 0;
  for (const l of L) {
    l.x -= mx;
    l.y -= my;
    r = Math.max(r, Math.sqrt(l.x * l.x + l.y * l.y) + l.r);
    rx = Math.max(rx, Math.abs(l.x * c + l.y * sn) + l.r);
    ry = Math.max(ry, Math.abs(-l.x * sn + l.y * c) + l.r);
  }
  return { lobes: L, spine: n, r, rx, ry, angle };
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
