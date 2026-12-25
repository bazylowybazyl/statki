// ŁOŻA PARKINGU: obręcz światła wokół miejsca (zajęte ciepła, wolne słaba turkusowa, oznaczone jaśniejsza turkusowa) i cień styku pod statkiem. Jeden rysunek
// na wszystkie parkingi w zasięgu: płaska płytka tuż nad płytą, dokłada światło i przyciemnia to, co pod nią. Statek w locie ma tę samą płytkę bez
// obręczy: miękki cień przesunięty wzdłuż Słońca, im wyżej, tym słabszy.
import * as THREE from 'three/webgpu';
import { Fn, abs, attribute, clamp, cos, exp, float, length, max, min, mix, positionGeometry, sin, step, varyingProperty, vec2, vec3, vec4 } from 'three/tsl';
import { pozycjaWzglOka, luminancjaWidocznosci, widocznoscSlonca3D } from '../slonce/cienCial.js';

export const POLA_OBRECZY = 12, STAN_LOZA = Object.freeze({ brak: -1, wolne: 0, zajete: 1, oznaczone: 2 });
const prog = (a, b, x) => { const t = clamp(float(x).sub(a).div(float(b).sub(a)), 0, 1); return t.mul(t).mul(float(3).sub(t.mul(2))); };

export function utworzObrecze({ max: najwiecej, zasieg }) {
  const d = new Float32Array(najwiecej * POLA_OBRECZY), b = new THREE.InstancedInterleavedBuffer(d, POLA_OBRECZY, 1), g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); for (let i = 0; i < 3; i++) g.setAttribute('ob' + i, new THREE.InterleavedBufferAttribute(b, 4, 4 * i)); g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
  const mat = new THREE.MeshBasicNodeMaterial(), vQ = varyingProperty('vec2', 'vObQ'), vA = varyingProperty('vec4', 'vObA'), vB = varyingProperty('vec4', 'vObB'); mat.name = 'Lewa strona / łoża parkingu';
  mat.positionNode = Fn(() => {
    const p = attribute('ob0', 'vec4'), A = attribute('ob1', 'vec4'), B = attribute('ob2', 'vec4'), pol = vec2(max(A.x, B.x.add(B.w)).add(14), max(A.y, B.y.add(B.w)).add(14)).toVar(), q = positionGeometry.xy.mul(pol).toVar(), c = cos(p.w), s = sin(p.w);
    vQ.assign(q); vA.assign(A); vB.assign(B); return vec3(q.x.mul(c).sub(q.y.mul(s)), q.x.mul(s).add(q.y.mul(c)), 0).add(p.xyz);
  })();
  mat.fragmentNode = Fn(() => {
    const P = pozycjaWzglOka().toVar(), odl = length(P).toVar(), q = vQ, px = max(length(q.dFdx()), length(q.dFdy())).toVar(), dzien = luminancjaWidocznosci(widocznoscSlonca3D(P)).toVar();
    // obręcz: prostokąt o okrągłych końcach w obrysie łoża
    const r = min(vA.x, vA.y).toVar(), w = abs(q).sub(vec2(vA.x, vA.y).sub(r)).toVar(), sd = length(max(w, vec2(0))).add(min(max(w.x, w.y), 0)).sub(r).toVar(), pol = float(.9), linia = clamp(pol.add(px.mul(.5)).sub(abs(sd.add(1.5))).div(px).add(.0), 0, 1).mul(min(pol.mul(2).div(px), 1)), poswiata = exp(abs(sd.add(1.5)).mul(-.16)).mul(.17);
    const zajete = step(.5, vA.z).mul(step(vA.z, 1.5)), oznaczone = step(1.5, vA.z), jest = step(-.5, vA.z), barwa = mix(vec3(.10, .92, .86), vec3(1, .60, .27), zajete), moc = mix(mix(float(.42), 1.9, zajete), 2.4, oznaczone).mul(jest);
    // cień styku: miękka elipsa kadłuba; w Słońcu pełny, nocą połowa, bo pod statkiem nie ma lamp
    const e = length(q.div(max(vec2(vB.x, vB.y), vec2(1)))), miekko = vB.w.div(max(vB.y, 1)).add(.35), cien = prog(float(1).add(miekko), float(1).sub(miekko.mul(.6)), e).mul(vB.z).mul(mix(float(.5), 1, dzien));
    const zanik = prog(zasieg, zasieg * .82, odl).toVar(); return vec4(barwa.mul(linia.mul(1.5).mul(vA.w).add(poswiata)).mul(moc).mul(zanik), clamp(cien.mul(zanik), 0, .85));
  })();
  Object.assign(mat, { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquationAlpha: THREE.AddEquation, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,      // alfy celu nie rusza (znaczniki Słońca, reguła `slonce-gry`)
    premultipliedAlpha: false, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -12, fog: false, map: null, alphaMap: null });
  const mesh = new THREE.Mesh(g, mat); mesh.name = 'RingStocznia:21:lewa:łoża'; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.visible = false; mesh.renderOrder = 1.6;
  const L = { mesh, b, ile: 0, brak: 0,
    wyzeruj() { L.ile = L.brak = 0; },
    /** Miejsce i kąt płytki, pół wymiarów i stan łoża, `obrys` — czy rysować linię obręczy (0, gdy ma ją model łoża), pół wymiarów statku, siła i miękkość cienia [m]. */
    dodaj(x, y, z, kat, dl, szer, stan, obrys, sDl, sSzer, sila, miekko) { if (L.ile >= najwiecej) { L.brak++; return; } let i = L.ile++ * POLA_OBRECZY; d[i++] = x; d[i++] = y; d[i++] = z; d[i++] = kat; d[i++] = dl; d[i++] = szer; d[i++] = stan; d[i++] = obrys; d[i++] = sDl; d[i++] = sSzer; d[i++] = sila; d[i] = miekko; },
    dispose() { g.dispose(); mat.dispose(); } };
  return L;
}
