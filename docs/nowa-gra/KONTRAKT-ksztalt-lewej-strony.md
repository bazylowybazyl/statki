# Kształt lewej strony ringu i wieże: umowa między częściami

> 2026-12-25. Z tej umowy pracują równocześnie cztery osoby: MODELE, UKŁAD I KOLIZJE, BURTA I POKŁAD, OBRAZ WIEŻ. Zmienia ją tylko sesja prowadząca.
> Nadrzędne są słowa użytkownika (w głównym folderze repozytorium): `.tmp/lewa21/przyciecie/DECYZJA.md` i `.tmp/tor21/siec/WIZJA-uzytkownika-lewa-strona.md`.
> Przyjęty projekt i obrazy: `.tmp/lewa21/przyciecie/` (`wynik.json`, rysunki 1–5, `koncepcja-1…6.png`). Szyny, parkingi i stacje opisuje `KONTRAKT-lewa-strona-i-kolej.md`, kolizje `KONTRAKT-kolizje-ringu.md`.
> Liczby są policzone na kodzie tej gałęzi (a08da217). Wzór układu do przeniesienia: `.tmp/lewa21/ksztalt/skrypty/wieze21.proto.mjs`, gotowe liczby wież i elementów muru `wieze21.json` obok, tabela przęseł `.tmp/lewa21/ksztalt/sylwetka-przesla.csv`. Skrypty projektu dają na tym kodzie te same liczby co wcześniej.
> **[Z]**: zmierzone na modelach albo policzone modułem gry. Reszta to projekt z tej umowy.

## 0. W skrócie

1. Lewy brzeg ma trzy szerokości: 5500 m przy samych szynach, 8900 m przy dokach, 10 600 m przy bramach, portach, stacji, parkingach i dworcu. Między nimi skosy pod jednym kątem. Tylko w mieście przy starcie, na obu planetach. Reszta ringu zostaje co do bitu jak dziś.
2. Wąski kształt robi sam kadłub ringu: dostaje 42 nowe wiersze i zmienny lewy profil. Osobnej siatki burty nie ma.
3. Każda wieża jest odbita w pionie względem płaszczyzny **z = −2371**. To dokładnie połowa między krawędzią pokładu (−842) a dolną krawędzią kadłuba (−3900), więc góra i dół mają te same odległości od muru.
4. Wież jest 89 na Ziemi i 87 na Planecie 21: 33 wielkie, 40 na murze, 16 na molach bram (Planeta 21: 32, 39, 16). Kul i działek razem 543 (529).
5. Kule: 900 m na wielkiej wieży, 500 m na wieży na murze, 260 m na molu. To 0,62–0,66 średnicy baszty, jak na obrazach.
6. Przedpole w pasie 3–16 km jest zakryte w 97–100% na każdej wysokości, a przy wąskim murze w 100% już od 1,5 km [Z]. Pod ringiem luki nie ma.
7. Wieże obracają się i celują. Nie strzelają. Dane są ułożone tak, żeby strzelanie doszło bez zmiany formatu.

### Co zmieniłem wobec projektu i dlaczego

| Projekt | Umowa | Powód [Z] |
|---|---|---|
| wieża bramy 3400 m od jej osi | 3784 m (dwa przęsła) | głowica bramy sięga 2829 m w bok aż do boku 13 100, baszta wchodziłaby w nią na 130 m |
| wieże na murze przed portami na boku 11 930 | na boku 12 800 (H02, M03, P04) i 13 350 (R01) | lica portów sięgają 12 640 i 13 200, wieże stałyby w środku budynków |
| wieża na km 3,8 | nie ma jej | stała w wylocie doku D01, którym okręt wlatuje do R01 |
| trzy wieże na murze przed halą C | para wielkich wież po bokach C03 | C03 to też brama z kosmosu, a jedna z trzech stała w jej świetle |
| wieża przy Bramie miasta na km 302,2 | km 300,8 | Brama zaczyna się 900 m przed końcem miasta |
| kil przesunięty i rozciągnięty o 2,5% | nowy zestaw elementów muru | na skosie do wąskiego muru lico biegnie pod innym kątem (65,7° wobec 60,9°) i kil trzeba by rozciągnąć o 22% |
| wąski profil na całym ringu i osobna siatka pogrubień | zmienny profil tylko w mieście przy starcie | punkt 2.3 |

## 1. Osie, znaki, jednostki

- `s` [m]: droga po osi kanału od R01, rośnie z lotem ku Bramie. Przęsło `k` zajmuje `[k, k + 1) · K`, `K = orbita.krok` (Ziemia 1891,993, Planeta 21 1891,958). Miejsca w tej umowie podane w przęsłach są dokładne, kilometry są dla Ziemi.
- `bok` [m]: od osi kanału, dodatni ku kosmosowi. `z` [m]: 0 to płaszczyzna gry, pokład −842.
- `W(s)`: bok krawędzi pokładu. `lico(s)`: bok pionowej ściany (W + 1200 przy W ≥ 8900, W + 400 przy 5500).
- Kierunek w poziomie `α` [rad]: 0 ku kosmosowi, + z lotem. Podniesienie `ε` [rad]: + w górę świata. Kierunek w osiach (s, bok, z): `(sin α · cos ε, cos α · cos ε, sin ε)`. Tak samo dla górnych i dolnych kul: **kąty są zawsze w osiach ringu, nigdy względem wieży**.
- Modele: metry, `+X` z lotem, `+Y` kosmos, `+Z` góra. Na ringu model obraca się o `kat − s / r − π/2`, jak dziś w `przesla21.js`.

## 2. Kształt

### 2.1. Szerokość krawędzi na każdym przęśle

Połówki przęseł są dokładne. **A** to skos 10 600 ↔ 8900 na pół przęsła, **B** skos 8900 ↔ 5500 na jedno przęsło. 10 600 ↔ 5500 to A i B razem, półtora przęsła.

| Przęsła | Krawędź | Co stoi | | Przęsła | Krawędź | Co stoi |
|---|---|---|---|---|---|---|
| −34 … −28 | 10 600 | brama G1062, parking | | 81,5 … 92 | **5500** | szyny M3 |
| −28 … −27,5 | A | dok | | 92 … 93 | B | szyny |
| −27,5 … −22,5 | 8900 | 6 doków | | 93 … 95 | 8900 | doki |
| −22,5 … −22 | A | dok | | 95 … 95,5 | A | dok |
| −22 … 5 | 10 600 | H02, doki, G0001, PORT, R01 | | 95,5 … 101 | 10 600 | G0005, przystanek |
| 5 … 5,5 | A | zajezdnia | | 101 … 102,5 | A + B | szyny |
| 5,5 … 9,5 | 8900 | zajezdnia | | 102,5 … 110 | **5500** | szyny M4 |
| 9,5 … 10 | A | zajezdnia | | 110 … 111 | B | szyny |
| 10 … 43 | 10 600 | M03, doki, hala C, G0002, P04 | | 111 … 113 | 8900 | doki |
| 43 … 44,5 | A + B | szyny | | 113 … 113,5 | A | dok |
| 44,5 … 46 | **5500** | szyny M1 | | 113,5 … 123 | 10 600 | G0006, przystanek, parking |
| 46 … 47 | B | szyny | | 123 … 124,5 | A + B | szyny |
| 47 … 49 | 8900 | doki | | 124,5 … 135 | **5500** | szyny M5 |
| 49 … 49,5 | A | dok | | 135 … 136 | B | szyny |
| 49,5 … 59 | 10 600 | G0003, przystanek, parking | | 136 … 138 | 8900 | doki |
| 59 … 60,5 | A + B | szyny | | 138 … 138,5 | A | dok |
| 60,5 … 71 | **5500** | szyny M2 | | 138,5 … 160 | 10 600 | G0007, doki, dworzec, parking, doki |
| 71 … 72 | B | szyny | | 160 … | koniec miasta | Brama |
| 72 … 74 | 8900 | doki | | | | |
| 74 … 74,5 | A | dok | | | | |
| 74,5 … 80 | 10 600 | G0004, przystanek | | | | |
| 80 … 81,5 | A + B | szyny | | | | |

- **Planeta 21** różni się tylko na zachodzie: −29 … −25,5 to 10 600 (brama G0952), −25,5 … −25 skos A, −25 … −22,5 to 8900. Od przęsła −22 obie planety są takie same.
- Zakres miasta na zachodzie zaczyna się pierwszą bramą przed H02 (`sektorBramy21(o, −1) − 1`), a kończy przęsłem 159. Poza nim `W = 10 600` i nic z tej umowy tam nie stoi.
- Reguła, z której wychodzi tabela, jest we wzorze (`brzeg`): stopień z tego, co stoi w przęśle; przy bramie pełna szerokość pół przęsła dalej; ostatnie trzy przęsła pełne; za krótkie wcięcia zostają wypełnione. Skos zawsze wchodzi w stronę szyn. Następne miasto to następny wiersz tabeli miast z polem `brzeg`, bez zmian w kodzie.
- Bilans km −60…303 [Z]: pokład 3143 → 2615 km², 77 km prostego wąskiego muru, doki 31 z 31, miejsca parkingowe 2579 z 2579.

### 2.2. Trzy przekroje i wszystko między nimi

Lewa część profilu kadłuba, dziesięć punktów [bok, z] od krawędzi pokładu w dół. Role barw zostają z `profilKadluba21`. Szerokości pośrednie: **każdy punkt po prostej od W** między dwiema sąsiednimi kolumnami.

| Punkt | W = 10 600 (dziś) | W = 8900 | W = 5500 |
|---|---|---|---|
| krawędź pokładu | 10 600, −842 | 8900, −842 | 5500, −842 |
| skos górny | 11 200, −1090 | 9500, −1090 | 5690, −960 |
| półka | 11 480, −1090 | 9780, −1090 | 5760, −960 |
| lico, góra | 11 800, −1360 | 10 100, −1360 | 5900, −1360 |
| pas bursztynowy | 11 800, −1740 i −1760 | 10 100, −1740 i −1760 | 5900, −1740 i −1760 |
| lico, dół | 11 800, −2540 | 10 100, −2540 | 5900, −2540 |
| **dolna krawędź** | 10 400, −3900 | 8700, −3900 | 5700, −3900 |
| spód | 8230, −3900 | 7700, −3900 | 5630, −4125 |
| koniec spodu | 7020, −4350 | 7020, −4350 | 5560, −4350 |

- Dolna krawędź leży wszędzie na z = −3900, tak daleko od płaszczyzny odbicia jak pokład. Po niej biegnie dolna linia światła.
- Kierunki skosów względem lotu: krawędź pokładu 60,9° (A: 1945 m, B: 3891 m), lico A 60,9° (1945 m), lico B 65,7° (4606 m).
- Najwęższy profil mija komorę (5450, −4290) o ok. 120 m. Komory i tunel boczny leżą tylko pod W ≥ 8900, a wykopy, portale i rury sięgają najwyżej boku 4960, więc mieszczą się też w najwęższym [Z]. Pilnuje tego test.
- Przekrój pokładu w poprzek: bez zmian do boku 5400. Na W = 5500 zaraz za aleją (5200…5400) jest krawędź. Na W = 8900 za dokiem (do 8198) biegnie jeden pas dojazdu 8560…8840. Droga z kosmosu 8500…10 200 jest tylko tam, gdzie całe przęsło ma 10 600.

### 2.3. Bryła kadłuba: zmienny profil tylko w mieście przy starcie

Kadłub jest jedną stałą siatką z 3318 wierszami (Planeta 21: 3307), 280 tys. trójkątów i 24,6 MB [Z]. Decyzja: `wierszeKorpusu21` dostaje wiersz w każdym węźle brzegu i w każdym przejściu przez 8900, a `korpusOrbity21` bierze lewe dziesięć punktów z `profil(s)`.

- **Koszt**: 42 wiersze, 6720 trójkątów, 0,29 MB [Z]. Zero pracy na klatkę, zero nowych rysunków, ten sam materiał.
- **Z daleka**: kształt jest w siatce zawsze, na każdej odległości, więc nic się nie przełącza i nie wyskakuje. Osobna siatka jadąca za okiem zmieniałaby zarys co przęsło, a przy wierszach co 24 przęsła pogrubienia za horyzontem byłyby łamaną 45-kilometrową.
- **Dla kolizji**: jeden wzór `W(s)` i jeden profil czytają kadłub, pole ścian, kamera i pokład. Wąski kadłub na całym ringu ruszyłby pole ścian, wygląd i testy na 42 tys. km, gdzie nic się nie zmienia.
- **Na później**: jedno miasto to 0,3 MB, dwanaście miast 3,5 MB. Dopiero zwężanie całego obwodu (ok. 34 MB) wymagałoby siatki przy oku.

Uwagi:
- Profil wzorcowy (`profil` z rolami barw) zostaje dzisiejszy, zmieniają się tylko punkty w wierszach. Dzięki temu `polePokladu`, ściany krawędzi miast i gródź pod portem działają bez zmian: w tych miejscach W = 10 600.
- `POD_POKLADEM` w `kadlubPrzerwy21.js` ma na stałe pas 5130…10 600: jego dalszy brzeg to teraz `W(s) − 40` w każdym wierszu.
- Pokład i kadłub mają wspólną krawędź, więc pokład **zawsze, na każdej odległości**, ma wiersze we wszystkich węzłach brzegu (lista `stale` w `wiersze.js`). Bez nich dalekie wiersze co 3–24 przęsła dałyby płyty wystające w kosmos albo dziury.
- Bez przerwy na tor (dawny układ bez kolei) miasta nie ma, więc `W = 10 600` wszędzie i nie ma wież.

### 2.4. Parkingi M2 i M5, nalot małych statków

- `M2-P` przechodzi z przęseł 59–62 na **55–58**, `M5-P` ze 123–126 na **119–122**: zaraz za przystankiem, z tą samą liczbą miejsc (po 392) i tym samym `id`. Obsada łóż losuje się z numeru przęsła, więc w tych dwóch parkingach staną inne statki, i tak ma być. W regule `ciag` parking zaczyna się od `a + 2`. Przęsła 59–62 i 123–126 stają się szyną. Windy, sloty i szyny bez zmian.
- Dzisiejszy nalot małych statków **przecina nowe wieże** na sześciu z siedmiu sprawdzonych parkingów [Z], bo statek skręca ku swojemu łożu jeszcze przed krawędzią. Nowa droga: korytarz prosto przez **okno nalotu**, zejście nad drogę z kosmosu (bok 9350), dalej wzdłuż drogi do swojego łoża i dopiero wtedy w bok nad łoże. Odlot tą samą drogą od końca. Na drodze najwyżej 160 m/s, razem do 60 s.
- Okno podaje układ w `parking.nalot = { s, szer }`. Statek mija bok 9800…16 000 wewnątrz okna, z zapasem 60 m.

| Parking | Oś okna (km) | Szerokość |
|---|---|---|
| P−31 (tylko Ziemia) | −55,94 | 1200 |
| PORT | −12,42 | 1200 |
| M2 | 103,00 | 1200 |
| M2-P | 107,84 | 1200 |
| M3 | 150,14 | 880 |
| M4 | 189,87 | 880 |
| M5 | 224,08 | 1200 |
| M5-P | 228,93 | 1200 |
| TN-B | 291,37 | 1200 |

## 3. Wieże

### 3.1. Rodzaje i wymiary

Płaszczyzna odbicia wielkich wież i wież na murze: z = −2371, wież na molach: z = −930. Dolna część to górna obrócona o 180° wokół osi `+Y`, nie lustro, więc trójkąty i normalne zostają prawidłowe.

| [m] | `rog` wielka | `mur` na murze | `molo` |
|---|---|---|---|
| promień baszty / korony | 700 / 770 | 380 / 426 | 210 / 236 |
| podłoga korony górnej / dolnej | −610 / −4132 | −680 / −4062 | −640 / −1220 |
| oś od krawędzi pokładu | 780 wzdłuż dwusiecznej rogu | 1330, na wąskim murze 530 | bok 14 900, ±2330 od osi bramy |
| kula na koronach: promień R | **450** | **250** | **130** |
| środek kuli górnej / dolnej | −330 / −4412 | −525 / −4217 | −560 / −1300 |
| wierzchołek górnej / dolnej | +120 / −4862 | −275 / −4467 | −430 / −1430 |
| kula w ścianie: R, od osi baszty | 230, 780, z = −2371 | 130, 425, z = −2371 | brak |
| działka: R, od osi, kąt od czoła | 90, 655, ±100° | 60, 350, ±95° | brak |
| działka, środek górnych / dolnych | −554 / −4188 | −640 / −4102 | brak |

- Każda wielka wieża i wieża na murze ma 7 ruchomych kul: dwie wielkie, jedną w ścianie, cztery działka (dwa u góry, dwa u dołu). Wieża na molu ma dwie.
- **Zarys baszty** (promień, z), górna połowa; dolna to jej odbicie: `rog` (770, −610) (770, −900) (700, −1130) (700, −2371); `mur` (426, −680) (426, −860) (380, −1040) (380, −2371); `molo` (236, −640) (236, −700) (210, −760) (210, −930). To jest też bryła kolizji, więc model trzyma się go do 5 m.
- **Kula w ruchu** zajmuje promień 1,25 R (klin). Ta sama wartość jest bryłą kolizji i zapasem dla sąsiadów.
- Wielka wieża wystaje kulą 120 m ponad płaszczyznę gry: okręt lecący tuż przy rogu na z = 0 w nią uderzy, tak jak w głowicę bramy. Nad wieżami na murze przeleci.

### 3.2. Miejsca

`id` jest stałe i nie zależy od kolejności: `G0004b` to wieża bramy G0004 od strony lotu, `R59` róg w węźle przęsła 59, `M65` mur na styku 65, `R01a`, `C03b`, `P04a` wieże przy porcie. Mola: `G0001ma`, `G0001mb`.

| Rodzaj | Gdzie (km / bok, zwrot) |
|---|---|
| **`rog` przy bramach** (16), oś bramy ± 2 przęsła | G1062 −65,27 i −57,71; G0001 −21,76 i −14,19; G0002 57,71 i 65,27; G0004b 148,52; G0003b 101,22; G0005b 188,25; G0006b 222,31; G0007b 269,61: bok 11 380, zwrot 0. Od strony doków stoją na rogu: G0003a 93,26; G0004a 140,56; G0005a 180,29; G0006a 214,35; G0007a 261,65: bok 11 272, zwrot −30,5° |
| **`rog` na rogach** (14) | R−28 −52,58; R5 9,86; R43 81,75; R59 112,02; R80 151,75; R101 191,49; R123 233,11: bok 11 272, zwrot +30,5°. R−22 −42,02; R10 18,52: bok 11 272, zwrot −30,5°. R47 88,53; R72 135,83; R93 175,56; R111 209,62; R136 256,92: bok 9572, zwrot −30,5° |
| **`rog` specjalne** (3) | C03a 45,00 i C03b 53,00: bok 13 350, zwrot 0. BM 300,82: bok 11 380, zwrot 0 |
| **`mur` na wąskim** (23), bok 6030 | M46 87,03; M61 … M71 co 2: 115,41 … 134,33; M82 … M92 co 2: 155,14 … 174,06; M104 … M110 co 2: 196,77 … 208,12; M125 … M135 co 2: 236,50 … 255,42 |
| **`mur` na dokach i pełnym brzegu** (9) | bok 10 230: M−25 −47,30; M8 15,14. Bok 11 930: M20 37,84; M56 105,95; M120 227,04; M146 276,23; M149 281,91; M152 287,58; M156 295,15 |
| **`mur` przy portach** (8) | H02 −38,00 i −28,00; M03 22,00 i 32,00; P04 69,00 i 79,00: bok 12 800. R01 −6,20 i 6,20: bok 13 350 |
| **`molo`** (16) | oś każdej z ośmiu bram ± 2330 m, bok 14 900, zwrot ± 20° |

Planeta 21: G0952 −55,81 i −47,85 zamiast G1062, nie ma R−28 i M−25, reszta taka sama z dokładnością do 10 m. Dokładne liczby: `wieze21.json`.

**Sprawdzone przeszkody** [Z]:

- Droga okrętu do bramy G (szerokość 3840, z −595…1110): od wieży na molu 174 m, od wielkiej wieży 1094 m. Molo ma na końcu 14 650…15 116, więc baszta na 14 900 opiera się o jego róg.
- C03: 1130 m od światła wjazdu. Doki D01 i D02 w R01: 1614 m.
- Dworzec Centralny (km 272…288): kurierzy mijają wieże o 957 m, jachty i liniowce o co najmniej 1590 m. Droga jest wolna i nie trzeba jej ruszać.
- Szlaki bram: prom 1096 m od wieży na molu i 1469 m od wielkiej.
- Pierwszy kadr gry: portal, znak i hala stacji PORT są widoczne nad wieżą G0001b, dopóki oko jest co najmniej 1,2 km nad płaszczyzną gry. Przy niższym oku wieża zasłania dół portalu.
- R43 wchodzi koroną 112 m w cokół P04 na z = −860. Tak ma zostać.

### 3.3. Ruch i pole ostrzału

| | wielka i średnia | w ścianie | działko |
|---|---|---|---|
| obrót | 360° | ±85° od zwrotu wieży | 360° |
| podniesienie górnej (dolna odwrotnie) | −12…+85° | ±70° | −25…+85° |
| obrót / podnoszenie, najwyżej | R 450: 8 i 6 °/s; R 250: 12 i 9; R 130: 18 i 14 | 14 i 12 °/s | 60 i 60 °/s |
| rozpęd | pełna prędkość po 1,5 s | 1 s | 0,25 s |
| zasięg | R 450: 27,2 km, pozostałe 13,6 km | 13,6 km | 4,4 km |

Wielka kula przy działku na własnej koronie (±20° od jego kierunku) trzyma podniesienie co najmniej 1° na wielkiej wieży i 5° na wieży na murze, żeby klin go nie dotknął. Dolna odwrotnie.

**Zakaz.** Promień nie może przejść przez ring, kanał, miasto, doki, porty, bramy, mola ani przestrzeń statków nad nimi. Zakazane wysokości nad miejscem (s, bok):

| Gdzie | Od z | Do z |
|---|---|---|
| nad lewą stroną, bok 2300…W | −4600 | pokład, parking, zajezdnia, doki 1200; dworzec 1900; brama 3600; P04 3400; R01 i M03 4700; H02 5100; hala C 4500 |
| nad kanałem, bok ±2300 | −4600 | 2000 |
| nad miastem, bok < −2300 | −4600, od boku −3100: −5800 | 10 000 |
| skos i lico z ramami, W…lico + 450 | −3960 | −780 |
| głowica bramy, ±2850 od osi, bok do 13 200 | −2750 | 3600 |
| molo, ±2500 od osi, bok do 15 150 | −1230…−2750 | −590 (kioski na rogach 400) |
| przed R01 (±7600) do boku 13 300, przed halą C (±5500) do 13 000 | −3960 | jak ich pułap |
| przed H02, M03, P04 do boku 12 150 / 12 750 | −3960 | pułap portu / −450 |
| Brama miasta i odkryty tor, s od końca miasta − 900 | −9000 | 14 000 |

- Z tego powstaje **maska** kuli: dla 72 kierunków co 5° dozwolone podniesienie [od, do] i droga, na której nie ma nic zakazanego. Format w punkcie 4.2.
- **Korytarze** statków są osobno, jako pudełka, bo cel bliżej niż korytarz wolno trafić: droga do bramy (±1750 od osi, bok 13 100…30 000, z −640…1120) i okna nalotu (szerokość okna, bok W…16 000, z −740…760). Promień nie może ich przeciąć przed celem ani 1 km za nim.

**Pokrycie** (Ziemia, co 700 m brzegu, duże i średnie kule bez działek; udział miejsc w zasięgu i średnia liczba kul) [Z]:

| z \ od lica | 0,5 km | 1,5 km | 3 km | 5 km | 8 km | 12 km | 16 km |
|---|---|---|---|---|---|---|---|
| +12 000 | 99% / 4 | 100% / 4 | 100% / 4 | 100% / 3 | 100% / 3 | 100% / 3 | 100% / 3 |
| +4000 | 90% / 5 | 96% / 6 | 100% / 8 | 100% / 9 | 100% / 8 | 100% / 5 | 100% / 3 |
| +1500 | 96% / 5 | 92% / 6 | 99% / 8 | 99% / 8 | 99% / 8 | 98% / 6 | 98% / 3 |
| 0 | 89% / 3 | 94% / 6 | 97% / 9 | 99% / 10 | 100% / 10 | 100% / 8 | 100% / 5 |
| −2500 | 68% / 1 | 95% / 4 | 100% / 8 | 100% / 11 | 100% / 13 | 100% / 13 | 100% / 7 |
| −5000 | 100% / 8 | 100% / 10 | 100% / 11 | 100% / 12 | 100% / 12 | 100% / 9 | 100% / 5 |
| −12 000 | 100% / 8 | 100% / 8 | 100% / 9 | 100% / 10 | 100% / 9 | 100% / 4 | 100% / 4 |

- Przy samym wąskim murze jest 100% od 1,5 km i co najmniej 94% od 0,5 km. Od 1,5 km braki przy z = 0…4000 leżą w cieniu bram i na brzegu korytarzy, gdzie strzelać nie wolno. Bliżej niż 1 km od lica, na wysokości samego muru, zostaje martwe pole przy długich ścianach portów. Górą i dołem pilnują go działka, w połowie wysokości nikt.
- **Pod ringiem**: pod całą lewą stroną i kanałem 100% od z = −8000 w dół, pod miastem do boku −4000 100% od −11 000, do boku −12 000 od 82 do 96%. Dalej ku planecie nic nie sięga.
- **Nad miastem** ten brzeg nie broni (0–57%). To osobny temat, poza tą umową.

## 4. Styki

### 4.1. Brzeg: `src/game/ringStocznia/brzeg21.js` (nowy, czysty)

```js
export const W_WASKI = 5500, W_DOKI = 8900, W_PELNY = 10600, PROFILE_BRZEGU;
export const brzegOrbity21 = (o) => (o.brzeg21 ??= utworzBrzeg21(o));     // po `ustawPrzerwe21`; pole `brzeg21: null` od razu w `planOrbity21` i `liczbyOrbity21`
utworzBrzeg21(o) → {
  szer(s), nachylenie(s), lico(s),      // [m], [m/m], [m]; dowolne okrążenie, bez alokacji
  profil(s, wy),                        // wy = Float64Array(20): dziesięć punktów [bok, z] z tabeli 2.2
  wezly,                                // Float64Array [s, W] × n rosnąco, razem z przejściami przez 8900
  pelne(k),                             // 1, gdy całe przęsło ma 10 600
  droga(k),                             // 2 droga z kosmosu, 1 jeden pas dojazdu za dokami, 0 nic
  burta(k, stawiaj)                     // elementy muru w przęśle: stawiaj(id, s, bok, kat, dl, odmiana, zwrot)
}
```

- `burta` woła elementy z punktu 5.2. `kat` [rad]: 0 wzdłuż lotu, + ku kosmosowi; model stoi środkiem długości w (s, bok), a `dl` rozciąga go wzdłuż własnej osi X (0,97…1,03). `zwrot` −1 odbija X. Dla `spod-skos-*` `bok` = 0 i `kat` = 0, bo model ma bezwzględny bok.
- W bramach, portach i hali C `burta` nic nie stawia. W zakresie miasta poza nimi **zastępuje dzisiejszy kil**: `coStoi21` daje tam `CO21.kil` tylko pod bramami. Poza miastem kil i skraj jak dziś.
- `L.moduly` woła `skraj` tylko w połówkach przęseł, które mają 10 600. Na innych krawędzią jest `gzyms` z `burta`.
- W `lewa21.js` zmienia się tylko: miejsce parkingu w `ciag`, pole `brzeg` w `MIASTA_LEWEJ`, `nalot` w parkingach, warunek przy `skraj`. Reszta mieszka w nowym pliku. `orbita21.js`, `brzeg21.js` i `lewa21.js` importują się nawzajem: wartości z drugiego modułu czytaj w funkcjach, nie na poziomie modułu.

### 4.2. Wieże: `src/game/ringStocznia/wieze21.js` (nowy, czysty)

```js
export const RODZAJE_WIEZ;              // tabela 3.1 razem z zarysem baszty
export const wiezeOrbity21 = (o) => (o.wieze21 ??= utworzWieze21(o));      // pole `wieze21: null` od razu w orbicie, jak wyżej
utworzWieze21(o) → {
  wieze: [{ id, rodzaj: 'rog' | 'mur' | 'molo', k, s, bok, kurs, konsola: '' | 'mur' | 'port' | 'c03', kule: [nr…] }],       // rosnąco po s
  kule:  [{ nr, id, wieza, model: 'wielka' | 'srednia' | 'mala' | 'dzialko', strona: 'gora' | 'dol' | 'sciana', s, bok, z, R, zasieg, kurs }],
  maska(nr),                            // Uint8Array(216) albo null, dopóki niepoliczona
  liczMaski(oko, budzet),               // porcjami, najbliższe wieże pierwsze; true, gdy wszystko do 60 km gotowe
  korytarze,                            // Float64Array [s0, s1, bok0, bok1, z0, z1] × n
  wolno(nr, s, bok, z),                 // czy kula sięga celu: zasięg, podniesienie, maska, korytarze; bez alokacji
  wPoblizu(s, zasieg, wy)               // numery wież w zasięgu → liczba, bez alokacji
}
```

- `kule[].id`: `<wieża>:<gniazdo>`, gniazda `G`, `D`, `S`, `dG1`, `dG2`, `dD1`, `dD2` (góra, dół, ściana, działka). Po tym id przyszłe strzelanie zapisze zniszczenie.
- **Maska**: po trzy bajty na kierunek `i` (α = i · 5°): podniesienie od + 90, do + 90 (od > do: zamknięte) i wolna droga × 120 m. Cel jest dozwolony, gdy mieści się w podniesieniu albo leży bliżej niż wolna droga minus 1 km. Każdy kierunek liczy najgorszy z trzech promieni (−2,4°, 0, +2,4°).
- Cała lista masek to ok. 1 s w prostym wzorze [Z], więc nigdy naraz: najwyżej 0,3 ms na klatkę, co najmniej jeden kierunek na wywołanie. Kula bez maski stoi w spoczynku.
- Orbita jedzie do workera jako liczby (`liczbyOrbity21`), a worker buduje tę samą listę u siebie.

### 4.3. Stan w czasie: `src/game/wieze21/stan.js` (nowy, czysty, bez three i DOM)

```js
utworzStanWiez21(W, { dt = 1 / 60 } = {}) → {      // W — wynik `wiezeOrbity21`
  KAT, POCHYL: Float32Array(n),         // α, ε [rad] w osiach ringu, na koniec kroku; KAT0, POCHYL0 na początek (obraz miesza po alfie)
  CEL: Int32Array(n),                   // id celu albo −1
  TRYB: Uint8Array(n),                  // 0 śpi, 1 patroluje, 2 naprowadza, 3 na celu (błąd < 0,5°)
  krok(czas, CELE, ile, okoS),          // jeden krok gry; budzi wieże do 60 km od oka
  spoczynek(nr, czas, wy),              // [α, ε] patrolu wprost z czasu, bez stanu
  wylot(nr, wy)                         // [s, bok, z, ds, dbok, dz]: czoło szczeliny i kierunek wiązki
}
CELE: Float64Array, po 8 liczb: id, s, bok, z, vs, vbok, vz, waga
```

- **Patrol**: kula wolno przegląda swoje dozwolone kierunki (okres 40–70 s, każda inaczej, z postojami). Śpiące wieże biorą pozę wprost z `spoczynek`, więc po obudzeniu nic nie skacze.
- **Cel**: najbliższy wróg w 1,25 zasięgu, dla którego `wolno` jest prawdą. Trzyma go co najmniej 3 s. Prędkość i rozpęd z tabeli 3.3. Droga obrotu omija zamknięte kierunki, a gdy musi przez nie przejść, podnosi kulę do granicy maski.
- **Wróg** to okręt, który interfejs pokazuje jako wrogi (`stronaInterfejsu` → `wrog`). Gracza i sojuszników wieże nie śledzą nigdy. Bez wrogów tylko patrolują.
- Czas to czas gry w krokach 60 Hz. Pauza zatrzymuje wieże, F9 zaczyna patrol od nowa. Bez `Math.random`.
- Ten sam moduł pójdzie później do workera. Strzelanie weźmie `TRYB = 3`, `wylot` i `wolno`, bez zmiany formatów.

### 4.4. Kto co czyta

| Odbiorca | Skąd | Co |
|---|---|---|
| kadłub (`korpusOrbity21`) | `brzegOrbity21` | wiersze i lewy profil |
| pokład, mapa pokładu, cień, linie światła | `brzegOrbity21` | `wezly`, `szer`, `droga`, `burta` |
| pole ścian (strona i worker) | `brzegOrbity21`, `wiezeOrbity21` | zmienny profil, elementy muru, baszty i kule |
| kamera (`przeswitOka.js`) i reżyser | to samo | pokład do `lico(s)`, walce baszt z kulami 1,25 R; wieże bram i rogi jako miejsca warte pokazania |
| obraz wież | `wiezeOrbity21`, stan | miejsca, kąty |
| radar | `wiezeOrbity21(o).wieze` | na razie nic nie rysuje; obrys ringu w `terenRadaru.js` zostaje |
| strzelanie (osobny etap) | punkty 4.2 i 4.3 | bez zmian formatu |

## 5. Modele

Wspólne: styl Terra Novy z obrazów `koncepcja-3`, `-4` i `-5`; porcelana, granat, mosiądz, ciepłe światło. Bez kodu .35, bez drzew, bez szarych klocków na próbę. Trzy poziomy, zacienienie i łuna w wypieku, linie światła osobno. **Format plików i kodów ten sam co w `lewa21.json`** (nagłówek `scripts/lewa21-gry.mjs`): `poziom0…2`, `linie0…2`, COLOR_0 z kodem w alfie, U = łuna. Wczytanie bez zmian w obu obrazach.

### 5.1. Wieże: `assets/terra-nova/wieze21/wieze21.json`

| Id | Trójkąty z bliska / średnio / daleko | Zero i osie |
|---|---|---|
| `baszta-rog` | 14 000 / 2600 / 260 | X = Y = 0 na osi baszty, z bezwzględne, czoło ku `+Y`. Cała wieża z obiema koronami, gniazdami kul, oprawą kuli w ścianie i wspornikiem ku kadłubowi |
| `baszta-mur` | 9000 / 1700 / 170 | tak samo, bez wspornika |
| `baszta-molo` | 3000 / 600 / 80 | tak samo, z podporą ku rogowi mola |
| `konsola-mur`, `konsola-port` | 900 / 250 / 40 | zero jak `baszta-mur`. Wspornik od baszty do skosu kadłuba: dla osi 1330 od krawędzi i dla osi 2200…2750. Na wąskim murze go nie ma, bo baszta stoi przy ścianie |
| `konsola-c03` | 1500 / 350 / 50 | zero jak `baszta-rog`. Dłuższy wspornik dwóch wież przy C03, których oś jest 2750 od krawędzi |
| `jarzmo-wielkie` / `-srednie` | 2500 / 450 / 0 i 1600 / 300 / 0 | obrotnica, **obraca się tylko w poziomie**. Zero w środku kuli |
| `kula-wielka` / `-srednia` / `-mala` | 8500 / 1500 / 220, 5500 / 1000 / 140, 2200 / 420 / 60 | **obraca się w poziomie i podnosi**. Zero w środku kuli, lufa ku `+Y` |
| `dzialko` | 900 / 180 / 24 | jak kula, jedna część |

`kula-srednia` w skali 0,92 siedzi też w ścianie wielkiej wieży, `kula-mala` w ścianie wieży na murze i na molach. Kula w ścianie i działko nie mają jarzma.

**Składanie** (OBRAZ WIEŻ): górna kula i ściana: `Rz(−α) · Rx(ε)`, jarzmo `Rz(−α)`. Dolna: ten sam model obrócony o 180° wokół Y, czyli `Ry(π) · Rz(α) · Rx(−ε)`. Potem miejsce i obrót ringu. Baszta: `Rz(−kurs)`.

**Kula w promieniach R** (trzy wielkości z jednego generatora, na bazie `kula.py`):

- Bryła 1,00 R z długich płyt pancerza biegnących od klina do żeber, po pięć na stronę, z mosiężnymi szwami i klapkami serwisowymi.
- **Klin** z przodu: granatowy, od 0,72 do 1,25 R, szeroki 0,44 R u nasady i 0,30 R na czole, wysoki 0,60 R. Czoło płaskie i ścięte, w nim jedna pionowa szczelina 0,06 × 0,50 R z niebieskim światłem. `wylot` leży w jej środku, na 1,25 R.
- **Żebra chłodzące** z tyłu: 9–11 ciemnych lameli w sektorze od 125° do 235°, do 1,10 R.
- Jarzmo: pierścień 0,93…1,02 R i dwa policzki po bokach do wysokości osi, z przodu i z tyłu otwarte po ±40°, żeby klin i żebra przeszły przy pełnym podniesieniu.
- W baszcie pod kulą jest studnia o promieniu 0,94 R i głębokości 0,55 R, wokół stały kołnierz 1,04…1,16 R, najwyżej 0,055 R nad podłogą, z rzędem ciepłych lampek.
- **Zakazane**: okrągła soczewka, dwa równe punkty obok siebie, klin zwężony w szpic, owiewki jak skrzydła. Z żadnej strony nie może wyglądać jak oko, twarz ani ptak. Sprawdzenie: 12 rzutów kuli z bliska i w 60 px.
- Superlasera nie ma. Ma go tylko Mars.

Baszta: żłobiony trzon, drabina i szyb windy, dwa pasy ciepłego światła symetrycznie na z = −2371 ± 560 (kula w ścianie siedzi między nimi), granatowe stożki pod koronami, rząd okien sterowni w koronie (kod .26, najwyżej 3% ściany).

### 5.2. Elementy muru: `assets/terra-nova/wieze21/burta.json`

Wzór: dzisiejszy `Kil` (`r01-burta.py`) i obraz 4, w lepszej jakości, bo wąski mur ogląda się z bliska.

| Id | Długość | Zero i zakres | Trójkąty |
|---|---|---|---|
| `gzyms` | 946 | Y = 0 na krawędzi pokładu, Y −55…+20, z do −780: niska burta, górna linia światła, czerwona lampa krawędzi co 236 m | 900 / 250 / 20 |
| `pas-szeroki`, odmiany 0 i 1 | 946 | Y = 0 na licu, Y −900…+260, z −2480…−1000: granatowe maszyny, mosiężne rury, osłona skosu | 2500 / 500 / 60 |
| `pas-waski`, odmiany 0 i 1 | 946 | to samo, Y −390…+260 | 2500 / 500 / 60 |
| `rama` | 1350 | Y = 0 na licu, Y −60…+400, z −2790…−1100: rama Y z lampą w stopie | 1400 / 350 / 60 |
| `slup` | 300 | narożnik wklęsły bez wieży, Y −100…+320, z −2790…−1000 | 1200 / 300 / 30 |
| `spod-szeroki` | 946 | Y = bok − W, od +1200 do −500, z −2500…−4110: dolne żebra, rury, dolna linia światła | 1500 / 350 / 30 |
| `spod-waski` | 946 | Y = bok − W, od +480 do 0, z −2500…−4460 | 1500 / 350 / 30 |
| `spod-skos-a` | 946 wzdłuż s | bok bezwzględny, X = −473 przy W = 10 600, X = +473 przy 8900 | 1500 / 350 / 40 |
| `spod-skos-b` | 1892 wzdłuż s | bok bezwzględny, X = −946 przy W = 8900, X = +946 przy 5500 | 3000 / 700 / 80 |

- Powierzchnia, na której leżą spody, to profil z tabeli 2.2. Żebra stoją na niej do 120 m, nic nie wchodzi głębiej niż 60 m pod nią.
- Ziemia potrzebuje 841 egzemplarzy: 187 `gzyms`, 292 `pas`, 110 `rama`, 14 `slup`, 214 prostych spodów, 24 skośne [Z].
- Ramy stoją między wieżami, nie na nich: na wąskim murze po dwie na każde 3784 m.

### 5.3. Linia światła

- Górna biegnie po krawędzi pokładu (bok W + 4, z −800), dolna po dolnej krawędzi na z = −3900 (o 8 m przed kadłubem). Obie w barwie łuny ringu (1; 0,77; 0,50), szerokie na 8 m.
- Górna jest przerwana w portach, hali C i pod bramami, bo tam świecą własne lampy. Dolna biegnie bez przerwy przez całe miasto. Na pełnym brzegu górna leży na zewnętrznym licu skraju, a czerwone lampy skraju zostają.
- Na ekranie zawsze co najmniej 1,5 px, z orbity 335 km też (8 m to tam 0,03 px). Z bliska luminancja 1,6–2,2, z daleka tak zmniejszona, żeby bloom nie rozlewał jej na mur.
- Miasto przy starcie leży po dziennej stronie, więc nocy w nim w grze nie ma. Linia musi być czytelna także w dzień, na ścianie w cieniu.

## 6. Pliki i właściciele

Wszyscy pracują w tej kopii i na tej gałęzi. **Nikt nie zmienia cudzych plików. Prośba o zmianę idzie do wyniku.** Commit tylko własnych plików po nazwach. Bez `git stash`, `reset` i `checkout` cudzych zmian.

| Kto | Pliki | Zaczyna od |
|---|---|---|
| **MODELE** | `scripts/blender/wieze21/`, `scripts/wieze21-gry.mjs`, `assets/terra-nova/wieze21/`, `tests/wieze21Zestaw.test.mjs` | trzech kul i jednej baszty na poziomie 0, potem mur |
| **UKŁAD I KOLIZJE** | `src/game/ringStocznia/` (w tym nowe `brzeg21.js`, `wieze21.js` i `bryly21/`), `scripts/ring21-bryly*`, `assets/terra-nova/bryly21/kanal21.bin`, `src/gra/stocznia/{przeswitOka,punktyWidokowe}.js`, `src/gra/stocznia/kadrRinguDane.json`, `scripts/{kadr-ringu-dane,ring-kadr-miara}.mjs`, `scripts/ring-kadr/`; testy `lewa21`, `brzeg21` (nowy), `wieze21` (nowy), `orbita21`, `ring21Bryly`, `kolizje*`, `kadr*`, `portySpody` | **pierwszego commita w ciągu godziny**: `brzeg21.js` i `wieze21.js` przeniesione ze wzoru, na nich stoją dwaj pozostali |
| **BURTA I POKŁAD** | `src/3d/lewa21/`, w `src/3d/ringStocznia/`: `kadlubPrzerwy21.js`, `przesla21.js`, a gdy lampy tego wymagają, `src/3d/swiatloKanalu.js`; testy `lewa21Obraz`, `r01Montaz`, `ring21Zasieg`, `ring21Technika`; `scripts/lewa21-podglad.mjs`, `scripts/webgpu/lewa21-gra.mjs` | wierszy pokładu i `POD_POKLADEM` na wzorze, potem elementy muru z `burta.json` |
| **OBRAZ WIEŻ** | `src/3d/wieze21/`, `src/gra/wieze21/`, `src/game/wieze21/`, dwie linie w `src/gra/moduly.js` (import i wpis za stocznią i kolizjami); testy `wieze21Stan`, `wieze21Obraz`; `scripts/webgpu/wieze21-gra.mjs` | stanu i pul na zastępczych siatkach w teście, do gry dopiero z prawdziwymi modelami |
| **Prowadzący** | ta umowa, `AGENTS.md`, `.claude/rules/`, `src/gra/pamiec.js`, łączenie z `kolej-dookola` | |

- `src/3d/tor21/` i modele toru należą do gałęzi kolei i tu są nietykalne. `pula.js`, `zestaw.js`, `material.js` z `src/3d/lewa21/` OBRAZ WIEŻ może importować, zmieniać nie.
- Cień wież na pokładzie rysuje BURTA I POKŁAD (`cien.js`): bierze baszty i kule w spoczynku jako siatkę `poziom2` z `wieze21.json`, miejsca z `wieze21.js`. Cień własny wieży i cień kuli na koronie należy do OBRAZU WIEŻ.
- Elementy muru idą do istniejącej puli lewej strony, więc nie dokładają rysunków. Wieże mają własną pulę.
- Odchudzona strona oddaje tablice geometrii po wczytaniu. Siatka, którą strona składa od nowa w biegu (pokład), musi zostać na liście wyjątków w `pamiec.js`. Tablic w partiach wież po wysłaniu nie czytaj.

**Kolizje, wymagania dla UKŁADU I KOLIZJI:**

- `Kadlub21` liczy lewą stronę z `profil(s)`. Na skosie prostopadła odległość to mniej niż odległość w przekroju (razy 0,49 na A), więc wzór musi to uwzględnić: pole nie może zawyżać o więcej niż 11 m. Normalna na skosie ma składową wzdłuż ringu.
- Baszta to bryła obrotowa z zarysu 3.1 i kule 1,25 R, liczone wzorem, bez wypieku. Elementy muru z wypieku (`pas`, `rama`, `spod-*`), czytane z obrotem.
- Wypieki `kil`, `pochylnia`, `warsztat` i `brama` mają w sobie dawny kadłub: sprawdzić, że żaden nie jest czytany tam, gdzie kadłuba już nie ma.
- Po zmianie: okręt przelatuje na z = −1500 przez miejsce, w którym był wycięty pokład, i zderza się z wąskim murem oraz z każdym rodzajem wieży.

## 7. Budżety i bilans

**Dziś** [Z, testy tej gałęzi]: lewa strona w kadrze najwyżej 513 tys. trójkątów (limit 900 tys.), 11 rysunków (limit 14), 30,9 MB z pulami i cieniem (limit 45). Obraz kolei na pokładzie osobno: 1,14 mln z 1,2 mln, 41 z 45 rysunków. **Kolei ta praca nie rusza i nie wolno jej dołożyć ani jednego rysunku.**

| | Znika | Dochodzi |
|---|---|---|
| Trójkąty dookoła oka, bez odsiewu kadrem | kil i skraj 28–42 tys. | mur 36–66 tys., wieże 58–139 tys. |
| Pamięć karty | nic: kil i skraj stoją dalej na reszcie ringu | mur do 1,5 MB, wieże do 4 MB, kadłub 0,3 MB |
| Rysunki | 0 | mur 0 (ta sama pula), wieże do 4 |
| Piksele | 527 km² pokładu z najdroższym materiałem lewej strony | mur i wieże na jego miejscu |

Samo wycięcie nie zwalnia więc tyle, ile dochodzi. Różnicę mieści zapas, który lewa strona ma we własnym limicie. Limity po zmianie:

- Lewa strona z murem: do 600 tys. trójkątów w kadrze, 11 rysunków, z pulami i cieniem do 33 MB.
- Wieże: do 180 tys. trójkątów w kadrze, 4 rysunki, 4 MB na karcie, pliki do 2,5 MB.
- Progi poziomów wież: 3 km, 16 km, koniec 335 km, z przejściem szumem jak w lewej stronie. Progi muru jak dziś (2,5 i 12 km).
- Procesor: wieże do 0,15 ms na klatkę (stan i listy), mur do 0,05 ms ponad dzisiejsze, przebudowa pokładu przy zmianie przęsła bez wzrostu. Krok ścian do 0,05 ms.
- Karta w 1440p: kadr z kanału i z dolotu najwyżej 0,3 ms drożej niż przed zmianą, w tych samych klatkach.
- Zero alokacji w klatce i w kroku (test `untilSteady`), zero pipeline'ów w biegu, wszystkie materiały w rozgrzewce z `WARIANT_INSTANCJI`.
- Start gry nie dłuższy niż o 0,5 s.

## 8. Kryteria odbioru

**Liczby i testy**
- [ ] `W(s)` zgadza się z tabelą 2.1 na obu planetach. Skos nigdy nie wchodzi w dok, parking, port, komorę ani rurę. Poza miastem przy starcie kadłub, pokład i pole ścian są takie same jak przed zmianą, co do bitu.
- [ ] 31 doków, 2579 miejsc parkingowych, wszystkie bramy, porty, stacje i windy na swoich miejscach.
- [ ] Żaden mały statek nie zbliża się do wieży na mniej niż 60 m, przez cały okres rozkładu, na wszystkich parkingach.
- [ ] Wieże nie wchodzą w budowle głębiej niż w punkcie 3.2. Droga do bram G, C03, D01 i D02 wolna z podanym zapasem.
- [ ] Test pokrycia odtwarza tabelę 3.3 z dokładnością do 2 punktów. Dla 10 tys. losowych celów, które `wolno` dopuszcza, promień nie dotyka prawdziwego pola ścian.
- [ ] Dolna kula celuje w cel pod ringiem, górna w cel nad nim. Przy przejściu celu przez martwe pole żadna nie drga między dwoma celami.
- [ ] Limity z punktu 7.

**Z miejsc gracza** (1920 × 1080 i 5120 × 1440, przed i po z tej samej kamery)
- [ ] **Pierwszy kadr gry** (s −17 974, bok ok. 19 100): para wielkich wież po bokach G0001, każda z kulą na górze i na dole; kula ma ok. 120 px, wieża ok. 460 px. Portal i znak stacji PORT dalej widać.
- [ ] **Kanał**, km 121 i 165, w obie strony: zaraz za szynami kosmos, rząd wież na jego tle, w głębi pogrubienie z bramą. Kula na murze ma ok. 95 px. Nic nie wystaje poza krawędź, żadnej dziury ani świecącej szczeliny.
- [ ] **Z góry**, km 125, 9,5 km: mur, skos, wielka wieża na rogu, doki, brama, parking. Kształt jak na rysunku 1.
- [ ] **Spod ringu**, km 125, bok 9000, z −8000, patrząc w górę: dół wykończony tak samo jak góra, dolne kule, żebra, dolna linia światła. Żadnej gołej blachy ani płaskiego spodu.
- [ ] **Z orbity**, 130 i 335 km: wcięcia czytelne, linia światła rysuje kształt, nic nie miga przy obrocie i nie zmienia się przy dolocie.
- [ ] **Noc** (narzędzie obraca Słońce, bo w tym mieście nocy nie ma): kształt widać z samych świateł, jak na obrazie 6.
- [ ] **Z bliska przy wieży**, 800 m: kula wygląda jak na obrazach 4 i 5, nie jak oko, twarz ani ptak. Baszta ma skalę: okna, drabiny, lampy.
- [ ] **Ruch**: patrol widać z kanału bez wrogów. Po przywołaniu wrogich okrętów (F3) kule w zasięgu obracają się płynnie i zostają na celu. Gracza nie śledzą.
- [ ] **Lot**: okręt uderza w wieżę i w mur jak w ścianę, a w wyciętym miejscu leci swobodnie. Kamera nie wchodzi w basztę.

Zrzuty robi każdy wykonawca za jednym wczytaniem gry, przez kolejkę Chrome w zwykłej kolejności.

## 9. Kolejność

1. UKŁAD: `brzeg21.js` i `wieze21.js` ze wzoru, z testami. Do tego czasu wszyscy czytają `wieze21.json` i tabele z tej umowy.
2. Równolegle: modele; kadłub, pokład i mur na siatkach z `burta.json`, gdy są; stan i pule wież; pole ścian.
3. MODELE oddają części po jednej, od razu z wypiekiem. Kolejność: kule, `baszta-rog`, `baszta-mur`, elementy wąskiego muru, reszta.
4. UKŁAD piecze kolizje i dane reżysera na końcu, gdy modele stoją.
5. Mur i wieże wchodzą do gry razem, włączone od razu, bez przełącznika.

Poza zakresem: strzelanie i zniszczenia wież, obrona nad miastem i od strony planety, dalsze miasta.
