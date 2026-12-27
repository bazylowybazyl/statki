// NOWA GRA — PRYMITYWY OBRAZU BOMB (TSL, cząstki na CPU): kłęby, smugi dymu, poświaty, kadłubki. Kopia świadoma
// `dema/miasto-lot/efektyDymu.js` (demo lotu Bellatorem nad miastem zostaje bez zmian), przerobiona na grę w kosmosie:
//  - DUŻE LICZBY TYLKO NA CPU: pozycje cząstek w Float64Array (układ fizyki), do buforów instancji idzie pozycja względem
//    POCZĄTKU (`klatka(…, poczatek)` — punkt przy kamerze), a siatki wiszą w grupie z `position` = ten początek. W grafie
//    `modelViewMatrix` (three składa go w double), nie `cameraViewMatrix` (demo miało świat przy zerze).
//  - KAMERA PERSPEKTYWY: kłęby i poświaty zwrócone do płaszczyzny widoku (przesunięcie w xy widoku), kolejność od tyłu po
//    odległości od oka (nie po osi widoku kamery prostokątnej).
//  - PRÓŻNIA: bez gruntu (kłąb nie opiera się o z = 0.5), bez wiatru i wyporu (dym nie unosi się — rozchodzi się
//    i zwalnia oporem rozrzedzającego się gazu), bez nocy (uDzien = 1).
// Jeden graf na rodzaj, dane instancji w buforach z przeplotem (wysyłka zakresem — `zbierzZakres`), pule stałej
// wielkości, bez alokacji w klatce, los z ziarna (mulberry32 — nie `Math.random`). Moduł renderu: bez okna i DOM.
//
//  - KŁĘBY: kwad do kamery, kształt z tekstury szumu (brzeg i wnętrze, obrót z ziarna), światło: słońce (zawinięty
//    Lambert na sferze kłębu), łuna, ŚWIATŁO KULI OGNIA (`uniformy.uZarPoz / uZarKol` — dym przy wybuchu świeci od
//    środka), ŻAR wewnętrzny. Mieszanie premultiplied (1, 1 − a).
//  - SMUGI DYMU: ślad bomby = lista punktów (pozycja, chwila); wstęga między punktami zwrócona do kamery, szerokość
//    rośnie z wiekiem punktu; gorący początek przy dyszy.
//  - POŚWIATY (addytywne, HDR): odcinek z zaokrąglonymi końcami — płomień dyszy, łuk wyładowania, kula (łuna, błysk).
//  - KADŁUBKI: 3 profile z kierunkiem lotu lub walec z nosem dla porównania.
import * as THREE from 'three/webgpu';
import {
  Fn, If, attribute, positionGeometry, normalGeometry, normalLocal, uniform, float, vec2, vec3, vec4, max, mix, smoothstep,
  exp, abs, normalize, cross, length, clamp, dot, sqrt, sin, cos, pow, texture, varyingProperty, modelViewMatrix,
  cameraProjectionMatrix,
} from 'three/tsl';
import { zbierzZakres } from '../zakresyWysylki.js';
import { blendAddytywnePremul } from '../tsl/mieszanie.js';
import { utworzKadlubki3D } from './kadlubki3D.js';

/** Generator z ziarnem (mulberry32). */
export function los(z) {
  let a = z >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Tekstura szumu (czysta funkcja danych): N × N RGBA8, zawijana; R — fBm 4 oktawy (komórka N / 8), G — fBm (N / 16),
 * B — „kłęby” (1 − |2 fBm − 1|, N / 8), A — fBm drobny (N / 32). Jak w demie (te same liczby przy tym samym ziarnie).
 */
export function danePolaSzumu(N = 256, ziarno = 4242) {
  const losuj = los(ziarno);
  const siatka = (k) => { const a = new Float32Array(k * k); for (let i = 0; i < a.length; i++) a[i] = losuj(); return a; };
  const kanaly = [0, 1, 2, 3].map(() => new Map([8, 16, 32, 64, 128, 256].map((k) => [k, siatka(k)])));
  const gladko = (t) => t * t * (3 - 2 * t);
  const wartosc = (g, k, x, y) => {
    const fx = x * k, fy = y * k;
    const x0 = Math.floor(fx), y0 = Math.floor(fy);
    const tx = gladko(fx - x0), ty = gladko(fy - y0);
    const i0 = ((x0 % k) + k) % k, i1 = (i0 + 1) % k, j0 = ((y0 % k) + k) % k, j1 = (j0 + 1) % k;
    const a = g[j0 * k + i0], b = g[j0 * k + i1], c = g[j1 * k + i0], d = g[j1 * k + i1];
    return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
  };
  const fbm = (kanal, k0, x, y) => {
    let s = 0, w = 0.5, n = 0;
    for (let o = 0; o < 4; o++) { const k = Math.min(256, k0 << o); s += wartosc(kanal.get(k), k, x, y) * w; n += w; w *= 0.5; }
    return s / n;
  };
  const roz = (v) => Math.max(0, Math.min(255, Math.round((0.5 + (v - 0.5) * 1.9) * 255)));
  const out = new Uint8Array(N * N * 4);
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const x = i / N, y = j / N, o = 4 * (j * N + i);
      out[o] = roz(fbm(kanaly[0], 8, x, y));
      out[o + 1] = roz(fbm(kanaly[1], 16, x, y));
      out[o + 2] = Math.max(0, Math.min(255, Math.round((1 - Math.abs(2 * fbm(kanaly[2], 8, x, y) - 1)) * 255)));
      out[o + 3] = roz(fbm(kanaly[3], 32, x, y));
    }
  }
  return out;
}

/** Tekstura szumu (three): zawijana, liniowa z mipmapami. */
export function teksturaSzumu(N = 256, ziarno = 4242) {
  const t = new THREE.DataTexture(danePolaSzumu(N, ziarno), N, N, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.colorSpace = THREE.NoColorSpace;
  t.needsUpdate = true;
  t.name = 'bomby — szum';
  return t;
}

/** Mieszanie premultiplied (1, 1 − a) z testem głębi, bez zapisu głębi. */
export function mieszaniePremul(m) {
  m.transparent = true;
  m.depthWrite = false;
  m.depthTest = true;
  m.blending = THREE.CustomBlending;
  m.blendEquation = THREE.AddEquation;
  m.blendSrc = THREE.OneFactor;
  m.blendDst = THREE.OneMinusSrcAlphaFactor;
  m.blendEquationAlpha = THREE.AddEquation;
  m.blendSrcAlpha = THREE.OneFactor;
  m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
  m.side = THREE.DoubleSide;
  m.forceSinglePass = true;
  m.lights = false;
  m.map = null;
}

/** Geometria instancji: kwad (x ∈ [x0, x1], y ∈ [−1, 1]) + bufor rekordów `rek` liczb z atrybutami `nazwy` (po 4). */
export function geometriaInstancji(cap, rek, nazwy, x0 = -1, x1 = 1) {
  const dane = new Float32Array(rek * Math.max(2, cap));
  const bufor = new THREE.InstancedInterleavedBuffer(dane, rek, 1);
  const pl = new THREE.PlaneGeometry(x1 - x0, 2);
  pl.translate((x0 + x1) / 2, 0, 0);
  const g = new THREE.InstancedBufferGeometry();
  g.index = pl.index;
  g.setAttribute('position', pl.attributes.position);
  nazwy.forEach((n, k) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(bufor, 4, 4 * k)));
  g.instanceCount = 0;
  // AGENT: sfera i pudło z góry — three przy sortowaniu liczy `computeBoundingSphere` przy pierwszym rysunku; pozycje
  // i tak przestawia wierzchołek
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
  g.boundingBox = new THREE.Box3(new THREE.Vector3(-1e7, -1e7, -1e7), new THREE.Vector3(1e7, 1e7, 1e7));
  return { geo: g, dane, bufor };
}

/** Sortowanie Shella `idx[0..n)` malejąco po `klucz[idx]` (bez alokacji; kolejność od tyłu). */
const ODSTEPY = [701, 301, 132, 57, 23, 10, 4, 1];
export function sortujOdTylu(idx, n, klucz) {
  for (const h of ODSTEPY) {
    if (h >= n) continue;
    for (let i = h; i < n; i++) {
      const v = idx[i], kv = klucz[v];
      let j = i;
      while (j >= h && klucz[idx[j - h]] < kv) { idx[j] = idx[j - h]; j -= h; }
      idx[j] = v;
    }
  }
}

/**
 * o: { grupa (THREE.Group — siatki trafiają tu; `position` grupy = początek klatki ustawia właściciel), ziarno, pule }.
 * Wynik: { siatki, kleb(…), slad(…), punktSladu(…), glowaSladu(…), koniecSladu(k), swiatlo(…), kadlubek(…), uniformy,
 * klatka(dt, kamera, poczatek), wyczysc(), stats() }. Pozycje w wywołaniach — układ fizyki (duże liczby wolno).
 */
export function utworzEfektyBomb({ grupa, ziarno = 777, kulMax = 4096, sladowMax = 64, punktowSladu = 96, poswiatMax = 1024, kadlubkowMax = 64 }) {
  const losuj = los(ziarno);
  const szum = teksturaSzumu();
  const uKierKam = uniform(new THREE.Vector3(0, 0, -1)).setName('uBmKierKam');
  const uOko = uniform(new THREE.Vector3()).setName('uBmOko');
  const uSlonceW = uniform(new THREE.Vector3(0, 0, 1)).setName('uBmSlonceW');       // ku słońcu, w widoku
  const uSlonceS = uniform(new THREE.Vector3(0, 0, 1)).setName('uBmSlonceS');       // ku słońcu, w świecie
  // ŚWIATŁO KULI OGNIA: pozycja względem początku klatki, barwa × moc, zasięg [j.] (bez wybuchu — barwa 0)
  const uZarPoz = uniform(new THREE.Vector3(0, 0, -1e6)).setName('uBmZarPoz');
  const uZarKol = uniform(new THREE.Vector3(0, 0, 0)).setName('uBmZarKol');
  const uZarR = uniform(500).setName('uBmZarR');
  const uCzas = uniform(0).setName('uBmCzas');
  // jasność otoczenia dymu w kosmosie (dawniej niebo miasta): słaba łuna ze strony słońca
  const uOtoczenie = uniform(0.16).setName('uBmOtoczenie');

  // ── KŁĘBY: (x, y, z, r) (t, ziarno, gęstość, żar) (albedo rgb, 0) (barwa żaru rgb, 0)
  const REK_K = 16;
  const K = geometriaInstancji(kulMax, REK_K, ['iKlA', 'iKlB', 'iKlC', 'iKlD']);
  const vKUv = varyingProperty('vec2', 'vBmKlUv');
  const vKB = varyingProperty('vec4', 'vBmKlB');
  const vKC = varyingProperty('vec4', 'vBmKlC');
  const vKD = varyingProperty('vec4', 'vBmKlD');
  const vKZar = varyingProperty('vec4', 'vBmKlZar');
  const matK = new THREE.NodeMaterial();
  matK.name = 'Bomby — kłęby';
  mieszaniePremul(matK);
  matK.vertexNode = Fn(() => {
    const A = attribute('iKlA', 'vec4');
    const B = attribute('iKlB', 'vec4');
    const C = vec2(positionGeometry.x, positionGeometry.y).toVar('klC');
    const pv = vec4(modelViewMatrix.mul(vec4(A.xyz, 1))).toVar('klPv');
    const zv = vec4(modelViewMatrix.mul(vec4(uZarPoz, 1))).toVar('klZv');
    const dz = vec3(zv.xyz.sub(pv.xyz)).toVar('klDz');
    const dl = float(length(dz)).toVar('klDl');
    const q = float(dl.div(uZarR)).toVar('klQ');
    vKZar.assign(vec4(dz.div(max(dl, 1e-3)), float(1).div(q.mul(q).add(0.35))));
    vKUv.assign(C);
    vKB.assign(B);
    vKC.assign(attribute('iKlC', 'vec4'));
    vKD.assign(attribute('iKlD', 'vec4'));
    // obrót kwadu z ziarna; wysunięty ku kamerze o 0,8 r (kłąb przy kadłubie nie chowa się w nim)
    const kat = float(B.y.mul(6.2832)).toVar('klKat');
    const cs = float(cos(kat)).toVar('klCs'), sn = float(sin(kat)).toVar('klSn');
    const Cr = vec2(C.x.mul(cs).sub(C.y.mul(sn)), C.x.mul(sn).add(C.y.mul(cs)));
    return cameraProjectionMatrix.mul(vec4(pv.xy.add(Cr.mul(A.w)), pv.z.add(A.w.mul(0.8)), 1));
  })();
  matK.fragmentNode = Fn(() => {
    const t = float(vKB.x).toVar('klT');
    const z = float(vKB.y).toVar('klZ');
    const gest = float(vKB.z).toVar('klGest');
    const zar = float(vKB.w).toVar('klZar');
    const d = float(length(vKUv)).toVar('klD');
    const s1 = vec4(texture(szum, vKUv.mul(0.23).add(vec2(z.mul(7.31), z.mul(3.17))).add(vec2(t.mul(0.05), t.mul(-0.035))))).toVar('klS1');
    const s2 = vec4(texture(szum, vKUv.mul(0.61).add(vec2(z.mul(5.9), z.mul(1.3))).sub(vec2(t.mul(0.09), 0)))).toVar('klS2');
    const brzeg = float(d.add(s1.r.sub(0.5).mul(0.62)).add(s2.a.sub(0.5).mul(0.22))).toVar('klBrzeg');
    const ksztalt = float(float(1).sub(smoothstep(0.42, 1.0, brzeg))).toVar('klKszt');
    const wnetrze = float(mix(float(0.55), float(1.15), s1.b)).toVar('klWn');
    const narast = float(smoothstep(0.0, 0.07, t).mul(float(1).sub(smoothstep(0.55, 1.0, t)))).toVar('klNar');
    const a = float(clamp(ksztalt.mul(wnetrze).mul(gest).mul(narast), 0, 1)).toVar('klA');
    const nz = float(sqrt(max(float(1).sub(d.mul(d)), 0.05))).toVar('klNz');
    const n = vec3(normalize(vec3(vKUv.mul(0.85).add(vec2(s2.r.sub(0.5), s2.g.sub(0.5)).mul(0.5)), nz))).toVar('klN');
    const slonceSw = float(clamp(dot(n, uSlonceW).mul(0.6).add(0.4), 0, 1)).toVar('klSl');
    const zarSw = vec3(uZarKol.mul(clamp(dot(n, vKZar.xyz).mul(0.5).add(0.5), 0, 1)).mul(vKZar.w)).toVar('klZs');
    const swiatlo = vec3(vec3(slonceSw.mul(1.05).add(uOtoczenie)).add(zarSw)).toVar('klSw');
    const zarE = vec3(vKD.xyz.mul(zar).mul(smoothstep(1.05, 0.1, d.add(s1.g.sub(0.5).mul(0.5)))).mul(float(1).sub(t))).toVar('klZe');
    return vec4(vKC.xyz.mul(swiatlo).add(zarE).mul(a), a);
  })();
  const siatkaK = new THREE.Mesh(K.geo, matK);
  siatkaK.name = 'Bomby — kłęby';
  siatkaK.frustumCulled = false;
  siatkaK.renderOrder = 40;

  // pula kłębów (SoA; pozycje — Float64Array, układ fizyki)
  const KP = {
    n: kulMax, nast: 0,
    p: new Float64Array(3 * kulMax), v: new Float32Array(3 * kulMax), wiek: new Float32Array(kulMax), zycie: new Float32Array(kulMax).fill(-1),
    r0: new Float32Array(kulMax), r1: new Float32Array(kulMax), ziarno: new Float32Array(kulMax), gest: new Float32Array(kulMax),
    zar: new Float32Array(kulMax), alb: new Float32Array(3 * kulMax), zk: new Float32Array(3 * kulMax), opor: new Float32Array(kulMax),
    rosnie: new Uint8Array(kulMax), czapa: new Uint8Array(kulMax), pelnyKrok: new Uint8Array(kulMax),
  };
  const glebK = new Float64Array(kulMax), kolejK = new Uint16Array(kulMax);
  const roboczy = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r0: 0, r1: 0, zycie: 0, gest: 0,
    ar: 0, ag: 0, ab: 0, zar: 0, zr: 0, zg: 0, zb: 0, opor: 0, opoznienie: 0, rosnie: 0, czapa: false, pelnyKrok: false };

  /**
   * Kłąb: pozycja, prędkość, promień od r0 do r1 (`rosnie` 1 — szybko i potem wolno, 0 — jak √t), życie [s], gęstość
   * (krycie), albedo (r, g, b), żar (moc HDR) i jego barwa, opór [1/s], opóźnienie [s].
   */
  function kleb(x, y, z, vx, vy, vz, r0, r1, zycie, gest, ar, ag, ab, zar = 0, zr = 1, zg = 0.45, zb = 0.12, opor = 0.6, opoznienie = 0, rosnie = 0, czapa = false) {
    const q = roboczy;
    q.x = x; q.y = y; q.z = z; q.vx = vx; q.vy = vy; q.vz = vz;
    q.r0 = r0; q.r1 = r1; q.zycie = zycie; q.gest = gest;
    q.ar = ar; q.ag = ag; q.ab = ab; q.zar = zar; q.zr = zr; q.zg = zg; q.zb = zb;
    q.opor = opor; q.opoznienie = opoznienie; q.rosnie = rosnie; q.czapa = czapa;
    return klebZRekordu(q);
  }

  // Serie podają pełny rekord wielokrotnego użytku, żeby V8 nie pakował
  // osobno na stercie każdej z liczb przy przekazywaniu argumentów.
  function klebZRekordu(q) {
    const { x, y, z, vx, vy, vz, r0, r1, zycie, gest, ar, ag, ab, zar, zr, zg, zb, opor, opoznienie, rosnie, czapa } = q;
    const k = KP.nast;
    KP.nast = (k + 1) % KP.n;
    KP.p[3 * k] = x; KP.p[3 * k + 1] = y; KP.p[3 * k + 2] = z;
    KP.v[3 * k] = vx; KP.v[3 * k + 1] = vy; KP.v[3 * k + 2] = vz;
    KP.wiek[k] = -opoznienie; KP.zycie[k] = zycie; KP.r0[k] = r0; KP.r1[k] = r1; KP.ziarno[k] = losuj(); KP.gest[k] = gest;
    KP.alb[3 * k] = ar; KP.alb[3 * k + 1] = ag; KP.alb[3 * k + 2] = ab;
    KP.zar[k] = zar; KP.zk[3 * k] = zr; KP.zk[3 * k + 1] = zg; KP.zk[3 * k + 2] = zb;
    KP.opor[k] = opor; KP.rosnie[k] = rosnie; KP.czapa[k] = czapa; KP.pelnyKrok[k] = q.pelnyKrok;
    return k;
  }

  // ── SMUGI DYMU: (ax, ay, az, wA) (bx, by, bz, wB) (styczna A, alfa A) (styczna B, alfa B) (sA, sB, ziarno, gorąco)
  //    (albedo rgb, gęstość)
  const REK_S = 24;
  const segMax = sladowMax * (punktowSladu - 1);
  const S = geometriaInstancji(segMax, REK_S, ['iSdA', 'iSdB', 'iSdC', 'iSdD', 'iSdE', 'iSdF'], 0, 1);
  const vSUv = varyingProperty('vec2', 'vBmSdUv');
  const vSE = varyingProperty('vec4', 'vBmSdE');
  const vSF = varyingProperty('vec4', 'vBmSdF');
  const vSAl = varyingProperty('float', 'vBmSdAl');
  const vSS = varyingProperty('float', 'vBmSdS');
  const vSBok = varyingProperty('vec3', 'vBmSdBok');
  const matS = new THREE.NodeMaterial();
  matS.name = 'Bomby — smugi dymu';
  mieszaniePremul(matS);
  matS.vertexNode = Fn(() => {
    const A = attribute('iSdA', 'vec4'), B = attribute('iSdB', 'vec4');
    const Ct = attribute('iSdC', 'vec4'), Dt = attribute('iSdD', 'vec4');
    const E = attribute('iSdE', 'vec4');
    const x = float(positionGeometry.x).toVar('sdX');
    const y = float(positionGeometry.y).toVar('sdY');
    const tA = vec3(normalize(Ct.xyz.add(vec3(1e-6, 0, 0)))).toVar('sdTa');
    const tB = vec3(normalize(Dt.xyz.add(vec3(1e-6, 0, 0)))).toVar('sdTb');
    // W perspektywie każdy węzeł ma inny promień do oka. Sąsiednie odcinki współdzielą bok.
    const bokA = vec3(normalize(cross(tA, A.xyz.sub(uOko)).add(vec3(0, 0, 1e-6)))).toVar('sdBa');
    const bokB = vec3(normalize(cross(tB, B.xyz.sub(uOko)).add(vec3(0, 0, 1e-6)))).toVar('sdBb');
    const P = vec3(mix(A.xyz.add(bokA.mul(y.mul(A.w))), B.xyz.add(bokB.mul(y.mul(B.w))), x)).toVar('sdP');
    vSUv.assign(vec2(x, y));
    vSE.assign(E);
    vSF.assign(attribute('iSdF', 'vec4'));
    vSAl.assign(mix(Ct.w, Dt.w, x));
    vSS.assign(mix(E.x, E.y, x));
    vSBok.assign(mix(bokA, bokB, x));
    return cameraProjectionMatrix.mul(modelViewMatrix.mul(vec4(P, 1)));
  })();
  matS.fragmentNode = Fn(() => {
    const y = float(vSUv.y).toVar('sdFy');
    const s = float(vSS).toVar('sdFs');
    const z = float(vSE.z).toVar('sdFz');
    const n1 = vec4(texture(szum, vec2(s.mul(0.011).add(z.mul(3.7)), y.mul(0.16).add(z.mul(1.9)).add(uCzas.mul(0.012))))).toVar('sdN1');
    const n2 = vec4(texture(szum, vec2(s.mul(0.031).sub(uCzas.mul(0.02)), y.mul(0.37).add(z.mul(5.3))))).toVar('sdN2');
    const pop = float(abs(y).add(n1.r.sub(0.5).mul(0.55)).add(n2.a.sub(0.5).mul(0.25))).toVar('sdPop');
    const ksztalt = float(float(1).sub(smoothstep(0.35, 0.98, pop))).toVar('sdKs');
    const grudy = float(texture(szum, vec2(s.mul(0.0045).add(z.mul(9.1)), z.mul(2.3))).g).toVar('sdGr');
    const a = float(clamp(ksztalt.mul(mix(float(0.45), float(1.3), n1.b)).mul(mix(float(0.45), float(1.25), grudy)).mul(vSAl).mul(vSF.w), 0, 1)).toVar('sdA');
    const strona = float(dot(vSBok, uSlonceS)).toVar('sdStr');
    const sw = float(clamp(strona.mul(y).mul(0.35).add(0.75).add(n2.g.sub(0.5).mul(0.3)), 0.25, 1.2)).toVar('sdSw');
    const swiatlo = float(sw.add(uOtoczenie.mul(0.6))).toVar('sdSwi');
    // Dla klasycznego śladu E.w to żar. Warianty 3D mają tu numer stylu,
    // a zamiast albedo w F.xyz przekazują temperaturę obu końców i wiek.
    const kolor = vec3(0).toVar(), krycie = float(a).toVar();
    If(vSE.w.lessThan(1.5), () => {
      const gor = vSE.w.mul(float(1).sub(smoothstep(0, 1, abs(y))));
      kolor.assign(vSF.xyz.mul(swiatlo).add(vec3(3, 1.26, 0.3).mul(gor)));
    }).Else(() => {
      const salwa = vSE.w.lessThan(4), jon = vSE.w.greaterThan(5.5);
      const zar = mix(vSF.x, vSF.y, clamp(vSUv.x, 0, 1)).toVar();
      // Rozciągnięte włókna ze zmiennym prześwitem. Krawędź jest zawsze przezroczysta,
      // a podmuch przesuwa środek coraz mocniej w miarę stygnięcia.
      const os = y.add(n1.r.sub(0.5).mul(vSF.z)).add(n2.g.sub(0.5).mul(0.14)).toVar();
      const r2 = os.mul(os).toVar();
      const pasmo = exp(r2.mul(-5)).mul(0.44).add(exp(r2.mul(-24)).mul(0.56));
      const przejscie = smoothstep(0.03, 0.92, grudy.mul(0.64).add(n1.g.mul(0.36)));
      const nitki = pasmo.mul(przejscie.mul(1.35).add(0.08)).mul(n2.r.mul(0.65).add(0.68));
      krycie.assign(clamp(nitki.mul(float(1).sub(smoothstep(0.68, 1, abs(y)))).mul(vSAl).mul(vSF.w), 0, 0.6));
      const pyl = salwa.select(vec3(0.28, 0.33, 0.4), vec3(0.43, 0.32, 0.27));
      const popiol = jon.select(vec3(0.18, 0.21, 0.68), pyl).mul(swiatlo);
      const cieplo = salwa.select(vec3(0.8, 0.26, 0.05), vec3(2.6, 0.49, 0.035));
      const jonizacja = mix(vec3(0.4, 0.1, 2.4), vec3(0.02, 2.9, 5), zar);
      kolor.assign(popiol.add(jon.select(jonizacja, cieplo).mul(zar).mul(exp(r2.mul(-9)))));
    });
    return vec4(kolor.mul(krycie), krycie);
  })();
  const siatkaS = new THREE.Mesh(S.geo, matS);
  siatkaS.name = 'Bomby — smugi dymu';
  siatkaS.frustumCulled = false;
  siatkaS.renderOrder = 38;

  const KS = punktowSladu;
  const SL = {
    styl: new Uint8Array(sladowMax),
    zyje: new Uint8Array(sladowMax), aktywny: new Uint8Array(sladowMax), n: new Uint16Array(sladowMax), p0: new Uint16Array(sladowMax),
    pt: new Float64Array(sladowMax * KS * 3), tUr: new Float32Array(sladowMax * KS), sDl: new Float32Array(sladowMax * KS),
    w0: new Float32Array(sladowMax), w1: new Float32Array(sladowMax), zycie: new Float32Array(sladowMax), gest: new Float32Array(sladowMax),
    alb: new Float32Array(sladowMax * 3), ziarno: new Float32Array(sladowMax), gorace: new Float32Array(sladowMax),
    odstep: new Float32Array(sladowMax), ostT: new Float32Array(sladowMax), narost: new Float32Array(sladowMax),
    glowa: new Float64Array(sladowMax * 3), maGlowe: new Uint8Array(sladowMax),
  };
  let czas = 0;
  let nastSlad = 0;
  /**
   * Nowy ślad: pół szerokości w0 → w1 [j.], życie punktu [s], gęstość, albedo, gorący początek (0…1), odstęp punktów [j.], styl i długość
   * [j.], na której ślad narasta od swojego początku (0 — wstęga zaczyna się od razu pełna).
   */
  function slad(w0, w1, zycie, gest, ar, ag, ab, gorace = 0.6, odstep = 12, styl = 0, narost = 0) {
    let k = -1;
    for (let q = 0; q < sladowMax; q++) { const c = (nastSlad + q) % sladowMax; if (!SL.zyje[c]) { k = c; break; } }
    if (k < 0) k = nastSlad;
    nastSlad = (k + 1) % sladowMax;
    SL.zyje[k] = 1; SL.aktywny[k] = 1; SL.n[k] = 0; SL.p0[k] = 0;
    SL.w0[k] = w0; SL.w1[k] = w1; SL.zycie[k] = zycie; SL.gest[k] = gest;
    SL.alb[3 * k] = ar; SL.alb[3 * k + 1] = ag; SL.alb[3 * k + 2] = ab; SL.ziarno[k] = losuj(); SL.gorace[k] = gorace; SL.odstep[k] = odstep;
    SL.ostT[k] = -1e9; SL.maGlowe[k] = 0; SL.styl[k] = styl; SL.narost[k] = narost;
    return k;
  }
  function glowaSladu(k, x, y, z) {
    if (k < 0 || !SL.aktywny[k]) return;
    SL.glowa[3 * k] = x; SL.glowa[3 * k + 1] = y; SL.glowa[3 * k + 2] = z; SL.maGlowe[k] = 1;
  }
  function punktSladu(k, x, y, z, wymus = false, odstep = 0) {
    if (k < 0 || !SL.aktywny[k]) return;
    const n = SL.n[k], p0 = SL.p0[k];
    let dl = 0;
    if (n > 0) {
      const ip = k * KS + (p0 + n - 1) % KS;
      const dx = x - SL.pt[3 * ip], dy = y - SL.pt[3 * ip + 1], dz = z - SL.pt[3 * ip + 2];
      const d2 = dx * dx + dy * dy + dz * dz;
      const od = odstep > 0 ? odstep : SL.odstep[k];
      if (d2 < 1e-8 || (!wymus && d2 < od * od && czas - SL.ostT[k] < 0.05)) return;
      dl = SL.sDl[ip] + Math.sqrt(d2);
    }
    let q;
    if (n < KS) { q = (p0 + n) % KS; SL.n[k] = n + 1; } else { q = p0; SL.p0[k] = (p0 + 1) % KS; }
    const b = k * KS + q;
    SL.pt[3 * b] = x; SL.pt[3 * b + 1] = y; SL.pt[3 * b + 2] = z; SL.tUr[b] = czas; SL.sDl[b] = dl;
    SL.ostT[k] = czas;
  }
  const koniecSladu = (k) => { if (k >= 0) { SL.aktywny[k] = 0; SL.maGlowe[k] = 0; } };

  // ── POŚWIATY (addytywne): (ax, ay, az, pół szerokości) (bx, by, bz, jasność) (r, g, b, rodzaj: 0 płomień, 1 łuk, 2 kula)
  //    Pozycje wpisane od razu względem początku klatki (`poczatek` z poprzedniego `klatka` — ten sam, co grupa).
  const REK_P = 12;
  const PW = geometriaInstancji(poswiatMax, REK_P, ['iPwA', 'iPwB', 'iPwC'], -0.6, 1.6);
  const vPUv = varyingProperty('vec2', 'vBmPwUv');
  const vPC = varyingProperty('vec4', 'vBmPwC');
  const vPJ = varyingProperty('vec3', 'vBmPwJ');
  const matP = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
  matP.name = 'Bomby — poświaty';
  matP.forceSinglePass = true;
  blendAddytywnePremul(matP);
  matP.vertexNode = Fn(() => {
    const A = attribute('iPwA', 'vec4'), B = attribute('iPwB', 'vec4');
    const x = float(positionGeometry.x).toVar('pwX');
    const y = float(positionGeometry.y).toVar('pwY');
    const os = vec3(B.xyz.sub(A.xyz)).toVar('pwOs');
    const dl = float(length(os)).toVar('pwDl');
    const zero = float(smoothstep(1e-3, 2e-3, dl)).toVar('pwZero');
    const kier = vec3(normalize(mix(normalize(cross(uKierKam, vec3(0.31, 0.7, 0.2))), os.div(max(dl, 1e-3)), zero))).toVar('pwKier');
    const bok = vec3(normalize(cross(kier, A.xyz.sub(uOko)).add(vec3(0, 0, 1e-6)))).toVar('pwBok');
    const xc = float(clamp(x, 0, 1)).toVar('pwXc');
    const wzdl = float(xc.mul(dl).add(x.sub(xc).mul(A.w).mul(1.7))).toVar('pwWzdl');
    const P = vec3(A.xyz.add(kier.mul(wzdl)).add(bok.mul(y.mul(A.w)))).toVar('pwP');
    vPUv.assign(vec2(wzdl, y));
    const C = attribute('iPwC', 'vec4');
    vPC.assign(C);
    vPJ.assign(vec3(B.w, dl, A.w));
    const pv = vec4(modelViewMatrix.mul(vec4(P, 1))).toVar('pwPv');
    // Małe światła wysuwamy z kadłuba. Szeroki błysk (3) przesuwamy wzdłuż promienia do oka:
    // sam ruch w Z w perspektywie odsuwałby łunę od detonacji na brzegu kadru, a z bliska wchodził za oko.
    const k = float(clamp(A.w.div(max(pv.z.negate(), 1)), 0, 0.27)).toVar('pwDoOka');
    const wysuniete = vec3(pv.xy, pv.z.add(A.w));
    const poz = C.w.greaterThan(2.5).select(pv.xyz.mul(float(1).sub(k)), wysuniete);
    return cameraProjectionMatrix.mul(vec4(C.w.greaterThan(3.5).select(pv.xyz, poz), 1));
  })();
  matP.fragmentNode = Fn(() => {
    const s = float(vPUv.x).toVar('pwS');
    const y = float(vPUv.y).toVar('pwY2');
    const dl = float(max(vPJ.y, 1e-3)).toVar('pwDl2');
    const w = float(max(vPJ.z, 1e-3)).toVar('pwW');
    const ds = float(max(max(s.negate(), s.sub(dl)), 0).div(w)).toVar('pwDs');
    const rodz = float(vPC.w).toVar('pwRodz');
    const wyj = vec3(0).toVar('pwWyj');
    If(rodz.greaterThan(4.5), () => {
      // 5 + ziarno — rozżarzony gaz z kuli ognia. Zmienna gęstość i strzępienie brzegów.
      const u = clamp(s.div(dl), 0, 1), z = rodz.sub(5);
      const n = texture(szum, vec2(u.mul(0.38).add(z), y.mul(0.11).sub(uCzas.mul(0.09)))).level(0).toVar();
      const r = length(vec2(y.mul(u.mul(1.7).add(1)), ds)).add(n.r.sub(0.5).mul(0.49));
      const ksztalt = float(1).sub(smoothstep(0.04, 0.83, r));
      const kolor = mix(vPC.xyz, vec3(1, 0.34, 0.028), n.g.mul(ksztalt));
      wyj.assign(kolor.mul(ksztalt).mul(n.b.mul(0.86).add(0.14)).mul(vPJ.x));
    }).ElseIf(rodz.greaterThan(3.5), () => {
      // Struga napędu. Biały rdzeń w kilku przewężeniach, dłuższa barwna otoczka.
      // Jawny poziom tekstury w gałęzi zależnej od instancji (bez pochodnych w niejednolitym przepływie).
      const u = clamp(s.div(dl), 0, 1).toVar();
      const n = texture(szum, vec2(u.mul(0.29).sub(uCzas.mul(0.53)), y.mul(0.09))).level(0).toVar();
      const fala = cos(u.mul(31).sub(uCzas.mul(4.5)).add(n.r.mul(0.7))).toVar();
      const zw = float(1).sub(u.mul(0.83)).mul(fala.mul(0.15).add(0.96));
      const r = y.add(n.g.sub(0.5).mul(0.16).mul(u)).div(zw).toVar();
      const rr = r.mul(r).add(ds.mul(ds).mul(3)).toVar();
      const serce = exp(rr.mul(-13)).mul(float(1).sub(smoothstep(0.04, 0.62, u))).mul(fala.mul(0.22).add(0.78));
      const otoczka = exp(rr.mul(-4.6)).mul(n.b.mul(0.44).add(0.51));
      const przyDyszy = float(1).sub(smoothstep(0.0, 1.0, u));
      wyj.assign(vec3(0.94, 0.96, 1).mul(serce).add(vPC.xyz.mul(otoczka)).mul(przyDyszy).mul(vPJ.x));
    }).ElseIf(rodz.lessThan(0.5), () => {
      const u = float(clamp(s.div(dl), 0, 1)).toVar('pwU');
      const zw = float(mix(float(1), float(0.3), u)).toVar('pwZw');
      const r = float(length(vec2(ds, y.div(zw)))).toVar('pwR');
      const rdzen = float(exp(r.mul(r).mul(-3.5))).toVar('pwRd');
      const ot = float(exp(r.mul(r).mul(-0.8)).mul(0.22)).toVar('pwOt');
      const zan = float(pow(float(1).sub(u), 1.4).mul(0.9).add(0.1)).toVar('pwZan');
      const biel = float(smoothstep(0.55, 1.0, rdzen).mul(smoothstep(0.55, 0.0, u))).toVar('pwBiel');
      wyj.assign(mix(vPC.xyz, vec3(1.0, 0.96, 0.88), biel).mul(rdzen.add(ot)).mul(zan).mul(vPJ.x));
    }).ElseIf(rodz.lessThan(1.5), () => {
      const r = float(length(vec2(ds, y))).toVar('pwRl');
      const rd = float(exp(r.mul(r).mul(-7.0))).toVar('pwRdl');
      const ot = float(exp(r.mul(r).mul(-1.1)).mul(0.3)).toVar('pwOtl');
      wyj.assign(mix(vPC.xyz, vec3(1), smoothstep(0.5, 1.0, rd)).mul(rd.add(ot)).mul(vPJ.x));
    }).Else(() => {
      // gauss wygaszony do zera przy brzegu kwadu (r = 1): duża, jasna łuna błysku bez widocznej krawędzi kwadu
      const r = float(length(vec2(ds, y))).toVar('pwRk');
      const k = float(exp(r.mul(r).mul(-2.2)).mul(float(1).sub(smoothstep(0.62, 1.0, r)))).toVar('pwKk');
      // Rozbłysk ma osobne białe jądro, jego łuna zachowuje barwę aż do środka.
      const biel = rodz.greaterThan(2.5).select(float(0), smoothstep(0.7, 1.0, k).mul(0.6));
      wyj.assign(mix(vPC.xyz, vec3(1), biel).mul(k).mul(vPJ.x));
    });
    return vec4(wyj, clamp(max(wyj.r, max(wyj.g, wyj.b)), 0, 1));
  })();
  const siatkaP = new THREE.Mesh(PW.geo, matP);
  siatkaP.name = 'Bomby — poświaty';
  siatkaP.frustumCulled = false;
  siatkaP.renderOrder = 42;
  let nP = 0;
  const pocz = new Float64Array(3);          // początek klatki (układ fizyki) — pozycje poświat i kadłubków względem niego
  /** Poświata tej klatki: odcinek (a → b, układ fizyki), pół szerokości, barwa, jasność HDR, rodzaj (0 płomień, 1 łuk, 2 kula, 3 błysk, 4 struga). */
  function swiatlo(ax, ay, az, bx, by, bz, szer, r, g, b, jasn, rodz = 0) {
    if (nP >= poswiatMax) return;
    const o = REK_P * nP++, d = PW.dane;
    d[o] = ax - pocz[0]; d[o + 1] = ay - pocz[1]; d[o + 2] = az - pocz[2]; d[o + 3] = szer;
    d[o + 4] = bx - pocz[0]; d[o + 5] = by - pocz[1]; d[o + 6] = bz - pocz[2]; d[o + 7] = jasn;
    d[o + 8] = r; d[o + 9] = g; d[o + 10] = b; d[o + 11] = rodz;
  }

  // ── KADŁUBKI: walec z nosem wzdłuż +X (długość 1 od −0,5 do 0,5, promień 1), oświetlony
  const REK_B = 12;
  const kad = (() => {
    const walec = new THREE.CylinderGeometry(1, 1, 0.78, 8, 1, false);
    walec.rotateZ(-Math.PI / 2);
    walec.translate(0.39 - 0.5, 0, 0);
    const nos = new THREE.ConeGeometry(1, 0.22, 8, 1, true);
    nos.rotateZ(-Math.PI / 2);
    nos.translate(0.78 + 0.11 - 0.5, 0, 0);
    const pos = [], nor = [], ind = [];
    for (const g of [walec, nos]) {
      const o = pos.length / 3;
      pos.push(...g.attributes.position.array);
      nor.push(...g.attributes.normal.array);
      for (const i of g.index.array) ind.push(o + i);
    }
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setIndex(ind);
    const dane = new Float32Array(REK_B * kadlubkowMax);
    const bufor = new THREE.InstancedInterleavedBuffer(dane, REK_B, 1);
    g.setAttribute('iKdA', new THREE.InterleavedBufferAttribute(bufor, 4, 0));
    g.setAttribute('iKdB', new THREE.InterleavedBufferAttribute(bufor, 4, 4));
    g.setAttribute('iKdC', new THREE.InterleavedBufferAttribute(bufor, 4, 8));
    g.instanceCount = 0;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
    g.boundingBox = new THREE.Box3(new THREE.Vector3(-1e7, -1e7, -1e7), new THREE.Vector3(1e7, 1e7, 1e7));
    return { geo: g, dane, bufor };
  })();
  const matB = new THREE.MeshStandardNodeMaterial({ roughness: 0.55, metalness: 0.35 });
  matB.name = 'Bomby — kadłubki';
  const vBC = varyingProperty('vec4', 'vBmKdC');
  matB.positionNode = Fn(() => {
    const A = attribute('iKdA', 'vec4'), B = attribute('iKdB', 'vec4');
    const ex = vec3(normalize(B.xyz.add(vec3(1e-6, 0, 0)))).toVar('kdEx');
    const pion = float(smoothstep(0.9, 0.97, abs(ex.z))).toVar('kdPion');
    const pom = vec3(mix(vec3(0, 0, 1), vec3(1, 0, 0), pion)).toVar('kdPom');
    const ey = vec3(normalize(cross(pom, ex))).toVar('kdEy');
    const ez = vec3(cross(ex, ey)).toVar('kdEz');
    const p = vec3(positionGeometry).toVar('kdP');
    const nl = vec3(normalGeometry).toVar('kdN');
    normalLocal.assign(normalize(ex.mul(nl.x).add(ey.mul(nl.y)).add(ez.mul(nl.z))));
    vBC.assign(attribute('iKdC', 'vec4'));
    return A.xyz.add(ex.mul(p.x.mul(A.w))).add(ey.mul(p.y.mul(B.w))).add(ez.mul(p.z.mul(B.w)));
  })();
  matB.colorNode = vec4(vBC.xyz, 1);
  matB.emissiveNode = vBC.xyz.mul(vBC.w);
  const siatkaB = new THREE.Mesh(kad.geo, matB);
  siatkaB.name = 'Bomby — kadłubki';
  siatkaB.frustumCulled = false;
  siatkaB.castShadow = false;
  siatkaB.receiveShadow = false;
  let nB = 0;
  /** Kadłubek: środek, kierunek nosa, długość, promień. Ostatnie pola: klasyczny RGB i emisja lub klawisz, ciąg, żar pasów, rezerwa. */
  function kadlubek(x, y, z, dx, dy, dz, dl, promien, r, g, b, em = 0) {
    if (nB >= kadlubkowMax) return;
    const o = REK_B * nB++, d = kad.dane;
    d[o] = x - pocz[0]; d[o + 1] = y - pocz[1]; d[o + 2] = z - pocz[2]; d[o + 3] = dl;
    d[o + 4] = dx; d[o + 5] = dy; d[o + 6] = dz; d[o + 7] = promien;
    d[o + 8] = r; d[o + 9] = g; d[o + 10] = b; d[o + 11] = em;
  }

  const korpusy = utworzKadlubki3D(kad.geo, uSlonceW);
  grupa.add(siatkaS, siatkaK, siatkaP, siatkaB, korpusy);

  const stat = { kleby: 0, segmenty: 0, slady: 0, poswiaty: 0, kadlubki: 0 };
  /** Pół szerokości wstęgi w wieku w [s]: od w0, rozrost do w1 (1 − e^(−w / 0,9)). */
  const szerokosc = (k, w) => SL.w0[k] + (SL.w1[k] - SL.w0[k]) * (1 - Math.exp(-Math.max(0, w) / 0.9));
  /** Krycie punktu w wieku w: narasta 0,04 s, gaśnie od 45 % życia. */
  const alfa = (k, w) => {
    const z = SL.zycie[k];
    const a = Math.min(1, Math.max(0, w) / 0.04);
    const b = 1 - Math.min(1, Math.max(0, (w - 0.45 * z) / (0.55 * z)));
    return a * b * b;
  };
  // Typ śladu odpowiada klawiszowi. Punkty zostają w tej samej puli podczas zmiany F2.
  // W salwie nakłada się nawet 57 smug — krycie pojedynczej nitki szybko opada po zapłonie.
  const czasZaniku = (styl) => styl === 3 ? 1.65 : styl === 6 ? 1.55 : 2.25;
  function barwaSladu(k, wA, wB, d, o) {
    const styl = nowe ? SL.styl[k] : 0;
    if (!styl) {
      d[o + 19] = SL.gorace[k] * Math.max(0, 1 - wB / 0.22);
      d[o + 20] = SL.alb[3 * k]; d[o + 21] = SL.alb[3 * k + 1]; d[o + 22] = SL.alb[3 * k + 2]; d[o + 23] = SL.gest[k];
      return;
    }
    const salwa = styl === 3, jon = styl === 6;
    const stygnie = salwa ? 0.17 : jon ? 0.95 : 0.46;
    const zanik = czasZaniku(styl);
    const a = Math.max(0, 1 - wA / zanik), b = Math.max(0, 1 - wB / zanik);
    const m = SL.narost[k];
    d[o + 11] *= a * a * (m > 0 ? Math.min(1, d[o + 16] / m) : 1);
    d[o + 15] *= b * b * (m > 0 ? Math.min(1, d[o + 17] / m) : 1);
    d[o + 19] = styl;
    d[o + 20] = Math.max(0, 1 - wA / stygnie);
    d[o + 21] = Math.max(0, 1 - wB / stygnie);
    d[o + 22] = 0.18 + (1 - b) * 0.68;
    d[o + 23] = SL.gest[k] * (salwa ? 0.38 : jon ? 1.25 : 0.95);
  }
  /** Punkt śladu i względem początku klatki → d[o..o+2] (w próżni punkt stoi — bez wiatru i unoszenia). */
  const pozycjaPunktu = (i, d, o) => {
    d[o] = SL.pt[3 * i] - pocz[0]; d[o + 1] = SL.pt[3 * i + 1] - pocz[1]; d[o + 2] = SL.pt[3 * i + 2] - pocz[2];
  };

  /**
   * Początek następnej klatki (przed wpisaniem poświat i kadłubków): punkt odniesienia buforów (układ fizyki, przy
   * kamerze) — ten sam, który właściciel stawia w `grupa.position`.
   */
  let nowe = false;
  function poczatekKlatki(x, y, z, lot3D = false) { pocz[0] = x; pocz[1] = y; pocz[2] = z; nowe = lot3D; }

  /**
   * Klatka (po wpisaniu poświat i kadłubków tej klatki): ruch kłębów i śladów, dane instancji, kłęby od tyłu.
   * kamera: { przod, prawo, gora (baza w świecie), oko [3] (układ fizyki) }, slonce — kierunek KU słońcu (świat).
   */
  function klatka(dt, kamera, slonce, uplyw = dt) {
    czas += dt;
    uCzas.value = czas;
    const P = kamera.przod, Rr = kamera.prawo, U = kamera.gora;
    uKierKam.value.set(P[0], P[1], P[2]);
    if (slonce) {
      uSlonceS.value.set(slonce[0], slonce[1], slonce[2]).normalize();
      const s = uSlonceS.value;
      // widok: x — prawo, y — góra, z — do kamery (−przód)
      uSlonceW.value.set(s.x * Rr[0] + s.y * Rr[1] + s.z * Rr[2], s.x * U[0] + s.y * U[1] + s.z * U[2], -(s.x * P[0] + s.y * P[1] + s.z * P[2]));
    }
    const ox = kamera.oko[0], oy = kamera.oko[1], oz = kamera.oko[2];
    uOko.value.set(ox - pocz[0], oy - pocz[1], oz - pocz[2]);
    let n = 0;
    for (let k = 0; k < KP.n; k++) {
      if (KP.zycie[k] <= 0) continue;
      // Kłęby z kasety lecą bez oporu, dokładnie w czasie błysku nawet po długiej klatce.
      const krok = KP.pelnyKrok[k] ? uplyw : dt;
      KP.wiek[k] += krok;
      if (KP.wiek[k] >= KP.zycie[k]) { KP.zycie[k] = -1; continue; }
      if (KP.wiek[k] < 0) continue;
      const b = 3 * k;
      const tl = Math.exp(-KP.opor[k] * krok);
      KP.v[b] *= tl; KP.v[b + 1] *= tl; KP.v[b + 2] *= tl;
      KP.p[b] += KP.v[b] * krok; KP.p[b + 1] += KP.v[b + 1] * krok; KP.p[b + 2] += KP.v[b + 2] * krok;
      const ex = KP.p[b] - ox, ey = KP.p[b + 1] - oy, ez = KP.p[b + 2] - oz;
      glebK[k] = ex * ex + ey * ey + ez * ez;
      kolejK[n++] = k;
    }
    sortujOdTylu(kolejK, n, glebK);
    const d = K.dane;
    for (let q = 0; q < n; q++) {
      const k = kolejK[q], b = 3 * k;
      const t = KP.wiek[k] / KP.zycie[k];
      const e = KP.rosnie[k] ? 1 - (1 - t) * (1 - t) * (1 - t) : Math.sqrt(t);
      const o = REK_K * q;
      d[o] = KP.p[b] - pocz[0]; d[o + 1] = KP.p[b + 1] - pocz[1]; d[o + 2] = KP.p[b + 2] - pocz[2]; d[o + 3] = KP.r0[k] + (KP.r1[k] - KP.r0[k]) * e;
      d[o + 4] = t; d[o + 5] = KP.ziarno[k]; d[o + 6] = KP.gest[k]; d[o + 7] = KP.zar[k];
      d[o + 8] = KP.alb[b]; d[o + 9] = KP.alb[b + 1]; d[o + 10] = KP.alb[b + 2]; d[o + 11] = 0;
      d[o + 12] = KP.zk[b]; d[o + 13] = KP.zk[b + 1]; d[o + 14] = KP.zk[b + 2]; d[o + 15] = 0;
      // F2 zmienia również kłęby powstałe przed przełączeniem, bez powtórnego losowania.
      if (nowe && KP.czapa[k]) {
        d[o + 6] *= 0.66;
        if (KP.zar[k] > 1) d[o + 7] *= 0.42;
        d[o + 13] = 0.15; d[o + 14] = 0.016;
      }
    }
    K.geo.instanceCount = n;
    if (n) zbierzZakres(K.bufor, 0, REK_K * n);
    stat.kleby = n;

    // smugi: odcinki między kolejnymi punktami żywych śladów
    let s = 0, slady = 0;
    const e = S.dane;
    for (let k = 0; k < sladowMax; k++) {
      if (!SL.zyje[k]) continue;
      const nk = SL.n[k], p0 = SL.p0[k], zycie = SL.zycie[k];
      const najm = nk ? SL.tUr[k * KS + (p0 + nk - 1) % KS] : czas;
      if (!SL.aktywny[k] && czas - najm >= zycie) { SL.zyje[k] = 0; continue; }
      slady++;
      const start = s, widocznosc = nowe && SL.styl[k] ? czasZaniku(SL.styl[k]) : zycie;
      for (let q = 0; q + 1 < nk; q++) {
        if (s >= segMax) break;
        const i0 = k * KS + (p0 + q) % KS, i1 = k * KS + (p0 + q + 1) % KS;
        const wA = czas - SL.tUr[i0], wB = czas - SL.tUr[i1];
        if (wB >= widocznosc) continue;
        const iP = q > 0 ? k * KS + (p0 + q - 1) % KS : i0;
        const iN = q + 2 < nk ? k * KS + (p0 + q + 2) % KS : i1;
        const o = REK_S * s++;
        pozycjaPunktu(i0, e, o);
        e[o + 3] = szerokosc(k, wA);
        pozycjaPunktu(i1, e, o + 4);
        e[o + 7] = szerokosc(k, wB);
        e[o + 8] = SL.pt[3 * i1] - SL.pt[3 * iP]; e[o + 9] = SL.pt[3 * i1 + 1] - SL.pt[3 * iP + 1]; e[o + 10] = SL.pt[3 * i1 + 2] - SL.pt[3 * iP + 2];
        e[o + 11] = alfa(k, wA);
        e[o + 12] = SL.pt[3 * iN] - SL.pt[3 * i0]; e[o + 13] = SL.pt[3 * iN + 1] - SL.pt[3 * i0 + 1]; e[o + 14] = SL.pt[3 * iN + 2] - SL.pt[3 * i0 + 2];
        e[o + 15] = alfa(k, wB);
        e[o + 16] = SL.sDl[i0]; e[o + 17] = SL.sDl[i1]; e[o + 18] = SL.ziarno[k];
        barwaSladu(k, wA, wB, e, o);
      }
      if (SL.maGlowe[k] && SL.aktywny[k] && nk > 0 && s < segMax) {
        const iL = k * KS + (p0 + nk - 1) % KS, iP = nk > 1 ? k * KS + (p0 + nk - 2) % KS : iL;
        const gx = SL.glowa[3 * k], gy = SL.glowa[3 * k + 1], gz = SL.glowa[3 * k + 2];
        const dx = gx - SL.pt[3 * iL], dy = gy - SL.pt[3 * iL + 1], dz = gz - SL.pt[3 * iL + 2];
        const dl = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (dl < 1e-4) continue;
        const wL = czas - SL.tUr[iL];
        const o = REK_S * s++;
        pozycjaPunktu(iL, e, o);
        e[o + 3] = szerokosc(k, wL);
        e[o + 4] = gx - pocz[0]; e[o + 5] = gy - pocz[1]; e[o + 6] = gz - pocz[2]; e[o + 7] = SL.w0[k];
        e[o + 8] = gx - SL.pt[3 * iP]; e[o + 9] = gy - SL.pt[3 * iP + 1]; e[o + 10] = gz - SL.pt[3 * iP + 2];
        e[o + 11] = alfa(k, wL);
        if (s - 1 > start) {
          e[o - REK_S + 12] = e[o + 8]; e[o - REK_S + 13] = e[o + 9]; e[o - REK_S + 14] = e[o + 10];
        }
        e[o + 12] = dx; e[o + 13] = dy; e[o + 14] = dz;
        e[o + 15] = 0;
        e[o + 16] = SL.sDl[iL]; e[o + 17] = SL.sDl[iL] + dl; e[o + 18] = SL.ziarno[k];
        barwaSladu(k, wL, 0, e, o);
      }
    }
    S.geo.instanceCount = s;
    if (s) zbierzZakres(S.bufor, 0, REK_S * s);
    stat.segmenty = s; stat.slady = slady;

    PW.geo.instanceCount = nP;
    if (nP) zbierzZakres(PW.bufor, 0, REK_P * nP);
    stat.poswiaty = nP;
    nP = 0;
    kad.geo.instanceCount = nowe ? 0 : nB;
    korpusy.geometry.instanceCount = nowe ? nB : 0;
    if (nB) zbierzZakres(kad.bufor, 0, REK_B * nB);
    stat.kadlubki = nB;
    nB = 0;
  }

  /** Światło kuli ognia na dymie: punkt (układ fizyki), barwa × moc, zasięg; moc 0 — gaśnie. */
  function zarKuli(x, y, z, r, g, b, zasieg) {
    uZarPoz.value.set(x - pocz[0], y - pocz[1], z - pocz[2]);
    uZarKol.value.set(r, g, b);
    uZarR.value = Math.max(200, zasieg);
  }

  return {
    siatki: [siatkaS, siatkaK, siatkaP, siatkaB, korpusy],
    szum, uniformy: { uZarPoz, uZarKol, uZarR, uKierKam, uSlonceW, uSlonceS, uCzas, uOtoczenie },
    kleb, klebZRekordu, slad, punktSladu, glowaSladu, koniecSladu, swiatlo, kadlubek, zarKuli, poczatekKlatki, klatka,
    get czas() { return czas; },
    get aktywne() { return stat.kleby + stat.segmenty > 0 || SL.zyje.some((x) => x); },
    wyczysc() {
      KP.zycie.fill(-1);
      SL.zyje.fill(0); SL.aktywny.fill(0);
      nP = 0; nB = 0;
      for (const g of [K.geo, S.geo, PW.geo, kad.geo, korpusy.geometry]) g.instanceCount = 0;
      stat.kleby = stat.segmenty = stat.slady = stat.kadlubki = stat.poswiaty = 0;
      uZarKol.value.set(0, 0, 0);
    },
    stats: (out = {}) => Object.assign(out, stat),
  };
}
