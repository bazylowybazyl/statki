// HUTA — KOMPLEKS, ETAP 7: OBRAZ PLACÓW ODBIORU — wyroby na stołach P-K / P-R tymi samymi partiami co w hali (moduł
// renderu: stan z argumentów, bez `window` i DOM; klatka bez alokacji).
//
// Po `DzielenieObraz.frame` dopisuje: ramę kasety (wolna grupa ruchu otoczenia — kaseta wolna w puli dzielenia), arkusze
// kasety (instancje partii arkuszy za ostatnimi z hali), krąg (instancja partii kręgów za ostatnimi). Stan: model placu
// (`odbior.js`) — kopie rekordów arkuszy i kręgu z ostatniego kroku przed wydaniem za bramę, położenie z przesuwu S5.
// AGENT: rekord arkusza liczy się jak w `DzielenieObraz.fill` (rodzaj DOBRY, przechył z modelu), rekord kręgu jak
// w `ZwijanieObraz.frame` (krąg poza trzpieniem) — zmiana wzoru tam = zmiana tutaj.
import { zbierzZakres } from '../../../../src/3d/zakresyWysylki.js';
import { METAL_FIZ, PASMO, VOL_UNIT } from '../formowanie/linia.js';
import { ARK, ARK_N, edgeAge } from '../dzielenie/model.js';
import { DZIEL, KASETA } from '../dzielenie/geometria.js';
import { KAS, KAS_CAP, KAS_N, KAS_ST } from '../dzielenie/stojak.js';
import { KR, KR_N } from '../dzielenie/zwijanie.js';
import { ZWIJ, coilAngle } from '../dzielenie/zwijanieGeom.js';
import { ARK_INST_CAP } from '../dzielenie/obraz.js';
import { ARK_STRIDE } from '../dzielenie/arkuszTSL.js';
import { KREG_CAP, KREG_RODZAJ, KREG_STRIDE } from '../dzielenie/kregTSL.js';
import { PLAC, PLAC_ARK_N, PM, PM_N, PM_ST, placPos } from './odbior.js';

const MS = METAL_FIZ[0];
const MC = METAL_FIZ[1];
const WRAP = 1048576;
const PC_K = VOL_UNIT / PASMO.A0;
const AWAY = 1e6;
const kMetal = (cu) => MS.kMetal + (MC.kMetal - MS.kMetal) * cu;
const edgeSlope = (sw, cu) => -kMetal(cu) * sw / (200 * DZIEL.edge.tau);

export class OdbiorObraz {
  /**
   * @param {object} o
   * @param {object} o.dz   obraz dzielenia (`DzielenieObraz`: partia arkuszy, `zw` — partia kręgów)
   * @param {object} o.zl   obraz otoczenia (`OU.ruch` — grupy ruchu kaset)
   */
  constructor({ dz, zl }) {
    this.dz = dz;
    this.zl = zl;
    // ξ łuski resztkowej arkuszy (obraz dzielenia liczy ją w chwili rozdzielenia) — zapamiętana przy wyjeździe kasety
    this.xrKeep = new Float32Array(dz.xr.length);
    this.xrYard = new Float32Array(KASETA.n);
    this.yardId = -1;
    this.stats = { kasety: 0, arkusze: 0, kregi: 0, bezGrupy: 0 };
  }

  /**
   * Klatka: `yard` — model placu, `divider` — dzielenie, `adv` — ułamek kroku [s] (alpha · dt).
   */
  frame(yard, divider, adv) {
    const dz = this.dz;
    const B = divider.view.bodies;
    // ξ arkuszy w kasetach (kopie, dopóki ciało jest w kasecie — po wydaniu slot ciała bywa użyty od nowa)
    for (let i = 0; i < this.xrKeep.length; i++) if (B[i * ARK_N + ARK.st] >= 3 && B[i * ARK_N + ARK.st] <= 5) this.xrKeep[i] = dz.xr[i];
    const M = yard.view.m;
    const tNow = divider.time + adv;
    const st = this.stats;
    st.kasety = 0; st.arkusze = 0; st.kregi = 0;
    // --- KASETA (miejsce 0) ---
    if (M[PM.st] !== PM_ST.WOLNE) {
      const dx = placPos(0, M[PM.t] + (M[PM.st] === PM_ST.PRZESUW ? adv : 0));
      // rama: wolna grupa ruchu kasety (kaseta wolna w puli dzielenia — jej grupa stoi poza kadrem)
      const KS = divider.view.kas;
      const RA = this.zl.OU.ruch.array;
      let g = -1;
      for (let c = 0; c < KAS_CAP; c++) if (KS[c * KAS_N + KAS.st] === KAS_ST.WOLNA && RA[c].x >= AWAY * 0.5) { g = c; break; }
      if (g >= 0) { RA[g].set(dx, 0, PLAC.kasDz, 0); st.kasety = 1; } else st.bezGrupy++;
      // arkusze: kopie rekordów z kroku przed wydaniem, przesunięte z kasetą
      const id = M[PM.id];
      const n = M[PM.n] | 0;
      const S = yard.view.sheets;
      if (id !== this.yardId) {
        this.yardId = id;
        for (let j = 0; j < n; j++) { const i = S[j * PLAC_ARK_N + ARK_N + 1] | 0; this.xrYard[j] = this.xrKeep[i]; }
      }
      // x tyłu arkusza w chwili kopii: kaseta była na końcu toru (dx `kasDx0`) — przesunięcie o (dx − kasDx0)
      const shift = dx - PLAC.kasDx0;
      let k = dz.n;
      const k0 = k;
      for (let j = 0; j < n && k < ARK_INST_CAP; j++) {
        const o = j * PLAC_ARK_N;
        const cu = S[o + ARK.cu];
        const T0 = MS.T0 + (MC.T0 - MS.T0) * cu;
        const dT = (MS.T1 + (MC.T1 - MS.T1) * cu) - T0;
        const tcB = S[o + ARK.tcB];
        const tcF = S[o + ARK.tcF];
        const swB = S[o + ARK.swB];
        const swF = S[o + ARK.swF];
        dz._put(k++, S[o + ARK.x] + shift, S[o + ARK.y], S[o + ARK.z] + S[o + ARK_N], S[o + ARK.len], 0.5 * S[o + ARK.wB], 0.5 * S[o + ARK.wF], 0.25 * (S[o + ARK.tB] + S[o + ARK.tF]), 0,
          (S[o + ARK.T0] - T0) / dT, (S[o + ARK.T1] - T0) / dT, (S[o + ARK.T2] - T0) / dT, (S[o + ARK.T3] - T0) / dT,
          tcB >= 0 ? S[o + ARK.dTB] / dT : 0, tcB >= 0 ? edgeAge(tNow - tcB + 0.5 * Math.abs(swB), cu) : 0,
          tcF >= 0 ? S[o + ARK.dTF] / dT : 0, tcF >= 0 ? edgeAge(tNow - tcF + 0.5 * Math.abs(swF), cu) : 0,
          (S[o + ARK.m0F] * PC_K) % WRAP, S[o + ARK.dens] * PC_K, S[o + ARK.xi], cu, this.xrYard[j], Math.min(Math.PI / 2, S[o + ARK.th]),
          tcB >= 0 ? edgeSlope(swB, cu) : 0, tcF >= 0 ? edgeSlope(swF, cu) : 0);
      }
      if (k > k0) {
        dz.n = k;
        dz.g.instanceCount = k;
        zbierzZakres(dz.buf, k0 * ARK_STRIDE, (k - k0) * ARK_STRIDE);
        st.arkusze = k - k0;
      }
    }
    // --- KRĘGI (miejsca 1, 2) ---
    const zw = dz.zw;
    let nc = zw.nc;
    const nc0 = nc;
    for (let line = 0; line < 2 && nc < KREG_CAP; line++) {
      const o = (1 + line) * PM_N;
      if (M[o + PM.st] === PM_ST.WOLNE) continue;
      const z = placPos(1, M[o + PM.t] + (M[o + PM.st] === PM_ST.PRZESUW ? adv : 0));
      const R = yard.view.coils;
      const q = line * KR_N;
      const cu = R[q + KR.cu];
      const L = R[q + KR.L];
      const dens = R[q + KR.units] / Math.max(1e-6, L);
      const eH = R[q + KR.tHead] >= 0 ? R[q + KR.dTHead] / dTn(cu) : 0;
      const sH = R[q + KR.tHead] >= 0 ? edgeAge(tNow - R[q + KR.tHead], cu) : 0;
      const eT = R[q + KR.tTail] > 0 ? R[q + KR.dTTail] / dTn(cu) : 0;
      const sT = R[q + KR.tTail] > 0 ? edgeAge(tNow - R[q + KR.tTail], cu) : 0;
      zw._coil(nc++, ZWIJ.Z[line].xStand, ZWIJ.coil.y0, z, R[q + KR.phi] - R[q + KR.phiOff], ZWIJ.coil.r0, coilAngle(L), ZWIJ.coil.y1 - ZWIJ.coil.y0, KREG_RODZAJ.KRAG,
        (R[q + KR.m0End] * PC_K) % WRAP, dens * PC_K, cu, R[q + KR.xi], 0, L, eH, sH, eT, sT, 0, 0, R, q);
      st.kregi++;
    }
    if (nc > nc0) {
      zw.nc = nc;
      zw.cg.instanceCount = nc;
      zw.coils.visible = true;
      zbierzZakres(zw.cBuf, nc0 * KREG_STRIDE, (nc - nc0) * KREG_STRIDE);
    }
  }
}

/** Rozpiętość temperatur palety metalu (jak w `ZwijanieObraz`). */
function dTn(cu) { return (MS.T1 + (MC.T1 - MS.T1) * cu) - (MS.T0 + (MC.T0 - MS.T0) * cu); }
