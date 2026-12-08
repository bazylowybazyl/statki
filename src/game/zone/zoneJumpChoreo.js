// src/game/zone/zoneJumpChoreo.js
//
// PRZEJŚCIA STREFY — RUCH KAMERY I OKRĘTU po stronie gry. Moduł czysty (bez DOM i three); nie rusza kontrolera strefy —
// pisze tylko ZAMIARY drogami, które gra już ma.
//
// 1. PRZEKROCZENIE GRANICY UKŁADU (wylot `depart`, przylot `arrive` — decyzja użytkownika 2026-11-25: „z układu
//    wylatuje — czyli przekracza granicę — kamera się oddala i jest w układzie gwiezdnym”, „kamera się przybliża i robi
//    się układ”): JEDEN RUCH KAMERY między skalami, bez klawisza i bez rozkazów dla okrętu (leci swoim kursem).
//      • kamera UKŁADU — trzeci CZŁON PRZEJŚCIOWY log(zoom) (`camera.zoomImpulseLog` w bloku kamery gry, obok kopu warpa
//        i reżysera kadru — `src/game/cameraZoom.js`): wylot `out` — odjazd do `outZoom` × zoom gracza; przylot `in` —
//        dojazd z `outZoom` do zoomu gracza (w `hold` przylotu człon stoi już na `outZoom`: świat odsłania się daleko);
//      • kamera STREFY — człon `zoomFxLog` kontrolera (`deps.zone.zoomFxLog`, log; zoom strefy = zoom gracza ×
//        exp(człon)): wylot `in` — z bardzo bliska do zoomu lotu, przylot `out` — wjazd w gwiazdę; krzywa = `zoomMul`
//        osi czasu efektu (`src/render/zoneFxLook.js`), pisana co krok automatu, 0 przy końcu i przerwaniu. Brak pola
//        w kontrolerze = pominięte (kontroler prowadzi wtedy kamerę przejść po swojemu).
// 2. SKOK Z POLA BITWY (`disengage`, Enter — uwaga użytkownika: „statki powinny się ustawić / odpalić napędy…
//    rozpędzają się, kamera się oddala, aż … jest widoczna strefa”): ROZKAZ AUTOPILOTA Atlasa ze słuchacza faz —
//    `charge`: trzymanie kursu skoku (`hold` z `faceAngle`), `out`: dolot do punktu `runway` j. przed dziobem (ciąg,
//    dysze i dźwięk robi zwykły lot); kamera: `charge` lekki dojazd, `out` odjazd do `outZoom`. `hold` / przerwanie —
//    rozkaz oddany (tylko gdy to nadal nasz).
//
// PUŁAPKA: `camera.targetZoom` do odjazdu się nie nadaje — gra co klatkę ustawia go na domyślny i przycina do limitu
// kadłuba; człon przejściowy schodzi pod limit podłogą `zoomFloor` (`camera.zoomImpulseMin`).
import { zoneFxLook, newZoneFxLook } from '../../render/zoneFxLook.js';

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

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth01 = (x) => { const t = clamp01(x); return t * t * (3 - 2 * t); };

/**
 * Człon log(zoom) kamery UKŁADU w chwili (rodzaj, faza, u) — czysta funkcja:
 *   skok z pola: `charge` 0 → ln(chargeZoom), `out` → ln(outZoom) (najszybciej tuż przed błyskiem);
 *   wylot: `out` 0 → ln(outZoom); przylot: `hold` ln(outZoom), `in` ln(outZoom) → 0 (szybki start, miękki koniec);
 *   poza tym 0.
 */
export function zoneJumpZoomLogAt(kind, phase, u, tune = ZONE_JUMP_CHOREO) {
  const far = Math.log(tune.outZoom);
  const t = clamp01(u);
  if (kind === 'disengage') {
    const a = Math.log(tune.chargeZoom);
    if (phase === 'charge') return a * smooth01(u);
    if (phase === 'out') return a + (far - a) * t * Math.sqrt(t);
    return 0;
  }
  if (kind === 'depart') return phase === 'out' ? far * t * Math.sqrt(t) + 0 : 0;
  if (kind === 'arrive') {
    if (phase === 'hold') return far;
    if (phase === 'in') return far * (1 - t) * (1 - t) + 0;
  }
  return 0;
}

/** Człon log(zoom) kamery STREFY: `zoomMul` osi czasu efektu w fazach nad sceną strefy (wylot `hold` / `in`, przylot
 *  `out` / `hold`), poza nimi 0. */
const LOOK = newZoneFxLook();
export function zoneFxZoomLogAt(tr) {
  if (!tr) return 0;
  const zoneSide = (tr.kind === 'depart' && (tr.phase === 'hold' || tr.phase === 'in'))
    || (tr.kind === 'arrive' && (tr.phase === 'out' || tr.phase === 'hold'));
  if (!zoneSide) return 0;
  const m = zoneFxLook(tr, LOOK).zoomMul;
  return m > 0 ? Math.log(m) : 0;
}

/**
 * @param {{ onPhase: Function, step: Function, current: object | null }} transitions — automat przejść kontrolera
 * @param {{ ship: object, zone?: object, setCommand: (cmd: object | null) => void, getCommand: () => object | null,
 *   approach: (x: number, y: number, arrival: number) => object, enabled?: () => boolean, tune?: object }} deps
 *   — `zone`: kontroler strefy z polem `zoomFxLog` (gdy je ma)
 * @returns {{ state: object, zoomLog: (tr: object | null, dt: number) => number, zoomFloor: (base: number) => number }}
 */
export function installZoneJumpChoreo(transitions, deps) {
  const T = { ...ZONE_JUMP_CHOREO, ...(deps.tune || {}) };
  const st = { active: false, course: 0, cmd: null, phase: null, zoomLog: 0, zoneZoomLog: 0 };
  const on = () => typeof deps.enabled !== 'function' || !!deps.enabled();
  const give = (cmd) => { st.cmd = cmd; deps.setCommand(cmd); };
  const end = () => {
    if (!st.active) return;
    st.active = false;
    // rozkaz oddany tylko, gdy to nadal nasz (gracz albo gra mogli dać inny)
    if (st.cmd && deps.getCommand() === st.cmd) deps.setCommand(null);
    st.cmd = null;
  };
  /** Człon zoomu strefy do kontrolera (pole `zoomFxLog`; brak pola — pominięte). */
  const writeZone = () => {
    const z = deps.zone;
    const v = on() ? zoneFxZoomLogAt(transitions.current) : 0;
    st.zoneZoomLog = v;
    if (z && 'zoomFxLog' in z) z.zoomFxLog = v;
  };
  transitions.onPhase((kind, phase, tr) => {
    st.phase = phase;
    // człon strefy: od razu przy zmianie fazy (także 'done' / 'abort' — wtedy bieżącego przejścia już nie ma → 0)
    writeZone();
    if (kind !== 'disengage') return;
    if (phase === 'charge') {
      if (!on()) return;
      st.active = true;
      st.course = zoneJumpCourse(tr, deps.ship.angle);
      give({ type: 'hold', faceAngle: st.course, zoneJump: true });
    } else if (phase === 'out') {
      if (!st.active) return;
      const p = deps.ship.pos || deps.ship;
      give(deps.approach(p.x + Math.cos(st.course) * T.runway, p.y + Math.sin(st.course) * T.runway, T.arrival));
    } else if (phase === 'hold' || phase === 'abort' || phase === 'done' || phase === 'in') {
      end();
    }
  });
  // człon strefy co krok automatu (kontroler kroczy nim w każdej klatce, w układzie i w strefie) — bez zmian w kontrolerze
  if (typeof transitions.step === 'function') {
    const step = transitions.step;
    transitions.step = function zoneFxStep(dt) {
      const r = step.call(transitions, dt);
      writeZone();
      return r;
    };
  }
  return {
    state: st,
    /** Człon log(zoom) kamery układu tej klatki (blok kamery gry, raz na klatkę renderu): cel z przejścia, wygładzony
     *  tempem `zoomRate`; w `hold` świat jest zakryty — człon staje od razu na wartości fazy (wylot 0, przylot daleko). */
    zoomLog(tr, dt) {
      const target = tr && on() ? zoneJumpZoomLogAt(tr.kind, tr.phase, tr.u, T) : 0;
      if (tr && tr.phase === 'hold') { st.zoomLog = target; return target; }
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
