// dema/pojazdy-miasta/cienRobotow.js
//
// ROBOTY CHODZĄCE — cień na chodniku, jeden rysunek na wszystkie. Sylwetka jest prawdziwa: wierzchołek czyta z tabeli klatek miejsca stawów w tej chwili
// ruchu, rzuca je na ziemię wzdłuż promieni Słońca, a piksel liczy odległość od kości i obręczy. Pod stopami ciemny styk, który znika, gdy stopa idzie w górę.
// Mapa cienia miasta stoi, a w cieniu budynku (`output` białego materiału) cienia robota nie ma, jak u aut i pieszych (`podloze.js`).
import * as THREE from 'three/webgpu';
import {
  Fn, If, abs, clamp, cos, cross, diffuseColor, dot, exp, float, floor, fract, instanceIndex, length, max, min, mix, mod, normalLocal, normalize, output, positionGeometry, sin, packSnorm2x16, smoothstep, step, storage, tan,
  uint, uniformArray, unpackSnorm2x16, uvec4, varyingProperty, vec2, vec3, vec4
} from 'three/tsl';
import { KROK_MODELU, MAKS_CZESCI, REKORD, SW } from './dane.js';

/** Stawy sylwetki w kolejności numerów: noga i ręka lewa, noga i ręka prawa, tułów, głowa. */
const STAWY = ['udoL', 'golenL', 'stopaL', 'ramieL', 'przedL', 'dlonL', 'udoP', 'golenP', 'stopaP', 'ramieP', 'przedP', 'dlonP', 'tulow', 'glowa'];
/** Wektory na model: numery czternastu stawów, 1 dla chodzącego i (pół szerokości obręczy w przód; 0 — bez obręczy). */
export const NA_MODEL = 5;
export function stawyModeli(modele) {
  return modele.flatMap((m) => {
    if (m.rodzaj !== 'chodzacy' || !m.klatki) return Array.from({ length: NA_MODEL }, () => [0, 0, 0, 0]);
    const kosci = m.czesci.filter((c) => c.ruch === 6).map((c) => c.nazwa), n = STAWY.map((s) => { const i = kosci.indexOf(s); if (i < 0) throw new Error(`${m.nazwa}: brak kości ${s}`); return 2 * i; }), o = m.obrecz;
    return [n.slice(0, 4), n.slice(4, 8), n.slice(8, 12), [n[12], n[13], 1, 2 * kosci.length], [o ? o.rx : 0, 0, 0, 0]];
  });
}

export function utworzCienRobotow({ rekordy, czesci, klatki, pojemnosc, modele, U, P }) {
  const REK = storage(rekordy, 'vec4', pojemnosc * REKORD / 4).toReadOnly().setName('pojazdyRekordy'), CZ = storage(czesci, 'vec4', modele.length * KROK_MODELU).toReadOnly().setName('pojazdyCzesci'), KL = storage(klatki, 'vec4', klatki.count).toReadOnly().setName('pojazdyKlatki');
  const uSt = uniformArray(stawyModeli(modele).map((w) => new THREE.Vector4(...w)), 'vec4').setName('pojazdyStawy');
  // punkty są te same na całym prostokącie, więc idą spakowane po dwa w liczbie całkowitej: karta przyjmuje najwyżej 16 wartości między etapami, a sześć bierze światło sceny
  const V = Array.from({ length: 4 }, (_, i) => varyingProperty('uvec4', 'vRc' + i)), vP = varyingProperty('vec3', 'vRcP'), ZASIEG = 8, wloz = (v) => packSnorm2x16(clamp(v.div(ZASIEG), -1.0, 1.0)), wyjmij = (u) => unpackSnorm2x16(u).mul(ZASIEG);
  const pozycja = Fn(() => {
    const idx = instanceIndex.mul(uint(REKORD / 4)), r0 = REK.element(idx).toVar(), r1 = REK.element(idx.add(uint(1))).toVar(), r2 = REK.element(idx.add(uint(2))).toVar(), r3 = REK.element(idx.add(uint(3))).toVar();
    const im = uint(r3.w.add(0.5)).toVar(), nr = im.mul(uint(NA_MODEL)), S = [0, 1, 2, 3, 4].map((k) => uSt.element(nr.add(uint(k))).toVar()), wynik = vec3(0, 0, -1e4).toVar();
    normalLocal.assign(vec3(0, 0, 1));
    // reszta pojazdów zwija się do punktu pod ziemią; robot w budowli ma płaską podłogę, a zamiast pochylenia niesie zasięg cienia od stóp [m]
    const wBudowli = fract(floor(r2.z.div(SW.wBudowli).add(0.001)).mul(0.5)).mul(2.0).toVar(), zasieg = mix(float(1e3), max(r1.x, 0.02), wBudowli).toVar(), stok = r1.xy.mul(float(1).sub(wBudowli)).toVar();
    If(S[3].z.greaterThan(0.5), () => {
      const nm = im.mul(uint(KROK_MODELU)).add(uint(MAKS_CZESCI * 2)).toVar(), dl = S[3].w;
      const chwila = (ruch) => { const e = CZ.element(nm.add(uint(ruch.add(0.5)))).toVar(), f = fract(mix(U.uCzas.add(r3.z.mul(61.0)), r1.z, min(e.w, 1.0)).mul(e.z)).mul(e.y).toVar(), i0 = floor(f).toVar(); return vec3(e.x.add(i0.mul(dl)), e.x.add(mod(i0.add(1.0), e.y).mul(dl)), f.sub(i0)).toVar(); };
      const A = chwila(floor(r1.w.add(0.5))), B = chwila(floor(r3.y.add(0.0002))), w = clamp(r3.x, 0.0, 1.0).toVar();
      const w4 = (k) => { const q = (C) => mix(KL.element(uint(C.x.add(k).add(0.5))), KL.element(uint(C.y.add(k).add(0.5))), C.z); return mix(q(B), q(A), w); };
      const ck = cos(r0.w).toVar(), sk = sin(r0.w).toVar(), nd = P.uSlonce.xy.div(max(P.uSlonce.z, 0.12)).negate().toVar(), pr = vec2(nd.x.mul(ck).add(nd.y.mul(sk)), nd.y.mul(ck).sub(nd.x.mul(sk))).mul(P.uCienSlonca).toVar();
      const rzut = (p) => p.xy.add(pr.mul(p.z)), lo = vec2(1e3).toVar(), hi = vec2(-1e3).toVar(), pkt = [];
      for (let k = 0; k < 14; k++) { const p = w4([S[0].x, S[0].y, S[0].z, S[0].w, S[1].x, S[1].y, S[1].z, S[1].w, S[2].x, S[2].y, S[2].z, S[2].w, S[3].x, S[3].y][k]).xyz.toVar(); if (k === 13) p.z.addAssign(0.17); const s = rzut(p).toVar(); lo.assign(min(lo, s)); hi.assign(max(hi, s)); pkt.push({ p, s }); }
      // stopy leżą na ziemi, więc liczą się bez przesunięcia i z wysokością kostki
      const st = [2, 8].map((k) => pkt[k].p);
      for (const q of st) { lo.assign(min(lo, q.xy)); hi.assign(max(hi, q.xy)); }
      // obręcz: jej pół szerokości w przód, na boki wystarcza kierunek od barku do barku
      const Q = normalize(w4(S[3].x.add(1.0))).toVar(), obr = (v) => { const t = cross(Q.xyz, v).mul(2.0); return v.add(t.mul(Q.w)).add(cross(Q.xyz, t)); }, wPrzod = obr(vec3(S[4].x, 0, S[4].x.mul(-0.176))).toVar(), aO = wPrzod.xy.add(pr.mul(wPrzod.z)).toVar();
      const s = pkt.map((q) => q.s), cO = s[3].add(s[9]).mul(0.5).toVar(), po4 = (...l) => uvec4(...l.map(wloz)); lo.assign(min(lo, cO.sub(abs(aO)))); hi.assign(max(hi, cO.add(abs(aO))));
      const obok = max(zasieg, 0.4); lo.assign(max(lo, vec2(obok.negate()))); hi.assign(min(hi, vec2(obok)));
      V[0].assign(po4(s[0], s[1], s[2], s[6])); V[1].assign(po4(s[7], s[8], s[3], s[4])); V[2].assign(po4(s[5], s[9], s[10], s[11])); V[3].assign(po4(s[13], aO, pr, vec2(st[0].z, st[1].z)));
      const q = positionGeometry.xy.add(0.5), p = mix(lo.sub(0.34), hi.add(0.34), q).toVar(); vP.assign(vec3(p, zasieg));
      wynik.assign(vec3(r0.x.add(p.x.mul(ck)).sub(p.y.mul(sk)), r0.y.add(p.x.mul(sk)).add(p.y.mul(ck)), r0.z.add(0.02).add(p.x.mul(tan(stok.x))).add(p.y.mul(tan(stok.y)))));
    });
    return wynik;
  });
  const m = new THREE.MeshLambertNodeMaterial({ color: 0xffffff }); m.name = 'roboty: cień na chodniku'; m.map = null; m.alphaMap = null; m.fog = false;
  m.transparent = true; m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -8;
  m.blending = THREE.CustomBlending; m.blendEquation = THREE.AddEquation; m.blendSrc = THREE.SrcAlphaFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor;
  m.positionNode = pozycja();
  m.outputNode = Fn(() => {
    const p = vP.xy.toVar(), d = float(9).toVar(), punkt = (i, k) => wyjmij(V[i][k]).toVar();
    const kosc = (a, b, r) => { const pa = p.sub(a), ba = b.sub(a), h = clamp(dot(pa, ba).div(max(dot(ba, ba), 1e-6)), 0.0, 1.0); d.assign(min(d, length(pa.sub(ba.mul(h))).sub(r))); };
    const udoL = punkt(0, 'x'), golL = punkt(0, 'y'), stL = punkt(0, 'z'), udoP = punkt(0, 'w'), golP = punkt(1, 'x'), stP = punkt(1, 'y'), raL = punkt(1, 'z'), loL = punkt(1, 'w'), naL = punkt(2, 'x'), raP = punkt(2, 'y'), loP = punkt(2, 'z'), naP = punkt(2, 'w'), gl = punkt(3, 'x'), aO = punkt(3, 'y'), pr = punkt(3, 'z'), wys = punkt(3, 'w');
    const cO = raL.add(raP).mul(0.5).toVar(), bO = raL.sub(raP).mul(0.5 * 0.81).toVar(), bio = udoL.add(udoP).mul(0.5).toVar();
    for (const [u, g, s] of [[udoL, golL, stL], [udoP, golP, stP]]) { kosc(u, g, 0.074); kosc(g, s, 0.054); kosc(s.sub(vec2(0.05, 0)), s.add(vec2(0.12, 0)), 0.046); }
    for (const [r, l, n] of [[raL, loL, naL], [raP, loP, naP]]) { kosc(r, l, 0.052); kosc(l, n, 0.046); kosc(n, n.add(n.sub(l).mul(0.42)), 0.036); }
    kosc(udoL, udoP, 0.075); kosc(bio, mix(bio, cO, 0.86), 0.125); kosc(cO, gl, 0.055); d.assign(min(d, length(p.sub(gl)).sub(0.105)));
    // obręcz: elipsa rozpięta na dwóch rzuconych półosiach
    const w = p.sub(cO), det = aO.x.mul(bO.y).sub(aO.y.mul(bO.x)).toVar(), dt = det.add(step(abs(det), 1e-5).mul(1e-5)), q = vec2(w.x.mul(bO.y).sub(w.y.mul(bO.x)), aO.x.mul(w.y).sub(aO.y.mul(w.x))).div(dt).toVar(), l = length(q).max(1e-4).toVar(), gr = vec2(q.x.mul(bO.y).sub(q.y.mul(aO.y)), q.y.mul(aO.x).sub(q.x.mul(bO.x))).div(dt.mul(l));
    d.assign(min(d, mix(float(9), abs(l.sub(1.0).div(length(gr).max(1e-4))).sub(0.034), step(1e-3, length(aO)))));
    // im dalej od stóp, tym miększy brzeg; w budowli cień gaśnie przed swoim zasięgiem
    const sr = stL.add(stP).mul(0.5), roz = length(p.sub(sr)).mul(0.018).add(0.012), sl = float(1).sub(smoothstep(roz.negate(), roz, d)).mul(float(1).sub(smoothstep(vP.z.mul(0.45), vP.z, length(p)))).mul(P.uCienSlonca).mul(smoothstep(0.42, 0.95, output.g.div(P.uSwiatloSlonca))).mul(float(1).sub(U.uNoc)).mul(0.66);
    // miejsce stopy na ziemi: rzut cofnięty o przesunięcie z wysokości kostki
    const styk = (s, h) => { const q = p.sub(s).add(pr.mul(h)).sub(vec2(0.03, 0)).div(vec2(0.17, 0.095)); return exp(dot(q, q).negate()).mul(float(1).sub(smoothstep(0.10, 0.26, h))).mul(0.62); };
    const a = float(1).sub(float(1).sub(sl).mul(float(1).sub(styk(stL, wys.x))).mul(float(1).sub(styk(stP, wys.y))));
    // planeta dokłada do wyjścia światło lamp i ognia razy barwa powierzchni, a cień ma zostać czarny
    diffuseColor.rgb.assign(vec3(0));
    return vec4(vec3(0), clamp(a, 0.0, 0.92));
  })();
  return { material: m };
}
