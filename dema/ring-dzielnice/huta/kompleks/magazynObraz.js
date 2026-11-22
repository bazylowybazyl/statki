// HUTA — KOMPLEKS, RUNDA 2, ETAP 2: OBRAZ MAGAZYNU WYROBÓW — ruchome bryły i wyroby TYMI SAMYMI PARTIAMI co w hali
// (moduł renderu: stan z argumentów, bez `window` i DOM; klatka bez alokacji).
//
// Trzy siatki na MATERIAŁACH ELEMENTU dzielenia (0 nowych materiałów; własne bufory instancji):
//   • partia prostopadłościanów chwytaków (`chwytakTSL.js`): suwnice bramowe (dźwigary, nogi, wózek, kolumna, głowica pola
//     — lico świeci z pola chwytu modelu), platformy podnośników, ramy kaset (dno, słupki, belki końcowe);
//   • partia arkuszy (`arkuszTSL.js`): arkusze kaset na sztorc — rekord jak `DzielenieObraz.fill` (żar `cleanGlow` z T
//     węzłów: świeże żarzą się, najstarsze są jasną czystą stalą);
//   • partia kręgów (`kregTSL.js`): kręgi osią pionowo (z góry spirala), T zwojów z modelu.
// Stan: model magazynu (`magazyn.js`) — położenie środka spodu wyrobu (kompleks, K-7), prędkość i przyspieszenie (ułamek
// kroku: p + v · adv + a · adv² / 2), kopie arkuszy kaset (położenia względem środka spodu kasety w układzie komory) i
// rekordy kręgów. Grupa `root` w układzie komory (xk = x − XC, zk = z − ZC, yk = y + YK).
// AGENT: rekord arkusza liczy się jak w `DzielenieObraz.fill` / `OdbiorObraz`, rekord kręgu jak w `ZwijanieObraz.frame`
// — zmiana wzoru tam = zmiana tutaj.
import * as THREE from 'three';
import { zbierzZakres } from '../../../../src/3d/zakresyWysylki.js';
import { METAL_FIZ, PASMO, VOL_UNIT } from '../formowanie/linia.js';
import { ARK, ARK_CAP, ARK_N, edgeAge } from '../dzielenie/model.js';
import { DZIEL, KASETA } from '../dzielenie/geometria.js';
import { KR, KR_N } from '../dzielenie/zwijanie.js';
import { ZWIJ, coilAngle } from '../dzielenie/zwijanieGeom.js';
import { ARK_STRIDE, createSheetGeometry } from '../dzielenie/arkuszTSL.js';
import { KREG_RODZAJ, KREG_STRIDE, createCoilGeometry } from '../dzielenie/kregTSL.js';
import { CHW_RODZAJ, CHW_STRIDE, createGripperGeometry } from '../dzielenie/chwytakTSL.js';
import { HALA_K, KOMPLEKS, MAGAZYN } from './uklad.js';
import { IS, IS_N, LF, LF_CAP, LF_N, MG, MG_CAP, MG_N, MG_ST, SH_N, SW, SW_CAP, SW_N } from './magazyn.js';

const MS = METAL_FIZ[0];
const MC = METAL_FIZ[1];
const PC_K = VOL_UNIT / PASMO.A0;
const WRAP = 1048576;
const XC = KOMPLEKS.XC;
const ZC = KOMPLEKS.ZC;
const YK = KOMPLEKS.YK;
const NS = KASETA.n;
const SWG = MAGAZYN.suwnica;
const kMetal = (cu) => MS.kMetal + (MC.kMetal - MS.kMetal) * cu;
const edgeSlope = (sw, cu) => -kMetal(cu) * sw / (200 * DZIEL.edge.tau);
const T0n = (cu) => MS.T0 + (MC.T0 - MS.T0) * cu;
const dTn = (cu) => (MS.T1 + (MC.T1 - MS.T1) * cu) - T0n(cu);
const tNorm = (Tk, cu) => (Tk - T0n(cu)) / dTn(cu);
/** Barwy liniowe (jak chwytaki: żółć maszyn, stal, obudowa) i ciemniejsza farba wózka. */
const YELLOW = [0.5, 0.33, 0.04];
const STEEL = [0.14, 0.145, 0.158];
const HOUSING = [0.085, 0.088, 0.098];
const ORANGE = [0.42, 0.2, 0.03];

/** Pojemności partii magazynu. */
export const MAG_BOX_CAP = 320;
export const MAG_SHEET_CAP = 8 * 26;
export const MAG_COIL_CAP = 32;

export class MagazynObraz {
  /**
   * @param {object} o
   * @param {import('three').Group} o.root  grupa w układzie komory (ta sama co obraz wytopu i dzielenia)
   * @param {object} o.dz                    obraz dzielenia (`DzielenieObraz`): materiały partii arkuszy, kręgów, chwytaków
   */
  constructor({ root, dz }) {
    this.dz = dz;
    const mk = (geo, data, stride, names, material, name) => {
      const buf = new THREE.InstancedInterleavedBuffer(data, stride);
      names.forEach((n, i) => geo.setAttribute(n, new THREE.InterleavedBufferAttribute(buf, 4, 4 * i)));
      const mesh = new THREE.Mesh(geo, material);
      mesh.name = name;
      mesh.frustumCulled = false;
      root.add(mesh);
      return { buf, mesh, geo };
    };
    this.bData = new Float32Array(MAG_BOX_CAP * CHW_STRIDE);
    this.sData = new Float32Array(MAG_SHEET_CAP * ARK_STRIDE);
    this.cData = new Float32Array(MAG_COIL_CAP * KREG_STRIDE);
    this.B = mk(createGripperGeometry(), this.bData, CHW_STRIDE, ['iA', 'iB', 'iC'], dz.grippers.material, 'Magazyn_bryly');
    this.S = mk(createSheetGeometry(), this.sData, ARK_STRIDE, ['iA', 'iB', 'iC', 'iD', 'iE', 'iF', 'iG'], dz.mesh.material, 'Magazyn_arkusze');
    this.C = mk(createCoilGeometry(), this.cData, KREG_STRIDE, ['iA', 'iB', 'iC', 'iD', 'iE', 'iF', 'iG', 'iH'], dz.zw.coils.material, 'Magazyn_kregi');
    this.meshes = [this.B.mesh, this.S.mesh, this.C.mesh];
    // ξ łuski resztkowej arkuszy (obraz dzielenia liczy ją przy rozdzieleniu): kopia, póki ciało jest w kasecie; przy
    // pierwszym widoku wyrobu — do jego miejsca w puli magazynu (slot ciała bywa potem użyty od nowa)
    this.xrKeep = new Float32Array(ARK_CAP);
    this.xr = new Float32Array(MG_CAP * NS);
    this.seenId = new Float64Array(MG_CAP).fill(-1);
    this.stats = { bryly: 0, arkusze: 0, kregi: 0, kasety: 0 };
    this.fieldGlow = new Float64Array(SW_CAP);
    this.slideGlow = new Float64Array(MG_CAP);
  }

  setLayers(layer) { for (const m of this.meshes) m.layers.set(layer); }
  /** Siatki instancji (rozgrzewka z wariantem licznika ≥ 2). */
  warmupInstanced() { return this.meshes.slice(); }

  _box(k, cx, cy, cz, hx, hy, hz, kind, glow, C) {
    const d = this.bData;
    const o = k * CHW_STRIDE;
    d[o] = cx; d[o + 1] = cy; d[o + 2] = cz; d[o + 3] = kind;
    d[o + 4] = Math.max(0.05, hx); d[o + 5] = Math.max(0.05, hy); d[o + 6] = Math.max(0.05, hz); d[o + 7] = glow;
    d[o + 8] = C[0]; d[o + 9] = C[1]; d[o + 10] = C[2]; d[o + 11] = 0;
  }

  /**
   * Klatka: `mag` — model magazynu, `divider` — dzielenie (czas brzegów cięcia, ξ arkuszy), `adv` — ułamek kroku [s],
   * `dt` — czas klatki [s] (wygładzenie lica pola).
   */
  frame(mag, divider, adv, dt = 0) {
    const V = mag.view;
    const P = V.p;
    const st = this.stats;
    const dz = this.dz;
    const tNow = divider ? divider.time + adv : 0;
    // ξ arkuszy w kasetach dzielenia (kopie; stany 3…5 — kaseta, odbiór, wyjazd)
    if (divider) {
      const B = divider.view.bodies;
      for (let i = 0; i < ARK_CAP; i++) if (B[i * ARK_N + ARK.st] >= 3 && B[i * ARK_N + ARK.st] <= 5) this.xrKeep[i] = dz.xr[i];
    }
    const a2 = 0.5 * adv * adv;
    let nb = 0;
    let ns = 0;
    let nc = 0;
    st.kasety = 0;
    // --- WYROBY ---
    for (let i = 0; i < MG_CAP; i++) {
      const o = i * MG_N;
      if (P[o + MG.st] === MG_ST.WOLNY) continue;
      const xk = P[o + MG.x] + P[o + MG.vx] * adv + P[o + MG.ax] * a2 - XC;
      const yk = P[o + MG.y] + P[o + MG.vy] * adv + P[o + MG.ay] * a2 + YK;
      const zk = P[o + MG.z] + P[o + MG.vz] * adv + P[o + MG.az] * a2 - ZC;
      if (P[o + MG.typ] === 0) {
        // rama kasety: dno (obudowa), słupki narożne i belki końcowe (żółć)
        if (nb + 7 <= MAG_BOX_CAP) {
          const hx = 0.5 * (KASETA.x1 - KASETA.x0);
          const hz = 0.5 * (KASETA.z1 - KASETA.z0);
          const H = KASETA.y1 - KASETA.y0;
          this._box(nb++, xk, yk + 5, zk, hx, 5, hz, CHW_RODZAJ.STAL, 0, HOUSING);
          for (let sx = -1; sx <= 1; sx += 2) {
            for (let sz = -1; sz <= 1; sz += 2) this._box(nb++, xk + sx * (hx - 10), yk + 10 + (H - 10) / 2, zk + sz * (hz - 5), 10, (H - 10) / 2, 5, CHW_RODZAJ.FARBA, 0, YELLOW);
            this._box(nb++, xk + sx * (hx - 10), yk + H - 5, zk, 10, 5, hz, CHW_RODZAJ.FARBA, 0, YELLOW);
          }
          st.kasety++;
        }
        // arkusze: kopie rekordów (położenie względem środka spodu kasety)
        const id = P[o + MG.id];
        const n = P[o + MG.n] | 0;
        if (this.seenId[i] !== id) {
          this.seenId[i] = id;
          for (let j = 0; j < n; j++) { const b = V.sh[(i * NS + j) * SH_N + ARK_N + 1] | 0; this.xr[i * NS + j] = b >= 0 ? this.xrKeep[b] : 0; }
        }
        for (let j = 0; j < n && ns < MAG_SHEET_CAP; j++) {
          const S = V.sh;
          const q = (i * NS + j) * SH_N;
          const cu = S[q + ARK.cu];
          const T0 = T0n(cu);
          const dT = dTn(cu);
          const tcB = S[q + ARK.tcB];
          const tcF = S[q + ARK.tcF];
          const swB = S[q + ARK.swB];
          const swF = S[q + ARK.swF];
          const d = this.sData;
          const e = ns * ARK_STRIDE;
          d[e] = xk + S[q + ARK.x]; d[e + 1] = yk + S[q + ARK.y]; d[e + 2] = zk + S[q + ARK.z] + S[q + ARK_N]; d[e + 3] = S[q + ARK.len];
          d[e + 4] = 0.5 * S[q + ARK.wB]; d[e + 5] = 0.5 * S[q + ARK.wF]; d[e + 6] = 0.25 * (S[q + ARK.tB] + S[q + ARK.tF]); d[e + 7] = 0;
          d[e + 8] = (S[q + ARK.T0] - T0) / dT; d[e + 9] = (S[q + ARK.T1] - T0) / dT; d[e + 10] = (S[q + ARK.T2] - T0) / dT; d[e + 11] = (S[q + ARK.T3] - T0) / dT;
          d[e + 12] = tcB >= 0 ? S[q + ARK.dTB] / dT : 0; d[e + 13] = tcB >= 0 ? edgeAge(tNow - tcB + 0.5 * Math.abs(swB), cu) : 0;
          d[e + 14] = tcF >= 0 ? S[q + ARK.dTF] / dT : 0; d[e + 15] = tcF >= 0 ? edgeAge(tNow - tcF + 0.5 * Math.abs(swF), cu) : 0;
          d[e + 16] = (S[q + ARK.m0F] * PC_K) % WRAP; d[e + 17] = S[q + ARK.dens] * PC_K; d[e + 18] = S[q + ARK.xi]; d[e + 19] = cu;
          d[e + 20] = this.xr[i * NS + j]; d[e + 21] = Math.min(Math.PI / 2, S[q + ARK.th]); d[e + 22] = 0; d[e + 23] = 0;
          d[e + 24] = tcB >= 0 ? edgeSlope(swB, cu) : 0; d[e + 25] = tcF >= 0 ? edgeSlope(swF, cu) : 0; d[e + 26] = 0; d[e + 27] = 0;
          ns++;
        }
      } else if (nc < MAG_COIL_CAP) {
        // krąg (rekord jak `ZwijanieObraz` — krąg poza trzpieniem)
        const R = V.cr;
        const q = i * KR_N;
        const cu = R[q + KR.cu];
        const L = R[q + KR.L];
        const dens = R[q + KR.units] / Math.max(1e-6, L);
        const eH = R[q + KR.tHead] >= 0 ? R[q + KR.dTHead] / dTn(cu) : 0;
        const sH = R[q + KR.tHead] >= 0 ? edgeAge(tNow - R[q + KR.tHead], cu) : 0;
        const eT = R[q + KR.tTail] > 0 ? R[q + KR.dTTail] / dTn(cu) : 0;
        const sT = R[q + KR.tTail] > 0 ? edgeAge(tNow - R[q + KR.tTail], cu) : 0;
        const d = this.cData;
        const e = nc * KREG_STRIDE;
        d[e] = xk; d[e + 1] = yk; d[e + 2] = zk; d[e + 3] = R[q + KR.phi] - R[q + KR.phiOff];
        d[e + 4] = ZWIJ.coil.r0; d[e + 5] = coilAngle(L); d[e + 6] = ZWIJ.coil.y1 - ZWIJ.coil.y0; d[e + 7] = KREG_RODZAJ.KRAG;
        d[e + 8] = (R[q + KR.m0End] * PC_K) % WRAP; d[e + 9] = dens * PC_K; d[e + 10] = cu; d[e + 11] = R[q + KR.xi];
        d[e + 12] = 0; d[e + 13] = L; d[e + 14] = eH; d[e + 15] = sH;
        d[e + 16] = eT; d[e + 17] = sT; d[e + 18] = 0; d[e + 19] = 0;
        for (let b = 0; b < 12; b++) d[e + 20 + b] = b < ZWIJ.coil.bins ? tNorm(R[q + KR.T0 + b] > 0 ? R[q + KR.T0 + b] : 300, cu) : 0;
        for (let b = 32; b < KREG_STRIDE; b++) d[e + b] = 0;
        nc++;
      }
    }
    // --- (runda 2, etap 4) PRZESUWY: odcinek szyny pola pod wyrobem w ruchu — lico świeci z siły napędu |m · a|
    // (wygładzone τ 0,5 s, pod progiem poświaty: rozpędzanie i hamowanie widać, w biegu ustalonym gaśnie); odcinek
    // o 80 j. dłuższy z każdej strony od wyrobu (spod wyrobu z góry widać końce)
    {
      const ks = 1 - Math.exp(-(dt > 0 ? dt : 0) / 0.5);
      for (let i = 0; i < MG_CAP; i++) {
        const o = i * MG_N;
        const moving = P[o + MG.st] === MG_ST.PRZESUW;
        const tgt = moving ? 0.32 * Math.min(1, Math.sqrt(P[o + MG.ax] * P[o + MG.ax] + P[o + MG.az] * P[o + MG.az]) / MAGAZYN.przesuw.lim[1]) : 0;
        this.slideGlow[i] += (tgt - this.slideGlow[i]) * ks;
        const B = P[o + MG.typ] === 0 ? MAGAZYN.K : MAGAZYN.R;
        // po zatrzymaniu odcinek gaśnie na miejscu (wyrób jeszcze na pokładzie), nie znika skokiem
        const show = moving || (this.slideGlow[i] > 0.004 && P[o + MG.st] !== MG_ST.WOLNY && Math.abs(P[o + MG.y] - B.deckY) < 1);
        if (!show || nb + 2 > MAG_BOX_CAP) continue;
        const xk = P[o + MG.x] + P[o + MG.vx] * adv + P[o + MG.ax] * a2 - XC;
        const zk = P[o + MG.z] + P[o + MG.vz] * adv + P[o + MG.az] * a2 - ZC;
        const yk = B.deckY + YK + 2;
        const g = Math.min(0.9, this.slideGlow[i]);
        if (Math.abs(P[o + MG.ex]) > 0.5) {
          // wzdłuż toru kaset: szyny w z ± (hz − 20)
          for (let sz = -1; sz <= 1; sz += 2) this._box(nb++, xk, yk, zk + sz * (B.hz - 20), B.hx + 80, 2, 9, CHW_RODZAJ.SZCZEKA, g, HOUSING);
        } else if (B.typ === 0) {
          for (let sx = -1; sx <= 1; sx += 2) this._box(nb++, xk + sx * (B.hx - 60), yk, zk, 9, 2, B.hz + 80, CHW_RODZAJ.SZCZEKA, g, HOUSING);
        } else {
          for (let sx = -1; sx <= 1; sx += 2) this._box(nb++, xk + sx * 90, yk, zk, 10, 2, B.hz + 80, CHW_RODZAJ.SZCZEKA, g, HOUSING);
        }
      }
    }
    // --- (runda 2, etap 4) STOŁY WYDAWANIA: stół (wierzch = spód wyrobu), tłok do pokładu, dwie klapy zawiasowe na długich
    // krawędziach szybu (liść w czterech odcinkach — obrót z poziomu do pionu)
    {
      const IV = V.is;
      const T = MAGAZYN.stol.leafT;
      const yHinge = MAGAZYN.floorY + YK;
      const deck = HALA_K.deckY + YK;
      for (let s = 0; s * IS_N < IV.length && nb + 10 <= MAG_BOX_CAP; s++) {
        const o = s * IS_N;
        const B = IV[o + IS.bay] === 0 ? MAGAZYN.K : MAGAZYN.R;
        const x = IV[o + IS.x] - XC;
        const z = IV[o + IS.z] - ZC;
        const y = IV[o + IS.y] + IV[o + IS.vy] * adv + IV[o + IS.ay] * a2 + YK;
        this._box(nb++, x, y - 8, z, B.hx + 14, 8, B.hz + 14, CHW_RODZAJ.STAL, 0, STEEL);
        this._box(nb++, x, 0.5 * (deck + y - 16), z, 16, Math.max(1, 0.5 * (y - 16 - deck)), 16, CHW_RODZAJ.STAL, 0, STEEL);
        const a = Math.max(0, Math.min(Math.PI / 2, IV[o + IS.a] + IV[o + IS.va] * adv + IV[o + IS.aa] * a2));
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const wL = IV[o + IS.wL];
        const seg = wL / 4;
        for (let sz = -1; sz <= 1; sz += 2) {
          const zh = z + sz * wL;                       // oś zawiasu na krawędzi szybu, w połowie grubości liścia; liść ku środkowi (−sz)
          for (let j = 0; j < 4; j++) {
            const d = (j + 0.5) * seg;
            this._box(nb++, x, yHinge - 0.5 * T - d * sa, zh - sz * d * ca, B.hx + 25, 0.5 * (seg * sa + T * ca), 0.5 * (seg * ca + T * sa), CHW_RODZAJ.PASY, 0, YELLOW);
          }
        }
      }
    }
    // --- PODNOŚNIKI: platforma (wierzch = spód wyrobu) ---
    for (let k = 0; k < LF_CAP && nb < MAG_BOX_CAP; k++) {
      const o = k * LF_N;
      const B = V.lf[o + LF.bay] === 0 ? MAGAZYN.K : MAGAZYN.R;
      const y = V.lf[o + LF.y] + V.lf[o + LF.vy] * adv + V.lf[o + LF.ay] * a2 + YK;
      this._box(nb++, V.lf[o + LF.x] - XC, y - 8, V.lf[o + LF.z] - ZC, B.hx + 14, 8, B.hz + 14, CHW_RODZAJ.STAL, 0, STEEL);
    }
    // --- SUWNICE: dźwigary mostu, nogi i wózki jezdne na szynach, wózek, kolumna, głowica pola ---
    const kg = 1 - Math.exp(-(dt > 0 ? dt : 0) / 0.15);
    for (let k = 0; k < SW_CAP && nb + 11 <= MAG_BOX_CAP; k++) {
      const o = k * SW_N;
      const W = V.sw;
      const B = W[o + SW.bay] === 0 ? MAGAZYN.K : MAGAZYN.R;
      const x = W[o + SW.x] + W[o + SW.vx] * adv + W[o + SW.ax] * a2 - XC;
      const z = W[o + SW.z] + W[o + SW.vz] * adv + W[o + SW.az] * a2 - ZC;
      const yh = W[o + SW.y] + W[o + SW.vy] * adv + W[o + SW.ay] * a2 + YK;
      const yf = MAGAZYN.floorY + YK;
      const z0 = B.rails[0] - ZC;
      const z1 = B.rails[1] - ZC;
      const zm = 0.5 * (z0 + z1);
      const hs = 0.5 * (z1 - z0) + 34;
      const g0 = yf + SWG.girder0;
      const g1 = yf + SWG.girder1;
      for (let sx = -1; sx <= 1; sx += 2) this._box(nb++, x + sx * SWG.girderX, 0.5 * (g0 + g1), zm, 0.5 * SWG.girderW, 0.5 * (g1 - g0), hs, CHW_RODZAJ.FARBA, 0, YELLOW);
      // na każdej szynie: wózek jezdny nogi (pasy ostrzegawcze) i noga do dźwigarów
      for (let r = 0; r < 2; r++) {
        const zr = r === 0 ? z0 : z1;
        this._box(nb++, x, yf + 18, zr, SWG.legX, 18, SWG.legZ, CHW_RODZAJ.PASY, 0, YELLOW);
        this._box(nb++, x, 0.5 * (yf + 36 + g0), zr, 0.5 * SWG.girderW, 0.5 * (g0 - yf - 36), 0.5 * SWG.girderW, CHW_RODZAJ.FARBA, 0, YELLOW);
      }
      this._box(nb++, x, g1 + 0.5 * (SWG.trolleyTop - SWG.girder1), z, SWG.trolleyX, 0.5 * (SWG.trolleyTop - SWG.girder1), SWG.trolleyZ, CHW_RODZAJ.FARBA, 0, ORANGE);
      const ht = yh + SWG.head;
      this._box(nb++, x, 0.5 * (ht + g1), z, 9, Math.max(1, 0.5 * (g1 - ht)), 9, CHW_RODZAJ.STAL, 0, STEEL);
      // głowica pola (kaseta — belka na długość ramy, krąg — tarcza): lico świeci z pola chwytu modelu (wygładzone)
      // jasność lica: pole głowicy z modelu (narasta przy chwycie, zanika przy puszczeniu), pod progiem poświaty
      const tgt = 0.32 * W[o + SW.field];
      this.fieldGlow[k] += (tgt - this.fieldGlow[k]) * kg;
      // głowica: kaseta — belka pola wzdłuż ramy (wąska — arkusze widać z góry obok niej), krąg — trzpień pola nad otworem
      const hhx = B.typ === 0 ? B.hx - 40 : 56;
      const hhz = B.typ === 0 ? 26 : 56;
      this._box(nb++, x, yh + 0.5 * SWG.head, z, hhx, 0.5 * SWG.head, hhz, CHW_RODZAJ.SZCZEKA, Math.min(0.9, this.fieldGlow[k]), HOUSING);
    }
    st.bryly = nb; st.arkusze = ns; st.kregi = nc;
    this._upd(this.B, nb, CHW_STRIDE);
    this._upd(this.S, ns, ARK_STRIDE);
    this._upd(this.C, nc, KREG_STRIDE);
  }

  _upd(R, n, stride) {
    R.geo.instanceCount = n;
    R.mesh.visible = n > 0;
    if (n > 0) zbierzZakres(R.buf, 0, n * stride);
  }
}
