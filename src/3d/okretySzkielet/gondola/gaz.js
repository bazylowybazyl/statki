// GAZ GONDOLI — plazma w komorze, struga przez dzwon i za dyszą, gaz wsteczny z łopatek. Trzy objętości liczone wzdłuż promienia
// oka w układzie silnika (oś +X ku rufie). Części maszyny zasłaniają gaz dwojako: test głębi w miejscu, gdzie promień do niego
// wchodzi, a to, co stoi w środku (iglica, obudowa), zna sam wzór. Bufora głębi nie czytamy: cel z MSAA na to nie pozwala.
import * as THREE from 'three/webgpu';
import {
  Break, Fn, If, Loop, abs, atan, cameraFar, cameraNear, cos, depth, dot, exp, float, floor, fract, length, max, min, mix, modelViewMatrix, positionGeometry, positionView, screenCoordinate, sin, smoothstep, sqrt, texture3D,
  varyingProperty, vec2, vec3, vec4, viewZToPerspectiveDepth
} from 'three/tsl';
import { fxNoise } from '../../fx/noise.js';
import { widokWAtmosferze } from '../atmosfera.js';
import { G, IGLICA, SCIANA } from './bryly.js';
import { ziarnoPiksela } from './ziarno.js';

/** Łamana [x, r] jako wyrażenie shadera. */
export function lamana(P, x) {
  let w = float(P[0][1]);
  for (let i = 1; i < P.length; i++) w = w.add(x.sub(P[i - 1][0]).div(P[i][0] - P[i - 1][0]).clamp(0, 1).mul(P[i][1] - P[i - 1][1]));
  return w;
}
export const pas = (a, b, x) => smoothstep(a, b, x);
export const nie = (a, b, x) => smoothstep(a, b, x).oneMinus();

/** Wspólna oprawa: walec wokół osi od x0 do x1 i promień R (liczby albo węzły) albo pudło { y, z, y0 } (połowy boków, wysokość środka); `ciało` dostaje promień oka i oddaje { rgb, wejście }. */
export function objetosc(nazwa, x0, x1, R, cialo, kolejnosc, sufit) {
  const punkt = varyingProperty('vec3', `v${nazwa}P`), oko = varyingProperty('vec3', `v${nazwa}O`);
  const m = new THREE.NodeMaterial();
  m.name = `gondola: ${nazwa}`;
  const pudlo = typeof R === 'object' && !R.isNode && R.y !== undefined ? R : null, y0 = pudlo?.y0 || 0, ry = pudlo ? pudlo.y : float(R).mul(1.01), rz = pudlo ? pudlo.z : float(R).mul(1.01);
  m.positionNode = Fn(() => {
    const a = float(x0), b = float(x1), p = vec3(mix(a, b, positionGeometry.x.add(0.5)), positionGeometry.y.mul(2).mul(ry).add(y0), positionGeometry.z.mul(2).mul(rz)).toVar();
    const w = modelViewMatrix.mul(vec4(p, 1)).xyz.toVar(), s = modelViewMatrix.mul(vec4(1, 0, 0, 0)).xyz.toVar();
    punkt.assign(p);
    oko.assign(vec4(w.negate(), 0).mul(modelViewMatrix).xyz.div(dot(s, s)));
    return p;
  })();
  m.fragmentNode = Fn(() => {
    // promień od oka: k — kierunek w głąb, t = 0 w oku, granice z walca i ścian
    const dl = max(length(oko), 1e-3).toVar(), k = oko.div(dl).negate().toVar(), O = punkt.add(oko).toVar();
    const wynik = vec4(0).toVar(), tw = float(1e6).toVar(), znak = (v) => mix(float(-1), float(1), smoothstep(-1e-9, 1e-9, v)).mul(max(abs(v), 1e-6));
    const kx = znak(k.x).toVar(), s0 = float(x0).sub(O.x).div(kx).toVar(), s1 = float(x1).sub(O.x).div(kx).toVar(), bliska = dl.mul(cameraNear.div(positionView.z.negate())).toVar();
    const idz = (od, doo) => {
      const t0 = max(max(od, min(s0, s1)), bliska).toVar(), t1 = min(doo, max(s0, s1)).toVar();
      If(t1.greaterThan(t0), () => {
        // drobne przesunięcie próbek co piksel: brzeg bryły w środku gazu nie robi pasów
        const los = ziarnoPiksela().toVar();
        cialo({ O, k, t0, t1, los, wynik, tw });
      });
    };
    if (pudlo) {
      const ky = znak(k.y).toVar(), kz = znak(k.z).toVar(), a0 = float(ry).negate().add(y0).sub(O.y).div(ky).toVar(), a1 = float(ry).add(y0).sub(O.y).div(ky).toVar(), b0 = float(rz).negate().sub(O.z).div(kz).toVar(), b1 = float(rz).sub(O.z).div(kz).toVar();
      idz(max(min(a0, a1), min(b0, b1)), min(max(a0, a1), max(b0, b1)));
    } else {
      const a = max(dot(k.yz, k.yz), 1e-7).toVar(), bb = dot(O.yz, k.yz).toVar(), c = dot(O.yz, O.yz).sub(float(R).mul(R)).toVar(), D = bb.mul(bb).sub(a.mul(c)).toVar();
      If(D.greaterThan(0), () => { const q = sqrt(D).toVar(); idz(bb.negate().sub(q).div(a), bb.negate().add(q).div(a)); });
    }
    const z = positionView.z.mul(min(tw, dl).div(dl)).min(cameraNear.negate());
    depth.assign(viewZToPerspectiveDepth(z, cameraNear, cameraFar).saturate()).toStack();
    // miękki sufit: patrząc wzdłuż osi, promień zbiera setki jednostek gazu i bez niego zostaje biała plama
    const sur = wynik.xyz.max(vec3(0)).toVar(), rgb = sur.div(max(sur.x, max(sur.y, sur.z)).mul(sufit).add(1)).min(vec3(40)).toVar();
    return vec4(rgb, max(rgb.x, max(rgb.y, rgb.z)).mul(ZASLANIA).min(0.72));
  })();
  m.side = THREE.BackSide; m.transparent = true; m.depthWrite = false; m.fog = false; m.lights = false;
  // gaz świeci i trochę zasłania to, co za nim (barwa: ONE, 1 − alfa); alfa celu tylko rośnie, jak przy efektach dodawanych
  m.blending = THREE.CustomBlending; m.blendEquation = m.blendEquationAlpha = THREE.AddEquation; m.premultipliedAlpha = false;
  m.blendSrc = m.blendSrcAlpha = m.blendDstAlpha = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor;
  widokWAtmosferze(m, true);
  const s = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), m);
  s.name = `gondola: ${nazwa}`; s.frustumCulled = false; s.renderOrder = kolejnosc;
  return s;
}
const ZASLANIA = 0.62;
/** Pierwsze miejsce z gazem na promieniu. `cofnij` zdejmuje z niego przesunięcie ziarna, inaczej test głębi przy ścianie wychodzi w kropki. */
export const wejscie = (tw, t, gest, cofnij = 0) => If(gest.greaterThan(0.004).and(t.lessThan(tw)), () => { tw.assign(t.sub(cofnij)); });

export const szum = (p) => texture3D(fxNoise.noise3D(), p).level(0);
/**
 * PRĄD: współrzędna wzoru wzdłuż biegu gazu. `droga` zawija się co 2000 j. (`PLOMIEN.OKRES`), a szum powtarza się co 1, więc krotność `k` musi
 * być całkowita. Im szybszy gaz, tym dłuższa smuga: przy 60 klatkach wzór ma przejść najwyżej ok. pół swojej cechy (250 / k j.) na klatkę.
 */
export const prad = (d, droga, k) => d.sub(droga).mul(k / 2000);
const obrot = (yz, a) => { const c = cos(a), s = sin(a); return vec2(yz.x.mul(c).sub(yz.y.mul(s)), yz.x.mul(s).add(yz.y.mul(c))); };

// ------------------------------------------------------------------------------------------ komora
/** Barwy gazu: komora, ciało strugi, jej koniec, najgorętsze miejsca. */
export const BARWY_TN = Object.freeze({ komora: [0.05, 0.22, 1.25], cialo: [0.07, 0.25, 1.25], koniec: [0.2, 0.13, 1.0], jadro: [0.6, 1.02, 1.5] });
export const BARWY_MARSA = Object.freeze({ komora: [0.42, 0.11, 1.25], cialo: [0.42, 0.11, 1.25], koniec: [1.7, 0.5, 0.07], jadro: [1.45, 0.92, 1.6] });

const PROBKI_KOMORY = 26;
export function gazKomory(U, B = BARWY_TN) {
  const X0 = 30.5, X1 = 93;
  return objetosc('komora', X0, X1, 25.6, ({ O, k, t0, t1, los, wynik, tw }) => {
    const g = U.gaz, fc = U.fazy.x, fg = U.fazy.y, ds = t1.sub(t0).div(PROBKI_KOMORY).toVar();
    const czolo = float(X0).add(g.y.mul(X1 - X0 + 9)).toVar(), sum = vec3(0).toVar();
    Loop(PROBKI_KOMORY, ({ i }) => {
      const t = t0.add(ds.mul(float(i).add(los))).toVar(), p = O.add(k.mul(t)).toVar(), r = length(p.yz).toVar();
      const igla = lamana([[X0, 3], ...IGLICA.slice(0, 5)], p.x.sub(U.fazy.w));
      If(r.lessThan(igla), () => { Break(); });
      // kanał: wybrzuszenia między cewkami, na końcu ściąga się do gardzieli
      const w = cos(p.x.sub(G.cewki[0]).mul(6.28318 / 9)).toVar(), R = mix(float(23.2).sub(w.mul(1.9)), lamana(SCIANA.slice(0, 5), p.x).sub(1.2), pas(80, 87, p.x)).toVar(), q = r.div(R).toVar();
      const sk = obrot(p.yz, p.x.mul(0.055).add(fg.mul(6.28318 * 20 / 1024))).toVar();
      const n = szum(vec3(sk.mul(0.021), p.x.mul(0.0075).sub(fg.mul(160 / 1024)))).rg.toVar(), n2 = szum(vec3(sk.mul(0.052).add(0.37), p.x.mul(0.016).sub(fg.mul(320 / 1024)))).r.toVar();
      // włókna: cienkie jasne żyły tam, gdzie szum przechodzi przez środek
      const zyla = exp(abs(n.x.sub(0.5)).mul(-17)).mul(0.75).add(exp(abs(n2.sub(0.5)).mul(-15)).mul(0.5)).toVar();
      const cialo = nie(0.55, 1.0, q.add(n.y.sub(0.5).mul(0.22))).toVar(), plaszcz = exp(q.sub(0.78).pow2().mul(-42)).mul(cialo).toVar(), rdzen = exp(r.sub(igla).mul(-0.24)).toVar();
      const fala = cos(p.x.div(27).sub(fc).mul(6.28318)).mul(0.5).add(0.5).pow(5).toVar(), pierscien = w.mul(0.5).add(0.5).pow(3).toVar();
      const przod = nie(-7, 0, p.x.sub(czolo)).toVar(), glowa = exp(p.x.sub(czolo).add(4).pow2().mul(-0.03)).mul(nie(0.97, 1.0, g.y)).toVar();
      const dysz = nie(30, 46, p.x).mul(0.5).toVar();
      const gest = cialo.mul(0.10).add(plaszcz.mul(pierscien.mul(0.5).add(0.22))).add(zyla.mul(cialo).mul(0.42)).add(rdzen.mul(0.5)).add(dysz.mul(zyla).mul(cialo)).mul(fala.mul(1.15).add(0.62)).mul(przod).add(glowa.mul(cialo)).mul(g.x).toVar();
      const goracy = rdzen.mul(0.9).add(zyla.mul(0.42)).add(fala.mul(0.3)).add(pas(78, 90, p.x).mul(0.45)).add(g.w.mul(0.25)).clamp(0, 1.2).toVar();
      sum.addAssign(mix(vec3(...B.komora), vec3(...B.jadro), goracy).mul(gest));
      wejscie(tw, t, gest, ds.mul(los.mul(0.8)));
    });
    wynik.assign(vec4(sum.mul(ds).mul(0.085).mul(U.moc), 0));
  }, 4, 0.16);
}

// ------------------------------------------------------------------------------------------ dzwon i struga
const PROBKI_DZWONU = 20, PROBKI_STRUGI = 22;
export function gazStrugi(U, B = BARWY_TN) {
  const X0 = 91, H = U.gaz2, g = U.gaz;
  const xe = float(G.platekW.x + G.platekW.dl).add(H.y), re = float(G.platekW.r - 1.4).sub(sin(H.w).mul(G.platekW.dl)), Q = U.struga, V = U.bieg, dl = float(70).add(Q.z.mul(260)).add(g.w.mul(240)).mul(V.z.mul(0.4).add(1));
  return objetosc('struga', X0, xe.add(dl), 62, ({ O, k, t0, t1, los, wynik, tw }) => {
    const XE = xe.toVar(), RE = re.toVar(), DL = dl.toVar(), sum = vec3(0).toVar();
    const wzdluz = k.x.mul(k.x).toVar(), przejrzysta = wzdluz.mul(-0.78).add(1).toVar();
    const kx = mix(float(-1), float(1), smoothstep(-1e-9, 1e-9, k.x)).mul(max(abs(k.x), 1e-6)).toVar(), tp = XE.sub(O.x).div(kx).clamp(t0, t1).toVar();
    // część promienia za dyszą i część w dzwonie; przy oku od rufy struga jest pierwsza
    const odRufy = k.x.lessThan(0).toVar();
    const s0 = odRufy.select(t0, tp).toVar(), s1 = odRufy.select(tp, t1).toVar(), d0 = odRufy.select(tp, t0).toVar(), d1 = odRufy.select(t1, tp).toVar();
    If(Q.z.greaterThan(0.002).and(s1.sub(s0).greaterThan(0.01)), () => {
      const ds = s1.sub(s0).div(PROBKI_STRUGI).toVar(), moc = Q.z.mul(g.w.mul(0.55).add(1)).mul(V.z.mul(1.1).add(V.w.mul(0.17)).add(1)).toVar();
      Loop(PROBKI_STRUGI, ({ i }) => {
        const t = s0.add(ds.mul(float(i).add(los))).toVar(), p = O.add(k.mul(t)).toVar(), r = length(p.yz).toVar(), d = p.x.sub(XE).max(0).toVar(), f = d.div(DL).clamp(0, 1).toVar();
        // struga istnieje między czołem, które wylatuje z dyszy, a ogonem, który odrywa się po zgaszeniu
        const sk = obrot(p.yz, d.mul(0.004)).toVar();
        const n = szum(vec3(sk.mul(0.0125), prad(d, V.x, 2))).rg.toVar(), n2 = szum(vec3(sk.mul(0.05).add(0.61), prad(d, V.x, 1))).r.toVar(), n3 = szum(vec3(sk.mul(0.0165).add(0.27), prad(d, V.x, 1))).g.toVar(), pk = szum(vec3(0.13, 0.71, prad(d, V.x, 3))).g.toVar();
        // igły: rzadkie, długie i jasne — to one pokazują prędkość; drobne smugi tylko marszczą brzeg
        const smuga = exp(abs(n2.sub(0.5)).mul(-17)).toVar(), igla = pas(0.56, 0.74, n3).toVar(), paczka = pas(0.5, 0.74, pk).toVar();
        const wir = n.x.sub(0.5).mul(1.25).add(n2.sub(0.5).mul(0.4)).mul(pas(0, 0.45, f).mul(0.9).add(0.22)).toVar();
        // przekrój: wybrzuszenie za dyszą, potem zwężenie; uderzenie i przelatujące paczki gazu rozpychają brzeg
        const Rp = RE.mul(mix(float(0.97), float(0.42), f.mul(f.oneMinus().mul(0.35).add(0.65))).add(sin(d.div(RE.mul(1.9)).min(1).mul(3.1416)).mul(V.z.mul(0.3).add(0.13))).add(paczka.mul(0.07))).mul(wir.mul(0.5).add(1)).toVar(), q = r.div(max(Rp, 1)).toVar();
        const krok = RE.mul(mix(float(1.15), float(1.5), g.w)).toVar(), faz = d.div(krok).add(V.w.mul(0.035)).toVar(), kom = exp(fract(faz.add(0.02)).mul(-1.1)).mul(1.35).toVar(), tr = abs(fract(faz.add(0.02)).sub(0.5)).mul(2).toVar(), gas = exp(faz.mul(-0.3)).toVar(), wejsc = pas(0, 44, d).mul(0.86).add(0.14).toVar();
        // romby uderzeniowe stoją w miejscu i drżą, wszystko inne pędzi przez nie
        const brz = q.sub(tr.mul(0.62)).toVar(), romb = nie(-0.16, 0.03, brz).mul(exp(q.mul(q).mul(-7)).mul(0.8).add(0.2)).mul(kom).mul(gas).toVar(), fala = exp(brz.mul(brz).mul(-300)).mul(gas).mul(kom).toVar(), tarcza = exp(tr.oneMinus().mul(-11)).mul(nie(0.25, 0.6, q)).mul(gas).toVar();
        const cialo = exp(q.mul(q).mul(-2.3)).mul(nie(0.85, 1.25, q)).toVar(), kon = f.oneMinus().pow(1.35).mul(exp(f.mul(-0.45))).toVar(), otoczka = exp(q.sub(0.86).pow2().mul(-24)).mul(smuga).toVar();
        // rdzeń: ostry, prawie biały słup gazu przez większą część strugi
        // czoło spiczaste i postrzępione, ogon urywa się na brzegu wcześniej niż w rdzeniu
        const poszarp = n.x.sub(0.5).mul(90).add(n3.sub(0.5).mul(70)).toVar(), doCzola = d.sub(Q.x).add(q.mul(q).mul(62)).add(poszarp).toVar(), jest = nie(-70, 0, doCzola).mul(pas(-20, 90, d.sub(Q.y).sub(q.mul(34)).add(poszarp.mul(0.6)))).toVar();
        const rdzen = exp(q.mul(q).mul(-15)).mul(f.oneMinus().pow(1.1)).mul(igla.mul(0.9).add(smuga.mul(0.4)).add(0.55)).toVar(), glowa = exp(doCzola.add(40).div(34).pow2().negate()).mul(nie(-60, 0, Q.x.sub(DL))).mul(cialo).toVar();
        const gest = cialo.mul(igla.mul(2.5).add(smuga.mul(0.3)).add(0.1)).mul(paczka.mul(0.95).add(0.68)).add(otoczka.mul(0.5)).add(rdzen.mul(3.1)).add(romb.mul(0.75)).add(fala.mul(0.7)).add(tarcza.mul(1.9)).mul(kon).mul(wejsc).add(glowa.mul(igla.mul(0.7).add(0.5))).mul(jest).toVar();
        const goracy = rdzen.mul(1.25).add(romb.mul(0.45)).add(fala.mul(0.5)).add(tarcza).add(igla.mul(cialo).mul(0.62)).add(paczka.mul(cialo).mul(0.22)).add(glowa.mul(0.8)).clamp(0, 1.2).toVar();
        const chlod = mix(vec3(...B.cialo), vec3(...B.koniec), pas(0.25, 0.95, f)).toVar();
        sum.addAssign(mix(chlod, vec3(...B.jadro), goracy).mul(gest).mul(ds).mul(moc).mul(przejrzysta).mul(0.026));
        wejscie(tw, t, gest.mul(moc), ds.mul(los.mul(0.8)));
      });
    });
    const wDzwonie = max(g.z, H.x).toVar();
    If(wDzwonie.greaterThan(0.002).and(d1.sub(d0).greaterThan(0.01)), () => {
      const ds = d1.sub(d0).div(PROBKI_DZWONU).toVar(), sciana = [...SCIANA.slice(4), [168, 47.4]];
      Loop(PROBKI_DZWONU, ({ i }) => {
        const t = d0.add(ds.mul(float(i).add(los))).toVar(), p = O.add(k.mul(t)).toVar(), r = length(p.yz).toVar();
        const xi = p.x.sub(U.fazy.w).toVar(), igla = lamana(IGLICA.slice(3), xi).mul(nie(143.5, 144.5, xi)).toVar();
        const mur = lamana(sciana, p.x).sub(p.x.sub(G.platekW.x).sub(H.y).max(0).mul(sin(H.w))).toVar();
        If(r.lessThan(igla), () => { Break(); });
        const naIgle = r.sub(igla).toVar(), sk = obrot(p.yz, p.x.mul(0.01)).toVar(), n = szum(vec3(sk.mul(0.024), prad(p.x, V.x, 4))).rg.toVar();
        const wl = exp(abs(n.x.sub(0.5)).mul(-13)).mul(0.8).add(0.35).toVar(), sz = float(5).add(p.x.sub(94).max(0).mul(0.15)).toVar();
        const warstwa = exp(naIgle.div(sz).pow2().negate()).toVar(), wGardzieli = exp(p.x.sub(95).pow2().mul(-0.012)).toVar(), wezel = exp(xi.sub(150).pow2().mul(-0.004).sub(r.mul(r).mul(0.009))).toVar();
        const pelnia = nie(0.6, 1.0, r.div(max(mur, 1))).toVar();
        // hamowanie: ten sam gaz skręca od iglicy na boki, do łopatek, i nie dochodzi za przesłony
        const doTylu = warstwa.mul(0.75).mul(wl).add(pelnia.mul(0.035).mul(wl)).add(wezel.mul(0.8)).mul(g.z).toVar(), wBok = nie(136, 150, p.x).mul(pas(97, 106, p.x)).mul(nie(47, 50, r)).mul(wl).mul(0.55).mul(H.x).toVar();
        const gest = doTylu.add(wBok).add(wGardzieli.mul(1.3).mul(wDzwonie)).mul(nie(0.985, 1.03, r.div(max(mur, 1)))).toVar();
        const goracy = wGardzieli.mul(0.8).add(warstwa.mul(0.4)).add(wezel.mul(0.7)).add(g.w.mul(0.2)).clamp(0, 1.1).toVar();
        sum.addAssign(mix(vec3(...B.cialo), vec3(...B.jadro), goracy).mul(gest).mul(ds).mul(g.w.mul(0.45).add(1)).mul(przejrzysta).mul(0.034));
        wejscie(tw, t, gest, ds.mul(los.mul(0.8)));
      });
    });
    wynik.assign(vec4(sum.mul(U.moc), 0));
  }, 6, 0.2);
}

// ------------------------------------------------------------------------------------------ gaz wsteczny
const PROBKI_WSTECZ = 30;
export function gazWsteczny(U, B = BARWY_TN) {
  const X0 = -6, X1 = 151, ZAS = 88;
  return objetosc('wsteczny', X0, X1, 57 + ZAS, ({ O, k, t0, t1, los, wynik, tw }) => {
    const w = U.gaz2.x, L = U.bieg.y, para = U.para, kop = U.struga.w;
    If(w.add(para).greaterThan(0.002), () => {
      const ds = t1.sub(t0).div(PROBKI_WSTECZ).toVar(), sum = vec3(0).toVar(), front = float(ZAS).mul(w.oneMinus().mul(w.oneMinus()).oneMinus()).add(1).toVar();      // + 1: przy samej parze (w = 0) próg nie może mieć zerowej szerokości
      Loop(PROBKI_WSTECZ, ({ i }) => {
        const t = t0.add(ds.mul(float(i).add(los))).toVar(), p = O.add(k.mul(t)).toVar(), r = length(p.yz).toVar();
        // obudowa: dalej promień jest w maszynie
        If(r.lessThan(mix(float(51), float(61.6), nie(108, 109.5, p.x).max(pas(107, 108.5, p.x.sub(U.gaz2.y))))), () => { Break(); });
        const s = r.sub(55).max(0).toVar(), xc = float(129).sub(s.mul(s.div(s.add(22))).mul(1.5)).toVar(), h = float(16.5).sub(s.mul(0.03)).toVar(), fi = atan(p.z, p.y).toVar();
        // szum po obwodzie i wzdłuż biegu gazu: smugi układają się od łopatek na zewnątrz, nie w koło
        const ob = p.yz.div(max(r, 1)).toVar(), n = szum(vec3(ob.mul(0.42), prad(s, L, 4))).rg.toVar(), n2 = szum(vec3(ob.mul(1.5).add(0.3), prad(s, L, 6))).r.toVar(), pk = szum(vec3(ob.mul(0.2).add(0.5), prad(s, L, 8))).g.toVar();
        const poprz = p.x.sub(xc).add(n.x.sub(0.5).mul(s.mul(0.3))).div(h).toVar(), arkusz = exp(poprz.mul(poprz).mul(-2.6)).toVar();
        const okna = mix(cos(fi.mul(24)).mul(0.5).add(0.5).pow(1.6).mul(0.9).add(0.1), float(0.72), pas(10, 74, s)).toVar(), wlokno = exp(abs(n2.sub(0.5)).mul(-15)).mul(1.35).add(pas(0.5, 0.74, pk).mul(0.5)).add(0.14).toVar();
        const zanik = exp(s.mul(-0.03)).mul(nie(front.mul(0.3).add(n.y.mul(front).mul(0.35)), front.mul(0.72).add(n.y.mul(front).mul(0.28)), s)).toVar();
        // para z zamków: krótkie białe pioropusze ze szczeliny, gdy płaszcz się odrywa
        const pioro = cos(fi.mul(8)).abs().pow(14).mul(exp(p.x.sub(107).add(s.mul(0.25)).pow2().mul(-0.03))).mul(exp(s.mul(-0.14))).mul(pas(3, 7, s)).mul(n2.mul(1.4).add(0.3)).mul(para).toVar();
        const gest = arkusz.mul(okna).mul(wlokno).mul(zanik).mul(w).mul(kop.mul(1.4).add(U.bieg.w.mul(0.14)).add(1)).toVar(), goracy = exp(s.mul(-0.075)).mul(0.85).add(wlokno.mul(0.18)).clamp(0, 1).toVar();
        sum.addAssign(mix(mix(vec3(...B.koniec), vec3(...B.cialo), exp(s.mul(-0.03))), vec3(...B.jadro), goracy).mul(gest).add(vec3(0.75, 0.85, 1).mul(pioro).mul(2.6)));
        wejscie(tw, t, gest.add(pioro), ds.mul(los.mul(0.8)));
      });
      wynik.assign(vec4(sum.mul(ds).mul(0.044).mul(U.moc), 0));
    });
  }, 7, 0.24);
}
