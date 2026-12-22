# Rozmycie ruchu: wybór metody i pomiary (2026-12-22)

Stan i zasady: reguła `rozmycie-ruchu`. Tu: dlaczego ta metoda, liczby i czego nie zmierzono.

## Wybór metody

| Droga | Za | Przeciw |
|---|---|---|
| `MotionBlur.js` + `VelocityNode` + MRT z three r183 | prędkość każdego wierzchołka | drugi załącznik koloru z MSAA 4 w każdym passie sceny (przy 5120 × 1440 to 236 MB przy RGBA16F), nowy klucz KAŻDEGO pipeline'u gry, własne wektory we wszystkich partiach i siatkach instancjonowanych; koszt płacony także w bezruchu; 16 próbek bez rozróżnienia warstw = poświata wokół okrętu |
| Głębia i macierze dwóch klatek | bez MRT | długość smugi z klatki, nie z migawki; teleport, przeskok początku buforów, zmiana kadru i pauza dają jednorazową smugę; obrót kamery myszą rozmywa obraz |
| **Głębia i prędkość gracza + pudła rzeczy ruchomych (wybrana)** | bez historii i bez MRT, zero w zwykłej walce, wynik niezależny od liczby klatek | rzecz ruchoma bez zgłoszonego pudła smuży się jak świat; cień okrętu smuży się z podłożem |

Rzeczy przy graczu (strugi, broń, iskry, tarcza) są przezroczyste i nie piszą głębi, więc filtr na gotowym obrazie rozmyłby je razem z tłem. Dlatego rozmycie stoi w środku passa gry: świat → rozmycie → przezroczyste gracza.

## Próbkowanie

Pierwsza wersja (N próbek co L / N, potem N co L / N², najbliższy piksel) kreskowała drobne światła: zaokrąglenie trafiało w jedne piksele dwa razy, w inne wcale. Obecna idzie po całych pikselach dłuższej osi, każdy trafiony raz (test `grzebień razy nakładka`), a nakładka bierze dwa piksele jednym odczytem dwuliniowym.

## Koszt na karcie (RTX 5080, 5120 × 1440, kanał ringu, 30 km/s, rusza się cały kadr)

Ta sama zatrzymana klatka, przełącznik na zmianę w jednym uruchomieniu, wolna karta. Mediana / minimum [ms]:

| | rysunek | compute | razem ponad „wyłączone” |
|---|---|---|---|
| wyłączone | 4,16 / 4,03 | 0,223 / 0,220 | — |
| umiarkowane | 4,42 / 3,93 | 0,531 / 0,526 | **+0,57** (compute +0,31, rysunek +0,26) |
| mocne | 4,48 / 3,98 | 0,584 / 0,575 | +0,69 |

- Minimum rysunku jest niżej niż bez efektu, bo to szum pojedynczych klatek ringu (4 ms); dolny decyl: 4,09 → 4,32.
- To przypadek najdroższy: smuży się każdy piksel. Niebo, planeta i okręt nie są liczone, więc kadr z torem (połowa to planeta i kosmos) kosztuje mniej; tego kadru nie ma jeszcze w grze i nie był zmierzony.
- W nakładce ~0,19 ms to sam zapis czterech próbek MSAA na piksel, niezależnie od liczby odczytów (próba z jedną próbką: 0,193) i od mieszania (bez mieszania tyle samo).
- Procesor: +0,37 ms na klatkę czynną (drugie przejście sceny dla przezroczystych).
- Pamięć: dwie tekstury RGBA16F w rozmiarze bufora (118 MB przy 5120 × 1440), zakładane przy pierwszej klatce czynnej.
- Droga do tego: 0,44 → 0,31 ms kerneli przez grzebień rzadszy niż nakładka, rozsianie po kaflach zamiast przeszukiwania sąsiedztwa (361 odczytów na kafel) i kafle gładkie.

## Czego nie zmierzono

- Kadru z torem magnetycznym i platformami (nie ma ich w grze), karty słabszej niż RTX 5080, trybu workera renderu (nowa gra go nie używa).
