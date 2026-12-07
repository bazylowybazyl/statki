// Lot Bellatorem nad miastem — PRYMITYWY OBRAZU RAKIET I BOMB (TSL, cząstki na CPU): kłęby, smugi dymu, poświaty,
// kadłubki. Jeden graf na rodzaj, dane instancji w buforach z przeplotem (wysyłka zakresem — `zbierzZakres`), pule
// stałej wielkości (pierścień), bez alokacji w klatce, los z ziarna (bez Math.random).
//
//  - KŁĘBY: kwad do kamery (rzut prostokątny pochylony — wszystkie równoległe), kształt z tekstury szumu (brzeg
//    i wnętrze, obrót z ziarna), światło: słońce strony (zawinięty Lambert na sferze kłębu), niebo, ŚWIATŁO KULI OGNIA
//    (punkt i barwa — `uniformy.uZarPoz / uZarKol`: dym nad wybuchem świeci od spodu), ŻAR wewnętrzny (czapa grzyba,
//    kula ognia stygnąca w dym). Mieszanie premultiplied (1, 1 − a): żar dokłada światło, dym zasłania. Kolejność od
//    tyłu co klatkę (sortowanie Shella po głębi — bez alokacji; duże kłęby grzyba nachodzą na siebie).
//  - SMUGI DYMU: ślad rakiety / bomby = lista punktów (pozycja, chwila); wstęga między kolejnymi punktami zwrócona do
//    kamery, bok w punkcie z ŚREDNIEJ stycznej sąsiednich odcinków (kolejne odcinki dzielą krawędź — bez szpar
//    i nakładek), szerokość rośnie z wiekiem punktu, punkt unosi się i dryfuje z wiatrem; gorący początek przy dyszy.
//  - POŚWIATY (addytywne, HDR): odcinek z zaokrąglonymi końcami — płomień dyszy (jasny i szeroki przy dyszy, zwęża się),
//    łuk wyładowania (cienki, równy), kula (światło pozycyjne, łuna); wpisywane co klatkę od zera (tryb natychmiastowy).
//  - KADŁUBKI: rakiety i bomby — walec z nosem, oświetlony (MeshStandardNodeMaterial), oś z kierunku lotu.
import * as THREE from 'three/webgpu';
import {
  Fn, If, attribute, positionGeometry, normalGeometry, normalLocal, uniform, float, vec2, vec3, vec4, max, mix, smoothstep,
  exp, abs, normalize, cross, length, clamp, dot, sqrt, sin, cos, pow, texture, varyingProperty, cameraViewMatrix,
  cameraProjectionMatrix,
} from 'three/tsl';
import { zbierzZakres } from '../../src/3d/zakresyWysylki.js';
import { blendAddytywnePremul } from '../../src/3d/tsl/mieszanie.js';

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

// ─────────────────────────────────────────────────────────────────────────────────────────── szum

/**
 * Tekstura szumu (czysta funkcja danych — test w Node): N × N RGBA8, zawijana; R — fBm 4 oktawy (komórka N / 8),
 * G — fBm 4 oktawy (inne ziarno, N / 16), B — „kłęby” (1 − |2 fBm − 1|, N / 8), A — fBm drobny (N / 32).
 */
export function danePolaSzumu(N = 256, ziarno = 4242) {
  const losuj = los(ziarno);
  const siatka = (k) => { const a = new Float32Array(k * k); for (let i = 0; i < a.length; i++) a[i] = losuj(); return a; };
  // na kanał siatki wartości 8…256 (oktawy) — zawijanie co bok tekstury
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
  t.name = 'efekty — szum';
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
  // AGENT: sfera i pudło z góry — three przy `sortObjects` liczy `computeBoundingSphere` przy pierwszym rysunku; pozycje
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

// ─────────────────────────────────────────────────────────────────────────────────────────── efekty

/**
 * o: { scena, U (uniformy materiałów miasta: uNoc), slonce () → THREE.Vector3 (kierunek KU słońcu, świat), ziarno }.
 * Wynik: { siatki, kleb(…), slad(…), punktSladu(…), koniecSladu(k), swiatlo(…), kadlubek(…), uniformy (światło kuli
 * ognia: uZarPoz, uZarKol, uZarR), klatka(dt, kamera), rozgrzewka() → przywróć, wyczysc(), stats() }.
 */
export function utworzEfektyDymu({ scena, U, slonce = null, ziarno = 777, kulMax = 4096, sladowMax = 128, punktowSladu = 96, poswiatMax = 1024, kadlubkowMax = 128 }) {
  const losuj = los(ziarno);
  const szum = teksturaSzumu();
  const uDzien = float(1).sub(U.uNoc);
  const uKierKam = uniform(new THREE.Vector3(0, 0, -1)).setName('uEfKierKam');
  const uSlonceW = uniform(new THREE.Vector3(0, 0, 1)).setName('uEfSlonceW');       // ku słońcu, w widoku
  const uSlonceS = uniform(new THREE.Vector3(0, 0, 1)).setName('uEfSlonceS');       // ku słońcu, w świecie
  // ŚWIATŁO KULI OGNIA (bomby): pozycja w świecie, barwa × moc, zasięg [m] (bez wybuchu — barwa 0)
  const uZarPoz = uniform(new THREE.Vector3(0, 0, -1e6)).setName('uEfZarPoz');
  const uZarKol = uniform(new THREE.Vector3(0, 0, 0)).setName('uEfZarKol');
  const uZarR = uniform(500).setName('uEfZarR');
  const uCzas = uniform(0).setName('uEfCzas');

  // ── KŁĘBY: (x, y, z, r) (t, ziarno, gęstość, żar) (albedo rgb, 0) (barwa żaru rgb, 0)
  const REK_K = 16;
  const K = geometriaInstancji(kulMax, REK_K, ['iKlA', 'iKlB', 'iKlC', 'iKlD']);
  const vKUv = varyingProperty('vec2', 'vKlUv');
  const vKB = varyingProperty('vec4', 'vKlB');
  const vKC = varyingProperty('vec4', 'vKlC');
  const vKD = varyingProperty('vec4', 'vKlD');
  const vKZar = varyingProperty('vec4', 'vKlZar');       // światło kuli ognia w punkcie: kierunek (widok), moc
  const matK = new THREE.NodeMaterial();
  matK.name = 'Efekty — kłęby';
  mieszaniePremul(matK);
  matK.vertexNode = Fn(() => {
    const A = attribute('iKlA', 'vec4');
    const B = attribute('iKlB', 'vec4');
    const C = vec2(positionGeometry.x, positionGeometry.y).toVar('klC');
    const pv = vec4(cameraViewMatrix.mul(vec4(A.xyz, 1))).toVar('klPv');
    // światło kuli ognia (punkt świata → widok): kierunek i moc z odległości (zasięg uZarR)
    const zv = vec4(cameraViewMatrix.mul(vec4(uZarPoz, 1))).toVar('klZv');
    const dz = vec3(zv.xyz.sub(pv.xyz)).toVar('klDz');
    const dl = float(length(dz)).toVar('klDl');
    const q = float(dl.div(uZarR)).toVar('klQ');
    vKZar.assign(vec4(dz.div(max(dl, 1e-3)), float(1).div(q.mul(q).add(0.35))));
    vKUv.assign(C);
    vKB.assign(B);
    vKC.assign(attribute('iKlC', 'vec4'));
    vKD.assign(attribute('iKlD', 'vec4'));
    // obrót kwadu z ziarna; wysunięty ku kamerze o 0,8 r (kłąb przy ścianie / gruncie nie chowa się w nich)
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
    // kształt z szumu: brzeg (dwie skale), wnętrze; płynie z czasem życia
    const s1 = vec4(texture(szum, vKUv.mul(0.23).add(vec2(z.mul(7.31), z.mul(3.17))).add(vec2(t.mul(0.05), t.mul(-0.035))))).toVar('klS1');
    const s2 = vec4(texture(szum, vKUv.mul(0.61).add(vec2(z.mul(5.9), z.mul(1.3))).sub(vec2(t.mul(0.09), 0)))).toVar('klS2');
    const brzeg = float(d.add(s1.r.sub(0.5).mul(0.62)).add(s2.a.sub(0.5).mul(0.22))).toVar('klBrzeg');
    const ksztalt = float(float(1).sub(smoothstep(0.42, 1.0, brzeg))).toVar('klKszt');
    const wnetrze = float(mix(float(0.55), float(1.15), s1.b)).toVar('klWn');
    const narast = float(smoothstep(0.0, 0.07, t).mul(float(1).sub(smoothstep(0.55, 1.0, t)))).toVar('klNar');
    const a = float(clamp(ksztalt.mul(wnetrze).mul(gest).mul(narast), 0, 1)).toVar('klA');
    // sfera kłębu w widoku (z grudkami z szumu) — światło słońca zawinięte, niebo, kula ognia
    const nz = float(sqrt(max(float(1).sub(d.mul(d)), 0.05))).toVar('klNz');
    const n = vec3(normalize(vec3(vKUv.mul(0.85).add(vec2(s2.r.sub(0.5), s2.g.sub(0.5)).mul(0.5)), nz))).toVar('klN');
    const slonceSw = float(clamp(dot(n, uSlonceW).mul(0.6).add(0.4), 0, 1)).toVar('klSl');
    const niebo = float(mix(float(0.32), float(0.55), n.y.mul(0.5).add(0.5))).toVar('klNb');
    const zarSw = vec3(uZarKol.mul(clamp(dot(n, vKZar.xyz).mul(0.5).add(0.5), 0, 1)).mul(vKZar.w)).toVar('klZs');
    const swiatlo = vec3(vec3(slonceSw.mul(1.05).add(niebo)).mul(mix(float(0.12), float(1.0), uDzien)).add(zarSw)).toVar('klSw');
    // żar wewnętrzny: najmocniej w środku kłębu, gaśnie z wiekiem (t) — barwa z rekordu
    const zarE = vec3(vKD.xyz.mul(zar).mul(smoothstep(1.05, 0.1, d.add(s1.g.sub(0.5).mul(0.5)))).mul(float(1).sub(t))).toVar('klZe');
    return vec4(vKC.xyz.mul(swiatlo).add(zarE).mul(a), a);
  })();
  const siatkaK = new THREE.Mesh(K.geo, matK);
  siatkaK.name = 'Efekty — kłęby';
  siatkaK.frustumCulled = false;
  siatkaK.renderOrder = 40;

  // pula kłębów (SoA)
  const KP = {
    n: kulMax, nast: 0,
    p: new Float32Array(3 * kulMax), v: new Float32Array(3 * kulMax), wiek: new Float32Array(kulMax), zycie: new Float32Array(kulMax).fill(-1),
    r0: new Float32Array(kulMax), r1: new Float32Array(kulMax), ziarno: new Float32Array(kulMax), gest: new Float32Array(kulMax),
    zar: new Float32Array(kulMax), alb: new Float32Array(3 * kulMax), zk: new Float32Array(3 * kulMax), opor: new Float32Array(kulMax),
    wypor: new Float32Array(kulMax), rosnie: new Uint8Array(kulMax), wiatr: new Float32Array(kulMax),
  };
  const glebK = new Float32Array(kulMax), kolejK = new Uint16Array(kulMax);

  /**
   * Kłąb: pozycja, prędkość, promień od r0 do r1 (`rosnie` 1 — szybko i potem wolno, 0 — jak √t), życie [s], gęstość
   * (krycie), albedo (r, g, b), żar (moc HDR) i jego barwa, opór [1/s], wypór [j/s²], opóźnienie [s], wiatr (0…1).
   */
  function kleb(x, y, z, vx, vy, vz, r0, r1, zycie, gest, ar, ag, ab, zar = 0, zr = 1, zg = 0.45, zb = 0.12, opor = 0.6, wypor = 0, opoznienie = 0, rosnie = 0, wiatr = 1) {
    const k = KP.nast;
    KP.nast = (k + 1) % KP.n;
    KP.p[3 * k] = x; KP.p[3 * k + 1] = y; KP.p[3 * k + 2] = z;
    KP.v[3 * k] = vx; KP.v[3 * k + 1] = vy; KP.v[3 * k + 2] = vz;
    KP.wiek[k] = -opoznienie; KP.zycie[k] = zycie; KP.r0[k] = r0; KP.r1[k] = r1; KP.ziarno[k] = losuj(); KP.gest[k] = gest;
    KP.alb[3 * k] = ar; KP.alb[3 * k + 1] = ag; KP.alb[3 * k + 2] = ab;
    KP.zar[k] = zar; KP.zk[3 * k] = zr; KP.zk[3 * k + 1] = zg; KP.zk[3 * k + 2] = zb;
    KP.opor[k] = opor; KP.wypor[k] = wypor; KP.rosnie[k] = rosnie; KP.wiatr[k] = wiatr;
    return k;
  }

  // ── SMUGI DYMU: (ax, ay, az, wA) (bx, by, bz, wB) (styczna A, alfa A) (styczna B, alfa B) (sA, sB, ziarno, gorąco)
  //    (albedo rgb, gęstość)
  const REK_S = 24;
  const segMax = sladowMax * (punktowSladu - 1);
  const S = geometriaInstancji(segMax, REK_S, ['iSdA', 'iSdB', 'iSdC', 'iSdD', 'iSdE', 'iSdF'], 0, 1);
  const vSUv = varyingProperty('vec2', 'vSdUv');
  const vSE = varyingProperty('vec4', 'vSdE');
  const vSF = varyingProperty('vec4', 'vSdF');
  const vSAl = varyingProperty('float', 'vSdAl');
  const vSS = varyingProperty('float', 'vSdS');
  const vSBok = varyingProperty('vec3', 'vSdBok');
  const matS = new THREE.NodeMaterial();
  matS.name = 'Efekty — smugi dymu';
  mieszaniePremul(matS);
  matS.vertexNode = Fn(() => {
    const A = attribute('iSdA', 'vec4'), B = attribute('iSdB', 'vec4');
    const Ct = attribute('iSdC', 'vec4'), Dt = attribute('iSdD', 'vec4');
    const E = attribute('iSdE', 'vec4');
    const x = float(positionGeometry.x).toVar('sdX');             // 0 — punkt A, 1 — punkt B
    const y = float(positionGeometry.y).toVar('sdY');             // −1 … 1 w poprzek
    const tA = vec3(normalize(Ct.xyz.add(vec3(1e-6, 0, 0)))).toVar('sdTa');
    const tB = vec3(normalize(Dt.xyz.add(vec3(1e-6, 0, 0)))).toVar('sdTb');
    const bokA = vec3(normalize(cross(tA, uKierKam).add(vec3(0, 0, 1e-6)))).toVar('sdBa');
    const bokB = vec3(normalize(cross(tB, uKierKam).add(vec3(0, 0, 1e-6)))).toVar('sdBb');
    const P = vec3(mix(A.xyz.add(bokA.mul(y.mul(A.w))), B.xyz.add(bokB.mul(y.mul(B.w))), x)).toVar('sdP');
    vSUv.assign(vec2(x, y));
    vSE.assign(E);
    vSF.assign(attribute('iSdF', 'vec4'));
    vSAl.assign(mix(Ct.w, Dt.w, x));
    vSS.assign(mix(E.x, E.y, x));
    vSBok.assign(mix(bokA, bokB, x));
    return cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(P, 1)));
  })();
  matS.fragmentNode = Fn(() => {
    const y = float(vSUv.y).toVar('sdFy');
    const s = float(vSS).toVar('sdFs');
    const z = float(vSE.z).toVar('sdFz');
    // kłęby wzdłuż śladu: szum po długości łuku (m) i w poprzek; brzeg miękki, poszarpany
    const n1 = vec4(texture(szum, vec2(s.mul(0.011).add(z.mul(3.7)), y.mul(0.16).add(z.mul(1.9)).add(uCzas.mul(0.012))))).toVar('sdN1');
    const n2 = vec4(texture(szum, vec2(s.mul(0.031).sub(uCzas.mul(0.02)), y.mul(0.37).add(z.mul(5.3))))).toVar('sdN2');
    const pop = float(abs(y).add(n1.r.sub(0.5).mul(0.55)).add(n2.a.sub(0.5).mul(0.25))).toVar('sdPop');
    const ksztalt = float(float(1).sub(smoothstep(0.35, 0.98, pop))).toVar('sdKs');
    // grudy wzdłuż śladu (duża skala): smuga rwie się na kłęby, nie jest równą rurką
    const grudy = float(texture(szum, vec2(s.mul(0.0045).add(z.mul(9.1)), z.mul(2.3))).g).toVar('sdGr');
    const a = float(clamp(ksztalt.mul(mix(float(0.45), float(1.3), n1.b)).mul(mix(float(0.45), float(1.25), grudy)).mul(vSAl).mul(vSF.w), 0, 1)).toVar('sdA');
    // światło: słońce z boku wstęgi (zawinięte), niebo; gorący początek przy dyszy
    const strona = float(dot(vSBok, uSlonceS)).toVar('sdStr');
    const sw = float(clamp(strona.mul(y).mul(0.35).add(0.75).add(n2.g.sub(0.5).mul(0.3)), 0.25, 1.2)).toVar('sdSw');
    const swiatlo = float(sw.mul(mix(float(0.14), float(1.0), uDzien)).add(0.12)).toVar('sdSwi');
    const gor = float(vSE.w.mul(smoothstep(1.0, 0.0, abs(y)))).toVar('sdGor');
    const e = vec3(vec3(1.0, 0.42, 0.1).mul(gor).mul(3.0)).toVar('sdE');
    return vec4(vSF.xyz.mul(swiatlo).add(e).mul(a), a);
  })();
  const siatkaS = new THREE.Mesh(S.geo, matS);
  siatkaS.name = 'Efekty — smugi dymu';
  siatkaS.frustumCulled = false;
  siatkaS.renderOrder = 38;

  // ślady: punkty w pierścieniu na ślad
  const KS = punktowSladu;
  const SL = {
    zyje: new Uint8Array(sladowMax), aktywny: new Uint8Array(sladowMax), n: new Uint16Array(sladowMax), p0: new Uint16Array(sladowMax),
    pt: new Float32Array(sladowMax * KS * 3), tUr: new Float32Array(sladowMax * KS), sDl: new Float32Array(sladowMax * KS),
    w0: new Float32Array(sladowMax), w1: new Float32Array(sladowMax), zycie: new Float32Array(sladowMax), gest: new Float32Array(sladowMax),
    alb: new Float32Array(sladowMax * 3), ziarno: new Float32Array(sladowMax), gorace: new Float32Array(sladowMax),
    odstep: new Float32Array(sladowMax), ostT: new Float32Array(sladowMax),
    // głowa śladu: bieżąca pozycja rakiety (odcinek od ostatniego punktu, bez luki za dyszą)
    glowa: new Float32Array(sladowMax * 3), maGlowe: new Uint8Array(sladowMax),
  };
  let czas = 0;
  let nastSlad = 0;
  /** Nowy ślad: pół szerokości w0 → w1 [m], życie punktu [s], gęstość, albedo, gorący początek (0…1), odstęp punktów [m]. */
  function slad(w0, w1, zycie, gest, ar, ag, ab, gorace = 0.6, odstep = 12) {
    let k = -1;
    for (let q = 0; q < sladowMax; q++) { const c = (nastSlad + q) % sladowMax; if (!SL.zyje[c]) { k = c; break; } }
    if (k < 0) k = nastSlad;                 // wszystkie zajęte — najstarszy w kolejce ustępuje
    nastSlad = (k + 1) % sladowMax;
    SL.zyje[k] = 1; SL.aktywny[k] = 1; SL.n[k] = 0; SL.p0[k] = 0;
    SL.w0[k] = w0; SL.w1[k] = w1; SL.zycie[k] = zycie; SL.gest[k] = gest;
    SL.alb[3 * k] = ar; SL.alb[3 * k + 1] = ag; SL.alb[3 * k + 2] = ab; SL.ziarno[k] = losuj(); SL.gorace[k] = gorace; SL.odstep[k] = odstep;
    SL.ostT[k] = -1e9; SL.maGlowe[k] = 0;
    return k;
  }
  /** Głowa śladu k (bieżąca pozycja źródła) — co klatkę, póki ślad aktywny. */
  function glowaSladu(k, x, y, z) {
    if (k < 0 || !SL.aktywny[k]) return;
    SL.glowa[3 * k] = x; SL.glowa[3 * k + 1] = y; SL.glowa[3 * k + 2] = z; SL.maGlowe[k] = 1;
  }
  /**
   * Punkt śladu k, gdy odszedł od poprzedniego o `odstep` (śladu albo podany — szybka rakieta: rzadziej, żeby pierścień
   * punktów objął cały tor) albo minęło 0,05 s; `wymus` — zawsze (np. przy wybuchu).
   */
  function punktSladu(k, x, y, z, wymus = false, odstep = 0) {
    if (k < 0 || !SL.aktywny[k]) return;
    const n = SL.n[k], p0 = SL.p0[k];
    let dl = 0;
    if (n > 0) {
      const ip = k * KS + (p0 + n - 1) % KS;
      const dx = x - SL.pt[3 * ip], dy = y - SL.pt[3 * ip + 1], dz = z - SL.pt[3 * ip + 2];
      const d2 = dx * dx + dy * dy + dz * dz;
      const od = odstep > 0 ? odstep : SL.odstep[k];
      if (!wymus && d2 < od * od && czas - SL.ostT[k] < 0.05) return;
      dl = SL.sDl[ip] + Math.sqrt(d2);
    }
    let q;
    if (n < KS) { q = (p0 + n) % KS; SL.n[k] = n + 1; } else { q = p0; SL.p0[k] = (p0 + 1) % KS; }
    const b = k * KS + q;
    SL.pt[3 * b] = x; SL.pt[3 * b + 1] = y; SL.pt[3 * b + 2] = z; SL.tUr[b] = czas; SL.sDl[b] = dl;
    SL.ostT[k] = czas;
  }
  /** Ślad bez nowych punktów (rakieta wybuchła) — dogasa z wiekiem punktów. */
  const koniecSladu = (k) => { if (k >= 0) { SL.aktywny[k] = 0; SL.maGlowe[k] = 0; } };

  // ── POŚWIATY (addytywne): (ax, ay, az, pół szerokości) (bx, by, bz, jasność) (r, g, b, rodzaj: 0 płomień, 1 łuk, 2 kula)
  const REK_P = 12;
  const PW = geometriaInstancji(poswiatMax, REK_P, ['iPwA', 'iPwB', 'iPwC'], -0.6, 1.6);
  const vPUv = varyingProperty('vec2', 'vPwUv');
  const vPC = varyingProperty('vec4', 'vPwC');
  const vPJ = varyingProperty('vec3', 'vPwJ');
  const matP = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
  matP.name = 'Efekty — poświaty';
  matP.forceSinglePass = true;
  blendAddytywnePremul(matP);
  matP.vertexNode = Fn(() => {
    const A = attribute('iPwA', 'vec4'), B = attribute('iPwB', 'vec4');
    const x = float(positionGeometry.x).toVar('pwX');
    const y = float(positionGeometry.y).toVar('pwY');
    const os = vec3(B.xyz.sub(A.xyz)).toVar('pwOs');
    const dl = float(length(os)).toVar('pwDl');
    // kierunek: oś odcinka; odcinek zerowy (kula) — dowolny prostopadły do widoku
    const zero = float(smoothstep(1e-3, 2e-3, dl)).toVar('pwZero');
    const kier = vec3(normalize(mix(normalize(cross(uKierKam, vec3(0.31, 0.7, 0.2))), os.div(max(dl, 1e-3)), zero))).toVar('pwKier');
    const bok = vec3(normalize(cross(kier, uKierKam).add(vec3(0, 0, 1e-6)))).toVar('pwBok');
    // wzdłuż: x ∈ [−0,6, 1,6] — poza odcinkiem zaokrąglone końce o promieniu ~pół szerokości
    const xc = float(clamp(x, 0, 1)).toVar('pwXc');
    const wzdl = float(xc.mul(dl).add(x.sub(xc).mul(A.w).mul(1.7))).toVar('pwWzdl');
    const P = vec3(A.xyz.add(kier.mul(wzdl)).add(bok.mul(y.mul(A.w)))).toVar('pwP');
    vPUv.assign(vec2(wzdl, y));
    vPC.assign(attribute('iPwC', 'vec4'));
    vPJ.assign(vec3(B.w, dl, A.w));
    const pv = vec4(cameraViewMatrix.mul(vec4(P, 1))).toVar('pwPv');
    // ku kamerze o szerokość: poświata przy ścianie nie chowa się w niej
    return cameraProjectionMatrix.mul(vec4(pv.xy, pv.z.add(A.w), 1));
  })();
  matP.fragmentNode = Fn(() => {
    const s = float(vPUv.x).toVar('pwS');
    const y = float(vPUv.y).toVar('pwY2');
    const dl = float(max(vPJ.y, 1e-3)).toVar('pwDl2');
    const w = float(max(vPJ.z, 1e-3)).toVar('pwW');
    // odległość od osi odcinka z końcami, w półszerokościach (kapsuła)
    const ds = float(max(max(s.negate(), s.sub(dl)), 0).div(w)).toVar('pwDs');
    const rodz = float(vPC.w).toVar('pwRodz');
    const wyj = vec3(0).toVar('pwWyj');
    If(rodz.lessThan(0.5), () => {
      // PŁOMIEŃ: przy dyszy (A) jasny i szeroki, zwęża się i stygnie ku końcowi (B); rdzeń biały
      const u = float(clamp(s.div(dl), 0, 1)).toVar('pwU');
      const zw = float(mix(float(1), float(0.3), u)).toVar('pwZw');
      const r = float(length(vec2(ds, y.div(zw)))).toVar('pwR');
      const rdzen = float(exp(r.mul(r).mul(-3.5))).toVar('pwRd');
      const ot = float(exp(r.mul(r).mul(-0.8)).mul(0.22)).toVar('pwOt');
      const zan = float(pow(float(1).sub(u), 1.4).mul(0.9).add(0.1)).toVar('pwZan');
      const biel = float(smoothstep(0.55, 1.0, rdzen).mul(smoothstep(0.55, 0.0, u))).toVar('pwBiel');
      wyj.assign(mix(vPC.xyz, vec3(1.0, 0.96, 0.88), biel).mul(rdzen.add(ot)).mul(zan).mul(vPJ.x));
    }).ElseIf(rodz.lessThan(1.5), () => {
      // ŁUK: cienki rdzeń i miękka otoczka, równo na długości
      const r = float(length(vec2(ds, y))).toVar('pwRl');
      const rd = float(exp(r.mul(r).mul(-7.0))).toVar('pwRdl');
      const ot = float(exp(r.mul(r).mul(-1.1)).mul(0.3)).toVar('pwOtl');
      wyj.assign(mix(vPC.xyz, vec3(1), smoothstep(0.5, 1.0, rd)).mul(rd.add(ot)).mul(vPJ.x));
    }).Else(() => {
      // KULA: miękka plama
      const r = float(length(vec2(ds, y))).toVar('pwRk');
      const k = float(exp(r.mul(r).mul(-2.2))).toVar('pwKk');
      wyj.assign(mix(vPC.xyz, vec3(1), smoothstep(0.7, 1.0, k).mul(0.6)).mul(k).mul(vPJ.x));
    });
    return vec4(wyj, 1);
  })();
  const siatkaP = new THREE.Mesh(PW.geo, matP);
  siatkaP.name = 'Efekty — poświaty';
  siatkaP.frustumCulled = false;
  siatkaP.renderOrder = 42;
  let nP = 0;
  /** Poświata tej klatki: odcinek (a → b), pół szerokości [m], barwa, jasność HDR, rodzaj (0 płomień, 1 łuk, 2 kula). */
  function swiatlo(ax, ay, az, bx, by, bz, szer, r, g, b, jasn, rodz = 0) {
    if (nP >= poswiatMax) return;
    const o = REK_P * nP++, d = PW.dane;
    d[o] = ax; d[o + 1] = ay; d[o + 2] = az; d[o + 3] = szer;
    d[o + 4] = bx; d[o + 5] = by; d[o + 6] = bz; d[o + 7] = jasn;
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
  matB.name = 'Efekty — kadłubki rakiet';
  const vBC = varyingProperty('vec4', 'vKdC');
  matB.positionNode = Fn(() => {
    const A = attribute('iKdA', 'vec4'), B = attribute('iKdB', 'vec4');
    const ex = vec3(normalize(B.xyz.add(vec3(1e-6, 0, 0)))).toVar('kdEx');
    // pomocniczy wektor: oś Z świata, przy osi prawie pionowej — X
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
  siatkaB.name = 'Efekty — kadłubki rakiet';
  siatkaB.frustumCulled = false;
  siatkaB.castShadow = false;
  siatkaB.receiveShadow = false;
  let nB = 0;
  /** Kadłubek tej klatki: środek, kierunek nosa, długość i promień [m], barwa, emisja (0…). */
  function kadlubek(x, y, z, dx, dy, dz, dl, promien, r, g, b, em = 0) {
    if (nB >= kadlubkowMax) return;
    const o = REK_B * nB++, d = kad.dane;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = dl;
    d[o + 4] = dx; d[o + 5] = dy; d[o + 6] = dz; d[o + 7] = promien;
    d[o + 8] = r; d[o + 9] = g; d[o + 10] = b; d[o + 11] = em;
  }

  scena.add(siatkaS, siatkaK, siatkaP, siatkaB);

  // ── KLATKA
  const _kier = new THREE.Vector3(), _sl = new THREE.Vector3();
  const WIATR = [5, 2.5, 0];           // dryf dymu [j/s] — wszystkie smugi i kłęby w jedną stronę
  const stat = { kleby: 0, segmenty: 0, slady: 0, poswiaty: 0, kadlubki: 0 };
  /** Punkt śladu i w wieku w: unosi się 6 j/s, dryfuje z wiatrem (pierwsze 8 s) → d[o..o+2]. */
  const pozycjaPunktu = (i, w, d, o) => {
    const k = Math.min(Math.max(0, w), 8);
    d[o] = SL.pt[3 * i] + WIATR[0] * k;
    d[o + 1] = SL.pt[3 * i + 1] + WIATR[1] * k;
    d[o + 2] = SL.pt[3 * i + 2] + 6 * k;
  };
  /** Pół szerokości wstęgi w wieku w [s]: od w0, rozrost do w1 (1 − e^(−w / 0,9)). */
  const szerokosc = (k, w) => SL.w0[k] + (SL.w1[k] - SL.w0[k]) * (1 - Math.exp(-Math.max(0, w) / 0.9));
  /** Krycie punktu w wieku w: narasta 0,04 s, gaśnie od 45 % życia. */
  const alfa = (k, w) => {
    const z = SL.zycie[k];
    const a = Math.min(1, Math.max(0, w) / 0.04);
    const b = 1 - Math.min(1, Math.max(0, (w - 0.45 * z) / (0.55 * z)));
    return a * b * b;
  };

  /** Klatka (po wpisaniu poświat i kadłubków tej klatki): ruch kłębów i śladów, dane instancji, kłęby od tyłu. */
  function klatka(dt, kamera) {
    czas += dt;
    uCzas.value = czas;
    if (kamera) {
      kamera.getWorldDirection(_kier);
      uKierKam.value.copy(_kier);
      if (slonce) {
        _sl.copy(slonce()).normalize();
        uSlonceS.value.copy(_sl);
        uSlonceW.value.copy(_sl.transformDirection(kamera.matrixWorldInverse));
      }
    }
    // kłęby: ruch (opór ku wiatrowi, wypór), głębia wzdłuż widoku
    let n = 0;
    const kx = _kier.x, ky = _kier.y, kz = _kier.z;
    for (let k = 0; k < KP.n; k++) {
      if (KP.zycie[k] <= 0) continue;
      KP.wiek[k] += dt;
      if (KP.wiek[k] >= KP.zycie[k]) { KP.zycie[k] = -1; continue; }
      if (KP.wiek[k] < 0) continue;
      const b = 3 * k;
      const tl = Math.exp(-KP.opor[k] * dt), w = KP.wiatr[k] * (1 - tl);
      KP.v[b] = KP.v[b] * tl + WIATR[0] * w; KP.v[b + 1] = KP.v[b + 1] * tl + WIATR[1] * w;
      KP.v[b + 2] = KP.v[b + 2] * tl + KP.wypor[k] * dt;
      KP.p[b] += KP.v[b] * dt; KP.p[b + 1] += KP.v[b + 1] * dt; KP.p[b + 2] = Math.max(0.5, KP.p[b + 2] + KP.v[b + 2] * dt);
      glebK[k] = KP.p[b] * kx + KP.p[b + 1] * ky + KP.p[b + 2] * kz;
      kolejK[n++] = k;
    }
    sortujOdTylu(kolejK, n, glebK);
    const d = K.dane;
    for (let q = 0; q < n; q++) {
      const k = kolejK[q], b = 3 * k;
      const t = KP.wiek[k] / KP.zycie[k];
      const e = KP.rosnie[k] ? 1 - (1 - t) * (1 - t) * (1 - t) : Math.sqrt(t);
      const o = REK_K * q;
      d[o] = KP.p[b]; d[o + 1] = KP.p[b + 1]; d[o + 2] = KP.p[b + 2]; d[o + 3] = KP.r0[k] + (KP.r1[k] - KP.r0[k]) * e;
      d[o + 4] = t; d[o + 5] = KP.ziarno[k]; d[o + 6] = KP.gest[k]; d[o + 7] = KP.zar[k];
      d[o + 8] = KP.alb[b]; d[o + 9] = KP.alb[b + 1]; d[o + 10] = KP.alb[b + 2]; d[o + 11] = 0;
      d[o + 12] = KP.zk[b]; d[o + 13] = KP.zk[b + 1]; d[o + 14] = KP.zk[b + 2]; d[o + 15] = 0;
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
      // ślad bez rakiety, którego najmłodszy punkt przeżył swoje — wolny
      if (!SL.aktywny[k] && czas - najm >= zycie) { SL.zyje[k] = 0; continue; }
      slady++;
      for (let q = 0; q + 1 < nk; q++) {
        if (s >= segMax) break;
        const i0 = k * KS + (p0 + q) % KS, i1 = k * KS + (p0 + q + 1) % KS;
        const wA = czas - SL.tUr[i0], wB = czas - SL.tUr[i1];
        if (wA >= zycie && wB >= zycie) continue;
        const iP = q > 0 ? k * KS + (p0 + q - 1) % KS : i0;
        const iN = q + 2 < nk ? k * KS + (p0 + q + 2) % KS : i1;
        const o = REK_S * s++;
        pozycjaPunktu(i0, wA, e, o);
        e[o + 3] = szerokosc(k, wA);
        pozycjaPunktu(i1, wB, e, o + 4);
        e[o + 7] = szerokosc(k, wB);
        // styczne: średnia sąsiednich odcinków (wspólna krawędź kolejnych wstęg)
        e[o + 8] = SL.pt[3 * i1] - SL.pt[3 * iP]; e[o + 9] = SL.pt[3 * i1 + 1] - SL.pt[3 * iP + 1]; e[o + 10] = SL.pt[3 * i1 + 2] - SL.pt[3 * iP + 2];
        e[o + 11] = alfa(k, wA);
        e[o + 12] = SL.pt[3 * iN] - SL.pt[3 * i0]; e[o + 13] = SL.pt[3 * iN + 1] - SL.pt[3 * i0 + 1]; e[o + 14] = SL.pt[3 * iN + 2] - SL.pt[3 * i0 + 2];
        e[o + 15] = alfa(k, wB);
        e[o + 16] = SL.sDl[i0]; e[o + 17] = SL.sDl[i1]; e[o + 18] = SL.ziarno[k];
        e[o + 19] = SL.gorace[k] * Math.max(0, 1 - wB / 0.22);
        e[o + 20] = SL.alb[3 * k]; e[o + 21] = SL.alb[3 * k + 1]; e[o + 22] = SL.alb[3 * k + 2]; e[o + 23] = SL.gest[k];
      }
      // głowa: od ostatniego punktu do bieżącej pozycji źródła (wiek 0 — gorący, wąski)
      if (SL.maGlowe[k] && SL.aktywny[k] && nk > 0 && s < segMax) {
        const iL = k * KS + (p0 + nk - 1) % KS, iP = nk > 1 ? k * KS + (p0 + nk - 2) % KS : iL;
        const gx = SL.glowa[3 * k], gy = SL.glowa[3 * k + 1], gz = SL.glowa[3 * k + 2];
        const wL = czas - SL.tUr[iL];
        const o = REK_S * s++;
        pozycjaPunktu(iL, wL, e, o);
        e[o + 3] = szerokosc(k, wL);
        e[o + 4] = gx; e[o + 5] = gy; e[o + 6] = gz; e[o + 7] = SL.w0[k];
        e[o + 8] = gx - SL.pt[3 * iP]; e[o + 9] = gy - SL.pt[3 * iP + 1]; e[o + 10] = gz - SL.pt[3 * iP + 2];
        e[o + 11] = alfa(k, wL);
        e[o + 12] = gx - SL.pt[3 * iL]; e[o + 13] = gy - SL.pt[3 * iL + 1]; e[o + 14] = gz - SL.pt[3 * iL + 2];
        e[o + 15] = 0;
        const dl = Math.sqrt(e[o + 12] * e[o + 12] + e[o + 13] * e[o + 13] + e[o + 14] * e[o + 14]);
        e[o + 16] = SL.sDl[iL]; e[o + 17] = SL.sDl[iL] + dl; e[o + 18] = SL.ziarno[k]; e[o + 19] = SL.gorace[k];
        e[o + 20] = SL.alb[3 * k]; e[o + 21] = SL.alb[3 * k + 1]; e[o + 22] = SL.alb[3 * k + 2]; e[o + 23] = SL.gest[k];
      }
    }
    S.geo.instanceCount = s;
    if (s) zbierzZakres(S.bufor, 0, REK_S * s);
    stat.segmenty = s; stat.slady = slady;

    PW.geo.instanceCount = nP;
    if (nP) zbierzZakres(PW.bufor, 0, REK_P * nP);
    stat.poswiaty = nP;
    nP = 0;
    kad.geo.instanceCount = nB;
    if (nB) zbierzZakres(kad.bufor, 0, REK_B * nB);
    stat.kadlubki = nB;
    nB = 0;
  }

  return {
    siatki: [siatkaS, siatkaK, siatkaP, siatkaB],
    szum, uniformy: { uZarPoz, uZarKol, uZarR, uKierKam, uSlonceW, uSlonceS, uCzas },
    kleb, slad, punktSladu, glowaSladu, koniecSladu, swiatlo, kadlubek, klatka,
    get czas() { return czas; },
    wyczysc() {
      KP.zycie.fill(-1);
      SL.zyje.fill(0); SL.aktywny.fill(0);
      nP = 0; nB = 0;
      for (const g of [K.geo, S.geo, PW.geo, kad.geo]) g.instanceCount = 0;
    },
    /** Rozgrzewka pod kurtyną: liczniki ≥ 2 (pipeline z instancjami, pass sceny). Zwraca przywrócenie. */
    rozgrzewka() {
      const geos = [K.geo, S.geo, PW.geo, kad.geo];
      const stare = geos.map((g) => g.instanceCount);
      for (const g of geos) g.instanceCount = 2;
      return () => { geos.forEach((g, i) => { g.instanceCount = stare[i]; }); };
    },
    stats: () => ({ ...stat }),
  };
}
