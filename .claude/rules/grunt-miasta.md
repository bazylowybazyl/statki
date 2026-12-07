---
paths:
  - "src/game/cityPlan/grunt/**"
  - "src/3d/miasto/**"
  - "dema/drogi-miasta.html"
  - "dema/drogi-miasta.js"
  - "dema/miasto-razem.html"
  - "dema/miasto-razem-panel.js"
  - "scripts/webgpu/drogi-zrzuty.mjs"
  - "scripts/miasto/**"
  - "tests/gruntMiasta.test.mjs"
  - "tests/ukladPlan.test.mjs"
  - "tests/gestoscMiasta.test.mjs"
  - "dema/miasto-lot/**"
  - "tests/miastoLot.test.mjs"
  - "dema/budynki-miasta/**"
  - "tests/zabudowaLukow.test.mjs"
  - "tests/giecieBudynkow.test.mjs"
  - "tests/poziomyZabudowy.test.mjs"
---
# Grunt i drogi miasta w 3D, strona złożona z osiedlami (moduł + dema, niewpięte)

> Reguła obszaru. Zasady przekrojowe i indeks: `AGENTS.md`. Stan i zasady w czasie teraźniejszym.

## Stan (2026-12-05)

- Z planu miasta (`plan-miasta`) czysta funkcja `gruntMiasta(plan, { okno, bezTerenu })` (`src/game/cityPlan/grunt/`,
  bez three, DOM, Math.random) liczy SIATKI w kawałkach 1 km (warstwa 'grunt' — przyjmuje cień, 'estakady' — rzuca)
  i DANE dla późniejszych modułów: `pasy` (osie pasów ruchu z kierunkiem, prędkością, `nastepne`), `laczniki`
  (skrzyżowania: prosto / prawo / lewo / zawróć; węzły: zjazd / wjazd), `chodniki` (krawężnik i linia zewnętrzna,
  szerokość, klasa, strefa — pod propy), `przejscia`, `liniaStopu`, `filary`, `torKolei`, `wiadukty`, `lacznice`,
  `polaczenia`.
- Obraz: `src/3d/miasto/gruntMiasta3D.js` — `utworzMaterialGruntu({ rodzaje })` (jeden MeshStandardNodeMaterial, TSL;
  albedo z tabeli rodzaju × szum świata, wzory z (s, t), noc z `uNoc`), `zbudujSiatkiGruntu(dane, material)`. Moduł nie
  importuje src/game i nie czyta window / DOM.
- Pokaz dróg: `dema/drogi-miasta.html` (adres jak mapa planu + `?kadr=centrum|wezel|skrzyzowanie`, `?noc=1`,
  `?pochylenie=55`, `?zoom=`); własny WebGPURenderer, kamera ortograficzna pochylona, słońce z cieniem, post jak gra.
- STRONA ZŁOŻONA `dema/miasto-razem.html` (= `drogi-miasta.html?osiedla=1`): grunt i drogi + osiedla strony budynków
  (`dema/budynki-miasta/miasto.js`) z planu — `ukladMiasta(…, { plan })`, `zbudujMiasto({ rekord, plan, grunt: false,
  kliny })`; scena dema statków (jak strona budynków), cień za oknem zabudowy, kamera 40° jak gra, kadry centrum /
  arteria / węzeł / nabrzeże / skrzyżowanie / rondo. Widok (grupa panelu): Miasto albo PLANSZA KSZTAŁTÓW
  (`?plansza=1`) — strefy `planszaStref.js` z gruntem `gruntPlanszy` (bruk, chodnik 6 m, krawężnik i płyta po
  obrysie) i zabudową `ukladPlanszy` (`dema/budynki-miasta/uklad.js`, `zbudujMiasto({ uklad: ({ lz }) => … })`);
  kadry: cała plansza i każda strefa z bliska. Wybór PRZYCISKAMI w panelu `dema/miasto-razem-panel.js` (klik = ten sam
  adres z nowym parametrem i przeładowanie; `?panel=0` — bez panelu, harness): budynki `lz` (domyślnie — budowle
  łączone z kupionego generatora, wieże `ccg` w klinach) albo stare osiedla (`lz=0`, frakcja `zestaw`, wieże `ccg`),
  kliny (wieże / bruk), widok (miasto / plansza kształtów), układ miasta, wielkość, położenie, ziarno. Nowy
  przełącznik = grupa w `GRUPY` panelu.
- Katalogi modeli (`dema/budynki-miasta/modele/`, `ccg/`, `lz/`) nie są w repozytorium — strona złożona potrzebuje ich
  na dysku; testy czytają migawki z `tests/helpers/` (`lzSpis.json`, `pokrycieKlockow.json`).
- LOT BELLATOREM (2026-12-05, stan DOMYŚLNY strony złożonej; panel „Statek”: Bellator — lot / Bez statku, `?statek=0`;
  moduły `dema/miasto-lot/`, ładowane dynamicznie tylko na stronie złożonej): pancernik Terra Novy z gry nad miastem.
  OBRAZ (`bellator.js`): kadłub z pliku gry `assets/ships3d/pancernik-tn*.glb` (loader `parseShipGlb` / `ShipGlbBuilder`,
  materiał modeli gry `createShipMaterial({ shade: true })`, paleta `SHIP_GLB_PALETTES.tn`; bez haków Core3D), poziomy
  pełny (`_pelny`, w tle) / LOD0 / LOD1 / LOD2 wg długości na ekranie (`PROGI_LOD`, histereza) — podmiana `geometry`,
  ten sam pipeline; 21 wież gry w gniazdach z raportu eksportu Blendera (`gniazda.js`: Tempest Mk II, Helios PD, Grad /
  Cruise, w osi Yamato L; klasa `Turret` dema Atlasa, modele z Blendera dla `tempest2` / `yamato2`, skala klasy L =
  barbety modelu), wieże idą za gruntem pod kursorem; strugi czterech dysz MAIN (wyloty dzwonów z pliku: x −310,4 /
  −288,4) — kwad na osi dyszy obrócony do kamery, paleta „wodór”, moc z modelu lotu. LOT (`lot.js`, czysty): napęd gry
  `createDriveTransmission({ hullClass: 'battleship' })` (tabela `terran_battleship`) + regulator, hamulec, automat
  retro, opór i dopalacz jak `physicsStep` gracza; oś pionowa Spacja / C (jak w planie gry) z utrzymaniem wysokości; krok 60 Hz,
  obraz interpoluje. Strona (`drogi-miasta.js`): kamera za okrętem (punkt kamery = okręt, `widok.z`; dalsza płaszczyzna
  `far` o z / cos dalej), zoom kółkiem płynnie wokół okrętu, kadry panelu przenoszą okręt, okno zabudowy = pół przekątnej
  widocznego gruntu + zapas (krok 500 m, do 7 km) wokół gruntu w środku kadru, mapa cienia co klatkę, licznik lotu na
  dole (`#lot-hud`). Budynki nie zatrzymują okrętu (przelatuje przez bryły) — zderzenia, strzelanie i zniszczenia: etap 2.
- ZABUDOWA ŁUKAMI — BUDYNKI GIĘTE (2026-12-06, stan DOMYŚLNY; panel „Zabudowa łuków”: Budynki gięte po łuku / Dawna
  (wieże), `?luki=0`): strefy nieregularne PRZY ŁUKACH planu (`strefaPrzyLuku` w `uklad.js` — ramka reszty bliżej
  środka ronda niż większa półoś + 80 m, koła węzła niż promień + 125 m, placu niż droga placu + 80 m; stolica: 99 stref),
  a na planszy kształtów każda strefa, zabudowują się `zabudujStrefeLukami`
  (`src/game/cityPlan/zabudowaLukow.js`, reguła `plan-miasta`): pierzeja z ELEMENTÓW (proste szeregi z kupionego
  generatora `lz-pz-<L>-<klasa>`, L 24 / 32 / 44 / 60 / 80 m frontu, klasy `n` kamienice 4–8 pięter, `w` 8–14 z trzonem
  z ekranami, `h` pary smukłych wież 22–40 pięter dla pierścieni wewnętrznych; rodzaj `pierzeja` w spisie `lz`, pola
  `klasa` i `luk` { yF, xMin, xMax }) wygięta po linii zabudowy — łuk ronda (elipsa), koło, zaokrąglone narożniki —
  kolejne rzędy po obrysie odsuniętym w głąb (koło i elipsa: pierścienie współśrodkowe z promienistymi BRAMAMI = osiedle
  okrągłe), wieże `ccg` w środku. Pozostałe strefy nieregularne miasta — jak dotąd (`zabudujStrefe`; strażnik „reszta
  układu bit w bit” w `tests/zabudowaLukow.test.mjs`). Pomiar 2026-12-06 (stolica, 1600 × 1000): budowa strony bez
  zmian (osiedla ~3,7–4,1 s), kadr ronda 62 rysunki, 1,8 mln trójkątów (dawniej 2,9 mln — wieże zastąpione niższą
  pierzeją), pipeline'y w klatce 0. OBRAZ: gięcie w materiale (`materialCcg(…, { giecie: true })`,
  rekord instancji partii giętej dłuższy o `iBmC` = (κ, yF, 0, 0) — `utworzPartie(…, giecie)` w `miasto.js`), wzór
  `src/game/cityPlan/giecieBudynkow.js` (x — długość łuku wzdłuż frontu, y − yF — odsunięcie po normalnej, normalne
  obrócone o κ·x). ZNISZCZENIA: element gięty jeszcze bez wokseli (`zniszczenia.js` pomija pozycje z `luk` — szablon
  z prostej siatki pokazałby po pobudce budynek wyprostowany); dalekie miasto go nie rysuje (bez slotu w atlasie).
  Modele: wypiek `wypiek_lz.py … luk=1 ciecie=4` (bez płyty kwartału, jeden cokół sklepów na szereg, bryła cięta pionowo
  co 4 m), plany `plany_luk.py`, kolejka `wypiecz_luki.sh` — `.tmp/blender/miasto-ccg/` (README tam).
- POZIOMY ZABUDOWY (2026-12-06, stan DOMYŚLNY miasta w trybie `lz`; panel „Poziomy zabudowy (miasto)”: Według dzielnic /
  Bez poziomów (dawne), `?poziomy=0`; reguła `plan-miasta`, `poziomyZabudowy.js`): `ukladMiasta` liczy poziom miejsca
  (`poziomyMiasta`: centrum = koło placu planu do `rCentrum`, bez planu — kapitol + zapas zespołów; `rhoSrednia` =
  (pas + 1) / 2). Poziomy 1–2: pełne oczka to kwartały z elementów pierzei (`szablonKwartalu` — blok obwodowy: dwa pierścienie
  kamienic z zaokrąglonymi narożnikami i element w środku; odmiana z haszu oczka, obrót 0 / π — `pozycjaZSzablonu`),
  w `budowleLaczone` bez budowli wielkich; poziom 3: kwartały wieżowe `lz` bez
  budowli wielkich; poziom 4: jak dawniej (centra, megabudynki, landmarki). Strefy nieregularne — KAŻDA zabudową łukami
  z klasami poziomu (wieże od 3; na 1–2 rzędy idą do środka strefy). Stolica: ~39 tys. pozycji (elementy n 16,8 tys.,
  w 17,3 tys., h 3,0 tys., m 243; kwartały wieżowe 1479, megabudynki 78, centra 34, landmarki 6, wieże `ccg` 67; wg
  poziomu 1 — 13,6 tys., 2 — 19,6 tys., 3 — 3,5 tys., 4 — 2,4 tys.), układ ~2–3,8 s w Node (jak bez poziomów). Pomiar
  2026-12-06 (strona, 1600 × 1000): osiedla 2,9 s, od startu 10,2 s, kadr Poziom 2 — 6,6 tys. instancji, 3,5 mln
  trójkątów, 61 rysunków, CPU renderu ~1 ms; pipeline'y w klatce 0. Kadry `poziom1`…`poziom3` (przyciski
  „Poziom 1–3”, klawisze 7–9): dzielnica poziomu z największą liczbą budowli; poziom 4 — kadr Centrum. PLANSZA POZIOMÓW
  (panel „Widok”: Plansza poziomów, `?plansza=2`, `strefyPoziomow` w `planszaStref.js`): pełny blok, łuk ronda i koło
  w czterech kolumnach (strefa ma `poziom` i `grupa` p1…p4; `ukladPlanszy` z `s.poziom`, na MEGA co trzecie oczko
  landmark); kadry `poziomy` i `p1`…`p4` — zbliżenie na łuk ronda poziomu (strefa z `zblizenie`, `kadrPlanszy`). Elementy MEGA: na razie jeden gięty (`lz-pz-96-m`, 445 m);
  64 i 130 m czekają na wolną pamięć (wypiek ~1,8 mln trójkątów źródła zjadał ~5 GB wolnej pamięci).
- Niewpięte: propy, ruch pojazdów, budowle szczególne na działkach (zastępczo kwartały), planeta, gra.

## Decyzje użytkownika

- 2026-12-03, po pierwszym złożeniu: „zbyt rzadko, oczekuje zatloczonych dzielnic i budynkow obok siebie. prawdziwe
  miasto nie ma takich luk - wszedzie cos jest” — każdy kawałek ziemi jest budynkiem, ulicą, placem albo nazwanym
  parkiem; resztek trawy i pustych płyt nie ma. Po zagęszczeniu: „tak znacznie lepiej”.
- 2026-12-03: budynki z kupionego generatora (`lz`, `ccg`) są stanem DOMYŚLNYM strony złożonej; warianty przełącza się
  przyciskami na stronie, nie flagami w adresie („prosze porządne demo z klikaniem zamiast flagami”).
- 2026-12-03: „programujemy nieregularne strefy, kola,elipsy oraz niestandardowe ksztalty” — strefa przy rondzie (kąt
  prosty z jednej strony, łuk elipsy z drugiej) zabudowuje się po łuku; grunt idzie po tym samym obrysie (moduły
  i zasady: reguła `plan-miasta`).
- 2026-12-05: „zrobimy cos »szalonego« - wgrasz mi tam statek z gry - belleatora (tego z blendera) tak zebym mogl nim
  latac - tak samo jak w grze ale z ta roznica ze gora/dol i wlaczysz - nastepnie wgramy fizyke znsizczen i strzelanie
  w budynki”, „naraziebellator i latanie po mapie” — etap 1 (okręt i lot) zrobiony; etap 2 — fizyka zniszczeń budynków
  i strzelanie w nie (wieże mają już `fire` z wylotami luf w świecie, moduł miasta — `trafienie(x, y)` ze stanami
  klocków 0 / 1 / 2).
- 2026-12-06: „teraz rodzaje zabudowy. level 1 - niska, level 2 - średnia, level 3 - wysoka, level 4 - MEGA” — cztery
  poziomy zabudowy (strefa / dzielnica ma poziom). Moja interpretacja (nie jego słowa): w generowanym mieście poziom maleje
  od środka (MEGA w śródmieściu, niska na skraju); dawny wygląd — przycisk „Bez poziomów”.
- 2026-12-06: na pytanie o nowe typy budynków z kupionego generatora wybrał „Zabudowa przy rondzie”, a w trakcie
  dopisał: „brakuje ci budynkow eliptycznych, rysujacych i genberujacych sie po roznych lukach”, „osiedle okragle tez”
  („takie tipy”) — przy rondzie i w strefach z łukami stoją budynki GIĘTE po łuku (dowolnym: elipsa, koło, zaokrąglenie),
  a koło / elipsa to osiedle okrągłe z pierścieni. Moja interpretacja (nie jego słowa): pierścień identycznych wież
  przy rondzie zastąpiła pierzeja gięta; dawny wygląd został przyciskiem.

## Zasady (rozstrzygnięcia sesji, nie decyzje użytkownika)

- Przekroje z klas planu (`przekroje.js`): ulica 2 + 2 pasy 3,5 m, chodniki 5,5 m, podwójna linia; dojazd 1 + 1;
  aleja 3 + 3, pas zieleni 10 m, chodniki 13,5 m; arteria 4 + 4, pas zieleni 8 m, chodniki 16 m; autostrada 4 + 4
  × 3,75 m, pobocze 3 m, bariery. Ruch prawostronny. Droga na linii siatki szerszej niż jej przekrój (siatka gęsta
  planu, `e.szer` krawędzi) — chodnik dopełniony do szerokości linii, płyty bloków zaczynają się na jego krawędzi.
- Wysokości: teren 0, jezdnia 0,02, farba 0,04, chodnik i płyty 0,15 (krawężnik), estakada 12 m (płyta 1,8 m),
  tor kolei 24 m (garb +8 m przy skrzyżowaniu z linią o niższym numerze), woda −2,2 m.
- Połączenia: 2 ramiona tego samego przekroju i skręt < 40° — styk na skos; inne — ŁATA: ramiona cofnięte do końca
  łuku naroża (promień `R` przekroju), naroża chodników z krawężnikiem, przejścia na ramionach, linia stopu na
  skrzyżowaniu ze światłami.
- Autostrada: obwodnica 12 m; wylotowa w węźle zaczyna się w poziomie gruntu i wznosi przed pierwszym przejazdem, na
  końcu w terenie schodzi do 0. Arteria w kole węzła (1,3 r + 110 m) ma przekrój autostrady. Pod estakadą w obrysie
  miasta — utwardzony pas 70 m (pod drogami gruntu i płytami).
- Węzeł 4-ramienny: w każdej ćwiartce łącznica (skręt w prawo) i pętla 270° (skręt w lewo); półkoniczyna — same
  łącznice. Łącznica wchodząca na pole celu znika. Przy styku łącznicy bariera głównej jezdni znika (pas włączenia).
- Filary: autostrada co 40 m, nie na jezdni w poziomie gruntu ani na łącznicy; kolej co 42 m — słup w pasie
  środkowym, brama nad jezdnią bez pasa środkowego, słup poza drogą.
- Płyty: oczka zabudowy / działek / celów na 0,15 m (położenia z osi planu — `osiePlanu`), krawędź na kwartale przy
  linii między blokami; działka węzła i plac bez płyt; park — rodzaj `park`; kosmodrom — płyta jak plac; pole celu —
  krąg na płycie; reszta strefy nieregularnej (`plan.strefyZabudowy[].reszta`) — płyta po obrysie kształtu
  (`naTrojkaty`, tol 0,05 m: łuk, nie schodki), krawężnik na krawędziach bez płyty oczka obok; oczko celu przy planie
  ze strefami nie ma płyty pola (poza kręgiem jest resztą strefy); wyspa ronda — elipsa zieleni z krawężnikiem. Ziemia
  w obrysie poza zabudową, drogami, placem i parkami — rodzaj `bruk` (płyty 8 m); za obrysem teren (trawa, pola).
  Teren z maski lądu (morze, kanał): kwadraty maszerujące 20 m w kawałkach z wodą, ściany brzegu.
- Noc: emisja = albedo × barwa × plama latarni (`noc.w` — odstęp latarń; < 0 — plama okrągła łaty; > 1000 — kratka
  placu 64 m, tło poświaty 62%), tło 30%; linie świetlne (barierki autostrad, pas środkowy, belka kolei, peron,
  pierścień kapitolu) — emiter HDR > 1.
- Lot Bellatorem: w płaszczyźnie liczby i klawisze gracza w grze (W — ciąg 325 j/s² z obrotami rdzenia, limit 643 j/s;
  S — hamulec 400 j/s², wsteczny od 22 j/s do 0,4 limitu; W + S — sam hamulec; A / D — 30°/s przy 34°/s², puszczony ster
  gaśnie tym samym przyspieszeniem; Q / E — 80 j/s²; Shift — ciąg × 2,5 do 1440 j/s, bez paliwa dopalacza); obrót bez
  pchnięcia w bok odchylonych dysz głównych (gra je ma). Pion (`PION`): 140 j/s², do 280 j/s, puszczone Spacja / C — pion
  gaśnie 240 j/s² (wysokość stoi), środek okrętu 110–2000 m, start 720 m nad punktem kadru (najwyższe budowle stolicy
  ~650 m, kapitol na placu 625 m), dziobem na północ. Poza obrazu: przechył w zakręcie i przy Q / E (do 12°), pochylenie
  przy wznoszeniu (do 8°), struga: jałowy 0,12, ciąg 1, dopalacz 1,5. Kadr: wysokość okna ≈ 1300 m na starcie, zoom
  0,15–8 px/m. Cel wież — grunt (z = 0) pod kursorem.

## Weryfikacja

- `node --test tests/gruntMiasta.test.mjs` (3 miasta): powtarzalność, bez NaN i trójkątów zdegenerowanych, bez
  długich trójkątów (krawędź nawierzchni < 250 m), jezdnie poza polami celów i działkami, ciągłość pasów, prześwit
  wiaduktów ≥ 5 m, 8 łącznic w węźle 4-ramiennym.
- `node --test tests/ukladPlan.test.mjs` — plan na siatce stałej z samą zabudową = układ bez planu (bit w bit); bryły
  tylko na oczkach „zabudowa” (strefy nieregularne i zastępcze — osobno); klocków co najmniej tyle, co bez planu;
  ziemia przy łukach rond zabudowana (≥ 90% próbek 30 m za pierścieniem).
- `node --test tests/gestoscMiasta.test.mjs` — tryb `lz`: każde oczko zabudowy i działka zastępcza z klockiem,
  pokrycie terenu budowlanego płytami i bryłami w strefach, puste pasy > 30 m.
- Bilans powierzchni: `node scripts/miasto/bilans-miasta.mjs [--lz 1] [--zestaw neon] [--maski
  .tmp/miasto-gestosc/maski-klockow.json] [--out …]` (raster 5 m z warstwy gruntu i masek modeli, mapa PNG — magenta
  = środek pustego pasa > 30 m); maski: `node scripts/miasto/pokrycie-klockow.mjs`.
- Zrzuty: `node scripts/webgpu/drogi-zrzuty.mjs [--razem]` (strona złożona: kadry dzień / noc — także `rondo-dzien`,
  `rondo-noc`; raport: czasy, rysunki, pipeline'y w klatce = 0) i `--plansza` (plansza kształtów: cała dzień / noc,
  łuk ronda, koło, wycinek, klin). Tylko gdy ciężkie narzędzia są dozwolone (użytkownik bywa w grze). Strona złożona
  idzie w harnessie bez okrętu (`statek=0`); `--statek 1` — z lotem.
- Poziomy: `node --test tests/poziomyZabudowy.test.mjs` (próg poziomów, kwartał z elementów w rzucie oczka i tylko
  z klasami poziomu, łuki bez klas wyższych, plansza poziomów, miasto — budowle wielkie tylko na MEGA, dawny układ
  bez poziomów); zrzuty `drogi-zrzuty.mjs --poziomy` i `--razem --kadry poziom1-dzien,poziom2-dzien,poziom3-dzien`.
- Zabudowa łukami: `node --test tests/zabudowaLukow.test.mjs tests/giecieBudynkow.test.mjs` (strefy planszy: w strefie,
  bez nakładania, front na obrysie i nie dalej niż 0,3 m za nim, gięcie w granicach; koło — pierścienie i wieże;
  miasto — gięte tylko w strefach przy rondach, reszta układu bit w bit; wzór gięcia = materiał TSL). Podgląd 2D bez
  przeglądarki: `node scripts/miasto/plansza-lukow.mjs` (`.tmp/strefy/plansza-lukow.png`, katalog ze spisu `lz`).
  W przeglądarce: `drogi-zrzuty.mjs --razem --kadry rondo-dzien,rondo-noc` i `--plansza --kadry plansza-dzien,luk-dzien,kolo-dzien`.
- Lot: `node --test tests/miastoLot.test.mjs` (napęd = tabela lotu Bellatora z gry, limity i dopalacz, hamulec
  i wsteczny, obrót, boki, pion i granice wysokości, zegar kroków i interpolacja, powtarzalność, gniazda i skale wież,
  dysze, progi poziomów szczegółów). W przeglądarce: `__drogi.lot` (`wejscie.naprzod = true` … — jak klawisze, `stan()`,
  `model`, A/B `cienCoKlatke = false`), `__drogi.stats().lot` (poza, prędkość, poziom kadłuba, rodziny wież, okno)
  i `pipelineSync` (ma być 0 także po zmianie poziomu szczegółów). Pomiar 2026-12-05 (1024 × 768, panel w tle): GPU
  ~3,3–4,5 ms na klatkę z mapą cienia co klatkę i bez (bez różnicy w szumie), CPU renderu ~4,5–7 ms z mapą co klatkę
  wobec ~3 ms bez.

## Pułapki

- `Fn` TSL zwraca węzeł, nie obiekt — barwa, szorstkość i emisja to osobne `Fn`; emisja bierze albedo z
  `diffuseColor`.
- Styk łącznicy / pętli z jezdnią główną (uwaga użytkownika 2026-12-02, wzór: koniczyna w City Skylines): pas
  zjazdu wyrasta klinem ze skrajnej krawędzi jezdni, pas włączenia zwęża się do 0; krawędź jezdni głównej przy styku
  przerywana, między rozchodzącymi się jezdniami malowany klin, dopiero za nim bariery. Pas na pełnej szerokości obok
  jezdni czytał się jak „droga widmo”.
- Naroże łaty między ramionami prawie w jednej linii: punkty styku łuku krawężnika uciekają na kilometry — styk
  dalej niż min(cofnięcie, 4 × szerokość pasa) → naroże proste (test „bez długich trójkątów”).
- Węzeł planu typu `wezel` to dwa połączenia warstwy: grunt i estakada — klucz `węzeł|poziom` z wysokości końca biegu.
- Pozycje oczek ZAWSZE przez osie planu (`osiePlanu` / `srodekOczkaW` / `prostokatDzialki`) — `i · 250` jest błędem
  na siatce gęstej (linie między blokami mają szerokość drogi).
- Lot: tabela lotu bierze się z napędu gry (`naped.flightSpec` — `playerFlightSpec`, wpis kadłuba + domyślne klasy), nie
  z surowego `SHIP_FLIGHT_SPECS.terran_battleship` — ten nie ma pól klasy (`reverseSpeedFrac` → NaN).
- Plik gry Bellatora nie ma materiału `zar` (`E_ENGINE`) — żaru dzwonów z palety nie będzie; dysze świecą strugą
  (`DYSZE_BELLATORA` liczone z geometrii pliku). Wieże z pliku są wycięte (narzędzie `statki-glb-gry.mjs`) — bez wież
  z `gniazda.js` na pokładzie zostają puste barbety.
- Punkt kamery w locie to OKRĘT (z > 0), więc grunt w środku kadru leży z · tg 40° dalej na północ — okno zabudowy
  i cień idą za gruntem w środku kadru (`srodekGruntu`), nie za (x, y) okrętu.
