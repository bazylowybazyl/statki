// src/data/trafficHullOutlines.js
//
// OBRYSY DAWNYCH SPRITE'ÓW kadłubów ruchu v2 (zamrożone 2026-12-03, przed przejściem ruchu cywilnego na modele 3D):
// [długość, szerokość, środek x, środek y] alfy dawnego sprite'a w j. gry, y jak na sprite'cie (w dół = prawa burta).
// Z nich bierze się DŁUGOŚĆ kadłuba i środek x przy układaniu modelu (scripts/kadluby-ruchu-3d.mjs) — sprite kadłuba jest
// dziś rzutem modelu, więc obrysu nie liczy się już z obrazu. Szerokość i środek y — tylko zapis stanu sprzed zmiany
// (raport skutków dla stanowisk, kolizji i tabel znaczników).
export const TRAFFIC_HULL_OUTLINES = Object.freeze({
  inter_station_shuttle: Object.freeze([63.52, 29.15, -0.1, -0.41]),
  container_ship: Object.freeze([298.63, 88.46, 1.23, -2.29]),
  long_haul_freighter: Object.freeze([508.65, 142.46, 0.46, -5.02]),
  heavy_freighter: Object.freeze([1732.02, 588.5, 8.62, -0.51]),
  megafreighter: Object.freeze([2754, 364, 0, 0]),
  heavy_harvester: Object.freeze([345.59, 117.7, -0.3, -4.77]),
  belter: Object.freeze([120.64, 41.6, -2.69, -1.98]),
  surveyor: Object.freeze([163.97, 58.34, -0.27, -0.87]),
  refinery_tender: Object.freeze([438.6, 163.43, 4.46, -4.74]),
  tanker: Object.freeze([508.75, 143.19, 0.76, -5.16]),
  salvage_hauler: Object.freeze([396.09, 152.71, -0.12, -3.31]),
  work_zlomiarz: Object.freeze([412.07, 168.09, 0, 0]),
  work_paszcza: Object.freeze([773.71, 263.6, 0, 0]),
  work_mlyn: Object.freeze([428.05, 220, 0, 0]),
  work_rafineria: Object.freeze([613.99, 260.18, 0, -0.54]),
  work_rampowiec: Object.freeze([1112.07, 624.33, -0.64, 0]),
  work_dzwig: Object.freeze([555.88, 392.12, -0.48, 0]),
  construction_tug: Object.freeze([182.88, 75.73, 0.12, -2.25]),
  service_tug: Object.freeze([4791.92, 1628.18, 23.86, -1.4]),
  pirate_raider: Object.freeze([261.54, 87.5, 0.08, -0.32]),
  smuggler: Object.freeze([182.76, 54.06, -0.67, -1.28]),
  repair_drone: Object.freeze([48.63, 35.5, 0.44, -2.56]),
  distress_beacon_ship: Object.freeze([159.1, 82.8, 0.54, -12.38]),
  terran_frigate: Object.freeze([151.92, 65.92, 2.84, 5.28]),
  terran_destroyer: Object.freeze([245.63, 137.63, -4.69, 0]),
  terran_battleship: Object.freeze([622.38, 383.67, 0.27, 0]),
  terran_carrier: Object.freeze([1070.31, 433.42, -0.97, -8.4]),
  pirate_frigate: Object.freeze([175.49, 67.53, 0.94, 1.48]),
  pirate_destroyer: Object.freeze([341.75, 89.75, -0.37, -5.12]),
  // pancernik piratów: obrys rzutu modelu `pancernik-piraci` (2026-12-04); dawny sprite — [675.39, 364.79, 10.21, 0]
  pirate_battleship: Object.freeze([676, 285.5, 0, 1.75]),
  bounty_hunter: Object.freeze([253.88, 67.71, 0.45, -0.74]),
  police_cutter: Object.freeze([159.5, 66.26, 0.2, 0]),
  rescue_ship: Object.freeze([216.19, 83.07, 0, -0.2]),
  crew_shuttle: Object.freeze([63.52, 29.15, -0.1, -0.41]),
  crew_liner: Object.freeze([298.63, 88.46, 1.23, -2.29]),
  colony_liner: Object.freeze([508.65, 142.46, 0.46, -5.02])
});
