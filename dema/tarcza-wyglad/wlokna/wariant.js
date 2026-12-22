// ============================================================
// WARIANT „WŁÓKNA MAGNETYCZNE” (kontrakt: ../KONTRAKT.md). Pole to pęk linii od dziobu do rufy. Każda linia jest sprężystą
// STRUNĄ liczoną na GPU (compute): przesunięcie w ramie linii (wzdłuż, w poprzek, normalna), napięcie do sąsiadów na linii,
// słabsze sprzężenie z liniami obok. Trafienie wgniata struny i rozpycha je na boki, energia spływa po nich w OBIE strony jak
// zorza (E+ ku rufie, E− ku dziobowi), miejsce trafienia się grzeje (H). Dziury rdzenia i pęknięcie ZRYWAJĄ struny (życie węzła):
// wolne końce odskakują i żarzą się, bo energia nie ma dokąd płynąć.
// Obraz: sploty (kilka cienkich nitek na strunę, wstęgi zwrócone do kamery), zorza (powierzchnia między strunami z drobnym
// włóknem), krople stopionego pocisku ślizgające się po liniach, załamanie obrazu, światła biegnące po kadłubie.
// ============================================================
import * as THREE from 'three/webgpu';
import {
  Fn, If, Loop, abs, attribute, cameraProjectionMatrix, clamp, cos, cross, dot, exp, float, floor, fract, fwidth, instanceIndex, instancedArray, int, length, max, min, mix,
  modelViewMatrix, normalize, saturate, screenSize, sin, smoothstep, step, texture, uint, uniform, uniformArray, varyingProperty, vec2, vec3, vec4
} from 'three/tsl';
import { fxNoise } from '../../../src/3d/fx/noise.js';
import { STAN_TARCZY } from '../../../src/okrety-szkielet/tarcze/tarcza.js';
import { materialSwiatla, materialZalamania } from '../pole.js';
import { WLOKIEN as N, WEZLOW as M, liniePola, najblizszyWezel } from './linie.js';

const SPLOT = 5, PODZIAL = 2, ZDARZEN = 16, KROPEL = 512, H = 1 / 480, ILE = N * M;
/** Trafienie na klasę: promień [j.], impuls [j./s], energia, żar, krople, światło [moc, zasięg, życie]. */
export const KLASY = [
  { r: 24, imp: 190, e: 0.85, h: 0.25, krople: 3, sw: [2.2, 300, 0.16] },
  { r: 46, imp: 430, e: 1.9, h: 0.75, krople: 9, sw: [4.8, 560, 0.34] },
  { r: 105, imp: 760, e: 3.4, h: 1.5, krople: 30, sw: [9, 1100, 0.8] }
];
export const STROJ = { predkosc: 1150, zasieg: 0.42, napiecie: 1500, poprzek: 260, sprezyna: 330, tlumienie: 3.4, stygniecie: 0.8 };

export function utworz(ctx) {
  const { K, los } = ctx, L = liniePola(K, los), D = L.dane;
  const U = { t: uniform(0), zyje: uniform(1), pek: uniform(new THREE.Vector4(0, 0, 0, -1)), slabe: uniform(0), czerw: uniform(0), pokaz: uniform(0), front: uniform(-1), frontMoc: uniform(0), nZd: uniform(0, 'int'),
    ch: uniform(1), ce: uniform(1), dz: uniform(0), barwa: uniform(ctx.barwa.clone()), odstep: uniform(K.odstep), jasnosc: uniform(1), pancerz: uniform(2.6) };
  const zdA = Array.from({ length: ZDARZEN }, () => new THREE.Vector4()), zdB = Array.from({ length: ZDARZEN }, () => new THREE.Vector4());
  const ZA = uniformArray(zdA, 'vec4').setName('wloknaZdA'), ZB = uniformArray(zdB, 'vec4').setName('wloknaZdB');
  const nDz = Math.ceil(K.nBinow / 32), bityB = instancedArray(new Uint32Array(nDz), 'uint'), bity = bityB.value.array;
  const RL = instancedArray(D, 'vec4');
  const para = () => [instancedArray(ILE, 'vec4'), instancedArray(ILE, 'vec4')];
  const P = para(), V = para(), Q = para(), POZ = instancedArray(ILE, 'vec4');
  const hasz = (x) => fract(sin(x.mul(12.9898)).mul(43758.5453));
  const rek = (id, k) => vec4(RL.element(id.mul(3).add(k)));

  // ------------------------------------------------------------------------------------------ zdarzenia klatki (bez sąsiadów, w miejscu)
  const kZd = Fn(() => {
    const id = int(instanceIndex).toVar(), r0 = rek(id, 0).toVar(), r1 = rek(id, 1).toVar(), r2 = rek(id, 2).toVar();
    const v = vec4(V[0].element(id)).toVar(), q = vec4(Q[0].element(id)).toVar(), wl = float(id.div(M)).toVar();
    const t = cross(r2.xyz, r1.xyz).toVar();
    Loop({ start: 0, end: U.nZd, type: 'int', condition: '<', name: 'e' }, ({ e }) => {
      const a = vec4(ZA.element(e)).toVar(), b = vec4(ZB.element(e)).toVar();
      const rel = r0.xyz.sub(a.xyz).toVar(), al = dot(rel, t).toVar(), bo = dot(rel, r2.xyz).toVar(), no = dot(rel, r1.xyz).toVar();
      // ślad wydłużony wzdłuż linii i postrzępiony (każda struna bierze inną porcję) — nie okrąg
      const hs = hasz(wl.add(b.w.mul(7.13))).toVar();
      const g = exp(al.mul(al).div(mix(float(2.2), float(7.5), hs)).add(bo.mul(bo)).add(no.mul(no)).div(a.w.mul(a.w)).negate()).mul(q.w).toVar();
      v.xyz.addAssign(vec3(al.div(a.w).mul(0.25), clamp(bo.div(a.w), -1.2, 1.2).mul(2.3), hs.mul(0.5).add(0.75).negate()).mul(b.x.mul(g)));
      const pE = b.y.mul(g).mul(hs.mul(hs).mul(1.5).add(0.35)).toVar();
      q.xy.addAssign(max(vec2(1).sub(q.xy.div(4.2)), 0).mul(pE));
      q.z.addAssign(max(float(1).sub(q.z.div(3)), 0).mul(b.z).mul(exp(al.mul(al).mul(0.6).add(bo.mul(bo)).add(no.mul(no)).div(a.w.mul(a.w).mul(0.3)).negate())).mul(q.w));
    });
    V[0].element(id).assign(v); Q[0].element(id).assign(vec4(min(q.xy, vec2(7)), min(q.z, float(5)), q.w));
  })().compute(ILE);

  // ------------------------------------------------------------------------------------------ krok strun
  const krok = (a, b) => Fn(() => {
    const id = int(instanceIndex).toVar(), i = id.div(M).toVar(), j = id.sub(i.mul(M)).toVar();
    const r0 = rek(id, 0).toVar(), r1 = rek(id, 1).toVar(), r2 = rek(id, 2).toVar(), ds = r2.w;
    const d = vec4(P[a].element(id)).toVar(), v = vec4(V[a].element(id)).toVar(), q = vec4(Q[a].element(id)).toVar();
    const jm = max(j.sub(1), 0), jp = min(j.add(1), M - 1), im = i.add(N - 1).mod(N), ip = i.add(1).mod(N);
    const idM = i.mul(M).add(jm).toVar(), idP = i.mul(M).add(jp).toVar(), idL = im.mul(M).add(j).toVar(), idR = ip.mul(M).add(j).toVar();
    const qm = vec4(Q[a].element(idM)).toVar(), qp = vec4(Q[a].element(idP)).toVar();
    const lm = smoothstep(0.02, 0.3, min(qm.w, q.w)).toVar(), lp = smoothstep(0.02, 0.3, min(qp.w, q.w)).toVar();
    const brzeg = step(float(j), 0.5).add(step(M - 1.5, float(j))).toVar();
    const kA = STROJ.napiecie * STROJ.napiecie, kP = STROJ.poprzek * STROJ.poprzek;
    const acc = P[a].element(idM).xyz.sub(d.xyz).mul(lm).add(P[a].element(idP).xyz.sub(d.xyz).mul(lp)).mul(float(kA).div(ds.mul(ds)))
      .add(P[a].element(idL).xyz.add(P[a].element(idR).xyz).sub(d.xyz.mul(2)).mul(kP / 144)).toVar();
    // zerwana struna nie wraca do linii: sprężyna słabnie z życiem; wolny koniec cofa się i odgina na zewnątrz
    acc.subAssign(d.xyz.mul(vec3(1.6, 1, 1)).mul(q.w.mul(q.w).mul(STROJ.sprezyna)));
    const wolny = lm.mul(lp).oneMinus().mul(step(0.02, q.w)).mul(brzeg.oneMinus()).toVar(), hs = hasz(float(id).mul(0.37)).toVar();
    acc.addAssign(vec3(lp.sub(lm).mul(5200), hs.sub(0.5).mul(5200).add(sin(U.t.mul(hs.mul(14).add(11)).add(hs.mul(50))).mul(3800)), hs.mul(4200).add(1500)).mul(wolny));
    v.xyz.assign(v.xyz.add(acc.mul(H)).mul(exp(-STROJ.tlumienie * H)));
    d.xyz.assign(d.xyz.add(v.xyz.mul(H)).mul(brzeg.oneMinus()));
    d.xyz.assign(vec3(clamp(d.xy, vec2(-70), vec2(70)), clamp(d.z, U.odstep.mul(-0.72), float(90))));
    // energia płynie po strunie; na zerwanym końcu zamienia się w żar
    const cfl = float(STROJ.predkosc * H).div(ds).toVar();
    const ep = q.x.sub(cfl.mul(q.x.sub(qm.x.mul(lm)))), em = q.y.sub(cfl.mul(q.y.sub(qp.y.mul(lp))));
    const zar = q.z.add(cfl.mul(q.x.mul(lp.oneMinus()).add(q.y.mul(lm.oneMinus()))).mul(brzeg.oneMinus()).mul(1.5)).add(qm.z.add(qp.z).sub(q.z.mul(2)).mul(0.012));
    const qL = Q[a].element(idL).w.toVar(), qR = Q[a].element(idR).w.toVar();
    const rana = max(wolny, saturate(float(1).sub(min(qL, qR))).mul(0.55)).mul(q.w).mul(U.dz).mul(sin(U.t.mul(hs.mul(9).add(5)).add(hs.mul(40))).mul(0.3).add(0.9)).toVar();
    // życie: dziura rdzenia, pęknięcie (czoło od punktu, cięcia w losowych węzłach), odrastanie
    const bin = uint(r0.w.add(0.5)).toVar(), zycie = q.w.toVar();
    const dziura = float(bityB.element(int(bin.shiftRight(uint(5)))).shiftRight(bin.bitAnd(uint(31))).bitAnd(uint(1))).mul(U.dz).toVar();
    const dPek = length(r0.xyz.sub(U.pek.xyz)), minelo = step(dPek.div(2600).add(hs.mul(0.10)), U.pek.w).mul(step(0, U.pek.w)).toVar();
    If(minelo.greaterThan(0.5), () => {
      If(zycie.greaterThan(0.985), () => {
        v.xyz.addAssign(vec3(hs.sub(0.5).mul(500), hasz(float(i).add(3.7)).sub(0.5).mul(620), hs.mul(260).add(60)));
        zycie.assign(mix(float(0.98), float(0), step(0.962, hasz(float(id).mul(1.91)))));
      }).Else(() => { zycie.subAssign(float(H).div(hasz(float(i).mul(2.3)).mul(0.38).add(0.24))); });
    }).ElseIf(dziura.greaterThan(0.5), () => { zycie.subAssign(H / 0.07); })
      .Else(() => { zycie.addAssign(mix(mix(float(-H / 0.25), float(0), step(0, U.pek.w)), float(H / 0.8), U.zyje)); });
    P[b].element(id).assign(d); V[b].element(id).assign(v);
    Q[b].element(id).assign(vec4(max(ep, 0).mul(U.ce), max(em, 0).mul(U.ce), clamp(max(zar.mul(U.ch), max(rana.mul(1.15), wolny.mul(minelo).mul(zycie).mul(0.95))).add(minelo.mul(step(0.97, zycie)).mul(hs.mul(0.06).add(0.015))), 0, 4), clamp(zycie, 0, 1)));
  })().compute(ILE);
  const k01 = krok(0, 1), k10 = krok(1, 0);

  // poza węzła raz na klatkę: spoczynek + przesunięcie + splątanie słabego pola
  const kPoza = Fn(() => {
    const id = int(instanceIndex).toVar(), r0 = rek(id, 0).toVar(), r1 = rek(id, 1).toVar(), r2 = rek(id, 2).toVar(), d = vec4(P[0].element(id)).toVar(), q = vec4(Q[0].element(id));
    const wl = float(id.div(M)).toVar(), f = hasz(wl.mul(1.7)).mul(6.283).toVar(), okno = sin(r1.w.mul(Math.PI)).toVar();
    const kl = sin(r1.w.mul(23).add(f).add(U.t.mul(5.1))).add(sin(r1.w.mul(41).sub(f.mul(2)).sub(U.t.mul(7.7))).mul(0.6)).mul(okno).mul(U.slabe).toVar();
    d.y.addAssign(kl.mul(9)); d.z.addAssign(cos(r1.w.mul(31).add(f).sub(U.t.mul(6.3))).mul(okno).mul(U.slabe).mul(6));
    POZ.element(id).assign(vec4(r0.xyz.add(cross(r2.xyz, r1.xyz).mul(d.x)).add(r2.xyz.mul(d.y)).add(r1.xyz.mul(d.z)), q.w));
  })().compute(ILE);
  const kZero = Fn(() => { const id = int(instanceIndex); for (let a = 0; a < 2; a++) { P[a].element(id).assign(vec4(0)); V[a].element(id).assign(vec4(0)); Q[a].element(id).assign(vec4(0, 0, 0, 1)); } })().compute(ILE);

  // ------------------------------------------------------------------------------------------ barwy
  const szum = fxNoise.tile2D();
  /** Zorza: gasnąca energia fiolet → barwa pola → błękitna biel; żar: czerwień → pomarańcz → biel; słabe pole ku czerwieni. */
  const barwaE = (E, zar, odcien) => {
    const baza = mix(U.barwa.mul(mix(vec3(1.5, 0.72, 0.98), vec3(0.6, 1.42, 0.98), odcien)), vec3(1, 0.075, 0.02), U.czerw).toVar();
    const zim = mix(baza.mul(vec3(1.5, 0.55, 0.95)), baza, smoothstep(0.03, 0.4, E)).toVar();
    const c = mix(zim, mix(baza, mix(vec3(0.75, 0.95, 1.1), vec3(1.5, 0.62, 0.22), U.czerw), 0.62), smoothstep(0.9, 4.5, E)).mul(E.div(E.mul(0.32).add(1))).toVar();
    const g = mix(vec3(0.9, 0.09, 0.015), mix(vec3(1.5, 0.5, 0.09), vec3(1.6, 1.25, 0.85), smoothstep(1.4, 3.4, zar)), smoothstep(0.12, 1.1, zar));
    return c.add(g.mul(zar).mul(1.25));
  };
  /** Pakiety energii biegnące ze swoim strumieniem (0…~2). */
  const pakiet = (wl, s, ep, em) => {
    const y = wl.mul(0.137), a = texture(szum, vec2(s.mul(2.6).sub(U.t.mul(1.05)), y), float(0)).b, b = texture(szum, vec2(s.mul(2.6).add(U.t.mul(1.05)), y.add(0.41)), float(0)).b;
    const os = (x) => { const q = smoothstep(0.42, 0.78, x); return q.mul(q).mul(1.9).add(0.22); };
    return ep.mul(os(a)).add(em.mul(os(b)));
  };
  /** Pole pokazane i czoło rozruchu — energia dodana w obrazie (bez symulacji). */
  const dodane = (wl, s) => {
    const n = texture(szum, vec2(s.mul(0.85).sub(U.t.mul(hasz(wl).sub(0.5).mul(0.16))), wl.mul(0.0731)), float(0)).r;
    const plat = texture(szum, vec2(s.mul(0.42).add(U.t.mul(0.045)), wl.mul(0.0057).sub(U.t.mul(0.013))), float(0)).r;
    const stale = smoothstep(0.48, 0.72, n).mul(smoothstep(0.40, 0.64, plat)).mul(0.62).add(smoothstep(0.35, 0.7, n).mul(0.05)).mul(U.pokaz);
    const de = min(s, s.oneMinus()).mul(2), x = de.sub(U.front.sub(hasz(wl.mul(3.1)).mul(0.14))).mul(11);
    return stale.add(exp(x.mul(x).negate()).mul(1.5).add(smoothstep(0, -3, x).mul(0.14)).mul(U.frontMoc)).mul(mix(float(1), smoothstep(0.3, 0.6, texture(szum, vec2(U.t.mul(1.7), wl.mul(0.21)), float(0)).a), U.slabe));
  };

  // ------------------------------------------------------------------------------------------ sploty (wstęgi)
  const vS = varyingProperty('vec4', 'v_wlS'), vE = varyingProperty('vec4', 'v_wlE');
  const mS = materialSwiatla('tarcza: włókna');
  mS.vertexNode = Fn(() => {
    const ag = attribute('position', 'vec3'), inst = int(instanceIndex).toVar(), i = inst.div(SPLOT).toVar(), k = inst.sub(i.mul(SPLOT)).toVar();
    const x = ag.x.toVar(), j = int(min(floor(x), M - 2)).toVar(), f = x.sub(float(j)).toVar(), o = i.mul(M).toVar(), id = o.add(j).toVar();
    const pa = vec4(POZ.element(o.add(max(j.sub(1), 0)))).toVar(), pb = vec4(POZ.element(id)).toVar(), pc = vec4(POZ.element(id.add(1))).toVar(), pd = vec4(POZ.element(o.add(min(j.add(2), M - 1)))).toVar();
    const q = vec4(mix(Q[0].element(id), Q[0].element(id.add(1)), f)).toVar(), n = vec4(mix(rek(id, 1), rek(id.add(1), 1), f)).toVar(), bo = vec4(mix(rek(id, 2), rek(id.add(1), 2), f)).toVar();
    const f2 = f.mul(f).toVar(), f3 = f2.mul(f).toVar();
    const krz = pb.xyz.mul(2).add(pc.xyz.sub(pa.xyz).mul(f)).add(pa.xyz.mul(2).sub(pb.xyz.mul(5)).add(pc.xyz.mul(4)).sub(pd.xyz).mul(f2)).add(pb.xyz.mul(3).sub(pa.xyz).sub(pc.xyz.mul(3)).add(pd.xyz).mul(f3)).mul(0.5).toVar();
    const styczna = normalize(pc.xyz.sub(pb.xyz).add(pd.xyz.sub(pa.xyz).mul(0.25)).add(vec3(1e-4, 0, 0))).toVar();
    const wl = float(inst).toVar(), s = n.w.toVar(), h1 = hasz(wl.mul(0.71).add(2)).toVar(), h2 = hasz(wl.mul(1.37).add(5)).toVar();
    const wid = abs(normalize(modelViewMatrix.mul(vec4(n.xyz, 0)).xyz).z).toVar(), pxA = screenSize.y.mul(0.5).mul(cameraProjectionMatrix.element(int(1)).y).div(max(modelViewMatrix.mul(vec4(krz, 1)).z.negate(), 1)).toVar();
    const dod = dodane(float(i), s).mul(smoothstep(0, 0.55, wid).mul(0.7).add(0.3)).mul(mix(mix(float(0.42), float(1), U.frontMoc), float(1), smoothstep(0.32, 0.62, pxA))).toVar();
    const E = q.x.add(q.y).add(dod).toVar(), okno = smoothstep(0, 0.09, s).mul(smoothstep(1, 0.91, s)).toVar();
    // splot: nitki owijają się wokół struny; przy dużej energii część odrywa się w łuki jak pętle plazmy
    const kk = float(k).sub((SPLOT - 1) / 2), faza = s.mul(h1.mul(26).add(17)).add(h2.mul(6.283)).add(U.t.mul(h1.sub(0.5).mul(3))).toVar();
    const rozpH = float(1).add(min(E, 3).mul(0.55)).add(U.slabe.mul(1.5));
    const wPop = kk.mul(2.1).add(sin(faza).mul(3.1).mul(rozpH)), wNor = cos(faza.mul(0.83)).mul(2.4).mul(rozpH);
    const luk = sin(s.mul(h2.mul(30).add(38)).add(h1.mul(6.283)).add(U.t.mul(0.9))).toVar();
    const lift = max(luk, 0).mul(max(luk, 0)).mul(step(0.62, h2)).mul(min(q.x.add(q.y).add(q.z), 4)).mul(8.5);
    const p = krz.add(bo.xyz.mul(wPop.mul(okno))).add(n.xyz.mul(wNor.mul(okno).add(lift))).toVar();
    const pv = vec4(modelViewMatrix.mul(vec4(p, 1))).toVar(), tv = modelViewMatrix.mul(vec4(styczna, 0)).xyz.toVar();
    const pxj = screenSize.y.mul(0.5).mul(cameraProjectionMatrix.element(int(1)).y).div(max(pv.z.negate(), 1)).toVar();
    const wJ = mix(float(0.55), float(1.15), h2).mul(float(1).add(min(E.add(q.z), 4).mul(0.2))).toVar(), wPx = wJ.mul(pxj).toVar(), wR = max(wPx, 0.75).toVar();
    const bok = normalize(vec3(tv.y, tv.x.negate(), 0).add(vec3(1e-5, 0, 0)));
    // z daleka zostaje główna nitka splotu (reszta to i tak ułamki piksela), jaśniejsza o ich udział
    const gest = smoothstep(0.35, 1.1, pxj), udzial = mix(mix(float(SPLOT), float(0), step(0.5, abs(kk))), float(1), gest).toVar();
    const c4 = float(i.mod(4)).toVar(), rA = step(c4, 0.5).toVar(), rB = step(1.5, c4).mul(step(c4, 2.5)).toVar(), rC = float(1).sub(rA).sub(rB);
    const wB = smoothstep(0.26, 0.55, pxj).toVar(), wC = smoothstep(0.5, 1.0, pxj).toVar();
    const ranga = rA.mul(float(4).div(wB.add(wC.mul(2)).add(1)).pow(0.6)).add(rB.mul(wB)).add(rC.mul(wC));
    udzial.mulAssign(ranga.mul(h1.mul(h1).mul(h1).mul(1.9).add(0.28)));
    const zyc = mix(pb.w, pc.w, f).toVar(), sila = E.add(q.z).toVar();
    vS.assign(vec4(ag.y.mul(3.4), wPx.div(wR), s, wl));
    vE.assign(vec4(q.x.add(dod.mul(0.5)), q.y.add(dod.mul(0.5)), q.z, zyc.mul(okno).mul(udzial)));
    const jest = step(0.012, sila).mul(step(0.01, zyc)).mul(step(0.01, udzial)).mul(step(0.004, okno));
    pv.xy.addAssign(bok.xy.mul(ag.y.mul(wR.mul(3.4)).div(pxj)).mul(jest));
    return cameraProjectionMatrix.mul(pv);
  })();
  mS.fragmentNode = Fn(() => {
    const x = vS.x, I = pakiet(vS.w, vS.z, vE.x, vE.y).toVar();
    const rdzen = exp(x.mul(x).mul(-1.5)), poswiata = exp(abs(x).mul(-1.25)).mul(0.13);
    const c = barwaE(I, vE.z, texture(szum, vec2(vS.z.mul(0.7).sub(U.t.mul(0.05)), vS.w.mul(0.0113)), float(0)).g).mul(rdzen.add(poswiata)).mul(min(vS.y, 1)).mul(vE.w).mul(1.7);
    return vec4(clamp(c.mul(smoothstep(3.4, 2.6, abs(x))).mul(U.jasnosc), 0, 40), 0);
  })();
  const gS = new THREE.InstancedBufferGeometry();
  { const nW = (M - 1) * PODZIAL + 1, a = new Float32Array(nW * 6), ix = [];
    for (let j = 0; j < nW; j++) { a.set([j / PODZIAL, -1, 0, j / PODZIAL, 1, 0], j * 6); if (j < nW - 1) ix.push(j * 2, j * 2 + 1, j * 2 + 3, j * 2, j * 2 + 3, j * 2 + 2); }
    gS.setAttribute('position', new THREE.BufferAttribute(a, 3)); gS.setIndex(ix); gS.instanceCount = N * SPLOT; }
  const sploty = new THREE.Mesh(gS, mS); sploty.name = 'tarcza: włókna'; sploty.renderOrder = 12;

  // ------------------------------------------------------------------------------------------ zorza (powierzchnia między strunami) i załamanie
  const gZ = new THREE.BufferGeometry();
  { const a = new Float32Array((N + 1) * M * 3), ix = new Uint32Array(N * (M - 1) * 6); let q = 0;
    for (let i = 0; i <= N; i++) for (let j = 0; j < M; j++) { a[(i * M + j) * 3] = i; a[(i * M + j) * 3 + 1] = j; if (i < N && j < M - 1) { const o = i * M + j; ix.set([o, o + 1, o + M + 1, o, o + M + 1, o + M], q); q += 6; } }
    gZ.setAttribute('position', new THREE.BufferAttribute(a, 3)); gZ.setIndex(new THREE.BufferAttribute(ix, 1)); }
  const vA = varyingProperty('vec4', 'v_wlA'), vB = varyingProperty('vec4', 'v_wlB'), vN = varyingProperty('vec4', 'v_wlN'), vP = varyingProperty('vec4', 'v_wlP');
  const wierzcholekZorzy = Fn(() => {
    const ag = attribute('position', 'vec3'), i = int(ag.x.add(0.5)).toVar(), id = i.mod(N).mul(M).add(int(ag.y.add(0.5))).toVar();
    const p = vec4(POZ.element(id)).toVar(), q = vec4(Q[0].element(id)).toVar(), n = rek(id, 1).toVar(), b = rek(id, 2).toVar(), d = vec4(P[0].element(id)).toVar();
    const okno = smoothstep(0, 0.10, n.w).mul(smoothstep(1, 0.90, n.w)).toVar(), dod = dodane(ag.x, n.w).toVar();
    const pv = vec4(modelViewMatrix.mul(vec4(p.xyz, 1))).toVar();
    vA.assign(vec4(q.xyz, p.w.mul(okno))); vB.assign(vec4(ag.x, n.w, dod, d.z));
    vN.assign(vec4(modelViewMatrix.mul(vec4(n.xyz, 0)).xyz, d.y)); vP.assign(pv);
    return cameraProjectionMatrix.mul(pv);
  });
  const mZ = materialSwiatla('tarcza: zorza włókien');
  mZ.vertexNode = wierzcholekZorzy();
  mZ.fragmentNode = Fn(() => {
    const wl = vB.x, s = vB.y, fw = fwidth(wl).toVar(), nv = abs(dot(normalize(vN.xyz), normalize(vP.xyz))).toVar();
    // drobne włókno: szum bardzo gęsty w poprzek i długi wzdłuż, przesunięty drganiem struny; znika, gdy schodzi poniżej piksela
    const y = wl.add(vN.w.mul(0.05)), a = texture(szum, vec2(s.mul(1.3).sub(U.t.mul(0.22)), y.mul(0.031)), float(0)).b, b = texture(szum, vec2(s.mul(2.1).add(U.t.mul(0.31)), y.mul(0.083)), float(0)).g;
    const drob = smoothstep(0.34, 0.80, a.mul(0.55).add(b.mul(0.45))).toVar(), wlos = mix(drob.mul(drob).mul(2.6), float(0.62), smoothstep(0.35, 1.6, fw));
    const I = pakiet(floor(wl.mul(0.5)).mul(2.3), s, vA.x, vA.y).mul(0.75).add(vA.x.add(vA.y).mul(0.25)).toVar();
    const krawedz = float(1).add(smoothstep(0.55, 0.05, nv).mul(1.6)).toVar();
    // z daleka pole pokazane trzyma się na miękkiej poświacie obrysu, nie na samych nitkach
    const mgla = U.pokaz.mul(smoothstep(0.75, 0.05, nv)).mul(smoothstep(0.3, 1.1, fw)).mul(b.mul(0.10).add(0.05)).toVar();
    const c = barwaE(I.mul(wlos).mul(0.20).add(mgla).add(vB.z.mul(wlos).mul(mix(float(0.10), float(0.34), smoothstep(0.3, 1.1, fw))).mul(krawedz)), vA.z.mul(wlos.mul(0.55).add(0.12)).mul(0.36), b).mul(krawedz);
    return vec4(clamp(c.mul(vA.w).mul(U.jasnosc), 0, 40), 0);
  })();
  const zorza = new THREE.Mesh(gZ, mZ); zorza.name = 'tarcza: zorza włókien'; zorza.renderOrder = 11;
  // ------------------------------------------------------------------------------------------ światło włókien na pancerzu
  // Mnoży obraz kadłuba (dst · (1 + S)) tuż nad płytami: detal zostaje, puste niebo nie świeci. Energia rozmyta na sąsiednie struny.
  const vL = varyingProperty('vec4', 'v_wlL'), vM = varyingProperty('vec4', 'v_wlM');
  const mL = materialSwiatla('tarcza: światło włókien na pancerzu');
  mL.blending = THREE.CustomBlending; mL.blendEquation = THREE.AddEquation; mL.blendSrc = THREE.DstColorFactor; mL.blendDst = THREE.OneFactor;
  mL.blendEquationAlpha = THREE.AddEquation; mL.blendSrcAlpha = THREE.ZeroFactor; mL.blendDstAlpha = THREE.OneFactor;
  mL.vertexNode = Fn(() => {
    const ag = attribute('position', 'vec3'), i = int(ag.x.add(0.5)).toVar(), j = int(ag.y.add(0.5)).toVar(), id = i.mod(N).mul(M).add(j).toVar();
    const r0 = rek(id, 0).toVar(), n = rek(id, 1).toVar(), q = vec4(0).toVar();
    for (const [k, w] of [[0, 0.26], [4, 0.2], [9, 0.12], [15, 0.05]]) for (const z of k ? [1, -1] : [1]) q.addAssign(Q[0].element(i.add(N + z * k).mod(N).mul(M).add(j)).mul(w));
    const pv = vec4(modelViewMatrix.mul(vec4(r0.xyz.sub(n.xyz.mul(U.odstep.mul(0.55))), 1))).toVar(), nv = normalize(modelViewMatrix.mul(vec4(n.xyz, 0)).xyz);
    vL.assign(vec4(q.xyz, smoothstep(0.0, 0.25, dot(nv, normalize(pv.xyz)).negate()).mul(smoothstep(0, 0.08, n.w)).mul(smoothstep(1, 0.92, n.w))));
    vM.assign(vec4(ag.x, n.w, dodane(ag.x, n.w), 0));
    return cameraProjectionMatrix.mul(pv);
  })();
  mL.fragmentNode = Fn(() => {
    const I = pakiet(floor(vM.x.div(9)).mul(4.1), vM.y, vL.x, vL.y).mul(0.35).add(vL.x.add(vL.y).mul(0.65)).add(vM.z.mul(0.3)).toVar();
    return vec4(clamp(barwaE(I, vL.z, float(0.5)).mul(vL.w).mul(U.pancerz).mul(U.jasnosc), 0, 5), 0);
  })();
  const swiatloP = new THREE.Mesh(gZ, mL); swiatloP.name = 'tarcza: światło włókien na pancerzu'; swiatloP.renderOrder = 10;

  const mD = materialZalamania('tarcza: włókna (DIST)', THREE.DoubleSide);
  mD.vertexNode = wierzcholekZorzy();
  mD.fragmentNode = Fn(() => {
    const dol = clamp(vB.w.mul(-1), -30, 40), nx = normalize(vN.xyz).xy, E = min(vA.x.add(vA.y), 3);
    const fal = texture(szum, vec2(vB.y.mul(5).sub(U.t.mul(0.6)), vB.x.mul(0.05)), float(0)).rg.sub(0.5);
    return vec4(nx.mul(dol.mul(0.32)).add(fal.mul(E.mul(5))).mul(vA.w), 0, 0);
  })();
  const zalamanie = new THREE.Mesh(gZ, mD); zalamanie.name = 'tarcza: włókna (DIST)';

  // ------------------------------------------------------------------------------------------ krople stopionego pocisku: hamowanie w polu, potem ślizg po linii
  const kA = new THREE.InstancedBufferAttribute(new Float32Array(KROPEL * 4), 4), kB = new THREE.InstancedBufferAttribute(new Float32Array(KROPEL * 4), 4), kC = new THREE.InstancedBufferAttribute(new Float32Array(KROPEL * 4), 4);
  for (let i = 0; i < KROPEL; i++) kA.array[i * 4 + 3] = -100;
  const gK = new THREE.InstancedBufferGeometry();
  gK.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3)); gK.setIndex([0, 1, 2, 0, 2, 3]);
  gK.setAttribute('kA', kA); gK.setAttribute('kB', kB); gK.setAttribute('kC', kC); gK.instanceCount = KROPEL;
  const vK = varyingProperty('vec4', 'v_wlK');
  const mK = materialSwiatla('tarcza: krople metalu');
  mK.vertexNode = Fn(() => {
    // kA: punkt, chwila; kB: prędkość (lot) albo [włókno, węzeł, prędkość w węzłach/s]; kC: życie, grubość, żar, rodzaj (0 lot, 1 ślizg)
    const a = attribute('kA', 'vec4').toVar(), b = attribute('kB', 'vec4').toVar(), c = attribute('kC', 'vec4').toVar(), g = attribute('position', 'vec3');
    const w = U.t.sub(a.w).toVar(), u = saturate(w.div(max(c.x, 0.01))).toVar();
    const droga = (t) => float(1).sub(exp(t.mul(-3.4))).div(3.4), ogon = max(w.sub(mix(float(0.045), float(0.05), c.w)), 0).toVar();
    const naLinii = (t) => { const x = clamp(b.y.add(b.z.mul(droga(t))), 0, M - 1.01).toVar(), id = int(b.x).mul(M).add(int(floor(x))).toVar(); return vec3(mix(POZ.element(id).xyz, POZ.element(id.add(1)).xyz, fract(x))).add(rek(id, 1).xyz.mul(b.w)).add(rek(id, 2).xyz.mul(b.w.mul(1.6))); };
    const lot = (t) => a.xyz.add(b.xyz.mul(float(1).sub(exp(t.mul(-9))).div(9)));
    const p1 = mix(lot(w), naLinii(w), c.w).toVar(), p0 = mix(lot(ogon), naLinii(ogon), c.w).toVar();
    const v1 = vec4(modelViewMatrix.mul(vec4(p1, 1))).toVar(), v0 = vec4(modelViewMatrix.mul(vec4(p0, 1))).toVar(), d = v1.xy.sub(v0.xy).toVar(), l = length(d).toVar();
    const pxj = screenSize.y.mul(0.5).mul(cameraProjectionMatrix.element(int(1)).y).div(max(v1.z.negate(), 1)).toVar(), gr = max(c.y.mul(u.mul(-0.6).add(1)), float(0.9).div(pxj)).mul(2.2).toVar();
    const kr = mix(vec2(1, 0), d.div(max(l, 1e-3)), step(1e-2, l)).toVar(), pv = mix(v0, v1, g.x).toVar();
    pv.xy.addAssign(kr.mul(g.x.mul(2).sub(1).mul(gr)).add(vec2(kr.y.negate(), kr.x).mul(g.y.mul(gr))));
    vK.assign(vec4(g.x.mul(l.add(gr.mul(2))).div(gr), g.y, l.div(gr), c.z.mul(u.oneMinus())));
    return mix(vec4(2, 2, 2, 1), cameraProjectionMatrix.mul(pv), step(0, w).mul(step(w, c.x)));
  })();
  mK.fragmentNode = Fn(() => {
    const x = vK.x.sub(clamp(vK.x, 1, vK.z.add(1))), r2 = x.mul(x).add(vK.y.mul(vK.y)), og = saturate(vK.x.div(max(vK.z.add(1.5), 0.1)));
    const j = exp(r2.mul(-5)).mul(og.mul(og).mul(0.85).add(0.15)).mul(smoothstep(1, 0.7, r2)), z = vK.w;
    return vec4(clamp(mix(vec3(1.2, 0.10, 0.02), mix(vec3(2.1, 0.75, 0.16), vec3(2.6, 2.1, 1.5), smoothstep(0.9, 2, z)), smoothstep(0.1, 0.8, z)).mul(z).mul(j).mul(2.6), 0, 40), 0);
  })();
  const krople = new THREE.Mesh(gK, mK); krople.name = 'tarcza: krople metalu'; krople.renderOrder = 13;
  let nK = 0, kropleDo = -1; const _w = [0, 0];
  function kropla(x, y, z, t, b0, b1, b2, b3, zycie, gr, zar, rodzaj) {
    const o = nK * 4; nK = (nK + 1) % KROPEL;
    kA.array[o] = x; kA.array[o + 1] = y; kA.array[o + 2] = z; kA.array[o + 3] = t; kB.array[o] = b0; kB.array[o + 1] = b1; kB.array[o + 2] = b2; kB.array[o + 3] = b3;
    kC.array[o] = zycie; kC.array[o + 1] = gr; kC.array[o + 2] = zar; kC.array[o + 3] = rodzaj;
    kropleDo = Math.max(kropleDo, t + zycie); kA.needsUpdate = kB.needsUpdate = kC.needsUpdate = true;
  }

  // ------------------------------------------------------------------------------------------ strona CPU
  const biegi = Array.from({ length: 10 }, () => ({ t: -9, i: 0, j: 0, k: 1, moc: 0 })); let nB = 0;   // światła biegnące z energią
  const lista = [];
  let nZd = 0, ziarno = 0, zeruj = true, zywe = 0, akum = 0, wersja = -1, pekT = -1, czas = 0;
  const siatki = [swiatloP, zorza, sploty, krople];
  return {
    siatki, siatkiDist: [zalamanie], instancje: true, U, STROJ, KLASY,
    trafienie(t) {
      const kl = KLASY[t.klasa] || KLASY[1], n = Math.min(nZd, ZDARZEN - 1);
      zdA[n].set(t.x, t.y, t.z, kl.r); zdB[n].set(kl.imp * (0.85 + 0.3 * los()), kl.e, kl.h, ++ziarno % 97); nZd = n + 1;
      zywe = Math.max(zywe, 2.8 + t.klasa * 0.8);
      const c = ctx.barwa, h = t.hp;
      ctx.blysk(t.x, t.y, t.z, 0.6 + (1 - h) * 0.6, 0.45 + c.g * h, 0.35 + c.b * h, kl.sw[0], kl.sw[1], kl.sw[2]);
      najblizszyWezel(D, t.x, t.y, t.z, _w);
      const v = 520 + 180 * t.klasa;
      kropla(t.x, t.y, t.z, czas, t.kx * v, t.ky * v, t.kz * v, 0, 0.2 + 0.12 * t.klasa, 2.2 + 2.4 * t.klasa, 2.6, 0);
      const rozrzut = kl.r / 11, ds = D[11 + 12 * (_w[0] * M)];
      for (let q = 0; q < kl.krople; q++) {
        const i = (Math.round(_w[0] + (los() + los() - 1) * rozrzut) + N * 2) % N, ku = los() < 0.5 - 0.35 * t.kx ? 1 : -1;
        kropla(0, 0, 0, czas + 0.03 + 0.07 * los(), i, Math.max(1, Math.min(M - 2, _w[1] + (los() - 0.5) * 2 * kl.r / ds)), ku * (160 + 900 * los() * los()) / ds * 1.6, (los() - 0.3) * 4,
          0.35 + 0.9 * los() * (0.6 + 0.4 * t.klasa), 0.9 + 1.1 * los() * (0.6 + 0.4 * t.klasa), 0.9 + 1.4 * los(), 1);
      }
      if (t.klasa > 0) for (const k of [1, -1]) { const b = biegi[nB = (nB + 1) % biegi.length]; b.t = czas; b.i = _w[0]; b.j = _w[1]; b.k = k; b.moc = kl.e; }
    },
    pekniecie(p) {
      U.pek.value.set(p.x, p.y, p.z, 0); pekT = 0; zywe = Math.max(zywe, 2);
      ctx.blysk(p.x, p.y, p.z, 1, 0.42, 0.2, 6.5, 1500, 0.45);
      for (let q = 0; q < 90; q++) { const i = Math.floor(los() * N), j = 6 + Math.floor(los() * (M - 12)), o = (i * M + j) * 12, d = Math.sqrt((D[o] - p.x) ** 2 + (D[o + 1] - p.y) ** 2 + (D[o + 2] - p.z) ** 2);
        kropla(D[o], D[o + 1], D[o + 2], czas + d / 2600 + 0.08 * los(), D[o + 4] * 90 + (los() - 0.5) * 420, D[o + 5] * 90 + (los() - 0.5) * 420, D[o + 6] * 90 + (los() - 0.5) * 420, 0, 0.25 + 0.45 * los(), 0.8 + los(), 1.6, 0); }
    },
    czysc() { zeruj = true; nZd = 0; zywe = 0; pekT = -1; U.pek.value.w = -1; for (let i = 0; i < KROPEL; i++) kA.array[i * 4 + 3] = -100; kA.needsUpdate = true; kropleDo = -1; for (const b of biegi) b.t = -9; },
    klatka(dt, S) {
      czas = S.czas; U.t.value = czas;
      const S0 = STAN_TARCZY, sweep = S.stan === S0.ROZRUCH || S.stan === S0.GASZENIE, zyje = S.stan === S0.AKTYWNA || S.stan === S0.ROZRUCH;
      if (S.stan === S0.ROZRUCH && pekT >= 0) { pekT = -1; U.pek.value.w = -1; }
      if (pekT >= 0) U.pek.value.w = pekT += dt;
      U.zyje.value = zyje ? 1 : 0; U.slabe.value += (S.slabe - U.slabe.value) * Math.min(1, dt * 5); U.pokaz.value = S.pokaz;
      { const cel = S.stan === S0.PEKANIE || pekT >= 0 ? 1 : Math.min(1, S.slabe / 0.32); U.czerw.value += (cel * cel * (3 - 2 * cel) - U.czerw.value) * Math.min(1, dt * 6); }
      U.front.value = S.postep * 1.15; U.frontMoc.value += ((sweep ? 1 : 0) - U.frontMoc.value) * Math.min(1, dt * (sweep ? 20 : 5));
      if (S.wersjaDziur !== wersja) {
        wersja = S.wersjaDziur; U.dz.value = S.dziury ? 1 : 0;
        if (S.dziury) bity.set(S.dziury.subarray(0, nDz)); else bity.fill(0);
        bityB.value.needsUpdate = true;
      }
      if (S.nDziur) zywe = Math.max(zywe, 1.5);
      zywe = Math.max(0, zywe - dt);
      const v = STROJ.predkosc;
      for (const b of biegi) {
        const w = czas - b.t; if (w < 0 || w > 1.1) continue;
        const o0 = b.i * M, j = b.j + b.k * v * w / D[o0 * 12 + 11]; if (j < 2 || j > M - 3) continue;
        const o = (o0 + Math.floor(j)) * 12, m = b.moc * Math.exp(-w / 0.38) * 1.5, c = U.barwa.value, r = U.czerw.value;
        ctx.swiatlo(D[o], D[o + 1], D[o + 2], (c.r + 0.15 + r) * m, (c.g + 0.12) * (1 - 0.8 * r) * m, c.b * (1 - 0.9 * r) * m, 380);
      }
      // ostatnie 0,7 s życia wygasza resztki płynnie; po zgaśnięciu stan strun wraca do zera (bez poświaty z poprzedniej walki)
      U.jasnosc.value = S.pokaz > 0 || U.frontMoc.value > 0.01 ? 1 : Math.min(1, zywe / 0.7);
      const pole = zywe > 0 || nZd > 0 || S.pokaz > 0 || U.frontMoc.value > 0.01, kr = czas < kropleDo;
      if (!pole && sploty.visible) zeruj = true;
      sploty.visible = zorza.visible = swiatloP.visible = pole; zalamanie.visible = zywe > 0; krople.visible = kr;
      return pole || kr;
    },
    compute(r, dt) {
      if (!sploty.visible) { nZd = 0; akum = 0; return; }
      lista.length = 0;
      if (zeruj) { lista.push(kZero); zeruj = false; }
      U.ce.value = Math.exp(-H / STROJ.zasieg); U.ch.value = Math.exp(-H / STROJ.stygniecie); U.nZd.value = nZd;
      if (nZd) lista.push(kZd);
      nZd = 0;
      akum = Math.min(akum + dt, 16 * H);
      while (akum >= 2 * H) { akum -= 2 * H; lista.push(k01, k10); }
      lista.push(kPoza); r.compute(lista);
    },
    warm(r) { U.nZd.value = 0; r.compute([kZero, kZd, k01, k10, kPoza]); },
    stat: () => ({ zywe: +zywe.toFixed(2), wlokna: N * SPLOT, wezly: ILE })
  };
}
