// ============================================================
// ŚWIATŁA OKRĘTÓW — SNOP: światło rozproszone w tym, przez co leci. Bez bryły, którą widać: piksel liczy całkę wzdłuż promienia oka.
//
// Snop zaczyna się dokładnie w szkle. Wierzchołek pozorny V stoi za nim na osi (b = SZKLO / TB), więc stożek od `z = b` ma przy szkle jego
// szerokość. Jasność w punkcie: rozkład lampy × spadek 1/d² × faza (pod światło mocno, z boku delikatnie) × gęstość ośrodka × cień z mapy
// × to, co po drodze (lampa → miejsce → oko) zgasił dym i powietrze.
// Im gęstszy ośrodek, tym mocniej widać snop pod światło (`fazaOsrodka`).
//
// PRÓBKI leżą równo w KĄCIE widzianym z lampy (podstawienie τ = h·tan θ): 1/d² znika z całki, więc 6 próbek wystarcza także z okiem w snopie
// i patrząc pod światło. Snop w kłębach dymu ma 8, z mapą cienia 12 (skok na brzegu cienia), zawsze z przesunięciem z kraty 4 × 4
// (stałym w czasie, bez migotania); nakładka zbiera okno szerokie na 4 teksele, w którym każde przesunięcie waży tyle samo, więc ziarno znika samo.
//
// TRZY RYSUNKI, kamerą tego renderu, po świecie i tarczach (`Core3D.addPoSwiecie`):
//   1. głębia w połowie rozdzielczości: cztery składowe to cztery piksele (1000 / odległość wzdłuż osi widoku, 0 — niebo),
//   2. stożki w połowie rozdzielczości: tylne ściany bez testu głębi, dodawane; w alfie głębia teksela (MAX, każdy snop pisze tę samą).
//      Oko w snopie nie jest osobnym przypadkiem,
//   3. nakładka na cel sceny tylko w kaflach ze snopem: z okna wybiera teksele z głębi własnej powierzchni, więc krawędź kadłuba jest ostra.
// Wszystkie położenia są względem OKA, różnice liczy procesor w double.
// ============================================================
import * as THREE from 'three/webgpu';
import {
  Fn, If, Loop, abs, atan, cameraProjectionMatrix, cameraViewMatrix, cameraWorldMatrix, clamp, cos, cross, dot, exp, float, floor, fract, instanceIndex, int, ivec2, length, max, min, mix,
  normalize, positionGeometry, pow, screenCoordinate, select, sin, smoothstep, sqrt, step, storage, tan, textureLoad, uint, uniform, uniformArray, varyingProperty, vec2, vec3, vec4
} from 'three/tsl';
import { blendAddytywnePremul } from '../tsl/mieszanie.js';
import { resizeRenderTarget } from '../renderTargetResize.js';
import { renderCzyszczac } from '../czyszczenieWPassie.js';
import { KAFEL, KafleSnopow, MAX_CIAGOW } from './kafle.js';
import { SIGMA_DOM, SNOP_WEZEJ, calkaProfilu, fazaOsrodkaTSL, profilTSL, wykladnikProfilu } from './profil.js';
import { VEC4_MASKI, zmienna } from './maski.js';
import { gruboscDymu } from './dym.js';
import { KROK_REKORDU, MAX_KUL, POLE, RODZAJ } from './styk.js';

export const MAX_SNOPOW = 24, VEC4_SNOPU = 9;
/** Ile lamp naraz ubiega się o miejsce: te poza kadrem odpadają, zanim policzy się limit. */
const KANDYDATOW = 64;
/** Miejsca na osi snopu, w których procesor liczy grubość dymu (równo od szkła do końca zasięgu); między nimi shader idzie prosto. */
const WEZLOW = 8;
const BOKOW = 16;
/** Ośrodek: ile razy jaśniej w gęstym powietrzu albo dymie niż w próżni. Wygaszanie: droga, na której gęste powietrze gasi e razy. */
const GESTO = 4, DROGA_GASZENIA = 6000;
/** Dym gasi snop słabiej niż samą lampę: część światła rozproszonego i tak dochodzi do oka. */
const DYM_W_SNOPIE = 0.55;
/**
 * Kłębienie ośrodka: światło nie idzie przez jednolitą mgłę, tylko przez pył, parę i dym. Fala o okresie `OKRES` [j.]
 * jest stała w świecie (lecący okręt omiata ją światłem), z lekkim dryfem; kłąb dymu ma swój wzór i leci razem z nim. Siła: w próżni, we mgle i w kłębie dymu.
 */
const OKRES = 1400, DRYF = [11, 7, 3], KLEBI_PUSTKA = 0.08, KLEBI_DYM = 0.7, FALA_DYMU = 9;     // `FALA_DYMU` — faza na promień kłębu [rad]
/** Światło rozproszone tuż przed okiem prawie się nie liczy (ułamek zasięgu): kamera w snopie widzi to, na co on świeci, a nie szarą mgłę na całym ekranie. */
const PRZED_OKIEM = 0.2;
/**
 * Z daleka lampa jest mniejsza niż teksel snopu, więc promień przez jego środek trafiałby w nią na chybił trafił (białe klocki na dziobach
 * dalekich okrętów). Szkło liczy się wtedy jako co najmniej tyle teksela, a jasność spada tak, że dalej snop jest taki sam.
 */
const NAJMNIEJSZE_SZKLO = 0.9;
/** Skala głębi w celu połówkowym. */
export const SKALA_GLEBI = 1000;
/** Jeden snop nie przekracza w próżni tej jasności, a oślepia sama lampa (`soczewki.js`). W gęstszym ośrodku sufit rośnie jak pierwiastek gęstości. */
export const SUFIT_PROZNI = 0.36;
const STOPIEN_EKRANU = 0.0086;
const HZ = 1e7;     // „nieskończona” odległość promienia

const celPolowki = (nazwa) => {
  const c = new THREE.RenderTarget(1, 1, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, stencilBuffer: false, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  c.texture.colorSpace = THREE.NoColorSpace;
  c.texture.name = nazwa;
  return c;
};
const fala = (q) => dot(sin(q), cos(q.yzx));
/** Kłębienie −1…1 w punkcie `p` [rad]: okres 2π w każdej osi, więc przesunięcie wolno zawinąć na procesorze. */
const klebi = (p) => {
  const a = zmienna(float, fala(p)), b = zmienna(float, fala(p.zxy.mul(3).add(a.mul(1.2))));
  return a.mul(0.36).add(b.mul(0.24));
};
/** Krata 4 × 4 (0…15): kolejność próbek w sąsiednich tekselach. */
const krata = (x, y) => {
  const a = x.bitAnd(1), b = y.bitAnd(1), c = x.shiftRight(1).bitAnd(1), d = y.shiftRight(1).bitAnd(1);
  return a.bitXor(b).mul(8).add(b.mul(4)).add(c.bitXor(d).mul(2)).add(d);
};

export class Snopy {
  /** `maski` — `MaskiLamp`; `glebiaSceny` — tekstura głębi celu sceny. */
  constructor(maski, glebiaSceny) {
    this.maski = maski;
    this.dane = new THREE.StorageBufferAttribute(new Float32Array(MAX_SNOPOW * VEC4_SNOPU * 4), 4);
    this.dane.name = 'swiatlaOkretow: snopy';
    this.zakres = { start: 0, count: this.dane.array.length };
    this.dane.updateRanges.push(this.zakres);
    this.dane.clearUpdateRanges = () => {};
    this.wezel = storage(this.dane, 'vec4', MAX_SNOPOW * VEC4_SNOPU).toReadOnly().setName('swiatlaOkretowSnopy');
    this.kafle = new KafleSnopow();
    this.ciagi = new THREE.StorageBufferAttribute(this.kafle.ciagi, 1);
    this.ciagi.name = 'swiatlaOkretow: kafle';
    this.zakresC = { start: 0, count: MAX_CIAGOW };
    this.ciagi.updateRanges.push(this.zakresC);
    this.ciagi.clearUpdateRanges = () => {};
    this.wezelC = storage(this.ciagi, 'uint', MAX_CIAGOW).toReadOnly().setName('swiatlaOkretowKafle');
    this.glebia = celPolowki('swiatlaOkretow: głębia');
    this.cel = celPolowki('swiatlaOkretow: snopy');
    this.U = {
      rozm: uniform(new THREE.Vector4(1, 1, 1, 1)),          // bufor sceny [px], cel połówkowy [teksele]
      bliskoDaleko: uniform(new THREE.Vector2(1, 0)),         // SKALA_GLEBI / near, SKALA_GLEBI / far
      sufit: uniform(0.8),
      // najjaśniej, jak może świecić jeden snop w próżni; w gęstszym ośrodku rośnie jak pierwiastek gęstości
      sufitProzni: uniform(SUFIT_PROZNI),
      kul: uniform(0, 'int'),
      /** Kłębienie: położenie oka w okresie fali [rad] i siła (0 — jednolity ośrodek, testy całki). */
      fala: uniform(new THREE.Vector4(0, 0, 0, 1)),
      ziarno: uniform(1)                                      // 0 — bez rozproszenia progów (testy)
    };
    /** Kłęby dymu względem oka (xyz, promień) i ich gęstość. */
    this.kule = Array.from({ length: MAX_KUL * 2 }, () => new THREE.Vector4(0, 0, 0, 0));
    this.wezelKul = uniformArray(this.kule, 'vec4').setName('swiatlaOkretowKule');
    this.quadGlebi = new THREE.QuadMesh(this._materialGlebi(glebiaSceny));
    this.quadGlebi.name = 'światła okrętów: głębia';
    this.scena = new THREE.Scene();
    this.scena.name = 'światła okrętów: snopy';
    this.stozki = new THREE.Mesh(geometriaStozka(), this._materialStozka());
    this.stozki.name = 'światła okrętów: stożki'; this.stozki.frustumCulled = false;
    this.scena.add(this.stozki);
    this.nakladka = new THREE.Mesh(geometriaKafla(), this._materialNakladki());
    this.nakladka.name = 'światła okrętów: nakładka'; this.nakladka.frustumCulled = false; this.nakladka.renderOrder = 0;
    this.n = 0;
    this._wybor = new Int16Array(KANDYDATOW);
    this._waga = new Float64Array(KANDYDATOW);
    this._odcinek = new Float64Array(7); this._tau = new Float64Array(2 * WEZLOW);
    this._rzut = new Float64Array(7);
    this._calka = new Float64Array([NaN, NaN, 1]);     // ostatni rozkład i jego całka
  }

  // ------------------------------------------------------------------------------------------ TSL: głębia
  _materialGlebi(tekstura) {
    const m = new THREE.NodeMaterial();
    m.name = 'światła okrętów: głębia';
    m.depthTest = m.depthWrite = false; m.lights = false; m.fog = false;
    m.fragmentNode = Fn(() => {
      const p = zmienna(ivec2, ivec2(screenCoordinate.xy).mul(2)), ost = zmienna(ivec2, ivec2(this.U.rozm.xy).sub(1));
      const w = (x, y) => {
        const g = zmienna(float, textureLoad(tekstura, min(p.add(ivec2(x, y)), ost), int(0)));
        return float(1).sub(g).mul(this.U.bliskoDaleko.x).add(g.mul(this.U.bliskoDaleko.y));
      };
      // niebo (głębia 1) to zero, a nie odległość dalekiej płaszczyzny
      const v = zmienna(vec4, vec4(w(0, 0), w(1, 0), w(0, 1), w(1, 1)));
      const prog = this.U.bliskoDaleko.y.mul(1.001);
      return min(v.mul(step(prog, v)), 60000);
    })();
    return m;
  }

  /** 1000 / odległość w pikselu bufora sceny (węzeł ivec2). */
  glebiaPiksela(px) {
    const v = zmienna(vec4, textureLoad(this.glebia.texture, px.div(2)));
    const x = px.x.bitAnd(1), y = px.y.bitAnd(1);
    return select(y.equal(0), select(x.equal(0), v.x, v.y), select(x.equal(0), v.z, v.w));
  }
  /** Głębia, z którą liczył się teksel snopów: na przemian najbliższy i najdalszy z czterech pikseli. */
  _glebiaTeksela(t) {
    const v = zmienna(vec4, textureLoad(this.glebia.texture, t));
    const blisko = max(max(v.x, v.y), max(v.z, v.w)), daleko = min(min(v.x, v.y), min(v.z, v.w));
    return select(t.x.add(t.y).bitAnd(1).equal(0), blisko, daleko);
  }

  // ------------------------------------------------------------------------------------------ TSL: stożek
  _materialStozka() {
    const m = new THREE.NodeMaterial(), S = this.wezel;
    m.name = 'światła okrętów: snop';
    m.transparent = true; m.depthTest = m.depthWrite = false; m.lights = false; m.fog = false;
    m.side = THREE.BackSide;
    blendAddytywnePremul(m);
    m.blendEquationAlpha = THREE.MaxEquation; m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneFactor;
    const vNr = varyingProperty('float', 'vSnopNr');
    m.vertexNode = Fn(() => {
      const i = zmienna(int, int(instanceIndex).mul(VEC4_SNOPU)), s0 = zmienna(vec4, S.element(i)), s1 = zmienna(vec4, S.element(i.add(1))), R = S.element(i.add(2)).w;
      const a = s1.xyz, u = zmienna(vec3, normalize(cross(a, select(abs(a.z).lessThan(0.9), vec3(0, 0, 1), vec3(1, 0, 0))))), v = cross(a, u);
      const z = zmienna(float, s0.w.add(R.mul(positionGeometry.z))), r = z.mul(s1.w).mul(1.002 / Math.cos(Math.PI / BOKOW));
      const p = zmienna(vec3, s0.xyz.add(a.mul(z)).add(u.mul(positionGeometry.x).add(v.mul(positionGeometry.y)).mul(r)));
      vNr.assign(float(instanceIndex));
      const c = zmienna(vec4, cameraProjectionMatrix.mul(vec4(cameraViewMatrix.mul(vec4(p, 0)).xyz, 1)));
      return vec4(c.xy, c.w.mul(0.5), c.w);
    })();
    m.fragmentNode = Fn(() => {
      const t = zmienna(ivec2, ivec2(screenCoordinate.xy));
      // promień oka przez środek teksela, z macierzy rzutu (nie z interpolacji: ściany stożka są ogromne)
      const ndc = vec2(t).add(0.5).mul(4).div(this.U.rozm.xy).sub(1), PM = cameraProjectionMatrix;
      const w = zmienna(vec3, vec3(ndc.x.add(PM.element(2).x).div(PM.element(0).x), ndc.y.negate().add(PM.element(2).y).div(PM.element(1).y), -1));
      const l = zmienna(float, length(w)), D = zmienna(vec3, cameraWorldMatrix.mul(vec4(w.div(l), 0)).xyz);
      const g = zmienna(float, this._glebiaTeksela(t)), tS = select(g.greaterThan(0), float(SKALA_GLEBI).div(max(g, 1e-5)).mul(l), float(HZ));
      const L = this.swiatlo(int(vNr.add(0.5)), D, zmienna(float, tS), t);
      return vec4(L, g);
    })();
    return m;
  }

  /** Jasność snopu `nr` na promieniu oka o kierunku `D` (jednostkowy, SCENA) do odległości `tS`; `t` — teksel (krata przesunięć). */
  swiatlo(nr, D, tS, t) {
    const S = this.wezel, i = zmienna(int, nr.mul(VEC4_SNOPU)), wynik = vec3(0).toVar();
    const s0 = zmienna(vec4, S.element(i)), s1 = zmienna(vec4, S.element(i.add(1))), s2 = zmienna(vec4, S.element(i.add(2))), s3 = zmienna(vec4, S.element(i.add(3)));
    const a = s1.xyz, T = s1.w, b = s0.w, R = s2.w;
    // najbliższy punkt promienia względem wierzchołka pozornego; dalej wszystko liczy się od niego (z daleka liczby zostają małe)
    const O = zmienna(vec3, s0.xyz.negate()), tp = zmienna(float, dot(O, D).negate()), Oc = zmienna(vec3, O.add(D.mul(tp)));
    const zc = zmienna(float, dot(Oc, a)), zd = zmienna(float, dot(D, a)), oc2 = zmienna(float, dot(Oc, Oc)), k = zmienna(float, T.mul(T).add(1));
    const t0 = zmienna(float, tp.negate()), t1 = zmienna(float, tS.sub(tp));
    // stożek: A·τ² + 2B·τ + C ≤ 0 po stronie światła. Pierwiastki przez większą sumę (bez odejmowania bliskich liczb)
    const A0 = zmienna(float, float(1).sub(k.mul(zd).mul(zd))), A = zmienna(float, select(abs(A0).lessThan(1e-6), select(A0.lessThan(0), float(-1e-6), float(1e-6)), A0));
    const B = zmienna(float, k.mul(zc).mul(zd).negate()), C = zmienna(float, oc2.sub(k.mul(zc).mul(zc))), wyr = zmienna(float, B.mul(B).sub(A.mul(C)));
    const Q = zmienna(float, B.add(select(B.lessThan(0), float(-1), float(1)).mul(sqrt(max(wyr, 0)))).negate());
    const r1 = zmienna(float, clamp(Q.div(A), -HZ, HZ)), r2 = zmienna(float, select(abs(Q).lessThan(1e-20), float(0), clamp(C.div(select(abs(Q).lessThan(1e-20), float(1), Q)), -HZ, HZ)));
    If(A.greaterThan(0), () => {
      // środek cięciwy leży po stronie światła dokładnie wtedy, gdy zc > 0
      const jest = wyr.greaterThan(0).and(zc.greaterThan(0));
      t0.assign(select(jest, max(t0, min(r1, r2)), float(1)));
      t1.assign(select(jest, min(t1, max(r1, r2)), float(0)));
    }).ElseIf(zd.greaterThan(0), () => { t0.assign(max(t0, max(r1, r2))); }).Else(() => { t1.assign(min(t1, min(r1, r2))); });
    // przed szkłem
    const zds = select(abs(zd).lessThan(1e-7), select(zd.lessThan(0), float(-1e-7), float(1e-7)), zd), tb = zmienna(float, b.sub(zc).div(zds));
    If(zds.greaterThan(0), () => { t0.assign(max(t0, tb)); }).Else(() => { t1.assign(min(t1, tb)); });
    // w zasięgu
    const zas = zmienna(float, b.add(R)), hk = zmienna(float, zas.mul(zas).sub(oc2)), pk = zmienna(float, sqrt(max(hk, 0)));
    t0.assign(max(t0, pk.negate())); t1.assign(min(t1, pk));
    // po tej stronie ściany co lampa
    const nd = zmienna(float, dot(s3.xyz, D)), odSciany = zmienna(float, s3.w.add(nd.mul(tp)));
    If(abs(nd).greaterThan(1e-6), () => {
      const ts = zmienna(float, odSciany.negate().div(nd));
      If(nd.greaterThan(0), () => { t0.assign(max(t0, ts)); }).Else(() => { t1.assign(min(t1, ts)); });
    }).Else(() => { If(odSciany.lessThan(0), () => { t1.assign(t0.sub(1)); }); });
    If(t1.greaterThan(t0).and(hk.greaterThan(0)), () => {
      const s4 = zmienna(vec4, S.element(i.add(4))), s5 = zmienna(vec4, S.element(i.add(5))), s6 = zmienna(vec4, S.element(i.add(6))), s7 = zmienna(vec4, S.element(i.add(7))), s8 = zmienna(vec4, S.element(i.add(8)));
      const h = zmienna(float, sqrt(oc2.add(b.mul(b).mul(T).mul(T)))), h2 = zmienna(float, h.mul(h));
      const k0 = zmienna(float, atan(t0.div(h))), kr = zmienna(float, atan(t1.div(h)).sub(k0).div(s4.y));
      const kr16 = zmienna(int, krata(t.x.bitAnd(3), t.y.bitAnd(3))), j = zmienna(float, mix(float(0.5), float(kr16).add(0.5).div(16), s4.z));
      const doMaski = zmienna(int, int(s4.x)), suma = float(0).toVar(), czysta = float(0).toVar();
      Loop({ start: int(0), end: int(s4.y), type: 'int', condition: '<', name: 'probka' }, ({ probka }) => {
        const tau = zmienna(float, clamp(h.mul(tan(k0.add(kr.mul(float(probka).add(j))))), t0, t1));
        const X = zmienna(vec3, Oc.add(D.mul(tau))), z = zmienna(float, max(dot(X, a), b)), d2 = zmienna(float, max(dot(X, X), z.mul(z))), d = zmienna(float, sqrt(d2));
        const q = d2.sub(z.mul(z)).div(z.mul(z).mul(T).mul(T)), u = zmienna(float, min(d.sub(b).div(R), 1)), u2 = u.mul(u), okno = float(1).sub(u2.mul(u2));
        const v = zmienna(float, profilTSL(zmienna(float, q), s6.z, s6.w).mul(okno.mul(okno)));
        // to, przez co świeci: stałe tło, powietrze planety, kłęby dymu
        const dym = zmienna(float, float(0)), g = zmienna(float, s6.x.add(s5.w.mul(exp(min(dot(s5.xyz, X).negate(), 20)))));
        // kłębienie gaśnie tam, gdzie próbki stoją rzadziej niż fale: zostałyby z niego przypadkowe plamy
        const krok = zmienna(float, kr.mul(d2).div(h)), gesto = zmienna(float, clamp(float(OKRES * 0.3).div(krok), 0, 1).mul(this.U.fala.w)), FAZA = 2 * Math.PI / OKRES;
        const k2 = zmienna(float, fala(zmienna(vec3, X.add(s0.xyz).mul(FAZA).add(this.U.fala.xyz))).mul(gesto).mul(0.5));
        Loop({ start: int(0), end: this.U.kul, type: 'int', condition: '<', name: 'klab' }, ({ klab }) => {
          const K = this.wezelKul.element(klab.mul(2)), e = zmienna(vec3, X.add(s0.xyz).sub(K.xyz)), x = zmienna(float, float(1).sub(dot(e, e).div(K.w.mul(K.w))));
          // kłąb leci razem ze swoim wzorem, w skali swojej wielkości
          If(x.greaterThan(0), () => {
            const n = zmienna(float, klebi(zmienna(vec3, e.mul(FALA_DYMU).div(K.w).add(float(klab).mul(1.7)))).mul(clamp(K.w.mul(2 / FALA_DYMU).div(krok), 0, 1)).mul(this.U.fala.w));
            dym.addAssign(this.wezelKul.element(klab.mul(2).add(1)).x.mul(x).mul(x).mul(max(n.mul(KLEBI_DYM * 1.6).add(1), 0.05)));
          });
        });
        g.assign(g.mul(k2.mul(KLEBI_PUSTKA * 1.3).add(1)).add(dym));
        const sigma = zmienna(float, min(g, 1).mul(GESTO).add(k2.mul(KLEBI_PUSTKA).add(1)));
        v.mulAssign(sigma.mul(fazaOsrodkaTSL(zmienna(float, clamp(dot(X, D).negate().div(d), -1, 1)), g)));
        If(doMaski.greaterThanEqual(0).and(v.greaterThan(0)), () => { v.mulAssign(this.maski.cienOd(doMaski, X.sub(a.mul(b)), float(kr16.add(probka.mul(5)).bitAnd(15)))); });
        const odOka = zmienna(float, max(tau.add(tp), 0));
        // dym po drodze: grubość z ośmiu miejsc na osi snopu
        const w8 = u.mul(WEZLOW - 1), dymu = dot(s7, clamp(float(1).sub(abs(w8.sub(vec4(0, 1, 2, 3)))), 0, 1)).add(dot(s8, clamp(float(1).sub(abs(w8.sub(vec4(4, 5, 6, 7)))), 0, 1)));
        v.mulAssign(exp(s6.y.mul(d.sub(b).add(odOka)).add(dymu).negate()).mul(float(1).sub(exp(odOka.div(R.mul(-PRZED_OKIEM))))));
        const w = zmienna(float, v.mul(h2.add(tau.mul(tau))).div(d2));
        suma.addAssign(w); czysta.addAssign(w.div(sigma));
      });
      // miękki sufit snopu: L / (1 + (L / c)^1,5)^⅔ prawie nie rusza tego, co ciemniejsze od c, a wyżej zostawia łagodny spadek zamiast płaskiej tarczy.
      // Średnia gęstość ≥ 1 także wtedy, gdy cały promień leży w cieniu (0 / 0)
      const L = zmienna(vec3, min(s2.xyz.mul(suma.mul(kr).div(h)), 1000)), sr = zmienna(float, max(suma.div(max(czysta, 1e-20)), 1));
      const x = zmienna(float, max(max(L.x, L.y), L.z).div(this.U.sufitProzni.mul(sqrt(sr))));
      wynik.assign(L.mul(pow(x.mul(sqrt(x)).add(1), -2 / 3)));
    });
    return wynik;
  }

  // ------------------------------------------------------------------------------------------ TSL: nakładka
  _materialNakladki() {
    const m = new THREE.NodeMaterial();
    m.name = 'światła okrętów: nakładka snopów';
    m.transparent = true; m.depthTest = m.depthWrite = false; m.lights = false; m.fog = false;
    m.side = THREE.DoubleSide; m.forceSinglePass = true;
    blendAddytywnePremul(m);
    m.vertexNode = Fn(() => {
      const c = zmienna(uint, this.wezelC.element(instanceIndex)), x = float(c.bitAnd(uint(1023))), y = float(c.shiftRight(uint(10)).bitAnd(uint(1023))), n = float(c.shiftRight(uint(20)));
      const p = min(vec2(x.add(positionGeometry.x.mul(n)), y.add(positionGeometry.y)).mul(KAFEL), this.U.rozm.xy).div(this.U.rozm.xy);
      return vec4(p.x.mul(2).sub(1), float(1).sub(p.y.mul(2)), 0.5, 1);
    })();
    m.fragmentNode = Fn(() => {
      const px = zmienna(ivec2, ivec2(screenCoordinate.xy)), g = zmienna(float, this.glebiaPiksela(px));
      // okno szerokie na 4 teksele, wyśrodkowane w pikselu: skrajne teksele z pięciu wchodzą ułamkiem (razem 1, mają to samo przesunięcie próbek),
      // więc jasność przechodzi z piksela na piksel gładko, a nie schodkiem co teksel
      const rog = zmienna(vec2, vec2(px).add(0.5).mul(0.5).sub(2)), od = zmienna(vec2, floor(rog)), f = zmienna(vec2, rog.sub(od));
      const ost = zmienna(ivec2, ivec2(this.U.rozm.zw).sub(1)), poz = zmienna(ivec2, ivec2(od));
      const suma = vec3(0).toVar(), wagi = float(0).toVar(), blisko = vec3(0).toVar(), wagiB = float(0).toVar(), naj = vec3(0).toVar(), najR = float(1e30).toVar();
      const skraj = (k, u) => select(k.equal(0), float(1).sub(u), select(k.equal(4), u, float(1)));
      Loop({ start: int(0), end: int(25), type: 'int', condition: '<', name: 'okno' }, ({ okno }) => {
        const ky = zmienna(int, okno.div(5)), kx = zmienna(int, okno.sub(ky.mul(5)));
        const c = zmienna(vec4, textureLoad(this.cel.texture, clamp(poz.add(ivec2(kx, ky)), ivec2(0), ost)));
        // |odległość piksela / odległość teksela − 1|; niebo przy niebie daje zero, niebo przy czymkolwiek bliższym dużą liczbę
        const r = zmienna(float, min(abs(c.w.sub(g)).div(max(g, 1e-6)), 1e6)), e = r.mul(40), w = zmienna(float, skraj(kx, f.x).mul(skraj(ky, f.y)).div(e.mul(e).add(1)));
        suma.addAssign(c.xyz.mul(w)); wagi.addAssign(w);
        // to samo z wagą za odległość od piksela
        const o = zmienna(vec2, vec2(float(kx), float(ky)).sub(1.5).sub(f)), wb = zmienna(float, w.mul(exp(dot(o, o).mul(-1.4))));
        blisko.addAssign(c.xyz.mul(wb)); wagiB.addAssign(wb);
        If(r.lessThan(najR), () => { najR.assign(r); naj.assign(c.xyz); });
      });
      // Mało tekseli z tej powierzchni (dziób dalekiego okrętu): średnia z całego okna rozlałaby na nią światło samej lampy jako biały klocek,
      // więc liczą się te najbliżej piksela. Żaden teksel nie leży na tej powierzchni: bierze się najbliższy głębią
      const zOkna = zmienna(vec3, mix(blisko.div(max(wagiB, 1e-6)), suma.div(max(wagi, 1e-3)), smoothstep(4, 11, wagi)));
      const c = zmienna(vec3, select(wagi.lessThan(0.05), naj, zOkna)), n = zmienna(float, max(max(c.x, c.y), c.z)), S = this.U.sufit;
      const L = zmienna(vec3, c.mul(S.div(S.add(n))));     // miękki sufit wszystkich snopów razem: gęste miejsca zachowują rysunek, zamiast zlać się w płaską biel
      // Ekran ma 8 bitów na barwę, więc szeroki, ciemny snop dawałby na niebie słoje. Rozprasza je stałe ziarno o wielkości jednego
      // stopnia ekranu (w przybliżeniu ∝ √jasności), za słabe, żeby je zobaczyć
      const ig = fract(fract(dot(vec2(px), vec2(0.06711056, 0.00583715))).mul(52.9829189)).sub(0.5);
      return vec4(max(L.add(sqrt(max(L, 0)).mul(ig.mul(STOPIEN_EKRANU).mul(this.U.ziarno))), 0), 0);
    })();
    return m;
  }

  // ------------------------------------------------------------------------------------------ CPU
  /**
   * Snopy tego renderu z rekordów. `P` = { maska (Int16Array: wiersz maski rekordu), gracz, obrazy, wej, moc }. Zwraca liczbę snopów w kadrze.
   */
  przygotuj(rekordy, P, kamera, W, H) {
    const D = rekordy.dane, e = kamera.matrixWorld.elements, p = kamera.projectionMatrix.elements, wej = P.wej, q = wej.jakosc | 0, Z = this._rzut, C = this._calka;
    const U = this.U, W2 = Math.ceil(W / 2), H2 = Math.ceil(H / 2);
    U.rozm.value.set(W, H, W2, H2);
    U.bliskoDaleko.value.set(SKALA_GLEBI / kamera.near, SKALA_GLEBI / kamera.far);
    this._osrodek(wej.osrodek, e);
    const t = P.czas || 0, F = U.fala.value, k = 2 * Math.PI / OKRES;
    F.set((((e[12] - DRYF[0] * t) % OKRES) + OKRES) % OKRES * k, (((e[13] - DRYF[1] * t) % OKRES) + OKRES) % OKRES * k, (((e[14] - DRYF[2] * t) % OKRES) + OKRES) % OKRES * k, F.w);
    const L = this._wybor, G = this._waga;
    let ile = 0;
    for (let i = 0; i < rekordy.n; i++) {
      const o = i * KROK_REKORDU;
      if (!(D[o + POLE.J] > 0) || !(D[o + POLE.TB] > 0)) continue;
      const jego = P.gracz !== null && D[o + POLE.OKRET] >= 0 && P.obrazy[D[o + POLE.OKRET]] === P.gracz;
      if (q < 1 && !jego) continue;
      const w = D[o + POLE.RODZAJ] === RODZAJ.SZUKACZ ? 2e9 : jego ? 1e9 : D[o + POLE.PX];
      let at = ile;
      if (ile < KANDYDATOW) ile++; else if (G[--at] >= w) continue;
      while (at > 0 && G[at - 1] < w) { G[at] = G[at - 1]; L[at] = L[at - 1]; at--; }
      G[at] = w; L[at] = i;
    }
    const K = this.kafle, A = this.dane.array;
    K.zacznij(W, H);
    Z[0] = p[0]; Z[1] = p[5]; Z[2] = p[8]; Z[3] = p[9]; Z[4] = kamera.near; Z[5] = W; Z[6] = H;
    let n = 0;
    for (let k = 0; k < ile && n < MAX_SNOPOW; k++) {
      const r = L[k], o = r * KROK_REKORDU, s = n * VEC4_SNOPU * 4, T = D[o + POLE.TB], R = D[o + POLE.R] * (D[o + POLE.SNOP] || 1), szklo = D[o + POLE.SZKLO];
      const Zl = -((D[o + POLE.X] - e[12]) * e[8] + (D[o + POLE.Y] - e[13]) * e[9] + (D[o + POLE.Z] - e[14]) * e[10]), szer = Math.max(szklo, NAJMNIEJSZE_SZKLO * 4 * Zl / (p[5] * H)), b = szer / T;
      const ax = D[o + POLE.AX], ay = D[o + POLE.AY], az = D[o + POLE.AZ], sg = SNOP_WEZEJ * (D[o + POLE.SIGMA] > 0 ? D[o + POLE.SIGMA] : SIGMA_DOM), rd = D[o + POLE.RDZEN];
      A[s] = D[o + POLE.X] - e[12] - ax * b; A[s + 1] = D[o + POLE.Y] - e[13] - ay * b; A[s + 2] = D[o + POLE.Z] - e[14] - az * b; A[s + 3] = b;
      A[s + 4] = ax; A[s + 5] = ay; A[s + 6] = az; A[s + 7] = T; A[s + 11] = R;
      if (!K.snop(A, s, e, Z)) continue;
      if (sg !== C[0] || rd !== C[1]) { C[0] = sg; C[1] = rd; C[2] = calkaProfilu(sg, rd); }
      // J to wprost jasność przy szkle widziana z boku w próżni, niezależnie od wielkości lampy
      const Kj = D[o + POLE.J] * P.moc * wej.snopy * szklo / (T * T * C[2]);
      A[s + 8] = D[o + POLE.CR] * Kj; A[s + 9] = D[o + POLE.CG] * Kj; A[s + 10] = D[o + POLE.CB] * Kj;
      const nx = D[o + POLE.NX], ny = D[o + POLE.NY], nz = D[o + POLE.NZ];
      A[s + 12] = nx; A[s + 13] = ny; A[s + 14] = nz; A[s + 15] = nx * e[12] + ny * e[13] + nz * e[14] + D[o + POLE.ND];
      const nr = P.maska[r], cien = nr >= 0 && this.maski.dane.array[nr * VEC4_MASKI * 4 + 14] > 0, wKlebie = this._wKlebie(D, o, R);
      A[s + 16] = cien ? nr : -1; A[s + 17] = cien ? (q > 2 ? 16 : q > 1 ? 12 : 8) : q > 2 ? 12 : wKlebie ? 8 : 6; A[s + 18] = 1; A[s + 19] = 0;
      const tlo = Math.max(0, wej.osrodek.tlo || 0);
      this._powietrze(wej.osrodek, D, o, A, s);
      A[s + 24] = tlo; A[s + 25] += Math.min(1, tlo) / DROGA_GASZENIA;
      this._dymPoDrodze(wej.osrodek, D, o, A, s, e);
      A[s + 26] = wykladnikProfilu(sg); A[s + 27] = rd;
      n++;
    }
    this.n = n;
    this.stozki.geometry.instanceCount = n;
    if (n) { this.zakres.count = n * VEC4_SNOPU * 4; this.dane.needsUpdate = true; }
    const c = n ? K.koniec() : 0;
    this.nakladka.geometry.instanceCount = c;
    this.nakladka.visible = c > 0;
    if (c) { this.zakresC.count = c; this.ciagi.needsUpdate = true; }
    return n;
  }

  _osrodek(O, e) {
    const n = Math.min(MAX_KUL, O.n | 0, O.kule.length);
    for (let i = 0; i < n; i++) {
      const k = O.kule[i];
      this.kule[i * 2].set(k.x - e[12], k.y - e[13], k.z - e[14], Math.max(1, k.r));
      this.kule[i * 2 + 1].set(Math.max(0, k.gestosc), 0, 0, 0);
    }
    this.U.kul.value = n;
    this._O = O;
  }
  /** Czy snop przechodzi przez któryś kłąb dymu. */
  _wKlebie(D, o, R) {
    const O = this._O, T = D[o + POLE.TB], x = D[o + POLE.X], y = D[o + POLE.Y], z = D[o + POLE.Z];
    for (let i = 0; i < this.U.kul.value; i++) {
      const k = O.kule[i], dx = k.x - x, dy = k.y - y, dz = k.z - z, w = Math.min(R, Math.max(0, dx * D[o + POLE.AX] + dy * D[o + POLE.AY] + dz * D[o + POLE.AZ]));
      const ex = dx - D[o + POLE.AX] * w, ey = dy - D[o + POLE.AY] * w, ez = dz - D[o + POLE.AZ] * w, r = k.r + w * T;
      if (ex * ex + ey * ey + ez * ez < r * r) return true;
    }
    return false;
  }
  /** Grubość dymu lampa → miejsce → oko w ośmiu miejscach osi snopu. Snop jest wąski wobec kłębu, więc oś wystarcza za cały przekrój. */
  _dymPoDrodze(O, D, o, A, s, e) {
    const n = this.U.kul.value, Q = this._odcinek, T = this._tau, R = A[s + 11];
    T.fill(0);
    if (n > 0) for (let i = 0; i < WEZLOW; i++) {
      const w = R * i / (WEZLOW - 1);
      Q[0] = D[o + POLE.X]; Q[1] = D[o + POLE.Y]; Q[2] = D[o + POLE.Z]; Q[3] = D[o + POLE.AX]; Q[4] = D[o + POLE.AY]; Q[5] = D[o + POLE.AZ]; Q[6] = w;
      if (i) gruboscDymu(O, n, Q, T, i);
      Q[0] += Q[3] * w; Q[1] += Q[4] * w; Q[2] += Q[5] * w;
      const dx = e[12] - Q[0], dy = e[13] - Q[1], dz = e[14] - Q[2], odl = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
      Q[3] = dx / odl; Q[4] = dy / odl; Q[5] = dz / odl; Q[6] = odl;
      gruboscDymu(O, n, Q, T, i);
    }
    for (let i = 0; i < WEZLOW; i++) A[s + 28 + i] = DYM_W_SNOPIE * T[i];
  }
  /** Gęstość powietrza przy lampie, jej spadek w górę i wygaszanie z gęstości w połowie snopu. */
  _powietrze(O, D, o, A, s) {
    const p = O.powietrze, R = A[s + 11];
    A[s + 20] = A[s + 21] = A[s + 22] = A[s + 23] = A[s + 25] = 0;
    if (!p || !(p.gestosc > 0) || !(p.h > 0)) return;
    const dx = D[o + POLE.X] - p.x, dy = D[o + POLE.Y] - p.y, dz = D[o + POLE.Z] - p.z, r = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
    const g = p.gestosc * Math.exp(-Math.max(-2 * p.h, r - p.R) / p.h), ku = (dx * D[o + POLE.AX] + dy * D[o + POLE.AY] + dz * D[o + POLE.AZ]) / r;
    A[s + 20] = dx / r / p.h; A[s + 21] = dy / r / p.h; A[s + 22] = dz / r / p.h;
    // shader liczy wysokość od wierzchołka pozornego, który leży `b` za szkłem
    A[s + 23] = Math.min(g * Math.exp(Math.max(-20, Math.min(20, ku * A[s + 3] / p.h))), 1e6);
    A[s + 25] = Math.min(1, g * Math.exp(Math.min(20, -ku * R * 0.5 / p.h))) / DROGA_GASZENIA;
  }

  /** Głębia i stożki. Nakładkę rysuje właściciel razem z soczewkami, w celu sceny. */
  rysuj(renderer, kamera, W, H) {
    const W2 = Math.ceil(W / 2), H2 = Math.ceil(H / 2);
    resizeRenderTarget(this.glebia, W2, H2, renderer);
    renderer.setRenderTarget(this.glebia);
    this.quadGlebi.render(renderer);
    if (!this.n) return;
    resizeRenderTarget(this.cel, W2, H2, renderer);
    renderer.setRenderTarget(this.cel);
    renderer.setClearColor(0x000000, 0);
    renderCzyszczac(renderer, this.scena, kamera, true, false, false);
  }

  /** Bez snopów w tym renderze (strojenie). */
  zgas() { this.n = 0; this.stozki.geometry.instanceCount = 0; this.nakladka.geometry.instanceCount = 0; this.nakladka.visible = false; }

  pamiec() { return this.dane.array.byteLength + this.ciagi.array.byteLength + (this.glebia.width * this.glebia.height + this.cel.width * this.cel.height) * 8; }
}

/** Zamknięty ścięty stożek: z = 0 przy szkle, z = 1 na końcu zasięgu; promień liczy shader. Ściany nawinięte na zewnątrz. */
function geometriaStozka() {
  const p = [], idx = [];
  for (let z = 0; z < 2; z++) for (let i = 0; i < BOKOW; i++) { const f = i / BOKOW * 2 * Math.PI; p.push(Math.cos(f), Math.sin(f), z); }
  p.push(0, 0, 0, 0, 0, 1);
  const o0 = 2 * BOKOW, o1 = o0 + 1;
  for (let i = 0; i < BOKOW; i++) {
    const j = (i + 1) % BOKOW, a = i, b = j, c = BOKOW + i, d = BOKOW + j;
    idx.push(a, b, d, a, d, c, o0, b, a, o1, c, d);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setIndex(idx);
  g.instanceCount = 0;
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
  return g;
}
function geometriaKafla() {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.instanceCount = 0;
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
  return g;
}
