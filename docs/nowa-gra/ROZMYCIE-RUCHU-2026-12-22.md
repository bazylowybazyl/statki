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

## Sprawdzenia obrazu w grze (narzędzie `rozmycie-ruchu.mjs`, 2560 × 1440)

- To samo miejsce kanału osiągnięte krokami jak przy 60 i 240 kl./s (1920 × 1080): 2,99% pikseli różnych o > 8 / 255 przy 3,29% dla dwóch zrzutów tego samego kadru (jadące pojazdy ringu). Kontrola czułości: kadr o jeden krok (125 m) wcześniej różni się w 83%. Kamera zablokowana w ringu dojeżdża sprężyną po przestawieniu okrętu, więc porównuje się dopiero, gdy stoi.
- Mała prędkość (1440 j./s): 1,26% wobec wyłączonego przy szumie 1,41%. Walka z dwoma okrętami AI przez 12 s: 0 klatek z rozmyciem (największa prędkość względna 1573 j./s), kadr 2,2% przy szumie 3,0%.
- Pipeline'y kompilowane w klatce gry: 0. Kernele przy 2560 × 1440: +0,09 ms (minimum, karta zajęta).
- Pełny zestaw testów: 6536 przeszło, 9 padło, te same 9 pada na `82224b2b` sprzed zmian.

## Czego nie zmierzono

- Kadru z torem magnetycznym i platformami (nie ma ich w grze), karty słabszej niż RTX 5080, trybu workera renderu (nowa gra go nie używa).

## Poprawka kafli, 2026-12-23

- Objaw: na torze przy 60–90 km/s linie szyny w jednym rzędzie kafli rozmyte na boki, w następnym ostre. Przyczyna: piksel wolniejszy o ponad 12% od najdłuższej drogi kafla smużył się KIERUNKIEM przepisanym z kafla. Druga wada z tego samego źródła: wkład rzeczy dzielony przez drogę kafla (schodki jasności) i obraz wolnych rzeczy uśredniany w całym odstępie grzebienia, do 56 px.
- Porównanie z wzorcem (średnia 32 ostrych zdjęć z 250 m, kanał, 1920 × 1080): średni błąd dalekiej części kadru 0,047 → 0,033, całego kadru 0,033 → 0,031. Zostaje w tym jadący ruch uliczny i przewijane ekrany.
- Czas karty (1920 × 1080, ta sama zatrzymana klatka, mediana, rysunek + kernele, przyrost wobec poprzedniej wersji): tor 30 km/s +0,04 ms, 60 +0,06, 72 +0,06, 90 +0,07, tunel +0,06, kanał +0,05, hipercruise +0,01. Czytanie obu pikseli pary także dla stojących kosztowało do +0,12 ms i nie zmieniało obrazu.
