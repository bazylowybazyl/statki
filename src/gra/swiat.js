// ============================================================
// NOWA GRA — START ŚWIATA NA CORE3D (Słońce, planety, ringi „Halo”, pas asteroid, niebo) i jego klatka.
//
// Kolejność z audytu `docs/nowa-gra/AUDYT-swiat-obraz-2026-12-13.md` § 2.2 (wzór `dema/warp-ped.js`):
//   Core3D.init → await ready → planety (`initPlanets3D` DOKŁADA STAŁE ŚWIATŁA SCENY — przed jakąkolwiek rozgrzewką,
//   pułapka 34 reguły `webgpu-tsl`) → ring Ziemi (`showcaseRing` do `ready`) → pas (`cienWTle`, `initGpu`) →
//   reszta (okręty) → klatka → `warmup.flush`.
// Stan dla modułów obrazu: fasada `RenderWorld` w trybie `off` czyta globale okna (`window.SUN`, `planets`, `camera`,
// `ship`, `__interpShipPose`, `OPTIONS`, `__frameNowMs`) — tak jak dema `warp-*`. Wszystkie pochodzą z JEDNEGO obiektu
// stanu renderu (`utworzStanRenderu`, pola przepisywane w miejscu); `podepnijGlobale` wiesza je na oknie raz. Źródło
// `RenderWorld.setSource` (bez globali) wymaga pól strony (rozmiar okna, DPR, adres, kanwa, magazyn) — porządek na później,
// razem z workerem renderu.
// ============================================================
import { Core3D } from '../3d/core3d.js';
import '../3d/planet3d.assets.js';
import { createBeltWorld } from '../game/beltWorld.js';
import { ustawGruboscPasa, GRUBOSC_PASA_GRY } from '../game/beltVolume.js';
import { createAsteroidBelt } from '../3d/asteroids/asteroidBelt.js';
import { SimClock } from '../game/simClock.js';
import { strefaBezSkal } from './planeta21/planetyLotu.js';

/** Budżet klatki na cień pól pasa, gdy nie liczy go osobny wątek (ms; `klatkaSwiata`). */
export const BUDZET_CIENIA_MS = 1;

/** Stan renderu nowej gry (obiekt trwały, pola przepisywane w miejscu) — nazwy pól jak gettery `RenderWorld`. */
export function utworzStanRenderu(uklad) {
  return {
    sun: uklad.SUN,
    planets: uklad.planets,
    camera: null,
    camera2: null,
    // okręt gracza dla nieba, pasa i ringu (pola jak `ship` starej gry: pos, vel, angle, w, h, dead) — układ GRY
    ship: { pos: { x: 0, y: 0 }, vel: { x: 0, y: 0 }, angle: 0, w: 600, h: 1700, dead: false, x: 0, y: 0, vx: 0, vy: 0 },
    playerPose: { x: 0, y: 0, angle: 0, rama: null },
    options: { planetQuality: 'high', spaceDust: 'off' },
    frameNowMs: 0,
    splitScreenMode: false,
    warp: null
  };
}

/**
 * Start świata. Zwraca { haloWorld, haloRings, beltWorld, belt } — kolejność i opcje jak w demie warp-ped. Ringi „Halo” mają
 * tylko planety w skali mapy, więc w układzie dużych planet `haloWorld` i `haloRings` to null, a ich kod się nie wczytuje.
 * postep(tekst) — kurtyna ładowania.
 */
export async function startSwiata(uklad, stan, { postep = () => {}, trybPasa = GRUBOSC_PASA_GRY, portK7Ziemi = true, miastoTN = false } = {}) {
  // czasy części startu (ms) — `stats().czasy` (`start.js`), liczby ładowania przy skali układu ×N
  const czasy = {};
  let tc = performance.now();
  const odcinek = (nazwa) => { const t = performance.now(); czasy[nazwa] = Math.round(t - tc); tc = t; };
  postep('planety i Słońce…');
  window.WORLD_UNITS_PER_AU = uklad.auInWorldUnits;
  window.AU_IN_WORLD_UNITS = uklad.auInWorldUnits;
  window.initPlanets3D(uklad.planets, uklad.SUN);
  odcinek('planetyMs');
  // Ring w skali mapy byłby głęboko pod gruntem Marsa w skali lotu.
  const wSkaliMapy = uklad.planets.filter(p => !p.ladowanie);
  let haloWorld = null, haloRings = null;
  if (wSkaliMapy.length) {
    postep('ring „Halo” Ziemi…');
    const [{ HaloRingWorld }, { HaloRingGame }] = await Promise.all([import('../game/haloRingWorld.js'), import('../3d/haloRing/haloRingGame.js')]);
    haloWorld = new HaloRingWorld({ planets: wSkaliMapy, portK7Ziemi });
    haloRings = new HaloRingGame({ world: haloWorld, quality: 'high', ringOptions: { earth: { k7: portK7Ziemi, miastoTN } } });
  }
  odcinek('ringSwiatMs');
  postep('pas asteroid (pole, bank skał)…');
  // Pas jako POLE 3D (reguła `pas-asteroid`, „Nowa gra: pole 3D”): wysokość skał z src/game/beltVolume.js; tryb do oceny
  // użytkownika — przełącznik w grze „Pas asteroid” (`start.js` → `trybPasa`; zmiana w biegu — `ustawGruboscPasa`).
  if (Core3D.jedenSwiat === true) ustawGruboscPasa(trybPasa);
  const beltWorld = createBeltWorld({ planets: uklad.planets, sun: uklad.SUN, auToWorld: uklad.auInWorldUnits, ...uklad.pas });
  const bezSkal = strefaBezSkal(uklad);
  if (bezSkal.length) beltWorld.setExtraExclusions('ladowanie', bezSkal);
  // Cień pól i listę ich szczytów liczy osobny wątek w czasie reszty ładowania. Kurtyna na niego nie czeka: kolumny pod
  // graczem idą pierwsze (`klatkaSwiata`), a zwykły start przy Ziemi leży poza cieniem pasa. Kolejność ma znaczenie:
  // `familyPeaks` przed `cienWTle` liczyłoby listę na stronie (~3 s).
  beltWorld.cienWTle();
  odcinek('pasCienMs');
  beltWorld.familyPeaks();
  odcinek('pasSzczytyMs');
  const belt = createAsteroidBelt({ world: beltWorld });
  odcinek('pasObrazMs');
  await Core3D.warmup.run('pas asteroid: start GPU (asteroidBelt)', () => belt.initGpu());
  odcinek('pasGpuMs');
  if (haloRings) postep(miastoTN ? 'Terra Nova · plan dzielnic i zabudowa ringu Ziemi…' : 'ring „Halo” Ziemi: budowa brył…');
  const ring = haloRings?.showcaseRing('earth');
  if (miastoTN && ring && !await ring.ready) throw ring.error || new Error('Błąd budowy Terra Novy');
  let gotowy = !ring;
  if (ring) Promise.resolve(ring.ready).then(() => { gotowy = true; }, () => { gotowy = true; });
  for (let i = 0; i < 900 && !gotowy; i++) {
    haloRings.update(0, stan.camera, { sun: uklad.SUN, ship: null, gameDt: 0, quality: 'high', splitScreen: false });
    await new Promise((ok) => requestAnimationFrame(() => ok()));
  }
  odcinek('ringBrylyMs');
  return { haloWorld, haloRings, beltWorld, belt, uklad, stan, czasy, cienGotowy: false, _fokus: [{ x: 0, y: 0 }, { x: 0, y: 0 }] };
}

/**
 * Klatka świata przed `Core3D.render()` (kolejność jak `render()` gry: planety → ring → pas).
 * cam — kamera tej klatki (obiekt dla `Core3D.syncCamera`), dtGry — czas gry (0 w pauzie), dtKlatki — czas obrazu.
 */
export function klatkaSwiata(sw, cam, dtGry, dtKlatki, nowMs) {
  const z = sw.stan, S = sw.uklad.SUN;
  SimClock.beginRender(1, 1 / 60, dtGry <= 0);
  window.updatePlanets3D(dtGry, cam);
  if (sw.haloRings) {
    sw.haloWorld.frame({ nowMs, gameDt: dtGry, frameDt: dtKlatki, ship: z.ship, sun: S });
    sw.haloRings.update(dtKlatki, cam, { sun: S, ship: z.ship, gameDt: dtGry, quality: 'high', splitScreen: false });
  }
  const f = sw._fokus;
  f[0].x = cam.x; f[0].y = cam.y; f[1].x = z.ship.pos.x; f[1].y = z.ship.pos.y;
  sw.beltWorld.frame(dtKlatki, dtGry <= 0, f);
  // cień pól w tle: wątek dostaje miejsce gracza (kolumny pod nim najpierw), bez wątku liczy ~1 ms na klatkę, także
  // w pauzie (obraz pasa odświeża słońce skał i mapę pola — `AsteroidBelt._odswiezSwiatlo`)
  if (!sw.cienGotowy) sw.cienGotowy = sw.beltWorld.dokonczCien(BUDZET_CIENIA_MS, z.ship.pos.x, z.ship.pos.y);
  sw.belt.prepareFrame(sw.beltWorld.time, sw.beltWorld.frameDt, z.ship, null, null);
}

/** Globale okna dla fasady `RenderWorld` (tryb `off`) — przed startem modułów renderu, które czytają je przy budowie. */
export function podepnijGlobale(stan) {
  window.SUN = stan.sun;
  window.planets = stan.planets;
  window.ship = stan.ship;
  window.__interpShipPose = stan.playerPose;
  window.OPTIONS = stan.options;
  window.splitScreenMode = false;
  ustawKamereGlobalna(stan, stan.camera);
}
/** Kamera tej klatki dla modułów (`RenderWorld.camera`) i zegar klatki (`RenderWorld.frameNowMs`). */
export function ustawKamereGlobalna(stan, cam, nowMs = undefined) {
  stan.camera = cam;
  window.camera = cam;
  if (Number.isFinite(nowMs)) { stan.frameNowMs = nowMs; window.__frameNowMs = nowMs; }
}
