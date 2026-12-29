// Budowa miasta — DRUKARKI Z CYTADELI (suwnice), KURTYNY DRUKU, PLACE BUDOWY i DOKI (stopniowy wzrost zabudowy, P1 + P2
// 2026-12-09; logika: `src/game/cityBuilder/wzrostBudowy.js`). Partie instancji, każda JEDNYM rysunkiem, materiały TSL
// budowane raz, wszystko rozgrzane na starcie:
//  - DRUKARKI: mały statek roboczy Terra Novy zbudowany w kodzie (bez plików modeli) — kadłub w ciepłej bieli, kabina,
//    grafitowy kil, złote linie; po bokach TELESKOPOWE WYSIĘGNIKI (korzeń i cztery człony), pod nimi BELKA DRUKUJĄCA ze
//    świecącą dyszą na całej długości, na końcach gondole wentylatorów ze światłami pozycyjnymi (czerwone z lewej, zielone
//    z prawej) i stroboskop na ogonie. Nad działką drukarka ROZSUWA wysięgniki do szerokości budowli (decyzja użytkownika
//    2026-12-09: „zeby rozsuwala sie do szerokosci drukowanego bloku”): wierzchołki członów, belki i gondoli przesuwają się
//    w shaderze o (rozpiętość − złożona) × udział członu (atrybut `rozs`), rozpiętość na egzemplarz z rekordu — bez nowych
//    siatek i pipeline'ów. W locie złożona (~22 m).
//  - KURTYNY: jasna kurtyna od dyszy w dół do linii druku na całej szerokości belki (pionowa wstęga w osi belki), smugi
//    biegną w dół, jaśniej przy dyszy i na linii; addytywnie, luminancja > 1, bez zapisu głębi i mgły, dwustronnie.
//  - PLACE BUDOWY: płyta działki, obrys w pasy, znacznik celu, lampy na narożach (bez zmian z P1).
//  - RUSZTOWANIA ULEPSZEŃ (2026-12-11, decyzja użytkownika: „zasłania się je placem budowy i rośnie inaczej”): skrzynia
//    z siatki budowlanej na rzucie budynku grupy przejścia — płot w pasy u dołu, słupki i rygle co kondygnację, złota
//    listwa i świecąca linia pracy na szczycie, gdy osłona rośnie, lampy nocą; góra otwarta, płachta tylko na czas
//    podmiany starych domów. Wysokość liczy shader
//    z rekordu (wznos, nadruk nad linią druku, opad — `wysokoscRusztowania` logiki) i czasu symulacji; rzuca cień.
//  - DOKI: osiem platform przy pierścieniu wieży cytadeli (pokład z grafitu, belka do wieży, bursztynowa listwa świateł
//    na krawędzi) — jedna siatka statyczna.
//
// SPÓJNE BUDOWANIE (2026-12-27, `jezykBudowy.js`): drony drogowe mają taką samą rozsuwaną belkę z dyszą jak drukarki (`rozs`),
// plac i rusztowanie gną się po łuku razem z domem (`iPC`, `iRD` = krzywizna, miejsce rzutu, wysokość podstawy), plac
// rozwija się od chodnika w głąb, a pod każdą linią pracy wzbija się pył (`pylBudowy3D.js`). `styl === 'dawny'` w stanie
// wzrostu i budowy dróg — poprzednia animacja.
import * as THREE from 'three/webgpu';
import {
  Fn, abs, attribute, clamp, cos, exp, float, floor, fract, frontFacing, fwidth, length, max, min, mix, normalGeometry, normalLocal, positionGeometry,
  select, sin, smoothstep, step, uint, uniform, varying, varyingProperty, vec2, vec3, vec4
} from 'three/tsl';
import { pozycjaDrukarki, drukBudynku, rozpietoscDrukarki, dokDrukarki, zWpisu, WZROST } from '../../src/game/cityBuilder/wzrostBudowy.js';
import { DYSZ } from '../../src/game/cityBuilder/glowicaDruku.js';
import { pozycjaDrona, BUDOWA_DROG } from '../../src/game/cityBuilder/budowaDrog.js';

import { JEZYK_BUDOWY as J } from './jezykBudowy.js';
import { utworzPylBudowy } from './pylBudowy3D.js';

/** Części drukarki (atrybut `czesc`). */
const CZ = Object.freeze({ biel: 0, grafit: 1, zloto: 2, dysza: 3, czerw: 4, ziel: 5, strob: 6, silnik: 7, szyba: 8, belka: 9 });
/**
 * Wygląd i wymiary: barwy części (liniowo), połowa szerokości złożonej (końce wysięgników `zlozona` m od osi), wysokość
 * dyszy pod środkiem drukarki (`dysza`), plac 0,3 m nad gruntem, doki.
 */
export const DRUKARKI = Object.freeze({
  biel: [0.80, 0.78, 0.73], grafit: [0.05, 0.055, 0.06], zloto: [0.78, 0.56, 0.24], belka: [0.16, 0.17, 0.18],
  czerw: [0.6, 0.05, 0.04], ziel: [0.04, 0.5, 0.1], szyba: [0.02, 0.035, 0.045], silnik: [0.14, 0.1, 0.08],
  zlozona: 9.4, belkaDrona: 1.2, czlony: 4, dysza: 2.75, zPlacu: 0.3, obrysPlacu: 1.6, naroze: 2.2,
  barwaKurtyny: [0.55, 0.86, 1.0], mocKurtyny: 2.4, barwaLinii: [1.0, 0.78, 0.5], mocLinii: 5.0,
  dok: Object.freeze({ dl: 22, szer: 26, grub: 0.8, wieza: 56 })
});

// ------------------------------------------------------------------------------------------------ geometria

/** Zbiera prymitywy w jedną geometrię bez indeksu: position, normal, czesc, rozs (przesunięcie y: ± udział rozpiętości). */
function zbieracz() {
  const pos = [], nor = [], cz = [], rz = [];
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), t = new THREE.Vector3(), v = new THREE.Vector3();
  /** `rozs` — liczba (cały prymityw) albo 'koniec' (wierzchołki y > 0: +1, y < 0: −1 — belka rozciągana). */
  const dodaj = (g, c, [x, y, z], [rx, ry, rz2] = [0, 0, 0], [sx, sy, sz] = [1, 1, 1], rozs = 0) => {
    const n = g.index ? g.toNonIndexed() : g;
    m.compose(t.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz2)), s.set(sx, sy, sz));
    n.applyMatrix4(m);
    const P = n.getAttribute('position'), N = n.getAttribute('normal');
    for (let i = 0; i < P.count; i++) {
      pos.push(P.getX(i), P.getY(i), P.getZ(i));
      v.set(N.getX(i), N.getY(i), N.getZ(i)).normalize();
      nor.push(v.x, v.y, v.z);
      cz.push(c);
      rz.push(rozs === 'koniec' ? Math.sign(P.getY(i)) : rozs);
    }
  };
  const geo = () => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('czesc', new THREE.Float32BufferAttribute(cz, 1));
    g.setAttribute('rozs', new THREE.Float32BufferAttribute(rz, 1));
    return g;
  };
  return { dodaj, geo };
}

/** Drukarka-suwnica (złożona): kadłub, kabina, kil, wysięgniki teleskopowe, belka z dyszą, gondole, światła. */
function geometriaDrukarki() {
  const { dodaj, geo } = zbieracz();
  const R2 = Math.PI / 2, D = DRUKARKI;
  dodaj(new THREE.CapsuleGeometry(2.4, 9, 4, 12), CZ.biel, [0, 0, 0.4], [0, 0, -R2], [1.25, 1, 0.62]);
  dodaj(new THREE.CapsuleGeometry(1.05, 2.6, 3, 10), CZ.szyba, [3.7, 0, 1.45], [0, 0, -R2], [1, 1, 0.55]);
  dodaj(new THREE.BoxGeometry(10, 2.6, 1.2), CZ.grafit, [-0.3, 0, -1.0]);
  for (const y of [2.98, -2.98]) dodaj(new THREE.BoxGeometry(11, 0.16, 0.16), CZ.zloto, [-0.2, y, 0.7]);
  dodaj(new THREE.BoxGeometry(7.5, 0.14, 0.14), CZ.zloto, [-1.2, 0, 1.9]);
  // wysięgniki: korzeń (stały) i człony teleskopu (udział rozpiętości k / n), coraz cieńsze; złota listwa na każdym członie
  for (const sy of [1, -1]) {
    dodaj(new THREE.BoxGeometry(2.0, 9, 1.1), CZ.grafit, [0, sy * 4.5, 0], [0, 0, 0], [1, 1, 1], 0);
    for (let k = 1; k <= D.czlony; k++) {
      const w = 1.8 - k * 0.2, h = 0.95 - k * 0.08, u = sy * k / D.czlony;
      dodaj(new THREE.BoxGeometry(w, 9, h), k % 2 ? CZ.biel : CZ.grafit, [0, sy * 4.5, 0], [0, 0, 0], [1, 1, 1], u);
      dodaj(new THREE.BoxGeometry(0.12, 8.6, 0.12), CZ.zloto, [w / 2 + 0.02, sy * 4.5, h / 2 - 0.1], [0, 0, 0], [1, 1, 1], u);
    }
    // gondola wentylatora na końcu (jedzie z całą rozpiętością), żar od spodu, złoty pierścień, światło pozycyjne
    dodaj(new THREE.CylinderGeometry(1.65, 1.65, 1.0, 16, 1, true), CZ.grafit, [0, sy * D.zlozona, -0.2], [R2, 0, 0], [1, 1, 1], sy);
    dodaj(new THREE.CylinderGeometry(1.4, 1.4, 0.12, 16), CZ.silnik, [0, sy * D.zlozona, -0.66], [R2, 0, 0], [1, 1, 1], sy);
    dodaj(new THREE.CylinderGeometry(1.7, 1.7, 0.1, 16, 1, true), CZ.zloto, [0, sy * D.zlozona, 0.32], [R2, 0, 0], [1, 1, 1], sy);
    dodaj(new THREE.BoxGeometry(0.5, 0.5, 0.5), sy > 0 ? CZ.czerw : CZ.ziel, [0, sy * (D.zlozona + 1.9), -0.2], [0, 0, 0], [1, 1, 1], sy);
    // wieszak belki pod gondolą
    dodaj(new THREE.BoxGeometry(0.5, 0.5, 1.6), CZ.grafit, [0, sy * (D.zlozona - 0.6), -1.4], [0, 0, 0], [1, 1, 1], sy);
  }
  // belka drukująca (rozciągana od końca do końca) i dysza — świecący pas pod belką
  dodaj(new THREE.BoxGeometry(1.0, 2 * D.zlozona, 0.6), CZ.belka, [0, 0, -2.25], [0, 0, 0], [1, 1, 1], 'koniec');
  dodaj(new THREE.BoxGeometry(0.42, 2 * D.zlozona, 0.16), CZ.dysza, [0, 0, -2.62], [0, 0, 0], [1, 1, 1], 'koniec');
  dodaj(new THREE.BoxGeometry(0.45, 0.45, 0.45), CZ.strob, [-6.95, 0, 0.95]);
  return geo();
}

/**
 * DRON DROGOWY (budowa dróg, 2026-12-11): mały kwadrokopter Terra Novy — kadłub w bieli, grafitowa płyta, cztery
 * wentylatory w osłonach ze złotymi pierścieniami, światła pozycyjne, stroboskop, dysza pod spodem (świeci, gdy kładzie
 * nawierzchnię). Ten sam układ atrybutów co drukarka (`rozs` 0) — rysuje go materiał drukarek, bez nowego programu.
 */
function geometriaDrona() {
  const { dodaj, geo } = zbieracz();
  const R2 = Math.PI / 2;
  dodaj(new THREE.CapsuleGeometry(0.9, 2.2, 3, 10), CZ.biel, [0, 0, 0.2], [0, 0, -R2], [1, 1.1, 0.6]);
  dodaj(new THREE.CapsuleGeometry(0.42, 0.8, 3, 8), CZ.szyba, [1.25, 0, 0.62], [0, 0, -R2], [1, 1, 0.55]);
  dodaj(new THREE.BoxGeometry(3.2, 1.3, 0.35), CZ.grafit, [0, 0, -0.42]);
  dodaj(new THREE.BoxGeometry(2.8, 0.08, 0.08), CZ.zloto, [0, 1.02, 0.25]);
  dodaj(new THREE.BoxGeometry(2.8, 0.08, 0.08), CZ.zloto, [0, -1.02, 0.25]);
  for (const [x, y] of [[1.6, 1.7], [1.6, -1.7], [-1.6, 1.7], [-1.6, -1.7]]) {
    dodaj(new THREE.BoxGeometry(0.3, Math.abs(y) - 0.3, 0.22), CZ.grafit, [x * 0.55, y / 2, 0.0]);
    dodaj(new THREE.CylinderGeometry(0.95, 0.95, 0.45, 14, 1, true), CZ.grafit, [x, y, 0.0], [R2, 0, 0]);
    dodaj(new THREE.CylinderGeometry(0.8, 0.8, 0.06, 14), CZ.silnik, [x, y, -0.18], [R2, 0, 0]);
    dodaj(new THREE.CylinderGeometry(1.0, 1.0, 0.06, 14, 1, true), CZ.zloto, [x, y, 0.24], [R2, 0, 0]);
  }
  dodaj(new THREE.BoxGeometry(0.3, 0.3, 0.3), CZ.czerw, [0, 2.85, 0.0]);
  dodaj(new THREE.BoxGeometry(0.3, 0.3, 0.3), CZ.ziel, [0, -2.85, 0.0]);
  dodaj(new THREE.BoxGeometry(0.25, 0.25, 0.25), CZ.strob, [-1.75, 0, 0.55]);
  dodaj(new THREE.BoxGeometry(0.4, 1.0, 0.14), CZ.dysza, [0, 0, -0.66]);
  // belka z dyszą, rozsuwana do szerokości nawierzchni jak belka drukarki (rozpiętość −`belkaDrona` — zwinięta w zero)
  const b = DRUKARKI.belkaDrona;
  dodaj(new THREE.BoxGeometry(0.6, 2 * b, 0.34), CZ.belka, [0, 0, -0.82], [0, 0, 0], [1, 1, 1], 'koniec');
  dodaj(new THREE.BoxGeometry(0.3, 2 * b, 0.14), CZ.dysza, [0, 0, -1.04], [0, 0, 0], [1, 1, 1], 'koniec');
  dodaj(new THREE.BoxGeometry(0.1, 2 * b, 0.1), CZ.zloto, [0.34, 0, -0.68], [0, 0, 0], [1, 1, 1], 'koniec');
  return geo();
}

/** Doki: osiem platform przy pierścieniu wieży (pokład, belka do wieży, listwa świateł) — położenia z logiki. */
function geometriaDokow(W0) {
  const { dodaj, geo } = zbieracz();
  const D = DRUKARKI.dok, n = WZROST.drukarki;
  const Wz = { cytadela: { x: 0, y: 0 }, drukarki: { length: n } };
  for (let i = 0; i < n; i++) {
    const p = dokDrukarki(Wz, i, n), a = Math.atan2(p[1], p[0]), c = Math.cos(a), s = Math.sin(a);
    const zp = p[2] - 3.05 - D.grub / 2;           // pokład pod belką złożonej drukarki
    const r0 = Math.sqrt(p[0] * p[0] + p[1] * p[1]);
    dodaj(new THREE.BoxGeometry(D.dl, D.szer, D.grub), CZ.grafit, [c * r0, s * r0, zp], [0, 0, a]);
    dodaj(new THREE.BoxGeometry(r0 - D.dl / 2 - D.wieza + 1, 3.2, 1.6), CZ.biel, [c * (D.wieza + (r0 - D.dl / 2 - D.wieza) / 2), s * (D.wieza + (r0 - D.dl / 2 - D.wieza) / 2), zp - 0.4], [0, 0, a]);
    const ro = r0 + D.dl / 2;
    dodaj(new THREE.BoxGeometry(0.25, D.szer, 0.25), CZ.dysza, [c * ro, s * ro, zp + D.grub / 2], [0, 0, a]);
    for (const b of [-1, 1]) dodaj(new THREE.BoxGeometry(D.dl, 0.25, 0.25), CZ.zloto, [c * r0 - s * b * D.szer / 2, s * r0 + c * b * D.szer / 2, zp + D.grub / 2], [0, 0, a]);
  }
  return geo();
}

/** Partia instancji: Mesh + InstancedBufferGeometry, rekord `rek` floatów w jednym buforze (pułapki 24 i 42). */
function partia(baza, cap, rek, nazwy, material, nazwa) {
  const ig = new THREE.InstancedBufferGeometry();
  for (const [k, a] of Object.entries(baza.attributes)) ig.setAttribute(k, a);
  if (baza.index) ig.setIndex(baza.index);
  const dane = new Float32Array(cap * rek);
  const bufor = new THREE.InstancedInterleavedBuffer(dane, rek, 1);
  nazwy.forEach((n, i) => ig.setAttribute(n, new THREE.InterleavedBufferAttribute(bufor, 4, i * 4)));
  ig.instanceCount = 0;
  const mesh = new THREE.Mesh(ig, material);
  mesh.name = nazwa;
  mesh.frustumCulled = false;
  mesh.castShadow = false; mesh.receiveShadow = false;
  return { mesh, ig, dane, bufor, cap, rek, n: 0 };
}
function wyslij(pa, n) {
  pa.n = n;
  pa.ig.instanceCount = n;
  pa.bufor.clearUpdateRanges();
  if (n) pa.bufor.addUpdateRange(0, n * pa.rek);
  pa.bufor.needsUpdate = true;
}

// ------------------------------------------------------------------------------------------------ materiały

/** Obrót wektora (x, y, z) o pochylenie (wokół y), przechył (wokół x) i kurs (wokół z). */
const obroc = (v, kurs, poch, przech) => {
  const cp = cos(poch), sp = sin(poch), cr = cos(przech), sr = sin(przech), ck = cos(kurs), sk = sin(kurs);
  const y1 = v.y.mul(cr).sub(v.z.mul(sr)), z1 = v.y.mul(sr).add(v.z.mul(cr));
  const x2 = v.x.mul(cp).add(z1.mul(sp)), z2 = z1.mul(cp).sub(v.x.mul(sp));
  return vec3(x2.mul(ck).sub(y1.mul(sk)), x2.mul(sk).add(y1.mul(ck)), z2);
};

/** Barwa, szorstkość, metaliczność i emisja części (drukarki i doki — ten sam podział części). */
function wygladCzesci(c, U, uCzas, dane) {
  const jest = (n) => step(abs(c.sub(n)), 0.5);
  const D = DRUKARKI;
  const barwa = vec3(...D.biel).mul(jest(CZ.biel)).add(vec3(...D.grafit).mul(jest(CZ.grafit))).add(vec3(...D.zloto).mul(jest(CZ.zloto)))
    .add(vec3(0.3, 0.32, 0.34).mul(jest(CZ.dysza))).add(vec3(...D.czerw).mul(jest(CZ.czerw))).add(vec3(...D.ziel).mul(jest(CZ.ziel)))
    .add(vec3(0.9).mul(jest(CZ.strob))).add(vec3(...D.silnik).mul(jest(CZ.silnik))).add(vec3(...D.szyba).mul(jest(CZ.szyba)))
    .add(vec3(...D.belka).mul(jest(CZ.belka)));
  const szorstkosc = float(0.5).sub(jest(CZ.biel).mul(0.12)).sub(jest(CZ.zloto).mul(0.2)).sub(jest(CZ.szyba).mul(0.42));
  const metal = jest(CZ.zloto).mul(0.85).add(jest(CZ.grafit).mul(0.3)).add(jest(CZ.belka).mul(0.5));
  const emisja = Fn(() => {
    const druk = dane.x, id = dane.y, ciag = dane.z, T = uCzas, noc = U.uNoc;
    const dysza = vec3(0.55, 0.88, 1.0).mul(mix(mix(float(0.15), float(1.2), noc), float(4.5), druk)).mul(sin(T.mul(17.0).add(id)).mul(0.1).add(0.9)).mul(jest(CZ.dysza));
    const zloto = vec3(1.0, 0.66, 0.26).mul(mix(float(0.06), float(1.3), noc)).mul(jest(CZ.zloto));
    const silnik = vec3(1.0, 0.52, 0.22).mul(ciag).mul(mix(float(0.9), float(1.8), noc)).mul(jest(CZ.silnik));
    const blysk = step(fract(T.mul(0.9).add(id.mul(0.173))), 0.12);
    const poz = blysk.mul(6.0).add(0.5).mul(mix(float(0.6), float(1.0), noc));
    const nav = vec3(1.0, 0.05, 0.03).mul(jest(CZ.czerw)).add(vec3(0.05, 1.0, 0.15).mul(jest(CZ.ziel))).mul(poz);
    const strob = vec3(1.0).mul(step(fract(T.mul(0.55).add(id.mul(0.31))), 0.035).mul(9.0)).mul(jest(CZ.strob));
    const kabina = vec3(0.9, 0.72, 0.45).mul(0.35).mul(noc).mul(jest(CZ.szyba));
    return dysza.add(zloto).add(silnik).add(nav).add(strob).add(kabina);
  })();
  return { barwa, szorstkosc, metal, emisja };
}

function materialDrukarek(U, uCzas) {
  const A = attribute('iDA', 'vec4'), B = attribute('iDB', 'vec4'), C = attribute('iDC', 'vec4');
  const m = new THREE.MeshStandardNodeMaterial();
  m.name = 'budowa: drukarki (suwnice)';
  m.positionNode = Fn(() => {
    // rozsunięcie: wierzchołki członów, belki i gondoli w y o udział × (rozpiętość − złożona) z rekordu (`iDC.z`)
    const p = positionGeometry.add(vec3(0.0, attribute('rozs', 'float').mul(C.z), 0.0));
    normalLocal.assign(obroc(attribute('normal', 'vec3'), A.w, B.x, B.y));
    return obroc(p, A.w, B.x, B.y).mul(C.y).add(A.xyz);
  })();
  const c = varying(attribute('czesc', 'float'), 'vDrCzesc').setInterpolation('flat');
  const dane = varying(vec4(B.z, B.w, C.x, 0.0), 'vDrDane').setInterpolation('flat');
  const w = wygladCzesci(c, U, uCzas, dane);
  m.colorNode = w.barwa; m.roughnessNode = w.szorstkosc; m.metalnessNode = w.metal; m.emissiveNode = w.emisja;
  return m;
}

function materialDokow(U, uCzas) {
  const m = new THREE.MeshStandardNodeMaterial();
  m.name = 'budowa: doki drukarek';
  const c = attribute('czesc', 'float');
  const w = wygladCzesci(c, U, uCzas, vec4(0.0, 0.0, 0.0, 0.0));
  m.colorNode = w.barwa; m.roughnessNode = w.szorstkosc; m.metalnessNode = w.metal; m.emissiveNode = w.emisja;
  return m;
}

function materialKurtyn(uCzas) {
  const A = attribute('iWA', 'vec4'), B = attribute('iWB', 'vec4'), C = attribute('iWC', 'vec4');
  const r = attribute('rog', 'vec2');
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  m.name = 'budowa: kurtyny druku';
  m.forceSinglePass = true;
  m.fog = false;
  m.positionNode = Fn(() => {
    // pionowa wstęga w osi belki: x = bok (−1…1) × połowa rozpiętości wzdłuż belki (kurs + 90°), y = 0 dół … 1 góra
    const px = sin(B.w).negate(), py = cos(B.w);
    return vec3(A.x.add(px.mul(r.x).mul(B.z)), A.y.add(py.mul(r.x).mul(B.z)), mix(A.w, A.z, r.y)).mul(step(0.001, B.x));
  })();
  const rv = varying(r, 'vKurRog');
  const dane = varying(B.xyz, 'vKurDane').setInterpolation('flat'), bity = varying(C.xy, 'vKurDysze').setInterpolation('flat');
  m.colorNode = Fn(() => {
    const T = uCzas, moc = dane.x, pol = max(dane.z, 0.5);
    const D = DRUKARKI;
    // brzegi wygaszone (ostatnie ~1,5 m), smugi biegnące w dół co ~0,9 m, jaśniej przy dyszy i na linii
    const xm = rv.x.mul(pol);
    // brzeg węższy przy małych częściach (komin); dysze bez materiału pod sobą nie świecą
    const nr = clamp(floor(rv.x.mul(0.5).add(0.5).mul(DYSZ)), 0.0, DYSZ - 1).toVar(), druga = step(DYSZ / 2 - 0.5, nr);
    const dysza = float(uint(mix(bity.x, bity.y, druga).add(0.5)).shiftRight(uint(nr.sub(druga.mul(DYSZ / 2)))).bitAnd(uint(1)));
    const brzeg = smoothstep(0.0, min(float(1.5), pol.mul(0.3)), pol.sub(abs(xm))).mul(dysza);
    const smugi = fract(xm.div(0.9).add(sin(xm.mul(0.37)).mul(2.0))).sub(0.5).abs().mul(2.0).mul(0.45).add(0.55);
    const bieg = fract(rv.y.mul(6.0).add(T.mul(2.2))).mul(0.35).add(0.65);
    const pion = rv.y.mul(rv.y).mul(0.6).add(0.25).add(float(1.0).sub(smoothstep(0.0, 0.08, rv.y)).mul(1.2));
    const kurt = vec3(...D.barwaKurtyny).mul(D.mocKurtyny).mul(brzeg).mul(smugi).mul(bieg).mul(pion);
    const linia = vec3(...D.barwaLinii).mul(D.mocLinii).mul(float(1.0).sub(smoothstep(0.0, 0.025, rv.y))).mul(brzeg);
    return kurt.add(linia).mul(moc).mul(sin(T.mul(23.0).add(dane.y.mul(3.1))).mul(0.08).add(0.92));
  })();
  m.opacityNode = float(1.0);
  return m;
}

/**
 * Punkt rzutu (q.x wzdłuż frontu, q.y w głąb, względem środka rzutu) → [xy świata, obrót frontu] po gięciu domu. `A` — miejsce
 * (środek rzutu, a przy gięciu środek frontu) i cos / sin obrotu, `G` = (krzywizna, x0, d0). Wzór `giecieBudynkow.js`.
 */
const wygiete = (q, A, G) => {
  const gnie = step(1e-5, abs(G.x)), k = mix(float(1e-3), G.x, gnie);
  const a = k.mul(G.y.add(q.x)), d = G.z.add(q.y), sa = sin(a), h = sin(a.mul(0.5));
  const lx = mix(q.x, sa.div(k).sub(sa.mul(d)), gnie), ly = mix(q.y, h.mul(h).mul(2.0).div(k).add(cos(a).mul(d)), gnie);
  return vec3(lx.mul(A.z).sub(ly.mul(A.w)).add(A.x), lx.mul(A.w).add(ly.mul(A.z)).add(A.y), a.mul(gnie));
};

function materialPlacow(U, uCzas, uCzasW) {
  const A = attribute('iPA', 'vec4'), B = attribute('iPB', 'vec4'), C = attribute('iPC', 'vec4'), E = attribute('iPD', 'vec4');
  const m = new THREE.MeshStandardNodeMaterial({ polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  m.name = 'budowa: place budowy';
  const D = DRUKARKI;
  m.positionNode = Fn(() => {
    const q = positionGeometry.xy.mul(B.xy);
    normalLocal.assign(vec3(0.0, 0.0, 1.0));
    const w = wygiete(q, A, C);
    // na zboczu: niżej plac leży płasko na murze cokołu, wyżej idzie po gruncie (płaski chował się pod ziemią)
    const wGore = max(q.x.mul(E.y).add(q.y.mul(E.z)), 0.0);
    return vec3(w.xy, C.w.add(D.zPlacu).add(wGore)).mul(step(0.01, B.x));
  })();
  const lp = varying(positionGeometry.xy.mul(B.xy), 'vPlLok');
  const pol = varying(B, 'vPlB').setInterpolation('flat');
  // plac rozwija się od chodnika (−y) w głąb; na brzegu biegnie ta sama linia pracy co pod belką
  const zasieg = varying(smoothstep(0.0, WZROST.plac.rozwin, uCzasW.sub(E.x)).mul(B.y).mul(2.04), 'vPlZasieg').setInterpolation('flat');
  const doBrzegu = zasieg.sub(lp.y.add(pol.y));
  // pochodne przed czymkolwiek (pułapka 15)
  const fw = max(fwidth(lp.x), fwidth(lp.y)).toVar('plFw');
  // zwykła funkcja JS składająca węzły (wołana w obu Fn — kompilator scala powtórzenia)
  const W = () => {
    const hw = pol.x, hl = pol.y, druk = pol.z, z = pol.w, T = uCzas;
    const e = min(hw.sub(abs(lp.x)), hl.sub(abs(lp.y))).toVar();
    const pas = float(1.0).sub(smoothstep(D.obrysPlacu - 0.1, D.obrysPlacu + 0.1, e)).toVar();
    const paski = step(0.5, fract(lp.x.add(lp.y).div(2.2).sub(druk.mul(T).mul(0.35))));
    // beton z siatką co 5 m (linie wygładzone fwidth) i szum plam z haszu
    const gx = fract(lp.x.div(5.0)), gy = fract(lp.y.div(5.0));
    const d5 = min(min(gx, float(1.0).sub(gx)), min(gy, float(1.0).sub(gy))).mul(5.0);
    const siatka = float(1.0).sub(smoothstep(0.04, max(float(0.08), fw.mul(1.5)), d5)).mul(float(1.0).sub(smoothstep(0.3, 1.2, fw)));
    const beton = vec3(0.30, 0.295, 0.285).mul(float(1.0).sub(siatka.mul(0.25)));
    // znacznik celu w środku: okrąg i krzyż farbą bursztyn
    const R = min(hw, hl).mul(0.32), rr = length(lp);
    const sz = max(float(0.22), fw.mul(1.2));
    const okrag = float(1.0).sub(smoothstep(sz, sz.mul(2.0), abs(rr.sub(R))));
    const krzyz = float(1.0).sub(smoothstep(sz, sz.mul(2.0), min(abs(lp.x), abs(lp.y)))).mul(step(rr, R.mul(1.25)));
    // z daleka (piksel > ~0,4 m) znacznik gaśnie — kilkadziesiąt żółtych krążków nie przykrywa strefy
    const farba = max(okrag, krzyz).mul(float(1.0).sub(smoothstep(0.25, 0.6, fw)));
    const narozeM = step(hw.sub(D.naroze), abs(lp.x)).mul(step(hl.sub(D.naroze), abs(lp.y)));
    const bursztyn = vec3(0.50, 0.32, 0.03);
    let alb = mix(beton, bursztyn.mul(0.85), farba.mul(0.9));
    alb = mix(alb, mix(vec3(0.03, 0.03, 0.032), bursztyn, paski), pas);
    alb = mix(alb, vec3(0.08, 0.08, 0.085), narozeM);
    // lampy na narożach (puls z ziarna działki), nocą mocniej; w druku pasy obrysu lekko świecą nocą
    const lampa = narozeM.mul(step(length(vec2(hw.sub(abs(lp.x)), hl.sub(abs(lp.y)))), 1.0));
    const puls = sin(T.mul(3.0).add(z.mul(6.28))).mul(0.35).add(0.65);
    const em = vec3(1.0, 0.55, 0.12).mul(lampa).mul(puls).mul(mix(float(0.8), float(3.2), U.uNoc))
      .add(bursztyn.mul(pas).mul(paski).mul(druk).mul(U.uNoc).mul(0.5));
    return { alb, em };
  };
  m.colorNode = Fn(() => W().alb)();
  m.maskNode = doBrzegu.greaterThan(0.0);
  m.emissiveNode = Fn(() => W().em.add(vec3(...J.linia).mul(J.mocLinii * 0.6).mul(float(1.0).sub(smoothstep(0.0, max(float(0.5), fw.mul(1.5)), doBrzegu))).mul(step(zasieg, pol.y.mul(2.0)))))();
  m.roughnessNode = float(0.85);
  m.metalnessNode = float(0.0);
  return m;
}


/**
 * Rusztowania: skrzynia jednostkowa (x, y −1…1, z 0…1) skalowana w wierzchołkach do półboków i wysokości osłony. Rekord:
 * iRA (x, y, cos, sin), iRB (hw, hl, tR, hc), iRC (t0, v, hN, tL), iRE (tZ, wolne ×3) — jak `rusztowaniaWzrostu`; `uCzasW` — czas symulacji.
 */
function materialRusztowan(U, uCzas, uCzasW) {
  const A = attribute('iRA', 'vec4'), B = attribute('iRB', 'vec4'), C = attribute('iRC', 'vec4'), Gi = attribute('iRD', 'vec4'), Zm = attribute('iRE', 'vec4');
  const R = WZROST.rusztowanie, D = DRUKARKI;
  const m = new THREE.MeshStandardNodeMaterial();
  m.name = 'budowa: rusztowania ulepszeń';
  m.side = THREE.DoubleSide;                          // góra otwarta: z lotu widać wnętrze ścian
  const vLok = varyingProperty('vec4', 'vRuLok');   // x, y, z lokalnie [m], wysokość osłony
  const vInf = varyingProperty('vec4', 'vRuInf');   // rośnie (0 / 1), normalna z, ściana wzdłuż y, ziarno
  // półboki, linia druku [m], zasunięcie dachu 0…1 (zamknięty tylko w chwili podmiany; tZ < 0 — zawsze)
  const dachT = uCzasW.sub(Zm.x), dachZ = smoothstep(-R.dach, -0.15, dachT).mul(float(1.0).sub(smoothstep(0.3, 1.8, dachT)));
  const pol = varying(vec4(B.xy, clamp(uCzasW.sub(C.x).mul(C.y), 0.0, C.z), mix(dachZ, float(1.0), step(Zm.x, -0.5))), 'vRuB').setInterpolation('flat');
  m.positionNode = Fn(() => {
    const t = uCzasW;
    // po podmianie ściany zjeżdżają do niskiego płotu (jak `wysokoscRusztowania`)
    const zjazd = smoothstep(0.0, R.zjazd, t.sub(Zm.x).sub(R.odkrycie)).mul(step(0.0, Zm.x));
    const wz = min(clamp(t.sub(B.z).mul(R.wznos), 0.0, B.w), mix(B.w, min(float(R.plot), B.w), zjazd)).toVar('ruWz');
    const linia = t.sub(C.x).mul(C.y);
    const nd = clamp(linia, 0.0, C.z).add(R.nad).mul(step(1e-6, C.y));
    const szczyt = max(B.w, C.z.add(R.nad).mul(step(0.01, C.z)));
    const opad = step(0.0, C.w);
    const op = szczyt.mul(clamp(float(1.0).sub(t.sub(C.w).div(R.opadanie)), 0.0, 1.0));
    const h = float(0).toVar('ruH');
    h.assign(min(max(wz, nd), mix(szczyt, op, opad)));
    // rośnie: wznos przed zakryciem albo szczyt prowadzony linią druku; nie w opadzie
    const rosnie = max(step(t.sub(B.z).mul(R.wznos).add(0.01), B.w), step(1e-6, C.y).mul(step(linia.add(0.01), C.z)).mul(step(wz.sub(0.01), nd)))
      .mul(float(1.0).sub(opad));
    const p = positionGeometry, n = normalGeometry;
    const q = vec3(p.x.mul(B.x), p.y.mul(B.y), p.z.mul(h));
    vLok.assign(vec4(q, h));
    vInf.assign(vec4(rosnie, n.z, step(0.5, abs(n.x)), fract(A.x.mul(0.0173).add(A.y.mul(0.0311)))));
    const w = wygiete(q.xy, A, Gi), cw = cos(w.z), sw = sin(w.z);
    const nx = n.x.mul(cw).sub(n.y.mul(sw)), ny = n.x.mul(sw).add(n.y.mul(cw));
    normalLocal.assign(vec3(nx.mul(A.z).sub(ny.mul(A.w)), nx.mul(A.w).add(ny.mul(A.z)), n.z));
    return vec3(w.xy, q.z.add(Gi.w)).mul(step(0.05, h));
  })();
  // pochodne przed czymkolwiek (pułapka 15)
  const wzd = mix(vLok.x, vLok.y, vInf.z);                // wzdłuż ściany [m]
  const fw = max(max(fwidth(wzd), fwidth(vLok.z)), max(fwidth(vLok.x), fwidth(vLok.y))).toVar('ruFw');
  const brzegD = min(pol.x.sub(abs(vLok.x)), pol.y.sub(abs(vLok.y)));
  // spodu nie ma; dach: pomost 1,2 m przy ścianie stoi zawsze, dwie połowy płachty zjeżdżają się od boków do środka
  const PODEST = 1.2;
  m.maskNode = vInf.y.greaterThan(-0.5).and(vInf.y.lessThan(0.5).or(brzegD.lessThan(PODEST)).or(abs(vLok.x).greaterThan(pol.x.mul(float(1.0).sub(pol.w)))));
  const W = () => {
    const x = vLok.x, y = vLok.y, z = vLok.z, h = vLok.w, rosnie = vInf.x, dach = step(0.5, vInf.y), ziarno = vInf.w;
    const wewn = select(frontFacing, float(0.0), float(1.0));
    const zg = h.sub(z);                                    // od szczytu w dół [m]
    const bursztyn = vec3(0.50, 0.32, 0.03), grafit = vec3(...D.grafit), siatka = vec3(...D.biel);
    // linia ramy: grubość co najmniej piksel, gaśnie, gdy pole ma kilka pikseli
    const rama = (v, okres, gr) => {
      const f = fract(v.div(okres)), d = min(f, float(1.0).sub(f)).mul(okres), w = max(float(gr), fw.mul(0.7));
      return float(1.0).sub(smoothstep(w, w.add(max(fw, 0.02)), d)).mul(float(1.0).sub(smoothstep(0.12, 0.3, fw.div(okres))));
    };
    // ŚCIANA: jedna jasna siatka budowlana naciągnięta na rusztowanie — pionowe pasy tkaniny różnią się o kilka procent,
    // rama tylko przez nią przebija. AGENT: bez pól w różnych barwach (2026-12-28: szachownica wyglądała jak błąd)
    const pas = fract(sin(floor(wzd.div(3.6)).mul(12.9898).add(ziarno.mul(78.233))).mul(43758.5453)).sub(0.5).mul(0.09);
    const falda = sin(wzd.mul(3.49)).mul(0.025).mul(float(1.0).sub(smoothstep(0.2, 0.6, fw)));
    const plachta = siatka.mul(float(0.80).add(pas).add(falda));
    const slupy = max(rama(wzd, 3.6, 0.07).mul(0.35), rama(z, 3.0, 0.06).mul(0.45)), pomosty = max(rama(z, 9.0, 0.22), rama(wzd, 14.4, 0.16).mul(0.7)).mul(0.65);
    const kratka = max(slupy, pomosty);
    const naZewn = mix(plachta, vec3(0.17, 0.175, 0.185), kratka);
    // od środka: ciemniejsza siatka, rama i pomosty wyraźne
    const odSrodka = mix(siatka.mul(0.42), vec3(0.10, 0.103, 0.11), min(kratka.mul(1.5), 1.0));
    let sciana = mix(naZewn, odSrodka, wewn);
    // płot u dołu: pasy bursztyn / grafit (z daleka zlewają się w jedną barwę), nad nim złota listwa
    const paski = mix(step(0.5, fract(wzd.add(z).div(1.6))), float(0.5), smoothstep(0.25, 0.6, fw));
    const plot = step(z, 2.4).mul(wewn.oneMinus());
    sciana = mix(sciana, mix(grafit, bursztyn, paski), plot);
    sciana = mix(sciana, vec3(...D.zloto), step(2.4, z).mul(step(z, 2.7)).mul(wewn.oneMinus()));
    // szczyt: złota listwa (0,25–0,8 m od góry), nad nią grafitowa kapa
    const listwa = step(zg, 0.8);
    sciana = mix(sciana, mix(vec3(...D.zloto), grafit, step(zg, 0.25)), listwa);
    // DACH: pomost przy ścianie; płachta na czas podmiany z tej samej siatki, na dźwigarach co 4,8 m
    const plachtaD = mix(siatka.mul(0.74), vec3(0.17, 0.175, 0.185), max(rama(y, 4.8, 0.12), rama(x, 14.4, 0.16)).mul(0.6));
    const pomost = mix(vec3(0.16, 0.165, 0.175), vec3(...D.zloto), step(brzegD, 0.25));
    const dachA = mix(plachtaD, pomost, step(brzegD, PODEST));
    const alb = mix(sciana, dachA, dach);
    // linia pracy (gdy osłona rośnie): pas tuż pod szczytem ściany i obrzeże dachu, barwa linii druku
    const praca = mix(float(1.0).sub(smoothstep(0.0, 0.35, zg)), float(1.0).sub(smoothstep(0.0, 0.45, brzegD)), dach).mul(rosnie);
    const puls = sin(uCzas.mul(4.0).add(ziarno.mul(6.28))).mul(0.15).add(0.85);
    // lampy nocą: co 7,2 m tuż pod listwą (miganie z ziarna)
    const fl = fract(wzd.div(7.2)).sub(0.5).mul(7.2);
    const lampa = float(1.0).sub(smoothstep(0.16, 0.28, length(vec2(fl, zg.sub(1.1))))).mul(float(1.0).sub(dach));
    const mig = sin(uCzas.mul(2.6).add(floor(wzd.div(7.2)).mul(1.7)).add(ziarno.mul(9.0))).mul(0.4).add(0.6);
    // NOC: bryła ciemna, czytelna po rzadkich lampach pod pomostami; najjaśniej tam, gdzie trwa druk — od środka przy
    // linii pracy, z zewnątrz prześwit na jej wysokości (całe świecące ściany wyglądały jak złote pudła)
    const druk = smoothstep(0.1, 1.0, pol.z).mul(rosnie), przyLinii = exp(abs(z.sub(pol.z)).div(-5.0)).mul(druk);
    const doPomostu = float(1.0).sub(fract(z.div(9.0))).mul(9.0), odLampy = abs(fract(wzd.div(14.4)).sub(0.5)).mul(14.4);
    const kaluza = exp(doPomostu.div(-2.6)).mul(exp(odLampy.div(-2.8)));
    const przeswit = kratka.mul(0.8).oneMinus().mul(plot.oneMinus()).mul(dach.oneMinus());
    const krawedz = float(1.0).sub(smoothstep(0.0, max(float(0.35), fw.mul(1.2)), mix(zg, brzegD, dach)));
    const nocne = vec3(1.0, 0.66, 0.34).mul(kaluza.mul(0.2).add(0.008).add(przyLinii.mul(mix(float(0.16), float(0.6), wewn))).mul(przeswit))
      .add(vec3(1.0, 0.72, 0.38).mul(krawedz).mul(0.22)).add(bursztyn.mul(plot).mul(paski).mul(0.22).mul(dach.oneMinus())).mul(U.uNoc);
    const em = nocne.add(vec3(1.0, 0.74, 0.42).mul(praca).mul(puls).mul(mix(float(1.8), float(2.4), U.uNoc)))
      .add(vec3(1.0, 0.66, 0.34).mul(przyLinii).mul(wewn).mul(0.12))
      .add(vec3(1.0, 0.55, 0.12).mul(lampa).mul(mig).mul(mix(float(0.6), float(2.4), U.uNoc)));
    return { alb, em, metal: listwa.mul(float(1.0).sub(dach)).mul(0.6) };
  };
  m.colorNode = Fn(() => W().alb)();
  m.emissiveNode = Fn(() => W().em)();
  m.metalnessNode = Fn(() => W().metal)();
  m.roughnessNode = float(0.8);
  return m;
}

// ------------------------------------------------------------------------------------------------ obraz

/**
 * Drukarki, kurtyny, place i doki. `U` — uniformy strony (`uNoc`), `cytadela` — { x, y } (doki). Zwraca { grupa, klatka(W, tS,
 * dt), ustawPlace(lista), pokaz(b), wymusInstancje() → przywróć, stats() }.
 */
export function utworzDrukarki({ U, n = WZROST.drukarki, cytadela = { x: 0, y: 0 }, wysokosc = null }) {
  const grupa = new THREE.Group();
  grupa.name = 'budowa: drukarki, place budowy i doki';
  const uCzas = uniform(0);
  const geoD = geometriaDrukarki();
  const pD = partia(geoD, Math.max(2, n), 12, ['iDA', 'iDB', 'iDC'], materialDrukarek(U, uCzas), 'budowa: drukarki (suwnice)');
  // kurtyna: wstęga (bok −1…1, wysokość 0…1)
  const geoW = new THREE.BufferGeometry();
  geoW.setAttribute('rog', new THREE.Float32BufferAttribute([-1, 0, 1, 0, 1, 1, -1, 1], 2));
  geoW.setAttribute('position', new THREE.Float32BufferAttribute(new Array(12).fill(0), 3));
  geoW.setIndex([0, 1, 2, 0, 2, 3]);
  const pW = partia(geoW, Math.max(2, n) + BUDOWA_DROG.drony, 12, ['iWA', 'iWB', 'iWC'], materialKurtyn(uCzas), 'budowa: kurtyny druku');
  // drony drogowe: materiał drukarek (ten sam program), własna bryła; strumień nawierzchni — kurtyny druku
  const geoB = geometriaDrona();
  const pB = partia(geoB, Math.max(2, BUDOWA_DROG.drony), 12, ['iDA', 'iDB', 'iDC'], pD.mesh.material, 'budowa: drony drogowe');
  const uCzasW = uniform(0);
  // plac: pas podzielony wzdłuż frontu (gięcie po łuku)
  const geoP = new THREE.PlaneGeometry(2, 2, 24, 8);
  geoP.deleteAttribute('uv');
  const pP = partia(geoP, 64, 16, ['iPA', 'iPB', 'iPC', 'iPD'], materialPlacow(U, uCzas, uCzasW), 'budowa: place budowy');
  pP.mesh.receiveShadow = true;
  // rusztowania ulepszeń: skrzynia jednostkowa bez uv (x, y −1…1, z 0…1), cień rzuca i przyjmuje
  const geoR = new THREE.BoxGeometry(2, 2, 1, 24, 1, 1).translate(0, 0, 0.5);
  geoR.deleteAttribute('uv');
  const pR = partia(geoR, 64, 20, ['iRA', 'iRB', 'iRC', 'iRD', 'iRE'], materialRusztowan(U, uCzas, uCzasW), 'budowa: rusztowania ulepszeń');
  pR.mesh.castShadow = true; pR.mesh.receiveShadow = true;
  const doki = new THREE.Mesh(geometriaDokow(), materialDokow(U, uCzas));
  doki.name = 'budowa: doki drukarek';
  doki.position.set(cytadela.x, cytadela.y, 0);
  doki.updateMatrixWorld();
  const pyl = utworzPylBudowy({ U });
  grupa.add(pP.mesh, pR.mesh, doki, pD.mesh, pB.mesh, pW.mesh, pyl.mesh);
  const trojD = geoD.getAttribute('position').count / 3, trojDok = doki.geometry.getAttribute('position').count / 3;

  // wygładzony kurs w locie, pochylenie i przechył drukarek (obraz — z położeń logiki w chwilach t − h, t, t + h)
  const gl = Array.from({ length: n }, () => ({ kurs: NaN, poch: 0, przech: 0 }));
  const p0 = [0, 0, 0], p1 = [0, 0, 0], p2 = [0, 0, 0];
  const H = 0.15;
  let widac = true;

  const pDr = [0, 0, 0, 0, 0, 0, 0];
  let tDrony = 0, tDruk = 0;
  /** Drony drogowe ze stanu budowy dróg `BD` (w chwili `BD.czas`); kurtyny od indeksu `w`. Zwraca nowe `w`. */
  function drony(BD, w) {
    let k = 0;
    if (BD && widac) {
      const t = BD.czas, dB = pB.dane, dW = pW.dane, dawny = BD.styl === 'dawny';
      const krok = t - tDrony; tDrony = t;
      for (const d of BD.drony) {
        if (k >= pB.cap) break;
        const p = pozycjaDrona(BD, d, t, pDr);
        if (!p) continue;
        const o = k * 12;
        dB[o] = p[0]; dB[o + 1] = p[1]; dB[o + 2] = p[2]; dB[o + 3] = p[3];
        dB[o + 4] = 0; dB[o + 5] = 0; dB[o + 6] = p[4]; dB[o + 7] = 20 + d.id;
        dB[o + 8] = 1; dB[o + 9] = 1; dB[o + 10] = (dawny ? 0 : p[6]) - DRUKARKI.belkaDrona; dB[o + 11] = 0;
        k++;
        if (p[4] && w < pW.cap) {
          const ow = w * pW.rek;
          dW[ow] = p[0]; dW[ow + 1] = p[1]; dW[ow + 2] = p[2] - (dawny ? 0.75 : 1.1); dW[ow + 3] = p[2] - BUDOWA_DROG.zawis;
          dW[ow + 4] = 0.8; dW[ow + 5] = 20 + d.id; dW[ow + 6] = dawny ? Math.max(0.6, p[5] - 0.3) : p[5]; dW[ow + 7] = p[3]; dW[ow + 8] = dW[ow + 9] = 65535;
          w++;
          if (!dawny) pyl.pracuje(32 + d.id, p[0], p[1], p[2] - BUDOWA_DROG.zawis, p[5], -Math.sin(p[3]), Math.cos(p[3]), krok, 1);
        }
      }
    }
    if (k || pB.n) wyslij(pB, k);
    return w;
  }

  /**
   * Klatka: drukarki i kurtyny ze stanu wzrostu `W` w chwili `W.czas`; `tS` — czas ściany [s] (światła), `dt` — klatki;
   * `BD` — stan budowy dróg (drony drogowe; null — bez dronów).
   */
  function klatka(W, tS, dt, BD = null) {
    uCzas.value = tS;
    if (W) uCzasW.value = W.czas;
    pyl.zegary(W ? W.czas : 0, BD ? BD.czas : 0);
    if (!W || !widac) { if (pD.n) wyslij(pD, 0); const w0 = drony(BD, 0); if (w0 || pW.n) wyslij(pW, w0); pyl.wyslij(); return; }
    const t = W.czas, a = Math.min(1, dt * 6), dawny = W.styl === 'dawny', krok = t - tDruk;
    tDruk = t;
    let k = 0, w = 0;
    const dD = pD.dane, dW = pW.dane;
    for (const d of W.drukarki) {
      if (k >= pD.cap) break;
      pozycjaDrukarki(W, d, t, p1);
      const G = gl[d.id] || (gl[d.id] = { kurs: NaN, poch: 0, przech: 0 });
      const S = rozpietoscDrukarki(W, d, t);
      let kurs = G.kurs, poch = 0, przech = 0;
      if (S) kurs = S.kurs;                                     // nad działką: oś jazdy suwnicy (belka w poprzek budowli)
      else if (d.stan === 'dok') kurs = Math.atan2(p1[1] - W.cytadela.y, p1[0] - W.cytadela.x) + Math.PI / 2;
      else {
        pozycjaDrukarki(W, d, t - H, p0); pozycjaDrukarki(W, d, t + H, p2);
        const vx = (p2[0] - p0[0]) / (2 * H), vy = (p2[1] - p0[1]) / (2 * H), v = Math.sqrt(vx * vx + vy * vy);
        if (v > 0.5) kurs = Math.atan2(vy, vx);
        // przyspieszenie: wzdłuż kursu → pochylenie, w bok → przechył w zakręt
        const ax = (p2[0] - 2 * p1[0] + p0[0]) / (H * H), ay = (p2[1] - 2 * p1[1] + p0[1]) / (H * H);
        const c = Math.cos(Number.isFinite(kurs) ? kurs : 0), s = Math.sin(Number.isFinite(kurs) ? kurs : 0);
        poch = Math.max(-0.3, Math.min(0.3, (ax * c + ay * s) * 0.012));
        przech = Math.max(-0.4, Math.min(0.4, (-ax * s + ay * c) * -0.012));
      }
      if (!Number.isFinite(G.kurs)) G.kurs = Number.isFinite(kurs) ? kurs : 0;
      else if (Number.isFinite(kurs)) { let dk = kurs - G.kurs; dk -= Math.round(dk / (2 * Math.PI)) * 2 * Math.PI; G.kurs += dk * (S ? Math.min(1, dt * 10) : a); }
      G.poch += (poch - G.poch) * a; G.przech += (przech - G.przech) * a;
      let druk = d.stan === 'druk' && d.cel ? drukBudynku(W, d.cel.k, d.cel.i) : null;
      if (S && S.pracuje === false) druk = null;                 // zwrot za ścianą albo druga drukarka czeka na swój przejazd
      const rozs = S ? Math.max(0, S.pol - DRUKARKI.zlozona) : 0;
      const o = k * 12;
      dD[o] = p1[0]; dD[o + 1] = p1[1]; dD[o + 2] = p1[2]; dD[o + 3] = G.kurs;
      dD[o + 4] = G.poch; dD[o + 5] = G.przech; dD[o + 6] = druk ? 1 : 0; dD[o + 7] = d.id;
      dD[o + 8] = d.stan === 'dok' ? 0.15 : 1; dD[o + 9] = 1; dD[o + 10] = rozs; dD[o + 11] = 0;
      k++;
      // kurtyna: od dyszy do linii druku (rozbiórka — linia schodzi), na szerokości belki; po rozłożeniu
      if (druk && S && w < pW.cap && t >= d.tOrb + WZROST.suwnica.rozklad) {
        const q = W.strefy[d.cel.k].e[d.cel.i];
        const ow = w * pW.rek, zg = p1[2] - DRUKARKI.dysza;
        dW[ow] = p1[0]; dW[ow + 1] = p1[1]; dW[ow + 2] = zg; dW[ow + 3] = Math.min(zg - 0.5, zWpisu(W, q) + (S.dol ?? druk.p * q.g[5]));
        dW[ow + 4] = 1; dW[ow + 5] = d.id; dW[ow + 6] = S.pol - (dawny ? 0.6 : WZROST.suwnica.zapas); dW[ow + 7] = G.kurs;
        dW[ow + 8] = S.m0 ?? 65535; dW[ow + 9] = S.m1 ?? 65535;          // dysze, które mają pod sobą materiał (`DYSZ`)
        // kurtyna kończy się równo ze ścianą domu; pył z linii druku
        if (!dawny) {
          const bx = -Math.sin(G.kurs), by = Math.cos(G.kurs), sr = (S.od + S.do) / 2;
          pyl.pracuje(d.id, p1[0] + bx * sr, p1[1] + by * sr, dW[ow + 3], (S.do - S.od) / 2, bx, by, krok, 0);
        }
        w++;
      }
    }
    wyslij(pD, k);
    wyslij(pW, drony(BD, w));
    pyl.wyslij();
  }

  /** Place budowy: lista `placeWzrostu` (logika): miejsce, obrót, półboki [m], druk 0 / 1, ziarno 0…1, gięcie, chwila rozwinięcia. */
  function ustawPlace(lista) {
    if (lista.length > pP.cap) {
      let cap = pP.cap;
      while (cap < lista.length) cap *= 2;
      // AGENT: bez `dispose()` starej geometrii (wspólne atrybuty bazy — jak `pojemnosc` w `budynki3D.js`)
      const nowa = partia(geoP, cap, 16, ['iPA', 'iPB', 'iPC', 'iPD'], pP.mesh.material, pP.mesh.name);
      pP.mesh.geometry = nowa.ig;
      Object.assign(pP, { ig: nowa.ig, dane: nowa.dane, bufor: nowa.bufor, cap });
    }
    const d = pP.dane;
    lista.forEach((p, i) => {
      const o = i * 16;
      d[o] = p.x; d[o + 1] = p.y; d[o + 2] = Math.cos(p.obrot); d[o + 3] = Math.sin(p.obrot);
      d[o + 4] = p.hw; d[o + 5] = p.hl; d[o + 6] = p.druk ? 1 : 0; d[o + 7] = p.ziarno || 0;
      d[o + 8] = p.k || 0; d[o + 9] = p.x0 || 0; d[o + 10] = p.d0 || 0; d[o + 11] = p.z || 0; d[o + 12] = p.t ?? -1e4; d[o + 13] = p.gx || 0; d[o + 14] = p.gy || 0;
    });
    wyslij(pP, widac ? lista.length : 0);
    pP.lista = lista;
  }
  /** Rusztowania ulepszeń: lista `rusztowaniaWzrostu` (logika) — rekordy raz na zmianę, wysokość liczy shader. */
  function ustawRusztowania(lista) {
    if (lista.length > pR.cap) {
      let cap = pR.cap;
      while (cap < lista.length) cap *= 2;
      // AGENT: bez `dispose()` starej geometrii (wspólne atrybuty bazy — jak `ustawPlace`)
      const nowa = partia(geoR, cap, 20, ['iRA', 'iRB', 'iRC', 'iRD', 'iRE'], pR.mesh.material, pR.mesh.name);
      pR.mesh.geometry = nowa.ig;
      Object.assign(pR, { ig: nowa.ig, dane: nowa.dane, bufor: nowa.bufor, cap });
    }
    const d = pR.dane;
    for (let i = 0; i < lista.length; i++) {
      const r = lista[i], o = i * 20;
      d[o] = r.x; d[o + 1] = r.y; d[o + 2] = Math.cos(r.obrot); d[o + 3] = Math.sin(r.obrot);
      d[o + 4] = r.hw; d[o + 5] = r.hl; d[o + 6] = r.tR; d[o + 7] = r.hc;
      d[o + 8] = r.t0; d[o + 9] = r.v; d[o + 10] = r.hN; d[o + 11] = r.tL;
      d[o + 12] = r.k || 0; d[o + 13] = r.x0 || 0; d[o + 14] = r.d0 || 0; d[o + 15] = r.z || 0; d[o + 16] = r.tZ ?? -1;
    }
    pR.liczba = lista.length;
    wyslij(pR, widac ? lista.length : 0);
  }
  function pokaz(b) {
    widac = !!b;
    grupa.visible = widac;
    if (!widac) { wyslij(pD, 0); wyslij(pW, 0); wyslij(pP, 0); wyslij(pR, 0); } else { if (pP.lista) wyslij(pP, pP.lista.length); wyslij(pR, pR.liczba || 0); }
  }
  /** Rozgrzewka: każda partia z licznikiem ≥ 2 (rekordy daleko poza kadrem); zwraca przywrócenie. */
  function wymusInstancje() {
    const wid = grupa.visible, pylJak = pyl.wymusInstancje();
    grupa.visible = true;
    for (const pa of [pD, pW, pP, pR, pB]) {
      for (let k = 0; k < 2; k++) {
        const o = k * pa.rek;
        pa.dane.fill(0, o, o + pa.rek);
        pa.dane[o] = 1e5 + k * 500; pa.dane[o + 1] = 1e5;
        if (pa === pD || pa === pB) { pa.dane[o + 2] = 50; pa.dane[o + 9] = 1; }
        if (pa === pW) { pa.dane[o + 8] = pa.dane[o + 9] = 65535; pa.dane[o + 2] = 40; pa.dane[o + 3] = 5; pa.dane[o + 4] = 1; pa.dane[o + 6] = 12; }
        if (pa === pP) { pa.dane[o + 2] = 1; pa.dane[o + 4] = 20; pa.dane[o + 5] = 12; pa.dane[o + 12] = -1e4; }
        if (pa === pR) { pa.dane[o + 2] = 1; pa.dane[o + 4] = 10; pa.dane[o + 5] = 10; pa.dane[o + 6] = -1e4; pa.dane[o + 7] = 20; pa.dane[o + 11] = -1; }
      }
      wyslij(pa, 2);
    }
    return () => { grupa.visible = wid; pylJak(); wyslij(pD, 0); wyslij(pW, 0); wyslij(pB, 0); if (pP.lista) ustawPlace(pP.lista); else wyslij(pP, 0); wyslij(pR, wid ? pR.liczba || 0 : 0); };
  }
  const stats = () => ({ drukarki: pD.n, drony: pB.n, kurtyny: pW.n, place: pP.n, rusztowania: pR.n, trojkatyDrukarki: trojD, trojkatyDokow: trojDok, trojkaty: pD.n * trojD + pW.n * 2 + pP.n * 2 + pR.n * 12 + (grupa.visible ? trojDok : 0), rysunki: (pD.n ? 1 : 0) + (pB.n ? 1 : 0) + (pW.n ? 1 : 0) + (pP.n ? 1 : 0) + (pR.n ? 1 : 0) + (grupa.visible ? 1 : 0) });
  /** Liczba rusztowań w obrazie (klatka strony: mapa cienia od nowa, gdy rosną i opadają). */
  const liczbaRusztowan = () => pR.n;
  return { grupa, klatka, pyl, ustawPlace, ustawRusztowania, liczbaRusztowan, pokaz, wymusInstancje, stats };
}
