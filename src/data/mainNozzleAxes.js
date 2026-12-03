// src/data/mainNozzleAxes.js
//
// OSIE DYSZ MAIN modeli okrętów z Blendera (2026-12-03): wylot dzwonu (x, y) i wysokość osi z [j. modelu = j. gry,
// układ modelu gry: X dziób, Y = −y sprite'a, Z w górę], promień wylotu r. Źródło: raport eksportu sesji Blendera
// (`.tmp/blender/<model>/eksport/raport.json`, pole `silnikiMain`). Eksport kładzie oś dysz MAIN na z = 0 („uklad”:
// „z = 0 os dysz MAIN”), więc model bez wpisu ma wszystkie dysze na z = 0 (fregata, niszczyciel, pancernik). Wpis
// potrzebny tylko wtedy, gdy dysze leżą w kilku rzędach albo poza z = 0 — flagowiec: trzy u góry (z +29), cztery u
// dołu (z −29); Citadella: pięć na z +26. Nowy model z Blendera z dyszami poza z = 0 → wpis tutaj (raport eksportu, `silnikiMain`).
//
// Czyta to shipModels3DGame.js (hak NozzleAxis.mainZ, src/3d/nozzleAxis.js): marker dyszy MAIN z edytora gniazd
// dostaje wysokość najbliższej dyszy modelu w rzucie z góry — struga, wylot dzwonu i iskry wychodzą z dzwonu.

import { TRAFFIC_HULL_LAYOUTS } from './trafficHullLayouts.js';

/**
 * id modelu gry → lista [x, y, z, r] wylotów dysz MAIN. Kadłuby ruchu v2 z modelem 3D (ruch cywilny tylko w 3D,
 * 2026-12-03) — wyloty modelu ułożonego na kadłubie (src/data/trafficHullLayouts.js, scripts/kadluby-ruchu-3d.mjs);
 * wpisy jawne niżej mają pierwszeństwo.
 */
export const MAIN_NOZZLE_AXES = Object.freeze({
  ...Object.fromEntries(Object.entries(TRAFFIC_HULL_LAYOUTS).filter(([, L]) => L.axes && L.axes.length).map(([id, L]) => [id, L.axes])),
  terran_flagship: Object.freeze([
    [-793, 0, 29, 33], [-793, 84, 29, 33], [-793, -84, 29, 33],
    [-793, 42, -29, 33], [-793, -42, -29, 33], [-793, 126, -29, 33], [-793, -126, -29, 33]
  ]),
  // Citadella: pięć beczek w jednym rzędzie, oś na z +26 (raport eksportu citadella-tn, silnikiMain)
  terran_carrier: Object.freeze([
    [-537, 0, 26, 30], [-537, 62, 26, 23], [-537, -62, 26, 23], [-537, 120, 26, 21], [-537, -120, 26, 21]
  ]),
  // Megafrachtowiec TN (raport eksportu megafrachtowiec-tn × 1,285 — `uklad` narzędzia): duża dysza w osi (z +10) i cztery
  // w narożach rufy, parami jedna nad drugą (z +92 i −72). W rzucie z góry para ma to samo (x, y) — wpisy i markery
  // (trafficHulls.megafreighter.main) rozsunięte o ±2 j.: górna dalej od osi, dolna bliżej.
  megafreighter: Object.freeze([
    [-1377, 0, 10, 58],
    [-1339, 120, 92, 40], [-1339, 116, -72, 40], [-1339, -120, 92, 40], [-1339, -116, -72, 40]
  ])
});

/** Wysokość osi dysz MAIN modelu z Blendera bez wpisu (układ eksportu). */
export const MAIN_NOZZLE_AXIS_Z_GLB = 0;

/**
 * Wysokość osi dyszy z listy wylotów (`[x, y, z, r]` albo `{ x, y, z, r }`) najbliższej punktowi (mx, my) w rzucie
 * z góry, gdy leży najwyżej 3 promienie + 40 j. od niej; inaczej NaN.
 */
export function nearestNozzleAxisZ(list, mx, my) {
  if (!list || !list.length) return NaN;
  let best = NaN;
  let bd = Infinity;
  let br = 0;
  for (const n of list) {
    const x = Array.isArray(n) ? n[0] : n.x;
    const y = Array.isArray(n) ? n[1] : n.y;
    const z = Array.isArray(n) ? n[2] : n.z;
    const r = Array.isArray(n) ? n[3] : n.r;
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
    const d = (x - mx) * (x - mx) + (y - my) * (y - my);
    if (d < bd) { bd = d; best = z; br = Number(r) || 0; }
  }
  const lim = 3 * br + 40;
  return bd <= lim * lim ? best : NaN;
}
