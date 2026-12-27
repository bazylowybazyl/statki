# Układ dużych planet (2026-12-22)

Zlecenie użytkownika z 22.12: „zespawnuj sesje do powiekszenia i dopasowania ukladu slonczenego z planetami 21 - skoro sa duze rtzeba przebudowac uklad”.
Punkt wyjścia: audyt `AUDYT-planety-silnik21-2026-12-22.md`, ustalenia `swiat-1` … `swiat-14`, `m1`.

Stan: etapy 1 (układ), 2 (podróż w 3D), 3 (lądowania na czterech ciałach w jednej grze) i 4 (ring Terra Novy przy dużej Ziemi
i start gry przy nim) zrobione. Decyzje użytkownika z 22.12: miejsce startu „start przy ringu terra novy”, potem „planety 21 - nowe -
musza byc jako domyslne,w raz z nowym ringiem terra novy”. Duży układ jest domyślny, dawny („dzisiejszy” w tabelach niżej) zostaje pod F2
„Układ Słoneczny”.
Opis stanu i zasad: reguły `duzy-uklad` i `naped-gry` (wysokość w podróży).

Od 23.12 odległości są 10 razy większe niż w tabelach z 22.12 (sekcja niżej). Pomniejszone olbrzymy, wielkość Słońca, Mars bez ringu i Planeta 21 poza tym układem to propozycje sesji. Użytkownik
jeszcze ich nie zatwierdził i może je zmienić.

## Odległości 10 razy większe (2026-12-23)

Użytkownik: „a czemu planety sa tak blisko siebie? […] "naturealnie" byloby zeby byly male z daleka i jak dolatujesz to sie
powiekszaja”, a po opisie opcji: „Od razu 10 razy”. ×60 było najmniejszą skalą bez nachodzenia, nie limitem technicznym.

Szerokość na niebie znad Ziemi, od najdalszego do najbliższego położenia na orbicie:

| skala orbit | Wenus | Mars | Jowisz | Saturn | Neptun | Słońce |
|---|---|---|---|---|---|---|
| ×60 | 6,8–27,6° | 2,6–19,2° | 8,5–25,6° | 5,7–10,8° | 3,1–4,8° | 12,7° |
| ×300 | 1,4–5,5° | 0,5–3,8° | 1,7–5,1° | 1,1–2,2° | 0,6–1,0° | 2,5° |
| **×600** | 0,7–2,7° | 0,3–1,9° | 0,9–2,5° | 0,6–1,1° | 0,3–0,5° | 1,3° |
| ×1500 | 0,3–1,1° | 0,1–0,8° | 0,3–1,0° | 0,2–0,4° | 0,1–0,2° | 0,5° |

Piksel przy 1440p ma 0,035–0,04°. Prawdziwe odległości to około ×140 000: Jowisz ma wtedy 0,013°, czyli jest punktem.
Jowisz w prawdziwej wielkości miałby przy ×600 do 12° znad Ziemi, dlatego olbrzymy zostają pomniejszone.

- Luna krąży na 20 promieniach Ziemi zamiast 2 (1,6° zamiast 16°).
- Orbity [mln m]: Merkury 203, Wenus 380, Ziemia 634, Mars 837, Jowisz 1273, Saturn 2043, Uran 2540, Neptun 3042.
- Krok float32 od zera świata: 64 m przy Ziemi, 256 m przy Neptunie.

Dolot. Przy samej zmianie skali tarcza Marsa rosłaby od 10° do 90° w 0,9 s. Skok kończący się przy ciele z terenem leci więc
najwyżej z prędkością odległość od środka / 1,5 s:

| ring → | podróż przy ×60 | ×600 bez zwolnienia | ×600 | od 3° do 90° | od 10° do 90° |
|---|---|---|---|---|---|
| Mars | 37,0 s | 20,4 s | 22,7 s | 5,6 s | 2,8 s |
| Jowisz | 39,2 s | 37,4 s | 38,9 s | 7,7 s | 3,0 s |
| Neptun | 70,2 s | 66,2 s | 68,2 s | 4,9 s | 2,8 s |

Wszystkie pary ciał, trzy miejsca startu, 216 podróży na ziarno (mini-symulacja), wszystkie kończą się w punkcie dolotu,
przy olbrzymach nad chmurami po dziennej stronie:

| ziarno | mediana | 95% podróży poniżej | najdłuższa |
|---|---|---|---|
| gry | 42,6 s | 63,8 s | 77,2 s |
| 0 | 41,3 s | 64,4 s | 75,8 s |
| 424242 | 42,8 s | 69,4 s | 81,7 s |

W prawdziwej grze (Chrome headless, 23.12, 0 pipeline'ów w klatce): start → Mars 24,0 s, tarcza rosła od 3° do 98° przez 5,7 s,
Luna w całości zasłania Marsa także przy bliskiej płaszczyźnie 16 m. Okręt przestawiany o ułamki metra pod Marsem zmienia 0,005% pikseli
kadru, więc drgań od wielkich liczb nie widać.

Ręczny hipercruise w stronę Marsa trwa 96 s, bo przy planetach i Lunie leci jak przy ×60, a w pustce do 10 razy szybciej.

Zasłanianie. Przy oku 5 km od okrętu krok 24-bitowej głębi ma 7 tys. km przy Marsie i 230 tys. km przy Saturnie, z bliska okrętu
(bliska płaszczyzna 10 m) 50 razy więcej. Ciała na jednej linii wzroku dostają więc jawną kolejność (`src/3d/glebiaCial.js`). Test
porównuje ją z przecięciem promieni w 12 ustawieniach układu: bez poprawki ponad 500 z kilku tysięcy sprawdzonych promieni pokazywało
dalsze ciało, z poprawką żaden.

## Skala: ×60 zamiast ×31 (stan z 22.12)

×31 z audytu liczyło tylko cztery planety skaliste. Z resztą układu wychodzi więcej:

| Co musi się zmieścić | najmniejsza skala |
|---|---|
| cztery planety skaliste ze strefami lotu (310 km) | ×31 |
| Mars z księżycami przed wewnętrzną krawędzią pasa asteroid (35,5 AU mapy) | ×48 |
| Luna na orbicie 2 promieni Ziemi, w dowolną stronę, z miejscem na ring 350 km nad Ziemią | ×60 |
| olbrzymy w prawdziwej wielkości | ×102 |

Wybrane ×60. Liczbę podaje `najmniejszaSkala()` z tabeli ciał, więc zmiana promienia albo orbity księżyca przelicza ją sama.
Pierścienie zajęte przez sąsiednie ciała są rozłączne, czyli nic nie nachodzi przy żadnym ustawieniu kątów
(test: 400 ziaren, 31 brył, wszystkie pary).

## Ciała

Promienie bez zmian. Orbity i widok Słońca z 22.12, przy ×60.

| Ciało | promień [tys. km] | orbita [mln m] | cały układ ciała [mln m] | Słońce z tego miejsca |
|---|---|---|---|---|
| Merkury | 2,43 | 20,3 | 2,74 | 40° |
| Wenus | 6,05 | 38,0 | 6,36 | 21° |
| Ziemia | 6,37 | 63,4 | 14,8 (z Luną) | 13° |
| Luna | 1,73 | 12,7 od Ziemi | 2,04 | 11° |
| Mars | 3,39 | 83,7 | 5,1 (z Dejmosem) | 9,6° |
| Jowisz | 14,2 (naprawdę 69,9) | 127 | 21,0 | 6,3° |
| Saturn | 13,3 (58,2) | 204 | 33,4 | 3,9° |
| Uran | 10,1 (25,4) | 254 | 14,2 | 3,2° |
| Neptun | 10,0 (24,6) | 304 | 14,1 | 2,6° |

- Olbrzymy: promień = Ziemia × (prawdziwy stosunek do Ziemi)^(1/3). Ich księżyce maleją tyle samo razy co planeta.
- Słońce: 7 tys. km, trochę więcej niż Ziemia. Tak samo szerokie na niebie jak w układzie ×1 byłoby przy 12 tys. km, a jak
  dziś (2,2° z Ziemi) przy 1,2 tys. km.
- Słońce stoi w zerze świata, nie w środku kwadratu: krok float32 przy Ziemi 4 m, przy Neptunie 32 m (przy ×10 z dawnym
  środkiem 8 m przy Ziemi).

## Pas asteroid

Pola pasa mają stały rozmiar w świecie, więc ich liczba rośnie z kwadratem skali: ×1 — 51 szczytów, ×10 — 5379 (3,5 s),
×20 — 21 972 (25,6 s). Przy ×60 ładowanie trwałoby minuty. W dużym układzie pola i siatka cienia rosną razem ze skalą
(× 6 względem ×10): 5040 szczytów, 2,8 s, tyle samo wierszy cienia (5542). Gęstość i rozmiar skał bez zmian.
Ciała ze strefami i księżyce są wycięte z pola skał (`strefaBezSkal`), więc nic nie wisi nad gruntem.

## Podróż (mini-symulacja na modelu lotu gry)

| | przed | po |
|---|---|---|
| z 400 miejsc nad Marsem do Ziemi: kończy ponad 1 km od płaszczyzny gry | 370 | 0 |
| największa odległość od płaszczyzny po przylocie | 3346 km | 11 m (dzisiejszy układ 145 m) |

Czasy między wszystkimi parami planet, 4 miejsca startu na planetę [s]:

| | mediana | 95% podróży poniżej | najdłuższa |
|---|---|---|---|
| dzisiejszy układ ×10, ziarno gry | 38,7 | 67,2 | 75,9 |
| duży układ, ziarno gry | 41,7 | 67,7 | 84,7 |
| duży układ, ziarno 7 | 41,8 | 69,3 | 92,2 |
| duży układ, ziarno 0 | 46,2 | 83,2 | 116,8 (Uran → Saturn) |

Dłuższe są podróże z drugiej strony olbrzyma: objazd to trzy albo cztery skoki, a każdy ma swój najkrótszy czas.
Skok zaczęty przy dużej planecie nie zwalnia przy niej samej. Bez tego 95% podróży kończyło się poniżej 71,5 s zamiast 67,7 s,
a najdłuższa trwała 93,9 s zamiast 84,7 s.

W prawdziwej grze (`uklad-gra.mjs --sceny podroze`, Chrome headless, jedna gra bez przeładowania, 0 błędów, 0 pipeline'ów w klatce):

| podróż | czas | skoki | błąd dolotu | wysokość nad płaszczyzną po przylocie |
|---|---|---|---|---|
| start → Mars | 53,8 s | 3 | 671 m | 7 m |
| Mars → Merkury | 40,5 s | 1 | 573 m | 7 m |
| Merkury → Luna | 48,9 s | 2 | 356 m | 7 m |
| Luna → Ziemia | 20,0 s | 1 | 280 m | 7 m |

Przed zmianą start → Mars trwał 57 s (`SKALA-x10-2026-12-14.md`).

## Klatka i ładowanie

2560 × 1440, Chrome headless, RTX 5080, mediana 90 klatek, dwa przebiegi po kolei (`uklad-gra.mjs --sceny start --lot ziemiaSol`).
Oba układy mają Ziemię w skali lotu i start 400 km nad nią. Karta i procesor były w tym czasie używane też przez inne sesje,
więc różnice poniżej ok. 0,5 ms GPU i kilku ms CPU nic nie znaczą.

| kadr | dzisiejszy: GPU / CPU [ms] | duży: GPU / CPU [ms] |
|---|---|---|
| start gry | 2,15 / 11,4 | 1,74 / 9,3 |
| cała kula Ziemi | 1,83 / 8,0 | 1,54 / 5,5 |
| ku Słońcu | 1,55 / 12,0 | 1,74 / 9,7 |

Ładowanie: 135 s i 119 s, 0 pipeline'ów w klatce, 0 błędów. Przy 1600 × 900 w dużym układzie karta liczy 0,5–2,1 ms w każdym
z 13 kadrów (start i dziesięć ciał z trzech promieni).

## Lądowanie na kilku ciałach w jednej grze

Shadery Marsa, Ziemi, Merkurego i Luny powstają na ekranie ładowania. Dane terenu ma najwyżej jedna planeta, a zmieniają się
podczas podróży. Zasady: reguła `duzy-uklad`.

Jedna gra bez przeładowania (`uklad-gra.mjs --sceny ladowania`, 1600 × 900): 0 błędów, 0 pipeline'ów w klatce, na każdym ciele
Atlas stanął na podporach.

| ciało | dane gotowe po TRAVEL TO [s] | podróż [s] | zejście z orbity na grunt [s] | karta na gruncie [ms] |
|---|---|---|---|---|
| Mars | 3,8 | 41 | 55 | 4,0 |
| Merkury | 1,1 | 41 | 60 | 3,1 |
| Luna | 1,6 | 58 | 55 | 2,3 |
| Ziemia (powrót, strona nocna) | 4,6 | 22 | 57 | 4,4 |

Ładowanie gry i klatka, 2560 × 1440, dwa przebiegi po kolei (`--sceny start --lot ziemiaSol`):

| | dzisiejszy układ z samą Ziemią | duży układ, cztery ciała |
|---|---|---|
| ładowanie | 82 s | 86 s |
| start gry, karta / procesor | 1,6 / 7,0 ms | 1,4 / 9,2 ms |
| cała kula Ziemi | 1,8 / 4,6 ms | 1,5 / 7,0 ms |
| ku Słońcu | 1,9 / 7,5 ms | 1,7 / 7,7 ms |
| tekstury na karcie | 4443 MiB | 4647 MiB |

Czas procesora zmienia się między przebiegami o kilka ms, bo obok pracowały inne sesje (we wcześniejszej parze przebiegów duży
układ był szybszy: 9,3 wobec 11,4 ms).

Pamięć: przy lotach między ciałami tekstury zajmują 4,26 GiB (Merkury, Luna), 4,41 (Ziemia) i 4,51 (Mars), po każdej wymianie
tyle samo, więc nic nie zostaje. W dzisiejszym układzie z samym Marsem 4,63, z samym Merkurym 4,32.

Przestoje klatek ponad 40 ms. Najdłuższa klatka z wymianą w toku: Mars 43 ms, Ziemia 145–183 ms, Merkury i Luna poniżej 40 ms.
W osobnym profilu samej wymiany najdłuższe zadanie strony: Mars 100 ms, Merkury 54 ms, Ziemia poniżej 50 ms.
Pojedyncze przestoje 100–600 ms w skoku i w zejściu (raz 1,1 s) zdarzają się też bez wymiany: lot na Wenus do 531 ms, zejście na
Merkurego w dzisiejszym układzie 277, 249 i 239 ms. Profil całego lotu na Marsa pokazał, że strona stoi wtedy w wywołaniach
WebGPU (`setPipeline`, `writeBuffer`, `createView`), czyli czeka na proces karty. Karty używały w tym czasie inne sesje. Na
spokojnym komputerze nie mierzone.

Namiar myszą (`--sceny namiar`): przytrzymanie kursora na Marsie, Merkurym, Jowiszu, Lunie i Ziemi wybiera cel, prawy klik rusza
w drogę. Radar dostaje wszystkie 10 ciał.

Ładowanie mieści cztery planety, bo typy węzłów w fazie `generate` są pamiętane (`src/3d/tsl/pamiecTypow.js`). Budowa shaderów
jednej planety z powietrzem w Node trwała 18–20 s procesora, z czego ponad połowę zajmowało pytanie o typy. Po zmianie jest o ok.
40% krótsza, a WGSL jest identyczny.

## Ring Terra Novy przy Ziemi i start gry

Ten sam ring co nad Planetą 21, 350 km nad gruntem. Zmienia się tylko promień: oś kanału 6721 km od środka Ziemi (nad Planetą 21
6025 km), 22 320 przęseł, 1062 bramy, 1146 powtórzeń planu miasta. Wymiary w metrach zostają. Kadłub ringu zaczyna się 328 km nad
gruntem, czyli nad strefą lotu (310 km). Za tarczą Ziemi ring znika 4360 km dalej (nad Planetą 21 4130 km), więc nawierzchnia
sięga o 120 sektorów dalej.

Start: przed bramą G0001, 17,8 km od osi kanału, dziobem do wlotu. W prowadzi prosto do miasta. Kukły stoją 50 km od osi.

Trasy (mini-symulacja na modelu lotu gry, dwa ziarna, test `podroz3D`): żadna podróż do ringu, na Ziemię ani obok niej nie wchodzi
w zabudowę. Dolot na Ziemię leży 350 km nad płaszczyzną ringu. Przy z = 0 skok na Ziemię szedłby przez miasto.

| Podróż | czas |
|---|---|
| ring → Ziemia / Luna / Mars / Merkury | 11 / 33 / 37 / 31 s |
| Ziemia / Luna / Mars / Merkury → ring, z ustawieniem dzioba do bramy | 32 / 43 / 44 / 42 s |

Przy okazji poprawione w automacie podróży:
- Po skoku prawie w pion (poniżej 1,2° od pionu) kurs zostaje dawny, a S rozpędzał okręt do tyłu. Podróż się nie kończyła
  (1 z 400 miejsc nad Marsem).
- Gdy przelot rósł tuż przed wyjściem ze skoku, rampa była za długa i okręt lądował 9 km za punktem, 1,5 km w atmosferze Wenus
  (Luna → Wenus, ziarno 424242).
