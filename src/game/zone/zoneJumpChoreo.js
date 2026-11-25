// src/game/zone/zoneJumpChoreo.js
//
// SKOK W STREFĘ — CHOREOGRAFIA po stronie gry (wylot z układu `depart` i skok z pola bitwy `disengage`): zanim błysk
// zakryje kadr, Atlas ustawia się na kurs skoku, odpala napęd i rozpędza się, a kamera odjeżdża coraz dalej — po
// błysku obraz strefy dalej odjeżdża (kamera strefy kontrolera), więc całość czyta się jako jeden odjazd od okrętu do
// mapy. Uwaga użytkownika 2026-11-25: „statki powinny się ustawić / odpalić napędy… rozpędzają się, kamera się oddala,
// aż się oddali tak mocno, że jest widoczna strefa”.
//
// Moduł czysty (bez DOM i three). Nie rusza kontrolera strefy — pisze tylko ZAMIARY drogami, które gra już ma:
//   • ROZKAZ AUTOPILOTA okrętu (`ship.command`) ze słuchacza faz (`transitions.onPhase`): `charge` — trzymanie kursu
//     skoku (`hold` z `faceAngle`; wylot: kierunek rogu, skok z pola: bieżący kurs Atlasa), `out` — dolot do punktu
//     `runway` j. przed dziobem (ciąg, dysze i dźwięk robi zwykły lot — bez warpa i hipercruise'u, więc „zwykły lot”
//     kontrolera zostaje); `hold` / przerwanie — rozkaz oddany (tylko gdy to nadal nasz).
//   • KAMERA: trzeci CZŁON PRZEJŚCIOWY log(zoom) (`camera.zoomImpulseLog`, obok kopu warpa i reżysera kadru —
//     `src/game/cameraZoom.js`), nie zoom gracza: `targetZoom` gra co klatkę ustawia na domyślny i przycina do limitu
//     kadłuba. `zoomLog(transition, dt)` woła blok kamery raz na klatkę: `charge` — lekki dojazd, `out` — odjazd do
//     `outZoom` × zoom gracza (pod limit kadłuba schodzi podłogą `zoomFloor`), wygładzone, więc przerwany skok wraca
//     do zoomu gracza bez szarpnięcia; w `hold` (świat stoi, scena → strefa) człon zeruje się od razu.

/** Nastawy: zoom w `charge` i `out` (mnożniki zoomu gracza), droga rozpędu [j. świata], promień dolotu [j.], tempo
 *  wygładzenia członu kamery [1/s]. */
export const ZONE_JUMP_CHOREO = Object.freeze({ chargeZoom: 1.12, outZoom: 0.14, runway: 600000, arrival: 2000, zoomRate: 12 });

/** Kurs skoku [rad]: kierunek z rekordu przejścia (pola płaskie `dirX`, `dirY`), a bez niego — kąt statku. */
export function zoneJumpCourse(tr, shipAngle) {
  const dx = Number(tr && tr.dirX) || 0;
  const dy = Number(tr && tr.dirY) || 0;
  if (dx * dx + dy * dy > 0.25) return Math.atan2(dy, dx);
  return Number.isFinite(shipAngle) ? shipAngle : 0;
}

const KINDS = new Set(['depart', 'disengage']);
const smooth01 = (x) => { const t = x < 0 ? 0 : x > 1 ? 1 : x; return t * t * (3 - 2 * t); };

/**
 * Człon log(zoom) kamery w chwili (rodzaj, faza, u) — czysta funkcja: `charge` 0 → ln(chargeZoom), `out`
 * ln(chargeZoom) → ln(outZoom) (wolny start, najszybciej pod koniec — tuż przed błyskiem), poza tym 0.
 */
export function zoneJumpZoomLogAt(kind, phase, u, tune = ZONE_JUMP_CHOREO) {
  if (!KINDS.has(kind)) return 0;
  const a = Math.log(tune.chargeZoom);
  if (phase === 'charge') return a * smooth01(u);
  if (phase === 'out') {
    const t = u < 0 ? 0 : u > 1 ? 1 : u;
    return a + (Math.log(tune.outZoom) - a) * t * Math.sqrt(t);
  }
  return 0;
}

/**
 * @param {{ onPhase: Function }} transitions — automat przejść kontrolera (`ZoneMode.transitions`)
 * @param {{ ship: object, setCommand: (cmd: object | null) => void, getCommand: () => object | null,
 *   approach: (x: number, y: number, arrival: number) => object, enabled?: () => boolean, tune?: object }} deps
 * @returns {{ state: object, zoomLog: (tr: object | null, dt: number) => number, zoomFloor: (base: number) => number }}
 */
export function installZoneJumpChoreo(transitions, deps) {
  const T = { ...ZONE_JUMP_CHOREO, ...(deps.tune || {}) };
  const st = { active: false, course: 0, cmd: null, phase: null, zoomLog: 0 };
  const on = () => typeof deps.enabled !== 'function' || !!deps.enabled();
  const give = (cmd) => { st.cmd = cmd; deps.setCommand(cmd); };
  const end = () => {
    if (!st.active) return;
    st.active = false;
    // rozkaz oddany tylko, gdy to nadal nasz (gracz albo gra mogli dać inny)
    if (st.cmd && deps.getCommand() === st.cmd) deps.setCommand(null);
    st.cmd = null;
  };
  transitions.onPhase((kind, phase, tr) => {
    if (!KINDS.has(kind)) return;
    st.phase = phase;
    if (phase === 'charge') {
      if (!on()) return;
      st.active = true;
      st.course = zoneJumpCourse(tr, deps.ship.angle);
      give({ type: 'hold', faceAngle: st.course, zoneJump: true });
    } else if (phase === 'out') {
      if (!st.active) return;
      const p = deps.ship.pos || deps.ship;
      give(deps.approach(p.x + Math.cos(st.course) * T.runway, p.y + Math.sin(st.course) * T.runway, T.arrival));
    } else if (phase === 'hold') {
      end();
      // świat stoi i znika spod kadru — człon kamery od razu 0 (powrót do układu nie zaczyna od odjazdu)
      st.zoomLog = 0;
    } else if (phase === 'abort' || phase === 'done' || phase === 'in') {
      end();
    }
  });
  return {
    state: st,
    /** Człon log(zoom) tej klatki (blok kamery gry, raz na klatkę renderu): cel z przejścia, wygładzony tempem `zoomRate`. */
    zoomLog(tr, dt) {
      const target = tr && on() ? zoneJumpZoomLogAt(tr.kind, tr.phase, tr.u, T) : 0;
      if (tr && tr.phase === 'hold') { st.zoomLog = 0; return 0; }
      const k = dt > 0 ? 1 - Math.exp(-T.zoomRate * dt) : 0;
      st.zoomLog += (target - st.zoomLog) * k;
      if (target === 0 && Math.abs(st.zoomLog) < 1e-4) st.zoomLog = 0;
      return st.zoomLog;
    },
    /** Podłoga zoomu na ekranie w czasie odjazdu (pod limit kadłuba): `base` — zoom gracza. */
    zoomFloor(base) {
      return base * T.outZoom * 0.9;
    }
  };
}
