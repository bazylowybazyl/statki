---
paths:
  - "src/3d/ringStocznia/*21*.js"
  - "src/3d/ringStocznia/materialMetropolii.js"
  - "src/3d/ringStocznia/cien*.js"
  - "src/3d/ringStocznia/rzucajacy21.js"
  - "src/3d/slonce/mapaSlonca.js"
  - "src/game/slonce/**"
  - "src/gra/stocznia/cienieSlonca.js"
  - "src/game/ringStocznia/*21.js"
  - "tests/orbita21.test.mjs"
  - "tests/r01Dzielnice.test.mjs"
  - "tests/r01Montaz.test.mjs"
  - "tests/r01Bramy.test.mjs"
  - "scripts/terra-nova-orbita.mjs"
  - "src/okrety-szkielet/ruchRingu/**"
  - "src/gra/ruchRingu/**"
  - "tests/ruchRing*.test.mjs"
  - "tests/ring21Zasieg.test.mjs"
  - "tests/ring21Lod.test.mjs"
  - "tests/ring21Swiatlo.test.mjs"
  - "src/gra/stocznia/swiatloRingu.js"
  - "src/3d/ringStocznia/swiatloRingu.js"
  - "src/3d/swiatloWalki.js"
  - "src/3d/ringStocznia/swiatloUlicy.js"
  - "src/3d/ringStocznia/odbiciaRingu.js"
  - "src/3d/ringStocznia/miejscePlanu.js"
  - "tests/ring21*.test.mjs"
  - "scripts/blender/r01-technika.py"
  - "scripts/blender/r01-krawedz.py"
  - "scripts/blender/r01-stacje.py"
  - "tests/helpers/giRinguCpu.mjs"
  - "scripts/webgpu/ring21-*.mjs"
  - "scripts/ring21-*.mjs"
  - "scripts/webgpu/ring21-profil.mjs"
  - "scripts/webgpu/ring21-lod.mjs"
---

# Ring Terra Novy nad Planetą 21

> Reguła obszaru. Zasady przekrojowe i indeks reguł: `AGENTS.md`. Stocznia R01, megastacja C i wspólny odcinek przy Ziemi: reguła `stocznia-ringu`. Planeta 21 i lot planetarny: `naped-gry`. Kamera w ringu: `kamera`.

## Podejścia, bramy, miasto i montaż

Ten sam ring stoi też nad Ziemią w układzie dużych planet, tam zaczyna się gra (reguła `duzy-uklad`). Nad Planetą 21: F2 → Układ Słoneczny → Dawny i Lot planetarny → Terra Nova · ring 350 km nad Planetą 21 → Zastosuj. Po starcie F2 pozwala zmieniać podejście, a F9 je powtarza. `podejscieC.planeta21` trzyma ten wybór osobno od ziemskiego. Bezpośrednie podejście z kosmosu otwiera `/gra.html?ukladPlanet=dzisiejszy&planeta21=ring&podejscieC=BRAMA`. Niezależny start `orbita` zachowuje lot planetarny.

- `BRAMA` i `WLOTNOC` ustawiają Atlasa na osi bramy G po dziennej i nocnej stronie. W przyspiesza. Na podwójnym czerwonym pasie dołożyć S, po zatrzymaniu puścić oba klawisze. Na turkusowym obrócić statek w kanale. Nad G0001 tablice wskazują w lewo R01 (A), w prawo H02 (D). Puścić obrót kilkanaście stopni przed wyrównaniem z kanałem. `REDA` pokazuje molo z boku, `SLUZA` startuje między terminalami, a `TRANSFER` patrzy od strony kanału.
- Znaki hamowania zależą od prędkości zbliżania i położenia wobec osi wlotu. `BRAMA`, `SLUZA` i `WLOTNOC` prowadzą kamerę za rufą aż do ręcznej zmiany kadru. Obrót i hamowanie statku pozostają po stronie gracza.
- `bramy21.js` wyznacza 952 węzły G na całym obwodzie. Każdy zajmuje trzy sąsiednie przęsła. Wymiary wolnego przejścia to 3840 × 1705 m. Środek przeznaczony jest dla gracza. Fracht i promy wchodzą po prawej przy cyjanowych światłach i skręcają ku malejącemu kilometrażowi. Bursztyn wskazuje wylot. Cztery boczne kursy obsługują osiem wnęk poniżej osi Atlasa. `tabliceBram21.js` nadaje numery w obu kierunkach. `Portal`, `Przelot` i `Odprawa` mają własne adresy montażowe. `Pylon-M` pod pomostem zastępuje wysoką głowicę. Bramy C01–C03 zachowują własne położenia.
- `MAGISTRALA` prowadzi od R01 pod dworcem do M03 i C01. `CIEN` wyprowadza z dnia w cień planety. `NOC` wybiera czynne doki blisko środka zaćmienia. `STANOWISKO` pokazuje duży frachtowiec na pochylni. `PRZELADUNEK` ma oddzielną jednostkę M03 ze sprzęgiem i ruchomą suwnicą.
- `DZIELNICA` pokazuje zawinięte miasto, `PANORAMA` otwarty brzeg, `KORONA`, `BULWAR` i `LOGGIA` kolejne poziomy nadwieszonego dachu. Detal kanału oglądamy w `OGRODY`, `WIECZOR` i `DEPTAK`. Wewnątrz są jeszcze `DWORZEC`, `ALEJA`, `AUTOSTRADA`, `ULICE` i `CENTRUM`.
- Jednostka to metr. Na planecie z ziarnem 21 promień wynosi 5675 km, promień osi 6025 km, szerokość kanału 3080 m, długość Atlasa 1698 m. Kąt w `orbita21.js` maleje w kierunku lotu. Rozmieszczenie portów, nawierzchnia, pojazdy i gracz wymagają tego samego znaku. `lukTN.js` zmienia krzywiznę R01 z rzeczywistych metrów starego łuku. Nie skalować doku razem z planetą.
- `dzielnice21.js` definiuje przekrój rozwinięty do 18 432 m, łuk 90°, ścianę i dach. Zmienna krzywizna zespołów daje miasta otwarte, tarasowe i pełne. Plan ulic długości 36 864 m powstaje w `scripts/terra-nova-orbita.mjs` z istniejącego planera Terra Novy. Jest powtarzany po całkowitej liczbie okresów. Każda kopia ma własne adresy. `metropolia21.js` obsługuje LOD przy kamerze, a `nawierzchnia21.js` dalszą panoramę. Geometrię obiektów dostarczają modele TN2 i moduły z Blendera. Dwanaście wież ma sześć obrysów wysokości i cztery strefy występowania.
- `r01-burta.py` buduje kil i magistralę nad nim. W całym zasięgu przęseł (`ZASIEG_PRZESEL`) bateria radiatorów ma wspólne mocowanie `zasilanie` w obu poziomach szczegółowości. Trzy przęsła wlotu i bryły portów zachowują własne pokrycie. Pod bramą G zostaje kil. Test `r01Montaz` sprawdza widoczność obu wieńców i przekrój ściany promieniami.
- Z lotu orbitalnego widać dwie najwyższe pierzeje (169 i 203,5 m). Poza zasięgiem modeli pośrednich `metropolia21.js` przekazuje ich obrysy z Blendera do wspólnej partii dalekich fasad. `nawierzchnia21.js` odtwarza ciągi świateł arterii z kanału B planu. Obraz korzysta z istniejącej mapy i istniejącego bufora instancji.
- `ruchUlic21.js` i `transport21.js` korzystają z punktów i wysokości tych samych ulic. Na jeden okres przypadają 22 postoje ekspresu. Druga linia biegnie nad oranżeriami. Przy kamerze pojazdy zmieniają sylwetki na modele taksówki, autobusu i furgonu. `piesi21.js` obsługuje chodniki i promenady. `tabor21.js` rysuje promy oraz frachtowce w metrach ich modeli GLB (sekcja „Ruch statków”). Pojazdy na ulicach odtwarzają widok miasta, bez NPC, ekonomii i kolizji.
- Podejście `ALEJA` pokazuje światła przy dworcu. W planie miasta 27 skrzyżowań ma po cztery sygnalizatory. Okres trwa 32 s. Auta zatrzymują się przed przejściem, a piesi na szerokich arteriach pokonują dwie jezdnie z postojem na wysepce. Ruch jest liczony z czasu i geometrii trasy. Nie wymaga osobnego ciała fizycznego dla każdego przechodnia.
- `montazOrbity21` wiąże sektor i miejsce lub numer powtórzenia i parcelę. W LOD zmienia się siatka, adres pozostaje. `montazTN.js` wydziela jedną część ze wspólnej geometrii przez indeksy, `szablonyTN.js` buduje na żądanie próbny graf fizyki na CPU. Kody i położenia sadzonek są w manifestach. To przygotowanie do destrukcji. Ostrzał nie uruchamia jeszcze symulacji ringu.

Po zmianach modeli generować razem GLB i manifest. Dla samych zmian układu ulic wystarczy polecenie Node. Nazwy części i zakresy indeksów weryfikują testy.

```text
blender -b --factory-startup --threads 1 --python-exit-code 1 --python scripts/blender/r01-orbita.py -- assets/terra-nova/orbita-21.glb --montaz assets/terra-nova/orbita-21.montaz.json
blender -b --factory-startup --threads 1 --python-exit-code 1 --python scripts/blender/porty-ringu-c.py -- assets/porty-c.glb --montaz assets/terra-nova/porty-c.montaz.json
node scripts/terra-nova-orbita.mjs
node --test --test-concurrency=1 tests/orbita21.test.mjs tests/r01Dzielnice.test.mjs tests/r01Montaz.test.mjs tests/r01Bramy.test.mjs
```

Po zmianie modeli albo planu ulic przepiecz pole kolizji (`node scripts/ring21-bryly.mjs`, `node scripts/kolizje21-miasto.mjs miasto`; reguła `kolizje-ringu`). Co stoi w przęśle, rozstrzyga
`coStoi21.js` dla obrazu i kolizji naraz: nową budowlę dopisz tam, w `przesla21.js: stawiaj` i w `scripts/ring21-bryly/przepisy.mjs`.
Czoło tarasu miasta na granicy portu R01 i hali C rysuje `czolaTarasu21.js` w siatce kadłuba (miejsca: `korpusOrbity21` → `tarasy`).

## Ruch statków: jedno miejsce, ustępowanie, zderzenia

Umowa i opis całości: `docs/nowa-gra/KONTRAKT-kolizje-ringu.md`, część „Ruch”.

- JEDNO MIEJSCE: `src/game/ringStocznia/ruchRingu21.js`. Położenie, kurs, prędkość, wymiary i numer każdego statku wynikają z czasu gry (`fiz.czas`), bez stanu.
  Czyta je obraz (`tabor21.js`), rdzeń (`src/okrety-szkielet/ruchRingu/stan.js`) i dworzec. Nowy szlak albo statek dopisuj tam: linia, rodzaj w `STATKI_RUCHU`
  z wymiarami z modelu, korytarz. Liczby wchodzą i wychodzą tablicami (`WE`, `S`, `BOK`…), bo klatka i krok nie mogą zostawiać śmieci.
- CZAS to czas gry w chwili obrazu, nie zegar strony (`tabor.zegar`, ustawia go `src/gra/stocznia/modul.js`). Pauza zatrzymuje statki, F9 zaczyna ruch od nowa.
- POPRAWKI (`ustepowanie21.js`, tylko rdzeń): spóźnienie, zejście w bok, zejście w pionie. Obraz dostaje je migawką (`zapisz` / `wczytaj`). Statek schodzi w bok albo
  nurkuje pod okręt, w ostateczności staje, a za nim cała kolejka. Zapis znika dopiero wtedy, gdy statek i jego miejsce ze wzoru są poza zasięgiem rysowania.
- KORYTARZE (`KORYTARZ`) rozdzielają warstwy: promy z −794 idą w górę, z −1225 w dół, frachtowce nurkują kolumną nad własnym szlakiem i dlatego nie łączą zejścia
  w bok z nurkowaniem. Zmiana zakresu jednej linii wymaga sprawdzenia pozostałych. Nowa budowla w kanale bliżej osi niż 1020 m wejdzie w statki (test korytarzy).
- ZDERZENIE: prom i kurier jak mała bryła lodu, reszta jak duża (rząd kul, `_collideTerrain` w ruchu względnym, pęd ograniczony masą statku). Od ok. 110 m/s statek się
  rozpada, wolniejsze uderzenie go odsuwa. Frachtowiec na pochylni i platforma kolejki toru zatrzymują okręt jak ściana i zostają. Zderza się każdy okręt do 14 km od gracza (do 48), a ruch ustępuje dwunastu: graczowi i tym najbliżej szlaków (`USTEPUJE`). Wybuch rozbitego statku: `src/gra/ruchRingu/modul.js`.
- Sprawdzenie: `node --test tests/ruchRingu21.test.mjs tests/ruchRingu21Pamiec.test.mjs tests/ruchRinguZderzenia.test.mjs tests/ruchRinguKlej.test.mjs`, a po zmianie wzoru `node scripts/ring21-odcisk.mjs` (0 różnic).
- Nad rampą toru w mieście B szlaki wznoszą się nad jej obudowę (`tor21/objazd21.js`, reguła `tor-ringu`). Zmiana wysokości albo miejsca szlaku: test „statki szlaków nad rampą toru”.
- BRAKI: łodzie Palma Nova, pociski
  w statki i wraki po rozbitych statkach nie są zrobione.

## Budowle techniczne: elewacje, krawędzie kanału i wnęki

Uwaga użytkownika 2026-12-23: „nie podoba mi sie ze budowle "pomocnicze" na ringu po lewej oraz w wyrwie transpotowej maja wszedzie "mieszkania" okna”. Okna biur i mieszkań (`glazing`, kod .35, `biuraTN.js`) ma tylko miasto. Pilnuje tego `tests/ring21Technika.test.mjs` na obu plikach GLB.

- TRZY KODY POWIERZCHNI w alfie COLOR_0 (`src/3d/ringStocznia/technikaTN.js`): .41 ściana techniczna, .26 pas sterowni, .44 witryna sklepu albo przystanku. W Blenderze to materiały `technika` / `technika_c`, `sterownia` i `witryna_tn(nazwa, pole, pietro, dol)` z `r01-technika.py`; kody dokłada słownik `KODY_TECHNIKI`. Rozumieją je przęsła (`przesla21.js`), port R01 (`materialStoczniTN.js`), a witrynę także miasto (`materialMetropolii.js`).
- ŚCIANA TECHNICZNA mnoży barwę okładziny z modelu i bierze światło jak metal obok. Wzór to pola 128 × 128 m z arkusza malowanego w JS: 58% spokojnych płyt, reszta żaluzje, czerpnie, rury, wentylatory, szafy, wrota i otwarte hale. Pole losuje shader z miejsca na ścianie i numeru budowli (`numerBudowli` z kąta egzemplarza), więc pełny i daleki model mają ten sam wzór. Od 5,5 m na piksel wzór przechodzi w średnią. Kanał alfa arkusza to światło opraw już po odbiciu, dlatego mipmapy nie zmieniają jasności nocą.
- KIEDY KTÓRY KOD. Budowla od strony kosmosu, w wyrwie, przy bramie albo w porcie: .41, a przy stanowisku ludzi .26. Sklep, przystanek, zajezdnia od strony miasta: .44. Dom, biurowiec, hotel w mieście: .35. Goła konstrukcja (żebra, słupy, rury) zostaje przy kodzie 0.
- OKNA tam, gdzie ktoś pracuje: jeden ciągły pas `sterownia` wysoki na 36–60 m albo kabina, najwyżej ok. 3% ścian budowli. Nie dokładaj drugiego pasa na tej samej budowli.
- WITRYNA trzyma w barwie szerokość pola i wysokość kondygnacji [m / 200] oraz fazę podłogi, więc `wypiek_tn` nie mnoży jej przez okluzję. Front dzieli się na odcinki po trzy pola, każdy z jedną funkcją: połowa to otwarte sale, reszta pełna okładzina ze szczeliną światła, żaluzje i sale zgaszone (`ODCINKI_WITRYN`). Wnętrze ma jedną ciągłą listwę światła. Rząd osobnych jasnych prostokątów, krata półek i równe pola świecące tak samo wracają do wyglądu okien hotelu. Los pola liczy się z zaokrąglonego numeru budowli, bo interpolowany ziarnił co piksel.
- OKLUZJA. `technika` bierze 45% okluzji wierzchołków, a moduły krawędzi i stacje ORC połowę (`section(…, ao=…)`): wielka ściana ma wierzchołki tylko przy ziemi i gzymsie, więc pełna okluzja robiła z jasnego kamienia ciemny brąz.
- KRAWĘDŹ I WNĘKA to osobne moduły na adresie swojego żebra (`wyposaz` w `przesla21.js`): `Taras-0..3` od strony miasta (pawilony handlowe, zbiornik z pompownią, przystanek, zajezdnia), `Wneka-0..2` pod nimi (magistrale, rurociąg z pomostem, wymienniki). Usunięcie żebra z montażu zabiera oba. Od strony kosmosu krawędzi nie ma: stoi tam lewa strona (niżej). Szerokość modułu do ±473 m, inaczej wchodzi w przerwę toru (`tor21Przerwa`). Cień niszy w materiale przęseł (`podpory`) kończy się na z = −640: wyżej stoją już budowle na pomoście i muszą być jasne. Samo światło jest tam ściśnięte (`lagodne`), bo lampy kanału wybielały jasny kamień pomostu w dużą plamę.
- ODMIANY wybiera `odmiana21(nr, n, skok)`: sąsiad jest zawsze inny, a `skok + 1` nie może się dzielić przez `n`, bo rytm wracałby co `skok` miejsc.
- LEWA STRONA (pokład od kosmosu: keja, stacja PORT, zjazdy szybkiej kolei, doki, parkingi) ma jeden układ na orbitę, `lewaOrbity21(o)` (`lewa21.js`, bez three): `przeslo(k, wy)` mówi, co stoi w przęśle, `moduly(k, f)` — gdzie. Pyta o niego obraz (`src/3d/lewa21/`), kolizje (`coStoi21.js`), ruch, kolej i prześwit kamery. Własnej listy „co stoi po lewej” nie rób. Umowa: `docs/nowa-gra/KONTRAKT-lewa-strona-i-kolej.md`. Elektrowni ORC i budynków `Nabrzeze` w grze nie ma, ich modele zostały w `orbita-21.glb`.
  - OTWÓR WYKOPU sięga pod łuk portalu (`UKLAD_LEWA.otworZaLicem`: 205 m w `stromy`, 225 m w `dlugi`), a jego pole `lico` mówi, dokąd wpada Słońce. Po zmianie modelu portalu puść `tests/tor21Lewa.test.mjs`: za krótki otwór zostawia płytę pokładu w świetle łuku, za długi dziurę za nim.
  - ŚWIATŁO STACJI rysuje materiał pokładu (`poklad.js`), bez modeli: ciepła linia u stóp burty wykopów (`OBWODKA_WYKOPU`, prostokąty z listy `otwory`, dwa najbliższe odcinki) i dwie turkusowe linie od miejsca wsiadania do czół hali (`LINIE_HALI`).
  - STRZAŁKI NA KEI (`STRZALKI` w `src/3d/lewa21/material.js`) materiał poznaje po barwie `TURKUS_W` z modelu, więc niczemu innemu na pokładzie jej nie dawaj. Zapala je ten sam stan co lampy masztów: `lewa.maszty('zajeta')`.
  - KOLEJ Z POKŁADU (`PROGI_SIECI` w `src/3d/tor21/siecToru21.js`): statki kolejki mają pełny model do 2 km, a rura, komora i ich szyny widziane przez łuk portalu do 6–8 km. Próg za łukiem rośnie na ostatnich 2 km przed licem, żeby wjazd niczego nie przełączał. Budżet z pełną kolejką (1,2 mln trójkątów) pilnuje `tests/tor21ObrazSieci.test.mjs`.
- KONTRAST. Ściany są jasne, więc ciemne mają być cokoły (`graphite`), pola dachów (`tek_dach`: `granat` / `slab`) i pas roboczy na krawędzi. Bez tego z kamery gry cała lewa strona zlewa się w jeden kremowy pas. Jasny znak (litera A na bramie, godło) stoi na `technika_c` i ma własną listwę `strip`, także w dalekim modelu.
- ŚWIATŁO ROBOCZE. Lampy `tek_latarnia` stoją na krawędzi co 118,25 m. Plamę pod nimi liczy materiał przęseł z tego samego rytmu (`plamaPomostu`), więc zmieniaj oba miejsca razem. Czerwone lampy pozycyjne to `tek_poz` (kod .70, w materiale przęseł jaśniejszy od `soft`).
- NOWY DETAL składaj z funkcji `tek_*` (`r01-technika.py`), każda ma `lod=True` z tą samą sylwetą. Światło ma być przy bramach, pomostach i drabinach. Świecącej listwy, która niesie jasność budowli nocą, nie usuwaj z dalekiego modelu.
- Sprawdzenie: `node scripts/webgpu/ring21-technika.mjs --wersje przed,po [--baza katalog] [--lot 20]` (21 kadrów: kanał, port, bramy, wnęki, z góry, z kosmosu, noc; czas karty, pipeline'y w locie). `--bezZaru 1` wygasza w zrzutach żar poszycia Atlasa.

## Światło ringu

Plan etapów (odbicia, cienie z kaskadami, łączenie klatek, odsiew na karcie, grupy trójkątów): `docs/nowa-gra/PLAN-swiatlo-ringu-2026-12-22.md`. Etapy 1 i 2 są w grze pod F2 → „Światło ringu” (lampy i walka) i „Światło odbite ringu” (nowe / dawne). Oba przełączniki czekają na ocenę użytkownika, potem wpisy i bramki znikają.

- WSPÓLNY MODUŁ `src/3d/ringStocznia/swiatloRingu.js`. Materiał podaje normalną i miejsce, a natężenie liczą `walka(N, rel, miejsce)` (wybuchy, strzały, reflektory okrętów z `Core3D.fx.grid`) i `latarnie(…)`. Nowe źródło światła dopisuj tam, nie w materiałach. Sam wzór światła walki i jego strojenie leżą w `src/3d/swiatloWalki.js`, wspólnym z powierzchnią planet (reguła `planeta-seamless`): zmiana liczby zmienia oba miejsca. Nowy materiał ringu woła `swiatloRingu()` przy tworzeniu i dodaje `walka` do natężenia. Powierzchnia jaśniejsza niż ok. .35 (farba, lakier) bierze ją przez `walkaNa`. `ustawSiatkeRingu` idzie przed budową materiałów, `ustawLatarnieRingu` zaraz po wczytaniu planu.
- LATARNIE (`src/game/ringStocznia/lampyUlic21.js`): ok. 65 tys. na okres planu, listy na komórkę 64 m, budowane raz przy wczytaniu. Rozstaw powtarza warunki partii „Latarnie” z `transport21.js`, więc zmieniaj oba miejsca razem. Od 1–1,5 km od oka listę zastępuje średnia kanału B planu. `POSWIATA_ULICY` podaje `node scripts/ring21-latarnie.mjs` po każdej zmianie wzoru `LATARNIA`. Nawierzchnia i wąskie jezdnie mają plamy latarni wypieczone i listy nie czytają. Czytają ją arterie od 42 m szerokości, auta, piesi i rabaty.
- RAMKA ŚWIATEŁ (`obejmijSwiatla`). Komórka siatki gry to słup w pionie, więc bez ramki miasto pod okrętem przegląda wszystkie jego lampy. Reflektor liczy się w niej jako stożek, nie jako kula.
- DWIE DROGI CIENIA w `natezenieWalki`. Ring podaje `start`, `swiatlo` i `koniec` (stożek nieba i mapy zabudowy), planety `start` i `przez(poz)` (udział każdego światła osobno). Zmieniasz jedną, sprawdź WGSL drugiej. Kontrola ringu bez karty: kod shaderów z `tests/ring21Materialy.test.mjs` przed zmianą i po niej ma być ten sam.
- OSIE DZIAŁKI. W planie oś X to (cos, sin), a oś Y (sin, −cos). Odwrotny znak przy Y czyta mapę wysokości z lustrzanego odbicia domu.
- PUNKT POD GRUNTEM. Podpory tarasu schodzą setki metrów poniżej zera, więc wzór z `exp(−h)` bierze `max(0, h)`. Bez tego wychodzi nieskończoność i bloom zalewa kadr bielą.
- WYBUCHY. Moce z gry idą od 1 (lekkie działa) do 120 (reaktor), więc `scisnijWalke` ściska sumę i zachowuje barwę. Strojenie: `SWIATLO_RINGU` (`prog`, `scisk`, `barwa`, `ognisko`, `rdzen`). Reflektory i lampy okrętów nie są skupiane. Błysk bliżej niż 700 m od OKA przygasa w całości (`przyOku`, tylko przy nowym świetle), bo z poziomu ulicy zalewał kadr bielą. Przygaszania nie licz od powierzchni: pod wybuchem wychodzi ciemna dziura.
- BŁYSK NA JASNEJ POWIERZCHNI (`walkaNa`, na ulicach `swiatlo.odWalki(barwa, reszta)`). Biała farba, lakier i ekspres dochodzą najwyżej do `SWIATLO_RINGU.sufit` (.86, próg bloomu gry to .9), bo wyżej pasy na jezdni świecą jak lampy. Powyżej natężenia `oslepia` (3: bomba, wybuch tuż obok) sufit rośnie razem z błyskiem, inaczej pasy są ciemniejsze od chodnika. Barwa z atrybutu bywa na krawędzi trójkąta ujemna (MSAA), więc dzielnik ma dolną granicę. Bez niej wychodzą pojedyncze białe piksele z poświatą.
- CIEŃ WYBUCHÓW (`cienWybuchow.js`). Cztery najsilniejsze światła walki przy mieście (moc × zasięg², od mocy .8 i zasięgu 300 m) mają własną mapę w układzie planu: od jakiej wysokości widać światło nad dachami i czy widać je z gruntu. Kernel liczy najwyżej jedną mapę na klatkę, materiał czyta jedną próbkę na światło. O reszcie (reflektory, lampy okrętów, pocisk szybszy niż 90 m na klatkę, brzeg mapy, promień, któremu zabrakło kroków) decyduje stożek widocznego nieba. Ten sam promień liczony w pikselu kosztuje ponad 1 ms.
  - `miejsce` w `walka` to { s, t, h, n, f, es, et, Z, o, gi, odsun }. Bez niego światło przechodzi przez domy (przęsła, stocznia, tor). `swiatloUlicy` podaje je samo, ściana domu dodaje `odsun: PRZED_SCIANA`.
  - Światło trzyma mapę do wygaśnięcia, a nie do progu mocy: gasnący błysk bez mapy rozjaśnia miejsca, które były w cieniu. Mapa wchodzi i schodzi wagą (`wagi`), miejsce oddaje dopiero po zgaszeniu cienia. Zmiana wyboru świateł ma zachować te trzy rzeczy (test „gasnący i migoczący błysk”).
  - Brzeg cienia na gruncie: `zapisMapy` rozmywa widoczność na ok. 10 m (schodki planu mają 9 m), a materiał wyostrza ją wokół połowy. Szerokość przejścia (kanał `a`) rośnie z odległością od ściany (`ZRODLO`), najmniejszą trzyma `OSTRO`. Teksel w obrysie domu nie wpływa na sąsiadów spoza obrysu, inaczej światło wycieka spod fundamentu.
  - Strojenie na żywo: `SWIATLO_RINGU.zaslona` (0 — bez cienia) i `odbita` (.32: tyle światła w barwie błysku zostaje w cieniu; przy połowie tego cienie wychodzą brunatne).
- CIEŃ STYKU (`cienStyku21.js`, partia „Styk”). Jeden rysunek dla aut, pieszych, latarni i sygnalizatorów. Rekord to rama pojazdu z ruchu, przepisana w `rozdzielAuta`. Nowy rodzaj rzeczy na ulicy to numer w `STYK_21`, wiersz w tabelach brył i zapis rekordu, a po zmianie modelu w `r01-auta.py` albo `oprawy21.js` trzeba poprawić te tabele. Alfa mnoży jezdnię, `renderOrder` −1,5 (między cieniami koron a plamami reflektorów). Przyciemnienie styku działa zawsze, rzut tylko w Słońcu, całość tylko przy nowym świetle. Test `tests/ring21Styk.test.mjs`, porównanie na tej samej klatce: uniform `STYK.moc`.
- RZECZ NA ULICY stoi na jezdni, nie na gruncie: jezdnia między końcami odcinka jest prosta. Na pochyłości woła `pochyl(q, spad)`, na łuku tarasu dodaje `podniesienie(…)` (`transport21.js`), inaczej koła i cień wchodzą w asfalt.
- Sprawdzenie: `node scripts/webgpu/ring21-swiatlo.mjs [--podejscia CENTRUM,ALEJA]` (zrzuty z salwą, Gungnirem i bombą, czas karty członów na zmianę, wykrywanie bieli) i `tests/ring21Swiatlo.test.mjs`.
- BRAKI: reflektory i lampy okrętów nie rzucają cienia pojedynczych domów, okręty nie rzucają cienia na miasto, a wnęki i okapy nie ciemnieją osobno, bo plan ich nie zna (etap 3). Cień Słońca na gruncie zawiniętego tarasu ma z bliska ziarno.

### Światło odbite i zasłonięcie nieba (GI)

- TRZY TEKSTURY (`odbiciaRingu.js`, stałe i rachunek procesora w `src/game/ringStocznia/odbiciaPlanu21.js`): `stala` i `grunt` (niebo i nocna łuna okien i latarni) wypieka karta raz pod kurtyną, w układzie planu, więc służą całemu ringowi. `okno` (Słońce odbite od ścian i ulic) liczy się kolumnami wokół oka, ±9,2 km, bo kierunek Słońca zmienia się wzdłuż ringu. Razem ok. 210 MB. Zmiana mapy planu albo latarni nie wymaga niczego: wypiek idzie przy każdym starcie.
- NOWY MATERIAŁ. Rzecz z adresem w planie bierze `swiatloRingu().posrednie(…)` (ściany) albo `posrednieGruntu`. Rzecz stojąca na ulicy bez adresu bierze `swiatloUlicy(L, mapa)`: `ustaw(punkt, Z)` w wierzchołku, `swiatlo({ … })` w `colorNode` poza gałęziami. Każdy człon idzie przez `mix(dawne, nowe, gi)`. Ściana bierze też `swiatloOtoczenia` (z nocnym spadkiem ku górze, `nocnySpadek`) i `stykSciany` (przyziemie), inaczej model i daleka bryła mają różną jasność. Stała „nieba” wpisana w materiał świeci w zaułku tak samo jak na placu.
- MIEJSCE W PLANIE liczy `miejscePlanu(rel)` (s, t, wysokość, zgięcie, na dachu tarasu −1), nie adres egzemplarza: przystanki, ekspres i drzewa modeli mają adresy umowne.
- SKRAJ DACHU TARASU (bulwar, loggie, Korona i ich drzewa) dostaje adres `BEZ_PLANU` w `metropolia21.js`: plan ma tam domy, których na dachu nie stawiamy, i budynek stałby w cieniu niewidzialnej zabudowy. Grunt i ulice mają na to `brzegDachu`.
- BRAMKA `GI.gi` otwiera się dopiero po udanym wypieku (`modul.js: brama`). Puste tekstury znaczą „nie widać nieba” i miasto byłoby czarne. Błąd wypieku idzie do zgłoszeń gry, a miasto zostaje przy dawnym świetle.
- OKNO nie liczy przy stojącej kamerze, dalej niż 15 km od miasta i w locie szybszym niż ok. 4,7 km/s. Poza nim odbicie na gruncie daje wzór `.0425·(|Lx|+|Ly|)·Lz`.
- NOC. Łuna sięga ponad ostatnią warstwę (75 m) i słabnie wykładniczo. Próg wysokości rysuje na wieżach poziomą linię. Rzeczy na ulicach biorą latarnie z listy albo zachowują dawną stałą (`nocna`), inaczej wiadukty i auta giną w czerni. Otwarty grunt, trawa i jezdnie mają własny, chłodny odcień: zachowują `NOCNA_GRUNTU` (.95) chłodnej stałej, a łuna przechodzi od ciepłej przy ścianie do chłodnej tam, gdzie widać niebo (`lunaGruntu`, w `posrednie` włącza ją `ulica`). Ciepło zostaje przy ścianach, oknach i latarniach. Bez tego nocą grunt zlewa się z elewacjami w jeden brąz.
- PRZYCIEMNIENIE PRZY ŚCIANIE (`nawierzchnia21.js`, `przyScianie`) ma pełną siłę (`KONTAKT`) tylko w cieniu. W Słońcu i w błysku zostaje 35% (`KONTAKT_W_SWIETLE`), nocą połowa drogi między nimi. Pełne w Słońcu dawało pod domami ciemne podkładki. Jasny pas planu wokół domów jest przycięty do barwy placu, a domieszka dziedzińców działa tylko w cieniu i nocą, więc jasne obwódki nie wracają.
- ŚWIATŁO PLANETY (`GI.planeta`). Tarcza stoi na horyzoncie płaskiego miasta po stronie +t, pionowy taras jest do niej tyłem. Wchodzi do `odbite`, więc test odbić zabudowy ustawia `GI.planeta.value = 0`.
- KOLEJNOŚĆ RYSOWANIA. Jezdnie (.9, 1) i grunt (1.5) idą PO domach, przed listami przenikania (od 2). Grunt rysowany pierwszy liczył światło pikseli, które potem zasłaniały domy (do .35 ms).
- Koszt i dokładność: plan etapów, § „Etap 2”. Sprawdzenie: `node scripts/webgpu/ring21-odbicia.mjs [--ring ziemia]` (zrzuty dawne / nowe, czas karty na zmianę, lot, skok kamery, teksele karty wobec Node), testy `ring21Odbicia*`, `ring21Materialy`, `ring21MiejscePlanu`.

### Cienie Słońca z promieni

F2 → „Cienie Słońca na ringu” (nowe / dawne, na żywo). Przełącznik czeka na ocenę użytkownika, potem wpis i dawny marsz blisko oka znikają.

- MAPA SŁOŃCA (`src/3d/slonce/mapaSlonca.js`, ogólna, bez wiedzy o ringu; harmonogram `src/game/slonce/oknaMapy.js`; spięcie `cienSlonca21.js`). Prawdziwe trójkąty budynków narysowane od strony Słońca, kernel puszcza z teksela promienie do tarczy Słońca i zapisuje gotową widoczność z półcieniem. Cztery poziomy wokół oka (teksel 0,5 / 1,5 / 4,5 / 13,5 m) przewijają się kawałkami. Miękkość wynika z rozmiaru tarczy: 0,18° nad Planetą 21, 6,7° przy Ziemi. Promień Słońca jest wpisany w kernele, więc jego zmiana wymaga nowej mapy. Kąt Słońca zmienia się na żywo.
- MATERIAŁ woła `cienSlonca` zamiast `cienDzielnicy` i na końcu podaje { rel, n, odl, przyGruncie, naDachu, dal }. Tylko na najwyższym poziomie `colorNode`: dawny marsz liczy pochodne. W wierzchołku i w gałęzi `cienSloncaPoziom`. `ustawMapeSlonca` idzie przed budową materiałów miasta. Materiał zbudowany wcześniej zostaje przy dawnym cieniu, bez błędu.
- DAWNY MARSZ zostaje na dachu tarasu, za zasięgiem mapy, przy Słońcu tuż nad horyzontem i w F2 „dawne”. Duże budynki z Blendera w dali biorą stały cień `dal`: w planie stoją we własnym, za dużym obrysie i marsz dawałby ich słonecznej ścianie 16% światła zamiast ok. 93%.
- CO RZUCA CIEŃ: budynki miasta. Okręty, estakady, pasaże, drzewa i dach tarasu nie. Powierzchnie dalej niż 950 m wzdłuż promienia od gruntu są pomijane.
- DWA MIEJSCA JEDNEGO WARUNKU. Czy budynek stoi, sprawdza `metropolia21.js` i `rzucajacy21.js` (porty, pasaże, przerwa w ringu, odłączone). Zmieniaj oba, pilnuje `ring21CienSloncaMiasto`.
- KLATKA dostaje najwyżej jeden kawałek mapy i nie razem z porcją list miasta ani kolumną światła odbitego (`modul.js: klatkaWolna`). Na postoju mapa nic nie liczy.
- Sprawdzenie: `node scripts/webgpu/ring21-cienie.mjs [--ring ziemia]` (zrzuty dawne / nowe, czas karty na zmianę, lot, skok) i testy `ring21CienSlonca*`.

## Wydajność i zasięg rysowania

Zgłoszenie użytkownika 2026-12-20: „optymalizacja nowego ringu bez utraty jakości”, „patrząc przed siebie widzę, że droga (ta wklęsła) jest czarna”.

- BUFORY BEZ `DynamicDrawUsage`. Partie miasta (`partia21`), przęsła, tablice bram, tabor i nawierzchnia wysyłają na kartę tylko zapisany zakres (`zbierzZakres` z `src/3d/zakresyWysylki.js`) albo cały atrybut po `needsUpdate`. `DynamicDrawUsage` w three r183 wysyła bufor w całości przy każdym rysunku. Sama partia dalekiej zabudowy (142 tys. miejsc) to 6,8 MB na klatkę. Nowa partia ringu powstaje przez `partia21` i `wyslij`, bez `setUsage`.
- RUCH ULICZNY. `transport21.ruch` liczy pełną ramę pojazdu (`rama.punkt`) dopiero po odsiewie kulą odcinka drogi (`odcinekPoza`: zasięg pasa i stożek widoku powiększony o promień kuli). Kule odcinków czekają w pamięci na trzy okresy planu i są ważne do zmiany początku ramy (`rama.wersja`). `odMiasta` (odległość oka od bryły miasta w przekroju ringu) pomija pasy o mniejszym zasięgu. Nowy pojazd na odcinku drogi przechodzi przez ten sam odsiew. Pętla pasa nie przegląda wszystkich pojazdów planu: `widoczne` zbiera kilometry trasy, które widać (paczki po 16 odcinków z własną kulą), a pętla skacze po samych autach, które mogą na nich stać (równy odstęp z liczby, zielona fala z `zakres` cyklu). Dokładne testy zostają, więc bufory są te same co do bitu: po zmianie puść `scripts/ring21-odcisk.mjs`.
- PRZEBUDOWA LIST MIASTA. Działki i drogi komórki stoją w kolejności od najdalej widocznych (`dzialki`, `zasiegDzialki`, `zasiegDrogi21`), a pętle kończą komórkę na pierwszej pozycji spoza zasięgu. Próg widoczności działki albo drogi zmieniaj w tych funkcjach. Próg wpisany tylko w pętli rozjedzie się z kolejnością i utnie widoczne obiekty.
- PRZEBUDOWA W PORCJACH (decyzja użytkownika 2026-12-21: „Rozłóż przebudowę”). Wypisanie list miasta to 4–6 ms co 183 m lotu i przy obrocie kamery ponad próg. `metropolia21.js: przebudowa` jest generatorem i oddaje sterowanie między porcjami (16 komórek planu, dwa kroki artykulacji na okres, 96 wierszy nawierzchni), a `pozycja` ciągnie go co klatkę w budżecie czasu, co najmniej jeden krok na klatkę. Siatki stałe rysują w tym czasie poprzedni stan: licznik instancji, położenie siatki i wysyłka na kartę zmieniają się dopiero w zatwierdzeniu. Ruch co klatkę czyta zatwierdzone komplety list (`boczne` w `transport21.js`, chodniki i przejścia w `piesi21.js` — po dwa bufory zamieniane przez `zatwierdz`), a przy zmianie początku ramy `przesun` przesuwa komplet czynny o różnicę. Klatka z wysyłką buforów nie dostaje innych porcji (`yield true`). Pierwsza budowa, skok oka ponad 2 km i wywołanie bez budżetu (testy, narzędzia) idą naraz. Przebudowa w toku kończy się od razu także wtedy, gdy kamera obróci się od jej startu o ok. 5° (stary stan przestaje pokrywać kadr: zapas stożka 0,24 rad minus 8,5° progu) albo oko odjedzie o 250 m.
  - `yield` stoi tylko tam, gdzie żadna zmienna robocza (`poz`, `kafel`, `a` / `b` / `p` transportu) nie jest w użyciu. Nowy etap przebudowy z własnym stanem roboczym idzie w jednym kroku. Lista albo tablica czytana co klatkę przez ruch, a pisana w przebudowie, dostaje drugi komplet i zamianę w `zatwierdz`. Odczyt w ruchu z tablicy siatki stałej (`p.d`, `p.n`) trafia w dane w połowie zapisu.
  - Budżet liczy klej strony (`src/gra/stocznia/modul.js: budzetPorcji`): takt − czas od znacznika rAF − ruch uliczny − reszta klatki (średnia + 1,5 odchylenia) − 0,5 ms, w granicach 5–25% taktu i najwyżej 3 ms (dolna granica kończy przebudowę w ok. 25 klatkach także przy spóźnionych klatkach). Przebudowa rusza na początku klatki (`poKamerze`), reszta gry i rysunek idą po niej, więc sztywny budżet przepychał klatki za takt 240 Hz. Narzędzia wyłączają porcje przez `__gra.stocznia.porcje(false)`.
- NAWIERZCHNIA (`nawierzchnia21.js`). Wiersze przy oku są gęste i względne (do 57 sektorów). Dalej stoją na bezwzględnej siatce numerów sektorów: co 3 do 177, co 6 do 357, co 12 do 717, co 24 za tarczę planety (`ZASIEG` liczy się z promienia: 2205 sektorów nad Planetą 21, 2325 nad Ziemią), z własnymi wierszami na granicach portów. Przekrój wiersza (kąt, zgięcie tarasu, pasaże, y i z kolumn) czeka w pamięci po kluczu położenia. Zmiana sektora przepisuje liczby z nowym początkiem i liczy tylko nowe wiersze. Powyżej ~300 km poziom mipmap dalekiej panoramy rośnie z odległością.
- DALEKA ZABUDOWA ZA DNIA. `dalszeUlice` i `sylwety21.js` mieszają obraz nocny (ciemne dachy, lampy) z dziennym po luminancji widoczności Słońca. Barwy dnia to płyty placów jak bliski grunt, dachy (.52, .42, .29) i pierzeje (.4, .25, .11). Są dobrane tak, żeby średnia dalekiej strefy równała się średniej bliskiej zabudowy w tym samym kadrze (jasność i odcień). Po zmianie barw bliskich budynków powtórz to porównanie na zrzutach.
- ZASIĘG PRZĘSEŁ. `ZASIEG_PRZESEL` = 177 sektorów (335 km) dla uproszczonych żeber z dnem kanału, pasażu, kila, magistrali, hal i bram G. Instancje stoją w buforze od najbliższych, żeby karta odrzucała zasłonięte żebra widziane wzdłuż kanału. Budżet pilnuje `tests/orbita21.test.mjs` (do 790 tys. trójkątów i 2850 instancji przęseł). Za 335 km strona przemysłowa to goły profil kadłuba.
- LOD ZABUDOWY (`lodDomow21.js`; zgłoszenie użytkownika 2026-12-21: „budynki lubią pop-inować i na oczach gracza mocno się LOD-ować, tracić na jakości, gdy gracz jest blisko”). Dom ma cztery postacie: bryła bez tekstury (6 trójkątów, `sylwety21.js`) i trzy modele TN2 (32 / 120 / 1728).
  - PROGI Z WIELKOŚCI NA EKRANIE (`progiLod`: wysokość kadru i kąt widzenia kamery tej przebudowy, wysokość ograniczona do 900–1600 wierszy): pełny model od 3 px na metr elewacji, średni od 0,75 px na metr, bryła dopiero poniżej 8 px wysokości domu i nie bliżej niż `b0min`. Stałe metry dawały przy 1440 wierszach bryły o wysokości 12–20 px.
  - PRZENIKANIE. W pasie wokół progu dom stoi w OBU sąsiednich listach przenikania (siatki z końcówką „-P”) ze znacznikiem bliźniaka w danych egzemplarza (ćwiartki numeru modelu, bryła: ujemna szerokość), a karta dzieli jego piksele wzorem szumu według bieżącej odległości oka (`przenikanie`, `maskaLod`); postać, której nie widać wcale, zwija się w wierzchołku. Koniec zasięgu brył zanika tak samo. Pas list jest szerszy od pasa przenikania o `zapas` 260 m — tyle oko przejeżdża między przebudowami (`POSPIECH_RUCH` 250 m w `metropolia21.js`; zmieniaj oba razem). Dom bez miejsca w listach przenikania rysuje się w jednej postaci, pełna lista stała oddaje go dalszej postaci (`stan.lodBrak` liczy domy bez miejsca).
  - KOSZT. Materiał z odrzucaniem pikseli dostają TYLKO listy przenikania: zapisuje on głębię dopiero po cieniowaniu, więc niczego wcześnie nie zasłania. Dlatego para średni / daleki model (najwięcej domów średniej wielkości na ekranie) przełącza się BEZ przenikania, progiem z rozrzutem na dom (`LOD_DOMOW.pary` = 5, `rozrzut`), a kolejność rysowania idzie od przodu: siatki pełny → średni → daleki model → bryły → listy przenikania (`renderOrder`), komórki planu i okresy od najbliższych oka, pasami odległości po 1,5 km (`zbierzKomorki`; w pasie stała kolejność planu — przy sortowaniu po samej odległości kolejność zmieniała się co przebudowę i styki nachodzących brył migotały). Widoczność Słońca w materiale domów zostaje na piksel (modele bez indeksu: w wierzchołku wychodzi drożej), bryły liczą ją w wierzchołku. Liczby pomiaru: komentarze przy `LOD_DOMOW` i w `materialMetropolii.js`.
  - DUŻE BUDYNKI z Blendera (wieże, pałace, pierzeje, skwery, pawilony): para model daleki / pełny z przenikaniem przy progu rodziny (`progPary` × skala kadru `q`). Budynek w pasie progu jest w obu listach (`wPare`), próg i rolę modelu karta czyta z `userData` siatki (`lodProg`, `lodRola`), drzewa na modelu pełnym sadzimy dopiero, gdy jest cały. Reszta par z Blendera (ogrody, perony, konsole, bulwary) przełącza się progiem bez przenikania.
  - ZIELEŃ. Drzewa (klasa nasadzenia w polu losu: los + `KLASA_DRZEWA` · klasa), ich cienie i trawniki pojawiają się na ostatnich 12% swojego zasięgu (`ZIELEN_21`, `zanikDrzewa`, `zanikTrawnika`), listy sięgają o `ZIELEN_21.zapas` (260 m, droga oka między przebudowami) dalej — przy połowie zapasu kępy znów wyskakiwały.
  - CZAS PRZEBUDOWY. Wybór postaci w `domTN` jest rozpisany w miejscu na kwadratach odległości (wzorzec: `strefaDomu`, test porównuje z nim każdy dom), a rekord domu i drzewa bierze gotowy cosinus i sinus obrotu działki (`ustawOsie21cs`, tablice liczone raz przy wczytaniu). Nowy wyjątek w wyborze postaci dopisuj w obu miejscach.
  - BARWY. Bryły domów i dachy / pierzeje dalekiej panoramy (`nawierzchnia21.js`) to średni dom TN2: średnia barwa atlasu modeli × ton egzemplarza × to samo światło. Bryły dominant (ujemna głębokość) mają barwy wysokich pierzei. Po zmianie barw modeli porównaj na zrzutach `lod.wymus(0)` z `lod.wymus('s')` (różnica średniej barwy wycinka do kilku procent).
  - Nowy wyjątek w progach = znacznik w danych egzemplarza albo wspólna stała w `lodDomow21.js`: wzory są w dwóch językach (JS dla list, TSL dla karty) i warunek dopisany po jednej stronie daje dom widoczny podwójnie albo wcale.
  - ZOSTAJE: para średni / daleki model zmienia obrys domu skokiem (cienkie krawędzie), odcinki dróg wchodzą na końcu zasięgu bez przenikania, poziom bliski drzew przełącza się progiem. Pomysł na później: model pośredni między 1728 a 120 trójkątami (wypiek `scripts/terra-nova-modele.mjs` ze źródeł lokalnych).
  - Narzędzia: `__gra.stocznia.miasto().lod` — `wymus('s' | 0 | 1 | 2)`, `pary(maska)`, `px({ pxBryla, pxSredni, pxPelny })`, `oko(dx, dy, dz)`, `progi()`; `scripts/webgpu/ring21-lod.mjs` (zrzuty ujęć, `--krok` — przeskok samego kroku przebudowy przy nieruchomej kamerze: ma zostać na poziomie szumu poza parą bez przenikania i drogami, `--abgpu` — czas karty wariantów na zmianę, `--baza` — stan z HEAD); test `tests/ring21Lod.test.mjs`.
- ZNANE. Klatka z wysyłką buforów po przebudowie (listy ok. 2 MB, nawierzchnia po zmianie sektora ok. 5 MB) nadal bywa dłuższa o 1–2 ms. Zwykła klatka zajmuje 2–4 ms procesora, więc przy 240 Hz zapas jest mały (ruch uliczny to z tego ok. 0,1 ms). Cień planety na dalekiej części ringu zależy od `zasiegKadru` cienia ciał: z dziennej strony ring za terminatorem rysuje się oświetlony.

Wysyłkę buforów, zasięg nawierzchni i żeber, zgodność pamięci przekrojów ze świeżą budową oraz przebudowę w porcjach (ten sam wynik co naraz, poprzedni stan na karcie w trakcie, piesi na miejscu przy zmianie początku) pilnuje `tests/ring21Zasieg.test.mjs`. Zmianę wydajności sprawdzaj trzema narzędziami. `ring21-odcisk.mjs` porównuje bez GPU zbiory instancji każdej siatki między HEAD a kodem roboczym w 182 pozach oka. Optymalizacja pętli, odsiewu albo pamięci pozycji ma dać 0 różnic, a siatki zmienione celowo wymienia `--pomin`. `ring21-koszt.mjs` mierzy w Node ruch co klatkę, przebudowę, zmianę sektora i obrót kamery, naraz i w porcjach (czas każdego wywołania). `ring21-profil.mjs` mierzy w grze profil V8, odstępy klatek i czas pracy procesora w każdej klatce (`pracaMs`: ta miara nie zależy od karty i taktu, na niej widać przycięcia). `--porcje 0` wyłącza przebudowę w porcjach, a `--ab 1` porównuje oba tryby na zmianę w jednym uruchomieniu gry (osobne przebiegi różnią się bardziej tłem komputera niż trybem; faza postoju jest kontrolą tła). `--baza 1` podaje pliki ringu w wersji z HEAD, więc „przed” i „po” da się zmierzyć po kolei bez ruszania katalogu roboczego.

```text
node scripts/ring21-odcisk.mjs [--pomin "Skorupa miasta|21:Pylon-LOD$"]
node scripts/ring21-koszt.mjs
node scripts/webgpu/ring21-profil.mjs --baza 1
node scripts/webgpu/ring21-profil.mjs
node scripts/webgpu/ring21-profil.mjs --porownaj .tmp/ring21-profil-baza,.tmp/ring21-profil
node scripts/webgpu/ring21-profil.mjs --ab 1
node scripts/webgpu/ring21-lod.mjs --krok 200 --abgpu 1
node scripts/webgpu/ring21-lod.mjs --baza 1
```
