// HUTA — element 4 (dzielenie), runda 9, etap „Zwijarka”: WSTĘGA TAŚMY DO ZWIJAREK (TSL, 1 rysunek, partia 2 instancji).
// Tylko TSL, graf raz na moduł; uniformy od zer (pułapka 46); bez pochodnych ekranu.
//
// Taśma w programie KRĘGI od x 3610 (szew z pasmem w miejscu, gdzie jest jeszcze płaska) przez SKRĘTARKĘ, ŁUK i BIEG do
// stycznej zwijarki. Droga jest stała: rama przekroju co `RIB.ds` j. drogi w buforze storage (środek, oś szerokości w,
// normalna lica n — `zwijanieGeom.js` `frameAt`), wierzchołek liczy shader. Instancja = odcinek drogi [s_a, s_b] z metalem:
//   0  pasmo linii trasą zwijarek (od 3610 albo od czoła do stycznej / czoła),
//   1  OGON kręgu po cięciu (od tyłu ogona — brzeg cięcia — do stycznej).
// Wierzchołki próbek poza [s_a, s_b] zapadają się na końcach (bez trójkątów); końce mają czoła z żarem brzegu cięcia
// (`krawedzTSL.js`), czoło na stycznej (taśma wchodzi w krąg) — bez czoła. Lico: `licoTasmyTSL.js` (to samo co arkusz).
// Rekord instancji (`RIB_STRIDE` f32): iA = (s_a, s_b, współrzędna wzoru przy s_b, wzoru na 1 j.), iB = (T̃ przy s_b,
// T̃ przy s_a, udział miedzi, ξ), iC = brzeg przy s_b (nadwyżka T̃, wiek [τ], zmiana wieku na 1 j. w poprzek, czoło
// rysowane 0 / 1), iD = brzeg przy s_a (to samo).
import * as THREE from 'three';
import { NodeMaterial, StorageBufferAttribute } from 'three/webgpu';
import {
  Fn, abs, attribute, cameraProjectionMatrix, clamp, dot, float, floor, int, max, min, mix, modelViewMatrix, normalize, sign, storage,
  varyingProperty, vec3, vec4
} from 'three/tsl';
import { LUMA, wytopNodesOf } from '../wytop/wspolneTSL.js';
import { edgeAt, edgeGlow, pxWorld } from './krawedzTSL.js';
import { heatColorX } from './arkuszTSL.js';
import { stripLico } from './licoTasmyTSL.js';
import { S_TAN, frameAt } from './zwijanieGeom.js';
import { XB } from './geometria.js';

/** Próbki drogi wstęgi: od noża do stycznej Z2 (+ zapas). */
export const RIB = Object.freeze({ s0: Math.floor(XB) - 3, ds: 3, hw: 100.2, ht: 4.5 });
export const RIB_N = Math.ceil((S_TAN[1] + 9 - RIB.s0) / RIB.ds) + 1;
// (bateria, etap 1) iE = (udział glinu, 0, 0, 0)
export const RIB_STRIDE = 20;
export const RIB_CAP = 2;

const F1 = (e) => { const v = float(0.0).toVar(); v.assign(e); return v; };
const V3 = (e) => { const v = vec3(0.0).toVar(); v.assign(e); return v; };
const V4 = (e) => { const v = vec4(0.0).toVar(); v.assign(e); return v; };
const step01 = (x) => clamp(x.mul(1e6), 0.0, 1.0);
const isK = (k, v) => F1(float(1.0).sub(min(abs(k.sub(v)), 1.0)));

/** Bufor storage ram przekroju drogi (stały): `RIB_N` × 3 vec4 (środek + ψ, w, n). */
export function createRibbonFrames() {
  const array = new Float32Array(RIB_N * 12);
  const F = new Float64Array(13);
  for (let i = 0; i < RIB_N; i++) {
    frameAt(RIB.s0 + RIB.ds * i, F);
    const o = i * 12;
    array[o] = F[0]; array[o + 1] = F[1]; array[o + 2] = F[2]; array[o + 3] = F[12];
    array[o + 4] = F[6]; array[o + 5] = F[7]; array[o + 6] = F[8];
    array[o + 8] = F[9]; array[o + 9] = F[10]; array[o + 10] = F[11];
  }
  const attr = new StorageBufferAttribute(array, 4);
  const node = storage(attr, 'vec4', RIB_N * 3).toReadOnly().setName('ZwijanieRamy');
  return { array, attr, node };
}

/**
 * Siatka wstęgi: wierzchołek aR = (numer próbki, w poprzek −1…1, po grubości −1…1, ściana: 0 wierzch, 1 spód, 2 brzeg +w,
 * 3 brzeg −w, 4 czoło przy s_a, 5 czoło przy s_b).
 */
export function createRibbonGeometry() {
  const a = [];
  const tri = (p) => { for (const v of p) a.push(...v); };
  for (let i = 0; i < RIB_N - 1; i++) {
    const q = (j, l, u, f) => [j, l, u, f];
    for (const [f, l0, u0, l1, u1] of [[0, -1, 1, 1, 1], [1, 1, -1, -1, -1], [2, 1, 1, 1, -1], [3, -1, -1, -1, 1]]) {
      const A = q(i, l0, u0, f); const B = q(i, l1, u1, f); const C = q(i + 1, l1, u1, f); const D = q(i + 1, l0, u0, f);
      tri([A, B, C, A, C, D]);
    }
  }
  for (const f of [4, 5]) tri([[0, -1, -1, f], [0, 1, -1, f], [0, 1, 1, f], [0, -1, -1, f], [0, 1, 1, f], [0, -1, 1, f]]);
  const g = new THREE.InstancedBufferGeometry();
  const arr = new Float32Array(a);
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(arr.length / 4 * 3), 3));
  g.setAttribute('aR', new THREE.BufferAttribute(arr, 4));
  g.instanceCount = 0;
  return g;
}

/** Materiał wstęgi. `U` — uniformy wytopu, `LM` — uniformy metalu linii, `frames` — węzeł ram, `buf` — bufor instancji. */
export function createRibbonMaterial(U0, LM, frames, buf) {
  const U = wytopNodesOf(U0);
  const iA = new THREE.InterleavedBufferAttribute(buf, 4, 0);
  const iB = new THREE.InterleavedBufferAttribute(buf, 4, 4);
  const iC = new THREE.InterleavedBufferAttribute(buf, 4, 8);
  const iD = new THREE.InterleavedBufferAttribute(buf, 4, 12);
  const iE = new THREE.InterleavedBufferAttribute(buf, 4, 16);
  const vP = varyingProperty('vec3', 'vRbP');
  const vN = varyingProperty('vec3', 'vRbN');
  const vL = varyingProperty('vec4', 'vRbL');      // s, w poprzek, po grubości, ściana
  const vA = varyingProperty('vec4', 'vRbA');
  const vB = varyingProperty('vec4', 'vRbB');
  const vC = varyingProperty('vec4', 'vRbC');
  const vD = varyingProperty('vec4', 'vRbD');
  const vE = varyingProperty('vec4', 'vRbE');      // (bateria, etap 1) udział glinu
  const vertex = Fn(() => {
    const R = V4(attribute('aR', 'vec4'));
    const A = V4(attribute('iA', 'vec4'));
    const face = F1(floor(R.w.add(0.5)));
    const capA = isK(face, 4.0);
    const capB = isK(face, 5.0);
    const sI = F1(float(RIB.s0).add(R.x.mul(RIB.ds)));
    const sv = F1(mix(mix(clamp(sI, A.x, A.y), A.x, capA), A.y, capB));
    const k = F1(clamp(sv.sub(RIB.s0).div(RIB.ds), 0.0, RIB_N - 1.001));
    const k0 = F1(floor(k));
    const fk = F1(k.sub(k0));
    const i0 = int(k0).mul(3);
    const P0 = V4(frames.element(i0));
    const P1 = V4(frames.element(i0.add(3)));
    const W0 = V4(frames.element(i0.add(1)));
    const W1 = V4(frames.element(i0.add(4)));
    const N0 = V4(frames.element(i0.add(2)));
    const N1 = V4(frames.element(i0.add(5)));
    const C0 = V3(mix(P0.xyz, P1.xyz, fk));
    const Wv = V3(normalize(mix(W0.xyz, W1.xyz, fk)));
    const Nv = V3(normalize(mix(N0.xyz, N1.xyz, fk)));
    const Tv = V3(normalize(P1.xyz.sub(P0.xyz).add(vec3(1e-6, 0.0, 0.0))));
    // czoło niewidoczne (taśma wchodzi w krąg na stycznej) — zapada się w punkt
    const Cq = V4(attribute('iC', 'vec4'));
    const Dq = V4(attribute('iD', 'vec4'));
    const capOn = F1(float(1.0).sub(capA.mul(float(1.0).sub(Dq.w))).sub(capB.mul(float(1.0).sub(Cq.w))));
    const lat = F1(R.y.mul(capOn));
    const up = F1(R.z.mul(capOn));
    const P = V3(C0.add(Wv.mul(lat.mul(RIB.hw))).add(Nv.mul(up.mul(RIB.ht))));
    vP.assign(P);
    const nF = V3(mix(mix(mix(mix(Nv, Nv.negate(), isK(face, 1.0)), Wv, isK(face, 2.0)), Wv.negate(), isK(face, 3.0)), Tv.negate(), capA));
    vN.assign(mix(nF, Tv, capB));
    vL.assign(vec4(sv, R.y.mul(RIB.hw), R.z.mul(RIB.ht), face));
    vA.assign(A);
    vB.assign(attribute('iB', 'vec4'));
    vC.assign(Cq);
    vD.assign(Dq);
    vE.assign(attribute('iE', 'vec4'));
    return cameraProjectionMatrix.mul(modelViewMatrix.mul(vec4(P, 1.0)));
  })();
  const fragment = Fn(() => {
    const P = V3(vP);
    const N0 = V3(normalize(vN));
    const V = V3(normalize(U.cam.sub(P)));
    const N = V3(N0.mul(sign(dot(N0, V).add(1e-5))));
    const s = F1(vL.x);
    const latJ = F1(vL.y);
    const upJ = F1(vL.z);
    const sa = F1(vA.x);
    const sb = F1(vA.y);
    const f = F1(clamp(s.sub(sa).div(max(sb.sub(sa), 1e-3)), 0.0, 1.0));
    const T = F1(mix(vB.y, vB.x, f));
    const dFr = F1(max(sb.sub(s), 0.0));
    const dRe = F1(max(s.sub(sa), 0.0));
    const pc = F1(vA.z.add(dFr.mul(vA.w)).negate());
    const xcu = F1(vB.z);
    const xal = F1(clamp(vE.x, 0.0, 1.0));
    // (runda 9, poprawki) ściany brzegu (2, 3) świecą z T rdzenia — z góry na sztorc widać właśnie brzeg
    const faceF = F1(floor(vL.w.add(0.5)));
    const sideF = F1(max(isK(faceF, 2.0), isK(faceF, 3.0)));
    const L = stripLico(U, LM, P, N, V, T, pc, latJ, upJ, vB.w, [xcu, xal], float(1.0), float(1.0), sideF);
    // żar brzegów cięcia na końcach (nadwyżka i pas z wieku, rozciągnięte do piksela)
    const px = F1(pxWorld(U.cam, P));
    const eF = edgeAt(vC.x, vC.y.add(vC.z.mul(latJ)));
    const eR = edgeAt(vD.x, vD.y.add(vD.z.mul(latJ)));
    const gF = edgeGlow(L.TsV, eF.E, eF.w, dFr, px);
    const gR = edgeGlow(L.TsV, eR.E, eR.w, dRe, px);
    const edgeE = V3(heatColorX(gF.T, xcu, xal).mul(gF.P.mul(step01(vC.x))).add(heatColorX(gR.T, xcu, xal).mul(gR.P.mul(step01(vD.x)))).mul(L.gainE));
    const outc = vec3(0.0).toVar();
    outc.assign(L.col.add(edgeE));
    const lum = dot(outc, LUMA);
    outc.mulAssign(min(float(1.0), float(2.4).div(max(lum, 1e-3))));
    return vec4(max(outc, vec3(0.0)), 1.0);
  })();
  const m = new NodeMaterial();
  m.name = 'ZwijanieWstega';
  m.vertexNode = vertex;
  m.fragmentNode = fragment;
  m.side = THREE.DoubleSide;
  m.fog = false;
  m.lights = false;
  m.toneMapped = false;
  return { material: m, attrs: { iA, iB, iC, iD, iE } };
}
