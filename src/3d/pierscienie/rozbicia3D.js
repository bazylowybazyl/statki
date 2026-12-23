// ============================================================
// ROZBITE BRYŁY — obraz zdarzeń rdzenia (`src/okrety-szkielet/pierscienie/stan.js`): odłamki tym samym materiałem i kształtami
// co bryły oraz obłok lodowego pyłu. Pule stałej wielkości, najstarsze ustępują. Czas gry, więc w pauzie wszystko stoi.
// ============================================================
import * as THREE from 'three/webgpu';
import { Fn, attribute, cameraProjectionMatrix, clamp, cos, float, length, max, mix, modelViewMatrix, positionGeometry, sin, smoothstep, texture, varyingProperty, vec2, vec3, vec4 } from 'three/tsl';
import { LodBuckets, ROCK_INSTANCE_FLOATS } from '../asteroids/rockLayers.js';
import { pickRockLod } from '../asteroids/rockBank.js';
import { fxRandom } from '../fx/fxRandom.js';

const los = () => fxRandom.next();
const ODLAMKOW = 1400, OBLOKOW = 160, F = ROCK_INSTANCE_FLOATS, ZASIEG = 40000;

function materialOblokow(szum) {
  const m = new THREE.NodeMaterial(), vP = varyingProperty('vec4', 'vOblokP');
  m.name = 'PierscienieObloki';
  m.vertexNode = Fn(() => {
    const p = attribute('oPoz', 'vec4'), d = attribute('oDane', 'vec4');       // xyz + promień; krycie, obrót, ziarno, —
    const c = cos(d.y), s = sin(d.y), q = positionGeometry.xy, v = modelViewMatrix.mul(vec4(p.xyz, 1.0)).toVar();
    // obłok, w który wlatuje oko, gaśnie, zamiast zakryć cały kadr
    vP.assign(vec4(q, d.x.mul(smoothstep(0.3, 1.6, v.z.negate().div(max(p.w, 1.0)))), d.z));
    return cameraProjectionMatrix.mul(vec4(v.xy.add(vec2(q.x.mul(c).sub(q.y.mul(s)), q.x.mul(s).add(q.y.mul(c))).mul(p.w)), v.z, 1.0));
  })();
  m.fragmentNode = Fn(() => {
    const q = vP.xy.toVar(), t = texture(szum, vec2(0)), n = t.sample(q.mul(0.13).add(vec2(vP.w, vP.w.mul(1.7)))).x.toVar(), n2 = t.sample(q.mul(0.37).add(vP.w.mul(3.1))).x.toVar();
    const g = float(1.0).sub(smoothstep(0.05, 1.0, length(q))).mul(clamp(n.mul(1.5).add(n2.mul(0.8)).sub(0.62), 0.0, 1.0));
    const a = clamp(g.mul(vP.z).mul(0.85), 0.0, 0.85).toVar();
    return vec4(vec3(0.62, 0.56, 0.47).mul(mix(0.7, 1.15, n)).mul(a), a);
  })();
  m.transparent = true; m.depthWrite = false; m.side = THREE.DoubleSide; m.forceSinglePass = true; m.lights = false; m.fog = false;
  m.blending = THREE.CustomBlending; m.blendEquation = THREE.AddEquation; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor;
  m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
  return m;
}

export class Rozbicia {
  constructor(bank, material, szum) {
    this.grupa = new THREE.Group(); this.grupa.name = 'PierscienieRozbicia';
    this.b = new LodBuckets({ bank, material, renderOrder: 1, name: 'Pierscienie_odlamki', capacities: [1024, 768, 384, 128, 32, 8], maxLod: 5, layer: 0 });
    this.oko = new THREE.Vector3();
    for (const l of this.b.lods) { l.mesh.userData.oko = this.oko; l.mesh.userData.zasieg = ZASIEG; }
    this.grupa.add(this.b.group);
    // świat (double): pozycja, prędkość; reszta pojedyncza
    this.p = new Float64Array(ODLAMKOW * 3); this.v = new Float32Array(ODLAMKOW * 3); this.r = new Float32Array(ODLAMKOW); this.wiek = new Float32Array(ODLAMKOW).fill(1e9); this.zycie = new Float32Array(ODLAMKOW);
    this.st = new Float32Array(ODLAMKOW * F); this.n = 0; this.zywe = 0;
    this.op = new Float64Array(OBLOKOW * 3); this.ov = new Float32Array(OBLOKOW * 3); this.od = new Float32Array(OBLOKOW * 4); this.ow = new Float32Array(OBLOKOW).fill(1e9); this.on = 0;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.buf = new THREE.InstancedInterleavedBuffer(new Float32Array(OBLOKOW * 8), 8, 1);
    g.setAttribute('oPoz', new THREE.InterleavedBufferAttribute(this.buf, 4, 0)); g.setAttribute('oDane', new THREE.InterleavedBufferAttribute(this.buf, 4, 4));
    g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
    this.obloki = new THREE.Mesh(g, materialOblokow(szum)); this.obloki.name = 'PierscienieObloki';
    this.obloki.frustumCulled = false; this.obloki.renderOrder = 2; this.obloki.layers.set(0);
    this.grupa.add(this.obloki);
  }

  /** Zdarzenie rdzenia w SCENIE: x, y, z — uderzenie, cx, cy, cz — środek bryły, r, normalna, predkosc, rodzaj; `typ` — rodzaj skały. */
  dodaj(z, X, Y) {
    const cale = z.rodzaj === 'rozbicie', R = () => los() * 2 - 1, sila = Math.min(1, z.predkosc / 900);
    const ile = cale ? Math.min(26, 7 + Math.round(z.r / 9)) : 3, x0 = X + (cale ? z.cx : z.x), y0 = Y + (cale ? z.cy : z.y), z0 = cale ? z.cz : z.z;
    for (let q = 0; q < ile; q++) {
      const i = this.n; this.n = (this.n + 1) % ODLAMKOW;
      let a = R(), b = R(), c = R(); const l = Math.sqrt(a * a + b * b + c * c) || 1; a /= l; b /= l; c /= l;
      const s = cale ? z.r * 0.62 * los() : 0, v = (cale ? 9 + 0.32 * z.r : 14) * (0.35 + los()) * (0.7 + 1.6 * sila);
      this.p[i * 3] = x0 + a * s; this.p[i * 3 + 1] = y0 + b * s; this.p[i * 3 + 2] = z0 + c * s;
      this.v[i * 3] = a * v + z.nx * v * 0.7; this.v[i * 3 + 1] = b * v + z.ny * v * 0.7; this.v[i * 3 + 2] = c * v + z.nz * v * 0.7;
      // odłamki razem mają podobną objętość co bryła
      this.r[i] = cale ? z.r * (0.62 / Math.cbrt(ile * 0.35)) * (0.35 + 0.9 * los()) : Math.max(0.8, z.r * 0.05 * (0.5 + los()));
      this.wiek[i] = 0; this.zycie[i] = 9 + 10 * los();
      const o = i * F, S = this.st, u1 = los(), u2 = los() * 6.2832, u3 = los() * 6.2832;
      S[o + 4] = Math.sqrt(1 - u1) * Math.sin(u2); S[o + 5] = Math.sqrt(1 - u1) * Math.cos(u2); S[o + 6] = Math.sqrt(u1) * Math.sin(u3); S[o + 7] = Math.sqrt(u1) * Math.cos(u3);
      S[o + 8] = b; S[o + 9] = c; S[o + 10] = a; S[o + 11] = (0.4 + 1.4 * los()) * Math.min(1, 12 / this.r[i]);
      S[o + 12] = Math.floor(los() * 44); S[o + 13] = 5; S[o + 14] = los(); S[o + 15] = 0; S[o + 16] = 0.7 + 0.5 * los(); S[o + 17] = 0.7 + 0.5 * los(); S[o + 18] = 0.7 + 0.5 * los(); S[o + 19] = 0.9;
    }
    for (let q = 0; q < (cale ? 3 : 1); q++) {
      const i = this.on; this.on = (this.on + 1) % OBLOKOW;
      this.op[i * 3] = x0 + R() * z.r * 0.4; this.op[i * 3 + 1] = y0 + R() * z.r * 0.4; this.op[i * 3 + 2] = z0 + R() * z.r * 0.4;
      const v = 5 + 0.12 * z.r; this.ov[i * 3] = (R() + z.nx) * v; this.ov[i * 3 + 1] = (R() + z.ny) * v; this.ov[i * 3 + 2] = (R() + z.nz) * v;
      this.od[i * 4] = cale ? z.r * 1.15 : 6 + z.r * 0.12; this.od[i * 4 + 1] = los() * 6.28; this.od[i * 4 + 2] = los(); this.od[i * 4 + 3] = cale ? 5 + 3 * los() : 1.6;
      this.ow[i] = 0;
    }
  }

  wyczysc() { this.wiek.fill(1e9); this.ow.fill(1e9); }

  klatka(oko, ogn, dt) {
    const { b, p, v, r, wiek, zycie, st } = this;
    b.begin(); this.zywe = 0;
    this.grupa.position.set(oko.x, oko.y, oko.z); this.oko.set(0, 0, 0);
    for (let i = 0; i < ODLAMKOW; i++) {
      if (wiek[i] >= zycie[i]) continue;
      wiek[i] += dt; this.zywe++;
      const j = i * 3; p[j] += v[j] * dt; p[j + 1] += v[j + 1] * dt; p[j + 2] += v[j + 2] * dt;
      const x = p[j] - oko.x, y = p[j + 1] - oko.y, z = p[j + 2] - oko.z, k = Math.min(1, (zycie[i] - wiek[i]) / 3), a = r[i] * Math.max(0, k), d = Math.sqrt(x * x + y * y + z * z);
      const px = a * ogn / Math.max(d, 1);
      if (px < 0.4 || d > ZASIEG) continue;
      const lod = pickRockLod(px), o = b.slot(lod);
      if (o < 0) continue;
      const B = b.lods[lod].data, s = i * F;
      B[o] = x; B[o + 1] = y; B[o + 2] = z; B[o + 3] = a;
      for (let q = 4; q < F; q++) B[o + q] = st[s + q];
    }
    b.commit();
    const T = this.buf.array; let n = 0;
    for (let i = 0; i < OBLOKOW; i++) {
      const Z = this.od[i * 4 + 3];
      if (this.ow[i] >= Z) continue;
      this.ow[i] += dt;
      const t = Math.min(1, this.ow[i] / Z), j = i * 3, o = n++ * 8;
      for (let q = 0; q < 3; q++) { this.op[j + q] += this.ov[j + q] * dt * (1 - 0.7 * t); T[o + q] = this.op[j + q] - (q === 0 ? oko.x : q === 1 ? oko.y : oko.z); }
      T[o + 3] = this.od[i * 4] * (0.55 + 1.9 * Math.sqrt(t)); T[o + 4] = Math.min(1, this.ow[i] / 0.12) * (1 - t) * (1 - t); T[o + 5] = this.od[i * 4 + 1] + 0.1 * this.ow[i]; T[o + 6] = this.od[i * 4 + 2]; T[o + 7] = 0;
    }
    this.obloki.geometry.instanceCount = n; this.obloki.visible = n > 0;
    if (n) this.buf.needsUpdate = true;
    this.grupa.visible = n > 0 || this.zywe > 0;
    this.grupa.updateMatrixWorld();
  }
  siatki() { return [...this.b.lods.map((l) => l.mesh), this.obloki]; }
}
