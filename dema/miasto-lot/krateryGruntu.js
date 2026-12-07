// Lot Bellatorem nad miastem — KRATERY W GRUNCIE (prośba użytkownika 2026-12-06: Yamato „ma robić duży wybuch i duże
// zniszczenia — oraz krater w ziemi”).
//
// Grunt miasta (`src/3d/miasto/gruntMiasta3D.js`) nie ma deformacji i jego materiał zostaje bez zmian: krater to OSOBNA
// siatka nad gruntem (jeden materiał TSL, instancje w buforze z przeplotem):
//  - KRATER (Yamato, bomby): siatka biegunowa w jednostkach promienia (do `zasieg` · r). Misa to NAKLEJKA z cieniowaniem
//    spadku — wierzchołki leżą na prawdziwej misie (pod gruntem), a głębia rysunku idzie z punktu na promieniu widoku
//    na wysokości naklejki (`z0`): obraz ma paralaksę prawdziwej dziury (bliski brzeg zasłania część dna), a grunt jej
//    nie przykrywa; WAŁ i wyrzut to prawdziwa geometria nad gruntem. Normalna z profilu (słońce cieniuje spadek),
//    barwa: spalone dno z gruzem, jaśniejszy wał, promienie wyrzutu; ŻAR dna krateru plazmowego stygnie (emisja HDR).
//  - ŚLAD (Tempest, Helios w grunt): płaska plama spalenizny (kwad), bez wału.
// Brzeg wyrzutu i plamy — alfa do pokrycia (MSAA passa sceny), bez mieszania. Kratery zostają do O (`wyczysc`);
// pierścienie: duże i ślady osobno (ślady nie wypierają kraterów). Profil `profilKrateru` / `spadekKrateru` — czyste
// (testy: spadek < tg 50° — promień widoku kamery 40° przecina misę raz).
import * as THREE from 'three/webgpu';
import {
  Fn, attribute, positionGeometry, positionView, positionWorld, screenCoordinate, dot, fract, uniform, float, vec2, vec3, vec4, length, atan, cos, sin,
  max, mix, smoothstep, exp, step, clamp, normalize, abs, varyingProperty, cameraViewMatrix, cameraProjectionMatrix, mx_noise_float,
} from 'three/tsl';
import { zbierzZakres } from '../../src/3d/zakresyWysylki.js';

export const KRATERY = Object.freeze({
  duzeMax: 160,          // kratery z wałem (pierścień)
  maleMax: 768,          // ślady spalenizny (pierścień)
  z0: 0.3,               // wysokość naklejki nad gruntem [m] (płyty 0,15, jezdnia 0,02)
  zasieg: 2.3,           // promień siatki krateru [r] (wał i wyrzut)
  pierscienie: Object.freeze([0, 0.22, 0.45, 0.65, 0.8, 0.9, 0.97, 1.04, 1.13, 1.26, 1.45, 1.75, 2.0, 2.3]),
  odcinki: 48,
  // profil domyślny [r]: głębokość misy g, wysokość wału w, szerokość wału do środka sW i na zewnątrz sZ; nieregularność
  // brzegu (ułamek promienia) i wysokości wału
  profil: Object.freeze({ g: 0.26, w: 0.075, sW: 0.2, sZ: 0.5, nierownosc: 0.08, walZmienny: 0.3 }),
  zarTau: 3.5,           // stygnięcie żaru dna [s]
  biasNaKrater: 0.003,   // [m] nowszy krater bliżej kamery (nachodzące misy na tej samej płaszczyźnie głębi)
});

/** Wysokość profilu krateru [r] w odległości ρ [r] od środka: misa −g(1 − ρ²) i wał w · exp(−((ρ − 1) / s)²). */
export function profilKrateru(rho, g = KRATERY.profil.g, w = KRATERY.profil.w, sW = KRATERY.profil.sW, sZ = KRATERY.profil.sZ) {
  const misa = rho < 1 ? -g * (1 - rho * rho) : 0;
  const s = rho < 1 ? sW : sZ;
  const q = (rho - 1) / s;
  return misa + w * Math.exp(-q * q);
}

/** Spadek profilu dh/dρ (bez jednostki — ta sama skala r w poziomie i pionie). */
export function spadekKrateru(rho, g = KRATERY.profil.g, w = KRATERY.profil.w, sW = KRATERY.profil.sW, sZ = KRATERY.profil.sZ) {
  const misa = rho < 1 ? 2 * g * rho : 0;
  const s = rho < 1 ? sW : sZ;
  const q = (rho - 1) / s;
  return misa + w * Math.exp(-q * q) * (-2 * q / s);
}

/** Siatka biegunowa krateru (x, y w jednostkach r, z = 0), pierścienie `KRATERY.pierscienie`, `odcinki` po obwodzie. */
function siatkaKrateru() {
  const R = KRATERY.pierscienie, N = KRATERY.odcinki;
  const poz = [0, 0, 0];
  for (let i = 1; i < R.length; i++) for (let k = 0; k < N; k++) { const a = (k / N) * Math.PI * 2; poz.push(R[i] * Math.cos(a), R[i] * Math.sin(a), 0); }
  const ind = [];
  for (let k = 0; k < N; k++) ind.push(0, 1 + k, 1 + ((k + 1) % N));
  for (let i = 1; i < R.length - 1; i++) {
    const a0 = 1 + (i - 1) * N, a1 = 1 + i * N;
    for (let k = 0; k < N; k++) {
      const k1 = (k + 1) % N;
      ind.push(a0 + k, a1 + k, a1 + k1, a0 + k, a1 + k1, a0 + k1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(poz, 3));
  g.setIndex(ind);
  return g;
}

/**
 * o: { scena, U (uniformy miasta: uNoc), czyLad(x, y) → bool (opcjonalnie: krater tylko na lądzie) }. Wynik: { siatki,
 * dodaj({ x, y, r, g, w, zar }) → bool, slad({ x, y, r, zar }) → bool, wyczysc(), klatka(t, kamera), rozgrzewka(), stats() }.
 */
export function utworzKratery({ scena, U, czyLad = null }) {
  const K = KRATERY, PR = K.profil;
  const uCzas = uniform(0).setName('uKrCzas');
  const uOdKam = uniform(0.766).setName('uKrOdKam');           // −kierunek widoku · z (kamera 40° od pionu: cos 40°)
  const uDzien = float(1).sub(U.uNoc);

  const vQ = varyingProperty('vec2', 'vKrQ');        // punkt w jednostkach r (po nieregularności brzegu)
  const vN = varyingProperty('vec3', 'vKrN');        // normalna (widok)
  const vP = varyingProperty('vec4', 'vKrP');        // g, w, żar (z wiekiem), ślad (0 / 1)
  const vZ = varyingProperty('vec2', 'vKrZ');        // ziarno, ρ bez nieregularności

  const mat = new THREE.MeshStandardNodeMaterial();
  mat.name = 'Kratery w gruncie';
  mat.map = null;
  mat.alphaToCoverage = true;
  mat.positionNode = Fn(() => {
    const A = attribute('iKrA', 'vec4');            // x, y, r, g
    const B = attribute('iKrB', 'vec4');            // w, t0, ziarno, żar
    const q0 = vec2(positionGeometry.x, positionGeometry.y).toVar('krQ0');
    const rho0 = float(length(q0)).toVar('krRho0');
    const fi = float(atan(q0.y, q0.x)).toVar('krFi');
    const slad = float(float(1).sub(step(1e-4, A.w.add(B.x)))).toVar('krSlad');
    // nieregularny brzeg: ρ' = ρ / (1 + n(φ)) — szum po okręgu (bez szwu przy φ = ±π)
    const ok = vec2(cos(fi), sin(fi)).toVar('krOk');
    const n1 = float(mx_noise_float(vec3(ok.mul(1.7), B.z.mul(31.0)))).toVar('krN1');
    const n2 = float(mx_noise_float(vec3(ok.mul(4.3), B.z.mul(17.0).add(3.0)))).toVar('krN2');
    const rho = float(rho0.div(float(1).add(n1.mul(PR.nierownosc)).add(n2.mul(PR.nierownosc * 0.4)))).toVar('krRho');
    // profil: misa i wał (kratery), ślad płaski
    const g = float(A.w).toVar('krG');
    const w = float(B.x.mul(float(1).add(n2.mul(PR.walZmienny)))).toVar('krW');
    const wMisie = float(step(rho, 1.0)).toVar('krWm');
    const s = float(mix(float(PR.sZ), float(PR.sW), wMisie)).toVar('krS');
    const qq = float(rho.sub(1).div(s)).toVar('krQq');
    const e = float(exp(qq.mul(qq).negate())).toVar('krE');
    const h = float(g.mul(float(1).sub(rho.mul(rho))).mul(wMisie).negate().add(w.mul(e))).toVar('krH');
    const dh = float(g.mul(2).mul(rho).mul(wMisie).add(w.mul(e).mul(qq.mul(-2).div(s)))).toVar('krDh');
    const r = float(A.z).toVar('krR');
    const P = vec3(A.x.add(q0.x.mul(r)), A.y.add(q0.y.mul(r)), float(K.z0).add(h.mul(r))).toVar('krP');
    // normalna z profilu (spadek dh/dρ wzdłuż promienia)
    const nW = vec3(normalize(vec3(ok.mul(dh.negate()), 1))).toVar('krNw');
    vN.assign(cameraViewMatrix.mul(vec4(nW, 0)).xyz);
    vQ.assign(q0.div(max(rho0, 1e-4)).mul(rho));
    const wiek = float(max(uCzas.sub(B.y), 0)).toVar('krWiek');
    vP.assign(vec4(g, w, B.w.mul(exp(wiek.div(-K.zarTau))), slad));
    vZ.assign(vec2(B.z, rho0));
    return P;
  })();
  // głębia: punkt pod naklejką rysuje się na głębi punktu promienia widoku na wysokości z0 (+ kolejność krateru) —
  // misa jest „dziurą” w gruncie, której grunt nie przykrywa; wał i wyrzut nad z0 mają głębię prawdziwą
  mat.vertexNode = Fn(() => {
    const C = attribute('iKrC', 'vec4');            // kolejność, 0, 0, 0
    const pv = vec3(positionView).toVar('krPv');
    const zW = float(positionWorld.z).toVar('krZw');
    const zN = float(float(K.z0).add(C.x.mul(K.biasNaKrater))).toVar('krZn');
    const t = float(max(zN.sub(zW), 0).div(max(uOdKam, 0.05))).toVar('krT');
    const kP = vec4(cameraProjectionMatrix.mul(vec4(pv, 1))).toVar('krKp');
    const kQ = vec4(cameraProjectionMatrix.mul(vec4(pv.add(vec3(0, 0, t)), 1))).toVar('krKq');
    return vec4(kP.x, kP.y, kQ.z, kP.w);
  })();
  mat.normalNode = normalize(vN);
  // barwa: dno spalone z gruzem, wał jaśniejszy (wzruszona ziemia i beton), promienie wyrzutu; ślad — plama spalenizny.
  // Węzły wspólne barwy i emisji (jeden raz w shaderze fragmentów).
  const W_ = {
    rho: float(length(vQ)).toVar('krFr'),
    nn: float(mx_noise_float(vec3(positionWorld.xy.mul(0.09), vZ.x.mul(13.0)))).toVar('krNn'),
    nd: float(mx_noise_float(vec3(positionWorld.xy.mul(0.55), vZ.x.mul(7.0)))).toVar('krNd'),
  };
  mat.colorNode = Fn(() => {
    const { rho, nn, nd } = W_;
    const slad = float(vP.w).toVar('krCs');
    // KRATER
    const dno = vec3(mix(vec3(0.035, 0.031, 0.028), vec3(0.1, 0.092, 0.082), clamp(nn.mul(0.5).add(0.5), 0, 1))).toVar('krDno');
    dno.assign(mix(dno, vec3(0.2, 0.19, 0.17), smoothstep(0.55, 0.75, nd).mul(0.6)));   // jaśniejsze bryły gruzu
    const wal = vec3(vec3(0.2, 0.175, 0.145).mul(nn.mul(0.25).add(0.9))).toVar('krWal');
    const fi = float(atan(vQ.y, vQ.x)).toVar('krCfi');
    const promien = float(mx_noise_float(vec2(fi.mul(5.0).add(vZ.x.mul(40.0)), rho.mul(2.2))).mul(0.65)
      .add(mx_noise_float(vec2(fi.mul(11.0).add(vZ.x.mul(23.0)), rho.mul(4.5))).mul(0.35))).toVar('krProm');
    const wyrzut = vec3(mix(vec3(0.155, 0.145, 0.13), vec3(0.085, 0.078, 0.07), smoothstep(-0.05, 0.4, promien))).toVar('krWyr');
    const k = vec3(mix(dno, wal, smoothstep(0.72, 0.97, rho))).toVar('krK');
    k.assign(mix(k, wyrzut, smoothstep(1.12, 1.4, rho)));
    // ŚLAD: spalenizna, ciemniejsza w środku
    const plama = vec3(mix(vec3(0.02, 0.018, 0.016), vec3(0.07, 0.064, 0.058), smoothstep(0.1, 0.9, rho.add(nn.mul(0.25))))).toVar('krPl');
    const kol = vec3(mix(k, plama, slad)).toVar('krKol');
    // alfa (pokrycie): wyrzut rzednie po promieniach i ku brzegowi siatki; ślad — nieregularna plama
    const aK = float(float(1).sub(smoothstep(1.4, 2.25, rho.add(nn.mul(0.35)))).mul(mix(float(1), smoothstep(-0.35, 0.25, promien).mul(0.45).add(0.55), smoothstep(1.3, 1.6, rho)))).toVar('krAk');
    const aS = float(float(1).sub(smoothstep(0.55, 1.0, rho.add(nn.mul(0.3)).add(nd.mul(0.08))))).toVar('krAs');
    const ign = fract(float(52.9829189).mul(fract(dot(screenCoordinate.xy, vec2(0.06711056, 0.00583715)))));
    return vec4(kol, clamp(mix(aK, aS, slad).add(ign.sub(0.5).mul(0.24)), 0, 1));
  })();
  mat.roughnessNode = float(0.96);
  mat.metalnessNode = float(0);
  // żar dna (krater plazmowy, świeży ślad): pęknięcia z szumu, stygnie wykładniczo; nocą ciemne dno dostaje odrobinę nieba
  mat.emissiveNode = Fn(() => {
    const { rho, nn, nd } = W_;
    const zar = float(vP.z).toVar('krEz');
    const peki = float(float(1).sub(smoothstep(0.02, 0.16, abs(nd)))).toVar('krEp');
    const obszar = float(float(1).sub(smoothstep(0.25, 0.8, rho.add(nn.mul(0.2))))).toVar('krEo');
    const barwaZ = vec3(mix(vec3(0.9, 0.12, 0.02), vec3(1.4, 0.55, 0.12), clamp(zar, 0, 1))).toVar('krEb');
    return barwaZ.mul(zar.mul(2.4)).mul(obszar).mul(peki.mul(0.85).add(0.15)).add(vec3(0.004, 0.005, 0.007).mul(float(1).sub(uDzien)));
  })();

  // ── siatki: kratery (siatka biegunowa) i ślady (kwad), wspólny materiał i układ atrybutów
  const zbuduj = (zrodlo, cap, nazwa) => {
    const dane = new Float32Array(12 * cap);
    const bufor = new THREE.InstancedInterleavedBuffer(dane, 12, 1);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = zrodlo.index;
    geo.setAttribute('position', zrodlo.attributes.position);
    geo.setAttribute('iKrA', new THREE.InterleavedBufferAttribute(bufor, 4, 0));
    geo.setAttribute('iKrB', new THREE.InterleavedBufferAttribute(bufor, 4, 4));
    geo.setAttribute('iKrC', new THREE.InterleavedBufferAttribute(bufor, 4, 8));
    geo.instanceCount = 0;
    // three przy sortObjects liczy sferę nowej geometrii przy pierwszym rysunku — z góry (pozycje przestawia wierzchołek)
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
    geo.boundingBox = new THREE.Box3(new THREE.Vector3(-1e7, -1e7, -1e4), new THREE.Vector3(1e7, 1e7, 1e4));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = nazwa;
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    mesh.renderOrder = -1;
    scena.add(mesh);
    return { mesh, geo, dane, bufor, cap, nast: 0, n: 0 };
  };
  const plaskiSlad = new THREE.PlaneGeometry(2, 2);
  const duze = zbuduj(siatkaKrateru(), K.duzeMax, 'Kratery w gruncie — kratery');
  const male = zbuduj(plaskiSlad, K.maleMax, 'Kratery w gruncie — ślady');
  let kolejnosc = 0;
  const stat = { kratery: 0, slady: 0, woda: 0 };
  let czas = 0;

  const wpisz = (P, x, y, r, g, w, zar, ziarno) => {
    const k = P.nast;
    P.nast = (k + 1) % P.cap;
    P.n = Math.max(P.n, k + 1);
    const o = 12 * k, d = P.dane;
    d[o] = x; d[o + 1] = y; d[o + 2] = r; d[o + 3] = g;
    d[o + 4] = w; d[o + 5] = czas; d[o + 6] = ziarno; d[o + 7] = zar;
    d[o + 8] = (kolejnosc++ % 256); d[o + 9] = 0; d[o + 10] = 0; d[o + 11] = 0;
    P.geo.instanceCount = P.n;
    zbierzZakres(P.bufor, o, 12);
  };
  const hasz = (x, y) => { const s = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return s - Math.floor(s); };

  /** Krater z wałem: r — promień brzegu [m], g / w — głębokość / wał jako ułamek r, zar 0–1 (dno świeci, stygnie). */
  function dodaj({ x, y, r, g = PR.g, w = PR.w, zar = 0 }) {
    if (!(r > 0) || !Number.isFinite(x) || !Number.isFinite(y)) return false;
    if (czyLad && !czyLad(x, y)) { stat.woda++; return false; }
    wpisz(duze, x, y, r, g, Math.max(w, 1e-3), zar, hasz(x, y));
    stat.kratery++;
    return true;
  }
  /** Ślad spalenizny bez wału: r — promień plamy [m], zar 0–1. */
  function slad({ x, y, r, zar = 0 }) {
    if (!(r > 0) || !Number.isFinite(x) || !Number.isFinite(y)) return false;
    if (czyLad && !czyLad(x, y)) { stat.woda++; return false; }
    wpisz(male, x, y, r, 0, 0, zar, hasz(x, y));
    stat.slady++;
    return true;
  }
  function wyczysc() {
    for (const P of [duze, male]) { P.nast = 0; P.n = 0; P.geo.instanceCount = 0; }
  }
  const _kier = new THREE.Vector3();
  /** t — czas [s] (żar), kamera — kierunek widoku (głębia misy). */
  function klatka(t, kamera) {
    czas = t;
    uCzas.value = t;
    if (kamera) { kamera.getWorldDirection(_kier); uOdKam.value = Math.max(0.05, -_kier.z); }
  }
  return {
    siatki: [duze.mesh, male.mesh], dodaj, slad, wyczysc, klatka, uniformy: { uCzas, uOdKam },
    /** Rozgrzewka pod kurtyną: liczniki ≥ 2 (pipeline z instancjami). Zwraca przywrócenie. */
    rozgrzewka() {
      const a = duze.geo.instanceCount, b = male.geo.instanceCount;
      duze.geo.instanceCount = Math.max(2, a); male.geo.instanceCount = Math.max(2, b);
      return () => { duze.geo.instanceCount = duze.n; male.geo.instanceCount = male.n; };
    },
    stats: () => ({ ...stat, duze: duze.n, male: male.n }),
  };
}
