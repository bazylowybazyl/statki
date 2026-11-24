// ============================================================
// Przejścia strefy — STEROWNIK DEMA (dema/przejscia-strefy.html). Zastępuje automat przejść gry
// (`src/game/zone/zoneTransitions.js`, pisze go etap 1A) — ten sam KSZTAŁT stanu:
//
//   transition = { kind, phase, u, t, seed, cover, dirX, dirY, tintR, tintG, tintB, reload, p6, p7 }   (pola płaskie)
//   phase: charge → out → hold → in → settle
//
// Zasady jak w grze (docs/PLAN-mapa-gwiezdna.md § „Haki przejść (API)”): ZAKRYCIE liczy sterownik funkcją efektu z
// wpisu rejestru (`cover(phase, u)`) i wpisuje do `transition.cover` — obraz dostaje gotową liczbę; praca gry
// (przełączenie sceny, teleport, „przeładowanie”) dzieje się TYLKO w `hold`, przy zakryciu 1 —
// `onHold(transition)` raz, na wejściu w `hold`;
// `hold` trwa `holdTime` sekund (demo: udawane ładowanie), nie krócej niż `minHold`. Fazy o czasie 0 są pomijane.
// `onPhase(kind, phase)` — hak dźwięku i kamery. Bez zegara ściany: czas tylko z `step(dt)`.
// ============================================================
const ORDER = ['charge', 'out', 'hold', 'in', 'settle'];

export class TransitionDriver {
  /** @param {Record<string, { durations: object, minHold: number, cover: Function }>} timing — np. ZONE_FX_TIMING */
  constructor(timing) {
    this.timing = timing;
    /** Stan bieżącego przejścia albo null. */
    this.state = null;
    this.onPhase = null;
    this._entry = null;
    this._phaseT = 0;
    this._holdTime = 0;
    this._onHold = null;
    this._onDone = null;
  }

  get active() {
    return this.state !== null;
  }

  /** Czas `hold` bieżącego przejścia [s] i czas, który w nim minął. */
  get holdTime() { return this._holdTime; }
  get holdElapsed() { return this.state && this.state.phase === 'hold' ? this._phaseT : 0; }

  /**
   * @param {string} kind
   * @param {{ fields?: object, seed?: number, holdTime?: number, onHold?: Function, onDone?: Function }} o
   *   — `fields`: liczby stanu (dirX, dirY, tintR, tintG, tintB, reload, p6, p7)
   */
  start(kind, o = {}) {
    const entry = this.timing[kind];
    if (!entry) throw new Error(`nieznane przejście: ${kind}`);
    this._entry = entry;
    this._holdTime = Math.max(entry.minHold, o.holdTime || 0);
    this._onHold = o.onHold || null;
    this._onDone = o.onDone || null;
    const f = o.fields || {};
    this.state = {
      kind, phase: 'charge', u: 0, t: 0, seed: (o.seed >>> 0) || 0, cover: 0,
      dirX: f.dirX ?? 0, dirY: f.dirY ?? -1, tintR: f.tintR ?? 0.62, tintG: f.tintG ?? 0.8, tintB: f.tintB ?? 1,
      reload: f.reload ? 1 : 0, p6: f.p6 ?? -1, p7: f.p7 ?? -1
    };
    this._phaseT = 0;
    this._enter(0);
    return this.state;
  }

  _duration(phase) {
    return phase === 'hold' ? this._holdTime : this._entry.durations[phase] || 0;
  }

  /** Wejście w fazę o indeksie `i` (pomija fazy o czasie 0); zwraca false, gdy przejście się skończyło. */
  _enter(i) {
    while (i < ORDER.length && !(this._duration(ORDER[i]) > 0)) i++;
    if (i >= ORDER.length) {
      const done = this._onDone;
      const st = this.state;
      this.state = null;
      if (done) done(st);
      return false;
    }
    const st = this.state;
    st.phase = ORDER[i];
    st.u = 0;
    st.cover = this._entry.cover(st.phase, 0);
    this._phaseT = 0;
    if (this.onPhase) this.onPhase(st.kind, st.phase);
    if (st.phase === 'hold' && this._onHold) this._onHold(st);
    return true;
  }

  step(dt) {
    let left = dt;
    while (this.state && left > 0) {
      const st = this.state;
      const dur = this._duration(st.phase);
      const room = dur - this._phaseT;
      if (left < room) {
        this._phaseT += left;
        st.t += left;
        left = 0;
        st.u = this._phaseT / dur;
        st.cover = this._entry.cover(st.phase, st.u);
      } else {
        st.t += room;
        left -= room;
        this._enter(ORDER.indexOf(st.phase) + 1);
      }
    }
    return this.state;
  }

  cancel() {
    this.state = null;
  }
}
