// Dane próbne świateł okrętów (testy części OBRAZ): rekordy lamp bez modułu opraw, kamera, atrapa świata okrętów i WGSL rysunku liczony w Node.
import './bezKarty.mjs';
import * as THREE from 'three/webgpu';
import { storage } from 'three/tsl';
import { KROK_REKORDU, POLE, RODZAJ, CIEN } from '../../src/3d/swiatlaOkretow/styk.js';
import { tlumaczRysunek } from './wgslPiksel.mjs';

export const DEG = Math.PI / 180;
const jedn = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
export const krzyz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Reflektor okrętu jak w tabeli projektu (wiązka 9°, szkło 3,7 j., zasięg 5450 j.), pola do podmiany w `o`. Zwraca początek rekordu. */
export function lampa(L, o = {}) {
  const i = L.nowy(), D = L.dane, p = { x: 0, y: 0, z: 0, os: [1, 0, 0], pol: 9, polG: null, szklo: 3.7, R: 5450, barwa: [1, 0.96, 0.9], I: 18, J: 0.6, S: 1, rodzaj: RODZAJ.REFLEKTOR, cien: CIEN.BRAK, okret: -1, sigma: 0.27, rdzen: 0.82, osiowo: 10, bokiem: 1.4, bryla: 1, zar: 1, px: 400, id: L.n, wys: 9, ...o };
  const a = jedn(p.os), g0 = p.gora ?? (Math.abs(a[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]), b = jedn(krzyz(a, g0)), g = krzyz(b, a);
  const W = { X: p.x, Y: p.y, Z: p.z, AX: a[0], AY: a[1], AZ: a[2], GX: g[0], GY: g[1], GZ: g[2], TB: Math.tan(p.pol * DEG), TG: Math.tan((p.polG ?? p.pol) * DEG), SZKLO: p.szklo, R: p.R, CR: p.barwa[0], CG: p.barwa[1], CB: p.barwa[2],
    I: p.I, J: p.J, S: p.S, RODZAJ: p.rodzaj, CIEN: p.cien, OKRET: p.okret, SIGMA: p.sigma, RDZEN: p.rdzen, OSIOWO: p.osiowo, BOKIEM: p.bokiem, BRYLA: p.bryla, ZAR: p.zar, PX: p.px, ID: p.id, WYS: p.wys };
  for (const [k, v] of Object.entries(W)) D[i + POLE[k]] = v;
  if (p.sciana) for (let k = 0; k < 4; k++) D[i + POLE.NX + k] = p.sciana[k];
  return i;
}
export const nrRekordu = (o) => o / KROK_REKORDU;

/** Kamera perspektywy gry: `oko` i `cel` w SCENIE (double w macierzy świata). */
export function kamera(oko, cel, { fov = 40, W = 640, H = 360, near = 2, far = 4e6, gora = [0, 0, 1] } = {}) {
  const k = new THREE.PerspectiveCamera(fov, W / H, near, far);
  k.up.set(...gora); k.position.set(...oko); k.lookAt(...cel);
  k.coordinateSystem = THREE.WebGPUCoordinateSystem;
  k.updateProjectionMatrix(); k.updateMatrixWorld(true);
  return k;
}
/** Kierunek promienia przez piksel bufora i jego długość na jednostkę odległości wzdłuż osi widoku. */
export function promien(k, px, py, W, H) {
  const e = k.matrixWorld.elements, p = k.projectionMatrix.elements, v = [((px + 0.5) * 2 / W - 1 + p[8]) / p[0], (1 - (py + 0.5) * 2 / H + p[9]) / p[5], -1], l = Math.hypot(...v);
  return { D: [0, 1, 2].map((i) => (e[i] * v[0] + e[4 + i] * v[1] + e[8 + i] * v[2]) / l), l };
}

const kanwa = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
export function nowyRenderer() { const r = new THREE.WebGPURenderer({ canvas: kanwa }); r.hasFeature = () => false; return r; }
/** Budowa shaderów rysunku bez karty. */
export function zbuduj(siatka, { renderer = nowyRenderer(), kamera: k = new THREE.PerspectiveCamera(), swiatla = null } = {}) {
  const b = renderer.backend.createNodeBuilder(siatka, renderer), m = siatka.material;
  b.material = m; b.scene = new THREE.Scene(); b.camera = k; b.context.material = m;
  const ln = renderer.lighting.getNode(b.scene); if (swiatla) ln.setLights(swiatla); b.lightsNode = ln;
  b.build();
  return b;
}
/** Uniformy i bufory etapu (`vertexShader` | `fragmentShader`) pod nazwami z WGSL. Macierze kamery wprost z `k`, macierz świata siatki z `macierz`. */
export function srodowisko(b, k, tekstury = {}, macierz = null) {
  const O = { uniformy: {}, bufory: {}, tekstury: {}, g: new Float64Array(4) };
  const kam = { get cameraProjectionMatrix() { return k.projectionMatrix; }, get cameraViewMatrix() { return k.matrixWorldInverse; }, get cameraWorldMatrix() { return k.matrixWorld; } };
  for (const g of b.getBindings()) for (const w of g.bindings) {
    if (w.uniforms) for (const u of w.uniforms) Object.defineProperty(O.uniformy, u.name, { get: () => kam[u.name] ?? u.getValue() ?? macierz, enumerable: true, configurable: true });
    else if (w.isSampledTexture) { const t = w.texture, f = tekstury[t.name]; O.tekstury[w.name] = { load: (...a) => { if (!f) throw new Error(`brak próbnika „${t.name}”`); f(O.g, ...a); } }; }
    else if (w.isStorageBuffer || w.isUniformBuffer) { const u = w.nodeUniform; Object.defineProperty(O.bufory, u.name, { get: () => { if (w.isUniformBuffer) (u.node ?? u).update?.(); return u.value.array ?? u.value; }, enumerable: true, configurable: true }); }   // tablicę uniformów przepisuje renderer przed rysunkiem
  }
  return O;
}

/** Fragment siatki liczony w Node: (x, y, wejścia) → [r, g, b, a] albo null (odrzucony). */
export function piksele(b, O) {
  const P = tlumaczRysunek(b.fragmentShader), we = new Float64Array(P.rozmiarWe), wy = new Float64Array(P.rozmiarWy);
  return (x, y, varyingi = {}) => {
    for (const q of P.wejscia) {
      if (q.wbudowane === 'position') { we[q.od] = x + 0.5; we[q.od + 1] = y + 0.5; we[q.od + 2] = 0; we[q.od + 3] = 1; continue; }
      const v = varyingi[q.nazwa]; if (v === undefined) throw new Error(`brak wejścia ${q.nazwa}`);
      for (let i = 0; i < q.n; i++) we[q.od + i] = q.n === 1 ? v : v[i];
    }
    return P.f(we, O, wy, null) ? Array.from(wy) : null;
  };
}
export { KROK_REKORDU, POLE, RODZAJ, CIEN };

/** Wierzchołek siatki liczony w Node: (atrybuty, numer egzemplarza) → { clip: [x, y, z, w], v: { nazwa: liczby } }. */
export function wierzcholki(b, O) {
  const P = tlumaczRysunek(b.vertexShader), we = new Float64Array(P.rozmiarWe), wy = new Float64Array(P.rozmiarWy);
  return (atrybuty, egz = 0) => {
    for (const q of P.wejscia) { const v = q.wbudowane === 'instance_index' ? egz : q.wbudowane === 'vertex_index' ? 0 : atrybuty[q.nazwa]; if (v === undefined) throw new Error(`brak atrybutu ${q.nazwa}`); for (let i = 0; i < q.n; i++) we[q.od + i] = q.n === 1 && !Array.isArray(v) ? v : v[i]; }
    wy.fill(0); P.f(we, O, wy, null);
    const r = { clip: null, v: {} };
    for (const q of P.wyjscia) { const L = Array.from(wy.subarray(q.od, q.od + q.n)); if (q.wbudowane === 'position') r.clip = L; else r.v[q.nazwa] = L; }
    return r;
  };
}

/** Atrapa okrętu dla map cienia: pudło (półboki) jako LOD 2, jedna płyta o pozie jednostkowej, miejsce i kurs w SCENIE. */
export function atrapaSwiata(okrety) {
  const poz = new THREE.StorageBufferAttribute(new Float32Array(64 * 48), 4), lot = new THREE.StorageBufferAttribute(new Float32Array(64 * 20), 4), geometrie = new Map();
  const obrazy = okrety.map((o, i) => {
    const klucz = o.klucz ?? `pudlo${i}`, m = new THREE.Matrix4().makeRotationZ((o.kurs ?? 0) * DEG).setPosition(...o.poz), h = o.pol;
    if (!geometrie.has(klucz)) { const g = new THREE.BoxGeometry(2 * h[0], 2 * h[1], 2 * h[2]).toNonIndexed(); g.setIndex(Array.from({ length: g.attributes.position.count }, (_, k) => k)); g.setAttribute('obj', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count), 1)); geometrie.set(klucz, { lod: { 2: g } }); }
    poz.array.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0], i * 48);
    return { okret: { id: i + 1 }, d: { klucz, obrys: { x0: -h[0], x1: h[0] }, promien: Math.hypot(...h) }, partie: { baza: i, promienKadluba: Math.hypot(...h), grupa: { visible: true, matrixWorld: m } }, lot: lot.array.subarray(i * 20, (i + 1) * 20) };
  });
  const zasoby = { geometrie, wezelPoz: storage(poz, 'vec4', poz.count).toReadOnly().setName('pozyPlyt'), wezelLot: storage(lot, 'vec4', lot.count).toReadOnly().setName('lotPlyt') };
  return { zasoby, obrazy, obrazGracza: () => obrazy[0] ?? null };
}
