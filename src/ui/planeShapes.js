// src/ui/planeShapes.js
//
// KSZTAŁTY HUD-u LEŻĄCE NA PŁASZCZYŹNIE GRY (koła zasięgów, strefy, kliny, płaskie znaczniki) przy pochylonej kamerze
// (`cam.tilt`, src/render/viewRoll.js; domyślnie 40° od 2026-12-02). Rzut: ekran = zoom · (u, v·cos tilt),
// (u, v) = R(−roll)·(świat − kamera), osie gry (y w dół). Stąd:
//   • koło o promieniu r [j.] wokół punktu płaszczyzny → elipsa osiowa: półosie rPx = r·zoom i rPx·cos tilt;
//   • łuk tego koła od kąta a do b, podanych W OSIACH EKRANU PŁASZCZYZNY (kąt świata − roll, tak jak liczy go dziś HUD) →
//     łuk elipsy z tymi samymi kątami parametrycznymi (punkt φ = (rPx cos φ, rPx·cos tilt · sin φ));
//   • płaski kształt w osiach lokalnych obrócony kątem świata α → translate · scale(1, cos tilt) · rotate(α − roll).
//     Ścieżkę buduj w tym przekształceniu, obrys rób po restore — grubość linii zostaje równa.
// Bez pochylenia (tilt = 0) każda funkcja woła dokładnie dawne `ctx.arc` / `ctx.rotate` — obraz z góry bez zmian.
// Czysty moduł (bez three i DOM) — liczą z nim index.html i moduły `src/ui`, `src/game` rysujące HUD na kanwie 2D.
import { cameraRoll, cameraTilt } from '../render/viewRoll.js';

/** Skala pionowa płaszczyzny gry na ekranie (cos pochylenia; 1 — widok z góry). */
export function planeYScale(cam) {
  const t = cameraTilt(cam);
  return t ? Math.cos(t) : 1;
}

/** Dokłada do bieżącej ścieżki koło płaszczyzny o promieniu rPx (px rzutu poziomego) — elipsa przy pochyleniu. */
export function planeCirclePath(ctx, sx, sy, rPx, cam) {
  const ys = planeYScale(cam);
  if (ys === 1) ctx.arc(sx, sy, rPx, 0, Math.PI * 2);
  else ctx.ellipse(sx, sy, rPx, rPx * ys, 0, 0, Math.PI * 2);
}

/**
 * Dokłada łuk koła płaszczyzny. a0, a1 — kąty w osiach ekranu PŁASZCZYZNY (kąt świata − roll; bez obrotu kadru = kąt
 * świata), jak dla `ctx.arc` w widoku z góry.
 */
export function planeArcPath(ctx, sx, sy, rPx, cam, a0, a1, ccw = false) {
  const ys = planeYScale(cam);
  if (ys === 1) ctx.arc(sx, sy, rPx, a0, a1, ccw);
  else ctx.ellipse(sx, sy, rPx, rPx * ys, 0, a0, a1, ccw);
}

/** Punkt łuku płaszczyzny pod kątem φ (osie ekranu płaszczyzny) → piksel ekranu (out). */
export function planeArcPoint(sx, sy, rPx, cam, phi, out = { x: 0, y: 0 }) {
  out.x = sx + Math.cos(phi) * rPx;
  out.y = sy + Math.sin(phi) * rPx * planeYScale(cam);
  return out;
}

/**
 * Przekształcenie kanwy dla płaskiego kształtu leżącego na płaszczyźnie gry w punkcie ekranu (sx, sy), obróconego kątem
 * ŚWIATA `angle`. Woła translate · scale(1, cos tilt) · rotate(angle − roll); save / restore — po stronie wołającego.
 */
export function applyPlaneTransform(ctx, sx, sy, angle, cam) {
  ctx.translate(sx, sy);
  const ys = planeYScale(cam);
  if (ys !== 1) ctx.scale(1, ys);
  ctx.rotate(angle - cameraRoll(cam));
}
