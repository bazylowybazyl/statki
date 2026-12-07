// dema/warp-tunel-obraz/atlas3d.js
//
// Model Atlasa z Blendera (assets/ships3d/atlas.glb — ten sam plik i ta sama paleta `atlas` co okręt gracza w grze), bez
// kadłuba na belkach: geometria z danych pliku (shipGlb.js: parseShipGlb → ShipGlbBuilder), materiał okrętów gry
// (createShipMaterial + mapa otoczenia nieba okrętów + maska słońca + światło modeli z siatką świateł efektów).
// Poza: korzeń w pozie RENDERU statku (pozycja z fizyki), obraz w zakręcie tunelu — odchylenie i przechył samego modelu.

import * as THREE from 'three/webgpu';
import { Fn, float, vec3, vec4, uniform, positionGeometry, varyingProperty, smoothstep, exp, mix, If, Discard } from 'three/tsl';
import { blendAddytywnePremul } from '../../src/3d/tsl/mieszanie.js';
import { parseShipGlb, shipGlbUrl, ShipGlbBuilder, SHIP_GLB_PALETTES, SHIP_GLB_MODELS } from '../../src/3d/ships3d/ships/shipGlb.js';
import { createShipMaterial } from '../../src/3d/ships3d/shipMaterials3D.tsl.js';
import { applyShipLighting, setShipSunSource, shipEnvColorNode, SHIP_ENV_SKY } from '../../src/3d/ships3d/shipLight3D.tsl.js';
import { applySunShadowToBuiltinMaterial } from '../../src/3d/sunShadowMask.js';
import { Core3D } from '../../src/3d/core3d.js';

const ENV_INTENSITY = 3.5;   // = SHIP3D_ENV_INTENSITY gry (shipModels3DGame.js)

// Dysze MAIN Atlasa: środki żaru dzwonów w modelu (materiał `atlasZar` → E_ENGINE, assets/ships3d/atlas.glb) [j. modelu].
const NOZZLES = Object.freeze([[-826, 0], [-818, 63], [-818, -63], [-805, 128], [-805, -128]]);

/** Struga dysz: płaski kwad w płaszczyźnie pokładu modelu za każdą dyszą (addytywnie), długość i moc z uniformów. */
function createPlume() {
  const n = NOZZLES.length;
  const pos = new Float32Array(n * 4 * 3);
  const idx = [];
  for (let k = 0; k < n; k++) {
    const o = k * 12;
    // (t wzdłuż strugi, strona ±1, numer dyszy)
    pos.set([0, -1, k, 1, -1, k, 1, 1, k, 0, 1, k], o);
    const b = k * 4;
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
  const u = { len: uniform(300), power: uniform(0.6), width: uniform(34) };
  const vQ = varyingProperty('vec2', 'vPlumeQ');
  const mat = new THREE.MeshBasicNodeMaterial();
  mat.name = 'Atlas: struga dysz (demo tunelu)';
  mat.transparent = true;
  mat.depthWrite = false;
  mat.depthTest = true;
  mat.side = THREE.DoubleSide;
  mat.forceSinglePass = true;
  mat.lights = false;
  mat.fog = false;
  blendAddytywnePremul(mat);
  const ys = NOZZLES.map((q) => q[1]);
  const xs = NOZZLES.map((q) => q[0]);
  mat.positionNode = Fn(() => {
    const G = positionGeometry;
    const k = G.z;
    // x, y dyszy z numeru (5 dysz — wybór mnożeniem masek, bez tablicy uniformów)
    let x0 = float(0);
    let y0 = float(0);
    for (let i = 0; i < n; i++) {
      const m = float(1.0).sub(smoothstep(0.0, 0.5, k.sub(i).abs()));
      x0 = x0.add(m.mul(xs[i]));
      y0 = y0.add(m.mul(ys[i]));
    }
    const t = G.x;
    const w = u.width.mul(float(1.0).sub(t.mul(0.55)));
    vQ.assign(G.xy);
    return vec3(x0.sub(t.mul(u.len)), y0.add(G.y.mul(w)), 0.0);
  })();
  mat.fragmentNode = Fn(() => {
    const q = vQ;
    const across = exp(q.y.mul(q.y).mul(-3.2));
    const along = exp(q.x.mul(-3.4)).mul(smoothstep(0.0, 0.04, q.x));
    const core = exp(q.y.mul(q.y).mul(-18.0)).mul(exp(q.x.mul(-7.0)));
    const k = across.mul(along).mul(u.power).toVar();
    If(k.lessThan(0.002), () => { Discard(); });
    const c = mix(vec3(0.25, 0.55, 1.8), vec3(1.6, 2.1, 3.0), core);
    return vec4(c.mul(k), k);
  })();
  const mesh = new THREE.Mesh(g, mat);
  mesh.name = 'Atlas: struga dysz';
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  return { mesh, u };
}

export class Atlas3D {
  constructor() {
    this.root = new THREE.Group();
    this.root.name = 'Atlas (demo tunelu)';
    this.root.rotation.order = 'ZYX';   // przechył wokół osi kadłuba, potem kurs wokół +Z sceny
    this.mesh = null;
    this.material = null;
    const pl = createPlume();
    this.plume = pl.mesh;
    this.plumeU = pl.u;
    this.root.add(this.plume);
    this.length = 1700;
    this.ready = false;
  }

  /** Wczytuje plik (LOD0) i buduje siatkę. Bez rozgrzewki — robi ją Core3D.warmup (wpis niżej). */
  async load() {
    const file = SHIP_GLB_MODELS.atlas.file;
    const res = await fetch(shipGlbUrl(file, 0));
    if (!res.ok) throw new Error(`atlas.glb: HTTP ${res.status}`);
    const data = await parseShipGlb(await res.arrayBuffer());
    const geo = new ShipGlbBuilder(data).toGeometry(THREE);
    this.length = data.bounds.max[0] - data.bounds.min[0];
    setShipSunSource(() => Core3D._sunShadowLight || null);
    const mat = createShipMaterial({ palette: SHIP_GLB_PALETTES[SHIP_GLB_MODELS.atlas.paint], shade: true, name: 'okręt 3D atlas (demo tunelu)' });
    applySunShadowToBuiltinMaterial(mat);
    applyShipLighting(mat, { selfShadow: null });
    this.material = mat;
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.name = 'Atlas: kadłub';
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
    this.root.add(this.mesh);
    this.ready = true;
    return this;
  }

  /** Mapa otoczenia jak w grze (niebo odbić okrętów, PMREM — raz, przed rozgrzewką). */
  buildEnv(renderer) {
    if (!renderer || !this.material) return;
    const envScene = new THREE.Scene();
    const m = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide });
    m.colorNode = shipEnvColorNode(SHIP_ENV_SKY);
    envScene.add(new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), m));
    const pm = new THREE.PMREMGenerator(renderer);
    const rt = pm.fromScene(envScene, 0.04, 0.1, 1000);
    pm.dispose();
    this.material.envMap = rt.texture;
    this.material.envMapIntensity = ENV_INTENSITY;
    this.material.needsUpdate = true;
  }

  /** Moc żaru dysz (uniform `engine` materiału okrętu) i struga za dyszami (moc, długość [j.]). */
  setEngine(k, plumePower = 0.5, plumeLen = 260) {
    const e = this.material?.userData?.uniforms?.engine;
    if (e) e.value = k;
    this.plumeU.power.value = plumePower;
    this.plumeU.len.value = plumeLen;
  }

  /**
   * Poza obrazu: (x, y) świat gry, angle — kurs gry [rad] (atan2(dy, dx), y w dół), yaw / bank — obraz w zakręcie
   * (tunelOs.shipImagePose: yaw dodatnie = w lewo, obrót sceny wokół +Z; bank — wokół osi kadłuba).
   */
  setPose(x, y, angle, yaw = 0, bank = 0) {
    this.root.position.set(x, -y, 0);
    this.root.rotation.set(bank, 0, -angle + yaw);
  }
}
