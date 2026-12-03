// src/game/craftView.js
//
// MYŚLIWCE 3D, etap E5 — gdzie maszyna na wysokości z LEŻY NA EKRANIE kamery gry (reguła `mysliwce`, „HUD i wybór”).
// Kamera ortho pochylona o `tilt` (src/render/viewRoll.js): ekran = zoom · (u, v · cos tilt − z · sin tilt),
// (u, v) = R(−roll) · (świat − kamera). Punkt (x, y, z) leży więc na ekranie tam, gdzie punkt PŁASZCZYZNY gry
//   (x, y) − d · z · tg(tilt),   d = R(roll) · (0, 1) = (−sin roll, cos roll)   („dół kadru” w osiach gry).
// `craftViewShift(cam, out)` daje przesunięcie tego punktu na jednostkę wysokości: out.kx = sin roll · tg tilt,
// out.ky = −cos roll · tg tilt, out.on — pochylenie jest (inaczej 0, 0, false: widok z góry, `?izo=0`, K — z góry,
// kamery 3D — tam kamera gry ma tilt 0). Wybór myszą porównuje kursor (punkt płaszczyzny pod nim, screenToWorld) z tym
// „widocznym punktem płaszczyzny” maszyny, a nie z jej (x, y) — klik trafia maszynę tam, gdzie ją WIDAĆ. Okręty mają
// z = 0 — bez zmian.
// Czysty moduł (bez three, DOM i `window`), bez alokacji (wynik w `out`).
import { cameraRoll, cameraTilt } from '../render/viewRoll.js';

/** Przesunięcie widocznego punktu płaszczyzny na jednostkę wysokości dla kamery `cam` → `out` { kx, ky, on }. */
export function craftViewShift(cam, out) {
  const t = cameraTilt(cam);
  if (!t) { out.kx = 0; out.ky = 0; out.on = false; return out; }
  const k = Math.tan(t);
  const r = cameraRoll(cam);
  out.kx = Math.sin(r) * k;
  out.ky = -Math.cos(r) * k;
  out.on = true;
  return out;
}

/** Widoczny punkt płaszczyzny maszyny (x, y, z) przy przesunięciu `k` (craftViewShift) → `out` { x, y }. */
export function craftApparentInto(x, y, z, k, out) {
  if (k !== null && k.on === true && z !== 0) {
    out.x = x + k.kx * z;
    out.y = y + k.ky * z;
  } else {
    out.x = x;
    out.y = y;
  }
  return out;
}
