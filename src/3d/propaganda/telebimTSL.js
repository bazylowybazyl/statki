// Shader telebimu: jedna siatka instancji rysuje wszystkie warstwy wszystkich kanałów do wspólnego atlasu (jeden rysunek).
// Warstwy i ich znaczenie: uklady.js. Bez pochodnych — wielkość piksela planszy jest stała.
import * as THREE from 'three/webgpu';
import {
  Fn, If, abs, attribute, atan, clamp, cos, dot, exp, float, floor, fract, length, max, min, mix, mx_fractal_noise_float, normalize,
  positionGeometry, select, sin, smoothstep, sqrt, step, varyingProperty, vec2, vec3, vec4
} from 'three/tsl';
import { PROPORCJA } from './uklady.js';
import { POLE_ZNAKU } from './kroj.js';

const PI = Math.PI, A = PROPORCJA;
const kol = (r, g, b) => vec3(r, g, b);

/** Odległość od godła Terra Novy; `q` — środek w 0, wysokość godła 1 (jak `znak` w Blenderze, h = 100 → 1). `e` — rozłożenie 0…1. */
export const godloTN = Fn(([q, e, px]) => {
  const p = vec2(abs(q.x), q.y).div(1.0).toVar(), r = length(p).toVar();
  // tarcza z rowkiem
  const d = r.sub(float(.19).mul(smoothstep(0, .35, e))).toVar();
  d.assign(max(d, float(.012).sub(abs(r.sub(.146)))));
  // promienie: co 30°, bez poziomych — tam są skrzydła
  const a = atan(p.x, p.y).toVar(), sek = PI / 6;
  const nr = floor(a.div(sek)).toVar(), k = nr.add(.5).mul(sek).toVar();
  const u = vec2(sin(k), cos(k)).toVar(), wzdluz = dot(p, u).toVar(), wpoprzek = abs(dot(p, vec2(u.y, u.x.negate())));
  const dl = select(abs(nr.sub(1)).lessThan(.5), float(.41), float(.35)), ee = smoothstep(.2, .7, e);
  const prom = max(wpoprzek.sub(.0155), max(float(.25).sub(wzdluz), wzdluz.sub(mix(float(.25), dl, ee))));
  d.assign(min(d, select(abs(cos(k)).lessThan(.39), float(1), prom)));
  // trzy lotki skrzydła: czworokąty [(a, h), (b − 16, h), (b, h + 12), (a, h + 7)]
  for (let i = 0; i < 3; i++) {
    const w = smoothstep(.35 + i * .1, .8 + i * .1, e), x0 = (25 - 2 * i) / 100, b = mix(float(x0 + .02), float((82 - 13 * i) / 100), w).toVar(), h = (10 - 11 * i) / 100;
    const dol = float(h).sub(p.y), t = clamp(p.x.sub(x0).div(max(b.sub(x0), .01)), 0, 1), gora = p.y.sub(float(h + .07).add(t.mul(.05)).toVar());
    const kon = p.x.sub(b.sub(.16)).mul(.6).sub(p.y.sub(h).mul(.8)), lotka = max(max(dol, gora.mul(.99)), max(float(x0).sub(p.x), kon));
    d.assign(min(d, select(w.lessThan(.01), float(1), lotka)));
  }
  return clamp(float(.5).sub(d.div(px)), 0, 1);
});

/** Godło Marsa: sześciokąt z zębami, w środku młot kuźni i krąg planety. */
export const godloMars = Fn(([q, e, px]) => {
  const r = length(q).toVar(), a = atan(q.y, q.x).toVar(), sek = PI / 3;
  const k = abs(fract(a.div(sek)).sub(.5)).mul(sek), hex = r.mul(cos(k)).toVar();
  const zab = step(.62, abs(fract(a.div(PI / 9)).sub(.5)).mul(2)).mul(.032);
  const d = max(hex.sub(float(.43).sub(zab)), float(.335).sub(hex)).toVar();
  const p = vec2(abs(q.x), q.y).toVar();
  d.assign(min(d, max(abs(r.sub(.225)).sub(.022), q.y.sub(.06))));
  const pud = (x, y, w, h) => max(abs(p.x.sub(x)).sub(w), abs(p.y.sub(y)).sub(h));
  d.assign(min(d, min(pud(0, -.05, .034, .21), min(pud(0, .185, .15, .062), max(pud(.1, .185, .12, .1), p.x.mul(.5).add(abs(p.y.sub(.185))).sub(.145))))));
  return clamp(float(.5).sub(d.div(px)), 0, 1).mul(smoothstep(0, .3, e));
});

/** Planeta z ringiem: kula z szumem, ring w pochyleniu, noc z miastami. q: środek w 0, promień kuli .33. */
const planeta = Fn(([q, zegar, px, akc]) => {
  const R = .33, c = Math.cos(-.30), s = Math.sin(-.30);
  const p = vec2(q.x.mul(c).sub(q.y.mul(s)), q.x.mul(s).add(q.y.mul(c))).div(R).toVar(), r = length(p).toVar(), ap = float(px).div(R).toVar();
  const L = normalize(vec3(-.62, .42, .55)), z = sqrt(max(0, float(1).sub(dot(p, p)))).toVar(), N = vec3(p, z).toVar();
  const ob = zegar.mul(.035), G = vec3(N.x.mul(cos(ob)).add(N.z.mul(sin(ob))), N.y, N.z.mul(cos(ob)).sub(N.x.mul(sin(ob)))).toVar();
  const lad = smoothstep(.02, .06, mx_fractal_noise_float(G.mul(1.9).add(3.1), 5, 2.1, .55)).toVar();
  const chm = smoothstep(.06, .46, mx_fractal_noise_float(G.mul(vec3(2.4, 4.2, 2.4)).add(vec3(zegar.mul(.02), 7, 1)), 5, 2.2, .58)).toVar();
  const sucho = mx_fractal_noise_float(G.mul(5).add(11), 3).mul(.5).add(.5);
  const grunt = mix(kol(.012, .085, .17), mix(kol(.05, .135, .05), kol(.36, .27, .13), sucho), lad);
  const nl = dot(N, L).toVar(), dzien = smoothstep(-.06, .32, nl), blik = max(0, dot(normalize(L.add(vec3(0, 0, 1))), N)).pow(60).mul(float(1).sub(lad)).mul(.5);
  const cienR = smoothstep(.028, .012, abs(N.y.sub(nl.mul(.10)).add(.12))).mul(.55);
  const k = mix(grunt, kol(.93, .95, .97), chm.mul(.9)).mul(max(0, nl).mul(1.25).mul(float(1).sub(cienR))).add(blik).toVar();
  k.addAssign(akc.mul(lad).mul(smoothstep(.16, .34, mx_fractal_noise_float(G.mul(19), 3))).mul(float(1).sub(dzien)).mul(1.1));
  const obrz = float(1).sub(z);
  k.addAssign(kol(.16, .5, 1).mul(obrz.pow(3)).mul(dzien.add(.05)).mul(1.1));
  const kula = clamp(float(.5).sub(r.sub(1).div(ap)), 0, 1).toVar();
  const aura = exp(max(0, r.sub(1)).mul(-26)).mul(smoothstep(-.5, .7, dot(normalize(p.add(1e-4)), normalize(L.xy)))).mul(.55);
  const wyn = vec4(k.mul(kula), kula).toVar();
  wyn.addAssign(vec4(kol(.2, .55, 1).mul(aura), aura.mul(.6)).mul(float(1).sub(kula)));
  // ring: elipsa, bliższa połowa przed kulą
  const e = vec2(p.x, p.y.div(.235)).toVar(), re = length(e).toVar(), apE = ap.mul(length(vec2(e.x, e.y.div(.235))).div(re)).toVar();
  const pas = (a, b) => clamp(re.sub(a).div(apE).add(.5), 0, 1).mul(clamp(float(b).sub(re).div(apE).add(.5), 0, 1));
  const ka = atan(e.y, e.x), okna = step(.42, fract(ka.mul(52).add(zegar.mul(.05)))).mul(.35).add(.65);
  const tasma = max(pas(1.36, 1.475), pas(1.495, 1.515)).toVar(), wCieniu = smoothstep(.96, 1.08, length(vec2(p.x.add(.42), p.y.sub(.28)))).mul(.72).add(.28);
  const przod = step(p.y, 0), wid = tasma.mul(max(przod, float(1).sub(kula))).toVar();
  const kr = kol(.86, .78, .64).mul(okna).mul(wCieniu).add(akc.mul(pas(1.405, 1.43)).mul(.9));
  return vec4(kr.mul(wid).add(wyn.rgb.mul(float(1).sub(wid))), wid.add(wyn.a.mul(float(1).sub(wid))));
});

/**
 * Graf telebimu. `film`, `pano` (panorama do układu „widok”) i `sdf` — węzły tekstur bazowych (wartość podmienia właściciel), `czasy` — uniformArray vec4 na kanał:
 * (czas spotu, długość, zegar ogólny, jasność). `komorki` — uniformArray vec4: lewy dolny róg i rozmiar kanału w atlasie (0…1).
 */
export function materialTelebimu({ sdf, film, pano, czasy, komorki, pikselY }) {
  const m = new THREE.NodeMaterial(); m.name = 'propagandaTelebim';
  const vQ = varyingProperty('vec2', 'vPrQ'), vP = varyingProperty('vec2', 'vPrP'), vUV = varyingProperty('vec2', 'vPrUV'), vB = varyingProperty('vec4', 'vPrB'), vW = varyingProperty('vec4', 'vPrW'), vR = varyingProperty('vec4', 'vPrR'), vC = varyingProperty('vec4', 'vPrC');
  m.vertexNode = Fn(() => {
    const miejsce = attribute('miejsce', 'vec4'), wzor = attribute('wzor', 'vec4'), czas = attribute('czas', 'vec4'), rodzaj = attribute('rodzaj', 'vec4'), rog = positionGeometry.xy;
    const cz = czasy.element(rodzaj.y.toInt()).toVar(), t = cz.x, wej = clamp(t.sub(czas.x).div(max(czas.z, .001)), 0, 1).toVar();
    const e = float(1).sub(float(1).sub(wej).mul(float(1).sub(wej)).mul(float(1).sub(wej))).toVar(), wyj = clamp(czas.y.sub(t).div(.3), 0, 1).toVar();
    const jest = step(czas.x, t).mul(step(t, czas.y)).toVar(), p = miejsce.xy.add(rog.mul(miejsce.zw)).add(vec2(float(1).sub(e).mul(czas.w).mul(step(rodzaj.x, 1.5)).negate(), 0)).toVar();
    vQ.assign(rog.mul(miejsce.zw)); vP.assign(p); vUV.assign(wzor.xy.add(vec2(rog.x.add(.5), float(.5).sub(rog.y)).mul(wzor.zw))); vB.assign(attribute('barwa', 'vec4')); vW.assign(wzor); vR.assign(rodzaj);
    vC.assign(vec4(e, wyj, t, cz.z));
    const k = komorki.element(rodzaj.y.toInt()), uv = k.xy.add(p.div(vec2(A, 1)).mul(k.zw));
    // przycięcie do kanału: wierzchołki poza planszą przyciągnięte do krawędzi fragment i tak odrzuca niżej
    return vec4(mix(vec2(2, 2), uv.mul(2).sub(1), jest), 0, 1);
  })();
  m.fragmentNode = Fn(() => {
    const px = pikselY, q = vQ.toVar(), P = vP.toVar(), R = vR.x.toVar(), e = vC.x.toVar(), wyj = vC.y.toVar(), t = vC.z.toVar(), zeg = vC.w.toVar();
    const k = vec4(0).toVar();                                              // barwa pomnożona przez krycie
    If(R.lessThan(.5), () => {                                              // TŁO: gradient od punktu (p1, p2), promienie, przelatujące światło
      const o = P.sub(vR.zw), r = length(o).toVar(), a = atan(o.y, o.x).add(zeg.mul(.018));
      const c = mix(vW.xyz, vB.rgb, smoothstep(0, 1.02, r)).toVar();
      const pr = smoothstep(.42, .58, abs(fract(a.mul(24 / (2 * PI))).sub(.5)).mul(2)).mul(vW.w).mul(smoothstep(.10, .5, r)).mul(float(1).sub(smoothstep(.5, 1.15, r)));
      c.addAssign(vW.xyz.mul(pr).mul(.85));
      const sm = fract(P.x.add(P.y.mul(.35)).div(2.6).sub(zeg.mul(.055))).sub(.5); c.mulAssign(float(1).add(exp(sm.mul(sm).mul(-420)).mul(.16)));
      k.assign(vec4(c, 1));
    }).ElseIf(R.lessThan(1.5), () => {                                      // LITERA
      const d = float(.5).sub(sdf.sample(vUV).level(0).r).mul(2 * POLE_ZNAKU.zasieg).mul(vR.z);
      k.assign(vec4(vB.rgb, 1).mul(clamp(float(.5).sub(d.div(px)), 0, 1).mul(vB.a).mul(e).mul(wyj)));
    }).ElseIf(R.lessThan(2.5), () => {                                      // GODŁO: `wzor.rgb` — barwa tarczy, `wzor.w` — wariant
      const wys = vR.z;                                                      // wysokość godła w p1
      const n = q.div(wys).toVar(), ap = float(px).div(wys);
      If(vW.w.lessThan(.5), () => {
        const g = godloTN(n, e, ap).toVar(), w = smoothstep(.205, .195, length(n)); k.assign(vec4(mix(vB.rgb, vW.rgb, w), 1).mul(g));
      }).Else(() => { const g = godloMars(n, e, ap).toVar(), w = smoothstep(.30, .29, length(n)); k.assign(vec4(mix(vB.rgb, vW.rgb, w), 1).mul(g)); });
      k.mulAssign(vB.a.mul(wyj));
    }).ElseIf(R.lessThan(3.5), () => {                                      // KRESKA: rośnie od środka
      const w = vR.z, d = max(abs(q.x).sub(w.mul(.5).mul(e)), abs(q.y).sub(vR.w.mul(.5)));
      k.assign(vec4(vB.rgb, 1).mul(clamp(float(.5).sub(d.div(px)), 0, 1).mul(vB.a).mul(wyj)));
    }).ElseIf(R.lessThan(4.5), () => {                                      // PLANETA
      k.assign(planeta(q.div(vR.z), zeg, float(px).div(vR.z), vW.rgb).mul(e.mul(wyj)));
    }).ElseIf(R.lessThan(5.5), () => {                                      // FILM: kadr z łagodnym ściemnieniem brzegów
      const uv = P.div(vec2(A, 1)), f = film.sample(uv).level(0).rgb, v = uv.sub(.5);
      k.assign(vec4(f.mul(float(1).sub(dot(v, v).mul(.55))).mul(1.08), 1).mul(wyj));
    }).ElseIf(R.greaterThan(8.5), () => {                                   // OBRAZ: wycinek panoramy, powoli przesuwany; p1 — początek, p2 — szerokość wycinka
      const uv = P.div(vec2(A, 1)), f = pano.sample(vec2(vR.z.add(uv.x.mul(vR.w)).add(t.mul(.0011)), uv.y.mul(.86).add(.07))).level(0).rgb; k.assign(vec4(f, 1).mul(e.mul(wyj)));
    }).ElseIf(R.lessThan(6.5), () => {                                      // ZASŁONA: ciemnienie ku dołowi pod napisem
      const h = float(.5).sub(q.y.div(vR.w)); k.assign(vec4(vB.rgb, 1).mul(smoothstep(0, .75, h).mul(vB.a).mul(wyj)));
    }).ElseIf(R.lessThan(7.5), () => {                                      // PASY OSTRZEGAWCZE w ruchu
      const s = fract(P.x.add(P.y).mul(5).sub(zeg.mul(.35).mul(vR.z))).sub(.5), a = clamp(float(.25).sub(abs(s)).div(px.mul(5)).add(.5), 0, 1);
      k.assign(vec4(mix(vW.rgb, vB.rgb, a), 1));
    }).Else(() => {                                                         // RAMKA: narożniki i podziałka
      const po = vec2(vR.z, vR.w).mul(.5), d = po.sub(abs(q)).toVar(), kr = min(d.x, d.y), g = vW.y;
      const lin = clamp(g.sub(abs(kr)).div(px).add(.5), 0, 1).mul(step(max(d.x, d.y), vW.x)).toVar();
      const pod = step(abs(abs(q.y).sub(po.y)), .008).mul(clamp(float(.0011).sub(abs(fract(q.x.div(.05)).sub(.5).mul(.05))).div(px).add(.5), 0, 1)).mul(step(abs(q.x), po.x.sub(.1))).mul(.55);
      k.assign(vec4(vB.rgb, 1).mul(max(lin, pod).mul(vB.a).mul(e).mul(wyj)));
    });
    // plansza ma ostre brzegi: warstwa wystająca poza nią nie wchodzi do sąsiedniego kanału
    const wew = step(0, P.x).mul(step(P.x, A)).mul(step(0, P.y)).mul(step(P.y, 1));
    return k.mul(wew);
  })();
  m.transparent = true; m.depthTest = false; m.depthWrite = false; m.toneMapped = false; m.fog = false; m.lights = false;
  m.blending = THREE.CustomBlending; m.blendEquation = THREE.AddEquation; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor;
  return m;
}
