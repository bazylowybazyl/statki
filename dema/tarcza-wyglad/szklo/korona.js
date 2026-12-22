// PŁYNNE SZKŁO — korony rozbryzgu: zamknięta, cienka błona wyrzucona z brzegu leja, z palcami i wargą zgrubiałą od napięcia
// powierzchniowego. Bryła liczona w wierzchołku ze wzoru (kąt wokół osi × obwód przekroju), normalne z różnic, więc korona
// ma prawdziwą sylwetkę z boku. Wyższa z biegiem pocisku, niska pod prąd; liczba i długość palców z ziarna.
// STRUMIEŃ (typ 1, ta sama siatka): po zapadnięciu leja ciecz wystrzela ze środka gorącym słupkiem z kroplą na czubku.
// Kolejność rysowania: każda korona to DWIE instancje — ściana dalsza, potem bliższa (przezroczyste szkło bez sortowania).
import * as THREE from 'three/webgpu';
import { Discard, Fn, If, abs, clamp, cos, cross, dot, exp, float, floor, fract, instanceIndex, instancedArray, int, length, max, min, mix, normalize, positionGeometry, select, sin,
  smoothstep, sqrt, texture3D, varyingProperty, vec3, vec4 } from 'three/tsl';
import { fxNoise } from '../../../src/3d/fx/noise.js';
import { z3, z4, zf } from './symulacja.js';
import { materialSzkla } from './optyka.js';

export const MAKS_KORON = 48, KORONA_F = 16;
const NT = 144, NQ = 30;

function geometria() {
  const g = new THREE.InstancedBufferGeometry(), pos = [], ix = [];
  // przekrój zagęszczony przy wardze (q = 0,5)
  for (let q = 0; q <= NQ; q++) { const a = 2 * q / NQ - 1, b = Math.sign(a) * Math.pow(Math.abs(a), 1.85); for (let t = 0; t <= NT; t++) pos.push(t / NT, b * 0.5 + 0.5, 0); }
  for (let q = 0; q < NQ; q++) for (let t = 0; t < NT; t++) { const a = q * (NT + 1) + t, b = a + 1, c = a + NT + 1, d = c + 1; ix.push(a, b, d, a, d, c); }
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setIndex(ix);
  g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
  return g;
}

export class KoronySzkla {
  constructor(O) {
    this.dane = new Float32Array(MAKS_KORON * KORONA_F);
    this.bufor = instancedArray(this.dane, 'vec4');
    this.lista = Array.from({ length: MAKS_KORON }, () => ({ zyje: false, t: 0, T: 1, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 1, kx: 0, ky: 0, kz: 0, r: 1, H: 1, ziarno: 0, zar: 0, palce: 9, odl: 0, typ: 0 }));
    this.kolej = []; this.n = 0;
    const B = this.bufor, SZ3 = texture3D(fxNoise.noise3D(), vec3(0)), TAU = Math.PI * 2;
    const v = (t, n) => varyingProperty(t, n);
    const poz = Fn(() => {
      const i = int(instanceIndex).div(2).mul(4), c0 = z4(B.element(i)), c1 = z4(B.element(i.add(1))), c2 = z4(B.element(i.add(2))), c3 = z4(B.element(i.add(3)));
      const nz = z3(c1.xyz), e1 = z3(normalize(cross(select(abs(nz.z).lessThan(0.9), vec3(0, 0, 1), vec3(1, 0, 0)), nz))), e2 = z3(cross(nz, e1));
      const tau = c0.w, r = c1.w, H = c2.w, zi = c3.x, nf = c3.z, typ = c3.w.greaterThan(0.5);
      const Hj = zf(H.mul(sin(clamp(tau.mul(1.12), 0.0, 1.0).mul(Math.PI)).max(0.0).pow(0.8)));
      /** Strumień: szeroka stopka, słupek z przewężeniami, kula na czubku; oś odchylona z biegiem pocisku. */
      const strumien = (th, q0) => {
        const q = zf(q0.pow(0.62)), kula = zf(r.mul(0.125)), w = zf(clamp(kula.div(max(Hj, 1.0)), 0.02, 0.45)), dk = zf(q.sub(w.oneMinus()).div(w));
        const slup = r.mul(exp(q.mul(-13)).mul(0.42).add(sin(q.mul(15).sub(tau.mul(9)).add(zi)).mul(tau.mul(0.045).add(0.008))).add(mix(float(0.120), float(0.058), tau)).add(q.oneMinus().mul(0.035))).mul(smoothstep(0.90, 1.0, q).oneMinus());
        const rad = max(slup, kula.mul(sqrt(max(dk.mul(dk).oneMinus(), 0.0)))), krzywo = sin(q.mul(4.2).add(zi)).mul(q).mul(r).mul(0.07);
        return e1.mul(cos(th).mul(rad).add(krzywo)).add(e2.mul(sin(th).mul(rad))).add(nz.mul(Hj.mul(q).sub(r.mul(0.10)))).add(c2.xyz.mul(q.mul(q).mul(Hj).mul(0.30)));
      };
      const wst = zf(float(1).sub(exp(tau.mul(-8))).mul(smoothstep(0.40, 1.0, tau).oneMinus())), Rb0 = zf(r.mul(float(0.50).add(float(1).sub(exp(tau.mul(-6.5))).mul(0.72))));
      const cienko = zf(float(1).sub(tau.mul(0.55)));
      const ksztalt = (th, q) => {
        const a = zf(q.mul(2).sub(1)), s = zf(abs(a).oneMinus()), str = select(a.lessThan(0), float(1), float(-1));
        const u = z3(e1.mul(cos(th)).add(e2.mul(sin(th))));
        const a2 = zf(th.mul(2).add(zi)), a3 = zf(th.mul(3).add(zi.mul(2.3))), a5 = zf(th.mul(5).sub(zi.mul(1.7)));
        // skręt rozstawu palców; pochodna zostaje > 0,3 — inaczej palec zawija się na siebie i ma ścięty koniec
        const tw = zf(th.add(sin(a2).mul(0.16)).add(sin(a3).mul(0.07)).add(sin(a5).mul(0.024))), dtw = zf(cos(a2).mul(0.32).add(cos(a3).mul(0.21)).add(cos(a5).mul(0.12)).add(1));
        const ps = zf(tw.mul(nf)), nr = floor(ps.add(Math.PI).div(TAU)), los = zf(fract(sin(nr.sub(floor(nr.div(nf)).mul(nf)).mul(12.9898).add(zi.mul(4.1))).mul(43.7585)));
        const cc = cos(ps).mul(0.5).add(0.5), pal = zf(cc.mul(cc).mul(cc).mul(float(0.14).add(los.mul(los).mul(0.86))).mul(smoothstep(0.02, 0.35, tau).mul(1.1).add(0.25)));
        // podstawa też nierówna — z góry nigdy nie jest elipsą
        const Rb = zf(Rb0.mul(sin(a2.add(zi.mul(0.7))).mul(0.17).add(sin(a3.add(zi.mul(1.9))).mul(0.12)).add(sin(a5.add(1.3)).mul(0.055)).add(dot(u, c2.xyz).mul(0.14)).add(1)));
        const skos = float(1).add(dot(u, c2.xyz).mul(0.62)), fala = max(sin(th.mul(2).add(zi.mul(3.1))).mul(0.26).add(sin(th.mul(3).sub(zi.mul(1.3))).mul(0.16)).add(sin(th.mul(7).add(zi)).mul(0.07)).add(0.60), 0.10);
        const h = zf(H.mul(wst).mul(max(skos, 0.12)).mul(fala)), s2 = zf(smoothstep(0.42, 1.0, s));
        // s3 rośnie do samego końca — palec domyka się czubkiem, nie płaską ścianką
        const s3 = zf(clamp(s.sub(0.42).div(0.58), 0.0, 1.0).pow(1.9));
        const wys = h.mul(s.mul(s.mul(-0.16).add(1.0))).add(h.mul(pal).mul(s3)).sub(H.mul(0.03));
        const rho = zf(Rb.add(h.mul(s.mul(tau.mul(0.30).add(0.10)).add(s.mul(s).mul(tau.mul(0.45).add(0.12)).mul(pal.add(1))))).add(dot(u, c2.xyz).mul(H).mul(wst).mul(s).mul(0.22)));
        // grubość: stopka, cienka błona, warga z koralikiem na palcach, zaokrąglone zamknięcie u góry
        const st = zf(s.oneMinus()), w1 = s.sub(0.88).div(0.11), kap = clamp(s.sub(0.86).div(0.14), 0.0, 1.0);
        const gr = r.mul(0.030).mul(st.mul(st).mul(st).mul(4.2).add(cienko.mul(0.55)).add(exp(w1.mul(w1).negate()).mul(cc.mul(cc).mul(mix(float(2.2), float(1.0), clamp(pal, 0.0, 1.0))).add(0.85)))).mul(sqrt(max(kap.mul(kap).oneMinus(), 0.0)));
        // palec zwęża się ku końcowi: punkty zsuwają się ku jego osi
        const zs = sin(ps).div(nf.mul(dtw)).mul(-0.88).mul(s2).mul(smoothstep(0.03, 0.3, pal.add(tau.mul(0.2)))), th2 = th.add(zs), u2 = e1.mul(cos(th2)).add(e2.mul(sin(th2)));
        return u2.mul(rho.add(gr.mul(str))).add(nz.mul(wys));
      };
      const th = zf(positionGeometry.x.mul(TAU)), q = zf(positionGeometry.y), eT = 0.010, eQ = 0.012;
      const qa = zf(clamp(q.sub(eQ), 0.0, 1.0)), qb = zf(clamp(q.add(eQ), 0.0, 1.0)), p0 = vec3(0).toVar(), pT = vec3(0).toVar(), pA = vec3(0).toVar(), pB = vec3(0).toVar();
      const licz = (f) => { p0.assign(f(th, q)); pT.assign(f(th.add(eT), q)); pA.assign(f(th, qa)); pB.assign(f(th, qb)); };
      If(typ, () => licz(strumien)).Else(() => licz(ksztalt));
      const cr = z3(cross(pT.sub(p0), pB.sub(pA)));
      const P = z3(c0.xyz.add(p0));
      v('vec3', 'vKoP').assign(P);
      v('vec3', 'vKoN').assign(cr.div(max(length(cr), 1e-6)));
      v('vec3', 'vKoU').assign(e1.mul(cos(th)).add(e2.mul(sin(th))));
      v('vec4', 'vKoA').assign(vec4(select(typ, q.pow(0.62), abs(q.mul(2).sub(1)).oneMinus()), tau, c3.y, zi));
      v('float', 'vKoT').assign(c3.w);
      v('float', 'vKoD').assign(float(int(instanceIndex).bitAnd(int(1))));
      v('float', 'vKoR').assign(r);
      return P;
    });
    const frag = Fn(() => {
      const P = z3(v('vec3', 'vKoP')), n0 = z3(normalize(v('vec3', 'vKoN'))), u = z3(v('vec3', 'vKoU')), a = z4(v('vec4', 'vKoA')), V = z3(normalize(O.U.kam.sub(P)));
      const s = a.x, tau = a.y, r = v('float', 'vKoR'), jet = zf(v('float', 'vKoT'));
      const strona = dot(u, V);
      Discard(select(v('float', 'vKoD').greaterThan(0.5), strona.lessThanEqual(0.0), strona.greaterThan(0.0)));
      // szum rozciągnięty wzdłuż błony: żar i fałdy cieką w górę palców, zamiast leżeć w cętkach
      const q = vec3(u.xy.mul(0.62), u.z.mul(0.62).add(s.mul(0.55)).sub(tau.mul(0.10))), q2 = vec3(u.xy.mul(1.30), u.z.mul(1.30).add(s.mul(0.85)));
      const d1 = z4(SZ3.sample(q.add(a.w)).level(0)), d2 = z4(SZ3.sample(q2.add(a.w.mul(2.7))).level(0));
      const n = z3(normalize(n0.add(vec3(d1.x, d2.x, d1.y).sub(0.5).mul(mix(float(0.50), float(0.22), jet)))));
      const warga = zf(smoothstep(0.74, 0.96, s).mul(jet.oneMinus())), srodek = zf(warga.oneMinus());
      // błona ścienia się i rwie od środka; warga trzyma dłużej, ale na końcu też pęka na odcinki (nigdy cała obrączka)
      const prog = tau.mul(1.15).sub(0.22), caly = smoothstep(prog.sub(0.05), prog.add(0.07), d2.y.mul(0.8).add(d1.x.mul(0.45)).sub(0.14).add(warga.mul(0.50).mul(smoothstep(0.30, 0.72, tau).oneMinus())));
      const stopa = smoothstep(tau.mul(0.35).sub(0.02), tau.mul(0.75).add(0.12), s.add(d1.y.sub(0.5).mul(tau).mul(0.8)));
      const kr = zf(mix(stopa.mul(smoothstep(0.62, 0.92, tau).oneMinus()).mul(caly).mul(smoothstep(0.03, 0.15, tau)), smoothstep(0.0, 0.42, s).mul(smoothstep(0.80, 0.98, tau).oneMinus()), jet));
      const grub = zf(mix(mix(float(0.42), float(1.9), warga).add(smoothstep(0.0, 0.30, s).oneMinus().mul(0.9)), float(2.4), jet));
      const plamy = mix(clamp(d1.y.mul(1.5).sub(0.02), 0.28, 1.15), d1.y.mul(0.4).add(0.55), jet);
      const T = zf(a.z.mul(exp(tau.mul(mix(float(-2.4), float(-1.6), jet)))).mul(mix(s.mul(-0.80).add(1.05), s.mul(-0.35).add(0.95), jet)).mul(plamy));
      const f = clamp(dot(n, V), 0.0, 1.0).oneMinus(), cz = z3(O.barwaWl());
      const wl = cz.mul(f.mul(f).mul(0.34).add(warga.mul(0.13)).add(srodek.mul(0.02)));
      return O.szklo({ P, n, nOdn: V, V, grub, T, kr, sila: r.mul(0.10).add(warga.mul(r).mul(0.16)), relief: float(1), wl });
    });
    const m = materialSzkla('szkło: korona');
    m.positionNode = poz(); m.fragmentNode = frag();
    this.geo = geometria();
    this.siatka = new THREE.Mesh(this.geo, m); this.siatka.name = 'szkło: korony'; this.siatka.renderOrder = 3;
  }

  dodaj() {
    let naj = null;
    for (const k of this.lista) { if (!k.zyje) { naj = k; break; } if (!naj || k.t / k.T > naj.t / naj.T) naj = k; }
    naj.zyje = true; naj.t = 0; naj.typ = 0;
    return naj;
  }

  klatka(dt, kam) {
    const K = this.kolej; K.length = 0;
    for (const k of this.lista) {
      if (!k.zyje) continue;
      k.t += dt;
      if (k.t >= k.T) { k.zyje = false; continue; }
      if (k.t < 0) continue;
      const x = k.x - kam.x, y = k.y - kam.y, z = k.z - kam.z; k.odl = x * x + y * y + z * z;
      let i = K.length; K.push(k); while (i > 0 && K[i - 1].odl < k.odl) { K[i] = K[i - 1]; i--; } K[i] = k;
    }
    const D = this.dane;
    for (let i = 0; i < K.length; i++) {
      const k = K[i], o = i * KORONA_F;
      D[o] = k.x; D[o + 1] = k.y; D[o + 2] = k.z; D[o + 3] = k.t / k.T; D[o + 4] = k.nx; D[o + 5] = k.ny; D[o + 6] = k.nz; D[o + 7] = k.r;
      D[o + 8] = k.kx; D[o + 9] = k.ky; D[o + 10] = k.kz; D[o + 11] = k.H; D[o + 12] = k.ziarno; D[o + 13] = k.zar; D[o + 14] = k.palce; D[o + 15] = k.typ;
    }
    if (K.length) this.bufor.value.needsUpdate = true;
    this.n = K.length; this.geo.instanceCount = K.length * 2; this.siatka.visible = K.length > 0;
  }
  czysc() { for (const k of this.lista) k.zyje = false; this.n = 0; this.geo.instanceCount = 0; this.siatka.visible = false; }
}
