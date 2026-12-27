# Wenus bez map obrazkowych

Użytkownik przyjął wygląd Wenus i zatwierdził wpięcie 27 grudnia 2026. Pomiary z gałęzi `codex/wenus-bez-map`.

## W grze

W F2 „Wenus” przełącza między generatorem (domyślnie) a dawnym obrazem z map. „Chmury Wenus” wybierają niezależnie pełną pokrywę lub prześwity. „Lot planetarny” pozwala zacząć nad fabrykami Ishtar Terra. Pełna pokrywa zasłania powierzchnię z orbity. Porównanie samego gruntu wymaga też wariantu z prześwitami.

## Źródła i wspólny obraz

- Jedyny plik pobierany z katalogu planety to `venus_lot.bin` z wysokościami. Przy globie wystarcza mniejszy pomiar i nachylenie, przy zejściu teren przekazuje dokładny pomiar. Fizykę i jej próbki wysokości pozostawiono bez zmian.
- `scripts/planety/tabele-wenus.py` odtwarza z pomiaru Magellana i ziarna 31 położenia przemysłu do `src/data/wenusPrzemysl.js`. 24 główne zakłady, 510 kopalń, 34 ośrodki amunicji, 225 osiedli, 52 zwały żużla, 4 wyrzutnie i 1013 połączeń. Zakłady są częścią barwy i oświetlenia gruntu.
- `src/3d/wenusLot/regulyWenus.js` odtwarza barwę bazaltu, fałdy wyżyn, jasny nalot, połysk i światła. Teren pod okrętem i kula w prześwitach korzystają z tych samych kafli `src/3d/planetaReguly/`. Nocą na spodzie chmur świeci łuna z sześciu podstawowych kafli, nieruchoma względem fabryk.
- `chmuryWenus.js` oblicza podczas rozgrzewki pasma, falę w kształcie Y, wiry przy biegunach i konwekcję na karcie w rozdzielczości 4096 × 2048. Pasma obracają się z wiatrem. Jedna tekstura służy powłoce orbitalnej, chmurom z bliska i mapie układu. Zachowane są przestrzenne kłęby, błyski, mgła, zmiana oświetlenia okrętu, spękane płyty i żar szczelin.
- W pełnej pokrywie nad górną granicą chmur nie trzeba próbkować łuny. Kafle gruntu włączają się z wyprzedzeniem 48 km. W drodze w górę dostają czas na oddanie większej pamięci. M pokazuje sam wierzch chmur, a w wariancie z lukami grunt i chmury osobno.

## Sprawdzenie

- `tests/wenusReguly.test.mjs`, `tests/chmuryWenusReguly.test.mjs`, `tests/wenus.test.mjs`, `tests/mapaGry.test.mjs`. Próbki na procesorze porównują to samo miejsce przy 4, 100, 400, 2000 i 8000 m na piksel. Dodatkowo testują położenie zakładów, światła i wybory F2.
- `node scripts/webgpu/wgsl-planety.mjs --tryby wenusReguly,wenus --out .tmp/wgsl-wenus` buduje odpowiednio 16 i 15 shaderów. Żaden nie przekracza limitów zasobów WebGPU.
- Pełna gra, duży układ, 2560 × 1440, kamera nad 31,75°W i 69,58°N. Sześć wysokości oka nad gruntem, glob, widok nad chmurami i w nich, pod pokrywą, fabryki, równina, Maat i Sif. Wyniki i plansze tylko w `.tmp/`.
- Pełna pokrywa, po 14 ujęć z obu wersji. Zero błędów i kompilacji synchronicznych w klatce. Żądania serwera gry obejmowały tylko pomiar dla generatora, a w dawnej wersji także cztery pliki JPG.

## Przyspieszenie gruntu

W osobnej próbie nad tym samym punktem karta rysowała na przemian grunt Wenus z reguł i z plików. Kamera, światło i pole wysokości były wspólne. Przed poprawką nowa wersja kosztowała przy 2560 × 1440 o 0,17–0,28 ms więcej w sześciu ujęciach blisko gruntu.

- Indeks 4096 miejsc (64 KiB) podaje od razu właściwy kafel, jego rodzica i czas wejścia. Po zmianie drzewa zawiera tylko zajęte miejsca. Brak lub kolizja klucza oznacza normalne przejście po drzewie.
- Z tej samej kostki szumu co teren powstaje 256 KiB pomocniczych danych. Jeden bajt wskazuje, które z ośmiu narożników mogą zawierać krater lub kopułę lawy. Wykluczone są wyłącznie losowania ponad największym udziałem w profilu. Ostateczne sprawdzenie i kształt pozostają wspólne z fizyką.
- Po obu poprawkach wszystkie 12 porównań przemiennych wypadło na korzyść generatora. Na 5 km mediana spadła z 3,62 do 3,14 ms i z 5,85 do 5,05 ms. Przy pełnej pokrywie porównanie obrazów generatora przed i po przyspieszeniu w pełnej grze na sześciu wysokościach dało maksymalną różnicę 2/255 w kanale. Wyniki porównania w `.tmp/roznice-wenus/`.

## Klatka w pełnej grze

Wersje chodziły kolejno przez kolejkę Chrome. W wynikach poniżej pominięto próby zakłócone obciążeniem. Kontrola działających testów przed każdym ujęciem i przez cały pomiar. Tryb pełnej ostrości, ukryty Atlas i interfejs. Każda liczba to mediana czasu GPU w ms z 25 odczytów w 100 klatkach. Średnia daje tę samą wagę każdemu ujęciu. Mapa M sprawdzona osobno, poza średnią.

### Pełna pokrywa chmur

| Ujęcie | 2560 × 1440 dawna | 2560 × 1440 nowa | 5120 × 1440 dawna | 5120 × 1440 nowa |
|---|---:|---:|---:|---:|
| Cała tarcza | 1,34 | 1,32 | 1,80 | 2,13 |
| 600 km | 0,93 | 0,93 | 1,66 | 1,50 |
| 400 km | 0,93 | 0,92 | 1,66 | 1,65 |
| 250 km | 0,92 | 0,92 | 1,64 | 1,49 |
| 140 km | 1,29 | 1,29 | 2,49 | 2,33 |
| 30 km | 3,41 | 3,00 | 5,39 | 4,75 |
| 5 km | 3,91 | 3,30 | 6,01 | 5,41 |
| Nad chmurami | 1,88 | 1,88 | 2,64 | 2,64 |
| Fabryki | 3,25 | 2,93 | 5,38 | 4,89 |
| Równina | 2,89 | 2,71 | 4,99 | 4,73 |
| W chmurach | 3,02 | 3,02 | 5,35 | 4,85 |
| Pod pokrywą | 2,73 | 2,57 | 4,47 | 4,15 |
| Maat Mons | 2,94 | 2,74 | 4,54 | 4,16 |
| Sif Mons | 2,58 | 2,40 | 4,41 | 4,20 |
| **Średnia** | **2,29** | **2,14** | **3,74** | **3,49** |

Spadek o 6,5% i 6,8%. Wszystkie sześć wysokości kosztuje tyle samo lub mniej. Wyjątkiem poza zejściem jest pierwsze ujęcie całej tarczy po poszerzeniu okna do 5120. Mediana jest wyższa o 0,33 ms, choć dolny decyl obu wynosi 1,79 ms.

### Prześwity

W pierwszej próbie z prześwitami karta na 250–600 km traciła 0,14–0,21 ms na klatkę. Wersja końcowa zachowuje siatkę globu jak z mapami, a w materiale tego ciała kompilator pomija wycinanie fragmentów na potrzeby gryzu Ziemi. Nie zmienia to kuli Ziemi ani ciał bez powietrza.

| Ujęcie | 2560 × 1440 dawna | 2560 × 1440 nowa | 5120 × 1440 dawna | 5120 × 1440 nowa |
|---|---:|---:|---:|---:|
| Cała tarcza | 1,44 | 1,42 | 1,89 | 2,12 |
| 600 km | 1,03 | 1,03 | 1,89 | 1,93 |
| 400 km | 1,02 | 0,97 | 1,91 | 1,77 |
| 250 km | 1,01 | 1,02 | 1,88 | 1,95 |
| 140 km | 4,40 | 4,39 | 7,08 | 6,92 |
| 30 km | 3,70 | 3,76 | 6,06 | 5,75 |
| 5 km | 4,22 | 4,05 | 6,75 | 6,40 |
| **Średnia** | **2,40** | **2,38** | **3,92** | **3,83** |

Średnio taniej o 1,1% i 2,3%. Na sześciu wysokościach zdarzają się różnice do +0,07 ms. Dla całej tarczy po poszerzeniu okna do 5120 różnica wyniosła +0,23 ms przy równym dolnym decylu 1,89 ms. Wynik nie dowodzi przewagi w każdej klatce.

### Obraz i pliki

- Obie pokrywy, po 21 ujęć na rozdzielczość i źródło, razem 84 pomiary. Zero błędów, synchronicznych kompilacji i zadań wątku strony trwających co najmniej 50 ms podczas tych ujęć. W obu wersjach chmur generator pobierał tylko `venus_lot.bin`. Z prześwitami dawna Wenus potrzebuje jeszcze pięciu plików JPG.
- Dla pełnej pokrywy pomiary w `.tmp/gpu-pelna-{mapa,generator}/`, dla prześwitów w `.tmp/gpu-przerwy-mapa/` i `.tmp/gotowe-przerwy-generator/`. Plansze `Wenus.png`, `Wenus-1-1.png`, `Wenus-przeswity.png` i `Wenus-lot.png` w `.tmp/`. Dodatkowo `Wenus-grunt.png` i `Wenus-grunt-1-1.png` z wyłączonymi chmurami, bez ukrywania atmosfery.
- Pełna pokrywa zasłania teren w wysokich kadrach. Po wyłączeniu chmur widać wyraźniej drogi, fakturę bazaltu i podziały dachów niż w dawnym obrazie. Wysoko nad zakładami, około 140 km, po obu stronach widać bardzo jasną poświatę. Na 30 i 5 km widać poszczególne skupiska lamp, niżej spękane płyty. Inny jest przebieg pasm chmur i miejscami zasięg łuny, szczególnie pod Maat Mons.

## Przelot i lądowanie

Pierwsza para lotów z Ziemi, gra z Atlasem, automatyczna płynność, pełna pokrywa, 2560 × 1440. Loty bez testów w tle. Dwa przyziemienia, dwa udane starty ponad 1,5 km, zero błędów i kompilacji w klatce. Zejścia trwały po 190 s, oba bez odstępu klatek powyżej 40 ms. Na dolocie generator bez przerw powyżej 40 ms, dawna wersja z odstępami 92, 44 i 42 ms. Zajętość tekstur WebGPU na gruncie 2848 MiB z generatorem, 3045 MiB z mapami. Bufory w obu 1998 MiB. To odczyt gry z tego lotu, końcowy pomiar pamięci pozostaje do wykonania po przejściu wszystkich planet.

Jedno okno 90 klatek tuż po zatrzymaniu na gruncie dało 3,74 ms z generatorem i 2,97 ms z mapami. Raporty w `.tmp/lad-wenus-{generator,mapa}/`.

Druga para lotów w odwrotnej kolejności, w każdym pięć okien po 90 klatek na postoju. Poniżej mediana z pięciu okien. W automacie oba obrazy pracowały w pełnej ostrości. Dla kontroli po starcie okno zostało poszerzone do 5120 × 1440, a kamera wróciła do ujęcia tarczy na 200 klatek przed pomiarem.

| Kadr | Dawna | Generator |
|---|---:|---:|
| Postój z Atlasem, automat | 4,10 ms | 3,96 ms |
| Postój z Atlasem, pełna ostrość | 4,07 ms | 3,77 ms |
| Tarcza po poszerzeniu okna | 1,82 ms | 1,97 ms |

W dodatkowym locie, w którym przy samym starcie Chrome CPU był zajęty w 81%, tarcza miała medianę 1,82 ms z generatorem, a postój przy pełnej ostrości 3,75 ms. Wszystkie zejścia bez równoległych testów. Wyższy koszt pierwszego postoju się nie powtórzył. Koszt szerokiego ujęcia tarczy waha się między próbami.

Druga para również zakończona dwoma lądowaniami i startami. W skoku maksymalny odstęp klatek z mapą 146 ms, z generatorem 114 ms. Zejście z mapą bez odstępu ponad 40 ms. W ostatnim zejściu z generatorem i zapisem obrazów wystąpiło 55 ms na 8484 m, około 201 s od startu pomiaru, przy zrzucie podejścia. Brak zarejestrowanego długiego zadania strony w tym odstępie. Raporty `.tmp/drugi-{mapa,generator}/`, `.tmp/drugi-generator-pierwszy.json`.

W kontroli bez zapisywania zrzutów podczas lotu, z tym samym przełączeniem kamery przy 9 km, przez 189,8 s zejścia nie wystąpił odstęp powyżej 40 ms. Na początku dolotu trzy odstępy 41–44 ms. Okręt wylądował i wystartował, bez błędów i kompilacji w klatce. Na postoju w trybie automatycznym 3,92 ms, przy pełnej ostrości 3,73 ms. Dwie kolejne serie całej tarczy dały 1,98 i 1,96 ms. Jednorazowe 55 ms nie powtórzyło się. Brakuje dowodu, że jego przyczyną był właśnie zapis obrazu. Raport `.tmp/lot-bez-zrzutu/raport.json`.

## Kontrola końcowa i zakres

- Na gałęzi Wenus 147 testów obszaru i strażników, 142 zaliczone, 5 pominiętych, zero błędów. W tym sprawdzenie pełnej kostki szumu i ośmiu narożników dla czterech progów, rodziców kafli i kolizji kluczy, kodu WGSL z indeksem i bez wycięcia Wenus, zachowania wycięcia Ziemi. Generator Wenus, dawna Wenus i regolit budują łącznie 41 shaderów bez przekroczeń limitu zasobów. Pełny zestaw gry wykonano raz dla Merkurego i Luny, przed dołączeniem prac nad Wenus.
- Wyniki potwierdzają niższy koszt średni w obu rozdzielczościach. Zostaje rozrzut na szerokim widoku całej tarczy oraz kilka ujęć prześwitów powyżej kosztu dawnej wersji. Ciągłe zejścia sprawdzone przy pełnej pokrywie w 2560 × 1440. Prześwity i szeroki ekran sprawdzone w kadrach.
- 27 grudnia. Aktualny `main` jest przodkiem gałęzi. W folderze gracza w międzyczasie zniknęły przełączniki źródła obrazu Ziemi, Merkurego i Luny. Wspólny start obsługuje wpisy z polem `zrodlo` po wybraniu pokrywy chmur. W lokalnym połączeniu taki wpis ma tylko Wenus. Pozostałe trzy planety zachowują ustawienia tego folderu.
- Ponowna kontrola po wydzieleniu `ustawZrodlo` objęła 83 testy, z których 80 przeszło, 3 pominięto. Sprawdzone obie pokrywy z generatorem i dawnym obrazem.
- Pełny zestaw `node scripts/pelne-testy.mjs` na gałęzi Wenus dał 8445 przypadków, w tym 8247 zaliczonych, 185 pominiętych, 1 TODO i 12 znanych niepowodzeń. Wystąpiły w `budynkiMiastaTekstury`, `budynkiMiastaUklad` (2), `demaIndex`, `hallGas`, `hullCutPush`, `kaskadySlonca`, `poleSwiatla21`, `portBuildingSkinBake` (2), `shadowShaftsQuality` i `warpBezSkal`. Zapis przebiegu w `.tmp/pelne-wenus.log`.
