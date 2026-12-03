// HUTA — KOMPLEKS, ETAP 5: SMUGA DYMU — OBRAZ (TSL, jedna partia: jeden rysunek na wszystkie wyloty).
//
// Kłęby z `smuga.js` jako miękkie krążki zwrócone do kamery (kwad na instancję, bufor przeplatany ze slotem kłębu;
// liczba instancji = żywe kłęby). Kolejność rysowania: od najdalszego od kamery (sortowanie przez wstawianie na CPU —
// z klatki na klatkę prawie posortowane). Gęstość: grubość optyczna środka kłębu (masa / r², z modelu) × cięciwa kuli
// × szum wartości (3 oktawy, obrócony o kąt kłębu — wzór obraca się i rośnie z kłębem, nie płynie w kółko) → alfa
// 1 − exp(−τ). Światło: słońce sceny na półkuli kłębu (gęsty środek ciemniejszy), otoczenie; barwy z gazu komory
// (`gasSmoke` × 2,1 jak `GAZ_LOOK`, `gasFume` × 0,55 — opary ostudzone, w słońcu bez kolana jasności) w udziale masy optycznej (dym : opary × 0,35), pył — barwa pyłu rudy. NIE świeci: jasność
// pod progiem bloomu (≤ 0,8); żar tylko w kłębach z gazu > 800 K u wylotu, gasnący z rozcieńczeniem (θ / θ0)².
// Wysokości (runda 4): symulacja w K-7 1:1, rysunek nad płaszczyzną gry × `above` (dym) / × `dustAbove` (pył z komina
// stacji dmuchawy rudy, rodzaj 1) — kompleks huty w konwencji gry: oba × 0,42 (`heightOf`). Mieszanie
// premultiplied, bez zapisu głębi.
import * as THREE from 'three';
import { NodeMaterial } from 'three/webgpu';
import {
  Fn, attribute, cameraProjectionMatrix, clamp, cos, dot, exp, float, floor, fract, int, max, min, mix, modelViewMatrix, normalize,
  sin, smoothstep, sqrt, step, uniform, uniformArray, varyingProperty, vec2, vec3, vec4
} from 'three/tsl';
import { zbierzZakresy } from '../../../../src/3d/zakresyWysylki.js';
import { PORT_SPACE_LIGHT } from '../../../../src/3d/portBuildings/portBuildings3D.js';
import { PUFF, PUFF_N } from './smuga.js';

export const SMUGA_STRIDE = 12;      // x, y (K-7), z, r | τ, dym, rodzaj, żar | ziarno, kąt, wiek, 0
/**
 * (runda 4) Wysokość rysunku kłębu rodzaju `kind` (y — K-7 symulacji; pod płaszczyzną 1:1): nad płaszczyzną × `uAbove`
 * dla dymu (rodzaj 0 i ≥ 2) i × `uDust` dla pyłu stanowiska rudy (rodzaj 1). Domyślnie (`SmugaObraz` bez opcji — kłęby
 * kominów ringu, `kit/dym3d.js`) dym 1:1, pył × 0,42 jak dotąd; kompleks huty w konwencji gry podaje oba × 0,42, a wariant
 * porównawczy `?wysokosc=1` oba 1:1 — obraz kłębu zostaje okrągły (bez haka ściskającego wierzchołki).
 */
const heightOf = (y, kind, U) => {
  const d = y.sub(116.0);
  const s = mix(U.above, U.dustAbove, step(0.5, kind).mul(float(1.0).sub(step(1.5, kind))));
  return max(d, 0.0).mul(s).add(min(d, 0.0));
};
/** To samo na CPU (kolejność kłębów od kamery). */
export const smugaHeight = (y, kind, above = 1, dustAbove = 0.42) => { const d = y - 116; return d > 0 ? d * (kind === 1 ? dustAbove : above) : d; };

/**
 * (bateria, etap 6 — opcja `perSource` > 0, domyślnie wyłączona) BARWA NA WYLOT: dym, opary i pył każdego wylotu z tablicy
 * `U.src` (vec4 × 3 na wylot: dym, opary, pył; stała nazwa bufora — pułapka 25), numer wylotu w `iC.w` (słowo 11 rekordu —
 * bez opcji zero). Bez opcji graf bez zmian (ten sam WGSL co dotąd).
 */
const srcColor = (U, vB, k) => U.src.element(int(floor(vB.w.add(0.5))).mul(3).add(k)).xyz;

function plumeMaterial(U, perSource = 0) {
  const vUv = varyingProperty('vec2', 'vSmUv');
  const vA = varyingProperty('vec4', 'vSmA');
  const vB = varyingProperty('vec4', 'vSmB');
  const vS = varyingProperty('vec3', 'vSmSun');
  const vertex = Fn(() => {
    const p = attribute('position', 'vec3');
    const iA = attribute('iA', 'vec4');
    const iB = attribute('iB', 'vec4');
    const iC = attribute('iC', 'vec4');
    const mvC = vec4(0.0).toVar();
    mvC.assign(modelViewMatrix.mul(vec4(iA.x, heightOf(iA.y, iB.z, U), iA.z, 1.0)));
    const mv = vec4(0.0).toVar();
    mv.assign(vec4(mvC.xy.add(p.xy.mul(iA.w)), mvC.z, 1.0));
    vUv.assign(p.xy);
    vA.assign(iB);
    vB.assign(iC);
    vS.assign(normalize(modelViewMatrix.mul(vec4(U.sun.xyz, 0.0)).xyz));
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
  const fragment = Fn(() => {
    const d2 = float(0.0).toVar();
    d2.assign(dot(vUv, vUv));
    const chord = float(0.0).toVar();
    chord.assign(sqrt(max(float(1.0).sub(d2), 0.0)));
    // szum obrócony o kąt kłębu, przesunięty ziarnem; trzy oktawy
    const ca = cos(vB.y);
    const sa = sin(vB.y);
    const q = vec2(0.0).toVar();
    q.assign(vec2(vUv.x.mul(ca).sub(vUv.y.mul(sa)), vUv.x.mul(sa).add(vUv.y.mul(ca))).mul(2.2).add(vec2(vB.x.mul(53.1), vB.x.mul(17.3))));
    const n = float(0.0).toVar();
    n.assign(vnoise(q).mul(0.55).add(vnoise(q.mul(2.07).add(vec2(5.2, 1.3))).mul(0.3)).add(vnoise(q.mul(4.13).add(vec2(2.7, 8.1))).mul(0.15)));
    const shape = float(0.0).toVar();
    shape.assign(smoothstep(0.05, 0.75, chord.add(n.sub(0.5).mul(0.95))));
    const tau = float(0.0).toVar();
    tau.assign(vA.x.mul(shape).mul(n.mul(1.4).add(0.3)));
    const a = float(0.0).toVar();
    a.assign(float(1.0).sub(exp(tau.negate())));
    // światło: półkula kłębu ku kamerze, słońce z owinięciem, gęsty środek ciemniejszy (samocień)
    const nv = normalize(vec3(vUv.mul(0.85), chord.add(0.15)));
    const sunK = clamp(dot(nv, vS).mul(0.7).add(0.3), 0.0, 1.0);
    const shadow = mix(float(1.0), float(0.45), clamp(vA.x.mul(0.35), 0.0, 1.0).mul(chord));
    const lit = U.sunColor.mul(sunK.mul(shadow).mul(0.62)).add(U.ambient);
    const smokeC = perSource > 0 ? srcColor(U, vB, 0) : U.smoke;
    const fumeC = perSource > 0 ? srcColor(U, vB, 1) : U.fume;
    const dustC = perSource > 0 ? srcColor(U, vB, 2) : U.dust;
    const gasCol = mix(smokeC, fumeC, float(1.0).sub(vA.y).mul(0.35).div(vA.y.add(float(1.0).sub(vA.y).mul(0.35)).add(1e-3)));
    const isDust = clamp(vA.z, 0.0, 1.0);
    const base = mix(gasCol, dustC, isDust);
    const col = vec3(0.0).toVar();
    // żar u wylotu: gorący rdzeń kłębu ma barwę żaru zamiast rozproszonego światła (jasność ≈ 0,4 — pod progiem bloomu)
    col.assign(mix(base.mul(lit), U.glow, clamp(vA.w.mul(chord).mul(1.4), 0.0, 1.0)));
    col.assign(min(col, vec3(0.8)));
    return vec4(col.mul(a), a);
  })();
  const m = new NodeMaterial();
  m.name = 'HutaSmuga';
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

export class SmugaObraz {
  /**
   * @param {object} o  root — grupa w układzie „hub” kompleksu (x, wysokość, z), cap — kłębów; `above` / `dustAbove` —
   *                    mnożnik wysokości nad płaszczyzną gry dla dymu i pyłu (opis przy `heightOf`)
   */
  constructor({ root, cap, above = 1, dustAbove = 0.42, perSource = 0 }) {
    this.cap = cap;
    this.above = above;
    this.dustAbove = dustAbove;
    /** (bateria, etap 6) liczba wylotów z własną barwą (0 — jedna barwa na partię, jak dotąd) */
    this.perSource = perSource | 0;
    this.U = {
      above: uniform(above),
      dustAbove: uniform(dustAbove),
      sun: uniform(new THREE.Vector4(-0.6, 0.5, 0.3, 0)),
      sunColor: uniform(new THREE.Vector3(...PORT_SPACE_LIGHT.sunColor)),
      ambient: uniform(new THREE.Vector3(0.06, 0.065, 0.075)),
      smoke: uniform(new THREE.Vector3(0.35, 0.21, 0.13)),
      fume: uniform(new THREE.Vector3(0.83, 0.85, 0.9)),
      dust: uniform(new THREE.Vector3(0.5, 0.3, 0.2)),
      glow: uniform(new THREE.Vector3(0.9, 0.3, 0.06))
    };
    if (this.perSource > 0) this.U.src = uniformArray(Array.from({ length: this.perSource * 3 }, () => new THREE.Vector4(0, 0, 0, 0)), 'vec4').setName('HutaSmugaZrodla');
    this.material = plumeMaterial(this.U, this.perSource);
    const quad = new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0]);
    this.data = new Float32Array(cap * SMUGA_STRIDE);
    this.buf = new THREE.InstancedInterleavedBuffer(this.data, SMUGA_STRIDE);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(quad, 3));
    g.setAttribute('iA', new THREE.InterleavedBufferAttribute(this.buf, 4, 0));
    g.setAttribute('iB', new THREE.InterleavedBufferAttribute(this.buf, 4, 4));
    g.setAttribute('iC', new THREE.InterleavedBufferAttribute(this.buf, 4, 8));
    g.instanceCount = 0;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
    this.geometry = g;
    this.mesh = new THREE.Mesh(g, this.material);
    this.mesh.name = 'Huta_smuga';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 29;
    root.add(this.mesh);
    this.order = new Int32Array(cap);
    this.key = new Float64Array(cap);
    this.count = 0;
  }

  setLayers(l) { this.mesh.layers.set(l); }

  /** Siatka do rozgrzewki (licznik instancji ≥ 2 daje wariant `WARIANT_INSTANCJI`). */
  warmupMeshes() { return [this.mesh]; }

  /** Barwy: dym i opary gazu komory (metal: `gasSmoke`, `gasFume`), pył rudy (`dustColor`). */
  setColors(smoke, fume, dust) {
    this.U.smoke.value.set(smoke[0] * 2.1, smoke[1] * 2.1, smoke[2] * 2.1);
    this.U.fume.value.set(fume[0] * 0.55, fume[1] * 0.55, fume[2] * 0.55);
    if (dust) this.U.dust.value.set(dust[0], dust[1], dust[2]);
  }

  /**
   * (bateria, etap 6, opcja `perSource`) Barwy wylotu `e` (dym i opary gazu jego kotła, pył rudy jego stanowiska) — ta sama
   * skala co `setColors` (dym × 2,1, opary × 0,55).
   */
  setSourceColors(e, smoke, fume, dust) {
    if (!this.U.src || e < 0 || e >= this.perSource) return;
    const a = this.U.src.array;
    a[e * 3].set(smoke[0] * 2.1, smoke[1] * 2.1, smoke[2] * 2.1, 0);
    a[e * 3 + 1].set(fume[0] * 0.55, fume[1] * 0.55, fume[2] * 0.55, 0);
    a[e * 3 + 2].set(dust[0], dust[1], dust[2], 0);
  }

  /** Kierunek ku słońcu w układzie „hub” (x, wysokość, z). */
  setSun(x, y, z) { this.U.sun.value.set(x, y, z, 0); }

  /**
   * Bufor klatki z kłębów `plume` (`smuga.js`): położenie przenikane między krokami (`alpha`), kolejność od najdalszego
   * od kamery `cam` (układ hub: x, wysokość sceny, z).
   */
  frame(plume, alpha, cam) {
    const P = plume.P;
    const n0 = plume.cap;
    let n = 0;
    const ord = this.order;
    const key = this.key;
    // kolejność z poprzedniej klatki (prawie posortowana): najpierw żywe z listy, potem nowe
    const seen = this._seen || (this._seen = new Uint8Array(n0));
    seen.fill(0);
    for (let k = 0; k < this.count; k++) {
      const i = ord[k];
      if (P[i * PUFF_N + PUFF.alive] !== 0) { ord[n++] = i; seen[i] = 1; }
    }
    for (let i = 0; i < n0; i++) if (P[i * PUFF_N + PUFF.alive] !== 0 && seen[i] === 0) ord[n++] = i;
    for (let k = 0; k < n; k++) {
      const q = ord[k] * PUFF_N;
      const x = P[q + PUFF.px] + (P[q + PUFF.x] - P[q + PUFF.px]) * alpha;
      const y = P[q + PUFF.py] + (P[q + PUFF.y] - P[q + PUFF.py]) * alpha;
      const z = P[q + PUFF.pz] + (P[q + PUFF.z] - P[q + PUFF.pz]) * alpha;
      const dx = x - cam[0];
      const dy = smugaHeight(y, P[q + PUFF.kind], this.above, this.dustAbove) - cam[1];
      const dz = z - cam[2];
      key[ord[k]] = dx * dx + dy * dy + dz * dz;
    }
    // przez wstawianie: malejąco po odległości (najdalszy pierwszy)
    for (let k = 1; k < n; k++) {
      const i = ord[k];
      const v = key[i];
      let j = k - 1;
      while (j >= 0 && key[ord[j]] < v) { ord[j + 1] = ord[j]; j--; }
      ord[j + 1] = i;
    }
    const D = this.data;
    for (let k = 0; k < n; k++) {
      const q = ord[k] * PUFF_N;
      const o = k * SMUGA_STRIDE;
      D[o] = P[q + PUFF.px] + (P[q + PUFF.x] - P[q + PUFF.px]) * alpha;
      D[o + 1] = P[q + PUFF.py] + (P[q + PUFF.y] - P[q + PUFF.py]) * alpha;
      D[o + 2] = P[q + PUFF.pz] + (P[q + PUFF.z] - P[q + PUFF.pz]) * alpha;
      D[o + 3] = P[q + PUFF.r];
      D[o + 4] = P[q + PUFF.tau];
      D[o + 5] = P[q + PUFF.dym];
      D[o + 6] = P[q + PUFF.kind];
      const th0 = P[q + PUFF.th0];
      const f = th0 > 1 ? P[q + PUFF.th] / th0 : 0;
      D[o + 7] = P[q + PUFF.glow] * f * f;
      D[o + 8] = P[q + PUFF.seed];
      D[o + 9] = P[q + PUFF.rot];
      D[o + 10] = P[q + PUFF.age];
      // (etap 6, opcja `perSource`) numer wylotu — barwa wylotu; bez opcji 0 (jak dotąd)
      D[o + 11] = this.perSource > 0 ? P[q + PUFF.em] : 0;
    }
    this.count = n;
    this.geometry.instanceCount = n;
    if (n > 0) zbierzZakresy(this.buf, 0, n * SMUGA_STRIDE);
  }
}
