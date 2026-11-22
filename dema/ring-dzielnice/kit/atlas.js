// DZIELNICE RINGU — zestaw wspólny, ATLAS GRACZA dem (przeniesiony z gospodarza `dema/ring-dzielnica.js` bez zmian
// działania; runda 3 huty: ten sam statek na stronie `dema/huta.html`). Model lotu z dema K-7 (stały krok 120 Hz,
// kolizje z wielokątami `K7CollisionWorld`), sprite z oświetleniem i płomienie dysz na warstwie 0 Core3D.
//
// Układ: `x`, `z` — współrzędne lokalne gospodarza (świat gry = P0 + (x, z)); scena: (P0.x + x, −(P0.y + z), 0).
// `locate(x, z, out)` — opis miejsca (out.inside 0…1 — czynnik „w porcie” modelu lotu); klawisze: zbiór `keys`
// (KeyW / KeyS — ciąg, KeyA / KeyD — obrót, Space — hamulec, Shift — dopalacz).
import * as THREE from 'three';
import { NodeMaterial } from 'three/webgpu';
import { Discard, Fn, If, cos, dot, max, normalize, pow, sin, smoothstep, texture, uniform, uv, vec3, vec4 } from 'three/tsl';
import { K7FlightModel, K7_ATLAS, K7_ATLAS_COLLISION } from '../../../src/3d/haloRing/haloPortK7Layout.js';

export { K7_ATLAS, K7_ATLAS_COLLISION };
/** Strojenie lotu dem dzielnic (jak gospodarz dzielnic). */
export const ATLAS_FLIGHT_TUNE = Object.freeze({ acc: 210, speed: 980, speedIn: 300, turn: 0.52, turnIn: 0.36, torque: 1.1 });
export const ATLAS_FLIGHT_KEYS = Object.freeze(['KeyW', 'KeyS', 'KeyA', 'KeyD', 'Space', 'ShiftLeft', 'ShiftRight']);

function flameTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0, 'rgba(123,207,255,0)');
  grad.addColorStop(0.32, 'rgba(66,154,213,0.1)');
  grad.addColorStop(0.8, 'rgba(145,235,255,0.6)');
  grad.addColorStop(1, 'rgba(237,254,255,1)');
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(0, 32);
  g.quadraticCurveTo(100, 28, 256, 8);
  g.lineTo(256, 56);
  g.quadraticCurveTo(100, 36, 0, 32);
  g.fill();
  return new THREE.CanvasTexture(c);
}
const NOZZLES = [
  [-0.47, -0.2, -1], [-0.47, -0.07, -1], [-0.47, 0.07, -1], [-0.47, 0.2, -1],
  [0.3, -0.24, 1], [0.3, 0.24, 1]
];

/**
 * Atlas gracza w scenie `scene` (Core3D.scene). `collision` — `K7CollisionWorld` z wielokątami, `P0` — początek układu
 * (świat gry), `sun()` — słońce { x, y } (świat gry), `start` — poza { x, z, angle }, `locate` — opis miejsca.
 */
export function createDemoAtlas({ scene, collision, P0, sun, start = { x: 0, z: 14000, angle: -Math.PI / 2 }, locate = null, tune = ATLAS_FLIGHT_TUNE, texUrl = 'assets/capital_ship_rect_v1.png' }) {
  const player = new K7FlightModel(collision, start, K7_ATLAS, K7_ATLAS_COLLISION, tune);
  player.locked = false;
  player.fuel = 1e9;
  const STEP = 1 / 120;
  const where = {};
  const keys = new Set();
  const A = { player, keys, where, inside: 0, thrustMain: 0, thrustRetro: 0, accumulator: 0, time: 0 };

  const atlasTex = new THREE.TextureLoader().load(texUrl);
  atlasTex.colorSpace = THREE.SRGBColorSpace;
  atlasTex.anisotropy = 8;
  const atlasU = { uLight: uniform(new THREE.Vector3(0, 0, 1)), uRot: uniform(0) };
  const atlasMat = new NodeMaterial();
  atlasMat.name = 'AtlasDemoSprite';
  atlasMat.lights = false;
  atlasMat.fog = false;
  atlasMat.uniforms = atlasU;
  atlasMat.fragmentNode = Fn(() => {
    const vUv = uv();
    const t = texture(atlasTex, vUv).toVar();
    If(t.a.lessThan(0.45), () => { Discard(); });
    const p = vUv.mul(2.0).sub(1.0);
    const n0 = normalize(vec3(p.x.mul(0.45), p.y.mul(0.45), 1.0));
    const c = cos(atlasU.uRot);
    const s = sin(atlasU.uRot);
    const n = normalize(vec3(n0.x.mul(c).sub(n0.y.mul(s)), n0.x.mul(s).add(n0.y.mul(c)), n0.z));
    const NdL = dot(n, atlasU.uLight);
    const d = max(0.0, NdL);
    const h = normalize(atlasU.uLight.add(vec3(0.0, 0.0, 1.0)));
    const spec = pow(max(dot(n, h), 0.0), 32.0).mul(0.3).mul(smoothstep(-0.02, 0.08, NdL));
    const col = t.rgb.mul(d.mul(1.18).add(0.24)).add(vec3(spec));
    return vec4(col, 1.0);
  })();
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(K7_ATLAS.w, K7_ATLAS.h), atlasMat);
  mesh.name = 'Atlas (demo)';
  mesh.layers.set(0);
  mesh.renderOrder = 10;
  mesh.frustumCulled = false;
  scene.add(mesh);

  const flameTex = flameTexture();
  const flames = NOZZLES.map(() => {
    const mat = new THREE.MeshBasicMaterial({ map: flameTex, color: new THREE.Color(1.6, 2.6, 3.4), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
    m.layers.set(0);
    m.renderOrder = 9;
    m.frustumCulled = false;
    m.visible = false;
    scene.add(m);
    return m;
  });

  A.mesh = mesh;
  A.flames = flames;
  A.texture = atlasTex;
  A.texturesReady = () => !!atlasTex.image && atlasTex.image.complete !== false && (atlasTex.image.width || atlasTex.image.naturalWidth);
  A.teleport = (x, z, angle) => {
    player.x = x;
    player.z = z;
    player.angle = angle;
    player.vx = player.vz = player.angVel = 0;
    A.accumulator = 0;
  };
  /** Krok lotu (wejście z `keys`, stały krok 120 Hz). */
  A.step = (dt) => {
    A.time += dt;
    const inp = player.input;
    inp.main = keys.has('KeyW') ? 1 : 0;
    inp.retro = keys.has('KeyS') ? 1 : 0;
    inp.torque = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
    inp.brake = keys.has('Space') ? 1 : 0;
    inp.boost = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 1 : 0;
    A.accumulator = Math.min(A.accumulator + dt, 0.25);
    while (A.accumulator >= STEP) {
      if (locate) { locate(player.x, player.z, where); A.inside += ((where.inside || 0) - A.inside) * (1 - Math.exp(-3 * STEP)); }
      player.step(STEP, A.inside);
      A.accumulator -= STEP;
    }
    if (locate) locate(player.x, player.z, where);
    const k = 1 - Math.exp(-7 * dt);
    A.thrustMain += ((inp.main ? (inp.boost && A.inside < 0.2 ? 1.5 : 1) : 0) - A.thrustMain) * k;
    A.thrustRetro += ((inp.retro ? 1 : 0) - A.thrustRetro) * k;
  };
  /** Sprite i płomienie w pozie statku (czas `T` — migotanie płomieni). */
  A.place = (T = A.time) => {
    const gx = P0.x + player.x;
    const gy = P0.y + player.z;
    const S = sun();
    mesh.position.set(gx, -gy, 0);
    mesh.rotation.set(0, 0, -player.angle);
    atlasU.uLight.value.set(S.x - gx, -(S.y - gy), 600000).normalize();
    atlasU.uRot.value = -player.angle;
    const c = Math.cos(player.angle);
    const s = Math.sin(player.angle);
    NOZZLES.forEach(([u, v, dir], i) => {
      const power = dir < 0 ? A.thrustMain : A.thrustRetro;
      const m = flames[i];
      m.visible = power > 0.02;
      if (!m.visible) return;
      const len = (dir < 0 ? 520 : 260) * power * (0.92 + 0.08 * Math.sin(T * 47 + i * 1.7));
      const wid = dir < 0 ? 86 : 54;
      const lx = u * K7_ATLAS.w + dir * len * 0.5;
      const ly = v * K7_ATLAS.h;
      m.position.set(gx + lx * c - ly * s, -(gy + lx * s + ly * c), 1);
      m.rotation.set(0, 0, -player.angle + (dir < 0 ? 0 : Math.PI));
      m.scale.set(len, wid, 1);
    });
  };
  A.polygon = () => player.polygon();
  A.setVisible = (v) => { mesh.visible = !!v; if (!v) for (const f of flames) f.visible = false; };
  return A;
}
