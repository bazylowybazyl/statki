# Planeta 21 i chmury w locie Atlasa

Pomiar z 20 grudnia 2026 w `gra.html`. Chrome z WebGPU, bez VSync, bufor 2386 × 1220. Sprzęt podany przez gracza to RTX 5080 i Ryzen 7 7800X3D. Obie wersje korzystają z tej samej gry. W próbie odniesienia Vite podaje zachowane moduły planety sprzed przebudowy chmur. To wersja wcześniejsza niż zapis `cd729e3c`, który zawiera już większość optymalizacji.

## Zejście na sterach

Atlas schodzi z 112 km nad poziomem morza do 3,45 km nad poziomem morza, tuż nad granią. Zegar chmur startuje od zera i biegnie z symulacją. Z opóźnionych znaczników GPU bierzemy sumę rysowania i obliczeń **dla tej samej klatki**. Łącznie 1314 pomiarów przed zmianą i 2374 po niej. W ostatnim paśmie nie ma lotu poniżej grani.

| Wysokość n.p.m. | Mediana przed → po | P95 przed → po |
| --- | ---: | ---: |
| 112–85 km | 14,32 → 4,71 ms | 15,13 → 5,27 ms |
| 85–40 km | 14,71 → 5,19 ms | 15,97 → 6,00 ms |
| 40–12 km | 8,15 → 4,45 ms | 10,31 → 5,40 ms |
| 12–3,45 km | 3,03 → 2,41 ms | 8,18 → 4,60 ms |

Przy krótszej kolejce w oddzielnej próbie nad pasmem 85–40 km było 13,39 ms przed przebudową i 5,63 ms po wydzieleniu materiału głębi. Różnice rzędu setnych ms między przebiegami nie wystarczają do oceny małych zmian. W głównej próbie w paśmie 6–5,5 km było 3,25 → 2,73 ms (po 42 odczyty), w poprzedniej 2,76 → 2,50 ms.

Sprawdziliśmy też wpływ obciążenia inną pracą na tej samej karcie. W trakcie pracy Blendera zajętość pamięci GPU całego systemu zbliżyła się do 15 GB. Na wysokości 85–40 km mediana wyniosła 6,36 ms, a P95 10,97 ms. Od 12 km do grani było to 6,80 i 21,72 ms. Tego przebiegu nie łączymy z wynikami porównania.

## Widoki ze stałą pogodą

W ujęciach kontrolnych podajemy sumę median rysowania i obliczeń. FPS pochodzi z czasu ukończenia serii 96 klatek po rozgrzewce. Ostatnia kolumna pokazuje tę samą scenę po optymalizacji z wyłączonymi chmurami. Przy całkowitym zachmurzeniu wyłączenie może podnieść koszt rysowania gruntu, bo widać większy obszar. Różnica określa wpływ na całą klatkę.

| Kadr | GPU przed → po | FPS przed → po | GPU po bez chmur |
| --- | ---: | ---: | ---: |
| Podejście, 82,6 km | 13,21 → 5,05 ms | 72 → 189 | 3,03 ms |
| Góry, 60 km | 13,28 → 5,02 ms | 73 → 190 | 2,23 ms |
| Widok z boku, 82,6 km | 7,74 → 3,02 ms | 120 → 302 | 1,50 ms |
| Góry, 12 km | 7,69 → 4,70 ms | 129 → 207 | 2,30 ms |
| Horyzont, 4,1 km | 10,96 → 5,07 ms | 90 → 192 | 1,89 ms |
| Dolina, 4,2 km | 6,14 → 4,30 ms | 154 → 212 | 2,43 ms |
| Wewnątrz ławicy, 4,5 km | 2,58 → 2,01 ms | 363 → 424 | 2,28 ms |
| Pod chmurami, 420 m | 6,62 → 4,82 ms | 144 → 200 | 1,70 ms |
| Las, 420 m | 4,05 → 3,42 ms | 231 → 251 | 2,01 ms |

W najcięższych kadrach chmury nadal dodają około 3,1–3,2 ms. Przy 240 Hz na całą klatkę jest 4,17 ms. Nad górami tego budżetu nie utrzymujemy.

Przy powtórzeniu trasy z wyzerowanym przesunięciem celu kamery w paśmie 85–40 km mediana wyniosła 13,09 → 5,04 ms, a P95 13,93 → 6,04 ms. Podczas powtórki po zmianach w 77 odczytach obciążenia co sekundę od pierwszego mierzonego ujęcia do końca lotu nie było procesu Blendera.

## Kosmos

Od 120 km nad poziomem morza działa osobny widok przelotu. Każda seria obejmuje 960 klatek gry. Różnicę kosztu mierzymy przez włączenie i wyłączenie Planety 21 w tym samym ujęciu. Średni FPS dotyczy wersji z planetą. Zależy również od obciążenia procesora.

| Widok | Średni FPS | Mediana GPU | P95 GPU | Przyrost mediany z planetą |
| --- | ---: | ---: | ---: | ---: |
| Cały glob | 595 | 1,36 ms | 1,70 ms | 0,53 ms |
| Pas asteroid | 404 | 2,25 ms | 2,59 ms | 0,50 ms |
| Przy Ziemi | 252 | 2,18 ms | 2,49 ms | 0,02 ms |

## Przejście między planetami

W próbie z nawigacją TRAVEL TO Atlas wystartował przy Ziemi, doleciał do Planety 21, przeszedł na stery ręczne i wrócił na Ziemię. W kadrze przelotu 104 m nad gruntem (275 m n.p.m.) mediana GPU wyniosła 3,85 ms, P95 4,31 ms. Przy powrocie ponad atmosferę na 142,5 km mediana wyniosła 1,24 ms. Trasa nie wymusiła kompilacji nowych potoków w trakcie gry.

## Szeroki ekran 5120 × 1440

Na szerokim ekranie uruchomiliśmy każdą połowę porównania kosmosu w osobnym procesie Chrome. W pierwszej próbie z przeładowaniem strony zużycie pamięci GPU pod koniec drugiej serii osiągnęło 15,3 GB, a P95 przy wyłączonej planecie przekroczył 9 ms w każdym ujęciu. Tej próby nie wliczamy do tabeli.

| Widok | FPS z planetą / bez | Mediana GPU z planetą / bez | P95 GPU z planetą / bez |
| --- | ---: | ---: | ---: |
| Cały glob | 296 / 413 | 1,89 / 1,61 ms | 1,93 / 2,47 ms |
| Pas asteroid | 251 / 265 | 3,42 / 3,46 ms | 4,03 / 3,99 ms |
| Przy Ziemi | 182 / 207 | 4,39 / 4,60 ms | 4,78 / 5,57 ms |

Pomiary rozdzielała kolejka do GPU. Różnice rzędu 0,04 ms i niższa mediana z włączoną planetą przy Ziemi mieszczą się w zmienności pomiaru. Sama mediana GPU przy Ziemi przekracza budżet 240 Hz w obu wariantach. W dodatkowej serii z planetą pełny glob miał 343 FPS, pas 245 FPS, okolica Ziemi 212 FPS.

W atmosferze bufor obejmuje 2,53 razy więcej pikseli niż w głównej próbie. Ze względu na proporcje ekranu obejmuje też większy obszar w poziomie. Podejście na 82,6 km kosztowało 12,88 ms z chmurami i 6,68 ms bez nich. Na 60 km było to 12,90 i 4,08 ms, nad horyzontem 11,30 i 3,36 ms. To odpowiednio 75, 77 i 85 FPS przy włączonych chmurach.

## Co chroni obraz

- Jedna głębia w bieżącej klatce wyznacza koniec promieni na terenie. Oba materiały korzystają z tych samych fal, siatki i pozycji wierzchołków. W przebiegu głębi odpada wyliczanie normalnych i cieni zboczy.
- Światło wewnątrz gęstej chmury jest liczone na siatce zakotwiczonej w świecie. Na ostrych krawędziach, w prześwitach i pod Słońce zostaje dokładny marsz. Karta sama zbiera promienie do ponownego przeliczenia w pełnej rozdzielczości.
- Zachowaliśmy liczbę próbek smug i kolejność ich sumowania. Cztery niezależne odczyty w jednym obiegu dały taki sam obraz. W prototypie z historią klatek przy obrocie kamery zostawały smugi. Zrezygnowaliśmy z tej metody i z rozmycia cieni na półrozdzielczej siatce.
- Karta pomija cień tylko pod jasną, nieprzejrzystą chmurą, gdy materiał podłoża już nic nie wniesie. Woda w zasięgu refleksu nadal liczy cień. W 19 ujęciach samej planety obrazy z tym warunkiem i bez niego były identyczne. W grze z MSAA cień i barwa chmury trafiają teraz po tej samej stronie grani. W 99,9% pikseli różnica po tej zmianie wynosiła najwyżej 1/255.

## Jakość w ruchu

Pomiar samego przyspieszenia i pomiar zmian w próbkowaniu odpowiadają na różne pytania. Najpierw porównaliśmy nowy sposób rysowania z pierwotnym obrazem. Potem celowo zmieniliśmy próbkowanie w miejscach, w których widać było pasy. Tam punktem odniesienia jest bardziej kosztowny obraz z gęstszym krokiem.

**Przyspieszenie przed korektą pasów.** W 19 parach zatrzymanych ujęć porównaliśmy tło po bokach kadłuba, pomijając obszary ruchomych wskaźników. Dla każdego piksela bierzemy największą różnicę kanału RGB. W 18 ujęciach 99,9% pikseli różniło się o najwyżej 1/255, w bocznym widoku o najwyżej 2/255. Pojedyncze próbki na graniach przy MSAA nadal różniły się mocniej, do 42/255.

Sprawdziliśmy też 132 pary pełnych klatek samej planety. Sześć odcinków po dziesięć pozycji kamery pochodzi z zejścia nad górami. Dziewięć obrotów ma po osiem klatek z krokiem 0,45°. W każdej sekwencji 99,9% pikseli różniło się najwyżej o 1/255, a zmiana między kolejnymi klatkami odbiegała od pierwowzoru najwyżej o 2/255 dla 99,9% pikseli. Próby samej planety pomijają kadłub, interfejs, MSAA i końcową obróbkę obrazu gry.

**Ukośne spojrzenie z góry.** Osiem próbek na cały odcinek rozdzielało brzeg ławicy na poziome plastry. Atlas dobiera teraz krok z długości całej powłoki, maksymalnie 40 próbek na grupę 2 × 2. Liczymy łączną przepuszczalność i położenie widocznej masy, a jej oświetlenie w każdym pikselu. W widoku z boku na wysokości ok. 83 km dla dróg długości 22–56 km średni błąd jasności względem wzorca liczonego do 120 próbek na piksel spadł z 6,22 do 0,65 w skali 0–255. P99 spadł z 63 do 9. Jasność w tym pomiarze to 0,3 R + 0,5 G + 0,2 B.

**Horyzont w warstwie.** Przy niskiej kamerze na bokach kłębów było widać ukośne prążki. Sąsiednie promienie dostają przesunięcie o ¼ kroku w przeciwnych kierunkach. Łączymy obie fazy w wolnym wtedy buforze górnego piętra. Na ostrym brzegu dokładny promień może podzielić dalsze komórki. Teren zachowuje własną granicę. W ujęciu na 4,1 km średni błąd kanału RGB względem czterokrotnie gęstszego wzorca spadł z 0,486 do 0,146 na 255. Odsetek pikseli z różnicą ponad 8/255 w co najmniej jednym kanale spadł z 2,52% do 0,036%. W tym kadrze korekta kosztowała dodatkowe 0,23 ms przy rysowaniu samej planety.

W tabeli mierzymy zgodność ruchu. Dla każdego piksela porównujemy zmianę koloru między kolejnymi klatkami z taką samą zmianą we wzorcu. Bierzemy największy błąd kanału RGB i uśredniamy po obrazie oraz siedmiu przejściach podczas obrotu. Mniejszy wynik oznacza większą zgodność z ruchem we wzorcu.

| Widok | Wzorzec | Przed korektą | Po korekcie |
| --- | --- | ---: | ---: |
| Bok ławicy z góry | do 120 próbek | 4,32 | 0,67 |
| Podejście nad górami | do 120 próbek | 4,17 | 0,93 |
| Góry z 60 km | do 120 próbek | 3,49 | 0,83 |
| Horyzont | krok 4× krótszy | 0,85 | 0,30 |
| Dalekie kłęby | krok 4× krótszy | 0,70 | 0,32 |
| Niski lot | krok 4× krótszy | 0,56 | 0,22 |
| Dolina | krok 4× krótszy | 0,56 | 0,30 |
| W kierunku Słońca | krok 4× krótszy | 0,46 | 0,17 |
| Wewnątrz ławicy | krok 4× krótszy | 0,95 | 0,81 |
| Nad stokiem | krok 4× krótszy | 1,28 | 1,14 |
| Góry z 12 km | krok 4× krótszy | 1,40 | 1,31 |

W dodatkowej próbie kamera zeszła po trasie Atlasa. W każdym z sześciu odcinków po dziesięć klatek błąd ruchu względem gęstszego wzorca zmalał. Na 6,1 km średnia różnica spadła z 1,24 do 0,98 na 255, a udział różnic powyżej 8/255 spadł z 0,88% do 0,10%. Na 9 km średnia spadła z 1,48 do 1,35.

Po obrocie kamery o 23°, zmianie rozmiaru bufora na nieparzysty i powrocie przywróciliśmy także początkową pogodę. W dziewięciu z dziesięciu ujęć porównywane obszary wróciły co do piksela. Nad lasem 60 z 615 978 pikseli różniło się o więcej niż 2/255. Podobne odchylenia widać na roślinności po wyłączeniu chmur.

**Ograniczenia.** Przy przesuwaniu rzutu kamery o dokładnie dwa piksele zamieniają się fazy. Na horyzoncie przy tym samym promieniu w świecie P99,9 różnicy wzrosło z 0 do 2/255. Przy przesunięciu o jeden piksel spadło z 3 do 1/255. W ośmiu ujęciach i pięciu przesunięciach na ujęcie P99,9 nie przekroczyło 3/255. Pozostają pojedyncze większe różnice, zwłaszcza w prześwitach i na styku z górą.

## Powtórzenie pomiarów bieżącej wersji

Przebiegi wykonuj kolejno. Wspólna kolejka przeglądarek ogranicza zajęcie GPU. Dla każdego przebiegu użyj oddzielnego katalogu wyjściowego.

```powershell
$env:HULLFALL_CHROME_MAX='1'
node scripts/webgpu/atlas-planeta21.mjs --width 2386 --height 1220 --chmury --kontrola --gory --lot --out .tmp/atlas-gory
node scripts/webgpu/atlas-planeta21.mjs --width 2386 --height 1220 --chmury --ruch --rozmiar --lot --out .tmp/atlas-obrot
node scripts/webgpu/atlas-planeta21.mjs --width 2386 --height 1220 --kosmos --out .tmp/atlas-kosmos
node scripts/webgpu/atlas-planeta21.mjs --width 2386 --height 1220 --podroz --lot --powrot --out .tmp/atlas-podroz
```

Plik `wynik.json` zawiera dane ujęć i pasm wysokości, a `zejscie.json` pary wysokości i czasu GPU. W raporcie klatek kontrolnych zapisujemy pozycję oka, kąt, azymut i zoom. Przy porównywaniu obrazów sprawdzamy zgodność pozycji oka, bo tryb wolny domyślnie przejmuje przesunięcie środka kadru z gry. Narzędzie zeruje to przesunięcie i odrzuca ujęcie, jeśli w trakcie pomiaru środek się zmienił. Flaga `--kontrola` wyłącza chmury w dodatkowym pomiarze każdego ujęcia. Do porównania dwóch zmian kodu wykonaj taki sam przebieg na każdej z nich.
