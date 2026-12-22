// PŁYNNE SZKŁO — powłoka cieczy: kafle siatki pola wypchnięte wysokością z symulacji, szkło z `optyka.js`; pod nią kaustyki —
// ten sam kafel wsunięty W kadłub i rysowany z odwróconym testem głębi (tylko tam, gdzie zasłania go pancerz), mnożący
// obraz pancerza skupionym światłem z krzywizny powierzchni.
import * as THREE from 'three/webgpu';
import { Fn, If, Loop, abs, clamp, dot, exp, float, fwidth, instanceIndex, instancedArray, int, length, max, min, mix, normalize, smoothstep, sqrt, texture, texture3D,
  uniform, uniformArray, varyingProperty, vec2, vec3, vec4, vertexIndex } from 'three/tsl';
import { fxNoise } from '../../../src/3d/fx/noise.js';
import { BOK_W } from './siatka.js';
import { z3, z4, zf } from './symulacja.js';
import { materialSzkla } from './optyka.js';

function geometriaKafla() {
  const g = new THREE.InstancedBufferGeometry(), ix = [], n = BOK_W;
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * n * 3), 3));
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i, b = a + 1, c = a + n, d = c + 1; ix.push(a, b, d, a, d, c); }
  g.setIndex(ix); g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
  return g;
}

export class PowlokaSzkla {
  constructor(sym, O, K) {
    const G = sym.G, NW = BOK_W * BOK_W;
    const WP = instancedArray(G.wP, 'vec4'), WN = instancedArray(G.wN, 'vec4');
    const TA = texture(sym.texA, vec2(0)), TB = texture(sym.texB, vec2(0)), SZ3 = texture3D(fxNoise.noise3D(), vec3(0));
    const U = this.U = { vis: uniform(0), pokaz: uniform(0), pek: sym.U.pek, slabe: O.U.slabe, czas: O.U.czas, wsun: uniform(K.odstep * 2.2) };
    const wierzcholek = (kaustyka) => Fn(() => {
      const L = sym.lista.element(int(instanceIndex)), t = L.w.bitAnd(int(65535)).toVar(), o = t.mul(NW).add(int(vertexIndex)).toVar();
      const a = z4(WP.element(o)), b = z4(WN.element(o)), uv = vec2(a.w, b.w);
      const h = zf(TA.sample(uv).level(0).x);
      const P = z3(a.xyz.add(b.xyz.mul(kaustyka ? U.wsun.negate() : h)));
      varyingProperty('vec3', 'vSzP').assign(kaustyka ? a.xyz : P);
      varyingProperty('vec3', 'vSzN').assign(b.xyz);
      varyingProperty('vec2', 'vSzUv').assign(uv);
      return P;
    })();
    const vP = varyingProperty('vec3', 'vSzP'), vN = varyingProperty('vec3', 'vSzN'), vUv = varyingProperty('vec2', 'vSzUv');

    /** Ile widać całej powłoki w punkcie: tryb TARCZE, rozruch, słabe pole; przy pęknięciu pas przed i za czołem. */
    const widac = (P) => {
      const d = length(P.sub(U.pek.xyz)).sub(U.pek.w), pas = exp(d.div(d.greaterThan(0).select(float(210), float(420))).pow2().negate());
      return U.pek.w.greaterThanEqual(0).select(max(U.vis.mul(smoothstep(-300.0, 0.0, d)), pas), U.vis);
    };

    const szklo = Fn(() => {
      const P = z3(vP), N = z3(normalize(vN)), A = z4(TA.sample(vUv).level(0)), B = z4(TB.sample(vUv).level(0)), V = z3(normalize(O.U.kam.sub(P)));
      const fwF = zf(fwidth(A.w)), pix = zf(length(fwidth(P)));
      const vis = zf(widac(P)), lok = zf(smoothstep(0.02, 0.30, A.z)), sl = zf(length(B.xyz));
      const kr = zf(smoothstep(0.0, max(fwF.mul(1.6), 0.03), A.w).mul(max(vis, lok)));
      // drobne zmarszczki tam, gdzie ciecz jest wzburzona; znikają, gdy są mniejsze od piksela
      const wzb = zf(clamp(sl.mul(1.7).add(A.y.mul(0.35)), 0.0, 1.0).mul(lok)), t = O.U.czas;
      const d1 = z4(SZ3.sample(P.mul(1 / 88).add(vec3(t.mul(0.35), t.mul(-0.22), t.mul(0.18)))).level(0)), d2 = z4(SZ3.sample(P.mul(1 / 61).add(vec3(0.37, t.mul(0.31), t.mul(-0.27)))).level(0));
      const drob = z3(vec3(d1.y, d2.y, d1.x).sub(vec3(d2.x, d1.x, d2.y).mul(0.5).add(0.25)).mul(wzb.mul(0.85).add(vis.mul(0.05).add(U.slabe.mul(vis).mul(0.3)))).mul(smoothstep(3.0, 9.0, pix).oneMinus()));
      const n = z3(normalize(N.sub(B.xyz.mul(float(1.25).div(sl.mul(0.45).add(1)))).add(drob)));
      const h = A.x, grub = zf(clamp(h.mul(0.11).add(0.5), 0.12, 4.0).mul(max(lok.mul(smoothstep(0.02, 0.2, sl)), vis.mul(0.32))));
      const relief = zf(clamp(max(smoothstep(0.03, 0.42, sl).mul(lok), vis.mul(0.8)), 0.0, 1.0));
      const nv = clamp(dot(N, V), 0.0, 1.0), rab = nv.oneMinus();
      // własne światło: grzbiety prześwitują barwą pola, brzeg sylwetki zbiera światło całej warstwy
      // (tylko wysokie grzbiety i łatami — barwa na każdej wypukłości robiła z fal kłębowisko)
      const grzb = smoothstep(0.10, 1.0, B.w.mul(-3.2)).mul(smoothstep(1.0, 17.0, h)).mul(clamp(d2.x.mul(2.6).sub(0.55), 0.15, 1.2)).mul(smoothstep(0.35, 1.0, A.w));
      const brzeg = rab.mul(rab).mul(rab).mul(vis).mul(d1.x.mul(1.3).add(0.10));
      const cz = z3(O.barwaWl());
      const wl = cz.mul(grzb.mul(lok.mul(0.46).add(vis.mul(0.30))).add(brzeg.mul(0.50)).add(vis.mul(0.010)));
      // skorupa: chłodniejsze, ciemne płaty na żarze, jak na szkle wyjętym z pieca
      const plamy = d1.x.mul(1.1).add(d2.y.mul(0.9)).sub(0.32);
      const T = zf(max(A.y.mul(clamp(plamy, 0.38, 1.05)).add(U.slabe.mul(vis).mul(clamp(h.mul(0.018).add(d2.x.mul(0.5)).sub(0.12), 0.0, 0.5))), 0.0));
      return O.szklo({ P, n, nOdn: N, V, grub, T, kr, sila: float(36), relief, wl });
    });
    const m = materialSzkla('szkło: powłoka');
    m.positionNode = wierzcholek(false); m.fragmentNode = szklo();
    this.geo = geometriaKafla();
    this.siatka = new THREE.Mesh(this.geo, m); this.siatka.name = 'szkło: powłoka'; this.siatka.renderOrder = 2;

    const SA = uniformArray(O.swA, 'vec4').setName('szkloSwA'), SB = uniformArray(O.swB, 'vec4').setName('szkloSwB');
    const kaustyka = Fn(() => {
      const P = z3(vP), N = z3(normalize(vN)), A = z4(TA.sample(vUv).level(0));
      // światło skupia się dopiero na pancerzu, więc plama jest miękka: średnia krzywizny z czterech miejsc obok
      const tx = 1.7 / sym.G.atlas.W, ty = 1.7 / sym.G.atlas.H, B = z4(TB.sample(vUv.add(vec2(tx, ty))).level(0).add(TB.sample(vUv.add(vec2(-tx, ty))).level(0)).add(TB.sample(vUv.add(vec2(tx, -ty))).level(0)).add(TB.sample(vUv.add(vec2(-tx, -ty))).level(0)).mul(0.25));
      const vis = zf(widac(P)), lok = zf(smoothstep(0.02, 0.25, A.z)), pix = zf(length(fwidth(P)));
      const d1 = z4(SZ3.sample(P.mul(1 / 120).add(O.U.czas.mul(0.09))).level(0)), rys = abs(d1.x.sub(0.5).add(d1.y.sub(0.5).mul(0.7)));
      const zyl = exp(rys.mul(rys).mul(-420)).mul(smoothstep(4.0, 12.0, pix).oneMinus()).mul(clamp(length(B.xyz).mul(2.2), 0.0, 1.0));
      const og = zf(max(B.w.negate(), 0.0).mul(15)), I = zf(og.mul(og).div(og.add(0.55)).mul(1.5).add(zyl.mul(1.6)).min(3.2));
      const c = z3(vec3(1.0, 0.95, 0.88).mul(clamp(dot(N, O.U.slonce), 0.0, 1.0).mul(0.32)).add(O.barwaWl().mul(0.45)));
      c.addAssign(O.zar(min(A.y, 1.4)).mul(0.16));
      Loop({ start: int(0), end: O.U.nSw, type: 'int', condition: '<', name: 'sk' }, ({ sk }) => {
        const a = z4(SA.element(sk)), b = z3(SB.element(sk).xyz), d = z3(a.xyz.sub(P)), r2 = dot(d, d).div(a.w.mul(a.w)), o = max(float(1).sub(r2), 0.0);
        c.addAssign(b.mul(o.mul(o)).mul(0.5));
      });
      return vec4(clamp(c.mul(I).mul(max(lok, vis.mul(0.8))).mul(smoothstep(0.0, 0.2, A.w)), vec3(0), vec3(12)), 0);
    });
    const mk = materialSzkla('szkło: kaustyki');
    mk.blendSrc = THREE.DstColorFactor; mk.blendDst = THREE.OneFactor; mk.depthFunc = THREE.GreaterDepth;
    mk.positionNode = wierzcholek(true); mk.fragmentNode = kaustyka();
    this.siatkaK = new THREE.Mesh(this.geo, mk); this.siatkaK.name = 'szkło: kaustyki'; this.siatkaK.renderOrder = 1;
  }
}
