---
paths:
  - "src/game/hullDesign/**"
  - "src/3d/hullDesign/**"
  - "dema/kreator-kadluba-*"
  - "tests/hullDesign*.test.mjs"
---

# Kreator kadłubów: projekt, klocki, kompozytor, stocznia

> Reguła obszaru. Claude Code wczytuje ją sam, gdy czytasz albo edytujesz plik pasujący do `paths`. Zasady przekrojowe i indeks reguł: `AGENTS.md`. Odnośnik „§ X” = nagłówek sekcji w tej albo innej regule (`grep -rn "## X" .claude/rules`). Nową wiedzę o obszarze dopisuj tutaj: stan i zasady w czasie teraźniejszym, historię i wyniki pomiarów — do `docs/`.

## Stan i podział

Kreator to demo z czystymi modułami, **niewpięte do gry**. Ma kiedyś zastąpić sprite'y kadłubów: z małego JSON-a liczy ten sam
pakiet co sprite (alfa → belki, albedo, mapa powierzchni HullSurface, emisja, mocowania). Opis formatu, wyglądu i narzędzi:
`docs/KREATOR-KADLUBA.md`; plan „stoczni z klocków” (etapy 1A–4): `docs/PLAN-KREATOR-STOCZNIA.md`.

- `src/game/hullDesign/` (czyste, bez three i DOM): `hullDesignSchema.js` (format, normalizacja, `expandHullDesign` — lustro,
  części, kasztele, klocki → zwykłe bryły), `hullDesignGeometry.js` (pola odległości poziomów, metryka ośmiokątna, alfa fizyki,
  komórki belek), `hullDesignBlocks.js` (KLOCKI: paleta, wielokąty, suma / różnica wielokątów, szczelina płyt),
  `hullDesignBuildable.js` (strażnik `isPlayerBuildable`), `hullDesignParts.js`, `hullDesignCastles.js`,
  `hullDesignSystems.js` (sieć systemów: kto z kim), `hullDesignSystemSlots.js` (sloty systemów presetów),
  `hullDesignPipes.js` (trasy sieci, kontrola `pipeNetworkCheck`, raster, martwe kable `markPipeNetPower`), `hullDesignBoard.js`
  (układ maszynowni „jak płytka drukowana” — § „Układ maszynowni”), `hullDesignShell.js` (pancerz z obrysu — § „Pancerz
  z obrysu”), `hullDesignRegularize.js` (standaryzacja wielokątów `reg`), `hullDesignPresets.js`
  (presety — tylko elementy edytora gracza), `hullDesignRecipe.js` (receptura, mocowania), `hullDesignClass.js` (klasa
  okrętu: limity mostka, bilans mocy rdzenia, straż akcji); dane klas i rdzeni — `src/data/shipClasses.js`;
  `hullDesignBuild.js` (budowa etapami z pamięcią — § „Budowa: worker i pamięć etapów”) z workerem
  `hullDesignBuild.worker.js` i klientem strony `hullDesignBuildClient.js`, `hullDesignHalf.js` (float16 bez three),
  `hullDesignPaint.js` (pędzel — § „Warstwa barw”), `hullDesignCargo.js` (ładunek statków cywilnych — § „Statki
  cywilne”), `freighters/` (presety frachtowców: zestaw `freighterKit.js`, rejestr `index.js`, plik na frachtowiec),
  `workships/` (statki robocze złomowania: zestaw `workKit.js`, rejestr, plik na statek) i `hullDesignWorkRig.js`
  (osprzęt roboczy dla gry) — § „Statki robocze (złomowanie)”,
  `warships/` (okręty z plików w tym samym formacie — superkapitał Hyperion, § „Superkapitał linii Atlasa”).
- `src/3d/hullDesign/hullComposer.js` — kompozytor TSL (pakiet z pól; mapy i passy barw), `hullDecalAtlas.js`.
- Demo `dema/kreator-kadluba-webgpu.html` / `.js` (edytor na Core3D, A/B ze sprite'ami) z dwoma interfejsami: STOCZNIA
  (domyślny, przyjazny: `dema/kreator-kadluba-stocznia.js` — § „Stocznia”) i WARSZTAT (pełny panel narzędzi,
  `?ui=warsztat`), podgląd przeciągania `dema/kreator-kadluba-podglad.js`, testy `tests/hullDesign.test.mjs`,
  `tests/hullDesignBuild.test.mjs`, `tests/hullDesignPaint.test.mjs`,
  `tests/hullDesignBlocks.test.mjs`, `tests/hullDesignNetwork.test.mjs`, `tests/hullDesignClass.test.mjs`, `tests/hullDesignDreadnought.test.mjs`, `tests/hullDesignCargo.test.mjs`, `tests/hullDesignWorkships.test.mjs` i `tests/shipClasses.test.mjs`, zrzuty `scripts/webgpu/kreator-kadluba-demo.mjs`, pomiar floty TN (IoU alfy,
  podkład do układania klocków) `scripts/kreator-tn-ab.mjs`, gniazda broni TN z gry `scripts/kreator-gniazda-tn.mjs`,
  sprawdzenie jednego presetu z podglądem CPU `scripts/kreator-sprawdz-preset.mjs`, zrzuty frachtowców
  `scripts/webgpu/kreator-frachtowce.mjs`, zrzuty i plansza statków roboczych `scripts/webgpu/kreator-robocze.mjs`.

## Decyzje użytkownika

- Wygląd: STYL Terra Novy, nie kopia sprite'a 1:1; wzór czystego stylu — sprite Bellatora (2026-10-14). Fazy 45° zostają.
- „Stocznia z klocków” (2026-10-20): gracz składa każdy kadłub z palety prostych kształtów; flota TN ma się dać zbudować tym
  samym edytorem „bez czitowania” — preset zawiera tylko narzędzia gracza (klocki na siatce, kasztele, części, moduły,
  naklejki, pióro do 16 pkt), bez obrysu sprite'a. Pilnuje `isPlayerBuildable` na wszystkich presetach (test). Flota TN
  jest z klocków (etap 1B): IoU alfy ze sprite'em ≥ 0,9 (test), najwyżej 60 klocków na połowę okrętu.
- Systemy (rdzeń, mostki, silniki, ładownie, zbiorniki) mają stałe miejsca dla klasy i kadłuba; kable i rury wynikają
  z systemów i biegną rowami między płytami (etap 1C).
- Edytor jak w Spore (2026-10-21): elementy przeciąga się z przyjaznej palety kart na okręt (drag & drop), BEZ siatki
  i kolorowych („zielonych”) obrysów — widać sam okręt i elementy; dużo podstawowych kształtów z przeciąganiem
  i powtarzaniem, żeby przyjemnie budowało się też od zera. Dawny panel zostaje jako „Warsztat”.
- Klasa okrętu z mostka i rdzenia (etap 2, 2026-10-21, `docs/PROPOZYCJA-KLASY-MOSTEK-RDZEN.md`): klasy I–VI (Fregata,
  Niszczyciel, Krążownik, Pancernik, Kapitał — lotniskowiec to rola, Superkapitał); Atlas poza drabiną (unikat fabularny
  klasy VI); limity mostka TWARDE (edytor nie pozwala ich przekroczyć), moc rdzenia — limit MIĘKKI (urządzenia ponad moc
  gasną wg priorytetu gracza, zapas mocy w napęd); liczby z tabel propozycji, moc rdzeni skalibrowana na domyślnym
  uzbrojeniu NPC.
- Malowanie barwami nacji (2026-10-23): „teksturowanie osobno, żeby można było »malować« barwami nacji” — warstwa barw
  (paleta nacji, pędzel, naklejki) zmienia się bez przebudowy kadłuba; piraci mają własny znak BEZ czaszek.
- Statki cywilne — frachtowce (2026-10-27): rola cywilna na tych samych progach powierzchni I–VI z cywilnymi nazwami klas;
  frachtowce o RÓŻNYCH KSZTAŁTACH — „średnio mi się podobają te frachtowce z gry” (sprite'y ruchu mają jedną anatomię),
  więc presety ich nie odwzorowują; paleta „Frachtowiec”; ładunek jako warianty ładowni (stelaż kontenerów, zasobniki)
  i zbiorniki ładunku (walce, kule); zakres — demo kreatora (wpięcie do ruchu v2 to osobny etap).
- Statki robocze złomowania (2026-11-10): złomowanie to proces — złapać i usztywnić wrak → wypompować paliwo →
  zdemontować silniki, reaktor, bronie → pociąć kadłub; lasery tnące i dźwigi siedzą w ZWYKŁYCH GNIAZDACH BRONI, jeden
  statek może mieć i lasery, i dźwigi (tnie, łapie i ładuje do własnej ładowni albo do statku obok); „od góry” (dźwig
  + ładownia otwarta od góry) i „rampą / paszczą” to RÓŻNE sposoby ładowania; statki: złomiarz, paszcza, młyn (daje
  surowiec „złom”, nie stal), rafineria przy młynie, frachtowiec z rampą jak w samolocie transportowym, dźwig
  z damperami.
- Układ maszynowni (2026-11-14, ocena makiet trzech wariantów, `docs/PROPOZYCJA-kreator-plytka.md`): „Lepsze gorsze, są
  inne. Każdy lepszy, świecenie za jasne, brakuje mi wieżowców zabudowań podobnych do miasta a'la executoner palpatina.
  No i pancerz - wciąż jest modułowy i spójrz na dziub - generator musi mieć możliwość narysowania ciągłego kadłuba bez
  przerwań. Jednolity. Lecimy dalej”. Odczytanie ORKIESTRATORA (nie użytkownika): każdy wariant lepszy niż dziś, żaden
  nie wskazany → domyślny A, B i C wybieralne polem projektu; świecenie chciane, ale dużo słabsze i rzadsze; miasto
  (wieżowce) i ciągły pancerz to osobne tematy (3 i 2).
- Ciągły pancerz (2026-11-14, temat 2, `docs/PROPOZYCJA-kreator-pancerz.md`): „pancerz wciąż jest modułowy i spójrz na
  dziub - generator musi mieć możliwość narysowania ciągłego kadłuba bez przerwań. Jednolity.”; „musze zobaczyc
  w generatorze”; o rowie osi drednota: „row otwary wzdluz osi to znaczy ze nie jest zakryty na srodku pancerzem? jesli
  o to chodzi to tak”. Rytmu nie wybrał — ma je przełączać na żywo; odczytanie ORKIESTRATORA: wszystkie trzy rytmy
  wybieralne, domyślnie A; flota TN bez zmian (skorupa to opcja), drednot na skorupie z rowem osi.
- Miasto na grzbiecie (2026-11-14, temat 3): „brakuje mi wieżowców zabudowań podobnych do miasta a'la executoner
  palpatina”, „miasto będzie 3d”; po demie: „w grze/generatorze chcę 3d gta style (tak jak w grze)”, „»cały okręt«
  wszystko spłaszcza” — widoki z góry w perspektywie (kamera passa FG gry), płaska tylko jako A/B. § „Miasto 3D”.
- Superkapitał linii Atlasa (2026-10-27): „statek supercapital w kształcie Atlasa o kolorach podobnych do Atlasa
  (czerń / szary)”; szkic Atlasa to „bardziej battleship — za krótki na superkapitała” — preset bierze ze szkicu UKŁAD
  sekcji, nie proporcje (dłuższy, smukły kadłub w limicie klasy VI).

## Budowa: worker i pamięć etapów

- Każda zmiana projektu → `requestBuild(fast)` (historia + `scheduleBuild`) → worker budowy: etapy z pamięcią po
  kluczu wejścia (`hullDesignBuild.js`: rozwinięcie → GEOMETRIA (bryły rozwinięte, styl, detal, rozdzielczość) →
  rowki → SIEĆ (moduły, rury, ustawienia sieci + geometria) → MOC (martwe kable) → klasa / receptura / mocowania →
  PAKIETY tekstur float16 → przy pełnej budowie alfa fizyki i komórki). Klucze pomijają odwołania `part` / `castle`
  i `mirrorOf`. Kontrola sieci, systemy i spójność ramy (`res.checks`, `field.integrity`) przychodzą PO obrazie —
  panele odświeżają się drugi raz; kod strony nie liczy `hullFrameIntegrity` na nowym polu sam (bierze ostatnią znaną).
- Nowa ścieżka edycji woła `requestBuild` (jak dotąd); nowe pole projektu czytane przez etap → do klucza tego etapu
  (`kGeo` / `kPipes` w `hullDesignBuild.js`), inaczej pamięć odda stary wynik. Pakiety (`packHull*`) muszą dawać te
  same bity co ścieżka bez pakietów w `HullComposer.setDesign` (test `hullDesignBuild`).
- Przeciąganie (`fast`): pole w połowie rozdzielczości, sieć z poprzedniego podglądu na tej samej siatce (`pipesStale`;
  A* dopiero po puszczeniu), kompozytor `render()` bez odczytu, obraz z celów kompozytora na kwadzie podglądu (ciało gry
  ukryte `hideHexVisual`), BEZ ciała gry. Nowsza praca przerywa starszą na granicy etapu, gdy nowa albo trwająca jest
  pełna; podgląd w toku kończy się i pokazuje.
- Pole na stronie (`S.field`) ma `levels`, `loops`, `grid`, pudła, `expanded`, `pipeNet`, `packed` — bez `oct`,
  `dome`, `groove`, `pipeTex` (są tylko w pakietach). Ciało gry: alfa fizyki i komórki z workera, albedo i mapa
  powierzchni z odczytu (ALB, SURF; emisja na żądanie widoku — `readEmission`), kanwy CPU (`willReadFrequently`:
  odczyt kanwy z GPU w `createHull` czekał na kolejkę), kanwy i kadłub w osobnych zadaniach.
- Miniatury palety (`composerExclusive`) zajmują kompozytor między budowami (`S.thumbBusy`); po nich cele kompozytora
  mają cudze mapy — `composer.mapsRev` ≠ `S.mapsRev`, ścieżka barw robi wtedy pełny render z pakietów `S.field`.
- Pomiar: `node scripts/webgpu/kreator-plynnosc.mjs` (rytm 60 Hz — bez niego headless zapycha kolejkę GPU; długie zadania
  ma być 0 przy edycjach Custosa…Colossusa), liczby — `docs/KREATOR-KADLUBA.md` § „Płynność edycji”.

## Warstwa barw (malowanie barwami nacji)

- Kompozytor: GEO, EMIS (bez barwy okien — siła okien w kanale A; okna i mostek dokładają `winE`, nie `winC`) i SURF to
  MAPY (tylko kształt); BASE, ALB i EOUT — PASSY BARW (`p.colors`). Barwy: `setColors(design, pędzel)` (paleta
  z nadpisaniami `design.paint` + tabela pędzla w wierszach 12+ `U.pal`, mapa pędzla przy nowym kluczu), `setDecals`,
  `renderColors()`, `bakeColors()`; gra (etap 3, niewpięte) — `bakeLiveries` (mapy raz, barwy po kolei).
- Nowa barwa używana w passach map → przenieś ją do passu barw (jak okna: siła w mapie, barwa w ALB / EOUT), inaczej
  zmiana palety nie odświeży obrazu ścieżką barw.
- Palety (`HD_PALETTES`): Terra Nova, frakcje gry (`HD_FACTION_PALETTE`: mars, inner, belt, outer, pirate), Atlas,
  Atlas — czerń (`atlasDark`: grafit i szarość sprite'a Atlasa, emblemat `wing`), Cywilny, Frachtowiec, Roboczy (`work`). Żadna barwa poza oknami nie może zapalać `hullGlowMask` (test `hullDesignPaint`); `glowSafeLinear` ścisza
  niebieski do 0,38 przy czerwonym < 0,25 (zgodnie z maską). Emblemat nacji `HD_PALETTE_EMBLEM` (piraci — `raider`,
  bez czaszek), barwa `HD_PALETTE_EMBLEM_COLOR`; emblemat z wyboru palety ma `nation: true`.
- Pędzel: `paint` na klocku (nie wycięciu) albo kasztelu — slot `HD_PAINT_SLOTS` albo '#rrggbb' (`normalizeHullPaint`);
  płyty w tej barwie zamiast płyty / nadbudówki palety (`plateC`). Raster `hullPaintLayer` na siatce pola (2 × 2
  próbki; R — indeks w tabeli, A — pokrycie), barwy slotów rozwiązuje kompozytor z palety w chwili wypieku. Nowy
  element do malowania → `hullPaintStrokes` + walidacja w normalizacji.
- Warstwa barw nie zmienia geometrii: `hullDesignShapeKey` pomija `palette`, `paint` (projekt, klocki, kasztele),
  `decals` i `name`. Nowe pole tylko-barwne → dopisz do pomijanych; pole zmieniające kształt, sieć albo mapy NIE może
  być na tej liście (ścieżka barw pokazałaby stary kształt).
- WYGLĄD kompozytora — `bevel`, `round`, `panels`, `windows` i „okna → albedo” — nie zmienia pola, sieci ani ciała gry
  (żaden czysty moduł ich nie czyta): `hullDesignLookKey` je pomija, a ścieżka wyglądu (`runColors(rev, true)`) robi
  wszystkie passy na polu i pakietach ostatniej budowy, albedo i mapę powierzchni kopiuje na GPU do skóry
  (`HullSurface._entries` — gdy wysłana; inaczej z odczytu). Pole i sieć od zera należą się tylko przy `detail`,
  gęstość sieci liczy samą sieć. Nowe pole czytane przez czyste moduły NIE może trafić do pomijanych.
- Demo, ścieżka barw (`runColors`): ten sam klucz kształtu co POKAZANY pełny obraz (`S.shownShapeKey`; podgląd go
  zeruje) i wolna budowa → passy barw, albedo z celu ALB kopiowane na GPU do tekstury skóry kadłuba
  (`acquireHullVisualTexture` + `copyTextureToTexture`, mipmapy robi three), kanwa CPU odczytem w tle tylko poza
  przeciąganiem. Obraz = pełna przebudowa (0 różnych bajtów — `kreator-barwy.mjs`, `zgodnosc`).

- Drednoty (2026-10-21, `docs/BRIEF-drednot.md`): klasa VII ponad drabiną, TYLKO NPC — gracz jej nie wybierze; drednot
  Terra Novy i piracki „Vengeance” w kreatorze z klocków (styl floty, „bez czitowania”, rama w jednym kawałku) do oceny.

## Klocki

- Format: bryła `{ kind: 'block', shape: 'rect' | 'trap' | 'tri' | 'arc', x, y (środek), w, h (PEŁNE wymiary — inaczej niż
  'rect' i kasztele), rot (rad, przyciągany do 45°), flip, level (domyślnie 1), op, gap, mirror, c / a / b / arc / ri }`.
  Mało rodzajów, wpis palety (`HD_BLOCK_PALETTE`) = ustawienie parametrów. Nowy kształt: wpis palety (z `group` —
  `HD_BLOCK_PALETTE_GROUPS`) i rozpoznanie w `hullBlockPaletteId` (test: każdy wpis rozpoznaje się jako on sam); nowy
  rodzaj — dopiero gdy parametry nie wystarczą (`normalizeBlock`, `blockLocalLoops`, `blockGridViolations`,
  `hullBlockPaletteId`, test). Paleta: 22 kształty w grupach Proste / Skosy i kliny / Łuki — sześciokąt, romb i grot to
  prostokąt z fazami do połowy krótszego boku, ośmiokąt — fazy ~0,29 boku, owal — elipsa w pudle, łuk i narożnik — łuk
  z pierścieniem. `hullBlockPaletteId` patrzy też na proporcje (kwadrat, belka ≥ 4 : 1, kolec, owal), więc nazwa klocka
  zmienia się z rozmiarem.
- SIATKA: klocki w j. świata na siatce projektu `design.grid` — krok ustalany przy tworzeniu projektu
  (`hullDesignGridStep(detail)`: ~4 jd, potęga dwójki), potem stały. Suwak `detail` zmienia detal (rowy, płyty, nity), nie
  rozmiar okrętu. Strażnik: wymiary i parametry co krok, krawędzie pudła na siatce przy obrocie co 90°, środek co pół kroku
  przy 45°.
- Rozwinięcie (`expandHullBlocks`) w miejscu PIERWSZEGO klocka na liście brył: rama = suma pełnych obrysów, płyty poziomu L =
  suma płyt klocków z poziomem ≥ L, wycięcia = suma klocków-wycięć (tną wszystkie klocki, kolejność między klockami nie gra
  roli). Płyta klocka = obrys bez pasa `gap / 2` jd wokół SĄSIEDNICH klocków-płyt (różnica z poszerzonymi sąsiadami);
  nachodzące klocki scalają się w jedną płytę, klocek ramy (poziom 0) nie jest sąsiadem (płyta dochodzi do niego); przy burcie
  brzeg `rimDu` jd przez przycięcie do pola ramy (`clip: 0` + `clipIn`). Wartości domyślne z obrysu sprite'ów TN
  (`HD_BLOCK_TUNE`: rów 12 jd, brzeg 1,5 jd).
- **Pułapka: styk dwóch brył przez `min` pól daje SZEW** — na wspólnej krawędzi pole = 0 (kompozytor liczy profil płyty wprost
  z pola: rowek w płycie, w alfie półprzezroczysta kreska). Dlatego klocki łączą się sumą geometryczną (`polygonUnion`:
  kawałki krawędzi poza innymi wielokątami, wspólna krawędź o przeciwnym kierunku znika), a nie przez pole. Bryły spoza
  klocków (wielokąty, części) łączą się dalej `min` — stykające się dokładnie dają szew.
- Edytor warsztatu (narzędzie N): mysz i klawisze w sekcji „KLOCKI” na końcu `dema/kreator-kadluba-webgpu.js`; haki w kodzie
  dema są jednolinijkowe (`blockDown` / `blockDrag` / `blockUp`, `drawBlocks`, `syncBlockPanel`). R / F / X / Del działają
  tylko w narzędziu Klocki (poza nim R to rowek). Cofanie: zrzut JSON w `requestBuild` bez przeciągania — nowa ścieżka edycji
  ma po zakończeniu zmiany wołać `requestBuild(false)` (inaczej nie trafi do historii).

## Stocznia (przyjazny edytor dema)

- `dema/kreator-kadluba-stocznia.js` (`installShipyard(api)`; `api` = `shipyardApi()` w demie — stan, budowa, historia,
  `pick`, przekształcenia, fabryki elementów, `composerExclusive`). Domyślny interfejs; `?ui=warsztat` albo przycisk
  „Warsztat” — dawny panel (wybór pamięta `localStorage` `kreator.ui`). Skrypt zrzutów ładuje warsztat, etap `stocznia`
  przełącza sam (`__kreator.setUi`). Haki w demie: `installShipyard` przy starcie, `shipyard.draw(cam)` w `render()`,
  `shipyard.insets()` w `fit()`, `shipyard.refresh()` w `loadPreset`, bramka `S.ui === 'stocznia'` na początku obsług
  myszy i klawiszy warsztatu (`onDown`, `onMove`, `onUp`, `onWheel`, klawisze, `onBlockKey`) — nowa obsługa warsztatu
  też ją dostaje.
- Malowanie: „Barwy nacji” — klik: paleta + emblemat nacji (`applyNationEmblem`: emblematy z `nation` albo poprzedniej
  nacji podmienione w miejscu z barwą nacji, bez nich — para na pancerzu za śródokręciem); „Pędzel” (karty `brush:*`:
  sloty, Własna barwa = kolor naklejek, Gumka) — uzbrojona karta jak stempel, klik albo przeciągnięcie po klockach
  i kasztelach (`paintTargetAt`: kasztel, potem wierzchni klocek pod modułami) maluje `paint`, w trakcie
  `S.drag = { kind: 'stocznia-pedzel' }` + `requestBuild(true)` (ścieżka barw), na koniec jeden wpis cofania.
- Z lewej paleta kart (Kształty, Systemy, Ładunek, Uzbrojenie, Detale, Malowanie): przeciągnięcie karty na okręt stawia element
  (duch z kopią lustra w trakcie), klik w kartę — STEMPEL (klik na okręcie — kopia, przeciągnięcie — rząd stykających
  się kopii), kółko przy stawianiu klocka — rozmiar ×1–×4. Na okręcie: element pod kursorem świeci, przeciągnięcie
  przesuwa (Shift — kopia), upuszczenie na paletę usuwa, Esc przerywa; kółko nad zaznaczonym — rozmiar; Ctrl+D — powiel
  (po przesunięciu kopii kolejne powtarza przesunięcie), Ctrl+C / V — schowek; tło — przesuw widoku, Ctrl / Shift —
  ramka. Z prawej karta okrętu (klasa, rozmiar, gniazda, moc, wartość, lista kontrolna systemów, edytor gniazda),
  „Od zera” — kadłub wybranej klasy z kilem na osi.
- Bez siatki i obrysów poziomów (decyzja użytkownika): rysuje się tylko podświetlenie, zaznaczenie (akcent), duch,
  uchwyty i ramka; „Kontury” (O) — cienkie białe obrysy wszystkich elementów. Uchwyty rozmiaru tylko na klocku,
  który na ekranie ma ≥ 34 px krótszego boku — mniejszy chwyta się w całości (uchwyt zasłaniał środek: zamiast
  przesuwać, rozciągał).
- Wybór: moduły, części, kasztele i naklejki przed klockami, z klocków — wierzchni (ostatni na liście; `pick` dema
  bierze pierwszy). Moduły, kasztele i naklejki stawia się tylko na kadłubie (pole ramy ostatniej budowy ≤ 0) —
  upuszczone obok wracają; klocki wszędzie, z MAGNESEM: nowy klocek do 48 px od burty dosuwa się do niej po gradiencie
  pola ramy z zakładką pół kroku siatki (rama w jednym kawałku), Alt — bez magnesu, wycięcia nie przywierają.
- Nowy element palety: wpis w `buildCatalog` + fabryka w `makeObject` (moduły, kasztele, części i naklejki przez fabryki
  dema `newModule` / `newCastle` / `newPart` / `newDecal` — wspólne z warsztatem) + projekt miniatury `thumbDesign`.
  Zmiana z interfejsu kończy się `requestBuild(false)`; w trakcie przeciągania `S.drag = { kind: 'stocznia…' }`
  i `requestBuild(true)`. Stan trzymający obiekty projektu czyści się przy nowym obiekcie `S.design` (cofanie, preset,
  straż limitów mostka — `syncDesign`).
- Miniatury kart: ten sam kompozytor co okręt (projekt z jednym elementem w detalu 0,6, bez sieci), w barwach i stylu
  projektu, w tle — tylko przez `composerExclusive` (S.busy; zmiana projektu czeka w `S.pending`), wstrzymane
  w trakcie przeciągania. Drugie `composer.setDesign` poza `runBuild` bez tej osłony = wyścig z budową okrętu.
- Statki cywilne w Stoczni: lista presetów w grupach `HD_PRESET_GROUPS` (`presetOptionsHtml` — wspólny ze Warsztatem);
  „Od zera” ma wiersz klas cywilnych (`newShip(lv, role)`: rola 'civil', paleta 'freight', długi wąski kil, detal
  z typowej długości klasy `NEW_CIVIL_LENGTH`); karta okrętu — przełącznik „Wojskowy / Cywilny” (`setRole`, jeden wpis
  cofania), nazwy klas wg roli, dla cywila „Ładowność” (S.recipe.cargo) i pozycja „Ładownia” na liście kontrolnej;
  klucz karty `U.statsKey` zawiera rolę. Zakładka „Ładunek” (6 zakładek): karty `mod:cargo:v0..v3`,
  `mod:cargo_tank:v0..v1` (makeObject ustawia v / n po `newModule`; karty ładunku powiększone `CARGO_CARD_SCALE`, bo
  kontener ma stały rozmiar 16 × 8 j.), suwak „Załadunek” (`S.drag = { kind: 'stocznia-zaladunek' }` + `requestBuild(true)`
  — ścieżka wyglądu, na koniec jeden wpis cofania). Malowanie: palety bez emblematu w grupie „Barwy cywilne”.
  Warsztat: wiersz `#modvar-row` — wariant (v) i n ładowni / zbiornika ładunku (`S.moduleVar`, `applyModVariant`).
  Haki zrzutów: `__kreator.load(projekt)`, `stocznia.role / load / card`, `harness.newShip(lv, role)`; etap `stocznia`
  w `scripts/webgpu/kreator-kadluba-demo.mjs` sprawdza też część cywilną (raport → `stocznia.cywilne`).

## Flota TN z klocków — zasady

- Układ z podkładu: `node scripts/kreator-tn-ab.mjs --kadlub <okręt> --kadr x0,y0,x1,y1 --px <px/j.> --krok <j.>`
  (`--bez-projektu` — sam sprite do odczytu wymiarów). Wzorem jest burta y < 0 (sprite'y z AI są niesymetryczne).
- Szwy płyt — styk klocków (`TN_SEAM` 4 jd); rowy maszynowni — odstęp między płytami nad klockiem ramy (poziom 0).
  Rowy to korytarze sieci systemów: rdzeń, gondole, zbiornik, mostek, ładownia i gniazda mają leżeć przy jednym
  spójnym korytarzu (przejście ≥ ~6 jd, inaczej rów się rwie), dysze SIDE — na prostym odcinku burty.
- Pozycje modułów, kasztelów i naklejek są stałe; siatka floty (`grid` w `tnShip`) drobniejsza niż z detalu.
- Rama każdego presetu = jedna bryła bez otworów (`hullFrameIntegrity`, test na `HD_PRESET_KEYS`, ostrzeżenie w panelu
  klocków; osobno od `isPlayerBuildable`). Szpara między płytami nad pustką → klocek ramy pod spód (rów), nie przesuwanie
  płyt: szparę na wylot generator sieci bierze za zewnętrze, a przesunięta płyta zmienia trasy A* (skośne odcinki rur —
  test sieci TN w `tests/hullDesign.test.mjs`).
- Bellator (2026-11-22: „ten z kreatora też ma zbyt modułowy pancerz”, „kanciastość to nadal problem”): skorupa z obwódką
  i `clip`, otwarcia tylko na wnętrze sprite'a, ścięcia rogów sylwetki wycięciem ramy obróconym o 45°, `modCh` 10;
  nadbudówki bez szczelin (`gap: 0`), podział rowkami. Plansze: `scripts/webgpu/kreator-bellator-pancerz.mjs`.

## Sieć systemów (kable i rury)

- Sieć wynika z modułów (`hullDesignSystems.js`): rury paliwa zbiornik → reaktor → każda gondola MAIN i dysza SIDE, kable
  reaktor → każde urządzenie. Nowe urządzenie → `HD_POWER_LOAD` (waga = kabli w trasie), nowe źródło albo silnik →
  `HD_SYSTEM_ROLE` / `HD_FUEL_LOAD`. Kratki, klapy serwisowe TN (`hatch` v 1), naklejki i rowki nie są urządzeniami.
- Każda trasa ma dwa prawdziwe końce: przyłącze urządzenia albo węzeł / przyłącze reaktora; celów bez urządzenia nie ma.
  `pipeNetworkCheck` (wolne końce, poza obrysem, bez prądu, bez paliwa, widoczne przyłącza paliwa) daje 0 na każdym
  presecie — pilnuje `tests/hullDesignNetwork.test.mjs`.
- „Wewnątrz sylwetki” = cała szerokość wiązki (oś ± pół-szerokość) z zapasem, mierzona głębokością z transformaty
  odległości (`insideDepthSampler`), nie samym polem ramy: szew brył łączonych przez `min` udaje krawędź.
- Lustro sieci tylko wtedy, gdy każdy moduł poza osią ma bliźniaka (`modulesMirrored`); inaczej sieć liczy się na całym
  kadłubie.
- Przyłącza rur paliwa (MAIN, SIDE, zbiornik) są WIDOCZNE: ostatni odcinek biegnie rowem. Gdy przy urządzeniu rowu nie ma
  (płyta z klocków dochodzi do gondoli), generator wycina kanał serwisowy (`serviceChannel`, `HD_SERVICE_CHANNEL`)
  i liczy sieć jeszcze raz.
- Sloty systemów presetów trzyma `hullDesignSystemSlots.js` (dokładany w `hullDesignPreset()`), nie funkcje presetów;
  pozycje z tabel gry (px PNG przeliczone na układ projektu — tabela w nagłówku pliku). Moduły systemów presetu mają
  `lock`, projekt od zera (`empty`) jest wolny.
- Rysunek: bieg = materiał (3 — KABLE: korytko drabinkowe, opaski; 4 — rury paliwa) + 8 · „na płytach”, osprzęt = rodzaj
  (kody 1–9) + 16 · „na płytach”; nowy rodzaj osprzętu → gałąź w `_pipeNet` i wpis w `FIT_PRIO`. Opaski i moduły nie mogą
  być niebieskie: `hullGlowMask` zapala niebieskie albedo w grze. Przy włączonej sieci maszynownia nie ma izolinii rur
  (`HD_LOOK.net.isoCount` = 0).
- Wydajność: A* po komórkach z heurystyką na kolejce kubełkowej; zmiany mierzyć na przemian ze starą wersją (minimum
  z ≥ 9 przebiegów), w testach liczyć pracę A* albo czas CPU, nie zegar ścienny.
- Demo: graf sieci pod I, panel „Sieć systemów” (liczniki wolnych końców i wiązek poza obrysem).

## Układ maszynowni (płytka drukowana)

- `hullDesignBoard.js` (czysty): z pola po GEOMETRII i SIECI liczy na siatce PÓŁ-kadłuba (komórka 1,5 jd, wiersz 0 = oś;
  druga burta — lustro z konstrukcji) odległość od ściany rowu D (metryka ośmiokątna — szyny jako izolinie mają rogi
  45°; ściany to płyty, sylwetka, moduły, kanały serwisowe i WIĄZKI SIECI), grubość lokalną T, kręgosłup (kapsuły na osi,
  tylko T ≥ `spineMinT`), kwartały w klasach 96 → 6 jd (drzewo czwórkowe wyrównane do osi; klasy ≥ 36 jd tylko przy
  T ≥ `bigMinT`), dzielnice (rodzaj i ton elementów z hasza dzielnicy, łączenie sąsiadów w dłuższe bryły), ulice
  (izolinia E = odstęp / 2), ścieżki do szyn z przelotkami. Deterministyczny z ziarna; trasy sieci bez zmian
  (`pipeNetworkCheck` jak bez układu). Projekt bez lustra — układ tylko tam, gdzie obie burty są odsłonięte.
- Pole projektu `board: { variant: 'A' | 'B' | 'C' | 'off', seed, glow }` (`normalizeHullDesign`; domyślnie A, glow 0,
  projekt NPC — 0,35). Warianty: `HD_BOARD_VARIANTS` (A hierarchia, B magistrale, C płaska siatka). Elementy mają klasę
  WYSOKOŚCI `hc` (`HD_BOARD_HEIGHT_CLASSES`) — kanał dla zabudowy „miasta” (temat 3); dziś tylko relief.
- Budowa: etap UKŁAD po SIECI (`hullDesignBuild.js`), klucz `kBoard` = klucz sieci + wariant + ziarno (świecenie i barwy
  poza kluczem), pakiet `packHullBoardTextures` (ta sama funkcja w kompozytorze bez pakietu — te same bity; test
  `hullDesignBuild`). Przeciąganie (`fast`): tylko układ z pamięci albo ostatniej pełnej budowy (`boardStale`), nigdy
  liczony na polu połowy rozdzielczości. `buildHullField` też liczy układ (`opts.board === false` — bez).
- Kompozytor: `_board` w sekcji „MASZYNOWNIA” zamiast komórek z hasza; tekstury `boardA` (RGBA8 liniowo: D, E, ścieżki,
  T), `boardB` (RGBA8, textureLoad: numer elementu 16 bit + dziedzina), `boardE` (RGBA32F, 2 teksele na element);
  uniformy `brd*` (stałe szyn z `hullBoardParams`). Poza układem (T = 0, wariant 'off', brak danych) — dzisiejsze komórki.
  Wiązki sieci, obejmy i osprzęt rysują się NA układzie bez zmian. Barwy z palety (`rowC`, `engC`, `metal`, `pipeC`,
  `_pal(11)`) przez `glowSafeNode` — rów zostaje ciemny jak dziś.
- Świecenie (`board.glow`): krótkie odcinki DRUGIEJ szyny (hasz komórek 22 jd, ~28%) do mapy EMIS — w grze świeci tak jak
  okna: przez „okna → albedo” (`glowToAlbedo`, maska `hullGlowMask`); bazowe albedo bez niebieskiego. Skóra gry nie ma
  osobnego kanału emisji — EOUT nikt dziś nie czyta.
- Nowy rodzaj elementu → kod w `HD_BOARD_KINDS`, gałąź w `_board` (łańcuch `ElseIf` po kodzie), test. Szerokości linii
  ≥ 1,3 jd (~2 teksele przy ~1,5 teksela/jd każdego okrętu). Pomiary i A/B: `docs/KREATOR-KADLUBA.md` § „Układ
  maszynowni”; zrzuty `node scripts/webgpu/kreator-plytka-ab.mjs`, makieta CPU `node scripts/kreator-plytka-makieta.mjs`.

## Pancerz z obrysu (ciągła skorupa)

- Pole projektu `shell` (`normalizeHullShell`; brak, `false` albo `on: false` — płyty z klocków jak dotąd): `{ rhythm:
  'wzor' | 'pasy' | 'zebra', rim, bands, bandStep, ribStep, inset: { lo, hi, step, cut, axis, ch, minW } | null, keel,
  grooveW, niche }` — wymiary w jd, zakresy `HD_SHELL_LIMITS`, rytmy `HD_SHELL_RHYTHMS` (A obwódka i wpusty, B pasy
  wzdłuż burt, C pasy i żebra). Z floty TN mają go drednot i Bellator (test). `clip: true` — rytm przerwany nadbudówkami (poziom ≥ 2; wpust
  — różnica wielokątów); bez pola jak dotąd.
- `expandHullDesign` przy skorupie: klocki poziomu 1 to tylko SYLWETKA (rama), wycięcia poziomu 1 to OTWARCIA (nie tną
  pól — nadbudówki stojące w rowie zostają), po modułach `hullShellGeometry` daje PŁYTĘ = rama − otwarcia − wnęki przy
  przyłączach paliwa (kanał serwisowy gondoli, dyszy SIDE i zbiornika + `niche` jd; inaczej przyłącze schowane pod
  płytą) — jedna bryła 'poly' poziomu 1 (`blockSet: 'shell'`, clip 0 + clipIn jak płyty klocków), wstawiona za bryłami
  klocków — i ROWKI rytmu (`shell`: rim / band / rib / inset / keel; wpust ma `fill` — ton −1…1) dopisane do rowków
  projektu z kopiami lustra. `hullDesignShell.js` nie importuje schematu (schemat importuje go).
- Rytm z odległości od brzegu skorupy (burty i ścian otwarć): transformata ośmiokątna na siatce ≤ 6 mln komórek (przy
  lustrze tylko burta y ≤ 0 — odległość do ścian drugiej burty nie jest mniejsza niż do ich odbicia), izolinie →
  łamane (Douglas–Peucker). Wynik w LRU po kluczu wejścia — rozwinięcie woła się przy każdej budowie i kluczu.
- Strażnik: `shell` to JEDNA cecha projektu (`shellViolations`: rytm z listy, parametry w zakresach); otwarcia to
  zwykłe klocki na siatce. Klucze budowy biorą skorupę przez rozwinięte bryły (`kGeo`) i rowki (`kGroove`); pole
  zmienia kształt — NIE może trafić do pomijanych przez `hullDesignLookKey`.
- Sieć systemów idzie pod skorupą (koszt płyty w A*), widać ją w otwarciach i wnękach; `pipeNetworkCheck` = 0 na
  drednocie we wszystkich rytmach. Rama się nie zmienia (sylwetka z klocków).
- Kompozytor: WPUST = trzeci kanał tekstury rowków (`grooveField` wypełnia wnętrze pętli z `fill` kodem 1,5 + ½ · ton;
  pakiet `packHullGrooveTexture` ten sam), płyta wewnątrz wyżej o `HD_LOOK.panel.insetH` z fazą od rowka i ton
  ±`insetTone`; kod 0 (projekt bez skorupy) — obraz bez zmian. Siatki paneli wzdłuż osi na skorupie nie ma (`panels` 0 —
  włączenie skorupy w demie ustawia je samo); nie przywracać (decyzja: to element łaty).
- `design.modCh` [jd] — ścięcie 45° rogów krat i wrót ładowni (wygląd, ≤ 0,6 krótszego boku; brak — ostre).
- Demo: `dema/kreator-kadluba-pancerz.js` (operacje wspólne Stoczni i Warsztatu: włącz / wyłącz, rytm, suwaki, rów osi
  `addAxisTrench` dopasowany do kadłuba, układ maszynowni: wariant i świecenie); Stocznia — sekcja w opcjach zakładki
  Kształty, Warsztat — sekcje w panelu. A/B z kompozytora: `node scripts/webgpu/kreator-pancerz-ab.mjs` (stary drednot
  z historii gita, nowy, rytmy, Colossus i Bellator); test `tests/hullDesignShell.test.mjs`; pomiary — docs § „Pancerz
  z obrysu”.

## Miasto 3D (odsłonięty środek)

- Opis, koszty, wpięcie do gry: `docs/OPIS-miasto-3d.md`. Generator wieżowców `hullDesignTowers.js`, masyw
  `hullDesignCity.js` (`buildHullCity(pole, płytka)` — rów = rama bez pancerza z nadbudówkami w nim jako przeszkodami,
  grzbiet tylko przy otwartej osi ≥ 900 j.), obraz `src/3d/hullCity3D/` (partia brył, cień na kadłub, światła; graf TSL
  raz). Kompozytor miasta NIE rysuje.
- Pole projektu `city: { on, variant A|B|C, seed, density, height, lights, glow }` (`normalizeHullCityField`, strażnik
  `cityViolations` w `isPlayerBuildable`); drednot — włączone, reszta presetów bez (test). Pole jest POZA kluczem kształtu
  (nie zmienia obrazu kadłuba): miasto liczy worker budowy osobną wiadomością `city` z pola i płytki OSTATNIEJ PEŁNEJ
  budowy (`builder.city`, pamięć po kluczu układu + opcjach); `lights` i `glow` to sam obraz. Nowe pole czytane przez
  generator miasta → do `cityBuildKey` (`dema/kreator-kadluba-miasto.js`) i opcji `builder.city`.
- Demo: sekcja „MIASTO 3D” w `dema/kreator-kadluba-webgpu.js` (`cityDemoAfterBuild` po pełnej budowie, `cityDemoCheck`
  na ścieżce barw, `cityDemoSync` w `render()`, w podglądzie przeciągania miasto znika), panel „Miasto 3D” w Warsztacie
  i opcje w zakładce Kształty Stoczni. KAMERA widoku (`S.camMode`, `?kamera=`, `localStorage` `kreator.kamera`): płaska
  (ortho), „widok gry” — ortho + pochylenie ścian samego miasta wg perspektywy FG z przesadą (`S.lean`, suwak
  „Pochylenie ścian”, domyślnie 6× z oddaleniem — próba wariantu B, docs § 10) albo perspektywa = `cameraPersp` passa
  FG (35°) jako free3d (`viewCamera`); płaszczyzna z = 0 w tej samej skali — nakładki edytora bez zmian.
- BRYŁA (`src/3d/hullBody3D/`, docs § 11): obrys ramy = izolinia 0 `field.levels[0]` (rama drednota to suma brył —
  `field.loops[0]` puste), `MeshBuilder3D` + materiał floty; wierzch jako płytki dach („góra kompletnie płaska, musi
  opuścić górę w dół”, suwak „Spadek wierzchu”) z obrazem kompozytora (tekstura skóry), cokoły pod mostkami i rdzeniami
  (modele gry), miasto na wysokości wierzchu (`setTopHeight`, `topOn`). Tylko w kamerze 3D (`S.orbitView`, skóra
  kadłuba wtedy `hideHexVisual`); z góry obraz bez zmian.
- Zrzuty: `node scripts/webgpu/miasto-3d-kreator.mjs` (generator), `node scripts/webgpu/miasto-3d-zrzuty.mjs` (demo
  `dema/miasto-3d.html`); test `tests/hullDesignCity*.test.mjs`, `tests/hullDesignTowers.test.mjs`, `tests/hullBody3D.test.mjs`.

## Klasy okrętów i gniazda broni (etap 2)

- Dane i rachunek w `src/data/shipClasses.js` (czysty, bez kreatora): klasy (limit powierzchni, gniazd, ciężkich, rozmiar
  broni), rdzenie (MW), utrzymanie `0,07 · pow^0,6`, tarcza `0,5 · utrzymanie`, pobór gniazda (`energyCost` broni; brak
  broni — mediana typu i rozmiaru; `weapon: ''` — 0; rakieta 2 MW), kolejka mocy `shipPowerBalance`, napęd 0,7–1,2.
  Kreator czyta je przez `hullDesignClass.js`; gra (etap 3) ma czytać te same funkcje.
- Projekt: `bridgeLevel` / `coreLevel` (0 — z powierzchni / jak mostek; rdzeń ≤ mostek + 1), `powerPriority`. Gniazdo =
  moduł `mount` { slot, size, weapon } albo wieża `turret_*` (główne S / M / L) albo wrota `hangar` (hangarowe) —
  zawsze przez `hullDesignMountOf`, nie po typie modułu. Nowy typ gniazda → `HD_MOUNT_SLOTS` / `HD_MOUNT_MODULES`,
  wygląd w kompozytorze (`_mountLook`), pobór w `shipClasses.js`.
- Gniazda floty TN są danymi (`HD_PRESET_MOUNTS` w `hullDesignSystemSlots.js`) z `SHIP_EDITOR_DEFAULTS` gry — po zmianie
  gniazd w grze albo obrysu presetu przelicz `node scripts/kreator-gniazda-tn.mjs --zapisz` (duplikaty, pary burt,
  sadzanie na kapsułach / ramach, dosuwanie od modułów i kanałów serwisowych); test pilnuje liczby na typ, broni = NPC
  i braku nakładania. Gniazda bez pary (Bellator) wyłączają lustro sieci.
- Każdy preset mieści się w limitach swojej klasy (`HD_PRESET_CLASS`, test); Atlas II — poza drabiną
  (`HD_PRESET_OUTSIDE_LADDER`). Kalibracja: preset TN na swoim rdzeniu ma ~20% zapasu (test ± 5%) — zmiana broni NPC,
  `energyCost` albo gniazd gry wymaga przeliczenia mocy `CORE_LEVELS`.
- Niedobór mocy: `hullDesignClass` → `applyHullDesignPower(field, cls)` PRZED `composer.setDesign` (oznacza martwe biegi
  i liczy raster od nowa; trasy bez zmian). Bieg kabli: `R2.w` = materiał + 8 · na płytach + 16 · martwy.
- Demo: każda zmiana projektu przechodzi przez `classGuard` w `runBuild` (akcja zwiększająca przekroczenie limitu mostka
  wraca); nowa ścieżka dokładania gniazd → `classMountPlace` (odmowa przed akcją).

## Drednoty: klasa VII tylko dla NPC

- Klasa VII (`NPC_SHIP_CLASSES`, rdzeń R7 w `NPC_CORE_LEVELS` — moc dwóch rdzeni razem) stoi OBOK `SHIP_CLASSES`:
  drabina gracza (`SHIP_CLASSES`, `SHIP_CLASS_MAX`, `coreLevelMax` ≤ 6, `classForHull`) jej nie zna. Funkcje poziomu
  (`shipClass`, `coreLevel`, `shipClassCheck`) przyjmują 7; projekt dostaje go tylko z polem `npc: true` (normalizacja
  obcina mostek i rdzeń do VI / R6), w demie opcje VII / R7 są ukryte poza projektem NPC, `setBridgeLevel` odmawia.
  Nowa klasa NPC → wpis w `NPC_SHIP_CLASSES` + `NPC_CORE_LEVELS`, nie w drabinie.
- Superbroń klasy (`superweapon`): gniazdo wbudowane BEZ przypisanej broni bierze jej planowany pobór
  (`mountPowerMW(…, cls)`, `shipPowerBalance({ bridgeLevel })`). Gniazda nowych broni briefu (superlaser, jony,
  promienie ściągające) zostają bez broni — liczą się typową bronią gniazda — póki gra ich nie ma (etapy E2–E5).
- Urządzenia spoza gniazd: kategoria mocy `device` (`DEVICE_MW`, `hullDesignDeviceList`) — projektor studni
  grawitacyjnej `grav_proj`; generator tarczy `shield_gen` to źródło tarczy (bierze pobór tarczy; tarcza bez prądu →
  generatory martwe). Oba są systemami presetu (`HD_SYSTEM_TYPES`, `lock`) i urządzeniami sieci (`HD_POWER_LOAD`);
  wygląd TN w kompozytorze (kody 21, 22 — ostatnie gałęzie łańcucha modułów).
- Drednot TN to okręt z pliku (`src/game/hullDesign/warships/dreadnought.js`, `{ key, label, cls: [7, 7], make }`):
  sylwetka ze wzoru użytkownika (grot z zębami, 2026-11-12) w skali 8 km (decyzja 2026-11-13; kanon wzoru 17 km to 45%
  promienia Ziemi gry i 8× limit klasy) — 8 000 × 3 816 j., ~13 mln j² (limit klasy VII 15 mln). Systemy i gniazda
  stoją w pliku (jak Hyperion), nie w slotach. Gniazdo o promieniu > ~41 j. nie przejdzie testu głębokości: pole ramy
  jest obcięte do pasma 48 j. (`bandMax`).
- SKALA DETALU: przy 8 km obraz kompozytora dochodzi do sufitu `HD_COMPOSER_LIMITS.maxSide` = 8 192 (gwarantowane
  minimum WebGPU) — 1,02 teksela/j.; `detail` 1,5 j./jd daje ~1,5 teksela/jd jak Colossus (długość / 1700 ≈ 4,7 to
  „powiększony Colossus”: płyty, nity i rury 3× większe). Pomiary wypieku i pamięci: `docs/KREATOR-KADLUBA.md` § „Drednoty”.
- Osprzęt sieci ma numer 16-bitowy w rastrze (`pipeB`: G + 256 · A; `HD_PIPE_TUNE.maxFits` 511, kompozytor `pipeFits`
  512) — drednot ma ~470 elementów, Colossus ~290 (8 bitów obcinało nadmiar od najniższego priorytetu). Biegi zostają
  8-bitowe (`maxRuns` 255; drednot ~130).
- Skosy z dowolnym nachyleniem na siatce: trapez obrócony o ±90° (`trapX` w pliku drednota — podstawa od rufy albo od
  dziobu); ostrze 1 : 4 ma x ≡ 4 000 (mod 16), żeby burta wypadała na siatce 4 j.
- Drednot stoi na PANCERZU Z OBRYSU (§ „Pancerz z obrysu”): klocki to sylwetka, rów osi to klocki-wycięcia poziomu 1
  (`axisTrench`), w rowie kręgosłup nadbudówek (poziom 2: grzbiety, pokład-klin z rdzeniami, wieża mostka) i układ
  maszynowni; napisy i orły leżą na pancerzu albo na nadbudówkach, nie na dnie rowu. Gniazda broni przy rowie stoją co
  najmniej promień od jego ściany.

## Rdzeń: gniazdo obudowy reaktora (v 2)

- Moduł `reactor`: v 0 — pancerna pokrywa z wentylami (rysunek kompozytora), v 1 — wewnątrz kadłuba (nic nie rysuje),
  v 2 — GNIAZDO OBUDOWY Terra Novy (domyślne `v` wpisu `HD_MODULES.reactor`, nowy moduł w demie je dostaje): ośmiokąt
  o apotemie r (= obrys kołnierza obudowy 3D gry, boki na osiach i przekątnych jak `sdOct`), szczelina, rama z nitami
  i żółtymi narożnikami, płyta pokładu ze śrubami i przepustami kabli. Gra rysuje w nim model 3D reaktora
  (`src/3d/reactor3D.js`, reguła `mostki-reaktor`). Dla sieci v 2 = v 1 (bez bryły, pień kończy się rozdzielnią w środku)
  — trasy i testy sieci bez zmian; zmiana `r` rdzenia presetu PRZESTAWIA trasy (komórki startu z `moduleBox`).
- Presety TN dostają v 2 ze slotów (`HOUSED` w `hullDesignSystemSlots.js`). Miejsca rdzeni TN to jedno źródło z grą:
  `REACTOR_CORE_MARKERS` (`src/data/reactorCores.js`) = rdzeń presetu przeliczony `HD_TN_SPRITE_FRAMES` (ta sama rama co
  sloty), `hr` = r / s — przesunięcie rdzenia w presecie TN wymaga tego samego w markerze (`tests/reactorCoreMarkers.test.mjs`).
- Demo: sekcja „REAKTOR 3D” w `dema/kreator-kadluba-webgpu.js` — ten sam model gry nad gniazdem v 2 (rozgrzewka w starcie,
  haki `reactorDemoCoresFrom` po wypieku, `reactorDemoSync` w `render()`, `window.__kreator.reactor3D`); zrzuty
  `--etapy reaktor` (z modelem, samo gniazdo, na tle okrętu).

## Mostek: gniazdo poziomu (v 2)

- Moduł `bridge`: v 0 — rysunek kompozytora (pas szyb, talerz radaru), v 2 — GNIAZDO MOSTKA Terra Novy (domyślne `v`
  wpisu, nowy moduł w demie dostaje je z poziomem klasy projektu): płyta pokładu w obrysie modelu 3D poziomu
  (`src/data/bridgeLevels.js`, ośmiokąt z fazą poziomu), szczelina, rama z nitami i żółtymi skosami, mocowania modelu
  (poziom + 1 na burtę, od IV — dziób i rufa), belki poziomu przy dziobowym brzegu, przepust kabli. Gra stawia na nim
  model 3D poziomu (`src/3d/bridge3D.js`, reguła `mostki-reaktor`).
- Poziom: `bridgeLevel` projektu (I–VI) ma pierwszeństwo, przy 0 albo klasie ponad drabiną modeli (drednot VII, tylko
  NPC) — `lv` modułu (domyślnie I; mostki drednota mają różne poziomy). `normalizeHullDesign`
  (`bridgeSocketModule`) wpisuje `lv`, pół-wymiary `w, h` = obrys / 2 i `rim` (szczelina + rama, `HD_BRIDGE_SOCKET`) —
  zmiana poziomu mostka w projekcie zmienia moduł; surowe `w, h` modułu v 2 nic nie znaczą. Bryła modułu (poziom 3)
  sięga ramy (faza poziomu + rim · (2 − √2)), trasy sieci omijają ramę (`pipeModuleSdf` z `rim`). Kompozytor: `B.z` =
  poziom + faza / 100.
- Presety TN mają mostek v 2 ze slotów (`SOCKET` w `hullDesignSystemSlots.js`), miejsca = strefy gry
  (`BRIDGE_LAYOUT_PROPOSALS`, `tests/bridgeLevels.test.mjs`): Custos −42, Hasta −64, Bellator −217, Citadella −339
  (środek rufowego kasztelu — kratka i kapsuły kasztelu zdjęte), Colossus −150 (napis TERRA NOVA skrócony). Gniazdo
  nie nachodzi na obudowę reaktora, zbiorniki, gniazda broni i dysze (test); przy zbiorniku zostaje rów dla rury paliwa
  (Hasta: mostek −64, przy −67 przyłącze zbiornika szło po płycie). Fregata z klocków ma dalej mostek v 0.
- Demo: sekcja „MOSTEK 3D” w `dema/kreator-kadluba-webgpu.js` — mostki na belkach kadłuba projektu z gniazd v 2
  (`attachBeamBridges`, skala 1) i `Bridge3D` jak w grze (rozgrzewka w starcie, haki `bridgeDemoAttach` po budowie,
  `bridgeDemoSync` w `render()`, `window.__kreator.setBridge3D(false)` — samo gniazdo); zrzuty `--etapy mostek`
  (flota TN z modelem i bez, galeria I–VI na jednym kadłubie — `--tylko mostki`).
- Mostek VII (cytadela drednota, tylko NPC; reguła `mostki-reaktor`, § „Mostek VII”): `lv` 7 tylko w projekcie NPC
  (`bridgeSocketModule(…, npc)`), gniazdo = pudło klina bez płyty i ramy (kompozytor pomija, bez bryły modułu), dla sieci
  tylko przepust (`pipeModuleSdf`), plac i rampa miasta od obrysu klina (`bridgeNpcModuleSdf`). Drednot: VII w klinie
  (x −824), VI na wieży rufowej — zapasowy. Ujęcia 3D generatora: `mostek`, `mostekNisko`, `mostekRufa`.
- Do decyzji: w trybie „poziom z powierzchni” (`bridgeLevel` 0) gniazdo bierze `lv` modułu, a klasa — powierzchnię
  i gniazda (`hullDesignLevels`); mogą się rozjechać.


## Statki cywilne i ładunek (frachtowce)

- Rola projektu `role` ('military' domyślnie | 'civil', `normalizeHullDesign`; w kluczu kształtu). Cywil: nazwy klas
  `SHIP_CLASSES[].civil` (I Prom … VI Megafrachtowiec; `shipClassLabel(level, role)`), te same progi powierzchni, klasa VI
  bez górnego limitu powierzchni (`shipClassAreaMax` — `shipClassCheck` / `classForHull` z `role`; wynik kontroli ma
  `areaMax`, straż akcji `hullDesignLimitBreach` go używa), bez tarczy w `shipPowerBalance` (frachtowce bez tarczy
  i pancerza — FREIGHTER_BUILD gry), receptura bez ostrzeżenia „Brak gniazd uzbrojenia”. Nowa ścieżka klasy / limitu
  podaje `role` projektu dalej.
- ŁADUNEK (`hullDesignCargo.js`): kontener = kontener gry (`CARGO_CONTAINER` 16 × 8 j., `CARGO_TONNES_DEFAULT` t —
  src/data/cargoBays.js). `cargo` v 2 — STELAŻ KONTENERÓW, v 3 — ZASOBNIKI n × n kontenerów (`n`, domyślnie 2); siatkę
  (`hullCargoGrid`: rama `frameDu` jd, odstęp 1 j., wyśrodkowana) liczy JS (receptura `cargo`, mocowania `cargoBays`
  z `containers`) i kompozytor tą samą formułą ze stałych `HD_CARGO` — zmiana rachunku = zmiana obu. `cargo_tank` (kod 15)
  — zbiornik ŁADUNKU (v 0 walce w n rzędach, v 1 kule; `cargo` v 4 — KOSZ, § „Statki robocze”): w sieci tylko kabel pompy (`HD_POWER_LOAD`), bez roli w
  `HD_SYSTEM_ROLE` — ładunek nie płynie do reaktora; `fuel_tank` to paliwo okrętu (rury do rdzenia, w grze wybuch
  z miejsca zbiornika), na ładunek się nie nadaje. Oba są w `HD_SYSTEM_TYPES` (lock w presetach).
- ZAŁADUNEK `cargoLoad` (0–1) to WYGLĄD: `hullDesignLookKey` go pomija (ścieżka wyglądu bez workera), kompozytor czyta go
  z uniformu `U.cargo.x` — komórka stelaża / zasobnika pusta (gniazdo z szyną i narożnikami zaczepów), gdy jej hash ≥
  załadunek. Pole, sieć i ciało gry bez zmian (test `hullDesignCargo`).
- Kompozytor: łańcuch gałęzi modułów kończy się `ElseIf(type < 13.5)` — ładownia (v < 1,5 — wrota / klapa, wyżej —
  stelaż / zasobniki), `ElseIf(type < 15.5)` — zbiornik ładunku; kod bez gałęzi NIE rysuje się (dawniej końcowe `Else`
  łapało go jako ładownię). `B.z` modułu: ładownia — kontenerów na bok komórki, zbiornik — rzędów. Barwy kontenerów to
  stałe liniowe bez niebieskiego ponad maskę `hullGlowMask`.
- PRESETY FRACHTOWCÓW: plik na frachtowiec w `freighters/` (`export default { key, label, cls, make }`, `null` — w budowie,
  rejestr go pomija), helpery `freighterKit.js` (`freighter()` — rola cywilna, paleta „Frachtowiec”, wygląd cywilny;
  klocki, systemy, ładunek, napisy armatora). `HD_PRESETS` dokłada je z grupą 'civil' (`HD_PRESET_GROUPS`), klasa
  `cls` idzie do `applySystemSlots(key, d, { cls })` (nie do `HD_PRESET_CLASS`), więc sloty i testy presetów nie importują
  rejestru. Frachtowiec spełnia te same warunki co każdy preset (testy na `HD_PRESET_KEYS`); jeden sprawdza
  `node scripts/kreator-sprawdz-preset.mjs --plik src/game/hullDesign/freighters/<klucz>.js --png .tmp/kreator/plan`
  (bez rejestru — błąd innego pliku go nie zatrzyma; podgląd CPU: poziomy, moduły, siatka kontenerów, trasy sieci).

## Statki robocze (złomowanie)

- Sześć presetów w demie (grupa `work`); w GRZE są zwykłymi kadłubami ze sprite'a (`work_<klucz>`), sam kreator
  niewpięty. Ruchome części (wysięgnik, dźwig, szczęki, walce, klapa rampy, damper) to modele gry na mocowaniach —
  kreator daje statyczny kadłub z GNIAZDAMI i wygląd „zamknięty”.
- Moduły-gniazda (`HD_MODULES`, kody 16–20: gałąź w kompozytorze, kabel w `HD_POWER_LOAD`, bez `lock`): `rig`
  (obrotnica: v 0 wysięgnik z laserem, v 1 dźwig) to ZWYKŁE GNIAZDO BRONI (`HD_MOUNT_MODULES`: limity mostka, bilans
  mocy, `hardpoints` typu `main`); `maw`, `mill`, `ramp`, `damper`. Kierunek gniazda = oś +x modułu. Kosz = `cargo` v 4
  (otwarty od góry, `isTopCargo`); wrota / klapa (v 0 / 1) — ładownia zamknięta.
- Detal gniazd skaluje się z ROZMIAREM MODUŁU, nie tylko z jd; obrotnica stoi NA płycie (dokłada `PN_SLAB`).
- Kontrakt dla gry `hullDesignWorkRig(field)`: osprzęt w UŁAMKACH DŁUGOŚCI od środka sylwetki, liczony z POZYCJI
  MODUŁÓW; nowe gniazdo ruchomej części → typ modułu + pole w `hullDesignWorkRig` + test (lista pól — docs).
- Presety: plik na statek w `workships/` (rejestr `index.js`, zestaw `workKit.js`), każdy o INNEJ sylwetce (test);
  wymiary komór pilnuje test na pudłach Hasty i Bellatora.
- KADŁUBY GRY: zmiana presetu statku roboczego albo WYGLĄDU KOMPOZYTORA → wypiek
  `node scripts/webgpu/kreator-kadluby-gry.mjs` + tabele `node scripts/kreator-kadluby-tabele.mjs --zapisz`
  (`src/data/workHulls.js` jest generowany, test `workHulls`) + obrysy `node scripts/webgpu/obrysy-floty.mjs`, inaczej
  test tabeli pada. Tabele gry, `SCRAP_RIGS` i decyzje użytkownika — `docs/KREATOR-KADLUBA.md` § „Statki robocze
  złomowania”.

## Superkapitał linii Atlasa (Hyperion)

- `warships/hyperion.js` (klasa VI w `HD_PRESET_CLASS`, paleta `atlasDark`): 2428 × 488 j.; ze szkicu Atlasa bierze
  UKŁAD sekcji, nie proporcje — dodatkowa długość idzie w szyję i dziób, okrągłe rzeczy zostają okrągłe. Pliki
  `warships/` budują obiekt projektu same (zestaw `freighterKit.js`, wygląd TN: `windows` 0, `bevel` 1,9). Podkład,
  gniazda i liczby — docs § „Superkapitał Hyperion”.

## Jak sprawdzić

- `node --test "tests/hullDesign*.test.mjs" tests/shipClasses.test.mjs tests/agentsMd.test.mjs tests/workHulls.test.mjs`
  (WGSL kompozytora buduje się w Node). Szybki podgląd bez GPU: `buildHullField` + `pipeNetworkCheck` (drednot ~0,8 s).
- Zrzuty z kompozytora: `node scripts/webgpu/kreator-kadluba-demo.mjs --out .tmp/kreator/<katalog> [--etapy …] [--tylko …]`
  (raport: pipeline'y synchroniczne — ma być 0, błędy konsoli); etapy `drednot`, `klasa`, `stocznia`, `reaktor`,
  `mostek`, `klocki`. Jeden preset bez przeglądarki: `node scripts/kreator-sprawdz-preset.mjs <klucz> --png <katalog>`.
- Pozostałe narzędzia (frachtowce, statki robocze, płynność, barwy, układ maszynowni) i ich parametry: docs § „Demo —
  narzędzia”. Demo: `npm run dev` → `/dema/kreator-kadluba-webgpu.html?preset=klocki` (`&ui=warsztat` — pełny panel).
