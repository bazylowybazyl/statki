// HUTA — KOMPLEKS: PRZESYP (konto styku rudy z komorą; czysty JS, bez three i DOM).
//
// Ziarno z końca taśmy rudy (wydane przez stanowisko w kroku s, `drainOutlet`) trafia do KOLEJKI STYKU: stanowisko
// liczy w workerze L kroków przed stroną (D-26), więc przyjścia z kroków n + 1 … n + L czekają tu na krok strony. W kroku
// strony n przyjścia z kroku n wpadają do LEJA pod okapem przesypu, a z leja ziarna wchodzą na ogon taśmy komory
// (`feed(n, cechy)`) — najwyżej `feedMax` na krok, tylko gdy komora przyjmuje (`acceptsFeed`). Cechy ziaren idą
// FIFO od końca taśmy rudy do taśmy komory: ten sam ciąg (test „ciągłość”).
//
// ZATOR (D-18): gdy w leju jest ≥ `jamOn` ziaren, strona każe stanowisku zatrzymać taśmę rudy (rozkaz dochodzi po
// L + 1 krokach — próg zostawia na to miejsce), po zejściu do `jamOff` — puszcza.
//
// Liczniki całkowite (ziarna): `pushed` — przyjęte z końca taśmy rudy, `pulled` — wpadłe do leja, `fed` — podane na
// taśmę komory; kolejka = pushed − pulled, lej = pulled − fed. Krok nie alokuje.
import { PRZESYP } from './uklad.js';

const QCAP = 1 << 15;           // kolejka styku [ziarna]: L + 1 kroków po ≤ 30 ziaren z zapasem
const SCAP = 256;               // kroki w kolejce
const HCAP = 1024;              // lej (cap 512 z zapasem — zator trzyma go poniżej `cap`)

/** Indeksy liczników przesypu (Float64Array; liczby całkowite poza czasem zatoru). */
export const PRZ = Object.freeze({ pushed: 0, pulled: 1, fed: 2, jam: 3, jamTime: 4, hopperMax: 5, lastStep: 6, size: 8 });

/**
 * @param {object} [o]
 * @param {number} [o.cap]      pojemność leja (sprawdzana w testach)
 * @param {number} [o.jamOn]    próg zatoru [ziarna w leju]
 * @param {number} [o.jamOff]   próg zwolnienia
 * @param {number} [o.feedMax]  ziaren na krok na taśmę komory
 */
export function createTransfer({ jamOn = PRZESYP.jamOn, jamOff = PRZESYP.jamOff, feedMax = PRZESYP.feedMax } = {}) {
  const C = new Float64Array(PRZ.size);
  const qTr = new Uint8Array(QCAP);
  let qHead = 0;
  const qCnt = new Int32Array(SCAP);
  let qStep0 = 1;               // numer kroku stanowiska pierwszego wpisu kolejki
  let qSteps = 0;
  const hTr = new Uint8Array(HCAP);
  let hHead = 0;
  const feedBuf = new Uint8Array(feedMax);
  const counts = () => ({ queue: C[PRZ.pushed] - C[PRZ.pulled], hopper: C[PRZ.pulled] - C[PRZ.fed] });

  /** Przyjścia z kroku stanowiska `step` (kolejne numery): `n` ziaren, cechy `traits[at…at + n − 1]`. */
  function push(step, n, traits, at) {
    if (step !== qStep0 + qSteps) throw new Error(`przesyp: przyjścia z kroku ${step}, oczekiwany ${qStep0 + qSteps}`);
    if (qSteps >= SCAP) throw new Error('przesyp: kolejka styku za długa (strona nie kroczy)');
    const inQ = C[PRZ.pushed] - C[PRZ.pulled];
    if (inQ + n > QCAP) throw new Error('przesyp: kolejka styku przepełniona');
    const tail = qHead + inQ;
    for (let i = 0; i < n; i++) qTr[(tail + i) & (QCAP - 1)] = traits[at + i];
    qCnt[(qStep0 + qSteps) & (SCAP - 1)] = n;
    qSteps++;
    C[PRZ.pushed] += n;
    C[PRZ.lastStep] = step;
  }
  /** Czy przyjścia z kroku `step` już są (strona może zrobić krok `step`). */
  const has = (step) => step < qStep0 + qSteps;
  /** Krok strony `step`: przyjścia z tego kroku wpadają do leja. */
  function pull(step) {
    if (step !== qStep0 || qSteps === 0) throw new Error(`przesyp: krok ${step} bez przyjść (pierwszy w kolejce ${qStep0}, kroków ${qSteps})`);
    const n = qCnt[step & (SCAP - 1)];
    const inH = C[PRZ.pulled] - C[PRZ.fed];
    if (inH + n > HCAP) throw new Error('przesyp: lej przepełniony');
    const tail = hHead + inH;
    for (let i = 0; i < n; i++) hTr[(tail + i) & (HCAP - 1)] = qTr[(qHead + i) & (QCAP - 1)];
    qHead = (qHead + n) & (QCAP - 1);
    qStep0++;
    qSteps--;
    C[PRZ.pulled] += n;
    if (inH + n > C[PRZ.hopperMax]) C[PRZ.hopperMax] = inH + n;
  }
  /** Lej → ogon taśmy komory (gdy komora przyjmuje); zwraca liczbę podanych ziaren. */
  function feed(chamber) {
    const inH = C[PRZ.pulled] - C[PRZ.fed];
    if (inH <= 0 || !chamber.acceptsFeed) return 0;
    const n = inH < feedMax ? inH : feedMax;
    for (let i = 0; i < n; i++) feedBuf[i] = hTr[(hHead + i) & (HCAP - 1)];
    const took = chamber.feed(n, feedBuf);
    hHead = (hHead + took) & (HCAP - 1);
    C[PRZ.fed] += took;
    return took;
  }
  /** Zator taśmy rudy z histerezą (po kroku strony); `dt` — do licznika czasu zatoru. */
  function jam(dt) {
    const inH = C[PRZ.pulled] - C[PRZ.fed];
    if (C[PRZ.jam] === 0 && inH >= jamOn) C[PRZ.jam] = 1;
    else if (C[PRZ.jam] === 1 && inH <= jamOff) C[PRZ.jam] = 0;
    if (C[PRZ.jam] === 1) C[PRZ.jamTime] += dt;
    return C[PRZ.jam] === 1;
  }
  /** Skrót stanu (FNV-1a): liczniki i cechy w kolejce i leju. */
  function hash() {
    let h = 2166136261;
    const mix = (v) => { h = Math.imul(h ^ (v >>> 0), 16777619); };
    for (let k = 0; k < PRZ.size; k++) mix(Math.round(C[k] * 1000));
    const { queue, hopper } = counts();
    for (let i = 0; i < queue; i++) mix(qTr[(qHead + i) & (QCAP - 1)]);
    for (let i = 0; i < hopper; i++) mix(hTr[(hHead + i) & (HCAP - 1)]);
    return h >>> 0;
  }
  /** Ziarna w kolejce styku i w leju — z pierścieni (bilans liczy pule, nie liczniki). */
  function pools() {
    poolsInto(PO);
    return { queue: PO[0], hopper: PO[1] };
  }
  /** (bateria K1) `pools()` bez alokacji: o[0] — kolejka styku, o[1] — lej. */
  function poolsInto(o) {
    let q = 0;
    for (let k = 0; k < qSteps; k++) q += qCnt[(qStep0 + k) & (SCAP - 1)];
    o[0] = q; o[1] = C[PRZ.pulled] - C[PRZ.fed];
    return o;
  }
  const PO = new Float64Array(2);
  return {
    counters: C, push, has, pull, feed, jam, hash, pools, poolsInto, counts,
    get firstStep() { return qStep0; },
    get lastStep() { return qStep0 + qSteps - 1; }
  };
}
