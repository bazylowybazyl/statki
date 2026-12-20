# Terra Nova na ringu Ziemi

Pomiar z 20 grudnia 2026 r. Wybór w grze przez F2 → Ring Ziemi · zabudowa cywilna → Terra Nova. Strona przeładuje świat. Przy stoczni C wybór „Aurelia · przy blokach” i F9 ustawia Atlasa przy dzielnicy. Alt uwalnia kamerę. Wariant Halo pozostaje domyślny do oceny.

## Zakres

W demie cywilnym obwód podłogi ma około 265,5 km, przekrój ringu wynosi 9000 × 3500 m, a szerokość użytkowa 8400 m. W grze szerokość wyznacza wybrany wariant świata, także przy wspólnym pokładzie stoczni. Plan dopasowuje się do szerokości dostępnej pod zabudowę. Okręty i kolizje są niezależne od obrazu. Atlas zachowuje 1698 m długości. Przełącznik dotyczy Ziemi, bez zmiany usytuowania i prześwitów konstrukcji. W wariancie C czynne są rezerwy tranzytów, a działki po wyłączonych dokach K-7 wracają do miasta. Z włączonym K-7 rezerwy obejmują również doki i zatoki.

W obu wersjach porównania na całej podłodze powstało **317 537 domów**. Pas ±5 km od Forum Aurelii obejmuje **16 032 domy** liczone po środku działki. Liczba domów widocznych w kamerze zależy też od pola widzenia, wysokości i LOD.

- Plan powstaje we współrzędnych łuku i szerokości walca. Przebieg arterii, dwupoziomowe skrzyżowania, kolej ze stacjami, bulwary i lokalne ulice poprzedzają podział na działki. Centra promieniste przeplatają się z zakrzywionymi pasami zabudowy. Woda, strefy chronione i nachylenie ograniczają obrysy. Domy obracają się stycznie do ulic.
- Dane wysokości pochodzą z gotowej mapy terenu. Każdy budynek ma własną podstawę. Dojścia, stopnie i windy niwelują różnice z chodnikiem. Las i małe ogrody zajmują wolne fragmenty. Przy wodzie biegną promenady. W Forum trzy skrzydła z ogrodami sięgają 218, 190 i 162 m nad placem.
- Biblioteka obejmuje 175 modeli TN2. Eksporter wypieka dach i cztery elewacje z GLB na wspólny atlas 2048 × 2048, z osobną maską okien. Siatki mają budżety 32, 120 i 1728 trójkątów na instancję. Bliski poziom wykorzystuje uproszczone powierzchnie GLB. Zachowuje cofnięcia ścian i loggii, balkony, urządzenia na dachach i obłe narożniki. Na 106 modelach znajdują się łącznie 439 brył nasadzeń. Przed wypiekiem sprawdzane jest podparcie środka i narożników każdej z nich. Na wszystkich trzech poziomach zachowane są wysokość, położenie, orientacja i identyfikator modelu.
- Wątek pomocniczy przygotowuje plan raz. Obraz wczytuje widoczne serie instancji z komórek o boku ok. 525 m do sześciu partii. Pomija tył walca i komórki poza kadrem. Progi ekranowe dla budynków mają histerezę. Daleki widok to rzut tych samych działek i dróg na gruncie. W kadrze całego obwodu pozostaje tylko ten rzut.
- Trzy materiały TSL obsługują domy, grunt i roślinność. Rzut wysokości dachów, estakad i koron pozwala przybliżyć cienie na powierzchni. Oświetlenie uwzględnia Słońce gry i zaćmienie. Na nocnej wodzie widać przybliżony odblask miasta z planu. W demie pora dnia przestawia Słońce wokół Ziemi tylko na potrzeby porównania.

## Zbliżenia i przelot po dopracowaniu Terra Novy

Elewacje wykorzystują siatkę 4,5 × 3,5 m. Podział na tafle, głębokość wnęk, ruch pozorny wnętrza za szybą, rolety i oświetlenie sal są liczone na powierzchni. Detale mniejsze od piksela przechodzą w średnią barwę. Na dachach są płyty ceramiczne, obróbki, pola fotowoltaiczne i podwyższone rabaty. Pnie rozgałęziają się na konary z osobnymi kępami listowia. Odległy model drzewa ma 64 trójkąty, bliski 464. Oświetlenie pni i koron uwzględnia światło przechodzące przez liście i odbite od chodników.

Po wytyczeniu ulic i działek worker ponownie korzysta z indeksu zajętości. W wolnych miejscach rozmieszcza tarasy połączone chodnikami, ławki, donice, krzewy i drzewa. Bliskie ujęcia pokazują dylatacje i odwodnienia, ślady opon, pasy koszenia i cień przy pniach. Cień kontaktowy korzysta z lokalnego indeksu o rozmiarze 64 KiB powiązanego z widocznymi drzewami.

### Przyczyny skoków CPU

- Przesunięcie kolejności widocznych komórek powodowało kopiowanie dalszej części listy i powtarzanie wysyłki dla atrybutów z przeplotem. Sześć partii korzysta ze wspólnego bufora storage. Numer obiektu w planie prowadzi do jego miejsca w buforze. Przy odejściu serii obiekty z końca zajmują zwolnione miejsca. Po scaleniu sąsiednich zakresów do GPU trafiają zmienione fragmenty.
- Wybór fragmentów samej podłogi tworzył tekstowe klucze i po 20 tys. wpisów opróżniał pamięć wysokości. Obecnie 8191 koszyków po cztery kule widoczności zachowuje pozycje i promienie w podwójnej precyzji. Zajmuje to ok. 1,32 MB po stronie CPU. Podmiana mapy unieważnia całość. W czasie lotu pełny koszyk wymienia po jednej kuli.

### Jak mierzymy skoki

Porównanie dotyczy dwóch wersji tej samej Terra Novy na przekroju cywilnym 9000 × 3500 m. Demo korzysta z Chrome, WebGPU i Core3D w jakości wysokiej przy 1600 × 900. Do pomiaru służą te same ziarno, trajektoria, pora dnia i kolejność kamer. Na każdą wersję przypada 5040 mierzonych klatek. Po ustawieniu każdego kadru pomijamy 40 klatek. Nieruchome ujęcie trwa 180 klatek, a przelot 540. W niskim przelocie kamera przesuwa się o 4 m na klatkę na dystansie 2,16 km. W wysokim przelocie to 8 m na klatkę na dystansie 4,32 km.

CPU obejmuje całą klatkę dema od ustawienia kamery do powrotu z renderowania, w tym aktualizację ringu. GPU to mediana czasu z rozliczonych znaczników Core3D. P95 i p99 pokazują czas, w którym zmieściło się około 95% i 99% próbek. Podajemy czasy w ms, a rozmiar danych we wszystkich wywołaniach `GPUQueue.writeBuffer` całej sceny w MB na klatkę. Strzałka prowadzi od pierwszej Terra Novy do wersji z dopracowanymi zbliżeniami.

### Kolejne przebiegi w jednej sesji Chrome

Wersję sprzed zmian uruchomiono z zachowanej kopii modułów i pliku TN2 przez `HULLFALL_AB_DIR`. Po zamknięciu strony w tej samej sesji Chrome uruchomiono stronę z nowym kodem i nowym plikiem TN2. Oba pomiary korzystają z jednego miejsca w kolejce GPU. Start dema trwał odpowiednio 25,96 i 26,97 s. Pozostałe procesy na komputerze pracowały w tle.

| Przelot | Pora | CPU mediana | CPU p95 | CPU p99 | Ring CPU p95 | GPU | Transfer p95 |
|---|---|---:|---:|---:|---:|---:|---:|
| Nisko | dzień | 1,495 → 1,930 | 3,925 → 4,290 | 5,245 → 5,950 | 1,325 → 1,325 | 1,517 → 1,734 | 2,301 → 0,237 |
| Z wysoka | dzień | 1,175 → 1,790 | 5,980 → 3,620 | 7,325 → 5,075 | 1,860 → 1,105 | 1,625 → 1,748 | 3,518 → 0,226 |
| Nisko | noc | 1,885 → 1,900 | 4,990 → 3,855 | 7,220 → 5,285 | 1,730 → 1,260 | 1,579 → 1,776 | 2,301 → 0,237 |
| Z wysoka | noc | 1,560 → 1,695 | 6,680 → 3,255 | 8,770 → 4,660 | 2,020 → 1,155 | 1,689 → 1,853 | 3,518 → 0,277 |

Po połączeniu wszystkich 2160 klatek przelotu z każdej wersji p95 CPU zmalało z 5,530 do 3,755 ms (o 32%), p99 z 7,680 do 5,190 ms, a czas średni z 2,071 do 2,004 ms. **Mediana CPU wzrosła z 1,475 do 1,805 ms**. Najbardziej poprawił się wysoki lot nocą. Nisko w dzień p95 całej klatki wzrosło, choć p95 aktualizacji ringu pozostało takie samo. Wynik nie gwarantuje płynności wszystkich ujęć na obciążonym komputerze.

W obu zestawach pomiarów p95 transferu spadło z 3,245 do 0,237 MB na klatkę. Klatek z transferem powyżej 1 MB było **370 przed zmianami i 38 po zmianach**. Dla tych samych 370 pozycji kamery wybranych na podstawie poprzedniej wersji mediana CPU w jednej sesji zmniejszyła się z 4,450 do 2,355 ms, a p95 z 7,820 do 4,570 ms. To sprawdzenie miejsc dawnych skoków. Tabela wyżej obejmuje również klatki z małym transferem i nowe skoki.

| Ujęcie nieruchome | Pora | GPU | CPU mediana | CPU p95 | Wywołania | Domy po zmianach |
|---|---|---:|---:|---:|---:|---:|
| Ogród Forum | dzień | 1,366 → 1,576 | 1,465 → 1,705 | 2,370 → 3,310 | 24 → 25 | 5 164 |
| Pierzeja | dzień | 1,751 → 10,112 | 1,375 → 1,890 | 2,330 → 3,800 | 30 → 32 | 8 167 |
| Zielone dachy | dzień | 1,032 → 5,339 | 1,305 → 1,765 | 2,185 → 3,270 | 27 → 28 | 781 |
| Dziedziniec | dzień | 1,126 → 4,618 | 1,350 → 1,725 | 2,545 → 3,445 | 36 → 37 | 1 560 |
| Aleja | dzień | 1,606 → 5,153 | 1,065 → 1,860 | 1,470 → 3,120 | 27 → 28 | 8 518 |
| Forum | dzień | 1,434 → 1,750 | 1,005 → 1,785 | 1,735 → 3,075 | 24 → 25 | 6 229 |
| Nad dachami | dzień | 1,690 → 4,076 | 1,145 → 1,930 | 1,970 → 3,850 | 27 → 28 | 9 036 |
| Z wysokości Atlasa | dzień | 1,532 → 1,656 | 1,225 → 1,715 | 2,030 → 3,540 | 26 → 26 | 13 867 |
| Ogród Forum | noc | 1,412 → 1,607 | 1,245 → 1,790 | 2,185 → 4,515 | 24 → 25 | 5 164 |
| Pierzeja | noc | 2,140 → 8,453 | 1,215 → 1,890 | 2,080 → 3,360 | 32 → 36 | 8 167 |
| Zielone dachy | noc | 1,561 → 4,847 | 1,195 → 1,795 | 1,975 → 3,800 | 27 → 28 | 781 |
| Dziedziniec | noc | 2,740 → 5,463 | 1,595 → 1,915 | 3,310 → 4,235 | 36 → 37 | 1 560 |
| Aleja | noc | 3,276 → 4,284 | 1,490 → 1,575 | 3,070 → 3,250 | 27 → 28 | 8 518 |
| Forum | noc | 1,476 → 1,782 | 1,365 → 1,645 | 2,980 → 3,335 | 24 → 27 | 6 229 |
| Nad dachami | noc | 1,825 → 4,249 | 1,370 → 1,580 | 3,075 → 3,160 | 27 → 28 | 9 036 |
| Z wysokości Atlasa | noc | 1,611 → 1,706 | 1,600 → 1,785 | 3,840 → 3,570 | 26 → 30 | 13 867 |

W przelotach wzrost mediany GPU wyniósł od 0,124 do 0,217 ms. **Budżetu +1 ms GPU nie udało się potwierdzić we wszystkich zbliżeniach.** Największa różnica przypadła na pierzeję w dzień. Rozrzut odczytów dla tego kadru między seriami jest duży. Najbliższe ujęcia zachowują pełną geometrię loggii i koron. Dla słabszych układów kompromisem byłoby wcześniejsze przejście na prostsze korony poza pierwszym rzędem zabudowy. W żadnym z 20 kadrów przyrost mediany liczby wywołań rysowania nie przekroczył czterech. Na końcu każdego ujęcia licznik odrzuceń z powodu rozmiaru puli wynosił zero. Obie wersje w demie zgłosiły zero błędów konsoli i zero synchronicznych kompilacji po rozgrzewce.

Plan obejmuje 2 362 329 elementów gruntu i 1 378 991 drzew oraz krzewów. Spakowane dane, indeks i numery instancji zajmują na CPU 207,9 MB. Wyliczony rozmiar trwałych zasobów miasta na GPU wzrósł z 110,3 do 120,1 MB, bez narzutu sterownika i zasobów przejściowych. Plik TN2 zajmuje 8,38 MB. Generowanie planu po zmianach trwało 8,45 s, a cały start dema z rozgrzewką 26,97 s.

### Wpływ obciążenia komputera

W oddzielnych uruchomieniach rozdzielonych pracą nad kodem start dema trwał 15,62 s przed zmianami i 28,83 s po zmianach. Nawet przy nieruchomej kamerze na wysokości Atlasa dzienne p95 CPU zmieniło się z 1,125 do 2,495 ms. W tym zestawie spadek transferu nie wystarczył do obniżenia p95 całej klatki w trzech z czterech lotów. W nocnym ujęciu pierzei zanotowano też skok mediany GPU z 2,086 do 5,105 ms. Po połączeniu klatek wszystkich przelotów w tych oddzielnych uruchomieniach p95 CPU wzrosło z 2,435 do 2,870 ms. Wynik silnie zależy od warunków pomiaru.

| Przelot | Pora | CPU mediana | CPU p95 | CPU p99 | Ring CPU p95 | GPU | Transfer p95 |
|---|---|---:|---:|---:|---:|---:|---:|
| Nisko | dzień | 0,955 → 1,475 | 2,155 → 2,895 | 2,620 → 4,085 | 0,710 → 0,945 | 1,674 → 1,917 | 2,301 → 0,237 |
| Z wysoka | dzień | 0,820 → 1,325 | 2,945 → 2,750 | 3,895 → 4,180 | 1,175 → 0,870 | 1,648 → 1,748 | 3,518 → 0,226 |
| Nisko | noc | 0,915 → 1,455 | 1,985 → 2,870 | 2,510 → 4,450 | 0,660 → 0,940 | 1,726 → 1,935 | 2,301 → 0,237 |
| Z wysoka | noc | 0,790 → 1,480 | 2,695 → 3,000 | 3,730 → 4,215 | 1,020 → 1,020 | 1,698 → 1,789 | 3,518 → 0,277 |

## Pierwsze porównanie Halo z Terra Novą przed dopracowaniem zbliżeń

`dema/terra-nova.html` korzysta z tego samego ringu i Core3D co gra. Parametry pomiaru to Chrome z WebGPU, 1600 × 900, jakość wysoka, Ziemia z wyłączonym K-7 na przekroju cywilnym, bez samej makiety C, HUD i okrętu. Przebiegi wykonano kolejno, z tym samym ziarnem i tymi samymi kamerami. Na każdy wiersz i wersję przypada 180 klatek po 40 klatkach ustalenia. W przelocie kamera przesuwa się o 8 m na klatkę, łącznie 1440 m. Pozostałe kadry są nieruchome. „Wysokość Atlasa” oznacza kamerę oddaloną o 4830 m od celu na podłodze, pod kątem 41° od pionu. Rzeczywisty widok z okrętem jest w osobnym zrzucie gry.

Strzałka prowadzi od Halo do Terra Novy. GPU to mediana czasu z rozliczonych znaczników Core3D na klatkę. CPU to czas od ustawienia kamery do powrotu z renderowania, bez oczekiwania na następny obraz. P95 to 95. percentyl. Wszystkie czasy podano w ms dla całego dema. Ostatnia kolumna liczy instancje domów w Terra Novie na końcu pomiaru.

| Kadr | Pora | GPU | CPU | CPU p95 | Wywołania | Domy |
|---|---|---:|---:|---:|---:|---:|
| Forum | dzień | 1,983 → 1,405 | 0,700 → 0,710 | 1,075 → 1,035 | 22 → 24 | 6195 |
| Wysokość Atlasa | dzień | 1,835 → 1,520 | 0,605 → 0,615 | 0,895 → 0,940 | 24 → 26 | 13805 |
| Panorama | dzień | 2,249 → 1,622 | 0,705 → 0,675 | 0,950 → 0,900 | 33 → 34 | 8426 |
| Węzeł | dzień | 1,824 → 1,083 | 0,640 → 0,620 | 0,820 → 0,870 | 30 → 31 | 2037 |
| Nabrzeże | dzień | 2,247 → 1,600 | 0,655 → 0,640 | 0,965 → 0,945 | 33 → 35 | 12903 |
| Przelot | dzień | 2,001 → 1,637 | 0,600 → 0,605 | 0,885 → 2,160 | 23 → 25 | 14344 |
| Nad dachami | dzień | 2,074 → 1,679 | 0,630 → 0,625 | 0,810 → 0,880 | 25 → 27 | 8857 |
| Cały obwód | dzień | 0,526 → 0,538 | 0,665 → 0,645 | 0,805 → 1,005 | 29 → 29 | 0 |
| Forum | noc | 2,180 → 1,450 | 0,615 → 0,610 | 0,805 → 0,925 | 22 → 24 | 6195 |
| Wysokość Atlasa | noc | 2,029 → 1,602 | 0,600 → 0,575 | 0,800 → 0,745 | 24 → 26 | 13805 |
| Panorama | noc | 2,595 → 1,687 | 0,710 → 0,665 | 0,905 → 0,850 | 33 → 34 | 8426 |
| Węzeł | noc | 2,143 → 1,302 | 0,645 → 0,630 | 0,845 → 0,980 | 30 → 31 | 2037 |
| Nabrzeże | noc | 2,306 → 1,830 | 0,650 → 0,635 | 0,860 → 0,885 | 33 → 35 | 12903 |
| Przelot | noc | 2,051 → 1,684 | 0,585 → 0,625 | 0,785 → 2,390 | 23 → 25 | 14344 |
| Nad dachami | noc | 2,106 → 1,807 | 0,620 → 0,620 | 0,830 → 0,845 | 25 → 27 | 8857 |
| Cały obwód | noc | 0,524 → 0,530 | 0,635 → 0,625 | 1,030 → 0,960 | 29 → 29 | 0 |

Z wysokości Atlasa w dzień liczba trójkątów całej sceny spadła z 7 306 585 do 2 888 769. Mediana czasu GPU zmalała o 0,315 ms, a czas CPU wzrósł o 0,010 ms. W żadnym z 16 porównań wzrost mediany CPU nie przekroczył 0,040 ms, a przyrost wywołań rysowania nie przekroczył dwóch. Obie wersje miały 0 synchronicznych kompilacji po rozgrzewce i 0 błędów konsoli. W żadnym końcowym kadrze nie odnotowano odrzucenia instancji przez limit puli.

**Koszt przelotu.** W pierwszym porównaniu w nocnym przelocie p95 CPU wzrosło z 0,785 do 2,390 ms. Ten wynik był powodem zmiany buforów. Powyżej są odrębne pomiary obu wersji Terra Novy na dłuższych trasach.

**Pamięć i start pierwszej wersji.** Suma rozmiarów buforów i tekstur miasta z mipmapami to ok. 110,3 MB, w tym 52,4 MB na pole cieni. To wyliczenie dla zasobów Terra Novy przed odjęciem zasobów zastąpionego Halo. Nie uwzględnia narzutu sterownika ani przejściowej pamięci ładowania. Spakowane dane instancji i indeks po stronie CPU zajmują 168,2 MB. Wypiek TN2 na dysku zajmuje 5,57 MB. Planowanie zajęło 4,0 s w workerze, a start dema wraz z rozgrzewką 7,17 s dla Halo i 10,21 s dla Terra Novy. Wynik startu zależy też od buforowania i obciążenia komputera.

## Granice weryfikacji

Przy silnym zbliżeniu widać uproszczenia elewacji, drzew i przybliżonych cieni. Najdalszy poziom jest płaski, a zmiana sylwetki odbywa się skokowo z histerezą. Tory, drogi i stacje są infrastrukturą wizualną bez symulacji przejazdów. Część ulic kończy się przy rezerwacjach i ostrych skarpach. Testy obejmują m.in. skrajne wysokości gruntu, rozłączność działek z drogami na wycinku, przejście przez południk 0, wejścia do kopuł, progi Forum i trzy siatki każdego modelu. Nie dają gwarancji dla każdego detalu na całym obwodzie.

Dwa uruchomienia pełnej gry z poprawioną Terra Novą, stocznią C i Atlasem zakończyły się bez błędów konsoli. Gdy narzędzie po uruchomieniu włączyło tarcze, w obu próbach odnotowano po trzy synchroniczne kompilacje dla `tarczeDawne/poswiata`, `tarczeDawne/plytki` i `tarczeDawne/plytkiDist`. Czas oczekiwania na rozgrzewkę wyniósł 34,68 i 36,89 s przy limicie 30 s. Żaden z raportów nie wskazuje materiałów miasta. Wariant C w grze korzysta z odrębnego wspólnego pokładu o szerokości 3500 m. Przeloty w tabelach dotyczą samej sceny cywilnej bez stoczni, interfejsu i symulacji walki.

Przeszły wszystkie 83 testy obszaru i powiązanych modułów. Pełny przebieg obejmował 6480 testów, z czego 6358 zakończyło się pomyślnie, 115 pominięto, a jeden ma oznaczenie TODO. Sześć błędów dotyczyło odwołania do nieśledzonego testu tunelu R01 w regule stoczni, spisu starszych dem, odłamków kadłuba, dwóch testów wypieku bazy piratów i gazu podczas skoku.

## Odtworzenie

- Demo działa ze spisu dem w grupie „Ringi, porty i budowle”. LPM przesuwa, PPM obraca, kółko przybliża, H chowa panel. Dostępne są te same kadry dzienne i nocne w obu wariantach.
- `node scripts/terra-nova-modele.mjs` odtwarza katalog i wypiek z lokalnych plików `dema/budynki-miasta/tn2/`. Standardowe uruchomienie gry korzysta z gotowego pliku.
- Testy obszaru można uruchomić przez `node --test tests/terraNovaPlan.test.mjs tests/terraNovaGrunt.test.mjs tests/terraNovaModele.test.mjs tests/terraNovaObraz.test.mjs tests/terraNovaDrzewa.test.mjs tests/haloRingTerrainTSL.test.mjs`.
- Pomiar i zrzut przy Atlasie wykonuje się po kolei w PowerShell. Wyniki trafiają do `.tmp/terra-nova/`.

```powershell
$env:HULLFALL_CHROME_MAX='1'
node scripts/webgpu/terra-nova.mjs --out .tmp/terra-nova
$env:HULLFALL_CHROME_MAX='1'
node scripts/webgpu/terra-nova.mjs --tn --ileLot 540 --kadry ogrod,ulica,dachy,skwer,aleja,blisko,tarasy,lotNisko,atlas,lot --out .tmp/terra-nova/zbliżenia
$env:HULLFALL_CHROME_MAX='1'
node scripts/webgpu/gra-zrzuty.mjs --sceny start --query 'miastoTN=tn&stoczniaKlocki=C&podejscieC=AURELIA' --out .tmp/terra-nova/gra
$env:HULLFALL_CHROME_MAX='1'
node scripts/webgpu/gra-zrzuty.mjs --sceny start --query 'miastoTN=tn&stoczniaKlocki=wylaczona' --out .tmp/terra-nova/gra-k7
```
