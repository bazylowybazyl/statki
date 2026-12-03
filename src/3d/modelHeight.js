// src/3d/modelHeight.js
//
// WYSOKOŚĆ OBRAZU PRZY KADŁUBIE (audyt efektów pod kamerą pochyloną 2026-12-03, etap 2 —
// docs/AUDYT-efekty-kamera-pochylona-2026-12-03.md). Okręty rysują się modelami 3D z prawdziwą wysokością (pokład
// pancernika ~30 j., flagowca ~88 j.), a efekty przy kadłubie (trafienia, odłamki, łuki ran, start rakiet, obudowa rdzenia)
// liczą punkt z płaszczyzny gry. Przy kamerze pochylonej punkt na wysokości z leży w kadrze 0,64·z wyżej, więc efekt
// potrzebuje wysokości modelu w swoim punkcie. Rejestr bez zależności: moduł modeli 3D (ships3d/shipModels3DGame.js)
// wpisuje funkcje i flagę klatki, efekty pytają tutaj — bez importu modułu modeli (strona i worker renderu tak samo).
//
// `active` — obraz z wysokością w tej klatce (kamera gry pochylona albo kamery 3D); z góry fałsz — wszystkie pytania
// dają 0, więc obraz i głębia z góry są bit w bit jak dawniej.

export const ModelHeight = {
  /** Obraz z wysokością w tej klatce (pisze syncShipModels3D). */
  active: false,
  /** (encja, x, y gry) → góra modelu (pokład) w punkcie, z świata; bez modelu — 0. Wpisuje moduł modeli. */
  topFn: null,
  /** (encja, x, y gry) → wylot lufy najbliższej wieży 3D, z świata. Wpisuje moduł modeli. */
  muzzleFn: null
};

/** Góra modelu encji w punkcie (x, y gry) — tylko w obrazie z wysokością, inaczej 0. */
export function modelTopAt(entity, x, y) {
  if (!ModelHeight.active || !entity || ModelHeight.topFn === null) return 0;
  const z = ModelHeight.topFn(entity, x, y);
  return z > 0 ? z : 0;
}

/** Wylot lufy wieży encji najbliższej punktowi (x, y gry) — tylko w obrazie z wysokością, inaczej 0. */
export function modelMuzzleAt(entity, x, y) {
  if (!ModelHeight.active || !entity || ModelHeight.muzzleFn === null) return 0;
  const z = ModelHeight.muzzleFn(entity, x, y);
  return z > 0 ? z : 0;
}
