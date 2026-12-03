// HUTA — KOMPLEKS, ETAP 5: KOMIN — droga gazu zebranego przez odciąg komory od separatora do wylotu (czysty JS, bez
// three i DOM; testy: tests/hutaKompleks.test.mjs „kompleks/komin”).
//
// Uwaga użytkownika (SPEC § 6): „no i kominy, z których leci dym (ten, który się zbiera np. od kuli)”. Droga gazu:
//   okapy nad kulą → rura zbiorcza komory (element wytopu, bez zmian: kolejka `ductDelay` 3 s, impulsy światła) →
//   separator (rozdzielacz przy zbiornikach) → KANAŁ pod pokładem hali (przepływ tłokowy) → WENTYLATOR Z FILTREM
//   (skrzynia mieszania: wypływ pierwszego rzędu, stała `fanTau`) → KOMIN (przepływ tłokowy) → wylot → SMUGA (`smuga.js`).
// (runda 2, etap 4 — SPEC § 9, opcja `separator`, w kompleksie włączona) SEPARATOR DZIELI gaz z odciągu: dym (udział
// `dym` gazu przy separatorze — lustro rury komory) idzie kanałem do komina, opar (tlen i opary metalu) do TRZECH
// ZBIORNIKÓW przy rozdzielaczu (pojemność i oddanie pełnego do sieci ringu jak w komorze), które w kompleksie znów się
// napełniają (obraz zbiorników komory dostaje ich stan — strona). W księdze: konta zbiorników i wyjście „tlen do sieci”.
// Komora i jej obraz bez zmian (zasada G — rozliczenie gazu jest w kompleksie).
// Gaz wchodzi do kanału w chwili, w której komora oddaje go separatorowi (przyrost `gasTank + gasOut` komory). W KSIĘDZE
// kompleksu (`ksiega.js`) gaz za separatorem jest na kontach kanału, wentylatora i komina, a wypuszczony — na koncie EMISJI
// komina (wyjście); zbiorniki tlenu komory zostają jej obrazem (zasada G — wnętrze elementu bez zmian).
// Cechy gazu (temperatura, udział dymu) idą za masą: lustro powietrza komory (rekordy źródeł `takeGas` mieszane w masie
// `gasAir`, stygnięcie przy ścianach), opóźnienie rury komory, kanał, skrzynia, komin — każdy z własnym stygnięciem.
// Wentylator dokłada stały ciąg powietrza rozcieńczającego (spoza księgi: powietrze otoczenia wchodzi i wychodzi), więc
// wylot ma prędkość i temperaturę także przy słabym przepływie, a smuga rodzi się tylko z gazu procesu (bez gazu — nic).
// Krok bez alokacji: stan w tablicach typowanych, jednostki gazu całkowite (1/1 536 t, jak w komorze).
import { KOMORA, gasPipeRoute } from '../wytop/geometria.js';
import { GAZ_PROCES, GAZ_REC, GAZ_SLOTS, GAZ_STRIDE } from '../wytop/gaz.js';
import { LICZNIK, UNITS_PER_TON } from '../wytop/komora.js';
import { HALA_K, KOMIN_PLYTA, KOMPLEKS } from './uklad.js';

const XC = KOMPLEKS.XC;
const ZC = KOMPLEKS.ZC;
const YK = KOMPLEKS.YK;

const DECK = HALA_K.deckY;
const DECK_BOT = HALA_K.deckY - HALA_K.thick;

/**
 * GEOMETRIA (układ kompleksu: x, y K-7, z). Separator = koniec rozdzielacza rury zbiorczej komory (`KOMORA.gaz.pipe`,
 * z1). KANAŁ: króciec przedłużający rozdzielacz w +z po pokładzie, kolano w dół przez pokład, bieg pod pokładem hali
 * (y `duct.y`) do płyty stacji za krawędzią +z hali, pion w górę do skrzyni filtra. STACJA na płycie pokładu `station`
 * (`uklad.js` POKLAD 'komin'): skrzynia filtra z wentylatorem, króciec do stopy komina. KOMIN: trzon od pokładu do
 * `top` (K-7; 184 j. nad kołnierzem kotła — `STACK_TOP`), wylot o promieniu `mouthR`.
 * Miejsce (rachunek w raporcie etapu 5): na otwartym pokładzie za krawędzią +z hali, na wschód od naczynia (kołnierz
 * do x 2 250) i pod pasem linii — z kamery gry komin stoi w pustej ćwiartce kadru 1 (na południe od hali, na wschód od
 * stanowiska rudy), a smuga przy stałym ciągu (`WIATR`: od zakładu w przestrzeń) odchodzi od pieca, linii i kopca.
 */
const P = KOMORA.gaz.pipe;
/**
 * WYLOT KOMINA wyraźnie ponad kotłem (runda 4, konwencja gry × 0,42 nad płaszczyzną): kołnierz naczynia (yk 400) stoi
 * 760 j. (1:1) nad płaszczyzną gry — rysunek 319 j.; trzon kończy się `STACK_ABOVE` = 184 j. wyżej (K-7 1 060), a wylot
 * (+ 4 j. obrzeża) rysuje się na 398 j. sceny: ≤ 400 (decyzja z raportu wysokości — przy oknie 1 080 px i zoomie 3,2
 * bliska płaszczyzna leży na 435 j.) i 79 j. ponad kotłem. W rundzie 2 wylot był 300 j. nad kołnierzem (rysunek 1:1).
 */
export const STACK_ABOVE = 184;
const STACK_TOP = KOMORA.deckY - YK + STACK_ABOVE;
const SEP_X = XC + P.x;
const SEP_Z = ZC + P.z1;
const SEP_Y = gasPipeRoute(0).deck - YK;
export const KOMIN = Object.freeze({
  sep: Object.freeze({ x: SEP_X, y: SEP_Y, z: SEP_Z, r: P.rh }),
  duct: Object.freeze({
    r: 20,
    /** oś biegu pod pokładem (wierzch rury 16 j. pod spodem płyty) */
    y: DECK_BOT - 36,
    /** króciec po pokładzie: od dennicy rozdzielacza do kolana w dół */
    zDrop: SEP_Z + 80,
    /** pion w górę do skrzyni filtra (na płycie stacji) */
    zRise: HALA_K.z1 + 150,
    hangerStep: 300
  }),
  station: KOMIN_PLYTA,
  filter: Object.freeze({ x0: SEP_X - 130, x1: SEP_X + 130, z0: HALA_K.z1 + 90, z1: HALA_K.z1 + 330, h: 150 }),
  fan: Object.freeze({ x: SEP_X + 200, z: HALA_K.z1 + 210, y: DECK + 95, r: 62, len: 70 }),
  stack: Object.freeze({ x: XC + 1270, z: 11200, base: DECK, top: STACK_TOP, rBase: 82, rTop: 64, mouthR: 50, plinth: 230 })
});
/** Długość drogi kanału od separatora do skrzyni filtra [j.] (bez rury komory). */
export const KOMIN_KANAL_LEN = (KOMIN.duct.zDrop - SEP_Z) + (SEP_Y - KOMIN.duct.y) + (KOMIN.duct.zRise - KOMIN.duct.zDrop) + (DECK + 40 - KOMIN.duct.y);

/** Wylot komina: punkt środka wylotu [x, y K-7, z]. */
export const KOMIN_WYLOT = Object.freeze([KOMIN.stack.x, KOMIN.stack.top + 4, KOMIN.stack.z]);

/**
 * STAŁY CIĄG (umowa sceny — „znosi ją stały słaby ciąg w jedną stronę, od zakładu”): kierunek w planie (jednostkowy,
 * x, z) i prędkość [j./s]. Kierunek: w przestrzeń (+z) z odchyleniem 20° w +x — od hali, pieca i linii, na wschód od
 * stanowiska rudy i statku przy pirsie.
 */
export const WIATR = Object.freeze({ dx: Math.sin(20 * Math.PI / 180), dz: Math.cos(20 * Math.PI / 180), v: 60 });

/**
 * PARAMETRY MODELU:
 *   ductSpeed   prędkość gazu w kanale [j./s] (wentylator trzyma stałą prędkość w kanale) → czas przejścia kanałem
 *   fanTau      skrzynia filtra i wentylatora: stała mieszania [s] (wygładza przepływ)
 *   stackTime   przejście trzonem komina [s] (przepływ tłokowy)
 *   airTons     powietrze rozcieńczające wentylatora [t/s] (spoza księgi)
 *   vAir        prędkość wylotu samego powietrza rozcieńczającego w temperaturze otoczenia [j./s]
 *   vMax        największa prędkość wylotu [j./s]
 *   Tamb, Twall otoczenie i ściany komory [K]; T(rekord) = Tg0 + Tg1 · temp rekordu (0…1)
 *   tauAir, tauDuct0, tauDuct, tauFan, tauStack   stygnięcie w komorze, w rurze komory, w kanale, w skrzyni, w trzonie [s]
 */
export const KOMIN_FIZ = Object.freeze({
  ductSpeed: 1000, fanTau: 1.2, stackTime: 2.5,
  airTons: 0.6, vAir: 60, vMax: 420,
  Tamb: 290, Twall: 520, Tg0: 300, Tg1: 1580,
  tauAir: 10, tauDuct0: 12, tauDuct: 20, tauFan: 15, tauStack: 40
});

/** Indeksy stanu modelu (`view.st`). */
export const KOM = Object.freeze({
  inflow: 0,        // gaz, który wszedł do kanału od startu (= przyrost gasTank + gasOut komory) [jedn.]
  duct: 1,          // gaz w kanale [jedn.]
  fan: 2,           // gaz w skrzyni filtra i wentylatora [jedn.]
  stack: 3,         // gaz w trzonie komina [jedn.]
  emitted: 4,       // gaz wypuszczony wylotem (konto EMISJI) [jedn.]
  emitStep: 5,      // gaz wypuszczony w ostatnim kroku [jedn.]
  flow: 6,          // emisja [t/s] (wygładzona 0,25 s)
  vExit: 7,         // prędkość wylotu [j./s]
  tExit: 8,         // temperatura wylotu (gaz + powietrze rozcieńczające) [K]
  tGas: 9,          // temperatura samego gazu procesu u wylotu [K]
  dym: 10,          // udział dymu w gazie u wylotu 0…1
  rho: 11,          // gęstość wylotu względem otoczenia (T_otoczenia / T_wylotu)
  collected: 12,    // gaz zebrany przez odciąg od startu (przyrost gasDuct + gasTank + gasOut) [jedn.]
  collectFlow: 13,  // przepływ odciągu [t/s] (wygładzony 0,25 s)
  airT: 14,         // lustro powietrza komory: temperatura [K]
  airDym: 15,       // lustro powietrza komory: udział dymu
  fanT: 16, fanDym: 17,
  steps: 18,
  // (runda 2, etap 4) SEPARATOR (SPEC § 9): opar do zbiorników tlenu, dym do kanału komina
  tanks: 19,        // opar w zbiornikach separatora [jedn.]
  oxyOut: 20,       // opar oddany z pełnych zbiorników do sieci ringu (wyjście) [jedn.]
  toTanks: 21,      // opar, który wszedł do zbiorników od startu [jedn.]
  toFlue: 22,       // dym, który wszedł do kanału od startu [jedn.]
  tank0: 23, tank1: 24, tank2: 25,   // napełnienie zbiorników 0…1
  tankFill: 26,     // napełniany zbiornik
  tankDrain: 27,    // opróżniany: numer + postęp (−1 — żaden)
  oparFlow: 28,     // dopływ oparu do zbiorników [t/s] (wygładzony 0,25 s)
  sepDym: 29,       // udział dymu w gazie przy separatorze (lustro rury komory)
  // (bateria, etap 2+3) RURA ZBIORCZA przed separatorem (`preLen`) i opar oddany WSPÓLNYM zbiornikom (`tanks: 'shared'`)
  pre: 30,          // gaz w rurze zbiorczej kotła (przed separatorem) [jedn.]
  oparOut: 31,      // opar oddany wspólnym zbiornikom w ostatnim kroku [jedn.] (zabiera bateria)
  size: 32
});

/**
 * Model kanału, wentylatora i komina. `chamber` — komora (`counters`), `gasBuf` — bufor rekordów źródeł gazu kroku
 * (`takeGas` kompleksu); `dt` — krok [s]. `step()` woła kompleks raz na krok strony, PO kroku komory i `takeGas`.
 */
/**
 * (bateria, etap 2+3) Opcje baterii (domyślnie wyłączone — komin jednego kotła bez zmian):
 *   ductLen  droga kanału od separatora do skrzyni filtra [j.] (domyślnie `KOMIN_KANAL_LEN`)
 *   preLen   RURA ZBIORCZA od kotła do separatora [j.] (przepływ tłokowy z prędkością `ductSpeed`; 0 — brak)
 *   tanks    'shared' — opar nie idzie do własnych zbiorników komina, tylko do WSPÓLNYCH zbiorników separatora baterii
 *            (`createSeparatorTanks`): w kroku trafia do `st[KOM.oparOut]` (konto `toTanks` rośnie), zabiera go bateria
 */
export function createStack({ chamber, gasBuf, dt = KOMPLEKS.DT, separator = false, ductLen = KOMIN_KANAL_LEN, preLen = 0, tanks = null }) {
  const F = KOMIN_FIZ;
  const C = chamber.counters;
  const st = new Float64Array(KOM.size);
  const SHARED = tanks === 'shared';
  const NP = preLen > 0 ? Math.max(1, Math.round(preLen / F.ductSpeed / dt)) : 0;
  const pre = new Float64Array(Math.max(1, NP) * 3);
  // (runda 2, etap 4) SEPARATOR: zbiorniki tlenu przy rozdzielaczu (liczba, pojemność i czas oddania do sieci ringu jak
  // w komorze — `GAZ_PROCES.tanks`, `tankTons`, `tankDrain`); napełniany po kolei, pełny oddaje opar do sieci (jeden naraz)
  const NT = GAZ_PROCES.tanks;
  const TCAP = GAZ_PROCES.tankTons * UNITS_PER_TON;
  const tank = new Float64Array(NT);
  const tankFull = new Uint8Array(NT);
  const SX = new Float64Array(4);    // 0 ułamek dymu (akumulator), 1 ułamek oddania do sieci
  st[KOM.tankDrain] = -1;
  st[KOM.sepDym] = 0.4;
  // lustro rury komory: na krok (zebrane, Σ T, Σ dym) — cechy gazu przy separatorze z opóźnieniem `ductDelay`
  const LAG = Math.round(GAZ_PROCES.ductDelay / dt);
  const lag = new Float64Array(LAG * 3);
  // kanał i trzon: przepływ tłokowy (jednostki całkowite na krok + Σ T, Σ dym)
  const ND = Math.max(1, Math.round(ductLen / F.ductSpeed / dt));
  const NS = Math.max(1, Math.round(F.stackTime / dt));
  const duct = new Float64Array(ND * 3);
  const stk = new Float64Array(NS * 3);
  const X = new Float64Array(8);     // 0 ułamek wypływu skrzyni, 1 poprzednie gasAir, 2 poprzednie zebrane, 3 poprzednie przy separatorze, 4 ostatnia T przy separatorze, 5 ostatni dym przy separatorze, 6 ostatnia T wylotu gazu, 7 ostatni dym u wylotu
  st[KOM.airT] = F.Twall; st[KOM.airDym] = 0.4; st[KOM.fanT] = F.Tamb; st[KOM.fanDym] = 0.4;
  st[KOM.tExit] = F.Tamb; st[KOM.tGas] = F.Tamb; st[KOM.rho] = 1; st[KOM.vExit] = F.vAir;
  X[4] = F.Twall; X[5] = 0.4; X[6] = F.Tamb; X[7] = 0.4;
  const eAir = Math.exp(-dt / F.tauAir);
  const eDuct0 = Math.exp(-GAZ_PROCES.ductDelay / F.tauDuct0);
  const eDuct = Math.exp(-(ND * dt) / F.tauDuct);
  const eFan = Math.exp(-dt / F.tauFan);
  const eStack = Math.exp(-(NS * dt) / F.tauStack);
  const kFan = 1 - Math.exp(-dt / F.fanTau);
  const kFlow = 1 - Math.exp(-dt / 0.25);

  /** Zbiorniki separatora: opar `u` [jedn.] do napełnianego (pełny — następny), oddanie pełnego do sieci; zwraca nadmiar. */
  function tanksStep(u) {
    let rest = u;
    for (let guard = 0; rest > 0 && guard <= NT; guard++) {
      let f = st[KOM.tankFill] | 0;
      if (tankFull[f]) {
        let nf = -1;
        for (let k = 1; k <= NT; k++) { const q = (f + k) % NT; if (!tankFull[q]) { nf = q; break; } }
        if (nf < 0) break;
        f = nf;
        st[KOM.tankFill] = f;
      }
      const room = TCAP - tank[f];
      const put = rest < room ? rest : room;
      tank[f] += put;
      rest -= put;
      if (tank[f] >= TCAP) tankFull[f] = 1;
    }
    const inT = u - rest;
    st[KOM.tanks] += inT;
    st[KOM.toTanks] += inT;
    st[KOM.oparFlow] += (inT / dt / UNITS_PER_TON - st[KOM.oparFlow]) * kFlow;
    // oddanie pełnego zbiornika do sieci ringu w `tankDrain` s (jeden naraz, w kolejności napełnienia)
    if (st[KOM.tankDrain] < 0) {
      const f = st[KOM.tankFill] | 0;
      for (let k = 1; k <= NT; k++) { const q = (f + k) % NT; if (tankFull[q]) { st[KOM.tankDrain] = q; SX[1] = 0; break; } }
    }
    if (st[KOM.tankDrain] >= 0) {
      const k = Math.floor(st[KOM.tankDrain]);
      SX[1] += TCAP * dt / GAZ_PROCES.tankDrain;
      let m = Math.floor(SX[1]);
      if (m > tank[k]) m = tank[k];
      SX[1] -= m;
      tank[k] -= m;
      st[KOM.tanks] -= m;
      st[KOM.oxyOut] += m;
      if (tank[k] === 0) { tankFull[k] = 0; st[KOM.tankDrain] = -1; SX[1] = 0; }
      else st[KOM.tankDrain] = k + 0.999 * (1 - tank[k] / TCAP);
    }
    st[KOM.tank0] = tank[0] / TCAP;
    st[KOM.tank1] = NT > 1 ? tank[1] / TCAP : 0;
    st[KOM.tank2] = NT > 2 ? tank[2] / TCAP : 0;
    return rest;
  }

  function step() {
    const n = st[KOM.steps];
    st[KOM.steps] = n + 1;
    // --- lustro powietrza komory: rekordy źródeł kroku (jednostki, temperatura, dym) mieszane w masie gasAir
    let su = 0; let sT = 0; let sD = 0;
    for (let s = 0; s < GAZ_SLOTS; s++) {
      const o = s * GAZ_STRIDE;
      const u = gasBuf[o + GAZ_REC.units];
      if (u > 0) { su += u; sT += u * (F.Tg0 + F.Tg1 * gasBuf[o + GAZ_REC.temp]); sD += u * gasBuf[o + GAZ_REC.dym]; }
    }
    const mPrev = X[1];
    if (su > 0) {
      const m = mPrev + su;
      st[KOM.airT] = (st[KOM.airT] * mPrev + sT) / m;
      st[KOM.airDym] = (st[KOM.airDym] * mPrev + sD) / m;
    }
    st[KOM.airT] = F.Twall + (st[KOM.airT] - F.Twall) * eAir;
    X[1] = C[LICZNIK.gasAir];
    // --- zebrane przez odciąg w tym kroku (do rury komory): cechy do lustra rury
    const coll = C[LICZNIK.gasDuct] + C[LICZNIK.gasTank] + C[LICZNIK.gasOut];
    const c = coll - X[2];
    X[2] = coll;
    st[KOM.collected] = coll;
    const li = (n % LAG) * 3;
    // cechy przy separatorze: gaz zebrany LAG kroków temu (ten sam wpis lustra przed nadpisaniem; okno ±1 kroku)
    let au = 0; let aT = 0; let aD = 0;
    for (let k = -1; k <= 1; k++) {
      const j = (((n + k) % LAG) + LAG) % LAG * 3;
      au += lag[j]; aT += lag[j + 1]; aD += lag[j + 2];
    }
    if (au > 0) { X[4] = aT / au; X[5] = aD / au; }
    lag[li] = c; lag[li + 1] = c * st[KOM.airT]; lag[li + 2] = c * st[KOM.airDym];
    st[KOM.collectFlow] += (c / dt / UNITS_PER_TON - st[KOM.collectFlow]) * kFlow;
    // --- przy separatorze: przyrost gasTank + gasOut komory wchodzi do KANAŁU
    const arr = C[LICZNIK.gasTank] + C[LICZNIK.gasOut];
    const ain = arr - X[3];
    X[3] = arr;
    st[KOM.inflow] += ain;
    st[KOM.sepDym] = X[5];
    let Ta = F.Tamb + (X[4] - F.Tamb) * eDuct0;
    // --- (bateria, etap 2+3) RURA ZBIORCZA kotła do separatora: przepływ tłokowy NP kroków (cechy idą z masą)
    let g = ain;
    let gD = X[5];
    if (NP > 0) {
      const pi = (n % NP) * 3;
      const pOut = pre[pi];
      if (pOut > 0) { gD = pre[pi + 1] / pOut; Ta = pre[pi + 2] / pOut; }
      pre[pi] = ain; pre[pi + 1] = ain * X[5]; pre[pi + 2] = ain * (F.Tamb + (X[4] - F.Tamb) * eDuct0);
      st[KOM.pre] += ain - pOut;
      g = pOut;
    }
    // --- (runda 2, etap 4) SEPARATOR: dym (udział `dym` gazu przy separatorze) do kanału, opar do zbiorników; jednostki
    // całkowite (akumulator ułamka dymu)
    let a = g;
    let dymK = gD;
    st[KOM.oparOut] = 0;
    if (separator) {
      SX[0] += g * gD;
      let d = Math.floor(SX[0]);
      if (d > g) d = g;
      SX[0] -= d;
      if (SHARED) {
        // (bateria) opar do WSPÓLNYCH zbiorników separatora (zabiera bateria — `oparOut`)
        st[KOM.oparOut] = g - d;
        st[KOM.toTanks] += g - d;
        st[KOM.oparFlow] += ((g - d) / dt / UNITS_PER_TON - st[KOM.oparFlow]) * kFlow;
        a = d;
        dymK = a > 0 ? 1 : gD;
      } else {
        // opar ponad wolne miejsce wszystkich zbiorników (nie zdarza się przy oddawaniu pełnego w 4 s) — upust do kanału
        const over = tanksStep(g - d);
        a = d + over;
        dymK = a > 0 ? d / a : 1;
      }
    }
    st[KOM.toFlue] += a;
    // --- kanał: przepływ tłokowy ND kroków
    const di = (n % ND) * 3;
    const dOut = duct[di];
    const dOutT = dOut > 0 ? duct[di + 1] / dOut : F.Tamb;
    const dOutD = dOut > 0 ? duct[di + 2] / dOut : 0;
    duct[di] = a; duct[di + 1] = a * Ta; duct[di + 2] = a * dymK;
    st[KOM.duct] += a - dOut;
    // --- skrzynia filtra i wentylatora: mieszanie, wypływ pierwszego rzędu
    const Mf = st[KOM.fan];
    if (dOut > 0) {
      const Tin = F.Tamb + (dOutT - F.Tamb) * eDuct;
      st[KOM.fanT] = (st[KOM.fanT] * Mf + Tin * dOut) / (Mf + dOut);
      st[KOM.fanDym] = (st[KOM.fanDym] * Mf + dOutD * dOut) / (Mf + dOut);
    }
    st[KOM.fanT] = F.Tamb + (st[KOM.fanT] - F.Tamb) * eFan;
    let M = Mf + dOut;
    X[0] += M * kFan;
    let out = Math.floor(X[0]);
    if (out > M) out = M;
    X[0] -= out;
    if (M === 0) X[0] = 0;
    M -= out;
    st[KOM.fan] = M;
    // --- trzon komina: przepływ tłokowy NS kroków
    const si = (n % NS) * 3;
    const e = stk[si];
    const eT = e > 0 ? stk[si + 1] / e : X[6];
    const eD = e > 0 ? stk[si + 2] / e : X[7];
    stk[si] = out; stk[si + 1] = out * st[KOM.fanT]; stk[si + 2] = out * st[KOM.fanDym];
    st[KOM.stack] += out - e;
    st[KOM.emitted] += e;
    st[KOM.emitStep] = e;
    // --- wylot: gaz z powietrzem rozcieńczającym; prędkość z przepływu objętości (T / T_otoczenia), gęstość względna
    const Tg = e > 0 ? F.Tamb + (eT - F.Tamb) * eStack : X[6];
    if (e > 0) { X[6] = Tg; X[7] = eD; }
    st[KOM.flow] += (e / dt / UNITS_PER_TON - st[KOM.flow]) * kFlow;
    const mg = st[KOM.flow];
    const Tx = (mg * Tg + F.airTons * F.Tamb) / (mg + F.airTons);
    st[KOM.tGas] = Tg;
    st[KOM.tExit] = Tx;
    st[KOM.dym] = X[7];
    st[KOM.rho] = F.Tamb / Tx;
    const v = F.vAir * ((mg + F.airTons) / F.airTons) * (Tx / F.Tamb);
    st[KOM.vExit] = v < F.vMax ? v : F.vMax;
  }

  /** Bilans modelu: weszło − (kanał + skrzynia + trzon + emisja) — ma być 0. */
  function balance() {
    // (bateria) rura zbiorcza i opar oddany wspólnym zbiornikom — na kontach baterii
    if (SHARED) return st[KOM.inflow] - st[KOM.pre] - st[KOM.duct] - st[KOM.fan] - st[KOM.stack] - st[KOM.emitted] - st[KOM.toTanks];
    return st[KOM.inflow] - st[KOM.pre] - st[KOM.duct] - st[KOM.fan] - st[KOM.stack] - st[KOM.emitted] - st[KOM.tanks] - st[KOM.oxyOut];
  }

  return {
    view: { st },
    step, balance, separator,
    /** (runda 2, etap 4) Opar w zbiornikach separatora [jedn.] i oddany z nich do sieci ringu (wyjście) [jedn.]. */
    get tanks() { return st[KOM.tanks]; },
    get oxygenOut() { return st[KOM.oxyOut]; },
    /** Gaz za separatorem w drodze (kanał + skrzynia + trzon; bateria — z rurą zbiorczą przed separatorem) [jedn.]. */
    get flue() { return st[KOM.duct] + st[KOM.fan] + st[KOM.stack] + st[KOM.pre]; },
    get emitted() { return st[KOM.emitted]; },
    get inflow() { return st[KOM.inflow]; },
    /** (bateria) Opar oddany wspólnym zbiornikom od startu [jedn.] (tryb `tanks: 'shared'`). */
    get sentToTanks() { return SHARED ? st[KOM.toTanks] : 0; },
    /** Czasy drogi [s]: rura komory, (bateria) rura zbiorcza, kanał, skrzynia (stała), trzon. */
    delays: Object.freeze({ chamberDuct: GAZ_PROCES.ductDelay, pre: NP * dt, duct: ND * dt, fanTau: F.fanTau, stack: NS * dt })
  };
}

/**
 * (bateria, etap 2+3) WSPÓLNE ZBIORNIKI SEPARATORA BATERII (trzy po `GAZ_PROCES.tankTons`): opar z trzech kominów
 * (`put`, w kolejności), napełniany po kolei, pełny oddaje do sieci ringu w `GAZ_PROCES.tankDrain` s (jeden naraz —
 * `drain` raz na krok); gdy wszystkie pełne — upust do sieci (konto `vent`, nie zdarza się). Ta sama arytmetyka co
 * zbiorniki komina jednego kotła. Stan w `st` (pola `KOM.tanks`, `oxyOut`, `tank0…2`, `tankFill`, `tankDrain`,
 * `oparFlow`, `toTanks` — przyjęte). Bez alokacji.
 */
export function createSeparatorTanks({ dt = KOMPLEKS.DT } = {}) {
  const NT = GAZ_PROCES.tanks;
  const TCAP = GAZ_PROCES.tankTons * UNITS_PER_TON;
  const st = new Float64Array(KOM.size);
  const tank = new Float64Array(NT);
  const tankFull = new Uint8Array(NT);
  const SX = new Float64Array(4);     // [1] ułamek oddania do sieci, [2] upust (wyjście), [3] przyjęte w kroku
  const kFlow = 1 - Math.exp(-dt / 0.25);
  st[KOM.tankDrain] = -1;
  /** Opar u [jedn.] do napełnianego zbiornika (pełny — następny); nadmiar (wszystkie pełne) — upust do sieci. */
  function put(u) {
    let rest = u;
    for (let guard = 0; rest > 0 && guard <= NT; guard++) {
      let f = st[KOM.tankFill] | 0;
      if (tankFull[f]) {
        let nf = -1;
        for (let k = 1; k <= NT; k++) { const q = (f + k) % NT; if (!tankFull[q]) { nf = q; break; } }
        if (nf < 0) break;
        f = nf;
        st[KOM.tankFill] = f;
      }
      const room = TCAP - tank[f];
      const p = rest < room ? rest : room;
      tank[f] += p;
      rest -= p;
      if (tank[f] >= TCAP) tankFull[f] = 1;
    }
    st[KOM.tanks] += u - rest;
    st[KOM.toTanks] += u;
    SX[2] += rest;
    SX[3] += u;
  }
  /** Raz na krok: przepływ oparu (wygładzony), oddanie pełnego zbiornika do sieci ringu. */
  function drain() {
    st[KOM.oparFlow] += (SX[3] / dt / UNITS_PER_TON - st[KOM.oparFlow]) * kFlow;
    SX[3] = 0;
    if (st[KOM.tankDrain] < 0) {
      const f = st[KOM.tankFill] | 0;
      for (let k = 1; k <= NT; k++) { const q = (f + k) % NT; if (tankFull[q]) { st[KOM.tankDrain] = q; SX[1] = 0; break; } }
    }
    if (st[KOM.tankDrain] >= 0) {
      const k = Math.floor(st[KOM.tankDrain]);
      SX[1] += TCAP * dt / GAZ_PROCES.tankDrain;
      let m = Math.floor(SX[1]);
      if (m > tank[k]) m = tank[k];
      SX[1] -= m;
      tank[k] -= m;
      st[KOM.tanks] -= m;
      st[KOM.oxyOut] += m;
      if (tank[k] === 0) { tankFull[k] = 0; st[KOM.tankDrain] = -1; SX[1] = 0; }
      else st[KOM.tankDrain] = k + 0.999 * (1 - tank[k] / TCAP);
    }
    st[KOM.tank0] = tank[0] / TCAP;
    st[KOM.tank1] = NT > 1 ? tank[1] / TCAP : 0;
    st[KOM.tank2] = NT > 2 ? tank[2] / TCAP : 0;
  }
  return {
    view: { st, tank },
    put, drain,
    /** Przyjęte − (w zbiornikach + oddane do sieci + upust) — ma być 0. */
    balance() { return st[KOM.toTanks] - st[KOM.tanks] - st[KOM.oxyOut] - SX[2]; },
    get received() { return st[KOM.toTanks]; },
    get tanks() { return st[KOM.tanks]; },
    get oxygenOut() { return st[KOM.oxyOut]; },
    get vented() { return SX[2]; },
    hash() { let h = 2166136261; for (let k = 0; k < KOM.size; k++) h = Math.imul(h ^ (Math.round(st[k] * 1000) >>> 0), 16777619); for (let k = 0; k < NT; k++) h = Math.imul(h ^ tank[k], 16777619); return h >>> 0; }
  };
}
