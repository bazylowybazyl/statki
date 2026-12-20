// Elipsoidy o gęstości Gaussa. Wspólny całkowy model gazu Iglicy i Atlasa.
// c i a to środek i oś w układzie kamery, szerokość i długość są
// odchyleniami w układzie modelu. Rzut uwzględnia skalę przyniesioną w a.
import * as THREE from 'three/webgpu';
import {
  varyingProperty, positionGeometry, cameraProjectionMatrix, vec3, vec4, abs,
  cross, dot, length, normalize, sqrt, inverseSqrt, exp, log, mix, step, max, min, smoothstep
} from 'three/tsl';

export function geometriaObloczkow(atrybuty) {
  const g = new THREE.InstancedBufferGeometry();
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  for (const [nazwa, dane, ile] of atrybuty) {
    g.setAttribute(nazwa, new THREE.InstancedBufferAttribute(new Float32Array(dane), ile));
    g.instanceCount = dane.length / ile;
  }
  return g;
}

export function obloczki() {
  const vPromien = varyingProperty('vec3', 'vGazPromien');
  const vSrodek = varyingProperty('vec3', 'vGazSrodek');
  const vOs = varyingProperty('vec4', 'vGazOs');
  const vGaz = varyingProperty('vec4', 'vGazBarwa');

  function rzut(c, a, szerokosc, dlugosc, rgb, tau) {
    const skala = max(length(a), 1e-8).toVar();
    const kier = a.div(skala).toVar();
    const oko = c.div(max(length(c), 1e-7)).toVar();
    const pop = cross(oko, kier).toVar();
    const zapas = mix(vec3(1, 0, 0), vec3(0, 1, 0), step(0.8, abs(oko.x)));
    const bok = normalize(mix(cross(oko, zapas), pop, step(1e-7, dot(pop, pop)))).toVar();
    const szer = szerokosc.mul(skala).toVar();
    const dl = dlugosc.mul(skala).toVar();
    const podluzny = sqrt(mix(szer.mul(szer), dl.mul(dl), dot(pop, pop).saturate())).toVar();
    // Ogranicz prostokąt do miejsca, gdzie całka przekracza 1/512. Przy
    // pustym strumieniu wszystkie wierzchołki trafiają w jeden punkt.
    const szczyt = tau.mul(dl).div(podluzny);
    const zasieg = sqrt(log(max(1, szczyt.mul(512))).mul(2).min(9));
    const pad = zasieg.mul(min(1.5, dl.mul(2).div(max(length(c), 1e-6)).add(1)));
    const promien = c.add(bok.mul(szer.mul(positionGeometry.x)).add(
      cross(bok, oko).mul(podluzny.mul(positionGeometry.y))).mul(pad)).toVar();
    const splaszczenie = szerokosc.div(dlugosc).sub(1).toVar();
    vOs.assign(vec4(kier, splaszczenie));
    vSrodek.assign(c.add(kier.mul(dot(c, kier).mul(splaszczenie))).div(szer));
    vPromien.assign(promien);

    vGaz.assign(vec4(rgb, tau));
    return cameraProjectionMatrix.mul(vec4(promien, 1));
  }

  function calka() {
    // Po ściśnięciu osi długiej elipsoida staje się kulą. Iloczyn wektorowy
    // daje odległość środka od promienia w jednostkach odchylenia. Odwrotność
    // długości ściśniętego kierunku koryguje drogę przez gaz przy widoku z góry.
    const d = normalize(vPromien).toVar();
    const r = d.add(vOs.xyz.mul(dot(vOs.xyz, d).mul(vOs.w))).toVar();
    const droga = inverseSqrt(max(1e-6, dot(r, r))).toVar();
    const odstep = cross(r, vSrodek).mul(droga).toVar();
    const d2 = dot(odstep, odstep).toVar();
    const tau = vGaz.w.mul(droga).mul(exp(d2.mul(-0.5))).mul(smoothstep(6, 9, d2).oneMinus());
    return vec4(vGaz.xyz, exp(tau.negate()).oneMinus());
  }
  return { rzut, calka, pozycja: vPromien };
}
