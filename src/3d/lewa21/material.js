// MATERIAŁY LEWEJ STRONY RINGU: bryły pokładu i małych statków, cienkie linie światła, szyby i rysunek do mapy cienia. Wszystkie biorą wierzchołki
// z jednej puli (`pula.js`), więc każdy z nich to jeden pipeline na wszystkie modele i poziomy.
//
// Światło kanału, Słońce, cienie planet i walka są wspólne z przęsłami ringu (`swiatloPortu`, `swiatloRingu`), więc keja nie odcina się od żebra
// obok. Własne: cień z mapy lewej strony (`cien.js`), łuna lamp wypieczona w wierzchołkach, spoiny kamienia, mosiądz, lakier statków.
//
// KODY POWIERZCHNI (alfa barwy) jak w `materialTarasow`: .06 marmur, .17 mosiądz, .26 sterownia, .41 ściana techniczna, .44 witryna, .47 szkło,
// .52 lakier statku, od .55 świeci. Kodu .35 (okna mieszkań) tu nie ma.
import * as THREE from 'three/webgpu';
import { Discard, Fn, If, abs, attribute, clamp, cos, dFdx, dFdy, dot, exp, float, floor, fract, length, max, min, mix, modelViewMatrix, normalize, pow, renderGroup, screenCoordinate, select, sin, step, storage, texture, uint, uniform, varyingProperty, vec2, vec3, vec4, vertexIndex } from 'three/tsl';
import { pozycjaWzglOka } from '../slonce/cienCial.js';
import { KRES_LAMP_KANALU, lampyKanalu, swiatloPortu } from '../swiatloKanalu.js';
import { swiatloRingu } from '../ringStocznia/swiatloRingu.js';
import { LAMPA_TECHNIKI, sterowniaTN, technikaTN, witrynaTN } from '../ringStocznia/technikaTN.js';
import { planetaWOdbiciu, swiatloPlanety } from '../tor21/materialToru.js';
import { RODZAJE_SZKLA } from '../szklo/rodzaje.js';
import { szkloTSL, ustawMieszanieSzkla } from '../szklo/szkloTSL.js';
import { LAKIERY_LEWA } from '../../game/ringStocznia/lewa21.js';
import { KAWALEK } from './pula.js';
import { PLYTY, co, prog } from './wzory.js';

/** Barwa łuny lamp na kamieniu, ta sama co na dworcach. */
export const LUNA_LEWA = [1, .77, .50];
/** Wierzchołki biorą się z puli, ale three szuka w geometrii atrybutu `position`: jeden pusty na wszystkie rysunki. */
export const ATRAPA_POZYCJI = new THREE.BufferAttribute(new Float32Array(3 * 3 * KAWALEK), 3);
/** Szerokość pasa progu poziomu (ułamek odległości): w nim piksele dzielą się między dwie postacie. */
export const PAS = .015;
/** Najmniejsza szerokość linii światła na ekranie [px] i największe poszerzenie. */
export const LINIA_LEWA = Object.freeze({ px: 1.25, najwiecej: 60 });
/** Linie muru (`mur.js`) rysują z orbity kształt ringu: grubieją dalej niż zwykłe linie, a ich blask spada wolniej niż rośnie szerokość (wykładnik), najwyżej do `najmniej`. */
export const LINIA_KSZTALTU = Object.freeze({ najwiecej: 2500, zanik: .32, najmniej: .16 });
/**
 * Zestawy lakieru małych statków: [kadłub, pas i skrzydła], liniowo. Lustro `LAKIERY` z `scripts/blender/lewa21/statki/barwy_statkow.py` (kolejność = numer `lakier`
 * z `lewa21.js`), pilnuje test `lewa21Obraz`.
 */
export const LAKIERY = Object.freeze([
  [[.74, .715, .655], [.018, .046, .135]],
  [[.017, .043, .128], [.7, .675, .615]],
  [[.3, .016, .02], [.68, .61, .5]],
  [[.012, .165, .185], [.72, .7, .64]],
  [[.5, .365, .2], [.075, .04, .022]],
  [[.036, .041, .05], [.78, .19, .028]],
  [[.74, .715, .655], [.42, .022, .02]],
  [[.3, .45, .56], [.016, .04, .12]],
  [[.012, .085, .048], [.66, .6, .48]],
  [[.74, .715, .655], [.012, .23, .25]],
  [[.095, .018, .085], [.56, .41, .23]],
  [[.43, .455, .48], [.016, .018, .022]]
]);
if (LAKIERY.length !== LAKIERY_LEWA) throw new Error('Lewa strona: liczba lakierów niezgodna z układem');

const wspolny = (v, n) => uniform(v).setName(n).setGroup(renderGroup);
const zm3 = (w) => { const v = vec3(0).toVar(); v.assign(w); return v; }, zm = (w) => { const v = float(0).toVar(); v.assign(w); return v; };
const rowne = (a, b, d) => step(abs(a.sub(b)), d);
const los2 = (p) => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453));
const szum = (p) => { const i = floor(p), f = fract(p), u = f.mul(f).mul(float(3).sub(f.mul(2))); return mix(mix(los2(i), los2(i.add(vec2(1, 0))), u.x), mix(los2(i.add(vec2(0, 1))), los2(i.add(vec2(1, 1))), u.x), u.y); };

export function uniformyLewej(o) {
  return { krzywizna: wspolny(1 / o.r, 'lewaKrzywizna'), noc: wspolny(1, 'lewaLampy'), maszt: wspolny(new THREE.Vector3(.08, .80, .76), 'lewaMaszt'), strzalki: wspolny(new THREE.Vector2(0, 0), 'lewaStrzalki'), piksel: wspolny(.0009, 'lewaPiksel') };
}

/** Bufory puli jako węzły: `B` — `zbudujBiblioteke`, `miejsca` — StorageBufferAttribute vec4 (4 na egzemplarz). */
export function buforyPuli(B, miejsca) {
  const s = (dane, k) => new THREE.StorageBufferAttribute(dane, k);
  return { a: s(B.a, 4), b: s(B.b, 2), idx: s(B.idx, 1), miejsca };
}
/**
 * Wierzchołek egzemplarza: → { p (metry modelu, X już rozciągnięte), n, k (barwa i kod), luna, poz (względem siatki), N, m (droga, bok, wysokość w osiach
 * ringu), I (progi, rodzaj, lakier), J (moc, numer), mur (oś wieży rzucającej cień, kierunek od lica) }. Wołać w etapie wierzchołków. Lustro (skala < 0) zamienia dwa rogi trójkąta, żeby przód został przodem.
 */
export function wierzcholekPuli(Z, U) {
  const S = (a, typ, n) => storage(a, typ, a.count).toReadOnly().setName(n), A = S(Z.a, 'vec4', 'lewaPozycje'), B = S(Z.b, 'uvec2', 'lewaBarwy'), I = S(Z.idx, 'uint', 'lewaIndeksy'), M = S(Z.miejsca, 'vec4', 'lewaMiejsca');
  return () => {
    const para = attribute('para', 'uvec2').toVar(), nr = para.y.mul(uint(4)).toVar(), m0 = M.element(nr).toVar(), m1 = M.element(nr.add(uint(1))).toVar(), m2 = M.element(nr.add(uint(2))).toVar(), m3 = M.element(nr.add(uint(3))).toVar();
    const v = uint(vertexIndex).toVar(), tr = v.div(uint(3)).toVar(), rog = v.sub(tr.mul(uint(3))).toVar(), ile = para.x.shiftRight(uint(24)).add(uint(1)), jest = tr.lessThan(ile), od = para.x.bitAnd(uint(0xffffff));
    const r = select(m1.z.lessThan(0), uint(3).sub(rog).mod(uint(3)), rog), w = I.element(select(jest, od.add(tr).mul(uint(3)).add(r), od.mul(uint(3)))).toVar(), a = A.element(w).toVar(), b = B.element(w).toVar();
    const u = floor(a.w.div(2048)).toVar(), q = vec2(u, a.w.sub(u.mul(2048))).div(2047).mul(2).sub(1).toVar(), z = float(1).sub(abs(q.x)).sub(abs(q.y)).toVar(), t = max(z.negate(), 0).toVar();
    const n0 = normalize(vec3(q.x.sub(select(q.x.greaterThanEqual(0), t, t.negate())), q.y.sub(select(q.y.greaterThanEqual(0), t, t.negate())), z)), znak = select(m1.z.lessThan(0), float(-1), float(1)).toVar(), n = vec3(n0.x.mul(znak), n0.yz).toVar();
    const p = vec3(a.x.mul(m1.z), a.yz).toVar(), px = p.x.mul(p.y.mul(U.krzywizna).add(1)).toVar();      // dalej od osi ringu łuk jest dłuższy: moduły stykają się bez szpar
    const c = cos(m0.w).toVar(), s = sin(m0.w).toVar(), ck = cos(m2.w).toVar(), sk = sin(m2.w).toVar(), szesnascie = (x) => float(x.bitAnd(uint(0xffff))).div(65535), wys = b.y.shiftRight(uint(16)).toVar();
    return { p, n, k: vec4(szesnascie(b.x), szesnascie(b.x.shiftRight(uint(16))), szesnascie(b.y), float(wys.bitAnd(uint(255))).div(255)), luna: float(wys.shiftRight(uint(8))).div(255),
      poz: vec3(px.mul(c).sub(p.y.mul(s)), px.mul(s).add(p.y.mul(c)), p.z).add(m0.xyz), N: vec3(n.x.mul(c).sub(n.y.mul(s)), n.x.mul(s).add(n.y.mul(c)), n.z),
      m: vec3(px.mul(ck).sub(p.y.mul(sk)), px.mul(sk).add(p.y.mul(ck)), p.z).add(m2.xyz), nm: vec3(n.x.mul(ck).sub(n.y.mul(sk)), n.x.mul(sk).add(n.y.mul(ck)), n.z), I: vec4(m1.xy, m1.w, m3.x), J: m3.yz, mur: vec4(m3.xw, sk.negate(), ck) };
  };
}

/** Strzałki wezwania na kei: barwa z modelu (`TURKUS_W` w `scripts/blender/lewa21/barwy_lewa.py`), po której poznaje je materiał, i bok, za którym leży druga strzałka pary [m]. Tej barwy nie ma nic innego (test). */
export const STRZALKI = Object.freeze({ rgb: [.03, .245, .275], kod: .81, druga: 1507 });
/**
 * Mnożnik świecenia strzałki: w spoczynku 0,6 (niecałe 20% turkusu stacji), po wezwaniu platformy do pełnego turkusu, z błyskiem, który idzie od pierwszej strzałki pary do drugiej, ku szynie.
 * `U.strzalki` = (siła 0…1, faza); dla każdej innej barwy zwraca 1. `bok` — odległość od osi kanału.
 */
const strzalka = (U, rgb, kod, bok) => {
  const [r, g, b] = STRZALKI.rgb, jest = rowne(kod, STRZALKI.kod, .006).mul(step(abs(rgb.x.sub(r)).add(abs(rgb.y.sub(g))).add(abs(rgb.z.sub(b))), .01));
  return jest.mul(U.strzalki.x.mul(exp(fract(U.strzalki.y.sub(step(STRZALKI.druga, bok).mul(.5))).mul(-3.6)).mul(1.35).add(1.6)).sub(.4)).add(1);
};

/** Szum piksela dzieli pas progu między dwa poziomy (wzór `maskaLod` domów miasta). */
export function maskaPoziomu(odl, blisko, daleko) {
  const n = fract(fract(dot(screenCoordinate.xy, vec2(.06711056, .00583715))).mul(52.9829189));
  const od = select(blisko.greaterThan(0), prog(blisko.mul(1 - PAS), blisko.mul(1 + PAS), odl), float(1)), po = prog(daleko.mul(1 - PAS), daleko.mul(1 + PAS), odl);
  Discard(n.greaterThanEqual(od).or(n.lessThan(po)));
}

/** `maska` — odrzucanie pikseli w pasie progu (osobny materiał, bo zapisuje głębię dopiero po cieniowaniu). `cien(m, n)` — Słońce z mapy albo null, `cienMuru` — cień wieży i okapu na murze (`cien.js`). */
export function materialBryl({ Z, U, slonce, cien = null, cienMuru = null, technika, arkusz, maska = false, nazwa }) {
  const mat = new THREE.MeshBasicNodeMaterial(), wspolne = swiatloRingu(), wierzcholek = wierzcholekPuli(Z, U); mat.name = nazwa;
  const vP = varyingProperty('vec3', 'vLeP'), vN = varyingProperty('vec4', 'vLeN'), vNs = varyingProperty('vec3', 'vLeNs'), vK = varyingProperty('vec4', 'vLeK'), vI = varyingProperty('vec4', 'vLeI'), vJ = varyingProperty('vec2', 'vLeJ'), vM = varyingProperty('vec3', 'vLeM'), vNm = varyingProperty('vec3', 'vLeNm'), vMur = varyingProperty('vec4', 'vLeMur');
  mat.positionNode = Fn(() => { const W = wierzcholek(); vP.assign(W.p); vN.assign(vec4(W.n, W.luna.mul(4))); vNs.assign(W.N); vK.assign(W.k); vI.assign(W.I); vJ.assign(W.J); vM.assign(W.m); vNm.assign(W.nm); vMur.assign(W.mur); return W.poz; })();
  mat.colorNode = Fn(() => {
    const P = pozycjaWzglOka().toVar(), odl = length(P).toVar(); if (maska) maskaPoziomu(odl, vI.x, vI.y);
    const p = vP, k = vK.toVar(), kod = k.a, n = normalize(vN.xyz).toVar(), N = normalize(vNs).toVar(), V = P.div(odl).negate().toVar(), L = vec3(slonce).toVar(), statek = step(.5, vI.z).toVar(), dx = vec3(0).toVar(), dy = vec3(0).toVar(); dx.assign(dFdx(p)); dy.assign(dFdy(p));      // pochodne przed gałęziami (pułapka 29)
    const px = max(max(length(dx), length(dy)), .004).toVar(), nv = clamp(dot(N, V), 0, 1).toVar(), F5 = zm(pow(nv.oneMinus(), 5)), R = zm3(N.mul(dot(N, V).mul(2)).sub(V)), a = abs(n), poziomo = zm(step(max(a.x, a.y), a.z)), uv = mix(mix(p.xz, p.yz, step(a.y, a.x)), p.xy, poziomo).toVar();
    // patrzenie w osiach modelu, do wnętrz za szybą
    const oc = N.x.mul(n.x).add(N.y.mul(n.y)), os = N.y.mul(n.x).sub(N.x.mul(n.y)), od2 = max(oc.mul(oc).add(os.mul(os)), 1e-6).sqrt(), Cn = oc.div(od2), Sn = os.div(od2), v = zm3(vec3(V.x.mul(Cn).add(V.y.mul(Sn)), V.y.mul(Cn).sub(V.x.mul(Sn)), V.z));
    const barwa = zm3(k.rgb), marmur = zm(rowne(kod, .06, .02)), mosiadz = zm(rowne(kod, .17, .03)), kamien = zm(step(kod, .04).mul(statek.oneMinus())), szklo = zm(rowne(kod, .47, .012)), lakier = zm(rowne(kod, .52, .012));
    // Lakier: czerwony kanał przez zielony mówi, ile jest drugiej barwy, a zielony to zacienienie z wypieku.
    If(lakier.greaterThan(.5), () => {
      const nr = floor(vI.w.add(.5)).toVar(), A = vec3(LAKIERY[0][0][0], LAKIERY[0][0][1], LAKIERY[0][0][2]).toVar(), C = vec3(LAKIERY[0][1][0], LAKIERY[0][1][1], LAKIERY[0][1][2]).toVar();
      for (let i = 1; i < LAKIERY.length; i++) { const w = rowne(nr, float(i), .5); A.assign(mix(A, vec3(...LAKIERY[i][0]), w)); C.assign(mix(C, vec3(...LAKIERY[i][1]), w)); }
      barwa.assign(mix(A, C, clamp(k.r.div(max(k.g, .004)), 0, 1)).mul(k.g));
    });
    const linia = (q, okres, szer) => prog(px.add(szer), px.mul(.2), float(.5).sub(abs(fract(q).sub(.5))).mul(okres)).mul(min(float(szer * 1.6).div(px), 1));
    If(kamien.greaterThan(.5).and(px.lessThan(9)), () => {
      const rz = uv.y.div(8.4).toVar(), kol = uv.x.div(16.8).add(floor(rz).mul(.5)).toVar(), ton = los2(vec2(floor(kol), floor(rz))), bl = max(linia(kol, 16.8, .10), linia(rz, 8.4, .10)), widac = prog(8, 2.4, px);
      barwa.mulAssign(mix(float(1), ton.mul(.08).add(.96).mul(bl.mul(-.26).add(1)).mul(szum(uv.div(37)).mul(.10).add(.95)), widac));
    });
    // Płyty budowli: ten sam podział co na pokładzie (droga i bok ringu, na ścianach wysokość), więc spoiny przechodzą z pokładu na keję i parkingi.
    If(max(kamien, marmur.mul(statek.oneMinus())).greaterThan(.5).and(px.lessThan(40)), () => {
      const w = mix(mix(vM.xz, vM.yz, step(a.y, a.x)), vM.xy, poziomo).toVar(), pl = floor(w.div(vec2(PLYTY.dlMala, PLYTY.szerMala))), gora = mix(float(.7), 1, poziomo);
      barwa.mulAssign(max(co(w.x.add(.3), PLYTY.dlMala, .6, px), co(w.y.add(.3), PLYTY.szerMala, .6, px)).mul(gora).mul(-.30).add(1)); barwa.mulAssign(max(co(w.x.add(1), PLYTY.dl, 2, px), co(w.y.add(1), PLYTY.szer, 2, px)).mul(gora).mul(-.34).add(1));
      barwa.mulAssign(mix(float(1), los2(pl).mul(.09).add(.955), prog(16, 5, px)));
    });
    const okladzina = vec4(1, 1, 1, 0).toVar(); If(rowne(kod, .41, .012).greaterThan(.5), () => { okladzina.assign(technikaTN(p, n, vJ.y, technika, dx, dy)); }); barwa.mulAssign(okladzina.rgb);
    // ── Światło ──
    const nl = zm(max(dot(N, L), 0)), S = zm(float(1)); if (cien) If(nl.greaterThan(0), () => { S.assign(cien(vM, normalize(vNm))); if (cienMuru) If(vI.z.greaterThan(.1).and(vI.z.lessThan(.5)), () => { S.mulAssign(cienMuru(vM, vMur.xy, vP.y, vMur.zw, step(.3, vI.z))); }); });
    const Es = zm3(swiatloPortu(N, L, S.mul(.86), N.z.mul(.37).add(.48), false)), Ek = zm3(vec3(0)); If(vM.y.lessThan(KRES_LAMP_KANALU), () => { Ek.assign(lampyKanalu(P, N)); });
    const luna = zm3(vec3(...LUNA_LEWA).mul(vN.w).mul(U.noc).mul(1.55)), E = zm3(Es.add(Ek.div(dot(Ek, vec3(.2126, .7152, .0722)).mul(1.6).add(1))).add(luna).add(swiatloPlanety(P, N).mul(.6)).add(.021).add(wspolne.walka(N, P)));
    const H = normalize(V.add(L)), nh = zm(max(dot(N, H), 0)), blask = zm(nl.mul(S).mul(dot(Es, vec3(.3333)))), otocz = zm3(planetaWOdbiciu(P, R, float(.25)).add(vec3(.012, .017, .028).mul(R.z.mul(.5).add(1))).add(luna.mul(.55)).add(E.mul(.12)));      // co widać w połysku: planeta, niebo i oświetlone sąsiedztwo
    const gladkie = zm(max(marmur.mul(.55), max(szklo, max(lakier, statek.mul(.5))))), metal = blachaNaStatku(arkusz, uv, statek, px);
    const kolor = zm3(barwa.mul(E).mul(mix(float(1), .36, mosiadz)).mul(metal).add(vec3(...LAMPA_TECHNIKI).mul(okladzina.a)).add(otocz.mul(F5.mul(.9).add(.035)).mul(gladkie.add(.12))).add(blask.mul(pow(nh, mix(float(24), 160, gladkie))).mul(mix(float(.10), .7, gladkie))));
    kolor.addAssign(otocz.mul(.9).add(E.mul(prog(-.5, .85, R.z).mul(.72).add(.20))).mul(k.rgb).mul(mosiadz).mul(1.2).add(k.rgb.mul(blask).mul(pow(nh, 18)).mul(mosiadz).mul(1.5)));
    If(szklo.greaterThan(.5), () => { kolor.assign(mix(k.rgb.mul(E.mul(.6).add(.05)), vec3(.06, .045, .03), .35).add(otocz.mul(F5.mul(.8).add(.10))).add(blask.mul(pow(nh, 190)).mul(1.3))); });
    If(rowne(kod, .26, .012).greaterThan(.5), () => { kolor.assign(sterowniaTN(p, n, v, F5, E, dx, dy)); });
    If(rowne(kod, .44, .012).greaterThan(.5), () => { kolor.assign(witrynaTN(p, n, v, F5, E, k.rgb, vJ.y, dx, dy)); });
    // Lampa masztu wezwania ma w modelu czystą biel (kod .85): barwę daje stan platformy.
    const lampa = rowne(kod, .851, .008).mul(step(2.97, dot(k.rgb, vec3(1))));
    If(kod.greaterThan(.55), () => { const moc = mix(float(.64), 1.89, step(.77, kod)).add(step(.98, kod).mul(1.05)).mul(vJ.x); kolor.assign(mix(k.rgb, U.maszt, lampa).mul(moc).mul(strzalka(U, k.rgb, kod, vM.y))); });
    return vec4(max(kolor, vec3(0)), 1);
  })();
  mat.map = mat.alphaMap = null; return mat;
}
/** Drobne ślady na poszyciu statków z arkusza blachy; budowle mają własne spoiny. */
const blachaNaStatku = (arkusz, uv, statek, px) => mix(float(1), texture(arkusz, vec2(0)).sample(uv.mul(1 / 58)).x.mul(.5).add(.64), statek.mul(prog(1.6, .3, px)));

/** Barwy okręgu łoża: wolne, zajęte, oznaczone (miejsce na przyszły statek gracza). */
export const KREGI = Object.freeze([[.03, .33, .31], [1.35, .78, .33], [.12, 1.15, 1.05]]);
/** Stany łóż modułu w trzech liczbach miejsca: po 15 łóż w systemie trójkowym (3¹⁵ mieści się dokładnie we float32). */
export const STANOW_W_LICZBIE = 15;

/** Listwy lamp i prowadnice: pas węższy od piksela rozszerza się do piksela, a jego jasność spada o tyle samo, więc linia nie rozpada się na kropki.
 *  `kregi` — okręgi łóż: numer łoża z barwy wierzchołka, stan z trzech liczb miejsca. */
export function materialLinii({ Z, U, nazwa, kregi = false }) {
  const mat = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }), wierzcholek = wierzcholekPuli(Z, U), vK = varyingProperty('vec4', 'vLeLiK'), vI = varyingProperty('vec3', 'vLeLiI'); mat.name = nazwa; mat.map = mat.alphaMap = null; mat.polygonOffset = true; mat.polygonOffsetFactor = -2; mat.polygonOffsetUnits = -8;
  mat.positionNode = Fn(() => {
    const W = wierzcholek(), poz = W.poz.toVar(), odl = float(0).toVar(); odl.assign(length(modelViewMatrix.mul(vec4(poz, 1)).xyz)); const pol = max(W.luna.mul(8), .02).toVar(), muru = float(0).toVar(), k = float(1).toVar(); if (!kregi) muru.assign(W.I.w.mul(.5).mul(step(W.I.z, .1))); k.assign(min(max(odl.mul(U.piksel).mul(muru.add(LINIA_LEWA.px / 2)).div(pol), 1), mix(float(LINIA_LEWA.najwiecej), LINIA_KSZTALTU.najwiecej, step(.01, muru))));
    if (kregi) {
      const nr = floor(W.k.r.mul(65535).add(.5)).toVar(), grupa = floor(nr.div(STANOW_W_LICZBIE).add(.01)).toVar(), paka = select(grupa.lessThan(.5), W.I.w, select(grupa.lessThan(1.5), W.J.x, W.J.y)).toVar(), stan = floor(paka.div(pow(float(3), nr.sub(grupa.mul(STANOW_W_LICZBIE)))).add(1e-3)).mod(3).toVar();
      vK.assign(vec4(select(stan.lessThan(.5), vec3(...KREGI[0]), select(stan.lessThan(1.5), vec3(...KREGI[1]), vec3(...KREGI[2]))).div(k), 1)); vI.assign(vec3(W.I.xy, .53));
      // Odcinek z zerem w zielonym kanale (`KREG_Z` w barwach modelu) świeci tylko przy statku: przy wolnym łożu chowa się pod pokład i z okręgu zostają kreski.
      poz.z.subAssign(step(W.k.g, .5).mul(step(stan, .5)).mul(60)); return poz.add(W.N.mul(pol.mul(k.sub(1))));
    }
    vK.assign(vec4(W.k.rgb.mul(mix(float(1).div(k), max(pow(k, -LINIA_KSZTALTU.zanik), LINIA_KSZTALTU.najmniej), step(.01, muru))).mul(strzalka(U, W.k.rgb, W.k.a, W.m.y)), W.k.a)); vI.assign(vec3(W.I.xy, W.J.x)); return poz.add(W.N.mul(pol.mul(k.sub(1))));
  })();
  mat.colorNode = Fn(() => { maskaPoziomu(length(pozycjaWzglOka()).toVar(), vI.x, vI.y); const kod = vK.a, moc = select(kod.lessThan(.77), float(.64), select(kod.lessThan(.98), float(1.89), float(2.94))); return vec4(max(vK.rgb.mul(moc).mul(vI.z), vec3(0)), 1); })();
  return mat;
}

/** Szyby hal i pawilonów: przepis gry (`szkloTSL`), zanik na końcu zasięgu. */
export function materialSzyb({ Z, U, slonce, nazwa }) {
  const mat = ustawMieszanieSzkla(new THREE.MeshBasicNodeMaterial()), wierzcholek = wierzcholekPuli(Z, U), vN = varyingProperty('vec3', 'vLeSzN'), vI = varyingProperty('float', 'vLeSzI'); mat.name = nazwa;
  mat.positionNode = Fn(() => { const W = wierzcholek(), nr = floor(W.p.x.div(29.6)).add(floor(W.p.y.div(31)).mul(7)), kat = sin(nr.mul(12.99)).mul(.010); vN.assign(W.N.add(vec3(kat, kat.negate(), cos(nr.mul(7.7)).mul(.010)))); vI.assign(W.I.y); return W.poz; })();
  mat.fragmentNode = Fn(() => {
    const P = pozycjaWzglOka().toVar(), odl = length(P).toVar(), A = RODZAJE_SZKLA.szyba, z = (q) => (Array.isArray(A[q]) ? vec3(...A[q]) : float(A[q]));
    return szkloTSL({ N: normalize(vN), P, L: vec3(slonce), odcien: z('odcien'), przydymienie: z('przydymienie'), sila: z('sila').mul(1.55), sufit: z('sufit').mul(1.35), chropowatosc: z('chropowatosc'), slonecznosc: float(1) }).add(vec4(vec3(...LUNA_LEWA).mul(U.noc).mul(.03), .02)).mul(prog(vI, vI.mul(.8), odl));
  })();
  return mat;
}
