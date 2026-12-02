// Generator statków 3D — TABELA MAS pancernika Terra Novy (czysty moduł: bez three, bez DOM, działa w Node).
//
// To są DANE pierwszego okrętu, nie generator: rzut każdej masy odczytany ze sprite'a gry
// `src/assets/ships/terranbattleship.png` (1158 × 714 px, dziób w prawo), wysokości z obrazów-wzorów 3D
// (`.tmp/statki-3d/wzor-*.jpg`). Inny okręt = druga taka tabela; budowniczy `masyZTabeli` (masy.js) jest wspólny.
//
// JEDNOSTKA RZUTU: piksel wzorca. Punkt [px, py] to ułamek rzutu okrętu:
//   X = (px − srodekX) / szer · L        (px / 1158 = ułamek długości L, liczony od rufy)
//   Y = (osY − py) / wys · W             (py / 714 = ułamek szerokości W; oś okrętu = wiersz 356,5)
// więc tabela skaluje się z `spec.L` i `spec.W` bez żadnej liczby w j. Wzorem jest GÓRNA połowa sprite'a (py < osY,
// lewa burta, +Y); prawą burtę robi lustro. Współrzędne czytane narzędziem (wycinki z siatką co 10 px:
// `.tmp/statki-3d/narz/sprite-siatka.mjs`, obrys z alfy: `alfa-wiersze.mjs`, nakładka i miary:
// `scripts/webgpu/statki-3d-masy.mjs`), nie na oko.
//
// WYSOKOŚCI: w POZIOMACH specyfikacji — liczba p znaczy z = poziomySpec(spec).z(p) (1 = pokład pancerza, krok =
// stopien × przesadaStopni; ułamki dozwolone), 'dno' = dno rowów (zPoklad − glebokoscRowu). Spody: 'kil' (spec.zKil)
// albo nazwa z tabeli `spody` (zKil + ułamek · H — płytsze bryły burtowe: 'burta' — zęby dziobu, 'skrzydlo' — skrzydło
// burtowe), albo { na: id } (masa stoi na wierzchu innej). Połać: { p, zawias: [A, B], kat } — wierzch ma wysokość p na
// prostej zawiasu i opada pod kątem `kat` (stopnie od poziomu) w stronę, po której leży masa; albo
// { p, zawias, spadekDo: { punkt, p } } — opada tak, żeby nad punktem `punkt` mieć poziom `spadekDo.p` (kąt wynika ze
// specyfikacji); albo { p, zawias, spadekDo: { punkt, jak: id } } — nad punktem `punkt` ma tę samą wysokość co wierzch
// masy `id` (wiersz WCZEŚNIEJ w tabeli). Tak zadaje się połacie, które spotykają się na wspólnej krawędzi (naroże
// dachu): obie płaszczyzny zgadzają się na obu końcach krawędzi, więc na całej — między masami nie zostaje stopień.
//
// ZASADA WSPÓLNYCH KRAWĘDZI: masy sąsiednie dzielą DOKŁADNIE te same proste (stałe niżej) — punkty styku liczone są
// z przecięć prostych, nie wpisywane z ręki; budowniczy dopisuje wierzchołek sąsiada leżący w środku cudzej krawędzi,
// więc masy stykają się całymi ścianami i szkielet dostaje wspólne słupy.

/** Prosta przez dwa punkty (px). */
function prosta(a, b) { return { a, b }; }
/** Punkt prostej o zadanym py. */
function naY(l, y) {
  const t = (y - l.a[1]) / (l.b[1] - l.a[1]);
  return [l.a[0] + (l.b[0] - l.a[0]) * t, y];
}
/** Punkt prostej o zadanym px. */
function naX(l, x) {
  const t = (x - l.a[0]) / (l.b[0] - l.a[0]);
  return [x, l.a[1] + (l.b[1] - l.a[1]) * t];
}
/** Przecięcie dwóch prostych. */
function przetnij(l, m) {
  const x1 = l.a[0], y1 = l.a[1], x2 = l.b[0], y2 = l.b[1];
  const x3 = m.a[0], y3 = m.a[1], x4 = m.b[0], y4 = m.b[1];
  const d = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4);
  const p = x1 * y2 - y1 * x2, q = x3 * y4 - y3 * x4;
  return [(p * (x3 - x4) - (x1 - x2) * q) / d, (p * (y3 - y4) - (y1 - y2) * q) / d];
}
/** Prosta równoległa do `l` przez punkt p. */
function rownolegla(l, p) { return { a: p, b: [p[0] + l.b[0] - l.a[0], p[1] + l.b[1] - l.a[1]] }; }
/** Rzut prostopadły punktu p na prostą l. */
function rzut(l, p) {
  const ex = l.b[0] - l.a[0], ey = l.b[1] - l.a[1];
  const t = ((p[0] - l.a[0]) * ex + (p[1] - l.a[1]) * ey) / (ex * ex + ey * ey);
  return [l.a[0] + ex * t, l.a[1] + ey * t];
}

// ───────────────────────────────────────────── proste i wiersze wzorca (px)

const OS = 356.5;            // oś okrętu (środek rozwidlenia dziobu 320…393 i bloku rufowego 303…410)

// rufa
const X_PAWEZ = 42;          // pawęż bloku rufowego
const Y_ROW = 322;           // krawędź rowu osi, szyi i grzbietu nadbudówki (sprite 320…325 — jedna prosta, bez drzazg)
const Y_SKOS = 300;          // górna krawędź skosu bloku rufowego
const X_BLOK = 88;           // rufowa krawędź płaskiego wierzchu bloku rufowego (ciemna pionowa linia sprite'a); dalej ku pawęży połać
const P_NAROZE_BLOKU = [56, Y_SKOS];                         // koniec krawędzi naroża dachu bloku (sprite: 88/322 → 58/299)
const E_RUFA = prosta([159, 57], [70, 298]);                 // skośna krawędź rufy lewej ćwiartki (alfa: 158/59 … 105/203)
const E_LISTWA = prosta([185, 57], [96, 298]);               // wewnętrzna krawędź listwy rufowej (równoległa, 26 px)
const X_NADB = 168;          // rufowa ściana grzbietu nadbudówki
const X_PRZYP = 208;         // rufowa ściana skosu nadbudówki; od niej w dół idzie skośna krawędź pierwszego piętra
const Y_NADB = 250;          // dolna krawędź skosu (glacis) pierwszego piętra = górna krawędź jego płaskiego wierzchu
const D_PRZYP = prosta([X_PRZYP, Y_NADB], [X_NADB, Y_ROW]);  // skośna krawędź pierwszego piętra od rufy (przypora)
const X_CW = 300;            // ćwiartka rufowa | ramię i pas z kopułą
const X_CWW = 185;           // rufowa krawędź płyty wewnętrznej ćwiartki
const Y_CW0 = 57, Y_CW1 = 104, Y_CW2 = 165, Y_CW3 = 222;     // ćwiartka: burta, zawias połaci, dół płyty z orłem, dół płyty wewn.

// ramię skośne i nasada skrzydła
const U = prosta([300, 66], [432, 170]);                     // górna krawędź ramienia = granica skrzydła
const R = prosta([300, 124], [432, 218]);                    // dolna szyna ramienia = granica pasa z kopułą (jasna szyna 302/126 … 432/218)
const A_SKRZ = prosta([392, 14], [342, 114]);                // rufowa krawędź skrzydła (alfa: 392/14 … 365/68)
const F_SKRZ = prosta([642, 19], [718, 176]);                // dziobowa krawędź skrzydła
const Y_SK0 = 9, Y_SK1 = 84, Y_SK2 = 119, Y_SK3 = 172;       // skrzydło: burta, zawias połaci, stopień, krawędź przy rowie
const Y_PAS = 218;           // górna krawędź pasa wewnętrznego (dno rowu burtowego kończy się na niej)
const X_PAS = 432;           // pas z kopułą | pas wewnętrzny — u góry (koniec szyny R); u dołu granica schodzi do X_SZYJA
const X_SZYJA = 422;         // czoło szyi nadbudówki = początek rowu osi

// dziób
const T_ZAB = prosta([786, 75], [769, 205]);                 // rufowa ściana zęba
const D_NASADA = prosta([769, 205], [652, Y_ROW]);           // skos 45° nasady dziobu (granica pasa wewnętrznego)
const X_KLIN = 838;          // nasada | klin zęba (narożnik płyty z napisem)
const D_KLIN = prosta([X_KLIN, 205], [1154, Y_ROW]);                 // skos klina (podwójna linia sprite'a: 840/204 … 1090/298)
const O_ZAB = prosta([838, 74], [1128, 190]);                // zewnętrzna krawędź zęba
const C_ZAB = rownolegla(O_ZAB, [X_KLIN, 119]);              // załamanie połaci zęba: dolna granica najjaśniejszego pasa
                                                             // (profil jasności: 847/123, 885/138, 967/170, 1010/187 — równoległa do krawędzi);
                                                             // przechodzi przez (X_KLIN, Y_SK2): tam krawędź zęba skręca, a załamanie razem z nią
const G_ZAB = rownolegla(O_ZAB, [X_KLIN, 205]);              // zawias dachu zęba: równoległa do krawędzi przez narożnik klina
const F_ZAB = prosta([1132.5, 196], [1155.5, 302]);          // czoło zęba (alfa: ostatni piksel 1130/194 … 1154/302)
const X_CZOLO = 1097;        // koniec klina = początek bloku czołowego
const X_ROW2 = 652, X_ROW3 = X_KLIN, X_ROW4 = 1028;          // podział rowu osi; od X_ROW4 rozwidlenie jest otwarte

// punkty nazwane
const pCw = przetnij(A_SKRZ, U);                             // rufowy narożnik skrzydła na ramieniu
const pZ = naX(U, 400);                                      // koniec stopnia „Z” skrzydła na ramieniu
// Narożnik stopnia skrzydła przy rampie: na prostej RÓWNOLEGŁEJ do szyny R przez pZ (2 j. od prostej U w wierszu 172).
// Rampa jest wtedy dokładnym prostokątem z zawiasem na R, więc jej dolna krawędź leży cała na poziomie stopnia skrzydła
// (przy narożniku na prostej U krawędź kończyła się 0,9 j. nad stopniem — dwa węzły szkieletu prawie w jednym miejscu).
const pU172 = naY(rownolegla(R, pZ), Y_SK3);
const pRampaS = rzut(R, pU172), pRampaW = rzut(R, pZ);       // rampa: prostokąt między U i R
// U NASADY ZĘBA (x < X_KLIN) krawędź zewnętrzna biegnie równolegle do osi (786/75 … 838/74), więc pasy dachu też:
// profil jasności sprite'a w kolumnach 792…836 ma najjaśniejszy pas do y ≈ 121,5 na całej długości (nie wzdłuż C_ZAB).
// Załamanie nasady leży w wierszu Y_SK2 (119 — ten sam wiersz co stopień skrzydła i wierzch pomostu rur), a krawędź
// naroża dachu to pionowa linia sprite'a x = X_KLIN.
const pZabC = naY(T_ZAB, Y_SK2);                             // załamanie połaci zęba na rufowej ścianie zęba
const pZabK = [X_KLIN, Y_SK2];                               // naroże dachu: tu spotykają się cztery masy zęba
const pZabNaroznik = przetnij(O_ZAB, F_ZAB);
// Dach zęba (wzor-przod, wzor-bok): płyta-klin przy rowie osi leży stopień nad pokładem (poziom 2); grzbiet zaczyna się
// pół stopnia niżej (1,5 na zawiasie) i opada łagodnie o stopień do załamania (0,5); dalej stroma połać 45°.
const P_KLIN = 2, P_DACH = 1.5, P_ZALAMANIE = 0.5;
const DACH_ZEBA = { p: P_DACH, zawias: [G_ZAB.a, G_ZAB.b], spadekDo: { punkt: pZabK, p: P_ZALAMANIE } };
const DACH_NASADY_ZEBA = { p: P_DACH, zawias: [[769, 205], [X_KLIN, 205]], spadekDo: { punkt: pZabK, p: P_ZALAMANIE } };
// Dach boku nadbudówki: JEDNA połać od ściany nad ćwiartką (stopień nad pokładem) do grzbietu pod wieżą. Profil jasności
// sprite'a (kolumny 240…296): 213–224 w całym pasie y 224…320 (tyle co połacie burtowe; pokład ma 195), w wierszu 250
// jest tylko linia podziału płyt; wzor-pancernik, wzor-przod i wzor-bok pokazują tu jedną dużą pochyłą płytę z łatami.
const DACH_NADBUDOWKI = { p: 4, zawias: [[X_NADB, Y_ROW], [X_CW, Y_ROW]], spadekDo: { punkt: [254, Y_CW3], p: 2 } };
const pNasadaPas = naY(D_NASADA, Y_PAS);

/**
 * @typedef {Object} WierszMasy
 * @property {string} id
 * @property {'kadlub' | 'row' | 'nadbudowka'} rola
 * @property {number[][]} obrys      punkty [px, py] wzorca; masa w osi (`os: true`): PÓŁ obrysu od osi do osi (reszta lustrem)
 * @property {boolean} [os]          masa leży w osi okrętu (jedna, symetryczna); bez pola — para burtowa (lustro ma id + '-p')
 * @property {'kil' | string | { na: string }} dol   'kil', nazwa z `spody` tabeli ('burta', 'skrzydlo') albo masa pod spodem
 * @property {number | 'dno' | { p: number | 'dno', zawias: number[][], kat?: number, spadekDo?: { punkt: number[], p?: number, jak?: string } }} gora
 * @property {'pancerz' | 'otwarte'} [pokrycie]   wierzch (domyślnie: rów — 'otwarte', reszta — 'pancerz')
 * @property {'pasBurty' | 'fartuch' | 'otwarte'} [burta]  pokrycie ścian zewnętrznych (domyślnie wg roli)
 * @property {boolean} [dziuraSprite]  sprite ma tu przezroczystość (rów z dnem; do miary IoU nie liczony)
 * @property {string} opis           co to jest na wzorze i skąd wysokość
 */

/** Tabela mas pancernika Terra Novy (Bellator, klasa IV). */
export const TABELA_PANCERNIKA_TN = Object.freeze({
  klucz: 'tn-pancernik',
  wzorzec: Object.freeze({ plik: 'src/assets/ships/terranbattleship.png', szer: 1158, wys: 714, srodekX: 579, osY: OS }),
  /**
   * Spody brył burtowych: zKil + ułamek · H. Z obrazów (wzor-bok, wzor-przod; pomiar w pikselach z poprawką na kąt
   * kamery, rozrzut ±25%):
   *  - 'burta' — zęby dziobu: pionowa ściana pod połacią ~20–23 j. (wychodzi 20,5 j.); ząb ma ~0,09 L od płyty-klina
   *    do spodu (BRIEF § 9.3: czoło ~0,09–0,10 L);
   *  - 'skrzydlo' — skrzydło burtowe: ściana pod krawędzią płyty ~35–45 j. na obu obrazach, czyli około połowy burty
   *    rufowej (wychodzi 35 j.); spód skrzydła leży ~6 j. poniżej spodu zęba (na wzor-bok skrzydło sięga niżej).
   */
  spody: Object.freeze({ burta: 0.36, skrzydlo: 0.28 }),
  masy: Object.freeze([
    // ══ RUFA ═══════════════════════════════════════════════════════════════════════════════════════════════
    { id: 'blok-rufy', rola: 'kadlub', os: true, dol: 'kil', gora: 2, burta: 'fartuch',
      obrys: [[X_BLOK, OS], [X_BLOK, Y_ROW], [X_NADB, Y_ROW], [X_NADB, OS]],
      opis: 'blok rufowy w osi z kratką wlotu; płaski wierzch stopień nad pokładem, niżej niż dach nadbudówki (wzor-pancernik, wzor-bok)' },
    { id: 'blok-rufy-skos', rola: 'kadlub', dol: 'kil', burta: 'fartuch',
      gora: { p: 2, zawias: [[X_BLOK, Y_ROW], [X_NADB, Y_ROW]], kat: 45 },
      obrys: [P_NAROZE_BLOKU, naY(D_PRZYP, Y_SKOS), [X_NADB, Y_ROW], [X_BLOK, Y_ROW]],
      opis: 'skośna ściana bloku rufowego z małym napisem TERRA NOVA (wzor-bok: lico pochylone ku burcie); od rufy kończy się na krawędzi naroża dachu' },
    { id: 'blok-rufy-rufa', rola: 'kadlub', os: true, dol: 'kil', burta: 'fartuch',
      gora: { p: 2, zawias: [[X_BLOK, Y_ROW], [X_BLOK, OS]], spadekDo: { punkt: P_NAROZE_BLOKU, jak: 'blok-rufy-skos' } },
      obrys: [[X_PAWEZ, OS], [X_PAWEZ, Y_SKOS], P_NAROZE_BLOKU, [X_BLOK, Y_ROW], [X_BLOK, OS]],
      opis: 'połać rufowa bloku: wierzch opada ku pawęży (sprite: zacieniona płyta 42…88 z pionową linią x = 88 i ukośną krawędzią naroża; wzor-pancernik: ścięte naroża bloku)' },
    { id: 'rufa-listwa', rola: 'kadlub', dol: 'kil', gora: 0,
      obrys: [naY(E_RUFA, Y_CW2), naY(E_LISTWA, Y_CW2), naY(E_LISTWA, Y_SKOS), naY(E_RUFA, Y_SKOS)],
      opis: 'biała listwa-okap nad wewnętrzną beczką silnika: taras stopień pod płytą z orłem (wzor-pancernik)' },
    { id: 'maszynownia-rufy-1', rola: 'row', dol: 'kil', gora: -0.5,
      obrys: [naY(E_LISTWA, Y_CW2), [X_CWW, Y_CW2], [X_CWW, Y_CW3], naY(E_LISTWA, Y_CW3)],
      opis: 'odsłonięte pole rur za nadbudówką (część przy płycie wewnętrznej ćwiartki); ~1,5 stopnia pod pokładem' },
    { id: 'maszynownia-rufy-2', rola: 'row', dol: 'kil', gora: -0.5,
      obrys: [naY(E_LISTWA, Y_CW3), [X_PRZYP, Y_CW3], [X_PRZYP, Y_NADB], naY(D_PRZYP, Y_SKOS), naY(E_LISTWA, Y_SKOS)],
      opis: 'odsłonięte pole rur między listwą, przyporą nadbudówki i skosem bloku rufowego' },
    { id: 'cwiartka', rola: 'kadlub', dol: 'kil', gora: 1,
      obrys: [naY(E_RUFA, Y_CW1), [X_CW, Y_CW1], [X_CW, Y_CW2], naY(E_RUFA, Y_CW2)],
      opis: 'ćwiartka rufowa: płyta z orłem na pokładzie pancerza, pod nią zewnętrzna beczka silnika' },
    { id: 'cwiartka-polac', rola: 'kadlub', dol: 'kil',
      gora: { p: 1, zawias: [naY(E_RUFA, Y_CW1), [X_CW, Y_CW1]], spadekDo: { punkt: [225, Y_CW0], p: 0 } },
      obrys: [[159, Y_CW0], [290, Y_CW0], naX(U, X_CW), [X_CW, Y_CW1], naY(E_RUFA, Y_CW1)],
      opis: 'pas ćwiartki przy burcie z wpustem: połać opadająca ku burcie o stopień (najjaśniejszy pas sprite\'a; wzor-bok)' },
    { id: 'cwiartka-wewn', rola: 'kadlub', dol: 'kil', gora: 1,
      obrys: [[X_CWW, Y_CW2], [X_CW, Y_CW2], [X_CW, Y_CW3], [X_CWW, Y_CW3]],
      opis: 'płyta z lukiem między orłem a nadbudówką (ten sam pokład, osobna płyta)' },

    // ══ NADBUDÓWKA ═════════════════════════════════════════════════════════════════════════════════════════
    { id: 'nadb-skos', rola: 'nadbudowka', dol: 'kil', gora: DACH_NADBUDOWKI,
      obrys: [[X_PRZYP, Y_CW3], [X_CW, Y_CW3], [X_CW, Y_NADB], [X_PRZYP, Y_NADB]],
      opis: 'dolny pas dachu boku nadbudówki (z łatami): ta sama połać co „nadb-bok”; przy ćwiartce kończy się ścianą wysoką na stopień (wzor-pancernik: ściana z lampkami)' },
    { id: 'nadb-bok', rola: 'nadbudowka', dol: 'kil', gora: DACH_NADBUDOWKI,
      obrys: [[X_NADB, Y_ROW], [X_PRZYP, Y_NADB], [X_CW, Y_NADB], [X_CW, Y_ROW]],
      opis: 'dach boku nadbudówki z przyporą od rufy: duża pochyła płyta ~19° od stopnia nad pokładem do pół stopnia pod grzbietem (wzor-pancernik, wzor-przod)' },
    { id: 'nadb-grzbiet', rola: 'nadbudowka', os: true, dol: 'kil', gora: 4.5,
      obrys: [[X_NADB, OS], [X_NADB, Y_ROW], [X_CW, Y_ROW], [X_CW, OS]],
      opis: 'grzbiet nadbudówki w osi (blok pod wieżą): pół stopnia nad górną krawędzią dachu boku (wzor-bok: niski próg pod wieżą)' },
    { id: 'nadb-wieza', rola: 'nadbudowka', os: true, dol: { na: 'nadb-grzbiet' }, gora: 6.5,
      obrys: [[222, OS], [222, 340], [232, 330], [262, 330], [272, 340], [272, OS]],
      opis: 'wieża mostka: ośmiokąt 50 × 53 px na grzbiecie, ~18 j. wysokości (wzor-bok ~22 j.); szczyt okrętu ~0,20 L nad kilem' },
    { id: 'nadb-szyja', rola: 'nadbudowka', os: true, dol: 'kil', gora: 4,
      obrys: [[X_CW, OS], [X_CW, Y_ROW], [X_SZYJA, Y_ROW], [X_SZYJA, OS]],
      opis: 'drugie piętro: szyja z małą kopułą między grzbietem a kołnierzem działa, ~27 j. nad pokładem (wzor-bok 27, wzor-pancernik 33, wzor-przod ~50 — przyjęte 27); tuż poniżej bloku wieży' },

    // ══ RAMIĘ SKOŚNE, PAS Z KOPUŁĄ ═════════════════════════════════════════════════════════════════════════
    { id: 'ramie', rola: 'kadlub', dol: 'kil', gora: 1,
      obrys: [naX(U, X_CW), naY(U, Y_SK2), pRampaW, naX(R, X_CW)],
      opis: 'ramię skośne ćwiartka → kopuła (pas między szynami U i R, z podniesioną klapą)' },
    { id: 'row-ramienia', rola: 'row', dol: 'kil', gora: -1.5,
      obrys: [naY(U, Y_SK2), pZ, pRampaW],
      opis: 'ciemna wnęka z rurami między ramieniem a skrzydłem (trójkąt przy szynie U, sprite 366…400 × 120…172)' },
    { id: 'rampa', rola: 'kadlub', dol: 'kil',
      gora: { p: 1, zawias: [pRampaW, pRampaS], spadekDo: { punkt: pZ, p: -1 } },
      obrys: [pZ, pU172, pRampaS, pRampaW],
      opis: 'rampa łącząca pas z kopułą ze stopniem skrzydła (płyta-romb: od pokładu przy szynie R do stopnia skrzydła)' },
    { id: 'pas-kopuly', rola: 'kadlub', dol: 'kil', gora: 1,
      obrys: [naX(R, X_CW), naX(R, X_PAS), [X_SZYJA, Y_ROW], [X_CW, Y_ROW]],
      opis: 'pokład pancerza z dużą kopułą (emiter tarcz) i korytami rur' },
    { id: 'pas-wewn', rola: 'kadlub', dol: 'kil', gora: 1,
      obrys: [naX(R, X_PAS), pNasadaPas, [X_ROW2, Y_ROW], [X_SZYJA, Y_ROW]],
      opis: 'pas wewnętrzny śródokręcia: pokład pancerza między rowem burtowym a rowem osi' },

    // ══ DZIÓB ══════════════════════════════════════════════════════════════════════════════════════════════
    { id: 'nasada-dziobu', rola: 'kadlub', dol: 'kil', gora: P_KLIN,
      obrys: [[X_ROW2, Y_ROW], [769, 205], [X_KLIN, 205], [X_KLIN, Y_ROW]],
      opis: 'trójkąt nasady dziobu z orłem i napisem: płyta stopień nad pokładem pasa (wzor-przod, wzor-bok, wzor-pancernik: ściana skosu 45° ma wysokość jednej krawędzi płyty)' },
    { id: 'zab-klin', rola: 'kadlub', dol: 'burta', gora: P_KLIN,
      obrys: [[X_KLIN, 205], naX(D_KLIN, X_CZOLO), [X_CZOLO, Y_ROW], [X_KLIN, Y_ROW]],
      opis: 'płyta-klin zęba (ciąg dalszy płyty z napisem): najwyższa płyta dziobu, pół stopnia nad grzbietem (wzor-przod)' },
    { id: 'zab-nasada', rola: 'kadlub', dol: 'burta', gora: DACH_NASADY_ZEBA,
      obrys: [pZabC, pZabK, [X_KLIN, 205], [769, 205]],
      opis: 'nasada zęba za malowanym pasem: łagodna połać dachu zęba, tu równoległa do osi (krawędź płyty z orłem y = 205 → załamanie y = 119)' },
    { id: 'zab-grzbiet', rola: 'kadlub', dol: 'burta', gora: DACH_ZEBA,
      obrys: [pZabK, naX(C_ZAB, X_CZOLO), naX(D_KLIN, X_CZOLO), [X_KLIN, 205]],
      opis: 'dach zęba między klinem a załamaniem: łagodna połać ku burcie, stopień spadku (wzor-pancernik, wzor-szkielet: wierzch zęba opada od klina)' },
    { id: 'zab-polac', rola: 'kadlub', dol: 'burta',
      gora: { p: P_ZALAMANIE, zawias: [pZabK, naX(C_ZAB, X_CZOLO)], kat: 45 },
      obrys: [pZabK, [X_KLIN, 74], pZabNaroznik, przetnij(C_ZAB, F_ZAB)],
      opis: 'połać zęba wzdłuż krawędzi zewnętrznej (0,036 L, ~45°): najjaśniejszy pas rzutu; niżej pionowa ściana z pasem maszynowni' },
    { id: 'zab-polac-rufa', rola: 'kadlub', dol: 'burta',
      gora: { p: P_ZALAMANIE, zawias: [pZabC, pZabK], spadekDo: { punkt: [X_KLIN, 74], jak: 'zab-polac' } },
      obrys: [pZabC, [786, 75], [X_KLIN, 74], pZabK],
      opis: 'połać zęba u nasady (x < 838): krawędź płyty biegnie tu równolegle do osi, więc połać opada wprost ku burcie; z połacią główną spotyka się na krawędzi naroża x = 838' },
    { id: 'zab-czolo', rola: 'kadlub', dol: 'burta', gora: DACH_ZEBA, burta: 'fartuch',
      obrys: [naX(C_ZAB, X_CZOLO), przetnij(C_ZAB, F_ZAB), F_ZAB.b, [F_ZAB.b[0], Y_ROW], [X_CZOLO, Y_ROW]],
      opis: 'blok czołowy zęba (tępe czoło z oknami, wysokość ~0,09 L); wierzch — ciąg dalszy dachu zęba' },

    // ══ SKRZYDŁO BURTOWE ═══════════════════════════════════════════════════════════════════════════════════
    { id: 'skrzydlo-polac', rola: 'kadlub', dol: 'skrzydlo',
      gora: { p: 0, zawias: [naY(A_SKRZ, Y_SK1), naY(F_SKRZ, Y_SK1)], spadekDo: { punkt: [500, Y_SK0], p: -1 } },
      obrys: [naY(A_SKRZ, Y_SK1), naY(A_SKRZ, Y_SK0), [626, Y_SK0], F_SKRZ.a, naY(F_SKRZ, Y_SK1)],
      opis: 'zewnętrzny pas skrzydła z orłem i napisem: łagodna połać ku burcie, stopień spadku (najjaśniejszy pas; wzor-bok, wzor-przod)' },
    { id: 'skrzydlo', rola: 'kadlub', dol: 'skrzydlo', gora: 0,
      obrys: [naY(A_SKRZ, Y_SK1), naY(F_SKRZ, Y_SK1), naY(F_SKRZ, Y_SK2), naY(U, Y_SK2), pCw],
      opis: 'grzbiet skrzydła (pas środkowy): osobna płyta stopień POD pokładem pancerza (wzor-bok: ćwiartka z orłem zachodzi nad skrzydło)' },
    { id: 'skrzydlo-naroznik', rola: 'kadlub', dol: 'skrzydlo', gora: 0,
      obrys: [naY(U, Y_SK2), [420, Y_SK2], pZ],
      opis: 'narożnik grzbietu skrzydła przed stopniem „Z” (podwójna linia 419/119 → 400/146)' },
    { id: 'skrzydlo-stopien', rola: 'kadlub', dol: 'skrzydlo', gora: -1,
      obrys: [[420, Y_SK2], naY(F_SKRZ, Y_SK2), naY(F_SKRZ, Y_SK3), pU172, pZ],
      opis: 'stopień dolny skrzydła przy rowie burtowym (ciemna linia y = 119 — płyta niżej o stopień od grzbietu skrzydła)' },
    { id: 'row-burty', rola: 'row', dol: 'kil', gora: 'dno', dziuraSprite: true,
      obrys: [pU172, naY(T_ZAB, Y_SK3), [769, 205], pNasadaPas, naX(R, X_PAS), pRampaS],
      opis: 'rów burtowy między skrzydłem a pasem wewnętrznym: na sprite\'cie przerwa na wylot, na obrazach 3D dno z rurami' },
    { id: 'lacznik-rur', rola: 'row', dol: 'burta', gora: -2.5,
      obrys: [naY(F_SKRZ, Y_SK2), naY(T_ZAB, Y_SK2), naY(T_ZAB, Y_SK3), naY(F_SKRZ, Y_SK3)],
      opis: 'pomost wiązki grubych rur między skrzydłem a zębem dziobu (sprite: rury y 118…166); wierzch pod rurami, w połowie ściany skrzydła' },

    // ══ RÓW OSI ════════════════════════════════════════════════════════════════════════════════════════════
    { id: 'row-osi-1', rola: 'row', os: true, dol: 'kil', gora: 'dno',
      obrys: [[X_SZYJA, OS], [X_SZYJA, Y_ROW], [X_ROW2, Y_ROW], [X_ROW2, OS]],
      opis: 'rów osi: kołnierz, walec reaktora w klatce, działo główne' },
    { id: 'row-osi-2', rola: 'row', os: true, dol: 'kil', gora: 'dno',
      obrys: [[X_ROW2, OS], [X_ROW2, Y_ROW], [X_ROW3, Y_ROW], [X_ROW3, OS]],
      opis: 'rów osi: segmenty maszynowni z obręczami między nasadami dziobu' },
    { id: 'row-osi-3', rola: 'row', os: true, dol: 'kil', gora: 'dno',
      obrys: [[X_ROW3, OS], [X_ROW3, Y_ROW], [X_ROW4, Y_ROW], [X_ROW4, OS]],
      opis: 'rów osi między zębami (kręgosłup kadłuba sięga tu do kilu — zęby wiszą na nim); dalej ku dziobowi rozwidlenie jest otwarte (jak na wzor-przod)' },
  ]),
});
