// DOK OKRĘTU — PRZEWODY PALIWA I LINY SUWNICY: rura zgięta po krzywej z czterech punktów (Bézier). Przewód ma karbowaną osłonę z mosiężnymi obejmami, a gdy
// paliwo płynie, idą nim krótkie jasne pierścienie. Lina (`lina: 1`) jest gładka, stalowa i skręcona, bez obejm.
import * as THREE from 'three/webgpu';
import { Fn, attribute, cos, cross, float, fract, mix, modelViewMatrix, normalize, positionGeometry, sin, smoothstep, varyingProperty, vec2, vec3, vec4 } from 'three/tsl';
import { zastosujSwiatloKadluba } from '../okretySzkielet/swiatloKadluba.js';
import { zbierzCaly } from '../zakresyWysylki.js';

const ODCINKI = 176, BOKI = 12, KARBOW = 44, OBEJM = 6;      // cztery odcinki na karb, inaczej osłona wychodzi gładka
export class WezeDoku {
  constructor(ile, { czas, envMap = null, envMapIntensity = 1, obrotOtoczenia = null }) {
    const g = new THREE.InstancedBufferGeometry(), p = [], ind = [];
    for (let i = 0; i <= ODCINKI; i++) for (let j = 0; j < BOKI; j++) p.push(i / ODCINKI, 2 * Math.PI * j / BOKI, 0);
    for (let i = 0; i < ODCINKI; i++) for (let j = 0; j < BOKI; j++) { const a = i * BOKI + j, b = i * BOKI + (j + 1) % BOKI; ind.push(a, b, b + BOKI, a, b + BOKI, a + BOKI); }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setIndex(ind); this.ile = ile; this.dane = new Float32Array(ile * 16);
    this.bufor = new THREE.InstancedInterleavedBuffer(this.dane, 16); ['wazA', 'wazB', 'wazC', 'wazD'].forEach((n, i) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(this.bufor, 4, i * 4))); g.instanceCount = ile;
    const m = new THREE.MeshStandardNodeMaterial(), vT = varyingProperty('vec3', 'vWazT'), vN = varyingProperty('vec3', 'vWazN'), vL = varyingProperty('vec2', 'vWazL');
    m.name = 'dok okrętu: przewody'; if (envMap) { m.envMap = envMap; m.envMapIntensity = envMapIntensity; if (obrotOtoczenia) m.envMapRotation = obrotOtoczenia; }
    m.positionNode = Fn(() => {
      const A = attribute('wazA', 'vec4'), B = attribute('wazB', 'vec4'), C = attribute('wazC', 'vec4'), D = attribute('wazD', 'vec4'), t = positionGeometry.x.toVar(), f = positionGeometry.y, u = t.oneMinus().toVar();
      const os = A.xyz.mul(u.mul(u).mul(u)).add(B.xyz.mul(u.mul(u).mul(t).mul(3))).add(C.xyz.mul(u.mul(t).mul(t).mul(3))).add(D.xyz.mul(t.mul(t).mul(t))).toVar();
      const T = normalize(B.xyz.sub(A.xyz).mul(u.mul(u)).add(C.xyz.sub(B.xyz).mul(u.mul(t).mul(2))).add(D.xyz.sub(C.xyz).mul(t.mul(t)))).toVar(), X = normalize(cross(T, vec3(.12, .31, .94))).toVar(), Y = cross(T, X).toVar(), n = X.mul(cos(f)).add(Y.mul(sin(f))).toVar();
      const lina = C.w.toVar(), obejma = smoothstep(.462, .47, fract(t.mul(OBEJM)).sub(.5).abs()).mul(lina.oneMinus()).toVar(), karb = mix(mix(smoothstep(.1, .4, fract(t.mul(KARBOW)).sub(.5).abs()).mul(.17).add(.86), float(1.24), obejma), float(1), lina).toVar();
      vN.assign(n); vT.assign(vec3(t, B.w, karb)); vL.assign(vec2(lina, f)); return os.add(n.mul(A.w.mul(karb)));
    })();
    m.normalNode = normalize(modelViewMatrix.mul(vec4(normalize(vN), 0)).xyz);
    const obrecz = smoothstep(.462, .47, fract(vT.x.mul(OBEJM)).sub(.5).abs()).mul(vL.x.oneMinus()), splot = sin(vT.x.mul(420).add(vL.y.mul(3))).mul(.5).add(.5);
    // dno karbu jest ciemniejsze od grzbietu, a splot liny widać dopiero z bliska
    const guma = vec3(.030, .034, .040).mul(smoothstep(.86, 1.02, vT.z).mul(1.25).add(.35)), stal = vec3(.30, .31, .33).mul(splot.mul(.45).add(.6));
    m.colorNode = vec4(mix(mix(guma, vec3(.62, .37, .13), obrecz), stal, vL.x), 1); m.roughnessNode = mix(mix(float(.58), float(.30), obrecz), float(.38), vL.x); m.metalnessNode = mix(mix(float(.1), float(.9), obrecz), float(.8), vL.x);
    const fala = fract(vT.x.mul(5).sub(czas.mul(.62))), puls = smoothstep(.80, .93, fala).mul(smoothstep(1, .97, fala)).mul(obrecz.oneMinus());
    m.emissiveNode = vec3(.10, .72, 1).mul(puls).mul(vT.y).mul(1.7).add(vec3(.010, .011, .013));
    zastosujSwiatloKadluba(m, { tag: 'dokWaz' });
    this.siatka = new THREE.Mesh(g, m); this.siatka.name = 'DokOkretu:przewody'; this.siatka.frustumCulled = false; this.siatka.castShadow = this.siatka.receiveShadow = true;
  }
  /** `L` — [{ a, b, c, d, r, plynie, lina }] w osiach portu. */
  klatka(L, dt) {
    const d = this.dane;
    for (let i = 0; i < this.ile; i++) { const w = L[i], o = i * 16; if (!w) { d.fill(0, o, o + 16); continue; } for (let k = 0; k < 3; k++) { d[o + k] = w.a[k]; d[o + 4 + k] = w.b[k]; d[o + 8 + k] = w.c[k]; d[o + 12 + k] = w.d[k]; } d[o + 3] = w.r; d[o + 11] = w.lina ?? 0; d[o + 7] += (w.plynie - d[o + 7]) * (1 - Math.exp(-dt * 3)); }
    zbierzCaly(this.bufor);
  }
}
