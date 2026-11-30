---
paths:
  - "src/3d/sector/**"
  - "src/render/zoneFrame.js"
  - "src/render/blocks/zoneBlock.js"
  - "scripts/webgpu/strefa-obraz-gra.mjs"
  - "scripts/webgpu/strefa-wypiek.mjs"
  - "public/assets/strefa/**"
---

# Obraz strefy międzygwiezdnej w Core3D (mapa gwiezdna w grze)

> Reguła obszaru. Claude Code wczytuje ją sam, gdy czytasz albo edytujesz plik pasujący do `paths`. Zasady przekrojowe i indeks reguł: `AGENTS.md`. Nową wiedzę o obszarze dopisuj tutaj: stan i zasady w czasie teraźniejszym, historię i wyniki pomiarów — do `docs/PLAN-mapa-gwiezdna.md`. Całość wdrożenia strefy (tryby strony, przejścia, zapis, bitwa, granica układu): reguła `strefa-w-grze`.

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
- SKALA LOTU (decyzja użytkownika 2026-11-30): chmury to ~200 małych skupisk w ławicach (reguła `mapa-gwiezdna`), nie
  kilkanaście obłoków wielkości mgławic. Jedna siatka instancjonowana — kwad na skupisko, jeden rysunek; skupiska poza
  kadrem obcina karta (koszt klatki rośnie z pikselami chmur w kadrze, nie z liczbą skupisk). Kłęby wszystkich skupisk
  w JEDNEJ tablicy uniformów (skupiska × 12 × 16 B ≤ 64 KB — sufit `CLOUD_GEN.maxClouds`, strażnik w testach). Skale
  faktury (`GAS_SCALES`, `GAS_FLOW`, `CLOUD_SCALES` pianki) są podane dla skali skupiska 1 i dzielone przez
  `CLOUD_SCALE` (podaje `zoneImage.js`). Na mapie sektora kłąb ma kilka px: próg masy i welonu poszerzany o ślad piksela
  (`aa` z gradientu pola / `U.pxPerLy`) — bez tego brzegi migoczą przy przesuwie. Barwa: odmiana wspólna dla ŁAWICY
  (`shoalSeed` → atrybut instancji) z małą różnicą skupisk. Burze: barwa i puls samego gazu w promieniu burzy; krążek
  wiru dawnej warstwy `Strefa:burze` przy gazie tylko jako ślad obrotu (`U.stormSwirl` 0,3 — pełny wyglądał jak
  naklejka).
- WARIANTY (`?chmury=`, `ZONE_LOOKS` w `zoneImage.js`; wybór użytkownika czeka): `a` — welony i włókna, `b` — gęsty gaz
  z żyłami pyłu, `c` — świecąca mgła z jądrami (domyślny, `ZONE_LOOK_DEFAULT`); `pianka` — dawne chmury z reliefem
  (`zoneClouds.js`, do porównania), `stare` — obraz sprzed chmur. Warianty a / b / c to NASTAWY jednego grafu
  (`GAS_VARIANTS`); graf budowany raz dla wariantu z adresu. Po wyborze: zostaje jeden wariant, reszta i `pianka`
  (z kaflem A i `sampleCloudTile` — używa go jeszcze faktura mgławic) do usunięcia.
- GAZ — BUDOWA (`zoneGas.js`): kształt = wzór rozgrywki jak niżej; faktura z kafla C (`chmury-c.png`: R włókna,
  G welony, B żyły pyłu) w pięciu skalach (`GAS_SCALES`, 1,7 ly … 0,03 ly przy skali 1) — wagi skal przechodzą z przybliżeniem od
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
- TŁO przy chmurach: `ZONE_LOOK` — wypiek galaktyki `bgGain` 0,16 (pasma ledwie widoczne), ośrodek × 0,12.
- A/B: `?chmury=stare` (`ZoneImage` `look: 'stare'`) — obraz sprzed chmur (mgławice z mgiełką, pełne tło, bez warstwy
  chmur), do usunięcia po ocenie użytkownika.
- SZYBKIE ZRZUTY WYGLĄDU: `node scripts/webgpu/strefa-chmury.mjs --out .tmp/chmury/<tag> [--rozmiar 5120x1440]
  [--lawica law-1] [--mglawica mg-2] [--wszystkie 1] [--look a|b|c|pianka|stare] [--daleko 1]` (kadry: cała
  mapa, cała ławica, lot w środku ławicy / w przesmyku / na skraju, najbliżej, burza) — sam obraz strefy z postem jak gra, ~20 s;
  przybliżenia w jednostkach ekranu (lot 190, najbliżej 760 — ten sam kadr w każdym rozmiarze okna); strażnik gry
  użytkownika (`STRAZ_GRY`: przed startem i przed każdym kadrem, kod 4). Nie zastępuje sprawdzenia w grze.
- JAK SPRAWDZIĆ: `node --test tests/zoneView.test.mjs` (WGSL w Node, blok, lekkie strony, getter przejścia, wzór chmur, kafle szumu);
  w grze `node scripts/webgpu/strefa-obraz-gra.mjs [--tryby off,worker] [--demo 1] [--pomiar 1]` — zrzuty scen dema
  w obu trybach (`.tmp/strefa-obraz/<tag>/`), porównanie z demem i off ↔ worker, powrót do układu, pipeline'y
  synchroniczne i błędy (ma być 0), czas klatki, `--tylko wypiek` (tryb off) — czas planu NARAZ (zapas) i zgodność
  wypieku w grze z plikami (eksport tym samym ziarnem ditheringu); `--pomiar 1 --start 3 --uklady sol,tau-ceti` — A/B startu z obrazem strefy i bez (`?strefaObraz=0`,
  mediana od kliknięcia „Start” do pierwszej klatki), gotowość strefy przy starcie, planety generatora, pamięć GPU i sterty. Sterownik dev w konsoli strony: `await import('/src/3d/sector/zoneViewDev.js')`,
  potem `__strefa.start()`, `__strefa.runFrames(n)`, `teleport`, `setZoom`, `keys([...])`, `stop()`.
