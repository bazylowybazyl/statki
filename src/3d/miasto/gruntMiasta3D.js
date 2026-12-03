// src/3d/miasto/gruntMiasta3D.js
//
// Obraz GRUNTU I DRÓG MIASTA (three.js r183 WebGPU, TSL): siatki z danych warstwy gruntu (`gruntMiasta` z
// src/game/cityPlan/grunt/ — liczy je strona albo worker i podaje tu same tablice) i JEDEN materiał budowany raz.
// Moduł nie czyta window ani DOM i nie importuje src/game (szew renderu): rodzaje powierzchni przychodzą jako lista
// nazw (`rodzaje`) razem z danymi.
//
// Siatka = kawałek miasta (1 km) w warstwie: 'grunt' (przyjmuje cień) albo 'estakady' (rzuca i przyjmuje). Atrybuty
// wierzchołka: position, normal, `pow` (rodzaj, s — wzdłuż drogi, t — w poprzek, p — położenie latarń / ρ terenu),
// `noc` (barwa nocnego światła × moc, odstęp latarń; < 0 — plama okrągła łaty skrzyżowania o promieniu −w).
// Wygląd: albedo z tabeli rodzaju × szum świata, wzory z (s, t) (kreski przerywane, pasy przejść, prowadnice toru,
// pierścienie placu); NOCĄ światło latarń jako emisja = albedo × barwa × plama (bez świateł punktowych), linie
// świetlne w jezdni — emiter HDR > 1 (bloom). Dzień / noc — uniform `uNoc` (bez przebudowy pipeline'u).
import * as THREE from 'three/webgpu';
import {
  Fn, abs, attribute, clamp, diffuseColor, dot, exp, float, floor, fract, int, length, max, mix, positionWorld, smoothstep,
  step, uniform, uniformArray, vec2, vec3
} from 'three/tsl';

/** Albedo liniowe wg nazwy rodzaju (brak w tabeli — szary). */
export const ALBEDO = Object.freeze({
  teren: [0.07, 0.095, 0.055], plyta: [0.34, 0.34, 0.33], jezdnia: [0.05, 0.053, 0.058], chodnik: [0.27, 0.265, 0.25],
  kraweznik: [0.42, 0.42, 0.41], farba: [0.7, 0.7, 0.68], kreska: [0.7, 0.7, 0.68], zebra: [0.7, 0.7, 0.68],
  beton: [0.36, 0.36, 0.35], bariera: [0.48, 0.48, 0.47], woda: [0.01, 0.026, 0.036], nabrzeze: [0.29, 0.29, 0.28],
  plac: [0.44, 0.42, 0.385], zielen: [0.06, 0.095, 0.04], swiatlo: [0.22, 0.24, 0.27], tor: [0.31, 0.32, 0.34],
  peron: [0.4, 0.4, 0.41], pole: [0.2, 0.2, 0.21], dzialka: [0.29, 0.29, 0.27], sciana: [0.22, 0.22, 0.21],
  dach: [0.5, 0.52, 0.55], pole_rdzen: [0.25, 0.25, 0.26], bruk: [0.25, 0.245, 0.23],
  park: [0.055, 0.1, 0.04]
});

// Hasz i szum wartości 2D (wklejane — bez funkcji z layoutem, pułapki 1 i 35).
const hasz21 = (p) => {
  const p3 = fract(vec3(p.x, p.y, p.x).mul(0.1031));
  const q = p3.add(dot(p3, p3.yzx.add(33.33)));
  return fract(q.x.add(q.y).mul(q.z));
};
const szum = (p) => {
  const i = floor(p).toVar(), f = fract(p).toVar();
  const u = f.mul(f).mul(f.mul(-2.0).add(3.0)).toVar();
  const h = (x, y) => hasz21(i.add(vec2(x, y)));
  return mix(mix(h(0, 0), h(1, 0), u.x), mix(h(0, 1), h(1, 1), u.x), u.y);
};

/**
 * Materiał gruntu (jeden na stronę). `rodzaje` — lista nazw rodzajów (kod = indeks). Zwraca { material, U }:
 * U.uNoc (0 dzień, 1 noc), U.uMocLatarn (mnożnik plam latarń).
 */
export function utworzMaterialGruntu({ rodzaje }) {
  const kod = Object.fromEntries(rodzaje.map((n, k) => [n, k]));
  const barwy = rodzaje.map((n) => new THREE.Vector3(...(ALBEDO[n] || [0.3, 0.3, 0.3])));
  const uBarwy = uniformArray(barwy, 'vec3').setName('gruntBarwy');
  const uNoc = uniform(0);
  const uMocLatarn = uniform(0.8);

  const m = new THREE.MeshStandardNodeMaterial();
  m.name = 'grunt miasta';
  m.map = null;                 // pułapka 17: pass cienia
  const P = attribute('pow', 'vec4'), NC = attribute('noc', 'vec4');

  const jestK = (k, nazwa) => (kod[nazwa] === undefined ? float(0) : float(1).sub(step(0.5, abs(k.sub(kod[nazwa])))));

  m.colorNode = Fn(() => {
    const k = P.x.toVar();
    const s = P.y.toVar(), t = P.z.toVar(), p = P.w.toVar();
    const jest = (nazwa) => jestK(k, nazwa);
    const xy = positionWorld.xy.toVar();
    const n1 = szum(xy.mul(0.021)).toVar(), n2 = szum(xy.mul(0.13)).toVar(), n3 = szum(xy.mul(0.9)).toVar();
    const baza = uBarwy.element(int(k.add(0.5))).toVar();
    const asfalt = vec3(...(ALBEDO.jezdnia)).mul(n1.mul(0.25).add(0.88)).mul(n3.mul(0.18).add(0.91)).toVar();
    const kol = vec3(0).toVar();
    kol.assign(baza.mul(n1.mul(0.22).add(0.88)).mul(n2.mul(0.12).add(0.94)));
    // jezdnia: łaty nawierzchni (szum świata)
    kol.assign(mix(kol, asfalt.mul(smoothstep(0.62, 0.7, n2).mul(-0.12).add(1.0)), jest('jezdnia')));
    // kreska przerywana: 4 m linii, 5 m przerwy (wzdłuż s)
    const kreska = step(fract(s.div(9.0)), 0.45);
    kol.assign(mix(kol, asfalt, jest('kreska').mul(float(1).sub(kreska))));
    // przejście dla pieszych: pasy 0,5 m co 1 m w poprzek (wzdłuż t)
    const zebra = step(fract(t.div(1.0)), 0.5);
    kol.assign(mix(kol, asfalt, jest('zebra').mul(float(1).sub(zebra))));
    // plac: pierścienie płyt co 12 m
    const r = length(vec2(s, t)).toVar();
    const pierscien = step(0.5, fract(r.div(12.0)));
    kol.assign(mix(kol, kol.mul(pierscien.mul(0.12).add(0.92)), jest('plac')));
    // tor kolei: prowadnice (ciemne) przy |t| ∈ [1,6; 3,0]
    const prowadnica = step(1.6, abs(t)).mul(step(abs(t), 3.0));
    kol.assign(mix(kol, kol.mul(0.45), jest('tor').mul(prowadnica)));
    // nabrzeże: spoiny płyt co 20 m (miękkie, bez migotania z daleka)
    const spoina = max(smoothstep(0.965, 0.995, fract(xy.x.div(20.0))), smoothstep(0.965, 0.995, fract(xy.y.div(20.0))));
    kol.assign(mix(kol, kol.mul(float(1).sub(spoina.mul(0.18))), jest('nabrzeze')));
    // bruk (ziemia miasta poza zabudową i drogami — kliny, placyki): płyty 8 m
    const spoinaB = max(smoothstep(0.95, 0.99, fract(xy.x.div(8.0))), smoothstep(0.95, 0.99, fract(xy.y.div(8.0))));
    kol.assign(mix(kol, kol.mul(float(1).sub(spoinaB.mul(0.14))), jest('bruk')));
    // teren: w mieście trawniki parkowe, za obrysem (p = ρ > 1) pola uprawne w łatach
    const pole = smoothstep(1.0, 1.06, p).mul(jest('teren'));
    const laty = szum(xy.mul(0.004));
    const polaB = mix(vec3(0.11, 0.1, 0.06), vec3(0.075, 0.095, 0.05), step(0.5, laty)).mul(n2.mul(0.2).add(0.9));
    kol.assign(mix(kol, polaB, pole));
    return kol;
  })();

  m.roughnessNode = Fn(() => {
    const k = P.x.toVar(), t = P.z;
    const jest = (nazwa) => jestK(k, nazwa);
    const prowadnica = step(1.6, abs(t)).mul(step(abs(t), 3.0));
    const sz = float(0.9).toVar();
    sz.assign(mix(sz, 0.78, clamp(jest('jezdnia').add(jest('kreska')).add(jest('zebra')), 0.0, 1.0)));
    sz.assign(mix(sz, 0.55, jest('farba')));
    sz.assign(mix(sz, 0.07, jest('woda')));
    sz.assign(mix(sz, 0.4, clamp(jest('dach').add(jest('swiatlo')), 0.0, 1.0)));
    sz.assign(mix(sz, 0.35, jest('tor').mul(prowadnica)));
    return sz;
  })();
  m.metalnessNode = float(0.0);

  // noc: plamy latarń (emisja = albedo × barwa × plama) i linie świetlne (emiter HDR); albedo z `diffuseColor`
  m.emissiveNode = Fn(() => {
    const k = P.x.toVar();
    const s = P.y.toVar(), t = P.z.toVar(), p = P.w.toVar();
    const S0 = NC.w.toVar();
    // tryb siatki (plac): w > 1000 — latarnie w kratce (w − 1000) m po współrzędnych świata
    const siatka = step(1000.0, S0);
    const S = mix(S0, S0.sub(1000.0), siatka).toVar();
    const aS = max(abs(S), 1.0).toVar();
    const maSw = step(0.001, abs(S));
    const xy = positionWorld.xy;
    const dS = mix(fract(s.div(aS).add(0.5)).sub(0.5).mul(aS), fract(xy.x.div(aS).add(0.5)).sub(0.5).mul(aS), siatka);
    const dT = mix(abs(t).sub(p), fract(xy.y.div(aS).add(0.5)).sub(0.5).mul(aS), siatka);
    // plama latarni: wydłużona w poprzek drogi (latarnie przy krawężniku świecą na jezdnię i chodnik), tło 30%
    const rS = aS.mul(mix(0.3, 0.42, siatka)), rT = aS.mul(mix(0.46, 0.42, siatka));
    const qS = dS.div(rS), qT = dT.div(rT);
    const plamaLin = exp(qS.mul(qS).add(qT.mul(qT)).negate());
    const promL = aS.mul(0.75);
    const plamaOkr = exp(s.mul(s).add(t.mul(t)).div(promL.mul(promL)).negate());
    // kratka placu: tło wyższe (równa poświata, lekka modulacja), drogi: tło 30%
    const tlo = mix(0.3, 0.62, siatka);
    const plama = mix(plamaLin, plamaOkr, step(S, 0.0)).mul(float(1).sub(tlo)).add(tlo).mul(maSw);
    const oswietlenie = diffuseColor.rgb.mul(NC.xyz).mul(plama).mul(uMocLatarn);
    return mix(oswietlenie, NC.xyz, jestK(k, 'swiatlo')).mul(uNoc);
  })();
  return { material: m, U: { uNoc, uMocLatarn } };
}

/**
 * Siatki z danych gruntu: kawałek → THREE.Mesh (pozycja = róg kawałka). Zwraca { grupa, siatki, trojkaty }.
 * Siatki warstwy 'estakady' rzucają cień; wszystkie go przyjmują.
 */
export function zbudujSiatkiGruntu(dane, material) {
  const grupa = new THREE.Group();
  grupa.name = 'grunt miasta';
  const siatki = [];
  let trojkaty = 0;
  for (const k of dane.kawalki) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(k.pozycje, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(k.normalne, 3));
    g.setAttribute('pow', new THREE.BufferAttribute(k.pow, 4));
    g.setAttribute('noc', new THREE.BufferAttribute(k.noc, 4));
    g.setIndex(new THREE.BufferAttribute(k.indeksy, 1));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    const mesh = new THREE.Mesh(g, material);
    mesh.name = `grunt ${k.warstwa} ${k.ix},${k.iy}`;
    mesh.position.set(k.ox, k.oy, 0);
    mesh.receiveShadow = true;
    mesh.castShadow = k.warstwa === 'estakady';
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    mesh.userData.warstwa = k.warstwa;
    grupa.add(mesh);
    siatki.push(mesh);
    trojkaty += k.indeksy.length / 3;
  }
  return { grupa, siatki, trojkaty };
}
