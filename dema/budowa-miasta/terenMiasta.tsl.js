// MIASTO W GRUNCIE PLANETY — haki `ladowisko` sceny planety (`dema/planeta-seamless/planeta.js`): grunt pod zabudową dochodzi do
// wysokości miasta (`f` w `PoleZabudowy`: gładki stok, równy w poprzek drogi), obok przechodzi skarpą w prawdziwy stok, rośliny znikają spod dróg i budynków, a budynki rzucają cień na łąkę.
// Bez łat i bez drugiej siatki: to dalej ta sama planeta, tylko jej wierzchołki i piksele pytają o odległość od zabudowy.
//
// Pole odległości liczy `PoleZabudowy` (`src/game/cityBuilder/terenBudowy.js`), a wzór skarpy jest wspólny z `wyrownanie`
// z tego samego pliku. Zmiana liczby w `SKARPA` zmienia logikę i obraz.
//
// LIMIT: materiał gruntu zajmuje wszystkie 16 próbników etapu, więc pole i mapa cienia idą przez `textureLoad`.
import * as THREE from 'three/webgpu';
import { cameraWorldMatrix, positionView, Discard, Fn, If, abs, clamp, float, floor, fract, ivec2, length, max, min, mix, normalize, smoothstep, step, textureLoad, uniform, uniformArray, vec2, vec3, vec4 } from 'three/tsl';
import { DZIALKA, SKARPA } from '../../src/game/cityBuilder/terenBudowy.js';

/** Grunt planety leży tyle pod jezdnią [m], żeby oba nie walczyły o ten sam piksel. Pod zabudową dochodzi tyle na metr odstępu siatki. */
const POD_JEZDNIA = 0.09, NA_ODSTEP = 0.06;
/** Rośliny: do pierwszej liczby [m] od zabudowy nie ma ich wcale, od drugiej rosną jak na dzikiej łące. */
const ROSLINY = [1.2, 5];
/** Brzeg rzeki zostaje na swojej wysokości, także obok nasypu [oczka pola planety]. */
const BRZEG = [0.0004, 0.0022];
/** Jak długo ziemia dochodzi do nowego kształtu po poleceniu [s]. */
const PRZEJSCIE = 1.1;

const odw = x => float(1).sub(x);

/**
 * `pole` — `PoleZabudowy`, `cien` — `mapaCieniaMiasta` albo null.
 * Zwraca { haki(ladowisko), U, wyslij(), klatka(dt), ustawMiejsce(macierz), wlacz(tak) }.
 */
export function utworzTerenMiasta(pole, cien = null) {
  const { N, oczko, x0, zasieg } = pole;
  // R — odległość od zabudowy sprzed ostatniego polecenia, G — obecna, B — odległość od wszystkiego, co usuwa rośliny (z mostami).
  // A — numer działki budowli w tym oczku (`zasieg` — żadna), ujemny, gdy oczko zakrywa też taras domu.
  const dane = new Uint16Array(4 * N * N).fill(THREE.DataUtils.toHalfFloat(zasieg));
  const tekstura = new THREE.DataTexture(dane, N, N, THREE.RGBAFormat, THREE.HalfFloatType);
  tekstura.name = 'Miasto — odległość od zabudowy';
  tekstura.magFilter = tekstura.minFilter = THREE.NearestFilter;
  tekstura.needsUpdate = true;
  // Wysokość gruntu miasta [m]. Pełny float: połówkowy ma przy 100 m krok 6 cm, tyle co odstęp od jezdni.
  const wysokosci = new THREE.DataTexture(pole.f, N, N, THREE.RedFormat, THREE.FloatType);
  wysokosci.name = 'Miasto — wysokość gruntu';
  wysokosci.magFilter = wysokosci.minFilter = THREE.NearestFilter;
  wysokosci.needsUpdate = true;
  /** Działki budowli (`DZIALKA`), po dwa wektory: środek z obrotem, połowa wymiarów i poziom. */
  const dzialki = Array.from({ length: 2 * DZIALKA.ile }, () => new THREE.Vector4()), uDzialki = uniformArray(dzialki, 'vec4');
  const U = {
    czynne: uniform(0), przejscie: uniform(1), doMiasta: uniform(new THREE.Matrix4()), pion: uniform(new THREE.Vector3(0, 0, 1)),
    ...(cien ? { cien: uniform(new THREE.Matrix4()), silaCienia: uniform(0) } : {})
  };

  /** Dwuliniowy odczyt kratki, taki sam jak `PoleZabudowy.czytaj`. */
  const zKratki = (t, xy) => {
    const q = xy.sub(x0).div(oczko).sub(0.5).toVar(), i = floor(q).toVar(), f = fract(q).toVar();
    const czytaj = (a, b) => textureLoad(t, ivec2(clamp(i.add(vec2(a, b)), 0, N - 1))).setSampler(false).xyz;
    return mix(mix(czytaj(0, 0), czytaj(1, 0), f.x), mix(czytaj(0, 1), czytaj(1, 1), f.x), f.y).toVar();
  };
  /** Odległość od zabudowy w punkcie miasta `xy` [m]. */
  const odleglosc = xy => { const v = zKratki(tekstura, xy); return mix(v.x, v.y, U.przejscie); };
  /** Lustro `PoleZabudowy.ziemia`: płaszczyzna trójkąta oczka. Rogi: (0, 0), (1, 1) i ten z dwóch pozostałych, po którego stronie przekątnej leży punkt. */
  const ziemia = xy => {
    const q = xy.sub(x0).div(oczko).sub(0.5).toVar(), i = floor(q).toVar(), f = fract(q).toVar(), o = step(f.y, f.x).toVar();
    const czytaj = p => textureLoad(wysokosci, ivec2(clamp(i.add(p), 0, N - 1))).setSampler(false).x;
    const a = czytaj(vec2(0, 0)).toVar(), b = czytaj(vec2(o, odw(o))).toVar(), c = czytaj(vec2(1, 1));
    return a.add(b.sub(a).mul(max(f.x, f.y))).add(c.sub(b).mul(min(f.x, f.y))).toVar();
  };
  /** Wysokość, na której grunt planety leży pod zabudową: tuż pod jezdnią, z daleka głębiej, bo siatka planety jest tam rzadka. */
  const podZabudowa = (xy, d, odstep) => ziemia(xy).sub(POD_JEZDNIA).sub(odstep.sub(1).mul(NA_ODSTEP).mul(smoothstep(odstep.negate(), odstep, d).oneMinus()));
  const kanalA = xy => textureLoad(tekstura, ivec2(clamp(floor(xy.sub(x0).div(oczko)), 0, N - 1))).setSampler(false).w;
  /**
   * Ziemia na działce budowli nie wychodzi nad jej poziom. Siatka planety ma odstęp `odstep`, więc ścinanie zaczyna się o tyle za brzegiem działki
   * i zbocze do wyższego gruntu mieści się poza nią. Zwraca [wysokość, 1 na ściętym].
   */
  const naDzialce = (xy, z, odstep) => {
    const h = float(z).toVar(), sciete = float(0).toVar(), nr = abs(kanalA(xy)).toVar();
    If(nr.lessThan(DZIALKA.ile), () => {
      const i = nr.add(0.5).toInt().mul(2), a = uDzialki.element(i).toVar(), b = uDzialki.element(i.add(1)).toVar(), p = xy.sub(a.xy).toVar();
      const poza = max(abs(p.x.mul(a.z).add(p.y.mul(a.w))).sub(b.x), abs(p.y.mul(a.z).sub(p.x.mul(a.w))).sub(b.y));
      const poziom = b.z.sub(POD_JEZDNIA).sub(odstep.sub(1).mul(NA_ODSTEP));
      If(poza.lessThan(clamp(odstep.mul(1.45), 1.45, DZIALKA.zapas)).and(h.greaterThan(poziom)), () => { h.assign(poziom); sciete.assign(1); });
    });
    return [h, sciete];
  };
  const doMiasta = lok => U.doMiasta.mul(vec4(lok, 1)).xyz;
  /** Lustro `wyrownanie`: ile z różnicy wysokości `dz` znika w odległości `d`. */
  const wyrownanie = (d, dz, odstep) => odw(smoothstep(0, 1, d.sub(max(float(SKARPA.margines), odstep.mul(1.4)))
    .div(clamp(abs(dz).mul(SKARPA.naMetr), SKARPA.najmniej, SKARPA.najwiecej))));
  const KRES = SKARPA.najwiecej + SKARPA.margines;
  const wZasiegu = lok => U.czynne.greaterThan(0).and(length(lok.xy).lessThan(24000));
  // Odstęp siatki planety pod kamerą rośnie z odległością (`odstepSiatki`), ten sam przybliżony wzór ma krater po wraku.
  const odstepW = lok => length(lok.xy).mul(0.0125).add(1);

  function grunt(lok, v) {
    const p = lok.toVar();
    If(wZasiegu(p), () => {
      const q = doMiasta(p).toVar(), odstep = odstepW(p).toVar(), d = odleglosc(q.xy).toVar();
      If(d.lessThan(max(float(KRES), odstep.mul(1.4).add(SKARPA.najwiecej))), () => {
        const lad = smoothstep(...BRZEG, v.warunki.w).mul(smoothstep(0.2, 1.6, v.warunki.x)).toVar();
        // Wysokość gruntu po robotach dla punktu, w którym natura ma `z`.
        const po = (xy, z, odl = null) => { const o = odl ?? odleglosc(xy).toVar(), dz = podZabudowa(xy, o, odstep).sub(z).toVar(); return z.add(dz.mul(wyrownanie(o, dz, odstep)).mul(lad)); };
        const [z, sciete] = naDzialce(q.xy, po(q.xy, q.z, d), odstep);
        p.addAssign(U.pion.mul(z.sub(q.z)));
        // Światło skarpy: ten sam wzór trzy metry dalej na wschód i północ, z naturalnym stokiem z normalnej wierzchołka.
        const n = v.norm.toVar(), stok = vec2(n.x, n.y).div(max(n.z, 0.05)).negate().toVar(), e = 3;
        const dx = po(q.xy.add(vec2(e, 0)), q.z.add(stok.x.mul(e))).sub(z).div(e);
        const dy = po(q.xy.add(vec2(0, e)), q.z.add(stok.y.mul(e))).sub(z).div(e);
        v.norm.assign(normalize(vec3(dx.negate(), dy.negate(), 1).mul(vec3(odw(sciete), odw(sciete), 1))));
        // Drobna rzeźba liczona w pikselu i cień grani nie dotyczą ziemi, którą wyrównano.
        const zostaje = odw(wyrownanie(d, podZabudowa(q.xy, d, odstep).sub(q.z), odstep).mul(lad)).toVar();
        v.siatka.assign(vec3(v.siatka.x, v.siatka.yz.mul(zostaje)));
        v.cien.mulAssign(zostaje);
      });
    });
    return p;
  }

  /** Korzeń rośliny: pod zabudową znika, na skarpie idzie za gruntem. `zapas` [m] — promień tego, co rysuje jeden korzeń. */
  function rosliny(lok, zapas = 0) {
    If(wZasiegu(lok), () => {
      const q = doMiasta(lok).toVar(), v = zKratki(tekstura, q.xy), d = mix(v.x, v.y, U.przejscie).toVar();
      If(d.lessThan(KRES), () => {
        const odstep = odstepW(lok).toVar(), dz = podZabudowa(q.xy, d, odstep).sub(q.z).toVar();
        lok.addAssign(U.pion.mul(dz.mul(wyrownanie(d, dz, odstep))));
      });
      lok.z.subAssign(step(min(d, v.z), float(ROSLINY[0] + zapas)).mul(120));
    });
  }

  /** Oświetlenie punktu 0…1 z mapy cienia słońca miasta. */
  const wSloncu = cien && Fn(([lok]) => {
    const wynik = float(1).toVar(), c = U.cien.mul(vec4(lok.add(vec3(0, 0, 0.35)), 1)).xyz.toVar();
    const uv = vec2(c.x, odw(c.y)).toVar(), brzeg = min(min(uv.x, uv.y), min(odw(uv.x), odw(uv.y)));
    If(U.silaCienia.greaterThan(0).and(brzeg.greaterThan(0.004)).and(c.z.lessThan(1)).and(c.z.greaterThan(0)), () => {
      wynik.assign(mix(1, cien.czytaj(uv, c.z.sub(cien.zapas ?? 0.0006)), U.silaCienia.mul(smoothstep(0.004, 0.03, brzeg))));
    });
    return wynik;
  });

  /** Czy grunt planety zasłaniałby tu ścięty taras domu: oczko oznaczone w kanale A, a punkt leży w głębi zabudowy, więc zakrywają go jej siatki. */
  const podTarasem = (xy, d) => kanalA(xy).lessThan(0).and(d.lessThan(-0.7));
  /**
   * Maska gruntu planety, prawda poza wycięciem pod tarasem: to samo co `Discard` w `gleba`. Gdy karta nie nadąża, grunt rysuje się w mniejszej rozdzielczości
   * i jego odczyt nie zna odrzuconych pikseli, więc bez maski na tarasach leży czarna płachta w miejscu dawnego zbocza.
   */
  const pozaTarasem = Fn(() => {
    const widac = float(1).toVar(), lok = cameraWorldMatrix.mul(vec4(positionView, 1)).xyz.toVar();
    If(wZasiegu(lok), () => { const q = doMiasta(lok).xy.toVar(); If(kanalA(q).lessThan(0), () => { If(podTarasem(q, odleglosc(q)), () => { widac.assign(0); }); }); });
    return widac.greaterThan(0.5);
  })();
  /** Barwa i światło gruntu: bez łąki i cienia koron pod zabudową, z cieniem budynków. */
  function gleba({ lok, barwa }) {
    const znika = float(0).toVar();
    If(wZasiegu(lok), () => { const q = doMiasta(lok).xy.toVar(); znika.assign(podTarasem(q, odleglosc(q)).select(1, 0)); });
    Discard(znika.greaterThan(0.5));
    const zielen = float(1).toVar(), slonce = float(1).toVar(), kolor = vec3(barwa).toVar();
    If(wZasiegu(lok), () => {
      const d = odleglosc(doMiasta(lok).xy).toVar();
      zielen.assign(smoothstep(...ROSLINY, d));
      // Ubita ziemia przy samej drodze, zanim zacznie się trawa.
      kolor.assign(mix(vec3(0.155, 0.128, 0.094).mul(barwa.g.mul(0.9).add(0.72)), kolor, smoothstep(-2, 6, d)));
      if (wSloncu) slonce.assign(wSloncu(lok));
    });
    return { barwa: kolor, rosliny: zielen, slonce, niebo: float(1), zar: vec3(0) };
  }

  /** Dokłada miasto do haków lądowania. Pola, których miasto nie zna, zostają te same obiekty. */
  function haki(ladowisko) {
    const dawnyGrunt = ladowisko.grunt, dawneRosliny = ladowisko.rosliny, dawneKamienie = ladowisko.kamienie;
    return Object.assign(ladowisko, {
      grunt: (lok, v) => grunt(dawnyGrunt(lok, v), v),
      // Najpierw miasto, bo lądowanie chowa rośliny pod ziemię, a wyrównanie podniosłoby je z powrotem.
      rosliny: (lok, zapas) => { rosliny(lok, zapas); dawneRosliny(lok); },
      kamienie: lok => { rosliny(lok, 1); dawneKamienie(lok); },
      gleba
    });
  }

  let t = 1, poprzednia = null;
  const pol = THREE.DataUtils.toHalfFloat;
  /** Kanał A oczka `o`. */
  const wartoscA = o => pol((pole.wDzialce[o] || zasieg) * (pole.sciete[o] ? -1 : 1));
  /** Po zmianie pola: obraz przechodzi od tego, co widać teraz, do nowego kształtu. */
  function wyslij() {
    const r = pole.ramka;
    if (!r) return;
    const zPol = THREE.DataUtils.fromHalfFloat, u = U.przejscie.value;
    // Dawny i obecny kształt różnią się tylko tam, gdzie sięgała poprzednia zmiana, więc reszty dwóch milionów oczek się nie rusza.
    const q = poprzednia ?? r;
    for (let j = q[1]; j <= q[3]; j++) for (let i = q[0], a = 4 * (j * N + i); i <= q[2]; i++, a += 4) {
      const bylo = dane[a + 1];
      if (dane[a] !== bylo) dane[a] = u >= 1 ? bylo : pol(zPol(dane[a]) * (1 - u) + zPol(bylo) * u);
    }
    for (let j = r[1]; j <= r[3]; j++) for (let i = r[0], o = j * N + i; i <= r[2]; i++, o++) { dane[4 * o + 1] = pol(pole.d[o]); dane[4 * o + 2] = pol(pole.r[o]); dane[4 * o + 3] = wartoscA(o); }
    pole.sloty.forEach((q, nr) => { if (q) { dzialki[2 * nr].set(q.x, q.y, q.cs, q.sn); dzialki[2 * nr + 1].set(q.hx, q.hy, q.z, 0); } });
    // Przerwane przejście zostawia w `R` mieszankę, więc następna zmiana musi objąć oba prostokąty.
    poprzednia = u >= 1 || !poprzednia ? r.slice() : [Math.min(q[0], r[0]), Math.min(q[1], r[1]), Math.max(q[2], r[2]), Math.max(q[3], r[3])];
    tekstura.needsUpdate = true;
    if (pole.zmianaWysokosci) wysokosci.needsUpdate = true;
    pole.ramka = null;
    t = 0;
    U.przejscie.value = 0;
  }
  /** Tarasy domów po zmianie: oczka, pod którymi grunt planety znika (kanał A ujemny). */
  function wyslijTarasy() {
    const r = pole.ramkaTarasow;
    if (!r) return;
    for (let j = r[1]; j <= r[3]; j++) for (let i = r[0], o = j * N + i; i <= r[2]; i++, o++) dane[4 * o + 3] = wartoscA(o);
    pole.ramkaTarasow = null;
    tekstura.needsUpdate = true;
  }
  /** Od razu, bez dochodzenia (start, wczytanie miasta). */
  function odRazu() { wyslij(); t = 1; U.przejscie.value = 1; }
  function klatka(dt) {
    if (t >= 1) return;
    t = Math.min(1, t + dt / PRZEJSCIE);
    U.przejscie.value = t * t * (3 - 2 * t);
  }
  return { haki, pozaTarasem, U, tekstura, wysokosci, wyslij, wyslijTarasy, odRazu, klatka, wSloncu };
}
