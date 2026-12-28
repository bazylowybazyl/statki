// DALEKA SKORUPA RINGU: cały obwód w jednym rysunku, bliżej niż koniec modułów piksele odrzuca (tam rysują je bryły). Żebra, pola, arterie i światło arkady
// liczy shader, uśrednione po pikselu, więc z orbity zostają pasy i plamy we właściwych miejscach zamiast migotania.
import * as THREE from 'three/webgpu';
import { Discard, Fn, If, abs, attribute, clamp, cos, dFdx, dFdy, dot, float, floor, fract, int, length, max, min, mix, normalize, screenCoordinate, select, sin, smoothstep, step, uniformArray, varyingProperty, vec2, vec3, vec4 } from 'three/tsl';
import { cienCialUniforms, pozycjaWzglOka } from '../slonce/cienCial.js';
import { DOLNA_SCIANA, otwartyTor, przerwaSciany, ARTERIE, ILE_PRZESEL, PASY, POLA_PLECOW } from '../../game/ringSzeroki/konstrukcja.js';
import { TWORZYWA, T as TW } from '../../game/ringSzeroki/konstrukcjaTworzywa.js';
import { cienKonstrukcji } from './konstrukcjaCien.js';
import { PAS, swiatloKonstrukcji } from './konstrukcjaMaterial.js';

/** Przekrój [bok, z, rodzaj] km: 0 zatoka pod portem, 1 plecy z polami, 2 porcelana dolnej ściany, 3 arkada, 4 grzbiet od strony lądu. */
const PRZEKROJ = [[10.4, -5.1, 0], [7.2, -7.6, 0], [4.9, -12, 0], [4, -20.5, 1], [4, -141.2, 2], [4.9, -145.5, 2], [2.6, -151.4, 2], [.4, -152.2, 3], [-4.4, -152.2, 4], [-8, -151.9, 4], [-9.5, -149.7, 4], [-6.6, -146.4, 4]];
/** Ten sam przekrój z płaską grodzią zamiast ściany: jej wierzch leży pod dnem basenów, wyżej stoi grodź miasta. */
const GRODZ = [...PRZEKROJ.slice(0, 5), [4, -144, 2], [4, -146.4, 2], [1, -146.4, 2], [-2, -146.4, 2], [-4.4, -146.4, 2], [-5.2, -146.4, 4], [-5.2, -144.4, 4]];
/** Góra pleców pod otwartym torem: gzyms zamiast zatoki pod portem. */
const GZYMS = [[-6.5, -7.3, 2], [3.4, -7.15, 2], [4.4, -8.8, 2], [4, -20.5, 1]];
const SEGMENTOW = 480, WIDZI_ZIEMIE = [0, 0, 0, .5, 1];
const barwa = (t) => TWORZYWA[t][0], usr = (a, b, f) => a.map((v, i) => v + (b[i] - v) * f);
/** Średnia barwa pola i światło, które z niego widać z daleka. */
const POLA = { '.': [barwa(TW.GRANAT), 0], c: [usr(barwa(TW.GRAFIT), barwa(TW.ZLOTO), .10), 0], b: [usr([.016, .045, .13], barwa(TW.ZLOTO), .12), 0], d: [usr(barwa(TW.GRANAT), barwa(TW.PORC), .30), .10] };

export function skorupaRingu({ lad, rytm, U }) {
  const r = lad.r, n = PRZEKROJ.length - 1, W = SEGMENTOW + 1, poz = new Float32Array(3 * W * 2 * n), nor = new Float32Array(3 * W * 2 * n), miejsce = new Float32Array(4 * W * 2 * n), idx = new Uint32Array(6 * SEGMENTOW * n); let v = 0, k = 0;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i <= SEGMENTOW; i++) { const nr = Math.floor(i / SEGMENTOW * ILE_PRZESEL), Q0 = !DOLNA_SCIANA || przerwaSciany(nr) ? GRODZ : PRZEKROJ, Q = j < 3 && otwartyTor(nr) ? GZYMS : Q0, [b0, z0, rodz] = Q[j], [b1, z1] = Q[j + 1], dl = Math.hypot(b1 - b0, z1 - z0) || 1, nb = -(z1 - z0) / dl, nz = (b1 - b0) / dl, t = i / SEGMENTOW * ILE_PRZESEL, a = lad.kat - (rytm.s0 + t * rytm.krok) / r, c = Math.cos(a), s = Math.sin(a); for (const [b, z] of [[b0, z0], [b1, z1]]) { poz.set([(r + b * 1000) * c, (r + b * 1000) * s, z * 1000], 3 * v); nor.set([c * nb, s * nb, nz], 3 * v); miejsce.set([t, b * 1000, z * 1000, rodz], 4 * v); if (i < SEGMENTOW && b === b0 && z === z0) { idx.set([v, v + 2, v + 1, v + 1, v + 2, v + 3], k); k += 6; } v++; } }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(poz, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('miejsce', new THREE.BufferAttribute(miejsce, 4)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
  const pola = uniformArray(POLA_PLECOW.flatMap((q) => [...q].map((x) => new THREE.Vector4(...POLA[x][0], POLA[x][1]))), 'vec4').setName('konstrPolaDali'), cien = cienKonstrukcji({ r, krok: rytm.krok }), mat = new THREE.MeshBasicNodeMaterial({ fog: false, toneMapped: false }); mat.name = 'Konstrukcja ringu: skorupa';
  const vM = varyingProperty('vec4', 'vKsM'), vN = varyingProperty('vec3', 'vKsN'); mat.positionNode = Fn(() => { vM.assign(attribute('miejsce', 'vec4')); vN.assign(attribute('normal', 'vec3')); return attribute('position', 'vec3'); })();
  mat.colorNode = Fn(() => {
    const P = pozycjaWzglOka().toVar(), odl = length(P).toVar(), szum = fract(fract(dot(screenCoordinate.xy, vec2(.06711056, .00583715))).mul(52.9829189)), od = U.zakresy.element(7).x; Discard(szum.greaterThanEqual(smoothstep(od.mul(1 - PAS), od.mul(1 + PAS), odl)));
    const m = vec3(vM.x, vM.y, vM.z).toVar(), dt = max(abs(dFdx(m.x)), abs(dFdy(m.x))).toVar(), pt = max(min(dt, 40), 1e-4).toVar(), pz = max(max(abs(dFdx(m.z)), abs(dFdy(m.z))), 1).toVar(), N = normalize(vN).toVar(), i = floor(m.x.add(.5)).toVar(), x = m.x.sub(i).mul(rytm.krok).toVar(), rodz = floor(vM.w.add(.5)).toVar(), L = normalize(cienCialUniforms.slonce.xyz.sub(P)).toVar(), kat = float(lad.kat).sub(float(rytm.s0 / r)).sub(m.x.mul(rytm.krok / r)).toVar(), os = vec2(sin(kat), cos(kat).negate()).toVar();
    // Pas o udziale `d` wokół całkowitych t, uśredniony po pikselu.
    const przyZebrze = (pol) => { const a = m.x.add(pol).toVar(), d = 2 * pol, calka = (q) => floor(q).mul(d).add(clamp(fract(q), 0, d)); return clamp(calka(a.add(pt.mul(.5))).sub(calka(a.sub(pt.mul(.5)))).div(pt), 0, 1); }, pas = (z0, z1) => clamp(min(m.z.sub(z0), float(z1).sub(m.z)).div(pz).add(.5), 0, 1);
    const kolor = vec3(...barwa(TW.PORC)).toVar(), swieci = vec3(0).toVar(), ziemia = float(0).toVar(), zebro = przyZebrze(1.45 / 29.326).toVar(); for (let q = 0; q < WIDZI_ZIEMIE.length; q++) ziemia.addAssign(step(abs(rodz.sub(q)), .5).mul(WIDZI_ZIEMIE[q]));
    If(rodz.lessThan(.5), () => { kolor.assign(mix(vec3(...barwa(TW.GRANAT)), vec3(...barwa(TW.PORC)), max(zebro, .30))); });
    If(abs(rodz.sub(1)).lessThan(.5), () => {
      kolor.assign(vec3(...usr(barwa(TW.GRANAT), barwa(TW.GRAFIT), .5))); const w = floor(m.x).sub(floor(m.x.div(20)).mul(20)).toVar(), polaX = przyZebrze(2.7 / 29.326).oneMinus().toVar();
      PASY.forEach(([a, b], p) => { const T = pola.element(int(clamp(w, 0, 19)).add(p * 20)).toVar(), udz = pas(b * 1000, a * 1000).mul(polaX), drobno = smoothstep(.8, 3, pt); kolor.assign(mix(kolor, mix(T.xyz, vec3(...usr(barwa(TW.GRANAT), barwa(TW.PORC), .07)), drobno), udz)); swieci.addAssign(vec3(1, .60, .27).mul(mix(T.w, .02, drobno)).mul(udz)); });
      for (const z of ARTERIE) kolor.assign(mix(kolor, vec3(...barwa(TW.RURA)), pas((z - 2.6) * 1000, (z + 2.6) * 1000).mul(.85))); kolor.assign(mix(kolor, vec3(...barwa(TW.PORC)), zebro));
    });
    If(abs(rodz.sub(3)).lessThan(.5), () => { kolor.assign(vec3(...barwa(TW.PORC_C)).mul(.5)); swieci.assign(vec3(1, .60, .27).mul(.20)); });
    const sw = swiatloKonstrukcji({ N, P, L, os, x, b: m.y, z: m.z, i, px: max(pt.mul(rytm.krok), 400), ziemia, niebo: float(.88), cien, dodatkowy: () => select(abs(rodz.sub(3)).lessThan(.5), float(0), float(1)) });
    return vec4(max(kolor.mul(sw.E).add(swieci.mul(U.lampy)), vec3(0)), 1);
  })();
  const mesh = new THREE.Mesh(g, mat); mesh.name = 'Terra Nova: konstrukcja, skorupa'; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.renderOrder = .8; return { mesh, trojkaty: idx.length / 3, bajty: poz.byteLength + nor.byteLength + miejsce.byteLength + idx.byteLength };
}
