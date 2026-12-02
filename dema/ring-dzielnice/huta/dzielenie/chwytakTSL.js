// HUTA — element 4 (dzielenie), runda 9, dopracowanie: CHWYTAKI — partia prostopadłościanów maszyn chwytu (1 rysunek,
// nieprzezroczysta). Tylko TSL, graf raz na moduł; bez pochodnych ekranu. Bryły z modelu (`chwytak.js` `gripperBoxes`):
// korpus na torze, słup, RAMIĘ (płyta wysuwana ku krawędzi arkusza — z góry ≥ 40 j. w każdą stronę) i SZCZĘKA z licami
// pola pod narożnikiem chwytanej krawędzi; do tego pasy ostrzegawcze na końcach korpusu i na przodzie ramienia.
// Światło jak w materiale otoczenia (`../formowanie/otoczenieTSL.js`): słońce z cieniem naczynia, niebo, odbicie pokładu,
// ŚWIATŁO LINII (żar taśmy i arkuszy oświetla ramiona od spodu), połysk, miękkie ściśnięcie jasności. Lico pola świeci
// z liczonej siły chwytu (≤ ok. 0,9 HDR — tylko lico emitera może dojść do progu poświaty).
// Rekord instancji (`CHW_STRIDE` f32): iA = (środek x, y, z, rodzaj), iB = (półosie x, y, z, jasność lica pola),
// iC = (barwa r, g, b liniowa, 0). Rodzaje `CHW_RODZAJ`.
import * as THREE from 'three';
import { NodeMaterial } from 'three/webgpu';
import { Fn, abs, attribute, cameraProjectionMatrix, clamp, dot, float, floor, fract, max, min, mix, modelViewMatrix, normalize, pow, reflect, sign, smoothstep, varyingProperty, vec3, vec4 } from 'three/tsl';
import { LUMA, wytopNodesOf } from '../wytop/wspolneTSL.js';
import { lineLight, vesselShadow } from '../formowanie/swiatloLinii.js';
import { HALA } from '../formowanie/geometria.js';

export const CHW_STRIDE = 12;
/** Pojemność partii: 4 wózki × 6 brył. */
export const CHW_CAP = 32;
/** Rodzaje brył: farba (żółć maszyn), pasy ostrzegawcze (żółto-czarne ukośne), stal (ciemna, połysk), szczęka (obudowa
 *  z licami pola na wierzchu i od strony arkusza). */
export const CHW_RODZAJ = Object.freeze({ FARBA: 0, PASY: 1, STAL: 2, SZCZEKA: 3 });

const F1 = (e) => { const v = float(0.0).toVar(); v.assign(e); return v; };
const V3 = (e) => { const v = vec3(0.0).toVar(); v.assign(e); return v; };
const V4 = (e) => { const v = vec4(0.0).toVar(); v.assign(e); return v; };
const isK = (k, v) => float(1.0).sub(min(abs(k.sub(v)), 1.0));

/** Siatka: pudło jednostkowe (−1…1)³ — 6 ścian po 2 trójkąty; atrybut `aF` — normalna ściany. */
export function createGripperGeometry() {
  const pos = [];
  const nor = [];
  const face = (n, u, v) => {
    const c = (a, b) => [n[0] + u[0] * a + v[0] * b, n[1] + u[1] * a + v[1] * b, n[2] + u[2] * a + v[2] * b];
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { pos.push(...c(a, b)); nor.push(...n); }
  };
  face([1, 0, 0], [0, 1, 0], [0, 0, 1]); face([-1, 0, 0], [0, 0, 1], [0, 1, 0]);
  face([0, 1, 0], [0, 0, 1], [1, 0, 0]); face([0, -1, 0], [1, 0, 0], [0, 0, 1]);
  face([0, 0, 1], [1, 0, 0], [0, 1, 0]); face([0, 0, -1], [0, 1, 0], [1, 0, 0]);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('aF', new THREE.BufferAttribute(new Float32Array(nor), 3));
  g.instanceCount = 0;
  return g;
}

/**
 * Materiał partii chwytaków. `U` — uniformy wytopu (kamera, słońce, niebo), `LU` — blok świateł linii (`zl.LU`), `buf` —
 * `InstancedInterleavedBuffer` (krok `CHW_STRIDE`).
 */
export function createGripperMaterial(U0, LU, buf) {
  const U = wytopNodesOf(U0);
  const iA = new THREE.InterleavedBufferAttribute(buf, 4, 0);
  const iB = new THREE.InterleavedBufferAttribute(buf, 4, 4);
  const iC = new THREE.InterleavedBufferAttribute(buf, 4, 8);
  const vP = varyingProperty('vec3', 'vChP');
  const vN = varyingProperty('vec3', 'vChN');
  const vA = varyingProperty('vec4', 'vChA');
  const vB = varyingProperty('vec4', 'vChB');
  const vC = varyingProperty('vec4', 'vChC');
  const vL = varyingProperty('vec3', 'vChL');
  const vertex = Fn(() => {
    const p0 = attribute('position', 'vec3');
    const A = V4(attribute('iA', 'vec4'));
    const Bq = V4(attribute('iB', 'vec4'));
    const P = V3(A.xyz.add(p0.mul(Bq.xyz)));
    vP.assign(P);
    vN.assign(attribute('aF', 'vec3'));
    vA.assign(A);
    vB.assign(Bq);
    vC.assign(attribute('iC', 'vec4'));
    vL.assign(p0);
    return cameraProjectionMatrix.mul(modelViewMatrix.mul(vec4(P, 1.0)));
  })();
  const fragment = Fn(() => {
    const P = V3(vP);
    const N0 = V3(normalize(vN));
    const V = V3(normalize(U.cam.sub(P)));
    const N = V3(N0.mul(sign(dot(N0, V).add(1e-5))));
    const kind = F1(floor(vA.w.add(0.5)));
    const isStripe = F1(isK(kind, 1.0));
    const isSteel = F1(isK(kind, 2.0));
    const isJaw = F1(isK(kind, 3.0));
    const base = V3(vC.xyz);
    // pasy ostrzegawcze: ukośne w planie (x + z), szerokość 7 j.
    const band = F1(step01(fract(P.x.add(P.z).div(14.0)).sub(0.5)));
    const stripeAlb = V3(mix(base, vec3(0.04, 0.04, 0.045), band));
    // szczęka: lico pola na wierzchu i od strony arkusza (+z) — wąskie listwy emitera (2 j. od krawędzi ściany obudowy),
    // reszta obudowy ciemna; brzegi szczęki — jaśniejsza stal
    const H = V3(vB.xyz);
    const L = V3(vL);
    const faceTop = F1(smoothstep(0.5, 0.9, N0.y));
    const faceFront = F1(smoothstep(0.5, 0.9, N0.z));
    const inset = F1(min(H.x.sub(abs(L.x).mul(H.x)), mix(H.z.sub(abs(L.z).mul(H.z)), H.y.sub(abs(L.y).mul(H.y)), faceFront)));
    const lico = F1(max(faceTop, faceFront).mul(smoothstep(0.8, 1.6, inset)).mul(isJaw));
    const albedo = V3(mix(mix(base, stripeAlb, isStripe), vec3(0.03, 0.032, 0.036), lico));
    // światło (jak otoczenie): słońce z cieniem naczynia, niebo, odbicie pokładu, światło linii (żar)
    const sv = F1(vesselShadow(U, P.add(N0.mul(sign(dot(N0, U.sunDir).add(1e-5))).mul(6.0))));
    const ndl = F1(max(dot(N, U.sunDir), 0.0));
    const sky = V3(U.ambient.mul(N.y.mul(0.3).add(0.7)));
    const deckGlow = F1(clamp(N.y.negate(), 0.0, 1.0).mul(smoothstep(float(HALA.deckY), float(HALA.deckY + 900), P.y).mul(-0.6).add(1.0)));
    const bounce = V3(U.sunColor.mul(U.sunDir.y.mul(0.14)).mul(deckGlow).add(vec3(0.05, 0.044, 0.038).mul(N.y.mul(-0.3).add(0.7))));
    const line = V3(lineLight(U, LU, P, N));
    const lightv = V3(U.sunColor.mul(ndl.mul(sv)).add(sky).add(bounce).add(line));
    const r = V3(reflect(V.negate(), N));
    const specS = F1(pow(max(dot(r, U.sunDir), 0.0), 40.0).mul(sv).mul(0.5));
    const gloss = F1(isSteel.mul(0.75).add(isJaw.mul(0.4)).add(0.12));
    const lit = V3(albedo.mul(lightv).add(U.sunColor.mul(specS.mul(gloss))));
    const lum = F1(dot(lit, LUMA));
    lit.mulAssign(float(1.0).div(lum.mul(1.5).add(1.0)));
    // LICO POLA: cyjan z siły chwytu (pod progiem poświaty — najwyżej ok. 0,9)
    const cyan = vec3(0.16, 0.72, 1.0);
    const em = V3(cyan.mul(lico.mul(clamp(vB.w, 0.0, 1.2))));
    return vec4(lit.add(em), 1.0);
  })();
  const m = new NodeMaterial();
  m.name = 'DzielenieChwytaki';
  m.vertexNode = vertex;
  m.fragmentNode = fragment;
  m.side = THREE.FrontSide;
  m.fog = false;
  m.lights = false;
  m.toneMapped = false;
  return { material: m, attrs: { iA, iB, iC } };
}

/** 1 dla x > 0. */
function step01(x) { return clamp(x.mul(1e6), 0.0, 1.0); }
