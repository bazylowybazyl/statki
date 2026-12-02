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
//
// (bateria trzech pieców, etap 7b) OPCJE — domyślnie dzisiejszy magazyn jednego kotła (ten sam bufor, te same rekordy):
//   `layout`  — układ składów (`MAGAZYN_BATERII`): składy, szyny, podnośniki, stoły i przesuwy z układu;
//   `origin`  — środek ramki `root` w układzie kompleksu [x, z] (bateria: ramka linii `LINIA_B`; domyślnie `KOMPLEKS.XC/ZC`);
//   `kosz`    — KOSZ ZŁOMU (`KOSZ_ZLOMU`): kosz (rama, ściany, obrzeże w pasach — partia prostopadłościanów), kawałki
//               złomu w polu kosza i na stosie oraz warstwa drobnych na dnie — partią arkuszy (barwa ze składu i T kawałka:
//               złom mieszany ma barwę mieszanki), POLE KOSZA hamujące i trzymające kawałki — partią pola ruchomego
//               dzielenia (`poleTSL.js`, pas chwytu z liniami sił; jasność z liczonej siły hamowania).
//               (K2-W, wada W10) STOS i DROBNE — partią ŚCINKÓW (`zlomTSL.js`, własny materiał, 1 rysunek): kawałek stosu
//               z modelu rysuje się jako ścinki o jego objętości, T i składzie (osiadają z obrysu arkusza w ok. 0,6 s), drobne
//               — jako rozsypane drobiny rosnące od wylotu; kawałki w polu (hamuje, trzyma, opuszcza) zostają arkuszami.
//               `zlom: false` — stos i drobne płaskimi arkuszami jak w etapie 7b.
// Barwa wyrobu z METALU (etap 1: udział glinu arkuszy `view.sha` i kręgu `view.cra` → rekord partii, `cleanGlow` per metal;
// bez opcji `metale` modelu udział glinu 0 — rekord bit w bit jak przed etapem).
import * as THREE from 'three';
import { zbierzZakres } from '../../../../src/3d/zakresyWysylki.js';
import { METAL_FIZ, PASMO, VOL_UNIT } from '../formowanie/linia.js';
import { ARK, ARK_CAP, ARK_N, RODZAJ, edgeAge } from '../dzielenie/model.js';
import { DZIEL, KASETA } from '../dzielenie/geometria.js';
import { KR, KR_N } from '../dzielenie/zwijanie.js';
import { ZWIJ, coilAngle } from '../dzielenie/zwijanieGeom.js';
import { ARK_STRIDE, createSheetGeometry } from '../dzielenie/arkuszTSL.js';
import { KREG_RODZAJ, KREG_STRIDE, createCoilGeometry } from '../dzielenie/kregTSL.js';
import { CHW_RODZAJ, CHW_STRIDE, createGripperGeometry } from '../dzielenie/chwytakTSL.js';
import { POLE_RODZAJ, POLE_STRIDE, createFieldGeometry } from '../dzielenie/poleTSL.js';
import { ZLOM, ZLOM_NA_KAWALEK, ZLOM_RODZAJ, ZLOM_STRIDE, createScrapGeometry, hash01, scrapMaterial } from './zlomTSL.js';
import { F_REF } from '../dzielenie/bryly.js';
import { HALA_K, KOMPLEKS, MAGAZYN } from './uklad.js';
import {
  IS, IS_N, KB, KB_CAP, KB_N, KO, KOSZ_DROBNE_H, KZ, KZ_CAP, KZ_N, KZ_ST, LF, LF_CAP, LF_N, MG, MG_CAP, MG_N, MG_ST, ML, SH_N, SW, SW_CAP, SW_N
} from './magazyn.js';

const MS = METAL_FIZ[0];
const MC = METAL_FIZ[1];
// (etap 7b) glin − stal: normalizacja T arkusza i kręgu jak `DzielenieObraz.fill` / `ZwijanieObraz` (przy glinie 0 bez zmian)
const MA = METAL_FIZ[2];
const A_T0 = MA.T0 - MS.T0;
const A_T1 = MA.T1 - MS.T1;
const A_KM = MA.kMetal - MS.kMetal;
const PC_K = VOL_UNIT / PASMO.A0;
const WRAP = 1048576;
const XC = KOMPLEKS.XC;
const ZC = KOMPLEKS.ZC;
const YK = KOMPLEKS.YK;
const NS = KASETA.n;
const SWG = MAGAZYN.suwnica;
const kMetal = (cu, al = 0) => MS.kMetal + (MC.kMetal - MS.kMetal) * cu + A_KM * al;
const edgeSlope = (sw, cu, al = 0) => -kMetal(cu, al) * sw / (200 * DZIEL.edge.tau);
const T0n = (cu, al = 0) => MS.T0 + (MC.T0 - MS.T0) * cu + A_T0 * al;
const dTn = (cu, al = 0) => (MS.T1 + (MC.T1 - MS.T1) * cu + A_T1 * al) - T0n(cu, al);
const tNorm = (Tk, cu, al = 0) => (Tk - T0n(cu, al)) / dTn(cu, al);
/** Barwy liniowe (jak chwytaki: żółć maszyn, stal, obudowa) i ciemniejsza farba wózka. */
const YELLOW = [0.5, 0.33, 0.04];
const STEEL = [0.14, 0.145, 0.158];
const HOUSING = [0.085, 0.088, 0.098];
const ORANGE = [0.42, 0.2, 0.03];
/** (etap 7b) Kosz złomu: blacha kosza (ciemniejsza od obudów — okopcona żarem złomu). */
const BIN = [0.06, 0.062, 0.068];
/** (etap 7b) Pole kosza: wygładzenie jasności z siły [s], jasność trzymania i opuszczania (pole niesie ciężar). */
const KOSZ_TAU = 0.18;
const KOSZ_HOLD = 0.22;
/** (etap 7b) Drobne pokrywają całe dno kosza od tej masy [t] (obraz: wcześniej pas od wylotu). */
const KOSZ_DROBNE_PELNE = 4;

/** Pojemności partii magazynu. */
export const MAG_BOX_CAP = 320;
export const MAG_SHEET_CAP = 8 * 26;
export const MAG_COIL_CAP = 32;
/** (etap 7b) Dodatkowe miejsca partii przy koszu: prostopadłościany kosza, arkusze stosu i pola, pudła pola. */
export const KOSZ_BOX_EXTRA = 24;
export const KOSZ_SHEET_EXTRA = KB_CAP + KZ_CAP + 1;
export const KOSZ_FIELD_CAP = KZ_CAP;
/** (K2-W) Pojemność partii ścinków: ścinki kawałków stosu + drobne. */
export const ZLOM_CAP = KB_CAP * ZLOM_NA_KAWALEK + ZLOM.drobneMax;

export class MagazynObraz {
  /**
   * @param {object} o
   * @param {import('three').Group} o.root  grupa w układzie komory (ta sama co obraz wytopu i dzielenia)
   * @param {object} o.dz                    obraz dzielenia (`DzielenieObraz`): materiały partii arkuszy, kręgów, chwytaków
   * @param {object} [o.layout]              (etap 7b) układ składów (domyślnie `MAGAZYN` jednego kotła)
   * @param {number[]} [o.origin]            (etap 7b) środek ramki `root` w układzie kompleksu [x, z] (domyślnie XC, ZC)
   * @param {object} [o.kosz]                (etap 7b) kosz złomu (`KOSZ_ZLOMU`) — obraz kosza, stosu i pola
   * @param {boolean} [o.zlom]               (K2-W) stos i drobne kosza partią ścinków (domyślnie tak; `false` — arkusze)
   */
  constructor({ root, dz, layout = MAGAZYN, origin = null, kosz = null, zlom = true }) {
    this.dz = dz;
    this.LAY = layout;
    this.ox = origin ? origin[0] : XC;
    this.oz = origin ? origin[1] : ZC;
    this.kosz = kosz;
    const mk = (geo, data, stride, names, material, name) => {
      const buf = new THREE.InstancedInterleavedBuffer(data, stride);
      names.forEach((n, i) => geo.setAttribute(n, new THREE.InterleavedBufferAttribute(buf, 4, 4 * i)));
      const mesh = new THREE.Mesh(geo, material);
      mesh.name = name;
      mesh.frustumCulled = false;
      // zestaw wartości linii (materiały partii dzielenia czytają węzły wytopu z `userData.wytop`)
      if (dz.U) mesh.userData.wytop = dz.U;
      root.add(mesh);
      return { buf, mesh, geo };
    };
    this.boxCap = MAG_BOX_CAP + (kosz ? KOSZ_BOX_EXTRA : 0);
    this.sheetCap = MAG_SHEET_CAP + (kosz ? KOSZ_SHEET_EXTRA : 0);
    this.bData = new Float32Array(this.boxCap * CHW_STRIDE);
    this.sData = new Float32Array(this.sheetCap * ARK_STRIDE);
    this.cData = new Float32Array(MAG_COIL_CAP * KREG_STRIDE);
    this.B = mk(createGripperGeometry(), this.bData, CHW_STRIDE, ['iA', 'iB', 'iC'], dz.grippers.material, 'Magazyn_bryly');
    this.S = mk(createSheetGeometry(), this.sData, ARK_STRIDE, ['iA', 'iB', 'iC', 'iD', 'iE', 'iF', 'iG'], dz.mesh.material, 'Magazyn_arkusze');
    this.C = mk(createCoilGeometry(), this.cData, KREG_STRIDE, ['iA', 'iB', 'iC', 'iD', 'iE', 'iF', 'iG', 'iH', 'iI'], dz.zw.coils.material, 'Magazyn_kregi');
    this.meshes = [this.B.mesh, this.S.mesh, this.C.mesh];
    // (etap 7b) POLE KOSZA: partia pól na materiale pola ruchomego dzielenia (własny bufor; addytywnie, po bryłach)
    if (kosz) {
      this.fData = new Float32Array(KOSZ_FIELD_CAP * POLE_STRIDE);
      this.F = mk(createFieldGeometry(), this.fData, POLE_STRIDE, ['iA', 'iB', 'iC'], dz.field.material, 'Magazyn_pole_kosza');
      this.F.mesh.renderOrder = 5;
      this.meshes.push(this.F.mesh);
      this.koszGlow = new Float64Array(KZ_CAP);
      this.koszSeq = new Float64Array(KZ_CAP).fill(-1);
      // (K2-W) ŚCINKI stosu i drobne: własna partia (materiał `MagazynZlom`, graf raz na moduł)
      if (zlom) {
        this.zData = new Float32Array(ZLOM_CAP * ZLOM_STRIDE);
        this.Z = mk(createScrapGeometry(), this.zData, ZLOM_STRIDE, ['iA', 'iB', 'iC', 'iD'], scrapMaterial(dz.LM || null), 'Magazyn_zlom');
        this.meshes.push(this.Z.mesh);
      }
    }
    // ξ łuski resztkowej arkuszy (obraz dzielenia liczy ją przy rozdzieleniu): kopia, póki ciało jest w kasecie; przy
    // pierwszym widoku wyrobu — do jego miejsca w puli magazynu (slot ciała bywa potem użyty od nowa)
    this.xrKeep = new Float32Array(ARK_CAP);
    this.xr = new Float32Array(MG_CAP * NS);
    this.seenId = new Float64Array(MG_CAP).fill(-1);
    this.stats = { bryly: 0, arkusze: 0, kregi: 0, kasety: 0, kosz: 0, pole: 0, zlom: 0, scinki: 0, drobne: 0 };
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
    const LAY = this.LAY;
    const OX = this.ox;
    const OZ = this.oz;
    const BOX_CAP = this.boxCap;
    const SHEET_CAP = this.sheetCap;
    const SHA = V.sha || null;
    const CRA = V.cra || null;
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
      const xk = P[o + MG.x] + P[o + MG.vx] * adv + P[o + MG.ax] * a2 - OX;
      const yk = P[o + MG.y] + P[o + MG.vy] * adv + P[o + MG.ay] * a2 + YK;
      const zk = P[o + MG.z] + P[o + MG.vz] * adv + P[o + MG.az] * a2 - OZ;
      if (P[o + MG.typ] === 0) {
        // rama kasety: dno (obudowa), słupki narożne i belki końcowe (żółć)
        if (nb + 7 <= BOX_CAP) {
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
        for (let j = 0; j < n && ns < SHEET_CAP; j++) {
          const S = V.sh;
          const q = (i * NS + j) * SH_N;
          const cu = S[q + ARK.cu];
          // (etap 7b) udział glinu arkusza (magazyn trzech metali; bez `metale` — 0, rekord jak przed etapem)
          const al = SHA !== null ? SHA[i * NS + j] : 0;
          const T0 = T0n(cu, al);
          const dT = dTn(cu, al);
          const tcB = S[q + ARK.tcB];
          const tcF = S[q + ARK.tcF];
          const swB = S[q + ARK.swB];
          const swF = S[q + ARK.swF];
          const d = this.sData;
          const e = ns * ARK_STRIDE;
          d[e] = xk + S[q + ARK.x]; d[e + 1] = yk + S[q + ARK.y]; d[e + 2] = zk + S[q + ARK.z] + S[q + ARK_N]; d[e + 3] = S[q + ARK.len];
          d[e + 4] = 0.5 * S[q + ARK.wB]; d[e + 5] = 0.5 * S[q + ARK.wF]; d[e + 6] = 0.25 * (S[q + ARK.tB] + S[q + ARK.tF]); d[e + 7] = 0;
          d[e + 8] = (S[q + ARK.T0] - T0) / dT; d[e + 9] = (S[q + ARK.T1] - T0) / dT; d[e + 10] = (S[q + ARK.T2] - T0) / dT; d[e + 11] = (S[q + ARK.T3] - T0) / dT;
          d[e + 12] = tcB >= 0 ? S[q + ARK.dTB] / dT : 0; d[e + 13] = tcB >= 0 ? edgeAge(tNow - tcB + 0.5 * Math.abs(swB), cu, al) : 0;
          d[e + 14] = tcF >= 0 ? S[q + ARK.dTF] / dT : 0; d[e + 15] = tcF >= 0 ? edgeAge(tNow - tcF + 0.5 * Math.abs(swF), cu, al) : 0;
          d[e + 16] = (S[q + ARK.m0F] * PC_K) % WRAP; d[e + 17] = S[q + ARK.dens] * PC_K; d[e + 18] = S[q + ARK.xi]; d[e + 19] = cu;
          d[e + 20] = this.xr[i * NS + j]; d[e + 21] = Math.min(Math.PI / 2, S[q + ARK.th]); d[e + 22] = 0; d[e + 23] = 0;
          d[e + 24] = tcB >= 0 ? edgeSlope(swB, cu, al) : 0; d[e + 25] = tcF >= 0 ? edgeSlope(swF, cu, al) : 0; d[e + 26] = al; d[e + 27] = 0;
          ns++;
        }
      } else if (nc < MAG_COIL_CAP) {
        // krąg (rekord jak `ZwijanieObraz` — krąg poza trzpieniem)
        const R = V.cr;
        const q = i * KR_N;
        const cu = R[q + KR.cu];
        // (etap 7b) udział glinu kręgu (iI.x — składowa 32 rekordu; bez `metale` — 0)
        const al = CRA !== null ? CRA[i] : 0;
        const L = R[q + KR.L];
        const dens = R[q + KR.units] / Math.max(1e-6, L);
        const eH = R[q + KR.tHead] >= 0 ? R[q + KR.dTHead] / dTn(cu, al) : 0;
        const sH = R[q + KR.tHead] >= 0 ? edgeAge(tNow - R[q + KR.tHead], cu, al) : 0;
        const eT = R[q + KR.tTail] > 0 ? R[q + KR.dTTail] / dTn(cu, al) : 0;
        const sT = R[q + KR.tTail] > 0 ? edgeAge(tNow - R[q + KR.tTail], cu, al) : 0;
        const d = this.cData;
        const e = nc * KREG_STRIDE;
        d[e] = xk; d[e + 1] = yk; d[e + 2] = zk; d[e + 3] = R[q + KR.phi] - R[q + KR.phiOff];
        d[e + 4] = ZWIJ.coil.r0; d[e + 5] = coilAngle(L); d[e + 6] = ZWIJ.coil.y1 - ZWIJ.coil.y0; d[e + 7] = KREG_RODZAJ.KRAG;
        d[e + 8] = (R[q + KR.m0End] * PC_K) % WRAP; d[e + 9] = dens * PC_K; d[e + 10] = cu; d[e + 11] = R[q + KR.xi];
        d[e + 12] = 0; d[e + 13] = L; d[e + 14] = eH; d[e + 15] = sH;
        d[e + 16] = eT; d[e + 17] = sT; d[e + 18] = 0; d[e + 19] = 0;
        for (let b = 0; b < 12; b++) d[e + 20 + b] = b < ZWIJ.coil.bins ? tNorm(R[q + KR.T0 + b] > 0 ? R[q + KR.T0 + b] : 300, cu, al) : 0;
        for (let b = 32; b < KREG_STRIDE; b++) d[e + b] = 0;
        d[e + 32] = al;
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
        const tgt = moving ? 0.32 * Math.min(1, Math.sqrt(P[o + MG.ax] * P[o + MG.ax] + P[o + MG.az] * P[o + MG.az]) / LAY.przesuw.lim[1]) : 0;
        this.slideGlow[i] += (tgt - this.slideGlow[i]) * ks;
        const B = P[o + MG.typ] === 0 ? LAY.K : LAY.R;
        // po zatrzymaniu odcinek gaśnie na miejscu (wyrób jeszcze na pokładzie), nie znika skokiem
        const show = moving || (this.slideGlow[i] > 0.004 && P[o + MG.st] !== MG_ST.WOLNY && Math.abs(P[o + MG.y] - B.deckY) < 1);
        if (!show || nb + 2 > BOX_CAP) continue;
        const xk = P[o + MG.x] + P[o + MG.vx] * adv + P[o + MG.ax] * a2 - OX;
        const zk = P[o + MG.z] + P[o + MG.vz] * adv + P[o + MG.az] * a2 - OZ;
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
      const T = LAY.stol.leafT;
      const yHinge = LAY.floorY + YK;
      const deck = HALA_K.deckY + YK;
      for (let s = 0; s * IS_N < IV.length && nb + 10 <= BOX_CAP; s++) {
        const o = s * IS_N;
        const B = IV[o + IS.bay] === 0 ? LAY.K : LAY.R;
        const x = IV[o + IS.x] - OX;
        const z = IV[o + IS.z] - OZ;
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
    for (let k = 0; k < LF_CAP && nb < BOX_CAP; k++) {
      const o = k * LF_N;
      const B = V.lf[o + LF.bay] === 0 ? LAY.K : LAY.R;
      const y = V.lf[o + LF.y] + V.lf[o + LF.vy] * adv + V.lf[o + LF.ay] * a2 + YK;
      this._box(nb++, V.lf[o + LF.x] - OX, y - 8, V.lf[o + LF.z] - OZ, B.hx + 14, 8, B.hz + 14, CHW_RODZAJ.STAL, 0, STEEL);
    }
    // --- SUWNICE: dźwigary mostu, nogi i wózki jezdne na szynach, wózek, kolumna, głowica pola ---
    const kg = 1 - Math.exp(-(dt > 0 ? dt : 0) / 0.15);
    for (let k = 0; k < SW_CAP && nb + 11 <= BOX_CAP; k++) {
      const o = k * SW_N;
      const W = V.sw;
      const B = W[o + SW.bay] === 0 ? LAY.K : LAY.R;
      const x = W[o + SW.x] + W[o + SW.vx] * adv + W[o + SW.ax] * a2 - OX;
      const z = W[o + SW.z] + W[o + SW.vz] * adv + W[o + SW.az] * a2 - OZ;
      const yh = W[o + SW.y] + W[o + SW.vy] * adv + W[o + SW.ay] * a2 + YK;
      const yf = LAY.floorY + YK;
      const z0 = B.rails[0] - OZ;
      const z1 = B.rails[1] - OZ;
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
    // --- (etap 7b) KOSZ ZŁOMU: kosz, stos, drobne, kawałki w polu i pole kosza
    let nf = 0;
    let nz = 0;
    if (this.kosz && V.ko) {
      const r = this._kosz(V, adv, a2, dt, nb, ns);
      nb = r[0]; ns = r[1]; nf = r[2]; nz = r[3];
    }
    st.bryly = nb; st.arkusze = ns; st.kregi = nc; st.pole = nf; st.zlom = nz;
    this._upd(this.B, nb, CHW_STRIDE);
    if (this.F) this._upd(this.F, nf, POLE_STRIDE);
    if (this.Z) this._upd(this.Z, nz, ZLOM_STRIDE);
    this._upd(this.S, ns, ARK_STRIDE);
    this._upd(this.C, nc, KREG_STRIDE);
  }

  /** (etap 7b) Rekord arkusza partii (płasko, θ = 0) — kawałek złomu i warstwa drobnych: tył x, środek y i z, wymiary, T [K]. */
  _flat(k, xr, yc, zc, len, w, t, T, cu, al, m0, dens, kind) {
    const d = this.sData;
    const e = k * ARK_STRIDE;
    const T0 = T0n(cu, al);
    const Tn = (T - T0) / dTn(cu, al);
    d[e] = xr; d[e + 1] = yc; d[e + 2] = zc; d[e + 3] = len;
    d[e + 4] = 0.5 * w; d[e + 5] = 0.5 * w; d[e + 6] = 0.5 * t; d[e + 7] = kind;
    d[e + 8] = Tn; d[e + 9] = Tn; d[e + 10] = Tn; d[e + 11] = Tn;
    d[e + 12] = 0; d[e + 13] = 0; d[e + 14] = 0; d[e + 15] = 0;
    d[e + 16] = (m0 * PC_K) % WRAP; d[e + 17] = dens * PC_K; d[e + 18] = 0; d[e + 19] = cu;
    d[e + 20] = 0; d[e + 21] = 0; d[e + 22] = 0; d[e + 23] = 0;
    d[e + 24] = 0; d[e + 25] = 0; d[e + 26] = al; d[e + 27] = 0;
  }
  /** (etap 7b) Rekord pola kosza k (jak `DzielenieObraz._field`). */
  _field(k, cx, cy, cz, hx, hy, hz, kind, F, lx0, lp) {
    const d = this.fData;
    const o = k * POLE_STRIDE;
    d[o] = cx; d[o + 1] = cy; d[o + 2] = cz; d[o + 3] = kind;
    d[o + 4] = hx; d[o + 5] = hy; d[o + 6] = hz; d[o + 7] = F;
    d[o + 8] = 0; d[o + 9] = lx0; d[o + 10] = lp; d[o + 11] = 0;
  }
  /**
   * (etap 7b) KOSZ ZŁOMU z modelu (`view.ko`, `kb`, `kz`; ułamek kroku `adv` — ruch kosza i kawałków z prędkością
   * i przyspieszeniem): kosz (dno, ściany, obrzeże w pasach, ucha) jedzie po swoim planie; STOS — kawałki na dnie (położenie
   * względem kosza, T i skład z rekordu); DROBNE — warstwa na dnie (T warstwy, skład — średnia stosu); KAWAŁKI W POLU (hamuje,
   * trzyma, opuszcza) z pudłem pola: jasność = siła hamowania |m · a| / F_REF wygładzona (τ 0,18 s), przy trzymaniu
   * i opuszczaniu pole niesie ciężar (stała jasność). Wynik: [prostopadłościany, arkusze, pola]. Bez alokacji.
   */
  _kosz(V, adv, a2, dt, nb, ns) {
    const out = this._koszOut || (this._koszOut = new Int32Array(4));
    const K = this.kosz;
    const KO_ = V.ko;
    const OX = this.ox;
    const OZ = this.oz;
    const hx = 0.5 * (K.x1 - K.x0);
    const hz = 0.5 * (K.z1 - K.z0);
    const H = K.h;
    const wl = K.wall;
    const fl = K.floor;
    const kx = KO_[KO.x] + KO_[KO.vx] * adv + KO_[KO.ax] * a2 - OX;
    const kz = KO_[KO.z] + KO_[KO.vz] * adv + KO_[KO.az] * a2 - OZ;
    const ky = KO_[KO.y] + YK;
    // kosz: dno, ściany (blacha okopcona), obrzeże w pasach na ścianach podłużnych, ucha haka na końcach
    if (nb + 10 <= this.boxCap) {
      this._box(nb++, kx, ky + 0.5 * fl, kz, hx, 0.5 * fl, hz, CHW_RODZAJ.STAL, 0, BIN);
      for (let sz = -1; sz <= 1; sz += 2) {
        this._box(nb++, kx, ky + 0.5 * H, kz + sz * (hz - 0.5 * wl), hx, 0.5 * H, 0.5 * wl, CHW_RODZAJ.STAL, 0, BIN);
        this._box(nb++, kx, ky + H + 2, kz + sz * (hz - 0.5 * wl), hx, 2, 0.5 * wl + 1, CHW_RODZAJ.PASY, 0, YELLOW);
      }
      for (let sx = -1; sx <= 1; sx += 2) {
        this._box(nb++, kx + sx * (hx - 0.5 * wl), ky + 0.5 * H, kz, 0.5 * wl, 0.5 * H, hz - wl, CHW_RODZAJ.STAL, 0, BIN);
        this._box(nb++, kx + sx * (hx + 9), ky + H - 30, kz, 9, 26, 34, CHW_RODZAJ.FARBA, 0, YELLOW);
      }
    }
    // stos: kawałki i warstwa drobnych (skład drobnych — średnia masowa stosu; pusty stos — mieszanka po równo)
    const KBR = V.kb;
    let cu = 0; let al = 0; let um = 0;
    for (let j = 0; j < KB_CAP; j++) {
      const b = j * KB_N;
      if (KBR[b + KB.st] === 0) continue;
      const u = KBR[b + KB.units];
      cu += KBR[b + KB.cu] * u; al += KBR[b + KB.al] * u; um += u;
      if (this.Z || ns >= this.sheetCap) continue;
      const len = KBR[b + KB.len]; const t = KBR[b + KB.t];
      const kind = KBR[b + KB.kind] === RODZAJ.CZOLO || KBR[b + KB.kind] === RODZAJ.OGON ? 3 : 0;
      this._flat(ns++, kx + KBR[b + KB.dx] - 0.5 * len, ky + fl + KBR[b + KB.y] + 0.5 * t, kz + KBR[b + KB.dz], len, KBR[b + KB.w], t,
        KBR[b + KB.T], KBR[b + KB.cu], KBR[b + KB.al], KBR[b + KB.seq] * 7919 + 13, u / Math.max(1, len), kind);
    }
    // drobne (metal szczeliny cięcia z rynny) sypią się przy wylocie (zachodni koniec kosza): warstwa rośnie od wylotu
    // wzdłuż dna (grubość jak pełna warstwa 4 t), a po pokryciu dna — w górę (grubość modelu `KOSZ_DROBNE_H`)
    const fines = KO_[KO.fines];
    // (K2-W) ścinki stosu i drobne — partia ścinków
    let nz = 0;
    if (this.Z) nz = this._scrap(V, kx, ky, kz, um > 0 ? cu / um : 0.34, um > 0 ? al / um : 0.33);
    if (!this.Z && fines > 0 && ns < this.sheetCap) {
      const ft = fines / 1536;
      const fr = Math.min(1, ft / KOSZ_DROBNE_PELNE);
      const th = Math.max(1, (fr < 1 ? KOSZ_DROBNE_PELNE : ft) * KOSZ_DROBNE_H);
      const fcu = um > 0 ? cu / um : 0.34;
      const fal = um > 0 ? al / um : 0.33;
      const L0 = 2 * (hx - wl) - 4;
      const len = Math.max(8, L0 * fr);
      this._flat(ns++, kx - 0.5 * L0, ky + fl + 0.5 * th, kz, len, 2 * (hz - wl) - 4, th, KO_[KO.Tf] > 0 ? KO_[KO.Tf] : 300, fcu, fal, 4099, fines / len, 3);
    }
    // kawałki w polu (współrzędne bezwzględne kompleksu, nie względem kosza) i pole kosza
    const KZR = V.kz;
    const ks = 1 - Math.exp(-(dt > 0 ? dt : 0) / KOSZ_TAU);
    let nf = 0;
    for (let k = 0; k < KZ_CAP; k++) {
      const o = k * KZ_N;
      const st = KZR[o + KZ.st];
      if (st === KZ_ST.WOLNY) { this.koszGlow[k] = 0; this.koszSeq[k] = -1; continue; }
      if (this.koszSeq[k] !== KZR[o + KZ.seq]) { this.koszSeq[k] = KZR[o + KZ.seq]; this.koszGlow[k] = 0; }
      const len = KZR[o + KZ.len]; const w = KZR[o + KZ.w]; const t = KZR[o + KZ.t];
      const xc = KZR[o + KZ.x] + KZR[o + KZ.vx] * adv + KZR[o + KZ.ax] * a2 - OX;
      const yb = KZR[o + KZ.y] + KZR[o + KZ.vy] * adv + KZR[o + KZ.ay] * a2 + YK;
      const zc = KZR[o + KZ.z] - OZ;
      if (ns < this.sheetCap) {
        const kind = KZR[o + KZ.kind] === RODZAJ.CZOLO || KZR[o + KZ.kind] === RODZAJ.OGON ? 3 : 0;
        this._flat(ns++, xc - 0.5 * len, yb + 0.5 * t, zc, len, w, t, KZR[o + KZ.T], KZR[o + KZ.cu], KZR[o + KZ.al], KZR[o + KZ.seq] * 7919 + 13, KZR[o + KZ.units] / Math.max(1, len), kind);
      }
      // siła pola: hamowanie w x, opuszczanie w y (m · |a|) + ciężar przy trzymaniu i opuszczaniu
      const m = KZR[o + KZ.units] / 1536;
      const ax = KZR[o + KZ.ax]; const ay = KZR[o + KZ.ay];
      const tgt = Math.min(1, m * Math.sqrt(ax * ax + ay * ay) / F_REF + (st === KZ_ST.HAMUJE ? 0 : KOSZ_HOLD));
      this.koszGlow[k] += (tgt - this.koszGlow[k]) * ks;
      if (nf < KOSZ_FIELD_CAP) this._field(nf++, xc, yb + 0.5 * t, zc, 0.5 * len + 6, 0.5 * t + 8, 0.5 * w + 6, POLE_RODZAJ.CHWYT, this.koszGlow[k], K.x0 - OX, 40);
    }
    out[0] = nb; out[1] = ns; out[2] = nf; out[3] = nz;
    this.stats.kosz = KO_[KO.units] / 1536;
    return out;
  }

  /** (K2-W) Rekord ścinka k: środek (ramka), obrót wokół pionu, półwymiary, pochylenie, T [K], skład, ziarno, oś pochylenia, załom, zacienienie, rodzaj. */
  _scrapRec(k, cx, cy, cz, yaw, hx, hy, hz, tilt, T, cu, al, seed, axis, fold, ao, kind) {
    const d = this.zData;
    const e = k * ZLOM_STRIDE;
    d[e] = cx; d[e + 1] = cy; d[e + 2] = cz; d[e + 3] = yaw;
    d[e + 4] = hx; d[e + 5] = hy; d[e + 6] = hz; d[e + 7] = tilt;
    d[e + 8] = (T - T0n(cu, al)) / dTn(cu, al); d[e + 9] = cu; d[e + 10] = al; d[e + 11] = seed;
    d[e + 12] = axis; d[e + 13] = fold; d[e + 14] = ao; d[e + 15] = kind;
  }

  /**
   * (K2-W, wada W10) STOS KOSZA ŚCINKAMI. Każdy kawałek stosu z modelu (`view.kb`: wymiary, spód nad dnem, T, skład,
   * numer cięcia, chwila położenia) → ścinki o łącznej objętości kawałka: podział wzdłuż na ok. `ZLOM.dl` (rozrzut długości
   * z ziarna), część dzielona w poprzek. W chwili położenia ścinki leżą w obrysie kawałka (sylwetka opuszczanego arkusza),
   * w `ZLOM.osiadanie` s rozchodzą się do pozy spoczynku (przesunięcie, obrót wokół pionu, pochylenie, załom) w obrysie
   * wnętrza kosza; wysokość stosu = wysokości kawałków w modelu (stos rośnie z masą). DROBNE (`KO.fines`, T `KO.Tf`):
   * drobiny o stałych miejscach z numeru — kolejne dochodzą od wylotu (zachodni koniec) ku wschodowi, potem warstwą wyżej.
   * Wynik: liczba rekordów. Bez alokacji.
   */
  _scrap(V, kx, ky, kz, fcu, fal) {
    const K = this.kosz;
    const KO_ = V.ko;
    const KBR = V.kb;
    const Z = ZLOM;
    const ex = 0.5 * (K.x1 - K.x0) - K.wall;
    const ez = 0.5 * (K.z1 - K.z0) - K.wall;
    const floor = ky + K.floor;
    const tNow = V.l ? V.l[ML.time] : 0;
    const top = Math.max(1, KO_[KO.fill]);
    const cap = ZLOM_CAP;
    let n = 0;
    let nScinki = 0;
    for (let j = 0; j < KB_CAP; j++) {
      const b = j * KB_N;
      if (KBR[b + KB.st] === 0) continue;
      const len = KBR[b + KB.len]; const w = KBR[b + KB.w]; const t = KBR[b + KB.t];
      const seq = KBR[b + KB.seq] | 0;
      const T = KBR[b + KB.T]; const cu = KBR[b + KB.cu]; const al = KBR[b + KB.al];
      const y0 = KBR[b + KB.y];
      const age = tNow - KBR[b + KB.born];
      let sk = Math.max(0, Math.min(1, age / Z.osiadanie));
      sk = sk * sk * sk * (sk * (sk * 6 - 15) + 10);
      const ao = 0.55 + 0.45 * Math.min(1, (y0 + t) / top);
      const nL = Math.max(1, Math.min(Z.maxNa, Math.round(len / Z.dl)));
      let wsum = 0;
      for (let q = 0; q < nL; q++) wsum += 1 + Z.rozrzut * (2 * hash01(seq, q) - 1);
      let xa = KBR[b + KB.dx] - 0.5 * len;
      let made = 0;
      for (let q = 0; q < nL && n < cap; q++) {
        const lq = len * (1 + Z.rozrzut * (2 * hash01(seq, q) - 1)) / wsum;
        // podział w poprzek, póki kawałek mieści się w `ZLOM_NA_KAWALEK` ścinkach
        const split = made + (nL - q) + 1 <= ZLOM_NA_KAWALEK && hash01(seq, 100 + q) < Z.poprzek;
        const r = split ? 0.35 + 0.3 * hash01(seq, 200 + q) : 1;
        let za = KBR[b + KB.dz] - 0.5 * w;
        for (let c = 0; c < (split ? 2 : 1) && n < cap; c++) {
          const wq = c === 0 ? w * r : w * (1 - r);
          const id = q * 2 + c;
          const hx = 0.5 * lq; const hz = 0.5 * wq; const hy = 0.5 * t;
          // poza w obrysie kawałka (chwila położenia)
          const tx = xa + hx; const tz = za + hz;
          // poza spoczynku: przesunięcie, obrót, pochylenie, załom (z numeru kawałka i ścinka)
          const yaw = Z.obrot * (2 * hash01(seq, 300 + id) - 1);
          const tilt = Z.pochyl * hash01(seq, 400 + id);
          const axis = 2 * Math.PI * hash01(seq, 500 + id);
          const fold = lq > 60 ? Z.zalom * (2 * hash01(seq, 600 + id) - 1) : 0;
          const cyw = Math.abs(Math.cos(yaw)); const syw = Math.abs(Math.sin(yaw));
          const rx = hx * cyw + hz * syw; const rz = hx * syw + hz * cyw;
          let rxc = tx + Z.przesun * (2 * hash01(seq, 700 + id) - 1);
          let rzc = tz + 0.5 * Z.przesun * (2 * hash01(seq, 800 + id) - 1);
          rxc = Math.max(-ex + rx, Math.min(ex - rx, rxc));
          rzc = Math.max(-ez + rz, Math.min(ez - rz, rzc));
          const lift = hy * Math.cos(tilt) + 0.55 * Math.max(hx, hz) * Math.sin(tilt) + 0.25 * hx * Math.abs(Math.sin(fold)) + 0.5 * t * hash01(seq, 900 + id);
          const cx = tx + (rxc - tx) * sk;
          const cz = tz + (rzc - tz) * sk;
          const cy = y0 + hy + (lift - hy) * sk;
          this._scrapRec(n++, kx + cx, floor + cy, kz + cz, yaw * sk, hx, hy, hz, tilt * sk, T, cu, al, hash01(seq, 1000 + id), axis, fold * sk, ao, ZLOM_RODZAJ.SCINEK);
          made++;
          za += wq;
        }
        xa += lq;
      }
      nScinki += made;
    }
    // DROBNE: drobiny o stałych miejscach z numeru (dochodzą od wylotu ku wschodowi, potem kolejną warstwą)
    const fines = KO_[KO.fines];
    let nD = 0;
    if (fines > 0) {
      const ft = fines / 1536;
      const nf = Math.min(Z.drobneMax, Math.ceil(Z.drobneNaT * ft));
      const Tf = KO_[KO.Tf] > 0 ? KO_[KO.Tf] : 300;
      const W = Z.drobneWarstwa;
      for (let i = 0; i < nf && n < cap; i++) {
        const layer = Math.floor(i / W);
        const ix = i - layer * W;
        const hx = Z.drobneDl[0] + (Z.drobneDl[1] - Z.drobneDl[0]) * hash01(7001, i);
        const hz = Z.drobneSz[0] + (Z.drobneSz[1] - Z.drobneSz[0]) * hash01(7002, i);
        const hy = Z.drobneGr[0] + (Z.drobneGr[1] - Z.drobneGr[0]) * hash01(7003, i);
        const reach = Math.min(1, (ix + 1) / W);
        const x = -ex + hx + (2 * ex - 2 * hx) * reach * hash01(7004, i);
        const zz = -ez + hz + (2 * ez - 2 * hz) * hash01(7005, i);
        const yaw = Math.PI * hash01(7006, i);
        const tilt = 0.25 * hash01(7007, i);
        this._scrapRec(n++, kx + x, floor + hy + layer * 1.6 * Z.drobneGr[1] + 0.6 * hy * Math.sin(tilt), kz + zz, yaw, hx, hy, hz, tilt, Tf, fcu, fal,
          hash01(7008, i), 2 * Math.PI * hash01(7009, i), 0.4 * (2 * hash01(7010, i) - 1), 0.5 + 0.15 * layer, ZLOM_RODZAJ.DROBNE);
        nD++;
      }
    }
    this.stats.scinki = nScinki;
    this.stats.drobne = nD;
    return n;
  }

  _upd(R, n, stride) {
    R.geo.instanceCount = n;
    R.mesh.visible = n > 0;
    if (n > 0) zbierzZakres(R.buf, 0, n * stride);
  }
}
