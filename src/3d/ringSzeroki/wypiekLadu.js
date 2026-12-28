// OKNA LĄDU NA KARCIE. Dwa kernele liczą tylko odsłonięte prostokąty okien (`okna.js`):
//   1. kształt: wysokość powierzchni, odległość od brzegu wody, głębokość;
//   2. wygląd: spadek, horyzont od strony Słońca (cień gór), zasłonięcie nieba, barwa pokrycia.
// Materiał potem tylko czyta gotowe okna, więc cała ziemia, lasy i pola kosztują w pikselu kilka odczytów.
import { DataTexture, FloatType, HalfFloatType, LinearFilter, NearestFilter, RedFormat, RGFormat, RepeatWrapping, StorageArrayTexture, UnsignedByteType, Vector2, Vector4 } from 'three/webgpu';
import { Fn, If, Loop, abs, clamp, cos, exp, float, instanceIndex, instancedArray, int, ivec2, max, min, mix, sin, smoothstep, sqrt, storageTexture,
  textureLoad, uint, uniform, uniformArray, uvec2, vec2, vec3, vec4 } from 'three/tsl';
import { BOK, WARSTW, L_DO, MAKS_PROSTOKATOW } from '../../game/ringSzeroki/okna.js';
import { ILE_JEDN } from '../../game/ringSzeroki/mapa.js';
import { MIASTA_RINGU } from '../../game/ringSzeroki/miasta.js';
import { KRAINY } from '../../game/ringSzeroki/krainy.js';
import { D_TORU, TUNEL_LADU as T_ } from '../../game/tor21/profilToru.js';
import { oddajDanePoWyslaniu } from '../tsl/kopiaCpu.js';
import { drogiTSL } from './drogiTSL.js';
import { LAD_BEZ_MIASTA, S_WOJSKA } from '../../game/ringSzeroki/doki.js';
import { BOK_MAPY, generatorLadu, szumTSL, skrot, torWTerenie, lf, li, l2 } from './terenTSL.js';

function tablica(nazwa, typ, format, filtr, bok = BOK) {
  const t = new StorageArrayTexture(bok, bok, WARSTW);
  t.name = 'Ląd: ' + nazwa; t.type = typ; if (format) t.format = format;
  t.magFilter = t.minFilter = filtr; t.wrapS = t.wrapT = RepeatWrapping; t.generateMipmaps = false;
  return t;
}

/** Mapa po erozji jako dwie tekstury: wysokość w dwóch bajtach i bajt lustra ze zlewnią. */
function teksturyMapy(m) {
  const pasow = Math.ceil(m.nx / BOK_MAPY), W = Math.min(m.nx, BOK_MAPY), H = pasow * m.ny, rg = new Uint8Array(2 * W * H), r = new Uint8Array(W * H);
  for (let p = 0; p < pasow; p++) for (let y = 0; y < m.ny; y++) {
    const od = y * m.nx + p * BOK_MAPY, doK = (p * m.ny + y) * W, n = Math.min(W, m.nx - p * BOK_MAPY);
    for (let x = 0; x < n; x++) { const h = m.h[od + x]; rg[2 * (doK + x)] = h >> 8; rg[2 * (doK + x) + 1] = h & 255; }
    r.set(m.bajt.subarray(od, od + n), doK);
  }
  const nowa = (d, f, nazwa) => { const t = new DataTexture(d, W, H, f, UnsignedByteType); t.name = nazwa; t.magFilter = t.minFilter = NearestFilter; t.unpackAlignment = 1; oddajDanePoWyslaniu(t); t.needsUpdate = true; return t; };
  return { wys: nowa(rg, RGFormat, 'Ląd: mapa wysokości'), bajt: nowa(r, RedFormat, 'Ląd: lustra i zlewnie') };
}

export function wypiekLadu(lad, m, okna, tabela) {
  const T = {
    wys: tablica('wysokość', FloatType, RedFormat, NearestFilter),
    ksztalt: tablica('brzeg i głębokość', UnsignedByteType, null, LinearFilter),
    spadek: tablica('spadek i horyzont', HalfFloatType, null, LinearFilter),
    barwa: tablica('barwa', UnsignedByteType, null, LinearFilter),
    swiatlo: tablica('latarnie', UnsignedByteType, null, LinearFilter, BOK / 2),      // co drugi piksel okna
    nurt: tablica('nurt', UnsignedByteType, null, LinearFilter, BOK / 2)      // kierunek nurtu, odległość od rzeki / 160 m i połowa jej szerokości / 400 m
  };
  const R = okna.rozklad, JED = lad.jednostka;
  // Adres okna: warstwa, pierwszy wiersz, maska długości, wierszy w pasie.
  const rozklad = uniformArray(R.map((q) => new Vector4(q.warstwa, q.wiersz, q.dl - 1, q.wierszy)), 'ivec4').setName('ladRozklad');
  const zakres = uniformArray(R.map(() => new Vector4()), 'ivec4').setName('ladZakres');
  const prostA = uniformArray(Array.from({ length: MAKS_PROSTOKATOW }, () => new Vector4()), 'ivec4').setName('ladProstA');
  const prostB = uniformArray(Array.from({ length: MAKS_PROSTOKATOW }, () => new Vector4()), 'ivec4').setName('ladProstB');
  const ileP = uniform(0, 'int'), slonce = uniform(new Vector2(1, 0));      // cos i sin kąta Słońca względem portu
  const mt = { ...teksturyMapy(m), nx: m.nx, ny: m.ny, kx: m.kx, ky: m.ky,
    poziomy: uniformArray(Array.from(m.poziomy), 'float').setName('ladLustra'),
    kratki: instancedArray(m.kratki, 'uint').setName('ladKratki'), odnosniki: instancedArray(m.odnosniki, 'uint').setName('ladOdnosniki'),
    xy: instancedArray(m.xy, 'ivec4').setName('ladRzekiXY'), wz: instancedArray(m.wz, 'vec4').setName('ladRzekiWZ') };
  const drogi = instancedArray(tabela, 'vec4').setName('ladDrogi');
  const generator = generatorLadu(mt, { jednostka: JED, seed: lad.seed });

  /** Teksel okna poziomu `l` o adresie całkowitym (i, j). */
  const adres = (l, i, j) => {
    const q = rozklad.element(l).toVar(), x = li(i.bitAnd(q.z));
    const y = li(l.lessThan(int(8)).select(j.bitAnd(int(BOK - 1)), q.y.add(x.shiftRight(uint(10)).mul(q.w)).add(j)));
    return { xy: ivec2(x.bitAnd(int(BOK - 1)), y), warstwa: q.x };
  };

  /** Numer punktu → poziom i adres w oknie. */
  function miejsce() {
    const nr = li(int(instanceIndex)), A = prostA.element(int(0)).toVar(), B = prostB.element(int(0)).toVar(), k = int(0).toVar();
    Loop(MAKS_PROSTOKATOW - 1, ({ i }) => {
      const n = i.add(int(1));
      If(n.lessThan(ileP).and(nr.greaterThanEqual(prostA.element(n).x)), () => { k.assign(n); });
    });
    A.assign(prostA.element(k)); B.assign(prostB.element(k));
    const w = li(nr.sub(A.x));
    return { w, ile: B.x.mul(B.y), l: li(A.y), i: li(A.z.add(w.mod(B.x))), j: li(A.w.add(w.div(B.x))) };
  }

  const ksztalt = Fn(() => {
    const p = miejsce();
    If(p.w.lessThan(p.ile).and(ileP.greaterThan(int(0))), () => {
      const sk = li(int(1).shiftLeft(uint(p.l))), oczko = lf(float(sk).mul(JED));
      const X = li(p.i.mul(sk).bitAnd(int(ILE_JEDN - 1))), D = li(p.j.mul(sk));
      const g = generator(X, D, oczko);
      // Rzeka węższa od oczka: szersza kreska o mniejszym kryciu, zamiast przerywanej.
      const szer = lf(max(g.szer, oczko.mul(1.2))), rzeka = lf(g.rzeka.negate().add(szer.sub(g.szer)));
      const krycie = lf(rzeka.greaterThan(oczko.mul(-2.2)).select(clamp(g.szer.div(szer), .12, 1), float(1)));
      const glebia = lf(g.lustro.sub(g.h)), stojaca = lf(glebia.mul(14));
      const brzeg = lf(max(rzeka, stojaca)), wStojacej = stojaca.greaterThan(rzeka).and(rzeka.lessThan(oczko.mul(-1.5)));      // koryto z brzegiem zostaje rzeką
      const a = adres(p.l, p.i, p.j);
      storageTexture(T.wys, a.xy, vec4(max(g.h, g.lustro), 0, 0, 1)).depth(a.warstwa).toStack();
      storageTexture(T.ksztalt, a.xy, vec4(clamp(brzeg.div(oczko.mul(8)).add(.5), 0, 1), wStojacej.select(float(1), krycie), sqrt(clamp(glebia.div(250), 0, 1)), wStojacej.select(float(1), float(0))))
        .depth(a.warstwa).toStack();
      If(p.i.bitOr(p.j).bitAnd(int(1)).equal(int(0)), () => {
        storageTexture(T.nurt, a.xy.shiftRight(uvec2(1)), vec4(g.kier.div(max(g.kier.length(), .001)).mul(.5).add(.5), clamp(g.rzeka.div(160), 0, 1), clamp(g.szer.div(400), 0, 1))).depth(a.warstwa).toStack();
      });
    });
  })().compute(64).setName('ladKsztalt');

  const wyglad = Fn(() => {
    const p = miejsce();
    If(p.w.lessThan(p.ile).and(ileP.greaterThan(int(0))), () => {
      const sk = li(int(1).shiftLeft(uint(p.l))), oczko = lf(float(sk).mul(JED)), Z = zakres.element(p.l).toVar();
      const X = li(p.i.mul(sk).bitAnd(int(ILE_JEDN - 1))), D = li(p.j.mul(sk));
      const czytaj = (l, i, j) => { const a = adres(l, i, j); return textureLoad(T.wys, a.xy).depth(a.warstwa).r; };
      const iZ = (d) => li(clamp(p.i.add(int(d)), Z.x, Z.x.add(Z.z).sub(int(1)))), jZ = (d) => li(clamp(p.j.add(int(d)), Z.y, Z.y.add(Z.w).sub(int(1))));
      const h = lf(czytaj(p.l, p.i, p.j)), hl = lf(czytaj(p.l, iZ(-1), p.j)), hp = lf(czytaj(p.l, iZ(1), p.j)), hd = lf(czytaj(p.l, p.i, jZ(-1))), hg = lf(czytaj(p.l, p.i, jZ(1)));
      const spad = l2(vec2(hp.sub(hl), hg.sub(hd)).div(oczko.mul(2)));

      // Horyzont w stronę Słońca: największy tangens kąta do grani po drodze. Słońce leży w płaszczyźnie obręczy.
      const kat = lf(float(X).mul(-2 * Math.PI / ILE_JEDN)), strona = li(cos(kat).mul(slonce.y).sub(sin(kat).mul(slonce.x)).greaterThan(0).select(int(-1), int(1)));
      const hor = float(-1).toVar(), krok = float(1.4).toVar();
      Loop(38, () => {
        const t = lf(krok.mul(oczko));
        If(t.lessThan(95000), () => {
          // Dalej wystarcza okno rzadsze. Odczyt dwuliniowy, inaczej brzeg cienia jest pocięty w łuski.
          const dal = lf(max(krok.div(26), krok.div(BOK / 2).add(1.02))), l = li(min(p.l.add(int(dal.log2().ceil())), int(L_DO))), v = uint(l), m = li(int(1).shiftLeft(v));
          const u = li(X.add(strona.mul(int(krok.mul(float(sk))))).bitAnd(int(ILE_JEDN - 1))), iu = li(u.shiftRight(v)), jd = li(D.shiftRight(v));
          const f = l2(vec2(float(u.bitAnd(m.sub(int(1)))), float(D.bitAnd(m.sub(int(1))))).div(float(m)));
          const g = lf(mix(mix(czytaj(l, iu, jd), czytaj(l, iu.add(int(1)), jd), f.x), mix(czytaj(l, iu, jd.add(int(1))), czytaj(l, iu.add(int(1)), jd.add(int(1))), f.x), f.y));
          hor.assign(max(hor, g.sub(h).sub(oczko.mul(.05)).div(t).add(t.div(2 * lad.r))));
        });
        krok.mulAssign(1.27);
      });

      // Ile nieba (i Ziemi nad głową) zasłania okolica: wklęsłość w trzech skalach.
      const wkl = float(0).toVar();
      [[2, 1], [7, .8], [20, .55]].forEach(([d, w], k) => {
        const l = k === 2 ? li(min(p.l.add(int(1)), int(L_DO))) : p.l, s = k === 2 ? uint(1) : uint(0), dd = k === 2 ? d / 2 : d;
        const i = li(k === 2 ? p.i.shiftRight(s) : p.i), j = li(k === 2 ? p.j.shiftRight(s) : p.j), z = zakres.element(l).toVar();
        const cz = (a, b) => czytaj(l, clamp(i.add(int(a)), z.x, z.x.add(z.z).sub(int(1))), clamp(j.add(int(b)), z.y, z.y.add(z.w).sub(int(1))));
        wkl.addAssign(max(cz(dd, 0).add(cz(-dd, 0)).add(cz(0, dd)).add(cz(0, -dd)).mul(.25).sub(h), 0).div(oczko.mul(d)).mul(w));
      });
      const niebo = lf(float(1).div(wkl.mul(1.35).add(1)));
      // Załamanie w skali oczka: grań jaśniejsza i ogołocona, żleb ciemniejszy, z rumoszem i śniegiem.
      const zalom = lf(clamp(hl.add(hp).add(hd).add(hg).mul(.25).sub(h).div(oczko), -.34, .34));

      const a = adres(p.l, p.i, p.j), k = textureLoad(T.ksztalt, a.xy).depth(a.warstwa).toVar();
      const N = textureLoad(T.nurt, a.xy.shiftRight(uvec2(1))).depth(a.warstwa).toVar(), kolor = pokrycie({ X, D, h, spad, oczko, k, niebo, zalom, drogi, jednostka: JED, odRzeki: lf(N.z.mul(160)) });
      storageTexture(T.spadek, a.xy, vec4(spad, clamp(hor, -1, 4), niebo)).depth(a.warstwa).toStack();
      storageTexture(T.barwa, a.xy, vec4(sqrt(clamp(kolor.wynik.rgb, 0, 1)), kolor.wynik.a)).depth(a.warstwa).toStack();
      If(p.i.bitOr(p.j).bitAnd(int(1)).equal(int(0)), () => {
        storageTexture(T.swiatlo, a.xy.shiftRight(uvec2(1)), vec4(sqrt(clamp(kolor.swiatlo, 0, 1)), 0, 0, 1)).depth(a.warstwa).toStack();
      });
    });
  })().compute(64).setName('ladWyglad');

  /** Wpisuje prostokąty klatki. false — nie ma czego liczyć. */
  function przygotuj() {
    const S = okna.stan;
    ileP.value = S.n;
    if (!S.n) return false;
    for (let k = 0; k < S.n; k++) {
      const o = k * 6;
      prostA.array[k].set(S.prost[o], S.prost[o + 1], S.prost[o + 2], S.prost[o + 3]);
      prostB.array[k].set(S.prost[o + 4], S.prost[o + 5], 0, 0);
    }
    for (let l = 0; l < okna.okna.length; l++) { const q = okna.okna[l]; zakres.array[l].set(q.i0, q.j0, Math.min(q.dl, ILE_JEDN / (1 << l)), q.wysokosc); }
    ksztalt.count = wyglad.count = S.punktow;
    return true;
  }
  return { T, rozklad, slonce, kernele: [ksztalt, wyglad], przygotuj, bufory: [mt.kratki, mt.odnosniki, mt.xy, mt.wz, drogi], mapa: mt };
}

// ─── pokrycie terenu ────────────────────────────────────────────────────────────────────────────────────────────────
const mieszanka = (c) => vec3(...c);

/** rgb — barwa (albedo, liniowo), a — .5 + .5 · skała − .5 · las: z czego składa się szczegół z bliska. */
function pokrycie({ X, D, h, spad, oczko, k, niebo, zalom, drogi, jednostka, odRzeki }) {
  // Drobny szum znika, gdy oczko okna go nie niesie.
  const sz = (l, sol, od = 1.6) => lf(szumTSL(X, D, l, sol).mul(smoothstep(.42 * od, 1.1 * od, oczko.div(1.2585 * (1 << l) / 3)).oneMinus()));
  const st = lf(spad.length()), wys = lf(h.sub(60));
  const n16 = sz(15, 11), n14 = sz(13, 12), n12 = sz(12, 13), n11 = sz(11, 14), n10 = sz(10, 15), n9 = sz(9, 16), n8 = sz(8, 17), n7 = sz(7, 18), n6 = sz(6, 19), n5 = sz(5, 20);
  // Kraina: inna pogoda po każdej stronie pasm gór. Granice falują z szumem, więc nie widać linii.
  const K1 = vec4(0).toVar(), cieplo = float(0).toVar(), xs = lf(float(X).add(n16.mul(60000)).add(n14.mul(24000)));
  KRAINY.forEach((k) => {
    const j = (km) => km * 1000 / jednostka, w = (od, do_) => smoothstep(j(od - 70), j(od + 70), xs).mul(smoothstep(j(do_ + 70), j(do_ - 70), xs)), O = ILE_JEDN * jednostka / 1000, waga = lf(k.do > O ? w(k.od, k.do).add(w(k.od - O, k.do - O)) : w(k.od, k.do));
    K1.addAssign(vec4(k.wilgoc, k.las, k.bor, k.pola).mul(waga)); cieplo.addAssign(waga.mul(k.cieplo));
  });
  const wilg = lf(n16.mul(.55).add(n14.mul(.3)).add(n12.mul(.15)).add(K1.x));

  // Barwy to prawdziwe odbicie (łąka ok. 20%, las 10%, skała 25%): przy samym świetle Ziemi każdy ułamek widać.
  // Łąki: od suchych, płowych po soczyste.
  const laka = mix(mieszanka([.275, .245, .118]), mieszanka([.128, .196, .062]), clamp(wilg.mul(1.5).add(n10.mul(.35)).add(.55), 0, 1)).mul(n8.mul(.16).add(n6.mul(.14)).add(1)).toVar();

  // Pola: okolice o wspólnym kierunku miedz, działki o różnych uprawach.
  const pole = polaUprawne(X, D, oczko, wilg);
  const rolne = lf(smoothstep(.075, .028, st).mul(smoothstep(620, 330, wys.add(n12.mul(180)))).mul(smoothstep(-.16, .10, n14.mul(.8).add(n12.mul(.45)).add(n16.mul(.25)).add(K1.w))).mul(smoothstep(3, 14, wys)));
  const grunt = mix(laka, pole.rgb, rolne.mul(.94)).toVar();

  grunt.mulAssign(mix(vec3(1), mix(vec3(.80, 1.02, 1.04), vec3(1.26, 1.04, .72), cieplo.mul(.5).add(.5)), clamp(cieplo.abs().mul(1.7), 0, 1)));

  // Las: zwarte kompleksy o czytelnym brzegu, na stokach i słabszej glebie. Przy polach brzeg biegnie miedzą.
  const chce = lf(n14.mul(-.42).add(n12.mul(.42)).add(n11.mul(.30)).add(n10.mul(.20)).add(n9.mul(.12)).add(n8.mul(.07)).add(n7.mul(.04)).add(smoothstep(.03, .16, st).mul(.42)).add(wilg.mul(.18)).add(K1.y).sub(.13));
  const granica = lf(wys.sub(1980).sub(n11.mul(360)).sub(n9.mul(190)).sub(n7.mul(110)));      // górna granica lasu
  // Z orbity pojedyncze lasy zlewają się w odcień krainy. Inaczej robi się z nich wzorek z cętek.
  const brzegLasu = lf(clamp(oczko.div(900), .025, .22).add(smoothstep(500, 2600, oczko).mul(.55)));
  const las = lf(smoothstep(brzegLasu.negate(), brzegLasu, chce.sub(rolne.mul(.10))).mul(smoothstep(120, -160, granica)).mul(smoothstep(1.28, .92, st.add(n7.mul(.2)))).mul(smoothstep(2, 9, wys)));
  const iglasty = lf(smoothstep(500, 1250, wys.add(n12.mul(420)).add(n9.mul(130)).add(K1.z.mul(800))));
  const bor = mix(mieszanka([.050, .080, .027]), mieszanka([.030, .051, .026]), iglasty).mul(n9.mul(.22).add(n7.mul(.24)).add(n5.mul(.42)).add(1)).toVar();
  grunt.assign(mix(grunt, bor, las));

  // Hala nad lasem, wyżej piarg i skała. Niżej skałę kryje las i murawa, goła jest dopiero ściana.
  const hala = mix(mieszanka([.152, .172, .070]), mieszanka([.222, .198, .130]), clamp(wys.sub(2150).div(700).add(n9.mul(.5)).add(n7.mul(.3)), 0, 1));
  const zbocze = lf(smoothstep(.16, .34, st.add(n9.mul(.05))));
  grunt.assign(mix(grunt, hala, max(smoothstep(-160, 160, granica), zbocze.mul(.75)).mul(las.oneMinus())));
  const rodzajSkaly = lf(clamp(n14.mul(.9).add(n11.mul(.5)).add(.5), 0, 1));
  const skala = mix(mieszanka([.172, .160, .148]), mieszanka([.292, .266, .230]), rodzajSkaly).mul(n9.mul(.16).add(n8.mul(.13)).add(n7.mul(.11)).add(n6.mul(.09)).add(n5.mul(.07)).add(1)).mul(niebo.mul(.85).add(.28)).mul(zalom.mul(-2.3).add(1)).toVar();
  // Ławice skalne: ciemniejsze i jaśniejsze pasy w poprzek ścian, lekko pogięte.
  const warstwy = lf(sin(h.add(n11.mul(210)).add(n9.mul(60)).mul(2 * Math.PI / 178)).mul(.6).add(sin(h.add(n10.mul(120)).mul(2 * Math.PI / 67)).mul(.4)));
  skala.mulAssign(warstwy.mul(smoothstep(.55, .95, st)).mul(smoothstep(60, 20, oczko)).mul(.22).add(1));
  // Piarg: jasny rumosz w stożkach u wylotu żlebów, z wleczonymi smugami grubszych głazów.
  const piarg = mieszanka([.262, .243, .214]).mul(n8.mul(.10).add(n6.mul(.14)).add(n5.mul(.18)).add(1)).mul(zalom.mul(.9).add(1));
  const stromo = lf(st.add(n8.mul(.13)).add(n7.mul(.10)).add(n6.mul(.12)).sub(zalom.mul(.55))), wysoko = lf(smoothstep(1250, 2350, wys.add(n10.mul(260))));
  const prog = lf(mix(1.04, .60, wysoko)), nagie = lf(smoothstep(2450, 3000, wys.add(n10.mul(420)).add(n8.mul(200)).add(st.mul(400))));
  const naSkale = lf(max(smoothstep(prog, prog.add(.26), stromo), nagie));
  grunt.assign(mix(grunt, piarg, max(smoothstep(prog.sub(.20), prog.sub(.02), stromo), nagie).mul(smoothstep(700, 1700, wys)).mul(.85)));
  grunt.assign(mix(grunt, skala, naSkale.mul(smoothstep(.34, .62, stromo).mul(.55).add(.45))));

  // Śnieg leży na półkach i w żlebach, ze ścian zjeżdża. Najwyżej, na łagodnych polach, lodowiec: gładki i niebieskawy.
  const linia = lf(wys.sub(2950).sub(n12.mul(420)).sub(n10.mul(280)).sub(n8.mul(170)).sub(n6.mul(110)).add(niebo.oneMinus().mul(1500)).add(zalom.mul(1500)));
  const snieg = lf(smoothstep(-160, 420, linia.sub(smoothstep(.62, 1.30, stromo).mul(2100)).add(smoothstep(3800, 6500, wys).mul(700))));
  const lod = lf(smoothstep(.34, .16, st).mul(smoothstep(3300, 4000, wys)));
  grunt.assign(mix(grunt, mix(mieszanka([.78, .825, .88]), mieszanka([.60, .735, .84]), lod.mul(n8.mul(.5).add(.5))), snieg));

  // Osady i drogi. Śnieg i skała ich nie przykryją, bo stoją nisko, a woda płynie pod mostem.
  const os = drogiTSL(drogi, X, D, oczko, jednostka);
  grunt.assign(mix(grunt, os.kolor.mul(n6.mul(.10).add(1)), os.krycie));
  // Pod miastem wojskowym grunt jest goły: posadzkę z ulicami rysuje samo miasto, a las nie może na niej stanąć.
  const podMiastem = lf(smoothstep(500, -500, abs(float(X.sub(int(Math.round(S_WOJSKA / jednostka)))).mul(jednostka)).sub(LAD_BEZ_MIASTA + 1500)));
  grunt.assign(mix(grunt, vec3(.085, .084, .082), podMiastem)); os.krycie.assign(max(os.krycie, podMiastem)); os.swiatlo.mulAssign(podMiastem.oneMinus());

  // Dno wykopu pod torem: ubity żwir z pasem technicznym po obu stronach szyny.
  const odToru = lf(abs(float(D).mul(jednostka).sub(D_TORU)));
  const wylot = float(0).toVar();      // światło z wnętrza tunelu pada na wykop przed portalem
  If(odToru.lessThan(5000), () => { const w = lf(torWTerenie(jednostka).wTunelu(X)); wylot.assign(exp(min(w, 0).div(1500)).mul(smoothstep(90, -90, w)).mul(smoothstep(4200, 900, odToru)).mul(smoothstep(1300, 300, oczko)).mul(.52)); });
  If(odToru.lessThan(T_.pol + 40), () => {
    const dno = lf(smoothstep(46, 10, abs(h.sub(torWTerenie(jednostka).os(X).add(T_.dno))))), pas = lf(smoothstep(14, 6, abs(odToru.sub(1240)).sub(26)));
    grunt.assign(mix(grunt, mix(vec3(.190, .180, .162).mul(n7.mul(.16).add(n5.mul(.16)).add(1)), vec3(.105, .104, .102), pas), dno));
  });

  // Brzegi: piasek przy spokojnej wodzie, kamień tam, gdzie zbocze schodzi stromo.
  const sd = lf(k.x.sub(.5).mul(8).mul(oczko)), glebia = lf(max(k.z.mul(k.z).mul(250), k.w.oneMinus().mul(smoothstep(40, 170, oczko)).mul(14)));      // w dużym oczku rzeka rzadko trafia w środek, bez tego miałaby barwę dna
  // Morze i jezioro: piasek na łagodnym brzegu. Rzeka: żwir na łachach i po wewnętrznej, a gdzie nurt podcina brzeg, trawa schodzi do wody.
  const piasek = lf(smoothstep(n8.mul(26).add(n6.mul(18)).add(-68), -8, sd).mul(smoothstep(.40, .14, st)).mul(smoothstep(400, 60, oczko).mul(.8).add(.2)).mul(k.w));
  const szerZ = lf(mix(3, 95, smoothstep(-.10, .42, n9.mul(.8).add(n10.mul(.5))))), zwir = lf(smoothstep(szerZ, szerZ.mul(.72), odRzeki.sub(n6.mul(16)).sub(n5.mul(9))).mul(smoothstep(.30, .12, st)).mul(k.w.oneMinus()).mul(smoothstep(90, 24, oczko)));
  const zwirowa = mix(mieszanka([.215, .200, .175]), mieszanka([.355, .335, .295]), clamp(n7.mul(.7).add(n5.mul(.8)).add(.5), 0, 1));
  const plaza = lf(max(piasek, zwir));
  grunt.assign(mix(grunt, mix(zwirowa, mieszanka([.42, .355, .235]).mul(n6.mul(.12).add(1)), k.w), plaza.mul(os.krycie.oneMinus()).mul(.92)));

  // Woda: dno prześwituje na płyciźnie, dalej barwa słupa wody.
  const dno = mieszanka([.26, .235, .150]).mul(n7.mul(.3).add(n5.mul(.2)).add(1)), t = glebia.negate();
  const slup = mieszanka([.0060, .0215, .0330]).add(mieszanka([.0075, .0270, .0190]).mul(t.div(24).exp())).toVar();
  slup.assign(mix(mieszanka([.0175, .0270, .0165]), slup, k.w));      // rzeka niesie muł
  const wodna = mix(slup, dno, vec3(t.div(2).exp(), t.div(8.5).exp(), t.div(8).exp()).mul(.8));      // czysta woda: czerwień ginie po dwóch metrach, zieleń i błękit po ośmiu
  const wWodzie = lf(smoothstep(-.6, .6, sd.div(oczko)).mul(mix(k.y.max(.02).pow(.62), 1, k.w)));      // rzeka węższa od oczka barwi je tylko w swojej części
  grunt.assign(mix(grunt, wodna, wWodzie));
  const skalne = lf(max(naSkale.mul(os.krycie.oneMinus()), plaza.mul(.3)).mul(snieg.oneMinus().mul(.7).add(.3)));
  const wynik = vec4(grunt, clamp(skalne.mul(.5).sub(las.mul(os.krycie.oneMinus()).mul(.5)).add(.5), 0, 1).mul(wWodzie.oneMinus()).add(wWodzie.mul(.5)));
  return { wynik, swiatlo: max(max(os.swiatlo, wylot), pole.a.mul(rolne).mul(las.oneMinus()).mul(os.krycie.oneMinus())).mul(wWodzie.oneMinus()) };
}

// Okolice co ok. 10 km (najbliższy z rozrzuconych środków) mają własny kierunek i rozmiar działek.
function polaUprawne(X, D, oczko, wilg) {
  const L = 13, JED = 1.2585, bok = 1 << L, okres = ILE_JEDN / bok - 1;
  const i = li(X.shiftRight(uint(L))), j = li(D.shiftRight(uint(L))), f = l2(vec2(float(X.bitAnd(int(bok - 1))), float(D.bitAnd(int(bok - 1)))).div(bok));
  const naj = float(9).toVar(), wek = vec2(0).toVar(), nr = uint(0).toVar();
  Loop(9, ({ i: k }) => {
    const p = li(k.mod(int(3)).sub(int(1))), r = li(k.div(int(3)).sub(int(1))), s = skrot(i.add(p).bitAnd(int(okres)), j.add(r), 7411);
    const v = l2(f.sub(vec2(float(p), float(r))).sub(vec2(float(s.bitAnd(uint(1023))), float(s.shiftRight(uint(10)).bitAnd(uint(1023)))).mul(.8 / 1023).add(.1))), d = lf(v.dot(v));
    If(d.lessThan(naj), () => { naj.assign(d); wek.assign(v); nr.assign(s); });
  });
  const los = (b, w = 255) => float(nr.shiftRight(uint(b)).bitAnd(uint(w))).div(w);
  const kat = lf(los(3).mul(Math.PI)), c = lf(cos(kat)), s = lf(sin(kat)), m = l2(wek.mul(bok * JED));
  const wym = l2(vec2(los(11).mul(760).add(520), los(17).mul(260).add(230)));
  // Miedze lekko pofalowane: okolica nie jest szachownicą.
  const q = l2(vec2(m.x.mul(c).add(m.y.mul(s)), m.y.mul(c).sub(m.x.mul(s))));
  q.addAssign(vec2(sin(q.y.div(870).add(los(6).mul(6))).mul(95), sin(q.x.div(1240).add(los(9).mul(6))).mul(80)));
  // Rzędy przesunięte, każdy o innej długości działek. Co kilka rzędów szeroki łan przez dwa rzędy.
  const rz0 = lf(q.y.div(wym.y).floor()), para = skrot(int(rz0.div(2).floor()), int(nr.bitAnd(uint(65535))), 377), szeroki = para.bitAnd(uint(3)).equal(uint(0));
  const rz = lf(szeroki.select(rz0.div(2).floor().mul(2).add(.25), rz0)), wysR = lf(szeroki.select(wym.y.mul(2), wym.y)), fy = lf(szeroki.select(q.y.div(wym.y.mul(2)).fract(), q.y.div(wym.y).sub(rz0)));
  const hr = skrot(int(rz.mul(4)), int(nr.bitAnd(uint(65535))), 991), dlR = lf(wym.x.mul(float(hr.shiftRight(uint(16)).bitAnd(uint(255))).div(255).mul(.9).add(.6)));
  const qx = lf(q.x.div(dlR).add(float(hr.bitAnd(uint(255))).div(255))), kol = lf(qx.floor()), fx = lf(qx.sub(kol));
  const hk = skrot(int(kol), int(rz.mul(4)), 613), ciecie = lf(float(hk.shiftRight(uint(8)).bitAnd(uint(255))).div(255).mul(1.1)), dzielona = ciecie.greaterThan(.12).and(ciecie.lessThan(.88));
  const druga = dzielona.and(fx.greaterThan(ciecie)).select(int(1), int(0)), hp = skrot(int(kol).mul(int(2)).add(druga), int(rz.mul(4)).add(int(nr.shiftRight(uint(16)))), 1973);
  const u = lf(float(hp.bitAnd(uint(1023))).div(1023)), j2 = lf(float(hp.shiftRight(uint(10)).bitAnd(uint(255))).div(255));
  const paleta = [[.118, .150, .050], [.092, .136, .044], [.255, .205, .088], [.300, .248, .118], [.150, .112, .072], [.108, .160, .052], [.215, .190, .080], [.128, .100, .068]];
  const barwa = vec3(...paleta[0]).toVar();
  [.16, .30, .45, .57, .68, .82, .92].forEach((prog, n) => { barwa.assign(mix(barwa, vec3(...paleta[n + 1]), u.greaterThan(prog).select(float(1), float(0)))); });
  barwa.mulAssign(j2.mul(.34).add(1.13));
  // Ślady uprawy wzdłuż działki.
  barwa.mulAssign(sin(q.y.mul(2 * Math.PI / 46)).mul(smoothstep(24, 9, oczko)).mul(.05).add(1));
  const doMiedzy = lf(min(min(min(fx, fx.oneMinus()), dzielona.select(abs(fx.sub(ciecie)), float(1))).mul(dlR), min(fy, fy.oneMinus()).mul(wysR)));
  const miedza = lf(smoothstep(oczko.mul(.95).add(7), oczko.mul(.45).add(3), doMiedzy).mul(clamp(float(22).div(oczko), 0, 1)));
  barwa.assign(mix(barwa, vec3(.052, .075, .028), miedza.mul(.9)));
  // Z daleka działki zlewają się w średnią okolicy.
  const srednia = mix(vec3(.255, .221, .102), vec3(.166, .192, .073), clamp(wilg.add(.5).add(los(5, 63).sub(.5).mul(.5)), 0, 1));
  // Zagroda w rogu co kilkunastej działki: dach, podwórze i lampa.
  const wMiescie = MIASTA_RINGU.map((q) => abs(X.sub(int(Math.round(q.s * 1000 / JED)))).lessThan(int(Math.round((q.pol + 4) * 1000 / JED)))).reduce((a, b) => a.or(b));
  const zagroda = hk.shiftRight(uint(17)).bitAnd(uint(15)).equal(uint(3)).and(wMiescie.not()), zx = lf(abs(fx.mul(dlR).sub(44))), zy = lf(abs(fy.mul(wysR).sub(38)));
  const podworze = lf(zagroda.select(smoothstep(34, 26, max(zx, zy)), float(0)).mul(smoothstep(45, 20, oczko)));
  barwa.assign(mix(barwa, mix(vec3(.16, .145, .115), vec3(.27, .15, .10), smoothstep(12, 8, max(zx.sub(6), zy))), podworze));
  const lampa = lf(mix(podworze.mul(smoothstep(20, 6, zx.add(zy.sub(16).abs()))).mul(.6), float(.0012), smoothstep(20, 60, oczko)));
  return vec4(mix(barwa, srednia, smoothstep(110, 420, oczko)), lampa);
}
