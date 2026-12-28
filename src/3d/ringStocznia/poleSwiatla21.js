// ŚWIATŁO RINGU NA OKRĘCIE: odczyt wypieku `src/game/ringStocznia/poleSwiatla21.js` na karcie (jedna tekstura 3D) i światło miasta
// z planu. Lampy bram, neony, okna i szyldy świecą na kadłub z tej strony, z której są, a pod dachem gaśnie niebo.
//
//   const S = poleRingu(rel, lum) raz na piksel, w głównym stosie materiału; `rel` — punkt względem oka w osiach sceny (`pozycjaWzglOka`),
//                                 `lum` — ile Słońca widać zza planet: w dzień miasto gasi latarnie, a jego blask daje `odbiteSlonce`
//   S.natezenie(n)                → vec3, natężenie / π dla normalnej n [osie sceny]: mnoży się wprost przez barwę powierzchni
//   S.jasnosc(d)                  → vec3, jasność widziana w kierunku d (odbicie w lakierze)
//   S.niebo(n, poza)              → 0…1, ile nieba widzi powierzchnia; S.nieboKu(d, poza) — czy niebo widać w kierunku d. `poza` — ile go widać według
//                                   cieni brył: to zostaje za skrajem pola (domyślnie całe niebo), przejście liczy się raz, tutaj
//   S.jest                        → 0…1, 0 poza ringiem: wtedy światło jest zerowe
//
// Materiały okrętów powstają PRZED modułem ringu, więc tekstury istnieją od importu (zastępcze 1 × 1 × 1) i `wczytajPoleRingu` podmienia
// tylko ich wartości. Bez pliku `jest` = 0. AGENT: `ustawPoleRingu` co klatkę, z kamerą tego renderu, przed rysunkiem.
import * as THREE from 'three/webgpu';
import { If, clamp, dot, float, floor, int, ivec2, log2, max, mix, pow, renderGroup, smoothstep, sqrt, texture, texture3D, textureLoad, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { maybeGunzip } from '../planetGen/planetGenFiles.js';
import { BLOKOW21, POLE21, blokPola21, sprawdzPole21 } from '../../game/ringStocznia/poleSwiatla21.js';
import { PLAN_TN, glebiaWyspy21 } from '../../game/ringStocznia/dzielnice21.js';
import { ZRODLA } from '../swiatloZrodel.js';

const shared = (v, typ) => uniform(v, typ).setGroup(renderGroup);
const { NX, NY, NZ, OS_Y, OS_Z, GRANICA, ZAKRES } = POLE21;
const PRZESEL = 64;                       // przęsła w tabeli wokół oka (±60 km)
const ZA_MIASTEM = [PLAN_TN.pancerz + 2600, PLAN_TN.pancerz - 400];      // [m od osi kanału] od strony planety miasto zamyka pancerz: za nim ulic nie widać

/** Strojenie. Jasność w polu jest taka jak na ekranie, więc 1 znaczy: ring oświetla okręt tak samo jak sam siebie. */
export const POLE_RINGU = Object.freeze({
  mocOpraw: shared(2.2),                  // lampy portu, bram i kanału; 1,3 zostawiało ciemny pancerz w doku i kanale czarny na tle jasnych ścian
  // Bursztynowe lampy barwiły biały pancerz na jednolity żółty, choć na ekranie ich ściany są prawie białe (krzywa tonów zdejmuje nasycenie z jasnych
  // miejsc, a z kadłuba w półcieniu nie): 1 — barwa lamp z modelu, 0 — szarość
  nasycenie: shared(.62),
  dok: shared(1),                         // × lampy, gdy stanowisko doku zapala nad okrętem swoje pasy pracy (`src/gra/dok/modul.js`) …
  dokGdzie: shared(new THREE.Vector4(0, 0, 0, 1)),      // … tylko w tym stanowisku: miejsce względem oka i promień [m]
  mocMiasta: shared(4.5),                 // miasto od spodu nocą (kanał B planu)
  odbite: shared(.2),                     // Słońce odbite od brył ringu: barwa ścian (ok. .35) × oświetlona część otoczenia (ok. .6); przy .075 spód kadłuba nad jasnym miastem był czarny
  /** Oko: xy = kierunek od środka ringu, z = odległość oka od środka, w = promień osi kanału. */
  oko: shared(new THREE.Vector4(1, 0, 1, 1)),
  /** x = bok oka od osi kanału, y = wysokość, z = miejsce oka w tabeli przęseł [przęsła], w = długość przęsła (0 — pola nie ma). */
  miejsce: shared(new THREE.Vector4(0, 0, 0, 0)),
  /** Plan miasta: x = miejsce oka wzdłuż planu [m planu], y = skala okresu, z = 1, gdy mapa jest, w = 1 dla wysp. */
  plan: shared(new THREE.Vector4(0, 1, 0, 0))
});

function objetosc(nazwa, dane, x, y, z) {
  const t = new THREE.Data3DTexture(dane, x, y, z);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = false; t.unpackAlignment = 1;
  t.name = nazwa; t.needsUpdate = true;
  return t;
}
const CZESCI = 4;                         // jasność i niebo, potem kierunki: wzdłuż ringu, na zewnątrz, w górę
const wezelPola = texture3D(objetosc('pole ringu 21 (puste)', Uint8Array.of(0, 0, 0, 255, 128, 128, 128, 128, 128, 128, 128, 128, 128, 128, 128, 128), CZESCI, 1, 1));
const daneTabeli = new Uint8Array(4 * PRZESEL), tabela = new THREE.DataTexture(daneTabeli, PRZESEL, 1, THREE.RGBAFormat, THREE.UnsignedByteType);
tabela.minFilter = tabela.magFilter = THREE.NearestFilter; tabela.generateMipmaps = false; tabela.name = 'pole ringu 21: bloki przęseł'; tabela.needsUpdate = true;
const wezelTabeli = textureLoad(tabela, ivec2(0, 0));
const pustyPlan = new THREE.DataTexture(new Uint8Array(4), 1, 1, THREE.RGBAFormat, THREE.UnsignedByteType);
pustyPlan.wrapS = THREE.RepeatWrapping; pustyPlan.magFilter = THREE.LinearFilter; pustyPlan.minFilter = THREE.LinearMipmapLinearFilter; pustyPlan.generateMipmaps = true;
pustyPlan.name = 'pole ringu 21: plan (pusty)'; pustyPlan.needsUpdate = true;
const wezelPlanu = texture(pustyPlan, vec2(0));

/** Wypiek z pliku → karta (18 MB). `bajty` — plik (testy); bez niego z sieci. Rzuca, gdy plik jest z innego układu bloków. */
export async function wczytajPoleRingu(bajty = null, { zostaw = false } = {}) {
  if (!bajty) {
    const r = await fetch(new URL('../../../assets/terra-nova/pole-swiatla-21.bin', import.meta.url));
    if (!r.ok) throw new Error('pole-swiatla-21.bin ' + r.status);
    bajty = new Uint8Array(await r.arrayBuffer());
  }
  const { dane } = sprawdzPole21(await maybeGunzip(bajty)), stara = wezelPola.value, t = wezelPola.value = objetosc('pole ringu 21', dane, CZESCI * NX, NY, NZ * BLOKOW21);
  if (!zostaw) t.onUpdate = () => { t.image.data = null; };        // po wysyłce kopia na stronie jest zbędna
  stara.dispose();
  stan.jest = true;
  return dane;
}
/** Mapa planu miasta (`wczytajDzielnice21`, kanał B — światło ulic i okien). null — bez miasta. */
export function ustawPlanPola(mapa) { wezelPlanu.value = mapa || pustyPlan; stan.plan = !!mapa; }

const stan = { jest: false, plan: false, baza: NaN, orbita: null };
export const stanPola = stan;
/**
 * Raz na klatkę. `x, y, z` — oko względem środka ringu [m, double], `o` — orbita ringu, `u` — `rozwiniecie21(o)`. Bez argumentów
 * gasi pole (ring schowany). Tabela bloków przepisuje się tylko przy zmianie przęsła.
 */
export function ustawPoleRingu(x, y, z, o = null, u = null) {
  const P = POLE_RINGU, M = P.miejsce.value;
  if (!stan.jest || !o) { if (M.w) M.set(0, 0, 0, 0); return; }
  const R = Math.sqrt(x * x + y * y), luk = (o.kat - Math.atan2(y, x)) * o.r, s = luk / o.krok, k = Math.floor(s), baza = k - PRZESEL / 2;
  if (baza !== stan.baza || o !== stan.orbita) {
    stan.baza = baza; stan.orbita = o;
    for (let i = 0; i < PRZESEL; i++) {
      daneTabeli[4 * i] = blokPola21(o, baza + i) + 1;
      if (u?.plaski) {
        // Dwa wolne kanały istniejącej tabeli: dokąd sięga łuna ulic na początku i końcu przęsła.
        daneTabeli[4 * i + 1] = Math.round(glebiaWyspy21(o, (baza + i) * o.krok) * 255 / PLAN_TN.W);
        daneTabeli[4 * i + 2] = Math.round(glebiaWyspy21(o, (baza + i + 1) * o.krok) * 255 / PLAN_TN.W);
      }
    }
    tabela.needsUpdate = true;
  }
  P.oko.value.set(x / R, y / R, R, o.r);
  M.set(R - o.r, z, s - baza, o.krok);
  const okres = PLAN_TN.L * (u?.skala ?? 1);
  P.plan.value.set((luk - okres * Math.floor(luk / okres)) / (u?.skala ?? 1), u?.skala ?? 1, stan.plan && u ? 1 : 0, u?.plaski ? 1 : 0);
}

// Zmienna o stałym typie przypisana w miejscu (pułapki 29 i 40).
const zm = (w, v = float(0).toVar()) => { v.assign(w); return v; };
const v3 = () => vec3(0).toVar();
const numer = (W, x) => [0, 1, 2].reduce((n, i) => n.add(clamp(x.sub(W[i][0]).div(W[i + 1][0] - W[i][0]), 0, 1).mul(W[i + 1][1] - W[i][1])), float(0));

/** Mnożnik lamp stanowiska doku w punkcie `rel` (względem oka): 1 poza stanowiskiem, w którym stoi okręt. */
export const mocDoku = (rel) => { const P = POLE_RINGU, d = rel.sub(P.dokGdzie.xyz); return mix(float(1), P.dok, smoothstep(.75, 1, sqrt(dot(d, d)).div(P.dokGdzie.w)).oneMinus()); };
/** Barwa światła lamp na kadłubie: ta sama luminancja, mniejsze nasycenie. */
export const barwaLamp = (e) => { const x = zm(e, v3()); return mix(vec3(dot(x, vec3(.2126, .7152, .0722))), x, POLE_RINGU.nasycenie); };
/** Odczyt pola w punkcie. Wołać raz, w głównym stosie fragmentu. Przy przełączniku „dawne” i poza ringiem — jedna gałąź i nic. */
export function poleRingu(rel, lum = float(0)) {
  const P = POLE_RINGU, jest = float(0).toVar(), c = v3(), mx = v3(), my = v3(), mz = v3(), niebo = vec4(1, 0, 0, 0).toVar(), miasto = v3(), nadMiastem = float(0).toVar(), wTabeli = float(0).toVar();
  // osie pola w scenie: wzdłuż ringu, na zewnątrz, w górę (z miejsca oka; do granic tabeli obrót to pół stopnia)
  const wOsiach = (n) => vec3(n.x.mul(P.oko.y).sub(n.y.mul(P.oko.x)), n.x.mul(P.oko.x).add(n.y.mul(P.oko.y)), n.z);
  If(P.miejsce.w.mul(ZRODLA.nowe).greaterThan(0), () => {
    const a = zm(rel.x.mul(P.oko.x).add(rel.y.mul(P.oko.y))), b = zm(rel.x.mul(P.oko.y).sub(rel.y.mul(P.oko.x))), q = zm(b.div(P.oko.z.add(a)));
    const wzdluz = zm(P.oko.w.mul(q).mul(q.mul(q).div(-3).add(1))), bok = zm(P.miejsce.x.add(a).add(b.mul(.5).mul(q))), z = zm(P.miejsce.y.add(rel.z));
    // skraj siatki: ku miastu światło przejmuje plan, w górę lampy gasną, a w kosmos świeci czoło bramy, coraz słabiej z odległością
    const daleko = zm(max(bok.sub(OS_Y[3][0]), 0).div(GRANICA.kosmos).add(1));
    const zas = zm(smoothstep(OS_Y[0][0], OS_Y[0][0] + GRANICA.miasto, bok).mul(smoothstep(GRANICA.koniec - 8000, GRANICA.koniec, bok).oneMinus()).div(daleko.mul(daleko))
      .mul(smoothstep(OS_Z[3][0] - GRANICA.gora, OS_Z[3][0], z).oneMinus()).mul(smoothstep(OS_Z[0][0], OS_Z[0][0] + GRANICA.dol, z)));
    const s = zm(P.miejsce.z.add(wzdluz.div(P.miejsce.w)));
    wTabeli.assign(smoothstep(0, 4, s).mul(smoothstep(PRZESEL - 4, PRZESEL, s).oneMinus()));
    If(zas.greaterThan(0), () => {
      const k = zm(floor(s));
      If(s.greaterThan(0).and(s.lessThan(PRZESEL)), () => {
        const blok = zm(wezelTabeli.sample(ivec2(int(k), 0)).setSampler(false).x.mul(255).sub(1));
        If(blok.greaterThan(-.5), () => {
          // środek pierwszego i ostatniego punktu leży na granicach przęsła, więc sąsiedni blok ani sąsiednia część nie wchodzą do próbki
          const u = zm(vec3(s.sub(k).mul(NX - 1).add(.5).div(CZESCI * NX), numer(OS_Y, bok).add(.5).div(NY), numer(OS_Z, z).add(.5).add(blok.mul(NZ)).div(NZ * BLOKOW21)), v3());
          const [t0, t1, t2, t3] = [0, 1, 2, 3].map((i) => { const t = vec4(0).toVar(); t.assign(wezelPola.sample(u.add(vec3(i / CZESCI, 0, 0))).level(0)); return t; });
          jest.assign(zas);
          c.assign(t0.rgb.mul(t0.rgb).mul(ZAKRES).mul(zas));
          mx.assign(t1.rgb.mul(2).sub(1).mul(c)); my.assign(t2.rgb.mul(2).sub(1).mul(c)); mz.assign(t3.rgb.mul(2).sub(1).mul(c));
          niebo.assign(vec4(t0.a, vec3(t1.a, t2.a, t3.a).sub(.5).mul(.5)));
        });
      });
    });
    // miasto pod okrętem: natężenie z mapy planu, tym bardziej rozmyte, im wyżej leci
    const h = zm(z.sub(PLAN_TN.poziom)), wGlab = zm(float(PLAN_TN.brzeg).sub(bok));
    If(P.plan.z.greaterThan(.5).and(wGlab.greaterThan(-3000)).and(h.greaterThan(0)).and(h.lessThan(16000)), () => {
      const nad = zm(smoothstep(-3000, 1500, wGlab).mul(smoothstep(5000, 16000, h).oneMinus()).mul(smoothstep(ZA_MIASTEM[1], ZA_MIASTEM[0], bok)).mul(wTabeli));
      const uv = zm(vec2(P.plan.x.add(wzdluz.div(P.plan.y)).div(PLAN_TN.L), clamp(wGlab, 300, 9000).div(PLAN_TN.W)), vec2(0).toVar());
      const swiatlo = wezelPlanu.sample(uv).level(clamp(log2(max(h, 60).mul(2 / 9)), 2, 9)).b;
      miasto.assign(vec3(1, .62, .3).mul(swiatlo).mul(nad).mul(P.mocMiasta).mul(mix(float(1), float(.2), clamp(lum, 0, 1))));
      If(P.plan.w.greaterThan(.5).and(wTabeli.greaterThan(0)), () => {
        const k = zm(floor(s)), pas = zm(wezelTabeli.sample(ivec2(int(k), 0)).setSampler(false).yz, vec2(0).toVar());
        const glebia = mix(pas.x, pas.y, s.sub(k)).mul(PLAN_TN.W);
        miasto.mulAssign(smoothstep(0, 1800, glebia.sub(max(0, wGlab))));
      });
      nadMiastem.assign(nad);      // grunt miasta zasłania dolną półkulę tam, gdzie siatka pola już się skończyła
    });
  });
  // Kierunek osobno dla każdej barwy: `udzial` — jak bardzo światło idzie z jednej strony, `ku(n)` — 0…1, ile n patrzy w tę stronę.
  const dl = zm(sqrt(mx.mul(mx).add(my.mul(my)).add(mz.mul(mz)).add(1e-12)), v3()), udzial = zm(clamp(dl.div(max(c, 1e-6)), 0, 1), v3());
  const ku = (n) => clamp(mx.mul(n.x).add(my.mul(n.y)).add(mz.mul(n.z)).div(dl).mul(.5).add(.5), 1e-4, 1);
  const lampy = zm(P.mocOpraw.mul(mocDoku(rel)));
  const widokNieba = (k, sila, poza) => mix(mix(float(1), clamp(k.z.mul(.25 * sila).add(.5), 0, 1), nadMiastem).mul(poza), clamp(dot(niebo.yzw, k).mul(sila).add(niebo.x), 0, 1), jest);
  return {
    jest,
    natezenie: (n) => { const L = zm(wOsiach(n), v3()); const k = udzial.mul(2).add(1), a = udzial.oneMinus().div(udzial.add(1)); return barwaLamp(c.mul(a.add(a.oneMinus().mul(k.add(1)).mul(pow(ku(L), k)))).mul(lampy)).add(miasto.mul(L.z.mul(-.5).add(.5))); },
    jasnosc: (d) => { const L = zm(wOsiach(d), v3()); const k = udzial.mul(udzial).mul(7).add(1), a = udzial.oneMinus().div(udzial.mul(2).add(1)); return barwaLamp(c.mul(a.add(a.oneMinus().mul(k.add(1)).mul(pow(ku(L), k)))).mul(lampy)).add(miasto.mul(smoothstep(-.2, .1, L.z).oneMinus())); },
    niebo: (n, poza = float(1)) => widokNieba(zm(wOsiach(n), v3()), 2, poza),
    nieboKu: (d, poza = float(1)) => widokNieba(zm(wOsiach(d), v3()), 3, poza),
    /** Słońce odbite od brył ringu i ulic miasta: `V` — cień planet w tym miejscu, `okolica` — ile otoczenia stoi w Słońcu. */
    odbiteSlonce: (n, slonce, V, okolica) => {
      const bryly = zm(widokNieba(zm(wOsiach(n), v3()), 2, float(1)).oneMinus());
      return slonce.mul(V).mul(vec3(1, .9, .78)).mul(P.odbite).mul(bryly).mul(sqrt(clamp(okolica, 0, 1))).mul(1 / Math.PI);
    }
  };
}
