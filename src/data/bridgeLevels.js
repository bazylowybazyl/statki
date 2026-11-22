// src/data/bridgeLevels.js
//
// MOSTKI NA POZIOMY KLAS I–VI (czyste dane: bez three, DOM i stanu gry). Poziom mostka = klasa okrętu (etap 2 stoczni
// z klocków, src/data/shipClasses.js: I Fregata … VI Superkapitał). Każdy poziom ma JEDEN model 3D w stylu Terra Novy
// (src/3d/bridge3DShapes.js, rodzaj `model`) skrojony na typowy kadłub swojej klasy, a jego OBRYS (w × h — pełne
// wymiary w j. świata, x wzdłuż okrętu) jest jednocześnie:
//   • strefą mostka w rozgrywce (BRIDGE_LAYOUT_PROPOSALS w src/game/shipBridge.js: w / s, h / s w px PNG sprite'a,
//     pole `level` strefy wybiera model),
//   • gniazdem modułu `bridge` v 2 w kreatorze kadłubów (src/game/hullDesign/hullDesignSchema.js — pół-wymiary w / 2,
//     h / 2; kompozytor rysuje płytę pokładu, szczelinę i ramę wokół obrysu).
// Pokład modelu to ośmiokąt z fazą narożników `ch` [j.] — tę samą fazę ma płyta gniazda w kreatorze.
// Kadłuby TN: Custos I, Hasta II, Bellator IV, Citadella V, Colossus VI; klasa III (krążownik) nie ma jeszcze kadłuba
// TN — jej model służy projektom gracza. Piraci, Atlas i lokomotywa megafrachtowca mają własne modele (bez poziomu).
// Zmiana obrysu poziomu = zmiana strefy zabicia w grze: przelicz strefy TN (tests/bridgeLevels.test.mjs).
//
// POZIOM VII (tylko NPC — drednot Terra Novy, klasa VII z NPC_SHIP_CLASSES) stoi OBOK drabiny I–VI, jak klasa VII obok
// SHIP_CLASSES: `BRIDGE_LEVELS`, `BRIDGE_LEVEL_MAX`, `clampBridgeLevel` i `bridgeLevel` go nie znają (gracz nie dostanie
// mostka VII), czyta go `bridgeLevelAny` (model 3D, gniazdo w projekcie NPC). Obrys VII to nie ośmiokąt, tylko KLIN
// pokładu drednota (`outline` — wielokąt w układzie modelu: +x ku dziobowi, +y w górę sceny, CCW z góry): cytadela
// dowodzenia stoi na nadbudówce-klinie w środku okrętu (src/game/hullDesign/warships/dreadnought.js), a `w × h` to pudło
// klina (strefa i gniazdo — pół-wymiary w / 2, h / 2). Gniazdo VII nie ma płyty ani ramy (podstawą jest klin), sieć
// systemów nie omija go jak przeszkody (rdzenie i projektor studni stoją w klinie, pod modelem — w zatokach i na
// dziedzińcu), a miasto 3D liczy plac i rampę od obrysu klina.

export const BRIDGE_LEVELS = Object.freeze([
  Object.freeze({ level: 1, roman: 'I', w: 28, h: 16, ch: 3, model: 'tn_1' }),
  Object.freeze({ level: 2, roman: 'II', w: 42, h: 22, ch: 4, model: 'tn_2' }),
  Object.freeze({ level: 3, roman: 'III', w: 58, h: 30, ch: 5.5, model: 'tn_3' }),
  Object.freeze({ level: 4, roman: 'IV', w: 78, h: 40, ch: 7, model: 'tn_4' }),
  Object.freeze({ level: 5, roman: 'V', w: 108, h: 54, ch: 10, model: 'tn_5' }),
  Object.freeze({ level: 6, roman: 'VI', w: 150, h: 76, ch: 14, model: 'tn_6' })
]);
export const BRIDGE_LEVEL_MAX = BRIDGE_LEVELS.length;

/**
 * Mostek VII (tylko NPC): klin pokładu drednota — podstawa od rufy (x = −w / 2, pół-szerokość h / 2), dziób węższy
 * (pół-szerokość `bowHalf`). `outline` — ten sam klin jako wielokąt modelu (CCW z góry).
 */
const VII_W = 1152, VII_H = 840, VII_BOW = 104;
export const BRIDGE_LEVEL_NPC = Object.freeze({
  // curb — krawężnik: cokół modelu stoi tyle [j.] w głąb klina (brzeg nadbudówki ze szczeliną leży ~8 j. w głąb obrysu)
  level: 7, roman: 'VII', w: VII_W, h: VII_H, ch: 0, model: 'tn_7', npc: true, bowHalf: VII_BOW, curb: 18,
  outline: Object.freeze([
    Object.freeze([-VII_W / 2, -VII_H / 2]), Object.freeze([VII_W / 2, -VII_BOW]),
    Object.freeze([VII_W / 2, VII_BOW]), Object.freeze([-VII_W / 2, VII_H / 2])
  ]),
  // Systemy pod modelem (układ modelu, apotema wolnego miejsca r [j.]): model zostawia nad nimi otwarte zatoki
  // i dziedziniec do pokładu. Drednot stawia tu moduły: rdzenie R7 (obudowa r 64) i projektor studni (r 80) —
  // test pilnuje zgodności (tests/hullDesignDreadnought.test.mjs).
  keepOut: Object.freeze([
    Object.freeze({ kind: 'reactor', x: -426, y: -300, r: 100 }),
    Object.freeze({ kind: 'reactor', x: -426, y: 300, r: 100 }),
    Object.freeze({ kind: 'grav_proj', x: 64, y: 0, r: 100 })
  ]),
  // Przepust kabli (sieć systemów kreatora): mostek VII nie jest przeszkodą tras, a pień zasilania kończy się w małym
  // przyłączu pod rufową ścianą cytadeli, między zatokami rdzeni (układ modelu, pół-bok [j.])
  port: Object.freeze({ x: -540, y: 0, half: 14 })
});
/** Najwyższy poziom mostka NPC (drednot). */
export const BRIDGE_LEVEL_NPC_MAX = BRIDGE_LEVEL_NPC.level;

/** Poziom mostka 1…6 (liczba spoza zakresu — przycięta, nie-liczba — 1). */
export function clampBridgeLevel(level) {
  const n = Math.round(Number(level));
  return Number.isFinite(n) ? Math.max(1, Math.min(BRIDGE_LEVEL_MAX, n)) : 1;
}

/** Wpis poziomu (obrys, faza pokładu, rodzaj modelu). */
export function bridgeLevel(level) {
  return BRIDGE_LEVELS[clampBridgeLevel(level) - 1];
}

/** Wpis poziomu z poziomem NPC: 7 i wyżej — mostek VII (drednot), poniżej — `bridgeLevel`. */
export function bridgeLevelAny(level) {
  return Math.round(Number(level)) >= BRIDGE_LEVEL_NPC_MAX ? BRIDGE_LEVEL_NPC : bridgeLevel(level);
}

/** Czy wpis / poziom to mostek NPC (VII) — obrys klina zamiast ośmiokąta, gniazdo bez płyty. */
export function isNpcBridgeLevel(level) {
  return Math.round(Number(level)) >= BRIDGE_LEVEL_NPC_MAX;
}

/**
 * Odległość ze znakiem [j.] punktu projektu kreatora (x, y; y w dół obrazu) od obrysu VII modułu `m` (gniazdo mostka:
 * x, y, rot) — plac i rampa miasta 3D wokół cytadeli (hullDesignCity.js).
 */
export function bridgeNpcModuleSdf(m, x, y) {
  const dx = x - m.x, dy = y - m.y;
  const c = Math.cos(m.rot || 0), s = Math.sin(m.rot || 0);
  // projekt → układ modelu (+y w górę sceny = −y projektu)
  return bridgeNpcOutlineSdf(dx * c + dy * s, -(-dx * s + dy * c));
}

/**
 * Odległość ze znakiem [j.] punktu (x, y) od obrysu VII (wielokąt wypukły, układ modelu; < 0 — w środku).
 */
export function bridgeNpcOutlineSdf(x, y) {
  const P = BRIDGE_LEVEL_NPC.outline;
  let inside = -Infinity;
  let best = Infinity;
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length];
    const ex = b[0] - a[0], ey = b[1] - a[1];
    const L = Math.hypot(ex, ey) || 1;
    // CCW: wnętrze po lewej; odległość od prostej krawędzi (dodatnia na zewnątrz)
    const side = ((x - a[0]) * ey - (y - a[1]) * ex) / L;
    if (side > inside) inside = side;
    const t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (y - a[1]) * ey) / (L * L)));
    const d = Math.hypot(x - a[0] - ex * t, y - a[1] - ey * t);
    if (d < best) best = d;
  }
  return inside > 0 ? best : inside;
}
