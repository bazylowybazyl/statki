// CIEŃ STYKU RUCHU ULICZNEGO RINGU 21: przyciemnienie jezdni pod autami, przechodniami i słupami oraz ich cień w Słońcu.
// Jedna partia płaskich prostokątów leżących na jezdni (jeden rysunek). Rekord to rama pojazdu albo pieszego, którą `ruch`
// i tak liczy co klatkę (`transport21.js`): tu tylko odsiew odległością i przepisanie 12 liczb.
//   styk  — ile nieba zasłania bryła w punkcie jezdni; działa zawsze, także nocą i w cieniu domu
//   cień  — rzut bryły od Słońca; dochodzi tylko tam, gdzie jezdnia jest w Słońcu (cień planety i domów jak w `swiatloUlicy`)
// Cień należy do nowego światła: przy `gi` = 0 prostokąty zwijają się w wierzchołku i zostaje dawny obraz.
// Kolor jest czarny, a siła idzie alfą, więc prostokąt MNOŻY jezdnię: pasy i zebra ciemnieją razem z asfaltem. Kolejność:
// po cieniach koron (−2), przed plamami reflektorów (−1, `oprawy21.js`), które świecą na wierzchu.
import * as T from 'three/webgpu';
import { Fn, If, abs, attribute, clamp, cross, dFdx, dFdy, dot, exp, float, length, max, min, mix, normalize, positionGeometry, smoothstep,
  sqrt, step, uniform, varyingProperty, vec2, vec3, vec4 } from 'three/tsl';
import { luminancjaWidocznosci, pozycjaWzglOka } from '../slonce/cienCial.js';
import { widocznoscMiasta } from './cienTarasu21.js';
import { cienSlonca } from './cienSlonca21.js';
import { partia21 } from './daneDzielnic21.js';
import { OSIE_MIASTA, zmienna } from './materialMetropolii.js';
import { miejscePlanu, osiePlanu, uvPlanu, wzgledemOka } from './miejscePlanu.js';
import { GI } from './odbiciaRingu.js';
import { brzegDachu } from './swiatloUlicy.js';
import { swiatloRingu } from './swiatloRingu.js';

/** Rodzaj rekordu (`miejsceTN.w`). Trzy pierwsze to modele z `r01-auta.py` w kolejności `modele` z `rozdzielAuta`. */
export const STYK_21 = Object.freeze({ TAKSOWKA: 0, KURIER: 1, OMNIBUS: 2, PIESZY: 3, LATARNIA: 4, SYGNAL: 5 });
/** Zasięg [m od oka] i początek zaniku. Przy 1440 wierszach metr ma 1544 / odległość pikseli: cień auta (pas ok. 1 m przy
 *  burcie) schodzi do 2–3 px, przechodnia (0,4 × 2 m) do 2 × 9 px. Ludzie znikają z listy na 330 m, więc cień kończy się wcześniej. */
export const ZASIEG_STYKU = Object.freeze({ auto: 620, pieszy: 310, slup: 480, zanik: .6 });
/** 0 — bez cieni, dla narzędzi: porównanie obrazu na tej samej klatce. */
export const STYK = { moc: uniform(1) };
const RESZTA_SWIATLA = .2;   // światło jezdni w pełnym dniu poza samym Słońcem (niebo, odbicia), w tych samych jednostkach
/** Prostokąt nad jezdnią [m]: 4 cm, dalej tyle, ile gubi dokładność głębi i cięciwa jezdni na zawinięciu (na ekranie ok. 1 px). */
export const nadJezdnia = (odl) => odl.mul(.0007).add(.04);
/** Ile światła jezdni zabiera rzecz, która na niej stoi. `styk` — zasłonięte niebo, `cien` — rzut od Słońca, `slonce` — Słońce na
 *  jezdni, `wDomu` — cień domu. Rzut zabiera tylko część słoneczną, w cieniu domu prawie nic. Reszta światła (niebo, odbicia,
 *  latarnie) ciemnieje od styku. */
export function silaStyku({ styk, cien, slonce, wDomu }) {
  const wprost = slonce.mul(.88).mul(wDomu.mul(GI.reszta.oneMinus()).oneMinus()), udzial = wprost.div(wprost.add(RESZTA_SWIATLA)), s = styk.min(.97);
  return udzial.mul(cien.mul(GI.reszta.oneMinus()).oneMinus()).mul(s.mul(.6).oneMinus()).add(udzial.oneMinus().mul(s.oneMinus())).oneMinus();
}

// Bryły w metrach modelu, wiersz na rodzaj (krótsza tablica: tylko pojazdy). Dwa pudła dają cień pojazdu: dolne (pół długości,
// pół szerokości, wysokość) i górne (środek x, y, pół długości, pół szerokości) między wysokościami z `PIETRO`. Pieszy i słupy
// mają własne sylwetki, a górne pudło wyznacza im tylko wielkość prostokąta.
const DOLNA = [[2.94, 1.15, 1.12], [4.5, 1.15, 1.15], [5.56, 1.16, 1.2]];
const GORNA = [[-.3, 0, 1.75, .98], [-1.18, 0, 3.28, 1.1], [-.05, 0, 5.4, 1.1], [0, 0, .2, .2], [0, 0, .38, 4.4], [0, 7.9, .3, 8.45]];
const PIETRO = [[1.1, 1.98], [1.1, 2.7], [1.1, 3.08], [0, 1.8], [10.15, 10.5], [6.6, 7.45]];
const KOLA = [[-1.92, 1.92, .43], [-3.02, 3.11, .5], [-3.61, 3.37, .53]];   // osie (x, x) i promień
const STOPA = [[2.94, 1.15], [4.5, 1.15], [5.56, 1.16], [.2, .2], [.51, .51], [.54, .59]];   // pół rzutu przy samej jezdni
// Słupy rzucają cień swojego szkieletu: od (x, y, z) do (x, y, z), pół grubości. Liczby z `oprawy21.js: bryla` i `r01-auta.py: Sygnal`.
const PRETY_LATARNI = [[0, 0, 0, 0, 0, 9.4, .17], [0, 0, 8.4, 0, 1.83, 10.5, .19], [0, 0, 8.4, 0, -1.83, 10.5, .19], [0, 1.8, 10.4, 0, 4.4, 10.4, .32], [0, -1.8, 10.4, 0, -4.4, 10.4, .32]];
const PRETY_SYGNALU = [[0, 0, 0, 0, 0, 7.1, .27], [0, 0, 4.8, 0, 3.2, 7.1, .2], [0, -.4, 7.24, 0, 16.2, 7.24, .27], [0, 5.3, 6.35, 0, 7.55, 6.35, .34], [0, 13.1, 6.35, 0, 15.4, 6.35, .34]];
const wiersz = (tab, typ) => {
  const V = [null, float, vec2, vec3, vec4][tab[0].length];
  return tab.slice(1).reduce((w, t, k) => mix(w, V(...t), step(k + .5, typ)), V(...tab[0]));
};

function material(L, mapa) {
  const mat = new T.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  mat.name = 'Terra Nova / styk z jezdnią';
  const wspolne = swiatloRingu();
  const a = attribute('miejsceTN', 'vec4'), b = attribute('osTN', 'vec4'), c = attribute('pionTN', 'vec4');
  const punkt = varyingProperty('vec2', 'vStykPunkt');       // miejsce w ramie rzeczy [m]
  const rzut = varyingProperty('vec4', 'vStykRzut');         // xy — przesunięcie cienia na metr wysokości, z — Słońce na jezdni, w — zanik
  const miejsce = varyingProperty('vec4', 'vStykMiejsce'), os = varyingProperty('vec3', 'vStykOs');
  const dolna = varyingProperty('vec3', 'vStykDolna'), gorna = varyingProperty('vec4', 'vStykGorna');
  const pietro = varyingProperty('vec4', 'vStykPietro'), kola = varyingProperty('vec3', 'vStykKola');

  mat.positionNode = Fn(() => {
    const X = b.xyz, Z = c.xyz, Y = cross(Z, X), typ = a.w;
    const rel = zmienna(wzgledemOka(a.xyz)), odl = zmienna(length(rel), float(0));
    const pieszy = step(2.5, typ).mul(step(typ, 3.5)), slup = step(3.5, typ);
    const zasieg = mix(mix(float(ZASIEG_STYKU.auto), ZASIEG_STYKU.pieszy, pieszy), ZASIEG_STYKU.slup, slup);
    const widac = smoothstep(zasieg.mul(ZASIEG_STYKU.zanik), zasieg, odl).oneMinus();
    const wys = zmienna(dot(L, Z), float(0)), poziomo = zmienna(vec2(dot(L, X), dot(L, Y)), vec2(0));
    // Cień dłuższy niż trzy wysokości ginie w szumie ulicy, a prostokąt zasłaniałby pół skrzyżowania.
    const dl = zmienna(length(poziomo), float(0)), cot = min(dl.div(max(wys, .02)), 3);
    const slonce = zmienna(luminancjaWidocznosci(widocznoscMiasta(rel)).mul(smoothstep(.03, .2, wys)).mul(max(0, wys)), float(0));
    const d = zmienna(poziomo.div(max(dl, 1e-4)).mul(cot).negate().mul(step(.004, slonce)), vec2(0));
    const skala = c.w, D = zmienna(wiersz(DOLNA, typ).mul(skala)), G = zmienna(wiersz(GORNA, typ).mul(skala), vec4(0)), P = zmienna(wiersz(PIETRO, typ).mul(skala), vec2(0));
    // Halo styku sięga dalej przy pojeździe niż przy nogach. Rzut wierzchu bryły wyznacza resztę prostokąta.
    const S = zmienna(wiersz(STOPA, typ).mul(skala), vec2(0)), brzeg = mix(mix(float(1.9), .62, pieszy), .7, slup), g = positionGeometry.xy;
    const wierzch = d.mul(P.y), zapas = float(.35);
    const od = min(S.add(brzeg).negate(), G.xy.sub(G.zw).add(min(vec2(0), wierzch)).sub(zapas));
    const po = max(S.add(brzeg), G.xy.add(G.zw).add(max(vec2(0), wierzch)).add(zapas));
    const p = zmienna(mix(od, po, g.mul(.5).add(.5)).mul(step(1e-3, widac.mul(wspolne.gi))), vec2(0));
    punkt.assign(p); rzut.assign(vec4(d, slonce, widac));
    dolna.assign(D); gorna.assign(G); pietro.assign(vec4(P, S)); kola.assign(wiersz(KOLA, typ));
    const q = zmienna(X.mul(p.x).add(Y.mul(p.y)));
    miejsce.assign(miejscePlanu(rel.add(q))); os.assign(osiePlanu(Z, rel).es);
    return a.xyz.add(q).add(Z.mul(nadJezdnia(odl)));
  })();

  mat.colorNode = Fn(() => {
    const p = zmienna(punkt, vec2(0)), typ = a.w;
    const px = zmienna(dFdx(p), vec2(0)), py = zmienna(dFdy(p), vec2(0));
    /** Ślad piksela na jezdni wzdłuż kierunku `n`: krawędź nie może być ostrzejsza. */
    const slad = (n) => abs(dot(px, n)).add(abs(dot(py, n))).mul(.75);
    const pas = (dystans, miekko) => smoothstep(miekko.negate(), miekko, dystans).oneMinus();
    const sx = zmienna(slad(vec2(1, 0)), float(0)), sy = zmienna(slad(vec2(0, 1)), float(0));
    /** Rzut pudła: prostokąt (pół wymiarów `h`) przeciągnięty o `d`. Sześć krawędzi, narożniki łagodzi iloczyn. */
    const przeciagniety = (r, h, d, miekko) => {
      const dl = zmienna(length(d), float(0)), n = zmienna(mix(vec2(1, 0), d.div(max(dl, 1e-4)), step(1e-3, dl)), vec2(0)), w = vec2(n.y.negate(), n.x);
      const daleko = clamp(dot(r, n).div(max(dl, .3)), 0, 1).mul(miekko).add(.08);
      const mx = max(daleko, sx), my = max(daleko, sy), mw = max(daleko, slad(w)), polowa = h.x.mul(abs(n.y)).add(h.y.mul(abs(n.x)));
      return pas(max(r.x.sub(max(d.x, 0)), min(d.x, 0).sub(r.x)).sub(h.x), mx).mul(pas(max(r.y.sub(max(d.y, 0)), min(d.y, 0).sub(r.y)).sub(h.y), my))
        .mul(pas(abs(dot(r, w)).sub(polowa), mw)).mul(min(1, polowa.div(mw.mul(.8))));   // rzecz węższa od piksela blaknie
    };
    const d = zmienna(rzut.xy, vec2(0)), cien = float(0).toVar(), styk = float(0).toVar();
    If(typ.greaterThan(2.5).and(typ.lessThan(3.5)), () => {
      // PRZECHODZIEŃ. Punkt cienia odpowiada wysokości `z` na sylwetce, a szerokość bierze się z obrotu do Słońca.
      const r = zmienna(p.div(c.w), vec2(0)), dl = zmienna(length(d), float(0)), n = zmienna(d.div(max(dl, 1e-4)), vec2(0)), w = vec2(n.y.negate(), n.x);
      const z = zmienna(dot(r, n).div(max(dl, .05)), float(0)), v = zmienna(dot(r, w), float(0));
      const bok = (x, y) => length(vec2(n.y.mul(x), n.x.mul(y)));
      const miekko = zmienna(max(clamp(z, 0, 2).mul(.025).add(.04), slad(w).div(c.w)), float(0)), koniec = zmienna(max(slad(n).div(c.w).div(max(dl, .05)), .07), float(0));
      const czesc = (dol, gora, os, pol) => pas(abs(os).sub(pol), miekko).mul(min(1, pol.div(miekko.mul(.8))))
        .mul(pas(float(dol).sub(z), koniec)).mul(pas(z.sub(gora), koniec));
      const krokNogi = (s) => vec2(b.w.mul(s * .264), s * .114);
      const noga = (s) => czesc(-.05, .92, v.sub(dot(krokNogi(s).mul(vec2(z.div(.95).oneMinus(), 1)), w)), bok(.1, .085));
      const ramiona = smoothstep(.85, 1.3, z).mul(.1).add(.22).mul(smoothstep(1.32, 1.56, z).mul(.62).oneMinus());
      const glowa = pas(length(vec2(v.div(max(bok(.13, .12), 1e-3)), z.sub(1.62).div(.2))).sub(1), miekko.mul(6));
      cien.assign(max(max(noga(1), noga(-1)), max(czesc(.83, 1.52, v, bok(.15, ramiona)), glowa)).mul(smoothstep(.02, .12, dl)));
      const but = (s) => { const q = r.sub(krokNogi(s)).sub(vec2(.05, 0)).div(vec2(.3, .2)); return exp(dot(q, q).negate()); };
      styk.assign(max(but(1), but(-1)).mul(.9).oneMinus().mul(exp(dot(r, r).div(-.2)).mul(.42).oneMinus()).oneMinus());
    }).Else(() => {
      // Ściana wysokości H zasłania w odległości r od niej (1 − r / √(r² + H²)) / 2 nieba. Pod podwoziem zostaje szczelina.
      const auto = step(typ, 2.5), H = mix(float(.5), pietro.y.mul(.45), auto), R = mix(float(.05), .24, auto);
      const q = zmienna(abs(p).sub(pietro.zw).add(R), vec2(0)), od = zmienna(length(max(q, 0)).add(min(max(q.x, q.y), 0)).sub(R), float(0)), r = zmienna(max(od, 0), float(0));
      const obok = r.div(sqrt(r.mul(r).add(H.mul(H)))).oneMinus().mul(.56), pod = smoothstep(.02, -.42, od);
      const kolo = zmienna(vec2(min(abs(p.x.sub(kola.x)), abs(p.x.sub(kola.y))), abs(p.y).sub(1.02)).div(vec2(kola.z.mul(.95).add(.01), .33)), vec2(0));
      styk.assign(mix(obok, .94, pod).mul(smoothstep(mix(float(.2), .4, auto), mix(float(.7), 1.9, auto), r).oneMinus()));
      styk.assign(styk.oneMinus().mul(exp(dot(kolo, kolo).negate()).mul(.62).mul(auto).oneMinus()).oneMinus());
      If(typ.lessThan(2.5), () => {
        const spod = przeciagniety(p, dolna.xy, d.mul(dolna.z), float(.28));
        cien.assign(max(spod, przeciagniety(p.sub(gorna.xy).sub(d.mul(pietro.x)), gorna.zw, d.mul(pietro.y.sub(pietro.x)), float(.36))));
      }).Else(() => {
        const r = zmienna(p.div(c.w), vec2(0));
        const pret = ([ax, ay, az, bx, by, bz, pol]) => {
          const A = zmienna(d.mul(az).add(vec2(ax, ay)), vec2(0)), AB = zmienna(d.mul(bz).add(vec2(bx, by)).sub(A), vec2(0)), dl = zmienna(length(AB), float(0));
          const t = clamp(dot(r.sub(A), AB).div(max(dl.mul(dl), 1e-4)), 0, 1), w = mix(vec2(1, 0), vec2(AB.y.negate(), AB.x).div(max(dl, 1e-4)), step(1e-3, dl));
          const miekko = max(mix(float(az), bz, t).mul(.012).add(.05), slad(w).div(c.w));
          return pas(length(r.sub(A).sub(AB.mul(t))).sub(pol), miekko).mul(min(1, float(pol).div(miekko.mul(.8))));
        };
        const prety = (lista) => { for (const t of lista) cien.assign(max(cien, pret(t))); };
        If(typ.lessThan(4.5), () => { prety(PRETY_LATARNI); }).Else(() => { prety(PRETY_SYGNALU); });
      });
    });
    // Estakada kończy się barierą: cień nie może wisieć w powietrzu obok niej. Najwęższa ma 5 m od osi pasa.
    const naMoscie = smoothstep(2.5, 5, miejsce.z).mul(step(-.5, miejsce.w)), wPasie = smoothstep(4.8, 3.9, abs(p.y));
    cien.mulAssign(mix(float(1), wPasie, naMoscie.mul(step(typ, 2.5))));

    const uv = zmienna(uvPlanu(miejsce.xy), vec2(0)), es = zmienna(normalize(os)), Z = c.xyz, et = zmienna(cross(es, Z));
    // Tam, gdzie jezdnia nie czyta cienia domów z planu (dawne światło, brzegi dachu, kanał), nie czyta go też cień auta.
    const plan = wspolne.gi.mul(step(miejsce.w, -.5).mul(brzegDachu(uv.y.sub(.044).div(.47))).oneMinus()).mul(smoothstep(-60, -10, miejsce.y));
    // Udział Słońca waży też sam styk, więc cień domu liczy się w całym jego pasie, nie tylko pod rzutem.
    const wDomu = cienSlonca(mapa, uv, L, es, et.negate(), Z, miejsce.z, true, max(cien, styk).mul(rzut.z).mul(plan).greaterThan(.004), 0,
      { rel: pozycjaWzglOka(), n: Z, odl: length(pozycjaWzglOka()), przyGruncie: miejsce.z.lessThan(3), naDachu: miejsce.w.lessThan(-.5) });
    return vec4(vec3(0), silaStyku({ styk, cien, slonce: rzut.z, wDomu: wDomu.mul(plan) }).mul(rzut.w).mul(STYK.moc).mul(wspolne.gi));
  })();
  return mat;
}

/** Partia cieni styku. W klatce: `partia.n = 0` (z całą flotą), `auto` i `piesi` po ustawieniu ruchu, `slupy` z listy
 *  zatwierdzonej przebudowy, potem zwykłe `wyslij`. */
export function cienStyku21(L, mapa) {
  const partia = partia21('Styk', new T.PlaneGeometry(2, 2), material(L, mapa), 2600, OSIE_MIASTA, true);
  partia.mesh.renderOrder = -1.5;
  const d = partia.d, AUTO2 = ZASIEG_STYKU.auto ** 2, PIESZY2 = ZASIEG_STYKU.pieszy ** 2, SLUP2 = ZASIEG_STYKU.slup ** 2;
  // Słupy stoją, więc ich lista powstaje przy przebudowie miasta: dwa komplety jak ulice w `transport21.js`. Zapas to droga
  // oka: 183 m do startu przebudowy i do 250 m w jej trakcie, bo do końca obowiązuje poprzednia lista.
  const SLUPOW = 640, LISTA2 = (ZASIEG_STYKU.slup + 440) ** 2;
  let slupy = new Float32Array(12 * SLUPOW), slupyB = new Float32Array(12 * SLUPOW), ile = 0, ileB = 0;
  function przepisz(z, j, typ, w, h) {
    if (partia.n >= partia.ile) return;
    const k = 12 * partia.n++;
    d[k] = z[j]; d[k + 1] = z[j + 1]; d[k + 2] = z[j + 2]; d[k + 3] = typ;
    d[k + 4] = z[j + 4]; d[k + 5] = z[j + 5]; d[k + 6] = z[j + 6]; d[k + 7] = w;
    d[k + 8] = z[j + 8]; d[k + 9] = z[j + 9]; d[k + 10] = z[j + 10]; d[k + 11] = h;
  }
  return {
    partia,
    /** Pojazd z rekordu `z[j…]` partii „Auta”, `d2` — kwadrat odległości oka. */
    auto(z, j, typ, d2) { if (d2 < AUTO2) przepisz(z, j, typ, 0, 1); },
    /** Wszyscy przechodnie klatki: krok i wzrost z rekordu modelu, żeby cień stał pod butami. */
    piesi(ludzie, oko) {
      const z = ludzie.d;
      for (let j = 0, k = 12 * ludzie.n; j < k; j += 12) {
        const x = z[j] - oko.x, y = z[j + 1] - oko.y, h = z[j + 2] - oko.z;
        if (x * x + y * y + h * h < PIESZY2) przepisz(z, j, STYK_21.PIESZY, z[j + 7], .937 + .119 * z[j + 3]);
      }
    },
    slupy(oko) {
      for (let j = 0; j < 12 * ile; j += 12) {
        const x = slupy[j] - oko.x, y = slupy[j + 1] - oko.y, h = slupy[j + 2] - oko.z;
        if (x * x + y * y + h * h < SLUP2) przepisz(slupy, j, slupy[j + 3], 0, slupy[j + 11]);
      }
    },
    odnow() { ileB = 0; },
    /** Słup stawiany w przebudowie: `q` — punkt i osie, `skala` — wielkość modelu, `oko` — oko przebudowy. */
    postaw(q, typ, skala, oko) {
      if (ileB >= SLUPOW || (q.x - oko.x) ** 2 + (q.y - oko.y) ** 2 + (q.z - oko.z) ** 2 > LISTA2) return;
      const k = 12 * ileB++;
      slupyB[k] = q.x; slupyB[k + 1] = q.y; slupyB[k + 2] = q.z; slupyB[k + 3] = typ;
      slupyB[k + 4] = q.ax; slupyB[k + 5] = q.ay; slupyB[k + 6] = q.az;
      slupyB[k + 8] = q.nx; slupyB[k + 9] = q.ny; slupyB[k + 10] = q.nz; slupyB[k + 11] = skala;
    },
    zatwierdz() { const t = slupy; slupy = slupyB; slupyB = t; ile = ileB; },
    /** Początek ramy przeszedł o (dx, dy) w trakcie przebudowy: komplet czynny jedzie razem z nim. */
    przesun(dx, dy) { for (let j = 0; j < 12 * ile; j += 12) { slupy[j] += dx; slupy[j + 1] += dy; } }
  };
}
