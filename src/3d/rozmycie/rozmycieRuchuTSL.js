// src/3d/rozmycie/rozmycieRuchuTSL.js
//
// ROZMYCIE RUCHU — kernele i nakładka (TSL). Opis metody, wybór i kontrakt: `rozmycieRuchu.js`; reguła `rozmycie-ruchu`.
//
// Wejście: obraz świata po rozwiązaniu MSAA (`composerTarget.texture`, bez przezroczystych rzeczy gracza) i jego głębia
// (MSAA — próbka 0). Pięć kerneli w JEDNYM `renderer.compute(lista)` i jeden quad:
//  1. maska  — kafel 32 × 32 px: które bryły ruchome (prostokąty z CPU) mogą go dotykać (bit = bryła),
//  2. wektory — piksel: droga na ekranie w czasie migawki [px] z głębi i prędkości świata albo bryły, bliskość (near / Z),
//     klasa (1 — ostre: okręt gracza),
//  3. kafle  — kafel: najdłuższa droga w kaflu,
//  4. zasięg — kafel: najdłuższa droga, której smuga SIĘGA kafla (smuga wychodzi poza sylwetkę),
//  5. smuga  — piksel: N próbek co L / N wzdłuż drogi (grzebień) z rozróżnieniem, co kogo zasłania.
//  Nakładka: N próbek co L / N² wzdłuż tej samej drogi — wypełnia odstępy grzebienia. Razem N² równych próbek (dokładne
//  uśrednienie bez szumu i bez pasków) za 2 · N odczytów.
//
// Pozycje: wszystko w układzie WIDOKU kamery (metry od oka) — świata przy 5–60 mln j. shader nie widzi.
import {
  AddEquation, ClampToEdgeWrapping, CustomBlending, HalfFloatType, LinearFilter, NearestFilter, NodeMaterial, OneFactor,
  OneMinusSrcAlphaFactor, QuadMesh, RGBAFormat, StorageBufferAttribute, StorageTexture, Vector4, ZeroFactor
} from 'three/webgpu';
import {
  Break, Continue, Discard, Fn, If, Loop, Return, abs, all, bool, ceil, clamp, dot, float, floor, globalId, int, ivec2, length,
  max, min, screenCoordinate, select, sqrt, storage, texture, textureLoad, textureStore, uint, uniform, uniformArray, uvec2,
  vec2, vec3, vec4
} from 'three/tsl';
import { hdrBezpieczny } from '../tsl/postGry.js';

/** Bok kafla [px bufora]. */
export const KAFEL = 32;
/** Najwięcej brył ruchomych na klatkę (bity maski kafla). */
export const BRYL_MAX = 32;
/** Wektorów vec4 na bryłę w tablicy uniformów: środek, trzy półosie odwrotne, droga w migawce. */
export const BRYLA_VEC4 = 5;
/** Pojemność buforów kafli: do 8192 × 8192 px. */
export const KAFLI_MAX = 256 * 256;
/** Najwięcej próbek grzebienia (i nakładki). */
export const PROBEK_MAX = 16;
/** Krótsza droga [px] nie zostawia śladu — piksel i kafel bez pracy. */
export const PROG_PX = 0.75;

function cel(nazwa, filtr) {
  const t = new StorageTexture(1, 1);
  t.type = HalfFloatType;
  t.format = RGBAFormat;
  t.minFilter = filtr;
  t.magFilter = filtr;
  t.wrapS = t.wrapT = ClampToEdgeWrapping;
  t.generateMipmaps = false;
  t.mipmapsAutoUpdate = false;
  t.name = nazwa;
  return t;
}

/** Liczba próbek grzebienia dla drogi L [px] — lustro CPU: `probekDlaDrogi`. */
const probek = (L, krok) => clamp(ceil(sqrt(L.div(krok))), 2, PROBEK_MAX);
export function probekDlaDrogi(L, krok = 1.5) {
  return Math.min(PROBEK_MAX, Math.max(2, Math.ceil(Math.sqrt(L / krok))));
}

/**
 * Kernele, tekstury robocze i nakładka rozmycia. `scena` — tekstura obrazu świata (rozwiązana), `glebia` — DepthTexture celu
 * sceny. Rozmiary i uniformy ustawia `RozmycieRuchu` (rozmycieRuchu.js).
 */
export function zbudujRozmycie({ scena, glebia }) {
  const U = {
    rozm: uniform(new Vector4(1, 1, 1, 1)),        // szerokość, wysokość bufora [px], kafle w poziomie / pionie
    rzut: uniform(new Vector4(1, 1, 1, 0)),        // tg pół kadru x / y, 1 / near, 1 / far
    droga: uniform(new Vector4(0, 0, 0, 0)),       // świat względem gracza w czasie migawki [j., osie widoku]; w — near
    par: uniform(new Vector4(1, 100, 1.5, 0)),     // px na jednostkę tangensa, najdłuższa smuga [px], krok próbek [px], zasięg kafli
    liczba: uniform(0, 'int')
  };
  const bryly = uniformArray(Array.from({ length: BRYL_MAX * BRYLA_VEC4 }, () => new Vector4(0, 0, 0, 0)), 'vec4');
  const prost = uniformArray(Array.from({ length: BRYL_MAX }, () => new Vector4(0, 0, 0, 0)), 'vec4');
  const wektory = cel('rozmycie.wektory', NearestFilter);
  const smuga = cel('rozmycie.smuga', NearestFilter);
  const bufMaski = storage(new StorageBufferAttribute(new Uint32Array(KAFLI_MAX), 1), 'uint', KAFLI_MAX).setName('rozmycieMaska');
  const bufKafli = storage(new StorageBufferAttribute(new Float32Array(KAFLI_MAX * 4), 4), 'vec4', KAFLI_MAX).setName('rozmycieKafle');
  const bufZasiegu = storage(new StorageBufferAttribute(new Float32Array(KAFLI_MAX * 4), 4), 'vec4', KAFLI_MAX).setName('rozmycieZasieg');
  const kafX = () => int(U.rozm.z), kafY = () => int(U.rozm.w);
  const nrKafla = (x, y) => uint(y.mul(kafX()).add(x));

  // ── 1. maska brył w kaflach
  const kMaska = Fn(() => {
    const kx = int(globalId.x).toVar(), ky = int(globalId.y).toVar();
    If(kx.greaterThanEqual(kafX()).or(ky.greaterThanEqual(kafY())), () => { Return(); });
    const x0 = float(kx).mul(KAFEL).toVar(), y0 = float(ky).mul(KAFEL).toVar();
    const m = uint(0).toVar();
    Loop({ start: int(0), end: U.liczba, type: 'int', condition: '<' }, ({ i }) => {
      const r = prost.element(i);
      If(x0.lessThan(r.z).and(x0.add(KAFEL).greaterThan(r.x)).and(y0.lessThan(r.w)).and(y0.add(KAFEL).greaterThan(r.y)), () => {
        m.assign(m.bitOr(uint(1).shiftLeft(uint(i))));
      });
    });
    bufMaski.element(nrKafla(kx, ky)).assign(m);
  })().compute([1, 1, 1], [8, 8, 1]).setName('rozmycieMaska');

  // ── 2. droga piksela w czasie migawki
  const kWektory = Fn(() => {
    const px = ivec2(int(globalId.x), int(globalId.y)).toVar();
    If(px.x.greaterThanEqual(int(U.rozm.x)).or(px.y.greaterThanEqual(int(U.rozm.y))), () => { Return(); });
    const d = float(0).toVar();
    d.assign(textureLoad(glebia, px, int(0)));
    // odległość wzdłuż osi widoku: 1 / Z = (1 − d) / near + d / far (bez odejmowania dużych liczb)
    const w = float(0).toVar();
    w.assign(float(1).sub(d).mul(U.rzut.z).add(d.mul(U.rzut.w)));
    const t = vec2(0).toVar();
    t.assign(vec2(float(px.x).add(0.5).div(U.rozm.x).mul(2).sub(1).mul(U.rzut.x), float(1).sub(float(px.y).add(0.5).div(U.rozm.y).mul(2)).mul(U.rzut.y)));
    const D = vec3(0).toVar(), klasa = float(0).toVar();
    D.assign(U.droga.xyz);
    const m = uint(0).toVar();
    m.assign(bufMaski.element(nrKafla(px.x.div(KAFEL), px.y.div(KAFEL))));
    If(m.notEqual(uint(0)).and(d.lessThan(1)), () => {
      const p = vec3(0).toVar();
      p.assign(vec3(t.x, t.y, -1).div(w));
      Loop({ start: int(0), end: U.liczba, type: 'int', condition: '<' }, ({ i }) => {
        If(m.shiftRight(uint(i)).bitAnd(uint(1)).equal(uint(0)), () => { Continue(); });
        const b = i.mul(BRYLA_VEC4).toVar();
        const s = bryly.element(b);
        const q = vec3(0).toVar();
        q.assign(p.sub(s.xyz));
        const a = vec3(dot(q, bryly.element(b.add(1)).xyz), dot(q, bryly.element(b.add(2)).xyz), dot(q, bryly.element(b.add(3)).xyz));
        If(all(abs(a).lessThanEqual(vec3(1))), () => {
          D.assign(bryly.element(b.add(4)).xyz);
          klasa.assign(s.w);
          Break();
        });
      });
    });
    // pochodna rzutu po czasie × migawka [px]; oś y ekranu w dół; tło (głębia 1) stoi
    const v = vec2(0).toVar();
    v.assign(D.xy.add(t.mul(D.z)).mul(w).mul(U.par.x));
    v.assign(select(d.lessThan(1), vec2(v.x, v.y.negate()), vec2(0)));
    // miękki sufit długości: L / √(1 + (L / Lmax)²)
    const k = length(v).div(U.par.y);
    v.divAssign(sqrt(float(1).add(k.mul(k))));
    textureStore(wektory, uvec2(px), vec4(v, w.mul(U.droga.w), klasa));
  })().compute([1, 1, 1], [8, 8, 1]).setName('rozmycieWektory');

  // ── 3. najdłuższa droga w kaflu (siatka 8 × 8 odczytów co 4 px)
  const kKafle = Fn(() => {
    const kx = int(globalId.x).toVar(), ky = int(globalId.y).toVar();
    If(kx.greaterThanEqual(kafX()).or(ky.greaterThanEqual(kafY())), () => { Return(); });
    const naj = vec2(0).toVar(), naj2 = float(0).toVar();
    const gx = int(U.rozm.x).sub(1).toVar(), gy = int(U.rozm.y).sub(1).toVar();
    Loop({ start: int(0), end: int(64), type: 'int', condition: '<' }, ({ i }) => {
      const q = vec4(0).toVar();
      q.assign(textureLoad(wektory, ivec2(min(kx.mul(KAFEL).add(i.mod(8).mul(4)).add(2), gx), min(ky.mul(KAFEL).add(i.div(8).mul(4)).add(2), gy))));
      const l2 = dot(q.xy, q.xy);
      If(l2.greaterThan(naj2), () => { naj2.assign(l2); naj.assign(q.xy); });
    });
    bufKafli.element(nrKafla(kx, ky)).assign(vec4(naj, sqrt(naj2), 0));
  })().compute([1, 1, 1], [8, 8, 1]).setName('rozmycieKafle');

  // ── 4. najdłuższa droga, której smuga sięga kafla
  const kZasieg = Fn(() => {
    const kx = int(globalId.x).toVar(), ky = int(globalId.y).toVar();
    If(kx.greaterThanEqual(kafX()).or(ky.greaterThanEqual(kafY())), () => { Return(); });
    const w0 = vec4(0).toVar();
    w0.assign(bufKafli.element(nrKafla(kx, ky)));
    const R = int(U.par.w).toVar(), bok = R.mul(2).add(1).toVar();
    Loop({ start: int(0), end: bok.mul(bok), type: 'int', condition: '<' }, ({ i }) => {
      const dx = i.mod(bok).sub(R).toVar(), dy = i.div(bok).sub(R).toVar();
      const x = kx.add(dx).toVar(), y = ky.add(dy).toVar();
      If(x.lessThan(0).or(y.lessThan(0)).or(x.greaterThanEqual(kafX())).or(y.greaterThanEqual(kafY())), () => { Continue(); });
      const k = vec4(0).toVar();
      k.assign(bufKafli.element(nrKafla(x, y)));
      If(k.z.lessThanEqual(w0.z), () => { Continue(); });
      const e = k.xy.div(k.z).toVar(), o = vec2(float(dx), float(dy)).mul(KAFEL).toVar();
      const wzdluz = abs(dot(o, e)), wPoprzek = abs(o.x.mul(e.y).sub(o.y.mul(e.x)));
      If(wzdluz.lessThanEqual(k.z.mul(0.5).add(KAFEL * 1.42)).and(wPoprzek.lessThanEqual(KAFEL * 1.42)), () => { w0.assign(k); });
    });
    bufZasiegu.element(nrKafla(kx, ky)).assign(w0);
  })().compute([1, 1, 1], [8, 8, 1]).setName('rozmycieZasieg');

  // Droga kafla piksela
  const drogaKafla = (px) => bufZasiegu.element(nrKafla(px.x.div(KAFEL), px.y.div(KAFEL)));

  // obraz przez siatkę bezpieczeństwa: jeden NaN rozlałby się na całą smugę
  const kolor = (p) => hdrBezpieczny(textureLoad(scena, p)).rgb;

  // ── 5. grzebień próbek wzdłuż drogi
  // Alfa: ułamek piksela pokryty rozmyciem (reszta — obraz pod spodem, ostry); piksel ostry (okręt gracza) — alfa − 2.
  const kSmuga = Fn(() => {
    const px = ivec2(int(globalId.x), int(globalId.y)).toVar();
    const roz = ivec2(int(U.rozm.x), int(U.rozm.y)).toVar();
    If(px.x.greaterThanEqual(roz.x).or(px.y.greaterThanEqual(roz.y)), () => { Return(); });
    const kaf = vec4(0).toVar();
    kaf.assign(drogaKafla(px));
    const Lt = float(0).toVar();
    Lt.assign(kaf.z);
    If(Lt.lessThan(PROG_PX), () => { Return(); });     // nakładka nie czyta takiego kafla
    const wl = vec4(0).toVar();
    wl.assign(textureLoad(wektory, px));
    const ostry = bool(false).toVar();
    ostry.assign(wl.w.greaterThan(0.5));
    const Lp = float(0).toVar();
    Lp.assign(length(wl.xy));
    const c0 = vec2(0).toVar();
    c0.assign(vec2(float(px.x), float(px.y)).add(0.5));
    // własna droga ≈ droga kafla: jedna rodzina próbek (wzdłuż WŁASNEJ drogi)
    const rowny = bool(false).toVar();
    rowny.assign(ostry.not().and(length(wl.xy.sub(kaf.xy)).lessThan(Lt.mul(0.12).add(0.5))));
    const vt = vec2(0).toVar();
    vt.assign(select(rowny, wl.xy, kaf.xy));
    const L = float(0).toVar();
    L.assign(max(length(vt), 1e-3));
    const e = vec2(0).toVar();
    e.assign(vt.div(L));
    const N = float(0).toVar();
    N.assign(probek(L, U.par.z));
    const krok = float(0).toVar();
    krok.assign(L.div(N));
    const suma = vec3(0).toVar(), A = float(0).toVar(), O = float(0).toVar();
    Loop({ start: int(0), end: int(N), type: 'int', condition: '<' }, ({ i }) => {
      const s = float(0).toVar();
      s.assign(float(i).add(0.5).div(N).sub(0.5));
      const y = ivec2(0).toVar();
      y.assign(ivec2(floor(c0.add(vt.mul(s)))));
      const wa = float(0).toVar(), poza = bool(false).toVar();
      poza.assign(y.x.lessThan(0).or(y.y.lessThan(0)).or(y.x.greaterThanEqual(roz.x)).or(y.y.greaterThanEqual(roz.y)));
      If(poza.not(), () => {
        const q = vec4(0).toVar();
        q.assign(textureLoad(wektory, y));
        If(q.w.greaterThan(0.5), () => {
          // okręt gracza nie smuży się: przy nim liczą się pozostałe próbki; dla samego okrętu — zostaje on
          If(ostry, () => { O.addAssign(1); });
          Continue();
        });
        // rzecz w y przejeżdża przez piksel, gdy jej droga sięga tak daleko; rzecz za pikselem widać, gdy odjechał piksel
        const odl = abs(s).mul(L).toVar();
        const zY = clamp(abs(dot(q.xy, e)).mul(0.5).sub(odl).div(krok).add(0.5), 0, 1);
        const zX = clamp(Lp.mul(0.5).sub(odl).div(krok).add(0.5), 0, 1);
        const przed = clamp(float(1).add(q.z.sub(wl.z).div(max(q.z, wl.z).mul(0.04).add(1e-7))), 0, 1);
        wa.assign(select(rowny, max(zY, zX), przed.mul(zY).add(float(1).sub(przed).mul(select(ostry, float(0), zX)))));
        If(wa.greaterThan(0), () => { suma.addAssign(kolor(y).mul(wa)); A.addAssign(wa); });
      });
      // reszta czasu migawki: widać rzecz piksela (rozmytą własną drogą albo ostrą spod spodu)
      const reszta = float(1).sub(wa).toVar();
      If(reszta.greaterThan(0.001), () => {
        If(ostry.not().and(Lp.greaterThan(1.5)), () => {
          const z = ivec2(0).toVar();
          z.assign(clamp(ivec2(floor(c0.add(wl.xy.mul(s)))), ivec2(0), roz.sub(1)));
          const qz = textureLoad(wektory, z).toVar();
          If(qz.w.lessThan(0.5), () => { suma.addAssign(kolor(z).mul(reszta)); A.addAssign(reszta); });
        }).Else(() => { O.addAssign(reszta); });
      });
    });
    const razem = A.add(O).toVar();
    const wynik = vec4(0).toVar();
    If(razem.greaterThan(1e-4), () => { wynik.assign(vec4(suma, A).div(razem)); });
    textureStore(smuga, uvec2(px), vec4(wynik.rgb, select(ostry, wynik.a.sub(2), wynik.a)));
  })().compute([1, 1, 1], [8, 8, 1]).setName('rozmycieSmuga');

  // ── nakładka: wypełnienie odstępów grzebienia i złożenie z obrazem w celu sceny (próbki MSAA pod spodem zostają)
  const mat = new NodeMaterial();
  mat.name = 'Core3D.rozmycieRuchu';
  mat.depthTest = false;
  mat.depthWrite = false;
  mat.fog = false;
  mat.lights = false;
  mat.blending = CustomBlending;
  mat.blendEquation = mat.blendEquationAlpha = AddEquation;
  mat.blendSrc = OneFactor;
  mat.blendDst = OneMinusSrcAlphaFactor;
  // alfa celu sceny niesie znaczniki Słońca (reguła `slonce-gry`) — rozmycie jej nie rusza
  mat.blendSrcAlpha = ZeroFactor;
  mat.blendDstAlpha = OneFactor;
  mat.fragmentNode = Fn(() => {
    const px = ivec2(0).toVar();
    px.assign(ivec2(floor(screenCoordinate.xy)));
    const kaf = vec4(0).toVar();
    kaf.assign(drogaKafla(px));
    If(kaf.z.lessThan(PROG_PX), () => { Discard(); });
    const F0 = vec4(0).toVar();
    F0.assign(textureLoad(smuga, px));
    const ostry = bool(false).toVar();
    ostry.assign(F0.a.lessThan(-0.5));
    const wl = textureLoad(wektory, px).toVar();
    const rowny = bool(false).toVar();
    rowny.assign(ostry.not().and(length(wl.xy.sub(kaf.xy)).lessThan(kaf.z.mul(0.12).add(0.5))));
    const vt = vec2(0).toVar();
    vt.assign(select(rowny, wl.xy, kaf.xy));
    const N = float(0).toVar();
    N.assign(probek(max(length(vt), 1e-3), U.par.z));
    const krok = vec2(0).toVar(), c0 = vec2(0).toVar();
    krok.assign(vt.div(N));
    c0.assign(vec2(float(px.x), float(px.y)).add(0.5));
    const roz = ivec2(int(U.rozm.x), int(U.rozm.y)).sub(1).toVar();
    const suma = vec4(0).toVar(), n = float(0).toVar();
    Loop({ start: int(0), end: int(N), type: 'int', condition: '<' }, ({ i }) => {
      const y = clamp(ivec2(floor(c0.add(krok.mul(float(i).add(0.5).div(N).sub(0.5))))), ivec2(0), roz);
      const F = textureLoad(smuga, y).toVar();
      If(F.a.lessThan(-0.5).notEqual(ostry), () => { Continue(); });
      suma.addAssign(F);
      n.addAssign(1);
    });
    const w = vec4(0).toVar();
    w.assign(suma.div(max(n, 1)));
    If(ostry, () => { w.a.addAssign(2); });
    return vec4(max(w.rgb, vec3(0)), clamp(w.a, 0, 1));
  })();
  const quad = new QuadMesh(mat);
  quad.name = 'Core3D.rozmycieRuchu';

  return { U, bryly, prost, wektory, smuga, kernele: [kMaska, kWektory, kKafle, kZasieg, kSmuga], quad, mat };
}
