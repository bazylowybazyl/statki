// DOK OKRĘTU — PRZEWODY PALIWA: rura zgięta po krzywej z czterech punktów (Bézier), od wózka do złączki. Gdy paliwo płynie, przewodem idą jasne pierścienie.
import * as THREE from 'three/webgpu';
import { Fn, attribute, cos, cross, float, fract, mix, modelViewMatrix, normalize, positionGeometry, sin, smoothstep, varyingProperty, vec3, vec4 } from 'three/tsl';
import { zastosujSwiatloKadluba } from '../okretySzkielet/swiatloKadluba.js';
import { zbierzCaly } from '../zakresyWysylki.js';

const ODCINKI = 34, BOKI = 10;
export class WezeDoku {
  constructor(ile, { czas, envMap = null, envMapIntensity = 1, obrotOtoczenia = null }) {
    const g = new THREE.InstancedBufferGeometry(), p = [], ind = [];
    for (let i = 0; i <= ODCINKI; i++) for (let j = 0; j < BOKI; j++) p.push(i / ODCINKI, 2 * Math.PI * j / BOKI, 0);
    for (let i = 0; i < ODCINKI; i++) for (let j = 0; j < BOKI; j++) { const a = i * BOKI + j, b = i * BOKI + (j + 1) % BOKI; ind.push(a, b, b + BOKI, a, b + BOKI, a + BOKI); }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setIndex(ind); this.ile = ile; this.dane = new Float32Array(ile * 16);
    this.bufor = new THREE.InstancedInterleavedBuffer(this.dane, 16); ['wazA', 'wazB', 'wazC', 'wazD'].forEach((n, i) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(this.bufor, 4, i * 4))); g.instanceCount = ile;
    const m = new THREE.MeshStandardNodeMaterial(), vT = varyingProperty('vec3', 'vWazT'), vN = varyingProperty('vec3', 'vWazN');
    m.name = 'dok okrętu: przewody'; if (envMap) { m.envMap = envMap; m.envMapIntensity = envMapIntensity; if (obrotOtoczenia) m.envMapRotation = obrotOtoczenia; }
    m.positionNode = Fn(() => {
      const A = attribute('wazA', 'vec4'), B = attribute('wazB', 'vec4'), C = attribute('wazC', 'vec4'), D = attribute('wazD', 'vec4'), t = positionGeometry.x.toVar(), f = positionGeometry.y, u = t.oneMinus().toVar();
      const os = A.xyz.mul(u.mul(u).mul(u)).add(B.xyz.mul(u.mul(u).mul(t).mul(3))).add(C.xyz.mul(u.mul(t).mul(t).mul(3))).add(D.xyz.mul(t.mul(t).mul(t))).toVar();
      const T = normalize(B.xyz.sub(A.xyz).mul(u.mul(u)).add(C.xyz.sub(B.xyz).mul(u.mul(t).mul(2))).add(D.xyz.sub(C.xyz).mul(t.mul(t)))).toVar(), X = normalize(cross(T, vec3(.12, .31, .94))).toVar(), Y = cross(T, X).toVar(), n = X.mul(cos(f)).add(Y.mul(sin(f))).toVar();
      // karbowana osłona: pierścień co 1/60 długości
      const karb = smoothstep(.25, .5, fract(t.mul(60)).sub(.5).abs()).mul(.10).add(.95);
      vN.assign(n); vT.assign(vec3(t, B.w, karb)); return os.add(n.mul(A.w.mul(karb)));
    })();
    m.normalNode = normalize(modelViewMatrix.mul(vec4(normalize(vN), 0)).xyz);
    const obrecz = smoothstep(.46, .49, fract(vT.x.mul(9)).sub(.5).abs());
    m.colorNode = vec4(mix(vec3(.028, .031, .036), vec3(.62, .37, .13), obrecz), 1); m.roughnessNode = mix(float(.62), float(.34), obrecz); m.metalnessNode = mix(float(.1), float(.9), obrecz);
    const fala = fract(vT.x.mul(4).sub(czas.mul(.62))), puls = smoothstep(.62, .9, fala).mul(smoothstep(1, .93, fala));
    m.emissiveNode = vec3(.10, .72, 1).mul(puls).mul(vT.y).mul(1.7).add(vec3(.010, .011, .013));
    zastosujSwiatloKadluba(m, { tag: 'dokWaz' });
    this.siatka = new THREE.Mesh(g, m); this.siatka.name = 'DokOkretu:przewody'; this.siatka.frustumCulled = false; this.siatka.castShadow = this.siatka.receiveShadow = true;
  }
  /** `L` — [{ a, b, c, d, r, plynie }] w osiach portu. */
  klatka(L, dt) {
    const d = this.dane;
    for (let i = 0; i < this.ile; i++) { const w = L[i], o = i * 16; if (!w) { d.fill(0, o, o + 16); continue; } for (let k = 0; k < 3; k++) { d[o + k] = w.a[k]; d[o + 4 + k] = w.b[k]; d[o + 8 + k] = w.c[k]; d[o + 12 + k] = w.d[k]; } d[o + 3] = w.r; d[o + 7] += (w.plynie - d[o + 7]) * (1 - Math.exp(-dt * 3)); }
    zbierzCaly(this.bufor);
  }
}
