// dema/pojazdy-miasta/podloze.js
//
// POJAZDY MIASTA — ślad pojazdu na jezdni, dwa rysunki na wszystkie widoczne. Najpierw światła: reflektory przed maską,
// czerwona poświata z tyłu, sygnały, plama pod latającym. Potem cień: miękki styk pod podwoziem i cień od słońca liczony
// wzorem (bez przerysowywania mapy cienia całego miasta przy każdym ruchu). Cień idzie drugi, żeby cudze reflektory nie
// rozjaśniały miejsca pod autem. Latające kładą cień na ziemi pod sobą, przesunięty wysokością.
import * as THREE from 'three/webgpu';
import {
  Fn, abs, clamp, cos, diffuseColor, dot, exp, float, floor, fract, instanceIndex, length, max, min, mix, modelViewMatrix, normalLocal, output, positionGeometry, sin, smoothstep, step, storage,
  uint, uniform, uniformArray, varyingProperty, vec2, vec3, vec4
} from 'three/tsl';
import { REKORD } from './dane.js';

const ZNAK_PLAMA = vec3(0.10, 0.52, 1.0);
const bit = (s, k) => fract(floor(s.div(2 ** k).add(0.001)).mul(0.5)).mul(2.0).round();

/** `wymiary`: na model (pół długości, pół szerokości, wysokość, 1 — latający), `srodek`: (przesunięcie środka wzdłuż osi, 1 — chodzący: ma własny cień w `cienRobotow.js`, tu nic nie rysuje, wysokość lamp roboczych ciężkiej maszyny albo 0),
 * `osie`: (x osi przedniej i tylnej od środka, rozstaw kół od osi pojazdu, promień koła),
 * `gondole`: trzy wpisy na model (x od środka, y, 10 × promień wirnika [cm] + wysokość jako część całości, promień cienia; 0 — brak),
 * `kabiny`: (wysokość dołu nadwozia jako część całości, długość i szerokość kabiny jako część całości, jej przesunięcie [m]). */
export function utworzPodloze({ rekordy, pojemnosc, wymiary, srodek, kabiny, gondole, osie, U }) {
  const P = { uSlonce: uniform(new THREE.Vector3(0.4, -0.5, 0.75)), uCienSlonca: uniform(1), uCienPod: uniform(0.66), uMocWiazki: uniform(0.17), uSwiatloSlonca: uniform(0.6) };
  const REK = storage(rekordy, 'vec4', pojemnosc * REKORD / 4).toReadOnly().setName('pojazdyRekordy');
  const uWym = uniformArray(wymiary.map((w, i) => new THREE.Vector4(w[0], w[1], w[2], w[3])), 'vec4').setName('pojazdyWymiary');
  const uSr = uniformArray(wymiary.map((w, i) => new THREE.Vector4(srodek[i][0], 1 - srodek[i][1], srodek[i][2] ?? 0, 0)), 'vec4').setName('pojazdySrodki');
  const uKab = uniformArray(kabiny.map((w) => new THREE.Vector4(...w)), 'vec4').setName('pojazdyKabiny');
  const uOsie = uniformArray(osie.map((w) => new THREE.Vector4(...w)), 'vec4').setName('pojazdyOsie');
  const uGon = uniformArray(gondole.map((w) => new THREE.Vector4(...w)), 'vec4').setName('pojazdyGondole');
  const vP = varyingProperty('vec2', 'vPdP'), vD = varyingProperty('vec4', 'vPdD'), vW = varyingProperty('vec4', 'vPdW'), vS = varyingProperty('vec3', 'vPdS'), vK = varyingProperty('vec4', 'vPdK');

  const poza = (swiatlo) => Fn(() => {
    const idx = instanceIndex.mul(uint(REKORD / 4)); const r0 = REK.element(idx).toVar(), r1 = REK.element(idx.add(uint(1))).toVar(), r2 = REK.element(idx.add(uint(2))).toVar(), r3 = REK.element(idx.add(uint(3))).toVar();
    const im = uint(r3.w.add(0.5)), w = uWym.element(im).toVar(), sx = uSr.element(im).x, lampy = uSr.element(im).y, lot = w.w.toVar(), h = r1.w.mul(lot).toVar();
    const ck = cos(r0.w).toVar(), sk = sin(r0.w).toVar();
    // przesunięcie cienia od słońca na metr wysokości, w układzie pojazdu
    const nd = P.uSlonce.xy.div(max(P.uSlonce.z, 0.12)).negate().toVar(), pr = vec2(nd.x.mul(ck).add(nd.y.mul(sk)), nd.y.mul(ck).sub(nd.x.mul(sk))).mul(P.uCienSlonca).toVar();
    const d0 = pr.mul(h).toVar(), d1 = pr.mul(h.add(w.z)).toVar(), poz = bit(r2.z, 0), blisko = float(1).sub(smoothstep(110.0, 420.0, modelViewMatrix.mul(vec4(r0.xyz, 1)).z.negate())), gl = bit(r2.z, 1).mul(U.uNoc).mul(lampy).mul(float(1).sub(lot)).mul(blisko.mul(0.62).add(0.38)).toVar(), syg = bit(r2.z, 5).mul(U.uNoc.mul(0.8).add(0.2)).mul(float(1).sub(lot)).toVar(), tyl = poz.mul(U.uNoc).mul(lampy).mul(float(1).sub(lot)).mul(bit(r2.z, 2).mul(1.6).add(0.45)).toVar();
    const lad0 = bit(r2.z, 1).mul(U.uNoc).mul(lot).mul(float(1).sub(smoothstep(10.0, 48.0, h))).toVar();      // reflektor w dół przy niskim locie
    // prostokąt obejmuje tylko to, co rysuje dany przebieg; bez świateł zwija się do punktu
    const zero = float(0), jgl = step(0.01, gl), jsy = step(0.01, syg), jty = step(0.01, tyl), jla = step(0.01, lad0), mar = h.mul(0.05).add(0.7);
    const zas = jla.mul(h.mul(0.40).add(3.2)), jest = max(max(jgl, jsy), max(jty, jla));
    const x0 = swiatlo ? w.x.negate().sub(max(max(jty.mul(3.2), jsy.mul(5.0)), zas)).mul(jest) : min(min(d0.x, d1.x), 0.0).sub(w.x).sub(mar).sub(lot.mul(1.9)), x1 = swiatlo ? w.x.add(max(max(jgl.mul(14.5), jsy.mul(5.0)), zas)).mul(jest) : max(max(d0.x, d1.x), 0.0).add(w.x).add(mar).add(lot.mul(1.9));
    const bok = max(max(jgl.mul(3.6), jsy.mul(5.0)), max(zas, zero.add(0.6))), y0 = swiatlo ? w.y.add(bok).mul(jest).negate() : min(min(d0.y, d1.y), 0.0).sub(w.y).sub(mar).sub(lot.mul(1.9)), y1 = swiatlo ? w.y.add(bok).mul(jest) : max(max(d0.y, d1.y), 0.0).add(w.y).add(mar).add(lot.mul(1.9));
    const q = positionGeometry.xy.add(0.5), p = vec2(mix(x0, x1, q.x), mix(y0, y1, q.y)).mul(lampy).toVar();
    // chodzący przy pracy (ruch 3): błyski łuku na ziemi przed nim
    const spaw = float(1).sub(lampy).mul(step(2.5, r1.w)).mul(step(r1.w, 3.5)).mul(clamp(r3.x, 0.0, 1.0)).mul(step(uSr.element(im).z, 0.01)).toVar(); if (swiatlo) p.assign(mix(p, q.sub(0.5).mul(4.2).add(vec2(0.85, 0)), step(0.01, spaw)));
    // ciężka maszyna nocą: plama lamp roboczych przed nią, szeroka jak wysokość lamp, i słaby odblask obręczy pod nią
    const lampaZ = uSr.element(im).z.mul(bit(r2.z, 1)).mul(U.uNoc).toVar(); if (swiatlo) p.assign(mix(p, q.sub(0.5).mul(lampaZ.mul(3.4)).add(vec2(lampaZ.mul(0.45), 0)), step(0.01, lampaZ)));
    normalLocal.assign(vec3(0, 0, 1)); vP.assign(p); vD.assign(vec4(d0, d1)); vW.assign(vec4(w.x, w.y, gl, tyl)); vS.assign(vec3(lot, h, spaw.sub(lampaZ))); vK.assign(vec4(r3.w, syg, U.uCzas.add(r3.z.mul(7.31)), lad0));
    const lx = p.x.add(sx);
    // jeżdżące leżą na pochyłości razem z autem; latające na płaskiej ziemi pod sobą
    return vec3(r0.x.add(lx.mul(ck)).sub(p.y.mul(sk)), r0.y.add(lx.mul(sk)).add(p.y.mul(ck)), r0.z.sub(h).add(0.035).add(lx.mul(sin(r1.x)).mul(float(1).sub(lot))));
  });

  // materiał rozproszony i biały, żeby `output` mówiło, ile słońca naprawdę tu dochodzi: w cieniu budynku cienia auta nie ma.
  // Dolny próg to światło samego nieba: bez niego w głębokim cieniu zostaje słaby cień od Słońca, którego tam nie ma
  const m = new THREE.MeshLambertNodeMaterial({ color: 0xffffff }), sw = new THREE.MeshBasicNodeMaterial(); m.name = 'pojazdy: cień na jezdni'; sw.name = 'pojazdy: światła na jezdni';
  // mgła planety dopisuje barwę do wyjścia cienia: waży ją alfa, inaczej z daleka widać jasne prostokąty
  for (const q of [m, sw]) {
    q.transparent = true; q.depthWrite = false; q.map = null; q.alphaMap = null; q.fog = false; q.polygonOffset = true; q.polygonOffsetFactor = -2; q.polygonOffsetUnits = -8;
    q.blending = THREE.CustomBlending; q.blendEquation = THREE.AddEquation; q.blendSrc = q === m ? THREE.SrcAlphaFactor : THREE.OneFactor; q.blendDst = q === m ? THREE.OneMinusSrcAlphaFactor : THREE.OneFactor; q.blendSrcAlpha = THREE.ZeroFactor; q.blendDstAlpha = THREE.OneFactor;
  }
  m.positionNode = poza(false)(); sw.positionNode = poza(true)();
  const pudlo = (p, bx, by, r) => { const q = abs(p).sub(vec2(bx, by)).add(r); return length(max(q, vec2(0))).add(min(max(q.x, q.y), 0.0)).sub(r); };
  m.outputNode = Fn(() => {
    const p = vP.toVar(), bx = vW.x, by = vW.y, lot = vS.x, h = vS.y;
    // styk: światło nieba nie dochodzi pod podwozie
    const s0 = pudlo(p, bx, by, 0.45).toVar(), pod = float(1).sub(smoothstep(-0.55, 0.26, s0)).mul(P.uCienPod).mul(float(1).sub(lot));
    // słońce: dół nadwozia i węższa kabina, każde jako pudło przeciągnięte wzdłuż cienia (wielokąt wypukły, sześć boków)
    const kab = uKab.element(uint(vK.x.add(0.5))).toVar(), dd = vD.zw.sub(vD.xy).toVar();
    const zmax = (a, b) => min(max(a, b), -0.42).add(length(max(vec2(a, b).add(0.42), vec2(0))));   // większa z dwóch z zaokrąglonym rogiem
    const przec = (q, ax, ay, d) => { const l = length(d).add(1e-4), nx = d.y.div(l), ny = d.x.div(l).negate(), ob = abs(nx).mul(ax).add(abs(ny).mul(ay)), w = nx.mul(q.x).add(ny.mul(q.y)); return zmax(zmax(max(q.x.sub(max(d.x, 0.0)), q.x.negate().add(min(d.x, 0.0))).sub(ax), max(q.y.sub(max(d.y, 0.0)), q.y.negate().add(min(d.y, 0.0))).sub(ay)), abs(w).sub(ob)); };
    const naj = float(0).toVar(); naj.assign(min(przec(p.sub(vD.xy), bx.mul(0.985), by.mul(0.97), dd.mul(kab.x)), przec(p.sub(vD.xy).sub(vec2(kab.w, 0)), bx.mul(kab.y), by.mul(kab.z), dd)));
    // kanały wirników: do trzech par na model, każdy na swojej wysokości; środek jaśniejszy, bo przepuszcza światło
    const kan = float(9).toVar(), srodek = float(0).toVar();
    for (let k = 0; k < 3; k++) { const g = uGon.element(uint(vK.x.add(0.5)).mul(uint(3)).add(uint(k))), cm = floor(g.z.div(10)), sr = mix(vD.xy, vD.zw, g.z.sub(cm.mul(10))), q = p.sub(sr), dg = length(vec2(q.x.sub(g.x), abs(q.y).sub(g.y))).sub(g.w), jest = step(0.01, g.w); kan.assign(mix(kan, min(kan, dg), jest)); srodek.assign(max(srodek, float(1).sub(smoothstep(-0.16, -0.02, dg.add(g.w).sub(cm.mul(0.01)))).mul(jest))); }
    // brzeg cienia: przy progu ostry, z oddaleniem od auta coraz miększy
    const wzd = clamp(p.sub(vD.xy).dot(dd).div(dd.dot(dd).add(0.01)), 0.0, 1.2), roz = h.mul(0.045).add(wzd.mul(0.055)).add(0.03);
    const zas0 = float(1).sub(smoothstep(roz.negate(), roz, naj)), sl = max(zas0, float(1).sub(smoothstep(roz.negate(), roz, kan)).mul(float(1).sub(srodek.mul(0.45)))).mul(P.uCienSlonca).mul(smoothstep(0.42, 0.95, output.g.div(P.uSwiatloSlonca))).mul(float(1).sub(U.uNoc)).mul(mix(float(0.66), float(0.66).div(h.mul(0.02).add(1)), lot));
    // ciemny styk pod każdą oponą
    const os = uOsie.element(uint(vK.x.add(0.5))), py = abs(p.y).sub(os.z).div(os.w.mul(0.42)), sx1 = p.x.sub(os.x).div(os.w.mul(0.62)), sx2 = p.x.sub(os.y).div(os.w.mul(0.62));
    const opony = exp(sx1.mul(sx1).negate()).add(exp(sx2.mul(sx2).negate())).mul(exp(py.mul(py).negate())).mul(0.90).mul(float(1).sub(lot));
    const a = float(1).sub(float(1).sub(pod).mul(float(1).sub(sl)).mul(float(1).sub(clamp(opony, 0.0, 0.92))));
    // planeta dokłada do wyjścia światło lamp i ognia razy barwa powierzchni, a cień ma zostać czarny
    diffuseColor.rgb.assign(vec3(0));
    return vec4(vec3(0), clamp(a, 0.0, 0.95));
  })();
  sw.outputNode = Fn(() => {
    const p = vP.toVar(), bx = vW.x, by = vW.y, h = vS.y;
    // reflektory: dwa wydłużone kliny przed maską i rozlane światło tuż przy zderzaku; z tyłu wąska czerwona poświata
    const xf = p.x.sub(bx).toVar(), sz = xf.max(0.0).mul(0.185).add(0.50), w1 = p.y.sub(by.mul(0.55)).div(sz), w2 = p.y.add(by.mul(0.55)).div(sz);
    const wz = exp(w1.mul(w1).negate()).add(exp(w2.mul(w2).negate())), zas = smoothstep(-0.05, 1.5, xf).mul(float(1).sub(smoothstep(3.0, 13.6, xf))).mul(float(3.2).div(xf.max(0.0).add(2.6))), przed = smoothstep(-0.15, 0.20, xf).mul(exp(xf.max(0.0).mul(-0.62))).mul(exp(p.y.div(by.mul(1.10)).pow2().pow2().negate())).mul(1.05);
    const xt = p.x.add(bx).negate(), ct = exp(p.y.div(by.mul(0.95)).pow2().negate()).mul(smoothstep(-0.25, 0.25, xt)).mul(exp(xt.max(0.0).mul(-1.35)));
    // sygnał uprzywilejowanego: czerwień i błękit na zmianę dookoła pojazdu
    const fz = fract(vK.z.mul(1.25)), rs = length(vec2(p.x.div(bx.add(3.4)), p.y.div(by.add(3.6)))), ks = float(1).sub(smoothstep(0.25, 1.0, rs)).mul(vK.y);
    const sygn = vec3(0.04, 0.16, 1.0).mul(exp(fz.sub(0.14).mul(9.0).pow2().negate())).add(vec3(1.0, 0.03, 0.02).mul(exp(fz.sub(0.64).mul(9.0).pow2().negate()))).mul(ks).mul(0.34);
    const suma = vec3(1.0, 0.92, 0.78).mul(wz.mul(zas).add(przed)).mul(vW.z).mul(P.uMocWiazki).add(vec3(1.0, 0.045, 0.03).mul(ct).mul(vW.w).mul(P.uMocWiazki).mul(0.60)).add(sygn);
    // łuk: to samo migotanie co płomień palnika w materiale robota
    const luk = vec3(0.62, 0.82, 1.0).mul(exp(dot(p.sub(vec2(0.85, 0)), p.sub(vec2(0.85, 0))).mul(-1.25))).mul(max(vS.z, 0.0)).mul(sin(vK.z.mul(61.0)).mul(sin(vK.z.mul(37.0).add(1.3))).mul(0.45).add(0.75)).mul(mix(float(0.05), float(0.34), U.uNoc));
    const rl = h.mul(0.20).add(1.5), dl = length(p.sub(vec2(bx.mul(0.35), 0))).div(rl), lad = exp(dl.mul(dl).negate().mul(1.6)).mul(vK.w).mul(float(0.16).div(h.mul(0.05).add(1.0)));
    const zl = max(vS.z.negate(), 0.0), jl = step(0.01, zl), od = length(p.sub(vec2(zl.mul(0.62), 0)).div(vec2(1.0, 1.12))).div(zl.add(1e-3)), po = length(p).div(zl.mul(0.62).add(1e-3));
    const robocze = vec3(1.0, 0.93, 0.80).mul(exp(od.mul(od).mul(-2.1))).mul(0.17).add(ZNAK_PLAMA.mul(exp(po.mul(po).mul(-1.6))).mul(0.030)).mul(jl);
    return vec4(suma.add(vec3(1.0, 0.95, 0.86).mul(lad)).add(luk).add(robocze), 1);
  })();
  return { material: m, swiatla: sw, U: P };
}
