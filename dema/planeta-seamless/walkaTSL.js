// ŚWIATŁO WALKI NA POWIERZCHNI PLANETY: wybuchy, błyski luf, pociski i reflektory okrętów świecą na grunt, rośliny, wodę, skały
// i zabudowę. Wzór i strojenie są wspólne z ringiem (`src/3d/swiatloWalki.js`), tu jest tylko układ planety i to, czego ring nie
// ma: liście przepuszczające światło, tafla wody i cień wzgórz (`cienWzgorz.js`).
//
// UKŁAD: materiały planety liczą w osiach stycznych pod okiem (wschód, północ, góra; oko w (0, 0, u.wys), metry = jednostki sceny).
// Siatka świateł ma osie sceny i początek przy okręcie, więc tu obraca się położenie i normalną (`klatka` co klatkę).
//
// AGENT: `uniformy.walka` ustaw przed pierwszym rysunkiem (klej `src/gra/planeta21/obraz.js`), jak `zOrbity`: ciała `Fn` budują się dopiero
// wtedy. Bez niego (dema, testy) kod shaderów jest taki jak przed dodaniem światła.
import { Matrix4, Vector3 } from 'three/webgpu';
import { cameraWorldMatrix, clamp, dot, float, max, min, mix, modelWorldMatrix, normalize, pow, positionView, reflect, renderGroup, smoothstep, uniform, varyingProperty, vec3, vec4 } from 'three/tsl';
import { ZMIENNYCH_WALKI, kierunkiWalki, naBryle, natezenieWalki, walkaNa, walkaZKierunkow } from '../../src/3d/swiatloWalki.js';

/** Bramka z przełącznika F2 „Światło wybuchów na planetach”: 0 — dawny obraz, człon się nie liczy. */
export const MOC_WALKI = uniform(1).setName('walkaPlanetyMoc').setGroup(renderGroup);

/** Narzędzia: `cien` false wyłącza sam cień wzgórz (pomiar, porównanie zrzutów). */
export const USTAWIENIA_WALKI = { cien: true };

const os = nazwa => uniform(new Vector3()).setName(nazwa).setGroup(renderGroup);
const E = os('walkaPlanetyE'), N = os('walkaPlanetyN'), Z = os('walkaPlanetyZ');
// Oko w układzie siatki świateł, dla kerneli.
const OKO = os('walkaPlanetyOko');
/** Wektor z osi stycznych planety w osie sceny. */
const naScene = v => E.mul(v.x).add(N.mul(v.y)).add(Z.mul(v.z));

// Zbocze odwrócone od wybuchu zostaje ciemne, ale nie czarne jak atrament: tyle światła oddaje oświetlony teren dookoła.
const ODBITE = 0.075;
// Natężenie, przy którym zaczyna się sufit. Planeta jest jasna po horyzont (pył Luny, piasek, śnieg), więc bomba, która na ringu
// tylko rozświetla ulicę, tutaj robiła z całego kadru białą kartkę.
const NAJJASNIEJ = 3.4;
const bezKartki = w => { const x = max(w.x, max(w.y, w.z)).div(NAJJASNIEJ).toVar(), x2 = x.mul(x); return w.div(x2.mul(x2).add(1).sqrt().sqrt()).toVar(); };
// Liść świecony od tyłu jest jaśniejszy niż kora: część światła przechodzi na wylot.
const lisc = mu => max(0, mu.mul(0.85).add(0.15)).add(max(0, mu.negate()).mul(0.34));
// Źdźbła stoją pionowo, więc błysk przy samym horyzoncie nadal je oświetla.
const zdzblo = mu => max(0, mu.mul(0.55).add(0.45));
// Barwny błysk na barwnej powierzchni wychodzi neonowy (zieleń pod turkusem, żółta trawa pod bombą). Ring ma szare ulice i tego
// nie pokazał, więc planeta oddaje błyskowi barwę spokojniejszą niż w Słońcu.
const spokojna = (barwa, ile) => mix(vec3(dot(barwa, vec3(0.27, 0.62, 0.11))), barwa, ile);

/** Światło z wierzchołka do piksela. */
const varyingi = () => Array.from({ length: ZMIENNYCH_WALKI }, (_, i) => varyingProperty('vec4', 'vWalka' + i));

/** `grid` — `Core3D.fx.grid`, `u` — uniformy sceny planety (`wys`), `wzgorza` — `cienWzgorz(…)` albo null. `v` podaje tylko test. */
export function walkaPlanety(grid, u, wzgorza = null, v = varyingi()) {
  const m = new Matrix4();
  const wzgledemOka = lok => naScene(lok.sub(vec3(0, 0, u.wys)));
  const swiatlo = (lok, n) => natezenieWalki(grid, { N: naScene(n), rel: wzgledemOka(lok), moc: MOC_WALKI, odbite: ODBITE, cien: wzgorza?.hak() ?? null });
  const na = (surowa, w, reszta, ile = 0.8) => {
    const barwa = spokojna(surowa, ile).toVar();
    return barwa.mul(walkaNa(barwa, bezKartki(w), reszta, 1));
  };
  return {
    wzgorza,
    /** Co klatkę: obrót grupy sceny planety (osie styczne → scena). */
    klatka(obrot) {
      m.makeRotationFromQuaternion(obrot).extractBasis(E.value, N.value, Z.value);
    },
    /** W kroku efektów, po siatce świateł i przed gruntem: mapa cienia wzgórz. `oko` — położenie w scenie. */
    cienie: (renderer, oko, dt) => !!wzgorza && (MOC_WALKI.value > 0 && USTAWIENIA_WALKI.cien ? wzgorza.krok(renderer, grid, oko, u.wys.value, E.value, N.value, Z.value, dt, u.baza?.value) : (wzgorza.zgas(), false)),
    /** W wierzchołku gruntu, roślin, ruin i maszyn: światło klatki dla piksela, `lok` — gotowe położenie wierzchołka. */
    wierzcholek: lok => kierunkiWalki(grid, { rel: wzgledemOka(lok).toVar(), moc: MOC_WALKI, cien: wzgorza?.hak() ?? null }, v),
    /**
     * To samo w kernelu, raz na kępę albo drzewo (`trawa.js`, `gestyLas.js`): tam jeden rysunek ma miliony wierzchołków.
     * Zwraca cztery zmienne do zapisania w buforze. Wierzchołek składa z nich światło (`rosliny`, `zrodlo`) albo oddaje je pikselowi (`przekaz`).
     */
    kepa(lok) {
      const cel = Array.from({ length: ZMIENNYCH_WALKI }, () => vec4(0).toVar());
      kierunkiWalki(grid, { rel: wzgledemOka(lok).toVar(), moc: MOC_WALKI, cien: wzgorza?.hak() ?? null, oko: OKO }, cel);
      return cel;
    },
    /** Czy na kępę albo drzewo cokolwiek pada. Reflektor okrętu pali się stale, a oświetla kilka drzew z kilkudziesięciu tysięcy. */
    pada: z => { const c = z[0].xyz.add(z[2].xyz); return max(c.x, max(c.y, c.z)).greaterThan(0.002); },
    /** Raz na klatkę przed kernelami z `kepa`, po siatce świateł i cieniu wzgórz. `oko` — w scenie. Zwraca false, gdy nic nie świeci. */
    wKernelu(oko) {
      OKO.value.set(oko.x - grid.originX, oko.y - grid.originY, oko.z);
      return MOC_WALKI.value > 0 && grid.count > 0;
    },
    /** Światło z bufora (`kepa`) dla piksela, `razy` — ile jaśniej niż w miejscu, z którego je policzono. */
    przekaz(z, razy = 1) {
      v[0].assign(vec4(z[0].xyz.mul(razy), z[0].w)); v[1].assign(z[1]); v[2].assign(vec4(z[2].xyz.mul(razy), 0)); v[3].assign(z[3]);
    },
    /** Skała, ściana, kamień: `reszta` — jasność tego miejsca bez walki, `zWierzcholka` — światło policzone w `wierzcholek`. */
    bryla: ({ lok, n, barwa, reszta, zWierzcholka = false }) =>
      na(barwa, zWierzcholka ? walkaZKierunkow(v, { N: naScene(n), odbite: ODBITE }) : swiatlo(lok, n), reszta),
    /**
     * Drzewo i trawa, ze światłem z `wierzcholek`: zasłaniają się po kilka razy i pętla w pikselu kosztowała 0,3–0,4 ms.
     * `n` null — źdźbła na płaskim; `zdzbla` — źdźbła na stoku `n`; `liscie` 0…1 — ile powierzchni to liść (reszta kora);
     * `zrodlo` — cztery wartości z `kepa` zamiast światła z wierzchołka.
     */
    rosliny({ n = null, barwa, reszta, liscie = 1, zdzbla = !n, zrodlo = v }) {
      const padanie = zdzbla ? zdzblo : mu => mix(max(0, mu), lisc(mu), liscie);
      return na(barwa, walkaZKierunkow(zrodlo, { N: naScene(n ?? vec3(0, 0, 1)), padanie, odbite: ODBITE }), reszta, 0.7);
    },
    /**
     * Grunt i woda, ze światłem z `wierzcholek`. `woda` — udział tafli w pikselu, `fala` — jej normalna, `ray` — kierunek od oka, `piksel` — bok piksela [m].
     * Odblask jest szeroki, bo fale mniejsze od piksela rozciągają kulę ognia w smugę. Odbić otoczenia tu nie ma.
     * `laka` — ile piksela zajmuje łąka: świeci jak źdźbła, które stoją na niej bliżej oka.
     */
    grunt({ n, barwa, reszta, woda = null, fala, ray, piksel, laka = null }) {
      const padanie = laka ? { padanie: mu => mix(naBryle(mu), zdzblo(mu), laka) } : null;
      const swiatlo = opcje => walkaZKierunkow(v, { N: naScene(n), odbite: ODBITE, ...padanie, ...opcje });
      if (!woda) return na(barwa, swiatlo(), reszta);
      // Zmarszczki drobniejsze od piksela gasną w normalnej razem z nim, inaczej smuga układa się w kratkę ich tekstury.
      const smuga = vec3(0).toVar(), tafla = normalize(mix(fala, vec3(0, 0, 1), smoothstep(0.02, 0.9, piksel).mul(0.85)));
      const w = swiatlo({ odblask: { kierunek: naScene(reflect(ray, tafla)), wykladnik: mix(30, 9, smoothstep(0.2, 16, piksel)), wynik: smuga } });
      const mu = clamp(dot(ray.negate(), fala), 0, 1), fresnel = pow(float(1).sub(mu), 5).mul(0.95).add(0.05);
      return na(barwa, w, reszta).add(min(smuga.mul(fresnel), vec3(2.4)).mul(woda));
    },
    /** Bryła w własnym układzie siatki, bez osi stycznych (wnętrze gryzu): normalna w osiach siatki. */
    siatka: ({ n, barwa, reszta }) => na(barwa, natezenieWalki(grid, { N: normalize(modelWorldMatrix.mul(vec4(n, 0)).xyz),
      rel: cameraWorldMatrix.mul(vec4(positionView, 0)).xyz, moc: MOC_WALKI, odbite: ODBITE }), reszta)
  };
}
