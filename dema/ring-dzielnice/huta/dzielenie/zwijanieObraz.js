// HUTA — element 4 (dzielenie), runda 9, etap „Zwijarka”: OBRAZ ZWIJAREK — wstęga taśmy w skrętarce (1 rysunek, 2
// instancje), partia kręgów, trzpieni i piast (1 rysunek), grupy ruchu otoczenia (wózki głowic, ramiona, wózki kręgów,
// sanie), kanały pola (ramy skrętarki 48–59, prowadnica 60, palce pola 61–62, bramy kręgów 63), kaptury pola kręgów (partia
// pola ruchomego dzielenia). Moduł renderu: stan z argumentów `frame`, bez `window` i DOM. Klatka bez alokacji.
// Ruch w ułamku kroku strony (`alpha`): nawijanie posuwa koniec taśmy, długość, kąt i wzór kręgu prędkością taśmy — obraz
// przy 240 Hz bez schodków, styk taśma–krąg bez poślizgu także między krokami.
import * as THREE from 'three';
import { zbierzZakres } from '../../../../src/3d/zakresyWysylki.js';
import { LIN_STAN, METAL_FIZ, PASMO, PL, VOL_UNIT } from '../formowanie/linia.js';
import { DZIEL } from './geometria.js';
import { DZ_KANAL, DZ_MARK, WZ_RUCH, ZW_BRYLY, ZW_MARK } from './bryly.js';
import { NOZ, edgeAge } from './model.js';
import { KR, KR_CAP, KR_N, KR_ST, SAN, SAN_N, SAN_ST, ZW, ZW_N, ZW_ST } from './zwijanie.js';
import { MANDREL_READY_X, S_TAN, TWIST_FRAMES, ZWIJ, coilAngle, sAtTwistX, twistRate } from './zwijanieGeom.js';
import { RIB_CAP, RIB_STRIDE, createRibbonFrames, createRibbonGeometry, createRibbonMaterial } from './tasmaKreguTSL.js';
import { KREG_CAP, KREG_RODZAJ, KREG_STRIDE, createCoilGeometry, createCoilMaterial } from './kregTSL.js';
import { POLE_RODZAJ } from './poleTSL.js';
import { wytopNodes } from '../wytop/wspolneTSL.js';

const MS = METAL_FIZ[0];
const MC = METAL_FIZ[1];
const MA = METAL_FIZ[2];
// (bateria, etap 1) różnice glin − stal jako stałe modułu (bez odczytu pól zamrożonego wiersza `METAL_FIZ` w pętlach)
const A_T0 = MA.T0 - MS.T0, A_T1 = MA.T1 - MS.T1, A_KMETAL = MA.kMetal - MS.kMetal;
/** (bateria, etap 1) udział glinu bieżącego rekordu (wstęga, ogon, krąg) — czytają go `tNorm`, `dTn`, `kMetal`; przy 0 bez zmian. */
let AL = 0;
const PC_K = VOL_UNIT / PASMO.A0;
const WRAP = 1048576;
const TAU = Math.PI * 2;
const C = ZWIJ.coil;
const tNorm = (Tk, cu) => { const T0 = MS.T0 + (MC.T0 - MS.T0) * cu + A_T0 * AL; const T1 = MS.T1 + (MC.T1 - MS.T1) * cu + A_T1 * AL; return (Tk - T0) / (T1 - T0); };
const dTn = (cu) => (MS.T1 + (MC.T1 - MS.T1) * cu + A_T1 * AL) - (MS.T0 + (MC.T0 - MS.T0) * cu + A_T0 * AL);
const kMetal = (cu) => MS.kMetal + (MC.kMetal - MS.kMetal) * cu + A_KMETAL * AL;
/** Szybkość skrętu odniesienia (szczyt na środku skrętarki) [rad/j.]. */
const PSI_REF = (Math.PI / 2) * 1.875 / (ZWIJ.twist.x1 - ZWIJ.twist.x0);
const TWIST_S = Float64Array.from(TWIST_FRAMES, (x) => sAtTwistX(x));
const AWAY = 1e6;
/** Prędkość taśmy przy Q_nom [j./s] (jasność pola ∝ prędkość). */
const V_REF = 334;

export class ZwijanieObraz {
  /**
   * @param {object} o
   * @param {import('three').Group} o.root  grupa w układzie komory
   * @param {object} o.U                     uniformy wytopu
   * @param {object} o.LM                    uniformy metalu linii
   * @param {object} o.zl                    obraz otoczenia (`OU.pole`, `OU.ruch`)
   */
  constructor({ root, U: U0, LM, zl }) {
    this.zl = zl;
    this.U = U0;
    const U = wytopNodes();
    this.frames = createRibbonFrames();
    this.rData = new Float32Array(RIB_CAP * RIB_STRIDE);
    this.rBuf = new THREE.InstancedInterleavedBuffer(this.rData, RIB_STRIDE);
    const rg = createRibbonGeometry();
    const rm = createRibbonMaterial(U, LM, this.frames.node, this.rBuf);
    for (const k of Object.keys(rm.attrs)) rg.setAttribute(k, rm.attrs[k]);
    this.rg = rg;
    this.ribbon = new THREE.Mesh(rg, rm.material);
    this.ribbon.name = 'Zwijanie_wstega';
    this.ribbon.frustumCulled = false;
    root.add(this.ribbon);
    this.cData = new Float32Array(KREG_CAP * KREG_STRIDE);
    this.cBuf = new THREE.InstancedInterleavedBuffer(this.cData, KREG_STRIDE);
    const cg = createCoilGeometry();
    const cm = createCoilMaterial(U, LM, this.cBuf);
    for (const k of Object.keys(cm.attrs)) cg.setAttribute(k, cm.attrs[k]);
    this.cg = cg;
    this.coils = new THREE.Mesh(cg, cm.material);
    this.coils.name = 'Zwijanie_kregi';
    this.coils.frustumCulled = false;
    root.add(this.coils);
    for (const m of [this.ribbon, this.coils]) m.userData.wytop = U0;
    this.nr = 0;
    this.nc = 0;
    // stan dla harnessu: koniec taśmy wstęgi i krąg na stycznej (wzór, T) w ostatniej klatce — test „bez szwu”
    this.seam = new Float64Array(8);
  }

  setLayers(layer) { this.ribbon.layers.set(layer); this.coils.layers.set(layer); }
  /** Siatki instancji (rozgrzewka z wariantem licznika ≥ 2). */
  warmupInstanced() { return [this.ribbon, this.coils]; }

  _rib(k, sa, sb, mK, dK, Tb, Ta, cu, xi, eF, sF, kF, capF, eR, sR, kR, capR) {
    const d = this.rData;
    const o = k * RIB_STRIDE;
    d[o] = sa; d[o + 1] = sb; d[o + 2] = mK; d[o + 3] = dK;
    d[o + 4] = Tb; d[o + 5] = Ta; d[o + 6] = cu; d[o + 7] = xi;
    d[o + 8] = eF; d[o + 9] = sF; d[o + 10] = kF; d[o + 11] = capF;
    d[o + 12] = eR; d[o + 13] = sR; d[o + 14] = kR; d[o + 15] = capR;
    d[o + 16] = AL; d[o + 17] = 0; d[o + 18] = 0; d[o + 19] = 0;
  }
  _coil(k, x, y, z, phi, r0, Th, H, kind, mK, dK, cu, xi, Tin, L, eH, sH, eT, sT, field, rOut, KS, q) {
    const d = this.cData;
    const o = k * KREG_STRIDE;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = phi;
    d[o + 4] = r0; d[o + 5] = Th; d[o + 6] = H; d[o + 7] = kind;
    d[o + 8] = mK; d[o + 9] = dK; d[o + 10] = cu; d[o + 11] = xi;
    d[o + 12] = Tin; d[o + 13] = L; d[o + 14] = eH; d[o + 15] = sH;
    d[o + 16] = eT; d[o + 17] = sT; d[o + 18] = field; d[o + 19] = rOut;
    for (let b = 0; b < 12; b++) d[o + 20 + b] = KS && q >= 0 && b < C.bins ? tNorm(KS[q + KR.T0 + b] > 0 ? KS[q + KR.T0 + b] : 300, cu) : 0;
    for (let b = 32; b < KREG_STRIDE; b++) d[o + b] = 0;
    // (bateria, etap 1) iI.x — udział glinu kręgu (trzpień i piasta: 0)
    d[o + 32] = KS ? AL : 0;
  }

  /**
   * Klatka: `model` — dzielenie (`createDivider`, `model.coiler`), `line` — linia, `alpha` — ułamek kroku, `dt` — krok
   * strony [s]. Zwraca liczbę dopisanych pól ruchomych (`field` — wołający: obraz dzielenia, kaptury pola kręgów).
   */
  frame(model, line, alpha, dt) {
    AL = 0;
    const Z = model.coiler.view;
    const ZS = Z.zw;
    const KS = Z.kr;
    const SS = Z.san;
    const ZR = model.view.zr;
    const adv = alpha * dt;
    const tNow = model.time + adv;
    const route = ZR[0];
    const target = ZR[1];
    // --- WSTĘGA: pasmo linii trasą zwijarek, ogon kręgu ---
    let nr = 0;
    if (line && route === 1 && line.view.ring[1] > 0) {
      const SL = line.view.slices;
      const n = line.view.ring[1];
      const o0 = line.sliceOffset(0);
      const sF = SL[o0 + PL.s];
      const uF = SL[o0 + PL.u];
      const winding = target >= 0 && ZS[target * ZW_N + ZW.st] === ZW_ST.ZWIJA;
      const sT = target >= 0 ? S_TAN[target] : 1e9;
      const sb = winding ? sT : Math.min(sT, sF + uF * adv);
      const sa = ZWIJ.x0;
      if (sb > sa + 0.5) {
        const cu = SL[o0 + PL.x];
        AL = SL[o0 + PL.al];
        const dens = SL[o0 + PL.m] / Math.max(1e-6, sF - line.sliceTop(0));
        const m = SL[o0 + PL.m0] + (winding ? uF * adv * dens : 0);
        // T przy s_a (3610): plaster pod tym miejscem
        let Ta = SL[o0 + PL.T];
        for (let i = 0; i < n; i++) { const o = line.sliceOffset(i); if (SL[o + PL.s] >= sa && line.sliceTop(i) <= sa) { Ta = SL[o + PL.T]; break; } }
        let eF = 0; let sFa = 0; let kF = 0;
        const LS = line.stan;
        if (!winding && LS[LIN_STAN.cutFront] > 0) {
          // brzeg cięcia na czole (jak czoło pasma w obrazie dzielenia: wiek w środku brzegu i zmiana wzdłuż brzegu)
          const NZ = model.view.noz;
          eF = LS[LIN_STAN.cutDT0] / dTn(cu);
          sFa = edgeAge(tNow - LS[LIN_STAN.cutT] + 0.5 * NZ[NOZ.swT], cu, AL);
          kF = -kMetal(cu) * NZ[NOZ.swD] * NZ[NOZ.swT] / (200 * DZIEL.edge.tau);
        }
        this._rib(nr++, sa, sb, (m * PC_K) % WRAP, dens * PC_K, tNorm(SL[o0 + PL.T], cu), tNorm(Ta, cu), cu, SL[o0 + PL.xi], eF, sFa, kF, winding ? 0 : 1, 0, 0, 0, 0);
        this.seam[0] = sb; this.seam[1] = (m * PC_K) % WRAP; this.seam[2] = tNorm(SL[o0 + PL.T], cu);
      }
    }
    for (let k = 0; k < 2 && nr < RIB_CAP; k++) {
      const o = k * ZW_N;
      if (ZS[o + ZW.st] !== ZW_ST.OGON || ZS[o + ZW.tailL] <= 0) continue;
      const c = ZS[o + ZW.coil];
      if (c < 0) continue;
      const q = c * KR_N;
      const cu = ZS[o + ZW.tailCu];
      AL = Z.zwAl ? Z.zwAl[k] : 0;
      const v = ZS[o + ZW.tailV];
      const sb = S_TAN[k];
      const sa = Math.min(sb - 0.5, ZS[o + ZW.tailS] + v * adv);
      const dens = KS[q + KR.units] / Math.max(1e-6, KS[q + KR.L]);
      const m = KS[q + KR.m0End] + v * adv * dens;
      const f = 1 - ZS[o + ZW.tailL] / Math.max(1e-6, ZS[o + ZW.tailLen0]);
      const Tb = ZS[o + ZW.tailT0] + (ZS[o + ZW.tailT1] - ZS[o + ZW.tailT0]) * f;
      const eR = ZS[o + ZW.tailDT] / dTn(cu);
      const sR = edgeAge(tNow - ZS[o + ZW.tailTc], cu, AL);
      this._rib(nr++, sa, sb, (m * PC_K) % WRAP, dens * PC_K, tNorm(Tb, cu), tNorm(ZS[o + ZW.tailT1], cu), cu, ZS[o + ZW.tailXi], 0, 0, 0, 0, eR, sR, 0, 1);
    }
    this.nr = nr;
    this.rg.instanceCount = nr;
    this.ribbon.visible = nr > 0;
    if (nr > 0) zbierzZakres(this.rBuf, 0, nr * RIB_STRIDE);
    // --- KRĘGI, TRZPIENIE, PIASTY ---
    let nc = 0;
    for (let c = 0; c < KR_CAP && nc < KREG_CAP; c++) {
      const q = c * KR_N;
      const st = KS[q + KR.st];
      if (st === KR_ST.WOLNY) continue;
      const k = KS[q + KR.zw];
      const o = k * ZW_N;
      const cu = KS[q + KR.cu];
      AL = Z.krAl ? Z.krAl[c] : 0;
      const onM = st === KR_ST.TRZPIEN;
      const zst = ZS[o + ZW.st];
      const wind = onM && (zst === ZW_ST.ZWIJA || zst === ZW_ST.OGON);
      // nawijanie w ułamku kroku: długość, kąt i wzór końca rosną z prędkością taśmy
      const v = wind ? (zst === ZW_ST.OGON ? ZS[o + ZW.tailV] : model.view.noz[NOZ.vs]) : 0;
      const dl = wind ? v * adv : 0;
      const L = KS[q + KR.L] + dl;
      const Th = coilAngle(L);
      const dens = KS[q + KR.units] / Math.max(1e-6, KS[q + KR.L]);
      const phi = onM ? KS[q + KR.phi] - KS[q + KR.phiOff] + (wind ? Th - KS[q + KR.Th] : ZS[o + ZW.om] * adv) : KS[q + KR.phi] - KS[q + KR.phiOff];
      const x = KS[q + KR.x] + KS[q + KR.vx] * adv;
      const z = KS[q + KR.z] + KS[q + KR.vz] * adv;
      const eH = KS[q + KR.tHead] >= 0 ? KS[q + KR.dTHead] / dTn(cu) : 0;
      const sH = KS[q + KR.tHead] >= 0 ? edgeAge(tNow - KS[q + KR.tHead], cu, AL) : 0;
      const eT = KS[q + KR.tTail] > 0 ? KS[q + KR.dTTail] / dTn(cu) : 0;
      const sTl = KS[q + KR.tTail] > 0 ? edgeAge(tNow - KS[q + KR.tTail], cu, AL) : 0;
      const Tin = wind ? tNorm(KS[q + KR.Tin], cu) : 0;
      this._coil(nc++, x, C.y0, z, phi, C.r0, Th, C.y1 - C.y0, KREG_RODZAJ.KRAG, ((KS[q + KR.m0End] + dl * dens) * PC_K) % WRAP, dens * PC_K, cu, KS[q + KR.xi],
        Tin, L, eH, sH, eT, sTl, onM ? Math.max(0.15, ZS[o + ZW.field]) : 0, 0, KS, q);
      if (wind) { this.seam[3] = ((KS[q + KR.m0End] + dl * dens) * PC_K) % WRAP; this.seam[4] = L; this.seam[5] = Th; }
    }
    for (let k = 0; k < 2 && nc + 2 <= KREG_CAP; k++) {
      const o = k * ZW_N;
      const c = ZS[o + ZW.coil];
      const off = c >= 0 ? KS[c * KR_N + KR.phiOff] : ZS[o + ZW.phiOffLast];
      const phi = ZS[o + ZW.phi] + ZS[o + ZW.om] * adv - off;
      const x = ZS[o + ZW.x] + ZS[o + ZW.vx] * adv;
      const hy = ZS[o + ZW.hy] + ZS[o + ZW.vhy] * adv;
      const yP = ZW_BRYLY.cart.plateY + ZS[o + ZW.plate];
      const zT = ZWIJ.Z[k].zT;
      const field = ZS[o + ZW.field];
      this._coil(nc++, x, yP + hy, zT, phi, C.r0, 0, ZW_BRYLY.arm.hub.y0 - yP, KREG_RODZAJ.TRZPIEN, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, field, C.r0 - 0.5, null, -1);
      this._coil(nc++, x, ZW_BRYLY.arm.hub.y0 + hy, zT, phi, C.r0, 0, ZW_BRYLY.arm.hub.y1 - ZW_BRYLY.arm.hub.y0, KREG_RODZAJ.PIASTA, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, ZW_BRYLY.arm.hub.r, null, -1);
    }
    this.nc = nc;
    this.cg.instanceCount = nc;
    this.coils.visible = nc > 0;
    if (nc > 0) zbierzZakres(this.cBuf, 0, nc * KREG_STRIDE);
    // --- GRUPY RUCHU otoczenia: wózki głowic (x), ramiona (x, y), wózki kręgów (x, talerz), sanie (z) ---
    const RA = this.zl.OU.ruch.array;
    for (let k = 0; k < 2; k++) {
      const o = k * ZW_N;
      const dx = ZS[o + ZW.x] + ZS[o + ZW.vx] * adv - MANDREL_READY_X;
      const hy = ZS[o + ZW.hy] + ZS[o + ZW.vhy] * adv;
      RA[ZW_MARK.carriage[k]].set(dx, 0, 0, 0);
      RA[ZW_MARK.arm[k]].set(dx, hy, 0, 0);
      RA[ZW_MARK.cart[k]].set(ZS[o + ZW.cx] + ZS[o + ZW.cvx] * adv - MANDREL_READY_X, ZS[o + ZW.plate], 0, 0.1);
      const s = k * SAN_N;
      const hold = SS[s + SAN.st] === SAN_ST.TRZYMA || SS[s + SAN.st] === SAN_ST.WYJAZD;
      RA[ZW_MARK.sled[k]].set(0, 0, SS[s + SAN.dz] + SS[s + SAN.vz] * adv, hold ? 0.55 : 0.06);
    }
    // (poprawki: grupy 16–19 — wózki chwytu arkuszy, `DzielenieObraz`)
    for (let g = 14; g < WZ_RUCH; g++) RA[g].set(AWAY, 0, 0, 0);
    // --- KANAŁY POLA: ramy skrętarki (siła skrętu tam, gdzie jest taśma), prowadnica, palce pola, bramy kręgów ---
    const P = this.zl.OU.pole.array;
    let sLo = 1e9; let sHi = -1e9;
    const vS = model.view.noz[NOZ.vs];
    if (line && route === 1 && line.view.ring[1] > 0) {
      const sF = line.view.slices[line.sliceOffset(0) + PL.s];
      sLo = ZWIJ.x0; sHi = sF + 60;          // pole zapala się odcinkami PRZED czołem
    }
    let tLo = 1e9; let tHi = -1e9;
    for (let k = 0; k < 2; k++) { const o = k * ZW_N; if (ZS[o + ZW.st] === ZW_ST.OGON) { tLo = Math.min(tLo, ZS[o + ZW.tailS] - 30); tHi = Math.max(tHi, S_TAN[k]); } }
    const vk = Math.max(0.3, Math.min(1.5, vS / V_REF));
    const ch = (i, v) => { const e = P[i >> 2]; if ((i & 3) === 0) e.x = v; else if ((i & 3) === 1) e.y = v; else if ((i & 3) === 2) e.z = v; else e.w = v; };
    for (let i = 0; i < TWIST_S.length; i++) {
      const s = TWIST_S[i];
      const on = (s >= sLo && s <= sHi) || (s >= tLo && s <= tHi) ? 1 : 0;
      ch(DZ_KANAL.skret0 + i, on ? (0.18 + 0.82 * Math.min(1, Math.abs(twistRate(s)) / PSI_REF)) * vk * 0.95 : 0.03);
    }
    const guideOn = sHi > S_TAN[0] - 900 || tHi > 0;
    ch(DZ_KANAL.prowadnica, guideOn ? 0.5 * vk : 0.03);
    for (let k = 0; k < 2; k++) ch(DZ_KANAL.zwijarka0 + k, Math.min(1.2, ZS[k * ZW_N + ZW.field] * 1.4) + 0.03);
    let gate = 0.05;
    for (let k = 0; k < 2; k++) if (SS[k * SAN_N + SAN.st] === SAN_ST.WYJAZD) gate = 0.6;
    ch(DZ_KANAL.bramaKregow, gate);
  }

  /**
   * Kaptury pola kręgów na saniach (partia pola ruchomego obrazu dzielenia): dopisuje rekordy od `nf` przez `put(k, cx,
   * cy, cz, hx, hy, hz, rodzaj, jasność, postęp, x0, podziałka)`, zwraca nową liczbę.
   */
  fields(model, alpha, dt, nf, cap, put) {
    const KS = model.coiler.view.kr;
    const adv = alpha * dt;
    for (let c = 0; c < KR_CAP && nf < cap; c++) {
      const q = c * KR_N;
      const st = KS[q + KR.st];
      if ((st !== KR_ST.SANIE && st !== KR_ST.WYJAZD) || KS[q + KR.hood] <= 0.001) continue;
      const R = KS[q + KR.rc] + C.t / 2 + 6;
      const x = KS[q + KR.x];
      const z = KS[q + KR.z] + KS[q + KR.vz] * adv;
      const closing = KS[q + KR.hood] < 1;
      put(nf++, x, (C.y0 + C.y1) / 2 + 4, z, R, (C.y1 - C.y0) / 2 + 8, R, POLE_RODZAJ.POKRYWA, closing ? 0.8 : 0.32, KS[q + KR.hood], 0, 1);
    }
    return nf;
  }
}
void TAU;
