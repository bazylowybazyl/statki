// PŁYNNE SZKŁO — krople: tor ze wzoru (rzut z przyciąganiem do powierzchni), więc bez symulacji i bez stanu na GPU. Kropla
// odrywa się z ogonem, drga, a napięcie powierzchniowe wciąga ją z powrotem; chwilę lądowania zna CPU i wrzuca w nie
// małą zmarszczkę. Obraz: kwad z normalną bryły obrotowej (gładka w każdym zbliżeniu), szkło z `optyka.js`.
import * as THREE from 'three/webgpu';
import { Discard, Fn, abs, clamp, cross, dot, exp, float, instanceIndex, instancedArray, int, length, max, min, mix, normalize, positionGeometry, select, sin, smoothstep, sqrt,
  varyingProperty, vec3, vec4 } from 'three/tsl';
import { z3, z4, zf } from './symulacja.js';
import { materialSzkla } from './optyka.js';

export const MAKS_KROPEL = 1024, KROPLA_F = 16;

export class KropleSzkla {
  constructor(O) {
    this.dane = new Float32Array(MAKS_KROPEL * KROPLA_F); this.dane.fill(-1e6);
    this.bufor = instancedArray(this.dane, 'vec4');
    this.i = 0; this.koniec = -1; this.brudne = false; this.wydane = 0;
    const B = this.bufor, v = (t, n) => varyingProperty(t, n);
    const poz = Fn(() => {
      const i = int(instanceIndex).mul(4), a = z4(B.element(i)), b = z4(B.element(i.add(1))), c = z4(B.element(i.add(2))), d = z4(B.element(i.add(3)));
      const t = zf(O.U.czas.sub(a.w)), zyje = t.greaterThan(0).and(t.lessThan(b.w)), f = zf(clamp(t.div(max(b.w, 1e-3)), 0.0, 1.0));
      const P = z3(a.xyz.add(b.xyz.mul(t)).sub(c.xyz.mul(c.w.mul(0.5).mul(t).mul(t)))), pr = z3(b.xyz.sub(c.xyz.mul(c.w.mul(t))));
      const V = z3(normalize(O.U.kam.sub(P))), w = z3(pr.sub(V.mul(dot(pr, V)))), wl = zf(length(w)), ax = z3(select(wl.greaterThan(2), w.div(max(wl, 1e-3)), O.U.prawo)), ay = z3(cross(V, ax));
      const zerwane = d.w.greaterThan(0.5);
      const r0 = d.x.mul(smoothstep(0.0, 0.10, f)).mul(select(zerwane, smoothstep(0.25, 1.0, f).oneMinus(), smoothstep(0.90, 1.0, f).mul(0.7).oneMinus()));
      const e = zf(clamp(wl.div(420), 0.0, 1.5).mul(select(zerwane, float(1.3), float(0.75))).add(sin(t.mul(float(120).div(d.x.add(2))).add(d.z)).mul(exp(t.mul(-3.5))).mul(0.24)));
      const og = zf(exp(f.mul(select(zerwane, float(-1.6), float(-6.0)))).mul(select(zerwane, float(2.2), float(1.5))));
      const gl = max(dot(P.sub(O.U.kam), O.U.przod), 1.0), naPx = zf(O.U.pxK.div(gl)), rMin = float(0.85).div(naPx), r = zf(max(r0, rMin)), slab = zf(clamp(r0.div(r), 0.0, 1.0));
      const lb = zf(r.div(sqrt(max(e.add(1), 0.3)))), la = zf(r.mul(max(e.add(1), 0.5)).mul(og.mul(0.5).add(1))), q = positionGeometry.xy;
      const Pw = z3(P.add(ax.mul(q.x.mul(la).mul(1.12).sub(la.mul(og).mul(0.30)))).add(ay.mul(q.y.mul(lb).mul(1.12))));
      v('vec3', 'vKrP').assign(P); v('vec3', 'vKrX').assign(ax); v('vec3', 'vKrY').assign(ay);
      v('vec4', 'vKrQ').assign(vec4(q.mul(1.12), og, lb.mul(naPx)));
      v('vec4', 'vKrD').assign(vec4(d.y.mul(exp(t.mul(-2.4))), lb.div(la), r, slab.mul(slab)));
      return select(zyje, Pw, a.xyz.mul(0));
    });
    const frag = Fn(() => {
      const q = z4(v('vec4', 'vKrQ')), D = z4(v('vec4', 'vKrD')), P = z3(v('vec3', 'vKrP')), V = z3(normalize(O.U.kam.sub(P)));
      const x = zf(clamp(q.x, -1.0, 1.0)), ro = zf(sqrt(max(x.mul(x).oneMinus(), 0.0)).mul(mix(float(1), smoothstep(-1.15, 0.75, x), clamp(q.z.mul(0.8), 0.0, 1.0)))), yn = zf(abs(q.y).div(max(ro, 1e-3)));
      const kr = zf(clamp(yn.oneMinus().mul(ro).mul(q.w).add(0.35), 0.0, 1.0).mul(D.w).mul(smoothstep(0.94, 1.0, abs(q.x)).oneMinus()));
      Discard(kr.lessThan(0.01));
      const z = zf(sqrt(max(min(yn, 1.0).pow2().oneMinus(), 0.0)).mul(ro));
      const n = z3(normalize(v('vec3', 'vKrX').mul(x.mul(D.y)).add(v('vec3', 'vKrY').mul(q.y)).add(V.mul(z.add(0.04)))));
      // żar siedzi w środku kropli, skóra stygnie pierwsza — z boku widać szkło, nie żółtą plamkę
      const d0 = clamp(n.y.mul(0.35).add(n.x.mul(-0.25)).add(0.85), 0.3, 1.2);
      const cz = z3(O.barwaWl()), f = dot(n, V).oneMinus();
      return O.szklo({ P, n, nOdn: V, V, grub: float(1.5), T: D.x.mul(z.mul(d0).mul(0.85).add(0.22)), kr, sila: D.z.mul(1.5), relief: float(1), wl: cz.mul(f.mul(f).mul(0.45).add(0.05)), ostr: 0.004 });
    });
    const m = materialSzkla('szkło: krople', THREE.DoubleSide);
    m.positionNode = poz(); m.fragmentNode = frag();
    const g = this.geo = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
    this.siatka = new THREE.Mesh(g, m); this.siatka.name = 'szkło: krople'; this.siatka.renderOrder = 4;
  }

  /** Kropla: start t0 (może być w przyszłości), punkt, prędkość, normalna, przyciąganie G, życie T, promień, żar; zerwane — nie wraca, gaśnie. */
  dodaj(t0, x, y, z, vx, vy, vz, nx, ny, nz, G, T, r, zar, ziarno, zerwane = 0) {
    const D = this.dane, o = this.i * KROPLA_F;
    this.i = (this.i + 1) % MAKS_KROPEL;
    D[o] = x; D[o + 1] = y; D[o + 2] = z; D[o + 3] = t0; D[o + 4] = vx; D[o + 5] = vy; D[o + 6] = vz; D[o + 7] = T;
    D[o + 8] = nx; D[o + 9] = ny; D[o + 10] = nz; D[o + 11] = G; D[o + 12] = r; D[o + 13] = zar; D[o + 14] = ziarno; D[o + 15] = zerwane;
    this.koniec = Math.max(this.koniec, t0 + T); this.brudne = true; this.wydane++;
  }

  klatka(czas) {
    if (this.brudne) { this.bufor.value.needsUpdate = true; this.brudne = false; }
    const z = czas < this.koniec;
    this.geo.instanceCount = z ? MAKS_KROPEL : 0; this.siatka.visible = z;
    return z;
  }
  czysc() { this.dane.fill(-1e6); this.brudne = true; this.koniec = -1; this.wydane = 0; this.geo.instanceCount = 0; this.siatka.visible = false; }
}
