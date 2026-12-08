// dema/warp-kilwater-gemini/przyloty.js
//
// ETAP 4 — SCENA „PRZYLOTY I ODLOTY OBOK” (wybór sceny w panelu dema): Atlas gracza stoi przy planecie w skali gry,
// a obok, kilka–kilkanaście długości kadłuba od niego, okręty NPC przylatują z warpa i odlatują w warp.
//
// CO Z GRY (kod gry, nie odwzorowania):
//   • rejestr ruchu warpa createWarpTraffic (src/game/warpTraffic.js): oś przylotu „teraz” (arrive — zwiastun, wlot,
//     gwałtowne hamowanie, wyjście z pędem warpExitMomentum klasy lotu okrętu) i odlotu (depart, drive — ładowanie, kop,
//     rozpęd, zniknięcie w punkcie skoku), prowadzenie encji w tunelu (poza, prędkość, duch), onGone;
//   • wygląd przylotów i odlotów — WarpNurt (warpBegin / warpAttach / warpEnd — te same wywołania, które w grze robi dekoder
//     rozkazów warpTrafficCommands.js) z arrivals.js, warpSW.js i drobinami sparks.js / sparkRecipes.js (styl frakcji:
//     paleta `crimson` i drobiny piratów z entityWarpPaletteId / isPirate);
//   • modele okrętów — partia modeli gry (ProxyModelFrame, LOD gry), te same co Atlas.
// KILWATER JEDNOSTKI (nie z gry i nie wprost ze wzoru — przekład etapu 3 na NPC): na każdą jednostkę osobna tafla
// (kilwaterTSL.js: createUnitWakePlane — jeden materiał, parametry na obiekt), skala z długości kadłuba, fazy z osi gry:
//   przylot — wlot z klinem za rufą, w wlocie klin zwija się w smugę (smuga gry `warpSW`), przy hamowaniu zatrzask
//   (klin gaśnie z zatrzaskiem smugi gry) i fala doganiająca Gemini od rufy przed dziób;
//   odlot — elipsy ładowania pod okrętem, kop: błysk i pierścień Gemini, klin rozchyla się ze smugi kopu (0,35 s),
//   okręt znika w punkcie skoku, klin gaśnie.
// Jeden obraz na zdarzenie: przy włączonym kilwaterze fale refrakcji gry (przylot — hamowanie, odlot — kop i punkt skoku)
// i błysk kopu odlotu gry (mniejszy niż błysk Gemini) nie rysują się (wejscieGry.js: polityka WarpNurt).
// Kształt (ksztalt.js, przyciski panelu): szerokość fali; narastanie — koniec klina w świecie, w punkcie pojawienia się
// (przylot) albo kopu (odlot), długość = droga okrętu od niego; fala doganiająca rośnie od wierzchołka wstecz.

import { createWarpTraffic } from '../../src/game/warpTraffic.js';
import { WarpNurt } from '../../src/3d/warp/warpNurt.js';
import { sampleWarpRush, warpExitMomentum, WARP_EXIT_MOMENTUM } from '../../src/game/warpDrive.js';
import { SHIP_FLIGHT_SPECS } from '../../src/data/shipFlightSpecs.js';
import { WARP_SW } from '../../src/3d/warp/warpSW.js';
import { parseShipGlb, placeShipGlbData, shipGlbUrl, SHIP_GLB_MODELS } from '../../src/3d/ships3d/ships/shipGlb.js';
import { createUnitWakePlane, createUnitWakeBatch, packUnitSlot, newUnitWakeParams, UNIT_STRIDE } from './kilwaterTSL.js';

/**
 * LOD TAFLI JEDNOSTEK (partia — kilwaterTSL.js: createUnitWakeBatch; uwaga użytkownika 2026-12-06: „LOD i stresstest”):
 * długość kadłuba na ekranie [px bufora] ≥ `full` — gradient tafli z trzech próbek tam, gdzie tafla ma treść (pusta reszta
 * prostokąta — z pochodnych ekranu), mniejsza — z pochodnych ekranu w całym prostokącie (jedna próbka, ~3 × taniej),
 * mniejsza niż `min` — bez tafli; tafla poza kadrem — bez instancji. Tryb (harness, A/B): 'auto' — jak wyżej, 'full' —
 * wszystkie pełne w każdym pikselu (obraz osobnych tafli), 'cheap' — wszystkie z pochodnych.
 */
// próg `full` z próby obrazu (2026-12-06, `.tmp/warp-kilwater-gemini/fs-lod/zblizenie.jpg`): przy kadłubie ~100 px gradient
// z pochodnych ekranu daje widoczne schodki wzdłuż ramion klina (pochodne liczone na kwadzie 2 × 2 px) — tani tylko poniżej 40 px
export const UNIT_LOD = Object.freeze({ full: 40, min: 4 });
import {
  KSZTALT, IMPLOZJA, growEndOf, growSoftOf, overFrontOf, overSoftOf, overSpreadOf, surgeNarrowOf, chargeFxWeights, kickFxWeights,
  LAGODNA, ending, settleState, gentleFade
} from './ksztalt.js';

/** Klasy jednostek: model z Blendera (partia modeli gry), paleta modelu, frakcja, klasa lotu (pęd wyjścia, ślizg). */
export const UNIT_CLASSES = Object.freeze([
  Object.freeze({ model: 'terran_frigate', paint: 'tn', pirate: false, spec: 'terran_frigate', label: 'fregata TN' }),
  Object.freeze({ model: 'terran_battleship', paint: 'tn', pirate: false, spec: 'terran_battleship', label: 'Bellator' }),
  Object.freeze({ model: 'terran_flagship', paint: 'tn', pirate: false, spec: 'terran_flagship', label: 'flagowiec TN' }),
  Object.freeze({ model: 'heavy_freighter', paint: 'tn', pirate: false, spec: 'terran_battleship', label: 'frachtowiec TN' }),
  Object.freeze({ model: 'pirate_destroyer', paint: 'reaver', pirate: true, spec: 'pirate_destroyer', label: 'Reaver' }),
  Object.freeze({ model: 'pirate_battleship', paint: 'reaver', pirate: true, spec: 'pirate_battleship', label: 'Iron Skull' })
]);

/** Strojenie sceny (pętla, rozstawienie, kilwater jednostki). */
export const SCENE2 = Object.freeze({
  maxUnits: 6,
  eventMin: 3.0, eventMax: 4.0,      // zdarzenie co 3–4 s
  waveEvery: 4,                      // co 4. zdarzenie — fala 3 okrętów naraz
  waveGap: 0.35,                     // odstęp przylotów w fali [s]
  spreadX: 0.42, spreadY: 0.36,      // pole przylotów — ułamek pół kadru (w płaszczyźnie) od środka
  playerClear: 4.0,                  // [× długość Atlasa] — nie bliżej gracza
  gap: 1.6,                          // [× większa długość] — odstęp między okrętami
  squeeze: 10,                       // ścieśnienie klina „w smugę” (jak etap 3)
  openTime: WARP_SW.kickTime,        // klin rozchyla się ze smugi kopu (0,35 s)
  overOpen: 0.4,                     // fala doganiająca rozchyla się w 0,4 s
  tail: 40,                          // ogon klina [j. wzoru jednostki] — 8 długości kadłuba (zanik w ostatnich 25%)
  front: 32,                         // czoło fali doganiającej najdalej tyle przed okrętem (zanik od 0,8 · front) — wzór leci do ~52
  fadeAfterGone: 0.6,                // klin po zniknięciu okrętu gaśnie [s]
  heraldTime: 2.2                    // zwiastun przed hamowaniem [s] (planArrival burstIn)
});

/**
 * FLOTA — test obciążenia (uwaga użytkownika 2026-12-06: „LOD i stresstest — co jak przywołamy flotę 60 statków vs 60
 * statków”): dwie floty naprzeciw siebie w kadrze sceny 2 — Terra Nova z lewej (dzioby w prawo), piraci z prawej (dzioby
 * w lewo), Atlas między nimi. Szyk: od czoła klasy małe → duże (linie w poprzek kursu, najwyżej `perLine` okrętów), flagowiec
 * z tyłu; przylot planem floty gry (rejestr ruchu warpa: planFleetArrival — zwiastuny razem, wyrzuty od najmniejszego co
 * `gap` s), każdy okręt z pędem wyjścia swojej klasy (koniec ślizgu = miejsce w szyku). Skład: indeksy UNIT_CLASSES.
 */
export const FLEET = Object.freeze({
  tn: Object.freeze([[0, 36], [1, 16], [3, 7], [2, 1]]),      // fregaty, Bellatory, frachtowce, flagowiec
  pirate: Object.freeze([[4, 44], [5, 16]]),                   // Reavery, Iron Skulle
  perLine: 12,
  across: 2.6,       // odstęp w szeregu [× szerokość klasy] …
  acrossMinL: 0.5,   // … nie mniej niż tyle długości klasy
  depth: 1.35,       // odstęp linii [× długość klasy]
  gapAtlas: 3.2,     // czoło floty od Atlasa [× długość Atlasa]
  gap: 0.18,         // odstęp wyrzutów planu floty [s] (gra: planWarpFleetArrival)
  jitter: 0.25,
  cap: 140,          // jednostek w scenie przy flocie
  trafficCap: 160,   // pula rejestru ruchu warpa dema (gra: 48)
  zoom: 0.55         // kadr przy flocie (zoom użytkownika)
});

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth01 = (x) => { const t = clamp01(x); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const GEMINI_BOW = 2.98, GEMINI_LEN = 5.035;

export class UnitTraffic {
  /**
   * o = { scene (Core3D.scene), bgCopy, arm, kPlayer (j. gry na j. wzoru Atlasa), rnd (generator 0…1), link (GameWarpLink — polityka WarpNurt) }
   */
  constructor(o) {
    this.o = o;
    this.rnd = o.rnd;
    this.kPlayer = o.kPlayer;
    this.kilwater = true;
    this.opts = o.opts || { width: 1, grow: false };   // kształt kilwatera (ksztalt.js) — wspólny z panelem sceny
    this.models = new Map();            // model → { L, W, bowX, cx }
    this.units = [];
    this.cap = SCENE2.maxUnits;          // jednostek naraz (flota: FLEET.cap)
    this.traffic = createWarpTraffic({
      cap: FLEET.trafficCap,              // pula rejestru dema — flota 60 vs 60 (gra: 48)
      // rekordy WARP_* jak dekoder rozkazów gry (warpTrafficCommands.js) — wprost do WarpNurt
      commands: {
        warpBegin: (rec) => WarpNurt.warpBegin(rec.id, rec.kind, rec.fx, rec.entity),
        warpAttach: (rec) => WarpNurt.warpAttach(rec.id, rec.entity),
        warpEnd: (rec) => WarpNurt.warpEnd(rec.id),
        warpClear: () => WarpNurt.warpClear()
      }
    });
    this.next = 1.2;                    // pierwsze zdarzenie zaraz po otwarciu
    // kolejność klas: obieg wszystkich (przemieszany z ziarna) — każda klasa pojawia się co 6 przylotów
    this.order = UNIT_CLASSES.map((_, i) => i);
    for (let i = this.order.length - 1; i > 0; i--) { const j = Math.floor(this.rnd() * (i + 1)); const t = this.order[i]; this.order[i] = this.order[j]; this.order[j] = t; }
    this.classIdx = 0;
    this.events = 0;
    this.pending = [];                  // fala: przyloty odłożone [{ at, cls }]
    this.stats = { arrive: 0, depart: 0, wave: 0, flashSkip: 0 };
    this._pose = { x: 0, y: 0 };
    this.planes = [];
    // tafle: partia (jeden rysunek, LOD) albo osobna siatka na jednostkę (A/B `?partia=0` — dawny obraz bit w bit)
    this.batchOn = o.batch !== false;
    this.lodMode = 'auto';
    this.lodStats = { full: 0, cheap: 0, skip: 0, cull: 0 };
    this._batchList = [];
    if (this.batchOn) {
      this.batch = createUnitWakeBatch(o.bgCopy, o.arm);
      o.scene.add(this.batch.mesh);
    } else {
      for (let i = 0; i < SCENE2.maxUnits; i++) {
        const m = createUnitWakePlane(o.bgCopy, o.arm);
        o.scene.add(m);
        this.planes.push(m);
      }
    }
  }

  /** Wymiary modeli z plików gry (ten sam plik co partia modeli): długość, szerokość, dziób, środek. */
  async load() {
    for (const c of UNIT_CLASSES) {
      if (this.models.has(c.model)) continue;
      const spec = SHIP_GLB_MODELS[c.model];
      const res = await fetch(shipGlbUrl(spec.file));
      if (!res.ok) throw new Error(`${c.model}: HTTP ${res.status}`);
      // dane jak w grze: model kadłuba ruchu ułożony na kadłubie (`uklad` — placeShipGlbData)
      const d = placeShipGlbData(await parseShipGlb(await res.arrayBuffer()), spec.uklad || null);
      const b = d.bounds;
      this.models.set(c.model, { L: b.max[0] - b.min[0], W: b.max[1] - b.min[1], bowX: b.max[0], cx: (b.max[0] + b.min[0]) * 0.5 });
    }
    return this;
  }

  // ── harmonogram ──
  /** Krok sceny (czas gry dt): harmonogram, rejestr gry, ruch po rampie (ślizg), stan kilwateru jednostek. */
  step(dt, view) {
    this.view = view;
    this.next -= dt;
    for (let i = this.pending.length - 1; i >= 0; i--) {
      const p = this.pending[i];
      p.at -= dt;
      if (p.at <= 0) { this.pending.splice(i, 1); this.arrive(p.cls); }
    }
    if (this.next <= 0) {
      this.next = lerp(SCENE2.eventMin, SCENE2.eventMax, this.rnd());
      this.events++;
      const standing = this.units.filter((u) => u.state === 'standing');
      const busy = this.units.length + this.pending.length;
      if (this.events % SCENE2.waveEvery === 0 && busy <= this.cap - 3) this.wave();
      else if (standing.length >= 3 || (standing.length >= 1 && busy >= this.cap - 1) || (standing.length >= 2 && this.rnd() < 0.45)) this.depart();
      else if (busy < this.cap) this.arrive();
      else if (standing.length) this.depart();
    }
    // okręt wchodzi do gry w chwili pojawienia się (rejestr prowadzi go dalej przez wlot i hamowanie)
    for (const u of this.units) {
      if (!u.attached && u.rec && u.rec.kind === 'arrival' && this.traffic.time + dt >= u.rec.fx.tSpawn) {
        this.traffic.attach(u.rec, u.entity);
        u.attached = true;
      }
    }
    this.traffic.step(dt);
    const t = this.traffic.time;
    for (let i = this.units.length - 1; i >= 0; i--) {
      const u = this.units[i];
      // ślizg po wyjściu z pędem: okręt wraca do „gry” z prędkością wyjścia — tu pilot NPC hamuje do zera (decel klasy × mnożnik ślizgu gry)
      if (u.state === 'arriving' && u.rec && t >= u.rec.fx.tStop) {
        const e = u.entity;
        const sp = Math.sqrt(e.vx * e.vx + e.vy * e.vy);
        const ns = Math.max(0, sp - u.decel * dt);
        const k = sp > 0 ? ns / sp : 0;
        e.vx *= k; e.vy *= k;
        e.x += e.vx * dt; e.y += e.vy * dt;
        if (ns <= 0 && t > u.rec.fx.tEnd - 0.01) u.state = 'standing';
        else if (ns <= 0) u.state = 'standing';
      }
      this._gemini(u, t, dt);
      if (u.state === 'gone' && u.fadeDone && !this.traffic.records.includes(u.rec)) {
        if (u.plane) { u.plane.visible = false; u.plane.userData.unit = null; }
        this.units.splice(i, 1);
      }
    }
  }

  /** Wolna tafla jednostki (pula rośnie z potrzebą — flota); w partii — brak (tafle rysuje partia). */
  _plane() {
    if (this.batchOn) return null;
    let plane = this.planes.find((p) => !p.userData.unit);
    if (!plane) {
      plane = createUnitWakePlane(this.o.bgCopy, this.o.arm);
      this.o.scene.add(plane);
      this.planes.push(plane);
    }
    return plane;
  }

  /** Przylot teraz (klasa losowa albo podana). */
  arrive(cls = null) {
    if (this.units.length >= this.cap) return null;
    const c = cls || UNIT_CLASSES[this.order[this.classIdx++ % this.order.length]];
    const m = this.models.get(c.model);
    const spot = this._spot(m.L);
    if (!spot) return null;
    const e = this._entity(c, m, spot.x, spot.y, spot.angle);
    // przylot zapowiedziany (zwiastun → wlot → hamowanie — jak wezwanie wsparcia gry: planArrival, okręt podpięty w chwili
    // pojawienia się — attach), wyjście z pędem klasy lotu
    const rec = this.traffic.planArrival({ ...this._arrivalSpec(c, m, e), burstIn: SCENE2.heraldTime });
    if (!rec) return null;
    return this._addUnit(c, m, e, rec);
  }

  /** Encja okrętu w miejscu (x, y), kurs `angle` (świat gry). */
  _entity(c, m, x, y, angle) {
    return {
      x, y, angle, vx: 0, vy: 0, dead: false, isPirate: c.pirate, faction: c.pirate ? 'pirate' : 'terran',
      w: m.L, h: m.W, visual: { engineFx: { warpPalette: c.pirate ? 'crimson' : 'magenta' } }
    };
  }

  /** Pola przylotu dla rejestru gry: miejsce, wymiary, barwa, wyjście z pędem klasy lotu (koniec ślizgu = miejsce). */
  _arrivalSpec(c, m, e) {
    const spec = SHIP_FLIGHT_SPECS[c.spec] || SHIP_FLIGHT_SPECS.terran_battleship;
    const exit = warpExitMomentum(spec, WARP_EXIT_MOMENTUM.k, {});
    return {
      x: e.x, y: e.y, angle: e.angle, hullLength: m.L, hullWidth: m.W, palette: e.visual.engineFx.warpPalette,
      pirate: c.pirate, exitSpeed: exit.vExit, slide: exit.slide
    };
  }

  _addUnit(c, m, entity, rec) {
    const spec = SHIP_FLIGHT_SPECS[c.spec] || SHIP_FLIGHT_SPECS.terran_battleship;
    const plane = this._plane();
    const gk = newUnitWakeParams();
    if (plane) plane.userData.gk = gk;
    const u = {
      cls: c, m, entity, rec, plane, gk, state: 'arriving', k: m.L / GEMINI_LEN,
      decel: spec.decel * WARP_EXIT_MOMENTUM.slideDecelMul,
      proxy: { modelId: c.model, paint: c.paint, x: 0, y: 0, angle: 0, k: 1, lod: -1, seen: 0 },
      attached: false,
      g: { overOff: -1.5, wakePhase: 0, time: 0, kickX: NaN, kickY: NaN, goneX: NaN, goneY: NaN, goneT: NaN, ancX: NaN, ancY: NaN }, fadeDone: false
    };
    if (plane) plane.userData.unit = u;
    this.units.push(u);
    this.stats.arrive++;
    return u;
  }

  /**
   * Flota na flotę (test obciążenia): nA okrętów Terra Novy z lewej, nB piratów z prawej (FLEET). Zatrzymuje harmonogram
   * sceny. Zwraca liczbę zaplanowanych przylotów.
   */
  fleet(nA = 60, nB = 60) {
    const v = this.view;
    if (!v) return 0;
    this.next = 1e9;
    this.cap = Math.max(this.cap, FLEET.cap);
    let n = 0;
    for (const [side, comp, count] of [[-1, FLEET.tn, nA], [1, FLEET.pirate, nB]]) {
      const ships = this._fleetLayout(side, comp, count, v);
      const plan = this.traffic.planFleetArrival(ships.map((s) => s.spec), { gap: FLEET.gap, jitter: FLEET.jitter, rng: this.rnd });
      plan.forEach((rec, i) => {
        if (!rec) return;
        const s = ships[i];
        this._addUnit(s.c, s.m, s.e, rec);
        n++;
      });
    }
    this.stats.fleet = (this.stats.fleet || 0) + 1;
    return n;
  }

  /** Szyk floty: linie klas od czoła (strona −1 — lewa, dzioby w prawo; +1 — prawa, dzioby w lewo). */
  _fleetLayout(side, comp, count, v) {
    const angle = side < 0 ? 0 : Math.PI;
    const dir = side < 0 ? 1 : -1;                         // kurs wzdłuż osi x świata
    const out = [];
    let x = v.px - dir * FLEET.gapAtlas * v.L;             // czoło floty
    let left = count;
    for (const [ci, want] of comp) {
      if (left <= 0) break;
      const c = UNIT_CLASSES[ci];
      const m = this.models.get(c.model);
      let k = Math.min(want, left);
      left -= k;
      const across = Math.max(FLEET.across * m.W, FLEET.acrossMinL * m.L);
      x -= dir * m.L * 0.5;
      while (k > 0) {
        const inLine = Math.min(FLEET.perLine, k);
        for (let j = 0; j < inLine; j++) {
          const y = v.py + (j - (inLine - 1) * 0.5) * across;
          const e = this._entity(c, m, x, y, angle);
          out.push({ c, m, e, spec: this._arrivalSpec(c, m, e) });
        }
        k -= inLine;
        x -= dir * m.L * FLEET.depth;
      }
    }
    return out;
  }

  /** Odlot wszystkich stojących (flota): kolejno co `gap` s. */
  departAll(gap = 0.08) {
    let n = 0;
    for (const u of this.units) {
      if (u.state !== 'standing') continue;
      const e = u.entity;
      e.vx = 0; e.vy = 0;
      const rec = this.traffic.depart(e, { drive: true, delay: n * gap, onGone: (en) => { en.dead = true; } });
      if (!rec) break;
      u.rec = rec;
      u.state = 'departing';
      u.g.overOff = -1.5;
      u.g.ancX = NaN; u.g.ancY = NaN;
      this.stats.depart++;
      n++;
    }
    return n;
  }

  /** Odlot teraz (najdawniej stojący). */
  depart() {
    const u = this.units.find((q) => q.state === 'standing');
    if (!u) return null;
    const e = u.entity;
    e.vx = 0; e.vy = 0;
    const rec = this.traffic.depart(e, { drive: true, onGone: (en) => { en.dead = true; } });
    if (!rec) return null;
    u.rec = rec;
    u.state = 'departing';
    u.g.overOff = -1.5;
    u.g.ancX = NaN; u.g.ancY = NaN;     // koniec klina odlotu — punkt kopu (ustawia _gemini)
    this.stats.depart++;
    return u;
  }

  /** Fala 3 okrętów: przyloty co waveGap. */
  wave() {
    const free = this.cap - this.units.length - this.pending.length;
    const n = Math.min(3, free);
    for (let i = 0; i < n; i++) this.pending.push({ at: i * SCENE2.waveGap, cls: null });
    if (n > 0) this.stats.wave++;
    return n;
  }

  // Miejsce przylotu w kadrze: pole wokół środka kadru (pół kadru w płaszczyźnie × spread), z dala od gracza i innych.
  _spot(L) {
    const v = this.view;
    if (!v) return null;
    for (let tries = 0; tries < 40; tries++) {
      const x = v.cx + (this.rnd() * 2 - 1) * v.hw * SCENE2.spreadX * 2;
      const y = v.cy + (this.rnd() * 2 - 1) * v.hh * SCENE2.spreadY * 2;
      const dpx = x - v.px, dpy = y - v.py;
      if (Math.sqrt(dpx * dpx + dpy * dpy) < SCENE2.playerClear * v.L) continue;
      let ok = true;
      for (const q of this.units) {
        const dx = x - q.entity.x, dy = y - q.entity.y;
        if (Math.sqrt(dx * dx + dy * dy) < SCENE2.gap * Math.max(L, q.m.L) + L) { ok = false; break; }
      }
      if (!ok) continue;
      return { x, y, angle: this.rnd() * Math.PI * 2 };
    }
    return null;
  }

  // ── kilwater jednostki: stan z osi gry (fazy Gemini), parametry tafli, prostokąt rysunku ──
  _gemini(u, t, dt) {
    const gk = u.gk;
    const g = u.g;
    const M = SCENE2.squeeze;
    const rec = u.rec;
    const fx = rec ? rec.fx : null;
    let wake = 0, squeeze = 1, over = 0, overSqueeze = 1, charge = 0, chargeP = 0, flash = 0, shockA = 0, shockR = 0, sf = 0;
    let kickT = 1e3;   // czas względem kopu odlotu [s] — w ładowaniu ujemny (refrakcja do wewnątrz); poza nim daleko
    let vortexS = 1e5; // środek wiru odlotu wzdłuż kursu [j. wzoru jednostki] — korytarz kursu kończy się w nim
    let visible = false;
    if (u.state === 'arriving' && fx) {
      const r = sampleWarpRush(fx, t, fx.rushSample || (fx.rushSample = {}));
      sf = clamp01((r.speed || 0) / Math.max(1, fx.v0));
      if (t >= fx.tAppear && t < fx.tBrake) {
        // koniec klina (narastanie): punkt, w którym okręt wyszedł z tunelu
        if (!Number.isFinite(g.ancX)) { this._originWorld(u, this._pose); g.ancX = this._pose.x; g.ancY = this._pose.y; }
        wake = smooth01((t - fx.tAppear) / 0.15);
        squeeze = 1 + (M - 1) * smooth01((t - fx.tAppear) / Math.max(0.05, fx.tBrake - fx.tAppear));
        visible = true;
      } else if (t >= fx.tBrake) {
        const tb = t - fx.tBrake;
        const p = tb / 2.75;
        const konc = ending(this.opts.konc);
        if (konc === 'osiadanie') {
          // zakończenie „Osiadanie” (ksztalt.js): klin w ośrodku, bez fali doganiającej
          visible = this._settle(u, tb, M);
          wake = u.st.strength;
          squeeze = u.st.squeeze;
        } else {
          const snap = Math.max(0.03, Math.min(WARP_SW.brakeSnapMax, fx.brake > 0 ? fx.brake : WARP_SW.brakeSnapMax));
          wake = Math.pow(Math.max(0, 1 - p * 2.8), 2) * (1 - smooth01(tb / snap));
          squeeze = M;
          if (p < 1) {
            over = this._overtake(u, p, dt, konc);
            overSqueeze = 1 + (M - 1) * (1 - smooth01(tb / SCENE2.overOpen));
          }
          visible = p < 1;
        }
      }
    } else if (u.state === 'standing' && fx && fx.tBrake !== undefined) {
      // dokończenie zakończenia po przylocie (stan „stoi” przychodzi przed końcem fali / osiadania)
      const tb = t - fx.tBrake;
      const p = tb / 2.75;
      const konc = ending(this.opts.konc);
      if (konc === 'osiadanie') {
        if (g.settle && tb < 3) {
          visible = this._settle(u, tb, M);
          wake = u.st.strength;
          squeeze = u.st.squeeze;
        }
      } else if (p < 1) {
        over = this._overtake(u, p, dt, konc);
        overSqueeze = 1 + (M - 1) * (1 - smooth01(tb / SCENE2.overOpen));
        visible = true;
      }
    } else if ((u.state === 'departing' || u.state === 'gone') && fx) {
      const e = u.entity;
      if (t >= fx.t0 && t < fx.tDive) {
        const p = (t - fx.t0) / Math.max(0.01, fx.charge);
        charge = Math.pow(Math.sin(clamp01(p) * Math.PI * 0.5), 1.25);
        chargeP = clamp01(p);
        kickT = t - fx.tDive;
        if (Number.isFinite(fx.cx)) {
          const o = this._originWorld(u, this._pose);
          vortexS = ((fx.cx - o.x) * Math.cos(e.angle) + (fx.cy - o.y) * Math.sin(e.angle)) / u.k;
        }
        visible = true;
      } else if (t >= fx.tDive) {
        const kb = t - fx.tDive;
        const pb = Math.min(1, kb / 0.85);
        charge = Math.max(0, 1 - pb * 4.5);
        chargeP = 1;
        wake = 1 - Math.pow(1 - pb, 2.4);
        squeeze = 1 + (M - 1) * (1 - smooth01(kb / SCENE2.openTime));
        flash = Math.max(0, 1 - kb * 2.8);
        shockR = 1.2 + 58 * kb;
        shockA = Math.max(0, 1 - 0.72 * kb);
        sf = clamp01(Math.sqrt(e.vx * e.vx + e.vy * e.vy) / Math.max(1, fx.vEnd));
        if (!Number.isFinite(g.kickX)) { this._originWorld(u, this._pose); g.kickX = this._pose.x; g.kickY = this._pose.y; }
        if (!Number.isFinite(g.ancX)) { g.ancX = g.kickX; g.ancY = g.kickY; }   // koniec klina odlotu: punkt kopu
        if (t >= fx.tGone) {
          if (u.state !== 'gone') { u.state = 'gone'; this._originWorld(u, this._pose); g.goneX = this._pose.x; g.goneY = this._pose.y; g.goneT = t; }
          wake *= Math.exp(-(t - g.goneT) / (SCENE2.fadeAfterGone * 0.35));
        }
        visible = wake > 0.004 || shockA > 0.004 || flash > 0.004;
        if (u.state === 'gone' && !visible) u.fadeDone = true;
      }
    }
    g.time += dt;
    g.wakePhase += (2.2 + sf * 11.5) * dt;
    gk.time = g.time;
    gk.wakePhase = g.wakePhase;
    const on = this.kilwater;
    gk.wake = on ? wake : 0;
    gk.squeeze = squeeze;
    gk.over = on ? over : 0;
    gk.overOff = g.overOff;
    gk.overSqueeze = overSqueeze;
    // kształt (ksztalt.js): szerokość; narastanie — długość klina = droga okrętu od końca w świecie (wzdłuż kursu),
    // fala doganiająca rośnie od wierzchołka (zamiast rozchylenia całej naraz: ścieśnienie wtedy 1)
    const kw = this.opts;
    gk.wideK = 1 / kw.width;
    gk.overSpread = overSpreadOf(kw.width);        // fala przylotu nie poszerza się przy węższych ustawieniach
    gk.surgeK = surgeNarrowOf(kw.width);           // … a jej czoło idzie przy ramionach klina
    gk.chargeSize = kw.chargeSize || KSZTALT.chargeSize;   // pierścienie ładowania Gemini mniejsze (uwaga użytkownika)
    gk.chargeWave = Math.sqrt(gk.chargeSize);
    // efekty ładowania do łączenia (panel „Ładowanie”; 7. — wir iskier — jednostki mają z gry zawsze)
    if (kw.charge) { chargeFxWeights(kw.charge, gk.fxA, gk.fxB); kickFxWeights(kw.charge, gk.kickFx); }
    gk.chargeP = chargeP;
    gk.kickT = on ? kickT : 1e3;
    gk.vortexS = vortexS;
    const settling = ending(kw.konc) === 'osiadanie' && !!g.settle && !!u.st && (u.state === 'arriving' || u.state === 'standing')
      && fx && t >= fx.tBrake && u.st.active;
    if (kw.grow) {
      let D = KSZTALT.far;
      if (Number.isFinite(g.ancX)) {
        const o = this._originWorld(u, this._pose);
        const a = u.entity.angle;
        D = Math.max(0, ((o.x - g.ancX) * Math.cos(a) + (o.y - g.ancY) * Math.sin(a)) / u.k);
      }
      g.D = D;
      gk.growEnd = growEndOf(D);
      gk.growSoft = growSoftOf(D);
      gk.overFront = fx && Number.isFinite(fx.tBrake) && t >= fx.tBrake ? overFrontOf(t - fx.tBrake) : KSZTALT.far;
      gk.overSoft = overSoftOf(gk.overFront);
      gk.overSqueeze = 1;
    } else {
      g.D = KSZTALT.far;
      gk.growEnd = -KSZTALT.far;
      gk.growSoft = 1;
      gk.overFront = KSZTALT.far;
      gk.overSoft = 1;
    }
    // osiadanie: koniec śladu wraca do rufy (zamiast narastania), klin zakotwiczony w ośrodku, żyłki, podniesienie refrakcji
    if (settling) {
      gk.growEnd = u.st.growEnd;
      gk.growSoft = u.st.growSoft;
      gk.wakeShift = g.settleShift;
      gk.wakeDetail = u.st.detail;
      gk.settle.set(u.st.bumpS, on ? u.st.bumpA : 0);
    } else {
      gk.wakeShift = 0;
      gk.wakeDetail = 1;
      gk.settle.set(0, 0);
    }
    gk.charge = on ? charge : 0;
    gk.flash = on ? flash : 0;
    gk.shockA = on ? shockA : 0;
    gk.shockR = shockR;
    gk.pirate = u.cls.pirate ? 1 : 0;
    gk.refrK = u.k / this.kPlayer;
    gk.tail = SCENE2.tail;
    gk.front = SCENE2.front;
    u.wakeOn = on && visible;
    if (u.state === 'gone' && !on) u.fadeDone = t >= fx.tGone + 0.2;
  }

  /**
   * Osiadanie jednostki τ s po hamowaniu (ksztalt.js: settleState): w pierwszej klatce kotwica klina w ośrodku (środek okrętu
   * wzoru w świecie) i widoczna długość śladu (narastanie — droga od wyjścia z tunelu, najwyżej ogon); co klatkę przesunięcie
   * klina = droga okrętu od kotwicy wzdłuż kursu [j. wzoru]. Zwraca, czy zakończenie jeszcze trwa (u.st — stan).
   */
  _settle(u, tb, M) {
    const g = u.g;
    const o = this._originWorld(u, this._pose);
    if (!g.settle) g.settle = { ox: o.x, oy: o.y, L0: Math.min(Number.isFinite(g.D) ? g.D : SCENE2.tail, SCENE2.tail) };
    const a = u.entity.angle;
    g.settleShift = Math.max(0, ((o.x - g.settle.ox) * Math.cos(a) + (o.y - g.settle.oy) * Math.sin(a)) / u.k);
    settleState(tb, M, g.settle.L0, u.st || (u.st = {}));
    return u.st.active;
  }

  /** Fala doganiająca (fala Gemini — wzór; łagodna fala — wolniej, najdalej LAGODNA.cap, amplituda maleje z drogą). */
  _overtake(u, p, dt, konc) {
    const g = u.g;
    const soft = konc === 'lagodna';
    g.overOff = Math.min(soft ? LAGODNA.cap : Infinity, g.overOff + lerp(34, 11, p) * dt * (soft ? LAGODNA.speedK : 1));
    const over = Math.sin(Math.min(1, p * 4.5) * Math.PI * 0.5) * Math.pow(1 - p, 1.35) * 1.28;
    return soft ? over * gentleFade(g.overOff) : over;
  }

  // Środek okrętu wzoru w świecie gry (punkt odniesienia klina: od dziobu wstecz o 2,98 k jednostki).
  _originWorld(u, out) {
    const e = Number.isFinite(u.g.goneX) ? null : u.entity;
    if (!e) { out.x = u.g.goneX; out.y = u.g.goneY; return out; }
    const c = Math.cos(e.angle), s = Math.sin(e.angle);
    const off = (u.m.bowX - GEMINI_BOW * u.k) - u.m.cx;   // od środka kadłuba (encja) do środka okrętu wzoru
    out.x = e.x + c * off;
    out.y = e.y + s * off;
    return out;
  }

  /**
   * Przed rysunkiem: modele jednostek do partii modeli gry (rekordy od `start`), tafle kilwateru (poza, prostokąt).
   * Zwraca liczbę rekordów listy.
   */
  draw(list, start, view = null) {
    let n = start;
    const t = this.traffic.time;
    this._batchList.length = 0;
    for (const u of this.units) {
      const e = u.entity;
      const fx = u.rec ? u.rec.fx : null;
      let show = !e.dead && u.state !== 'gone';
      if (u.state === 'arriving' && fx && t < fx.tAppear) show = false;
      if (show) {
        const c = Math.cos(e.angle), s = Math.sin(e.angle);
        const r = u.proxy;
        r.x = e.x - c * u.m.cx;
        r.y = e.y - s * u.m.cx;
        r.angle = e.angle;
        list[n++] = r;
      }
      this._placePlane(u);
    }
    if (this.batchOn) this._commitBatch(view);
    return n;
  }

  /**
   * Partia tafli (LOD): jednostki z tego kroku rysunku → sloty bloku (poza kadrem i mniejsze niż UNIT_LOD.min — bez slotu),
   * view = { camX, camY, zoomPx (px bufora na j.), hw, hh (pół kadru w płaszczyźnie [j.]) } z kamery sceny.
   */
  _commitBatch(view) {
    const B = this.batch;
    const A = B.slots.array;
    const L = this.lodStats;
    L.full = 0; L.cheap = 0; L.skip = 0; L.cull = 0;
    const camX = view ? view.camX : 0, camY = view ? view.camY : 0;
    const zp = view ? view.zoomPx : 0;
    let n = 0;
    for (const it of this._batchList) {
      if (n >= B.cap - 1) break;
      const u = it.u;
      const gk = u.gk;
      const Lpx = u.m.L * zp;
      if (view && this.lodMode === 'auto' && Lpx < UNIT_LOD.min) { L.skip++; continue; }
      if (view) {
        // prostokąt tafli w świecie (środek, promień) — poza kadrem: bez instancji
        const r = gk.rect;
        const sc = (r.x + r.y) * 0.5 * u.k, uc = (r.z + r.w) * 0.5 * u.k;
        const ca = gk.rot.x, sa = gk.rot.y;
        const cx = it.ox + sc * ca - uc * sa, cy = it.oy + sc * sa + uc * ca;
        const rad = 0.5 * u.k * Math.sqrt((r.y - r.x) * (r.y - r.x) + (r.w - r.z) * (r.w - r.z));
        if (Math.abs(cx - camX) > view.hw + rad || Math.abs(cy - camY) > view.hh + rad) { L.cull++; continue; }
      }
      const lod = this.lodMode === 'full' ? 0 : this.lodMode === 'cheap' ? 1 : (Lpx >= UNIT_LOD.full ? 0.5 : 1);
      if (lod < 0.75) L.full++; else L.cheap++;
      packUnitSlot(A, n, gk, it.ox - camX, -(it.oy - camY), u.k, lod);
      n++;
    }
    // liczba instancji ≥ 2 (przejście 1 ↔ > 1 przebudowuje potok) — przy jednej jednostce drugi slot pusty (prostokąt 0)
    if (n === 1) { const o = UNIT_STRIDE; for (let k = 0; k < UNIT_STRIDE; k++) A[o + k].set(0, 0, 0, 0); }
    B.geo.instanceCount = Math.max(2, n);
    B.mesh.visible = n > 0;
    B.mesh.position.set(camX, -camY, 0);
    B.mesh.updateMatrixWorld(true);
  }

  /** Siatki do rozgrzewki (partia albo tafle). */
  warmupMeshes() {
    if (!this.batchOn) return this.planes;
    this.batch.geo.instanceCount = 2;
    return [this.batch.mesh];
  }

  _placePlane(u) {
    const m = u.plane;
    if (!u.wakeOn || this.planesOff) { if (m) m.visible = false; return; }   // planesOff — pomiar (harness): bez tafli jednostek
    const o = this._originWorld(u, this._pose);
    const e = u.entity;
    const a = e.angle;
    const gk = u.gk;
    gk.rot.set(Math.cos(a), Math.sin(a));
    // prostokąt rysunku [j. wzoru jednostki]: klin (ogon), fala doganiająca, ładowanie, błysk, pierścień
    let s0 = 1e9, s1 = -1e9, u0 = 1e9, u1 = -1e9;
    const add = (a0, a1, b0, b1) => { if (a0 < s0) s0 = a0; if (a1 > s1) s1 = a1; if (b0 < u0) u0 = b0; if (b1 > u1) u1 = b1; };
    // ogon klina: do zaniku (tail) albo do miękkiego końca klina (narastanie); szerokość × szerokość fali (1 / wideK)
    const T = Math.min(SCENE2.tail, -gk.growEnd + gk.growSoft);
    const Wd = 1 / gk.wideK;
    if (gk.wake > 0.001) { const hw = (1.6 + 0.268 * T) * Wd / gk.squeeze + 3; add(-T - 2 - gk.wakeShift, 8, -hw, hw); }
    // osiadanie: podniesienie z samej refrakcji przez kadłub (od rufy do 0,6 długości przed dziobem)
    // (grzbiet: e^−(ds / 0,85)² · e^−(u · wideK / 2,6)² — w poprzek ±7 / wideK, przy szerokości „wzór” ±4 ciąłby go na ~9%)
    if (gk.settle.y > 0.001) { const hu = Math.max(4, 7 * Wd); add(-5.5, 9, -hu, hu); }
    if (gk.over > 0.001) {
      // fala doganiająca: od zaniku ogona (−T względem okrętu) do czoła przed dziobem; wzór rozszerza ją z odległością
      // (spreadScale = 1 / (1 + 0,014 · przesunięcie)) — szerokość z ramion na końcu ogona
      const off = Math.min(SCENE2.front, Math.max(0, gk.overOff));
      const hw = (1.6 + 0.268 * (T + off)) * (1 + 0.014 * gk.overSpread * off) * Wd / gk.overSqueeze + 4;
      // narastanie: ramiona tylko do długości fali za wierzchołkiem (wierzchołek ~2,4 przed przesunięciem)
      const back = Math.max(-T - 2, 2.4 + gk.overOff - (gk.overFront + gk.overSoft) - 2);
      add(back, Math.min(SCENE2.front, gk.overOff + 10), -hw, hw);
    }
    if (gk.charge > 0.001) {
      // ładowanie: prostokąt KAŻDEGO efektu obejmuje cały jego zasięg (tafla gaśnie przed brzegiem — bez ściętego kwadratu,
      // uwaga użytkownika 2026-12-06); s — wzdłuż kursu, u — w poprzek [j. wzoru]
      const cs = gk.chargeSize;
      if (gk.fxB.z > 0.5) add(-46 * cs - 2, 46 * cs + 2, -24 * cs - 2, 24 * cs + 2);   // pierścienie Gemini (× rozmiar)
      if (gk.fxA.x > 0.5) add(-13, 13, -7, 7);      // 1. wgniecenie: ugięcie studni widać do rd ≈ 7 (rd = |(1,25 u, 0,62 s)|)
      if (gk.fxA.y > 0.5) add(-8, 8, -6, 6);        // 2. zasysanie: zero od pr = 5 (pr = |(u, 0,75 s)|)
      if (gk.fxA.z > 0.5) add(-10, 6, -8, 8);       // 3. fala dziobowa w miejscu (od s = −7,5)
      if (gk.fxA.w > 0.5) add(-2, gk.vortexS < 1e4 ? Math.min(44, gk.vortexS + 2) : 44, -3, 3);   // 4. korytarz (do wiru)
      if (gk.fxB.x > 0.5) add(-19, 19, -12, 12);    // 5. pierścienie zbiegające się: R ≤ 10 (+ 3 szer.), s × 1 / 0,62
      if (gk.fxB.y > 0.5) add(-15, 15, -9, 9);      // 6. pęknięcia: rc ≤ 8,5 (rc = |(1,1 u, 0,6 s)|)
    }
    if (gk.flash > 0.001) { const r = Math.min(150, Math.log(Math.max(1.0001, 168 * gk.flash)) / 0.045); add(-r, r, -r, r); }
    // kop: refrakcja do wewnątrz (ostatnie IMPLOZJA.time s ładowania — wokół środka statku) i pierścień Gemini na zewnątrz
    // (przełącznik; wokół punktu kopu)
    if (gk.kickFx.y > 0.5 && gk.kickT > -IMPLOZJA.time && gk.kickT < 0) { const R = IMPLOZJA.reach; add(-R, R, -R, R); }
    if (gk.shockA > 0.001 && gk.kickFx.x > 0.5) {
      // pierścień w świecie (punkt kopu) → układ okrętu
      const dx = (u.g.kickX - o.x) / u.k, dy = (u.g.kickY - o.y) / u.k;
      const ca = Math.cos(a), sa = Math.sin(a);
      const ls = dx * ca + dy * sa, lu = -dx * sa + dy * ca;
      gk.shockOrigin.set(ls, lu);
      const R = gk.shockR + 3 * (1.35 + gk.shockR * 0.035) + 3;
      add(ls - R, ls + R, lu - R, lu + R);
    }
    if (!(s1 > s0)) { if (m) m.visible = false; return; }
    const LIM = 160;
    gk.rect.set(Math.max(-LIM, s0), Math.min(LIM, s1), Math.max(-LIM, u0), Math.min(LIM, u1));
    if (!m) {
      // partia: środek okrętu wzoru w świecie — slot pisze _commitBatch (LOD, kadr)
      const it = this._batchItem(this._batchList.length);
      it.u = u; it.ox = o.x; it.oy = o.y;
      this._batchList.push(it);
      return;
    }
    m.visible = true;
    m.position.set(o.x, -o.y, 0);
    m.rotation.set(0, 0, -a);
    m.scale.setScalar(u.k);
    m.updateMatrixWorld(true);
  }

  _batchItem(i) {
    const P = this._batchPool || (this._batchPool = []);
    return P[i] || (P[i] = { u: null, ox: 0, oy: 0 });
  }

  /**
   * Filtr błysków WarpNurt (jeden obraz na zdarzenie): przy włączonym kilwaterze błysk kopu odlotu gry (L · 0,55 przy rufie,
   * 0,3 s) zastępuje błysk Gemini. frame — klatka efektu WarpNurt (pozycje względem kamery).
   */
  filterFlashes(frame, camX, camY) {
    if (!this.kilwater) return;
    const t = this.traffic.time;
    const F = frame.flashes;
    // jednostki w chwili kopu odlotu (flota: setki błysków × 120 jednostek — najpierw krótka lista)
    const kick = this._kick || (this._kick = []);
    kick.length = 0;
    for (const u of this.units) {
      const fx = u.rec && u.rec.fx;
      if (fx && u.rec.kind === 'departure' && t >= fx.tDive && t < fx.tDive + 0.35) kick.push(fx.hullLength * 0.55);
    }
    if (!kick.length) return;
    let w = 0;
    for (let i = 0; i < F.count; i++) {
      const f = F.items[i];
      let drop = false;
      if (!f.raw) {
        for (let j = 0; j < kick.length; j++) {
          if (Math.abs(f.size - kick[j]) > 1) continue;
          drop = true;
          break;
        }
      }
      if (drop) { this.stats.flashSkip++; continue; }
      if (w !== i) {
        const d = F.items[w];
        d.x = f.x; d.y = f.y; d.size = f.size; d.k = f.k; d.pal = f.pal; d.raw = f.raw;
      }
      w++;
    }
    F.count = w;
  }

  /** Stan do raportu i harnessu. */
  info() {
    const t = this.traffic.time;
    return {
      t: +t.toFixed(3), units: this.units.map((u) => ({ cls: u.cls.label, state: u.state, wake: u.wakeOn, kind: u.rec ? u.rec.kind : null,
        D: Number.isFinite(u.g.D) ? +Math.min(u.g.D, 9999).toFixed(2) : null,
        L: Math.round(u.m.L), x: Math.round(u.entity.x), y: Math.round(u.entity.y),
        ax: u.rec ? (u.rec.kind === 'arrival'
          ? { tAppear: u.rec.fx.tAppear, tBrake: u.rec.fx.tBrake, tStop: u.rec.fx.tStop,
            sx: Math.round(u.rec.fx.x), sy: Math.round(u.rec.fx.y), ex: Math.round(u.rec.fx.ex), ey: Math.round(u.rec.fx.ey) }
          : { t0: u.rec.fx.t0, tDive: u.rec.fx.tDive, tIn: u.rec.fx.tIn, tGone: u.rec.fx.tGone }) : null })),
      pending: this.pending.length, stats: { ...this.stats }, kilwater: this.kilwater
    };
  }
}
