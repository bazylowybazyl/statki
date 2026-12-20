# Dolne baterie floty

Stan z 18 grudnia 2026 r. W sześciu eksportach przed zmianą rdzeń wykrywał łącznie 105 stanowisk, wszystkie na górze. Na dno trafiło 30 z 82 obrotowych wież (36,6%). Wszystkie 23 wyrzutnie Cruise pozostały na górze. Liczymy stanowiska, więc potrójna wieża Yamato liczy się raz.

## Podział uzbrojenia

| Okręt | Góra przed | Dół przed | Góra po | Dół po | Udział dolnych wież bez wyrzutni |
|---|---|---|---|---|---|
| Atlas | 8 Y, 12 T, 19 C, 19 W | 0 | 4 Y, 8 T, 13 C, 19 W | 4 Y, 4 T, 6 C | 14/39 · 35,9% |
| Bellator | 10 T, 6 C, 4 W | 0 | 6 T, 4 C, 4 W | 4 T, 2 C | 6/16 · 37,5% |
| Iron Skull | 4 R, 8 K | 0 | 2 R, 6 K | 2 R, 2 K | 4/12 · 33,3% |
| Hasta | 4 T, 4 H | 0 | 2 T, 3 H | 2 T, 1 H | 3/8 · 37,5% |
| Custos | 2 T, 2 H | 0 | 1 T, 1 H | 1 T, 1 H | 2/4 · 50% |
| Frachtowiec TN M | 3 H | 0 | 2 H | 1 H | 1/3 · 33,3% |

Y oznacza baterię główną klasy Yamato, T to Tempest Ion Mk II, C to CIWS Mk I, H to Helios PD Laser, W to Cruise Missile Rack, R to Rozpruwacz, K to Kieł. Custos potrzebuje połowy wież na dole, aby zachować obie role na każdym pokładzie.

## Gdzie leżą podstawy

Współrzędne w jednostkach gry przed odjęciem środka masy. Dziób leży w kierunku +X, lewa burta +Y, góra +Z. Dokładne osie, promienie, części i płyty są w tabeli `PLAN` w [skrypcie eksportu](../../scripts/blender/dolne_baterie.py).

- Atlas ma parami Tempesty na krańcach baterii (x = 700 i −554), Yamato bliżej środka (285 i −208) i CIWS w trzech przekrojach (450, −56, −437). Wybór 19 czynnych CIWS jest zapisany w danych, żeby inne małe gniazda nie przejęły ich miejsca.
- Bellator zachowuje układ z [dema miasta](../../dema/miasto-lot/gniazda.js). Tempesty 07–10 stoją parami przy x = 150 i −68,9. Rufowe 15–16 z dema odpowiadają częściom heliospd 005–006 przy x = −190. Gra uzbraja je w CIWS, zgodnie ze swoją kartą Bellatora. Działo osiowe modelu pozostaje elementem scenografii.
- Iron Skull ma dwa Rozpruwacze bliżej rufy i dwa Kły bliżej dziobu. Nie ma obrony punktowej.
- Hasta ma parę Tempestów za środkiem kadłuba i Heliosa na osi przed nimi. Custos ma Tempesta z przodu i Heliosa z tyłu na osi. Frachtowiec ma jednego Heliosa na dolnej listwie za środkiem kadłuba.

## Ogień i uszkodzenia

Każda podstawa ma kołnierz wchodzący w pancerz. Powiązanie `podpora` prowadzi od osprzętu przez barbetę do płyty. Oba profile szkieletu mają osobno przeliczone mocowania. Zerwanie albo ukrycie podpory zabiera przypisane do niej części. Obrót o 180° wokół X odwraca razem lokalne Y i Z. Rdzeń wyznacza czop, ograniczniki pochylenia i wyloty w tej ramie. Obraz korzysta z tej samej orientacji, w tym przy odrzucie luf i obrocie wirnika CIWS.

Mapa stałych powierzchni zachowuje pancerz i barbety. Pomija spoczynkowe kopie ruchomych dział z GLB. Siatka do trafień pozostaje pełna. Przed strzałem działa i CIWS sprawdzają rzeczywisty tor po rozrzucie. Laser biegnie wzdłuż osi lufy. Masy gry pochodzą z tabeli, a poligon wyznacza masę z objętości uzbrojonego eksportu przed przełożeniem wież. Dzięki temu zmiana miejsca montażu nie zmienia mas podczas taranowania.

### Dwa cele jednocześnie

Grupy i sterowanie pozostają wspólne dla obu pokładów. W AUTO wieże wybierają cele indywidualnie. Przy dwóch wskazanych Bellatorach na pozycjach (3500, 0, ±1800) Tempesty Atlasa z tej samej grupy strzelają w jednym kroku do dwóch różnych okrętów. W osobnej próbie Bellator prowadzony przez AI strzela w dół do Atlasa bez przechylania kadłuba. Obrona punktowa dobiera cele niezależnie od artylerii.

Rozkaz ręczny i pilot NPC mają po jednym celu głównym. AUTO obsługuje okręty. Do jednoczesnego ostrzału miasta i okrętu trzeba jeszcze udostępnić automatowi cele powierzchniowe. Wystarczy źródło kandydatów w rdzeniu z identyfikatorem, stroną, pozycją 3D, prędkością i informacją o zniszczeniu. Wskazanie takiego celu powinno trafiać do tej samej listy co wskazanie okrętu. Do świadomego podziału ognia przez NPC dochodzi wybór celów dodatkowych przez jego mózg. Mocowania, grupy i ograniczniki mogą pozostać wspólne.

## Wyniki prób

Liczba różnych wież artylerii, które oddały strzał w ciągu 380 kroków. W komórce najpierw liczba z góry, potem z dołu. Pozycje w [teście](../../tests/dolneBaterie.test.mjs) są stałe względem nieruchomego okrętu. Liczby pokazują konkretne kierunki, zależą od kąta i nie stanowią sumy wszystkich dostępnych dział.

| Okręt | Nad | Pod | Lewa | Prawa | Pod dziobem | Pod rufą | Prawie pionowo | Zasłonięty |
|---|---|---|---|---|---|---|---|---|
| Atlas | 10/0 | 0/7 | 7/5 | 7/5 | 0/8 | 0/8 | 0/0 | 0/0 |
| Bellator | 6/0 | 0/4 | 3/2 | 4/2 | 0/4 | 0/4 | 0/0 | 0/0 |
| Iron Skull | 7/0 | 0/4 | 4/3 | 4/3 | 0/4 | 0/4 | 0/0 | 0/0 |
| Hasta | 2/0 | 0/2 | 1/1 | 1/1 | 0/2 | 0/2 | 0/0 | 0/0 |
| Custos | 1/0 | 0/1 | 1/1 | 1/1 | 0/1 | 0/1 | 0/0 | 0/0 |

Frachtowiec ma wyłącznie PD. W próbie z małym celem nad nim strzelały dwa górne Heliosy, pod nim jeden dolny, z lewej i prawej po jednym z obu pokładów. Pod dziobem, pod rufą i prawie pionowo działał jeden dolny. Na cel w środku bryły nie strzelał żaden.

- Artyleria ma martwy kąt przy (30, 0, −3800). PD sięga celu przy (135, 0, −1000). W testach obu burt obie baterie uzyskują linię ognia, a liczba dostępnych luf zależy od zasłon.
- Ruchome cele kontrolne w rejestrze małych celów lecą od (600, 500, −1000) do środka okrętu w 5 s. Każdy z pięciu okrętów z PD zestrzelił osobno rakietę i myśliwiec. Iron Skull nie otworzył ognia. Zrzut frachtowca przedstawia ostrzał rakiet wystrzelonych w grze przez Bellatora.
- Koszt taktyczny widać przy bliskiej salwie Atlasa w środkowy z trzech Bellatorów. Przy równej wysokości z 2500 j. CIWS zaliczyły 14 trafień i zero zestrzeleń, z 4000 j. 20 trafień i dwa zestrzelenia. Gdy Atlas znalazł się 2500 j. poniżej przy poziomej odległości 2500 j., same dolne CIWS po wyłączeniu wszystkich górnych zaliczyły 15 trafień i dwa zestrzelenia. W każdej próbie zero trafień swoich okrętów. Próba bliska na równej wysokości sprawdza trafienia, pudła i bezpieczeństwo sojuszników. Pozostałe wymagają też zestrzelenia.
- We wszystkich 30 stanowiskach sprawdzono styk z trójkątem płyty w osi podstawy, prześwit między promieniami obrotu oraz odległość od dolnych dysz. Zniszczenie płyt nośnych wyłączyło 30 wież w każdym profilu szkieletu. Górne stanowiska pozostały czynne.
- W próbach ręcznych, AUTO i AI w ruchu i zwrocie nie było trafień własnego kadłuba. Test 30 okrętów i 200 pocisków dał medianę 0,668 ms na krok przy progu 6 ms. To pomiar lokalny jednej sceny. Próby alokacji PD przeszły.
- Scena WebGPU dała 12 zrzutów 1920 × 1080 bez błędów konsoli, pominiętych wież ani synchronicznych kompilacji w grze. Do zdjęć zmieniana jest elewacja światła na −52°. Na czas zapisu klatki z impulsem Heliosa zatrzymany jest też zegar efektów.

## Kolejny model i odtworzenie prób

1. W rejestrze modelu ustal skalę i typy dział. Sprawdź spód wyeksportowanego GLB. Wybierz płytę nośną, osie i komplet części istniejącej podstawy. Dodaj wpisy w `PLAN` oraz oczekiwane liczby w teście. Dla par sprawdź obie burty. Dla wieży na osi sprawdź pokrycie obu burt.
2. Opublikuj surowy eksport Blendera z oboma profilami szkieletu. Uruchom skrypt z katalogu gry. Potrzebuje Pythona z NumPy, Node, plików studyjnych w `.tmp/blender/<katalog>/eksport/` i zgodnych szkieletów w `assets/statki-szkielet/`. Skrypt czyta źródła od nowa i zapisuje GLB płyt oraz oba pliki `plyty.json`. Nie zmienia plików .blend ani sieci belek. Po każdym ponownym eksporcie studyjnym ten krok trzeba powtórzyć.
3. Odtwórz LOD i uruchom próby. Przykład dla Bellatora poniżej. Bez argumentu skrypt Pythona bierze całą tabelę. Skrypty LOD przyjmują klucze z rejestru.

```sh
python -B scripts/blender/dolne_baterie.py pancernik-tn
node scripts/hullfall-lod-posredni.mjs bellator
node scripts/hullfall-lod.mjs bellator
node --test tests/dolneBaterie.test.mjs tests/obronaPunktowa.test.mjs tests/walkaAutomat.test.mjs
node scripts/webgpu/gra-zrzuty.mjs --sceny dolneBaterie --out .tmp/baterie/galeria --rozm 1920x1080
```
