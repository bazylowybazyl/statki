// src/3d/spotterDrone/spotterDrone.tsl.js
//
// DRON ZWIADOWCZY — bryła w TSL (plan czyszczenia po 2D § B: korpus drona zamiast trójkąta na kanwie). Mały dron
// o obrysie delty: kadłubek o przekroju rombu (ścięte płyty łapią boczne słońce kadłubów), skrzydła delty z płetwami
// akcentu na końcach, grzbietowy pas akcentu, kopułka czujnika (szkło) i blok dyszy jonowej na rufie. Jedna partia na
// wszystkie drony (Mesh + InstancedBufferGeometry, przepleciony bufor instancji — pułapka 24: nie InstancedMesh), graf
// budowany raz. Światło jak kapsuły ratunkowe i drony przeładunku (cargoLight.tsl.js: słońce kadłubów, maska słońca,
// połysk). Dron AKTYWNY (podgląd PiP) ma akcent w błękicie HUD-u drona z lekkim żarem pod progiem bloomu, pozostałe —
// szarobłękitny; dysza żarzy się przy ciągu pod progiem bloomu (błysk robią billboardy `CargoLights`).
//
// Układ bryły: x ∈ [−½, ½] wzdłuż osi (dziób +x), y ∈ [−½, ½] rozpiętość, z ∈ [−½, ½] wysokość; skala z instancji
// (L, W, H). Ściany płaskie (normalna ściany), obieg przeciwny do wskazówek patrząc z zewnątrz (FrontSide).
import * as THREE from 'three/webgpu';
import {
  Fn, If, attribute, cos, float, int, max, mix, normalize, positionGeometry, select, sin, uniformArray,
  varyingProperty, vec3, vec4
} from 'three/tsl';
import { CARGO_LIGHT, cargoShade, cargoSurfaceCap } from '../cargo/cargoLight.tsl.js';
import { hexToLinear } from '../cargo/containers.tsl.js';

export const SPOTTER_FLOATS = 12;
export const SPOTTER_RENDER_ORDER = 12.6;

// Materiały: 0 jasny kadłub, 1 grafit (dysza, spody), 2 szkło czujnika, 3 akcent (drony nieaktywne), 4 akcent aktywnego
// (#38bdf8 — barwa HUD-u drona na kanwie).
export const SPOTTER_DRONE_PAINT = Object.freeze(['#c9d1da', '#2a2e33', '#14324a', '#7a8798', '#38bdf8']);
export const SPOTTER_MAT = Object.freeze({ HULL: 0, GRAPHITE: 1, GLASS: 2, ACCENT: 3 });

/** Punkty świateł w układzie jednostkowym drona: kogut na kopułce, lampy końców skrzydeł, wylot dyszy. */
export const SPOTTER_LIGHT_POINTS = Object.freeze({
  beacon: [0.06, 0, 0.5],
  navLeft: [-0.36, 0.5, 0.0],
  navRight: [-0.36, -0.5, 0.0],
  nozzle: [-0.5, 0, 0]
});

// Bryły: [wielokąt wypukły (x, y) przeciwnie do wskazówek, środek zwężenia (x, y), z0, k0, z1, k1, materiał,
// dno, wieko] — pierścień dolny = środek + k0 · (p − środek) na z0, górny — k1 na z1 (obie skale z tego samego środka:
// ściany boczne są płaskimi trapezami).
const BODY = [[0.5, 0], [0.3, 0.1], [-0.3, 0.12], [-0.42, 0.08], [-0.42, -0.08], [-0.3, -0.12], [0.3, -0.1]];
const WING_L = [[0.14, 0.1], [-0.3, 0.46], [-0.4, 0.46], [-0.36, 0.1]];
const FIN_L = [[-0.26, 0.44], [-0.44, 0.44], [-0.44, 0.5], [-0.3, 0.5]].reverse();
const SPINE = [[0.26, 0], [0.12, 0.045], [-0.26, 0.055], [-0.26, -0.055], [0.12, -0.045]];
const NOZZLE = [[-0.42, 0.075], [-0.5, 0.06], [-0.5, -0.06], [-0.42, -0.075]];

function octagon(cx, cy, r) {
  const out = [];
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
    out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return out;
}

/** Wielokąt odbity względem osi drona (y → −y), obieg zachowany. */
function mirrorY(poly) {
  return poly.map(([x, y]) => [x, -y]).reverse();
}

const C0 = [0, 0];
const SOLIDS = [
  // kadłubek: romb w przekroju (dolna połowa zwężona ku dołowi, górna ku górze)
  [BODY, C0, -0.3, 0.55, 0.0, 1.0, SPOTTER_MAT.GRAPHITE, true, false],
  [BODY, C0, 0.0, 1.0, 0.24, 0.62, SPOTTER_MAT.HULL, false, true],
  // grzbietowy pas akcentu
  [SPINE, [0, 0], 0.24, 1.0, 0.32, 0.8, SPOTTER_MAT.ACCENT, false, true],
  // skrzydła delty (cienkie, lekko ścięte ku górze)
  [WING_L, [-0.2, 0.2], -0.09, 1.0, 0.07, 0.9, SPOTTER_MAT.HULL, true, true],
  [mirrorY(WING_L), [-0.2, -0.2], -0.09, 1.0, 0.07, 0.9, SPOTTER_MAT.HULL, true, true],
  // płetwy akcentu na końcach skrzydeł
  [FIN_L, [-0.36, 0.47], -0.2, 1.0, 0.22, 0.75, SPOTTER_MAT.ACCENT, true, true],
  [mirrorY(FIN_L), [-0.36, -0.47], -0.2, 1.0, 0.22, 0.75, SPOTTER_MAT.ACCENT, true, true],
  // kopułka czujnika (szkło) na grzbiecie przed pasem
  [octagon(0.06, 0, 0.06), [0.06, 0], 0.3, 1.0, 0.48, 0.45, SPOTTER_MAT.GLASS, false, true],
  // oko czujnika pod dziobem
  [octagon(0.18, 0, 0.04), [0.18, 0], -0.42, 0.5, -0.26, 1.0, SPOTTER_MAT.GLASS, true, false],
  // blok dyszy jonowej (rufa)
  [NOZZLE, [-0.46, 0], -0.2, 0.8, 0.2, 0.8, SPOTTER_MAT.GRAPHITE, true, true]
];

/** Geometria drona zwiadowczego (bryły ścięte, ściany płaskie, normalne na zewnątrz). */
export function buildSpotterDroneGeometry() {
  const pos = [];
  const nrm = [];
  const mat = [];
  const idx = [];
  // Ściana wypukła: wierzchołki w obiegu przeciwnym do wskazówek patrząc z zewnątrz; normalna metodą Newella.
  const face = (pts, m) => {
    let nx = 0, ny = 0, nz = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      nx += (a[1] - b[1]) * (a[2] + b[2]);
      ny += (a[2] - b[2]) * (a[0] + b[0]);
      nz += (a[0] - b[0]) * (a[1] + b[1]);
    }
    const len = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (len < 1e-9) return;
    nx /= len; ny /= len; nz /= len;
    const base = pos.length / 3;
    for (const p of pts) { pos.push(p[0], p[1], p[2]); nrm.push(nx, ny, nz); mat.push(m); }
    for (let i = 1; i + 1 < pts.length; i++) idx.push(base, base + i, base + i + 1);
  };
  for (const [poly, c, z0, k0, z1, k1, m, bottom, top] of SOLIDS) {
    const ring = (k, z) => poly.map(([x, y]) => [c[0] + (x - c[0]) * k, c[1] + (y - c[1]) * k, z]);
    const lo = ring(k0, z0);
    const hi = ring(k1, z1);
    const n = poly.length;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      face([lo[i], lo[j], hi[j], hi[i]], m);
    }
    if (top) face(hi, m);
    if (bottom) face(lo.slice().reverse(), m);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nrm), 3));
  g.setAttribute('aMat', new THREE.BufferAttribute(new Float32Array(mat), 1));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(idx), 1));
  return g;
}

function keepRanges() {}
function liveBuffer(data, stride) {
  const buffer = new THREE.InstancedInterleavedBuffer(data, stride, 1);
  const range = { start: 0, count: data.length };
  buffer.updateRanges.length = 0;
  buffer.updateRanges.push(range);
  buffer.clearUpdateRanges = keepRanges;
  return { buffer, range };
}

function buildSpotterMaterial(palette) {
  const m = new THREE.NodeMaterial();
  m.name = 'DronZwiadu:bryla';
  m.lights = false;
  m.fog = false;
  // Jak kapsuły i drony przeładunku: kolejka przezroczysta bez mieszania, z zapisem głębi (po cieniach na kadłubach).
  m.transparent = true;
  m.blending = THREE.NoBlending;
  m.depthWrite = true;
  m.side = THREE.FrontSide;
  const vN = varyingProperty('vec3', 'vSdN');
  const vState = varyingProperty('vec4', 'vSdState');
  const vU = varyingProperty('vec3', 'vSdU');
  const vMat = varyingProperty('float', 'vSdMat');
  m.positionNode = Fn(() => {
    const iPos = attribute('iPos', 'vec4');
    const iSize = attribute('iSize', 'vec4');
    const lp = positionGeometry.mul(iSize.xyz);
    const c = cos(iPos.w);
    const s = sin(iPos.w);
    const n = attribute('normal', 'vec3');
    vN.assign(vec3(n.x.mul(c).sub(n.y.mul(s)), n.x.mul(s).add(n.y.mul(c)), n.z));
    vU.assign(positionGeometry);
    vState.assign(attribute('iState', 'vec4'));
    vMat.assign(attribute('aMat', 'float'));
    return vec3(iPos.x.add(lp.x.mul(c)).sub(lp.y.mul(s)), iPos.y.add(lp.x.mul(s)).add(lp.y.mul(c)), iPos.z.add(lp.z));
  })();
  m.fragmentNode = Fn(() => {
    const mi = int(vMat.add(0.5)).toVar();
    const active = vState.z.toVar();
    const albedo = palette.element(mi).rgb.toVar();
    const specK = float(0.6).toVar();
    const specPow = float(28.0).toVar();
    const glow = vec3(0.0).toVar();
    If(mi.equal(SPOTTER_MAT.GLASS), () => {
      specK.assign(2.2); specPow.assign(64.0);
      // czujnik aktywnego drona świeci słabo błękitem (pod progiem bloomu)
      glow.assign(vec3(0.1, 0.38, 0.55).mul(active));
    }).ElseIf(mi.equal(SPOTTER_MAT.GRAPHITE), () => {
      specK.assign(0.9); specPow.assign(36.0);
    }).ElseIf(mi.equal(SPOTTER_MAT.ACCENT), () => {
      // akcent: szarobłękitny, aktywny dron — błękit HUD-u drona z lekkim żarem
      albedo.assign(mix(palette.element(int(3)).rgb, palette.element(int(4)).rgb, active));
      glow.assign(palette.element(int(4)).rgb.mul(active.mul(0.32)));
    });
    const Nw = normalize(vN).toVar();
    const col = cargoShade(albedo, Nw, CARGO_LIGHT.sunDir, float(1.0), float(1.0), vec3(0.0), specK, specPow).toVar();
    col.addAssign(glow);
    // Wylot dyszy (rufa, grafit) żarzy się jonowym błękitem przy ciągu — pod progiem bloomu.
    const nozzle = select(mi.equal(SPOTTER_MAT.GRAPHITE).and(vU.x.lessThan(-0.48)), vState.y.mul(0.75), float(0.0));
    col.addAssign(vec3(0.45, 0.72, 1.0).mul(nozzle));
    return vec4(cargoSurfaceCap(max(col, vec3(0.0))), 1.0);
  })();
  return m;
}

/** Partia dronów zwiadowczych: jeden rysunek, instancja = poza, wymiary, stan (ziarno, ciąg, aktywny). */
export class SpotterDroneBodies {
  constructor(scene, capacity = 8) {
    this.capacity = capacity;
    const base = buildSpotterDroneGeometry();
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', base.getAttribute('position'));
    geo.setAttribute('normal', base.getAttribute('normal'));
    geo.setAttribute('aMat', base.getAttribute('aMat'));
    geo.setIndex(base.getIndex());
    this.data = new Float32Array(capacity * SPOTTER_FLOATS);
    const { buffer, range } = liveBuffer(this.data, SPOTTER_FLOATS);
    this.buffer = buffer;
    this.range = range;
    geo.setAttribute('iPos', new THREE.InterleavedBufferAttribute(buffer, 4, 0));
    geo.setAttribute('iSize', new THREE.InterleavedBufferAttribute(buffer, 4, 4));
    geo.setAttribute('iState', new THREE.InterleavedBufferAttribute(buffer, 4, 8));
    geo.instanceCount = 0;
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
    this.geometry = geo;
    const t = [0, 0, 0];
    const rows = SPOTTER_DRONE_PAINT.map((h) => { hexToLinear(h, t); return new THREE.Vector4(t[0], t[1], t[2], 1); });
    this.palette = uniformArray(rows, 'vec4').setName('spotterDronePaint');
    this.material = buildSpotterMaterial(this.palette);
    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.name = 'DronZwiadu:bryla';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = SPOTTER_RENDER_ORDER;
    this.mesh.visible = false;
    scene.add(this.mesh);
    this.count = 0;
  }

  begin() { this.count = 0; }

  /** Dron: środek (x, y, z) w scenie, kurs (yaw sceny), wymiary L × W × H, ziarno, ciąg 0…1, aktywny 0/1. */
  push(x, y, z, yaw, L, W, H, seed, thrust, active) {
    if (this.count >= this.capacity) return false;
    const o = this.count++ * SPOTTER_FLOATS;
    const d = this.data;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = yaw;
    d[o + 4] = L; d[o + 5] = W; d[o + 6] = H; d[o + 7] = 0;
    d[o + 8] = seed; d[o + 9] = thrust; d[o + 10] = active; d[o + 11] = 0;
    return true;
  }

  commit() {
    const n = this.count;
    this.geometry.instanceCount = n;
    this.mesh.visible = n > 0;
    if (n > 0) { this.range.count = n * SPOTTER_FLOATS; this.buffer.needsUpdate = true; }
  }
}
