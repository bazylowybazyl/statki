// TOR SZYBKIEGO RUCHU: jeden rysunek przezroczysty na wszystko, co świeci z przejazdem: cewki w szczelinach, pole w jarzmach fabryki,
// prąd w łękach Akweduktu i para przy zaworach. Powierzchnie leżą w zestawie jako warstwy `fala` i `para`.
//
// Egzemplarz (`rozklad21.js: dodajSwiatlo`): tor0 = położenie i kurs; tor1 = droga, platforma względem środka przęsła, pół platformy,
// zasięg za nią; tor2 = zakres puli, zasięg przed nią, moc; tor3 = skala, tryb, pas (0 / .5 / 1), typ (0 cewki, 1 otoczenie, 2 para;
// cewki w tunelu .25, a −1 i −1,25, gdy platforma jedzie ku malejącemu X, czyli wraca z miasta B; 3 — cień rzeczy na lewym pokładzie miasta A:
// tor1.z i tor1.w to połowy prostokąta, tor2.z — szerokość miękkiego brzegu, tor2.w — siła, tor3.z = 1 — pas bez końców, z odcinków).
import * as THREE from 'three/webgpu';
import { Fn, If, abs, attribute, clamp, dot, exp, float, fract, length, max, min, mix, normalize, pow, select, smoothstep, step, texture, varyingProperty, vec2, vec3, vec4 } from 'three/tsl';
import { luminancjaWidocznosci, pozycjaWzglOka, widocznoscSlonca3D } from '../slonce/cienCial.js';
import { ustawienie, zrodloPuli } from './materialToru.js';
import { barwaFaliTSL, barwaZaruTSL, jasnoscFaliTSL, ladowanieTSL, zarHamulcaTSL } from './falaToru.js';

const SWIECI = 2.94;      // kod 1,0 słownika: 1,89 + 1,05
export function materialSwiatla({ U, F, pula, mapy }) {
  const mat = new THREE.MeshBasicNodeMaterial(); mat.name = 'Tor TN / fala światła'; const zrodlo = zrodloPuli(pula);
  const vP = varyingProperty('vec3', 'vFalaP'), vN = varyingProperty('vec3', 'vFalaN'), vK = varyingProperty('vec4', 'vFalaK'), vD = varyingProperty('vec4', 'vFalaD'), vE = varyingProperty('vec4', 'vFalaE');
  mat.positionNode = Fn(() => {
    const t0 = attribute('tor0', 'vec4'), t1 = attribute('tor1', 'vec4'), t2 = attribute('tor2', 'vec4'), t3 = attribute('tor3', 'vec4'), g = zrodlo(), cien = t3.w.greaterThan(2.5), punkt = select(cien, vec3(g.p.x.mul(t1.z.add(t2.z.mul(t3.z.oneMinus()))), g.p.y.mul(t1.w.add(t2.z)), 0), g.p).toVar(), W = ustawienie(U, punkt, g.n, { t0, t1: vec4(t1.x, 0, 0, 0), t3 });
    vP.assign(vec3(W.x, punkt.y, punkt.z)); vN.assign(W.N); vK.assign(g.k); vD.assign(vec4(t1.yzw, t2.z)); vE.assign(vec4(t2.w, t3.z, t3.w, g.p.x));
    const obcyPas = t3.w.lessThan(.5).and(abs(g.k.z.sub(t3.z)).greaterThan(.1));
    return select(g.jest.and(obcyPas.not()), W.poz, t0.xyz);
  })();
  mat.colorNode = Fn(() => {
    const k = vK, x = vP.x, P = pozycjaWzglOka().toVar(), odl = length(P).toVar(), wynik = vec3(0).toVar(), kryje = float(0).toVar(), px = max(length(vec2(vE.w.dFdx(), vE.w.dFdy())), 1e-3).toVar(), nv = abs(dot(normalize(vN), P.div(max(odl, 1)))).toVar();
    If(vE.z.lessThan(.75), () => {
      const dx = x.sub(vD.x).mul(select(vE.y.greaterThan(.75).or(vE.z.lessThan(-.5)), float(-1), float(1))), f = jasnoscFaliTSL(F, dx, vD.y, vD.z, vD.w).toVar(), zar = float(0).toVar();
      // efekt pędu na szynie gracza: ładowanie przed kopem, ślad po nim, żar hamulców
      If(vE.y.lessThan(.25), () => { f.assign(max(f, ladowanieTSL(U.ped, dx))); zar.assign(zarHamulcaTSL(U.ped, dx, vD.y)); });
      // osobne głowy uzwojeń, a przy prędkości i z daleka ta sama energia rozciągnięta na całą podziałkę (`ped` w fala.py)
      const podz = select(fract(abs(vE.z)).greaterThan(.1), float(1892 / 40), float(1892 / 72)).toVar(), odSrodka = abs(fract(vE.w.div(podz)).sub(.5)).mul(podz), glowa = smoothstep(px.mul(.7), px.mul(-.7), odSrodka.sub(k.y.mul(.5).mul(podz)));
      const maska = mix(glowa, k.y, max(U.rytm.x, smoothstep(.22, .6, px.div(podz)))).toVar();
      const m = select(k.y.greaterThan(.99), float(1), maska).toVar(); wynik.assign(mix(barwaFaliTSL(F, f), barwaZaruTSL(zar).mul(1.5), min(zar.mul(1.6), 1)).mul(k.x.mul(F.maska)).mul(m).mul(vE.x).mul(SWIECI)); kryje.assign(m.mul(smoothstep(0, .3, max(f, zar))));      // zapalona głowa cewki zasłania swoją oświetloną Słońcem powierzchnię
    }).ElseIf(vE.z.lessThan(1.5), () => {
      const prad = step(.75, k.w), dx = x.sub(vD.x).toVar();                            // przed okrętem dodatnie
      const d1 = max(abs(vD.x).sub(900), 0).mul(select(vD.x.lessThan(0), float(1), float(1.35))), pole = exp(d1.div(-5200)).mul(smoothstep(15500, 12500, d1));
      const d2 = max(abs(dx).sub(500), 0).div(select(dx.greaterThan(0), float(900), float(1500))), m2 = exp(d2.negate()).mul(.84);
      wynik.assign(k.rgb.mul(mix(vec3(pole.mul(pole.mul(.35).add(.65)), pole, pole), vec3(m2.mul(m2)), prad)).mul(SWIECI).mul(U.zaplon)); kryje.assign(mix(pole, m2, prad).mul(.8));
    }).ElseIf(vE.z.greaterThan(2.5), () => {
      // cień: im wyżej rzecz nad płytą, tym szerszy brzeg; gaśnie razem ze Słońcem
      const brzeg = (q, pol) => smoothstep(pol.add(vD.w), pol.sub(vD.w), abs(q));
      kryje.assign(mix(brzeg(vP.x, vD.y), float(1), vE.y).mul(brzeg(vP.y, vD.z)).mul(vE.x).mul(luminancjaWidocznosci(widocznoscSlonca3D(P))));
    }).Else(() => {
      // para w próżni: krótki stożek, gęsty przy zaworze; włókna płyną od zaworu
      const t = k.x, q = vec2(vP.x.mul(.0043).add(k.z.mul(7)), vP.y.mul(.0043).add(vP.z.mul(.0021)).sub(U.czas.mul(.055))), szum = texture(mapy.blacha, vec2(0)).sample(q.div(4)).level(3).r.sub(.6).mul(4), wl = smoothstep(.30, .72, szum).mul(1.25).add(.10);
      const gest = k.y.mul(pow(nv, 2.6)).mul(pow(max(t.oneMinus(), 0), 1.6)).mul(smoothstep(0, .04, t)).mul(mix(float(1), wl, smoothstep(.02, .30, t)));
      wynik.assign(mix(vec3(.62, .66, .70), vec3(.42, .47, .54), t).mul(.85).mul(min(gest, .85)).mul(luminancjaWidocznosci(widocznoscSlonca3D(P)).mul(.8).add(.2))); kryje.assign(min(gest, .85));
    });
    return vec4(max(wynik, vec3(0)), clamp(kryje, 0, 1));
  })();
  // alfa celu niesie znaczniki Słońca, więc zostaje nietknięta (reguła `slonce-gry`)
  Object.assign(mat, { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquationAlpha: THREE.AddEquation,
    blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, premultipliedAlpha: false, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, map: null, alphaMap: null });
  return mat;
}
