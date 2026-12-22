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
  Od 1,8 do 36 km wchodzi mapa dnia, która ma już barwy Ziemi.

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
- Ruiny (`ruiny3D.js`): kwartały z ziarna w kaflach, dwa rysunki instancji. Dziury i szkielety wycina fragment.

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

- F2 → Lot planetarny: „Ziemia · start nad krawędzią gryzu” (`ziemia`) i „start 400 km nad gruntem” (`ziemiaSol`).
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
- `node --test tests/ziemiaGryz.test.mjs tests/ziemiaTerraNova.test.mjs`; `HULLFALL_TESTY_DLUGIE=1 node --test tests/ziemiaLot.test.mjs` (dane z pliku
  gry, lot Atlasa przez otwór aż na dno).
