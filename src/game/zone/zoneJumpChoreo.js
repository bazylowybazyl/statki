// src/game/zone/zoneJumpChoreo.js
//
// SKOK W STREFĘ — CHOREOGRAFIA po stronie gry (wylot z układu `depart` i skok z pola bitwy `disengage`): zanim błysk
// zakryje kadr, Atlas ustawia się na kurs skoku, odpala napęd i rozpędza się, a kamera odjeżdża coraz dalej — po
// błysku obraz strefy dalej odjeżdża (kamera strefy kontrolera), więc całość czyta się jako jeden odjazd od okrętu do
// mapy. Uwaga użytkownika 2026-11-25: „statki powinny się ustawić / odpalić napędy… rozpędzają się, kamera się oddala,
// aż się oddali tak mocno, że jest widoczna strefa”.
//
// Moduł czysty (bez DOM i three): słuchacz faz automatu przejść (`transitions.onPhase`) + haki gry w `deps`. Nie rusza
// kontrolera strefy — pisze tylko ZAMIARY tymi samymi drogami co gracz: rozkaz autopilota okrętu (`ship.command`:
// trzymanie kursu, potem dolot do punktu daleko przed dziobem — ciąg, dysze i dźwięk robi zwykły lot) i cel zoomu
// kamery (`camera.targetZoom` — sprężyna kamery gry). W `hold` (świat staje, scena → strefa) i przy przerwaniu oddaje
// rozkaz i zoom sprzed skoku.
//
//   charge — kurs: `hold` z `faceAngle` = kurs skoku (wylot: kierunek rogu; skok z pola: bieżący kurs Atlasa),
//            kamera lekko dojeżdża (zapowiedź);
//   out    — rozpęd: dolot do punktu `runway` j. przed dziobem, kamera odjeżdża do `outZoom` × zoom sprzed skoku
//            (nie niżej niż `camera.minZoom`);
//   hold / abort / done — sprzątanie.

/** Nastawy: zoom w `charge` i `out` (mnożniki zoomu sprzed skoku), droga rozpędu [j. świata], promień dolotu [j.]. */
export const ZONE_JUMP_CHOREO = Object.freeze({ chargeZoom: 1.12, outZoom: 0.14, runway: 600000, arrival: 2000 });

/** Kurs skoku [rad]: kierunek z rekordu przejścia (pola płaskie `dirX`, `dirY`), a bez niego — kąt statku. */
export function zoneJumpCourse(tr, shipAngle) {
  const dx = Number(tr && tr.dirX) || 0;
  const dy = Number(tr && tr.dirY) || 0;
  if (dx * dx + dy * dy > 0.25) return Math.atan2(dy, dx);
  return Number.isFinite(shipAngle) ? shipAngle : 0;
}

const KINDS = new Set(['depart', 'disengage']);

/**
 * @param {{ onPhase: Function }} transitions — automat przejść kontrolera (`ZoneMode.transitions`)
 * @param {{ ship: object, camera: object, setCommand: (cmd: object | null) => void, getCommand: () => object | null,
 *   approach: (x: number, y: number, arrival: number) => object, enabled?: () => boolean, tune?: object }} deps
 * @returns {{ state: object }} stan (narzędzia, testy)
 */
export function installZoneJumpChoreo(transitions, deps) {
  const T = { ...ZONE_JUMP_CHOREO, ...(deps.tune || {}) };
  const st = { active: false, zoom: 0, course: 0, cmd: null, phase: null };
  const clampZoom = (z) => {
    const cam = deps.camera;
    const lo = Number.isFinite(cam.minZoom) ? cam.minZoom : 0.01;
    const hi = Number.isFinite(cam.maxZoom) ? cam.maxZoom : 10;
    return Math.max(lo, Math.min(hi, z));
  };
  const give = (cmd) => { st.cmd = cmd; deps.setCommand(cmd); };
  const end = (snap) => {
    if (!st.active) return;
    st.active = false;
    // rozkaz oddany tylko, gdy to nadal nasz (gracz albo gra mogli dać inny)
    if (st.cmd && deps.getCommand() === st.cmd) deps.setCommand(null);
    st.cmd = null;
    const cam = deps.camera;
    cam.targetZoom = st.zoom;
    // `hold`: świat stoi i znika spod kadru — zoom wraca od razu, żeby powrót do układu nie zaczynał od odjazdu
    if (snap) cam.zoom = st.zoom;
  };
  transitions.onPhase((kind, phase, tr) => {
    if (!KINDS.has(kind)) return;
    st.phase = phase;
    if (phase === 'charge') {
      if (typeof deps.enabled === 'function' && !deps.enabled()) return;
      const ship = deps.ship;
      const cam = deps.camera;
      st.active = true;
      st.zoom = Number.isFinite(cam.targetZoom) ? cam.targetZoom : cam.zoom;
      st.course = zoneJumpCourse(tr, ship.angle);
      give({ type: 'hold', faceAngle: st.course, zoneJump: true });
      cam.targetZoom = clampZoom(st.zoom * T.chargeZoom);
    } else if (phase === 'out') {
      if (!st.active) return;
      const ship = deps.ship;
      const p = ship.pos || ship;
      give(deps.approach(p.x + Math.cos(st.course) * T.runway, p.y + Math.sin(st.course) * T.runway, T.arrival));
      deps.camera.targetZoom = clampZoom(st.zoom * T.outZoom);
    } else if (phase === 'hold') {
      end(true);
    } else if (phase === 'abort' || phase === 'done' || phase === 'in') {
      end(false);
    }
  });
  return { state: st };
}
