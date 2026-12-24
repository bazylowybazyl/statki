# Lewa strona ringu i szybka kolej: umowa między częściami

> 2026-12-24. Z tej umowy pracują osobno i równolegle: modelarze, autor rdzenia, autor obrazu, autor kleju i kamery. Zmienia ją tylko sesja prowadząca.
> Nadrzędne są ustalenia z użytkownikiem: `WIZJA-ring-kolej-2026-12-24.md`. Dzisiejszy tor opisują `KONTRAKT-tor-w-grze.md`, `KONTRAKT-tor-ringu-planety21.md` i reguła `tor-ringu`.
> Rysunki (w głównym folderze repozytorium): `.tmp/tor21/siec/rysunki/1-rzut-z-gory.png`, `2-przekroj.png`, `3-zjazd-i-wyrzut.png`.
> Skrypty, z których są liczby: `.tmp/tor21/siec/umowa/` (`profile`, `odcinki`, `trasa-umowy`, `skrajne`, `proba`, `lewa21.proto`). Pomiary źródłowe: `TEREN.md`, `KOLEJ.md`, `OBRAZ.md` obok.
> Kontrola umowy (ta sama noc): `.tmp/tor21/siec/kontrola/`, co zmieniła i czym to zmierzono: punkt 19.
> Oznaczenia: **[Z]** zmierzone na modelach albo policzone modułem gry, **[P]** projekt z tej umowy, jeszcze nie w grze.

## 0. W skrócie

1. Po lewej stronie kanału zostaje to, co coś robi: doki, naprawa, bramy G, dworzec, porty. Znikają bloki ORC, radiatory, powtarzane nabrzeża i remizy.
2. Na zwolnionym pokładzie leżą dwie szyny. Z bliższej (oś na boku 2900) kolej zabiera okręt gracza, od fregaty po Aquilę. Na dalszej (bok 4700) jedzie i czeka kolejka małych statków.
3. Pierwsza stacja, PORT, stoi 3 km za bramą G0001, przy której zaczyna się gra. Portal zjazdu i kawałek hali widać już w pierwszym kadrze gry, na lewo od bramy. Dalej do Bramy miasta jest pięć odcinków, na których platformę wzywa się tam, gdzie się akurat jest.
4. Szyny nie przechodzą przez doki, bramy ani porty. Na końcu każdego odcinka schodzą pod pokład, a pod dokami i bramą, w komorze rozrządowej, wchodzą na tor główny pod kanałem.
5. Doki zostają. Ustępują tylko tam, gdzie w mieście A leżą szyny, stacja i parkingi: jest ich tam 31 zamiast 73, po trzy przed każdą bramą G i przy portach. Towar z nich schodzi szybem prosto do komory. Na reszcie ringu nie znika żaden dok.
6. Powrót z Palma Nova wyrzuca okręt w górę, do kanału, na km +24,6, dziobem do R01.
7. Z portu do Palma Nova jedzie się 69 s, z Palma Nova do kanału przy porcie 63 s.

### Spory między planami i rozstrzygnięcia

| Spór | Rozstrzygnięcie | Dlaczego |
|---|---|---|
| Szyny na pokładzie (KOLEJ) czy w płytkim rowie (OBRAZ) | na pokładzie | tak jest na obrazach, na które użytkownik się zgodził, i tylko tak wsiada Atlas |
| Atlas na lewej stronie czy tylko w kanale | na lewej stronie, od pierwszej wersji | wizja: najpierw fregata, potem Atlas; miejsce jest [Z] |
| Jedna ciągła szyna pod wszystkimi dokami i bramami | nie; pięć odcinków i PORT, każdy z własnym zjazdem | szyna z ciągłymi zejściami jechałaby najwyżej 3 km/s, a tunel jedzie 30 km/s |
| Droga z PORTU obok rampy powrotnej | tunel boczny na boku 4200 | oś i nawa rampy (bok do 2660) zajmują środek; po włączeniu na zachód ten sam tunel posłuży do przelotu bez zatrzymania |
| Ile pochylni | w mieście A trzy przed bramą, jedna do dwóch w krótkich lukach przy portach; poza nim każda, która dziś stoi | użytkownik: „docki, naprawa statku, przyjmowanie towaru, to powinno zostać”. Miejsce zwalnia im tylko coś, co działa |
| Radiatory `Zasilanie` i pięć remiz `Warsztat` | radiatory znikają, z remiz zostaje jedna jako hala przeglądów w zajezdni | radiatory chłodziły ORC; na ich miejscu jest droga z kosmosu |

## 1. Osie, znaki, jednostki

- `s` [m]: droga po osi kanału od R01, rośnie w stronę lotu ku Bramie. Przęsło `n` zajmuje `[n, n + 1) · K`, `K = orbita.krok` (Ziemia 1891,993 m, Planeta 21 1891,958 m). Kilometry w tej umowie są dla Ziemi.
- `bok` [m]: od osi kanału, **dodatni ku kosmosowi**, czyli na lewą rękę lecącego ku Bramie. Ujemny to miasto.
- `z` [m]: 0 to płaszczyzna gry. Pokład lewy leży na −842, dno kanału na −2700, spód kadłuba na −4350.
- Oś szyny to punkt, na którym leży początek modelu Atlasa. Wielka klinga na pokładzie ma spód 840 m pod osią (`szyny-zejscie`), w wykopie i tunelu 690 m (`szyny-rampa`, `szyny-tunel`), mała 386 m (`lacznica-szyna`) [Z]. Oś małej szyny na −410 zostaje, więc pod szyną jest ława 46 m, część pokładu i wykopu.
- Modele: metry, `+X` w stronę rosnącej drogi, `+Y` kosmos, `+Z` góra. Moduły stojące na pokładzie mają `X = 0` w środku swojej długości, a `Y` i `Z` bezwzględne (bok i wysokość). Moduły jadące za szyną (wykop, rura, portal) mają zero na osi szyny.
- Położenia trzyma jeden moduł układu (punkt 13). Nikt nie wpisuje kilometrów u siebie.

## 2. Przekrój lewej strony, od kanału do kosmosu

Rysunek `2-przekroj.png`. Pokład jest płaski na boku 1950…10 600 [Z].

| Bok [m] | Co | Wysokość z [m] | Funkcja |
|---|---|---|---|
| 1189…1660 | żebra i wnęki kanału, bez zmian | −2705…−672 | ściana kanału, lampy, **ekrany na głowicach żeber** (zostają wszystkie) |
| 1326…1950 | keja (nowa, zamiast `Nabrzeze-0…5`) | do −560 na boku 1326…1660, dalej do −700 | turkusowa linia światła na krawędzi, rozdzielnie zasilania szyn, strzałki do miejsc wezwania |
| 1950…2350 | pas serwisowy | −842 | dojazd do rozdzielni i wind; pusty, z lampami w posadzce. W PORCIE stoi na nim i na kei znak stacji (punkt 4) |
| 2350…3450 | **szyna wsiadania**, oś 2900, z = 0 | klinga 2448…3427, od −840 do −465 | tu platforma zabiera okręt gracza |
| 3450…4200 | peron główny | do −700, maszty do −420 | pawilon, maszty wezwania (bok 3560), drzewa pod szkłem przy przystankach |
| 4200…5200 | **szyna kolejki**, oś 4700, z = −410, na ławie 46 m, przy przystankach pod halą | hala do −220 | kolejka i ruch małych statków, wsiadanie pasażerów |
| 5200…5400 | aleja | −842 | przejście z parkingu na peron |
| 5400…8450 | parkingi albo wolny pokład | statki do −700 | rząd dużych 5400…6100, średnich 6100…7350, małych 7350…8450 |
| 8500…10 200 | **droga z kosmosu** | −842 | nalot i kołowanie małych statków, dojazd do doków; lampy brzegowe |
| 10 200…10 600 | skraj | do −780 | niska burta i lampy ostrzegawcze |
| 9785…12 198 | kil, bez zmian | −4105…−999 | spód burty widziany z orbity |

Doki (`Pochylnia`, bok 1841…8198) i bramy G stoją na zamkniętym pokładzie, a szyny są wtedy pod nimi. Droga z kosmosu biegnie za dokami bez przerwy; kończy się przed bramami G i portami, bo te zajmują całą szerokość pokładu.

Pod pokładem, wszystko wewnątrz zamkniętego kadłuba:

| Co | Bok | z | Uwagi |
|---|---|---|---|
| tor główny | ±2800 | −4290…−2792 | istniejący przekrój `tunel-struna`, oś −3600 |
| rura jednego toru | oś ±1000 w świetle, ±1180 z obudową | oś −690…+780 | zjazdy i tunel boczny |
| tunel boczny PORTU | oś 4200 (3020…5380) | −4290…−2820 | od R01 do przęsła 22; zapas do nawy rampy 360 m |
| komora rozrządowa niska (PORT) | −2800…5450 | −4290…−2792 | przęsła 23…29 |
| komora rozrządowa wysoka (M1…M5) | −2800…5450, a nad −2800 tylko 1720…5450 | −4290…−1010 | sześć przęseł: trzy doki i brama G |
| rezerwa zachodnia | 4450…6950 | −4290…−2900, km −60…30 | puste miejsce na tor z zachodu, nic tu nie stawiać |
| rezerwa przeciwnego kierunku | −5450…−2950 | −4290…−2900 | puste miejsce na drugi tor przelotowy, gdy ruszy 12 miast |

## 3. Co stoi na którym przęśle

### 3.1. Miasto A, przęsła −31…160

Policzone prototypem reguły z punktu 3.2 na prawdziwym układzie bram, portów i dworców [Z]. Na przęsłach −8…160 Ziemia i Planeta 21 dają to samo.

| Przęsła | km | Co | Pokład | Pod pokładem |
|---|---|---|---|---|
| −31…−29 | −58,7…−53,0 | parking przy bramie (Ziemia) | M, S | rezerwa zachodnia |
| −28…−23 | −53,0…−41,6 | doki | sześć pochylni, które stoją tam dziś: stal i ruda dla H02; szyny dopiero z tunelem na zachód | rezerwa |
| −22…−14 | −41,6…−24,6 | H02 | bez zmian | wyciąć spody |
| −13…−12 | −24,6…−20,8 | doki | dwie pochylnie | rezerwa |
| −11…−9 | −20,8…−15,1 | brama G0001 | bez zmian; tu zaczyna się gra | — |
| **−8…−6** | **−15,1…−9,5** | **stacja PORT** | punkt 4 | wykop, zjazd |
| −5…4 | −9,5…9,5 | R01 | bez zmian, dok gracza D01 / D02 | zjazd, stopa km −2,1, tunel boczny; wyciąć spody |
| 5…9 | 9,5…18,9 | zajezdnia platform, bok 4750…8400 | punkt 8.3 | tunel boczny; koniec zjazdu pustych na osi |
| 10…18 | 18,9…35,9 | M03 | bez zmian | tunel boczny, na osi rampa powrotu; wyciąć spody |
| 19…20 | 35,9…39,7 | doki | dwie pochylnie | tunel boczny, stopa rampy km 37,9 |
| 21…30 | 39,7…58,7 | hala C | bez zmian | komora rozrządowa PORTU: przęsła 23…29 |
| 31…33 | 58,7…64,3 | brama G0002 | bez zmian | tor główny |
| 34 | 64,3…66,2 | dok | jedna pochylnia | tor główny |
| 35…42 | 66,2…81,4 | P04 | bez zmian | tor główny; wyciąć spody |
| 43…46 | 81,4…88,9 | **odcinek M1** | szyny od km 81,39 (P04 wystaje do 81,37), jedno miejsce wsiadania, wykop | tor główny |
| 47…49 | 88,9…94,6 | doki | trzy pochylnie | komora M1 |
| 50…52 | 94,6…100,3 | brama G0003 | bez zmian | komora M1 |
| 53…54 | 100,3…104,1 | **M2** przystanek | hala, pawilon, parking M, S | tor główny |
| 55…58 | 104,1…111,6 | szyna | szyny, maszty, droga z kosmosu | tor główny |
| 59…62 | 111,6…119,2 | parking | L, M, S; szyny dalej | tor główny |
| 63…67 | 119,2…128,7 | szyna | jak 55…58 | tor główny |
| 68…71 | 128,7…136,2 | zjazd M2 | wykop, portal, czoło kolejki | tor główny |
| 72…74 / 75…77 | 136,2…147,6 | doki / brama G0004 | trzy pochylnie / bez zmian | komora M2 |
| 78…79 | 147,6…151,4 | **M3** przystanek | jak 53…54 | tor główny |
| 80…88 | 151,4…168,4 | szyna | | tor główny |
| 89…92 | 168,4…176,0 | zjazd M3 | | tor główny |
| 93…95 / 96…98 | 176,0…187,3 | doki / brama G0005 | | komora M3 |
| 99…100 | 187,3…191,1 | **M4** przystanek | | tor główny |
| 101…106 | 191,1…202,4 | szyna | | tor główny |
| 107…110 | 202,4…210,0 | zjazd M4 | | tor główny |
| 111…113 / 114…116 | 210,0…221,4 | doki / brama G0006 | | komora M4 |
| 117…118 | 221,4…225,1 | **M5** przystanek | | tor główny |
| 119…122 | 225,1…232,7 | szyna | | tor główny |
| 123…126 | 232,7…240,3 | parking | L, M, S | tor główny |
| 127…131 | 240,3…249,7 | szyna | | tor główny |
| 132…135 | 249,7…257,3 | zjazd M5 | | tor główny |
| 136…138 / 139…141 | 257,3…268,7 | doki / brama G0007 | | komora M5 |
| 142…143 | 268,7…272,4 | doki | dwie pochylnie, towar dla dworca | tor główny |
| 144…151 | 272,4…287,6 | Dworzec Centralny (TN-C) | bez zmian; parking S (tylko bok 7350…8450) w przęsłach 145…146 i 149…150, za lądowiskami promów | tor główny |
| 152…155 | 287,6…295,1 | parking | L, M, S, dla dworca i stacji przy Bramie | tor główny; w przęśle 153 klapa kolejki przy Bramie (punkt 5.5) |
| 156 | 295,1…297,0 | wolny pokład | keja, droga z kosmosu | tor główny |
| 157…159 | 297,0…302,7 | doki | trzy pochylnie, towar z odkrytego toru | tor główny |
| 160… | 302,7… | Brama, odkryty tor | | portal na −3600 otwarty |

### 3.2. Reguła dla całego obwodu

Moduł `lewa21.js` liczy to dla każdego przęsła `k`. Przeszkody to: przerwa na tor, brama G (trzy przęsła), porty, hala C, dworzec po stronie kosmosu, zajezdnia. **Ciąg** to przęsła między dwiema przeszkodami, `d` to odległość do następnej przeszkody (1 = przęsło tuż przed nią), `e` odległość od poprzedniej, `dl` długość ciągu.

1. `dl ≤ 2` albo `d ≤ 3`: dok. Ostatni przed przeszkodą jest z frachtowcem, z pozostałych mniej więcej co piąty pusty (dzisiejszy skrót z numeru przęsła).
2. **Miasto bez działającego tunelu: dok, który dziś stoi, zostaje** (`zakladOrbity21` > 0). Wolne są tylko przęsła po blokach ORC: cztery pierwsze za przeszkodą (`e ≤ 4`) to parking przy bramie, dalsze to wolny pokład z keją i drogą z kosmosu do sąsiednich doków. **Szyn tam nie kładziemy**, dopóki nie działają.
3. Miasto z działającym tunelem: `dl < 7` wolny pokład; `d ≤ 7` zjazd (profil `stromy`, gdy `dl < 12`, inaczej `dlugi`); `e ≤ 2` i `dl ≥ 9` przystanek; w środku, gdy zostaje tam co najmniej 12 przęseł, cztery przęsła parkingu; reszta to szyna. Dok ustępuje więc tylko szynom, stacji i parkingowi.
4. Dwa wyjątki miasta A: przęsła −8…−6 to stacja, 152…155 parking.

Wynik na Ziemi [Z]: doki 12 289 (dziś 11 923: 46 ustępuje w mieście A, 412 przybywa na ostatnich trzech przęsłach przed bramami, gdzie dziś stoi ORC), bramy 3084 przęsła bez zmian, parkingi 1643 (z przystankami), wolny pokład 4491, ORC 0 (dziś 6556). Nowa budowla albo wyjątek idzie do tej reguły, nie do obrazu.

## 4. Stacja PORT

Okno ma 5,69 km: od ściany bramy G0001 (jej bryła sięga do km −15,15) do ściany R01 (−9,46) [Z]. Każda zmiana długości platformy albo początku R01 wymaga ponownego przeliczenia.

| Element | s [km] | Bok | z | Opis |
|---|---|---|---|---|
| **Miejsce wsiadania** | −14,11 | 2900 | 0 | jedno dla wszystkich okrętów; platforma Aquili zajmuje −15,095…−13,205 [Z] |
| Winda gracza | −15,12…−13,18 | 2380…3420 | −842 | pomost z kawałkiem klingi; dwie klapy rozsuwają się 1,2 s, pomost wjeżdża 5,5 s z −1100 |
| Szczyt zjazdu | −13,35 | 2900 | 0 | odtąd profil `stromy` |
| Wykop | −12,93…−9,71 | 2350…3450 | od −842 w dół | ściany z ciepłymi pierścieniami światła |
| **Portal zjazdu** | −9,71…−9,47 | 2150…3650 | otwór od dna wykopu do −930, tarcza do −300 | owal z porcelany i mosiądzu, w tarczy ekran z celem i czasem |
| **Hala** | −14,35…−11,51 | 4200…5200 | −842…−220 | trzy moduły po 946 m, szkło, łuki co 118 m, turkusowa linia, perony po obu stronach szyny kolejki |
| Czoła hali | −14,35 i −11,51 | 4050…5350 | do −100 | łuk bez napisu: czoła −14,35 nie widać z żadnego miejsca między startem a stacją [Z] |
| **Znak stacji** | −11,08…−10,92 | 1700…2300 | −842…+250 | wieża z ekranem po obu stronach: napis PORT literami 120 m, pod nim ekran 420 × 140 m z najbliższymi odjazdami i strzałka do miejsca wsiadania. 160 m od platformy jadącej w wykopie |
| Winda statków kolejki | −15,08…−14,42 | 4520…4880 | −842 | statki wyjeżdżają co ok. 8 s |
| Czoło kolejki | −11,55 | 4700 | −410 | przed nim pięć statków na 2,7 km |
| Wykop kolejki i jego portal | −11,30…−9,94 | 4440…4960 | od −842 w dół | dalej rura 500 m szeroka, na km −3,1 wrota |
| Pawilon | −13,0 | 3500…4150 | −842…−700 | wejście z parkingu przez halę, poczekalnia, zejście z napisem „Dworzec Port R01” |
| Maszty | co 946 m | 3560 | do −420 | lampa: turkus można wezwać, bursztyn platforma w drodze albo zajęta, zgaszona nie jeździ |
| Parking | −15,10…−10,05 | 5400…8450 | | pięć modułów i dwa zakończenia, 265 miejsc; dalej do −9,46 kołowanie z drogi do alei |
| Wieża nadzoru | −10,13, w module `parking-koniec` | 8300 | −842…−580 | steruje nalotem; jedna na każdy parking |

**Co widać** [Z, promienie przez prawdziwe siatki z kamery gry; obraz: `kontrola/widok-start-i-skret.png`]:

| Chwila | 1920 × 1080 | 5120 × 1440 |
|---|---|---|
| **pierwszy kadr gry** (20,6 km od kanału) | na lewo od bramy cały portal (49 × 42 px), dach hali, kolejka przed halą, górna część znaku (16 × 36 px) | to samo, portal 64 × 57 px |
| lot w bramie i kanał przed skrętem | nic, zasłania brama G0001 | nic |
| tuż po skręcie w lewo (km −18) | cały znak (74 × 65 px), część portalu, krawędź kanału; hali, kolejki i szyny nie widać | znak 98 × 87 px |
| km −16,5 | znak i cały portal | to samo |
| km −14,1 | także połowa kolejki, okręt czekający na szynie w 20% | kolejka w połowie, szyna w 20% |
| km −13,5 | cała kolejka, reszta hali poza kadrem | cała kolejka, 25% dachu hali |
| od strony R01 (po powrocie) | znak prawie cały od km −3, cały od km −7 | to samo |

Drogę pokazują więc: portal i znak świecące w pierwszym kadrze, ekrany głowic żeber na km −17…−14, znak na −11,0 i portal na −9,71. Portal i znak mają świecić na tyle, żeby było je widać z 20 km. Kolejka i szyna zza kei wychodzą dopiero naprzeciw stacji, dlatego nie mogą być jedynym znakiem.

Przystanek na odcinkach M2…M5 to jeden moduł hali z dwoma czołami, pawilon i winda statków pod dachem: 0,95…1,90 km od początku odcinka. Statek wyjeżdża windą w hali, zabiera pasażerów i jedzie do czoła kolejki.

## 5. Zjazdy, tunel, włączenie w istniejący tor

### 5.1. Kształt zjazdu

`z(x) = z0 − m · (L1 · G(x / L1) − L2 · G((x − b) / L2))`, `x` od szczytu, `G(t) = t³ − t⁴ / 2` (poniżej 0: 0, powyżej 1: `t − ½`), `b = (z0 + 3600) / m + (L1 − L2) / 2`, koniec na −3600 po `b + L2`.

| Profil | z0 | m | L1 | L2 | Nachylenie | Długość | Wykop od szczytu | Oś w licu portalu |
|---|---|---|---|---|---|---|---|---|
| `stromy` (PORT, M1, zjazd pustych) | 0 | 0,64 | 2600 | 8640 | 32,6° | 11,25 km | 0,42…3,64 km | −1486 |
| `dlugi` (M2…M5) | 0 | 0,40 | 4800 | 8400 | 21,8° | 15,60 km | 0,75…6,24 km | −1534 |
| `kolejki` | −410 | 0,85 | 1700 | 7650 | 39,3° | 8,43 km | 0,25…1,61 km | −1048 |

Strop w licu portalu jest 650 m nad osią: 490 m na oko kamery i 160 m na jej bliską płaszczyznę.

**Platforma Atlasa na łuku** [Z]. Sztywna płyta 1850 m odstaje końcami od wypukłej szyny: na szczycie `stromy` o 132 m, na `dlugi` o 51 m, na dzisiejszej rampie w Palma Nova o 47 m. W dole wchodzi w szynę o 44 i 30 m (dziś 47). Szczyt PORTU i M1 widać z kanału, więc szyna `stromy` na pierwszych 2,4 km ma boczne prowadnice wyższe o 150 m, które zasłaniają szparę [P]. Pochylenie platformy to cięciwa ±800 m dla każdego okrętu, jak dziś (`POL_PLATFORMY`).

### 5.2. Odcinki

Położenie szczytu wynika z doków: `dlugi` 7100 m przed pierwszym dokiem, `stromy` 4400 m, PORT na stałe −13 350. Czoło kolejki 1900 m przed pierwszym dokiem. Komora zaczyna się pod pierwszym dokiem i kończy z bramą.

| Id | Początek | Miejsca wsiadania | Windy gracza | Szczyt | Wykop | Stopa | Przejście w bok | Komora (przęsła) | Kolejka: winda / czoło / wykop |
|---|---|---|---|---|---|---|---|---|---|
| PORT | −15,14 | −14,11 | −14,11 | −13,35 | −12,93…−9,71 | −2,10 | patrz 5.3 | 23…29 | −14,75 / −11,55 / −11,30…−9,94 |
| M1 | 81,39 | 82,40…83,76 | 82,90 | 84,52 | 84,94…88,16 | 95,77 | 93,82…107,82 | 47…52 | 83,00 / 87,02 / 87,27…88,63 |
| M2 | 100,28 | 101,32…128,36 | 106, 122 | 129,12 | 129,87…135,36 | 144,72 | 141,12…155,12 | 72…77 | 101,78 / 134,32 / 134,57…135,93 |
| M3 | 147,58 | 148,62…168,10 | 153, 164 | 168,86 | 169,60…175,09 | 184,46 | 180,86…194,86 | 93…98 | 149,08 / 174,06 / 174,30…175,67 |
| M4 | 187,31 | 188,35…202,15 | 195 | 202,91 | 203,66…209,15 | 218,51 | 214,91…228,91 | 111…116 | 188,81 / 208,11 / 208,36…209,72 |
| M5 | 221,36 | 222,41…249,45 | 227, 243 | 250,21 | 250,96…256,45 | 265,81 | 262,21…276,21 | 136…141 | 222,86 / 255,41 / 255,66…257,02 |

Miejsca podane są dla platform Atlasa i Aquili. Mniejsza platforma może stanąć bliżej początku o różnicę połów długości. Pokład nad zjazdem jest zamknięty od lica portalu, więc doki stoją na pełnym pokładzie.

### 5.3. Przejście w bok

- Kształt: `lagodnie(t) = t³(t(6t − 15) + 10)`, jak w `obwod21.js`. M1…M5: z boku 2900 na 0 na 14 km, zaczyna się 12,0 km za szczytem (`dlugi`) albo 9,3 km (`stromy`).
- PORT: 2900 do km −9,0, potem łagodnie na 4200 do km 15,0, prosto do 37,0 i na 0 do 71,0. Tak omija nawę rampy powrotnej, która zajmuje oś.
- Pod ścianę i dno kanału wolno wejść dopiero, gdy strop skrajni jest niżej niż −2800. Sprawdzone na wszystkich sześciu zjazdach: pod płytami dna zostają 194 m od skrajni i 85 m od obudowy rury [Z].

### 5.4. Komora rozrządowa

Sala, w której zjazd z góry wchodzi do nawy toru głównego. Funkcje: włączenie, szyb towarowy z doku (kontenery schodzą na platformy), wrota kolejki, postój pustych platform dla wind.

- Wysoka (M1…M5): platforma gracza wchodzi od góry na z = −2100, bok 2900, i widzi pod sobą tor główny. Przechodzi w bok i w dół na oś.
- Niska (PORT, pod halą C): wchodzi z tunelu bocznego na z = −3600, bok 4200.
- W skrajni drogi gracza (±1000 m w bok, −450…+700) nie ma słupów. Szyna kolejki kończy się na boku 4700, z = −3600, we wrotach w zewnętrznej ścianie. Małe pasy toru zaczynają się na wewnętrznym boku −1550 od przęsła 30.
- Dopóki odcinek M nie jest zbudowany, w jego przęsłach stoi zwykły tunel.

### 5.5. Tor główny pod miastem A

- Oś z = −3600 od rampy powrotu (stopa km 37,9) do przęsła 191,7, gdzie wchodzi w dzisiejszy tor. Na wschód od przęsła 191,7 nic się nie zmienia: te same `s`, prędkości i czasy.
- Pod Bramą idzie środkowym portalem na −3600. Trzeba usunąć wrota w `brama-srodek` **i otworzyć ścianę kadłuba za nimi**: w `opisPrzerwy21` krawędź miasta A ma dziś otwory tylko na pasy boczne [Z]. Dostaje taki sam otwór tunelu jak krawędź miasta B (±2790, −4290…−2795), a wnętrze kadłuba zamyka się od środka także pod miastem A.
- **Ślepe szyby pasów bocznych** (przęsła 157…159, bok ±1246…1854, −4290…−2990) stoją w środku nowej nawy [Z]. Szyb −1550 znika, bo pas biegnie dalej na zachód. Szyb +1550 zostaje jako rura z wrotami na końcu i dostaje obudowę z zewnątrz: statki z tego pasa nadal wyjeżdżają na tor spod Bramy.
- Widełki zejścia w przęsłach 178…186 stoją w skrajni [Z]: rozstawić je na boki. Szyna zejścia w przęsłach 180…191 jest **iglicą**, jak na obwodzie: podniesiona prowadzi ze stacji przy Bramie, opuszczona chowa się w szynie głównej i zwalnia drogę z tunelu. Ruch 3 s, skończony, zanim okręt jest 40 km przed nią.
- **Klapa kolejki przy Bramie** (km 289,5…291,5) wypada nad torem głównym. Ściany jej szybu poniżej −2790 znikają, w stropie tunelu zostaje obramiony otwór. Platformy tamtej kolejki wynurzają się więc z toru głównego: gdy gracz jedzie tunelem w dowolną stronę, kolejka `A` stoi, a klapa jest zamknięta, zanim okręt jest 60 km przed nią.
- Otoczenie: przęsła 13…22 „Akwedukt” (nawa rampy), 30…77 „Struna”, 78…92 „Akwedukt”, 99…110 „Struna”, 117…159 „Akwedukt” i „Struna” na zmianę po sześć przęseł. Odmian `studnia` nie używać, bo przebijają dno kanału. Nigdzie nie ma okien mieszkań.
- Pas +1550 zostaje pusty do przęsła 157, bo z tej strony wchodzą zjazdy. Jego miejsce zajmują po kolei trzy wnęki: rozdzielnia cewek, pas wozów serwisowych, peron ewakuacyjny.
- Promienie światła, ekrany w ścianach i mgiełka jak w tunelu pod Palma Nova. Tunel jest oświetlony na całej długości.

## 6. Powrót i wyrzut w kanale

| Etap | Miejsce | Uwagi |
|---|---|---|
| Palma Nova, obwód | bez zmian do przęsła 228 | wielki pas powrotny |
| Most na tor główny | przęsła 228 → 200 | kształt `MOST_POWROTU`, odbity; strona planety jest tam pusta [Z]. Przy wyjściu `port` limit prędkości schodzi z 90 do 34 km/s na 130 km przed przęsłem 228. Dzisiejszy limit wpuściłby platformę na most z 40 km/s [Z] |
| Tor główny pod prąd | przęsła 200 → 20 | 34, potem 30 km/s; wspólny z wyjazdem |
| Rampa portu | stopa km 37,87, szczyt km **+24,60** | odbicie rampy z Palma Nova, te same części |
| Otwór rampy w dnie kanału | km 31,34…36,66 | odbity otwór z Palma Nova, bo ramę niosą te same części [Z]; dopisać **na końcu** `otworyDna21`; trzeci wpis to zawsze klapa kolejki |
| Wyrzut | km +24,60, z = 0, 500 m/s, dziobem do R01 | okręt włącza się 6,2 s wcześniej, jak dziś |
| Zjazd pustej platformy | profil `stromy` w stronę malejącej drogi, otwór km 18,1…20,2, stopa km 13,4 | dalej wrota zajezdni na km 11 |

- Stąd do doku D01 jest 43 s lotu, do stacji PORT 78 s.
- Dzisiejszy koniec przed Bramą zostaje jako drugie wyjście (zwrotnica na przęśle 215). Bez wyboru jedzie się do portu.
- Promy i statki kanału przecinają tor rampy [Z z kodu]: pasy ±705 na −1110, ±503 na −1225 i ±902 na −794. Na km 17…38 trzeba je odsunąć tak, jak robi to `objazd21.js` przy wyrzutni.
- Miejsce startu `PRZELADUNEK` (km 26,49, bok 0, z −1140) wypada w szynie rampy: okręt wchodziłby w nią na 157 m [Z]. Potrzebuje nowego miejsca. Nisko nad dnem oś kanału jest zajęta na km 18,1…21,2 i 30,1…36,7, na płaszczyźnie gry wolna wszędzie.
- Tor główny jest jeden dla obu kierunków. Gdy gracz nim jedzie, stoi kolejka stacji przy Bramie. Kolejki na pokładzie jeżdżą dalej, bo kończą się we wrotach i na tor główny nie wchodzą.

## 7. Zabranie okrętu z kanału

### 7.1. Przebieg i czasy (PORT, okręt na środku kanału)

| Chwila | Faza (`zam.faza`) | Co się dzieje |
|---|---|---|
| 0,0 s | `kolejka` | U. Klapy się rozsuwają, winda wiezie platformę dobraną do okrętu |
| 6,7 s | | platforma stoi na miejscu, uchwyty otwarte; M1 najpóźniej 10,8 s, M2…M5 15,5 s |
| 0…10,7 s | `naprowadza` | stacja prowadzi okręt według czterech zasad niżej |
| 16,2 s | `opada` | 5,5 s zejścia na platformę po turkusowych promieniach |
| | `wpina` → `gotowy` | uchwyty się zamykają, okręt gaśnie, jak dziś |
| do 53 s od U | | czekanie na wolną drogę według reputacji (punkt 8.1) |
| W | jazda | szczyt po 2,3 s, dół zjazdu 8,6, tor główny 14,2, Brama 22,5, odkryty tor 24,5, Palma Nova 68,8 s |

**Droga okrętu nad miejsce** (dzisiejsza funkcja `lot` jej nie zna, sam warunek wysokości nie wystarcza):

1. W kanale najpierw do środka: |bok| ≤ 1140 m minus to, ile kadłub zajmuje w poprzek przy swoim kursie. Dopóki spód okrętu jest niżej niż −300, a okręt jest bliżej ściany, nie wznosi się. Ściana kanału ma prześwit ±1202 [Z].
2. Wzdłuż kanału aż oba końce kadłuba miną ściany sąsiednich budowli o 50 m. **Dopiero wtedy w bok.** Bez tego okręt wezwany zaraz po wlocie (km −18), a to najczęstszy przypadek, wchodzi w bramę G0001 [Z, wszystkie cztery kadłuby].
3. Nad kanałem nie wyżej niż z = 0. Do 420 m nad miejsce (małe okręty 300 m) wznosi się dopiero za bokiem 750. Nad kanałem biegną pasy ruchu bram G (bok 344 na z 363 i bok −272 na z 563): przy wznoszeniu od razu statek wchodził w kadłub Atlasa w 170 z 200 prób, po zmianie w żadnej, a czas jest ten sam [Z].
4. Rezygnacja idzie tą samą drogą z powrotem: w górę, w bok, przed bokiem 750 z powrotem na z = 0, stery na boku 700.

| Skąd | Atlas | Aquila | jacht | Custos |
|---|---|---|---|---|
| naprzeciw miejsca, nad miejscem / na platformie | 10,7 / 16,2 s | 10,7 / 16,2 | 10,7 / 16,2 | 10,7 / 16,2 |
| tuż po wlocie bramą, 3,9 km wcześniej | 21,4 / 26,9 s | 21,7 / 27,2 | 19,3 / 24,8 | 18,9 / 24,4 |
| najdalej (5,8 km) | 26,0 / 31,5 s | 26,3 / 31,8 | 23,9 / 29,4 | 23,5 / 29,0 |

- Sufity ruchu dla stacji na pokładzie: wzdłuż 420 m/s i 175 m/s², **w bok 420 i 170, w pionie 260 i 130**, obrót 20°/s i 13°/s². Stacje przy Bramie i w Palma Nova zostają przy dzisiejszych.
- Rezygnacja (U) działa do ruszenia. Okręt wraca nad kanał według zasady 4 i dopiero tam oddaje stery.
- Na pokładzie nikt nikomu nie zajeżdża drogi: okręt gracza i kolejka mają osobne szyny i osobne zjazdy.

### 7.2. Prędkości i ruch kadru

| Odcinek drogi | Najszybciej | Przyspieszenie |
|---|---|---|
| po pokładzie | 3000 m/s | 300 m/s² |
| na szczycie | 750 (`stromy`), 2200 (`dlugi`) | 300 |
| w zjeździe | 2800 | 600 |
| tunel boczny i komora PORTU, do km 71 | 14 000 | 7200 |
| komora M, do końca przejścia w bok | 2800 | — |
| tor główny | 30 000 | 7200 |

Tempo obrotu kadru [Z, na wzorach]: PORT 18,0°/s w pionie i 16,6°/s w bok, M1 18,6 i 13,1 (z dalszego końca), M2…M5 16,3 i 13,1. Dzisiejszy obwód ma 23,5 i 22,9.

Czas do Palma Nova i dookoła (do Bramy), z obu końców odcinka: PORT 69 / 79 s, M1 67…69 / 77…78, M2 67…77 / 77…87, M3 65…73 / 75…83, M4 64…70 / 74…80, M5 63…73 / 73…83. Palma Nova → port 62,7 s. PORT → dookoła → port 96 s.

### 7.3. Zapasy

| Okręt | Platforma | Oś okrętu na pokładzie | W wykopie w bok (±550) | Do stropu portalu (+650) | Nad keją w drodze na platformę |
|---|---|---|---|---|---|
| Custos (160 m) | `platforma-fregata`, 306 × 251 m | −371 | 418 m | 995 m | 466 m |
| M-14, Hasta | `platforma-niszczyciel`, 400 × 300 m | −368, −349 | 392 m | 959 m | ok. 470 m |
| jacht (444 m) | `platforma-jacht`, 564 × 319 m | −321 | 382 m | 905 m | 493 m |
| Atlas (1700 m) | `platforma-atlas`, 1850 × 828 m | 0 | 114 m | 390 m | 469 m |
| Aquila (1755 m) | `platforma-aquila` (do eksportu), 1890 × 853 m | ok. −33 | 110 m | 459 m | 413 m |

- Custos i jacht jadą na gotowych platformach, `wybierzPlatforme` już je dobiera [Z]. Aquila i pancernik mają dziś tylko wersje „pod prąd”, więc bez eksportu wersji zwykłych pojechałyby na platformie Atlasa.
- Winda gracza ma szerokość ±520 m, czyli 80 m zapasu dla Aquili. Na długość zostaje po 25 m od platformy Aquili (−985…+905 od środka) do obu krawędzi klapy i 30 m od klapy do bryły bramy G0001.

### 7.4. Kamera

- **Postój**: za rufą Atlasa stoi brama G0001, więc kadr stacji patrzy znad kanału: `oko = okręt + d · (−0,23 wzdłuż, −0,83 w bok, +0,51 w górę)`. `d` to 3,7 km dla Atlasa, 1,4 km dla jachtu, 0,5 km dla Custosa, między nimi według długości okrętu. Przy 0,9 km Custos zajmowałby 10% szerokości kadru, a ma co najmniej 18% [Z]. W kadrze jest okręt, hala za nim i parking.
- **Ruszenie**: kadr schodzi za rufę, zanim oko dojdzie do wykopu: Atlas w 5 s, jacht w 4,7 s, Custos w 3,6 s, bo jego oko jedzie tylko 0,7 km za nim [Z].
- **Zjazd i rura**: strop kadru 490 m nad osią, w rurze i komorze 575 m. Na torze głównym jak dziś w tunelu.
- Mały okręt jest pierwszym pasażerem: Custos ma na platformie wypełniać co najmniej 18% szerokości kadru 16:9 (na ekranie 32:9 to 9%). Kółko przybliża tak samo jak dziś na platformie.
- Od przejęcia okrętu przez stację kadr prowadzi tor, bo kamera ringu traci nad pokładem swoje prowadzenie.

## 8. Kolejka, ruch platform, zajezdnia

### 8.1. Kolejka

- Statki czekają na szynie kolejki od czoła do tyłu, z odstępem 60 m, i ruszają co 8 s swoim zjazdem. Gracz dostaje wolną drogę 5 s po ostatnim statku, który ma przed sobą.
- Prawo przejazdu bez zmian (`PRAWO_PRZEJAZDU`). Najdłuższe czekanie od wezwania [Z, próba na każdym odcinku]: sojusznik 13 s, życzliwa 21, neutralna 45, nieprzychylna 53, okręt wojskowy od życzliwej 5 s. Granica 60 s bez wyjątku.
- Na PORCIE i M1 jest naraz pięć statków. Na długich odcinkach więcej, bo jadą po nie od przystanku: M2 i M5 dziewięć, M3 osiem, M4 siedem. Jadą 1100 m/s, więc w kadrze zwykle coś się rusza.
- Mieszanka jak dziś: liniowiec, jacht, kurier, niszczyciel, fregata. Kto zjechał, znika za wrotami dopiero na z = −3600.
- Zapowiedź czekania w panelu liczy też statki, które dopiero nadjeżdżają. W próbie myliła się o 24 s na krótkich odcinkach. Dopuszczalny błąd to 5 s.

### 8.2. Wezwanie z dowolnego miejsca

`wezwanie(s, pol)` zwraca najbliższe dozwolone miejsce. Wolno wezwać, gdy okręt jest w kanale (bok ±1450, z ±1500) i miejsce jest nie dalej niż 6 km od punktu, w którym okręt wyhamuje. W innym razie panel mówi, co przeszkadza (dok, brama G0004, R01, dworzec) i gdzie jest najbliższe miejsce. Windę wybiera najbliższą, platforma dojeżdża szyną do 3 km/s.

### 8.3. Zajezdnia, przęsła 5…9

Miejsce przeglądów i postoju pustych platform. Pięć rzędów na boku 5000…8300, po jednym na rozmiar (kurier, fregata, niszczyciel, jacht, liniowiec), gotowe części z toru, razem 24 sztuki. Rzędy omijają przęsło 7, gdzie stoi hala przeglądów (dzisiejszy `Warsztat`, bok 4764…8026). Dwie windy (km 11,3 i 17,0), co 40 s jedna platforma zjeżdża albo wyjeżdża. Pod spodem kończy się zjazd pustych z rampy powrotu.

## 9. Parkingi

Dla małych prywatnych statków. Atlas tu nie staje.

| Rząd | Bok | Łoże | Na moduł 946 m | Statki |
|---|---|---|---|---|
| L, najbliżej kanału | 5400…6100 | 480 × 220 m | 3 | jacht 437 m (gotowy) |
| M | 6100…7350 | 260 × 140 m | 12, dwa rzędy z aleją 260 m | nowe 150 i 220 m |
| S, najbliżej drogi | 7350…8450 | 110 × 60 m | 38, trzy rzędy pod łukiem | nowe 38, 62 i 96 m, kurier 64 m (gotowy) |

- Duże stoją najbliżej kanału, bo z kamery Atlasa statek 64 m ma ok. 19 pikseli, a jacht ok. 130 [Z].
- Miejsc: PORT 265; przystanki M2…M5 po 200; parkingi 59…62, 123…126 i 152…155 po 424; dworzec 304. Razem ok. 2600 od PORTU do Bramy.
- **Dworzec Centralny**: na płycie są lądowiska promów z rozkładu (bok 4060, 5050, 6040 i 7030, po dwa na pole 946 m [Z]). Parkujemy tylko w rzędzie S na boku 7350…8450. Te łoża nie mają własnych przylotów, bo przez ten sam pas odlatują promy i liniowce.
- Zajęte 75%. Model, lakier i zajętość wynikają z numeru łoża, więc po powrocie stoją te same. Zajęte łoże ma wokół okrąg ciepłego światła, wolne słaby turkusowy.
- Statki leżą w płytkich łożach z uchwytami, nie na podwoziach.
- Między łukami M i S jest pas drzew pod szkłem i chodnik do alei na boku 5200…5400. Stamtąd wchodzi się do hali, na peron i do pawilonu. Przy dworcu chodnik prowadzi do molo.
- **Ruch**: 6% łóż żyje. Przylot od kosmosu korytarzem szerokim na 1200 m, na wysokości środka parkingu, bok 16 000 → 9350, zniżanie z +250 do −700 m, kołowanie 60 m/s drogą i aleją, razem ok. 35 s. Naraz najwyżej 10 statków przy jednym parkingu. Położenie jest funkcją czasu gry, bez zapisu stanu.
- Korytarz parkingu leży co najmniej 2,8 km od osi najbliższej bramy G, więc nie przecina jej szlaków (x do 1600 m, promień skrętu do 1420).
- Przy pawilonie PORTU jedno łoże M jest zawsze wolne i oznaczone. To miejsce na przyszły własny statek gracza. Teraz nic nie robi i nic o nim nie piszemy w grze.
- Marina Zero i parking na dnie Zapadliska należą do gałęzi `miasto-rozrywki`. Mogą wziąć z tego zestawu łoża i małe statki.

## 10. Panel, napisy, ekrany, światło

- **Panel** (`opisKolei.js`), lewy górny róg jak dziś. Poza zasięgiem wezwania jest schowany albo mówi jedno zdanie.

| Stan | Treść |
|---|---|
| można wezwać | nazwa miejsca („Stacja PORT”, „Kolej, km 114”), cel, czas jazdy, platforma, kolejka; „U Zamów platformę” |
| obok jest dok, brama, port | „Tu stoi dok. Najbliższe miejsce: 3,2 km przed Tobą” |
| jazda | jak dziś: odcinek, prędkość, czas |

- **Cel**: z miasta A domyślnie Palma Nova, E przełącza na jazdę dookoła. Wybór zostaje na następny raz. Panel pokazuje oba czasy.
- **Ekrany**, wszystkie wbudowane w ściany, treść daje moduł propagandy: głowice żeber na km −17…−14 („SZYBKA KOLEJ”, odległość, strzałka w lewo) i po jednej takiej serii za każdą bramą G od odcinka M; znak stacji PORT (nazwa i najbliższe odjazdy z kolejki, po obu stronach); tarcza portalu (cel i czas); ściana komory i tunelu jak w Palma Nova.
- **Światło nocą**: blok ORC miał 7,4% świecącej powierzchni, dok ma 2,7% [Z]. Nowa lewa strona ma mieć co najmniej 4% w kadrze z kanału: krawędź kei, prowadnice szyn, wykop, hala, łoża, lampy drogi z kosmosu, a z daleka portal i znak stacji.
- Barwy: porcelana, mosiądz, turkus dla kolei, ciepłe światło w wykopach i komorach, bursztyn na drodze z kosmosu. Szyny i uchwyty w stylu „Struna”.
- Lampy wpisane na stałe pod dawne budowle (`nadDoki`, `plamaPomostu`, plama `taras` w `swiatloKanalu.js`) trzeba przepiąć na układ z `lewa21.js`.

## 11. Dane sieci

**Droga to numer odcinka × 1e8 + metry w stronę jazdy.** Dzisiejsze wartości się w tym mieszczą i nie zmieniają: 0 ring, 1 obwód, 2 powrót z Palma Nova.

| Numer | Odcinek | Dokąd przechodzi |
|---|---|---|
| 0, 1, 2 | jak dziś | jak dziś; z 1 i 2 na przęśle 228 wyjście `port` (domyślne) albo `prosto` |
| 3 | tor główny pod miastem A z lotem | 0 w przęśle 191,7 |
| 4 | powrót: most, tor główny pod prąd, rampa | koniec `kanal` |
| 10 | PORT | 3 |
| 11…15 | M1…M5 | 3 |
| 20 | zarezerwowany: „Stary pas toru”, tajny zjazd na dno Zapadliska | koniec `dok` |
| 30, 40, … | po dziesięć na każde następne miasto | — |

```js
// src/game/tor21/siec21.js — czysty
export const MIASTA_KOLEI = [
  { id: 'TN', nazwa: 'Terra Nova', brama: 160, kolej: [-8, 159], baza: 10,
    wyrzut: { korona: 24600, zwrot: -1, puste: 'stromy' }, most: [228, 200] },
  { id: 'PN', nazwa: 'Palma Nova', klif: 858, zespolKorony: 13, stacja: 'B',
    tajny: { nr: 20, jawny: false, wymaga: 'kod', od: 866, bok: -1550, dl: 263000, konczy: 'dok', najwiekszaPol: 317 } }
];
export const TORY_MIEDZY = [{ z: 'TN', do: 'PN', wzor: 'dzisiejszy' }];      // docelowo 12

// Odcinek. Wszystko, o co dziś pytają naObwodzie / naPowrocie, jest polem.
{ nr, id, zwrot, dl, poza(u, bok, nad, wy), naRing(u), zRingu(s), limit(u), etapy,
  dalej(u, wybor), doKonca(u), konczy,        // null | 'kanal' | 'staje' | 'dok'
  pusta,                                      // 'zjazd' | 'staje' | 'winda'
  strop(u), nazwa(u), wTunelu(u), blokuje }   // blokuje: które kolejki stoją, np. ['A']
```

- `naPowrocie(s)` nie ma dziś górnej granicy (`s ≥ 1,5e8`), więc każdy nowy odcinek od 3 w górę udawałby powrót z Palma Nova. Czyta ją osiem plików (`trasa21`, `stacjeToru`, `luk21`, `kadrToru`, `kadrObwodu`, `modul`, `rozjazd`, `stanToru`). Granica 2,5e8 wchodzi w kroku przerabiania drogi, zanim pojawi się pierwszy nowy numer [Z].
- `u` to metry liczone po ringu, nie po pochyłej szynie. Prędkość wzdłuż szyny przelicza `limit` i krok, jak w dzisiejszej trasie.
- **12 miast**: miasto to wiersz w `MIASTA_KOLEI`, odcinki pokładu liczą się same z reguły 3.2 i stałych z 5.2. Nic w rdzeniu, panelu ani obrazie nie zna liczby miast. Kandydaci na miejsca: `.tmp/tor21/siec/naj-Ziemia-M12x1321.json`.
- **Przelot bez zatrzymania** przez miasto A pójdzie z zachodu rezerwą na boku 5700 i włączy się w tunel boczny PORTU przed km 30.
- **Tajny zjazd**: zwrotnica przyjmuje dowolną listę wyjść. Wyjście z `jawny: false` nie pojawia się na znaku, w panelu ani na liście celów, a rdzeń odmawia go bez `wymaga`. Teraz powstaje sam wpis i test, że go nie widać. Miejsce jest: dno Zapadliska (km 1910) leży 200 m nad stropem tunelu, a pas −1550 biegnie pod nim [Z].

## 12. Modele

Trójkąty: z bliska / średnio / daleko. Stan: **G** gotowe, **P** przeróbka, **N** nowe. Progi pokładu: 2,5 km, 12 km, 335 km; toru jak dziś.

### 12.1. Szyny i tunel (droga toru: `scripts/blender/tor21/koncepcje/lewa/`, eksport `eksport_gry.py`, `tor21-gry.mjs`)

| Id | Wymiar | Budżet | Stan |
|---|---|---|---|
| `szyny-zejscie` na pokładzie, `szyny-rampa` w łukach (gięte shaderem, strzałka najwyżej 2 m) | 1892 m, 473 m | jak dziś | G |
| `szyny-rampa-wysoka`: ta sama szyna z prowadnicami +150 m na szczyt `stromy` | 473 m | jak `szyny-rampa` | P |
| `lacznica-szyna` jako szyna kolejki, na ławie 46 m (spód modelu −386, pokład 432 m pod osią) | 1892 m | 1948 / 58 / 18 | G, ława w pokładzie |
| `winda-gracza`: pomost z klingą, dwie klapy, szyb 1100 m | 1940 × 1040 m, szyb do z −1940 | 14 / 2,5 / 0,2 tys. | N |
| `winda-statkow` | 660 × 360 m | 5 / 0,9 / 0,08 tys. | N |
| `wykop-stromy`, `wykop-dlugi` | 3220 i 5490 m × 1100 m | 30 / 5 / 0,4 i 36 / 6 / 0,4 tys. | N |
| `wykop-kolejki` z portalem | 1360 × 520 m | 16 / 2,8 / 0,25 tys. | N |
| `portal-zjazdu` | 240 × 1500 m, do z −300 | 45 / 7 / 0,5 tys. | N |
| `rura-a`, `rura-b` (równe światło, dwa rytmy), `rura-port` (przewody i kładki obsługi pod R01), `rura-arkada` (okna na nawę rampy, km 28…43) | 946 m, ±1180 | po 9 / 1,4 / 0,12 tys. | N, gięcie `TRYB.wiraz` |
| `rura-kolejki` | 946 m, ±250 | 3 / 0,5 / 0,06 tys. | N |
| `komora-niska-a/b`, `komora-wysoka-a/b` (szyb towarowy tylko w b) | 1892 m | po 40 / 6 / 0,25 tys. | N |
| `komora-czolo-niskie`, `komora-czolo-wysokie`, `komora-wylot` | ściany z otworami | po 30 / 5 / 0,2 tys. | N |
| `tunel-tn-rozdzielnia`, `-serwis`, `-peron` | 1892 m, ±2800 | po 28 / 4,4 / 0,2 tys. | P z `tunel-struna-przeslo` |
| `szyny-tunel-tn`, bez pasa +1550 | 1892 m | jak dziś | P |
| rampa portu: `rampa-*`, `tunel-akwedukt-*` | odbicie | jak dziś | G |
| `zejscie-widelki-178…186` rozstawione, iglica 180…191 | | jak dziś | P |
| ściana kadłuba miasta A z otworem na tunel, szyb −1550 usunięty, szyb +1550 z obudową i wrotami (punkt 5.5) | przęsła 157…160 | bez wzrostu | P, `krawedziePrzerwy21.js`, `kadlubPrzerwy21.js`; N obudowa |
| `brama-srodek` bez wrót na −3600; strop tunelu z otworem klapy (przęsło 153) | czoło; 1892 m | bez wzrostu; 28 / 4,4 / 0,2 tys. | P, `czolo_brama_portal.py`; N |
| `platforma-aquila`, `platforma-pancernik` | 1890, 785 m | jak wersje „pod prąd” | P, sam eksport |
| `porty-c.glb` bez ukrytych spodów, H02, R01, M03, P04. Wypada **tylko to, co w całości leży wewnątrz zamkniętego kadłuba**: niżej niż −900 na boku ponad 1700 i niżej niż −2720 na boku −3800…1700. Belki ramy kila R01 (z −3360…−1970) biegną od środka na zewnątrz: przeciąć je na boku 5600 i usunąć część bliższą kanału. **Kil i galerie maszynowni zostają**, bo widać je z orbity [Z]: samo cięcie według boku i wysokości zabrałoby 13 937 widocznych trójkątów R01 i po 1500 pozostałych portów | | maleje | P, `porty-ringu-c.py`, `base()` i rama kila R01 |

### 12.2. Pokład (droga dworca: generatory numpy w `scripts/blender/lewa21/`, potem `scripts/lewa21-gry.mjs`)

| Id | Wymiar | Budżet | Stan |
|---|---|---|---|
| pokład lewy | cały ring, bok 1950…10 600 | razem 25 tys. | liczy go kod, wzór `nawierzchnia21.js` |
| `keja-gladka`, `keja-rozdzielnia`, `keja-wezwanie` | 946 m | 3 / 0,5 / 0,06 tys. | N |
| `maszt` | 420 m | 1,2 / 0,25 / 0,04 tys. | N |
| `hala` | 946 × 1000 × 620 m | 22 / 5 / 0,24 tys. + szyby 600 | N, wzór `hala.py` dworca (880 m rozpiętości) |
| `hala-czolo` | 120 × 1300 m, do z −100 | 14 / 3 / 0,26 tys. | N |
| `znak-stacji` | 160 × 600 m, z −842…+250, ekran po obu stronach | 12 / 2,5 / 0,2 tys. | N |
| `pawilon-a`, `pawilon-b` | 420 × 180 × 70 m | 16 / 3 / 0,18 tys. | N |
| `parking-l`, `parking-m`, `parking-s`, `parking-koniec` | 946 m; koniec 160 m | 9, 14, 16, 6 tys. / 1,5…2,2 / 0,12…0,15 tys. | N, drzewa G (`tor21-drzewa`) |
| `wieza-nadzoru` | 90 × 90 × 260 m | 9 / 1,5 / 0,12 tys. | N |
| `skraj` | 946 m, bok 10 200…10 600 | 1,5 / 0,3 / 0,04 tys. | N |
| `Pochylnia-DAL` | sylwetka doku | 0,2 tys. | N; dziś z daleka każdą budowlę udaje `Hala-LOD` |
| `Pochylnia`, `Warsztat`, bramy G, żebra, wnęki, kil | | bez zmian | G |

### 12.3. Małe statki (`scripts/blender/lewa21/statki/`)

Pięć kadłubów cywilnych: 38, 62, 96, 150 i 220 m. Po 4000 / 900 / 120 trójkątów, lakier w dwóch barwach pod kodem .52, bez gniazd broni. Sylwetki mają się różnić z 3 km. Tylko do oglądania, bez szkieletu fizyki.

### 12.4. Zasady dla modeli

- Bez kodu .35 (okna mieszkań). Ściana techniczna .41, sterownia .26 do 3% ściany, witryna .44 tylko w pawilonie i hali.
- Wypiek łuny i zacienienia w eksporcie, listwy światła jako osobna siatka `linie`, szyby osobno, ekrany z UV w metrach.
- Każdy moduł ma podaną funkcję z tej umowy. Element bez funkcji wypada.
- Dwa takie same moduły nie stoją obok siebie, gdy istnieje druga odmiana.
- Szarych klocków na próbę do gry nie wkładamy.

## 13. Styki między częściami

```js
// src/game/ringStocznia/lewa21.js — czysty; JEDYNE miejsce, które wie, co stoi po lewej
export const CO_LEWA = { nic: 0, poklad: 1, szyna: 2, zjazd: 3, przystanek: 4, parking: 5, stacja: 6, dok: 7, zajezdnia: 8, dworzec: 9 };
utworzLewa21(orbita) → {
  przeslo(k, wy),        // wy = { co, dok: 0 | 1 | 2, rzedy: bity L = 1, M = 2, S = 4, kolej: 0 | 1 }, bez alokacji
  odcinki,               // tabela 5.2: { id, nr, od, szczyt, profil, slot0, slot1, windy, front, winda2, stale, wykop, wykopKolejki, stopa, bokDrogi, komora }
  otwory,                // { rodzaj: 'winda' | 'windaStatkow' | 'wykop' | 'wykopKolejki', od, do, b0, b1 }: dziury w pokładzie
  moduly(k, stawiaj),    // stawiaj(id, s, odmiana, zwrot): co obraz i kolizje mają postawić w przęśle
  parkingi,              // { id, od, do, rzedy, miejsca }; loze(id, nr, wy) → { s, bok, z, kurs, rzad, zajete, model, lakier }
  wezwanie(s, pol, wy)   // { wolno, slot, odcinek } albo { wolno: false, powod, najblizej: { s, odleglosc, nazwa } }
}
```

- Zestaw pokładu: `assets/terra-nova/lewa21/lewa21.json` = `{ wersja, moduly: { <id>: { dl, poziomy: [{ plik, trojkaty, prostokat }], linie?, szyby?, ekrany?, cien? } }, statki: { <id>: { dl, szer, poziomy } } }`. Części toru dochodzą do `tor21.json` w dzisiejszym formacie.
- Rozkazy `tor(...)`: bez zmian, `zamow` dostaje pole `cel` (`'PN'` albo `'dookola'`).
- Migawka `kolejka`: `stacja` to id odcinka (`'PORT'`, `'M1'`…, `'A'`, `'B'`), dochodzą `rodzaj` (`'poklad'` albo `'rampa'`), `cel`, `wezwanie: { wolno, powod, najblizej }`, `winda: [s, y, w]` (0…1). Statki i platforma zostają wierszami `[…, s, y, z, kat, v]`, z `y` 2900 albo 4700.
- Obraz platform: hak `rozklad.goscie`, jak dziś. Światło i cień gościa spoza toru nie mogą brać najbliższego przęsła toru.
- Dziury w pokładzie, kadłub i kolizje czytają tę samą listę `otwory`. Kadłub oddaje poziome pole lewego pokładu (bok 1950…10 600), w to miejsce wchodzi siatka pokładu. Pod halą C leży ona 180 m niżej, jak dziś kadłub.
- Po wgraniu gałęzi `kolizje-ringu` układ woła `coStoi21.js`, a nie `przesla21.js` wprost.

## 14. Pliki i właściciele

| Kto | Pliki | Może zacząć |
|---|---|---|
| **Układ** (pierwszy, krótki krok) | `src/game/ringStocznia/lewa21.js`, `zakladOrbity21` (zostaje, mówi, gdzie dziś stoi dok), `tests/lewa21.test.mjs`; wzór `lewa21.proto.mjs` | od razu |
| **Rdzeń** | nowe `src/game/tor21/{siec21,zbiorcze21,tunelA21}.js`, `src/okrety-szkielet/naped/kolejkaPokladu.js`; zmiany `trasa21.js`, `powrotB21.js`, `stacjeToru.js`, `dokowanieToru.js` (droga z punktu 7.1), `tor.js`, `objazd21.js`; testy `tor21*` | od razu, z tabelą 5.2 |
| **Modelarz torów** | `scripts/blender/tor21/koncepcje/lewa/`, `czolo_brama_portal.py`, widełki, `eksport_gry.py`, `tor21-gry.mjs`, `assets/terra-nova/tor21/` | od razu |
| **Modelarz pokładu** | `scripts/blender/lewa21/`, `scripts/lewa21-gry.mjs`, `assets/terra-nova/lewa21/` | od razu |
| **Modelarz statków** | `scripts/blender/lewa21/statki/`, wpisy w `lewa21.json` | od razu |
| **Porty** | `scripts/blender/porty-ringu-c.py`, `assets/porty-c.glb` | od razu |
| **Obraz pokładu** | nowe `src/3d/lewa21/` (pokład, moduły, parkingi, statki), wycięcia w `przesla21.js`, `materialTarasow`, `swiatloKanalu.js`, `kadlubPrzerwy21.js` (dziury, ściana miasta A, szyby z 5.5) | po układzie |
| **Obraz toru** | `src/3d/tor21/` (lista ramp zamiast jednej, rury, komory, iglica, okna przęseł wokół oka) | po układzie i rdzeniu geometrii |
| **Klej i kamera** | `src/gra/tor/{modul,opisKolei,panelKolei,akcje,kadrToru,stanToru}.js`, wpisy propagandy | po migawce rdzenia |
| **Prowadzący** | ta umowa, reguły `.claude/rules/{tor-ringu,ring-terra-nova-21}.md`, nowa `lewa-strona-ringu.md`, wiersz w `AGENTS.md`, scalanie | |

Cudzego pliku nie zmienia się bez zgody właściciela. Zmiana styku z punktu 13 idzie przez prowadzącego.

**Inne gałęzie.** Najpierw wchodzą do main: `kolizje-ringu`, `rezyser-ringu`, `miasto-rozrywki`, potem nasza praca. Po wgraniu nowych modeli trzeba od nowa wypiec kolizje (`ring21-bryly.mjs`, `kolizje21-miasto.mjs tor`) i dane reżysera kadru. `cele-ringu` ma prowadzić TRAVEL TO do PORTU, nie do stacji przy Bramie. Miejsce startu „Stacja kolei ringu” przenosi się na km −19,3, dotychczasowe zostaje jako „Stacja przy Bramie”.

## 15. Kolejność

| Etap | Co gracz dostaje | Bramka |
|---|---|---|
| **1. Pokład** | znikają ORC, radiatory, nabrzeża i remizy; jest pokład z rysunkiem i światłem, keja, parkingi ze statkami, droga z kosmosu; w mieście A doki w grupach, poza nim doki na swoich miejscach | żadnej dziury, gołej blachy ani lamp w pustych miejscach, z kanału, z pokładu i z orbity; kolizje zgodne z obrazem |
| **2. PORT** | pierwsza stacja, kolejka, zjazd, tunel boczny, tor główny, Brama; przejazd do Palma Nova | fregata i Atlas od U do puszczenia w Palma Nova w prawdziwej grze |
| **3. Powrót** | z Palma Nova i dookoła do kanału przy porcie | cały obieg PORT → Palma Nova → port bez F2 |
| **4. M1…M5** | wezwanie z pokładu między bramami, zajezdnia w ruchu | wezwanie z 30 losowych miejsc |
| **5. Miejsce na dalej** | nic widocznego: dane na 12 miast, tajny zjazd | wpis tajny niewidoczny w panelu, na znaku i liście celów |

- Etapy 2 i 3 wgrywamy razem, bo stacja bez powrotu zostawia gracza daleko od portu.
- Rdzeń zaczyna od przerobienia drogi na listę odcinków **bez zmiany działania**: `poza`, `limit` i `krok` na trzech dzisiejszych drogach i obu planetach mają się zgadzać z obecną wersją co do bitu.
- Misji, handlu, rozmów, przesiadania się i własnego statku gracza nie budujemy.

## 16. Kryteria odbioru

**Rdzeń**
- [ ] Na każdym styku odcinków położenie ciągłe do 1 mm, kierunek do 0,01°. Tempo obrotu drogi do 19°/s na nowych zjazdach i do 24°/s na powrocie.
- [ ] Skrajnia ±1000 m, −450…+700 bez żadnego trójkąta modeli, na obu planetach. Na pokładzie i w wykopie ±550 m: maszty stoją 660 m od osi i sięgają −420, znak stacji zaczyna się 600 m od osi.
- [ ] Custos, jacht, Atlas i Aquila: dokowanie z ośmiu miejsc i trzech prędkości, w tym zaraz po wlocie bramą na km −18 z dziobem ku miastu, rezygnacja w każdej fazie. Kadłub nie bliżej niż 50 m od czegokolwiek poza platformą, licząc bryłę bramy, żebra, keję, halę i znak. Żaden statek z pasów bram G nie przechodzi przez kadłub.
- [ ] Okręt na platformie po 16 s, gdy stoi naprzeciw miejsca, i najpóźniej po 32 s z krańca zasięgu.
- [ ] 500 losowych przebiegów kolejki na odcinek: nikt nie stoi w miejscu, nikt nie wjeżdża w drugiego, czekanie do 60 s, zapowiedź z błędem do 5 s, platforma na miejscu do 16 s.
- [ ] Czasy: PORT → Palma Nova 69 ± 2 s, powrót 63 ± 2 s, wejście na most przy przęśle 228 najwyżej 34 km/s.
- [ ] Gdy gracz jedzie torem głównym, nikt inny na niego nie wjeżdża: ani z naprzeciwka, ani klapą przy Bramie.

**Obraz**
- [ ] Lewa strona do 1,2 mln trójkątów i 45 rysunków w kadrze, tunel do 1,5 mln i 42. Zero pipeline'ów w biegu. Do 0,3 ms procesora na klatkę bez zmiany przęsła. Pokład do 0,15 ms karty w 1440p.
- [ ] Nowe siatki do 32 MB na karcie, z pulami i cieniem do 45 MB, pliki do 16 MB.
- [ ] Z 335 km i z orbity widać dwie nitki szyn, plamy stacji i parkingów. Doki nie zmieniają się w hale.
- [ ] Statki, łuki i maszty rzucają cień we właściwą stronę także tam, gdzie Słońce świeci od dziobu.
- [ ] W zjeździe, komorze i tunelu nie widać pustego wnętrza kadłuba ani miasta z góry.
- [ ] Nocą co najmniej 4% świecących pikseli lewej strony w kadrze z kanału.

**Gracz**
- [ ] Pierwszy kadr nowej gry: portal i znak stacji widać na lewo od bramy, 1920 × 1080 i 5120 × 1440.
- [ ] Nowa gra, wlot przez G0001, skręt w lewo: znak widać od razu po skręcie, a w ciągu 10 s na ekranie jest też kolejka i podpowiedź klawisza U.
- [ ] Z orbity i z boku ringu porty mają cały kil i galerie, jak dziś.
- [ ] Poza miastem A żaden dok, który dziś stoi, nie znika (test `lewa21` na całym obwodzie).
- [ ] Przejazd fregatą jest tak samo czytelny jak Atlasem: okręt widać przez cały zjazd, kamera nie wchodzi w ścianę ani nie skacze przy przejęciu i oddaniu sterów.
- [ ] Przez każdą bramę G i do każdego doku da się wlecieć tak jak przed zmianą.
- [ ] Każda nowa rzecz na pokładzie ma w tej umowie podaną funkcję.

Do zmiany w testach: `orbita21` (układ zakładów, limit trójkątów), `r01Montaz` (wymaga dziś dwóch radiatorów widzianych z orbity), `ring21Technika`, `tor21Trasa`, `tor21Dokowanie`, `tor21Klej`, `tor21Kamera`, `tor21Przejazd`, `tor21Zestaw`. Nowe: `lewa21`, `tor21Siec`, `tor21Zbiorcze`, `tor21KolejkaPokladu`, `tor21Port`.

## 17. Zagrożenia

- Okno PORTU ma po 25–30 m zapasu na długość Aquili. Wymiary windy i klap są wiążące.
- Bez wycięcia spodów portów, wrót Bramy razem ze ścianą kadłuba i widełek zjazd z PORTU nie połączy się z torem. Te przeróbki idą pierwsze.
- Obraz toru zna dziś jedną rampę i jeden ciąg przęseł 157…1040. Lista ramp i okna wokół oka to największa zmiana w tej części.
- Otwór zjazdu pustych (km 18,1…20,2) leży 130 m za łukami R01, które nad osią kończą się na km 17,97. W samym otworze są tylko pasy dna żeber, a te mają gotową odmianę do otworu [Z].
- Wolny pokład po blokach ORC poza miastem A (ok. 4490 przęseł) ma dopóki co tylko keję i drogę do sąsiednich doków. Jeśli po obejrzeniu będzie wyglądał na pusty, reguła 3.2 pozwala wstawić tam parking jedną liczbą (`e ≤ 4`).
- Za R01, na km 9,5…18,9, gracz widzi zajezdnię pełną platform, ale nie może ich tam wezwać: najbliższe miejsce to PORT. Panel musi to powiedzieć.
- Cień toru zakłada dziś Słońce zza rufy. Na 30% ringu Ziemi świeci od dziobu [Z].
- Czasy, siły i zapasy są policzone na wzorach i modelach. Kadru stacji, zjazdu i komory nikt jeszcze nie widział w grze.
- Dane startu `STANOWISKO` i `NOC` pokazują frachtowiec w doku: po zmianie układu mają trafiać w dok z reguły 3.2.

## 18. Pytania do użytkownika

Jedno, zadaje je w rozmowie sesja prowadząca:

1. **W mieście przy starcie część doków ustąpi kolei i parkingom.** Z 73 zostanie 31, po trzy przed każdą bramą i przy portach. Poza tym miastem nie znika żaden dok. Rekomendacja: tak, bo bez tego nie ma długich wolnych odcinków, na których platforma po Ciebie przyjedzie. Bez tej zgody wypadają odcinki M3 i M4 (przęsła 78…95 i 99…113) i wraca tam 18 doków; PORT, M1, M2 i M5 działają dalej.

## 19. Co sprawdziła i zmieniła kontrola

Skrypty i wyniki: `.tmp/tor21/siec/kontrola/` (`k1`…`k16`, uruchamiać z katalogu kopii roboczej). Trójkąty wzięte z prawdziwych modeli ringu, przycinane do skrajni bez siatki pomocniczej.

| Było | Jest | Dowód |
|---|---|---|
| reguła usuwała 7958 doków poza miastem A i zostawiała po nich pusty pokład | doki zostają | `k9` z `PRZED=1`: „dok → poklad” 7958 przęseł; użytkownik kazał doki zostawić i nie chciał pustego pokładu bez funkcji |
| okręt idzie w bok, gdy jest dość wysoko | dopiero gdy minie ściany sąsiednich budowli | `k2`: wezwany na km −18 wchodził w bramę G0001, każdy z czterech kadłubów |
| wznosi się od razu do 420 m | nad kanałem najwyżej z = 0 | `k6`: statek z pasa bramy w kadłubie Atlasa w 170 z 200 prób, teraz 0 |
| okręt nad miejscem najpóźniej po 18,9 s | na platformie po 16 do 32 s | `k2` |
| napis PORT na czole hali, km −14,35 | znak stacji przy kanale, km −11,0 | `k4`, `k7`: czoła nie widać z żadnego miejsca przed stacją |
| „przed bramą stacji nie widać” | portal, hala i znak są w pierwszym kadrze gry | `k7`, `k14`, `widok-start-i-skret.png` |
| spody portów wycinane według boku i wysokości | tylko to, co leży wewnątrz kadłuba | `k12`: znikałby kil R01 widziany z orbity |
| pod Bramą usunąć tylko wrota | także otwór w ścianie kadłuba i szyby pasów bocznych | `krawedziePrzerwy21.js`, `k10`, `k11` |
| parking M i S na płycie dworca | tylko S za lądowiskami | `bryly21.js`: lądowiska na boku 6040 i 7030 |
| PORT: sześć modułów parkingu i wieża | pięć modułów i dwa zakończenia | 6 × 946 m to całe okno, na zakończenia nie było miejsca |
| otwór rampy km 31,6…36,5 | 31,34…36,66 | `k10`, odbicie dzisiejszego `otworRampy21` |
| spód małej szyny 432 m | 386 m i ława 46 m | `tor21.json`, `prostokat` |
| kadr Custosa z 0,9 km | z 0,5 km | `k8`, `k15`: 10% szerokości zamiast 18% |

Potwierdzone bez zmian [Z]: szyny, wykopy, rury, komory i przekrój toru głównego do przęsła 157 bez kolizji z tym, co zostaje (jedyny wyjątek to szyb klapy przy Bramie, który umowa usuwa); wszystkie zjazdy całe w kadłubie; czasy jazdy na obu planetach co do 1 s; tempo obrotu do 18,6°/s; ten sam układ przęseł −8…160 na Ziemi i Planecie 21; czekanie w kolejce do 53 s.
