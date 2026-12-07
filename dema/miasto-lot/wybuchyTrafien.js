// Lot Bellatorem nad miastem — WYBUCHY TRAFIEŃ I WYLOTÓW LUF (etap 2; prośby użytkownika 2026-12-06: „brakuje nam
// wybuchów — ostrzał trafia i praktycznie nic … tylko lekki pył; może jakiś shader?”, „różne bronie różne trafienia”,
// Yamato: „jego walnięcie ma robić duży wybuch i duże zniszczenia”).
//
// Trafienie to efekt obrazu niezależny od krateru solvera (krater jest mały — budynek ma stać), wielkość i kształt
// z BRONI (`trafienieBroni`, style w `TRAFIENIA`), nie z krateru:
//  - TEMPEST (szyna jonowa, pocisk przebijający): krótki błysk niebieskobiały, mała kula plazmy jonowej, ŁUKI
//    elektryczne pełzające po fasadzie, snop białoniebieskich odprysków, pył betonu; przebicie na wylot — snop
//    odprysków i pył z drugiej strony budynku; bez kuli ognia.
//  - YAMATO L (ciężki pocisk plazmowy): ogromny błysk, FALA uderzeniowa (kula), kule plazmy przechodzące w ogień,
//    słup ciężkiego dymu, chmury pyłu, deszcz odłamków (część się żarzy), żarząca się wyrwa i POŻAR w niej (emiter
//    na kilka sekund); przy gruncie — PIERŚCIEŃ pyłu po ziemi i fontanna ziemi.
//  - HELIOS PD (laser impulsowy): bez wybuchu — stopiony punkt (żar), krople stopionego metalu spadające z grawitacją,
//    smużka dymu.
//  - wybuch ogólny (`wybuch`, `trafienie` z mocą — dawne API; przewrót wieży `przewrot`): błysk, kula ognia, dym, pył,
//    iskry, odłamki.
// WYLOTY LUF (`wylotLufy`): błysk w barwie broni (Tempest — jonowy, Yamato — ogromny z falą i dymem z luf, Helios —
//    poświata emitera); cząstki dziedziczą prędkość okrętu.
// Dwie siatki instancji (kłęby — kwad do kamery albo płasko na gruncie; smugi — wstęga wzdłuż ruchu, łuk z zygzakiem
// w wierzchołku), jeden graf TSL na siatkę, mieszanie premultiplied (1, 1 − a): ogień i plazma dokładają światło, dym
// zasłania. Cząstki na CPU w tablicach (pierścień, bez alokacji w klatce), dane instancji w buforze z przeplotem —
// wysyłka zakresem (`zbierzZakres`). Los z ziarna (bez Math.random).
import * as THREE from 'three/webgpu';
import {
  Fn, If, attribute, positionGeometry, uniform, float, vec2, vec3, vec4, max, mix, smoothstep, exp, abs, normalize, cross,
  length, clamp, step, sin, varyingProperty, cameraViewMatrix, cameraProjectionMatrix, mx_noise_float,
} from 'three/tsl';
import { zbierzZakres } from '../../src/3d/zakresyWysylki.js';

/**
 * Wybuch ogólny (dawne API). Moc 1 = dawny Yamato, przewrót wieży 1,3 (błysk najwyżej jak przy mocy 1). Promienie [j.],
 * czasy [s], prędkości [j./s]. Liczby cząstek: n = a + b · moc (zaokrąglone losowo).
 */
export const WYBUCH = Object.freeze({
  kulMax: 4096,
  smugMax: 4096,
  pozaryMax: 48,
  g: 400,                      // grawitacja świata — jak solver wokseli (odłamki spadają razem z gruzem budynku)
  blysk: Object.freeze({ r: [6, 40], zycie: [0.05, 0.05], jasn: [0.6, 2.6] }),
  ogien: Object.freeze({ n: [1, 2], r0: [4, 9], r1: [14, 34], zycie: [0.5, 0.45], v: [12, 25], wypor: 18 }),
  dym: Object.freeze({ n: [0.6, 2.4], r0: [7, 12], r1: [18, 60], zycie: [2.2, 1.6], v: [6, 14], wypor: 14, opoznienie: 0.12 }),
  pyl: Object.freeze({ n: [2, 3], r0: [5, 8], r1: [16, 36], zycie: [1.4, 0.9], v: [25, 50] }),
  iskry: Object.freeze({ n: [10, 26], v: [90, 260], zycie: [0.25, 0.4], szer: [0.7, 0.6], jasn: 7 }),
  odlamki: Object.freeze({ n: [4, 10], v: [40, 140], zycie: [1.4, 0.8], rozmiar: [1.2, 2.4] }),
});

/**
 * Style trafień i wylotów wg broni. [a, b] — przedział losowy; promienie [j.], czasy [s], prędkości [j./s], barwy liniowe
 * HDR. Strona strzelania wybiera styl po broni (`strzelanie.js`, pole `styl`).
 */
export const TRAFIENIA = Object.freeze({
  tempest: Object.freeze({
    blysk: Object.freeze({ r: 12, zycie: 0.05, jasn: 1.4, barwa: [0.35, 0.65, 1.6] }),
    jon: Object.freeze({ r0: 3, r1: [9, 13], zycie: 0.2, jasn: 0.8 }),
    luki: Object.freeze({ n: [4, 6], dl: [10, 26], zycie: [0.12, 0.3], szer: 2.0, jasn: 9 }),
    iskry: Object.freeze({ n: [14, 22], v: [140, 380], zycie: [0.2, 0.45], szer: 0.6, jasn: 5 }),
    pyl: Object.freeze({ n: 2, r0: 4, r1: [10, 16], zycie: [0.9, 1.3], v: [18, 40] }),
    odlamki: Object.freeze({ n: [3, 6], v: [50, 150], rozmiar: [0.8, 1.6] }),
    przebicie: Object.freeze({ iskry: [10, 16], v: [180, 420], pyl: 1 }),
    grunt: Object.freeze({ ziemia: 3, grudy: [4, 7] }),
    lufa: Object.freeze({ blysk: 9, jasn: 1.5, iskry: 4 }),
  }),
  yamato: Object.freeze({
    blysk: Object.freeze({ r: 80, zycie: 0.06, jasn: 1.6, barwa: [0.6, 0.85, 1.6] }),
    fala: Object.freeze({ r0: 8, r1: 150, zycie: 0.26, jasn: 1.0, barwa: [0.5, 0.8, 1.5] }),
    plazma: Object.freeze({ n: 3, r0: 10, r1: [38, 52], zycie: [0.4, 0.55], jasn: 0.55 }),
    ogien: Object.freeze({ n: 5, r0: 12, r1: [40, 66], zycie: [1.1, 1.6], v: [20, 55], opoznienie: [0.04, 0.16] }),
    dym: Object.freeze({ n: 7, r0: 22, r1: [70, 110], zycie: [4, 6.5], v: [20, 45], wypor: 32, opoznienie: [0.25, 0.7] }),
    pyl: Object.freeze({ n: 6, r0: 10, r1: [40, 72], zycie: [2.5, 4], v: [30, 80] }),
    iskry: Object.freeze({ n: 40, v: [150, 420], zycie: [0.3, 0.7], szer: 0.8, jasn: 7 }),
    odlamki: Object.freeze({ n: 26, v: [60, 230], rozmiar: [2, 5], zarzace: 0.4 }),
    zar: Object.freeze({ r: 16, zycie: 2.6, jasn: 1.3, barwa: [1.0, 0.42, 0.11] }),
    pozar: Object.freeze({ czas: 4.5, czasGrunt: 7 }),
    grunt: Object.freeze({ zPod: 15, pierscien: [15, 160], zycie: 1.8, ziemia: 7, grudy: 22 }),
    lufa: Object.freeze({ blysk: 30, jasn: 2.0, fala: 48, dym: 3 }),
  }),
  helios: Object.freeze({
    zar: Object.freeze({ r: [4, 6], zycie: 0.15, jasn: 2.2, barwa: [1.0, 0.6, 0.24] }),
    blysk: Object.freeze({ r: 7, zycie: 0.04, jasn: 0.7, barwa: [0.55, 0.85, 1.5] }),
    krople: Object.freeze({ n: [3, 6], v: [20, 75], zycie: [0.6, 1.2], szer: 0.55, jasn: 5 }),
    dym: Object.freeze({ szansa: 0.5, r0: 2, r1: [8, 12], zycie: [1.4, 2.1], wypor: 22 }),
    lufa: Object.freeze({ r: 2.4, jasn: 1.6 }),
  }),
});

const RODZ = Object.freeze({ BLYSK: 0, OGIEN: 1, DYM: 2, PYL: 3, ISKRA: 4, ODLAMEK: 5, PLAZMA: 6, FALA: 7, PIERSCIEN: 8, ZAR: 9, LUK: 10 });
/** Palety smug (iskra: C.w): 0 — ogień (biel → pomarańcz), 1 — jony (biel → błękit), 2 — stopiony metal (wolniej stygnie). */
const PALETA = Object.freeze({ OGIEN: 0, JON: 1, METAL: 2 });
const BARWA = Object.freeze({
  blyskOgien: [1.0, 0.78, 0.5], dym: [0.1, 0.094, 0.088], dymCiezki: [0.07, 0.064, 0.058], pyl: [0.5, 0.47, 0.42],
  ziemia: [0.3, 0.24, 0.17], para: [0.34, 0.33, 0.31], bryzg: [0.62, 0.66, 0.68], jon: [0.5, 0.82, 1.6], plazma: [0.6, 0.85, 1.5],
});

/** Generator z ziarnem (mulberry32). */
function los(z) {
  let a = z >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Pula cząstek SoA: pozycja, prędkość, wiek (ujemny — opóźnienie), życie, promienie / rozmiar, rodzaj, ziarno, jasność, opór, wypór, barwa, parametr. */
function pula(n) {
  return {
    n, nast: 0,
    p: new Float32Array(3 * n), v: new Float32Array(3 * n), wiek: new Float32Array(n), zycie: new Float32Array(n).fill(-1),
    r0: new Float32Array(n), r1: new Float32Array(n), rodz: new Uint8Array(n), ziarno: new Float32Array(n), jasn: new Float32Array(n),
    opor: new Float32Array(n), wypor: new Float32Array(n), barwa: new Float32Array(3 * n), param: new Float32Array(n),
  };
}

/**
 * o: { scena, U (uniformy materiałów miasta: uNoc), ziarno }. Wynik: { siatki, RODZ, trafienie(x, y, z, dx, dy, dz, moc),
 * trafienieBroni(styl, x, y, z, dx, dy, dz, opcje), wylotLufy(styl, x, y, z, dx, dy, dz, vx, vy, vz), wybuch(x, y, z, nx,
 * ny, nz, moc), przewrot(x, y, z, r, nx, ny), wyczysc(), klatka(dt, kamera), rozgrzewka() → przywróć, stats() }.
 */
export function utworzWybuchy({ scena, U, ziarno = 9091 }) {
  const W = WYBUCH;
  const losuj = los(ziarno);
  const kule = pula(W.kulMax);
  const smugi = pula(W.smugMax);
  const uDzien = float(1).sub(U.uNoc);
  const uKierKam = uniform(new THREE.Vector3(0, 0, -1)).setName('uWyKierKam');

  // ── KŁĘBY: kwad do kamery (płasko na gruncie — pierścień pyłu), (x, y, z, r) (t, rodzaj, ziarno, jasność) (barwa, 0)
  const daneK = new Float32Array(12 * W.kulMax);
  const buforK = new THREE.InstancedInterleavedBuffer(daneK, 12, 1);
  const plaski = new THREE.PlaneGeometry(2, 2);
  const geoK = new THREE.InstancedBufferGeometry();
  geoK.index = plaski.index;
  geoK.setAttribute('position', plaski.attributes.position);
  geoK.setAttribute('iWyA', new THREE.InterleavedBufferAttribute(buforK, 4, 0));
  geoK.setAttribute('iWyB', new THREE.InterleavedBufferAttribute(buforK, 4, 4));
  geoK.setAttribute('iWyC', new THREE.InterleavedBufferAttribute(buforK, 4, 8));
  geoK.instanceCount = 0;
  const vUv = varyingProperty('vec2', 'vWyUv');
  const vB = varyingProperty('vec4', 'vWyB');
  const vC = varyingProperty('vec4', 'vWyC');
  const mieszaj = (m) => {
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
  };
  const matK = new THREE.NodeMaterial();
  matK.name = 'Wybuchy trafień — kłęby';
  mieszaj(matK);
  matK.vertexNode = Fn(() => {
    const A = attribute('iWyA', 'vec4');
    const B = attribute('iWyB', 'vec4');
    const Cc = attribute('iWyC', 'vec4');
    const C = vec2(positionGeometry.x, positionGeometry.y).toVar('wyC');
    vUv.assign(C);
    vB.assign(B);
    vC.assign(Cc);
    // kwad do kamery, wysunięty ku niej o 0,6 r: kłąb z fasady nie chowa się w bryle, z której wybucha
    const pv = vec4(cameraViewMatrix.mul(vec4(A.xyz, 1))).toVar('wyPv');
    const kBill = vec4(cameraProjectionMatrix.mul(vec4(pv.xy.add(C.mul(A.w)), pv.z.add(A.w.mul(0.6)), 1))).toVar('wyKb');
    // pierścień pyłu: płasko na gruncie (kwad w płaszczyźnie XY świata)
    const pvP = vec4(cameraViewMatrix.mul(vec4(A.xyz.add(vec3(C.mul(A.w), 0.4)), 1))).toVar('wyPvP');
    const kPlas = vec4(cameraProjectionMatrix.mul(vec4(pvP.xyz, 1))).toVar('wyKp');
    const plaskiR = float(step(7.5, B.y).mul(step(B.y, 8.5))).toVar('wyPl');
    return mix(kBill, kPlas, plaskiR);
  })();
  matK.fragmentNode = Fn(() => {
    const t = float(vB.x).toVar('wyT');
    const rodz = float(vB.y).toVar('wyRodz');
    const z = float(vB.z).toVar('wyZ');
    const jasn = float(vB.w).toVar('wyJasn');
    const barwa = vec3(vC.xyz).toVar('wyBarwa');
    const d = float(length(vUv)).toVar('wyD');
    // szum kłębu: dwie oktawy, płyną w czasie życia (krawędź i wnętrze)
    const n1 = float(mx_noise_float(vec3(vUv.mul(2.2).add(z.mul(17.0)), t.mul(1.7).add(z.mul(5.0))))).toVar('wyN1');
    const n2 = float(mx_noise_float(vec3(vUv.mul(5.3).add(z.mul(31.0)), t.mul(2.9).add(z.mul(9.0))))).toVar('wyN2');
    const kr = float(n1.mul(0.2).add(n2.mul(0.09)).add(0.8)).toVar('wyKr');
    const gest = float(float(1).sub(smoothstep(kr.mul(0.45), kr, d))).toVar('wyGest');
    // światło nieba na kłębie: jaśniejszy od góry kadru (kamera patrzy z góry, północ u góry)
    const swiatlo = float(mix(float(0.55), float(1.15), clamp(vUv.y.mul(0.5).add(0.5).add(n1.mul(0.15)), 0, 1))).toVar('wySw');
    const narastanie = float(smoothstep(0.0, 0.12, t).mul(float(1).sub(smoothstep(0.5, 1.0, t)))).toVar('wyNar');
    const nocDym = float(mix(float(0.35), float(1.0), uDzien)).toVar('wyNocD');
    const wyj = vec4(0).toVar('wyWyj');
    If(rodz.lessThan(0.5), () => {
      // BŁYSK: plama HDR w barwie broni, białe jądro, gaśnie z kwadratem czasu
      const k = float(float(1).sub(t)).toVar('wyBk');
      const I = float(jasn.mul(k).mul(k)).toVar('wyBI');
      const plama = exp(d.mul(d).mul(-7.0)).mul(I);
      const jadro = exp(d.mul(d).mul(-28.0)).mul(I);
      wyj.assign(vec4(barwa.mul(plama).add(vec3(1.0, 0.97, 0.92).mul(jadro)), 0));
    }).ElseIf(rodz.lessThan(1.5), () => {
      // KULA OGNIA: temperatura z czasu, odległości od środka i szumu; stygnie w dym
      const cieplo = float(clamp(float(1.02).sub(t.mul(1.4)).add(float(1).sub(d).mul(0.3)).add(n1.mul(0.18)), 0, 1)).toVar('wyCi');
      const c = vec3(mix(vec3(0.32, 0.05, 0.015), vec3(1.0, 0.3, 0.05), smoothstep(0.12, 0.42, cieplo))).toVar('wyCc');
      c.assign(mix(c, vec3(1.0, 0.68, 0.22), smoothstep(0.42, 0.72, cieplo)));
      c.assign(mix(c, vec3(1.0, 0.95, 0.82), smoothstep(0.72, 0.95, cieplo)));
      // jasność: biel tylko w samym środku na początku (wyżej bloom zalewał okolicę białą plamą)
      const E = vec3(c.mul(cieplo.mul(cieplo).mul(3.2).add(cieplo.mul(0.5))).mul(jasn).mul(gest)).toVar('wyE');
      const a = float(gest.mul(float(1).sub(smoothstep(0.12, 0.5, cieplo))).mul(0.8).mul(float(1).sub(smoothstep(0.75, 1.0, t)))).toVar('wyA');
      const dym = vec3(vec3(0.075, 0.068, 0.062).mul(swiatlo).mul(mix(float(0.4), float(1.0), uDzien)));
      wyj.assign(vec4(E.add(dym.mul(a)), a));
    }).ElseIf(rodz.lessThan(2.5), () => {
      // DYM: ciemny, gęsty w środku, krawędź z szumu
      const a = float(gest.mul(narastanie).mul(0.62)).toVar('wyDa');
      wyj.assign(vec4(barwa.mul(swiatlo).mul(nocDym).mul(a), a));
    }).ElseIf(rodz.lessThan(3.5), () => {
      // PYŁ betonu albo ziemi (barwa): jasny, rzadszy
      const a = float(gest.mul(narastanie).mul(0.42)).toVar('wyPa');
      wyj.assign(vec4(barwa.mul(swiatlo).mul(mix(float(0.22), float(1.0), uDzien)).mul(a), a));
    }).ElseIf(rodz.lessThan(6.5), () => {
      // PLAZMA: biel → błękit → granat, bez dymu (sama światłość), krawędź z szumu
      const cieplo = float(clamp(float(1.0).sub(t.mul(2.1)).add(float(1).sub(d).mul(0.35)).add(n1.mul(0.2)), 0, 1)).toVar('wyPc');
      const c = vec3(mix(vec3(0.03, 0.08, 0.35), barwa, smoothstep(0.15, 0.55, cieplo))).toVar('wyPcc');
      c.assign(mix(c, vec3(1.0, 1.0, 1.05), smoothstep(0.78, 0.98, cieplo)));
      wyj.assign(vec4(c.mul(cieplo.mul(cieplo).mul(2.6).add(cieplo.mul(0.4))).mul(jasn).mul(gest), 0));
    }).ElseIf(rodz.lessThan(7.5), () => {
      // FALA uderzeniowa: jasny pierścień brzegu kuli (rozszerza się), środek prawie pusty, gaśnie z czasem
      const q = float(d.sub(kr.mul(0.12).add(0.83)).div(0.07)).toVar('wyFq');
      // brzeg nierówny (szum): fala nie jest idealnym okręgiem
      const brzeg = exp(q.mul(q).negate()).mul(clamp(n2.mul(0.35).add(n1.mul(0.25)).add(0.75), 0.2, 1.3));
      const k = float(float(1).sub(t)).toVar('wyFk');
      const I = float(jasn.mul(k).mul(k).mul(brzeg.add(float(1).sub(smoothstep(0.0, 1.0, d)).mul(0.08)))).toVar('wyFI');
      wyj.assign(vec4(barwa.mul(I).mul(step(d, 1.0)), 0));
    }).ElseIf(rodz.lessThan(8.5), () => {
      // PIERŚCIEŃ pyłu po gruncie (płasko): pas między 0,55 a 1 promienia, brzeg z szumu, rzednie z czasem
      const pas = float(smoothstep(0.5, 0.8, d.add(n1.mul(0.12))).mul(float(1).sub(smoothstep(0.86, 1.0, d.add(n2.mul(0.06)))))).toVar('wyRp');
      const a = float(pas.mul(smoothstep(0.0, 0.08, t)).mul(float(1).sub(smoothstep(0.35, 1.0, t))).mul(0.55)).toVar('wyRa');
      wyj.assign(vec4(barwa.mul(swiatlo).mul(mix(float(0.22), float(1.0), uDzien)).mul(a), a));
    }).Else(() => {
      // ŻAR: stopiony punkt / żarząca się wyrwa — plama HDR z migotaniem, gaśnie powoli
      const mig = float(sin(t.mul(43.0).add(z.mul(60.0))).mul(0.12).add(sin(t.mul(17.0).add(z.mul(23.0))).mul(0.1)).add(0.78)).toVar('wyZm');
      const k = float(float(1).sub(smoothstep(0.25, 1.0, t))).toVar('wyZk');
      const plama = exp(d.mul(d).mul(-5.0)).mul(gest.mul(0.6).add(0.4));
      const jadro = exp(d.mul(d).mul(-22.0));
      wyj.assign(vec4(barwa.mul(plama).add(vec3(1.0, 0.85, 0.6).mul(jadro).mul(0.6)).mul(jasn).mul(k).mul(mig), 0));
    });
    return wyj;
  })();
  const siatkaK = new THREE.Mesh(geoK, matK);
  siatkaK.name = 'Wybuchy trafień — kłęby';
  siatkaK.frustumCulled = false;
  siatkaK.renderOrder = 30;

  // ── SMUGI: wstęga od ogona do głowy (8 odcinków — zygzak łuku), (ogon, szerokość) (głowa, jasność) (t, rodzaj, ziarno, paleta)
  const daneS = new Float32Array(12 * W.smugMax);
  const buforS = new THREE.InstancedInterleavedBuffer(daneS, 12, 1);
  const plaskiS = new THREE.PlaneGeometry(1, 1, 8, 1);
  const geoS = new THREE.InstancedBufferGeometry();
  geoS.index = plaskiS.index;
  geoS.setAttribute('position', plaskiS.attributes.position);
  geoS.setAttribute('iWsA', new THREE.InterleavedBufferAttribute(buforS, 4, 0));
  geoS.setAttribute('iWsB', new THREE.InterleavedBufferAttribute(buforS, 4, 4));
  geoS.setAttribute('iWsC', new THREE.InterleavedBufferAttribute(buforS, 4, 8));
  geoS.instanceCount = 0;
  const vSUv = varyingProperty('vec2', 'vWsUv');
  const vSC = varyingProperty('vec4', 'vWsC');
  const vSJ = varyingProperty('float', 'vWsJ');
  const matS = new THREE.NodeMaterial();
  matS.name = 'Wybuchy trafień — iskry i odłamki';
  mieszaj(matS);
  matS.vertexNode = Fn(() => {
    const A = attribute('iWsA', 'vec4'), B = attribute('iWsB', 'vec4'), Cc = attribute('iWsC', 'vec4');
    const c = vec2(positionGeometry.x, positionGeometry.y).toVar('wsC');
    const os = vec3(B.xyz.sub(A.xyz)).toVar('wsOs');
    const dl = float(max(length(os), 1e-3)).toVar('wsDl');
    const kier = vec3(os.div(dl)).toVar('wsKier');
    const bok = vec3(normalize(cross(kier, uKierKam).add(vec3(1e-6, 0, 0)))).toVar('wsBok');
    vSUv.assign(c);
    vSC.assign(Cc);
    vSJ.assign(B.w);
    const u = float(c.x.add(0.5)).toVar('wsU');
    // ŁUK: zygzak w poprzek (szum po długości, zmienny w czasie), zero na końcach; inne rodzaje bez przesunięcia
    const luk = float(step(9.5, Cc.y)).toVar('wsLuk');
    const zyg = float(mx_noise_float(vec2(u.mul(5.0).add(Cc.z.mul(37.0)), Cc.x.mul(9.0).add(Cc.z.mul(11.0)))).mul(0.7)
      .add(mx_noise_float(vec2(u.mul(13.0).add(Cc.z.mul(53.0)), Cc.x.mul(23.0))).mul(0.3))).toVar('wsZyg');
    const przes = float(zyg.mul(dl).mul(0.22).mul(sin(u.mul(3.14159))).mul(luk)).toVar('wsPrz');
    const P = vec3(mix(A.xyz, B.xyz, u).add(bok.mul(c.y.mul(A.w).add(przes)))).toVar('wsP');
    const pv = vec4(cameraViewMatrix.mul(vec4(P, 1))).toVar('wsPv');
    return cameraProjectionMatrix.mul(vec4(pv.xy, pv.z.add(A.w.mul(2.0)), 1));
  })();
  matS.fragmentNode = Fn(() => {
    const u = float(vSUv.x.add(0.5)).toVar('wsU');          // 0 ogon → 1 głowa
    const s = float(abs(vSUv.y).mul(2)).toVar('wsS');         // 0 oś → 1 brzeg
    const t = float(vSC.x).toVar('wsT');
    const pal = float(vSC.w).toVar('wsPal');
    const wyj = vec4(0).toVar('wsWyj');
    If(vSC.y.lessThan(4.5), () => {
      // ISKRA: gorąca głowa, ogon gaśnie, barwa stygnie wg palety (ogień, jony, stopiony metal)
      const rdzen = exp(s.mul(s).mul(-8.0));
      const k = float(rdzen.add(exp(s.mul(s).mul(-2.0)).mul(0.3)).mul(smoothstep(0.0, 0.9, u).mul(u)).mul(vSJ).mul(float(1).sub(t))).toVar('wsK');
      const ogien = vec3(mix(vec3(1.0, 0.85, 0.55), vec3(1.0, 0.32, 0.07), smoothstep(0.1, 0.7, t)));
      const jon = vec3(mix(vec3(0.85, 0.95, 1.1), vec3(0.25, 0.55, 1.2), smoothstep(0.05, 0.6, t)));
      const metal = vec3(mix(vec3(1.0, 0.8, 0.45), vec3(0.9, 0.22, 0.04), smoothstep(0.3, 0.95, t)));
      const c = vec3(mix(mix(ogien, jon, step(0.5, pal)), metal, step(1.5, pal)));
      wyj.assign(vec4(c.mul(k), 0));
    }).ElseIf(vSC.y.lessThan(5.5), () => {
      // ODŁAMEK: ciemny kawałek betonu (rozmyty w ruchu), gaśnie przy końcu życia; żarzący się (paleta 1) — rdzeń stygnie
      const a = float(float(1).sub(smoothstep(0.55, 1.0, s)).mul(float(1).sub(smoothstep(0.8, 1.0, t))).mul(0.95)).toVar('wsA');
      const c = vec3(vec3(0.16, 0.15, 0.14).mul(mix(float(0.35), float(1.0), uDzien)).mul(vSJ));
      const zar = vec3(vec3(1.0, 0.36, 0.08).mul(exp(s.mul(s).mul(-6.0))).mul(float(1).sub(smoothstep(0.0, 0.7, t))).mul(2.2).mul(step(0.5, pal)));
      wyj.assign(vec4(c.mul(a).add(zar.mul(a)), a));
    }).Else(() => {
      // ŁUK elektryczny: cienki rdzeń biało-błękitny z poświatą, migocze i gaśnie
      const rdzen = exp(s.mul(s).mul(-14.0));
      const pos = exp(s.mul(s).mul(-2.5)).mul(0.35);
      const mig = float(step(0.35, mx_noise_float(vec2(t.mul(40.0), vSC.z.mul(91.0))).add(0.5))).toVar('wsMig');
      const konce = smoothstep(0.0, 0.08, u).mul(float(1).sub(smoothstep(0.92, 1.0, u)));
      const k = float(rdzen.add(pos).mul(konce).mul(vSJ).mul(float(1).sub(t)).mul(mig.mul(0.7).add(0.3))).toVar('wsLk');
      wyj.assign(vec4(mix(vec3(0.35, 0.65, 1.3), vec3(1.0, 1.0, 1.1), rdzen).mul(k), 0));
    });
    return wyj;
  })();
  const siatkaS = new THREE.Mesh(geoS, matS);
  siatkaS.name = 'Wybuchy trafień — iskry i odłamki';
  siatkaS.frustumCulled = false;
  siatkaS.renderOrder = 31;
  scena.add(siatkaK, siatkaS);

  // ── EMISJA
  const lerp = (ab, m) => ab[0] + ab[1] * m;
  const ile = (ab, m) => { const x = lerp(ab, m); return Math.floor(x) + (losuj() < x - Math.floor(x) ? 1 : 0); };
  /** Liczba z przedziału [a, b] (albo stała). */
  const zakres = (ab) => (typeof ab === 'number' ? ab : ab[0] + (ab[1] - ab[0]) * losuj());
  /** Liczba całkowita z przedziału [a, b] (albo stała). */
  const zakresN = (ab) => (typeof ab === 'number' ? ab : Math.floor(ab[0] + (ab[1] - ab[0] + 1) * losuj()));
  const stat = { wybuchy: 0, kule: 0, smugi: 0, trafienia: { tempest: 0, yamato: 0, helios: 0 }, wyloty: 0, pozary: 0 };
  // barwa kolejnych cząstek (stan — bez tablic w wywołaniach) i parametr (paleta smugi, żarzący się odłamek)
  let bR = 1, bG = 1, bB = 1, prm = 0;
  const barwa = (c) => { bR = c[0]; bG = c[1]; bB = c[2]; };
  const dodaj = (P, rodz, x, y, z, vx, vy, vz, zycie, r0, r1, jasn, opor = 0, wypor = 0, opoznienie = 0) => {
    const k = P.nast;
    P.nast = (k + 1) % P.n;
    P.p[3 * k] = x; P.p[3 * k + 1] = y; P.p[3 * k + 2] = z;
    P.v[3 * k] = vx; P.v[3 * k + 1] = vy; P.v[3 * k + 2] = vz;
    P.wiek[k] = -opoznienie; P.zycie[k] = zycie; P.r0[k] = r0; P.r1[k] = r1; P.rodz[k] = rodz;
    P.ziarno[k] = losuj(); P.jasn[k] = jasn; P.opor[k] = opor; P.wypor[k] = wypor;
    P.barwa[3 * k] = bR; P.barwa[3 * k + 1] = bG; P.barwa[3 * k + 2] = bB; P.param[k] = prm;
  };
  const _n = [0, 0, 0];
  /** Kierunek losowy w półkuli wokół n (skupiony: 0 — cała półkula, 1 — wzdłuż n). */
  const wPolkuli = (nx, ny, nz, skup, out) => {
    let x = losuj() * 2 - 1, y = losuj() * 2 - 1, zz = losuj() * 2 - 1;
    let l = Math.sqrt(x * x + y * y + zz * zz) || 1;
    x /= l; y /= l; zz /= l;
    if (x * nx + y * ny + zz * nz < 0) { x = -x; y = -y; zz = -zz; }
    x += nx * skup; y += ny * skup; zz += nz * skup;
    l = Math.sqrt(x * x + y * y + zz * zz) || 1;
    out[0] = x / l; out[1] = y / l; out[2] = zz / l;
    return out;
  };
  const _nn = [0, 0, 0];
  /** Normalna trafienia: ku strzelającemu (−lot), w górę. */
  const normalnaTrafienia = (dx, dy, dz, out) => {
    const nx = -dx, ny = -dy, nz = Math.max(-dz, 0) + 0.25;
    const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
    out[0] = nx / l; out[1] = ny / l; out[2] = nz / l;
    return out;
  };

  /** Wybuch ogólny w punkcie (x, y, z) z normalną (nx, ny, nz) — strona, ku której leci (z fasady na zewnątrz), moc ~0,3–2. */
  function wybuch(x, y, z, nx, ny, nz, moc = 1) {
    const ln = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
    nx /= ln; ny /= ln; nz /= ln;
    stat.wybuchy++;
    const m = Math.max(0, moc);
    prm = 0;
    // środek kłębów chwilę przed fasadą (nie w bryle)
    const R1o = lerp(W.ogien.r1, m);
    const cx = x + nx * R1o * 0.35, cy = y + ny * R1o * 0.35, cz = Math.max(1, z + nz * R1o * 0.35);
    // błysk najwyżej jak Yamato (większy przy przewrocie wieży zalewał bloomem pół kadru)
    const mb = Math.min(m, 1);
    barwa(BARWA.blyskOgien);
    dodaj(kule, RODZ.BLYSK, cx, cy, cz, 0, 0, 0, lerp(W.blysk.zycie, mb), lerp(W.blysk.r, mb), lerp(W.blysk.r, mb), lerp(W.blysk.jasn, mb));
    for (let i = ile(W.ogien.n, m); i > 0; i--) {
      wPolkuli(nx, ny, nz, 1.2, _n);
      const v = lerp(W.ogien.v, m) * (0.4 + 0.6 * losuj());
      const s = 0.6 + 0.5 * losuj();
      dodaj(kule, RODZ.OGIEN, cx + _n[0] * R1o * 0.25 * losuj(), cy + _n[1] * R1o * 0.25 * losuj(), cz + _n[2] * R1o * 0.25 * losuj(),
        _n[0] * v, _n[1] * v, _n[2] * v + 6, lerp(W.ogien.zycie, m) * (0.8 + 0.4 * losuj()), lerp(W.ogien.r0, m) * s, R1o * s, 1, 2.5, W.ogien.wypor);
    }
    barwa(BARWA.dym);
    for (let i = ile(W.dym.n, m); i > 0; i--) {
      wPolkuli(nx, ny, nz, 1.5, _n);
      const v = lerp(W.dym.v, m) * (0.5 + 0.5 * losuj());
      const s = 0.7 + 0.5 * losuj();
      dodaj(kule, RODZ.DYM, cx + _n[0] * R1o * 0.4, cy + _n[1] * R1o * 0.4, cz + _n[2] * R1o * 0.4,
        _n[0] * v, _n[1] * v, _n[2] * v + 4, lerp(W.dym.zycie, m) * (0.75 + 0.5 * losuj()), lerp(W.dym.r0, m) * s, lerp(W.dym.r1, m) * s, 1, 0.6, W.dym.wypor,
        W.dym.opoznienie * (0.5 + losuj()));
    }
    barwa(BARWA.pyl);
    for (let i = ile(W.pyl.n, m); i > 0; i--) {
      wPolkuli(nx, ny, nz, 0.6, _n);
      const v = lerp(W.pyl.v, m) * (0.4 + 0.6 * losuj());
      const s = 0.6 + 0.6 * losuj();
      dodaj(kule, RODZ.PYL, x + _n[0] * 3, y + _n[1] * 3, Math.max(1, z + _n[2] * 3),
        _n[0] * v, _n[1] * v, _n[2] * v, lerp(W.pyl.zycie, m) * (0.7 + 0.6 * losuj()), lerp(W.pyl.r0, m) * s, lerp(W.pyl.r1, m) * s, 1, 1.6, -6);
    }
    for (let i = ile(W.iskry.n, m); i > 0; i--) {
      wPolkuli(nx, ny, nz, 0.35, _n);
      const v = lerp(W.iskry.v, m) * (0.35 + 0.65 * losuj());
      dodaj(smugi, RODZ.ISKRA, cx, cy, cz, _n[0] * v, _n[1] * v, _n[2] * v + 30, lerp(W.iskry.zycie, m) * (0.6 + 0.8 * losuj()),
        lerp(W.iskry.szer, m) * (0.6 + 0.8 * losuj()), 0, W.iskry.jasn * (0.6 + 0.8 * losuj()), 1.4, -0.35 * W.g);
    }
    for (let i = ile(W.odlamki.n, m); i > 0; i--) {
      wPolkuli(nx, ny, nz, 0.5, _n);
      const v = lerp(W.odlamki.v, m) * (0.3 + 0.7 * losuj());
      dodaj(smugi, RODZ.ODLAMEK, x + _n[0] * 2, y + _n[1] * 2, Math.max(1, z + _n[2] * 2), _n[0] * v, _n[1] * v, _n[2] * v + 40,
        lerp(W.odlamki.zycie, m) * (0.7 + 0.6 * losuj()), lerp(W.odlamki.rozmiar, m) * (0.5 + losuj()), 0, 0.7 + 0.6 * losuj(), 0.3, -W.g);
    }
  }

  /** Trafienie pocisku (dawne API): w punkcie (x, y, z), lot w kierunku (dx, dy, dz) — wybuch ogólny ku strzelającemu. */
  function trafienie(x, y, z, dx, dy, dz, moc) {
    wybuch(x, y, z, -dx, -dy, Math.max(-dz, 0) + 0.25, moc);
  }

  // ── STYLE BRONI
  /** Iskry w stożku wokół n (skup), paleta, prędkość [a, b], życie [a, b], szerokość, jasność, opór, przyspieszenie z. */
  function iskry(n, x, y, z, nx, ny, nz, skup, paleta, v, zycie, szer, jasn, opor, az, vx0 = 0, vy0 = 0, vz0 = 0) {
    prm = paleta;
    for (let i = 0; i < n; i++) {
      wPolkuli(nx, ny, nz, skup, _n);
      const vv = zakres(v);
      dodaj(smugi, RODZ.ISKRA, x, y, z, vx0 + _n[0] * vv, vy0 + _n[1] * vv, vz0 + _n[2] * vv, zakres(zycie),
        szer * (0.6 + 0.8 * losuj()), 0, jasn * (0.6 + 0.8 * losuj()), opor, az);
    }
    prm = 0;
  }
  /** Odłamki betonu (ciemne, z grawitacją); `zarzace` — ułamek żarzących się. */
  function odlamki(n, x, y, z, nx, ny, nz, skup, v, rozmiar, zarzace = 0) {
    for (let i = 0; i < n; i++) {
      wPolkuli(nx, ny, nz, skup, _n);
      const vv = zakres(v);
      prm = losuj() < zarzace ? 1 : 0;
      dodaj(smugi, RODZ.ODLAMEK, x + _n[0] * 2, y + _n[1] * 2, Math.max(1, z + _n[2] * 2), _n[0] * vv, _n[1] * vv, _n[2] * vv + 40,
        1.4 + 1.4 * losuj(), zakres(rozmiar), 0, 0.7 + 0.6 * losuj(), 0.3, -W.g);
    }
    prm = 0;
  }
  /** Fontanna ziemi przy trafieniu w grunt: brązowe kłęby w górę, grudy z grawitacją; w wodę — biały słup bryzgów bez grud. */
  function ziemia(nKl, nGrud, x, y, r, v, woda = false) {
    barwa(woda ? BARWA.bryzg : BARWA.ziemia);
    for (let i = 0; i < nKl; i++) {
      wPolkuli(0, 0, 1, woda ? 3 : 1.6, _n);
      const vv = v * (0.5 + 0.5 * losuj()) * (woda ? 1.3 : 1);
      dodaj(kule, RODZ.PYL, x + _n[0] * r * 0.3, y + _n[1] * r * 0.3, 1 + r * 0.2, _n[0] * vv * 0.5, _n[1] * vv * 0.5, vv,
        2.2 + 1.6 * losuj(), r * 0.4, r * (1.1 + 0.6 * losuj()), 1, 1.3, woda ? -40 : -12);
    }
    if (!woda) odlamki(nGrud, x, y, 1, 0, 0, 1, 0.8, [v * 0.6, v * 1.6], [0.8, 2.2]);
  }

  const _w = [0, 0, 0];
  /**
   * Trafienie broni `styl` ('tempest' | 'yamato' | 'helios', inny — wybuch ogólny) w punkt (x, y, z), lot (dx, dy, dz).
   * opcje: { moc (wybuch ogólny), grunt (trafienie w ziemię), wylot ([x, y, z] — przebicie na wylot), budynek (trafienie
   * w budynek — wyrwa i pożar) }.
   */
  function trafienieBroni(styl, x, y, z, dx, dy, dz, opcje = null) {
    const grunt = !!opcje?.grunt;
    const woda = !!opcje?.woda;
    normalnaTrafienia(dx, dy, dz, _nn);
    const nx = _nn[0], ny = _nn[1], nz = _nn[2];
    if (styl === 'tempest') {
      const S = TRAFIENIA.tempest;
      stat.trafienia.tempest++;
      const cx = x + nx * 2, cy = y + ny * 2, cz = Math.max(1, z + nz * 2);
      barwa(S.blysk.barwa);
      dodaj(kule, RODZ.BLYSK, cx, cy, cz, 0, 0, 0, S.blysk.zycie, S.blysk.r, S.blysk.r, S.blysk.jasn);
      barwa(BARWA.jon);
      dodaj(kule, RODZ.PLAZMA, cx, cy, cz, nx * 12, ny * 12, nz * 12, S.jon.zycie, S.jon.r0, zakres(S.jon.r1), S.jon.jasn, 3);
      // łuki elektryczne: od punktu trafienia po fasadzie (styczne do normalnej) i trochę na zewnątrz
      for (let i = zakresN(S.luki.n); i > 0; i--) {
        wPolkuli(nx, ny, nz, -0.55, _n);
        const L = zakres(S.luki.dl);
        prm = 1;
        dodaj(smugi, RODZ.LUK, x + nx, y + ny, z + nz, 0, 0, 0, zakres(S.luki.zycie), S.luki.szer, 0, S.luki.jasn);
        // głowa łuku (koniec) w buforze jako druga pozycja: prędkość × życie = wektor łuku (stoi w miejscu)
        const k = (smugi.nast + smugi.n - 1) % smugi.n;
        smugi.v[3 * k] = _n[0] * L; smugi.v[3 * k + 1] = _n[1] * L; smugi.v[3 * k + 2] = _n[2] * L;
      }
      prm = 0;
      iskry(zakresN(S.iskry.n), cx, cy, cz, nx, ny, nz, 0.45, PALETA.JON, S.iskry.v, S.iskry.zycie, S.iskry.szer, S.iskry.jasn, 1.2, -0.35 * W.g);
      barwa(BARWA.pyl);
      for (let i = 0; i < S.pyl.n; i++) {
        wPolkuli(nx, ny, nz, 0.7, _n);
        const v = zakres(S.pyl.v);
        dodaj(kule, RODZ.PYL, x + _n[0] * 2, y + _n[1] * 2, Math.max(1, z + _n[2] * 2), _n[0] * v, _n[1] * v, _n[2] * v,
          zakres(S.pyl.zycie), S.pyl.r0, zakres(S.pyl.r1), 1, 1.6, -5);
      }
      odlamki(zakresN(S.odlamki.n), x, y, z, nx, ny, nz, 0.5, S.odlamki.v, S.odlamki.rozmiar);
      if (grunt) ziemia(S.grunt.ziemia, zakresN(S.grunt.grudy), x, y, 8, 60, woda);
      // przebicie na wylot: snop odprysków i pył z drugiej strony bryły (wzdłuż lotu)
      const wy = opcje?.wylot;
      if (wy) {
        const l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
        const ex = dx / l, ey = dy / l, ez = dz / l;
        iskry(zakresN(S.przebicie.iskry), wy[0], wy[1], wy[2], ex, ey, ez, 1.8, PALETA.JON, S.przebicie.v, S.iskry.zycie, S.iskry.szer, S.iskry.jasn, 1.0, -0.35 * W.g);
        barwa(BARWA.pyl);
        for (let i = 0; i < S.przebicie.pyl; i++) {
          dodaj(kule, RODZ.PYL, wy[0] + ex * 3, wy[1] + ey * 3, Math.max(1, wy[2] + ez * 3), ex * 45, ey * 45, ez * 45, 1.3, 4, 16, 1, 1.8, -4);
        }
        odlamki(3, wy[0], wy[1], wy[2], ex, ey, ez, 1.5, [80, 180], [0.8, 1.6]);
      }
      return;
    }
    if (styl === 'yamato') {
      const S = TRAFIENIA.yamato;
      stat.trafienia.yamato++;
      const przyGruncie = grunt || z < S.grunt.zPod;
      const cx = x + nx * 8, cy = y + ny * 8, cz = Math.max(2, z + nz * 8);
      barwa(S.blysk.barwa);
      dodaj(kule, RODZ.BLYSK, cx, cy, cz, 0, 0, 0, S.blysk.zycie, S.blysk.r, S.blysk.r, S.blysk.jasn);
      barwa(S.fala.barwa);
      dodaj(kule, RODZ.FALA, cx, cy, cz, 0, 0, 0, S.fala.zycie, S.fala.r0, S.fala.r1, S.fala.jasn);
      barwa(BARWA.plazma);
      for (let i = 0; i < S.plazma.n; i++) {
        wPolkuli(nx, ny, nz, 1.0, _n);
        const v = 30 + 40 * losuj();
        dodaj(kule, RODZ.PLAZMA, cx + _n[0] * 6, cy + _n[1] * 6, cz + _n[2] * 6, _n[0] * v, _n[1] * v, _n[2] * v + 10,
          zakres(S.plazma.zycie), S.plazma.r0, zakres(S.plazma.r1), S.plazma.jasn, 2.2);
      }
      for (let i = 0; i < S.ogien.n; i++) {
        wPolkuli(nx, ny, nz, 0.9, _n);
        const v = zakres(S.ogien.v);
        dodaj(kule, RODZ.OGIEN, cx + _n[0] * 10, cy + _n[1] * 10, cz + _n[2] * 10, _n[0] * v, _n[1] * v, _n[2] * v + 12,
          zakres(S.ogien.zycie), S.ogien.r0, zakres(S.ogien.r1), 1, 1.8, 22, zakres(S.ogien.opoznienie));
      }
      barwa(BARWA.dymCiezki);
      for (let i = 0; i < S.dym.n; i++) {
        wPolkuli(nx, ny, nz, 1.4, _n);
        const v = zakres(S.dym.v);
        dodaj(kule, RODZ.DYM, cx + _n[0] * 18, cy + _n[1] * 18, cz + _n[2] * 14, _n[0] * v, _n[1] * v, _n[2] * v + 8,
          zakres(S.dym.zycie), S.dym.r0, zakres(S.dym.r1), 1, 0.45, S.dym.wypor, zakres(S.dym.opoznienie));
      }
      barwa(przyGruncie ? BARWA.ziemia : BARWA.pyl);
      for (let i = 0; i < S.pyl.n; i++) {
        wPolkuli(nx, ny, nz, 0.5, _n);
        const v = zakres(S.pyl.v);
        dodaj(kule, RODZ.PYL, x + _n[0] * 6, y + _n[1] * 6, Math.max(2, z + _n[2] * 6), _n[0] * v, _n[1] * v, _n[2] * v,
          zakres(S.pyl.zycie), S.pyl.r0, zakres(S.pyl.r1), 1, 1.2, -4);
      }
      iskry(S.iskry.n, cx, cy, cz, nx, ny, nz, 0.3, PALETA.OGIEN, S.iskry.v, S.iskry.zycie, S.iskry.szer, S.iskry.jasn, 1.1, -0.4 * W.g);
      odlamki(S.odlamki.n, x, y, z, nx, ny, nz, 0.35, S.odlamki.v, S.odlamki.rozmiar, S.odlamki.zarzace);
      // żarząca się wyrwa (budynek) albo krater (grunt) — stygnie ~2,5 s; pożar w niej na kilka sekund
      barwa(S.zar.barwa);
      dodaj(kule, RODZ.ZAR, x + nx * 3, y + ny * 3, Math.max(1, z + nz * 3), 0, 0, 0, S.zar.zycie, S.zar.r, S.zar.r * 1.15, S.zar.jasn);
      pozar(x + nx * 4, y + ny * 4, Math.max(1, z + nz * 2), przyGruncie ? S.pozar.czasGrunt : S.pozar.czas, 1);
      if (przyGruncie) {
        // pierścień pyłu po ziemi (na wodzie — fala bryzgów) i fontanna ziemi
        barwa(woda ? BARWA.bryzg : BARWA.ziemia);
        dodaj(kule, RODZ.PIERSCIEN, x, y, 0.4, 0, 0, 0, S.grunt.zycie, S.grunt.pierscien[0], S.grunt.pierscien[1], 1);
        ziemia(S.grunt.ziemia, S.grunt.grudy, x, y, 30, 120, woda);
      }
      return;
    }
    if (styl === 'helios') {
      const S = TRAFIENIA.helios;
      stat.trafienia.helios++;
      barwa(S.zar.barwa);
      dodaj(kule, RODZ.ZAR, x + nx * 0.8, y + ny * 0.8, Math.max(0.6, z + nz * 0.8), 0, 0, 0, S.zar.zycie, zakres(S.zar.r), zakres(S.zar.r), S.zar.jasn);
      barwa(S.blysk.barwa);
      dodaj(kule, RODZ.BLYSK, x + nx, y + ny, Math.max(0.6, z + nz), 0, 0, 0, S.blysk.zycie, S.blysk.r, S.blysk.r, S.blysk.jasn);
      // krople stopionego metalu: ku strzelającemu i w dół, z pełną grawitacją
      {
        const kz = -0.5, kl = Math.sqrt(nx * nx + ny * ny + kz * kz) || 1;
        iskry(zakresN(S.krople.n), x + nx, y + ny, z + nz, nx / kl, ny / kl, kz / kl, 0.3, PALETA.METAL, S.krople.v, S.krople.zycie, S.krople.szer, S.krople.jasn, 0.4, -W.g);
      }
      if (losuj() < S.dym.szansa) {
        barwa(BARWA.para);
        dodaj(kule, RODZ.DYM, x + nx * 2, y + ny * 2, Math.max(1, z + nz * 2), nx * 6, ny * 6, 8, zakres(S.dym.zycie), S.dym.r0, zakres(S.dym.r1), 1, 0.8, S.dym.wypor);
      }
      if (grunt) {
        barwa(woda ? BARWA.para : BARWA.ziemia);
        dodaj(kule, RODZ.PYL, x, y, 1.5, 0, 0, 10, 1.0, 2, 7, 1, 1.5, 0);
      }
      return;
    }
    trafienie(x, y, z, dx, dy, dz, opcje?.moc ?? 1);
  }

  /**
   * Wylot lufy broni `styl` w punkcie (x, y, z), kierunek lufy (dx, dy, dz), prędkość okrętu (vx, vy, vz) — cząstki ją
   * dziedziczą (błysk jedzie z wieżą).
   */
  function wylotLufy(styl, x, y, z, dx, dy, dz, vx = 0, vy = 0, vz = 0) {
    stat.wyloty++;
    if (styl === 'tempest') {
      const S = TRAFIENIA.tempest.lufa;
      barwa(BARWA.jon);
      dodaj(kule, RODZ.BLYSK, x + dx * 4, y + dy * 4, z + dz * 4, vx, vy, vz, 0.07, S.blysk, S.blysk, S.jasn);
      dodaj(kule, RODZ.PLAZMA, x + dx * 6, y + dy * 6, z + dz * 6, vx + dx * 90, vy + dy * 90, vz + dz * 90, 0.14, 2, 7, 1.2, 4);
      iskry(S.iskry, x, y, z, dx, dy, dz, 5, PALETA.JON, [300, 600], [0.08, 0.16], 0.45, 5, 2, 0, vx, vy, vz);
      return;
    }
    if (styl === 'yamato') {
      const S = TRAFIENIA.yamato.lufa;
      barwa(TRAFIENIA.yamato.blysk.barwa);
      dodaj(kule, RODZ.BLYSK, x + dx * 10, y + dy * 10, z + dz * 10, vx, vy, vz, 0.1, S.blysk, S.blysk, S.jasn);
      barwa(TRAFIENIA.yamato.fala.barwa);
      dodaj(kule, RODZ.FALA, x + dx * 8, y + dy * 8, z + dz * 8, vx, vy, vz, 0.24, 4, S.fala, 1.3);
      barwa(BARWA.plazma);
      for (let i = 0; i < 2; i++) {
        const v = 110 + 90 * i;
        dodaj(kule, RODZ.PLAZMA, x + dx * (8 + 10 * i), y + dy * (8 + 10 * i), z + dz * (8 + 10 * i), vx + dx * v, vy + dy * v, vz + dz * v, 0.2, 5, 18 - 4 * i, 1.4, 5);
      }
      barwa(BARWA.para);
      for (let i = 0; i < S.dym; i++) {
        const v = 40 + 50 * losuj();
        dodaj(kule, RODZ.DYM, x + dx * 12, y + dy * 12, z + dz * 12, vx * 0.3 + dx * v, vy * 0.3 + dy * v, vz * 0.3 + dz * v + 6,
          1.2 + 0.6 * losuj(), 6, 26 + 10 * losuj(), 1, 1.4, 6, 0.03);
      }
      return;
    }
    if (styl === 'helios') {
      const S = TRAFIENIA.helios.lufa;
      barwa(BARWA.jon);
      dodaj(kule, RODZ.ZAR, x + dx * 1.5, y + dy * 1.5, z + dz * 1.5, vx, vy, vz, 0.1, S.r, S.r, S.jasn);
    }
  }

  // ── POŻARY (emitery): ogień i dym w miejscu trafienia przez kilka sekund, słabną z czasem
  const PZ = { n: 0, x: new Float32Array(W.pozaryMax), y: new Float32Array(W.pozaryMax), z: new Float32Array(W.pozaryMax), wiek: new Float32Array(W.pozaryMax), czas: new Float32Array(W.pozaryMax), moc: new Float32Array(W.pozaryMax), dO: new Float32Array(W.pozaryMax), dD: new Float32Array(W.pozaryMax) };
  let pzNast = 0;
  function pozar(x, y, z, czas, moc = 1) {
    const k = PZ.n < W.pozaryMax ? PZ.n++ : (pzNast = (pzNast + 1) % W.pozaryMax);
    PZ.x[k] = x; PZ.y[k] = y; PZ.z[k] = z; PZ.wiek[k] = 0; PZ.czas[k] = czas; PZ.moc[k] = moc; PZ.dO[k] = 0; PZ.dD[k] = 0;
    stat.pozary++;
  }
  function krokPozarow(dt) {
    for (let k = 0; k < PZ.n; k++) {
      if (PZ.wiek[k] >= PZ.czas[k]) continue;
      PZ.wiek[k] += dt;
      const s = 1 - PZ.wiek[k] / PZ.czas[k];
      const m = PZ.moc[k] * s;
      // ogień ~10 kłębów/s, dym ~2/s (słabną z czasem)
      PZ.dO[k] += dt * 10 * m;
      PZ.dD[k] += dt * 2.2 * (0.4 + 0.6 * s) * PZ.moc[k];
      prm = 0;
      while (PZ.dO[k] >= 1) {
        PZ.dO[k] -= 1;
        const a = losuj() * Math.PI * 2, r = 6 * losuj();
        dodaj(kule, RODZ.OGIEN, PZ.x[k] + Math.cos(a) * r, PZ.y[k] + Math.sin(a) * r, PZ.z[k] + 2 * losuj(), Math.cos(a) * 4, Math.sin(a) * 4, 14 + 10 * losuj(),
          0.55 + 0.4 * losuj(), 4, (10 + 8 * losuj()) * (0.5 + 0.5 * s), 0.7 + 0.3 * s, 1.5, 26);
      }
      barwa(BARWA.dymCiezki);
      while (PZ.dD[k] >= 1) {
        PZ.dD[k] -= 1;
        dodaj(kule, RODZ.DYM, PZ.x[k] + 4 * (losuj() - 0.5), PZ.y[k] + 4 * (losuj() - 0.5), PZ.z[k] + 6, 3 * (losuj() - 0.5), 3 * (losuj() - 0.5), 18,
          3.5 + 2 * losuj(), 8, 34 + 22 * losuj(), 1, 0.4, 16, 0.15);
      }
    }
    // zakończone z końca listy
    while (PZ.n > 0 && PZ.wiek[PZ.n - 1] >= PZ.czas[PZ.n - 1]) PZ.n--;
  }

  /** Przewrót wieży: duży wybuch u podstawy (strona przeciwna upadkowi) i kurz dookoła cięcia o promieniu r. */
  function przewrot(x, y, z, r, nx, ny) {
    wybuch(x - nx * r * 0.5, y - ny * r * 0.5, z, -nx, -ny, 0.3, 1.3);
    const ileK = 8;
    barwa(BARWA.pyl);
    for (let i = 0; i < ileK; i++) {
      const a = (i / ileK) * Math.PI * 2 + losuj() * 0.5;
      const cx = Math.cos(a), cy = Math.sin(a);
      const v = 35 + 30 * losuj();
      dodaj(kule, RODZ.PYL, x + cx * r, y + cy * r, Math.max(2, z * 0.3), cx * v, cy * v, 4, 2.2 + losuj(), 12, 45 + 25 * losuj(), 1, 1.1, -3);
    }
  }

  /** O — odbudowa: wszystkie cząstki i pożary gasną. */
  function wyczysc() {
    kule.zycie.fill(-1);
    smugi.zycie.fill(-1);
    PZ.n = 0;
    geoK.instanceCount = 0;
    geoS.instanceCount = 0;
  }

  const _kier = new THREE.Vector3();
  /** Klatka: ruch cząstek (dt — czas obrazu [s]), pożary, dane instancji, kierunek kamery (smugi). */
  function klatka(dt, kamera) {
    if (kamera) { kamera.getWorldDirection(_kier); uKierKam.value.copy(_kier); }
    if (PZ.n) krokPozarow(dt);
    // kłęby
    let n = 0;
    const K = kule;
    for (let k = 0; k < K.n; k++) {
      if (K.zycie[k] <= 0) continue;
      K.wiek[k] += dt;
      if (K.wiek[k] >= K.zycie[k]) { K.zycie[k] = -1; continue; }
      if (K.wiek[k] < 0) continue;
      const tl = Math.exp(-K.opor[k] * dt);
      const b = 3 * k;
      K.v[b] *= tl; K.v[b + 1] *= tl; K.v[b + 2] = K.v[b + 2] * tl + K.wypor[k] * dt;
      K.p[b] += K.v[b] * dt; K.p[b + 1] += K.v[b + 1] * dt; K.p[b + 2] = Math.max(0.5, K.p[b + 2] + K.v[b + 2] * dt);
      const t = K.wiek[k] / K.zycie[k];
      const rodz = K.rodz[k];
      const e = rodz === RODZ.OGIEN || rodz === RODZ.PLAZMA ? 1 - (1 - t) ** 3 : rodz === RODZ.BLYSK || rodz === RODZ.ZAR ? t * 0.15 : rodz === RODZ.FALA || rodz === RODZ.PIERSCIEN ? 1 - (1 - t) ** 2 : Math.sqrt(t);
      const o = 12 * n++;
      daneK[o] = K.p[b]; daneK[o + 1] = K.p[b + 1]; daneK[o + 2] = K.p[b + 2]; daneK[o + 3] = K.r0[k] + (K.r1[k] - K.r0[k]) * e;
      daneK[o + 4] = t; daneK[o + 5] = rodz; daneK[o + 6] = K.ziarno[k]; daneK[o + 7] = K.jasn[k];
      daneK[o + 8] = K.barwa[b]; daneK[o + 9] = K.barwa[b + 1]; daneK[o + 10] = K.barwa[b + 2]; daneK[o + 11] = 0;
    }
    geoK.instanceCount = n;
    if (n) zbierzZakres(buforK, 0, 12 * n);
    stat.kule = n;
    // smugi
    let m = 0;
    const S = smugi;
    for (let k = 0; k < S.n; k++) {
      if (S.zycie[k] <= 0) continue;
      S.wiek[k] += dt;
      if (S.wiek[k] >= S.zycie[k]) { S.zycie[k] = -1; continue; }
      if (S.wiek[k] < 0) continue;
      const b = 3 * k;
      const t = S.wiek[k] / S.zycie[k];
      const o = 12 * m++;
      if (S.rodz[k] === RODZ.LUK) {
        // łuk stoi: od punktu do punktu + wektor (v)
        daneS[o] = S.p[b]; daneS[o + 1] = S.p[b + 1]; daneS[o + 2] = S.p[b + 2]; daneS[o + 3] = S.r0[k];
        daneS[o + 4] = S.p[b] + S.v[b]; daneS[o + 5] = S.p[b + 1] + S.v[b + 1]; daneS[o + 6] = S.p[b + 2] + S.v[b + 2]; daneS[o + 7] = S.jasn[k];
        daneS[o + 8] = t; daneS[o + 9] = RODZ.LUK; daneS[o + 10] = S.ziarno[k]; daneS[o + 11] = S.param[k];
        continue;
      }
      const tl = Math.exp(-S.opor[k] * dt);
      S.v[b] *= tl; S.v[b + 1] *= tl; S.v[b + 2] = S.v[b + 2] * tl + S.wypor[k] * dt;
      S.p[b] += S.v[b] * dt; S.p[b + 1] += S.v[b + 1] * dt; S.p[b + 2] += S.v[b + 2] * dt;
      const odl = S.rodz[k] === RODZ.ODLAMEK;
      if (S.p[b + 2] < 0.4) {
        // grunt: odłamek leży, iskra gaśnie
        S.p[b + 2] = 0.4;
        if (odl) { S.v[b] = 0; S.v[b + 1] = 0; S.v[b + 2] = 0; } else { S.zycie[k] = -1; m--; continue; }
      }
      const r = S.r0[k];
      // ogon: droga z ostatnich ~30 ms (iskra), odłamek — co najmniej własny rozmiar
      let tx = S.v[b] * 0.03, ty = S.v[b + 1] * 0.03, tz = S.v[b + 2] * 0.03;
      const dl = Math.sqrt(tx * tx + ty * ty + tz * tz);
      if (odl && dl < r) { if (dl > 1e-4) { const k2 = r / dl; tx *= k2; ty *= k2; tz *= k2; } else { tx = r; ty = 0; tz = 0; } }
      daneS[o] = S.p[b] - tx; daneS[o + 1] = S.p[b + 1] - ty; daneS[o + 2] = S.p[b + 2] - tz; daneS[o + 3] = r;
      daneS[o + 4] = S.p[b]; daneS[o + 5] = S.p[b + 1]; daneS[o + 6] = S.p[b + 2]; daneS[o + 7] = S.jasn[k];
      daneS[o + 8] = t; daneS[o + 9] = S.rodz[k]; daneS[o + 10] = S.ziarno[k]; daneS[o + 11] = S.param[k];
    }
    geoS.instanceCount = m;
    if (m) zbierzZakres(buforS, 0, 12 * m);
    stat.smugi = m;
  }

  return {
    siatki: [siatkaK, siatkaS], RODZ, trafienie, trafienieBroni, wylotLufy, wybuch, przewrot, pozar, wyczysc, klatka,
    /** Rozgrzewka pod kurtyną: liczniki ≥ 2 (pipeline z instancjami, pass sceny). Zwraca przywrócenie. */
    rozgrzewka() {
      const k = geoK.instanceCount, s = geoS.instanceCount;
      geoK.instanceCount = 2; geoS.instanceCount = 2;
      return () => { geoK.instanceCount = k; geoS.instanceCount = s; };
    },
    stats() { return { ...stat, trafienia: { ...stat.trafienia }, pozaryZywe: PZ.n }; },
  };
}
