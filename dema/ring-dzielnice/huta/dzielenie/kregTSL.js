// HUTA — element 4 (dzielenie), runda 9, etap „Zwijarka”: PARTIA KRĘGÓW I TRZPIENI (TSL, 1 rysunek). Tylko TSL, graf raz
// na moduł; uniformy od zer (pułapka 46); bez pochodnych ekranu.
//
// Jedna siatka — pierścień w układzie kręgu: kolumny co 2π / `KREG_NT` od KOŃCA taśmy (kąt końca Θ_L mod 2π), ściany:
// wierzch, spód, płaszcz zewnętrzny, otwór, czoło końca taśmy (stopień spirali). Rodzaje instancji (iB.w):
//   0  KRĄG — oś pionowa, spirala osi taśmy ρ(Θ) = rc0 + p·Θ / 2π (p = 9 j. taśmy + 1 j. przerwy pola); płaszcz zewnętrzny
//      to lico ostatniego zwoju (promień z kąta — stopień o skok przy końcu taśmy), wierzch i spód — BRZEGI zwojów: z kąta
//      i promienia piksela wynika numer zwoju, położenie w grubości i długość od czoła λ(Θ) — stąd temperatura zwoju
//      (przedziały z modelu, świeży zwój do T taśmy na stycznej), wzór lica w układzie masy (ten sam co taśma — znaczniki
//      przechodzą z taśmy na krąg bez szwu) i żar brzegów cięcia na czole i końcu taśmy. Przerwa pola między zwojami:
//      wnęka (żar ×1,25 — ε → 1), w cieniu po ostygnięciu (ciemny szew), kreska rozciągnięta do piksela z zachowaniem energii;
//   1  TRZPIEŃ — walec ze szczeliną chwytu (świeci polem przy chwycie czoła) i pierścieniem palców pola;
//   2  PIASTA głowicy — tarcza z promieniami i żółtym znacznikiem (obrót trzpienia widać z kamery gry).
// Obrót: kąt w świecie θ_w = φ − θ (θ — kąt wzdłuż taśmy od czoła); przy zwijaniu φ = Θ_L + const, więc koniec taśmy
// stoi na stycznej, a krąg obraca się z ω = v / r.
// Rekord instancji (`KREG_STRIDE` f32): iA = (x, y spodu, z, φ), iB = (r0 — promień otworu / trzpienia, Θ_L, wysokość,
// rodzaj), iC = (współrzędna wzoru na końcu taśmy, wzoru na 1 j., udział miedzi, ξ), iD = (T̃ świeżej taśmy — 0: nie
// zwija, L [j.], nadwyżka T̃ brzegu czoła, wiek [τ]), iE = (brzeg końca: nadwyżka, wiek, POLE 0…1 — chwyt / przerwa, promień
// zewnętrzny trzpienia / piasty), iF…iH = T̃ zwojów 0…11.
import * as THREE from 'three';
import { NodeMaterial } from 'three/webgpu';
import {
  Fn, abs, atan, attribute, cameraProjectionMatrix, clamp, cos, dot, exp, float, floor, length, max, min, mix, mod, modelViewMatrix,
  normalize, pow, reflect, sign, sin, smoothstep, sqrt, varyingProperty, vec2, vec3, vec4
} from 'three/tsl';
import { LUMA, wytopNodesOf } from '../wytop/wspolneTSL.js';
import { vesselShadow } from '../formowanie/swiatloLinii.js';
import { edgeAt, edgeGlow, pxWorld } from './krawedzTSL.js';
import { heatColorX } from './arkuszTSL.js';
import { stripLico } from './licoTasmyTSL.js';
import { RC0, ZWIJ } from './zwijanieGeom.js';

export const KREG_NT = 160;
export const KREG_STRIDE = 36;
export const KREG_CAP = 12;
export const KREG_RODZAJ = Object.freeze({ KRAG: 0, TRZPIEN: 1, PIASTA: 2 });

const TAU = Math.PI * 2;
const P_ = ZWIJ.coil.p;
const T_ = ZWIJ.coil.t;
const F1 = (e) => { const v = float(0.0).toVar(); v.assign(e); return v; };
const V3 = (e) => { const v = vec3(0.0).toVar(); v.assign(e); return v; };
const V4 = (e) => { const v = vec4(0.0).toVar(); v.assign(e); return v; };
const step01 = (x) => clamp(x.mul(1e6), 0.0, 1.0);
const isK = (k, v) => F1(float(1.0).sub(min(abs(k.sub(v)), 1.0)));

/** Siatka: aK = (kąt kolumny 0…1, promień: 0 otwór / 1 zewnątrz, wysokość 0 / 1, ściana 0 wierzch, 1 spód, 2 płaszcz,
 *  3 otwór, 4 czoło końca). */
export function createCoilGeometry() {
  const a = [];
  const quad = (A, B, C, D) => { for (const v of [A, B, C, A, C, D]) a.push(...v); };
  const N = KREG_NT;
  for (let j = 0; j < N; j++) {
    const u0 = j / N;
    const u1 = (j + 1) / N;
    quad([u0, 0, 1, 0], [u0, 1, 1, 0], [u1, 1, 1, 0], [u1, 0, 1, 0]);
    quad([u0, 1, 0, 1], [u0, 0, 0, 1], [u1, 0, 0, 1], [u1, 1, 0, 1]);
    quad([u0, 1, 1, 2], [u0, 1, 0, 2], [u1, 1, 0, 2], [u1, 1, 1, 2]);
    quad([u0, 0, 0, 3], [u0, 0, 1, 3], [u1, 0, 1, 3], [u1, 0, 0, 3]);
  }
  // czoło końca taśmy: od zewnętrznego promienia kolumny 0 (zwój niżej) do kolumny N (koniec) na tym samym kącie
  quad([0, 1, 0, 4], [0, 1, 1, 4], [1, 1, 1, 4], [1, 1, 0, 4]);
  const g = new THREE.InstancedBufferGeometry();
  const arr = new Float32Array(a);
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(arr.length / 4 * 3), 3));
  g.setAttribute('aK', new THREE.BufferAttribute(arr, 4));
  g.instanceCount = 0;
  return g;
}

/** T̃ zwoju i (0…11) z trzech wektorów. */
function bin12(F, G, H, i) {
  const v = V4(mix(mix(F, G, step01(i.sub(3.5))), H, step01(i.sub(7.5))));
  const c = F1(i.sub(floor(i.div(4.0).add(1e-4)).mul(4.0)));
  return F1(mix(mix(v.x, v.y, step01(c.sub(0.5))), mix(v.z, v.w, step01(c.sub(2.5))), step01(c.sub(1.5))));
}

/** Materiał partii kręgów. `U` — uniformy wytopu, `LM` — uniformy metalu linii, `buf` — bufor instancji. */
export function createCoilMaterial(U0, LM, buf) {
  const U = wytopNodesOf(U0);
  const at = (o) => new THREE.InterleavedBufferAttribute(buf, 4, o);
  // (bateria, etap 1) iI = (udział glinu, 0, 0, 0) — składowe 32…35 rekordu (wcześniej zera)
  const attrs = { iA: at(0), iB: at(4), iC: at(8), iD: at(12), iE: at(16), iF: at(20), iG: at(24), iH: at(28), iI: at(32) };
  const vP = varyingProperty('vec3', 'vKrP');
  const vN = varyingProperty('vec3', 'vKrN');
  const vK = varyingProperty('vec4', 'vKrK');
  const vA = varyingProperty('vec4', 'vKrA');
  const vB = varyingProperty('vec4', 'vKrB');
  const vC = varyingProperty('vec4', 'vKrC');
  const vD = varyingProperty('vec4', 'vKrD');
  const vE = varyingProperty('vec4', 'vKrE');
  const vF = varyingProperty('vec4', 'vKrF');
  const vG = varyingProperty('vec4', 'vKrG');
  const vH = varyingProperty('vec4', 'vKrH');
  const vI = varyingProperty('vec4', 'vKrI');      // (bateria, etap 1) udział glinu
  const vertex = Fn(() => {
    const K = V4(attribute('aK', 'vec4'));
    const A = V4(attribute('iA', 'vec4'));
    const B = V4(attribute('iB', 'vec4'));
    const E = V4(attribute('iE', 'vec4'));
    const kind = F1(floor(B.w.add(0.5)));
    const isCoil = isK(kind, 0.0);
    const face = F1(floor(K.w.add(0.5)));
    const ThL = F1(max(B.y, 0.0));
    // krąg: kolumny od końca taśmy; trzpień / piasta: zwykły walec
    const thEnd = F1(mod(ThL, TAU));
    const thLoc = F1(mix(K.x.mul(TAU), thEnd.add(K.x.mul(TAU)), isCoil));
    const thMax = F1(ThL.sub(TAU).add(K.x.mul(TAU)));
    const has = F1(step01(thMax));
    // kolumna bez metalu (pierwszy zwój jeszcze nie sięga) — zapada się wewnątrz trzpienia; otwór kręgu 0,5 j. od płaszcza
    // trzpienia (bez migotania głębi z trzpieniem)
    const rOutC = F1(mix(B.x.sub(2.0), B.x.add(T_).add(max(thMax, 0.0).mul(P_ / TAU)), has));
    const rOut = F1(mix(E.w, rOutC, isCoil));
    const rIn = F1(mix(float(4.0), mix(B.x.sub(2.0), B.x.add(0.5), has), isCoil));
    const rho = F1(mix(rIn, rOut, K.y));
    const thW = F1(A.w.sub(thLoc));
    const cw = F1(cos(thW));
    const sw = F1(sin(thW));
    const P = V3(vec3(A.x.add(rho.mul(cw)), A.y.add(B.z.mul(K.z)), A.z.add(rho.mul(sw))));
    vP.assign(P);
    const nR = V3(vec3(cw, 0.0, sw));
    const nT = V3(vec3(sw, 0.0, cw.negate()));
    const n = V3(mix(mix(mix(mix(vec3(0.0, 1.0, 0.0), vec3(0.0, -1.0, 0.0), isK(face, 1.0)), nR, isK(face, 2.0)), nR.negate(), isK(face, 3.0)), nT, isK(face, 4.0)));
    vN.assign(n);
    vK.assign(vec4(K.x, K.y, K.z, face));
    vA.assign(A); vB.assign(B);
    vC.assign(attribute('iC', 'vec4')); vD.assign(attribute('iD', 'vec4')); vE.assign(E);
    vF.assign(attribute('iF', 'vec4')); vG.assign(attribute('iG', 'vec4')); vH.assign(attribute('iH', 'vec4'));
    vI.assign(attribute('iI', 'vec4'));
    return cameraProjectionMatrix.mul(modelViewMatrix.mul(vec4(P, 1.0)));
  })();
  const fragment = Fn(() => {
    const P = V3(vP);
    const N0 = V3(normalize(vN));
    const V = V3(normalize(U.cam.sub(P)));
    const N = V3(N0.mul(sign(dot(N0, V).add(1e-5))));
    const kind = F1(floor(vB.w.add(0.5)));
    const isCoil = isK(kind, 0.0);
    const isMan = isK(kind, 1.0);
    const isHub = isK(kind, 2.0);
    const face = F1(floor(vK.w.add(0.5)));
    const isFlat = F1(max(isK(face, 0.0), isK(face, 1.0)));
    const isOut = isK(face, 2.0);
    const isIn = isK(face, 3.0);
    const isStep = isK(face, 4.0);
    const px = F1(pxWorld(U.cam, P));
    // układ kręgu: promień, kąt wzdłuż taśmy od czoła (θ_w = φ − θ)
    const dx = F1(P.x.sub(vA.x));
    const dz = F1(P.z.sub(vA.z));
    const rho = F1(sqrt(dx.mul(dx).add(dz.mul(dz))));
    const thW = F1(atan(dz, dx));
    const thLoc = F1(mod(vA.w.sub(thW), TAU));
    const r0 = F1(vB.x);
    const ThL = F1(max(vB.y, 1e-4));
    const H = F1(max(vB.z, 1.0));
    // --- KRĄG ---
    // wierzch / spód: numer zwoju i położenie w skoku z promienia i kąta
    const uS = F1(rho.sub(r0).div(P_).sub(thLoc.div(TAU)));
    const nW = F1(floor(uS));
    const d = F1(uS.sub(nW).mul(P_));
    // płaszcz: ostatni zwój pod tym kątem (największe Θ ≤ Θ_L), otwór — pierwszy, czoło — koniec
    const ThOut = F1(ThL.sub(mod(ThL.sub(thLoc), TAU)));
    const Th = F1(mix(mix(mix(nW.mul(TAU).add(thLoc), ThOut, isOut), thLoc, isIn), ThL, isStep));
    const lam = F1(Th.mul(RC0).add(Th.mul(Th).mul(P_ / (2 * TAU))));
    const inside = F1(step01(Th.add(1e-3)).mul(step01(ThL.sub(Th).add(0.5))).mul(step01(nW.add(0.5)).mul(isFlat).add(float(1.0).sub(isFlat))));
    const yRel = F1(P.y.sub(vA.y).div(H).mul(2.0).sub(1.0));
    // wierzch i spód kręgu to brzegi zwojów: brzeg w kręgu traci ciepło jedną stroną (lica zwoju osłaniają sąsiednie
    // zwoje), nie trzema jak brzeg wolnej taśmy — spadek T przy brzegu jak na 0,8 półszerokości taśmy
    const latJ = F1(mix(mix(float(-80.0), float(80.0), isK(face, 1.0)), yRel.mul(-100.0), max(max(isOut, isIn), isStep)));
    const upJ = F1(mix(mix(mix(d.sub(T_ / 2), float(-T_ / 2), isOut), float(T_ / 2), isIn), rho.sub(r0).sub(ThL.mul(P_ / TAU)).sub(T_ / 2), isStep));
    // temperatura: przedziały zwojów (środki), świeża taśma w ostatnim zwoju (przy zwijaniu — do T na stycznej)
    const nb = F1(max(floor(ThL.div(TAU).sub(1e-4)), 0.0));
    const q = F1(clamp(Th.div(TAU).sub(0.5), 0.0, 11.0));
    const b0 = F1(min(floor(q), nb));
    const b1 = F1(min(b0.add(1.0), nb));
    const Tb = F1(mix(bin12(vF, vG, vH, b0), bin12(vF, vG, vH, b1), q.sub(floor(q))));
    const fresh = F1(step01(vD.x).mul(smoothstep(ThL.sub(TAU), ThL, Th)));
    const Tc = F1(mix(Tb, vD.x, fresh));
    // wzór lica w układzie masy: koniec taśmy = taśma na stycznej
    const Lc = F1(vD.y);
    const pc = F1(Lc.sub(lam).mul(vC.y).sub(vC.x));
    // PRZERWA POLA: wnęka między zwojami (rozciągnięta do piksela), puste — sierp przy czole i poza końcem
    const gapD = F1(abs(d.sub(T_ + (P_ - T_) / 2)));
    const gw = F1(max(float((P_ - T_) / 2), px.mul(0.5)));
    const gap = F1(clamp(float((P_ - T_) / 2).div(gw), 0.0, 1.0).mul(exp(gapD.div(gw).mul(gapD.div(gw)).negate())).mul(isFlat));
    const empty = F1(float(1.0).sub(inside));
    // wnęka przerwy (szczelina 1 × 200 j.) promieniuje jak ciało czarne (ε → 1), czysty metal brzegu — ε ≈ 0,45: szew
    // świeci ok. 2,2 × jaśniej od brzegów (świecąca spirala), w świetle odbitym jest ciemny
    const cav = F1(mix(mix(float(1.0), float(2.2), gap), float(0.35), empty));
    const refl = F1(mix(mix(float(1.0), float(0.1), gap), float(0.06), empty));
    // (runda 9, dopracowanie) wierzch i spód kręgu to ściany brzegu taśmy (`side` = 1): żar czystego lica z T zwoju (ta
    // sama funkcja co taśma i arkusz na sztorc — `ZAR_BRZEG.sideDT`), szwy między zwojami świecą jaśniej (wnęka)
    const xal = F1(clamp(vI.x, 0.0, 1.0));
    const L = stripLico(U, LM, P, N, V, Tc, pc, latJ, upJ, vC.w, [vC.z, xal], cav, refl, isFlat);
    // brzegi cięcia: czoło (λ = 0) i koniec (λ = L)
    const eH = edgeAt(vD.z, vD.w);
    const eT = edgeAt(vE.x, vE.y);
    const gH = edgeGlow(L.TsV, eH.E, eH.w, lam, px);
    const gT = edgeGlow(L.TsV, eT.E, eT.w, max(Lc.sub(lam), 0.0), px);
    const edgeE = V3(heatColorX(gH.T, vC.z, xal).mul(gH.P.mul(step01(vD.z))).add(heatColorX(gT.T, vC.z, xal).mul(gT.P.mul(step01(vE.x)))).mul(L.gainE).mul(inside));
    // pole trzymające przerwę: chłodna kreska w szwie, gdy krąg jest na trzpieniu (pod progiem poświaty)
    const fieldGap = V3(vec3(0.05, 0.3, 0.42).mul(gap.mul(vE.z).mul(0.5)));
    const coilC = V3(L.col.add(edgeE).add(fieldGap));
    // --- TRZPIEŃ I PIASTA (stal, szczelina chwytu, pierścień palców pola, promienie piasty, znacznik) ---
    const ndl = F1(max(dot(N, U.sunDir), 0.0));
    const shadow = F1(vesselShadow(U, P.add(N.mul(6.0))));
    const light = V3(U.sunColor.mul(ndl.mul(shadow)).add(U.ambient.mul(N.y.mul(0.3).add(0.7))).add(vec3(0.05, 0.045, 0.04)));
    const thS = F1(min(thLoc, float(TAU).sub(thLoc)));
    const slotD = F1(thS.mul(max(rho, 8.0)));
    const slotW = F1(max(float(2.5), px.mul(0.6)));
    const slot = F1(exp(slotD.div(slotW).mul(slotD.div(slotW)).negate()).mul(float(2.5).div(slotW)).mul(step01(rho.sub(12.0))));
    const rimD = F1(abs(rho.sub(r0.sub(3.0))));
    const rim = F1(exp(rimD.div(slotW).mul(rimD.div(slotW)).negate()).mul(float(2.5).div(slotW)).mul(isK(face, 0.0)));
    const steel = V3(vec3(0.15, 0.155, 0.168).mul(float(1.0).sub(slot.mul(0.6))));
    const specM = F1(pow(max(dot(reflect(V.negate(), N), U.sunDir), 0.0), 24.0).mul(0.25).mul(shadow));
    const fieldE = V3(vec3(0.16, 0.72, 1.0).mul(slot.mul(1.1).add(rim.mul(0.8)).mul(vE.z)));
    const manC = V3(steel.mul(light).add(U.sunColor.mul(specM)).add(fieldE));
    // piasta: 6 promieni (ciemne / jasne), żółty znacznik na jednym — obrót czytelny z góry
    const spoke = F1(smoothstep(0.55, 0.75, cos(thLoc.mul(6.0))));
    const markD = F1(thS.mul(max(rho, 8.0)));
    const mark = F1(float(1.0).sub(smoothstep(4.0, 7.0, markD)).mul(step01(rho.sub(14.0))).mul(isK(face, 0.0)));
    const hubAlb = V3(mix(mix(vec3(0.07, 0.072, 0.08), vec3(0.2, 0.205, 0.22), spoke), vec3(0.5, 0.33, 0.04), mark));
    const hubC = V3(hubAlb.mul(light).add(U.sunColor.mul(specM.mul(0.5))));
    const outc = vec3(0.0).toVar();
    outc.assign(coilC.mul(isCoil).add(manC.mul(isMan)).add(hubC.mul(isHub)));
    const lum = dot(outc, LUMA);
    outc.mulAssign(min(float(1.0), float(2.4).div(max(lum, 1e-3))));
    return vec4(max(outc, vec3(0.0)), 1.0);
  })();
  const m = new NodeMaterial();
  m.name = 'ZwijanieKregi';
  m.vertexNode = vertex;
  m.fragmentNode = fragment;
  m.side = THREE.DoubleSide;
  m.fog = false;
  m.lights = false;
  m.toneMapped = false;
  void length; void vec2;
  return { material: m, attrs };
}
