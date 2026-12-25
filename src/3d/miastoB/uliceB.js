// PALMA NOVA: ULICE WYBRZEŻA I ALEJE OGRODÓW jako wstęgi na gruncie: jezdnia, krawężniki, chodniki, linia i przejścia. Raster gruntu ma oczko 12 m, więc
// węższa od niego jezdnia rwała się na nim w plamy. Wstęga leży kilkanaście centymetrów nad gruntem i przesuwa się w głębi ku oku, żeby dalekie, grubsze
// kafle jej nie przecinały. Dalej, niż ma piksel szerokości, wstęga trzyma piksel i przechodzi w barwę trawnika.
import * as THREE from 'three/webgpu';
import { Fn, abs, attribute, clamp, dFdx, dFdy, float, floor, fract, length, max, mix, step, uniform, varyingProperty, vec2, vec3, vec4 } from 'three/tsl';
import { swiatloRingu } from '../ringStocznia/swiatloRingu.js';
import { CHODNIK, PASY_JEZDNI, naCiagu } from '../../game/miastoB/zycie.js';
import { cienMiasta } from './cienMiastaB.js';
import { doSceny, wzgledemOka } from './ramaB.js';
import { SWIATLO, dzienZ, gladko, los2, natezenie, pas, trzy, widocznosc, z1, z2, z3 } from './morzeSwiatlo.js';

const ZASIEG = 9000;
/** Wierzchołki wstęg: pozycja w ramie, w bok (rama), [droga, miejsce w poprzek −1…1, pół jezdni, skrzyżowanie + 2 · aleja]. */
export function siatkaUlic(jezdnie, uklad) {
  const P = [], B = [], A = [], ix = [], wy = { x: 0, g: 0, tx: 1, tg: 0 }, r = { x: 0, y: 0, z: 0, kat: 0 }, kub = new Map(), kl = (x, g) => `${Math.floor(x / 24)},${Math.floor(g / 24)}`; let dl = 0;
  jezdnie.forEach((c, nr) => { for (const q of c.p) { const k = kl(q[0], q[1]); (kub.get(k) ?? kub.set(k, []).get(k)).push([q[0], q[1], c.pol, nr]); } });
  const krzyz = (x, g, nr) => { for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) for (const q of kub.get(`${Math.floor(x / 24) + a},${Math.floor(g / 24) + b}`) ?? []) if (q[3] !== nr && Math.hypot(q[0] - x, q[1] - g) < q[2] + 2.6) return 1; return 0; };
  jezdnie.forEach((c, nr) => {
    const o = P.length / 3, n = c.p.length, H = c.pol + CHODNIK; dl += c.dl;
    for (let i = 0; i < n; i++) PASY_JEZDNI.forEach((v, k) => { naCiagu(c, i * c.krok, v * H, wy); uklad.rama(wy.x, wy.g, c.nad[k][i] + .15 + (c.kind ? .05 : 0) + (nr % 6) * .009, r); P.push(r.x, r.y, r.z); const cs = Math.cos(r.kat), sn = Math.sin(r.kat), bx = wy.tg, by = wy.tx; B.push(bx * cs - by * sn, bx * sn + by * cs); A.push(i * c.krok, v, c.pol, krzyz(wy.x, wy.g, nr) + 2 * (c.kind ? 1 : 0)); });
    for (let i = 0; i + 1 < n; i++) for (let k = 0; k < 2; k++) { const a = o + i * 3 + k, b = a + 1, e = a + 3, f = a + 4; ix.push(a, b, f, a, f, e); }
  });
  // licem w górę, bez względu na bieg łamanej
  for (let t = 0; t < ix.length; t += 3) { const [a, b, c] = [ix[t] * 3, ix[t + 1] * 3, ix[t + 2] * 3]; if ((P[b] - P[a]) * (P[c + 1] - P[a + 1]) - (P[b + 1] - P[a + 1]) * (P[c] - P[a]) < 0) { const q = ix[t + 1]; ix[t + 1] = ix[t + 2]; ix[t + 2] = q; } }
  return { P: Float32Array.from(P), B: Float32Array.from(B), A: Float32Array.from(A), ix: Uint32Array.from(ix), dl };
}

export function utworzUlice({ jezdnie, uklad, W }) {
  const Q = siatkaUlic(jezdnie, uklad), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(Q.P, 3)); g.setAttribute('ulB', new THREE.BufferAttribute(Q.B, 2)); g.setAttribute('ulA', new THREE.BufferAttribute(Q.A, 4)); g.setIndex(new THREE.BufferAttribute(Q.ix, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
  const mat = new THREE.MeshBasicNodeMaterial(), wspolne = swiatloRingu(), cienB = cienMiasta(W), wiersz = uniform(.0009).setName('mbWierszUlic'), vA = varyingProperty('vec4', 'vUlA'), vR = varyingProperty('vec3', 'vUlR'), vW = varyingProperty('vec3', 'vUlW'), vU = varyingProperty('float', 'vUlU'); mat.name = 'Palma Nova / ulice i aleje'; mat.map = mat.alphaMap = null;
  mat.positionNode = Fn(() => {
    const p = z3(attribute('position', 'vec3')), a = attribute('ulA', 'vec4'), b = attribute('ulB', 'vec2'), ku = z3(W.oko.sub(p)), odl = z1(max(length(ku), 1)), H = z1(a.z.add(CHODNIK)), szer = z1(max(H, odl.mul(wiersz).mul(.75)));
    p.addAssign(vec3(b.mul(a.y).mul(szer.sub(H)), 0)); vA.assign(vec4(a.x, a.y.mul(H), a.z, a.w)); vU.assign(H.div(szer).mul(gladko(ZASIEG, ZASIEG * .6, odl)));
    p.addAssign(ku.div(odl).mul(odl.mul(.0035))); vR.assign(p.sub(W.oko)); vW.assign(widocznosc(wzgledemOka(W, p))); return p;
  })();
  mat.colorNode = Fn(() => {
    const s = vA.x, b = vA.y, ab = z1(abs(b)), pol = vA.z, w2 = z2(vec2(length(vec2(dFdx(s), dFdy(s))), length(vec2(dFdx(b), dFdy(b))))), wB = z1(max(w2.y, .015)), aleja = z1(step(1.5, vA.w)), kr = z1(gladko(.25, .75, vA.w.sub(aleja.mul(2)))), kryje = (d) => clamp(d.div(wB).add(.5), 0, 1);
    const n = los2(floor(vec2(s, b).div(1.3))), asf = z3(mix(vec3(.150, .140, .125), vec3(.185, .172, .150), n.mul(gladko(1.2, .3, wB)))), chod = z3(vec3(.52, .47, .385).mul(float(1).sub(max(pas(s, 1.6, .06, max(w2.x, .02)), pas(b, 1.05, .05, wB)).mul(.28))).mul(n.mul(.08).add(.96))), kol = z3(asf);
    // linia środkowa: na alei ciągła ze światłem, na ulicy przerywana; przejście dla pieszych co 130 m
    const linia = z1(kryje(float(.08).sub(ab)).mul(mix(pas(s, 9, 3.2, max(w2.x, .02)), 1, aleja)).mul(clamp(float(.16).div(wB), 0, 1))), zebra = z1(gladko(1.9, 1.7, abs(fract(s.div(130)).sub(.5).mul(130))).mul(pas(b, 1.1, .55, wB)));
    kol.assign(mix(kol, vec3(.78, .74, .65), max(linia, zebra).mul(kr.oneMinus()))); const chodnik = z1(kryje(ab.sub(pol)).mul(kr.oneMinus())), kraw = z1(kryje(float(.16).sub(abs(ab.sub(pol)))).mul(kr.oneMinus())); kol.assign(mix(kol, chod, chodnik)); kol.assign(mix(kol, vec3(.74, .70, .62), kraw));
    kol.assign(mix(vec3(.070, .125, .032), kol, clamp(vU, 0, 1)));
    const rel = z3(vR), relS = z3(doSceny(W, rel)), wid = z3(clamp(vW, 0, 1)), dzien = z1(dzienZ(wid)), noc = z1(max(dzien.oneMinus(), W.noc)), N = vec3(0, 0, 1), cien = z1(cienB(rel.add(W.oko), N)), E = z3(natezenie({ W, N, NS: N, relS, wid, dzien, cien, ao: float(1) })); E.addAssign(wspolne.walka(N, relS));
    // latarnie co 29 m na przemian: ciepłe kręgi, na środku jezdni słabiej
    const f = z1(fract(s.div(29)).sub(.5).mul(29)), kreg = z1(max(float(1).sub(f.mul(f).add(ab.sub(pol).mul(ab.sub(pol)).mul(2.2)).div(190)), 0)); E.addAssign(trzy(SWIATLO.lampy).mul(noc).mul(kreg.mul(kreg).mul(.72).add(.16)));
    return vec4(max(kol.mul(E), vec3(0)), 1);
  })();
  const m = new THREE.Mesh(g, mat); m.name = 'RingStocznia:B:zielen:ulice'; m.renderOrder = 1.05; m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false; const stan = { trojkaty: Q.ix.length / 3, km: Q.dl / 1000 };
  return { siatki: [m], stan, klatka(oko, widok) { wiersz.value = 2 * Math.tan(widok.fov * Math.PI / 360) / Math.max(400, widok.wiersze || 1080); m.visible = oko.h < 12000; }, ukryj() { m.visible = false; }, dispose() { g.dispose(); mat.dispose(); } };
}
