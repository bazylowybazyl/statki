// Strugi MAIN, boczne i pionowe. Jednostką w bryle jest promień wylotu R.
// Tył pudła daje jeden fragment na promień także wtedy, gdy kamera wchodzi w gaz.
import { BackSide, NodeMaterial } from 'three/webgpu';
import {
  Fn, If, Loop, abs, attribute, cameraFar, cameraNear, cross, depth, dot, exp, float,
  length, max, min, mix, modelViewMatrix, normalize, positionGeometry, positionView,
  sign, sin, smoothstep, texture3D, varyingProperty, vec2, vec3, vec4, viewZToPerspectiveDepth
} from 'three/tsl';
import { fxNoise } from '../fx/noise.js';
import { blendAddytywnePremul } from '../tsl/mieszanie.js';
import { widokWAtmosferze } from './atmosfera.js';

const PROBKI = 12;

function grafStrugi() {
  const szum = fxNoise.noise3D();
  const punkt = varyingProperty('vec3', 'vStrugaP');
  const doOka = varyingProperty('vec3', 'vStrugaOko');
  const zakres = varyingProperty('vec3', 'vStrugaZakres');
  const stan = varyingProperty('vec4', 'vStrugaStan');
  const rdzen = varyingProperty('vec4', 'vStrugaRdzen');
  const gaz = varyingProperty('vec4', 'vStrugaGaz');
  const brzeg = varyingProperty('vec4', 'vStrugaBrzeg');

  const positionNode = Fn(() => {
    const A = attribute('iJetA', 'vec4'), B = attribute('iJetB', 'vec4'), F = attribute('iJetF', 'vec4');
    const G = attribute('iJetG', 'vec4');
    const os = normalize(vec3(B.xy, F.w)).toVar();
    const u = normalize(cross(G.xyz, os)).toVar(), v = cross(os, u).toVar();
    const R = max(B.w, 0.001);
    const polowa = vec3(B.z, B.z, A.w.mul(0.5)).div(R).toVar();
    const q = positionGeometry.mul(2).mul(polowa).toVar();
    // Pudełko zgodne z wysokością wylotu. Wektor do oka przechodzi przez odwrotną skalę.
    const p = A.xyz.add(u.mul(q.x).add(v.mul(q.y.mul(G.w))).add(os.mul(q.z.add(polowa.z))).mul(R)).toVar();
    const widok = modelViewMatrix.mul(vec4(p, 1)).xyz;
    const oko = vec4(widok.negate(), 0).mul(modelViewMatrix).xyz.div(R).toVar();
    doOka.assign(vec3(dot(oko, u), dot(oko, v).div(G.w), dot(oko, os)));
    punkt.assign(q);
    zakres.assign(polowa);
    stan.assign(attribute('iJetC', 'vec4'));
    rdzen.assign(attribute('iJetD', 'vec4'));
    gaz.assign(attribute('iJetE', 'vec4'));
    brzeg.assign(vec4(F.xyz, G.w));
    return p;
  })();

  const fragmentNode = Fn(() => {
    // Od tylnej ściany w stronę oka, do pierwszej ze ścian pudła albo do bliskiej płaszczyzny.
    const odl = max(0.001, length(doOka)).toVar(), kier = doOka.div(odl).toVar();
    const sciany = zakres.sub(punkt.mul(sign(kier))).div(max(abs(kier), vec3(1e-6))).toVar();
    const doKamery = odl.mul(cameraNear.div(positionView.z).add(1));
    const droga = max(0, min(doKamery, min(sciany.x, min(sciany.y, sciany.z)))).toVar();
    // Test głębi na wejściu w gaz. Tylna ściana może być za rufą.
    const z = positionView.z.mul(droga.div(odl).oneMinus()).min(cameraNear.negate());
    depth.assign(viewZToPerspectiveDepth(z, cameraNear, cameraFar).saturate()).toStack();

    const ds = droga.div(PROBKI).toVar();
    const start = punkt.add(vec3(0, 0, zakres.z)).toVar();
    const faza = vec3(stan.z.mul(7), stan.z.mul(13), stan.w.mul(-0.74)).toVar();
    const suma = vec3(0).toVar();
    Loop(PROBKI, ({ i }) => {
      const p = start.add(kier.mul(ds.mul(float(i).add(0.5)))).toVar();
      const t = p.z.div(zakres.z.mul(2)).saturate().toVar();
      // Włókna płyną od wylotu. Ich położenie w przekroju nie zależy od kierunku patrzenia.
      const n = texture3D(szum, p.mul(vec3(0.56, 0.56, 0.085)).add(faza)).level(0).rg.toVar();
      const wir = n.x.sub(0.5).mul(0.67).add(n.y.sub(0.5).mul(0.48)).toVar();
      const ogon = smoothstep(0.33, 1, t).toVar();
      const fala = sin(p.z.mul(2.4).add(wir)).mul(t.oneMinus()).toVar();
      const r = mix(0.86, zakres.x.mul(0.77), smoothstep(0, 0.32, t))
        .mul(ogon.mul(-0.54).add(1)).mul(wir.mul(t.add(0.18)).sub(fala.mul(0.065)).add(1)).toVar();
      const odstep2 = dot(p.xy, p.xy).toVar();
      If(brzeg.w.greaterThan(1.01), () => {
        // Odległość od zaokrąglonego prostokąta w jednostkach połowy szerokości.
        // W miarę skupiania gazu proste boki stopniowo zanikają, aż zostaje koło.
        const skupienie = smoothstep(0, 0.46, t);
        const rog = mix(10 / 28, 1, skupienie);
        const rozmiar = vec2(1, mix(brzeg.w, 1, skupienie));
        const q = abs(p.xy).mul(vec2(1, brzeg.w)).sub(rozmiar.sub(rog)).toVar();
        const odleglosc = length(max(q, vec2(0))).add(min(max(q.x, q.y), 0)).sub(rog);
        odstep2.assign(odleglosc.add(1).pow2());
      });
      const r2 = odstep2.div(r.mul(r)).toVar();
      // Wspólna obwiednia rdzenia, płaszcza i zapłonu gaśnie przed każdą krawędzią.
      const bok = odstep2.div(zakres.x.mul(zakres.x));
      const zanik = smoothstep(0.48, 1, bok).oneMinus().mul(ogon.oneMinus().pow2());
      const gestosc = zanik.mul(exp(t.mul(-2.15))).mul(wir.mul(2.5).add(1).max(0)).toVar();
      const cieplo = exp(r2.mul(-3.2).sub(t.mul(1.35))).toVar();
      const plaszcz = exp(r2.mul(-2.1)).mul(gestosc).mul(stan.x);
      const barwa = mix(brzeg.xyz, gaz.xyz, cieplo.mul(1.65).saturate());
      // Gorący wylot i słabnące przewężenia wzdłuż osi strumienia.
      const strumien = exp(r2.mul(-12).sub(t.mul(3.6))).mul(stan.x).mul(fala.mul(0.38).add(0.79));
      const zar = exp(r2.mul(-3).sub(p.z.mul(2.6))).mul(stan.x.add(stan.y.mul(2.2)).add(gaz.w.mul(0.24)));
      // Gaz po drodze pochłania część światła wcześniejszych próbek, zwłaszcza w widoku od rufy.
      const polKroku = exp(plaszcz.mul(ds).mul(-0.45)).toVar();
      const emisja = barwa.mul(plaszcz).add(rdzen.xyz.mul(strumien.add(zar).mul(gestosc)));
      suma.assign(suma.mul(polKroku).add(emisja).mul(polKroku));
    });
    const rgb = suma.mul(ds.mul(rdzen.w)).max(vec3(0)).toVar();
    return vec4(rgb, max(rgb.x, max(rgb.y, rgb.z)).min(1));
  })();
  return { positionNode, fragmentNode };
}

let graf;
export function materialStrugi3D() {
  graf ??= grafStrugi();
  const m = new NodeMaterial();
  m.name = 'okręty: strugi dysz 3D';
  m.positionNode = graf.positionNode;
  m.fragmentNode = graf.fragmentNode;
  m.side = BackSide;
  m.transparent = true;
  m.depthWrite = false;
  m.fog = false;
  m.lights = false;
  return widokWAtmosferze(blendAddytywnePremul(m), true);
}

