// KASKADY CIENIA SŁOŃCA: cztery mapy głębi z prawdziwych trójkątów nieruchomych brył, widziane od Słońca. Moduł ogólny, bez wiedzy o
// ringu; harmonogram: `src/game/slonce/kaskady.js`, spięcie z ringiem: `src/3d/ringStocznia/cienPortu21.js`.
//
//   const K = kaskadySlonca({ nazwa });        // od importu: uniformy i tekstura zastępcza 1 × 1, materiały mogą już czytać
//   const { s, waga, okolica, wagaO } = K.widocznosc({ rel, n });        // TSL, także w gałęzi: same `textureLoad`, bez pochodnych
//   K.ustawRzucajace([{ siatka, od, do, pozycja, miejsca }]); await K.przygotuj(renderer);
//   Core3D.addFxStep(K.krok);  co klatkę K.ustawOko(oko, przod, odleglosc, L, piksel, wolno);  pod kurtyną await K.zbierz(renderer)
//
// TEKSTURA (warstwa = poziom, piąta w budowie, rgba8): r, g — położenie pierwszej powierzchni wzdłuż promienia (16 bitów zakresu okna,
// 0 = nic); b — 1, gdy w sąsiedztwie nic nie wystaje ponad płaszczyznę teksela; a — największy spadek w sąsiedztwie (logarytm, w górę).
// Dwa ostatnie kanały rozstrzygają jednym odczytem większość pikseli: pełne światło albo pełny cień. Resztę liczy filtr.
//
// AGENT: bez porównującej próbki (`textureSampleCompare` nie działa w gałęzi) i bez filtrowania położeń: średnia z dwóch wysokości to
// powierzchnia, której nie ma.
import * as T from 'three/webgpu';
import {
  Fn, If, Loop, abs, ceil, clamp, cos, dot, exp2, float, floor, instanceIndex, int, ivec2, length, log2, max, min, mix, positionView, renderGroup,
  select, sin, smoothstep, sqrt, step, storageTexture, texture, uniform, uvec2, vec2, vec3, vec4
} from 'three/tsl';
import { KASKADY, POL_CZYTANE as POL, kaskady } from '../../game/slonce/kaskady.js';
import { compileAsyncNaCelu } from '../rozgrzewka.js';

const { BOK: N, WARSTW, POZIOMY, PASOW, ALFA } = KASKADY, ILE = POZIOMY.length;
const KAMERA = 400000;                              // [m] kamera od Słońca stoi tyle nad środkiem okna
const PRZED = [120, 600];                           // [m] miejsca przed powierzchnią, z których wraca do niej światło odbite
const PROBEK = 6, NAJSZERZEJ = 4.5;                  // próbki filtru i największy promień półcienia [teksele]: szerszy pas półcienia = więcej pikseli z pełnym filtrem
/** Tolerancje odczytu [m] dla teksela `e`: ile odbiorca może leżeć pod powierzchnią, żeby to była ta sama powierzchnia. */
const PROG = (e) => .6 + .25 * e, TOL = (e) => .8 + .35 * e;

const zm = (w, v = float(0).toVar()) => { v.assign(w); return v; };          // zmienna o stałym typie (pułapki 29 i 40 reguły `webgpu-tsl`)
const petla = (nazwa, ile, f) => Loop({ start: int(0), end: int(ile), type: 'int', condition: '<', name: nazwa }, (o) => f(o[nazwa]));
const polozenie = (q) => q.x.mul(65280).add(q.y.mul(255)).div(65535);

function uniformyPoziomow(nazwa) {
  const u = (w, co, l) => uniform(w).setName(nazwa + co + l).setGroup(renderGroup), v4 = () => new T.Vector4(0, 0, 0, 0);
  // A, B — wiersze „metry od oka → teksele okna”, C — „metry od oka → położenie 0…1”, D — środek czytanego prostokąta, moc, warstwa, Z — zakres [m]
  return POZIOMY.map((_, l) => ({ A: u(v4(), 'A', l), B: u(v4(), 'B', l), C: u(v4(), 'C', l), D: u(v4(), 'D', l), Z: u(1, 'Z', l) }));
}

/** Odczyt w materiale: światło bezpośrednie z półcieniem i oświetlenie miejsc przed powierzchnią. */
function odczyt(tP, P, U) {
  const teksel = (x, y, w) => tP.load(ivec2(int(x), int(y))).depth(w);
  const wczytaj = (V, l) => {
    const wez = (i) => () => { V.A.assign(P[i].A); V.B.assign(P[i].B); V.C.assign(P[i].C); V.D.assign(P[i].D); V.Z.assign(P[i].Z); V.e.assign(POZIOMY[i]); };
    let k = If(l.equal(int(0)), wez(0));
    for (let i = 1; i < ILE - 1; i++) k = k.ElseIf(l.equal(int(i)), wez(i));
    k.Else(wez(ILE - 1));
  };
  const naMapie = (V, Q) => vec2(dot(Q, V.A.xyz).add(V.A.w), dot(Q, V.B.xyz).add(V.B.w));

  /** Ile tarczy Słońca widać z punktu R o normalnej n w poziomie V. */
  function swiatlo(V, R, n, nl) {
    const wynik = zm(float(1)), w1 = zm(int(V.D.w.add(.5)), int(0).toVar());
    // Punkt odsunięty wzdłuż normalnej: tym dalej, im bardziej płasko pada światło.
    const Q = zm(R.add(n.mul(V.e.mul(1.3).mul(sqrt(max(nl.mul(nl).oneMinus(), 0))).add(.4))), vec3(0).toVar());
    const a = zm(naMapie(V, Q), vec2(0).toVar()), w = zm(max(dot(Q, V.C.xyz).add(V.C.w).add(V.e.mul(.25).add(.6).div(V.Z)), 1e-6)), tol = zm(V.e.mul(.35).add(.8).div(V.Z));
    const I = zm(floor(a), vec2(0).toVar()), p = zm(teksel(I.x, I.y, w1), vec4(0).toVar()), zc = zm(polozenie(p));
    If(p.z.greaterThan(.5).and(w.greaterThan(zc.sub(tol))), () => { wynik.assign(1); })
      .ElseIf(p.w.lessThan(.998).and(w.lessThan(zc.sub(tol).sub(exp2(p.w.mul(255 / 16)).sub(1).div(V.Z)))), () => { wynik.assign(0); })
      .Else(() => {
        // Powierzchnia odbiorcy jest pochylona do Słońca, więc w sąsiednich tekselach leży wyżej albo niżej wzdłuż promienia: `g` — o ile na teksel.
        // Bez tego posadzka zasłaniałaby samą siebie po jednej stronie każdego cienia i brzeg przesuwał się o pół półcienia.
        const g = zm(vec2(dot(n, V.A.xyz), dot(n, V.B.xyz)).mul(V.e.mul(V.e)).div(max(nl, .12)).negate().div(V.Z).mul(step(.02, nl)), vec2(0).toVar()), srodek = zm(I.add(.5).sub(a), vec2(0).toVar());
        const naj = zm(zc.sub(w));
        for (const [x, y] of [[3, 3], [-3, 3], [3, -3], [-3, -3], [5, 0], [-5, 0], [0, 5], [0, -5]]) naj.assign(max(naj, polozenie(teksel(I.x.add(x), I.y.add(y), w1)).sub(w).sub(dot(g, srodek.add(vec2(x, y))))));
        wynik.assign(1);
        If(naj.greaterThan(0), () => {
          // Półcień rośnie z odległością do bryły, która zasłania: ostry przy krawędzi, miękki daleko od dachu.
          const r = zm(clamp(select(zc.greaterThan(w), zc.sub(w), naj).mul(V.Z).mul(ALFA).div(V.e), 1.4, NAJSZERZEJ)), suma = zm(float(0));
          petla('probka', PROBEK, (k) => {
            const nr = zm(float(k)), kat = zm(nr.mul(2.399963)), u = zm(a.add(vec2(cos(kat), sin(kat)).mul(sqrt(nr.add(.5).div(PROBEK)).mul(r))).sub(.5), vec2(0).toVar());
            const i = zm(floor(u), vec2(0).toVar()), f = zm(u.sub(i), vec2(0).toVar()), wp = zm(w.add(dot(g, i.add(.5).sub(a)))), t = (x, y) => step(polozenie(teksel(i.x.add(x), i.y.add(y), w1)), wp.add(g.x.mul(x)).add(g.y.mul(y)));
            suma.addAssign(mix(mix(t(0, 0), t(1, 0), f.x), mix(t(0, 1), t(1, 1), f.x), f.y));
          });
          wynik.assign(suma.div(PROBEK));
        });
      });
    return wynik;
  }
  /** Czy przestrzeń przed powierzchnią jest w Słońcu: średnia z dwóch miejsc, każde z czterech teksli z miękkim progiem. */
  function przestrzen(V, R, n) {
    const suma = zm(float(0)), w1 = zm(int(V.D.w.add(.5)), int(0).toVar());
    for (const d of PRZED) {
      const Q = zm(R.add(n.mul(d)), vec3(0).toVar()), u = zm(naMapie(V, Q).sub(.5), vec2(0).toVar()), i = zm(floor(u), vec2(0).toVar()), f = zm(u.sub(i), vec2(0).toVar()), w = zm(max(dot(Q, V.C.xyz).add(V.C.w), 1e-6));
      const t = (x, y) => { const z = zm(polozenie(teksel(i.x.add(x), i.y.add(y), w1))); return clamp(w.sub(z).mul(V.Z).div(V.e.mul(3)).add(.7), 0, 1).max(step(z, 0)); };
      suma.addAssign(mix(mix(t(0, 0), t(1, 0), f.x), mix(t(0, 1), t(1, 1), f.x), f.y));
    }
    return suma.div(PRZED.length);
  }

  /**
   * rel — punkt względem oka w osiach sceny, n — normalna powierzchni (bez faktury). `tylem` — czy liczyć światło także dla ścian odwróconych od
   * Słońca (kadłub pyta o miejsce, nie o ścianę), `bezposrednie` — false: samo otoczenie. Wynik: s i okolica 0…1, a wagi mówią, na ile mapa
   * zna to miejsce. Poziomy od najgęstszego, którego teksel nie jest mniejszy od piksela (mniejszy migotałby); w pasie przejścia czyta dwa.
   */
  return function widocznosc({ rel, n, tylem = false, bezposrednie = true }) {
    const s = zm(float(0)), waga = zm(float(0)), okolica = zm(float(0)), wagaO = zm(float(0));
    const R = zm(rel, vec3(0).toVar()), nn = zm(n, vec3(0).toVar()), px = zm(length(R).mul(U.piksel).mul(.7)), nl = zm(dot(nn, U.L));
    const V = { A: vec4(0).toVar(), B: vec4(0).toVar(), C: vec4(0).toVar(), D: vec4(0).toVar(), Z: float(1).toVar(), e: float(1).toVar() };
    petla('kaskada', ILE, (l) => {
      wczytaj(V, l);
      If(V.D.z.greaterThan(.001).and(min(waga, wagaO).lessThan(.997)), () => {
        const q = zm(naMapie(V, R).sub(V.D.xy), vec2(0).toVar()), brzeg = zm(max(abs(q.x), abs(q.y)));
        if (bezposrednie) {
          const w = zm(smoothstep(.9 * POL, POL, brzeg).oneMinus().mul(V.D.z).mul(waga.oneMinus()).mul(select(l.equal(int(ILE - 1)), float(1), smoothstep(V.e.mul(.85), V.e, px).oneMinus())));
          If(w.greaterThan(.002), () => {
            if (tylem) s.addAssign(swiatlo(V, R, nn, nl).mul(w));
            else If(nl.greaterThan(0), () => { s.addAssign(swiatlo(V, R, nn, nl).mul(w)); });
            waga.addAssign(w);
          });
        } else waga.assign(1);
        // Teksel 2,5 m jest tu za gęsty, a miejsca 600 m przed ścianą wypadałyby poza okno: otoczenie zaczyna się od drugiego poziomu.
        const wo = zm(smoothstep(.8 * POL, .9 * POL, brzeg).oneMinus().mul(V.D.z).mul(wagaO.oneMinus()).mul(step(.5, float(l))));
        If(wo.greaterThan(.002), () => { okolica.addAssign(przestrzen(V, R, nn).mul(wo)); wagaO.addAssign(wo); });
      });
    });
    s.divAssign(max(waga, 1e-4)); okolica.divAssign(max(wagaO, 1e-4));
    return { s, waga, okolica, wagaO };
  };
}

/** Sąsiedztwo teksela, które widzi filtr: gęsto przy środku, dalej dwa pierścienie. */
const SASIEDZI = [];
for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) if (x || y) SASIEDZI.push([x, y]);
// Zewnętrzny pierścień (najszerszy filtr i teksel zapasu) ma 16 miejsc: przy ośmiu skośna krawędź mieściła się między nimi, kończyła się pełnym cieniem za wcześnie i miała ząbki.
const PIERSCIEN = Math.ceil(NAJSZERZEJ + 1);
for (let q = 0; q < 16; q++) { const f = q * Math.PI / 8, c = Math.cos(f), s = Math.sin(f); if (!(q & 1)) SASIEDZI.push([Math.round(4 * c), Math.round(4 * s)]); SASIEDZI.push([Math.round(PIERSCIEN * c), Math.round(PIERSCIEN * s)]); }

function budujKernel({ S, cel, tekstura, nazwa }) {
  const W = texture(cel.texture, vec2(0));
  return Fn(() => {
    const nr = zm(int(instanceIndex), int(0).toVar()), i = zm(nr.mod(int(N)), int(0).toVar()), j = zm(nr.div(int(N)).add(S.wiersz), int(0).toVar());
    const z = (x, y) => W.load(ivec2(clamp(i.add(x), 0, N - 1), int(N - 1).sub(clamp(j.add(y), 0, N - 1)))).x;      // wiersz 0 celu to góra obrazu
    const zc = zm(z(0, 0)), mniejsza = (a, b) => { const p = zm(a), q = zm(b); return zm(select(abs(p).lessThan(abs(q)), p, q)); };
    const gx = mniejsza(z(1, 0).sub(zc), zc.sub(z(-1, 0))), gy = mniejsza(z(0, 1).sub(zc), zc.sub(z(0, -1))), wznios = zm(float(0)), dol = zm(zc);
    for (const [x, y] of SASIEDZI) { const q = zm(z(x, y)); wznios.assign(max(wznios, q.sub(zc.add(gx.mul(x)).add(gy.mul(y))))); dol.assign(min(dol, q)); }
    const kod = zm(select(zc.greaterThan(0), floor(zc.mul(65534)).add(1), float(0))), h = zm(floor(kod.div(256)));
    const plasko = select(wznios.mul(S.zakres).lessThan(S.tolerancja), float(1), float(0));
    const spadek = select(dol.greaterThan(0), min(ceil(log2(zc.sub(dol).mul(S.zakres).add(1)).mul(16)).add(1), 254), float(255));
    storageTexture(tekstura, uvec2(i, j), vec4(h.div(255), kod.sub(h.mul(256)).div(255), plasko, spadek.div(255))).depth(S.warstwa).toStack();
  })().compute(N * N / PASOW, [64]).setName(nazwa);
}

export function kaskadySlonca({ nazwa = 'kaskady', nastawy } = {}) {
  // Zastępcza tekstura: bez ringu na karcie leży jeden teksel zamiast 47 MB, a program materiału jest ten sam.
  const zastepcza = new T.DataArrayTexture(new Uint8Array(4), 1, 1, 1);
  zastepcza.name = nazwa + ' / zastępcza'; zastepcza.minFilter = zastepcza.magFilter = T.NearestFilter; zastepcza.needsUpdate = true;
  const tP = texture(zastepcza, vec2(0)), poziomy = uniformyPoziomow(nazwa), u = (w, co) => uniform(w).setName(nazwa + co).setGroup(renderGroup);
  const U = { piksel: u(6.5e-4, 'Piksel'), L: u(new T.Vector3(0, 0, 1), 'Slonce'), jest: u(0, 'Jest') };
  const S = { zakres: uniform(1), tolerancja: uniform(1), wiersz: uniform(0, 'int'), warstwa: uniform(0, 'int') };
  const H = kaskady(nastawy), kamera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 2 * KAMERA), scena = new T.Scene(), czyszczenie = new T.Color(), os = [new T.Vector3(), new T.Vector3(), new T.Vector3()];
  // AGENT: kamera zostaje przy `matrixWorldAutoUpdate`: bez niego `updateMatrixWorld(true)` w three r183 nie przepisuje macierzy i rysuje się z zera świata.
  scena.matrixWorldAutoUpdate = false; kamera.matrixAutoUpdate = false;
  const fragment = vec4(clamp(positionView.z.add(KAMERA).div(S.zakres).add(.5), 1 / 65535, 1), 0, 0, 1), materialy = new Map();
  const oko = { x: 0, y: 0, z: 0, odleglosc: 0, sila: 1, jest: false }, przod = [0, 0, -1], slonce = { x: 0, y: 0, z: 1 }, licz = { okien: 0, rysunkow: 0, trojkatow: 0 };
  let wolno = true, gotowa = false, tekstura = null, cel = null, kernel = null, rzuca = [], kolejka = new Int32Array(0);

  function material(pozycja) {
    let m = materialy.get(pozycja);
    if (!m) {
      m = new T.MeshBasicNodeMaterial({ side: T.DoubleSide });
      m.name = `${nazwa} / od Słońca ${materialy.size}`; m.fog = false; m.toneMapped = false; m.lights = false; m.rulonBend = false; m.fragmentNode = fragment;
      if (pozycja) m.positionNode = pozycja;
      materialy.set(pozycja, m);
    }
    return m;
  }
  /**
   * `lista` — [{ siatka: siatka obrazu (cień dzieli z nią geometrię i macierz), od, do: poziomy, w których rzuca, pozycja: węzeł położenia (domyślnie
   * z materiału siatki, null — położenie z geometrii), miejsca: nazwa atrybutu egzemplarzy, którego pierwsze trzy liczby to położenie,
   * promien: promień największego egzemplarza [m], gdy `pozycja` skaluje model (sam sześcian 1 × 1 × 1 odpadałby z każdego okna jako za mały),
   * czynna: () => bool, zawsze: jeden egzemplarz, choćby obraz miał ich teraz zero }]. Egzemplarze poza oknem odpadają, gdy stoją na końcu bufora.
   * AGENT: geometrii cienia nie zwalnia się przez `dispose`: ma te same bufory co siatka obrazu, a three kasuje z karty wszystkie atrybuty geometrii.
   */
  function ustawRzucajace(lista) {
    for (const r of rzuca) scena.remove(r.cien);
    rzuca = lista.map(({ siatka, od = 0, do: do_ = ILE - 1, pozycja = siatka.material.positionNode ?? null, miejsca = null, promien: podany = null, czynna = null, zawsze = false }) => {
      const zrodlo = siatka.geometry; let g = zrodlo, promien = podany ?? 0, a = null;
      if (zrodlo.isInstancedBufferGeometry) {
        // Własny licznik egzemplarzy, te same bufory na karcie.
        g = new T.InstancedBufferGeometry(); g.setIndex(zrodlo.index);
        for (const k of Object.keys(zrodlo.attributes)) g.setAttribute(k, zrodlo.attributes[k]);
        g.boundingSphere = zawsze ? zrodlo.boundingSphere : new T.Sphere(new T.Vector3(), 1e9); g.instanceCount = 0;
        // Rysunek idzie z buforów, które obraz ma już na karcie. Tablica na stronie służy tylko do promienia modelu i bywa oddana (pusta): wtedy
        // promień jest nieznany, a siatka wchodzi do każdego okna.
        const p = zrodlo.attributes.position, ile = p.array?.length ? p.count : 0;
        if (podany === null) {
          for (let i = 0; i < ile; i++) promien = Math.max(promien, p.getX(i) ** 2 + p.getY(i) ** 2 + p.getZ(i) ** 2);
          promien = ile ? Math.sqrt(promien) : Infinity;
        }
        a = miejsca ? zrodlo.attributes[miejsca] : null;
      }
      const cien = new T.Mesh(g, material(pozycja));
      cien.name = 'cień:' + siatka.name; cien.visible = false; cien.matrixAutoUpdate = false; cien.matrixWorldAutoUpdate = false; cien.matrixWorld = siatka.matrixWorld; cien.frustumCulled = g === zrodlo ? siatka.frustumCulled : zawsze;
      scena.add(cien);
      return { siatka, cien, wlasna: g === zrodlo ? null : g, zrodlo, od, do: do_, promien, a, czynna, zawsze };
    });
    kolejka = new Int32Array(rzuca.length);
    H.uniewaznij();
  }

  /** Kamera i lista rysunków okna. Bez alokacji: raz na budowę poziomu. */
  function zaloz(o, l) {
    const O = o.osie, e = o.e, pol = N / 2 * e, uc = o.u0 + pol, vc = o.v0 + pol, wk = o.w0 + KAMERA;
    os[0].fromArray(O, 0); os[1].fromArray(O, 3); os[2].fromArray(O, 6);
    kamera.matrix.makeBasis(os[0], os[1], os[2]).setPosition(O[0] * uc + O[3] * vc + O[6] * wk, O[1] * uc + O[4] * vc + O[7] * wk, O[2] * uc + O[5] * vc + O[8] * wk);
    kamera.left = -pol; kamera.right = pol; kamera.top = pol; kamera.bottom = -pol; kamera.updateProjectionMatrix(); kamera.updateMatrixWorld(true);
    S.zakres.value = 2 * o.zakres; S.tolerancja.value = 1.5 * TOL(e); S.warstwa.value = o.warstwa;
    let n = 0;
    for (let k = 0; k < rzuca.length; k++) {
      const r = rzuca[k];
      if (l < r.od || l > r.do || (r.czynna && !r.czynna())) continue;
      if (r.wlasna) {
        let ile = r.zawsze ? 1 : r.zrodlo.instanceCount;
        if (!(ile > 0) || r.promien < 1.5 * e) continue;
        if (r.a && r.promien < Infinity && (r.a.isInterleavedBufferAttribute ? r.a.data.array : r.a.array).length) {
          const M = r.siatka.matrixWorld.elements, zas = pol + r.promien, A = r.a, t = A.isInterleavedBufferAttribute ? A.data.array : A.array, sk = A.isInterleavedBufferAttribute ? A.data.stride : A.itemSize, p0 = A.isInterleavedBufferAttribute ? A.offset : 0;
          for (; ile > 0; ile--) {
            const i = p0 + (ile - 1) * sk, x = t[i] + M[12], y = t[i + 1] + M[13], z = t[i + 2] + M[14];
            if (Math.abs(O[0] * x + O[1] * y + O[2] * z - uc) < zas && Math.abs(O[3] * x + O[4] * y + O[5] * z - vc) < zas) break;
          }
          if (!ile) continue;
        }
        r.wlasna.instanceCount = ile;
        r.wlasna.setDrawRange(r.zrodlo.drawRange.start, r.zrodlo.drawRange.count);
        licz.trojkatow += ile * Math.min(r.zrodlo.index?.count ?? r.zrodlo.attributes.position.count, r.zrodlo.drawRange.count) / 3;
      } else licz.trojkatow += Math.min(r.zrodlo.index?.count ?? r.zrodlo.attributes.position.count, r.zrodlo.drawRange.count) / 3;
      kolejka[n++] = k;
    }
    licz.okien++; licz.rysunkow += n;
    return n;
  }
  function rysuj(renderer, od, ile, pierwszy) {
    const byl = renderer.getRenderTarget(), auto = renderer.autoClear, alfa = renderer.getClearAlpha();
    renderer.getClearColor(czyszczenie);
    for (let k = od; k < Math.min(kolejka.length, od + ile); k++) rzuca[kolejka[k]].cien.visible = true;
    try { renderer.autoClear = pierwszy; renderer.setClearColor(0x000000, 0); renderer.setRenderTarget(cel); renderer.render(scena, kamera); } finally {
      renderer.setRenderTarget(byl); renderer.autoClear = auto; renderer.setClearColor(czyszczenie, alfa);
      for (let k = od; k < Math.min(kolejka.length, od + ile); k++) rzuca[kolejka[k]].cien.visible = false;
    }
  }
  /** Jedna porcja z harmonogramu. */
  function praca(renderer, z) {
    if (z.faza === 'rysunek') {
      if (z.pierwszy) z.rysunkow = zaloz(z.okno, z.poziom);
      if (z.pierwszy || z.od < z.rysunkow) rysuj(renderer, z.od, Math.min(z.ile, z.rysunkow - z.od), z.pierwszy);
      return;
    }
    S.wiersz.value = z.pas * N / PASOW;
    renderer.compute(kernel);
    H.zamknij();
  }

  const zgas = () => { U.jest.value = 0; for (const P of poziomy) P.D.value.z = 0; };
  function podajUniformy() {
    const d = Math.sqrt(slonce.x * slonce.x + slonce.y * slonce.y + slonce.z * slonce.z), Ls = U.L.value;
    U.jest.value = 1; Ls.x = slonce.x / d; Ls.y = slonce.y / d; Ls.z = slonce.z / d;
    for (let l = 0; l < ILE; l++) {
      const s = H.stan[l], P = poziomy[l], o = s.okno, O = o.osie, e = s.e, z = 2 * o.zakres;
      if (!o.jest) { P.D.value.z = 0; continue; }
      const u = O[0] * oko.x + O[1] * oko.y + O[2] * oko.z, v = O[3] * oko.x + O[4] * oko.y + O[5] * oko.z, w = O[6] * oko.x + O[7] * oko.y + O[8] * oko.z;
      // AGENT: pola wprost, nie `set(…)`, a liczba do `value` tylko przy zmianie: ułamki podawane funkcji i zapisywane do `value` to śmieci w każdej klatce.
      const A = P.A.value, B = P.B.value, C = P.C.value, D = P.D.value;
      A.x = O[0] / e; A.y = O[1] / e; A.z = O[2] / e; A.w = (u - o.u0) / e; B.x = O[3] / e; B.y = O[4] / e; B.z = O[5] / e; B.w = (v - o.v0) / e;
      C.x = O[6] / z; C.y = O[7] / z; C.z = O[8] / z; C.w = (w - o.w0) / z + .5; D.x = s.u; D.y = s.v; D.z = s.moc * oko.sila; D.w = o.warstwa; if (P.Z.value !== z) P.Z.value = z;
    }
  }
  /** Oko sceny [m, double], kierunek widoku, odległość celu kamery, kierunek ku Słońcu, kąt piksela, `wolno` — czy klatka ma miejsce na
   *  porcję (bool albo funkcja), `moc` 0…1 — zanik daleko od brył. Bez argumentów: brył nie widać, praca stoi i nikt niczego nie zasłania. */
  function ustawOko(o, kier, odl, L, piksel, czyWolno = true, moc = 1) {
    oko.jest = o !== undefined;
    if (!oko.jest) return;
    oko.x = o.x; oko.y = o.y; oko.z = o.z; przod[0] = kier[0]; przod[1] = kier[1]; przod[2] = kier[2]; oko.odleglosc = odl;
    slonce.x = L.x; slonce.y = L.y; slonce.z = L.z; if (piksel > 0 && U.piksel.value !== piksel) U.piksel.value = piksel; wolno = czyWolno; oko.sila = moc;
  }
  const krok = {
    name: nazwa,
    czynny: false,
    update({ renderer, dt }) {
      if (!gotowa || !krok.czynny || !oko.jest) { zgas(); return; }
      // Wyjątek wychodzi raz, a potem materiały zostają bez cienia, zamiast rzucać w kółko.
      try { for (let z = H.krok(oko, przod, oko.odleglosc, slonce, dt, typeof wolno === 'function' ? wolno() : wolno); z; z = H.wSkoku ? H.nastepna() : null) praca(renderer, z); } catch (e) { gotowa = false; zgas(); throw e; }
      podajUniformy();
    }
  };

  /** Pipeline'y pod kurtyną: rysunek każdego rodzaju siatki i kernel pustym rozkazem. Tu powstają tekstura i cel. */
  async function przygotuj(renderer) {
    if (!tekstura) {
      tekstura = new T.StorageArrayTexture(N, N, WARSTW);
      tekstura.name = nazwa + ' / położenia'; tekstura.generateMipmaps = false; tekstura.minFilter = tekstura.magFilter = T.NearestFilter;
      cel = new T.RenderTarget(N, N, { type: T.FloatType, format: T.RedFormat, depthBuffer: true, generateMipmaps: false, minFilter: T.NearestFilter, magFilter: T.NearestFilter });
      cel.texture.name = nazwa + ' / cel';
      kernel = budujKernel({ S, cel, tekstura, nazwa: nazwa + 'Wypiek' });
    }
    if (renderer.info.calls === 0) renderer.info.calls = 1;   // pułapka 45
    renderer.compute(kernel, [0, 1, 1]);
    const byl = renderer.getRenderTarget(), ciecie = rzuca.map((r) => r.cien.frustumCulled);
    let czekam;
    try {
      for (const r of rzuca) { r.cien.visible = true; r.cien.frustumCulled = false; if (r.wlasna) r.wlasna.instanceCount = 2; }
      renderer.setRenderTarget(cel); czekam = compileAsyncNaCelu(renderer, scena, kamera);
    } finally { renderer.setRenderTarget(byl); rzuca.forEach((r, k) => { r.cien.visible = false; r.cien.frustumCulled = ciecie[k]; }); }
    await czekam;
    tP.value = tekstura;
    gotowa = true;
  }
  /** Wszystkie poziomy naraz, pod kurtyną (oko z `ustawOko`). Bez znaczników czasu: opróżnia je dopiero klatka gry. */
  async function zbierz(renderer) {
    const { backend } = renderer, znaczniki = backend.trackTimestamp, t0 = performance.now();
    if (!oko.jest) return null;
    H.odNowa(); backend.trackTimestamp = false;
    try { for (let z = H.krok(oko, przod, oko.odleglosc, slonce, 0); z; z = H.nastepna()) praca(renderer, z); } finally { backend.trackTimestamp = znaczniki; }
    await backend.device.queue.onSubmittedWorkDone();
    podajUniformy();
    return { ms: performance.now() - t0, ...licz };
  }
  return {
    U, poziomy, krok, licz, harmonogram: H, widocznosc: odczyt(tP, poziomy, U),
    ustawRzucajace, ustawOko, przygotuj, zbierz, uniewaznij: H.uniewaznij, zgas,
    get gotowa() { return gotowa; }, get tekstura() { return tekstura; },
    // dla testów i narzędzi
    get robocze() { return { scena, kamera, cel, kernel, rzuca, S, zaloz, praca, podajUniformy, kolejka }; },
    dispose() {
      zgas(); gotowa = false; krok.czynny = false; H.reset(); ustawRzucajace([]); tP.value = zastepcza;
      tekstura?.dispose(); cel?.dispose(); kernel?.dispose(); tekstura = cel = kernel = null;
      for (const m of materialy.values()) m.dispose(); materialy.clear();
    }
  };
}
export { PROG as PROG_KASKAD };
