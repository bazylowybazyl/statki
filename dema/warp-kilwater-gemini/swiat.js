// dema/warp-kilwater-gemini/swiat.js
//
// LOT PRZEZ PRAWDZIWY ŚWIAT GRY (uwaga użytkownika 2026-12-05: „powiększanie / pomniejszanie planet wygląda sztucznie;
// nie manipulujmy światem gry — niech będą tak, jak są w grze, bez zmian; naturalnie będziemy nad nimi przelatywać, jeśli
// są po drodze”). Planety stoją w swoich miejscach z ziarna świata, w swojej wielkości (moduł planet gry rysuje je jak
// w grze, z księżycami; ringi „Halo” na swoich planetach); statek naprawdę leci przez układ.
//
// CO Z GRY (funkcje gry, nie odwzorowania — src/game/warpDrive.js):
//   • prędkość przelotowa skoku z celem — planWarpCruise z czasem podróży warpTripTime napędu Atlasa (warpTripTuneFor:
//     Mk II, driveModes.js — PLAYER_HULL_DRIVE.atlas), z tym samym przebiegiem co fizyka skoku gracza (index.html):
//     wejście smoothstep 0,9 s, pogoń prędkości 6 / s, strefy × zwolnienie przy mijanych ciałach z podłogą
//     (warpSpeedFactor, warpFlybyFactor, warpMoonReach — pas zwolnienia nie węższy niż układ księżyców);
//   • wyjście — rampa gry (wejscieGry.js: createWarpExitRamp od prędkości tej chwili), początek wyjścia jak w planie gry:
//     do końca odcinka zostaje droga rampy (warpExitRampDistance) i ślizgu;
//   • skok bez celu (ręczny kurs) — planWarpEmergency (400 tys. j., skrócony przed studnią Słońca i brzegiem świata).
// ODWZOROWANE Z index.html (funkcje nie są modułami): strefy detectZones (studnie planet i Słońca × 0,3, pas główny i pas
// Kuipera × 0,8), promienie studni planetOrbitRadii (ring: zewnętrzna krawędź + 12 tys.; reszta: wzór zapasowy), promień
// mijanego ciała warpBodyRadius (ring — promień świata planety, reszta r × 4,5), ciało startu (studnia w zasięgu 100 tys.).
// DEMO (nie z gry): postój przy planecie — jak w etapie 3 (planeta z ringiem: nad środkiem płyty ringu; bez ringu: 8 j. wzoru
// za brzegiem tarczy; scena 2: za zewnętrzną krawędzią ringu + 10 j. wzoru), planeta z boku kadru; po ślizgu statek staje.

import {
  planWarpCruise, warpTripTuneFor, warpFlybyFactor, warpSpeedFactor, warpMoonReach, warpExitRampDistance,
  planWarpEmergency, WARP_EMERGENCY
} from '../../src/game/warpDrive.js';
import { moonsOf, sunWellRadius } from '../../src/data/systemMap.js';
import { BELT_DEFINITIONS } from '../../src/data/asteroidTypes.js';
import { RING_PLANET_WORLD_RADII } from '../../src/3d/ringScale.js';

export const REAL = Object.freeze({
  entry: 0.9,            // index.html: warp.entryDuration
  lag: 6,                // index.html: pogoń prędkości skoku 6 / s
  originReach: 100000,   // index.html: WARP_ORIGIN_REACH — ciało startu (studnia w tym zasięgu)
  bodyMul: 4.5,          // index.html: WARP_BODY_RADIUS_MUL (planet3d.assets.js: PLANET_SIZE_MULTIPLIER)
  parkGapK: 8,           // postój bez ringu: 8 j. wzoru za brzegiem tarczy (etap 3)
  outsideK: 10,          // scena 2: 10 j. wzoru za zewnętrzną krawędzią ringu (etap 4)
  // droga hamowania wzoru (przycisk „Wejście i wyjście z gry” wył.): ∫ (0,02 + 0,98 · (1 − 2,4 p)^2,2) dt przez 2,75 s
  // = 0,055 + 0,98 · 2,75 / (2,4 · 3,2) [× prędkość przelotowa]
  patternBrake: 0.055 + 0.98 * 2.75 / (2.4 * 3.2),
  world: 12_000_000      // świat gry (0…12 mln j.) — brzeg dla skoku bez celu
});

const smooth01 = (x) => { const t = x < 0 ? 0 : x > 1 ? 1 : x; return t * t * (3 - 2 * t); };

export class RealTravel {
  /**
   * o = { planets (prawdziwe planety gry: id, x, y, r, ringWorldRadius), sun ({ x, y, r }), au (j. na AU mapy),
   *   ringMid / ringOuter (mapy id → promień środka płyty i zewnętrznej krawędzi ringu „Halo”, z koliderów świata ringów),
   *   k (j. gry na j. wzoru), hullLength (Atlas), driveSpeed (napęd warp Atlasa), vMax / decel / vEnd (lot bojowy: ślizg) }
   */
  constructor(o) {
    this.planets = o.planets;
    this.sun = o.sun;
    this.au = o.au;
    this.ringMid = o.ringMid;
    this.ringOuter = o.ringOuter;
    this.k = o.k;
    this.L = o.hullLength;
    this.tune = warpTripTuneFor(o.driveSpeed);
    this.driveSpeed = o.driveSpeed;
    this.vMax = o.vMax;
    this.decel = o.decel;
    this.vEnd = o.vEnd;
    this.byId = new Map(this.planets.map((p) => [p.id, p]));
    this.reach = new Map(this.planets.map((p) => [p.id, warpMoonReach(moonsOf(p.id))]));
    this.sunWell = sunWellRadius(this.sun);
    this.belts = [];
    for (const b of BELT_DEFINITIONS) {
      if ((b.id === 'main' || b.id === 'kuiper') && b.innerAU > 0 && b.outerAU > 0) this.belts.push({ r0: b.innerAU * this.au, r1: b.outerAU * this.au });
    }
    // stan lotu: pozycja (środek kadru — punkt odniesienia wzoru), prędkość, skok
    this.x = 0; this.y = 0; this.v = 0;
    this.entryP = 0;
    this.jump = {
      on: false, n: 0, kind: 'none', targetId: null, originId: null, dirX: 0, dirY: -1, x0: 0, y0: 0, x1: 0, y1: 0, dist: 0,
      cruise: 0, planT: 0, side: 1, s: 0
    };
    this.flyBodies = [];
    this.flyCount = 0;
    this.frame = { zone: 1, flyby: 1, factor: 1 };
  }

  /** Promień tarczy ciała w płaszczyźnie gry [j.] (index.html: warpBodyRadius). */
  bodyRadius(p) {
    return RING_PLANET_WORLD_RADII[p.id] || p.ringWorldRadius || (Number(p.r) || 100) * REAL.bodyMul;
  }

  /** Promień studni ciała [j.] (index.html: planetOrbitRadii — ring: krawędź + 3 tys. + 9 tys.; reszta: wzór zapasowy). */
  wellRadius(p) {
    const ro = this.ringOuter[p.id];
    if (ro > 0) return ro + 12000;
    if (p.orbitZone && p.orbitZone.gravity) return p.orbitZone.gravity;
    const r = Number(p.r) || 100;
    const inner = Math.max(r * 2.2, r + 1500);
    return inner + 4000 + 6000;
  }

  /** Mnożnik strefy skoku w punkcie (index.html: detectZones → zonePropsForId): studnie × 0,3, pasy × 0,8. */
  zoneMul(x, y) {
    const sx = x - this.sun.x, sy = y - this.sun.y;
    const sd = Math.sqrt(sx * sx + sy * sy);
    if (sd <= this.sunWell) return 0.3;
    for (const p of this.planets) {
      const dx = x - p.x, dy = y - p.y;
      const w = this.wellRadius(p);
      if (dx * dx + dy * dy <= w * w) return 0.3;
    }
    for (const b of this.belts) if (sd >= b.r0 && sd <= b.r1) return 0.8;
    return 1;
  }

  /** Odległość postoju od środka planety [j.]: ring — nad środkiem płyty (scena 2: za krawędzią), reszta — za tarczą. */
  parkDistance(id, outside = false) {
    const p = this.byId.get(id);
    if (!p) return 0;
    if (outside && this.ringOuter[id] > 0) return this.ringOuter[id] + REAL.outsideK * this.k;
    if (this.ringMid[id] > 0) return this.ringMid[id];
    return this.bodyRadius(p) + REAL.parkGapK * this.k;
  }

  /**
   * Punkt postoju przy planecie `id` dla kursu (dirX, dirY): planeta z boku statku — po stronie `side` (+1 prawa burta
   * kursu, −1 lewa). Prawa burta w osiach gry (y w dół): (−dirY, dirX).
   */
  parkPoint(id, dirX, dirY, side, outside = false, out = {}) {
    const p = this.byId.get(id);
    const d = this.parkDistance(id, outside);
    out.x = p.x - (-dirY) * side * d;
    out.y = p.y - dirX * side * d;
    return out;
  }

  /** Strona postoju przy `id` tak, żeby planeta nie leżała na drodze do następnego celu `nextId`. */
  parkSide(id, dirX, dirY, nextId) {
    const p = this.byId.get(id), q = nextId ? this.byId.get(nextId) : null;
    if (!p || !q) return 1;
    const rx = -dirY, ry = dirX;
    const s = (q.x - p.x) * rx + (q.y - p.y) * ry;
    return s >= 0 ? -1 : 1;
  }

  /** Statek stoi przy planecie `id` (start dema): kurs na cel `toId` (dalej `nextId`). Zwraca kurs [rad, kurs wzoru]. */
  placeAt(id, toId, outside = false) {
    const A = this.byId.get(id);
    const B = toId ? this.byId.get(toId) : null;
    let dx = B ? B.x - A.x : 0, dy = B ? B.y - A.y : -1;
    let dl = Math.sqrt(dx * dx + dy * dy) || 1;
    dx /= dl; dy /= dl;
    const side = B ? this.parkSide(id, dx, dy, toId) : 1;
    const P = this.parkPoint(id, dx, dy, side, outside, {});
    this.x = P.x; this.y = P.y; this.v = 0;
    this.jump.on = false;
    this.jump.targetId = id;
    if (B) { dx = B.x - this.x; dy = B.y - this.y; dl = Math.sqrt(dx * dx + dy * dy) || 1; dx /= dl; dy /= dl; }
    return Math.atan2(dx, -dy);
  }

  /** Ciało startu: planeta, przy której studni stoi statek (index.html: warpPlanetNear, zasięg 100 tys. od brzegu studni). */
  originBody(x, y) {
    let best = null, bestD = REAL.originReach;
    for (const p of this.planets) {
      const dx = x - p.x, dy = y - p.y;
      const d = Math.sqrt(dx * dx + dy * dy) - this.wellRadius(p);
      if (d < bestD) { bestD = d; best = p; }
    }
    return best;
  }

  /** Kurs [rad, kurs wzoru: 0 = północ ekranu] z bieżącego miejsca do postoju przy `toId` (po `nextId`). */
  headingTo(toId, nextId) {
    const B = this.byId.get(toId);
    if (!B) return NaN;
    const P = this._arrivePoint(toId, nextId, {});
    return Math.atan2(P.x - this.x, -(P.y - this.y));
  }

  _arrivePoint(toId, nextId, out) {
    const B = this.byId.get(toId);
    let dx = B.x - this.x, dy = B.y - this.y;
    let dl = Math.sqrt(dx * dx + dy * dy) || 1;
    dx /= dl; dy /= dl;
    // dwa przybliżenia: kurs na postój (punkt postoju zależy od kursu — planeta z boku)
    for (let i = 0; i < 2; i++) {
      const side = this.parkSide(toId, dx, dy, nextId);
      this.parkPoint(toId, dx, dy, side, false, out);
      out.side = side;
      dx = out.x - this.x; dy = out.y - this.y;
      dl = Math.sqrt(dx * dx + dy * dy) || 1;
      dx /= dl; dy /= dl;
    }
    return out;
  }

  /**
   * Plan skoku z bieżącego miejsca (kop): do postoju przy `toId` (dalej `nextId`) albo — bez celu (toId null) — skok
   * awaryjny gry wzdłuż (dirX, dirY). Prędkość przelotowa z planWarpCruise gry (czas podróży napędu Atlasa).
   */
  planJump(n, toId, nextId, dirX, dirY) {
    const J = this.jump;
    J.n = n;
    J.x0 = this.x; J.y0 = this.y;
    if (toId) {
      const P = this._arrivePoint(toId, nextId, {});
      J.kind = 'trip';
      J.targetId = toId;
      J.side = P.side;
      J.x1 = P.x; J.y1 = P.y;
    } else {
      const em = planWarpEmergency({ x: this.x, y: this.y }, dirX, dirY, [{ x: this.sun.x, y: this.sun.y, r: this.sunWell }],
        { w: REAL.world, h: REAL.world }, WARP_EMERGENCY, {});
      J.kind = 'free';
      J.targetId = null;
      J.x1 = em.x; J.y1 = em.y;
    }
    let dx = J.x1 - J.x0, dy = J.y1 - J.y0;
    J.dist = Math.sqrt(dx * dx + dy * dy);
    const dl = J.dist || 1;
    J.dirX = J.dist > 1 ? dx / dl : dirX;
    J.dirY = J.dist > 1 ? dy / dl : dirY;
    const origin = this.originBody(J.x0, J.y0);
    J.originId = origin ? origin.id : null;
    // ciała zwolnienia (bez startu i celu — index.html: planPlayerWarp)
    this.flyCount = 0;
    const plan = [];
    for (const p of this.planets) {
      if (p.id === J.originId || p.id === J.targetId) continue;
      const b = this.flyBodies[this.flyCount] || (this.flyBodies[this.flyCount] = { x: 0, y: 0, r: 1, reach: 0 });
      b.x = p.x; b.y = p.y; b.r = this.bodyRadius(p); b.reach = this.reach.get(p.id) || 0;
      this.flyCount++;
      const ox = p.x - J.x0, oy = p.y - J.y0;
      plan.push({ along: ox * J.dirX + oy * J.dirY, lateral: oy * J.dirX - ox * J.dirY, r: b.r, reach: b.reach });
    }
    const zone = (s) => this.zoneMul(J.x0 + J.dirX * s, J.y0 + J.dirY * s);
    const res = planWarpCruise({ dist: J.dist, v0: this.v, hullLength: this.L, bodies: plan, zone, entry: REAL.entry, lag: REAL.lag, dt: 1 / 30 }, this.tune);
    J.cruise = res.speed;
    J.planT = res.time;
    J.s = 0;
    J.on = true;
    this.entryP = 0;
    this.entryBase = this.v;
    return J;
  }

  /** Droga do końca odcinka wzdłuż kursu [j.]. */
  remaining() {
    const J = this.jump;
    return (J.x1 - this.x) * J.dirX + (J.y1 - this.y) * J.dirY;
  }

  /** Droga zatrzymania od prędkości `v`: rampa gry i ślizg (gra wł.) albo hamowanie wzoru (gra wył.). */
  stopDistance(v, game) {
    if (!game) return REAL.patternBrake * v;
    const vE = Math.min(v, this.vEnd);
    const slide = vE > this.vMax ? (vE * vE - this.vMax * this.vMax) / (2 * Math.max(1, this.decel)) : 0;
    return warpExitRampDistance(v, this.L, vE) + slide;
  }

  /**
   * Krok lotu [s]: phase — faza automatu wzoru (gemini.js PHASE), game — sprzęg gry (wejscieGry.js) albo null,
   * warpSpeed — prędkość wzoru 0…1 (hamowanie bez gry). Zwraca przesunięcie (dx, dy) w `out`.
   */
  step(dt, phase, game, warpSpeed, out) {
    const J = this.jump;
    let v = this.v;
    if (!J.on || phase === 0 || phase === 1) {
      v = 0;                                                     // postój i ładowanie: statek stoi
    } else if (phase === 2 || phase === 3) {
      // skok: jak fizyka gry (index.html) — wejście smoothstep od prędkości przy kopie, pogoń 6 / s, strefa × przelot
      this.entryP = Math.min(1, this.entryP + dt / REAL.entry);
      const ease = smooth01(this.entryP);
      const zone = this.zoneMul(this.x, this.y);
      const fb = warpFlybyFactor(this.x, this.y, J.dirX, J.dirY, this.flyBodies, this.flyCount);
      const f = warpSpeedFactor(zone, fb);
      const vmax = J.cruise * f;
      const vs = Math.min(this.entryBase || 0, vmax);
      const target = vs + (vmax - vs) * ease;
      v += (target - v) * Math.min(1, REAL.lag * dt);
      this.frame.zone = zone; this.frame.flyby = fb; this.frame.factor = f;
    } else if (game) {
      v = game.speed();                                          // wyjście i hamowanie: rampa gry, ślizg
    } else {
      v = phase === 4 ? J.cruise * warpSpeed : 0;                // hamowanie wzoru (bez gry)
    }
    this.v = v;
    out.x = J.dirX * v * dt;
    out.y = J.dirY * v * dt;
    this.x += out.x;
    this.y += out.y;
    J.s += v * dt;
    return out;
  }

  /** Koniec lotu (faza CRUISE): do końca odcinka zostaje droga zatrzymania. */
  cruiseDone(game) {
    const J = this.jump;
    if (!J.on) return false;
    return this.remaining() <= this.stopDistance(this.v, game);
  }

  info() {
    const J = this.jump;
    return {
      x: Math.round(this.x), y: Math.round(this.y), v: Math.round(this.v), jump: J.n, kind: J.kind, to: J.targetId, from: J.originId,
      dist: Math.round(J.dist), rem: Math.round(this.remaining()), cruise: Math.round(J.cruise), planT: +J.planT.toFixed(2),
      zone: this.frame.zone, flyby: +this.frame.flyby.toFixed(3), factor: +this.frame.factor.toFixed(3)
    };
  }
}
