---
paths:
  - "dema/planeta-seamless.html"
  - "dema/planeta-seamless/**"
  - "src/3d/ocean/**"
  - "src/game/planeta21/**"
  - "scripts/webgpu/planeta-seamless-demo.mjs"
  - "scripts/webgpu/las21-gra.mjs"
  - "tests/plynnoscPlanety.test.mjs"
  - "tests/trawaPlanety.test.mjs"
  - "tests/gestyLas.test.mjs"
  - "src/3d/odsiew/**"
  - "scripts/las-grupy.mjs"
  - "scripts/las-glebia.mjs"
  - "scripts/blender/las_buk.py"
  - "tests/planetaSeamless*.test.mjs"
  - "src/3d/swiatloWalki.js"
  - "scripts/webgpu/planeta-swiatlo-walki.mjs"
  - "tests/planetaSwiatloWalki.test.mjs"
---

# Scena planety z lotem od orbity do gruntu (Planeta 21, Mars, Ziemia, Cytadela)

> Reguła obszaru. Zasady przekrojowe i indeks reguł: `AGENTS.md`. Lot Atlasa i wpięcie w grę: `naped-gry`, Mars:
> `mars-proba`, Ziemia: `ziemia-proba`, Cytadela: `budowa-planeta`. Okna mapy generatora, widok orbitalny, pogoda i miasta
> to osobne demo: `planeta-z-bliska`. Pomiary i historia: `docs/BRIEF-planeta-seamless.md`.

## Ciągły lot z orbity do gruntu (`dema/planeta-seamless.html`, osobny prototyp)

- `lot.js` wypieka planetę 21 raz. Wysokość, klimat i spływ z `baked.drainage` (2048 × 1024).
  Wybór miejsca zmienia współrzędne na tej samej sferze. Core3D i `compileAsyncNaCelu`.
- `pole.js` (kamera, CPU) i `planeta.js` (dysk pierścieni logarytmicznych, TSL) muszą zachować
  zgodność grzbietów, brzegów i rzek do odbiorcy spływu. Fazy z pozycji w double, na GPU przesunięcia
  w metrach względem bazy stycznej pod kamerą.
- „Wody” (`--wody`). `dorzecza.js` śledzi D8 od gór do ujścia. Poziomy węzłów maleją, dolne
  4 bity skrętu równe 15 oznaczają źródło. `vNurt` niesie styczną EN, spadek i półszerokość.
  `woda.js` przesuwa siatkę i liczy odbicia z tych samych faz. Kamera i korzenie korzystają
  ze średniego lustra. Widmo drobnych fal jest wspólne z demem budowy.
  Prądy odchylają siatkę i normalne w stałych osiach planety. Szczyt fal z drugą harmoniczną < 2 m.
- Ocean w grze (Planeta 21, Ziemia i Mars) korzysta z portu [webgpu-ocean](https://github.com/iodiot/webgpu-ocean/tree/6ead046948fabce4d7829ed02d2c0adac412edb9)
  Mike'a Smahina, MIT (`public/licencje/webgpu-ocean.txt`, również w paczce gry). W F2 „Ocean i jeziora” (`oceanFFT`) są
  cisza, bryza (domyślna), sztorm i „Dotychczasowe fale”. Zmiana działa na żywo. Przełącznik TYMCZASOWY do oceny wyglądu i kosztu
  przez użytkownika. Przybój, nurt, lód, cień i barwa profilu
  zostają wspólne. Osobno F2 „Drobne fale na wodzie” od trafień, odłamków i dysz (reguła `plusk-wody`).
- `src/3d/ocean/` liczy JONSWAP z wiatrem Calm, Breeze albo Storm. Trzy rozłączne zakresy fal mają po 256 × 256 próbek
  na 250, 37 i 7,3 m. `Ocean` jest jeden na grę. Widmo początkowe liczy w rozgrzewce i po zmianie wiatru, potem cztery kernele na krok
  (ewolucja, dwie osie FFT Stockhama, przesunięcie ze stokiem i pianą). Po zatrzymaniu zegara nie powtarza kroku.
  Kolejne pasma gasną z wysokością oka nad wygładzonym gruntem przy 340, 1500 i 6000 m.
  `StorageArrayTexture` RGBA16F zajmuje jeden sampler. Ostatnia warstwa zawiera uśrednienia bloków 8 × 8 ze szwem
  do filtrowania liniowego. Nie włączaj automatycznych mipów, bo three tworzy osobny pass dla każdego poziomu i warstwy.
- Fazy liczy CPU w double z położenia pod okiem, graf dodaje przesunięcie od tej bazy w osiach planety (`przes` / `v.delta`).
  Hak `ladowisko.ocean` przesuwa siatkę i jej głębię, gradient zasila też światło walki. Geometria jezior ma mniejszą
  amplitudę. Fale od wiatru są wizualne, fizyka nadal używa średniego lustra i swojego pola wyporu.
- Pomiar w grze `node scripts/webgpu/plusk-gra.mjs --ocean --out .tmp/ocean-gpu/pomiar` (morze),
  opcjonalnie `--tryb mars --miejsce jezioro`. Zegar biegnie w pomiarze, pauza tylko do par PNG.
  `__gra.planeta21.ocean()` zwraca stan, licznik kroków i liczbę kaskad. Test `tests/planetaSeamlessOcean.test.mjs`.
  Wyniki i sposób porównania w `docs/nowa-gra/OCEAN-FFT-2026-12-27.md`.
- Rzeki w grze (Planeta 21 i Mars) korzystają z adaptacji [Salmon Run](https://github.com/petergpt/salmon-run/tree/47a7e3463c0968861c001becc584ace90245aae0)
  Petera i współtwórców, MIT (`public/licencje/salmon-run.txt`). F2 → Nurt rzek (`rzekaGPU`) przełącza na żywo
  „Bystrza i piana” (domyślne) oraz „Dotychczasowe fale”. Wpis tymczasowy do oceny wyglądu i kosztu przez użytkownika.
  F2 → Lot planetarny → Mars · start nad rzeką działa także w układzie dużych planet.
- `src/3d/ocean/rzeka.js` liczy profil wody w tym samym materiale i przebiegu głębi co grunt. Mapa żwiru i widmo
  fal są wspólne z oceanem. Prędkość, głębokość i grawitacja planety wyznaczają miejsca, gdzie na płyciźnie tworzy się wał.
  Za kamieniami piana i drobne grzbiety korzystają z odcisku głazu w `cienPokrycia.przeszkody` bez przesunięcia cienia.
  `vKoryto` niesie odległość poprzeczną, drogę wzdłuż odcinka D8, przelicznik prędkości i wygaszenie przy połączeniu.
  Zachowaj `poprawkaNurtu` z reszty po zaokrągleniu `u.cell` do f32. Bez niej piana skacze podczas ruchu oka.
  Zegar gry napędza dwa zachodzące na siebie okna adwekcji. Fizyka, poziom wody, ślad kadłuba i pola trafień pozostają wspólne.
- Próba `node scripts/webgpu/plusk-gra.mjs --rzeka --kadry blisko,brzeg,gora,kontrola --out .tmp/rzeka-gpu/planeta21`.
  Opcje `--tryb marsRzeka` (duży układ), `--klip` (96 klatek), `--sceny lekka,dysze --fale` (reakcje w nurcie).
  Test `tests/planetaSeamlessRzeka.test.mjs`, pomiary w `docs/nowa-gra/RZEKI-2026-12-27.md`.
- F2 → Brzegi rzek (`brzegiRzek`) włącza na żywo łachy, otoczaki i powalone drzewa. Domyślne
  „Kamienie i pnie” czekają na ocenę gęstości i kosztu przez użytkownika. Płaty dzielą próbkę rumoszu
  i mapę cienia z głazami, a część zanurzona zostawia ślad dla piany. `brzegRzeki.js` liczy końce pnia
  tylko przy sianiu, `pnieRzeki.js` daje jedną geometrię z oddzielnymi grupami konarów. Obie partie
  wchodzą do rozgrzewki z grupą planety. To dekoracje, bez zmiany kolizji. Próba w grze
  `node scripts/webgpu/plusk-gra.mjs --brzegi --rundy 6 --out .tmp/rzeka-gpu/brzegi`,
  test `tests/planetaSeamlessBrzegi.test.mjs`.
- Nadwyżka ponad 1250 m rośnie o 35%. Wszystkie 15 oktaw korzysta z szumu gradientowego 3D na
  czworościanach (`stok` na CPU, `rzezbaStoku` z pochodną w TSL). `OSIE` odbijają punkt i pochodną.
  `GRANIE` zawija dwie największe skale wokół `SZCZYT`, cień lokalny bierze cztery (`PASMO`). Całkowity
  adres dodawaj po `floor` fazy lokalnej dla precyzji f32. `wezel` to wielokrotność 6, okres `6 * N`.
  Kadry testowe `?widok=` to `granie`, `laka`, `zbocze` (900 m), `stok` (2 m). `&chmury=0` odsłania grunt.
  „Łąka” przenosi na wyżynę (100 m), „Korony” i „Grunt” ustawiają 25 i 2 m nad bieżącym miejscem.
  Bez `dema/budynki-miasta/drzewa-liscie/` zostają trawy i kolor lasów (`stats().buki` wyłączone).
- R przełącza światło pasm (`pasma.js`). Stoki i horyzont w pikselu z mipów wysokości lądu
  (`p.mapa`, R16F). Bez zmian siatki, chmur i próbnika. Test `--pasma` porównuje oba warianty.
- Profil Marsa korzysta z adaptacji [Directed Desert](https://github.com/directed-games/directed-desert/tree/49e6893b8fb4a67647d85f477105966c90456b0b)
  (MIT, IDNN Productions, `public/licencje/directed-desert.txt`). `wydmyPola` wybiera wspólne kierunki i okresy.
  `wydmaPoprzeczna` i `profilPustyni` liczą ten sam zsyp, `pokryciePustyni` i `pokrycieWydmy` odpowiadają
  masce mierzei i wygaszeniu wysokich wydm przy morzu w `probka`. Zmiana idzie jednocześnie do fizyki,
  geometrii i uzupełnienia normalnej w pikselu. `piasekTSL.js` liczy smugi, zmarszczki w trzech skalach
  i glinę. Fazy zmarszczek w `u.fazaPiasku` pochodzą z pozycji kamery w double, jak `u.wiatr`.
  Opis i pomiar w `docs/nowa-gra/PUSTYNIA-2026-12-27.md`.
- W grze `transportPiasku.js` i `transportPiaskuTSL.js` obsługują profile z `pustynia`. Pole
  `wysokosc(xy, true)` daje wysokość w osiach stycznych i luźny osad. Mapa podąża skokami
  za okiem. Przejście pakietów do nowej ramy ma przesunięcie policzone w double. Porywy mają
  kierunek zmarszczek, silniki korzystają z `strugi.cele` i `strugi.piasek`. Zegar to `czasLotu`.
  Oba kernele są w rozgrzewce, odczyt pakietów odbywa się w jednej siatce instancjonowanej.
  Transport wpływa na obraz, profil lądowania i kolizje pozostają w rdzeniu. Przełącznik i pomiar
  w regule `mars-proba`.
- Menu „Pustynie” i test `--pustynie` mają 8 miejsc. `p.suche` (RGBA8) niesie suszę
  z cieniem opadowym, osad, solniska i odcień (255 = źródło). Susza steruje też frontami.
  `pole.js`, `pustyniaTSL.js` i `planeta.js` dzielą fazy wydm, erozję kanionu, poziom jeziora
  i profil stoliw (`ZEBRA`, `LAWICE`). `brt` obejmuje brzeg oazy. `ostance.js` sieje głazy
  i martwe drzewa do 1280 m w dwóch zsynchronizowanych oknach ze wspólnym atlasem cienia.
  Tylko w pomiarze chmur `--zoom --miejsce 5` zastępuje wydmy oceanem.
- „Bieguny” i `--bieguny` obejmują 9 miejsc. Przycisk „Lato” zmienia tylko oświetlenie.
  `chlodneKrainy` dodaje południowy ląd, temperaturę i jeziora (255 bez suszy w `p.suche`).
  Północ jest morska. `terenPolarny` i `polarneTSL.js` dzielą doliny spływu, wagi grani i lodu.
  `teren` to skała lub dno, `h` uwzględnia wodę i lód. Szczeliny w XZ korzystają z bazy co 8192 m.
  Tundra ma krzewinki do 294 m i ujemne ziarno trawy. Mróz wygasza rośliny, czapy przerzedzają fronty.
- `podloze.js` tworzy dwa kafle z mipmapami (RG spadek, B jasność, A skały). Okresy pięciu skal
  projekcji trójpłaszczyznowej na sferze muszą dzielić `OKRES`. Pochodne pozycji licz przed gałęziami
  i podaj do `.grad`. Klimat, spadek i faktura rozdzielają śnieg, skałę, ziemię i darń. `rumosz`
  do 112 m ma własne płaty i cień kontaktowy. Próbnik kamery pomija kamienie.
- `roslinnosc.js` sieje płaty na równoleżnikach. Korzenie z `probka` w double trafiają na GPU względem
  środka okna. Zasięg od gruntu pod kamerą wynosi 54 m dla runa, 172 m dla źdźbeł, 860 m dla kęp.
  Dwie skale trawy dzielą `TRAWNIK`. `kadrTrawy` ogranicza wysyłkę do pola widzenia z zapasem na ruch.
  Drzewa poza kadrem zasilają dwie mapy cienia. Trzy odmiany buków przechodzą osobno w uproszczony
  model (97–174 m), potem w atlas (532–837 m, zasięg 6,9 km). Rozkład `UKLAD` wspólny, wysokość
  pni w atlasie ze środka grupy. Materiał gruntu powtarza `zwarcie` (skale 2–7) i odcień łąk (7–8).
  `pogoda.widok` kończy marsz chmur na liściu lub kamieniu. Sam cień pozostawia korony przed chmurą.
  `mozeBycZielono` (`pole.js`) pomija płaty trawy, lasu i krzewinek tam, gdzie wokół nie ma wilgoci, wody, stromizn
  ani chłodu. Zmieniasz warunki wzrostu w `zasiej`, zmień i tę funkcję (test: `marsRzezba`).
  Okna sieją płaty od środka i dzielą jeden `zegarSiania`: ćwierć tego, co zajmuje reszta klatki, i co najmniej jeden
  płat. Zestaw w buforze zostaje, dopóki nowe płaty się liczą, a płaty na brzegu powstają przed lotem w ich stronę.
  Po skoku komplet zajmuje 100–150 klatek: czekaj na `__seamless.stats().roslinnoscGotowa`, w grze na
  `__gra.planeta21.rosliny()`.
  `node scripts/webgpu/planeta-seamless-demo.mjs --teren` zbiera 11 kadrów. Osobno `--roslinnosc`
  daje 29 ujęć od 2 m do 190 km bez chmur. Obie serie sprawdzają buki, przyciski i kompilacje po starcie.
- `dalekiLas.js` rysuje buki za zasięgiem obrazków w pikselu gruntu, po horyzont. Czas rośnie z obrotami
  pętli, nie z warunkami w środku. Zasady i pomiary: `docs/nowa-gra/LAS-po-horyzont-2026-12-21.md`.
- NOWA TRAWA (`trawa.js`, Planeta 21 w grze i w lądowaniu Cytadeli, `opcje.nowaTrawa` w `scenaPlanety`). Trzy piętra (`PIETRA`): źdźbła do 170 m, kępy
  do 760 m, szerokie kępy do 3,2 km, dalej ta sama łąka w pikselu gruntu. F2 „Trawa na Planecie 21” (`trawaPlanety`) jest TYMCZASOWY.
  Użytkownik wybrał nową (2026-12-24). Dawne `trawa`, `kępy` i `runo` znikają z Planety 21 dopiero na jego słowo. Siana i rysowana jest tylko wybrana.
  - Barwa, światło, podmuch wiatru, płaty bujniejszej trawy i półcień lasu są wspólne dla źdźbła i gruntu: `barwaLaki`, `swiatloTrawy`,
    `podmuch`, `bujnosc`, `wLesie`. Zmiana w jednym miejscu zmienia oba. Wybuchy i strzały dokłada osobny kernel (rozdział niżej).
    Warunki wzrostu mają trzy kopie: `gestoscLaki`, `zasiej` i `laki` w `krajobraz` (ta pomija kępy w kanionach i tundrę).
  - Siatka gruntu z daleka gubi drobne nierówności, a `probka` je ma: na 860 m to 1–2 m. Korzeń niesie cztery skale rzeźby osobno
    (`out.oktawy` z `probka`), a kernel odejmuje te, których siatka z tej odległości nie rysuje. Bez tego kępy wiszą albo toną.
  - Płat ma stałe miejsce w buforze. Kernel wybiera kępy z kadru, liczy im światło raz (z cieniem chmur i koron) i pisze listę do
    rysunku pośredniego: bliskie od początku, dalsze (uboższa siatka, `chudnie`) od końca. Siew idzie rzędami oczek, bo cały płat
    zabierałby kilka milisekund jednej klatki. Rozpoczęty płat kończy się przed następnym, inaczej w szybkim locie nie powstaje żaden.
  - Po przełączeniu F2 dawna trawa znika dopiero, gdy najbliższe piętro nowej jest zasiane (`gotowa`).
  - Każde źdźbło ma własny los i znika osobno, a te, które zostają, są szersze. Wspólne zanikanie całego piętra daje widoczną linię.
  - Test `trawaPlanety`. Granicę w ruchu mierzy zmiana obrazu między klatkami lotu w pasmach odległości: nie może mieć skoku.
- GĘSTY LAS (`gestyLas.js`, Planeta 21 w grze i w lądowaniu Cytadeli, `opcje.gestyLas` w `scenaPlanety`). Prawdziwe drzewa do 1,2–1,6 km, obrazki do 6,9 km,
  dalej las w pikselu gruntu z gęstszą kratą (`ustawGesty`). F2 „Las na Planecie 21” (`lasPlanety`) jest TYMCZASOWY. Użytkownik
  wybrał gęsty razem z jego kosztem (2026-12-25). Dzisiejsze `drzewa`, `buk z bliska` i `zagajniki` znikają z Planety 21 dopiero na jego słowo.
  - „Przestrzenny · głębia i cienie” (`przestrzenny`) czeka na ocenę obrazu i kosztu względem domyślnego „Gęstego”. Przełączenie na żywo
    zachowuje okna, drzewa i mapy cienia. F2 → „Układ Słoneczny” → „Dawny · małe planety” i „Lot planetarny” → „Planeta 21 · 400 m nad lasem”
    (`las21`, F9 powtarza start). Opis porównania w `docs/nowa-gra/LAS-SmartImposter-2026-12-27.md`.
  - Tylko Planeta 21 w grze ładuje dodatkową głębię `assets/las/glebia.bin` (R8, 64² na widok, 128 oznacza płaszczyznę kadru).
    Po zmianie zestawu buków uruchom też `node scripts/las-glebia.mjs`. Bliskie drzewa czytają cień sąsiadów raz na pień,
    a grunt rozdziela cień od Słońca i prześwity nieba. Obrazki z głębią trafiają od końca listy zagajników, płaskie od początku.
    W pasie 8–12 px na typowy kadr buka (20 m) zanikają paralaksa, przesunięcie głębi i dodatkowy cień korony. Światło walki obsługuje oba końce.
  - Zestaw `assets/las/`: `las_buk.py -- galazki model obrazki` w Blenderze (kształt z Easy Tree, ok. 2 min), potem `node scripts/las-grupy.mjs`.
  - Drzewo to grupy po najwyżej 64 kartki albo 128 trójkątów kory, każda z progami `blad` i `rodzic` w metrach (`src/3d/odsiew/poziomy.js`,
    bez wiedzy o lesie, do użycia też dla ringu). Kernel rysuje grupę, gdy `blad ≤ t < rodzic`, gdzie t to `prog` pikseli w odległości drzewa.
    Lista grup drzewa maleje po `rodzic`, bo pętla kernela kończy się na pierwszej zbędnej.
  - Drzewo nie przeskakuje między poziomami: przed progiem zostające kartki rosną, a znikające maleją, więc w chwili zamiany obraz jest ten sam.
    Zamiana w obrazek: najpierw wchodzi obrazek, potem schodzi drzewo. Dwa półprzezroczyste naraz zajmują te same próbki MSAA i robią dziury.
  - Pnie i obrazki stoją w tych samych miejscach dzięki wspólnym `zagajnik` i `wzoryZagajnikow`. Zmiana warunków wzrostu zmienia oba, a trzecia
    kopia to `gestoscLasu` w `krajobraz`.
  - Krawędź liścia idzie przez `alphaToCoverage`, nie przez samo wycięcie. Bez MSAA (`bezMsaa`) zostaje wycięcie.
  - DRZEWOSTAN (0…15, dwie skale szumu, kilkaset metrów) zmienia barwę i wysokość całych połaci, a zapełnienie zagajnika robi na skraju młode, niskie
    drzewa. Obie liczby jadą w części całkowitej ziarna drzewa i w polu wzoru obrazka. Wielkość drzewa liczą `skalaDrzewa` i `skalaCpu`.
  - Kartka widziana z boku KURCZY się (próg alfy), nie robi się przezroczysta: na tle nieba zostawały szare duchy.
  - Koszt to piksele zajęte przez drzewa, nie trójkąty. Płaty (`odBliskich`) i klasy grup idą od bliskich do dalekich. Słabsza karta dostaje krótszy
    zasięg drzew 3D razem ze skalą gruntu („Płynność nad planetą”, `ustawZasieg`), nie rzadszy las.
  - Mapy cienia koron są wspólne z dzisiejszym lasem i przechodzą z rąk do rąk (`zmienLas` w `planeta.js`). Nowy las składa je po kawałku.
  - Światło słońca z cieniem chmur liczy kernel raz na drzewo. Wybuchy i strzały liczą osobne kernele (rozdział niżej).
  - Test `gestyLas`, kod shaderów `wgsl-planety.mjs --tryby las`.
- Okno płatów wokół kamery (`oknoPlatow.js`) jest wspólne dla nowej trawy i gęstego lasu. Co rośnie w płacie, decyduje funkcja siewu.
- Las i trawa w stałych kadrach od 2 m do 2 km: `node scripts/webgpu/las21-gra.mjs [--las gesty,przestrzenny,dawny | --trawa nowa,dawna] [--pomiar --czesci] [--lot n] [--gra --startLas]`.
  `--sesja plik` trzyma jedno Chrome i czyta kolejne polecenia z pliku, z bieżącym kodem: jedno miejsce w kolejce starcza na poprawianie.
  Projekt, wyniki i pomiary: `docs/nowa-gra/LAS-grupy-i-trawa-2026-12-23.md`.
- PROFIL PLANETY: `scenaPlanety` rysuje Planetę 21, Marsa, Ziemię, demo i Cytadelę. Różnice między nimi to liczby
  w `p.profil` (opis pól na początku `profil.js`), nie warunki na nazwę. Brak pola zostawia kod shadera Planety 21
  bez zmian. Przed zmianą wspólnych plików `node scripts/webgpu/wgsl-planety.mjs --zapisz <katalog>`, po zmianie
  `--wzor <katalog>` (ok. 20 s, bez karty): porównuje cały kod WGSL i wysokości z CPU, pilnuje limitów na etap.
- Merkury i Luna mają osobną scenę bez nieba, chmur, wody i roślin (`scenaRegolitu`, reguła `regolit`). Dzieli ona z `planeta.js`
  siatkę i osie: `wierzcholekNaKuli`, `komorkiPola`, `oczkaPomiaru`, `ustawPolozenie`. Zmieniasz je, sprawdź też tryb `regolit`.
- DANE PLANETY A SHADER: tablice tekstur z pola liczy `daneKarty.js` (bez three i strony, działa w workerze). `scenaPlanety`
  i `scenaRegolitu` budują materiał także z pola bez danych (tekstury z `data: null`), a `wczytaj(karta)` i `zwolnij()` wymieniają same dane.
  Tak działa kilka planet w jednej grze (reguła `duzy-uklad`: opis pola, rzeczy wspólne `wspolneDlaPlanet`).
- Kształt gruntu liczą dwa miejsca, `probka` (kamera, fizyka, korzenie) i `grunt` w wierzchołku. Muszą się zgadzać
  `kratery.js` z `krateryTSL.js`, `rzezbaPomiaru.js` z `rzezbaTSL.js` i linia brzegu (`LINIA_BRZEGU`, `profil.brzegi`).
  Czego siatka z danej odległości nie niesie, dokłada `krajobraz` w pikselu: do światła i do linii brzegu.
- `p.mapa` trafia na kartę jako float32 bez filtrowania (`tex.pola`). Czytaj przez `textureLoad` i mieszaj samemu.
- Rozgrzewaj też ukryte siatki. Wyjście liniowe, materiały wywołują `linearDoSrgb(acesGry(...))`.
  Konwersja sRGB w rendererze dodaje cel pośredni i unieważnia rozgrzewkę dla ekranu.
- Dysk `KATY` × `PASY` ślizga się pod kamerą. Aby góry nie falowały, stosuj `wagaOktawy(l, odstepSiatki(…))`
  od `PROBEK_MIN` do `PROBEK_PELNA` wierzchołków na komórkę. Zaokrąglenie grani obejmuje `GRAN` odstępów.
  Pozostałą wagę tych samych oktaw i faz dodaje `krajobraz` w pikselu z filtrem pochodnych `vDelta`
  sprzed gałęzi. Progi barwy licz w pikselu lub rozmyj na odstęp siatki. Test `planetaSeamlessSiatka`,
  pomiary w `docs/BRIEF-planeta-seamless.md` F.
- Kamera stoi `wys` nad `gladka` z `probka` (oktawy od `wys`…4 · `wys`, filtr 0,22 s) i co najmniej
  0,35 `wys` nad pełną rzeźbą. Materiały i chmury dostają `s.baza` jako `u.baza`.
- Przy zoomie kółkiem `zakotwicz` i `trzymajPunkt` korygują przesunięcie gruntu pod kursorem
  przez `ustawKamere(true)` bez drugiego kroku filtra. Niebo, lot, obrót i ruch zwalniają kotwicę.
- `chmury.js` maszeruje w sferycznej warstwie (km) do pierwszej powierzchni. Odległości próbek
  są niezależne od końca promienia, żeby na grani nie skakało pole gęstości. Pierzaste mają osobną powłokę.
- PŁYNNOŚĆ: w grze chmury i grunt mają osobne skale (udział boku ekranu), okręt, rośliny i krawędzie gór zawsze pełną.
  Stopień wybiera `src/gra/planeta21/plynnosc.js` z czasu karty i częstotliwości ekranu (`STOPNIE`, regulator `dynamicResolution.js`).
  F2 „Płynność nad planetą” (`plynnoscPlanet`: auto / pełna ostrość / najlżejsza) jest TYMCZASOWY, czeka na ocenę, czy różnicę widać.
  - Chmury (`chmuryLotu.ustawSkale`): głębia, marsz i składanie zajmują prostokąt od rogu tekstur w rozmiarze ekranu, więc zmiana
    skali nie tworzy tekstur. Nowy odczyt tych tekstur w pikselu ekranu idzie przez `zEkranu`, `zaGruntem` albo `zSasiadow`
    (czterej sąsiedzi po tej samej stronie krawędzi terenu), nie przez `uvec2(screenCoordinate.xy)`. Dokładność marszu bierz
    z `ekranPx`, inaczej kształt chmur zależy od skali. W przejściu Planety 21 w glob skala wraca do 1, bo głębia niesie barwę.
  - Grunt (`gruntWSkali.js`): cały materiał rysuje się do mniejszego celu, a siatka w kadrze czyta barwę z niego. Materiał gruntu
    czyta położenie na ekranie przez `naEkran`, a wielkość piksela przez `u.miaraPiksela`, bez tego gubi ziarno dalekich lasów.
    Dodatki planety (dziura gryzu, barwy) muszą być w materiale przed `gruntWSkali`.
  - Kosmos (`kosmosZasloniety` w `obraz.js` → `Core3D.markSkyCovered`) nie rysuje się, gdy w dzień każdy promień kadru ma dość
    powietrza, by gwiazdy zgasły (progi z `nieboGry`). Nigdy przy Słońcu w kadrze ani na planecie z dodatkiem.
  - Wyniki i porównania: `docs/nowa-gra/PLYNNOSC-planet-2026-12-22.md`. Próby obrazu: `scripts/webgpu/planeta-lotu/pulpit.mjs`,
    pomiar: `mars-gra.mjs --warianty --pomiar`, czas każdego etapu: `--etapy`.
- „Promienie” (`--promienie`) ustawia chmury warstwowe, porę dnia i fazę wiatru na dolot. `promienie.js`
  liczy z tej samej gęstości cztery piętra przepuszczalności na płaszczyźnie prostopadłej do Słońca.
  Smugi i cienie dzielą mapę. Okno przesuwaj o całe teksele. Powyżej 5,6 km pomiń indeksy smug,
  zachowując położenie próbek. Noc i orbita pomijają wypiek.
- `chmuryOrbity.js` korzysta z `cloudShape` tak jak `planeta-zblizenie`. Pokrycie i osie cyklonów pochodzą
  ze wspólnego pola pogody. Oba modele są objętościowe. `ustawPowloke` miesza je między 40 a 360 km n.p.m.
  i stopniowo wzmacnia pion w oddaleniu. `kolumna` przelicza wysokość na stałą skalę szumu, żeby przy zoomie
  układ skupisk nie zmieniał się razem z grubością powłoki. Grunt i niebo mają wspólne parametry w `u.powloka`.
  Wybór „Cyklon” włącza tryb zmienny i prowadzi nad oko niżu. F pozwala zejść do jego środka.
  `?widok=nad-chmurami` otwiera widok z niskiej orbity nad rzeką w bocznym świetle.
- `zPrzelotem` włącza widok orbitalny i wycinek gruntu. Zobacz `budowa-planeta` § Lądowanie Iglicy B.
- `brylaOrbity` zwraca barwę i przepuszczalność. W lukach `niskieZOrbity` całkuje gęstość z lotu
  rzadziej i bez mikroerozji. Środek światła waż kryciem, w dużych masach też przepuszczalnością
  przed próbką. Waga orbity steruje tylko przesłonięciem przez wysokie masy.
- `filtrKlebow.js` tworzy dwie tekstury 3D. W pierwszej rozmiar piksela dobiera skalę średniej szumu
  i szerokość progu krycia. Druga (`polePrzeplywu`) przesuwa skupiska, kopuły i kłęby na stałym promieniu
  sfery, razem z wiatrem. Bez niej widać powtórki co 58,8 km. Wspólna `gestoscBazowa` obejmuje widok,
  cień i masę SDF. `--zoom --miejsce 5` mierzy powtórki nad oceanem. W pierzastych detal moduluje wzór
  pasm na sferze. Silne rozciąganie drobnego szumu daje prążki.
- K lub przycisk „Kłęby” zmienia liczbę małych kłębów przy dobrej pogodzie na wszystkich wysokościach.
  Domyślny wariant B ma rzadsze kłęby. `?kleby=liczne` wybiera A. Zmiana odświeża też aktywny wypiek SDF.
  `?widok=zakole&czas=0` otwiera punkt kontrolny nad lądem na wysokości 400 km.
- `mapaPogody` wypieka raz mapę ośmiościenną 3072² RGBA8 (36 MiB, margines 1 px). RGB niesie front,
  rodzaj pogody i siłę niżu. A zawiera grubość optyczną z pięciu przedziałów `cloudShape`, także z kowadła.
  W locie wyznacza rdzeń, w którym drobny szum rzeźbi głównie wierzch. `--zoom --miejsce 6` sprawdza jego
  ciągłość nad lasem. Bryła i mapa dzielą dryf (`wxv: null`). Widok, światło i cień czytają pogodę w kierunku
  każdej próbki od środka planety. Interpolacja z końców promienia zmienia chmury przy ruchu kamery.
- Wierzchołek w `gestosc` wyznacza szum na stałym promieniu sfery, a kształt zwęża się i wygasa pod lokalnym
  pułapem. `wZasiegu` ogranicza spód i wierzch kolumny w widoku i cieniu. Pomijaj tylko zerowe wagi.
  `--wzorzec <katalog>` w narzędziu dema sprawdza zgodność pikseli przy zatrzymanym wietrze.
  `kolumna` ma wspólny profil wierzchu dla widoku i światła. Faza próbek jest niezależna od piksela.
  Wybór osi zostawia szwy Y. `ustawFazeChmur` liczy przesunięcie od środka warstwy, w oku także
  od osi niżu, w demie Cytadeli od podstawy nad celem. Pod chmurami uwzględnij drogę do powłoki
  w fazie, inaczej obraz faluje przy horyzoncie. W dół próbkuj stałe wysokości, po skosie ogranicz
  krok wzdłuż promienia. Próbka w środku przedziału, filtr erozji zależny od kroku. Bliskie przedziały
  dzielą się na dwa, krótsza część zanika z odległością. Na orbicie faza od wejścia w powłokę,
  ostatni przedział z wagą ułamkową.
- `?widok=przelot&sdf=1` otwiera lot nad wybrzeżem z eksperymentalnym polem odległości. W tym wariancie
  B zmienia model bliskich chmur w obu materiałach. Bez `sdf=1` graf i tekstury SDF nie powstają.
  `chmurySdf.js` wypieka w kroku Core3D dwa atlasy RGBA16F 224 × 224 × 32 (łącznie 24,5 MiB). Wycinek
  ma 107,52 km szerokości w rzucie na płaszczyznę styczną, oś Z mierzy wysokość nad poziomem morza.
  Trzy przebiegi minimum po osiach dają obcięte odległości do węzłów pustych i zajętych. Ostatni przebieg
  zapisuje odległość ze znakiem, gęstość, cień i dostęp światła nieba. Tylko ten przebieg zależy od słońca.
  Marsz odejmuje zapas na interpolację i skacze do całego przedziału. Poza chronionymi promieniami
  przy pełnej wadze SDF odtwarza detal wyłącznie w obszarze podpartym gęstością z atlasu.
- Wywołanie kroku SDF w demie następuje po `trzymajPunkt`. Zmiana pogody, przesunięcie o 6 km lub upływ
  85 sekund czasu materiałów odświeża pole. Lokalne przesunięcie zachowuje fazę siatki względem wiatru.
  Między 23 a 40 km n.p.m. oraz dla próbek 44–45 km od kamery wpływ pola stopniowo maleje. Przejście
  miesza gęstość i oświetlenie w jednej pętli, bez ponownego marszu przez tę samą warstwę. Skok może
  pominąć tylko całe przedziały przy pełnej wadze SDF i po sprawdzeniu końca ostatniego przedziału.
  Chmury pierzaste i orbita nie korzystają z lokalnego pola.
- Wspólnym wejściem dla widoku, cieni, orbity i wypieków SDF jest `gestoscChmur` w `poleChmur.js`.
  Czwarty argument `scenaPlanety` podaje TSL `gestosc(km, baza, odczyt, ruch)` i `przecina(odKm, doKm)`.
  Bez niego graf zachowuje węzeł bazowy. Punkty liczymy od środka planety przed odjęciem wiatru,
  na orbicie po cofnięciu rozciągnięcia powłoki. Opcjonalny `przeplyw(km, szum)` daje pozycję źródła
  i mnożnik gęstości do widoku, światła i cienia (Cytadela, reguła `budowa-planeta`). Przy `poziomy`
  zostaje profil kolumny. `pionowyZasieg` w km dodaje zapas na unoszenie kropel przez wiry.
  Trafienie `zajetyOdcinek` przed marszem wyłącza skoki, odrzucanie pustki
  z atlasu i omijanie oka cyklonu na całym odcinku. Przy składaniu klatek taka maska wymaga pełnej
  rozdzielczości bez historii. Demo planety nie składa klatek.
- Rodzaj pogody w trybie zmiennym pochodzi z `cloudRegime`. Wybór ręczny przełącza uniformy `POGODA`
  i zachowuje materiał. F prowadzi kamerę na pułap chmur, V zmienia rodzaj, C włącza lub wyłącza warstwy
  wraz z ich cieniem. Weryfikacja przez `node --test tests/planetaSeamless.test.mjs` i w przeglądarce przez
  `window.__seamless` (`ready`, `view(wysokośćM, indeksMiejsca)`, `frames(n)`, `stats()`). Kółko lub suwak
  zmienia wysokość, spacja włącza lub zatrzymuje lot, H ukrywa panel, L zmienia światło.
- Q przełącza jakość chmur (`?jakosc=lekka`, liczba kroków widoku, światła i cienia przez uniform).
  `?gpu=1` włącza pomiar w panelu i pola `gpuMs`, `gpuProbki` w `stats()` na sprzęcie ze znacznikami czasu.
  `?czas=0` zatrzymuje czas materiałów, kamera i jej filtr działają.
  `node scripts/webgpu/planeta-seamless-demo.mjs --out .tmp/planeta-ciagla/pomiar` zapisuje 16 ujęć odniesienia
  i czasy obu jakości oraz wersji bez chmur. Osobne przebiegi `--ruch` i `--zoom` porównują przesunięcie o 3 px
  i kolejne podwojenia wysokości. `--zoom` mierzy także stosunek średniego wkładu chmur nad wspólnym obszarem
  i liczy izolowane białe punkty. Opcja `--miejsce 4` wybiera zakole, `--liczne` wybiera A.
  `--stabilnosc --sdf` sprawdza obrót i lot w cyklonie oraz ruch o 2 m w poprzek szwu w obu jakościach.
  `przelot` mierzy też zmianę RGB nad Nerą i przy horyzoncie (opis w F.5).
  `--sdf` mierzy SDF poniżej 40 km,
  `--lot` porównuje modele w czterech kadrach 79°. Czas wypieku w `stats().czasSdf`. Porównania rób w odrębnych
  katalogach `--out`. Wyniki w `docs/BRIEF-planeta-seamless.md`, sekcja „Odpowiedź Astry”.

## Światło wybuchów i strzałów na powierzchni

Wybuchy, błyski luf, pociski i reflektory okrętów świecą na grunt, wodę, drzewa, trawę, głazy, ruiny, maszyny i wnętrze gryzu (życzenie
użytkownika: „nie zapomnij o planecie - na powierzchni tez sie bedzie dzialo”). F2 → „Światło wybuchów na planetach” (`swiatloPlanet`,
nowe / dawne, na żywo) jest TYMCZASOWY i czeka na ocenę użytkownika. Po niej „nowe” zostaje stałą, a wpis i bramka `MOC_WALKI` znikają.

- WZÓR JEST JEDEN dla ringu i planet: `src/3d/swiatloWalki.js` (`STROJENIE_WALKI`). Zmiana liczby zmienia oba miejsca. Rzeczy tylko planety leżą
  w `dema/planeta-seamless/walkaTSL.js`: obrót osi stycznych do sceny, liście, tafla wody, spokojniejsze barwy powierzchni i sufit natężenia
  `NAJJASNIEJ` (bez niego bomba nad jasnym pyłem robi z kadru białą kartkę).
- MATERIAŁ bierze `u.walka` albo `pogoda.walka`. Bez niego (dema, Cytadela, testy) kod shadera jest taki jak bez światła walki. Ustawia je
  `src/gra/planeta21/obraz.js` po zbudowaniu sceny i przed pierwszym rysunkiem, bo ciała `Fn` budują się dopiero wtedy.
- NOWA POWIERZCHNIA: `walka.wierzcholek(lok)` na końcu `positionNode`, potem `grunt`, `rosliny` albo `bryla` z `zWierzcholka: true` w pikselu.
  Pętla po światłach w pikselu kosztowała na łące i w ruinach 0,3–0,6 ms, bo grunt zajmuje cały kadr, a ściany, korony i źdźbła zasłaniają się po kilka
  razy. Wersja w pikselu zostaje dla głazów i wnętrza gryzu. Normalna i barwa zawsze są z piksela.
- NOWA TRAWA I GĘSTY LAS mają miliony wierzchołków, więc światło liczy im KERNEL: raz na kępę, na drzewo i na zagajnik obrazków
  (`walka.kepa(lok)`, krok „Planeta 21 — światło wybuchów na roślinach” w `obraz.js`, po wyborze roślin i po cieniu wzgórz). Bez świateł
  i przy „dawne” się nie uruchamia.
  - Trawa: kernel dodaje wybuch do światła słońca zapisanego na kępie, więc rysunek o nim nie wie. Łąka w pikselu gruntu bierze ten sam
    wzór źdźbła i tę samą barwę (`grunt({ laka })`), inaczej na końcu kęp jasność by skakała.
  - Drzewa: kernel zapisuje cztery wartości (jak varyingi `vWalka0…3`), a liść i kora składają z nich gotowe światło w wierzchołku. Obrazki
    mają normalną z tekstury, więc składają je w pikselu.
  - Zagajnik (63 m) ma jedno światło i jego zmianę wzdłuż obu osi. Bez niej plama na dalekim lesie składa się z kwadratów.
  - W kernelu nie ma kamery: `grid.camLocal` trzyma tam kamerę ostatniego rysunku. Oko podaje co klatkę `walka.wKernelu(oko)`.
- PODZIAŁ W WIERZCHOŁKU: najsilniejszy błysk KLATKI osobno, reszta razem ze średnim kierunkiem. Najsilniejszy wybierany w każdym wierzchołku z osobna
  zostawiał na wodzie pękniętą linię, a osobny kierunek na składową barwy malował ściany na czerwono i niebiesko.
- ODBITE ŚWIATŁO (`odbite`) dodaje się PO krzywej ściskania. Dołożone przed nią świeci przy bombie prawie tak jak pełne światło i cienie znikają.
- CIEŃ WZGÓRZ (`cienWzgorz.js`): jedna mapa 128 × 128 dla najsilniejszego błysku, który stoi w miejscu. Kernel liczy wysokość tym samym wzorem, co siatka
  planety: scena oddaje go jako `obraz.wysokosc(xy)`. Z haków `ladowisko` wchodzi tam tylko pole `ksztalt` (krater i bruzda po okręcie, `poleTSL.js`), więc
  nowy hak, który przesuwa grunt, dopisz do `ksztalt`. Budynki, drzewa i okręty cienia od wybuchu nie rzucają.
  - „Stoi” znaczy poniżej 600 m/s w świecie albo względem oka (błysk lufy jedzie z okrętem i kamerą). Droga na klatkę zależy od liczby klatek: przy 240 kl/s
    pocisk mija 37 m i miał mapę liczoną co klatkę.
  - Cień należy do MIEJSCA, nie do wpisu w siatce: `przez` osłabia każde światło bliżej niż 25 m od środka mapy (do 90 m stopniowo). Receptury zapalają parami
    błysk i żar, a kolejność wpisów zmienia się, gdy któryś zgaśnie.
  - Osłabienie działa w pętli, przed sumą, więc obejmuje też światło odbite i odblask, a piksel (głazy) i wierzchołek (grunt) dają w cieniu tę samą jasność.
    Krzywa ściskania liczy się z sumy sprzed cienia.
  - Światło, którego zasięg kończy się nad najwyższym szczytem planety, mapy nie dostaje.
- WODA: szeroki odblask bez odbicia otoczenia. Zmarszczki mniejsze od piksela muszą gasnąć w normalnej (`tafla`), inaczej smuga układa się w kratkę.
- WYSOKOŚĆ ŚWIATŁA: w płaszczyźnie z = 0 leży ono tysiące kilometrów od okrętu nad planetą. Receptury (`WeaponFx.ctx`, `DamageFx.ctx`) dostają światła przez
  `swiatlaZdarzenia` (`src/3d/fx/fxLights.js`), wybuchy (`explosionFx.js`) mają wysokość w rekordzie, a reflektory okrętu idą z jego ramą 3D
  (`playerPose.rama` → `addShipLights`). Nowe źródło światła podaje wysokość sceny samo. Światło dookoła okrętu zostaje w płaszczyźnie gry: to doświetlenie
  pyłu pasa, a kadłub w cieniu planety ma świecić tylko własnymi lampami.
- LIMIT: wierzchołek maszyn Żniwiarzy ma 8 buforów storage, czyli cały podstawowy limit WebGPU, a ruiny 7. Następny bufor wymaga scalenia danych (pilnuje test).
- BRAKI: pociski dział nie uderzają w suchy ląd (`walka/wodaPlanety.js`, osobna decyzja), więc widać błysk lufy i bombę, a trafienia w grunt nie.
  Trafienia salwy rakiet (`trafieniaRakiet.js`) nie dodają światła do siatki. Reflektory ma w nowej grze tylko okręt gracza: zapala je pas asteroid,
  a tam, gdzie pas się nie rysuje (np. nad Marsem), krok „Planeta — reflektory okrętu” w `src/gra/planeta21/modul.js`.
- Sprawdzenie: `node --test tests/planetaSwiatloWalki.test.mjs`; `node scripts/webgpu/planeta-swiatlo-walki.mjs [--zestaw uklad|planeta21] [--miejsca ruiny,mars]
  [--strzal 1] [--rozbior 1] [--rosliny dawne]` (zrzuty dawne / nowe w dzień i w nocy, czas karty na zmianę; `--strzal`: reflektory, działa, śmierć okrętu, rozerwany silnik
  i bomba tą samą drogą, co w grze; próby z podstawionymi błyskami idą bez reflektorów). Kod shaderów z tym
  światłem: `wgsl-planety.mjs --walka 1`. Pomiary: `docs/nowa-gra/PLAN-swiatlo-ringu-2026-12-22.md` § „Powierzchnia planety”.
