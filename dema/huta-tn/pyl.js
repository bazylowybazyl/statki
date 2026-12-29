// HUTA TERRA NOVY — PYŁ RUDY: kłęby od uderzeń ziaren (zdarzenia symulacji), od kurtyny wysypu i przy wlocie pieca.
// Kłąb to płat zwrócony do kamery z szumem, który się rozchodzi i rzednie; ruch liczy strona (kilkaset kłębów).
import * as THREE from 'three/webgpu';
import { Fn, attribute, cameraProjectionMatrix, clamp, dot, float, fract, length, max, mix, modelViewMatrix, sin, smoothstep, varyingProperty, vec2, vec3, vec4, floor } from 'three/tsl';
import { NABRZEZE, SKALA, naNabrzeze } from './uklad.js';
import { ZDARZENIE } from './nabrzeze.js';

const ILE = 640, REK = 12;
export function utworzPyl(swiatlo, rudy) {
  const bufor = new THREE.InstancedInterleavedBuffer(new Float32Array(ILE * REK), REK), g = new THREE.InstancedBufferGeometry();
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('position', new THREE.BufferAttribute(Float32Array.of(-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0), 3));
  g.setAttribute('iP', new THREE.InterleavedBufferAttribute(bufor, 4, 0));     // środek, promień
  g.setAttribute('iC', new THREE.InterleavedBufferAttribute(bufor, 4, 4));     // barwa, krycie
  g.setAttribute('iR', new THREE.InterleavedBufferAttribute(bufor, 4, 8));     // obrót, ziarno szumu, wiek, 0
  g.instanceCount = 0;
  const m = new THREE.NodeMaterial();
  m.name = 'Huta TN / pył'; m.transparent = true; m.depthWrite = false; m.fog = false; m.lights = false; m.toneMapped = false; m.forceSinglePass = true;
  const vU = varyingProperty('vec2', 'vPtU'), vC = varyingProperty('vec4', 'vPtC'), vR = varyingProperty('vec2', 'vPtR');
  m.vertexNode = Fn(() => {
    const p = attribute('iP', 'vec4'), c = attribute('iC', 'vec4'), r = attribute('iR', 'vec4'), q = attribute('position', 'vec3').xy;
    const mv = modelViewMatrix.mul(vec4(p.xyz, 1)).toVar();
    mv.xy.addAssign(q.mul(p.w));
    mv.z.addAssign(p.w.mul(0.45));                                              // płat przed bryłą kłębu, nie w jej środku
    const s = swiatlo.slonce(p.xyz, vec3(0, 0, 1)), l = swiatlo.oprawy(p.xyz, vec3(0, 0, 1));
    vU.assign(q); vR.assign(r.xy);
    vC.assign(vec4(c.rgb.mul(vec3(1, 0.94, 0.86).mul(s.mul(0.72)).add(swiatlo.niebo(vec3(0, 0, 1)).mul(1.6)).add(l.mul(0.55))), c.a));
    return cameraProjectionMatrix.mul(mv);
  })();
  const szum = (p) => {
    const i = floor(p).toVar(), f = fract(p).toVar(), h = (o) => fract(sin(dot(i.add(o), vec2(127.1, 311.7))).mul(43758.5453));
    const w = f.mul(f).mul(float(3).sub(f.mul(2)));
    return mix(mix(h(vec2(0, 0)), h(vec2(1, 0)), w.x), mix(h(vec2(0, 1)), h(vec2(1, 1)), w.x), w.y);
  };
  m.fragmentNode = Fn(() => {
    const c = vR.x.cos(), s = vR.x.sin(), u = vec2(vU.x.mul(c).sub(vU.y.mul(s)), vU.x.mul(s).add(vU.y.mul(c))).toVar();
    const n = szum(u.mul(1.7).add(vR.y)).mul(0.6).add(szum(u.mul(4.1).sub(vR.y)).mul(0.4)).toVar();
    const d = length(vU), a = float(1).sub(smoothstep(0.15, 1, d.add(n.mul(0.55).sub(0.2)))).mul(n.mul(0.9).add(0.35));
    return vec4(max(vC.rgb, vec3(0)).mul(n.mul(0.5).add(0.72)), clamp(a.mul(vC.a), 0, 1));
  })();
  const mesh = new THREE.Mesh(g, m);
  mesh.name = 'Huta TN / pył'; mesh.frustumCulled = false; mesh.renderOrder = 20;
  const K = Array.from({ length: ILE }, () => ({ t: 1, T: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: 1, dr: 0, a: 0, c: null, o: 0, w: 0, n: 0 }));
  let kolej = 0, ziarno = 91;
  const los = () => ((ziarno = Math.imul(ziarno, 1664525) + 1013904223 | 0) >>> 0) / 4294967296;
  const p3 = [0, 0, 0];
  function klab(nr, x, v, z, r, a, T, vv = 0, vz = 1.5) {
    const k = K[kolej]; kolej = (kolej + 1) % ILE;
    naNabrzeze(nr, x, v, z, p3); const s = nr ? 1 : -1;
    k.t = 0; k.T = T * (0.8 + los() * 0.5); k.x = p3[0]; k.y = p3[1]; k.z = p3[2];
    k.vx = (los() - 0.5) * 3; k.vy = s * vv + (los() - 0.5) * 3; k.vz = vz * (0.5 + los()); k.r = r * (0.7 + los() * 0.6); k.dr = r * 0.55; k.a = a; k.c = rudy[nr].dustColor;
    k.o = los() * 6.28; k.w = (los() - 0.5) * 0.35; k.n = los() * 90;
  }
  return {
    mesh,
    /** Zdarzenia stanowiska: uderzenia ziaren o kopiec, zasuwy, wlot pieca. */
    zdarzenia(nr, zd, n) {
      const sila = rudy[nr].dust;
      for (let i = 0; i < n; i++) {
        const o = i * 5, rodz = zd[o + 4], s = zd[o + 3];
        if (rodz === ZDARZENIE.uderzenie) { if (los() < 0.045 * (0.5 + s)) klab(nr, zd[o] * SKALA, zd[o + 2] * SKALA, zd[o + 1] * SKALA + 0.6, 2.6 + 3 * s, 0.2 * sila + 0.05, 1.9, 1.5, 1.8); }
        else if (rodz === ZDARZENIE.piec && los() < 0.16) klab(nr, zd[o] * SKALA + 2, zd[o + 2] * SKALA + (los() - 0.5) * 12, zd[o + 1] * SKALA, 2.8, 0.13, 1.6, 0, 2.4);
      }
    },
    /** Kurtyna wysypu: `ile` — ziaren w skrzyniach pary, które się sypią (0…1). */
    wysyp(nr, x, ile, dt) {
      if (los() < ile * dt * 44) klab(nr, x + (los() - 0.5) * 58, NABRZEZE.os + 13 + los() * 8, NABRZEZE.wysyp - 11 - los() * 13, 4.2, 0.2 * rudy[nr].dust + 0.07, 2.2, 3, 0.8);
    },
    krok(dt) {
      let n = 0; const d = bufor.array;
      for (const k of K) {
        if (k.t >= k.T) continue;
        k.t += dt; const u = k.t / k.T; if (u >= 1) continue;
        const h = Math.exp(-1.1 * dt); k.vx *= h; k.vy *= h; k.vz *= h;
        k.x += k.vx * dt; k.y += k.vy * dt; k.z += k.vz * dt; k.o += k.w * dt;
        const o = n++ * REK, w = Math.min(1, u * 5) * (1 - u) * (1 - u);
        d[o] = k.x; d[o + 1] = k.y; d[o + 2] = k.z; d[o + 3] = k.r + k.dr * Math.sqrt(u) * 1.6;
        d[o + 4] = k.c[0]; d[o + 5] = k.c[1]; d[o + 6] = k.c[2]; d[o + 7] = k.a * w * 1.6; d[o + 8] = k.o; d[o + 9] = k.n; d[o + 10] = u; d[o + 11] = 0;
      }
      g.instanceCount = n; if (n) bufor.needsUpdate = true;
      return n;
    }
  };
}
