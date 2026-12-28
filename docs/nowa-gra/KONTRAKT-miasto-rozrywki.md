# Palma Nova: miasto rozrywki na ringu Terra Novy

> Umowa dla modelarzy i kodu gry, 2026-12-24. Kręgosłup „Drugie Dno”, morze i szkło z „Palma Nova”, palma z osobnymi liśćmi, wielka kolejka „Golfsztrom”, park „Wielka Rafa”, podłogi świetlne i hologramy. Zmiana wymiaru wymaga zgody sesji prowadzącej.
>
> - **Kształty i liczby:** `scripts/blender/tor21/koncepcje/miasto-rozrywki/uklad.py` (czysty numpy). Obok niego w tym samym katalogu: `kolejka.py`, `park.py`, `swiatla.py` (też czysty numpy). Gdy ten tekst i kod się różnią, obowiązuje kod. `python plan.py json` i `python plan_atrakcji.py json` zapisują `uklad.json` i `kolejka.json` dla gry.
> - **Wygląd budynków:** `STYL-miasto-rozrywki.md`. **Tor, tunel, rampa i Klif:** `KONTRAKT-tor-ringu-planety21.md`. **Układ dwóch miast:** `PLAN-miasta-ringu-2026-12-23.md`.
> - **Obrazy:** `.tmp/miasto-rozrywki/atrakcje/calosc/` (kadry, plan z trasą, profil przejazdu) oraz `.tmp/miasto-rozrywki/projekt/` (`plan.png`, `przekroj.png`). To bryła układu, nie gotowe modele.

## Słowa użytkownika (2026-12-23)

- „czekamy na budynki, jheszcze wielki rollercoaster po calym osrodku - oraz inne w parku rozyrywki”
- „bez filmu - jeszcze hologramy z reklamami atrakcji”
- „wokolo kasyna i landmarkow "disco podloga" ogromne ekrany” (z obrazkiem pałacu gier „Wir” na pustej trawie)
- „klif - dopracowac pod rozrywke i zrobic miastko ze spejalizacja rozrywkową, kasyna, turystyka - tam beda lataly jachty i promy i tam beda misje przewozu pasazerow, akrtele nartkotyowe i caly polswiatek”
- „do dzielnicy turystycznej dolina ale przebudopwana pod sztuczne morze z plazami - laguna - na przyklad jak palma z dubaju”
- „nie lubie placeholderowych wynikow, wole modele wysokiej jakosci”
- „w góre i w dół a nie w szerokość”
- „brak tez lasow, parkow, drzew, gór, zieleni, same bloki” (tego ma nie być)
- Z wcześniejszych rozmów: osiedli nie wolno ciąć w połowie, a ekrany i hologramy są wbudowane w budowle w długich ciągach.

Wszystko poniżej to **rozstrzygnięcia sesji prowadzącej**, chyba że zacytowano użytkownika.

## Pomysł

**Jedna woda schodzi z dachu miasta na samo dno.** Welon spada z dachu na wzgórza, akwedukt prowadzi ją na szczyt palmy, stamtąd schodzi progami do laguny, a z laguny Kurtyną do Zapadliska. Im niżej, tym ciemniej i taniej. Na górze mieszkają właściciele, na dnie rządzą kartele. Miasto na wierzchu to Palma Nova, miasto pod nim to Drugie Dno.

Osiem rozstrzygnięć, które niosą projekt:

1. **Palma ma osobne liście i stoi jak widownia.** Przy pniu woda między liśćmi leży do 640 m nad laguną, ku czubkom schodzi do morza łukowymi wodospadami. Z góry widać palmę, z kanału tarasy i Wodne Schody na pniu. Każde lustro jest poziome.
2. **Morze zaczyna się tuż przy kanale.** Od zjazdu z rampy do Zapadliska lustro dochodzi do nabrzeża kanału, bez pasa torowisk i trawy.
3. **Zapadlisko ma trzy piętra, nie jedenaście.** Każde ma 540 m i kilka dużych brył. Górny mur jest ze szkła: widać przez nie morze od spodu, a turkusowe światło rozjaśnia przepaść.
4. **Jedno koło.** Koło Fortuny ma średnicę 3,6 km i mieści się w kadrze także 6 km dalej. Mniejsze „Oko” ze stylu stoi przy Klifie, 277 km stąd. Pętla kolejki nie ma szprych ani gondol i stoi osiem kilometrów dalej.
5. **Budynki są ze wspólnego stylu.** Bryły bez kart do gry, kostek, diamentu i wulkanu; znakiem kasyna jest „Wachlarz”. Motyw gry wolno pokazać w świetle: na podłodze i w hologramie.
6. **Jedna kolejka przez cały ośrodek.** „Golfsztrom” ma 81 km, zahacza o każdy landmark i z każdego miejsca przelotu widać inny jego kształt: szpilkę, łuk w obręczy Koła, pętlę, „Tęczę”, przejazd przez „Wachlarz”, podkowę.
7. **Jeden park, jedna sylwetka.** „Wielka Rafa” to pierścień czterech wysp wokół laguny, z której kolejka wylatuje w pętlę. Cztery inne kolejki różnią się budową i barwą.
8. **Podłogi są ekranami.** Wokół kasyn i landmarków leży 579 ha świecących posadzek z ruchomym obrazem, a nad nimi hologramy z własnych budowli.

## Co widzi gracz

| Czas | x okrętu | Co widać |
|---|---|---|
| 0–8 s | 0–4 km | po prawej woda, terminal „Manta” z liniowcami, „Szpilka” kolejki i spadek między „Mantą” a „Łodzikiem”; przed dziobem Koło, a w jego obręczy łuk „Grzbietu”; z tyłu Welon i planeta |
| 8–14 s | 4–7 km | Zapadlisko otwiera się przy samej burcie: na dnie Targ Zero i wrak, wyżej trzy piętra świateł, u góry szkło, Kurtyna i świetlna promenada; skład kolejki nurkuje pod Kołem |
| 14–26 s | 7–13 km | przelot obok otworu, potem bastion i „Wir” na podłodze-ruletce, za nim pętla w lagunie parku |
| 26–40 s | 13–20 km | plaża kanałowa z parasolami, „Meduza”, park „Wielka Rafa” z bliska, palma z „Naszyjnikiem” kolejki |
| 40–55 s | 20–27 km | „Tęcza” nad Mariną Zero, jachty po 437 m, kolejka przelatuje między liśćmi „Wachlarza” |
| 55–75 s | 27–37 km | opera, fala i wielka pochylona podkowa kolejki, Złoty Brzeg, góry; dalej wybrzeże miesza się z dawnym miastem |

Zniżenie w kanale, Alt i lot nad lagunę pokazują resztę: Drugie Dno, wnętrze palmy, atole.

## Układ współrzędnych

- **x**: metry po łuku od Korony zespołu 13, dodatnie w kierunku lotu. **g**: metry od krawędzi tarasu przy kanale w głąb, ku planecie. **h**: metry nad płaską częścią tarasu.
- Oś ringu: `y = −2160 − g`, `z = −419 + h`. Rozwinięcie tarasu `t = g` do 8800 m, dalej łuk (`przekrojMiasta21`).
- Budynek ze stylu: +Y to lico. Przy obrocie 0° patrzy na kanał, dodatni obrót idzie od kierunku lotu ku planecie.
- **Dwie planety.** Miasto stoi względem Korony, ale ujście Zapadliska musi trafić w siatkę przęseł. Całe miasto przesuwa się tak, żeby środek ujścia (x = 9900) wypadł w połowie przęsła 1009: nad Planetą 21 o −86 m, nad Ziemią o +480 m.

## Strefy

| Strefa | x [m] | g [m] | h [m] | Treść |
|---|---|---|---|---|
| Laguna zachodnia | −560…12 900 | −440…7100 | 14 | morze przy samym nabrzeżu, terminal, dwie budowle na wodzie, cztery atole, Reda Zachodnia |
| Zapadlisko | 6600…13 200 | −979…3230 | 26…−2175 | pół elipsy otwarte na kanał, trzy półki i dno, 22 km² |
| Korona zapory | wokół Zapadliska | pas 270 | 22 | promenada, „Cień”, most nad Kurtyną |
| Oś miasta | 8000…18 100 | −150…6650 | 20…1830 | prosta pod kątem 34°: Przystań Zero, Most Złudzeń, środek Koła, pień palmy, „Grot i Fok” |
| Palma | 12 240…19 400 | 2150…8640 | 14…662 | środek (16 020, 5258), średnica 6,2 km; 9 km² morza i 4,3 km² wysokich zatok między liśćmi |
| Przylądek „Wir” | 13 340…15 640 | 0…1090 | 22 | pałac gier i aquapark, każdy na własnej podłodze świetlnej; brzeg to nabrzeże, nie plaża |
| Park „Wielka Rafa” | 16 680…18 750 | 440…2520 | 24 | środek laguny (17 650, 1400), cztery wyspy na promieniu 740 m, 110 ha, lej w lagunie Ø 392 m |
| Dworzec „Muszla” | 3250…3930 | 1650…2010 | 27 | na wodzie za „Mantą”, start wielkiej kolejki |
| Plaża kanałowa | 15 500…20 300 | 0…460 | 14…26 | piasek do 270 m szerokości, bulwar, park |
| Marina Zero | 20 700…23 700 | 520…2500 | 14 | trzy pomosty, 36 stanowisk po 437 m |
| Półwysep „Wachlarza” | 24 000…25 700 | 0…1950 | 22 | kasyno, ogrody |
| Złoty Brzeg | 25 700…37 100 | 200…6000 | 14 | plaże, opera, dwa atole, Reda Wschodnia |
| Wzgórza | −900…37 700 | od brzegu do 11 300 | do ok. 1600 | dżungla, tarasowe hotele, dziesięć potoków |
| Ściana | −900…37 700 | łuk i dalej | 1000…8000 | dzisiejsze miasto z gry, sześć półek z rezydencjami |
| Welon | 18 780 | 10 400 | 7150…1400 | wodospad z rynny wysuniętej spod dachu, trafia w grzbiet wzgórz |

Bilans: 177 km² wody, 15 km² plaż, 178 km² zielonych wzgórz. Miasto wspina się i schodzi: 1500 m „Wachlarza”, 1830 m wierzchołka „Grotu i Foka”, 2175 m w dół.

## Przekrój i warstwy

| Warstwa | h [m] | Uwagi |
|---|---|---|
| Zatoki palmy | 94, 174 … 654 | osiem luster co 80 m przy pniu; między czubkami liści morze na h 14 |
| Tor kolejki | −1217…1245 | w Zapadlisku najniżej −611, tunel pod laguną do −1217, 899 m nad stropem tunelu toru |
| Laguna | 14 | 5–25 m wody na dzisiejszej płycie tarasu, bez ruszania konstrukcji ringu |
| Redy | dno −45 | dwie niecki po ok. 2,9 × 2,5 km w pasie technicznym pod płytą, dla kadłubów jachtów i liniowców |
| Bulwar, korona zapory | 22…26 | zero modeli ze stylu |
| Zapora ze szkła | −30…−500 | kąt 24–112° na elipsie; za szkłem widać toń, w grze to jedna powierzchnia z cieniowaniem, bez przezroczystości |
| Złoty Sierp | −560 | kamienice na łuku, ogrody, ciche salony |
| Środek | −1100 | czynszówki załogi, targi pod sieciami |
| Dół | −1640 | domy z kontenerów, „Stępka”, „Skrytki” |
| Dno | −2175 | czarna woda, Targ Zero, wrak; na poziomie dna kanału |
| Drugie Dno | −2175…−1695 | jaskinia portowa pod palmą, brama 1500 × 480 m |
| Tunel toru | z od −4300 do −2750 | bez zmian; pod Zapadliskiem zostaje tyle samo konstrukcji co pod kanałem |

**Dlaczego woda nie ucieka.** Każdy pokład ringu ma własną grawitację, a powietrze trzyma nad miastem to samo pole co dziś. Woda wraca z dna magistralą z pompami pod dach, do Welonu. Kaskady Klifu są końcem tego samego obiegu.

## Linia brzegowa

W kodzie: `morze(x, g)` daje metry od brzegu (dodatnie w wodzie, bez wysp i liści palmy), `lad(x, g)` pełną mapę z wyspami, liśćmi i parkiem, `piasek(x, g)` szerokość plaży. Punkty co 100 m zapisuje `python plan.py json`. Skrót:

| x | brzeg przy kanale g | brzeg w głębi g | | x | brzeg przy kanale g | brzeg w głębi g |
|---|---|---|---|---|---|---|
| 750 | −372 | 5460 | | 19 500 | 240 | 5988 |
| 2000 | −372 | 6936 | | 20 750 | 360 | 4164 |
| 3250 | −372 | 6396 | | 22 000 | 444 | 4620 |
| 4500 | −372 | 6780 | | 23 250 | 372 | 4992 |
| 5750 | −372 | 6672 | | 25 750 | 192 | 5256 |
| 7000 | zapora | 6432 | | 27 000 | 324 | 5664 |
| 8250 | zapora | 7140 | | 28 250 | 372 | 6024 |
| 9500 | zapora | 7512 | | 29 500 | 432 | 5088 |
| 10 750 | zapora | 7308 | | 30 750 | 396 | 4524 |
| 12 000 | zapora | 7092 | | 32 000 | 228 | 3996 |
| 15 750 | 456 | 8664 | | 33 250 | 288 | 4464 |
| 17 000 | 288 | 8412 | | 34 500 | 276 | 3936 |
| 18 250 | 288 | 7704 | | 35 750 | 444 | 3756 |

- Na odcinku x −560…6170 morze zajmuje także pas dzisiejszego pasażu i torowiska (g −440…0). Od kanału oddziela je grobla szeroka na 62 m, z palmami i promenadą. Ekspres jedzie w niej pod szklanym dachem. Dalej na wschód pasaż zostaje na swoim miejscu, a za nim jest plaża.
- Granica z dawnym miastem jest nieregularna. **Osiedla nie są cięte:** kod przesuwa ją na obwód najbliższego osiedla z planu, a budynek przecięty granicą znika w całości. Bryła robi dziś tylko to drugie.

## Palma

- **Osiem par osobnych liści.** Liść nr i wychodzi z pnia w u = −1960 … 840 i kończy się w promieniu 2,4–2,55 km pod kątem 135° … 22,5° od osi. Długości: 1,8 / 2,3 / 2,7 / 2,8 / 2,8 / 2,5 / 2,2 / 1,7 km, szerokość z plażą 194–324 m. Między czubkami jest 390–470 m głębokiej, ciemnej wody.
- **Liść i woda opadają razem.** Zatoka nr j leży między liściem j − 1 a j. Przy pniu jej lustro stoi j · 80 m nad laguną i schodzi progami do 78% długości liścia. Próg to łukowy wodospad od liścia do liścia w dwóch półkach, u dołu piana na wodzie. Progów jest 72, razem 42 km krawędzi.
- **Lico liścia, 88 m:** trzy kondygnacje cofnięte po 11 m, biały falujący okap jak na Klifie, pod nim szkło w cieniu, pod najwyższym okapem ciągła, mocna linia światła. To ona rysuje wachlarz z kanału.
- **Wierzch liścia:** środkiem turkusowy basen, po bokach wille „Liść” co 60 m w ogrodach. Ostatnie 24–45% to niska wyspa z plażą, a na samym czubku posesja szefa z pomostem na głębokiej wodzie.
- **Pień: Wodne Schody.** Do pierwszego liścia bulwar na wodzie z dwoma szpalerami wież „Fala”, dalej osiem wodospadów po 80 m na wprost gracza, od hotelu do laguny.
- **Szczyt:** wyspa 470 × 430 m, na niej „Grot i Fok”. Wodę doprowadza akwedukt ze wzgórz pod Welonem: smukłe porcelanowe łuki, na wierzchu lustro wody.
- **Falochron:** cztery wyspy na promieniu 2980 m, szerokie do 250 m, z hotelami „Wydma” i kępami wież. Dwie przerwy po 470 m to bramy dla jachtów, trzecia (1350 m) jest za szczytem.
- Między czubkami liści a falochronem, na promieniu 2720 m, biegnie „Naszyjnik” wielkiej kolejki. Ten pas ma zostać wolny.

## Zapadlisko

- Pół elipsy o środku (9900, −620), półosie 3300 × 3850 m. Mury na promieniach względnych 1,0 / 0,83 / 0,67 / 0,505.
- Każdy mur ma cztery rzędy modułów „Podszewka” (236,5 × 132 m). Górne dwa mury w ciepłym świetle, trzeci mieszany, dolny w pełnym neonie. Krawędź półki rysuje ciągła linia: złota, bursztynowa, różowa.
- **Ujście** ma 6,6 km. Przęsła 1008–1010 tracą żebra i nabrzeże w całości. Przęsła 1007 i 1011 dostają własny model: ściana kanału przechodzi w bastion, a otwór zaczyna się 462 m przed ich wewnętrzną granicą.
- **Kurtyna:** przelew 460 m szerokości pod kątem 37°, 580 m spadku na pierwszą półkę, potem węższa kaskada przez wszystkie piętra na dno. Nad nią most promenady.
- **Koło** stoi w poprzek osi, dolny łuk schodzi do h −1430. Pod nim w półkach jest rów szeroki na 380 m. Kolejka przechodzi w świetle dolnego łuku pod Mostem Złudzeń (h −592), a otwór nad mostem zostaje pusty.
- **Kurtynę** rozcina porcelanowy kołnierz Ø 132 m na h −331: tu tor wchodzi za wodę.
- **Wolny szyb dla okrętów.** W obrysie 3,0 × 2,0 km (x 8400–11 400, g −620…1380, h −1900…26) nie stoi nic nowego i nie ma stałego ruchu, ale wchodzą w niego dolny łuk Koła z siodłem (biegnie skosem od (10 300, 1400) do (11 270, −40)), kratownica mostu i półki od tyłu. Naprawdę puste od góry do h −1900 jest koło Ø 1,9 km o środku (9920, −100), otwarte na kanał: szerokość 2,4 km na pierwszych 600 m w głąb i 1,9 km na pierwszym kilometrze. Atlas (1698 × 594 × 376 m) wchodzi z kanału i zawraca nad wodą w tym kole, z zapasem po ok. 100 m. Barki trzymają się niżej niż −1900.

## Wielka kolejka „Golfsztrom”

Jedna zamknięta linia, 81,4 km. Trasa, rama, prędkość i podpory: `kolejka.py`, fizyka toru: `tor_kolejki.py`.

| Nr | Scena | Miejsce | Co się dzieje |
|---|---|---|---|
| 1 | Dworzec „Muszla” | (3590, 1830) | cztery perony na wodzie, promenada do „Manty”, jedyna stacja |
| 2 | „Szpilka” | szczyt (2340, 930, 1202) | wspinaczka z silnikiem, spadek między „Mantą” a „Łodzikiem” |
| 3 | „Grzbiet” | szczyt (6420, 1100, 1245) | wyrzut z wody i 15 s nieważkości nad zaporą; z x 1,5–3 km łuk mieści się w obręczy Koła |
| 4 | Pod Kołem | (9910, 1964, −592) | 203 m/s przez dolny łuk obręczy, prosto w Kurtynę |
| 5 | Za wodą | do (15 300, 2035, −1217) | tunel pod laguną i sala „Zaułek Pod Falą”, 230 m/s |
| 6 | Z morza w pętlę | lej (17 650, 1400) | wylot z leja w lagunie parku, pętla do 1009 m, ustawiona w poprzek spojrzenia z kanału |
| 7 | „Tęcza” | szczyt (21 950, 640, 808) | wyrzutnia wzdłuż plaży, łuk nad Mariną Zero |
| 8 | Przez „Wachlarz” | (25 175, 885, 1126) | między liśćmi kasyna, 14 m od skrajni do najbliższej ściany |
| 9 | Złoty Brzeg | podkowa (33 900, 2450, 1008) | fala przy plażach i pochylona podkowa o promieniu 1,5 km |
| 10 | Garby pod wzgórzami | g 4400–5000 | pięć wzniesień 330–470 m, bez prostych |
| 11 | Nad „Grotem i Fokiem” | szczyt (19 480, 7620, 1157) | druga wspinaczka po dżungli, nawrót nad hotelem |
| 12 | „Naszyjnik” | promień 2720 m od środka palmy | fale między czubkami liści a falochronem |
| 13 | Skok nad pniem, laguna | (13 250, 3380, 561) | trzy garby i lądowanie na wodzie z pióropuszem |

- **Jazda:** 13 min 11 s i 90 s postoju, średnio 103 m/s, najszybciej 230 m/s. W całym składzie od −1,2 do +4,0 g w pionie i do 1,0 g w bok (granice −1,2 / +5 / 1,5). Nieważkość razem 58 s. 86% drogi bez napędu.
- **Napęd magnetyczny** świeci na kantach belki turkusem: wspinaczki, trzy wyrzutnie nad wodą (178, 167 i 162 m/s) i początek tunelu.
- **Belka** 30 m: skrzynia z dwiema złotymi szynami na żebrach, ciepła linia na kantach, turkusowa na stępce, mosiężne łączenia co 120 m. Wielkie łuki nie mają podpór: stępka schodzi w nich głębiej (do 48 m) i robi z belki gładki sierp. Łuk ma kształt lotu swobodnego, więc jest ściskany, nie zginany.
- **Dworzec:** cztery tory obsługują składy po kolei według przyjazdów (`kolejka.peron(t, nr)`): następny skład wjeżdża na ten sam tor po 136 s, a postój trwa 90 s.
- **Składy:** 26 co 34 s, po 10 krótkich wagonów z przegubami, 265 × 27 m, 1280 miejsc, koral i ciemne szkło. Dziób jest otwarty jak u łodzi: burty wysoko, pokład nisko, więc z foteli widać tor. Na każdej szynie koła u góry, z boku i od spodu. Za składem gaśnie na 1,9 km ślad światła: po nim widać ruch z kanału.
- **Podpory:** 105 stóp w 89 miejscach, na zwykłym torze co 460–860 m. Jeden maszt wygięty jak żebro liścia, przy torze wyższym niż 330 m para ramion, w Zapadlisku cztery wsporniki ze ścian. Pętlę trzymają z zewnątrz dwa „palce”, przez jej środek nic nie idzie.
- **Skrajnia toru i składu:** 42 × 54 m w ramie toru, na łukach głębiej o sierp. Nikt nie stawia w niej niczego.

## Park „Wielka Rafa”

Cztery wyspy w pierścieniu (promień 740 m) wokół własnej laguny. Wejście mostem z bulwaru plaży. Szczegóły: `park.py`.

| Atrakcja | Miejsce | Wymiary i ruch | Barwa |
|---|---|---|---|
| Pętla „Golfsztromu” | środek laguny | 1009 m nad wodą, tor wylatuje z leja | porcelana i złoto |
| Kolejka „Sztorm” | na palach za wyspami, łuk −30°…88° | 332 m, 4,3 km, 73 m/s, do 4,2 g; gęsta kratownica jak ości | jasne drewno, koralowe szyny |
| Kolejka „Latająca Ryba” | nad laguną | podwieszana, 271 m, 3,1 km, 64 m/s; przelatuje przez środek pętli | fiolet |
| Kolejka „Harpun” | wyspa zachodnia | katapulta 114 m/s w 6 s, łuk 340 m, pionowa iglica 660 m | błękit |
| Kolejka „Bystrze” | wyspa południowa | rynna z wodą 2,6 km po trzech zwojach muszli, zjazd z 92 m do laguny | turkus |
| Wieża „Liliowiec” | (18 377, 1489) | 900 m, swobodny spadek 562 m w 10,7 s | korona z płatków |
| Karuzela „Ukwiał” | (17 360, 717) | Ø 388 m w biegu, 72 muszle na łańcuchach | biel i koral |
| „Kołyska” | (16 920, 1349) | łupina 220 m na wahadle 232 m, 360 osób | biel i koral |
| „Sznur Pereł” | (17 976, 454) | siedem szklanych kul na wygiętym maszcie 760 m | ciepłe światło |
| Brama Fal | (17 650, 560) | dwie muszle 250 i 190 m, wnętrza są ekranami | porcelana |
| „Perły”, 26 pawilonów, aleja | na wyspach | talerze dla dzieci, bary, sklepy; aleja jest podłogą świetlną | – |

## Modele

Budżet to trójkąty poziomu 0. Każdy model dostaje też poziom 1 (ok. 10%) i 2 (ok. 1%), o tej samej sylwetce i barwie. Poziom 0 jest potrzebny do ok. 2,5 km od oka.

### Jedyne, ze wspólnego stylu

| Id | Budowla | x, g | Obrót | Rola w układzie |
|---|---|---|---|---|
| `manta` | Terminal „Manta” | 3350, 160 | 0° | promy i liniowce, własna wyspa 1600 × 500 m |
| `lodzik` | Kasyno „Łodzik” | 4700, 1500 | 12° | w wodzie, paszcza ku nadlatującemu |
| `perla` | Hotel „Perła” | 6100, 3350 | −52° | wyspa 780 × 660 m |
| `cien` | Wieża „Cień” | 10 502, 3363 | 150° | korona zapory, korzeń w zaporze |
| `stepka` | Klub „Stępka” | 7900, 1250 | 20° | dolna półka, h −1626 |
| `wir` | Pałac gier „Wir” | 13 930, 520 | 180° | przylądek za bastionem, pośrodku podłogi-ruletki |
| `meduza` | Aquapark „Meduza” | 15 180, 700 | 180° | koniec przylądka |
| `zagiel` | Hotel „Grot i Fok” | 18 076, 6645 | −62° | najwyższy basen, h 662; zwieńczenie osi |
| `bukszpryt` | Klub „Bukszpryt” | 19 980, 330 | 180° | wejście do Mariny Zero |
| `wachlarz` | Kasyno „Wachlarz” | 25 050, 1080 | −58° | widać go na wprost od wyjazdu z rampy |
| `grzywacz` | Opera „Grzywacz” | 27 700, 300 | −8° | fala załamuje się ku nadlatującemu |
| `oko` | Koło „Oko” | odcinek 0, przy Klifie | – | **nie w centrum**: drugie koło osłabiłoby Koło Fortuny |

Wymiary i budżet 60 tys. bez zmian (tabele w stylu). „Kaskada” z jedynej staje się powtarzalna: 11 sztuk na stokach w nierównych kępach, skala 0,55–1,05. Potrzebuje przez to dobrego poziomu 1.

### Jedyne, własne układu

| Id | Budowla | Wymiary | Sylwetka | Budżet |
|---|---|---|---|---|
| `kolo` | Koło Fortuny | Ø 3,6 km, obręcz 215 × 260 m, środek na h 480; szczyt 2392, dół −1435 | pierścień bez piasty i szprych; góra porcelana i złoto, dolny łuk rdza | 90 tys. |
| `siodlo` | Siodła Koła, cztery | 190 × 400 m, do 430 m | pięć stopni z ogrodami | 12 tys. |
| `most` | Most Złudzeń | 4,4 km × 170 m, ściany ekranów 95 m | szklany pasaż na soczewkowej kratownicy głębokiej na 300 m | 60 tys. |
| `przystan` | Przystań Zero | tarcza Ø 840 m, trzon 2,2 km z dna, szczyt h 330 | kielich pod żebrową kopułą, dziesięć stanowisk | 60 tys. |
| `zapora` | Zapora ze szkła | 5,3 km łuku, 470 m wysokości, moduł 430 m | turkusowa ściana, podpora jak palma z wachlarzem dziewięciu żeber | 8 tys. na moduł |
| `kurtyna` | Kurtyna i jej most | 460 m, spadki 580 / 540 / 540 / 535 m | biały wodospad, na dole mgła | 15 tys. |
| `brama_dna` | Brama Drugiego Dna | łuk 1500 × 480 m, wnętrze 2,6 km | nisko sklepiona paszcza z różową krawędzią | 40 tys. |
| `bastion_zach`, `bastion_wsch` | Przęsła-bastiony 1007 i 1011 | 1892 m, 2,3 km w pionie, wieże do 720 m | ściana kanału przechodząca w miasto; Wieża Celna chłodna, Latarnia skręcona | 90 tys. |
| `wrak` | Wrak „Fortuna” | 1,7 km | frachtowiec na burcie, na grzbiecie domy | 40 tys. |
| `rynna` | Rynna Welonu | 700 m × 3 km, na h 7100 | akwedukt wysunięty spod dachu miasta na czterech zastrzałach; nie powstała | 10 tys. |
| `welon_*` | Źródło Welonu, tylko nad dużą Ziemią (28 grudnia) | 2,9 × 2,3 km, do h 6075, warga misy na h 5050 | dwa ramiona wyrastające z pomp-muszli, między nimi misa i woda | 60 tys. razem |
| `akwedukt` | Akwedukt na szczyt palmy | ok. 1,5 km na h 668, łuki po 250 m | smukła arkada z lustrem wody | 12 tys. |
| `dworzec` | Dworzec „Muszla” | 600 × 290 × 150 m, promenada 1,1 km | dziewięć płatków dachu nad czterema torami | 40 tys. |
| `lej` | Lej w lagunie i wlot tunelu | Ø 392 m, 190 m w dół; kołnierz Ø 132 m w Kurtynie | morze spływa po ścianach, ze środka wylatuje tor | 12 tys. |
| `zaulek` | „Zaułek Pod Falą” | sala 430 × 220 m, 1,1 km długości, h −1290…−1070 | półki z kontenerów po obu stronach toru, czarna woda | 40 tys. |
| `sztorm`, `ryba`, `harpun`, `bystrze` | Cztery kolejki parku | jak w tabeli parku | kratownica, podwieszana, iglica, muszla z rynną | 60 / 30 / 20 / 40 tys. |
| `liliowiec`, `ukwial`, `kolyska`, `sznur`, `brama_fal` | Wielkie atrakcje parku | jak w tabeli parku | korona, ukwiał, łupina, perły, dwie muszle | 40 / 20 / 15 / 15 / 40 tys. |

### Powtarzalne

| Id | Wymiary | Odmiany | Sztuk | Budżet |
|---|---|---|---|---|
| `lisc` willa | 54 × 46 × 17 | 3 × lustro | 986 na palmie | 3 tys. |
| `fala` apartamentowiec | 110 × 90 × 290–640 | 4 | ok. 80 | 12 tys. |
| `wydma` **nowy** hotel tarasowy | 260 × 80 × 114, siedem falujących tarasów, najwyższy z boku, basen i pawilon na górze | 3 | ok. 220 | 12 tys. |
| `kaskada` | 840 × 370 × 460 × skala | 1 | 11 | 60 tys. |
| `krople` domki | 290 × 120 × 12 | 2 | ok. 55 modułów | 5 tys. |
| `posesja` **nowa**, szef na końcu liścia | 184 × 128 × 67: trzy dachy-liście, basen, wieża z jednego płatka, lądowisko, szyb w dół | 3 | 16 | 12 tys. |
| `lico_liscia` moduł | 120 m po łuku, 88 m wysokości, trzy kondygnacje | 3 oraz czoło tarasu | ok. 300 | 4 tys. |
| `prog_palmy` moduł | łuk 60–400 m od liścia do liścia, spadek 80 m w dwóch półkach | 3 | 72 | 3 tys. |
| `schody` stopień Wodnych Schodów | 210 m szerokości, 80 m wysokości | 1 | 8 | 6 tys. |
| `falochron` moduł | 120 m po łuku, do 250 m szerokości | 2 oraz zaokrąglony koniec | ok. 85 | 3 tys. |
| `belka` kolejki | odcinek 120 m w ramie toru, sierp 0–48 m | zwykła, napęd | ok. 640 | 0,6 tys. |
| `maszt` kolejki | 30–1100 m, wygięty; stopa Ø 30–110 m | maszt, para, wspornik, palec | 105 | 1,5 tys. |
| `wagon` kolejki | 22 × 27 × 20 | dziób, środek, koniec | 260 | 2 tys. |
| `pasazer`, `fotel` | siedzący 1,4 m; fotel-muszla | 14 sylwetek + 1 | do 128 na wagon, tylko do 300 m od oka | 1,5 i 0,6 tys. |
| `przechodzien` | 1,75 m | 12 w ubraniu, 12 w stroju kąpielowym | promenady, plaże, aleja parku, do 1,2 km od oka | 0,6 tys. |
| `pawilon` parku | Ø 48 × 18 | 1 | 26 | 1,5 tys. |
| `podszewka` ściana Zapadliska | 236,5 × 130 × 132 | 4 | ok. 450 | 12 tys. |
| `pierzeja_sierp`, `pierzeja_srodek` **nowe** | łuk 100–260 m, 60–180 m wysokości | 3 + 3 | ok. 60 | 8 tys. |
| `skupisko` **nowe**, domy z kontenerów | 110 × 60 × 90 | 4 | ok. 60 | 8 tys. |
| `siec`, `skrytka` | jak w stylu | 3 + 3 | 20 i 4 | 12 tys. |
| `gondola`, `gondola_towar` | 180 × 135 × 140 | 1 + 1 | 32 | 6 tys. |
| `polka` rezydencje na ścianie, rodzina hub Klifu | Ø 1,1–1,5 km | 2 | 6 | 30 tys. |
| `pomost_mariny`, `palec_mariny` | 1840 m; 290 m | 1 + 3 | 3 i 36 | 12 tys. |
| `grobla` przęsło | 1892 × 62 m | 2 | 4 | 12 tys. |
| `plaza`, `bulwar` | 60 × 36 m; 60 × 20 m | 3 + 2 | tylko do 1,2 km od oka | 1,4 tys. |

„Nowe” to modele, których nie ma w stylu: biorą z niego materiały, warstwy i światło.

## Ekrany, podłogi i hologramy

Zasady modułu propagandy bez zmian (`KONTRAKT-tor-ringu-planety21.md`, „Powierzchnie na ekrany”). Treść: reklama miasta i atrakcji, nie wojsko, bez filmów. Zasady światła: `STYL-miasto-rozrywki.md` § 7–8.

### Ekrany w budowlach

| Powierzchnia | Wymiary | Uwagi |
|---|---|---|
| Koło, oba boki obręczy | 2 × 11,3 km × 116 m | jeden ciąg po łuku; poniżej h −50 zgaszony, z pojedynczymi żywymi polami |
| Most Złudzeń, obie ściany | 2 × 4,4 km × 95 m | od środka reklama morza, od zewnątrz program miasta |
| „Wachlarz”, „Grzywacz”, „Wir”, „Manta” | jak w stylu | ekran w bryle budynku |
| Korona zapory, pas nad szkłem | 5,3 km × 30 m | hasła, czytane z kanału |
| Brama Fal | dwa wnętrza muszli, do 250 m | reklamy atrakcji parku |
| Belka Klifu | dzisiejsza | nowe hasło |

### Podłogi świetlne

Każda jest jednym ekranem: obraz płynie przez wszystkie pola, a pola 24–60 m w mosiężnych listwach dają rytm parkietu widoczny z kanału. Wzór to jedna funkcja miejsca i czasu (`swiatla.barwy`), do policzenia w jednym materiale.

| Id | Gdzie | Powierzchnia | Obraz |
|---|---|---|---|
| `kolo` | promenada na koronie zapory wokół Zapadliska, 10 km × 175 m | 165 ha | karminowe i złote romby biegną po łuku, po brzegach goniące się żarówki |
| `lodzik` | pod lustrem laguny, 3 m w głąb | 94 ha | spirala komór muszli |
| `wachlarz` | półwysep kasyna | 88 ha | złoto-koralowe łuski art déco |
| `wir` | cały przylądek wokół pałacu gier, aż do podłogi „Meduzy” | 71 ha | ruletka z 36 kieszeniami, dalej trzy fioletowe wstęgi |
| `meduza` | wokół aquaparku | 46 ha | kręgi na wodzie i dwanaście ramion |
| `manta` | pas odlotów za terminalem | 38 ha | szewrony płyną do bram |
| `park` | aleja parku i plac wieży | 18 ha | wstęgi karuzeli; za wielką kolejką biegnie kometa |
| `przystan` | tarcza Przystani Zero | 18 ha | dziesięć płatków, płatek zapala się przed promem |
| `perla`, `zagiel` | wokół hoteli | 17 i 9 ha | sam oddech ciepłej bieli |
| `grzywacz` | przed operą | 14 ha | rzędy zachodzących fal |

Razem 579 ha i ok. 4100 pól. Drzewa, plaża i ulice ustępują podłodze; zostają fontanny, podjazdy i rzędy palm na brzegu.

### Hologramy

Wypełnione, półprzezroczyste bryły światła z własnej budowli i osobny napis z liter 70–105 m zwrócony do nadlatującego gracza. Od tyłu napisu nie widać. Materiał zasłania część tła (płaty 70%, litery 94%) i dopiero na to kładzie światło: samo dodawanie na jasnej lagunie daje białą mgłę. Każdy napis ma w którymś miejscu przelotu litery wysokie na 25–51 px i mieści się wtedy cały w kadrze (sprawdza to `kontrola_ukladu.py`).

| Id | Nad czym | h [m] | Treść |
|---|---|---|---|
| `rejs` | „Manta” | 640–1150 | liniowiec ze światła 600 m, burtą do gracza, z oknami i koralowymi kominami, kołysze się na falach; „PALMA NOVA · ODLOTY · BRAMA 3” |
| `golfsztrom` | „Szpilka” kolejki | 1200–1430 | wstęga prądu; „GOLFSZTROM · 81 KM · TRZYMAJ KAPELUSZ” |
| `fortuna` | oś Koła | 80–1370 | tarcza loterii Ø 1240 m; „KOŁO FORTUNY” |
| `zeton` | „Wir” | 1040–1640 | obracający się żeton Ø 440 m; „WIR · KRĘCI SIĘ DO RANA” |
| `meduza` | „Meduza” | 350–1020 | pulsująca meduza; „MEDUZA · ZMOKNIJ Z KLASĄ” |
| `ryba` | park | 360–1680 | latająca ryba 460 m skacze nad pętlą; „WIELKA RAFA · PARK ROZRYWKI” |
| `rozdanie` | „Wachlarz” | 1540–2080 | pięć chłodnych, błękitnych kart; „WACHLARZ · DZIŚ GRASZ TY” |
| `dno` | Targ Zero | poniżej −1918 | magentowe strzałki w dół; z kanału widać łunę |

Tarcza `fortuna` nie jest przeszkodą: poniżej 1500 m od okrętu rozsuwa się i gaśnie, przy 400 m zostaje słaba obręcz.

## Światło

- **Dzień:** porcelana, piasek i turkus. Niebo jest czarne, więc odbicie dałoby czarną wodę. Laguna potrzebuje jasnej toni i odbicia ograniczonego do ok. 40%. Podłogi są ekranami także w słońcu.
- **Noc:** plaże i bulwary stoją w ciepłych kręgach lamp co 44 m, ogrody w rzadszych, a wzgórza są czarne. Płycizny i zatoki palmy świecą od dna, wodospady palmy świecą własnym światłem, więc wachlarz widać z całego kanału. Zapora świeci w dół na półki. Obręcz Koła ma ciągłą ciepłą linię, a kolejkę rysują linie belki i masztów.
- **Jeden zegar:** podłogi biją w takt 2 s i nic nie miga częściej. Widowisko gra naraz jedna scena; sztafeta idzie wzdłuż kanału z prędkością okrętu.
- Barwa mówi, gdzie jesteś: złoto i ciepła biel to miasto na wierzchu, turkus to woda, ruch i napęd, koral to kolejka w ruchu, magenta i bursztyn to półświatek. Magenty nie ma powyżej półki −1100.
- Zapadlisko potrzebuje prawdziwych świateł: szkło, po sześć opraw na półkę, trzy nad Targiem Zero i dwie nad wrakiem.

## Zieleń

Gatunki i sposób sadzenia z `scripts/blender/tor21/koncepcje/trasa/zielen.py`, obrazki drzew z `assets/terra-nova/tor21-drzewa/`.

| Miejsce | Gatunki (wagi) | Gęstość |
|---|---|---|
| Promenady, grobla, brzegi podłóg świetlnych, pień, liście | `palma` 5, `daktylowiec` 3, `krzew` 1 | szpalery co 12–15 m |
| Parki przy plażach i kępy przy hotelach | `palma` 4, `daktylowiec` 3, `pinia` 1, `kwitnace` 0,5, `krzew` 1 | 40–80 na hektar |
| Falochron i brzeg zatoki palmy | `palma` 4, `daktylowiec` 2, `pinia` 1,3, `kwitnace` 0,5, `krzew` 1 | 60 na hektar, kępami |
| Wyspy parku | `palma` 4, `daktylowiec` 2,5, `kwitnace` 1,8, `krzew` 2, `pinia` 1,2 | między alejami, gęsto |
| Tarasy i okapy | `zwis`, `krzew`, `bananowiec` | na ok. jednej trzeciej krawędzi |
| Dżungla na wzgórzach | `palma` 3, `bananowiec` 1, `paproc` 1, `platan` 2, `dab` 1, `pinia` 1 | zwarty las do 58° nachylenia; stromiej jasna skała |
| Złoty Sierp | `palma` 3, `daktylowiec` 2, `pinia` 1, `kwitnace` 0,7 | połowa powierzchni półki |
| Niżej niż −1100 | nic nie rośnie | |

W bryle stoi ok. 180 tys. drzew i ok. 95 tys. kęp lasu na 178 km².

## Ruch

| Kto | Trasa | Wysokość h | Liczba naraz |
|---|---|---|---|
| Liniowce 634 m | brama G przy przęśle 1020 (x ≈ 30,6 km) → kanał → „Manta”, odlot tą samą drogą | 330–470 w locie, 60 przy pirsie | 5: dwa przy terminalu, trzy w locie |
| Jachty 437 m | kanał → Marina Zero (wlot nad wodą przy x 21,5 km, wschodni kraniec „Bukszprytu”); marina → Reda Wschodnia; marina → przerwa falochronu → posesje na liściach | 200–330 | 36 stanowisk zajętych w ok. 80%, 10 w ruchu |
| Promy | Manta – Przystań Zero, Manta – „Perła” (nad wyrzutnią kolejki, h 262), „Perła” – pień, Przystań Zero – „Grot i Fok”, Przystań Zero – Marina Zero | 120–900 | ok. 60, sznurami |
| Składy „Golfsztromu” | cała trasa, `kolejka.polozenie(t, nr)` | −1217…1245 | 26, w każdym kadrze przelotu jadą co najmniej dwa |
| Kolejki i atrakcje parku | `park.py`: funkcje czasu | do 900 | 7 składów, katapulta, 14 łodzi, wieża, karuzela, kołyska |
| Gondole Koła | pełny obrót w 40 minut, 4 m/s | −1145…2135 | 32 |
| Łodzie i żaglówki | laguna, atole, zatoki palmy, laguna parku poza lejem | na wodzie | ok. 1000, tylko obraz; do 6 km od oka |
| Barki i frachtowce | dno, brama Drugiego Dna | −2175 | 9 frachtowców, ok. 60 barek |

- Korytarze promów, jachtów i liniowców są liniami w `uklad.trasy()`: punkty, pół szerokości i pół wysokości. Ruch w grze i kontrola prześwitów biorą je stamtąd. Zaczynają się i kończą przy miejscu postoju (płatek tarczy, pomost), nie w środku budynku, i na całej długości są wolne od brył. Prom Przystań Zero – Grot i Fok przecina dolną część tarczy `fortuna`: to samo światło, promy go nie rozsuwają.
- Pas gracza w kanale zostaje wolny: ruch miasta trzyma |y| ≥ 1100 i schodzi nad taras dopiero przy celu.
- Promy i jachty nie mieszają się: promy są na zachód od Zapadliska, jachty na wschód.

## Lądowanie i woda w grze

- Jedna funkcja poziomu wody `(x, g) → h` albo nic, wspólna dla obrazu, plusku i zderzeń. Luster jest dziewięć, wszystkie poziome; do tego baseny na liściach. W leju parku wody nie ma.
- **Jacht i prom** siadają na wodzie, stępka do 8 m pod lustrem: Reda Zachodnia (1500, 2700; półosie 1450 × 1250 m) i Reda Wschodnia (28 400, 3400; 1500 × 1400 m). Redy są wolne od zabudowy i stałego ruchu.
- **Atlas** nie siada. Zawisa najniżej 60 m nad lustrem, bo pod płytką wodą jest pokład ringu.
- W marinie statek staje na wodzie przy pomoście. Na Przystani Zero prom siada na płatku tarczy (h 38).

## Miejsca misji

| Miejsce | x, g, h | Czym | Co się dzieje |
|---|---|---|---|
| „Manta” | 3350, 160, 22 | prom, jacht | początek przewozu pasażerów, eskorta liniowca, spóźniony gość |
| Przystań Zero | 8002, −150, 38 | prom | przesiadka na Most Złudzeń, wymiana walizki |
| Marina Zero | 21 300–23 200, 1560, 14 | jacht | odbiór ważnej osoby, ucieczka między pomostami |
| Posesja na liściu | końce liści | jacht | spotkanie z szefem, porwanie, ostrzał z wieży |
| „Grot i Fok” | 18 076, 6645, 662 | jacht | przyjęcie na szczycie, zamach |
| Przez Koło | 10 300, 1400 | prom, jacht, okręt | wolny otwór ok. 1,8 km wysokości nad mostem |
| „Cień” | 10 502, 3363, 510 | jacht | lądowisko bossa, wejście do zapory |
| Kurtyna | 12 535, 1697 | jacht | skrytka za ścianą wody, obok wlotu kolejki |
| „Golfsztrom” | dworzec 3590, 1830, 27 | prom, jacht | walizka na pokładzie: skład trzeba dogonić przed Kurtyną albo przejąć ją przy leju |
| „Zaułek Pod Falą” | 15 300, 2035, −1217 | kolejką | wysiadka, której nie ma w rozkładzie: melina w tunelu |
| „Wielka Rafa” | 17 650, 1400, 24 | jacht | zguba w tłumie, spotkanie na „Liliowcu”, awaria „Latającej Ryby” |
| Tarcza Fortuny | 10 300, 1400, 640 | okręt | wygrany numer na hologramie jest hasłem kartelu |
| Targ Zero, wrak | 10 160, −620, −2151 | prom, okręt | skup kontrabandy, informator, pościg między pirsami |
| Drugie Dno | brama 11 000, 1050 | okręt, jacht | nalot na basen kartelu, zasadzka |
| Gondola towarowa | dolny łuk Koła | prom | przechwycenie ładunku, zanim wjedzie do kasyna |
| Stary pas toru | tunel, y ≈ −1550 | jacht na platformie | 263 km w ciemności spod Klifu do Drugiego Dna |

Pierwsza misja może przejść całe miasto: pasażer z liniowca przy „Mancie” jedzie na posesję na liściu, a w ładowni jest coś, co musi trafić na dno.

## Od Klifu do centrum: 277 km

Gracz przejeżdża ten odcinek tunelem. Widać go z orbity, w locie nad miastem i w kanale przy powrocie. 37 odcinków po 7372 m (jedna piąta okresu planu, więc styki trafiają w ulice) i jeden krótszy. Schematy: `uklad.odcinek`, kolejność na planie.

| Strefa | Odcinki | Taras | Ciąg | Charakter |
|---|---|---|---|---|
| Zatoka Klifu | 0–3 | ściana opada | M Z P G | mola, koło „Oko”, źródło kaskad Klifu |
| Morze Zachodnie | 4–11 | płaski | B N B K B B N B | morze do zewnętrznej krawędzi, za nią planeta |
| Zielona Fala | 12–22 | pełna ściana, Korona 12 | R G F Z G F P G F R G | góry, fiordy i las, wody najmniej; tu wchodzi krajobraz „Dolina” |
| Morze Wschodnie | 23–30 | płaski | B K B N B B P B | archipelagi, prywatne wyspy karteli |
| Podejście | 31–36 | ściana wstaje | Z K P M R P | miasto gęstnieje |

- Rodzaje: P plaża, Z zatoka, M molo, K kanały, N namorzyny, G zielony przylądek, F fiord, B bezkres, R port rybacki. Każdy także w odbiciu. Dwa takie same obok siebie stoją tylko w Bezkresie, zawsze w odbiciu.
- Znaki szczególne: „Oko” (0), Atol (7), Fiord Siedmiu Źródeł (14), Stare Kasyno (17), Naszyjnik z rezydencją szefa kartelu (26), tor regat wyznaczony bojami ze światłem (29), Ogród Koralowy (34).
- Odcinki stoją z modeli powtarzalnych centrum. Nie powtarza się Zapadlisko, Koło Fortuny ani palma.

## Zmiany w Klifie

Forma zostaje: huby, sale, kaskady, portale i skrajnie toru bez zmian. Numery z tabel `HUBY` i `KASKADY` w `czolo_klif_*.py`.

1. **Kasyna.** Sala „forum” na hubie (y −15 700, z 3750) staje się wielką salą gier: koralowe wnętrze, okrągła arena na placu. Akcent koralowy dostają też „aleje” (−17 900, 6050) i (−14 300, 7100). Wszystkie trzy widać z toru nad portalem.
2. **Plac powitalny.** Forum (−5000, −1430) tuż obok portalu: recepcja, palmy, basen na całą krawędź huby.
3. **Marina.** Cztery sale „przystań” po stronie kosmosu przyjmują jachty 437 × 175 × 112 m: usta co najmniej 900 × 420 m, po dwa stanowiska.
4. **Woda.** Laguna odcinka 0 kończy się na krawędzi Klifu i przelewa się przez nią. Kaskady (−3450) i (−3080) łączą się w jeden wodospad szeroki na 600 m: z −414 na taflę huby −1430, dalej do −4330. Pozostałe kaskady biorą wodę z tego samego brzegu.
5. **Światła.** Więcej ciepłych linii na brzegach hub, turkus w niecce każdej kaskady. Magenta tylko pod hubami z niżej niż −4300.
6. **Półświatek.** Pod hubą (3750, −5900) tajny dok ze „Skrytki” i dwa moduły „Podszewki”: wejście do starego pasa toru.
7. **Hasło na belce:** „WITAJ W PALMA NOVA”.

## Budżet na kadr

Najgęstszy widok to kanał przy x 6–9 km. Limity dla nowych rzeczy miasta razem, bez kanału, doków i planety:

| Grupa | Trójkąty | Rysunki |
|---|---|---|
| Woda, plaże, grunt, półki Zapadliska | 0,5 mln | 6 |
| Zapadlisko: ściany, półki, port | 0,8 mln | 20 |
| Palma: liście, progi, wille, falochron | 0,6 mln | 14 |
| Koło, most, Przystań, zapora | 0,3 mln | 10 |
| Budowle jedyne | 0,3 mln (poziom 0 najwyżej dwie naraz) | 16 |
| Hotele i domki | 0,3 mln | 12 |
| Wielka kolejka: belka, maszty, składy | 0,3 mln | 5 |
| Park | 0,3 mln (z 6 km poziom 1: 40 tys.) | 14 |
| Podłogi świetlne | 0,05 mln | 2 |
| Hologramy | 0,1 mln, najwyżej pięć w kadrze | 4 |
| Zieleń (obrazki i daleki las) | 0,4 mln | 6 |
| Statki, łodzie, gondole | 0,4 mln | 12 |
| **Razem** | **4,35 mln** | **121** |

- Belka to jeden odcinek 120 m w partii, wygięty w shaderze wzdłuż osi z `kolejka.json` (tekstura punktów i ram co 40 m); ślad za składem liczy materiał z położeń składów. Podłoga to siatka brzegu i jeden materiał z funkcją obrazu, bez siatki komórek z bryły.
- Znika to, co miasto zastępuje: domy, ulice, auta, latarnie i piesi na ok. 38 km pasa oraz żebra trzech przęseł. Porównuj czas klatki przed i po w tym samym kadrze.
- Bryła w Blenderze nie ma poziomów uproszczonych, więc jej liczby trójkątów nie są wzorem dla gry.
- Kody powierzchni jak w `CZYTAJ.md`; 0,28 i 0,70 zajęte. Jeden wspólny materiał, osobne tylko woda, toń za szkłem, wodospady i szkło.
- W grze wszystko idzie przez rozgrzewkę i partie z buforem miejsc (`partia21`). Zero pipeline'ów kompilowanych w klatce.

## Podział pracy

Każda część ma własny katalog i nie edytuje cudzych. Wspólny jest tylko `uklad.py`; zmienia go sesja prowadząca. Ścieżki w `src/` to propozycja do potwierdzenia przy wejściu w kod.

| Nr | Część | Pliki właściciela | Zależy od |
|---|---|---|---|
| 1 | Układ w grze | `src/game/miastoB/*` (czyste moduły): poziom wody, maska usuniętej zabudowy z osiedlami w całości, miejsca; test zgodności z `uklad.json` | – |
| 2 | Morze i grunt | `src/3d/miastoB/laguna*.js`: woda, plaże, wzgórza, wodospady | 1 |
| 3 | Wycięcia w ringu | małe wstawki w `src/game/ringStocznia/*`, `src/3d/ringStocznia/*`: pasaż, przęsła 1008–1010, ekspres; po uzgodnieniu z sesją światła ringu | 1 |
| 4 | Palma | `scripts/blender/tor21/miasto-b/palma/` | – |
| 5 | Zapadlisko | `…/miasto-b/zapadlisko/` (zapora, półki, port, brama, bastiony) | „Podszewka” |
| 6 | Koło, most, Przystań Zero | `…/miasto-b/kolo/` | – |
| 7 | Budynki ze stylu | `koncepcje/rozrywka-budynki/*`, cztery zespoły jak dotąd; dochodzi „Wydma” (hotele) i „posesja” (półświatek) | – |
| 8 | Klif | `koncepcje/trasa/czolo_klif*.py` | 7 |
| 9 | Zieleń | `zielen.py` (mieszanki `bulwar`, `dzungla`, `skarpa`), sadzenie w grze | 1 |
| 10 | Ruch | `src/gra/miastoB/ruch*.js`: liniowce, jachty, promy, gondole, łodzie; trasy z `uklad.json` | 1, 6 |
| 11 | Wybrzeże | odcinki 0–36 z modeli powtarzalnych | 2, 7, 9 |
| 12 | Eksport | wpis w `eksport_gry.py` i zestaw miasta B obok zestawu toru | 4–7, 13, 14 |
| 13 | Wielka kolejka | `…/miasto-b/kolejka/` (dworzec, wagony, maszty, lej, „Zaułek”), `src/game/miastoB/kolejka.js` (położenie składów z rozkładu, czysty moduł), `src/3d/miastoB/kolejka*.js` (belka w partii, ślad) | 1 |
| 14 | Park „Wielka Rafa” | `…/miasto-b/park/`, `src/game/miastoB/park.js` (ruch atrakcji) | 1, 13 |
| 15 | Podłogi i hologramy | `src/3d/miastoB/podlogi.js` (jeden materiał, dziesięć obrazów), hologramy w module propagandy; napisy i kolory z `swiatla.py` | 1, 7 |

**Kolejność:**

1. Części 1–3 z prostymi bryłami palmy i Zapadliska: w grze od razu widać kształt, wodę i brak dawnych bloków. Przełącznik w F2 „Miasto rozrywki” (jest / dawne miasto), znika po ocenie użytkownika.
2. Palma, Koło z mostem, Zapadlisko, wielka kolejka i podłogi świetlne: to one niosą kadr z kanału. Równolegle kończą się budynki ze stylu.
3. Park, hologramy, zieleń, ruch, światło nocą.
4. Klif i odcinki 0–3 oraz 31–36, potem reszta wybrzeża.
5. Drugie Dno razem z pierwszą misją.

Każdy element ocenia się w grze, w dzień i w nocy, w ośmiu miejscach przelotu: x = 0, 3, 6, 9, 12, 16, 21 i 27 km.

## Stan sprawdzenia

- `python kontrola_ukladu.py` (bez Blendera) sprawdza kolejkę, park, podłogi i hologramy wobec 5 mln punktów brył miasta, gruntu, 151 tys. drzew (bez drzew parku), dziewięciu tras statków (także tras wobec budowli), dworca, utknięć składów, Koła, mostu, Red, szybu okrętów i pasa gracza. Wynik: bez zastrzeżeń. Najciaśniej: 14 m od skrajni toru do liścia „Wachlarza”, 18 m do gondol Koła, 17 m między „Latającą Rybą” a pętlą, 8,5 m od stępki do wody przy wyrzutni nad plażą. Odlewy budynków są z gotowych modeli zespołów z 23 grudnia.
- Skrajnie toru szybkiego ruchu, pasów bocznych i strop tunelu: ta sama kontrola uruchomiona w Blenderze 24 grudnia. Wynik: wolne.
- Niezależne przeliczenie 24 grudnia (`koncepcje/miasto-rozrywki-sprawdzenie/`, własny kod: trójkąty modeli co 2 m, energia i przeciążenia w trzech wagonach, lustra palmy, podłogi, trasy, widoczność). W ośmiu kadrach przelotu widać naraz od 2 do 21 składów, najmniej przy x 27 km. Od gondol do skrajni toru jest naprawdę 157 m; 18 m liczy się od całego pasa ich ruchu.
- Znane różnice: przyziemia modeli „Meduzy”, „Łodzika”, „Wachlarza”, „Perły” oraz „Grotu i Foka” są dziś większe niż wewnętrzny obrys ich podłóg (pod modelem leży 24, 9, 4, 11 i 15% podłogi). Trzy stopy kolejki stoją na podłogach `manta`, `lodzik` i `wachlarz`. Obrazy w `atrakcje/calosc/` powstały przed tym przeliczeniem: szczyt palmy, wieże na falochronie i okolica opery różnią się od nich drobiazgami.
- Kompozycję oceniono tą samą kamerą gry w dzień i w nocy (`atrakcje/calosc/`).
- Nie sprawdzono: kosztu w grze, lotu Atlasem w Zapadlisku, lądowania na wodzie, granicy z osiedlami planu, układu nad Ziemią, wytrzymałości łuków kolejki.
- Doki po stronie kosmosu zostają takie jak dziś, w żółci przemysłowej. Jaśniejsze malowanie kilku przęseł jako nabrzeży liniowców można dołożyć później.

## Odtworzenie

```sh
K=scripts/blender/tor21/koncepcje/miasto-rozrywki; B="/c/Program Files/Blender Foundation/Blender 5.2/blender.exe"
python $K/kolejka.py;  python $K/park.py;  python $K/swiatla.py                    # raporty: jazda i przeciążenia, atrakcje, podłogi i hologramy
python $K/pasazerowie.py                       # sylwetki pasażerów i przechodniów, raz po każdej ich zmianie
python $K/kontrola_ukladu.py                   # prześwity kolejki, parku i świateł, pół minuty, bez Blendera
python $K/rysunek.py 1.5 7.5 16                # kolejka i park na gotowych kadrach gry, bez Blendera
python $K/podglad.py 1500 7500                 # kadry gry z mapy wysokości, kilkanaście sekund, bez Blendera
python $K/plan.py;  python $K/plan.py json     # plan.png i przekroj.png;  uklad.json;  tabele — liczby do kontraktu
python $K/plan_atrakcji.py                     # plan z trasą, profil przejazdu, kolejka.json
"$B" -b --factory-startup --python-exit-code 1 --python $K/wzory_styl.py          # odlewy budynków ze stylu, po każdej ich zmianie
bash $K/r.sh kadry=po_rampie,park noc=wir_blisko                                  # obrazy 1920 × 1080; próby: szer=960 probki=20 limit=10
"$B" -b --factory-startup --python-exit-code 1 --python $K/kontrola_ukladu.py     # skrajnie toru i kanału, liczby sztuk, trójkąty
```
