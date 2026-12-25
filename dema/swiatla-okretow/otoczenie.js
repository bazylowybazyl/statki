// ============================================================
// PODGLĄD ŚWIATEŁ OKRĘTÓW — OTOCZENIE: kawałek ringu (ściana, żebra, posadzka) i kłęby dymu. Obie rzeczy wiszą w grupie okrętów,
// czyli w układzie fizyki sceny. Stal ringu ma to samo światło co kadłuby (`zastosujSwiatloKadluba`): w cieniu planety jest czarna
// i widać na niej tylko światło z siatki. Dym nie świeci i nie czyta siatki, pokazuje tylko, gdzie jest ośrodek. Co światło ma
// z nim zrobić, liczy moduł świateł z `wej.osrodek`.
// ============================================================
import * as THREE from 'three/webgpu';
import {
  Fn, abs, attribute, cameraProjectionMatrix, dot, exp, float, floor, fract, length, max, min, mix, modelViewMatrix, positionGeometry, smoothstep, sqrt, uv, varyingProperty, vec2, vec3, vec4
} from 'three/tsl';
import { zastosujSwiatloKadluba } from '../../src/3d/okretySzkielet/swiatloKadluba.js';
import { WARIANT_INSTANCJI } from '../../src/3d/rozgrzewka.js';

/** Skrzynie na posadzce, ostatnia w świetle ujęcia „posadzka”. Rzucają cień (`wej.pudla`). */
export const SKRZYNIE = [[2500, -1500, -330, 420, 300, 220], [2900, 900, -350, 300, 420, 180], [1700, 1500, -360, 260, 260, 160], [2480, -100, -395, 70, 60, 90]];
/** Pudła ringu [cx, cy, cz, sx, sy, sz] w układzie fizyki: ściana, żebra, półka z oprawami, posadzka i kanały w posadzce. */
function pudla() {
  const L = [[3640, 0, 150, 80, 5600, 1700], [2100, 0, -470, 3000, 5600, 60]];
  for (let y = -2700; y <= 2700; y += 450) L.push([3570, y, 150, 60, 70, 1700]);            // żebra ściany
  L.push([3520, 0, 960, 180, 5600, 60], [3560, 0, -90, 60, 5600, 40], [3560, 0, 470, 60, 5600, 40]);   // półka i dwa pasy
  for (let y = -2250; y <= 2250; y += 900) L.push([2100, y, -425, 3000, 60, 30]);           // progi posadzki
  L.push(...SKRZYNIE);
  return L;
}

/** Pudła → jedna geometria: normalne płaskie, uv w jednostkach świata (rysunek paneli nie rozciąga się na ścianach). */
export function geometriaPudel(lista = pudla()) {
  const poz = [], nor = [], tuv = [], idx = [];
  for (const [cx, cy, cz, sx, sy, sz] of lista) {
    const c = [cx, cy, cz], h = [sx / 2, sy / 2, sz / 2];
    for (let os = 0; os < 3; os++) for (const zn of [1, -1]) {
      const a = (os + 1) % 3, b = (os + 2) % 3, od = poz.length / 3;
      for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const q = [0, 0, 0], n = [0, 0, 0];
        q[os] = c[os] + zn * h[os]; q[a] = c[a] + u * zn * h[a]; q[b] = c[b] + v * h[b]; n[os] = zn;
        poz.push(...q); nor.push(...n); tuv.push(q[os === 0 ? 1 : 0], q[os === 2 ? 1 : 2]);
      }
      idx.push(od, od + 1, od + 2, od, od + 2, od + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(poz, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(tuv, 2));
  g.setIndex(idx);
  return g;
}

// samo wyrażenie, bez zmiennych: wzór bywa składany poza `Fn`, a tam przypisania giną bez błędu
const los2 = (q) => { const a = fract(vec3(q.x, q.y, q.x).mul(0.1031)), b = a.add(dot(a, a.yzx.add(33.33))); return fract(b.x.add(b.y).mul(b.z)); };

/** Stal ringu: płyty 180 × 90 j., ciemne szwy, każda płyta trochę inaczej szorstka. */
export function materialRingu({ envMap = null, obrot = null } = {}) {
  const m = new THREE.MeshStandardNodeMaterial();
  m.name = 'podgląd świateł: stal ringu';
  const q = uv().div(vec2(180, 90)), kom = floor(q), f = fract(q), los = los2(kom.add(71));
  const brzeg = min(min(f.x, float(1).sub(f.x)).mul(2), min(f.y, float(1).sub(f.y)));
  const szew = smoothstep(0.012, 0.035, brzeg);
  m.colorNode = vec4(mix(vec3(0.05), mix(vec3(0.30, 0.32, 0.34), vec3(0.42, 0.43, 0.43), los), szew), 1);
  m.roughnessNode = mix(float(0.85), mix(float(0.34), float(0.56), los2(kom.add(13))), szew);
  m.metalnessNode = float(0.75);
  if (envMap) { m.envMap = envMap; m.envMapIntensity = 1; }
  if (obrot) m.envMapRotation = obrot;
  return zastosujSwiatloKadluba(m, { tag: 'podglad-ringu' });
}

export class KawalekRingu {
  constructor(okr3d) {
    this.siatka = new THREE.Mesh(geometriaPudel(), materialRingu({ envMap: okr3d.envMapNowy, obrot: okr3d.obrotOtoczenia }));
    this.siatka.name = 'podgląd świateł: kawałek ringu';
    this.siatka.receiveShadow = true;
    this.siatka.visible = false;
    okr3d.grupa.add(this.siatka);
  }
  pokaz(wl) { this.siatka.visible = !!wl; }
}

export const DYMOW = 8;
/** Kłęby dymu: kwadrat do kamery na kłąb, gęstość całkowana wzdłuż promienia przez kulę o łagodnym brzegu (wzór wprost, bez kroków). */
export class Dymy {
  constructor(rodzic) {
    this.dane = new THREE.InstancedInterleavedBuffer(new Float32Array(DYMOW * 8), 8);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setAttribute('kula', new THREE.InterleavedBufferAttribute(this.dane, 4, 0));      // środek, promień
    g.setAttribute('dym', new THREE.InterleavedBufferAttribute(this.dane, 4, 4));       // gęstość, ziarno
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.instanceCount = 0;
    const s = this.siatka = new THREE.Mesh(g, Dymy.material());
    s.name = 'podgląd świateł: dym'; s.frustumCulled = false; s.renderOrder = 20; s.visible = false;
    rodzic.add(s);
  }

  static material() {
    const m = new THREE.NodeMaterial();
    m.name = 'podgląd świateł: dym';
    m.transparent = true; m.depthWrite = false; m.lights = false; m.fog = false;
    const vRog = varyingProperty('vec2', 'vDymRog'), vDym = varyingProperty('vec2', 'vDymDane');
    m.vertexNode = Fn(() => {
      const k = attribute('kula', 'vec4'), d = attribute('dym', 'vec4');
      const s = modelViewMatrix.mul(vec4(k.xyz, 1)).xyz.toVar();
      s.addAssign(vec3(positionGeometry.xy.mul(k.w), 0));
      vRog.assign(positionGeometry.xy); vDym.assign(d.xy);
      return cameraProjectionMatrix.mul(vec4(s, 1));
    })();
    m.fragmentNode = Fn(() => {
      const r = length(vRog).toVar();
      const szum = (skala) => { const q = vRog.mul(skala).add(vDym.y.mul(17)).toVar(), i = floor(q).toVar(), f = fract(q).toVar(), u = f.mul(f).mul(vec2(3).sub(f.mul(2)));
        return mix(mix(los2(i), los2(i.add(vec2(1, 0))), u.x), mix(los2(i.add(vec2(0, 1))), los2(i.add(vec2(1, 1))), u.x), u.y); };
      const klab = szum(3).mul(0.55).add(szum(7).mul(0.3)).add(szum(15).mul(0.15));
      const cieciwa = sqrt(max(float(1).sub(r.mul(r)), 0));
      const tau = vDym.x.mul(cieciwa).mul(cieciwa).mul(mix(float(0.35), float(1.5), klab));
      const alfa = float(1).sub(exp(tau.negate().mul(0.9)));
      return vec4(vec3(0.0065, 0.0072, 0.0085), alfa.mul(smoothstep(0, 0.2, abs(float(1).sub(r)))));
    })();
    return m;
  }

  /** `kule` — [x, y, z, promień, gęstość] w układzie fizyki. */
  ustaw(kule) {
    const n = Math.min(DYMOW, kule.length), D = this.dane.array;
    for (let i = 0; i < n; i++) { const k = kule[i]; D.set([k[0], k[1], k[2], k[3], k[4], i + 1, 0, 0], i * 8); }
    this.dane.needsUpdate = true;
    this.siatka.geometry.instanceCount = n;
    this.siatka.visible = n > 0;
  }
}

/** Wpisy rozgrzewki: obie rzeczy są w pierwszych klatkach ukryte. */
export function rozgrzewkaOtoczenia(Core3D, ring, dymy) {
  Core3D.warmup.add({ name: 'podgląd świateł: ring', objects: () => [ring.siatka], phase: 'loading', ortho: false });
  Core3D.warmup.add({ name: 'podgląd świateł: dym', objects: () => [dymy.siatka], phase: 'loading', ortho: false, variant: WARIANT_INSTANCJI });
}
