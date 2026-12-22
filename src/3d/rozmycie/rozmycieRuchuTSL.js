// src/3d/rozmycie/rozmycieRuchuTSL.js
//
// ROZMYCIE RUCHU — kernele i nakładka (TSL). Opis metody, wybór i kontrakt: `rozmycieRuchu.js`; reguła `rozmycie-ruchu`.
//
// Wejście: obraz świata po rozwiązaniu MSAA (`composerTarget.texture`, bez przezroczystych rzeczy gracza) i jego głębia
// (MSAA — próbka 0). Sześć kerneli w JEDNYM `renderer.compute(lista)` i jeden quad:
//  1. maska  — kafel 32 × 32 px: które bryły ruchome (prostokąty z CPU) mogą go dotykać (bit = bryła),
//  2. wektory — piksel: droga na ekranie w czasie migawki [px] z głębi i prędkości świata albo bryły, bliskość (near / Z),
//     klasa (1 — ostre: okręt gracza; 0,4 — wolne na tle szybkiego: statek lecący równo z graczem; 0 — reszta),
//  3. kafle  — kafel: najdłuższa droga w kaflu,
//  4. rozsianie i 5. zasięg — kafel: najdłuższa droga, której smuga SIĘGA kafla (smuga wychodzi poza sylwetkę),
//  6. smuga  — piksel: grzebień próbek co M px wzdłuż drogi, z rozróżnieniem, co kogo zasłania.
//  Nakładka: M kolejnych pikseli wzdłuż tej samej drogi (parami — jeden odczyt dwuliniowy) — wypełnia odstępy grzebienia.
//  Razem każdy piksel drogi trafiony dokładnie raz (uśrednienie bez szumu, pasków i kreskowania drobnych świateł) za
//  ~1,6 · √L odczytów zamiast L. Grzebień jest rzadszy niż nakładka: jego próbka kosztuje dwa, trzy odczyty, tamtej jeden.
//
// Pozycje: wszystko w układzie WIDOKU kamery (metry od oka) — świata przy 5–60 mln j. shader nie widzi.
import {
  ClampToEdgeWrapping, HalfFloatType, LinearFilter, NearestFilter, NoBlending, NodeMaterial, QuadMesh, RGBAFormat,
  StorageBufferAttribute, StorageTexture, Vector4
} from 'three/webgpu';
import {
  Break, Continue, Discard, Fn, If, Loop, Return, abs, all, atomicLoad, atomicMax, atomicStore, bool, ceil, clamp, dot, float, floor, globalId, int, ivec2, length,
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
/** Najwięcej ciał niebieskich, których tarcza zostaje ostra. */
export const CIAL_MAX = 4;
/** Pojemność buforów kafli: do 8192 × 8192 px. */
export const KAFLI_MAX = 256 * 256;
/** Najszerszy odstęp grzebienia [px, parzysty]; nakładka robi połowę tylu odczytów. */
export const ODSTEP_MAX = 56;
/** Klasy piksela w alfie wektorów: świat 0, bryła ruchoma, bryła wolna na tle szybkiego świata; okręt gracza 1. */
const KLASA_BRYLY = 0.1, KLASA_WOLNE = 0.4;
/** Kafel gładki: najkrótsza droga wobec najdłuższej w kaflu i przyrost drogi na kafel odległości. */
const GLADKO_W_KAFLU = 0.8, GLADKO_NA_KAFEL = 0.14;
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

/** Odstęp grzebienia dla drogi o dłuższej składowej Lm [px] i liczba jego próbek na stronę — lustro CPU: `grzebien`. */
const odstep = (Lm) => clamp(ceil(sqrt(Lm.mul(1.25))).mul(2), 2, ODSTEP_MAX);
const naStrone = (Lm, M) => floor(Lm.div(M.mul(2)).add(0.5));
export function grzebien(Lm) {
  const M = Math.min(ODSTEP_MAX, Math.max(2, 2 * Math.ceil(Math.sqrt(Lm * 1.25)))), K = Math.floor(Lm / (2 * M) + 0.5), wagi = [];
  for (let k = -K; k <= K; k++) wagi.push(Math.min(1, Math.max(0, (Lm / 2 - Math.abs(k) * M) / M + 0.5)));
  return { M, K, wagi };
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
    par: uniform(new Vector4(1, 100, 0, 0)),       // px na jednostkę tangensa, najdłuższa smuga [px]
    liczba: uniform(0, 'int'),
    cial: uniform(0, 'int')
  };
  const bryly = uniformArray(Array.from({ length: BRYL_MAX * BRYLA_VEC4 }, () => new Vector4(0, 0, 0, 0)), 'vec4');
  const prost = uniformArray(Array.from({ length: BRYL_MAX }, () => new Vector4(0, 0, 0, 0)), 'vec4');
  // ciała niebieskie: środek w widoku, promień² (powierzchnia z zapasem na góry)
  const ciala = uniformArray(Array.from({ length: CIAL_MAX }, () => new Vector4(0, 0, 0, 0)), 'vec4');
  const wektory = cel('rozmycie.wektory', NearestFilter);
  const smuga = cel('rozmycie.smuga', LinearFilter);
  const bufMaski = storage(new StorageBufferAttribute(new Uint32Array(KAFLI_MAX), 1), 'uint', KAFLI_MAX).setName('rozmycieMaska');
  const bufKafli = storage(new StorageBufferAttribute(new Float32Array(KAFLI_MAX * 4), 4), 'vec4', KAFLI_MAX).setName('rozmycieKafle');
  const bufZasiegu = storage(new StorageBufferAttribute(new Float32Array(KAFLI_MAX * 4), 4), 'vec4', KAFLI_MAX).setName('rozmycieZasieg');
  // najdłuższa smuga sięgająca kafla: długość × 8 w górnych 16 bitach, numer kafla źródłowego w dolnych (atomicMax)
  const bufSiega = storage(new StorageBufferAttribute(new Uint32Array(KAFLI_MAX), 1), 'uint', KAFLI_MAX).toAtomic().setName('rozmycieSiega');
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
    atomicStore(bufSiega.element(nrKafla(kx, ky)), uint(0));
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
          klasa.assign(max(s.w, KLASA_BRYLY));
          Break();
        });
      });
    });
    // powierzchnia ciała niebieskiego w tle stoi — także w hipercruisie; grunt, nad którym
    // okręt leci nisko, nie jest na liście i smuży się jak reszta świata
    If(U.cial.greaterThan(0).and(klasa.lessThan(KLASA_BRYLY)).and(d.lessThan(1)), () => {
      const p = vec3(t.x, t.y, -1).div(w).toVar();
      Loop({ start: int(0), end: U.cial, type: 'int', condition: '<' }, ({ i }) => {
        const c = ciala.element(i), q = p.sub(c.xyz).toVar();
        If(dot(q, q).lessThan(c.w), () => { D.assign(vec3(0)); Break(); });
      });
    });
    // pochodna rzutu po czasie × migawka [px]; oś y ekranu w dół; tło (głębia 1) stoi
    const naEkran = (d3) => d3.xy.add(t.mul(d3.z)).mul(w).mul(U.par.x);
    const v = vec2(0).toVar();
    v.assign(naEkran(D));
    // statek lecący równo: jego krawędzi pilnujemy jak krawędzi okrętu gracza (KLASA_WOLNE)
    If(klasa.equal(KLASA_BRYLY).and(length(v).lessThan(length(naEkran(U.droga.xyz)).mul(0.3))), () => { klasa.assign(KLASA_WOLNE); });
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
    const naj = vec2(0).toVar(), naj2 = float(0).toVar(), min2 = float(1e9).toVar(), ostre = float(0).toVar();
    const gx = int(U.rozm.x).sub(1).toVar(), gy = int(U.rozm.y).sub(1).toVar();
    Loop({ start: int(0), end: int(64), type: 'int', condition: '<' }, ({ i }) => {
      const q = vec4(0).toVar();
      q.assign(textureLoad(wektory, ivec2(min(kx.mul(KAFEL).add(i.mod(8).mul(4)).add(2), gx), min(ky.mul(KAFEL).add(i.div(8).mul(4)).add(2), gy))));
      ostre.assign(max(ostre, select(q.w.greaterThan(0.2), float(1), float(0))));
      const l2 = dot(q.xy, q.xy).toVar();
      min2.assign(min(min2, l2));
      If(l2.greaterThan(naj2), () => { naj2.assign(l2); naj.assign(q.xy); });
    });
    bufKafli.element(nrKafla(kx, ky)).assign(vec4(naj, sqrt(naj2),
      // 2 — klasa chroniona w kaflu; inaczej najkrótsza droga kafla wobec najdłuższej (0–1)
      select(ostre.greaterThan(0.5), float(2), sqrt(min2.div(max(naj2, 1e-6))))));
  })().compute([1, 1, 1], [8, 8, 1]).setName('rozmycieKafle');

  // ── 4. rozsianie: kafel zgłasza swoją najdłuższą drogę wszystkim kaflom, których sięga jej smuga (trzy ścieżki)
  const naSciezce = (kx, ky, e, a, b) => [kx.add(int(floor(e.x.mul(float(a)).sub(e.y.mul(float(b))).add(0.5)))).toVar(), ky.add(int(floor(e.y.mul(float(a)).add(e.x.mul(float(b))).add(0.5)))).toVar()];
  const wKadrze = (x, y) => x.greaterThanEqual(0).and(y.greaterThanEqual(0)).and(x.lessThan(kafX())).and(y.lessThan(kafY()));
  const kRozsianie = Fn(() => {
    const kx = int(globalId.x).toVar(), ky = int(globalId.y).toVar();
    If(kx.greaterThanEqual(kafX()).or(ky.greaterThanEqual(kafY())), () => { Return(); });
    const k = vec4(0).toVar();
    k.assign(bufKafli.element(nrKafla(kx, ky)));
    If(k.z.lessThan(PROG_PX), () => { Return(); });
    const e = k.xy.div(k.z).toVar(), n = int(ceil(k.z.mul(0.5).div(KAFEL))).add(1).toVar();
    const wpis = uint(0).toVar();
    wpis.assign(uint(min(k.z.mul(8), 65535)).shiftLeft(uint(16)).bitOr(nrKafla(kx, ky)));
    Loop({ start: int(0), end: n.mul(2).add(1).mul(3), type: 'int', condition: '<' }, ({ i }) => {
      const [x, y] = naSciezce(kx, ky, e, i.div(3).sub(n), i.mod(3).sub(1));
      If(wKadrze(x, y), () => { atomicMax(bufSiega.element(nrKafla(x, y)), wpis); });
    });
  })().compute([1, 1, 1], [8, 8, 1]).setName('rozmycieRozsianie');

  // Klasa chroniona (okręt gracza, statek lecący równo): 0 — nie, 0,4 / 1.
  const chroniona = (k) => select(k.greaterThan(0.2), k, float(0));

  // ── 5. najdłuższa droga, której smuga sięga kafla, i to, co muszą sprawdzać jego próbki
  const kZasieg = Fn(() => {
    const kx = int(globalId.x).toVar(), ky = int(globalId.y).toVar();
    If(kx.greaterThanEqual(kafX()).or(ky.greaterThanEqual(kafY())), () => { Return(); });
    const w0 = vec4(0).toVar(), ostre = float(0).toVar(), siega = uint(0).toVar();
    siega.assign(atomicLoad(bufSiega.element(nrKafla(kx, ky))));
    If(siega.notEqual(uint(0)), () => { w0.assign(bufKafli.element(siega.bitAnd(uint(0xffff)))); });
    If(w0.z.lessThan(PROG_PX), () => { bufZasiegu.element(nrKafla(kx, ky)).assign(vec4(0)); Return(); });
    Loop({ start: int(0), end: int(9), type: 'int', condition: '<' }, ({ i }) => {
      const x = kx.add(i.mod(3)).sub(1).toVar(), y = ky.add(i.div(3)).sub(1).toVar();
      If(wKadrze(x, y), () => { If(bufKafli.element(nrKafla(x, y)).w.greaterThan(1.5), () => { ostre.assign(2); }); });
    });
    // w — co muszą sprawdzać próbki kafla: 2 — klasa chroniona (okręt gracza, statek lecący równo) w tym albo sąsiednim
    // kaflu, 1 — chroniona albo skok drogi (krawędź bliskie / dalekie) na drodze smugi, 0 — kafel GŁADKI: droga zmienia
    // się wzdłuż smugi powoli, liczy się każda próbka i każdy piksel idzie własną drogą (sam odczyt obrazu)
    If(ostre.equal(0), () => {
      const wl = vec4(0).toVar();
      wl.assign(bufKafli.element(nrKafla(kx, ky)));
      const e = w0.xy.div(w0.z).toVar(), n = int(ceil(w0.z.mul(0.5).div(KAFEL))).add(1).toVar();
      If(wl.w.lessThan(GLADKO_W_KAFLU), () => { ostre.assign(1); });
      Loop({ start: int(0), end: n.mul(2).add(1).mul(3), type: 'int', condition: '<' }, ({ i }) => {
        If(ostre.greaterThan(0.5), () => { Break(); });
        // trzy ścieżki kafli obok siebie: środek drogi i po jednym kaflu z każdej strony
        const [x, y] = naSciezce(kx, ky, e, i.div(3).sub(n), i.mod(3).sub(1));
        If(wKadrze(x, y), () => {
          const k = bufKafli.element(nrKafla(x, y)).toVar(), od = float(max(abs(x.sub(kx)), abs(y.sub(ky)))).toVar();
          // na gładkiej powierzchni droga rośnie ku oku o kilkanaście procent na kafel
          If(k.w.greaterThan(1.5).or(k.w.lessThan(GLADKO_W_KAFLU)).or(abs(k.z.sub(wl.z)).greaterThan(wl.z.mul(od.mul(GLADKO_NA_KAFEL).add(0.08)))), () => { ostre.assign(1); });
        });
      });
    });
    bufZasiegu.element(nrKafla(kx, ky)).assign(vec4(w0.xyz, ostre));
  })().compute([1, 1, 1], [8, 8, 1]).setName('rozmycieZasieg');

  // Droga kafla piksela
  const drogaKafla = (px) => bufZasiegu.element(nrKafla(px.x.div(KAFEL), px.y.div(KAFEL)));

  // Odczyt dwuliniowy w środku piksela dłuższej osi: krok idzie po całych pikselach, więc miesza tylko dwa sąsiednie z osi
  // krótszej (linie równoległe do drogi zostają gładkie). Obraz przez siatkę bezpieczeństwa — jeden NaN rozlałby się na smugę.
  const scenaLin = texture(scena, vec2(0)), smugaLin = texture(smuga, vec2(0));
  const kolor = (c) => hdrBezpieczny(texture(scenaLin, c.div(U.rozm.xy), float(0))).rgb;

  /** Wspólne dla grzebienia i nakładki: rodzina próbek piksela. `rowny` — piksel idzie własną drogą (≈ droga kafla). */
  const rodzina = (px) => {
    const kaf = vec4(0).toVar(), wl = vec4(0).toVar(), ostry = bool(false).toVar(), rowny = bool(false).toVar(), vt = vec2(0).toVar();
    kaf.assign(drogaKafla(px));
    wl.assign(textureLoad(wektory, px));
    ostry.assign(wl.w.greaterThan(0.5));
    rowny.assign(ostry.not().and(kaf.w.lessThan(0.5).or(length(wl.xy.sub(kaf.xy)).lessThan(kaf.z.mul(0.12).add(0.5)))));
    vt.assign(select(rowny, wl.xy, kaf.xy));
    const Lm = float(0).toVar(), ds = vec2(0).toVar(), M = float(0).toVar(), c0 = vec2(0).toVar();
    Lm.assign(max(max(abs(vt.x), abs(vt.y)), 1e-3));   // droga w pikselach dłuższej osi
    ds.assign(vt.div(Lm));                             // krok o jeden piksel dłuższej osi
    M.assign(odstep(Lm));
    c0.assign(vec2(float(px.x), float(px.y)).add(0.5));
    return { kaf, wl, ostry, rowny, vt, Lm, ds, M, c0 };
  };

  // ── 6. grzebień próbek wzdłuż drogi
  // rgb — suma rozmytych barw, alfa — jaką część migawki piksel pokazuje rozmyte (reszta: obraz pod spodem, ostry).
  const kSmuga = Fn(() => {
    const px = ivec2(int(globalId.x), int(globalId.y)).toVar();
    const roz = ivec2(int(U.rozm.x), int(U.rozm.y)).toVar();
    If(px.x.greaterThanEqual(roz.x).or(px.y.greaterThanEqual(roz.y)), () => { Return(); });
    If(drogaKafla(px).z.lessThan(PROG_PX), () => { textureStore(smuga, uvec2(px), vec4(0)); Return(); });
    const { kaf, wl, ostry, rowny, Lm, ds, M, c0 } = rodzina(px);
    const Lp = float(0).toVar(), r = float(0).toVar(), e = vec2(0).toVar(), krok = float(0).toVar();
    Lp.assign(length(wl.xy));
    r.assign(length(ds));                              // px drogi na piksel dłuższej osi
    e.assign(ds.div(r));
    krok.assign(M.mul(r));
    const suma = vec3(0).toVar(), A = float(0).toVar(), O = float(0).toVar(), K = int(0).toVar();
    K.assign(int(naStrone(Lm, M)));
    Loop({ start: K.negate(), end: K, type: 'int', condition: '<=' }, ({ i }) => {
      const s = float(0).toVar(), wt = float(0).toVar(), c = vec2(0).toVar(), y = ivec2(0).toVar();
      s.assign(float(i).mul(M));
      wt.assign(clamp(Lm.mul(0.5).sub(abs(s)).div(M).add(0.5), 0, 1));     // ułamek migawki próbki (końce niepełne)
      c.assign(c0.add(ds.mul(s)));
      y.assign(ivec2(floor(c)));
      const wa = float(0).toVar(), poza = bool(false).toVar();
      poza.assign(c.x.lessThan(0).or(c.y.lessThan(0)).or(y.x.greaterThanEqual(roz.x)).or(y.y.greaterThanEqual(roz.y)));
      // własna droga piksela i okręt daleko od niej: każda próbka się liczy
      If(rowny.and(kaf.w.lessThan(0.5)).and(poza.not()), () => { suma.addAssign(kolor(c).mul(wt)); A.addAssign(wt); Continue(); });
      If(poza.not(), () => {
        const q = vec4(0).toVar();
        q.assign(textureLoad(wektory, y));
        If(q.w.greaterThan(0.5), () => {
          // okręt gracza się nie smuży: przy nim liczą się pozostałe próbki; na samym okręcie — zostaje on
          If(ostry, () => { O.addAssign(wt); });
          Continue();
        });
        // rzecz w y przejeżdża przez piksel, gdy jej droga sięga tak daleko; rzecz za pikselem widać, gdy odjechał piksel
        const odl = abs(s).mul(r).toVar();
        const zY = clamp(abs(dot(q.xy, e)).mul(0.5).sub(odl).div(krok).add(0.5), 0, 1);
        const zX = clamp(Lp.mul(0.5).sub(odl).div(krok).add(0.5), 0, 1);
        const przed = clamp(float(1).add(q.z.sub(wl.z).div(max(q.z, wl.z).mul(0.04).add(1e-7))), 0, 1);
        // bliżej i wolniej niż piksel: stoi mu na drodze, ale go nie odwiedza
        const blizej = select(q.z.greaterThan(wl.z.mul(1.04)), zY, float(1));
        wa.assign(select(rowny, blizej, przed.mul(zY).add(float(1).sub(przed).mul(select(ostry, float(0), zX)))).mul(wt));
        If(wa.greaterThan(0), () => { suma.addAssign(kolor(c).mul(wa)); A.addAssign(wa); });
      });
      // reszta czasu migawki: widać rzecz piksela (rozmytą własną drogą albo ostrą spod spodu)
      const reszta = wt.sub(wa).toVar();
      If(reszta.greaterThan(0.001), () => {
        If(ostry.not().and(Lp.greaterThan(1.5)), () => {
          const cz = vec2(0).toVar();
          cz.assign(clamp(c0.add(wl.xy.mul(s.div(Lm))), vec2(0.5), U.rozm.xy.sub(0.5)));
          const qz = vec4(0).toVar();
          qz.assign(textureLoad(wektory, ivec2(floor(cz))));
          const zZ = clamp(length(qz.xy).mul(0.5).sub(abs(s).div(Lm).mul(Lp)).div(krok).add(0.5), 0, 1);
          const wz = float(0).toVar();
          wz.assign(select(qz.w.greaterThan(0.5), float(0), select(qz.z.greaterThan(wl.z.mul(1.04)), zZ, float(1))).mul(reszta));
          If(wz.greaterThan(0), () => { suma.addAssign(kolor(cz).mul(wz)); A.addAssign(wz); });
        }).Else(() => { O.addAssign(reszta); });
      });
    });
    const razem = A.add(O).toVar(), wynik = vec4(0).toVar();
    If(razem.greaterThan(1e-4), () => { wynik.assign(vec4(suma, A).div(razem)); });
    textureStore(smuga, uvec2(px), wynik);
  })().compute([1, 1, 1], [8, 8, 1]).setName('rozmycieSmuga');

  // ── nakładka: wypełnienie odstępów grzebienia i złożenie z obrazem w celu sceny (próbki MSAA pod spodem zostają)
  const mat = new NodeMaterial();
  mat.name = 'Core3D.rozmycieRuchu';
  mat.depthTest = false;
  mat.depthWrite = false;
  mat.fog = false;
  mat.lights = false;
  // Bez mieszania: w celu MSAA RGBA16F czyta ono i pisze cztery próbki na piksel (0,19 z 0,21 ms nakładki). Resztę obrazu
  // bierze z tekstury rozwiązanej — po końcowym rozwiązaniu to ta sama średnia. Alfa ze sceny bez zmian: niesie znaczniki
  // Słońca (reguła `slonce-gry`). Piksele bez rozmycia (okręt, planeta, niebo) zostają ze swoimi próbkami (`Discard`).
  mat.blending = NoBlending;
  mat.fragmentNode = Fn(() => {
    const px = ivec2(0).toVar();
    px.assign(ivec2(floor(screenCoordinate.xy)));
    const w = vec4(0).toVar();
    If(drogaKafla(px).z.lessThan(PROG_PX), () => { Discard(); });
    const { kaf, wl, ds, M, c0 } = rodzina(px);
    // M kolejnych pikseli dłuższej osi parami: środek między dwoma = ich średnia z jednego odczytu
    const n = float(0).toVar(), par = float(0).toVar();
    par.assign(M.mul(0.5));
    Loop({ start: int(0), end: int(par), type: 'int', condition: '<' }, ({ i }) => {
      const c = vec2(0).toVar();
      c.assign(clamp(c0.add(ds.mul(float(i).mul(2).sub(par).add(0.5))), vec2(0.5), U.rozm.xy.sub(0.5)));
      // przy okręcie: próbki tylko z tej samej strony jego krawędzi
      If(kaf.w.greaterThan(1.5), () => { If(chroniona(textureLoad(wektory, ivec2(floor(c))).w).sub(chroniona(wl.w)).abs().greaterThan(0.2), () => { Continue(); }); });
      w.addAssign(texture(smugaLin, c.div(U.rozm.xy), float(0)));
      n.addAssign(1);
    });
    w.divAssign(max(n, 1));
    If(w.a.lessThan(0.002), () => { Discard(); });
    const S = vec4(0).toVar();
    S.assign(hdrBezpieczny(textureLoad(scena, px)));
    return vec4(max(w.rgb, vec3(0)).add(S.rgb.mul(clamp(float(1).sub(w.a), 0, 1))), S.a);
  })();
  const quad = new QuadMesh(mat);
  quad.name = 'Core3D.rozmycieRuchu';

  return { U, bryly, prost, ciala, wektory, smuga, kernele: [kMaska, kWektory, kKafle, kRozsianie, kZasieg, kSmuga], quad, mat };
}
