---
paths:
  - "dema/ziemia-proba.html"
  - "dema/ziemia-proba/**"
  - "src/game/planeta21/ziemia*.js"
  - "src/game/planeta21/teren.js"
  - "src/3d/ziemiaLot/**"
  - "src/gra/planeta21/ziemiaLotu.js"
  - "scripts/planety/ziemia-lot.py"
  - "scripts/webgpu/ziemia-proba-demo.mjs"
  - "scripts/webgpu/ziemia-gra.mjs"
  - "scripts/webgpu/ziemia-ciaglosc.mjs"
  - "scripts/planety/ziemia-maski.py"
  - "tests/ziemia*.test.mjs"
---

# Ziemia w prawdziwej skali na silniku Planety 21

> Reguła obszaru. Zasady przekrojowe i indeks reguł: `AGENTS.md`. Silnik (ciągły lot z orbity do gruntu): reguła
> `planeta-seamless`; Mars na tym samym silniku i tabela planet z lotem: `mars-proba`; dzisiejsza mała Ziemia
> (mapy 8K, gryz 0,46 R, KOREK): `planety`.

## Decyzje użytkownika

- Ten sam „zajechany” świat co w grze: prawdziwe kontynenty z ETOPO, oceany wypompowane na ring, szczątkowe morza na
  −4800 m, solniska, odsłonięte dno, przemysł i roboty zamiast ludzi, ruiny metropolii, odkrywki.
- Gryz „jak w ugryzionym jabłku”, środek 10° N 15° E, wcięcie widoczne w obrysie, nic nie przecina otworu, wnętrze
  w świetle Słońca ciemne, na dnie elektrownia z wiązką, za brzegiem windy. Wielkość: **średni, 0,16 R** (2026-12-22; otwór 2039 km,
  głębokość 1019 km). Mały 0,10 R i duży 0,22 R zostają w demie do porównania.
- Wnętrze gryzu w architekturze Terra Novy („przerob na architekture terra novy”, 2026-12-22): nowe bryły i materiały.
- Treść wnętrza jest PRZEMYSŁOWA i zrobotyzowana: „budowle i miasto? przy lawie? ja tamte stare czytalem jako urządzenia
  przemyslowe i strefa robotyczna. tak tez powinno byc” (2026-12-22). Styl Terra Novy to bryły i materiały. Bez domów,
  mieszkalnych okien, parków, ulic z autami i wież, które czytają się jak wieżowce.
  Czarny KOREK zostaje małej Ziemi i menu, w demie jest drugim stylem do porównania.
- Zakłady na powierzchni: kierunek „Żniwiarze” (wybór użytkownika 2026-12-22 z czterech obrazów): ruchome fabryki na gąsienicach,
  grafit i zużyta żółć, rozbierają ruiny miast pas po pasie, a za nimi zostaje goła ziemia i fundamenty. Przy odkrywkach i na
  obrzeżach miast stoją zakłady stałe w tym samym stylu. Styl Terra Novy zostaje we wnętrzu gryzu. Bez ludzi.
- Ta Ziemia z ringiem Terra Novy jest domyślna w grze (decyzja użytkownika 2026-12-22, reguła `duzy-uklad`). Mała Ziemia z ringiem
  „Halo” zostaje w dawnym układzie pod F2 „Układ Słoneczny”.

## Dane

- `public/assets/planety/solar/earth/earth_lot.bin` (gzip, 2048 × 1024 × 7 B) i mapy `earth_lot_*.jpg` robi
  `.tmp/venv-planety/Scripts/python -I scripts/planety/ziemia-lot.py` z ETOPO 2022. Układ bajtów jest w nagłówku
  skryptu. Mapy NIE mają wypieczonego gryzu, więc jego wielkość zmienia się bez nowych map. Plików `earth_hf_*.jpg`
  i `src/data/earthBite.js` nie nadpisuj: korzysta z nich gra i menu.
- Zero wysokości to lustro szczątkowych mórz. Dawne wybrzeża leżą na 4,8 km, dno oceanów na 0–3 km, Himalaje na 12 km.
- `poleZiemi(bufor, { gryz })` (`src/game/planeta21/ziemia.js`) oddaje pole dla kamery, fizyki i obrazu. `przygotujPole`
  podnosi nadwyżkę ponad 1250 m o 35%, dane cofają to z góry (`siatkaZiemi`). Grunt poniżej 110 m silnik uznaje za
  mokry brzeg, więc równiny przy lustrze są podniesione o `POGORZE`.
- Wysokie łańcuchy (odchylenie w komórce powyżej ~400 m) i wyżyny ponad ok. 3 km (Tybet, Altiplano) mają obniżoną suszę:
  pole stoliw silnika wyglądało na nich z 26 km jak dołki. Pokrywa pustyni zaokrągla granie
  i barwi skałę na piaskowo.
- Najwyższy grunt to 14 051 m (28,56° N 84,47° E). Limit z zapasem, 15 000 m, stoi w `CIALA_LOTU` (`uklad.js`): korzysta
  z niego fizyka wraku. Po zmianie gór zmierz go od nowa.
- Rzek nie ma: `poleZiemi` zeruje szerokość wszystkich odcinków. Z rzeką silnik robi na suchym lądzie zieloną oazę z lasem.
- Granica śniegu to dawna granica wiecznego śniegu, 5,4 km w tropikach i niżej ku biegunom. Ten sam wzór stoi
  w `siatkaZiemi` (przy gruncie) i w `wygladz_brzegi` (mapa z orbity): zmieniaj oba, inaczej szczyty bieleją dopiero
  z kilku kilometrów.
- `wygladz_brzegi` rysuje linię szczątkowych mórz od nowa z pełnego ETOPO. Maska generatora jest zerojedynkowa i dawała
  schodki po 5 km. Same brzegi i śnieg: `--tylko-brzegi`, sama siatka: `--tylko-siatka`.
- Barwy: `p.profil` (grunt, kurz, zamglenie, niebo, stoliwa) to same liczby, bo pole idzie przez postMessage do workera.
  `zajechanaBarwa` (`src/3d/ziemiaLot/ksztaltTSL.js`) odbarwia rdzę silnika i rysuje wielokąty soli tylko blisko kamery.
  Od 1,8 do 36 km wchodzi mapa dnia, która ma już barwy Ziemi. To droga dawna (F2 „Ziemia z bliska: Dawna”), domyślny jest grunt w barwach globu.

## Jedna planeta z orbity i z bliska

- Życzenie użytkownika (2026-12-23): „widze ze zrujnowana ziemia jest ‘oszukana’ ma mape i dopiero jak przyblizysz robi sie jak z generatora
  (…) dopracowac zeby bylo prawie 1:1”. Wzorem jest wygląd z orbity, przy zejściu przybywa tylko szczegółów.
- `gruntZOrbity.js` (`src/3d/ziemiaLot/`, hak `u.zOrbity` w `planeta.js`): teren liczy TEN SAM wzór co glob, czyli barwę z mapy dnia w pikselu, Słońce,
  mgiełkę, łunę, miasta nocą (`buildSurfaceGraph`) i powłokę powietrza (`atmosphereScatter`, lustro w wierzchołku). Zmiana w globie albo powłoce
  wymaga tej samej tutaj. Silnik dokłada wyłącznie mnożniki o ŚREDNIEJ 1: fakturę, plamy, żleby, drogi, odkrywki. Szum odejmuje zmierzoną
  średnią swojego kanału (0,5125 / 0,4809 / 0,4804 / 0,5), bo pomyłka o 0,02 to stałe kilka procent jasności.
- ŚWIATŁO: barwa oddawana silnikowi jest podzielona przez jego światło na płaskim gruncie (`NIEBO`, `SLONCE`). Stałe światła Słońca muszą być te same co
  w `krajobraz`, na ruinach i roślinach. Wyżej niż 26–130 km (`RZEZBA_Z_MAPY`) rzeźbę daje mapa normalnych globu.
- SZCZEGÓŁ jest jeden dla globu i terenu (`szczegol`, na globie przez `wytnijKule`): każda skala wchodzi od wielkości piksela, nie od wysokości, więc
  na pełnym ekranie przybywa go od ok. 1000 km. Warunek na wysokość kamery w tej funkcji przywraca widoczne przejście.
  Szum powtarza się co 16 i 43 km, dlatego przechodzi przez `bezPowtorek`; bez niego z 300 km widać plecionkę.
- Glob ma promień poziomu zera, a dawne lądy leżą 5 km wyżej. `szczegolKuli` przesuwa rysunek po promieniu widzenia na wysokość gruntu pod kamerą, inaczej
  między 245 a 145 km oba obrazy mijają się i widać smugi.
- NOC: z orbity plama z mapy, od ok. 420 m na piksel to samo światło skupione na ulicach (`swiatlaMiast`), z ciemnymi przerwami. Pod kamerą ulice
  bierze z planu miasta (`ulice` haka `gruntMiasta`), dalej z prostej siatki. Bez skupienia mapa przepala z bliska cały kadr na biało.
  Linie z poziomic szumu wyglądają jak koronka, nie jak ulice.
- Powłoka powietrza globu bierze Słońce ze ŚRODKA planety, grunt z miejsca pod kamerą. `klatka()` przepisuje kierunek powłoki.
- Długość z `atan` jest ujemna na półkuli wschodniej, a mapy mają `ClampToEdge`: przed próbką `fract`.
- JPG trzyma odcień w kwadratach po kilkadziesiąt kilometrów. Bliżej niż ok. 420 m na piksel odcień idzie z drugiego poziomu mipmapy, jasność z pełnej mapy.
- MASKI: `earth_lot_maski.bin` (`scripts/planety/ziemia-maski.py`, 7 s, ok. 1 GB RAM) powtarza losowania `ziemia.py` i sprawdza położenia z `pola.npz`.
  Po zmianie mapy uruchom go od nowa. Droga to wektor do osi, nie odległość: odległość w siatce 10 km nigdy nie schodzi do zera. Nie PNG, bo
  przeglądarka mnoży barwę przez alfę. Na karcie 33,5 MB.
- SAMPLERY: karta przyjmuje 16 na etap, a three wiąże jeden z KAŻDĄ teksturą, która ma filtr, także czytaną przez `textureLoad`. W grze miasto, wykopy
  i fale dokładają do gruntu trzy, których demo nie ma. Ponad limit materiał nie powstaje i poniżej 245 km jest czarno. Dlatego maski mają filtr
  „najbliższy”, a noc i pył idą z wierzchołków. Pilnuje test `ziemiaZOrbity`; po dodaniu tekstury sprawdź też samą grę.
- CHMURY: `profil.chmuryGlobu` wypieka pogodę silnika z mapy chmur globu, bez niżów i kłębów silnika poza nimi.
  Krycie daje mapa (`naMape` w `chmury.js`): losowe skupiska silnika są osłabione, ławica włącza się tylko tam, gdzie mapa ma chmury (sam rodzaj „ławica”
  dodaje krycia nawet przy zerze).
  WIATR jest jeden dla globu i silnika (`profil.chmuryGlobu.wiatr`, 25 m/s): obrót wokół osi planety z tego samego zegara, na globie `globus.obrotChmur`. Chmury mają
  płynąć (uwaga sesji prowadzącej 2026-12-23, użytkownik widział je w ruchu), a po godzinie nadal stać nad tym samym miejscem. Dziura gryzu i pył cofają ten obrót.
  Warstwa stoi 5 km wyżej niż na Planecie 21 (`unos`): dawne lądy leżą 5 km nad zerem i ławice siedziały pod ziemią. Moduły chmur dostają `u.doChmur` i
  `u.promienChmur`, a wysokość gruntu przez `nadZeremChmur`; nowe wołanie chmur w `planeta.js` też musi. Z orbity zostaje miękka plama, kłęby na globie (`klebyKuli`) dopiero przed przejściem. Brązowe burze pyłowe z tej mapy rysuje grunt.
- Sprawdzenie: `node scripts/webgpu/ziemia-ciaglosc.mjs [--chmury pampa,sahara] [--wiatr -158.7:5.1]` (ok. minuty): 13 miejsc × 9 wysokości, plansza i różnice sąsiednich
  wysokości. Kryterium: jasność do 5%, barwa do 3%. Shader w Node: `wgsl-planety.mjs --tryby ziemia --grunt 1`, test `ziemiaZOrbity`.
  Pomiary i droga do tego: `docs/nowa-gra/ZIEMIA-1do1-2026-12-23.md`.
- F2 „Ziemia z bliska” (`ziemiaZBliska`: `orbita` / `dawna`) jest TYMCZASOWY i czeka na ocenę użytkownika. Po niej `zajechanaBarwa` znika albo wraca.

## Gryz

- Kształt liczą dwa lustra: `ziemiaGryz.js` (CPU) i `ksztaltTSL.js` (GPU). Zmiana w jednym wymaga tej samej w drugim.
- Wcięcie w obrysie zależy tylko od promienia otworu: b²/2 · R (średni: 82 km). Pogłębianie dziury go nie zmienia.
- `teren(p, …)` (`src/game/planeta21/teren.js`) to wejście dla fizyki i kamery: `probkaZiemi`, gdy pole ma `gryz`,
  inaczej `probka`. Wołanie samej `probka` nad otworem daje niewidzialny grunt.
- `stan.otwor` = pod okrętem jest dziura (na każdej wysokości). `ustawKamerePlanety` bierze go z migawki i schodzi z Atlasem
  do gryzu; bez niego cel kamery nie spada poniżej promienia planety (tak kamera zostaje nad oceanem po zatonięciu wraku).
  Panel lotu pokazuje w gryzie „GŁĘBOKOŚĆ” (`wskazniki.js`).
- W dziurze `stan.wGryzie` = true: gęstość powietrza 0 (pole siłowe trzyma atmosferę nad otworem), ciężar maleje
  liniowo ku środkowi, `czyWoda` = false mimo wysokości poniżej zera.
- `probkaZiemi` szuka ściany w nawiasie z podwajaniem. Samo podstawianie promienia przy rzeźbie dna stawało kilkaset
  metrów od skały, a przy stromej ścianie kilka kilometrów.

## Obraz

- `utworzZiemieLotu` (`src/3d/ziemiaLot/ziemiaLot.js`) składa gryz, zabudowę Terra Novy, ruiny i cieńszą atmosferę. Używa go demo
  i gra. Kolejność: przed `scenaPlanety`, `wepnij(obraz, chmury)` po niej i przed dodaniem do grupy, `klatka(…)` co klatkę także
  z orbity, `grunt(…)` obok `obraz.ustaw`. Poniżej `DNO_NIEBA` grunt i niebo silnika znikają.
- Dziurę wycina `gryz.wytnijGrunt` w dwóch materiałach: gruntu (`maskNode`) i głębi gruntu (`Discard` w `fragmentNode`,
  bo przy własnym `fragmentNode` three pomija `maskNode`). Z głębi korzystają chmury i `obiektyWChmurach`: niewycięty
  grunt leży nad otworem na 5,4 km i okręt lecący niżej, z kamerą wyżej, znika z obrazu.
- Wzór gryzu mieszka w `src/game/earthBiteShape.js` (czyta go fizyka, a rdzeń nie może sięgać do `src/3d`);
  `src/3d/earthBiteShape.js` tylko go podaje.
- Wysokości gruntu na krawędzi leżą w teksturze `g.brzeg`: wiersz 0 to cały obwód, wiersz 1 dokładne okno przy kamerze.
  W biegu oba liczą się porcjami (`PORCJA` w `gryz3D.js`), a nowe okno wchodzi dopiero w całości. Naraz (13–43 ms) wolno
  tylko przy ładowaniu i przy zmianie wielkości gryzu w demie (`ustawRozmiar`).
- Wnętrze gryzu rysuje się z każdej odległości i kosztuje kartę 0,2–0,7 ms. W układzie dużych planet otwór ma nawet z Neptuna
  6 px, więc chowanie go z daleka byłoby widać. Tańsza droga to uproszczone wnętrze na daleki plan.
- W układzie dużych planet Ziemia oddaje dane po odlocie: `zwolnij` czyści ruiny, `wczytaj` liczy krawędź gryzu od nowa.
- Nad otworem nie ma kropel: `gryz.pogodaBezOtworu` wchodzi jako hak `pogoda` obiektu `zmianaChmur` (`wepnij(obraz, chmury)`).
  Ściany gryzu rysują się przed chmurami, więc bez haka gęstej chmury nie widać, a mogłaby zasłonić okręt
  (`obiektyWChmurach` odrzuca piksele za pełnym kryciem). Hak podaje i demo, i gra (`obraz.js`: ślad okrętu `slad`).
- Kwad nieba stoi na głębokości horyzontu, a przeciwległa ściana bywa dalej. `wepnij` odsuwa go za gryz.
- Powłoka atmosfery z gry ma 76 km (skrót małej Ziemi). Tu ma prawie prawdziwą grubość, inaczej wybiela glob.

## Miasta i Żniwiarze na powierzchni

- PLAN (`src/game/planeta21/ziemiaMiasta.js`, czysty): dzielnice ok. 2,2 km z własnym kierunkiem ulic, kwartały, aleje, rejony 6 × 6
  dzielnic z najwyżej jednym polem żniwnym. Plan jest wygięty (`FALE`), więc aleje skręcają; pola żniwne leżą wprost na ziemi. Te same
  wzory liczy shader gruntu (`src/3d/ziemiaLot/miasto/planTSL.js`) z tablicy `oknoPlanu`: zmiana w jednym wymaga tej samej w drugim
  (test `ziemiaMiasta` powtarza kroki shadera w JS). Miejsca miast biorą się z bajtu zabudowy w `earth_lot.bin`.
- OTWÓR GRYZU: `probka` nie zna gryzu i podaje nad nim dawny ląd na 5 km. Rozstawiając cokolwiek na powierzchni, pomiń miejsca z `nadOtworem`
  (plan robi to za miasta, zakłady i pola). Po zmianie wielkości gryzu w demie zabudowa rozstawia się od nowa.
- FORMY CZYTELNE Z WYSOKA: koryta wyschniętych rzek (`RZEKI`), śródmieścia, dzielnice hal, okolice zrównane z ziemią (`zrownane`), estakady,
  pokosy. Bez nich metropolia z 2–10 km wygląda jak powtarzalny wzór (uwaga obu krytyków obrazu).
- BRYŁY (`miasto/kwartaly.js`, worker przy ładowaniu, ok. 0,4 s): 30 kwartałów z ziarna w czterech poziomach szczegółów, same czworokąty.
  Szkody idą całymi przęsłami i kondygnacjami, nie plamami. Z daleka usypisko zostaje tylko na prawdziwych hałdach: arkusz gruzu na całym
  kwartale zlewał budynki w jedną kostkę. Każdy budynek ma w każdym kwartale inną wysokość i odcień, liczy to
  wierzchołek z ziarna kwartału i numeru budynku.
- RYSOWANIE: całe miasto to jeden rysunek. Instancja = paczka 64 czworokątów, wierzchołki czytane z bufora storage (`materialRuin.js`), kwartały
  ułożone od najbliższych (wczesny test głębi). Kwartały na granicy pokosu mają osobny materiał, bo `Discard` wyłącza ten test:
  nie dodawaj go do zwykłego materiału ruin. Maszyny tak samo, paczkami po 128 trójkątów.
- GRUNT: ulice, chodniki, podwórza, place zakładów i pokos wchodzą hakiem `u.miasto` w `planeta.js`, przed światłem i mgłą. Inne planety go nie mają i ich
  kod shadera się nie zmienia (`wgsl-planety.mjs --wzor`). Od 27 do 49 km od kamery miasto oddaje grunt mapie z orbity.
- CIEŃ (`cienMiasta.js`): bliska i daleka mapa miasta rysują się tylko po zmianie miejsca, zestawu brył albo Słońca. Maszyny mają własną
  mapę co klatkę. Nie oznaczaj map miasta jako brudnych z powodu ruchu maszyn: przerysowanie kosztowało kilka milisekund.
- NOC: `swiatlaNocy.js` świeci z pieców i reflektorów na grunt, ruiny i pancerz, najwyżej 10 lamp najbliższych kamerze. W trybach
  startu z F2 (dawny układ, `ukladPlanet=dzisiejszy`) Europa i Azja leżą po nocnej stronie, Ameryki po dziennej. Mapa świateł nocy kładzie się na samym gruncie, więc w mieście
  bliżej niż ok. 7 km jest przygaszona (`swiatla` haka `u.miasto`), inaczej ulice świecą między czarnymi domami.
- MASZYNY (`src/game/planeta21/ziemiaMaszyny.js`, czysty): położenia są funkcją planu i zegara gry, bez stanu do zapisania. Trzy sekcje Żniwiarza stoją
  na gruncie osobno (na 760 m teren odbiega od prostej o 7–18 m). Pas ma 260 m, maszyna jedzie 0,35 m/s, dwie albo trzy idą w szyku.
  Czoło pasa odcina budynki w pikselu (im wyżej, tym wcześniej), a dzielnice na granicy odświeżają kwartały co 20 s. Za rampą zostają stosy
  wyrobu, wożą je roboty i drony. Zakład stały to 5–6 modułów na placu 860 m w środku dzielnicy.
- MODELE: `scripts/blender/zniwiarz/` → `public/assets/planety/solar/earth/zniwiarze.bin` (opis formatu: `src/3d/ziemiaLot/zniwiarze/dane.js`). Ruch ramion, walców
  i wirników liczy wierzchołek z tabeli części; ramię wolno wychylić o ok. 12° od pozy z modelu, dalej siłowniki wychodzą z gniazd.
  Numery części zmieniają się z każdym eksportem: kod bierze je z pliku. Po eksporcie test `ziemiaMiasta` sprawdza komplet i budżety.
- Hasz z liczby niesionej przez varying zaokrąglaj przed `int()`: 3 po interpolacji to 2,9999 i wzór zmienia się co piksel.
- Ruiny i maszyny nie mają kolizji, jak zabudowa gryzu.
- F2 „Ruiny i zakłady na Ziemi” (`ruinyZiemi`: `nowe` / `dawne`) jest TYMCZASOWY i czeka na ocenę użytkownika. Po niej `ruiny3D.js` znika albo wraca.

## Zabudowa gryzu (Terra Nova)

- `src/3d/ziemiaLot/terraNova/`: `uklad.js` (wymiary, tarasy, rodzaje powierzchni), `zestaw.js` (przeciąganie profilu,
  obrót, płyty), `maszyny.js` (wymiennik, kolumna, zbiornik, radiator, turbina, piec, kasety, cewka, czerpnia), `bryly.js`
  (elektrownia, czerpnie, mosty, tarasy, szlaki, pierścienie, odbiornik, windy), `roboty.js` (ruchome roboty), `material.js`
  (jeden graf TSL i cień tarasów), `terraNova.js` (składa siatkę brył, siatkę robotów i wiązkę `PlantBeam`).
- Tarasy dzielą się na równe sektory maszyn (`CIAG`, `SEKTOR` w `bryly.js`): przy krawędzi tor wózków, za nim maszyny, pod
  ścianą rurociągi. Nowa maszyna = funkcja w `maszyny.js` i gałąź w `sektor`. Maszyny stoją na zamkniętych cokołach, bez nóg.
- Roboty (`B.roboty`, rodzaje `RUCH`: wózek, ramię, dron, wahadło na moście) to jedna siatka. Ruch liczy shader wierzchołków
  z zegara `tn.czas`, parametry są w `aRuch1` / `aRuch2`. Tor wózka bierze krawędź tarasu z `krawedzTSL`.
- Rama: Y w górę wzdłuż osi gryzu, początek na dnie, otwór na wysokości 0,46. Przy gryzie średnim 0,001 to 2,2 km.
  Wszystko oprócz tarasów, szlaków i wind skaluje się podobieństwem; te trzy liczą się od nowa do ścian i brzegu.
- Krawędź tarasu (`krawedzTarasu`) idzie za dużymi płatami gryzu, a w przerwach chowa się w skałę. Lustro na GPU to
  `krawedzTSL` (`material.js`): z niego idzie cień Słońca i nieba na bryły i skałę (`cienTarasow`, `zabudowaNaSkale`) oraz tory
  wózków. Zmiana w jednym wymaga tej samej w drugim.
- Szlaki co 60°: most z elektrowni, łęk po tarasach, przejście przez brzeg, winda. Liny idą prosto w górę do doków.
  Dawne liny mierzyły w ring, którego przy Ziemi tej wielkości nie ma, i przecinały otwór.
- Barwy z modelu R01 (`scripts/blender/r01-terra-nova.py`). Porcelana zostaje pod progiem bloomu, świecą listwy, szkło
  jonowe, żar w szczelinach i lustro stopu. Nie rób jasnych prostokątów w siatce: nocą i z daleka czytają się jak okna. Wzory mają kilka skal i gasną do średniej, gdy schodzą poniżej kilku pikseli.
- Ziarno bryły (`aPart.y`) to liczba całkowita 0…256, w materiale zaokrąglona. Ułamek po interpolacji drży i zamienia
  wzór w szum; do haszy dokładaj tylko całe wielokrotności ziarna.
- Zabudowa nie ma kolizji: Atlas przelatuje przez tarasy i elektrownię (dawny KOREK też ich nie miał).

## W grze

- F2 → Lot planetarny: „Ziemia · start nad krawędzią gryzu” (`ziemia`), „start nad metropolią (Żniwiarze)” (`ziemiaMiasto`, Buenos Aires, 7 km n.p.m.)
  i „start 400 km nad gruntem” (`ziemiaSol`).
  Wiersz tabeli planet jest w `src/gra/planeta21/ziemiaLotu.js`, wspólna reszta w `planetyLotu.js`.
- W tym trybie nie ma małej Ziemi, jej ringu, stoczni ani Księżyca (jego orbita leży w środku kuli). `miejsceStartu`
  (`src/gra/mapaUkladu.js`) odsuwa start na 400 km nad grunt, bo dawny promień startu też wypada w środku.
- Ziemia stoi tylko 16,9 mln m od Słońca (skala układu ×10), więc przy gruncie Słońce wypada do 22° niżej, niż wynika
  z kąta na globie. Miejsce startu wybieraj z tą poprawką, inaczej pierwszy kadr stoi w nocy.
- Glob przy starcie poniżej 145 km jest schowany, więc klatki ładowania go nie kompilują. Rozgrzewa go
  `utworzZiemieLotu`.

## Sprawdzenie

- Demo: `dema/ziemia-proba.html` (miejsca, wielkość gryzu 1–3, M = dzisiejsza Ziemia z tej samej kamery, L = pora,
  C = chmury, K = zabudowa gryzu, T = styl Terra Nova / czarny KOREK, H = panel). Hak `window.__ziemia`.
- `node scripts/webgpu/ziemia-proba-demo.mjs --kadry glob,brzeg,ruiny --gryzy maly,sredni,duzy` — zrzuty.
  `--zgodnosc` — wysokość z shadera kontra `probka` w 48 miejscach (błąd powyżej 2 m, zmierzone najwyżej 0,15 m).
  `--lot=lon:lat:kurs:odchylenie:godzina` — ciągły lot 12 000 km → 60 m ze zrzutami i czasem klatek.
  Kod 1 przy błędzie konsoli, GPU albo pipeline'ie w klatce. Nie zapisuj modułów w trakcie przebiegu, HMR przeładuje stronę.
  Oba narzędzia czekają na komplet roślin (`roslinnoscGotowa`, w grze `__gra.planeta21.rosliny()`): powstaje przez 100–150 klatek.
- Gra: `node scripts/webgpu/ziemia-gra.mjs [--tryb ziemia|ziemiaSol] [--kadry start,glob,krawedz,otwor,dno,kwiat,taras,ruiny,morze]
  [--lot]` — kadry z Atlasem, `--lot` to wlot sterami do gryzu i powrót.
- Miasta: `node --test tests/ziemiaMiasta.test.mjs`. Kadry z Atlasem: `ziemia-gra.mjs --tryb ziemiaMiasto --kadry start,metropolia,zniwiarze,przyGruncie,nadMiastem` (dzienna strona
  globu; dawny kadr `ruiny` to Szanghaj, który w grze stoi w nocy).
- `node --test tests/ziemiaGryz.test.mjs tests/ziemiaTerraNova.test.mjs`; `HULLFALL_TESTY_DLUGIE=1 node --test tests/ziemiaLot.test.mjs` (dane z pliku
  gry, lot Atlasa przez otwór aż na dno).
