// src/game/pilotCamera.js
//
// KAMERA ZZA MASZYNY PILOTOWANEJ PRZEZ GRACZA (prototyp, 2026-12-03; reguła `kamera`, „Kamera pilota”).
// Kamera perspektywy za myśliwcem: patrzy wzdłuż wygładzonego KURSU nosa (środek kadru = kurs lotu), w pionie
// pochyla się tylko o część pochylenia nosa (`pitchK` — horyzont zostaje w kadrze, a kursor na wysokości środka
// wyrównuje lot: src/game/fighterPilot.js); oko stoi za maszyną na kierunku patrzenia i trochę nad nią. Kierunek
// patrzenia dogania nos wykładniczo (stała `follow`) — w zakręcie kamera zostaje w tyle, widać bok maszyny i to,
// w co skręca; maszyna stoi przy tym w stałym miejscu kadru (bez „pływania”). Manewry (beczka, unik) przesuwają maszynę względem kamery: kamera prowadzi punkt bez
// przesunięcia manewru i dogania je stałą `posFollow` — beczkę widać na ekranie, zamiast kręcić światem.
// Lekki przechył kadru w stronę zakrętu, odjazd i szerszy kąt z prędkością.
//
// Moduł CZYSTY: bez three, DOM i window; czas klatki z wejścia (pauza: dt = 0 — kamera stoi). Wynik w układzie
// THREE (x, −y gry, z) — tak, jak przyjmuje View3D.setLookAt. Bez alokacji w kroku.

/** Strojenie (gra: window.PilotCameraTune). */
export const PILOT_CAMERA_TUNE = {
  /** Odległość oka za maszyną = radius · backR + backBase [j.], wysokość oka nad linią nosa = radius · liftR + liftBase. */
  backR: 10,
  backBase: 60,
  liftR: 2.2,
  liftBase: 12,
  /** Doganianie kierunku nosa [1/s] i przesunięcia manewru [1/s]. */
  follow: 6.5,
  posFollow: 5,
  /** Pochylenie kamery = pochylenie nosa × pitchK (1 — kamera patrzy dokładnie wzdłuż nosa). */
  pitchK: 0.5,
  /** Odjazd kamery przy pełnej prędkości (ułamek odległości) i tempo jego wygładzenia [1/s]. */
  speedBack: 0.18,
  speedFollow: 3,
  /** Kąt widzenia w pionie [°]: podstawa + dodatek przy pełnej prędkości; sufit kąta w poziomie [°] (szerokie ekrany). */
  fovBase: 52,
  fovSpeed: 6,
  hfovMax: 112,
  /** Przechył kadru = opóźnienie kursu kamery [rad] × rollK, najwyżej rollMax [rad]. */
  rollK: 0.4,
  rollMax: 0.12,
  near: 6,
  far: 4e7,
  /** Punkt celu kamery tyle j. przed okiem (kierunek patrzenia). */
  lookAhead: 4000
};

const TWO_PI = Math.PI * 2;
const DEG = Math.PI / 180;
function wrap(a) {
  a %= TWO_PI;
  if (a > Math.PI) a -= TWO_PI;
  else if (a < -Math.PI) a += TWO_PI;
  return a;
}

export function createPilotCamera() {
  return {
    first: true,
    /** Kierunek patrzenia: kurs [rad, układ gry] i pochylenie [rad]. */
    yaw: 0,
    pitch: 0,
    /** Niedogonione przesunięcie manewru (maszyna − punkt prowadzony przez kamerę) [j., układ gry]. */
    ex: 0, ey: 0, ez: 0,
    speedK: 0,
    roll: 0,
    /** Wynik (układ THREE). */
    eye: { x: 0, y: 0, z: 0 },
    target: { x: 0, y: 0, z: 0 },
    up: { x: 0, y: 0, z: 1 },
    fov: 52,
    near: 6,
    far: 4e7,
    back: 180
  };
}

/** Następna klatka zaczyna od pozy maszyny (przejęcie sterów, zmiana maszyny). */
export function resetPilotCamera(cam) {
  cam.first = true;
  return cam;
}

/**
 * Klatka kamery. inp:
 *   dt                 — czas klatki [s] (pauza: 0),
 *   x, y, z            — poza RYSUNKU maszyny (układ gry, z interpolacją między krokami fizyki),
 *   yaw, pitch         — kurs nosa [rad, układ gry] i pochylenie nosa [rad] (kamera bierze pitch × pitchK),
 *   mvx, mvy, mvz      — prędkość przesunięcia manewru [j/s, układ gry] (bez manewru: 0),
 *   speedK             — |v| / maxSpeed (0…1),
 *   radius             — promień maszyny [j.],
 *   aspect             — szerokość / wysokość kadru.
 * Zwraca `cam` (eye, target, up, fov, near, far).
 */
export function stepPilotCamera(cam, inp, T = PILOT_CAMERA_TUNE) {
  const dt = inp.dt > 0 ? (inp.dt < 0.1 ? inp.dt : 0.1) : 0;
  const yawIn = Number(inp.yaw) || 0;
  const pitchIn = (Number(inp.pitch) || 0) * T.pitchK;
  const sk = inp.speedK > 0 ? (inp.speedK < 1 ? inp.speedK : 1) : 0;
  if (cam.first) {
    cam.first = false;
    cam.yaw = yawIn;
    cam.pitch = pitchIn;
    cam.ex = 0; cam.ey = 0; cam.ez = 0;
    cam.speedK = sk;
    cam.roll = 0;
  } else if (dt > 0) {
    const a = 1 - Math.exp(-T.follow * dt);
    cam.yaw = wrap(cam.yaw + wrap(yawIn - cam.yaw) * a);
    cam.pitch += (pitchIn - cam.pitch) * a;
    const kp = Math.exp(-T.posFollow * dt);
    cam.ex = (cam.ex + (Number(inp.mvx) || 0) * dt) * kp;
    cam.ey = (cam.ey + (Number(inp.mvy) || 0) * dt) * kp;
    cam.ez = (cam.ez + (Number(inp.mvz) || 0) * dt) * kp;
    cam.speedK += (sk - cam.speedK) * (1 - Math.exp(-T.speedFollow * dt));
    let rollWant = wrap(yawIn - cam.yaw) * T.rollK;
    if (rollWant > T.rollMax) rollWant = T.rollMax;
    else if (rollWant < -T.rollMax) rollWant = -T.rollMax;
    cam.roll += (rollWant - cam.roll) * a;
  }
  const r = inp.radius > 0 ? inp.radius : 12;
  const back = (r * T.backR + T.backBase) * (1 + T.speedBack * cam.speedK);
  const lift = r * T.liftR + T.liftBase;
  cam.back = back;
  // Kierunek patrzenia i prawa strona pilota w układzie THREE (y = −y gry; kurs gry rośnie zgodnie z ruchem wskazówek).
  const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw);
  const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
  const lx = cy * cp, ly = -sy * cp, lz = sp;
  const rx = -sy, ry = -cy;
  // Punkt prowadzony: maszyna bez niedogonionego przesunięcia manewru.
  const ax = inp.x - cam.ex;
  const ay = -(inp.y - cam.ey);
  const az = (Number(inp.z) || 0) - cam.ez;
  const e = cam.eye;
  e.x = ax - lx * back;
  e.y = ay - ly * back;
  e.z = az - lz * back + lift;
  const t = cam.target;
  t.x = e.x + lx * T.lookAhead;
  t.y = e.y + ly * T.lookAhead;
  t.z = e.z + lz * T.lookAhead;
  // Góra kadru: pion świata przechylony w stronę zakrętu (w prawo przy skręcie w prawo).
  const cr = Math.cos(cam.roll), sr = Math.sin(cam.roll);
  const u = cam.up;
  u.x = rx * sr;
  u.y = ry * sr;
  u.z = cr;
  // Kąt widzenia: pionowy z podstawy i prędkości, ograniczony sufitem kąta poziomego na szerokich ekranach.
  const aspect = inp.aspect > 0.2 ? inp.aspect : 16 / 9;
  let fov = T.fovBase + T.fovSpeed * cam.speedK;
  const fovCap = 2 * Math.atan(Math.tan(T.hfovMax * 0.5 * DEG) / aspect) / DEG;
  if (fov > fovCap) fov = fovCap;
  cam.fov = fov;
  cam.near = T.near;
  cam.far = T.far;
  return cam;
}
