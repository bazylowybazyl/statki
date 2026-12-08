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
