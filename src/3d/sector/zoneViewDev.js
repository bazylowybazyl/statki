// src/3d/sector/zoneViewDev.js — STEROWNIK DEV sceny strefy w prawdziwej grze (narzędzie, NIE część gry: index.html go
// nie importuje; harness ładuje go przez CDP — `await import('/src/3d/sector/zoneViewDev.js')`). Lot po strefie na
// danych modułu sektora jak w demie `dema/mapa-gwiezdna.js` (sektor z ziarna, floty z rozbiegiem 90 s, lot `stepShip`,
// mgła eksploracji, kamera lotu ze sprężyną i wyprzedzeniem) — obraz WYŁĄCZNIE przez API `ZoneView`
// (init, setActive, createViewState, frame, blit). Tryb worker: lekka strona migawki (`packer.packZonePage`) i
// `RenderWorkerHost.postFrame()` — obraz rysuje worker z bloku `zone`.
//
// window.__strefa (API jak __mapa dema — narzędzie scripts/webgpu/strefa-obraz-gra.mjs używa tych samych scen):
//   start({ seed }) → Promise; runFrames(n, fps) → stats; teleport(x, y, heading); teleportTo(id, dx, dy); setZoom(z | 'fit');
//   keys([...]); select(id | null); waitBakes(); waitShips(); stats(); stop().
// Tylko narzędzie: czyta DOM i `window` (kanwa gry, host workera) — moduły obrazu tego nie robią.
import { ZoneView } from './zoneView.js';
import {
  generateSector, createFleets, advanceFleets, stepFleets, createExploration, updateExploration, createShip, stepShip,
  zoneExitFromWorld, fleetVisibleToPlayer, turnRateAt, SECTOR_FLIGHT, FLEET_MODE, CORE_FACTIONS
} from '../../game/sector/index.js';
import { ZONE_PAGE } from '../../render/zoneFrame.js';

/** Kamera lotu jak w demie: sprężyna ω, wyprzedzenie [s] (≤ leadMax kadru), zoom z prędkości i nurtu, drżenie w burzy [px]. */
const CAMERA = Object.freeze({ omega: 2.6, lead: 2.5, leadMax: 0.22, zoomSpeed: 0.1, zoomBurn: 0.07, zoomRate: 1.2, shakePx: 2.5 });
const ZOOM_MAX = 420;
const smooth01 = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const D = {
  ready: false,
  sector: null,
  fleets: null,
  exp: null,
  ship: null,
  view: null,
  S: { t: 0, zoom: 190, zoomTarget: 190, keys: new Set(), selected: -1, frames: 0 },
  cam: { x: 0, y: 0, vx: 0, vy: 0, zoomMul: 1, init: false },
  input: { thrust: 0, turn: 0, burn: false },
  player: { x: 0, y: 0, sensorMul: 1, active: true },
  expEvents: [],
  _frameNo: 0,

  async start({ seed = 1 } = {}) {
    if (D.ready) { ZoneView.setActive(true); return D.stats(); }
    // sektor gry: ten sam co ZoneView (gdy gra już go wpięła), inaczej z ziarna
    const sector = ZoneView.sector || generateSector({ seed });
    const fleets = ZoneView.fleets || createFleets(sector);
    if (!ZoneView.sector) {
      advanceFleets(fleets, sector, 90);
      ZoneView.init(sector, fleets);
    }
    D.sector = sector;
    D.fleets = fleets;
    D.exp = createExploration(sector);
    const exit0 = zoneExitFromWorld(sector, 'sol', 5.9e6, -5.9e6);
    D.ship = createShip(exit0.x, exit0.y, exit0.heading);
    D.view = ZoneView.createViewState();
    ZoneView.setActive(true);
    D.ready = true;
    return D.stats();
  },

  stop() { ZoneView.setActive(false); },

  _readInput() {
    const k = D.S.keys;
    const inp = D.input;
    const ship = D.ship;
    inp.thrust = (k.has('KeyW') ? 1 : 0) - (k.has('KeyS') ? 1 : 0);
    inp.turn = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0);
    inp.burn = k.has('ShiftLeft') || k.has('ShiftRight');
    const ap = D.autopilot;
    if (ap && inp.thrust === 0 && inp.turn === 0) {
      const dx = ap.x - ship.x;
      const dy = ap.y - ship.y;
      let diff = Math.atan2(dy, dx) - ship.heading;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      const wMax = Math.max(0.05, turnRateAt(ship.speed));
      inp.turn = Math.max(-1, Math.min(1, (1.2 * diff - 0.45 * ship.omega) / wMax));
      inp.thrust = Math.abs(diff) < 0.8 ? 1 : 0;
    }
  },

  _step(dt) {
    const S = D.S;
    const ship = D.ship;
    D._readInput();
    stepShip(ship, D.input, dt, D.sector, S.t);
    S.t += dt;
    D.player.x = ship.x;
    D.player.y = ship.y;
    D.player.sensorMul = ship.zone.sensorMul;
    stepFleets(D.fleets, D.sector, dt, D.player);
    D.expEvents.length = 0;
    updateExploration(D.exp, D.sector, ship.x, ship.y, ship.zone.sensorMul, dt, D.expEvents);
    const lz = Math.log(S.zoom);
    S.zoom = Math.exp(lz + (Math.log(S.zoomTarget) - lz) * (1 - Math.exp(-7 * dt)));
    D._updateCamera(dt);
  },

  _viewSize() {
    const c = document.getElementById('c');
    return { w: (c && c.clientWidth) || innerWidth, h: (c && c.clientHeight) || innerHeight };
  },

  _fitZoom() {
    const B = D.sector.bounds;
    const { w, h } = D._viewSize();
    return Math.min(w / (B.x1 - B.x0 + 10), h / (B.y1 - B.y0 + 8));
  },

  _updateCamera(dt) {
    const C = CAMERA;
    const cam = D.cam;
    const ship = D.ship;
    const { w, h } = D._viewSize();
    let lx = ship.vx * C.lead;
    let ly = ship.vy * C.lead;
    const maxL = C.leadMax * Math.min(w, h) / Math.max(1, D.S.zoom);
    const ll = Math.sqrt(lx * lx + ly * ly);
    if (ll > maxL) { lx *= maxL / ll; ly *= maxL / ll; }
    const tx = ship.x + lx;
    const ty = ship.y + ly;
    if (!cam.init) {
      cam.x = tx; cam.y = ty; cam.vx = 0; cam.vy = 0; cam.init = true;
    } else if (dt > 0) {
      const wv = C.omega;
      cam.vx += (wv * wv * (tx - cam.x) - 2 * wv * cam.vx) * dt;
      cam.vy += (wv * wv * (ty - cam.y) - 2 * wv * cam.vy) * dt;
      cam.x += cam.vx * dt;
      cam.y += cam.vy * dt;
    }
    const zm = 1 - C.zoomSpeed * Math.min(1, ship.speed / SECTOR_FLIGHT.cruise) - (ship.burn ? C.zoomBurn : 0);
    cam.zoomMul += (zm - cam.zoomMul) * (1 - Math.exp(-C.zoomRate * dt));
  },

  /** Widok klatki (kształt ZoneView.createViewState) — jak `frame()` dema (kamera, drżenie w burzy, floty, eksploracja). */
  _fillView() {
    const S = D.S;
    const v = D.view;
    const cam = D.cam;
    const ship = D.ship;
    const B = D.sector.bounds;
    const fz = D._fitZoom();
    const wk = smooth01(fz * 1.0, fz * 2.6, S.zoom);
    const cxS = (B.x0 + B.x1) / 2;
    const cyS = (B.y0 + B.y1) / 2;
    const z = S.zoom * (1 + (cam.zoomMul - 1) * wk);
    const storm = ship.zone.storm;
    const sh = storm > 0.02 ? (CAMERA.shakePx * storm * wk) / z : 0;
    v.time = S.t;
    v.zoom = z;
    v.camX = cxS + (cam.x - cxS) * wk + sh * (Math.sin(S.t * 27.1) * 0.6 + Math.sin(S.t * 13.7 + 1.3) * 0.4);
    v.camY = cyS + (cam.y - cyS) * wk + sh * (Math.sin(S.t * 23.3 + 0.7) * 0.6 + Math.sin(S.t * 11.9 + 2.1) * 0.4);
    const vs = v.ship;
    vs.x = ship.x; vs.y = ship.y; vs.heading = ship.heading; vs.speed = ship.speed; vs.drive = ship.drive; vs.burn = !!ship.burn;
    vs.visible = 1;
    const vsz = D._viewSize();
    v.viewW = vsz.w;
    v.viewH = vsz.h;
    const F = D.fleets;
    const acc = F.acc || 0;
    const list = F.fleets;
    for (let i = 0; i < list.length && i < v.fleetX.length; i++) {
      const f = list[i];
      const gone = f.mode === FLEET_MODE.DOCKED || f.mode === FLEET_MODE.GONE;
      v.fleetX[i] = gone ? f.x : f.x + f.vx * acc;
      v.fleetY[i] = gone ? f.y : f.y + f.vy * acc;
      v.fleetHeading[i] = f.heading;
      v.fleetSpeed[i] = Math.sqrt(f.vx * f.vx + f.vy * f.vy);
      v.fleetMode[i] = f.mode;
      v.fleetVisible[i] = fleetVisibleToPlayer(f, D.sector, ship, ship.zone.sensorMul) ? 1 : 0;
      v.fleetChase[i] = 0;
      v.fleetLosses[i] = Number(f.losses) || 0;
      if (v.fleetFaction) v.fleetFaction[i] = CORE_FACTIONS.indexOf(f.faction);
    }
    v.explore.set(D.exp.level.subarray ? D.exp.level.subarray(0, v.explore.length) : D.exp.level);
    v.nebula = ship.zone.nebula;
    v.storm = storm;
    v.selected = S.selected;
  },

  /** Rysunek klatki: tryb off — ZoneView.frame + blit na kanwę gry; worker — lekka strona i wiadomość do workera. */
  async _draw() {
    D._fillView();
    const host = window.RenderWorkerHost;
    if (!ZoneView.proxy) {
      ZoneView.frame(D.view);
      const c = document.getElementById('c');
      if (c) ZoneView.blit(c.getContext('2d'), c.width, c.height);
      return;
    }
    if (!host || !host.packer) throw new Error('zoneViewDev: tryb worker bez RenderWorkerHost.packer');
    ZoneView.frame(D.view);
    const { w, h } = D._viewSize();
    const f = D._lightFrame || (D._lightFrame = { frameId: 0, frameDt: 0, wall: 0, wallOrigin: 0, W: 0, H: 0, dpr: 1, paused: false, lastConsumed: -1, zone: null });
    f.frameId = ++D._frameNo;
    f.frameDt = 1 / 60;
    f.wall = performance.now();
    f.W = w; f.H = h; f.dpr = window.devicePixelRatio || 1;
    f.lastConsumed = host.lastConsumed();
    const before = host.composed;
    host.packer.packZonePage(f);
    host.postFrame();
    // czekanie na złożenie bitmapy tej strony (worker rysuje z wiadomości; limit awaryjny)
    // (harness zamraża performance.now — limit liczbą prób, nie zegarem)
    for (let i = 0; i < 1250 && host.composed === before; i++) await new Promise((r) => setTimeout(r, 4));
  },

  /** n klatek z krokiem 1/fps (symulacja w każdej), rysunek ostatniej (każdy render Core3D rysuje — bez PassNode). */
  async runFrames(n = 1, fps = 60) {
    for (let i = 0; i < n; i++) D._step(1 / fps);
    await D._draw();
    D.S.frames += n;
    return D.stats();
  },

  teleport(x, y, heading = D.ship.heading) {
    const s = D.ship;
    s.x = x; s.y = y; s.vx = 0; s.vy = 0; s.heading = heading;
    if ('omega' in s) s.omega = 0;
    D.cam.init = false;
  },
  teleportTo(id, dx = 0, dy = 0, heading) {
    const s = D.sector.byId.get(id);
    D.teleport(s.x + dx, s.y + dy, heading ?? D.ship.heading);
  },
  setZoom(z) {
    const fz = D._fitZoom();
    D.S.zoom = D.S.zoomTarget = Math.max(fz, Math.min(ZOOM_MAX, z === 'fit' ? fz : z));
  },
  keys(list) { D.S.keys.clear(); for (const k of list || []) D.S.keys.add(k); },
  select(id) { D.S.selected = id == null ? -1 : D.sector.indexOf.get(id); },
  /**
   * Obraz gotowy (obrazy tła z plików albo wypieku, rozgrzewka): tryb off — `ZoneView.ready`; worker — stan wypisany przez
   * worker do dziennika (`[strefa-stats] {…}` — narzędzie czyta dziennik workera), tu tylko prośba o wpis.
   */
  async waitBakes(tries = 6000) {
    if (ZoneView.proxy) {
      window.RenderWorkerHost?.dev({ eval: 'console.log("[strefa-stats]", JSON.stringify(st.zone ? st.zone.stats() : null))' });
      return null;
    }
    for (let i = 0; i < tries && !ZoneView.ready; i++) await new Promise((r) => setTimeout(r, 10));
    return ZoneView.stats();
  },
  waitShips() { return ZoneView.image ? ZoneView.image.fleets.loading.then(() => ZoneView.image.fleets.loaded) : Promise.resolve(null); },

  stats() {
    const ship = D.ship;
    const vis = D.fleets ? D.fleets.fleets.filter((f) => fleetVisibleToPlayer(f, D.sector, ship, ship.zone.sensorMul)).length : 0;
    return {
      t: Math.round(D.S.t * 10) / 10,
      zoom: Math.round((D.view?.zoom || D.S.zoom) * 10) / 10,
      ship: ship ? { x: +ship.x.toFixed(3), y: +ship.y.toFixed(3), speed: +ship.speed.toFixed(3) } : null,
      zone: ship ? { nebula: +ship.zone.nebula.toFixed(2), storm: +ship.zone.storm.toFixed(2) } : null,
      fleetsVisible: vis,
      proxy: ZoneView.proxy,
      zoneActive: ZONE_PAGE.active,
      lightPages: ZONE_PAGE.lightPages,
      view: ZoneView.stats()
    };
  }
};

window.__strefa = D;
export default D;
