// ŚWIATŁO POLA pod składem: pas addytywnego cyjanu na torowisku, jaśniejszy w biegu. Egzemplarz: dw0 = miejsce i kąt; dw1 = pół długości, pół
// szerokości, moc, kierunek jazdy; dw2 = od i do [m] względem środka (wlot tunelu ucina pas razem ze składem).
import * as THREE from 'three/webgpu';
import { Fn, abs, attribute, cos, exp, float, length, max, min, positionGeometry, sin, step, varyingProperty, vec3, vec4 } from 'three/tsl';
import { blendAddytywnePremul } from '../tsl/mieszanie.js';
import { smoothstep } from './material.js';

export function siatkaFali() { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; }

export function materialFali({ U }) {
  const mat = blendAddytywnePremul(new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide })), v = varyingProperty('vec4', 'vDwFa'), w = varyingProperty('vec4', 'vDwFb'); mat.name = 'Dworzec / światło pola'; mat.forceSinglePass = true;
  mat.positionNode = Fn(() => {
    const a = attribute('dw0', 'vec4'), b = attribute('dw1', 'vec4'), c = attribute('dw2', 'vec4'), x = positionGeometry.x.mul(b.x), y = positionGeometry.y.mul(b.y), odl = length(a.xyz.sub(U.oko)).toVar();
    v.assign(vec4(x.mul(b.w), positionGeometry.y, b.x, b.z)); w.assign(vec4(x, c.x, c.y, odl)); const co = cos(a.w), s = sin(a.w); return a.xyz.add(vec3(x.mul(co).sub(y.mul(s)), x.mul(s).add(y.mul(co)), odl.mul(.0009).add(.8)));
  })();
  mat.fragmentNode = Fn(() => {
    // przed czołem krótki stożek światła, za składem dłuższy ślad; najjaśniej przy krawędziach skrzyni
    const x = v.x, dl = v.z.sub(30), bok = abs(v.y), wzdluz = exp(max(x.sub(dl), 0).div(-9)).mul(exp(max(x.negate().sub(dl), 0).div(-14))), pas = exp(abs(bok.sub(.62)).mul(-9)).add(exp(bok.mul(bok).mul(-3)).mul(.35)).mul(smoothstep(1, .82, bok));
    const jest = step(w.y, w.x).mul(step(w.x, w.z)), I = pas.mul(wzdluz).mul(v.w).mul(jest).mul(smoothstep(14000, 9000, w.w)); return vec4(vec3(.05, .62, .74).mul(I).mul(.95), min(I, 1).mul(float(0)));
  })();
  return mat;
}
