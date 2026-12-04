// src/data/trafficHullModels.js
//
// KADŁUB RUCHU → MODEL 3D Z BLENDERA (2026-12-03, decyzja użytkownika: „cały ruch cywilny na 3D — trzeba wyrzucić te
// 2D”). Każdy kadłub ruchu v2 (TRAFFIC_HULLS) rysuje się modelem — w bańce (proxy, src/3d/shipProxyBatch3D.js → partia
// modeli src/3d/ships3d/proxyModelBatch3D.js) i po awansie do NPC (model z rejestru SHIP_GLB_MODELS, skóra FFD na
// kadłubie belek). Sprite kadłuba to RZUT MODELU Z GÓRY (decyzja sesji prowadzącej 2026-12-03, jak megafrachtowiec i
// Reaver): maska fizyki (HullBodies.createHull — kolizje, trafienia, rany, miejsca znaczników), nie obraz — długość
// kadłuba z danych gry (obrys dawnego sprite'a), szerokość z modelu. Sprite'y i ułożenia: scripts/kadluby-ruchu-3d.mjs
// → src/data/trafficHullLayouts.js, assets/ships/ruch/.
//
// Wpis:
//   file   plik gry assets/ships3d/<file>.glb (+ _lod1, _lod2 — scripts/statki-glb-gry.mjs)
//   own    true — model zrobiony dla tego kadłuba; false — MODEL ZASTĘPCZY (najbliższy rolą i wielkością z gotowych),
//          do podmiany, gdy Blender da własny: zmiana `file` (i `own: true`) w tym jednym wpisie
//   fit    true — model kładzie się na kadłub przy wczytaniu (shipGlb.js, `uklad` z trafficHullLayouts.js): skala
//          jednakowa — długość modelu = długość kadłuba (TRAFFIC_HULL_OUTLINES), środek x jak dawny obrys, oś na osi;
//          false — plik gry już leży na kadłubie (`uklad` narzędzia statki-glb-gry.mjs: prom, megafrachtowiec)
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
  // długości kadłuba w grze: kontenerowiec i liniowiec załogowy (299 j.) — S, dalekiego zasięgu i liniowiec kolonijny
  // (509 j.) — M, ciężki (1732 j.) — L. Modele są smuklejsze (5–9 : 1) niż dawne sprite'y (3–3,6 : 1) — kadłub w grze
  // ma szerokość modelu.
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
  // dron (dawny obrys 49 × 36 j.): prom w szerokości dawnego obrysu (92 j. długości), nie w długości — w 19 j. szerokości
  // nie mieszczą się mostek, rdzeń, zbiornik i dysze
  repair_drone: Object.freeze({ file: 'prom-tn', own: false, fit: true, fitWidth: true }),
  distress_beacon_ship: Object.freeze({ file: 'prom-tn', own: false, fit: true }),
  rescue_ship: Object.freeze({ file: 'prom-tn', own: false, fit: true }),
  // okręty spoza floty Terra Novy (po awansie walczą): fregata TN; rajder i przemytnik — w czerwieni piratów
  pirate_raider: Object.freeze({ file: 'fregata-tn', own: false, fit: true }),
  smuggler: Object.freeze({ file: 'fregata-tn', own: false, fit: true }),
  bounty_hunter: Object.freeze({ file: 'fregata-tn', own: false, fit: true }),
  police_cutter: Object.freeze({ file: 'fregata-tn', own: false, fit: true }),
  // Lotniskowiec Terra Novy: Citadella z Blendera (gałąź claude/gallant-payne-562094, sesja „Citadella do gry”) — wpis
  // `terran_carrier` rejestru okrętów w CAŁEJ grze (NPC lotniskowce), sprite z rzutu modelu; kadłub ruchu bierze model
  // ramy jak okręty TN. Do scalenia tej gałęzi kadłub ruchu `terran_carrier` nie ma modelu (strażnik testowy).
  terran_carrier: Object.freeze({ file: 'citadella-tn', own: true, frame: true }),

  // --- okręty Terra Novy i piratów: model ramy NPC (rejestr okrętów shipGlb.js) ---
  terran_frigate: Object.freeze({ file: 'fregata-tn', own: true, frame: true }),
  terran_destroyer: Object.freeze({ file: 'niszczyciel-tn', own: true, frame: true }),
  terran_battleship: Object.freeze({ file: 'pancernik-tn', own: true, frame: true }),
  pirate_frigate: Object.freeze({ file: 'fregata-tn', own: true, frame: true }),
  pirate_destroyer: Object.freeze({ file: 'niszczyciel-piraci', own: true, frame: true }),
  pirate_battleship: Object.freeze({ file: 'pancernik-piraci', own: true, frame: true })
});

/** Kadłuby ruchu z modelem zastępczym (lista modeli do zamówienia w Blenderze). */
export function trafficHullsWithStandIn() {
  return Object.keys(TRAFFIC_HULL_MODELS).filter((id) => TRAFFIC_HULL_MODELS[id].own === false);
}

/** Kadłub ruchu pirata z urzędu (malowanie czerwone bez flagi encji): kadłuby `pirate_*`. */
export function trafficHullIsPirate(id) {
  return /^pirate_/.test(String(id || ''));
}
