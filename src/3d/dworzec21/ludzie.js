// LUDZIE NA DWORCU: jeden rysunek na wszystkie pasy posadzki przy oku. Kto gdzie jest, liczy karta z numeru osoby i czasu (`tlum21.js` ma ten
// sam wzór dla procesora). Z daleka osoba to obrazek zwrócony do oka z sylwetką policzoną w pikselu; na ostatnich metrach (`BLISKO`) zastępuje
// ją bryła z krokiem, której miejsca wypisuje procesor. Poza zasięgiem ludzie przerzedzają się, zanim zejdą poniżej piksela.
import * as THREE from 'three/webgpu';
import { Discard, Fn, If, abs, atan, attribute, clamp, cos, cross, dot, float, floor, fract, fwidth, int, length, max, min, mix, normalize, positionGeometry, select, sign, sin, sqrt, step, storage, uint, uniform, varyingProperty, vec2, vec3, vec4, vertexIndex } from 'three/tsl';
import { OSOB, PAS_LUDZI, POLE_X, SCHODY, TLUM, osoby21 } from '../../game/dworzec21/tlum21.js';
import { pozycjaWzglOka } from '../slonce/cienCial.js';
import { swiatloPortu } from '../swiatloKanalu.js';
import { zeZrodel } from '../swiatloZrodel.js';
import { swiatloRingu } from '../ringStocznia/swiatloRingu.js';
import { JAZDA } from '../../game/dworzec21/jazda21.js';
import { LUNA, slonceZMapy, smoothstep, wspolny } from './material.js';

/** Egzemplarz = pas: lu0 = x, y, z, kąt; lu1 = yA, yB, tau, gęstość; lu2 = rodzaj, xS, xP, zasięg [m];
 *  lu3 = światło lamp, udział Słońca, położenie wzdłuż dworca [m], zwrot brzegu · (numer dworca + 1). */
export const POLA_LUDZI = 16, BLISKO = 110, ZASIEG_LUDZI = 1500, ZASIEG_CIENI = 420;
const BARWY = [[.020, .036, .075], [.34, .30, .245], [.20, .055, .035], [.045, .125, .135], [.115, .12, .13], [.50, .45, .37], [.016, .018, .022], [.27, .145, .055]];

/** Pozycja osoby w osiach pasa: ten sam wzór co `osoba21`. → { p: vec3 (x, y, z), jest: float 0/1, idzie, kat } jako zmienne. */
function osobaTSL({ u, v, a, b, nr, l1, l2, drogi }) {
  const p = vec3(0).toVar(), jest = float(1).toVar(), idzie = float(0).toVar(), kat = float(0).toVar(), yA = l1.x, yB = l1.y, tau = l1.z, rodzaj = l2.x, xS = l2.y, xP = l2.z, odstep = float(JAZDA.odstep), postoj = float(JAZDA.postoj);
  jest.assign(step(nr.div(OSOB), l1.w.sub(1e-4)));
  const tempo = floor(b.mul(3.999)), D = float(0).toVar(); D.assign(select(tempo.lessThan(.5), drogi.x, select(tempo.lessThan(1.5), drogi.y, select(tempo.lessThan(2.5), drogi.z, drogi.w))));
  const znak = select(fract(b.mul(7.31)).lessThan(.5), float(-1), float(1)).toVar(), kier = sign(yB.sub(yA)).toVar();
  const spacer = (y0) => { const x = float(0).toVar(); x.assign(u.mul(POLE_X).add(znak.mul(D))); x.subAssign(floor(x.div(POLE_X).add(.5)).mul(POLE_X)); p.assign(vec3(x, mix(y0, yB, floor(v.mul(3)).add(.24).add(fract(v.mul(3)).mul(.52)).div(3)).add(sin(x.mul(.031).add(a.mul(40))).mul(.9)), 0)); idzie.assign(1); kat.assign(select(znak.greaterThan(0), float(0), float(Math.PI))); jest.mulAssign(max(step(abs(x.sub(xS)), xP), step(rodzaj, .5))); };
  If(rodzaj.greaterThan(.5).and(rodzaj.lessThan(1.5)), () => {
    const dl = abs(yB.sub(yA)), d = float(0).toVar(); d.assign(fract(v.add(znak.mul(D).mul(.62).div(dl)).add(a.mul(5))).mul(dl)); const k = SCHODY.bieg + SCHODY.spocznik, i = clamp(floor(d.div(k)), 0, SCHODY.biegow - 1).toVar();
    p.assign(vec3(xS.add(u.mul(2).mul(xP)), yA.add(kier.mul(d)), i.add(clamp(d.sub(i.mul(k)).div(SCHODY.bieg), 0, 1)).mul(SCHODY.stopien))); idzie.assign(1); kat.assign(znak.mul(kier).mul(Math.PI / 2));
  }).ElseIf(rodzaj.greaterThan(1.5), () => {
    If(a.lessThan(.68), () => { spacer(yA); }).Else(() => { const g = floor(b.mul(60)); p.assign(vec3(xS.add(fract(g.mul(.618)).mul(2).sub(1).mul(xP)).add(u.mul(5)), mix(yA, yB, fract(g.mul(.371)).mul(.84).add(.08)).add(v.sub(.5).mul(4)), 0)); kat.assign(a.mul(60)); });
  }).ElseIf(a.lessThan(.50), () => { spacer(mix(yA, yB, .22)); }).Else(() => {
    const xu = u.mul(POLE_X).toVar(), xd = floor(xu.div(TLUM.drzwi).add(.5)).mul(TLUM.drzwi).toVar(), odd = xu.sub(xd).mul(2 / TLUM.drzwi).toVar(), xc = xd.add(odd.mul(abs(odd)).mul(TLUM.drzwi / 2)).toVar(), yc = yA.add(kier.mul(v.mul(v).mul(9).add(2.2))).toVar(), xe = floor(xc.div(TLUM.wyjscia).add(.5)).mul(TLUM.wyjscia).add(b.sub(.5).mul(9)).toVar(), ye = yB.sub(kier.mul(1.5)).toVar(), marsz = odstep.sub(postoj).toVar();
    const od = vec2(0).toVar(), doP = vec2(0).toVar(), t = float(0).toVar(), v0 = float(1).toVar(), znika = float(0).toVar(); jest.mulAssign(step(abs(xc.sub(xS)), xP));
    If(tau.lessThanEqual(-900), () => { od.assign(vec2(xc, yc)); doP.assign(od); jest.mulAssign(step(a, .7999)); }).ElseIf(a.lessThan(.80), () => {
      const te = tau.add(marsz), przyszedl = b.mul(marsz).mul(TLUM.przyjscie).toVar(), wsiada = fract(b.mul(13.7)).mul(12).add(3.5).toVar();
      jest.mulAssign(step(przyszedl, te));
      If(tau.greaterThan(wsiada), () => { od.assign(vec2(xc, yc)); doP.assign(vec2(xd, yA.sub(kier.mul(.6)))); t.assign(tau.sub(wsiada)); v0.assign(1.7); znika.assign(1); }).Else(() => { od.assign(vec2(xe, ye)); doP.assign(vec2(xc, yc)); t.assign(te.sub(przyszedl)); v0.assign(TLUM.krok * 1.15); });
    }).Else(() => {
      const start = b.mul(20).add(2.5).toVar(); t.assign(select(tau.greaterThanEqual(start), tau.sub(start), tau.add(marsz).add(postoj).sub(start))); jest.mulAssign(step(0, t)); jest.mulAssign(float(1).sub(step(0, tau).mul(step(tau, start.sub(1e-3)))));
      od.assign(vec2(xd, yA.add(kier.mul(.4)))); doP.assign(vec2(xe, ye)); v0.assign(TLUM.krok * 1.1); znika.assign(1);
    });
    const d = vec2(0).toVar(); d.assign(doP.sub(od)); const dl = max(length(d), 1e-3).toVar(), f = clamp(t.mul(v0).div(dl), 0, 1).toVar(); p.assign(vec3(od.add(d.mul(f)), 0)); idzie.assign(step(1e-5, f).mul(step(f, .99999))); kat.assign(mix(kier.mul(-Math.PI / 2).add(b.sub(.5).mul(1.4)), atan(d.y, d.x), idzie)); jest.mulAssign(float(1).sub(znika.mul(step(.99999, f))));
  });
  return { p, jest, idzie, kat, tempo };
}

const ubranie = (los) => { const t = BARWY.map((c) => vec3(...c)), k = floor(los.mul(BARWY.length * .9999)); let w = t[0]; for (let i = 1; i < t.length; i++) w = select(k.greaterThan(i - .5), t[i], w); return w; };
const oswietl = (N, L, slon, lampa) => vec3(swiatloPortu(N, L, .9, N.z.mul(.3).add(.5), true, { wlasny: slon })).add(vec3(...LUNA).mul(lampa)).add(zeZrodel(.02, 0));

export function ludzieDworca({ U, slonce, mapaCienia, najwiecej = 170 }) {
  const osoby = osoby21(), bO = storage(new THREE.StorageBufferAttribute(osoby, 4), 'vec4', OSOB).toReadOnly().setName('dwOsoby'), drogi = wspolny(new THREE.Vector4(), 'dwDrogi'), oko = wspolny(new THREE.Vector3(), 'dwOkoLudzi'), wiersz = wspolny(.0009, 'dwPikselLudzi'), promien = wspolny(BLISKO, 'dwPromienLudzi');
  // ── Obrazki ──
  const g = new THREE.InstancedBufferGeometry(); g.setDrawRange(0, OSOB * 6); const bufor = new THREE.InstancedInterleavedBuffer(new Float32Array(najwiecej * POLA_LUDZI), POLA_LUDZI, 1);
  for (let k = 0; k < 4; k++) g.setAttribute('lu' + k, new THREE.InterleavedBufferAttribute(bufor, 4, k * 4)); g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
  const cienPasa = slonceZMapy(U, mapaCienia), mat = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }), vU = varyingProperty('vec4', 'vLuUv'), vK = varyingProperty('vec4', 'vLuK'), vD = varyingProperty('vec4', 'vLuD'), vS = varyingProperty('vec2', 'vLuS'), wspolne = swiatloRingu(); mat.name = 'Dworzec / ludzie z daleka'; mat.alphaToCoverage = true; mat.map = mat.alphaMap = null;
  mat.positionNode = Fn(() => {
    const l0 = attribute('lu0', 'vec4'), l1 = attribute('lu1', 'vec4'), l2 = attribute('lu2', 'vec4'), l3 = attribute('lu3', 'vec4'), nr = vertexIndex.div(uint(6)).toVar(), rog = float(vertexIndex.mod(uint(6))).toVar(), O = vec4(0).toVar(); O.assign(bO.element(nr));
    const q = osobaTSL({ u: O.x, v: O.y, a: O.z, b: O.w, nr: float(nr), l1, l2, drogi }), c = cos(l0.w), s = sin(l0.w), wynik = vec3(l0.xyz).toVar();
    If(q.jest.greaterThan(.5), () => {
      const S = vec3(q.p.x.mul(c).sub(q.p.y.mul(s)), q.p.x.mul(s).add(q.p.y.mul(c)), q.p.z).add(l0.xyz).toVar(), los = fract(O.w.mul(17.31)).toVar(), h = los.mul(.16).add(.93).mul(TLUM.wzrost).toVar(), ku = oko.sub(S).sub(vec3(0, 0, .9)).toVar(), odl = max(length(ku), .1).toVar();
      // przerzedzenie z odległością: znika coraz więcej osób, a nie wszystkie naraz
      If(odl.greaterThan(promien).and(fract(O.z.mul(91.7)).greaterThan(smoothstep(l2.w.mul(.35), l2.w, odl))), () => {
        const d = ku.div(odl).toVar(), prawo = normalize(vec3(d.y.negate(), d.x, 0).add(vec3(1e-5, 0, 0))).toVar(), gora = cross(d, prawo).toVar(), pion = sqrt(max(float(1).sub(d.z.mul(d.z)), 0)).toVar(), pik = odl.mul(wiersz).toVar();
        const cx = step(.5, rog).mul(step(rog, 2.5)).add(step(3.5, rog).mul(step(rog, 4.5))).mul(2).sub(1).toVar(), cy = step(1.5, rog).mul(step(rog, 2.5)).add(step(3.5, rog)).toVar(), sz = max(float(.42), pik.mul(.62)).toVar(), wys = max(h.mul(pion).add(d.z.abs().mul(.5)), pik.mul(1.1)).toVar();
        wynik.assign(S.add(vec3(0, 0, h.mul(.5))).add(d.mul(.4)).add(prawo.mul(cx.mul(sz))).add(gora.mul(cy.sub(.5).mul(wys))));
        const faza = fract(q.p.x.add(q.p.y).mul(.62).add(O.z.mul(9))).mul(6.2832); vU.assign(vec4(cx.mul(sz), cy, pion, mix(float(.10), abs(sin(faza)).mul(.17).add(.05), q.idzie))); vK.assign(vec4(ubranie(fract(O.z.mul(37.7))), fract(O.w.mul(5.3)))); vD.assign(vec4(d, l3.x)); 
        const zw = sign(l3.w), sl = float(0).toVar(); If(l3.y.greaterThan(0), () => { sl.assign(l3.y.mul(cienPasa(abs(l3.w).sub(1), vec3(l3.z.add(q.p.x.mul(zw)), q.p.y.mul(zw), l0.z.add(q.p.z).add(1.4)), vec3(0, 0, 1)))); }); vS.assign(vec2(sl, h));
      });
    });
    return wynik;
  })();
  mat.colorNode = Fn(() => {
    // sylwetka: nogi rozstawione krokiem, płaszcz, barki, głowa; z góry widać barki i głowę
    const x = abs(vU.x), y = vU.y.toVar(), krok = vU.w, tulow = mix(float(.150), .235, smoothstep(.42, .80, y)).mul(smoothstep(.885, .80, y).mul(.62).add(.38)), noga = smoothstep(.075, .055, abs(x.sub(krok.mul(smoothstep(.5, 0, y))))).toVar(), glowa = length(vec2(x, y.sub(.925).mul(vS.y))).toVar();
    const ap = max(fwidth(vU.x), .004), cialo = smoothstep(tulow.add(ap), tulow.sub(ap), x).mul(step(.43, y)).mul(step(y, .885)), a = max(max(cialo, noga.mul(step(y, .46))), smoothstep(float(.115).add(ap), float(.115).sub(ap), glowa)).toVar(), pelne = smoothstep(.12, .35, ap); a.assign(mix(a, float(.8), pelne)); Discard(a.lessThan(.08));
    const N = normalize(vec3(vD.xy.mul(.75), .62)), barwa = mix(mix(vec3(.018, .020, .026), vK.rgb, step(.43, y)), mix(vec3(.13, .075, .045), vec3(.48, .31, .21), vK.a), step(glowa, .118).mul(step(.86, y))).mul(y.mul(.35).add(.72)).toVar();
    const L = vec3(slonce), E = oswietl(N, L, vS.x, vD.w).toVar(); E.addAssign(wspolne.walka(N, pozycjaWzglOka())); return vec4(barwa.mul(E), a);
  })();
  const daleko = new THREE.Mesh(g, mat);
  // ── Cienie styku: miękka plama pod każdą osobą, dopóki ją widać. Ten sam bufor pasów i ten sam wzór położenia ──
  const gc = new THREE.InstancedBufferGeometry(); gc.setDrawRange(0, OSOB * 6); for (let k = 0; k < 4; k++) gc.setAttribute('lu' + k, g.attributes['lu' + k]); gc.instanceCount = 0; gc.boundingSphere = g.boundingSphere;
  const mc = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }), vC = varyingProperty('vec3', 'vLuC'); mc.name = 'Dworzec / cienie ludzi'; mc.map = mc.alphaMap = null;
  mc.positionNode = Fn(() => {
    const l0 = attribute('lu0', 'vec4'), l1 = attribute('lu1', 'vec4'), l2 = attribute('lu2', 'vec4'), nr = vertexIndex.div(uint(6)).toVar(), rog = float(vertexIndex.mod(uint(6))).toVar(), O = vec4(0).toVar(); O.assign(bO.element(nr));
    const q = osobaTSL({ u: O.x, v: O.y, a: O.z, b: O.w, nr: float(nr), l1, l2, drogi }), c = cos(l0.w), s = sin(l0.w), wynik = vec3(l0.xyz).toVar();
    If(q.jest.greaterThan(.5), () => {
      const S = vec3(q.p.x.mul(c).sub(q.p.y.mul(s)), q.p.x.mul(s).add(q.p.y.mul(c)), q.p.z.add(.05)).add(l0.xyz).toVar(), odl = length(oko.sub(S)).toVar();
      If(odl.lessThan(ZASIEG_CIENI), () => {
        const cx = step(.5, rog).mul(step(rog, 2.5)).add(step(3.5, rog).mul(step(rog, 4.5))).mul(2).sub(1).toVar(), cy = step(1.5, rog).mul(step(rog, 2.5)).add(step(3.5, rog)).mul(2).sub(1).toVar();
        wynik.assign(S.add(vec3(cx.mul(.72), cy.mul(.72), 0))); vC.assign(vec3(cx, cy, smoothstep(ZASIEG_CIENI, ZASIEG_CIENI * .6, odl)));
      });
    });
    return wynik;
  })();
  mc.colorNode = Fn(() => vec4(0, 0, 0, smoothstep(1, .12, length(vC.xy)).mul(.42).mul(vC.z)))();
  const cien = new THREE.Mesh(gc, mc);
  // ── Bryły przy oku ──
  const NB = 800, gb = new THREE.InstancedBufferGeometry(), B = sylwetka(); gb.setIndex(B.index); for (const k of Object.keys(B.attributes)) gb.setAttribute(k, B.attributes[k]); const bb = new THREE.InstancedInterleavedBuffer(new Float32Array(NB * 12), 12, 1);
  for (let k = 0; k < 3; k++) gb.setAttribute('os' + k, new THREE.InterleavedBufferAttribute(bb, 4, k * 4)); gb.instanceCount = 0; gb.boundingSphere = g.boundingSphere;
  const mb = new THREE.MeshBasicNodeMaterial(), wN = varyingProperty('vec3', 'vLbN'), wK = varyingProperty('vec4', 'vLbK'), wS = varyingProperty('vec2', 'vLbS'); mb.name = 'Dworzec / ludzie z bliska'; mb.map = mb.alphaMap = null;
  mb.positionNode = Fn(() => {
    const o0 = attribute('os0', 'vec4'), o1 = attribute('os1', 'vec4'), o2 = attribute('os2', 'vec4'), c4 = attribute('czesc', 'vec4'), n = attribute('normal', 'vec3'), p = positionGeometry.toVar(), N = vec3(n).toVar();
    // c4: część ciała, oś obrotu z, znak kończyny, udział zgięcia; o1.x — faza kroku, o1.y — czy idzie
    const kat = sin(o1.x).mul(c4.z).mul(o1.y).mul(c4.w), c = cos(kat), s = sin(kat), z = p.z.sub(c4.y); p.assign(vec3(p.x.mul(c).add(z.mul(s)), p.y, z.mul(c).sub(p.x.mul(s)).add(c4.y))); N.assign(vec3(n.x.mul(c).add(n.z.mul(s)), n.y, n.z.mul(c).sub(n.x.mul(s)))); p.z.addAssign(abs(cos(o1.x)).mul(o1.y).mul(.028)); p.mulAssign(o1.z);
    const ca = cos(o0.w), sa = sin(o0.w); wN.assign(vec3(N.x.mul(ca).sub(N.y.mul(sa)), N.x.mul(sa).add(N.y.mul(ca)), N.z)); wS.assign(vec2(o2.z, o2.w));
    const kol = ubranie(o2.x), skora = mix(vec3(.13, .075, .045), vec3(.48, .31, .21), o2.y), cz = c4.x; wK.assign(vec4(select(cz.lessThan(.5), vec3(.018, .020, .026), select(cz.lessThan(1.5), kol, select(cz.lessThan(2.5), skora, mix(vec3(.02, .014, .01), vec3(.30, .20, .10), fract(o2.y.mul(7.7)))))), positionGeometry.z));
    return vec3(p.x.mul(ca).sub(p.y.mul(sa)), p.x.mul(sa).add(p.y.mul(ca)), p.z).add(o0.xyz);
  })();
  mb.colorNode = Fn(() => { const N = normalize(wN).toVar(), E = oswietl(N, vec3(slonce), wS.x, wS.y).toVar(); E.addAssign(wspolne.walka(N, pozycjaWzglOka())); return vec4(wK.rgb.mul(E).mul(smoothstep(0, .9, wK.a).mul(.3).add(.7)), 1); })();
  const blisko = new THREE.Mesh(gb, mb);
  for (const [m, n] of [[daleko, 'ludzie'], [blisko, 'ludzie z bliska'], [cien, 'cienie ludzi']]) { m.name = 'RingStocznia:dworzec:' + n; m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false; m.renderOrder = .7; }
  return { daleko, blisko, cien, bufor, buforBlisko: bb, osoby, drogi, oko, wiersz, promien, najwiecej, NB };
}

/** Człowiek z prostych brył, przodem w +x, stopy na z = 0, wzrost 1: tułów, głowa, włosy, dwie ręce i dwie nogi. Atrybut `czesc` steruje krokiem. */
function sylwetka() {
  const P = [], N = [], C = [], I = [];
  const slupek = (cx, cy, z0, z1, a0, b0, a1, b1, cz, os = 0, znak = 0, ile = 0, n = 6) => {
    const o = P.length / 3; for (let j = 0; j < 2; j++) for (let i = 0; i < n; i++) { const k = i / n * 2 * Math.PI, c = Math.cos(k), s = Math.sin(k); P.push(cx + c * (j ? a1 : a0), cy + s * (j ? b1 : b0), j ? z1 : z0); N.push(c, s, 0); C.push(cz, os, znak, ile); }
    for (let i = 0; i < n; i++) { const k = (i + 1) % n; I.push(o + i, o + k, o + n + k, o + i, o + n + k, o + n + i); } for (const [j, zn] of [[0, -1], [1, 1]]) { const q = P.length / 3; for (let i = 0; i < n; i++) { const e = (o + j * n + i) * 3; P.push(P[e], P[e + 1], P[e + 2]); N.push(0, 0, zn); C.push(cz, os, znak, ile); } for (let i = 1; i < n - 1; i++) I.push(q, q + (zn > 0 ? i : i + 1), q + (zn > 0 ? i + 1 : i)); }
  };
  for (const s of [-1, 1]) { slupek(0, s * .052, .02, .50, .034, .030, .050, .046, 0, .50, s, .50); slupek(.022, s * .052, 0, .035, .072, .032, .058, .030, 0, .50, s, .50, 5); slupek(0, s * .152, .44, .81, .022, .020, .036, .030, 1, .80, -s, .42, 5); slupek(0, s * .152, .395, .445, .020, .022, .020, .018, 2, .80, -s, .42, 5); }
  slupek(0, 0, .40, .62, .092, .118, .078, .105, 1, 0, 0, 0, 8); slupek(0, 0, .62, .835, .078, .105, .066, .142, 1, 0, 0, 0, 8); slupek(0, 0, .835, .875, .066, .142, .030, .034, 1, 0, 0, 0, 8); slupek(.004, 0, .865, .985, .044, .038, .050, .044, 2, 0, 0, 0, 7); slupek(-.010, 0, .925, 1.0, .054, .049, .034, .032, 3, 0, 0, 0, 7);
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(P, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)).setAttribute('czesc', new THREE.Float32BufferAttribute(C, 4)).setIndex(I);
}
export { PAS_LUDZI };
