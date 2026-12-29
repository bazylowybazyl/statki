// ISKRY I STRZĘPY ŻARU zrywane z klap i z krawędzi, które stoją pod prąd. Bez stanu: miejsce i wiek wynikają z zegara, więc nie ma
// puli ani wysyłki. Jeden rysunek, smuga wzdłuż własnego ruchu, co najmniej piksel szerokości.
import * as THREE from 'three/webgpu';
import {
  Fn, attribute, cameraProjectionMatrix, cross, dot, exp, float, floor, fract, hash, length, max, mix, modelViewMatrix, normalize,
  positionGeometry, sin, smoothstep, screenSize, step, uniform, varyingProperty, vec3, vec4
} from 'three/tsl';
import { blendAddytywnePremul } from '../../tsl/mieszanie.js';
import { geometriaObloczkow } from '../../tsl/obloczki.js';
import { widokWAtmosferze } from '../atmosfera.js';
import { barwaZaru } from './gazTSL.js';

const Z_KLAP = 640, Z_POSZYCIA = 960;

/** Miejsca startu: wolne brzegi klap w pełnym otwarciu i losowe punkty poszycia (`los` — generator 0…1). */
export function miejscaIskier(d, klapy, los) {
  const punkty = [], osie = [], T = d.glb.trafienia, P = T.pos, ile = T.tri.length / 3;
  let pole = 0;
  for (const k of klapy) pole += k.szer;
  for (const k of klapy) {
    const n = Math.max(1, Math.round(Z_KLAP * k.szer / pole)), c = Math.cos(k.kat) * k.dl, s = Math.sin(k.kat) * k.dl;
    for (let i = 0; i < n; i++) {
      const w = (los() - 0.5) * k.szer * 0.8;
      punkty.push(k.h[0] - k.m[0] * c + k.n[0] * s + k.os[0] * w, k.h[1] - k.m[1] * c + k.n[1] * s + k.os[1] * w, k.h[2] - k.m[2] * c + k.n[2] * s + k.os[2] * w, los());
      osie.push(k.n[0], k.n[1], k.n[2], k.spod ? 2 : 1);
    }
  }
  const suma = new Float64Array(ile + 1), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  const wez = i => { a.fromArray(P, T.tri[i * 3] * 3); b.fromArray(P, T.tri[i * 3 + 1] * 3); c.fromArray(P, T.tri[i * 3 + 2] * 3); n.copy(b).sub(a).cross(c.clone().sub(a)); return n.length(); };
  for (let i = 0; i < ile; i++) suma[i + 1] = suma[i] + wez(i);
  for (let q = 0; q < Z_POSZYCIA; q++) {
    const x = los() * suma[ile];
    let lo = 0, hi = ile;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (suma[m] <= x) lo = m; else hi = m; }
    wez(lo); n.normalize();
    let u = los(), v = los();
    if (u + v > 1) { u = 1 - u; v = 1 - v; }
    punkty.push(a.x + (b.x - a.x) * u + (c.x - a.x) * v, a.y + (b.y - a.y) * u + (c.y - a.y) * v, a.z + (b.z - a.z) * u + (c.z - a.z) * v, los());
    osie.push(n.x, n.y, n.z, 0);
  }
  return { punkty, osie };
}

/** `gaz` — uniformy `gazOkretu` (kierunek strumienia, moc, metr wzorca), `wielkosc` — ile razy większe smugi na małej bryle. */
export function iskryOgnia(d, klapy, gaz, los, miejsca = miejscaIskier, wielkosc = 1) {
  const { punkty, osie } = miejsca(d, klapy, los), czas = uniform(0), spod = uniform(0), sila = uniform(1);
  const vBarwa = varyingProperty('vec4', 'vIskraBarwa'), vWzdluz = varyingProperty('float', 'vIskraWzdluz'), vPoz = varyingProperty('vec3', 'vIskraPoz');
  const m = new THREE.NodeMaterial();
  m.name = 'okręt — iskry w ogniu';
  m.transparent = true; m.depthWrite = false; m.fog = false; m.lights = false; m.toneMapped = false;
  m.side = THREE.DoubleSide; m.forceSinglePass = true;
  blendAddytywnePremul(m);
  m.vertexNode = Fn(() => {
    const A = attribute('iskPunkt', 'vec4'), O = attribute('iskOs', 'vec4'), f = gaz.zasieg.w;
    const zKlapy = step(0.5, O.w).toVar();
    const zycie = fract(A.w.mul(7.31)).mul(0.9).add(0.35).toVar(), bieg = czas.div(zycie).add(A.w.mul(13.7)).toVar();
    const wiek = fract(bieg).toVar(), los = hash(floor(bieg).add(A.w.mul(4096))).toVar();
    // z poszycia tylko tam, gdzie blacha stoi pod prąd, z klapy przy jej otwarciu
    const napor = dot(O.xyz, gaz.e1).negate();
    const otwarcie = mix(gaz.moc.w, spod, step(1.5, O.w));
    const jest = gaz.moc.x.mul(sila).mul(mix(smoothstep(0.15, 0.7, napor), smoothstep(0.15, 0.8, otwarcie), zKlapy)).mul(step(los, gaz.moc.x.mul(mix(0.62, 0.26, zKlapy)).add(0.06))).toVar();
    const s = wiek.mul(zycie).toVar();                                      // sekundy od startu
    const v = float(900).add(los.mul(1100)).mul(f).toVar();
    const bok = vec3(sin(A.w.mul(91).add(bieg.mul(2.1))), sin(A.w.mul(57).add(bieg.mul(1.7))), sin(A.w.mul(23).add(bieg.mul(2.6)))).mul(f.mul(46)).mul(wiek);
    const p = A.xyz.add(gaz.e1.mul(v.mul(s).mul(wiek.mul(0.5).add(0.5)))).add(O.xyz.mul(f.mul(10).add(f.mul(70).mul(wiek)))).add(bok).toVar();
    const c = modelViewMatrix.mul(vec4(p, 1)).xyz.toVar();
    // każdy strzęp leci trochę inaczej, więc smugi nie są równoległe jak deszcz
    const krzywo = vec3(sin(los.mul(311)), sin(los.mul(173).add(1)), sin(los.mul(97).add(2))).mul(0.16);
    const kier = normalize(modelViewMatrix.mul(vec4(gaz.e1.add(krzywo), 0)).xyz).toVar();
    const poprzek = normalize(cross(kier, c)).toVar();
    // Piksel na tej odległości. Cieńsza iskra zostaje przy pikselu i traci jasność zamiast mrugać.
    const px = c.z.negate().mul(2).div(cameraProjectionMatrix.element(1).y.mul(screenSize.y)).toVar();
    const gr = f.mul(mix(0.7 * wielkosc, 1.9 * wielkosc, fract(los.mul(7.7)))).toVar(), szer = max(gr, px.mul(0.75)).toVar();
    const dl = f.mul(mix(8 * wielkosc, 46 * wielkosc, fract(los.mul(13.3)).pow2())).mul(wiek.oneMinus().mul(0.6).add(0.4)).mul(step(0.002, jest)).toVar();
    c.addAssign(kier.mul(positionGeometry.y.mul(dl)).add(poprzek.mul(positionGeometry.x.mul(szer).mul(step(0.002, jest)))));
    vPoz.assign(c);
    const gasnie = smoothstep(0, 0.06, wiek).mul(smoothstep(0.45, 1, wiek).oneMinus());
    vWzdluz.assign(positionGeometry.y);
    vBarwa.assign(vec4(barwaZaru(wiek.mul(-0.50).add(0.78)).mul(gasnie).mul(jest).mul(gr.div(szer)), positionGeometry.x));
    return cameraProjectionMatrix.mul(vec4(c, 1));
  })();
  m.fragmentNode = Fn(() => {
    // jasne czoło od strony wiatru, ogon gaśnie z prądem
    const rgb = vBarwa.xyz.mul(exp(vBarwa.w.mul(vBarwa.w).mul(-2.2))).mul(smoothstep(-0.9, 1, vWzdluz).oneMinus()).toVar();
    return vec4(rgb, max(rgb.x, max(rgb.y, rgb.z)).min(1));
  })();
  widokWAtmosferze(m, true, vPoz);
  const siatka = new THREE.Mesh(geometriaObloczkow([['iskPunkt', punkty, 4], ['iskOs', osie, 4]]), m);
  siatka.name = m.name;
  siatka.frustumCulled = false;
  siatka.visible = false;
  return { siatka, czas, spod, sila };
}
