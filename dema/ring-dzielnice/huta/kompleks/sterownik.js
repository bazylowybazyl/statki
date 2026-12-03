// HUTA — KOMPLEKS: STEROWNIK WSADU (D-17; czysty JS, bez three i DOM).
//
// Komora bierze wsad z taśmy rudy (`feeder: false`). Kupę rozruchową 120 t (1/3 wsadu) sterownik zamawia na stanowisku
// rudy przy ZRZUCIE (i na starcie), a resztę 240 t — `heapRelease + lead` s po zamówieniu kupy (zasuwy wypuszczają kupę
// w ok. 13,3 s; po niej `lead` = 18 s przerwy), tak że czoło reszty dojeżdża do bramy 0 g przy jej otwarciu (brama
// otwiera się 2,4 s przed końcem topienia). Wariant „reszta od razu za kupą” odrzucony (D-22: zator taśmy rudy ok. 18 s
// na obieg, zapas dostępny spada do 6 t). Liczby z przebiegów kolejki na prawdziwych symulacjach (`projekt/cosim.mjs`).
// Statkami steruje bez zmian stanowisko (`roomForShip`).
//
// (runda 2) `heapDelay` < 0 — kupa zamawiana |heapDelay| s PRZED zrzutem: w odsuwie maszynerii (`PROCES.clearTime` od
// początku odsuwu do zrzutu jest stałe). Taśma rudy pod górę jest o ok. 2,5 s dłuższa (ziarno od zasuwy do przesypu
// 11,9 s zamiast 9,4 s): kupa zamawiana 0,5 s przed zrzutem dojeżdża do komory tak jak dawniej zamawiana 2 s po nim,
// a reszta (ta sama przerwa `lead` za kupą) — do bramy 0 g przy jej otwarciu.
import { PHASE, PROCES } from '../wytop/komora.js';

export const STER = Object.freeze({ heapRelease: 13.3, lead: 18, heapDelay: 0 });
/** Stany planu: kupa do zamówienia, przerwa przed resztą, czekanie na rafinację, czekanie na zrzut. */
export const PLAN = Object.freeze({ HEAP: 0, GAP: 1, WAIT: 2, DROP: 3 });
export const PLAN_NAMES = Object.freeze(['kupa', 'przerwa', 'reszta w drodze', 'czeka na zrzut']);

/**
 * (bateria, etap 2+3) `external` — kupę zamawia sterownik baterii („na czas”: `request()`, z wyprzedzeniem na taśmę),
 * nie zrzut tej komory; resztę wsadu — jak dotąd `heapRelease + lead` s po kupie. Domyślnie wyłączone (kompleks bez zmian).
 */
export function createChargeController({ lead = STER.lead, heapDelay = STER.heapDelay, external = false } = {}) {
  // [plan, chwila zamówienia kupy, zamówiono kupę (0/1), zamówień, chwila wejścia w plan kupy, początek odsuwu (−1 brak)]
  const R = new Float64Array(6);
  // (bateria) [0] żądanie kupy z zewnątrz czeka (0 / 1), [1] chwila żądania [s]
  const E = new Float64Array(2);
  R[0] = PLAN.HEAP;
  R[5] = -1;
  /** Zamówienie kupy w chwili `t`: plan przerwy przed resztą. */
  function orderHeap(t) {
    R[1] = t; R[2] = 1; R[0] = PLAN.GAP; R[3]++; R[5] = -1;
    return PROCES.heapTons;
  }
  /**
   * Krok sterownika w chwili `t` [s] przy fazie komory `phase` (`first` — pierwszy krok całości). Zwraca tony do
   * zamówienia na stanowisku rudy w tym kroku (0 — nic). `heapDelay` — kupa zamawiana tyle sekund po zrzucie (< 0 — przed).
   */
  function step(t, phase, first) {
    const plan = R[0];
    if (plan === PLAN.HEAP) {
      if (external) {
        if (E[0] > 0 && R[2] === 0) { E[0] = 0; return orderHeap(t); }
      } else if ((phase === PHASE.EMPTY || phase === PHASE.DROP || phase === PHASE.GATHER || first) && R[2] === 0 && (first || t - R[4] >= heapDelay)) return orderHeap(t);
    } else if (plan === PLAN.GAP) {
      if (t - R[1] >= STER.heapRelease + lead) { R[0] = PLAN.WAIT; R[3]++; return PROCES.chargeTons - PROCES.heapTons; }
    } else if (plan === PLAN.WAIT) {
      if (phase === PHASE.REFINE || phase === PHASE.CLEAR) R[0] = PLAN.DROP;
    }
    if (R[0] === PLAN.DROP) {
      // kupa przed zrzutem: w odsuwie, |heapDelay| s przed jego końcem (= początkiem zrzutu)
      if (!external && heapDelay < 0 && phase === PHASE.CLEAR) {
        if (R[5] < 0) R[5] = t;
        if (t - R[5] >= PROCES.clearTime + heapDelay - 1e-9) return orderHeap(t);
      }
      if (phase === PHASE.DROP || phase === PHASE.EMPTY) { R[0] = PLAN.HEAP; R[2] = 0; R[4] = t; R[5] = -1; }
    }
    return 0;
  }
  return {
    step, reg: R,
    get plan() { return R[0]; },
    get orders() { return R[3]; },
    /** (bateria) Żądanie kupy „na czas” (tryb `external`): zamówienie w najbliższym kroku planu kupy. */
    request(t) { if (E[0] === 0) { E[0] = 1; E[1] = t; } },
    /** (bateria) Czeka żądanie albo kupa zamówiona, a wsad jeszcze nie przeszedł do zrzutu. */
    get busy() { return E[0] > 0 || R[0] !== PLAN.HEAP; },
    hash() {
      let h = 2166136261;
      for (let k = 0; k < R.length; k++) h = Math.imul(h ^ (Math.round(R[k] * 1000) >>> 0), 16777619);
      if (external) for (let k = 0; k < E.length; k++) h = Math.imul(h ^ (Math.round(E[k] * 1000) >>> 0), 16777619);
      return h >>> 0;
    }
  };
}
