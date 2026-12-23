// MAPA SŁOŃCA: gotowa widoczność tarczy Słońca dla nieruchomej zabudowy. Trójkąty rysują się od strony Słońca, kernel raz na teksel
// puszcza promienie do tarczy i zapisuje wynik z półcieniem, materiał robi jeden odczyt. Moduł nie zna ringu ani budynków: miasto
// podaje własny wierzchołek, listę na pasek i grunt (`ustawRzucajace`). Które paski policzyć: `src/game/slonce/oknaMapy.js`.
//
//   const M = mapaSlonca({ alfa });            // przed materiałami: tekstury i odczyt istnieją od razu
//   const { v, waga } = M.widocznosc({ rel, n, odl, przyGruncie });     // w materiale, we fragmencie albo w wierzchołku
//   M.ustawRzucajace({ wierzcholkow, punkt, wypisz, grunt }); await M.przygotuj(renderer); await M.zbierz(renderer);
//   Core3D.addFxStep(M.krok);  co klatkę M.ustawOko(x, y, z, L, { … })
//
// TEKSTURY (warstwa = poziom, piąta na wymianę epoki): powierzchnie — położenie wzdłuż promienia pierwszej i drugiej powierzchni od
// Słońca, po 16 bitów, modulo 4096 m, zero = nic; widocznosc — ułamek tarczy widoczny z pierwszej, z drugiej i z gruntu (r, g, b).
// Kanał a widoczności jest wolny: czeka na grunt drugiego arkusza (dach zawiniętego tarasu ringu).
//
// KAWAŁEK PASKA w klatce: kernel `grunt` (gdzie promień teksela trafia w ziemię) → dwa rysunki do celu 2–3 razy gęstszego (najbliższa
// Słońcu powierzchnia; następna zwrócona do Słońca) → `wstep` (9 promieni z trzech odbiorców, zgodne kończą sprawę) → `polcien`
// (24 promienie, tylko na liście niezgodnych) → `wypiek` (zapis do obu tekstur).
//
// AGENT: obie osie paska dają obraz tak samo zwrócony (kolumny rysują się odbite w pionie, `odbij`), więc strona trójkątów jest jedna.
// Druga strona to drugi pipeline, tworzony w klatce przy pierwszym locie w drugą stronę.
// AGENT: uniformy bez `Vector4`: w three r183 zmiana samej czwartej składowej nie dociera na kartę bez poprawki z Core3D (pułapka 47).
import * as T from 'three/webgpu';
import {
  Discard, Fn, If, Loop, atomicAdd, atomicLoad, atomicStore, clamp, cos, dot, float, floor, fract, instanceIndex, int, ivec2, max, min,
  mix, renderGroup, screenCoordinate, select, sin, smoothstep, sqrt, step, storage, storageTexture, texture, uint, uniform, uvec2,
  varyingProperty, vec2, vec3, vec4
} from 'three/tsl';
import { OKNA, PROMIENIE, krokiPromienia, mod, oknaMapy } from '../../game/slonce/oknaMapy.js';
import { compileAsyncNaCelu } from '../rozgrzewka.js';

const { BOK: N, PAS, MARGINES: M, ZAKRES_W: R, POZIOMY, WARSTW } = OKNA;
const WIERSZY = PAS + 2 * M;                  // teksle celu roboczego w poprzek paska
const NAPRZOD = 2;                            // tyle części listy zabudowy (komórek miasta) liczy klatka bez kawałka
/** Nastawy obrazu, sprawdzone wobec wzorca promieniowego (`.tmp/cienie-slonca`). Długości wzdłuż promienia. */
export const MAPA_SLONCA = Object.freeze({
  NAD: PROMIENIE.NAD,                         // ile razy cel roboczy jest gęstszy od mapy
  // W celu roboczym leży w + tyle [m], więc zero znaczy „nic”. Przy Słońcu 30° i oku 24 km nad miastem grunt na skraju okna 13,5 m
  // leży 73 km niżej wzdłuż promienia.
  DALEKO: 100000,
  PONAD: 950,                                 // [m] powierzchnia wyżej nad gruntem swojego promienia nie rzuca cienia
  DRUGA: 2.65,                                // [m] o tyle niżej leży druga powierzchnia
  ODSUN: 1.2, ODSUN_M: .05,                   // odczyt przed ścianą: teksele i metry
  TRAFIA: .7                                  // [m] odbiorca tyle pod powierzchnią to jeszcze ta powierzchnia; większa tolerancja tylko psuje dachy
});
const { NAD, DALEKO, PONAD, DRUGA, ODSUN, ODSUN_M, TRAFIA } = MAPA_SLONCA;

// Zmienna o stałym typie, przypisana w miejscu (pułapki 29 i 40 reguły `webgpu-tsl`).
const zm = (w, v = float(0).toVar()) => { v.assign(w); return v; };
const petla = (nazwa, ile, f) => Loop({ start: int(0), end: int(ile), type: 'int', condition: '<', name: nazwa }, (o) => f(o[nazwa]));
const reszta = (x) => int(x).bitAnd(int(N - 1));
const zBajtow = (v) => v.x.mul(65280).add(v.y.mul(255));                       // dwa bajty tekstury → 0…65535
const zapisz16 = (w) => {                                                       // w [m] → dwa bajty, 1…65535
  const q = zm(floor(fract(w.div(R)).mul(65535)).min(65534).add(1)), h = zm(floor(q.div(256)));
  return vec2(h, q.sub(h.mul(256))).div(255);
};

/** Grunt płaski (`z` — uniform wysokości ziemi względem oka): położenie wzdłuż promienia, w którym trafia w ziemię promień punktu `p0`. */
export const gruntPlaski = (z) => (p0, L) => z.sub(p0.z).div(L.z);

function tekstury(nazwa) {
  const t = (co, filtr) => {
    const x = new T.StorageArrayTexture(N, N, WARSTW);
    x.name = `${nazwa} / ${co}`; x.generateMipmaps = false; x.minFilter = x.magFilter = filtr; x.wrapS = x.wrapT = T.RepeatWrapping;
    return x;
  };
  return { powierzchnie: t('powierzchnie od Słońca', T.NearestFilter), widocznosc: t('widoczność Słońca', T.LinearFilter) };
}
const celRoboczy = (s, nazwa) => {
  const c = new T.RenderTarget((N + 2 * M) * s, WIERSZY * s, { type: T.FloatType, format: T.RedFormat, depthBuffer: true, generateMipmaps: false, minFilter: T.NearestFilter, magFilter: T.NearestFilter });
  c.texture.name = nazwa;
  return c;
};

// ── ODCZYT W MATERIALE ───────────────────────────────────────────────────────────────────────────────────────────────
// Dane poziomu w uniformach grupy klatki. Bufor storage z tymi samymi liczbami kosztował półtora raza więcej (.021 zamiast .014 ms na
// pełny ekran 2560 × 1440), a `uniformArray` three r183 wysyła przy KAŻDYM rysunku siatki.
function uniformyPoziomow() {
  const u = (w, nazwa, l) => uniform(w).setName(`mapaSlonca${nazwa}${l}`).setGroup(renderGroup);
  return POZIOMY.map((_, l) => ({
    U: u(new T.Vector3(), 'U', l), V: u(new T.Vector3(), 'V', l), L: u(new T.Vector3(), 'L', l),
    oko: u(new T.Vector3(), 'Oko', l),        // oko w osiach poziomu: u, v modulo bok okna, w modulo zakres [m]
    zU: u(new T.Vector2(), 'ZakresU', l), zV: u(new T.Vector2(), 'ZakresV', l),
    stan: u(new T.Vector3(0, 0, 1), 'Stan', l)   // moc, warstwa, 1 / szerokość przejścia
  }));
}

function odczyt(X, poziomy, piksel) {
  const tP = texture(X.powierzchnie, vec2(0)), tW = texture(X.widocznosc, vec2(0));
  const probka = (a, warstwa) => tW.sample(a.div(N)).depth(warstwa).level(0);
  function naScianie(rel, n, P, e, warstwa, cel) {
    const Q = zm(rel.add(n.mul(e * ODSUN + ODSUN_M)), vec3(0).toVar());
    const a = zm(vec2(dot(Q, P.U), dot(Q, P.V)).add(P.oko.xy).div(e), vec2(0).toVar()), s = zm(probka(a, warstwa).xyz, vec3(0).toVar());
    cel.assign(s.x);
    // Trzy powierzchnie widzą Słońce tak samo: wszystko jedno, na której leży piksel. Inaczej wybór powierzchni po położeniu w tekselu
    // piksela. Wybór osobno w czterech sąsiednich tekselach kosztował osiem odczytów, a błąd wobec wzorca był ten sam (13,4%).
    If(max(s.x, max(s.y, s.z)).sub(min(s.x, min(s.y, s.z))).greaterThan(.004), () => {
      const w = zm(fract(dot(Q, P.L).add(P.oko.z).div(R)).mul(65535).add(.5));
      // Różnica położeń z zawinięciem: powierzchnia i odbiorca leżą na jednym promieniu w obrębie kilometra. Kod ma 65535 wartości.
      const lezy = (kod) => { const d = kod.sub(w).add(32767.5); return step(d.sub(floor(d.div(65535)).mul(65535)).sub(32767.5), float(TRAFIA * 65535 / R)).mul(step(.5, kod)); };
      const p = zm(tP.load(ivec2(reszta(floor(a.x)), reszta(floor(a.y)))).depth(warstwa), vec4(0).toVar());
      cel.assign(mix(mix(s.z, s.y, lezy(zBajtow(p.zw))), s.x, lezy(zBajtow(p.xy))));
    });
  }
  /**
   * rel — punkt względem oka w osiach sceny, n — normalna (jednostkowa), odl — odległość od oka, przyGruncie — bool albo węzeł bool:
   * grunt, jezdnia i rzeczy do kilku metrów nad nią (jedna próbka). Wynik: v — widoczność tarczy 0…1, waga — na ile mapa zna to
   * miejsce (0: poza zasięgiem, bierz dawny cień). Poziomy od najgęstszego, którego teksel nie jest mniejszy od piksela (mniejszy
   * migotałby), aż wagi położenia w oknach dojdą do 1: zwykle jeden odczyt, w pasie przejścia dwa.
   */
  return function widocznosc({ rel, n, odl, przyGruncie = false }) {
    const v = float(0).toVar(), waga = float(0).toVar(), px = zm(odl.mul(piksel).mul(.7));
    v.assign(0); waga.assign(0);
    poziomy.forEach((P, l) => {
      const e = POZIOMY[l], ostatni = l === POZIOMY.length - 1, czyta = P.stan.x.greaterThan(.001).and(waga.lessThan(.997));
      If(ostatni ? czyta : czyta.and(px.lessThan(e)), () => {
        const d = zm(vec2(dot(rel, P.U), dot(rel, P.V)), vec2(0).toVar()), brzeg = min(min(d.x.sub(P.zU.x), P.zU.y.sub(d.x)), min(d.y.sub(P.zV.x), P.zV.y.sub(d.y)));
        const w = zm(smoothstep(0, 1, brzeg.mul(P.stan.z)).mul(P.stan.x).mul(waga.oneMinus()));
        if (!ostatni) w.mulAssign(smoothstep(.85 * e, e, px).oneMinus());
        If(w.greaterThan(.002), () => {
          const s = zm(float(0)), warstwa = zm(int(P.stan.y), int(0).toVar()), naGruncie = () => { s.assign(probka(d.add(P.oko.xy).div(e), warstwa).z); }, sciana = () => naScianie(rel, n, P, e, warstwa, s);
          if (przyGruncie === true) naGruncie();
          else if (przyGruncie === false) sciana();
          else If(przyGruncie, naGruncie).Else(sciana);
          v.addAssign(s.mul(w)); waga.addAssign(w);
        });
      });
    });
    v.divAssign(max(waga, 1e-4));
    return { v, waga };
  };
}

// ── KERNELE ──────────────────────────────────────────────────────────────────────────────────────────────────────────
function uniformyKawalka() {
  const wektor = () => uniform(new T.Vector3());
  return {
    U: wektor(), V: wektor(), L: wektor(), e: uniform(1), start: uniform(new T.Vector2()),   // osie poziomu, teksel, (u, v) pierwszego teksela względem oka
    osA: uniform(new T.Vector2(1, 0)), osB: uniform(new T.Vector2(0, 1)), odbij: uniform(0, 'int'),   // wzdłuż i w poprzek paska w (u, v); obraz odbity w pionie
    rogA: uniform(0, 'int'), rogB: uniform(0, 'int'), zamien: uniform(0, 'int'), warstwa: uniform(0, 'int'),
    dMax: uniform(1000), wOko: uniform(0),
    // Przejście z osi tego poziomu (metry od oka) do teksli rzadszego: wiersze x, y [teksle na metr], z [m], oko, warstwa.
    rzadszy: POZIOMY.map(() => ({ x: wektor(), y: wektor(), z: wektor(), oko: wektor(), warstwa: uniform(0, 'int') }))
  };
}

function bufory() {
  const b = (n, typ, Tab, nazwa) => storage(new T.StorageBufferAttribute(new Tab(n), 1), typ, n).setName('mapaSlonca' + nazwa), n = 3 * N * PAS;
  const args = new T.IndirectStorageBufferAttribute(new Uint32Array(4), 1);
  return {
    grunt: b((N + 2 * M) * WIERSZY, 'float', Float32Array, 'Grunt'), wartosci: b(n, 'float', Float32Array, 'Wartosci'), lista: b(n, 'uint', Uint32Array, 'Lista'),
    licznik: b(1, 'uint', Uint32Array, 'Licznik').toAtomic(), ile: b(1, 'uint', Uint32Array, 'Ile'), args, rozkaz: storage(args, 'uint', 4).setName('mapaSloncaRozkaz')
  };
}

function budujKernele({ alfa, S, D, X, cele, grunt }) {
  const K = PROMIENIE;
  // Punkt teksela (i wzdłuż, j w poprzek paska) na płaszczyźnie mapy, względem oka.
  const naMapie = (i, j) => S.start.add(S.osA.mul(float(i).mul(S.e))).add(S.osB.mul(float(j).mul(S.e)));
  const kGrunt = Fn(() => {
    const i = int(instanceIndex).div(int(WIERSZY)).sub(M).toVar(), j = int(instanceIndex).mod(int(WIERSZY)).sub(M).toVar(), uv = zm(naMapie(i, j), vec2(0).toVar());
    D.grunt.element(instanceIndex).assign(grunt(zm(S.U.mul(uv.x).add(S.V.mul(uv.y)), vec3(0).toVar()), S.L));
  })().compute(0, [64]).setName('mapaSloncaGrunt');
  const kPolicz = Fn(() => {
    const n = atomicLoad(D.licznik.element(uint(0))).toVar();
    atomicStore(D.licznik.element(uint(0)), uint(0));
    D.rozkaz.element(uint(0)).assign(n.add(uint(63)).div(uint(64))); D.rozkaz.element(uint(1)).assign(uint(1)); D.rozkaz.element(uint(2)).assign(uint(1));
    D.ile.element(uint(0)).assign(n);
  })().compute(1, [1]).setName('mapaSloncaPolicz');

  const poziomy = POZIOMY.map((e, l) => {
    const s = NAD[l], wys = WIERSZY * s, C = cele[s], W1 = texture(C[0].texture, vec2(0)), W2 = texture(C[1].texture, vec2(0)), tP = texture(X.powierzchnie, vec2(0));
    const kroki = krokiPromienia(l, alfa), dalsze = [...new Set(kroki.map((k) => k.p))].filter((p) => p !== l);
    const piksel = (x, y) => ivec2(x, select(S.odbij.equal(int(1)), int(wys - 1).sub(y), y));

    /** Odbiorca: w — położenie wzdłuż promienia [m od oka], gr — 1 grunt; miejsca w rzadszych poziomach liczą się raz na odbiorcę. */
    function odbiorca(nr, w, gr) {
      const i = int(nr).div(int(PAS)), j = int(nr).mod(int(PAS)), uv = zm(naMapie(i, j), vec2(0).toVar()), r = zm(vec3(uv, w), vec3(0).toVar());
      const skad = dalsze.map((p) => { const P = S.rzadszy[p]; return [p, zm(vec3(dot(P.x, r), dot(P.y, r), dot(P.z, r)).add(P.oko), vec3(0).toVar())]; });
      return { w, gr, c: zm(vec2(float(i), float(j)).add(M + .5).mul(s), vec2(0).toVar()), skad: new Map(skad) };
    }
    /** Jeden promień do punktu tarczy `n` (spirala złotego kąta): 0 — zasłonięty, 1 — wolny. `miekko` — dalekie kroki ważone czterema
     *  tekselami. Zestaw promieni jest ten sam w każdym tekselu i w obu osiach paska, więc wynik nie zależy od drogi oka. */
    function promien(n, o, miekko) {
      const ro = sqrt(n.add(.5).div(K.ILE)), fi = zm(n.mul(2.399963)), kier = zm(vec2(cos(fi), sin(fi)).mul(ro), vec2(0).toVar());
      const los = zm(vec2(fract(n.mul(.754877666).add(.5)), fract(n.mul(.569840291).add(.5))).sub(.5), vec2(0).toVar()), wolny = zm(float(1));
      const wPasku = (v) => vec2(dot(v, S.osA), dot(v, S.osB)), dPaska = zm(wPasku(kier), vec2(0).toVar()), losPaska = zm(wPasku(los).mul(s), vec2(0).toVar());
      const dir = zm(vec3(kier.mul(alfa), 1), vec3(0).toVar());
      const nachylenie = new Map(dalsze.map((p) => { const P = S.rzadszy[p]; return [p, zm(vec3(dot(P.x, dir), dot(P.y, dir), dot(P.z, dir)), vec3(0).toVar())]; }));
      for (const { d, tau, p, nad: nadBryla, dalej } of kroki) If(wolny.greaterThan(.01).and(S.dMax.greaterThan(d)), () => {
        const bryla = o.gr.oneMinus(), nad = bryla.mul(nadBryla), ile = dalej > 0 ? bryla.mul(dalej).add(tau) : float(tau);
        if (p === l) {
          const x = o.c.add(losPaska).add(dPaska.mul(alfa * d * s / e)), od = zm(o.w.add(d + DALEKO).add(nad));
          const q = zm(piksel(int(clamp(floor(x.x), 0, (N + 2 * M) * s - 1)), int(clamp(floor(x.y), 0, wys - 1))), ivec2(0).toVar());
          const zaslania = (z) => step(od, z).mul(step(z, od.add(ile)));   // zero w celu (brak powierzchni) leży zawsze poniżej `od`
          wolny.mulAssign(max(zaslania(W1.load(q).x), zaslania(W2.load(q).x)).oneMinus());
          return;
        }
        const m = zm(o.skad.get(p).add(nachylenie.get(p).mul(d)), vec3(0).toVar()), od = zm(m.z.add(nad));
        const zaslania = (kod) => step(fract(kod.sub(.5).mul(1 / 65535).sub(od.div(R))).mul(R), ile).mul(step(.5, kod));
        const teksel = (x, y) => { const v = zm(tP.load(ivec2(reszta(x), reszta(y))).depth(S.rzadszy[p].warstwa), vec4(0).toVar()); return max(zaslania(zBajtow(v.xy)), zaslania(zBajtow(v.zw))); };
        if (!miekko) { const i = zm(floor(m.xy.add(los)), vec2(0).toVar()); wolny.assign(min(wolny, teksel(i.x, i.y).oneMinus())); return; }
        const q = zm(m.xy.sub(.5), vec2(0).toVar()), i = zm(floor(q), vec2(0).toVar()), f = zm(q.sub(i), vec2(0).toVar());
        wolny.assign(min(wolny, mix(mix(teksel(i.x, i.y), teksel(i.x.add(1), i.y), f.x), mix(teksel(i.x, i.y.add(1)), teksel(i.x.add(1), i.y.add(1)), f.x), f.y).oneMinus()));
      });
      return wolny;
    }
    /** Trzech odbiorców teksela: pierwsza powierzchnia, druga, grunt. Bez powierzchni `jest` = 0. */
    const powierzchnie = (nr) => {
      const i = int(nr).div(int(PAS)), j = int(nr).mod(int(PAS)), q = zm(piksel(i.add(M).mul(s).add(s >> 1), j.add(M).mul(s).add(s >> 1)), ivec2(0).toVar());
      return { z1: zm(W1.load(q).x), z2: zm(W2.load(q).x), g: D.grunt.element(uint(i.add(M).mul(WIERSZY).add(j.add(M)))) };
    };
    // Grunt poniżej zakresu znaczy, że promień teksela w ziemię nie trafia. Taki odbiorca nie puszcza promieni: jego miejsce w rzadszym
    // poziomie leżałoby daleko poza policzonym oknem.
    const wybierz = (odb, P) => {
      const gr = zm(select(odb.equal(int(2)), float(1), float(0))), z = zm(select(odb.equal(int(0)), P.z1, P.z2));
      return { gr, jest: mix(step(.5, z), step(-DALEKO, P.g), gr), w: zm(select(odb.equal(int(2)), P.g, z.sub(DALEKO))) };
    };

    const wstep = Fn(() => {
      const nr = instanceIndex.toVar(), P = powierzchnie(nr);
      petla('odb', 3, (odb) => {
        const { gr, jest, w } = wybierz(odb, P), suma = float(0).toVar(), gdzie = nr.mul(uint(3)).add(uint(odb)).toVar();
        suma.assign(-K.WSTEP);
        If(jest.greaterThan(.5), () => {
          const o = odbiorca(nr, w, gr);
          suma.assign(0);
          // brzeg tarczy (ostatnie punkty spirali) i jej środek
          petla('kt', K.WSTEP, (kt) => { suma.addAssign(promien(zm(select(kt.equal(int(K.WSTEP - 1)), float(0), float(K.ILE - 1).sub(float(kt)))), o, false)); });
        });
        D.wartosci.element(gdzie).assign(suma.div(K.WSTEP));
        If(suma.greaterThan(.02).and(suma.lessThan(K.WSTEP - .02)), () => { D.lista.element(atomicAdd(D.licznik.element(uint(0)), uint(1))).assign(gdzie); });
      });
    })().compute(0, [64]).setName('mapaSloncaWstep' + l);

    const polcien = Fn(() => {
      If(instanceIndex.lessThan(D.ile.element(uint(0))), () => {
        const gdzie = D.lista.element(instanceIndex).toVar(), nr = gdzie.div(uint(3)).toVar(), { gr, w } = wybierz(int(gdzie.mod(uint(3))).toVar(), powierzchnie(nr));
        const o = odbiorca(nr, w, gr), suma = zm(float(0));
        petla('kt', K.ILE, (kt) => { suma.addAssign(promien(zm(float(kt)), o, true)); });
        D.wartosci.element(gdzie).assign(suma.div(K.ILE));
      });
    })().compute(1, [64]).setName('mapaSloncaPolcien' + l);

    const wypiek = Fn(() => {
      const nr = instanceIndex.toVar(), P = powierzchnie(nr), v = (k) => zm(D.wartosci.element(nr.mul(uint(3)).add(uint(k)))), [a, b, ziemia] = [v(0), v(1), v(2)], g = zm(select(ziemia.lessThan(0), float(1), ziemia));   // −1: bez odbiorcy
      const x = reszta(S.rogA.add(int(nr).div(int(PAS)))).toVar(), y = reszta(S.rogB.add(int(nr).mod(int(PAS)))).toVar(), zamien = S.zamien.equal(int(1));
      const cel = uvec2(uint(select(zamien, y, x)), uint(select(zamien, x, y))).toVar();
      const kod = (z) => zapisz16(z.sub(DALEKO).add(S.wOko)).mul(step(.5, z));
      storageTexture(X.powierzchnie, cel, vec4(kod(P.z1), kod(P.z2))).depth(S.warstwa).toStack();
      storageTexture(X.widocznosc, cel, vec4(select(a.lessThan(0), g, a), select(b.lessThan(0), g, b), g, 1)).depth(S.warstwa).toStack();
    })().compute(0, [64]).setName('mapaSloncaWypiek' + l);
    polcien.count = D.args;
    return { wstep, polcien, wypiek, kroki, rozkazy: [wstep, kPolicz, polcien, wypiek] };
  });
  return { grunt: kGrunt, policz: kPolicz, poziomy };
}

// ── RYSUNEK OD STRONY SŁOŃCA ─────────────────────────────────────────────────────────────────────────────────────────
function budujRysunki({ rzucajace, D, cele }) {
  const P = { A: uniform(new T.Vector3()), B: uniform(new T.Vector3()), L: uniform(new T.Vector3()), rog: uniform(new T.Vector2()), skala: uniform(new T.Vector2()), odbij: uniform(1) };
  const g = new T.InstancedBufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(new Float32Array(3 * rzucajace.wierzcholkow), 3));
  g.instanceCount = 0; g.boundingSphere = new T.Sphere(new T.Vector3(), 1e9);
  const w = varyingProperty('float', 'vMapaSloncaW');
  const wierzcholek = Fn(() => {
    const p = zm(rzucajace.punkt(), vec3(0).toVar()), m = zm(vec2(dot(p, P.A), dot(p, P.B)).sub(P.rog).mul(P.skala), vec2(0).toVar());
    w.assign(dot(p, P.L));
    return vec4(m.x.mul(2).sub(1), m.y.mul(-2).add(1).mul(P.odbij), float(.5).sub(w.div(2 * DALEKO)), 1);
  })();
  const kamera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const scena = (strona, fragment, nazwa) => {
    const m = new T.MeshBasicNodeMaterial({ side: strona });
    m.name = 'Mapa Słońca / ' + nazwa; m.fog = false; m.toneMapped = false; m.vertexNode = wierzcholek; m.fragmentNode = fragment;
    const s = new T.Mesh(g, m), S = new T.Scene();
    s.name = m.name; s.frustumCulled = false; s.matrixAutoUpdate = false; S.matrixWorldAutoUpdate = false; S.add(s);
    return S;
  };
  const sceny = Object.fromEntries(Object.entries(cele).map(([s, C]) => {
    const x = int(screenCoordinate.x), y = int(screenCoordinate.y), kolumna = x.div(int(+s)), wiersz = select(P.odbij.lessThan(0), int(WIERSZY * s - 1).sub(y), y).div(int(+s));
    const nadGruntem = w.sub(D.grunt.element(uint(kolumna.mul(WIERSZY).add(wiersz))));
    const pierwsza = Fn(() => { Discard(nadGruntem.greaterThan(PONAD)); return vec4(w.add(DALEKO), 0, 0, 1); })();
    const druga = Fn(() => {
      const z = texture(C[0].texture, vec2(0)).load(ivec2(x, y)).x;
      Discard(w.add(DALEKO + DRUGA).greaterThan(z).or(nadGruntem.greaterThan(PONAD)));
      return vec4(w.add(DALEKO), 0, 0, 1);
    })();
    return [s, [scena(T.DoubleSide, pierwsza, 'pierwsza powierzchnia ×' + s), scena(T.FrontSide, druga, 'druga powierzchnia ×' + s)]];
  }));
  return { P, geometria: g, kamera, sceny };
}

/** Oś `i` układu `G` zapisana w osiach układu `O` (po trzy wektory), razy `m`. */
function wierszPrzejscia(cel, O, G, i, m) {
  const a = G[i], b = G[i + 1], c = G[i + 2];
  cel.value.set((O[0] * a + O[1] * b + O[2] * c) * m, (O[3] * a + O[4] * b + O[5] * c) * m, (O[6] * a + O[7] * b + O[8] * c) * m);
}

/** `alfa` — promień kątowy Słońca [rad]; kroki promieni w kernelach zależą od niego, więc inny promień to nowa mapa. */
export function mapaSlonca({ alfa, nazwa = 'Mapa Słońca', nastawy = OKNA }) {
  const X = tekstury(nazwa), poziomy = uniformyPoziomow(), piksel = uniform(6.5e-4).setName('mapaSloncaPiksel').setGroup(renderGroup);
  const okna = oknaMapy({ alfa, nastawy }), S = uniformyKawalka(), czyszczenie = new T.Color();
  let D = null, cele = null, kernele = null, rysunki = null, rzucajace = null, gotowa = false;
  let wolno = true;
  const gotowyPasek = new Float64Array(2).fill(NaN);   // na oś: pasek, którego budynki są już policzone
  const oko = { jest: false, x: 0, y: 0, z: 0 }, slonce = { x: 0, y: 0, z: 1 }, warunki = { wolno: true, wysokosc: 0, x: 0, y: 0, z: 0, naraz: false };
  const licz = { kawalki: 0, teksele: 0, trojkaty: 0, js: 0, lista: 0 };
  // Kawałek dla listy rzucających: osie obrazu, prostokąt w metrach względem oka, kierunek, poziom, zapas na szukanie najwyższych brył.
  const wycinek = { A: new Float64Array(3), B: new Float64Array(3), L: new Float64Array(3), a0: 0, a1: 0, b0: 0, b1: 0, poziom: 0, zapas: alfa * PROMIENIE.ZASIEG, x: 0, y: 0, z: 0 };

  /** `r` — { wierzcholkow, punkt(): TSL punkt egzemplarza względem oka w osiach sceny, wypisz(wycinek) → liczba egzemplarzy (ustawia
   *  `najdalej` — droga wzdłuż promienia od ziemi do najwyższego dachu w okolicy [m]), grunt(p0, L): TSL, opcjonalnie
   *  naprzod(wycinek, ile) — część pracy `wypisz` dla kawałka, który dopiero przyjdzie }. */
  function ustawRzucajace(r) {
    rzucajace = r;
    D = bufory();
    cele = Object.fromEntries([...new Set(NAD)].map((s) => [s, [celRoboczy(s, `${nazwa} / cel ${s} A`), celRoboczy(s, `${nazwa} / cel ${s} B`)]]));
    kernele = budujKernele({ alfa, S, D, X, cele, grunt: r.grunt });
    rysunki = budujRysunki({ rzucajace: r, D, cele });
  }

  function rysuj(renderer, z) {
    const s = NAD[z.poziom], C = cele[s], [pierwsza, druga] = rysunki.sceny[s], cel = renderer.getRenderTarget(), auto = renderer.autoClear, alfaTla = renderer.getClearAlpha();
    renderer.getClearColor(czyszczenie);
    try {
      renderer.autoClear = true; renderer.setClearColor(0x000000, 0);
      for (let k = 0; k < 2; k++) {
        C[k].viewport.set(0, 0, (z.dl + 2 * M) * s, WIERSZY * s);
        renderer.setRenderTarget(C[k]); renderer.render(k ? druga : pierwsza, rysunki.kamera);
      }
    } finally { renderer.setRenderTarget(cel); renderer.autoClear = auto; renderer.setClearColor(czyszczenie, alfaTla); }
  }

  function ustawWycinek(z) {
    const o = z.okno, e = POZIOMY[z.poziom], O = o.osie, u = z.os ? 0 : 3, v = z.os ? 3 : 0, W = wycinek;
    for (let k = 0; k < 3; k++) { W.A[k] = O[u + k]; W.B[k] = O[v + k]; W.L[k] = O[6 + k]; }
    W.a0 = (z.a - M) * e - (z.os ? o.u : o.v); W.a1 = W.a0 + (z.dl + 2 * M) * e; W.b0 = (z.b - M) * e - (z.os ? o.v : o.u); W.b1 = W.b0 + WIERSZY * e; W.poziom = z.poziom;
  }

  /** Klatka bez kawałka: kilka budynków do paska, który dopiero przyjdzie. Bez tego dolicza je naraz klatka z paskiem. */
  function przygotujNastepny() {
    if (!rzucajace.naprzod) return;
    for (let os = 0; os < 2; os++) {
      const z = okna.nastepny(os);
      if (z === null || gotowyPasek[os] === z.b) continue;
      ustawWycinek(z);
      if (rzucajace.naprzod(wycinek, NAPRZOD) < NAPRZOD) gotowyPasek[os] = z.b;
      return;
    }
  }

  /** Jeden kawałek paska: lista rzucających, grunt, dwa rysunki, kernele. */
  function policz(renderer, z) {
    const t0 = performance.now(), o = z.okno, e = POZIOMY[z.poziom], O = o.osie, okoA = z.os ? o.u : o.v, okoB = z.os ? o.v : o.u, W = wycinek, P = rysunki.P;
    ustawWycinek(z);
    const n = rzucajace.wypisz(W);
    licz.lista += performance.now() - t0; licz.trojkaty += n * rzucajace.wierzcholkow / 3;
    rysunki.geometria.instanceCount = n;
    P.A.value.fromArray(W.A); P.B.value.fromArray(W.B); P.L.value.fromArray(W.L);
    P.rog.value.set(W.a0, W.b0); P.skala.value.set(1 / (W.a1 - W.a0), 1 / (W.b1 - W.b0)); P.odbij.value = z.os ? 1 : -1;

    S.U.value.fromArray(O, 0); S.V.value.fromArray(O, 3); S.L.value.fromArray(O, 6); S.e.value = e;
    const a = (z.a + .5) * e - okoA, b = (z.b + .5) * e - okoB;
    S.start.value.set(z.os ? a : b, z.os ? b : a); S.osA.value.set(z.os ? 1 : 0, z.os ? 0 : 1); S.osB.value.set(z.os ? 0 : 1, z.os ? 1 : 0);
    S.odbij.value = z.os ? 0 : 1; S.zamien.value = z.os ? 0 : 1; S.rogA.value = mod(z.a, N); S.rogB.value = mod(z.b, N); S.warstwa.value = z.warstwa;
    S.dMax.value = Math.min(PONAD, rzucajace.najdalej); S.wOko.value = mod(o.w, R);
    for (let p = z.poziom + 1; p < POZIOMY.length; p++) {
      const q = okna.stan[p].okno;
      if (!q) continue;
      const G = q.osie, f = POZIOMY[p], r = S.rzadszy[p];
      wierszPrzejscia(r.x, O, G, 0, 1 / f); wierszPrzejscia(r.y, O, G, 3, 1 / f); wierszPrzejscia(r.z, O, G, 6, 1);
      r.oko.value.set(mod(q.u, N * f) / f, mod(q.v, N * f) / f, mod(q.w, R)); r.warstwa.value = q.warstwa;
    }
    const K = kernele.poziomy[z.poziom];
    kernele.grunt.count = Math.ceil((z.dl + 2 * M) * WIERSZY / 64) * 64; K.wstep.count = K.wypiek.count = z.dl * PAS;
    renderer.compute(kernele.grunt);
    rysuj(renderer, z);
    renderer.compute(K.rozkazy);
    licz.kawalki++; licz.teksele += z.dl * PAS; licz.js += performance.now() - t0;
  }

  /** Stan okien do uniformów, które czytają materiały. Raz na klatkę, po kawałku mapy. */
  function podajUniformy() {
    for (const s of okna.stan) {
      const P = poziomy[s.nr], o = s.okno, bok = N * s.e, z = s.zakres;
      P.stan.value.set(o ? s.moc : 0, o ? o.warstwa : 0, 1 / s.przejscie);
      if (!o) continue;
      P.U.value.fromArray(o.osie, 0); P.V.value.fromArray(o.osie, 3); P.L.value.fromArray(o.osie, 6);
      P.oko.value.set(mod(o.u, bok), mod(o.v, bok), mod(o.w, R)); P.zU.value.set(z[0], z[1]); P.zV.value.set(z[2], z[3]);
    }
  }
  /** Moc wszystkich poziomów na zero: materiały wracają do dawnego cienia. */
  const zgas = () => { for (const P of poziomy) P.stan.value.x = 0; };

  /** Oko tej klatki względem punktu stałego w zabudowie [m, double] i kierunek do Słońca. `w` — { wolno (czy klatka ma miejsce na
   *  kawałek; bool albo funkcja pytana dopiero w kroku), wysokosc, x, y, z (miejsce, na które patrzy kamera, względem oka), piksel
   *  (kąt piksela) }. Bez argumentów: miasta nie widać, mapa stoi. */
  function ustawOko(x, y, z, L, w) {
    oko.jest = L !== undefined;
    if (!oko.jest) return;
    oko.x = x; oko.y = y; oko.z = z; slonce.x = L.x; slonce.y = L.y; slonce.z = L.z;
    wolno = w?.wolno ?? true; warunki.wysokosc = w?.wysokosc ?? 0; warunki.x = w?.x ?? 0; warunki.y = w?.y ?? 0; warunki.z = w?.z ?? 0;
    if (w?.piksel > 0) piksel.value = w.piksel;
  }
  const nastepne = (dt) => okna.krok(oko, slonce, dt, warunki);
  const okoRzucajacych = () => { wycinek.x = oko.x; wycinek.y = oko.y; wycinek.z = oko.z; };
  /** Kawałek, który się nie policzył, harmonogram ma już za zrobiony: po wyjątku cała mapa schodzi do dawnego cienia. */
  const przepadlo = () => { okna.reset(); zgas(); };

  const krok = {
    name: 'mapa Słońca',
    update({ renderer, dt }) {
      if (!gotowa || !krok.czynny || !oko.jest) { zgas(); return; }
      warunki.wolno = typeof wolno === 'function' ? wolno() : wolno;
      const z = nastepne(dt);
      // Wyjątek wychodzi raz: następne klatki idą już z dawnym cieniem, zamiast rzucać w kółko.
      okoRzucajacych();
      if (!z) przygotujNastepny();
      else try { policz(renderer, z); } catch (e) { gotowa = false; przepadlo(); throw e; }
      podajUniformy();
    },
    /** Fałsz zatrzymuje pracę i oddaje materiały dawnemu cieniowi. */
    czynny: true
  };

  /** Wszystkie pipeline'y pod kurtyną: kernele pustym rozkazem, cztery rysunki przez kompilację w tle. */
  async function przygotuj(renderer) {
    for (const k of [kernele.grunt, ...kernele.poziomy.flatMap((q) => q.rozkazy)]) renderer.compute(k, [0, 1, 1]);
    if (renderer.info.calls === 0) renderer.info.calls = 1;   // pułapka 45
    const cel = renderer.getRenderTarget(), g = rysunki.geometria, n = g.instanceCount, czekam = [];
    try {
      g.instanceCount = 1;
      for (const [s, sceny] of Object.entries(rysunki.sceny)) sceny.forEach((scena, k) => { renderer.setRenderTarget(cele[s][k]); czekam.push(compileAsyncNaCelu(renderer, scena, rysunki.kamera)); });
    } finally { renderer.setRenderTarget(cel); g.instanceCount = n; }
    await Promise.all(czekam);
    gotowa = true;
  }
  /** Całe okna naraz, pod kurtyną (oko z `ustawOko`). Bez znaczników czasu: pula three mieści 1024 pary, opróżnia ją klatka gry. */
  async function zbierz(renderer) {
    const { backend } = renderer, znaczniki = backend.trackTimestamp, t0 = performance.now();
    let n = 0;
    warunki.naraz = true;
    try {
      for (let z = oko.jest ? nastepne(0) : null; z; z = nastepne(0)) {
        backend.trackTimestamp = false; okoRzucajacych(); policz(renderer, z); backend.trackTimestamp = znaczniki;
        if (++n % 16 === 0) await backend.device.queue.onSubmittedWorkDone();
      }
    } catch (e) { przepadlo(); throw e; } finally { warunki.naraz = false; backend.trackTimestamp = znaczniki; }
    podajUniformy();
    return { paskow: n, ms: performance.now() - t0 };
  }
  function dispose() {
    zgas(); gotowa = false; okna.reset();
    X.powierzchnie.dispose(); X.widocznosc.dispose();
    if (!kernele) return;
    for (const k of [kernele.grunt, kernele.policz, ...kernele.poziomy.flatMap((q) => [q.wstep, q.polcien, q.wypiek])]) k.dispose();
    for (const C of Object.values(cele)) for (const c of C) c.dispose();
    rysunki.geometria.dispose();
    for (const s of Object.values(rysunki.sceny).flat()) for (const m of s.children) m.material.dispose();
  }
  return {
    alfa, widocznosc: odczyt(X, poziomy, piksel), ustawRzucajace, ustawOko, przygotuj, zbierz, krok, dispose, okna, tekstury: X, poziomy, piksel, licz,
    /** Moc poziomu, którą widzą materiały (testy i narzędzia gaszą nią pozostałe poziomy). */
    moc: (l, m) => { const v = poziomy[l].stan.value; if (m !== undefined) v.x = m; return v.x; },
    /** Zabudowa się zmieniła: okna zbierają się od nowa w tle, dawna treść zostaje do wymiany. */
    uniewaznij() { gotowyPasek.fill(NaN); okna.uniewaznij(); },
    /** Pipeline'y są, a żaden kawałek nie skończył się wyjątkiem. */
    get gotowa() { return gotowa; },
    // dla testów i narzędzi
    get kernele() { return kernele; }, get robocze() { return { D, S, cele, rysunki }; }, policz, podajUniformy
  };
}
