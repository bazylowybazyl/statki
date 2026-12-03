// src/render/viewRoll.js
//
// OBRÓT KADRU kamery z góry (roll; 2026-10-19, user: „obracajmy kamerę na czas warpu w kierunku lotu — lepiej bawić
// się tym, co jest przed nami”; demo „Pęd”: dema/warp-ped.html). Kamera gry niesie kąt w `cam.roll` [rad]; brak albo 0
// = kadr osiami świata i wszystko liczy się dokładnie jak przed obrotem.
//
// Konwencja (osie gry, y w dół), R(φ) = [[cos φ, −sin φ], [sin φ, cos φ]]:
//   ekran = R(−roll)·(świat − kamera)·zoom      świat = kamera + R(roll)·ekran / zoom
// Kurs `θ` w górę ekranu: roll = θ + π/2; kurs w prawo: roll = θ. Kamera three: rotation.z = −roll (Core3D.syncCamera).
// Moduły, które same rzutują świat na piksele (źródła zniekształceń, maska słońca, ośrodek, gwiazdy i soczewki warpa,
// soczewka świata, culling CPU), obracają przesunięcia tym kątem, a pudła osi świata wokół kadru powiększają do pudła
// obróconego kadru (`rolledHalfExtents`). Czysty moduł (bez three i DOM) w warstwie szwu gra ↔ render — liczą z nim
// moduły renderu (przez src/3d/viewRoll.js) i strona gry (HUD, mysz, rig — obrót kadru w hipercruisie, 2026-10-23).

/** Kąt obrotu kadru kamery gry [rad] (0 — kadr osiami świata). */
export function cameraRoll(cam) {
  const r = Number(cam?.roll);
  return Number.isFinite(r) ? r : 0;
}

/** Przesunięcie w świecie (dx, dy) → osie ekranu (y w dół, bez zoomu): out = R(−roll)·(dx, dy). */
export function rollToScreen(dx, dy, roll, out = { x: 0, y: 0 }) {
  if (!roll) { out.x = dx; out.y = dy; return out; }
  const c = Math.cos(roll);
  const s = Math.sin(roll);
  out.x = c * dx + s * dy;
  out.y = -s * dx + c * dy;
  return out;
}

/** Przesunięcie w osiach ekranu (y w dół, bez zoomu) → świat: out = R(roll)·(sx, sy). */
export function rollToWorld(sx, sy, roll, out = { x: 0, y: 0 }) {
  if (!roll) { out.x = sx; out.y = sy; return out; }
  const c = Math.cos(roll);
  const s = Math.sin(roll);
  out.x = c * sx - s * sy;
  out.y = s * sx + c * sy;
  return out;
}

/**
 * Pół pudła osi świata (j. albo px) obejmującego kadr hw × hh obrócony o `roll`. `tilt` [rad] — pochylenie kamery
 * (`cameraTilt`): kadr hh na ekranie sięga w płaszczyźnie gry hh / cos(tilt) wzdłuż osi „góra ekranu”.
 */
export function rolledHalfExtents(hw, hh, roll, out = { hw: 0, hh: 0 }, tilt = 0) {
  if (tilt) hh /= Math.cos(tilt);
  if (!roll) { out.hw = hw; out.hh = hh; return out; }
  const c = Math.abs(Math.cos(roll));
  const s = Math.abs(Math.sin(roll));
  out.hw = c * hw + s * hh;
  out.hh = s * hw + c * hh;
  return out;
}

// POCHYLENIE KAMERY (prototyp rzutu „izometrycznego”, `?izo=<stopnie>`, 2026-12-01; wzór — dema/statki-3d/obraz/
// kamera.js). Kamera gry niesie kąt od pionu w `cam.tilt` [rad]; brak albo 0 = widok prosto z góry, wszystko jak
// przed pochyleniem. Rzut ortograficzny pochylony wokół poziomej osi ekranu, po obrocie kadru (roll):
//   ekran = zoom · (u, v·cos(tilt) − z·sin(tilt))      (u, v) = R(−roll)·(świat − kamera), osie gry (y w dół), z w górę
// Punkt płaszczyzny gry (z = 0) pod pikselem: v = ekranY / (zoom · cos(tilt)). Core3D dokłada to samo ścięcie do
// macierzy rzutu kamer three (głębia i światło w przestrzeni widoku zostają jak z góry).
export const CAMERA_TILT_MAX = 80 * Math.PI / 180;
// DOMYŚLNIE kamera pochylona (decyzja usera 2026-12-02: „przechodźmy na 3D izometryczny jako domyślne”) — `?izo=<stopnie>`
// zmienia kąt, `?izo=0` przywraca dawny widok prosto z góry (bazy zrzutów sprzed 2026-12-02 są z góry).
export const CAMERA_TILT_DEFAULT_DEG = 40;

/** Pochylenie kamery gry z adresu strony [rad]: bez parametru — CAMERA_TILT_DEFAULT_DEG, `?izo=0` — 0 (z góry). */
export function cameraTiltFromSearch(search) {
  const m = /[?&]izo=([0-9.]+)(?:&|$)/.exec(String(search || ''));
  const deg = m ? Number(m[1]) : CAMERA_TILT_DEFAULT_DEG;
  return Number.isFinite(deg) && deg > 0 ? Math.min(deg * Math.PI / 180, CAMERA_TILT_MAX) : 0;
}

/** Pochylenie kamery gry od pionu [rad] (0 — widok z góry). */
export function cameraTilt(cam) {
  const t = Number(cam?.tilt);
  return Number.isFinite(t) && t > 0 ? Math.min(t, CAMERA_TILT_MAX) : 0;
}

/**
 * Kierunek promienia piksela kamery gry w SCENIE (X = x gry, Y = −y gry, Z w górę): przy pochyleniu „przód” kamery
 * pochylonej (sin t · sin r, sin t · cos r, −cos t) — ten sam, co oś kwadów efektów w Core3D.syncCamera; bez pochylenia
 * (0, 0, −1). Dla modułów, które same marszują promień w kamerze ortho (plazma warpa) — oś kamery z góry jest pionowa,
 * a ścięcie siedzi tylko w macierzy rzutu.
 */
export function tiltViewDir(cam, out = { x: 0, y: 0, z: -1 }) {
  const t = cameraTilt(cam);
  if (!t) { out.x = 0; out.y = 0; out.z = -1; return out; }
  const r = cameraRoll(cam);
  const st = Math.sin(t);
  out.x = st * Math.sin(r);
  out.y = st * Math.cos(r);
  out.z = -Math.cos(t);
  return out;
}
