---
paths:
  - "src/game/cityBuilder/parki*.js"
  - "dema/budowa-miasta/parki*.js"
  - "scripts/blender/miasto-parki/**"
  - "tests/cityBuilderParki.test.mjs"
  - "tests/parkiRuch.test.mjs"
  - "dema/budynki-miasta/drzewaLiscie3D.js"
  - "tests/drzewaLiscie.test.mjs"
---

# Parki i wesołe miasteczko w budowie miasta

> Reguła obszaru. Zasady przekrojowe i indeks: `AGENTS.md`. Budowle osobne: `grunt-miasta`, teren planety: `budowa-planeta`, wpływ na mieszkańców:
> moduły `rozrywka*.js`.

## Park to układ z danych, nie model

- Budowla ma w `BUDOWLE` pole `obraz: 'park'`, `model: null` i listę `modele`. Dla logiki to zwykła prostokątna działka z frontem do drogi.
- `parkiUklady.js` trzyma projekty (same liczby): ścieżki, place, rabaty, gaje, miejsca modeli. `parkiBudowy.js: ulozPark(b, { teren, gatunki })`
  zamienia projekt na kawałki gruntu, propy, drzewa i rekordy modeli. `dema/budowa-miasta/parkiObraz.js` oddaje je temu, co strona już rysuje.
  Nie ma tu własnej siatki, materiału ani rysunku, więc sto parków kosztuje tyle samo rysunków co jeden.
- NOWY UKŁAD = wpis w `parkiUklady.js`. Każdy projekt ma wejście pośrodku każdego boku, bo park odbija go w obu osiach. Siatki odbić się nie da,
  więc model jest lustrzany względem swojej osi x albo ma bliźniaka z dopiskiem `-l` (duży staw: wyspa po drugiej stronie).
- WYBÓR UKŁADU idzie z numeru budowli, więc dwa parki stawiane po kolei różnią się projektem. Na stoku ponad 3,5% wygrywa układ, w którym `nisko`
  (woda) leży poniżej `wysoko` (wzgórze, wieża). Układy na długiej osi (`osiowy`) nie stają na stoku ponad 5%: oś to jeden długi taras.
- Wynik zależy tylko od budowli i terenu. Ten sam zapis daje ten sam park, dlatego los idzie z `h01`, nigdy z `Math.random`.
- WARSTWY gruntu leżą co 3 cm (`WYS`) i na stoku każda ma inne trójkąty, więc niższa przebijałaby wyższą. Dlatego wszystko jest cięte po liniach
  kratki wysokości (`potnij`, co 4 m), pod ścieżkami i placami nie ma trawy, a pod placami ścieżek (`odejmij`). Nowa warstwa idzie przez `plat`.
- WIDOK Z GÓRY (`WIDOK`): alejka, plac, kiosk i budynek ma być widoczny z większości z ośmiu stron świata. Drzewo, które zasłoniłoby za dużo, rośnie
  mniejsze albo wcale. Gęsto jest tam, gdzie niczego nie zasłania: na obrzeżu i w zagajnikach. Miarę podaje `.tmp/modele-parki/widok.mjs`.
- NAJWIĘKSZE PUSTKI (`PUSTKI`): po drzewach układ szuka najluźniejszych miejsc na trawie i stawia tam rzeczy niskie: podest do leżenia, kępę krzewów,
  a kwiaty tylko przy alejce, bo rozsypane po trawie wyglądają jak konfetti. W parku strzyżonym po obu stronach osi to samo.
- DOJŚCIE: każda ścieżka do czegoś prowadzi, a budynek stoi wejściem do alejki albo placu. Pilnuje tego test, więc nowa część z wejściem to też wpis
  w jego tabeli `WEJSCIE`. Rabata kończy się przed alejką, a zaokrąglenie rogu nie jest dłuższe niż pół boku (`zaokraglony`), inaczej alejka cofa się
  po sobie i zostawia kreski.
- ZIELEŃ w parku ma liście. Dawne kanciaste drzewa, kule w donicach i żywopłoty z zestawu propów użytkownik odrzucił („stare drzewa?”), więc krzewy
  (`krzewy-0…4`), żywopłot i drzewka w donicach są własnymi modelami (`zielen.py`, `czesci.py`), a wielkie drzewa z zestawu `miasto`.

## Teren

- `brylyParku` oddaje jedną bryłę, której wysokość w węzłach kratki 8 m liczy `gruntParku`. Grunt jest jak napięta błona: na brzegu działki trzyma
  się stoku, a tarasy pływają na niej jak sztywne płyty, więc różnica poziomów rozchodzi się po całym parku zamiast w krótkie skarpy.
- Pod modelem z `taras` jeden poziom mają WSZYSTKIE węzły kratki wokół niego, inaczej ziemia wystaje ponad wodę albo podłogę. Modele, które dzielą
  choć jeden węzeł albo mają `przy`, stoją na wspólnym tarasie.
- Kopiec (`wzgorze`) to prawdziwy grunt, nie siatka: taras stojącej na nim części jest podniesiony, na zboczu mniej. Na płaskiej stronie go nie ma.
- Wesołe miasteczko ma całą działkę równą, bo tor stoi na słupach.

## Drzewa miasta (`dema/budynki-miasta/drzewaLiscie3D.js`)

- Zestaw `drzewa-liscie/miasto.*` (poza gitem) ma buka, topolę, świerk, sosnę i krzew z kartek z liśćmi. Buduje go
  `python scripts/blender/miasto-parki/drzewa.py` bez Blendera. Który kształt rysuje gatunek lasu, mówi `KSZTALT_GATUNKU`. Zestaw `drzewa-liscie.*`
  z samym bukiem zostaje dla Planety 21.
- JEDEN RYSUNEK na poziom szczegółu dla wszystkich gatunków: siatki leżą w jednym buforze, a karta dostaje listę „ile trójkątów od którego indeksu”
  (`setIndirect`). Nowy gatunek nie dokłada rysunku.
- BARWA na planecie idzie z lasu Planety 21 (`las21`: ta sama średnia liścia i odcień z drzewa na drzewo co `gestyLas.js`), bo parki stoją przy samym
  lesie. `JASNOSC_21`, `NIEBO_21` i `SLONCE_21` wyrównują tylko różnicę świateł obu scen: las planety ma stałą jasność, a słońce miasta w południe
  świeci mocniej. Dobiera się je na zrzutach z gry o kilku godzinach (`b.zegar(13)`), z parkiem i lasem w jednym kadrze; miarę podaje
  `.tmp/modele-parki/barwy.py` (dziś średnia różnica 6–18%). Jedna pora to za mało: nastawy z wieczora dawały w południe korony o 40% za jasne.
- Małe drzewa i krzewy jako zwykła siatka dla innych modeli: `zielen.py` (`drzewko`), a dla budowli z `budowle-miasta/` klasa `Zielen`
  z `zielen_budowli.py`. Liście mają własne normalne, więc nie licz ich od nowa.

## Stan z gospodarki (`parkiObraz.js: krok`)

- Bez prądu, wody albo drogi światła gasną od razu, a urządzenia miasteczka wytracają prędkość i stają. Po powrocie ruszają stamtąd, gdzie stanęły.
  Niesie to jedna liczba w rekordzie partii (`iB.z`, `zegarBudowli` w `ruchTn.js`): 1 to zegar wspólny, 1 + s spóźniony, −1 − p faza podana wprost
  i zgaszone światła. Poza hamowaniem i rozpędzaniem nic nie liczy się co klatkę. Alejki gasi `swiatlaStrefy` w gotowej siatce gruntu, bez przebudowy.
- Przy stawianiu drukują się tylko budynki (`drukowane`). Zieleń i baseny przyjeżdżają gotowe: niska rzecz leży cała na wysokości linii druku i świeci jak lampa.
- Ludzi jest tylu, ilu gości (`stanMiejsca`), w budowie nikogo. Przychodzą po kilku: `odswiezSkale` zmienia skalę wybranych propów bez przebudowy reszty.

## Modele (`scripts/blender/miasto-parki/`)

- `siatka.py` (czysty numpy) buduje bryły z danymi umowy tn-1 i sam zapisuje GLB. `buduj.py` w Blenderze liczy tylko światło otoczenia.
  `czesci.py` to architektura parków, `lunapark.py` urządzenia. Każda funkcja dostaje `lod`: 1 to osobno złożona prosta bryła, z linią światła,
  bo nocą z daleka widać tylko ją.
- Trawnik leży 15 cm nad zerem modelu, plac 24 cm. Lustro wody jest wyżej (27 cm) i ma rant: grunt planety kończy się 9 cm pod miastem, więc wody
  poniżej gruntu nie widać.
- Pliki leżą w `dema/budynki-miasta/tn2/` poza gitem i w `spis-osobne.json`. JSON ma `podstawa: false`: mur z `cokoly3D.js` objąłby prostokątem
  okrągły staw.
- W wesołym miasteczku z kamery gry ma być od razu jasne, co jest czym. Dlatego dachy są w pasy, koło ma szprychy i kolorowe kabiny, a koniki stoją
  poza brzegiem namiotu.

## Kolejka górska

- Tor liczy `tor.py` silnikiem Palma Novy (`tor_kolejki.py`): punkty, potem prędkość z energii, przechył z przeciążeń. Po zmianie punktów:
  `python tor.py` (najwyżej ok. 5 g), `python tor.py --js` (przebieg dla alejek i drzew), `buduj.py -- lunapark tylko=tor`.
- WAGONY są zapisane w układzie wagonu, a numer wagonu siedzi w y co 8 m. Bez ruchu w shaderze stoją w szeregu na placu.
- Ruch liczy karta z zegara miasta: typy `gondola` i `tor` (`parkiRuch.js`) we wspólnym mechanizmie `ruchTn.js`. Tablica toru leży w jednym buforze
  storage o stałym rozmiarze, który powstaje z materiałem, więc wczytanie modelu nie zmienia pipeline'u.

## Jak sprawdzić

- `node --test tests/cityBuilderParki.test.mjs tests/parkiRuch.test.mjs`. Drugi liczy w Node prawdziwy kod karty i sprawdza, czy wagony trzymają się toru.
- Podgląd bez gry: `node scripts/blender/miasto-parki/uklad.mjs`, potem `blender -b --factory-startup -t 2 --python scripts/blender/miasto-parki/scena.py
  -- park co=park-sredni-bo0 [noc=1]`. Składa park z tych samych danych co gra, ale wygląd końcowy ocenia się tylko w grze.
- LEWE STRONY: Blender pokazuje obie strony trójkąta, a gra tylko prawą, więc odwrócony dach wychodzi dopiero w grze. Po każdej zmianie modelu
  `blender … --python scripts/blender/miasto-parki/lewe.py -- tylko=kawiarnia [lod=1]` wypisuje takie miejsca (kilka cm² na brzegach
  to nie błąd), a `tyl=1` w podglądzie maluje je na różowo. Powierzchnia ze `siec` z `od=` (punkty w środku bryły) ustawia się sama.
- Zawsze obejrzyj też układ odbity: stawy, mostki i altany muszą się na nim zgadzać.
- MINIATURY w menu powstają z tych samych układów. Po zmianie układu: `python scripts/blender/budowle-miasta/miniatury.py park-maly park-sredni
  park-duzy wesole-miasteczko`.
- Podgląd w Blenderze bierze drzewa z zestawu gry i ten sam wzór barwy, ale światło ma inne: jasność i barwę zieleni ocenia się tylko w grze.

## Decyzje użytkownika

- 2026-12-27: „parki male srednie duze”, „rollercoaster - wesole miasteczko (mamy troche rzeczy z palma nova)”. Planszę z działkami 26, 78, 156
  i 208 m widział, uwag nie zgłosił. Układy, koło ze szprychami i dobór urządzeń to rozstrzygnięcia sesji.
