// MATERIAŁ LĄDU. Wierzchołek stawia płat na obręczy z okien wysokości, piksel czyta gotowy wygląd (`wypiekLadu.js`)
// i dokłada to, czego okno nie niesie: światło, wodę i szczegół z bliska. Dwie burty i spód rysuje ten sam graf.
import { MeshBasicNodeMaterial, Vector2, Vector3, Vector4 } from 'three/webgpu';
import { Discard, Fn, If, abs, attribute, clamp, cos, dFdx, dFdy, dot, exp, float, floor, fract, int, ivec2, length, max, min, mix, normalize, sin, smoothstep,
  texture, textureLoad, uint, uniform, uniformArray, varyingProperty, vec2, vec3, vec4 } from 'three/tsl';
import { sunVisibility, sunFill } from '../sunShadowMask.js';
import { pozycjaWzglOka, cienCialUniforms } from '../slonce/cienCial.js';
import { swiatloPlanety } from '../slonce/swiatloPlanety.js';
import { getBeltMedium } from '../asteroids/beltMedium.js';
import { LICO, PLECY, GORA, DOL } from '../../game/ringSzeroki/wymiary.js';
import { ILE_JEDN } from '../../game/ringSzeroki/mapa.js';
import { BOK, L_DO, L_SIATKI_DO, PLAT } from '../../game/ringSzeroki/okna.js';
import { D_TORU, TUNEL_LADU as T_ } from '../../game/tor21/profilToru.js';
import { lf, li, l2, torWTerenie } from './terenTSL.js';
import { powietrzeOka, przezPowietrze, rozproszenie } from './powietrze.js';
import { odListew } from './lampyToru.js';
import { faleLadu, nurtRzeki, swiatloWody } from './woda.js';

const spadek = (od, do_, x) => smoothstep(od, do_, x).oneMinus();
/** Połowa tarczy Słońca [rad]: szerokość półcienia gór. */
const TARCZA = .011;

export function materialLadu(lad, wypiek, tekstury, ocean = null) {
  const { T, rozklad } = wypiek, JED = lad.jednostka, R = lad.r, SPOD = lad.burta?.spod ?? LICO - PLECY, PROG = lad.burta?.prog ?? 0;      // z konstrukcją ląd zaczyna się nad arkadą dolnej ściany, a spód chowa pod poszyciem pleców
  const m = new MeshBasicNodeMaterial({ fog: false, toneMapped: false });
  m.name = 'Terra Nova: ląd i burty';
  const U = {
    oko: uniform(new Vector2(), 'ivec2'), reszta: uniform(new Vector2()),       // część całkowita i reszta położenia oka [jednostki]
    baza: uniform(new Vector2(1, 0)), wys: uniform(0), czas: uniform(0), powietrze: uniform(0), lMin: uniform(L_DO), miasto: uniform(new Vector2(1e9, 0)),       // środek miasta wojskowego względem oka i połowa odcinka bez gruntu [jednostki]; zero, dopóki miasto nie stoi
    granice: uniformArray(Array.from({ length: L_SIATKI_DO + 1 }, () => new Vector4()), 'vec4').setName('ladGranice')
  };
  const vLad = varyingProperty('vec4', 'vLadTN');       // styczna i w głąb względem oka [jednostki], wysokość [m], rodzaj

  const doKrawedzi = (I) => {
    // Półka pod portem między miastami. Ten sam wzór co `przekroj` w teren.js.
    const luk = lf(float(I.add(int(ILE_JEDN / 2)).bitAnd(int(ILE_JEDN - 1)).sub(int(ILE_JEDN / 2))).mul(JED));
    const g = (t) => smoothstep(0, 1, t);
    return lf(float(GORA - DOL).sub(g(luk.sub(303000).div(6800)).mul(g(float(1623000).sub(luk).div(6800))).mul(7300 + GORA)));
  };
  /** Wysokość powierzchni w oknie `l`; X całkowite, D ułamkowe [jednostki]. */
  const wysokosc = (l, X, D) => {
    const q = rozklad.element(l).toVar(), x = li(X.shiftRight(uint(l)).bitAnd(q.z)), y = lf(D.div(float(int(1).shiftLeft(uint(l)))));
    const j = li(int(floor(y))), wiersz = (jj) => ivec2(x.bitAnd(int(BOK - 1)), l.lessThan(int(8)).select(jj.bitAnd(int(BOK - 1)), q.y.add(x.shiftRight(uint(10)).mul(q.w)).add(min(jj, q.w.sub(int(1))))));
    const cz = (jj) => textureLoad(T.wys, wiersz(jj)).depth(q.x).r;
    return mix(cz(j), cz(j.add(int(1))), y.sub(float(j)));
  };

  m.positionNode = Fn(() => {
    const P = attribute('plat', 'vec4'), siatka = attribute('position', 'vec3');
    const l = li(int(P.x)), rodzaj = lf(P.w), krok = li(int(1).shiftLeft(uint(l.add(int(1))))), gi = li(int(siatka.x)), gj = li(int(siatka.y));
    const I = li(int(P.y).mul(int(PLAT)).shiftLeft(uint(l)).add(gi.mul(krok)));
    const kraw = lf(doKrawedzi(I).div(JED)), dGrunt = lf(min(float(int(P.z).mul(int(PLAT)).shiftLeft(uint(l)).add(gj.mul(krok))), kraw));
    const f = lf(siatka.y.div(32));
    // 0 grunt, 1 ściana dolna, 2 ściana od portu, 3 spód.
    const d = lf(max(rodzaj.lessThan(.5).select(dGrunt, rodzaj.lessThan(1.5).select(float(0), rodzaj.lessThan(2.5).select(kraw, f.oneMinus().mul(kraw)))), PROG / JED));
    const X = li(I.bitAnd(int(ILE_JEDN - 1))), wrap = (v) => v.add(int(ILE_JEDN / 2)).bitAnd(int(ILE_JEDN - 1)).sub(int(ILE_JEDN / 2));
    const dx = lf(float(wrap(I.sub(U.oko.x)))), dd = lf(d.sub(float(U.oko.y)));

    const lt = li(min(l, int(L_DO))), lr = li(min(l.add(int(1)), int(L_DO)));
    const h = lf(wysokosc(lt, X, d)), G = U.granice.element(l).toVar(), bok = lf(float(krok).mul(PLAT / 2));
    const doBrzegu = lf(min(min(dx.sub(G.x), G.y.sub(dx)), min(dd.sub(G.z), G.w.sub(dd))).div(bok));
    const w = lf(spadek(.1, 1.4, doBrzegu).mul(l.lessThan(int(L_SIATKI_DO)).select(float(1), float(0))));
    const ni = li(gi.bitAnd(int(1))), nj = li(rodzaj.lessThan(.5).select(gj.bitAnd(int(1)), int(0)));
    const xa = li(I.sub(ni.mul(krok)).bitAnd(int(ILE_JEDN - 1))), xb = li(I.add(ni.mul(krok)).bitAnd(int(ILE_JEDN - 1))), kd = lf(float(nj.mul(krok)));
    const cieciwa = lf(float(krok).mul(JED)), hr = lf(wysokosc(lr, xa, max(d.sub(kd), 0)).add(wysokosc(lr, xb, min(d.add(kd), kraw))).mul(.5).add(float(ni).mul(cieciwa.mul(cieciwa).div(2 * R))));
    const hp = lf(mix(h, hr, w));
    const hv = lf(rodzaj.lessThan(.5).select(hp, rodzaj.lessThan(1.5).select(mix(float(SPOD), hp, f), rodzaj.lessThan(2.5).select(mix(hp, float(SPOD), f), float(SPOD)))));

    vLad.assign(vec4(dx.sub(U.reszta.x), dd.sub(U.reszta.y), hv, rodzaj));
    const kat = lf(dx.sub(U.reszta.x).mul(JED / R)), sp = lf(sin(kat.mul(.5))), rho = lf(float(R + LICO).sub(hv));
    const st = lf(rho.mul(sin(kat))), gora = lf(hv.sub(U.wys).add(rho.mul(2).mul(sp.mul(sp))));
    return vec3(st.mul(U.baza.y).sub(gora.mul(U.baza.x)), st.mul(U.baza.x).negate().sub(gora.mul(U.baza.y)), dd.sub(U.reszta.y).mul(JED));
  })();

  /** Trzy próbki okna `l` w miejscu piksela. */
  function adresOkna(l, pol) {
    const q = rozklad.element(l).toVar(), sk = lf(float(int(1).shiftLeft(uint(l))));
    const zOka = l2(vec2(float(U.oko.x.bitAnd(q.z.shiftLeft(uint(l)).bitOr(int(1).shiftLeft(uint(l)).sub(int(1))))), float(U.oko.y)).add(U.reszta).add(pol).div(sk));
    const dl = lf(float(q.z.add(int(1)))), x = lf(zOka.x.sub(floor(zOka.x.div(dl)).mul(dl))), pas = lf(floor(x.div(BOK)));
    const blisko = l.lessThan(int(8)), xx = lf(x.sub(pas.mul(BOK)));
    const uv = l2(vec2(blisko.select(xx, min(xx, BOK - 1)).add(.5), blisko.select(zOka.y, float(q.y).add(pas.mul(float(q.w))).add(clamp(zOka.y, 0, float(q.w.sub(int(1)))))).add(.5)).div(BOK));
    return { q, sk, uv };
  }
  const probkaBarwy = (l, pol) => { const { q, uv } = adresOkna(l, pol); return texture(T.barwa, uv).depth(q.x).level(0).a; };
  function okno(l, pol, wynik) {
    const { q, sk, uv } = adresOkna(l, pol);
    wynik.ksztalt.assign(texture(T.ksztalt, uv).depth(q.x).level(0));
    wynik.spadek.assign(texture(T.spadek, uv).depth(q.x).level(0));
    wynik.barwa.assign(texture(T.barwa, uv).depth(q.x).level(0));
    wynik.lampy.assign(texture(T.swiatlo, uv).depth(q.x).level(0).r);
    wynik.nurt.assign(texture(T.nurt, uv).depth(q.x).level(0).rgb);
    wynik.brzeg.assign(wynik.ksztalt.x.sub(.5).mul(8 * JED).mul(sk));
  }
  const nowyWynik = () => ({ ksztalt: vec4(0).toVar(), spadek: vec4(0).toVar(), barwa: vec4(0).toVar(), brzeg: float(0).toVar(), lampy: float(0).toVar(), nurt: vec3(0).toVar() });

  m.fragmentNode = Fn(() => {
    const P = pozycjaWzglOka().toVar(), odl = lf(length(P)), V = P.negate().div(max(odl, .01)).toVar();
    const pol = l2(vLad.xy), h = lf(vLad.z), rodzaj = lf(vLad.w);
    const dx = l2(dFdx(pol)), dy = l2(dFdy(pol)), px = lf(length(dx)), py = lf(length(dy));
    const sciana = normalize(dFdx(P).cross(dFdy(P)).add(1e-12)).toVar();
    const wiekszy = lf(max(px, py)), mniejszy = lf(max(min(px, py), .001)), piksel = lf(wiekszy.mul(mniejszy).sqrt().mul(JED)).toVar();
    const wierzch = lf(rodzaj.lessThan(.5).select(float(1), float(0)));

    // Pod miastem wojskowym leży jego własna posadzka (`miasto/`). Dwie powierzchnie jedna nad drugą migotałyby z daleka.
    Discard(rodzaj.lessThan(.5).and(abs(pol.x.sub(U.miasto.x)).lessThan(U.miasto.y)));
    // Światło tunelu: siatka gruntu rozpina się między dnem wykopu a skałą nad stropem i zasłoniłaby wjazd. W przekroju rury jej nie ma.
    const wBokToru = lf(float(U.oko.y).add(U.reszta.y).add(pol.y).mul(JED).sub(D_TORU)), wPoprzek = lf(abs(wBokToru));
    // Dalej niż 60 km rury nie ma i wycięcie zostawiłoby czarną dziurę.
    If(wPoprzek.lessThan(T_.pol - 6).and(rodzaj.lessThan(.5)).and(max(abs(pol.x), abs(pol.y)).mul(JED).lessThan(60000)), () => {
      const tor = torWTerenie(JED), X = li(U.oko.x.add(int(floor(pol.x))).bitAnd(int(ILE_JEDN - 1))), zapas = lf(max(piksel.mul(40), 260).add(max(abs(pol.x), abs(pol.y)).div(90)));
      If(tor.wTunelu(X).greaterThan(zapas.negate()), () => {
        const nadOsia = lf(h.sub(tor.os(X))), luk = lf(wPoprzek.div(T_.pol)), strop = lf(max(luk.mul(luk).oneMinus(), 0).sqrt().mul(T_.strop - 150).add(150));
        Discard(nadOsia.greaterThan(T_.dno + 6).and(nadOsia.lessThan(strop)));
      });
    });

    // Osie obręczy w miejscu piksela.
    const kat = lf(pol.x.mul(JED / R)), ck = lf(cos(kat)), sk = lf(sin(kat));
    const pion = vec3(U.baza.x.mul(ck).add(U.baza.y.mul(sk)).negate(), U.baza.y.mul(ck).sub(U.baza.x.mul(sk)).negate(), 0).toVar();
    const wzdluz = vec3(pion.y.negate(), pion.x, 0).toVar(), wGlab = vec3(0, 0, 1);

    // Najdrobniejsze okno, które sięga piksela i nie jest od niego dużo gęstsze.
    const dal = lf(max(abs(pol.x), abs(pol.y))), zasieg = lf(dal.div(440).max(1).log2());
    const chce = lf(max(zasieg.greaterThan(7).select(max(dal.div(880).log2(), 7.001), zasieg), max(U.lMin, wiekszy.pow(.62).mul(mniejszy.pow(.38)).mul(.8).max(1).log2())));
    const l = li(int(clamp(chce.ceil(), 2, L_DO))), wyzej = lf(smoothstep(.62, 1, chce.sub(float(l)).add(1)).mul(l.lessThan(int(L_DO)).select(float(1), float(0))));
    const A = nowyWynik(), B = nowyWynik();
    okno(l, pol, A);
    If(wyzej.greaterThan(.002), () => {
      okno(li(l.add(int(1))), pol, B);
      for (const n of Object.keys(A)) A[n].assign(mix(A[n], B[n], wyzej));
    });
    const oczko = lf(float(int(1).shiftLeft(uint(l))).mul(JED).mul(wyzej.add(1)));
    const kolor = A.barwa.rgb.mul(A.barwa.rgb).toVar(), rodzajGruntu = lf(A.barwa.a.sub(.5).mul(2)), niebo = lf(A.spadek.w);
    const brzeg = lf(A.brzeg), miekko = lf(max(piksel.mul(.6), oczko.mul(.12))), woda = lf(smoothstep(miekko.negate(), miekko, brzeg).mul(A.ksztalt.y).mul(wierzch));

    // Szczegół z bliska: faktura skały i gruntu w trzech skalach, fazy z całkowitej części położenia oka.
    const skala = lf(clamp(rodzajGruntu, 0, 1)), las = lf(clamp(rodzajGruntu.negate(), 0, 1));
    const spad = l2(A.spadek.xy), ton = float(0).toVar(), plasko = lf(smoothstep(.45, 1, spad.length()).mul(skala).mul(.8).oneMinus());
    const faza = (bit) => vec2(float(U.oko.x.bitAnd(int((1 << bit) - 1))), float(U.oko.y.bitAnd(int((1 << bit) - 1)))).add(U.reszta).add(pol).div(1 << bit);
    for (const [bit, moc, tex, miekki] of [[11, .14, tekstury.zbocze, .05], [8, .30, tekstury.skala, .05], [7, .22, tekstury.grunt, .30], [5, .34, tekstury.grunt, .42], [3, .30, tekstury.grunt, .55]]) {
      const bok = JED * (1 << bit), waga = lf(spadek(bok / 26, bok / 7, piksel).mul(spadek(oczko.mul(20), oczko.mul(60), float(bok)).mul(.65).add(.35)));
      const uv = l2(faza(bit));
      const gx = l2(dx.div(1 << bit)), gy = l2(dy.div(1 << bit));
      If(waga.greaterThan(.002).and(woda.lessThan(.99)), () => {
        const t = texture(tex, uv).grad(gx, gy).toVar(), sila = lf(skala.mul(1.25).mul(plasko).add(miekki).add(las.mul(.75)).mul(waga).mul(woda.oneMinus()));
        spad.addAssign(t.rg.sub(.5).mul(moc * 2).mul(sila));
        ton.addAssign(t.b.sub(.5).mul(sila).mul(.85));
      });
    }
    // Ściany: ta sama faktura rzucona z boku, w osiach (obwód, wysokość) i (w głąb, wysokość). Rzut z góry rozciąga się tam w smugi.
    const stok = lf(spad.length()), sciany = lf(smoothstep(.38, .85, stok).mul(skala).mul(wierzch)), dN = vec3(0).toVar();
    If(sciany.greaterThan(.01).and(piksel.lessThan(60)), () => {
      const kx = lf(smoothstep(.30, .70, spad.x.mul(spad.x).div(stok.mul(stok).add(1e-4)))), hx = lf(dFdx(h).div(JED)), hy = lf(dFdy(h).div(JED));
      for (const [bit, moc, waga0] of [[10, .30, .75], [8, .46, 1], [6, .50, 1], [4, .40, .8]]) {
        const bok = JED * (1 << bit), waga = lf(spadek(bok / 30, bok / 9, piksel)), f = l2(faza(bit)), v = lf(h.div(bok)), dz = 1 / (1 << bit);
        If(waga.greaterThan(.004), () => {
          const a = texture(tekstury.skala, vec2(f.y, v)).grad(vec2(dx.y, hx).mul(dz), vec2(dy.y, hy).mul(dz)).toVar();
          const b = texture(tekstury.skala, vec2(f.x, v)).grad(vec2(dx.x, hx).mul(dz), vec2(dy.x, hy).mul(dz)).toVar();
          const sila = lf(waga.mul(sciany));
          dN.addAssign(mix(wzdluz.mul(b.r.sub(.5)).add(pion.mul(b.g.sub(.5))).negate(), wGlab.mul(a.r.sub(.5)).add(pion.mul(a.g.sub(.5))).negate(), kx).mul(sila.mul(moc * 2.6)));
          ton.addAssign(mix(b.b.sub(.5).sub(b.a.mul(.22)), a.b.sub(.5).sub(a.a.mul(.22)), kx).mul(sila).mul(1.35 * waga0));
        });
      }
    });
    kolor.mulAssign(clamp(ton.add(1), .30, 1.75));
    // Trawa: kępy suche i zielone, nie sama jasność.
    kolor.mulAssign(mix(vec3(1), mix(vec3(.78, 1.04, .66), vec3(1.20, 1.03, .74), clamp(ton.mul(1.8).add(.5), 0, 1)), skala.oneMinus().mul(spadek(3, 14, piksel)).mul(.8)));

    // Burty i spód: skała na ścianie, pod nią płyty pancerza jak na całej obręczy.
    const u16 = lf(float(U.oko.x.bitAnd(int(16383))).add(U.reszta.x).add(pol.x).div(2048));
    const pionowo = lf(rodzaj.greaterThan(2.5).select(pol.y.mul(JED), h));
    const modul = l2(vec2(u16, pionowo.div(1120))), blacha = texture(tekstury.blacha, modul.mul(.11)).r;
    const dylatacja = lf(smoothstep(.432, .494, max(abs(fract(modul.x).sub(.5)), abs(fract(modul.y).sub(.5)))));
    const plyta = vec3(.131, .154, .183).mul(blacha.mul(1.2).add(.34)).mul(dylatacja.mul(-.61).add(1));
    const naSkale = texture(tekstury.zbocze, vec2(u16.mul(.47), h.div(2750))).toVar();
    const urwisko = lf(smoothstep(-300, 240, h).mul(rodzaj.lessThan(2.5).select(float(1), float(0))));
    kolor.assign(mix(mix(plyta, vec3(.24, .22, .19).mul(naSkale.b.mul(1.5).add(.2)), urwisko), kolor, wierzch));

    // Woda: fale w pikselu, barwa słupa z okna, odbicie Ziemi i Słońca.
    const mokro = woda.greaterThan(.003), fale = { stok: vec2(0).toVar(), piana: float(0).toVar(), reszta: float(.02).toVar() };
    If(mokro, () => {
      const q = faleLadu(ocean, tekstury, pol.mul(JED), faza, lf(A.ksztalt.w), brzeg, piksel, dx, dy);
      nurtRzeki(q, { mapa: tekstury.nurt, kier: A.nurt, stojaca: lf(A.ksztalt.w), glebia: lf(A.ksztalt.z), faza, piksel, brzeg, czas: U.czas });
      fale.stok.assign(q.stok); fale.piana.assign(q.piana); fale.reszta.assign(q.reszta);
    });
    const N = normalize(mix(sciana, pion.sub(wzdluz.mul(spad.x)).sub(wGlab.mul(spad.y)).add(dN.mul(stok.mul(stok).add(1).sqrt())), wierzch)).toVar();
    const slonce = normalize(cienCialUniforms.slonce.xyz.sub(P)).toVar(), vis = lf(sunVisibility());
    const sp = lf(dot(slonce, pion)), wzn = lf(sp.div(max(length(slonce.sub(pion.mul(sp))), .05)));
    // Cień gór: horyzont policzony raz dla każdego oczka.
    // Brzeg cienia ma co najmniej szerokość oczka okna, inaczej widać jego schodki.
    const naOczko = lf(min(oczko.div(max(piksel, .01)), 24)), brzegCienia = lf(max(dFdx(A.spadek.z).abs().add(dFdy(A.spadek.z).abs()).mul(naOczko).mul(.55), TARCZA * 1.2).min(.09));      // na krawędzi grani pochodna skacze, stąd granica
    const cienLasu = float(1).toVar();
    // Las rzuca cień drzew wysokich na 22 m: przy niskim Słońcu setki metrów w pole.
    If(piksel.lessThan(30).and(wzn.greaterThan(.012)).and(las.lessThan(.9)).and(wierzch.greaterThan(.5)), () => {
      const dlugosc = lf(min(float(22 / JED).div(wzn), 330)), ku = lf(dot(slonce, wzdluz).greaterThan(0).select(float(1), float(-1))), c = float(0).toVar();
      // Dalsze próbki z rzadszych okien: wąski pas drzew nie odbija się wtedy w drabinkę.
      for (const [u, wyzej2] of [[.08, 0], [.22, 1], [.38, 2], [.55, 2], [.74, 2], [.92, 2]]) c.assign(max(c, smoothstep(.30, .70, clamp(probkaBarwy(li(min(l.add(int(wyzej2)), int(L_DO))), pol.add(vec2(dlugosc.mul(ku).mul(u), 0))).sub(.5).mul(-2), 0, 1)).mul(1 - u * .35)));
      cienLasu.assign(c.mul(smoothstep(30, 14, piksel)).mul(las.oneMinus()).mul(.88).oneMinus());
    });
    const cienGor = lf(mix(float(1), smoothstep(A.spadek.z.sub(brzegCienia), A.spadek.z.add(brzegCienia), wzn).mul(cienLasu), wierzch));
    const dzien = lf(vis.mul(mix(float(1), smoothstep(-.012, .012, wzn), wierzch)));
    // Las z daleka: niskie Słońce świeci w boki koron. Najjaśniejszy jest widziany z tej samej strony, z której świeci.
    const korony = lf(las.mul(smoothstep(-.5, 1, dot(V, slonce))).mul(.10).mul(smoothstep(0, .06, wzn)));
    const pada = lf(max(max(dot(slonce, N), 0), korony).mul(dzien).mul(cienGor));
    const odbite = swiatloPlanety(P, N).mul(mix(float(1), niebo, wierzch)).toVar();
    const oswietlenie = vec3(1, .96, .88).mul(pada.mul(1.48)).add(odbite)
      .add(vec3(.125, .168, .225).mul(sunFill(vis)).mul(dzien).mul(mix(float(1), niebo.mul(cienGor.mul(.35).add(.65)), wierzch))).toVar();
    // Listwy toru głównego świecą na ziemię i wodę pod mostem.
    const podTorem = lf(smoothstep(9000, 6000, abs(wBokToru)).mul(smoothstep(150000, 110000, odl)).mul(wierzch)), listwy = vec2(0).toVar();
    If(podTorem.greaterThan(0), () => {
      const tor = torWTerenie(JED), X = li(U.oko.x.add(int(floor(pol.x))).bitAnd(int(ILE_JEDN - 1))); listwy.assign(vec2(wBokToru, h.sub(tor.os(X)))); podTorem.mulAssign(smoothstep(0, -1500, tor.wTunelu(X)));
      oswietlenie.addAssign(odListew(listwy, vec2(dot(N, wGlab), dot(N, pion))).mul(podTorem));
    });
    const wynik = kolor.mul(oswietlenie).toVar();
    If(mokro, () => {
      const nadWoda = vec3(1, .96, .88).mul(max(sp, 0).mul(1.48).mul(dzien).mul(cienGor)).add(swiatloPlanety(P, pion)).add(vec3(.125, .168, .225).mul(sunFill(vis)).mul(dzien).mul(cienGor.mul(.35).add(.65)));
      const osie = { pion, wzdluz, wGlab, slonce, r: R + LICO, d: lf(float(U.oko.y).add(U.reszta.y).add(pol.y).mul(JED)), szer: GORA - DOL };
      wynik.assign(mix(wynik, swiatloWody({ P, V, osie, glab: A.barwa.rgb.mul(A.barwa.rgb), oswietlenie: nadWoda, mocSlonca: dzien.mul(cienGor).mul(1.48), fale, faktura: tekstury.grunt, listwy, podTorem }), woda));
    });

    // Latarnie ulic i dróg: plamy światła na jezdni, gasną w pełnym dniu.
    const noc = lf(spadek(.008, .07, pada.add(sp.max(0).mul(dzien).mul(cienGor)))), lampy = lf(A.lampy.mul(A.lampy).mul(wierzch));
    wynik.addAssign(vec3(1, .60, .27).mul(kolor.mul(5.5).add(.16)).mul(lampy).mul(noc).mul(1.5));

    // Powietrze nad lądem rozprasza światło Słońca tam, gdzie ono dociera: dalekie grzbiety bledną.
    const H = 7000, dh = lf(U.wys.sub(h)), e1 = lf(exp(h.max(-500).div(-H))), e0 = lf(exp(clamp(U.wys, -500, 200000).div(-H)));
    // Na dalekim łuku obręczy promień wychodzi w próżnię: liczy się tylko odcinek przy samym celu.
    const slup = lf(min(odl.mul(abs(dh).greaterThan(40).select(e1.sub(e0).mul(H).div(dh), e1)), e1.mul(H).div(max(dot(V, pion), .004)))), mgla = lf(exp(max(slup, 0).div(-240000)).oneMinus().mul(wierzch));
    const swiatloMgly = vec3(.075, .105, .150).mul(dzien).add(odbite.mul(.22)), bezPowietrza = mix(wynik, swiatloMgly, mgla).toVar();
    // Próba z powietrzem: prawdziwe rozproszenie zamiast lekkiego zblednięcia. Wyłączone kosztuje jedno porównanie.
    If(U.powietrze.greaterThan(0), () => {
      const s = rozproszenie({ slup: max(slup, 0), R: V.negate(), slonce, dzien, sp, ziemia: odbite });
      const przy = powietrzeOka(U, V.negate(), JED), ile = lf(przy.ponad.mul(przy.wSrodku));
      const zPowietrzem = wynik.mul(mix(vec3(1), przezPowietrze(sp).mul(1.25), dzien.mul(.75))).mul(s.zostaje).add(s.swiatlo).toVar();
      zPowietrzem.assign(mix(zPowietrzem, zPowietrzem.mul(przy.zostaje).add(przy.swiatlo), ile));
      bezPowietrza.assign(mix(bezPowietrza, zPowietrzem, U.powietrze.mul(wierzch)));
    });
    wynik.assign(bezPowietrza);

    // Ośrodek pasa wypełnia zmienny wycinek tekstury. Pełny filtr B-spline wymaga
    // dwóch kolumn zapasu. Wygaszamy pył przed brzegiem, bez próbek spoza wycinka.
    if (tekstury.bezPylu) return vec4(wynik, 1);      // podgląd na procesorze
    const pas = getBeltMedium(), Bp = pas.localPosition().toVar();
    const poleP = Bp.xy.add(pas.U.tiltK.mul(Bp.z)).sub(pas.U.origin).mul(pas.U.invTex.xy).mul(vec2(pas.NX, pas.NY)).toVar();
    const zapas = min(poleP, pas.U.active.sub(poleP)).toVar(), brzegPola = min(zapas.x, zapas.y);
    If(pas.U.on.greaterThan(.5).and(brzegPola.greaterThan(2)).and(Bp.z.lessThan(pas.U.zTop)), () => {
      const pyl = pas.hullVolume();
      wynik.assign(mix(wynik, wynik.mul(pyl.a).add(pyl.rgb), smoothstep(2, 8, brzegPola)));
    });
    return vec4(wynik, 1);
  })();
  return { m, U, doKrawedzi };
}
