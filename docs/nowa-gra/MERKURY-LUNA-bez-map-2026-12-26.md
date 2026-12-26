# Merkury i Luna bez map (od 2026-12-26)

Zlecenie prowadzi sesja `local_75a7096f-439c-4ca3-b9ae-9162be5b40c8`, gałąź `claude/merkury-luna-bez-map-c04875`. Decyzja użytkownika i zasady: reguła
`planety-z-regul`. Pilotem była Ziemia (`ZIEMIA-bez-map-2026-12-25.md`), narzędzie jest to samo. Pytania idą do sesji prowadzącej.

## Stan

- [x] Etap 1: reguły, tabele, podgląd na procesorze, test. Przyjęty przez sesję prowadzącą 26.12, z pięcioma uwagami do wyglądu (wprowadzone w etapie 2).
- [x] Etap 2: zestaw na kartę, kula i grunt w grze pod F2 (`merkuryObraz`, `lunaObraz`), zejście bez skoku, czas karty i pamięć obu wersji. Przyjęty 26.12.
- [x] Etap 3: trzy poprawki wyglądu (spokojny grunt i prawdziwy cień od 600 do 140 km, promienie Kopernika, zwały), scalenie z `main` `0197d1d5`, oba przełączniki domyślnie na `generator`,
  mapa układu (M) czyta kafle, testy. Użytkownik zatwierdził wygląd i wpięcie po pomiarach i testach.
- Kopalnie i doki zostają namalowane na terenie zgodnie z decyzją użytkownika. Bryły to osobne zadanie po wpięciu.
- Kopia raportu z etapu 2 ma przestoje ok. 142 km po 336–435 ms z generatorem i 325–341 ms z mapą. Przy obciążeniu testami jeden z lotów miał dwa duże skoki, 1841 i 920 ms.
- Weryfikacja czasu plików i procesów pokazała, że również późniejsze pomiary z 17:48 (generator, 436 i 402 ms) i 17:55 (mapa, 810 i 741 ms) zachodzą na pełne testy. Do porównania używamy osobnych lotów poniżej.

## Kontrola zejścia na Merkurego

Pełna gra w 1920 × 1080, `uklad-gra.mjs --sceny ladowania --cele mercury`. W trakcie obu zejść generatora nie działały testy. Druga próba powtarza pierwszą, bo monitor wziął chwilowe obciążenie CPU przy starcie Chrome za obce zadanie. Osobny zapis procesów testowych pozwolił to rozróżnić.

- Generator, pierwszy lot. Dolot 320 ms. Zejście 276 ms na 141,9 km i 292 ms na 139,8 km.
- Generator, drugi lot. Dolot 288 ms. Najdłuższe odstępy na zejściu 427 ms (139,8 km), 402 ms (141,9 km), 48 ms (143,2 km).
- Dawna mapa. Dolot 292 ms, zejście 277 ms na 141,9 km i 268 ms na 139,8 km.
- Dodatkowy profil V8 od podróży do 119 km wskazał to samo miejsce w obu wariantach. Kierunek światła okrętu opada ku horyzontowi, gdy gracz schodzi na ciało bez atmosfery. Zmiana trafiała też do stoczni R01 przy Ziemi. Po przekroczeniu progu 0,11° stocznia rasteryzowała na wątku strony własny cień w 2048 × 2048. W dwóch zadaniach zejścia do `mapaCieniaTN` prowadziło odpowiednio 190/195 i 192/195 aktywnych próbek generatora oraz 270/286 i 304/311 mapy. Pomiar strony nie wykazał w tych klatkach oczekiwania na kolejkę GPU. Brak kompilacji synchronicznych. Nie ma profilu z pierwotnego skoku do 1841 ms, więc całego wydłużenia tej klatki nie można przypisać samym testom.
- Naprawa w `modulStoczni.cienPortu` zachowuje dla portu elewację orbitalną. Na okręcie i przy gruncie światło jest jak dotąd, a wybór kąta w F2 nadal zmienia cień portu. `tests/r01Oswietlenie.test.mjs` odtwarza zbędną zmianę wersji tekstury przed poprawką.

Po scaleniu z `main` `c7a8f0eb` i poprawce R01 (kod `9cbf431f`) powtórzono oba loty po kolei na wolnym komputerze. Start z obciążeniem CPU 11% i 10%, GPU 2% i 4%. Podczas obu lotów kontrolowano procesy testowe.

| Obraz Merkurego | Dolot powyżej 40 ms | Zejście powyżej 40 ms | Klatka na gruncie GPU / CPU | Błędy / kompilacje w klatce |
| --- | --- | --- | --- | --- |
| Generator | 43 i 41 ms w pierwszej sekundzie obrotu | brak | 2,89 / 1,77 ms | 0 / 0 |
| Dawna mapa | brak | brak | 3,22 / 1,78 ms | 0 / 0 |

Obie wersje lądują i startują. `przestojeZejscia` jest puste w obu raportach. Pojedynczy pomiar na gruncie nie przesądza o przewadze wydajności. Raporty w `.tmp/ml/lad-generator` i `.tmp/ml/lad-mapa`, stan przed poprawką oraz profile w `.tmp/kontrola-ml/`.

## Pliki

- `src/3d/planetaReguly/bezPowietrza.js`: wspólna rzeźba ciał bez powietrza. Kratery i fale są TE SAME co w terenie pod okrętem (`regolit.js`, `regolitTSL.js`), bo czytają tę samą kostkę szumu.
  Do tego lawa, promienie młodych kraterów, drobne rozbryzgi, osypiska, cienie.
- `src/3d/planetaReguly/siecObiektow.js`: trasy jako krzywe liczone w punkcie (ostre na każdej odległości) i obiekty z siatką „kto w pobliżu”. Wspólne dla następnych planet.
- `src/3d/regolitLot/`: `budowle.js` (odkrywka, zagony, hale, dzielnice, lampy), `daneMerkurego.js` i `daneLuny.js` (krainy, młode kratery, obiekty), `regulyMerkurego.js` i `regulyLuny.js`.
- `src/data/merkuryPrzemysl.js`, `src/data/lunaBazy.js`: położenia. Robi je `scripts/planety/tabele-regolitu.py` z tego samego ziarna co dawne mapy, więc huty, kopalnie, bazy i trasy stoją tam, gdzie stały.
- `mercury_cechy.bin`, `luna_cechy.bin` (0,9 i 0,8 MB): poziom zalania lawą i nierówność okolicy, `scripts/planety/morza-lawy.py`.

## Skąd są liczby

- Morza Luny: tabela położeń (nazwa, półosie) i pomiar. Morze to miejsce niższe niż poziom, do którego lawa zalała nieckę, więc brzeg idzie po stokach. Zgodność z ciemnymi miejscami
  dawnej mapy (IoU) 0,64. Ta ocena niczego do danych nie wnosi.
- Krainy Merkurego: 31 elips. Większość ciemnych i jasnych obszarów nie ma nazw, więc ich miejsca i jasność odczytałem z rozmytej dawnej mapy, jak z atlasu. W grze zostaje sama tabela.
- Położenia kopalń wybrał kiedyś generator, który w jednej czwartej wagi patrzył na jasność zdjęcia. Zostały bez zmian.
- Młode kratery: nazwy i współrzędne IAU, sprawdzone z dawną mapą.

## Czego pilnować

- Przewyższenie rzeźby w świetle: 1 do 18 m na piksel, potem rośnie i od 85 do 800 m STOI (Luna 2,4, Merkury 3,2, kratery ze wzoru 1,7), a od 6 km dochodzi do 4,5 i 5,5. Pierwsza wersja rosła przez cały zakres
  (na Merkurym do 8) i z 400 km dawała „kalafior” z czarnymi wężami cieni. Łagodne stoki poniżej 0,02–0,1 dostają 0,45 tego, żeby grunt między kraterami był spokojny. Cień rzucany idzie z prawdziwej wysokości.
  Przy wysokim Słońcu samo pochylenie daje kilka procent jasności, więc strome ściany są też jaśniejsze z barwy, jak na zdjęciach. Bez tego z daleka znikały kratery.
- Bez powietrza kula nie ma własnego wygaszenia za linią cienia: przewyższone zbocza świeciłyby po nocnej stronie. Pilnuje tego `cienGor` (pełny cień za terminatorem).
- Grzbiety lawy są wyższe niż jej poziom. Gdzie okolica jest gładka, poziom się podnosi, inaczej na morzach wychodzą jasne wyspy.
- Obiekty nakładają się według numeru, nie odległości. Kolejność według odległości zmienia się na granicy komórek i tnie zwał prostą krawędzią.
- Szum w odkrywce ma stałą długość w metrach. W misie 90 km bez osłabienia (`drga`) tarasy falują jak słoje drewna.
- Szerokość pasów liczy `pokrycie` (dokładna średnia z piksela), więc droga węższa od piksela blednie, a nie znika. Sieć magistral z całej tarczy niesie dodatkowo ciemny nalot rudy wzdłuż trasy.

## Sprawdzenie

- `node scripts/planety/reguly-podglad.mjs --planeta merkury|luna --kadry tarcza,huta400,trasa140 [--skala 0.999] [--mapa]`: 4–12 s na kadr 1280 × 720. Lista kadrów: `KADRY_CIAL`.
  `--mapa` potrzebuje rozpakowanych dawnych map w `.tmp/ml/ref/<ciało>-color.rgb` (RGB, pełny rozmiar; też `-normal`, `-night`).
- `node --test tests/regolitReguly.test.mjs` (12 s): wysokość kontra `probkaRegolitu`, ta sama jasność przy pikselu 90 m, 700 m i 5 km (do 12%), krainy, złączenia tras.

## Jak to stoi w grze

- `dodatek` planety (`planetyLotu.js` → `regolitLot.js`): krok kafli, kamera i Słońce dla kafli co klatkę, kula 512 × 256, rysowanie po świecie.
- GRUNT (`regolitTSL.js`, `tex.zestaw`): barwa, noc, cień i pochylenie form od 65 m wzwyż idą z tego samego kafla co kula. Teren liczy kratery sam dopiero przy pikselu poniżej 1,4 m (`SAM`),
  a drobniejsze od 65 m zawsze. Teksel kafla schodzi tu do 2–3 m, nie do 7 m jak na Ziemi. Bez zestawu shader jest identyczny z dawnym (`wgsl-planety.mjs`).
- PEŁNY POMIAR (89 MB z mipmapami) jest jeden dla kuli i terenu i trzyma go tylko ciało, przy którym jest gracz (`zestaw.pelny`). Z daleka kula czyta pomiar 2048 × 1024 (6 MB).
  Zmiana wymaga `kafle.cpu.wyczysc()`. W shaderze podmienia się wartość węzła bazowego, a nie tekstura w miejscu: zwolnioną teksturę three założyłby od nowa w pełnym rozmiarze.
- Światło nocy w kaflu ma jedną liczbę na barwę. Zestaw z własną paletą lamp podaje `zielenNocy`, inaczej czerwony żar wychodzi pomarańczowy.
- Cień nocy nakłada się na końcu reguł (`wNocy`), po budowlach. Wyrównanie gruntu pod zakładem zdejmowało go i zbocza zwałów świeciły w nocy.

## Kernel kafli (26.12, `scripts/webgpu/reguly-lawka.mjs`, kadr 2560 × 1440 od zera)

| | kafel | cały kadr | kompilacja |
|---|---|---|---|
| Ziemia | 11–25 µs | 2–14 ms | 1,3 s |
| Merkury | 27–34 µs | 6–16 ms | 2,1 s |
| Luna | 23–39 µs | 8–21 ms | 1,9 s |

Merkury i Luna po etapie 3 (w etapie 2: 28–52 i 22–55 µs); promienie kraterów czytają szum raz, a nie dla każdego promienia. Kadr od zera rozkłada się na 3–5 klatek po najwyżej 128 kafli (ok. 5 ms). W locie dochodzi po kilka kafli.

## Czas karty (26.12, `mars-gra.mjs --szybko --pomiar`, cała klatka bez okrętów, mediana)

2560 × 1440:

| | Merkury, generator | Merkury, mapa | Luna, generator | Luna, mapa |
|---|---|---|---|---|
| cała tarcza | 0,60 ms | 0,55 ms | 0,72 ms | 0,63 ms |
| 400 km | 0,67 ms | 0,57 ms | 0,81 ms | 0,67 ms |
| 140 km | 1,86 ms | 4,31 ms | 1,93 ms | 4,12 ms |
| 30 km | 1,66 ms | 4,92 ms | 1,76 ms | 4,77 ms |
| 10 km | 1,75 ms | 5,15 ms | 1,90 ms | 4,94 ms |
| 5 km | 2,33 ms | 5,54 ms | 2,42 ms | 5,39 ms |
| 3 km | 2,26 ms | 5,29 ms | 2,37 ms | 5,19 ms |
| 1 km | 6,43 ms | 6,20 ms | 6,34 ms | 6,10 ms |
| 30 km, ukośnie | 1,37 ms | 3,27 ms | 1,30 ms | 2,90 ms |

5120 × 1440:

| | Merkury, generator | Merkury, mapa | Luna, generator | Luna, mapa |
|---|---|---|---|---|
| cała tarcza | 1,43 ms | 1,39 ms | 1,15 ms | 1,09 ms |
| 400 km | 1,30 ms | 1,08 ms | 1,38 ms | 1,20 ms |
| 140 km | 2,93 ms | 6,95 ms | 3,05 ms | 6,55 ms |
| 30 km | 2,75 ms | 7,97 ms | 2,73 ms | 7,55 ms |
| 10 km | 2,81 ms | 8,40 ms | 2,93 ms | 7,99 ms |
| 5 km | 3,73 ms | 9,12 ms | 3,84 ms | 8,81 ms |
| 3 km | 3,62 ms | 8,72 ms | 3,74 ms | 8,41 ms |
| 1 km | 10,61 ms | 10,22 ms | 10,51 ms | 10,08 ms |
| 30 km, ukośnie | 2,48 ms | 5,98 ms | 2,33 ms | 5,24 ms |

Od 140 do 3 km nowa wersja jest dwa–trzy razy tańsza, bo teren czyta gotowe kratery z kafla. Droższa jest z wysoka (400 km: +0,1 ms, przy 5120 × 1440 +0,2 ms) i na ok. 1 km
prosto w dół (+0,3–0,4 ms), gdzie teren liczy kratery sam, a kafel czyta tylko dla barwy.

## Mapa układu i pobierane pliki (26.12)

- Przy domyślnym generatorze gra (2148 plików od startu po otwarcie mapy układu, spis z serwera, więc razem z workerami) nie prosi o żaden `mercury_hf_*` ani `luna_hf_*`. Idą tylko
  `mercury_lot.bin`, `mercury_cechy.bin`, `luna_lot.bin`, `luna_cechy.bin`. Pliki map zostają w repo dla opcji „Z mapą” pod F2.
- Mapa układu (M) brała barwę kuli z tekstury dnia, której ciało z reguł nie ma: Merkury, Luna i (już w `main`) Ziemia były na niej czarne. Teraz kula na mapie czyta te same kafle co gra, wybierane kamerą mapy.
  Ziemia jest na niej bez chmur, bo jej chmury liczy osobna warstwa globu.

## Pamięć (26.12)

| Tekstury na karcie | generator | mapa |
|---|---|---|
| cała gra, start nad Ziemią (`mapy-pamiec.mjs`) | 2656 MB | 2716 MB |
| przy Merkurym (lekka strona, bez tła kosmosu) | ok. 495 MB | 778 MB |
| przy Lunie (jw.) | ok. 480 MB | 431 MB |

Luna bierze przy ciele więcej, bo jej dawne mapy miały 4096 px, a pełne kafle to 133 MB. Z daleka każde ciało trzyma kafle 2–23 MB i liczby (Merkury 32 MB, Luna 17 MB).
Szczyt przy wczytywaniu: proces karty 8,7 GB (generator) i 7,7 GB (mapa), po jednym przebiegu, więc to może być przypadek. Wczytanie gry 97 i 98 s.

W pełnej grze (`uklad-gra.mjs --sceny ladowania --cele mercury,luna`): dolot, lądowanie i start na obu ciałach, zero pipeline'ów w klatce. Tekstury na gruncie Merkurego 2507 MB (z mapą 2782),
na Lunie 3039 MB (2994). Merkury po odlocie oddaje kafle i pełny pomiar. Przycięcie 0,3–0,4 s na wysokości ok. 142 km, gdy pierwszy raz rysuje się teren, ma też wersja z mapą.

## Zejście

`ciag.py` porównuje ten sam grunt na sąsiednich wysokościach (1500 → 3 km, 8 miejsc). W dzień zwykle do 5%. Od 140 do 45 km jasność rośnie o 10–18%, głównie na ciemnych morzach i przy drogach:
to celowe przystosowanie oka (`szarosc` w profilu), które ma też wersja z mapą.

## Testy po scaleniu z `main` `0197d1d5` (26.12)

- Obszar i strażnicy: `regolitReguly`, `mapaGry` (z nowym testem kul bez tekstury dnia), `kafleKuli`, `kafleKuliKarta`, `ziemiaReguly`, `mapyPlanet`, `duzyUklad`, `graNowa`, `przelaczniki`, `regolit`, `szewRenderu`,
  `graBezGlsl`, `graBezHeksow`, `wizualiaFxRandom`, `overlayContextMerge`, `rozgrzewka`, `agentsMd`, `devPublicShadow`: przechodzą.
- Shadery pozostałych planet (`wgsl-planety.mjs`, dziesięć trybów) są identyczne z `main` `0197d1d5`.
- Pełny zestaw: 8431 testów, 13 niezaliczonych. Dziesięć to znane usterki `main` i braki plików w worktree (`hullCutPush`, `kaskadySlonca`, `poleSwiatla21`, `portBuildingSkinBake` ×2, `warpBezSkal`, `demaIndex`,
  trzy od budynków miasta). `hallGas` i `shadowShaftsQuality` padają w worktree przez końce linii CRLF (po zamianie na LF, jak w folderze gry, przechodzą), a `fleetFormation` puszczony osobno przeszedł trzy razy na trzy.

## Kontrola po scaleniu z `main` `c7a8f0eb` (26.12)

- Planety i strażnicy — 134 testy zaliczone, 2 pominięte. Oświetlenie i port R01 — 37 zaliczonych.
- `node scripts/pelne-testy.mjs` — 8435 testów, 8239 zaliczonych, 185 pominiętych, jedno TODO, 10 błędów. Siedem znanych na `main` (`hullCutPush`, `kaskadySlonca`, `poleSwiatla21`, `portBuildingSkinBake` ×2, `warpBezSkal`, `demaIndex`) i trzy związane z plikami miasta w worktree (`budynkiMiastaTekstury`, `budynkiMiastaUklad` ×2). W tym przebiegu `hallGas`, `shadowShaftsQuality` i `fleetFormation` przechodzą.
