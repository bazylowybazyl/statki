// src/game/zone/zoneViewFill.js
//
// STYK 1A ↔ 1B (SPEC § „Etapy i granice plików”): wypełnienie widoku strefy `view` dla obrazu GPU
// (`ZoneView.createViewState()` → obiekt STAŁY z tablicami typowanymi, `src/3d/sector/zoneView.js` — etap 1B) z
// kontrolera trybu (`zoneMode.js`). Co klatkę, bez alokacji; pole, którego `view` nie ma, jest pomijane (kształt
// ustala 1B). Pola: `time`, `camX`, `camY`, `zoom` (px CSS na ly), `viewW`, `viewH`, `dpr`, `ship { x, y, heading,
// speed, drive, burn, visible }`, `fleetCount`, `fleets { x, y, heading, speed, mode, visible, hunting, losses }`
// (tablice w kolejności `fleets.fleets`), `explore` (poziomy eksploracji), `nebula`, `storm`, `routeTarget`,
// `selected`, `transition { active, kind, phase, u, t, seed, cover, dirX, dirY, tint }`. Moduł czysty.

import { FLEET_MODE } from '../sector/sectorFleets.js';
import { zoneFleetVisible, zoneRouteIndex } from './zoneState.js';

const has = (o, k) => o && Object.prototype.hasOwnProperty.call(o, k);
const put = (o, k, v) => { if (has(o, k)) o[k] = v; };

export function fillZoneViewState(view, zm, W, H, dpr = 1) {
  if (!view || !zm || !zm.state) return view;
  const st = zm.state;
  const cam = zm.cam;
  const inZone = zm.mode === 'zone';
  put(view, 'time', st.clock);
  put(view, 'camX', cam.x);
  put(view, 'camY', cam.y);
  put(view, 'zoom', cam.view || cam.zoom);
  put(view, 'viewW', W);
  put(view, 'viewH', H);
  put(view, 'dpr', dpr);
  const s = view.ship;
  if (s) {
    const sh = st.ship;
    put(s, 'x', sh.x); put(s, 'y', sh.y); put(s, 'heading', sh.heading); put(s, 'speed', sh.speed);
    put(s, 'drive', sh.drive); put(s, 'burn', sh.burn ? 1 : 0); put(s, 'visible', inZone ? 1 : 0);
  }
  const fl = st.fleets.fleets;
  const F = view.fleets;
  if (F) {
    const cap = F.x ? F.x.length : 0;
    const n = Math.min(fl.length, cap);
    const sense = inZone ? st.ship.zone.sensorMul : 1;
    for (let i = 0; i < n; i++) {
      const f = fl[i];
      if (F.x) F.x[i] = f.x;
      if (F.y) F.y[i] = f.y;
      if (F.heading) F.heading[i] = f.heading;
      if (F.speed) F.speed[i] = Math.sqrt(f.vx * f.vx + f.vy * f.vy);
      if (F.mode) F.mode[i] = f.mode;
      if (F.visible) F.visible[i] = zoneFleetVisible(st, f, st.ship, sense) ? 1 : 0;
      if (F.hunting) F.hunting[i] = f.mode === FLEET_MODE.HUNT ? 1 : 0;
      if (F.losses) F.losses[i] = f.losses | 0;
    }
    put(view, 'fleetCount', n);
  }
  const ex = view.explore;
  if (ex && ex.length) {
    const lv = st.exploration.level;
    const n = Math.min(ex.length, lv.length);
    for (let i = 0; i < n; i++) ex[i] = lv[i];
  }
  put(view, 'nebula', inZone ? st.ship.zone.nebula : 0);
  put(view, 'storm', inZone ? st.ship.zone.storm : 0);
  put(view, 'routeTarget', zoneRouteIndex(st));
  put(view, 'selected', zm.map.selected);
  const T = view.transition;
  if (T) {
    const tr = zm.transitions.current;
    put(T, 'active', tr ? 1 : 0);
    put(T, 'kind', tr ? tr.kind : '');
    put(T, 'phase', tr ? tr.phase : '');
    put(T, 'u', tr ? tr.u : 0);
    put(T, 't', tr ? tr.t : 0);
    put(T, 'seed', tr ? tr.seed : 0);
    put(T, 'cover', tr ? tr.cover : 0);
    put(T, 'dirX', tr ? Number(tr.params.dirX) || 0 : 0);
    put(T, 'dirY', tr ? Number(tr.params.dirY) || 0 : 0);
    put(T, 'tint', tr ? String(tr.params.tint || '') : '');
  }
  return view;
}
