// NOWA GRA — KULE WYBUCHÓW BOMB (TSL): kula ognia (atomowa) i kula plazmy. Kopia świadoma materiałów
// `dema/miasto-lot/bombyObraz.js` (demo zostaje bez zmian) — bez śladu na gruncie, światła sceny i postu strony
// (w grze: łuna przez światła efektów Core3D, błysk przez podbicie bloomu — `src/gra/bomby/obraz.js`).
//  - KULA OGNIA: sfera z „wrzącą” powierzchnią (fraktalny szum 3D płynący na zewnątrz, guzy w wierzchołku), barwa
//    z temperatury (biel → żółć → pomarańcz → czerwień, brzeg chłodniejszy), stygnie w ciemny dym od plam szumu.
//    Mieszanie premultiplied — świeci i zasłania.
//  - KULA PLAZMY: czyste światło (addytywnie): ostry, jasny brzeg (fresnel), cienkie włókna wyładowań od środka, białe
//    jądro; elektryczny błękit i biel.
// Wartości per kula w `userData` (t, jasn, cieplo, dym, ziarno) czytane przez `onObjectUpdate` — jeden graf, wiele kul.
// Pozycje: siatki wiszą w grupie właściciela (początek przy kamerze) — `position` kuli względem niej (małe liczby).
import * as THREE from 'three/webgpu';
import {
  Fn, uniform, float, vec3, vec4, max, mix, smoothstep, abs, normalize, clamp, pow,
  positionLocal, normalView, mx_noise_float, mx_fractal_noise_float,
} from 'three/tsl';
import { mieszaniePremul } from './efektyBomb3D.js';
import { blendAddytywnePremul } from '../tsl/mieszanie.js';

/** Pule kul (jednocześnie trwające wybuchy). */
export const KULE_BOMB = Object.freeze({ ognia: 4, plazmy: 4 });

/** Uniform per obiekt: wartość z `object.userData[klucz]` przy każdym rysunku. */
const uObiektu = (klucz, d = 0) => uniform(d).onObjectUpdate(({ object }) => object.userData[klucz] ?? d);

/** Rampa temperatury (0…1): ciemna czerwień → pomarańcz → żółć → biel (bez HDR — jasność mnoży wywołujący). */
const rampa = (T) => {
  const c = vec3(mix(vec3(0.05, 0.008, 0.002), vec3(0.62, 0.07, 0.012), smoothstep(0.0, 0.3, T))).toVar();
  c.assign(mix(c, vec3(1.0, 0.33, 0.05), smoothstep(0.28, 0.55, T)));
  c.assign(mix(c, vec3(1.0, 0.68, 0.24), smoothstep(0.52, 0.76, T)));
  c.assign(mix(c, vec3(1.0, 0.94, 0.82), smoothstep(0.74, 0.95, T)));
  return c;
};

/** Kula ognia: uniformy z userData — t, jasn, cieplo (0…1), dym (0…1), ziarno. */
export function materialKuliOgnia() {
  const uT = uObiektu('t'), uJasn = uObiektu('jasn', 1), uCieplo = uObiektu('cieplo', 1), uDym = uObiektu('dym', 0), uZ = uObiektu('ziarno', 0.3);
  const m = new THREE.NodeMaterial();
  m.name = 'Bomby — kula ognia';
  mieszaniePremul(m);
  m.side = THREE.FrontSide;
  m.positionNode = Fn(() => {
    const p = vec3(positionLocal).toVar('koP');
    const g = float(mx_noise_float(p.mul(2.3).add(vec3(uZ.mul(17), uZ.mul(5), uT.mul(-0.9))))).toVar('koG');
    return vec3(p.mul(float(1).add(g.mul(0.075))));
  })();
  m.fragmentNode = Fn(() => {
    const n = vec3(normalize(normalView)).toVar('koN');
    const ndv = float(clamp(abs(n.z), 0, 1)).toVar('koNdv');
    const p = vec3(normalize(positionLocal)).toVar('koPl');
    const turb = float(mx_fractal_noise_float(p.mul(3.1).add(vec3(uZ.mul(11), uZ.mul(3), uT.mul(-1.15))), 4, 2.0, 0.55, 0.5).add(0.5)).toVar('koTurb');
    const drob = float(mx_noise_float(p.mul(9.0).add(vec3(0, uZ.mul(7), uT.mul(-2.3)))).mul(0.5).add(0.5)).toVar('koDrob');
    const T = float(clamp(uCieplo.mul(mix(float(0.72), float(1.0), ndv)).add(turb.sub(0.5).mul(0.5)).add(drob.sub(0.5).mul(0.16)), 0, 1)).toVar('koT');
    const E = vec3(rampa(T).mul(uJasn).mul(T.mul(0.75).add(0.25))).toVar('koE');
    const dym = float(smoothstep(0.32, 0.7, uDym.add(float(0.55).sub(turb).mul(0.7)))).toVar('koDym');
    const kDym = vec3(vec3(0.075, 0.06, 0.05).mul(mix(float(0.6), float(1.2), ndv))).toVar('koKd');
    const rgb = vec3(mix(E, kDym, dym)).toVar('koRgb');
    const a = float(smoothstep(0.0, 0.3, ndv).mul(float(1).sub(smoothstep(0.65, 1.0, uDym)))).toVar('koA');
    return vec4(rgb.mul(a), a);
  })();
  return m;
}

/** Kula plazmy: czyste światło (addytywnie); uniformy z userData — t, jasn, ziarno. */
export function materialKuliPlazmy() {
  const uT = uObiektu('t'), uJasn = uObiektu('jasn', 1), uZ = uObiektu('ziarno', 0.7);
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.FrontSide });
  m.name = 'Bomby — kula plazmy';
  m.forceSinglePass = true;
  blendAddytywnePremul(m);
  m.fragmentNode = Fn(() => {
    const n = vec3(normalize(normalView)).toVar('kpN');
    const ndv = float(clamp(abs(n.z), 0, 1)).toVar('kpNdv');
    const p = vec3(normalize(positionLocal)).toVar('kpP');
    const f = float(float(1).sub(ndv)).toVar('kpF');
    const brzeg = float(pow(f, 3.0).mul(1.1).add(pow(f, 14.0).mul(2.6))).toVar('kpBrzeg');
    const n1 = float(mx_noise_float(p.mul(5.5).add(vec3(uZ.mul(13), uT.mul(2.1), uT.mul(-1.7))))).toVar('kpN1');
    const n2 = float(mx_noise_float(p.mul(13.0).add(vec3(uT.mul(-3.3), uZ.mul(7), uT.mul(2.6))))).toVar('kpN2');
    // podstawa potęgi ≥ 0 (szum bywa |n| > 1 — `pow` z ujemną podstawą to NaN w WGSL, bloom rozlałby go na cały ekran)
    const w1 = float(pow(max(float(1).sub(abs(n1)), 0), 14.0)).toVar('kpW1');
    const w2 = float(pow(max(float(1).sub(abs(n2)), 0), 22.0)).toVar('kpW2');
    const wlokna = float(w1.mul(1.0).add(w2.mul(0.6)).mul(smoothstep(0.05, 0.6, ndv).mul(0.6).add(0.4))).toVar('kpWl');
    const jadro = float(pow(ndv, 8.0).mul(0.55).add(pow(ndv, 1.5).mul(0.1))).toVar('kpJ');
    const blekit = vec3(0.14, 0.36, 1.0), cyjan = vec3(0.38, 0.84, 1.0), biel = vec3(0.9, 0.96, 1.0);
    const c = vec3(blekit.mul(brzeg.mul(0.75).add(0.16)).add(cyjan.mul(wlokna.add(brzeg.mul(0.35)))).add(biel.mul(jadro))).toVar('kpC');
    return vec4(c.mul(uJasn), 1);
  })();
  return m;
}

/** Pula kul w grupie właściciela: { siatki, kulaOgnia(), kulaPlazmy(), oddaj(m), wyczysc() }. */
export function utworzKuleBomb(grupa) {
  const sfera = new THREE.IcosahedronGeometry(1, 5);
  const matOgien = materialKuliOgnia(), matPlazma = materialKuliPlazmy();
  const nowa = (mat, nazwa, order) => {
    const m = new THREE.Mesh(sfera, mat);
    m.name = nazwa;
    m.frustumCulled = false;
    m.visible = false;
    m.renderOrder = order;
    m.userData = { t: 0, jasn: 1, cieplo: 1, dym: 0, ziarno: 0.5, wolna: true };
    grupa.add(m);
    return m;
  };
  const kule = [], plazmy = [];
  for (let i = 0; i < KULE_BOMB.ognia; i++) kule.push(nowa(matOgien, `Bomby — kula ognia ${i + 1}`, 39));
  for (let i = 0; i < KULE_BOMB.plazmy; i++) plazmy.push(nowa(matPlazma, `Bomby — kula plazmy ${i + 1}`, 43));
  const wez = (lista) => { const m = lista.find((x) => x.userData.wolna); if (!m) return null; m.userData.wolna = false; m.visible = true; return m; };
  const oddaj = (m) => { if (!m) return; m.userData.wolna = true; m.visible = false; };
  return {
    siatki: [...kule, ...plazmy],
    kulaOgnia: () => wez(kule), kulaPlazmy: () => wez(plazmy), oddaj,
    wyczysc() { for (const m of kule) oddaj(m); for (const m of plazmy) oddaj(m); }
  };
}
