// src/3d/rozmycie/rozmycieRuchuTSL.js
//
// ROZMYCIE RUCHU — kernele i nakładka (TSL). Opis metody, wybór i kontrakt: `rozmycieRuchu.js`; reguła `rozmycie-ruchu`.
//
// Wejście: obraz świata po rozwiązaniu MSAA (`composerTarget.texture`, bez przezroczystych rzeczy gracza) i jego głębia
// (MSAA — próbka 0). Sześć kerneli w JEDNYM `renderer.compute(lista)` i jeden quad:
//  1. maska  — kafel 32 × 32 px: które bryły ruchome (prostokąty z CPU) mogą go dotykać (bit = bryła),
//  2. wektory — piksel: droga na ekranie w czasie migawki [px] z głębi i prędkości świata albo bryły, bliskość (near / Z),
//     klasa (1 — ostre: okręt gracza; 0,4 — wolne na tle szybkiego: statek lecący równo z graczem; 0 — reszta),
//  3. kafle  — kafel: najdłuższa droga w kaflu i numer ruchu, do którego należy (świat albo bryła),
//  4. rozsianie i 5. zasięg — kafel: najdłuższa droga, której smuga SIĘGA kafla (smuga wychodzi poza sylwetkę),
//     Z kafla piksel bierze DŁUGOŚĆ i numer ruchu, a KIERUNEK liczy sam (`rodzina`): przy przesunięciu bez obrotu zależy on
//     tylko od miejsca na ekranie, nie od głębi, więc linia równoległa do jazdy zostaje linią,
//  6. smuga  — piksel: grzebień próbek co M px wzdłuż drogi: własny obraz piksela i bliższe rzeczy, które przez niego przejeżdżają.
//  Nakładka: M kolejnych pikseli wzdłuż tej samej drogi (parami — jeden odczyt dwuliniowy) — wypełnia odstępy grzebienia.
//  Rzeczy o drodze krótszej od odstępu grzebienia liczy sama, piksel po pikselu, każdą w oknie JEJ drogi.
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
/** Numer ruchu (0 — świat, i + 1 — bryła i) jedzie w klasie piksela jako drobny dodatek: 32 / 1024 nie sięga progów klas. */
export const NR_W_KLASIE = 1024;
/** Ten sam numer w czwartej liczbie kafla: cecha kafla (0–2) + 4 · numer. */
const cecha = (w) => w.sub(floor(w.mul(0.25)).mul(4)), nrRuchu = (w) => floor(w.mul(0.25));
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
  /** Tangensy piksela w osiach widoku. */
  const tangens = (px) => vec2(float(px.x).add(0.5).div(U.rozm.x).mul(2).sub(1).mul(U.rzut.x), float(1).sub(float(px.y).add(0.5).div(U.rozm.y).mul(2)).mul(U.rzut.y));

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
    const w = float(0).toVar(), odw = (g) => float(1).sub(g).mul(U.rzut.z).add(g.mul(U.rzut.w));
    w.assign(odw(d));
    // Lina węższa od piksela trafia w próbkę 0 co kilka pikseli i zostawała w smudze jako ostra, kropkowana linia: liczy się najbliższa
    // próbka, ale tylko wyraźnie bliższa. Na ukośnej ścianie próbki różnią się o metry, a pudła ekranów toru są cieńsze.
    if (scena.renderTarget?.samples > 1) {
      const dn = d.toVar();
      for (let i = 1; i < scena.renderTarget.samples; i++) dn.assign(min(dn, textureLoad(glebia, px, int(i))));
      If(odw(dn).greaterThan(w.mul(1.04)), () => { d.assign(dn); w.assign(odw(dn)); });
    }
    const t = vec2(0).toVar();
    t.assign(tangens(px));
    const D = vec3(0).toVar(), klasa = float(0).toVar(), nr = float(0).toVar();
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
          nr.assign(float(i.add(1)));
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
    textureStore(wektory, uvec2(px), vec4(v, w.mul(U.droga.w), klasa.add(nr.div(NR_W_KLASIE))));
  })().compute([1, 1, 1], [8, 8, 1]).setName('rozmycieWektory');

  // ── 3. najdłuższa droga w kaflu (siatka 8 × 8 odczytów co 4 px)
  const kKafle = Fn(() => {
    const kx = int(globalId.x).toVar(), ky = int(globalId.y).toVar();
    If(kx.greaterThanEqual(kafX()).or(ky.greaterThanEqual(kafY())), () => { Return(); });
    const naj = vec2(0).toVar(), naj2 = float(0).toVar(), najK = float(0).toVar(), min2 = float(1e9).toVar(), ostre = float(0).toVar();
    const gx = int(U.rozm.x).sub(1).toVar(), gy = int(U.rozm.y).sub(1).toVar();
    Loop({ start: int(0), end: int(64), type: 'int', condition: '<' }, ({ i }) => {
      const q = vec4(0).toVar();
      q.assign(textureLoad(wektory, ivec2(min(kx.mul(KAFEL).add(i.mod(8).mul(4)).add(2), gx), min(ky.mul(KAFEL).add(i.div(8).mul(4)).add(2), gy))));
      ostre.assign(max(ostre, select(q.w.greaterThan(0.2), float(1), float(0))));
      const l2 = dot(q.xy, q.xy).toVar();
      min2.assign(min(min2, l2));
      If(l2.greaterThan(naj2), () => { naj2.assign(l2); naj.assign(q.xy); najK.assign(q.w); });
    });
    const nr = floor(max(najK.sub(select(najK.greaterThan(0.2), float(KLASA_WOLNE), float(KLASA_BRYLY))), 0).mul(NR_W_KLASIE).add(0.5));
    bufKafli.element(nrKafla(kx, ky)).assign(vec4(naj, sqrt(naj2),
      // 2 — klasa chroniona w kaflu; inaczej najkrótsza droga kafla wobec najdłuższej (0–1)
      select(ostre.greaterThan(0.5), float(2), sqrt(min2.div(max(naj2, 1e-6)))).add(nr.mul(4))));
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
      If(wKadrze(x, y), () => { If(cecha(bufKafli.element(nrKafla(x, y)).w).greaterThan(1.5), () => { ostre.assign(2); }); });
    });
    // w — co muszą sprawdzać próbki kafla: 2 — klasa chroniona (okręt gracza, statek lecący równo) w tym albo sąsiednim
    // kaflu, 1 — chroniona albo skok drogi (krawędź bliskie / dalekie) na drodze smugi, 0 — kafel GŁADKI: droga zmienia
    // się wzdłuż smugi powoli, liczy się każda próbka i każdy piksel idzie własną drogą (sam odczyt obrazu)
    If(ostre.equal(0), () => {
      const wl = vec4(0).toVar();
      wl.assign(bufKafli.element(nrKafla(kx, ky)));
      const e = w0.xy.div(w0.z).toVar(), n = int(ceil(w0.z.mul(0.5).div(KAFEL))).add(1).toVar();
      If(cecha(wl.w).lessThan(GLADKO_W_KAFLU), () => { ostre.assign(1); });
      Loop({ start: int(0), end: n.mul(2).add(1).mul(3), type: 'int', condition: '<' }, ({ i }) => {
        If(ostre.greaterThan(0.5), () => { Break(); });
        // trzy ścieżki kafli obok siebie: środek drogi i po jednym kaflu z każdej strony
        const [x, y] = naSciezce(kx, ky, e, i.div(3).sub(n), i.mod(3).sub(1));
        If(wKadrze(x, y), () => {
          const k = vec4(0).toVar(), kw = float(0).toVar(), od = float(max(abs(x.sub(kx)), abs(y.sub(ky)))).toVar();
          k.assign(bufKafli.element(nrKafla(x, y))); kw.assign(cecha(k.w));
          // na gładkiej powierzchni droga rośnie ku oku o kilkanaście procent na kafel
          If(kw.greaterThan(1.5).or(kw.lessThan(GLADKO_W_KAFLU)).or(abs(k.z.sub(wl.z)).greaterThan(wl.z.mul(od.mul(GLADKO_NA_KAFEL).add(0.08)))), () => { ostre.assign(1); });
        });
      });
    });
    bufZasiegu.element(nrKafla(kx, ky)).assign(vec4(w0.xyz, ostre.add(nrRuchu(w0.w).mul(4))));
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
    // Kierunek ruchu kafla W TYM PIKSELU. Kierunek przepisany z kafla rozlewał linie toru na boki, a na granicy kafli skakał.
    const D = vec3(0).toVar(), nr = int(0).toVar(), kier = vec2(0).toVar(), dl = float(0).toVar();
    nr.assign(int(nrRuchu(kaf.w)));
    D.assign(U.droga.xyz);
    If(nr.greaterThan(0), () => { D.assign(bryly.element(nr.sub(1).mul(BRYLA_VEC4).add(4)).xyz); });
    kaf.w.assign(cecha(kaf.w));
    kier.assign(D.xy.add(tangens(px).mul(D.z)).mul(vec2(1, -1)));
    dl.assign(length(kier));
    // w samym punkcie zbiegu (do 1 px) kierunku nie ma
    If(dl.mul(U.par.x).greaterThan(abs(D.z)), () => { kaf.xy.assign(kier.mul(kaf.z.div(dl))); });
    rowny.assign(ostry.not().and(kaf.w.lessThan(0.5).or(length(wl.xy.sub(kaf.xy)).lessThan(kaf.z.mul(0.12).add(0.5)))));
    vt.assign(select(rowny, wl.xy, kaf.xy));
    const Lm = float(0).toVar(), ds = vec2(0).toVar(), M = float(0).toVar(), c0 = vec2(0).toVar();
    Lm.assign(max(max(abs(vt.x), abs(vt.y)), 1e-3));   // droga w pikselach dłuższej osi
    ds.assign(vt.div(Lm));                             // krok o jeden piksel dłuższej osi
    M.assign(odstep(Lm));
    c0.assign(vec2(float(px.x), float(px.y)).add(0.5));
    return { kaf, wl, ostry, rowny, vt, Lm, ds, M, c0 };
  };

  // Dalszy kawałek TEJ SAMEJ powierzchni nie jest obcą rzeczą. Bliskość płaszczyzny zmienia się na ekranie liniowo, więc wystarcza jej
  // przyrost na piksel dłuższej osi. Z dwóch stron mniejszy: na krawędzi bryły jeden z nich to skok do tła.
  const przyrost = (wl, c0, ds) => {
    const przy = (s) => textureLoad(wektory, ivec2(clamp(floor(c0.add(ds.mul(s))), vec2(0), U.rozm.xy.sub(1)))).z;
    const w1 = przy(4).sub(wl.z).toVar(), w2 = wl.z.sub(przy(-4)).toVar();
    return select(w1.mul(w2).greaterThan(0), select(abs(w1).lessThan(abs(w2)), w1, w2), float(0)).mul(0.25);
  };
  /** Na ile rzecz q (o s pikseli dalej) leży przed powierzchnią piksela: 0 — ta sama albo dalsza, 1 — bliższa o 4%. */
  const bliska = (q, wl, wx, s) => { const pl = max(wl.z.add(wx.mul(s)), 0); return clamp(q.z.sub(pl).div(max(q.z, pl).mul(0.04).add(1e-7)), 0, 1); };
  /** Ruch w poprzek drogi piksela (tor za bryłą lecącą w bok) nie smuży się tą drogą: 1 — równolegle, 0 — od 29°. */
  const rownolegle = (wzdluz, calosc) => clamp(wzdluz.div(max(calosc, 1e-2)).mul(8).sub(7), 0, 1);

  // ── 6. grzebień próbek wzdłuż drogi
  // rgb — suma rozmytych barw, alfa — jaką część migawki piksel pokazuje rozmyte (reszta: obraz pod spodem, ostry).
  const kSmuga = Fn(() => {
    const px = ivec2(int(globalId.x), int(globalId.y)).toVar();
    const roz = ivec2(int(U.rozm.x), int(U.rozm.y));
    If(px.x.greaterThanEqual(roz.x).or(px.y.greaterThanEqual(roz.y)), () => { Return(); });
    If(drogaKafla(px).z.lessThan(PROG_PX), () => { textureStore(smuga, uvec2(px), vec4(0)); Return(); });
    const { kaf, wl, ostry, rowny, Lm, ds, M, c0 } = rodzina(px);
    const Lp = float(0).toVar(), r = float(0).toVar(), e = vec2(0).toVar(), krok = float(0).toVar();
    Lp.assign(length(wl.xy));
    r.assign(length(ds));                              // px drogi na piksel dłuższej osi
    e.assign(ds.div(r));
    krok.assign(M.mul(r));
    // Dwie części: OBCE — rzeczy bliższe, które w czasie migawki przejeżdżają przez piksel, i WŁASNE — droga samego piksela.
    // Wkład obcej rzeczy to jej pokrycie podzielone przez JEJ drogę, nie przez drogę kafla: inaczej smuga ciemniała w kaflu,
    // którego dosięga coś szybszego, i miała schodki co 32 px.
    const F = vec3(0).toVar(), A = float(0).toVar(), P = vec3(0).toVar(), nP = float(0).toVar(), N = float(0).toVar(), K = int(0).toVar();
    K.assign(int(naStrone(Lm, M)));
    N.assign(Lm.div(M));
    const gladki = bool(false).toVar(), wlasna = bool(false).toVar(), wx = float(0).toVar();
    gladki.assign(rowny.and(kaf.w.lessThan(0.5)));
    // droga krótsza od odstępu grzebienia: własny obraz uśredni nakładka (w oknie tej drogi, nie całego odstępu)
    wlasna.assign(ostry.not().and(Lp.greaterThan(1.5)).and(rowny.or(Lp.greaterThanEqual(krok))));
    If(rowny.not(), () => { wx.assign(przyrost(wl, c0, ds)); });
    Loop({ start: K.negate(), end: K, type: 'int', condition: '<=' }, ({ i }) => {
      const s = float(0).toVar(), wt = float(0).toVar(), c = vec2(0).toVar();
      s.assign(float(i).mul(M));
      wt.assign(clamp(Lm.mul(0.5).sub(abs(s)).div(M).add(0.5), 0, 1));     // ułamek migawki próbki (końce niepełne)
      c.assign(c0.add(ds.mul(s)));
      If(wlasna, () => {
        const cz = vec2(0).toVar();
        cz.assign(clamp(select(rowny, c, c0.add(wl.xy.mul(s.div(Lm)))), vec2(0.5), U.rozm.xy.sub(0.5)));
        const wz = float(0).toVar();
        wz.assign(wt);
        If(gladki.not(), () => {
          const qz = vec4(0).toVar();
          qz.assign(textureLoad(wektory, ivec2(floor(cz))));
          // bliżej i wolniej niż piksel: stoi mu na drodze, ale go nie odwiedza; okręt gracza się nie smuży
          const zZ = clamp(length(qz.xy).mul(0.5).sub(abs(s).div(Lm).mul(Lp)).div(krok).add(0.5), 0, 1);
          wz.mulAssign(select(qz.w.greaterThan(0.5), float(0), select(qz.z.greaterThan(wl.z.mul(1.04)), zZ, float(1))));
        });
        If(wz.greaterThan(0), () => { P.addAssign(kolor(cz).mul(wz)); nP.addAssign(wz); });
      });
      If(rowny.not().and(c.x.greaterThanEqual(0)).and(c.y.greaterThanEqual(0)).and(c.x.lessThan(U.rozm.x)).and(c.y.lessThan(U.rozm.y)), () => {
        const q = vec4(0).toVar();
        q.assign(textureLoad(wektory, ivec2(floor(c))));
        // okręt gracza niczego nie zasłania smugą: przy nim liczą się pozostałe próbki
        If(q.w.greaterThan(0.5), () => { If(ostry.not(), () => { N.subAssign(wt); }); }).Else(() => {
          const obca = float(0).toVar(), Ly = float(0).toVar(), lq = float(0).toVar(), odl = float(0).toVar();
          obca.assign(bliska(q, wl, wx, s)); lq.assign(length(q.xy));
          // krótszą drogę od odstępu grzebień by przeskoczył — te rzeczy bierze nakładka, piksel po pikselu
          If(obca.greaterThan(0).and(lq.greaterThanEqual(krok)), () => {
            Ly.assign(max(abs(dot(q.xy, e)), 1e-2));
            odl.assign(abs(s).mul(r));
            // część odcinka próbki, z której rzecz dosięga piksela; ruch w poprzek (od 29°) nie idzie tą drogą
            const zY = clamp(Ly.mul(0.5).sub(odl).div(krok).add(0.5), 0, 1).sub(clamp(Ly.mul(-0.5).sub(odl).div(krok).add(0.5), 0, 1));
            const wa = float(0).toVar();
            wa.assign(obca.mul(zY).mul(max(Lm.mul(r).div(Ly), 1)).mul(rownolegle(Ly, lq)));
            If(wa.greaterThan(0), () => { F.addAssign(kolor(c).mul(wa)); A.addAssign(wa); });
          });
        });
      });
    });
    const wynik = vec4(0).toVar();
    // niepewne pokrycie (okręt zabrał prawie wszystkie próbki) nie rozjaśnia: dzielnik nie spada poniżej jednej
    wynik.assign(vec4(F, A).div(max(max(N, A), min(Lm.div(M), 1))));
    If(nP.greaterThan(1e-3), () => { wynik.assign(vec4(wynik.rgb.add(P.div(nP).mul(float(1).sub(wynik.a))), 1)); });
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
    const { kaf, wl, rowny, ds, M, c0 } = rodzina(px);
    // M kolejnych pikseli dłuższej osi parami: środek między dwoma = ich średnia z jednego odczytu
    const n = float(0).toVar(), par = float(0).toVar(), jedzie = bool(false).toVar(), wolny = bool(false).toVar(), Lp = float(0).toVar(), W = vec4(0).toVar();
    par.assign(M.mul(0.5));
    const r = float(0).toVar(), krok = float(0).toVar(), mieszany = bool(false).toVar(), wx = float(0).toVar(), Z = vec4(0).toVar();
    r.assign(length(ds)); krok.assign(M.mul(r)); Lp.assign(length(wl.xy).div(r));
    jedzie.assign(length(wl.xy).greaterThan(1.5));
    // MIESZANY: piksel stoi albo jedzie wolniej niż odstęp grzebienia, a kafla dosięga coś szybszego (daleki mur obok szyny).
    // Z tekstury bierze samą szybką smugę. Własny obraz i wolne rzeczy obok liczy tu piksel po pikselu w oknie ICH drogi:
    // średnia z całego odstępu rozmywała je do 56 px i cięła obraz na kafle.
    mieszany.assign(rowny.not().and(Lp.lessThan(M)));
    wolny.assign(mieszany.and(jedzie));
    If(mieszany, () => { wx.assign(przyrost(wl, c0, ds)); });
    Loop({ start: int(0), end: int(par), type: 'int', condition: '<' }, ({ i }) => {
      const c = vec2(0).toVar(), o = float(0).toVar(), q = vec4(0).toVar(), v = vec4(0).toVar();
      o.assign(float(i).mul(2).sub(par).add(0.5));
      c.assign(clamp(c0.add(ds.mul(o)), vec2(0.5), U.rozm.xy.sub(0.5)));
      // zawsze pewny piksel pary: w środku między dwoma odczyt najbliższego byłby losowy
      const wPiksel = (p) => clamp(c0.add(ds.mul(p)), vec2(0.5), U.rozm.xy.sub(0.5));
      const p1 = o.sub(0.5).toVar();
      If(wolny.not(), () => { p1.addAssign(float(i.mod(2))); });
      If(mieszany.or(kaf.w.greaterThan(1.5)), () => { v.assign(textureLoad(wektory, ivec2(floor(wPiksel(p1))))); });
      // przy okręcie: próbki tylko z tej samej strony jego krawędzi
      If(kaf.w.greaterThan(1.5).and(chroniona(v.w).sub(chroniona(wl.w)).abs().greaterThan(0.2)), () => { Continue(); });
      q.assign(texture(smugaLin, c.div(U.rozm.xy), float(0)));
      If(mieszany, () => {
        // wolny sąsiad z kafla bez niczego szybszego trzyma w teksturze własny obraz, nie obcą smugę
        If(q.a.greaterThan(0.998).and(length(v.xy).lessThan(krok)), () => { q.assign(vec4(0)); });
        // Oba piksele pary osobno: jeden na parę trafiałby w kracie (okna, żebra) wciąż w to samo i obraz szachował.
        // Piksel jadący czyta oba piksele pary (z jednego na parę cienkie linie dwoiłyby się). Stojącemu wystarcza jeden, na zmianę
        // lewy i prawy: wciąż ten sam trafiałby w kracie (okna, żebra) w to samo i obraz szachował.
        const para = (p) => {
          const cp = vec2(0).toVar(), wz = float(0).toVar(), wo = float(0).toVar(), obca = float(0).toVar(), lq = float(0).toVar();
          cp.assign(wPiksel(p));
          obca.assign(bliska(v, wl, wx, p)); lq.assign(length(v.xy));
          If(lq.lessThan(krok).and(obca.greaterThan(0)), () => {
            const Ly = max(abs(dot(v.xy, ds)).div(r.mul(r)), 1e-2).toVar();     // [px dłuższej osi]
            wz.assign(obca.mul(clamp(Ly.mul(0.5).sub(abs(p)).add(0.5), 0, 1)).div(max(Ly, 1)).mul(rownolegle(Ly.mul(r), lq)));
          });
          If(wolny, () => { wo.assign(clamp(Lp.mul(0.5).sub(abs(p)).add(0.5), 0, 1).mul(float(1).sub(obca))); }).Else(() => { wz.mulAssign(2); });
          If(wz.add(wo).greaterThan(0), () => {
            const k = kolor(cp).toVar();
            Z.addAssign(vec4(k, 1).mul(wz)); W.addAssign(vec4(k, 1).mul(wo));
          });
        };
        para(p1);
        If(wolny, () => {
          const p2 = o.add(0.5).toVar();
          v.assign(textureLoad(wektory, ivec2(floor(wPiksel(p2)))));
          If(chroniona(v.w).sub(chroniona(wl.w)).abs().lessThan(0.2), () => { para(p2); });
        });
      }).ElseIf(jedzie.and(q.a.lessThan(0.998)), () => {
        // Piksel, który sam się smuży, bierze od sąsiadów także to, co u nich zostało ostre spod spodu (niebo za cienką liną).
        // Inaczej w to miejsce wracał jego własny ostry obraz i liny węższe od odstępu grzebienia stały w środku smugi.
        q.assign(vec4(q.rgb.add(kolor(c).mul(float(1).sub(q.a))), 1));
      });
      w.addAssign(q);
      n.addAssign(1);
    });
    w.divAssign(max(n, 1));
    If(w.a.lessThan(0.002).and(wolny.not()).and(Z.a.lessThan(0.002)), () => { Discard(); });
    const S = vec4(0).toVar();
    S.assign(hdrBezpieczny(textureLoad(scena, px)));
    If(W.a.greaterThan(0.01), () => { S.rgb.assign(W.rgb.div(W.a)); });
    S.rgb.assign(Z.rgb.div(max(Z.a, 1)).add(S.rgb.mul(float(1).sub(min(Z.a, 1)))));
    return vec4(max(w.rgb, vec3(0)).add(S.rgb.mul(clamp(float(1).sub(w.a), 0, 1))), S.a);
  })();
  const quad = new QuadMesh(mat);
  quad.name = 'Core3D.rozmycieRuchu';

  return { U, bryly, prost, ciala, wektory, smuga, kernele: [kMaska, kWektory, kKafle, kRozsianie, kZasieg, kSmuga], quad, mat };
}
