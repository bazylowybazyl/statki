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
