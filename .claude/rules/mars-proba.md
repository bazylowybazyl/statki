---
paths:
  - "dema/mars-proba.html"
  - "dema/mars-proba/**"
  - "scripts/planety/mars-siatka21.mjs"
  - "scripts/planety/mars-lot.py"
  - "scripts/planety/mars-rzezba.py"
  - "src/game/planeta21/mars*.js"
  - "src/game/planeta21/profilMarsa.js"
  - "src/game/planeta21/rzezbaPomiaru.js"
  - "src/game/planeta21/kratery.js"
  - "dema/planeta-seamless/krateryTSL.js"
  - "dema/planeta-seamless/rzezbaTSL.js"
  - "tests/marsRzezba.test.mjs"
  - "scripts/webgpu/mars-gra.mjs"
  - "tests/marsLot.test.mjs"
  - "scripts/webgpu/piasek-gra.mjs"
  - "tests/transportPiasku.test.mjs"
  - "dema/planeta-seamless/transportPiasku*.js"
  - "scripts/webgpu/mars-proba-demo.mjs"
  - "tests/marsProba.test.mjs"
---

# Mars z pomiarów na scenie Planety 21 w grze i demie

> Reguła obszaru. Zasady przekrojowe i indeks reguł: `AGENTS.md`. Scena planety (ciągły lot z orbity do gruntu):
> reguła `planeta-seamless`; Planeta 21 w grze: `naped-gry`; dzisiejsze mapy Marsa: `planety`.

## Gra

- F2 → Lot planetarny → Mars. Tryby i skala układu są w regule `naped-gry`.
  W `src/gra/planeta21/obraz.js` od 245 km nad morzem obraz daje wyłącznie `DirectPlanet` z zestawem map Sol.
  `globusLadowania` ustala osie obu siatek z bazy geograficznej. Obrót względem gruntu jest zatrzymany.
  W przedziale 245–145 km teren nakłada się na kulę w HDR. Poniżej 145 km grupa orbitalna jest ukryta.
  Teren próbkuje dzienną i nocną mapę w wierzchołkach. Rzeźba poniżej 2,6 km i pogoda 3D są
  proceduralne. Światła z mapy zanikają przy ziemi, zabudowa miast nie powstaje.
- Gra pobiera dwa pliki z `public/assets/planety/solar/mars/`: `mars_lot.bin` (siatka 10 km, klimat, dno oceanu)
  i `mars_rzezba.bin` (rzeźba 2,6 km, lustra jezior, 19 MB, wchodzi do paczki Electrona). Składa je
  `poleMarsa(bufor, drobny, niebo)`. Bez drugiego pliku (demo, test) działa sama siatka z jeziorami z pierwszego.
- F2 → Lot planetarny → Mars · start nad rzeką (`marsRzeka`) ustawia gracza na 960 m nad promieniem planety,
  nad nurtem na 14,93° W, 1,14° S. Miejsce pochodzi z pełnej mapy dwóch plików. F9 powtarza start.
  Opis wody i przełącznika F2 „Nurt rzek” w regule `planeta-seamless`.
- `mars_lot.bin` (gzip). Odtworzenie z danych NASA MOLA i mapy
  wody gry wymaga kolejno `node scripts/planety/mars-siatka21.mjs` i
  `.tmp/venv-planety/Scripts/python -I scripts/planety/mars-lot.py`. Po siatce wysokości i szorstkości
  jest 2048 × 1024 wartości Uint16 LE, po jednej na komórkę. Zero oznacza brak jeziora, pozostałe wartości
  określają poziom lustra w metrach nad oceanem. Wspólny poziom w kraterze to mediana pomiarów pod obszarem
  wody. Głębokość jest przybliżona. `probka` i `grunt` interpolują pokrycie z czterech sąsiednich komórek.
  Woda przy ziemi korzysta z głębokości niecki, a w miarę oddalania kamery z barw zatok i ławic mapy Sol.
  Tak działają jeziora z samej siatki. Z drugim plikiem lustro i brzeg wynikają z rzeźby (niżej).
  Pole do fizyki nie zawiera obiektów three. Dane z pliku i lot w dwóch kierunkach sprawdza
  `HULLFALL_TESTY_DLUGIE=1 node --test tests/marsLot.test.mjs`.

## Rzeźba, jeziora i kratery w grze

- `mars_rzezba.bin` robi `scripts/planety/mars-rzezba.py` z pomiaru, który zostawia w `.tmp` `mars.py`. Niesie
  współczynniki krzywej sklejanej 8192 × 4096, nie wysokości. `rzezbaPomiaru.js` (CPU) i `rzezbaTSL.js` (karta) składają
  16 sąsiadów tym samym wzorem, a zapis co 8 m trafia dokładnie w half float. Zmiana jednego pliku to zmiana drugiego.
- Kształty od 5 km wzwyż ma pomiar, więc trzy największe oktawy szumu prawie milkną (`p.amplitudy`). Bez tego
  proceduralne góry zmieniają prawdziwą rzeźbę. `p.szczyt` to 26 km (Olympus Mons).
- Jezioro to zamknięta niecka terenu. Mapa z orbity maluje wodę także na zboczach, dlatego skrypt szuka poziomu, przy
  którym zalany obszar najlepiej pokrywa się z plamą i nie przelewa się poza nieckę (127 jezior). Brzeg to przecięcie
  lustra z gruntem, liczone też w pikselu. `rzekiMarsa` usuwa rzeki z suchych wyżyn, `zgodneNiecki` wyrównuje pole
  pod jeziorem do drobnej warstwy, żeby brzeg z daleka leżał tam, gdzie z bliska.
- Małe kratery (średnica 20 m – 7 km, większe ma pomiar) są kształtem gruntu, więc widzi je też fizyka i kamera.
  `kratery.js` ↔ `krateryTSL.js`: ten sam wzór i te same bajty szumu. `silaKraterow` daje zero w zieleni, na wydmach
  i przy wodzie. Grzbiet wału jest zaokrąglony (`GRZBIET_KRATERU`), ostry siatka tnie w ząbki.

## Wygląd Marsa w grze

- F2 → Lot planetarny daje też trzy starty nad pustynią Marsa (`marsWydmy`, `marsStoliwa`,
  `marsMierzeja`). `pustynia: 1` w profilu wybiera grzbiety poprzeczne, piasek nad morzem
  i materiał `piasekTSL.js` na obu wariantach nieba. `stoliwa` mnoży maskę kanionu,
  która przy marsjańskim progu 0,45 ma wartość najwyżej 0,212. Zmianę wysokości sprawdzaj
  z `HULLFALL_TESTY_DLUGIE=1` w `tests/marsRzezba.test.mjs` i przez `mars-gra.mjs --szybko --zgodnosc`.
- F2 → „Transport piasku” (`transportPiasku`, na żywo) czeka na decyzję o utrzymaniu wariantu
  „Wiatr i dysze” na stałe. „Wyłączony” zostawia zwykły pył lądowania. Porównanie w pełnej grze
  `node scripts/webgpu/piasek-gra.mjs --rundy 4 --out .tmp/piasek-gpu/lot` obejmuje wiatr, widok
  ze skosu, zawis i miejsce bez piasku. Zasady pola i puli w regule `planeta-seamless`.

- Barwy powietrza, wody, gruntu, roślin i kamieni to liczby w `profilMarsa.js` (opis pól: `dema/planeta-seamless/profil.js`,
  zasada: reguła `planeta-seamless`, „PROFIL PLANETY”). Wzorem barwy gruntu jest mapa z orbity `mars_hf_color.jpg`
  w tym samym miejscu. Krzywa tonów przesuwa jasne pomarańcze w żółć, więc barwy w profilu są czerwieńsze niż na ekranie.
- Mapa z orbity ma 2,6 km na teksel. Z wysokości 2–200 km drobniejsze plamy pyłu dokłada `pylZMapy` (skale 3–28 km).
  Potrzebne są dwie skale o różnym okresie i nierównej sile. Jedna wygląda z góry jak równy deseń.
- Niskie chmury i niże znikają nad gruntem 1,3–2,7 km n.p.m. (`profil.wyzyny`). Podstawa chmur jest na stałej wysokości
  1,24 km n.p.m., więc nad wyżyną i jeziorem na 2,9 km ławica stałaby na ziemi. Mapa pogody zapisuje tam zero
  w masie i w skupiskach, a `pogodaFrontu` czyta oba zera jako „bez chmur”. Samo małe krycie zostawia strzępy.
- PRZEŁĄCZNIK F2 „Niebo Marsa” (`nieboMarsa`, `wyglad` w wierszu `PLANETY_LOTU.mars`): pyłowe z piaskowym horyzontem
  (domyślnie) albo błękitne (`PROFIL_MARSA_BLEKIT`). TYMCZASOWY, czeka na wybór użytkownika. Potem przegrany profil
  i wpis znikają.
- Czego nie ma: lawy i bazaltowych pól, burz pyłowych, pionowych urwisk, miast. Zieleń i woda pochodzą z mapy gry.

## Sprawdzenie gry

- `HULLFALL_TESTY_DLUGIE=1 node --test tests/marsRzezba.test.mjs tests/marsLot.test.mjs` (krzywa, kratery, dane z plików, lot).
- `node scripts/webgpu/mars-gra.mjs --kadry plaskowyz,jezioro,…` robi zrzuty z gry w zadanych miejscach (`--oba` z chmurami
  i bez, `--pomiar` czas karty, `--f2 nieboMarsa=blekitne`, `--start luna|merkury` inne ciało z regułą `regolit`). `--szybko` rysuje tę samą planetę na lekkiej stronie bez
  okrętów i pasa: do strojenia wyglądu. Ostatnie zrzuty i pomiary w pełnej grze.
- To samo narzędzie: `--miejsca "nazwa:E,N,nad,kat,az,pole;…"` ustawia kamerę w dowolnym miejscu (także Ziemi), a `--warianty --pomiar`
  mierzy w jednym przebiegu kadr z Atlasem i bez niego, z chmurami pełnymi, lekkimi i bez. Czas klatki porównuj tylko tak,
  na wolnej karcie: Atlas z bliska dokłada ok. 4 ms, a przy `pole` poniżej ok. 500 m kamera stoi w kadłubie.
- Na lekkiej stronie jeszcze dwie próby. `--zgodnosc` porównuje wysokość gruntu z karty z `probka`, czyli z fizyką
  (kod 1 powyżej 2 m). `--bez "kratery;kamienie.rownina.glazy=0"` stawia obok osobne planety bez pola profilu albo
  z inną wartością i rysuje wszystkie na przemian: mówi, ile kosztuje cecha, także gdy kartę zajmuje inny program.

## Demo porównawcze

- Próba podaje scenie `scenaPlanety` siatkę z pomiarów MOLA. Pod M ta
  sama kamera patrzy na dzisiejszą mapę Marsa na materiałach gry (kula jednostkowa, osobny potok z ACES i sRGB).
  Zrzuty i plansze są w `.tmp/mars-proba/`.
- WEJŚCIE SCENY to kształt `baked.drainage`: `{ width, height, data, heightM, temp, moist }`. `data` liczy
  `computeDrainage` z samych wysokości [km] i opadu. Wspólny moduł `src/game/planeta21/marsDane.js` buduje je z pliku
  `.tmp/planety/mars-21/siatka-2048.bin` (`node scripts/planety/mars-siatka21.mjs`, poza gitem): wiersz 0 = biegun S,
  kolumna 0 = 180° W, czyli ten sam punkt kuli co mapy planet gry (`lon` sceny = długość wschodnia + π).
  Klimat z reguł dzisiejszej mapy (`scripts/planety/mars.py`): ocean na −3900 m MOLA, zieleń od brzegów i równika.
- Scena zakłada rzeźbę podobną do Ziemi. Trzy miejsca, w których prawdziwe wysokości Marsa wymagają dopasowania danych:
  `przygotujPole` podnosi nadwyżkę ponad 1250 m o 35% (wejście zmniejsza ją z góry, pole ma wysokości z pomiaru);
  materiał odejmuje od temperatury 0,00016 na metr tej nadwyżki (wejście dodaje ją do temperatury, inaczej śnieg
  od ~6 km); pustynie powstają tylko w cieniu opadowym i poniżej 3,2 km (`dopasujPole` nadpisuje `p.suche`
  z wilgotności oraz `p.mapa[3]` odchyleniem wysokości w komórce, przed budową tekstur sceny).
  Wariant „Dane bez dopasowań” (lista w demie, przeładowanie strony) pokazuje scenę bez tych trzech poprawek.
- Czapy: scena z orbity bieli ląd dopiero przy klimacie poniżej ~−0,15, więc temperatura biegunów schodzi do −0,35.
- W samym demie amplituda grani zależy w `grunt` od samej wysokości (`skalisty`, 400–2900 m), więc wyżyna
  jest albo pasmem górskim, albo morzem piasku (piasek wygładza granie); barwy pustyni, lasu i nieba są w kodzie sceny;
  kraterów mniejszych niż ~40 km siatka 2048 nie niesie; ciemnych i jasnych krain Marsa (dzisiejsza mapa bierze je
  ze zdjęć) nie ma w danych wysokości; scena nie ma strony nocnej ze światłami ani miast.
- Sprawdzenie: `node --test tests/marsProba.test.mjs`, `node scripts/webgpu/mars-proba-demo.mjs [--wariant surowe]
  [--kadry glob,tharsis,…] [--bezMapy]` (pary zrzutów silnik / mapa, kod 1 przy błędzie konsoli), hak `window.__mars`
  (`view`, `tryb`, `stats`, `frames`).
