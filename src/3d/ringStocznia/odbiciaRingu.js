// ŚWIATŁO ODBITE RINGU 21 (etap 2 planu `docs/nowa-gra/PLAN-swiatlo-ringu-2026-12-22.md`): zasłonięcie nieba, odbicie
// Słońca i nocna łuna ulic, liczone na karcie promieniami po mapie wysokości planu miasta. Rachunek procesora (piramida
// maksimów, tabela tarasu, harmonogram okna): `src/game/ringStocznia/odbiciaPlanu21.js`.
//   stala — niebo i noc ścian: cały plan 18 m × 6 wysokości, RAZ pod kurtyną
//   grunt — niebo, noc i kierunek nieba gruntu: cały plan 9 m z mipmapami, RAZ pod kurtyną
//   okno  — odbicie Słońca: 1024 kolumny wokół oka. Słońce stoi względem ringu, więc kolumna policzona dla swojego miejsca
//           na obwodzie jest ważna na stałe; karta liczy tylko kolumny, które weszły do okna.
// Bez tekstur dochodzi światło Planety 21 (`swiatloPlanety`): zasłonięcie bierze z tych samych liczb co niebo.
// Teksel ściany to (a0, a1, b1, w górę): ściana o normalnej poziomej (ks, kt) dostaje a0 + a1·ks + b1·kt, dach „w górę”.
// Jednostka: barwa = albedo · natężenie, pełne Słońce = 1; odbicie to średnia ważona cosinusem z jasności trafień.
//
// AGENT: `select` z warunkiem WEKTOROWYM three r183 buduje jako `if (all(…))`, nie składowa po składowej i bez błędu.
// Wybór składowych rób `mix(a, b, step(…))`.
import * as T from 'three/webgpu';
import {
  Break, Fn, If, Loop, Return, abs, atan, clamp, cos, dot, exp, float, floor, fract, instanceIndex, int, ivec2, length, log2,
  max, min, mix, normalize, renderGroup, select, sin, smoothstep, sqrt, step, storage, texture, texture3D, textureStore, uint, uniform,
  uniformArray, uvec2, uvec3, vec2, vec3, vec4
} from 'three/tsl';
import { ALBEDO, G, daneOkaPlanu, kolumnaSlonca, oknoSlonca, piramidaWysokosci, tabelaTarasu, tarczaPlanety } from '../../game/ringStocznia/odbiciaPlanu21.js';
import { wysokoscDachu } from './cienDzielnicy.js';
import { cienWybuchow, dachyZMarginesem } from './cienWybuchow.js';
import { SWIATLO_RINGU, buforyLatarni, lampyWPunkcie, siatkaRingu } from './swiatloRingu.js';
import { oddajDanePoWyslaniu, oddajKopieCpu } from '../tsl/kopiaCpu.js';

const wspolny = (v, n) => uniform(v).setName(n).setGroup(renderGroup);
export const GI = {
  gi: wspolny(1, 'ring21Gi'),                 // bramka: 0 — dawne światło materiałów, okno stoi
  niebo: wspolny(1.2, 'ring21GiNiebo'),       // stałe nieba materiałów dobrano bez zasłonięcia, średnia widoczność to ok. 2/3
  odbicie: wspolny(1.8, 'ring21GiOdbicie'),   // siła światła odbitego, razem z nocnym
  noc: wspolny(1.5, 'ring21GiNoc'),
  reszta: wspolny(.05, 'ring21GiReszta'),     // tyle Słońca zostaje w cieniu zabudowy
  luna: wspolny(.65, 'ring21GiLuna'),
  // Światło Planety 21: 1 — z albedo tarczy. Na obrazie gry tarcza jest ok. 2,3 razy jaśniejsza, ale z taką siłą wypełnia każdy cień dnia.
  planeta: wspolny(1.3, 'ring21GiPlaneta'),
  okno: wspolny(new T.Vector4(0, 0, 0, 0), 'ring21GiOkno')   // s oka w planie, zasięg okna w lewo i w prawo [m], moc
};
// Barwy odbić, luminancja 1. Noc: okna (ciepłe i chłodne) z domieszką latarni, o ćwiartkę mniej nasycone od samej średniej,
// bo inaczej trawa i asfalt tracą własny odcień.
const BARWA_SLONCA = [1.119, .987, .782], BARWA_NOCY = [1.45, .91, .59], BARWA_NOCY_PLACU = [.78, 1.02, 1.45];
const BARWA_PLANETY = [.46, .48, .53];        // średnia tarczy: chmury na dwóch trzecich, reszta ocean; pełne Słońce = 1
const BARWA_TARASU = [.05, .044, .036];       // odbicie od zawiniętej części miasta, której plan nie zna
/** Nocna łuna na gruncie. Przy ścianie jest ciepła od okien i latarni, na otwartym placu przychodzi z całego miasta i jest
 *  chłodniejsza: trawa i asfalt mają tam własny odcień i nie zlewają się z elewacjami. `v` — udział widocznego nieba. */
const lunaGruntu = (v) => mix(vec3(...BARWA_NOCY), vec3(...BARWA_NOCY_PLACU), smoothstep(.35, .8, v));
/** Nocne otoczenie ścian i dachów maleje od ulicy ku górze: światło miasta przychodzi z witryn, latarni i niskich okien. Wyżej
 *  niż 45 m mnożnik stoi (o słabnięciu na wieżach decyduje `posrednie`). */
export const nocnySpadek = (h) => mix(float(1.25), .55, smoothstep(0, 45, h));
/** Tyle metrów przed ścianą rusza jej promień do światła walki (`odsun`), tak samo jak odczyt odbić. */
export const PRZED_SCIANA = G.SCIANA;
const K_ODBICIA = .69;                        // mnożnik Słońca źródła: między domami (.66) a gruntem (.72)
const ZASIEG_KROKU = 15000;                   // [m od miasta] dalej okno stoi; materiały czytają je do 8,5 km, zapas daje mu czas na zebranie
const PORCJI_W_TOKU = 16;                     // wypieku na karcie naraz, porcja to 16 rozkazów (ok. 13 ms)
const POL = Math.PI / 2, GRUPA = 128;   // wątków w grupie; przy 64 pełny rozkaz okna przekracza limit 65 535 grup

function tekstury() {
  const bryla = (nazwa, x, z, typ) => {
    const t = new T.Storage3DTexture(x, G.NY, z);
    t.name = 'Terra Nova / ' + nazwa; t.type = typ; t.format = T.RGBAFormat;
    t.generateMipmaps = false;                // generator three nie umie 3D: puste poziomy gasiłyby obraz z odległością
    t.minFilter = t.magFilter = T.LinearFilter;
    t.wrapS = T.RepeatWrapping; t.wrapT = t.wrapR = T.ClampToEdgeWrapping;
    return t;
  };
  const grunt = new T.StorageTexture(G.MX, G.MY);
  grunt.name = 'Terra Nova / niebo i noc gruntu';
  grunt.wrapS = T.RepeatWrapping; grunt.wrapT = T.ClampToEdgeWrapping;
  grunt.minFilter = T.LinearMipmapLinearFilter; grunt.magFilter = T.LinearFilter;
  grunt.generateMipmaps = true; grunt.mipmapsAutoUpdate = false;   // mipmapy raz, na końcu wypieku
  return {
    stala: bryla('niebo i noc ścian', G.NX, G.WARSTW + G.NOCY, T.UnsignedByteType),
    okno: bryla('odbite Słońce', G.OKNO, G.WARSTW, T.HalfFloatType),
    grunt
  };
}
function mapaDachow(nazwa, poziomy) {
  const t = new T.DataTexture(poziomy[0].data, poziomy[0].width, poziomy[0].height, T.RedFormat, T.UnsignedByteType);
  t.name = 'Terra Nova / ' + nazwa;
  t.mipmaps = poziomy; t.generateMipmaps = false; t.minFilter = t.magFilter = T.NearestFilter;
  t.wrapS = T.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true;
  return oddajDanePoWyslaniu(t);
}
function mapaTarasu(u) {
  const t = new T.DataTexture(Uint16Array.from(tabelaTarasu(u), T.DataUtils.toHalfFloat), G.TARAS_T, G.TARAS_F, T.RGFormat, T.HalfFloatType);
  t.name = 'Terra Nova / wolne niebo nad tarasem';
  t.minFilter = t.magFilter = T.LinearFilter; t.needsUpdate = true;
  return t;
}
/** Rozmiary wariantu: promienie na azymut i na teksel, linie na rozkaz, ile liczb niesie wynik promienia. */
function rozmiary(wariant) {
  const SLONCE = wariant === 'okno', GRUNT = wariant === 'grunt', PA = SLONCE ? G.PROMIENI_SLONCA : G.PROMIENI_NIEBA, SCIAN = GRUNT ? 0 : G.AZYMUTOW * PA;
  return {
    PA, SCIAN, PROMIENI: SCIAN + G.W_GORE, LICZB: GRUNT ? 4 : SLONCE ? 1 : 2,
    // Teksele leżą liniami: grunt — wiersz mapy, ściany — jedna warstwa jednej kolumny. Sąsiednie wątki liczą sąsiednie teksele.
    LINIA: GRUNT ? G.MX : G.NY, LINII: GRUNT ? G.WIERSZY_GRUNTU : G.WARSTW * (SLONCE ? G.KOLUMN : G.KOLUMN_WYPIEKU)
  };
}
/** Bufory między krokami kernela: rekord startu na teksel i wyniki promieni (19 MB). Wspólne, bo warianty liczą się po kolei. */
function buforyRobocze() {
  const R = ['stala', 'grunt', 'okno'].map(rozmiary), n = Math.max(...R.map((x) => x.LINIA * x.LINII)), sum = Math.max(...R.map((x) => x.LINIA * x.LINII * x.PROMIENI * x.LICZB));
  return {
    stan: storage(new T.StorageBufferAttribute(new Uint32Array(2 * n), 2), 'uvec2', n).setName('ring21GiStan'),
    wyniki: storage(new T.StorageBufferAttribute(new Float32Array(sum), 1), 'float', sum).setName('ring21GiWyniki')
  };
}
/** Dwa kąty wolnego nieba w przekroju, od +t ku normalnej gruntu. */
const katyTarasu = (taras, t, f) => taras.sample(vec2(t.div(G.W), f.mul(G.TARAS_F - 1).add(.5).div(G.TARAS_F))).level(0);
// Składowa bliska zeru dostaje małą wartość ze znakiem +: marsz dzieli przez kierunek.
const bezZera = (v) => v.add(step(abs(v), vec3(1e-5)).mul(2e-5));

/**
 * Kernele jednego wariantu ('stala' | 'grunt' | 'okno') w trzech krokach, każdy krok to osobny rozkaz:
 *   poczatek  — na teksel: skąd ruszają promienie (rekord w buforze `stan`); teksel, przy którym nic nie stoi, zapisuje od razu
 *   promienie — na promień: marsz, wynik do bufora
 *   zapis     — na teksel: suma promieni, najmniejsze kwadraty, tekstura
 * Jeden wątek to JEDEN promień (RTX 5080, pomiar 2026-12-22). Wątek na teksel, czyli 192 promienie po kolei, zajmował kartę
 * 26 ms na rozkaz, tyle samo przy jednej i przy czterech kolumnach: czas dyktował najdłuższy wątek. Teraz kolumna kosztuje
 * ok. 0,13 ms. Zestaw promieni jest ten sam w każdym tekselu, więc sąsiednie wątki idą podobną drogą (a losowanie na teksel
 * dawałoby na gruncie plamki). Adresy kwadratów piramidy są całkowite — `exp2` na karcie nie musi zwrócić dokładnej potęgi.
 */
function budujKernele(wariant, X, { mapa, piramida, taras, lampy, U, stan, wyniki }) {
  const SLONCE = wariant === 'okno', GRUNT = wariant === 'grunt', K = G.KROK;
  const { PA, SCIAN, PROMIENI, LICZB, LINIA, LINII } = rozmiary(wariant);
  const M = texture(mapa, vec2(0)), H = texture(piramida, vec2(0));
  const wys = (x, y, l) => wysokoscDachu(H.load(ivec2(x.bitAnd(int(G.MX).shiftRight(l).sub(1)), y)).level(l).r);
  const wys0 = (x, y) => select(y.lessThan(0).or(y.greaterThanEqual(G.MY)), float(0), wys(x, clamp(y, int(0), int(G.MY - 1)), int(0)));
  const srodek = (x, y) => vec2(x, y).add(.5).mul(K);

  /** Adres teksela: `linia` tego rozkazu (pierwszą podaje `od`) i miejsce w linii. x, y — komórka mapy 9 m, od której się zaczyna. */
  const adres = (nr, pos) => {
    const linia = nr.add(U.od).toVar();
    const l = uint(0).toVar(), nrKol = uint(0).toVar(), kol = int(0).toVar(), wiersz = int(0).toVar(), z = float(0).toVar(), nizej = float(-1).toVar();
    if (GRUNT) { kol.assign(int(pos)); wiersz.assign(int(linia)); return { l, nrKol, kol, wiersz, z, nizej, x: kol, y: wiersz }; }
    l.assign(linia.mod(uint(G.WARSTW))); nrKol.assign(linia.div(uint(G.WARSTW))); wiersz.assign(int(pos));
    kol.assign(SLONCE ? int(U.kolumny.element(int(nrKol)).x) : int(nrKol));
    G.WYSOKOSCI.forEach((h, n) => { If(l.equal(uint(n)), () => { z.assign(h); if (n) nizej.assign(G.WYSOKOSCI[n - 1]); }); });
    return { l, nrKol, kol, wiersz, z, nizej, x: kol.mul(2).toVar(), y: wiersz.mul(2).toVar() };
  };
  const cel = (t) => GRUNT ? uvec3(uint(t.kol), uint(t.wiersz), uint(0)) : uvec3(SLONCE ? uint(U.kolumny.element(int(t.nrKol)).y) : uint(t.kol), uint(t.wiersz), t.l);
  /** Słońce w osiach planu teksela i jego widoczność nad tarasem. Lustro procesora: `sloncePlanu`; `g` — odchylenie gruntu
   *  wzdłuż s tam, gdzie zgięcie tarasu się zmienia. */
  const slonceTeksela = (t) => {
    const k = U.kolumny.element(int(t.nrKol)).toVar(), s3 = U.slonce.element(int(t.nrKol)).toVar();   // `kolumnaSlonca`
    const w = float(t.wiersz).add(.5).mul(G.T).toVar(), m = max(0, w.sub(G.ZALOM)).toVar(), dl = min(m, G.LUK).toVar();
    const fi = dl.div(G.LUK).mul(k.z).mul(POL).toVar(), c = cos(fi).toVar(), d = sin(fi).toVar(), x = float(1).toVar();
    If(fi.greaterThan(2e-3), () => { x.assign(sin(fi.mul(.5)).div(fi.mul(.5))); });
    const g = dl.mul(dl).mul(x).mul(x).mul(.5).add(m.sub(dl).mul(G.LUK)).mul(POL / G.LUK).mul(k.w).toVar(), dlG = sqrt(g.mul(g).add(1)).toVar();
    const h = s3.z.mul(c).add(s3.y.mul(d)).toVar(), poprzek = s3.z.mul(d).sub(s3.y.mul(c)).toVar();
    const L = vec3(s3.x.add(g.mul(h)).div(dlG), poprzek, h.sub(g.mul(s3.x)).div(dlG)).toVar();
    const widoczne = () => {
      const kat = atan(h, poprzek).toVar(), wolne = katyTarasu(taras, w, k.z).toVar();   // w płaszczyźnie przekroju
      If(kat.lessThan(-POL), () => { kat.addAssign(2 * Math.PI); });     // Słońce tuż pod poziomem od strony kanału
      return smoothstep(-.03, .06, L.z).mul(smoothstep(-.03, .03, kat.sub(wolne.x))).mul(smoothstep(-.03, .03, wolne.y.sub(kat))).toVar();
    };
    return { L, widoczne };
  };

  // ---- 1. początek ---- rekord: x = bity (0 czynny, 1 jest wolna komórka, 2–5 wolne komórki teksela, 6–8 i 9–11 jej
  // przesunięcie + 2, 12 start z dachu), y = 8 × 4 bity: do ściany za tekselem trzeba cofnąć 3 m · (n − 1), 0 — nie ma ściany
  const poczatek = Fn(() => {
    const t = adres(instanceIndex.div(uint(LINIA)), instanceIndex.mod(uint(LINIA))), bity = uint(1).toVar(), cofnij = uint(0).toVar();
    const przesun = (a, b) => uint(a.add(2)).shiftLeft(uint(6)).bitOr(uint(b.add(2)).shiftLeft(uint(9)));
    const oddaj = () => { stan.element(instanceIndex).assign(uvec2(bity, cofnij)); };
    if (GRUNT) {
      // Wolna komórka: jej środek. Zajęta przy wolnej: pierwszy wolny sąsiad (filtr nie zaciąga dachu na chodnik).
      // W głębi domu: dach, więc mipmapy panoramy niosą też niebo dachów.
      const zajeta = wys0(t.kol, t.wiersz).greaterThan(.5).toVar(), a = int(0).toVar(), b = int(0).toVar();
      If(zajeta, () => {
        for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
          If(zajeta.and(wys0(t.kol.add(x), t.wiersz.add(y)).lessThan(.5)), () => { a.assign(x); b.assign(y); zajeta.assign(false); });
        }
        If(zajeta, () => { bity.assign(bity.bitOr(uint(1 << 12))); });
      });
      bity.assign(bity.bitOr(przesun(a, b)));
      oddaj();
      return;
    }
    // Pierścień 6 × 6 komórek mapy: najbliższa wolna i czy stoi tu cokolwiek wyższego niż warstwa niżej.
    const blisko = float(1e9).toVar(), bryla = float(0).toVar(), wolna = ivec2(0).toVar(), jest = uint(0).toVar();
    Loop({ start: int(0), end: int(36), type: 'int', condition: '<', name: 'kom' }, ({ kom }) => {
      const a = kom.mod(int(6)).sub(2).toVar(), b = kom.div(int(6)).sub(2).toVar(), y = t.y.add(b).toVar();
      const h = wys0(t.x.add(a), y).toVar(), o = vec2(a, b).sub(.5).toVar(), d = dot(o, o).toVar();
      bryla.assign(max(bryla, step(t.nizej, h)));
      If(h.lessThanEqual(t.z).and(d.lessThan(blisko)).and(y.greaterThanEqual(0)).and(y.lessThan(G.MY)), () => { blisko.assign(d); wolna.assign(ivec2(a, b)); jest.assign(1); });
    });
    const S = SLONCE ? slonceTeksela(t) : null, jasne = SLONCE ? S.widoczne() : null;
    If(bryla.lessThan(.5).and(t.l.greaterThan(uint(0))), () => {   // nic tu nie stoi: wartości otwartego pola
      const id = cel(t).toVar(), zero = -G.NIEBO_OD / G.NIEBO_ILE;
      if (SLONCE) textureStore(X.okno, id, vec4(max(0, S.L.z).mul(jasne).mul(.05), 0, 0, .0033));
      else {
        textureStore(X.stala, id, vec4(.45 / G.NIEBO_ILE + zero, zero, zero, .9));
        If(t.l.lessThan(uint(G.NOCY)), () => { textureStore(X.stala, uvec3(id.xy, t.l.add(uint(G.WARSTW))), vec4(.5, .5, .5, .5)); });
      }
      bity.assign(0);
    });
    if (SLONCE) If(jasne.lessThan(.002), () => { textureStore(X.okno, cel(t), vec4(0)); bity.assign(0); });
    If(bity.equal(uint(1)), () => {
      const zajete = int(0).toVar();
      for (let q = 0; q < 4; q++) If(wys0(t.x.add(q & 1), t.y.add(q >> 1)).lessThanEqual(t.z), () => { bity.assign(bity.bitOr(uint(4 << q))); }).Else(() => { zajete.addAssign(1); });
      If(zajete.equal(int(4)), () => { bity.assign(bity.bitOr(uint(1 << 12))); });
      bity.assign(bity.bitOr(jest.shiftLeft(uint(1))).bitOr(przesun(wolna.x, wolna.y)));
      const start = srodek(t.x.add(wolna.x), t.y.add(wolna.y)).toVar();
      If(jest.equal(uint(1)), () => {
        Loop({ start: int(0), end: int(G.AZYMUTOW), type: 'int', condition: '<', name: 'az' }, ({ az }) => {
          const n = kierunekAzymutu(az).toVar();
          Loop({ start: int(1), end: int(G.COFNIJ / 3 + 1), type: 'int', condition: '<', name: 'cof' }, ({ cof }) => {
            const c = floor(start.sub(n.mul(float(cof).mul(3))).div(K)).toVar();
            If(wys0(int(c.x), int(c.y)).greaterThan(t.z), () => { cofnij.assign(cofnij.bitOr(uint(cof).shiftLeft(uint(az.mul(4))))); Break(); });
          });
        });
      });
    });
    oddaj();
  });

  // ---- 2. promienie ---- wynik: niebo albo odbite Słońce, noc, kierunek nieba (tylko grunt)
  const promienie = Fn(() => {
    const pos = instanceIndex.mod(uint(LINIA)).toVar(), rzad = instanceIndex.div(uint(LINIA)).toVar();
    const linia = rzad.div(uint(PROMIENI)).toVar(), r = int(rzad.mod(uint(PROMIENI))).toVar();
    const rekord = stan.element(linia.mul(uint(LINIA)).add(pos)).toVar(), bity = rekord.x.toVar();
    If(bity.equal(uint(0)), () => { Return(); });
    const t = adres(linia, pos), L = SLONCE ? slonceTeksela(t).L : null;
    const przesuniecie = ivec2(int(bity.shiftRight(uint(6)).bitAnd(uint(7))).sub(2), int(bity.shiftRight(uint(9)).bitAnd(uint(7))).sub(2)).toVar();
    const start = srodek(t.x.add(przesuniecie.x), t.y.add(przesuniecie.y)).toVar(), zDachu = bity.bitAnd(uint(1 << 12)).notEqual(uint(0)).toVar();

    const wynik = vec4(0).toVar(), koniec = int(0).toVar(), cien = int(0).toVar(), wlasny = float(0).toVar();
    const P0 = vec2(0).toVar(), h0 = float(0).toVar(), d = vec3(0, 0, 1).toVar();
    const ix = int(0).toVar(), iy = int(0).toVar(), lv = int(0).toVar(), px = int(0).toVar(), py = int(0).toVar();
    const zz = float(0).toVar(), tau = float(0).toVar(), os = int(0).toVar(), kroki = int(0).toVar();
    const ruszaj = (punkt, wysokosc, kier) => {
      P0.assign(punkt); h0.assign(wysokosc); d.assign(bezZera(kier));
      ix.assign(int(floor(P0.x.div(K)))); iy.assign(int(floor(P0.y.div(K))));
      px.assign(int(step(0, d.x))); py.assign(int(step(0, d.y)));
      lv.assign(0); os.assign(0); tau.assign(0); zz.assign(h0); kroki.assign(0);
    };

    // Promień numer `n` z zestawu `ile`: punkt dysku ze spirali → kierunek z wagą cosinusa wokół normalnej ściany albo pionu.
    const sciana = r.lessThan(int(SCIAN)).toVar(), n = int(0).toVar(), ile = float(1).toVar(), faza = float(G.FAZA_W_GORE).toVar();
    if (SCIAN) If(sciana, () => { n.assign(r.mod(int(PA))); ile.assign(PA); faza.assign(G.FAZA_SCIAN); If(bity.bitAnd(uint(2)).equal(uint(0)), () => { koniec.assign(1); }); });
    If(sciana.not(), () => {
      n.assign(r.sub(int(SCIAN))); ile.assign(G.W_GORE);
      if (SLONCE) If(t.l.greaterThan(uint(0)), () => { ile.assign(G.W_GORE_WARSTWY); If(n.greaterThanEqual(int(G.W_GORE_WARSTWY)), () => { koniec.assign(1); }); });
    });
    const u = float(n).add(.5).div(ile).toVar(), rr = sqrt(u).toVar(), w = sqrt(u.oneMinus()).toVar(), g = fract(float(n).mul(G.ZLOTY).add(faza)).mul(2 * Math.PI).toVar();
    const a = rr.mul(cos(g)).toVar(), b = rr.mul(sin(g)).toVar(), skad = start.toVar(), wysoko = t.z.add(GRUNT ? .05 : 0).toVar(), kier = vec3(a, b, w).toVar();
    if (SCIAN) If(sciana, () => {
      const q = r.div(int(PA)).toVar(), N = kierunekAzymutu(q).toVar(), kod = rekord.y.shiftRight(uint(q.mul(4))).bitAnd(uint(15)).toVar();
      kier.assign(vec3(N.mul(w).add(vec2(N.y.negate(), N.x).mul(a)), b));
      If(kod.greaterThan(uint(0)), () => { skad.subAssign(N.mul(float(kod).sub(1).mul(3))); wlasny.assign(G.WOLNO); });
    });
    If(sciana.not(), () => {
      // Starty kolejno z czterech komórek teksela, zajętą zastępuje najbliższa wolna; wszystkie zajęte — dach.
      const q = n.bitAnd(int(3)).toVar(), x = GRUNT ? 0 : 1;
      If(zDachu, () => { wysoko.assign(wys0(t.x.add(x), t.y.add(x)).add(.05)); skad.assign(srodek(t.x.add(x), t.y.add(x))); });
      if (!GRUNT) If(zDachu.not().and(bity.shiftRight(uint(q.add(2))).bitAnd(uint(1)).equal(uint(1))), () => { skad.assign(srodek(t.x.add(q.bitAnd(int(1))), t.y.add(q.shiftRight(int(1))))); });
    });
    ruszaj(skad, wysoko, kier);

    /** Trafienie w bryłę (`h` — jej wysokość) albo grunt: `wynik.x` — odbite Słońce (potem promień cienia), `wynik.y` — noc. */
    const trafienie = (h) => {
      const bok = zz.lessThan(h).toVar(), ziemia = bok.not().and(h.lessThan(.05)).toVar();
      const tt = select(bok, tau, h.sub(h0).div(d.z)).toVar(), pt = P0.add(d.xy.mul(tt)).toVar(), hh = select(bok, zz, h).toVar();
      const N = select(bok, select(os.equal(int(1)), vec3(d.x.sign().negate(), 0, 0), vec3(0, d.y.sign().negate(), 0)), vec3(0, 0, 1)).toVar();
      const mp = M.load(ivec2(ix.bitAnd(int(G.MX - 1)), iy)).toVar(), wysoki = step(ALBEDO.WYSOKI, h).toVar();
      const murowana = mix(float(ALBEDO.sciana[0]), float(ALBEDO.sciana[1]), wysoki);
      if (SLONCE) {
        const zielen = smoothstep(.15, .83, mp.g).toVar(), dachu = mix(float(ALBEDO.dach[0]), float(ALBEDO.dach[1]), wysoki);
        const poziome = select(ziemia, mp.r.add(ALBEDO.gruntOd).mul(ALBEDO.grunt), dachu);
        const alb = select(bok, murowana, mix(poziome, ALBEDO.zielen, zielen)).toVar(), nl = dot(N, L).toVar();
        // os = 0 przy ścianie: promień ruszył z wnętrza bryły
        If(nl.greaterThan(.001).and(os.notEqual(int(0)).or(bok.not())), () => {
          wynik.x.assign(alb.mul(nl)); cien.assign(1); wlasny.assign(0);
          ruszaj(pt.add(N.xy.mul(.05)).toVar(), hh.add(N.z.mul(.05)).toVar(), L);
        }).Else(() => { koniec.assign(1); });
      } else {
        If(ziemia, () => { wynik.y.assign(mp.b.mul(select(mp.a.lessThan(ALBEDO.NOC_PROG), float(ALBEDO.noc[0]), float(ALBEDO.noc[1])))); })
          .ElseIf(bok, () => {
            const E = lampy ? lampyWPunkcie(pt.add(N.xy.mul(.05)).toVar(), hh, N, lampy) : float(0);
            wynik.y.assign(murowana.mul(E).mul(ALBEDO.latarnia).add(step(1, hh).mul(U.okna)));
          });
        koniec.assign(1);
      }
    };

    // Jedna pętla o dwóch stanach: promień z teksela, potem (odbicie Słońca) z miejsca trafienia do Słońca.
    Loop({ start: int(0), end: int((G.LIMIT + 2) * (SLONCE ? 2 : 1)), type: 'int', condition: '<', name: 'krokMarszu' }, () => {
      If(koniec.equal(int(1)), () => { Break(); });
      kroki.addAssign(1);
      const bok = int(1).shiftLeft(lv).toVar(), kx = ix.shiftRight(lv).toVar(), ky = iy.shiftRight(lv).toVar();
      const kr = vec2(kx.add(px).mul(bok), ky.add(py).mul(bok)).mul(K).sub(P0).div(d.xy).toVar(), te = min(kr.x, kr.y).toVar(), zw = h0.add(d.z.mul(te)).toVar();
      const poza = iy.lessThan(0).or(iy.greaterThanEqual(G.MY)).or(d.z.greaterThan(0).and(zz.greaterThan(G.SUFIT))).or(kroki.greaterThan(int(G.LIMIT))).toVar();
      const h = float(0).toVar();
      // Własny dom nie zatrzymuje promienia ruszającego ze ściany, grunt zatrzymuje zawsze.
      If(poza.not(), () => { h.assign(wys(kx, ky, lv)); If(lv.equal(int(0)).and(te.lessThan(wlasny)), () => { h.assign(0); }); });
      If(poza, () => {
        if (!SLONCE) If(d.z.greaterThan(0), () => { wynik.assign(vec4(1, 0, d.xy)); });
        koniec.assign(1);   // w stanie `cien` wynik zostaje: droga do Słońca jest wolna
      }).ElseIf(min(zz, zw).lessThan(h).or(zw.lessThan(0)), () => {
        If(lv.greaterThan(int(0)), () => { lv.subAssign(1); })
          .ElseIf(cien.equal(int(1)), () => { wynik.x.assign(0); koniec.assign(1); })
          .Else(() => { trafienie(h); });
      }).Else(() => {
        const kraw = int(0).toVar();
        tau.assign(te); zz.assign(zw);
        If(kr.x.lessThan(kr.y), () => {
          const y = int(floor(P0.y.add(d.y.mul(te)).div(K))), y1 = ky.mul(bok).toVar();
          kraw.assign(kx.add(px).mul(bok)); ix.assign(kraw.sub(int(1).sub(px))); iy.assign(clamp(y, y1, y1.add(bok).sub(1))); os.assign(1);
        }).Else(() => {
          const x = int(floor(P0.x.add(d.x.mul(te)).div(K))), x1 = kx.mul(bok).toVar();
          kraw.assign(ky.add(py).mul(bok)); iy.assign(kraw.sub(int(1).sub(py))); ix.assign(clamp(x, x1, x1.add(bok).sub(1))); os.assign(2);
        });
        If(lv.lessThan(int(G.POZIOMY - 1)).and(kraw.bitAnd(bok.mul(2).sub(1)).equal(int(0))), () => { lv.addAssign(1); });
      });
    });
    const o = instanceIndex.mul(uint(LICZB)).toVar();
    for (let k = 0; k < LICZB; k++) wyniki.element(o.add(uint(k))).assign(wynik['xyzw'[k]].div(ile));
  });

  // ---- 3. zapis ----
  const zapis = Fn(() => {
    const pos = instanceIndex.mod(uint(LINIA)).toVar(), linia = instanceIndex.div(uint(LINIA)).toVar(), rekord = stan.element(instanceIndex).toVar();
    If(rekord.x.equal(uint(0)), () => { Return(); });
    const t = adres(linia, pos), id = cel(t).toVar(), gora = vec4(0).toVar();
    const promien = (r) => {
      const o = linia.mul(uint(PROMIENI)).add(r).mul(uint(LINIA)).add(pos).mul(uint(LICZB)).toVar(), x = (n) => n < LICZB ? wyniki.element(o.add(uint(n))) : float(0);
      return vec4(x(0), x(1), x(2), x(3));
    };
    const doPromienia = uint(PROMIENI).toVar();
    if (SLONCE) If(t.l.greaterThan(uint(0)), () => { doPromienia.assign(SCIAN + G.W_GORE_WARSTWY); });
    Loop({ start: uint(SCIAN), end: doPromienia, type: 'uint', condition: '<', name: 'wGore' }, ({ wGore }) => { gora.addAssign(promien(wGore)); });
    if (GRUNT) { textureStore(X.grunt, id.xy, vec4(gora.x, sqrt(max(0, gora.y)).div(G.NOC_MAX), gora.zw.mul(.5).add(.5))); return; }
    // a0 + a1·cos + b1·sin z wagami (odwrotność symetrycznej macierzy 3 × 3): m0 = (Σw, ΣwC, ΣwS), m1 = (ΣwCC, ΣwCS, ΣwSS)
    const Y0 = vec2(0).toVar(), Y1 = vec2(0).toVar(), Y2 = vec2(0).toVar(), m0 = vec3(0).toVar(), m1 = vec3(0).toVar();
    If(rekord.x.bitAnd(uint(2)).notEqual(uint(0)), () => {
      Loop({ start: int(0), end: int(G.AZYMUTOW), type: 'int', condition: '<', name: 'az' }, ({ az }) => {
        const n = kierunekAzymutu(az).toVar(), kod = rekord.y.shiftRight(uint(az.mul(4))).bitAnd(uint(15)).toVar(), y = vec2(0).toVar();
        const w = select(kod.equal(uint(0)), float(G.EPS), select(kod.lessThanEqual(uint(G.T / 3)), float(1 + G.EPS), float(.5 + G.EPS))).toVar();
        Loop({ start: uint(0), end: uint(PA), type: 'uint', condition: '<', name: 'pa' }, ({ pa }) => { y.addAssign(promien(uint(az).mul(uint(PA)).add(pa)).xy); });
        y.mulAssign(w); Y0.addAssign(y); Y1.addAssign(y.mul(n.x)); Y2.addAssign(y.mul(n.y));
        m0.addAssign(vec3(1, n).mul(w)); m1.addAssign(vec3(n.x.mul(n.x), n.x.mul(n.y), n.y.mul(n.y)).mul(w));
      });
    });
    const a = m1.x.mul(m1.z).sub(m1.y.mul(m1.y)).toVar(), b = m0.z.mul(m1.y).sub(m0.y.mul(m1.z)).toVar(), c = m0.y.mul(m1.y).sub(m0.z.mul(m1.x)).toVar();
    const e = m0.x.mul(m1.z).sub(m0.z.mul(m0.z)).toVar(), f = m0.y.mul(m0.z).sub(m0.x.mul(m1.y)).toVar(), g = m0.x.mul(m1.x).sub(m0.y.mul(m0.y)).toVar();
    const det = max(1e-6, m0.x.mul(a).add(m0.y.mul(b)).add(m0.z.mul(c))).toVar();
    const teksel = (k) => vec4(vec3(dot(vec3(a, b, c), vec3(Y0[k], Y1[k], Y2[k])), dot(vec3(b, e, f), vec3(Y0[k], Y1[k], Y2[k])), dot(vec3(c, f, g), vec3(Y0[k], Y1[k], Y2[k]))).div(det), gora[k]);
    if (SLONCE) { textureStore(X.okno, id, teksel('x').mul(slonceTeksela(t).widoczne())); return; }
    const niebo = teksel('x').toVar(), noc = teksel('y').toVar();
    textureStore(X.stala, id, vec4(niebo.xyz.sub(G.NIEBO_OD).div(G.NIEBO_ILE), niebo.w));
    If(t.l.lessThan(uint(G.NOCY)), () => {
      textureStore(X.stala, uvec3(id.xy, t.l.add(uint(G.WARSTW))), sqrt(abs(noc)).mul(noc.sign()).div(G.NOC_MAX).mul(.5).add(.5));
    });
  });

  const kroki = Object.entries({ poczatek, promienie, zapis }).map(([krok, f]) => f().compute(0, [GRUPA]).setName(`ring21Gi_${wariant}_${krok}`));
  // Liczba grup na krok dla 0…LINII linii: gotowe tablice, bo okno liczy się w klatce.
  const grupy = [1, PROMIENI, 1].map((razy) => Array.from({ length: LINII + 1 }, (_, n) => [n * razy * LINIA / GRUPA, 1, 1]));
  return { kroki, grupy, PROMIENI, LINIA, LINII };
}
const kierunekAzymutu = (q) => { const f = float(q).add(.5).mul(2 * Math.PI / G.AZYMUTOW).toVar(); return vec2(cos(f), sin(f)); };

/**
 * `mapa` — plan miasta (`wczytajDzielnice21`), `orbita`, `u` — ring i `rozwiniecie21`. Tworzyć PRZED materiałami, zaraz po
 * `ustawLatarnieRingu`, i podać do `ustawOdbiciaRingu`; treść tekstur przychodzi później (`wypiecz` pod kurtyną, potem `krok`).
 */
export function odbiciaRingu({ mapa, orbita, u, lampy = buforyLatarni() }) {
  const start = performance.now(), czasy = {};   // [ms] budowa, rozgrzewka i js to praca strony, kernele — kompilacja, reszta — etapy wypieku w tle
  const X = tekstury(), poziomy = piramidaWysokosci(mapa.image.data, mapa.image.width, mapa.image.height);
  const piramida = mapaDachow('najwyższe dachy', poziomy), dachy = mapaDachow('dachy z marginesem', dachyZMarginesem(poziomy[0], G.POZIOMY - 1)), taras = mapaTarasu(u), okno = oknoSlonca(u);
  const wektory = (nazwa) => uniformArray(Array.from({ length: G.KOLUMN }, () => new T.Vector4(0, 0, 0, 0)), 'vec4').setName(nazwa);
  const U = { od: uniform(0, 'uint'), okna: uniform(ALBEDO.okna), kolumny: wektory('ring21GiKolumny'), slonce: wektory('ring21GiSlonce') };
  const tTaras = texture(taras, vec2(0)), bufory = buforyRobocze(), zrodla = { mapa, piramida, taras: tTaras, lampy, U, ...bufory };
  const kernele = { stala: budujKernele('stala', X, zrodla), grunt: budujKernele('grunt', X, zrodla), okno: budujKernele('okno', X, zrodla) };
  const wybuchy = cienWybuchow({ mapa, dachy, G, zMiasta: (x, y, z) => daneOkaPlanu(x, y, z, orbita, gdzie).odl });
  const gdzie = { s: 0, odl: 0 }, srodek = { x: 0, y: 0, jest: false };
  let core = null;
  const oko = { jest: false, s: 0, odl: 0 }, slonce = { x: 0, y: 0, z: 1 }, kolumna = new Float64Array(8);

  function policz(renderer, k, od, linii) {
    U.od.value = od;
    for (let n = 0; n < 3; n++) k.kroki[n].count = k.grupy[n][linii];
    renderer.compute(k.kroki);
  }
  function kolumnyOkna(renderer, n) {
    for (let k = 0; k < n; k++) {
      kolumnaSlonca(orbita, u, okno.lista[k], slonce, kolumna);
      U.kolumny.array[k].fromArray(kolumna, 0); U.slonce.array[k].fromArray(kolumna, 4);
    }
    policz(renderer, kernele.okno, 0, n * G.WARSTW);
  }
  function zakresOkna() {
    const e = okno.e, w = GI.okno.value;
    w.set((e - G.NX * Math.floor(e / G.NX)) * G.T, (e - okno.A) * G.T, (okno.B - e) * G.T, okno.moc);
  }
  const krok = {
    name: 'ring 21: światło odbite',
    // Puste rozkazy: pipeline compute three tworzy synchronicznie, więc nie może powstać w klatce gry.
    warm({ renderer }) {
      wybuchy.warm(renderer);
      const t0 = performance.now(), kolejka = renderer.backend.device.queue;
      let od = t0;
      kolejka.onSubmittedWorkDone().then(() => { od = performance.now(); });
      for (const k of [kernele.stala, kernele.grunt, kernele.okno]) policz(renderer, k, 0, 0);
      oddajKopieCpu(renderer, [bufory.stan, bufory.wyniki]);      // piszą i czytają je tylko kernele
      kolejka.onSubmittedWorkDone().then(() => { czasy.kernele = performance.now() - od; });
      czasy.rozgrzewka = performance.now() - t0;
    },
    update({ renderer, dt, core: c }) {
      core = c ?? core;
      const siatka = siatkaRingu(), widac = oko.jest && GI.gi.value > 0 && oko.odl <= ZASIEG_KROKU;
      // Przy wyłączonym świetle walki albo jego cieniu materiały map nie czytają.
      const cienWalki = SWIATLO_RINGU.moc.value > 0 && SWIATLO_RINGU.zaslona.value > 0;
      if (widac && siatka && srodek.jest && cienWalki) wybuchy.krok(renderer, siatka, srodek.x, srodek.y, dt); else wybuchy.zgas();
      if (!widac) return;
      const n = okno.krok(oko.s, dt, slonce);
      if (n) kolumnyOkna(renderer, n);
      zakresOkna();
    }
  };
  /** Raz na klatkę: oko względem środka ringu [m, osie sceny, double] i kierunek do Słońca { x, y, z }. Bez argumentów —
   *  ring niewidoczny, okno stoi. */
  function ustawOko(x, y, z, L) {
    oko.jest = L !== undefined;
    if (!oko.jest) return;
    daneOkaPlanu(x, y, z, orbita, oko);
    // Środek ringu w scenie z tej samej kamery, z którą wołający policzył `x, y`.
    const e = core?.cameraPersp?.matrixWorld.elements;
    if (e) { srodek.x = e[12] - x; srodek.y = e[13] - y; srodek.jest = true; wybuchy.oko(e[12], e[13], e[14]); }
    const dl = Math.sqrt(L.x * L.x + L.y * L.y + L.z * L.z) || 1;
    slonce.x = L.x / dl; slonce.y = L.y / dl; slonce.z = L.z / dl;
  }
  /** Wypiek pod kurtyną, porcjami: jedno zgłoszenie na całość zatrzymałoby kartę na sekundy i groziłoby resetem sterownika.
   *  Może iść w tle budowy materiałów: strona oddaje wtedy wątek co ok. 0,2 s, więc na karcie czeka kilkanaście porcji naraz.
   *  Znane oko (`ustawOko`) — także całe okno; bez niego zbiera je `krok` (pełna moc po 1,2 s, całość po 4,3 s). Zwraca czasy etapów [ms]. */
  async function wypiecz(renderer) {
    const { backend } = renderer, kolejka = backend.device.queue;
    const wToku = [];
    let zlecen = 0, t0 = performance.now();
    czasy.js = 0;
    // Bez znaczników czasu karty: pula three mieści 1024 pary, opróżnia ją dopiero klatka gry, a zleceń jest 2,8 tysiąca.
    const porcja = async (rob, ...dane) => {
      const znaczniki = backend.trackTimestamp, t = performance.now();
      backend.trackTimestamp = false;
      try { rob(renderer, ...dane); } finally { backend.trackTimestamp = znaczniki; }
      czasy.js += performance.now() - t;
      if (++zlecen % 16) return;
      wToku.push(kolejka.onSubmittedWorkDone());
      if (wToku.length > PORCJI_W_TOKU) await wToku.shift();
    };
    const etap = async (nazwa) => { await kolejka.onSubmittedWorkDone(); const t = performance.now(); czasy[nazwa] = t - t0; t0 = t; };
    await etap('czekanie');   // praca karty zlecona wcześniej, razem z kompilacją kerneli z `warm`
    for (let i = 0; i < G.NX * G.WARSTW; i += kernele.stala.LINII) await porcja(policz, kernele.stala, i, kernele.stala.LINII);
    await etap('stala');
    for (let j = 0; j < G.MY; j += kernele.grunt.LINII) await porcja(policz, kernele.grunt, j, kernele.grunt.LINII);
    backend.generateMipmaps(X.grunt);
    await etap('grunt');
    if (oko.jest && oko.odl <= ZASIEG_KROKU) {
      for (let n = okno.krok(oko.s, 1, slonce); n; n = okno.krok(oko.s, 1, slonce)) await porcja(kolumnyOkna, n);
      zakresOkna();
      await etap('okno');
    }
    czasy.koniec = t0;   // w zegarze strony
    return czasy;
  }
  function dispose() {
    GI.okno.value.set(0, 0, 0, 0); oko.jest = false;
    for (const t of [X.stala, X.okno, X.grunt, piramida, taras]) t.dispose();
    wybuchy.dispose();
    for (const k of Object.values(kernele)) for (const n of k.kroki) n.dispose();
  }
  czasy.budowa = performance.now() - start;
  return { ...odczyt(X, tTaras, tarczaPlanety(orbita)), wybuchy, gi: GI.gi, krok, ustawOko, wypiecz, dispose, okno, tekstury: X, kernele, U, czasy };
}

/** Odczyt w materiałach. Wszystko w metrach planu i osiach planu (wzdłuż s, wzdłuż t, w górę). */
function odczyt(X, taras, planeta) {
  const tStala = texture3D(X.stala, vec3(0)), tOkno = texture3D(X.okno, vec3(0)), tGrunt = texture(X.grunt, vec2(0));
  // Okno powtarza się co 18,4 km, a plan co 36,9 km: bez warunku na odległość dalekie miasto dostałoby cudze odbicie.
  const wagaOkna = (s, odl) => {
    const o = GI.okno, ds = s.sub(o.x).toVar();
    ds.subAssign(floor(ds.div(G.L).add(.5)).mul(G.L));
    return o.w.mul(smoothstep(0, 900, ds.add(o.y))).mul(smoothstep(0, 900, o.z.sub(ds))).mul(smoothstep(6000, 8500, odl).oneMinus());
  };
  // Udział nieba, który zostaje nad zawiniętym tarasem (bez zabudowy): dla gruntu i ścian w trzech ustawieniach.
  const nadTarasem = (t, f) => {
    const k = katyTarasu(taras, t, f).xy.toVar();
    return {
      prog: k.x, gora: cos(k.x).sub(cos(k.y)).mul(.5), wzdluz: k.y.sub(k.x).div(Math.PI),
      plus: sin(min(k.y, POL)).sub(sin(k.x)), minus: sin(max(k.x, POL)).sub(sin(k.y))
    };
  };
  const odTarasu = (v, x, vis) => vec3(...BARWA_TARASU).mul(v.mul(x.oneMinus())).mul(vis);
  /**
   * Światło Planety 21: n i L w osiach planu, t — miejsce w poprzek, f — zgięcie, `prog` — kąt, od którego widać niebo nad
   * tarasem (0 — płasko), `wolne` — jaka część tarczy wystaje zza zabudowy (funkcja, liczy się w gałęzi). Tarcza zajmuje pół
   * nieba, więc działa jak jedno bardzo szerokie źródło; wzory i błędy pilnuje test wobec całki po kierunkach.
   */
  function swiatloPlanety(odbite, n, L, t, f, prog, wolne) {
    const { alfa, sila, kat, polcien } = planeta, W = polcien;
    const fi = (f ? clamp(t.sub(G.ZALOM), 0, G.LUK).mul(max(0, f)).mul(POL / G.LUK) : float(0)).toVar();
    // Faza z kierunku Słońca w płaszczyźnie ringu: podniesienie światła gry (`kierunekSwiatlaSlonca.js`) jej nie zmienia.
    const er = L.z.mul(sin(fi)).sub(L.y.mul(cos(fi))).toVar(), c = er.div(sqrt(er.mul(er).add(L.x.mul(L.x)).add(1e-6))).toVar();
    const nad = float(1).sub(prog.add(fi).div(alfa)).toVar();   // jaka część połowy tarczy zostaje nad krawędzią tarasu
    If(GI.planeta.greaterThan(0).and(c.greaterThan(-W)).and(nad.greaterThan(0)), () => {
      const faza = mix(c.add(W).mul(c.add(W)).div(4 * W), c, step(W, c));
      const a = prog.add(fi).mul((alfa - kat) / alfa).add(kat).sub(fi).toVar(), x = n.y.mul(cos(a)).add(n.z.mul(sin(a))).toVar();
      const w = sqrt(nad).mul(.97).toVar(), pad = mix(max(0, x.add(w)).mul(x.add(w)).div(w.mul(4)), x, step(w, x));
      odbite.addAssign(vec3(...BARWA_PLANETY).mul(GI.planeta.mul(K_ODBICIA * sila)).mul(faza.mul(nad).mul(pad)).mul(wolne()));
    });
  }
  const luminancja = (c) => dot(vec3(c), vec3(.2126, .7152, .0722));   // w cieniu planety okno odbicia Słońca nic nie wnosi
  const niebaOdGory = (v) => exp(v.oneMinus().mul(-5)).oneMinus().mul(.022);   // odbicie nieba od okolicy, powierzchnia pozioma

  /**
   * Ściany, dachy, drzewa: s, t, h [m], n — normalna i L — Słońce w osiach planu, vis — widoczność Słońca (vec3), dzien 0…1,
   * f — zgięcie tarasu (null: płasko albo dach tarasu), odl — od oka [m], ulica — jezdnia, auto, rabata: nocna łuna jak na gruncie.
   * niebo — mnożnik światła nieba (z `GI.niebo`), v — sam udział nieba (dach w polu 1, ściana .5, spód 0),
   * odbite — natężenie do dodania, kierunek — średni kierunek widocznego nieba (jednostkowy).
   */
  function posrednie({ s, t, h, n, L, vis, dzien, f = null, odl, ulica = false }) {
    const niebo = float(1).toVar(), v = float(1).toVar(), odbite = vec3(0).toVar(), kierunek = vec3(0, 0, 1).toVar();
    If(GI.gi.greaterThan(.001), () => {
      const k = n.xy.div(max(length(n.xy), 1e-4)).toVar(), g = max(0, n.z), g2 = g.mul(g).toVar(), dol = max(0, n.z.negate()), nadG = max(0, h).toVar();
      const q = vec2(s, t).add(n.xy.mul(G.SCIANA)).toVar(), w = min(log2(nadG.div(5).add(1)), G.WARSTW - 1).toVar(), B = vec3(1, k).toVar();
      const a = tStala.sample(vec3(q.div(vec2(G.L, G.W)), w.add(.5).div(G.WARSTW + G.NOCY))).level(0).toVar();
      const as = a.xyz.mul(G.NIEBO_ILE).add(G.NIEBO_OD).toVar();
      const Vs = max(0, dot(as, B)).mul(min(1, nadG.div(45)).mul(.07).add(.93)).toVar();
      const V = mix(Vs, a.w, g2).mul(dol.mul(dol).oneMinus()).toVar();
      // Te same cztery liczby, wagi dobrane do wzorca promieniowego (średni błąd: fasady 11°, dachy 4°).
      kierunek.assign(normalize(vec3(n.xy.mul(Vs.mul(1.75)).add(as.yz.mul(.5)), a.w.mul(.75).add(.01))));
      const Lz = max(0, L.z).toVar(), Vw = min(1, Vs.mul(2)).toVar(), wo = wagaOkna(s, odl).toVar();
      const dalSciana = Vw.oneMinus().mul(Lz.mul(.0296).sub(dot(n.xy, L.xy).mul(.0152))).add(Vw.mul(Lz).mul(exp(nadG.div(-12)).mul(.0901).add(.0505)));
      const E = mix(max(0, dalSciana).mul(1.09), a.w.oneMinus().mul(.033 * 1.22), g2).mul(smoothstep(-.03, .12, L.z)).toVar();
      If(wo.greaterThan(.002).and(luminancja(vis).greaterThan(.001)), () => {   // 1,09 i 1,22 to drugie odbicie
        const o = tOkno.sample(vec3(q.div(vec2(G.OKNO * G.T, G.W)), w.add(.5).div(G.WARSTW))).level(0).toVar();
        E.assign(mix(E, mix(max(0, dot(o.xyz, B)).mul(1.09), o.w.mul(1.22), g2), wo));
      });
      const prog = float(0).toVar();
      if (f) If(f.greaterThan(.02), () => {
        const r = nadTarasem(t, f), kt2 = k.y.mul(k.y);
        prog.assign(r.prog);
        const x = clamp(mix(mix(r.wzdluz, mix(r.minus, r.plus, step(0, k.y)), kt2), r.gora, g2), 0, 1).toVar();
        odbite.addAssign(odTarasu(V, x, vis)); V.mulAssign(x);
      });
      odbite.addAssign(vec3(...BARWA_SLONCA).mul(vis).mul(E.mul(K_ODBICIA)));
      If(dzien.lessThan(.98), () => {
        const c = tStala.sample(vec3(q.div(vec2(G.L, G.W)), min(w, G.NOCY - 1).add(G.WARSTW + .5).div(G.WARSTW + G.NOCY))).level(0).mul(2).sub(1).mul(G.NOC_MAX).toVar();
        const e = c.mul(abs(c)).toVar();
        // Warstwy nocy kończą się na 75 m. Wyżej łuna słabnie tak jak w rachunku promieniami (na 155 m zostaje .81).
        const wyzej = exp(min(0, nadG.sub(75).negate()).div(380));
        odbite.addAssign((ulica ? mix(vec3(...BARWA_NOCY), lunaGruntu(a.w), g2) : vec3(...BARWA_NOCY)).mul(max(0, mix(dot(e.xyz, B), e.w, g2))).mul(wyzej).mul(nocnySpadek(nadG)).mul(dzien.oneMinus()).mul(GI.noc));
      });
      v.assign(V); niebo.assign(V.add(mix(float(.033), niebaOdGory(V), g2)).mul(GI.niebo)); odbite.mulAssign(GI.odbicie);
      // Tarcza z boku: niebo widziane przez ścianę zwróconą w połowie drogi między tą ścianą a planetą. Błąd wobec promieni ok. 20%.
      swiatloPlanety(odbite, n, L, t, f, prog, () => {
        const p = k.add(vec2(0, 1)), bok = clamp(dot(as, vec3(1, p.div(max(length(p), .05)))).mul(2.1), 0, 1).toVar();
        return mix(bok.mul(bok.mul(.2).add(.8)), clamp(a.w.mul(1.06).add(as.z.mul(.9)), 0, 1), g2).mul(dol.mul(dol).oneMinus());
      });
    });
    return { niebo, v, odbite, kierunek };
  }

  /**
   * Grunt, jezdnie, rabaty, panorama. `lod` — poziom mipmapy, null — z pochodnych ekranowych: wtedy wołać na najwyższym
   * poziomie `colorNode`, nie w `If` zależnym od piksela.
   */
  function posrednieGruntu({ s, t, L, vis, dzien, f = null, odl, lod = null }) {
    const niebo = float(1).toVar(), v = float(1).toVar(), odbite = vec3(0).toVar(), kierunek = vec3(0, 0, 1).toVar();
    const uv = vec2(s, t).div(vec2(G.L, G.W)), p = vec4(0).toVar();
    p.assign(lod === null ? tGrunt.sample(uv) : tGrunt.sample(uv).level(lod));   // przed `If`: `toVar` powstaje przy pierwszym użyciu
    If(GI.gi.greaterThan(.001), () => {
      const V = p.x.toVar(), wo = wagaOkna(s, odl).toVar();
      // Słońce na skos zabudowy oświetla dwie ściany naraz, stąd suma składowych (wobec wzorca średnio 1,00, od .69 do 1,06).
      const E = V.oneMinus().mul(abs(L.x).add(abs(L.y))).mul(max(0, L.z)).mul(.0425).mul(smoothstep(-.03, .12, L.z)).toVar();
      // Składowa pionowa ze wzoru dla nieba widzianego w stożku o tym samym udziale (średni błąd kierunku 5°).
      const zakryte = V.oneMinus().toVar();
      kierunek.assign(normalize(vec3(p.zw.mul(2).sub(1), zakryte.mul(sqrt(zakryte)).oneMinus().mul(.667).add(.01))));
      If(wo.greaterThan(.002).and(luminancja(vis).greaterThan(.001)), () => { E.assign(mix(E, tOkno.sample(vec3(vec2(s, t).div(vec2(G.OKNO * G.T, G.W)), .5 / G.WARSTW)).level(0).w, wo)); });
      const prog = float(0).toVar();
      if (f) If(f.greaterThan(.02), () => {
        const r = nadTarasem(t, f), x = clamp(r.gora, 0, 1).toVar();
        prog.assign(r.prog);
        odbite.addAssign(odTarasu(V, x, vis)); V.mulAssign(x);
      });
      odbite.addAssign(vec3(...BARWA_SLONCA).mul(vis).mul(E.mul(1.22 * K_ODBICIA)));
      const e = p.y.mul(G.NOC_MAX).toVar();
      odbite.addAssign(lunaGruntu(p.x).mul(e.mul(e)).mul(dzien.oneMinus()).mul(GI.noc));
      v.assign(V); niebo.assign(V.add(niebaOdGory(V)).mul(GI.niebo)); odbite.mulAssign(GI.odbicie);
      swiatloPlanety(odbite, vec3(0, 0, 1), L, t, f, prog, () => {   // widok nieba przesunięty ku planecie
        const q = clamp(p.x.add(p.w.mul(2).sub(1).mul(2.06)), 0, 1).toVar();
        return q.mul(q.mul(.3).add(.7));
      });
    });
    return { niebo, v, odbite, kierunek };
  }
  return { posrednie, posrednieGruntu };
}
