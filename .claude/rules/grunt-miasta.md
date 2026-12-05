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
---
# Grunt i drogi miasta w 3D, strona złożona z osiedlami (moduł + dema, niewpięte)

> Reguła obszaru. Zasady przekrojowe i indeks: `AGENTS.md`. Stan i zasady w czasie teraźniejszym.

## Stan (2026-12-03)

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
  łuk ronda, koło, wycinek, klin). Tylko gdy ciężkie narzędzia są dozwolone (użytkownik bywa w grze).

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
