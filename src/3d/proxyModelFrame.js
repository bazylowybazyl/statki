// src/3d/proxyModelFrame.js
//
// Modele 3D proxy statków ruchu v2 tej klatki (2026-12-03, „statki ruchu muszą mieć modele”): ShipProxyBatch3D
// (src/3d/shipProxyBatch3D.js) wypełnia listę rekordów w swojej klatce — kadłub z modelem z Blendera (rejestr
// SHIP_GLB_MODELS, src/3d/ships3d/ships/shipGlb.js) zamiast kwadu ze sprite'em — a syncShipModels3D
// (src/3d/ships3d/shipModels3DGame.js — idzie po proxy, strona i worker) rysuje je w partiach (jeden rysunek na model
// i poziom szczegółów, src/3d/ships3d/proxyModelBatch3D.js). Rekord = jedno proxy, obiekt stały na kurs (stan LOD):
// { modelId, paint ('tn' | 'pirate'), x, y, angle (świat gry), k (skala modelu), lod (−1 — bez historii), seen }.
// Moduł bez zależności — oba moduły go importują (jak proxyTurretFrame.js).
export const ProxyModelFrame = {
  list: [],
  count: 0,
  // (zoom) → rysunek partii z tej listy, gdy klatki nie rysuje syncShipModels3D (dema) — ustawia shipModels3DGame.js
  drawStandalone: null
};
