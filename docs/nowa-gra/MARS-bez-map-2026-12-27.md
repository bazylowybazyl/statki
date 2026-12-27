# Mars bez map obrazkowych

Stan gałęzi `codex/mars-bez-map` z 27 grudnia 2026. Wygląd zaakceptowany po obejrzeniu planszy „dziś / nowa” z gry. Zgoda na wpięcie po sprawdzeniu czasu klatki i lądowania. Na `main` jest już Wenus. Po jej wpięciu w folderze gry przeszła kontrola startu, tarczy, wejścia w chmury, lotu 706 m nad gruntem i mapy układu. Zero błędów i synchronicznych kompilacji, w katalogu Wenus odczytano wyłącznie `venus_lot.bin`. Wyniki i zrzuty w `.tmp/kontrola-wenus/gra/` głównego folderu.

## Punkty wspólne z lotem

- W F2 „Mars” wybiera generator (domyślnie) lub dawne mapy. Przy porównaniu w obu wersjach używamy błękitnego nieba, tak jak w głównym folderze gry. Na gałęzi można również wybrać pyłowe. W obu wersjach pozostają te same ustawienia atmosfery, połysku i chmur oraz fizyka.
- Obraz korzysta z MOLA. Z `mars_lot.bin` pobiera tylko pomiar i szorstkość. Z `mars_rzezba.bin` korzysta z wysokości luster jezior i współczynników krzywej sklejanej gruntu. `mars-rzezba.py` wyprowadza je z 127 trójek liczb (punkt w niecce i poziom lustra) i pomiaru MOLA. `--sprawdz` potwierdza zgodność z dotychczasową fizyką wszystkich 71 303 168 bajtów po rozpakowaniu. Niecki są te same co w fizyce. Linia brzegu wynika z przecięcia rzeźby z lustrem, w tym samym układzie geograficznym co podczas wodowania. Kolor głębokiego oceanu bierze pod uwagę pomiar dna poniżej zakresu drobnej rzeźby.
- Z daleka działa siatka 2048 × 1024, po zbliżeniu kula i grunt współdzielą pomiar 8192 × 4096. Przy podejściu pamięć kafli rośnie wokół miejsca pod kamerą. M, kula i teren czytają ten sam wynik. Oprócz niego scena Planety 21 nadal rysuje z bliska rzeki, wodę przestrzenną, pogodę, małe kratery, roślinność i kamienie.
- Osiem krain wyznacza jaśniejsze pola pyłu i ciemniejszy bazalt. Stoki i podłoże z pomiaru, wilgoć od wody, szerokość geograficzna i drobne smugi wpływają na barwę. Pasy upraw, dachy i światła wynikają z położeń 46 osad. `scripts/planety/tabele-marsa.py` odtwarza je z pomiaru MOLA i reguł wyboru miejsc z ziarnem 11. Sprawdzenie z `--sprawdz` potwierdziło powtarzalność.
- Chmury globu i mapy układu powstają podczas rozgrzewki. Oprócz pasów szerokości geograficznej i stref nad morzami mają fale za pięcioma wulkanami. Wyższe zagęszczenie nad wodą bierze się z położeń wielkich basenów. Pogoda przestrzenna nisko nad planetą zachowuje dotychczasowe zasady.

## Powtarzalność i kontrola danych

`mars-lot.py` odtwarza też zapasowe lustra uproszczonej siatki z niecek drobnej rzeźby. Zachowuje największy spójny zalany obszar w każdej niecce. W uproszczonej próbie bez drugiego pliku jest teraz 127 akwenów zamiast 161. Gra z pełną rzeźbą nie korzysta z tej końcówki. Pierwsze 6 291 456 bajtów, których używa gra, są identyczne. `--sprawdz` potwierdza odtworzenie całych 10 485 760 bajtów nowej siatki. Do sporządzenia obu plików lotu nie potrzeba żadnego JPG.

- 104/104 testów obszaru i strażników z włączonymi długimi próbami. Obejmują m.in. oba warianty F2, wysokości gruntu i wody, wodowanie, lądowanie i start, osady, poziomy szczegółu, szew długości geograficznej, ekran M, rozgrzewkę i granicę renderu. Log w `.tmp/kontrola-mars.log`.
- `node scripts/webgpu/wgsl-planety.mjs --tryby marsReguly,mars,wenusReguly,regolit,ziemiaReguly --walka` z wynikiem w `.tmp/wgsl-mars/`. Powstało odpowiednio 49, 47, 18, 12 i 52 shadery. Zero przekroczeń limitu zasobów.
- Kontrola wysokości na karcie na lekkiej stronie, `mars-gra.mjs --szybko --zgodnosc`, przed końcową korektą barwy. W 97 punktach mediana różnicy z fizyką 1,52 mm, największa różnica 1,45 cm, próg kontrolny 50 cm. Raport w `.tmp/orbita-generator/raport.json`.

- Pełny zestaw `node scripts/pelne-testy.mjs` w katalogu gałęzi na `75812772`. 8451 przypadków, 8252 zaliczone, 185 pominiętych, 1 TODO, 13 niepowodzeń. Dwanaście z nich widnieje też w wyniku dla Wenus. Są to `budynkiMiastaTekstury`, `budynkiMiastaUklad` (2), `demaIndex`, `hallGas`, `hullCutPush`, `kaskadySlonca`, `poleSwiatla21`, `portBuildingSkinBake` (2), `shadowShaftsQuality` i `warpBezSkal`. Dodatkowo `fighterArmament` zgłosił 2496 B na 2000 ramek rakiet. Wszystkie 8 przypadków tego pliku zaliczone przy osobnym powtórzeniu. Logi w `.tmp/pelne-mars.log` i `.tmp/powtorka-fighterArmament.log`.

## Porównanie w grze

W obu przebiegach `gra.html` z dużym układem, start przy Marsie, błękitne niebo, pełna ostrość i chmury. Porównanie bez HUD i okrętu w kadrze. Próby po kolei na tej samej karcie, osobny Chrome dla każdej wersji przez kolejkę repozytorium i Vite po uzyskaniu miejsca. Monitor procesów testowych odrzuca zakłócone kadry. Pliki w `.tmp/gpu-mapa/` i `.tmp/gpu-generator/`, argumenty w `.tmp/pary.json`.

Nad wybrzeżem Valles Marineris (71,5° W, 9,6° S) okręt pozostaje w układzie planety na wysokości najwyżej 97 km. Zmienia się odległość kamery, bo po opuszczeniu lokalnego układu kąt 0° daje już inny kierunek. Wysokości oznaczają odległość oka od gruntu. Dodatkowy kadr na 190 km pokazuje przejście od samego globu (245 km) do samego terenu (145 km).

W pierwszej wersji generatora po porównaniu ujęć wzmocniono czerwienie równin, powiązano zieleń na brzegu ściślej z wilgotnością i zmniejszono światła gospodarstw poza osadami. Nie zmieniano fizyki. Widać różnice w odcieniach skał i przebiegu zatok, zwłaszcza w widoku z 400 km, ponieważ brzeg wyznacza teraz rzeczywista wysokość gruntu. Przy zbliżeniu zachowują położenie skupiska drzew, rzeka, góry i jeziora.

Pierwszy przebieg generatora w `.tmp/gpu-generator/` przydał się do porównania wyglądu. Jego czasy odrzucono. Od okolic 190 km obok próbnego Chrome działał drugi proces GPU przeglądarki. Po zamknięciu narzędzia pomiarowego na karcie utrzymywało się obciążenie ponad 40%. Dodano kontrolę zajętości karty przed pomiarem i kontrolę drugiego procesu w czasie prób.

Wersja do powtórki ogranicza najdrobniejszy poziom pamięci Marsa do 10 (31 m na teksel na równiku ściany, 14 próbek na okres rzędów upraw). Szczegóły gruntu z bliska daje nadal scena Planety 21. We wszystkich atlasach przy zmianie rozmiaru wyliczany jest mnożnik zastępujący dzielenie całkowite w shaderze. Test sprawdza każdą pozycję we wszystkich czterech rozmiarach.

## Koszt małych kraterów i świateł

W pierwszej parze pełnych kadrów po ograniczeniu poziomu kafli średnia median z 20 widoków wyniosła 5,22 / 5,50 ms przy szerokości 2560 i 9,33 / 9,66 ms przy 5120 (dawna / generator). Pliki w `.tmp/gpu-mapa/` i `.tmp/czysty-generator/`. Po locie z Ziemi, w osobno kontrolowanych ujęciach w tych samych miejscach, było 5,46 / 5,34 i 9,21 / 9,26 ms. Przy 5120 w części ujęć wystąpiły dwie wyraźne grupy czasów GPU. Sam wynik jednego kadru zależy od przebiegu.

Ziemia → Mars na generatorze `017143e9` w `.tmp/lad-generator/`. Dane po 10,45 s, dolot po 37,18 s. W skoku 71 ms (w tym 62 ms zajętego wątku strony). Na zejściu przez 59,52 s zero przerw powyżej 40 ms. Lądowanie bez uszkodzeń, mediana pięciu pomiarów postoju 4,58 ms, start na 1509 m. Czasy obu prób lotu z dawną mapą odrzucono z powodu równoległych testów. W `.tmp/lad-mapa/` wykorzystano tylko niezależnie sprawdzone kadry po locie.

W `820dcd7d` oba warianty korzystają z wcześniejszego odrzucania pustych komórek kraterów. Cztery kanały kostki 64³ z szumu gruntu (1 MiB) przechowują po osiem bitów kandydatów przy różnych górnych granicach udziału kraterów. Ostateczne sprawdzenie progu, kształt i kolejność są te same co w fizyce. W cieniu i gradiencie pomijana jest zerowa amplituda największej skali pomiaru. Wydmy wciąż z niej korzystają. Generator odczytuje kolor terenu przed wyliczeniem nachylenia, a drugi atlas tylko tam, gdzie widać światła (z zapasem na trójkąt przy granicy dnia i nocy).

Po tej zmianie przeszło 106/106 testów obszaru, w tym przegląd wszystkich komórek szumu, ośmiu narożników i czterech progów. Zbudowano ponownie 178 shaderów pięciu trybów, bez przekroczeń. Logi w `.tmp/kontrola-koszt.log` i `.tmp/wgsl-koszt.log`. Dodatkowo na podglądzie z lokalnymi zmianami głównego folderu oba tryby Marsa z walką zbudowały się bez przekroczeń (49 i 47 shaderów).

## Dłuższe serie po optymalizacji

`.tmp/final-mapa/` i `.tmp/final-generator/`, argumenty w `.tmp/final.json`. Gra startuje przy Ziemi, okręt korzysta z TRAVEL TO, ląduje i startuje. Po tym locie pomiar w pełnej ostrości, z chmurami, bez okrętu w kadrze. 92 klatki na ustalenie widoku, potem 48 próbek w 192 klatkach na każde ujęcie. W tabeli mediana czasu GPU w ms. W obu wariantach w każdym z 40 ujęć zero długich zadań strony od 50 ms, błędów i kompilacji w klatce. Także ekran M bez błędów i kompilacji. Gra w wersji generatora pobrała z katalogu Marsa dwa pliki BIN, w dawnej wersji dodatkowo pięć JPG.

| Kadr | 2560 dawna | 2560 nowa | 5120 dawna | 5120 nowa |
|---|---:|---:|---:|---:|
| Tarcza | 1,12 | 1,00 | 1,54 | 1,55 |
| 600 km | 1,28 | 1,24 | 2,10 | 2,06 |
| 400 km | 0,96 | 0,98 | 1,69 | 1,76 |
| 250 km | 0,90 | 0,94 | 1,68 | 1,75 |
| 190 km | 9,28 | 9,59 | 15,25 | 15,26 |
| 140 km | 9,26 | 9,27 | 14,82 | 15,14 |
| 30 km | 9,00 | 9,14 | 15,26 | 15,24 |
| 5 km | 8,82 | 8,74 | 14,64 | 14,90 |
| Nisko nad zatoką | 7,94 | 7,90 | 14,63 | 14,55 |
| Płaskowyż | 7,87 | 7,85 | 14,65 | 14,67 |
| Nad gruntem | 7,51 | 7,53 | 14,34 | 14,51 |
| Jezioro | 7,66 | 7,70 | 14,68 | 14,75 |
| Wybrzeże | 9,11 | 9,48 | 15,92 | 16,14 |
| Nisko nad brzegiem | 10,75 | 8,40 | 12,61 | 13,19 |
| Dolina rzeki | 7,20 | 7,56 | 13,48 | 13,27 |
| Osada nocą | 1,61 | 1,68 | 2,59 | 2,68 |
| Osada za dnia | 1,22 | 1,27 | 2,18 | 2,27 |
| Czapa południowa | 7,68 | 5,92 | 10,13 | 10,22 |
| Druga półkula | 0,79 | 0,78 | 1,18 | 1,17 |
| Horyzont | 1,19 | 1,22 | 1,59 | 1,62 |
| Średnia median | 5,56 | 5,41 | 9,25 | 9,34 |
| Średnia 10. percentyli | 4,97 | 5,19 | 6,54 | 6,61 |

Średnio różnica −0,15 ms przy 2560 i +0,09 ms przy 5120. W pierwszej szerokości na wynik mocno wpływają brzeg z bliska i czapa południowa. W drugiej szerokości pozostał narzut około 1%, najwięcej nad brzegiem z bliska (+0,58 ms). Zysk nie jest stały. Warunku „nie drożej” nie potwierdzono we wszystkich ujęciach.

W obu końcowych lotach Atlas przyziemił bez uszkodzeń i ponownie przekroczył 1500 m (1509 m i 1519 m). Na czas lotu nałożyły się krótkie testy innych sesji, więc czasu i przycięć z tych lotów nie wykorzystano. Każdy kadr pomiarowy po locie ma własną kontrolę. Kadr, podczas którego uruchomił się test lub karta została zajęta, powtarzano w całości. Próbę ciągłego zejścia bez równoległych testów opisano wyżej.

## Scalenie

Po pomiarach dołączono zmiany `main` do `4276ef0f` włącznie, w tym zmiany kamery, las przestrzenny na Planecie 21 oraz marsjański ocean, rzeki i transport piasku. Zostały wszystkie cztery dodatkowe miejsca startu Marsa. Na `6785fdb8` przeszło 165/165 testów z długimi próbami oraz 178 shaderów bez przekroczeń (`.tmp/kontrola-scalenie.log`, `.tmp/wgsl-scalenie.log`). Podgląd łączenia z folderem gracza zachowuje jego błękitne niebo i wybór źródła obrazu Marsa w F2. W podglądzie zaliczono 25/25 prób.
