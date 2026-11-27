// src/game/zone/zoneViewFill.js
//
// STYK 1A ↔ 1B (SPEC § „Etapy i granice plików”, docs/PLAN-mapa-gwiezdna.md): wypełnianie widoku strefy `view` dla
// obrazu GPU (`ZoneView.createViewState()` → obiekt STAŁY z tablicami typowanymi, `src/3d/sector/zoneView.js` — etap 1B)
// z kontrolera trybu (`zoneMode.js`). Co klatkę, bez alokacji; pole, którego `view` nie ma, jest pomijane (kształt i typy
// tablic ustala 1B). Pola: `time`, `camX`, `camY`, `zoom` (px CSS na ly), `viewW`, `viewH` (px CSS), `ship { x, y,
// heading, speed, drive, burn, visible }` (`visible` 0 w podglądzie z układu), floty — PŁASKIE tablice na flotę w
// kolejności `fleets.fleets`: `fleetX`, `fleetY` (położenie z ekstrapolacją reszty kroku 10 Hz: x + vx · acc — floty
// ruszają się krokami 0,1 s, obraz płynnie), `fleetHeading`, `fleetSpeed`, `fleetMode`, `fleetVisible`, `fleetChase`
// (pościg), `fleetLosses`, `fleetFaction` (indeks frakcji w `CORE_FACTIONS`, −1 — bez; konwoje zmieniają frakcję z
// kursem — barwa co klatkę, `fleetFactionIndex`); `explore` (poziomy eksploracji), `nebula`, `storm` (warunki przy statku), `routeTarget`,
// `selected` (indeksy układów albo −1). Przejście NIE jest polem widoku — `ZoneView.setTransition(rec)` (klej).
// Nakładka 2D (`src/ui/zone/zoneOverlay.js`) rysuje podpisy, okręgi i linie pościgu flot z TYCH SAMYCH liczb co obraz
// klatki: z `view` wypełnionego w tej klatce, a bez niego — tym samym wzorem (`zoneFleetExtrap` / `zoneFleetDrawPos`,
// `zoneViewCamera`). Położenie z samego kroku 10 Hz (`f.x / f.y`) skacze 10 razy na sekundę względem sylwetek obrazu.
// Moduł czysty.

import { FLEET_MODE, FLEET_TICK, fleetFactionIndex } from '../sector/sectorFleets.js';
import { zoneFleetVisible, zoneRouteIndex } from './zoneState.js';

const has = (o, k) => o && Object.prototype.hasOwnProperty.call(o, k);
const put = (o, k, v) => { if (has(o, k)) o[k] = v; };

/** Reszta kroku flot 10 Hz [s] (0…FLEET_TICK) — o tyle obraz klatki przesuwa floty wzdłuż prędkości. */
export function zoneFleetExtrap(st) {
  return Math.max(0, Math.min(FLEET_TICK, Number(st?.fleets?.acc) || 0));
}
/** Położenie floty w obrazie klatki (ly): x + vx · reszta kroku — liczby `view.fleetX / fleetY`; bez alokacji. */
export function zoneFleetDrawPos(f, ext, out) {
  out.x = f.x + f.vx * ext;
  out.y = f.y + f.vy * ext;
  return out;
}
/** Kamera obrazu klatki: `out.x / out.y` (ly) i `out.z` (px CSS na ly) — liczby `view.camX / camY / zoom`. */
export function zoneViewCamera(zm, out) {
  const cam = zm.cam;
  out.x = cam.x;
  out.y = cam.y;
  out.z = cam.view || cam.zoom;
  return out;
}
const _cam = { x: 0, y: 0, z: 0 };
const _pos = { x: 0, y: 0 };

export function fillZoneViewState(view, zm, W, H) {
  if (!view || !zm || !zm.state) return view;
  const st = zm.state;
  const inZone = zm.mode === 'zone';
  put(view, 'time', st.clock);
  zoneViewCamera(zm, _cam);
  put(view, 'camX', _cam.x);
  put(view, 'camY', _cam.y);
  put(view, 'zoom', _cam.z);
  put(view, 'viewW', W);
  put(view, 'viewH', H);
  put(view, 'unit', zm.unit || 1);
  const s = view.ship;
  if (s) {
    const sh = st.ship;
    put(s, 'x', sh.x); put(s, 'y', sh.y); put(s, 'heading', sh.heading); put(s, 'speed', sh.speed);
    put(s, 'drive', sh.drive); put(s, 'burn', sh.burn ? 1 : 0); put(s, 'visible', inZone ? 1 : 0);
  }
  const fl = st.fleets.fleets;
  const ext = zoneFleetExtrap(st);
  const sense = inZone ? st.ship.zone.sensorMul : 1;
  const X = view.fleetX, Y = view.fleetY, HD = view.fleetHeading, SP = view.fleetSpeed;
  const MD = view.fleetMode, VI = view.fleetVisible, CH = view.fleetChase, LS = view.fleetLosses, FA = view.fleetFaction;
  const n = Math.min(fl.length, X ? X.length : fl.length);
  for (let i = 0; i < n; i++) {
    const f = fl[i];
    zoneFleetDrawPos(f, ext, _pos);
    if (X) X[i] = _pos.x;
    if (Y) Y[i] = _pos.y;
    if (HD) HD[i] = f.heading;
    if (SP) SP[i] = Math.sqrt(f.vx * f.vx + f.vy * f.vy);
    if (MD) MD[i] = f.mode;
    if (VI) VI[i] = zoneFleetVisible(st, f, st.ship, sense) ? 1 : 0;
    if (CH) CH[i] = f.mode === FLEET_MODE.HUNT ? 1 : 0;
    if (LS) LS[i] = f.losses | 0;
    if (FA) FA[i] = fleetFactionIndex(f);
  }
  const ex = view.explore;
  if (ex && ex.length) {
    const lv = st.exploration.level;
    const m = Math.min(ex.length, lv.length);
    for (let i = 0; i < m; i++) ex[i] = lv[i];
  }
  put(view, 'nebula', inZone ? st.ship.zone.nebula : 0);
  put(view, 'storm', inZone ? st.ship.zone.storm : 0);
  put(view, 'routeTarget', zoneRouteIndex(st));
  put(view, 'selected', zm.map.selected);
  return view;
}
