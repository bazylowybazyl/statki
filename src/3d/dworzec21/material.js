// DWORZEC RINGU: materiał brył (budowla, pociągi, statki) i szyb. Światło kanału, Słońce, cienie planet i walka są wspólne z przęsłami ringu
// (`swiatloPortu`, `swiatloRingu`), więc dworzec nie odcina się od sąsiedniej ściany. Własne: cień z mapy okresowej (`cien.js`), łuna lamp
// wypieczona w wierzchołkach, spoiny kamienia i marmur policzone w pikselu, mosiądz odbijający otoczenie.
//
// Egzemplarz (12 liczb, `POLA`): dw0 = x, y, z względem początku siatki i kąt; dw1 = progi poziomu blisko i daleko [m], rodzaj + 8 · warstwa
// mapy cienia (`WARSTW` — bez mapy), jasność własnych świateł; dw2 = położenie w osiach dworca (wzdłuż od środka, w poprzek, w górę) i obrót
// względem tych osi; przy warstwie `NACHYLENIE` dw2.x to kąt wzniosu [rad] (kolejka na rampie), a przy
// `WNETRZE` (nawa pod miastem) Słońca nie ma wcale i świeci równe światło sklepienia. Mapę ma tylko najbliższy dworzec: sąsiedni stoi setki kilometrów dalej i bierze cień wypieczony w wierzchołkach.
// Słownik kodów w alfie barwy: jak w `materialTarasow` (przęsła) i `materialToru`; 0,35 mają tylko statki.
import * as THREE from 'three/webgpu';
import { Discard, Fn, If, abs, attribute, clamp, cos, dFdx, dFdy, dot, float, floor, fract, int, ivec2, length, max, min, mix, normalize, positionGeometry, pow, renderGroup, screenCoordinate, select, sin, step, texture, uniform, uniformArray, varyingProperty, vec2, vec3, vec4 } from 'three/tsl';
import { cienCialUniforms, pozycjaWzglOka } from '../slonce/cienCial.js';
import { sloncePunktu, swiatloPortu } from '../swiatloKanalu.js';
import { zeZrodel } from '../swiatloZrodel.js';
import { swiatloRingu } from '../ringStocznia/swiatloRingu.js';
import { planetaWOdbiciu, swiatloPlanety } from '../tor21/materialToru.js';
import { RODZAJE_SZKLA } from '../szklo/rodzaje.js';
import { szkloTSL, ustawMieszanieSzkla } from '../szklo/szkloTSL.js';
import { MAPA } from './cien.js';

export const POLA = 12, RODZAJ = Object.freeze({ budowla: 0, pociag: 1, statek: 2 }), WARSTW = 2, NACHYLENIE = WARSTW + 1, WNETRZE = WARSTW + 2;
/** Barwa łuny lamp i oświetlonych wnętrz na kamieniu. */
export const LUNA = [1, .77, .50];
/** Szerokość pasa progu poziomu (ułamek odległości): w nim piksele dzielą się między dwie postacie. */
export const PAS = .015;

/** Gładki próg także dla odwróconych krawędzi: `smoothstep` WGSL z dolną stałą większą od górnej to błąd budowy shadera. */
export const smoothstep = (a, b, x) => { const t = clamp(float(x).sub(a).div(float(b).sub(a)), 0, 1); return t.mul(t).mul(float(3).sub(t.mul(2))); };
export const wspolny = (v, n) => uniform(v).setName(n).setGroup(renderGroup);
const ciemnoNa = (u) => { u.array[WNETRZE * 3 + 2].w = -1; return u; };
export function uniformyDworca() {
  const w = (n, nazwa) => uniformArray(Array.from({ length: n }, () => new THREE.Vector4())).setName(nazwa);
  return { cien: ciemnoNa(w((WARSTW + 3) * 3, 'dwCien')), jestCien: wspolny(0, 'dwJestCien'), krzywizna: wspolny(1 / 6e6, 'dwKrzywizna'), noc: wspolny(1, 'dwLampy'), piksel: wspolny(.0009, 'dwPiksel'), czas: wspolny(0, 'dwCzas') };
}
/** Baza mapy cienia warstwy `nr` do uniformów: kolumna i skok głębi na okres, wiersz, kierunek ku Słońcu. */
export function wpiszBaze(U, nr, B) {
  const t = U.cien.array, z = B.znak; t[nr * 3].set(B.a[0] * B.sx * z, B.a[1] * B.sx * z, B.a[2] * B.sx * z, B.skokGlebi * z); t[nr * 3 + 1].set(0, B.b[1] * B.sy, B.b[2] * B.sy, -B.y0 * B.sy); t[nr * 3 + 2].set(B.L[0], B.L[1], B.L[2], 1);
}

/** Słońce w punkcie `m` (osie dworca) przesuniętym wzdłuż normalnej `n`: 0 cień … 1. Dziewięć próbek z gładkimi wagami: przy molu komórka mapy ma
 *  w poprzek ok. 5 m i przy czterech próbkach brzeg cienia szedł w schodki. */
export function slonceZMapy(U, mapa) {
  const t = texture(mapa);
  return (nr, m, n) => {
    const k = int(nr.add(.5)).mul(3).toVar(), A = U.cien.element(k).toVar(), B = U.cien.element(k.add(1)).toVar(), L = U.cien.element(k.add(2)).toVar(), S = step(-.5, L.w).toVar();
    If(L.w.greaterThan(.5).and(U.jestCien.greaterThan(.5)), () => {
      const P = m.add(n.mul(3.2)).toVar(), q = vec2(dot(P, A.xyz), dot(P, B.xyz).add(B.w)).toVar(), i = floor(q).toVar(), f = q.sub(i).toVar(), g = f.oneMinus().toVar(), wagi = [g.mul(g).mul(.5).toVar(), f.mul(g).add(.5).toVar(), f.mul(f).mul(.5).toVar()], d = dot(P, L.xyz).toVar();
      const pr = (dx, dy) => { const u = i.x.add(dx), okr = floor(u.div(MAPA.nx)); return clamp(d.sub(okr.mul(A.w)).sub(t.load(ivec2(u.sub(okr.mul(MAPA.nx)), clamp(i.y.add(dy), 0, MAPA.ny - 1))).depth(int(min(nr, WARSTW - 1).add(.5))).r).add(6.5).div(5), 0, 1); };
      If(i.y.greaterThan(0).and(i.y.lessThan(MAPA.ny - 2)), () => { S.assign([0, 1, 2].map((y) => [0, 1, 2].map((x) => pr(x - 1, y - 1).mul(wagi[x].x)).reduce((a, b) => a.add(b)).mul(wagi[y].y)).reduce((a, b) => a.add(b))); });
    });
    return S;
  };
}

const rowne = (a, b, d) => step(abs(a.sub(b)), d);
const los2 = (p) => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453));
const szum = (p) => { const i = floor(p), f = fract(p), u = f.mul(f).mul(float(3).sub(f.mul(2))); return mix(mix(los2(i), los2(i.add(vec2(1, 0))), u.x), mix(los2(i.add(vec2(0, 1))), los2(i.add(vec2(1, 1))), u.x), u.y); };

/** Wierzchołek egzemplarza: → { poz (grupa), N (scena), m (osie dworca) }. */
export function ustawEgzemplarz(U, q0, n0, t0, t2, wznios = null) {
  let q = q0, n = n0; if (wznios) { const c = cos(wznios).toVar(), s = sin(wznios).toVar(); q = vec3(q0.x.mul(c).sub(q0.z.mul(s)), q0.y, q0.x.mul(s).add(q0.z.mul(c))).toVar(); n = vec3(n0.x.mul(c).sub(n0.z.mul(s)), n0.y, n0.x.mul(s).add(n0.z.mul(c))).toVar(); }
  const c = cos(t0.w), s = sin(t0.w), cl = cos(t2.w), sl = sin(t2.w), p = vec3(q.x.mul(q.y.mul(cl).mul(U.krzywizna).add(1)), q.yz).toVar();      // dalej od osi ringu łuk jest dłuższy: moduły stykają się bez szpar
  return { poz: vec3(p.x.mul(c).sub(p.y.mul(s)), p.x.mul(s).add(p.y.mul(c)), p.z).add(t0.xyz), N: vec3(n.x.mul(c).sub(n.y.mul(s)), n.x.mul(s).add(n.y.mul(c)), n.z),
    m: vec3(p.x.mul(cl).sub(p.y.mul(sl)).add(t2.x), p.x.mul(sl).add(p.y.mul(cl)).add(t2.y), p.z.add(t2.z)), nl: vec3(n.x.mul(cl).sub(n.y.mul(sl)), n.x.mul(sl).add(n.y.mul(cl)), n.z) };
}

/** Szum piksela dzieli pas progu między dwa poziomy (wzór `maskaLod` domów miasta). */
export function maskaPoziomu(odl, blisko, daleko) {
  const n = fract(fract(dot(screenCoordinate.xy, vec2(.06711056, .00583715))).mul(52.9829189));
  const od = select(blisko.greaterThan(0), smoothstep(blisko.mul(1 - PAS), blisko.mul(1 + PAS), odl), float(1)), po = smoothstep(daleko.mul(1 - PAS), daleko.mul(1 + PAS), odl);
  Discard(n.greaterThanEqual(od).or(n.lessThan(po)));
}

/** `maska` — odrzucanie pikseli w pasie progu (osobny materiał, bo zapisuje głębię dopiero po cieniowaniu). */
export function materialDworca({ U, slonce, mapaCienia, maska = false, dal = false, nazwa }) {
  const mat = new THREE.MeshBasicNodeMaterial(), wspolne = swiatloRingu(), sl = slonceZMapy(U, mapaCienia); mat.name = nazwa;
  const vP = varyingProperty('vec3', 'vDwP'), vM = varyingProperty('vec3', 'vDwM'), vN = varyingProperty('vec4', 'vDwN'), vNl = varyingProperty('vec3', 'vDwNl'), vNs = varyingProperty('vec3', 'vDwNs'), vK = varyingProperty('vec4', 'vDwK'), vI = varyingProperty('vec4', 'vDwI'), vW = varyingProperty('vec3', 'vDwW'), vC = varyingProperty('float', 'vDwC');
  mat.positionNode = Fn(() => {
    const t0 = attribute('dw0', 'vec4'), t1 = attribute('dw1', 'vec4'), t2 = attribute('dw2', 'vec4'), n4 = attribute('norm4', 'vec4'), W = ustawEgzemplarz(U, positionGeometry, n4.xyz, t0, t2, dal ? null : t2.x.mul(step(NACHYLENIE * 8 - .5, t1.z)).mul(step(t1.z, WNETRZE * 8 - .5)).toVar()); if (dal) vC.assign(attribute('slon', 'float'));
    { const w = W.poz.sub(U.oko).toVar(), c = cos(t0.w), s = sin(t0.w); vW.assign(vec3(w.x.mul(c).add(w.y.mul(s)), w.y.mul(c).sub(w.x.mul(s)), w.z)); }      // od oka do punktu w osiach modułu
    vP.assign(positionGeometry); vN.assign(vec4(n4.xyz, max(n4.w, 0).mul(4))); vNl.assign(W.nl); vNs.assign(W.N); vM.assign(W.m); vK.assign(attribute('kolor', 'vec4')); vI.assign(t1); return W.poz;
  })();
  mat.colorNode = Fn(() => {
    const P = pozycjaWzglOka().toVar(), odl = length(P).toVar(); if (maska) maskaPoziomu(odl, vI.x, vI.y);
    const p = vP, k = vK.toVar(), kod = k.a, n = normalize(vN.xyz).toVar(), N = normalize(vNs).toVar(), V = P.div(odl).negate().toVar(), L = vec3(slonce).toVar(), nrDw = floor(vI.z.div(8).add(.01)).toVar(), rodzaj = vI.z.sub(nrDw.mul(8)).toVar();
    const dx = vec3(0).toVar(), dy = vec3(0).toVar(); dx.assign(dFdx(p)); dy.assign(dFdy(p));      // pochodne przed gałęziami (pułapka 29)
    const px = max(max(length(dx), length(dy)), .004).toVar(), nv = clamp(abs(dot(N, V)), 0, 1).toVar(), F5 = pow(nv.oneMinus(), 5).toVar(), R = N.mul(dot(N, V).mul(2)).sub(V).toVar();
    const budowla = step(rodzaj, .5).toVar(), a = abs(n), poziomo = step(max(a.x, a.y), a.z).toVar(), uv = mix(mix(p.xz, p.yz, step(a.y, a.x)), p.xy, poziomo).toVar();
    const barwa = k.rgb.toVar(), marmur = rowne(kod, .06, .02).mul(budowla).toVar(), mosiadz = rowne(kod, .17, .03).toVar(), kamien = step(kod, .02).mul(budowla).toVar(), szklo = rowne(kod, .47, .03).toVar(), okna = rowne(kod, .35, .03).toVar(), witraz = rowne(kod, .41, .02).toVar();
    // ── Faktura: bloki kamienia, płyty marmuru; drobiazg znika, zanim zejdzie poniżej piksela ──
    const linia = (q, okres, szer) => smoothstep(px.add(szer), px.mul(.2), float(.5).sub(abs(fract(q).sub(.5))).mul(okres)).mul(min(float(szer * 1.6).div(px), 1));
    If(kamien.greaterThan(.5), () => {
      const rz = uv.y.div(4.2).toVar(), kol = uv.x.div(8.4).add(floor(rz).mul(.5)).toVar(), ton = los2(vec2(floor(kol), floor(rz))), bl = max(linia(kol, 8.4, .06), linia(rz, 4.2, .06)), widac = smoothstep(4.5, 1.2, px);
      const plamy = szum(uv.div(37)).mul(.10).add(szum(uv.div(9)).mul(.05)).add(.925), zacieki = mix(float(1), szum(vec2(uv.x.div(5.5), uv.y.div(70))).mul(.10).add(.95), poziomo.oneMinus());
      barwa.mulAssign(mix(float(1), ton.mul(.09).add(.955), widac).mul(bl.mul(-.28).add(1)).mul(plamy).mul(zacieki));
    });
    If(marmur.greaterThan(.5), () => {
      const kr = uv.div(3.6).toVar(), pole = floor(kr), sz = mod2(pole.x.add(pole.y)), widac = smoothstep(2.2, .6, px), zyly = smoothstep(.46, .5, szum(uv.div(2.3).add(szum(uv.div(.9)).mul(1.7)))).mul(smoothstep(.56, .5, szum(uv.div(2.3).add(szum(uv.div(.9)).mul(1.7)))));
      barwa.mulAssign(mix(float(1), sz.mul(.10).add(los2(pole).mul(.07)).add(.91).mul(zyly.mul(-.06).add(1)), widac).mul(max(linia(kr.x, 3.6, .035), linia(kr.y, 3.6, .035)).mul(-.4).add(1)).mul(szum(uv.div(60)).mul(.12).add(.94)));
    });
    // ── Światło ──
    const nl = max(dot(N, L), 0).toVar(), cien = float(1).toVar(); If(nl.greaterThan(0).and(rodzaj.lessThan(1.5)), () => { cien.assign(dal ? vC : sl(nrDw, vM, normalize(vNl))); });
    // Własna mapa cienia, a z kaskad ringu okolica i cień okrętów. Światło planety jest już w pośrednim, więc dawny człon zostaje przy „dawne”.
    const punkt = sloncePunktu(N, { wlasny: true }), wyp = N.z.mul(.37).add(.48), Es = vec3(swiatloPortu(N, L, .86, wyp, true, { wlasny: cien, punkt })).toVar(), luna = vec3(...LUNA).mul(vN.w).mul(U.noc).mul(1.55).toVar(), E = Es.add(luna).add(zeZrodel(swiatloPlanety(P, N).mul(.6).add(.019), 0)).toVar(); E.assign(mix(E, vec3(.40, .385, .36).mul(N.z.mul(.30).add(.72)).add(luna), step(WNETRZE - .5, nrDw)));
    E.addAssign(wspolne.walka(N, P));
    const H = normalize(V.add(L)), nh = max(dot(N, H), 0).toVar(), blask = nl.mul(cien).mul(dot(Es, vec3(.3333))).toVar();
    const otocz = planetaWOdbiciu(P, R, float(.25)).add(vec3(.012, .017, .028).mul(R.z.mul(.5).add(1)).mul(punkt.niebo)).add(luna.mul(.55)).add(E.mul(.12)).toVar();      // co widać w połysku: planeta, niebo i oświetlone sąsiedztwo
    const gladkie = max(marmur.mul(.55), max(szklo, step(.5, rodzaj).mul(.8))).toVar();
    const kolor = barwa.mul(E).mul(mix(float(1), .36, mosiadz)).add(otocz.mul(F5.mul(.9).add(.035)).mul(gladkie.add(.12))).add(blask.mul(pow(nh, mix(float(24), 160, gladkie))).mul(mix(float(.10), .7, gladkie))).toVar();
    kolor.addAssign(otocz.mul(.9).add(E.mul(smoothstep(-.5, .85, R.z).mul(.72).add(.20))).mul(k.rgb).mul(mosiadz).mul(1.2).add(k.rgb.mul(blask).mul(pow(nh, 18)).mul(mosiadz).mul(1.5)));
    If(szklo.greaterThan(.5), () => { kolor.assign(mix(k.rgb.mul(E.mul(.6).add(punkt.niebo.mul(.05))), vec3(.10, .062, .028), .35).add(otocz.mul(F5.mul(.8).add(.10))).add(blask.mul(pow(nh, 190)).mul(1.3))); });
    // Okno arkady z daleka: za szkłem widać salę. Promień oka trafia w posadzkę z ludźmi albo w tylną ścianę z witrynami i galerią, a w połowie
    // głębi wisi koło światła, to samo co w pełnym modelu. Dół okna wynika z kondygnacji.
    If(witraz.greaterThan(.5), () => {
      const z = p.z, molo = step(2380, p.y).toVar(), dol = select(z.lessThan(-1810), float(-2227), select(z.lessThan(-1380), float(-1797), select(z.lessThan(-980), float(-1367), mix(float(-1e5), float(-842), molo)))).toVar(), sala = step(-9e4, dol).toVar(), skok = mix(float(236.495), 118.2475, molo).toVar();      // posadzka peronu, rozstaw łuków
      const w = normalize(vW).toVar(), wzdl = vec3(n.y.abs(), n.x.abs(), 0).toVar(), h0 = z.sub(dol).toVar(), dn = max(dot(w, n).negate(), .06).toVar(), du = dot(w, wzdl).toVar(), u0 = dot(p, wzdl).toVar(), G = select(z.lessThan(-1380), float(195), float(90)).toVar();
      const tP = h0.div(max(w.z.negate(), 1e-3)).toVar(), tT = G.div(dn).toVar(), tt = min(tP, tT).toVar(), posadzka = step(tP, tT).toVar(), u = u0.add(du.mul(tt)).toVar(), gl = dn.mul(tt).toVar(), h = h0.add(w.z.mul(tt)).toVar(), pt = px.mul(1.6).add(tt.mul(.0008)).toVar();
      const pas = (a, b) => smoothstep(float(a).sub(pt), float(a).add(pt), h).mul(smoothstep(float(b).add(pt), float(b).sub(pt), h)), kom = floor(vec2(u.div(7), gl.div(7))).toVar(), srod = fract(vec2(u.div(7), gl.div(7))).sub(.5).toVar(), oz = floor(u0.div(skok)).toVar(), l = los2(vec2(oz, floor(dol.div(430)))).toVar();
      const ludzie = smoothstep(.30, .12, length(srod)).mul(step(.42, los2(kom.add(.5)))).mul(smoothstep(9, 3, pt)).toVar();
      const podloga = vec3(.62, .46, .30).mul(szum(vec2(u.div(46), gl.div(38))).mul(.7).add(.55)).mul(ludzie.mul(-.62).add(1)), sciana = vec3(.23, .155, .085).add(vec3(1, .60, .28).mul(pas(0, 11).mul(.95).add(pas(58, 68).mul(.8)))).add(vec3(1, .72, .42).mul(pas(15, 17).add(pas(73, 75)).mul(.7))).mul(mix(float(1), step(.10, fract(u.div(29.56))), .35).mul(smoothstep(210, 60, h).mul(.5).add(.5)));
      const c = oz.add(.5).mul(skok).sub(u0).toVar(), tk = G.mul(.53).div(dn).toVar(), sk = vec2(du.mul(tk).sub(c), h0.add(w.z.mul(tk)).sub(131)).toVar(), kolo = length(vec2(sk.x, sk.y.div(max(w.z.abs(), .16)))).toVar(), lampa = smoothstep(float(4).add(pt), 1, abs(kolo.sub(17))).mul(step(tk, tt)).toVar(), blask2 = float(60).div(dot(sk, sk).add(900));
      const wnetrze = mix(sciana, podloga, posadzka).mul(l.mul(.34).add(.72)).add(vec3(1, .66, .34).mul(lampa.mul(1.15).add(blask2.mul(1.6)))).toVar(), dawne = vec3(1, .60, .28).mul(l.mul(.40).add(.72)).mul(.30);
      kolor.assign(mix(dawne, wnetrze, sala).mul(vI.w).mul(1.12).add(k.rgb.mul(E).mul(.12)).add(otocz.mul(F5.mul(.8).add(.10))));
    });
    If(okna.greaterThan(.5), () => { const kom = floor(vec2(uv.x.div(5.2), uv.y.div(3.6))), l = los2(kom), wid = smoothstep(3, 1, px); kolor.assign(vec3(.020, .030, .038).mul(E.add(punkt.niebo.mul(.2))).add(vec3(1, .60, .28).mul(mix(float(.16), step(.62, l).mul(.62), wid))).add(otocz.mul(F5.mul(.8).add(.05)))); });
    If(kod.greaterThan(.55), () => {
      const moc = mix(float(.64), 1.89, step(.77, kod)).add(step(.98, kod).mul(1.05)).mul(vI.w); kolor.assign(k.rgb.mul(moc).mul(mix(float(1), nv.mul(.55).add(.70), rowne(kod, .81, .01))));      // klosz ma jaśniejszy środek niż brzeg
      // wnętrza witryn nie są równą plamą: ciemniejsze słupki i światło gęstniejące ku sufitowi, dopóki to widać
      If(rowne(kod, .61, .03).mul(budowla).greaterThan(.5), () => { const u = uv.x.div(3.1), l = los2(vec2(floor(u), floor(uv.y.div(7)))), w = smoothstep(1.6, .4, px); kolor.mulAssign(mix(float(.92), l.mul(.55).add(.62).mul(smoothstep(.02, .10, float(.5).sub(abs(fract(u).sub(.5)))).mul(.5).add(.5)), w)); });
    });
    return vec4(max(kolor, vec3(0)), 1);
  })();
  mat.map = mat.alphaMap = null; return mat;
}
const mod2 = (v) => v.sub(floor(v.div(2)).mul(2));

/** Szyby dworca: przepis gry (`szkloTSL`), rodzaj z kodu barwy (0,471 szyba, 0,474 galeria), zanik na końcu zasięgu. */
export function materialSzybDworca({ U, slonce, mapaCienia }) {
  const mat = ustawMieszanieSzkla(new THREE.MeshBasicNodeMaterial()), sl = slonceZMapy(U, mapaCienia); mat.name = 'Dworzec / szyby';
  const vN = varyingProperty('vec3', 'vDwSzN'), vM = varyingProperty('vec3', 'vDwSzM'), vL = varyingProperty('vec3', 'vDwSzL'), vI = varyingProperty('vec4', 'vDwSzI');
  mat.positionNode = Fn(() => {
    const t0 = attribute('dw0', 'vec4'), t1 = attribute('dw1', 'vec4'), t2 = attribute('dw2', 'vec4'), n = attribute('norm4', 'vec4').xyz, W = ustawEgzemplarz(U, positionGeometry, n, t0, t2), nr = floor(positionGeometry.x.div(39.4)).add(floor(positionGeometry.y.div(31)).mul(7)), kat = sin(nr.mul(12.99)).mul(.010);
    vN.assign(W.N.add(vec3(kat, kat.negate(), cos(nr.mul(7.7)).mul(.010)))); vL.assign(W.nl); vM.assign(W.m); vI.assign(vec4(attribute('kolor', 'vec4').w, t1.y, floor(t1.z.div(8).add(.01)), 0)); return W.poz;
  })();
  mat.fragmentNode = Fn(() => {
    const P = pozycjaWzglOka().toVar(), odl = length(P).toVar(), g = step(.4725, vI.x).toVar(), A = RODZAJE_SZKLA.szyba, B = RODZAJE_SZKLA.galeria, z = (q) => (Array.isArray(A[q]) ? mix(vec3(...A[q]), vec3(...B[q]), g) : mix(float(A[q]), B[q], g));
    const S = sl(vI.z, vM, normalize(vL)).toVar();
    return szkloTSL({ N: normalize(vN), P, L: vec3(slonce), odcien: z('odcien'), przydymienie: z('przydymienie'), sila: z('sila').mul(1.55), sufit: z('sufit').mul(1.35), chropowatosc: z('chropowatosc'), slonecznosc: S }).add(vec4(vec3(...LUNA).mul(U.noc).mul(.035), .02)).mul(smoothstep(vI.y, vI.y.mul(.8), odl));      // od spodu tafla łapie ciepłe światło hali
  })();
  return mat;
}
export { cienCialUniforms };
