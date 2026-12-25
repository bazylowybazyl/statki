// Materiał Żniwiarzy, robotów i zakładów stałych (TSL): grafitowy pancerz i zużyta sygnałowa żółć. Panele, obtarcia, pył i pasy rysuje
// piksel w metrach bryły; wzory drobniejsze od kilku pikseli gasną. Ruch przegubów liczy wierzchołek z fazy obiektu i zegara.
import { DoubleSide, MeshBasicNodeMaterial, NodeMaterial } from 'three/webgpu';
import { Fn, If, abs, clamp, cos, cross, dFdx, dFdy, dot, exp, float, floor, fract, instanceIndex, int, length, max, min, mix, normalize, pow, sin, smoothstep, step, texture, uint, varyingProperty, vec2, vec3, vec4, vertexIndex } from 'three/tsl';
import { los } from '../miasto/planTSL.js';
import { swiatloPowierzchni } from '../miasto/materialRuin.js';
import { OGNIW, PACZKA_T, SLOW_W } from './dane.js';

export const K = Object.freeze({ GRAFIT: 0, ZOLTY: 1, STAL: 2, CIEMNY: 3, PASY: 4, GASIENICA: 5, TASMA: 6, STOP: 7, ZAR: 8, LAMPA: 9, WLEWEK: 10, BETON: 11, POMOST: 12, CZUJNIK: 13 });
const z16 = (a, gora) => int(gora ? a : a.shiftLeft(uint(16))).shiftRight(uint(16)), z8 = (a, i) => int(a.shiftLeft(uint(24 - i * 8))).shiftRight(uint(24)), u8 = (a, i) => a.shiftRight(uint(i * 8)).bitAnd(uint(255));
const widac = (px, okres) => smoothstep(okres * 0.55, okres * 0.16, px);
const szew = (x, okres, pol, px) => { const f = abs(fract(x.div(okres)).sub(0.5)); return smoothstep(float(0.5 - pol / okres).sub(px.div(okres)), float(0.5), f); };

const zmienne = () => ({ lok: varyingProperty('vec3', 'vMlok'), p: varyingProperty('vec3', 'vMp'), n: varyingProperty('vec3', 'vMn'), nb: varyingProperty('vec3', 'vMnb'), dane: varyingProperty('vec4', 'vMdane'), uv: varyingProperty('vec4', 'vMuv') });
const obrot = (v, os, kat) => { const c = cos(kat).toVar(), s = sin(kat).toVar(); return v.mul(c).add(cross(os, v).mul(s)).add(os.mul(dot(os, v).mul(float(1).sub(c)))); };

/** `B` = { wierzcholki, indeksy, obiekty (5 × vec4: środek + faza, X + prędkość, Y + skok ogniwa gąsienicy, Z + 0), czesci }, `lista` — (obiekt, paczka). */
export function wierzcholekMaszyn(B, lista, czas, v) {
  const para = lista.element(instanceIndex).toVar(), w = B.indeksy.element(para.y.mul(uint(PACZKA_T * 3)).add(vertexIndex)).mul(uint(SLOW_W)).toVar();
  const w0 = B.wierzcholki.element(w).toVar(), w2 = B.wierzcholki.element(w.add(uint(2))).toVar(), w3 = B.wierzcholki.element(w.add(uint(3))).toVar(), w4 = B.wierzcholki.element(w.add(uint(4))).toVar();
  const p = vec3(float(z16(w0, false)), float(z16(w0, true)), float(z16(B.wierzcholki.element(w.add(uint(1))), false))).div(128).toVar();
  const n = vec3(float(z8(w2, 0)), float(z8(w2, 1)), float(z8(w2, 2))).div(127).toVar(), ob = para.x.mul(uint(4)).toVar();
  const o0 = B.obiekty.element(ob).toVar(), oX = B.obiekty.element(ob.add(uint(1))).toVar(), oY = B.obiekty.element(ob.add(uint(2))).toVar(), oZ = B.obiekty.element(ob.add(uint(3))).toVar();
  const spocz = vec3(p).toVar(), czesc = u8(w3, 2).toVar(), ogniwo = int(u8(w3, 3)).toVar();
  If(czesc.greaterThan(uint(0)), () => {
    const faza = o0.w.mul(6.283).add(float(czesc).mul(2.39)).toVar();
    for (let i = OGNIW - 1; i >= 0; i--) If(ogniwo.greaterThan(int(i)), () => {
      const k = czesc.mul(uint(OGNIW)).add(uint(i)).mul(uint(2)).toVar(), sr = B.czesci.element(k).toVar(), os = normalize(B.czesci.element(k.add(uint(1))).xyz).toVar();
      // Ramię pracuje w cyklu: obrót, zejście, chwyt. Dalej niż ok. 12° od pozy z modelu siłowniki wychodzą z gniazd. Walce i wirniki
      // kręcą się stale.
      const t = czas.mul([0.23, 0.41, 0.53, 0.47][i]).add(faza).toVar();
      const ramie = sin(t).add(sin(t.mul(2.17).add(i)).mul(0.35)).mul([0.25, 0.1, 0.14, 0.14][i]);
      const kat = sr.w.lessThan(1.5).select(ramie, sr.w.lessThan(2.5).select(czas.mul(1.1).add(faza), sr.w.lessThan(3.5).select(czas.mul(23).add(faza), sr.w.lessThan(4.5).select(sin(t.mul(1.7)).mul(0.25), czas.mul(oX.w).div(2.7))))).toVar();
      p.assign(obrot(p.sub(sr.xyz), os, kat).add(sr.xyz)); n.assign(obrot(n, os, kat));
    });
  });
  const lok = o0.xyz.add(oX.xyz.mul(p.x)).add(oY.xyz.mul(p.y)).add(oZ.xyz.mul(p.z)).toVar();
  if (v) {
    v.lok.assign(lok); v.p.assign(spocz); v.nb.assign(vec3(float(z8(w2, 0)), float(z8(w2, 1)), float(z8(w2, 2))).div(127));
    v.n.assign(oX.xyz.mul(n.x).add(oY.xyz.mul(n.y)).add(oZ.xyz.mul(n.z)));
    v.dane.assign(vec4(float(u8(w3, 0)), float(u8(w3, 1)).div(255), max(0, float(z8(w2, 3))).div(127), o0.w));
    v.uv.assign(vec4(float(z16(w4, false)).div(16), float(z16(w4, true)).div(16), oX.w, oY.w));
  }
  return lok;
}

export function materialMaszyn(B, lista, szum, cien, u, pogoda) {
  const v = zmienne(), mat = new MeshBasicNodeMaterial({ toneMapped: false, side: DoubleSide });
  mat.name = 'Ziemia — maszyny'; mat.forceSinglePass = true;
  mat.positionNode = Fn(() => { const lok = wierzcholekMaszyn(B, lista, u.czas, v); pogoda.walka?.wierzcholek(lok); return lok; })();
  mat.colorNode = Fn(() => {
    const k = floor(v.dane.x.add(0.5)).toVar(), p = v.p.toVar(), nb = abs(v.nb).toVar(), px = max(length(dFdx(p)), length(dFdy(p))).toVar(), n = normalize(v.n).toVar(), lok = v.lok.toVar();
    // Rzut na najbliższą ścianę bryły: wzory leżą w metrach, bez rozciągania.
    const co = nb.z.greaterThan(max(nb.x, nb.y)).select(p.xy, nb.x.greaterThan(nb.y).select(p.yz, p.xz)).toVar();
    const s1 = texture(szum, co.div(29)).toVar(), s2 = texture(szum, co.div(6.1)).toVar(), s3 = texture(szum, co.div(1.1)).toVar(), zaciek = texture(szum, vec2(p.x.add(p.y).div(2.7), p.z.div(38))).toVar();
    const barwa = vec3(0.5).toVar(), metal = float(0).toVar(), chrop = float(0.6).toVar(), zar = vec3(0).toVar(), brud = float(1).toVar();
    const noc = smoothstep(0.35, -0.05, u.sun.z).toVar(), cienSam = float(1).sub(v.dane.y).toVar();
    // Płyty pancerza: duże pola 12 × 7 m i drobne włazy, każdy z lekko innym odcieniem.
    const pole = vec2(floor(co.x.div(12)), floor(co.y.div(7))).toVar(), ton = los(pole.x, pole.y, 3).toVar();
    const spoina = max(szew(co.x, 12, 0.09, px), szew(co.y, 7, 0.09, px)).mul(widac(px, 3)).add(max(szew(co.x, 3, 0.035, px), szew(co.y, 3.5, 0.035, px)).mul(widac(px, 0.7)).mul(step(0.45, ton)).mul(0.6)).toVar();
    If(k.equal(K.GRAFIT), () => { barwa.assign(vec3(0.064, 0.068, 0.074).mul(ton.mul(0.4).add(0.82))); metal.assign(0.35); chrop.assign(0.5); })
      .ElseIf(k.equal(K.ZOLTY), () => { barwa.assign(mix(vec3(0.5, 0.285, 0.03), vec3(0.56, 0.345, 0.055), ton).mul(s1.r.mul(0.3).add(0.84))); chrop.assign(0.5); })
      .ElseIf(k.equal(K.STAL), () => { barwa.assign(vec3(0.36, 0.35, 0.335)); metal.assign(0.85); chrop.assign(0.3); })
      .ElseIf(k.equal(K.CIEMNY), () => { barwa.assign(vec3(0.026, 0.026, 0.028)); chrop.assign(0.75); })
      .ElseIf(k.equal(K.PASY), () => {
        const f = fract(co.x.add(co.y).div(4.4)), w = widac(px, 4.4);
        barwa.assign(mix(vec3(0.29, 0.17, 0.026), mix(vec3(0.03, 0.029, 0.028), vec3(0.62, 0.36, 0.03), smoothstep(float(0.5).sub(px.div(4.4)), float(0.5).add(px.div(4.4)), abs(f.sub(0.5)).mul(2))), w));
      }).ElseIf(k.equal(K.GASIENICA), () => {
        // Ogniwa gąsienicy wędrują wzdłuż pętli z prędkością maszyny. Skok ogniwa (uv.w) jest inny u robota i u Żniwiarza.
        const f = fract(v.uv.x.sub(u.czas.mul(v.uv.z)).div(v.uv.w)).toVar(), w = smoothstep(v.uv.w.mul(0.55), v.uv.w.mul(0.16), px).toVar(), ostroga = smoothstep(0.1, 0.2, f).mul(smoothstep(0.62, 0.5, f));
        barwa.assign(mix(vec3(0.05, 0.047, 0.044), mix(vec3(0.018), vec3(0.085, 0.08, 0.074), ostroga), w)); metal.assign(0.5); chrop.assign(0.55);
        barwa.assign(mix(barwa, vec3(0.3, 0.29, 0.27), smoothstep(0.3, 0.36, f).mul(smoothstep(0.44, 0.38, f)).mul(w).mul(0.5)));
      }).ElseIf(k.equal(K.TASMA), () => {
        const q = vec2(v.uv.x.sub(u.czas.mul(2.2)), v.uv.y), a = texture(szum, q.div(11)).toVar(), b = texture(szum, q.div(3.4)).toVar();
        barwa.assign(mix(vec3(0.05, 0.048, 0.045), vec3(0.36, 0.335, 0.295).mul(b.r.mul(0.8).add(0.45)), smoothstep(0.42, 0.52, a.b.mul(0.6).add(b.g.mul(0.4))))); chrop.assign(0.9); brud.assign(0.3);
      }).ElseIf(k.equal(K.STOP), () => {
        const a = texture(szum, p.xy.div(23).add(vec2(u.czas.mul(0.011), u.czas.mul(-0.007)))).toVar(), b = texture(szum, p.xy.div(7).add(vec2(u.czas.mul(-0.02), u.czas.mul(0.013))));
        const t = clamp(a.r.mul(0.6).add(b.g.mul(0.5)).add(0.08), 0, 1).toVar();
        barwa.assign(vec3(0.02)); // Biały rdzeń, pomarańczowa ciecz, czerwieniejąca skorupa.
        zar.assign(mix(mix(vec3(0.34, 0.03, 0.004), vec3(2.3, 0.62, 0.075), smoothstep(0.28, 0.5, t)), vec3(4.6, 2.3, 0.7), smoothstep(0.6, 0.86, t))); brud.assign(0);
      }).ElseIf(k.equal(K.ZAR), () => {
        const f = abs(fract(p.z.div(1.6)).sub(0.5)).toVar(), w = widac(px, 1.6), kr = mix(0.5, smoothstep(0.2, 0.3, f), w);
        barwa.assign(vec3(0.05, 0.04, 0.036)); zar.assign(vec3(2.5, 0.62, 0.09).mul(kr).mul(sin(u.czas.mul(1.9).add(p.x.mul(0.2)).add(v.dane.w.mul(20))).mul(0.16).add(0.84))); brud.assign(0.2);
      }).ElseIf(k.equal(K.LAMPA), () => { barwa.assign(vec3(0.6)); zar.assign(vec3(1.05, 1.16, 1.3).mul(mix(1.1, 4.2, noc))); brud.assign(0); })
      .ElseIf(k.equal(K.WLEWEK), () => { barwa.assign(vec3(0.5, 0.5, 0.49).mul(los(floor(p.x.div(2.4)), floor(p.y.div(2.4)), floor(p.z.div(1.4))).mul(0.4).add(0.7))); metal.assign(0.9); chrop.assign(0.28); brud.assign(0.4); })
      .ElseIf(k.equal(K.BETON), () => { barwa.assign(vec3(0.36, 0.342, 0.305).mul(s2.r.mul(0.5).add(0.72))); chrop.assign(0.9); brud.assign(0.5); })
      .ElseIf(k.equal(K.POMOST), () => {
        const w = widac(px, 0.9), kr = max(step(0.7, fract(co.x.div(0.45))), step(0.7, fract(co.y.div(0.9))));
        barwa.assign(mix(vec3(0.085, 0.083, 0.08), mix(vec3(0.022), vec3(0.17, 0.165, 0.155), kr), w)); metal.assign(0.5); chrop.assign(0.5);
      }).Else(() => { barwa.assign(vec3(0.1, 0.05, 0.01)); zar.assign(vec3(3.4, 1.45, 0.2).mul(step(0.35, fract(u.czas.mul(0.6).add(v.dane.w.mul(7)))).mul(0.85).add(0.15))); brud.assign(0); });

    const pancerz = k.lessThan(1.5).or(k.equal(K.PASY)).toVar();
    // Obtarcia: na fazach farba zeszła do metalu, na dużych płytach odpryski w kępach.
    const goly = clamp(smoothstep(0.3, 0.75, v.dane.z.mul(0.75).add(s2.r.sub(0.5).mul(1.1)).add(s3.g.sub(0.5).mul(0.5))).mul(step(0.02, v.dane.z)).add(smoothstep(0.69, 0.74, s2.g.mul(0.6).add(s1.a.mul(0.4))).mul(widac(px, 2)).mul(0.8)), 0, 1).mul(pancerz.select(float(1), float(0))).toVar();
    barwa.assign(mix(barwa, mix(vec3(0.33, 0.315, 0.29), vec3(0.17, 0.088, 0.05), s3.r), goly.mul(0.72))); metal.assign(mix(metal, 0.6, goly.mul(0.6)));
    barwa.mulAssign(float(1).sub(spoina.mul(k.equal(K.GRAFIT).select(float(0.5), k.equal(K.ZOLTY).select(float(0.24), float(0))))));
    // Smar i sadza ściekają z góry, a pył osiada na płaskich płytach i od dołu kadłuba.
    barwa.mulAssign(float(1).sub(smoothstep(0.5, 0.78, zaciek.g).mul(0.38).mul(float(1).sub(nb.z)).mul(brud)));
    const kurz = clamp(smoothstep(0.55, 0.95, n.z).mul(s1.r.mul(0.7).add(s2.b.mul(0.3)).add(0.04)).mul(0.85).add(smoothstep(24, 0, p.z.add(s1.g.mul(16)).sub(6)).mul(0.55)), 0, 0.85).mul(brud).toVar();
    barwa.assign(mix(barwa, vec3(0.31, 0.258, 0.198), kurz)); metal.mulAssign(float(1).sub(kurz)); chrop.assign(mix(chrop, 0.95, kurz));

    const V = normalize(vec3(0, 0, u.wys).sub(lok)).toVar(), rozp = barwa.mul(float(1).sub(metal.mul(0.8))).toVar(), f0 = mix(vec3(0.04), barwa, metal).toVar();
    // Odblask Słońca z sufitem pod progiem poświaty i odbicie nieba: metal bez niego wychodzi czarny.
    const polysk = sl => {
      const h = normalize(V.add(u.sun)), a = chrop.mul(chrop).max(0.02), a2 = a.mul(a), nh = max(dot(n, h), 0), q = nh.mul(nh).mul(a2.sub(1)).add(1), D = a2.div(q.mul(q).mul(3.1416));
      const fr = pow(float(1).sub(max(dot(n, V), 0)), 5).mul(float(1).sub(chrop)).mul(0.6), r = V.negate().add(n.mul(dot(n, V).mul(2))), niebo = mix(vec3(0.2, 0.17, 0.13), vec3(0.34, 0.42, 0.54), smoothstep(-0.15, 0.5, r.z));
      const s = f0.mul(min(D.mul(0.25), 5)).mul(max(dot(n, u.sun), 0)).mul(sl).mul(vec3(1.17, 0.99, 0.77)).mul(1.3);
      return min(s, vec3(0.7)).add(niebo.mul(f0.add(fr)).mul(v.dane.y).mul(0.85));
    };
    return swiatloPowierzchni({ lok, n, ao: v.dane.y, barwa: rozp, zar: zar.mul(mix(1, 0.92, cienSam)), polysk }, u, cien, pogoda);
  })();
  return mat;
}
export function materialCieniaMaszyn(B, lista, u, cien, nr) {
  const mat = new NodeMaterial(), z = varyingProperty('float', 'vMcien');
  mat.name = 'Ziemia — cień maszyn ' + nr; mat.side = DoubleSide; mat.forceSinglePass = true; mat.lights = false; mat.fog = false;
  mat.vertexNode = Fn(() => { const r = cien.rzut(nr, wierzcholekMaszyn(B, lista, u.czas, null)); z.assign(r.wartosc); return r.clip; })();
  mat.fragmentNode = Fn(() => vec4(z, 0, 0, 1))();
  return mat;
}
