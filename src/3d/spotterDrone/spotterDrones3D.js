// src/3d/spotterDrone/spotterDrones3D.js
//
// DRONY ZWIADOWCZE — obraz (plan czyszczenia po 2D § B: korpus 3D zamiast trójkąta na kanwie). Korpusy dronów (partia
// `SpotterDroneBodies`, jeden rysunek) i światła na billboardach `CargoLights` (drugi rysunek): kogut na kopułce
// (aktywny dron — szybki błękitny błysk HDR, pozostałe — rzadki, słaby biały), lampy pozycyjne na końcach skrzydeł
// (czerwona lewa, zielona prawa) i poświata dyszy jonowej przy ciągu. HUD drona (okrąg zasięgu, napis stanu, pasek HP)
// zostaje na kanwie (src/game/spotterDrone.js, `drawDrones`) — rysuje się przy tej samej wysokości `z` z ramki.
//
// Wejście: ramka bloku `spotter` (src/render/blocks/spotterDroneBlock.js — w workerze `applySpotterDroneBlock`, w trybie
// off ta sama ramka z gry). Kropki soczewki skoku odfiltrowuje gra.
// PRECYZJA: względem początku przy kamerze (sceneOriginNearCamera; mesh.position = początek).
// Szew: bez `window`, DOM i stanu gry.
import { Core3D as CoreRef } from '../core3d.js';
import { WARIANT_INSTANCJI } from '../rozgrzewka.js';
import { sceneOriginNearCamera } from '../sceneOrigin.js';
import { cameraRoll, cameraTilt, rolledHalfExtents } from '../viewRoll.js';
import { setCargoSun } from '../cargo/cargoLight.tsl.js';
import { CARGO_LIGHT_VIEW, CargoLights } from '../cargo/drones.tsl.js';
import { SPOTTER_LIGHT_POINTS, SpotterDroneBodies } from './spotterDrone.tsl.js';

export const SPOTTER_3D_TUNE = {
  /** Instancje bryły (drony w kadrze) i świateł (kogut, dwie lampy, dysza na drona). */
  bodies: 8,
  lights: 64,
  /** Wymiary drona [j.] (≈ dawny trójkąt kanwy: 20 × 16 j. przy zoomie 1) i najmniejsza długość obrazu [px bufora]. */
  length: 24,
  width: 20,
  height: 6,
  minLengthPx: 16,
  /** Kogut aktywnego drona: okres [s], długość błysku (ułamek okresu), moc HDR; nieaktywnego — to samo. */
  activePeriod: 0.7,
  activeOn: 0.3,
  activePower: 7.0,
  idlePeriod: 1.6,
  idleOn: 0.1,
  idlePower: 2.6,
  beaconRadius: 1.6,
  beaconMinPx: 3.0,
  /** Lampy pozycyjne (stałe, słabe): moc, promień [j.], najmniejszy promień [px]. */
  navPower: 2.2,
  navRadius: 0.9,
  navMinPx: 1.6,
  /** Dysza jonowa: moc HDR × ciąg, promień (× szerokość drona), najmniejszy promień [px]. */
  nozzlePower: 2.6,
  nozzleRadius: 0.22,
  nozzleMinPx: 2.0,
  /** Zapas kadru [j.] przy obcinaniu dronów. */
  cullPad: 600
};

const ACTIVE_BEACON = [0.22, 0.74, 0.97];
const IDLE_BEACON = [0.92, 0.96, 1.0];
const NAV_RED = [1.0, 0.13, 0.08];
const NAV_GREEN = [0.12, 1.0, 0.35];
const ION = [0.5, 0.76, 1.0];

/**
 * Poziom koguta (0…1) w chwili `time` [s] dla drona `uid` (faza z numeru) — aktywny błyska szybciej. Czysta funkcja.
 */
export function spotterBeaconLevel(time, uid, active, T = SPOTTER_3D_TUNE) {
  const period = active ? T.activePeriod : T.idlePeriod;
  const on = active ? T.activeOn : T.idleOn;
  const t = time + ((uid | 0) % 7) * 0.17;
  const ph = (t - Math.floor(t / period) * period) / period;
  return ph < on ? 1 - 0.5 * (ph / on) : 0;
}

export function createSpotterDrones3D(Core3D) {
  const T = SPOTTER_3D_TUNE;
  let ready = false;
  let bodies = null;
  let lights = null;
  const origin = { x: 0, y: 0 };
  const stats = { drones: 0, lights: 0, ms: 0 };
  const _rollHalf = { hw: 0, hh: 0 };

  function ensure() {
    if (ready || !Core3D.scene) return ready;
    bodies = new SpotterDroneBodies(Core3D.scene, T.bodies);
    lights = new CargoLights(Core3D.scene, T.lights);
    lights.mesh.name = 'DronZwiadu:swiatla';
    ready = true;
    return ready;
  }

  // Rozgrzewka (faza 'after' — dron startuje dopiero na rozkaz gracza); rysunek dopiero po jej wpisie.
  function idle() {
    if (!ready) return;
    bodies.begin(); bodies.commit();
    lights.begin(); lights.commit(null, NaN);
  }

  // Światło w punkcie jednostkowym drona p (x wzdłuż osi, y rozpiętość, z wysokość) — scena: środek (sx, sy, sz), kurs (c, s).
  function pushAt(p, sx, sy, sz, c, s, L, W, H, r, rgb, k, shape) {
    const lx = p[0] * L;
    const ly = p[1] * W;
    return lights.push(sx + c * lx - s * ly, sy + s * lx + c * ly, sz + p[2] * H, r, rgb[0] * k, rgb[1] * k, rgb[2] * k, shape);
  }

  const api = {
    stats,
    /** Rozgrzane (wpis rejestru gotowy) — wolno rysować. Bez rejestru (testy) — od razu. */
    warm: !CoreRef.warmup,
    /**
     * Klatka: `frame` — ramka bloku `spotter` (createSpotterDroneFrame), `cam` — kamera gry ({ x, y, zoom, roll, tilt }),
     * `sun` — Słońce w układzie gry (azymut światła) albo null, `time` — zegar efektów [s], `viewW` / `viewH` [px].
     */
    update(frame, cam, sun, time, viewW, viewH) {
      const t0 = performance.now();
      const n = frame ? frame.count | 0 : 0;
      stats.drones = 0; stats.lights = 0;
      if (!n || !api.warm) { idle(); stats.ms = performance.now() - t0; return; }
      if (!ensure()) return;
      sceneOriginNearCamera(origin, Core3D.activeCam1);
      const zoom = Math.max(1e-4, Number(cam?.zoom) || 1);
      const rh = rolledHalfExtents((viewW || 1920) * 0.5 / zoom + T.cullPad, (viewH || 1080) * 0.5 / zoom + T.cullPad, cameraRoll(cam), _rollHalf, cameraTilt(cam));
      const camX = Number(cam?.x) || 0;
      const camY = Number(cam?.y) || 0;
      // Słońce kadłubów (wspólne z kapsułami i dronami przeładunku — te same wartości tej klatki).
      if (sun) setCargoSun(Math.atan2(-(sun.y - camY), sun.x - camX));
      CARGO_LIGHT_VIEW.right.value.set(1, 0, 0);
      CARGO_LIGHT_VIEW.up.value.set(0, 1, 0);
      const pxPerUnit = Core3D.viewZoom ? Core3D.viewZoom(Core3D.activeCam1) : zoom;
      const ppu = Math.max(1e-4, pxPerUnit);
      // Z daleka dron nie znika: obraz najmniej `minLengthPx` (jak dawny trójkąt kanwy — najmniej 4 px boku).
      const sc = Math.max(1, T.minLengthPx / (T.length * ppu));
      const L = T.length * sc;
      const W = T.width * sc;
      const H = T.height * sc;
      const beaconR = Math.max(T.beaconRadius * sc, T.beaconMinPx / ppu);
      const navR = Math.max(T.navRadius * sc, T.navMinPx / ppu);
      const nozzleR = Math.max(T.nozzleRadius * W, T.nozzleMinPx / ppu);
      const P = SPOTTER_LIGHT_POINTS;
      bodies.begin();
      lights.begin();
      const ox = origin.x;
      const oy = origin.y;
      for (let i = 0; i < n; i++) {
        const gx = frame.x[i];
        const gy = frame.y[i];
        if (Math.abs(gx - camX) >= rh.hw || Math.abs(gy - camY) >= rh.hh) continue;
        stats.drones++;
        const sx = gx - ox;
        const sy = -gy - oy;
        const sz = frame.z[i];
        const yaw = -frame.ang[i];
        const c = Math.cos(yaw);
        const s = Math.sin(yaw);
        const active = (frame.flags[i] & 1) !== 0;
        const thrust = Math.min(1, Math.max(0, frame.thrust[i]));
        bodies.push(sx, sy, sz, yaw, L, W, H, frame.uid[i] & 1023, thrust, active ? 1 : 0);
        // Kogut na kopułce czujnika: aktywny — szybki błękitny błysk, pozostałe — rzadki, słaby biały.
        const b = spotterBeaconLevel(time, frame.uid[i], active, T);
        if (b > 0) {
          const k = (active ? T.activePower : T.idlePower) * b;
          if (pushAt(P.beacon, sx, sy, sz, c, s, L, W, H, beaconR, active ? ACTIVE_BEACON : IDLE_BEACON, k, 0)) stats.lights++;
        }
        // Lampy pozycyjne na końcach skrzydeł (stałe, słabe): czerwona lewa, zielona prawa (lewa burta = +y sceny).
        if (pushAt(P.navLeft, sx, sy, sz, c, s, L, W, H, navR, NAV_RED, T.navPower, 0)) stats.lights++;
        if (pushAt(P.navRight, sx, sy, sz, c, s, L, W, H, navR, NAV_GREEN, T.navPower, 0)) stats.lights++;
        // Poświata dyszy jonowej przy ciągu (obłok za rufą); korekty kręgu na stanowisku — sam żar dyszy na bryle.
        if (thrust > 0.2) {
          const e = T.nozzlePower * (0.25 + 0.75 * thrust);
          const back = nozzleR * 0.6;
          if (lights.push(sx + c * (P.nozzle[0] * L - back), sy + s * (P.nozzle[0] * L - back), sz, nozzleR, ION[0] * e, ION[1] * e, ION[2] * e, 1)) stats.lights++;
        }
      }
      bodies.commit();
      bodies.mesh.position.set(ox, oy, 0);
      lights.commit(null, pxPerUnit);
      lights.mesh.position.set(ox, oy, 0);
      stats.ms = performance.now() - t0;
    },

    /** Rozgrzewka (Core3D.warmup): partia dronów i jej światła. */
    warmupMeshes() {
      if (!ensure()) return [];
      return [bodies.mesh, lights.mesh];
    }
  };
  return api;
}

// Jeden obraz dronów na Core3D (strona w trybie off albo worker renderu) + rozgrzewka przy imporcie (wzór kapsuł).
let _shared = null;
export function sharedSpotterDrones3D() {
  return _shared || (_shared = createSpotterDrones3D(CoreRef));
}
if (CoreRef.warmup && typeof CoreRef.warmup.add === 'function') {
  const reg = CoreRef.warmup;
  const w = reg.add({ name: 'drony zwiadowcze', objects: () => sharedSpotterDrones3D().warmupMeshes(), phase: 'after', variant: WARIANT_INSTANCJI });
  if (w && w.promise) w.promise.then(() => { sharedSpotterDrones3D().warm = true; }); else sharedSpotterDrones3D().warm = true;
  // Kamery 3D (lot free3d, widok kamer): pierwszy widok dronów bez kompilacji w klatce.
  reg.add({ name: 'drony zwiadowcze (kamery 3D)', objects: () => sharedSpotterDrones3D().warmupMeshes(), phase: 'after', ortho: false, variant: WARIANT_INSTANCJI });
}
