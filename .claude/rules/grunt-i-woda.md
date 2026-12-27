---
paths:
  - "src/okrety-szkielet/osrodek/**"
  - "src/okrety-szkielet/wrakPlanety.js"
  - "src/okrety-szkielet/spadanie.js"
  - "src/gra/spadanie/**"
  - "scripts/webgpu/spadanie-gra.mjs"
  - "tests/spadanie.test.mjs"
  - "src/3d/osrodek/**"
  - "scripts/okrety-rozbicie.mjs"
  - "scripts/webgpu/grunt-gra.mjs"
  - "tests/osrodek*.test.mjs"
  - "tests/poleWody.test.mjs"
---

# Nowa gra: grunt i woda ustępują przed kadłubem (krater, bruzda, fale, wyrzut)

> Reguła obszaru. Zasady przekrojowe: `AGENTS.md`. Lot, podpory i lądowanie: `naped-gry`; zgniot belek i reaktor: `zniszczenia-kadluba`;
> strzały w wodę i ściany wody przy burtach: `plusk-wody`; materiał terenu: `planeta-seamless`. Zlecenie użytkownika 2026-12-22:
> „w szczególności grunt, wodę, teren — żeby reagował na statek, żeby statek mógł się wbić w teren, wlecieć w wodę z fajną i efektywną
> fizyką, ale też dobra wydajność”.

## Co gracz ma

- Okręt rozbity o planetę wbija się w ziemię: krater po nurkowaniu, kilometrowa bruzda z wałami po ślizgu. Wrak zostaje w wykopie.
- ZARYCIE, które da się przeżyć (`WBICIE` w `przyziemienie.js`: opadanie < 60 m/s, poślizg < 230 m/s, przechył < 40°): okręt ryje ziemię albo
  ślizga się po wodzie dalej pod sterami, stoi w bruździe albo pływa, R wyprowadza go z powrotem. Powyżej granic jest rozbicie.
- Woda na dużej prędkości działa jak beton: dziób się gniecie, stępka pęka, za kadłubem zostaje lej, a z niego odchodzą wielkie fale.
- Okręt zestrzelony nad planetą spada, rozpada się po drodze i uderza w ziemię (niżej „Spadanie”). W wariancie dawnym rozbija go dopiero ziemia.
- Zaryty okręt ma 35% ciągu. Rozpędzony w ziemi ponad ok. 290 m/s rozbija się, tak jak przy uderzeniu zadanym wprost.
- Ślad w terenie zostaje do F9, odlotu ze strefy planety albo zderzenia w innym miejscu. Fale i osypywanie trwają też po starcie okrętu.
- F2 „Grunt i woda przy zderzeniu” (`gruntPlanety`, na żywo): ustępują / sztywne (dawne). TYMCZASOWY: czeka na ocenę użytkownika, potem
  wariant 'sztywny' znika z kodu. W Node domyślny jest 'sztywny' (dawne testy), gra podaje 'ustepuje' (`opcjeSceny`).

## Spadanie zestrzelonych okrętów (`src/okrety-szkielet/spadanie.js`, worker)

- Zlecenie użytkownika (2026-12-25): „będzie w grze tak, że okręty uszkodzone będą mogły spadać na planetę, będą się po drodze rozwalać”,
  potem „Zrób spadanie”. F2 „Zestrzelony okręt nad planetą” (`spadanie`, na żywo): spada i rozpada się / dawne. TYMCZASOWY: czeka na ocenę,
  potem wariant 'dawne' znika. W Node domyślne jest 'dawne', gra podaje 'rozpad'. F2 „Próba spadania” działa jak przycisk i znika razem z nim.
- KTO SPADA: każdy okręt, który nie działa albo stracił wszystkie silniki, poniżej 310 km (`KRES`). Przy ringu (350 km) wrak dryfuje jak
  dawniej. Sprawnemu okrętowi gracza powietrze nic nie robi, także przy 5 km/s.
- Lot, grunt i wodę liczy `krokWraku`, jednakowo dla gracza i reszty. Okręt spoza gracza ma własną `strefaPlanety` ze stałą bazą.
  `p.wPowietrzu` włącza opór z gęstości na danej wysokości, mocniejszy dla lżejszych części. Wysoko ciążenie jest szybsze (`TEMPO_WYSOKO`):
  spadek z orbity trwa ok. 90 s zamiast ponad dwóch minut. Silnik belek tłumi prędkość o 2% na sekundę także w próżni, krok to oddaje.
- ROZPAD: napór zrywa płyty od strony naporu i postrzelane, a kadłub męczy się ponad `naporKadluba` i pęka w najsłabszym przekroju
  (`Stepka._drzyj`), najwyżej `pekniec` razy. Połowa płyt trzyma się mocniej (`nity`): do ziemi dolatują kawałki kadłuba z ćwiartką albo
  jedną trzecią pancerza, a nie goły szkielet. Do tego wybuchy w środku. Zdarzenie dla obrazu: `TYP_WN.PEKNIECIE`.
- KŁĘBY WYBUCHÓW hamują w powietrzu i zostają za wrakiem (`oporGazu` w `src/gra/wnetrznosci/obraz.js`, opcje `vz` i `opor` w `explosionFx.js`,
  profil `powietrze` bez odłamków). Ze stałą prędkością poziomą wyprzedzały wrak. W próżni lecą razem z nim.
- UPADEK (`_uderzenie`): kadłub główny i każda płonąca część wybuchają raz, w miejscu styku z ziemią, najwyżej `upadkow` części na okręt.
  Do tego jedna ściana ziemi na miarę ciała (`rozbryzg` w `osrodek.js`, sam obraz): rzadki szkielet sypał kępki i z daleka upadek ginął. Okręt gracza
  rozbity lotem tego nie dostaje, bo ma własne zderzenie i wybuch reaktora.
- ŻAR I POŻAR to dwie rzeczy. Żar liczy `grzaniePowietrza` (`aerodynamika.js`), ten sam wzór co dla okrętu, z mniejszym promieniem czoła,
  więc przy ziemi go nie ma. Pożar ma tylko wrak: podsyca go pęd powietrza, trwa do ziemi i gaśnie po zatrzymaniu.
- MIGAWKA: `spadki` w pakiecie kroku, w lustrze `sc.spadki` (null, gdy nikt nie spada): wysokość, napór, żar, pęknięcia i do ośmiu największych
  części (`CZESC_SPADKU` liczb na część: położenie, prędkość, promień, żar, pożar, napór, numer ciała).
- Ustępujący grunt jest jeden, więc dostaje go wrak, który pierwszy dolatuje, o ile nie ryje w nim gracz. Pozostałe uderzają w sztywny grunt.
  Wrak, który znieruchomiał, zasypia (`_spi`), inaczej po zabraniu wykopu grunt wypchnąłby go do góry.
- Losowość ma własne ziarno z numeru okrętu. Koszt (Node, Aquila i Mars w chwili pękania): najdłuższy krok 8–10 ms, z tego samo spadanie do 2 ms.

## Rdzeń (`src/okrety-szkielet/osrodek/`, worker)

- JEDNO POLE 512 × 512 co 16 m (8,2 km), zakotwiczone w ramie planety przy miejscu zderzenia, wysunięte w stronę poślizgu. `poleGruntu.js`:
  odkształcenie `dz` i świeżość `slad`; `poleWody.js`: lustro `eta` i piana. Teren w próbce liczy się raz (kilkanaście oktaw szumu).
- OKNO JEDZIE za okrętem (`prowadz`, `przesun`): przesuwa się o kafle po 32 oczka, zanim kadłub dojdzie do brzegu. Poza polem nic nie trzyma
  ciała, więc odłam, który wyleci, wraca do dawnego, sztywnego styku. Każda nowa droga ruchu okrętu przy ziemi musi wołać `prowadz`.
- ZAPOWIEDŹ (`zapowiedzZderzenia` w `lotPlanetarny.js`): na 3 s przed uderzeniem pole staje w przewidzianym miejscu, a teren pod nim liczy się
  po 130 próbek na krok. Bez tego cały koszt spadał na krok uderzenia.
- `krok(dt)` woła raz scena, nie `krokWraku` ani `krokWbity`: pole żyje dłużej niż zderzenie.
- PRAWO OPORU (`osrodek.js`): na węzeł, w prawdziwych jednostkach (1 jednostka masy = 22 t). Ciśnienie czoła = nośność + 1,2 · gęstość · v²
  (`PODLOZE`: ziemia, piasek, śnieg, skała, muł). Gdy przekracza wytrzymałość kadłuba (granica zgniotu silnika belek, ok. 200 MPa), nadmiar
  prędkości gniecie węzeł, a grunt ustępuje tylko tak szybko, jak kadłub zdoła go przebić. Podział między krater i zgniot wychodzi
  z liczb, nie ma progu „katastrofy”: przy ziemi granica to ok. 300 m/s, na skale mniej.
- ZASŁANIANIE z samego pola: przednie węzły zgarniają grunt, więc te za nimi trafiają w gotowy wykop. Czoło węzła to wysokość ziemi albo
  wody PRZED nim na drodze ruchu. W pionie niesie tylko najniższy węzeł kolumny.
- OPÓR NIEJAWNY (`opor6.js`): tłumiki wszystkich węzłów sumują się w układ 6 × 6 (ruch i obrót). Nie zamieniaj na jawne siły: przy 1000 m/s
  odwracają prędkość i wrak odskakuje. Tarcie liczy się w drugim przebiegu, z prawdziwego nacisku.
- ŁAMANIE STĘPKI (`stepka.js`): siła i moment, które musi przenieść każdy z 14 przekrojów. Nośność z CAŁEGO okrętu, więc krótkie odłamy
  już nie pękają (liczona z kawałka robiła z kadłuba sieczkę). Bez tego kilometrowy wrak robił salto w jednym kawałku. Nowa siła na węzeł
  musi trafić też do `_sily`: przekrój dostaje różnicę między siłami a masą razy przyspieszenie, więc pominięta łamie kadłub sama z siebie.
- SPOCZYNEK (`stoi`) mierzy przemieszczenie przez 2 s, nie prędkość: od małej prędkości zaczyna się każde przewracanie i wrak zastygał
  na dziobie. Ciało, które stoi, nie liczy się wcale, dopóki coś go nie szarpnie albo nie powstanie krater (`wstrzas`).
- NORMALNA ze stoku naturalnego, nie z wykopu: na własnej rampie wrak odbijał się i leciał dalej.
- CIĄŻENIE wraku × 2,1 (`OSRODEK.tempo`): przy prawdziwym rufa spada z pół kilometra 10 s i wygląda jak na zwolnionym filmie.
- RODZAJ GRUNTU bierze się z danych planety (`rodzaj` w `poleGruntu.js`). Sama wysokość znaczy „skała” tylko na Planecie 21: Luna liczy ją od
  najniższego punktu i cała byłaby twarda.
- Wykopana ziemia: część staje wałem poza krawędzią, część spada dalej cienkim kocem, reszta to ubicie. Luźną, już usypaną, kadłub tylko
  pcha. Zbyt strome ściany osypują się do kąta stoku (`osyp`), ale nigdy poniżej naturalnego stoku: przy gryzie Ziemi przelewało to setki
  kilometrów. Wybuch reaktora przy ziemi dokłada krater.
- WODA: wypór i opór na węzeł, uderzenie o lustro 1,35 · ρ · v², czoło 0,8 · ρ · v². Szybkie wejście trzyma jamę otwartą, dalsze węzły lecą w niej
  w powietrzu. Zalewanie rozbitego kadłuba trwa 46 s od wejścia do wody, żywy jest szczelny. Lustro rusza tylko kadłub przy powierzchni.
- Poszycie sięga niżej niż węzły szkieletu: `poszycie(d, model)` mierzy to na okręt. Prawa nie zależą od modelu, sprawdzaj Marsa i Aquilę.
- `terenWraku.radius` i `grunt` w `przyziemienie.js` dodają `dz`, więc płyty, komora reaktora i podpory widzą wykop.
- MIGAWKA: `osrodek` w pakiecie KROKU (nie paczki), bo strona czyta go w `poKrokuFizyki` i każdy pakiet ma dojść raz. Zmienione prostokąty
  (`dz`, `eta` w 0,05 m) i zdarzenia wyrzutu (`ZD_F` = 14: punkt, normalna, kierunek poślizgu, prędkość, promień, objętość, rodzaj, ziarno).
  Nowy `nr` zeruje pole na stronie, numery są wspólne dla całej gry. Wynik rozkazu pakietu nie zabiera (`zbierzKrok(sc, 0, false)`): strona
  nie czyta go w wyniku i po F9 zostawał krater-widmo.
- Pętle węzłów podają liczby przez rejestry (`G.r`, `op.p`) i tablice, nie przez argumenty: inaczej 200–400 kB śmieci na krok.

## Obraz (`src/3d/osrodek/`, wątek strony)

- WYKOP I FALE SĄ TERENEM, nie nałożoną łatą: `poleTSL.js` wchodzi do materiału planety hakami `ladowisko` (`zOsrodkiem` nakłada się na
  `przyGruncie`). Wierzchołek dostaje przesunięcie, piksel nachylenie wprost z pola, barwę świeżej ziemi, żar i cień wykopu. Dlatego nie ma
  szwu, a krater ma tę samą głębię i mgłę co grunt. Bez czynnego pola wszystko omija jeden warunek na uniformie.
- `danePola.js`: jedna tekstura 512 × 512 na grę (wykop, świeżość, lustro, piana), na kartę idzie sam zmieniony prostokąt. Druga, mała
  trzyma stan sprzed ostatniego pakietu, a shader przechodzi między nimi: rdzeń liczy 30–60 razy na sekundę, ekran rysuje do 240.
- Próbka co 16 m to za mało na ziemię z bliska: `kafel.js` (rozorana ziemia w czterech skalach) dokłada bryły i szczeliny, a miejsce
  odczytu pola jest lekko powyginane, bo inaczej widać siatkę próbek.
- `wyrzut.js`, `wyrzutSiatki.js`: ziemia w powietrzu ze zdarzeń `ZD_F`. Kurtyna NIE jest siatką z szumem (wyglądała jak podarty papier), tylko
  wieńcem wydłużonych kłębów. Pył sortuje strona, a `POKRYCIE` ogranicza sumę ekranów kłębów: to ono trzyma koszt karty przy oku
  w środku chmury. `wyrzut.grunt` (podpina `obraz.js`) daje pyłowi prawdziwy teren, bo płynie setki metrów od krateru. Bez powietrza pyłu nie ma.
- Ściany wody spod kadłuba należą do `plusk-wody`, a lej i fale do tego pola (`woda.wPolu`), więc nie liczą się dwa razy.
- WYBUCH REAKTORA PRZY ZIEMI (`fable/`, `promienie.tsl.js`): każda płaska warstwa blasku przecina grunt po linii prostej, więc światło
  i znacznik promieni mają głębię z `gruntZa` (płaszczyzna `STROJENIE.nadGruntem` nad ziemią). Nowa warstwa wybuchu przy planecie musi zrobić to
  samo. W dzień (`uDzien`) blask nie gasi jasnego tła, bo rysował ciemną obwódkę. Kula ognia hamuje w powietrzu (`OPOR_POWIETRZA`) i trzyma się nad
  gruntem, zamiast lecieć z wrakiem pod ziemię. Wysokość ziemi bez wykopu niesie `stan.teren`.

## Czego nie ma

- Bryły ziemi leżą na terenie sprzed wykopu (w kraterze ich nie widać), wyrzut nie rzuca cienia, kamera nie zna wykopu, rzeka
  przecięta bruzdą zostaje na dawnym poziomie.

## Jak sprawdzić

- Koszt (2026-12-22): krok fizyki 1–4,5 ms, karta do 0,6 ms na całe zderzenie. Tabele: `docs/nowa-gra/GRUNT-I-WODA-2026-12-22.md`.
- Spadanie: `node --test tests/spadanie.test.mjs`, gra: `node scripts/webgpu/spadanie-gra.mjs --sceny moj,wrogi`.
- `node --test tests/osrodekPlanety.test.mjs tests/poleWody.test.mjs tests/osrodekObraz.test.mjs tests/osrodekWyrzut.test.mjs`.
- `node scripts/okrety-rozbicie.mjs --scena nurkowanie|plasko|slizg|skos --okret supercapital-mars --rodzaj ziemia|piasek|skala|morze|plycizna --mapa` —
  sama fizyka w Node: przebieg, głębokość, objętości, rzut wykopu. `--podloze sztywny` — dawne prawo.
- `node scripts/webgpu/grunt-gra.mjs --sceny nurkowanie|plasko|bruzda|woda|wodaPlytko|sztuczny` — prawdziwa gra, serie zrzutów, `--koszt`,
  inne ciała przez `--tryb mars|ziemia|luna`. Zderzenia przy żywym sterowaniu: `atlas-planeta21.mjs --ladowanie --kadry rozbicie,zderzenieWoda --spoczynek`.
