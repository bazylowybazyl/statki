---
paths:
  - "docs/PLAN-mapa-gwiezdna.md"
  - "src/game/zone/**"
  - "src/ui/zone/**"
  - "tests/zone*.test.mjs"
  - "scripts/webgpu/podroz-gra.mjs"
  - "src/3d/sector/**"
  - "src/render/zoneFrame.js"
  - "src/render/blocks/zoneBlock.js"
  - "scripts/webgpu/strefa-obraz-gra.mjs"
  - "scripts/webgpu/strefa-wypiek.mjs"
  - "public/assets/strefa/**"
---

# Strefa międzygwiezdna w grze: tryby strony, przejścia, zapis, bitwa, obraz w Core3D

> Reguła obszaru. Claude Code wczytuje ją sam, gdy czytasz albo edytujesz plik pasujący do `paths`. Zasady przekrojowe i indeks reguł: `AGENTS.md`. Nową wiedzę o obszarze dopisuj tutaj: stan i zasady w czasie teraźniejszym, historię i wyniki pomiarów — do `docs/PLAN-mapa-gwiezdna.md`.

## Stan

- W BUDOWIE (od 2026-11-24) na gałęzi `strefa/integracja`. Ustalenia, scenariusze przejść, format zapisu, model walki, API haków i granice plików: `docs/PLAN-mapa-gwiezdna.md` § „SPEC wdrożenia w grze” — to źródło prawdy; zmiana ustaleń = poprawka SPEC. Moduł danych sektora i demo: reguła `mapa-gwiezdna`; układy w grze: reguła `uklady-gwiezdne`.
- Każdy etap dopisuje tu swoją sekcję (stan, zasady, pułapki, jak sprawdzić), gdy jego kod wchodzi na gałąź integracyjną.
- GLOBY `paths` tej reguły dochodzą razem z plikami (strażnik `tests/agentsMd.test.mjs`: każdy glob musi trafiać w śledzony plik). Docelowe: `src/game/zone/**`, `src/ui/zone/**`, `src/3d/sector/**`, `src/3d/zoneFx/**`, `src/data/fleetHulls.js`, `dema/przejscia-strefy*`, `scripts/webgpu/podroz-gra.mjs`, `tests/zone*.test.mjs` — sesja, która tworzy pierwszy plik katalogu, dopisuje jego glob (w cudzysłowie).

## Zasady (ze SPEC — skrót dla piszących kod)

- STRONA kontra TRYB: strona (układ `?uklad=<id>` albo pustka `?strefa=1`) jest stała do przeładowania; tryb (`system` / `zone` / `battle`) zmienia się w biegu. Tryb `zone` działa na każdej stronie — świat strony jest wtedy zamrożony, Core3D rysuje scenę strefy.
- Przeładowanie tylko przy przylocie do INNEGO układu i przy bitwie zaczętej na stronie układu; zawsze w fazie `hold` przejścia.
- Przejście = automat faz `charge → out → hold → in → settle`; gra przełącza scenę, zamraża, teleportuje, zapisuje i przeładowuje tylko w `hold` przy pełnym zakryciu. Każde przejście ma efekt domyślny `fade`.
- Floty sektora liczą się na żywo w każdym trybie (`stepFleets` w pętli gry); gracz poza strefą nie jest celem.
- Zapis: opcjonalny blok `zone` zapisu gracza (wersja zapisu bez zmian); blok z innym ziarnem albo wersją sektora jest odrzucany, reszta zapisu zostaje.
- Obraz strefy idzie przez `Core3D` (jeden renderer, TSL, rozgrzewka, oba tryby renderu); styk gra ↔ obraz to `src/3d/sector/zoneView.js` i blok migawki strefy. Moduły obrazu nie czytają `window` ani DOM.
- Dane sektora tylko z ziarna (reguła `mapa-gwiezdna`); losowość obrazu przejść — `fxRandom`.

## Etap 1A: tryb strefy w grze (logika, klej, HUD, zapis, przejścia)

Stan (2026-11-24): kod na gałęzi etapu (`claude/strefa-1a-tryb-886f62`), do scalenia w `strefa/integracja`; obraz GPU strefy (etap 1B) jeszcze nie wpięty — strefę rysuje nakładka 2D.

- PLIKI: czyste moduły `src/game/zone/` — `zoneState.js` (stan strefy gracza: statek `createShip` / `stepShip`, paliwo, zegar, eksploracja, floty z rozbiegiem 90 s, trasa, autopilot, skan aktywny, atak, zdarzenia flot → dziennik, alarm pościgu, `encounter`; `advanceZoneClock` z krokiem D10), `zoneTransitions.js` (automat faz, rejestr efektów `ZoneTransitionFx`, `fade`, `onPhase`, rekord sessionStorage), `zoneSave.js` (blok `zone`: budowa, odczyt, odrzucenie, `restoreZoneState`), `zoneRules.js` (punkty skoku świata = rogi wejścia, strefa 60 tys. j., warunki wylotu i skoku, róg ku celowi trasy), `zoneMode.js` (KONTROLER trybu strony z hakami świata: wylot, przylot, mapa, kamera strefy), `zoneViewFill.js` (wypełnianie `view` dla `ZoneView`); nakładka `src/ui/zone/zoneOverlay.js`; klej — blok „STREFA MIĘDZYGWIEZDNA” w `index.html` (za „ZAPIS GRACZA”); strona pustki `VOID_SYSTEM` / `isVoidPageSearch` w `src/data/starSystems.js`; kontekst wejścia `zone` i akcje w `src/input/`; punkty skoku na radarze — `env.jumpPoints` w `src/ui/radar/radarFeed.js`.
- TRYB STREFY = świat strony STOI: gałąź `zoneLoopFrame` w `loop()` PRZED `beginRenderSlotsFrame()` (bez fizyki, ruchu v2, fabuły, dźwięków świata, `render()`); `rwHost.present()` i limit klatek zostają, autozapis działa (`tickPlayerSave`). Nowy moduł wołany w `loop()` za tą gałęzią w strefie nie biegnie — nic nie trzeba dopisywać; rzecz, która MA biec w strefie, idzie do `zoneLoopFrame`. W trybie układu `zoneSystemFrame` (po `tickPlayerSave`) liczy floty sektora czasem gry kroków fizyki, przejścia i podgląd mapy.
- PRZEJŚCIA robi słuchacz faz kontrolera: wylot (`depart`) — `charge`: HUD gaśnie, skrzydło dostaje POWRÓT, TRAVEL TO gaśnie; `hold`: hak `freezeWorld` (lina holownicza, CIC, dźwięki, klawisze), statek strefy w `zoneExitFromWorld`, tryb `zone`; przylot (`arrive`) do układu strony — `hold`: `unfreezeWorld` (teleport wzorem `DevScene.teleport` + `syncCamera`, róg wejścia, pęd bojowy wzdłuż kursu), tryb `system`; do innego układu — `reloadInto` (zapis z `zoneSaveOverride`: układ celu, róg, Atlas w rogu; `sessionStorage['hullfall.przejscie']`; `?uklad=<id>&wczytaj=1&przejscie=arrive`), nowa strona wznawia od `hold` (`resumeTransition` przed pierwszą klatką, `in` po 3 klatkach). `beforeunload` w trakcie przeładowania zapisuje ten sam stan celu (`zoneSaveOverride`).
- WARUNKI WYLOTU (`departBlockReason`): punkt skoku (okrąg 60 tys. j. wokół rogu `systemEntrySpawn`), zwykły lot (`playerInStableFlight`, bez RTS), bez blokady masy (`playerMassLocked`), poza kampanią, bez podzielonego ekranu; fregata zwiadu i eskadry w powietrzu → odwołanie i czekanie (`pendingDepart`), odlot z punktu przerywa. Skok do układu: punkt skoku strefy w zasięgu wejścia, układ co najmniej `SEEN`.
- ZAPIS: blok `zone` (`buildZoneSave` w `buildCurrentPlayerSave`), `systemId` = `ZoneMode.saveSystemId()` (strona albo — na stronie pustki — ostatni układ), `player.x / y` w strefie = miejsce Atlasa na stronie (róg wylotu). Wczytanie: `applyZoneSave` w `startGame` (po `applyPlayerSave`) — `zone` → tryb strefy od startu; zapis w strefie na stronie INNEGO układu → `reloadIntoVoid` (`?strefa=1&wczytaj=1`), na stronie pustki `parsePlayerSave(…, { zonePage })` przyjmuje zapis w strefie. Przeładowanie w układ (`reloadIntoSystem`) zdejmuje `strefa=1` z adresu. Bez bloku — świeży stan, pełny bak, rozbieg flot 90 s.
- WEJŚCIE: kontekst `zone` (`_inputFlags.zone` = tryb strefy albo otwarta mapa gwiezdna; stos: … stacja → strefa → CIC → gra). Główny keydown przy `ZoneMode.inputZone` idzie do `ZONE_KEYDOWN_ORDER` (`Enter` — skok do układu, `M` — mapa, `Tab` — z podglądu z układu do CIC, `X` skan aktywny, `F` atak na bandę ≤ 0,35 ly, `T` autopilot do punktu skoku celu trasy, `R` wyznacz kurs, Spacja, P); pad w strefie (`padZoneStep`, `ZONE_PAD_ACTIONS`): Y skok, View mapa, RT atak, A autopilot, LB / RB zoom; lot czyta klatka strefy z `Input.keyAxis` / `padAxis` (`fly.*` mają kontekst `zone`; dopalacz = nurt); mysz: LPM — wybór układu / „WYZNACZ KURS”, przeciągnięcie — przesuw mapy, PPM — autopilot do najbliższego punktu skoku układu albo do punktu; kółko — zoom (w locie daleko → mapa). W układzie: `Enter` (`nav.jump`) w punkcie skoku = wylot, poza nim z wyznaczoną trasą = TRAVEL TO do rogu kursu; `M` (`ui.cicMap`) — cykl gra → CIC → mapa gwiezdna → gra (pierwsze naciśnięcie jak dawniej otwiera CIC), `Tab` — CIC bez zmian (z mapy gwiezdnej wraca do CIC); oddalenie CIC poza najdalszy zoom → mapa gwiezdna, przybliżenie mapy ponad najbliższy zoom → zamknięcie (do CIC, gdy mapa przyszła z CIC; hak `mapClosed`).
- PUNKTY SKOKU W UKŁADZIE: `ZONE_JUMP_POINTS` (stałe obiekty — klucze śladów radaru) — HUD w świecie (romb, okrąg strefy, podpis, róg kursu z namiarem przy brzegu kadru, podpowiedź skoku; gaśnie z soczewką skoku `_hudLensAlpha`), CIC (`drawZoneCicJumpMarks` po `CICDisplay.draw`, przekształcenie z `CICDisplay.getView()`), radar (rekord `station` z klasą `JP`), cele TRAVEL TO (`collectTravelTargets`, rodzaj `jumpPoint`; `travelToSnapped` → `zoneTravelToCorner`), koniec TRAVEL TO w rogu z wyznaczoną trasą = wylot (`zoneTravelArrived`, `travelNav.jumpCorner`).
- OBRAZ: `ZoneView` (etap 1B) ładuje się przez `import.meta.glob('./src/3d/sector/zoneView.js')` (bez pliku — pusty słownik, bez 404 i błędu konsoli); jest → `ZoneView.init(sector, fleets)`, `setActive` przy zmianie widoku, `createViewState()` raz, co klatkę `fillZoneViewState` (`src/game/zone/zoneViewFill.js` — płaskie tablice flot `fleetX`… z ekstrapolacją reszty kroku 10 Hz, pisze tylko pola obecne w `view`) + `ZoneView.frame(view)`, a w KAŻDYM trybie `ZoneView.setTransition(rekord automatu | null)` (rekord z polami płaskimi `dirX`, `dirY`, `tintR / G / B`, `reload`, `p6`, `p7` — liczone raz na starcie przejścia, `cover` liczy automat). Tryb off: `ZoneView.blit(ctx, W, H)` przed nakładką; worker w trybie strefy: `renderSnapshot.packZonePage(zoneSnapFrame())` → `rwHost.postFrame()` → nakładka → `rwHost.commitOverlay(k)`; podgląd z układu — strona pełna zwykłą drogą. Bez modułu nakładka rysuje obraz zastępczy (tło, mgławice z `nebulaDensityAt` — wypiek 2 px/ly raz, szlaki, gwiazdy, floty, Atlas z ogonem); w trybie worker kanwa gry jest wtedy widoczna wprost (`zoneSyncDirectCanvas` — worker nie dostaje stron, pierścień nakładek się nie przełącza; po powrocie do układu kanwa zostaje widoczna, aż worker złoży 3 nowe klatki — inaczej mignąłby obraz sprzed wylotu). Zakrycie `fade` i komunikaty strefy (`zoneBanner` — HUD kokpitu jest w strefie schowany) rysuje strona na kanwie gry.
- PUŁAPKI: (1) w strefie `__frameId` stoi (świat nie liczy klatek) — narzędzia czekają na `ZoneDev.mode` i `__harness.clock.gameFrames`; (2) zapis w trakcie przeładowania przejścia musi nieść stan CELU (`zoneSaveOverride`), inaczej `beforeunload` zapisze stronę sprzed skoku; (3) `restoreZoneState` z migawką flot z innego sektora — floty od zera z rozbiegiem, reszta bloku zostaje; (4) kontroler tworzy się w `startGame` (`ensureZoneMode`; sektor ~15 ms + rozbieg flot ~30 ms) — przed startem gry `ZoneMode` = null i każdy hak to sprawdza.
- ZNANE / DO ZROBIENIA: wyjście z pędem w przylocie bez rampy i ślizgu warpa (prędkość bojowa wzdłuż kursu); gwiazda strony pustki tylko mała (`star.hidden` — obraz jej jeszcze nie gasi; w trybie strefy niewidoczna pod nakładką); pad w układzie bez skoku w strefę (Y zajęte przez warp); bitwa (`battle`) — etap 2 (zaczep `ZoneMode.beginEncounter` → `zoneEncounterStub`: komunikat, banda odskakuje — `fleetBreakOffPlayer`).
- JAK SPRAWDZIĆ: `node --test tests/zoneState.test.mjs tests/zoneTransitions.test.mjs tests/zoneSave.test.mjs tests/zoneRules.test.mjs tests/zoneMode.test.mjs tests/playerSave.test.mjs tests/inputActions.test.mjs tests/inputContext.test.mjs`; prawdziwa gra `node scripts/webgpu/podroz-gra.mjs [--tryby worker,off] [--tag x] [--cel alfa-centauri]` (Słońce → punkt skoku → mapa i kurs → wylot → lot → F5 w strefie → przylot z przeładowaniem → F5 w układzie → P1 / P2a → strona pustki; zrzuty `.tmp/podroz/<tag>/`, 0 błędów, 0 pipeline'ów sync). Konsola: `ZoneDev.stats()`, `ZoneDev.toCorner(0)`, `ZoneDev.depart()`, `ZoneDev.toJumpPoint('tau-ceti', 1)`, `ZoneDev.arrive()`, `ZoneDev.map()`, `?strefa=1`.

## Obraz strefy w Core3D (etap 1B)

Stan: scena strefy w grze w obu trybach renderu — warstwy dema `dema/mapa-gwiezdna-obraz.js` i `-floty.js` przeniesione do
`src/3d/sector/`, styk `ZoneView` (`zoneView.js`), blok migawki `zone`, sterownik dev i narzędzie zrzutów. Klej w
`index.html` (wołanie API w trybie strefy) pisze etap 1A.

- PLIKI: `zoneImage.js` (scena strefy: tło z wypieku + gwiazdy nieba + trzy warstwy paralaksy + ośrodek, mgławice z
  wypieków, mgiełka rozgrywki, burze — wiry, błyski i PIORUNY jako kwady odcinków, szlaki, gwiazdy układów, pył przed
  kamerą), `zoneFleets.js` (sylwetki z atlasu na OffscreenCanvas, ogony z historii w buforze storage, dysze, Atlas —
  wiersz po flotach), `zoneBakes.js` (wypieki), `zoneTsl.js` (hasz u32, szum, fbm obrazu i `fbmGame` = `fbm2` rozgrywki),
  `zoneView.js` (API strony + `createZoneRenderer` + `createZoneWorkerView`), `zoneViewDev.js` (sterownik dev — NIE w grze),
  `src/render/zoneFrame.js` (czysty stan strony `ZONE_PAGE`, widok klatki, stan przejścia), `src/render/blocks/zoneBlock.js`.
- KLATKA: `Core3D.renderZone(scena, kamera)` — wzór `renderBackdrop`: WŁASNA scena strefy (bez świateł — klucze
  materiałów gry bez zmian), ten sam post (jeden bloom, ACES, sRGB), bez klatki `Core3D.fx`, maski słońca, nakładki,
  DIST, gorącego powietrza i mgły wojny; rulon gaszony na czas klatki (wspólny uniform z passami świata). Scena gry
  stoi (`_syncSceneMatrices` po niej nie chodzi). Nieaktywna strefa = `renderZone` nie jest wołane: klatka gry bez zmian.
- API (woła 1A): `ZoneView.init(sector, fleets)` raz, `setActive(on)`, `createViewState()` → obiekt STAŁY z tablicami
  typowanymi (`createZoneViewState`: time, camX / camY / zoom [px CSS na ly], viewW / viewH [px CSS; 0 — kanwa Core3D],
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
  `_buildHaze` (strażnik wzoru w `tests/zoneView.test.mjs`). Losowość obrazu (błyski, pioruny) — `fxRandom`.
- JAK SPRAWDZIĆ: `node --test tests/zoneView.test.mjs` (WGSL w Node, blok, lekkie strony, getter przejścia);
  w grze `node scripts/webgpu/strefa-obraz-gra.mjs [--tryby off,worker] [--demo 1] [--pomiar 1]` — zrzuty scen dema
  w obu trybach (`.tmp/strefa-obraz/<tag>/`), porównanie z demem i off ↔ worker, powrót do układu, pipeline'y
  synchroniczne i błędy (ma być 0), czas klatki, `--tylko wypiek` (tryb off) — czas planu NARAZ (zapas) i zgodność
  wypieku w grze z plikami (eksport tym samym ziarnem ditheringu); `--pomiar 1 --start 3 --uklady sol,tau-ceti` — A/B startu z obrazem strefy i bez (`?strefaObraz=0`,
  mediana od kliknięcia „Start” do pierwszej klatki), gotowość strefy przy starcie, planety generatora, pamięć GPU i sterty. Sterownik dev w konsoli strony: `await import('/src/3d/sector/zoneViewDev.js')`,
  potem `__strefa.start()`, `__strefa.runFrames(n)`, `teleport`, `setZoom`, `keys([...])`, `stop()`.
