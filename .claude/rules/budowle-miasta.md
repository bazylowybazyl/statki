---
paths:
  - "scripts/blender/budowle-miasta/**"
  - "scripts/blender/budowle_osobne_tn.py"
  - "dema/budowa-miasta/ruchTn.js"
  - "src/game/cityBuilder/stanyBudowli.js"
  - "tests/ruchTn.test.mjs"
  - "tests/stanyBudowli.test.mjs"
  - "scripts/blender/miasto-rozrywka/**"
  - "dema/budowa-miasta/stadionTn.js"
  - "tests/rozrywkaModele.test.mjs"
  - "src/game/cityBuilder/mapaDachow.js"
  - "tests/mapaDachow.test.mjs"
  - "tests/stadionTn.test.mjs"
  - "dema/budowa-miasta/mebleUlicy3D.js"
  - "tests/mebleUlicy.test.mjs"
  - "src/game/cityBuilder/latarnieUlic.js"
  - "tests/latarnieUlic.test.mjs"
---

# Budowle osobne miasta: modele i ruch części

> Reguła obszaru. Zasady przekrojowe i indeks: `AGENTS.md`. Logika i katalog budowli: `gospodarka-miasta`, parki: `parki-miasta`, grunt i materiał
> strony: `grunt-miasta`, teren planety: `budowa-planeta`.

## Droga modelu

- Jeden skrypt = jedna budowla (`scripts/blender/budowle-miasta/<nazwa>.py`). `python scripts/blender/budowle-miasta/zbuduj.py bank` buduje
  model, eksportuje go do `dema/budynki-miasta/tn2/` i dopisuje do `spis-osobne.json`, a potem sprawdza limit trójkątów, brzeg działki i lewe strony
  ścian. Z dopiskiem `proba` pisze do `.tmp` i pomija światło otoczenia, co trwa parę sekund. Bez niego czeka, aż skończy się Blender innej sesji.
- ZESTAW: `tn_ksztalt.py` (powierzchnie z przekrojów, bryły obrotowe i łukowe), `tn_elementy.py` (plac z murkiem i latarniami, budynek po obrysie,
  wstęgi okien, bramy, portal, woda, trawnik, rury), `tn_roboty.py` (roboty i ludzie), `tn_zielen.py` (krzewy i drzewka z liśćmi),
  `tn_budowla.py` (punkty, ruch, lampy wnętrz, moduły, zapis). Nowa budowla składa się
  z zestawu, bo stąd bierze się podobieństwo rodziny. Dawne sześć (szpital, komisariat, straż, elektrownia, magazyn, stacja) pochodzi z innej paczki.
- PODGLĄD (`tn_obraz.py`) rysuje gotowy plik gry, nie scenę modelarską: te same role, ruch, AO i ukryte lewe strony ścian. Nie ma w nim bloomu,
  kaskad cienia ani odbić gry, dlatego jasność świateł ocenia się dopiero w grze.
- UMOWA. 1 j. = 1 m, front to −Y, początek w środku działki na gruncie, działka to wielokrotność 26 m. Limity LOD0 / LOD1 w tysiącach trójkątów:
  52 × 52 — 8 / 1,6; 78 × 78 — 10 / 2; 104 × 78 — 12 / 2,4; 104 × 104 — 14 / 2,8; 156 × 104 — 20 / 4; 156 × 156 — 30 / 6. Zieleń z liśćmi dostaje
  dodatek zależny od działki (`tn_zielen.limit`), bo krzew to 80–400 trójkątów. LOD1 to osobno złożona prosta bryła z tymi samymi
  barwami i światłami, bo przy przejściu nic nie może zniknąć ani zmienić koloru.
- PUNKTY: `M_wejscie`, `M_wjazd_<n>` (pierwszy to wjazd na działkę, dalsze to bramy), `M_lampa_ostrz_<n>`, `M_para_<n>`. `podstawa: false` w JSON-ie
  oznacza własny fundament: strona nie stawia pod modelem muru. `M_ladowisko_<n>` (promień, kurs) to miejsce dla latających aut agentów.
- MINIATURY na kartach menu (`tn2/tn-bo-<rodzaj>.webp`) rysuje `miniatury.py` z plików gry: jedna kamera, światło z lewej, przezroczyste tło, cień na
  ziemi. Parki składa z ich układów, a linię energetyczną i rury z kilku modeli (`SKLADANE`). Uzupełnia też listę w `ui/miniatury.js`. `zbuduj.py` robi je sam; po zmianie modelu z innego zestawu puść
  `miniatury.py <rodzaj>`. Budowle odrzucone przez użytkownika są na liście `ODRZUCONE` skryptu.
- MODUŁY ROZBUDOWY: każda nowa budowla ma 2–4 miejsca `M_modul_<nazwa>` (`B.modul`: środek, wymiar w metrach, co daje). Moduł to osobny
  model w układzie tej samej budowli, więc strona rysuje go z tym samym przekształceniem. Bez modułu na miejscu stoi coś niskiego
  i sensownego: puste łoże baterii, ogród, boisko.
- `budowle_osobne_tn.py` jest wspólny z sesjami rozrywki i parków. Nowy materiał = wpis w `MAPA`, ale `role_tn.ROLE_ROZRYWKI` dokłada się PO niej
  i wygrywa przy tej samej nazwie. Zapisuj plik przez podmianę (plik obok, potem `os.replace`), bo inny proces bywa w trakcie czytania.

## Poziom „blisko”

- PRZEŁĄCZNIK „Detale budynków z bliska: tak / nie” w panelu „Wygląd” jest tymczasowy. Czeka na ocenę użytkownika: poziom zostaje na stałe albo znika.
- TEN SAM SKRYPT buduje trzeci, najgęstszy poziom: `zbuduj.py bank blisko` (dopiski `proba`, `szybko`), w środku zmienna `TN_POZIOM=-1`. Wynik to
  osobny plik `tn-bo-<nazwa>-blisko.glb` z jedną siatką `blisko` i pole `blisko` w JSON-ie. LOD0 i LOD1 nie mogą się przy tym zmienić nawet o trójkąt.
- ZESTAW `tn_blisko.Blisko` przejmuje te same wywołania. Liczba boków wynika z promienia (`segm`, strzałka 6–10 mm), krawędzie mają skosy
  z normalnymi sąsiednich ścian, tafle prawdziwe ramy i szprosy. Elementy zestawu mają wersję z bliska w `tn_elementy_blisko.py` (dekorator `z_bliska`),
  a detale do dołożenia przy `S.poziom < 0` leżą w `tn_detal.py`: śruby, drabiny, kratki, klimatyzatory, sznur.
- ŁUK LICZONY W SKRYPCIE idzie przez `E.gesto(n)`, `E.gesciej(stacje)` albo `E.gladziej(wiersze)`. Punktów obrysu nie bierz po stałym numerze
  (`ob[4:12]`), bo z bliska naroże ma ich więcej i ściana wychodzi odwrócona: nie widać jej, ale rzuca cień.
- LIMIT: 40 tys. trójkątów + 2,8 na m² ścian i dachów bryły dalekiej, najwyżej 240 tys. na model. Próg rysowania 10 px/m, wczytywania 6 px/m.
  Domy, sklepy i fabryki stoją gęsto, więc przełączają się dopiero od 22 px/m (`blisko.prog` w JSON-ie modelu).
- `proba` POMIJA ŚWIATŁO OTOCZENIA, więc takiego pliku nie pakuj do gry: z bliska model robi się płaski i za jasny. Najpierw `przelicz_ao.py`, a po spakowaniu
  sprawdź, że czwarta składowa barwy nie jest wszędzie pełna.
- TRZY KONTROLE po każdej zmianie: `zakryte_okna.py` (mur wychodzi przed taflę, bo okno jest cięciwą obłej ściany), `poziomy.py` (te same
  promienie przez dwa poziomy: czy nie zniknęło światło albo szkło), `lewe_strony.py` (dziury).
- ŚWIATŁO OTOCZENIA wszystkich poziomów liczy `przelicz_ao.policz` (wołają go oba eksportery): próbki idą w głąb ściany, bo sam wierzchołek bywa schowany
  pod listwą albo w narożu i szarzył całe ściany. Skrypt umie też przeliczyć gotowy plik gry bez budowania modelu.
- NUMERY OKIEN bierze z LOD0 `klucze_tafli.py`. Bez tego nocą przy zmianie poziomu gasłyby jedne okna, a zapalały się inne.
- DAWNE BUDOWLE: elektrownia ma własny `elektrownia_blisko.py`, a szpital, komisariat i straż robi `stare_blisko.py -- <paczka> <katalog>`. Uruchamia ich
  dawny `buduj.py` z podmienioną siatką i dokładniejszymi częściami, więc obrys, barwy i światła są te same.
- DOMY, SKLEPY I FABRYKI z generatora (`.tmp/blender/generator-budynkow`) robi `dom_blisko.py <katalog> <nazwa…>` z tego samego ziarna. Tekst modułów
  generatora poprawia w pamięci (`LATKI`: gęstsze łuki, sufity loggii, rogi portali), a tafle w ramach, skosy, balustrady i wentylatory ma własne
  (`SiatkaBlisko`). Gdy generator się zmieni, skrypt staje i mówi, którego miejsca nie znalazł. Biura i rezydencje mają już gęsty LOD0.
  Limit liczy z bryły dalekiej: gdy model go przekracza, buduje się jeszcze raz z wyższym stopniem oszczędności (`OSZCZ`, rzadsze słupki i boki ram).
- PO ZMIANIE BRYŁ domów, sklepów albo fabryk (`tn-os`, `tn-kw`, `tn-pg`, `tn-pz`, `tn-sz`, `tn-dw`, `tn-zg`, `tn-wp`) puść
  `node scripts/budowa-podworka-modeli.mjs`: podwórka czytają z tej tabeli, gdzie stoją ściany i drzwi. Pilnuje `tests/cityBuilderPodworka.test.mjs`.
- ZIELEŃ Z BRYŁ (żywopłot, klomb) dostaje z bliska liście sama, w `Blisko.ulistnij`. Barwa średnia zostaje ta co w LOD0, inaczej przejście by mrugało.
- PLIK DO GRY to `.tnm` (`node scripts/blender/budowle-miasta/spakuj.mjs <plik-blisko.glb> gra [prog=22]`): pozycje co 0,5 mm, normalne na 12 bitach,
  kompresja. Dopisek `gra` kładzie go w `tn2` i wpisuje pole `blisko` do JSON-a. Zwykły eksport modelu pisze JSON od nowa, więc po nim powtórz pakowanie. Jest
  14–20 razy mniejszy od GLB. Rozpakowuje go wątek poboczny (`paczkaTn.js`, `tuzTn.worker.js`), bo na wątku strony ta praca przycinała klatkę na 110–160 ms, a
  bufory idą na kartę po jednym na klatkę.
- PAS CIENIA u stóp bryły (`cien_styku`, `pas_cienia`) leży 1 cm nad płytą. `przelicz_ao.nakladki` pilnuje, żeby nie był od niej jaśniejszy, a na
  dachu kończy się przed attyką. Bez tego widać go jako jasną łatę.
- SPODY: eksporter wycina ściany patrzące w dół poniżej 2,5 m, z bliska tylko płaskie. Spód rury widać z niskiej kamery.
- KOLANO RURY: `wygladz_sciezke` waży styczne długością odcinków. Zwykła krzywa przestrzeliwała obok długiej prostej i kolano się zawijało.
- DETAL tylko drobny: to, czego przy 10 px/m jeszcze nie widać (poręcze, śruby, kratki, pochwyty). Nowa duża bryła albo nowe światło wyskakiwałoby
  przy zmianie poziomu.

## Modele sieci: słupy, rury, stacje (`tn_siec.py`, skrypty `siec_*.py`)

- Oś trasy to +X modelu. Słupy i stacje mają początek na gruncie, podpory rur na osi rury, bo rura trzyma wysokość, a noga ma zapas w dół.
- Słup ma jedną siatkę na wysokości 24–72 m: `B.rozciaga` wiąże dół ściany z gruntem, a górę z jadącą głowicą. Stan `dach` karta wygładza przez
  `smoothstep`, więc wysokość podaje się odwrotnym wzorem (`dachSlupa`), nie zwykłym ułamkiem.
- Stany: 0 czynna (turkus), 1 przeciążona (bursztyn), 2 urwana (czerwień). Lampki to trzy warianty z maską, nie zmiana koloru.

## Meble ulicy (`meble_ulicy.py`, moduł `mebleUlicy3D.js`)

- Jeden plik `tn2/tn-bo-ulica.glb` na wszystkie meble. Moduł strony przejmuje każdą rodzinę propów, której model w nim znajdzie, resztę rysuje dawny
  zestaw. Druga część modeli jest w `meble_miejskie.py`, wspólne bryły w `meble_czesci.py`. Węzeł nazywa się `<model>__lod0|1|2`, a JSON niesie rodzinę, wariant, wymiary i `swiatla` (środek klosza, kierunek, kąt, zasięg, moc).
  Światło w grze ma wychodzić z tego punktu, nie ze stałego rozstawu.
- Przód mebla to −Y, dawne propy patrzyły w +X: kąt z listy propów rośnie o 90°. `ustaw(lista)` rysuje swoje rodziny i oddaje resztę dawnemu rysownikowi.
- Mebel ma 0,5–8 m, więc zacienienie liczy się na modelu powiększonym osiem razy (`SKALA_AO`). Cień rzuca poziom średni, także z bliska.
- GOŁA SZYBA (wiata, automat, barierka) ma `_par.z` = 0: materiał szkła nie dorysowuje jej wtedy ramy ani nocnej poświaty sali.
- TREŚĆ EKRANU i podświetlony towar to rola `swiatlo` z małą mocą (0,1–0,3), inaczej nocą zlewa się w białą plamę.
- RABATA NA ZBOCZU: strona podaje grunt (`wysokosc`), moduł stawia ją na wyższym brzegu koła, a pierścień schodzi 0,75 m w dół. Gdzie brzeg jest wyżej niż
  0,32 m nad środkiem, rabaty nie ma, bo z dołu byłaby betonową beczką.
- RABATA stoi w miejscu malowanego koła z planu (`P.rabaty.model` w `wypelnienia.js`) i rozciąga się w poziomie przez skalę w kosinusie rekordu.
- DREWNO to rola `meble` z `_par.x` = 1 i `_par.z` = 0 (same jedynki to wartość domyślna starszych modeli): słój biegnie wzdłuż pierwszego UV. Małe złote pierścienie biorą `zloto-ciche`, bo `zloto` świeci nocą.
- LATARNIE DRÓG GŁÓWNYCH stawia `src/game/cityBuilder/latarnieUlic.js` w rytmie światła `latarnieDrog`. Prop ma pole `klasa`, więc świeci prawdziwy klosz,
  a światło co stały odstęp gaśnie (`zModelami`). Słup omija wjazdy osiedli, łuki naroży, pasy, wloty rond i strop tunelu, na moście liczy wysokość
  z jezdni. Skrzyżowanie oświetlają latarnie w rogach. Miejsca sprawdzaj na siatce gruntu, nie na osiach dróg: osie nie znają łuku krawężnika.
- LATARNIE PRZY BUDYNKACH siedzą w modelach domów, sklepów i fabryk, a generator robi je z pudełek. W plikach gry podmienia je na smukłe `latarnie_placowe.py`
  (najpierw katalog wyjścia, potem `podmien`), z bliska te same rysuje `dom_blisko.py`. Model wyeksportowany od nowa trzeba przez ten skrypt przepuścić.
- Podgląd na ulicy: `meble_obraz.py` (dzień, `noc=1`, `scena=2`, `lod=`). Test `tests/mebleUlicy.test.mjs`.

## Wygląd

- KSZTAŁT Z GÓRY MÓWI, CO TO JEST. Kamera gry patrzy z góry, więc pomysł musi być w obrysie albo na dachu: przychodnia jest krzyżem, posterunek
  tarczą z gwiazdą, bank stosem monet, magazyn energii komorą na baterie, szkoła otwartą książką, uczelnia biretem obok książek i atomu,
  ratusz podkową z zegarem i salą obrad, stacja aut drzewem z lądowiskami. Zero napisów.
- BARWA ŚWIATŁA = FUNKCJA: zielona medycyna, niebieska policja, turkus energia i ładowanie, bursztyn zwykłe lampy. Linia światła po krawędzi dachu
  (`bryla_obrysu(…, swiatlo)`) rysuje nocą ten sam kształt, który widać w dzień.
- Każda plama światła na placu ma widoczne źródło. Lampa patrzy w −Y, na prawym brzegu działki obraca się o −90, inaczej wystaje za murek.
- ZŁOTO świeci nocą według szerokości ściany: do 0,35 m pełną mocą, szersze coraz słabiej. Szerokość całej spójnej płaszczyzny (moneta to jedna tarcza,
  nie 36 klinów) niesie UV modułu, a zapisuje je eksport (`zloto: 'wymiar'` w JSON-ie budowli, wzór w `zloto_wymiar.py`). Współrzędne muszą leżeć
  w 0…1, bo strona pakuje je do 16 bitów: poza zakresem ściana świeci plamami i ząbkami. Wielkie złoto bez blasku: `zloto-ciche`.
- WODA (`lustro`) ma rolę szkła, więc odbija niebo, i barwę od brzegu w głąb (`GLEBIA` w eksporterze, głębia w UV). Pas przy brzegu (`…-brzeg`) świeci
  nocą, bo sama rola szkła jest po zmroku czarna. Wąskie koryta: `woda-struga`.
- SZKŁO: zwykłe okna to rola `okno`, duże przeszklenia z prawdziwym wnętrzem to osobne tafle `szyba`, uproszczona bryła bierze `szklo-hali`.
- WNĘTRZE za szybą buduje się przy `S.wn = True`, a jego lampy podaje `B.lampa`. Eksport zapisuje, ile światła pada na każdą ścianę, bo
  strona nie liczy lamp wnętrz i bez tego nocą za szybą jest czarno. Za prawdziwą szybą zawsze ktoś coś robi (życzenie użytkownika).
- ZIELEŃ tylko z `tn_zielen.py`: zielone kule i stożki użytkownik wytknął jako stare drzewa. Przycięty żywopłot może być pudełkiem.

## Ruch części (`ruchTn.js`)

- Liczy go karta w funkcji wierzchołków wspólnego materiału, z zegara miasta. Sto turbin to nadal jeden rysunek. Model niesie numer ruchu na wierzchołek,
  opisy są w JSON-ie (`ruch`), wszystkie modele dzielą tablicę na 384 ruchy (model ponad tablicę stoi, a konsola mówi dlaczego). Typy opisuje nagłówek modułu.
- `cien: false` dla wszystkiego, co jedzie szybko: mapa cienia nie odświeża się co klatkę.
- STAN Z GRY: `stan-przesuw` i `stan-obrot` jadą z położenia podanego przez `budynki.ustawStan`, a `maska` pokazuje część tylko w wybranych stanach.
  Tak działa dach stadionu i pola baterii w magazynie energii (1 żadne … 7 wszystkie).
  Stan 0 ma wyglądać dobrze sam z siebie, bo widać go wszędzie, gdzie gry nie ma. Stany liczy `stanyBudowli.js` z gospodarki i zegara
  miasta, strona pyta o nie co klatkę. Wskazówki ratusza robią przez dobę 2 i 24 obroty, a po godzinach zamiast rady zostaje robot.
  Stacja aut latających w stanie 1 chowa własne taksówki, gdy płyty zajmują prawdziwe loty.
- PROM W PORCIE KOLONISTÓW: 0 pusto, 2 leci (położenie to wysokość), a na płycie 3 / 4 / 5 / 6 / 1, czyli nikt albo jedna do czterech grup ludzi
  (położenie to postęp wysiadania). Postać to sześć osób z gospodarki, dwa porty dzielą się przybyłymi. Nic nie wyskakuje w jednej klatce:
  rampa i klapa słuchają wysokości tylko w locie (`tylko`) i kończą ruch na ostatnich 20 m (`nasycenie`), ludzie (`stan-pochod`) na początku stoją
  schowani w kadłubie, a na końcu za wylotem tunelu. Prom startuje, gdy ostatni jest w hali. Cień rzuca tylko nisko, a strona odświeża wtedy mapę
  cienia co klatkę (pole `cien` stanu).
- Ludzi pod gołym niebem buduj przy `S.wn = True` i postaw im szerokie lampy (`B.lampa` z dużym `r2`): bez tego nocą ich nie widać.
- FAZA STARTOWA części to `fazaCzesci` w `ruchTn.js`: prosty wzór, bo procesor musi trafić w tę samą fazę co karta (robot w windzie).
- ROBOTY nie są w siatce. `B.robot(M, nr, ruch, element, cien)` wpisuje miejsce do pola `roboty` w JSON-ie, a rysuje je `robotyBudowli.js`. W podglądzie
  i na miniaturze stoją zastępcze. Robota widocznego tylko w wybranym stanie przypnij do części `stoi` z `maska`, która może nie mieć siatki (ratusz po godzinach).
- Nowy typ ruchu = typ w `ruchTn.js` razem z testem, nie łatka po stronie jednej budowli: łatki dwóch sesji trafiały w to samo miejsce.

## Pułapki

- EKSPORT WYCINA SPODY niżej niż 2,5 m, gdy ściana patrzy w dół mocniej niż pod kątem ok. 40°. Szeroka głowica filaru musi się rozszerzać stromo i mieć
  wierzch, inaczej belka wisi nad nim w powietrzu (tak było w podporze wodnej). Kontrola `lewe_strony.py` przy podporach rur liczy też wnętrza obejm,
  które w grze zasłania rura.
- LEWA STRONA ŚCIANY znika w grze, a w Blenderze ją widać. Całą odwróconą bryłę (belka suwnicy magazynu, dźwigar elektrowni) znajdziesz po ujemnej objętości.
  `lewe_strony.py` powyżej 0,1% oznacza dziurę. Dwie strony cienkiej blachy leżą 5 cm od siebie, bo w tym samym miejscu skleiłyby się w jedną.
- JASNA LINIA PRZY STOPIE MURU i na parapetach po ciemnej stronie: cień rzucają tylne ściany, a strona odsuwa go o całe oczko mapy cienia (`_bias()`
  w `dema/statki-3d/obraz/scena.js`), z bliska ok. 0,3 m, więc słońce prześwituje tuż za jednowarstwowym murem. Dotyczy wszystkich budynków miasta.
  Trzy kasyna mają obejście w modelu: ukrytą ścianę 1,3 m w głębi (`klasyka.sciana_cienia`), w kolejnych jej nie dokładaj. W próbie z 28.12 odsunięcie
  zmniejszone do 0,3 zostawia 16–39% tego światła i niczego nie psuje, a gęsta mapa przy kamerze (oczko 5 cm) 3–6%. Zmiana strony czeka na decyzję
  sesji prowadzącej, kadry: `.tmp/budowle-miasta/cien-do-decyzji.jpg`.
- Tafle okien nie mogą się stykać: każda wyspa siatki to jedna tafla, więc sklejone dają zły podział albo NaN. Stąd `luz` w `tafle_kolo`.
- Dwie bryły o różnej liczbie boków (bęben kopuły i wycięcie w dachu) zostawiają szczeliny. Wierzchołki mają się pokrywać.
- Przesunięte piętro odsłania strop pod sobą, więc strop musi być pełny, nie pierścień.
- Tafla roli z UV modułu nie może być zamkniętym pierścieniem (suma normalnych zero wywraca eksport). Okrągłe szkło: `E.tafle_kolo`.
- Pełna bryła budynku zasłania wnętrze dobudowane za jej ścianą. Przeszklony parter to wysunięta galeria albo prawdziwy otwór.
- POSZARPANE OKNA na bocznych ścianach w grze to nie walka głębi, tylko wzór gięcia (`giecieKarty.js`): `sin(κx) / κ` przy κ ≈ 0 gubi na
  karcie centymetry wzdłuż frontu. Nie licz go ręcznie w nowym materiale.

## Jak sprawdzić

- `node --test tests/ruchTn.test.mjs` liczy w Node prawdziwy kod karty dla każdego typu ruchu.
- `python scripts/blender/budowle-miasta/zloto_wymiar.py` liczy na plikach gry ten sam wzór co strona. Ma być zero złych, a trwa kilka sekund.
- W grze budowla musi być w `BUDOWLE` bez `czeka: true`. Stawiaj ją też na zboczu, z druku (części mają ruszyć bez skoku) i na pauzie.

## Decyzje użytkownika

- 2026-12-27: „potrzebna napewno sesja modelarska - elektrownie? wiatraki? usługi? / napewno brakuje duzo rzeczy.” Styl Terra Novy z tego zlecenia: białe,
  czyste miasto dalekiej przyszłości, bez cyberpunku, brudu i napisów. Roboty są humanoidalne.
- 2026-12-27/28: lista i kolejność budowli zatwierdzone, turbina zostaje. Zapowiedział „upgrady rodem z simcity”, stąd miejsca na moduły.
- 2026-12-28: zamiast ciężkich robotów na kołach mają być mechy na nogach (4,5–7 m). Baza robotów czeka z miejscem na wysokie wnęki serwisowe.
- Kształty budowli i barwy świateł to rozstrzygnięcia sesji. Czekają na jego ocenę w grze.
- Zakład odzysku, tartak, kopalnia i kamieniołom czekają, aż gospodarka zacznie liczyć śmieci i towary.

## Rozrywka: stadiony, kasyna, hotele (`scripts/blender/miasto-rozrywka/`)

- Własny zestaw (`siatka`, `czesci`, `imprezy`, `kasyna_czesci`, materiały w `role_tn`), eksport wspólny. Jedno polecenie do gry:
  `python scripts/blender/miasto-rozrywka/zbuduj.py stadion-duzy`; z dopiskiem `proba` model ląduje tylko w `.tmp/modele-rozrywka/tn2`, a `blisko`
  buduje sam poziom z bliska i od razu pakuje go do `.tnm`. Po zmianie modelu puść oba, bo zwykły przebieg zostawia starą paczkę i o tym ostrzega.
- WIDOWNIA I EKRANY to rola `ekran` z numerem pola w `_par.z` (`POLE` w `stadionTn.js`): materiał rysuje ludzi, bandy i telebimy, więc sto tysięcy
  widzów nie kosztuje ani jednego obiektu. Scena i frekwencja siedzą w stanie budowli (`poleStanu`).
- IMPREZY. Każdy stadion ma części z maską wydarzeń (murawa, bramki, scena, stoły gali), a w jednej scenie widać najwyżej jedną murawę. Sceny
  zmieniają się tylko pod zamkniętym dachem (`utworzStadiony`), otwarcie dachu zapowiada imprezę, a bez niej dach jest zamknięty.
- DACH modeluje się w pozie OTWARTEJ, `zakres` prowadzi do zamkniętej. Część może jechać na części (`rodzic`, jeden poziom): tak z czubków płatków
  stadionu galaktycznego wysuwa się szkło. Zamknięty musi zakryć cały otwór, pilnuje tego test widokiem z góry.
- ZIELEŃ przez `czesci.donica`, `rabata` i `kula_zieleni`, wszystkie z krzewów parkowych. `miasto-parki` ma moduły o tych samych nazwach, dlatego
  wczytuje je osobno `liscie.py`.
- KASYNA: `kasyno_male` (na rogu), `kasyno_miejskie` (kopuła), `kasyno_luksusowe` (pałac, dziedziniec w osobnym pliku) i „Łodzik”. Jeden opis buduje
  trzy poziomy: `dok` 2 z kilku metrów, 1 z ulicy, 0 z daleka. `klasyka.poziom(dok)` upraszcza profile do mniej więcej piksela, więc obrys, barwy
  i światła są na każdym te same.
- KLOCKI KASYN: `klasyka` (gzymsy, okna, kolumny, kopuły, żarówki), `taras` (parasole, baseny, świetliki, żywopłoty), `fontanny`, `kasyna_wnetrza`,
  `postacie`, `auta`. Postacie 6 i 12 z biblioteki to dzieci: w kasynie nigdy, pilnuje tego test.
- PROFIL w `klasyka.wyciag` idzie po zewnętrznej stronie z dołu do góry i od tyłu do przodu. Odwrotnie ściana wychodzi na lewą stronę.
- ROLE POD FAKTURĘ (`fakturaTn.js`): ściana z płytami `okladzina`, gładki kamień i tynk `wneka`, dach i kopuła `urzadzenia`, złocenia `grafit`.
  Rola `zloto` liczy się jako neon, także w świetle miasta. Dywan to `zielen`: `swiatlo` błyszczy w słońcu jak plastik.
- ŻARÓWKI (pole 10) to z ulicy świecąca wstęga, z bliska bańki z własnym polem. UV bańki musi być dwuwymiarowe, inaczej materiał losowo odwraca je
  w lustrze i widać ziarno. Przy wejściach bańka ma 9–11 boków (`q`), wyżej wystarczy 6–7. Przegrody ramy bębnów (pole 11) stoją tam, gdzie dzieli je
  materiał: `floor(szer / wys · 1,15 + 0,5)`, od 3 do 24. Środek ekranu musi być na każdym poziomie ten sam, bo z niego bierze się los znaków.
- Z DALEKA mają świecić te same miejsca co z ulicy: profil traci wtedy wgłębienia, więc wstęgi żarówek wysuwa przed ścianę `klasyka.przed(dok)`,
  a `klucze_dali.py` przepisuje numery okien z LOD0 do LOD1. Krzewów, stolików i parasoli jest na każdym poziomie tyle samo, w tych samych miejscach.
- WODA FONTANN: cienka struga, która od połowy rwie się na drobne wrzeciona, i mgiełka z punktu `M_para_<n>`. Gruby strumień o dużej jasności wygląda
  nocą jak neon, a duże krople jak bryłki lodu.
- FASADA NOCĄ: latarnia świeci tylko w dół, a ściana bierze światło 4,5 m przed sobą. Mur oświetla dopiero `klasyka.reflektor`, 8–20 m przed nim,
  z soczewką odwróconą od ulicy. Ile światła dojdzie, liczy na procesorze ten sam wzór co w grze (`swiatloMiastaPromien.js`).
  Model oddaje miastu najwyżej 64 źródła, najdalej sięgające. Przy wielkich witrażach słabszy reflektor wypada z listy i ściana zostaje czarna.
- ŻARÓWKI TAKŻE Z ULICY: rząd, który istnieje tylko z bliska, wyskakuje przy zbliżaniu. Drobne rzędy buduj z tym samym odstępem także przy `dok` 1.
- MINIATURY KASYN rób przez `miasto-rozrywka/miniatury_kasyn.py`: wspólny skrypt nie zna wzoru bębnów i zostawia na karcie białe tablice.
- PLAC oglądaj zawsze z góry. Podjazd ma się łączyć z ulicą i nie może przechodzić pod niczym: przy kopule droga biegła pod fontannami i kończyła się
  na ścianie, a z ulicy nie było tego widać.
- NOC: świecą szyldy, wejście i wnętrza. Część okien gasi `klasyka.zgaszone`, bo fasada świecąca mocniej niż szyld psuje cały efekt.
- Pułapki: z daleka balkon bez spodu daje cień w paski; plama światła lampy leży pod dywanem i nie może wchodzić pod trawnik, bo ją utnie;
  piętro węższe od niższego potrzebuje daszku nad odsłoniętym końcem.
- DZIURY Z ULICY: `dziury.py -- <obraz.png> <plik bez .glb>` ogląda model z najniższej kamery gry (4 m) i maluje na czerwono miejsca, gdzie widać lewą
  stronę ściany. Tak wychodzą szpary nad szybami i otwarte końce sal, których `lewe_strony.py` nie widzi, bo patrzy z góry. Spody niżej niż 2,5 m
  wycina eksport i to jest w porządku.
- KAMERA NAD DACHEM: `src/game/cityBuilder/mapaDachow.js` liczy z siatki modelu, jak wysoko sięga bryła w każdym miejscu, a kamera miasta trzyma się
  6 m nad tym. Wysokość ma być ciągła (węzły siatki co 2 m, odczyt między nimi): jedna liczba na pole dawała skok kamery o kilkanaście metrów w jednej
  klatce. Pilnuje tego `tests/mapaDachow.test.mjs`.
- Sprawdzenie: `node --test tests/rozrywkaModele.test.mjs tests/stadionTn.test.mjs`, w grze `__budowa.stadion(id, { scena: 'gala', frekwencja: 0.9,
  dach: 0 })` (1 zamyka dach, `null` oddaje stadion rozgrywce).
- DECYZJE użytkownika 2026-12-28: „hotele ok, stadiony ok. / kasyna przebudowac 0 nie wygladja i nie kojarza sie z kasynami.” Kasyno ma mieć wejście
  jako główną atrakcję (daszek z żarówkami, podjazd, fontanna) i zwykły budynek w tle, a znakiem są karty, żetony i bębny automatu, nie napisy.
  „Wachlarz” i „Wir” odrzucone: skrypty zostają, gra ich nie używa. „Łodzik” wrócił jako czwarte kasyno („Tak może wrócić.”). Z czterech propozycji
  przyjął trzy: „Kasyna: małe na rogu, kopuła i pałac - ok”. Wieża (`kasyno_wieza.py`) zostaje szkicem, możliwą rozbudową miejskiego.
