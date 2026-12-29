// Budowa miasta — PIESI W OBRAZIE: agenci klasy „pieszy” z bufora (`src/game/cityBuilder/agenciBufor.js`) jako 16 gotowych postaci.
// Trzy rysunki na cały tłum (postać pełna, uproszczona, figurka) i czwarty na cienie, jeden materiał, dane osób w jednym buforze karty.
//
//   const piesi = utworzPieszych3D({ postacie: przygotujPostacie(bajty), wysokosc: wys });   scena.add(piesi.grupa);
//   // co klatkę, po `krokAgentow`:
//   piesi.klatka(ruch.bufor, { a, noc, czas, kamera, wysokoscKadru, slonce: { x, y, z, moc } });
//
// Wierzchołek sam wybiera postać, klatkę i trójkąt po numerze narożnika, więc rysunek jest jeden na poziom szczegółu bez względu na to, kto idzie.
// Położenia są w metrach miasta w układzie GRUPY: grupa może wisieć na planecie, żaden wzór nie bierze położenia świata. Bez DOM i `window`.
//
// ROBOT humanoidalny (model 15) i ciężki (14) idą tym samym buforem, ale rysuje je zestaw pojazdów (`pojazdy3D.js`): mają jego lakier, światła
// i sztywne części. Ten moduł bierze modele od `MODEL_LUDZI`, resztę zostawia. Nowa postać w pliku wchodzi tu bez zmian w kodzie karty.
import * as THREE from 'three/webgpu';
import {
  Fn, If, abs, clamp, cos, diffuseColor, exp, float, floor, fract, instanceIndex, int, length, max, mix, normalLocal, normalize, output, positionGeometry, sin, smoothstep, step, storage,
  uint, uniform, uniformArray, unpackSnorm2x16, varyingProperty, vec2, vec3, vec4, vertexIndex
} from 'three/tsl';
import { CZYNNOSC, F, POLA } from '../../src/game/cityBuilder/agenciBufor.js';
import { KLASA, MODEL_LUDZI } from '../../src/game/cityBuilder/agenciLiczby.js';
import { BARWY_PIESZYCH, KLATKI, PALETA, pozaOsoby, przygotujPostacie, wygladOsoby } from './piesiDane.js';

/** Od ilu pikseli wzrostu na ekranie: postać pełna, uproszczona, figurka; niżej osoby nie ma. */
export const PROGI_PIESZYCH = Object.freeze([46, 16, 1.5]);
/** Liczb na osobę w buforze karty (3 × vec4): (x, y, z, kurs), (klatka, wpis + udział spokojnego stania, barwy, los), (z czubka cienia, rozjaśnienie z daleka, szerokość, wzrost). */
export const REKORD_OSOBY = 12;
const HISTEREZA = 0.86, WZROST = 1.78, CHODNIK = 0.15;
/** Cień do tylu pikseli wzrostu i najdłuższy [m]. */
const CIEN_OD = 6, CIEN_DO = 7;
/** Na jakiej drodze człowiek obraca się w nową stronę [m] i ile trwa zatrzymanie się [s]. */
const SKRET = 0.45, POSTOJ = 0.35;
/** Człowiek niższy niż `DAL[0]` pikseli jaśnieje, przy `DAL[1]` o `DAL[2]`: kilka ciemnych pikseli ginie na chodniku w cieniu budynku. */
const DAL = [70, 22, 0.35];

const ADRES = '/assets/ludzie/postacie.bin';
/** Wczytuje plik postaci i oddaje pakiet dla `utworzPieszych3D`. */
export async function wczytajPostacie(adres = ADRES) {
  const r = await fetch(adres);
  if (!r.ok) throw new Error(`postacie: ${r.status}`);
  return przygotujPostacie(await r.arrayBuffer());
}

const rowne = (x, k) => step(k - 0.5, x).mul(step(x, k + 0.5));

function materialOsob({ postacie, osoby, pojemnosc, zasieg, swiatlo }) {
  const U = { uNoc: uniform(0), uCzas: uniform(0), uLatarnia: uniform(new THREE.Color(1.0, 0.82, 0.62)), uMocLatarni: uniform(0.57), uNiebo: uniform(new THREE.Color(0.040, 0.046, 0.054)) };
  const uBaza = uniform(0, 'uint').onObjectUpdate(({ object }) => object.userData.baza | 0);
  const D = storage(postacie, 'uint', postacie.count).toReadOnly().setName('pieszyPostacie'), O = storage(osoby, 'vec4', pojemnosc * REKORD_OSOBY / 4).toReadOnly().setName('pieszyOsoby');
  const c = new THREE.Color(), uBarwy = uniformArray(BARWY_PIESZYCH.map((b) => { c.setHex(b); return new THREE.Vector4(c.r, c.g, c.b, 0); }), 'vec4').setName('pieszyBarwy');
  const vKol = varyingProperty('vec3', 'vPsKol'), vNor = varyingProperty('vec3', 'vPsNor'), vSzo = varyingProperty('float', 'vPsSzo');
  const poza = Fn(() => {
    const nrR = instanceIndex.add(uBaza).mul(uint(3)).toVar(), r0 = vec4(0).toVar(), r1 = vec4(0).toVar(), r2 = vec4(0).toVar();
    r0.assign(O.element(nrR)); r1.assign(O.element(nrR.add(uint(1)))); r2.assign(O.element(nrR.add(uint(2))));
    const nrW = floor(r1.y.add(5e-4)).toVar(), stoi = max(r1.y.sub(nrW), 0.0).toVar(), wpis = uint(nrW.add(0.5)).mul(uint(4)).toVar(), rog = uint(vertexIndex).toVar(), p = vec3(0).toVar(), n = vec3(0, 0, 1).toVar(), kol = vec3(0).toVar();
    // krótsze postacie mają mniej trójkątów niż rysunek: nadmiarowe zwijają się do punktu
    If(rog.lessThan(uint(D.element(wpis.add(uint(1))))), () => {
      const e = uint(0).toVar(); e.assign(D.element(uint(D.element(wpis)).add(rog)));
      const nr = e.bitAnd(uint(4095)).toVar(), czesc = float(e.shiftRight(uint(12))).toVar(), k0 = floor(r1.x).toVar(), u = r1.x.sub(k0).toVar();
      // za ostatnią klatką chodu stoi pierwsza
      const k1 = mix(k0.add(step(1e-4, u)), float(KLATKI.idzie), rowne(k0, KLATKI.idzie + KLATKI.krokow - 1)).toVar();
      const adres = (k) => uint(D.element(wpis.add(uint(2)))).add(uint(k.add(0.5)).mul(uint(D.element(wpis.add(uint(3))))).add(nr).mul(uint(2)));
      const i0 = adres(k0).toVar(), i1 = adres(k1).toVar(), h0 = uint(0).toVar(), h1 = uint(0).toVar(); h0.assign(D.element(i0.add(uint(1)))); h1.assign(D.element(i1.add(uint(1))));
      const q0 = vec3(unpackSnorm2x16(uint(D.element(i0))), unpackSnorm2x16(h0).x).toVar(), q1 = vec3(unpackSnorm2x16(uint(D.element(i1))), unpackSnorm2x16(h1).x).toVar();
      p.assign(mix(q0, q1, u));
      // normalna w dwóch bajtach (ośmiościan)
      const bajt = (w, s) => float(int(w.shiftRight(uint(s)).bitAnd(uint(255)).bitXor(uint(128))).sub(int(128))).div(127.0), zn = (x) => step(0.0, x).mul(2.0).sub(1.0);
      const normalna = (h) => { const o = vec2(bajt(h, 16), bajt(h, 24)).toVar(), nz = float(1).sub(abs(o.x)).sub(abs(o.y)).toVar(), zg = max(nz.negate(), 0.0).toVar(); return normalize(vec3(o.x.sub(zn(o.x).mul(zg)), o.y.sub(zn(o.y).mul(zg)), nz)); };
      n.assign(normalna(h0));
      // kto się zatrzymał, przechodzi z klatki kroku w spokojne stanie
      If(stoi.greaterThan(1e-3), () => {
        const iS = adres(float(KLATKI.spokoj)).toVar(), hS = uint(0).toVar(); hS.assign(D.element(iS.add(uint(1))));
        p.assign(mix(p, vec3(unpackSnorm2x16(uint(D.element(iS))), unpackSnorm2x16(hS).x), stoi)); n.assign(normalize(mix(n, normalna(hS), stoi)));
      });
      p.mulAssign(zasieg);
      // stojący lekko się kołysze, oddalony ma co najmniej piksel szerokości
      p.x.addAssign(p.z.mul(sin(U.uCzas.mul(r1.w.mul(0.5).add(0.8)).add(r1.w.mul(23.0)))).mul(0.013).mul(max(step(k0, KLATKI.idzie - 0.5).mul(step(u, 1e-4)), stoi)));
      const cien = mix(float(0.78), float(1.0), smoothstep(0.0, 1.1, p.z)).toVar(); p.assign(vec3(p.xy.mul(r2.z), p.z).mul(r2.w));
      const stroj = r1.z.sub(floor(r1.z.div(32.0)).mul(32.0)).toVar(), reszta = floor(r1.z.div(32.0)).toVar(), wlosy = floor(reszta.div(PALETA.skor)).toVar(), skora = reszta.sub(wlosy.mul(PALETA.skor)).toVar();
      const jS = rowne(czesc, 0).toVar(), jW = rowne(czesc, 3).toVar(), ktora = rowne(czesc, 2).add(rowne(czesc, 4).mul(2.0)).add(rowne(czesc, 5).mul(3.0));
      const nrB = jS.mul(skora.add(PALETA.strojow * 4)).add(jW.mul(wlosy.add(PALETA.strojow * 4 + PALETA.skor))).add(float(1).sub(jS).sub(jW).mul(stroj.mul(4.0).add(ktora)));
      kol.assign(uBarwy.element(int(nrB.add(0.5))).xyz.mul(fract(r1.w.mul(17.3).add(czesc.mul(0.37))).mul(0.22).add(0.89)).mul(cien).mul(r2.y));
      // skóra, włosy i buty lekko się błyszczą, ubranie nie
      vSzo.assign(float(0.88).sub(jS.mul(0.26)).sub(jW.mul(0.30)).sub(rowne(czesc, 4).mul(0.28)));
    });
    const ck = cos(r0.w).toVar(), sk = sin(r0.w).toVar(), obr = (v) => vec3(v.x.mul(ck).sub(v.y.mul(sk)), v.x.mul(sk).add(v.y.mul(ck)), v.z);
    n.assign(obr(n)); normalLocal.assign(n); vNor.assign(n); vKol.assign(kol);
    return obr(p).add(r0.xyz);
  });
  const m = new THREE.MeshStandardNodeMaterial();
  m.name = 'piesi miasta'; m.map = null; m.alphaMap = null; m.roughnessNode = vSzo; m.metalness = 0;
  m.positionNode = poza();
  m.colorNode = vec4(vKol, 1);
  // światło lokalne miasta (`swiatloMiasta.js`), a bez niego latarnia: nocą świeci z góry i z boku, mocniej i mniej pomarańczowo niż na autach, bo
  // człowiek ma prawie same pionowe ściany, a czerwona kurtka ma zostać nocą czerwona
  const lampa = swiatlo ? swiatlo.dodaj(vKol) : vKol.mul(clamp(vNor.normalize().z.mul(0.60).add(0.40), 0.10, 1.0)).mul(U.uLatarnia).mul(U.uMocLatarni).mul(U.uNoc);
  if (swiatlo) m.aoNode = swiatlo.niebo;
  // w dzień odrobina światła nieba ponad to, co daje scena: w cieniu budynków ludzie nie są czarni
  m.emissiveNode = lampa.add(vKol.mul(U.uNiebo).mul(float(1).sub(U.uNoc)));
  return { material: m, U };
}

/** Cienie liczone wzorem: mapa cienia miasta stoi, a ludzie się ruszają. Sylwetka od stóp w stronę od Słońca, położona na stoku. */
function materialCieni({ osoby, pojemnosc, U }) {
  const P = { uSlonce: uniform(new THREE.Vector3(0.4, -0.5, 0.75)), uSwiatloSlonca: uniform(0.6) };
  const O = storage(osoby, 'vec4', pojemnosc * REKORD_OSOBY / 4).toReadOnly().setName('pieszyOsoby'), vP = varyingProperty('vec2', 'vPcP'), vD = varyingProperty('vec4', 'vPcD');
  const m = new THREE.MeshLambertNodeMaterial({ color: 0xffffff });
  m.name = 'piesi miasta: cień'; m.map = null; m.alphaMap = null; m.transparent = true; m.depthWrite = false; m.fog = false; m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -8;
  // mgła planety dopisuje barwę do wyjścia, więc waży ją alfa cienia; alfa celu (znaczniki wody i Słońca) zostaje nietknięta
  m.blending = THREE.CustomBlending; m.blendEquation = THREE.AddEquation; m.blendSrc = THREE.SrcAlphaFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor;
  m.positionNode = Fn(() => {
    const nrR = instanceIndex.mul(uint(3)).toVar(), r0 = vec4(0).toVar(), r1 = vec4(0).toVar(), r2 = vec4(0).toVar();
    r0.assign(O.element(nrR)); r1.assign(O.element(nrR.add(uint(1)))); r2.assign(O.element(nrR.add(uint(2))));
    const nd = P.uSlonce.xy.div(max(P.uSlonce.z, 0.12)).negate().toVar(), dl = max(length(nd), 1e-3).toVar(), kier = nd.div(dl).toVar(), L = clamp(dl.mul(r2.w).mul(WZROST), 0.05, CIEN_DO).toVar();
    const q = positionGeometry.xy.add(0.5), u = mix(float(-0.78), max(L, 0.48).add(0.30), q.x).toVar(), v = q.y.sub(0.5).mul(1.56).mul(max(r2.z, 1.0)).toVar();
    // z boku człowiek jest węższy niż z przodu
    const bok = abs(cos(r0.w).mul(kier.y).sub(sin(r0.w).mul(kier.x)));
    vP.assign(vec2(u, v)); vD.assign(vec4(L, bok, r2.z, 0)); normalLocal.assign(vec3(0, 0, 1));
    return vec3(r0.xy.add(kier.mul(u)).add(vec2(kier.y.negate(), kier.x).mul(v)), mix(r0.z, r2.x, clamp(u.div(L), 0.0, 1.0)).add(0.03));
  })();
  m.outputNode = Fn(() => {
    // biały materiał rozproszony mówi, ile Słońca tu dochodzi: w cieniu budynku cienia człowieka nie ma (dolny próg to samo światło nieba)
    const slonce = smoothstep(0.42, 0.95, output.g.div(P.uSwiatloSlonca)).toVar(), h = vP.x.div(vD.x).toVar(), v = abs(vP.y).div(max(vD.z, 1.0)).toVar(), mieko = float(0.018).add(max(vP.x, 0.0).mul(0.018)).toVar();
    // nogi, tułów, szyja: bez szyi głowa leży na ziemi osobno
    const tulow = mix(float(0.12), float(0.225), vD.y), w = mix(mix(float(0.105), tulow, smoothstep(0.40, 0.58, h)), float(0.07), smoothstep(0.78, 0.87, h)).toVar();
    const cialo = float(1).sub(smoothstep(w.sub(mieko), w.add(mieko), v)).mul(smoothstep(-0.03, 0.02, h)).mul(float(1).sub(smoothstep(0.90, 0.94, h)));
    const glowa = float(1).sub(smoothstep(float(0.11).sub(mieko), float(0.11).add(mieko), length(vec2(h.sub(0.925).mul(1.72), v)))), stopy = exp(vP.dot(vP).mul(-6.5)).mul(0.60);
    const a = max(max(cialo, glowa).mul(slonce).mul(0.70).mul(float(1).sub(U.uNoc)), stopy);
    // planeta dokłada do wyjścia światło lamp i ognia razy barwa powierzchni, a cień ma zostać czarny
    diffuseColor.rgb.assign(vec3(0));
    return vec4(vec3(0), clamp(a, 0.0, 0.9));
  })();
  return { material: m, U: P };
}

/**
 * @param {{ postacie: ReturnType<typeof przygotujPostacie>, wysokosc?: (x: number, y: number) => number, pojemnosc?: number, progi?: readonly number[] }} o
 *   wysokosc: grunt miasta [m]; pojemnosc: najwięcej osób w kadrze naraz (kto się nie zmieścił, liczy `stats.nadmiar`);
 *   swiatlo: `odbiorcy.miasto` ze `swiatloMiasta.js` zamiast stałej latarni.
 */
export function utworzPieszych3D({ postacie: P, wysokosc = () => 0, pojemnosc = 2048, progi = PROGI_PIESZYCH, swiatlo = null }) {
  const osoby = new THREE.StorageBufferAttribute(new Float32Array(pojemnosc * REKORD_OSOBY), 4), dane = new THREE.StorageBufferAttribute(P.dane, 1);
  const { material, U } = materialOsob({ postacie: dane, osoby, pojemnosc, zasieg: P.zasieg, swiatlo }), cien = materialCieni({ osoby, pojemnosc, U });
  const grupa = new THREE.Group(); grupa.name = 'piesi miasta';
  const kula = new THREE.Sphere(new THREE.Vector3(), 1e9), wspolne = (m, nazwa, kolejnosc) => { m.name = nazwa; m.frustumCulled = false; m.receiveShadow = true; m.castShadow = false; m.visible = false; m.matrixAutoUpdate = false; m.renderOrder = kolejnosc; grupa.add(m); return m; };
  const siatki = P.narozniki.map((n, l) => {
    const g = new THREE.InstancedBufferGeometry(); // wierzchołki bierze karta z bufora postaci, atrybuty mówią tylko, ile narożników ma rysunek
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(n * 4), 4, true)); g.instanceCount = 0; g.boundingSphere = kula;
    const m = wspolne(new THREE.Mesh(g, material), ['piesi: pełne postacie', 'piesi: uproszczeni', 'piesi: figurki'][l], -19); m.userData.baza = 0; return m;
  });
  const kwad = new THREE.InstancedBufferGeometry(); kwad.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3)); kwad.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), 3)); kwad.setIndex([0, 1, 2, 0, 2, 3]); kwad.instanceCount = 0; kwad.boundingSphere = kula;
  const cienie = wspolne(new THREE.Mesh(kwad, cien.material), 'piesi: cienie', -29);

  // na miejsce bufora: co narysowano (x, y, z, wzrost), wygładzony kurs, droga, wygląd; robocze bez alokacji w klatce
  let n0 = 0, zrodlo = null, czasByl = 0, poz = null, stan = null, postoj = null, pokolenie = null, poziom = null, wyglad = null;
  function urosnij(n) {
    if (n <= n0) return;
    const kopia = (T, stary, na) => { const t = new T(n * na); if (stary) t.set(stary); return t; };
    poz = kopia(Float32Array, poz, 4); stan = kopia(Float32Array, stan, 2); postoj = kopia(Float32Array, postoj, 1); pokolenie = kopia(Int32Array, pokolenie, 1); poziom = kopia(Int8Array, poziom, 1); wyglad = kopia(Float32Array, wyglad, 4);
    for (let i = n0; i < n; i++) { pokolenie[i] = -1; poziom[i] = -1; }
    n0 = n;
  }
  const lista = new Int32Array(pojemnosc), koszyk = new Uint8Array(pojemnosc), odl = new Float32Array(pojemnosc), ile = new Int32Array(4), od = new Int32Array(4);
  const pl = new Float64Array(24), mvp = new THREE.Matrix4(), odwr = new THREE.Matrix4(), oko = new THREE.Vector3(), sl = new THREE.Vector3(0.4, -0.5, 0.75).normalize(), w = { postac: 0, barwy: 0, los: 0, wzrost: 1 }, wp = [0, 0];
  const stats = { piesi: 0, rysowane: 0, poziomy: [0, 0, 0], rysunki: 0, trojkaty: 0, nadmiar: 0, ms: 0 };

  /**
   * `B` — bufor agentów, `a` — 0…1 między stanem poprzednim a obecnym, `noc` 0…1, `czas` [s] obrazu, `kamera`, `wysokoscKadru` [px], `slonce` — kierunek
   * DO Słońca w układzie grupy i `moc` (zielona składowa barwy × natężenie), `zapas` [m] przy odrzucaniu poza kadrem.
   */
  function klatka(B, { a = 1, noc = 0, czas = 0, kamera, wysokoscKadru = 1080, slonce = null, zapas = 3 }) {
    const t0 = performance.now();
    if (B !== zrodlo) { if (pokolenie) { pokolenie.fill(-1); poziom.fill(-1); } zrodlo = B; }          // wczytane miasto ma nowych ludzi
    urosnij(B.pojemnosc);
    U.uNoc.value = noc; U.uCzas.value = czas % 3600;
    const krokP = Math.max(0, Math.min(0.1, czas - czasByl)) / POSTOJ; czasByl = czas;
    if (slonce) { sl.set(slonce.x, slonce.y, slonce.z).normalize(); cien.U.uSlonce.value.copy(sl); cien.U.uSwiatloSlonca.value = Math.max(0.02, slonce.moc * sl.z / Math.PI * 0.94); }
    const nd = -1 / Math.max(sl.z, 0.12), ndx = sl.x * nd, ndy = sl.y * nd, nl = Math.max(1e-3, Math.sqrt(ndx * ndx + ndy * ndy));
    grupa.updateMatrixWorld(); odwr.copy(grupa.matrixWorld).invert(); oko.setFromMatrixPosition(kamera.matrixWorld).applyMatrix4(odwr);
    const e = mvp.multiplyMatrices(kamera.projectionMatrix, kamera.matrixWorldInverse).multiply(grupa.matrixWorld).elements;
    for (let i = 0; i < 6; i++) { const os = i >> 1, zn = i & 1 ? -1 : 1; let l = 0; for (let k = 0; k < 4; k++) { const q = e[k * 4 + 3] + zn * e[k * 4 + os]; pl[i * 4 + k] = q; if (k < 3) l += q * q; } l = Math.sqrt(l) || 1; for (let k = 0; k < 4; k++) pl[i * 4 + k] /= l; }
    const orto = kamera.isOrthographicCamera === true, skala = orto ? wysokoscKadru * kamera.zoom / (kamera.top - kamera.bottom) : wysokoscKadru * 0.5 * kamera.projectionMatrix.elements[5];
    const u = Math.max(0, Math.min(1, a)), v = 1 - u, A = B.poprz, T = B.teraz, R = 0.9 + zapas;
    ile.fill(0); let n = 0, wszyscy = 0, nadmiar = 0;
    for (let i = 0; i < B.n; i++) {
      if (B.klasa[i] !== KLASA.pieszy || B.ukryty[i] || B.model[i] < MODEL_LUDZI) { poziom[i] = -1; continue; }
      wszyscy++;
      const o = i * POLA, nowy = pokolenie[i] !== B.pokolenie[i];
      if (nowy) { wygladOsoby(B.model[i], B.grupa[i], B.cel[i], B.ziarno[i], w); wyglad[i * 4] = w.postac; wyglad[i * 4 + 1] = w.barwy; wyglad[i * 4 + 2] = w.los; wyglad[i * 4 + 3] = w.wzrost; pokolenie[i] = B.pokolenie[i]; poziom[i] = -1; }
      // miejsce w szerokości chodnika dają agenci (`pieszoBok`: każdy po prawej), obraz niczego nie przesuwa
      const x = A[o] * v + T[o] * u, y = A[o + 1] * v + T[o + 1] * u, kurs = A[o + F.kurs] * v + T[o + F.kurs] * u, droga = A[o + F.droga] * v + T[o + F.droga] * u;
      // trasa jest łamaną, a człowiek obraca się płynnie: idący z przebytej drogi, stojący z czasu, w miejscu
      const ruch = droga - stan[i * 2 + 1], stoi = T[o + F.skret] === CZYNNOSC.stoi ? 1 : 0;
      if (nowy || ruch < -1 || ruch > 6) stan[i * 2] = kurs; else if (ruch > 0 || stoi) { let d = kurs - stan[i * 2]; d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI; stan[i * 2] += d * (1 - Math.exp(-Math.max(0, ruch) / SKRET - stoi * krokP)); }
      stan[i * 2 + 1] = droga;
      postoj[i] = nowy ? stoi : stoi ? Math.min(1, postoj[i] + krokP) : Math.max(0, postoj[i] - krokP);
      const zA = A[o + F.z], zT = T[o + F.z], zG = zA !== zA || zT !== zT ? wysokosc(x, y) : 0, z = (zA === zA ? zA : zG) * v + (zT === zT ? zT : zG) * u + CHODNIK;
      const q = i * 4; poz[q] = x; poz[q + 1] = y; poz[q + 2] = z; poz[q + 3] = WZROST * wyglad[q + 3];
      let widac = true; for (let k = 0; k < 24 && widac; k += 4) widac = pl[k] * x + pl[k + 1] * y + pl[k + 2] * (z + 0.9) + pl[k + 3] > -R;
      const dx = x - oko.x, dy = y - oko.y, dz = z + 0.9 - oko.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz), px = WZROST * skala / (orto ? 1 : Math.max(d, 0.3));
      if (!widac || px < progi[2]) { poziom[i] = -1; continue; }
      const p0 = poziom[i], l = px >= (p0 === 0 ? progi[0] * HISTEREZA : progi[0]) ? 0 : px >= (p0 === 0 || p0 === 1 ? progi[1] * HISTEREZA : progi[1]) ? 1 : 2; poziom[i] = l;
      if (n >= pojemnosc) { nadmiar++; continue; }
      const kosz = l === 2 && px < CIEN_OD ? 3 : l; lista[n] = i; koszyk[n] = kosz; odl[n] = d; ile[kosz]++; n++;
    }
    od[0] = 0; for (let k = 1; k < 4; k++) od[k] = od[k - 1] + ile[k - 1];
    const G = osoby.array;
    for (let j = 0; j < n; j++) {
      const i = lista[j], l = Math.min(2, koszyk[j]), o = i * POLA, q = i * 4, r = od[koszyk[j]]++ * REKORD_OSOBY, x = poz[q], y = poz[q + 1], z = poz[q + 2], wz = wyglad[q + 3];
      pozaOsoby(P, l, wyglad[q], T[o + F.skret], stan[i * 2 + 1], wz, wyglad[q + 2], wp, postoj[i]);
      G[r] = x; G[r + 1] = y; G[r + 2] = z; G[r + 3] = stan[i * 2]; G[r + 4] = wp[1]; G[r + 5] = wp[0]; G[r + 6] = wyglad[q + 1]; G[r + 7] = wyglad[q + 2];
      const L = Math.min(CIEN_DO, nl * wz * WZROST); let zC = z;
      if (koszyk[j] < 3 && noc < 0.99 && A[o + F.z] !== A[o + F.z]) zC = wysokosc(x + ndx / nl * L, y + ndy / nl * L) + CHODNIK;
      const s = skala / (orto ? 1 : odl[j]);
      G[r + 8] = zC; G[r + 9] = 1 + DAL[2] * Math.max(0, Math.min(1, (DAL[0] - WZROST * s) / (DAL[0] - DAL[1]))); G[r + 10] = l < 2 ? 1 : Math.min(2.4, Math.max(1, 1.15 / (0.46 * s))); G[r + 11] = wz;
    }
    if (n) { osoby.clearUpdateRanges(); osoby.addUpdateRange(0, n * REKORD_OSOBY); osoby.needsUpdate = true; }
    let baza = 0; stats.rysunki = 0; stats.trojkaty = 0;
    for (let l = 0; l < 3; l++) { const s = siatki[l], k = l < 2 ? ile[l] : ile[2] + ile[3]; s.visible = k > 0; s.geometry.instanceCount = k; s.userData.baza = baza; baza += k; stats.poziomy[l] = k; if (k) { stats.rysunki++; stats.trojkaty += k * P.narozniki[l] / 3; } }
    const c = ile[0] + ile[1] + ile[2]; cienie.visible = c > 0; kwad.instanceCount = c; if (c) stats.rysunki++;
    stats.piesi = wszyscy; stats.rysowane = n; stats.nadmiar = nadmiar; stats.ms = performance.now() - t0;
    return stats;
  }

  const e0 = [0, 0], odcinek = (px, py, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy, t = l > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l)) : 0, x = ax + dx * t - px, y = ay + dy * t - py; return Math.sqrt(x * x + y * y); };
  /**
   * Miejsce w buforze osoby pod kursorem: `naEkran(x, y, z)` → [px, py] albo null, `prog` [px] od sylwetki (stopy — czubek głowy); −1 — nikogo.
   * Klik w człowieka stojącego przy aucie: najpierw `prog` 3, potem auta, na końcu 14.
   */
  function agentPrzy(B, naEkran, px, py, prog = 14) {
    let naj = -1, d0 = prog;
    for (let i = 0; i < Math.min(B.n, n0); i++) {
      if (poziom[i] < 0 || pokolenie[i] !== B.pokolenie[i]) continue;
      const q = i * 4, s = naEkran(poz[q], poz[q + 1], poz[q + 2]); if (!s) continue; e0[0] = s[0]; e0[1] = s[1];
      const g = naEkran(poz[q], poz[q + 1], poz[q + 2] + poz[q + 3]); if (!g) continue;
      const d = odcinek(px, py, e0[0], e0[1], g[0], g[1]) - 0.13 * Math.abs(g[1] - e0[1]); if (d < d0) { d0 = d; naj = i; }
    }
    return naj;
  }
  /** Narysowana poza osoby z miejsca `i` [x, y, z, promień znacznika] albo null, gdy to nie pieszy albo nie ma go w obrazie. */
  function pozaAgenta(i) { return i >= 0 && i < n0 && poziom[i] >= 0 ? [poz[i * 4], poz[i * 4 + 1], poz[i * 4 + 2], 1.2] : null; }

  return {
    grupa, material, U: { ...U, ...cien.U }, siatki, cienie, stats, klatka, agentPrzy, pozaAgenta,
    /** Dane jednej osoby z ostatniej klatki (testy, narzędzia). */
    rekord: (j) => osoby.array.subarray(j * REKORD_OSOBY, (j + 1) * REKORD_OSOBY),
    /** Siatki do rozgrzewki: po jednej na potok. */
    siatkiRozgrzewki: () => [siatki[0], cienie],
    zwolnij() { for (const s of siatki) s.geometry.dispose(); kwad.dispose(); material.dispose(); cien.material.dispose(); }
  };
}
