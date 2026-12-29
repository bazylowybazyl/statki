// HUTA TERRA NOVY — OBRAZ RUDY (TSL): rysuje rekordy symulacji, niczego nie dolicza.
//
//   • ziarna w ruchu (lot, przechylany kontener, taśma) — rekord 12 liczb z migawki wprost w buforze instancji;
//   • kopiec — trzy wierzchnie ziarna każdej kolumny kraty, pod nimi ciemny podkład (pole wysokości);
//   • ładunek leżący w kontenerach — wierzchnia warstwa wspólnego WZORU, przyklejona do macierzy kontenera; cechy ziaren
//     liczy ten sam hasz co symulacja, więc przy przejściu „leży → sypie się” żadne ziarno nie zmienia miejsca ani wyglądu.
// Bryłka to nieregularny dwudziestościan w czterech krojach. Fizyka (x, y w górę, z) → nabrzeże: (s·x, −s·z, y) · 0,3,
// s = +1 dla burty P i −1 dla L (obrót o 180°).
import * as THREE from 'three/webgpu';
import { Fn, If, abs, attribute, cameraProjectionMatrix, cameraViewMatrix, clamp, cross, dFdx, dFdy, dot, float, floor, fract, length, max, min, mix, mod, modelViewMatrix, normalize, pow, sign, smoothstep, step, uniform, uniformArray, varyingProperty, vec3, vec4 } from 'three/tsl';
import { zbierzZakres } from '../../src/3d/zakresyWysylki.js';
import { TRAIT_BIG, TRAIT_SCALES, traitFromHash } from '../ring-dzielnice/huta/ruda/rudy.js';
import { hash2 } from '../ring-dzielnice/huta/ruda/krata.js';
import { KONTENER, SKALA, SKRZYNIA, ZASIEK } from './uklad.js';
import { REC_WORDS, REK, promienBrylki } from './nabrzeze.js';
import { PROMIEN_OBRAZU, wSciankach } from './skrzynia.js';
import { RUCHOMYCH } from './nabrzeze.worker.js';

const N = ZASIEK.nx * ZASIEK.nz, KOL = 10;                       // liczb na instancję kopca
const SKOK_SKALI = (TRAIT_SCALES[3] - TRAIT_SCALES[0]) / 3;

/** Cztery kroje bryłki na wspólnej topologii dwudziestościanu (promień ok. 1). */
function brylki() {
  const g = new THREE.IcosahedronGeometry(1, 0), p = g.attributes.position, klucz = new Map(), w = [], idx = [];
  for (let i = 0; i < p.count; i++) {
    const k = [p.getX(i), p.getY(i), p.getZ(i)].map((q) => q.toFixed(3)).join();
    if (!klucz.has(k)) { klucz.set(k, w.length); w.push([p.getX(i), p.getY(i), p.getZ(i)]); }
    idx.push(klucz.get(k));
  }
  const osie = [[1, 0.92, 0.96], [1.18, 0.7, 1.02], [0.82, 1.24, 0.8], [1.14, 0.88, 0.78]];
  const kroje = osie.map((o, s) => Float32Array.from(w.flatMap((v, i) => {
    const r = 0.8 + ((hash2(i + 31 * s, 77 + s) >>> 0) % 1000) / 1000 * 0.42;
    return [v[0] * o[0] * r, v[1] * o[1] * r, v[2] * o[2] * r];
  })));
  return { idx: Uint16Array.from(idx), kroje };
}
const B = brylki();
function geometria(bufor, uklad) {
  const g = new THREE.InstancedBufferGeometry();
  g.setIndex(new THREE.BufferAttribute(B.idx, 1));
  ['position', 'aP1', 'aP2', 'aP3'].forEach((n, i) => g.setAttribute(n, new THREE.BufferAttribute(B.kroje[i], 3)));
  let o = 0;
  for (const [n, k] of uklad) { g.setAttribute(n, new THREE.InterleavedBufferAttribute(bufor, k, o)); o += k; }
  g.instanceCount = 0;
  return g;
}

// wartości stanowiska: czytane z `userData.ruda` rysowanej siatki (jeden graf dla obu burt)
const zero3 = new THREE.Vector3(0, 0, 0), zero4 = new THREE.Vector4(0, 0, 0, 0);
const zObiektu = (k, z) => uniform(z.clone()).onObjectUpdate(({ object }) => object.userData.ruda?.[k] ?? z);
const U = { c0: zObiektu('c0', zero3), c1: zObiektu('c1', zero3), c2: zObiektu('c2', zero3), zylka: zObiektu('zylka', zero3), par: zObiektu('par', zero4) };
export const uZiarna = { alfa: uniform(1), piksel: uniform(1000) };
/** Wartości stanowiska: barwy rudy, [strona, wielkość, połysk, 0]. */
export function wartosciRudy(nr, ruda) {
  const v = (a) => new THREE.Vector3(...a);
  return { c0: v(ruda.shades[0]), c1: v(ruda.shades[1]), c2: v(ruda.shades[2]), zylka: v(ruda.vein), par: new THREE.Vector4(nr ? -1 : 1, PROMIEN_OBRAZU * ruda.grainScale, ruda.sheen, 0) };
}

const obrocQ = (q, v) => { const t = cross(q.xyz, v).mul(2); return v.add(t.mul(q.w)).add(cross(q.xyz, t)); };
const naNab = (p) => vec3(p.x.mul(U.par.x), p.z.mul(U.par.x).negate(), p.y).mul(SKALA);
function cechy(t0) {
  const t = float(0).toVar(); t.assign(floor(t0.add(0.5)));
  return { odcien: mod(t, 8), kroj: mod(floor(t.div(8)), 4), skala: mod(floor(t.div(32)), 4), zylka: step(127.5, t) };
}
function wierzcholek(c) {
  const w = (k) => float(1).sub(min(abs(c.kroj.sub(k)), 1));
  return attribute('position', 'vec3').mul(w(0)).add(attribute('aP1', 'vec3').mul(w(1))).add(attribute('aP2', 'vec3').mul(w(2))).add(attribute('aP3', 'vec3').mul(w(3)));
}
const wielkosc = (c) => U.par.y.mul(c.skala.mul(SKOK_SKALI).add(TRAIT_SCALES[0])).mul(step(2.5, c.skala).mul(step(2.5, c.kroj)).mul(TRAIT_BIG / TRAIT_SCALES[3] - 1).add(1));
function barwa(c) {
  const t = c.odcien.div(7), b = mix(mix(U.c0, U.c1, clamp(t.mul(2), 0, 1)), U.c2, clamp(t.mul(2).sub(1), 0, 1));
  return mix(b.mul(fract(c.kroj.mul(0.37).add(c.skala.mul(0.61)).add(c.odcien.mul(0.23))).mul(0.4).add(0.78)), U.zylka, c.zylka.mul(0.4));
}

const vP = varyingProperty('vec3', 'vRtP'), vC = varyingProperty('vec3', 'vRtC'), vL = varyingProperty('vec3', 'vRtL'), vS = varyingProperty('vec4', 'vRtS');
function ziarno(nazwa, swiatlo, budowa) {
  const m = new THREE.NodeMaterial();
  m.name = 'Huta TN / ' + nazwa; m.fog = false; m.lights = false; m.toneMapped = false; m.side = THREE.DoubleSide; m.forceSinglePass = true;
  m.vertexNode = Fn(() => {
    const S = budowa();                                         // { p — środek [m, nabrzeże], r — wierzchołek [m], c — cechy, otw, sl, jest }
    const o = modelViewMatrix.mul(vec4(S.p, 1)).toVar();
    // z daleka bryłka nie schodzi poniżej ~1,3 px (bez migotania)
    const k = max(float(1), float(1.3).div(max(uZiarna.piksel.div(max(o.z.negate(), 1)).mul(U.par.y.mul(SKALA)), 1e-4)));
    const mv = modelViewMatrix.mul(vec4(S.p.add(S.r.mul(k)), 1)).toVar();
    vP.assign(mv.xyz); vC.assign(barwa(S.c));
    const n = vec3(0, 0, 1);
    vL.assign(swiatlo.oprawy(S.p, n).mul(S.otw.mul(0.75).add(0.25)));
    vS.assign(vec4(swiatlo.slonce(S.p, vec3(0, 0, 1), S.wl ?? float(-1)).mul(S.sl), S.otw, S.c.zylka, 0));
    const w = cameraProjectionMatrix.mul(mv).toVar();
    If(S.jest.lessThan(0.5), () => { w.assign(vec4(2, 2, 2, 1)); });
    return w;
  })();
  m.fragmentNode = Fn(() => {
    const dx = vec3(0).toVar(), dy = vec3(0).toVar();
    dx.assign(dFdx(vP)); dy.assign(dFdy(vP));
    const V = normalize(vP.negate()).toVar(), cr = cross(dx, dy).toVar();
    const n0 = cr.div(max(length(cr), 1e-9)).toVar();
    n0.mulAssign(sign(dot(n0, V).add(1e-5)));
    const N = normalize(cameraViewMatrix.transpose().mul(vec4(n0, 0)).xyz).toVar(), W = normalize(cameraViewMatrix.transpose().mul(vec4(V, 0)).xyz).toVar();
    const lam = max(dot(N, swiatlo.L), 0), pol = N.z.mul(0.5).add(0.5), c = vec3(vC);
    const sl = vec3(1, 0.94, 0.85).mul(lam.mul(1.15).add(0.04).mul(vS.x));
    const odb = c.mul(vS.x.mul(0.12).add(0.05)).mul(float(1).sub(pol).mul(0.6).add(0.2)).mul(vS.y);
    const szcz = swiatlo.niebo(N).mul(vS.y).add(vL.mul(pol.mul(0.75).add(0.3)));
    const bl = pow(max(dot(N, normalize(W.add(swiatlo.L))), 0), 24).mul(vS.x).mul(vS.z.mul(U.par.z).add(0.05));
    return vec4(max(c.mul(sl.add(szcz)).add(odb).add(vec3(bl)), vec3(0)), 1);
  })();
  return m;
}

export function utworzObrazRudy(swiatlo, wzor, rudy) {
  const wart = rudy.map((r, i) => wartosciRudy(i, r)), siatki = [];
  const dodaj = (g, m, nr, nazwa) => { const q = new THREE.Mesh(g, m); q.frustumCulled = false; q.userData.ruda = wart[nr]; q.name = `Huta TN / ${nazwa} ${nr ? 'L' : 'P'}`; siatki.push(q); return q; };

  // --- w ruchu
  const mRuch = ziarno('ziarna w ruchu', swiatlo, () => {
    const q = attribute('iQ', 'vec4'), t = attribute('iM', 'vec2'), c = cechy(t.x), rodz = mod(t.y, 16), przes = floor(t.y.div(16));
    const p = mix(attribute('iP0', 'vec3'), attribute('iP', 'vec3'), uZiarna.alfa);
    const lot = float(1).sub(step(0.5, rodz)), skrz = step(1.5, rodz).mul(float(1).sub(step(2.5, rodz)));
    // ziarno tuż nad kopcem widzi mniej nieba; w kontenerze w głębi — też
    return { p: naNab(p), r: naNab(obrocQ(q, wierzcholek(c)).mul(wielkosc(c))), c, otw: mix(mix(float(0.8), float(1), lot), float(0.7), skrz).mul(smoothstep(-2, 6, przes).mul(0.25).add(0.75)), sl: float(1), jest: float(1), wl: mix(float(-1), float(99), skrz) };
  });
  const ruch = rudy.map((_, nr) => {
    const b = new THREE.InstancedInterleavedBuffer(new Float32Array(RUCHOMYCH * REK), REK);
    return { b, m: dodaj(geometria(b, [['iP', 3], ['iP0', 3], ['iQ', 4], ['iM', 2]]), mRuch, nr, 'ziarna w ruchu') };
  });

  // --- kopiec
  const mKopiec = ziarno('kopiec', swiatlo, () => {
    const a = attribute('iP', 'vec4'), s = attribute('iS', 'vec2'), g = floor(a.w.add(0.5).div(256)).toVar(), c = cechy(a.w.sub(g.mul(256)));
    const gl = float(1).div(g.mul(0.9).add(1));
    return { p: naNab(a.xyz), r: naNab(obrocQ(normalize(attribute('iQ', 'vec4').add(vec4(0, 0, 0, 1e-5))), wierzcholek(c)).mul(wielkosc(c))), c, otw: s.x.mul(gl), sl: s.y.mul(gl), jest: step(-9000, a.y) };
  });
  // podkład: ciemne wnętrze stosu widziane przez szczeliny
  const mPodklad = new THREE.NodeMaterial(); mPodklad.name = 'Huta TN / wnętrze kopca'; mPodklad.fog = false; mPodklad.lights = false; mPodklad.side = THREE.DoubleSide; mPodklad.forceSinglePass = true;
  mPodklad.vertexNode = Fn(() => {
    const a = attribute('position', 'vec4'), w = cameraProjectionMatrix.mul(modelViewMatrix.mul(vec4(naNab(a.xyz), 1))).toVar();
    vL.assign(vec3(a.w));
    return w;
  })();
  mPodklad.fragmentNode = Fn(() => { vL.x.lessThan(0.99).discard(); return vec4(U.c0.mul(0.2), 1); })();
  const kopiec = rudy.map((_, nr) => {
    const b = new THREE.InstancedInterleavedBuffer(new Float32Array(N * 3 * KOL), KOL), g = geometria(b, [['iP', 4], ['iQ', 4], ['iS', 2]]);
    g.instanceCount = N * 3;
    const pg = new THREE.BufferGeometry(), pp = new Float32Array(N * 4), id = [];
    for (let j = 0; j < ZASIEK.nz; j++) for (let i = 0; i < ZASIEK.nx; i++) {
      const c = j * ZASIEK.nx + i;
      pp[c * 4] = ZASIEK.x0 + (i + 0.5) * 6; pp[c * 4 + 2] = ZASIEK.z0 + (j + 0.5) * 6;
      if (i < ZASIEK.nx - 1 && j < ZASIEK.nz - 1) id.push(c, c + 1, c + ZASIEK.nx, c + 1, c + ZASIEK.nx + 1, c + ZASIEK.nx);
    }
    pg.setIndex(id); const pa = new THREE.BufferAttribute(pp, 4); pg.setAttribute('position', pa);
    dodaj(pg, mPodklad, nr, 'wnętrze kopca');
    return { b, pa, m: dodaj(g, mKopiec, nr, 'kopiec') };
  });
  const rb = new Int8Array(4), r32 = new Uint32Array(rb.buffer);
  function kolumna(K, c, rek, rekF, o) {
    const w0 = rek[o], n = w0 & 255, otw = ((w0 >>> 8) & 255) / 255, sl = ((w0 >>> 16) & 255) / 255, y = rekF[o + 7], d = K.b.array;
    const i = c % ZASIEK.nx, j = (c - i) / ZASIEK.nx, x = ZASIEK.x0 + (i + 0.5) * 6, z = ZASIEK.z0 + (j + 0.5) * 6;
    for (let k = 0; k < 3; k++) {
      const q = (c * 3 + k) * KOL;
      if (k >= n) { d[q + 1] = -1e5; continue; }
      r32[0] = rek[o + 1 + k * 2];
      const t = rek[o + 1 + k * 2] & 255;
      d[q] = x + rb[1] / 127 * 3; d[q + 1] = y - k * 5.1 + rb[2] / 127 * 2.55; d[q + 2] = z + rb[3] / 127 * 3; d[q + 3] = t + 256 * k;
      r32[0] = rek[o + 2 + k * 2];
      d[q + 4] = rb[0] / 127; d[q + 5] = rb[1] / 127; d[q + 6] = rb[2] / 127; d[q + 7] = rb[3] / 127; d[q + 8] = otw; d[q + 9] = sl;
    }
    K.pa.array[c * 4 + 1] = y - 3.4; K.pa.array[c * 4 + 3] = n > 0 ? 1 : 0;
  }

  // --- ładunek leżący: ziarna wzoru widoczne od góry — z najwyżej dwoma ziarnami nad sobą (przez szczeliny widać drugą
  // warstwę; bez niej prześwitywała podłoga, a dziury znikały w chwili, gdy ruda ruszała)
  const wierzch = [];
  for (let i = 0; i < wzor.n; i++) {
    let nad = 0;
    for (let j = 0; j < wzor.n && nad < 3; j++) {
      const dh = wzor.p[j * 3 + 2] - wzor.p[i * 3 + 2];
      if (dh > 2.6) { const a = wzor.p[j * 3] - wzor.p[i * 3], b = wzor.p[j * 3 + 1] - wzor.p[i * 3 + 1]; if (a * a + b * b < 14) nad++; }
    }
    if (nad < 3) wierzch.push(i);
  }
  const macKont = Array.from({ length: 96 }, () => new THREE.Vector4(0, 0, 0, 0)), uMac = uniformArray(macKont, 'vec4').setName('H02_Ladunek');
  const mLad = ziarno('ładunek', swiatlo, () => {
    const a = attribute('iP', 'vec4'), t = attribute('iS', 'vec2'), c = cechy(a.w), T = (k) => uMac.element(t.x.mul(3).add(k).add(0.5).toInt());
    const A = T(0).toVar(), Bb = T(1).toVar(), C = T(2).toVar(), w = (p, q) => vec3(dot(A, vec4(p, q)), dot(Bb, vec4(p, q)), dot(C, vec4(p, q)));
    // wzór: (x, b, h) — w ramce kontenera (x, −b, h) od środka spodu [m]
    const lok = vec3(a.x, a.y.negate(), a.z).mul(SKALA).add(vec3(0, 0, KONTENER.dno));
    // obrót ziarna w osiach fizyki (x, h, b), jak w rekordzie ruchomego ziarna przy przechyle 0
    const rr = obrocQ(attribute('iQ', 'vec4'), wierzcholek(c)).mul(wielkosc(c)).mul(SKALA);
    return { p: w(lok, 1), r: w(vec3(rr.x, rr.z.negate(), rr.y), 0), c, otw: smoothstep(26, 44, a.z).mul(0.5).add(0.4), sl: float(1), jest: step(0.5, abs(A.x).add(abs(A.y))), wl: t.y };
  });
  const ladunek = rudy.map((_, nr) => {
    const b = new THREE.InstancedInterleavedBuffer(new Float32Array(16 * wierzch.length * KOL), KOL), g = geometria(b, [['iP', 4], ['iQ', 4], ['iS', 2]]);
    g.instanceCount = 16 * wierzch.length;
    return { b, m: dodaj(g, mLad, nr, 'ładunek'), sole: new Float64Array(16).fill(-1) };
  });
  return {
    siatki, wierzch, ruch, kopiec, ladunek,
    /** Ruchome ziarna i zmienione kolumny jednej burty z migawki. */
    przyjmij(nr, v, ile, kol) {
      const R = ruch[nr];
      R.b.array.set(v.ruch.subarray(0, ile * REK)); R.m.geometry.instanceCount = ile; if (ile) zbierzZakres(R.b, 0, ile * REK);
      const K = kopiec[nr];
      if (kol < 0) { for (let c = 0; c < N; c++) kolumna(K, c, v.rek, v.rekF, c * REC_WORDS); zbierzZakres(K.b, 0, K.b.array.length); K.pa.needsUpdate = true; return; }
      if (!kol) return;
      let lo = N, hi = -1;
      for (let q = 0; q < kol; q++) { const c = v.kol[q]; kolumna(K, c, v.rek, v.rekF, q * REC_WORDS); if (c < lo) lo = c; if (c > hi) hi = c; }
      zbierzZakres(K.b, lo * 3 * KOL, (hi - lo + 1) * 3 * KOL); K.pa.needsUpdate = true;
    },
    /** Cechy ziaren leżących: przepisanie po załadunku (nowa sól partii). */
    partia(nr, sole) {
      const Q = ladunek[nr], d = Q.b.array;
      let zm = false;
      for (let k = 0; k < 16; k++) {
        if (Q.sole[k] === sole[k]) continue;
        Q.sole[k] = sole[k]; zm = true;
        const s = sole[k] >>> 0, odc = ((s >>> 3) % 5) - 2;
        for (let j = 0; j < wierzch.length; j++) {
          const i = wierzch[j], o = (k * wierzch.length + j) * KOL;
          const cc = traitFromHash(hash2(i + k * 2048, s), odc), r = promienBrylki(cc, rudy[nr].grainScale), h = wzor.p[i * 3 + 2];
          d[o] = wSciankach(wzor.p[i * 3], SKRZYNIA.hx, r, h); d[o + 1] = wSciankach(wzor.p[i * 3 + 1], SKRZYNIA.hb, r, h); d[o + 2] = h; d[o + 3] = cc;
          for (let q = 0; q < 4; q++) d[o + 4 + q] = wzor.q[i * 4 + q];
          d[o + 8] = nr * 16 + k; d[o + 9] = nr * 4 + (k >> 2);
        }
      }
      if (zm) zbierzZakres(Q.b, 0, d.length);
    },
    /** 32 kontenery × 3 wiersze macierzy (zera — kontener bez leżącej rudy) */
    macierze: macKont
  };
}
