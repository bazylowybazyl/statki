// HUTA — KOMPLEKS (złączenie elementów 1–5): WSPÓLNY UKŁAD (czyste liczby, bez three i DOM).
//
// Układ odniesienia = układ dzielnicy huty, w którym liczy stanowisko rudy (`ruda/geometria.js`): x wzdłuż ringu od osi
// toru rudy, z = v (w przestrzeń), y = wysokość K-7 (116 = płaszczyzna gry). Komora wytopu z całą linią stoi w tym
// układzie BEZ OBROTU, przesunięta o (XC, ZC): x = xk + XC, z = zk + ZC, y_K7 = yk − YK (`KOMORA.deckY` 400 = płaszczyzna
// = K-7 116). Projekt i decyzje: `.tmp/huta/kompleks/PROJEKT-zlaczenie.md` (D-1 … D-30); etap 4 (OTWARTY POKŁAD, uwaga
// użytkownika „zatopili piec — stoi jak w basenie”): `.tmp/huta/kompleks/SPEC.md` § 5.
//
// Linia biegnie wzdłuż ringu (+x), kasety wyjeżdżają bramą w ścianie czołowej hali (+x, strona drogi −z), kręgi przez
// krawędź +z pokładu hali, ruda przychodzi od kosmosu (+z). PODSTAWĄ ZAKŁADU jest OTWARTY POKŁAD na poziomie pokładu hali
// (K-7 −1 584): pokład hali (element) i dołożone płyty tego samego poziomu — pod stanowiskiem rudy, pod pirsem, pas pod
// estakadą taśmy rudy i dwa place odbioru wyrobów (`POKLAD`). Płyty placu na poziomie stanowiska, ścian wokół hali, rowu,
// tuneli i szybów nie ma. STANOWISKO RUDY to osobna budowla na swoim poziomie (posadzka K-7 18 — statek dokuje
// w płaszczyźnie gry) na słupach do pokładu; taśma rudy do muru zasieku jest ta sama co w demie rudy, za murem
// PRZEDŁUŻENIE (`tail`) tą samą łamaną: grzbiet, zjazd ESTAKADĄ (≤ 12°), łuk R 220, koniec nad ogonem taśmy komory
// (PRZESYP, D-19).
//
// ZWARTOŚĆ (etap 4, rachunek `.tmp/huta/kompleks/etap4/odl.mjs`): taśma za grzbietem (y 87) schodzi do 34 j. nad ogonem
// taśmy komory (y −210) — 297 j. spadku, w planie L (−z, łuk R 220, +x); długość w planie P = XC − ZC + 8 904 j.
// Granice: zjazd ≤ 12° (P ≥ 1 400), pierścień komórek taśmy stanowiska 512 × 6 j. (całość ≤ 3 048 j., P ≤ 1 530),
// pomost górny komory (do z ZC + 900) ≥ 40 j. przed licem stanowiska (z 9 950: ZC ≤ 9 010), PIEC WIDAĆ W CAŁOŚCI
// z każdej strony — od kosmosu (+z) stanowisko nie zasłania płaszcza i nóg (płaszcz r 575, stopy nóg 130° / 230°
// na x − 501 ± 80: XC − 581 ≥ 1 010 + 10 → XC ≥ 1 601), od zachodu (−x) — z stanowiska ≥ z nóg pieca. Najmniejsza
// odległość przy tych warunkach: XC 1 610, ZC 9 000 (taśma 3 038 j., 511 / 512 komórek, zjazd 11,1°, ziarno od zasuw do
// końca 9,0 s; środek stanowiska — środek pieca 2 341 j., narożnik stanowiska — kołnierz 484 j.). Bliżej (np. XC 1 263,
// ZC 9 010 — 2 110 j., zjazd 14,4°) stanowisko stoi przed zachodnią częścią pieca i od kosmosu zasłania mu płaszcz i nogę.
//
// RUNDA 2, ETAP 1 — POZIOMY (uwaga użytkownika ze zrzutem widoku C: „gameplay niżej tak, żeby kocioł wystawał tyle
// powyżej gameplayu. Mówiąc gameplay mam na myśli statek, przeładunek, magazyn. Obniż to wszystko.”; SPEC § 7):
// PŁASZCZYZNA GRY (statek, pirs, ssawa z cyklonem, zasiek — K-7 116) leży na wysokości PIERŚCIENIA PODPÓR naczynia
// (`NACZYNIE.ring.y` = −360 komory), więc cały walec kotła (760 j., do kołnierza 400) WYSTAJE nad nią. Jedyna stała
// tego przesunięcia to `YK` (y_K7 = yk − YK): w rundzie 1 284 (kołnierz w płaszczyźnie gry), dziś −476 — komora, hala
// i linia stoją o `LIFT` = 760 j. wyżej względem stanowiska niż w rundzie 1 (pokład hali K-7 −824, 940 j. pod
// płaszczyzną gry; słupy stanowiska 594 j.). TAŚMA RUDY IDZIE POD GÓRĘ: za murem zasieku załom niwelety (`tail.crest`,
// 120 j. za bramą — łuk pionowy nie sięga muru), dalej stałe ≈ 11,4° estakadą do wlotu zatoki taśmy komory (wlot bez
// zmian: yk 74 = 434 j. nad płaszczyzną gry). Trasa w planie jak w rundzie 1 (−z, łuk R 220, +x), ale dłuższa:
// przy ≤ 12° wzniesienie 463 j. od załomu wymaga ≥ 2 180 j. w planie, więc piec stoi dalej w +x (XC 1 610 → 2 400 —
// przy 32:9 i 16:9 kadr całości ogranicza wysokość obrysu, nie szerokość). Taśma 3 848 j. = 642 komórki — pierścień
// taśmy stanowiska 1 024 komórek (opcja `beltCells`, domyślnie 512). Rachunek: `.tmp/huta/kompleks/runda2/projekt/geo.mjs`.
import { KOMORA } from '../wytop/geometria.js';
import { HALA, NACZYNIE } from '../formowanie/geometria.js';
import { DZIEL, KASETA, PRZETOP } from '../dzielenie/geometria.js';
import { ZWIJ } from '../dzielenie/zwijanieGeom.js';
import { SLED_OUT } from '../dzielenie/zwijanie.js';
import { PLAC } from './odbior.js';

const XC = 2400;
const ZC = 9000;
/** Płaszczyzna gry (K-7 116) = pierścień podpór naczynia: y_K7 = yk − YK. */
const YK = NACZYNIE.ring.y - 116;
/** O tyle komora z linią stoi wyżej w scenie niż w rundzie 1 (kołnierz kotła nad płaszczyzną gry) [j.]. */
const LIFT = KOMORA.deckY - NACZYNIE.ring.y;
const BELT0 = KOMORA.belt.pts[0];

/** Przesyp: spad ziarna z bębna rudy na taśmę komory i zakładka końca rudy za ogonem taśmy komory [j.]. */
const DROP = 34;
const OVERLAP = 70;

export const KOMPLEKS = Object.freeze({
  XC, ZC, YK, LIFT,
  /** Opóźnienie styku [kroki 1/60 s]: stanowisko rudy (worker) idzie L kroków przed stroną (D-26). */
  L: 6,
  /** Krok całości [s]. */
  DT: 1 / 60,
  /**
   * Przedłużenie taśmy rudy (opcja `tail` geometrii stanowiska): załom niwelety 120 j. za bramą w murze na dawnej
   * niwelecie (14,4° → ≈ 11,4° pod górę), koniec w osi taśmy komory (z = ZC + 196), 70 j. za jej ogonem i 34 j. nad nią.
   */
  tail: Object.freeze({
    crest: 120,
    x: XC + BELT0[0] + OVERLAP,
    y: BELT0[1] - YK + DROP,
    z: ZC + BELT0[2]
  }),
  /** Pierścień komórek taśmy stanowiska (opcja `beltCells`; taśma pod górę ma 642 komórki). */
  beltCells: 1024,
  /** Posadzka stanowiska rudy (K-7) — nabrzeże rudy (`ruda/scena.js` FLOOR) i spód jego korpusów (KEEL). */
  floorY: 18,
  keelY: -230,
  /** Płaszczyzna gry (K-7): statek, przeładunek, magazyny (SPEC § 7 pkt 3). */
  planeY: 116
});

/**
 * WYSOKOŚĆ PRAWDZIWA (1:1) nad płaszczyzną gry [j.] punktu K-7 — wysokość projektu i symulacji (komora, linia, taśma,
 * komin, smuga liczą 1:1). RYSUNEK (runda 4, decyzja użytkownika 2026-11-21 „Jak w grze”): konwencja budowli gry
 * `k7HeightToZ` — nad płaszczyzną × `NAD` (0,42), pod nią 1:1 — dla CAŁEGO zakładu: bryły zestawu wprost (`gameHeight`),
 * moduły elementów 1:1 przez hak wierzchołków (`kompleks/wysokosci.js`), kłęby smugi mnożnikiem w shaderze. Porównanie
 * „wszystko 1:1” — `?wysokosc=1`.
 */
export const sceneHeight = (y) => y - 116;
/** Mnożnik wysokości nad płaszczyzną gry w konwencji budowli gry (`K7_ABOVE_SCALE`). */
export const NAD = 0.42;
/** Wysokość prawdziwa sceny z → rysunek w konwencji gry (pod płaszczyzną bez zmian). */
export const drawZ = (z) => (z > 0 ? z * NAD : z);
/** Wysokość K-7 → rysunek w konwencji gry (= `k7HeightToZ`). */
export const gameHeight = (y) => drawZ(y - 116);
/**
 * Wysokość K-7 do zestawu budowli portowych (który ściska nad płaszczyzną × 0,42), dla której bryła wyjdzie 1:1:
 * `k7HeightToZ(k7ForTrueHeight(y)) = y − 116`.
 */
export const k7ForTrueHeight = (y) => (y > 116 ? 116 + (y - 116) / 0.42 : y);

/** Komora → kompleks (plan): out[0] = x, out[1] = z. */
export function chamberToComplex(xk, zk, out = [0, 0]) { out[0] = xk + XC; out[1] = zk + ZC; return out; }
/** Kompleks → komora (plan). */
export function complexToChamber(x, z, out = [0, 0]) { out[0] = x - XC; out[1] = z - ZC; return out; }
/** Wysokość komory → K-7 kompleksu. */
export const chamberYToK7 = (yk) => yk - YK;
/** K-7 → wysokość komory. */
export const k7ToChamberY = (y) => y + YK;

/** Hala (pokład 1 700 j. pod płaszczyzną) w układzie kompleksu: obrys płyty pokładu, wierzch (K-7) i grubość. */
export const HALA_K = Object.freeze({
  x0: HALA.deck.x0 + XC, x1: HALA.deck.x1 + XC, z0: HALA.deck.z0 + ZC, z1: HALA.deck.z1 + ZC,
  deckY: HALA.deckY - YK, thick: HALA.deck.thick
});

/**
 * STANOWISKO RUDY jako budowla: platforma [x0, z0, x1, z1] (posadzka K-7 18, spód korpusów −230) — od lica 50 j. przed
 * murem zasieku od strony pieca (z0; `buildOreYardScene` opcja `nearZ`) do krawędzi nabrzeża (z1). Pirs (`geo.pier`)
 * stoi dalej w +z. Pod platformą i pirsem — słupy do pokładu (`szew.js`).
 */
export const STANOWISKO = Object.freeze({ x0: -1010, x1: 1010, z0: 9950, z1: 11450 });

/**
 * PRZESYP (konto i bryła): lej pod okapem nad ogonem taśmy komory. `cap` — pojemność leja [ziarna, 4 t], `jamOn` /
 * `jamOff` — zator taśmy rudy (histereza; `jamOn` = cap − (L + 1) · 30: taśma rudy wiezie najwyżej jedną komórkę
 * 30 ziaren na krok, a rozkaz zatoru dochodzi do stanowiska po L + 1 krokach — lej nie przekroczy `cap`), `feedMax` —
 * najwięcej ziaren na krok na taśmę komory (1 920/s). `hood` — okap [x0, z0, x1, z1] i wysokości (K-7) dachu i fartuchów.
 * `inlet` — otwór w ścianie czołowej skrzyni zatoki (układ KOMORY: z, y; ta sama liczba co `formowanie/otoczenie.js`).
 */
export const PRZESYP = Object.freeze({
  cap: 512,
  jamOn: 512 - (6 + 1) * 30,
  jamOff: 512 - (6 + 1) * 30 - 64,
  feedMax: 32,
  drop: DROP,
  overlap: OVERLAP,
  // dach na yk 156 (82 j. nad końcem taśmy rudy), fartuchy ±z do yk 62, ściana nad taśmą komory (+x) do yk 88 —
  // wysokości K-7 z układu komory (w rundzie 1: −128 / −222 / −196, dziś 632 / 538 / 564)
  hood: Object.freeze({ x0: XC + KOMORA.bay.x0 + 4, x1: XC + BELT0[0] + OVERLAP + 52, z0: ZC + BELT0[2] - 76, z1: ZC + BELT0[2] + 76, roof: 156 - YK, skirt: 62 - YK, back: 88 - YK }),
  inlet: Object.freeze({ z0: 116, z1: 276, y0: -40, y1: 130 })
});

/**
 * ODBIÓR WYROBÓW na otwartym pokładzie (etap 4; transport robi osobna sesja): bramy WYJAZD jak w demie wytopu — kaseta
 * jedzie bramą w ścianie czołowej hali torem wyjazdu (`DZIEL.wall`, `DZIEL.exit`, `KASETA.exit.dx`), krąg na saniach
 * przez krawędź +z pokładu torem sań (`ZWIJ.Z[k].xStand`, długość `SLED_OUT` + 60, półszerokość 160 — `dzielenie/bryly.js`
 * ZW_BRYLY.tunnel). (etap 7) Tory są w kompleksie OTWARTE od góry (opcja obrazu złożenia `exitOpen`), a za ich końcem
 * stoją STOŁY PLACU ODBIORU (`odbior.js`): kaseta przesuwa się w +x na stół P-K (`table` — [x0, z0, x1, z1] i wierzch
 * K-7 na wysokości dna toru), krąg w +z na stół P-R swojej linii (`tables`). Pod torami i stołami — PLACE ODBIORU (płyty
 * pokładu, `apron` [x0, z0, x1, z1]); `x`, `z` — środek miejsca wyrobu na stole.
 */
const KAS_X1 = XC + DZIEL.wall.x1 + KASETA.exit.dx;                     // koniec toru kaset (dawne czoło tunelu)
const KAS_Z = ZC + (DZIEL.exit.z0 + DZIEL.exit.z1) / 2;
const KAS_T1 = XC + KASETA.x1 + PLAC.kasDx1 + 25;                       // koniec stołu kaset
const KR_TUNNEL = SLED_OUT + 60;
const KR_HALF = 160;
const KR_T1 = ZC + PLAC.krZ1 + 170;                                     // koniec stołów kręgów
export const ODBIOR = Object.freeze({
  PK: Object.freeze({
    name: 'P-K', sub: 'ODBIÓR KASET', x: XC + (KASETA.x0 + KASETA.x1) / 2 + PLAC.kasDx1, z: KAS_Z,
    apron: Object.freeze([HALA_K.x1, ZC + DZIEL.exit.z0 - 70, KAS_T1 + 70, ZC + DZIEL.exit.z1 + 70]),
    tunnel: Object.freeze({ x0: XC + DZIEL.wall.x1, x1: KAS_X1 + 10, z0: ZC + DZIEL.exit.z0 - 10, z1: ZC + DZIEL.exit.z1 + 10, bottom: DZIEL.exit.y0 - 12 - YK }),
    table: Object.freeze({ x0: KAS_X1, x1: KAS_T1, z0: ZC + DZIEL.exit.z0 - 10, z1: ZC + DZIEL.exit.z1 + 10, top: DZIEL.exit.y0 - YK })
  }),
  PR: Object.freeze({
    name: 'P-R', sub: 'ODBIÓR KRĘGÓW', x: XC + (ZWIJ.Z[0].xStand + ZWIJ.Z[1].xStand) / 2, z: ZC + PLAC.krZ1,
    apron: Object.freeze([XC + ZWIJ.Z[0].xStand - KR_HALF - 70, HALA_K.z1, XC + ZWIJ.Z[1].xStand + KR_HALF + 70, KR_T1 + 70]),
    tables: Object.freeze(ZWIJ.Z.map((Zk) => Object.freeze({ x0: XC + Zk.xStand - KR_HALF, x1: XC + Zk.xStand + KR_HALF, z0: HALA_K.z1 + KR_TUNNEL, z1: KR_T1, top: ZWIJ.coil.y0 - 4 - YK }))),
    tunnelLen: KR_TUNNEL
  })
});

/**
 * TUNEL PRZETOPU (element dzielenia: otwór PRZETOP w ścianie czołowej i tunel za nią do `PRZETOP.x1`, na wysokości pasa):
 * wystaje za płytę hali tak jak tunel kaset — stoi na słupkach na płycie pokładu `apron` (zawrót złomu do pieca — poza
 * rundą). Obrys tunelu z `dzielenie/bryly.js` (ściany na ±(hz + 13), czoło do x1 + 10, dno do y0 − 12).
 */
export const PRZETOP_K = Object.freeze({
  tunnel: Object.freeze({ x0: XC + DZIEL.wall.x1, x1: XC + PRZETOP.x1 + 10, z0: ZC - PRZETOP.hz - 16, z1: ZC + PRZETOP.hz + 16, bottom: PRZETOP.y0 - 12 - YK }),
  apron: Object.freeze([HALA_K.x1, ZC - PRZETOP.hz - 60, XC + PRZETOP.x1 + 70, ZC + PRZETOP.hz + 60])
});

/**
 * (etap 5) PŁYTA STACJI KOMINA [x0, z0, x1, z1] za krawędzią +z hali, na wschód od naczynia: skrzynia filtra
 * z wentylatorem i komin (`komin.js`, `kominBryly.js`). Na poziomie pokładu, styka się z płytą hali. (etap 7) Komin stoi
 * 1 050 j. za krawędzią hali (z ukosa od wschodu nie zasłania nogi naczynia ani początku rękawa). (runda 2) Płyta jedzie
 * w x razem z piecem (XC + 690 … XC + 1 510).
 */
export const KOMIN_PLYTA = Object.freeze([XC + 690, HALA_K.z1, XC + 1510, 11460]);

/**
 * (runda 2, etap 2) MAGAZYN WYROBÓW — SPEC § 8 (słowa użytkownika: „i nie zrobiłeś magazynu na coile i kasety. Od razu
 * jadą do transportu, a pewnie powinny stać na magazynie i magazyn wydaje.”); projekt i rachunek:
 * `.tmp/huta/kompleks/runda2/PROJEKT-magazyn.md`. Dwa SKŁADY na poziomie gry (posadzka K-7 18 jak stanowisko rudy — SPEC
 * § 7 pkt 3), każdy na podbudowie do pokładu, przy wyjeździe swojego wyrobu (bez przewożenia wyrobu pod halą):
 *   K — SKŁAD KASET na wschód od hali (przy torze WYJAZD kaset), front wydawania na krawędzi od strony drogi (−z);
 *   R — SKŁAD KRĘGÓW na południe od hali (przy torach sań Z1 / Z2), wydawanie od strony przestrzeni (autostrada).
 * Każdy skład: siatka miejsc (kolumny `cols` w x, wiersze `rows` w z), dwie SUWNICE BRAMOWE na jednym torze (szyny wzdłuż
 * x na `rails`): zachodnia W obsługuje kolumny `W`, wschodnia E — kolumny `E` (połowy rozłączne — suwnice się nie mijają
 * i nie dzielą żadnego miejsca). Każda połowa ma SWÓJ podnośnik (`lifts[h]`) i SWOJE stanowisko wydawania (`issue[h]`)
 * — suwnice pracują niezależnie (strefa wspólna pod blokadą szeregowała obie: kaseta czekała na podnośniku 31 s).
 * `place[h]` — miejsca [kolumna, wiersz] połowy h w kolejności pierścienia (wąż: wiek rośnie wzdłuż rzędów — gradient
 * żaru).
 * KASETY: koniec toru WYJAZD (`t0` [x, z] — pokład, poza posadzką składu) → przesuw po pokładzie w +x pod szczeliną
 * posadzki (`track` — wiersz toru) do węzła podnośnika połowy (kolumna podnośnika) → przesuw poprzeczny ±z na podnośnik
 * → w górę na posadzkę → suwnica tej połowy. Skład zaczyna się 200 j. za końcem toru: z kadru X (kamera nad magazynem)
 * posadzka i wyroby na kolumnie zachodniej nie wchodzą w perspektywie nad wschodni koniec hali (test geometrii).
 * KRĘGI: koniec toru sań Z1 / Z2 (`t0`, pokład) → przesuw w +z na podnośnik linii (Z1 — połowa W, Z2 — połowa E) → w górę
 * → suwnica. Wysokości: posadzka `floorY`, spód wyrobu w spoczynku `floorY + stand`.
 */
const KAS_CX = XC + (KASETA.x0 + KASETA.x1) / 2 + KASETA.exit.dx;     // środek kasety na końcu toru WYJAZD (7 830)
const KAS_CZ = ZC + (KASETA.z0 + KASETA.z1) / 2 + KASETA.out.dz;      // (8 363)
const KR_Z0 = ZC + ZWIJ.zEnd + SLED_OUT;                              // środek kręgu na końcu toru sań (10 450)
const K_X0 = KAS_CX + 200;                                            // kolumna zachodnia składu kaset
export const MAGAZYN = Object.freeze({
  floorY: 18,
  stand: 8,
  K: Object.freeze({
    id: 'K', name: 'SKŁAD KASET', typ: 0,
    cols: Object.freeze([K_X0, K_X0 + 760, K_X0 + 1520, K_X0 + 2280, K_X0 + 3040]),
    // (runda 2, etap 4 — wada krytyka „skład K rozszerza obrys”) siatka o wiersz w +z: wiersz wydawania leży nad
    // wierszem −1 toru, szyna −z suwnic (z dźwigarami i nogami) za licem hali od drogi — obrys z0 wraca do lica hali
    // (7 750); wiersz +2 nad płytą przetopu (posadzka nad dachem tunelu przetopu, słupy poza jego obrysem)
    rows: Object.freeze([KAS_CZ - 280, KAS_CZ, KAS_CZ + 280, KAS_CZ + 560]),
    W: Object.freeze([0, 1, 2]), E: Object.freeze([3, 4]),
    rails: Object.freeze([KAS_CZ - 440, KAS_CZ + 720]),
    x0: K_X0 - 345 - 30, x1: K_X0 + 3040 + 345 + 75,
    /** wyrób: półdługość w x, półszerokość w z, wysokość */
    hx: 345, hz: 105, h: KASETA.y1 - KASETA.y0,
    /** pierścienie połów (wąż): W, E */
    place: Object.freeze([
      Object.freeze([[2, 0], [2, 2], [1, 2], [0, 2], [0, 3], [1, 3], [2, 3]].map(Object.freeze)),
      Object.freeze([[3, 0], [4, 1], [4, 2], [4, 3], [3, 3]].map(Object.freeze))
    ]),
    t0: Object.freeze([Object.freeze([KAS_CX, KAS_CZ])]),
    /** wiersz toru po pokładzie (szczelina w posadzce od końca toru do węzła najdalszego podnośnika) */
    track: 1,
    /** podnośniki połów W, E: W na północ od toru (od drogi), E na południe */
    lifts: Object.freeze([Object.freeze([1, 0]), Object.freeze([3, 2])]),
    /** wydawanie połów W, E — oba na krawędzi od strony drogi (wiersz 0) */
    issue: Object.freeze([Object.freeze([0, 0]), Object.freeze([4, 0])]),
    /** spód kasety na końcu toru WYJAZD (K-7) — wierzch platformy podnośnika na dole */
    deckY: KASETA.y0 - YK
  }),
  R: Object.freeze({
    id: 'R', name: 'SKŁAD KRĘGÓW', typ: 1,
    cols: Object.freeze([XC + ZWIJ.Z[0].xStand - 760, XC + ZWIJ.Z[0].xStand - 380, XC + ZWIJ.Z[0].xStand, XC + ZWIJ.Z[1].xStand, XC + ZWIJ.Z[1].xStand + 380, XC + ZWIJ.Z[1].xStand + 760]),
    rows: Object.freeze([KR_Z0 + 380, KR_Z0 + 760, KR_Z0 + 1140]),
    W: Object.freeze([0, 1, 2]), E: Object.freeze([3, 4, 5]),
    rails: Object.freeze([KR_Z0 + 180, KR_Z0 + 1340]),
    x0: XC + ZWIJ.Z[0].xStand - 760 - 148 - 47, x1: XC + ZWIJ.Z[1].xStand + 760 + 148 + 47,
    hx: 148, hz: 148, h: ZWIJ.coil.y1 - ZWIJ.coil.y0,
    place: Object.freeze([
      Object.freeze([[1, 0], [0, 0], [0, 1], [1, 1], [2, 1], [1, 2], [0, 2]].map(Object.freeze)),
      Object.freeze([[4, 0], [5, 0], [5, 1], [4, 1], [3, 1], [4, 2], [5, 2]].map(Object.freeze))
    ]),
    /** koniec toru sań Z1 / Z2 [x, z] (środek kręgu), podnośniki linii */
    t0: Object.freeze([Object.freeze([XC + ZWIJ.Z[0].xStand, KR_Z0]), Object.freeze([XC + ZWIJ.Z[1].xStand, KR_Z0])]),
    t0z: KR_Z0,
    track: -1,
    lifts: Object.freeze([Object.freeze([2, 0]), Object.freeze([3, 0])]),
    issue: Object.freeze([Object.freeze([2, 2]), Object.freeze([3, 2])]),
    deckY: ZWIJ.coil.y0 - YK
  }),
  /**
   * SUWNICA BRAMOWA (oba składy): masa mostu z nogami (jazda w x), wózka z głowicą (jazda w z), głowicy (podnoszenie) [t];
   * granice ruchu [v j./s, a j./s², zryw j./s³] — most, wózek, podnoszenie; wysokości nad posadzką: spód i wierzch
   * dźwigarów, wierzch wózka, grubość głowicy pola; luz nad wierzchami wyrobów przy przenoszeniu i szczelina chwytu;
   * czasy zamknięcia i otwarcia pola głowicy [s]; obrys z góry (dźwigary ±`girderX`, szerokość dźwigara, wózek, nogi).
   */
  suwnica: Object.freeze({
    mBridge: 50, mTrolley: 10, mHead: 4,
    lim: Object.freeze([320, 220, 700, 220, 220, 700]),
    hoist: Object.freeze([180, 260, 900]),
    girder0: 560, girder1: 600, trolleyTop: 680, head: 30, clear: 30, gap: 25, grip: 0.5, release: 0.5,
    girderX: 56, girderW: 40, trolleyX: 80, trolleyZ: 70, legX: 120, legZ: 30
  }),
  /** PODNOŚNIK: masa platformy [t], granice ruchu w pionie; PRZESUW (pole w szynach posadzki / pokładu): granice. */
  podnosnik: Object.freeze({ mass: 15, lim: Object.freeze([300, 260, 900]) }),
  przesuw: Object.freeze({ lim: Object.freeze([300, 200, 600]) }),
  /** WYDAWANIE: postój wyrobu na stanowisku wydawania do „załadunku” (transport — inna sesja) [s]. */
  wydanie: 8,
  /**
   * (runda 2, etap 4 — wada krytyka „wydany wyrób znika skokiem”) STÓŁ WYDAWANIA w szybie pod stanowiskiem: po postoju
   * stół opuszcza wyrób o `drop` j. pod posadzkę (plan S5, granice `lim`, masa stołu `mass` [t]), potem szyb zamykają
   * dwie KLAPY zawiasowe na długich krawędziach otworu (obrót z pionu do poziomu, `leafLim` [rad/s, rad/s², rad/s³],
   * masa liścia `leafMass` [t]); wyrób wychodzi z księgi w chwili zamknięcia (pod klapami — styk dla transportu: „wyrób
   * na dole stołu wydawania”). Pusty szyb czeka zamknięty; gdy suwnica dostaje zadanie na stanowisko, klapy się otwierają
   * (do pionu, w szyb), a stół wjeżdża na wysokość posadzki. Klapa ma grubość `leafT`.
   */
  // drop: wierzch wyrobu pod torem końca klapy w obrocie (kaseta 222 j. i liść 130 j. — ≥ 363 j.; krąg 200 j. i liść
  // 173 j. — ≥ 386 j.)
  stol: Object.freeze({ drop: 420, mass: 15, lim: Object.freeze([260, 220, 800]), leafMass: 3, leafT: 8, leafLim: Object.freeze([1.4, 2.2, 9]) })
});

/**
 * POKŁAD ZAKŁADU (etap 4): płyty na poziomie pokładu hali (wierzch `y`, grubość `thick`) poza samą płytą hali —
 * prostokąty [x0, z0, x1, z1] bez nakładania (test): pod stanowiskiem (dwa — część nad krawędzią pokładu hali leży na
 * nim), pod pirsem, PAS ESTAKADY (noga −z i noga +x taśmy rudy, ±`trestleHalf` od osi), place odbioru kaset i kręgów,
 * płyta pod tunelem przetopu. (runda 2, etap 2) Place odbioru zastępują płyty pod składami magazynu (K: od krawędzi
 * hali, R: od krawędzi +z hali przez tory sań do szyny południowej).
 */
const TR_HALF = 150;                                                   // stopy kozłów ±100 j. od osi także na łuku R 220
const TZ = ZC + BELT0[2];
const TX = -700;                                                       // oś nogi −z taśmy (`ruda/geometria.js` beltTurnX)
export const POKLAD = Object.freeze({
  y: HALA_K.deckY,
  thick: HALA_K.thick,
  trestleHalf: TR_HALF,
  pieces: Object.freeze([
    Object.freeze({ id: 'stanowisko-a', r: Object.freeze([STANOWISKO.x0, STANOWISKO.z0, HALA_K.x0, HALA_K.z1]) }),
    Object.freeze({ id: 'stanowisko-b', r: Object.freeze([STANOWISKO.x0, HALA_K.z1, STANOWISKO.x1, STANOWISKO.z1]) }),
    Object.freeze({ id: 'pirs', r: Object.freeze([400, STANOWISKO.z1, 560, 13450]) }),
    Object.freeze({ id: 'estakada-z', r: Object.freeze([TX - TR_HALF, TZ - TR_HALF, TX + TR_HALF, STANOWISKO.z0]) }),
    Object.freeze({ id: 'estakada-x', r: Object.freeze([TX + TR_HALF, TZ - TR_HALF, HALA_K.x0, TZ + TR_HALF]) }),
    Object.freeze({ id: 'magazyn-K', r: Object.freeze([HALA_K.x1, MAGAZYN.K.rails[0] - 43, MAGAZYN.K.x1 + 40, PRZETOP_K.apron[1]]) }),
    // (runda 2, etap 4) skład K o wiersz dalej w +z: płyta pod jego pasem za płytą przetopu
    Object.freeze({ id: 'magazyn-K2', r: Object.freeze([PRZETOP_K.apron[2], PRZETOP_K.apron[1], MAGAZYN.K.x1 + 40, MAGAZYN.K.rails[1] + 43]) }),
    Object.freeze({ id: 'przetop', r: PRZETOP_K.apron }),
    Object.freeze({ id: 'magazyn-R', r: Object.freeze([MAGAZYN.R.x0, HALA_K.z1, MAGAZYN.R.x1, MAGAZYN.R.rails[1] + 40]) }),
    Object.freeze({ id: 'komin', r: KOMIN_PLYTA })
  ])
});

/**
 * Obrys całego kompleksu [x0, z0, x1, z1] (pokład, stanowisko, pirs z rufą statku przy pirsie; runda 2, etap 2 — składy
 * magazynu wyrobów: K na wschód od hali, R w obrysie).
 */
export const OBRYS = Object.freeze([
  STANOWISKO.x0, Math.min(HALA_K.z0, MAGAZYN.K.rails[0] - 43), Math.max(HALA_K.x1, MAGAZYN.K.x1 + 40), 13450
]);

/**
 * (runda 2) STYK DLA MAGAZYNU WYROBÓW (etap 2 rundy 2 — SPEC § 8; ten etap go nie buduje, stoły placów działają jak
 * w etapie 7). Wszystko w układzie kompleksu (x, z; wysokości K-7):
 *   planeY / deckY — płaszczyzna gry (magazyn stoi na niej — „gameplay”, SPEC § 7 pkt 3) i pokład hali (tory WYJAZD):
 *            podnośnik pokonuje `rise` = 940 j.;
 *   wyjazd — tory WYJAZD i stoły, z których wyrób dziś znika (wejście magazynu): kasety — stół P-K na końcu toru kaset
 *            (środek wyrobu `x`, `z`, wierzch `top`), kręgi — stoły P-R linii Z1 / Z2;
 *   wolne  — prostokąty [x0, z0, x1, z1] w obrysie kompleksu, nad którymi na poziomie gry nic nie stoi i które z kamery
 *            gry nie zasłaniają pieca (kołnierz, pomost), linii (pokład hali), kopca ani stanowiska rudy z pirsem:
 *            `polnoc` — za placem kręgów (ćwiartka kadru 1 dziś pusta; obrys się nie powiększa), `wschod` — pas za końcem
 *            hali między placem kaset a placem kręgów;
 *   smuga  — korytarz smugi dymu z komina (stały ciąg `WIATR` od zakładu): magazyn w nim miałby zapas pod dymem.
 */
export const STYK_MAGAZYNU = Object.freeze({
  planeY: 116,
  deckY: HALA_K.deckY,
  rise: 116 - HALA_K.deckY,
  wyjazd: Object.freeze({
    kasety: Object.freeze({ x: ODBIOR.PK.x, z: ODBIOR.PK.z, top: ODBIOR.PK.table.top, table: ODBIOR.PK.table, tunnel: ODBIOR.PK.tunnel }),
    kregi: Object.freeze({ x: ODBIOR.PR.x, z: ODBIOR.PR.z, tables: ODBIOR.PR.tables })
  }),
  wolne: Object.freeze({
    polnoc: Object.freeze([XC + 2600, ODBIOR.PR.apron[3] + 30, OBRYS[2], OBRYS[3]]),
    wschod: Object.freeze([HALA_K.x1 + 40, PRZETOP_K.apron[3] + 30, OBRYS[2], ODBIOR.PR.apron[3]])
  }),
  smuga: Object.freeze([KOMIN_PLYTA[0], KOMIN_PLYTA[1], XC + 2400, OBRYS[3]])
});
