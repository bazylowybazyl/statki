// HUTA — BATERIA TRZECH PIECÓW: STAN LINII DLA OBRAZU ZAMROŻONY NA KOŃCU KROKU (K2-P „wydajność bez zmiany obrazu”;
// czysty JS, bez three i DOM; test: tests/hutaBateriaRozklad.test.mjs).
//
// Przy rozkładzie kroku z linią PRZED klatką końca kroku (`rozkladKroku.js` `lineEarly`, `?liniaWczesniej=1`) model linii,
// walcowni, dzielenia (ze zwijarkami), magazynu i zbiorników separatora liczy krok n + 1, gdy obraz jeszcze przenika parę
// (n − 1, n). Obraz czyta wtedy KOPIĘ stanu z końca kroku n (`freeze` w `afterStep`), nie model liczony w biegu — para
// stanów obrazu zmienia się dokładnie w klatce końca kroku, jak bez rozkładu.
//   • LINIA — drugi egzemplarz `createFormingLine` (ta sama konfiguracja tablic: gałęzie baterii) jako LUSTRO: przy `freeze`
//     do jego tablic widoku (`view`: stan, liczniki, plastry, struga, rura, pierścienie, gałęzie…) trafia kopia tablic linii
//     modelu, więc jego metody czytane przez obraz (`sliceOffset`, `sliceTop`, `jetOffset`, `branchFill`…) liczą z kopii;
//   • WALCOWNIA — `{ id, factor, stretch, lift, view }` z kopiami tablic;
//   • DZIELENIE — `{ time, view, coiler: { view } }` z kopiami tablic (także tablice tablic: `plan`, `flight`);
//   • MAGAZYN — `{ time, view }`; SEPARATOR — kopia `view.st`; `pouring` — kocioł, który leje (wybór kotła dla linii).
// Obraz czyta z tych obiektów tylko pola wymienione wyżej (strażnik w teście: odwołania modułów obrazu do modelu).
// Kopia: ok. 1 MB tablic, w Node ok. 0,02–0,04 ms na krok (jednostka linii: mediana ok. 0,28 ms, szczyt ok. 1,2 ms).
import { createFormingLine } from '../formowanie/linia.js';
import { GALEZIE } from './ukladBaterii.js';

const isTA = (a) => ArrayBuffer.isView(a);

/** Kopie tablic widoku `v` (tablice typowane i tablice tablic typowanych) i pary [źródło, kopia] do `pairs`. */
function cloneView(v, pairs) {
  const out = {};
  for (const [k, a] of Object.entries(v)) {
    if (isTA(a)) { const c = new a.constructor(a.length); pairs.push([a, c]); out[k] = c; }
    else if (Array.isArray(a) && a.every(isTA)) out[k] = a.map((x) => { const c = new x.constructor(x.length); pairs.push([x, c]); return c; });
    else throw new Error(`zamrożenie linii: pole widoku „${k}” nie jest tablicą typowaną`);
  }
  return out;
}

/**
 * Zamrożony stan linii dla obrazu. `freeze(bat)` — kopia stanu modelu baterii po kroku (bez alokacji po pierwszym
 * wywołaniu z linią); przed startem linii zwraca false (obraz czyta wtedy model — linii jeszcze nie ma). Wynik:
 * { line, mill, divider, yard, sep, pouring, ready, freezes, freeze(bat) }.
 */
export function createLineFreeze() {
  const pairs = [];
  // skalary kopii w tablicy (liczba zapisana do pola obiektu bywa pakowana na stercie): czas dzielenia, czas magazynu, kocioł
  const T = new Float64Array(3);
  T[2] = -1;
  const F = {
    line: null, mill: null, divider: null, yard: null, sep: null, ready: false, freezes: 0,
    /** Kocioł, który leje (−1 — żaden) — z końca kroku. */
    get pouring() { return T[2]; },
    freeze(bat) {
      if (!F.ready) {
        if (!bat.line) return false;
        build(bat);
      }
      for (let k = 0; k < pairs.length; k++) pairs[k][1].set(pairs[k][0]);
      if (F.divider) T[0] = bat.divider.time;
      if (F.yard) T[1] = bat.yard.time;
      T[2] = bat.pouring;
      F.freezes++;
      return true;
    }
  };
  function build(bat) {
    // LUSTRO LINII: ten sam układ tablic (gałęzie baterii, plastry, struga, rura); bez stanu startowego (`cold`), bez
    // dzielenia i walcowni — lustro nie kroczy, tylko odpowiada na pytania obrazu z kopii tablic
    const mirror = createFormingLine({ seed: 11, metal: 0, cold: true, descale: true, branches: GALEZIE });
    const LV = bat.line.view;
    const MV = mirror.view;
    for (const k of Object.keys(LV)) {
      const a = LV[k];
      const b = MV[k];
      if (!isTA(a) || !isTA(b) || a.length !== b.length || a.constructor !== b.constructor) throw new Error(`zamrożenie linii: lustro linii — inna tablica „${k}”`);
      pairs.push([a, b]);
    }
    if (mirror.stan !== MV.stan || mirror.counters !== MV.counters) throw new Error('zamrożenie linii: stan / liczniki lustra poza widokiem');
    F.line = mirror;
    const M = bat.mill;
    if (M) {
      const f = new M.factor.constructor(M.factor.length); pairs.push([M.factor, f]);
      const s = new M.stretch.constructor(M.stretch.length); pairs.push([M.stretch, s]);
      const l = new M.lift.constructor(M.lift.length); pairs.push([M.lift, l]);
      F.mill = { id: M.id, factor: f, stretch: s, lift: l, view: cloneView(M.view, pairs) };
    }
    const D = bat.divider;
    if (D) F.divider = { get time() { return T[0]; }, view: cloneView(D.view, pairs), coiler: D.coiler ? { view: cloneView(D.coiler.view, pairs) } : null };
    const Y = bat.yard;
    if (Y) F.yard = { get time() { return T[1]; }, view: cloneView(Y.view, pairs) };
    const sep = bat.sepTanks ? bat.sepTanks.view.st : null;
    if (sep) { F.sep = new sep.constructor(sep.length); pairs.push([sep, F.sep]); }
    F.ready = true;
  }
  return F;
}
