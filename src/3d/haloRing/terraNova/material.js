// Wspólny układ współrzędnych dróg, drzew i architektury. Wysokość jest
// zawsze w metrach, również w przejściu między uproszczeniami sylwetki.
import {
  Fn, If, attribute, clamp, cos, dot, exp, float, floor, fract, int, length,
  max, mix, normalGeometry, normalize, positionGeometry, pow, sin, smoothstep,
  texture, uint, instanceIndex, varyingProperty, vec2, vec3, vec4
} from 'three/tsl';
import { haloRingTSL } from '../haloRingTSL.js';
import { haloNodeMaterial } from '../haloRingMegastructure.js';
import { odpakujTN } from './modele.js';
import { wierzcholekDrzewa, powierzchniaDrzewa } from './drzewa.js';
import { nawierzchnia } from './gruntMaterial.js';
import { fasada } from './elewacja.js';

// Rzut dachów sąsiednich brył. Krótki marsz ku Słońcu
// daje miękki cień w ulicach bez dodatkowego passa ani lamp w scenie.
export function cienZabudowy(mapa, pasy, uv, kierunek, gora, h, wymiary) {
  const d = kierunek.div(wymiary).div(max(length(kierunek), 0.01)).toVar();
  const spadek = max(gora, 0).div(max(length(kierunek), 0.04)).toVar();
  const r = float(0).toVar();
  If(gora.greaterThan(0.01), () => {
    for (const odc of [5, 10, 16, 24, 33, 45, 61, 83, 112, 148]) {
      const proj = uv.add(d.mul(odc)).toVar();
      const x = fract(proj.x).mul(pasy).toVar();
      const wys = mapa.sample(vec2(fract(x), proj.y)).depth(int(floor(x))).level(0).r.mul(255 / 1.5);
      r.assign(max(r, smoothstep(0.8, 6 + 0.08 * odc, wys.sub(h).sub(spadek.mul(odc)))));
    }
  });
  return r;
}

export function materialMiasta({ u, cienNa, modele, atlas, instancje, podszycie, dom = false, drzewa = false }) {
  const H = haloRingTSL(u), U = H.uniforms;
  const fasady = dom ? texture(atlas, vec2(0)) : null;
  const rel = varyingProperty('vec3', 'vTnRel'), vN = varyingProperty('vec3', 'vTnN');
  const vP = varyingProperty('vec3', 'vTnP'), vNL = varyingProperty('vec3', 'vTnNL');
  const vDane = varyingProperty('vec4', 'vTnDane'), vUV = varyingProperty('vec2', 'vTnUV');
  const plan = varyingProperty('vec2', 'vTnPlan');
  const korona = varyingProperty('vec4', 'vKorona');
  const nasiono = varyingProperty('float', 'vTnNasiono');
  const nadGruntem = varyingProperty('float', 'vTnWys');
  const vertexNode = Fn(() => {
    const adres = attribute('iTnBaza', 'uint').add(instanceIndex.mul(uint(dom ? 2 : 3))).toVar();
    const a = instancje.element(adres).toVar(), b = instancje.element(adres.add(uint(1))).toVar();
    const g = positionGeometry;
    if (dom) {
      // Pozycja w geometrii indeksującej: początek poziomu + nr wierzchołka,
      // liczba wierzchołków modelu. Żadnego losowania bryły przy zmianie LOD.
      const k = int(g.x.add(b.x.mul(g.y)));
      const v = modele.element(k).toVar();
      const f = odpakujTN(v.w);
      vP.assign(v.xyz);
      vNL.assign(f.normalna);
      vUV.assign(f.uv);
      // Przenosimy numer całkowity. Przed haszem zaokrąglamy go ponownie:
      // interpolacja perspektywiczna gubi ostatnie bity nawet przy stałym ziarnie.
      vDane.assign(vec4(b.xyz, floor(fract(a.x.mul(0.031).add(a.y.mul(0.072))).mul(1024))));
    } else {
      const c = instancje.element(adres.add(uint(2))).toVar();
      if (drzewa) {
        const d = wierzcholekDrzewa(g, normalGeometry, a, b);
        vP.assign(d.p);
        vNL.assign(d.n);
        nadGruntem.assign(vP.z);
        korona.assign(d.dane);
      } else {
        nasiono.assign(floor(fract(b.x.mul(0.618)).mul(1024)));
        const p = g.mul(b.xyz).toVar();
        const rodzaj = c.x.mod(16).toVar();
        const sciecie = rodzaj.equal(15).select(0, p.y.mul(mix(c.z, c.w, g.x.add(0.5))));
        vP.assign(vec3(p.x.add(sciecie), p.y, p.z.add(g.x.mul(b.w))));
        nadGruntem.assign(rodzaj.equal(15).select(p.z.add(c.z), rodzaj.equal(8).select(29,
          rodzaj.greaterThanEqual(13).select(14, rodzaj.equal(1).select(p.z, 0)))));
        vNL.assign(normalGeometry);
      }
      vUV.assign(b.xy);
      vDane.assign(vec4(c.x, floor(c.y.div(65536)), floor(c.y.div(256)).mod(256), c.y.mod(256)));
    }
    const cs = cos(a.w).toVar(), sn = sin(a.w).toVar();
    const st = a.xy.add(vec2(vP.x.mul(cs).sub(vP.y.mul(sn)), vP.x.mul(sn).add(vP.y.mul(cs)))).toVar();
    const r = U.uFloorDims.z;
    const ang = st.x.div(r).toVar();
    const er = vec2(cos(ang), sin(ang)).toVar();
    const et = vec2(er.y.negate(), er.x);
    const nx = vNL.x.mul(cs).sub(vNL.y.mul(sn));
    const ny = vNL.x.mul(sn).add(vNL.y.mul(cs));
    vN.assign(vec3(er.mul(vNL.z).add(et.mul(nx)), ny));
    plan.assign(st.div(U.uFloorDims.xy));
    const pos = vec3(er.mul(r.add(a.z).add(vP.z)), U.uFloorLine.y.add(st.y)).toVar();
    rel.assign(pos.sub(U.uCamLocal));
    return H.haloProjectRel(rel);
  })();
  const fragmentNode = Fn(() => {
    const P = rel.add(U.uCamLocal).toVar(), N = normalize(vN).toVar();
    const up = normalize(vec3(P.xy, 0)).toVar(), L = U.uSunDir;
    const kat = dot(up, L).toVar();
    const vis = H.haloSunVisibility(P, L).toVar();
    const dzien = H.haloLuma(H.haloPlanetTransmit(P, L)).mul(smoothstep(-0.02, 0.12, dot(up, H.haloSunRay(P, L)))).toVar();
    const noc = dzien.oneMinus().mul(U.uLayers.y).mul(U.uNightLights).toVar();
    const oko = normalize(rel.negate()).toVar();
    let powierzchnia;
    if (dom) {
      powierzchnia = fasada(vP, vNL, fasady.sample(vUV).toVar(), vDane, noc, oko, N, up, dzien, L, vis);
    } else if (drzewa) {
      powierzchnia = powierzchniaDrzewa(vP, vNL, vUV, vDane, korona, N, oko, L, dzien, noc);
    } else {
      const c = vDane.yzw.div(255).toVar();
      const kolor = c.mul(c).mul(c.mul(0.26).add(0.74)).toVar();
      const ziarno = floor(nasiono.add(0.5)).div(1024);
      powierzchnia = nawierzchnia({ xy: vP.xy, z: vP.z, rozmiar: vUV, normalna: vNL, typ: vDane.x, kolor, noc, ziarno });
    }
    const wStrone = vec2(up.x.mul(L.y).sub(up.y.mul(L.x)), L.z);
    const wys = dom ? vP.z : nadGruntem;
    const cien = cienNa(plan, wStrone, kat, wys, U.uFloorDims.xy);
    const niebo = vec3(0.14, 0.18, 0.235).mul(dzien).mul(dot(up, N).mul(0.36).add(0.64));
    const wypelnienie = niebo.add(vec3(0.012, 0.019, 0.034)).mul(cien.mul(-0.24).add(1));
    const bezp = vis.mul(U.uSunColor).mul(max(0, dot(N, L))).mul(cien.mul(-0.87).add(1));
    const oswietlone = powierzchnia.albedo.mul(bezp.add(wypelnienie)).add(powierzchnia.emisja).toVar();
    if (!dom && !drzewa) {
      oswietlone.mulAssign(podszycie.styk(plan, length(P.xy).sub(U.uFloorDims.z), U.uFloorDims.xy, length(rel)).oneMinus());
      const typ = floor(vDane.x.add(0.5)).mod(16);
      const szklo = typ.equal(15).or(typ.equal(5)).select(1, 0);
      const krawedz = pow(clamp(dot(N, oko), 0, 1).oneMinus(), 3);
      const polysk = pow(max(dot(N, normalize(oko.add(L))), 0), 22);
      oswietlone.addAssign(vec3(0.085, 0.19, 0.29).mul(krawedz.mul(dzien).add(polysk.mul(vis).mul(3))).mul(szklo));
    }
    const mgla = exp(length(rel).mul(-1 / 28000)).oneMinus().mul(0.45);
    const powietrze = mix(vec3(0.002, 0.004, 0.009), vec3(0.36, 0.49, 0.64), dzien);
    return vec4(mix(oswietlone, powietrze, mgla), 1);
  })();
  return haloNodeMaterial(dom ? 'Terra Nova · TN2' : drzewa ? 'Terra Nova · drzewa' : 'Terra Nova · ulice', { vertexNode, fragmentNode }, {}, u);
}
