// Sylwetki w locie. Jedna geometria z trzema profilami, wspólny bufor instancji z obrazem klasycznym.
// Oś +X, końce w ±0,5. Promień i długość są niezależne, stąd normalna ze ściany po transformacji.
import * as THREE from 'three/webgpu';
import {
  Fn, attribute, positionGeometry, positionView, vec3, vec4, float, abs, clamp, max, normalize,
  cross, dot, dFdx, dFdy, pow, varyingProperty
} from 'three/tsl';
import { sunVisibility, sunFill } from '../sunShadowMask.js';
import { getBeltMedium } from '../asteroids/beltMedium.js';

const GRAFIT = 0, STAL = 1, CERAMIKA = 2, PAS = 3, NEON = 4, SILNIK = 5;

// x, promień salwy / atomu / plazmy, powierzchnia od poprzedniego przekroju.
const PROFILE = [
  [-0.5, 0, 0, 0], [-0.5, 0.54, 0.52, 0.58, SILNIK],
  [-0.5, 0.76, 0.70, 0.74, STAL], [-0.41, 0.64, 0.59, 0.55, GRAFIT],
  [-0.39, 0.85, 0.81, 0.87, STAL], [-0.36, 0.86, 0.81, 0.87, NEON],
  [-0.33, 1, 0.97, 1, GRAFIT], [-0.22, 1, 1, 1, STAL],
  [-0.2, 0.88, 0.9, 0.77, GRAFIT], [-0.16, 0.88, 0.9, 0.65, PAS],
  [-0.14, 0.97, 1.06, 0.62, GRAFIT], [0.08, 0.97, 1.06, 0.62, CERAMIKA],
  [0.1, 0.92, 0.93, 0.63, GRAFIT], [0.145, 0.92, 0.93, 0.68, NEON],
  [0.17, 1, 1.05, 0.96, GRAFIT], [0.24, 1, 1.05, 1.04, PAS],
  [0.26, 0.98, 1.05, 1.04, STAL], [0.36, 0.74, 1.02, 0.85, CERAMIKA],
  [0.41, 0.52, 0.95, 0.58, GRAFIT], [0.43, 0.42, 0.88, 0.49, NEON],
  [0.49, 0.12, 0.65, 0.28, STAL], [0.5, 0, 0, 0, GRAFIT]
];

function geometria() {
  const g = new THREE.InstancedBufferGeometry();
  const profile = [[], [], []], strefy = [], indeks = [], n = 12;
  for (let i = 1; i < PROFILE.length; i++) {
    const start = strefy.length;
    for (let j = 0; j < n; j++) {
      const kat = (j + 0.5) * 2 * Math.PI / n;
      const c = Math.cos(kat), s = Math.sin(kat);
      for (let k = i - 1; k <= i; k++) {
        const p = PROFILE[k];
        for (let t = 0; t < 3; t++) profile[t].push(p[0], p[t + 1] * c, p[t + 1] * s);
        strefy.push(PROFILE[i][4]);
      }
      const a = start + 2 * j, b = start + 2 * ((j + 1) % n);
      if (i > 1) indeks.push(a, b, a + 1);
      if (i < PROFILE.length - 1) indeks.push(b, b + 1, a + 1);
    }
  }
  // Cztery płetwy, krótkie osłony lub podłużne płozy na przewężeniu plazmy.
  const obrysy = [
    [[-0.44, 0.56], [-0.13, 0.72], [-0.32, 1.88], [-0.48, 1.88]],
    [[-0.38, 0.68], [0.09, 0.78], [-0.09, 1.24], [-0.32, 1.24]],
    [[-0.31, 0.48], [0.32, 0.51], [0.23, 1.23], [-0.24, 1.23]]
  ];
  for (let j = 0; j < 4; j++) {
    const kat = (j + 0.5) * Math.PI / 2, c = Math.cos(kat), s = Math.sin(kat);
    for (const [a, b, d, e, strefa] of [
      [3, 2, 1, 0, STAL], [4, 5, 6, 7, STAL], [0, 1, 5, 4, GRAFIT],
      [1, 2, 6, 5, CERAMIKA], [2, 3, 7, 6, PAS], [3, 0, 4, 7, GRAFIT]
    ]) {
      const q = strefy.length;
      for (const k of [a, b, d, e]) {
        for (let t = 0; t < 3; t++) {
          const [x, r] = obrysy[t][k % 4], h = (k < 4 ? -1 : 1) * (t === 0 ? 0.08 : 0.16);
          profile[t].push(x, r * c - h * s, r * s + h * c);
        }
        strefy.push(strefa);
      }
      indeks.push(q, q + 1, q + 2, q, q + 2, q + 3);
    }
  }
  for (const [i, nazwa] of ['position', 'kdAtom', 'kdPlazma'].entries()) g.setAttribute(nazwa, new THREE.Float32BufferAttribute(profile[i], 3));
  g.setAttribute('kdStrefa', new THREE.Float32BufferAttribute(strefy, 1));
  g.setIndex(indeks);
  return g;
}

export function utworzKadlubki3D(baza, slonce) {
  const g = geometria();
  for (const nazwa of ['iKdA', 'iKdB', 'iKdC']) g.setAttribute(nazwa, baza.getAttribute(nazwa));
  g.instanceCount = 0;
  g.boundingBox = baza.boundingBox;
  g.boundingSphere = baza.boundingSphere;
  const m = new THREE.MeshBasicNodeMaterial();
  m.name = 'Rakiety i bomby — panele 3D';
  const vKolor = varyingProperty('vec3', 'vKdKolor'), vZar = varyingProperty('vec3', 'vKdZar');
  m.positionNode = Fn(() => {
    const A = attribute('iKdA', 'vec4'), B = attribute('iKdB', 'vec4'), C = attribute('iKdC', 'vec4');
    const atom = C.x.equal(5), jon = C.x.equal(6);
    const p = jon.select(attribute('kdPlazma', 'vec3'), atom.select(attribute('kdAtom', 'vec3'), positionGeometry)).toVar();
    const ex = B.xyz.toVar();
    const gora = abs(ex.z).greaterThan(0.99).select(vec3(1, 0, 0), vec3(0, 0, 1));
    const ey = normalize(cross(gora, ex)).toVar(), ez = cross(ex, ey);
    const s = attribute('kdStrefa', 'float');
    const pas = jon.select(vec3(0.06, 0.44, 0.67), atom.select(vec3(0.98, 0.36, 0.024), vec3(0.88, 0.072, 0.014)));
    const panel = atom.select(vec3(0.31, 0.27, 0.21), vec3(0.82, 0.87, 0.91));
    const metal = s.equal(STAL).select(vec3(0.21, 0.27, 0.35), vec3(0.025, 0.035, 0.06));
    vKolor.assign(s.equal(PAS).select(pas, s.equal(CERAMIKA).select(panel, metal)));
    const barwa = jon.select(vec3(0.04, 0.72, 1), atom.select(vec3(1, 0.21, 0.01), vec3(1, 0.08, 0.014)));
    const rdzen = jon.and(s.equal(CERAMIKA)).and(p.x.lessThan(0.09));
    const moc = s.equal(SILNIK).select(C.y.mul(8), s.equal(NEON).or(rdzen).select(C.z, float(0)));
    vZar.assign(barwa.mul(moc));
    return A.xyz.add(ex.mul(p.x.mul(A.w))).add(ey.mul(p.y.mul(B.w))).add(ez.mul(p.z.mul(B.w)));
  })();
  m.fragmentNode = Fn(() => {
    const n = normalize(cross(dFdx(positionView), dFdy(positionView)).add(vec3(0, 0, 1e-10))).toVar();
    const oko = normalize(positionView.negate()).toVar();
    const vis = sunVisibility().toVar();
    const rim = pow(float(1).sub(clamp(dot(n, oko), 0, 1)), 3);
    const polysk = pow(clamp(dot(n, normalize(slonce.add(oko).add(vec3(0, 0, 1e-5)))), 0, 1), 32);
    const dzien = max(dot(n, slonce), 0).mul(1.25).mul(vis);
    const wypelnienie = vec3(0.27, 0.33, 0.43).mul(sunFill(vis));
    const kolor = vKolor.mul(wypelnienie.add(dzien)).add(polysk.mul(vis)).add(wypelnienie.mul(rim)).add(vZar);
    const pyl = getBeltMedium().hullVolume();
    return vec4(kolor.mul(pyl.a).add(pyl.rgb), 1);
  })();
  const siatka = new THREE.Mesh(g, m);
  siatka.name = m.name;
  siatka.frustumCulled = false;
  return siatka;
}
