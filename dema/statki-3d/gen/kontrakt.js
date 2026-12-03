// Generator statków 3D — kontrakt danych (czysty moduł: bez three, bez DOM, działa w Node).
//
// Wspólne stałe i opis danych dla wszystkich modułów generatora (`gen/`), wariantów (`warianty/<x>/index.js`)
// i obrazu (`obraz/`). Układ OKRĘTU: +X dziób, +Y lewa burta, +Z góra; jednostka j. (≈ 1 m); (0, 0) = środek rzutu;
// z = 0 = oś dysz MAIN. Dane gry i kreatora 2D mają y w dół — przy przenoszeniu pozycji Y = −y.

import { ziarnoZ } from './geom/prng.js';

/** Warstwy okrętu od środka na zewnątrz — kolejność budowy, rozbioru i scalania części. */
export const WARSTWY = Object.freeze(['rdzen', 'szkielet', 'systemy', 'pancerz', 'detal', 'emisja']);

/** Rodzaj lica — pole `dane.w` wierzchołka (materiał wybiera po nim zużycie, linie paneli, brud). */
export const LICO = Object.freeze({
  LICO: 0,      // wierzch płyty / powierzchnia główna
  FAZA: 1,      // faza albo krawędź (łapie światło, przetarcia)
  BOK: 2,       // ściana boczna
  DNO: 3,       // dno rowu
  WNETRZE: 4,   // spód, wnętrze, powierzchnia zwykle zakryta
});

/**
 * Odległość od krawędzi płyty „brak” (pole `dane2.z`): ściana bez obrysu płyty, ściana boczna, spód.
 * Materiał rysuje obwódkę i brud brzegu tylko z odległości rzędu kilku j., więc 1000 j. znaczy „nigdzie”.
 */
export const DALEKO_OD_KRAWEDZI = 1000;

/** sRGB (0–255 albo '#rrggbb') → barwa liniowa [r, g, b] (0–1). */
export function srgbNaLiniowo(r, g, b) {
  if (typeof r === 'string') {
    const h = r.replace('#', '');
    b = parseInt(h.slice(4, 6), 16); g = parseInt(h.slice(2, 4), 16); r = parseInt(h.slice(0, 2), 16);
  }
  const f = (c) => {
    const x = c / 255;
    const y = x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
    return Math.round(y * 10000) / 10000;
  };
  return Object.freeze([f(r), f(g), f(b)]);
}

/**
 * Paleta Terra Novy — barwy LINIOWE z `HD_PALETTES.terra` (kreator 2D, `hullDesignSchema.js`), żeby okręt 3D
 * był tej samej nacji co flota gry. Nowy materiał ma osobny kanał emisji, więc maska `hullGlowMask` tu nie
 * obowiązuje (niebieskie albedo nie świeci samo).
 */
export const PALETA_TN = Object.freeze({
  hull: srgbNaLiniowo('#d0ccc4'),      // płyty pancerza
  upper: srgbNaLiniowo('#d8d5ce'),     // nadbudówki
  trim: srgbNaLiniowo('#4f4c46'),      // linie paneli, rama
  accent: srgbNaLiniowo('#2f2e2b'),    // akcent, pas dziobu
  metal: srgbNaLiniowo('#302d28'),     // maszynownia / rów (najciemniejsza)
  hazard: srgbNaLiniowo('#c99a2e'),    // żółte ostrzegawcze
  window: srgbNaLiniowo('#bfefff'),    // okna
  pipe: srgbNaLiniowo('#6f5642'),      // rury (miedź) — barwa sprite'a, ze światłem
  engine: srgbNaLiniowo('#5c5a56'),    // silniki, korytka kabli
  door: srgbNaLiniowo('#62666a'),      // wrota
  grime: srgbNaLiniowo('#6a5d4c'),     // brud
  steel: srgbNaLiniowo('#a29d93'),     // jasne rury
  napis: srgbNaLiniowo('#3b3a37'),     // napis TERRA NOVA
  orzel: srgbNaLiniowo('#34332f'),     // godło
  rdza: Object.freeze([0.25, 0.12, 0.05]),
});

function mat(rodzaj, barwa, szorstkosc, metal, emisja) {
  return Object.freeze({ rodzaj, barwa, szorstkosc, metal, emisja });
}

/**
 * Materiały generatora. Moduł obrazu buduje JEDEN graf TSL na `rodzaj` (pancerz / metal / emisja); wartości
 * materiału idą uniformami per materiał.
 *  - barwa: LINIOWO [r, g, b] — albedo (rodzaj `emisja`: barwa światła),
 *  - szorstkosc, metal: 0–1,
 *  - emisja: moc HDR (0 = brak). Próg bloomu gry 0,9: świecą tylko emitery; lampki mają być punktami, więc
 *    moc trzymana w paśmie 2–8 (bez wartości rzędu setek — MSAA rozwiązuje się liniowo przed tonami).
 * Albedo pancerza: paleta TN (kość słoniowa, nie czysta biel); oświetlona biel ma zostać ≤ ~0,8 — to stroi
 * moduł obrazu jasnością słońca, nie albedo. Metale ciemne (maszynownia, stal ciemna) są jaśniejsze i mniej
 * metaliczne niż pomiar wzoru (`rozpoznanie/wzor.md` § 8: sRGB 70 / 60, metal 0,8–0,9): przy albedo 0,05 i metalu
 * 0,8 nie zostaje ani światło rozproszone, ani odbicie — rowy i burty wychodziły na zrzutach czarne (jasność 0,3%
 * pancerza). Szorstkość metali z wzoru (miedź 0,45–0,60, stal 0,5) idzie do materiału BEZ dolnej granicy: rura ma
 * linię odblasku, a pod progiem bloomu trzyma ją sufit wyjścia materiału (obraz/materialy.js). Moc emiterów wyrównana luminancją (zielony kanał waży 0,72, czerwony 0,21): każda lampka ~1,3–2.
 */
export const MATERIALY = Object.freeze({
  // — pancerz (farba; graf z liniami paneli i zużyciem)
  pancerz: mat('pancerz', PALETA_TN.hull, 0.62, 0, 0),
  pancerzNadbudowka: mat('pancerz', PALETA_TN.upper, 0.58, 0, 0),
  pancerzCiemny: mat('pancerz', srgbNaLiniowo(128, 121, 109), 0.68, 0.15, 0),   // kopuły, pas malowany, fartuchy
  // — metal (maszynownia, rury, osprzęt)
  maszynownia: mat('metal', srgbNaLiniowo(96, 90, 82), 0.7, 0.3, 0),            // dno i ściany rowów, pas burty (malowana, utleniona)
  stal: mat('metal', PALETA_TN.steel, 0.5, 0.75, 0),                             // jasne rury, obejmy
  stalCiemna: mat('metal', srgbNaLiniowo(92, 90, 88), 0.5, 0.75, 0),            // ciemne rury, beczki silników
  miedz: mat('metal', srgbNaLiniowo(135, 95, 68), 0.45, 1, 0),                   // rury miedziane / rdzawe (linia odblasku)
  kabel: mat('metal', srgbNaLiniowo(40, 39, 38), 0.82, 0, 0),                    // izolacja kabli
  zolty: mat('metal', PALETA_TN.hazard, 0.6, 0, 0),                              // znaki ostrzegawcze
  // — emisja
  okno: mat('emisja', PALETA_TN.window, 0.3, 0, 2.5),
  lampaCzerwona: mat('emisja', Object.freeze([1, 0.07, 0.04]), 0.4, 0, 4),
  lampaZielona: mat('emisja', Object.freeze([0.08, 1, 0.22]), 0.4, 0, 2.2),
  lampaBiala: mat('emisja', Object.freeze([1, 0.93, 0.8]), 0.4, 0, 2),
  zar: mat('emisja', Object.freeze([1, 0.5, 0.18]), 0.5, 0, 2.2),               // wnętrze dyszy
});

/** Typy gniazd semantyki (miejsca pod systemy i uzbrojenie). */
export const TYPY_GNIAZD = Object.freeze([
  'main', 'manewr', 'bron', 'rakiety', 'pd', 'mostek', 'reaktor', 'ladownia', 'zbiornik', 'kwatery', 'tarcza',
]);

/**
 * @typedef {Object} Spec  Specyfikacja okrętu po `normalizujSpec` (wszystkie wymiary w j.).
 * @property {string} klucz             nazwa okrętu / wariantu
 * @property {number} ziarno            liczba całkowita bez znaku (z liczby albo napisu)
 * @property {number} L                 długość rzutu (oś X), środek w 0
 * @property {number} W                 szerokość rzutu (oś Y), środek w 0
 * @property {number} H                 wysokość kadłuba: kil → pokład pancerza
 * @property {number} zKil              z kilu (domyślnie −0,56 H)
 * @property {number} zPoklad           z pokładu pancerza — poziom 1 (domyślnie zKil + H)
 * @property {number} stopien           stopień między poziomami płyt PRZED przesadą
 * @property {number} przesadaStopni    mnożnik stopni (czytelność z kamery z góry)
 * @property {number} gruboscPlyty      widoczna krawędź płyty
 * @property {number} faza              szerokość fazy krawędzi płyty
 * @property {number} okap              o ile płyta wystaje poza cokół pod sobą
 * @property {number} glebokoscRowu     pokład pancerza → dno rowu
 * @property {number} szerRowuOsi       szerokość rowu w osi
 * @property {number} szerRowu          najmniejsza szerokość rowu, który ma się czytać z kamery
 * @property {number} rozstawWreg       odstęp stacji wręg
 *
 * @typedef {Object} Czesc  Kawałek geometrii jednej warstwy i jednego materiału (trójkąty, płaskie normalne).
 * @property {'rdzen' | 'szkielet' | 'systemy' | 'pancerz' | 'detal' | 'emisja'} warstwa
 * @property {string} material          klucz z MATERIALY
 * @property {string} [nosnik]          warstwa, z którą część jedzie w rozbiorze (domyślnie własna): żar dyszy
 *                                      z silnikiem ('systemy'), lampka burty z kadłubem ('rdzen')
 * @property {Float32Array} pos         3n — pozycje w układzie okrętu
 * @property {Float32Array} nor         3n — normalne jednostkowe (per ściana; bryły obrotowe — gładko po obwodzie)
 * @property {Uint32Array} idx          indeksy trójkątów (przeciwnie do zegara = przód)
 * @property {Float32Array} dane        4n — x: ton płyty (−1…1), y: AO (0…1; 1 = odsłonięte), z: id płyty (≥ 0,
 *                                      0 = nie płyta), w: rodzaj lica (LICO)
 * @property {Float32Array} [dane2]     4n — UKŁAD PŁYTY (wzór materiału jedzie z płytą, nie z osiami okrętu):
 *                                      x, y: współrzędne wzoru (u, v) w j. — ściana pozioma: układ płyty (oś u = główna
 *                                      krawędź płyty), ściana boczna: u = współrzędna płyty wzdłuż ściany, v = z;
 *                                      z: odległość od krawędzi płyty w j. (≥ 0; DALEKO_OD_KRAWEDZI = brak) — z niej
 *                                      obwódka równoległa do krawędzi i brud brzegu; w: ziarno wzoru (liczba całkowita
 *                                      ≥ 1; 0 = bez układu: materiał rzutuje wzór sam z pozycji i normalnej, ziarno =
 *                                      id płyty). Burta odbita KOPIUJE dane2 burty wzorcowej (wzór lustrzany, to samo
 *                                      ziarno), a `dane.z` ma własne id. Brak pola = cała część „bez układu”.
 *                                      Pisze je pisarz siatki (`geom/siatka.js`) z pola `uklad` opisu bryły.
 *
 * @typedef {Object} UkladPlyty  Układ wzoru płyty — pole `uklad` opisu bryły u pisarza siatki.
 * @property {number[]} [os]            [ux, uy] kierunek osi u w układzie okrętu (główna krawędź płyty; domyślnie [1, 0];
 *                                      patrz `glownaKrawedz` w `geom/wielokat.js`)
 * @property {number[]} [poczatek]      [x0, y0] początek układu (domyślnie [0, 0])
 * @property {number[][]} [obrys]       wielokąt WYPUKŁY XY całej płyty (obieg przeciwny do zegara): wierzch bryły dostaje
 *                                      odległość od krawędzi i podział na ramę (`podzielRame`)
 * @property {number} [rama]            szerokość pasa przy krawędzi dzielonego dokładnie (domyślnie 10 j.)
 * @property {number} [wzor]            ziarno wzoru (domyślnie idPlyty)
 *
 * @typedef {Object} MasaProbna  Bryła kadłuba wewnętrznego OKRĘTU PRÓBNEGO `zero` (do jego usunięcia).
 * @property {string} id
 * @property {number[][]} obrys         wielokąt XY (przeciwnie do zegara)
 * @property {number} z0
 * @property {number} z1
 * @property {number[][]} plaszczyzny   [nx, ny, nz, d] — wnętrze: n·p ≤ d
 *
 * @typedef {'pancerz' | 'otwarte' | 'pasBurty' | 'fartuch' | 'styk' | 'dno'} Pokrycie
 *           Co leży na ścianie masy (albo na jej odsłoniętej części): 'pancerz' — płyta (wierzch) albo stopień
 *           między płytami; 'otwarte' — bez płyt, widać szkielet i systemy (rów, ściana rowu, pole rur);
 *           'pasBurty' — bok kadłuba: krawędź płyty, pod okapem cofnięty pas maszynowni, niżej listwa;
 *           'fartuch' — pancerz boczny (ściany nadbudówki, czoło zęba, pawęż); 'styk' — ściana wspólna
 *           z sąsiednią masą; 'dno' — spód (pokład denny).
 *
 * @typedef {Object} ScianaMasy  Ściana masy (etap 1; `gen/forma/masy.js`).
 * @property {'gora' | 'dol' | 'bok'} rodzaj
 * @property {number} [krawedz]         bok: numer krawędzi obrysu (od punktu i do i + 1)
 * @property {number[]} n               normalna jednostkowa na zewnątrz
 * @property {number[][]} wielokat      cała ściana: punkty [x, y, z], obieg przeciwny do zegara patrząc z zewnątrz
 * @property {string[]} sasiedzi        bok: masa po drugiej stronie tej samej krawędzi (0 albo 1 — wierzchołki sąsiadów
 *                                      leżące w środku krawędzi są do obrysu dopisane); wierzch: masy stojące na tej;
 *                                      spód: masa, na której ta stoi
 * @property {Pokrycie} pokrycie        pokrycie części odsłoniętej ('styk' — ściana zakryta w całości)
 * @property {{ id: string, wielokat: number[][] }[]} styk   części wspólne ze ścianami sąsiadów
 * @property {{ strona: 'cala' | 'nad' | 'pod', pokrycie: Pokrycie, wielokat: number[][] }[]} [odsloniete]
 *           bok: części odsłonięte — cała ściana bez sąsiada, część NAD wierzchem sąsiada, część POD jego spodem.
 *           Pokrycie części NAD (`pokrycieNad` w masy.js): ściana rowu — 'otwarte'; nadbudówka — 'fartuch' (także nad
 *           rowem); bryła kadłuba nad rowem — 'otwarte', a z pancerną burtą — 'fartuch'; nad niższą płytą — 'pancerz'
 *
 * @typedef {Object} Masa  Bryła WYPUKŁA okrętu (etap 1): wypukły obrys w rzucie, płaski spód, jedna płaszczyzna wierzchu.
 *           Z mas powstaje szkielet (klatka po krawędziach i ścianach każdej masy), z pokrycia ścian — płyty pancerza.
 * @property {string} id                nazwa stała i czytelna; burta odbita ma id + '-p'
 * @property {'kadlub' | 'row' | 'nadbudowka'} rola
 * @property {number} poziom            0 = rów (bez płyt), 1 = pokład pancerza i stopień pod nim, 2, 3… = piętra wyżej
 * @property {number} pz                wierzch (zawias połaci) w poziomach specyfikacji: z = poziomySpec(spec).z(pz)
 * @property {'L' | 'P' | 'os'} strona  lewa burta (+Y), prawa (lustro), masa w osi (jedna, symetryczna)
 * @property {string | null} lustro     id masy wzorcowej (lewej), gdy ta jest jej odbiciem; inaczej null
 * @property {string | null} para       id masy po drugiej burcie (null dla masy w osi)
 * @property {number[][]} obrys         wielokąt WYPUKŁY XY, przeciwnie do zegara (z wierzchołkami sąsiadów na krawędziach).
 *                                      Sąsiednie masy mają te same punkty BIT W BIT (wspólne słupy szkieletu). W jednym
 *                                      punkcie rzutu wierzchy sąsiadów są równe (do 1e-6 j. — płaszczyzny połaci
 *                                      spotykających się na krawędzi naroża liczą się osobno, węzły sklejaj z tolerancją)
 *                                      albo różnią się o ≥ 2 j. (stopień); tak samo spody
 * @property {number} zDol              płaski spód: kil, spód nazwany tabeli mas (płytsze bryły burtowe) albo wierzch
 *                                      masy, na której ta stoi
 * @property {number} zGora             najwyższy punkt wierzchu
 * @property {number} zGoraMin          najniższy punkt wierzchu (połać)
 * @property {number[]} gora            PŁASZCZYZNA wierzchu [nx, ny, nz, d] (n jednostkowe, nz > 0): z = (d − nx·x − ny·y) / nz
 * @property {{ zawias: number[][], kier: number[], kat: number } | null} polac   połać: prosta zawiasu (dwa punkty
 *                                      [x, y, z]), kierunek spadku [dx, dy], kąt od poziomu w stopniach
 * @property {string | null} na         id masy, na której ta stoi (wieża); null — spód własny
 * @property {'pancerz' | 'otwarte'} pokrycieGory
 * @property {Pokrycie} pokrycieBurty   pokrycie ścian bocznych bez sąsiada
 * @property {boolean} dziuraSprite     sprite gry ma w tym miejscu przezroczystość (rów z dnem)
 * @property {object} bryla             ta sama bryła w formacie `geom/bryla.js` (cięcie, test „w kadłubie”)
 * @property {number} objetosc
 * @property {ScianaMasy[]} sciany      [wierzch, spód, bok krawędzi 0, bok krawędzi 1, …]
 * @property {string} opis              co to jest na wzorze i skąd wysokość
 *
 * @typedef {Object} Plyta  Płyta pancerza (naklejki, detale, zrywanie).
 * @property {number} id                id > 0, to samo co `dane.z` jej wierzchołków
 * @property {number} poziom            numer poziomu (0 = stopień dolny, 1 = pokład pancerza, 2… wyżej)
 * @property {number[]} srodek          [x, y, z] środek lica
 * @property {number[]} normalna        normalna lica głównego
 * @property {number} pole              pole rzutu lica
 * @property {number[][]} obrys         wielokąt XY (przeciwnie do zegara)
 * @property {number} z                 z lica głównego
 * @property {number} grubosc
 * @property {string} material
 *
 * @typedef {Object} Gniazdo  Miejsce pod system albo uzbrojenie.
 * @property {'main' | 'manewr' | 'bron' | 'rakiety' | 'pd' | 'mostek' | 'reaktor' | 'ladownia' | 'zbiornik' | 'kwatery' | 'tarcza'} typ
 * @property {string} id
 * @property {number} x
 * @property {number} y
 * @property {number} z
 * @property {number[]} kier            [dx, dy, dz] — kierunek „na zewnątrz” (dysza: kierunek wylotu)
 * @property {number} r                 promień miejsca
 * @property {string} [masa]            (etap 1) id masy, do której gniazdo należy: wieża stoi na jej wierzchu, system
 *                                      wewnętrzny leży w jej bryle, dysza siedzi na jej ścianie
 * @property {'gra' | 'wzor' | 'propozycja'} [zrodlo]   skąd pozycja: dane gry, obraz-wzór, propozycja generatora
 * @property {number[]} [kotwica]       [x, y, z] — punkt na ścianie masy, w którym oś dyszy wchodzi w kadłub (nasada)
 * @property {{ x: number, y: number, z: number, masa: string }} [wzor]   miejsce tego systemu na obrazie-wzorze,
 *                                      gdy różni się od miejsca z gry (rozstrzyga użytkownik)
 * @property {string} [lustro]          id gniazda wzorcowego (lewej burty), gdy to jest jego odbiciem
 * @property {string} [bron]            klucz broni z gry (np. 'railgun_mk2')
 * @property {string} [rodzaj]          'special' — broń specjalna ramy (działo w osi)
 * @property {boolean} [wewnatrz]       system w bryle masy (nie na wierzchu)
 * @property {number[]} [wymiar]        [dł, szer] strefy (mostek, ładownia)
 * @property {number} [odKrawedzi]      odległość od brzegu rzutu masy (j.)
 * @property {string} [uwaga]
 *
 * @typedef {Object} Semantyka
 * @property {(Masa | MasaProbna)[]} masy
 * @property {Plyta[]} plyty
 * @property {{ wezly: { x: number, y: number, z: number, szer: number }[],
 *              odcinki: { a: number, b: number, szer: number, dno: number, gora: number }[] }} rowy
 *           sieć rowów = korytarze sieci systemów (a, b — indeksy węzłów)
 * @property {number[]} wregi           stacje wręg (x)
 * @property {Gniazdo[]} gniazda
 *
 * @typedef {Object} OkretDane  Wynik `zbudujOkret(spec)` — czyste dane, deterministyczne dla tego samego spec.
 * @property {Spec} spec
 * @property {{ min: number[], max: number[] }} bounds
 * @property {Czesc[]} czesci           scalone po (warstwa, materiał)
 * @property {Semantyka} semantyka
 */

/**
 * Domyślna specyfikacja: pancernik Terra Novy (klasa IV, rzut presetu kreatora 612 × 377 j.).
 * SKALA (BRIEF § 2): wymiary to UŁAMKI L z `rozpoznanie/wzor.md` × 612 — nie liczby w j. z tego raportu (liczył dla
 * L = 1040): kadłub 0,12 L, stopień między poziomami płyt i widoczna krawędź płyty 0,013–0,016 L (stopień już
 * Z przesadą: 7 × 1,3 = 9,1), rów osi 0,054 L, rowy boczne 0,04–0,05 L, głębokość rowu 50–60% wysokości kadłuba
 * (proporcja głębokość / szerokość rowu osi ≈ 1,2 — od niej zależy cień w rowach i AO), faza 15–25% grubości płyty.
 */
export const SPEC_DOMYSLNY = Object.freeze({
  klucz: 'tn-pancernik',
  ziarno: 1,
  L: 612,
  W: 377,
  H: 74,                  // 0,12 L
  zKil: null,             // null → −0,56 H (z = 0 to oś dysz MAIN)
  zPoklad: null,          // null → zKil + H
  stopien: 7,             // × przesadaStopni = 9,1 j. (0,015 L)
  przesadaStopni: 1.3,
  gruboscPlyty: 9,        // 0,015 L
  faza: 1.8,              // 20% grubości płyty
  okap: 4,
  glebokoscRowu: 40,      // 54% wysokości kadłuba
  szerRowuOsi: 33,        // 0,054 L
  szerRowu: 26,           // 0,042 L (rowy boczne 25–30 j.; rów czytelny z kamery ≥ 22 j.)
  rozstawWreg: 32,
});

const SPEC_DODATNIE = ['L', 'W', 'H', 'stopien', 'przesadaStopni', 'gruboscPlyty', 'glebokoscRowu', 'szerRowuOsi', 'szerRowu', 'rozstawWreg'];
const SPEC_NIEUJEMNE = ['faza', 'okap'];

/**
 * Uzupełnia specyfikację domyślnymi wymiarami pancernika TN i sprawdza liczby.
 * Wynik ma stałą kolejność kluczy (pola znane, potem pola własne wariantu alfabetycznie), więc ten sam spec
 * wejściowy daje ten sam obiekt — a z nim te same bajty okrętu.
 * @param {Partial<Spec> & Record<string, unknown>} [spec]
 * @returns {Spec}
 */
export function normalizujSpec(spec = {}) {
  const we = spec || {};
  const wy = {};
  for (const k of Object.keys(SPEC_DOMYSLNY)) wy[k] = we[k] === undefined ? SPEC_DOMYSLNY[k] : we[k];
  wy.klucz = String(wy.klucz);
  wy.ziarno = ziarnoZ(wy.ziarno);
  for (const k of SPEC_DODATNIE) {
    if (!(Number.isFinite(wy[k]) && wy[k] > 0)) throw new Error(`spec.${k}: oczekiwana liczba dodatnia, jest ${wy[k]}`);
  }
  for (const k of SPEC_NIEUJEMNE) {
    if (!(Number.isFinite(wy[k]) && wy[k] >= 0)) throw new Error(`spec.${k}: oczekiwana liczba nieujemna, jest ${wy[k]}`);
  }
  if (wy.zKil == null) wy.zKil = -0.56 * wy.H;
  if (wy.zPoklad == null) wy.zPoklad = wy.zKil + wy.H;
  if (!Number.isFinite(wy.zKil) || !Number.isFinite(wy.zPoklad) || !(wy.zPoklad > wy.zKil)) {
    throw new Error(`spec: zPoklad (${wy.zPoklad}) musi leżeć nad zKil (${wy.zKil})`);
  }
  if (!(wy.glebokoscRowu < wy.zPoklad - wy.zKil)) throw new Error('spec.glebokoscRowu: rów głębszy niż kadłub');
  const wlasne = Object.keys(we).filter((k) => !(k in SPEC_DOMYSLNY)).sort();
  for (const k of wlasne) wy[k] = we[k];
  return Object.freeze(wy);
}

/**
 * Poziomy wysokości wynikające ze specyfikacji.
 * @param {Spec} spec
 * @returns {{ zKil: number, zDno: number, zPoklad: number, krok: number, z: (poziom: number) => number }}
 *   `z(1)` = pokład pancerza, `z(0)` = stopień dolny, `z(2)` = nadbudówki… (krok = stopien × przesadaStopni)
 */
export function poziomySpec(spec) {
  const krok = spec.stopien * spec.przesadaStopni;
  return {
    zKil: spec.zKil,
    zDno: spec.zPoklad - spec.glebokoscRowu,
    zPoklad: spec.zPoklad,
    krok,
    z: (poziom) => spec.zPoklad + (poziom - 1) * krok,
  };
}
