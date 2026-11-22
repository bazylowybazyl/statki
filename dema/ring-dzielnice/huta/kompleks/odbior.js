// HUTA — KOMPLEKS, ETAP 7: PLACE ODBIORU WYROBÓW — konto placu w księdze (czysty JS, bez three i DOM; testy:
// tests/hutaKompleks.test.mjs „kompleks/odbiór”).
//
// Uwaga krytyka całości: „kaseta i krąg znikają w tunelach WYJAZD, a na placu odbioru nie widać wyrobu”. W kompleksie tory
// wyjazdu są otwarte od góry (opcja obrazu złożenia `exitOpen`), a wyrób, który dzielenie wydało za bramę (jego konta
// `odebrane` / `odebraneKregi` — wnętrze elementu bez zmian), przechodzi na PLAC ODBIORU:
//   • KASETA: z końca toru wyjazdu (dx `KASETA.exit.dx`) przesuw S5 w +x na stół placu P-K (dx `kasDx1`);
//   • KRĄG: z końca toru sań (z `ZWIJ.zEnd + SLED_OUT`) przesuw S5 w +z na stół placu P-R swojej linii (Z1 / Z2).
// Wyrób stoi na stole do ODBIORU: gdy następny wyrób tego miejsca zjeżdża z toru albo po `dwellMax` s. Odbiór to wyjście
// z księgi kompleksu (transport — osobna sesja: dziś wyrób w chwili odbioru znika ze stołu). Jedno miejsce na stół: kasety
// przychodzą najczęściej co ok. 11 s (1,4 Q), kręgi danej linii co ok. 31 s — przesuw trwa `move` s.
// KSIĘGA: wyrób na placu jest na koncie `held`, odebrany — `pickedK` / `pickedR` (wyjścia). Styk: odebrane + odebraneKregi
// dzielenia = held + picked. Cechy wyrobu do obrazu (arkusze kasety, rekord kręgu) — kopie rekordów elementu z ostatniego
// kroku przed wydaniem (krok bez alokacji).
import { ARK, ARK_CAP, ARK_N, ARK_ST, MV, MV_N } from '../dzielenie/model.js';
import { KAS, KAS_CAP, KAS_N, KAS_ST } from '../dzielenie/stojak.js';
import { KR, KR_CAP, KR_N, KR_ST, SLED_OUT } from '../dzielenie/zwijanie.js';
import { KASETA, S5 } from '../dzielenie/geometria.js';
import { ZWIJ } from '../dzielenie/zwijanieGeom.js';

/**
 * PLAC (układ komory):
 *   move      przesuw z końca toru na stół [s]
 *   dwellMax  najdłużej na stole [s]
 *   kasDx0 / kasDx1 / kasDz   kaseta: przesunięcie względem miejsca załadunku na końcu toru i na stole (x), z (`out.dz`)
 *   krZ0 / krZ1   krąg: środek z na końcu toru sań i na stole
 */
export const PLAC = Object.freeze({
  move: 4, dwellMax: 40,
  kasDx0: KASETA.exit.dx, kasDx1: 1560, kasDz: KASETA.out.dz,
  krZ0: ZWIJ.zEnd + SLED_OUT, krZ1: ZWIJ.zEnd + SLED_OUT + 380
});
/** Miejsca: 0 — stół kaset P-K, 1 / 2 — stoły kręgów P-R (linie Z1 / Z2). */
export const PLAC_MIEJSC = 3;
/** Rekord miejsca (`view.m`, krok `PM_N`). */
export const PM = Object.freeze({ st: 0, t: 1, units: 2, id: 3, n: 4, born: 5 });
export const PM_N = 8;
/** Stany miejsca. */
export const PM_ST = Object.freeze({ WOLNE: 0, PRZESUW: 1, STOI: 2 });
/** Kasety: najwięcej arkuszy w kasecie (kopie rekordów do obrazu). */
const NS = KASETA.n;
/** Kopia arkusza: rekord ciała (`ARK_N`), półszerokość ruchu (`MV.hw`), numer ciała. */
export const PLAC_ARK_N = ARK_N + 2;

/** Położenie wyrobu w miejscu `m` po czasie t od przyjęcia: kaseta — dx, krąg — z (układ komory). */
export function placPos(m, t) {
  const u = S5(t / PLAC.move);
  return m === 0 ? PLAC.kasDx0 + (PLAC.kasDx1 - PLAC.kasDx0) * u : PLAC.krZ0 + (PLAC.krZ1 - PLAC.krZ0) * u;
}

export function createYard() {
  const M = new Float64Array(PLAC_MIEJSC * PM_N);
  // stan poprzedniego kroku elementu: stany kaset i kręgów, kopie (arkusze kasety w wyjeździe, rekord kręgu w wyjeździe)
  const prevKas = new Float64Array(KAS_CAP);
  const prevKr = new Float64Array(KR_CAP);
  const stageKas = new Float64Array(KAS_CAP * NS * PLAC_ARK_N);
  const stageKasN = new Int32Array(KAS_CAP);
  const stageKasU = new Float64Array(KAS_CAP);
  const stageKr = new Float64Array(KR_CAP * KR_N);
  // cechy wyrobu w miejscu (obraz): arkusze kasety (miejsce 0), rekord kręgu (miejsca 1, 2)
  const sheets = new Float64Array(NS * PLAC_ARK_N);
  const coils = new Float64Array(2 * KR_N);
  // liczniki [jedn.]: [0] na placu, [1] odebrane kasety, [2] odebrane kręgi, [3] przyjęte; [4] następny id, [5] odbiorów
  // przy przyjęciu następnego, [6] odbiorów po `dwellMax`
  const L = new Float64Array(8);
  L[4] = 1;

  function pick(m) {
    const o = m * PM_N;
    if (M[o + PM.st] === PM_ST.WOLNE) return;
    const u = M[o + PM.units];
    L[0] -= u;
    if (m === 0) L[1] += u; else L[2] += u;
    M[o + PM.st] = PM_ST.WOLNE; M[o + PM.t] = 0; M[o + PM.units] = 0; M[o + PM.n] = 0;
  }
  function place(m, units, n, time) {
    const o = m * PM_N;
    if (M[o + PM.st] !== PM_ST.WOLNE) { pick(m); L[5]++; }
    M[o + PM.st] = PM_ST.PRZESUW; M[o + PM.t] = 0; M[o + PM.units] = units; M[o + PM.id] = L[4]++; M[o + PM.n] = n; M[o + PM.born] = time;
    L[0] += units;
    L[3] += units;
  }

  /**
   * Krok po kroku dzielenia (`divider` — `createDivider`, `dt` [s]). Wykrywa wyroby wydane za bramę w tym kroku (stan
   * kasety WYJAZD → inny, kręgu WYJAZD → WOLNY), przesuwa i odbiera.
   */
  function step(divider, dt) {
    const V = divider.view;
    const KS = V.kas;
    const KRS = divider.coiler.view.kr;
    const time = divider.time;
    // przesuw i odbiór po czasie
    for (let m = 0; m < PLAC_MIEJSC; m++) {
      const o = m * PM_N;
      if (M[o + PM.st] === PM_ST.WOLNE) continue;
      M[o + PM.t] += dt;
      if (M[o + PM.st] === PM_ST.PRZESUW && M[o + PM.t] >= PLAC.move) M[o + PM.st] = PM_ST.STOI;
      if (M[o + PM.t] >= PLAC.move + PLAC.dwellMax) { pick(m); L[6]++; }
    }
    // kasety: wydane w tym kroku (poprzednio WYJAZD, teraz nie) → stół P-K; kopie arkuszy kaset w wyjeździe
    for (let c = 0; c < KAS_CAP; c++) {
      const st = KS[c * KAS_N + KAS.st];
      if (prevKas[c] === KAS_ST.WYJAZD && st !== KAS_ST.WYJAZD) {
        const n = stageKasN[c];
        place(0, stageKasU[c], n, time);
        sheets.set(stageKas.subarray(c * NS * PLAC_ARK_N, (c * NS + n) * PLAC_ARK_N), 0);
      }
      prevKas[c] = st;
      if (st === KAS_ST.WYJAZD) {
        stageKasU[c] = KS[c * KAS_N + KAS.units];
        const B = V.bodies;
        const MVR = V.mov;
        let n = 0;
        for (let i = 0; i < ARK_CAP && n < NS; i++) {
          const b = i * ARK_N;
          if (B[b + ARK.st] !== ARK_ST.WYJAZD || B[b + ARK.kas] !== c) continue;
          const q = (c * NS + n) * PLAC_ARK_N;
          for (let k = 0; k < ARK_N; k++) stageKas[q + k] = B[b + k];
          stageKas[q + ARK_N] = MVR[i * MV_N + MV.hw];
          stageKas[q + ARK_N + 1] = i;
          n++;
        }
        stageKasN[c] = n;
      }
    }
    // kręgi: wydane w tym kroku (poprzednio WYJAZD, teraz WOLNY) → stół P-R swojej linii
    for (let c = 0; c < KR_CAP; c++) {
      const q = c * KR_N;
      const st = KRS[q + KR.st];
      if (prevKr[c] === KR_ST.WYJAZD && st !== KR_ST.WYJAZD) {
        const line = stageKr[q + KR.zw] | 0;
        place(1 + line, stageKr[q + KR.units], 1, time);
        coils.set(stageKr.subarray(q, q + KR_N), line * KR_N);
      }
      prevKr[c] = st;
      if (st === KR_ST.WYJAZD) for (let k = 0; k < KR_N; k++) stageKr[q + k] = KRS[q + k];
    }
  }

  return {
    view: { m: M, sheets, coils },
    step,
    /** Wyroby na placu [jedn.]. */
    get held() { return L[0]; },
    /** Odebrane z placu (wyjście) — kasety, kręgi [jedn.]. */
    get pickedK() { return L[1]; },
    get pickedR() { return L[2]; },
    /** Przyjęte na plac od startu [jedn.]. */
    get inflow() { return L[3]; },
    /** Odbiory: przy przyjęciu następnego wyrobu na to samo miejsce, po `dwellMax`. */
    get pickAtArrival() { return L[5]; },
    get pickAged() { return L[6]; }
  };
}
