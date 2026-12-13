---
paths:
  - "src/3d/sector/**"
  - "src/render/zoneFrame.js"
  - "src/render/blocks/zoneBlock.js"
  - "scripts/webgpu/strefa-wypiek.mjs"
  - "scripts/webgpu/strefa-tlo.mjs"
  - "scripts/webgpu/strefa-szyk.mjs"
  - "src/render/zoneFleetMotion.js"
  - "public/assets/strefa/**"
---

# Obraz strefy międzygwiezdnej w Core3D (mapa gwiezdna w grze)

> STAN 2026-12-13: opis wpięcia w starą grę jest historyczny (tag `checkpoint-stara-gra-2026-12-13`); nowa gra — `docs/PLAN-nowa-gra-3d.md`.

> Reguła obszaru. Claude Code wczytuje ją sam, gdy czytasz albo edytujesz plik pasujący do `paths`. Zasady przekrojowe i indeks reguł: `AGENTS.md`. Nową wiedzę o obszarze dopisuj tutaj: stan i zasady w czasie teraźniejszym, historię i wyniki pomiarów — do `docs/PLAN-mapa-gwiezdna.md`. Całość wdrożenia strefy (tryby strony, przejścia, zapis, bitwa, granica układu): reguła `strefa-w-grze`.

## Obraz strefy w Core3D (etap 1B)

Stan: scena strefy w grze w obu trybach renderu — warstwy dema `dema/mapa-gwiezdna-obraz.js` i `-floty.js` przeniesione do
`src/3d/sector/`, styk `ZoneView` (`zoneView.js`), blok migawki `zone`, sterownik dev i narzędzie zrzutów. Klej w
`index.html` (wołanie API w trybie strefy) pisze etap 1A.

- PLIKI: `zoneImage.js` (scena strefy: tło z wypieku + gwiazdy nieba + trzy warstwy paralaksy + ośrodek, mgławice z
  wypieków, mgiełka rozgrywki, burze — wiry, błyski i PIORUNY jako kwady odcinków, szlaki, gwiazdy układów, pył przed
  kamerą; tło w wariantach `?tlo=` — § „Tło strefy”), `zoneBackdrop.js` (warianty tła a / b i nastawy c),
  `zoneFleets.js` (sylwetki z atlasu na OffscreenCanvas, ogony z historii w buforze storage, dysze, Atlas —
  wiersz po flotach), `zoneBakes.js` (wypieki), `zoneTsl.js` (hasz u32, szum, fbm obrazu i `fbmGame` = `fbm2` rozgrywki),
  `zoneView.js` (API strony + `createZoneRenderer` + `createZoneWorkerView`), `zoneViewDev.js` (sterownik dev — NIE w grze),
  `src/render/zoneFrame.js` (czysty stan strony `ZONE_PAGE`, widok klatki, stan przejścia), `src/render/blocks/zoneBlock.js`.
- KLATKA: `Core3D.renderZone(scena, kamera)` — wzór `renderBackdrop`: WŁASNA scena strefy (bez świateł — klucze
  materiałów gry bez zmian), ten sam post (jeden bloom, ACES, sRGB), bez klatki `Core3D.fx`, maski słońca, nakładki,
  DIST, gorącego powietrza i mgły wojny; rulon gaszony na czas klatki (wspólny uniform z passami świata). Scena gry
  stoi (`_syncSceneMatrices` po niej nie chodzi). Nieaktywna strefa = `renderZone` nie jest wołane: klatka gry bez zmian.
- API (woła 1A): `ZoneView.init(sector, fleets)` raz, `setActive(on)`, `createViewState()` → obiekt STAŁY z tablicami
  typowanymi (`createZoneViewState`: time, camX / camY / zoom [px CSS na ly], viewW / viewH [px CSS; 0 — kanwa Core3D],
  unit (jednostka ekranu strefy: obraz dzieli zoom i kadr przez nią, `dpr` × unit — rozmiary shaderów w px logicznych;
  reguła `strefa-w-grze`, „Skala ekranu strefy”),
  ship { …, visible } (0 — podgląd z układu, bez Atlasa), fleetX / Y / Heading /
  Speed / Mode / Visible / Chase / Losses / Faction (indeks `CORE_FACTIONS`, −1 — barwa wiersza floty w kolumnie
  bufora historii, `COLOR_COL`) w kolejności `fleets.fleets`, explore, nebula, storm, routeTarget, selected,
  transition), `frame(view)` — zapis widoku klatki (w trybie strefy zamiast `render()` świata, w podglądzie mapy obok
  niego), `setTransition(rec)` co klatkę w KAŻDYM trybie, `blit(ctx, w, h)` — tryb off: RYSUNEK strefy
  (`Core3D.renderZone`) i kopia na kanwę 2D w jednym kroku, więc kolejność klejonego podglądu frame → `render()` świata →
  blit nie gubi obrazu; `ready` / `whenReady(ms)` — obraz gotowy (wypieki i rozgrzewka; tryb worker — flaga
  `RET_FLAG.ZONE_READY` kanału zwrotnego, `RenderWorkerHost.zoneReady()`): faza `hold` przejścia czeka na to, gdy strefa
  włącza się przed końcem wypieku. A/B: `?strefaObraz=0` — bez obrazu strefy (init nic nie buduje, ziarno nie idzie do
  bloku). `ZoneView.usable` — obraz strefy istnieje i działa (false przy `?strefaObraz=0`, bez sektora i przy błędzie
  sektora / obrazu w workerze — `RET_FLAG.ZONE_ERROR`, `ZONE_PAGE.errorProbe`); false → 1A rysuje obraz zastępczy.
  Tryb worker: strona bez urządzenia —
  ZoneView trzyma tylko stan, gra pakuje LEKKĄ STRONĘ `renderSnapshot.packZonePage(f)` (zamiast `begin` / `finish`) i woła
  `rwHost.postFrame()` i `rwHost.commitOverlay(k)` (`packZonePage` zwraca `k`); obraz rysuje worker. PODGLĄD mapy z
  układu: strona PEŁNA z aktywną strefą (świat liczony dalej) — flaga ZONE bez LIGHT.
- BLOK `zone` rejestruje SAM `SnapshotPacker` (konstruktor) — strona nie woła `addBlock`. Niesie zawsze: sektor (ziarno,
  wersja, liczby układów i flot — worker buduje własny sektor i floty z ziarna, `generateSector` / `createFleets`, i
  sprawdza liczby) i STAN PRZEJŚCIA — pola PŁASKIE { kind, phase, u, t, seed, cover, dirX, dirY, tintR, tintG, tintB,
  reload, p6, p7 } (liczby po kolei z `ZONE_TRANSITION_FIELDS`, rodzaje i fazy jako indeksy `ZONE_TRANSITION_KINDS` /
  `ZONE_TRANSITION_PHASES`; zakrycie `cover` liczy GRA, napisy zostają po stronie gry) → `RenderWorld.zoneTransition`
  (off — `ZONE_PAGE.transition`, worker — lustro bloku).
  Widok klatki — tylko przy aktywnej strefie. Nowe pole widoku = pole w `createZoneViewState`, `packZoneBlock`,
  `applyZoneBlock` i teście `tests/zoneView.test.mjs`.
- FLAGI HEAD: `HEAD_FLAG.ZONE` — worker rysuje scenę strefy (gałąź `renderZonePage` w `renderPage` PRZED lustrami);
  `HEAD_FLAG.LIGHT` — lekka strona (listy, encje, węzły i reszta bloków nieaktualne — worker ich nie czyta). Pełna strona
  przy aktywnej strefie dostaje ZONE bez LIGHT (worker stosuje lustra i rysuje strefę). Rozkazy workera drenują się
  także w strefie.
- ODBIÓR PO LEKKICH STRONACH: worker potwierdza odbiór lekkiej strony, która nie niosła węzłów ani brudu skóry, więc
  `lastConsumed` ≥ lekkiej strony nie znaczy, że odebrał ostatnią pełną. Pakujący pamięta serię lekkich stron i do odbioru
  pierwszej pełnej strony po nich podmienia `frame.lastConsumed` na odbiór sprzed serii (węzły i brud skóry idą jeszcze
  raz). Nowa ścieżka pakowania z pominięciem świata — przez `packZonePage` (inaczej brud skóry po powrocie z strefy ginie).
- ROZGRZEWKA: wpis `strefa: obraz` (siatki sceny strefy, kamera strefy, scena strefy, cel `composerTarget`) w fazie
  `'loading'` — NodeBuilder tła strefy ~55–100 ms CPU: w grze byłby przestojem. `ZoneView.init` woła się więc PRZED
  `Core3D.warmup.flush()` ekranu ładowania (worker: obraz powstaje na klatce zero, `prepare` po niej dokańcza kolejkę).
  Włączenie strefy przed końcem kolejki → `compileNow` (budowy teraz, pipeline'y w tle, osłona Core3D pomija rysunek).
- OBRAZY TŁA = GOTOWE PLIKI (decyzja SPEC 2026-11-24): `public/assets/strefa/` — `tlo.webp` 2560 × 1600 i
  `mglawica-<wariant>.webp` 1280 × 800 (6), WebP bezstratny, wartość tekstury wypieku (po odwróceniu ACES gry, w [0, 1])
  jako sRGB 8 bit z ditheringiem — jak `nebula.webp`; razem ~6,2 MB, na GPU ~40 MB (RGBA8, bez mipmap) + `stempel.json`.
  Jednostki, nastawy, ziarna i stempel liczy JEDNO miejsce: `src/3d/sector/zoneBakeStamp.js` (wypiekacz gry i narzędzie
  biorą z niego); stempel = ziarno i wersja sektora, `ZONE_BAKE_VERSION`, hasz nastaw, pliki z rozmiarami. Gra
  (`createZoneRenderer`, tryb 'files'): stempel pliku == stempel z kodu → ImageBitmap (dekodowanie poza wątkiem) →
  piksele z kanwy 2D → `DataTexture` sRGB → `ZoneImage.setTextures` (węzły bazowe tekstur na zastępczych 1 × 1 —
  wartość podmieniana bez przebudowy grafu) → `renderer.initTexture` OD RAZU (ekran ładowania; `ready` przed pierwszą
  klatką gry), potem tablice pikseli oddane (`image.data = null`); `Core3D.warmup.track` — ekran ładowania czeka.
  NIE `copyExternalImageToTexture` z ImageBitmap (proces GPU trzymał dodatkowo ~127 MB do GC strony). Koszt stały
  ~60 MB; przez ~20–40 s po wgraniu proces GPU ma jeszcze ~100 MB buforów pośrednich Dawn — oddaje je sam (pomiary
  pamięci łapią je w próbkach tuż po starcie; `docs/PLAN-mapa-gwiezdna.md`, „POMIAR W GRZE”). Atlas sylwetek flot:
  `Core3D.queueTextureUpload`, potem `releaseAtlasSource()`. Zmiana nastaw stylu
  „galaktyka” / „mgławica”, kompozycji duszka, ziarna (`SECTOR_SEED`) albo wersji sektora = pliki NIEAKTUALNE:
  `node scripts/webgpu/strefa-wypiek.mjs --zapisz 1` (renderer dema, kontrola bezstratności: plik dekodowany z
  powrotem bajt w bajt) — strażnik `tests/zoneView.test.mjs` pada do czasu nowego wypieku.
- WYPIEK W GRZE tylko jako zapas: brak pliku albo stempel niezgodny → jedno ostrzeżenie i tryb 'later' — wypiek NARAZ
  (`BAKE_STEP_PX_NARAZ`: passy w całości, marsz objętości mgławicy w 8 pasach jak SkyBaker; czekanie na GPU tylko po
  pasach marszu i passach `sync`; ~2,4 s ściany na RTX z kompilacją) przy pierwszym `setActive(true)`, pod pełnym
  zakryciem — `hold` czeka na `ZoneView.whenReady()`. A/B narzędzi: `init(…, { bake: 'loading' })` — naraz pod kurtyną
  (+3,6 s startu na stronie `tau-ceti`), `{ bake: 'background' }` — w tle krok na klatkę (`BAKE_STEP_PX`, bramka po
  rozgrzewce, kolejce `Core3D.warmup` i planetach generatora). Dlaczego nie w tle: marsz objętości kosztuje ~3–5 ms GPU
  NA KROK niezależnie od wielkości pasa (długość marszu jednego wątku w środku masy — pas 1 wiersza 1280 px tyle samo
  co 3 czy 13; pomiar w grze, zegar GPU co klatkę). Po wypieku cele pośrednie wypiekaczy zwalniane (`_releaseScratch`,
  ~250 MB). Cele istnieją od startu — obraz rysuje się bez przebudowy materiałów.
- PUŁAPKI: harness zamraża `performance.now()` strony — pętle czekania w narzędziach liczą próby, nie zegar.
  `SkyBaker` jest w grafie gry — jego eksport PNG idzie przez `createCanvas2D` (bez DOM). Rodzaj mgławicy → warianty
  wypieku: `KIND_VARIANTS` w `zoneImage.js`; zmiana wzoru gęstości po stronie gry (`nebulaDensityAt`) = zmiana
  w `zoneClouds.js` (§ „Chmury strefy”). Losowość obrazu (błyski, pioruny) — `fxRandom`.
- PUŁAPKA KWADU W OSIACH GRY: siatka liczona w osiach strefy (y w dół) i odbijana do sceny (Y = −y) ma odwrócony zwrot
  trójkątów — kwad znika BEZ błędu (culling tyłu). Pozycja wierzchołka: `gy = y − q.y · r` (wzór chmur i duszków mgławic).

## Ruch okrętów flot (słowa użytkownika 2026-12-01: „obecnie latają jako zbita kupa — da się zrobić, żeby były trochę bardziej »fizyczne«?”)

- CO TO JEST: OBRAZ, nie rozgrywka. Flota w grze zostaje jednym punktem (`src/game/sector/` — siła, wykrycie,
  przechwycenie, zasięg ataku i kontaktu od punktu, zapis); każdy okręt na mapie to własne ciało liczone po stronie
  renderu z widoku klatki (`fleetX / Y / Heading / Speed`). Model: czysty moduł `src/render/zoneFleetMotion.js`
  (`FleetMotion`, bez three i DOM), obraz: `zoneFleets.js` (szyk `nowy`). Kółko floty w nakładce, podpis i linia
  pościgu — na PUNKCIE floty (`zoneFleetCircleR` w `zoneOverlay.js`: od zoomu ~40 promień szyku z jego składu).
- MODEL: jednostka `u` = px logiczny przy skali ikon 1 (jak `MAP_HULL_LEN`); dynamika w skali lotu (`MOTION_LY_PER_U`
  = `zoneShipScale(190) / 190` ly). Stan okrętu = przesunięcie i prędkość WZGLĘDEM punktu floty; zmiana prędkości floty
  działa jak siła bezwładności, okręt przewiduje jej część `ff` swojej klasy (reszta = uchyb sprężyny A / w²). Miejsce w
  szyku obraca się kursem floty; sprężyna krytyczna do miejsca (z prędkością miejsca), przyspieszenie przycięte w osiach
  okrętu (`agi` × manewr rodzaju floty, hamowanie i bok — części), prędkość ≤ `vMaxMul` × prędkość rodzaju, kurs za
  prędkością (limit `turn`), odpychanie żywych okrętów floty (`sepK`, `sepAcc`). Postój (prędkość floty / prędkość
  rodzaju < 0,35): szyk luźniejszy (`idleLoose`), okręty krążą wokół miejsc (`wander`, zwrot wspólny dla floty).
- SPOTKANIE FLOT (kontakt ≤ 0,35 ly — prośba sesji prowadzącej 2026-12-01: „dwie grupy naprzeciw siebie, a nie jedna
  kupa”): floty w kadrze, których szyki nachodzą (punkty bliżej niż R_a + R_b, R — promień szyku), przesuwają CAŁE
  miejsca szyku od siebie (`gx / gy`, cel z `_groupTargets`: mniejsza flota ustępuje bardziej, od Atlasa odsuwa się
  sama flota; najwyżej `groupMax` × R, dojście `groupRate`), a pojedyncze okręty odpychają się od sylwetki Atlasa
  (`setAtlas` — punkt statku gracza, nieruchomy). Punkty flot, kółka i zasięgi zostają; w skrajnym przypadku (dwie floty
  w jednym punkcie) okręty sięgają ~1,85 R od punktu (~68 px przy zoomie lotu).
- CZAS STREFY STOI (rozmowa z flotą, pauza): `view.time` się nie zmienia → przyrost 0, zero kroków, krążenie liczone z
  zegara też stoi — okręty stoją dokładnie w miejscu (test); to nie przerwa — bez stawiania na miejscach.
- STAŁE — trzy nazwane tabele w `zoneFleetMotion.js`: `SHIP_MOTION` (klasa okrętu: `agi`, `w`, `turn`, `ff`),
  `FLEET_MOTION` (rodzaj floty: odstępy, rozrzut, luz i krążenie na postoju, `vMaxMul`), `MOTION` (krok, progi skoku,
  promień szyku, odpychanie). Długości ikon `MAP_HULL_LEN` (wpis obrazu okrętu `MAP_HULLS` bierze je stąd).
- SZYK (`formationLayout`): konwój — kolumna frachtowców (dwie przy > 4) z niszczycielem na czele i fregatami parami na
  skrzydłach, patrol — klin (prowadzący na czele, rzędy do √(1,1 n)), piraci — luźna wataha (spirala z rozrzutem);
  miejsca rozsunięte do odległości odpychania (bez wiecznego przepychania), promień najwyżej `radiusMax` (ściśnięcie
  do `minSquash`). Promień w locie ≤ ~45 u (~52 px przy zoomie lotu; atak / kontakt 0,35 ly = 66 px) — strażnik w teście.
- CZAS I SKOKI: krok stały `MOTION.h` (1/120 s) z akumulatorem i interpolacją do chwili klatki; czas z zegara strefy
  (`view.time` — worker pomija strony, przyrost liczy się od ostatniej przetworzonej). Na miejscach od razu (`snapped`):
  pierwsza klatka, przerwa > `maxGap` (otwarcie mapy, przejście), cofnięcie czasu, skok punktu floty (przewinięcie,
  teleport), wiersz wchodzący w kadr (wiersze poza kadrem + zapas szyku i ogona są ZIMNE — nie liczone). Wiersz, który
  stanął na miejscach, dostaje bieżące przesunięcia we wszystkich próbkach ogona i martwe próbki położenia (bez kresek
  ze starego szyku). Mapa z daleka (zoom < `MOTION.simZoomMin` 30 jednostek / ly) — ruch nie jest liczony (wszystkie
  wiersze zimne; okręty po kilka px, a cały sektor kosztował ~0,27 ms CPU klatki przy 60 Hz).
- BUFOR OKRĘTÓW (szyk `nowy`): storage `strefaFlotyOkrety` (1 + `TRAIL.samples`) × okręty vec4 (ox, oy [u], kurs, ciąg):
  przedział 0 — teraz, 1…samples — pierścień próbek (głowa `ringHead`, przesuwana razem z historią wiersza). Punkt
  sylwetki i ogona = położenie wiersza (teraz / próbka) + przesunięcie okrętu × (skala ikon / zoom); ogon i dysze z
  WŁASNEJ drogi i ciągu okrętu. Wysyłka zakresami: przedział „teraz” co klatkę, przedział próbki co `TRAIL.every` — dwa
  rozłączne zakresy (`zbierzZakresy`), całość tylko przy `snapped`. Rysunki bez zmian (trzy, te same instancje). Atlas =
  ostatni okręt, przesunięcie 0.
- A/B: `?szyk=stary` (`zoneFormationFromSearch`, `ZoneImage` `opts.szyk`) — dawny sztywny szyk `fleetFormation`: ten sam
  WGSL i te same atrybuty co przed zmianą, kółko nakładki dawne.
- PUŁAPKA: w pętli kroku liczby double NIE idą argumentami wywołań metod (V8 pakuje je w HeapNumber, gdy nie wklei
  wywołania — ~1,4 KB na klatkę przy całym sektorze); parametry kroku i miejsca przez tablice `_p` / `_s`.
- JAK SPRAWDZIĆ: `node --test tests/zoneFleetMotion.test.mjs tests/zoneOverlayFleetSync.test.mjs` (szyk w zasięgu, na
  miejscach przy skokach, ciężkie z tyłu przy ruszaniu i z przodu przy hamowaniu, zakręt bez rozpadu, odpychanie i
  dryf, determinizm i pomijanie stron, bez alokacji, `?szyk=stary`, pierścień jak w shaderze); serie klatek:
  `HULLFALL_HARNESS_TAKT=1 node scripts/webgpu/strefa-szyk.mjs [--out .tmp/raport/szyk] [--serie zakret-patrol-190,…]
  [--stary 1] [--koszt 1]` (strona robocza `strefa-szyk-strona.html` — jedna flota prowadzona scenariuszem: zakręt,
  ruszanie, hamowanie, postój, a w serii `spotkanie-*` banda i konwój naprzeciw przy Atlasie z postojem zegara; zoom
  lotu i najbliżej; `--koszt 1` — CPU `update` i GPU klatki przy całym sektorze w ruchu), zestawienie `python scripts/webgpu/strefa-szyk-zestaw.py <seria> <wynik.png> [--w 480 --h 360 --dx 0 --dy 0]`.
  W grze: `strefa-obraz-gra.mjs --tylko sektor,floty` (oba tryby, 0 błędów, 0 pipeline'ów sync).

## Tło strefy (warianty do wyboru; słowa użytkownika 2026-11-30)

- CO TO JEST: tło pod mapą gwiezdną (materiał `Strefa:tlo` we wszystkich wariantach — wpis rozgrzewki `strefa: obraz`
  obejmuje go bez zmian). Użytkownik: dawne tło ma za dużo gwiazd, w galaktyce trzeba innego tła, bo „widzimy układy
  słoneczne”. Na mapie gwiezdnej gwiazdy to UKŁADY, do których się lata — tło nie może być dywanem punktów. Tło lotu
  wewnątrz układu (`sky3D.js`, `skySphere.tsl.js`, `skyStars.tsl.js`) jest bez zmian i tak zostaje (użytkownik 2026-11-30:
  „Zostaw jak jest”). Tło `a` (ramię galaktyki) WYBRAŁ użytkownik (2026-12-01) — jest domyślne; `b`, `c`, `stare` tylko do
  porównań. Słowa i przebieg: `docs/PLAN-mapa-gwiezdna.md` § „Tło strefy — warianty do wyboru”.
- WARIANTY: adres `?tlo=a|b|c|stare` (`zoneBackdropFromSearch`, `ZONE_BACKDROPS`, domyślny `ZONE_BACKDROP_DEFAULT` = `a`),
  niezależny od `?chmury=`; wyjątek: `?chmury=stare` ma zawsze tło `stare`. Wariant wybierany przy starcie strony (graf
  raz na wariant), w obu trybach renderu (adres czyta `RenderWorld.pageSearch` w `zoneView.js`); `ZoneImage`
  `opts.backdrop`, pole `img.backdrop`, `stats().backdrop`. `c` — dawny graf (`_buildBackground`) z nastawami `BACKDROP_C`:
  warstwy gwiazd paralaksy przerzedzone o ~2/3, słabsze i mniejsze, gwiazdy nieba na trzech siatkach bez halo (bez
  najjaśniejszej); `stare` — graf sprzed zmiany BEZ ZMIAN (ten sam WGSL — strażnik w teście).
- BUDOWA a — „ramię galaktyki” (`BACKDROP_A`): poświata nierozdzielonych gwiazd — pasy ramienia na warstwie głębi,
  prawie biała w gęstych miejscach, chłodna w rzadkich; zamiast punktów ledwie widoczne ziarno z `skyStarField` na dwóch
  drobnych siatkach bez halo; pocięta ciemnymi pasmami pyłu wydłużonymi wzdłuż ramienia (`laneStretch`) na trzech
  głębokościach: wielkie w głębi (`deepLane`) + dwie bliższe warstwy (`lanes`), które wchodzą dopiero z przybliżeniem
  (`laneZoom`) i mają brzeg strzępiony drobniejszym welonem (`laneFine` — detal w locie i najbliżej); na całej mapie
  poświata przygaszona (`mapDim`).
- BUDOWA b — „głęboka pustka” (`BACKDROP_B`): prawie czerń z wielkimi plamami barwy (indygo, umbra, stal), rzadkie dalekie
  galaktyki (`gal`: wydłużone smużki w px logicznych, jedna na komórkę głębi, słabe jądro, przygaszone na całej mapie) i
  blade włókna pyłu na dwóch głębokościach (`cirrus`; na całej mapie prawie zgaszone — `cirrusMap`: z dala drobne plamy
  czytają się jak zabrudzenia).
- WSPÓLNE a i b: PYŁ PRĘDKOŚCI (`DUST_LAYERS`, `speedDust`) — drobiny pod mapą widoczne tylko w ruchu kamery (bramka
  prędkości ekranowej warstwy z `U.camVel`, smużka za drobiną; w bezruchu zero — stojąca mapa jest czysta), × `U.layersGain`.
  DITHER wartości ekranu (`ditherDisplay`: ±0,5 stopnia 8 bitów sRGB przeliczone na światło, hasz piksela bufora) —
  post gry nie ma ditheru, bez niego ciemne gradienty pasmują. Wszystko z kafli szumu chmur B i C (już wgrywane) i haszy
  komórek — bez nowych plików, wypieków i zmian stempla. Warstwy głębi w modelu perspektywy s = z / (1 + k·z)
  (`layerScale`): skala warstwy głębi zmienia się z przybliżeniem tylko ~10 → 19,5 px logicznych na jednostkę, więc
  kafle nie są powiększane ponad kilka px bufora na teksel. Próbki kafli z pochodnymi — przed gałęziami ziarna gwiazd.
- ZASADY WYGLĄDU (z oceny kadrów): ciemna barwa ciepła (brąz, pomarańcz) i kłęby z progu szumu czytają się jak dym / gaz —
  poświata gładka i prawie biała, struktura z pasm pyłu; izotropowe żyły na całej mapie wyglądają jak spękana ziemia,
  drobne wydłużone pasma — jak rysy: z dala tylko wielkie pasma; jądro galaktyki tła mocniejsze niż dysk wygląda jak
  rozmyta gwiazda — galaktyka to smużka; ziarno w stałej liczbie px bufora (komórka < 2 px bufora = „piasek”).
  Warunki dobrego tła (kolejność ważności): układy są jedynymi „gwiazdami” w kadrze (punkt tła wyraźnie mniejszy, słabszy,
  bez poświaty); mapa czytelna na całej mapie, w locie i najbliżej; ruch niesie coś innego niż gwiazdy udające układy;
  bez tekseli i pasmowania; tło nie jaśniejsze ani bardziej „gazowe” od chmur-terenu; mgławice-ozdoby na swoich miejscach.
- PO WYBORZE: zostaje jeden wariant, reszta i `stare` do usunięcia. Wygrywa a albo b → `tlo.webp` (2,6 MB, ~16 MB GPU)
  i jednostka `tlo` wypieku niepotrzebne — usunięcie razem ze stemplem osobnym krokiem.
- JAK SPRAWDZIĆ: `node --test tests/zoneBackdrop.test.mjs` (lista i adres, WGSL każdego wariantu, `stare` = dawny graf,
  ten sam graf = ten sam kod, koszt fragmentu, nastawy „nic nie wygląda jak układ”, klej i szew). Zrzuty:
  `node scripts/webgpu/strefa-tlo.mjs [--out .tmp/tlo/<tag>] [--rozmiar 1280x720] [--tla stare,a,b,c] [--look c] [--gpu 1]
  [--kadry 0] [--cisza 120]` — strona robocza `strefa-tlo-strona.html` (sam `ZoneImage` z postem jak gra, Atlas i floty);
  kadry: cała mapa, lot w miejscu pustym / przy układzie ze szlakiem / przy chmurze z mgławicą (w ruchu 0,2 ly/s i w
  bezruchu), zoom 80, najbliżej; strażnik gry użytkownika i strażnik ciszy; `--gpu 1` — mediana czasu GPU klatki.
  Zestawienia: `python scripts/webgpu/strefa-tlo-zestaw.py <kadry> <wynik> [--uklad siatka|pion|poziom] [--skala 0.5]`.
  Nie zastępuje sprawdzenia w grze (`strefa-obraz-gra.mjs --query tlo=a`).

## Chmury strefy (teren: wolniej i trudniej wykryć; decyzja użytkownika 2026-11-27)

- CO TO JEST: skupiska chmur jak w nadprzestrzeni Starsectora — OSOBNA warstwa mapy (`sector.clouds`), czytelny
  kształt = obszar działania (`cloudDensityAt`: spowolnienie, osłona czujników), część chmur burzowa. MGŁAWICE
  (`sector.nebulae`) to ozdoba: rysowane jak przed chmurami (duszki z sześciu wypieków w elipsach danych), bez wpływu
  na grę; chmury ich nie zasłaniają (generator trzyma odstęp). Nie zastępować mgławic chmurami ani odwrotnie — decyzja
  użytkownika 2026-11-27. Dane: reguła `mapa-gwiezdna` („CHMURY”), liczby i decyzje: `docs/PLAN-mapa-gwiezdna.md`
  § „Skupiska chmur”.
- WYGLĄD = GAZ, NIE POWIERZCHNIA (ocena użytkownika 2026-11-29: chmury cieniowane jak relief „wyglądają jak pianka”,
  z daleka „jak zbita masa”; „z bliska jeszcze w miarę”): chmury rysuje `zoneGas.js` — świecenie + pochłanianie liczone
  z GĘSTOŚCI (rzadkie partie przejrzyste, gwiazdy tła prześwitują), bez normalnych i światła z boku. Nie wracać do
  cieniowania pola wysokości, jednolitej barwy, pełnego krycia ani twardego obrysu. Najważniejszy jest widok Z DALEKA
  (cała mapa, całe skupisko w kadrze): budowa w skali skupiska — jaśniejsze jądra, rzadsze obrzeża, prześwity, zatoki
  i ramiona, ciemne żyły — każdą zmianę oceniaj najpierw tam, potem z bliska.
- POJEDYNCZE CHMURY, STYLE MIESZANE (decyzja użytkownika 2026-11-30): chmura to jedna ciągła masa — przeszkoda na
  trasie (reguła `mapa-gwiezdna`), a style gazu a / b / c występują NA JEDNEJ MAPIE: każda chmura w stylu swojej części
  mapy (`cloud.look`), barwa też wg regionu (`regionSeed` → atrybut instancji). Wygląd domyślny `mieszane`
  (`ZONE_LOOK_DEFAULT`): siatka instancji i materiał NA STYL (`img.cloudMeshes`, do trzech rysunków; kwad na chmurę —
  chmury poza kadrem obcina karta), kłęby chmur stylu w tablicy uniformów `strefaChmuryPlaty_<styl>`, położenia burz w
  jednej wspólnej tablicy JS dla wszystkich siatek. `?chmury=a | b | c` wymusza jeden styl na całej mapie (porównania),
  `pianka` — dawny relief cieniowany (`zoneClouds.js`), `stare` — obraz sprzed chmur. Style to NASTAWY jednego grafu
  (`GAS_VARIANTS`); graf budowany raz na styl. Skale faktury (`GAS_SCALES`, `GAS_FLOW`, `CLOUD_SCALES` pianki) podane
  dla skali chmur 1 i dzielone przez `CLOUD_SCALE` (podaje `zoneImage.js`). Na mapie sektora próg masy i welonu
  poszerzany o ślad piksela (`aa` z gradientu pola / `U.pxPerLy`) — bez tego brzegi migoczą przy przesuwie. Burze:
  barwa i puls samego gazu w promieniu burzy; krążek wiru dawnej warstwy `Strefa:burze` przy gazie tylko jako ślad
  obrotu (`U.stormSwirl` 0,3 — pełny wyglądał jak naklejka). Jądra świecą dopiero przy polu ≥ ~1,25 (`coreAt`) — w
  dużej masie pole wzdłuż grzbietu jest wszędzie wysokie i niższy próg przepalał środek do bieli.
- GAZ — BUDOWA (`zoneGas.js`): kształt = wzór rozgrywki jak niżej; faktura z kafla C (`chmury-c.png`: R włókna,
  G welony, B żyły pyłu) w pięciu skalach (`GAS_SCALES`, 4,2 ly … 0,06 ly przy skali 1) — wagi skal przechodzą z przybliżeniem od
  dużych do drobnych (`kz` z `U.pxPerLy`); dziedzina faktury obrócona i przesunięta NA SKUPISKO (ziarno → atrybut
  instancji; dwa skupiska nie mają tego samego wzoru); próg masy strzępiony fakturą, a dużą skalą wycinany w zatoki
  i ramiona (`arms`); prześwity głębsze na obrzeżach (`patch`); jądra = pole płatów ponad `coreAt` (HDR — bloom);
  dwie warstwy głębi z paralaksą (`GAS_LAYERS`: przesunięcie dziedziny o część położenia kamery); barwa w wartościach
  EKRANU z nasyceniem jasności (`1 − exp(−gęstość)`) i dopiero potem odwrócenie ACES gry — składanie barw liniowych
  × gęstość przepalało wszystko do bieli; z bliska gaz rzadszy i ciemniejszy (`nearDim` / `nearThin`). Zakres działania:
  gęstość gazu rośnie z gęstością rozgrywki; cienka linia progu (gęstość rozgrywki ~0,1) TYLKO na mapie sektora —
  od ~60 jednostek / ly gaśnie (z bliska obrys robił z chmury naklejkę).
  10 próbek kafli na piksel (pianka: do 36).
- PLIKI: `zoneClouds.js` (siatka i materiał `Strefa:chmury`, `CLOUD_LOOK` — wszystkie nastawy wyglądu, `CLOUD_SCALES`),
  `zoneCloudNoise.js` (kafle szumu — czysty JS), `public/assets/strefa/chmury-a.png` / `-b.png`, narzędzia
  `scripts/strefa-szum.mjs` i `scripts/webgpu/strefa-chmury.mjs` (+ strona `strefa-chmury-strona.*`).
- KSZTAŁT = WZÓR ROZGRYWKI W SHADERZE: pole płatów (`cloudFieldTsl` — tablica uniformów `strefaChmuryPlaty`, stała
  pętla `CLOUD_FIELD.lobesMax`, brakujące płaty zerowe) + `fbmGame` na u32 — port 1:1 `cloudFieldAt` /
  `cloudDensityAt`; stałe wzoru (`ZONE`, `CLOUD_FIELD`) podaje `zoneImage.js` — moduł chmur nie importuje modułów gry. Zmiana wzoru po stronie gry = ta sama zmiana tu (strażnik tekstu i liczb w `tests/zoneView.test.mjs`).
  Wygląd przesuwa próg pola kłębami WOKÓŁ wartości rozgrywki (`puff` · (H − średnia H)) — brzeg faluje, średnio zostaje.
- WYGLĄD: wysokość kłębów H z kafla A w trzech skalach (wolny dryf — życie chmur) → welon (szeroka ciemna otoczka od
  progu działania) + masa (światło kluczowe z lewej-góry z normalnej: gradient z kafla, bez dodatkowych próbek; cień w
  zagłębieniach; jaśniejszy środek) + iskry; barwy w wartościach EKRANU (shader odwraca ACES gry — `acesGryInv`), iskry
  w HDR. Mieszanie premultiplied (One, OneMinusSrcAlpha): chmura zasłania gwiazdy tła. Ciężka część w gałęzi
  „pole > 0” — próbki kafli z jawnym poziomem mipmapy (`U.cloudLod` + log2 skali; bez pochodnych w gałęzi).
- SKALA I DETAL: obraz liczy w px LOGICZNYCH (jednostka ekranu = wysokość okna / 720, reguła `strefa-w-grze`, „Skala
  ekranu strefy”): `U.pxPerLy` to jednostki na ly, `U.dpr` = px bufora na jednostkę. Poziom mipmapy kafli bierze px BUFORA
  na ly (`U.cloudLod` z `z · U.dpr`) — nie zależy od jednostki; progi „z bliska / z daleka” w shaderach podawaj w
  jednostkach (`U.pxPerLy`), nigdy w px okna. Gracz przybliża do 760 jednostek / ly (~1500 px bufora / ly na ekranie
  1440 px): kłęby mają pięć skal kafla (`CLOUD_SCALES` a0…a4, wagi `CLOUD_HEIGHT_WEIGHTS`; dwie najdrobniejsze niosą
  detal z bliska, z dala mipmapa uśrednia je do stałej), a kafel POWIĘKSZANY próbkuje `sampleCloudTile` — B-spline z
  czterech próbek dwuliniowych (bez kratki texeli i załamań światła na ich brzegach), wchodzący płynnie w lod 0 … −1.
  Mgławice-ozdoby (duszki 1280 × 800 — z bliska powiększane kilkadziesiąt razy) dostają z przybliżeniem fakturę z
  tego samego kafla (`NEB_FINE` w `zoneImage.js`; wygląd „stare” bez niej).
- BURZE W CHMURACH: tablica uniformów `strefaChmuryBurze` (x, y, r) pisana co klatkę w `_updateStorms`; skupisko niesie
  indeks pierwszej burzy i liczbę (burze skupiska leżą w `sector.storms` jedna za drugą — strażnik w testach sektora),
  najwyżej `STORMS_PER_CLOUD`. Wiry, błyski i pioruny rysują się nad chmurami jak dotąd.
- KAFLE SZUMU (trzy: A — kłęby pianki, B — komórki i gładkie szumy, C — faktura gazu): 512 × 512, RGB dane LINIOWE (`NoColorSpace`), zawijanie, mipmapy; pliki PNG bezstratne = wzór z kodu bajt
  w bajt (strażnik), część `szum` stempla; gra bez pliku liczy ten sam wzór sama (~0,45 s, ostrzeżenie). Zmiana wzoru →
  `CLOUD_NOISE.version` + 1, `node scripts/strefa-szum.mjs`, `meanH` ze średniej nowego kafla.
- TŁO przy chmurach: `ZONE_LOOK` — wypiek galaktyki `bgGain` 0,16 (pasma ledwie widoczne), ośrodek × 0,12. Dotyczy
  tylko tła `c` i `stare` — warianty `a` i `b` mają własny graf (§ „Tło strefy”).
- A/B: `?chmury=stare` (`ZoneImage` `look: 'stare'`) — obraz sprzed chmur (mgławice z mgiełką, pełne tło, bez warstwy
  chmur), do usunięcia po ocenie użytkownika.
- SZYBKIE ZRZUTY WYGLĄDU: `node scripts/webgpu/strefa-chmury.mjs --out .tmp/chmury/<tag> [--rozmiar 5120x1440]
  [--duza ch-N] [--mala ch-N] [--mglawica mg-2] [--wszystkie 1] [--look mieszane|a|b|c|pianka|stare]
  [--daleko 1]` (kadry: cała mapa, zoom lotu przy dużej chmurze, przy małej i na trasie między dwoma układami, najbliżej,
  burza, po jednej chmurze każdego stylu) — sam obraz strefy z postem jak gra, ~20 s;
  przybliżenia w jednostkach ekranu (lot 190, najbliżej 760 — ten sam kadr w każdym rozmiarze okna); strażnik gry
  użytkownika (`STRAZ_GRY`: przed startem i przed każdym kadrem, kod 4). Nie zastępuje sprawdzenia w grze.
- JAK SPRAWDZIĆ: `node --test tests/zoneView.test.mjs` (WGSL w Node, blok, lekkie strony, getter przejścia, wzór chmur, kafle szumu);
  w grze `node scripts/webgpu/strefa-obraz-gra.mjs [--tryby off,worker] [--demo 1] [--pomiar 1]` — zrzuty scen dema
  w obu trybach (`.tmp/strefa-obraz/<tag>/`), porównanie z demem i off ↔ worker, powrót do układu, pipeline'y
  synchroniczne i błędy (ma być 0), czas klatki, `--tylko wypiek` (tryb off) — czas planu NARAZ (zapas) i zgodność
  wypieku w grze z plikami (eksport tym samym ziarnem ditheringu); `--pomiar 1 --start 3 --uklady sol,tau-ceti` — A/B startu z obrazem strefy i bez (`?strefaObraz=0`,
  mediana od kliknięcia „Start” do pierwszej klatki), gotowość strefy przy starcie, planety generatora, pamięć GPU i sterty. Sterownik dev w konsoli strony: `await import('/src/3d/sector/zoneViewDev.js')`,
  potem `__strefa.start()`, `__strefa.runFrames(n)`, `teleport`, `setZoom`, `keys([...])`, `stop()`.
