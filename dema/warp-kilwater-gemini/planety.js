// dema/warp-kilwater-gemini/planety.js
//
// AGENT: od 2026-12-05 scena domyślnie leci przez PRAWDZIWY świat (swiat.js — uwaga użytkownika: powiększanie i pomniejszanie
// planet wyglądało sztucznie, „nie manipulujmy światem gry”). Z tego pliku scena bierze wtedy tylko układ z ziarna
// (buildRealSystem, resolveDemoWorldSeed), postoje łańcucha (SHOW_TARGETS) i promienie ringów; krzywa Gemini niżej
// (WarpedBodies) działa tylko pod `?planety=gemini` (A/B harnessu).
//
// ETAP 2: PRAWDZIWE PLANETY GRY MIJANE W SKOKU — zachowanie 1:1 z prototypu Gemini (.tmp/warp-gemini/kilwater.html,
// sekcja 5 i 10: randomizePlanetsForJump, updateWarpedPlanetTransform), obraz z modułów gry (planet3d.assets.js:
// mapy, atmosfery, Saturn z pierścieniem; ringi „Halo” Ziemi, Marsa i Jowisza — haloRingGame.js).
//
// CO DECYDUJE UKŁAD GRY (ziarno świata z zapisu użytkownika — jak index.html: `?ziarno`, zapis `economy`, zapis gracza
// `game`): KTÓRE ciała pojawiają się w skoku i PO KTÓREJ stronie kursu. Trasy to odcinki między prawdziwymi planetami:
// dla każdej z planet pokazu (Ziemia, Mars, Jowisz, Saturn) trasa A → B, którą ta planeta mija najbliżej ze wszystkich
// ciał (gdy żadna trasa tak jej nie mija — trasa, która przechodzi najbliżej niej). Drugie ciało = następne najbliższe
// trasy. Strona kursu = strona prawdziwego ciała względem prostej A → B. Kurs pętli automatycznej = kierunek A → B.
// CO JEST ZE WZORU: wielkość, położenie wzdłuż kursu, przesunięcie w bok, okno przelotu — liczone z postępu lotu
// `cruiseCoord` wzoru (nie z prawdziwych odległości), te same wzory i stałe; zakresy przesunięć bocznych, odstęp i
// wielkość drugiego ciała jak w randomizePlanetsForJump. Największy promień głównego ciała — z presetów wzoru wg rodzaju
// (olbrzym gazowy 21,5, Ziemia — świat oceaniczny 19,5, lodowe olbrzymy 20,5, skaliste — superziemia 18,8).
//
// ETAP 3 — PRZYLOTY I ODLOTY „OD PLANETY DO PLANETY” (decyzja użytkownika): skoki łańcuchem postojów (buildChainRoutes),
// przed skokiem Atlas stoi przy planecie startowej w skali gry (planeta z ringiem — nad środkiem płyty ringu, reszta — za
// brzegiem tarczy), od ładowania planeta przechodzi w krzywą wzoru i odjeżdża za rufę; planeta celu wchodzi z przodu po
// krzywej wzoru i w hamowaniu rośnie do skali gry przy burcie (strona przeciwna ciału mijanemu). Przejścia: środek
// liniowo, promień logarytmicznie, przesunięcie głębi wzoru (kula pod taflą) z tym samym udziałem; postój stoi w kadrze,
// gdy statek obraca się w dryfie na nowy kurs (zapis w chwili zmiany fazy — WarpedBodies.step).
//
// PRZELICZENIE NA GRĘ (k — j. gry na j. wzoru, scena.js): środek kuli wzoru leży pod taflą (Y = −r − 6); planety gry
// rysują się z = 0 w passie przed światem gry, więc ich punkt w płaszczyźnie dostaje przesunięcie (r + 6) · k · tg(tilt)
// na południe kadru — ten sam środek na ekranie co we wzorze. Promień rysowanej tarczy D = r · k: planeta z ringiem —
// `ringWorldRadius` = D / cos(tilt) (moduł planet rysuje ją R · cos przy pochyleniu), reszta — `r` = D / 4,5. Ring „Halo”
// jedzie kotwicą soczewki warpa (worldLens.js — ten sam mechanizm, którym gra wozi ring z obrazem planety): środek
// i skala obrazu = obraz planety / prawdziwy promień.

import { buildSystemMap, normalizeWorldSeed, resolveWorldSeed, systemMapAngleForSeed } from '../../src/data/systemMap.js';
import { getStarSystem, DEFAULT_STAR_SYSTEM_ID } from '../../src/data/starSystems.js';
import { BELT_DEFINITIONS, getOutermostBeltEdgeAu } from '../../src/data/asteroidTypes.js';
import { DEFAULT_PLANET_SCALE } from '../../src/config/constants.js';
import { PLAYER_SAVE_KEY, PLAYER_SAVE_VERSION } from '../../src/game/playerSave.js';
import { RING_PLANET_WORLD_RADII } from '../../src/3d/ringScale.js';
import { mulberry32 } from './kilwaterTSL.js';

export const PLANET_SIZE_MULTIPLIER = 4.5;     // planet3d.assets.js (promień rysunku planety bez ringu = r · 4,5)
export const RING_BODIES = new Set(['earth', 'mars', 'jupiter']);
export const SHOW_TARGETS = Object.freeze(['earth', 'mars', 'jupiter', 'saturn']);
const WORLD_SEED_SAVE_VERSION = 2;              // index.html: WORLD_SEED_SAVE_VERSION (= ECONOMY_SAVE_VERSION)
const FAR = -9e7;                               // ciało poza oknem przelotu: daleko (culling modułu planet)

/** Największy promień głównego ciała [j. wzoru] — presety wzoru (PLANET_PRESETS.maxRadius) wg rodzaju ciała gry. */
export function geminiMaxRadius(p) {
  const id = String(p.id);
  if (id === 'earth') return 19.5;                       // Kepler-442 b (świat oceaniczny)
  if (id === 'uranus' || id === 'neptune') return 20.5;  // Borealis Prime (lodowy olbrzym)
  if (p.type === 'gas') return 21.5;                     // Hyperion VII (gazowy olbrzym)
  return 18.8;                                           // Tarsis IV (superziemia)
}

/** Ziarno świata jak index.html (WORLD_SEED_INFO): adres, zapis `economy`, zapis gracza `game`. */
export function resolveDemoWorldSeed(search, storage) {
  let raw = null;
  try { raw = storage?.getItem('economy') ?? null; } catch { raw = null; }
  const info = resolveWorldSeed(search, raw, WORLD_SEED_SAVE_VERSION);
  if (info.source !== 'new' || new URLSearchParams(search).get('ziarno')) return info;
  let game = null;
  try { game = JSON.parse(storage?.getItem(PLAYER_SAVE_KEY) || 'null'); } catch { game = null; }
  const seed = game && game.version === PLAYER_SAVE_VERSION ? normalizeWorldSeed(game.worldSeed) : null;
  return seed === null ? info : { seed, source: 'save' };
}

/** Układ Słońca gry z ziarna (makeSolarPlanets z index.html; Słońce w środku świata gry). */
export function buildRealSystem(seed, sun) {
  const sol = getStarSystem(DEFAULT_STAR_SYSTEM_ID);
  const { auInWorldUnits, planets } = buildSystemMap(getOutermostBeltEdgeAu(BELT_DEFINITIONS), {
    planets: sol.planets, planetScale: DEFAULT_PLANET_SCALE, sunRadius: sun.r, angleFor: systemMapAngleForSeed(seed)
  });
  for (const p of planets) {
    p.x = sun.x + Math.cos(p.angle) * p.orbitRadius;
    p.y = sun.y + Math.sin(p.angle) * p.orbitRadius;
    if (RING_BODIES.has(p.id) && !(p.ringWorldRadius > 0)) p.ringWorldRadius = RING_PLANET_WORLD_RADII[p.id];
  }
  return { auInWorldUnits, planets };
}

/** Odległość punktu od odcinka a → b i jego strona (+1 — prawa burta kursu a → b w osiach gry, y w dół). */
function segInfo(a, b, p) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const L2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2));
  const qx = a.x + dx * t - p.x, qy = a.y + dy * t - p.y;
  const L = Math.sqrt(L2);
  // prawa burta kursu f = (dx, dy) / L: (−fy, fx) (oś y gry w dół — jak `right` wzoru: (cos h, sin h))
  const side = ((p.x - a.x) * (-dy) + (p.y - a.y) * dx) >= 0 ? 1 : -1;
  return { d: Math.sqrt(qx * qx + qy * qy), t, side, L };
}

/** Ciała trasy a → b posortowane od najbliższego (bez a i b). */
function bodiesNear(planets, a, b) {
  const out = [];
  for (const p of planets) if (p !== a && p !== b) out.push({ p, ...segInfo(a, b, p) });
  out.sort((u, v) => u.d - v.d);
  return out;
}

/**
 * Trasy pokazu: dla każdej planety z `targets` trasa między dwiema innymi planetami, którą ona mija najbliżej ze
 * wszystkich ciał (najkrótsza taka); bez takiej — trasa przechodząca najbliżej niej. Zwraca rekordy tras.
 */
export function buildShowRoutes(planets, targets = SHOW_TARGETS) {
  const routes = [];
  for (const id of targets) {
    const T = planets.find((p) => p.id === id);
    if (!T) continue;
    let best = null, bestAny = null;
    for (const a of planets) {
      for (const b of planets) {
        if (a === b || a === T || b === T) continue;
        const near = bodiesNear(planets, a, b);
        const i = near.findIndex((q) => q.p === T);
        const rec = { a, b, near, i, d: near[i].d, t: near[i].t };
        if (!bestAny || rec.d < bestAny.d) bestAny = rec;
        if (i === 0 && rec.t > 0.05 && rec.t < 0.95 && (!best || rec.d < best.d)) best = rec;
      }
    }
    const r = best || bestAny;
    const main = r.near[r.i];
    const second = r.near.find((q) => q.p !== T) || null;
    const dx = r.b.x - r.a.x, dy = r.b.y - r.a.y;
    // kurs wzoru: 0° = północ ekranu (−y gry), 90° = wschód (+x): przód (sin h, −cos h)
    const headingDeg = ((Math.atan2(dx, -dy) * 180 / Math.PI) + 360) % 360;
    routes.push({
      target: id, from: r.a.id, to: r.b.id, headingDeg, nearestIsTarget: r.i === 0,
      main: { id: T.id, side: main.side, d: main.d },
      second: second ? { id: second.p.id, side: second.side, d: second.d } : null
    });
  }
  return routes;
}

/**
 * ETAP 3 — PRZYLOTY I ODLOTY „OD PLANETY DO PLANETY”: trasy jako łańcuch postojów (`stops`, w pętli), każdy skok startuje
 * przy planecie, przy której skończył się poprzedni. Ciało mijane = najbliższe odcinka (bez końców), drugie — następne.
 */
export function buildChainRoutes(planets, stops = SHOW_TARGETS) {
  const list = stops.map((id) => planets.find((p) => p.id === id)).filter(Boolean);
  const routes = [];
  for (let i = 0; i < list.length; i++) {
    const a = list[i], b = list[(i + 1) % list.length];
    if (a === b) continue;
    const near = bodiesNear(planets, a, b);
    const dx = b.x - a.x, dy = b.y - a.y;
    const headingDeg = ((Math.atan2(dx, -dy) * 180 / Math.PI) + 360) % 360;
    const main = near[0] || null, second = near[1] || null;
    routes.push({
      target: main ? main.p.id : null, from: a.id, to: b.id, headingDeg, nearestIsTarget: true,
      main: main ? { id: main.p.id, side: main.side, d: main.d } : null,
      second: second ? { id: second.p.id, side: second.side, d: second.d } : null
    });
  }
  return routes;
}

// Postój i przejścia (etap 3). U — współrzędna przelotu wzoru (cruiseCoord): ładowanie −1,38, kop do −1,19, lot
// −1,18 → 1,22, hamowanie + 0,14 · ∫(1 − p) dt = +0,1925 → koniec 1,4125 (gemini.js, stałe wzoru).
export const TRIP = Object.freeze({
  uCharge: -1.38,
  uEnd: 1.22 + 0.14 * 2.75 * 0.5,   // cruiseCoord na końcu hamowania
  burstGap: -1.18 - (-1.38 + 0.22 * 0.85),   // uskok cruiseCoord wzoru na przejściu kop → lot (0,013)
  departBlend: 0.55,                // odlot: skala gry → krzywa wzoru, przez 0,55 cruiseCoord od ładowania (do ~1 s lotu)
  arriveFrom: 0.9,                  // przylot: krzywa wzoru → skala gry od cruiseCoord 0,9 (ostatnie 0,9 s lotu) do końca hamowania
  ringParkMid: 1.0,                 // planeta z ringiem: postój nad środkiem płyty ringu (jak przy porcie K-7)
  parkGap: 8.0                      // planeta bez ringu: postój 8 j. wzoru za brzegiem tarczy
});
const _cv = { X: 0, Z: 0, r: 0 };
const smooth01 = (x) => { const t = x < 0 ? 0 : x > 1 ? 1 : x; return t * t * (3 - 2 * t); };

/**
 * Obrazy ciał skoku: dane planet dla modułu planet gry (osobne obiekty — moduł czyta je co klatkę), kotwice ringów.
 * real — prawdziwe planety (buildRealSystem), seed — ziarno (losowania zakresów wzoru per skok).
 */
export class WarpedBodies {
  constructor(real, seed) {
    this.real = real;
    this.seed = seed >>> 0;
    // dane obrazu: id inne niż id ciała gry (bez księżyców i bez kotwic soczewki modułu planet), nazwa wybiera wygląd;
    // promień startowy = prawdziwy promień gry (poświata limbu planety z ringiem liczy grubość atmosfery przy budowie)
    this.data = real.map((p) => ({
      id: `${p.id}-obraz`, name: p.id, type: p.type, x: FAR, y: FAR, r: p.r, baseR: p.baseR,
      ringWorldRadius: p.ringWorldRadius, orbitRadius: p.orbitRadius, angle: p.angle, label: p.name
    }));
    this.byId = new Map(real.map((p, i) => [p.id, { real: p, data: this.data[i] }]));
    // stan skoku (randomizePlanetsForJump): ciało główne i drugie
    this.main = { id: null, maxRadius: 20.5, lateralOffset: 5.5, alongOffset: 0 };
    this.second = { id: null, maxRadius: 6.2, lateralOffset: -26, alongOffset: 0.32 };
    this.route = null;
    // etap 3: ciało startu i celu skoku (postój w skali gry ↔ krzywa wzoru) i postój przy planecie (stały w kadrze)
    this.trips = false;                          // włącza scena (przyloty i odloty)
    this.depart = { id: null, maxRadius: 20.5, lateralOffset: 5.5 };
    this.arrive = { id: null, maxRadius: 20.5, lateralOffset: 5.5, side: 1 };
    this.parked = { id: null, side: 1, X: 0, Z: 0 };      // planeta postoju: środek w układzie wzoru (względem środka kadru)
    this.ringMid = Object.create(null);          // środek płyty ringu „Halo” [j. gry] (scena: z koliderów świata ringów)
    this.ringOuter = Object.create(null);        // zewnętrzna krawędź ringu [j. gry]
    this.parkOutside = false;                    // scena 2: postój za zewnętrzną krawędzią ringu (statek na tle przestrzeni)
    // obraz tej klatki (stan, raport)
    this.frame = { main: null, second: null, depart: null, arrive: null };
  }

  /** Promień tarczy planety w skali gry [j. wzoru] przy pochyleniu `tilt` (planet3d.assets.js: ring — R · cos, reszta r · 4,5). */
  realRadius(id, k, tilt) {
    const e = this.byId.get(id);
    if (!e) return 0;
    const D = RING_BODIES.has(id) ? e.real.ringWorldRadius * Math.cos(tilt) : e.real.r * PLANET_SIZE_MULTIPLIER;
    return D / k;
  }

  /** Odległość środka planety od statku na postoju [j. wzoru]: nad płytą ringu albo za brzegiem tarczy. */
  parkDistance(id, k, tilt) {
    if (this.parkOutside && this.ringOuter[id] > 0) return this.ringOuter[id] / k + 10;
    const mid = this.ringMid[id];
    if (mid > 0) return (mid * TRIP.ringParkMid) / k;
    return this.realRadius(id, k, tilt) + TRIP.parkGap;
  }

  /** randomizePlanetsForJump wzoru dla trasy `route` (ciała i strony z układu gry, zakresy i stałe ze wzoru). */
  randomizeForJump(jumpIdx, route, midFlight = false) {
    const rnd = mulberry32((this.seed ^ Math.imul(jumpIdx + 1, 0x9E3779B1)) >>> 0);
    this.route = route;
    const m = this.main, s = this.second;
    m.id = route ? route.main.id : null;
    const rm = m.id ? this.byId.get(m.id).real : null;
    m.maxRadius = rm ? geminiMaxRadius(rm) : 20.5;
    // wzór: (jumpIdx % 2 === 0 ? 1 : −1) · (3,5 + rnd · 5) — strona z geometrii trasy
    m.lateralOffset = (route ? route.main.side : 1) * (3.5 + rnd() * 5.0);
    m.alongOffset = 0;
    s.id = route && route.second ? route.second.id : null;
    s.maxRadius = 5.2 + rnd() * 2.5;
    // wzór: −sign(main) · (22 + rnd · 9) — strona z geometrii trasy
    s.lateralOffset = (route && route.second ? route.second.side : -Math.sign(m.lateralOffset)) * (22.0 + rnd() * 9.0);
    s.alongOffset = (rnd() > 0.5 ? 0.28 : -0.26);
    // etap 3: start i cel (zakres przesunięcia i największy promień ze wzoru — jak ciało główne), strona celu przeciwna
    // stronie ciała mijanego (postój nie wypada na jego torze)
    const d = this.depart, a = this.arrive;
    d.id = route && !midFlight ? route.from : null;
    d.maxRadius = d.id ? geminiMaxRadius(this.byId.get(d.id).real) : 20.5;
    d.lateralOffset = (this.parked.id === d.id && d.id ? Math.sign(this.parked.side || 1) : 1) * (3.5 + rnd() * 5.0);
    a.id = route ? route.to : null;
    a.maxRadius = a.id ? geminiMaxRadius(this.byId.get(a.id).real) : 20.5;
    a.side = route && route.main ? -route.main.side : 1;
    a.lateralOffset = a.side * (3.5 + rnd() * 5.0);
  }

  /**
   * updateWarpedPlanetTransform wzoru dla obu ciał + zapis do danych planet gry. G — stan wzoru (cruiseCoord,
   * forward, right), origin — środek kadru w świecie gry, k — j. gry na j. wzoru, tilt — pochylenie kamery [rad].
   */
  place(G, origin, k, tilt) {
    for (const d of this.data) { d.x = FAR; d.y = FAR; }
    this.frame.main = this._place(this.main, G.cruiseCoord, G, origin, k, tilt);
    this.frame.second = this._place(this.second, G.cruiseCoord + this.second.alongOffset, G, origin, k, tilt);
    this.frame.depart = null;
    this.frame.arrive = null;
    if (this.trips) {
      this.frame.depart = this._placeDepart(G, origin, k, tilt);
      this.frame.arrive = this._placeArrive(G, origin, k, tilt);
    }
  }

  /**
   * Obraz ciała [j. wzoru]: środek (X, Z) w układzie wzoru, promień r, udział obrazu wzoru w (1 — kula pod taflą jak we
   * wzorze, 0 — planeta w płaszczyźnie gry jak w grze: bez przesunięcia głębi). Zapis do danych planety gry.
   */
  _write(id, X, Z, r, w, origin, k, tilt) {
    const e = this.byId.get(id);
    const d = e.data;
    const D = r * k;
    d.x = origin.x + X * k;
    d.y = origin.y + Z * k + w * (r + 6.0) * k * Math.tan(tilt);
    if (RING_BODIES.has(id)) d.ringWorldRadius = D / Math.cos(tilt);
    else d.r = D / PLANET_SIZE_MULTIPLIER;
  }

  /** Krzywa wzoru (updateWarpedPlanetTransform) — środek i promień [j. wzoru] dla u, największego promienia i przesunięcia. */
  _curve(u, maxRadius, lateral, G, out) {
    const bell = 1.0 / (1.0 + Math.pow(u * 3.35, 2.0));
    const minScale = maxRadius * 0.085;
    out.r = minScale + (maxRadius - minScale) * Math.pow(bell, 1.15);
    const s = -u * (46.0 + 38.0 * bell);
    out.X = G.forward.x * s + G.right.x * lateral;
    out.Z = G.forward.y * s + G.right.y * lateral;
    return out;
  }

  /**
   * Po każdym kroku automatu wzoru (scena: stepSim — także kroki harnessu bez rysunku): postój zapisany w chwili zmiany
   * fazy, z kursem tego kroku (koniec hamowania → dryf: cel przy burcie, na której stanął; ładowanie: start).
   */
  step(G, k, tilt) {
    if (!this.trips) return;
    if (G.phase === 0 && this.arrive.id && this.parked.id !== this.arrive.id) this._park(this.arrive.id, this.arrive.side, G, k, tilt);
    else if ((G.phase === 1 || G.phase === 2) && this.depart.id && this.parked.id !== this.depart.id) {
      this._park(this.depart.id, Math.sign(this.depart.lateralOffset) || 1, G, k, tilt);
    }
  }

  /** Postój przy planecie: środek stały w kadrze (statek obraca się w dryfie, planeta stoi). */
  _park(id, side, G, k, tilt) {
    const L = side * this.parkDistance(id, k, tilt);
    this.parked.id = id;
    this.parked.side = side;
    this.parked.X = G.right.x * L;
    this.parked.Z = G.right.y * L;
  }

  // Odlot: na postoju (dryf, ładowanie) planeta w skali gry, od ładowania przejście w krzywą wzoru — planeta odjeżdża za
  // rufę (u = cruiseCoord − ładowanie, od 0) i maleje do największego promienia wzoru; znika jak ciała wzoru (|u| > 1,48).
  _placeDepart(G, origin, k, tilt) {
    const dep = this.depart;
    if (!dep.id) return null;
    // wzór: koniec kopu −1,38 + 0,22 · 0,85 = −1,193, start lotu −1,18 — uskok 0,013 w jednym kroku; planeta startowa
    // w skali gry przesuwałaby się wtedy o kilka j. wzoru naraz — od lotu u bez uskoku (ciała mijane — jak we wzorze)
    // (krok, który kończy kop, ma już fazę lotu z czasem 0 i cruiseCoord jeszcze z kopu — poprawka od następnego)
    const inCruise = G.phase >= 3 && !(G.phase === 3 && G.phaseTime === 0);
    const u = G.cruiseCoord - TRIP.uCharge - (inCruise ? TRIP.burstGap : 0);
    if (u > 1.48) return null;
    if (this.parked.id !== dep.id) this._park(dep.id, Math.sign(dep.lateralOffset) || 1, G, k, tilt);
    const b = smooth01(u / TRIP.departBlend);
    const c = this._curve(u, dep.maxRadius, dep.lateralOffset, G, _cv);
    const rReal = this.realRadius(dep.id, k, tilt);
    const X = this.parked.X + (c.X - this.parked.X) * b;
    const Z = this.parked.Z + (c.Z - this.parked.Z) * b;
    const r = Math.exp(Math.log(rReal) + (Math.log(c.r) - Math.log(rReal)) * b);
    this._write(dep.id, X, Z, r, b, origin, k, tilt);
    return { id: dep.id, u, b, radius: r, real: rReal };
  }

  // Przylot: planeta celu wchodzi z przodu po krzywej wzoru (u = cruiseCoord − koniec hamowania, do 0), od cruiseCoord
  // 0,9 rośnie do skali gry i staje obok statku (postój po prawej / lewej burcie); w dryfie po hamowaniu — postój.
  _placeArrive(G, origin, k, tilt) {
    const arr = this.arrive;
    if (!arr.id) return null;
    if (arr.id === this.depart.id && G.cruiseCoord - TRIP.uCharge <= 1.48) return null;
    // dryf po przylocie: postój zapamiętany w pierwszej klatce dryfu (dalej planeta stoi, gdy statek obraca się na nowy kurs)
    if (G.phase === 0 && this.parked.id !== arr.id) this._park(arr.id, arr.side, G, k, tilt);
    if (G.phase === 0) {
      const rReal = this.realRadius(arr.id, k, tilt);
      this._write(arr.id, this.parked.X, this.parked.Z, rReal, 0, origin, k, tilt);
      return { id: arr.id, u: 0, b: 1, radius: rReal, real: rReal };
    }
    const u = Math.min(0, G.cruiseCoord - TRIP.uEnd);
    if (u < -1.48 || G.phase === 1) return null;
    const b = smooth01((G.cruiseCoord - TRIP.arriveFrom) / (TRIP.uEnd - TRIP.arriveFrom));
    const c = this._curve(u, arr.maxRadius, arr.lateralOffset, G, _cv);
    const rReal = this.realRadius(arr.id, k, tilt);
    const L = arr.side * this.parkDistance(arr.id, k, tilt);
    const pX = G.right.x * L, pZ = G.right.y * L;
    const X = c.X + (pX - c.X) * b;
    const Z = c.Z + (pZ - c.Z) * b;
    const r = Math.exp(Math.log(c.r) + (Math.log(rReal) - Math.log(c.r)) * b);
    this._write(arr.id, X, Z, r, 1 - b, origin, k, tilt);
    return { id: arr.id, u, b, radius: r, real: rReal };
  }

  /**
   * Pokaz pod kurtyną ładowania: wszystkie ciała naraz w kadrze (siatka 4 × 2, tarcze po 4 j. wzoru) — moduł planet
   * buduje ich materiały, a ringi „Halo” swoje bryły, zanim ruszy pętla (bez kompilacji w klatce przelotu).
   */
  placeShowcase(origin, k, tilt) {
    const n = this.data.length;
    for (let i = 0; i < n; i++) {
      const d = this.data[i];
      const id = this.real[i].id;
      const col = i % 4, row = (i / 4) | 0;
      const D = 4.0 * k;
      d.x = origin.x + (col - 1.5) * 22 * k;
      d.y = origin.y + (row - 0.5) * 22 * k;
      if (RING_BODIES.has(id)) d.ringWorldRadius = D / Math.cos(tilt);
      else d.r = D / PLANET_SIZE_MULTIPLIER;
    }
  }

  _place(body, uCoord, G, origin, k, tilt) {
    if (!body.id) return null;
    const e = this.byId.get(body.id);
    if (!e) return null;
    if (Math.abs(uCoord) > 1.48) return null;
    const bell = 1.0 / (1.0 + Math.pow(uCoord * 3.35, 2.0));
    const minScale = body.maxRadius * 0.085;
    const currentRadius = minScale + (body.maxRadius - minScale) * Math.pow(bell, 1.15);
    const sCompressed = -uCoord * (46.0 + 38.0 * bell);
    const worldX = G.forward.x * sCompressed + G.right.x * body.lateralOffset;
    const worldZ = G.forward.y * sCompressed + G.right.y * body.lateralOffset;
    const worldY = -currentRadius - 6.0;
    // świat gry: X wzoru → x, Z → y, środek kuli pod taflą (−worldY) → przesunięcie na południe kadru · tg(tilt)
    const d = e.data;
    const D = currentRadius * k;
    d.x = origin.x + worldX * k;
    d.y = origin.y + worldZ * k + (-worldY) * k * Math.tan(tilt);
    if (RING_BODIES.has(e.real.id)) d.ringWorldRadius = D / Math.cos(tilt);
    else d.r = D / PLANET_SIZE_MULTIPLIER;
    return { id: e.real.id, u: uCoord, bell, radius: currentRadius, D, x: d.x, y: d.y, s: sCompressed, lateral: body.lateralOffset };
  }
}
