// LAS Z BLISKA: drzewa z obrazków toru (`tor21-drzewa`, jedna para tekstur na grę) stawiane przez kartę. Wierzchołek liczy miejsce ze skrótu,
// pyta okno lądu o maskę lasu, grunt i cień gór i dopiero wtedy stawia drzewo. Barwę bierze z gruntu pod sobą, więc las z drzewami i las
// malowany z daleka mają ten sam odcień i przejścia nie widać.
import { BufferAttribute, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshBasicNodeMaterial, Sphere, Vector3, Vector4 } from 'three/webgpu';
import { Discard, Fn, If, abs, acos, atan, attribute, clamp, cos, cross, dot, float, floor, fract, fwidth, int, ivec2, length, max, mix, mod, normalize, select, sin, smoothstep, sqrt, texture, textureLoad,
  uint, uniform, uniformArray, uvec2, varyingProperty, vec2, vec3, vec4, pow } from 'three/tsl';
import { sunVisibility, sunFill } from '../sunShadowMask.js';
import { cienCialUniforms, pozycjaWzglOka } from '../slonce/cienCial.js';
import { swiatloPlanety } from '../slonce/swiatloPlanety.js';
import { zbierzZakres } from '../zakresyWysylki.js';
import { WARIANT_INSTANCJI } from '../rozgrzewka.js';
import { K_OD, MAKS_KEP, W_KEPIE, ZASIEG_DRZEW, kepyDrzew } from '../../game/ringSzeroki/drzewa.js';
import { ILE_JEDN } from '../../game/ringSzeroki/mapa.js';
import { LICO } from '../../game/ringSzeroki/wymiary.js';
import { BOK } from '../../game/ringSzeroki/okna.js';
import { lf, li, l2, skrot } from './terenTSL.js';

const NIZINA = ['dab', 'lipa', 'platan', 'brzoza'], GORY = 'swierk';

function kepa() {
  const g = new InstancedBufferGeometry(), n = W_KEPIE * W_KEPIE, p = new Float32Array(n * 4 * 3), idx = new Uint16Array(n * 6);
  for (let i = 0; i < n; i++) {
    for (let q = 0; q < 4; q++) p.set([i % W_KEPIE, Math.floor(i / W_KEPIE), q], (i * 4 + q) * 3);
    idx.set([0, 1, 3, 0, 3, 2].map((q) => i * 4 + q), i * 6);
  }
  g.setAttribute('position', new BufferAttribute(p, 3)); g.setIndex(new BufferAttribute(idx, 1)); g.boundingSphere = new Sphere(new Vector3(), 1); g.instanceCount = 0;
  return g;
}

function materialLasu(lad, wypiek, U, D) {
  const { T, rozklad } = wypiek, JED = lad.jednostka, O = D.opis, K = O.komorka, Z = O.zapas - 1, nw = O.wysokosci.length, wiersze = Math.ceil(O.gatunki.length / O.kolumny) * nw, kolumn = O.kolumny * O.strony;
  const m = new MeshBasicNodeMaterial({ fog: false, toneMapped: false, side: DoubleSide, alphaToCoverage: true });
  m.name = 'Terra Nova: las na lądzie';
  const zap = (K - 2 * Z) / (K - 2 * O.zapas), kadry = uniformArray(O.gatunki.flatMap((g) => O.wysokosci.map((el, i) => new Vector4(g.a * zap, g.kadry[i][0], g.kadry[i][1] * zap, Math.sin(el * Math.PI / 180))))).setName('ladDrzewaKadry');
  const srednie = uniformArray(O.gatunki.map((g) => new Vector4(...g.srednia, g.promien))).setName('ladDrzewaSrednie'), nr = (n) => O.gatunki.findIndex((g) => g.nazwa === n);
  const prog = uniform(.06).setName('ladDrzewaProg').onRenderUpdate(({ renderer }) => ((renderer?.getRenderTarget?.()?.samples ?? 4) > 1 ? .06 : .45));
  const vU = varyingProperty('vec4', 'vLasUv'), vS = varyingProperty('vec4', 'vLasStr'), vB = varyingProperty('vec3', 'vLasBarwa'), vD = varyingProperty('vec3', 'vLasOko'), vC = varyingProperty('vec3', 'vLasCien');
  const osie = (kat) => { const ck = lf(cos(kat)), sk = lf(sin(kat)), pion = vec3(U.baza.x.mul(ck).add(U.baza.y.mul(sk)).negate(), U.baza.y.mul(ck).sub(U.baza.x.mul(sk)).negate(), 0).toVar(); return { pion, wzdluz: vec3(pion.y.negate(), pion.x, 0).toVar() }; };

  m.positionNode = Fn(() => {
    const g = attribute('position', 'vec3'), a = attribute('kepa', 'vec4'), k = li(int(a.z)), drobne = li(k.sub(int(K_OD)));
    // Miejsce w siatce najgęstszej: tam żyje skrót, więc drzewo jest to samo przy każdej gęstości.
    const ci = li(int(a.x).mul(int(W_KEPIE)).add(int(g.x)).shiftLeft(uint(drobne))), cj = li(int(a.y).mul(int(W_KEPIE)).add(int(g.y)).shiftLeft(uint(drobne)));
    const h1 = skrot(ci, cj, 4711), los = (od) => float(h1.shiftRight(uint(od)).bitAnd(uint(255))).div(255), bok = 1 << K_OD;
    // Ranga miejsca: 2 — widać je najdalej. Rozrzut rośnie z rangą, żeby rzadsza siatka nie układała się w rzędy.
    const razem = li(ci.bitOr(cj)), r1 = razem.bitAnd(int(1)).equal(int(0)), r2 = razem.bitAnd(int(3)).equal(int(0)), rozrzut = lf(r2.select(float(3.7), r1.select(float(1.9), float(.95))).mul(bok));
    const rx = lf(float(ci.mul(int(bok)).sub(U.oko.x).add(int(ILE_JEDN / 2)).bitAnd(int(ILE_JEDN - 1)).sub(int(ILE_JEDN / 2))).add(los(0).mul(rozrzut))), ry = lf(float(cj.mul(int(bok)).sub(U.oko.y)).add(los(8).mul(rozrzut)));
    const wynik = vec3(0).toVar();
    const l = li(int(clamp(max(max(rx.abs(), ry.abs()).div(440).max(1).log2().ceil(), U.lMin), 2, 7))), sk = lf(float(int(1).shiftLeft(uint(l)))), w = rozklad.element(l).x;
    const tx = lf(float(U.oko.x.bitAnd(int(BOK * 128 - 1))).add(rx).div(sk)), ty = lf(float(U.oko.y).add(ry).div(sk)), i = li(int(floor(tx))), j = li(int(floor(ty))), fx = lf(tx.sub(floor(tx))), fy = lf(ty.sub(floor(ty)));
    const at = (p, q) => ivec2(i.add(int(p)).bitAnd(int(BOK - 1)), j.add(int(q)).bitAnd(int(BOK - 1))), rog = (t) => (p, q) => textureLoad(t, at(p, q)).depth(w), b2 = (f) => mix(mix(f(0, 0), f(1, 0), fx), mix(f(0, 1), f(1, 1), fx), fy);
    const barwa = vec4(b2(rog(T.barwa))).toVar(), las = lf(clamp(barwa.a.sub(.5).mul(-2), 0, 1)), zab = textureLoad(T.swiatlo, at(0, 0).shiftRight(uvec2(1))).depth(w).g;
    // W lesie gęsto, na brzegu rzednie. Pojedyncze drzewa stoją też na łąkach i miedzach, nigdy na skale, w wodzie ani na ulicy.
    const samotne = abs(barwa.a.sub(.5)).lessThan(.03).and(los(24).lessThan(.012)).and(barwa.g.greaterThan(barwa.b.mul(1.3))).and(textureLoad(T.ksztalt, at(0, 0)).depth(w).x.lessThan(.35));
    If(las.greaterThan(los(24).mul(.45).add(.28)).or(samotne).and(zab.lessThan(.2)), () => {
      const h = lf(b2((p, q) => textureLoad(T.wys, at(p, q)).depth(w).r));
      const kat = lf(rx.sub(U.reszta.x).mul(JED / lad.r)), sp = lf(sin(kat.mul(.5))), rho = lf(float(lad.r + LICO).sub(h)), st = lf(rho.mul(sin(kat))), gora = lf(h.sub(U.wys).add(rho.mul(2).mul(sp.mul(sp))));
      const { pion, wzdluz } = osie(kat), stopa = vec3(st.mul(U.baza.y).sub(gora.mul(U.baza.x)), st.mul(U.baza.x).negate().sub(gora.mul(U.baza.y)), ry.sub(U.reszta.y).mul(JED)).toVar();
      const odl = lf(length(stopa)), iglasty = lf(smoothstep(420, 1250, h.add(los(16).sub(.5).mul(700))));
      // Drzewa siatki gęstszej kurczą się przed końcem swojego zasięgu, a zostające rosną i zakrywają lukę.
      const kres = lf(r2.select(float(ZASIEG_DRZEW[2]), r1.select(float(ZASIEG_DRZEW[1]), float(ZASIEG_DRZEW[0]))));
      const skala = lf(smoothstep(kres.mul(.97), kres.mul(.72), odl)), rozrost = lf(r1.select(smoothstep(ZASIEG_DRZEW[0] * .7, ZASIEG_DRZEW[0], odl).mul(.38), float(0)).add(r2.select(smoothstep(ZASIEG_DRZEW[1] * .7, ZASIEG_DRZEW[1], odl).mul(.45), float(0))).add(1));
      const gat = lf(iglasty.greaterThan(.5).select(float(nr(GORY)), los(16).lessThan(.40).select(float(nr(NIZINA[0])), los(16).lessThan(.70).select(float(nr(NIZINA[1])), los(16).lessThan(.88).select(float(nr(NIZINA[2])), float(nr(NIZINA[3])))))));
      const wys = lf(mix(15, 25, los(8)).mul(smoothstep(2150, 1500, h).mul(.55).add(.45)).mul(samotne.select(float(.72), float(1))).mul(skala).mul(rozrost)), sr = srednie.element(int(gat)).toVar(), sz = lf(wys.mul(iglasty.greaterThan(.5).select(float(1.15), float(.92))));
      const ku = stopa.negate().sub(pion.mul(wys.mul(.5))).toVar(), d = ku.div(max(length(ku), 1)).toVar(), prawo = normalize(cross(pion, d).add(wzdluz.mul(1e-4))).toVar(), wgore = cross(d, prawo).toVar();
      const el = lf(float(Math.PI / 2).sub(acos(clamp(dot(d, pion), 0, 1))).mul(180 / Math.PI)), ie = lf(clamp(floor(select(el.lessThan(30), el.div(30), el.sub(30).div(35).add(1)).add(.5).add(los(24).sub(.5).mul(.5))), 0, 2));
      const strona = lf(fract(atan(d.z, dot(d, wzdluz)).div(2 * Math.PI).add(los(0)).add(1)).mul(O.strony)), kadr = kadry.element(int(gat.mul(nw).add(ie).add(.5))).toVar();
      const cx = lf(mod(g.z, 2).mul(2).sub(1)), cy = lf(floor(g.z.div(2)).mul(2).sub(1)), pionowo = lf(mix(wys, sz, kadr.w));
      wynik.assign(stopa.add(d.mul(wys.mul(.14))).add(prawo.mul(cx.mul(kadr.x).mul(sz))).add(wgore.mul(kadr.y.add(cy.mul(kadr.z)).mul(pionowo))).sub(pion.mul(.6)));
      const kol = mod(gat, O.kolumny), wiersz = floor(gat.div(O.kolumny)).mul(nw).add(ie), k0 = lf(floor(strona));
      vU.assign(vec4(mix(Z / K, 1 - Z / K, cx.mul(.5).add(.5)), mix(1 - Z / K, Z / K, cy.mul(.5).add(.5)), wiersz, smoothstep(.22, .78, strona.sub(k0))));
      vS.assign(vec4(kol.mul(O.strony).add(mod(k0, O.strony)), kol.mul(O.strony).add(mod(k0.add(1), O.strony)), kat, los(16)));
      // Mnożnik sprowadza średnią barwę obrazka do barwy lasu malowanego na gruncie.
      const grunt = barwa.rgb.mul(barwa.rgb).toVar(), nasz = mix(vec3(.034, .052, .018), grunt, las);
      const W3 = vec3(.2126, .7152, .0722), jasnosc = lf(dot(nasz, W3).div(dot(sr.xyz, W3)));
      vB.assign(mix(vec3(jasnosc), nasz.div(sr.xyz.max(.004)), .3).mul(los(8).mul(.40).add(.52)));
      vD.assign(d); vC.assign(vec3(b2((p, q) => textureLoad(T.spadek, at(p, q)).depth(w).z), cy.mul(.5).add(.5), las));
    });
    return wynik;
  })();

  m.fragmentNode = Fn(() => {
    const P = pozycjaWzglOka().toVar(), siatka = vec2(1 / kolumn, 1 / wiersze), u0 = l2(vec2(vS.x.add(vU.x), vU.z.add(vU.y)).mul(siatka)), u1 = l2(vec2(vS.y.add(vU.x), vU.z.add(vU.y)).mul(siatka)), w = vU.w;
    const c0 = texture(D.barwa, u0).bias(-.7).toVar(), c1 = texture(D.barwa, u1).bias(-.7).toVar(), n0 = texture(D.ksztalt, u0).bias(-.7).rg.toVar(), n1 = texture(D.ksztalt, u1).bias(-.7).rg.toVar();
    const a = lf(mix(c0.a, c1.a, w)), alfa = lf(clamp(a.sub(.5).div(max(fwidth(a), .34)).add(.5), 0, 1));
    Discard(alfa.lessThan(prog));
    const q = lf(w.mul(c1.a.add(.01)).div(a.add(.01))), kolor = pow(mix(c0.rgb, c1.rgb, q), vec3(2.2)).mul(vB).toVar();
    const { pion, wzdluz } = osie(vS.z), xy = l2(mix(n0, n1, q).mul(2).sub(1)), d = normalize(vD).toVar(), prawo = normalize(cross(pion, d).add(wzdluz.mul(1e-4))).toVar(), wgore = cross(d, prawo).toVar();
    const N = normalize(prawo.mul(xy.x).add(wgore.mul(xy.y)).add(d.mul(sqrt(max(float(1).sub(dot(xy, xy)), .02))))).toVar(), L = normalize(cienCialUniforms.slonce.xyz.sub(P)).toVar(), vis = lf(sunVisibility());
    const s = lf(dot(L, pion)), wzn = lf(s.div(max(length(L.sub(pion.mul(s))), .05))), cien = lf(smoothstep(vC.x.sub(.02), vC.x.add(.012), wzn)), dzien = lf(vis.mul(smoothstep(-.012, .012, wzn)));
    // W zwarciu niskie Słońce sięga tylko wierzchołków koron, drzewo na skraju i samotne jest oświetlone całe.
    const dosiega = lf(mix(float(1), smoothstep(.42, 1.05, vC.y), vC.z.mul(.9))), pada = lf(max(dot(N, L).add(.18).div(1.18), 0).mul(dzien).mul(cien).mul(dosiega));
    const przeswit = lf(max(dot(d, L).negate(), 0).mul(.35).mul(dzien).mul(cien).mul(dosiega)), glebia = lf(mix(.45, 1, vC.y));
    const swiatlo = vec3(1, .96, .88).mul(pada.mul(.8).add(przeswit).mul(1.48)).add(swiatloPlanety(P, N).mul(glebia)).add(vec3(.125, .168, .225).mul(sunFill(vis)).mul(dzien).mul(glebia));
    return vec4(max(kolor.mul(swiatlo), vec3(0)), alfa);
  })();
  return m;
}

/** `D` — wynik `obrazkiDrzew21()`: { opis, barwa, ksztalt }. */
export function lasLadu(C, lad, wypiek, U, D) {
  const g = kepa(), dane = new InstancedBufferAttribute(new Float32Array(4 * MAKS_KEP), 4);
  g.setAttribute('kepa', dane);
  const mesh = new Mesh(g, materialLasu(lad, wypiek, U, D));
  mesh.name = 'Terra Nova: las na lądzie'; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.visible = false; mesh.renderOrder = 4;      // za gruntem: ten i tak zakrywa drzewa za wzgórzem
  C.scene.add(mesh);
  C.warmup.add({ name: 'Las na lądzie ringu', objects: () => [mesh], phase: 'loading', ortho: false, variant: WARIANT_INSTANCJI });
  let n = 0;
  return {
    mesh, stan: () => n,
    ustaw(S, kam) {
      n = S.lMin > 4 ? 0 : kepyDrzew(S, kam, lad, dane.array);
      mesh.visible = n > 0; if (!n) return;
      g.instanceCount = n; zbierzZakres(dane, 0, 4 * n); mesh.position.copy(kam.oko); mesh.updateMatrix(); mesh.matrixWorldNeedsUpdate = true;
    }
  };
}
