// City builder — TABELE: klasy dróg, które gracz kładzie, typy stref (głębokość pasa, sposób zabudowy, barwa pędzla),
// cytadela (cokół z czterema bramami i początkami dróg), ronda gracza, zakręty i przejścia klas, katalog brył stawianych
// w strefach (wymiary z gotowych modeli:
// elementy pierzei `lz-pz-…` i wieże `ccg-wieza-…` kupionego generatora, kwartały starego zestawu `kwartal-…`).
// Czysty JS (przeglądarka i Node), bez three, DOM i Math.random.
//
// Rozstrzygnięcia sesji (etap 1, nie decyzje użytkownika):
//  - POZIOM strefy = sufit z klasy drogi: dojazd 1, ulica 2, aleja 3, arteria 4 (`poziomyZabudowy.js`: 1 niska, 2 średnia,
//    3 wysoka, 4 MEGA);
//  - GŁĘBOKOŚĆ strefy liczy się od krawędzi drogi (chodnika) i wynika z malowanych KOMÓREK (`KOMORKI`: do 6 rzędów po
//    26 m = 156 m — rząd kamienic 23 m z podwórkiem, wieże do 76 m, działki kwartałów 224 × 154 m frontem do drogi);
//  - handlowa i przemysłowa stoją na NAJBLIŻSZYCH istniejących modelach (stary zestaw: kwartały neon — niskie bloki
//    z witrynami i halą pod szklanym dachem, kwartały „złom” — place składowe z hangarami i dźwigami). Brakujące bryły:
//    `BRAKUJACE_BRYLY` niżej.
import { KLASY_DROG } from '../cityPlan/grafDrog.js';

const z = (o) => Object.freeze(o);

/** Klasy dróg gracza (kolejność w panelu) i poziom zabudowy z klasy (sufit). */
export const KLASY_BUDOWY = z(['dojazd', 'ulica', 'aleja', 'arteria']);
export const POZIOM_KLASY = z({ dojazd: 1, ulica: 2, aleja: 3, arteria: 4 });
/** Połowa szerokości pasa drogi (oś → krawędź chodnika) [m] — z `KLASY_DROG` (przekroje gruntu: 7, 13, 30, 35). */
export const polSzerokosci = (klasa) => (KLASY_DROG[klasa]?.szer ?? 26) / 2;

/**
 * Typy stref (kolejność w panelu). `barwa` — barwa malowanych komórek (liniowo, 0…1), `kod` — znak typu w malowaniu
 * rzędów (`krawedz.strefy`: [t0, t1, 'mmhh--']). Głębokość strefy wynika z malowanych komórek (do `KOMORKI.rzedy`).
 */
export const TYPY_STREF = z(['mieszkaniowa', 'handlowa', 'przemyslowa', 'biurowa']);
export const STREFY_BUDOWY = z({
  mieszkaniowa: z({ nazwa: 'mieszkaniowa', kod: 'm', sposob: 'luki', grunt: 'trawnik', barwa: z([0.16, 0.62, 0.22]) }),
  handlowa: z({ nazwa: 'handlowa', kod: 'h', sposob: 'dzialki', grunt: 'bruk', barwa: z([0.16, 0.34, 0.85]) }),
  przemyslowa: z({ nazwa: 'przemysłowa', kod: 'p', sposob: 'dzialki', grunt: 'jezdnia', barwa: z([0.85, 0.62, 0.1]) }),
  biurowa: z({ nazwa: 'biurowa', kod: 'b', sposob: 'mieszany', grunt: 'sciezka', barwa: z([0.55, 0.22, 0.8]) })
});
/** Znak komórki niemalowanej w malowaniu rzędów i typ z kodu. */
export const KOD_PUSTY = '-';
export const TYP_KODU = z(Object.fromEntries(TYPY_STREF.map((t) => [STREFY_BUDOWY[t].kod, t])));

/**
 * KOMÓRKI ZABUDOWY przy drogach (decyzja użytkownika 2026-12-07: „Droga - niech spawnuje siatki do budowania zeby mozna
 * bylo klikac je i "wylac" strefe - cos jak w cities skylines czy simcity”): kolumny wzdłuż krawędzi chodnika, `rzedy`
 * rzędów po oczku siatki w głąb (6 × 26 = 156 m: rząd kamienic 23 m i hala 224 × 154 m mieszczą się). `rozciag` — rzędy
 * rozciągają się (albo ściskają) do połowy odstępu krawędzi drogi RÓWNOLEGŁEJ naprzeciw (kierunek ± `rownolegle`°), gdy ta
 * połowa ≤ pełna głębokość × (1 + rozciag): kwartał między dwiema równoległymi drogami zamyka się komórkami bez pasa
 * i bez nakładek. `naroze` [°] — naroże „proste” (90° ± tyle): pierwsze kolumny mają szerokość rzędów drogi poprzecznej
 * (siatki obu dróg w narożu się pokrywają). `promien` [m] — najdalsza droga naprzeciw (promień z krawędzi).
 */
export const KOMORKI = z({ rzedy: 6, rozciag: 0.12, rownolegle: 10, naroze: 12, promien: 430 });

/**
 * ODSTĘP STANDARDOWY osi dwóch równoległych dróg [m]: najmniejsza wielokrotność oczka, przy której kwartał między
 * nimi mieści pełne rzędy obu stron (rzędy rozciągnięte najwyżej o pół oczka na stronę). Ta sama klasa: dojazd i ulica
 * 13 oczek (338 m), aleja i arteria 15 (390 m).
 */
export function odstepStandardowy(klasaA, klasaB = klasaA, oczko = SIATKA.oczko) {
  const s = polSzerokosci(klasaA) + polSzerokosci(klasaB) + 2 * KOMORKI.rzedy * oczko;
  return Math.ceil(s / oczko - 1e-9) * oczko;
}

/**
 * CYTADELA ZASTĘPCZA (prośba użytkownika 2026-12-07: bez ronda — „cztery początki, z których gracz sam pociągnie drogi”,
 * jak megatower z SimCity): COKÓŁ — kwadrat o boku `bok` m ze ściętymi narożami (`sciecie` m wzdłuż boku od rogu),
 * w każdym boku (E, N, W, S) BRAMA — portal o głębokości `glebokoscBramy` m. Z bramy wychodzi POCZĄTEK DROGI: od węzła
 * bramy (w portalu, `glebokoscBramy` m za licem) do węzła `wylot` `dlPoczatku` m przed licem; wolny początek ma klasę
 * `klasa`, podłączony — klasę dołączonej drogi. `wysokosc` — cokół w obrazie (3D).
 */
export const CYTADELA = z({ bok: 280, sciecie: 36, glebokoscBramy: 20, dlPoczatku: 42, klasa: 'ulica', wysokosc: 16, bramy: z(['E', 'N', 'W', 'S']) });
/**
 * SIATKA BUDOWY (decyzja użytkownika 2026-12-07: „musi byc siatka do ktorej drogi przy budowaniu sie snapuja, domyslnie
 * kwadratowa”): kwadratowa siatka świata zakotwiczona w środku cytadeli, osie wzdłuż jej boków; `oczko` [m] = bok
 * komórki zabudowy przy drodze (jedna liczba: rząd kamienic 23 m i hala 154 m głębokości = 6 rzędów po 26 m), końce
 * początków dróg cytadeli w węzłach (140 + 42 = 182 = 7 oczek). W stanie jako dana (`stan.siatka`: początek, kąt,
 * oczko) — inne siatki mogą dojść. `gruba` — co tyle oczek linia grubsza; `blokada` [°] — kierunek drogi bliżej osi
 * siatki albo przekątnej 45° niż tyle zostaje na nią zablokowany.
 */
export const SIATKA = z({ oczko: 26, gruba: 5, blokada: 8 });
/** Kąt kierunku bramy (na zewnątrz cokołu) [rad]. */
export const KAT_BRAMY = z({ E: 0, N: Math.PI / 2, W: Math.PI, S: -Math.PI / 2 });
/** Ronda gracza: koło (promień osi pierścienia) albo elipsa (półosie osi), klasa pierścienia, łuki co `lukStopni`. */
export const RONDA_BUDOWY = z({ kolo: 80, elipsa: z([118, 78]), klasa: 'ulica', lukStopni: 5, zapasWlotu: 30 });

/**
 * Przyciąganie końca drogi do węzła / krawędzi [m], najkrótsza droga [m], krok krzywej swobodnej [m], łuku [m] i jego
 * największy kąt na odcinek [°] (łuk gładki z bliska: przy 5° strzałka zewnętrznej krawędzi alei ≤ 0,1 m).
 */
export const PRZYCIAGANIE = z({ wezel: 22, krawedz: 16, minDroga: 12, krokKrzywej: 12, krokLuku: 10, katLuku: 5 });

/**
 * ZAKRĘTY: węzeł o dwóch ramionach skręcających o ≥ `minKat` [°] dostaje łuk (promień osi wg klasy łuku — węższej
 * z dwóch, najmniej pół pasa + `zapas` m; łuk co ≤ `krok` °), styczny do ramion; łuk z klasą węższego ramienia.
 * Skręt ≥ `maksKat` — zostaje narożnik (zawrotka).
 */
export const ZAKRETY = z({
  minKat: 8, maksKat: 150, krok: 5, zapas: 3,
  promien: z({ dojazd: 25, ulica: 35, aleja: 50, arteria: 60 })
});
/** PRZEJŚCIE KLAS: zwężenie na szerszym ramieniu węzła o dwóch ramionach różnych klas, długość z różnicy jezdni [m]. */
export const PRZEJSCIA = z({ min: 30, maks: 60, naMetr: 2.2, baza: 28 });

/**
 * KATALOG BRYŁ (wymiary z gotowych modeli; strona ładuje pliki o tych nazwach):
 *  - `pierzeje` — elementy pierzei giętej (`lz/spis.json`, rodzaj `pierzeja`): klocek, klasa wysokości (n 4–8 pięter,
 *    w 8–14 z trzonem z ekranami, h smukłe wieże 22–40, m megaramiona 95–140), dl × gl rzutu, front yF, zasięg xMin…xMax;
 *  - `wieze` — wieże kupionego generatora (`ccg/`): rzut obrysu + 1 m (jak `KATALOG_STREF`), wysokość;
 *  - `dzialki` — kwartały starego zestawu (`modele/`): rzut 224 × 154 m (oś x modelu wzdłuż frontu), styl i wysokość;
 *    `przebieg: 1` — zapas stawiany po dużych działkach (wieże „złom” przemysłu).
 */
const pz = (klocek, klasa, dl, gl, yF, xMin, xMax, h) => z({ klocek, klasa, dl, gl, yF, xMin, xMax, h });
export const KATALOG_BUDOWY = z({
  pierzeje: z([
    pz('lz-pz-24-n', 'n', 29.2, 23.2, -11.6, -14.6, 14.6, 31.3), pz('lz-pz-24-w', 'w', 29.2, 23.2, -11.6, -14.6, 14.6, 64.9),
    pz('lz-pz-32-h', 'h', 38.1, 23.66, -11.6, -19.05, 19.05, 136.6), pz('lz-pz-32-n', 'n', 37.2, 23.2, -11.6, -18.6, 18.6, 44.8),
    pz('lz-pz-32-w', 'w', 37.65, 23.2, -11.6, -18.6, 19.05, 86.2), pz('lz-pz-44-h', 'h', 50.13, 24.07, -12.05, -25.08, 25.05, 172.3),
    pz('lz-pz-44-n', 'n', 49.2, 23.2, -11.6, -24.6, 24.6, 42.1), pz('lz-pz-44-w', 'w', 49.2, 23.2, -11.6, -24.6, 24.6, 101),
    pz('lz-pz-60-h', 'h', 66.1, 24.07, -12.02, -33.05, 33.05, 130.9), pz('lz-pz-60-n', 'n', 65.2, 23.2, -11.6, -32.6, 32.6, 40.3),
    pz('lz-pz-60-w', 'w', 65.2, 23.2, -11.6, -32.6, 32.6, 83.4), pz('lz-pz-80-n', 'n', 85.2, 23.2, -11.6, -42.6, 42.6, 43.2),
    pz('lz-pz-80-w', 'w', 85.2, 23.2, -11.6, -42.6, 42.6, 61.3), pz('lz-pz-96-m', 'm', 112.1, 48.1, -24.05, -56.05, 56.05, 445)
  ]),
  // program strefy w układzie z drogami osiedla dla zestawów Terra Novy, które mają własną tabelę; null — program wbudowany w układ
  programOsiedla: (strefa, lv, styl) => (strefa.typ === 'biurowa' && styl === 'terranova-biura' ? OSIEDLE_BIUR_TN[Math.max(1, Math.min(4, lv))] : null),
  wieze: z([
    z({ klocek: 'ccg-wieza-04', dl: 101, gl: 76, h: 211 }), z({ klocek: 'ccg-wieza-03', dl: 79, gl: 33, h: 233 }),
    z({ klocek: 'ccg-wieza-01', dl: 69, gl: 57, h: 235 }), z({ klocek: 'ccg-wieza-02', dl: 59, gl: 50, h: 165 }),
    z({ klocek: 'ccg-wieza-05', dl: 51, gl: 51, h: 293 })
  ]),
  dzialki: z([
    ...[1, 2, 3, 4, 5, 6, 7, 8].map((k) => z({ klocek: `kwartal-0${k}`, styl: 'neon', typ: 'handlowa', dl: 224, gl: 154, h: 48 })),
    ...[1, 2, 3, 4, 5, 6, 7, 8].map((k) => z({ klocek: `kwartal-zlom-0${k}`, styl: 'zlom', typ: 'przemyslowa', dl: 224, gl: 154, h: 37 })),
    // zapas przemysłu (drugi przebieg, gdy plac 224 × 154 m się nie mieści): wieże „złom” — kominy, silosy, dźwigi,
    // rusztowania na płycie 112–140 m (rzut = płyta; ramię dźwigu `-07` wystaje poza nią)
    ...[[1, 132, 344], [2, 120, 227], [3, 116, 270], [4, 124, 305], [5, 140, 243], [6, 132, 380], [7, 124, 319], [8, 112, 197]]
      .map(([k, b, h]) => z({ klocek: `wieza-zlom-0${k}`, styl: 'zlom', typ: 'przemyslowa', dl: b, gl: b, h, przebieg: 1 }))
  ])
});

/**
 * MODELE „Z BLISKA” (2026-12-08; klasy n i w — wszystkie długości, h, MEGA i wieże `ccg` bez nich): element pierzei → model
 * z prawdziwą geometrią i teksturami 2048² z tego samego źródła generatora (ten sam rzut, front i zasięg `luk` co element — podmiana 1:1). Strona pokazuje go od progu zoomu
 * (`dema/budowa-miasta/bliska3D.js`); logika zabudowy go nie widzi (budynki dalej mają `klocek` elementu).
 */
export const MODELE_Z_BLISKA = z(Object.fromEntries(
  ['n', 'w'].flatMap((k) => [24, 32, 44, 60, 80].map((L) => [`lz-pz-${L}-${k}`, `lz-pz-${L}-${k}-b`]))
));

/**
 * ZESTAWY OBRAZU STREF (2026-12-08, zlecenie użytkownika „przenosimy do dema, zobaczmy jak prezentują się w grze”): typ
 * strefy → zestaw → podmiana elementu pierzei na model zestawu (ten sam rzut, front i zasięg `luk` — logika zabudowy
 * dalej stawia elementy `lz-pz-…`, zmienia się tylko obraz). `null` — elementy katalogu bez podmiany. `bliska` — modele
 * „z bliska” zestawu (jak `MODELE_Z_BLISKA`). Pierwszy zestaw na liście jest domyślny.
 *  - mieszkaniowa `terranova` — bloki Terra Novy z WŁASNEGO generatora budynków (`.tmp/blender/generator-budynkow`, przepis
 *    `terranova`; wypiek `.tmp/blender/miasto-tn/`): klasy n i w, wszystkie długości; klasa h (32 / 44 / 60 m) — wieża-żagiel
 *    (`terranova-zagiel`, głębokość 18 m jak blok; wieża na podium i dwie wieże z mostami mają 30–32 m głębokości i w rzucie
 *    elementu h, 24 m, się nie mieszczą); MEGA bez podmiany;
 *  - mieszkaniowa `megamiasto` — dawne kamienice kupionego generatora (`lz-pz-…`).
 */
const ELEMENTY_TN = z(Object.fromEntries([
  ...['n', 'w'].flatMap((k) => [24, 32, 44, 60, 80].map((L) => [`lz-pz-${L}-${k}`, `tn-pz-${L}-${k}`])),
  ...[32, 44, 60].map((L) => [`lz-pz-${L}-h`, `tn-pz-${L}-h`])
]));
/**
 * Zestaw `terranova-nowe` (umowa `tn-1`, 2026-12-08): budowle z generatora BEZ tekstur — siatka z danymi w wierzchołkach i jeden
 * wspólny materiał strony (`dema/budowa-miasta/materialTn.js`), pliki `dema/budynki-miasta/tn2/<nazwa>.glb|json` (węzły `lod0`
 * / `lod1`; eksport `.tmp/blender/miasto-tn/eksport_zestaw.sh`). Na miejsce elementu (klocek) — LISTA wariantów (ziarna
 * i odmiany typów generatora, ten sam rzut; eksporter odrzuca budowlę, która z niego wystaje); wybór — `wariantBudynku`:
 *  - pierzeja `lz-pz-<L>-<n|w>` → bloki `tn-pz-…` (ziarna 1–3 i trzy odmiany typów przy ulicy — po kolei z `ODMIANY_TN2`),
 *    klasa h → żagle `tn-zg-<L>-h`;
 *  - szeregowce i pierzeja głęboka (`PIERZEJE_TN`), elementy głębokie (`GLEBOKIE_TN`) → budowle swojego typu.
 */
export const ODMIANY_TN2 = z(['tarasowy', 'narozny', 'brama', 'cofniety', 'skrzydla']);
/** Warianty bloku na miejscu `lz-pz-<L>-<k>`: ziarna 1–3 i trzy odmiany (miejsce i → odmiany i, i + 1, i + 2 z listy). */
const wariantyPz = (L, k) => {
  const i = [24, 32, 44, 60, 80].indexOf(L) * 2 + (k === 'w' ? 1 : 0);
  return z([1, 2, 3].map((n) => `tn-pz-${L}-${k}-z${n}`).concat([0, 1, 2].map((j) => `tn-pz-${L}-${k}-${ODMIANY_TN2[(i + j) % 5]}-z1`)));
};
const zakres = (n) => Array.from({ length: n }, (_, i) => i + 1);
/** Elementy głębokie [m] (kontrakt tn-1, § 6; tabela typów generatora): rzut zajęty dl × gl = k komórek − 0,3, wysokość
 *  `h` — najwyższa z wariantów (granica kamery, bryła zastępcza), `modele` — nazwa budowli bez ziarna, `ziarna`. */
const gleboki = (klocek, typ, dl, gl, h, klasa, model, ziarna) => z({ klocek, typ, dl, gl, h, klasa, model, ziarna });
export const GLEBOKIE_TN = z({
  'tn-kw-104-n': gleboki('tn-kw-104-n', 'kw', 103.7, 103.7, 37, 'n', 'tn-kw-104x104-n', 2),
  'tn-kw-78-n': gleboki('tn-kw-78-n', 'kw', 77.7, 77.7, 36, 'n', 'tn-kw-78x78-n', 2),
  'tn-kw-78-w': gleboki('tn-kw-78-w', 'kw', 77.7, 77.7, 55, 'w', 'tn-kw-78x78-w', 2),
  'tn-wp-52-h': gleboki('tn-wp-52-h', 'wp', 51.7, 51.7, 95, 'h', 'tn-wp-52x52-h', 3),
  'tn-dw-78x52-h': gleboki('tn-dw-78x52-h', 'dw', 77.7, 51.7, 92, 'h', 'tn-dw-78x52-h', 3),
  'tn-os-104-w': gleboki('tn-os-104-w', 'os', 103.7, 103.7, 83, 'w', 'tn-os-104x104-w', 2),
  'tn-os-104-h': gleboki('tn-os-104-h', 'os', 103.7, 103.7, 80, 'h', 'tn-os-104x104-h', 2),
  'tn-os-104x78-w': gleboki('tn-os-104x78-w', 'os', 103.7, 77.7, 65, 'w', 'tn-os-104x78-w', 1),
  'tn-os-104x78-h': gleboki('tn-os-104x78-h', 'os', 103.7, 77.7, 67, 'h', 'tn-os-104x78-h', 1)
});
/**
 * Elementy rzędów Terra Novy poza katalogiem `lz-pz` (zabudowa łukami jak `pz`): SZEREGOWCE klasy d (decyzja 2026-12-08) —
 * rzut (L + 5,2) × 23,2, front −11,6; PIERZEJA GŁĘBOKA `pg` (budynek L × 49,5 m: U / L / dwa skrzydła z mostem) — rzut
 * (L + 5,2) × 54,4 (dwa rzędy 23,2 + pas 8), front −27,2, klasy rzędu `gn` / `gw` (stawiana tylko w rzędzie programu `pg`).
 */
export const PIERZEJE_TN = z([
  ...[24, 32, 44].map((L) => pz(`tn-sz-${L}-d`, 'd', L + 5.2, 23.2, -11.6, -(L + 5.2) / 2, (L + 5.2) / 2, 14)),
  ...['n', 'w'].flatMap((k) => [32, 44, 60].map((L) => pz(`tn-pg-${L}-${k}`, `g${k}`, +(L + 5.2).toFixed(1), 54.4, -27.2, -(L + 5.2) / 2, (L + 5.2) / 2, k === 'n' ? 34 : 51)))
]);
const ELEMENTY_TN2 = z(Object.fromEntries([
  ...['n', 'w'].flatMap((k) => [24, 32, 44, 60, 80].map((L) => [`lz-pz-${L}-${k}`, wariantyPz(L, k)])),
  ...[32, 44, 60].map((L) => [`lz-pz-${L}-h`, z([1, 2].map((n) => `tn-zg-${L}-h-z${n}`))]),
  ...[24, 32, 44].map((L) => [`tn-sz-${L}-d`, z(zakres(4).map((n) => `tn-sz-${L}-d-z${n}`))]),
  ...['n', 'w'].flatMap((k) => [32, 44, 60].map((L) => [`tn-pg-${L}-${k}`, z([1, 2].map((n) => `tn-pg-${L}-${k}-z${n}`))])),
  ...Object.values(GLEBOKIE_TN).map((e) => [e.klocek, z(zakres(e.ziarna).map((n) => `${e.model}-z${n}`))])
]));
/**
 * HANDEL TERRA NOVY (umowa tn-1, § 9c; zlecenie użytkownika „domodelowac strefę komercyjną Terra Novy, z ruchomymi neonami
 * reklamami, bary kluby sklepy supermarkety”): rząd przy ulicy — bloki handlowe `hz` na miejscach `lz-pz-<L>-<n|w>`
 * (odmiany handlowy, rozrywkowy, dom towarowy od 44 m) i rząd sklepików `hs` (klasa d, rzut jak `pz`); środek strefy —
 * pawilony `hp`, supermarket `hm`, galeria `hg`, wieża z galerią w podium `hw`, centrum handlowe `hc` (jak osiedle).
 * Do czasu budowli z generatora (etapy H1–H3) — bryły zastępcze strony z handlem (witryny, szyldy, neony, ekrany).
 */
export const PIERZEJE_HANDLU_TN = z([24, 32, 44].map((L) => pz(`tn-hs-${L}-d`, 'd', L + 5.2, 23.2, -11.6, -(L + 5.2) / 2, (L + 5.2) / 2, 14)));
export const GLEBOKIE_HANDLU_TN = z({
  'tn-hp-26': gleboki('tn-hp-26', 'hp', 25.7, 25.7, 17, 'd', 'tn-hp-26x26-d', 3),
  'tn-hp-52x26': gleboki('tn-hp-52x26', 'hp', 51.7, 25.7, 17, 'd', 'tn-hp-52x26-d', 2),
  'tn-hm-78x52': gleboki('tn-hm-78x52', 'hm', 77.7, 51.7, 16, 'd', 'tn-hm-78x52-d', 2),
  // wieża z galerią i jej odmiana — wieża klubów (`terranova-wieza-handel-kluby`, dopisek umowy 2026-12-08)
  'tn-hw-52': z({ ...gleboki('tn-hw-52', 'hw', 51.7, 51.7, 90, 'h', 'tn-hw-52x52-h', 2), odmiany: z(['kluby']) }),
  // galeria (H3): dwa bloki biur nad podium, pasaż pod szklanym sklepieniem; wysokość z eksportu (54–56 m)
  'tn-hg-104x78': gleboki('tn-hg-104x78', 'hg', 103.7, 77.7, 56, 'n', 'tn-hg-104x78-n', 3),
  // centrum handlowe (H3): 2–4 budowle wokół placu, układ z ziarna (grono / U / L / para); klasa w — 34–69 m, klasa h
  // (bloki od 9 kondygnacji, wieża 17–20) — 83–91 m
  'tn-hc-104': gleboki('tn-hc-104', 'hc', 103.7, 103.7, 69, 'w', 'tn-hc-104x104-w', 5),
  'tn-hc-104-h': gleboki('tn-hc-104-h', 'hc', 103.7, 103.7, 91, 'h', 'tn-hc-104x104-h', 3)
});
/** Bloki handlowe `hz` jako bryły zastępcze miejsc `lz-pz` (dopóki w spisie nie ma budowli zestawu handlowego). */
export const BLOKI_HANDLU_TN = z(['n', 'w'].flatMap((k) => [24, 32, 44, 60, 80].map((L) => z({ klocek: `tn-hz-${L}-${k}`, typ: 'hz', dl: L + 5.2, gl: 23.2, h: k === 'n' ? 42 : 59 }))));
const ELEMENTY_HANDLU = z(Object.fromEntries([
  ...['n', 'w'].flatMap((k) => [24, 32, 44, 60, 80].map((L) => [`lz-pz-${L}-${k}`,
    z([`tn-hz-${L}-${k}-z1`, `tn-hz-${L}-${k}-z2`, `tn-hz-${L}-${k}-rozrywkowy-z1`, ...(L >= 44 ? [`tn-hz-${L}-${k}-dom-towarowy-z1`] : [])])])),
  ...[24, 32, 44].map((L) => [`tn-hs-${L}-d`, z(zakres(3).map((n) => `tn-hs-${L}-d-z${n}`))]),
  ...Object.values(GLEBOKIE_HANDLU_TN).map((e) => [e.klocek, z([...zakres(e.ziarna).map((n) => `${e.model}-z${n}`),
    ...(e.odmiany || []).flatMap((o) => zakres(e.ziarna).map((n) => `${e.model}-${o}-z${n}`))])])
]));
/**
 * Programy strefy handlowej Terra Novy (poziom → lista; z haszu klucza strefy): `wagi` / `zapasowe` — klasy rzędu przy
 * ulicy (d — sklepiki, n / w — bloki handlowe), `srodek` — typy środka na zmianę wzdłuż osi strefy (`srodekTerraNovy`).
 */
const progH = (wagi, zapasowe, srodek) => z({ wagi: z(wagi), zapasowe: z(zapasowe), srodek: z(srodek) });
export const PROGRAMY_HANDLU_TN = z({
  1: z([progH({ d: 0.6, n: 0.4 }, ['n'], ['tn-hm-78x52', 'tn-hp-52x26', 'tn-hp-26']), progH({ d: 0.5, n: 0.5 }, ['n'], ['tn-hp-52x26', 'tn-hp-26', 'tn-hm-78x52'])]),
  2: z([progH({ n: 0.4, w: 0.6 }, ['n'], ['tn-hg-104x78', 'tn-hm-78x52', 'tn-hp-52x26']), progH({ w: 0.7, n: 0.3 }, ['n'], ['tn-hm-78x52', 'tn-hp-26', 'tn-hg-104x78'])]),
  3: z([progH({ w: 1 }, ['n'], ['tn-hc-104', 'tn-hw-52', 'tn-hg-104x78']), progH({ w: 1 }, ['n'], ['tn-hw-52', 'tn-hc-104-h', 'tn-hg-104x78', 'tn-hp-52x26'])])
});

/**
 * PRZEMYSŁ TERRA NOVY (umowa tn-1, § 10; słowa użytkownika: „fabryka produkuje, ma kominy. Rozne zageszczenie i na tym sie
 * skupmy”, „Tak, wpinaj”): fabryki z generatora (`dema/budynki-miasta/tn2/`, spis `spis-przemysl.json`). Działka = rzut
 * zajęty (plac z murkiem należy do budowli), front −Y (bramy, biuro) od strony drogi; typy się nie gną i nie są cięte. Rzuty
 * z komórek strefy (k × 26 m − 0,3): kombinat 6 × 6 komórek, huta 4 × 4, małe — 2 / 3 komórki frontu × 54,4 m („dwa rzędy
 * z pasem” umowy). Miejsca katalogu (klocek → warianty): `tn-f-52x54` — pięć małych fabryk w tym samym rzucie (zakład
 * produkcyjny, warsztaty, odlewnia — sąsiedzi różni), `tn-fz-78x54` — zakład 77,7 m, `tn-fh-104` — huta, `tn-fk-156` —
 * kombinat. `h` — najwyższy wariant z kominem i obłokiem pary (granica kamery, bryła zastępcza), `wielkosc` — kolejność
 * zastępowania mniejszym typem (strefa za płytka / za krótka / łuk).
 */
const fabryka = (klocek, typ, dl, gl, h, klasa, modele, wielkosc) => z({ klocek, typ, dl, gl, h, klasa, modele: z(modele), wielkosc, fabryka: true });
export const GLEBOKIE_PRZEMYSLU_TN = z({
  'tn-fk-156': fabryka('tn-fk-156', 'fk', 155.7, 155.7, 109, 'w', zakres(3).map((n) => `tn-fk-156x156-w-z${n}`), 4),
  'tn-fh-104': fabryka('tn-fh-104', 'fh', 103.7, 103.7, 73, 'n', zakres(3).map((n) => `tn-fh-104x104-n-z${n}`), 3),
  'tn-fz-78x54': fabryka('tn-fz-78x54', 'fz', 77.7, 54.4, 57, 'd', zakres(3).map((n) => `tn-fz-78x54-d-z${n}`), 2),
  'tn-f-52x54': fabryka('tn-f-52x54', 'fz', 51.7, 54.4, 69, 'd',
    ['tn-fz-52x54-d-z1', 'tn-fw-52x54-d-z1', 'tn-fo-52x54-d-z1', 'tn-fw-52x54-d-z2', 'tn-fo-52x54-d-z2'], 1)
});
const ELEMENTY_PRZEMYSLU = z(Object.fromEntries(Object.values(GLEBOKIE_PRZEMYSLU_TN).map((e) => [e.klocek, e.modele])));
/**
 * Programy strefy przemysłowej Terra Novy (poziom → lista; strefa bierze jeden z haszu klucza): `front` — kolejka typów
 * wzdłuż drogi NA ZMIANĘ (typ, który się nie mieści — następny mniejszy), `tyl` — typy dopełnienia za rzędem frontowym
 * (największe najpierw). Zagęszczenie z poziomu (decyzja użytkownika: „Rozne zageszczenie”): 1 dojazd — małe fabryki,
 * 2 ulica — huta z małymi, 3–4 aleja i arteria — kombinat z hutą i małymi.
 */
const progP = (front, tyl) => z({ front: z(front), tyl: z(tyl) });
export const PROGRAMY_PRZEMYSLU_TN = z({
  1: z([progP(['tn-fz-78x54', 'tn-f-52x54', 'tn-f-52x54'], ['tn-fz-78x54', 'tn-f-52x54']), progP(['tn-f-52x54', 'tn-fz-78x54'], ['tn-f-52x54'])]),
  2: z([progP(['tn-fh-104', 'tn-fz-78x54', 'tn-f-52x54'], ['tn-fz-78x54', 'tn-f-52x54']), progP(['tn-fh-104', 'tn-f-52x54', 'tn-fh-104', 'tn-fz-78x54'], ['tn-f-52x54'])]),
  3: z([progP(['tn-fk-156', 'tn-fh-104', 'tn-fz-78x54'], ['tn-fh-104', 'tn-f-52x54']), progP(['tn-fk-156', 'tn-f-52x54', 'tn-fh-104'], ['tn-fz-78x54', 'tn-f-52x54'])]),
  4: z([progP(['tn-fk-156', 'tn-fk-156', 'tn-fh-104'], ['tn-fh-104', 'tn-f-52x54']), progP(['tn-fk-156', 'tn-fh-104'], ['tn-fh-104', 'tn-fz-78x54'])])
});

/**
 * BIURA TERRA NOVY (umowa tn-1): modele z `scripts/blender/biura-miasta/`. Rzuty z całych komórek strefy (k × 26 m − 0,3), chodnik modelu
 * sięga granicy działki, więc sąsiedzi się stykają. Poziomy: 1 pracownie, biura z patio i pierścienie (10–14 m), 2 rama, atrium, ogród
 * w szkle i dziedziniec (27–45 m), 3 ich wysokie wersje w rzędach (74–107 m) i trzy wieże (113–157 m), 4 do tego Korona (240 m) i Brama
 * (186 m). Korona i Brama mają 117 m, bo tyle mieści się między dwoma wjazdami osiedla (`osiedleUklad.js`, przęsła 119 i 131 m).
 */
// `kond` to powierzchnia wszystkich pięter ÷ działka (policzona z rzutów modeli), stąd etaty w gospodarce
const biuro = (klocek, typ, dl, gl, h, klasa, pietra, kond, modele, wielkosc) => z({ klocek, typ, dl, gl, h, klasa, pietra, kond, modele: z(modele), wielkosc, biuro: true });
const biuroZ = (typ, r, klasa, n) => zakres(n).map((i) => `tn-${typ}-${r}-${klasa}-z${i}`);
export const GLEBOKIE_BIUR_TN = z({
  'tn-bn-117': biuro('tn-bn-117', 'bn', 117, 155, 240, 'w', 59, 8.9, biuroZ('bn', '117x155', 'w', 2), 9),
  'tn-bx-117': biuro('tn-bx-117', 'bx', 117, 103.7, 186, 'w', 46, 9.5, biuroZ('bx', '117x104', 'w', 2), 8),
  'tn-bd-78': biuro('tn-bd-78', 'bd', 77.7, 77.7, 27, 'n', 6, 3.1, biuroZ('bd', '78x78', 'n', 2), 7),
  'tn-bs-52': biuro('tn-bs-52', 'bs', 51.7, 51.7, 140, 'h', 34, 8.6, biuroZ('bs', '52x52', 'h', 2), 6),
  'tn-bl-52': biuro('tn-bl-52', 'bl', 51.7, 51.7, 133, 'h', 33, 7.3, biuroZ('bl', '52x52', 'h', 2), 6),
  'tn-bw-52': biuro('tn-bw-52', 'bw', 51.7, 51.7, 157, 'h', 39, 11.4, biuroZ('bw', '52x52', 'h', 2), 6),
  'tn-bk-52': biuro('tn-bk-52', 'bk', 51.7, 51.7, 14, 'd', 3, 1.2, biuroZ('bk', '52x52', 'd', 2), 5),
  'tn-ba-78x26-h': biuro('tn-ba-78x26-h', 'ba', 77.7, 25.7, 97, 'h', 24, 8.5, biuroZ('ba', '78x26', 'h', 2), 4),
  'tn-ba-78x26': biuro('tn-ba-78x26', 'ba', 77.7, 25.7, 42, 'n', 10, 4.2, biuroZ('ba', '78x26', 'n', 3), 4),
  'tn-br-52x26-h': biuro('tn-br-52x26-h', 'br', 51.7, 25.7, 99, 'h', 24, 10.5, biuroZ('br', '52x26', 'h', 2), 3),
  'tn-br-52x26': biuro('tn-br-52x26', 'br', 51.7, 25.7, 32, 'n', 7, 3.5, biuroZ('br', '52x26', 'n', 3), 3),
  'tn-bp-52x26': biuro('tn-bp-52x26', 'bp', 51.7, 25.7, 11, 'd', 2, 1.0, [...biuroZ('bp', '52x26', 'd', 3), 'tn-bt-52x26-d-z1'], 3),
  'tn-bg-26-h': biuro('tn-bg-26-h', 'bg', 25.7, 25.7, 109, 'h', 27, 13.8, biuroZ('bg', '26x26', 'h', 2), 1),
  'tn-bg-26': biuro('tn-bg-26', 'bg', 25.7, 25.7, 42, 'n', 10, 5.9, biuroZ('bg', '26x26', 'n', 3), 1),
  'tn-bt-26': biuro('tn-bt-26', 'bt', 25.7, 25.7, 11, 'd', 2, 1.0, biuroZ('bt', '26x26', 'd', 2), 1)
});
/** Biura stojące w rzędach (głębokość 25,7 m, gną się po łuku drogi): front na granicy działki. */
export const PIERZEJE_BIUR_TN = z(Object.values(GLEBOKIE_BIUR_TN).filter((e) => e.gl < 30).map((e) => pz(e.klocek, e.klasa, e.dl, e.gl, -e.gl / 2, -e.dl / 2, e.dl / 2, e.h)));
const ELEMENTY_BIUR = z(Object.fromEntries(Object.values(GLEBOKIE_BIUR_TN).map((e) => [e.klocek, e.modele])));
/** Programy strefy biurowej bez dróg osiedla (poziom → lista, `front` i `tyl` jak w `PROGRAMY_PRZEMYSLU_TN`); ostatni typ to najmniejszy budynek poziomu. */
export const PROGRAMY_BIUR_TN = z({
  1: z([progP(['tn-bp-52x26', 'tn-bk-52', 'tn-bp-52x26'], ['tn-bk-52', 'tn-bp-52x26', 'tn-bt-26']), progP(['tn-bk-52', 'tn-bp-52x26'], ['tn-bp-52x26', 'tn-bk-52', 'tn-bt-26'])]),
  2: z([progP(['tn-br-52x26', 'tn-bd-78', 'tn-ba-78x26'], ['tn-ba-78x26', 'tn-br-52x26', 'tn-bg-26']), progP(['tn-bd-78', 'tn-br-52x26', 'tn-bg-26', 'tn-ba-78x26'], ['tn-br-52x26', 'tn-ba-78x26', 'tn-bg-26'])]),
  3: z([progP(['tn-bs-52', 'tn-br-52x26-h', 'tn-bl-52', 'tn-bw-52'], ['tn-bl-52', 'tn-ba-78x26-h', 'tn-br-52x26-h', 'tn-bg-26-h']), progP(['tn-bw-52', 'tn-bs-52', 'tn-ba-78x26-h', 'tn-bl-52'], ['tn-br-52x26-h', 'tn-bs-52', 'tn-bg-26-h'])]),
  4: z([progP(['tn-bn-117', 'tn-bs-52', 'tn-bw-52', 'tn-bx-117', 'tn-bl-52'], ['tn-bw-52', 'tn-bs-52', 'tn-br-52x26-h', 'tn-bg-26-h']), progP(['tn-bx-117', 'tn-bl-52', 'tn-bn-117', 'tn-bw-52', 'tn-bs-52'], ['tn-bl-52', 'tn-bw-52', 'tn-br-52x26-h', 'tn-bg-26-h'])])
});
/** Program tych samych biur w układzie z drogami osiedla (`KATALOG_BUDOWY.programOsiedla`). */
const blokBiur = (k, waga = 1) => { const e = GLEBOKIE_BIUR_TN[k]; return z({ klocek: k, dl: e.dl, gl: e.gl, waga, pokrycie: e.gl < 60 ? e.gl + 25.7 : e.gl }); };
const rzadBiur = (...klasy) => PIERZEJE_BIUR_TN.filter((e) => klasy.includes(e.klasa));
export const OSIEDLE_BIUR_TN = z({
  1: z({ lista: rzadBiur('d'), przod: z({ d: 1 }), reszta: z({ d: 1 }), bloki: ['tn-bk-52'].map((k) => blokBiur(k)) }),
  2: z({ lista: rzadBiur('n'), przod: z({ n: 1 }), reszta: z({ n: 1 }), bloki: ['tn-bd-78'].map((k) => blokBiur(k)) }),
  3: z({ lista: rzadBiur('h', 'n'), przod: z({ h: 0.5, n: 0.5 }), reszta: z({ h: 0.3, n: 0.7 }), bloki: ['tn-bs-52', 'tn-bl-52', 'tn-bw-52'].map((k) => blokBiur(k)) }),
  4: z({ lista: rzadBiur('h'), przod: z({ h: 1 }), reszta: z({ h: 1 }), bloki: ['tn-bs-52', 'tn-bl-52', 'tn-bw-52'].map((k) => blokBiur(k)), centra: ['tn-bn-117', 'tn-bx-117'].map((k) => GLEBOKIE_BIUR_TN[k]) })
});

/**
 * REZYDENCJE PATRYCJUSZY (umowa tn-1): modele z `scripts/blender/rezydencje-tn/`. Zastępują zwykły dom na tej samej działce, gdy gospodarka
 * oznaczy go jako rezydencję (`grupa: 'patrycjusze'`). Model niesie własny biały mur 14 m w dół i schody od ulicy (`wlasnyMur`), więc nie dostaje
 * cokołu. `podloga`: 'gora' — na wysokości najwyższego rogu działki, 'srodek' z `wykop` — na wysokości środka, a stok od góry jest podcięty.
 */
export const REZYDENCJE_TN = z({
  mala: z({ dl: 29.2, gl: 23.2, podloga: 'gora', wlasnyMur: true, modele: z(zakres(3).map((i) => `tn-rw-29x23-d-z${i}`)) }),
  srednia: z({ dl: 49.2, gl: 23.2, podloga: 'gora', wlasnyMur: true, modele: z(zakres(3).map((i) => `tn-rw-49x23-d-z${i}`)) }),
  duza: z({ dl: 77.7, gl: 77.7, podloga: 'srodek', wykop: true, wlasnyMur: true, modele: z(zakres(2).map((i) => `tn-rp-78x78-n-z${i}`)) })
});
/** Rezydencja na działkę budynku `b`: największa, która się mieści, i jej wariant z id budynku; null — działka za mała. */
export function rezydencjaNaDzialke(b) {
  const r = [REZYDENCJE_TN.duza, REZYDENCJE_TN.srednia, REZYDENCJE_TN.mala].find((q) => q.dl <= b.dl + 0.3 && q.gl <= b.gl + 0.3);
  return r ? { ...r, model: r.modele[wariantBudynku(b.id, r.modele.length)] } : null;
}

// domyślny (pierwszy) — mieszkaniowa: „Terra Nova — nowe” (decyzja sesji prowadzącej 2026-12-08, gdy typy głębokie są
// prawdziwe; wypiekany zestaw i megamiasto pod przyciskiem); handlowa: „Terra Nova — handel” (od budowli H1 z generatora,
// decyzja sesji prowadzącej; dawne bryły pod przyciskiem). `styl` — styl zabudowy strefy, który zestaw włącza (własny układ strefy, `STYLE_ZABUDOWY`);
// `zastepcze` — klocek → bryła zastępcza, gdy żadnego wariantu nie ma w spisie budowli.
export const ZESTAWY_STREF = z({
  mieszkaniowa: z({
    'terranova-nowe': z({ nazwa: 'Terra Nova — nowe', umowa: 'tn-1', elementy: ELEMENTY_TN2, bliska: null, styl: 'terranova-nowe' }),
    terranova: z({ nazwa: 'Terra Nova', elementy: ELEMENTY_TN, bliska: z(Object.fromEntries(Object.values(ELEMENTY_TN).map((n) => [n, `${n}-b`]))) }),
    megamiasto: z({ nazwa: 'megamiasto', elementy: null, bliska: null })
  }),
  handlowa: z({
    'terranova-handel': z({ nazwa: 'Terra Nova — handel', umowa: 'tn-1', elementy: ELEMENTY_HANDLU, bliska: null, styl: 'terranova-handel',
      zastepcze: z(Object.fromEntries(BLOKI_HANDLU_TN.map((e) => [e.klocek.replace('tn-hz-', 'lz-pz-'), e.klocek]))) }),
    dawne: z({ nazwa: 'dawne bryły', elementy: null, bliska: null })
  }),
  // przemysłowa: „Terra Nova — fabryki” (umowa § 10, decyzja użytkownika „Tak, wpinaj”); dawne place składowe z hangarami
  // (kwartały „złom”) pod przyciskiem — ta sama ścieżka kodu co przed fabrykami
  przemyslowa: z({
    'terranova-przemysl': z({ nazwa: 'Terra Nova — fabryki', umowa: 'tn-1', elementy: ELEMENTY_PRZEMYSLU, bliska: null, styl: 'terranova-przemysl' }),
    dawne: z({ nazwa: 'dawne place', elementy: null, bliska: null })
  }),
  // biurowa: „Terra Nova — biura” (`scripts/blender/biura-miasta/`); dawne wieże z neonami pod przyciskiem
  biurowa: z({
    dawne: z({ nazwa: 'neony', elementy: null, bliska: null }),
    'terranova-biura': z({ nazwa: 'Terra Nova — biura', umowa: 'tn-1', elementy: ELEMENTY_BIUR, bliska: null, styl: 'terranova-biura' })
  })
});
/** Styl zabudowy nowego miasta strony: z domyślnego zestawu typu strefy (zestaw tn-1 ma własny układ strefy). */
export const ZABUDOWA_DOMYSLNA = z(Object.fromEntries(Object.entries(ZESTAWY_STREF).flatMap(([t, zt]) => {
  const z0 = zt[Object.keys(zt)[0]];
  return z0.styl ? [[t, z0.styl]] : [];
})));

/**
 * STYL ZABUDOWY STREFY (stan miasta `stan.zabudowa`, polecenie `{ typ: 'zabudowa', strefa, styl }`): `terranova-nowe` —
 * strefa mieszkaniowa Terra Novy (kontrakt tn-1, § 6): poziom 1 — szeregowce (`PIERZEJE_TN`, klasa d) i niskie bloki;
 * poziomy 2–3 — rząd frontowy (bloki przy ulicy albo pierzeja głęboka `pg`), w środku strefy ELEMENTY GŁĘBOKIE
 * (`GLEBOKIE_TN`) — program z haszu strefy (`PROGRAMY_TN`); strefa za płytka na elementy głębokie — rzędy jak w dawnym
 * układzie (z rzędem `pg` na froncie, gdy program go ma). Poziom 4 (MEGA) — bez zmian.
 */
export const STYLE_ZABUDOWY = z({ mieszkaniowa: z(['terranova-nowe']), handlowa: z(['terranova-handel']), przemyslowa: z(['terranova-przemysl']), biurowa: z(['terranova-biura']) });
/**
 * Programy strefy (poziom → lista; strefa bierze jeden z haszu swojego klucza): `rzad` — rząd frontowy: 'pz' (bloki przy
 * ulicy, klasy poziomu) albo 'pg' (pierzeja głęboka, końce biegu domykają bloki), `srodek` — elementy głębokie w środku
 * strefy NA ZMIANĘ wzdłuż osi strefy (`srodekTerraNovy` w `zabudowaBudowy.js`; potem dopełnienie luk). Kwartał 98,8 m
 * tylko klasy n (klasa w nie mieści się w budżecie trójkątów — decyzja sesji prowadzącej 2026-12-08).
 */
const prog = (rzad, srodek) => z({ rzad, srodek: z(srodek) });
export const PROGRAMY_TN = z({
  2: z([prog('pz', ['tn-kw-104-n', 'tn-os-104x78-w', 'tn-kw-78-n']), prog('pz', ['tn-os-104x78-w', 'tn-kw-78-n']), prog('pg', ['tn-kw-78-n', 'tn-os-104x78-w', 'tn-kw-78-w']),
    prog('pz', ['tn-kw-78-w', 'tn-os-104x78-w'])]),
  3: z([prog('pz', ['tn-os-104-h', 'tn-wp-52-h', 'tn-dw-78x52-h']), prog('pz', ['tn-dw-78x52-h', 'tn-os-104x78-h', 'tn-wp-52-h']), prog('pg', ['tn-os-104x78-h', 'tn-wp-52-h']),
    prog('pz', ['tn-os-104-w', 'tn-kw-78-w', 'tn-wp-52-h'])])
});
/** Wagi klas rzędu pierzei głębokiej wg poziomu i klasy zapasowe (końce biegu, gdzie `pg` się nie mieści — bloki). */
export const RZAD_PG = z({ 2: z({ wagi: z({ gn: 0.6, gw: 0.4 }), zapasowe: z(['n', 'w']) }), 3: z({ wagi: z({ gw: 1 }), zapasowe: z(['w']) }) });

/** Hasz 32-bitowy napisu i dwóch liczb (bez Math.random). */
function haszW(s, a = 0) {
  let h = 2166136261 ^ (a | 0);
  for (let k = 0; k < s.length; k++) { h ^= s.charCodeAt(k); h = Math.imul(h, 16777619); }
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15;
  return h >>> 0;
}
/**
 * WARIANT modelu budynku (0…n−1) z jego id `klucz strefy/nr` (nr = kolejność w strefie — sąsiedzi w rzędzie mają kolejne nr):
 * powtarzalnie, a kolejne nr dostają RÓŻNE warianty przy n ≥ 2 (krok 1…n−1 z haszu). Koszt O(nr).
 */
export function wariantBudynku(id, n) {
  if (!(n > 1)) return 0;
  const s = String(id), k = s.lastIndexOf('/');
  const klucz = k >= 0 ? s.slice(0, k) : s, nr = k >= 0 ? Math.max(0, Number(s.slice(k + 1)) | 0) : 0;
  let v = haszW(klucz, 7) % n;
  for (let j = 1; j <= nr; j++) v = (v + 1 + (haszW(klucz, j * 2654435761) % (n - 1))) % n;
  return v;
}

/**
 * Bryły, których brakuje (etap 1 stoi na najbliższych modelach) — czego szukać: rodzaj, front × głębokość [m], poziom.
 * Te same dane idą do notatek sesji.
 */
export const BRAKUJACE_BRYLY = z([
  z({ typ: 'handlowa', rodzaj: 'pawilon / sklepy w parterze, 1–2 kondygnacje', front: '20–60', glebokosc: '15–30', poziom: '1–2' }),
  z({ typ: 'handlowa', rodzaj: 'dom towarowy / galeria w pierzei, 3–6 kondygnacji', front: '40–90', glebokosc: '30–50', poziom: '2–3' }),
  z({ typ: 'handlowa', rodzaj: 'centrum handlowe z parkingiem na dachu', front: '120–200', glebokosc: '80–140', poziom: '3–4' }),
  z({ typ: 'przemyslowa', rodzaj: 'warsztat / mała hala z placem', front: '25–50', glebokosc: '30–50', poziom: '1' }),
  z({ typ: 'przemyslowa', rodzaj: 'hala produkcyjna, magazyn wysokiego składowania', front: '60–120', glebokosc: '50–90', poziom: '2–3' }),
  z({ typ: 'przemyslowa', rodzaj: 'zakład z kominami, zbiorniki, suwnice', front: '120–220', glebokosc: '100–160', poziom: '3–4' }),
  z({ typ: 'biurowa', rodzaj: 'niski biurowiec 3–6 kondygnacji (front gięty jak pierzeja)', front: '30–80', glebokosc: '18–25', poziom: '1–2' }),
  z({ typ: 'wszystkie', rodzaj: 'klin narożny (naroże < 40°) i krótkie elementy 12–20 m frontu do domykania pierzei', front: '12–20', glebokosc: '12–23', poziom: '1–4' })
]);
