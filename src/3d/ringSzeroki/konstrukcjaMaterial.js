// MATERIAŁY KONSTRUKCJI RINGU: bryły (jeden materiał na wszystkie moduły, części wież i poziomy) i linie światła razem ze wstęgą dalekich klamer.
// Wierzchołki z puli (`konstrukcjaPula.js`), gięcie do obręczy tutaj. Światło tylko z prawdziwych źródeł: Słońce z cieniem (`konstrukcjaCien.js`), światło
// odbite od Ziemi i od oświetlonych ścian obok, wypieczone lampy konstrukcji, wybuchy z siatki świateł gry. Bez stałej jasności tła.
import * as THREE from 'three/webgpu';
import { Discard, Fn, If, abs, attribute, clamp, cos, dFdx, dFdy, dot, float, floor, fract, length, max, min, mix, normalize, pow, renderGroup, screenCoordinate, select, sin, smoothstep, sqrt, step, storage, uint, uniform, uniformArray, varyingProperty, vec2, vec3, vec4, vertexIndex } from 'three/tsl';
import { sunVisibility } from '../sunShadowMask.js';
import { cienCialUniforms, pozycjaWzglOka } from '../slonce/cienCial.js';
import { swiatloPlanety } from '../slonce/swiatloPlanety.js';
import { planetaWOdbiciu } from '../tor21/materialToru.js';
import { swiatloRingu } from '../ringStocznia/swiatloRingu.js';
import { TWORZYWA, T as TW } from '../../game/ringSzeroki/konstrukcjaTworzywa.js';
import { cienKonstrukcji } from './konstrukcjaCien.js';
import { KAWALEK, WIEZA } from './konstrukcjaPula.js';

export const ATRAPA_POZYCJI = new THREE.BufferAttribute(new Float32Array(3 * 3 * KAWALEK), 3);
/** Szerokość pasa, w którym dwa poziomy szczegółów dzielą się pikselami (ułamek odległości). */
export const PAS = .02;
/** O tyle dalej gaśnie poziom bliższy, niż zaczyna się dalszy: uproszczona ściana leży trochę bliżej albo dalej od oka i bez zakładki zostawałyby w niej dziurki. */
export const ZAKLADKA = .012;
/** Słońce jak na porcelanie portu (`swiatloPortu`) i barwa lamp konstrukcji. `LAMPY` — jasność źródeł w obrazie: listwa pod arkadą, linia krawędzi, cicha linia. */
export const SLONCE = [1.10, 1.055, .965], CIEPLE = [1, .62, .30];
export const LAMPY = Object.freeze({ [TW.LAMPA]: [3.4, 2.1, .95], [TW.CIEPLA]: [1.25, .70, .25], [TW.CICHA]: [.50, .30, .13], [TW.DROBNA]: [2.9, 2.4, 1.7], [TW.ROBOCZA]: [2.3, 1.85, 1.3], [TW.STRUMIEN]: [.03, .19, .25], [TW.IMPULS]: [.10, .55, .72], [TW.ISKRA]: [.05, .16, .20] });

const wspolny = (v, n) => uniform(v).setName(n).setGroup(renderGroup);
const zm3 = (w) => { const v = vec3(0).toVar(); v.assign(w); return v; }, zm = (w) => { const v = float(0).toVar(); v.assign(w); return v; };
const rowne = (a, b, d = .5) => step(abs(a.sub(b)), d);
const los2 = (p) => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453));

/** `zakresy`: po [od, do, 0, 0] m na poziom (0…7). `oko` — względem początku siatek. */
export function uniformyKonstrukcji() {
  return { oko: wspolny(new THREE.Vector3(), 'konstrOko'), piksel: wspolny(.0009, 'konstrPiksel'), lampy: wspolny(1, 'konstrLampy'), czas: wspolny(0, 'konstrCzas'),
    /** Impuls po przelocie przez tarczę: żebra obu sąsiednich klamer, wiek [s], siła. */
    impuls: wspolny(new THREE.Vector4(-99, -99, 1e3, 0), 'konstrImpuls'), zakresy: uniformArray(Array.from({ length: 8 }, () => new THREE.Vector4(0, 1e9, 0, 0)), 'vec4').setName('konstrZakresy') };
}
export function buforyKonstrukcji(B, miejsca) { const s = (d, k) => new THREE.StorageBufferAttribute(d, k); return { a: s(B.a, 4), b: s(B.b, 2), idx: s(B.idx, 1), miejsca: s(miejsca, 4) }; }
const obrot = (q, v) => { const t = q.xyz.cross(v).mul(2).toVar(); return v.add(t.mul(q.w)).add(q.xyz.cross(t)); };
const osmioscian = (u, v) => { const z = float(1).sub(abs(u)).sub(abs(v)).toVar(), t = max(z.negate(), 0).toVar(); return normalize(vec3(u.sub(select(u.greaterThanEqual(0), t, t.negate())), v.sub(select(v.greaterThanEqual(0), t, t.negate())), z)); };

/** Wierzchołek kawałka: miejsce w osiach żebra (x, bok, z) i w scenie. `r` — promień obręczy. */
function wierzcholek(Z, U, r) {
  const S = (a, typ, n) => storage(a, typ, a.count).toReadOnly().setName(n), A = S(Z.a, 'vec4', 'konstrPozycje'), B = S(Z.b, 'uvec2', 'konstrDane'), I = S(Z.idx, 'uint', 'konstrIndeksy'), M = S(Z.miejsca, 'vec4', 'konstrMiejsca');
  return () => {
    const para = attribute('para', 'uvec2').toVar(), nr = para.y.bitAnd(uint(0xffffff)).mul(uint(4)).toVar(), m0 = M.element(nr).toVar(), q = M.element(nr.add(uint(1))).toVar(), m2 = M.element(nr.add(uint(2))).toVar(), m3 = M.element(nr.add(uint(3))).toVar(), poziom = para.y.shiftRight(uint(24)).toVar();
    const v = uint(vertexIndex).toVar(), tr = v.div(uint(3)).toVar(), rog = v.sub(tr.mul(uint(3))).toVar(), ile = para.x.shiftRight(uint(24)).add(uint(1)), jest = tr.lessThan(ile), od = para.x.bitAnd(uint(0xffffff));
    const rr = select(m3.y.lessThan(0), uint(3).sub(rog).mod(uint(3)), rog), w = I.element(select(jest, od.add(tr).mul(uint(3)).add(rr), od.mul(uint(3)))).toVar(), a = A.element(w).toVar(), b = B.element(w).toVar(), u = floor(a.w.div(2048)).toVar(), nq = vec2(u, a.w.sub(u.mul(2048))).div(2047).mul(2).sub(1).toVar();
    const n = normalize(osmioscian(nq.x, nq.y).mul(vec3(m3.y, 1, float(1).div(m3.x)))).toVar(), p0 = a.xyz.mul(vec3(m2.w.mul(m3.y), m2.w, m2.w.mul(m3.x))).toVar();
    // części, które się kręcą: najpierw wokół własnej osi z
    const krec = U.czas.mul(m3.w).toVar(), ck = cos(krec).toVar(), sk = sin(krec).toVar(), wokol = (v) => vec3(v.x.mul(ck).sub(v.y.mul(sk)), v.x.mul(sk).add(v.y.mul(ck)), v.z); const p = obrot(q, wokol(p0)).add(m2.xyz).toVar(), nl = obrot(q, wokol(n)).toVar();
    // Obręcz: droga x to kąt x / r, a na boku b łuk jest dłuższy, więc sąsiednie moduły stykają się bez szpar.
    const t = p.x.div(r).toVar(), h = sin(t.mul(.5)).toVar(), x = sin(t).mul(p.y.add(r)).toVar(), y = p.y.mul(cos(t)).sub(h.mul(h).mul(2 * r)).toVar(), c0 = cos(m0.z).toVar(), s0 = sin(m0.z).toVar(), kat = m0.z.sub(t).toVar(), c = cos(kat).toVar(), s = sin(kat).toVar();
    return { p, p0, w: b, i: m0.w, los: m3.z, poziom, os: vec2(c, s), poz: vec3(x.mul(c0).sub(y.mul(s0)).add(m0.x), x.mul(s0).add(y.mul(c0)).add(m0.y), p.z), N: vec3(nl.x.mul(c).sub(nl.y.mul(s)), nl.x.mul(s).add(nl.y.mul(c)), nl.z) };
  };
}
const bajt = (b, o) => float(b.shiftRight(uint(o)).bitAnd(uint(255)));

/** Mijane płyty A × B m ze spoiną: [ile piksela zajmuje spoina, odchylenie tonu płyty −.5….5]. Gdy płyta schodzi do piksela, zostaje średnia. */
function plyty(u, v, A, B, spoina, sol, px) {
  const rz = floor(v.div(B)).toVar(), x = u.div(A).add(fract(rz.mul(.5))).add(sol).toVar(), fx = fract(x).toVar(), fy = fract(v.div(B)).toVar(), d = min(min(fx, fx.oneMinus()).mul(A), min(fy, fy.oneMinus()).mul(B)), sr = float(Math.min(1, spoina * (1 / A + 1 / B)));
  const pas = clamp(float(spoina / 2).sub(d).div(px).add(.5), 0, 1).mul(min(float(spoina).div(px), 1)); return [mix(pas, sr, smoothstep(B * .22, B * .55, px)), los2(vec2(floor(x), rz.add(sol * 71))).sub(.5).mul(smoothstep(B * .3, B * .8, px).oneMinus())];
}
/** Pas o szerokości `w` co `okres`, uśredniony po pikselu. */
const pasCo = (x, okres, w, px) => { const s = max(px, okres * .002).div(okres).toVar(), a = x.div(okres).toVar(), d = w / okres, calka = (q) => floor(q).mul(d).add(clamp(fract(q), 0, d)); return clamp(calka(a.add(s.mul(.5))).sub(calka(a.sub(s.mul(.5)))).div(s), 0, 1); };

/** Światło w punkcie: Słońce z cieniem, Ziemia, odbicie od ścian i lądu obok. Wspólne dla brył, wstęgi i skorupy. */
export function swiatloKonstrukcji({ N, P, L, os, x, b, z, i, px, ziemia, niebo, cien, dodatkowy = null }) {
  const ls = zm(L.x.mul(os.x).add(L.y.mul(os.y))), lb = zm(L.y.mul(os.x).sub(L.x.mul(os.y))), nl = zm(max(dot(N, L), 0)), V = zm(sunVisibility()), S = zm(0), nb = zm(N.y.mul(os.x).sub(N.x.mul(os.y)));
  // Cień liczony z przekroju nie zna maszyn ani ich szczelin: gdzie nieba prawie nie widać, tam nie dochodzi też Słońce.
  If(nl.greaterThan(0).and(V.greaterThan(0)), () => { S.assign(cien({ x, b, z, i, ls, lb, px }).mul(V).mul(smoothstep(.03, .16, niebo))); if (dodatkowy) S.mulAssign(dodatkowy(ls, lb)); });
  // Odbite: od oświetlonych pleców dookoła (tyle, ile nieba zasłaniają sąsiednie ściany) i od lądu na to, co stoi nad nim.
  const zKosmosu = step(-1300, b), odPlecow = max(lb, 0).mul(niebo.oneMinus()).mul(.24).mul(zKosmosu), odLadu = max(lb.negate(), 0).mul(max(nb.mul(.5).add(.5), 0)).mul(.13).mul(zKosmosu.oneMinus()), E = zm3(vec3(...SLONCE).mul(nl.mul(S).add(odPlecow.add(odLadu).mul(V))));
  return { E: zm3(E.add(swiatloPlanety(P, N).mul(ziemia))), S, nl };
}

/** `maska` — osobny materiał dla modułów, które leżą na progu dwóch poziomów (odrzuca piksele, więc karta pisze głębię później). */
export function materialBrylKonstrukcji({ Z, U, r, krok, maska = false, nazwa }) {
  const mat = new THREE.MeshBasicNodeMaterial({ fog: false, toneMapped: false }), W = wierzcholek(Z, U, r), wspolne = swiatloRingu(), cien = cienKonstrukcji({ r, krok }); mat.name = nazwa;
  const vP = varyingProperty('vec3', 'vKoP'), vM = varyingProperty('vec3', 'vKoM'), vN = varyingProperty('vec3', 'vKoN'), vUV = varyingProperty('vec4', 'vKoUV'), vD = varyingProperty('vec4', 'vKoD'), vS = varyingProperty('vec3', 'vKoS'), vO = varyingProperty('vec4', 'vKoO');
  mat.positionNode = Fn(() => {
    const w = W(), b = w.w, tw = b.x.bitAnd(uint(31)).toVar(), zakres = U.zakresy.element(w.poziom).toVar(); vP.assign(w.p); vM.assign(w.p0); vN.assign(w.N); vS.assign(vec3(bajt(b.x, 8), bajt(b.x, 16), bajt(b.x, 24)).div(255));
    vUV.assign(select(tw.equal(uint(WIEZA)), vec4(bajt(b.y, 0), bajt(b.y, 8), bajt(b.y, 16), bajt(b.y, 24)).div(255), vec4(float(b.y.bitAnd(uint(0xffff))), float(b.y.shiftRight(uint(16))), 0, 0))); vD.assign(vec4(float(tw), float(b.x.shiftRight(uint(5)).bitAnd(uint(3))), w.i, w.los)); vO.assign(vec4(zakres.xy, w.os)); return w.poz;
  })();
  mat.colorNode = Fn(() => {
    const P = pozycjaWzglOka().toVar(), odl = length(P).toVar(); if (maska) { const n = fract(fract(dot(screenCoordinate.xy, vec2(.06711056, .00583715))).mul(52.9829189)).toVar(), od = select(vO.x.greaterThan(0), smoothstep(vO.x.mul(1 - PAS), vO.x.mul(1 + PAS), odl), float(1)), po = smoothstep(vO.y.mul(1 - PAS + ZAKLADKA), vO.y.mul(1 + PAS + ZAKLADKA), odl); Discard(n.greaterThanEqual(od).or(n.lessThan(po))); }
    const dx = zm3(vec3(0)), dy = zm3(vec3(0)); dx.assign(dFdx(vP)); dy.assign(dFdy(vP)); const px = zm(max(max(length(dx), length(dy)), .05)), tw = zm(floor(vD.x.add(.5))), fl = zm(floor(vD.y.add(.5))), N = zm3(normalize(vN)), V = zm3(P.div(odl).negate()), L = zm3(normalize(cienCialUniforms.slonce.xyz.sub(P))), os = normalize(vO.zw).toVar();
    const u = vUV.x, v = vUV.y, wieza = zm(rowne(tw, WIEZA)), barwa = vec3(0).toVar(), kod = float(0).toVar(), swieci = vec3(0).toVar(), metal = float(0).toVar(), polysk = float(.35).toVar();
    for (let i = 0; i < TWORZYWA.length; i++) { const [c, k] = TWORZYWA[i], j = rowne(tw, i); barwa.addAssign(vec3(...c).mul(j)); kod.addAssign(j.mul(k)); }
    If(kod.greaterThan(.5).and(kod.lessThan(1.5)), () => {      // porcelana: trzy podziały płyt, z bliska widać dopiero najdrobniejszy
      const [s1, t1] = plyty(u, v, 5200, 1700, 30, 0, px), [s2, t2] = plyty(u, v, 1300, 425, 8, .37, px), [s3, t3] = plyty(u, v, 260, 106, 2.2, .71, px); barwa.mulAssign(t1.mul(.085).add(t2.mul(.055)).add(t3.mul(.03)).add(1).mul(max(max(s1.mul(.42), s2.mul(.26)), s3.mul(.16)).oneMinus())); polysk.assign(t2.mul(-.3).add(.42));
    });
    If(kod.greaterThan(1.5).and(kod.lessThan(2.5)), () => {      // granat, grafit i stal
      const [s1, t1] = plyty(u, v, 7300, 3660, 60, 0, px), [s2, t2] = plyty(u, v, 1460, 915, 12, .41, px), [s3, t3] = plyty(u, v, 366, 183, 3, .13, px); barwa.mulAssign(t1.mul(.30).add(t2.mul(.20)).add(t3.mul(.10)).add(1).mul(max(max(s1.mul(.60), s2.mul(.42)), s3.mul(.25)).oneMinus())); polysk.assign(t2.mul(.5).add(.62)); metal.assign(.35);
    });
    If(kod.greaterThan(2.5).and(kod.lessThan(4.5)), () => { const zl = step(kod, 3.5), [s, t] = plyty(u, v, 1900, 500, 12, 0, px); barwa.mulAssign(t.mul(.14).add(1).mul(s.mul(.4).oneMinus())); barwa.mulAssign(mix(pasCo(u, 2400, 34, px).mul(.5).oneMinus(), 1, zl)); metal.assign(mix(float(.65), .8, zl)); polysk.assign(.5); });
    If(rowne(kod, 5).greaterThan(.5), () => { barwa.assign(mix(barwa, vec3(.11, .125, .15), pasCo(u, 300, 50, px))); metal.assign(.4); });
    If(rowne(kod, 6).greaterThan(.5), () => {      // ogniwa: rama co 1200 × 800 m, w środku drobna siatka
      const a = max(pasCo(u, 1200, 35, px), pasCo(v, 800, 35, px)).toVar(), s = max(pasCo(u, 150, 6, px), pasCo(v, 100, 6, px)), t = mix(los2(vec2(floor(u.div(1200)), floor(v.div(800)))), .5, smoothstep(250, 700, px)); barwa.assign(mix(mix(mix(vec3(.012, .034, .105), vec3(.018, .052, .15), t), vec3(.09, .12, .17), s.mul(.5)), vec3(.62, .44, .21), a)); metal.assign(a.mul(.7).add(.1)); polysk.assign(mix(1, .5, a));
    });
    If(rowne(kod, 7).greaterThan(.5), () => {      // sterownie za żebrami: trzy piętra szyb, świeci część okien
      const pietro = pasCo(v, 620, 200, px).toVar(), slup = pasCo(u, 118, 30, px).oneMinus(), kv = floor(v.div(620)).toVar(), l = los2(vec2(floor(u.div(118)), kv.add(5))).mul(.6).add(los2(vec2(floor(u.div(1900)), kv.add(9))).mul(.5)), pali = mix(step(.42, l), .62, smoothstep(40, 130, px)); swieci.assign(vec3(1, .60, .26).mul(pietro).mul(slup).mul(pali).mul(.85)); barwa.mulAssign(pietro.mul(.5).oneMinus()); metal.assign(.3);
    });
    If(rowne(kod, 8).greaterThan(.5), () => { const [s, t] = plyty(u, v, 900, 900, 30, 0, px); barwa.mulAssign(t.mul(.2).add(1).mul(s.mul(.4).oneMinus())); swieci.assign(vec3(1, .58, .22).mul(pasCo(u, 1800, 50, px)).mul(1.2)); });
    If(rowne(kod, 9).greaterThan(.5), () => {      // ściana maszynowni: ciemne płyty z rowkami i rzadką mosiężną listwą
      const [s1, t1] = plyty(u, v, 2095, 1250, 50, 0, px), [s2, t2] = plyty(u, v, 419, 310, 12, .3, px); barwa.mulAssign(t1.mul(.4).add(t2.mul(.25)).add(1).mul(max(s1.mul(.7), s2.mul(.45)).oneMinus()).mul(pasCo(v, 155, 22, px).mul(.35).oneMinus())); barwa.assign(mix(barwa, vec3(.55, .38, .17), pasCo(v, 1250, 26, px).mul(.8))); metal.assign(.5); polysk.assign(.4);
    });
    If(rowne(kod, 13).greaterThan(.5), () => {      // metal maszyn: dwa podziały płyt, drobny mówi z bliska, jak wielka to część
      const [s1, t1] = plyty(u, v, 740, 370, 10, .2, px), [s2, t2] = plyty(u, v, 148, 74, 3.2, .6, px); barwa.mulAssign(t1.mul(.2).add(t2.mul(.16)).add(1).mul(max(s1.mul(.4), s2.mul(.3)).oneMinus())); metal.assign(.4); polysk.assign(.5);
    });
    If(rowne(kod, 10).greaterThan(.5), () => { swieci.assign(vec3(...LAMPY[TW.LAMPA])); barwa.assign(vec3(0)); });
    // Części wież z portu niosą własną barwę i kod powierzchni z modelu.
    If(wieza.greaterThan(.5), () => {
      const k = vUV.a, kol = vUV.rgb.mul(vUV.rgb).toVar(), lampa = step(.55, k).toVar(), mosiadz = rowne(k, .17, .03).toVar(), ster = rowne(k, .26, .012).toVar(), szczelina = step(kol.r, kol.b).mul(lampa), moc = mix(float(.64), 1.89, step(.77, k)).add(step(.98, k)).mul(mix(float(1), .35, szczelina)); swieci.assign(kol.mul(moc).mul(lampa).add(vec3(1, .70, .40).mul(ster).mul(.35))); barwa.assign(mix(kol, vec3(.03, .045, .055), ster).mul(lampa.oneMinus())); metal.assign(mosiadz.mul(.8)); polysk.assign(mix(float(.5), 1, ster));
    });
    // Dok: jego dno i ściany oświetla Słońce znad porcelanowego brzegu. Wnętrze arkady jest zakryte z obu stron.
    const zBrzegu = (ls, lb) => { const w = float(1).toVar(); If(fl.greaterThan(.5), () => { const zn = select(ls.greaterThanEqual(0), float(1), float(-1)), pol = sqrt(max(float(1).sub(vM.z.div(5400).pow2()), 0)).mul(8850).toVar(), d = max(pol.sub(vM.x.mul(zn)), 0).toVar(), h = vM.y.add(d.mul(lb).div(max(abs(ls), 1e-4))), s = px.add(d.mul(.005)); w.assign(select(fl.greaterThan(1.5), float(0), smoothstep(s.negate(), s, h.sub(4900)))); }); return w; };
    const niebo = vS.z, O = swiatloKonstrukcji({ N, P, L, os, x: vP.x, b: vP.y, z: vP.z, i: floor(vD.z.add(.5)), px, ziemia: vS.y, niebo, cien, dodatkowy: zBrzegu }), lampy = zm3(vec3(...CIEPLE).mul(vS.x.mul(vS.x).mul(2.7)).mul(U.lampy)), E = zm3(O.E.add(lampy).add(wspolne.walka(N, P)));
    const nv = zm(clamp(dot(N, V), 0, 1)), F = zm(pow(nv.oneMinus(), 5).mul(.9).add(.04)), R = zm3(N.mul(dot(N, V).mul(2)).sub(V)), H = normalize(V.add(L)), nh = zm(max(dot(N, H), 0)), blask = zm3(vec3(...SLONCE).mul(O.nl.mul(O.S))), odbicie = zm3(planetaWOdbiciu(P, R, float(.3)).mul(vS.y.mul(.8).add(.2)).mul(niebo).add(lampy.mul(.6)));
    const mat0 = barwa.mul(E).mul(metal.mul(.85).oneMinus()), lakier = odbicie.mul(F).mul(polysk).add(blask.mul(pow(nh, polysk.mul(150).add(20))).mul(polysk).mul(.55)), kruszec = barwa.mul(metal).mul(odbicie.mul(1.5).add(E.mul(.35)).add(blask.mul(pow(nh, 16)).mul(1.5)));
    return vec4(max(mat0.add(lakier).add(kruszec).add(swieci.mul(U.lampy)), vec3(0)), 1);
  })();
  return mat;
}

/** Linie światła i wstęga dalekich klamer. Linia nie schodzi poniżej piksela: zamiast się zwężać, blednie, więc z daleka nie migocze. */
export function materialLiniiKonstrukcji({ Z, U, r, krok, nazwa }) {
  const mat = new THREE.MeshBasicNodeMaterial({ fog: false, toneMapped: false, side: THREE.DoubleSide, transparent: true, depthWrite: false, forceSinglePass: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }), W = wierzcholek(Z, U, r), cien = cienKonstrukcji({ r, krok }); mat.name = nazwa;
  const vP = varyingProperty('vec3', 'vKlP'), vN = varyingProperty('vec3', 'vKlN'), vD = varyingProperty('vec4', 'vKlD'), vO = varyingProperty('vec4', 'vKlO');
  mat.positionNode = Fn(() => {
    const w = W(), zakres = U.zakresy.element(w.poziom).toVar(), doOka = U.oko.sub(w.poz).toVar(), odl = max(length(doOka), 1).toVar(), pol = float(w.w.y.bitAnd(uint(0xffff))).mul(.25).toVar(), k = max(odl.mul(U.piksel).mul(.62).div(max(pol, .1)), 1).toVar(), g = w.w.y.shiftRight(uint(16)).toVar(), nl = osmioscian(float(g.bitAnd(uint(255))).div(255).mul(2).sub(1), float(g.shiftRight(uint(8))).div(255).mul(2).sub(1)).toVar();
    vP.assign(w.p); vN.assign(vec3(nl.x.mul(w.os.x).sub(nl.y.mul(w.os.y)), nl.x.mul(w.os.y).add(nl.y.mul(w.os.x)), nl.z)); vD.assign(vec4(float(w.w.x.bitAnd(uint(31))), float(1).div(k), w.i, 0)); vO.assign(vec4(zakres.xy, w.os)); return w.poz.add(w.N.mul(pol.mul(k))).add(doOka.div(odl).mul(odl.mul(.0006).add(1.5)));
  })();
  mat.colorNode = Fn(() => {
    const P = pozycjaWzglOka().toVar(), odl = length(P).toVar(), tw = zm(floor(vD.x.add(.5))), kr = zm(vD.y), widac = zm(select(vO.x.greaterThan(0), smoothstep(vO.x.mul(1 - PAS), vO.x.mul(1 + PAS), odl), float(1)).mul(smoothstep(vO.y.mul(1 - PAS), vO.y.mul(1 + PAS), odl).oneMinus())), kolor = vec3(0).toVar();
    for (const [t, c] of Object.entries(LAMPY)) kolor.addAssign(vec3(...c).mul(rowne(tw, +t)).mul(U.lampy));
    // impuls biegnie wzdłuż obręczy: przez większość czasu cewki tylko się tlą
    const faza = sin(vP.x.add(vD.z.mul(krok)).mul(2 * Math.PI / (krok * 2)).sub(U.czas.mul(.9))).toVar(); kolor.mulAssign(mix(float(1), max(faza, 0).pow(10).mul(1.7).add(.10), rowne(tw, TW.IMPULS)));
    // Po przelocie okrętu przez tarczę błysk idzie z generatora po łuku do głowic (droga ≈ bok) na obu klamrach, między którymi leciał.
    If(rowne(tw, TW.ISKRA).mul(U.impuls.w).greaterThan(.001), () => { const przy = max(step(abs(vD.z.sub(U.impuls.x)), 1.5), step(abs(vD.z.sub(U.impuls.y)), 1.5)), front = U.impuls.z.mul(34e3).sub(vP.y.negate()).div(9e3).toVar(), ognisko = front.mul(front).negate().exp(); kolor.addAssign(vec3(1.6, 3.4, 4.2).mul(przy).mul(U.impuls.w).mul(ognisko.add(max(U.impuls.z.mul(-1.1).exp().mul(step(0, front)), 0).mul(.35)))); });
    If(tw.lessThan(3.5), () => { const N = zm3(normalize(vN)), L = zm3(normalize(cienCialUniforms.slonce.xyz.sub(P))); kolor.assign(vec3(...TWORZYWA[TW.PORC_G][0]).mul(swiatloKonstrukcji({ N, P, L, os: normalize(vO.zw), x: vP.x, b: vP.y, z: vP.z, i: floor(vD.z.add(.5)), px: float(1500), ziemia: float(1), niebo: float(.9), cien }).E)); });
    const a = kr.mul(widac); return vec4(kolor.mul(a), a);
  })();
  return mat;
}

