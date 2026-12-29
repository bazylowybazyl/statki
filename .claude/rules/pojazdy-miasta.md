---
paths:
  - "dema/pojazdy-miasta/**"
  - "dema/pojazdy-miasta.html"
  - "scripts/blender/pojazdy-miasta/**"
  - "scripts/blender/roboty-miasta/**"
  - "scripts/webgpu/pojazdy-demo.mjs"
  - "dema/budowa-miasta/robotyBudowli.js"
  - "tests/pojazdyMiasta.test.mjs"
  - "tests/robotyMiasta.test.mjs"
  - "tests/robotyBudowli.test.mjs"
  - "tests/cienieMiasta.test.mjs"
---
# Pojazdy miasta: samochody jeżdżące i latające, roboty

> Reguła obszaru. Zasady przekrojowe i indeks: `AGENTS.md`. Stan i zasady w czasie teraźniejszym. Pasy ruchu i jezdnie: reguła `grunt-miasta`.

## Stan

- Czternaście modeli z Blendera, każdy w trzech poziomach szczegółu, i moduł, który rysuje tysiące egzemplarzy partiami.
  Prośba użytkownika, dosłownie: „samochody futurystyczne jeżdzące oraz latające”. Styl Terra Novy: biel i kamień, grafit, złote linie, błękitne szkło.
- Demo `dema/pojazdy-miasta.html`: ulice z `gruntMiasta` na wzgórzu, skrzyżowania ze światłami, korytarze powietrzne na trzech piętrach,
  lądowisko; plansza modeli i plansza poziomów, dzień i noc, 240 / 1000 / 5000 pojazdów, klik wybiera pojazd. Adres: `?pora=noc`, `?ruch=tysiac|piec`.
- W mieście jeżdżą nimi agenci: `dema/budowa-miasta/ruchUlic3D.js` przepisuje bufor agentów na rekordy (reguła `agenci-miasta`).
  Ruch na mieście dema (`ruch.js`) to próba, nie logika gry.
- Dach jest wizytówką modelu, bo z kamery budowniczej widać głównie jego: miejski ma jasną czapę, rodzinny dach w lakierze z ciemnym
  prostokątem, limuzyna ciemny ze złotą linią i długą maskę, sportowy ciemny klin do tyłu, policja błękitny, karetka gwiazdę, straż „112”.
  Latające różnią się układem wirników: prywatny dwa duże i dwa małe, taksówka cztery równe, dron sześć na belce, patrol dwa w skrzydłach
  i dwa w ogonie. Nowy model sprawdzaj jako miniaturę 12, 18 i 24 piksele, w dzień i w nocy.

| Model | Nazwa | Dł × szer × wys [m] | Trójkąty: blisko / średnio / daleko |
|---|---|---|---|
| Miejski | `miejski` | 3,3 × 1,8 × 1,7 | 30 892 / 2 524 / 348 |
| Rodzinny | `rodzinny` | 4,8 × 2,1 × 1,6 | 37 677 / 2 649 / 324 |
| Sportowy | `sportowy` | 4,7 × 2,1 × 1,2 | 35 613 / 2 745 / 354 |
| Limuzyna | `limuzyna` | 5,7 × 2,1 × 1,5 | 35 899 / 2 658 / 324 |
| Dostawczy | `dostawczy` | 5,6 × 2,4 × 2,5 | 40 019 / 3 175 / 418 |
| Autobus | `autobus` | 12,0 × 3,0 × 3,3 | 48 392 / 3 207 / 388 |
| Ciężarówka | `ciezarowka` | 10,2 × 2,8 × 3,6 | 47 392 / 4 649 / 464 |
| Policja | `policja` | 5,0 × 2,1 × 2,0 | 39 109 / 3 378 / 672 |
| Karetka | `karetka` | 5,6 × 2,4 × 2,6 | 41 087 / 3 418 / 950 |
| Straż pożarna | `straz` | 8,8 × 2,7 × 3,7 | 49 519 / 4 299 / 504 |
| Osobowy latający | `lotny` | 5,7 × 5,2 × 1,7 | 31 639 / 5 398 / 572 |
| Taksówka powietrzna | `aerotaxi` | 4,7 × 5,2 × 2,1 | 33 796 / 5 412 / 560 |
| Dron towarowy | `kurier` | 7,2 × 5,0 × 1,9 | 28 650 / 6 605 / 796 |
| Patrol powietrzny | `patrol` | 5,8 × 7,0 × 2,1 | 38 078 / 6 539 / 1 120 |

## Umowa danych (`dema/pojazdy-miasta/dane.js`)

- Rekord egzemplarza to 16 liczb (`REKORD`, pola `R`): `x y z kurs`, `pochylenie przechyl`, `obrot` (droga kół w metrach albo kąt wirnika),
  `skret` (jeżdżące: skręt kół; latające: WYSOKOŚĆ nad tym, co pod nimi — z niej liczy się cień), `lakier dach` (barwa 0xRRGGBB),
  `swiatla` (suma bitów `SW`), `latarnia` (światło ulicy 0…1), `ciag wychyl` (napęd i pochylenie gondoli), `ziarno`, `model`.
- Osie: metry miasta, x wschód, y północ, z w górę; przód pojazdu to +x, kurs 0 = wschód. Punkt rekordu leży na jezdni pod środkiem pojazdu.
- Wierzchołek niesie trzy bajty zamiast barwy: materiał, światło, część (czwarty: jasność światła). Listy `MATERIALY` i `SWIATLA` są w `dane.js`
  i w `siatka.py`; kolejność musi być ta sama (pilnuje test). Barwy, połysk i moc świateł zmienia się w `dane.js` bez budowania modeli.
- Części ruchome (`czesci` w manifeście): 0 stała, 1 koło przednie, 2 tylne, 3 gondola, 4 wirnik, 5 sam skręt, 6 kość robota; najwyżej `MAKS_CZESCI` (48) na model.
- DZIAŁKO na dachu straży to część rodzaju 5 z `wychyl` = 1 w manifeście: obraca się o kąt z pola `wychyl` rekordu [rad], liczony od przodu wozu przeciwnie do zegara, a nie o skręt kół. Kąt wpisuje ten, kto prowadzi
  wodę. Oś leży 0,25 m za środkiem wozu, a wylot lufy 1,13 m od osi i 3,6 m nad jezdnią.
- `BARWY_SLUZB` to stałe barwy pojazdów służbowych, `LAKIERY` paleta z wagami, `lakierZ(los)` losuje powtarzalnie.

## Moduł (`dema/pojazdy-miasta/pojazdy3D.js`)

```js
const poj = utworzPojazdy({ modele: await wczytajModele(), pojemnosc: 5000 });   // cien: 'wzor' (domyślnie) | 'mapa' | 'brak'
rodzic.add(poj.grupa); poj.ustawSlonce(x, y, z, moc);                             // kierunek DO słońca w układzie grupy
const s = poj.dodaj('rodzinny', { x, y, z, kurs, lakier, dach, swiatla: SW.pozycyjne });
poj.rek[s * REKORD + R.x] = …;                                                   // co klatkę wprost do rekordu
poj.aktualizuj({ kamera, wysokosc: pikseleKadru, czas });                        // raz na klatkę, przed rysunkiem
poj.usun(s); poj.zwolnij();
```

- `poj.U`: `uNoc` (0 dzień … 1 noc), `uLatarnia`, `uMocLatarni`, `uZenit`, `uHoryzont`, `uZiemia` (niebo w odbiciach), `uMiasto` (okna fasad w odbiciach nocą),
  `uBrud`, `uMocSwiatel`, `uCienPod`, `uMocWiazki`. `poj.stats`: egzemplarze, w kadrze, rysunki, trójkąty, poziomy, ms.
- Rozgrzewka: `poj.siatkiRozgrzewki()` (pojazd, światła na jezdni, cień na jezdni, cień robotów). Wszystkie partie dzielą jeden materiał
  i układ atrybutów, więc to cztery potoki na cały zestaw; potoków w klatce ma być 0.
- Jeden rysunek na model i poziom, który jest w kadrze, plus dwa na jezdnię. Dane egzemplarzy: jeden bufor, wysyłany raz na klatkę, tylko widoczne.
- Poziomy z długości na ekranie (`PROGI`): pełny od 150 px, średni od 30 px, daleki od 1,6 px, niżej pojazd się nie rysuje. Histereza 14%.
- Układ GRUPY: moduł nie używa położenia świata, więc grupa może wisieć pod rodzicem planety, obrócona i daleko od zera.
  Sprawdzone: rodzic obrócony w trzech osiach i odsunięty o 6 km daje ten sam obraz, cienie i odbicia.
- Jasność zaczyna się powyżej 1 tylko przy światłach; odbicie słońca na szkle i lakierze ma sufit 1,02, żeby poświata została przy lampach.

## Cień i światło na jezdni (`podloze.js`)

- `cien: 'wzor'`: cień od słońca liczy się wzorem na jednym prostokącie pod pojazdem (nadwozie, węższa kabina, tarcze gondoli), więc mapa cienia
  miasta może stać. Tam, gdzie pada cień budynku, cień pojazdu znika (czyta to samo światło co jezdnia). `'mapa'`: siatki rzucają cień do mapy.
- Cień latających leży na wysokości z pola `skret`, czyli na dachu, jeśli dach jest pod nimi. Podaje ją wołający (`grunt.wysokoscPod` w demie).
- Światła na jezdni to osobny rysunek PRZED cieniem, bo inaczej cudze reflektory rozjaśniają miejsce pod autem i wygląda, jakby wisiało. Niesie światło reflektorów, czerwoną poświatę z tyłu, miganie sygnałów i plamę pod latającym nisko nad ziemią.
  Światła nie są światłami sceny.
- Cień miesza się przez swoją alfę (`SrcAlpha`), nie dodaje: na planecie mgła dopisuje barwę do wyjścia każdego materiału, więc przy mieszaniu
  „jeden do jednego” cały prostokąt cienia świeci z daleka jasną plamą. To samo dotyczy każdej przezroczystej rzeczy na gruncie miasta.
- CIEŃ MA ZOSTAĆ CZARNY. Planeta (`owin` w `naPlanecie.js`) dokłada do każdego oświetlonego materiału światło lamp i ognia razy barwa powierzchni, a materiał cienia jest biały, żeby mierzyć Słońce. Dlatego każdy cień
  liczony wzorem (auta, roboty, ludzie) na końcu `outputNode` zeruje `diffuseColor`. Bez tego przy pożarze i pod lampą świeci na pomarańczowo. Pilnuje `tests/cienieMiasta.test.mjs`.

## Ruch dema (`ruch.js`)

- `utworzRuch({ poj, grunt, ile, latajace, korytarze })` czyta `grunt.pasy` i `grunt.laczniki` z `gruntMiasta` bez przeróbek (`punkty`, `v` w km/h, `nastepne`).
  Osie idą po torze osobno, stąd skręt kół i ścinanie zakrętów. Kolejki bez wyprzedzania, światła na zmianę po ramionach skrzyżowania.
- Latające: tor zamknięty z wysokością, przechył z przyspieszenia bocznego do 0,4 rad, gondole pochylają się do przodu z prędkością, postoje na lądowisku.
- Krok stały 1/30 s, bez `Math.random`, bez three i DOM.

## Generator (`scripts/blender/pojazdy-miasta/`)

- Jedna definicja daje trzy poziomy: każda funkcja modelu przyjmuje `lod` i sama pomija drobiazgi. Nadwozie to dziewięć zamkniętych linii (`nadwozia.py`)
  od progu po dach; miejsce na nim podaje para `t` (0 środek przodu, 1 i 2 naroża, 3 środek tyłu) i `v` (numer linii). Malowanie, wnęki, szczeliny
  i nadkola wpisuje się w tych współrzędnych (`karoseria.py`), dlatego każdy model ma te same podziały na wszystkich poziomach.
- `czesci.py`: koła, gondole, płat z wirnikiem (`plat`), obramowanie nadkola, fotele, reflektory, listwy; `pojazdy.py`: modele i tabela `OPIS` (tytuł, kategoria, kształt cienia); `buduj.py` wypisuje
  surowe trójkąty do `.tmp/pojazdy-miasta/surowe/`; `pakuj.mjs` skleja, odchudza, liczy światło otoczenia w wierzchołkach i pisze `modele/pojazdy.{bin,json}`.
- Budowa (Blender 5.2, bez okna i bez portu; całość ok. 45 s, gdy modele idą na trzy Blendery):
  `blender -b --factory-startup --python-exit-code 1 -P scripts/blender/pojazdy-miasta/buduj.py -- miejski rodzinny` potem
  `node scripts/blender/pojazdy-miasta/pakuj.mjs` (niezmienione modele bierze z pamięci w `.tmp`).
- Nowy model: linie w `nadwozia.py`, funkcja i wpis w `MODELE` oraz `OPIS`, nazwa w `KOLEJNOSC` (`pakuj.mjs`), waga w `SKLAD` (`ruch.js`).
  Limity w teście: 56 000 / 7000 / 1150 trójkątów, szerokość z kamerami bocznymi do 3,1 m.

## Pułapki

- Zwrot ścian bryły z przekrojów ustala `loft` sam. Bryła wywinięta na lewą stronę nie znika, tylko widać jej czarne wnętrze
  (tak długo wyglądały stateczniki i ramiona gondoli).
- Pas barwy otulający ścianę (pudełko z `bez='zZ'`) nie zasłania jej światła otoczenia. Bez tego ściana ma smugi od ukrytych wierzchołków.
- Obrys liczony w kącie wokół osi (`plat`) wymaga gęstych punktów na prostych krawędziach, inaczej brzeg faluje.
- Kolejność trójkątów nie może zależeć od porządku zbioru w Pythonie: budowa ma dawać te same bajty (pamięć `pakuj.mjs` liczy skrót).

- Bryła wewnątrz nadwozia (przegroda, deska) przebija blachę w górnych rogach, bo boki schodzą się ku dachowi. Przycinaj do obrysu (`_przegroda`).
- Listwy i światła na linii `v` kończ przed nadkolem (`przed_kolem`); inaczej wiszą na tle koła.
- Światło latającego musi leżeć na najszerszej linii (`v` ≈ 3), bo niżej zasłania je burta oglądana z góry.
- Odchudzanie siatki pilnuje normalnej i jasności światła. Bez jasności znikają kręgi poświaty na płaskim krążku i cała tarcza świeci równo.
- Nieruchome wsporniki pod wirnikiem mają być cienkie, ciemne i nisko, a smugi krążka miękkie. Inaczej wyglądają jak stojące łopaty.
- Światło otoczenia w wierzchołkach: duże płaskie ściany dzielą się tam, gdzie cień się zmienia; róg schowany w sąsiedniej bryle bierze wartość
  z odsłoniętego miejsca; napisy (`naklejka`) nie zasłaniają.
- `PassNode` rysuje scenę raz na klatkę ekranu, więc arkusz ujęć czeka na klatkę między kadrami (karta w tle nie dostaje klatek ekranu,
  dlatego `arkusz` sam przesuwa licznik klatek three).

## Roboty (`modele/roboty.*`, `roboty.js`, `cienRobotow.js`)

- Użytkownik 28.12: „roboty wszystkie, zeby byly rozne rodzaje”, a o ciężkich: „ciezkie na kolach zmienic - zaSTAPIC JE CIĘZKIMI MECHAMI.” Chodzące to Pierścień (15, gotowy),
  Kapsuła (16), Nosiciel (17) i Smukły (18), wzory kształtów trzech ostatnich trzyma `szkice.py`. Ciężkie mechy opisuje osobny rozdział niżej.
- NUMER A MODEL. Agenci mają stałe numery rodzajów (`ROBOTY` w `agenciLiczby.js`), a zestaw układa modele po kolei, dlatego obraz szuka modelu po NAZWIE (`modeleRobotow(poj.nr)`).
  Rodzaj bez własnego modelu rysuje się zapasowym z `B.model`, a gdy i tego nie ma, wcale.
- KOŚCI. Robot to sztywne części. Każda ma wierzchołki we własnym układzie (początek w stawie, kończyna zwisa w −Z), a wierzchołek bierze jej miejsce, skalę
  i obrót z tabeli klatek. Skala 0 chowa rzecz: skrzynki, narzędzie, ładunek. `poj.dodaj` robi to samo co dla auta, `roboty.js` ustawia pola rekordu.
- RUCHY (`ruchy` w manifeście: nazwa, klatek, długość, 0 z czasu / 1 z drogi / 2 z fazy). Numer ruchu to czynność agenta (stoi, idzie, niesie, pracuje), piąty (ładuje się) mają tylko roboty w budowlach. Krok idzie
  z przebytej drogi, więc stopa nie ślizga się przy żadnej prędkości. Zmiana ruchu miesza dwa ruchy przez 0,3 s.
- KURS w buforze agentów przeskakuje na rogach i przy pasach. `roboty.ustaw` wygładza go w rekordzie: idący skręca na przebytej drodze, stojący w czasie. Wołaj ją po wpisaniu miejsca, kursu i drogi.
- POLA REKORDU robota: `skret` = numer ruchu, `wychyl` = poprzedni ruch + faza (`ruchIFaza`), `ciag` = ile nowego ruchu.
- ŚWIATŁO OBRĘCZY na samym robocie liczy `pakuj.mjs` z promieni (ile obręczy widzi wierzchołek) i pakuje z jasnością otoczenia w czwartej liczbie normalnej (`pakujJasnosc`).
  Każdy zestaw, który rysuje ten materiał, musi mieć normalne w 16 bitach: potok karty jest wspólny, a przy ośmiu bitach połowa modelu jest czarna, bez błędu.
- CIEŃ CHODZĄCYCH (`cienRobotow.js`): prostokąt na ziemi, piksel liczy odległość od rzuconych kości i obręczy. Sześć wartości między etapami bierze
  światło sceny, a limit karty to 16, dlatego stawy idą spakowane po dwa w liczbie całkowitej. Chodzący stoi prosto także na stoku.
- PROGI poziomów robota są w manifeście (`progi`), bo jego pełna siatka jest dużo gęstsza od auta. Kamera gracza podchodzi najbliżej na 30 m, więc
  z gry widać głównie poziom średni: jego wygląd jest ważniejszy niż wygląd pełnego.

### Ciężkie mechy (`mech_*.py`, `ruch_mechow.py`), na etapie wyboru

- Cztery maszyny robocze bez broni i bez kabiny, numery u agentów: 14 Ładowacz (dwie nogi, 4,6 m, chodzący wózek widłowy: maszt z widłami, przeciwwaga, ręce tylko dociskają ładunek),
  20 Dźwigowy (cztery nogi, 6,3 m, staje okrakiem nad kontenerem 6 m), 21 Budowlany (cztery nogi szeroko, 5,6 m, wysięgnik z chwytakiem i belki), 19 Przemysłowy (dwie nogi, 6,6 m,
  chodząca suwnica hutnicza: obie ręce na stałe trzymają trawersę z hakami, bębnem liny i ekranem cieplnym, na niej kadź z płynną stalą). Znak rodziny zależy od sylwetki (niżej). Dwa dwunożne muszą się różnić bez ładunku i bez koloru, dlatego jeden ma
  maszt i przeciwwagę, a drugi garb z kominami i trawersę. Narzędzie jest częścią sylwetki także bez ładunku. Świecący krąg na piersi, naramienniki, puste pięści i palce
  u stóp robią z maszyny mecha bojowego, więc ich nie ma. Plansza idzie do użytkownika; do wyboru zestaw `mechy` nie trafia do gry (`pakuj.mjs --zestaw mechy --cel .tmp/roboty/mechy`).
- GŁOWA TYLKO U HUMANOIDALNYCH. Użytkownik 28.12: „budowlany i dzwigowy maja smieszne glowy, nie powinny miec takich glow humanodialnych skoro same humannoidalne nie sa. zobacz na king craba”. Białą głowę Pierścienia
  w świecącej obręczy mają roboty na dwóch nogach z rękami (chodzące, Ładowacz, Przemysłowy). Maszyna o innej sylwetce ma jedną niską, szeroką skorupę z dużych płyt, bez głowy, szyi i obręczy, a pod jej okapem
  łamany pas czujników i reflektorów z błękitną linią. Bryły trzyma `mech_skorupy.py`: skorupa z obrysu i skosów (`sciany`, `kopula`), pas (`pas_czujnikow`), żuchwa z płyt, barki, anteny.
- PRZÓD SKORUPY WIDAĆ Z GÓRY, bo z kamery gry okap zasłania pas czujników: klin albo ścięty nos obrysu, barwna warga z błękitną listwą i dwa kaptury wlotów. Tył ma wentylatory, pasy ostrzegawcze i dwie krótkie anteny.
  Numer na wierzchu czyta się od tyłu maszyny. Środkowa płyta leży 5 cm wyżej, a szwy mają 4 cm, bo węższych z 45 m nie widać.
- SIŁOWNIK to dwie kości: korpus `…S` przy jednej kończynie i tłoczysko `…T` przy drugiej (`laczy`, `silowniki`). Długości muszą pasować do rozstawu sworzni we wszystkich ruchach
  (korpus krótszy niż najmniejszy, razem dłuższe niż największy).
- ŚLADY PRACY (`material.js`, blok ciężkiej maszyny): brud od stóp, w zagłębieniach i w smugach, farba zdarta do podkładu i do stali, smar przy sworzniach. Rodzaj daje pole
  `zuzycie` w spisie: 1 magazyn (szary pył), 2 budowa (błoto), 3 huta (sadza i barwne naloty na gołej blasze). Wielkość plam idzie ze `skala`, duże widać z kamery gry, drobne z bliska.
  `brudne` mówi, ile razy bardziej brudzi się narzędzie, stopa albo przedramię (idzie w wolnej liczbie osi kości).
- NOC: pole `lampa` (miejsce lamp i moc) oświetla własne blachy i ładunek, a `podloze.js` kładzie plamę światła przed maszyną. Zapala je `SW.glowne`, kogut mruga z `SW.kierL`.
- KONTROLA bez obrazu: `python scripts/blender/roboty-miasta/sprawdz.py ruch | ladunek | kosci | wymiary` (poślizg stóp, zakres siłowników, ładunek wchodzący w maszynę, wymiary w ruchu).
- CIĘŻAR robi rytm: długie podparcie, przechył nad nogę, która stoi, i krótkie dobicie w dół tuż po postawieniu stopy. Dwunożny toczy stopę przez piętę i zawias palców, czworonożny
  stawia ją płasko, tylna przed przednią tej samej strony.
- Po wyborze zostają: poziomy średni i daleki, podnoszenie i odkładanie, cień na ziemi (`cienRobotow.js` zna tylko sylwetkę Pierścienia), pył i drgnięcie gruntu przy kroku.

### Roboty w budowlach (`dema/budowa-miasta/robotyBudowli.js`)

- MIEJSCA niesie JSON modelu budowli w polu `roboty`: `[x, y, z, kurs, numer, ruch, element | null, cień?]` w układzie budowli (metry, radiany, kurs 0 to +X, z to podłoga pod stopami). Numer jest z tabeli
  `ROBOTY`; chodzący bez modelu stoi jako Pierścień, ciężka maszyna się nie rysuje. Ruch: 0 stoi, 1 idzie, 2 niesie, 3 pracuje, 4 ładuje się. Idzie tylko na części, która się przesuwa, bez niej stoi.
- `element` to nazwa części z pola `ruch` tego samego modelu (winda, wózek, ramię). Robot jedzie razem z nią, bo `ruchCzesci` liczy na procesorze ten sam wzór co karta w `ruchTn.js`. Zmiana wzoru w jednym
  miejscu wymaga zmiany w drugim. Pilnuje test, który liczy prawdziwy kod karty. Zna `przesuw`, `obrot`, `wahadlo` i `stoi`, także z częścią nadrzędną.
- STAN BUDOWLI: gdy część z `element` ma `maska`, robot jest tylko w tych wydarzeniach co ona (ratusz: sprząta salę po godzinach). Do robota, który stoi w miejscu, służy część typu `stoi`.
- POŻAR zdejmuje roboty tam, dokąd doszedł ogień (`drogaOgnia` i kod osmalenia z rekordu, próg o włos przed sadzą), a po naprawie wracają. W szkielecie nie ma ich wcale.
- FAZA CZĘŚCI (`fazaCzesci` w `ruchTn.js`) ma prosty wzór celowo. `hasz31` wzmacnia jedno zaokrąglenie do 0,004 obiegu, każda karta zaokrągla inaczej, więc robot wisiał kilkanaście centymetrów nad podłogą windy.
- Rysuje je zestaw robotów z ulic, bez nowych rysunków i potoków. Pojawiają się od 4,5 do 7,5 piksela wzrostu, każdy przy innym progu, więc z daleka tłum rzednie. Gdy brakuje miejsc (`WIDOK_ROBOTOW`), próg rośnie i zostają
  najbliżsi, a ćwierć puli zawsze zostaje dla ulic. Budowla w druku i w gruzach robotów nie ma.
- CIEŃ (`SW.wBudowli`): z półki albo tarasu cały cień padałby w powietrze, więc gaśnie miękko w podanej odległości od stóp, a zostaje ciemny styk pod nimi. Odległość niesie pole `pochylenie` rekordu: ósma liczba
  miejsca, a bez niej 1,3 m. Miejsce z dużą podłogą dookoła podaje 3–4 m i ma cały cień. `SW.laduje`: obręcz powoli przygasa i jaśnieje, każda w swoim rytmie. Ruch 4 „laduje” to dwie klatki bez ruchu w `ruch.py`.
- Model z polem `roboty` nie może mieć robotów w siatce, bo staną podwójnie. Koszt bazy z 193 robotami: 0,15–0,3 ms karty z 40 m, 0,07 ms z 400 m, procesor 0,1 ms.

### Generator robotów (`scripts/blender/roboty-miasta/`, sam numpy, bez Blendera)

- Kształt to pole odległości: `sdf.py` ma bryły i działania (suma, różnica, część wspólna z promieniem zaokrąglenia, szeregi, napisy z czcionki) i siatkę.
  Zaokrąglenia, szczeliny płyt i gniazda śrub są działaniami, a normalna i otarcia krawędzi wychodzą ze wzoru. `kosci.py`: kość i gotowe elementy (śruba,
  rura, siłownik, staw), `czlony.py`: części Pierścienia, `elementy.py`: elementy ciężkich maszyn (płyty, przeguby, siłowniki, kratki, klapy, lampy, poręcze, skrzynie),
  `roboty.py` i `mechy.py`: spisy i szkielety, `ruch.py`: pozy i chód.
- Budowa: `python scripts/blender/roboty-miasta/buduj.py --procesy 9` (niezmienione kości z pamięci), potem `node scripts/blender/roboty-miasta/pakuj.mjs`
  (minuta na robota, głównie światło otoczenia). Do prób: `buduj.py pierscien --kosci golenL`, `--lod 1`, `SZYBKO=1 node … pakuj.mjs`. Zestawy: `--zestaw roboty` (domyślnie) i `mechy`.
- Nowy robot: kości w nowym pliku, wpis w `ROBOTY` (szkielet, pudło, progi), ruchy w `ruch.py`, barwa zadania w `BARWY_ROBOTOW`.
  Nazwa musi być z tabeli agentów. Test sprawdzi budżet, poślizg stóp i nazwy.
- PUŁAPKI. Szczegół cieńszy od dwóch oczek kratki znika bez błędu: farba i paski mają grubość schowaną w bryle. Oczko rośnie na poziomie 1 i 2 razy
  2,6 i 6,5, więc światła i felgi dalekiego poziomu są osobnymi prostymi bryłami. Biblioteka odchudzania liczy wagę normalnej względem rozmiaru bryły,
  dlatego `pakuj.mjs` dzieli ją przez rozmiar i mnoży przez skalę maszyny; bez tego duże płyty mają wgniecenia. Róg schowany w sąsiedniej bryle bierze jasność od sąsiadów, a śruby
  i napisy nie zasłaniają światła, inaczej ciągną czarną smugę przez całą płytę. Płyta mecha ma kilka metrów, więc dzieli się do trzech razy tam, gdzie cień się zmienia (`swiatlo`);
  bez tego na wysięgniku są czarne gwiazdy. Blacha podzielona na dwie farby podaje całą swoją powierzchnię w `kraw`, inaczej farba odpryskuje wzdłuż granicy kolorów. Część wspólna z zaokrągleniem zawyża odległość daleko od bryły, więc punkt na
  powierzchni (`Kosc.na`) szuka się gęstymi próbkami, nie skokami.

## Sprawdzanie

- `node --test tests/pojazdyMiasta.test.mjs tests/robotyMiasta.test.mjs tests/robotyBudowli.test.mjs tests/cienieMiasta.test.mjs` (2–4 s): umowa danych, budżety, partie, WGSL bez karty, minuta ruchu,
  stopy bez poślizgu, przejście między ruchami, roboty w budowlach (położenia, druk, zburzenie, progi, zgodność windy z kodem karty, zasięg cienia, pole `roboty` w gotowych modelach).
- `node scripts/webgpu/pojazdy-demo.mjs --pomiar` i `--kadry` (kolejka Chrome): czasy dla 1000 i 5000 pojazdów, plansze i kadry, 0 potoków w klatce.
- Strona wystawia `window.__pojazdy` (`naScene`, `ustawPore`, `widok`, `arkusz`, `wolny`, `stats`) dla narzędzi. `wolny(model, azymut)`
  znajduje egzemplarz, którego nic nie zasłania i który stoi w słońcu.

## Koszt

- 1000 pojazdów to ok. 0,1 ms karty, 5000 pojazdów 0,1–0,2 ms, a wszystkie 5000 naraz w kadrze ok. 0,3 ms (RTX 5080, 1920 × 1080). Układanie partii
  bierze do 0,35 ms procesora, rysunków jest 16–28. Tabela: `docs/nowa-gra/pojazdy-miasta-pomiar.md`.
- Najdroższy jest ruch dema: 2,5–5 ms na krok przy 5000 pojazdach. W mieście ma iść do workera albo na rzadszy krok.
