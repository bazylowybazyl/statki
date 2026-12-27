---
paths:
  - "scripts/blender/supercapital_tn/**"
  - "scripts/blender/supercapital_tn_oko/**"
  - "scripts/blender/augusta_tn/**"
  - "scripts/blender/pancernik_tn/**"
  - "scripts/blender/niszczyciel_tn/**"
  - "scripts/blender/fregata_tn/**"
  - "scripts/blender/eskorta_tn.py"
  - "scripts/zlomiarze-podglad.mjs"
  - "src/3d/okretySzkielet/barwyZlomiarzy.js"
  - "src/3d/okretySzkielet/lakierTN.js"
  - "tests/lakierTN.test.mjs"
  - "tests/barwyZlomiarzy.test.mjs"
  - "scripts/hullfall-lod*.mjs"
  - "assets/statki-szkielet/*-tn-aquila/**"
  - "assets/statki-szkielet/supercapital-tn/**"
  - "src/3d/ships3d/weapons/wiezeTN.js"
  - "assets/weapons3d/tn*.glb"
  - "tests/okretTn.test.mjs"
  - "scripts/scianki-plyt.mjs"
  - "tests/sciankiPlyt.test.mjs"
---

# Okręty Terra Novy i barwy Złomiarzy w nowej grze

> Reguła obszaru. Eksport okrętów Marsa (wzór drogi) — reguła `okrety-glb`; bronie z Blendera — `modele-3d`; zasady i indeks — `AGENTS.md`.

## Stan i decyzje

- Nowy superkapitał TN powstał od zera (użytkownik 2026-12-21: „stary flagowiec jest do kitu”; kierunek: „sportowy, seksi, opływowy”,
  „skrzydła jako dziób”). Jest nim „ptak”, nazwa „Aquila” jest robocza; do gry wszedł na „okej pokaz w grze” (2026-12-22), ocena w grze
  czeka. Drugą, sportową propozycję użytkownik przeznaczył na jacht turystyczny (`scripts/blender/supercapital_tn_sport/`).
- KLASA CAPITAL, NIE SUPERKAPITAŁ (użytkownik 2026-12-25): Aquila „wygląda na coś pomiędzy pancernikiem a supercapitalem - Capital”.
  Superkapitałem jest okręt trzy razy dłuższy, z dużo większą liczbą broni, w stylu Aquili: § „Superkapitał (Augusta)”. To samo dotyczy
  dotychczasowego okrętu Marsa („obecny Capital jak aquilla”). W danych gry oba mają `klasa: 'kapitał'`, a klucze `supercapital-*` zostają.
- Trzecia propozycja („oko”, nazwa robocza „Argus”; użytkownik 2026-12-22: „nie ptaka - jestem ciekaw co wymyślisz”) jest samym modelem,
  bez eksportu do gry: `scripts/blender/supercapital_tn_oko/`. Linie w `oko_linie.py` (szyny co przekrój x), części: `powieki` (pancerz,
  ściany oka, dno, zadziory), `teczowka` (reaktor, mostek), `wnetrze` (pokład startowy, przewody), `rufa`, `bron`, `detal`. Warsztat, kule
  laserowe i silniki bierze z `supercapital_tn`, więc zmiana tam zmienia oba okręty. Podgląd: `scena.py -- widoki=dziob,gora`, plansza: `plansza.py`.
- RODZINA AQUILI (pancernik, niszczyciel, fregata): OKRĘTY, NIE PTAKI (użytkownik 2026-12-22 o pierwszej wersji: „wzieles to zbyt
  doslownie i zrobiles statki-ptaki (…) bardziej statek a nie ptak”). Jedyny ptasi ślad to dziób z dwóch gładkich ostrzy skierowanych do
  przodu, jak odwrócone skrzydła; bez głów, piór i łusek. Pancernik: `scripts/blender/pancernik_tn/` (moduły `pn_*`, linie w `pn_linie.py`,
  szerokość całości `SZER`; podgląd `scena.py -- widoki=dziob,gora`, `porownanie.py`, `plansza.py`), wyniki `.tmp/blender/pancernik-tn-nowy/`.
  Niszczyciel: `scripts/blender/niszczyciel_tn/` (`ns_*`), fregata: `scripts/blender/fregata_tn/` (`fg_*`). Wspólny język: dwa jasne pasy
  pancerza od silników po ostrza, stalowy pokład z kulami laserowymi między nimi, klasę poznaje się po liczbie silników (3, 2, 1). Zestawienie
  z Aquilą: `pancernik_tn/rodzina.py`, potem `rodzina_plansza.py`.
  Warsztat, kule laserowe i silniki biorą z `supercapital_tn`. Długa płyta na wklęsłej burcie
  (talia) przebija lico własnym dnem, bo dno jest jednym wielokątem: tam płyty do ~54 j., a gładka tablica przez `podklad(…, gr=…)`.
- Aquilę można wybrać na żywo w F2 → „Okręt gracza” albo przywołać z panelu bitwy pod [.
- Superlasera nie ma (superlasery tylko u Marsa). Kształty okrętu są opływowe: bez nóg i wsporników na zewnątrz.

## Eskorta Aquili w grze

- Pancernik TN (`pancernik-tn`), Niszczyciel TN (`niszczyciel-tn`) i Velox (`fregata-tn`) są w F2 → „Okręt gracza”, w rezerwie Terra Novy
  pod G i w panelu `[`. Skład po trzy na stronę wystawia je przeciw Złomiarzom (Bellator, Hasta, Custos).
- `python scripts/blender/eskorta_tn.py pancernik-tn` uruchamia eksport jednej klasy. Drugi i trzeci model podaje się pod ich własnymi kluczami.
  Można dopisać nazwy etapów jak u Aquili. Kopia warsztatu i wyniki są w `.tmp/blender/<klucz>-gra/`. Płyty, GLB i oba szkielety mają katalog
  `assets/statki-szkielet/<klucz>-aquila/`. Przyrostek chroni zestawy Złomiarzy, które nadal zajmują katalogi bez niego. Poziomy detalu w
  `assets/lod3d/` zawsze mają klucz gry. Po zmianie geometrii przelicz oprawy poleceniem
  `node scripts/oprawy-okretow.mjs --modele pancernik-tn,niszczyciel-tn,fregata-tn --zapisz`, odśwież też karty G (reguła `ekrany-gry`).
- Skala kul i działek wynika z promienia wieńca. `RUFOWE` ustawia spoczynkowy kurs wieży C pancernika i X fregaty na π.
  Każda komora Fulmena Minor ma własny obiekt i początek w pokrywie. Velox odpala po jednej torpedzie z kolejnych czterech rur na dziobie
  (`rozstawRzedow` w gniazdach i `W.lufa` w walce). Dla każdej klasy lot gracza i pilota AI korzysta z tego samego wiersza tabeli napędu.
  Liczbę i sektory gniazd sprawdza `dolneBaterie`, pracę rdzeni i zasilanie sprawdza `zasobyBroni`. Każdy kadłub ma 16 dysz skośnych,
  a silniki główne świecą na niebiesko jak u Aquili (`PLAZMA_TN`).
- `node scripts/webgpu/gra-zrzuty.mjs --sceny floty --naStrone 3 --out .tmp/eskorta-gra` sprawdza skład obu flot, obraz sześciu okrętów,
  zmianę poziomu detalu i ostrzał po zdjęciu pauzy.

## Złomiarze w grze 3D

- Bellator, Hasta i Custos mają w rejestrze modeli `zlomiarze: true`. Korzystają z plików `pancernik-tn`, `niszczyciel-tn` i `fregata-tn`
  w `assets/statki-szkielet/`. Gra przy budowie `ZasobyPlyt.pbrDla` nakłada grafit, stal, żółć ostrzegawczą, rdzę i bursztynową emisję okien
  z `barwyZlomiarzy.js`. Poziomy szczegółów korzystają z jednej tabeli materiałów PBR. Nazwy i kolejność materiałów wchodzą do podpisu LOD.
- Eksport Custosa i Hasty w `.tmp/blender/fizyka-wspolne/` używa skali 1 i oczka 14 / 16 j. dla profilu rzadkiego.
  Przed podziałem płyt `node fizyka-wspolne/napisy.mjs fregata-tn niszczyciel-tn` (z `.tmp/blender/`) czyta
  geometrię oznaczeń z `assets/ships3d/`. Płyty mają kolor wierzchołków, płaszczyzny z alfą dają pełne prostokąty.
  Oba profile przechodzą przez `sprawdz.py` przed publikacją.
- Trójkąty z godłem i napisem Terra Novy są częścią płyt eskorty. Pomijamy je w indeksie obrazu i przy zagięciach płyt (`danePodzialu`).
  Fizyka i źródłowe GLB dem pozostają bez zmian. Po zmianie wycinanych trójkątów odtwórz maski przez `node scripts/hullfall-lod-posredni.mjs hasta custos`.
  Test `tests/barwyZlomiarzy.test.mjs` sprawdza wszystkie poziomy i zagięcia. Kopie GLB w barwach gry do kart G w Blenderze zapisuje
  `node scripts/zlomiarze-podglad.mjs` w `.tmp/zlomiarze/`.
- Bellator z grodziami dzieli z podstawowym klucz gry i bryły odległych ujęć, ma jednak własne mocowania i podpis LOD. Po zmianie płyt
  wariantu uruchom `node scripts/hullfall-lod.mjs bellator-grodzie` oraz `node scripts/hullfall-lod-posredni.mjs bellator-grodzie`.

## Superkapitał („Augusta”, nazwa robocza)

- Augusta i Olimp są gotowe do przejęcia w F2. „Superkapitał w bitwie testowej” określa ich dostępność dla AI w panelu [. Bieżący model gracza jest tam zawsze dostępny.
- Generator: `scripts/blender/augusta_tn/` (moduły `au_*`, linie w `au_linie.py`), podgląd
  `scena.py -- widoki=dziob,gora` (same masy: `tylko=bryla`), porównanie z Aquilą `porownanie.py`, plansza `plansza.py`, wyniki
  `.tmp/blender/augusta-tn/`. 5,3 km długości, 158 stanowisk broni: 5 wielkich kul, 17 dużych, 38 małych, 48 działek, 38 komór Fulmena, 12 rur torped. Warsztat, kule laserowe i silniki bierze z `supercapital_tn`,
  fregaty w dokach z `fregata_tn`.
- UKŁAD: trzy kadłuby. Środkowa lanca z cytadelą i wielkimi kulami, po bokach dwa kadłuby jak u Aquili (ostrza, bark, talia, biodro),
  między nimi doliny dwóch reaktorów pod żebrami, dalej ku rufie doki eskorty pod pancernymi mostami.
- SKALĘ ROBIĄ OKNA: płyty są dwa razy większe niż na Aquili, a okna, włazy i światła tej samej wielkości co u niej (`au_warsztat.py`).
  Osprzęt płyt jest płaski, więc na dużej wygiętej płycie musi zostać mały, inaczej zapada się w nią jasną plamą.
- Każdy kadłub ma dwie nakładające się skorupy. Krawędź wyższej (mosiądz, pod nią granatowa wstęga) biegnie jedną linią od ostrzy po silniki.
- EKSPORT: `python scripts/blender/augusta_tn/eksport_gry.py [etap…]`, te same etapy co u Aquili (skrypt importuje jej eksport i podmienia
  nastawy). Warsztat liczy model w skali 1:3, czyli okręt wielkości Aquili, a gra powiększa go wpisem `uklad.s: 3`. Razem z tym `oczko: 3`
  w rejestrze rozrzedza mapę wysokości, próbki i siatki styku, hologram i progi poziomów detalu: krok fizyki kosztuje tyle co u Aquili.
- CO ZAKŁADAŁO MNIEJSZY OKRĘT (sprawdzać przy następnym takim): pule rakiet, zdarzeń i strug, odległość próbna AI, okręt jako jedna kula
  (`kuleKadluba` w `ai/mozg.js`), zbliżenie i kadr startowy kamery (`ustawZblizenie`), pole tarczy, cięcie hologramu. W doku R01 i na
  kolej ringu Augusta się nie mieści i dostaje odmowę.
- DWA REAKTORY (`para: true` w `RDZENIE_MODELI`, `wnetrznosciModelu().druga`): wspólna wytrzymałość, pocisk trafia w bliższy, wybucha trafiony.
- DZIÓB TO DZIÓB OKRĘTU: ciemny wizjer i cały złoty czub robiły z lancy głowę ptaka, dlatego ich nie ma.

## Model

- Generator: moduły `scripts/blender/supercapital_tn/` (kształty z krzywych w `linie.py` i `powierzchnie.py`, części: `skrzydla`,
  `kadlub`, `biodra`, `rdzen`, `galerie`, `nadbudowka`, `spod`, `naped`, `uzbrojenie`, `detal`; całość składa `okret.py`, scenę
  i ujęcia `scena.py`). 1 j. = 1 j. gry, +X dziób, +Y lewa burta, +Z góra, 1755 × 698 × 395 j. Lampki: czerwone lewa, zielone prawa.
- Trójkąty: pełny 391 tys., poziomy z brył 20,5 tys. i 5,7 tys. — składa je ten sam generator, nie odchudzanie.

## Eksport do gry

- `python scripts/blender/supercapital_tn/eksport_gry.py [etap…]`: `narzedzia` → `plyty` → `konstrukcja` → `pelny` (~2 min) →
  `rzadki` (~7 min) → `dopisz` (ze ściankami) → `lod` → `gra`. Robocze w `.tmp/blender/tn-gra/`; pliki gry (`assets/statki-szkielet/supercapital-tn/`,
  `assets/lod3d/supercapital-tn-lod*.bin`) podmienia dopiero etap `gra`, w całości i w pół minuty — wcześniej gra oraz testy i zrzuty
  innych sesji czytają stary, spójny zestaw. Nie puszczaj `gra` w trakcie zrzutów z tym okrętem. Po nowym eksporcie płyt albo
  zmianie gniazd poziomy LOD generuje się od nowa (`gra`) — zależą od podpisu modelu i wież.
- Warsztat `.tmp/blender/fizyka-wspolne` jest wspólny i nietykany: skrypt robi własną kopię i łata ją funkcją `zmien` (każda łatka
  sprawdza, że trafia w dokładnie jedno miejsce). Łatki i ich powód są w komentarzach skryptu: podpory płyt, węzły w piórach
  (`PIORA` — siatka wręg nie wchodzi w cienkie pióra), słupy i pokładniki przez brakującą kolumnę
  (`SLUPY`, `POKLADNIKI`), widoczność pod skosem (`SKOSY`), czubki (`LUZNE`).
- ŚCIANKI PŁYT (CAŁA FLOTA): eksport zamyka przeciętą płytę jednym niepłaskim wielokątem. Zwykły podział na trójkąty dawał kliny
  w gładkiej blasze albo pokrywę na wnęce, a kawałki ścian ginęły przy cięciu. `node scripts/scianki-plyt.mjs <katalog zestawu>
  <model źródłowy.glb>` dzieli te wielokąty i wstawia łaty tak, żeby okręt wyglądał jak model sprzed cięcia (obraz po naprawie z gry,
  32 kierunki; `--sucho` — sam pomiar). Samo najmniejsze pole nie wystarcza: na Atlasie zasłaniało wnęki burty, na Bellatorze
  wyrównywało rowki. Bryły i mocowania zostają, więc szkielet pasuje dalej, a poziomy LOD trzeba policzyć od nowa.
  Aquila z eskortą (etap `scianki`) i okręty Marsa (`mars/eksport_gry.py`) robią to same. Atlas, Złomiarze i Iron Skull: ręcznie po publikacji
  z warsztatu, źródło `.tmp/blender/<model>/eksport/<model>.glb`. `scianki_plyt.py` to wersja bez modelu źródłowego (eksport jachtu).
  Pilnuje `tests/sciankiPlyt.test.mjs`.
- PIÓRA SPOD POSZYCIA: `osadz` prowadzi grzbiet pióra pod blachą, ale na burcie, która ucieka (skrajne pióro ogona), złota listwa grzbietu
  i tak przebijała poszycie. Luz sprawdza się pomiarem grzbietu względem powierzchni, z której pióro wychodzi (zapas pod blachą 1,6 j.),
  a czubek nie może celować w sąsiednie pióro ani krawędź leżeć tuż nad jego wierzchem (przebija go jasną drzazgą).
- WIDOCZNE BELKI: grę rysuje szkielet rzadki, a belek się nie chowa (obraz = fizyka), więc szpary między piórami pokazywały końcówki
  belek. Wnętrze, w którym wolno stawiać belki, wyklucza miejsca widoczne z zewnątrz w ponad 2% z 96 kierunków. Wyjątki: nasada
  szpona dziobu (`SZYJA` — inaczej szpon trzyma się na dwóch belkach) i części na samych czubkach. Miara:
  `blender --background --factory-startup -P scripts/blender/supercapital_tn/belki_widoczne.py -- [katalog szkieletu] [plik płyt]` —
  ile pikseli belek widać w ośmiu rzutach i które belki (Aquila 25 tys., Mars 17 tys.).
- Po eksporcie: `node scripts/okrety-przebicia.mjs` (kilka minut), testy niżej, zrzuty w grze.

## Uzbrojenie, dysze, obraz

- LAKIER Z METALICZNYMI PŁATKAMI (decyzja użytkownika 2026-12-27, na stałe, bez przełącznika) pokrywa malowane płyty
  Atlasa, Aquili, Augusty i eskorty. O wyborze decydują frakcja modelu i nazwa farby z GLB (`lakierTN.js`), niezależnie od strony
  konfliktu. Cywile, Złomiarze, odsłonięte metale, szkło, lampy i grodzie zachowują własne materiały. `partia.js` przekazuje flagę
  w trzecim wektorze PBR (w), we fragmencie to `vPbrC.x` = −1. Szyby mają osobny rysunek i własne znaczenie tego pola.
  Płatki w P0 zmieniają metaliczność, chropowatość i normalną podkładu. Gasną z oddaleniem. Powłoka `clearcoat` ma gładką
  normalną z fazą krawędzi, matowieje na przetarciach, ranach i drobnym złomie. `swiatloKadluba.js` włącza jej połysk do limitu
  każdego źródła, odbicie nieba podlega cieniowi planety i zasłonięciu przez ring. Sprawdzenie w `tests/lakierTN.test.mjs`
  i na ujęciach `aquila-09-biodro`, `aquila-24-burta-rufy`.
- KULE LASEROWE ZAMIAST WIEŻ Z LUFAMI (użytkownik 2026-12-25: duże działa „śmiesznie wyglądają i się nie mieszczą”, ma być „bardziej na
  lasery, zamiast turretów globusy”, mniejsze i pasujące do kadłuba; Tempesty też). Obie wielkości rysuje `kula.py` z jednej liczby,
  promienia R: duża 27, mała 12 (wielka kula Augusty to duża w skali 2,3). Kula kręci się wokół własnego środka, więc nie potrzebuje miejsca na lufy i pochyla się od −12 do 85°
  (zakres należy do MODELU wieży, `RODZINY_WIEZ[rodzina].katMin / katMax`). Dolna kula sięga dzięki temu celu pod samym kilem.
- KULA NIE MOŻE WYGLĄDAĆ JAK OKO: w owiewce o kształcie migdała i z dużą soczewką miała „twarz”. Pod kulą leży kropla (`owiewka`:
  okrągłe czoło współśrodkowe z gniazdem, długi ogon ku rufie), na płaskim pokładzie okrągły `cokol`, a emiter jest krótką lufą z trzech
  pierścieni. Na barku stoi JEDNA duża kula: dwie zasłaniały sobie strzał na wprost.
- Te same kule mają modele pancernika, niszczyciela, fregaty i Argusa, tylko w innym promieniu (liczby w ich modułach broni).
- Modele do gry robi `wieze_gry.py` (`assets/weapons3d/tnGlowna|tnBateria|tnDzialko[_lod1].glb`), z własną paletą `PALETA_WIEZ_TN`
  w `wiezeTN.js`; rodziny i wyloty w `src/okrety-szkielet/walka/bronie.js` (zgodność pilnuje `walkaRdzen`).
- 30 gniazd: 10 małych kul (grupa 1, w tym 2 na dnie), 2 duże na barkach (grupa 2), 8 komór rakiet energetycznych Fulmen w grzbiecie
  z widocznymi pokrywami (grupa 3, reguła `energia-amunicja`), 10 działek obrony (4 na dnie). Broń na pokładzie stoi pochylona jak poszycie, dolna w pionie.
- „ORBIS” (`tn_orbis`, duża kula) ładuje się pół sekundy, a potem wiązka STOI NA CELU: 11 impulsów co 5 kroków fizyki, wieża cały czas
  prowadzi cel (`walka.js`, „WIĄZKA W TOKU”: gaśnie po utracie celu, w blokadzie i poza polem ostrzału). Obraz (`dziala3D.js`,
  `_wiazkaOrbis`) nakłada sąsiednie impulsy tak, że jasność jest stała, więc `burstDelay` i `ORBIS.okres` zmienia się razem. Jedno
  nagranie gra na całą serię. „ORBIS MINOR” (`tn_orbis_m`, mała kula) bije pojedynczymi impulsami o sile Tempesta Mk II.
- DYSZE MANEWROWE SĄ SKOŚNE, prostopadłe do opływowego poszycia (prośba użytkownika 2026-12-22; `DYSZE_MODELI` w `modele.js`, reguły
  `naped-gry` i `silniki`). Obudowa leży w całości na jednej blasze, z dala od złotych krawędzi, a struga omija kadłub i lufy (pilnuje
  `okretTn`). Boczne dziobowe stoją na tylnej ściance nasady skrzydeł: dalej na skrzydle burta jest cieńsza niż dysza.
- Strugi główne są niebieskie jak u Atlasa (`paletaMain` w `dysze3D.js`, napęd `atlas`).
- ZŁOTO I MIEDŹ mają w grze własne farby (`FARBY_GRY` w `eksport_gry.py`, te same w `wiezeTN.js`): metaliczność 0,92 z renderów dawała
  w czarnym kosmosie ciemny brąz. Samą barwę zmienia się bez liczenia szkieletu: `eksport_gry.py farby lod gra` (pół minuty).
- Świecące farby okrętu mają kanał zasilania w `kanalSwiatla` (`src/3d/okretySzkielet/zasilanie.js`): `TN • zar_j` idzie z ciągiem
  silników, `TN • okno_c` gaśnie i w słońcu przygasa jak okna. Farba bez kanału świeci stale, dopóki okręt ma prąd (tak ma reaktor).

## Sprawdzenie

- `node --test tests/okretTn.test.mjs` (wieże, gniazda, strzał na wprost, ścianki płyt, dysze skośne), `tests/dolneBaterie`, `tests/lodFloty`, `tests/walkaRdzen`.
- `node scripts/webgpu/gra-zrzuty.mjs --sceny augusta --query okretGracza=augusta-tn --out .tmp/augusta/gra` — Augusta: kadłub, reaktory,
  dysze, wielka kula, salwa rakiet energetycznych z bliska, energia przed i po, skala obok starszych okrętów.
- `node scripts/webgpu/gra-zrzuty.mjs --sceny aquila --query okretGracza=supercapital-tn --out .tmp/aquila` — 26 ujęć: kadłub, silniki,
  dysze manewrowe w pracy i z bliska, wieże, ogień grup (obie wieże główne muszą strzelić na wprost), rakiety, poziomy detalu, Mars i Atlas obok.
