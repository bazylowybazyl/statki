// ============================================================
// NOWA GRA — JEDNO MIEJSCE PRZELICZENIA UKŁADÓW (moduł czysty: bez three, DOM i okna).
//
// Trzy układy:
//  - FIZYKA (src/okrety-szkielet): X wschód, Y północ, Z w górę, kurs (yaw) od +X przeciwnie do zegara; liczby wokół
//    POCZĄTKU FIZYKI (małe — rama okrętu, płyty, iskry, styk). Krok 60 Hz w workerze, f64.
//  - SCENA Core3D: te same osie co fizyka (X = x gry, Y = −y gry, Z w górę), duże liczby (Słońce w (6e6, −6e6)).
//    scena = początek + fizyka (bez obrotu i skali).
//  - GRA 2D (mapa układu `buildSystemMap`, planety, ring, pas, kamera Core3D `{ x, y, zoom, tilt }`): x w prawo,
//    y W DÓŁ ekranu przy kamerze z góry; gra.x = scena.X, gra.y = −scena.Y.
// Wysokość z (nad płaszczyzną gry z = 0) jest wszędzie ta sama: fizyka.z = scena.Z (początek ma z = 0).
//
// Kamera pochylona Core3D (`tiltProjection`): punkt na wysokości z leży w kadrze z · sin(tilt) wyżej niż punkt na
// płaszczyźnie pod nim (y' = y·cos + z·sin), więc kadr za okrętem na wysokości z: środek kamery (gra) przesunięty o
// −z · tg(tilt) w y gry (kamera „wyżej” na płaszczyźnie). Funkcja `kameraNadPunktem`.
// ============================================================

/** Początek fizyki w scenie (double) — ustawia go powłoka raz przy starcie (`ustawPoczatek`). */
export function utworzUklad(x0 = 0, y0 = 0) {
  return { X: x0, Y: y0 };
}

/** Fizyka → scena Core3D (out: [X, Y, Z]). */
export function fizykaNaScene(u, x, y, z, out = [0, 0, 0]) {
  out[0] = u.X + x; out[1] = u.Y + y; out[2] = z;
  return out;
}
/** Scena Core3D → fizyka. */
export function scenaNaFizyke(u, X, Y, Z, out = [0, 0, 0]) {
  out[0] = X - u.X; out[1] = Y - u.Y; out[2] = Z;
  return out;
}
/** Fizyka → gra 2D (out: [x, y]); y gry w dół. */
export function fizykaNaGre(u, x, y, out = [0, 0]) {
  out[0] = u.X + x; out[1] = -(u.Y + y);
  return out;
}
/** Gra 2D → fizyka (z = 0 — płaszczyzna). */
export function graNaFizyke(u, gx, gy, out = [0, 0]) {
  out[0] = gx - u.X; out[1] = -gy - u.Y;
  return out;
}
/** Prędkość fizyki → gra 2D (y w dół). */
export function predkoscNaGre(vx, vy, out = [0, 0]) {
  out[0] = vx; out[1] = -vy;
  return out;
}
/** Wektor (kierunek, prędkość) gry 2D → fizyka / scena (y w górę). */
export function wektorGryNaFizyke(gx, gy, out = [0, 0]) {
  out[0] = gx; out[1] = -gy;
  return out;
}
/** Kąt kursu fizyki (yaw od +X przeciwnie do zegara) → kąt gry 2D (od +x zgodnie z zegarem, y w dół) i z powrotem. */
export function katNaGre(yaw) { return -yaw; }

const TAU = Math.PI * 2;
/** Kurs nawigacyjny [°, 0 = północ (góra kadru), zgodnie z zegarem] z kursu fizyki (yaw od +X przeciwnie do zegara). */
export function kursNawigacyjny(yaw) {
  let d = (Math.PI / 2 - yaw) * 180 / Math.PI;
  d %= 360;
  if (d < 0) d += 360;
  return d;
}
/** Yaw z macierzy obrotu ramy (wiersze R): kierunek osi +X ciała w płaszczyźnie XY. */
export function yawZMacierzy(R) {
  return Math.atan2(R[3], R[0]);
}
/** Kąt w [−π, π). */
export function zawin(a) {
  a = (a + Math.PI) % TAU;
  if (a < 0) a += TAU;
  return a - Math.PI;
}

/**
 * Środek kamery Core3D (układ GRY) tak, by punkt fizyki (x, y, z) stał w środku kadru kamery pochylonej o `tilt` [rad]
 * (przy tilt = 0 — punkt nad sobą). out: [gx, gy].
 */
export function kameraNadPunktem(u, x, y, z, tilt, out = [0, 0]) {
  fizykaNaGre(u, x, y, out);
  out[1] -= z * Math.tan(tilt || 0);
  return out;
}

/** Punkt sceny → piksel kadru kamery pochylonej (lustro `tiltProjection` Core3D; HUD i testy). out: [px, py] CSS. */
export function scenaNaEkranPochylony(cam, X, Y, Z, viewW, viewH, out = [0, 0]) {
  const t = cam.tilt || 0, c = Math.cos(t), s = Math.sin(t), z = cam.zoom || 1;
  const dx = X - cam.x, dy = Y + cam.y;
  out[0] = viewW / 2 + dx * z;
  out[1] = viewH / 2 - (dy * c + Z * s) * z;
  return out;
}
