// ============================================================
// NOWA GRA — KAMERA (moduł czysty: bez three i DOM; wynik to obiekt kamery dla `Core3D.syncCamera`).
//
// Dwa tryby (decyzja użytkownika 2026-12-13: „domyślna kamera to dzisiejsza pochylona 40°, ale z prawdziwą wysokością” —
// „tak, z opcją zmiany na wolną kamerę przy alt”):
//  - 'gra'   — kamera pochylona Core3D (rzut ortho ze ścięciem `tiltProjection`, 40° od pionu, północ u góry). Środek
//              kadru za okrętem gracza NA JEGO WYSOKOŚCI (`kameraNadPunktem` — przesunięcie o −z·tg), wyprzedzenie lotu
//              z rigu gry (`stepCameraRig`, `src/game/cameraRig.js`), zoom kółkiem (sprężyna w log(zoom), raz na klatkę).
//  - 'wolna' — perspektywa Core3D (`mode: 'free3d'`) krążąca wokół okrętu gracza jak tryb „swobodna” dema szkieletu:
//              PPM — obrót (azymut, pochylenie 0–88° od pionu), ŚPM / Shift + PPM — przesuw, kółko — przybliżenie.
//              Wejście w tryb zaczyna od tego samego kąta i skali co kamera pochylona (odległość z zoomu i FOV).
// Przełącznik: Alt (powłoka, `src/gra/wejscie.js`); docelowo Alt = tryb dowodzenia (plan § 4).
// ============================================================
import { createCameraRig, stepCameraRig } from '../game/cameraRig.js';
import { kameraNadPunktem } from './uklad.js';

const DEG = Math.PI / 180;

export const KAMERA_GRY = Object.freeze({
  tiltDeg: 40,             // kąt kamery pochylonej od pionu (CAMERA_TILT_DEFAULT_DEG gry)
  zoomMin: 0.02, zoomMax: 3, // px CSS na j. świata
  kadrStartu: 4800,        // j. świata na wysokość kadru przy starcie (zoom = wysokość okna / kadr)
  zoomOmega: 10,           // 1/s — sprężyna log(zoom)
  kolko: 0.0012,           // mnożnik zoomu na px kółka: zoom · e^(−Δ · kolko)
  fov: 50,                 // ° — FOV wolnej kamery
  katWolnej: 40,           // ° od pionu przy wejściu w wolną kamerę
  wolnaTau: 0.09,          // s — wygładzanie obrotu i przesuwu wolnej kamery
  maxSpeed: 700            // j/s — v_max do wyprzedzenia riga (Atlas w zwykłym locie)
});

export function utworzKamere(viewW = 1600, viewH = 900) {
  const zoom = viewH / KAMERA_GRY.kadrStartu;
  return {
    tryb: 'gra',
    zoom, zoomCel: zoom,
    rig: createCameraRig(),
    // wolna: azymut (° wokół Z, 0 — patrzy na północ), kąt od pionu, przesunięcie celu (fizyka), wartości docelowe
    az: 0, azCel: 0, kat: KAMERA_GRY.katWolnej, katCel: KAMERA_GRY.katWolnej,
    przes: [0, 0, 0], przesCel: [0, 0, 0],
    viewW, viewH,
    // wyjście dla Core3D: kamera gry (obiekt trwały — moduły czytają go przez RenderWorld.camera)
    cam: { x: 0, y: 0, zoom, roll: 0, tilt: KAMERA_GRY.tiltDeg * DEG, targetZoom: zoom, mode: 'ship' },
    free: { mode: 'free3d', position: { x: 0, y: 0, z: 0 }, quaternion: { x: 0, y: 0, z: 0, w: 1 }, fov: KAMERA_GRY.fov, near: 1, far: 2e6, x: 0, y: 0, zoom },
    // baza wolnej kamery (świat sceny): prawo, góra, przód — także promienie strzału
    baza: { prawo: [1, 0, 0], gora: [0, 1, 0], przod: [0, 0, -1] },
    _g: [0, 0]
  };
}

export function ustawOkno(k, w, h) { k.viewW = Math.max(1, w); k.viewH = Math.max(1, h); }

/** Przełącznik trybu ('gra' ↔ 'wolna'); wolna startuje z kąta kamery pochylonej i jej skali. */
export function przelaczTryb(k, tryb = k.tryb === 'gra' ? 'wolna' : 'gra') {
  if (tryb === k.tryb) return k.tryb;
  k.tryb = tryb;
  if (tryb === 'wolna') {
    k.az = k.azCel = 0;
    k.kat = k.katCel = KAMERA_GRY.katWolnej;
    k.przes.fill(0); k.przesCel.fill(0);
  }
  return k.tryb;
}

/** Kółko myszy: Δ w px (deltaY). */
export function kolko(k, deltaY) {
  const z = k.zoomCel * Math.exp(-deltaY * KAMERA_GRY.kolko);
  k.zoomCel = Math.min(KAMERA_GRY.zoomMax, Math.max(KAMERA_GRY.zoomMin, z));
  k.cam.targetZoom = k.zoomCel;
}
/** Wolna kamera: obrót przeciągnięciem (px). */
export function obroc(k, dx, dy) {
  k.azCel -= dx * 0.25;
  k.katCel = Math.min(88, Math.max(0, k.katCel - dy * 0.25));
}
/** Wolna kamera: przesuw przeciągnięciem (px) w płaszczyźnie kadru. */
export function przesun(k, dx, dy) {
  bazaWolnej(k.az, k.kat, k.baza);
  const s = 1 / Math.max(1e-6, k.zoom), a = -dx * s, c = dy * s, b = k.baza;
  for (let q = 0; q < 3; q++) k.przesCel[q] += b.prawo[q] * a + b.gora[q] * c;
}

/** Baza kamery o azymucie `az` i kącie od pionu `kat` [°] (jak `dema/statki-szkielet/obraz/kamera.js`). */
export function bazaWolnej(az, kat, out) {
  const k = kat * DEG, a = az * DEG, s = Math.sin(k), c = Math.cos(k), ca = Math.cos(a), sa = Math.sin(a);
  out.prawo[0] = ca; out.prawo[1] = sa; out.prawo[2] = 0;
  out.gora[0] = -sa * c; out.gora[1] = ca * c; out.gora[2] = s;
  out.przod[0] = -sa * s; out.przod[1] = ca * s; out.przod[2] = -c;
  return out;
}

/** Kwaternion z bazy kamery three (oś X = prawo, Y = góra, Z = −przód). */
export function kwaternionBazy(b, out) {
  const m00 = b.prawo[0], m10 = b.prawo[1], m20 = b.prawo[2];
  const m01 = b.gora[0], m11 = b.gora[1], m21 = b.gora[2];
  const m02 = -b.przod[0], m12 = -b.przod[1], m22 = -b.przod[2];
  const tr = m00 + m11 + m22;
  if (tr > 0) {
    const s = 0.5 / Math.sqrt(tr + 1);
    out.w = 0.25 / s; out.x = (m21 - m12) * s; out.y = (m02 - m20) * s; out.z = (m10 - m01) * s;
  } else if (m00 > m11 && m00 > m22) {
    const s = 2 * Math.sqrt(1 + m00 - m11 - m22);
    out.w = (m21 - m12) / s; out.x = 0.25 * s; out.y = (m01 + m10) / s; out.z = (m02 + m20) / s;
  } else if (m11 > m22) {
    const s = 2 * Math.sqrt(1 + m11 - m00 - m22);
    out.w = (m02 - m20) / s; out.x = (m01 + m10) / s; out.y = 0.25 * s; out.z = (m12 + m21) / s;
  } else {
    const s = 2 * Math.sqrt(1 + m22 - m00 - m11);
    out.w = (m10 - m01) / s; out.x = (m02 + m20) / s; out.y = (m12 + m21) / s; out.z = 0.25 * s;
  }
  return out;
}

/** Odległość wolnej kamery od celu przy zoomie `zoom` [px/j.] i wysokości okna `viewH` (ta sama skala co kadr pochylony). */
export function odlegloscWolnej(zoom, viewH, fovDeg = KAMERA_GRY.fov) {
  return viewH / (2 * Math.max(1e-6, zoom) * Math.tan(fovDeg * DEG / 2));
}

/**
 * Krok kamery raz na klatkę obrazu. we = { dt, u (układ), poza: [x, y, z] fizyki (poza renderu gracza),
 * v: [vx, vy] fizyki (prędkość gracza) }. Zwraca obiekt kamery dla `Core3D.syncCamera`.
 */
export function krokKamery(k, we) {
  const dt = Math.max(0, we.dt || 0), T = KAMERA_GRY;
  // zoom: sprężyna w log(zoom), niezależna od FPS
  const kz = 1 - Math.exp(-dt * T.zoomOmega);
  k.zoom = Math.exp(Math.log(k.zoom) + (Math.log(k.zoomCel) - Math.log(k.zoom)) * (dt > 0 ? kz : 1));
  if (Math.abs(k.zoom / k.zoomCel - 1) < 1e-4) k.zoom = k.zoomCel;
  const p = we.poza, u = we.u;
  if (k.tryb === 'gra') {
    const tilt = T.tiltDeg * DEG;
    // wyprzedzenie lotu (rig gry): prędkość w osiach gry (y w dół), wynik w px ekranu
    const vx = we.v ? we.v[0] : 0, vy = we.v ? -we.v[1] : 0;
    stepCameraRig(k.rig, { dt, viewW: k.viewW, viewH: k.viewH, mouseX: k.viewW / 2, mouseY: k.viewH / 2, lookEnabled: false,
      velX: vx, velY: vy, maxSpeed: T.maxSpeed, mode: 'never', holdDt: dt });
    kameraNadPunktem(u, p[0], p[1], p[2], tilt, k._g);
    const c = k.cam;
    c.x = k._g[0] + k.rig.offsetX / k.zoom;
    c.y = k._g[1] + k.rig.offsetY / (k.zoom * Math.cos(tilt));
    c.zoom = k.zoom; c.tilt = tilt; c.roll = 0;
    return c;
  }
  // wolna: wygładzenie kąta i przesuwu, kamera na sferze wokół okrętu
  const kw = dt > 0 ? 1 - Math.exp(-dt / T.wolnaTau) : 1;
  k.az += (k.azCel - k.az) * kw; k.kat += (k.katCel - k.kat) * kw;
  for (let q = 0; q < 3; q++) k.przes[q] += (k.przesCel[q] - k.przes[q]) * kw;
  const b = bazaWolnej(k.az, k.kat, k.baza);
  const d = odlegloscWolnej(k.zoom, k.viewH);
  const tx = u.X + p[0] + k.przes[0], ty = u.Y + p[1] + k.przes[1], tz = p[2] + k.przes[2];
  const f = k.free;
  f.position.x = tx - b.przod[0] * d; f.position.y = ty - b.przod[1] * d; f.position.z = tz - b.przod[2] * d;
  kwaternionBazy(b, f.quaternion);
  f.fov = T.fov;
  // near / far: okręt w kilku tys. j., planety i Słońce do ~1,5 mln j. (głębia 24-bit: krok przy okręcie ~d² / (near · 2²⁴))
  f.near = Math.max(2, d * 0.04);
  f.far = 3e6;
  // pola kamery „płaskiej” dla modułów, które czytają środek i zoom (niebo, pas, ring) — punkt celu w układzie gry
  f.x = tx; f.y = -ty; f.zoom = k.zoom;
  return f;
}

/**
 * Promień przez piksel (px, py CSS) w scenie: { o: [X, Y, Z], d: [dx, dy, dz] } — wolna kamera (perspektywa)
 * albo pochylona (ortho ze ścięciem: promień wzdłuż (0, sin, −cos) z punktu płaszczyzny ekranu). Lustro rzutu Core3D.
 */
export function promienEkranu(k, px, py, out = { o: [0, 0, 0], d: [0, 0, 0] }) {
  const nx = px - k.viewW / 2, ny = k.viewH / 2 - py;
  if (k.tryb === 'wolna') {
    const b = k.baza, f = k.free, t = Math.tan(f.fov * DEG / 2), fy = (ny / (k.viewH / 2)) * t, fx = (nx / (k.viewH / 2)) * t;
    const dx = b.przod[0] + b.prawo[0] * fx + b.gora[0] * fy, dy = b.przod[1] + b.prawo[1] * fx + b.gora[1] * fy, dz = b.przod[2] + b.prawo[2] * fx + b.gora[2] * fy;
    const l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
    out.o[0] = f.position.x; out.o[1] = f.position.y; out.o[2] = f.position.z;
    out.d[0] = dx / l; out.d[1] = dy / l; out.d[2] = dz / l;
    return out;
  }
  // pochylona: punkt płaszczyzny z = 0 pod pikselem, potem cofnięcie wzdłuż promienia do z = H
  const c = k.cam, t = c.tilt, ct = Math.cos(t), st = Math.sin(t), z = c.zoom;
  const X = c.x + nx / z, Y = -c.y + (ny / z) / ct;
  const H = 8000;
  // promień: kierunek patrzenia (0, sin, −cos) — punkt na wysokości H nad (X, Y − H·tg)
  out.o[0] = X; out.o[1] = Y - H * st / ct; out.o[2] = H;
  out.d[0] = 0; out.d[1] = st; out.d[2] = -ct;
  return out;
}
