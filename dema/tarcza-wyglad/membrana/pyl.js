// dema/tarcza-wyglad/membrana/pyl.js — PYŁ W LOCIE: trafienie wyrzuca ziarna z błony; lecą nad polem w stronę lotu pocisku, opadają na
// membranę i spełzają na najbliższą linię węzłową (dwa kroki Newtona po polu drgań S), gdzie drżą i gasną. Bez stanu: wszystko
// z wieku uderzenia i hasza numeru ziarna — zero buforów na okręt.
import * as THREE from 'three/webgpu';
import { Fn, If, cameraProjectionMatrix, cos, cross, dot, exp, float, instanceIndex, int, length, max, min, mix, modelViewMatrix, normalize, positionGeometry,
  saturate, sin, smoothstep, varyingProperty, vec2, vec3, vec4, texture } from 'three/tsl';
import { materialSwiatla } from '../pole.js';
import { SLOTY, SLOWA, UDERZENIA, SLOWA_U } from './stan.js';

export const ZIAREN = 160;

export function utworzPyl({ K, graf }) {
  const { U, V, M, klocki } = graf, { zf, z2, z3, z4, hasz43, pole, szum, sciana } = klocki;
  // promień ścieśniony pola (26 × 156, z pasem) — rzut ziarna na powierzchnię
  const h = new Uint16Array(6 * M * M); for (let i = 0; i < h.length; i++) h[i] = THREE.DataUtils.toHalfFloat(K.r[i]);
  const texR = new THREE.DataTexture(h, M, 6 * M, THREE.RedFormat, THREE.HalfFloatType);
  texR.minFilter = texR.magFilter = THREE.LinearFilter; texR.generateMipmaps = false; texR.needsUpdate = true; texR.name = 'membrana promień';
  const c = vec3(K.c[0], K.c[1], K.c[2]), e = vec3(K.e[0], K.e[1], K.e[2]);
  const naPole = (p) => { const d = z3(normalize(p.sub(c).div(e))), R = zf(texture(texR, sciana(d), int(0)).r); return z3(c.add(d.mul(R).mul(e))); };

  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = 0;
  const m = materialSwiatla('membrana: pył w locie');
  const vR = varyingProperty('vec2', 'pylR'), vB = varyingProperty('vec3', 'pylB');
  m.vertexNode = Fn(() => {
    const wy = vec4(2, 2, 2, 1).toVar(), nr = int(instanceIndex), ui = int(nr.div(ZIAREN)).toVar(), k = zf(float(nr.sub(ui.mul(ZIAREN))));
    const o = int(ui.mul(SLOWA_U).add(SLOTY * SLOWA)).toVar(), a = z4(V.element(o)), b = z4(V.element(o.add(1))), kd = z4(V.element(o.add(2)));
    const h1 = hasz43(z3(vec3(k.add(0.37), b.z.mul(431.7), 3.1))), h2 = hasz43(z3(vec3(k.add(11.9), b.z.mul(173.3), 8.7)));
    const klasa = zf(kd.w), zyc = zf(mix(float(0.35), float(1.0), h1.w).mul(klasa.mul(0.42).add(0.55))), t = zf(b.w.div(zyc)), ile = zf(klasa.mul(56).add(40));
    vB.assign(vec3(0)); vR.assign(vec2(0));
    If(t.lessThan(1).and(k.lessThan(ile)).and(b.x.greaterThan(-0.5)), () => {
      const n = z3(normalize(a.xyz.sub(c).div(e.mul(e)))), s1 = z3(normalize(cross(n, vec3(0.31, 0.52, 0.79)))), s2 = z3(cross(n, s1));
      // rozrzut: wachlarz z przewagą kierunku lotu pocisku, prędkości skupione przy zerze
      const kat = h1.x.mul(6.2832), zas = zf(h1.y.mul(h1.y).mul(0.9).add(0.1).mul(klasa.mul(klasa).mul(62).add(klasa.mul(88)).add(46)));
      const kier = z3(s1.mul(cos(kat)).add(s2.mul(sin(kat))).add(kd.xyz.sub(n.mul(dot(kd.xyz, n))).mul(0.85)));
      const lot = zf(float(1).sub(exp(t.mul(-5.5)))), wys = zf(h2.x.mul(klasa.mul(15).add(9)).mul(saturate(t.mul(2.6)).mul(saturate(t.mul(2.6)).oneMinus()).mul(4)));
      const p = naPole(a.xyz.add(kier.mul(zas.mul(lot)))), osiada = zf(smoothstep(0.22, 0.62, t));
      const nz = zf(szum(p.div(560)).r);
      for (let i = 0; i < 2; i++) { const P = pole(p, nz), gg = zf(dot(P.G, P.G)); const kr = z3(P.G.mul(P.S.div(max(gg, 1e-7)))); p.subAssign(kr.mul(min(float(26).div(max(length(kr), 1e-3)), 1)).mul(osiada).mul(0.85)); }
      const drz = z3(h2.yzw.sub(0.5).mul(sin(U.czas.mul(h1.z.mul(50).add(40)).add(k)).mul(2.4)));
      const q = z3(naPole(p).add(n.mul(wys.add(1.2))).add(drz.mul(osiada)));
      const vq = z4(modelViewMatrix.mul(vec4(q, 1))), jpx = zf(max(vq.z.negate(), 1).mul(U.px)), chce = zf(mix(float(0.6), float(1.5), h2.w.mul(h2.w)).mul(klasa.mul(0.25).add(0.8)));
      const r = zf(max(chce, jpx.mul(0.95))), slad = zf(chce.div(r)); vq.xy.addAssign(positionGeometry.xy.mul(r));
      const zar = zf(exp(t.mul(-4.5)));
      const bz = z3(mix(mix(U.barwa, vec3(0.86, 0.95, 1), 0.5), vec3(1.0, 0.34, 0.16), U.czerw));
      vB.assign(mix(bz, vec3(1.0, 0.72, 0.42), zar).mul(smoothstep(0.55, 1, t).oneMinus()).mul(zar.mul(13).add(3.2)).mul(slad).mul(h2.y.mul(1.2).add(0.4)));
      vR.assign(positionGeometry.xy);
      wy.assign(cameraProjectionMatrix.mul(vq));
    });
    return wy;
  })();
  m.fragmentNode = Fn(() => { const r2 = dot(vR, vR); return vec4(min(vB.mul(saturate(r2.oneMinus()).pow(1.5)), 40), 0); })();
  const siatka = new THREE.Mesh(g, m); siatka.name = 'membrana: pył'; siatka.renderOrder = 3;
  return { siatka, ustaw(n) { g.instanceCount = n * ZIAREN; siatka.visible = n > 0; } };
}
