// dema/tarcza-wyglad/membrana/graf.js — GRAF TSL MEMBRANY: jedno pole drgań S (suma figur trafień i figury całego pola), jego
// gradient i wychylenie; z niego linie węzłowe z pyłem, połysk błony i załamanie obrazu. Rama M okrętu, jednostki gry.
import * as THREE from 'three/webgpu';
import { Fn, If, Loop, abs, clamp, cos, cross, dFdx, dFdy, dot, exp, float, floor, fract, frontFacing, int, length, max, min, mix, modelViewMatrix, normalLocal,
  normalize, positionLocal, attribute, reflect, saturate, select, sin, smoothstep, sqrt, step, texture, texture3D, uniform, uniformArray, varyingProperty, vec2, vec3, vec4 } from 'three/tsl';
import { fxNoise } from '../../../src/3d/fx/noise.js';
import { materialSwiatla, materialZalamania } from '../pole.js';
import { SLOTY, SLOWA, UDERZENIA, SLOWA_U } from './stan.js';

// zmienne o typie ze stałej (pułapka 40) — bez wykładniczej budowy grafu
const zf = (e) => { const v = float(0).toVar(); v.assign(e); return v; };
const z2 = (e) => { const v = vec2(0).toVar(); v.assign(e); return v; };
const z3 = (e) => { const v = vec3(0).toVar(); v.assign(e); return v; };
const z4 = (e) => { const v = vec4(0).toVar(); v.assign(e); return v; };
const spadek = (a, b, x) => float(1).sub(smoothstep(a, b, x));   // 1 poniżej a, 0 powyżej b

/** Hasz bez sinusa (Hoskins) dla komórek pyłu: vec3 → vec4. */
const hasz43 = (p) => { const q = z4(fract(vec4(p.xyz, p.x).mul(vec4(0.1031, 0.1030, 0.0973, 0.1099)))); q.addAssign(dot(q, q.wzxy.add(33.33))); return z4(fract(q.xxyz.add(q.yzzw).mul(q.zywx))); };

/** Rozciągnięcie figury trafienia: wzdłuż osi t1 rzadziej, w poprzek gęściej — linie płyną. Razem
 *  z długą falą (`KLASY.fala` ≥ ~2,6 R) wypycha pierwszą strzałkę figury poza jej zasięg — tam linie zamykają się w „oczka”. */
const OX = 0.58, OY = 1 / OX;

export function utworzGraf({ K, barwa }) {
  const stan = Array.from({ length: SLOTY * SLOWA + UDERZENIA * SLOWA_U }, () => new THREE.Vector4(0, 0, 0, 0));
  const V = uniformArray(stan, 'vec4').setName('membranaStan');
  const U = {
    nS: uniform(0, 'int'), nU: uniform(0, 'int'), czas: uniform(0), slabe: uniform(0), czerw: uniform(0),
    // całe pole: amplituda, czoło rozruchu (9 = całe), blask czoła, liczba falowa | figura (n, m, n', m') | wagi | (mod w pionie, przesunięcie, wychylenie, niepokój)
    glob: uniform(new THREE.Vector4(0, 9, 0, 0.012)), globF: uniform(new THREE.Vector4(1, 2, 2, 3)), globW: uniform(new THREE.Vector4(1, 0, 0, 0)), globL: uniform(new THREE.Vector4(1, 0, 0, 0)),
    // pęknięcie: punkt i wiek [s] (< 0 — brak), ile pola było widać przed nim | dziura: środek i liczba binów
    pek: uniform(new THREE.Vector4(0, 0, 0, -1)), pekW: uniform(0), dz: uniform(new THREE.Vector4(0, 0, 0, 0)), px: uniform(0.001), barwa: uniform(barwa.clone())
  };
  const M = K.N + 2, dane = new Uint8Array(6 * M * M * 2);
  const texB = new THREE.DataTexture(dane, M, 6 * M, THREE.RGFormat, THREE.UnsignedByteType);
  texB.minFilter = texB.magFilter = THREE.LinearFilter; texB.generateMipmaps = false; texB.needsUpdate = true; texB.name = 'membrana biny';
  const szum3 = fxNoise.noise3D(), szum = (q) => texture3D(szum3, q, int(0));

  /** Łagodne wygięcie figur (sinusy — gładkie w każdym zbliżeniu; tekstura dawałaby załamania linii). */
  const wygiecie = (p) => {
    const t = U.czas, a = z3(sin(p.yzx.mul(0.0107).add(vec3(0.3, 2.1, 4.4)).add(t.mul(0.21))));
    const b = z3(sin(p.zxy.mul(0.0231).add(a.mul(1.3)).add(vec3(1.7, 0.2, 3.1)).sub(t.mul(0.33))));
    const w = z3(a.mul(0.62).add(b.mul(0.34)));
    // słabe pole: drobne, szybkie szarpanie figur
    w.addAssign(sin(p.zxy.mul(0.051).add(b.mul(2.2)).add(vec3(23.7, 29.3, 19.1).mul(t))).mul(U.slabe.mul(0.16)));
    return w;
  };
  /** Numer modu, przez który mnoży się wygięcie (płynny w przejściu wzoru we wzór): gęsta figura gnie się tak samo jak rzadka, bez labiryntu. */
  const gestosc = (nm, w) => mix(nm.y, nm.w, w.y.mul(w.y));
  /** Figura: para modów (n, m) i (n', m') → S oraz pochodne po x, y (układ figury, radiany). */
  const figura = (X, nm, w) => {
    const ax = z4(X.x.mul(nm)), ay = z4(X.y.mul(nm)), cx = z4(cos(ax)), sx = z4(sin(ax)), cy = z4(cos(ay)), sy = z4(sin(ay));
    const f1 = cx.x.mul(cy.y).add(w.z.mul(cx.y).mul(cy.x)), f2 = cx.z.mul(cy.w).add(w.w.mul(cx.w).mul(cy.z));
    const dx1 = nm.x.mul(sx.x).mul(cy.y).add(w.z.mul(nm.y).mul(sx.y).mul(cy.x)), dx2 = nm.z.mul(sx.z).mul(cy.w).add(w.w.mul(nm.w).mul(sx.w).mul(cy.z));
    const dy1 = nm.y.mul(cx.x).mul(sy.y).add(w.z.mul(nm.x).mul(cx.y).mul(sy.x)), dy2 = nm.w.mul(cx.z).mul(sy.w).add(w.w.mul(nm.z).mul(cx.w).mul(sy.z));
    return z3(vec3(f1.mul(w.x).add(f2.mul(w.y)), dx1.mul(w.x).add(dx2.mul(w.y)).negate(), dy1.mul(w.x).add(dy2.mul(w.y)).negate()));
  };
  /**
   * Pole drgań w punkcie p (rama M, powierzchnia w spoczynku): S, gradient G [1/j.], energia E, wychylenie h [j.] i jego gradient, żar.
   * `nz` — szum brzegu 0…1 (nieregularna granica zasięgu).
   */
  const pole = (p, nz) => {
    const w3 = wygiecie(p), S = float(0).toVar(), G = vec3(0).toVar(), E2 = float(0).toVar(), h = float(0).toVar(), Gh = vec3(0).toVar(), zar = float(0).toVar();
    Loop({ start: int(0), end: U.nS, type: 'int', condition: '<', name: 'mi' }, ({ mi }) => {
      const o = int(mi).mul(SLOWA).toVar(), c = z4(V.element(o)), q = z3(p.sub(c.xyz)), r2 = zf(dot(q, q));
      If(r2.lessThan(c.w.mul(c.w)), () => {
        const A = z4(V.element(o.add(1))), B = z4(V.element(o.add(2))), F = z4(V.element(o.add(3))), W = z4(V.element(o.add(4))), X = z4(V.element(o.add(5)));
        const r = zf(sqrt(r2)), uv = z2(vec2(dot(q, A.xyz), dot(q, B.xyz)));
        uv.mulAssign(r.div(max(length(uv), 1e-3)));
        const rr = r.div(c.w.mul(max(X.x, 0.04)).mul(nz.mul(0.75).add(0.42)));
        const ob = zf(spadek(0.18, 1.0, rr)), en = zf(ob.mul(B.w));
        const f = figura(z2(uv.mul(A.w).mul(vec2(OX, OY)).add(vec2(fract(X.w.mul(7.13)), fract(X.w.mul(13.7))).sub(0.5).mul(0.7)).add(vec2(w3.x.add(w3.z.mul(0.5)), w3.y.sub(w3.z.mul(0.5))).mul(float(1.6).div(gestosc(F, W))))), F, W);
        const g3 = z3(A.xyz.mul(f.y.mul(OX)).add(B.xyz.mul(f.z.mul(OY))).mul(A.w));
        S.addAssign(f.x.mul(en)); G.addAssign(g3.mul(en)); E2.addAssign(en.mul(en));
        h.addAssign(f.x.mul(X.y).mul(ob)); Gh.addAssign(g3.mul(X.y).mul(ob));
        zar.addAssign(X.z.mul(B.w).mul(exp(r2.div(c.w.mul(c.w)).mul(-14))));
      });
    });
    // całe pole (tryb TARCZE, rozruch, niepokój słabego pola, pękanie): figura rozpięta na bryle okrętu
    const czolo = float(0).toVar();
    If(U.glob.x.greaterThan(0.002), () => {
      const q = z3(p.sub(vec3(K.c[0], K.c[1], K.c[2]))), tl = zf(abs(q.x).div(K.e[0]).mul(0.85).add(nz.sub(0.5).mul(0.5)).add(0.12));
      const dc = zf(U.glob.y.sub(tl)), plamy = zf(szum(p.div(U.globL.w.mul(420).add(420)).add(vec3(0, U.czas.mul(0.11), U.czas.mul(0.05)))).g);
      czolo.assign(smoothstep(0, 0.05, dc).mul(exp(max(dc, 0).div(-0.07))).mul(U.glob.z));
      const en = zf(U.glob.x.mul(smoothstep(0, 0.10, dc)).mul(mix(smoothstep(0.36, 0.70, plamy).add(0.35), smoothstep(0.44, 0.70, plamy).mul(1.5), U.globL.w)));
      // pękanie: niewidoczne pole rozświetla się od punktu trafienia, tuż przed rozdarciem — nie całe naraz
      en.mulAssign(select(U.pek.w.lessThan(0), float(1), max(U.pekW, smoothstep(-0.20, -0.02, U.pek.w.sub(length(p.sub(U.pek.xyz)).mul(nz.mul(0.7).add(0.65)).div(2600))))));
      // osie w proporcji bryły (wzdłuż rzadziej, w poprzek gęściej): okręt gra jak jedna płyta, linie opływają kadłub symetrycznie do stępki
      const os = z3(vec3(1, 1.12 * K.e[0] / K.e[1], U.globL.x).mul(U.glob.w)), X = z3(q.mul(os).add(w3.mul(vec3(0.42, 0.85, 0.9)).mul(U.slabe.add(1)).div(gestosc(U.globF, U.globW)))), f = figura(X.xy, U.globF, U.globW), az = zf(X.z.add(U.globL.y)), cz = zf(cos(az).mul(0.6).add(0.4)), sz = zf(sin(az).mul(-0.6));
      const g3 = z3(vec3(f.y.mul(cz), f.z.mul(cz), f.x.mul(sz)).mul(os)), fS = zf(f.x.mul(cz));
      S.addAssign(fS.mul(en)); G.addAssign(g3.mul(en)); E2.addAssign(en.mul(en)); const wy = zf(U.globL.z.mul(min(en.div(U.glob.x), 1))); h.addAssign(fS.mul(wy)); Gh.addAssign(g3.mul(wy));
    });
    return { S, G, E: zf(sqrt(E2)), h, Gh, zar, w3, czolo };
  };
  /** Uderzenia: błysk o postrzępionym kształcie i wgniecenie (dopisane do h, Gh). */
  const uderzenia = (p, P, zBlyskiem) => {
    const bl = float(0).toVar();
    Loop({ start: int(0), end: U.nU, type: 'int', condition: '<', name: 'ui' }, ({ ui }) => {
      const o = int(ui).mul(SLOWA_U).add(SLOTY * SLOWA).toVar(), a = z4(V.element(o)), b = z4(V.element(o.add(1))), q = z3(p.sub(a.xyz)), r2 = zf(dot(q, q)), rw = zf(a.w.mul(2.1));
      If(r2.lessThan(rw.mul(rw).mul(9)), () => {
        const g = zf(exp(r2.div(rw.mul(rw)).negate()).mul(b.y));
        P.h.addAssign(g); P.Gh.addAssign(q.mul(g.mul(-2).div(rw.mul(rw))));
        if (zBlyskiem) {
          const r = zf(sqrt(r2)), k = szum(q.div(max(r, 0.5)).mul(0.92).add(vec3(b.z.mul(3.7), b.z.mul(9.1), b.w.mul(0.35)))).r;
          const rs = a.w.mul(smoothstep(0.40, 0.80, k).mul(1.25).add(0.42));
          bl.addAssign(b.x.mul(exp(r2.div(rs.mul(rs)).negate())));
        }
      });
    });
    return bl;
  };
  /** Kierunek ścieśniony d → uv atlasu ścian sześcianu (M × 6M, z pasem). */
  const sciana = (d) => {
    const a = z3(abs(d)), jX = zf(step(a.y, a.x).mul(step(a.z, a.x))), jY = zf(jX.oneMinus().mul(step(a.z, a.y))), jZ = zf(jX.oneMinus().mul(jY.oneMinus()));
    const m = max(a.x.mul(jX).add(a.y.mul(jY)).add(a.z.mul(jZ)), 1e-5), s = d.x.mul(jX).add(d.y.mul(jY)).add(d.z.mul(jZ));
    const u = d.y.mul(jX).add(d.z.mul(jY)).add(d.x.mul(jZ)).div(m), v = d.z.mul(jX).add(d.x.mul(jY)).add(d.y.mul(jZ)).div(m);
    const f = jY.mul(2).add(jZ.mul(4)).add(select(s.lessThan(0), float(1), float(0)));
    const tx = clamp(u.add(1).mul(0.5 * K.N).add(0.5), 0, M - 1).add(0.5).div(M), ty = clamp(v.add(1).mul(0.5 * K.N).add(0.5), 0, M - 1).add(0.5).add(f.mul(M)).div(6 * M);
    return z2(vec2(tx, ty));
  };
  /** Tekstura binów w kierunku ścieśnionym d: (dziura, ciepło) 0…1. */
  const biny = (d) => z2(texture(texB, sciana(d), int(0)).rg);
  /** Pył: komórki 3D przecięte powierzchnią; ziarno widać, gdy gęstość > jego hasz. Skacze (nowe miejsce) z rytmem `rytm` [1/s]. */
  const ziarna = (p, g, gest, rytm) => {
    const q = z3(p.div(g)), id = z3(floor(q)), h0 = hasz43(id), tyk = floor(U.czas.mul(rytm).add(h0.w.mul(9)));
    const k = hasz43(z3(id.add(vec3(tyk.mul(7.3), tyk.mul(3.1), tyk.mul(11.9)))));
    const d = length(fract(q).sub(k.xyz.mul(0.5).add(0.25))), r = k.w.mul(0.16).add(0.13);
    return zf(spadek(r.mul(0.35), r, d).mul(step(h0.z, gest)).mul(h0.x.mul(1.6).add(0.5)));
  };

  /** Brzeg dziury: pole dziury z postrzępieniem; > 0,5 — rozdarte. */
  const rozdarcie = (p, T) => zf(T.x.add(szum(p.div(74).add(vec3(0, 0, U.czas.mul(0.5)))).g.sub(0.5).mul(0.62).mul(smoothstep(0.02, 0.4, T.x)).mul(spadek(0.75, 1, T.x)))
    .add(sin(U.czas.mul(71).add(p.x.mul(0.13)).add(p.y.mul(0.17)).add(p.z.mul(0.11))).mul(0.018)));
  /**
   * Pękanie: błona drze się na pasy WZDŁUŻ kierunku od punktu trafienia (pas ~60 j. w każdej odległości), czoło biegnie językami, nie
   * okręgiem. x — wartość pasa 0…1 (najsłabsze pasy puszczają pierwsze), y — wiek rozdarcia w punkcie [s] (< 0 — jeszcze napięte).
   */
  const rwanie = (p) => {
    const q = z3(p.sub(U.pek.xyz)), ds = zf(max(length(q), 0.5)), u = z3(q.div(ds)), l = zf(max(ds.div(62), 1).log2()), l0 = zf(floor(l)), lf = zf(smoothstep(0.25, 0.75, l.sub(l0)));
    const w = zf(szum(p.div(900)).g.sub(0.5)), k0 = zf(exp(l0.mul(Math.LN2)));
    // przesunięcie szumu z POZIOMU (k), nie z miejsca w parze: górny poziom staje się dolnym bez skoku (inaczej łuk-szew co podwojenie odległości)
    const pas = (k) => szum(u.mul(k.mul(70)).add(vec3(ds.mul(0.10), ds.mul(-0.07), k.mul(45))).add(w.mul(60)).div(512)).r;
    const n = zf(mix(pas(k0), pas(k0.mul(2)), lf).sub(0.5).mul(1.25).add(0.5).sub(exp(ds.div(-130)).mul(0.24)));
    return z2(vec2(n, U.pek.w.sub(ds.mul(szum(p.div(560)).r.sub(0.5).mul(1.1).add(1).add(n.sub(0.5).mul(0.9))).div(2600))));
  };

  // -------------------------------------------------------------------------------------------- wierzchołki
  const vP = varyingProperty('vec3', 'membP'), vN = varyingProperty('vec3', 'membN'), vK = varyingProperty('vec3', 'membK'), vW = varyingProperty('vec3', 'membW');
  const wierzcholek = () => Fn(() => {
    const p = z3(positionLocal), n = z3(normalLocal), nz = zf(szum(p.div(560)).r);
    const P = pole(p, nz); uderzenia(p, P, false);
    const kier = z3(attribute('kier', 'vec3')), wych = zf(clamp(P.h, -24, 34));
    If(U.dz.w.greaterThan(0.5), () => {   // brzeg dziury odgina się na zewnątrz i drży
      const T = biny(kier);
      wych.addAssign(smoothstep(0.08, 0.5, T.x).mul(sin(U.czas.mul(37).add(p.x.mul(0.05)).add(p.y.mul(0.07))).mul(4).add(9)));
    });
    If(U.pek.w.greaterThanEqual(0), () => {   // strzępy opadają na kadłub i zwijają się
      const r = rwanie(p), a = zf(max(r.y, 0)), od = zf(saturate(a.div(0.55)));
      wych.assign(mix(wych.add(saturate(a.mul(7)).mul(sin(r.x.mul(17).add(a.mul(9))).mul(15).add(6))), float(-K.odstep * 0.8), od.mul(od).mul(0.92)));
    });
    vP.assign(p); vN.assign(n); vK.assign(kier);
    const q = z3(p.add(n.mul(wych)));
    vW.assign(modelViewMatrix.mul(vec4(q, 1)).xyz);
    return q;
  })();

  // -------------------------------------------------------------------------------------------- światło
  const mS = materialSwiatla('membrana: światło');
  mS.positionNode = wierzcholek();
  mS.fragmentNode = Fn(() => {
    const p = z3(vP), n0 = z3(normalize(vN)), nz = zf(szum(p.div(560)).r);
    const P = pole(p, nz), bl = uderzenia(p, P, true);
    // pochodna figury BEZ obwiedni (S / E): inaczej narastający brzeg (czoło rozruchu, pękanie) wygląda jak gruba linia i robi białe plamy
    const Sn = zf(P.S.div(max(P.E, 1e-4))), pochS = z2(vec2(dFdx(Sn), dFdy(Sn)).mul(P.E)), jpx = zf(max(vW.z.negate(), 1).mul(U.px));   // j. na piksel
    const wyn = vec3(0).toVar(), T = biny(normalize(vK)), cieplo = zf(T.y), roz = rozdarcie(p, T), rozG = zf(length(vec2(dFdx(roz), dFdy(roz))).div(jpx));
    const rw = vec2(1, -9).toVar();
    If(U.pek.w.greaterThanEqual(0), () => { rw.assign(rwanie(p)); });
    const wp = zf(rw.y), pasG = zf(length(vec2(dFdx(rw.x), dFdy(rw.x))).div(jpx));
    // zwinięte pasy przy pękaniu: wysokość → normalna z pochodnych ekranu
    const faldy = zf(rw.x.mul(saturate(wp.mul(8))).mul(60));
    const dFx = zf(dFdx(faldy)), dFy = zf(dFdy(faldy)), sX = z3(dFdx(vW)), sY = z3(dFdy(vW));
    If(P.E.add(bl).add(cieplo).add(P.czolo).greaterThan(0.004).and(roz.lessThan(0.5)), () => {
      const brzeg = zf(saturate(float(0.5).sub(roz).div(max(rozG.mul(jpx), 1e-4)).mul(0.8)));
      const gS = zf(length(P.G.sub(n0.mul(dot(P.G, n0))))), gPx = zf(length(pochS));
      const Sa = zf(abs(P.S)), en = zf(min(P.E, 1.6)), faz = zf(szum(p.div(190).add(vec3(0, 0, U.czas.mul(0.09)))).r);
      // gęsty wzór z daleka: linie przechodzą w równą poświatę, zanim zaczną mrugać
      const gesty = zf(smoothstep(0.42, 1.05, gPx.div(max(P.E, 1e-3)))), eps = P.E.mul(0.0045).add(1e-6);   // + 1e-6: błysk, żar i czoło sięgają tam, gdzie figury nie ma (S = E = 0) — bez tego 0 / 0
      // przekrój usypanego pyłu: odległość od linii węzłowej w szerokościach pasma (pasmo raz węższe, raz szersze)
      const zDala = zf(smoothstep(0.5, 2.2, jpx)), drob = zf(szum(p.div(150)).g);   // 0 z bliska (same ziarna), 1 z daleka (ciągła linia)
      const sigma = zf(faz.mul(0.9).add(0.45).mul(drob.mul(0.8).add(0.6)).mul(5.5)), dl = zf(Sa.div(max(gS.mul(sigma), gPx.mul(0.75)).add(eps)));
      const usyp = zf(mix(exp(dl.mul(dl).negate()), float(0.22), gesty)), nitka = zf(mix(exp(Sa.div(max(gS.mul(0.9), gPx.mul(0.55)).add(eps.mul(0.4))).pow2().negate()), float(0.12), gesty));
      const halo = zf(mix(exp(Sa.div(max(gS.mul(9), gPx.mul(1.6)).add(eps.mul(4))).negate()), float(0.30), gesty));
      // ziarna: siatka komórek w potęgach 2 (stała na powierzchni, przenikanie poziomów), ziarno ≥ ~2,4 px
      const lod = zf(max(jpx.mul(2.4 / 1.25), 1).log2()), l0 = zf(floor(lod)), lf = zf(lod.sub(l0)), g0 = zf(exp(l0.mul(Math.LN2)).mul(1.25));
      const gest = zf(saturate(exp(dl.mul(dl).mul(-0.9)).mul(0.95).add(exp(dl.mul(-1.1)).mul(0.10)).add(0.004)).mul(smoothstep(0.02, 0.35, en)).mul(gesty.mul(-0.6).add(1))), rytm = zf(en.mul(9).add(2));
      const py = zf(ziarna(p, g0, gest, rytm).mul(lf.oneMinus()).add(ziarna(p, g0.mul(2), gest, rytm).mul(lf)));
      const py2 = zf(ziarna(p.add(31.7), g0.mul(1.7), gest.mul(0.6), rytm)), blyski = zf(ziarna(p.add(17.3), g0.mul(2.2), gest.mul(0.10), rytm.mul(1.4)));
      // drobne fałdy napiętej błony: gradient szumu z trzech próbek (pochodne ekranu dawały mozaikę 2 × 2 piksele)
      const eF = zf(max(jpx.mul(1.6), 2)), tF = z3(normalize(cross(n0, vec3(0.31, 0.52, 0.79)))), sF = z3(cross(n0, tF)), qF = z3(p.div(120).add(P.w3.mul(0.16))), f0 = zf(szum(qF).g);
      const gF = z3(tF.mul(szum(qF.add(tF.mul(eF.div(120)))).g.sub(f0)).add(sF.mul(szum(qF.add(sF.mul(eF.div(120)))).g.sub(f0))).mul(min(P.E, 1.2).mul(5).mul(spadek(0.9, 2.6, jpx)).div(eF)));
      // błona: połysk na wychyleniu
      const N = z3(normalize(n0.sub(P.Gh.sub(n0.mul(dot(P.Gh, n0))).mul(1.6)).sub(gF))), Nw = z3(modelViewMatrix.mul(vec4(N, 0)).xyz), rX = z3(cross(sY, Nw)), rY = z3(cross(Nw, sX)), wyzn = zf(dot(sX, rX));
      const Nv = z3(normalize(Nw.mul(max(abs(wyzn), 1e-6)).sub(rX.mul(dFx).add(rY.mul(dFy)).mul(select(wyzn.lessThan(0), float(-1), float(1)))))), Vv = z3(normalize(vW.negate()));
      const zn = select(frontFacing, float(1), float(-1)), NV = zf(abs(dot(Nv, Vv))), R = z3(reflect(Vv.negate(), Nv.mul(zn)));
      const sw = zf(saturate(dot(R, normalize(vec3(-0.45, 0.62, 0.64))))), sw2 = zf(saturate(dot(R, normalize(vec3(0.7, 0.25, 0.66)))));
      const pol = zf(sw.pow(60).mul(3.2).add(sw.pow(8).mul(0.35)).add(sw2.pow(7).mul(0.22)));
      const fr = zf(saturate(NV.oneMinus()).pow(3));
      const blona = zf(smoothstep(0.0, 0.6, en));
      const tecza = z3(cos(vec3(0.0, 2.1, 4.2).add(P.S.mul(2.6)).add(NV.mul(5)).add(faz.mul(4))).mul(0.5).add(0.5));
      // barwy: gorąco blisko punktu, dalej barwa pola; ciepło binów i słabe pole ciągną w pomarańcz i czerwień
      const zar = zf(saturate(P.zar.add(cieplo.mul(1.1))));
      const baza = z3(mix(U.barwa, vec3(1.0, 0.11, 0.035), U.czerw)), jasna = z3(mix(baza, mix(vec3(0.86, 0.95, 1.0), vec3(1.0, 0.36, 0.19), U.czerw), 0.55));
      const goraca = z3(mix(vec3(1.0, 0.52, 0.17), vec3(1.0, 0.86, 0.62), saturate(P.zar.mul(0.8))));
      const kolL = z3(mix(jasna, goraca, zar)), kolB = z3(mix(baza, vec3(1.0, 0.36, 0.10), zar.mul(0.75)));
      const sila = zf(en.mul(en.mul(0.7).add(0.5)));
      const smuga = zf(faz.mul(1.5).add(0.3)), jas = zf(P.zar.mul(4.5).add(2.0));
      wyn.addAssign(kolL.mul(sila).mul(smuga).mul(jas).mul(usyp.mul(mix(0.10, 0.40, zDala)).add(nitka.mul(mix(0.08, 0.45, zDala)))));
      wyn.addAssign(kolB.mul(halo).mul(sila).mul(0.10));
      wyn.addAssign(kolL.mul(py.mul(2.7).add(py2.mul(2.2)).add(blyski.mul(6))).mul(jas.mul(0.5)).mul(sila.mul(0.8).add(0.2)).mul(smoothstep(0.02, 0.12, en)).mul(mix(1, 0.8, zDala)));
      wyn.addAssign(mix(kolB, tecza.mul(kolB.add(0.25)), U.czerw.mul(-0.35).add(0.35)).mul(pol.mul(1.05).add(fr.mul(0.5)).add(0.03)).mul(blona).mul(usyp.oneMinus().mul(0.6).add(0.4)));
      // rozgrzane pole (długi ogień w jedno miejsce): żar błony z żyłkami naprężeń
      const zyly = zf(szum(p.div(110).add(P.w3.mul(0.12))).g), c2 = zf(cieplo.mul(cieplo));
      wyn.addAssign(mix(vec3(1.0, 0.24, 0.05), vec3(1.0, 0.66, 0.30), saturate(c2.mul(1.2))).mul(c2).mul(zyly.mul(2.4).add(0.15)).mul(1.5));
      wyn.addAssign(mix(jasna, vec3(0.9, 0.97, 1), 0.5).mul(P.czolo).mul(halo.mul(0.22).add(py.mul(2.6)).add(usyp.mul(0.55)).add(nitka.mul(0.5))).mul(1.3));
      If(U.dz.w.greaterThan(0.5), () => {   // brzeg rozdarcia: rozgrzany rąbek i promieniste zmarszczki naciągu
        const dj = zf(float(0.5).sub(roz).div(max(rozG, 1 / 120))), qd = z3(p.sub(U.dz.xyz)), kd = zf(szum(qd.div(max(length(qd), 1)).mul(0.62).add(vec3(0.3, U.czas.mul(0.13), 0.7))).r);
        const bliskoD = zf(smoothstep(0.015, 0.22, T.x)), rab = zf(exp(dj.div(max(jpx.mul(1.1), 2.0)).pow2().negate())), poswD = zf(exp(dj.div(9).negate()));
        const drz = zf(sin(U.czas.mul(47).add(p.x.mul(0.21)).add(p.y.mul(0.17))).mul(0.25).add(0.85));
        // brzeg stygnie razem z polem: biały tylko pod ogniem, potem nierówny żar (plamy) — nigdy równy świecący obrys
        const zyw = zf(smoothstep(0.05, 0.75, cieplo)), plD = zf(smoothstep(0.40, 0.62, szum(p.div(150).add(vec3(0.3, U.czas.mul(0.09), U.czas.mul(0.05)))).r)), nier = zf(mix(plD.mul(0.9).add(0.1), plD.mul(0.55).add(0.45), zyw));
        wyn.addAssign(mix(vec3(1.0, 0.20, 0.04), vec3(1.0, 0.86, 0.62), rab.mul(mix(plD.mul(0.25), 1, zyw))).mul(rab.mul(mix(1.7, 9, zyw)).add(poswD.mul(mix(0.30, 1.7, zyw)))).mul(nier).mul(bliskoD).mul(drz));
        wyn.addAssign(mix(kolB, vec3(1.0, 0.45, 0.14), zyw).mul(smoothstep(0.55, 0.8, kd)).mul(smoothstep(0, 0.5, T.x).pow2().mul(0.7).add(exp(dj.div(34).negate()).mul(zyw).mul(0.3))).mul(bliskoD).mul(zyw.mul(1.1).add(0.5)));
      });
      const blN = zf(float(1).sub(exp(bl.mul(-1.15))));   // seria w jedno miejsce nie dodaje bieli bez końca
      wyn.addAssign(mix(vec3(1.0, 0.50, 0.18), vec3(1.0, 0.92, 0.80), blN.mul(blN)).mul(blN.mul(blN.mul(4.5).add(3.5))));
      If(wp.greaterThan(-1), () => {   // pękanie: błona pęka na pasy, rozgrzane brzegi cofają się, strzępy zwijają się i gasną
        const k = zf(max(wp, 0)), prog = zf(smoothstep(0, 0.42, k).mul(0.62).add(0.18)), dk = zf(rw.x.sub(prog).div(max(pasG, 0.0025)));
        const zostal = zf(select(wp.lessThan(0), float(1), saturate(dk.div(max(jpx, 0.8))))), gas = zf(spadek(0.12, 0.50, wp));
        const rab = zf(exp(dk.div(max(jpx.mul(1.1), 1.6)).pow2().negate()).mul(step(0, wp)).mul(exp(k.mul(-7))));
        wyn.mulAssign(zostal.mul(gas).mul(exp(min(wp, 0).mul(22)).mul(step(wp, 0)).mul(1.2).add(0.9)));
        wyn.addAssign(mix(vec3(1.0, 0.36, 0.10), vec3(1.0, 0.88, 0.70), exp(k.mul(-9))).mul(rab.mul(7).div(jpx.mul(0.45).add(0.7))));
        wyn.addAssign(kolL.mul(ziarna(p, g0, zf(exp(k.mul(-5)).mul(0.16).mul(step(0, wp))), float(2))).mul(3.4));
      });
      wyn.mulAssign(select(frontFacing, float(1), float(0.2)).mul(brzeg));
    });
    return vec4(clamp(wyn, 0, 40), 0);
  })();

  // -------------------------------------------------------------------------------------------- załamanie obrazu
  const vD = varyingProperty('vec2', 'membD');
  const mD = materialZalamania('membrana: załamanie');
  mD.positionNode = Fn(() => {
    const p = z3(positionLocal), n = z3(normalLocal), nz = zf(szum(p.div(560)).r), P = pole(p, nz);
    uderzenia(p, P, false);
    const g = z3(P.Gh.sub(n.mul(dot(P.Gh, n)))), gv = z3(modelViewMatrix.mul(vec4(g, 0)).xyz), q = z3(p.add(n.mul(clamp(P.h, -24, 34)))), z = zf(max(modelViewMatrix.mul(vec4(q, 1)).z.negate(), 1));
    vD.assign(gv.xy.mul(26).div(z.mul(U.px)));
    return q;
  })();
  mD.fragmentNode = Fn(() => vec4(clamp(vD, -26, 26), 0, 0))();

  return { U, stan, V, dane, texB, M, mS, mD, klocki: { zf, z2, z3, z4, spadek, hasz43, pole, uderzenia, biny, sciana, szum, ziarna, wygiecie, figura, vP, vN, vK, vW } };
}
