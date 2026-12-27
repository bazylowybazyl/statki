# Audyt pamięci nowej gry (2026-12-23, dokończony 2026-12-25)

Zlecenie użytkownika: „Ogólne odchudzanie - też zleć audyt”. Audyt niczego w grze nie zmienił.

**Oszczędności wdraża osobna sesja na gałęzi `claude/pamiec-7gb-da716a`** (cel użytkownika: „Gra powinna zabierać 7gb maks”). Część po stronie danych jest w kopii `claude/miasto-rozrywki`. Kto ma
którą pozycję, mówi ostatnia kolumna listy. Mapy planet są już w `main` (`PAMIEC-map-planet-2026-12-23.md`), tu są tylko policzone razem z resztą.

## W skrócie

- Gra zajmuje dziś ok. 9,0 GB w procesie karty, 5,2 GB w procesie strony i ok. 1,5 GB pamięci wspólnej obu, razem ok. 15,7 GB. Dzień wcześniej było 9,25 + 7,2 + ok. 2 GB. W samym RAM-ie to 9,4–9,7 GB.
- Bez zmiany obrazu da się zejść do ok. 6,55 GB karty i 3,4 GB strony, razem z pamięcią wspólną 11,3 GB (RAM ok. 6,2 GB). Zmierzone w działającej grze, na podmianach tylko
  w przeglądarce testowej: 11,6 GB w jednym przebiegu, reszta w dwóch osobnych. Dalsze pozycje, tylko policzone, dają jeszcze ok. 0,5 GB.
- Pamięć nie rośnie z czasem gry. Rośnie raz, przy pierwszej bitwie i pierwszej planecie, i staje.
- Trzy zmiany dają większość: moduły shaderów (karta −1,6 GB), zbędne dane okrętów (strona −1,3 GB), nieużywane tekstury (karta −0,6 GB).
- Większość pierwszych pozycji jest już napisana w dwóch niewpiętych kopiach repo. Najpierw trzeba je zmierzyć i wpiąć, a nie pisać od nowa.
- Nowy trop: 16 tysięcy małych buforów zajmuje na karcie ok. 1 GB więcej, niż mają treści. Zgadza się to z dwoma pomiarami, ale poprawki nikt jeszcze nie próbował.
- Nie wiadomo, czym jest ok. 0,9 GB z 9,0 GB karty i ok. 0,13 GB z 5,2 GB strony.

## Jak czytać liczby

- **zm.** zmierzone w grze, **pol.** policzone z wymiarów albo z kodu, **szac.** szacowane.
- 1 GB = 1000 MB. Warunki: 1920 × 1080, start przy ringu Terra Novy, Chrome bez okna, serwer deweloperski, jeden przebieg na wariant.
- Trzy przebiegi tego samego kodu różniły się o ok. 40 MB na karcie i 20 MB na stronie. Małe pozycje potwierdza dopiero suma całego zestawu.
- „Karta” i „strona” to pamięć prywatna procesów, czyli to, co schodzi z limitu systemu (RAM i plik wymiany razem 52,2 GB, zm.). Tekstury i bufory leżą w pamięci
  karty graficznej, więc ich usunięcie nie zwalnia RAM-u. RAM zwalniają moduły shaderów i dane na stronie.

## Ile gra bierze

| | 23.12 | 24.12, dziś | po zmianach zmierzonych razem | po bitwie 10 na 10 |
|---|--:|--:|--:|--:|
| Proces karty [MB] | 9245 | 9024–9063 | 6554 | 6753 |
| z tego na karcie graficznej, wg Windows [MB] | 6979 | 6295 | nie zapisano | nie zapisano |
| Proces strony z workerami [MB] | 7207 | 5169–5191 | 3663 | 4058 |
| Pamięć wspólna, liczona raz [MB] | 1687–2275 | 1163–1462, raz 3401 | 1362 | 1372 |
| RAM zajęty przez kartę i stronę [MB] | 13 710 | 9357–9706 | 6233 | 6615 |
| Szczyt wczytywania, karta i strona [MB] | 17 100–17 800 | 15 250–15 470 | 12 807 | |
| Tekstury na karcie [MB, pol.] | 5155 | 3361 | 2791 | 2791 |
| Bufory na karcie [MB, pol.] | 913 | 1422 | 1373 | 1503 |
| Moduły shaderów | 702 | 798 | 0 po starcie | |

- Kolumna „dziś” to kod z 24.12, ok. 22:50: `main` (`af671edf`) ze zmianami roboczymi folderu głównego. Mapy planet, kolej, dworce, dok i Palma Nova już w nim są.
- RAM to zbiór roboczy. Pamięć wspólna liczy się w nim w obu procesach, a pozostałe procesy przeglądarki dokładają ok. 0,26 GB. RAM procesu karty waha się przy tym
  samym kodzie od 3,4 do 5,8 GB, więc jedna próba nie dowodzi, że gra zmieści się w 7 GB.
- Mapy planet dały (pomiar ich sesji): karta −1645, strona −2810, pamięć wspólna −1378 MB.
- Nowe części ringu (kolej, dworce, dok, Palma Nova razem) dołożyły karcie ok. 1,65 GB, a stronie ok. 0,6 GB (zm., przebieg z nimi i bez nich). Na karcie to 323 MB tekstur, 492 MB
  buforów, ok. 220 MB shaderów i ok. 600 MB pustego miejsca wokół małych buforów (patrz „Nowe tropy”). Zjadło to zysk map planet na karcie. Podziału na cztery części nikt nie zmierzył.
- Rozdzielczość (zm. 23.12): tekstury zależne od ekranu to 318 MB przy 1920 × 1080, 566 MB przy 2560 × 1440 i 1098 MB przy 5120 × 1440.

### Co to jest: karta, 24.12

| Rzecz | MB | Skąd liczba |
|---|--:|---|
| Moduły shaderów (28,8 mln znaków kodu) | 1615 | zm. |
| Mapy planet z księżycami (w tym pełne mapy Ziemi 853) | 1195 | pol. |
| Nowe części ringu: tekstury 294, bufory 510 | 804 | pol. |
| Ring Terra Novy bez nowych części: tekstury 514, bufory 124 | 638 | pol. |
| Potoki rysowania i obliczeń | ok. 400 | zm. dla 471, przeliczone na 524 |
| Okręty: bufory 338, tekstury 30 | 367 | pol. |
| Planeta z lotu: teren, chmury, drzewa | 350 | pol. |
| Cele obrazu i post | 276 | pol. |
| Ziemia: zabudowa, ruiny, gryz | 270 | pol. |
| Pas asteroid | 171 | pol. |
| Mapa cienia Słońca (barwa i głębia) | 128 | pol. |
| Propaganda 104, mgławica 83, efekty broni i tarcze 76, niebo 73, warp 51, olbrzymy 48, hologram 25 | 460 | pol. |
| Drobne pozostałe | ok. 125 | pol. |
| Obraz przeglądarki pod nakładką znaczników | 155 | zm. |
| Puste urządzenie WebGPU | ok. 200 | zm. |
| Puste miejsce wokół małych buforów | ok. 970 | bloki zm., treść pol., patrz „Nowe tropy” |
| **Nierozpoznane** | **ok. 900** | reszta z odejmowania |

Z nierozpoznanej części ok. 0,3 GB leży na karcie graficznej, a ok. 0,6 GB w RAM-ie procesu karty (z odejmowania liczników Windows). Przybywa jej pod koniec wczytywania, gdy liczba tekstur i buforów
stoi. Prawdopodobnie to pamięć robocza sterownika, ale nikt tego nie potwierdził. Gdyby trop z małymi buforami okazał się fałszywy, nierozpoznane byłoby ok. 1,9 GB.

### Co to jest: strona, 24.12

| Rzecz | MB | Skąd liczba |
|---|--:|---|
| Dane okrętów na stronie (12 modeli, 4 w scenie) | 1689 | zm. |
| Dane okrętów w workerze fizyki | 834 | zm. |
| Nowe części ringu | 553 | zm. |
| Ring Terra Novy bez nowych części | 294 | zm. |
| Ziemia 88, efekty broni 79, planeta z lotu 56, warp 51, propaganda 40, pas asteroid 36 | 350 | zm. |
| Reszta tablic, w tym małe poniżej 64 KB | ok. 470 | zm. |
| Sterta JS strony i workerów | ok. 290 | zm. |
| Pamięć dzielona strony z workerami: cień pasa asteroid 74, teren planety 61 | 135 | zm. |
| Wewnętrzne bufory przeglądarki, w tym najpewniej dźwięki (90) i teksty shaderów | ok. 430 | zm. |
| **Nierozpoznane** | **ok. 130** | reszta z odejmowania |

Rozpakowanych obrazów, które 23.12 zajmowały 2,67 GB, już nie ma.

## Czy pamięć rośnie w czasie gry

Nie widać wycieku.

- Trzy bitwy 10 na 10 po 80 s (23.12, zm.): po pierwszej karta 9195 → 9400 MB, strona 7422 → 7707 MB. Po drugiej i trzeciej bez zmian (9401 i 9404, 7722 i 7721).
- Przylot na Ziemię, zejście na grunt, minuta postoju, odlot (23.12, zm.): karta 9208 → 9418 MB, strona 7247 → 7276 MB. To tekstury ekranowe planety, 157 MB.
- Postój 3 minuty: płasko. Przez pierwsze 10–20 s po starcie strona sama oddaje ok. 390 MB, a karta ok. 240 MB.
- Lot na Marsa i z powrotem (24.12, sesja map): karta 8676 MB przy Marsie, 7459 MB po powrocie.
- Nie sprawdzono godzinnej gry, lotu przez wiele planet po kolei ani trzech bitew na dzisiejszym kodzie.

## Kto już to robi

Stan 2026-12-25, 11:50. Obie prace są poza `main`.

- **`claude/pamiec-7gb-da716a`** (11 commitów): moduły shaderów, wysyłka na kartę w porcjach, cele obrazu i cienie ruin dopiero przy
  pierwszym rysunku, barwa mapy cienia, atlas wydobycia, mapy planet w BC7 pod F2. Pierwszy pomiar w grze (25.12, 11:44, jeden przebieg, limit 60 klatek): gra wstaje bez błędów i bez potoków w klatce,
  proces karty 7511 MB, RAM całej gry 7,8 GB po starcie i 8,5 GB w szczycie. Dane strony są w nim jeszcze stare (6,3 GB). Przebiegu bez łat z tych samych warunków jeszcze nie było, a wolnego RAM-u
  zostało 0,66 GB, więc Windows mógł część pamięci zabrać i liczba RAM-u może być zaniżona.
- **`claude/miasto-rozrywki`** (180 plików bez commita, `src/gra/pamiec.js`): dane i siatki okrętów, tablice trafień, naprawa oddawania kopii, wspólne arkusze i drzewa toru, siatki ringu, Ziemi
  i dworców, kopie tekstur. Jej pomiar: strona 5504 → 2717 MB. **Uwaga:** karta urosła przy tym z 8,7 do 9,6 GB, bo pod kurtyną idą na nią siatki wszystkich dwunastu okrętów i miasta, a doszły
  też nowe części miasta. Same okręty spoza sceny to ok. 360 MB (pol.). RAM-owi to pomaga, karcie graficznej nie.
- Obie zmieniają `src/3d/core3d.js`, tak samo `claude/swiatlo-zasada` (cienie portu i światło ze źródeł, w toku). `claude/kolej-dookola` zmienia `kopiaCpu.js`, `przesla21.js`
  i `portyC.js`, a `claude/kolizje-ringu` worker fizyki, `okrety.js`, `fizykaZdalna.js`, `scena.js`, `przesla21.js` i `portyC.js`.
- Folder główny ma niezapisane zmiany w `partia.js`, `obrazOkretow.js`, `dysze3D.js` i `scena.js` (klapy i ciąg wsteczny), w `planet3d.assets.js` i `planeta21/obraz.js`
  (głębia ciał, światło wybuchów) oraz w `planeta21/wirChmur.js`. Las Planety 21 jest już w `main`, a stocznia R01 nie ma niezapisanych zmian w tych plikach.

## Zmiany bez zmiany obrazu

Pozycje przeszły oba sprawdzenia (liczby i skutki). Kolejność: najwięcej pamięci za najmniej pracy. Skróty w kolumnie „kto”: **7GB** i **MR** to kopie z poprzedniego rozdziału, „—” znaczy, że
nikt tego nie robi.

| Nr | Co | Karta MB | Strona MB | Skąd | Praca | Kto |
|--:|---|--:|--:|---|---|---|
| 1 | Moduły shaderów tylko na czas budowy potoku | 1615 | 0 | zm. | mała | 7GB |
| 2 | Worker fizyki oddaje dane obrazu okrętów | 0 | 413 | zm. | mała | MR |
| 3 | Strona oddaje dane obrazu okrętów | 0 | 413 | zm. | średnia | MR |
| 4 | Strona bez roboczych tablic trafień i wag | 0 | 171 | zm. | mała | MR |
| 5 | Strona oddaje siatki okrętów, które są na karcie | 0 | 259 | zm. | średnia | MR |
| 6 | Jedna kopia danych trafień dla strony i workera | 0 | 211 | pol. | średnia | — |
| 7 | Oddawanie kopii buforów karty zaczyna działać | 0 | 97 | zm. | mała | MR |
| 8 | Cienie ruin Ziemi dopiero nisko nad gruntem | 96 | 0 | zm. w zestawie | mała | 7GB |
| 9 | Surowe pliki JSON okrętów po zbudowaniu szkieletów | 0 | 85 | zm. | mała | — |
| 10 | Mgławica starej gry 2D, której nowa gra nie rysuje | 83 | 0 | zm. w zestawie | mała | — |
| 11 | Cel poświaty planet starej gry | 79 | 0 | zm. w zestawie | mała | 7GB |
| 12 | Jeden arkusz blachy i jeden biur zamiast dziesięciu | 43 | 32 | zm. w zestawie | mała | MR |
| 13 | Tablice robocze workera dopiero dla okrętu w scenie | 0 | 71 | zm. | mała | MR |
| 14 | Drobiny dawnego warpa | 49 | w poz. 7 | zm. w zestawie | mała | — |
| 15 | Barwa mapy cienia Słońca w jednym kanale | 48 | 0 | zm. w zestawie | mała | 7GB |
| 16 | Siatki ringu, Ziemi i globów po wgraniu | 0 | 83 | zm. | średnia | MR |
| 17 | Cień pasa asteroid w 16 bitach | 0 | 37 | pol. | mała | — |
| 18 | Wyciek: siatka pierwszego okrętu zostaje na zawsze | 0 | 34 | zm. w zestawie | mała | MR |
| 19 | Atlas wydobycia, którego nowa gra nie ma | 32 | 0 | zm. w zestawie | mała | 7GB |
| 20 | Nakładka czujników, maska Słońca, głębia kanwy | 32 | 0 | zm. w zestawie | mała | 7GB |
| 21 | Plik `orbita-21.glb` po rozpakowaniu | 0 | 31 | zm. w zestawie | mała | MR |
| 22 | Hala K-7, której w domyślnym świecie nie ma | 0 | 28 | zm. w zestawie | mała | — |
| 23 | Drzewa Planety 21 wczytane raz, nie dla Ziemi i Marsa osobno | 23 | 0 | zm. w zestawie | mała | — |
| 24 | Pył pasa asteroid tylko przy pasie | 45 | 0 | zm. w zestawie | średnia | — |
| 25 | Ślad okrętu w chmurach: jeden komplet | 42 | 0 | zm. 34, reszta pol. | średnia | — |
| 26 | Okna chmur olbrzymów tylko przy olbrzymie | 40 | 0 | zm. w zestawie | średnia | — |
| 27 | Rosnące pule płyt okrętów | 25 | 25 | pol. | średnia | — |
| 28 | Trójkąty okrętów zapisane raz | 0 | 65 | pol. | średnia | — |
| 29 | Węższe atrybuty brył Ziemi i ringu | 38 | 0 | pol. | średnia | — |
| 30 | Tło kilwatera tylko w skoku | 16 | 0 | zm. w zestawie | mała | — |
| 31 | Głębia planety w dwóch kanałach (zysk tylko przy planecie) | 16 | 0 | pol. | mała | — |
| 32 | Węższy wierzchołek okrętów | 37 | 0 | pol. | duża | — |

„Zm. w zestawie”: rozmiar każdej pozycji jest policzony, a zmierzony był cały zestaw naraz (tekstury −570, bufory −50, tablice strony −178 MB, karta −625 do −665 MB). Podmiany działały na starcie,
a gra przeszła z nimi bitwę. Lądowania, skoku, pasa i olbrzyma po zmianach nikt nie sprawdził.

### Pliki, sposób i ryzyko

1. `src/3d/core3d.js` (nadpisanie `createProgram` three). Moduł powstaje na czas budowy potoku i znika. RAM karty 3421 → 2028 MB. Dotyczy wnętrza three, więc przy zmianie wersji sprawdzić.
   Electrona nikt nie mierzył. Nowy wariant potoku dalej musi iść przez rozgrzewkę.
2. `src/okrety-szkielet/fizyka.worker.js`, `obraz/glb.js`. W rdzeniu nikt nie czyta tych pól. Zderzy się z gałęzią `kolizje-ringu`, która zmienia ten sam plik workera.
3. `obraz/glb.js`, `src/3d/okretySzkielet/{obrazOkretow,dysze3D,brylyMechanizacji}.js`. Wyloty dysz, barwy klap, hologram, wieże pirackie i jasność kadłuba w doku trzeba policzyć pod kurtyną. Pominięty
   czytelnik wychodzi dopiero przy okręcie dodanym w walce. Zderzy się z niezapisaną pracą nad klapami.
4. `plyty/geometriaTrafien.js`, `obraz/glb.js`. Zostają pudła `aabb`. Dema liczą trafienia na stronie, więc potrzebują pełnej wersji. MR przydziela te tablice przy pierwszej zgiętej płycie, także
   w workerze: zysk większy, ale do 26 MB wypada wtedy w kroku fizyki. Czas tego kroku trzeba zmierzyć.
5. `src/3d/okretySzkielet/partia.js`. Po podmianie fazy i masce LOD, bez indeksu płyt (`indeksPlyt.js` go zapisuje). `dispose()` takiej geometrii kasuje okręt z obrazu. Zderzy się z niezapisanym `partia.js`.
6. `src/gra/okrety.js`, `fizykaZdalna.js`, `obraz/glb.js`, wzór `src/game/sharedTyped.js`. Zawiera 133 MB pozycji i trójkątów strony, nie dodawać ich drugi raz. Zderzy się z `kolizje-ringu`.
7. `src/3d/tsl/kopiaCpu.js`. Wiązanie three trzyma starą tablicę. Działa `arr.buffer.transfer(0)` (zm.) albo łata wiązań z MR. Zderzy się z `kolej-dookola`. Dopisanie światła ringu, katalogu ruin i Żniwiarzy dałoby ok. 44 MB (pol.).
8. `src/3d/ziemiaLot/miasto/cienMiasta.js`. Rozmiar wraca przy schodzeniu. Trzy cele przestawiać razem. Zderzy się ze światłem wybuchów w `ziemiaLot`.
9. `src/okrety-szkielet/scena.js`. Kasować dopiero, gdy warianty rzadkie istnieją dla wszystkich modeli i w obu wątkach, inaczej lustro strony rozjedzie się z workerem. Demo zostaje bez zmian. Plik ma
   niezapisane zmiany ciągu wstecznego, zmienia go też `kolizje-ringu`.
10. `src/3d/planet3d.assets.js`. Tylko przy `Core3D.jedenSwiat`, z teksturą 1 × 1. Stare menu i dema wczytują jak dotąd. Plik ma niezapisane zmiany innej sesji.
11. `src/3d/core3d.js`. Zderzy się ze `swiatlo-zasada` (to samo poz. 1, 15, 20, 30). Dema bez `jedenSwiat` zostają przy pełnym rozmiarze. Przy 5120 × 1440 po zmianie rozmiaru okna to 394 MB.
12. `src/3d/ringStocznia/{mapyStoczni,biuraTN}.js`. Żaden materiał nie może zwolnić wspólnego arkusza.
13. `plyty/geometriaTrafien.js`. Przydział przy dodaniu okrętu. W bitwie część wraca.
14. `src/gra/naped/obrazSkoku.js`. Samo `init({ count: 4096 })` zmniejszyłoby też drobiny przylotów innych okrętów z 2496 do 768, więc dla nich trzeba osobno podać dawną liczbę.
15. `src/3d/core3d.js` (`PassShadowNode`). Format wchodzi do klucza potoku, licznik potoków w klatce ma zostać 0.
16. MR: `src/gra/pamiec.js`. Pozycje i indeksy portu R01, kanału i tunelu muszą zostać. Zysk 83 MB dotyczy samych siatek, bo dworce i tor trzymają własne listy części. MR oddaje także je.
17. `src/game/asteroidFieldLight.js` z workerem i obrazem naraz. Testy porównują dziś bajt po bajcie.
18. `src/3d/okretySzkielet/partia.js` (`fazaWWorkerze`): obsługa odpowiedzi w osobnej funkcji.
19. `src/3d/asteroids/minedRocks.js`. Wraca razem z wydobyciem.
20. `src/3d/core3d.js`. Przy wpinaniu czujki pełny rozmiar przed pierwszym rysunkiem. Przy 5120 × 1440 to 112 MB.
21. `src/3d/ringStocznia/przesla21.js`: `bufor = null` po `parseAsync`. Zderzy się z `kolizje-ringu` i `kolej-dookola`.
22. `src/3d/haloRing/haloPortK7Glb.js`. Dawny układ planet wczyta halę chwilę później.
23. `src/gra/planeta21/obraz.js` przez `wspolne.wez`. Plik ma niezapisane zmiany światła wybuchów i świeżo scalony las.
24. `src/3d/asteroids/beltMedium.js`. Przy budzeniu pasa 45 MB w jednej klatce, trzeba zmierzyć.
25. `src/gra/planeta21/{transport3D,wirChmur,obraz}.js`. Po zmianie planety pole wyczyścić kernelem. Zderzy się ze zmianami w `wirChmur.js`.
26. `src/3d/olbrzymy/{okno,scena}.js`. Okna muszą być policzone, zanim chmury wejdą w kadr.
27. `src/3d/okretySzkielet/partia.js` (`PULA_PLYT`, także pula zawiasów klap). Pominięty widok to okręt zamrożony w obrazie. W dużej bitwie pamięć wraca.
28. `zlom.js`, `obraz/glb.js`. Dotyka kadłuba, złomu, szyb, LOD i trafień naraz. Na koniec.
29. `src/3d/ziemiaLot/terraNova/zestaw.js`, `src/3d/ringStocznia/portyC.js` (zmieniają go `kolizje-ringu` i `kolej-dookola`). Połówki przez `Float16Array`, bo zwykłą tablicę 16-bitową three poszerza.
30. `src/3d/core3d.js`, `src/3d/warp/kilwater/`. Spóźnione powiększenie daje taflę na pustym tle bez błędu. Mały zysk za ryzyko w widowiskowej chwili.
31. `src/3d/core3d.js`, `dema/planeta-seamless/planeta.js`. Format parametrem, bo ta sama funkcja robi cel barwy gruntu. Zderzy się ze światłem wybuchów.
32. `partia.js`, szyby, złom, cień, pliki LOD. Każda geometria musi mieć ten sam układ, inaczej potoki w klatce.

**Zamiennie z poz. 5, nie razem:** pełne siatki trzech kukieł nie idą na kartę, dopóki gracz jest daleko (karta −232 MB, zm.). Muszą wtedy zostać na stronie i wgrywać się porcjami przy zbliżeniu.
Bitwa i tak je wgra, więc lepsza jest poz. 5.

## Kosztem jakości albo funkcji

Do decyzji użytkownika, żadna z tych rzeczy nie wchodzi w sumy.

| Co | Karta MB | Strona MB | Skąd | Koszt |
|---|--:|--:|---|---|
| Osiem okrętów spoza sceny wczytywanych dopiero przy wezwaniu | 0 | 583 | pol. | pierwsze wezwanie czeka szacunkowo 1–3 s. `src/gra/okrety.js`, praca duża |
| Trzy kukły dopiero, gdy gracz ich użyje albo podleci | 0 | 290 | pol. | przy starcie nic tam nie stoi. Start fizyki wymaga dziś choć jednej kukły |
| Wygładzanie krawędzi 4× jako opcja do wyłączenia | 87 | 0 | pol. | schodki na krawędziach. Przy 5120 × 1440 zysk 309 MB. `src/3d/core3d.js`, opcje grafiki |
| Krawędzie płyt okrętów: naprawa zapisu | 37 | 0 | pol. | zmieni lakier, odbicia i żar oderwanych płyt. `partia.js`, atrybut `faza` |

Krawędzie płyt: three poszerza tablicę 16-bitową do 32 bitów, a karta czyta ją dalej jako cztery połówki (sprawdzone w Node na kodzie three). Druga liczba wychodzi zawsze zero, a trzecia krawędź
przepada, więc przetarcie i połysk obejmują całą płytę zamiast brzegu. Ten sam wygląd w mniejszym zapisie dałby ok. 55 MB (pol., jedno sprawdzenie). Po starcie większość tych buforów należy do kukieł.

## Ile gra weźmie po wszystkich zmianach bez utraty jakości

Bez podwójnego liczenia i bez pozycji niesprawdzonych.

| | Karta | Strona | Razem z pamięcią wspólną | Skąd |
|---|--:|--:|--:|---|
| Dziś | 9,04 GB | 5,18 GB | 15,7 GB | zm. |
| Poz. 1–5, 7, 8, 10–12, 14, 15, 18–26, 30 w jednym przebiegu | 6,55 GB | 3,66 GB | 11,6 GB | zm. |
| Do tego poz. 9, 13, 16 (mierzone osobno) | 6,55 GB | 3,41 GB | 11,3 GB | zm., suma pol. |
| **Do tego poz. 6, 17, 27–29, 32 i reszta 7 oraz 25: wszystko, z mapami planet** | **6,45 GB** | **3,03 GB** | **10,8 GB** | pol. |
| To samo bez pracy nad mapami planet | ok. 8,1 GB | ok. 5,8 GB | ok. 16,7 GB | szac., dodany zysk z pomiaru tamtej sesji |

- Mapy planet zajmują w tych 6,45 GB nadal 1,2 GB, w tym 0,85 GB pełne mapy Ziemi, przy której stoi okręt. BC7 zmniejszyłoby je z bliska do ok. 0,34 GB (pol.), ale to decyzja z tamtej pracy.
- Pamięć wspólna obu procesów jest wliczona bez zmian, 1,36 GB. Między przebiegami waha się, zwykle od 1,2 do 1,5 GB. Porcje z gałęzi 7GB mogą ją zmniejszyć, ale wyniku jeszcze nie ma.
- Jeśli siatki okrętów i miasta pójdą na kartę pod kurtyną, jak w MR, karta weźmie o co najmniej 0,36 GB więcej, a strona mniej.
- RAM karty i strony po zmierzonym zestawie: 6,2 GB po starcie i 6,6 GB po bitwie, z resztą przeglądarki ok. 6,5 i 6,9 GB (zm., jeden przebieg). Cel 7 GB jest więc w zasięgu, ale bez zapasu.
- Poz. 31 działa tylko przy planecie. Po bitwie karta bierze ok. 0,2, a strona ok. 0,4 GB więcej.

## Nowe tropy, niesprawdzone

- **Małe bufory na karcie: ok. 1 GB pustego miejsca.** Założenie: przeglądarka układa bufory do 1 MB w blokach po 4 MB, a każdy dostaje co najmniej 64 KB i jest zaokrąglany do potęgi dwójki. Z tego wychodzi
  133,5 bloku 23.12 i 351 bloków 24.12 (pol.), a w procesie karty jest ich 134 i 351 (zm., bloki do 4 MB). Próg 1 MB dobrałem do danych, więc to mocna poszlaka, nie dowód. Dziś te bloki mają 1393 MB,
  a treść buforów 417 MB. 23.12 puste miejsce wynosiło ok. 0,37 GB. Różnicę potwierdza drugi pomiar: przebieg bez nowych części ringu (o 8595 tekstur i buforów mniej) miał o ok. 600 MB mniej, niż tłumaczą
  tekstury, bufory i shadery.
  - Najtańsza część: `uniformArray(…)` bez `.setGroup(renderGroup)` dostaje osobny bufor dla każdego rysowanego obiektu. Jest ich 7235, a różnych tablic 569. Treści mają 8 MB, miejsca biorą
    ok. 450 MB. Wspólne dałyby ok. 0,4 GB karty (pol.) i mniej wysyłek w klatce. Najwięcej kopii mają cienie reflektorów pasa (`src/3d/asteroids/spotShadows.js`,
    `beltShadowAtlas`, ok. 1400) i tablice toru (`src/3d/tor21/tor21.js`, `tab`). Wspólna może być tylko tablica, która ma tę samą treść dla wszystkich obiektów klatki.
  - Rachunek: `.tmp/pamiec-gry/raport/bloki-4mb.mjs`. Potwierdzenie bez gry, ok. minuty na karcie: `.tmp/pamiec-gry/raport/male-bufory-proba.mjs`, jeszcze niepuszczone.
- **Cień Słońca toru** (`src/3d/tor21/tor21.js`): 102 MB na karcie i drugie tyle kopii na stronie. Kopię oddaje MR.
- **Drzewa toru wczytane trzy razy** (`src/3d/tor21/drzewaToru.js`): 54 MB nadmiaru na karcie i ok. 54 MB kopii na stronie. Robi to MR.
- **Ring z daleka:** same bryły i tekstury nowych części to 804 MB karty, a mapy cieni i światła ringu 244 MB, także przy innej planecie. Zdejmowanie ich po odlocie to największa nieruszona część
  karty, ale wymaga pomiaru przycięć i porównania światła po powrocie.
- Ok. 51 MB rozpakowanych plików GLB na stronie bez właściciela, najpewniej tor i dworce.
- Dalsze poziomy szczegółów okrętów (LOD 1 i 2) mają na stronie własne tablice, ok. 24 MB. Można je oddać tak samo jak pełne siatki (poz. 5).

## Bez zgodnego werdyktu

Rozmiary się zgadzają, ale nikt nie sprawdził skutku w grze albo sprawdzający się różnili. Nie wchodzą w sumy.

- Bufory przesyłowe Chrome (pamięć wspólna 1,2–3,4 GB): wgrywanie obrazów po jednym dało w grze 1,21 GB wobec 1,16–1,46 GB bez niego, czyli nic pewnego. Porcje z czekaniem na kartę napisała sesja 7GB,
  porównania z łatami i bez jeszcze nie ma.
- Kopie danych tekstur na stronie: 102–120 MB, dziś razem 442 MB z nowymi częściami ringu. Próba padła na błędzie skryptu. MR oddaje większość.
- Dane terenu Ziemi dopiero przy zejściu: karta 164, strona 75 MB. Przy szybkim dolocie okręt mógłby wejść w strefę bez gruntu i powietrza.
- Mapy cieni i światła ringu z daleka: karta 244 MB. Po powrocie światło wraca przez kilka sekund.
- Kompresja nieba, propagandy, atlasu domów i drzew: karta ok. 124 MB (szac.). Obrazu nikt nie porównał.
- Piętra chmur planety w mniejszym rozmiarze: karta 50 MB. Odbite Słońce ringu w ośmiu bitach: karta 24 MB. Obrazu nikt nie porównał.
- Obraz przeglądarki pod nakładką znaczników: karta najwyżej 155 MB (zm.). Nakładka jest potrzebna, a zysku po zmianie rysowania nikt nie zna.
- Wierzchołki okrętów potrzebne dopiero po zagięciu: karta 85 MB, bezpiecznie tylko 17 MB nieużywanych.
- Dźwięki walki dopiero przy wrogu: strona 55 MB. Pierwszy strzał może być cichy.
- Kopie plików okrętów przy wczytywaniu: szczyt strony ok. −500 MB (pol.), stan po starcie bez zmian.
- Mgła olbrzymów na okrętach: karta 10 MB, wpięta w materiały wszystkich okrętów.

## Odrzucone

- Zamykanie obrazów po wgraniu (429 i 109 MB strony) i obraz mgławicy (62 MB strony): zrobiły to już mapy planet.
- Kolejka w `loadTexture` jako sposób na bufory przesyłowe: w grze bez wyraźnego skutku, idą tędy już tylko cztery obrazy.
- „242 MB złomu” z pierwszego pomiaru: błąd przypisania, złom dzieli tablice z kadłubem, a własnych ma 9,9 MB.
- Ładowanie shaderów planet dopiero w locie: po poz. 1 dałoby ok. 30 MB, a groziłoby przycięciem przy dolocie.
- Zamykanie czterech małych workerów: razem ok. 5 MB.
- Indeksy 16-bitowe: najwyżej 10 MB, three i tak je poszerza.
- Światło, odbicia i cienie ringu przestawione w F2 na „dawne”: pamięci nie ubywa, bo tekstury nowych efektów i tak powstają (zm. 23.12).

## Błędy znalezione przy okazji

- W `main` moduł Palma Nova oddaje tablice siatki `RingStocznia:R01:kanal` (`src/gra/miastoB/modul.js`, `NIERUCHOME`), a cień portu R01 liczy z nich procesor przy zmianie kierunku Słońca
  (`mapyStoczni.js`, `mapaCieniaTN`). Po takiej zmianie kanał nie rzuca cienia. Poprawka jest w MR.
- Cień budynków Palma Nova po oddaniu kopii nie przelicza się po zmianie „Światła Słońca” w F2. Łata z testem leży w MR.

## Zasady wdrażania

- Każda zmiana: zrzut przed i po, 0 potoków synchronicznych w klatce, bitwa z panelu flot, F9, lot na Ziemię i Marsa, skok, ciąg wsteczny. Tam wychodzą późni czytelnicy.
- Oddana tablica zwykle nie daje błędu, tylko po cichu zły obraz (przykład: osłony silników w `rewers3D.js` czytają pozycje dopiero przy pierwszym ciągu wstecznym). Lepszy jest odczyt kończący się błędem z nazwą.
- Po oddaniu kopii gra nie odtworzy obrazu po utracie urządzenia karty bez przeładowania strony. Dziś też tego nie umie.
- Pod szczyt wczytywania najwięcej daje poz. 1, bo szczyt wypada na kompilacji shaderów.

## Pomiary i narzędzia

- `scripts/webgpu/pamiec-gry.mjs` (spis tekstur, buforów i tablic z miejscem utworzenia). Podmiany w grze: `.tmp/pamiec-gry/sprawdzenie/proby-dzis.mjs`, wynik `proby-dzis.json`, `start-dzis.log`.
- Spisy: `.tmp/pamiec-gry/audyt/` (23.12), `.tmp/pamiec-gry/audyt-dzis/` (24.12). Sumy według obszarów i małe bufory: `.tmp/pamiec-gry/raport/`.
- Nie mierzono Electrona, prawdziwego okna, floty Marsa, innego okrętu gracza ani dawnego układu planet. Przycięć przy powiększaniu tekstur w locie nikt nie mierzył.
