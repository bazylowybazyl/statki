// Pierwsza faza Astry. XY to płaszczyzna okrętu, Z jest pionem.
// Tylko ostrze fali emituje światło. Środek tarczy nie rozjaśnia tła.
import { DoubleSide, NodeMaterial, Vector3 } from 'three/webgpu';
import {
  Fn, abs, atan, cameraProjectionMatrix, clamp, cos, dot, exp, float, frontFacing, fwidth,
  length, max, mix, modelViewMatrix, normalize, positionGeometry, sin, smoothstep,
  texture3D, uniform, varyingProperty, vec2, vec3, vec4
} from 'three/tsl';
import { blendAddytywnePremul } from '../../tsl/mieszanie.js';

export const BLYSK = 1.3;
const gauss = x => exp(x.mul(x).negate());
const skala = () => length(modelViewMatrix.element(0).xyz);

function emisja(nazwa) {
  const m = new NodeMaterial();
  m.name = 'Astra / ' + nazwa;
  m.transparent = true;
  m.depthWrite = m.lights = m.fog = false;
  m.side = DoubleSide;
  m.forceSinglePass = true;
  return blendAddytywnePremul(m);
}

function punkt(u) {
  const m = emisja('zapadanie rdzenia');
  m.depthTest = false;
  const xy = varyingProperty('vec2', 'astraPunkt');
  m.vertexNode = Fn(() => {
    xy.assign(positionGeometry.xy.mul(.21));
    const p = modelViewMatrix.mul(vec4(0,0,0,1));
    return cameraProjectionMatrix.mul(p.add(vec4(xy.mul(skala()),0,0)));
  })();
  m.fragmentNode = Fn(() => {
    const r = length(xy).toVar();
    const k = smoothstep(0,.1,u.t);
    const kat = atan(xy.y,xy.x.add(.00001)).add(u.seed);
    const prazki = smoothstep(.5,.99,sin(kat.mul(14).add(sin(kat.mul(5)).mul(1.7))));
    const front = r.sub(k.oneMinus().mul(.123));
    const smugi = gauss(front.mul(37)).mul(prazki).mul(k.oneMinus()).mul(.65);
    const szpilka = gauss(r.div(max(.008,fwidth(r).mul(.7))));
    const igla = gauss(xy.y.mul(250)).mul(gauss(xy.x.mul(15)));
    const biel = szpilka.mul(6).add(igla.mul(1.3)).mul(k);
    const kolor = u.barwa.mul(smugi).add(u.goracy.mul(biel)).add(biel.mul(.59));
    return vec4(kolor.mul(smoothstep(.22,.38,u.t).oneMinus()),0);
  })();
  return m;
}

function tarcza(u) {
  const m = emisja('czoło fali');
  const v = varyingProperty('vec4','astraOstrze');
  m.vertexNode = Fn(() => {
    // Wstęga na obwodzie koła. Poszerzamy ją prostopadle do rzutu stycznej,
    // żeby grzbiet zachował ostrość nawet przy patrzeniu wzdłuż pokładu.
    const a = positionGeometry.x.mul(Math.PI);
    const kier = vec2(cos(a),sin(a)).toVar();
    const k = clamp(u.t.sub(.1).div(1.1),0,1);
    const r = float(1.25).sub(k.mul(.25)).mul(k).mul(3.7);
    const p = modelViewMatrix.mul(vec4(kier.mul(r),0,1)).toVar();
    const t = modelViewMatrix.mul(vec4(kier.y.negate(),kier.x,0,0));
    const w = t.xy.mul(p.z.negate()).add(p.xy.mul(t.z)).toVar();
    const n = vec2(w.y,w.x.negate()).div(max(.00001,length(w)));
    const d = positionGeometry.y.mul(.115);
    // Gdy zwrot stycznej odwraca się na końcu rzutu, wygaszamy zagięcie wstęgi.
    const widocznosc = length(w).div(max(.00001,skala().mul(length(p.xyz))));
    v.assign(vec4(kier,d,widocznosc));
    return cameraProjectionMatrix.mul(p.add(vec4(n.mul(d.mul(skala())),0,0)));
  })();
  m.fragmentNode = Fn(() => {
    const d = v.z;
    const px = clamp(fwidth(d).mul(.62),.0037,.011);
    const fala = gauss(d.div(px));
    const kat = atan(v.y,v.x).add(u.seed).toVar();
    const skret = sin(kat.mul(13).sub(u.t.mul(4))).mul(2.6);
    const grzbiet = sin(kat.mul(31).add(u.t.mul(7)).add(skret)).mul(.5).add(.5);
    const wlokno = gauss(d.add(.021).add(grzbiet.mul(.014)).div(px.mul(.87)));
    const zaFrontem = smoothstep(-.109,0,d).mul(smoothstep(0,.014,d).oneMinus());
    const rant = gauss(d.mul(66)).mul(.39).add(zaFrontem.mul(.11)).add(wlokno.mul(grzbiet).mul(.26));
    const sila = smoothstep(.1,.137,u.t).mul(smoothstep(.88,1.2,u.t).oneMinus());
    const kolor = mix(u.goracy,vec3(1),.63).mul(fala.mul(2.1)).add(u.barwa.mul(rant));
    return vec4(kolor.mul(sila).mul(smoothstep(.032,.122,v.w)),0);
  })();
  return m;
}

function kula(u,pole) {
  const m = emisja('komora plazmy');
  const xyz = varyingProperty('vec3','astraKomora');
  const oko = varyingProperty('vec3','astraOko');
  m.vertexNode = Fn(() => {
    xyz.assign(positionGeometry);
    const r = clamp(u.t.sub(.3),0,1).mul(.28).add(.12);
    const p = modelViewMatrix.mul(vec4(xyz.mul(r),1)).toVar();
    oko.assign(p.xyz);
    return cameraProjectionMatrix.mul(p);
  })();
  m.fragmentNode = Fn(() => {
    const normalna = normalize(modelViewMatrix.mul(vec4(xyz,0)).xyz);
    const kat = abs(dot(normalna,normalize(oko))).toVar();
    const q = xyz.mul(.61).add(vec3(u.t.mul(.24),u.seed,u.t.mul(-.17))).toVar();
    const a = texture3D(pole,q).level(0).r.toVar();
    const b = texture3D(pole,q.mul(3.1).add(a.mul(.4))).level(0).r.toVar();
    const zyly = gauss(a.mul(.69).add(b.mul(.31)).sub(.5).mul(21));
    const brzeg = gauss(kat.mul(4.5));
    const cieplo = smoothstep(.3,1.3,u.t);
    const barwa = mix(u.barwa,u.goracy,a.mul(.72));
    // Tył kuli podświetla sylwetki. Przód pozostaje prawie przezroczysty.
    const tyl = barwa.mul(a.mul(.4).add(.19).add(cieplo.mul(.24)).add(zyly.mul(.22)));
    const przod = barwa.mul(zyly.mul(.045).add(.014).add(a.mul(.019)));
    const front = frontFacing.select(przod,tyl).add(u.goracy.mul(brzeg.mul(.73)));
    const blask = smoothstep(BLYSK,BLYSK+.034,u.t).mul(2.3);
    const alfa = smoothstep(.3,.38,u.t).mul(smoothstep(1.45,1.71,u.t).oneMinus());
    return vec4(front.add(u.goracy.add(.42).mul(blask)).mul(alfa),0);
  })();
  return m;
}

export function grafyFali(pole) {
  const wartosc = (k,v=0) => uniform(v).onObjectUpdate(({object}) => object.astra[k]);
  const u = { t:wartosc('wiek'), seed:wartosc('ziarno'),
    barwa:wartosc('barwa',new Vector3()), goracy:wartosc('goracy',new Vector3()) };
  return { punkt:punkt(u), tarcza:tarcza(u), kula:kula(u,pole) };
}
