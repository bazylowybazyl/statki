// src/data/trafficHullModels.js
//
// KADŁUB RUCHU → MODEL 3D Z BLENDERA (2026-12-03, decyzja użytkownika: „cały ruch cywilny na 3D — trzeba wyrzucić te
// 2D”). Każdy kadłub ruchu v2 (TRAFFIC_HULLS) rysuje się modelem — w bańce (proxy, src/3d/shipProxyBatch3D.js → partia
// modeli src/3d/ships3d/proxyModelBatch3D.js) i po awansie do NPC (model z rejestru SHIP_GLB_MODELS, skóra FFD na
// kadłubie belek). Sprite kadłuba zostaje MASKĄ fizyki (HullBodies.createHull — kolizje, trafienia, rany, miejsca
// znaczników), nie obrazem.
//
// Wpis:
//   file   plik gry assets/ships3d/<file>.glb (+ _lod1, _lod2 — scripts/statki-glb-gry.mjs)
//   own    true — model zrobiony dla tego kadłuba; false — MODEL ZASTĘPCZY (najbliższy rolą i wielkością z gotowych),
//          do podmiany, gdy Blender da własny: zmiana `file` (i `own: true`) w tym jednym wpisie
//   fit    true — model nie powstał na sprite'cie kadłuba: shipGlb.js kładzie go na prostokącie obrysu alfy sprite'a
//          (TRAFFIC_HULL_OUTLINES): skala jednakowa „zmieść się” w długość i szerokość obrysu, środek w środku obrysu;
//          false — plik już leży na sprite'cie kadłuba (`uklad` narzędzia albo sprite z rzutu modelu)
//   frame  true — okręt Terra Novy / piratów: model ramy NPC (npcHullFrame, ships.js — piraci na kadłubie TN tej klasy
//          w czerwieni), wpis rejestru okrętów w shipGlb.js; tu tylko dla kompletu
//
// Malowanie: biel Terra Novy; encje pirackie (flaga piratów bloku `traffic`, kadłuby `pirate_*`) — czerwień.
// Strażnik: tests/trafficHullModels.test.mjs (każdy kadłub ruchu ma wpis, plik i obrys).
export const TRAFFIC_HULL_MODELS = Object.freeze({
  // --- handel i przewóz: modele własne ---
  // Prom międzystacyjny TN — `uklad` narzędzia kładzie go na sprite'cie (obrys 63,5 × 29,2 j.); prom rotacyjny lata tym
  // samym sprite'em.
  inter_station_shuttle: Object.freeze({ file: 'prom-tn', own: true, fit: false }),
  crew_shuttle: Object.freeze({ file: 'prom-tn', own: true, fit: false }),
  // Frachtowiec TN S / M / L (warianty jednego projektu; S 634 × 104, M 914 × 104, L 914 × 176 j. Blendera) według
  // długości kadłuba w grze: kontenerowiec i liniowiec załogowy (obrys 299 j.) — S, dalekiego zasięgu i liniowiec
  // kolonijny (509 j.) — M, ciężki (1732 j.) — L. Proporcje modeli (5–9 : 1) są smuklejsze niż sprite'y (3–3,6 : 1) —
  // model zajmuje długość obrysu i 55–70% jego szerokości.
  container_ship: Object.freeze({ file: 'frachtowiec-tn-s', own: true, fit: true }),
  crew_liner: Object.freeze({ file: 'frachtowiec-tn-s', own: true, fit: true }),
  long_haul_freighter: Object.freeze({ file: 'frachtowiec-tn-m', own: true, fit: true }),
  colony_liner: Object.freeze({ file: 'frachtowiec-tn-m', own: true, fit: true }),
  heavy_freighter: Object.freeze({ file: 'frachtowiec-tn-l', own: true, fit: true }),
  // Megafrachtowiec TN — sprite kadłuba to rzut modelu z góry.
  megafreighter: Object.freeze({ file: 'megafrachtowiec-tn', own: true, fit: false }),

  // --- modele zastępcze: kadłuby do ~260 j. — prom (ta sama skala detalu co frachtowiec), dłuższe — frachtowiec L
  // (najszerszy wariant: najbliżej proporcji sprite'ów), okręty — fregata Terra Novy ---
  tanker: Object.freeze({ file: 'frachtowiec-tn-l', own: false, fit: true }),
  heavy_harvester: Object.freeze({ file: 'frachtowiec-tn-l', own: false, fit: true }),
  belter: Object.freeze({ file: 'prom-tn', own: false, fit: true }),
  surveyor: Object.freeze({ file: 'prom-tn', own: false, fit: true }),
  refinery_tender: Object.freeze({ file: 'frachtowiec-tn-l', own: false, fit: true }),
  salvage_hauler: Object.freeze({ file: 'frachtowiec-tn-l', own: false, fit: true }),
  // statki robocze złomowania z kreatora kadłubów (efekty pracy — trafficWork3D.js — przy miejscach sprite'a)
  work_zlomiarz: Object.freeze({ file: 'frachtowiec-tn-l', own: false, fit: true }),
  work_paszcza: Object.freeze({ file: 'frachtowiec-tn-l', own: false, fit: true }),
  work_mlyn: Object.freeze({ file: 'prom-tn', own: false, fit: true }),
  work_rafineria: Object.freeze({ file: 'frachtowiec-tn-l', own: false, fit: true }),
  work_rampowiec: Object.freeze({ file: 'prom-tn', own: false, fit: true }),
  work_dzwig: Object.freeze({ file: 'prom-tn', own: false, fit: true }),
  construction_tug: Object.freeze({ file: 'prom-tn', own: false, fit: true }),
  service_tug: Object.freeze({ file: 'frachtowiec-tn-l', own: false, fit: true }),
  repair_drone: Object.freeze({ file: 'prom-tn', own: false, fit: true }),
  distress_beacon_ship: Object.freeze({ file: 'prom-tn', own: false, fit: true }),
  rescue_ship: Object.freeze({ file: 'prom-tn', own: false, fit: true }),
  // okręty spoza floty Terra Novy (po awansie walczą): fregata TN; rajder i przemytnik — w czerwieni piratów
  pirate_raider: Object.freeze({ file: 'fregata-tn', own: false, fit: true }),
  smuggler: Object.freeze({ file: 'fregata-tn', own: false, fit: true }),
  bounty_hunter: Object.freeze({ file: 'fregata-tn', own: false, fit: true }),
  police_cutter: Object.freeze({ file: 'fregata-tn', own: false, fit: true }),
  // Lotniskowiec Terra Novy: Citadella z Blendera wchodzi do gry w osobnej sesji (wpis `terran_carrier` rejestru okrętów
  // w shipGlb.js ma pierwszeństwo przed tym) — do tego czasu pancernik TN na obrysie lotniskowca.
  terran_carrier: Object.freeze({ file: 'pancernik-tn', own: false, fit: true }),

  // --- okręty Terra Novy i piratów: model ramy NPC (rejestr okrętów shipGlb.js) ---
  terran_frigate: Object.freeze({ file: 'fregata-tn', own: true, frame: true }),
  terran_destroyer: Object.freeze({ file: 'niszczyciel-tn', own: true, frame: true }),
  terran_battleship: Object.freeze({ file: 'pancernik-tn', own: true, frame: true }),
  pirate_frigate: Object.freeze({ file: 'fregata-tn', own: true, frame: true }),
  pirate_destroyer: Object.freeze({ file: 'niszczyciel-piraci', own: true, frame: true }),
  pirate_battleship: Object.freeze({ file: 'pancernik-tn', own: true, frame: true })
});

/**
 * Ułożenie modelu na obrysie sprite'a (`fit`): skala jednakowa `s` „zmieść się” (model nie wystaje poza obrys — część
 * modelu poza kratownicą kadłuba znikałaby w skórze FFD po awansie) i przesunięcie (dx, dy) środka prostokąta modelu do
 * środka obrysu. `bounds` — { min: [x, y, z], max: [x, y, z] } modelu w układzie modeli gry (X dziób, Y lewa burta =
 * −y sprite'a), `outline` — wpis TRAFFIC_HULL_OUTLINES [długość, szerokość, środek x, środek y sprite'a].
 * Punkt modelu (x, y, z) → (s · x + dx, s · y + dy, s · z) — oś z skaluje się razem z kadłubem.
 */
export function trafficModelFit(bounds, outline) {
  const lx = bounds.max[0] - bounds.min[0];
  const ly = bounds.max[1] - bounds.min[1];
  if (!(lx > 0) || !(ly > 0) || !outline) return null;
  const s = Math.min(outline[0] / lx, outline[1] / ly);
  const mx = (bounds.max[0] + bounds.min[0]) * 0.5;
  const my = (bounds.max[1] + bounds.min[1]) * 0.5;
  return { s, dx: outline[2] - s * mx, dy: -outline[3] - s * my };
}

/** Kadłuby ruchu z modelem zastępczym (lista modeli do zamówienia w Blenderze). */
export function trafficHullsWithStandIn() {
  return Object.keys(TRAFFIC_HULL_MODELS).filter((id) => TRAFFIC_HULL_MODELS[id].own === false);
}

/** Kadłub ruchu pirata z urzędu (malowanie czerwone bez flagi encji): kadłuby `pirate_*`. */
export function trafficHullIsPirate(id) {
  return /^pirate_/.test(String(id || ''));
}
