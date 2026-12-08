// src/game/zone/zoneTransitions.js
//
// PRZEJŚCIA STREFY (SPEC § „Haki przejść (API)”, docs/PLAN-mapa-gwiezdna.md) — czysty automat faz:
//
//   transition = { kind, phase, u, t, seed, params, cover }
//   kind:   'depart' | 'arrive' | 'intercept' | 'disengage' | 'mapOpen' | 'mapClose'
//   phase:  'charge' → 'out' → 'hold' → 'in' → 'settle'      // u = 0…1 w fazie, t = sekundy od startu
//
// Efekt przejścia = wpis rejestru `ZoneTransitionFx.register(kind, { durations: { charge, out, in, settle }, minHold,
// cover? })`. Bez wpisu każdy rodzaj ma efekt domyślny `fade`: `out` 0,35 s do czerni, `in` 0,35 s, reszta 0. ZAKRYCIE
// `cover` (0…1) liczy automat krzywą domyślną (out: u, hold: 1, in: 1 − u) albo funkcja `cover(phase, u, tr)` wpisu.
// Gra przełącza scenę, zamraża, teleportuje, zapisuje i przeładowuje TYLKO w `hold` (cover = 1); `hold` trwa, aż gra
// zwolni go `release()`, nie krócej niż `minHold`. Sterowanie zablokowane od `charge` do początku `settle` (`locked`).
// Słuchacze faz: `onPhase(kind, phase, tr)` (dźwięk, kamera, klej gry) — także 'done' po końcu `settle`.
// Przeładowanie strony w `hold`: rekord `{ kind, seed, params }` (sessionStorage `hullfall.przejscie`, adres
// `przejscie=<kind>`), nowa strona zaczyna od `hold` (`start(kind, { from: 'hold' })`).
// Moduł czysty (bez DOM): strona, testy node, a stan przejścia idzie do obrazu (`view.transition`).

export const ZONE_PHASES = Object.freeze(['charge', 'out', 'hold', 'in', 'settle']);
export const ZONE_TRANSITION_KINDS = Object.freeze(['depart', 'arrive', 'intercept', 'disengage', 'mapOpen', 'mapClose']);
export const TRANSITION_SESSION_KEY = 'hullfall.przejscie';

/** Efekt domyślny `fade` (SPEC): zaciemnienie 0,35 s, rozjaśnienie 0,35 s, `hold` co najmniej 0,1 s. */
export const FADE_FX = Object.freeze({
  name: 'fade',
  durations: Object.freeze({ charge: 0, out: 0.35, in: 0.35, settle: 0 }),
  minHold: 0.1
});

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

/** Krzywa zakrycia domyślna: charge 0, out u, hold 1, in 1 − u, settle 0. */
export function defaultCover(phase, u) {
  if (phase === 'out') return clamp01(u);
  if (phase === 'hold') return 1;
  if (phase === 'in') return 1 - clamp01(u);
  return 0;
}

function normalizeSpec(spec) {
  const d = spec?.durations || {};
  const num = (v, def) => (Number.isFinite(Number(v)) && Number(v) >= 0 ? Number(v) : def);
  return Object.freeze({
    name: String(spec?.name || 'fx'),
    durations: Object.freeze({
      charge: num(d.charge, 0), out: num(d.out, FADE_FX.durations.out), in: num(d.in, FADE_FX.durations.in), settle: num(d.settle, 0)
    }),
    minHold: num(spec?.minHold, FADE_FX.minHold),
    cover: typeof spec?.cover === 'function' ? spec.cover : null
  });
}

/** Rejestr efektów przejść (rodzaj → wpis). Bez wpisu — `fade`. */
export function createTransitionFx() {
  const map = new Map();
  return {
    register(kind, spec) {
      if (!ZONE_TRANSITION_KINDS.includes(kind)) throw new Error(`[przejścia] nieznany rodzaj: ${kind}`);
      map.set(kind, normalizeSpec(spec));
      return map.get(kind);
    },
    unregister(kind) { map.delete(kind); },
    get(kind) { return map.get(kind) || FADE_FX; },
    has(kind) { return map.has(kind); }
  };
}

/** Rejestr wspólny strony (etap 3 podmienia wpisy). */
export const ZoneTransitionFx = createTransitionFx();

/**
 * Automat przejść. `opts.fx` — rejestr (domyślnie wspólny), `opts.onPhase(kind, phase, tr)` — słuchacz (też
 * `m.onPhase(fn)`). Jedno przejście naraz.
 */
export function createZoneTransitions(opts = {}) {
  const fx = opts.fx || ZoneTransitionFx;
  const listeners = [];
  if (typeof opts.onPhase === 'function') listeners.push(opts.onPhase);
  const m = {
    /** Bieżące przejście (obiekt stały w czasie przejścia) albo null. */
    current: null,
    /** Ostatnio zakończone (narzędzia). */
    last: null,
    onPhase(fn) { if (typeof fn === 'function') listeners.push(fn); return m; },

    get active() { return !!m.current; },
    /** Sterowanie zablokowane: od `charge` do początku `settle`. */
    get locked() { const c = m.current; return !!c && c.phase !== 'settle'; },
    get cover() { return m.current ? m.current.cover : 0; },
    get phase() { return m.current ? m.current.phase : null; },
    get kind() { return m.current ? m.current.kind : null; },

    /**
     * Start przejścia. `o.seed`, `o.params` (dirX, dirY, tint, reload, targetName…), `o.from` — faza startu
     * ('hold' — wznowienie po przeładowaniu strony). Trwające przejście → false.
     */
    start(kind, o = {}) {
      if (m.current) return false;
      if (!ZONE_TRANSITION_KINDS.includes(kind)) throw new Error(`[przejścia] nieznany rodzaj: ${kind}`);
      const spec = fx.get(kind);
      const from = ZONE_PHASES.includes(o.from) ? o.from : 'charge';
      m.current = {
        kind,
        phase: from,
        u: 0,
        t: 0,
        phaseT: 0,
        seed: (Number(o.seed) >>> 0) || 0,
        params: o.params && typeof o.params === 'object' ? { ...o.params } : {},
        cover: 0,
        released: false,
        resumed: from !== 'charge',
        fx: spec.name,
        /** 1 — wpis efektu z własną krzywą zakrycia (efekty etapu 3; nakładka bierze wtedy krycie HUD-u z osi czasu
         *  efektu), 0 — `fade` domyślny (`?przejscia=fade`, bez wpisu). */
        fxCurve: spec.cover ? 1 : 0,
        durations: spec.durations,
        minHold: spec.minHold,
        _cover: spec.cover,
        // pola PŁASKIE dla obrazu (`ZoneView.setTransition(rec)` — SPEC § „Haki przejść”): liczone raz na starcie
        dirX: 0, dirY: 0, tintR: 1, tintG: 1, tintB: 1, reload: 0, p6: 0, p7: 0
      };
      flattenParams(m.current);
      updateCover(m.current);
      emit(m.current, from);
      // fazy zerowe od razu (fade: charge 0 → out)
      advanceZero(m.current);
      return true;
    },

    /** Gra skończyła pracę w `hold` (scena przełączona, teleport, zapis) — `in` po `minHold`. */
    release() {
      if (m.current) m.current.released = true;
    },

    /** Krok o `dt` [s] czasu rzeczywistego. */
    step(dt) {
      const c = m.current;
      if (!c || !(dt > 0)) return;
      c.t += dt;
      c.phaseT += dt;
      let guard = 0;
      while (m.current === c && guard++ < 8) {
        if (c.phase === 'hold') {
          c.u = 1;
          // `in` od zera — czas czekania w `hold` (praca gry, przeładowanie) nie skraca rozjaśnienia
          if (c.released && c.phaseT >= c.minHold) { enter(c, 'in', 0); continue; }
          break;
        }
        const dur = c.durations[c.phase];
        if (c.phaseT >= dur) {
          const over = c.phaseT - dur;
          const next = nextPhase(c.phase);
          if (!next) { finish(c); return; }
          enter(c, next, next === 'hold' ? 0 : over);
          continue;
        }
        c.u = dur > 0 ? c.phaseT / dur : 1;
        break;
      }
      if (m.current === c) updateCover(c);
    },

    /** Przerwanie (np. blokada wylotu w `charge`) — bez faz dalej; słuchacze dostają 'abort'. */
    abort() {
      const c = m.current;
      if (!c) return;
      m.current = null;
      m.last = c;
      emit(c, 'abort');
    }
  };

  function emit(c, phase) {
    for (const fn of listeners) {
      try { fn(c.kind, phase, c); } catch (err) { if (typeof console !== 'undefined') console.error('[przejścia] słuchacz fazy:', err); }
    }
  }

  function enter(c, phase, carry = 0) {
    c.phase = phase;
    c.phaseT = Math.max(0, carry);
    c.u = 0;
    updateCover(c);
    emit(c, phase);
  }

  function advanceZero(c) {
    let guard = 0;
    while (m.current === c && c.phase !== 'hold' && c.durations[c.phase] <= 0 && guard++ < 8) {
      const next = nextPhase(c.phase);
      if (!next) { finish(c); return; }
      enter(c, next);
    }
  }

  function finish(c) {
    c.phase = 'done';
    c.u = 1;
    c.cover = 0;
    m.current = null;
    m.last = c;
    emit(c, 'done');
  }

  function updateCover(c) {
    const v = c._cover ? Number(c._cover(c.phase, c.u, c)) : defaultCover(c.phase, c.u);
    c.cover = clamp01(Number.isFinite(v) ? v : defaultCover(c.phase, c.u));
  }

  return m;
}

const numOr = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);

/** Barwa '#rrggbb' → [r, g, b] 0…1 (inna / brak — biel). */
export function tintRgb(hex, out = [1, 1, 1]) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
  if (!m) { out[0] = 1; out[1] = 1; out[2] = 1; return out; }
  const v = parseInt(m[1], 16);
  out[0] = ((v >> 16) & 255) / 255;
  out[1] = ((v >> 8) & 255) / 255;
  out[2] = (v & 255) / 255;
  return out;
}
const _tint = [1, 1, 1];

/** Parametry przejścia → pola płaskie rekordu (dirX, dirY, tintR / G / B, reload, p6, p7). */
function flattenParams(c) {
  const P = c.params;
  c.dirX = numOr(P.dirX);
  c.dirY = numOr(P.dirY);
  tintRgb(P.tint, _tint);
  c.tintR = _tint[0]; c.tintG = _tint[1]; c.tintB = _tint[2];
  c.reload = P.reload ? 1 : 0;
  c.p6 = numOr(P.p6);
  c.p7 = numOr(P.p7);
}

function nextPhase(phase) {
  const i = ZONE_PHASES.indexOf(phase);
  return i >= 0 && i < ZONE_PHASES.length - 1 ? ZONE_PHASES[i + 1] : null;
}

/** Rekord do sessionStorage przy przeładowaniu w `hold`. */
export function transitionSessionRecord(tr) {
  if (!tr) return null;
  return { kind: tr.kind, seed: tr.seed >>> 0, params: tr.params ? JSON.parse(JSON.stringify(tr.params)) : {} };
}

/**
 * Odczyt rekordu przejścia po przeładowaniu: `raw` (tekst JSON z sessionStorage), `kindFromUrl` (adres
 * `przejscie=<kind>`). Rodzaj musi się zgadzać z adresem — inaczej null (stary rekord z innej karty / wejścia).
 */
export function parseTransitionSession(raw, kindFromUrl) {
  if (!kindFromUrl || !ZONE_TRANSITION_KINDS.includes(kindFromUrl)) return null;
  let data = null;
  try { data = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { data = null; }
  if (!data || typeof data !== 'object' || data.kind !== kindFromUrl) return { kind: kindFromUrl, seed: 0, params: {} };
  return { kind: data.kind, seed: (Number(data.seed) >>> 0) || 0, params: data.params && typeof data.params === 'object' ? data.params : {} };
}
