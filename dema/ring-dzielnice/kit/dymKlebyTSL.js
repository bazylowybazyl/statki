// DZIELNICE RINGU — zestaw wspólny, OBRAZ KŁĘBÓW NAD KOMINAMI (TSL, jedna partia: jeden rysunek na wszystkie kominy).
//
// Uwaga użytkownika do pierwszej wersji (2026-11-22, zbliżenie komina huty; kłęby rysował `SmugaObraz` huty): kłęby jak
// płaskie, jednolite placki, przy kominie prostokątna plama, inny dym niż warstwa w płaszczyźnie gry — „dopracuj grafikę
// dymu”. Ten obraz kłębu z modelu `kit/dym.js` (`createChimneyPlumes`, rekord `DYM_PUFF`):
//   • KSZTAŁT: kwad zwrócony do kamery, gęstość = cięciwa kuli × fbm (4 oktawy, zawinięta domena, wzór obrócony o kąt
//     kłębu i powoli „kłębiący się” z wiekiem) — postrzępiony brzeg, wiry w środku; poza kołem kwadu gęstość = 0 zawsze
//     (`edge`) — w obrazie huty narożniki kwadu miały gęstość z szumu (prostokątna plama);
//   • ŚWIATŁO: normalna kuli zaburzona szumem zawinięcia (bryła, nie placek), słońce z owinięciem, SAMOCIEŃ z grubości
//     (gęsty środek i strona od słońca ciemniej, cienki brzeg od słońca jaśniej), ciemniej w zagłębieniach wzoru;
//   • BARWA: skład kłębu (sadza, opary, para) × albedo, słońce i otoczenie WYGLĄDU SCENY DYMU warstwy gazu
//     (`createSmokeGasLook`, `setLook`) — kłęby i dym w płaszczyźnie gry to ten sam dym;
//   • PRZEJŚCIA: miękkie wejście u wylotu i wygaszanie na końcu toru (`fade` z modelu), bez żaru i bez bloomu (≤ 0,8).
// Kolejność rysowania: od najdalszego od kamery (sortowanie przez wstawianie, z klatki na klatkę prawie posortowane).
// Mieszanie premultiplied, bez zapisu głębi; wysokość kłębu w rekordzie jest już w jednostkach sceny.
import * as THREE from 'three';
import { NodeMaterial } from 'three/webgpu';
import {
  Fn, attribute, cameraProjectionMatrix, clamp, cos, dot, exp, float, floor, fract, max, min, mix, modelViewMatrix, normalize,
  sin, smoothstep, sqrt, uniform, varyingProperty, vec2, vec3, vec4
} from 'three/tsl';
import { zbierzZakresy } from '../../../src/3d/zakresyWysylki.js';
import { DYM_PUFF, DYM_PUFF_N } from './dym.js';

export const KLEB_STRIDE = 12;      // x, h, z, r | τ, sadza, opary, widoczność | ziarno, kąt, wiek, 0

function klebMaterial(U) {
  const vUv = varyingProperty('vec2', 'vDkUv');
  const vA = varyingProperty('vec4', 'vDkA');
  const vB = varyingProperty('vec4', 'vDkB');
  const vS = varyingProperty('vec3', 'vDkSun');
  const vertex = Fn(() => {
    const p = attribute('position', 'vec3');
    const iA = attribute('iA', 'vec4');
    const iB = attribute('iB', 'vec4');
    const iC = attribute('iC', 'vec4');
    const mvC = vec4(0.0).toVar();
    mvC.assign(modelViewMatrix.mul(vec4(iA.x, iA.y, iA.z, 1.0)));
    const mv = vec4(0.0).toVar();
    mv.assign(vec4(mvC.xy.add(p.xy.mul(iA.w)), mvC.z, 1.0));
    vUv.assign(p.xy);
    vA.assign(iB);
    vB.assign(iC);
    vS.assign(normalize(modelViewMatrix.mul(vec4(U.sun, 0.0)).xyz));
    return cameraProjectionMatrix.mul(mv);
  })();
  const hash = (q) => fract(sin(dot(q, vec2(127.1, 311.7))).mul(43758.5453));
  const vnoise = (q) => {
    const i = floor(q);
    const f = fract(q);
    const u = f.mul(f).mul(float(3.0).sub(f.mul(2.0)));
    const a = hash(i);
    const b = hash(i.add(vec2(1.0, 0.0)));
    const c = hash(i.add(vec2(0.0, 1.0)));
    const d = hash(i.add(vec2(1.0, 1.0)));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  };
  // fbm 0…1 (wagi 0,5^k, normalizowane); przesunięcia oktaw — bez powtarzania wzoru między oktawami
  const fbm = (q, oct) => {
    let s = float(0.0);
    let w = 0.5, wsum = 0;
    let qq = q;
    for (let k = 0; k < oct; k++) {
      s = s.add(vnoise(qq).mul(w));
      wsum += w;
      w *= 0.5;
      qq = qq.mul(2.03).add(vec2(1.7 + k * 3.1, 9.2 - k * 2.3));
    }
    return s.div(wsum);
  };
  const fragment = Fn(() => {
    const d2 = float(0.0).toVar();
    d2.assign(dot(vUv, vUv));
    // poza kołem kwadu nic (narożniki kwadu nie mają gęstości z szumu)
    const edge = float(1.0).sub(smoothstep(0.55, 1.0, d2)).toVar();
    const chord = float(0.0).toVar();
    chord.assign(sqrt(max(float(1.0).sub(d2), 0.0)));
    // wzór obrócony o kąt kłębu, przesunięty ziarnem, powoli kłębiący się z wiekiem (vB.z)
    const ca = cos(vB.y);
    const sa = sin(vB.y);
    const q = vec2(0.0).toVar();
    q.assign(vec2(vUv.x.mul(ca).sub(vUv.y.mul(sa)), vUv.x.mul(sa).add(vUv.y.mul(ca))).mul(1.7)
      .add(vec2(vB.x.mul(53.1), vB.x.mul(17.3))).add(vec2(vB.z.mul(0.09), vB.z.mul(-0.06))));
    const w = vec2(0.0).toVar();
    w.assign(vec2(fbm(q.mul(0.85), 2), fbm(q.mul(0.85).add(vec2(4.7, 1.9)), 2)));
    const n = float(0.0).toVar();
    n.assign(fbm(q.add(w.sub(0.5).mul(1.25)), 5));
    // gęstość: kula z kłębiastym brzegiem (próg wąski — brzeg kalafiora, nie mgiełka), wiry w środku
    const billow = float(0.0).toVar();
    billow.assign(smoothstep(0.14, 0.58, chord.mul(1.15).add(n.sub(0.5).mul(1.3))).mul(edge));
    const dens = float(0.0).toVar();
    dens.assign(billow.mul(n.mul(1.15).add(0.22)));
    const tau = float(0.0).toVar();
    tau.assign(vA.x.mul(dens).mul(vA.w));
    const a = float(0.0).toVar();
    a.assign(float(1.0).sub(exp(tau.negate())));
    // światło: normalna kuli zaburzona szumem (bryła kłębów), słońce z owinięciem, samocień z grubości (gęste i od
    // słońca — ciemniej, cienki brzeg od słońca — jaśniej), zagłębienia wzoru ciemniej
    const nrm = normalize(vec3(vUv.add(w.sub(0.5).mul(1.2)).add(vec2(n.sub(0.5).mul(0.7))), chord.add(0.2)));
    const ndl = dot(nrm, vS).toVar();
    const sunK = clamp(ndl.mul(0.8).add(0.25), 0.0, 1.0);
    const shadow = exp(vA.x.mul(dens).mul(0.85).mul(float(1.0).sub(clamp(ndl, 0.0, 1.0).mul(0.7))).negate());
    const crevice = n.mul(0.45).add(0.55);
    const steam = clamp(float(1.0).sub(vA.y).sub(vA.z), 0.0, 1.0);
    const alb = U.alb0.mul(vA.y).add(U.alb1.mul(vA.z)).add(U.alb2.mul(steam));
    // otoczenie × 2: strona od słońca nie jest czarną dziurą (kłąb nad dachami widzi niebo i jasne dachy)
    const light = U.sunColor.mul(sunK.mul(shadow)).add(U.ambient.mul(2.0));
    const col = vec3(0.0).toVar();
    col.assign(min(alb.mul(light).mul(crevice), vec3(0.8)));
    return vec4(col.mul(a), a);
  })();
  const m = new NodeMaterial();
  m.name = 'DymKleby';
  m.vertexNode = vertex;
  m.fragmentNode = fragment;
  m.transparent = true;
  m.depthWrite = false;
  m.side = THREE.DoubleSide;
  m.forceSinglePass = true;
  m.fog = false;
  m.lights = false;
  m.toneMapped = false;
  m.blending = THREE.CustomBlending;
  m.blendSrc = THREE.OneFactor;
  m.blendDst = THREE.OneMinusSrcAlphaFactor;
  m.blendSrcAlpha = THREE.OneFactor;
  m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
  m.blendEquation = THREE.AddEquation;
  m.blendEquationAlpha = THREE.AddEquation;
  return m;
}

export class KlebyDymu {
  /** @param {object} o  root — grupa „hub” gospodarza (x, wysokość sceny, z), cap — kłębów */
  constructor({ root, cap }) {
    this.cap = cap;
    this.U = {
      sun: uniform(new THREE.Vector3(-0.6, 0.3, 0.5)),
      sunColor: uniform(new THREE.Vector3(1.1, 1.0, 0.88)),
      ambient: uniform(new THREE.Vector3(0.03, 0.03, 0.032)),
      alb0: uniform(new THREE.Vector3(0.085, 0.08, 0.075)),
      alb1: uniform(new THREE.Vector3(0.34, 0.26, 0.17)),
      alb2: uniform(new THREE.Vector3(0.55, 0.56, 0.58))
    };
    this.material = klebMaterial(this.U);
    const quad = new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0]);
    this.data = new Float32Array(cap * KLEB_STRIDE);
    this.buf = new THREE.InstancedInterleavedBuffer(this.data, KLEB_STRIDE);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(quad, 3));
    g.setAttribute('iA', new THREE.InterleavedBufferAttribute(this.buf, 4, 0));
    g.setAttribute('iB', new THREE.InterleavedBufferAttribute(this.buf, 4, 4));
    g.setAttribute('iC', new THREE.InterleavedBufferAttribute(this.buf, 4, 8));
    g.instanceCount = 0;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
    this.geometry = g;
    this.mesh = new THREE.Mesh(g, this.material);
    this.mesh.name = 'Dym_kleby';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 29;
    root.add(this.mesh);
    this.order = new Int32Array(cap);
    this.key = new Float64Array(cap);
    this.seen = new Uint8Array(cap);
    this.count = 0;
  }

  setLayers(l) { this.mesh.layers.set(l); }

  /** Siatka do rozgrzewki (licznik instancji ≥ 2 daje wariant `WARIANT_INSTANCJI`). */
  warmupMeshes() { return [this.mesh]; }

  /** Wygląd sceny dymu warstwy gazu (`createSmokeGasLook`): albedo trzech składników, słońce × moc, otoczenie. */
  setLook(look) {
    const U = this.U;
    const [a0, a1, a2] = look.albedo;
    U.alb0.value.set(a0[0], a0[1], a0[2]);
    U.alb1.value.set(a1[0], a1[1], a1[2]);
    U.alb2.value.set(a2[0], a2[1], a2[2]);
    const g = look.sunGain;
    U.sunColor.value.set(look.sun[0] * g, look.sun[1] * g, look.sun[2] * g);
    U.ambient.value.set(look.ambient[0], look.ambient[1], look.ambient[2]);
  }

  /** Kierunek ku słońcu w układzie „hub” (x, wysokość, z). */
  setSun(x, y, z) { this.U.sun.value.set(x, y, z); }

  /** Bufor klatki z kłębów `plume` (`createChimneyPlumes`), kolejność od najdalszego od kamery `cam` (hub: x, wysokość, z). */
  frame(plume, cam) {
    const P = plume.P, PF = DYM_PUFF, PN = DYM_PUFF_N;
    const n0 = plume.cap;
    let n = 0;
    const ord = this.order;
    const key = this.key;
    const seen = this.seen;
    seen.fill(0);
    for (let k = 0; k < this.count; k++) {
      const i = ord[k];
      if (P[i * PN + PF.alive] !== 0) { ord[n++] = i; seen[i] = 1; }
    }
    for (let i = 0; i < n0; i++) if (P[i * PN + PF.alive] !== 0 && seen[i] === 0) ord[n++] = i;
    for (let k = 0; k < n; k++) {
      const q = ord[k] * PN;
      const dx = P[q + PF.x] - cam[0];
      const dy = P[q + PF.h] - cam[1];
      const dz = P[q + PF.z] - cam[2];
      key[ord[k]] = dx * dx + dy * dy + dz * dz;
    }
    for (let k = 1; k < n; k++) {
      const i = ord[k];
      const v = key[i];
      let j = k - 1;
      while (j >= 0 && key[ord[j]] < v) { ord[j + 1] = ord[j]; j--; }
      ord[j + 1] = i;
    }
    const D = this.data;
    for (let k = 0; k < n; k++) {
      const q = ord[k] * PN;
      const o = k * KLEB_STRIDE;
      D[o] = P[q + PF.x];
      D[o + 1] = P[q + PF.h];
      D[o + 2] = P[q + PF.z];
      D[o + 3] = P[q + PF.r];
      D[o + 4] = P[q + PF.tau];
      D[o + 5] = P[q + PF.soot];
      D[o + 6] = P[q + PF.fume];
      D[o + 7] = plume.fadeOf(P[q + PF.age]);
      D[o + 8] = P[q + PF.seed];
      D[o + 9] = P[q + PF.rot];
      D[o + 10] = P[q + PF.age];
      D[o + 11] = 0;
    }
    this.count = n;
    this.geometry.instanceCount = n;
    if (n > 0) zbierzZakresy(this.buf, 0, n * KLEB_STRIDE);
  }
}
