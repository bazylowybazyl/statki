---
paths:
  - "src/game/miastoB/**"
  - "src/3d/miastoB/**"
  - "src/gra/miastoB/**"
  - "scripts/blender/tor21/miasto-b/**"
  - "scripts/blender/tor21/koncepcje/miasto-rozrywki/**"
  - "assets/terra-nova/miasto-b/**"
  - "scripts/miasto-b-osiedla.mjs"
  - "scripts/miasto-b-bryly.mjs"
  - "scripts/miasto-b-ulice.mjs"
  - "scripts/miastoB-*.mjs"
  - "scripts/miasto-b/*.mjs"
  - "scripts/webgpu/miasto-b-podglad.mjs"
  - "dema/miasto-b.*"
  - "scripts/webgpu/miasto-b.mjs"
  - "tests/miastoB*.test.mjs"
  - "tests/helpers/miastoB.mjs"
---

# Miasto rozrywki „Palma Nova” na ringu Terra Novy

> Reguła obszaru. Zasady przekrojowe i indeks reguł: `AGENTS.md`. Projekt (układ, wymiary, budżet): `docs/nowa-gra/KONTRAKT-miasto-rozrywki.md`,
> wygląd: `STYL-miasto-rozrywki.md`, umowa między plikami w grze: `KONTRAKT-miasto-rozrywki-w-grze.md`. Ring: `ring-terra-nova-21`, tor: `tor-ringu`.

## Co ma gracz

- F2 → „Miasto rozrywki” (`miastoRozrywki`, przeładowuje grę): Palma Nova (domyślnie) albo dawne miasto. TYMCZASOWY: czeka na ocenę użytkownika,
  potem miasto zostaje w ringu na stałe, a przełącznik i gałąź „dawne” znikają.
- Miejsca startu na liście „Podejście do ringu”: „Palma Nova: wyjazd z rampy” (`PALMA`, x = 0) i „Palma Nova: nad laguną” (`LAGUNA`).
- Okręt wlatuje w Zapadlisko i nad lagunę. Pole miasta trzyma go nad wodą i z dala od murów, jacht siada na wodzie.

## Osie i układ

- PLAN (x, g, h): x od Korony w kierunku lotu, g od kanału w głąb, h nad tarasem. Jest LEWOSKRĘTNY. RAMA MIASTA (X lot, Y kosmos, Z góra) jest
  prawoskrętna i w niej stoją siatki. Przeliczenia tylko przez `uklad.js` (`rama`, `zRamy`, `naRing`, `naPlan`) i `ramaB.js` w shaderze.
- Całe miasto przesuwa się tak, żeby ujście Zapadliska trafiło w połowę przęsła 1009: −86 m nad Planetą 21, +480 m nad Ziemią. Liczba
  „x” w kodzie to zawsze plan, nigdy łuk ringu.
- KRZYWIZNA: 30 m na końcach miasta. Egzemplarz stawia procesor (`uklad.rama`), długa siatka woła `zagnij` w `positionNode`.
- DANE powstają z projektu, nikt nie przepisuje liczb ręcznie: `python scripts/blender/tor21/miasto-b/uklad_gry.py` → `uklad.json`,
  `uklad-mapy.bin` (raster 20 m: brzeg, grunt, numer lustra). Po zmianie planera Terra Novy: `node scripts/miasto-b-osiedla.mjs`.
- WODA: `uklad.woda.poziom(x, g)` to jedyna odpowiedź na pytanie „czy tu jest woda i jak wysoko” (obraz, plusk, zderzenia).

## Wycięcia w ringu

- `orbita.miastoB` istnieje tylko z miastem i powstaje PRZED budową ringu (`stanMiasta.js: otworzMiasto`, woła je moduł stoczni). Bez niego
  ring jest bit w bit dawny: sprawdza to `node scripts/ring21-odcisk.mjs` (ma dać 0 różnic).
- NOWA PARTIA RINGU pyta tak samo jak o porty: `wPorcie21(o, luk, t, r)` (domy, ulice, auta; t ≤ 0 to pas pasażu przy kanale) i
  `montaz.obecny(adres)` (żebra, pasaż, ogrody). Oba wiedzą o mieście. Rzecz na dachu tarasu pyta tylko o przerwę toru: dach nad miastem zostaje.
- GRANICA (`granica.js`): dawne miasto znika tam, gdzie nowy grunt leży nad płytą tarasu. Raster ze znakiem w rozwinięciu tarasu, więc przecięty
  budynek znika w całości. Osiedle i pałac przy bulwarze (`osiedla.json`) zostają albo znikają całe (`zmiany`): osiedle na ścianie
  znika i zostawia nad wzgórzami goły skrawek płyty.
- PŁYTA TARASU (`nawierzchnia21.js`) nie ma płatów pod miastem do 177 sektorów od oka. Dalej wraca cała, dlatego klej chowa wtedy grupę miasta:
  zmieniaj oba progi razem.
- KADŁUB (`kadlubUjscia.js`): pół elipsa wycięta z gotowej siatki, więc działa z przerwą na tor i bez niej. Podkład stoi 14 m za murami i 8 m pod
  półkami: żaden model nie może liczyć na to, że go nie ma. Szczelinę między płytami kanału a wodą dna zamyka próg portu (`PROG_PORTU`).
- GRANICA MA BULWAR: `przytnijGrunt` (`morzeDane.js`) zostawia pas plaży i zieleni (`BULWAR_GRANICY`) między laguną a dawnym miastem, bo jego płyta i
  pałac wisiałyby nad wodą. Łódź, której tor tam wypada, nie powstaje (`zestawListy.js`). Skrawki dawnej płyty bez budynków porasta las (`skrawki.js`).
- PŁAT PŁYTY znika, gdy leży w mieście CAŁY (`calyWSrodku` dzieli go na ćwiartki): same rogi przepuszczały cypel pałacu.
- PASAŻ przy kanale: na przęsłach 1004–1006 zostaje jego przód do linii grobli, na 1011 odcinek w ramie bastionu (`pasazPrzyB.js`, te same modele
  przycięte płaszczyznami). Goła ściana podkładu w tym miejscu świeciła na niebiesko od lamp kanału, więc nie zastępuj nią pasażu.
- Żebra: od strony miasta znikają na przęsłach 1008–1010, na 1007 i 1011 to, które wchodzi w otwór, a z modelami bastionów oba. Zostaje po nich
  płyta dna (`PasDna`).

## Klej i części obrazu

- `src/gra/miastoB/modul.js` wczytuje części z listy `CZESCI` przez `import.meta.glob`, więc brak pliku nic nie psuje, a błąd jednej wyłącza tylko ją.
  Kształt części i wspólne uniformy `W`: umowa w grze. Część nie dodaje nic do sceny i nie rejestruje rozgrzewki.
- Warunek `import.meta.glob ? … : …` w przeglądarce jest zawsze fałszem (Vite podmienia tylko wywołanie). Zostaje `try`.
- Zasięg zwykłej części to 60 km od miasta, morza i gruntu bez granicy.
- POD KANAŁEM miasto jest schowane i nic nie liczy: w szybkim tunelu toru (`podMiastem`) oraz w nawie i na początku rampy (`POD_KANALEM`, oko na platformie niżej niż −2400 m).
  Przy tej prędkości listy budowałyby się co klatkę, a widać je dopiero z rampy.
- NOC w grze nad tym miejscem nie zapada (ring stoi względem Słońca). Do oceny świateł: `__gra.miastoB.noc(true)`, zasłania Słońce ciemną kulą.

## Morze, plaże, marina

- GRUNT (`grunt.js`) to kafle z map 20 m i siatka stała (mury, lustra, skrawki). Plac Mariny Zero układa `marina.js` (mozaika, ogrody, baseny), jeden
  wzór dla barwy gruntu i drzew. Parasole: do 330–400 m od oka modele (`parasole.js`), dalej rysunek na piasku z tych samych losów.
- ATOLE: kępy palm dopisuje do kanału wzgórz `morzeTekstury.js: kepyAtoli` (raster zna tam sam piasek), shadery nic o atolach nie wiedzą.
- KASKADA na półkach Zapadliska biegnie po promieniu elipsy przy kącie Kurtyny, tak jak mosty i wolny pas między domami. Ten sam wzór ma koryto w modelu
  (`zapadlisko/kurtyna.py: koryto`) i tor wody (`morze/wypiek.py: kaskada`), a woda spada dopiero za gzymsem, który wystaje 118 m przed mur.
- STOPA PRZELEWU (`wodospady.js: stopa`): tor wody przez lico liścia płynie często jeszcze 30 m po lustrze, więc piana, bryzgi i mgła liczą się od miejsca uderzenia, nie od końca toru.
- OGRÓD PIERWSZEGO PIĘTRA LIŚCIA zaczyna się pod pniem palmy. Wszystko, co wystaje nad jego kanał (murek brzegu, drzewa, ozdoby), przycina się do krawędzi pnia (`palma/grunt.py: poza_pniem`).
- ROGI PODŁÓG ŚWIETLNYCH przy trawie i grobli są łukami (`podlogi_dane.py: _luk`). Podłoga opery jest na to za wąska i zostaje przy zwykłej krawędzi.
- LOS Z VARYINGU: wierzchołek stawia go na stopniu (1/2048), fragment do niego zaokrągla. Interpolacja zmienia ostatni bit co piksel i okna „sypią kropkami”;
  samo zaokrąglenie we fragmencie zawodzi przy losie w połowie stopnia.
- OBRÓT WPISANY LICZBAMI: sinus licz z cosinusa. Przy ,82 i ,57 punkty 11 km od początku układu wracały 30 m obok.
- SIATKA BEZ INDEKSU rysuje najwyżej `position.count` wierzchołków. Rysunek z samego `vertexIndex` musi mieć `position` pełnej długości: drzewa gruntu
  były w grze niewidoczne, choć podgląd na procesorze je rysował.

## Źródło Welonu (tylko nad dużą Ziemią)

- NAD ZIEMIĄ miasto nie ma dachu, z którego spadał wodospad, więc Welon ma własne źródło za granią wzgórz: dwie pompy w kształcie muszli, dwa ramiona ze
  słupem wody i obręczami wirników, misa na h 5050. Z jej wargi woda spada dokładnie na dawną stopę. Nad Planetą 21 dach stoi, źródła nie ma, a woda jest
  bit w bit dawna. Rozstrzyga `maZrodloWelonu(orbita)` (`src/game/miastoB/welon.js`): każde miejsce, które bierze modele miasta, odrzuca bez niej `welon_*`.
- CO CZYM JEST: pompa zbiera wodę ze zbiornika na pokładzie i wyrzuca ją stycznie w ramię, obręcze pchają słup do góry, listwy na burtach chłodzą ich silniki.
  Okna ma jedna mała sterownia. Obrót całości (−34°, oś palmy) ustawia ją przodem do okrętu, który nadlatuje kanałem: prosto w poprzek ringu jedno ramię
  chowało się za wodą.
- KSZTAŁT liczy `scripts/blender/tor21/miasto-b/welon/ksztalt.py` (czysty numpy, ten sam dla Blendera i gry). Po zmianie: `zestaw.py zapisz` (→ `welon.json`:
  tory wody, wirniki, kapsuły), `eksport.py welon`, `miasto-b-bryly.mjs`, `kolizje21-miasto.mjs rozrywka`, `kadr-ringu-dane.mjs`. Render na tle prawdziwego
  miasta: `kontekst.mjs`, potem `podglad.py` (kilkanaście sekund na kadr).
- MIARA DROGI: krótszy Welon dostaje tę samą długość 5780 m w atrybucie `s`, dlatego strugi, pył i mgła u stopy są takie same jak nad Planetą 21. Skrócenie toru bez
  tego przeliczenia kończy wodę w połowie mgły.
- SŁUP WODY w ramieniu to materiał Kurtyny z czasem lotu rosnącym ku górze: strugi same wędrują w stronę misy. Nie dokłada rysunku ani pipeline'u.
- WARGA MISY leży niżej niż lustro tylko pośrodku. Tor wody musi najpierw wyjść przed jej lico (20 m), inaczej pierwsze sto metrów Welonu chowa się w misie.
- Z DALEKA (od 60 km) znikają bryły miasta, a woda laguny nie. Nad Ziemią spadająca woda gaśnie razem z nimi (`welonBezMisy`), inaczej Welon wisiałby sam.
- WIRNIKI stoją na liście ruchomych (`utworzWirniki`, `ruchome.js`). Lewa pompa ma własny, odbity model, bo łopatki muszą patrzeć w stronę obrotu.
- ZDERZENIA: siatka `DAL_B` jest wspólna dla obu planet i źródła nie zna, pyta o nie osobno `doZrodla` w `rozrywka21.js`. Kamera ma kapsuły (`utworzOdZrodla`).
  Pole lotu `bryly.bin` (tylko przy wyłączonych kolizjach) źródła nie zna.
- Test: `node --test tests/miastoBWelon.test.mjs`. Podgląd bez karty: `morze-podglad.mjs` rysuje Ziemię, `planeta=p21` Planetę 21.

## Odbicia, noc i łuna podłóg

- ODBICIA miasta w lagunie (`morzeSylwety.js` → `morzeOdbicia.js`): strona rzutuje przy wczytaniu modele zestawu, ekrany, belkę kolejki i wzgórza na mapę słupów
  „od–do” (oczko 16 m, ok. 1,3 s pod kurtyną), a piksel wody idzie po niej promieniem odbitym. Drugiego rysunku sceny nie ma. Nowy nieruchomy model
  odbija się sam. Jedno oczko ma jeden słup: most nad budynkiem przegrywa z budynkiem. Rzeczy w ruchu się nie odbijają, poza żarem za składami (faza z rozkładu).
- ŻAR ZA SKŁADEM w odbiciu to chwila przejazdu z mapy wobec zegara. Oczko, w którym jest sama belka, zawsze wisi, także nisko nad wodą; jako słup stojący w wodzie
  dawało mur z ostrym końcem. Test porównuje fazę z rozkładem na całej trasie: nieliczba w mapie bajtowej staje się zerem i nikt jej nie zgłasza.
- Gęstość słupa to grubość optyczna na 16 m drogi, dlatego mipmapy są zwykłymi średnimi. Czwarta liczba
  to metry do najbliższej przeszkody: promień skacze przez pustą wodę prosto w przeszkodę (stały krok omijał cienką belkę co drugi raz). Za mało kroków
  (`ODBICIE.krokow`) gubi dalekie wieże, nie bliskie. Odczyt wprost z poziomu mapy (`level`) jest tańszy niż próbka z gradientem i anizotropią, a wygląda tak samo.
- KOSZT całego etapu na karcie: średnio +0,25 ms (RTX 5080, 1920 × 1080), w parku ok. +0,4; prawie wszystko to promień odbity. Pamięć karty +39 MB.
- `WODA.sufit` (40%) zostaje: niebo jest czarne i mocniejsze odbicie zabiera wodzie barwę. Mocniej widać samo miasto przez `ODBICIE.moc`.
- HOLOGRAMY i Welon odbijają się osobno, jako słupy światła (`utworzSwiatlaPowietrza`), z pola `odbicia` części „hologramy”.
- ŁUNA PODŁÓG I EKRANÓW (`lunaMiasta(W)(P, N)`) kładzie barwę „disco podłóg” na ścianach zestawu, na gruncie i na wielkiej kolejce. Tekstura jest jedna na stronę i pusta, dopóki nie
  wypełni jej laguna, bo materiał zestawu powstaje wcześniej. Średnie barwy obrazów: `SREDNIE_PODLOG`, pilnuje ich test.
- NOC NA WZGÓRZACH: `morzeSwiatlaWzgorz.js` prowadzi serpentyny po stoku (latarnie, domki, tarasy, maszty, lampy atoli). Te same miejsca idą do mapy, z której las
  bierze poświatę. W dzień rysunek jest schowany.
- PODGLĄD tych rzeczy bez karty: `node scripts/miasto-b/morze-podglad.mjs laguna,park noc=2 zestaw=1` albo własny kadr `"nazwa=x,g,h:x,g,h:kąt"` (15–30 s na kadr).

## Pamięć strony

- V8 liczy tablice i obrazy, które three trzyma po wysyłce. Przy 3,0–3,3 GB gra stała pod jego pułapem i odśmiecała bez przerwy (co kilkanaście klatek 12 ms zamiast 4).
  Dziś po starcie to ok. 1,5 GB (`docs/nowa-gra/PAMIEC-strony-2026-12-24.md`). `modul.js: zwolnijKopie` oddaje kopie części miasta: część ma metodę
  `zwolnij(renderer)` → bajty. Kto później czyta te tablice, dostaje pustą. Zwalnianie nie zależy od widoczności miasta.
- RESZTA GRY: `src/gra/pamiec.js` (spis nieruchomych siatek ringu i Ziemi, dworce, tor), okręty `SwiatOkretow3D.poWczytaniu`, wspólne funkcje `src/3d/tsl/kopiaCpu.js`.
  Siatki portu R01 zostawiają pozycje i indeksy, bo cień architektury liczy się od nowa po zmianie kierunku światła Słońca.
- OBRAZKI DRZEW są jedne na stronę (`obrazkiDrzew21`): tor, dworce, grunt i modele miasta. `dispose()` modułu ich nie zabiera.
- Jeden bufor wierzchołków = jeden `InterleavedBuffer`. Drugi widok tej samej pamięci (bajty obok słów) to na karcie druga kopia.
- Sprawdzenie: `node scripts/webgpu/pamiec-strony.mjs` (`stan`, `spis`, `gc s`, `slad s`, `jazda`, `migawka` do `scripts/webgpu/sterta-tablice.mjs`). `gc` ma dać
  najwyżej 1–2 `MajorGC` na 3 s i mierzy się PRZED migawką: po niej V8 śledzi obiekty i odśmieca wolniej. W sesji miasta: `gc x s`, `sterta x s`, `profil x s`.
- NOWE ZWOLNIENIE sprawdza się na obrazie: `przeladuj`, `kadry po`, `przeladuj !kopie`, `kadry przed` (ten sam kod bez oddawania). Różnić się może tylko to, co się rusza;
  jeden z kadrów zmienia kierunek światła Słońca, bo po nim liczą się od nowa cienie z siatek na stronie.

## Zestaw modeli (budowle, Koło, Zapadlisko, palma, podpory, łodzie)

- DROGA MODELU: `scripts/blender/tor21/miasto-b/<część>/zestaw.py` (czysty numpy) → `python …/miasto-b/eksport.py [część]` → `scripts/miastoB-gry.mjs`
  → `assets/terra-nova/miasto-b/miasto-b.json` i `<część>.bin`. Plików zestawu nie poprawia się ręcznie. Umowa z polami: `KONTRAKT-miasto-rozrywki-w-grze.md`, „Zestaw”.
- TRZY RYSUNKI na wszystko (`src/3d/miastoB/zestaw.js`): bryły, bryły w pasie progu, szkło. Wszystkie siatki leżą w jednym buforze, a każda para
  (model, poziom) to rekord `drawIndexedIndirect` z `firstInstance` = początek jego kawałka listy. Nowy model nie dokłada rysunku ani materiału.
- LISTY (`zestawListy.js`, czyste) przebudowują się co 45 m lotu, 3° obrotu albo 6 s ruchu statków, ok. 0,5 ms. Na postoju nic się nie liczy. Próg
  poziomu to odległość od KULI egzemplarza; ten sam wzór ma shader (`zanik`), więc zmieniaj `PAS` tylko razem. `JAKOSC.progi` przesuwa wszystkie progi naraz.
- MATERIAŁ (`zestawMaterial.js`) jest jeden, bez tekstur poza mapą cienia. Kody powierzchni w alfie jak na torze plus 0,50 / 0,52 / 0,88 / 0,475. Okna 0,35
  mają pokoje liczone wzorem: z bliska wnęki, dalej bloki 13,5 × 7 m, na końcu średnia. Strojenie dnia i nocy: `WYGLAD`.
- ZWROTY ŚCIAN: gra rysuje jedną stronę. Eksport dokłada tył pojedynczym arkuszom, a o bryle otwartej z natury część mówi `otwarte: True`. Ostrzeżenie „od tyłu” oznacza dziurę.
- DRZEWA MODELI (`zestawDrzewa.js`): miejsca niosą modele (`opis['drzewa']`), jeden rysunek, spis widocznych powstaje razem z listami. Grunt sadzi `drzewaMorza.js`.
- ŚWIATŁO OD SPODU jest nad laguną turkusowe (`zWody`), a w Zapadlisku ciepłe (`zOtchlani`): pod brzuchami budowli są tam kamień i galerie. Turkus w otchłani robił z kielicha Przystani zielonkawy plastik.
- KĘPY: model z co najmniej 12 drzewami dostaje w poziomie 1 zielone bryły (`miastoB-gry.mjs: zKepami`), inaczej park znika z progiem drzew.
- ŁODZIE (`lodzie/zestaw.py`): tory płynących są rozłączne, regaty krążą szykiem wokół wspólnego środka, kotwice omijają tory i rzeczy innych części z ostatniego manifestu. Pilnuje tego test.
- PO EKSPORCIE puść `node scripts/miasto-b-bryly.mjs` (pole lotu czyta bryły z zestawu). Eksport podmienia pliki w całości, ale działająca gra trzyma stary zestaw do F5.
- CIEŃ SŁOŃCA miasta to jedna mapa 10 m na teksel (`cienMiastaB.js`), liczona na procesorze pod kurtyną z uproszczonych poziomów. Czyta ją każdy materiał
  miasta przez `cienMiasta(W)(p, n)` (dziewięć próbek, bez schodków na wodzie). Model z ruchem cienia nie rzuca. Po rozgrzewce mapa leży tylko na
  karcie, a na stronie zostają zwarte siatki cienia (24 MB): po zmianie F2 „Światło Słońca” liczy się od nowa i znów odchodzi (`tests/miastoBCien.test.mjs`).
- PODGLĄD BEZ KARTY: `node scripts/miastoB-podglad.mjs gra 1500 7500 --noc` (także `punkt`, `model`, `miara`). Piksele liczy prawdziwy WGSL przetłumaczony na JS,
  listy i poziomy daje kod gry; woda, grunt i kanał są umowne. Na karcie bez gry: `dema/miasto-b.html` i `node scripts/webgpu/miasto-b-podglad.mjs`.
- Test: `node --test tests/miastoBZestaw.test.mjs` (manifest, budżet, przejścia bez dziur, postój, cień, WGSL także policzony w JS, zero pipeline'ów w biegu).

## Hologramy, neony, ekrany

- TREŚĆ (hasła, barwy, neony, plansze, programy) jest w `src/data/reklamyMiastaB.js`; atlas liter i ikon składa się przy wczytaniu. Reklamy atrakcji, bez wojska i bez filmów (decyzja użytkownika).
- HOLOGRAMY (`hologramy*.js`): jedna siatka i jeden graf, dwa rysunki (wnętrza brył, potem przody), rekord pośredni na hologram, od najdalszego. Rodzaj wierzchołka wybiera ruch i obraz
  (`RODZAJ`). Ślad piksela liczy się z odległości, nie z pochodnych, więc wolno go czytać w gałęziach. Rysują się po wodzie i szkle (kolejność 3).
- JASNOŚĆ `WYGLAD_HOLO` jest strojona na karcie, w nocy niżej niż w dzień: powyżej ok. 0,95 poświata zalewa napisy bielą, czego podgląd na procesorze nie pokazuje.
- NAPISY skręcają ku oku, a kto patrzy z tyłu, widzi je odwrócone ku sobie. Tytuł znika poniżej ok. 5 pikseli wersalika, podpis poniżej 7. Pod wierszem leży miękka ciemna zasłona, bez niej litery giną na porcelanie.
- TARCZA w Kole ustępuje okrętowi gracza, nie kamerze.
- EKRANY (`ekranyMiasta.js`) biorą arkusze modeli (`opis['ekrany']`, U w metrach w stronę czytania, plan jest lewoskrętny). Ekran jest wbudowany: skrzynia albo wnęka w modelu, nigdy tablica na ścianie. Nowy potrzebuje wpisu w
  `PROGRAMY`, inaczej test go zgłasza. Model lustrzany ma własny arkusz (`kolo_obrecz.py: wstega(-1)`), bo odbity napis czytałoby się od tyłu. Wstęgi na czterech siodłach Koła widać z kanału i z laguny.
- NEONY półświatka wiszą na modułach `mur_neon_*`, więc idą za eksportem Zapadliska.
- Podgląd bez karty: `node scripts/miastoB-hologramy-rysunek.mjs punkt … --tlo=<zrzut> --ekrany`. Test: `tests/miastoBHologramy.test.mjs`.

## Zieleń, ludzie, ulice

- DZIELNICA OGRODÓW (`przejscie.js`) łączy dawne miasto z promenadą: aleje zaczynają się na końcach ulic ringu (`ulice-granicy.json`). Po zmianie planu ulic albo granicy: `node scripts/miasto-b-ulice.mjs`,
  po zmianie pałaców `node scripts/miasto-b-osiedla.mjs`. Domy dopisuje zestaw (`dopiszOgrody`), bez nowych modeli.
- PROMENADY i meble rozstawia `zycie.js` z rastra brzegu, raz przy wczytaniu laguny: linia idzie za zatoką, a zmiana projektu niczego nie psuje. Środek promenady jest pusty, jedzie nim kolejka alejowa.
- SZPALER NA PODŁODZE ŚWIETLNEJ (`SZPALERY_PODLOG`) bierze wysokość z wierzchołków podłogi: grunt leży pod nią 4 m niżej.
- LUDZIE (`tlum.js`): na posadzkach budowli stają sami, z kodu powierzchni (`ludzieNaTarasach`, gęstość w `GESTO`). Modele gry nie mają ludzi z klocków (`wypiek.py: bez_ludzi`), bo obok sylwetek wyglądali jak skrzynki.
- JEZDNIE są wstęgami (`uliceB.js`): linia malowana w rastrze 12 m rwie się w plamy. Kanał `plac` tekstury plaży mówi, gdzie nie rosną drzewa (od 64), nie stoją parasole (od 57) i leży kostka (od 110).
- DRZEWA OGRODÓW widać z kanału do 4,2 km, dżunglę do 2,6 km; bez tego ogrody są płaskimi zielonymi plamami.
- Podgląd bez karty: `node scripts/miasto-b/zielen-podglad.mjs promenada granica_wsch punkt:x,g,h:x,g,h:kąt:nazwa`. Test: `tests/miastoBZielen.test.mjs`.

## Park w ruchu i statki

- RUCHOME EGZEMPLARZE (`src/3d/miastoB/ruchome.js`): atrakcje parku, gondole i statki z rozkładu stoją w `dane` zestawu za nieruchomymi i mają własną listę, budowaną CO KLATKĘ
  (te same bufory, materiały i pipeline'y, najwyżej trzy rysunki). Lista przebudowywana co 6 s wpuszczała wagon do kadru z opóźnieniem. `egzemplarze` zestawu to tylko
  nieruchome: ruchomych nie ma w mapie cienia, w odbiciach wody ani w polu lotu.
- ROZKŁAD (`src/game/miastoB/ruch.js`, linie w `ruchPlan.js`): położenie statku to czysta funkcja czasu, więc ten sam wzór weźmie rdzeń do zderzeń. Ścieżka to postoje i loty po
  łamanej; prędkość liczy się z przyspieszenia, łuku i wznoszenia (tabela `STATKI`). Wszystkie okresy dzielą 40 minut, dlatego kontrola całego okresu jest pełnym dowodem.
- PO KAŻDEJ ZMIANIE linii, stanowiska, zestawu albo kolejki: `node scripts/miastoB-ruch.mjs` (minuta, bez karty): budowle, kolejka, gondole, łodzie, grunt, statki między sobą i pas gracza.
  Zmiana toru po wodzie: `--tory 1`, potem `eksport.py lodzie`, bo łodzie laguny go omijają. Nowe miejsce przystani albo stałego jachtu: `eksport.py ruch`.
- PAS GRACZA (|y| < 1100 w kanale) jest wolny. Statki lecą nad krawędzią kanału: liniowce h 432, jachty h 262, w obie strony osobno (`PAS_KANALU`). Do mariny wlatują pod łukiem „Tęczy”.
- MARINA: 23 jachty stoją zawsze (zwykłe egzemplarze z cieniem i odbiciem), dziesięć pływa z własnego stanowiska, trzy miejsca są puste. Prześwit do suwnic pomostu ma 2 m, więc jacht
  schodzi i wznosi się pionowo, a skręca dopiero 80 m wyżej (`nad`).
- LINIOWCE stoją burtą do kanału, między czołami pomostów „Manty” i groblą. Ustawione dziobem do terminalu, jak w projekcie, przecinały groblę.
- MODELE (`scripts/blender/tor21/miasto-b/ruch/zestaw.py`): jacht, liniowiec i prom to gotowe modele gry z `tor21-statki` w barwach kurortu. Poziom 2 jest skorupą liczoną z pełnego modelu, a poziom 1
  ma ciemny podkład: samo odchudzanie zostawiało czarne dziury między płytami.
- ŚWIATŁA, SMUGI, ŚLADY (`src/3d/miastoB/ruch.js`, dwa rysunki): smuga i kilwater idą prawdziwym torem statku sprzed chwili. CIEŃ statków w locie dokłada `ruchomeCien.js` w `cienMiasta`
  (siedem elipsoid), więc widzi go każdy materiał miasta. Jacht na postoju ma żar w dyszach (tak było w projekcie), liniowiec nocą galę: lampy na dachach kabin i sznur przez maszt.
- LICZBY W PĘTLI KLATKI chodzą przez tablice, nie przez argumenty: w V8 ułamek w argumencie nie wbudowanej funkcji jest nowym obiektem (było 40 kB śmieci na klatkę, jest 0,3).
- HOLOGRAMY: statki omijają napisy i bryły, a linia „Grot i Fok” leci środkiem tarczy w Kole (otwór ma promień 190 m). Pilnuje tego test, także po przestawieniu hologramu.
- Koszt (sesja z ruchem i bez niego, 1920 × 1080): karta 0,1–0,25 ms, procesor 0,14 ms na część i ok. 0,4 ms na całą klatkę, pamięć strony ok. 1 MB, na karcie 7 MB.
- Test: `node --test tests/miastoBRuch.test.mjs`. Podgląd z ruchem: `node scripts/miastoB-podglad.mjs punkt … --czas=362` (statki, światła i cień; piana bez szumu).

## Lot (`src/game/miastoB/lot.js`, worker)

- Z KOLIZJAMI W RINGU (F2, domyślnie; reguła `kolizje-ringu`) z tego pola zostaje poduszka nad wodą: duży okręt wisi 60 m nad lustrem, jacht siada na nim.
  Mury Zapadliska, półki, grunt i budowle są twarde (`bryly21/rozrywka21.js`), uderzenie gniecie kadłub, a AI i pociski je znają. Po zmianie zestawu puść też
  `node scripts/kolizje21-miasto.mjs rozrywka`. Punkty niżej o murach, gruncie i budowlach dotyczą wyłączonych kolizji.
- Pole ogranicza prędkość ZBLIŻANIA do wody, gruntu, półek i murów: dozwolona maleje jak √(2 · a · odstęp), więc okręt hamuje, a nie uderza.
  Prześwity i hamowania: `LOT_B`. Krok kosztuje ok. 20 µs. Na platformie toru i w skoku pole nie działa.
- BUDOWLE zna z pola odległości `bryly.bin` (oczko 64 m, bryły poziomu 2, bez rzeczy ruchomych i drobnych), a kadłub to rząd kul. Atlas mieści
  się w obręczy Koła, przez nią nie przelatuje. Po każdej zmianie zestawu: `node scripts/miasto-b-bryly.mjs`; stare pole gra wypisuje w konsoli.
- Przy mieście nie działa granica ±1000 m od płaszczyzny startu (dno Zapadliska leży na z −2570).
- Kamera w Zapadlisku idzie za rufą (`src/gra/miastoB/kadr.js`): widok z góry zasłaniałby pokład ringu. Ramię kończy się przed murem za okrętem,
  bo mury mają tylko lico od środka.
- CZEGO NIE MA: składy kolejki, gondole, łodzie i belka toru nie zatrzymują okrętu. Statki z rozkładu Palma Nova też nie: wzór ruchu jest gotowy (`utworzRuch`), rdzeń go jeszcze nie czyta.

## Jak sprawdzić

- `node --test tests/miastoBUklad.test.mjs tests/miastoBWyciecia.test.mjs tests/miastoBLot.test.mjs tests/miastoBKlej.test.mjs`.
- `node scripts/webgpu/miasto-b.mjs` — prawdziwa gra: osiem miejsc przelotu i ujęcia z projektu, dzień i noc, czas karty i procesora, pipeline'y,
  `--lot 30`, `--slad 1` (pierwszy przelot pod śladem Chrome: skąd najdłuższe klatki, `sladKlatek.mjs`), `--zejscie 1`, `--bez <część>`, `--wersje palma,dawne`, `--sesja 1` (poprawka w kodzie → `przeladuj` → nowe kadry w tym samym Chrome;
  `punkt nazwa x,g,h x,g,h` daje dowolny kadr). Sesja z dwiema wersjami czeka na `koniec` w KAŻDEJ i do tego czasu trzyma kolejkę Chrome.
  Skrypt najpierw przechodzi moduły przez Vite: przy zimnym cache strona dostaje dwa egzemplarze three i nie wstaje
  („Cannot read properties of null (reading 'If')”). Sam ten krok: `--graf 1`.
- Trójkąty z licznika three są zawyżone o cały bufor zestawu (rysunki pośrednie). Prawdziwe liczby podają części (`stan().czesci`).
- Koszt ze wszystkimi częściami (RTX 5080, 1920 × 1080): karta 1,65–2,55 ms w kanale wobec 1,45–1,5 z dawnym miastem, 2,6–2,7 nad Zapadliskiem, 3,6 tuż nad palmą („korona”),
  miasto 0,8–3,0 mln trójkątów (Zapadlisko 4,9), rysunki 160–195 wobec 165–175. Procesor ok. 1 ms więcej niż z dawnym miastem.
- LOT mierz na spokojnym komputerze i zawsze obok dawnego miasta: cudze testy w tle podnoszą p99 z 7 do 12 ms w obu wersjach. Przy 240 klatkach p99 robi odśmiecanie
  (ok. dwa małe na sekundę), a śmieci tworzy głównie wnętrze three, ok. 230 kB na klatkę.
