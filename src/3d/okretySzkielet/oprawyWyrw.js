// Dwie partie na całą flotę. Oprawy mają głębię, łuki i odpryski to krótkie
// odcinki w przestrzeni, poszerzane w płaszczyźnie obrazu. Obie czytają głębię gry.
import * as THREE from 'three/webgpu';
import { Fn, abs, cameraProjectionMatrix, clamp, cross, float, instancedBufferAttribute, length, varyingProperty,
  max, mix, modelViewMatrix, normalize, positionGeometry, screenSize, select, smoothstep, vec2, vec3, vec4 } from 'three/tsl';
import { zbierzZakres } from '../zakresyWysylki.js';
import { blendAddytywnePremul } from '../tsl/mieszanie.js';
import { widokWAtmosferze } from './atmosfera.js';
import { WYRWY } from './swiatloWyrw.js';
import { LIMIT_MODULOW, LUKI_MODULU, ODCINKI_LUKU } from './modulyOkretu.js';

const STRIDE = 8;
const ODCINKI = 6, ISKRY = 7;

function oprawa(buf) {
  // Profil wzdłuż belki. Pierścienie obejmują klosz z obu stron.
  const profil = [[0,-1.45],[0.83,-1.45],[1.08,-1.24],[1.08,-0.96],[0.9,-0.89],
    [1,0],[0.9,0.89],[1.08,0.96],[1.08,1.24],[0.83,1.45],[0,1.45]];
  const geo = new THREE.LatheGeometry(profil.map(([x, y]) => new THREE.Vector2(x, y)), 10);
  const a = instancedBufferAttribute(buf, 'vec4', STRIDE, 0); // środek, promień
  const b = instancedBufferAttribute(buf, 'vec4', STRIDE, 4); // oś, moc
  const m = new THREE.MeshBasicNodeMaterial({ fog: false });
  m.name = 'wyrwy / lampy alarmowe';
  const swiatlo = varyingProperty('vec3', 'vAlarm');
  m.positionNode = Fn(() => {
    const os = b.xyz.toVar(), g = positionGeometry;
    const up = select(abs(os.z).lessThan(0.95), vec3(0, 0, 1), vec3(0, 1, 0));
    const u = normalize(cross(os, up)).toVar(), v = cross(u, os);
    const p = modelViewMatrix.mul(vec4(a.xyz, 1)).toVar();
    const px = abs(p.z).mul(2).div(max(1, screenSize.y.mul(cameraProjectionMatrix.element(1).y)));
    // Przynajmniej dwa piksele klosza w kadrze bitwy, bez rozrostu w oddali.
    const r = max(a.w, clamp(px.mul(1.18), 0, 9.5)).toVar();
    const klosz = smoothstep(0.89, 0.96, abs(g.y)).oneMinus();
    const blask = klosz.mul(float(1).sub(abs(g.y).mul(0.55)));
    swiatlo.assign(vec3(16, 0.18, 0.075).mul(blask).add(vec3(0.12, 0.009, 0.004).mul(klosz.oneMinus())).mul(b.w));
    return a.xyz.add(u.mul(g.x).add(os.mul(g.y)).add(v.mul(g.z)).mul(r));
  })();
  m.colorNode = vec4(swiatlo, 1);
  return siatka(geo, widokWAtmosferze(m));
}

function wyladowanie(buf) {
  const geo = new THREE.PlaneGeometry(1, 2);
  const a = instancedBufferAttribute(buf, 'vec4', STRIDE, 0); // od, półszerokość w px
  const b = instancedBufferAttribute(buf, 'vec4', STRIDE, 4); // do, moc (+ łuk, − iskra)
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false,
    side: THREE.DoubleSide, forceSinglePass: true });
  m.name = 'wyrwy / łuki i iskry';
  blendAddytywnePremul(m);
  const uv = varyingProperty('vec3', 'vKabel');
  m.vertexNode = Fn(() => {
    const p = cameraProjectionMatrix.mul(modelViewMatrix.mul(vec4(a.xyz, 1))).toVar();
    const q = cameraProjectionMatrix.mul(modelViewMatrix.mul(vec4(b.xyz, 1))).toVar();
    const d = q.xy.mul(p.w).sub(p.xy.mul(q.w)).mul(screenSize).toVar();
    const kier = d.div(max(0.0001, length(d))).toVar();
    const g = positionGeometry, k = mix(p, q, g.x.add(0.5)).toVar();
    const bok = vec2(kier.y.negate(), kier.x).mul(g.y);
    const delta = bok.add(kier.mul(g.x)).mul(abs(a.w).mul(2)).mul(k.w).div(max(screenSize, vec2(1)));
    uv.assign(vec3(g.y, b.w, a.w));
    return vec4(k.xy.add(delta), k.zw);
  })();
  m.fragmentNode = Fn(() => {
    const profil = clamp(float(1).sub(uv.x.mul(uv.x)), 0, 1);
    const kolor = select(uv.y.greaterThan(0), vec3(3.4, 6, 11), vec3(9, 3.2, 0.6));
    // Ujemna szerokość oznacza wyładowanie kondensatora z jasną osią.
    const fiolet = vec3(2.4, 0.22, 6).add(vec3(2.2, 1.75, 4).mul(profil.pow(12)));
    return vec4(select(uv.z.lessThan(0), fiolet, kolor).mul(abs(uv.y)).mul(profil.mul(profil)), 0);
  })();
  return siatka(geo, widokWAtmosferze(m, true));
}

function siatka(geo, m) {
  const g = new THREE.InstancedBufferGeometry();
  g.setIndex(geo.index);
  g.setAttribute('position', geo.getAttribute('position'));
  g.instanceCount = 0;
  const mesh = new THREE.Mesh(g, m);
  mesh.name = m.name;
  mesh.visible = false;
  mesh.frustumCulled = false;
  return mesh;
}

export class PartiaWyrw {
  constructor(lampy) {
    const n = lampy ? WYRWY.zrodla : WYRWY.zrodla * (ODCINKI + ISKRY) + LIMIT_MODULOW * LUKI_MODULU * ODCINKI_LUKU;
    this.buf = new THREE.InstancedInterleavedBuffer(new Float32Array(n * STRIDE), STRIDE);
    this.mesh = lampy ? oprawa(this.buf) : wyladowanie(this.buf);
    this.ile = 0;
    zbierzZakres(this.buf, 0, STRIDE);
  }

  // Siedem składowych pozy przechodzi razem, bez pakowania liczb na stercie.
  klosz(p, moc) {
    const k = this.ile++ * STRIDE, A = this.buf.array;
    A.set(p, k);
    A[k + 7] = moc;
  }

  wpis(x, y, z, r, u, v, w, moc) {
    const k = this.ile++ * STRIDE, A = this.buf.array;
    A[k] = x; A[k + 1] = y; A[k + 2] = z; A[k + 3] = r;
    A[k + 4] = u; A[k + 5] = v; A[k + 6] = w; A[k + 7] = moc;
  }

  // Wiek serii steruje łukiem i odpryskami. Przy pauzie kolejne klatki są identyczne.
  seria(a, b, D) {
    const wiek = D[0], faza = D[1], moc = D[2], blysk = D[3];
    const x = a[0], y = a[1], z = a[2];
    if (blysk > 0) {
      let px = x, py = y, pz = z;
      const dx = b[0] - x, dy = b[1] - y, dz = b[2] - z;
      const skala = 0.105 * Math.sqrt(dx * dx + dy * dy + dz * dz);
      for (let i = 1; i <= ODCINKI; i++) {
        const f = i / ODCINKI, r = i === ODCINKI ? 0 : skala;
        const k = faza + Math.floor(wiek * 38) * 5 + i * 2.67;
        const qx = x + dx * f + r * Math.cos(k), qy = y + dy * f + r * Math.sin(k), qz = z + dz * f + r * Math.sin(k * 1.7);
        this.wpis(px, py, pz, 1.15, qx, qy, qz, blysk);
        px = qx; py = qy; pz = qz;
      }
    }
    for (let i = 0; i < ISKRY; i++) {
      const t = wiek - (i % 3) * 0.057;
      if (t < 0 || t >= 0.22) continue;
      const k = faza + i * 2.4, v = 78 + 48 * Math.sin(k * 3);
      const dx = v * Math.cos(k), dy = v * Math.sin(k), dz = 58 + 76 * Math.sin(i * 5 + faza);
      const od = Math.max(0, t - 0.046);
      this.wpis(x + od * dx, y + od * dy, z + od * dz, 0.95, x + t * dx, y + t * dy, z + t * dz, -moc * (1 - t / 0.22));
    }
  }

  koniec(x, y, z) {
    const m = this.mesh;
    m.geometry.instanceCount = this.ile;
    m.visible = this.ile > 0;
    if (!m.visible) return;
    m.position.set(x, y, z);
    m.updateMatrixWorld();
    zbierzZakres(this.buf, 0, this.ile * STRIDE);
  }
}
