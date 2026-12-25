// MATERIAŁY WIEŻ RINGU: bryły i linie światła. Wierzchołki biorą się z jednej puli wszystkich modeli (`../lewa21/pula.js`), miejsce części z bufora stałego
// (`czesci.js`), a kąty kul z bufora zapisywanego raz na krok gry: shader miesza początek i koniec kroku po `U.alfa`, więc kula obraca się płynnie przy każdej
// liczbie klatek, a procesor nie rusza brył.
//
// ŚWIATŁO jest wspólne z ringiem (`swiatloPortu`, `swiatloRingu`, światło planety, zaćmienie przez planety), a własne są:
//   cień Słońca   liczony z kształtu wieży: trzon, korony, kule i mur ringu to walce i kule, więc cień kuli jedzie po koronie razem z klinem, bez map i rysunków;
//                 brzeg mięknie z odległością od tego, co zasłania
//   lampy korony  rząd lampek w kołnierzu świeci od spodu na kulę, która się nad nim obraca (wypiek kuli ich nie zna)
//   żar szczeliny barwa i siła z bufora kul: śpiąca ledwie się tli, patrolująca świeci, na celu płonie
// Kody powierzchni jak w `../lewa21/material.js`, a .11 to pancerz części obrotowych. Łuna z wypieku na klinie pochodzi od szczeliny, więc jest niebieska i słabnie
// razem z nią, na reszcie kuli i na baszcie od ciepłych lamp.
import * as THREE from 'three/webgpu';
import { Discard, Fn, If, abs, acos, atan, attribute, clamp, cos, dFdx, dFdy, dot, exp, float, floor, fract, length, max, min, mix, modelViewMatrix, normalize, pow, renderGroup, screenCoordinate, select, sin, sqrt, step, storage, texture, uint, uniform, uniformArray, varyingProperty, vec2, vec3, vec4, vertexIndex } from 'three/tsl';
import { pozycjaWzglOka } from '../slonce/cienCial.js';
import { swiatloPortu } from '../swiatloKanalu.js';
import { swiatloRingu } from '../ringStocznia/swiatloRingu.js';
import { LAMPA_TECHNIKI, technikaTN } from '../ringStocznia/technikaTN.js';
import { planetaWOdbiciu, swiatloPlanety } from '../tor21/materialToru.js';
import { LINIA_LEWA, LUNA_LEWA, PAS } from '../lewa21/material.js';
import { co, prog } from '../lewa21/wzory.js';
import { CZESC, tabelaTypow } from './czesci.js';

/** Barwa światła szczeliny (jak wiązki Terra Novy) i jego siła względem łuny lamp. */
export const SZCZELINA = Object.freeze([.30, .62, 1]);
/** Na końcu zasięgu wieże gasną na szerszym pasie niż przy zmianie poziomu, żeby żadna nie znikała skokiem. */
export const PAS_KONCA = .07;
/** Płyty okładziny: obwód baszty dzieli się na tyle płyt, żeby płyta miała ok. tylu metrów. */
const PLYTA = Object.freeze({ dl: 47, wys: 59, drobne: 4 });

const wspolny = (v, n) => uniform(v).setName(n).setGroup(renderGroup);
const zm3 = (w) => { const v = vec3(0).toVar(); v.assign(w); return v; }, zm = (w) => { const v = float(0).toVar(); v.assign(w); return v; };
const rowne = (a, b, d) => step(abs(a.sub(b)), d);
const los2 = (p) => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453));
const szum = (p) => { const i = floor(p), f = fract(p), u = f.mul(f).mul(float(3).sub(f.mul(2))); return mix(mix(los2(i), los2(i.add(vec2(1, 0))), u.x), mix(los2(i.add(vec2(0, 1))), los2(i.add(vec2(1, 1))), u.x), u.y); };
const obrocony = (v, c, s) => vec2(v.x.mul(c).sub(v.y.mul(s)), v.x.mul(s).add(v.y.mul(c)));

/** `alfa` — ułamek kroku gry, `progi` — [bliski, średni, koniec, koniec działek] w metrach, `slonce` — tangens promienia tarczy Słońca. */
export function uniformyWiez(tgSlonca = .0032) {
  return { alfa: wspolny(1, 'wiezeAlfa'), noc: wspolny(1, 'wiezeLampy'), czas: wspolny(0, 'wiezeCzas'), piksel: wspolny(.0009, 'wiezePiksel'), progi: wspolny(new THREE.Vector4(3000, 16000, 335000, 120000), 'wiezeProgi'), tg: wspolny(tgSlonca, 'wiezeTarcza') };
}

/** Bufory puli jako węzły: `B` — `zbudujBiblioteke`, `czesci` i `katy` — StorageBufferAttribute vec4 (4 na część, 2 na kulę). */
export function buforyWiez(B, czesci, katy) {
  const s = (dane, k) => new THREE.StorageBufferAttribute(dane, k);
  return { a: s(B.a, 4), b: s(B.b, 2), idx: s(B.idx, 1), czesci, katy };
}

/**
 * Wierzchołek części, w etapie wierzchołków: → { p (metry modelu w skali), n, k (barwa i kod), luna, poz (względem siatki), N, T (w osi wieży: X w bok czoła, Y ku czołu, Z świata),
 * C (środek kuli w tych samych osiach), D (kierunek klina kuli, której cień pada na wieżę), os (cos, sin obrotu wieży), I (progi, oś od krawędzi, numer), zar, strona, R, typ, rodzaj }.
 */
export function wierzcholekWiezy(Z, U, slonce) {
  const S = (a, typ, n) => storage(a, typ, a.count).toReadOnly().setName(n), A = S(Z.a, 'vec4', 'wiezePozycje'), B = S(Z.b, 'uvec2', 'wiezeBarwy'), I = S(Z.idx, 'uint', 'wiezeIndeksy'), M = S(Z.czesci, 'vec4', 'wiezeCzesci'), K = S(Z.katy, 'vec4', 'wiezeKaty');
  return () => {
    const para = attribute('para', 'uvec2').toVar(), nr = para.y.bitAnd(uint(0xffff)).mul(uint(4)).toVar(), poziom = float(para.y.shiftRight(uint(16))).toVar(), m0 = M.element(nr).toVar(), m1 = M.element(nr.add(uint(1))).toVar(), m2 = M.element(nr.add(uint(2))).toVar(), m3 = M.element(nr.add(uint(3))).toVar();
    const v = uint(vertexIndex).toVar(), tr = v.div(uint(3)).toVar(), rog = v.sub(tr.mul(uint(3))), ile = para.x.shiftRight(uint(24)).add(uint(1)), jest = tr.lessThan(ile), od = para.x.bitAnd(uint(0xffffff));
    const w = I.element(select(jest, od.add(tr).mul(uint(3)).add(rog), od.mul(uint(3)))).toVar(), a = A.element(w).toVar(), b = B.element(w).toVar();
    const u = floor(a.w.div(2048)).toVar(), q = vec2(u, a.w.sub(u.mul(2048))).div(2047).mul(2).sub(1).toVar(), z = float(1).sub(abs(q.x)).sub(abs(q.y)).toVar(), t = max(z.negate(), 0).toVar();
    const n = normalize(vec3(q.x.sub(select(q.x.greaterThanEqual(0), t, t.negate())), q.y.sub(select(q.y.greaterThanEqual(0), t, t.negate())), z)).toVar(), p = a.xyz.mul(m1.x).toVar();
    // Kąty kuli: część ruchoma ma swój numer, baszta zna numer górnej (dolna jest następna) i bierze tę, na którą świeci Słońce.
    const ruchoma = step(-.5, m1.z).toVar(), L = vec3(slonce).toVar(), zGory = step(0, L.z).toVar(), nrK = uint(max(mix(m1.z.negate().sub(2).add(zGory.oneMinus()), m1.z, ruchoma), 0).add(.5)).mul(uint(2)).toVar(), k0 = K.element(nrK).toVar(), k1 = K.element(nrK.add(uint(1))).toVar();
    const alfa = k0.x.add(k0.y.mul(U.alfa)).toVar(), eps = k0.z.add(k0.w.mul(U.alfa)).toVar(), zn = m1.y.toVar(), kat = mix(m2.x, alfa, ruchoma).mul(zn).toVar(), pochyl = eps.mul(zn).mul(ruchoma).mul(step(.5, abs(m2.w.sub(CZESC.jarzmo)))).toVar();
    const ce = cos(pochyl).toVar(), se = sin(pochyl).toVar(), ca = cos(kat).toVar(), sa = sin(kat).toVar(), zloz = (x) => { const y1 = x.y.mul(ce).sub(x.z.mul(se)).toVar(), z1 = x.y.mul(se).add(x.z.mul(ce)); return vec3(x.x.mul(ca).add(y1.mul(sa)).mul(zn), y1.mul(ca).sub(x.x.mul(sa)), z1.mul(zn)); };
    const r = zloz(p).toVar(), nr2 = zloz(n).toVar(), c = cos(m0.w).toVar(), s = sin(m0.w).toVar(), cw = cos(m2.x).toVar(), sw = sin(m2.x).toVar();
    const szesnascie = (x) => float(x.bitAnd(uint(0xffff))).div(65535), wys = b.y.shiftRight(uint(16)).toVar(), th = m0.w.sub(m2.x), D = vec3(sin(alfa).mul(cos(eps)), cos(alfa).mul(cos(eps)), sin(eps)).toVar();
    const P = U.progi, dzialko = rowne(m2.w, CZESC.dzialko, .5), kon = mix(P.z, P.w, dzialko), od2 = select(poziom.lessThan(.5), float(0), select(poziom.lessThan(1.5), P.x.mul(m3.z), P.y.mul(m3.z))), do2 = select(poziom.lessThan(.5), P.x.mul(m3.z), select(poziom.lessThan(1.5), P.y.mul(m3.z), kon));
    return { p, n, k: vec4(szesnascie(b.x), szesnascie(b.x.shiftRight(uint(16))), szesnascie(b.y), float(wys.bitAnd(uint(255))).div(255)), luna: float(wys.shiftRight(uint(8))).div(255),
      poz: vec3(obrocony(r, c, s), r.z).add(m0.xyz), N: vec3(obrocony(nr2, c, s), nr2.z), T: vec3(obrocony(r.xy.add(m3.xy), cw, sw), r.z.add(m0.z)), C: vec3(obrocony(m3.xy, cw, sw), m0.z), D: vec3(obrocony(D.xy, cw, sw), D.z),
      os: vec2(cos(th), sin(th)), I: vec4(od2, do2, m2.y, m3.w), zar: k1.x.add(k1.y.mul(U.alfa)), strona: zn, R: m1.w, typ: m2.z, rodzaj: m2.w, poziom };
  };
}

/** Szum piksela dzieli pas progu między dwa poziomy; na końcu zasięgu pas jest szerszy. */
function maskaWiezy(odl, blisko, daleko, koniec) {
  const n = fract(fract(dot(screenCoordinate.xy, vec2(.06711056, .00583715))).mul(52.9829189)), pas = mix(float(PAS), PAS_KONCA, koniec);
  const od = select(blisko.greaterThan(0), prog(blisko.mul(1 - PAS), blisko.mul(1 + PAS), odl), float(1)), po = prog(daleko.mul(float(1).sub(pas.mul(mix(float(1), 2, koniec)))), daleko.mul(mix(pas.add(1), float(1), koniec)), odl);
  Discard(n.greaterThanEqual(od).or(n.lessThan(po)));
}

/**
 * Ile Słońca dochodzi do punktu T wieży (osie wieży), 0…1. Wieża jest symetryczna, więc przy świetle od spodu liczy się jej odbicie. `wlasna` — 1 dla kuli na koronie
 * (sama siebie nie zasłania), `klin` — 1 dla części, które znają kierunek górnej kuli, `sciana` — 1 dla kuli w ścianie, `ku` — oś od krawędzi pokładu, `tab(i)` — wiersz tabeli typu.
 */
function cienWiezy({ T, N, L, D, ku, tab, wlasna, klin, sciana, tg }) {
  const A = tab(0), B = tab(1), C = tab(2), zs = zm(B.z), odb = zm(select(L.z.lessThan(0), float(-1), float(1))), lz = zm(max(abs(L.z), .02)), V = float(1).toVar();
  const p = zm3(vec3(T.xy.add(N.xy.mul(7)), zs.add(T.z.add(N.z.mul(7)).sub(zs).mul(odb)))), l = zm3(vec3(L.xy, lz)), l2 = zm(max(dot(l.xy, l.xy), 1e-5)), tm0 = zm(dot(p.xy, l.xy).negate().div(l2));
  // Walec o promieniu r między wysokościami: najbliższe podejście promienia do osi, a rozmycie z drogi do niego.
  const walec = (r, z0, z1) => { const t0 = zm(max(z0.sub(p.z).div(lz), 0)), t1 = zm(z1.sub(p.z).div(lz)); If(t1.greaterThan(t0.add(1)), () => { const t = zm(clamp(tm0, t0, t1)), w = zm(t.mul(tg).add(5)); V.mulAssign(prog(r.sub(w), r.add(w), length(p.xy.add(l.xy.mul(t))))); }); };
  const dolnie = (z) => zs.mul(2).sub(z);
  walec(A.y.sub(14), A.w, A.z); walec(A.x.mul(.94), dolnie(A.z), A.w); walec(A.y.sub(14), dolnie(A.z), dolnie(A.w));
  // Kula: odległość środka od promienia. `ile` — wyłącza kulę dla jej własnych pikseli.
  const kula = (s, r, ile) => { const d = zm3(s.sub(p)), t = zm(dot(d, l)), w = zm(t.mul(tg).add(r.mul(.03))); V.mulAssign(mix(float(1), prog(r.sub(w), r.add(w), sqrt(max(dot(d, d).sub(t.mul(t)), 0))), step(1, t).mul(ile))); };
  const inna = zm(wlasna.oneMinus()), gora = vec3(0, 0, B.x); kula(gora, B.y.mul(.96), inna);
  kula(gora.add(vec3(D.xy, D.z.mul(odb)).mul(B.y).mul(.98)), B.y.mul(.27), klin); kula(vec3(0, C.x, zs), C.y.mul(.96), C.w.mul(sciana.oneMinus()));
  // Mur ringu za wieżą: promień idący nad ring musi przejść ponad krawędzią pokładu.
  If(l.y.lessThan(-.01).and(p.y.greaterThan(ku.negate().add(20))), () => { const t = zm(p.y.add(ku).div(l.y.negate())), w = zm(t.mul(tg).add(6)); V.mulAssign(prog(w.negate(), w, p.z.add(t.mul(lz)).sub(-842))); });
  return V;
}

/** Pomost sterowni za oknami korony [m]: wysokość kondygnacji, głębokość sali, odstęp słupków, a dalej średnia barwa z daleka. */
const POMOST = Object.freeze({ pietro: 34, glebia: 46, slupek: 23.5, sciana: 23.5, srednia: [.215, .150, .085] });
/**
 * Okna sterowni: sala na trzy kondygnacje w głąb korony, więc przy locie obok wnętrze przesuwa się za słupkami. `u`, `z` — miejsce na szybie wzdłuż obwodu i w górę (środkowa kondygnacja w połowie korony),
 * `v` — kierunek ku oku (wzdłuż szyby, od niej, w górę). Rzędy lamp pod sufitem, na ścianie ekrany i ciepła okładzina, bliżej szyby pulpity.
 */
function oknaPomostu(u, z, v, E, wOdbiciu, F5, px) {
  const H = POMOST.pietro, D = POMOST.glebia, y = zm(z.div(H)), pietro = zm(floor(y)), fy = zm(fract(y).mul(H)), vy = zm(max(v.y, .14)), sx = zm(v.x.div(vy)), sz = zm(v.z.div(vy)), sufit = H - 4;
  const doPodlogi = select(sz.greaterThan(0), fy.div(max(sz, 1e-3)), max(float(sufit).sub(fy), 0).div(max(sz.negate(), 1e-3))), g = zm(min(doPodlogi, D)), X = zm(u.sub(sx.mul(g))), Y = zm(fy.sub(sz.mul(g))), naScianie = step(D - .01, g), naSuficie = naScianie.oneMinus().mul(step(sz, 0));
  const pole = zm(X.div(POMOST.sciana)), nr = floor(pole), fx = zm(fract(pole)), los = zm(los2(vec2(nr, pietro.mul(7).add(3)))), swiatloSali = zm(los2(vec2(floor(nr.div(4)), pietro)).mul(.45).add(.62));
  const ekran = step(.60, los).mul(prog(.10, .13, fx)).mul(prog(.90, .87, fx)).mul(prog(8, 9, Y)).mul(prog(24, 23, Y)), paski = co(Y.add(los.mul(3)), 2.6, 1.1, px).mul(.55).add(.45), okladzina = vec3(1, .62, .32).mul(prog(0, float(H), Y).mul(.22).add(.045)).mul(co(X, POMOST.sciana, 1.4, px).mul(-.7).add(1));
  const sciana = mix(okladzina, mix(vec3(.045, .30, .40), vec3(.80, .42, .14), step(.84, los)).mul(paski).mul(.60), ekran), lampy = co(X, 15.6, 2.8, px).mul(prog(3, 5, g)).mul(prog(D, D - 3, g)), strop = vec3(1, .74, .45).mul(lampy.mul(1.15).add(.045)), podloga = vec3(.10, .062, .036).add(vec3(1, .70, .40).mul(.07).mul(prog(0, D, g)));
  const wnetrze = zm3(mix(mix(podloga, strop, naSuficie), sciana, naScianie).mul(swiatloSali));
  // Pulpity stoją 13 m za szybą: ciemny rząd z jasną krawędzią blatu.
  const X1 = zm(u.sub(sx.mul(13))), Y1 = zm(fy.sub(sz.mul(13))), rzad = step(fract(X1.div(31)), .72).mul(step(13, g)), blat = prog(9.5, 9, Y1).mul(prog(0, .5, Y1)).mul(rzad); wnetrze.assign(mix(wnetrze, vec3(.018, .022, .030).add(vec3(.12, .62, .80).mul(prog(7.6, 8.2, Y1)).mul(.42)), blat));
  const dal = zm(prog(3.5, 9, px)); wnetrze.assign(mix(wnetrze, vec3(...POMOST.srednia), dal));
  const szyba = wnetrze.mul(.92).add(vec3(.006, .012, .018)).add(E.mul(.02)).add(wOdbiciu.mul(F5.mul(.85).add(.06))), rama = max(co(u.add(.7), POMOST.slupek, 1.4, px), co(z.add(1.6), H, 3.2, px));
  return mix(szyba, E.mul(vec3(.30, .235, .13)), rama);
}

/** `maska` — odrzucanie pikseli w pasie progu (osobny materiał, bo zapisuje głębię dopiero po cieniowaniu). */
export function materialWiez({ Z, U, slonce, technika, arkusz, maska = false, nazwa }) {
  const mat = new THREE.MeshBasicNodeMaterial(), wspolne = swiatloRingu(), wierzcholek = wierzcholekWiezy(Z, U, slonce), typy = uniformArray(tabelaTypow().map((q) => new THREE.Vector4(...q))).setName('wiezeTypy'); mat.name = nazwa;
  const V4 = (n) => varyingProperty('vec4', n), vP = V4('vWiP'), vN = V4('vWiN'), vNs = V4('vWiNs'), vK = V4('vWiK'), vT = V4('vWiT'), vC = V4('vWiC'), vD = V4('vWiD'), vI = V4('vWiI'), vOs = V4('vWiOs');
  mat.positionNode = Fn(() => { const W = wierzcholek(); vP.assign(vec4(W.p, W.luna.mul(4))); vN.assign(vec4(W.n, W.zar)); vNs.assign(vec4(W.N, W.R)); vK.assign(W.k); vT.assign(vec4(W.T, W.typ)); vC.assign(vec4(W.C, W.strona)); vD.assign(vec4(W.D, W.rodzaj)); vI.assign(W.I); vOs.assign(vec4(W.os, step(1.5, W.poziom), 0)); return W.poz; })();
  mat.colorNode = Fn(() => {
    const P = pozycjaWzglOka().toVar(), odl = length(P).toVar(); if (maska) maskaWiezy(odl, vI.x, vI.y, vOs.z);
    const p = vP.xyz, k = vK.toVar(), kod = k.a, n = normalize(vN.xyz).toVar(), N = normalize(vNs.xyz).toVar(), V = P.div(odl).negate().toVar(), L = vec3(slonce).toVar(), R = vNs.w, zar = vN.w, dx = vec3(0).toVar(), dy = vec3(0).toVar(); dx.assign(dFdx(p)); dy.assign(dFdy(p));      // pochodne przed gałęziami (pułapka 29)
    const rodzaj = floor(vD.w.add(.5)).toVar(), typ = uint(vT.w.add(.5)).mul(uint(4)).toVar(), tab = (i) => typy.element(typ.add(uint(i))), jest = (r) => rowne(rodzaj, r, .5), zKlinem = zm(step(CZESC.kula - .5, rodzaj)), baszta = zm(jest(CZESC.baszta));
    const doWiezy = (v) => vec3(v.x.mul(vOs.x).add(v.y.mul(vOs.y)), v.y.mul(vOs.x).sub(v.x.mul(vOs.y)), v.z), Nt = zm3(doWiezy(N)), Lt = zm3(doWiezy(L)), Vt = zm3(doWiezy(V)), T = vT.xyz;
    const px = max(max(length(dx), length(dy)), .004).toVar(), nv = clamp(dot(N, V), 0, 1), F5 = zm(pow(nv.oneMinus(), 5)), odbicie = zm3(N.mul(dot(N, V).mul(2)).sub(V)), an = abs(n), poziomo = zm(step(max(an.x, an.y), an.z));
    const swieci = step(.55, kod).toVar(), barwa = zm3(k.rgb), mosiadz = zm(rowne(kod, .17, .03)), granat = zm(step(k.r.mul(1.5), k.b).mul(swieci.oneMinus())), kamien = zm(step(kod, .125).mul(granat.oneMinus()));

    // ── Podział okładziny: na baszcie po obwodzie, na kuli od klina ku żebrom, na reszcie wzdłuż ścian ──
    const ro = length(p.xy).toVar(), okragla = zm(baszta.mul(step(.9, dot(n.xy, p.xy).div(max(length(n.xy).mul(ro), 1e-3)))).mul(step(an.z, .6))), kat = zm(atan(p.x, p.y)), obwod = tab(0).x.mul(2 * Math.PI).toVar(), ilePlyt = floor(obwod.div(PLYTA.dl)).toVar(), uv = mix(mix(p.xz, p.yz, step(an.y, an.x)), p.xy, poziomo).toVar(), siatka = vec2(0).toVar();
    siatka.assign(uv); If(okragla.add(baszta.mul(poziomo)).greaterThan(.5), () => { siatka.assign(vec2(kat.div(2 * Math.PI).mul(ilePlyt).mul(PLYTA.dl), mix(p.z, ro, poziomo))); });
    If(rowne(rodzaj, CZESC.kula, .5).greaterThan(.5), () => { siatka.assign(vec2(atan(p.z, p.x).div(2 * Math.PI).mul(60 * PLYTA.dl), acos(clamp(p.y.div(max(length(p), 1)), -1, 1)).mul(R).mul(PLYTA.wys / PLYTA.dl))); });
    const spoina = (ile, w) => max(co(siatka.x.add(w / 2), PLYTA.dl / ile, w, px), co(siatka.y.add(w / 2), PLYTA.wys / ile, w, px));
    If(max(kamien, granat).greaterThan(.5).and(px.lessThan(60)), () => {
      // Duże spoiny kuli są w modelu, więc wzór dokłada jej tylko drobny podział i różnice między płytami.
      const pole = floor(siatka.div(vec2(PLYTA.dl, PLYTA.wys))), drobne = prog(7, 1.6, px).toVar(), smuga = szum(vec2(siatka.x.div(9), siatka.y.div(160)));
      barwa.mulAssign(spoina(1, 1.1).mul(mix(mix(float(.34), .5, granat), .12, step(CZESC.jarzmo - .5, rodzaj))).oneMinus()); barwa.mulAssign(spoina(PLYTA.drobne, .28).mul(drobne).mul(.24).oneMinus());
      barwa.mulAssign(mix(float(1), los2(pole.add(vI.w)).mul(.085).add(.957).mul(smuga.mul(.07).add(.965)), prog(24, 6, px)));
    });
    barwa.mulAssign(mix(float(1), texture(arkusz, vec2(0)).sample(uv.mul(1 / 58)).x.mul(.46).add(.68), granat.mul(prog(1.8, .35, px))));

    // Ściana techniczna i sterownia: po obwodzie baszty ściana rozwija się na płasko, więc okna i płyty biegną wokół bez rozciągania. Promień jest stały (korona):
    // odległość piksela od osi faluje na ścianach wielokąta i słupki okien gięłyby się razem z nią.
    const st = vec2(cos(kat), sin(kat).negate()).toVar(), rad = vec2(sin(kat), cos(kat)).toVar(), plasko = (v) => vec3(dot(v.xy, st), dot(v.xy, rad), v.z), pR = zm3(mix(p, vec3(kat.mul(tab(0).y), 0, p.z), okragla)), nR = zm3(mix(n, vec3(0, 1, 0), okragla)), dxR = zm3(mix(dx, plasko(dx), okragla)), dyR = zm3(mix(dy, plasko(dy), okragla)), vR = zm3(mix(Vt, plasko(Vt), okragla));
    const okladzina = vec4(1, 1, 1, 0).toVar(); If(rowne(kod, .41, .012).greaterThan(.5), () => { okladzina.assign(technikaTN(pR, nR, vI.w, technika, dxR, dyR)); }); barwa.mulAssign(okladzina.rgb);

    // ── Zasłonięcie nieba przez kulę i koronę ──
    const zs = tab(1).z, pion = select(T.z.lessThan(zs), float(-1), float(1)).toVar(), doKuli = vec3(T.xy.negate(), zs.add(tab(1).x.sub(zs).mul(pion)).sub(T.z)).toVar(), dk = max(length(doKuli), 1).toVar(), ao = zm(float(1));
    ao.mulAssign(max(dot(Nt, doKuli), 0).div(dk).mul(tab(1).y.div(dk).pow(2)).mul(.85).mul(baszta).oneMinus());
    const q = zm3(vec3(T.xy.sub(vC.xy), T.z.sub(vC.z).mul(vC.w))), Nk = zm3(vec3(Nt.xy, Nt.z.mul(vC.w))), naKoronie = zm(step(length(vC.xy), 1).mul(baszta.oneMinus()).mul(step(CZESC.jarzmo - .5, rodzaj))), nad = tab(1).x.sub(tab(0).z);
    ao.mulAssign(Nk.z.mul(-.5).add(.5).mul(exp(max(q.z.add(nad), 0).div(R.mul(-.55)))).mul(.7).mul(naKoronie).oneMinus());

    // ── Światło ──
    const nl = zm(max(dot(N, L), 0)), S = zm(float(1)); If(nl.greaterThan(0), () => { S.assign(cienWiezy({ T, N: Nt, L: Lt, D: vD.xyz, ku: vI.z, tab, wlasna: naKoronie, klin: step(rodzaj, CZESC.konsola + .5), sciana: zKlinem.mul(naKoronie.oneMinus()).mul(jest(CZESC.kula)), tg: U.tg })); });
    const Es = zm3(swiatloPortu(N, L, S.mul(.86), N.z.mul(.37).add(.48).mul(ao), false)), lunaBarwa = zm3(mix(vec3(...LUNA_LEWA).mul(U.noc), vec3(...SZCZELINA).mul(zar), zKlinem.mul(prog(.6, .7, p.y.div(R))))), luna = zm3(lunaBarwa.mul(vP.w).mul(1.55));
    // Oświetlony kamień korony i trzonu odbija się w częściach obrotowych, mocniej od strony baszty: bez tego kule były szare przy ciepłych basztach, a w nocy znikały.
    luna.addAssign(vec3(...LUNA_LEWA).mul(U.noc).mul(Nk.z.mul(-.055).add(.105)).mul(ao).mul(step(CZESC.jarzmo - .5, rodzaj)));
    // Lampki w kołnierzu korony: pierścień 1,1 R tuż nad podłogą, najbliższy punkt pierścienia świeci najmocniej.
    If(naKoronie.greaterThan(.5), () => { const h = max(length(q.xy), 1).toVar(), d = vec3(q.xy.mul(R.mul(1.1).div(h).sub(1)), nad.negate().add(R.mul(.07)).sub(q.z)).toVar(), d2 = max(dot(d, d), 1).toVar(); luna.addAssign(vec3(...LUNA_LEWA).mul(U.noc).mul(max(dot(Nk, d), 0).div(sqrt(d2))).mul(R.mul(R).div(d2.add(R.mul(R).mul(.03)))).mul(.05)); });
    const E = zm3(Es.add(luna).add(swiatloPlanety(P, N).mul(.6).mul(ao)).add(ao.mul(.021)).add(wspolne.walka(N, P)));
    const H = normalize(V.add(L)), nh = zm(max(dot(N, H), 0)), blask = zm(nl.mul(S).mul(dot(Es, vec3(.3333)))), otocz = zm3(planetaWOdbiciu(P, odbicie, float(.25)).add(vec3(.012, .017, .028).mul(odbicie.z.mul(.5).add(1))).mul(ao).add(luna.mul(.55)).add(E.mul(.12))), gladkie = zm(max(kamien.mul(.42), granat.mul(.62)));
    const kolor = zm3(barwa.mul(E).mul(mix(float(1), .36, mosiadz)).add(vec3(...LAMPA_TECHNIKI).mul(okladzina.a)).add(otocz.mul(F5.mul(.9).add(.035)).mul(gladkie.add(.12))).add(blask.mul(pow(nh, mix(float(24), 150, gladkie))).mul(mix(float(.10), .62, gladkie))));
    kolor.addAssign(otocz.mul(.9).add(E.mul(prog(-.5, .85, odbicie.z).mul(.72).add(.20))).mul(k.rgb).mul(mosiadz).mul(1.2).add(k.rgb.mul(blask).mul(pow(nh, 18)).mul(mosiadz).mul(1.5)));
    If(rowne(kod, .47, .012).greaterThan(.5), () => { kolor.assign(k.rgb.mul(E.mul(.6).add(.05)).add(otocz.mul(F5.mul(.8).add(.10))).add(blask.mul(pow(nh, 190)).mul(1.3))); });
    If(rowne(kod, .26, .012).greaterThan(.5), () => { kolor.assign(oknaPomostu(pR.x, T.z.sub(zs.add(tab(0).z.add(tab(0).w).mul(.5).sub(zs).mul(pion))).add(POMOST.pietro / 2), vR, E, otocz, F5, px)); });
    // Świeci: lampy mają stałą moc, a szczelina kuli żarzy się tyle, ile niesie bufor. Po wysokiej szczelinie płynie słaba fala, więc nie wygląda jak zwykła świetlówka.
    If(swieci.greaterThan(.5), () => {
      const moc = mix(float(.64), 1.89, step(.77, kod)).add(step(.98, kod).mul(1.05)), szczelina = zKlinem.mul(step(k.r, k.b)), fala = sin(p.z.div(R).mul(11).sub(U.czas.mul(2.6)).add(vI.w.mul(1.7))).mul(.10).add(1);
      kolor.assign(k.rgb.mul(moc).mul(mix(U.noc, zar.mul(fala).mul(1.5), szczelina)));
    });
    return vec4(max(kolor, vec3(0)), 1);
  })();
  mat.map = mat.alphaMap = null; return mat;
}

/** Pasy światła wokół baszt i listwy lampek: pas węższy od piksela rozszerza się do piksela, a jego jasność spada o tyle samo, więc wieżę widać z orbity bez migotania. */
export function materialLiniiWiez({ Z, U, slonce, nazwa }) {
  const mat = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }), wierzcholek = wierzcholekWiezy(Z, U, slonce), vK = varyingProperty('vec4', 'vWiLiK'), vI = varyingProperty('vec4', 'vWiLiI'); mat.name = nazwa; mat.map = mat.alphaMap = null; mat.polygonOffset = true; mat.polygonOffsetFactor = -2; mat.polygonOffsetUnits = -8;
  mat.positionNode = Fn(() => {
    const W = wierzcholek(), poz = W.poz.toVar(), odl = float(0).toVar(); odl.assign(length(modelViewMatrix.mul(vec4(poz, 1)).xyz)); const pol = max(W.luna.mul(8), .02).toVar(), k = float(1).toVar(); k.assign(min(max(odl.mul(U.piksel).mul(LINIA_LEWA.px / 2).div(pol), 1), LINIA_LEWA.najwiecej));
    const szczelina = step(CZESC.kula - .5, W.rodzaj).mul(step(W.k.r, W.k.b)); vK.assign(vec4(W.k.rgb.mul(mix(U.noc, W.zar.mul(1.5), szczelina)).div(k), W.k.a)); vI.assign(vec4(W.I.xy, step(1.5, W.poziom), 0)); return poz.add(W.N.mul(pol.mul(k.sub(1))));
  })();
  mat.colorNode = Fn(() => { maskaWiezy(length(pozycjaWzglOka()).toVar(), vI.x, vI.y, vI.z); const kod = vK.a, moc = select(kod.lessThan(.77), float(.64), select(kod.lessThan(.98), float(1.89), float(2.94))); return vec4(max(vK.rgb.mul(moc), vec3(0)), 1); })();
  return mat;
}
