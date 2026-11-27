// src/render/blocks/zoneBlock.js — blok migawki STREFY MIĘDZYGWIEZDNEJ (SPEC wdrożenia mapy gwiezdnej, wzór
// warBackdropBlock.js). Stan strony: `ZONE_PAGE` (src/render/zoneFrame.js — wypełnia go ZoneView na stronie).
//
//   - nagłówek SEKTORA (ziarno, wersja, liczby układów i flot) — od ZoneView.init; worker buduje z niego własny sektor
//     i floty (generateSector / createFleets z ziarna) i sprawdza liczby;
//   - STAN PRZEJŚCIA (rodzaj, faza, u, t, ziarno, zakrycie i 8 liczb — ZONE_TRANSITION_FIELDS) — ZAWSZE, także w trybie `system` (efekty wylotu grają nad
//     sceną układu): `RenderWorld.zoneTransition` w workerze;
//   - WIDOK KLATKI (kamera, statek, floty, eksploracja, warunki) — tylko przy aktywnej strefie (HEAD_FLAG.ZONE).
// Rejestruje go sam SnapshotPacker (konstruktor) — strona nie woła addBlock. Czysty moduł (bez three, DOM i `window`).
import {
  ZONE_LIMITS, ZONE_PAGE, ZONE_TRANSITION_KINDS, ZONE_TRANSITION_PHASES, ZONE_TRANSITION_FIELDS, createZoneViewState
} from '../zoneFrame.js';

const HEAD = Object.freeze({
  SEED: 0, VERSION: 1, N_SYS: 2, N_FLEETS: 3, ACTIVE: 4,
  TR_KIND: 5, TR_PHASE: 6, TR_U: 7, TR_T: 8, TR_SEED: 9, TR_F: 10,   // TR_F … TR_F + 8 (ZONE_TRANSITION_FIELDS)
  TIME: 19, CAM_X: 20, CAM_Y: 21, ZOOM: 22, VIEW_W: 23, VIEW_H: 24,
  SHIP_X: 25, SHIP_Y: 26, SHIP_HEADING: 27, SHIP_SPEED: 28, SHIP_DRIVE: 29, SHIP_BURN: 30, SHIP_VIS: 31,
  NEBULA: 32, STORM: 33, ROUTE: 34, SELECTED: 35, FLEETS_PACKED: 36, SYS_PACKED: 37,
  UNIT: 38,   // jednostka ekranu strefy (view.unit — src/render/zoneScreen.js)
  STRIDE: 40
});
/** Rekord floty (f64): położenie, kurs, prędkość, tryb, widoczna, pościg, straty, frakcja (indeks CORE_FACTIONS, −1). */
const FLEET = Object.freeze({ X: 0, Y: 1, HEADING: 2, SPEED: 3, MODE: 4, VISIBLE: 5, CHASE: 6, LOSSES: 7, FACTION: 8, STRIDE: 9 });
export const ZONE_BLOCK = Object.freeze({ HEAD, FLEET });

const F64_WORDS = HEAD.STRIDE + ZONE_LIMITS.fleets * FLEET.STRIDE;
const num = (v) => (typeof v === 'number' && v === v ? v : 0);

/** Pakowanie stanu strony `z` (kształt ZONE_PAGE) do bloku `blk` ({ f64, u8 }). */
export function packZoneBlock(blk, z) {
  const F = blk.f64;
  F[HEAD.SEED] = num(z.seed); F[HEAD.VERSION] = num(z.version);
  F[HEAD.N_SYS] = num(z.systems); F[HEAD.N_FLEETS] = num(z.fleets);
  const active = !!z.active && !!z.view;
  F[HEAD.ACTIVE] = active ? 1 : 0;
  const tr = z.transition;
  const k = tr ? ZONE_TRANSITION_KINDS.indexOf(tr.kind) : 0;
  const ph = tr ? ZONE_TRANSITION_PHASES.indexOf(tr.phase) : 0;
  F[HEAD.TR_KIND] = k > 0 ? k : 0;
  F[HEAD.TR_PHASE] = ph > 0 ? ph : 0;
  F[HEAD.TR_U] = tr ? num(tr.u) : 0; F[HEAD.TR_T] = tr ? num(tr.t) : 0; F[HEAD.TR_SEED] = tr ? num(tr.seed) : 0;
  for (let i = 0; i < ZONE_TRANSITION_FIELDS.length; i++) F[HEAD.TR_F + i] = tr ? num(tr[ZONE_TRANSITION_FIELDS[i]]) : 0;
  if (!active) return;
  const v = z.view;
  F[HEAD.TIME] = num(v.time); F[HEAD.CAM_X] = num(v.camX); F[HEAD.CAM_Y] = num(v.camY); F[HEAD.ZOOM] = num(v.zoom);
  F[HEAD.VIEW_W] = num(v.viewW); F[HEAD.VIEW_H] = num(v.viewH); F[HEAD.UNIT] = num(v.unit) || 1;
  const s = v.ship;
  F[HEAD.SHIP_X] = num(s.x); F[HEAD.SHIP_Y] = num(s.y); F[HEAD.SHIP_HEADING] = num(s.heading);
  F[HEAD.SHIP_SPEED] = num(s.speed); F[HEAD.SHIP_DRIVE] = num(s.drive); F[HEAD.SHIP_BURN] = s.burn ? 1 : 0;
  F[HEAD.SHIP_VIS] = s.visible === 0 || s.visible === false ? 0 : 1;
  F[HEAD.NEBULA] = num(v.nebula); F[HEAD.STORM] = num(v.storm);
  F[HEAD.ROUTE] = Number.isFinite(v.routeTarget) ? v.routeTarget : -1;
  F[HEAD.SELECTED] = Number.isFinite(v.selected) ? v.selected : -1;
  const nf = Math.min(ZONE_LIMITS.fleets, v.fleetX ? v.fleetX.length : 0);
  F[HEAD.FLEETS_PACKED] = nf;
  for (let i = 0; i < nf; i++) {
    const o = HEAD.STRIDE + i * FLEET.STRIDE;
    F[o + FLEET.X] = v.fleetX[i]; F[o + FLEET.Y] = v.fleetY[i]; F[o + FLEET.HEADING] = v.fleetHeading[i];
    F[o + FLEET.SPEED] = v.fleetSpeed[i]; F[o + FLEET.MODE] = v.fleetMode[i]; F[o + FLEET.VISIBLE] = v.fleetVisible[i];
    F[o + FLEET.CHASE] = v.fleetChase[i]; F[o + FLEET.LOSSES] = v.fleetLosses[i];
    F[o + FLEET.FACTION] = v.fleetFaction ? v.fleetFaction[i] : -1;
  }
  const ns = Math.min(ZONE_LIMITS.systems, v.explore ? v.explore.length : 0);
  F[HEAD.SYS_PACKED] = ns;
  if (ns) blk.u8.set(ns === v.explore.length ? v.explore : v.explore.subarray(0, ns), 0);
}

/** Blok do `packer.addBlock` (faza begin) — stan z `frame.zone` albo z ZONE_PAGE strony. */
export function createZoneBlock() {
  return {
    name: 'zone', f64: F64_WORDS, u8: ZONE_LIMITS.systems, phase: 'begin',
    pack(blk, frame) { packZoneBlock(blk, (frame && frame.zone) || ZONE_PAGE); }
  };
}

/** Lustro bloku (strona renderu): sektor, aktywność, przejście i widok w kształcie createZoneViewState. */
export function createZoneMirror() {
  const view = createZoneViewState(ZONE_LIMITS.fleets, ZONE_LIMITS.systems);
  return { seed: 0, version: 0, systems: 0, fleets: 0, active: false, transition: view.transition, view };
}

/** Strona renderu: blok strony → `mirror` (createZoneMirror). Widok tylko przy aktywnej strefie. */
export function applyZoneBlock(blk, mirror) {
  const F = blk.f64;
  mirror.seed = F[HEAD.SEED]; mirror.version = F[HEAD.VERSION];
  mirror.systems = F[HEAD.N_SYS]; mirror.fleets = F[HEAD.N_FLEETS];
  mirror.active = F[HEAD.ACTIVE] === 1;
  const tr = mirror.transition;
  tr.kind = ZONE_TRANSITION_KINDS[F[HEAD.TR_KIND] | 0] || 'none';
  tr.phase = ZONE_TRANSITION_PHASES[F[HEAD.TR_PHASE] | 0] || 'none';
  tr.u = F[HEAD.TR_U]; tr.t = F[HEAD.TR_T]; tr.seed = F[HEAD.TR_SEED];
  for (let i = 0; i < ZONE_TRANSITION_FIELDS.length; i++) tr[ZONE_TRANSITION_FIELDS[i]] = F[HEAD.TR_F + i];
  if (!mirror.active) return mirror;
  const v = mirror.view;
  v.time = F[HEAD.TIME]; v.camX = F[HEAD.CAM_X]; v.camY = F[HEAD.CAM_Y]; v.zoom = F[HEAD.ZOOM];
  v.viewW = F[HEAD.VIEW_W]; v.viewH = F[HEAD.VIEW_H]; v.unit = F[HEAD.UNIT] > 0 ? F[HEAD.UNIT] : 1;
  const s = v.ship;
  s.x = F[HEAD.SHIP_X]; s.y = F[HEAD.SHIP_Y]; s.heading = F[HEAD.SHIP_HEADING]; s.speed = F[HEAD.SHIP_SPEED];
  s.drive = F[HEAD.SHIP_DRIVE]; s.burn = F[HEAD.SHIP_BURN] === 1;
  s.visible = F[HEAD.SHIP_VIS];
  v.nebula = F[HEAD.NEBULA]; v.storm = F[HEAD.STORM]; v.routeTarget = F[HEAD.ROUTE]; v.selected = F[HEAD.SELECTED];
  const nf = Math.min(ZONE_LIMITS.fleets, F[HEAD.FLEETS_PACKED] | 0);
  v.fleetCount = nf;
  for (let i = 0; i < nf; i++) {
    const o = HEAD.STRIDE + i * FLEET.STRIDE;
    v.fleetX[i] = F[o + FLEET.X]; v.fleetY[i] = F[o + FLEET.Y]; v.fleetHeading[i] = F[o + FLEET.HEADING];
    v.fleetSpeed[i] = F[o + FLEET.SPEED]; v.fleetMode[i] = F[o + FLEET.MODE]; v.fleetVisible[i] = F[o + FLEET.VISIBLE];
    v.fleetChase[i] = F[o + FLEET.CHASE]; v.fleetLosses[i] = F[o + FLEET.LOSSES];
    v.fleetFaction[i] = F[o + FLEET.FACTION];
  }
  for (let i = nf; i < ZONE_LIMITS.fleets; i++) v.fleetVisible[i] = 0;
  const ns = Math.min(ZONE_LIMITS.systems, F[HEAD.SYS_PACKED] | 0);
  v.systemCount = ns;
  if (ns) v.explore.set(blk.u8.subarray(0, ns), 0);
  return mirror;
}
