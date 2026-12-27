# Las na planetach HULLFALL a SmartImposter WebGPU

Analiza z 27.12.2026. **Najwięcej możemy zyskać na oświetleniu lasu i przejściu od pojedynczych drzew do pokrycia terenu.**
Zostawiłbym obecne modele z bliska, siew na sferze oraz las w materiale gruntu. Na Planecie 21
warto osobno sprawdzić jakość cieni i koszt dalekich obrazków. Pełny marsz przez głębię każdego drzewa
ma u nas wąskie zastosowanie. Pierwsza część opisuje stan przed próbą. Na końcu jest
[wariant w grze i porównanie](#wariant-przestrzenny-na-planecie-21).

## Jak autor rysuje las

Przejrzałem [wersję a7097fd7](https://github.com/SamG-Coder/SmartImposter-WebGPU/tree/a7097fd7947a1d15a3873a9575be92decb92c033)
i [kolejność etapów w Rust](https://github.com/SamG-Coder/SmartImposter-WebGPU/blob/a7097fd7947a1d15a3873a9575be92decb92c033/harness/src/techniques/tz_forest.rs#L912-L1037).
Rust skompilowany do WASM steruje WebGPU przez wgpu. Wersja przeglądarkowa odtwarza wygląd
referencyjnego renderera Vulkan bez sprzętowego śledzenia promieni.

1. **Blisko** widać siatki z uproszczonymi gałęziami i liśćmi. Środek przejścia wypada nominalnie
   przy 50 m, z pasem 12 m i korektą na odmianę. Model i jego zastępnik korzystają z tego samego
   losowania dla danego piksela, drzewa i klatki. Każdy zajmuje swoją część próbek.
2. **Pośrodku** drzewo ma 144 widoki z półsfery. Dla promienia przez piksel shader wybiera jeden
   z trzech sąsiednich widoków z wagami zależnymi od kąta. Na ekran trafia obudowa drzewa, od 192 m
   wystarcza prostokąt. [Shader korony](https://github.com/SamG-Coder/SmartImposter-WebGPU/blob/a7097fd7947a1d15a3873a9575be92decb92c033/harness/src/techniques/forest/march.wgsl#L198-L334)
   szuka pierwszego trafienia w cienką warstwę wyznaczoną przez głębię i pokrycie. Planuje 6–40 kroków,
   przycina odcinek do widocznej części widoku i doprecyzowuje wejście przez sześć podziałów przedziału.
   Z trafienia pobiera kolor, normalną i dane o widoczności. Zapisuje głębię trafienia, więc korony
   mogą się częściowo zasłaniać, a przy ruchu kamery widać paralaksę. Cztery grupy odległości
   z kopią głębi pozwalają pominąć kosztowne szukanie za bliższymi drzewami.
3. **W oddali** drzewo przechodzi w punkt, gdy kadr korony zajmuje na ekranie około 2 px szerokości.
   Próg różni się o ±25% między drzewami. GPU odrzuca niewidoczne kafle 256 m. Dwa przebiegi operacji atomowych wybierają
   głębię, potem drzewo dla piksela. Rekord 8 B dotyczy tej reprezentacji. Te same rośliny mają
   dodatkowe dane do cieni i pozostałych odległości. [Opis przejścia i ograniczeń](https://github.com/SamG-Coder/SmartImposter-WebGPU/blob/a7097fd7947a1d15a3873a9575be92decb92c033/RESULTS-combined.md#L274-L325).
4. **Światło** jest liczone raz dla widocznej powierzchni. Wszystkie trzy etapy zapisują wspólną
   głębię i cztery tekstury cech powierzchni (G-buffer). [Etap światła](https://github.com/SamG-Coder/SmartImposter-WebGPU/blob/a7097fd7947a1d15a3873a9575be92decb92c033/harness/src/techniques/forest/light.wgsl)
   szuka po drodze do Słońca drzew w siatce o komórkach 8 m. Sprawdza je na widokach od strony
   Słońca. Osobno szacuje, ile rozproszonego światła nieba dochodzi do gruntu przez prześwity
   między koronami. W końcowej konfiguracji bezpośredni cień jest śledzony przez cały las.
   Uśrednianie kolejnych klatek (TAA w ruchu) ogranicza szum losowania.

### Co kosztuje u autora

[Pomiary autora](https://github.com/SamG-Coder/SmartImposter-WebGPU/blob/a7097fd7947a1d15a3873a9575be92decb92c033/RESULTS-combined.md#L46-L70)
na RTX 5080, Edge 158, 1920 × 1080, 15,93 mln drzew w scenie. W ujęciu z 700 m marsz przez
korony zajmuje 5,41 ms, światło 4,34 ms, dalekie punkty 0,77 ms, cała klatka GPU 11,18 ms.
Na trasie kamery 95. percentyl wynosi 15,14 ms. Demo ma uproszczony grunt i pomija bliską trawę.
To inny kadr, gęstość, zakres efektów i sposób mierzenia niż w grze. Wynik nie wyznacza FPS HULLFALL.

[Szacunek pamięci GPU](https://github.com/SamG-Coder/SmartImposter-WebGPU/blob/a7097fd7947a1d15a3873a9575be92decb92c033/RESULTS-combined.md#L195-L215)
wynosi 1,8–2,7 GB zależnie od sceny, w tym 715 MB atlasów i 773 MB bliskich siatek z materiałami.
Przy 16 mln drzew największy pojedynczy bufor ma 386 MB. To osobny koszt względem
[celu 7 GB RAM dla procesów gry](PAMIEC-karty-2026-12-25.md). Rozmiar pobieranej paczki też nie mierzy zajętości karty.

Autor [obejmuje licencją MIT kod](https://github.com/SamG-Coder/SmartImposter-WebGPU#credits-and-licence).
Modele Quixel, wypieczone dane roślin i zdjęcia z dema są wyłączone. Do prób wystarczą własne
modele i [eksporter z Blendera](../../scripts/blender/las_buk.py). Przy przenoszeniu kodu z repozytorium trzeba zachować jego informację o prawach i licencję.

## Co już robi HULLFALL

W grze [gęsty las](../../dema/planeta-seamless/gestyLas.js) jest ładowany dla
[Planety 21](../../src/gra/planeta21/obraz.js). W F2 odpowiada mu „Las na Planecie 21” → „Gęsty”.
Inne światy mogą korzystać z tego samego mechanizmu po dobraniu profilu roślin i zgodnych masek biomu.

| Odległość od oka przy pełnym zasięgu | Działanie gry |
|---|---|
| Do ok. 100 m | Najdokładniejsze grupy liści i kory. |
| Do 1,24–1,62 km | GPU dobiera grupy według błędu ekranowego i zapisuje pośrednie polecenia rysowania. Przejście rozkłada się na różne odległości dla różnych drzew. |
| Do 4,76–6,90 km | Drzewo ma jeden prostokąt obrócony ku kamerze. Zestaw to 3 odmiany × 8 azymutów × 3 elewacje po 128 × 128 px, kolor z pokryciem i normalne. Głębia odpowiada płaszczyźnie. |
| Od 4,76 km | [Dalekie korony](../../dema/planeta-seamless/dalekiLas.js) pojawiają się w materiale gruntu. Promień sprawdza elipsoidy w maksymalnie ośmiu kolumnach. Gdy piksel obejmuje wiele pni, pozostaje statystyczna średnia. |

[Okna płatów](../../dema/planeta-seamless/oknoPlatow.js) przesuwają się po sferze i zachowują początek
każdego płatu w podwójnej precyzji. Jeden opis zagajnika ma 32 B i odtwarza do 42 pni z wzoru i ziarna.
Tablica wejściowa okna obrazków ma 19² × 13² miejsc, czyli 1,86 MiB. To sam opis zagajników, bez list GPU,
bliskich drzew, tekstur i cieni. Globalna lista pni dla całej planety byłaby zbędna.

### Wielkość na ekranie

Przy [pionowym polu widzenia 50°](../../src/gra/kamera.js) i koronie o średnicy 11,8 m
z modelu dalekiego lasu szerokość w środku ekranu to w przybliżeniu
`11,8 × wysokość bufora / (2 × tan(25°) × odległość w m)`. Tabela dotyczy odległości do drzewa,
która przy patrzeniu pod kątem może być znacznie większa od wysokości lotu.

| Odległość | 1080p | 1440p | 2160p |
|---|---:|---:|---:|
| 300 m | 45,5 px | 60,7 px | 91,1 px |
| 1,24 km | 11,0 px | 14,7 px | 22,0 px |
| 1,62 km | 8,4 px | 11,2 px | 16,9 px |
| 4,76 km | 2,9 px | 3,8 px | 5,7 px |
| 6,90 km | 2,0 px | 2,6 px | 4,0 px |
| 100 km | 0,14 px | 0,18 px | 0,27 px |

Przy 1080p w miejscu, w którym autor zaczyna rysować punkty, gra już oddaje większość pracy gruntowi.
To podobna skala wizualna. Autor mierzy pełny kadr korony, u nas przyjęta jest średnica elipsoidy.
Na najlżejszym [stopniu płynności](../../src/gra/planeta21/plynnosc.js) modele ustępują obrazkom
przy 55% zwykłego zasięgu. Tam oraz przy 4K głębia w obrazku ma więcej szans poprawić wygląd.

## Pomiar obecnej gry

Chrome z WebGPU na komputerze z RTX 5080, 1920 × 1080, maksymalna jakość gruntu i chmur,
gęsty las i nowa trawa. [Narzędzie projektu](../../scripts/webgpu/las21-gra.mjs) zmienia widoczność
siatek w tym samym ujęciu na pauzie. W pełnej grze gracz i HUD są ukryci. W każdym ujęciu i wariancie
raport zawiera 20 ważnych odczytów GPU. Poniżej mediany całej klatki GPU w ms.

| Wysokość oka | Pełna gra | Bez modeli drzew 3D | Bez obrazków drzew | Różnica po ukryciu obrazków |
|---|---:|---:|---:|---:|
| 25 m, nad koronami | 5,89 | 6,02 | 4,68 | 1,21 |
| 300 m, ukośnie nad lasem | 5,78 | 5,54 | 4,48 | 1,30 |
| 2 km, z góry | 4,94 | 4,92 | 3,99 | 0,95 |

Na lekkiej stronie planety różnice po ukryciu obrazków wyniosły odpowiednio 0,70 / 1,05 / 0,75 ms.
Oba przebiegi zakończyły się bez błędów i bez synchronicznej kompilacji w sprawdzanych kadrach.
Ukrycie siatki zostawia aktywne obliczenia wyboru roślin, cienie i część lasu w gruncie. Zmienia też
zasłanianie dalszych pikseli. Różnic nie można sumować ani traktować jako gwarantowanych oszczędności.
Przy 25 m po ukryciu bliskich drzew mediana lekko wzrosła. Pomiar nie rozdziela wpływu odsłonięcia dalszego planu od szumu.

Poniższe polecenie powtarza pomiar w grze. W drugim przebiegu na lekkiej stronie należy pominąć `--gra` i zmienić katalog wyników.

```powershell
node scripts/webgpu/las21-gra.mjs --gra --las gesty --pomiar --czesci --kadry korony,las300,wys2000 --width 1920 --height 1080 --out .tmp/las-impostor-analiza-gra-1080
```

## Próby w kolejności, w której warto je wykonać

1. **Światło i prześwity.** Dziś [mapa pokrycia](../../dema/planeta-seamless/roslinnosc.js) łączy
   zacienienie pod koroną z przesuniętym cieniem słonecznym. [Grunt](../../dema/planeta-seamless/planeta.js)
   przyciemnia tą sumą zarówno niebo, jak i Słońce. Rozdzielić oba składniki. Bezpośrednie światło
   zależy od kierunku Słońca, a światło nieba od prześwitów. Wykorzystać istniejące mapy bliskich koron
   i dalekich zagajników. Sprawdzić również kierunkowe przyciemnienie koron na skraju polany.
   Wzorem jest [model autora](https://github.com/SamG-Coder/SmartImposter-WebGPU/blob/a7097fd7947a1d15a3873a9575be92decb92c033/RESULTS-canopy.md),
   a u nas jest już analogiczny wzór wykładniczy na widoczność lasu w kierunku oka.
   Nie mnożyć po raz drugi tego samego cienia.

   Dla [naszego atlasu](../../assets/las/obrazki.png) zmierzyłem średnie pole rzutu drzewa przy skali 1.
   Dla każdej klatki suma kanału alfa w zakresie 0–1 razy `(bok / 128)²` z [opisu buka](../../assets/las/buk.json),
   potem średnia dla 24 widoków na każdej elewacji. Wynik to **100,6 / 109,1 / 116,5 m²** dla 20° / 50° / 80°.
   To punkt wyjścia do oszacowania szansy prześwitu z gęstości pni i kwadratu skali drzew.
   Wartości obejmują pnie, a nakładanie się koron i filtrowanie tekstur wymagają porównania w grze.
2. **Koszt małych obrazków.** Spróbować wcześniej przekazywać małe korony do gruntu na podstawie
   ich rozmiaru w pikselach. Zacząć od porównania pasma 2–3 px z obecnym. Zmieniać wspólnie
   odsiew zagajników, udział obrazków i udział koron w gruncie. Użyć stałego ziarna i istniejącego
   `pxNaM`. Grunt zna statystykę zagajnika, więc na granicy musi zgadzać się średnie pokrycie i jasność.
   Zachować obrazki na tle nieba i przy krawędzi polany, gdzie materiał gruntu nie może wystawić gałęzi
   ponad grzbiet. Sprawdzić, czy dodatkowa praca gruntu nie pochłania oszczędności.
3. **Paralaksa tylko przy dużych obrazkach.** Jeśli w ruchu widać obrót płaszczyzny lub skoki widoków,
   przetestować na jednej odmianie buka dodatkowy wypiek głębi i krótką korektę współrzędnych próbki.
   Wstępny próg testu to 12–16 px. Samo przesunięcie próbki nie naprawi wzajemnego zasłaniania.
   Pełne rozwiązanie wymaga zgodnego zapisu głębi oraz użycia miejsca trafienia dla chmur, mgły i świateł walki.
   Osobna mapa R8 dla obecnych 72 widoków zajęłaby ok. 1,5 MiB z mipmapami. To szacunek wielkości,
   precyzję i filtrowanie trzeba sprawdzić. Losowanie widoku co klatkę bez odpowiednika TAA grozi migotaniem.

Wszystkie próby można przeprowadzić w istniejącym Core3D i TSL, z rozgrzewką oraz tymczasową opcją w F2.
Wspólne dla planet powinny być okna, dobór szczegółowości i oświetlenie. Dla każdego biomu osobno
potrzebne są modele, rozkład wysokości i warunki wzrostu zgodne z mapą z orbity. Trzeba zachować wyłączenia
dla wody, śniegu, stromych stoków i lądowisk oraz ograniczać aktywne dane do okolicy kamery.

**Kryterium wyboru** to porównanie w tych samych kadrach przy wysokim i niskim Słońcu oraz w locie
nad polaną, rzeką i grzbietem. Oceniać zmianę jasności, migotanie i linię końca drzew w 1080p i 4K,
czas GPU całej klatki, pamięć i liczbę kompilacji w locie. Dopiero gdy problem pozostaje na sylwetkach
dalekich grzbietów, warto wypróbować punkty GPU dla samych tych fragmentów.

## Wariant przestrzenny na Planecie 21

1. W F2 wybierz „Układ Słoneczny” → „Dawny · małe planety” i „Lot planetarny” → „Planeta 21 · 400 m nad lasem”.
   Kliknij „Zastosuj wszystkie”. F9 powtarza start nad bukami obok polany.
2. W F2 przełączaj „Las na Planecie 21” między „Gęsty” i „Przestrzenny · głębia i cienie”. Działa na żywo.
   Domyślny pozostaje „Gęsty”. Przy porównywaniu ustaw „Płynność nad planetą” → „Pełna ostrość”,
   żeby automat nie zmieniał zasięgu modeli między próbami.
3. Nisko nad koronami porównaj nasłonecznione czubki i dolne piętra gałęzi. Z wysoka patrz na prześwity
   na skraju polany i na nakładanie się koron przy ruchu kamery. Najdalsze połacie pozostają wspólne.

Wariant wykorzystuje własne modele buków, ich rozmieszczenie i istniejącą scenę Core3D. Całość powstała
w TSL. Z pomysłów SmartImposter wykorzystujemy głębię widoku korony i osobne liczenie dostępu do światła
nieba i Słońca. Uproszczenia pozwalają zachować ten sam siew, bliskie modele, mgłę, chmury i światła walki.

- [Wypiek głębi](../../scripts/las-glebia.mjs) rzutuje najdokładniejsze grupy z `buk.bin`, uwzględniając
  wycięte liście. 72 widoki po 64 × 64 piksele trafiają do `assets/las/glebia.bin` (R8, 288 KiB,
  około 384 KiB z mipmapami). Po zmianie geometrii lub atlasu uruchom `node scripts/las-glebia.mjs`.
- [Shader koron](../../dema/planeta-seamless/gestyLas.js) bierze pierwszy odczyt głębi do przesunięcia
  próbki względem kąta kamery. Drugi odczyt wyznacza miejsce trafienia i głębię w buforze sceny.
  To przybliżenie z jednego widoku. Na obrysach i w głębokich prześwitach mogą zostać skoki przy zmianie kąta.
- Dla całego zagajnika karta szacuje wielkość kadru buka o boku 20 m. Poniżej 8 px korzysta z płaskich
  obrazków, między 8 a 12 px płynnie zmienia siłę efektu. Przy 1080p i pionowym kącie 50° odpowiada to
  odległości ok. 2,90–1,93 km. Oba rodzaje obrazków wypełniają wspólny bufor od przeciwnych końców.
  Osobne polecenia rysowania zachowują wczesny test głębi dla odległych drzew.
- Bliskie buki sprawdzają w [mapie koron](../../dema/planeta-seamless/roslinnosc.js) dwa punkty w stronę
  Słońca, raz na drzewo. Osłonięcie niższych gałęzi zależy od ich wysokości i strony korony.
  Dalej liczy się średnie zagęszczenie drzew. Grunt ocenia osobno prześwit w górę i w stronę Słońca.
  Zasłanianie jest przybliżone, bez śledzenia promieni przez każdą gałąź.

### Porównanie w grze po optymalizacji

Chrome z WebGPU, RTX 5080, 1920 × 1080, pełna ostrość, nowa trawa i chmury. Narzędzie sprawdziło
start z okrętem, potem ukryło okręt i HUD. Kamera, czas pogody i położenie drzew w każdej parze
pozostały stałe. W każdej rundzie warianty zamieniały się kolejnością. Druga seria zaczęła się od
„Przestrzennego” i miała inną kolejność ujęć. Łącznie 104 odczyty na wariant w każdym ujęciu.
W żadnej serii nie było błędów ani synchronicznych kompilacji w sprawdzanych klatkach.

Tabela podaje mediany czasu GPU **całej klatki** w ms. Wartości w dwóch pierwszych kolumnach
pomiarów są zapisane w kolejności „Gęsty” → „Przestrzenny”. Różnica dotyczy drugiej, dłuższej serii.
Ostatnia kolumna podaje liczbę zagajników z głębią wśród wszystkich zagajników rysowanych obrazkami,
odczytaną z bufora poleceń GPU poza pomiarem czasu. W obu wariantach karta rysowała tyle samo zagajników.

| Widok | Seria 1, po 40 próbek | Seria 2, po 64 próbki | Różnica w serii 2 | Z głębią / razem |
|---|---:|---:|---:|---:|
| Skraj łąki, 2 m | 6,00 → 6,44 | 5,43 → 5,48 | +0,05 | 1028 / 6505 |
| Nad koronami, 25 m | 7,05 → 6,91 | 6,23 → 6,26 | +0,03 | 1325 / 8353 |
| Nad polaną, 120 m | 5,71 → 5,70 | 5,11 → 5,26 | +0,15 | 1030 / 6472 |
| Nad lasem, 300 m | 6,45 → 5,79 | 5,90 → 5,76 | −0,14 | 1335 / 8327 |
| Panorama, 2 km | 5,85 → 4,77 | 5,09 → 4,79 | −0,30 | 315 / 8250 |

W tych ujęciach dodatkowy koszt zmieścił się w zakładanej rezerwie 1–2 ms. Największy wzrost
mediany wyniósł 0,44 ms na skraju łąki w pierwszej serii. Rozrzut między seriami jest miejscami większy
od różnicy wariantów, więc trudno tu wnioskować o stałym przyspieszeniu. W drugiej serii 95. percentyl
nad koronami wyniósł 6,62 → 6,71 ms. To czasy GPU w zatrzymanym ujęciu. W locie dochodzi koszt siewu,
fizyki i okrętu. Przy wyższej rozdzielczości więcej koron przekracza próg 8 px.

Najlepiej widać różnicę z 25–300 m, zwłaszcza w dolnych gałęziach i na brzegach koron. Na 2 km większość
drzew jest już za mała, aby dostać głębię. Na pierwszej parze zrzutów z 300 m około 11,6% pikseli miało
średnią bezwzględną zmianę kanałów RGB powyżej 4/255. Z 2 km było to 0,31% pikseli. To miara rozmiaru
różnicy, o wyborze wariantu decyduje wygląd w grze.

Polecenia odtwarzające obie serie, uruchamiane po kolei z katalogu gry

```powershell
node scripts/webgpu/las21-gra.mjs --gra --startLas --las gesty,przestrzenny --pomiar --rundy 20 --kadry korony,las300,wys2000,grunt,lot120 --width 1920 --height 1080 --limit 520 --out .tmp/las21-porownanie-gra
node scripts/webgpu/las21-gra.mjs --gra --startLas --las przestrzenny,gesty --pomiar --rundy 32 --kadry wys2000,las300,korony,lot120,grunt --width 1920 --height 1080 --limit 520 --out .tmp/las21-porownanie-powtorka
```
