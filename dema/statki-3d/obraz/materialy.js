// Generator statków 3D — materiały TSL (three r183, WebGPU). JEDEN graf na rodzaj: 'pancerz' / 'metal' / 'emisja'.
//
// Materiałów jest trzy (po jednym na rodzaj); wartości materiału z kontraktu (barwa, szorstkość, metal, emisja) siedzą
// w `mesh.userData.s3d` i czyta je `uniform().onObjectUpdate` — każda siatka ma własny bufor uniformów obiektu, więc
// kilkanaście kluczy MATERIALY nie buduje kilkunastu shaderów ani pipeline'ów. Nastawy wyglądu (rytm paneli, szerokość
// linii, zużycie) to zwykłe uniformy wspólne dla grafu — zmiana w biegu bez przebudowy. Bez `defines` i `needsUpdate`.
//
// Wejście wierzchołka (układ OKRĘTU, BRIEF § 4–5): position, normal (płaska, jednostkowa),
//   aDane  = (ton płyty −1…1, AO 0…1, id płyty ≥ 0, rodzaj lica LICO),
//   aDane2 = UKŁAD PŁYTY: (u, v — współrzędne wzoru w j., odległość od krawędzi płyty w j., ziarno wzoru ≥ 1; 0 = bez
//            układu). Z układem linie paneli idą równolegle do głównej krawędzi PŁYTY (zęby dziobu), obwódka biegnie
//            równolegle do krawędzi w stałej odległości, a burta odbita ma wzór lustrzany do wzorcowej (generator kopiuje
//            dane2 przy lustrze). Bez układu (kopuły, części pisane ręcznie) wzór rzutuje się pudełkowo w układzie okrętu.
//
// Pułapki, których ten plik pilnuje (rozpoznanie/tsl.md):
//  - pochodne ekranu liczone raz, na początku funkcji, z CIĄGŁYCH wielkości (współrzędna wzoru, pozycja, odległość od
//    krawędzi) — przed przesunięciami wierszy (`fract`, `floor`) i bez gałęzi (maski 0 / 1 z `step`, żadnego `select` / `If`);
//  - węzeł używany wiele razy = zmienna o typie ze stałej przypisana w miejscu (`zm`) — budowa grafu nie rośnie
//    wykładniczo (pułapka 40) i kolejność obliczeń jest jawna;
//  - bez `pow` (potęgi mnożeniem), `smoothstep` tylko z krawędziami low < high, dzielniki z `max(…, eps)`,
//    wektory styczne dzielone przez max(długość, eps) (nigdy `normalize` zera), odchylenie normalnej ≤ `rowek` < 1;
//  - pass cienia bierze `colorNode.a` — barwa jest jawnym vec4(rgb, 1).
// Normalna, szorstkość i AO wychodzą z funkcji barwy przez węzły `property` (jedna funkcja liczy wzór raz);
// kolejność „przypisanie przed odczytem” sprawdza tests/statki3dMaterialy.test.mjs na wygenerowanym WGSL.
//
// JASNOŚĆ: zwykłe powierzchnie zostają pod progiem bloomu gry (0,9) — świecą tylko emitery. Pancerz i metal mają
// miękki sufit wyjścia (`outputNode`): do `kolano` bez zmian, wyżej łagodnie do `sufit`. Dzięki temu metal trzyma
// szorstkość z kontraktu (miedź i stal 0,5 — rura ma linię odblasku), a odblask nie przechodzi progu.
import * as THREE from 'three/webgpu';
import {
  Fn, If, abs, asin, attribute, clamp, cos, cross, dFdx, dFdy, dot, exp, float, floor, fract, frontFacing, instanceIndex, int, length, max, min, mix,
  normalGeometry, normalLocal, normalize, output, positionGeometry, property, round, sin, smoothstep, sqrt, step, storage,
  transformNormalToView, uniform, varying, varyingProperty, vec2, vec3, vec4
} from 'three/tsl';
import { NASTAWY_ZLOMU, WIERSZE_ZLOMU as WZ, WIERSZE_BRYLY as WB, ODRZUT_TAU } from '../fizyka/zlom.js';
import { WIERSZE_RAN } from '../fizyka/rany.js';

export const RODZAJE = Object.freeze(['pancerz', 'metal', 'emisja']);

/**
 * STAN KOMÓREK (fizyka okrętu, `dema/statki-3d/fizyka/`): bufor storage `vec4[KOMOREK_MAX · 4]` — na komórkę cztery
 * wiersze (`fizyka/zgniot.js`, `zapiszKomorki`): (kod, dx, dy, dz), (czas śmierci, vx, vy, vz), (poza śmierci c, s, tx,
 * ty), (skala okrętu k — 0 = 1, `fizyka/skala.js`; reszta zapas). Kod = `StanCiala.cialo` (−2 poza szablonem, −1 martwa, 0 okręt, k ≥ 1 wrak nr k). Okręt nr j zaczyna się
 * od komórki `userData.s3dBaza` (dwa okręty dzielą bufor). Każdy wierzchołek niesie numer komórki (`aKomorka`, −1 =
 * część bez przypięcia — zawsze widoczna w siatce okrętu) i środek swojego KAWAŁKA (`aKawalek`: x, y, z, promień —
 * `fizyka/przypiecie.js`, `kawalkiCzesci`), a siatka — numer ciała, które pokazuje (`userData.s3dCialo`), i tryb
 * (`userData.s3dTryb`: 0 — ciało, 1 — ODŁAMKI). Bez przypięcia (okręt próbny, warianty generatora, glb bez fizyki):
 * aKomorka −1, ciało 0, siatka komórek wyłączona → pozycja i normalna dokładnie jak w atrybutach: obraz co do bitu jak dotąd.
 * KOMOREK_MAX to limit komórek JEDNEGO okrętu (numer komórki w siatce — do niego shader przycina numery — i rozmiar
 * tabeli najbliższych komórek) oraz domyślna POJEMNOŚĆ buforów stanu, złomu, ran i listy płyt (komórki wszystkich
 * okrętów razem: baza + komórki ≤ pojemność). Większą pojemność podaje `utworzMaterialy(…, { komorek })` — tryb pary
 * strony: 2 × KOMOREK_MAX (dwa duże okręty, np. flagowiec); tablice storage w WGSL nie mają rozmiaru, więc kod
 * shadera jest ten sam przy każdej pojemności.
 */
export const KOMOREK_MAX = 4096;
/** Wierszy vec4 na komórkę w buforze stanu. */
export const WIERSZE = 4;
/**
 * ZŁOM (`fizyka/zlom.js`): bufor złomu `s3dZlom` — WIERSZE_ZLOMU (4) × vec4 na komórkę (ta sama numeracja i baza co
 * stan): (podpora, kierunek zgniotu dx, dy, czas przeniesienia warstwy), (Δx, Δy przejścia, warstwa stosu j, grubość stosu),
 * (Vx, Vy przejścia, odstęp i grubość warstwy — styl 2), (zS, zT, zMin, zMax komórki); tabela brył `s3dBryly` —
 * WIERSZE_BRYLY (8) × vec4 na bryłę (środek w układzie okrętu + t0, prędkość świata + żywa, ω świata, poza oderwania
 * c, s, tx, ty, odrzut v0 + k, rozchylenie oś × kąt, poprawka wgniecenia, zapas). Nr bryły komórki, jej los i nr bryły
 * dolnej + 1 — wiersz 3 bufora stanu (.y los, .z bryła, .w dolna). STYL (uniform `zlomStyl`): 1 — gałęzie rundy 1
 * (liczby jak w rundzie 1), 2 — wygląd rundy 2, 3 — rundy 3 (opis w `fizyka/zlom.js`); gałęzie stylu 3 dochodzą
 * osobnym `If` albo mieszaniem z maską 0 / 1 — style 1 i 2 liczą dokładnie to, co przedtem (zrzuty bajt w bajt).
 * Wiersz 4 bufora złomu (zP, zD, pokrycie, znacznik) czytają tylko style 3–4 i maska pomiarowa 2; wiersze 5–7
 * (parametry płyty sterty) — tylko styl 4 (`ramaPlyty`, siatka płyt `wezlyPlyty`); wiersze 5–11 (arkusz: parametry,
 * prostokąt, lider, odlot) — styl 5 (`ramaArkusza`, siatka arkuszy `wezlyArkuszy`). WIERSZE_ZLOMU = 12.
 */
export const WIERSZE_ZLOMU = WZ;
export const WIERSZE_BRYLY = WB;
export const BRYLY_MAX = 1024;
/** Pozycji tabeli brył na okręt (okręt nr j — od j · BRYLY_NA_OKRET). */
export const BRYLY_NA_OKRET = 512;

/**
 * Nastawy ŻYWYCH ZNISZCZEŃ (startowe wartości uniformów `nastawyZywe`; jednostki: j., s, j/s).
 */
export const NASTAWY_ZYWE = Object.freeze({
  zawias: 1.1,         // uniesienie wolnej krawędzi płyty przy dziurze: × bok komórki × h(h + 0,35) / 1,35 (h — bliskość dziury 0…1,2)
  zarMoc: 3.2,         // (dawny żar, ?zar=1) szczyt HDR żaru świeżego brzegu rany (próg bloomu 0,9 — świeci tylko kilka klatek)
  zarTempo: 3.2,       // (dawny żar) 1/s — żar gaśnie e^(−t · tempo): po 1 s ~4%
  // ŻAR RAN (nowy, domyślny; `zarNowy` 0 — dawny żar co do wartości): TEMPERATURA brzegu w skali żaru mapy ran gry
  // (`src/3d/hullDamageMap.tsl.js`): barwa ciała czarnego (`barwaZaru`: biel ~10 HDR od T ≈ 3, żółć, pomarańcz ~1,
  // wiśnia < 0,5), stygnięcie dH/dt = −(B·H + A)·H (wzór zamknięty — `cieploRany`) i krótki błysk na wierzchu
  zarNowy: 1,          // 1 — nowy żar, 0 — dawny (strona: ?zar=1); jeden graf, wybór uniformem
  zarH0: 4.0,          // temperatura świeżego brzegu (biel)
  zarA: 0.22,          // 1/s — długi ogon stygnięcia (pomarańcz ~1 s, wiśnia po 3–4 s, ciemny metal po ~8 s)
  zarB: 1.3,           // szybkie zejście z bieli (biel → żółć w ~0,3 s, pomarańcz ~0,5 s; jak mapa ran gry)
  zarBlysk: 3.0,       // błysk rozdarcia (dodatkowa temperatura)…
  zarBlyskTau: 0.12,   // …gasnący e^(−t / τ) [s] (biały rdzeń z bloomem przez ~0,2–0,4 s)
  zarPas: 0.2,         // pas żaru przy brzegu: pole martwych komórek od tej wartości do 0,5 (≈ 0,3 boku komórki, ~4,5 j.)
  zarPlamy: 0.75,      // nierówność: gorące plamy (szum ~6 j., dryfuje) i żyłki (grzbiety szumu ~2 j.)
  zarWnetrze: 0.5,     // przekrój (warstwy szkieletu, systemów i rdzenia): żar słabszy i tylko w plamach — rozdarty metal,
                       //   nie równe szczeble kratownicy
  zarZlom: 0.75,       // najwyższa temperatura rozdartych krawędzi odłamków (bryły, sterta, arkusze; pasmo barwy ~0,5–1,8 HDR)
  zarZlomTempo: 1.8,   // odłamki stygną tyle razy szybciej niż brzeg rany
  postrzep: 0.24,      // amplituda szumu poszarpanego brzegu (w jednostkach pola dziury 0…1; 0 — brzeg po liniach komórek)
  osmalenie: 0.82,     // siła osmalenia przy brzegu dziury (barwa → sadza)
  zycieMin: 1.0,       // s — najkrótsze życie kawałka
  zycieMax: 2.5,       // s — najdłuższe
  opor: 0.45,          // 1/s — kawałki zwalniają (s(t) = (1 − e^(−k t)) / k): rozsypka czyta się z kamery, nie odlatuje w sekundę z kadru
  rozrzut: 55,         // j/s — rozrzut prędkości kawałków (hasz kawałka)
  obrot: 6.5,          // rad/s — obrót kawałka o promieniu ≤ 2 j. (większe wolniej)
  // ZŁOM przy ranie (`fizyka/zlom.js`): kształt i czasy
  zlomGrubosc: NASTAWY_ZLOMU.grubosc,   // grubość warstwy stosu [× bok komórki] (ta sama liczba co w fizyka/zlom.js)
  zlomCzas: 0.16,      // s — zgniot komórki: od kształtu sprzed śmierci do sprasowanej warstwy
  zlomPrzesun: 0.2,    // s — przeniesienie warstwy (nowa podpora, nowe miejsce w stosie)
  zlomFalda: 0.55,     // wyboczenie warstwy w pionie [× połowa fali; 1 albo 2 garby na komórkę]
  zlomFala: 2.2,       // j. — fala warstwy w poprzek (wygięcie w pionie i nierówne czoło warstwy)
  zlomPochyl: 0.12,    // pochylenie warstwy (góra przesunięta wzdłuż zgniotu o tyle × wysokość)
  zlomKawalki: 0.08,   // rad — drobny obrót kawałka w zgniocie (hasz kawałka; większy dawał „szczecinę”)
  // STYL 2 (runda 2): harmonijka — pole fałdy ciągłe w stosie (bez obrotu kawałków), bryły jasne
  zlom2Fala: 0.5,      // długość fali fałdy w poprzek stosu (wzdłuż zgniotu) [× bok komórki]
  zlom2FalaW: 2.7,     // …i wzdłuż ściany (fałdy idą skosem i falują) [× bok komórki]
  zlom2Amp: 0.24,      // amplituda fałdy [× bok komórki]; górny arkusz fałduje się w dół, dolny w górę
  zlom2Zwin: 0.6,      // zwinięcie: górny arkusz na czole stosu schodzi o tyle × (pokład − zS) (dolny — w górę)
  zlom2Wys: 0.7,       // wysokość sprasowanej komórki względem zS (× odległość od zS; nadbudówka nie stoi słupem)
  zlom2Ostrosc: 0.96,  // ostrość załamania (0 — sinus, → 1 — trójkąt z ostrymi grzbietami)
  golyMetal: 0.4,      // jasność gołego metalu (liniowo): spód i tył płyt bryły — szary, nie czarny
  pokladMin: NASTAWY_ZLOMU.pokladMin,   // (styl 3) komórka z mniejszym pokryciem płytami pokładu nie daje płatów przy kraterze
  // STYL 3 (runda 3): sterta tarana za ścianą (arkusz pokładu na wierzchu, wnętrze schowane), płaty przy kraterze,
  // światło otoczenia na złomie i bryłach
  zlom3Fala: 1.0,      // długość fali fałd arkusza sterty wzdłuż zgniotu [× bok komórki]
  zlom3FalaW: 2.4,     // …i wzdłuż czoła (fałdy idą skosem i falują) [× bok]
  zlom3Amp: 0.12,      // amplituda fałdy w górę [× bok] (× (1 + wypełnienie)); dolny arkusz × 0,6 w dół
  zlom3Ostrosc: 0.9,   // ostrość załamań fałd (→ 1 — trójkąt z ostrym grzbietem)
  zlom3Wznos0: 0.25,   // wznos sterty ponad pokład podpory przy 3+ warstwach [× bok]
  zlom3Wznos: 0.55,    // …i dodatkowo przy pełnym wypełnieniu (objętość, która nie mieści się w głębokości sterty)
  zlom3Gest: 0.3,      // gęstość zgniecionego materiału (długość kolumny × gęstość − głębokość sterty = nadmiar w górę)
  zlom3Bok: 0.4,       // rozpłynięcie sterty wzdłuż czoła przy pełnym wypełnieniu (w × (1 + bok))
  zlom3Zwin: 0.85,     // zawinięcie czoła: arkusze schodzą ku środkowi wysokości (1 — czoło zamknięte)
  platek: 0.45,        // płaty przy kraterze: kawałki pokładu bliżej ściany niż tyle [× bok] zostają odgięte przy ścianie
  platekKat: 1.0,      // rad — średnie odgięcie płatu (78% do środka krateru, reszta na zewnątrz, słabiej)
  zawias3: 0.35,       // mnożnik zawiasu brzegu rany w stylu 3 (płaty krateru zamiast unoszenia krawędzi)
  swiatloBryl: 0.14,   // światło otoczenia brył (× albedo, emisja): strona od słońca nie jest czarna
  swiatloZlomu: 0.12,  // …złomu (sterta, wnętrze przy ścianie krateru, płaty)
  wnetrzeGora: 0.45,   // odchylenie normalnej wnętrza w złomie ku górze (goły metal łapie światło, nie czarne prążki)
  zebra: 0.32,         // ściemnienie linii żeber i ram na spodzie płyt brył (goły metal ze strukturą)
  // STYL 4 (runda 4): sterta z GRUBYCH PŁYT (pokład komórki na płycie z siatki instancji, pochylony, z jednym załamaniem;
  // reszta komórki — niski rdzeń z gołego metalu pod płytami), światło otoczenia o połowę słabsze
  zlom4Stos: NASTAWY_ZLOMU.stos4,     // głębokość widocznej sterty [× bok] (ta sama liczba co w fizyka/zlom.js)
  zlom4Wcisk: NASTAWY_ZLOMU.wcisk4,   // czoło sterty za ścianą podpory [× bok]
  plytaWstaje: 0.25,   // s — płyta świeżo zgniecionej komórki wstaje z położenia pokładu do sterty
  plytaWznos: 0.08,    // garb sterty: zawias płyty w środku głębokości sterty tyle [× bok] wyżej (płyty leżą na rdzeniu, nie wiszą)
  plytaPodklad: 1.0,   // j. — wierzch grubej płyty pod pokładem komórki (pokład z geometrii leży na płycie)
  plytaRelief: 2.5,    // j. — rzeźba pokładu komórki zostaje do tej głębokości pod pokładem, głębiej spłaszczona × 0,05
  plytaPostrzep: 0.08, // poszarpanie krawędzi płyty [× bok] (na zewnątrz, z haszu wierzchołka obrysu)
  zlom4Wznos: 0.06,    // rdzeń sterty: wierzch tyle [× bok] nad pokładem podpory (płyty stoją wyżej)…
  rdzenGleb: 0.35,     // …spód tyle [× bok] pod nim (cała wysokość zgniecionej komórki w tym pasie)
  rdzenCiemny: 0.35,   // ściemnienie gołego metalu rdzenia (ciemnoszary, widoczny tylko w szczelinach)
  swiatlo4Bryl: 0.07,  // światło otoczenia brył w stylu 4 (połowa stylu 3)
  swiatlo4Zlomu: 0.06, // …złomu i płyt
  // STYL 5 (runda 5): sterta z DUŻYCH POGIĘTYCH ARKUSZY (kilka komórek na arkusz, 1–2 załamania, skręcenie; nadmiar
  // odlatuje w układzie ofiary) — siatka arkuszy `wezlyArkuszy`, pokład i rdzeń komórek w ramie lidera
  zlom5Stos: NASTAWY_ZLOMU.stos5,     // głębokość widocznej sterty [× bok] (ta sama liczba co w fizyka/zlom.js)
  plytaWstaje5: 0.35,  // s — arkusz wstaje z położenia pokładu do sterty (0,25–0,4 s)
  arkuszWznos: 0.08,   // garb sterty arkuszy [× bok]
  arkuszPostrzep: 0.12, // poszarpanie obrysu arkusza [× bok] (na zewnątrz, z haszu wierzchołka obrysu)
  arkuszKraw: 1.3,     // jasność krawędzi cięcia arkusza (goły metal × tyle; płyty stylu 4 — 0,8)
  arkuszSadza: 0.5,    // brud i sadza na arkuszach: 45% równo + plamy ~1 komórki (pokład na arkuszu i lico arkusza; krawędź cięcia bez)
  // STOPNIE ZNISZCZENIA (`fizyka/rany.js`, bufor `s3dRany`): pole stopnia F (dwuliniowo ze środków żywych komórek tego
  // samego ciała) + szum brzegu; pancerz, detal i emisja nad wysokością podziału komórki znikają od F > 0,5, systemy od
  // F > 1,5; martwa komórka (złom, bryły, płatki) — wg stopnia sprzed śmierci, bez pola. Bufor zerowy (bez ran) — 0.
  ranyPostrzep: 0.3,   // amplituda szumu granicy stopni (w stopniach; ~±0,3 boku komórki, oktawa ~5 j.)
  ranyOsmal: 0.12,     // osmalenie odsłoniętego wnętrza w stopniu 1…
  ranyOsmal2: 0.3,     // …i dodatkowo × (F − 0,5) (stopień 2 ciemniejszy)
  ranyOsmalBrzeg: 0.55, // osmalenie pancerza przy brzegu zerwania (pas, w którym płyta została)
  ranyZar: 0.45,       // temperatura brzegu zerwania × średnia temperatura świeżych stopni sąsiadów (`cieploRany`)
  ranyZarWnetrze: 0.35, // …i plam we wnętrzu zerwanej komórki (× `zarWnetrze`, tylko gorące plamy szumu)
  ranyPas: 0.22,       // pas żaru przy granicy stopnia (w stopniach pola F)
  ranyOsmalDno: 0.5,   // osmalenie dolnego pancerza (dna) pod zerwanym pokładem — ciemne tło, na którym widać kratownicę
  ranyGoly: 0.35,       // odsłonięta kratownica: barwa ku gołemu metalowi (`golyMetal`) — nie ginie w cieniu (systemy — swoja barwa)
  ranySwiatlo: 0.12,   // światło otoczenia odsłoniętego wnętrza (× albedo; dno — połowa) — kratownica i systemy nie są czarne
  ranyAo: 0.6,         // zdjęcie AO z wierzchołków odsłoniętego wnętrza (AO zamkniętego kadłuba)
});

/**
 * Węzły ŻYWYCH ZNISZCZEŃ jednego materiału (uniformy obiektu osobne na materiał):
 *
 * ETAP WIERZCHOŁKÓW (`positionNode`, także w passie cienia):
 *  - tryb CIAŁA (s3dTryb 0): wierzchołek komórki innego ciała albo martwej zwija się do punktu (jak dotąd). Żywy idzie
 *    za węzłami: przesunięcie = interpolacja dwuliniowa (dx, dy, dz) ze środków czterech sąsiednich komórek, wagi tylko
 *    z komórek TEGO SAMEGO ciała (renormalizowane; bez żadnej — własna komórka) — pole ciągłe w spoczynku, więc dwa
 *    powielone wierzchołki jednego punktu idą razem (bez szpar i schodków). Do tego ZAWIAS: pole bliskości dziury
 *    h = Σ wagi martwych komórek × amplituda z haszu komórki unosi wolną krawędź płyty przy wyrwie (z += A · h²;
 *    A = `zawias` × cs × `giecie` materiału — płyty pełna, kratownica i rury mniej). Normalna = kofaktor jakobianu
 *    pola (pochodne wag dwuliniowych w miejscu) × normalna atrybutu — cieniowanie widzi wgniecenia i fałdy.
 *  - tryb ODŁAMKÓW (s3dTryb 1; jedna kopia siatki na materiał): rysuje TYLKO komórki martwe od < życia kawałka. Kawałek
 *    (aKawalek) startuje z pozy właściciela w chwili śmierci (wiersz 2) i wgniecenia sprzed niej, leci z prędkością
 *    komórki (wiersz 1: silnik + pęd broni) × hasz kawałka + rozrzut, zwalnia (`opor`), koziołkuje wokół osi z haszu
 *    (prędkość ∝ 1 / promień), po 55% życia kurczy się do środka i znika. Wynik w świecie dema (macierz siatki = rama).
 * ETAP FRAGMENTÓW (`odrzuc`, `rana`, `zar` — z położenia SPOCZYNKOWEGO piksela):
 *  - BRZEG DZIURY poszarpany: pole „obce” O (komórki martwe i cudze, dwuliniowo) + szum (~5 j. i ~1,5 j.) > 0,5 —
 *    piksel odrzucony (brzeg wchodzi zygzakiem w żywą komórkę albo wystaje nad martwą, zamiast iść po liniach komórek);
 *    poza szablonem (okapy, lufy) — dawna reguła kotwicy (`najblizsze`): piksel nad cudzą kotwicą poza własną komórką;
 *  - `rana` 0…1 — osmalenie przy dziurze, `zar` — HDR świeżego brzegu (gaśnie w ~1 s).
 * Siatka komórek: `uSiatka` (X0, Y0, 1 / cs, nx), `uSiatka2` (ny, cs, —, —); nx = 0 (bez fizyki) wyłącza wszystko.
 * `uCzas` — zegar fizyki [s] (wspólny).
 */
/**
 * PRZEJŚCIE warstwy złomu stylu 2–4 (Hermite: Δ = z1.xy, V = z2.xy, start z0.w; przed startem Δ + V t) w chwili `czas`;
 * `pelny` — zamrożone Δ (bryła ze stosu). Ten sam wzór co `przejscie2` w fizyka/zlom.js. Wołać w `Fn`.
 */
function przejscieWarstwy(z0, z1, z2, czas, Z, pelny) {
  if (pelny) return zm(z1.xy, 'vec2');
  const Tp = zm(max(Z.zlomPrzesun, 1e-3));
  const tr = zm(max(czas.sub(z0.w), -0.05));
  const sp = zm(clamp(tr.div(Tp), 0.0, 1.0));
  const s2 = zm(sp.mul(sp)), s3 = zm(s2.mul(sp));
  const h00 = zm(s3.mul(2.0).sub(s2.mul(3.0)).add(1.0));
  const h10 = zm(s3.sub(s2.mul(2.0)).add(sp));
  const przed = zm(step(tr, 0.0));
  return zm(mix(z1.xy.mul(h00).add(z2.xy.mul(Tp.mul(h10))), z1.xy.add(z2.xy.mul(tr)), przed), 'vec2');
}

/**
 * Styl 4: ZANIK różnicy głębokości płyty: Δδ h00 + Δv T h10 (wiersz 1 .z i .w, start przejścia z0.w; `pelny` — Δδ zamrożone
 * w chwili oderwania) — ten sam wzór co `ZlomOkretu._zanik`. Wołać w `Fn`.
 */
function zanikWarstwy(z0, z1, czas, Z, pelny) {
  if (pelny) return z1.z;
  const T = zm(max(Z.zlomPrzesun, 1e-3));
  const sp = zm(clamp(czas.sub(z0.w).div(T), 0.0, 1.0));
  const s2 = zm(sp.mul(sp)), s3 = zm(s2.mul(sp));
  return zm(z1.z.mul(s3.mul(2.0).sub(s2.mul(3.0)).add(1.0)).add(z1.w.mul(T).mul(s3.sub(s2.mul(2.0)).add(sp))));
}

/**
 * STYL 4 — RAMA PŁYTY STERTY (sztywna płyta jednej zgniecionej komórki; ten sam wzór liczy `punktPlyty4` w
 * fizyka/zlom.js do pomiaru płynności). Wejście (węzły): cs, Z (nastawy żywe), d (kierunek zgniotu), off (odstęp warstwy
 * z2.z), przes (przejście warstwy), B (miejsce warstwy w xy z przejściem: środek podpory + jej wgniecenie − d · off + przes),
 * zPk + wKz (pokład zgniecionej komórki i jej wgniecenie w z — wysokość płyty; zPs, wPz — nieużywane), a (wstawanie
 * 0…1), P5–P7 (wiersze 5–7 bufora złomu). Głębokość płyty od czoła sterty δ = (½ − wcisk4) bok − off + Δ·d wyznacza
 * pochylenie (strome na czole, łagodniejsze w środku, strome w głębi), garb sterty i TONIĘCIE starszych płyt za stertą
 * (δ > stos4: zawias pod pokład podpory, płyta maleje do 0,2). a = 0 — płyta leży płasko na swojej komórce (bok × bok,
 * σ d od zawiasu: przy a = 0 punkt płyty to dokładnie punkt pokładu komórki), a = 1 — w stercie. Punkt płyty (s wzdłuż,
 * w w bok, t po normalnej): s ≤ fa — O + Dir s + E w + N t, dalej — O + Dir fa + Dir2 (s − fa) + E w + N2 t (załamanie).
 * Wołać w `Fn`.
 */
function ramaPlyty({ cs, Z, d, off, przes, B, zPk, wKz, a, P5, P6, P7, ddl }) {
  const e = zm(vec2(d.y.negate(), d.x), 'vec2');
  const sig = zm(P7.w);
  const D = zm(max(cs.mul(Z.zlom4Stos), 1.0));
  const dl = zm(cs.mul(float(0.5).sub(Z.zlom4Wcisk)).sub(off).add(dot(przes, d)).add(ddl));
  const x = zm(clamp(dl.div(D), 0.0, 1.0));
  const przod = zm(float(1.0).sub(smoothstep(0.0, cs.mul(0.5), dl)));
  const glab = zm(smoothstep(D.mul(0.4), D, dl));
  const th1 = zm(P5.x.add(P5.y.sub(P5.x).mul(przod)).add(P5.z.sub(P5.x).mul(glab)));
  const q = zm(smoothstep(D.sub(cs.mul(0.1)), D.add(cs.mul(1.6)), dl));
  // płyta schowana (δ za stertą) wraca POD środek sterty (δ → ½ stos4) i tonie — nie ciągnie się rzędem za stertą
  const wstecz = zm(q.mul(dl.sub(D.mul(0.5))));
  const garb = zm(x.mul(x.oneMinus()).mul(4.0));
  const lift = zm(cs.mul(Z.plytaWznos.mul(garb).sub(0.02).add(P5.w.mul(0.06))).mul(q.oneMinus()).sub(q.mul(cs).mul(0.95)));
  const sk = zm(mix(float(1.0), float(1.0).sub(q.mul(0.88)), a));
  const kL = zm(mix(float(1.0), P7.x, a).mul(sk));
  const kW = zm(mix(float(1.0), P7.y, a).mul(sk));
  const L = zm(cs.mul(kL));
  const tk = zm(cs.mul(P7.z).mul(sk));
  const thA = zm(th1.mul(a)), psi = zm(P5.w.mul(a)), rho = zm(P6.x.mul(a)), phi = zm(P6.y.mul(a));
  const cps = zm(cos(psi)), sps = zm(sin(psi));
  const dR = zm(vec2(d.x.mul(cps).sub(d.y.mul(sps)), d.x.mul(sps).add(d.y.mul(cps))).mul(sig), 'vec2');
  const eR = zm(vec2(e.x.mul(cps).sub(e.y.mul(sps)), e.x.mul(sps).add(e.y.mul(cps))).mul(sig), 'vec2');
  const ct = zm(cos(thA)), stt = zm(sin(thA));
  const Dir = zm(vec3(dR.mul(ct), stt), 'vec3');
  const E0 = zm(vec3(eR, 0.0), 'vec3');
  const N0 = zm(cross(Dir, E0), 'vec3');
  const cr = zm(cos(rho)), sr = zm(sin(rho));
  const E = zm(E0.mul(cr).add(N0.mul(sr)), 'vec3');
  const N = zm(N0.mul(cr).sub(E0.mul(sr)), 'vec3');
  const cf = zm(cos(phi)), sf = zm(sin(phi));
  const Dir2 = zm(Dir.mul(cf).add(N.mul(sf)), 'vec3');
  const N2 = zm(N.mul(cf).sub(Dir.mul(sf)), 'vec3');
  const fa = zm(L.mul(P6.z));
  // zawias: σ = +1 — dolna krawędź przy czole kolumny (δ), σ = −1 — z tyłu (δ + rzut płyty): rzut płyty leży od δ w głąb
  const tyl = zm(step(sig, 0.0));
  const h1 = zm(e.mul(P6.w.mul(cs)).add(d.mul(tyl.mul(L).mul(cos(th1)))), 'vec2');
  const h0 = zm(d.mul(sig.mul(cs).mul(-0.5)), 'vec2');
  // wysokość: pokład SAMEJ komórki (stały — przy przejściu stosu na nową podporę płyta nie skacze o różnicę pokładów)
  const O = zm(vec3(B.add(mix(h0, h1.sub(d.mul(wstecz)), a)), zPk.add(wKz).add(lift.mul(a))), 'vec3');
  return { O, Dir, E, N, Dir2, N2, fa, kL, kW, L, tk, sig, e, phi };
}

/** Punkt płyty (s, w, t) w ramie `R` (`ramaPlyty`) — odcinek przed załamaniem albo za nim. Wołać w `Fn`. */
function punktPlyty(R, s, w, t) {
  const seg = zm(step(R.fa, s));
  const p1 = R.O.add(R.Dir.mul(s)).add(R.E.mul(w)).add(R.N.mul(t));
  const p2 = R.O.add(R.Dir.mul(R.fa)).add(R.Dir2.mul(s.sub(R.fa))).add(R.E.mul(w)).add(R.N2.mul(t));
  return zm(mix(p1, p2, seg), 'vec3');
}

/**
 * STYL 5 — RAMA ARKUSZA sterty: sztywny arkusz kilku komórek (prostokąt R8 = (uMin, uMax, wMin, wMax) względem środka
 * LIDERA, oś d przyciągnięta do siatki); ten sam wzór liczy `ZlomOkretu.punktArkusza5`. Jak `ramaPlyty`, z różnicami:
 * zawias na krawędzi prostokąta uH (σ > 0 — uMin, σ < 0 — uMax; przy a = 0 punkt arkusza (s = σ (u − uH), w = σ w) to
 * dokładnie punkt pokładu komórki), długość = uMax − uMin (× sk pod stertą), DWA załamania (φ1 w f1 L, φ2 w f2 L; f2 = 1
 * — bez drugiego), skręcenie τ wzdłuż arkusza (`punktArkusza`), zawias przesunięty w głąb o max(0, −σ cos θ1) L (rzut
 * arkusza leży od B w głąb sterty — także przewróconego). P5 = (θ środka, θ czoła, θ głębi, ψ), P6 = (ρ, φ1, f1, φ2),
 * P7 = (f2, τ, grubość × bok, σ). Wołać w `Fn`.
 */
function ramaArkusza({ cs, Z, d, off, przes, B, zPk, wKz, a, P5, P6, P7, R8, ddl }) {
  const e = zm(vec2(d.y.negate(), d.x), 'vec2');
  const sig = zm(P7.w);
  const D = zm(max(cs.mul(Z.zlom5Stos), 1.0));
  const dl = zm(cs.mul(float(0.5).sub(Z.zlom4Wcisk)).sub(off).add(dot(przes, d)).add(ddl));
  const x = zm(clamp(dl.div(D), 0.0, 1.0));
  const przod = zm(float(1.0).sub(smoothstep(0.0, cs.mul(0.5), dl)));
  const glab = zm(smoothstep(D.mul(0.4), D, dl));
  const th1 = zm(P5.x.add(P5.y.sub(P5.x).mul(przod)).add(P5.z.sub(P5.x).mul(glab)));
  const q = zm(smoothstep(D.sub(cs.mul(0.1)), D.add(cs.mul(1.6)), dl));
  const wstecz = zm(q.mul(dl.sub(D.mul(0.5))));
  const garb = zm(x.mul(x.oneMinus()).mul(4.0));
  const lift = zm(cs.mul(Z.arkuszWznos.mul(garb).sub(0.02)).mul(q.oneMinus()).sub(q.mul(cs).mul(0.95)));
  const sk = zm(float(1.0).sub(q.mul(0.8).mul(a)));
  const L = zm(max(R8.y.sub(R8.x), 1.0).mul(sk));
  const uH = zm(mix(R8.y, R8.x, step(0.0, sig)));
  const wC = zm(R8.z.add(R8.w).mul(0.5));
  const tk = zm(cs.mul(P7.z).mul(sk.add(1.0).mul(0.5)));
  const thA = zm(th1.mul(a)), psi = zm(P5.w.mul(a)), rho = zm(P6.x.mul(a)), ph1 = zm(P6.y.mul(a)), ph2 = zm(P6.w.mul(a)), tw = zm(P7.y.mul(a));
  const cps = zm(cos(psi)), sps = zm(sin(psi));
  const dR = zm(vec2(d.x.mul(cps).sub(d.y.mul(sps)), d.x.mul(sps).add(d.y.mul(cps))).mul(sig), 'vec2');
  const eR = zm(vec2(e.x.mul(cps).sub(e.y.mul(sps)), e.x.mul(sps).add(e.y.mul(cps))).mul(sig), 'vec2');
  const ct = zm(cos(thA)), stt = zm(sin(thA));
  const Dir = zm(vec3(dR.mul(ct), stt), 'vec3');
  const E0 = zm(vec3(eR, 0.0), 'vec3');
  const N0 = zm(cross(Dir, E0), 'vec3');
  const cr = zm(cos(rho)), sr = zm(sin(rho));
  const E = zm(E0.mul(cr).add(N0.mul(sr)), 'vec3');
  const N = zm(N0.mul(cr).sub(E0.mul(sr)), 'vec3');
  const c1 = zm(cos(ph1)), s1 = zm(sin(ph1));
  const Dir2 = zm(Dir.mul(c1).add(N.mul(s1)), 'vec3');
  const N2 = zm(N.mul(c1).sub(Dir.mul(s1)), 'vec3');
  const c2 = zm(cos(ph2)), s2 = zm(sin(ph2));
  const Dir3 = zm(Dir2.mul(c2).add(N2.mul(s2)), 'vec3');
  const N3 = zm(N2.mul(c2).sub(Dir2.mul(s2)), 'vec3');
  const fa = zm(L.mul(P6.z)), fb = zm(L.mul(P7.x));
  const shift = zm(max(sig.negate().mul(cos(th1)), 0.0).mul(L));
  const O = zm(vec3(B.add(d.mul(mix(uH, shift.sub(wstecz), a))), zPk.add(wKz).add(lift.mul(a))), 'vec3');
  return { O, Dir, E, N, Dir2, N2, Dir3, N3, fa, fb, L, sk, uH, wC, tk, sig, tw, ph1, q, dl, D };
}

/**
 * Punkt arkusza (s wzdłuż od zawiasu, w w bok, t po normalnej) w ramie `R` (`ramaArkusza`): oś łamana z trzech odcinków
 * (załamania w fa i fb), skręcenie β = τ (s / L − ½) obraca bok i normalną odcinka → { pos, Ds, Et, Nt }. Wołać w `Fn`.
 */
function punktArkusza(R, s, w, t) {
  const s1 = zm(min(s, R.fa));
  const s2 = zm(clamp(s.sub(R.fa), 0.0, max(R.fb.sub(R.fa), 0.0)));
  const s3 = zm(max(s.sub(R.fb), 0.0));
  const g1 = zm(step(R.fa, s)), g2 = zm(step(R.fb, s));
  const Ns = zm(mix(mix(R.N, R.N2, g1), R.N3, g2), 'vec3');
  const Ds = zm(mix(mix(R.Dir, R.Dir2, g1), R.Dir3, g2), 'vec3');
  const beta = zm(R.tw.mul(s.div(max(R.L, 1.0)).sub(0.5)));
  const cb = zm(cos(beta)), sb = zm(sin(beta));
  const Et = zm(R.E.mul(cb).add(Ns.mul(sb)), 'vec3');
  const Nt = zm(Ns.mul(cb).sub(R.E.mul(sb)), 'vec3');
  const c = zm(R.O.add(R.Dir.mul(s1)).add(R.Dir2.mul(s2)).add(R.Dir3.mul(s3)), 'vec3');
  return { pos: zm(c.add(Et.mul(w)).add(Nt.mul(t)), 'vec3'), Ds, Et, Nt, cb, sb };
}

/**
 * Styl 5: ODLOT arkusza nadmiaru (wiersze 10–11 lidera: V = (v, k), W = (ω, t0); k = 0 — bez odlotu): obrót ω G wokół C
 * i przesunięcie v G, G(τ) = (1 − e^(−kτ)) / k − (1 − e^(−4τ)) / 4 (start bez skoku prędkości) → { pos, nor }. Wołać w `Fn`.
 */
function lotArkusza(p, n, C, V, W, tCz) {
  const on = zm(step(1e-4, V.w));
  const kk = zm(max(V.w, 1e-3));
  const tau = zm(max(tCz.sub(W.w), 0.0));
  const G = zm(float(1.0).sub(exp(kk.mul(tau).negate())).div(kk).sub(float(1.0).sub(exp(tau.mul(-4.0))).mul(0.25)).mul(on));
  const wl = zm(length(W.xyz));
  const os = zm(W.xyz.div(max(wl, 1e-5)), 'vec3');
  const kat = zm(wl.mul(G));
  const ca = zm(cos(kat)), sa = zm(sin(kat));
  const q = zm(p.sub(C), 'vec3');
  const qR = zm(q.mul(ca).add(cross(os, q).mul(sa)).add(os.mul(dot(os, q)).mul(ca.oneMinus())), 'vec3');
  const nR = zm(n.mul(ca).add(cross(os, n).mul(sa)).add(os.mul(dot(os, n)).mul(ca.oneMinus())), 'vec3');
  return { pos: zm(C.add(qR).add(V.xyz.mul(G)), 'vec3'), nor: nR };
}

/**
 * Styl 5: rama ARKUSZA komórki `kom` — z wierszy jej LIDERA (wiersz 9 .x): miejsce w stercie (środek podpory + jej
 * wgniecenie z `rs` + poprawka `popr` − d · odstęp + e · pas + przejście lidera), wstawanie od chwili tStart lidera,
 * prostokąt, parametry, odlot; `pelny` (bool albo węzeł 0 / 1) — przejście i zanik δ zamrożone (bryła ze stosu); własne
 * przejście członka (`przK`, lider — 0). H — pomocniki bufora (`wiersz`, `wierszZlomu`, `srodekKomorki`, `uSiatka2`,
 * `uCzas`, `Z`). Wołać w `Fn`.
 */
function ramaKomorki5(H, kom, z0, z1, z2, rs, popr, tCz, pelny) {
  const { wiersz, wierszZlomu, srodekKomorki, uSiatka2, uCzas, Z } = H;
  const cs = uSiatka2.y;
  const z9 = zm(wierszZlomu(kom, 9), 'vec4');
  const L = zm(clamp(z9.x, 0.0, KOMOREK_MAX - 1));
  const zL0 = zm(wierszZlomu(L, 0), 'vec4'), zL1 = zm(wierszZlomu(L, 1), 'vec4'), zL2 = zm(wierszZlomu(L, 2), 'vec4');
  const zL4 = zm(wierszZlomu(L, 4), 'vec4'), zL5 = zm(wierszZlomu(L, 5), 'vec4'), zL6 = zm(wierszZlomu(L, 6), 'vec4');
  const zL7 = zm(wierszZlomu(L, 7), 'vec4'), zL8 = zm(wierszZlomu(L, 8), 'vec4'), zL9 = zm(wierszZlomu(L, 9), 'vec4');
  const zL10 = zm(wierszZlomu(L, 10), 'vec4'), zL11 = zm(wierszZlomu(L, 11), 'vec4');
  const rL0 = zm(wiersz(L, 0), 'vec4');
  const d = zm(vec2(zL0.y, zL0.z), 'vec2');
  const e = zm(vec2(d.y.negate(), d.x), 'vec2');
  const a = zm(smoothstep(0.0, 1.0, clamp(tCz.sub(zL9.w).div(max(Z.plytaWstaje5, 1e-3)), 0.0, 1.0)));
  const stat = typeof pelny === 'boolean';
  const przL = stat ? przejscieWarstwy(zL0, zL1, zL2, uCzas, Z, pelny) : zm(mix(przejscieWarstwy(zL0, zL1, zL2, uCzas, Z, false), zL1.xy, pelny), 'vec2');
  const ddl = stat ? zanikWarstwy(zL0, zL1, uCzas, Z, pelny) : zm(mix(zanikWarstwy(zL0, zL1, uCzas, Z, false), zL1.z, pelny));
  const czl = zm(step(0.5, abs(kom.sub(L))));
  const przK0 = stat ? przejscieWarstwy(z0, z1, z2, uCzas, Z, pelny) : zm(mix(przejscieWarstwy(z0, z1, z2, uCzas, Z, false), z1.xy, pelny), 'vec2');
  const przK = zm(przK0.mul(czl), 'vec2');
  const B = zm(srodekKomorki(zL0.x).add(rs.yz).add(popr).sub(d.mul(zL2.z)).add(e.mul(zL9.y)).add(przL), 'vec2');
  const R = ramaArkusza({ cs, Z, d, off: zL2.z, przes: przL, B, zPk: zL4.x, wKz: rL0.w, a, P5: zL5, P6: zL6, P7: zL7, R8: zL8, ddl });
  return { R, d, e, a, B, L, cL: zm(srodekKomorki(L), 'vec2'), zL4, rL0, R8: zL8, V: zL10, W: zL11, tCz, przK, cs };
}

/**
 * Styl 5: POKŁAD komórki na arkuszu (`F` — `ramaKomorki5`): punkt (u, w) względem środka LIDERA — przycięty do prostokąta
 * w miarę wstawania — idzie w (s, w) arkusza (ciągły przez granice komórek), rzeźba pokładu do `plytaRelief` j., głębiej
 * × 0,05; różnica wysokości pokładu komórki i lidera gaśnie z wstawaniem; własne przejście członka w xy; odlot nadmiaru.
 * Normalna — kofaktor jak w stylu 4. Sadza przy krawędzi arkusza i w pierwszym załamaniu. Wołać w `Fn`.
 */
function pokladArkusza5(F, p, n, z4, r0, Z) {
  const { R, d, e, a, cL, zL4, rL0, R8, cs } = F;
  const q = zm(p.sub(vec3(cL, 0.0)), 'vec3');
  const u0 = zm(dot(q.xy, d)), w0 = zm(dot(q.xy, e));
  const m = zm(cs.mul(0.01));
  const uc = zm(mix(u0, clamp(u0, R8.x.add(m), R8.y.sub(m)), a));
  const wc = zm(mix(w0, clamp(w0, R8.z.add(m), R8.w.sub(m)), a));
  const s = zm(R.sig.mul(uc.sub(R.uH)).mul(R.sk));
  const ww = zm(R.sig.mul(R.wC.add(wc.sub(R.wC).mul(R.sk))));
  const dz = zm(q.z.sub(z4.x));
  const dzc = zm(clamp(dz, Z.plytaRelief.negate(), 1.5));
  const kz = zm(mix(float(1.0), float(0.05), a));
  const dZk = zm(z4.x.add(r0.w).sub(zL4.x.add(rL0.w)));
  const t = zm(dzc.add(dz.sub(dzc).mul(kz)).add(dZk.mul(a.oneMinus())));
  const pas = zm(step(abs(dz.sub(dzc)), 1e-3));
  const kzN = zm(mix(kz, float(1.0), pas));
  const P = punktArkusza(R, s, ww, t);
  const nu = zm(dot(n.xy, d)), nw = zm(dot(n.xy, e));
  const nor0 = zm(P.Ds.mul(R.sig.mul(kzN).mul(nu)).add(P.Et.mul(R.sig.mul(kzN).mul(nw))).add(P.Nt.mul(R.sk.mul(n.z))), 'vec3');
  const Lt = lotArkusza(zm(vec3(P.pos.xy.add(F.przK), P.pos.z), 'vec3'), nor0, R.O, F.V, F.W, F.tCz);
  const kraw = zm(min(min(uc.sub(R8.x), R8.y.sub(uc)), min(wc.sub(R8.z), R8.w.sub(wc))));
  const zal = zm(float(1.0).sub(smoothstep(0.0, cs.mul(0.12), kraw)).mul(0.3)
    .add(float(1.0).sub(smoothstep(0.0, cs.mul(0.08), abs(s.sub(R.fa)))).mul(0.3).mul(step(0.1, abs(R.ph1)))).mul(a));
  return { pos: Lt.pos, nor: Lt.nor, zal };
}

/**
 * Styl 5: RDZEŃ komórki pod arkuszem: reszta komórki ściśnięta w niski plaster w MIEJSCU komórki w arkuszu (B lidera +
 * środek komórki − środek lidera + przejście członka), pas wysokości jak w stylu 4 (pod pokładem podpory); arkusz pod
 * stertą — rdzeń cofa się i tonie z nim; bez odlotu (zgniecione wnętrze zostaje przy ranie). Wołać w `Fn`.
 */
function rdzenArkusza5(F, p, n, kom, z3, z4, r0, Z, srodekKomorki) {
  const { R, d, e, a, cL, cs } = F;
  const ck = zm(srodekKomorki(kom), 'vec2');
  const qk = zm(R.q.mul(a));
  const Bk = zm(F.B.add(ck.sub(cL)).add(F.przK).sub(d.mul(qk.mul(R.dl.sub(R.D.mul(0.5))))), 'vec2');
  const q = zm(p.sub(vec3(ck, 0.0)), 'vec3');
  const u0 = zm(dot(q.xy, d)), w0 = zm(dot(q.xy, e));
  const f = zm(mix(float(1.0), float(0.35), a));
  const u = zm(mix(u0, clamp(u0, cs.mul(-0.5), cs.mul(0.5)), a).mul(f));
  const w = zm(mix(w0, clamp(w0, cs.mul(-0.5), cs.mul(0.5)).mul(0.9), a));
  const H = zm(max(z3.w.sub(z3.z), 1.0));
  const r = zm(clamp(q.z.sub(z3.z).div(H), 0.0, 1.0));
  const zLo = zm(z4.x.sub(cs.mul(Z.rdzenGleb))), zHi = zm(z4.x.add(cs.mul(Z.zlom4Wznos)));
  const fz = zm(zHi.sub(zLo).div(H));
  const zc = zm(zLo.add(zHi.sub(zLo).mul(r)).add(r0.w).sub(qk.mul(cs).mul(0.3)));
  const pos = zm(vec3(Bk.add(d.mul(u)).add(e.mul(w)), mix(q.z.add(r0.w), zc, a)), 'vec3');
  const kz = zm(mix(float(1.0), fz, a));
  const nu = zm(dot(n.xy, d)), nw = zm(dot(n.xy, e));
  const nL = zm(vec3(kz.mul(nu), f.mul(kz).mul(nw), f.mul(n.z)), 'vec3');
  const nor = zm(normalize(mix(normalize(vec3(d.mul(nL.x).add(e.mul(nL.y)), nL.z)), vec3(0.0, 0.0, 1.0), 0.75)), 'vec3');
  return { pos, nor };
}

function wezlyZywe(S, najblizsze, G, giecie, zNormalna) {
  const uCialo = uniform(0).onObjectUpdate(({ object }) => (object && Number.isFinite(object.userData.s3dCialo) ? object.userData.s3dCialo : 0));
  const uBaza = uniform(0).onObjectUpdate(({ object }) => (object && Number.isFinite(object.userData.s3dBaza) ? object.userData.s3dBaza : 0));
  const uTryb = uniform(0).onObjectUpdate(({ object }) => (object && Number.isFinite(object.userData.s3dTryb) ? object.userData.s3dTryb : 0));
  // kod warstwy siatki (`fizyka/zlom.js`, KOD_WARSTWY: 0–2 powłoka, 3–5 wnętrze) — styl 2 dzieli bryłę po warstwie
  const uWarstwa = uniform(0).onObjectUpdate(({ object }) => (object && Number.isFinite(object.userData.s3dWarstwa) ? object.userData.s3dWarstwa : 0));
  const { uSiatka, uSiatka2, uNaj, uCzas, Z, Zl, Br, uStyl, Rn } = G;
  const wiersz = (kom, r) => S.element(int(uBaza.add(kom).mul(WIERSZE).add(r).add(0.5)));
  const wierszZlomu = (kom, r) => Zl.element(int(uBaza.add(kom).mul(WIERSZE_ZLOMU).add(r).add(0.5)));
  // stopnie zniszczenia (`fizyka/rany.js`): (stopień, czas zmiany, głębokość, 0) na komórkę
  const wierszRany = (kom) => Rn.element(int(uBaza.add(kom).add(0.5)));
  const wierszBryly = (b, r) => Br.element(int(b.mul(WIERSZE_BRYLY).add(r).add(0.5)));
  const vN = zNormalna ? varyingProperty('vec3', 'v_s3dNormalna') : null;
  // ZŁOM i BRYŁY dla fragmentu: los rysowanej geometrii (0 — ciało / płatki, 1 — złom przy ranie, 2 — bryła,
  // 3 — bryła ze stosu złomu) i nr bryły w tabeli (stałe na trójkącie: trzy wierzchołki tej samej komórki)
  const vLos = varyingProperty('float', 'v_s3dLos');
  const vBryla = varyingProperty('float', 'v_s3dBryla');
  // styl 2: załamanie harmonijki (sadza w dolinach fałd złomu, 0…1)
  const vZal = varyingProperty('float', 'v_s3dZal');
  // (styl 4: RDZEŃ sterty — geometria zgniecionej komórki pod płytami — niesie v_s3dZal = 2: goły metal, ciemniejszy, bez
  // sadzy dolin; osobny varying przekraczał limit zmiennych między etapami materiału pancerza)
  /**
   * Styl 2: kawałek należy do WNĘTRZA (1) — warstwa szkielet / systemy / rdzeń, poza pasem kratownicy pod pokładem
   * (szkielet ze środkiem kawałka nad zT leci z górną bryłą). z3 — wiersz 3 bufora złomu (zS, zT, zMin, zMax).
   */
  const wnetrzeKawalka = (kz, z3) => step(2.5, uWarstwa).mul(float(1.0).sub(step(abs(uWarstwa.sub(3.0)), 0.5).mul(step(z3.y, kz))));
  /** Środek komórki k (układ okrętu). */
  const srodekKomorki = (k) => {
    const ky = floor(k.add(0.5).div(max(uSiatka.w, 1.0)));
    const kx = k.sub(ky.mul(uSiatka.w));
    return vec2(uSiatka.x.add(kx.add(0.5).mul(uSiatka2.y)), uSiatka.y.add(ky.add(0.5).mul(uSiatka2.y)));
  };
  /**
   * ZŁOM: wierzchołek zgniecionej komórki `kom` → warstwa stosu przy podporze (układ okrętu). Kawałki obracają się
   * wokół własnego środka (hasz kawałka), komórka ściska się wzdłuż kierunku zgniotu d (× grubość z haszu), fałduje
   * w pionie harmonijką (2–3 fałdy, ostre załamania) i ścina w poprzek; warstwa j stoi przy ścianie podpory
   * (środek podpory + jej wgniecenie − d · (½ bok + grubość · (j + ½))), a przeniesienie dojeżdża od starego miejsca (Δ).
   * Normalna — kofaktor jakobianu zgniotu. `pelny` — kształt końcowy bez animacji (bryła ze stosu). Wołać w `Fn`.
   */
  const zlomWierzcholka = (p, n, kaw, kom, rs, z0, z1, tSm, pelny) => {
    const cs = uSiatka2.y;
    const d = zm(vec2(z0.y, z0.z), 'vec2');
    const e = zm(vec2(d.y.negate(), d.x), 'vec2');
    const a = pelny ? float(1.0) : zm(smoothstep(0.0, 1.0, clamp(uCzas.sub(tSm).div(max(Z.zlomCzas, 1e-3)), 0.0, 1.0)));
    const bb = pelny ? float(1.0) : zm(smoothstep(0.0, 1.0, clamp(uCzas.sub(z0.w).div(max(Z.zlomPrzesun, 1e-3)), 0.0, 1.0)));
    const h1 = zm(hasz12(kom, float(17.0))), h2 = zm(hasz12(kom, float(29.0))), h3 = zm(hasz12(kom, float(41.0))), h4 = zm(hasz12(kom, float(53.0)));
    const ck = zm(srodekKomorki(kom), 'vec2');
    const q = zm(p.sub(vec3(ck, 0.0)), 'vec3');
    // kawałek: obrót wokół własnego środka (hasz położenia kawałka — ten sam w obu kopiach)
    const pq = zm(kaw.xyz.sub(vec3(ck, 0.0)), 'vec3');
    const hp = zm(vec3(
      hasz12(floor(kaw.x.mul(13.0)), floor(kaw.y.mul(7.0)).add(floor(kaw.z.mul(3.0)))),
      hasz12(floor(kaw.y.mul(11.0)).add(5.0), floor(kaw.z.mul(17.0))),
      hasz12(floor(kaw.z.mul(19.0)), floor(kaw.x.mul(5.0)).add(9.0))
    ), 'vec3');
    const os0 = zm(hp.sub(0.5).add(vec3(0.0, 0.0, 0.05)), 'vec3');
    const os = zm(os0.div(max(length(os0), 1e-3)), 'vec3');
    const kat = zm(hp.x.sub(0.5).mul(2.0).mul(Z.zlomKawalki).mul(a));
    const ck2 = zm(cos(kat)), sk2 = zm(sin(kat));
    const rq = zm(q.sub(pq), 'vec3');
    const q1 = zm(pq.add(rq.mul(ck2).add(cross(os, rq).mul(sk2)).add(os.mul(dot(os, rq)).mul(ck2.oneMinus()))), 'vec3');
    const n1 = zm(n.mul(ck2).add(cross(os, n).mul(sk2)).add(os.mul(dot(os, n)).mul(ck2.oneMinus())), 'vec3');
    // zgniot w układzie warstwy (u wzdłuż d, w w poprzek, z): ściśnięcie f, WYBOCZENIE (1–2 garby wzdłuż u — długość blachy
    // zostaje, więc ściśnięta blacha wychodzi w górę albo w dół), fala w poprzek (wygięcie w pionie i nierówne czoło),
    // pochylenie warstwy i ścinanie — pole gładkie na całą komórkę: płyty, kratownica i rury giną razem jak jedna blacha
    const u = zm(dot(q1.xy, d)), w = zm(dot(q1.xy, e));
    const f = zm(mix(float(1.0), Z.zlomGrubosc.mul(h1.mul(0.5).add(0.75)), a));
    const kn = zm(floor(h2.mul(1.999)).add(1.0).mul(3.14159265).div(cs));          // 1 albo 2 garby na bok komórki
    const fu = zm(u.mul(kn).add(h3.mul(6.2831853)));
    const A = zm(cs.mul(0.5).div(floor(h2.mul(1.999)).add(1.0)).mul(Z.zlomFalda).mul(h1.mul(0.5).add(0.75))
      .mul(step(0.5, h4).mul(2.0).sub(1.0)).mul(a));
    const kw = zm(float(6.2831853).div(cs.mul(h4.mul(0.9).add(1.3))));               // fala w poprzek: 1,3–2,2 boku
    const fw = zm(w.mul(kw).add(h1.mul(6.2831853)));
    const fw2 = zm(w.mul(kw.mul(1.7)).add(h2.mul(6.2831853)));
    const B = zm(Z.zlomFala.mul(a)), C = zm(Z.zlomFala.mul(0.5).mul(a));
    const pochyl = zm(h3.sub(0.5).mul(2.0).mul(Z.zlomPochyl).mul(a));
    const shr = zm(h4.sub(0.5).mul(0.24).mul(a));
    const u2 = zm(u.mul(f).add(C.mul(sin(fw2))).add(q1.z.mul(pochyl)));
    const w2 = zm(w.add(u.mul(shr)));
    const z2 = zm(q1.z.add(A.mul(sin(fu))).add(B.mul(sin(fw))));
    // miejsce warstwy przy podporze
    const cS = zm(srodekKomorki(z0.x), 'vec2');
    const off = zm(cs.mul(0.5).add(Z.zlomGrubosc.mul(cs).mul(z1.z.add(0.5))));
    const baza = zm(cS.add(rs.yz).sub(d.mul(off)).add(z1.xy.mul(bb.oneMinus())), 'vec2');
    const pos = zm(vec3(baza.add(d.mul(u2)).add(e.mul(w2)), z2.add(rs.w)), 'vec3');
    // normalna: kofaktor jakobianu (kolumny ∂/∂u, ∂/∂w, ∂/∂z w bazie d, e, z): n' = (j2 × j3) nu + (j3 × j1) nw + (j1 × j2) nz
    const j1 = zm(vec3(f, shr, A.mul(kn).mul(cos(fu))), 'vec3');
    const j2 = zm(vec3(C.mul(kw.mul(1.7)).mul(cos(fw2)), float(1.0), B.mul(kw).mul(cos(fw))), 'vec3');
    const j3 = zm(vec3(pochyl, float(0.0), float(1.0)), 'vec3');
    const nu = zm(dot(n1.xy, d)), nw = zm(dot(n1.xy, e));
    const nL = zm(cross(j2, j3).mul(nu).add(cross(j3, j1).mul(nw)).add(cross(j1, j2).mul(n1.z)), 'vec3');
    const nor = zm(vec3(d.mul(nL.x).add(e.mul(nL.y)), nL.z), 'vec3');
    return { pos, nor };
  };

  /**
   * ZŁOM STYLU 2 (harmonijka): wierzchołek zabitej komórki `kom` → warstwa stosu przy ścianie podpory. Bez obrotu
   * kawałków: komórka ściska się wzdłuż kierunku zgniotu d do grubości warstwy (z2.w), a pole FAŁDY jest ciągłe w całym
   * stosie — faza z położenia w stosie (sS: odległość od środka podpory) i wzdłuż ściany (W), więc płyty sąsiednich
   * warstw tworzą jeden pofałdowany arkusz. Załamania ostre (asin(ost · sin) — trójkąt z zaokrąglonym grzbietem).
   * Górny arkusz (kawałki nad zS) fałduje się W DÓŁ, dolny w górę; WNĘTRZE (`wn`: kratownica, rury) ma pół amplitudy,
   * nie wychodzi poza obrys stosu (u, w ograniczone) i siedzi w paśmie między arkuszami; całość w wysokości kadłuba
   * ofiary (zMin … zMax − 0,6). Przejście warstwy: Hermite (Δ = z1.xy, V = z2.xy, start z0.w; przed startem Δ + V t);
   * `pelny` (bryła ze stosu) — kształt końcowy i zamrożone Δ, `popr` — poprawka wgniecenia martwej podpory.
   * Zwraca pos, nor (kofaktor jakobianu fałdy) i zal (dolina fałdy 0…1). Wołać w `Fn`.
   */
  const zlomWierzcholka2 = (p, n, kaw, kom, rs, z0, z1, z2, z3, tSm, pelny, wn, popr) => {
    const cs = uSiatka2.y;
    const d = zm(vec2(z0.y, z0.z), 'vec2');
    const e = zm(vec2(d.y.negate(), d.x), 'vec2');
    const a = pelny ? float(1.0) : zm(smoothstep(0.0, 1.0, clamp(uCzas.sub(tSm).div(max(Z.zlomCzas, 1e-3)), 0.0, 1.0)));
    let przes;
    if (pelny) przes = zm(z1.xy, 'vec2');
    else {
      const T = zm(max(Z.zlomPrzesun, 1e-3));
      const tr = zm(max(uCzas.sub(z0.w), -0.05));
      const s = zm(clamp(tr.div(T), 0.0, 1.0));
      const s2 = zm(s.mul(s)), s3 = zm(s2.mul(s));
      const h00 = zm(s3.mul(2.0).sub(s2.mul(3.0)).add(1.0));
      const h10 = zm(s3.sub(s2.mul(2.0)).add(s));
      const przed = zm(step(tr, 0.0));
      przes = zm(mix(z1.xy.mul(h00).add(z2.xy.mul(T.mul(h10))), z1.xy.add(z2.xy.mul(tr)), przed), 'vec2');
    }
    const ck = zm(srodekKomorki(kom), 'vec2');
    const q = zm(p.sub(vec3(ck, 0.0)), 'vec3');
    const u0 = zm(dot(q.xy, d)), w0 = zm(dot(q.xy, e));
    const u = zm(mix(u0, clamp(u0, cs.mul(-0.5), cs.mul(0.5)), wn));
    const w = zm(mix(w0, clamp(w0, cs.mul(-0.55), cs.mul(0.55)), wn));
    const th = zm(max(z2.w, 0.05)), off = zm(z2.z);
    const f = zm(mix(float(1.0), th.div(max(cs, 1e-3)), a));
    const u2 = zm(u.mul(f));
    const cS = zm(srodekKomorki(z0.x), 'vec2');
    const sS = zm(off.sub(u2));
    const Wc = zm(dot(cS, e).add(w));
    const kS = zm(float(6.2831853).div(max(Z.zlom2Fala.mul(cs), 1e-3)));
    const kW = zm(float(6.2831853).div(max(Z.zlom2FalaW.mul(cs), 1e-3)));
    const hS = zm(hasz12(z0.x, float(61.0)));
    const fiW = zm(Wc.mul(kW).add(hS.mul(6.2831853)));
    const fi = zm(sS.mul(kS).add(sin(fiW).mul(1.1)).add(hS.mul(3.7)));
    const sf = zm(sin(fi)), cf = zm(cos(fi));
    const ost = zm(clamp(Z.zlom2Ostrosc, 0.0, 0.99));
    const tri = zm(asin(sf.mul(ost)).mul(0.63661977));
    const dtri = zm(cf.mul(ost).div(sqrt(max(float(1.0).sub(sf.mul(sf).mul(ost).mul(ost)), 1e-3))).mul(0.63661977));
    const tmax = zm(asin(ost).mul(0.63661977));
    const A = zm(Z.zlom2Amp.mul(cs).mul(a).mul(mix(float(1.0), float(0.5), wn)));
    const zs = z3.x;
    const hz = zm(max(z3.w.sub(z3.z).mul(0.5), 1.0));
    const m = zm(smoothstep(zs.sub(hz.mul(0.35)), zs.add(hz.mul(0.35)), kaw.z).mul(2.0).sub(1.0));
    const mG = zm(m.add(1.0).mul(0.5)), mD = zm(float(1.0).sub(m).mul(0.5));   // waga górnego / dolnego arkusza
    // ZWINIĘCIE: im dalej od ściany (s01 — położenie w stosie 0…1), tym niżej górny arkusz (i wyżej dolny) — pokład
    // zawija się na czoło stosu i zasłania wnętrze; do tego całość niższa (fz) — sprasowana nadbudówka nie stoi słupem
    const Tst = zm(max(z1.w, th));
    const off0 = zm(off.sub(th.mul(z1.z.add(0.5))));
    const s01 = zm(clamp(sS.sub(off0).div(Tst), 0.0, 1.0));
    const zw = zm(s01.mul(s01).mul(s01.mul(-2.0).add(3.0)).mul(a));
    const hG = zm(max(z3.w.sub(zs), 0.0)), hD = zm(max(zs.sub(z3.z), 0.0));
    const dzD = zm(zw.mul(Z.zlom2Zwin).mul(hD.mul(mD).sub(hG.mul(mG))));
    const fz = zm(mix(float(1.0), Z.zlom2Wys, a));
    const dz = zm(A.mul(tri.sub(m.mul(tmax))));
    const zRaw = zm(zs.add(q.z.sub(zs).mul(fz)).add(dz).add(dzD));
    const pasLo = zm(z3.z.add(hz.mul(0.3)).add(zw.mul(Z.zlom2Zwin).mul(hD))), pasHi = zm(max(z3.w.sub(hz.mul(0.3)).sub(zw.mul(Z.zlom2Zwin).mul(hG)), pasLo));
    const zW = zm(mix(zRaw, clamp(zRaw, pasLo, pasHi), wn.mul(a)));
    const zF = zm(clamp(zW, z3.z, max(z3.w.sub(a.mul(0.6)), z3.z)));
    const baza = zm(cS.add(rs.yz).add(popr).sub(d.mul(off)).add(przes), 'vec2');
    const pos = zm(vec3(baza.add(d.mul(u2)).add(e.mul(w)), zF.add(rs.w)), 'vec3');
    // normalna: kofaktor jakobianu (u, w, z) → (f u, w, zs + (z − zs) fz + dz + dzD):
    // n' = (fz nu − nz gu, fz f nw − nz f gw, f nz); gu — fałda i zwinięcie (ds01/du = −f / Tst), gw — fałda
    const dZw = zm(s01.mul(s01.oneMinus()).mul(6.0).mul(a).mul(Z.zlom2Zwin).mul(hD.mul(mD).sub(hG.mul(mG))).mul(f.negate()).div(Tst));
    const gu = zm(A.mul(dtri).mul(kS).mul(f).negate().add(dZw));
    const gw = zm(A.mul(dtri).mul(cos(fiW).mul(1.1).mul(kW)));
    const nu = zm(dot(n.xy, d)), nw = zm(dot(n.xy, e));
    const nL = zm(vec3(fz.mul(nu).sub(n.z.mul(gu)), fz.mul(f).mul(nw).sub(n.z.mul(f).mul(gw)), f.mul(n.z)), 'vec3');
    const nor = zm(vec3(d.mul(nL.x).add(e.mul(nL.y)), nL.z), 'vec3');
    const zal = zm(smoothstep(0.55, 0.98, sf.mul(m).negate()).mul(a).mul(wn.oneMinus()));
    return { pos, nor, zal };
  };

  /**
   * STERTA TARANA STYLU 3: wierzchołek zgniecionej komórki → sterta ZA ścianą podpory (po stronie ofiary, nad jej
   * kadłubem). Głębokość od czoła s = T − th (j + ½) + u·f (T — głębokość sterty z1.w, th — warstwa z2.w, j — z1.z;
   * czoło = warstwa n − 1). KOPERTA z pokładu i dna PODPORY (z4s): wierzch zT(s) = pokład + 1,5 + R (1 − s²/T²), spód
   * zB(s) = dno − 1 − ½ R (…); wznos R rośnie z liczbą warstw (objętość, która nie mieści się w głębokości T, idzie w górę).
   * Na pierwszych c od czoła oba arkusze schodzą ku środkowi wysokości (ZAWINIĘCIE: czoło zamknięte płytami). Pancerz
   * komórki rozkłada się po wysokości względnej r = (z − dno) / (pokład − dno): pokład (r = 1) — WIERZCH, dno — spód,
   * burta — ściana boczna; nadbudówka ściśnięta (× 0,3). FAŁDY arkusza ciągłe w całej stercie i między sąsiednimi stosami
   * (faza z położenia w układzie okrętu, bez haszu): górny w górę (g 0…1, ostre załamania), dolny w dół. WNĘTRZE (`wn`)
   * między arkuszami z zapasem — schowane. W bok: w × (1 + bok × wypełnienie). Normalna — kofaktor jakobianu.
   * Zwraca pos, nor, zal (dolina fałdy wierzchu 0…1 — sadza). `pelny` — kształt końcowy (bryła ze stosu). Wołać w `Fn`.
   */
  const zlomWierzcholka3 = (p, n, kaw, kom, rs, z0, z1, z2, z3, z4, z4s, tSm, pelny, wn, popr) => {
    const cs = uSiatka2.y;
    const d = zm(vec2(z0.y, z0.z), 'vec2');
    const e = zm(vec2(d.y.negate(), d.x), 'vec2');
    const a = pelny ? float(1.0) : zm(smoothstep(0.0, 1.0, clamp(uCzas.sub(tSm).div(max(Z.zlomCzas, 1e-3)), 0.0, 1.0)));
    let przes;
    if (pelny) przes = zm(z1.xy, 'vec2');
    else {
      const Tp = zm(max(Z.zlomPrzesun, 1e-3));
      const tr = zm(max(uCzas.sub(z0.w), -0.05));
      const sp = zm(clamp(tr.div(Tp), 0.0, 1.0));
      const s2 = zm(sp.mul(sp)), s3 = zm(s2.mul(sp));
      const h00 = zm(s3.mul(2.0).sub(s2.mul(3.0)).add(1.0));
      const h10 = zm(s3.sub(s2.mul(2.0)).add(sp));
      const przed = zm(step(tr, 0.0));
      przes = zm(mix(z1.xy.mul(h00).add(z2.xy.mul(Tp.mul(h10))), z1.xy.add(z2.xy.mul(tr)), przed), 'vec2');
    }
    const ck = zm(srodekKomorki(kom), 'vec2');
    const q = zm(p.sub(vec3(ck, 0.0)), 'vec3');
    // wierzchołki poza komórką (duże trójkąty płyt przypięte do komórki środkiem) — dociągnięte do jej obrysu w miarę
    // zgniotu: bez tego długi trójkąt płyty ściśnięty w u robi się ostrzem przez pół sterty (wachlarz „jeża”)
    const u0 = zm(dot(q.xy, d)), w0 = zm(dot(q.xy, e));
    // pancerz po wysokości względnej r (0 — dno, 1 — pokład): WIERZCH i SPÓD sterty to pokład i dno; środek (pokłady
    // pośrednie, grodzie) chowa się między arkuszami jak wnętrze
    const H0 = zm(max(z4.x.sub(z4.y), 4.0));
    const r = zm(q.z.sub(z4.y).div(H0));
    const wnE = zm(max(wn, smoothstep(0.18, 0.32, r).mul(float(1.0).sub(smoothstep(0.68, 0.82, r)))));
    const ob = zm(max(wnE, a));
    const u = zm(mix(u0, clamp(u0, cs.mul(-0.5), cs.mul(0.5)), ob));
    const w = zm(mix(w0, clamp(w0, cs.mul(-0.52), cs.mul(0.52)).mul(mix(float(1.0), float(0.86), wnE)), ob));
    const th = zm(max(z2.w, 0.05)), off = zm(z2.z);
    const f0 = zm(mix(float(1.0), th.div(max(cs, 1e-3)), a));
    // arkusze (pokład, dno) sąsiednich warstw ZACHODZĄ na siebie (pas warstwy × 1,7, wyższa warstwa bliżej czoła o
    // 0,12 j. na warstwę — bez walki głębi): wierzch to jedna blacha, nie ~10 pasków z krawędziami płyt i szczelinami
    const ark = zm(wnE.oneMinus().mul(a));
    const f = zm(f0.mul(mix(float(1.0), float(1.7), ark)));
    const u2 = zm(u.mul(f));
    const T = zm(max(z1.w, th));
    const nL = zm(T.div(th));
    const s = zm(clamp(T.sub(th.mul(z1.z.add(0.5))).add(u2), 0.0, T));
    const s01 = zm(s.div(T));
    // wypełnienie i wznos: kolumna nL × bok × gęstość ponad głębokość T idzie w wysokość (do ~1 boku z fałdami)
    const fill = zm(clamp(nL.mul(Z.zlom3Gest).mul(cs).sub(T).div(cs.mul(1.5)), 0.0, 1.0));
    const R = zm(cs.mul(Z.zlom3Wznos0.mul(min(nL.div(3.0), 1.0)).add(Z.zlom3Wznos.mul(fill))));
    const prof = zm(float(1.0).sub(s01.mul(s01)));
    const zTs = zm(max(z4s.x, z4s.y.add(4.0))), zBs = zm(z4s.y);
    const zT = zm(zTs.add(1.5).add(R.mul(prof)));
    const zB = zm(zBs.sub(1.0).sub(R.mul(0.5).mul(prof)));
    const c = zm(max(min(cs.mul(0.45), T.mul(0.5)), 1.0));
    const cu1 = zm(clamp(float(1.0).sub(s.div(c)), 0.0, 1.0));
    // …i na bokach stosu (skraj szerokości w): arkusze schodzą ku środkowi — kolumna sterty to zamknięta „poduszka”
    // z blachy, bez odsłoniętego przekroju warstw z boku (sąsiednie kolumny zachodzą na siebie)
    const wB = zm(abs(w).div(cs.mul(0.52)));
    const cuL = zm(smoothstep(0.62, 1.0, wB).mul(a));
    const cu = zm(max(cu1.mul(cu1), cuL.mul(cuL)).mul(Z.zlom3Zwin));
    const zMid = zm(zT.add(zB).mul(0.5));
    const zTc = zm(zT.sub(zT.sub(zMid).mul(cu))), zBc = zm(zB.add(zMid.sub(zB).mul(cu)));
    // fałda arkusza: faza z położenia wzdłuż zgniotu i wzdłuż czoła W UKŁADZIE OKRĘTU (ciągła między stosami)
    const cS = zm(srodekKomorki(z0.x), 'vec2');
    const sS = zm(off.sub(u2));
    const Sg = zm(sS.sub(dot(cS, d)));
    const Wc = zm(dot(cS, e).add(w));
    const kS = zm(float(6.2831853).div(max(Z.zlom3Fala.mul(cs), 1e-3)));
    const kW = zm(float(6.2831853).div(max(Z.zlom3FalaW.mul(cs), 1e-3)));
    const fiW = zm(Wc.mul(kW)), fiW2 = zm(Wc.mul(kW.mul(0.41)).add(1.7));
    const fi = zm(Sg.mul(kS).add(sin(fiW).mul(1.1)).add(sin(fiW2).mul(0.9)));
    const sf = zm(sin(fi)), cf = zm(cos(fi));
    const ost = zm(clamp(Z.zlom3Ostrosc, 0.05, 0.99));
    const tmax = zm(asin(ost).mul(0.63661977));
    const g = zm(asin(sf.mul(ost)).mul(0.63661977).div(tmax).add(1.0).mul(0.5));
    const dg = zm(cf.mul(ost).div(sqrt(max(float(1.0).sub(sf.mul(sf).mul(ost).mul(ost)), 1e-3))).mul(0.31830989).div(tmax));
    const Aup = zm(cs.mul(Z.zlom3Amp).mul(fill.add(1.0)).mul(a)), Adn = zm(cs.mul(Z.zlom3Amp).mul(0.6).mul(a));
    // nadbudówka nad pokładem i pod dnem — ściśnięta
    const rc = zm(clamp(r, 0.0, 1.0));
    const m = zm(smoothstep(0.3, 0.7, r));
    const nad = zm(max(q.z.sub(z4.x), 0.0).add(min(q.z.sub(z4.y), 0.0)));
    const fA = zm(m.mul(Aup).sub(m.oneMinus().mul(Adn)));
    const zArm = zm(zBc.add(zTc.sub(zBc).mul(rc)).add(nad.mul(0.3)).add(fA.mul(g)).add(z1.z.mul(0.12).mul(m.mul(2.0).sub(1.0)).mul(a)));
    const lo = zm(zBc.add(2.0)), hi = zm(max(zTc.sub(2.5), lo));
    const zIn = zm(clamp(zBc.add(zTc.sub(zBc).mul(rc)).add(Aup.mul(0.3).mul(g.sub(0.5))), lo, hi));
    const zF = zm(mix(q.z, mix(zArm, zIn, wnE), a));
    // w bok: arkusze sąsiednich stosów zachodzą na siebie (bez szczelin i odsłoniętych boków), więcej przy pełnej stercie
    const fw = zm(Z.zlom3Bok.mul(fill).add(0.14).mul(a).add(1.0));
    const baza = zm(cS.add(rs.yz).add(popr).sub(d.mul(off)).add(przes), 'vec2');
    const pos = zm(vec3(baza.add(d.mul(u2)).add(e.mul(w.mul(fw))), zF.add(rs.w)), 'vec3');
    // normalna: kofaktor jakobianu (u, w, z) → (f u, fw w, Z): n' = (fw (Zz nu − Zu nz), f (Zz nw − Zw nz), f fw nz);
    // Zu — nachylenie koperty po s (ds/du = f) i fałdy po Sg (dSg/du = −f), Zw — fałda wzdłuż czoła
    const sT = zm(R.mul(s01).mul(-2.0).div(T).add(zT.sub(zMid).mul(Z.zlom3Zwin).mul(cu1).mul(2.0).div(c)));
    const sB = zm(R.mul(s01).div(T).sub(zMid.sub(zB).mul(Z.zlom3Zwin).mul(cu1).mul(2.0).div(c)));
    const wnO = zm(float(1.0).sub(wnE.mul(0.7)));
    const Zu = zm(mix(sB, sT, rc).mul(a).mul(f).sub(fA.mul(dg).mul(kS).mul(f).mul(wnO)));
    // zawinięcie boków: d(cuL²)/dw (pochodna smoothstep), gdy przeważa nad zawinięciem czoła
    const tL = zm(clamp(wB.sub(0.62).div(0.38), 0.0, 1.0));
    const dcuL = zm(tL.mul(tL.oneMinus()).mul(6.0).div(cs.mul(0.52).mul(0.38)).mul(step(0.0, w).mul(2.0).sub(1.0)).mul(a));
    const sL = zm(cuL.mul(dcuL).mul(2.0).mul(Z.zlom3Zwin).mul(step(cu1.mul(cu1), cuL.mul(cuL))));
    const Zw = zm(fA.mul(dg).mul(cos(fiW).mul(1.1).mul(kW).add(cos(fiW2).mul(0.9).mul(kW).mul(0.41))).mul(wnO)
      .add(mix(zMid.sub(zB), zT.sub(zMid).negate(), rc).mul(sL).mul(a)));
    const Zz = zm(mix(float(1.0), clamp(zTc.sub(zBc).div(H0), 0.15, 4.0), a));
    // ściany pancerza zwrócone w górę / w dół (lico pokładu i dna) — normalna samego ARKUSZA (bez fazek i rowków
    // ściśniętych × th / bok w gęste prążki): wierzch czyta się jak jedna pofałdowana blacha
    const ns = zm(smoothstep(0.5, 0.85, abs(n.z)).mul(a).mul(wnE.oneMinus()));
    const n3 = zm(normalize(mix(n, vec3(0.0, 0.0, step(0.0, n.z).mul(2.0).sub(1.0)), ns)), 'vec3');
    const nu = zm(dot(n3.xy, d)), nw = zm(dot(n3.xy, e));
    const nL3 = zm(vec3(fw.mul(Zz.mul(nu).sub(Zu.mul(n3.z))), f.mul(Zz.mul(nw).sub(Zw.mul(n3.z))), f.mul(fw).mul(n3.z)), 'vec3');
    const nor = zm(vec3(d.mul(nL3.x).add(e.mul(nL3.y)), nL3.z), 'vec3');
    const zal = zm(float(1.0).sub(smoothstep(0.08, 0.35, g)).mul(m).mul(a).mul(wnE.oneMinus()));
    return { pos, nor, zal };
  };

  /**
   * PŁAT PRZY KRATERZE (styl 3): kawałek pokładu zabitej komórki bryły bliżej ściany podpory niż `platek` × bok nie
   * leci z bryłą — zostaje odgięty na zawiasie wzdłuż ściany (oś e, wysokość pokładu komórki): 78% do środka krateru
   * (0,7…1,25 × `platekKat`), reszta na zewnątrz (0,35…0,7), narasta w ~0,25 s od śmierci. Jedzie z podporą (jej
   * wgniecenie). Maska: `platekMaska` (te same dane w kopii ciała i w kopii brył). Zwraca pos, nor, zal (sadza przy
   * zerwanej krawędzi). Wołać w `Fn`.
   */
  const platekMaska = (kaw, z0, z3, z4) => {
    const cs = uSiatka2.y;
    const d = vec2(z0.y, z0.z), e = vec2(z0.z.negate(), z0.y);
    const cS = srodekKomorki(clamp(z0.x, 0.0, KOMOREK_MAX - 1));
    const dS = dot(cS.sub(kaw.xy), d);
    const odl = dS.sub(cs.mul(0.5));
    return step(uWarstwa, 2.5).mul(step(z3.x, kaw.z)).mul(step(Z.pokladMin, z4.z)).mul(step(-0.5, z0.x))
      .mul(step(odl, Z.platek.mul(cs))).mul(step(cs.mul(-0.1), odl)).mul(step(dS, cs.mul(1.6)))
      .mul(step(abs(dot(kaw.xy.sub(cS), e)), cs.mul(0.6)));
  };
  const platekWierzcholka = (p, n, kom, rs, z0, z4, tSm) => {
    const cs = uSiatka2.y;
    const d = zm(vec2(z0.y, z0.z), 'vec2');
    const e = zm(vec2(d.y.negate(), d.x), 'vec2');
    const a = zm(smoothstep(0.0, 1.0, clamp(uCzas.sub(tSm).div(0.25), 0.0, 1.0)));
    const cS = zm(srodekKomorki(z0.x), 'vec2');
    const H = zm(cS.sub(d.mul(cs.mul(0.5))), 'vec2');
    const v = zm(p.sub(vec3(H, z4.x)), 'vec3');
    const aa = zm(dot(v.xy, d).negate()), ww = zm(dot(v.xy, e)), bb = zm(v.z);
    const hk = zm(hasz12(kom, float(77.0))), hk2 = zm(hasz12(kom, float(79.0)));
    const dol = zm(step(0.22, hk));
    const kat = zm(mix(mix(float(-0.35), float(-0.7), hk2), mix(float(0.7), float(1.25), hk2), dol).mul(Z.platekKat).mul(a));
    const c = zm(cos(kat)), sn = zm(sin(kat));
    const aa2 = zm(aa.mul(c).add(bb.mul(sn))), bb2 = zm(bb.mul(c).sub(aa.mul(sn)));
    const pos = zm(vec3(H.add(rs.yz).sub(d.mul(aa2)).add(e.mul(ww)), z4.x.add(bb2).add(rs.w)), 'vec3');
    const na = zm(dot(n.xy, d).negate()), nw = zm(dot(n.xy, e));
    const na2 = zm(na.mul(c).add(n.z.mul(sn))), nb2 = zm(n.z.mul(c).sub(na.mul(sn)));
    const nor = zm(vec3(d.mul(na2.negate()).add(e.mul(nw)), nb2), 'vec3');
    const zal = zm(smoothstep(cs.mul(0.28), cs.mul(0.5), aa).mul(0.55).mul(a));
    return { pos, nor, zal };
  };

  /**
   * STYL 4 — POKŁAD zgniecionej komórki na płycie sterty: kawałek pancerza przy pokładzie (`pokladPlyty`) jedzie sztywno
   * z płytą komórki (`ramaPlyty`): punkt (u, w) wokół środka komórki — przycięty do kwadratu komórki w miarę wstawania —
   * idzie w (s, w) płyty w jej długości i szerokości, rzeźba pokładu do `plytaRelief` j. pod nim zostaje, głębiej
   * spłaszczona (× 0,05). Normalna — kofaktor jakobianu (σ kW kz, σ kL kz, kL kW) w bazie płyty. `tCz` — chwila wstawania
   * (czas obrazu albo chwila oderwania bryły ze stosu), `pelny` — przejście warstwy zamrożone. Zwraca pos, nor, zal
   * (sadza przy krawędzi cięcia). Wołać w `Fn`.
   */
  const pokladPlyty = (kaw, z4) => step(uWarstwa, 0.5).mul(step(0.62, kaw.z.sub(z4.y).div(max(z4.x.sub(z4.y), 4.0))));
  /**
   * STYL 4 — RDZEŃ sterty: reszta zgniecionej komórki (wnętrze, burty, dno, detal, emisja) ściśnięta w niski plaster pod
   * płytą swojej komórki: wzdłuż zgniotu do grubości warstwy (z2.w), w pionie cała wysokość komórki (z3.z … z3.w) w pas
   * [pokład komórki − `rdzenGleb` bok, pokład komórki + `zlom4Wznos` bok] — leży w żywym kadłubie podpory pod jej
   * pokładem (widać go tylko w szczelinach i na czole), nie zwisa pod kadłubem. Narasta razem ze wstawaniem płyty (a).
   * Barwa: goły metal, ciemniejszy (fragment, v_s3dZal = 2). Wołać w `Fn`.
   */
  const rdzenWierzcholka4 = (p, n, kom, rs, r0, z0, z1, z2, z3, z4, a, pelny, popr) => {
    const cs = uSiatka2.y;
    const d = zm(vec2(z0.y, z0.z), 'vec2');
    const e = zm(vec2(d.y.negate(), d.x), 'vec2');
    const przes = przejscieWarstwy(z0, z1, z2, uCzas, Z, pelny);
    // rdzeń płyty schowanej (δ za stertą) — pod środkiem sterty i niżej, jak sama płyta (`ramaPlyty`)
    const Dk = zm(max(cs.mul(Z.zlom4Stos), 1.0));
    const dlk = zm(cs.mul(float(0.5).sub(Z.zlom4Wcisk)).sub(z2.z).add(dot(przes, d)).add(zanikWarstwy(z0, z1, uCzas, Z, pelny)));
    const qk = zm(smoothstep(Dk.sub(cs.mul(0.1)), Dk.add(cs.mul(1.6)), dlk).mul(a));
    const B = zm(srodekKomorki(z0.x).add(rs.yz).add(popr).sub(d.mul(z2.z)).add(przes).sub(d.mul(qk.mul(dlk.sub(Dk.mul(0.5))))), 'vec2');
    const q = zm(p.sub(vec3(srodekKomorki(kom), 0.0)), 'vec3');
    const u0 = zm(dot(q.xy, d)), w0 = zm(dot(q.xy, e));
    const f = zm(mix(float(1.0), max(z2.w, 0.5).div(max(cs, 1e-3)).mul(0.7), a));
    const u = zm(mix(u0, clamp(u0, cs.mul(-0.5), cs.mul(0.5)), a).mul(f));
    const w = zm(mix(w0, clamp(w0, cs.mul(-0.5), cs.mul(0.5)).mul(0.75), a));
    const H = zm(max(z3.w.sub(z3.z), 1.0));
    const r = zm(clamp(q.z.sub(z3.z).div(H), 0.0, 1.0));
    const zLo = zm(z4.x.sub(cs.mul(Z.rdzenGleb))), zHi = zm(z4.x.add(cs.mul(Z.zlom4Wznos)));
    const fz = zm(zHi.sub(zLo).div(H));
    const zc = zm(zLo.add(zHi.sub(zLo).mul(r)).add(r0.w).sub(qk.mul(cs).mul(0.3)));
    const pos = zm(vec3(B.add(d.mul(u)).add(e.mul(w)), mix(q.z.add(r0.w), zc, a)), 'vec3');
    const kz = zm(mix(float(1.0), fz, a));
    const nu = zm(dot(n.xy, d)), nw = zm(dot(n.xy, e));
    const nL = zm(vec3(kz.mul(nu), f.mul(kz).mul(nw), f.mul(n.z)), 'vec3');
    const nor = zm(normalize(mix(normalize(vec3(d.mul(nL.x).add(e.mul(nL.y)), nL.z)), vec3(0.0, 0.0, 1.0), 0.75)), 'vec3');
    return { pos, nor };
  };
  const plytaWierzcholka4 = (p, n, kom, rs, r0, z0, z1, z2, z4, z4s, z5, z6, z7, tSm, tCz, pelny, popr) => {
    const cs = uSiatka2.y;
    const d = zm(vec2(z0.y, z0.z), 'vec2');
    const e = zm(vec2(d.y.negate(), d.x), 'vec2');
    const a = zm(smoothstep(0.0, 1.0, clamp(tCz.sub(tSm).div(max(Z.plytaWstaje, 1e-3)), 0.0, 1.0)));
    const przes = przejscieWarstwy(z0, z1, z2, uCzas, Z, pelny);
    const ddl = zm(zanikWarstwy(z0, z1, uCzas, Z, pelny));
    const cS = zm(srodekKomorki(z0.x), 'vec2');
    const B = zm(cS.add(rs.yz).add(popr).sub(d.mul(z2.z)).add(przes), 'vec2');
    const R = ramaPlyty({ cs, Z, d, off: z2.z, przes, B, zPk: z4.x, wKz: r0.w, a, P5: z5, P6: z6, P7: z7, ddl });
    const ck = zm(srodekKomorki(kom), 'vec2');
    const q = zm(p.sub(vec3(ck, 0.0)), 'vec3');
    const u0 = zm(dot(q.xy, d)), w0 = zm(dot(q.xy, e));
    const uc = zm(mix(u0, clamp(u0, cs.mul(-0.49), cs.mul(0.49)), a));
    const wc = zm(mix(w0, clamp(w0, cs.mul(-0.49), cs.mul(0.49)), a));
    const s = zm(R.sig.mul(uc).add(cs.mul(0.5)).mul(R.kL));
    const ww = zm(R.sig.mul(wc).mul(R.kW));
    const dz = zm(q.z.sub(z4.x));
    const dzc = zm(clamp(dz, Z.plytaRelief.negate(), 1.5));
    const kz = zm(mix(float(1.0), float(0.05), a));
    const t = zm(dzc.add(dz.sub(dzc).mul(kz)));
    const pas = zm(step(abs(dz.sub(dzc)), 1e-3));
    const kzN = zm(mix(kz, float(1.0), pas));
    const pos = punktPlyty(R, s, ww, t);
    const seg = zm(step(R.fa, s));
    const Ds = zm(mix(R.Dir, R.Dir2, seg), 'vec3'), Ns = zm(mix(R.N, R.N2, seg), 'vec3');
    const nu = zm(dot(n.xy, d)), nw = zm(dot(n.xy, e));
    const nor = zm(Ds.mul(R.sig.mul(R.kW).mul(kzN).mul(nu)).add(R.E.mul(R.sig.mul(R.kL).mul(kzN).mul(nw))).add(Ns.mul(R.kL.mul(R.kW).mul(n.z))), 'vec3');
    // sadza: pas przy krawędzi cięcia (skraj kwadratu komórki) i lekko w załamaniu
    const kraw = zm(max(abs(uc), abs(wc)).div(cs.mul(0.49)));
    const zal = zm(smoothstep(0.8, 1.0, kraw).mul(0.35).add(float(1.0).sub(smoothstep(0.0, cs.mul(0.08), abs(s.sub(R.fa)))).mul(0.35).mul(step(0.1, abs(R.phi)))).mul(a));
    return { pos, nor, zal };
  };

  const positionNode = Fn(() => {
    const p = zm(positionGeometry, 'vec3');
    const n = zm(normalGeometry, 'vec3');
    const kaw = zm(attribute('aKawalek', 'vec4'), 'vec4');
    const aK = zm(attribute('aKomorka', 'float'));
    const jest = zm(step(-0.5, aK));                                          // 1 — wierzchołek przypięty do komórki
    const kom = zm(clamp(aK, 0.0, KOMOREK_MAX - 1));
    const r0 = zm(wiersz(kom, 0), 'vec4');
    const tegoCiala = zm(float(1.0).sub(step(0.5, abs(r0.x.sub(uCialo)))));
    const okretu = zm(float(1.0).sub(step(0.5, uCialo)));                    // część bez przypięcia: tylko w siatce okrętu
    const widac = zm(mix(okretu, tegoCiala, jest));
    const wl = zm(step(0.5, uSiatka.w));
    const inv = uSiatka.z, nx = uSiatka.w, ny = uSiatka2.x, cs = uSiatka2.y;
    // — pole wgnieceń i bliskości dziury: cztery środki komórek wokół punktu spoczynkowego
    const fx = zm(p.x.sub(uSiatka.x).mul(inv).sub(0.5));
    const fy = zm(p.y.sub(uSiatka.y).mul(inv).sub(0.5));
    const bx = zm(floor(fx)), by = zm(floor(fy));
    const tx = zm(fx.sub(bx)), ty = zm(fy.sub(by));
    const W = zm(0.0), Wx = zm(0.0), Wy = zm(0.0), H = zm(0.0), Hx = zm(0.0), Hy = zm(0.0);
    const D = zm(vec3(0.0), 'vec3'), DX = zm(vec3(0.0), 'vec3'), DY = zm(vec3(0.0), 'vec3');
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
      const cx = bx.add(i), cy = by.add(j);
      const wewn = zm(step(-0.5, cx).mul(step(cx, nx.sub(0.5))).mul(step(-0.5, cy)).mul(step(cy, ny.sub(0.5))).mul(wl));
      const c = zm(clamp(cx, 0.0, max(nx.sub(1.0), 0.0)).add(clamp(cy, 0.0, max(ny.sub(1.0), 0.0)).mul(nx)));
      const q = zm(wiersz(c, 0), 'vec4');
      const wxv = i ? tx : tx.oneMinus(), wyv = j ? ty : ty.oneMinus();
      const w = zm(wxv.mul(wyv));
      const dwx = zm(i ? wyv : wyv.negate()), dwy = zm(j ? wxv : wxv.negate());
      const same = zm(wewn.mul(float(1.0).sub(step(0.5, abs(q.x.sub(uCialo))))));
      const dead = zm(wewn.mul(float(1.0).sub(step(0.5, abs(q.x.add(1.0))))).mul(hasz12(c, float(3.0)).mul(0.7).add(0.65)));
      W.addAssign(w.mul(same)); Wx.addAssign(dwx.mul(same)); Wy.addAssign(dwy.mul(same));
      D.addAssign(q.yzw.mul(w.mul(same))); DX.addAssign(q.yzw.mul(dwx.mul(same))); DY.addAssign(q.yzw.mul(dwy.mul(same)));
      H.addAssign(w.mul(dead)); Hx.addAssign(dwx.mul(dead)); Hy.addAssign(dwy.mul(dead));
    }
    const ma = zm(step(1e-4, W).mul(jest));
    const Wb = zm(max(W, 1e-4));
    const disp = zm(D.div(Wb).mul(ma).add(r0.yzw.mul(jest.sub(ma))), 'vec3');
    const dDx = zm(DX.sub(disp.mul(Wx)).div(Wb).mul(ma.mul(inv)), 'vec3');
    const dDy = zm(DY.sub(disp.mul(Wy)).div(Wb).mul(ma.mul(inv)), 'vec3');
    // zawias brzegu dziury: z += A · h² (h ograniczone), pochodne do normalnej
    // (styl 3: zawias słabszy — krawędź krateru niosą płaty odgięte przy ścianie; styl 1–2: mnożnik dokładnie 1)
    const A = zm(Z.zawias.mul(cs).mul(giecie).mul(jest).mul(mix(float(1.0), Z.zawias3, step(2.5, uStyl))));
    const h = zm(min(H, 1.2));
    disp.z.addAssign(A.mul(h).mul(h.add(0.35)).div(1.35));
    const dl = zm(A.mul(h.mul(2.0).add(0.35)).div(1.35).mul(step(H, 1.2)).mul(inv));
    dDx.z.addAssign(dl.mul(Hx));
    dDy.z.addAssign(dl.mul(Hy));
    // …i odchyla się OD wyrwy w płaszczyźnie (∇h wskazuje dziurę; bez wkładu do normalnej — mały)
    disp.x.subAssign(Hx.mul(A).mul(0.12).mul(h));
    disp.y.subAssign(Hy.mul(A).mul(0.12).mul(h));
    // normalna: kofaktor jakobianu J = I + [∂d/∂x, ∂d/∂y, 0] (J = I → dokładnie normalna atrybutu)
    const jA = zm(dDx.x.add(1.0)), jB = zm(dDy.x), jC = zm(dDx.y), jD = zm(dDy.y.add(1.0)), jE = zm(dDx.z), jF = zm(dDy.z);
    const nCialo = zm(vec3(
      jD.mul(n.x).sub(jC.mul(n.y)).add(jC.mul(jF).sub(jD.mul(jE)).mul(n.z)),
      jA.mul(n.y).sub(jB.mul(n.x)).sub(jA.mul(jF).sub(jB.mul(jE)).mul(n.z)),
      jA.mul(jD).sub(jB.mul(jC)).mul(n.z)
    ), 'vec3');
    const wynik = zm(p.add(disp).mul(widac), 'vec3');
    const nWynik = zm(nCialo, 'vec3');
    const losV = zm(0.0), brV = zm(-1.0), zalV = zm(0.0);
    const st2 = zm(step(1.5, uStyl));                                       // 1 — styl 2 (runda 2)
    const st3 = zm(step(2.5, uStyl));                                       // 1 — styl 3 (runda 3)
    const st4 = zm(step(3.5, uStyl));                                       // 1 — styl 4 (runda 4)
    const st5 = zm(step(4.5, uStyl));                                       // 1 — styl 5 (runda 5)
    const H5 = { wiersz, wierszZlomu, srodekKomorki, uSiatka2, uCzas, Z };

    // — ZŁOM PRZY RANIE (tryb ciała): zgnieciona komórka (los 1) rysuje się w kopii ciała swojej PODPORY jako warstwa stosu
    const martwaKom = zm(float(1.0).sub(step(0.5, abs(r0.x.add(1.0)))).mul(jest));
    If(martwaKom.mul(step(uTryb, 0.5)).greaterThan(0.5), () => {
      const r3 = zm(wiersz(kom, 3), 'vec4');
      If(st2.lessThan(0.5), () => {
        If(abs(r3.y.sub(1.0)).lessThan(0.5), () => {
          const z0 = zm(wierszZlomu(kom, 0), 'vec4');
          const rs = zm(wiersz(clamp(z0.x, 0.0, KOMOREK_MAX - 1), 0), 'vec4');
          If(abs(rs.x.sub(uCialo)).lessThan(0.5), () => {
            const z1 = zm(wierszZlomu(kom, 1), 'vec4');
            const tSm = zm(wiersz(kom, 1).x);
            const W = zlomWierzcholka(p, n, kaw, kom, rs, z0, z1, tSm, false);
            wynik.assign(W.pos);
            nWynik.assign(W.nor);
            losV.assign(1.0);
          });
        });
      }).Else(() => {
        If(st3.lessThan(0.5), () => {
        // styl 2: złom tarana (los 1) i WNĘTRZE bryły z podporą (los 2, warstwa wnętrza) — harmonijka przy ścianie
        const z0 = zm(wierszZlomu(kom, 0), 'vec4');
        const z3 = zm(wierszZlomu(kom, 3), 'vec4');
        const wn = zm(wnetrzeKawalka(kaw.z, z3));
        const losZl = zm(float(1.0).sub(step(0.5, abs(r3.y.sub(1.0)))));
        const losBr = zm(float(1.0).sub(step(0.5, abs(r3.y.sub(2.0)))).mul(wn).mul(step(-0.5, z0.x)));
        If(losZl.add(losBr).greaterThan(0.5), () => {
          const rs = zm(wiersz(clamp(z0.x, 0.0, KOMOREK_MAX - 1), 0), 'vec4');
          If(abs(rs.x.sub(uCialo)).lessThan(0.5), () => {
            const z1 = zm(wierszZlomu(kom, 1), 'vec4');
            const z2 = zm(wierszZlomu(kom, 2), 'vec4');
            const tSm = zm(wiersz(kom, 1).x);
            const W = zlomWierzcholka2(p, n, kaw, kom, rs, z0, z1, z2, z3, tSm, false, wn, vec2(0.0));
            wynik.assign(W.pos);
            nWynik.assign(W.nor);
            losV.assign(1.0);
            zalV.assign(W.zal);
          });
        });
        }).Else(() => {
          // styl 3: STERTA tarana (los 1) za ścianą, PŁATY przy kraterze (kawałki pokładu brył przy ścianie) i WNĘTRZE
          // brył przy ścianie krateru (niżej niż pokład podpory, goły metal, normalna ku górze)
          const z0 = zm(wierszZlomu(kom, 0), 'vec4');
          const z3 = zm(wierszZlomu(kom, 3), 'vec4');
          const z4 = zm(wierszZlomu(kom, 4), 'vec4');
          const wn = zm(wnetrzeKawalka(kaw.z, z3));
          const los2 = zm(float(1.0).sub(step(0.5, abs(r3.y.sub(2.0)))));
          const losZl = zm(float(1.0).sub(step(0.5, abs(r3.y.sub(1.0)))));
          const pl = zm(platekMaska(kaw, z0, z3, z4).mul(los2));
          const losBr = zm(los2.mul(wn).mul(step(-0.5, z0.x)));
          If(losZl.add(losBr).add(pl).greaterThan(0.5), () => {
            const sp = zm(clamp(z0.x, 0.0, KOMOREK_MAX - 1));
            const rs = zm(wiersz(sp, 0), 'vec4');
            If(abs(rs.x.sub(uCialo)).lessThan(0.5), () => {
              const z1 = zm(wierszZlomu(kom, 1), 'vec4');
              const z2 = zm(wierszZlomu(kom, 2), 'vec4');
              const z4s = zm(wierszZlomu(sp, 4), 'vec4');
              const tSm = zm(wiersz(kom, 1).x);
              If(pl.greaterThan(0.5), () => {
                const W = platekWierzcholka(p, n, kom, rs, z0, z4, tSm);
                wynik.assign(W.pos);
                nWynik.assign(W.nor);
                zalV.assign(W.zal);
              }).ElseIf(losZl.mul(st4.oneMinus()).greaterThan(0.5), () => {
                // (styl 3 — gałąź rundy 3 bez zagnieżdżenia: kompilator składa ją jak dotąd)
                const W = zlomWierzcholka3(p, n, kaw, kom, rs, z0, z1, z2, z3, z4, z4s, tSm, false, step(2.5, uWarstwa), vec2(0.0));
                wynik.assign(W.pos);
                nWynik.assign(normalize(mix(normalize(W.nor), vec3(0.0, 0.0, 1.0), Z.wnetrzeGora.mul(step(2.5, uWarstwa)))));
                zalV.assign(W.zal);
              }).ElseIf(losZl.mul(st5).greaterThan(0.5), () => {
                // styl 5: POKŁAD komórki na ARKUSZU lidera (ciągły przez granice komórek); reszta — RDZEŃ pod arkuszem
                const F = ramaKomorki5(H5, kom, z0, z1, z2, rs, vec2(0.0), uCzas, false);
                If(pokladPlyty(kaw, z4).greaterThan(0.5), () => {
                  const W = pokladArkusza5(F, p, n, z4, r0, Z);
                  wynik.assign(W.pos);
                  nWynik.assign(normalize(W.nor));
                  zalV.assign(W.zal);
                }).Else(() => {
                  const W = rdzenArkusza5(F, p, n, kom, z3, z4, r0, Z, srodekKomorki);
                  wynik.assign(W.pos);
                  nWynik.assign(W.nor);
                  zalV.assign(2.0);
                });
              }).ElseIf(losZl.greaterThan(0.5), () => {
                // styl 4: POKŁAD komórki na grubej płycie sterty; reszta komórki — niski RDZEŃ pod płytami (goły metal)
                const z5 = zm(wierszZlomu(kom, 5), 'vec4'), z6 = zm(wierszZlomu(kom, 6), 'vec4'), z7 = zm(wierszZlomu(kom, 7), 'vec4');
                If(pokladPlyty(kaw, z4).greaterThan(0.5), () => {
                  const W = plytaWierzcholka4(p, n, kom, rs, r0, z0, z1, z2, z4, z4s, z5, z6, z7, tSm, uCzas, false, vec2(0.0));
                  wynik.assign(W.pos);
                  nWynik.assign(normalize(W.nor));
                  zalV.assign(W.zal);
                }).Else(() => {
                  const a4 = zm(smoothstep(0.0, 1.0, clamp(uCzas.sub(tSm).div(max(Z.plytaWstaje, 1e-3)), 0.0, 1.0)));
                  const W = rdzenWierzcholka4(p, n, kom, rs, r0, z0, z1, z2, z3, z4, a4, false, vec2(0.0));
                  wynik.assign(W.pos);
                  nWynik.assign(W.nor);
                  zalV.assign(2.0);
                });
              }).Else(() => {
                // wnętrze przy ścianie krateru: układ stylu 2, wierzch pod pokładem podpory (płaty krawędzi nad nim)
                const z3c = zm(vec4(z3.x, z3.y, z3.z, max(min(z3.w, z4s.x.sub(3.0)), z3.z.add(2.0))), 'vec4');
                const W = zlomWierzcholka2(p, n, kaw, kom, rs, z0, z1, z2, z3c, tSm, false, wn, vec2(0.0));
                const nn = zm(normalize(W.nor), 'vec3');
                wynik.assign(W.pos);
                nWynik.assign(normalize(mix(nn, vec3(0.0, 0.0, 1.0), Z.wnetrzeGora)));
                zalV.assign(W.zal);
              });
              losV.assign(1.0);
            });
          });
        });
      });
    });

    // — ODŁAMKI (tryb 1: kawałek martwej komórki leci z pędem śmierci, koziołkuje i gaśnie) i BRYŁY (tryb 2)
    If(uTryb.greaterThan(0.5), () => {
      // skala okrętu (wiersz 3, 0 = 1): poza śmierci (r2) ma (c, s) × k, wysokość i obrót kawałka — × k tutaj
      const r3 = zm(wiersz(kom, 3), 'vec4');
      const r3x = zm(r3.x);
      const kz = zm(r3x.add(step(r3x, 1e-6)));
      const martwa = zm(float(1.0).sub(step(0.5, abs(r0.x.add(1.0)))));
      If(uTryb.greaterThan(1.5), () => {
        // BRYŁA-WRAK: komórka bryły (los 2) albo stosu złomu bez podpory (los 3) jedzie sztywno z bryłą: środek bryły
        // z pozy oderwania + v · t, obrót ω · t wokół środka (Rodrigues); bez kurczenia i gaśnięcia
        const los = zm(r3.y);
        // styl 2: część bryły z warstwy siatki i wysokości kawałka — wnętrze przy ścianie krateru (tu nie rysowane),
        // dolna (pozycja r3.w − 1) albo górna (r3.z); styl 1 — zawsze r3.z (maski zerowe: ta sama pozycja co w rundzie 1)
        const z0b = zm(wierszZlomu(kom, 0), 'vec4');
        const z3b = zm(wierszZlomu(kom, 3), 'vec4');
        const wnB = zm(wnetrzeKawalka(kaw.z, z3b));
        const los2 = zm(float(1.0).sub(step(0.5, abs(los.sub(2.0)))).mul(st2));
        // styl 3: także PŁATY przy kraterze (kawałki pokładu przy ścianie zostają w kopii ciała podpory)
        const z4b = zm(wierszZlomu(kom, 4), 'vec4');
        const naScianie = zm(max(wnB.mul(step(-0.5, z0b.x)), platekMaska(kaw, z0b, z3b, z4b).mul(st3)).mul(los2));
        const dolna = zm(wnB.oneMinus().mul(step(kaw.z, z3b.x)).mul(step(0.5, r3.w)).mul(los2));
        const bi = zm(clamp(dolna.greaterThan(0.5).select(r3.w.sub(1.0), r3.z), 0.0, BRYLY_MAX - 1));
        const B0 = zm(wierszBryly(bi, 0), 'vec4'), B1 = zm(wierszBryly(bi, 1), 'vec4');
        const B2 = zm(wierszBryly(bi, 2), 'vec4'), B3 = zm(wierszBryly(bi, 3), 'vec4');
        const zyje = zm(jest.mul(martwa).mul(step(1.5, los)).mul(step(los, 3.5)).mul(step(-0.5, r3.z)).mul(step(0.5, B1.w)).mul(naScianie.oneMinus()));
        const zeZlomu = zm(step(2.5, los));
        const pm = zm(p.add(vec3(r0.y, r0.z, 0.0)), 'vec3');
        const nm = zm(n, 'vec3');
        // styl 4: bryła NADMIARU sterty (wiersz 7 .w = 2) — cała komórka spłaszczona w grubą płytę: rzeźba pokładu zostaje
        // (do `plytaRelief` pod nim), reszta wysokości × 0,06 pod pokładem; obrys przycięty do kwadratu komórki
        If(st4.mul(step(1.5, wierszZlomu(kom, 7).w)).mul(step(1.5, los)).mul(step(los, 2.5)).greaterThan(0.5), () => {
          const csB = uSiatka2.y;
          const ckB = zm(srodekKomorki(kom), 'vec2');
          const dz = zm(p.z.sub(z4b.x));
          const dzc = zm(clamp(dz, Z.plytaRelief.negate(), 1.5));
          const pas = zm(step(abs(dz.sub(dzc)), 1e-3));
          const kzB = zm(mix(float(0.06), float(1.0), pas));
          const xy = zm(ckB.add(clamp(p.xy.sub(ckB), vec2(csB.mul(-0.5)), vec2(csB.mul(0.5)))).add(r0.yz), 'vec2');
          pm.assign(vec3(xy, z4b.x.add(dzc).add(dz.sub(dzc).mul(0.06))));
          zalV.assign(3.0);   // fragment: bez poszarpanego brzegu bryły (jedna komórka byłaby okrągłą plamą)
          nm.assign(normalize(vec3(n.xy.mul(kzB), n.z)));
        });
        If(zeZlomu.mul(zyje).greaterThan(0.5), () => {
          const z0 = zm(wierszZlomu(kom, 0), 'vec4');
          const z1 = zm(wierszZlomu(kom, 1), 'vec4');
          const rs = zm(wiersz(clamp(z0.x, 0.0, KOMOREK_MAX - 1), 0), 'vec4');
          If(st2.lessThan(0.5), () => {
            const W = zlomWierzcholka(p, n, kaw, kom, rs, z0, z1, float(0.0), true);
            pm.assign(W.pos);
            nm.assign(W.nor);
          }).Else(() => {
            const z2 = zm(wierszZlomu(kom, 2), 'vec4');
            const B6 = zm(wierszBryly(bi, 6), 'vec4');
            If(st3.lessThan(0.5), () => {
              const W = zlomWierzcholka2(p, n, kaw, kom, rs, z0, z1, z2, z3b, float(0.0), true, wnB, B6.xy);
              pm.assign(W.pos);
              nm.assign(W.nor);
            }).ElseIf(st4.lessThan(0.5), () => {
              // styl 3: sterta tarana bez podpory — kształt końcowy sterty (zamrożone przejście, poprawka wgniecenia)
              const z4s = zm(wierszZlomu(clamp(z0.x, 0.0, KOMOREK_MAX - 1), 4), 'vec4');
              const W = zlomWierzcholka3(p, n, kaw, kom, rs, z0, z1, z2, z3b, z4b, z4s, float(0.0), true, step(2.5, uWarstwa), B6.xy);
              pm.assign(W.pos);
              nm.assign(W.nor);
            }).ElseIf(st5.greaterThan(0.5), () => {
              // styl 5: arkusz i rdzeń w chwili oderwania (wstawanie, przejścia i odlot zamrożone w chwili t0 bryły)
              const F = ramaKomorki5(H5, kom, z0, z1, z2, rs, B6.xy, B0.w, true);
              If(pokladPlyty(kaw, z4b).greaterThan(0.5), () => {
                const W = pokladArkusza5(F, p, n, z4b, r0, Z);
                pm.assign(W.pos);
                nm.assign(normalize(W.nor));
              }).Else(() => {
                const W = rdzenArkusza5(F, p, n, kom, z3b, z4b, r0, Z, srodekKomorki);
                pm.assign(W.pos);
                nm.assign(W.nor);
                zalV.assign(2.0);
              });
            }).Else(() => {
              // styl 4: płyty i rdzeń sterty w chwili oderwania (wstawanie zamrożone w chwili t0 bryły)
              const z5 = zm(wierszZlomu(kom, 5), 'vec4'), z6 = zm(wierszZlomu(kom, 6), 'vec4'), z7 = zm(wierszZlomu(kom, 7), 'vec4');
              If(pokladPlyty(kaw, z4b).greaterThan(0.5), () => {
                const W = plytaWierzcholka4(p, n, kom, rs, r0, z0, z1, z2, z4b, z4b, z5, z6, z7, wiersz(kom, 1).x, B0.w, true, B6.xy);
                pm.assign(W.pos);
                nm.assign(normalize(W.nor));
              }).Else(() => {
                const a4 = zm(smoothstep(0.0, 1.0, clamp(B0.w.sub(wiersz(kom, 1).x).div(max(Z.plytaWstaje, 1e-3)), 0.0, 1.0)));
                const W = rdzenWierzcholka4(p, n, kom, rs, r0, z0, z1, z2, z3b, z4b, a4, true, B6.xy);
                pm.assign(W.pos);
                nm.assign(W.nor);
                zalV.assign(2.0);
              });
            });
          });
        });
        const q = zm(pm.sub(B0.xyz), 'vec3');
        const wq = zm(vec3(B3.x.mul(q.x).sub(B3.y.mul(q.y)), B3.y.mul(q.x).add(B3.x.mul(q.y)), q.z.mul(kz)), 'vec3');
        const wn = zm(vec3(B3.x.mul(nm.x).sub(B3.y.mul(nm.y)), B3.y.mul(nm.x).add(B3.x.mul(nm.y)), nm.z.mul(kz)), 'vec3');
        const tt = zm(max(uCzas.sub(B0.w), 0.0));
        const wl = zm(length(B2.xyz));
        const osB = zm(B2.xyz.div(max(wl, 1e-5)), 'vec3');
        const katB = zm(wl.mul(tt));
        const cB = zm(cos(katB)), sB = zm(sin(katB));
        const piv = zm(vec3(B3.x.mul(B0.x).sub(B3.y.mul(B0.y)).add(B3.z), B3.y.mul(B0.x).add(B3.x.mul(B0.y)).add(B3.w), B0.z.mul(kz)), 'vec3');
        If(st2.lessThan(0.5), () => {
          const wqR = zm(wq.mul(cB).add(cross(osB, wq).mul(sB)).add(osB.mul(dot(osB, wq)).mul(cB.oneMinus())), 'vec3');
          const wnR = zm(wn.mul(cB).add(cross(osB, wn).mul(sB)).add(osB.mul(dot(osB, wn)).mul(cB.oneMinus())), 'vec3');
          wynik.assign(piv.add(B1.xyz.mul(tt)).add(wqR).mul(zyje));
          nWynik.assign(wnR);
        }).Else(() => {
          // styl 2: ODRZUT v0 · (1 − e^(−k (t + τ))) / k i ROZCHYLENIE (obrót wokół stycznej o kąt × (1 − e^(−k (t + τ))))
          // przed stałym obrotem — bryła rusza w klatce trafienia (ten sam wzór w `ZlomOkretu.pozycjaBryly`)
          const B4 = zm(wierszBryly(bi, 4), 'vec4'), B5 = zm(wierszBryly(bi, 5), 'vec4');
          const kk = zm(max(B4.w, 1e-3));
          const ek = zm(exp(kk.mul(tt.add(ODRZUT_TAU)).negate()));
          const droga = zm(ek.oneMinus().div(kk).mul(step(1e-3, B4.w)));
          const thB = zm(length(B5.xyz));
          const osT = zm(B5.xyz.div(max(thB, 1e-5)), 'vec3');
          const katT = zm(thB.mul(ek.oneMinus()));
          const cT = zm(cos(katT)), sT = zm(sin(katT));
          const wqT = zm(wq.mul(cT).add(cross(osT, wq).mul(sT)).add(osT.mul(dot(osT, wq)).mul(cT.oneMinus())), 'vec3');
          const wnT = zm(wn.mul(cT).add(cross(osT, wn).mul(sT)).add(osT.mul(dot(osT, wn)).mul(cT.oneMinus())), 'vec3');
          const wqR = zm(wqT.mul(cB).add(cross(osB, wqT).mul(sB)).add(osB.mul(dot(osB, wqT)).mul(cB.oneMinus())), 'vec3');
          const wnR = zm(wnT.mul(cB).add(cross(osB, wnT).mul(sB)).add(osB.mul(dot(osB, wnT)).mul(cB.oneMinus())), 'vec3');
          wynik.assign(piv.add(B1.xyz.mul(tt)).add(B4.xyz.mul(droga)).add(wqR).mul(zyje));
          nWynik.assign(wnR);
        });
        losV.assign(mix(float(2.0), float(3.0), zeZlomu));
        brV.assign(r3.z);
      }).Else(() => {
      const r1 = zm(wiersz(kom, 1), 'vec4');
      const r2 = zm(wiersz(kom, 2), 'vec4');
      const piv = zm(kaw.xyz, 'vec3');
      const t = zm(uCzas.sub(r1.x));
      const hp = zm(vec3(
        hasz12(floor(piv.x.mul(13.0)), floor(piv.y.mul(7.0)).add(piv.z.mul(3.0).floor())),
        hasz12(floor(piv.y.mul(11.0)).add(5.0), floor(piv.z.mul(17.0)).add(floor(piv.x.mul(3.0)))),
        hasz12(floor(piv.z.mul(19.0)).add(floor(piv.x.mul(5.0))), floor(piv.y.mul(23.0)).add(9.0))
      ), 'vec3');
      const zycie = zm(mix(Z.zycieMin, Z.zycieMax, hp.x));
      // płatki: tylko komórki z losem PŁATKI (0 — także bez złomu, ?zlom=0); stopnie zniszczenia — także ŻYWA komórka
      // z zerwanym pancerzem (wiersze 1–2: chwila, prędkość i poza zerwania): kawałki pancerza, detalu i emisji nad
      // wysokością podziału komórki (zS) odlatują tym samym torem (bez ran wiersz 1 żywej ma −1e4 — nic nie widać)
      const zSk = zm(wierszZlomu(kom, 3).x);
      const plyta = zm(martwa.oneMinus().mul(step(uWarstwa, 2.5)).mul(step(zSk, kaw.z)));
      const pokaz = zm(jest.mul(step(-1e-3, t)).mul(step(t, zycie)).mul(martwa.mul(step(r3.y, 0.5)).add(plyta)));
      const tt = zm(clamp(t, 0.0, zycie));
      // tor z oporem, a pierwsze ~0,1 s wolniej (tt / (tt + 0,06)): blacha najpierw się wgina i pęka, potem odlatuje
      const sTor = zm(float(1.0).sub(exp(tt.mul(Z.opor).negate())).div(max(Z.opor, 1e-3)).mul(tt.div(tt.add(0.06))));
      const v = zm(r1.yzw.mul(hp.y.mul(0.6).add(0.7)).add(hp.zxy.sub(0.5).mul(vec3(Z.rozrzut, Z.rozrzut, Z.rozrzut.mul(0.8)))), 'vec3');
      // oś obrotu z haszu (nigdy zero), kąt ∝ 1 / promień
      const os0 = zm(hp.yzx.sub(0.5).add(vec3(0.0, 0.0, 0.07)), 'vec3');
      const os = zm(os0.div(max(length(os0), 1e-3)), 'vec3');
      const kat = zm(tt.mul(Z.obrot).mul(hp.z.mul(0.7).add(0.5)).div(max(kaw.w.mul(0.5), 1.0)));
      const ck = zm(cos(kat)), sk = zm(sin(kat));
      const skala = zm(float(1.0).sub(smoothstep(zycie.mul(0.55), zycie, tt)));
      // Rodrigues: v cos + (k × v) sin + k (k·v)(1 − cos)
      const q = zm(p.sub(piv).mul(skala), 'vec3');
      const qR = zm(q.mul(ck).add(cross(os, q).mul(sk)).add(os.mul(dot(os, q)).mul(ck.oneMinus())), 'vec3');
      const nR = zm(n.mul(ck).add(cross(os, n).mul(sk)).add(os.mul(dot(os, n)).mul(ck.oneMinus())), 'vec3');
      // poza śmierci (obrót wokół Z): środek kawałka + wgniecenie sprzed śmierci → świat
      const ox = zm(piv.x.add(r0.y)), oy = zm(piv.y.add(r0.z));
      const pw = zm(vec3(r2.x.mul(ox).sub(r2.y.mul(oy)).add(r2.z), r2.y.mul(ox).add(r2.x.mul(oy)).add(r2.w), piv.z.mul(kz)), 'vec3');
      const rot = (a) => vec3(r2.x.mul(a.x).sub(r2.y.mul(a.y)), r2.y.mul(a.x).add(r2.x.mul(a.y)), a.z.mul(kz));
      wynik.assign(pw.add(v.mul(sTor)).add(rot(qR)).mul(pokaz));
      nWynik.assign(rot(nR));
      });
    });
    normalLocal.assign(nWynik);
    if (vN) vN.assign(nWynik);
    vLos.assign(losV);
    vBryla.assign(brV);
    vZal.assign(zalV);
    return wynik;
  })();

  // — FRAGMENT: brzeg dziury z położenia spoczynkowego (osobne węzły: atrybuty idą przez własne varyingi)
  const vPoz = varying(positionGeometry, 'v_s3dPozycja');
  const vKom = varying(attribute('aKomorka', 'float'), 'v_s3dKomorka');
  // nowy węzeł przy każdym wołaniu: barwa materiału liczy go raz (property `s3dZywe`), pass cienia — osobno (maska);
  // `zDodatkiem` — przypisuje też `s3dZywe2` (goły metal brył stylu 2; czyta go `osmal`)
  const liczFragment = (zDodatkiem = false) => Fn(() => {
    const fx = zm(vPoz.x.sub(uSiatka.x).mul(uSiatka.z));                    // współrzędne w komórkach
    const fy = zm(vPoz.y.sub(uSiatka.y).mul(uSiatka.z));
    const nx = uSiatka.w, ny = uSiatka2.x;
    // tryby kopii (maski 0 / 1): ciało (0), odłamki-płatki (1), bryły (2)
    const mCialo = zm(step(uTryb, 0.5));
    const mOdl = zm(step(0.5, uTryb).mul(step(uTryb, 1.5)));
    const wl = zm(step(0.5, nx).mul(step(-0.5, vKom)).mul(mCialo));
    // komórka-kotwica piksela: komórka szablonu pod nim, a poza szablonem najbliższa (tabela `indeksNajblizszych`)
    const jx = clamp(floor(fx).add(uNaj.x), 0.0, uNaj.y.sub(1.0));
    const jy = clamp(floor(fy).add(uNaj.x), 0.0, uNaj.z.sub(1.0));
    const kotwica = zm(najblizsze.element(int(clamp(jx.add(jy.mul(uNaj.y)), 0.0, KOMOREK_MAX - 1).add(0.5))));
    const kodPod = zm(wiersz(clamp(kotwica, 0.0, KOMOREK_MAX - 1), 0).x);
    const swojePod = zm(float(1.0).sub(step(0.5, abs(kodPod.sub(uCialo)))));
    // odległość piksela od kwadratu WŁASNEJ komórki trójkąta (w komórkach); ky z +0,5 — dzielenie f32 nie jest dokładne
    const kom = zm(floor(vKom.add(0.5)));
    const ky = zm(floor(kom.add(0.5).div(max(nx, 1.0))));
    const kx = zm(kom.sub(ky.mul(nx)));
    const wyjscie = max(max(kx.sub(fx), fx.sub(kx.add(1.0))), max(ky.sub(fy), fy.sub(ky.add(1.0))));
    const wystaje = zm(step(0.02, wyjscie.div(max(uSiatka.z, 1e-6))));
    const stara = zm(float(1.0).sub(swojePod).mul(wystaje).mul(step(-0.5, kotwica)));
    // komórka pod pikselem w szablonie? (poza nim — dawna reguła kotwicy)
    const ux = floor(fx), uy = floor(fy);
    const wSiatce = zm(step(-0.5, ux).mul(step(ux, nx.sub(0.5))).mul(step(-0.5, uy)).mul(step(uy, ny.sub(0.5))));
    const kodU = zm(wiersz(clamp(ux, 0.0, max(nx.sub(1.0), 0.0)).add(clamp(uy, 0.0, max(ny.sub(1.0), 0.0)).mul(nx)), 0).x);
    const naSzablonie = zm(wSiatce.mul(float(1.0).sub(step(0.5, abs(kodU.add(2.0))))));
    // pole „obce” (martwe i cudze komórki), martwe i świeże — dwuliniowo ze środków komórek
    const gx = zm(fx.sub(0.5)), gy = zm(fy.sub(0.5));
    const bx = zm(floor(gx)), by = zm(floor(gy));
    const tx = zm(gx.sub(bx)), ty = zm(gy.sub(by));
    const O = zm(0.0), Hd = zm(0.0), Gz = zm(0.0);
    const Gz2 = zm(0.0);     // styl 2: żar z narastaniem (pierwsze ~0,1 s brzeg nie świeci — kawałki jeszcze go zasłaniają)
    // NOWY ŻAR: nierówność brzegu (z położenia spoczynkowego — plamy dryfują wolno w czasie, żyłki stoją) i tempo
    // stygnięcia piksela (gorące plamy i żyłki stygną wolniej — grubszy metal); suma temperatur martwych sąsiadów
    const zp = zm(nierownoscZaru(vPoz, uCzas, Z), 'vec4');
    const Tz = zm(0.0);
    const sas = [];
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
      const cx = bx.add(i), cy = by.add(j);
      const wewn = zm(step(-0.5, cx).mul(step(cx, nx.sub(0.5))).mul(step(-0.5, cy)).mul(step(cy, ny.sub(0.5))));
      const c = zm(clamp(cx, 0.0, max(nx.sub(1.0), 0.0)).add(clamp(cy, 0.0, max(ny.sub(1.0), 0.0)).mul(nx)));
      const q0 = zm(wiersz(c, 0).x), q1 = zm(wiersz(c, 1).x);
      const w = zm((i ? tx : tx.oneMinus()).mul(j ? ty : ty.oneMinus()).mul(wewn));
      const swoja = float(1.0).sub(step(0.5, abs(q0.sub(uCialo))));
      const poza = float(1.0).sub(step(0.5, abs(q0.add(2.0))));
      const martwa = zm(float(1.0).sub(step(0.5, abs(q0.add(1.0)))));
      O.addAssign(w.mul(swoja.oneMinus()).mul(poza.oneMinus()));
      Hd.addAssign(w.mul(martwa));
      Gz.addAssign(w.mul(martwa).mul(exp(max(uCzas.sub(q1), 0.0).mul(Z.zarTempo).negate())));
      Gz2.addAssign(w.mul(martwa).mul(exp(max(uCzas.sub(q1), 0.0).mul(Z.zarTempo).negate())).mul(smoothstep(0.03, 0.16, uCzas.sub(q1))));
      Tz.addAssign(w.mul(martwa).mul(cieploRany(uCzas.sub(q1).mul(zp.w), Z)));
      sas.push({ c, w, q0 });
    }
    const szum = zm(szum3(vPoz.mul(0.21)).mul(0.65).add(szum3(vPoz.mul(0.73).add(vec3(5.3, 1.7, 9.1))).mul(0.35)));
    const postrzep = zm(step(0.5, O.add(szum.mul(Z.postrzep))));
    const odrzuc0 = zm(wl.mul(mix(stara, postrzep, naSzablonie)));
    const blisko = zm(smoothstep(0.06, 0.5, Hd.add(szum.mul(0.14))).mul(step(0.5, nx)));
    // osmalenie: brzeg na ciele pełne, kawałki — lekko (lecą ze swoją farbą, nie jak sadza)
    const rana0 = zm(blisko.mul(Z.osmalenie).mul(mOdl.mul(-0.65).add(1.0)));
    // żar: pas przy brzegu rany na CIELE; kawałki nie świecą (żarzący się cały blok komórki wyglądał jak pomarańczowa
    // farba — kawałki niosą tylko lekkie osmalenie)
    const zarCiala = Gz.mul(smoothstep(0.22, 0.5, Hd.add(szum.mul(0.1))));
    const zar0 = zm(zarCiala.mul(mCialo).mul(Z.zarMoc).mul(step(0.5, nx)));
    // — ZŁOM i BRYŁY (los z etapu wierzchołków, stały na trójkącie): złom (1) i bryła ze stosu (3) — bez odrzucania,
    //   farba przetarta i osmalona; bryła (2) — brzeg poszarpany jak brzeg rany, ale z drugiej strony: pole „obce
    //   bryle” (komórki spoza tej bryły) z tym samym szumem ze znakiem przeciwnym, więc bryła pasuje do wyrwy jak puzzel;
    //   tył ścian (bryły rysują się dwustronnie) — sadza
    const losF = zm(vLos);
    const mZl = zm(step(0.5, losF).mul(step(losF, 1.5)).add(step(2.5, losF)));
    const mBr = zm(step(1.5, losF).mul(step(losF, 2.5)));
    // (bez gałęzi — maski; wiersz 3 sąsiadów czyta się zawsze)
    const Ob = zm(0.0), Lb = zm(0.0);     // pole „obce bryle” i pole żywego kadłubu (żar tylko od strony rany w kadłubie)
    for (const { c, w, q0 } of sas) {
      const q3 = zm(wiersz(c, 3), 'vec4');
      const tejBryly = step(1.5, q3.y).mul(step(q3.y, 2.5)).mul(float(1.0).sub(step(0.5, abs(q3.z.sub(vBryla)))));
      const poza = float(1.0).sub(step(0.5, abs(q0.add(2.0))));
      Ob.addAssign(w.mul(tejBryly.oneMinus()).mul(poza.oneMinus()).mul(mBr));
      Lb.addAssign(w.mul(step(-0.5, q0)).mul(mBr));
    }
    const reszta = zm(float(1.0).sub(mZl).sub(mBr));
    const odrzucB = zm(mBr.mul(naSzablonie).mul(step(0.5, Ob.sub(szum.mul(Z.postrzep)))).mul(step(0.5, nx)));
    const odrzuc = zm(odrzuc0.mul(reszta).add(odrzucB));
    const tyl = zm(float(1.0).sub(float(frontFacing)));
    // złom: farba przetarta i miejscami osmalona (plamy z szumu), nie cały w sadzy
    const ranaZ = zm(clamp(szum.mul(0.4).add(0.14), 0.0, 0.6).mul(Z.osmalenie));
    // bryła: osmalony tylko wąski pas przy jej brzegu (ostatnie ~⅓ komórki) — farba lica zostaje
    // bryła: wnętrze i spód (normalna spoczynkowa w dół — spód płyt, kopie tyłem, dno kadłubu) ciemne i osmalone: bryła
    // koziołkuje i pokazuje to, co było pod pokładem
    const dol = zm(smoothstep(0.2, 0.75, normalGeometry.z.negate()));
    const ranaB = zm(smoothstep(0.3, 0.62, Ob.add(szum.mul(0.12))).mul(0.85).max(dol.mul(0.62)).mul(Z.osmalenie));
    const rana1 = zm(rana0.mul(reszta).add(ranaZ.mul(mZl)).add(ranaB.mul(mBr)));
    const rana = zm(rana1.add(rana1.oneMinus().mul(tyl).mul(mZl.add(mBr))));
    // lampy i okna na KAWAŁKACH, złomie i bryłach gasną zaraz po rozerwaniu (~0,05–0,3 s): świecące odłamki okien
    // wyglądały jak lecące reflektory, a cienkie paski lamp widziane z boku — jak białe igły. Poza nimi dokładnie 1.
    const czasSmierci = zm(wiersz(clamp(kom, 0.0, KOMOREK_MAX - 1), 1).x);
    const gl = zm(exp(max(uCzas.sub(czasSmierci), 0.0).mul(Z.zarTempo).negate()).mul(Z.zarMoc).mul(step(0.5, nx)));
    const zarZB = zm(smoothstep(0.2, 0.8, szum).mul(0.22).mul(mZl)
      .add(smoothstep(0.35, 0.62, Ob.add(szum.mul(0.1))).mul(smoothstep(0.25, 0.6, Lb)).mul(0.45).mul(mBr)).mul(gl));
    const zar = zm(zar0.mul(reszta).add(zarZB.mul(tyl.oneMinus())));
    const lampa = zm(float(1.0).sub(clamp(mOdl.add(mZl).add(mBr), 0.0, 1.0).mul(step(0.5, nx)).mul(smoothstep(0.04, 0.3, uCzas.sub(czasSmierci)))));
    // — STYL 2 (runda 2; styl 1 — wartości wyżej bez zmian, wybór `select`):
    //   bryła: brzeg z JEDNEJ oktawy szumu (~5 j.) i o 0,6 amplitudy — zęby krótsze i grubsze (dwie oktawy dawały czarne
    //   igły), sadza tylko w wąskim pasie przy brzegu; spód i tył (normalna spoczynkowa w dół, tył ściany) — GOŁY METAL
    //   (szary, `golyMetal`), nie sadza: bryła, która się obróciła, nie czernieje;
    //   złom: farba zostaje, sadza w dolinach fałd harmonijki (vZal) i lekko z szumu
    //   NAPRAWA (styl 2): `naSzablonie` wyżej jest odwrócone (1 tylko nad komórką POZA szablonem), więc brzeg rany i brzeg
    //   bryły nigdy nie były cięte szumem — szły po trójkątach (komórka pod środkiem trójkąta: piła i igły). Styl 2 bierze
    //   poprawny warunek i JEDEN szum (oktawa ~5 j., 0,6 amplitudy) dla brzegu rany i brzegu bryły — pasują jak puzzel.
    const st2f = zm(step(1.5, uStyl));
    const szumB = zm(szum3(vPoz.mul(0.21)));
    // — STOPNIE ZNISZCZENIA (`fizyka/rany.js`, bufor `s3dRany` — bez ran same zera: każdy człon niżej daje 0, a wynik
    //   wchodzi przez max(): obraz jak bez ran). Pole stopnia F ze środków ŻYWYCH komórek tego ciała (dwuliniowo,
    //   wagi renormalizowane — martwe i cudze nie liczą się) + szum brzegu rany (ta sama oktawa co brzeg dziury stylu 2):
    //   granica stopni idzie zygzakiem, nie po kratce 15 j.
    //   KOSZT: poza raną (bez stopni u sąsiadów i we własnej komórce — prawie każdy piksel) tylko pięć odczytów bufora
    //   i sumy wag; reszta w JEDYNEJ gałęzi żywych zniszczeń (bramka danych; bez pochodnych w środku — pochodne wzoru są
    //   niżej, poza gałęzią; zmienne użyte w środku przypisane przed nią). Bez bramki: +0,9 ms GPU na rysunek sceny
    //   (A/B .tmp/statki-3d/rany/AB-*). Jedno stygnięcie (`cieploRany`) ze średniej chwili zmiany stopnia sąsiadów.
    const Wr = zm(0.0), Fr = zm(0.0), Wt = zm(0.0), Tt = zm(0.0);
    for (const { c, w, q0 } of sas) {
      const rn = zm(wierszRany(c), 'vec4');
      const wz = zm(w.mul(float(1.0).sub(step(0.5, abs(q0.sub(uCialo))))));
      Wr.addAssign(wz);
      Fr.addAssign(wz.mul(rn.x));
      const wzt = zm(wz.mul(step(0.5, rn.x)));
      Wt.addAssign(wzt);
      Tt.addAssign(wzt.mul(rn.y));
    }
    const komC = zm(clamp(kom, 0.0, KOMOREK_MAX - 1));
    const rOwn = zm(wierszRany(komC).x);                      // stopień własnej komórki (martwa: sprzed śmierci)
    const odrzucR = zm(0.0), ranaR = zm(0.0), zarR = zm(0.0), odslI = zm(0.0), odslD = zm(0.0);
    If(Wt.add(rOwn).greaterThan(1e-4), () => {
      const Fr0 = zm(Fr.div(max(Wr, 1e-4)).mul(step(1e-4, Wr)));
      const kodOwn = zm(wiersz(komC, 0).x);
      const martwaOwn = zm(float(1.0).sub(step(0.5, abs(kodOwn.add(1.0)))));
      const zywaOwn = zm(step(-0.5, kodOwn));
      const gora = zm(step(wierszZlomu(komC, 3).x, vPoz.z));   // nad wysokością podziału komórki (pokład, górne burty)
      const jestK = zm(step(-0.5, vKom).mul(step(0.5, nx)));
      const mPow = zm(step(uWarstwa, 2.5));                   // pancerz, detal, emisja
      const mSys = zm(step(3.5, uWarstwa));                   // systemy, rdzeń
      // (amplituda < 0,5: bez stopni u sąsiadów — F = 0 — próg 0,5 nigdy nie jest przekroczony, także przy strojeniu)
      const Fn = zm(Fr0.add(szumB.mul(clamp(Z.ranyPostrzep, 0.0, 0.45))));
      // odrzucenie: ciało — z pola; złom, bryły i płatki martwej — ze stopnia sprzed śmierci; płatki ŻYWEJ (zerwane
      // płyty) — tylko część nad zS (dolny pancerz zostaje na kadłubie)
      const odrzucRc = zm(mCialo.mul(mPow.mul(gora).mul(step(0.5, Fn)).add(mSys.mul(step(1.5, Fn)))));
      const odrzucRm = zm(mZl.add(mBr).add(mOdl.mul(martwaOwn)).mul(mPow.mul(gora).mul(step(0.5, rOwn)).add(mSys.mul(step(1.5, rOwn)))));
      const odrzucRp = zm(mOdl.mul(zywaOwn).mul(gora.oneMinus()));
      odrzucR.assign(clamp(odrzucRc.add(odrzucRm).add(odrzucRp), 0.0, 1.0).mul(jestK));
      // osmalenie: odsłonięte wnętrze (szkielet, systemy) rośnie ze stopniem; pancerz przy brzegu zerwania i dolny
      // pancerz pod zerwanym — pas sadzy
      const odsl = zm(smoothstep(0.35, 0.75, Fn));
      // (to, co widać po zerwaniu płyt: kratownica i systemy — odslI, dolny pancerz pod zS, czyli dno — odslD; goły metal,
      //  światło i AO z twardym progiem pola jak odrzucenie pancerza — miękkie przejście na dużych ścianach kratownicy
      //  wyglądało jak szara mgła)
      const odslT = zm(step(0.5, Fn));
      odslI.assign(mCialo.mul(jestK).mul(mPow.oneMinus()).mul(odslT));
      odslD.assign(mCialo.mul(jestK).mul(mPow).mul(gora.oneMinus()).mul(odslT));
      ranaR.assign(clamp(
        odslI.mul(odsl).mul(Z.ranyOsmal.add(Z.ranyOsmal2.mul(clamp(Fr0.sub(0.5), 0.0, 1.5))))
          .add(odslD.mul(odsl).mul(Z.ranyOsmalDno))
          .add(mCialo.mul(jestK).mul(mPow).mul(gora).mul(smoothstep(0.1, 0.5, Fn)).mul(Z.ranyOsmalBrzeg)), 0.0, 0.9));
      // żar: świeża granica stopnia (pancerz nad zS przy F → 0,5, systemy przy F → 1,5) i plamy we wnętrzu zerwanej
      //   komórki; temperatura z średniej chwili zmiany stopnia sąsiadów (ten sam wzór stygnięcia co brzeg dziury)
      const Tr0 = zm(cieploRany(uCzas.sub(Tt.div(max(Wt, 1e-4))).mul(zp.w), Z));
      const pasP = zm(smoothstep(float(0.5).sub(Z.ranyPas), 0.5, Fn).mul(mPow).mul(gora));
      const pasS = zm(smoothstep(float(1.5).sub(Z.ranyPas), 1.5, Fn).mul(mSys));
      const pasW = zm(odsl.mul(mPow.oneMinus()).mul(smoothstep(0.45, 0.85, zp.y)).mul(Z.zarWnetrze).mul(Z.ranyZarWnetrze));
      zarR.assign(clamp(Tr0.mul(max(max(pasP, pasS), pasW)).mul(zp.x).mul(Z.ranyZar).mul(mCialo).mul(jestK).mul(step(1e-4, Wt)), 0.0, 40.0));
    });
    const naSzablonie2 = zm(wSiatce.mul(step(0.5, abs(kodU.add(2.0)))));
    const postrzep2 = zm(step(0.5, O.add(szumB.mul(Z.postrzep).mul(0.6))));
    const odrzuc02 = zm(wl.mul(mix(stara, postrzep2, naSzablonie2)));
    // (styl 4: bryła nadmiaru — v_s3dZal = 3 — bez poszarpanego brzegu; style 1–3: mnożnik dokładnie 1)
    const odrzucB2 = zm(mBr.mul(naSzablonie2).mul(step(0.5, Ob.sub(szumB.mul(Z.postrzep).mul(0.6)))).mul(step(0.5, nx)).mul(float(1.0).sub(step(2.5, vZal))));
    const odrzuc2 = zm(odrzuc02.mul(reszta).add(odrzucB2));
    const ranaZ2 = zm(clamp(vZal.mul(0.62).add(max(szum, 0.0).mul(0.14)).add(0.03), 0.0, 0.7).mul(Z.osmalenie));
    const ranaB2 = zm(smoothstep(0.4, 0.6, Ob.add(szumB.mul(0.1))).mul(0.4).mul(Z.osmalenie));
    const rana2 = zm(rana0.mul(reszta).add(ranaZ2.mul(mZl)).add(ranaB2.mul(mBr)));
    // (pas kratownicy pod pokładem górnej bryły — warstwa wnętrza — też goły metal w połowie: jasna stal, nie czarna szczotka)
    const goly = zm(max(max(dol, tyl), step(2.5, uWarstwa).mul(0.55)).mul(mBr).add(tyl.mul(mZl)).min(1.0).mul(st2f).mul(step(0.5, nx)));
    // — STYL 3 (runda 3; style 1–2 — wartości wyżej bez zmian, wybór `mix` z st3f = 0):
    //   złom (sterta, płaty, wnętrze przy ścianie krateru): sadza tylko w dolinach fałd i przy zerwanej krawędzi płatu,
    //   wnętrze (warstwy 3–5) — goły metal; złom i bryły dostają ŚWIATŁO OTOCZENIA (emisja albedo × `swiatlo…` —
    //   strona od słońca i dno krateru nie są czarne) i AO z wierzchołków prawie wyłączone (wnętrze miało AO jak
    //   w zamkniętym kadłubie); spód płyt brył — goły metal z ŻEBRAMI i ramami (linie co ½ i co 1 bok komórki)
    const st3f = zm(step(2.5, uStyl));
    // (styl 4: rdzeń niesie v_s3dZal = 2 — bez sadzy dolin; style 1–3: vZal ≤ 1, odjęcie zera)
    const zalE = zm(vZal.sub(step(1.5, vZal).mul(2.0)));
    const ranaZ3 = zm(clamp(zalE.mul(0.6).add(max(szum, 0.0).mul(0.06)), 0.0, 0.6).mul(Z.osmalenie));
    // (styl 5: pokład na arkuszach — sadza i brud plamami ~1 komórki z miejsca spoczynkowego: arkusz zgnieciony w stercie
    //  jest ciemniejszy od nietkniętego pokładu; style 3–4 — mix z zerem, wartość bez zmian)
    const st5f = zm(step(4.5, uStyl));
    const plamaS = zm(szum3(vPoz.mul(0.06).add(vec3(3.1, 7.7, 1.3))));
    const ranaZ5 = zm(clamp(ranaZ3.add(smoothstep(-0.5, 0.7, plamaS).mul(0.55).add(0.45).mul(Z.arkuszSadza)), 0.0, 0.75));
    const rana3 = zm(rana0.mul(reszta).add(mix(ranaZ3, ranaZ5, st5f).mul(mZl)).add(ranaB2.mul(mBr)));
    const goly3 = zm(max(max(dol, tyl), step(2.5, uWarstwa).mul(0.55)).mul(mBr).add(max(step(2.5, uWarstwa).mul(0.8), tyl).mul(mZl)).min(1.0).mul(step(0.5, nx)));
    const csz = zm(max(uSiatka2.y, 1.0));
    const lx = zm(abs(fract(vPoz.x.div(csz.mul(0.5)).add(0.5)).sub(0.5)).mul(csz.mul(0.5)));
    const ly = zm(abs(fract(vPoz.y.div(csz).add(0.5)).sub(0.5)).mul(csz));
    const zebra = zm(max(float(1.0).sub(smoothstep(0.35, 0.9, lx)).mul(0.8), float(1.0).sub(smoothstep(0.45, 1.1, ly)))
      .add(szum.mul(0.25)).clamp(0.0, 1.0).mul(Z.zebra).mul(mBr).mul(max(dol, tyl)));
    const swiatlo3 = zm(mBr.mul(Z.swiatloBryl).add(mZl.mul(Z.swiatloZlomu)).mul(step(0.5, nx)));
    // — STYL 4 (runda 4; styl 3 — wartości wyżej bez zmian, wybór `mix` z st4f = 0): rdzeń sterty pod płytami (v_s3dZal = 2) — goły
    //   metal, ciemniejszy (kanał żeber `rdzenCiemny`); światło otoczenia złomu i brył o połowę słabsze
    const st4f = zm(step(3.5, uStyl));
    const rdz = zm(step(1.5, vZal).mul(mZl));
    const swiatlo4 = zm(mBr.mul(Z.swiatlo4Bryl).add(mZl.mul(Z.swiatlo4Zlomu)).mul(step(0.5, nx)));
    const golyW = zm(mix(goly, mix(goly3, max(goly3, rdz), st4f), st3f));
    const swiatloW = zm(mix(swiatlo3, swiatlo4, st4f));
    const zebraW = zm(mix(zebra, max(zebra, rdz.mul(Z.rdzenCiemny)), st4f));
    // (stopnie zniszczenia: odsłonięte wnętrze dokłada światło otoczenia i zdejmuje AO — bez ran człony zerowe)
    // (kratownica i systemy — goły metal, światło otoczenia, bez AO zamkniętego kadłuba; dno — połowa światła)
    // (goły metal tylko kratownica — systemy trzymają swoją barwę: miedź rur, ciemna maszynownia)
    if (zDodatkiem) pZywe2.assign(vec4(max(golyW, odslI.mul(step(uWarstwa, 3.5)).mul(Z.ranyGoly)), swiatloW.mul(st3f).add(odslI.add(odslD.mul(0.5)).mul(Z.ranySwiatlo)),
      max(mBr.add(mZl).mul(0.85).mul(st3f).mul(step(0.5, nx)), odslI.mul(Z.ranyAo)), zebraW.mul(st3f)));
    //   żar (styl 2): brzeg rany i brzeg bryły zaczynają świecić po ~0,03–0,16 s — gdy bryły już ruszyły (odrzut), więc
    //   w pierwszych klatkach nie ma wyciętej „pokrywy” ze świecącym obrysem; pas żaru na kadłubie węższy
    const zar02 = zm(Gz2.mul(smoothstep(0.3, 0.5, Hd.add(szumB.mul(0.08)))).mul(mCialo).mul(Z.zarMoc).mul(step(0.5, nx)));
    const gl2 = zm(gl.mul(smoothstep(0.03, 0.16, uCzas.sub(czasSmierci))));
    const zarZB2 = zm(smoothstep(0.2, 0.8, szum).mul(0.22).mul(mZl)
      .add(smoothstep(0.38, 0.62, Ob.add(szumB.mul(0.1))).mul(smoothstep(0.25, 0.6, Lb)).mul(0.45).mul(mBr)).mul(gl2));
    const zar2 = zm(zar02.mul(reszta).add(zarZB2.mul(tyl.oneMinus())));
    // wybór stylu mieszaniem (bez gałęzi — pochodne wzoru płyty idą po tej funkcji); st2f = 0 daje dokładnie wartości rundy 1
    const odrzucW = zm(mix(odrzuc, odrzuc2, st2f));
    const ranaW = zm(mix(rana, mix(rana2, rana3, st3f), st2f));
    const zarW = zm(mix(zar, zar2, st2f));
    // — NOWY ŻAR (`zarNowy` = 1): .z niesie TEMPERATURĘ (barwę daje `barwaZaru`), nie siłę dawnej pomarańczowej barwy.
    //   Brzeg rany na ciele: średnia temperatura martwych sąsiadów × pas przy brzegu (najgoręcej na samej krawędzi) ×
    //   nierówność (plamy, żyłki, migotanie); przekrój (warstwy 3–5) — słabiej i tylko w plamach. Odłamki (złom, bryły —
    //   krawędź od strony wyrwy) — własna komórka, słabiej i szybciej (`zarZlom`, `zarZlomTempo`). Tył ścian nie świeci.
    const Tsr = zm(Tz.div(max(Hd, 1e-3)));
    const rimN = zm(smoothstep(Z.zarPas, 0.5, Hd.add(szumB.mul(0.1))));
    const wn3 = zm(step(2.5, uWarstwa));
    const wnetrzeN0 = zm(mix(float(1.0), Z.zarWnetrze.mul(smoothstep(0.3, 0.75, zp.y)), wn3));
    // ściany pionowe w pasie (burty kontenerów, pręty kratownicy w przekroju): pas żaru liczony w rzucie z góry obejmował
    // całą wysokość ściany — równe pionowe „szczeble”; tu ściana żarzy się plamami (gruba plama w 3D), nie słupem
    const pion = zm(float(1.0).sub(abs(normalGeometry.z)));
    const wnetrzeN = zm(wnetrzeN0.mul(mix(float(1.0), smoothstep(0.35, 0.7, zp.y).mul(0.75).add(0.1), pion.mul(pion))));
    const zarCialaN = zm(Tsr.mul(rimN).mul(rimN.mul(0.6).add(0.4)).mul(zp.x).mul(wnetrzeN).mul(mCialo).mul(step(0.5, nx)));
    const tOdl = zm(uCzas.sub(czasSmierci).mul(Z.zarZlomTempo).mul(zp.w));
    const Todl = zm(clamp(cieploRany(tOdl, Z).div(max(Z.zarH0, 1e-3)), 0.0, 1.0).mul(Z.zarZlom).mul(zp.x).mul(step(0.5, nx)));
    const pasOdl = zm(smoothstep(0.1, 0.75, zp.y).mul(0.7).mul(mZl)
      .add(smoothstep(0.3, 0.6, Ob.add(szumB.mul(0.1))).mul(mBr)));
    const zarN = zm(clamp(zarCialaN.mul(reszta).add(Todl.mul(pasOdl).mul(tyl.oneMinus())), 0.0, 40.0));
    // stopnie zniszczenia: max() z członami ran (bez ran — zera: wartości dokładnie jak przedtem)
    const zarF = zm(mix(zarW, max(zarN, zarR), Z.zarNowy));
    return vec4(max(odrzucW, odrzucR), max(ranaW, ranaR), zarF, lampa);
  })();
  /**
   * MASKA POMIAROWA (uniform `maska` = 1, hak strony `maska`): kolor klasy zamiast obrazu — bryły (2, 3) fiolet,
   * złom (1) zieleń, NIETKNIĘTY POKŁAD (siatka ciała, warstwa pancerza, normalna w górę, bez osmalenia) błękit, reszta
   * czerń. Pod progiem bloomu (0,5). Wołać w `Fn` (czyta `s3dZywe`).
   */
  const kolorMaski = (uM) => {
    const mBr = step(1.5, vLos);
    const mZl = step(0.5, vLos).mul(step(vLos, 1.5));
    const mPok = step(uTryb, 0.5).mul(step(vLos, 0.5)).mul(step(uWarstwa, 0.5)).mul(step(0.7, normalGeometry.z)).mul(step(pZywe.y, 0.03));
    const kl1 = vec3(0.5, 0.0, 0.5).mul(mBr).add(vec3(0.0, 0.5, 0.0).mul(mZl)).add(vec3(0.0, 0.0, 0.5).mul(mPok));
    // maska 2 (MASKA KOMÓREK): zieleń — geometria ciała nad komórkami ze znacznikiem (wiersz 4 .w bufora złomu,
    // `ZlomOkretu.oznacz`; „powierzchnia przed zderzeniem”), reszta czerń
    const kz = clamp(floor(vKom.add(0.5)), 0.0, KOMOREK_MAX - 1);
    const zn = step(0.5, wierszZlomu(kz, 4).w).mul(step(-0.5, vKom)).mul(step(uTryb, 0.5)).mul(step(vLos, 0.5));
    return mix(kl1, vec3(0.0, 0.5, 0.0).mul(zn), step(1.5, uM));
  };
  return { positionNode, liczFragment, kolorMaski, pozycja: vPoz, normala: vN, zarNowy: Z.zarNowy };
}

/**
 * STYL 4 — GRUBE PŁYTY STERTY: siatka instancji (`obraz/okret.js`, `geometriaPlyty`) — jedna instancja = jedna zgnieciona
 * komórka z listy `s3dPlyty` (numery komórek okrętu od `userData.s3dBaza`, `ZlomOkretu.listaPlyt`). Wzorzec płyty w
 * układzie płyty: position = (a 0…1 wzdłuż, w −½…½ w bok, t 0 wierzch / −1 spód), normal — normalna w tym układzie,
 * aPlyta = (rola 0 wierzch / 1 spód / 2 krawędź cięcia, poszarpanie wzdłuż −1 / 0 / +1, w bok, odcinek 0 / 1 przed i za
 * załamaniem). Rama płyty — `ramaPlyty` (ta sama co pokład komórki w `wezlyZywe`): wierzch płyty `plytaPodklad` pod
 * pokładem z geometrii (pokład leży na płycie, płyta wystaje spod niego krawędzią cięcia), grubość z wiersza 7, wiersz
 * załamania (a = ½) na dwusiecznej. Obrys poszarpany na zewnątrz (hasz komórki i miejsca wierzchołka — ten sam dla
 * wierzchu, spodu i krawędzi). Tryb CIAŁA (s3dTryb 0, kopia ciała `s3dCialo`): płyty złomu (los 1), których podpora
 * jest w tym ciele; tryb BRYŁ (s3dTryb 2, macierz = rama): płyty stosu, który odpadł jako bryła (los 3) — kształt
 * w chwili oderwania i ruch bryły jak w `wezlyZywe`. Poza tym (i poza stylem 4) — wierzchołek w zerze (bez pikseli).
 */
function wezlyPlyty(S, G, lista) {
  const uCialo = uniform(0).onObjectUpdate(({ object }) => (object && Number.isFinite(object.userData.s3dCialo) ? object.userData.s3dCialo : 0));
  const uBaza = uniform(0).onObjectUpdate(({ object }) => (object && Number.isFinite(object.userData.s3dBaza) ? object.userData.s3dBaza : 0));
  const uTryb = uniform(0).onObjectUpdate(({ object }) => (object && Number.isFinite(object.userData.s3dTryb) ? object.userData.s3dTryb : 0));
  const { uSiatka, uSiatka2, uCzas, Z, Zl, Br, uStyl } = G;
  const wiersz = (kom, r) => S.element(int(uBaza.add(kom).mul(WIERSZE).add(r).add(0.5)));
  const wierszZlomu = (kom, r) => Zl.element(int(uBaza.add(kom).mul(WIERSZE_ZLOMU).add(r).add(0.5)));
  const wierszBryly = (b, r) => Br.element(int(b.mul(WIERSZE_BRYLY).add(r).add(0.5)));
  const srodekKomorki = (k) => {
    const ky = floor(k.add(0.5).div(max(uSiatka.w, 1.0)));
    const kx = k.sub(ky.mul(uSiatka.w));
    return vec2(uSiatka.x.add(kx.add(0.5).mul(uSiatka2.y)), uSiatka.y.add(ky.add(0.5).mul(uSiatka2.y)));
  };
  const aPl = attribute('aPlyta', 'vec4');
  const vRola = varyingProperty('float', 'v_plRola');
  const vUV = varyingProperty('vec4', 'v_plUV');          // (s, w [j.], nr komórki, odległość od krawędzi płyty [j.])
  const positionNode = Fn(() => {
    const tp = zm(positionGeometry, 'vec3');
    const nT = zm(normalGeometry, 'vec3');
    const pl = zm(aPl, 'vec4');
    const cs = uSiatka2.y;
    const kom = zm(clamp(lista.element(int(uBaza.add(0.5)).add(int(instanceIndex))), 0.0, KOMOREK_MAX - 1));
    const r0 = zm(wiersz(kom, 0), 'vec4');
    const r1 = zm(wiersz(kom, 1), 'vec4');
    const r3 = zm(wiersz(kom, 3), 'vec4');
    const z0 = zm(wierszZlomu(kom, 0), 'vec4');
    const sp = zm(clamp(z0.x, 0.0, KOMOREK_MAX - 1));
    const rs = zm(wiersz(sp, 0), 'vec4');
    const bi = zm(clamp(r3.z, 0.0, BRYLY_MAX - 1));
    const B0 = zm(wierszBryly(bi, 0), 'vec4'), B1 = zm(wierszBryly(bi, 1), 'vec4');
    const wl = zm(step(0.5, uSiatka.w).mul(step(3.5, uStyl)).mul(float(1.0).sub(step(0.5, abs(r0.x.add(1.0))))));
    const okC = zm(wl.mul(float(1.0).sub(step(0.5, abs(r3.y.sub(1.0))))).mul(step(-0.5, z0.x))
      .mul(float(1.0).sub(step(0.5, abs(rs.x.sub(uCialo))))).mul(step(uTryb, 0.5)));
    const okB = zm(wl.mul(float(1.0).sub(step(0.5, abs(r3.y.sub(3.0))))).mul(step(-0.5, r3.z)).mul(step(0.5, B1.w)).mul(step(1.5, uTryb)));
    const wynik = zm(vec3(0.0), 'vec3');
    const nW = zm(vec3(0.0, 0.0, 1.0), 'vec3');
    const uvW = zm(vec4(0.0), 'vec4');
    If(okC.add(okB).greaterThan(0.5), () => {
      const z1 = zm(wierszZlomu(kom, 1), 'vec4'), z2 = zm(wierszZlomu(kom, 2), 'vec4'), z4 = zm(wierszZlomu(kom, 4), 'vec4');
      const z5 = zm(wierszZlomu(kom, 5), 'vec4'), z6 = zm(wierszZlomu(kom, 6), 'vec4'), z7 = zm(wierszZlomu(kom, 7), 'vec4');
      const z4s = zm(wierszZlomu(sp, 4), 'vec4');
      const B6 = zm(wierszBryly(bi, 6), 'vec4');
      const d = zm(vec2(z0.y, z0.z), 'vec2');
      // bryła ze stosu: przejście i wstawanie zamrożone w chwili oderwania, poprawka wgniecenia martwej podpory
      const tCz = zm(mix(uCzas, B0.w, okB));
      const a = zm(smoothstep(0.0, 1.0, clamp(tCz.sub(r1.x).div(max(Z.plytaWstaje, 1e-3)), 0.0, 1.0)));
      const przes = zm(mix(przejscieWarstwy(z0, z1, z2, uCzas, Z, false), z1.xy, okB), 'vec2');
      const ddl = zm(mix(zanikWarstwy(z0, z1, uCzas, Z, false), z1.z, okB));
      const B = zm(srodekKomorki(z0.x).add(rs.yz).add(B6.xy.mul(okB)).sub(d.mul(z2.z)).add(przes), 'vec2');
      const R = ramaPlyty({ cs, Z, d, off: z2.z, przes, B, zPk: z4.x, wKz: r0.w, a, P5: z5, P6: z6, P7: z7, ddl });
      // wzorzec → układ płyty: a (0…½ odcinek 1, ½…1 odcinek 2) → s, w → w, t → wierzch pod pokładem / spód
      const seg = zm(pl.w);
      const s = zm(mix(tp.x.mul(2.0).mul(R.fa), R.fa.add(tp.x.sub(0.5).mul(2.0).mul(R.L.sub(R.fa))), seg));
      const w = zm(tp.y.mul(R.kW).mul(cs));
      const h1 = zm(hasz12(kom, tp.x.mul(17.0).add(tp.y.mul(29.0)).add(5.0)));
      const h2 = zm(hasz12(kom.add(7.0), tp.x.mul(23.0).add(tp.y.mul(31.0)).add(11.0)));
      const pp = zm(Z.plytaPostrzep.mul(cs).mul(a));
      const s2 = zm(s.add(pl.y.mul(h1).mul(pp)));
      const w2 = zm(w.add(pl.z.mul(h2).mul(pp)));
      const t = zm(Z.plytaPodklad.negate().add(tp.z.mul(R.tk)));
      const zalam = zm(float(1.0).sub(step(1e-3, abs(tp.x.sub(0.5)))));
      const p1 = R.O.add(R.Dir.mul(s2)).add(R.E.mul(w2)).add(R.N.mul(t));
      const p2 = R.O.add(R.Dir.mul(R.fa)).add(R.Dir2.mul(s2.sub(R.fa))).add(R.E.mul(w2)).add(R.N2.mul(t));
      const Nb = zm(R.N.add(R.N2), 'vec3');
      const pc = R.O.add(R.Dir.mul(R.fa)).add(R.E.mul(w2)).add(Nb.div(max(dot(Nb, R.N), 1e-3)).mul(t));
      const pm = zm(mix(mix(p1, p2, seg), pc, zalam), 'vec3');
      const Ds = zm(mix(R.Dir, R.Dir2, seg), 'vec3'), Ns = zm(mix(R.N, R.N2, seg), 'vec3');
      const nm = zm(Ds.mul(nT.x).add(R.E.mul(nT.y)).add(Ns.mul(nT.z)), 'vec3');
      uvW.assign(vec4(s, w, kom, max(min(min(s, R.L.sub(s)), R.kW.mul(cs).mul(0.5).sub(abs(w))), 0.0)));
      wynik.assign(pm);
      nW.assign(nm);
      If(okB.greaterThan(0.5), () => {
        // ruch bryły (wzór gałęzi brył stylu 2 w `wezlyZywe`): poza oderwania, v · t, odrzut, rozchylenie, obrót ω · t
        const r3x = zm(r3.x);
        const kz = zm(r3x.add(step(r3x, 1e-6)));
        const B2 = zm(wierszBryly(bi, 2), 'vec4'), B3 = zm(wierszBryly(bi, 3), 'vec4');
        const B4 = zm(wierszBryly(bi, 4), 'vec4'), B5 = zm(wierszBryly(bi, 5), 'vec4');
        const q = zm(pm.sub(B0.xyz), 'vec3');
        const wq = zm(vec3(B3.x.mul(q.x).sub(B3.y.mul(q.y)), B3.y.mul(q.x).add(B3.x.mul(q.y)), q.z.mul(kz)), 'vec3');
        const wn = zm(vec3(B3.x.mul(nm.x).sub(B3.y.mul(nm.y)), B3.y.mul(nm.x).add(B3.x.mul(nm.y)), nm.z.mul(kz)), 'vec3');
        const tt = zm(max(uCzas.sub(B0.w), 0.0));
        const wlB = zm(length(B2.xyz));
        const osB = zm(B2.xyz.div(max(wlB, 1e-5)), 'vec3');
        const katB = zm(wlB.mul(tt));
        const cB = zm(cos(katB)), sB = zm(sin(katB));
        const piv = zm(vec3(B3.x.mul(B0.x).sub(B3.y.mul(B0.y)).add(B3.z), B3.y.mul(B0.x).add(B3.x.mul(B0.y)).add(B3.w), B0.z.mul(kz)), 'vec3');
        const kk = zm(max(B4.w, 1e-3));
        const ek = zm(exp(kk.mul(tt.add(ODRZUT_TAU)).negate()));
        const droga = zm(ek.oneMinus().div(kk).mul(step(1e-3, B4.w)));
        const thB = zm(length(B5.xyz));
        const osT = zm(B5.xyz.div(max(thB, 1e-5)), 'vec3');
        const katT = zm(thB.mul(ek.oneMinus()));
        const cT = zm(cos(katT)), sT = zm(sin(katT));
        const wqT = zm(wq.mul(cT).add(cross(osT, wq).mul(sT)).add(osT.mul(dot(osT, wq)).mul(cT.oneMinus())), 'vec3');
        const wnT = zm(wn.mul(cT).add(cross(osT, wn).mul(sT)).add(osT.mul(dot(osT, wn)).mul(cT.oneMinus())), 'vec3');
        const wqR = zm(wqT.mul(cB).add(cross(osB, wqT).mul(sB)).add(osB.mul(dot(osB, wqT)).mul(cB.oneMinus())), 'vec3');
        const wnR = zm(wnT.mul(cB).add(cross(osB, wnT).mul(sB)).add(osB.mul(dot(osB, wnT)).mul(cB.oneMinus())), 'vec3');
        wynik.assign(piv.add(B1.xyz.mul(tt)).add(B4.xyz.mul(droga)).add(wqR));
        nW.assign(wnR);
      });
    });
    normalLocal.assign(nW);
    vRola.assign(pl.x);
    vUV.assign(uvW);
    return wynik;
  })();
  return { positionNode, rola: vRola, uv: vUV, uCialo, czasSmierci: (k) => wiersz(k, 1).x, uCzas, Z };
}

/**
 * Materiał GRUBYCH PŁYT sterty (styl 4): wierzch — farba pancerza (barwa i szorstkość klucza z `userData.s3d`, plamy,
 * brud i sadza przy krawędzi cięcia), spód — goły metal z żebrami co ½ boku, krawędź cięcia — ciemniejszy goły metal.
 * Światło otoczenia (emisja = albedo × `swiatlo4Zlomu`), miękki sufit wyjścia jak pancerz, maska pomiarowa: 1 — zieleń
 * złomu, 2 — czerń. Jeden graf (siatki płyt obu okrętów i wszystkich kopii — jeden materiał).
 */
/**
 * STYL 5 — ARKUSZE STERTY: siatka instancji (`obraz/okret.js`, `wzorArkusza`) — jedna instancja = jeden arkusz (lider
 * z listy `s3dPlyty`, `ZlomOkretu.listaPlyt`). Wzorzec: trzy odcinki osi (0 — od zawiasu do fa, 1 — fa…fb, 2 — fb…L),
 * position = (a 0…1 w odcinku, w −½…½, t 0 wierzch / −1 spód), aPlyta = (rola, poszarpanie wzdłuż, w bok, odcinek).
 * Rama — `ramaKomorki5` lidera (ta sama co pokład komórek w `wezlyZywe`): wierzch `plytaPodklad` pod pokładem, grubość
 * z wiersza 7, wiersze załamań na dwusiecznej normalnych, obrys poszarpany na zewnątrz (`arkuszPostrzep`), odlot
 * nadmiaru. Tryb CIAŁA — arkusze złomu (los 1) z podporą w tym ciele, tryb BRYŁ — arkusze stosu, który odpadł (los 3).
 */
function wezlyArkuszy(S, G, lista) {
  const uCialo = uniform(0).onObjectUpdate(({ object }) => (object && Number.isFinite(object.userData.s3dCialo) ? object.userData.s3dCialo : 0));
  const uBaza = uniform(0).onObjectUpdate(({ object }) => (object && Number.isFinite(object.userData.s3dBaza) ? object.userData.s3dBaza : 0));
  const uTryb = uniform(0).onObjectUpdate(({ object }) => (object && Number.isFinite(object.userData.s3dTryb) ? object.userData.s3dTryb : 0));
  const { uSiatka, uSiatka2, uCzas, Z, Zl, Br, uStyl } = G;
  const wiersz = (kom, r) => S.element(int(uBaza.add(kom).mul(WIERSZE).add(r).add(0.5)));
  const wierszZlomu = (kom, r) => Zl.element(int(uBaza.add(kom).mul(WIERSZE_ZLOMU).add(r).add(0.5)));
  const wierszBryly = (b, r) => Br.element(int(b.mul(WIERSZE_BRYLY).add(r).add(0.5)));
  const srodekKomorki = (k) => {
    const ky = floor(k.add(0.5).div(max(uSiatka.w, 1.0)));
    const kx = k.sub(ky.mul(uSiatka.w));
    return vec2(uSiatka.x.add(kx.add(0.5).mul(uSiatka2.y)), uSiatka.y.add(ky.add(0.5).mul(uSiatka2.y)));
  };
  const H5 = { wiersz, wierszZlomu, srodekKomorki, uSiatka2, uCzas, Z };
  const aPl = attribute('aPlyta', 'vec4');
  const vRola = varyingProperty('float', 'v_plRola');
  const vUV = varyingProperty('vec4', 'v_plUV');
  const positionNode = Fn(() => {
    const tp = zm(positionGeometry, 'vec3');
    const nT = zm(normalGeometry, 'vec3');
    const pl = zm(aPl, 'vec4');
    const cs = uSiatka2.y;
    const kom = zm(clamp(lista.element(int(uBaza.add(0.5)).add(int(instanceIndex))), 0.0, KOMOREK_MAX - 1));
    const r0 = zm(wiersz(kom, 0), 'vec4');
    const r3 = zm(wiersz(kom, 3), 'vec4');
    const z0 = zm(wierszZlomu(kom, 0), 'vec4');
    const sp = zm(clamp(z0.x, 0.0, KOMOREK_MAX - 1));
    const rs = zm(wiersz(sp, 0), 'vec4');
    const bi = zm(clamp(r3.z, 0.0, BRYLY_MAX - 1));
    const B0 = zm(wierszBryly(bi, 0), 'vec4'), B1 = zm(wierszBryly(bi, 1), 'vec4');
    const wl = zm(step(0.5, uSiatka.w).mul(step(4.5, uStyl)).mul(float(1.0).sub(step(0.5, abs(r0.x.add(1.0))))));
    const okC = zm(wl.mul(float(1.0).sub(step(0.5, abs(r3.y.sub(1.0))))).mul(step(-0.5, z0.x))
      .mul(float(1.0).sub(step(0.5, abs(rs.x.sub(uCialo))))).mul(step(uTryb, 0.5)));
    const okB = zm(wl.mul(float(1.0).sub(step(0.5, abs(r3.y.sub(3.0))))).mul(step(-0.5, r3.z)).mul(step(0.5, B1.w)).mul(step(1.5, uTryb)));
    const wynik = zm(vec3(0.0), 'vec3');
    const nW = zm(vec3(0.0, 0.0, 1.0), 'vec3');
    const uvW = zm(vec4(0.0), 'vec4');
    If(okC.add(okB).greaterThan(0.5), () => {
      const z1 = zm(wierszZlomu(kom, 1), 'vec4'), z2 = zm(wierszZlomu(kom, 2), 'vec4');
      const B6 = zm(wierszBryly(bi, 6), 'vec4');
      const F = ramaKomorki5(H5, kom, z0, z1, z2, rs, B6.xy.mul(okB), zm(mix(uCzas, B0.w, okB)), okB);
      const R = F.R, R8 = F.R8;
      // wzorzec → układ arkusza: odcinek i a w nim → s; w → bok (środek prostokąta + w × szerokość); t → wierzch / spód
      const seg = zm(pl.w);
      const g1 = zm(step(0.5, seg)), g2 = zm(step(1.5, seg));
      const s = zm(mix(mix(tp.x.mul(R.fa), R.fa.add(tp.x.mul(R.fb.sub(R.fa))), g1), R.fb.add(tp.x.mul(R.L.sub(R.fb))), g2));
      const szer = zm(max(R8.w.sub(R8.z), 1.0).mul(R.sk));
      const w = zm(R.sig.mul(R.wC).add(tp.y.mul(szer)));
      const h1 = zm(hasz12(kom, tp.x.mul(17.0).add(tp.y.mul(29.0)).add(seg.mul(41.0)).add(5.0)));
      const h2 = zm(hasz12(kom.add(7.0), tp.x.mul(23.0).add(tp.y.mul(31.0)).add(seg.mul(43.0)).add(11.0)));
      const pp = zm(Z.arkuszPostrzep.mul(cs).mul(F.a));
      const s2 = zm(s.add(pl.y.mul(h1.mul(h1)).mul(pp).mul(1.6)));
      const w2 = zm(w.add(pl.z.mul(h2.mul(h2)).mul(pp).mul(1.6)));
      const t = zm(Z.plytaPodklad.negate().add(tp.z.mul(R.tk)));
      const P = punktArkusza(R, s2, w2, t);
      // wiersze załamań: normalna — dwusieczna normalnych sąsiednich odcinków (skręcone o to samo β)
      const z1v = zm(step(0.999, tp.x).mul(float(1.0).sub(g1)).add(step(tp.x, 1e-3).mul(g1).mul(float(1.0).sub(g2))));
      const z2v = zm(step(0.999, tp.x).mul(g1).mul(float(1.0).sub(g2)).add(step(tp.x, 1e-3).mul(g2)));
      const Nb1 = zm(R.N.add(R.N2).mul(P.cb).sub(R.E.mul(P.sb).mul(2.0)), 'vec3');
      const Nb2 = zm(R.N2.add(R.N3).mul(P.cb).sub(R.E.mul(P.sb).mul(2.0)), 'vec3');
      const Nb = zm(mix(mix(P.Nt, Nb1.div(max(dot(Nb1, P.Nt), 1e-3)), z1v), Nb2.div(max(dot(Nb2, P.Nt), 1e-3)), z2v), 'vec3');
      const pm0 = zm(P.pos.add(Nb.sub(P.Nt).mul(t)), 'vec3');
      const nm0 = zm(P.Ds.mul(nT.x).add(P.Et.mul(nT.y)).add(P.Nt.mul(nT.z)), 'vec3');
      const Lt = lotArkusza(pm0, nm0, R.O, F.V, F.W, F.tCz);
      const pm = zm(Lt.pos, 'vec3'), nm = zm(Lt.nor, 'vec3');
      uvW.assign(vec4(s, w, kom, max(min(min(s, R.L.sub(s)), szer.mul(0.5).sub(abs(tp.y.mul(szer)))), 0.0)));
      wynik.assign(pm);
      nW.assign(nm);
      If(okB.greaterThan(0.5), () => {
        // ruch bryły (wzór gałęzi brył stylu 2 w `wezlyZywe`): poza oderwania, v · t, odrzut, rozchylenie, obrót ω · t
        const r3x = zm(r3.x);
        const kz = zm(r3x.add(step(r3x, 1e-6)));
        const B2 = zm(wierszBryly(bi, 2), 'vec4'), B3 = zm(wierszBryly(bi, 3), 'vec4');
        const B4 = zm(wierszBryly(bi, 4), 'vec4'), B5 = zm(wierszBryly(bi, 5), 'vec4');
        const q = zm(pm.sub(B0.xyz), 'vec3');
        const wq = zm(vec3(B3.x.mul(q.x).sub(B3.y.mul(q.y)), B3.y.mul(q.x).add(B3.x.mul(q.y)), q.z.mul(kz)), 'vec3');
        const wn = zm(vec3(B3.x.mul(nm.x).sub(B3.y.mul(nm.y)), B3.y.mul(nm.x).add(B3.x.mul(nm.y)), nm.z.mul(kz)), 'vec3');
        const tt = zm(max(uCzas.sub(B0.w), 0.0));
        const wlB = zm(length(B2.xyz));
        const osB = zm(B2.xyz.div(max(wlB, 1e-5)), 'vec3');
        const katB = zm(wlB.mul(tt));
        const cB = zm(cos(katB)), sB = zm(sin(katB));
        const piv = zm(vec3(B3.x.mul(B0.x).sub(B3.y.mul(B0.y)).add(B3.z), B3.y.mul(B0.x).add(B3.x.mul(B0.y)).add(B3.w), B0.z.mul(kz)), 'vec3');
        const kk = zm(max(B4.w, 1e-3));
        const ek = zm(exp(kk.mul(tt.add(ODRZUT_TAU)).negate()));
        const droga = zm(ek.oneMinus().div(kk).mul(step(1e-3, B4.w)));
        const thB = zm(length(B5.xyz));
        const osT = zm(B5.xyz.div(max(thB, 1e-5)), 'vec3');
        const katT = zm(thB.mul(ek.oneMinus()));
        const cT = zm(cos(katT)), sT = zm(sin(katT));
        const wqT = zm(wq.mul(cT).add(cross(osT, wq).mul(sT)).add(osT.mul(dot(osT, wq)).mul(cT.oneMinus())), 'vec3');
        const wnT = zm(wn.mul(cT).add(cross(osT, wn).mul(sT)).add(osT.mul(dot(osT, wn)).mul(cT.oneMinus())), 'vec3');
        const wqR = zm(wqT.mul(cB).add(cross(osB, wqT).mul(sB)).add(osB.mul(dot(osB, wqT)).mul(cB.oneMinus())), 'vec3');
        const wnR = zm(wnT.mul(cB).add(cross(osB, wnT).mul(sB)).add(osB.mul(dot(osB, wnT)).mul(cB.oneMinus())), 'vec3');
        wynik.assign(piv.add(B1.xyz.mul(tt)).add(B4.xyz.mul(droga)).add(wqR));
        nW.assign(wnR);
      });
    });
    normalLocal.assign(nW);
    vRola.assign(pl.x);
    vUV.assign(uvW);
    return wynik;
  })();
  return { positionNode, rola: vRola, uv: vUV, uCialo, czasSmierci: (k) => wiersz(k, 1).x, uCzas, Z };
}

function materialPlyty(U, P, Zn, uMaska, uSiatka2, arkusz = false) {
  const W = uniformyObiektu();
  const pAlbP = property('vec3', 's3dAlbPl');
  const pSzP = property('float', 's3dSzorPl');
  const pMetP = property('float', 's3dMetPl');
  const pZarP = property('float', 's3dZarPl');
  const barwa = Fn(() => {
    const r = zm(P.rola);
    const wierzch = zm(step(r, 0.5)), spod = zm(step(0.5, r).mul(step(r, 1.5))), kraw = zm(step(1.5, r));
    const uv = zm(P.uv, 'vec4');
    const ziarno = zm(uv.z.mul(0.37));
    const plama = zm(szum3(vec3(uv.x.mul(0.07), uv.y.mul(0.07), ziarno)));
    const drob = zm(szum3(vec3(uv.x.mul(0.45), uv.y.mul(0.45), ziarno.add(5.0))));
    const brzeg = zm(float(1.0).sub(smoothstep(0.3, 2.4, uv.w)));
    const farba = zm(W.barwa.mul(float(1.0).add(plama.mul(0.06)).add(drob.mul(0.03))), 'vec3');
    const farbaB = zm(mix(farba, U.brud, smoothstep(0.15, 0.6, plama).mul(0.22).add(brzeg.mul(0.3)).mul(U.zuzycie).mul(0.7)), 'vec3');
    const cs = zm(max(uSiatka2.y, 1.0));
    const lx = zm(abs(fract(uv.x.div(cs.mul(0.5)).add(0.5)).sub(0.5)).mul(cs.mul(0.5)));
    const ly = zm(abs(fract(uv.y.div(cs).add(0.5)).sub(0.5)).mul(cs));
    const zeb = zm(max(float(1.0).sub(smoothstep(0.35, 0.9, lx)).mul(0.8), float(1.0).sub(smoothstep(0.45, 1.1, ly))).add(drob.mul(0.25)).clamp(0.0, 1.0));
    const goly = zm(vec3(uGoly, uGoly, uGoly.mul(1.04)), 'vec3');
    const alb = zm(farbaB.mul(wierzch).add(goly.mul(float(1.0).sub(zeb.mul(Zn.zebra).mul(0.6))).mul(1.25).mul(spod))
      .add(goly.mul(drob.mul(0.1).add(arkusz ? Zn.arkuszKraw : 0.8)).mul(kraw)), 'vec3');
    // (arkusz, styl 5: krawędź cięcia — jasny goły metal bez sadzy, przy brzegu wierzchu mniej sadzy)
    const osm = arkusz ? zm(brzeg.mul(0.12).mul(wierzch).mul(Zn.osmalenie).add(smoothstep(-0.5, 0.7, plama).mul(0.55).add(0.45).mul(Zn.arkuszSadza).mul(kraw.oneMinus()))) : zm(brzeg.mul(0.2).mul(wierzch).add(kraw.mul(0.15)).mul(Zn.osmalenie));
    const wynik = zm(mix(alb, alb.mul(0.09).add(vec3(0.012, 0.010, 0.009)), osm), 'vec3');
    pAlbP.assign(wynik);
    pSzP.assign(clamp(mix(W.par.x.add(plama.mul(0.05)), float(0.6).add(drob.mul(0.08)), spod.add(kraw)), 0.25, 1.0));
    pMetP.assign(mix(W.par.y, float(0.55), spod.add(kraw)));
    // NOWY ŻAR (`zarNowy`): rozdarta krawędź cięcia płyty / arkusza (i wąski pas wierzchu przy niej) żarzy się po
    // zgniocie komórki — słabiej i szybciej niż brzeg rany (`zarZlom`, `zarZlomTempo`), w plamach (szum z układu płyty)
    const zn = zm(nierownoscZaru(vec3(uv.x, uv.y, ziarno.mul(8.0)), P.uCzas, Zn), 'vec4');
    const tK = zm(P.uCzas.sub(P.czasSmierci(uv.z)).mul(Zn.zarZlomTempo).mul(zn.w));
    const pasK = zm(kraw.add(wierzch.mul(float(1.0).sub(smoothstep(0.2, 1.6, uv.w))).mul(0.6)).mul(smoothstep(0.1, 0.7, zn.y).mul(0.6).add(0.4)));
    pZarP.assign(clamp(cieploRany(tK, Zn).div(max(Zn.zarH0, 1e-3)), 0.0, 1.0).mul(Zn.zarZlom).mul(zn.x).mul(pasK).mul(Zn.zarNowy));
    return vec4(clamp(wynik, vec3(0.0), vec3(ALBEDO_MAX)), 1.0);
  })();
  const m = new THREE.MeshStandardNodeMaterial();
  m.name = arkusz ? 'statki3d/arkusz' : 'statki3d/plyta';
  m.colorNode = barwa;
  m.roughnessNode = pSzP;
  m.metalnessNode = pMetP;
  m.emissiveNode = pAlbP.mul(Zn.swiatlo4Zlomu).add(barwaZaru(pZarP).mul(Zn.zarNowy));
  m.positionNode = P.positionNode;
  const wyjscie = sufitWyjscia(U.kolanoPancerza, U.sufit, pZarP.mul(100.0));
  m.outputNode = Fn(() => mix(wyjscie, vec4(vec3(0.0, 0.5, 0.0).mul(step(uMaska, 1.5)), 1.0), min(uMaska, 1.0)))();
  return m;
}

/**
 * BRYŁA 3D (pionowy okręt, `fizyka/bryla.js`): bufor stanu komórek KRATOWNICY 3D (komórka k = ix + iy·nx + iz·nx·ny
 * w układzie MODELU), cztery wiersze vec4 na komórkę (`obraz/bryla.js`, `zapiszKomorki3`):
 *   0: (kod, dx, dy, dz)       kod jak StanBryly.cialo; wgniecenie węzła w osiach modelu (martwa — sprzed śmierci)
 *   1: (t, vx, vy, vz)         czas śmierci [s], prędkość kawałków w świecie dema
 *   2: (qx, qy, qz, qw)        obrót właściciela w chwili śmierci (model → świat)
 *   3: (tx, ty, tz, 0)         przesunięcie właściciela w chwili śmierci
 * i tabela kotwic (`indeksNajblizszych3` — najbliższa komórka szablonu dla punktów poza kratownicą).
 */
export const KOMOREK3_MAX = 16384;
export const NAJ3_MAX = 65536;

/**
 * Węzły żywych zniszczeń BRYŁY 3D jednego materiału — ten sam podział ról co `wezlyZywe` (wersja płaska), w trzech osiach:
 *  - wierzchołek należy do komórki KAWAŁKA (kotwica środka `aKawalek` w kratownicy 3D — kawałek zwija się albo leci w całości);
 *    tryb CIAŁA: widoczny, gdy ta komórka należy do ciała siatki; przesunięcie = interpolacja TRÓJLINIOWA wgnieceń ośmiu
 *    komórek wokół punktu spoczynkowego (wagi tylko komórek tego ciała), normalna = kofaktor jakobianu 3 × 3 × normalna;
 *    przy dziurze płyta odgina się wzdłuż własnej normalnej (zawias, h = bliskość martwych komórek);
 *  - tryb ODŁAMKÓW: kawałek komórki martwej od < życia startuje z pozy właściciela w chwili śmierci (kwaternion + przesunięcie
 *    z wierszy 2–3), leci z pędem śmierci, koziołkuje i gaśnie (jak wersja płaska);
 *  - fragment: brzeg dziury poszarpany (pole „obce” z ośmiu komórek + szum), osmalony i krótko żarzący się — z położenia
 *    spoczynkowego piksela; poza kratownicą — kotwica piksela.
 * Uniformy: u3a (X0, Y0, Z0, 1 / cs), u3b (nx, ny, nz, cs; nx = 0 — wyłączone), u3n (zapas x, y, z, ex), u3m (ey, ez, E, —);
 * tabela kotwic: [0, E) — najbliższa komórka szablonu punktu (kratownica z zapasem), [E, E + nx·ny·ez) — KOLUMNY: komórka
 * płaskiego przypięcia wierzchołka (aKomorka) × wysokość → najbliższa komórka szablonu w tej kolumnie (`indeksNajblizszych3`).
 */
function wezlyZywe3D(S, naj, G, giecie, zNormalna) {
  const uCialo = uniform(0).onObjectUpdate(({ object }) => (object && Number.isFinite(object.userData.s3dCialo) ? object.userData.s3dCialo : 0));
  const uTryb = uniform(0).onObjectUpdate(({ object }) => (object && Number.isFinite(object.userData.s3dTryb) ? object.userData.s3dTryb : 0));
  const { u3a, u3b, u3n, u3m, uCzas, Z } = G;
  const wiersz = (kom, r) => S.element(int(kom.mul(WIERSZE).add(r).add(0.5)));
  const nx = u3b.x, ny = u3b.y, nz = u3b.z, inv = u3a.w;
  const indeks = (cx, cy, cz) => clamp(cx, 0.0, max(nx.sub(1.0), 0.0))
    .add(clamp(cy, 0.0, max(ny.sub(1.0), 0.0)).mul(nx))
    .add(clamp(cz, 0.0, max(nz.sub(1.0), 0.0)).mul(nx).mul(ny));
  const wewnatrz = (cx, cy, cz) => step(-0.5, cx).mul(step(cx, nx.sub(0.5))).mul(step(-0.5, cy)).mul(step(cy, ny.sub(0.5)))
    .mul(step(-0.5, cz)).mul(step(cz, nz.sub(0.5)));
  // kotwica punktu modelu: komórka szablonu pod nim, poza szablonem najbliższa (−1 — brak)
  const kotwica = (p) => {
    const jx = clamp(floor(p.x.sub(u3a.x).mul(inv)).add(u3n.x), 0.0, max(u3n.w.sub(1.0), 0.0));
    const jy = clamp(floor(p.y.sub(u3a.y).mul(inv)).add(u3n.y), 0.0, max(u3m.x.sub(1.0), 0.0));
    const jz = clamp(floor(p.z.sub(u3a.z).mul(inv)).add(u3n.z), 0.0, max(u3m.y.sub(1.0), 0.0));
    return naj.element(int(clamp(jx.add(jy.mul(u3n.w)).add(jz.mul(u3n.w).mul(u3m.x)), 0.0, NAJ3_MAX - 1).add(0.5)));
  };
  // kotwica wierzchołka: kolumna z płaskiego przypięcia (aKomorka ≥ 0), wysokość z środka kawałka; bez przypięcia — punkt
  const kotwicaKolumny = (aK, pz) => {
    const jz = clamp(floor(pz.sub(u3a.z).mul(inv)).add(u3n.z), 0.0, max(u3m.y.sub(1.0), 0.0));
    const i = u3m.z.add(clamp(aK, 0.0, max(nx.mul(ny).sub(1.0), 0.0))).add(jz.mul(nx).mul(ny));
    return naj.element(int(clamp(i, 0.0, NAJ3_MAX - 1).add(0.5)));
  };
  const kotwicaWierzcholka = (aK, p) => mix(kotwica(p), kotwicaKolumny(aK, p.z), step(-0.5, aK));
  // obrót wektora kwaternionem: v + 2 q × (q × v + w v)
  const rotq = (q, v) => v.add(cross(q.xyz, cross(q.xyz, v).add(v.mul(q.w))).mul(2.0));
  const vN = zNormalna ? varyingProperty('vec3', 'v_s3dNormalna') : null;

  const positionNode = Fn(() => {
    const p = zm(positionGeometry, 'vec3');
    const n = zm(normalGeometry, 'vec3');
    const kaw = zm(attribute('aKawalek', 'vec4'), 'vec4');
    const wl = zm(step(0.5, nx));
    const aK = zm(attribute('aKomorka', 'float'));
    const kom0 = zm(kotwicaWierzcholka(aK, kaw.xyz));
    const jest = zm(step(-0.5, kom0).mul(wl));
    const kom = zm(clamp(kom0, 0.0, KOMOREK3_MAX - 1));
    const r0 = zm(wiersz(kom, 0), 'vec4');
    const tegoCiala = zm(float(1.0).sub(step(0.5, abs(r0.x.sub(uCialo)))));
    const okretu = zm(float(1.0).sub(step(0.5, uCialo)));
    const widac = zm(mix(okretu, tegoCiala, jest));
    // — pole wgnieceń (trójliniowo ze środków ośmiu komórek) i bliskość dziury
    const fx = zm(p.x.sub(u3a.x).mul(inv).sub(0.5)), fy = zm(p.y.sub(u3a.y).mul(inv).sub(0.5)), fz = zm(p.z.sub(u3a.z).mul(inv).sub(0.5));
    const bx = zm(floor(fx)), by = zm(floor(fy)), bz = zm(floor(fz));
    const tx = zm(fx.sub(bx)), ty = zm(fy.sub(by)), tz = zm(fz.sub(bz));
    const W = zm(0.0), Wx = zm(0.0), Wy = zm(0.0), Wz = zm(0.0), H = zm(0.0);
    const D = zm(vec3(0.0), 'vec3'), DX = zm(vec3(0.0), 'vec3'), DY = zm(vec3(0.0), 'vec3'), DZ = zm(vec3(0.0), 'vec3');
    for (let k = 0; k < 2; k++) for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
      const cx = bx.add(i), cy = by.add(j), cz = bz.add(k);
      const wewn = zm(wewnatrz(cx, cy, cz).mul(wl));
      const c = zm(indeks(cx, cy, cz));
      const q = zm(wiersz(c, 0), 'vec4');
      const wxv = i ? tx : tx.oneMinus(), wyv = j ? ty : ty.oneMinus(), wzv = k ? tz : tz.oneMinus();
      const w = zm(wxv.mul(wyv).mul(wzv));
      const dwx = zm(wyv.mul(wzv).mul(i ? 1.0 : -1.0)), dwy = zm(wxv.mul(wzv).mul(j ? 1.0 : -1.0)), dwz = zm(wxv.mul(wyv).mul(k ? 1.0 : -1.0));
      const same = zm(wewn.mul(float(1.0).sub(step(0.5, abs(q.x.sub(uCialo))))));
      const dead = zm(wewn.mul(float(1.0).sub(step(0.5, abs(q.x.add(1.0))))).mul(hasz12(c, float(3.0)).mul(0.7).add(0.65)));
      W.addAssign(w.mul(same)); Wx.addAssign(dwx.mul(same)); Wy.addAssign(dwy.mul(same)); Wz.addAssign(dwz.mul(same));
      D.addAssign(q.yzw.mul(w.mul(same))); DX.addAssign(q.yzw.mul(dwx.mul(same)));
      DY.addAssign(q.yzw.mul(dwy.mul(same))); DZ.addAssign(q.yzw.mul(dwz.mul(same)));
      H.addAssign(w.mul(dead));
    }
    const ma = zm(step(1e-4, W).mul(jest));
    const Wb = zm(max(W, 1e-4));
    const disp = zm(D.div(Wb).mul(ma).add(r0.yzw.mul(jest.sub(ma))), 'vec3');
    const dDx = zm(DX.sub(disp.mul(Wx)).div(Wb).mul(ma.mul(inv)), 'vec3');
    const dDy = zm(DY.sub(disp.mul(Wy)).div(Wb).mul(ma.mul(inv)), 'vec3');
    const dDz = zm(DZ.sub(disp.mul(Wz)).div(Wb).mul(ma.mul(inv)), 'vec3');
    // zawias brzegu dziury: płyta odgina się wzdłuż własnej normalnej (h ograniczone; bez wkładu do normalnej — mały)
    const A = zm(Z.zawias.mul(u3b.w).mul(giecie).mul(jest).mul(0.6));
    const h = zm(min(H, 1.2));
    disp.addAssign(n.mul(A.mul(h).mul(h.add(0.35)).div(1.35)));
    // normalna: kofaktor jakobianu J = I + ∂d/∂p (kolumny j1, j2, j3): n' = (j2 × j3) nx + (j3 × j1) ny + (j1 × j2) nz
    const j1 = zm(vec3(dDx.x.add(1.0), dDx.y, dDx.z), 'vec3');
    const j2 = zm(vec3(dDy.x, dDy.y.add(1.0), dDy.z), 'vec3');
    const j3 = zm(vec3(dDz.x, dDz.y, dDz.z.add(1.0)), 'vec3');
    const nCialo = zm(cross(j2, j3).mul(n.x).add(cross(j3, j1).mul(n.y)).add(cross(j1, j2).mul(n.z)), 'vec3');
    const wynik = zm(p.add(disp).mul(widac), 'vec3');
    const nWynik = zm(nCialo, 'vec3');

    // — ODŁAMKI: kawałek martwej komórki leci z pędem śmierci z pozy 3D właściciela, koziołkuje i gaśnie
    If(uTryb.greaterThan(0.5), () => {
      const r1 = zm(wiersz(kom, 1), 'vec4');
      const r2 = zm(wiersz(kom, 2), 'vec4');
      const r3 = zm(wiersz(kom, 3), 'vec4');
      const piv = zm(kaw.xyz, 'vec3');
      const martwa = zm(float(1.0).sub(step(0.5, abs(r0.x.add(1.0)))));
      const t = zm(uCzas.sub(r1.x));
      const hp = zm(vec3(
        hasz12(floor(piv.x.mul(13.0)), floor(piv.y.mul(7.0)).add(piv.z.mul(3.0).floor())),
        hasz12(floor(piv.y.mul(11.0)).add(5.0), floor(piv.z.mul(17.0)).add(floor(piv.x.mul(3.0)))),
        hasz12(floor(piv.z.mul(19.0)).add(floor(piv.x.mul(5.0))), floor(piv.y.mul(23.0)).add(9.0))
      ), 'vec3');
      const zycie = zm(mix(Z.zycieMin, Z.zycieMax, hp.x));
      const pokaz = zm(jest.mul(martwa).mul(step(-1e-3, t)).mul(step(t, zycie)));
      const tt = zm(clamp(t, 0.0, zycie));
      const sTor = zm(float(1.0).sub(exp(tt.mul(Z.opor).negate())).div(max(Z.opor, 1e-3)).mul(tt.div(tt.add(0.06))));
      const v = zm(r1.yzw.mul(hp.y.mul(0.6).add(0.7)).add(hp.zxy.sub(0.5).mul(vec3(Z.rozrzut, Z.rozrzut, Z.rozrzut.mul(0.8)))), 'vec3');
      const os0 = zm(hp.yzx.sub(0.5).add(vec3(0.0, 0.0, 0.07)), 'vec3');
      const os = zm(os0.div(max(length(os0), 1e-3)), 'vec3');
      const kat = zm(tt.mul(Z.obrot).mul(hp.z.mul(0.7).add(0.5)).div(max(kaw.w.mul(0.5), 1.0)));
      const ck = zm(cos(kat)), sk = zm(sin(kat));
      const skala = zm(float(1.0).sub(smoothstep(zycie.mul(0.55), zycie, tt)));
      const q = zm(p.sub(piv).mul(skala), 'vec3');
      const qR = zm(q.mul(ck).add(cross(os, q).mul(sk)).add(os.mul(dot(os, q)).mul(ck.oneMinus())), 'vec3');
      const nR = zm(n.mul(ck).add(cross(os, n).mul(sk)).add(os.mul(dot(os, n)).mul(ck.oneMinus())), 'vec3');
      // kwaternion pozy śmierci: zero (komórka bez zapisu) → jednostkowy
      const qs = zm(r2.add(vec4(0.0, 0.0, 0.0, step(dot(r2, r2), 1e-8))), 'vec4');
      const pw = zm(rotq(qs, piv.add(r0.yzw)).add(r3.xyz), 'vec3');
      wynik.assign(pw.add(v.mul(sTor)).add(rotq(qs, qR)).mul(pokaz));
      nWynik.assign(rotq(qs, nR));
    });
    normalLocal.assign(nWynik);
    if (vN) vN.assign(nWynik);
    return wynik;
  })();

  // — FRAGMENT: brzeg dziury z położenia spoczynkowego
  const vPoz = varying(positionGeometry, 'v_s3dPozycja');
  const vKaw = varying(attribute('aKawalek', 'vec4').xyz, 'v_s3dKawalek');
  const vKom = varying(attribute('aKomorka', 'float'), 'v_s3dKomorka');
  const liczFragment = (zDodatkiem = false) => Fn(() => {
    const P = zm(vPoz, 'vec3');
    const fx = zm(P.x.sub(u3a.x).mul(inv)), fy = zm(P.y.sub(u3a.y).mul(inv)), fz = zm(P.z.sub(u3a.z).mul(inv));
    const wl = zm(step(0.5, nx).mul(uTryb.oneMinus()));
    // kotwica piksela (poza szablonem: najbliższa komórka szablonu) i czy leży na szablonie
    const kotw = zm(kotwica(P));
    const kodPod = zm(wiersz(clamp(kotw, 0.0, KOMOREK3_MAX - 1), 0).x);
    const swojePod = zm(float(1.0).sub(step(0.5, abs(kodPod.sub(uCialo)))));
    const stara = zm(float(1.0).sub(swojePod).mul(step(-0.5, kotw)));
    const ux = floor(fx), uy = floor(fy), uz = floor(fz);
    const kodU = zm(wiersz(indeks(ux, uy, uz), 0).x);
    const naSzablonie = zm(wewnatrz(ux, uy, uz).mul(float(1.0).sub(step(0.5, abs(kodU.add(2.0))))));
    // pole „obce” (martwe i cudze), martwe i świeże — trójliniowo ze środków komórek
    const gx = zm(fx.sub(0.5)), gy = zm(fy.sub(0.5)), gz = zm(fz.sub(0.5));
    const bx = zm(floor(gx)), by = zm(floor(gy)), bz = zm(floor(gz));
    const tx = zm(gx.sub(bx)), ty = zm(gy.sub(by)), tz = zm(gz.sub(bz));
    const O = zm(0.0), Hd = zm(0.0), Gz = zm(0.0);
    for (let k = 0; k < 2; k++) for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
      const cx = bx.add(i), cy = by.add(j), cz = bz.add(k);
      const c = zm(indeks(cx, cy, cz));
      const q0 = zm(wiersz(c, 0).x), q1 = zm(wiersz(c, 1).x);
      const w = zm((i ? tx : tx.oneMinus()).mul(j ? ty : ty.oneMinus()).mul(k ? tz : tz.oneMinus()).mul(wewnatrz(cx, cy, cz)));
      const swoja = float(1.0).sub(step(0.5, abs(q0.sub(uCialo))));
      const poza = float(1.0).sub(step(0.5, abs(q0.add(2.0))));
      const martwa = zm(float(1.0).sub(step(0.5, abs(q0.add(1.0)))));
      O.addAssign(w.mul(swoja.oneMinus()).mul(poza.oneMinus()));
      Hd.addAssign(w.mul(martwa));
      Gz.addAssign(w.mul(martwa).mul(exp(max(uCzas.sub(q1), 0.0).mul(Z.zarTempo).negate())));
    }
    const szum = zm(szum3(P.mul(0.21)).mul(0.65).add(szum3(P.mul(0.73).add(vec3(5.3, 1.7, 9.1))).mul(0.35)));
    const postrzep = zm(step(0.5, O.add(szum.mul(Z.postrzep))));
    const odrzuc = zm(wl.mul(mix(stara, postrzep, naSzablonie)));
    const blisko = zm(smoothstep(0.06, 0.5, Hd.add(szum.mul(0.14))).mul(step(0.5, nx)));
    const rana = zm(blisko.mul(Z.osmalenie).mul(uTryb.mul(-0.65).add(1.0)));
    const zarCiala = Gz.mul(smoothstep(0.22, 0.5, Hd.add(szum.mul(0.1))));
    const zar = zm(zarCiala.mul(uTryb.oneMinus()).mul(Z.zarMoc).mul(step(0.5, nx)));
    // lampy i okna na kawałkach gasną zaraz po rozerwaniu (czas śmierci komórki kawałka)
    const kp = zm(kotwicaWierzcholka(floor(vKom.add(0.5)), vKaw));
    const czasSmierci = zm(wiersz(clamp(kp, 0.0, KOMOREK3_MAX - 1), 1).x);
    const lampa = zm(float(1.0).sub(uTryb.mul(step(0.5, nx)).mul(smoothstep(0.04, 0.3, uCzas.sub(czasSmierci)))));
    if (zDodatkiem) pZywe2.assign(vec4(0.0));          // bryła 3D bez złomu i brył stylu 2: bez gołego metalu
    return vec4(odrzuc, rana, zar, lampa);
  })();
  return { positionNode, liczFragment, kolorMaski: () => vec3(0.0), pozycja: vPoz, normala: vN, zarNowy: float(0.0) };
}

/**
 * Wynik fragmentu żywych zniszczeń w materiale: (odrzuć, osmalenie, żar HDR, lampa 0…1 — mnożnik własnej emisji, na
 * kawałkach gaśnie po rozerwaniu, poza nimi 1). Przypisywany na początku funkcji
 * barwy (`zywyPoczatek`), czytany przez barwę (osmalenie), emisję (żar), sufit wyjścia i odrzucenie w `outputNode`.
 */
const pZywe = property('vec4', 's3dZywe');
/**
 * Dodatki fragmentu: x — GOŁY METAL 0…1 (styl 2–3: spód i tył brył, tył złomu; styl 3 — też wnętrze w złomie),
 * y — ŚWIATŁO OTOCZENIA złomu i brył (styl 3, × albedo w emisji), z — wyłączenie AO z wierzchołków (styl 3),
 * w — ściemnienie żeber spodu płyt brył (styl 3). Bez fizyki i w stylu 1 — 0 (w stylu 2 y = z = w = 0).
 */
const pZywe2 = property('vec4', 's3dZywe2');
/** Albedo po osmaleniu (styl 3: światło otoczenia złomu i brył w emisji — albedo × `s3dZywe2.y`). */
const pAlb = property('vec3', 's3dAlb');
/** Jasność gołego metalu (uniform nastaw żywych zniszczeń `golyMetal`; ustawia `utworzMaterialy`). */
let uGoly = null;
/** Wołać na początku funkcji barwy materiału (wewnątrz `Fn`). */
function zywyPoczatek(Zm) {
  pZywe.assign(Zm.liczFragment(true));
}
/**
 * Barwa przy brzegu rany: sadza (mnożnik 1 bez fizyki — `rana` = 0 daje dokładnie albedo wejścia); przed nią goły metal
 * brył stylu 2 (`s3dZywe2.x` = 0 — albedo bez zmian).
 */
function osmal(alb) {
  const a = mix(alb, vec3(uGoly, uGoly, uGoly.mul(1.04)).mul(float(1.0).sub(pZywe2.w)), pZywe2.x);
  const w = mix(a, a.mul(0.09).add(vec3(0.012, 0.010, 0.009)), pZywe.y);
  pAlb.assign(w);
  return w;
}
/**
 * Żar brzegu rany (HDR). Dawny (`zarNowy` = 0): żółtopomarańczowy, gaśnie w kolor wiśni razem z siłą `s3dZywe.z`.
 * Nowy (`zarNowy` = 1, `Zm.zarNowy`): `s3dZywe.z` to temperatura → barwa ciała czarnego (`barwaZaru`). Wybór mieszaniem
 * (jeden graf); bryła 3D sceny pion (`wezlyZywe3D`) liczy dawny żar — `Zm.zarNowy` = 0.
 */
function zarRany(Zm) {
  const dawny = vec3(1.0, 0.36, 0.08).mul(pZywe.z).add(vec3(0.0, 0.25, 0.1).mul(pZywe.z.mul(pZywe.z).mul(0.08)));
  return mix(dawny, barwaZaru(pZywe.z), Zm.zarNowy);
}

/**
 * BARWA ŻARU z temperatury T (skala żaru mapy ran gry, `src/3d/hullDamageMap.tsl.js`): czerwień od T ≈ 0,02 (wiśnia
 * ~1,3 HDR przy T ≈ 0,5), pomarańcz od 0,35 (~2–3 HDR), biel od 1,2 (rdzeń ~10,7 HDR przy T ≥ 3,2 — bloom). Bez `pow`,
 * wejście z clampem (NaN w buforze HDR rozlewa bloom na cały kadr). Wołać w `Fn`.
 */
export function barwaZaru(T) {
  const t = clamp(T, 0.0, 40.0);
  return vec3(1.0, 0.18, 0.02).mul(smoothstep(0.02, 0.5, t).mul(1.3))
    .add(vec3(1.0, 0.5, 0.1).mul(smoothstep(0.35, 1.4, t).mul(2.4)))
    .add(vec3(1.0, 0.92, 0.78).mul(smoothstep(1.2, 3.2, t).mul(7.0)));
}
/** Lustro CPU `barwaZaru` (testy pasm HDR). */
export function barwaZaruCpu(T) {
  const ss = (a, b, x) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
  const t = Math.min(40, Math.max(0, T));
  const a = ss(0.02, 0.5, t) * 1.3, b = ss(0.35, 1.4, t) * 2.4, c = ss(1.2, 3.2, t) * 7.0;
  return [a + b + c, a * 0.18 + b * 0.5 + c * 0.92, a * 0.02 + b * 0.1 + c * 0.78];
}

/**
 * TEMPERATURA brzegu po czasie t [s] od rozdarcia: stygnięcie dH/dt = −(B·H + A)·H od H0 (wzór zamknięty, jak
 * `damageCoolHeat` gry) + błysk Hb·e^(−t/τ). Przed rozdarciem (t < −0,05) — 0. Wołać w `Fn`.
 */
function cieploRany(t, Z) {
  const tt = zm(clamp(t, 0.0, 60.0));
  const A = zm(max(Z.zarA, 1e-3));
  const BH = zm(Z.zarB.mul(Z.zarH0));
  const den = zm(max(A.add(BH).mul(exp(A.mul(tt))).sub(BH), 1e-4));
  const H = zm(A.mul(Z.zarH0).div(den));
  const bl = zm(Z.zarBlysk.mul(exp(tt.div(max(Z.zarBlyskTau, 1e-3)).negate())));
  return zm(H.add(bl).mul(step(-0.05, t)));
}
/** Lustro CPU `cieploRany` (testy krzywej stygnięcia; `Z` — liczby nastaw). */
export function cieploRanyCpu(t, Z = NASTAWY_ZYWE) {
  if (t < -0.05) return 0;
  const tt = Math.min(60, Math.max(0, t)), A = Math.max(Z.zarA, 1e-3), BH = Z.zarB * Z.zarH0;
  const H = (A * Z.zarH0) / Math.max((A + BH) * Math.exp(A * tt) - BH, 1e-4);
  return H + Z.zarBlysk * Math.exp(-tt / Math.max(Z.zarBlyskTau, 1e-3));
}

/**
 * NIERÓWNOŚĆ ŻARU w punkcie spoczynkowym p (j. okrętu) w chwili t → vec4: x — mnożnik temperatury (gorące plamy ~6 j.,
 * dryfujące wolno, żyłki = grzbiety szumu ~2 j., migotanie ±12% w czasie; `zarPlamy` = 0 — 1), y — gruba plama 0…1
 * (~11 j.: które pręty przekroju i które fragmenty odłamków się żarzą), z — zapas, w — tempo stygnięcia piksela (plamy
 * i żyłki wolniej, reszta szybciej). Wołać w `Fn`.
 */
function nierownoscZaru(p, t, Z) {
  const n1 = zm(szum3(p.mul(0.16).add(vec3(0.0, 0.0, t.mul(0.12)))));
  const r = zm(float(1.0).sub(abs(szum3(p.mul(0.5).add(vec3(7.1, 3.3, 1.9))))));
  const r2 = zm(r.mul(r)), zyla = zm(r2.mul(r2));
  const n2 = zm(szum3(p.mul(0.35).add(vec3(2.2, 9.4, 4.4))));
  const migot = zm(sin(t.mul(11.0).add(n2.mul(9.0))).mul(0.12).add(0.88));
  const gor = zm(clamp(n1.mul(0.5).add(0.5), 0.0, 1.0));
  const mod = zm(clamp(mix(float(1.0), gor.mul(0.75).add(0.45).add(zyla.mul(0.45)), Z.zarPlamy).mul(migot), 0.05, 2.0));
  const gruba = zm(clamp(szum3(p.mul(0.09).add(vec3(11.0, 5.0, 3.0))).mul(0.5).add(0.5), 0.0, 1.0));
  const tempo = zm(max(mix(float(1.0), float(1.35).sub(gor.mul(0.45)).sub(zyla.mul(0.35)), Z.zarPlamy), 0.5));
  return vec4(mod, gruba, 0.0, tempo);
}

/**
 * Nastawy wyglądu (wartości startowe uniformów wspólnych; jednostki: j. okrętu, L = 612 j.).
 * Wymiary z ułamków L wzoru (`rozpoznanie/wzor.md` § 8): linia podziału 0,0012–0,0018 L, pole panelu 0,04–0,10 L,
 * obwódka 0,008–0,012 L od krawędzi płyty.
 */
export const NASTAWY_MATERIALOW = Object.freeze({
  panelX: 44,          // rytm paneli wzdłuż osi u [j.]: pola 0,6…1,5 rytmu (26–66 j.), × (0,85…1,15) na płytę
  panelY: 29,          // rytm pasów w poprzek [j.]: pasy 17–43 j.
  scalanie: 0.18,      // udział okresów bez linii wewnętrznej (pole podwójne)
  podzial: 0.14,       // udział pól dzielonych cienką linią na pół
  linia: 0.9,          // szerokość rowka linii GŁÓWNEJ [j.] (szwy pasów, granice okresów, obwódka) — stała w j., nie w px
  liniaCienka: 0.55,   // szerokość linii wewnętrznej względem głównej (podział pola)
  linie: 1,            // siła linii 0…1
  jasnoscLinii: 0.3,   // jasność dna rowka linii głównej względem pancerza (wzór: 25–35%)
  jasnoscLiniiCienkiej: 0.55,   // linia wewnętrzna jest płytsza — przy małym zoomie zostaje sam podział główny
  rama: 5.5,           // odległość obwódki od krawędzi płyty [j.] (0,009 L) — wymaga `dane2.z` z generatora
  rowek: 0.55,         // odchylenie normalnej na ściankach rowka (0 — sama barwa)
  zuzycie: 1,          // brud w zagłębieniach, przy liniach i krawędziach, zacieki, odpryski (0 — fabrycznie czysty)
  zuzyciePlyt: 1,      // warstwa zużycia PŁYT z rowkami w geometrii (× zuzycie): brud przy krawędziach pól, przetarcia
                       //   i plamy w polach, gęstsze odpryski, zacieki na ścianie krawędzi; 0 — płyta jak okręt próbny
  ao: 1,               // siła AO z wierzchołków na światło pośrednie (pancerz)
  aoMetalu: 0.82,      // …i metal: głębia rowu zostaje czytelna (3–10% jasności pokładu), czerń robi cień słońca
  kolanoPancerza: 0.6, // wyjście pancerza: do tej jasności bez zmian (pokład w słońcu ~0,5)…
  kolanoMetalu: 0.5,   // …i metalu
  sufit: 0.85,         // …wyżej łagodnie do sufitu pod progiem bloomu 0,9 (odblask słońca na rurze zostaje linią 0,6–0,85)
  brud: [0.144, 0.109, 0.072],     // PALETA_TN.grime (liniowo)
  farba: [0.631, 0.604, 0.552],    // PALETA_TN.hull (liniowo) — jasna farba pod przetartym pasem malowanym
  odprysk: [0.078, 0.072, 0.061],  // PALETA_TN.trim — podkład pod farbą
});

/**
 * Ziarno wzoru (aDane2.w) od tej liczby wzwyż = płyta z ROWKAMI W GEOMETRII (gen/pancerz/plyta.js, ta sama liczba):
 * materiał zna jej układ (oś, odległość od krawędzi — brud brzegu, zacieki, odpryski), ale nie rysuje własnych linii
 * paneli, obwódki, tonów pól ani brudu przy liniach — podział robi geometria, dwa podziały by się gryzły.
 * Takie płyty dostają za to WARSTWĘ ZUŻYCIA PŁYT (nastawa `zuzyciePlyt`): `dane2.z` to u nich odległość od krawędzi
 * POLA, więc brud zbiera się przy każdym rowku; do tego plamy i przetarcia w skupiskach, drobne odpryski na fazach
 * i przetarta farba pasa malowanego. Części bez rowków w geometrii (okręt próbny) tej warstwy nie mają.
 */
export const WZOR_BEZ_LINII = 4096;

/** Sufit albedo farby (przetarta faza nie jest bielsza niż biel): rozproszone = albedo × światło / π. */
export const ALBEDO_MAX = 0.68;

// ---------------------------------------------------------------------------------------------------------- pomocniki

/** Zmienna o typie ze stałej, przypisana w miejscu wywołania (wołać tylko wewnątrz `Fn`). */
function zm(expr, typ = 'float') {
  const v = (typ === 'vec4' ? vec4(0.0) : typ === 'vec3' ? vec3(0.0) : typ === 'vec2' ? vec2(0.0) : float(0.0)).toVar();
  v.assign(expr);
  return v;
}

/** Hasz 2 liczby → [0, 1) bez sinusa (Hoskins). Wejścia całkowite albo stałe na płytę — wynik nie zależy od piksela. */
function hasz12(x, y) {
  const p3 = fract(vec3(x, y, x).mul(0.1031));
  const q = p3.add(dot(p3, p3.yzx.add(33.33)));
  return fract(q.x.add(q.y).mul(q.z));
}

/** Hasz 3 liczby → [0, 1) (Hoskins); wejście całkowite (węzeł kraty szumu). */
function hasz13(p) {
  const p3 = fract(p.mul(0.1031));
  const q = p3.add(dot(p3, p3.zyx.add(31.32)));
  return fract(q.x.add(q.y).mul(q.z));
}

/**
 * Szum wartości 3D, −1…1, wygładzony (wołać wewnątrz `Fn`). Własny zamiast `mx_noise_float`: funkcje MaterialX three
 * mają `setLayout` i wołają się nawzajem — kolejność ich kodu w WGSL zmienia się między budowami tego samego grafu
 * (pułapka 35), czyli ten sam materiał dostawałby różne moduły GPU. Tu wszystko jest wklejane w kod materiału.
 */
function szum3(p) {
  const i = zm(floor(p), 'vec3');
  const f = zm(fract(p), 'vec3');
  const u = zm(f.mul(f).mul(f.mul(-2.0).add(3.0)), 'vec3');
  const h = (x, y, z) => hasz13(i.add(vec3(x, y, z)));
  const d0 = mix(mix(h(0, 0, 0), h(1, 0, 0), u.x), mix(h(0, 1, 0), h(1, 1, 0), u.x), u.y);
  const d1 = mix(mix(h(0, 0, 1), h(1, 0, 1), u.x), mix(h(0, 1, 1), h(1, 1, 1), u.x), u.y);
  return mix(d0, d1, u.z).mul(2.0).sub(1.0);
}

/**
 * Pokrycie piksela przez linię o szerokości `w` [j.], której środek leży `d` [j.] od środka piksela; `f` — ślad piksela
 * [j.] (≥ eps). Filtr pudełkowy: linia węższa od piksela ciemnieje proporcjonalnie (w / f), nie migocze.
 */
function pokrycie(d, w, f) {
  return clamp(min(d.add(f.mul(0.5)), w.mul(0.5)).sub(max(d.sub(f.mul(0.5)), w.mul(-0.5))).div(f), 0.0, 1.0);
}

/** Wartości jednego materiału z kontraktu, czytane przez uniformy obiektu. */
function wartosciMaterialu(klucz, def) {
  const b = Array.isArray(def?.barwa) || ArrayBuffer.isView(def?.barwa) ? def.barwa : [0.35, 0.35, 0.35];
  const liczba = (v, d) => (Number.isFinite(v) ? v : d);
  const rodzaj = RODZAJE.includes(def?.rodzaj) ? def.rodzaj : 'metal';
  return {
    klucz,
    rodzaj,
    barwa: new THREE.Color().setRGB(liczba(b[0], 0.35), liczba(b[1], 0.35), liczba(b[2], 0.35)),   // liniowo, bez konwersji
    // x szorstkość, y metal, z emisja (moc HDR), w — wolne
    par: new THREE.Vector4(
      Math.min(1, Math.max(0.04, liczba(def?.szorstkosc, 0.6))),
      Math.min(1, Math.max(0, liczba(def?.metal, 0))),
      Math.max(0, liczba(def?.emisja, 0)),
      0
    )
  };
}

/** Uniformy obiektu: barwa i parametry z `mesh.userData.s3d` (zera na starcie — pułapka 46). */
function uniformyObiektu() {
  return {
    barwa: uniform(new THREE.Color(0, 0, 0)).onObjectUpdate(({ object }) => (object && object.userData.s3d ? object.userData.s3d.barwa : undefined)),
    par: uniform(new THREE.Vector4(0, 0, 0, 0)).onObjectUpdate(({ object }) => (object && object.userData.s3d ? object.userData.s3d.par : undefined))
  };
}

/**
 * Miękki sufit wyjścia materiału oświetlanego (`material.outputNode`): największa składowa do `kolano` bez zmian,
 * wyżej k + (s − k) · t / (1 + t) (ciągła z pochodną, asymptota `sufit`), barwa zachowana. `zapas` — dodatek do
 * sufitu (materiał z własną emisją nie jest przycinany).
 */
function sufitWyjscia(kolano, sufit, zapas) {
  return Fn(() => {
    const c = zm(max(output.rgb, vec3(0.0)), 'vec3');
    const m = zm(max(max(c.x, c.y), max(c.z, 1e-5)));
    const s = zm(zapas ? sufit.add(zapas) : sufit);
    const zakres = zm(max(s.sub(kolano), 1e-3));
    const t = zm(max(m.sub(kolano), 0.0).div(zakres));
    const m2 = min(m, kolano).add(zakres.mul(t.div(t.add(1.0))));
    return vec4(c.mul(m2.div(m)), output.a);
  })();
}

// ------------------------------------------------------------------------------------------------------------ pancerz

/**
 * Pancerz: farba na grubych płytach. Wzór w układzie płyty (aDane2) albo — bez układu — w rzucie pudełkowym okrętu:
 * linie podziału paneli w układzie „cegieł” dwóch rodzajów (szwy główne i cieńsze linie wewnętrzne, styki w T),
 * obwódka równoległa do krawędzi płyty, ton płyty i pola, przetarta faza z odpryskami w skupiskach, brud z AO,
 * przy liniach i przy brzegu, zacieki, nierówna szorstkość, rowek w normalnej.
 */
function materialPancerza(U, Zm) {
  const pl = Zm.pozycja;            // położenie SPOCZYNKOWE (wzór jedzie z płytą, nie pływa po wgnieceniach i kawałkach)
  const W = uniformyObiektu();
  const aDane = attribute('aDane', 'vec4');
  const aDane2 = attribute('aDane2', 'vec4');

  // — etap wierzchołków: losowania płyty (stałe na płycie — hasz z ziarna wzoru liczony raz na wierzchołek).
  //   Ziarno: z układu płyty (to samo na burcie odbitej), a bez układu — id płyty.
  const ziarnoW = mix(max(aDane.z, 0.0), aDane2.w, step(0.5, aDane2.w));
  const vLos = varying(vec3(hasz12(ziarnoW, float(1.0)), hasz12(ziarnoW, float(7.0)), hasz12(ziarnoW, float(13.0))), 'vS3dLos');
  const vDane = varying(aDane, 'vS3dDane');
  const vDane2 = varying(aDane2, 'vS3dDane2');

  const pNormalna = property('vec3', 's3dNormalna');
  const pSzorstkosc = property('float', 's3dSzorstkosc');
  const pAo = property('float', 's3dAo');

  const barwa = Fn(() => {
    zywyPoczatek(Zm);
    // Rzut pudełkowy (części bez układu płyty): jedna oś dominująca normalnej (maski 0 / 1, bez mieszania — bez szwów
    // na krawędziach). Wybór na piksel z normalnej z atrybutu: ściana płaska ma ją stałą, bryła obrotowa (kopuła)
    // dzieli się na strefy czysto, a na szwie stref ślad piksela jest duży i linie same gasną.
    // mZ służy też wzorom zużycia (pokład kontra ściana) — także przy układzie płyty.
    const nA = zm(abs(normalLocal), 'vec3');
    const mZ = zm(step(max(nA.x, nA.y), nA.z.mul(1.02)));           // 1 — rzut z góry (remis 45° idzie do rzutu z góry)
    const mX = zm(step(nA.y.mul(1.02), nA.x).mul(mZ.oneMinus()));   // 1 — ściana czołowa (normalna wzdłuż X): uv = (y, z)
    const mY = zm(mZ.oneMinus().sub(mX));                           // 1 — burta (normalna wzdłuż Y): uv = (x, z)
    const d2 = zm(vDane2, 'vec4');
    const maUklad = zm(step(0.5, d2.w));                            // 1 — wierzchołek niesie układ płyty
    const uv = zm(mix(pl.xy.mul(mZ).add(pl.yz.mul(mX)).add(pl.xz.mul(mY)), d2.xy, maUklad), 'vec2');
    const kr = zm(d2.z);                                            // odległość od krawędzi płyty [j.] (1000 = brak)
    // pochodne ekranu RAZ, z wielkości ciągłych, przed wszystkim innym
    const dux = zm(dFdx(uv), 'vec2');
    const duy = zm(dFdy(uv), 'vec2');
    const dpx = zm(dFdx(pl), 'vec3');
    const dpy = zm(dFdy(pl), 'vec3');
    const dkx = zm(dFdx(kr));
    const dky = zm(dFdy(kr));
    const fw = zm(max(abs(dux).add(abs(duy)), vec2(1e-4)), 'vec2');   // j. na piksel wzdłuż osi wzoru
    const fwK = zm(max(abs(dkx).add(abs(dky)), 1e-4));                // j. na piksel w poprzek krawędzi płyty
    const pxNaJ = zm(float(1.0).div(max(fw.x, fw.y)));                // piksele na 1 j.
    // Baza styczna wzoru w układzie okrętu z pochodnych: osU = ∂p/∂u, osV = ∂p/∂v. Działa dla każdego rzutu
    // (układ płyty obrócony do krawędzi, burta odbita, ściana, rzut pudełkowy) bez dodatkowych atrybutów.
    // Wyznacznik bliski zera (ściana widziana krawędzią) — baza dowolna, ale skończona; linie są tam i tak podpikselowe.
    const det = zm(dux.x.mul(duy.y).sub(duy.x.mul(dux.y)));
    const odwDet = zm(det.div(max(det.mul(det), 1e-10)));
    const tU0 = zm(dpx.mul(duy.y).sub(dpy.mul(dux.y)).mul(odwDet), 'vec3');
    const tV0 = zm(dpy.mul(dux.x).sub(dpx.mul(duy.x)).mul(odwDet), 'vec3');
    const osU = zm(tU0.div(max(length(tU0), 1e-4)), 'vec3');
    const osV = zm(tV0.div(max(length(tV0), 1e-4)), 'vec3');
    // kierunek „w głąb płyty” (gradient odległości od krawędzi) w tej samej bazie
    const gK0 = zm(osU.mul(dkx.mul(duy.y).sub(dky.mul(dux.y)).mul(odwDet)).add(osV.mul(dky.mul(dux.x).sub(dkx.mul(duy.x)).mul(odwDet))), 'vec3');
    const osK = zm(gK0.div(max(length(gK0), 1e-4)), 'vec3');

    const los = zm(vLos, 'vec3');
    const dn = zm(vDane, 'vec4');
    const ton = zm(clamp(dn.x, -1.0, 1.0));
    const ao = zm(clamp(dn.y, 0.0, 1.0));
    const id = zm(round(mix(max(dn.z, 0.0), d2.w, maUklad)));       // ziarno wzoru (burta odbita: to samo)
    const lico = zm(round(dn.w));
    const jest = (k) => max(float(1.0).sub(abs(lico.sub(k))), 0.0);   // 1, gdy rodzaj lica = k
    const mLico = zm(jest(0.0));
    const mFaza = zm(jest(1.0));
    const mBok = zm(jest(2.0));
    const mDno = zm(jest(3.0));
    const mWn = zm(jest(4.0));

    // — panele. Pasy ciągłe na całą płytę (szwy podłużne), w pasie pola przesunięte względem sąsiednich pasów
    //   (styki w T). Nieregularność bez przeszukiwania sąsiadów: okres 2 × rytm dzieli JEDNA linia wewnętrzna w losowym
    //   miejscu 35–65% okresu (pasy i pola różnej wielkości); w części okresów linii pola nie ma (pole podwójne),
    //   a nieliczne pola dzieli cienka linia od krawędzi do krawędzi pola — żadna linia nie urywa się w połowie.
    //   Dwa rodzaje linii: GŁÓWNE (szwy pasów, granice okresów, obwódka) i CIEŃSZE, płytsze (linia wewnętrzna pola,
    //   podział pola) — przy małym zoomie zostaje sam podział główny, nie rysunek cegieł.
    const P2 = zm(U.panel.mul(los.z.mul(0.6).add(1.7)), 'vec2');                // okres = 2 × rytm × (0,85…1,15)
    const qy = zm(uv.y.add(los.y.mul(977.0)).div(P2.y));
    const pas0 = zm(floor(qy));
    const fy = zm(fract(qy));
    const tr = zm(hasz12(pas0, id).mul(0.3).add(0.35));
    const gornyPas = zm(step(tr, fy));
    const pas = zm(pas0.mul(2.0).add(gornyPas));                                 // numer pasa
    const qx = zm(uv.x.add(los.x.mul(977.0)).div(P2.x).add(hasz12(pas, id.add(3.0))));
    const kol = zm(floor(qx));
    const fx = zm(fract(qx));
    const hc = zm(hasz12(kol.add(id.mul(17.0)), pas.sub(id.mul(29.0))));
    const tc = zm(hc.mul(0.3).add(0.35));
    const jestSrodek = zm(step(U.scalanie, fract(hc.mul(7.31))));                // 0 — pole podwójne
    const prawePole = zm(step(tc, fx).mul(jestSrodek));
    const hp = zm(hasz12(kol.mul(2.0).add(prawePole).add(id.mul(5.0)).add(91.0), pas.add(47.0)));   // hasz pola
    const dziel = zm(step(hp, U.podzial));
    const srodekPasa = zm(mix(tr.mul(0.5), tr.add(1.0).mul(0.5), gornyPas));     // środek pasa w ułamku okresu
    const su0 = zm(fract(qx.sub(0.5)).sub(0.5).mul(P2.x));                       // odległości ze znakiem [j.] od linii:
    const su1 = zm(fx.sub(tc).mul(P2.x));                                        //   granica okresu / linia wewnętrzna pól
    const sv0 = zm(fract(qy.sub(0.5)).sub(0.5).mul(P2.y));                       //   granica okresu pasów
    const sv1 = zm(fy.sub(tr).mul(P2.y));                                        //   linia wewnętrzna pasów
    const sm = zm(fy.sub(srodekPasa).mul(P2.y));                                 //   podział pola (cienka)
    const sR = zm(kr.sub(U.rama));                                               //   obwódka: stała odległość od krawędzi płyty
    const w = zm(U.linia);
    const wC = zm(w.mul(U.liniaCienka));
    const cU0 = zm(pokrycie(abs(su0), w, fw.x));
    const cU1 = zm(pokrycie(abs(su1), wC, fw.x).mul(jestSrodek));
    const cV0 = zm(pokrycie(abs(sv0), w, fw.y));
    const cV1 = zm(pokrycie(abs(sv1), w, fw.y));
    const cM = zm(pokrycie(abs(sm), wC, fw.y).mul(dziel));
    const cR = zm(pokrycie(abs(sR), w, fwK).mul(mLico));
    // najmniejsze pole poniżej kilku pikseli: linie gasną do średniej (bez mory); cienkie gasną dwa razy wcześniej
    const polePx = zm(min(P2.x.div(fw.x), P2.y.div(fw.y)).mul(0.35));
    // płyta z rowkami w geometrii (ziarno wzoru ≥ WZOR_BEZ_LINII): rysowane linie, tony pól i brud przy liniach gasną
    const rysowane = zm(float(1.0).sub(step(WZOR_BEZ_LINII - 0.5, d2.w)));
    const lod = zm(smoothstep(3.0, 8.0, polePx).mul(rysowane));
    const lodC = zm(smoothstep(8.0, 20.0, polePx).mul(rysowane));
    // linie tylko na częściach z układem płyty: na bryle obrotowej (kopuła) rzut pudełkowy dawał łuki donikąd
    const gdzie = zm(mLico.add(mBok.mul(0.8)).add(mDno.mul(0.5)).mul(U.linie).mul(maUklad));
    const glowna = zm(max(max(cU0, cR), max(cV0, cV1)).mul(gdzie).mul(lod));
    const cienka = zm(max(cU1, cM).mul(gdzie).mul(lodC));
    const ciemnienie = zm(max(glowna.mul(U.jasnoscLinii.oneMinus()), cienka.mul(U.jasnoscLiniiCienkiej.oneMinus())));
    const linia = zm(max(glowna, cienka.mul(0.6)));
    // rowek w normalnej: ścianki pochylone ku osi linii; linia węższa niż ~0,6 px — bez odchylenia (uśrednia się do zera)
    const ostroU = zm(clamp(w.div(fw.x).sub(0.6), 0.0, 1.0).mul(gdzie).mul(lod));
    const ostroV = zm(clamp(w.div(fw.y).sub(0.6), 0.0, 1.0).mul(gdzie).mul(lod));
    const ostroK = zm(clamp(w.div(fwK).sub(0.6), 0.0, 1.0).mul(gdzie).mul(lod));
    const tU = zm(clamp(su0.div(fw.x), -1.0, 1.0).mul(cU0).add(clamp(su1.div(fw.x), -1.0, 1.0).mul(cU1).mul(0.6)).mul(ostroU));
    const tV = zm(clamp(sv0.div(fw.y), -1.0, 1.0).mul(cV0).add(clamp(sv1.div(fw.y), -1.0, 1.0).mul(cV1))
      .add(clamp(sm.div(fw.y), -1.0, 1.0).mul(cM).mul(0.6)).mul(ostroV));
    const tK = zm(clamp(sR.div(fwK), -1.0, 1.0).mul(cR).mul(ostroK));
    // ton pola: ±7,5%, połówki podzielonego pola różne
    const tonPola = zm(fract(hp.mul(13.7).add(step(0.0, sm).mul(dziel).mul(0.61))).sub(0.5).mul(0.15).mul(mLico.add(mBok)).mul(lod));
    const doLinii = zm(min(min(min(abs(su0), abs(su1).add(jestSrodek.oneMinus().mul(1000.0))), min(abs(sv0), abs(sv1))), abs(sR)));

    // — zużycie: plamy tonu, brud w zagłębieniach (AO), przy liniach i przy brzegu płyty, zacieki, odpryski na krawędziach
    const plama = zm(szum3(pl.mul(0.019)));                       // −1…1, miękkie plamy 30–60 j. (0,05–0,1 L)
    // drobna nierówność farby (~10 j.): z bliska płyta nie jest jednolitą plamą; gaśnie, gdy plamka schodzi do pikseli
    const mora = zm(szum3(pl.mul(0.09).add(vec3(3.1, 8.7, 5.3))).mul(smoothstep(0.25, 0.8, pxNaJ)));
    const zagl = zm(float(1.0).sub(smoothstep(0.42, 0.97, ao)));              // naroża wewnętrzne, stopy ścian, rowy
    const przyLinii = zm(float(1.0).sub(smoothstep(0.3, 4.5, doLinii)).mul(mLico).mul(lod));
    const przyBrzegu = zm(float(1.0).sub(smoothstep(0.4, 4.5, kr)).mul(mLico));
    // Zacieki: na ścianach smugi w pionie (współrzędna wzoru: u wzdłuż ściany, v = wysokość), na pokładzie słabe smugi
    // wzdłuż osi okrętu. Pokazują się, gdy okres smugi (~4,5–5 j.) to kilka pikseli — na pokładzie już od ~1,5 px / j.
    const stU = mix(uv.x.mul(0.22), pl.x.mul(0.012), mZ);
    const stV = mix(uv.y.mul(0.022), pl.y.mul(0.2), mZ);
    const widacSmugi = mix(smoothstep(0.9, 2.2, pxNaJ), smoothstep(0.5, 1.4, pxNaJ), mZ);
    const zaciek = zm(smoothstep(0.05, 0.7, szum3(vec3(stU, stV, id.mul(0.37))))
      .mul(widacSmugi).mul(mix(0.2, 0.11, mZ)));
    // Odpryski: plamki 1–2 j. w rzadkich skupiskach (~5% długości krawędzi), na fazie i tuż za nią na licu —
    // nie równy „pieprz” i nie wygryziona krawędź.
    const skupiska = zm(smoothstep(0.32, 0.55, szum3(pl.mul(0.05).add(vec3(7.3, 1.1, 4.7)))));
    const plamki = zm(smoothstep(0.26, 0.4, szum3(pl.mul(0.7).add(vec3(1.7, 5.9, 2.3)))));
    const naKrawedzi = zm(clamp(mFaza.add(mLico.mul(float(1.0).sub(smoothstep(0.15, 1.5, kr)))), 0.0, 1.0));
    const odprysk = zm(plamki.mul(skupiska).mul(smoothstep(0.9, 2.0, pxNaJ)).mul(naKrawedzi).mul(U.zuzycie).mul(rysowane));   // płyty z rowkami w geometrii mają własne, drobniejsze (niżej)
    const brud = zm(clamp(zagl.mul(plama.mul(0.25).add(0.65)).mul(0.8)
      .add(przyLinii.mul(0.26))
      .add(przyBrzegu.mul(mora.mul(0.06).add(0.13)))
      .add(zaciek).mul(U.zuzycie), 0.0, 0.85));

    // — barwa
    const jasnosc = zm(float(1.0).add(ton.mul(0.11)).add(tonPola).add(plama.mul(0.055)).add(mora.mul(0.025))
      .mul(mFaza.mul(0.14).add(1.0))                 // przetarta, jaśniejsza krawędź
      .mul(float(1.0).sub(mBok.mul(0.08)))
      .mul(float(1.0).sub(mDno.mul(0.3)))
      .mul(float(1.0).sub(mWn.mul(0.45)))
      .mul(ciemnienie.oneMinus()));
    const alb = vec3(0.0).toVar();
    alb.assign(W.barwa.mul(jasnosc));
    alb.assign(mix(alb, U.brud, brud.mul(0.75)));
    alb.assign(mix(alb, U.odprysk, odprysk.mul(0.65)));

    // — zużycie PŁYT z rowkami w geometrii (wzór: brud zbiera się przy każdej linii podziału i krawędzi, pola mają
    //   przetarcia i plamy w skupiskach, krawędzie — gęste odpryski; wzor.md § 8 „Zużycie”). Wszystko × `plyt`
    //   (0 na częściach bez rowków w geometrii — okręt próbny zostaje bez zmian co do piksela). Wzory w układzie
    //   płyty (uv) z ziarnem płyty: jadą z płytą, burta odbita ma je lustrzane.
    const plyt = zm(rysowane.oneMinus().mul(U.zuzyciePlyt).mul(U.zuzycie));
    const albPrzed = zm(W.barwa.mul(jasnosc), 'vec3');
    const zw = zm(id.mul(0.371));
    // układ wzoru obrócony o ~37° i ~−53° względem osi płyty: szum wartości ma kratę — w osiach płyty dawałby kratkę
    const uvA = zm(vec2(uv.x.mul(0.8).sub(uv.y.mul(0.6)), uv.x.mul(0.6).add(uv.y.mul(0.8))), 'vec2');
    const uvB = zm(vec2(uv.x.mul(0.51).add(uv.y.mul(0.86)), uv.y.mul(0.51).sub(uv.x.mul(0.86))), 'vec2');
    const drobne = zm(smoothstep(0.8, 2.4, pxNaJ));                           // wzór ~1 j. gaśnie do średniej, gdy schodzi do piksela
    const bDrobne = zm(smoothstep(1.6, 4.5, pxNaJ));                          // …a kropki ~0,4 j. jeszcze wcześniej
    const nDuzy = zm(szum3(vec3(uvA.mul(0.045), zw.add(3.0))));               // ~22 j.: skupiska
    const nSr = zm(szum3(vec3(uvB.mul(0.13), zw.add(11.0))));                 // ~8 j.
    const nMaly = zm(szum3(vec3(uvA.mul(0.37), zw.add(19.0))));               // ~2,7 j.
    const nDr = zm(szum3(vec3(uvB.mul(1.1), zw.add(23.0))).mul(drobne));      // ~0,9 j.: ziarno brudu
    const nKr = zm(szum3(vec3(uvA.mul(2.6), zw.add(29.0))));                  // ~0,4 j.: kropki odprysków
    // brud przy krawędzi pola: pas 0,8–4,5 j. o nierównej szerokości i sile, poszarpany ziarnem; miejscami prawie go nie ma
    const szerBrudu = zm(max(nSr.mul(1.6).add(nMaly.mul(0.9)).add(2.3), 0.8));
    const pasBrudu = zm(float(1.0).sub(smoothstep(float(0.05), szerBrudu, kr)));
    const silaPasa = zm(smoothstep(-0.55, 0.35, nDuzy.add(nSr.mul(0.5))).mul(0.75).add(0.25));
    const brudKr = zm(pasBrudu.mul(pasBrudu).mul(silaPasa).mul(nDr.mul(0.4).add(nMaly.mul(0.2)).add(0.7)).mul(mLico));
    // plamy i przetarcia w polach: skupiska ~20–40 j. (reszta pola czysta) o poszarpanym brzegu, w środku nierówne
    const fbm = zm(nDuzy.mul(0.62).add(nSr.mul(0.3)).add(nMaly.mul(0.16)));
    const skup = zm(smoothstep(0.1, 0.42, fbm));
    const przetarcie = zm(skup.mul(nDr.mul(0.3).add(nMaly.mul(0.25)).add(nKr.mul(bDrobne).mul(0.22)).add(0.55)).mul(mLico.add(mFaza.mul(0.6))));
    // zacieki na ścianie krawędzi płyty (u wzdłuż ściany, v = wysokość): gęstsze niż na okręcie próbnym
    const zaciekSciany = zm(smoothstep(-0.1, 0.6, szum3(vec3(uv.x.mul(0.35), uv.y.mul(0.03), zw.add(13.0)))).mul(mBok).mul(drobne));
    const brudPlyt = zm(clamp(brudKr.mul(0.7).add(przetarcie.mul(0.36)).add(zaciekSciany.mul(0.22)).mul(plyt), 0.0, 0.8));
    alb.assign(mix(alb, U.brud, brudPlyt.mul(0.8)));
    // odpryski krawędzi płyt: drobne ostre kropki 0,3–0,6 j. na fazie i do ~1 j. za nią, na większości długości krawędzi
    // (z daleka — średnie przyciemnienie krawędzi, bez migotania)
    const strefaKr = zm(clamp(mFaza.add(mLico.mul(float(1.0).sub(smoothstep(0.1, 1.1, kr)))), 0.0, 1.0));
    const gestoscKr = zm(smoothstep(-0.15, 0.45, nSr.add(nMaly.mul(0.4))));
    const kropki = zm(mix(float(0.13), smoothstep(0.3, 0.42, nKr.add(nMaly.mul(0.25))), bDrobne));
    const odpryskP = zm(kropki.mul(gestoscKr).mul(strefaKr).mul(plyt));
    alb.assign(mix(alb, U.odprysk, odpryskP.mul(0.6)));
    // pas MALOWANY (ciemna farba): przetarty do jasnej farby płyty w skupiskach drobnych plam. Umowa z generatorem
    // (gen/pancerz/plyta.js, TON_FARBY): ton ≤ −0,95 na ciemnej barwie materiału (`pancerzCiemny`) = farba pasa;
    // ściany i dna rowków, śruby i uchwyty w tej barwie mają ton wyższy
    const jestPas = zm(step(ton, -0.95).mul(float(1.0).sub(smoothstep(0.22, 0.3, dot(W.barwa, vec3(0.2126, 0.7152, 0.0722)))))
      .mul(mLico.add(mFaza).add(mBok)).mul(plyt));
    const starcie = zm(smoothstep(0.1, 0.34, nSr.mul(0.5).add(nMaly.mul(0.45)).add(nKr.mul(bDrobne).mul(0.4)).add(nDuzy.mul(0.35))));
    alb.assign(alb.mul(jestPas.mul(-0.36).add(1.0)));          // farba pasa ciemniejsza niż ciemny pancerz (wzór: grafit, nie oliwka)
    alb.assign(mix(alb, U.farba.mul(jasnosc).mul(0.92), starcie.mul(jestPas).mul(0.85)));

    // — wyjścia poboczne (czyta je reszta materiału)
    pSzorstkosc.assign(clamp(W.par.x.add(plama.mul(0.05)).add(brud.mul(0.25)).add(linia.mul(0.2)).add(odprysk.mul(0.15)).sub(mFaza.mul(0.12))
      .add(brudPlyt.mul(0.25)).add(odpryskP.mul(0.15)), 0.25, 1.0));
    pAo.assign(mix(mix(float(1.0), ao, U.ao), float(1.0), pZywe2.z));
    pNormalna.assign(normalize(Zm.normala.sub(osU.mul(tU).add(osV.mul(tV)).add(osK.mul(tK)).mul(U.rowek))));
    // sufit albedo: przetarta faza nie jest bielsza niż biel
    return vec4(osmal(clamp(alb, vec3(0.0), vec3(ALBEDO_MAX))), 1.0);
  })();

  const m = new THREE.MeshStandardNodeMaterial();
  m.name = 'statki3d/pancerz';
  m.colorNode = barwa;
  m.roughnessNode = pSzorstkosc;
  m.metalnessNode = W.par.y;
  m.normalNode = transformNormalToView(pNormalna).normalize();
  m.aoNode = pAo;
  m.emissiveNode = zarRany(Zm).add(pAlb.mul(pZywe2.y));   // żar świeżego brzegu rany (0 bez fizyki) + światło otoczenia złomu (styl 3)
  m.outputNode = sufitWyjscia(U.kolanoPancerza, U.sufit, pZywe.z.mul(100.0));
  return m;
}

// -------------------------------------------------------------------------------------------------------------- metal

/**
 * Metal: maszynownia, stal, miedź, kabel — barwa, szorstkość i metal z uniformów obiektu (szorstkość z kontraktu,
 * bez dolnej granicy: rura ma linię odblasku), AO, lekka zmienność. Odblask zostaje pod progiem bloomu dzięki
 * sufitowi wyjścia, nie dzięki matowieniu.
 */
function materialMetalu(U, Zm) {
  const pl = Zm.pozycja;
  const W = uniformyObiektu();
  const vDane = varying(attribute('aDane', 'vec4'), 'vS3dDane');
  const pSzorstkosc = property('float', 's3dSzorstkosc');
  const pAo = property('float', 's3dAo');

  const barwa = Fn(() => {
    zywyPoczatek(Zm);
    const dn = zm(vDane, 'vec4');
    const ton = zm(clamp(dn.x, -1.0, 1.0));
    const ao = zm(clamp(dn.y, 0.0, 1.0));
    const lico = zm(round(dn.w));
    const mFaza = zm(max(float(1.0).sub(abs(lico.sub(1.0))), 0.0));
    const szum = zm(szum3(pl.mul(0.045)));                        // −1…1, plamy ~20 j.
    const drobny = zm(szum3(pl.mul(0.6).add(vec3(4.1, 9.2, 6.7))));   // przetarcia i naloty ~1,5 j.
    const zagl = zm(float(1.0).sub(smoothstep(0.25, 0.9, ao)).mul(U.zuzycie));        // sadza i kurz w zakamarkach
    const alb = vec3(0.0).toVar();
    alb.assign(W.barwa.mul(float(1.0).add(ton.mul(0.1)).add(szum.mul(0.07)).add(drobny.mul(0.04)).mul(mFaza.mul(0.12).add(1.0))));
    alb.assign(mix(alb, alb.mul(0.6), zagl.mul(0.5)));
    // szorstkość z kontraktu ± nierówność: linia odblasku na rurze jest przerywana, nie jak z plastiku
    pSzorstkosc.assign(clamp(W.par.x.add(szum.mul(0.08)).add(drobny.mul(0.06)).add(zagl.mul(0.2)), 0.15, 1.0));
    pAo.assign(mix(mix(float(1.0), ao, U.aoMetalu), float(1.0), pZywe2.z));
    return vec4(osmal(max(alb, vec3(0.0))), 1.0);
  })();

  const m = new THREE.MeshStandardNodeMaterial();
  m.name = 'statki3d/metal';
  m.colorNode = barwa;
  m.roughnessNode = pSzorstkosc;
  m.metalnessNode = W.par.y;
  m.aoNode = pAo;
  // 0 dla zwykłych metali; klucz z emisją > 0 żarzy się własną barwą (na kawałkach gaśnie — `pZywe.w`)
  m.emissiveNode = W.barwa.mul(W.par.z).mul(pZywe.w).add(zarRany(Zm)).add(pAlb.mul(pZywe2.y));
  m.outputNode = sufitWyjscia(U.kolanoMetalu, U.sufit, W.par.z.add(pZywe.z).mul(100.0));
  return m;
}

// ------------------------------------------------------------------------------------------------------------- emisja

/**
 * Emisja: okna i lampki — barwa × moc HDR (uniformy obiektu), bez oświetlenia i bez odbić otoczenia.
 * `dane.x` (ton) steruje jasnością elementu: −1 = zgaszony, 0 = moc materiału, +1 = dwa razy jaśniej
 * (okna „zapalone / ciemne” bez drugiego materiału).
 */
function materialEmisji(Zm) {
  const W = uniformyObiektu();
  const vDane = varying(attribute('aDane', 'vec4'), 'vS3dDane');
  const m = new THREE.MeshBasicNodeMaterial();
  m.name = 'statki3d/emisja';
  m.lights = false;      // zwykły materiał podstawowy mnożyłby wynik przez mapę otoczenia sceny
  m.fog = false;
  const moc = W.par.z.mul(clamp(vDane.x.add(1.0), 0.0, 2.0));
  m.colorNode = Fn(() => {
    zywyPoczatek(Zm);
    return vec4(max(W.barwa.mul(moc).mul(pZywe.w), vec3(0.0)), 1.0);
  })();
  return m;
}

// ---------------------------------------------------------------------------------------------------------------- API

/**
 * Buduje trzy materiały (po jednym na rodzaj) i tabelę wartości per klucz kontraktu.
 * @param {Record<string, { rodzaj: string, barwa: number[], szorstkosc: number, metal: number, emisja: number }>} MATERIALY
 * @param {{ dwustronne?: boolean }} [opcje]  dwustronne — diagnostyka nawinięcia trójkątów (ustawiane RAZ, przed kompilacją)
 */
export function utworzMaterialy(MATERIALY, opcje = {}) {
  const N = NASTAWY_MATERIALOW;
  // pojemność buforów stanu, złomu, ran i listy płyt [komórek wszystkich okrętów razem] — opis przy KOMOREK_MAX
  const K = Math.max(KOMOREK_MAX, Math.floor(Number(opcje.komorek) || 0));
  const nastawy = {
    panel: uniform(new THREE.Vector2(N.panelX, N.panelY)),
    scalanie: uniform(N.scalanie),
    podzial: uniform(N.podzial),
    linia: uniform(N.linia),
    liniaCienka: uniform(N.liniaCienka),
    linie: uniform(N.linie),
    jasnoscLinii: uniform(N.jasnoscLinii),
    jasnoscLiniiCienkiej: uniform(N.jasnoscLiniiCienkiej),
    rama: uniform(N.rama),
    rowek: uniform(N.rowek),
    zuzycie: uniform(N.zuzycie),
    zuzyciePlyt: uniform(N.zuzyciePlyt),
    ao: uniform(N.ao),
    aoMetalu: uniform(N.aoMetalu),
    kolanoPancerza: uniform(N.kolanoPancerza),
    kolanoMetalu: uniform(N.kolanoMetalu),
    sufit: uniform(N.sufit),
    brud: uniform(new THREE.Color().setRGB(N.brud[0], N.brud[1], N.brud[2])),
    farba: uniform(new THREE.Color().setRGB(N.farba[0], N.farba[1], N.farba[2])),
    odprysk: uniform(new THREE.Color().setRGB(N.odprysk[0], N.odprysk[1], N.odprysk[2]))
  };
  // stan komórek: jeden bufor vec4 dla trzech materiałów i obu okrętów (pisze go OkretObraz.ustawStan)
  const stanTablica = new Float32Array(K * WIERSZE * 4);
  const stanAtrybut = new THREE.StorageBufferAttribute(stanTablica, 4);
  const stanWezel = storage(stanAtrybut, 'vec4', K * WIERSZE).toReadOnly().setName('s3dKomorki');
  // siatka komórek (X0, Y0, 1 / cs, nx; nx = 0 — żywe zniszczenia wyłączone), (ny, cs, —, —) i tabela najbliższych
  // komórek szablonu (zapas, ex, ey) — `ustawSiatkeKomorek`
  const uSiatka = uniform(new THREE.Vector4(0, 0, 0, 0));
  const uSiatka2 = uniform(new THREE.Vector4(0, 0, 0, 0));
  const uNaj = uniform(new THREE.Vector4(0, 1, 1, 0));
  const uCzas = uniform(0);
  const najTablica = new Float32Array(KOMOREK_MAX).fill(-1);
  const najAtrybut = new THREE.StorageBufferAttribute(najTablica, 1);
  const najWezel = storage(najAtrybut, 'float', KOMOREK_MAX).toReadOnly().setName('s3dNajblizsze');
  const NZ = NASTAWY_ZYWE;
  const nastawyZywe = {};
  for (const k of Object.keys(NZ)) nastawyZywe[k] = uniform(NZ[k]);
  uGoly = nastawyZywe.golyMetal;
  // złom: WIERSZE_ZLOMU × vec4 na komórkę (bazy okrętów jak w buforze stanu) i tabela brył WIERSZE_BRYLY × vec4 na bryłę
  // (`fizyka/zlom.js`)
  const zlomTablica = new Float32Array(K * WIERSZE_ZLOMU * 4);
  for (let k = 0; k < K; k++) zlomTablica[k * WIERSZE_ZLOMU * 4] = -1;
  const zlomAtrybut = new THREE.StorageBufferAttribute(zlomTablica, 4);
  const zlomWezel = storage(zlomAtrybut, 'vec4', K * WIERSZE_ZLOMU).toReadOnly().setName('s3dZlom');
  const brylyTablica = new Float32Array(BRYLY_MAX * WIERSZE_BRYLY * 4);
  const brylyAtrybut = new THREE.StorageBufferAttribute(brylyTablica, 4);
  const brylyWezel = storage(brylyAtrybut, 'vec4', BRYLY_MAX * WIERSZE_BRYLY).toReadOnly().setName('s3dBryly');
  // STYL złomu (1 — runda 1, 2 — runda 2; strona: ?zlom=1 / domyślnie) i MASKA pomiarowa (0 / 1) — zwykłe uniformy
  const uStyl = uniform(2);
  const uMaska = uniform(0);
  // STOPNIE ZNISZCZENIA (`fizyka/rany.js`, `zapiszRany`): vec4 na komórkę (bazy okrętów jak w buforze stanu) — zera:
  // bez ran (stopień 0, żar od czasu 0 mnożony przez stopień 0)
  const ranyTablica = new Float32Array(K * WIERSZE_RAN * 4);
  const ranyAtrybut = new THREE.StorageBufferAttribute(ranyTablica, 4);
  const ranyWezel = storage(ranyAtrybut, 'vec4', K * WIERSZE_RAN).toReadOnly().setName('s3dRany');
  const G = { uSiatka, uSiatka2, uNaj, uCzas, Z: nastawyZywe, Zl: zlomWezel, Br: brylyWezel, uStyl, Rn: ranyWezel };
  // zgięcie przy dziurze: płyty pancerza i światła na nich — pełne, kratownica, rury i maszynownia — słabiej
  const Zp = wezlyZywe(stanWezel, najWezel, G, 1.0, true);
  const Zm = wezlyZywe(stanWezel, najWezel, G, 0.45, false);
  const Ze = wezlyZywe(stanWezel, najWezel, G, 1.0, false);
  const rodzaje = {
    pancerz: materialPancerza(nastawy, Zp),
    metal: materialMetalu(nastawy, Zm),
    emisja: materialEmisji(Ze)
  };
  const zywe = { pancerz: Zp, metal: Zm, emisja: Ze };
  if (opcje.dwustronne) for (const r of RODZAJE) rodzaje[r].side = THREE.DoubleSide;
  for (const r of RODZAJE) {
    const w = zywe[r];
    rodzaje[r].positionNode = w.positionNode;
    // odrzucenie NA KOŃCU (w wyjściu), nie w `maskNode` (ten idzie przed wzór): pochodne wzoru zostają przed każdą
    // gałęzią; pass cienia — własny węzeł fragmentu (barwy tam nie liczy się w całości)
    rodzaje[r].maskShadowNode = w.liczFragment().x.lessThan(0.5);
    const wyjscie = rodzaje[r].outputNode || output;
    // maska pomiarowa (uniform `maska`, 0 / 1): kolor klasy zamiast obrazu; mieszanie bez gałęzi — 0 daje dokładnie wyjście
    rodzaje[r].outputNode = Fn(() => {
      pZywe.x.greaterThan(0.5).discard();
      return mix(wyjscie, vec4(w.kolorMaski(uMaska), 1.0), min(uMaska, 1.0));
    })();
  }
  // STYL 4: GRUBE PŁYTY sterty — lista komórek instancji (numery komórek okrętu od jego bazy w buforze stanu; dwa okręty
  // piszą swoje zakresy) i materiał siatki płyt (jeden graf; wartości farby — klucz pancerza w `userData.s3d`)
  const plytyTablica = new Float32Array(K);
  const plytyAtrybut = new THREE.StorageBufferAttribute(plytyTablica, 1);
  const plytyWezel = storage(plytyAtrybut, 'float', K).toReadOnly().setName('s3dPlyty');
  const Zpl = wezlyPlyty(stanWezel, G, plytyWezel);
  const materialPlyt = materialPlyty(nastawy, Zpl, nastawyZywe, uMaska, uSiatka2);
  // styl 5: ARKUSZE sterty — osobny graf i materiał, ta sama lista instancji (lider arkusza zamiast komórki)
  const Zark = wezlyArkuszy(stanWezel, G, plytyWezel);
  const materialArk = materialPlyty(nastawy, Zark, nastawyZywe, uMaska, uSiatka2, true);
  // BRYŁY-WRAKI rysują się TYM SAMYM materiałem co ciało (jednostronnym): adapter modelu GLB zamienia ściany materiałów
  // dwustronnych pliku na geometrię jednostronną z kopią tyłem (`modelGlbDane.js`, `scianyDwustronne`), więc tył płyty
  // JEST w geometrii. Materiał dwustronny rysował te kopie razem z licem w tej samej płaszczyźnie — walka głębi i lico
  // bryły czarne od osmalenia „tyłu”. Wnętrze i spód bryły ciemnieją z normalnej spoczynkowej (fragment, `dol`).
  // `dwustronny(m)` zostaje jako punkt zaczepienia (dziś zwraca ten sam materiał — bez nowego pipeline'u).
  const rodzajeBryl = { ...rodzaje };
  const doBryl = new Map();

  const wartosci = {};
  for (const klucz of Object.keys(MATERIALY || {})) wartosci[klucz] = wartosciMaterialu(klucz, MATERIALY[klucz]);
  const zapas = wartosciMaterialu('?', { rodzaj: 'metal', barwa: [0.35, 0.33, 0.31], szorstkosc: 0.6, metal: 0.5, emisja: 0 });

  return {
    rodzaje,
    wartosci,
    nastawy,
    /** Nastawy żywych zniszczeń (uniformy `NASTAWY_ZYWE`) i zegar fizyki obrazu (`czas.value` [s]). */
    nastawyZywe,
    czas: uCzas,
    /** Styl złomu (`value`: 1 — runda 1, 2 — runda 2) — ten sam, co `styl` modułów `ZlomOkretu` strony. */
    zlomStyl: uStyl,
    /** Maska pomiarowa (`value` 1 — kolory klas: bryły, złom, nietknięty pokład; 2 — komórki ze znacznikiem; 0 — obraz). */
    maska: uMaska,
    /** Pojemność buforów stanu, złomu, ran i listy płyt [komórek wszystkich okrętów razem] (`opcje.komorek`, ≥ KOMOREK_MAX). */
    pojemnosc: K,
    /**
     * Stan komórek dla shadera: `tablica` (pojemność × WIERSZE × vec4 — `fizyka/zgniot.js`, `zapiszKomorki`) +
     * `atrybut` (po zmianie: `atrybut.needsUpdate = true`).
     */
    stanKomorek: { tablica: stanTablica, atrybut: stanAtrybut, wiersze: WIERSZE },
    /** Bufor stopni zniszczenia (`fizyka/rany.js`, `zapiszRany`: vec4 na komórkę) — po zmianie zakres i `needsUpdate`. */
    stanRan: { tablica: ranyTablica, atrybut: ranyAtrybut, wiersze: WIERSZE_RAN },
    /** Bufor złomu (`ZlomOkretu.zapiszZlom`: WIERSZE_ZLOMU × vec4 na komórkę) — po zmianie `atrybut.needsUpdate = true`. */
    zlomKomorek: { tablica: zlomTablica, atrybut: zlomAtrybut, wiersze: WIERSZE_ZLOMU },
    /** Tabela brył (`ZlomOkretu.zapiszBryly`: WIERSZE_BRYLY × vec4 na bryłę, BRYLY_MAX) — po zmianie `needsUpdate = true`. */
    bryly: { tablica: brylyTablica, atrybut: brylyAtrybut, wiersze: WIERSZE_BRYLY },
    /** Materiały kopii brył (dziś te same co rodzaje — tył płyt jest w geometrii, patrz wyżej). */
    rodzajeBryl,
    /** Materiał kopii brył dla materiału ciała (dziś ten sam). */
    dwustronny(m) { return doBryl.get(m) || m; },
    /**
     * Styl 4 — GRUBE PŁYTY sterty: `material` siatki instancji (`obraz/okret.js`, `geometriaPlyty`), `lista` —
     * numery komórek instancji (`tablica` od bazy okrętu, `atrybut` — po zmianie zakres i `needsUpdate`).
     */
    plyty: { material: materialPlyt, lista: { tablica: plytyTablica, atrybut: plytyAtrybut } },
    /** Styl 5 — ARKUSZE sterty: `material` siatki instancji (`obraz/okret.js`, `wzorArkusza`), `lista` — ta sama co płyt. */
    arkusze: { material: materialArk, lista: { tablica: plytyTablica, atrybut: plytyAtrybut } },
    /**
     * Siatka komórek fizyki dla żywych zniszczeń (`wezlyZywe`): { X0, Y0, cs, nx, ny } albo null (wyłączone — obraz jak
     * bez fizyki). Zwykłe uniformy: bez nowego pipeline'u.
     */
    ustawSiatkeKomorek(s, ind) {
      const n = ind && ind.naj ? ind.ex * ind.ey : 0;
      if (s && s.cs > 0 && s.nx > 0 && s.ny > 0 && n > 0 && n <= KOMOREK_MAX) {
        uSiatka.value.set(s.X0, s.Y0, 1 / s.cs, s.nx);
        uSiatka2.value.set(s.ny, s.cs, 0, 0);
        uNaj.value.set(ind.zapas, ind.ex, ind.ey, 0);
        najTablica.fill(-1);
        for (let k = 0; k < n; k++) najTablica[k] = ind.naj[k];
        najAtrybut.needsUpdate = true;
        return true;
      }
      uSiatka.value.set(0, 0, 0, 0);
      uSiatka2.value.set(0, 0, 0, 0);
      return false;
    },
    /** Materiał three i wartości dla klucza kontraktu; `znany: false` — klucza nie ma w tabeli (szary metal zastępczy). */
    dla(klucz) {
      const w = wartosci[klucz];
      return w ? { material: rodzaje[w.rodzaj], wartosci: w, znany: true } : { material: rodzaje.metal, wartosci: zapas, znany: false };
    },
    zwolnij() {
      for (const r of RODZAJE) rodzaje[r].dispose();
      materialPlyt.dispose();
      materialArk.dispose();
    }
  };
}

/**
 * Materiały BRYŁY 3D (pionowy okręt, scena `pion`): te same trzy rodzaje i funkcje barwy co `utworzMaterialy`, ze wspólnymi
 * nastawami i zegarem (`baza` — wynik `utworzMaterialy`), ale z węzłami żywych zniszczeń w trzech osiach
 * (`wezlyZywe3D`) — osobne grafy budowane RAZ (płaskie materiały bez zmian). Własny bufor stanu komórek kratownicy 3D
 * i tabela kotwic.
 * @param {ReturnType<typeof utworzMaterialy>} baza
 */
export function utworzMaterialyBryly(baza) {
  const stanTablica = new Float32Array(KOMOREK3_MAX * WIERSZE * 4);
  const stanAtrybut = new THREE.StorageBufferAttribute(stanTablica, 4);
  const stanWezel = storage(stanAtrybut, 'vec4', KOMOREK3_MAX * WIERSZE).toReadOnly().setName('s3dKomorki3');
  const najTablica = new Float32Array(NAJ3_MAX).fill(-1);
  const najAtrybut = new THREE.StorageBufferAttribute(najTablica, 1);
  const najWezel = storage(najAtrybut, 'float', NAJ3_MAX).toReadOnly().setName('s3dNajblizsze3');
  const u3a = uniform(new THREE.Vector4(0, 0, 0, 0));
  const u3b = uniform(new THREE.Vector4(0, 0, 0, 0));
  const u3n = uniform(new THREE.Vector4(0, 0, 0, 0));
  const u3m = uniform(new THREE.Vector4(0, 0, 0, 0));
  const G = { u3a, u3b, u3n, u3m, uCzas: baza.czas, Z: baza.nastawyZywe };
  const Zp = wezlyZywe3D(stanWezel, najWezel, G, 1.0, true);
  const Zm = wezlyZywe3D(stanWezel, najWezel, G, 0.45, false);
  const Ze = wezlyZywe3D(stanWezel, najWezel, G, 1.0, false);
  const rodzaje = {
    pancerz: materialPancerza(baza.nastawy, Zp),
    metal: materialMetalu(baza.nastawy, Zm),
    emisja: materialEmisji(Ze)
  };
  const zywe = { pancerz: Zp, metal: Zm, emisja: Ze };
  for (const r of RODZAJE) {
    const w = zywe[r];
    rodzaje[r].name = `${rodzaje[r].name} (bryła)`;
    rodzaje[r].positionNode = w.positionNode;
    rodzaje[r].maskShadowNode = w.liczFragment().x.lessThan(0.5);
    const wyjscie = rodzaje[r].outputNode || output;
    rodzaje[r].outputNode = Fn(() => { pZywe.x.greaterThan(0.5).discard(); return wyjscie; })();
  }
  return {
    rodzaje,
    /** Stan komórek kratownicy 3D: `tablica` (KOMOREK3_MAX × WIERSZE × vec4) + `atrybut` (po zmianie needsUpdate). */
    stanKomorek: { tablica: stanTablica, atrybut: stanAtrybut, wiersze: WIERSZE },
    /**
     * Kratownica bryły { nx, ny, nz, cs, X0, Y0, Z0 } i indeks kotwic (`indeksNajblizszych3`) — zwykłe uniformy i bufor.
     * Zwraca false (wyłączone), gdy kratownica albo indeks nie mieszczą się w buforach.
     */
    ustawSiatke(s, ind) {
      const n = s ? s.nx * s.ny * s.nz : 0, e = ind ? ind.ex * ind.ey * ind.ez : 0;
      const nk = ind && ind.kolumny ? ind.kolumny.length : 0;
      if (s && s.cs > 0 && n > 0 && n <= KOMOREK3_MAX && e > 0 && nk === s.nx * s.ny * ind.ez && e + nk <= NAJ3_MAX) {
        u3a.value.set(s.X0, s.Y0, s.Z0, 1 / s.cs);
        u3b.value.set(s.nx, s.ny, s.nz, s.cs);
        u3n.value.set(ind.zx, ind.zy, ind.zz, ind.ex);
        u3m.value.set(ind.ey, ind.ez, e, 0);
        najTablica.fill(-1);
        for (let k = 0; k < e; k++) najTablica[k] = ind.naj[k];
        for (let k = 0; k < nk; k++) najTablica[e + k] = ind.kolumny[k];
        najAtrybut.needsUpdate = true;
        return true;
      }
      u3b.value.set(0, 0, 0, 0);
      return false;
    },
    zwolnij() {
      for (const r of RODZAJE) rodzaje[r].dispose();
    }
  };
}
