---
paths:
  - "src/3d/ringStocznia/*21*.js"
  - "src/3d/ringStocznia/materialMetropolii.js"
  - "src/3d/ringStocznia/cienDzielnicy.js"
  - "src/game/ringStocznia/*21.js"
  - "tests/orbita21.test.mjs"
  - "tests/r01Dzielnice.test.mjs"
  - "tests/r01Montaz.test.mjs"
  - "tests/r01Bramy.test.mjs"
  - "scripts/terra-nova-orbita.mjs"
  - "tests/ring21Zasieg.test.mjs"
  - "tests/ring21Lod.test.mjs"
  - "tests/ring21Swiatlo.test.mjs"
  - "src/gra/stocznia/swiatloRingu.js"
  - "scripts/ring21-*.mjs"
  - "scripts/webgpu/ring21-profil.mjs"
  - "scripts/webgpu/ring21-lod.mjs"
---

# Ring Terra Novy nad Planetą 21

> Reguła obszaru. Zasady przekrojowe i indeks reguł: `AGENTS.md`. Stocznia R01, megastacja C i wspólny odcinek przy Ziemi: reguła `stocznia-ringu`. Planeta 21 i lot planetarny: `naped-gry`. Kamera w ringu: `kamera`.

## Podejścia, bramy, miasto i montaż

F2 → Planeta 21 → Terra Nova · ring 350 km nad Planetą 21 → Zastosuj. Po starcie F2 pozwala zmieniać podejście, a F9 je powtarza. `podejscieC.planeta21` trzyma ten wybór osobno od ziemskiego. Bezpośrednie podejście z kosmosu otwiera `/gra.html?planeta21=ring&podejscieC=BRAMA`. Niezależny start `orbita` zachowuje lot planetarny.

- `BRAMA` i `WLOTNOC` ustawiają Atlasa na osi bramy G po dziennej i nocnej stronie. W przyspiesza. Na podwójnym czerwonym pasie dołożyć S, po zatrzymaniu puścić oba klawisze. Na turkusowym obrócić statek w kanale. Nad G0001 tablice wskazują w lewo R01 (A), w prawo H02 (D). Puścić obrót kilkanaście stopni przed wyrównaniem z kanałem. `REDA` pokazuje molo z boku, `SLUZA` startuje między terminalami, a `TRANSFER` patrzy od strony kanału.
- Znaki hamowania zależą od prędkości zbliżania i położenia wobec osi wlotu. `BRAMA`, `SLUZA` i `WLOTNOC` prowadzą kamerę za rufą aż do ręcznej zmiany kadru. Obrót i hamowanie statku pozostają po stronie gracza.
- `bramy21.js` wyznacza 952 węzły G na całym obwodzie. Każdy zajmuje trzy sąsiednie przęsła. Wymiary wolnego przejścia to 3840 × 1705 m. Środek przeznaczony jest dla gracza. Fracht i promy wchodzą po prawej przy cyjanowych światłach i skręcają ku malejącemu kilometrażowi. Bursztyn wskazuje wylot. Cztery boczne kursy obsługują osiem wnęk poniżej osi Atlasa. `tabliceBram21.js` nadaje numery w obu kierunkach. `Portal`, `Przelot` i `Odprawa` mają własne adresy montażowe. `Pylon-M` pod pomostem zastępuje wysoką głowicę. Bramy C01–C03 zachowują własne położenia.
- `MAGISTRALA` prowadzi od R01 pod dworcem do M03 i C01. `CIEN` wyprowadza z dnia w cień planety. `NOC` wybiera czynne doki blisko środka zaćmienia. `STANOWISKO` pokazuje duży frachtowiec na pochylni. `PRZELADUNEK` ma oddzielną jednostkę M03 ze sprzęgiem i ruchomą suwnicą.
- `DZIELNICA` pokazuje zawinięte miasto, `PANORAMA` otwarty brzeg, `KORONA`, `BULWAR` i `LOGGIA` kolejne poziomy nadwieszonego dachu. Detal kanału oglądamy w `OGRODY`, `WIECZOR` i `DEPTAK`. Wewnątrz są jeszcze `DWORZEC`, `ALEJA`, `AUTOSTRADA`, `ULICE` i `CENTRUM`.
- Jednostka to metr. Na planecie z ziarnem 21 promień wynosi 5675 km, promień osi 6025 km, szerokość kanału 3080 m, długość Atlasa 1698 m. Kąt w `orbita21.js` maleje w kierunku lotu. Rozmieszczenie portów, nawierzchnia, pojazdy i gracz wymagają tego samego znaku. `lukTN.js` zmienia krzywiznę R01 z rzeczywistych metrów starego łuku. Nie skalować doku razem z planetą.
- `dzielnice21.js` definiuje przekrój rozwinięty do 18 432 m, łuk 90°, ścianę i dach. Zmienna krzywizna zespołów daje miasta otwarte, tarasowe i pełne. Plan ulic długości 36 864 m powstaje w `scripts/terra-nova-orbita.mjs` z istniejącego planera Terra Novy. Jest powtarzany po całkowitej liczbie okresów. Każda kopia ma własne adresy. `metropolia21.js` obsługuje LOD przy kamerze, a `nawierzchnia21.js` dalszą panoramę. Geometrię obiektów dostarczają modele TN2 i moduły z Blendera. Dwanaście wież ma sześć obrysów wysokości i cztery strefy występowania.
- `r01-burta.py` buduje kil i magistralę nad nim. W całym zasięgu przęseł (`ZASIEG_PRZESEL`) bateria radiatorów ma wspólne mocowanie `zasilanie` w obu poziomach szczegółowości. Trzy przęsła wlotu i bryły portów zachowują własne pokrycie. Pod bramą G zostaje kil. Test `r01Montaz` sprawdza widoczność obu wieńców i przekrój ściany promieniami.
- Z lotu orbitalnego widać dwie najwyższe pierzeje (169 i 203,5 m). Poza zasięgiem modeli pośrednich `metropolia21.js` przekazuje ich obrysy z Blendera do wspólnej partii dalekich fasad. `nawierzchnia21.js` odtwarza ciągi świateł arterii z kanału B planu. Obraz korzysta z istniejącej mapy i istniejącego bufora instancji.
- `ruchUlic21.js` i `transport21.js` korzystają z punktów i wysokości tych samych ulic. Na jeden okres przypadają 22 postoje ekspresu. Druga linia biegnie nad oranżeriami. Przy kamerze pojazdy zmieniają sylwetki na modele taksówki, autobusu i furgonu. `piesi21.js` obsługuje chodniki i promenady. `ruchPromow21.js` i `tabor21.js` dodają promy oraz frachtowce w metrach ich modeli GLB. Ruch odtwarza widok miasta. Brak rezerwacji NPC, ekonomii i obsługi kolizji z zabudową.
- Podejście `ALEJA` pokazuje światła przy dworcu. W planie miasta 27 skrzyżowań ma po cztery sygnalizatory. Okres trwa 32 s. Auta zatrzymują się przed przejściem, a piesi na szerokich arteriach pokonują dwie jezdnie z postojem na wysepce. Ruch jest liczony z czasu i geometrii trasy. Nie wymaga osobnego ciała fizycznego dla każdego przechodnia.
- `montazOrbity21` wiąże sektor i miejsce lub numer powtórzenia i parcelę. W LOD zmienia się siatka, adres pozostaje. `montazTN.js` wydziela jedną część ze wspólnej geometrii przez indeksy, `szablonyTN.js` buduje na żądanie próbny graf fizyki na CPU. Kody i położenia sadzonek są w manifestach. To przygotowanie do destrukcji. Ostrzał nie uruchamia jeszcze symulacji ringu.

Po zmianach modeli generować razem GLB i manifest. Dla samych zmian układu ulic wystarczy polecenie Node. Nazwy części i zakresy indeksów weryfikują testy.

```text
blender -b --factory-startup --threads 1 --python-exit-code 1 --python scripts/blender/r01-orbita.py -- assets/terra-nova/orbita-21.glb --montaz assets/terra-nova/orbita-21.montaz.json
blender -b --factory-startup --threads 1 --python-exit-code 1 --python scripts/blender/porty-ringu-c.py -- assets/porty-c.glb --montaz assets/terra-nova/porty-c.montaz.json
node scripts/terra-nova-orbita.mjs
node --test --test-concurrency=1 tests/orbita21.test.mjs tests/r01Dzielnice.test.mjs tests/r01Montaz.test.mjs tests/r01Bramy.test.mjs
```

## Światło ringu

Plan etapów (odbicia, cienie z kaskadami, łączenie klatek, odsiew na karcie, grupy trójkątów): `docs/nowa-gra/PLAN-swiatlo-ringu-2026-12-22.md`. Etap 1 jest w grze pod F2 → „Światło ringu” (nowe / dawne). Przełącznik czeka na ocenę użytkownika, potem wpis i bramki znikają.

- WSPÓLNY MODUŁ `src/3d/ringStocznia/swiatloRingu.js`. Materiał podaje normalną i miejsce, a natężenie liczą `walka(N, rel)` (wybuchy, strzały, reflektory okrętów z `Core3D.fx.grid`) i `latarnie(…)`. Nowe źródło światła dopisuj tam, nie w materiałach. Nowy materiał ringu woła `swiatloRingu()` przy tworzeniu i dodaje `walka` do natężenia. `ustawSiatkeRingu` idzie przed budową materiałów, `ustawLatarnieRingu` zaraz po wczytaniu planu.
- LATARNIE (`src/game/ringStocznia/lampyUlic21.js`): ok. 65 tys. na okres planu, listy na komórkę 64 m, budowane raz przy wczytaniu. Rozstaw powtarza warunki partii „Latarnie” z `transport21.js`, więc zmieniaj oba miejsca razem. Od 1–1,5 km od oka listę zastępuje średnia kanału B planu. `POSWIATA_ULICY` podaje `node scripts/ring21-latarnie.mjs` po każdej zmianie wzoru `LATARNIA`. Nawierzchnia i jezdnie mają plamy latarni wypieczone i listy nie czytają.
- RAMKA ŚWIATEŁ (`obejmijSwiatla`). Komórka siatki gry to słup w pionie, więc bez ramki miasto pod okrętem przegląda wszystkie jego lampy.
- OSIE DZIAŁKI. W planie oś X to (cos, sin), a oś Y (sin, −cos). Odwrotny znak przy Y czyta mapę wysokości z lustrzanego odbicia domu.
- PUNKT POD GRUNTEM. Podpory tarasu schodzą setki metrów poniżej zera, więc wzór z `exp(−h)` bierze `max(0, h)`. Bez tego wychodzi nieskończoność i bloom zalewa kadr bielą.
- Sprawdzenie: `node scripts/webgpu/ring21-swiatlo.mjs [--podejscia CENTRUM,ALEJA]` (zrzuty dawne / nowe / z błyskami, czas karty członów na zmianę, wykrywanie bieli) i `tests/ring21Swiatlo.test.mjs`.
- BRAKI: dalekie bryły domów (`sylwety21.js`) nie reagują na wybuchy, światło walki przechodzi przez budynki (cienie to etap 3).

## Wydajność i zasięg rysowania

Zgłoszenie użytkownika 2026-12-20: „optymalizacja nowego ringu bez utraty jakości”, „patrząc przed siebie widzę, że droga (ta wklęsła) jest czarna”.

- BUFORY BEZ `DynamicDrawUsage`. Partie miasta (`partia21`), przęsła, tablice bram, tabor i nawierzchnia wysyłają na kartę tylko zapisany zakres (`zbierzZakres` z `src/3d/zakresyWysylki.js`) albo cały atrybut po `needsUpdate`. `DynamicDrawUsage` w three r183 wysyła bufor w całości przy każdym rysunku. Sama partia dalekiej zabudowy (142 tys. miejsc) to 6,8 MB na klatkę. Nowa partia ringu powstaje przez `partia21` i `wyslij`, bez `setUsage`.
- RUCH ULICZNY. `transport21.ruch` liczy pełną ramę pojazdu (`rama.punkt`) dopiero po odsiewie kulą odcinka drogi (`odcinekPoza`: zasięg pasa i stożek widoku powiększony o promień kuli). Kule odcinków czekają w pamięci na trzy okresy planu i są ważne do zmiany początku ramy (`rama.wersja`). `odMiasta` (odległość oka od bryły miasta w przekroju ringu) pomija pasy o mniejszym zasięgu. Nowy pojazd na odcinku drogi przechodzi przez ten sam odsiew.
- PRZEBUDOWA LIST MIASTA. Działki i drogi komórki stoją w kolejności od najdalej widocznych (`dzialki`, `zasiegDzialki`, `zasiegDrogi21`), a pętle kończą komórkę na pierwszej pozycji spoza zasięgu. Próg widoczności działki albo drogi zmieniaj w tych funkcjach. Próg wpisany tylko w pętli rozjedzie się z kolejnością i utnie widoczne obiekty.
- PRZEBUDOWA W PORCJACH (decyzja użytkownika 2026-12-21: „Rozłóż przebudowę”). Wypisanie list miasta to 4–6 ms co 183 m lotu i przy obrocie kamery ponad próg. `metropolia21.js: przebudowa` jest generatorem i oddaje sterowanie między porcjami (16 komórek planu, dwa kroki artykulacji na okres, 96 wierszy nawierzchni), a `pozycja` ciągnie go co klatkę w budżecie czasu, co najmniej jeden krok na klatkę. Siatki stałe rysują w tym czasie poprzedni stan: licznik instancji, położenie siatki i wysyłka na kartę zmieniają się dopiero w zatwierdzeniu. Ruch co klatkę czyta zatwierdzone komplety list (`boczne` w `transport21.js`, chodniki i przejścia w `piesi21.js` — po dwa bufory zamieniane przez `zatwierdz`), a przy zmianie początku ramy `przesun` przesuwa komplet czynny o różnicę. Klatka z wysyłką buforów nie dostaje innych porcji (`yield true`). Pierwsza budowa, skok oka ponad 2 km i wywołanie bez budżetu (testy, narzędzia) idą naraz. Przebudowa w toku kończy się od razu także wtedy, gdy kamera obróci się od jej startu o ok. 5° (stary stan przestaje pokrywać kadr: zapas stożka 0,24 rad minus 8,5° progu) albo oko odjedzie o 250 m.
  - `yield` stoi tylko tam, gdzie żadna zmienna robocza (`poz`, `kafel`, `a` / `b` / `p` transportu) nie jest w użyciu. Nowy etap przebudowy z własnym stanem roboczym idzie w jednym kroku. Lista albo tablica czytana co klatkę przez ruch, a pisana w przebudowie, dostaje drugi komplet i zamianę w `zatwierdz`. Odczyt w ruchu z tablicy siatki stałej (`p.d`, `p.n`) trafia w dane w połowie zapisu.
  - Budżet liczy klej strony (`src/gra/stocznia/modul.js: budzetPorcji`): takt − czas od znacznika rAF − ruch uliczny − reszta klatki (średnia + 1,5 odchylenia) − 0,5 ms, w granicach 5–25% taktu i najwyżej 3 ms (dolna granica kończy przebudowę w ok. 25 klatkach także przy spóźnionych klatkach). Przebudowa rusza na początku klatki (`poKamerze`), reszta gry i rysunek idą po niej, więc sztywny budżet przepychał klatki za takt 240 Hz. Narzędzia wyłączają porcje przez `__gra.stocznia.porcje(false)`.
- NAWIERZCHNIA (`nawierzchnia21.js`). Wiersze przy oku są gęste i względne (do 57 sektorów). Dalej stoją na bezwzględnej siatce numerów sektorów: co 3 do 177, co 6 do 357, co 12 do 717, co 24 do 2205 sektorów (4170 km, za tarczę planety), z własnymi wierszami na granicach portów. Przekrój wiersza (kąt, zgięcie tarasu, pasaże, y i z kolumn) czeka w pamięci po kluczu położenia. Zmiana sektora przepisuje liczby z nowym początkiem i liczy tylko nowe wiersze. Powyżej ~300 km poziom mipmap dalekiej panoramy rośnie z odległością.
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
- ZNANE. Klatka z wysyłką buforów po przebudowie (listy ok. 2 MB, nawierzchnia po zmianie sektora ok. 5 MB) nadal bywa dłuższa o 1–2 ms. Zwykła klatka zajmuje 2–4 ms procesora, więc przy 240 Hz zapas jest mały: ruch uliczny to z tego ok. 1 ms. Pojazd jest liczony co klatkę także wtedy, gdy stoi poza zasięgiem wzdłuż ringu (0,6–0,9 ms na klatkę przy pełnym mieście). Cień planety na dalekiej części ringu zależy od `zasiegKadru` cienia ciał: z dziennej strony ring za terminatorem rysuje się oświetlony.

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
