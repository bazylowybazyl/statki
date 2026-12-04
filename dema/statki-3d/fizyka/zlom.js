// Generator statków 3D — fizyka okrętu: ZŁOM, KTÓRY ZOSTAJE (moduł czysty: bez three, bez DOM, bez silnika; działa w Node).
//
// Zabita komórka nie znika. Jej geometria (płyta, kratownica, rury nad komórką) dostaje jeden z losów — zależnie od
// przyczyny śmierci (`StanCiala.przyczyna`, `fizyka/cialo.js`):
//
//  A. ZŁOM PRZY RANIE (los ZLOM) — śmierć w kroku fizyki przy styku ciał (zgniot taranem). Komórka zostaje przy kadłubie:
//     sprasowana wzdłuż kierunku zgniotu `d` (prędkość ginącego węzła względem ciała — `StanCiala.kop`, z domieszką
//     kierunku ku żywej masie), pogięta (shader: harmonijka w pionie, ścinanie, obrót kawałków z haszu) i przyparta do
//     PODPORY — pierwszej żywej komórki tego samego ciała za sobą (marsz wzdłuż `d`, `ZASIEG` komórek, z bokami ±0,45
//     komórki). Kolejne zgniecione komórki tej samej podpory układają się w STOS (indeks warstwy j: najbliższa podporze
//     ma 0); warstwa ma grubość `grubosc` × bok komórki, więc pas N zgniecionych komórek daje stos ~N × 0,2 komórki.
//     Złom jedzie z ciałem podpory (shader czyta kod komórki-podpory — gdy podpora trafi do wraku, złom jedzie z wrakiem)
//     i z jej wgnieceniem. Gdy podpora też zginie: stos przechodzi na następną żywą komórkę za nią; gdy takiej nie ma
//     (taran przeszedł na wylot) — stos odpada jako BRYŁA (los BRYLA_ZE_ZLOMU: geometria sprasowana, ruch bryły) z
//     prędkością czoła tarana (prędkość ginącej podpory). Przejście (zgniot komórki, przeniesienie stosu) trwa
//     ~0,16–0,2 s: shader przesuwa warstwę od starego miejsca (`delta`) — bez skoków.
//  B. BRYŁA-WRAK (los BRYLA) — broń (`traf`, `tnij`), rozdarcie (śmierć w kroku bez styku: okruch rozpadu) albo zgniot bez
//     podpory. Komórki jednego zdarzenia (jednego wywołania `aktualizuj`) i jednego ciała dzielą się na BRYŁY po kilka
//     komórek (spójne, nieregularne: zalewanie z ziaren z losowym frontem — hasz, bez Math.random). Bryła to jeden sztywny
//     kawałek okrętu (cała wysokość komórek): wspólny środek obrotu, prędkość i stały obrót (mniejsze szybciej), lot
//     balistyczny, bez kurczenia i gaśnięcia. Prędkość: ruch ciała + pęd broni zmieszany z kierunkiem NA ZEWNĄTRZ od
//     żywej masy okrętu w pobliżu (otoczona żywą masą — w górę, rzadziej w dół), więc bryły nie lecą przez kadłub.
//     Bryły żyją do budżetu (`budzetKomorek` komórek w żywych bryłach na okręt): ponad nim znikają najstarsze, i tylko
//     poza kadrem (`budzet(czas, wKadrze)`).
//  Płatki (los PLATKI — dawne odłamki `materialy.js`: lecą 1–2,5 s, kurczą się i gasną) zostają tylko jako krótki dodatek
//  przy trafieniu: brzeg krateru, najwyżej `platki` (10%) komórek zdarzenia broni. `wlaczony: false` (?zlom=0) — każda
//  zabita komórka to płatki, jak przed złomem.
//
// Wynik dla shadera (`obraz/materialy.js`): w buforze stanu wiersz 3 komórki = (skala, los, nr bryły w tabeli brył albo −1,
// nr bryły DOLNEJ + 1 albo 0) (`fizyka/zgniot.js`); bufor złomu (`zapiszZlom`, WIERSZE_ZLOMU = 5 × vec4 na komórkę):
// (podpora, dx, dy, tR), (Δx, Δy, j, grubość stosu), (Vx, Vy, odstęp warstwy, grubość warstwy), (zS, zT, zMin, zMax), (zP, zD, pokrycie, znacznik) — kierunek
// zgniotu w układzie okrętu, czas ostatniego przeniesienia warstwy, przesunięcie i prędkość przejścia, miejsce warstwy
// w stosie, wysokości komórki; tabela brył (`zapiszBryly`, WIERSZE_BRYLY = 8 × vec4 na bryłę): (środek x, y, z w układzie
// okrętu, t0), (v świata, żywa), (ω świata), poza ciała w chwili oderwania (c, s, tx, ty — punkt okrętu → świat dema;
// c, s × skala okrętu), (odrzut v0 świata, tempo k), (rozchylenie: oś × kąt świata), (poprawka wgniecenia x, y), zapas.
// Wszystko w siatce OBRAZU (okręt w skali — stan z `StanObrazuSkali`). Bez alokacji w klatce; zdarzenia (śmierci) alokują
// małe listy regionów.
//
// STYL (`styl`): 1 — złom rundy 1 (?zlom=1: liczby co do bitu jak w rundzie 1 — wiersze 2–3 złomu i 4–7 brył to zera
// albo stałe wysokości, których gałąź rundy 1 nie czyta), 2 — WYGLĄD RUNDY 2 (domyślny):
//  - BRYŁA dzieli się PO WYSOKOŚCI I WARSTWIE (shader: warstwa siatki `s3dWarstwa` i wysokość środka kawałka): GÓRNA —
//    pancerz, detal i emisja nad wysokością podziału komórki zS z cienkim pasem kratownicy pod pokładem (szkielet nad zT),
//    DOLNA — pancerz, detal i emisja pod zS (druga pozycja tabeli, `bDol`); ciężkie WNĘTRZE (szkielet poniżej zT, systemy,
//    rdzeń) nie leci: zostaje jako złom przyciśnięty do ściany krateru (podpora w kierunku od środka zdarzenia, ten sam
//    stos co złom tarana); bez podpory — leci z górną bryłą. Bryły ruszają od klatki trafienia: ODRZUT v0 gasnący
//    e^(−k t) i ROZCHYLENIE (obrót wokół stycznej do krateru: wewnętrzna krawędź górnej bryły w górę);
//  - STOS ma ograniczoną grubość (`stosMax` × bok komórki): warstwa ma grubość min(`grubosc2`, stosMax / n) i odstęp
//    liczony od ściany podpory wchodzącej trochę w kadłub (`wcisk`) — gruby kłąb nie wychodzi w dziób taranującego;
//  - PRZEJŚCIE warstwy (nowa warstwa, przeniesienie, przesortowanie stosu) to krzywa Hermite'a: położenie I PRĘDKOŚĆ
//    ciągłe (Δ i V z przejścia, które trwa), start w chwili OSTATNIEJ narysowanej klatki (zegar obrazu podany do
//    `aktualizuj`), przed startem — ekstrapolacja Δ + V (t − tR). Gdy warstwa zmienia ścianę (nowa podpora albo nowa
//    warstwa przy ścianie), do V dochodzi różnica prędkości ściany starej i nowej w obrazie (historia wgnieceń, filtr jak
//    w `fizyka/gladko.js`) — złom nie zmienia nagle prędkości, gdy przechodzi na wolniejszą ścianę. Sama ściana jedzie
//    w obrazie płynnie w prędkości dzięki polu wgnieceń c1 (`HistoriaWgniecen`, opcja `c1`, strona: styl 2).
//
// STYL 3 (runda 3, domyślny na stronie; klasa bez `styl` — 2): wszystko jak w stylu 2, z różnicami:
//  - STERTA TARANA leży ZA ścianą podpory, po stronie ofiary (nad jej żywymi komórkami, nie w dziobie taranującego):
//    warstwa n−1 (najdalsza od podpory, ostatnia zgnieciona) przy czole (ściana − `wcisk3`), warstwa 0 najgłębiej;
//    grubość stosu do `stosMax3` boku (warstwa min(`grubosc3`, stosMax3 / n)). Kształt sterty (wysokość ponad pokład
//    z liczby warstw, arkusz pokładu na wierzchu, zawinięcie czoła) liczy shader (`zlomWierzcholka3`) z wiersza 4;
//  - WNĘTRZE BRYŁ przy ścianie krateru — układ stylu 2 (przed ścianą, w otworze), w innym stosie niż sterta tarana tej
//    samej podpory; komórka bez płyt pokładu (`pokrycie` < `pokladMin`) oddaje całą kratownicę do wnętrza (nie leci
//    jako pusta rama: zT = +∞);
//  - dolne bryły odlatują bardziej w bok (`dolBok3`), wolniej w dół (`dolDol3`) — wychodzą spod kadłuba;
//  - budżet brył `budzetKomorek3` komórek.
// Wiersz 4 bufora złomu (wszystkie style; style 1–2 go nie czytają): (zPokładu, zDna, pokrycie pokładem 0…1, znacznik
// maski komórek — `oznacz`, maska pomiarowa 2).
//
// STYL 4 (runda 4, domyślny na stronie): wszystko jak w stylu 3, z różnicami w STERCIE TARANA:
//  - widoczna warstwa sterty to GRUBE PŁYTY: każda zgnieciona komórka to jedna płyta w naturalnej skali (pokład komórki —
//    geometria źródłowa przycięta do kwadratu komórki — na grubej płycie z osobnej siatki instancji, `obraz/okret.js`),
//    pochylona wokół osi równoległej do czoła, z jednym załamaniem; resztę komórki (wnętrze, burty, dno, detal) shader
//    ściska w niski RDZEŃ pod płytami (goły metal, widoczny tylko w szczelinach);
//  - kolejność płyt w kolumnie z CZASU ZGNIOTU (najnowsza przy czole): płyta i ma głębokość δ = δ0 + i · odstęp
//    (pierwsze `plytWidac4`), starsze idą w głąb (δ > `stos4`), toną pod pokład podpory i maleją (schowane pod stertą);
//    odstęp warstwy (wiersz 2 .z) = (½ − wcisk4) · bok − δ, przejścia Hermite'a jak w stylu 2;
//  - parametry płyty z haszu komórki (wiersze 5–7 bufora złomu): kąty pochylenia (środek, czoło, głąb), skręt, przechył,
//    załamanie (kąt, miejsce), przesunięcie w bok, długość, szerokość, grubość, strona pochylenia σ;
//  - NADMIAR: komórka zgniatana do kolumny, która ma już `pelny4` płyt, z haszu (`nadmiar4`) nie idzie pod stertę, tylko
//    odlatuje jako bryła (górna i dolna, wygląd stylu 3) wzdłuż czoła styku na zewnątrz (od żywej masy ofiary), z prędkością
//    komórki + `vBok4` j/s w bok, lekko w górę albo w dół, z wolnym obrotem.
// Wiersze 5–7 bufora złomu (styl 4; style 1–3 ich nie czytają): (θ środka, θ czoła, θ głębi, skręt), (przechył, załamanie,
// miejsce załamania 0…1, przesunięcie w bok × bok), (długość × bok, szerokość × bok, grubość × bok, σ).
//
// STYL 5 (runda 5, domyślny na stronie; ?zlom=4 — runda 4): sterta tarana z DUŻYCH POGIĘTYCH ARKUSZY:
//  - STAŁY PODZIAŁ siatki na prostokąty 1×2, 2×2, 1×3, 2×3 komórek (`_podzial`, hasz bloków 6 × 6 i 3 × 2): zgnieciona
//    komórka dołącza do FORMUJĄCEGO SIĘ arkusza swojego prostokąta (członek — `lider` = numer lidera) albo zaczyna nowy
//    (lider = pierwsza zgnieciona komórka prostokąta). Arkusz WSTAJE (`tStart`), gdy zgnieciona jest większa część jego
//    komórek albo po `czekaj5` s; komórki prostokąta zgniecione później tworzą własny, mniejszy arkusz (resztkę). Członek
//    jedzie w ramie lidera: podpora, kierunek i odstęp lidera, własne przejście (Δ, V) tylko od miejsca sprzed śmierci do
//    miejsca w ramie lidera (bez skoku), bez własnej płyty i bez miejsca w kolumnie;
//  - rama arkusza (shader `ramaArkusza`): oś wzdłuż kierunku zgniotu przyciągniętego do osi siatki, prostokąt arkusza
//    (wiersz 8: uMin, uMax, wMin, wMax względem środka lidera), pochylenie, 1–2 załamania, skręcenie, grubość, σ
//    (wiersze 5–7); pokład każdej komórki leży na arkuszu w swoim miejscu prostokąta (ciągły przez granice komórek);
//  - KRA (`_ulozArkusze5`): głębokość arkusza w stercie = liczba nowszych arkuszy, które zachodzą na niego w poprzek
//    czoła i leżą blisko w głąb (najnowszy przy czole, starsze głębiej i stromiej, od `arkWidac5` — pod stertą);
//    głębokość sterty ograniczona żywym kadłubem za podporą (`_glebiaKolumny5`) — nic nie wisi nad pustką;
//  - NADMIAR: arkusz, który wstaje przy pełnej stercie (`pelny5` arkuszy zachodzących na niego) albo nad płytkim żywym
//    kadłubem, ODLATUJE w układzie OKRĘTU (rysuje się dalej w kopii ciała podpory — idzie za raną ofiary): odlot
//    `vBok5…vBok5Max` j/s w bok wzdłuż czoła ku żywej masie ofiary i trochę w głąb, lekko w górę, gaśnie (`lot5`) — wiersze
//    10–11: (v, k), (ω, t0).
// Wiersze 8–11 bufora złomu (styl 5; style 1–4 ich nie czytają): (uMin, uMax, wMin, wMax), (lider, 0, 0, tStart lidera),
// (vx, vy, vz, k odlotu), (ωx, ωy, ωz, t0 odlotu); wiersze 5–7 lidera: (θ środka, θ czoła, θ głębi, ψ), (ρ, φ1, f1, φ2),
// (f2, τ skręcenia, grubość × bok, σ).

/** Losy zabitej komórki (wiersz 3 bufora stanu, `.y`). */
import { pozaStartuObrazu } from './gladko.js';

export const LOS = Object.freeze({ PLATKI: 0, ZLOM: 1, BRYLA: 2, BRYLA_ZE_ZLOMU: 3, BRAK: 4 });

/** Nastawy złomu (jednostki: komórki, j., s, j/s, rad/s). Czasy przejść i kształt zgniotu — `NASTAWY_ZYWE` w materialy.js. */
export const NASTAWY_ZLOMU = Object.freeze({
  grubosc: 0.2,          // grubość warstwy złomu na zgniecioną komórkę [× bok komórki]
  zasieg: 6,             // komórek — najdalsza podpora wzdłuż kierunku zgniotu (dalej: bryła)
  kopMin: 12,            // j/s — wolniejszy węzeł nie wyznacza kierunku zgniotu sam (domieszka kierunku ku żywej masie)
  brylaCel: 4.5,         // średnia liczba komórek w bryle (zdarzenie większe niż `brylaMax` dzieli się na ~n / cel brył)
  brylaMax: 6,           // składowa do tylu komórek = jedna bryła
  platki: 0.1,           // udział komórek zdarzenia BRONI jako płatki (brzeg krateru; zdarzenie ≥ `platkiOd` komórek)
  platkiOd: 8,
  budzetKomorek: 520,    // komórek w żywych bryłach na okręt (ponad — znikają najstarsze, tylko poza kadrem)
  brylyMax: 512,         // pozycji w tabeli brył na okręt
  pedBroni: 0.55,        // część pędu broni komórki, którą dostaje bryła (× 1 / √n — większa wolniej; 0,3 — bryły
                         //   wisiały w dziurze przez pierwszą sekundę)
  vMin: 14, vMax: 150,   // j/s — prędkość bryły względem ruchu ciała (broń)
  dryf: 6,               // j/s — dryf bryły rozdarcia / stosu ponad prędkość czoła (+ do 12 z haszu)
  obrot: 1.1,            // rad/s — obrót bryły o promieniu 16 j. (∝ 16 / R, ograniczone)
  // — styl 2 (runda 2)
  grubosc2: 0.22,        // grubość warstwy stosu [× bok komórki], dopóki stos nie przekroczy `stosMax`
  stosMax: 0.8,          // najgrubszy stos [× bok komórki] (więcej warstw — cieńsze)
  wcisk: 0.15,           // ściana stosu wchodzi tyle [× bok] w żywą komórkę podpory (stos nie wystaje w dziób taranującego)
  vPrzejscia: 45,        // j/s — prędkość startu nowej warstwy bez historii wgnieceń (pęd węzła względem ciała, ograniczony)
  odrzut: 95,            // j/s — odrzut bryły broni na starcie (gaśnie e^(−k t)), × (0,7…1,3) z haszu; rozdarcie — ×0,45
  odrzutTempo: 7,        // 1/s — k odrzutu i rozchylenia
  rozchyl: 0.55,         // rad — rozchylenie bryły (obrót wokół stycznej do krateru) × (0,6…1,2) z haszu
  obrotGora: 0.3,        // mnożnik obrotu górnej bryły (płyta pokładu dłużej pokazuje lico — przy 0,6 po 10 s
                         //   większość płyt stała bokiem albo tyłem do słońca)
  obrotDol: 0.5,         // …dolnej bryły
  dolBok: 0.4,           // dolna bryła: udział ruchu w bok (odrzut i dryf) — zostaje pod kadłubem, w jego cieniu nie wylatuje
                         //   ciemnym kawałkiem w kadr
  pasKratownicy: 12,     // j. — pas kratownicy pod pokładem, który leci z górną bryłą (zT = zPokładu − pas)
  platki2: 0,            // udział płatków w zdarzeniu broni w stylu 2 (0 — brzeg krateru też idzie w bryły)
  wrakSciany: 80,        // komórek: wrak co najmniej taki zabiera wnętrze przyciśnięte do swojej ściany; mniejszy je odpina
  // — styl 3 (runda 3)
  grubosc3: 0.3,         // grubość warstwy sterty tarana [× bok], dopóki sterta nie przekroczy `stosMax3`
  stosMax3: 2.0,         // najgłębsza sterta [× bok] (za ścianą, po stronie ofiary)
  wcisk3: 0.08,          // czoło sterty tyle [× bok] za ścianą podpory (dziób taranującego zostaje wolny)
  dolBok3: 1.3,          // dolna bryła: udział ruchu w bok (wychodzi spod kadłuba, z jego cienia)
  dolDol3: 0.5,          // …i mnożnik ruchu w dół
  pokladMin: 0.2,        // komórka z mniejszym pokryciem płytami pokładu: kratownica nie leci z górną bryłą (pusta rama)
  budzetKomorek3: 900,   // budżet komórek w żywych bryłach (styl 3)
  // — styl 4 (runda 4): sterta z grubych płyt
  stos4: 2.0,            // głębokość widocznej sterty płyt [× bok] (za ścianą, po stronie ofiary)
  plytWidac4: 5,         // płyt na wierzchu kolumny (starsze idą w głąb i toną pod stertę)
  delta4: 0.06,          // głębokość pierwszej płyty od czoła sterty [× bok]
  wcisk4: 0.06,          // czoło sterty tyle [× bok] za ścianą podpory
  pelny4: 3,             // kolumna z tyloma płytami jest pełna: część kolejnych komórek odlatuje jako bryły
  nadmiar4: 0.6,         // …udział z haszu
  vBok4: 20, vBok4Max: 60,   // j/s — prędkość bryły nadmiaru w bok (wzdłuż czoła styku), ponad prędkość komórki
  wznos4: 0.45,          // pionowa składowa ruchu bryły nadmiaru (× prędkość w bok; znak z haszu)
  obrot4: 0.45,          // rad/s — najszybszy obrót bryły nadmiaru (wolny)
  droga4: 1800,          // j. — ruch okrętów w miejscu styku wygasa w bryle nadmiaru jak hamowanie okrętów po taranie (pilot
                         //   NPC: ~1800–2000 j. od styku do zatrzymania) — chmura płyt zostaje przy wrakach, nie odlatuje
  // — styl 5 (runda 5): sterta z DUŻYCH POGIĘTYCH ARKUSZY (kilka komórek jednego prostokąta stałego podziału)
  stos5: 2.4,            // głębokość widocznej sterty arkuszy [× bok] (za ścianą, po stronie ofiary)
  arkWidac5: 2,          // arkuszy zachodzących na siebie na wierzchu (starsze idą w głąb i toną pod stertę)
  czekaj5: 0.2,          // s — arkusz czeka na resztę komórek prostokąta najwyżej tyle, potem wstaje z tym, co ma
  wys5: 1.0,             // [× bok] — najwyższy punkt pierwszego odcinka arkusza nad pokładem (kąt pochylenia ograniczony)
  pelny5: 2,             // tyle arkuszy zachodzi już na nowy — sterta pełna: nowy arkusz odlatuje (z haszu `nadmiar5`)
  nadmiar5: 0.3,
  plytko5: 1.2,          // [× bok] — płytszy żywy kadłub za podporą: nowy arkusz odlatuje (nie wisi nad pustką)
  vBok5: 20, vBok5Max: 60,   // j/s — odlot arkusza nadmiaru w bok (wzdłuż czoła, ku żywej masie ofiary)
  wGlab5: 0.35,          // …i w głąb ofiary (nad jej pokład, z dala od taranującego) — udział kierunku
  wznos5: 0.22,          // pionowa składowa odlotu (× prędkość w bok; 80% w górę)
  obrot5: 0.4,           // rad/s — najszybszy obrót arkusza nadmiaru
  lot5: 0.25,            // 1/s — odlot i obrót gasną: droga ≈ v (1/k − ¼), po 10 s ~8% prędkości
  // — styl 6: ZŁOM W PEŁNYM 3D (to, co się odrywa, leci jak w próżni: stała prędkość i obrót, bez gaśnięcia)
  wyrzut6: 0.26,         // wyrzut = wyrzut6 × energia zderzenia [j/s] / √(komórek kawałka) — małe szybko, duże wolno;
                         //   energia = prędkość wciskania metalu w styku (|kop| — ≈ prędkość względna), broń — pęd broni
  e6Min: 40,             // j/s — najmniejsza energia (rozdarcie bez wciskania, bryła bez pędu)
  v6Min: 10, v6Max: 340, // j/s — granice wyrzutu
  zewn6: 1.0,            // waga kierunku „na zewnątrz od żywej masy” w kierunku wyrzutu
  ud6: 0.7,              // …kierunku uderzenia (pęd broni / kierunek wciskania — kawałki taranowanego lecą z taranem)
  kula6: 0.9,            // …losowego kierunku z pełnej kuli (rozrzut w bryle kąta)
  pion6: 0.75,           // …pionu: górna bryła w górę, dolna w dół, pozostałe — 55% w górę, 45% w dół
  ped6: 0.5,             // nadmiar sterty (podpora żywa): część prędkości wciskania, którą zabiera kawałek (pęd tarana)
  obrot6: 1.5,           // rad/s — koziołkowanie kawałka o promieniu 16 j. (∝ 16 / R, oś z pełnej kuli)
  // — styl 6 z MAŁYMI ODŁAMAMI (`maleOdlamy`): głębia czytelna pod kątem 40° (wyrzut ~100 j/s ginął w prędkości okrętu,
  //   obrót raz na 6–20 s czytał się jak bezruch)
  pion6m: 1.6,           // …waga pionu w kierunku wyrzutu (styl 6: 0,75)
  vz6m: 0.7,             // najmniejszy udział pionu w kierunku wyrzutu (|sin| kąta nad płaszczyzną gry)
  v6MinM: 45,            // j/s — najmniejszy wyrzut (styl 6: 10)
  obrot6m: 3.2,          // rad/s — koziołkowanie (∝ 16 / R w granicach 0,45…2; obrót w ~1–4 s)
});

export const T_PRZEJSCIA = 0.2;   // s — przesunięcie warstwy złomu (ta sama liczba co `zlomPrzesun` w NASTAWY_ZYWE)
/** vec4 na komórkę w buforze złomu i na bryłę w tabeli brył (`obraz/materialy.js` czyta te same stałe). */
export const WIERSZE_ZLOMU = 12;
export const WIERSZE_BRYLY = 8;
/** Kody warstw siatek dla shadera (`userData.s3dWarstwa`): powłoka (0–2) i wnętrze (3–5). */
export const KOD_WARSTWY = Object.freeze({ pancerz: 0, detal: 1, emisja: 2, szkielet: 3, systemy: 4, rdzen: 5 });

/**
 * Przejście warstwy stylu 2 (Hermite) w chwili t: przesunięcie i jego prędkość → out [ox, oy, vx, vy]. Ten sam wzór
 * liczy shader (`zlomWierzcholka2`) i pomiar płynności strony.
 */
export function przejscie2(dX, dY, vX, vY, tR, t, out) {
  const T = T_PRZEJSCIA, tr = t - tR;
  if (tr <= 0) { out[0] = dX + vX * tr; out[1] = dY + vY * tr; out[2] = vX; out[3] = vY; return out; }
  if (tr >= T) { out[0] = 0; out[1] = 0; out[2] = 0; out[3] = 0; return out; }
  const s = tr / T, s2 = s * s, s3 = s2 * s;
  const h00 = 2 * s3 - 3 * s2 + 1, h10 = s3 - 2 * s2 + s;
  const d00 = (6 * s2 - 6 * s) / T, d10 = 3 * s2 - 4 * s + 1;
  out[0] = dX * h00 + vX * T * h10; out[1] = dY * h00 + vY * T * h10;
  out[2] = dX * d00 + vX * d10; out[3] = dY * d00 + vY * d10;
  return out;
}

/** Hasz liczby całkowitej → [0, 1). */
function hasz(k, s) {
  let h = (k * 374761393 + s * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const gladki = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

export class ZlomOkretu {
  /**
   * @param {{ siatka: { nx: number, ny: number, cs: number, X0: number, Y0: number }, trojkaty?: ArrayLike<number>,
   *   zMin?: ArrayLike<number>, zMax?: ArrayLike<number>, zPokladu?: ArrayLike<number>, zDna?: ArrayLike<number>,
   *   bazaBryl?: number, wlaczony?: boolean, styl?: number, nastawy?: object }} o
   *   siatka — siatka OBRAZU; trojkaty / zMin / zMax — na komórkę: trójkąty geometrii nad nią i zakres wysokości (środek
   *   i promień bryły); zPokladu / zDna — najwyższy i najniższy środek trójkąta PANCERZA nad komórką (styl 2: podział
   *   bryły po wysokości; brak — z zMin / zMax); bazaBryl — pierwsza pozycja okrętu w tabeli brył (dwa okręty dzielą
   *   tabelę); styl — 1 (runda 1) albo 2 (runda 2, domyślnie)
   */
  constructor(o) {
    const s = o.siatka;
    this.nx = s.nx; this.ny = s.ny; this.cs = s.cs; this.X0 = s.X0; this.Y0 = s.Y0;
    const N = this.N = s.nx * s.ny;
    this.wlaczony = o.wlaczony !== false;
    this.styl = o.styl === 1 ? 1 : o.styl === 3 ? 3 : o.styl === 4 ? 4 : o.styl === 5 || o.styl === 6 ? 5 : 2;
    /**
     * STYL 6 (`lot3d`): wszystko jak w stylu 5 (`styl` = 5 — sterta, arkusze, bufory i shader co do wartości), ale ruch
     * tego, co się ODRYWA, jest ruchem w próżni w pełnym 3D (`_lot6`): bryły broni i rozdarcia, stosy bez podpory i arkusze
     * NADMIARU — te ostatnie odrywają się od razu jako bryły (świat, nie układ ofiary; `_oderwij6`).
     */
    this.lot3d = o.styl === 6;
    this._zywa6 = false;     // styl 6: trwa oderwanie nadmiaru (podpora żywa) — `_lot6` dokłada pęd wciskania
    /**
     * Styl 6: ENERGIA STYKU [j/s] — prędkość względna okrętów w ostatnim styku (strona: szczyt gasnący ~1 s po styku,
     * 0 bez styku). Kawałki zgniotu i rozdarcia biorą większą z |kop| komórek i tej prędkości: okruchy pękającego kadłuba
     * (śmierć bez wciskania, kop = 0) dostają wyrzut z energii zderzenia, które je urwało.
     */
    this.energiaStyku = 0;
    /** Pole wgnieceń obrazu w trybie c1 (`HistoriaWgniecen` z `c1`): ściana jedzie tuż po kroku z prędkością S_{N−1} − S_{N−2}. */
    this.obrazC1 = !!o.obrazC1;
    /**
     * Wspólne jądro obrazu (`fizyka/gladko.js`, tryb `spline`; strona przełącza pole w biegu): pole wgnieceń obrazu z FIR2
     * + B-spline — prędkość ściany S_k − S_{k−1} = ½ (d_k − d_{k−2}) / dt (`_vSciany`), poza żywej podpory w chwili α = 0
     * ¼ P_{N−1} + ½ P_{N−2} + ¼ P_{N−3} (`_pozaZywej6`).
     */
    this.obrazSpline = !!o.obrazSpline;
    /**
     * MAŁE ODŁAMY JAKO KAWAŁKI 3D (styl 6; strona przełącza pole w biegu — `fizyka/styk.js`, `ustawMaleOdlamy`):
     * komórka zabita jako drobnica rozpadu (`StanCiala.odlam` — wyspa poniżej progu odłamu silnika) idzie w bryły jak
     * rozdarcie, ale bez ściany krateru (wnętrze leci z górną bryłą — odłam nie ma już kadłuba obok) i z prędkością
     * swojego węzła (ruch odłamu). Do tego kawałki 3D z mocniejszym pionem wyrzutu i szybszym koziołkowaniem
     * (`NASTAWY_ZLOMU`: `pion6m`, `vz6m`, `obrot6m`, `v6MinM`) — głębia czytelna pod kątem 40°. Wyłączone — co do bitu
     * jak styl 6.
     */
    this.maleOdlamy = !!o.maleOdlamy;
    this.n = { ...NASTAWY_ZLOMU, ...(o.nastawy || {}) };
    this.bazaBryl = o.bazaBryl | 0;
    this.trojkaty = o.trojkaty ? Float64Array.from(o.trojkaty) : new Float64Array(N).fill(1);
    this.zMin = o.zMin ? Float32Array.from(o.zMin) : new Float32Array(N).fill(-10);
    this.zMax = o.zMax ? Float32Array.from(o.zMax) : new Float32Array(N).fill(10);
    // styl 2: wysokość podziału bryły zS (górna / dolna) i dolna granica pasa kratownicy górnej bryły zT
    this.zS = new Float32Array(N); this.zT = new Float32Array(N);
    // styl 3: pokład i dno pancerza (koperta sterty), pokrycie płytami pokładu, znacznik maski komórek (wiersz 4)
    this.zP = new Float32Array(N); this.zD = new Float32Array(N);
    this.pokrycie = new Float32Array(N).fill(1); this.znacznik = new Float32Array(N);
    for (let k = 0; k < N; k++) {
      let lo = this.zMin[k], hi = this.zMax[k];
      if (!(hi >= lo)) { lo = -10; hi = 10; this.zMin[k] = lo; this.zMax[k] = hi; }
      const zp = o.zPokladu && Number.isFinite(o.zPokladu[k]) ? o.zPokladu[k] : hi;
      const zd = o.zDna && Number.isFinite(o.zDna[k]) ? o.zDna[k] : lo;
      this.zS[k] = zp - zd > 8 ? (zp + zd) * 0.5 : (lo + hi) * 0.5;
      this.zT[k] = Math.max(this.zS[k], zp - this.n.pasKratownicy);
      this.zP[k] = zp; this.zD[k] = zd;
      if (o.pokrycie && Number.isFinite(o.pokrycie[k])) this.pokrycie[k] = Math.max(0, Math.min(1, o.pokrycie[k]));
      else if (o.zPokladu && !Number.isFinite(o.zPokladu[k])) this.pokrycie[k] = 0;
      // styl 3: komórka prawie bez płyt pokładu — pas kratownicy nie leci z górną bryłą (pusta rama z cienkich linii)
      if (this.styl >= 3 && this.pokrycie[k] < this.n.pokladMin) this.zT[k] = 1e4;
    }
    // styl 4: chwila zgniotu (kolejność płyt w kolumnie) i parametry płyty (wiersze 5–7 bufora złomu)
    this.tZg = new Float32Array(N).fill(-1e9);
    /** Styl 4: komórka zgnieciona taranem, która odleciała jako bryła nadmiaru (miara „powierzchnia przed zderzeniem”). */
    this.zNadmiaru = new Uint8Array(N);
    this._dlStary = new Float32Array(N).fill(NaN); this._dvStary = new Float32Array(N);
    this.plyta = new Float32Array(N * 12);
    // — na komórkę
    this.los = new Uint8Array(N);
    this.podpora = new Int32Array(N).fill(-1);
    this.kierX = new Float32Array(N); this.kierY = new Float32Array(N);
    this.warstwa = new Float32Array(N);
    this.tR = new Float32Array(N).fill(-1e4);
    this.dX = new Float32Array(N); this.dY = new Float32Array(N);
    this.bryla = new Int32Array(N).fill(-1);
    // styl 2: prędkość przejścia, odstęp i grubość warstwy, bryła dolna komórki
    this.vX = new Float32Array(N); this.vY = new Float32Array(N);
    this.odstep = new Float32Array(N); this.grub = new Float32Array(N); this.stos = new Float32Array(N);
    this.brylaDol = new Int32Array(N).fill(-1);
    this.cialoSciany = new Int16Array(N).fill(-1);   // ciało podpory wnętrza bryły w chwili przypięcia do ściany
    // styl 5: arkusze — lider komórki, przesunięcie pasa w bok (e · eOff, stałe), chwile założenia i wstawania lidera,
    // prostokąt arkusza (uMin, uMax, wMin, wMax względem środka lidera), odlot nadmiaru (v, k, ω, t0), rezerwacje
    this.lider = new Int32Array(N).fill(-1);
    this.eOff = new Float32Array(N);
    this.tForm = new Float32Array(N);
    this.tStart = new Float32Array(N).fill(1e9);
    this.prost = new Float32Array(N * 4);
    this.lot = new Float32Array(N * 8);
    this.nadm5 = new Uint8Array(N);
    this._ark = new Int32Array(N).fill(-1);       // komórka → lider, który ją zarezerwował
    this._rez = new Int32Array(N * 6).fill(-1);   // lider → zarezerwowane komórki (do 6)
    this._rezIle = new Uint8Array(N);
    this._form = new Int32Array(N); this._ileForm = 0;   // liderzy w formowaniu
    this._nowa5 = new Uint8Array(N);
    // — bryły
    const M = this.M = this.n.brylyMax;
    this.b = {
      px: new Float32Array(M), py: new Float32Array(M), pz: new Float32Array(M), t0: new Float32Array(M),
      vx: new Float32Array(M), vy: new Float32Array(M), vz: new Float32Array(M),
      wx: new Float32Array(M), wy: new Float32Array(M), wz: new Float32Array(M),
      pc: new Float32Array(M), ps: new Float32Array(M), ptx: new Float32Array(M), pty: new Float32Array(M),
      r: new Float32Array(M), zywa: new Uint8Array(M), komorek: new Int32Array(M), trojkatow: new Float64Array(M),
      nr: new Int32Array(M), los: new Uint8Array(M),
      // styl 2: odrzut (v0, k), rozchylenie (oś × kąt), poprawka wgniecenia, para górna ↔ dolna, bryła dolna
      v0x: new Float32Array(M), v0y: new Float32Array(M), v0z: new Float32Array(M), k0: new Float32Array(M),
      ox: new Float32Array(M), oy: new Float32Array(M), oz: new Float32Array(M),
      cx: new Float32Array(M), cy: new Float32Array(M),
      para: new Int32Array(M).fill(-1), dolna: new Uint8Array(M),
    };
    this._p4 = [0, 0, 0, 0];
    this._nrBryly = 0;
    /** Odbicia kawałków (`fizyka/odbicia.js`): licznik przepisanych wierszy tabeli brył i ich zakres (do wysyłki). */
    this.wersjaBryl = 0; this._bZm0 = Infinity; this._bZm1 = -1;
    // — robocze (bez alokacji w klatce)
    this._grupa = new Int32Array(N).fill(-1);
    this._kolejka = new Int32Array(N);
    this._region = new Int32Array(N).fill(-1);
    this._staryX = new Float32Array(N); this._staryY = new Float32Array(N);
    this._ruszona = new Uint8Array(N);
    this._podporyZm = new Uint8Array(N);
    this._lista = new Int32Array(N);
    /** Rośnie przy każdej zmianie losów, podpór, warstw albo tabeli brył (obraz przepisuje bufory i zakresy). */
    this.wersja = 0;
    this.licz = { zlom: 0, bryly: 0, brylyZeZlomu: 0, platki: 0, usuniete: 0, przeniesienia: 0 };
  }

  /** Nowe ciało (reset sceny): wszystko od zera. */
  reset() {
    this.los.fill(0); this.podpora.fill(-1); this.bryla.fill(-1); this.warstwa.fill(0); this.tR.fill(-1e4);
    this.dX.fill(0); this.dY.fill(0); this.kierX.fill(0); this.kierY.fill(0);
    this.vX.fill(0); this.vY.fill(0); this.odstep.fill(0); this.grub.fill(0); this.stos.fill(0); this.brylaDol.fill(-1); this.cialoSciany.fill(-1);
    this.tZg.fill(-1e9); this.plyta.fill(0); this.zNadmiaru.fill(0); this._dlStary.fill(NaN);
    this.lider.fill(-1); this.eOff.fill(0); this.tForm.fill(0); this.tStart.fill(1e9); this.prost.fill(0); this.lot.fill(0);
    this.nadm5.fill(0); this._ark.fill(-1); this._rez.fill(-1); this._rezIle.fill(0); this._ileForm = 0;
    this.b.zywa.fill(0); this.b.komorek.fill(0); this.b.trojkatow.fill(0);
    this.b.para.fill(-1); this.b.dolna.fill(0);
    this._nrBryly = 0;
    for (const k of Object.keys(this.licz)) this.licz[k] = 0;
    this.wersja++;
  }

  // ------------------------------------------------------------------------------------------------ geometria siatki

  _sx(k) { return this.X0 + ((k % this.nx) + 0.5) * this.cs; }
  _sy(k) { return this.Y0 + (Math.floor(k / this.nx) + 0.5) * this.cs; }
  _pod(x, y) {
    const ix = Math.floor((x - this.X0) / this.cs), iy = Math.floor((y - this.Y0) / this.cs);
    if (ix < 0 || iy < 0 || ix >= this.nx || iy >= this.ny) return -1;
    return ix + iy * this.nx;
  }

  /**
   * Podpora: pierwsza żywa komórka ciała `wl` (kod w `cialo`) od punktu (x, y) wzdłuż (dx, dy) — marsz co ½ komórki do
   * `ZASIEG` komórek, w każdym kroku oś i ±0,45 komórki w bok. −1 — brak.
   */
  _szukajPodpory(cialo, x, y, dx, dy, wl) {
    if (wl < 0) return -1;
    const cs = this.cs, ex = -dy, ey = dx, n = Math.ceil(this.n.zasieg * 2);
    for (let i = 1; i <= n; i++) {
      const t = i * 0.5 * cs, px = x + dx * t, py = y + dy * t;
      for (let b = 0; b < 3; b++) {
        const o = b === 0 ? 0 : (b === 1 ? 0.45 : -0.45) * cs;
        const c = this._pod(px + ex * o, py + ey * o);
        if (c >= 0 && cialo[c] === wl) return c;
      }
    }
    return -1;
  }

  /** Środek żywej masy ciała `wl` w promieniu `r` komórek wokół (x, y) (układ okrętu) → [sx, sy, ile]. */
  _zywaMasa(cialo, x, y, r, wl, out) {
    const cs = this.cs;
    const i0 = Math.max(0, Math.floor((x - this.X0) / cs - r)), i1 = Math.min(this.nx - 1, Math.floor((x - this.X0) / cs + r));
    const j0 = Math.max(0, Math.floor((y - this.Y0) / cs - r)), j1 = Math.min(this.ny - 1, Math.floor((y - this.Y0) / cs + r));
    let sx = 0, sy = 0, n = 0;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const c = i + j * this.nx, v = cialo[c];
      if (v < 0 || (wl >= 0 && v !== wl)) continue;
      const cx = this.X0 + (i + 0.5) * cs, cy = this.Y0 + (j + 0.5) * cs;
      const dx = cx - x, dy = cy - y;
      if (dx * dx + dy * dy > r * r * cs * cs) continue;
      sx += cx; sy += cy; n++;
    }
    out[0] = n ? sx / n : x; out[1] = n ? sy / n : y; out[2] = n;
    return out;
  }

  /** Środek warstwy złomu komórki k (układ okrętu) przy wgnieceniu podpory (wx, wy) → out [x, y]. */
  srodekWarstwy(k, wx, wy, out) {
    const s = this.podpora[k], cs = this.cs, dx = this.kierX[k], dy = this.kierY[k];
    const off = this.styl >= 2 ? this.odstep[k] : cs * 0.5 + this.n.grubosc * cs * (this.warstwa[k] + 0.5);
    out[0] = this._sx(s) + wx - dx * off;
    out[1] = this._sy(s) + wy - dy * off;
    // styl 5: stałe przesunięcie pasa arkusza w bok (e = (−dy, dx)); inne style — eOff = 0
    if (this.styl === 5) { const eo = this.eOff[k]; out[0] -= dy * eo; out[1] += dx * eo; }
    return out;
  }

  /**
   * Styl 2: miejsce warstwy k w chwili `t` RAZEM z przejściem (podpora z wgnieceniem (wx, wy)) → out [x, y, vx, vy]
   * (prędkość przejścia; ruch podpory nie wchodzi).
   */
  miejsceWarstwy2(k, wx, wy, t, out) {
    this.srodekWarstwy(k, wx, wy, out);
    const p = przejscie2(this.dX[k], this.dY[k], this.vX[k], this.vY[k], this.tR[k], t, this._p4);
    out[0] += p[0]; out[1] += p[1]; out[2] = p[2]; out[3] = p[3];
    return out;
  }

  /** Czy komórka k leży w stosie przy ścianie (złom tarana; styl 2 — także wnętrze bryły z podporą). */
  wStosie(k) {
    const l = this.los[k];
    return l === LOS.ZLOM || (this.styl >= 2 && l === LOS.BRYLA && this.podpora[k] >= 0);
  }

  /**
   * Wgniecenie komórki c: z pola OBRAZU podanego do `aktualizuj` (to, z którym shader rysował ostatnią klatkę — także
   * komórka zabita w tym kroku ma tam jeszcze swoje), a bez niego — ze stanu (żywa — bieżące, martwa — sprzed śmierci).
   * `surowe` — zawsze ze stanu (martwa podpora bryły ze stosu: bufor stanu ma dla martwej przesunOst).
   */
  _wgn(st, c, out, surowe = false) {
    const p = !surowe && this._wgnObraz ? this._wgnObraz : (st.cialo[c] >= 0 ? st.przesun : st.przesunOst);
    out[0] = p[c * 2]; out[1] = p[c * 2 + 1];
    return out;
  }

  // ------------------------------------------------------------------------------------------------------- zdarzenia

  /**
   * Nowe śmierci od poprzedniego `stan()` (wołać po KAŻDYM `stan()` / `przelicz()` — lista `noweSmierci` żyje do
   * następnego wołania). Zwraca true, gdy coś się zmieniło.
   * @param {object} st  StanCiala (siatka obrazu) z polami złomu (przyczyna, kop, ped, wlasciciel)
   * @param {Float32Array | null} [wgnObrazu]  pole wgnieceń OBRAZU z ostatniej klatki (`fizyka/gladko.js`, przed
   *   zmieszaniem nowego kroku): stare miejsca warstw i przejścia liczone z tego, co było narysowane — bez skoku
   */
  aktualizuj(st, wgnObrazu = null, tObrazu = NaN) {
    // styl 2: historia wgnieceń (5 kroków) do prędkości ścian w obrazie — także w krokach bez śmierci
    if (this.wlaczony && this.styl >= 2 && wgnObrazu) this._zapiszHistorie(st);
    // styl 2: mapa ciał się zmieniła (rozpad na wraki) — wnętrze przy ścianie, która przeszła do innego ciała, odpina się
    let odpiete = false;
    if (this.wlaczony && this.styl >= 2 && st.wersja !== this._wersjaMapy) { this._wersjaMapy = st.wersja; odpiete = this._odepnijWnetrze(st); }
    // styl 5: arkusze w formowaniu wstają po `czekaj5` także w krokach bez śmierci
    if (this.wlaczony && this.styl === 5 && this._ileForm > 0 && !(st.liczbaNowych > 0)) {
      if (this._czekaj5(st, wgnObrazu, tObrazu)) return true;
    }
    if (!this.wlaczony || !(st.liczbaNowych > 0)) { if (odpiete) this.wersja++; return odpiete; }
    if (this.styl >= 2) return this._aktualizuj2(st, wgnObrazu, tObrazu);
    this._wgnObraz = wgnObrazu && wgnObrazu.length >= this.N * 2 ? wgnObrazu : null;
    const N = this.N, cs = this.cs, nZ = this.n;
    const przy = st.przyczyna, kop = st.kop, wl = st.wlasciciel, sm = st.smierc, sp = st.smiercPoza;
    let teraz = -1e9;
    for (let q = 0; q < st.liczbaNowych; q++) { const k = st.noweSmierci[q]; if (sm[k * 4] > teraz) teraz = sm[k * 4]; }
    const _w = this._w || (this._w = [0, 0, 0]);
    this._ruszona.fill(0);
    this._podporyZm.fill(0);
    // grupy zdarzenia: komórki na bryły (−1 — nie), wg rodzaju: 0 broń, 1 rozdarcie / zgniot bez podpory
    const grupa = this._grupa;
    let ileGrupy = 0;
    // — 1. zgniot: kierunek i podpora
    for (let q = 0; q < st.liczbaNowych; q++) {
      const k = st.noweSmierci[q];
      this.bryla[k] = -1; this.podpora[k] = -1;
      const p = przy ? przy[k] : 2;
      if (p !== 1) { grupa[k] = p === 2 ? 0 : 1; this._lista[ileGrupy++] = k; continue; }
      const x = this._sx(k), y = this._sy(k), wk = wl ? wl[k] : -1;
      // kierunek zgniotu: pęd węzła względem ciała (świat → układ okrętu przez obrót pozy śmierci) + domieszka ku żywej masie
      const c = sp[k * 4], s = sp[k * 4 + 1], l = Math.sqrt(c * c + s * s) || 1, cn = c / l, sn = s / l;
      const kx = kop ? kop[k * 3] : 0, ky = kop ? kop[k * 3 + 1] : 0;
      let ux = cn * kx + sn * ky, uy = -sn * kx + cn * ky;
      const v = Math.sqrt(ux * ux + uy * uy);
      this._zywaMasa(st.cialo, x, y, 3, wk, _w);
      let mx = _w[0] - x, my = _w[1] - y;
      const ml = Math.sqrt(mx * mx + my * my);
      if (ml > 1e-6) { mx /= ml; my /= ml; } else { mx = 0; my = 0; }
      const a = Math.min(1, v / Math.max(nZ.kopMin * 5, 1e-6));
      if (v > 1e-6) { ux /= v; uy /= v; }
      let dx = ux * a + mx * (0.4 + (1 - a)), dy = uy * a + my * (0.4 + (1 - a));
      const dl = Math.sqrt(dx * dx + dy * dy);
      let pod = -1;
      if (dl > 1e-6) {
        dx /= dl; dy /= dl;
        pod = this._szukajPodpory(st.cialo, x, y, dx, dy, wk);
        if (pod < 0 && ml > 1e-6) { dx = mx; dy = my; pod = this._szukajPodpory(st.cialo, x, y, dx, dy, wk); }
      }
      if (pod < 0) { grupa[k] = 1; this._lista[ileGrupy++] = k; continue; }
      // stare miejsce warstwy = komórka z wgnieceniem sprzed śmierci (z pola obrazu — tak, jak była narysowana)
      this._wgn(st, k, _w);
      this._staryX[k] = x + _w[0]; this._staryY[k] = y + _w[1];
      this.los[k] = LOS.ZLOM; this.podpora[k] = pod; this.kierX[k] = dx; this.kierY[k] = dy; this.warstwa[k] = 0;
      this.dX[k] = 0; this.dY[k] = 0; this.tR[k] = teraz;
      this._ruszona[k] = 1; this._podporyZm[pod] = 1;
      this.licz.zlom++;
    }
    // — 2. złom, którego podpora zginęła: następna żywa za nią albo stos odpada jako bryła
    const sieroty = [];        // [stara podpora, komórki…] — stosy bez podpory
    let mapaSierot = null;
    for (let k = 0; k < N; k++) {
      if (this.los[k] !== LOS.ZLOM || this._ruszona[k]) continue;
      const s = this.podpora[k];
      if (s < 0 || st.cialo[s] >= 0) continue;
      // stare miejsce warstwy (z przesunięciem przejścia, które jeszcze trwa)
      this._wgn(st, s, _w);
      this.srodekWarstwy(k, _w[0], _w[1], _w);
      const b = 1 - gladki((teraz - this.tR[k]) / T_PRZEJSCIA);
      this._staryX[k] = _w[0] + this.dX[k] * b; this._staryY[k] = _w[1] + this.dY[k] * b;
      const wS = wl ? wl[s] : -1;
      const nowa = this._szukajPodpory(st.cialo, this._sx(s), this._sy(s), this.kierX[k], this.kierY[k], wS);
      if (nowa >= 0) {
        this.podpora[k] = nowa; this._ruszona[k] = 1; this._podporyZm[nowa] = 1; this.licz.przeniesienia++;
        continue;
      }
      if (!mapaSierot) mapaSierot = new Map();
      let g = mapaSierot.get(s);
      if (!g) { g = [s]; mapaSierot.set(s, g); sieroty.push(g); }
      g.push(k);
    }
    // — 3. stosy podpór, które coś dostały: kolejność warstw (najbliższa podporze — 0) i przejścia
    for (let s = 0; s < N; s++) {
      if (!this._podporyZm[s]) continue;
      let n = 0;
      for (let k = 0; k < N; k++) if (this.los[k] === LOS.ZLOM && this.podpora[k] === s) this._kolejka[n++] = k;
      const sx = this._sx(s), sy = this._sy(s);
      // sortowanie przez wstawianie po odległości od podpory wzdłuż własnego kierunku (stosy są krótkie)
      for (let i = 1; i < n; i++) {
        const k = this._kolejka[i], dk = (this._sx(k) - sx) * this.kierX[k] + (this._sy(k) - sy) * this.kierY[k];
        let j = i - 1;
        while (j >= 0) {
          const q = this._kolejka[j], dq = (this._sx(q) - sx) * this.kierX[q] + (this._sy(q) - sy) * this.kierY[q];
          if (dq >= dk) break;
          this._kolejka[j + 1] = q; j--;
        }
        this._kolejka[j + 1] = k;
      }
      this._wgn(st, s, _w);
      const wx = _w[0], wy = _w[1];
      for (let i = 0; i < n; i++) {
        const k = this._kolejka[i];
        if (!this._ruszona[k]) {
          if (this.warstwa[k] === i) continue;        // ta sama podpora i warstwa — bez ruchu
          // tylko nowa warstwa: stare miejsce = obecne (z trwającym przejściem)
          this.srodekWarstwy(k, wx, wy, _w);
          const b = 1 - gladki((teraz - this.tR[k]) / T_PRZEJSCIA);
          this._staryX[k] = _w[0] + this.dX[k] * b; this._staryY[k] = _w[1] + this.dY[k] * b;
        }
        this.warstwa[k] = i;
        this.srodekWarstwy(k, wx, wy, _w);
        this.dX[k] = this._staryX[k] - _w[0]; this.dY[k] = this._staryY[k] - _w[1];
        this.tR[k] = teraz;
      }
    }
    // — 4. bryły: broń, rozdarcie, zgniot bez podpory (podział zdarzenia) i stosy bez podpory
    if (ileGrupy > 0) this._brylyZdarzenia(st, ileGrupy, teraz);
    for (const g of sieroty) this._brylaZeStosu(st, g, teraz);
    for (let q = 0; q < ileGrupy; q++) grupa[this._lista[q]] = -1;
    this._wgnObraz = null;
    this.wersja++;
    return true;
  }

  /**
   * Styl 2: wnętrze bryły przypięte do ściany, której komórka jest dziś w innym ciele niż w chwili przypięcia (okręt
   * rozpadł się na wraki), leci dalej z górną bryłą swojej komórki — inaczej mały wrak ciągnąłby zakres kolumn swojej
   * kopii przez cały krater (kopie wraków rysowały 5 × więcej trójkątów). Zwraca true, gdy coś odpięło.
   */
  _odepnijWnetrze(st) {
    let ile = 0;
    this._zakresyKolumn(st);
    const nx = this.nx;
    for (let k = 0; k < this.N; k++) {
      if (this.los[k] !== LOS.BRYLA) continue;
      const s = this.podpora[k];
      if (s < 0 || this.cialoSciany[k] < 0) continue;
      const c = st.cialo[s];
      // duży kawałek (np. rufa po cięciu) zabiera swój złom ze sobą; mały wrak — nie; i nigdy poza kolumnami ciała ściany
      // (kopia rysuje zakres kolumn swojego ciała — złom spoza niego poszerzałby rysunek całego okrętu)
      const ix = k % nx;
      const pozaKolumnami = c >= 0 && (ix < this._ixMin[c] - 1 || ix > this._ixMax[c] + 1);   // ±1 kolumna zapasu (ściana na skraju ciała)
      if (c >= 0 && (pozaKolumnami || (c !== this.cialoSciany[k] && !(st.ciala[c] && st.ciala[c].zywe >= this.n.wrakSciany)))) { this.podpora[k] = -1; ile++; }
    }
    if (ile) this.licz.wnetrzeZeSciany = (this.licz.wnetrzeZeSciany || 0) + ile;
    return ile > 0;
  }

  /** Kolumny (ix) żywych komórek każdego ciała → `_ixMin` / `_ixMax` (to samo, co obraz bierze na zakres kopii ciała). */
  _zakresyKolumn(st) {
    const L = Math.max(1, st.liczbaCial | 0);
    if (!this._ixMin || this._ixMin.length < L) { this._ixMin = new Int16Array(Math.max(64, L * 2)); this._ixMax = new Int16Array(Math.max(64, L * 2)); }
    this._ixMin.fill(32767, 0, L); this._ixMax.fill(-1, 0, L);
    const nx = this.nx, c = st.cialo;
    for (let k = 0; k < this.N; k++) {
      const b = c[k];
      if (b < 0 || b >= L) continue;
      const ix = k % nx;
      if (ix < this._ixMin[b]) this._ixMin[b] = ix;
      if (ix > this._ixMax[b]) this._ixMax[b] = ix;
    }
  }

  /**
   * Styl 2: historia pola wgnieceń stanu (pierścień 5 kroków; martwa komórka — ostatnie wgniecenie sprzed śmierci).
   * Obraz rysuje wgniecenia po filtrze FIR3 S_k = ¼ (d_k + 2 d_{k−1} + d_{k−2}) z interpolacją między krokami
   * (`fizyka/gladko.js`), więc ściana podpory jedzie w obrazie z prędkością (S_k − S_{k−1}) / dt.
   */
  _zapiszHistorie(st) {
    const N = this.N;
    if (!this._hist) { this._hist = [0, 1, 2, 3, 4].map(() => new Float32Array(N * 2)); this._histIle = 0; this._histI = 0; this._histDt = 1 / 60; this._histT = -1e9; }
    if (st.czas === this._histT) return;                 // ten sam stan (akcja bez kroku) — bez nowego wpisu
    if (st.czas > this._histT && this._histT > -1e8) this._histDt = Math.max(1e-3, st.czas - this._histT);
    this._histT = st.czas;
    this._histI = (this._histI + 1) % 5;
    const d = this._hist[this._histI], p = st.przesun, o = st.przesunOst, c = st.cialo;
    for (let k = 0; k < N; k++) {
      const src = c[k] >= 0 ? p : o;
      d[k * 2] = src[k * 2]; d[k * 2 + 1] = src[k * 2 + 1];
    }
    if (this._histIle < 5) this._histIle++;
  }

  /**
   * Prędkość ściany komórki c w obrazie (układ okrętu, j/s) → out [vx, vy]: `wstecz` 0 — w kroku, który się zaczyna
   * (S_N − S_{N−1}), 1 — w kroku, który się skończył (S_{N−1} − S_{N−2}). Bez pełnej historii — 0.
   */
  _vSciany(c, wstecz, out) {
    out[0] = 0; out[1] = 0;
    if (this.obrazSpline) {
      // wspólne jądro: S_k = ½ (d_k + d_{k−1}) → S_k − S_{k−1} = ½ (d_k − d_{k−2})
      if (!this._hist || this._histIle < 3 + wstecz) return out;
      const H = this._hist, i = this._histI;
      const a = H[(i - wstecz + 5) % 5], e = H[(i - wstecz + 3) % 5], s = 0.5 / this._histDt;
      out[0] = (a[c * 2] - e[c * 2]) * s;
      out[1] = (a[c * 2 + 1] - e[c * 2 + 1]) * s;
      return out;
    }
    if (!this._hist || this._histIle < 4 + wstecz) return out;
    const H = this._hist, i = this._histI;
    const a = H[(i - wstecz + 5) % 5], b = H[(i - wstecz + 4) % 5], e = H[(i - wstecz + 3) % 5], f = H[(i - wstecz + 2) % 5];
    const s = 0.25 / this._histDt;
    out[0] = (a[c * 2] + b[c * 2] - e[c * 2] - f[c * 2]) * s;
    out[1] = (a[c * 2 + 1] + b[c * 2 + 1] - e[c * 2 + 1] - f[c * 2 + 1]) * s;
    return out;
  }

  /** V przejścia po zmianie celu: V + (v ściany starej, krok miniony) − (v ściany nowej, krok zaczynany), ograniczone. */
  _vPrzejscia(vx, vy, stara, nowa, out) {
    const a = this._vSciany(stara, 1, this._va || (this._va = [0, 0]));
    const b = this._vSciany(nowa, this.obrazC1 || this.obrazSpline ? 1 : 0, this._vb || (this._vb = [0, 0]));
    let x = vx + a[0] - b[0], y = vy + a[1] - b[1];
    const l = Math.sqrt(x * x + y * y), m = 400;
    if (l > m) { x *= m / l; y *= m / l; }
    out[0] = x; out[1] = y;
    return out;
  }

  /**
   * STYL 2 — to samo co `aktualizuj` rundy 1, z różnicami: przejścia Hermite'a (stare miejsce I prędkość warstwy),
   * nowa warstwa startuje z prędkością węzła względem ciała, bryły zdarzeń dzielą się na górną i dolną, a wnętrze
   * zabitych komórek trafia do stosów przy ścianie krateru; stosy układa się PO bryłach (wnętrze dokłada warstwy).
   */
  _aktualizuj2(st, wgnObrazu, tObrazu) {
    this._wgnObraz = wgnObrazu && wgnObrazu.length >= this.N * 2 ? wgnObrazu : null;
    const N = this.N, nZ = this.n;
    const przy = st.przyczyna, kop = st.kop, wl = st.wlasciciel, sm = st.smierc, sp = st.smiercPoza;
    let teraz = -1e9;
    for (let q = 0; q < st.liczbaNowych; q++) { const k = st.noweSmierci[q]; if (sm[k * 4] > teraz) teraz = sm[k * 4]; }
    // chwila przejść: zegar obrazu OSTATNIEJ narysowanej klatki (stare miejsce i prędkość warstwy — dokładnie to, co było
    // na ekranie; śmierć ma czas kroku, a klatka szła kilka ms wcześniej — przy ścianie jadącej 250 j/s to 1 j. skoku)
    const tS = Number.isFinite(tObrazu) && tObrazu <= teraz + 0.05 ? tObrazu : teraz;
    this._tS = tS;
    const _w = this._w || (this._w = [0, 0, 0]);
    const _m = this._m || (this._m = [0, 0, 0, 0]);
    if (!this._staryVX) { this._staryVX = new Float32Array(N); this._staryVY = new Float32Array(N); }
    this._ruszona.fill(0);
    this._podporyZm.fill(0);
    const grupa = this._grupa;
    let ileGrupy = 0;
    // styl 4: liczba płyt w kolumnach (nadmiar pełnej kolumny odlatuje jako bryły) i lista komórek nadmiaru
    const styl4 = this.styl === 4;
    let ileNadmiaru = 0;
    if (styl4) {
      if (!this._ileStosu) { this._ileStosu = new Int32Array(N); this._nadmiar = new Int32Array(N); }
      this._ileStosu.fill(0);
      for (let k = 0; k < N; k++) if (this.los[k] === LOS.ZLOM && this.podpora[k] >= 0) this._ileStosu[this.podpora[k]]++;
    }
    // styl 5: komórki zgniecione w tym zdarzeniu (wolne do rezerwacji, dopóki nie przejdą kroku 1)
    const styl5 = this.styl === 5;
    const odl = this.maleOdlamy && st.odlam ? st.odlam : null;
    if (styl5) for (let q = 0; q < st.liczbaNowych; q++) { const k = st.noweSmierci[q]; if ((!przy || przy[k] === 1) && !(odl && odl[k])) this._nowa5[k] = 1; }
    // — 1. zgniot: kierunek i podpora (jak runda 1) + prędkość startu przejścia
    for (let q = 0; q < st.liczbaNowych; q++) {
      const k = st.noweSmierci[q];
      this.bryla[k] = -1; this.brylaDol[k] = -1; this.podpora[k] = -1;
      const p = przy ? przy[k] : 2;
      if (styl5) { this._nowa5[k] = 0; this.lider[k] = -1; this.nadm5[k] = 0; }
      // małe odłamy: drobnica rozpadu — własna grupa (2) brył, bez sterty i bez ściany krateru
      if (odl && odl[k]) { if (styl5) this._ark[k] = -1; grupa[k] = 2; this._lista[ileGrupy++] = k; continue; }
      if (p !== 1) { if (styl5) this._ark[k] = -1; grupa[k] = p === 2 ? 0 : 1; this._lista[ileGrupy++] = k; continue; }
      // styl 5: komórka z prostokąta arkusza, który się formuje — dołącza do niego (podpora i rama lidera)
      if (styl5) {
        const L = this._ark[k];
        if (L >= 0 && L !== k && this.lider[L] === L && this.tStart[L] > 1e8 && this.los[L] === LOS.ZLOM && this.podpora[L] >= 0 && (!wl || wl[k] === wl[L])) {
          this._dolacz5(st, k, L, tS);
          continue;
        }
        this._ark[k] = -1;
        // bez rezerwacji: sąsiad z arkusza w formowaniu, którego obrys z tą komórką mieści się w 2 × 3 — dołącza do niego
        const L2 = this._sasiedniArkusz5(st, k);
        if (L2 >= 0) { this._dolacz5(st, k, L2, tS); continue; }
      }
      const x = this._sx(k), y = this._sy(k), wk = wl ? wl[k] : -1;
      const c = sp[k * 4], s = sp[k * 4 + 1], l = Math.sqrt(c * c + s * s) || 1, cn = c / l, sn = s / l;
      const kx = kop ? kop[k * 3] : 0, ky = kop ? kop[k * 3 + 1] : 0;
      let ux = cn * kx + sn * ky, uy = -sn * kx + cn * ky;
      const v = Math.sqrt(ux * ux + uy * uy);
      const v0x = ux, v0y = uy;
      this._zywaMasa(st.cialo, x, y, 3, wk, _w);
      let mx = _w[0] - x, my = _w[1] - y;
      const ml = Math.sqrt(mx * mx + my * my);
      if (ml > 1e-6) { mx /= ml; my /= ml; } else { mx = 0; my = 0; }
      const a = Math.min(1, v / Math.max(nZ.kopMin * 5, 1e-6));
      if (v > 1e-6) { ux /= v; uy /= v; }
      let dx = ux * a + mx * (0.4 + (1 - a)), dy = uy * a + my * (0.4 + (1 - a));
      const dl = Math.sqrt(dx * dx + dy * dy);
      let pod = -1;
      if (dl > 1e-6) {
        dx /= dl; dy /= dl;
        pod = this._szukajPodpory(st.cialo, x, y, dx, dy, wk);
        if (pod < 0 && ml > 1e-6) { dx = mx; dy = my; pod = this._szukajPodpory(st.cialo, x, y, dx, dy, wk); }
      }
      if (pod < 0) { grupa[k] = 1; this._lista[ileGrupy++] = k; continue; }
      if (styl4) {
        // pełna kolumna: część komórek (hasz) odlatuje jako gruba płyta-bryła wzdłuż czoła (`_brylaNadmiaru`); kolumna
        // = płyty nowej podpory + stos samej zgniatanej komórki (był jej podporą — przejdzie dalej w kroku 2)
        if (this._ileStosu[pod] + this._ileStosu[k] >= nZ.pelny4 && hasz(k, 191) < nZ.nadmiar4) {
          this.kierX[k] = dx; this.kierY[k] = dy; this.podpora[k] = -1;
          this._nadmiar[ileNadmiaru++] = k;
          continue;
        }
        this._ileStosu[pod]++;
        this.tZg[k] = sm[k * 4];
        this._parametryPlyty(k);
      }
      this._wgn(st, k, _w);
      this._staryX[k] = x + _w[0]; this._staryY[k] = y + _w[1];
      // prędkość startu: komórka jechała w obrazie ze swoim wgnieceniem, cel (ściana podpory) jedzie z wgnieceniem
      // podpory — różnica; bez historii (obraz bez filtru) — pęd węzła względem ciała, ograniczony
      if (this._hist && this._histIle >= 5) {
        const vp = this._vPrzejscia(0, 0, k, pod, this._vc || (this._vc = [0, 0]));
        this._staryVX[k] = vp[0]; this._staryVY[k] = vp[1];
      } else {
        const vs = v > nZ.vPrzejscia ? nZ.vPrzejscia / v : 1;
        this._staryVX[k] = v0x * vs; this._staryVY[k] = v0y * vs;
      }
      this.los[k] = LOS.ZLOM; this.podpora[k] = pod; this.kierX[k] = dx; this.kierY[k] = dy; this.warstwa[k] = 0;
      this.odstep[k] = 0; this.grub[k] = 0;
      this.dX[k] = 0; this.dY[k] = 0; this.vX[k] = 0; this.vY[k] = 0; this.tR[k] = tS;
      this._ruszona[k] = 1;
      this.licz.zlom++;
      if (styl5) { this._nowyLider5(st, k, sm[k * 4], tS); continue; }
      this._podporyZm[pod] = 1;
    }
    // — 2. stosy, których podpora zginęła: następna żywa za nią albo (złom) stos odpada jako bryła
    const sieroty = [];
    let mapaSierot = null;
    for (let k = 0; k < N; k++) {
      if (!this.wStosie(k) || this._ruszona[k]) continue;
      // styl 5: członek arkusza idzie za liderem (podpora zsynchronizowana po kroku 4)
      if (styl5 && this.los[k] === LOS.ZLOM && this.lider[k] >= 0 && this.lider[k] !== k) continue;
      const s = this.podpora[k];
      if (s < 0) continue;
      if (st.cialo[s] >= 0) {
        // wnętrze bryły przy ścianie, której komórka przeszła do innego ciała (okręt się rozpadł): nie ciągnie za sobą
        // zakresu kopii małego wraku (koszt) — leci dalej z górną bryłą swojej komórki
        if (this.los[k] === LOS.BRYLA && this.cialoSciany[k] >= 0 && st.cialo[s] !== this.cialoSciany[k] && !(st.ciala[st.cialo[s]] && st.ciala[st.cialo[s]].zywe >= this.n.wrakSciany)) { this.podpora[k] = -1; this.licz.wnetrzeZeSciany = (this.licz.wnetrzeZeSciany || 0) + 1; }
        continue;
      }
      this._wgn(st, s, _w);
      this.miejsceWarstwy2(k, _w[0], _w[1], tS, _m);
      this._staryX[k] = _m[0]; this._staryY[k] = _m[1]; this._staryVX[k] = _m[2]; this._staryVY[k] = _m[3];
      // styl 4: głębokość płyty pokazana teraz, przy STAREJ podporze (ciągłość δ po przejściu — `_ulozStosy3`)
      if ((styl4 || styl5) && this.los[k] === LOS.ZLOM) {
        const f = this._zanik(k, tS);
        this._dlStary[k] = this.cs * (0.5 - nZ.wcisk4) + (_m[0] - this._sx(s) - _w[0]) * this.kierX[k] + (_m[1] - this._sy(s) - _w[1]) * this.kierY[k] + f[0];
        this._dvStary[k] = _m[2] * this.kierX[k] + _m[3] * this.kierY[k] + f[1];
      }
      const wS = wl ? wl[s] : -1;
      const nowa = this._szukajPodpory(st.cialo, this._sx(s), this._sy(s), this.kierX[k], this.kierY[k], wS);
      if (nowa >= 0) {
        // ciągłość prędkości w obrazie: stara ściana jechała inaczej niż nowa — różnica idzie do V przejścia
        const vp = this._vPrzejscia(_m[2], _m[3], s, nowa, this._vc || (this._vc = [0, 0]));
        this._staryVX[k] = vp[0]; this._staryVY[k] = vp[1];
        this.podpora[k] = nowa; this._ruszona[k] = 1; this._podporyZm[nowa] = 1; this.licz.przeniesienia++;
        continue;
      }
      if (this.los[k] === LOS.BRYLA) { this.podpora[k] = -1; continue; }   // wnętrze bryły bez ściany — leci z górną bryłą
      if (!mapaSierot) mapaSierot = new Map();
      let g = mapaSierot.get(s);
      if (!g) { g = [s]; mapaSierot.set(s, g); sieroty.push(g); }
      g.push(k);
    }
    // — 3. bryły zdarzeń (górna i dolna; wnętrze do stosów przy ścianie krateru) i stosy bez podpory
    if (ileGrupy > 0) this._brylyZdarzenia(st, ileGrupy, teraz);
    for (const g of sieroty) this._brylaZeStosu(st, g, teraz);
    // styl 4: nadmiar pełnych kolumn — bryły wzdłuż czoła styku
    for (let q = 0; q < ileNadmiaru; q++) this._brylaNadmiaru(st, this._nadmiar[q], teraz);
    // — 4. stosy podpór, które coś dostały: kolejność, grubość, odstępy i przejścia
    if (this.styl >= 3) this._ulozStosy3(st, tS); else this._ulozStosy2(st, tS);
    // styl 5: arkusze — wstawanie gotowych, sterta (kra), synchronizacja członków
    if (styl5) this._krok5(st, teraz, tS);
    for (let q = 0; q < ileGrupy; q++) grupa[this._lista[q]] = -1;
    this._wgnObraz = null;
    this.wersja++;
    return true;
  }

  /**
   * Styl 2: stosy podpór oznaczonych w `_podporyZm` — kolejność warstw (najbliższa podporze — 0), grubość warstwy
   * min(grubosc2, stosMax / n) × bok, odstęp środka warstwy od środka podpory, przejście Hermite'a od starego miejsca
   * (komórki ruszone w tym zdarzeniu — `_staryX…`, reszta stosu — miejsce i prędkość w chwili `teraz`).
   */
  _ulozStosy2(st, teraz) {
    const N = this.N, cs = this.cs, nZ = this.n;
    const _w = this._w, _m = this._m;
    for (let s = 0; s < N; s++) {
      if (!this._podporyZm[s]) continue;
      let n = 0;
      for (let k = 0; k < N; k++) if (this.podpora[k] === s && this.wStosie(k)) this._kolejka[n++] = k;
      const sx = this._sx(s), sy = this._sy(s);
      for (let i = 1; i < n; i++) {
        const k = this._kolejka[i], dk = (this._sx(k) - sx) * this.kierX[k] + (this._sy(k) - sy) * this.kierY[k];
        let j = i - 1;
        while (j >= 0) {
          const q = this._kolejka[j], dq = (this._sx(q) - sx) * this.kierX[q] + (this._sy(q) - sy) * this.kierY[q];
          if (dq >= dk) break;
          this._kolejka[j + 1] = q; j--;
        }
        this._kolejka[j + 1] = k;
      }
      const th = Math.min(nZ.grubosc2 * cs, (nZ.stosMax * cs) / Math.max(n, 1));
      const off0 = cs * (0.5 - nZ.wcisk);
      this._wgn(st, s, _w);
      const wx = _w[0], wy = _w[1];
      for (let i = 0; i < n; i++) {
        const k = this._kolejka[i];
        const off = off0 + th * (i + 0.5);
        if (!this._ruszona[k]) {
          if (this.warstwa[k] === i && Math.abs(this.odstep[k] - off) < 1e-4) { this.stos[k] = th * n; continue; }   // bez ruchu
          this.miejsceWarstwy2(k, wx, wy, teraz, _m);
          this._staryX[k] = _m[0]; this._staryY[k] = _m[1]; this._staryVX[k] = _m[2]; this._staryVY[k] = _m[3];
        }
        this.warstwa[k] = i; this.odstep[k] = off; this.grub[k] = th; this.stos[k] = th * n;
        this.srodekWarstwy(k, wx, wy, _w);
        this.dX[k] = this._staryX[k] - _w[0]; this.dY[k] = this._staryY[k] - _w[1];
        this.vX[k] = this._staryVX[k]; this.vY[k] = this._staryVY[k];
        this.tR[k] = teraz;
      }
    }
  }

  /**
   * Styl 3: stosy podpór z `_podporyZm` w DWÓCH grupach. Złom tarana (los ZLOM) — STERTA ZA ŚCIANĄ: czoło
   * a = (½ − wcisk3) × bok od środka podpory, warstwa j ma odstęp a − th (n − j − ½) (j = n − 1 przy czole, 0 najgłębiej),
   * th = min(grubosc3, stosMax3 / n) × bok. Wnętrze brył przy ścianie krateru — układ stylu 2 (przed ścianą, w otworze).
   * Przejścia jak w stylu 2 (Hermite od starego miejsca).
   */
  _ulozStosy3(st, teraz) {
    const N = this.N, cs = this.cs, nZ = this.n;
    const _w = this._w, _m = this._m;
    for (let s = 0; s < N; s++) {
      if (!this._podporyZm[s]) continue;
      this._wgn(st, s, _w);
      const wx = _w[0], wy = _w[1];
      const sx = this._sx(s), sy = this._sy(s);
      // (styl 5: złom tarana układa `_ulozArkusze5` — tu tylko wnętrze brył przy ścianie krateru)
      for (let g = this.styl === 5 ? 1 : 0; g < 2; g++) {
        let n = 0;
        for (let k = 0; k < N; k++) if (this.podpora[k] === s && this.wStosie(k) && (this.los[k] === LOS.ZLOM) === (g === 0)) this._kolejka[n++] = k;
        if (!n) continue;
        for (let i = 1; i < n; i++) {
          const k = this._kolejka[i], dk = (this._sx(k) - sx) * this.kierX[k] + (this._sy(k) - sy) * this.kierY[k];
          let j = i - 1;
          while (j >= 0) {
            const q = this._kolejka[j], dq = (this._sx(q) - sx) * this.kierX[q] + (this._sy(q) - sy) * this.kierY[q];
            if (dq >= dk) break;
            this._kolejka[j + 1] = q; j--;
          }
          this._kolejka[j + 1] = k;
        }
        const p4 = g === 0 && this.styl === 4;
        if (p4) this._kolejnoscPlyt(n);
        const th = p4 ? this._odstepPlyt() : g === 0 ? Math.min(nZ.grubosc3 * cs, (nZ.stosMax3 * cs) / n) : Math.min(nZ.grubosc2 * cs, (nZ.stosMax * cs) / n);
        const a = cs * (0.5 - (p4 ? nZ.wcisk4 : nZ.wcisk3)), off0 = cs * (0.5 - nZ.wcisk);
        for (let i = 0; i < n; i++) {
          const k = this._kolejka[i];
          const off = p4 ? a - this._glebokoscPlyty(i) : g === 0 ? a - th * (n - i - 0.5) : off0 + th * (i + 0.5);
          const Tst = p4 ? nZ.stos4 * cs : th * n;
          if (!this._ruszona[k]) {
            if (p4 ? Math.abs(this.odstep[k] - off) < 1e-4 : (this.warstwa[k] === i && Math.abs(this.odstep[k] - off) < 1e-4)) { if (!p4) this.stos[k] = Tst; continue; }
            this.miejsceWarstwy2(k, wx, wy, teraz, _m);
            this._staryX[k] = _m[0]; this._staryY[k] = _m[1]; this._staryVX[k] = _m[2]; this._staryVY[k] = _m[3];
            // styl 4: głębokość płyty pokazana teraz (ta sama podpora)
            if (p4) {
              const f = this._zanik(k, teraz);
              this._dlStary[k] = a + (_m[0] - this._sx(s) - wx) * this.kierX[k] + (_m[1] - this._sy(s) - wy) * this.kierY[k] + f[0];
              this._dvStary[k] = _m[2] * this.kierX[k] + _m[3] * this.kierY[k] + f[1];
            }
          }
          this.warstwa[k] = p4 ? 0 : i; this.odstep[k] = off; this.grub[k] = th; this.stos[k] = p4 ? 0 : Tst;
          this.srodekWarstwy(k, wx, wy, _w);
          this.dX[k] = this._staryX[k] - _w[0]; this.dY[k] = this._staryY[k] - _w[1];
          this.vX[k] = this._staryVX[k]; this.vY[k] = this._staryVY[k];
          this.tR[k] = teraz;
          // styl 4: CIĄGŁOŚĆ GŁĘBOKOŚCI płyty (δ steruje pochyleniem, garbem i chowaniem): δ liczy się od podpory, więc przy
          // nowej podporze albo nowym miejscu w kolumnie skacze — różnica (pokazana − nowa) w wierszu 1 .z (warstwa) i różnica
          // jej prędkości w wierszu 1 .w (stos) gasną krzywą Hermite'a przejścia (świeżo zgnieciona komórka — 0)
          if (p4) {
            const dlNowa = a - off + this.dX[k] * this.kierX[k] + this.dY[k] * this.kierY[k];
            const dvNowa = this.vX[k] * this.kierX[k] + this.vY[k] * this.kierY[k];
            const ok = Number.isFinite(this._dlStary[k]);
            this.warstwa[k] = ok ? this._dlStary[k] - dlNowa : 0;
            this.stos[k] = ok ? this._dvStary[k] - dvNowa : 0;
            this._dlStary[k] = NaN;
          }
        }
      }
    }
  }

  /**
   * Styl 4: kolejność płyt kolumny (`_kolejka[0 … n)`, wejście — kolejność stylu 3 od podpory) po chwili zgniotu, NAJNOWSZA
   * pierwsza (przy czole); remis — kolejność wejścia (stabilnie).
   */
  _kolejnoscPlyt(n) {
    const Q = this._kolejka, t = this.tZg;
    for (let i = 1; i < n; i++) {
      const k = Q[i], tk = t[k];
      let j = i - 1;
      while (j >= 0 && t[Q[j]] < tk) { Q[j + 1] = Q[j]; j--; }
      Q[j + 1] = k;
    }
  }

  /** Styl 4: waga h00 przejścia warstwy k w chwili t (1 przed startem i na starcie, 0 po `T_PRZEJSCIA`) — zanik różnicy δ. */
  _h00(k, t) {
    const s = Math.min(1, Math.max(0, (t - this.tR[k]) / T_PRZEJSCIA));
    return 2 * s * s * s - 3 * s * s + 1;
  }

  /**
   * Styl 4: ZANIK różnicy głębokości płyty k w chwili t — Δδ h00 + Δv T h10 (wiersz 1 .z i .w, start przejścia tR) → [wartość,
   * pochodna]; shader liczy to samo (`zanikWarstwy` w obraz/materialy.js).
   */
  _zanik(k, t) {
    const T = T_PRZEJSCIA, s = Math.min(1, Math.max(0, (t - this.tR[k]) / T)), w = s > 0 && s < 1 ? 1 : 0;
    const out = this._zanikOut || (this._zanikOut = [0, 0]);
    const s2 = s * s, s3 = s2 * s;
    out[0] = this.warstwa[k] * (2 * s3 - 3 * s2 + 1) + this.stos[k] * T * (s3 - 2 * s2 + s);
    out[1] = w * (this.warstwa[k] * (6 * s2 - 6 * s) / T + this.stos[k] * (3 * s2 - 4 * s + 1));
    return out;
  }

  /** Styl 4: odstęp płyt na wierzchu kolumny [j.] (rdzeń pod płytą ma tę grubość warstwy). */
  _odstepPlyt() {
    const nZ = this.n;
    return ((nZ.stos4 - nZ.delta4) * this.cs) / Math.max(1, nZ.plytWidac4);
  }

  /**
   * Styl 4: głębokość płyty nr i kolumny od czoła sterty δ [j.] = δ0 + i · odstęp (pierwsze `plytWidac4` na wierzchu; dalsze
   * — za stertą: shader topi je stopniowo pod pokład, zmniejsza i cofa pod środek sterty).
   */
  _glebokoscPlyty(i) {
    // ten sam odstęp także za stertą: shader chowa płytę stopniowo (δ od stos4 − 0,1 do stos4 + 1,6 boku), każda nowa płyta
    // przesuwa starsze o jeden odstęp — bez szybkiego skoku w głąb
    return this.n.delta4 * this.cs + i * this._odstepPlyt();
  }

  /**
   * Styl 4: parametry płyty komórki k z haszu (wiersze 5–7 bufora złomu): kąty pochylenia — środek sterty, czoło, głąb
   * [rad], skręt wokół pionu, przechył wokół osi płyty, załamanie (kąt ze znakiem, miejsce 0…1), przesunięcie w bok
   * [× bok], długość, szerokość, grubość [× bok], strona pochylenia σ (+1 — góra płyty w głąb sterty).
   */
  _parametryPlyty(k) {
    const P = this.plyta, o = k * 12, D = Math.PI / 180;
    P[o] = (30 + 20 * hasz(k, 301)) * D;
    P[o + 1] = (60 + 18 * hasz(k, 302)) * D;
    P[o + 2] = (50 + 20 * hasz(k, 303)) * D;
    P[o + 3] = (hasz(k, 304) - 0.5) * 0.36;
    P[o + 4] = (hasz(k, 305) - 0.5) * 0.3;
    P[o + 5] = (hasz(k, 306) < 0.62 ? 1 : -1) * (20 + 20 * hasz(k, 307)) * D;
    P[o + 6] = 0.35 + 0.3 * hasz(k, 308);
    P[o + 7] = (hasz(k, 309) - 0.5) * 0.12;
    P[o + 8] = 0.86 + 0.14 * hasz(k, 310);
    P[o + 9] = 0.92 + 0.13 * hasz(k, 311);
    P[o + 10] = 0.12 + 0.08 * hasz(k, 312);
    P[o + 11] = hasz(k, 313) < 0.75 ? 1 : -1;
  }

  /**
   * Styl 4: punkt płyty komórki k (środek DALEKIEJ krawędzi wierzchu, s = L, w = 0, t = 0) w układzie okrętu w chwili
   * `czas` — ten sam wzór co `ramaPlyty` w obraz/materialy.js (pomiar płynności strony, testy). (wx, wy, wz) — wgniecenie
   * podpory w obrazie, wkz — wgniecenie komórki w z, N — nastawy obrazu (`plytaWstaje`, `plytaWznos`). → out [x, y, z]
   */
  punktPlyty4(k, czas, wx, wy, wz, wkz, N, out) {
    const s = this.podpora[k], cs = this.cs, nZ = this.n, P = this.plyta, o = k * 12;
    const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    const m = this.miejsceWarstwy2(k, wx, wy, czas, this._p4b || (this._p4b = [0, 0, 0, 0]));
    const dx = this.kierX[k], dy = this.kierY[k], off = this.odstep[k];
    const Bx = m[0], By = m[1];
    const prx = Bx - (this._sx(s) + wx - dx * off), pry = By - (this._sy(s) + wy - dy * off);
    const D = Math.max(cs * nZ.stos4, 1);
    const dl = cs * (0.5 - nZ.wcisk4) - off + prx * dx + pry * dy + this._zanik(k, czas)[0];
    const x = Math.min(1, Math.max(0, dl / D));
    const przod = 1 - ss(0, cs * 0.5, dl), glab = ss(D * 0.4, D, dl);
    const th1 = P[o] + (P[o + 1] - P[o]) * przod + (P[o + 2] - P[o]) * glab;
    const q = ss(D - cs * 0.1, D + cs * 1.6, dl), wstecz = q * (dl - D * 0.5);
    const lift = cs * (N.plytaWznos * x * (1 - x) * 4 - 0.02 + P[o + 3] * 0.06) * (1 - q) - q * cs * 0.95;
    const a = ss(0, 1, Math.min(1, Math.max(0, (czas - this.tZg[k]) / Math.max(N.plytaWstaje, 1e-3))));
    const sk = 1 + (1 - q * 0.88 - 1) * a;
    const L = cs * (1 + (P[o + 8] - 1) * a) * sk;
    const thA = th1 * a, psi = P[o + 3] * a, rho = P[o + 4] * a, phi = P[o + 5] * a, sig = P[o + 11];
    const ex = -dy, ey = dx, cp = Math.cos(psi), sp = Math.sin(psi);
    const dRx = (dx * cp - dy * sp) * sig, dRy = (dx * sp + dy * cp) * sig;
    const eRx = (ex * cp - ey * sp) * sig, eRy = (ex * sp + ey * cp) * sig;
    const ct = Math.cos(thA), st = Math.sin(thA);
    const Dx = dRx * ct, Dy = dRy * ct, Dz = st;
    // N0 = Dir × (eR, 0); N = N0 cos ρ − E0 sin ρ
    const n0x = -Dz * eRy, n0y = Dz * eRx, n0z = Dx * eRy - Dy * eRx;
    const cr = Math.cos(rho), sr = Math.sin(rho);
    const Nx = n0x * cr - eRx * sr, Ny = n0y * cr - eRy * sr, Nz = n0z * cr;
    const cf = Math.cos(phi), sf = Math.sin(phi);
    const D2x = Dx * cf + Nx * sf, D2y = Dy * cf + Ny * sf, D2z = Dz * cf + Nz * sf;
    const fa = L * P[o + 6], tyl = sig <= 0 ? 1 : 0;
    const h1x = ex * P[o + 7] * cs + dx * (tyl * L * Math.cos(th1)) - dx * wstecz;
    const h1y = ey * P[o + 7] * cs + dy * (tyl * L * Math.cos(th1)) - dy * wstecz;
    const h0x = dx * sig * cs * -0.5, h0y = dy * sig * cs * -0.5;
    const Ox = Bx + h0x + (h1x - h0x) * a, Oy = By + h0y + (h1y - h0y) * a;
    // wysokość z pokładu SAMEJ komórki (wz — nieużywane: przy przejściu stosu na nową podporę płyta nie skacze)
    const Oz = this.zP[k] + wkz + lift * a;
    out[0] = Ox + Dx * fa + D2x * (L - fa); out[1] = Oy + Dy * fa + D2y * (L - fa); out[2] = Oz + Dz * fa + D2z * (L - fa);
    return out;
  }

  /**
   * Styl 4–5: głębokość płyty (styl 5 — arkusza lidera k) od czoła sterty δ [j.] w chwili `czas` przy wgnieceniu podpory
   * (wx, wy) — ten sam wzór co `dl` w `ramaPlyty` / `ramaArkusza` (miary strony: płyta schowana pod stertą, gdy δ > stos + ¾ boku).
   */
  glebokoscSterty(k, czas, wx, wy) {
    const m = this.miejsceWarstwy2(k, wx, wy, czas, this._gs || (this._gs = [0, 0, 0, 0]));
    const s = this.podpora[k], dx = this.kierX[k], dy = this.kierY[k];
    return this.cs * (0.5 - this.n.wcisk4) + (m[0] - this._sx(s) - wx) * dx + (m[1] - this._sy(s) - wy) * dy + this._zanik(k, czas)[0];
  }

  /** Styl 4: komórka nadmiaru pełnej kolumny → bryła z jednej komórki (górna i dolna), wzdłuż czoła styku. */
  _brylaNadmiaru(st, k, teraz) {
    const kom = this._jedna || (this._jedna = [0]);
    kom[0] = k;
    this._nowaBryla2(st, kom, "taran", teraz, 0, 0);
    this.licz.nadmiar = (this.licz.nadmiar || 0) + 1;
    this.zNadmiaru[k] = 1;
  }

  // ------------------------------------------------------------------------------------------ styl 5: ARKUSZE sterty

  /** Styl 5: komórka (iu, iw) od komórki k w osiach siatki d = (sdx, sdy), e = (−sdy, sdx) → numer albo −1. */
  _obok5(k, sdx, sdy, iu, iw) {
    const ix = (k % this.nx) + sdx * iu - sdy * iw, iy = Math.floor(k / this.nx) + sdy * iu + sdx * iw;
    if (ix < 0 || iy < 0 || ix >= this.nx || iy >= this.ny) return -1;
    return ix + iy * this.nx;
  }

  /**
   * Styl 5: odstęp i pas lidera k tak, by środek warstwy przy obecnym wgnieceniu podpory był w (px, py) — arkusz jedzie
   * ze ścianą podpory od miejsca, w którym go narysowano.
   */
  _kotwica5(st, k, px, py) {
    const s = this.podpora[k], _w = this._wk5 || (this._wk5 = [0, 0, 0]);
    this._wgn(st, s, _w);
    const sx = this._sx(s) + _w[0], sy = this._sy(s) + _w[1], dx = this.kierX[k], dy = this.kierY[k];
    this.odstep[k] = (sx - px) * dx + (sy - py) * dy;
    this.eOff[k] = -(px - sx) * dy + (py - sy) * dx;
  }

  /** Styl 5: to, co narysowano teraz dla lidera L (miejsce, prędkość, głębokość δ i jej prędkość) → `_staryX…`, `_dlStary`. */
  _stare5(st, L, tS) {
    const _w = this._ws5 || (this._ws5 = [0, 0, 0]), _m = this._ms5 || (this._ms5 = [0, 0, 0, 0]);
    const s = this.podpora[L];
    this._wgn(st, s, _w);
    this.miejsceWarstwy2(L, _w[0], _w[1], tS, _m);
    this._staryX[L] = _m[0]; this._staryY[L] = _m[1]; this._staryVX[L] = _m[2]; this._staryVY[L] = _m[3];
    const f = this._zanik(L, tS), kx = this.kierX[L], ky = this.kierY[L];
    this._dlStary[L] = this.cs * (0.5 - this.n.wcisk4) + (_m[0] - this._sx(s) - _w[0]) * kx + (_m[1] - this._sy(s) - _w[1]) * ky + f[0];
    this._dvStary[L] = _m[2] * kx + _m[3] * ky + f[1];
  }

  /**
   * Styl 5: nowe miejsce lidera L (odstęp `off`, pas `eo`) z przejściem Hermite'a od tego, co narysowano (`_staryX…`),
   * i ciągłością głębokości δ (wiersz 1 .z, .w — jak styl 4).
   */
  _przenies5(st, L, off, eo, tS) {
    const _w = this._wp5 || (this._wp5 = [0, 0, 0]);
    this.odstep[L] = off; this.eOff[L] = eo;
    this._wgn(st, this.podpora[L], _w);
    this.srodekWarstwy(L, _w[0], _w[1], _w);
    this.dX[L] = this._staryX[L] - _w[0]; this.dY[L] = this._staryY[L] - _w[1];
    this.vX[L] = this._staryVX[L]; this.vY[L] = this._staryVY[L];
    this.tR[L] = tS;
    const kx = this.kierX[L], ky = this.kierY[L];
    const dlNowa = this.cs * (0.5 - this.n.wcisk4) - off + this.dX[L] * kx + this.dY[L] * ky;
    const dvNowa = this.vX[L] * kx + this.vY[L] * ky;
    const ok = Number.isFinite(this._dlStary[L]);
    this.warstwa[L] = ok ? this._dlStary[L] - dlNowa : 0;
    this.stos[L] = ok ? this._dvStary[L] - dvNowa : 0;
    this._dlStary[L] = NaN;
  }

  /**
   * Styl 5: NOWY ARKUSZ — zgnieciona komórka k z podporą (krok 1 ustawił podporę, kierunek, stare miejsce i prędkość)
   * zostaje liderem: oś przyciągnięta do siatki, miejsce dokładnie tam, gdzie ją narysowano (Δ = 0, prędkość startu V),
   * rezerwacja prostokąta nW × nU komórek (wzdłuż czoła × w głąb ku podporze; żywe komórki tego ciała albo zgniecione
   * w tym zdarzeniu) — zgniecione później dołączają do arkusza, dopóki leży płasko (`czekaj5`).
   */
  _nowyLider5(st, k, tZ, tS) {
    const cs = this.cs, wl = st.wlasciciel, wk = wl ? wl[k] : -1;
    const dx0 = this.kierX[k], dy0 = this.kierY[k];
    let sdx = 0, sdy = 0;
    if (Math.abs(dx0) >= Math.abs(dy0)) sdx = dx0 >= 0 ? 1 : -1; else sdy = dy0 >= 0 ? 1 : -1;
    this.kierX[k] = sdx; this.kierY[k] = sdy;
    this._kotwica5(st, k, this._staryX[k], this._staryY[k]);
    this.dX[k] = 0; this.dY[k] = 0; this.vX[k] = this._staryVX[k]; this.vY[k] = this._staryVY[k]; this.tR[k] = tS;
    this.warstwa[k] = 0; this.stos[k] = 0; this._dlStary[k] = NaN;
    this.lider[k] = k; this.tZg[k] = tZ; this.tForm[k] = tZ; this.tStart[k] = 1e9; this.nadm5[k] = 0;
    const P = this.prost, h = cs * 0.5;
    P[k * 4] = -h; P[k * 4 + 1] = h; P[k * 4 + 2] = -h; P[k * 4 + 3] = h;
    // parametry arkusza już teraz (σ, grubość, miejsca załamań — z haszu; kąty × a = 0 do wstania): bez nich σ = 0 i rama
    // `ramaArkusza` zwija pokład formującego się arkusza do punktu (komórki znikały na czas formowania)
    this._parametryArkusza(k);
    const h1 = hasz(k, 501), h2 = hasz(k, 502), h3 = hasz(k, 503);
    const nW = h1 < 0.6 ? 3 : h1 < 0.95 ? 2 : 1;
    const nU = nW === 1 || h2 < 0.75 ? 2 : 1;
    const wolna = (c) => {
      if (c < 0 || this._ark[c] >= 0) return false;
      return st.cialo[c] >= 0 ? (wk < 0 || st.cialo[c] === wk) : (this._nowa5[c] === 1 && (!wl || wl[c] === wk));
    };
    // miejsce lidera w szerokości: najwięcej wolnych komórek (zgniecione teraz liczą się podwójnie), remis — z haszu
    let w0 = 0, best = -1;
    for (let j = 0; j < nW; j++) {
      const c0 = -((j + Math.floor(h3 * nW)) % nW);
      let ile = 0;
      for (let iu = 0; iu < nU; iu++) for (let iw = c0; iw < c0 + nW; iw++) {
        if (iu === 0 && iw === 0) continue;
        const c = this._obok5(k, sdx, sdy, iu, iw);
        if (wolna(c)) ile += st.cialo[c] >= 0 ? 1 : 2;
      }
      if (ile > best) { best = ile; w0 = c0; }
    }
    let n = 0;
    this._ark[k] = k; this._rez[k * 6 + n++] = k;
    for (let iu = 0; iu < nU; iu++) for (let iw = w0; iw < w0 + nW; iw++) {
      if ((iu === 0 && iw === 0) || n >= 6) continue;
      const c = this._obok5(k, sdx, sdy, iu, iw);
      if (!wolna(c)) continue;
      this._ark[c] = k; this._rez[k * 6 + n++] = c;
    }
    this._rezIle[k] = n;
    this._form[this._ileForm++] = k;
  }

  /** Styl 5: zgnieciona komórka k dołącza do formującego się arkusza lidera L — jego podpora i rama, własne przejście Δ, V. */
  _dolacz5(st, k, L, tS) {
    const s = this.podpora[L];
    const _w = this._wd5 || (this._wd5 = [0, 0, 0]), _m = this._md5 || (this._md5 = [0, 0, 0, 0]);
    this.los[k] = LOS.ZLOM; this.podpora[k] = s; this.lider[k] = L;
    this.kierX[k] = this.kierX[L]; this.kierY[k] = this.kierY[L]; this.odstep[k] = this.odstep[L]; this.eOff[k] = this.eOff[L];
    this.grub[k] = 0; this.warstwa[k] = 0; this.stos[k] = 0; this.tZg[k] = st.smierc[k * 4];
    // miejsce w ramie lidera: B_L(tS) + (środek k − środek L) — Δ od tego, co narysowano
    this._wgn(st, k, _w);
    const px = this._sx(k) + _w[0], py = this._sy(k) + _w[1];
    this._wgn(st, s, _w);
    this.miejsceWarstwy2(L, _w[0], _w[1], tS, _m);
    this.dX[k] = px - (_m[0] + this._sx(k) - this._sx(L));
    this.dY[k] = py - (_m[1] + this._sy(k) - this._sy(L));
    // prędkość: ściana komórki (krok miniony) − ściana podpory (krok zaczynany) − przejście lidera
    let vx = 0, vy = 0;
    if (this._hist && this._histIle >= 5) { const vp = this._vPrzejscia(0, 0, k, s, this._vc || (this._vc = [0, 0])); vx = vp[0]; vy = vp[1]; }
    this.vX[k] = vx - _m[2]; this.vY[k] = vy - _m[3];
    this.tR[k] = tS;
    this._ruszona[k] = 1;
    this.licz.zlom++;
    // obrys arkusza (osie lidera) rośnie o komórkę k
    const P = this.prost, h = this.cs * 0.5, dx = this.kierX[L], dy = this.kierY[L];
    const ox = this._sx(k) - this._sx(L), oy = this._sy(k) - this._sy(L), u = ox * dx + oy * dy, w = -ox * dy + oy * dx;
    if (u - h < P[L * 4]) P[L * 4] = u - h; if (u + h > P[L * 4 + 1]) P[L * 4 + 1] = u + h;
    if (w - h < P[L * 4 + 2]) P[L * 4 + 2] = w - h; if (w + h > P[L * 4 + 3]) P[L * 4 + 3] = w + h;
  }

  /** Styl 5: arkusz w formowaniu u sąsiada komórki k (to samo ciało), do którego k mieści się w obrysie ≤ 2 × 3 → lider albo −1. */
  _sasiedniArkusz5(st, k) {
    const wl = st.wlasciciel, nx = this.nx, ix = k % nx, cs = this.cs, P = this.prost;
    for (let d = 0; d < 4; d++) {
      const c = d === 0 ? (ix > 0 ? k - 1 : -1) : d === 1 ? (ix < nx - 1 ? k + 1 : -1) : d === 2 ? k - nx : k + nx;
      if (c < 0 || c >= this.N) continue;
      const L = this.lider[c];
      if (L < 0 || this.lider[L] !== L || this.tStart[L] < 1e8 || this.los[L] !== LOS.ZLOM || this.podpora[L] < 0) continue;
      if (wl && wl[k] !== wl[L]) continue;
      const dx = this.kierX[L], dy = this.kierY[L];
      // obrys: dołączone (P) ∪ wciąż zarezerwowane ∪ k
      let u0 = P[L * 4], u1 = P[L * 4 + 1], w0 = P[L * 4 + 2], w1 = P[L * 4 + 3];
      for (let r = -1; r < this._rezIle[L]; r++) {
        const q = r < 0 ? k : this._rez[L * 6 + r];
        if (q < 0 || (r >= 0 && this._ark[q] !== L)) continue;
        const ox = this._sx(q) - this._sx(L), oy = this._sy(q) - this._sy(L), u = ox * dx + oy * dy, w = -ox * dy + oy * dx;
        if (u - cs * 0.5 < u0) u0 = u - cs * 0.5; if (u + cs * 0.5 > u1) u1 = u + cs * 0.5;
        if (w - cs * 0.5 < w0) w0 = w - cs * 0.5; if (w + cs * 0.5 > w1) w1 = w + cs * 0.5;
      }
      if (u1 - u0 <= cs * 2.01 && w1 - w0 <= cs * 3.01) return L;
    }
    return -1;
  }

  /** Styl 5: kroki bez śmierci — arkusze, którym minął `czekaj5`, wstają. */
  _czekaj5(st, wgnObrazu, tObrazu) {
    const teraz = st.czas;
    let gotowe = false;
    for (let i = 0; i < this._ileForm; i++) if (teraz - this.tForm[this._form[i]] >= this.n.czekaj5) { gotowe = true; break; }
    if (!gotowe) return false;
    this._wgnObraz = wgnObrazu && wgnObrazu.length >= this.N * 2 ? wgnObrazu : null;
    const tS = Number.isFinite(tObrazu) && tObrazu <= teraz + 0.05 ? tObrazu : teraz;
    this._tS = tS;
    if (!this._staryVX) { this._staryVX = new Float32Array(this.N); this._staryVY = new Float32Array(this.N); }
    this._ruszona.fill(0);
    this._podporyZm.fill(0);
    this._krok5(st, teraz, tS);
    this._wgnObraz = null;
    this.wersja++;
    return true;
  }

  /** Styl 5 (koniec `_aktualizuj2` i `_czekaj5`): wstawanie gotowych arkuszy, kra sterty, synchronizacja członków. */
  _krok5(st, teraz, tS) {
    this._listaLid5();
    let j = 0;
    for (let i = 0; i < this._ileForm; i++) {
      const L = this._form[i];
      if (this.lider[L] !== L || this.los[L] !== LOS.ZLOM || this.podpora[L] < 0 || this.tStart[L] < 1e8) { this._zwolnij5(L); continue; }
      let czeka = false;
      for (let r = 0; r < this._rezIle[L] && !czeka; r++) {
        const c = this._rez[L * 6 + r];
        if (c !== L && this._ark[c] === L && this.lider[c] !== L && st.cialo[c] >= 0) czeka = true;
      }
      if (czeka && teraz - this.tForm[L] < this.n.czekaj5) { this._form[j++] = L; continue; }
      if (czeka) this.licz.wstanCzas = (this.licz.wstanCzas || 0) + 1;
      this._wstan5(st, L, tS);
    }
    this._ileForm = j;
    this._ulozArkusze5(st, tS);
    // członkowie: podpora, oś, odstęp i pas lidera (rysują się w kopii ciała jego podpory, w jego ramie)
    for (let k = 0; k < this.N; k++) {
      const L = this.lider[k];
      if (L < 0 || L === k || this.los[k] !== LOS.ZLOM) continue;
      if (this.lider[L] !== L || this.los[L] !== LOS.ZLOM || this.podpora[L] < 0) { this._samotny5(st, k, tS); continue; }
      this.podpora[k] = this.podpora[L]; this.kierX[k] = this.kierX[L]; this.kierY[k] = this.kierY[L];
      this.odstep[k] = this.odstep[L]; this.eOff[k] = this.eOff[L];
    }
  }

  /** Styl 5: rezerwacje lidera L zwolnione (komórki poza arkuszem mogą zacząć własny). */
  _zwolnij5(L) {
    for (let r = 0; r < this._rezIle[L]; r++) { const c = this._rez[L * 6 + r]; if (c >= 0 && this._ark[c] === L) this._ark[c] = -1; }
    this._rezIle[L] = 0;
  }

  /** Styl 5: członek bez lidera (lider zniknął) — sam staje się arkuszem jednej komórki, stojącym, tam gdzie go narysowano. */
  _samotny5(st, k, tS) {
    const _w = this._wo5 || (this._wo5 = [0, 0, 0]), _m = this._mo5 || (this._mo5 = [0, 0, 0, 0]);
    const s = this.podpora[k], L = this.lider[k];
    const P = this.prost, h = this.cs * 0.5;
    P[k * 4] = -h; P[k * 4 + 1] = h; P[k * 4 + 2] = -h; P[k * 4 + 3] = h;
    this.lider[k] = k; this.nadm5[k] = 0; this.tForm[k] = tS; this.tStart[k] = tS;
    this._parametryArkusza(k);
    if (s < 0 || st.cialo[s] < 0) return;
    this._wgn(st, s, _w);
    // (przypadek awaryjny: lider zniknął, członek został) — miejsce komórki w płaskiej ramie dawnego lidera
    this.miejsceWarstwy2(k, _w[0], _w[1], tS, _m);
    this._staryX[k] = _m[0] + this._sx(k) - this._sx(L); this._staryY[k] = _m[1] + this._sy(k) - this._sy(L);
    this._staryVX[k] = _m[2]; this._staryVY[k] = _m[3];
    this._kotwica5(st, k, this._staryX[k], this._staryY[k]);
    this._dlStary[k] = NaN;
    this._przenies5(st, k, this.odstep[k], this.eOff[k], tS);
  }

  /**
   * Styl 5: arkusz L WSTAJE w chwili tS: prostokąt = obrys komórek, które dołączyły (w osiach lidera), rezerwacje wolne,
   * parametry z haszu (wysokość ograniczona), nadmiar (pełna sterta albo płytki żywy kadłub za podporą) — odlot.
   */
  _wstan5(st, L, tS, bezNadmiaru = false) {
    const cs = this.cs, nZ = this.n;
    // prostokąt = obrys komórek, które dołączyły (rośnie w `_dolacz5`); rezerwacje wolne
    this._zwolnij5(L);
    this.tStart[L] = tS;
    this._parametryArkusza(L);
    if (bezNadmiaru) return;
    const nad = (this._kra5(st, L, true) >= nZ.pelny5 && hasz(L, 191) < nZ.nadmiar5) || this._glebia5(st, L) < nZ.plytko5 * cs;
    if (!nad) return;
    // styl 6: nadmiar odrywa się od razu jako BRYŁA (lot w próżni w świecie, nie odlot w układzie ofiary)
    if (this.lot3d) { this._oderwij6(st, L, tS); return; }
    // nadmiar: wstaje na czole sterty (za ścianą, nad żywym pokładem ofiary) i odlatuje wzdłuż czoła
    this.nadm5[L] = 1;
    this._odlot5(st, L, tS);
    this._stare5(st, L, tS);
    this._przenies5(st, L, cs * (0.5 - nZ.wcisk4) - nZ.delta4 * cs, this.eOff[L], tS);
    for (let k = 0; k < this.N; k++) if (k === L || (this.lider[k] === L && this.los[k] === LOS.ZLOM)) this.zNadmiaru[k] = 1;
    this.licz.nadmiar = (this.licz.nadmiar || 0) + 1;
  }

  /** Styl 5: żywy kadłub za podporą lidera L w głąb (wzdłuż osi arkusza, to samo ciało, do 4 komórek) [j.]. */
  _glebia5(st, L) {
    const s = this.podpora[L];
    if (s < 0) return 0;
    const b = st.cialo[s], dx = this.kierX[L], dy = this.kierY[L];
    let n = 0;
    for (let i = 0; i < 4; i++) { const c = this._obok5(s, dx, dy, i, 0); if (c < 0 || st.cialo[c] !== b) break; n++; }
    return n * this.cs;
  }

  /**
   * Styl 5, KRA: liczba arkuszy sterty (stoją, nie odlatują, podpora w tym samym ciele, ta sama oś) zachodzących na
   * arkusz L w poprzek czoła (pasy wzdłuż e nachodzą na siebie ponad 0,3 boku, podpory do 2,5 boku w głąb) — `wszystkie`
   * = false: tylko NOWSZE (głębokość L w stercie), true — wszystkie (pełna sterta → nadmiar).
   */
  _kra5(st, L, wszystkie) {
    const cs = this.cs, s = this.podpora[L];
    if (s < 0) return 0;
    const cb = st.cialo[s];
    if (cb < 0) return 0;
    const dx = this.kierX[L], dy = this.kierY[L], sx = this._sx(s), sy = this._sy(s), P = this.prost;
    const l0 = this.eOff[L] + P[L * 4 + 2], l1 = this.eOff[L] + P[L * 4 + 3];
    const lista = this._lid5, n = this._ileLid5 | 0;
    let ile = 0;
    for (let i = 0; i < n; i++) {
      const b = lista[i];
      if (b === L || this.lider[b] !== b || this.los[b] !== LOS.ZLOM || this.nadm5[b] || this.tStart[b] > 1e8) continue;
      const sb = this.podpora[b];
      if (sb < 0 || st.cialo[sb] !== cb ||this.kierX[b] * dx + this.kierY[b] * dy < 0.5) continue;
      if (!wszystkie && !(this.tStart[b] > this.tStart[L] || (this.tStart[b] === this.tStart[L] && b > L))) continue;
      const rx = this._sx(sb) - sx, ry = this._sy(sb) - sy;
      if (Math.abs(rx * dx + ry * dy) > cs * 2.5) continue;
      const e0 = -rx * dy + ry * dx + this.eOff[b];
      const m0 = Math.max(l0, e0 + P[b * 4 + 2]), m1 = Math.min(l1, e0 + P[b * 4 + 3]);
      if (m1 - m0 > cs * 0.3) ile++;
    }
    return ile;
  }

  /**
   * Styl 5: STERTA — liderzy stojących arkuszy na miejscu w kra (δ = δ0 + i · odstęp, i — liczba nowszych arkuszy
   * zachodzących na niego; od `arkWidac5` pod stertą), z przejściem od tego, co narysowano; liderzy w formowaniu i w
   * odlocie po zmianie podpory — zakotwiczeni tam, gdzie ich narysowano.
   */
  _listaLid5() {
    if (!this._lid5) this._lid5 = new Int32Array(this.N);
    let n = 0;
    for (let k = 0; k < this.N; k++) if (this.lider[k] === k && this.los[k] === LOS.ZLOM && this.podpora[k] >= 0) this._lid5[n++] = k;
    this._ileLid5 = n;
    return n;
  }

  _ulozArkusze5(st, tS) {
    const cs = this.cs, nZ = this.n;
    const n = this._listaLid5();
    const a0 = cs * (0.5 - nZ.wcisk4), odst = ((nZ.stos5 - nZ.delta4) * cs) / Math.max(1, nZ.arkWidac5);
    for (let i = 0; i < n; i++) {
      const L = this._lid5[i];
      if (this.tStart[L] > 1e8 || this.nadm5[L]) {
        if (this._ruszona[L] && Number.isFinite(this._dlStary[L])) {
          this._kotwica5(st, L, this._staryX[L], this._staryY[L]);
          this._przenies5(st, L, this.odstep[L], this.eOff[L], tS);
        }
        continue;
      }
      const idx = Math.min(this._kra5(st, L, false), nZ.arkWidac5 + 2);
      const off = a0 - (nZ.delta4 * cs + idx * odst);
      if (!this._ruszona[L] || !Number.isFinite(this._dlStary[L])) {
        if (Math.abs(this.odstep[L] - off) < 1e-4) continue;
        this._stare5(st, L, tS);
      }
      this._przenies5(st, L, off, this.eOff[L], tS);
    }
  }

  /**
   * Styl 5: ODLOT arkusza nadmiaru L (układ okrętu, wiersze 10–11): w bok wzdłuż czoła ku większej żywej masie ciała
   * podpory (co piąty w drugą stronę), trochę w głąb ofiary, lekko w górę (80%) albo w dół; v = vBok5…vBok5Max, gaśnie
   * z k = lot5 (droga v (1/k − ¼)), wolny obrót.
   */
  _odlot5(st, L, tS) {
    const nZ = this.n, cs = this.cs, O = this.lot, o = L * 8;
    const dx = this.kierX[L], dy = this.kierY[L], ex = -dy, ey = dx;
    const s = this.podpora[L];
    const m = this._zywaMasa(st.cialo, this._sx(s), this._sy(s), 6, st.cialo[s], this._mz5 || (this._mz5 = [0, 0, 0]));
    let sg = (m[0] - this._sx(s)) * ex + (m[1] - this._sy(s)) * ey;
    sg = Math.abs(sg) > cs * 0.3 ? Math.sign(sg) : hasz(L, 521) < 0.5 ? -1 : 1;
    if (hasz(L, 522) < 0.2) sg = -sg;
    let v = nZ.vBok5 + (nZ.vBok5Max - nZ.vBok5) * hasz(L, 523);
    let g = nZ.wGlab5 * (0.5 + hasz(L, 530));
    // koniec lotu (droga v (1/k − ¼) od podpory) ma leżeć nad ŻYWYM kadłubem tego samego ciała: arkusz lecący w bok wzdłuż
    // czoła nie może skończyć nad dziobem taranującego (szerszym od rany) — kolejno: w głąb ofiary, druga strona, wolniej
    const G = 1 / Math.max(nZ.lot5, 1e-3) - 0.25, cb = st.cialo[s], sx0 = this._sx(s), sy0 = this._sy(s);
    const nadZywym = (sg2, g2, v2) => {
      const ix = Math.floor((sx0 + (ex * sg2 + dx * g2) * v2 * G - this.X0) / cs), iy = Math.floor((sy0 + (ey * sg2 + dy * g2) * v2 * G - this.Y0) / cs);
      return ix >= 0 && iy >= 0 && ix < this.nx && iy < this.ny && st.cialo[ix + iy * this.nx] === cb;
    };
    if (!nadZywym(sg, g, v)) {
      let jest = false;
      for (const v2 of [v, Math.max(nZ.vBok5, v * 0.6), nZ.vBok5]) {
        for (const g2 of [g, g + 0.4, g + 0.8]) for (const sg2 of [sg, -sg]) if (!jest && nadZywym(sg2, g2, v2)) { jest = true; sg = sg2; g = g2; v = v2; }
        if (jest) break;
      }
      if (!jest) { v = nZ.vBok5; g += 0.8; }
    }
    O[o] = (ex * sg + dx * g) * v; O[o + 1] = (ey * sg + dy * g) * v;
    O[o + 2] = v * nZ.wznos5 * (hasz(L, 524) < 0.8 ? 1 : -0.6) * (0.6 + 0.8 * hasz(L, 525));
    O[o + 3] = nZ.lot5;
    const w = nZ.obrot5 * (0.3 + 0.7 * hasz(L, 526));
    const ax = hasz(L, 527) - 0.5, ay = hasz(L, 528) - 0.5, az = (hasz(L, 529) - 0.5) * 0.6;
    const al = Math.sqrt(ax * ax + ay * ay + az * az) || 1;
    O[o + 4] = (ax / al) * w; O[o + 5] = (ay / al) * w; O[o + 6] = (az / al) * w; O[o + 7] = tS;
  }

  /**
   * Styl 5: parametry arkusza L z haszu (wiersze 5–7): pochylenie w środku sterty, na czole i w głębi (15% — przewrócony
   * spodem do góry, 125–150°), skręt wokół pionu ψ, przechył ρ, załamanie φ1 w miejscu f1, drugie φ2 w f2 (połowa
   * arkuszy; bez — f2 = 1), skręcenie τ wzdłuż arkusza, grubość [× bok], σ. Najwyższy punkt osi ≤ `wys5` boku, najniższy
   * ≥ −0,25 boku (kąty i załamania zmniejszane).
   */
  _parametryArkusza(L) {
    const P = this.plyta, o = L * 12, D = Math.PI / 180, cs = this.cs, nZ = this.n;
    const Lu = Math.max(cs, this.prost[L * 4 + 1] - this.prost[L * 4]), H = nZ.wys5 * cs;
    const flip = hasz(L, 330) < 0.15;
    const sig = flip ? -1 : hasz(L, 313) < 0.5 ? 1 : -1;
    const f1 = 0.35 + 0.25 * hasz(L, 308);
    let ph1 = (hasz(L, 306) < 0.6 ? -1 : 1) * (25 + 35 * hasz(L, 307)) * D;
    const dwa = hasz(L, 331) < 0.5;
    const f2 = dwa ? Math.min(0.9, f1 + 0.25 + 0.2 * hasz(L, 332)) : 1;
    let ph2 = dwa ? (hasz(L, 333) < 0.5 ? -1 : 1) * (25 + 20 * hasz(L, 334)) * D : 0;
    const th = flip ? [(125 + 25 * hasz(L, 301)) * D, (125 + 25 * hasz(L, 302)) * D, (125 + 25 * hasz(L, 303)) * D]
      : [(25 + 20 * hasz(L, 301)) * D, (45 + 20 * hasz(L, 302)) * D, (50 + 20 * hasz(L, 303)) * D];
    if (flip) { ph1 *= 0.5; ph2 *= 0.5; }
    const fa = Lu * f1, fb = Lu * f2;
    const zakres = (t) => {
      const z1 = fa * Math.sin(t), z2 = z1 + (fb - fa) * Math.sin(t + ph1), z3 = z2 + (Lu - fb) * Math.sin(t + ph1 + ph2);
      return [Math.min(0, z1, z2, z3), Math.max(0, z1, z2, z3)];
    };
    for (let it = 0; it < 30; it++) {
      let zle = false;
      for (let i = 0; i < 3; i++) {
        const [lo, hi] = zakres(th[i]);
        if (hi > H) { th[i] = flip ? Math.PI - (Math.PI - th[i]) * 0.92 : th[i] * 0.92; zle = true; }
        if (lo < -0.25 * cs) { ph1 *= 0.85; ph2 *= 0.85; zle = true; }
      }
      if (!zle) break;
      ph1 *= 0.97; ph2 *= 0.97;
    }
    P[o] = th[0]; P[o + 1] = th[1]; P[o + 2] = th[2];
    P[o + 3] = (hasz(L, 304) - 0.5) * 0.3;
    P[o + 4] = (hasz(L, 305) - 0.5) * 0.24;
    P[o + 5] = ph1; P[o + 6] = f1; P[o + 7] = ph2;
    P[o + 8] = f2; P[o + 9] = (hasz(L, 335) - 0.5) * 0.5;
    P[o + 10] = 0.12 + 0.08 * hasz(L, 312);
    P[o + 11] = sig;
  }

  /**
   * Styl 5: PUNKT ARKUSZA lidera L w chwili `czas` (układ okrętu): s = sFr × długość, w = środek szerokości + wFr ×
   * szerokość, t = 0 (wierzch) — ten sam wzór co `ramaArkusza` / `punktArkusza` + odlot w obraz/materialy.js (pomiar
   * płynności strony, miary chmury, testy). (wx, wy) — wgniecenie podpory w obrazie, wkz — wgniecenie lidera w z,
   * N — nastawy obrazu (`plytaWstaje5`, `arkuszWznos`). → out [x, y, z]
   */
  punktArkusza5(L, czas, wx, wy, wkz, N, out, sFr = 1, wFr = 0) {
    const cs = this.cs, nZ = this.n, P = this.plyta, o = L * 12, R = this.prost, r = L * 4;
    const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    const m = this.miejsceWarstwy2(L, wx, wy, czas, this._p5b || (this._p5b = [0, 0, 0, 0]));
    const dx = this.kierX[L], dy = this.kierY[L], ex = -dy, ey = dx, off = this.odstep[L], s0 = this.podpora[L];
    const Bx = m[0], By = m[1];
    const prx = Bx - (this._sx(s0) + wx - dx * off + ex * this.eOff[L]), pry = By - (this._sy(s0) + wy - dy * off + ey * this.eOff[L]);
    const D = Math.max(cs * nZ.stos5, 1);
    const dl = cs * (0.5 - nZ.wcisk4) - off + prx * dx + pry * dy + this._zanik(L, czas)[0];
    const x = Math.min(1, Math.max(0, dl / D));
    const przod = 1 - ss(0, cs * 0.5, dl), glab = ss(D * 0.4, D, dl);
    const th1 = P[o] + (P[o + 1] - P[o]) * przod + (P[o + 2] - P[o]) * glab;
    const q = ss(D - cs * 0.1, D + cs * 1.6, dl), wstecz = q * (dl - D * 0.5);
    const lift = cs * (N.arkuszWznos * x * (1 - x) * 4 - 0.02) * (1 - q) - q * cs * 0.95;
    const a = ss(0, 1, Math.min(1, Math.max(0, (czas - this.tStart[L]) / Math.max(N.plytaWstaje5, 1e-3))));
    const sk = 1 - q * 0.8 * a;
    const L0 = Math.max(R[r + 1] - R[r], 1), Ld = L0 * sk;
    const sig = P[o + 11], uH = sig >= 0 ? R[r] : R[r + 1], wC = (R[r + 2] + R[r + 3]) * 0.5;
    const thA = th1 * a, psi = P[o + 3] * a, rho = P[o + 4] * a, ph1 = P[o + 5] * a, ph2 = P[o + 7] * a, tw = P[o + 9] * a;
    const cp = Math.cos(psi), sp = Math.sin(psi);
    const dRx = (dx * cp - dy * sp) * sig, dRy = (dx * sp + dy * cp) * sig;
    const eRx = (ex * cp - ey * sp) * sig, eRy = (ex * sp + ey * cp) * sig;
    const ct = Math.cos(thA), st = Math.sin(thA);
    const Dir = [dRx * ct, dRy * ct, st];
    const n0 = [-Dir[2] * eRy, Dir[2] * eRx, Dir[0] * eRy - Dir[1] * eRx];
    const cr = Math.cos(rho), sr = Math.sin(rho);
    const E = [eRx * cr + n0[0] * sr, eRy * cr + n0[1] * sr, n0[2] * sr];
    const Nn = [n0[0] * cr - eRx * sr, n0[1] * cr - eRy * sr, n0[2] * cr];
    const rot = (A, B, c, s) => [A[0] * c + B[0] * s, A[1] * c + B[1] * s, A[2] * c + B[2] * s];
    const c1 = Math.cos(ph1), s1 = Math.sin(ph1), c2 = Math.cos(ph2), s2 = Math.sin(ph2);
    const Dir2 = rot(Dir, Nn, c1, s1), N2 = rot(Nn, Dir, c1, -s1);
    const Dir3 = rot(Dir2, N2, c2, s2), N3 = rot(N2, Dir2, c2, -s2);
    const fa = Ld * P[o + 6], fb = Ld * P[o + 8];
    const shift = Math.max(0, -sig * Math.cos(th1)) * Ld;
    const h0 = uH, h1 = shift - wstecz;
    const Ox = Bx + dx * (h0 + (h1 - h0) * a), Oy = By + dy * (h0 + (h1 - h0) * a);
    const Oz = this.zP[L] + wkz + lift * a;
    const s = Ld * sFr;
    const sA = Math.min(s, fa), sB = Math.min(Math.max(s - fa, 0), Math.max(fb - fa, 0)), sC = Math.max(s - fb, 0);
    const Ns = s >= fb ? N3 : s >= fa ? N2 : Nn;
    const beta = tw * (s / Math.max(Ld, 1) - 0.5), cb = Math.cos(beta), sb = Math.sin(beta);
    const Et = rot(E, Ns, cb, sb);
    const wS = sig * (wC + wFr * (R[r + 3] - R[r + 2]) * sk);
    let px = Ox + Dir[0] * sA + Dir2[0] * sB + Dir3[0] * sC + Et[0] * wS;
    let py = Oy + Dir[1] * sA + Dir2[1] * sB + Dir3[1] * sC + Et[1] * wS;
    let pz = Oz + Dir[2] * sA + Dir2[2] * sB + Dir3[2] * sC + Et[2] * wS;
    // odlot (nadmiar): obrót ω G wokół O i przesunięcie v G, G(τ) = (1 − e^(−kτ)) / k − (1 − e^(−4τ)) / 4
    const LT = this.lot, lo = L * 8, k = LT[lo + 3];
    if (k > 1e-4) {
      const tau = Math.max(czas - LT[lo + 7], 0);
      const G = (1 - Math.exp(-k * tau)) / Math.max(k, 1e-3) - (1 - Math.exp(-4 * tau)) / 4;
      const wx2 = LT[lo + 4], wy2 = LT[lo + 5], wz2 = LT[lo + 6], wl = Math.sqrt(wx2 * wx2 + wy2 * wy2 + wz2 * wz2);
      const qx = px - Ox, qy = py - Oy, qz = pz - Oz;
      let rx = qx, ry = qy, rz = qz;
      if (wl > 1e-6) {
        const ax = wx2 / wl, ay = wy2 / wl, az = wz2 / wl, ang = wl * G, ca = Math.cos(ang), sa = Math.sin(ang);
        const dt = ax * qx + ay * qy + az * qz;
        rx = qx * ca + (ay * qz - az * qy) * sa + ax * dt * (1 - ca);
        ry = qy * ca + (az * qx - ax * qz) * sa + ay * dt * (1 - ca);
        rz = qz * ca + (ax * qy - ay * qx) * sa + az * dt * (1 - ca);
      }
      px = Ox + rx + LT[lo] * G; py = Oy + ry + LT[lo + 1] * G; pz = Oz + rz + LT[lo + 2] * G;
    }
    out[0] = px; out[1] = py; out[2] = pz;
    return out;
  }

  /** Komórki zdarzenia (lista `_lista[0 … n)`, grupa w `_grupa`) → płatki brzegu i bryły po kilka komórek. */
  _brylyZdarzenia(st, n, teraz) {
    const nx = this.nx, ny = this.ny, nZ = this.n, grupa = this._grupa, region = this._region, kol = this._kolejka;
    const wl = st.wlasciciel;
    const wlasc = (k) => (wl ? wl[k] : 0);
    const sasiad = (k, d) => {
      const ix = k % nx, iy = (k - ix) / nx;
      if (d === 0) return ix > 0 ? k - 1 : -1;
      if (d === 1) return ix < nx - 1 ? k + 1 : -1;
      if (d === 2) return iy > 0 ? k - nx : -1;
      return iy < ny - 1 ? k + nx : -1;
    };
    // składowe spójne (ta sama grupa i to samo ciało w chwili śmierci)
    const skladowe = [];
    for (let q = 0; q < n; q++) {
      const k0 = this._lista[q];
      if (region[k0] !== -1) continue;
      const g = grupa[k0], w0 = wlasc(k0);
      const sk = [k0];
      region[k0] = -2;
      for (let h = 0; h < sk.length; h++) {
        const k = sk[h];
        for (let d = 0; d < 4; d++) {
          const c = sasiad(k, d);
          if (c < 0 || region[c] !== -1 || grupa[c] !== g || wlasc(c) !== w0) continue;
          region[c] = -2; sk.push(c);
        }
      }
      skladowe.push({ g, sk });
    }
    for (const { g, sk } of skladowe) {
      let komorki = sk;
      // płatki: brzeg krateru broni (komórki przy żywym kadłubie), najwyżej `platki` zdarzenia (styl 2 — `platki2`:
      // koziołkujące trójkąty płatków czytały się przy bryłach jak czarne igły i konfetti)
      const udzialPlatkow = this.styl >= 2 ? nZ.platki2 : nZ.platki;
      if (g === 0 && sk.length >= nZ.platkiOd && udzialPlatkow > 0) {
        const limit = Math.floor(sk.length * udzialPlatkow);
        const brzeg = [];
        for (const k of sk) {
          let zywy = false;
          for (let d = 0; d < 4 && !zywy; d++) { const c = sasiad(k, d); if (c >= 0 && st.cialo[c] >= 0) zywy = true; }
          if (zywy) brzeg.push(k);
        }
        brzeg.sort((a, b) => hasz(a, 71) - hasz(b, 71));
        const platki = new Set(brzeg.slice(0, limit));
        if (platki.size) {
          for (const k of platki) { this.los[k] = LOS.PLATKI; this.bryla[k] = -1; region[k] = -1; this.licz.platki++; }
          komorki = sk.filter((k) => !platki.has(k));
        }
      }
      for (const k of komorki) region[k] = -3;        // członek składowej, bez regionu
      // podział na bryły: składowa do brylaMax — jedna; większa — zalewanie z ziaren z losowym frontem
      const regiony = [];
      if (komorki.length <= nZ.brylaMax) {
        if (komorki.length) regiony.push(komorki.slice());
      } else {
        const ile = Math.max(2, Math.round(komorki.length / nZ.brylaCel));
        const cap = Math.ceil(nZ.brylaCel * 1.6);
        const porz = komorki.slice().sort((a, b) => hasz(a, 13) - hasz(b, 13));
        const ziarna = [];
        for (const k of porz) {
          if (ziarna.length >= ile) break;
          const kx = k % nx, ky = (k - kx) / nx;
          let blisko = false;
          for (const z of ziarna) { const zx = z % nx, zy = (z - zx) / nx; if ((zx - kx) ** 2 + (zy - ky) ** 2 < 2.3) { blisko = true; break; } }
          if (!blisko) ziarna.push(k);
        }
        let front = 0;
        for (let r = 0; r < ziarna.length; r++) { const k = ziarna[r]; region[k] = r; regiony.push([k]); kol[front++] = k; }
        // losowy front: zdejmowana komórka z haszu kroku; region pełny (cap) nie rośnie
        let krok = 0;
        while (front > 0) {
          const i = Math.floor(hasz(krok++, 97 + komorki.length) * front);
          const k = kol[i];
          kol[i] = kol[--front];
          const r = region[k];
          if (regiony[r].length >= cap) continue;
          for (let d = 0; d < 4; d++) {
            const c = sasiad(k, d);
            if (c < 0 || region[c] !== -3) continue;
            region[c] = r; regiony[r].push(c); kol[front++] = c;
          }
        }
        // reszta (odcięta przez pełne regiony): nowe ziarna z haszu i to samo zalewanie z limitem, aż nic nie zostanie
        for (const k0 of porz) {
          if (region[k0] !== -3) continue;
          const r = regiony.length;
          region[k0] = r; regiony.push([k0]); kol[0] = k0; front = 1;
          while (front > 0) {
            const i = Math.floor(hasz(krok++, 131 + komorki.length) * front);
            const k = kol[i];
            kol[i] = kol[--front];
            if (regiony[r].length >= cap) break;
            for (let d = 0; d < 4; d++) {
              const c = sasiad(k, d);
              if (c < 0 || region[c] !== -3 || regiony[r].length >= cap) continue;
              region[c] = r; regiony[r].push(c); kol[front++] = c;
            }
          }
        }
        // okruchy (1–2 komórki — wąskie słupy przez całą wysokość kadłuba, w locie czytały się jak czarne kolce) dołączają
        // do najmniejszego sąsiedniego regionu, jeśli ten nie przekroczy limitu o więcej niż 3
        for (let r = 0; r < regiony.length; r++) {
          const reg = regiony[r];
          if (reg.length === 0 || reg.length > 2) continue;
          let q = -1;
          for (const k of reg) for (let d = 0; d < 4; d++) {
            const c = sasiad(k, d);
            if (c < 0 || region[c] < 0 || region[c] === r) continue;
            const s = region[c];
            if (regiony[s].length + reg.length > cap + 3) continue;
            if (q < 0 || regiony[s].length < regiony[q].length) q = s;
          }
          if (q < 0) continue;
          for (const k of reg) { regiony[q].push(k); region[k] = q; }
          regiony[r] = [];
        }
      }
      if (this.styl >= 2) {
        // środek zdarzenia (składowa z płatkami): odrzut i rozchylenie brył od niego, wnętrze — ku ścianie krateru
        let ex = 0, ey = 0;
        for (const k of sk) { ex += this._sx(k); ey += this._sy(k); }
        ex /= sk.length; ey /= sk.length;
        for (const reg of regiony) if (reg.length) this._nowaBryla2(st, reg, g === 0 ? 'bron' : 'rozdarcie', teraz, ex, ey);
        // małe odłamy (grupa 2): wnętrze leci z górną bryłą (podpora −1 z kroku 1)
        if (g !== 2) this._wnetrzeDoSciany(st, komorki, ex, ey, teraz);
      } else {
        for (const reg of regiony) if (reg.length) this._nowaBryla(st, reg, g === 0 ? 'bron' : 'rozdarcie', teraz);
      }
      for (const k of sk) region[k] = -1;
    }
  }

  /**
   * Styl 2: WNĘTRZE komórek brył (kratownica, rury, zbiorniki — shader: warstwy wnętrza) zostaje jako złom przy ścianie
   * krateru: podpora = pierwsza żywa komórka ciała w kierunku OD środka zdarzenia (ex, ey); bez niej — ku żywej masie;
   * bez obu — wnętrze leci z górną bryłą (podpora −1). Warstwy układa `_ulozStosy2` (stare miejsce: komórka sprzed śmierci).
   */
  _wnetrzeDoSciany(st, komorki, ex, ey, teraz) {
    const cs = this.cs, wl = st.wlasciciel, _w = this._w2 || (this._w2 = [0, 0, 0]);
    this._zakresyKolumn(st);
    for (const k of komorki) {
      if (this.los[k] !== LOS.BRYLA || this.bryla[k] < 0) continue;
      const x = this._sx(k), y = this._sy(k), wk = wl ? wl[k] : 0;
      let dx = x - ex, dy = y - ey, dl = Math.sqrt(dx * dx + dy * dy);
      this._zywaMasa(st.cialo, x, y, 4, wk, _w);
      let mx = _w[0] - x, my = _w[1] - y;
      const ml = Math.sqrt(mx * mx + my * my);
      if (ml > 1e-6) { mx /= ml; my /= ml; }
      if (dl < cs * 0.3) { dx = mx; dy = my; dl = ml > 1e-6 ? 1 : 0; } else { dx /= dl; dy /= dl; }
      let pod = dl > 0 ? this._szukajPodpory(st.cialo, x, y, dx, dy, wk) : -1;
      if (pod < 0 && ml > 1e-6) { dx = mx; dy = my; pod = this._szukajPodpory(st.cialo, x, y, dx, dy, wk); }
      // ściana tylko w kolumnach swojego ciała (bez poszerzania rysunku kopii) — inaczej wnętrze leci z górną bryłą
      if (pod >= 0) { const c = st.cialo[pod], ix = k % this.nx; if (c < 0 || ix < this._ixMin[c] - 1 || ix > this._ixMax[c] + 1) pod = -1; }
      if (pod < 0) { this.podpora[k] = -1; continue; }
      this.podpora[k] = pod; this.kierX[k] = dx; this.kierY[k] = dy; this.warstwa[k] = -1; this.odstep[k] = -1;
      this.cialoSciany[k] = st.cialo[pod];
      this._staryX[k] = x + st.przesunOst[k * 2]; this._staryY[k] = y + st.przesunOst[k * 2 + 1];
      this._staryVX[k] = 0; this._staryVY[k] = 0;
      this.dX[k] = 0; this.dY[k] = 0; this.vX[k] = 0; this.vY[k] = 0; this.tR[k] = this._tS ?? teraz;
      this._ruszona[k] = 1; this._podporyZm[pod] = 1;
    }
  }

  /** Stos złomu bez podpory → bryła (geometria zostaje sprasowana), prędkość ginącej podpory (czoło tarana). */
  _brylaZeStosu(st, g, teraz) {
    const s = g[0];
    const kom = g.slice(1);
    // styl 5: jedna bryła na ARKUSZ (lider i członkowie — członków krok 2 pomija); arkusz w formowaniu wstaje płasko
    if (this.styl === 5) {
      for (const L of kom) {
        if (this.los[L] !== LOS.ZLOM) continue;
        if (this.lider[L] !== L) { this._nowaBryla2(st, [L], 'stos', teraz, 0, 0, s); continue; }
        if (this.tStart[L] > 1e8) this._wstan5(st, L, this._tS ?? teraz, true);
        const ark = [L];
        for (let k = 0; k < this.N; k++) if (k !== L && this.lider[k] === L && this.los[k] === LOS.ZLOM) { this.podpora[k] = s; ark.push(k); }
        this._nowaBryla2(st, ark, 'stos', teraz, 0, 0, s);
      }
      return;
    }
    // duży stos — po brylaMax komórek
    for (let i = 0; i < kom.length; i += this.n.brylaMax) {
      if (this.styl >= 2) this._nowaBryla2(st, kom.slice(i, i + this.n.brylaMax), 'stos', teraz, 0, 0, s);
      else this._nowaBryla(st, kom.slice(i, i + this.n.brylaMax), 'stos', teraz, s);
    }
  }

  /**
   * STYL 2 — nowa bryła z komórek `kom`: 'bron' | 'rozdarcie' — GÓRNA (pozycja i) i DOLNA (pozycja j, `bDol`) z odrzutem
   * i rozchyleniem od środka zdarzenia (ex, ey); 'stos' (s — martwa podpora) — jedna bryła ze sprasowanego stosu: środek
   * z pola wgnieceń OBRAZU, poprawka wgniecenia (obraz − stan martwej podpory, shader dokłada ją do kształtu) i
   * zamrożone przesunięcie przejścia każdej warstwy (Δ komórki, V = 0) — bryła startuje dokładnie z miejsca stosu.
   */
  _nowaBryla2(st, kom, rodzaj, teraz, ex, ey, s = -1) {
    const stos = rodzaj === 'stos';
    const i = this._wolnaBryla();
    if (i < 0) {
      for (const k of kom) { this.los[k] = LOS.PLATKI; this.bryla[k] = -1; this.brylaDol[k] = -1; this.podpora[k] = -1; this.licz.platki++; }
      return -1;
    }
    const b = this.b, cs = this.cs, sm = st.smierc, sp = st.smiercPoza, nZ = this.n;
    const _w = this._w2 || (this._w2 = [0, 0, 0]);
    const _m = this._m || (this._m = [0, 0, 0, 0]);
    const cx = this._cx || (this._cx = new Float32Array(this.N)), cy = this._cy || (this._cy = new Float32Array(this.N));
    let px = 0, py = 0, zlo = Infinity, zhi = -Infinity, zs = 0, tr = 0, kor = 0;
    let poprX = 0, poprY = 0;
    if (stos) {
      // poprawka wgniecenia martwej podpory: obraz (to, co narysowano) − stan (bufor shadera ma dla martwej przesunOst)
      this._wgn(st, s, _w);
      poprX = _w[0] - st.przesunOst[s * 2]; poprY = _w[1] - st.przesunOst[s * 2 + 1];
    }
    for (let q = 0; q < kom.length; q++) {
      const k = kom[q];
      if (stos) {
        this._wgn(st, s, _w);
        this.miejsceWarstwy2(k, _w[0], _w[1], this._tS ?? teraz, _m);
        cx[q] = _m[0]; cy[q] = _m[1];
        // przejście zamrożone: przesunięcie w chwili oderwania (shader bryły ze stosu dokłada Δ bez czasu)
        this.srodekWarstwy(k, _w[0], _w[1], _w);
        this.dX[k] = _m[0] - _w[0]; this.dY[k] = _m[1] - _w[1]; this.vX[k] = 0; this.vY[k] = 0;
        // styl 4: różnica głębokości płyty zamrożona w chwili oderwania (shader bryły ze stosu bierze ją w całości)
        if (this.styl >= 4) { this.warstwa[k] = this._zanik(k, this._tS ?? teraz)[0]; this.stos[k] = 0; }
      } else { cx[q] = this._sx(k) + st.przesunOst[k * 2]; cy[q] = this._sy(k) + st.przesunOst[k * 2 + 1]; }
      px += cx[q]; py += cy[q];
      if (this.trojkaty[k] > 0) { if (this.zMin[k] < zlo) zlo = this.zMin[k]; if (this.zMax[k] > zhi) zhi = this.zMax[k]; zs += this.zS[k]; kor++; }
      tr += this.trojkaty[k];
    }
    px /= kom.length; py /= kom.length;
    if (!(zhi >= zlo)) { zlo = -5; zhi = 5; }
    zs = kor ? zs / kor : (zlo + zhi) * 0.5;
    let rxy = 0;
    for (let q = 0; q < kom.length; q++) { const d = Math.sqrt((cx[q] - px) ** 2 + (cy[q] - py) ** 2); if (d > rxy) rxy = d; }
    rxy += cs * 0.75;
    const kp = stos ? s : kom[0];
    // styl 6: podpora ŻYWA (oderwanie nadmiaru) — poza i prędkość jej ciała teraz (`_pozaZywej6`), nie z chwili śmierci
    const zywaPod = this.lot3d && stos && st.cialo[s] >= 0;
    const P6 = zywaPod ? this._pozaZywej6(st, s) : null;
    const pc = P6 ? P6[0] : sp[kp * 4], ps = P6 ? P6[1] : sp[kp * 4 + 1], ptx = P6 ? P6[2] : sp[kp * 4 + 2], pty = P6 ? P6[3] : sp[kp * 4 + 3];
    const kz = Math.sqrt(pc * pc + ps * ps) || 1, cn = pc / kz, sn = ps / kz;
    let t0 = stos ? teraz : -1e9;
    if (!stos) for (const k of kom) if (sm[k * 4] > t0) t0 = sm[k * 4];
    let vrx = 0, vry = 0, vrz = 0, Px = 0, Py = 0, Pz = 0;
    if (stos) { vrx = P6 ? P6[4] : sm[s * 4 + 1]; vry = P6 ? P6[5] : sm[s * 4 + 2]; vrz = P6 ? 0 : sm[s * 4 + 3]; }
    else {
      for (const k of kom) {
        const k3 = k * 3, k4 = k * 4;
        if (rodzaj === 'bron') {
          const kx = st.kop ? st.kop[k3] : 0, ky = st.kop ? st.kop[k3 + 1] : 0;
          const ex2 = st.ped ? st.ped[k3] : 0, ey2 = st.ped ? st.ped[k3 + 1] : 0, ez2 = st.ped ? st.ped[k3 + 2] : 0;
          vrx += sm[k4 + 1] - kx - ex2; vry += sm[k4 + 2] - ky - ey2; vrz += sm[k4 + 3] - ez2;
          Px += ex2; Py += ey2; Pz += ez2;
        } else { vrx += sm[k4 + 1]; vry += sm[k4 + 2]; vrz += sm[k4 + 3]; }
      }
      const n = kom.length;
      vrx /= n; vry /= n; vrz /= n; Px /= n; Py /= n; Pz /= n;
    }
    // na zewnątrz od żywej masy w pobliżu (jak runda 1)
    this._zywaMasa(st.cialo, px, py, 4, -1, _w);
    let ox = px - _w[0], oy = py - _w[1];
    const ol = Math.sqrt(ox * ox + oy * oy);
    let so = 1;
    if (_w[2] > 0 && ol > 1e-6) { ox /= ol; oy /= ol; so = Math.min(1, ol / (1.2 * cs)); }
    else if (_w[2] > 0) { ox = 0; oy = 0; so = 0; }
    else { const l = Math.sqrt(px * px + py * py) || 1; ox = px / l; oy = py / l; }
    const owx = cn * ox - sn * oy, owy = sn * ox + cn * oy;
    const P = Math.sqrt(Px * Px + Py * Py + Pz * Pz);
    let wdx = owx, wdy = owy, wdz = 0;
    if (P > 1) { wdx = Px / P; wdy = Py / P; wdz = Pz / P; }
    const nr = this._nrBryly + 1;
    const h = hasz(nr, 5), h3 = hasz(nr, 41), h4 = hasz(nr, 43);
    let dx = wdx * 0.55 + owx * 1.1 * so, dy = wdy * 0.55 + owy * 1.1 * so;
    const doW = dx * owx + dy * owy;
    if (so > 0 && doW < 0) { dx -= owx * doW; dy -= owy * doW; }
    const v = rodzaj === 'bron'
      ? Math.min(nZ.vMax, Math.max(nZ.vMin, P * nZ.pedBroni / Math.sqrt(kom.length))) * (0.75 + 0.5 * h)
      : nZ.dryf + 12 * h;
    // kierunek odrzutu (świat): od środka zdarzenia, a bez niego (stos) — na zewnątrz
    let rx = px - ex, ry = py - ey;
    const rl = Math.sqrt(rx * rx + ry * ry);
    if (stos || rl < cs * 0.3) { rx = ox; ry = oy; } else { rx /= rl; ry /= rl; }
    const rwx = cn * rx - sn * ry, rwy = sn * rx + cn * ry;
    const V0 = stos ? 0 : nZ.odrzut * (0.7 + 0.6 * h3) * (rodzaj === 'bron' ? 1 : 0.45) / Math.sqrt(Math.max(1, kom.length / 4));
    const th0 = stos ? 0 : nZ.rozchyl * (0.6 + 0.6 * h4) * (rodzaj === 'bron' ? 1 : 0.6);
    // obrót: oś z haszu (przewaga osi poziomych), szybkość ∝ 16 / R
    const a1 = hasz(nr, 21) - 0.5, a2 = hasz(nr, 23) - 0.5, a3 = (hasz(nr, 29) - 0.5) * 0.5;
    const al = Math.sqrt(a1 * a1 + a2 * a2 + a3 * a3) || 1;
    // dolna bryła: styl 3 — więcej w bok, mniej w dół (wychodzi spod kadłuba, z jego cienia)
    const dolBok = this.styl >= 3 ? nZ.dolBok3 : nZ.dolBok, dolDol = this.styl >= 3 ? nZ.dolDol3 : 1;
    // styl 4, NADMIAR pełnej kolumny ('taran'): prędkość komórki + ruch WZDŁUŻ CZOŁA styku (oś e ⊥ kierunek zgniotu) na
    // zewnątrz — od żywej masy ofiary w promieniu 6 komórek (bez niej — strona z haszu), lekko w górę albo w dół
    const taranB = rodzaj === 'taran';
    let tbx = 0, tby = 0, tbv = 0, tbz = 0;
    if (taranB) {
      const k = kom[0], ex = -this.kierY[k], ey = this.kierX[k];
      this._zywaMasa(st.cialo, px, py, 6, st.wlasciciel ? st.wlasciciel[k] : -1, _w);
      const pr = (_w[0] - px) * ex + (_w[1] - py) * ey;
      const zn = _w[2] > 0 && Math.abs(pr) > cs * 0.3 ? (pr > 0 ? -1 : 1) : (hasz(k, 193) < 0.5 ? 1 : -1);
      tbx = (cn * ex - sn * ey) * zn; tby = (sn * ex + cn * ey) * zn;
      tbv = nZ.vBok4 + (nZ.vBok4Max - nZ.vBok4) * hasz(k, 197);
      tbz = (hasz(k, 199) < 0.5 ? 1 : -1) * nZ.wznos4 * (0.5 + 0.5 * hasz(k, 211));
    }
    const ustaw = (j, czesc) => {
      // czesc: 0 — cała (stos), 1 — górna, 2 — dolna
      const zA = czesc === 2 ? zlo : czesc === 1 ? zs : zlo, zB = czesc === 2 ? zs : zhi;
      const pz = (zA + zB) * 0.5, hz = Math.max(1, (zB - zA) * 0.5);
      const R = Math.sqrt(rxy * rxy + hz * hz);
      let dz;
      if (czesc === 2) dz = Math.min(-0.3, wdz * 0.55 - 0.25 - 0.6 * (1 - so));
      else if (czesc === 1) dz = Math.max(0.35, wdz * 0.55 + 0.25 + 0.85 * (1 - so));
      else dz = wdz * 0.55 + 0.25 + 0.85 * (1 - so);
      let ddx = dx, ddy = dy;
      const dl = Math.sqrt(ddx * ddx + ddy * ddy + dz * dz) || 1;
      ddx /= dl; ddy /= dl; dz /= dl;
      const vv = czesc === 2 ? v * 0.8 : v;
      if (czesc === 2) { ddx *= dolBok; ddy *= dolBok; dz *= dolDol; }
      const wsk = (czesc === 1 ? nZ.obrotGora : czesc === 2 ? nZ.obrotDol : 0.6) * (czesc === 2 ? -1 : 1);
      const w = nZ.obrot * (0.3 + 0.8 * hasz(nr, 31)) * Math.min(1.3, Math.max(0.15, 16 / R)) * (stos ? 1 : rodzaj === 'bron' ? 1 : 0.7) * wsk;
      b.px[j] = px; b.py[j] = py; b.pz[j] = pz; b.t0[j] = t0;
      b.vx[j] = vrx + ddx * vv; b.vy[j] = vry + ddy * vv; b.vz[j] = vrz + dz * vv;
      b.wx[j] = a1 / al * w; b.wy[j] = a2 / al * w; b.wz[j] = a3 / al * w;
      b.pc[j] = pc; b.ps[j] = ps; b.ptx[j] = ptx; b.pty[j] = pty;
      b.r[j] = R * kz; b.zywa[j] = 1; b.nr[j] = nr;
      const zn = czesc === 2 ? -1 : 1, Vd = czesc === 2 ? V0 * 0.8 : V0;
      const bok = czesc === 2 ? dolBok : 1;
      b.v0x[j] = rwx * 0.75 * Vd * bok; b.v0y[j] = rwy * 0.75 * Vd * bok; b.v0z[j] = zn * 0.65 * Vd * (czesc === 2 ? dolDol : 1); b.k0[j] = nZ.odrzutTempo;
      // rozchylenie: oś = ẑ × r̂ (styczna do krateru); +θ — wewnętrzna krawędź w górę (górna), dolna — odwrotnie
      const th = zn * th0;
      b.ox[j] = -rwy * th; b.oy[j] = rwx * th; b.oz[j] = 0;
      b.cx[j] = stos ? poprX : 0; b.cy[j] = stos ? poprY : 0;
      b.dolna[j] = czesc === 2 ? 1 : 0;
      if (taranB) {
        // nadmiar (styl 4): bez odrzutu i rozchylenia, prędkość w bok, wolny obrót; dolna — trochę wolniej i w dół
        // stały ruch: w bok (+ lekko w pionie); ruch okrętów w miejscu styku (prędkość komórki) — przez człon odrzutu
        // v0 · (1 − e^(−k (t + τ))) / k z k = |v| / droga4 (wygasa jak hamowanie okrętów), przesunięcie startu o v0 · droga(0)
        // odjęte w pozie — bryła rusza dokładnie z miejsca komórki
        const vb = czesc === 2 ? tbv * 0.85 : tbv, zz = czesc === 2 ? -Math.abs(tbz) * 0.7 - 0.1 : tbz;
        b.vx[j] = tbx * vb; b.vy[j] = tby * vb; b.vz[j] = zz * vb;
        const wo = nZ.obrot4 * (0.3 + 0.7 * hasz(nr, 31)) * (czesc === 2 ? -1 : 1);
        b.wx[j] = a1 / al * wo; b.wy[j] = a2 / al * wo; b.wz[j] = a3 / al * wo;
        const vc = Math.sqrt(vrx * vrx + vry * vry + vrz * vrz), k0 = Math.min(3, Math.max(0.15, vc / Math.max(nZ.droga4, 1)));
        const g0 = odrzutDroga(k0, 0);
        b.v0x[j] = vrx; b.v0y[j] = vry; b.v0z[j] = vrz; b.k0[j] = k0;
        b.ptx[j] -= vrx * g0; b.pty[j] -= vry * g0;
        b.ox[j] = 0; b.oy[j] = 0; b.oz[j] = 0;
      }
      if (stos && this.styl === 5 && !this.lot3d) {
        // styl 5: arkusz, którego podpora zginęła — ruch podpory i dryf na zewnątrz WYGASAJĄ jak hamowanie okrętów
        // (k = |v| / droga4, wzór nadmiaru stylu 4): bryła zostaje przy ranie, nie leci tysiące j. ze stałą prędkością
        // podpory z chwili śmierci; przesunięcie startu odjęte w pozie — rusza dokładnie z miejsca arkusza
        const ux = b.vx[j], uy = b.vy[j], uz = b.vz[j];
        const vc = Math.sqrt(vrx * vrx + vry * vry + vrz * vrz), k0 = Math.min(3, Math.max(0.15, vc / Math.max(nZ.droga4, 1)));
        const g0 = odrzutDroga(k0, 0);
        b.v0x[j] = ux; b.v0y[j] = uy; b.v0z[j] = uz; b.k0[j] = k0;
        b.vx[j] = 0; b.vy[j] = 0; b.vz[j] = 0;
        b.ptx[j] -= ux * g0; b.pty[j] -= uy * g0;
        b.pz[j] -= uz * g0 / kz;
      }
      // styl 6: lot w próżni w pełnym 3D (stała prędkość i obrót, bez odrzutu, rozchylenia i wygaszania)
      if (this.lot3d) this._lot6(st, kom, rodzaj, j, czesc, vrx, vry, vrz, owx, owy, so, wdx, wdy, wdz, P, R, cn, sn, nr);
    };
    this._nrBryly = nr;
    if (stos) {
      ustaw(i, 0);
      b.komorek[i] = kom.length; b.trojkatow[i] = tr; b.los[i] = LOS.BRYLA_ZE_ZLOMU; b.para[i] = -1;
      for (const k of kom) { this.los[k] = LOS.BRYLA_ZE_ZLOMU; this.bryla[k] = i; this.brylaDol[k] = -1; }
      this.licz.brylyZeZlomu++;
      return i;
    }
    ustaw(i, 1);
    b.komorek[i] = kom.length; b.trojkatow[i] = tr; b.los[i] = LOS.BRYLA;
    if (taranB) {
      // nadmiar (styl 4): JEDNA bryła — cała komórka spłaszczona w grubą płytę pod pokładem (shader: wiersz 7 .w = 2),
      // więc środek obrotu na wysokości pokładu, promień płyty
      const k = kom[0];
      b.pz[i] = this.zP[k] - cs * 0.08;
      b.r[i] = (cs * 0.75 + cs * 0.1) * kz;
      b.para[i] = -1;
      this.plyta.fill(0, k * 12, k * 12 + 12); this.plyta[k * 12 + 11] = 2;
      for (const q of kom) { this.los[q] = LOS.BRYLA; this.bryla[q] = i; this.brylaDol[q] = -1; }
      this.licz.bryly++;
      return i;
    }
    const j = this._wolnaBryla();
    if (j >= 0) {
      ustaw(j, 2);
      b.komorek[j] = 0; b.trojkatow[j] = 0; b.los[j] = LOS.BRYLA; b.para[j] = i;
    }
    b.para[i] = j;
    for (const k of kom) { this.los[k] = LOS.BRYLA; this.bryla[k] = i; this.brylaDol[k] = j; }
    this.licz.bryly++;
    return i;
  }

  /**
   * STYL 6 — ruch bryły j (część `czesc`: 0 stos, 1 górna, 2 dolna) w próżni: prędkość = prędkość komórki w chwili
   * oderwania (vr — świat; podpora żywa: ruch jej ciała w punkcie + `ped6` × prędkość wciskania) + WYRZUT od miejsca
   * zderzenia: kierunek z pełnej kuli (hasz bryły) z przewagą „na zewnątrz od żywej masy” (ow, waga `so`), kierunku
   * uderzenia (pęd broni / wciskanie — kierunek tarana) i pionu (górna w górę, dolna w dół, reszta w obie strony),
   * wielkość `wyrzut6` × energia / √komórek (małe szybko, duże wolno). Obrót stały wokół osi z kuli, ∝ 16 / R. Bez
   * odrzutu (v0, k), rozchylenia i wygaszania — ruch jednostajny (shader i `pozycjaBryly` dają wtedy p + v t).
   */
  _lot6(st, kom, rodzaj, j, czesc, vrx, vry, vrz, owx, owy, so, wdx, wdy, wdz, P, R, cn, sn, nr) {
    const nZ = this.n, b = this.b, n = kom.length;
    const zywa = rodzaj === 'stos' && this._zywa6 === true;
    // energia: wciskanie metalu w styku (|kop| średnio; kierunek — świat), broń — pęd broni
    let kx = 0, ky = 0, e = 0;
    if (st.kop) for (const k of kom) { const a = st.kop[k * 3], c = st.kop[k * 3 + 1]; kx += a; ky += c; e += Math.sqrt(a * a + c * c); }
    kx /= n; ky /= n; e /= n;
    if (rodzaj !== 'bron' && this.energiaStyku > e) e = this.energiaStyku;
    const kl = Math.sqrt(kx * kx + ky * ky);
    let vEj;
    if (rodzaj === 'bron') vEj = Math.min(nZ.vMax, Math.max(nZ.vMin, P * nZ.pedBroni / Math.sqrt(n)));
    else vEj = Math.min(nZ.v6Max, Math.max(this.maleOdlamy ? nZ.v6MinM : nZ.v6Min, nZ.wyrzut6 * Math.max(e, nZ.e6Min) / Math.sqrt(n)));
    vEj *= 0.65 + 0.7 * hasz(nr * 4 + czesc, 601);
    // kierunek z kuli (równomiernie) + przewagi
    const u = hasz(nr * 4 + czesc, 603) * 2 - 1, a = hasz(nr * 4 + czesc, 605) * Math.PI * 2, rr = Math.sqrt(Math.max(0, 1 - u * u));
    let ix = rr * Math.cos(a) * nZ.kula6 + owx * so * nZ.zewn6, iy = rr * Math.sin(a) * nZ.kula6 + owy * so * nZ.zewn6;
    let iz = u * nZ.kula6;
    if (rodzaj === 'bron' && P > 1) { ix += wdx * nZ.ud6; iy += wdy * nZ.ud6; iz += wdz * nZ.ud6; }
    else if (kl > 1) { ix += (kx / kl) * nZ.ud6; iy += (ky / kl) * nZ.ud6; }
    const pion = this.maleOdlamy ? nZ.pion6m : nZ.pion6;
    iz += czesc === 1 ? pion : czesc === 2 ? -pion : (hasz(nr * 4 + czesc, 607) < 0.55 ? 1 : -1) * pion;
    const il = Math.sqrt(ix * ix + iy * iy + iz * iz) || 1;
    ix /= il; iy /= il; iz /= il;
    // nowy tryb: pion wyrzutu co najmniej `vz6m` × wyrzut (znak z kierunku) — kawałek wychodzi z płaszczyzny gry
    if (this.maleOdlamy && Math.abs(iz) < nZ.vz6m) {
      const zn = iz < 0 ? -1 : 1, h = Math.sqrt(ix * ix + iy * iy) || 1, r = Math.sqrt(1 - nZ.vz6m * nZ.vz6m);
      ix = (ix / h) * r; iy = (iy / h) * r; iz = zn * nZ.vz6m;
    }
    const ped = zywa ? nZ.ped6 : 0;
    b.vx[j] = vrx + ix * vEj + kx * ped; b.vy[j] = vry + iy * vEj + ky * ped; b.vz[j] = vrz + iz * vEj;
    b.v0x[j] = 0; b.v0y[j] = 0; b.v0z[j] = 0; b.k0[j] = 0;
    b.ox[j] = 0; b.oy[j] = 0; b.oz[j] = 0;
    // koziołkowanie wokół wszystkich trzech osi (oś z pełnej kuli), ∝ 16 / R
    const qu = hasz(nr * 4 + czesc, 611) * 2 - 1, qa = hasz(nr * 4 + czesc, 613) * Math.PI * 2, qr = Math.sqrt(Math.max(0, 1 - qu * qu));
    const w = this.maleOdlamy
      ? nZ.obrot6m * (0.6 + 0.8 * hasz(nr * 4 + czesc, 617)) * Math.min(2, Math.max(0.45, 16 / Math.max(R, 1)))
      : nZ.obrot6 * (0.4 + 0.9 * hasz(nr * 4 + czesc, 617)) * Math.min(2.5, Math.max(0.2, 16 / Math.max(R, 1)));
    b.wx[j] = qr * Math.cos(qa) * w; b.wy[j] = qr * Math.sin(qa) * w; b.wz[j] = qu * w;
  }

  /**
   * STYL 6: poza ciała ŻYWEJ podpory s w obrazie (gładki obraz: ½ (P_{N−1} + P_{N−2}), wspólne jądro: ¼ P_{N−1} + ½ P_{N−2}
   * + ¼ P_{N−3} — jak poza śmierci komórki,
   * `fizyka/cialo.js`; bez historii — poza z końca kroku) i prędkość świata tego ciała w punkcie podpory →
   * [c, s, tx, ty, vx, vy] (tablica wielokrotnego użytku).
   */
  _pozaZywej6(st, s) {
    const out = this._p6 || (this._p6 = new Float64Array(6));
    const nr = st.cialo[s], A = st.ciala[nr];
    const a1 = st.cialaPrzed ? st.cialaPrzed[nr] : null, a2 = st.cialaPrzed2 ? st.cialaPrzed2[nr] : null;
    let c = A.c, sn = A.s, tx = A.tx, ty = A.ty;
    if (a1 && a1.zywe && this.obrazSpline) {
      // wspólne jądro: obraz w chwili α = 0 (skala okrętu — długość (c, s) z historii)
      const k = Math.sqrt(a1.c * a1.c + a1.s * a1.s) || 1;
      const p = pozaStartuObrazu(a1, a2, st.cialaPrzed3 ? st.cialaPrzed3[nr] : null, this._p6r || (this._p6r = { c: 1, s: 0, tx: 0, ty: 0, x: 0, y: 0, kat: 0 }));
      c = p.c * k; sn = p.s * k; tx = p.tx; ty = p.ty;
    } else if (a1 && a1.zywe) {
      const b2 = a2 && a2.zywe ? a2 : a1;
      const k = Math.sqrt(a1.c * a1.c + a1.s * a1.s) || 1;
      c = a1.c * 0.5 + b2.c * 0.5; sn = a1.s * 0.5 + b2.s * 0.5;
      const l = (Math.sqrt(c * c + sn * sn) || 1) / k;
      c /= l; sn /= l; tx = (a1.tx + b2.tx) * 0.5; ty = (a1.ty + b2.ty) * 0.5;
    }
    const px = this._sx(s) + (st.przesun ? st.przesun[s * 2] : 0), py = this._sy(s) + (st.przesun ? st.przesun[s * 2 + 1] : 0);
    const X = A.c * px - A.s * py + A.tx, Y = A.s * px + A.c * py + A.ty;
    out[0] = c; out[1] = sn; out[2] = tx; out[3] = ty;
    out[4] = A.vx - A.w * (Y - A.y); out[5] = A.vy + A.w * (X - A.x);
    return out;
  }

  /**
   * STYL 6: arkusz NADMIARU L odrywa się od razu jako BRYŁA (ze swoimi członkami; podpora żywa) — leci w świecie
   * z ruchem ciała podpory, częścią prędkości wciskania i wyrzutem 3D (`_lot6`), nie w układzie ofiary.
   */
  _oderwij6(st, L, tS) {
    const s = this.podpora[L];
    if (s < 0 || st.cialo[s] < 0) return;
    const ark = [L];
    for (let k = 0; k < this.N; k++) if (k !== L && this.lider[k] === L && this.los[k] === LOS.ZLOM) { this.podpora[k] = s; ark.push(k); }
    for (const k of ark) this.zNadmiaru[k] = 1;
    this._zywa6 = true;
    try { this._nowaBryla2(st, ark, 'stos', tS, 0, 0, s); } finally { this._zywa6 = false; }
    this.licz.nadmiar = (this.licz.nadmiar || 0) + 1;
    this.wersja++;
  }

  /** Wolna pozycja tabeli brył (−1 — pełna: komórki zostają płatkami). */
  _wolnaBryla() {
    const b = this.b;
    for (let i = 0; i < this.M; i++) if (!b.zywa[i] && b.komorek[i] === 0) return i;
    return -1;
  }

  /**
   * Nowa bryła z komórek `kom` (jedno ciało, jedno zdarzenie). `rodzaj`: 'bron' | 'rozdarcie' | 'stos' (s — stara podpora
   * stosu). Środek, promień, poza, prędkość i obrót; komórki dostają los BRYLA / BRYLA_ZE_ZLOMU.
   */
  _nowaBryla(st, kom, rodzaj, teraz, s = -1) {
    const i = this._wolnaBryla();
    const stos = rodzaj === 'stos';
    if (i < 0) {
      for (const k of kom) { this.los[k] = LOS.PLATKI; this.bryla[k] = -1; this.licz.platki++; }
      return -1;
    }
    const b = this.b, cs = this.cs, sm = st.smierc, sp = st.smiercPoza, nZ = this.n;
    const _w = this._w2 || (this._w2 = [0, 0, 0]);
    // środek (układ okrętu): komórki z wgnieceniem sprzed śmierci, stos — środki warstw przy zamrożonej podporze
    let px = 0, py = 0, zlo = Infinity, zhi = -Infinity, tr = 0;
    const cx = this._cx || (this._cx = new Float32Array(this.N)), cy = this._cy || (this._cy = new Float32Array(this.N));
    for (let q = 0; q < kom.length; q++) {
      const k = kom[q];
      if (stos) { this._wgn(st, s, _w, true); this.srodekWarstwy(k, _w[0], _w[1], _w); cx[q] = _w[0]; cy[q] = _w[1]; }
      else { cx[q] = this._sx(k) + st.przesunOst[k * 2]; cy[q] = this._sy(k) + st.przesunOst[k * 2 + 1]; }
      px += cx[q]; py += cy[q];
      if (this.trojkaty[k] > 0) { if (this.zMin[k] < zlo) zlo = this.zMin[k]; if (this.zMax[k] > zhi) zhi = this.zMax[k]; }
      tr += this.trojkaty[k];
    }
    px /= kom.length; py /= kom.length;
    if (!(zhi >= zlo)) { zlo = -5; zhi = 5; }
    const pz = (zlo + zhi) * 0.5, hz = (zhi - zlo) * 0.5;
    let rxy = 0;
    for (let q = 0; q < kom.length; q++) { const d = Math.sqrt((cx[q] - px) ** 2 + (cy[q] - py) ** 2); if (d > rxy) rxy = d; }
    rxy += cs * 0.75;
    const R = Math.sqrt(rxy * rxy + hz * hz);
    // poza oderwania i czas: komórka zdarzenia (stos — ginąca podpora)
    const kp = stos ? s : kom[0];
    const pc = sp[kp * 4], ps = sp[kp * 4 + 1], ptx = sp[kp * 4 + 2], pty = sp[kp * 4 + 3];
    const kz = Math.sqrt(pc * pc + ps * ps) || 1, cn = pc / kz, sn = ps / kz;
    let t0 = stos ? teraz : -1e9;
    if (!stos) for (const k of kom) if (sm[k * 4] > t0) t0 = sm[k * 4];
    // prędkość: ruch ciała (broń: bez pędu broni i odrzutu węzła) albo prędkość węzła (czoło tarana, rozdarcie)
    let vrx = 0, vry = 0, vrz = 0, Px = 0, Py = 0, Pz = 0;
    if (stos) { vrx = sm[s * 4 + 1]; vry = sm[s * 4 + 2]; vrz = sm[s * 4 + 3]; }
    else {
      for (const k of kom) {
        const k3 = k * 3, k4 = k * 4;
        if (rodzaj === 'bron') {
          const kx = st.kop ? st.kop[k3] : 0, ky = st.kop ? st.kop[k3 + 1] : 0;
          const ex = st.ped ? st.ped[k3] : 0, ey = st.ped ? st.ped[k3 + 1] : 0, ez = st.ped ? st.ped[k3 + 2] : 0;
          vrx += sm[k4 + 1] - kx - ex; vry += sm[k4 + 2] - ky - ey; vrz += sm[k4 + 3] - ez;
          Px += ex; Py += ey; Pz += ez;
        } else { vrx += sm[k4 + 1]; vry += sm[k4 + 2]; vrz += sm[k4 + 3]; }
      }
      const n = kom.length;
      vrx /= n; vry /= n; vrz /= n; Px /= n; Py /= n; Pz /= n;
    }
    // na zewnątrz od żywej masy w pobliżu (układ okrętu → świat obrotem pozy)
    this._zywaMasa(st.cialo, px, py, 4, -1, _w);
    let ox = px - _w[0], oy = py - _w[1];
    const ol = Math.sqrt(ox * ox + oy * oy);
    let so = 1;
    if (_w[2] > 0 && ol > 1e-6) { ox /= ol; oy /= ol; so = Math.min(1, ol / (1.2 * cs)); }
    else if (_w[2] > 0) { ox = 0; oy = 0; so = 0; }
    else { const l = Math.sqrt(px * px + py * py) || 1; ox = px / l; oy = py / l; }
    const owx = cn * ox - sn * oy, owy = sn * ox + cn * oy;
    const P = Math.sqrt(Px * Px + Py * Py + Pz * Pz);
    let wdx = owx, wdy = owy, wdz = 0;
    if (P > 1) { wdx = Px / P; wdy = Py / P; wdz = Pz / P; }
    const h = hasz(this._nrBryly + 1, 5), h2 = hasz(this._nrBryly + 1, 9);
    let dx = wdx * 0.55 + owx * 1.1 * so, dy = wdy * 0.55 + owy * 1.1 * so;
    const doW = dx * owx + dy * owy;
    if (so > 0 && doW < 0) { dx -= owx * doW; dy -= owy * doW; }
    let dz = wdz * 0.55 + 0.25 + 0.85 * (1 - so);
    if (h2 < 0.22 && so < 0.6) dz = -dz * 0.6;
    const dl = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
    dx /= dl; dy /= dl; dz /= dl;
    const v = rodzaj === 'bron'
      ? Math.min(nZ.vMax, Math.max(nZ.vMin, P * nZ.pedBroni / Math.sqrt(kom.length))) * (0.75 + 0.5 * h)
      : nZ.dryf + 12 * h;
    // obrót: oś z haszu (przewaga osi poziomych — koziołkowanie), szybkość ∝ 16 / R
    const a1 = hasz(this._nrBryly + 1, 21) - 0.5, a2 = hasz(this._nrBryly + 1, 23) - 0.5, a3 = (hasz(this._nrBryly + 1, 29) - 0.5) * 0.5;
    const al = Math.sqrt(a1 * a1 + a2 * a2 + a3 * a3) || 1;
    const w = nZ.obrot * (0.3 + 0.8 * hasz(this._nrBryly + 1, 31)) * Math.min(1.3, Math.max(0.15, 16 / R)) * (stos ? 0.6 : rodzaj === 'bron' ? 1 : 0.7);
    b.px[i] = px; b.py[i] = py; b.pz[i] = pz; b.t0[i] = t0;
    b.vx[i] = vrx + dx * v; b.vy[i] = vry + dy * v; b.vz[i] = vrz + dz * v;
    b.wx[i] = a1 / al * w; b.wy[i] = a2 / al * w; b.wz[i] = a3 / al * w;
    b.pc[i] = pc; b.ps[i] = ps; b.ptx[i] = ptx; b.pty[i] = pty;
    b.r[i] = R * kz; b.zywa[i] = 1; b.komorek[i] = kom.length; b.trojkatow[i] = tr; b.nr[i] = ++this._nrBryly;
    b.los[i] = stos ? LOS.BRYLA_ZE_ZLOMU : LOS.BRYLA;
    for (const k of kom) { this.los[k] = stos ? LOS.BRYLA_ZE_ZLOMU : LOS.BRYLA; this.bryla[k] = i; }
    if (stos) this.licz.brylyZeZlomu++; else this.licz.bryly++;
    return i;
  }

  // ---------------------------------------------------------------------------------------------- bryły w czasie

  /** Środek bryły i w świecie dema w chwili `czas` → out [X, Y, Z]. */
  pozycjaBryly(i, czas, out) {
    const b = this.b, t = Math.max(0, czas - b.t0[i]);
    const kz = Math.sqrt(b.pc[i] * b.pc[i] + b.ps[i] * b.ps[i]) || 1;
    out[0] = b.pc[i] * b.px[i] - b.ps[i] * b.py[i] + b.ptx[i] + b.vx[i] * t;
    out[1] = b.ps[i] * b.px[i] + b.pc[i] * b.py[i] + b.pty[i] + b.vy[i] * t;
    out[2] = b.pz[i] * kz + b.vz[i] * t;
    // styl 2: odrzut v0 · (1 − e^(−k (t + τ))) / k (ten sam wzór co shader; styl 1 — v0 = 0)
    if (b.k0[i] > 0) {
      const g = odrzutDroga(b.k0[i], t);
      out[0] += b.v0x[i] * g; out[1] += b.v0y[i] * g; out[2] += b.v0z[i] * g;
    }
    return out;
  }

  /**
   * BUDŻET: komórek w żywych bryłach najwyżej `budzetKomorek` — ponad to znikają NAJSTARSZE bryły, i tylko te poza
   * kadrem (`wKadrze(X, Y, Z, R)` — świat dema; bez funkcji — żadna). Zwraca liczbę usuniętych (zmiana → `wersja`).
   */
  budzet(czas, wKadrze) {
    const b = this.b, M = this.M;
    let ile = 0;
    for (let i = 0; i < M; i++) if (b.zywa[i]) ile += b.komorek[i];
    const limit = this.styl >= 3 ? this.n.budzetKomorek3 : this.n.budzetKomorek;
    if (ile <= limit || typeof wKadrze !== 'function') return 0;
    const _p = this._p || (this._p = [0, 0, 0]);
    let usuniete = 0;
    while (ile > limit) {
      let best = -1;
      for (let i = 0; i < M; i++) {
        if (!b.zywa[i] || b.dolna[i] || (best >= 0 && b.nr[i] >= b.nr[best])) continue;
        this.pozycjaBryly(i, czas, _p);
        if (wKadrze(_p[0], _p[1], _p[2], b.r[i])) continue;
        best = i;
      }
      if (best < 0) break;
      ile -= b.komorek[best];
      this.usunBryle(best);
      usuniete++;
    }
    return usuniete;
  }

  /** Bryła znika (komórki — los BRAK, pozycja tabeli wolna). */
  usunBryle(i) {
    const b = this.b;
    if (!b.zywa[i]) return;
    for (let k = 0; k < this.N; k++) if (this.bryla[k] === i) { this.los[k] = LOS.BRAK; this.bryla[k] = -1; this.brylaDol[k] = -1; }
    b.zywa[i] = 0; b.komorek[i] = 0; b.trojkatow[i] = 0;
    // styl 2: dolna bryła pary znika razem z górną
    const j = b.para[i];
    if (j >= 0 && b.dolna[j]) { b.zywa[j] = 0; b.komorek[j] = 0; b.para[j] = -1; b.dolna[j] = 0; }
    b.para[i] = -1;
    this.licz.usuniete++;
    this.wersja++;
  }

  /** Żywe bryły: liczba, komórki, trójkąty (dolne bryły stylu 2 — `brylyDolne`, bez komórek). */
  podsumowanie() {
    const b = this.b;
    let bryly = 0, komorki = 0, trojkaty = 0, dolne = 0;
    for (let i = 0; i < this.M; i++) {
      if (!b.zywa[i]) continue;
      if (b.dolna[i]) { dolne++; continue; }
      bryly++; komorki += b.komorek[i]; trojkaty += b.trojkatow[i];
    }
    let zlom = 0, platki = 0, wnetrze = 0;
    for (let k = 0; k < this.N; k++) {
      if (this.los[k] === LOS.ZLOM) zlom++;
      else if (this.styl >= 2 && this.los[k] === LOS.BRYLA && this.podpora[k] >= 0) wnetrze++;
    }
    platki = this.licz.platki;
    return { bryly, komorkiBryl: komorki, trojkatyBryl: trojkaty, komorkiZlomu: zlom, platki, brylyDolne: dolne, wnetrzePrzyScianie: wnetrze, licz: { ...this.licz } };
  }

  // ------------------------------------------------------------------------------------------------- zapis buforów

  /** Wiersz 3 komórki k: los, nr bryły w TABELI (z bazą okrętu; −1 — brak) i nr bryły dolnej + 1 (0 — brak; styl 1 — 0). */
  wiersz3(k, out, o) {
    const los = this.los[k];
    out[o + 1] = los;
    out[o + 2] = (los === LOS.BRYLA || los === LOS.BRYLA_ZE_ZLOMU) && this.bryla[k] >= 0 ? this.bazaBryl + this.bryla[k] : -1;
    out[o + 3] = los === LOS.BRYLA && this.brylaDol[k] >= 0 ? this.bazaBryl + this.brylaDol[k] + 1 : 0;
  }

  /**
   * Bufor złomu: WIERSZE_ZLOMU × vec4 na komórkę od komórki `baza` — (podpora, dx, dy, tR), (Δx, Δy, warstwa, grubość stosu
   * — styl 2; styl 1: 0),
   * (Vx, Vy, odstęp, grubość warstwy — styl 2; styl 1: zera), (zS, zT, zMin, zMax), (zPokładu, zDna, pokrycie, znacznik maski — wiersz 4, czyta tylko styl 3 i maska 2).
   */
  zapiszZlom(tab, baza) {
    const W = WIERSZE_ZLOMU * 4;
    for (let k = 0; k < this.N; k++) {
      const o = (baza + k) * W;
      tab[o] = this.podpora[k]; tab[o + 1] = this.kierX[k]; tab[o + 2] = this.kierY[k]; tab[o + 3] = this.tR[k];
      tab[o + 4] = this.dX[k]; tab[o + 5] = this.dY[k]; tab[o + 6] = this.warstwa[k]; tab[o + 7] = this.stos[k];
      tab[o + 8] = this.vX[k]; tab[o + 9] = this.vY[k]; tab[o + 10] = this.odstep[k]; tab[o + 11] = this.grub[k];
      tab[o + 12] = this.zS[k]; tab[o + 13] = this.zT[k]; tab[o + 14] = this.zMin[k]; tab[o + 15] = this.zMax[k];
      tab[o + 16] = this.zP[k]; tab[o + 17] = this.zD[k]; tab[o + 18] = this.pokrycie[k]; tab[o + 19] = this.znacznik[k];
      // wiersze 5–7: parametry płyty sterty (styl 4) / arkusza (styl 5)
      const P = this.plyta, p = k * 12;
      for (let j = 0; j < 12; j++) tab[o + 20 + j] = P[p + j];
      // wiersze 8–11 (styl 5): prostokąt arkusza, (lider, pas, 0, chwila wstawania lidera), odlot (v, k), (ω, t0)
      const R = this.prost, L = this.lider[k], LT = this.lot;
      tab[o + 32] = R[k * 4]; tab[o + 33] = R[k * 4 + 1]; tab[o + 34] = R[k * 4 + 2]; tab[o + 35] = R[k * 4 + 3];
      tab[o + 36] = L; tab[o + 37] = this.eOff[k]; tab[o + 38] = 0; tab[o + 39] = this.tStart[k];
      for (let j = 0; j < 8; j++) tab[o + 40 + j] = LT[k * 8 + j];
    }
  }

  /**
   * Styl 4: komórki ZŁOMU z płytą (los ZLOM, podpora ≥ 0) → `out` (Float32Array, numery komórek okrętu), zwraca ich liczbę
   * (instancje siatki płyt, `obraz/okret.js`); `losy` = LOS.BRYLA_ZE_ZLOMU — komórki stosów, które odpadły jako bryły
   * (kopia brył płyt).
   */
  listaPlyt(out, los = LOS.ZLOM) {
    let n = 0;
    if (!this.wlaczony || this.styl < 4) return 0;
    const s5 = this.styl === 5;
    for (let k = 0; k < this.N; k++) {
      if (this.los[k] !== los) continue;
      // styl 5: instancja = arkusz (lider, który już wstał)
      if (s5 && (this.lider[k] !== k || this.tStart[k] > 1e8)) continue;
      if (los === LOS.ZLOM && this.podpora[k] < 0) continue;
      if (los === LOS.BRYLA_ZE_ZLOMU && !(this.bryla[k] >= 0 && this.b.zywa[this.bryla[k]])) continue;
      out[n++] = k;
    }
    return n;
  }

  /** Znacznik maski komórek (maska pomiarowa 2): komórki z listy `komorki` dostają 1, reszta 0 (`wersja` rośnie). */
  oznacz(komorki) {
    this.znacznik.fill(0);
    for (const k of komorki || []) if (k >= 0 && k < this.N) this.znacznik[k] = 1;
    this.wersja++;
  }

  /**
   * Tabela brył: WIERSZE_BRYLY × vec4 na bryłę od pozycji `bazaBryl` — wiersze 0–3 jak w rundzie 1, 4: (v0, k),
   * 5: (oś rozchylenia × kąt, 0), 6: (poprawka wgniecenia x, y, 0, 0), 7: zapas (styl 1 — zera).
   */
  zapiszBryly(tab) {
    const b = this.b, W = WIERSZE_BRYLY * 4;
    for (let i = 0; i < this.M; i++) {
      const o = (this.bazaBryl + i) * W;
      tab[o] = b.px[i]; tab[o + 1] = b.py[i]; tab[o + 2] = b.pz[i]; tab[o + 3] = b.t0[i];
      tab[o + 4] = b.vx[i]; tab[o + 5] = b.vy[i]; tab[o + 6] = b.vz[i]; tab[o + 7] = b.zywa[i];
      tab[o + 8] = b.wx[i]; tab[o + 9] = b.wy[i]; tab[o + 10] = b.wz[i]; tab[o + 11] = 0;
      tab[o + 12] = b.pc[i]; tab[o + 13] = b.ps[i]; tab[o + 14] = b.ptx[i]; tab[o + 15] = b.pty[i];
      tab[o + 16] = b.v0x[i]; tab[o + 17] = b.v0y[i]; tab[o + 18] = b.v0z[i]; tab[o + 19] = b.k0[i];
      tab[o + 20] = b.ox[i]; tab[o + 21] = b.oy[i]; tab[o + 22] = b.oz[i]; tab[o + 23] = 0;
      tab[o + 24] = b.cx[i]; tab[o + 25] = b.cy[i]; tab[o + 26] = 0; tab[o + 27] = 0;
      tab[o + 28] = 0; tab[o + 29] = 0; tab[o + 30] = 0; tab[o + 31] = 0;
    }
  }
}

/** Τ odrzutu [s]: bryła stylu 2 ma w klatce trafienia już mały odskok (droga odrzutu liczona od t + τ). */
export const ODRZUT_TAU = 0.015;
/** Droga odrzutu w chwili t ≥ 0: (1 − e^(−k (t + τ))) / k (shader liczy to samo). */
export function odrzutDroga(k, t) {
  return (1 - Math.exp(-k * (t + ODRZUT_TAU))) / k;
}
