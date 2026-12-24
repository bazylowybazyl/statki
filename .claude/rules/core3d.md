---
paths:
  - "src/3d/core3d.js"
  - "src/3d/fx/**"
  - "src/3d/tsl/**"
  - "src/3d/hexShips3D*.js"
  - "src/3d/sunShadowMask*.js"
  - "src/3d/hullShadowSdf.js"
  - "src/3d/bloomConfig.js"
  - "src/3d/rozgrzewka.js"
  - "src/3d/pamiecKarty.js"
  - "tests/pamiecKarty.test.mjs"
  - "scripts/webgpu/pamiec-*.mjs"
  - "src/3d/zakresyWysylki.js"
  - "src/3d/renderTargetResize.js"
  - "src/3d/sceneOrigin.js"
  - "src/3d/snopy/**"
  - "tests/snopy3D.test.mjs"
---

# Core3D: klatka i passy, post i bloom, efekty GPU, maska słońca, wydajność renderu

> STAN 2026-12-13: opis wpięcia w starą grę jest historyczny (tag `checkpoint-stara-gra-2026-12-13`); nowa gra — `docs/PLAN-nowa-gra-3d.md`.

> Reguła obszaru (podział AGENTS.md, 2026-10-19). Claude Code wczytuje ją sam, gdy czytasz albo edytujesz plik pasujący do `paths`. Zasady przekrojowe i indeks reguł: `AGENTS.md`. Odnośnik „§ X” = nagłówek sekcji w tej albo innej regule (`grep -rn "## X" .claude/rules`). Nową wiedzę o obszarze dopisuj tutaj: stan i zasady w czasie teraźniejszym, historię i wyniki pomiarów — do `docs/`.

## Pliki obszaru (z mapy repozytorium)

- **`src/3d/core3d.js`** — **jedyny współdzielony rdzeń renderu 3D**: `WebGPURenderer` (`three/webgpu`), `scene`, kamery, passy scen do `composerTarget`, post jako `RenderPipeline` (TSL). Wspólne pomocniki TSL: `src/3d/tsl/`.

- **`src/3d/hexShips3D.js`** — aktualizacja i render statków/hexów 3D; końcowe wywołanie renderu 3D (`Core3D.render()`) i kopiowanie na 2D.

- **`src/3d/fx/`, `src/3d/weapons/`, `src/3d/rockets/`, `src/3d/warp/`** — efekty z dem WebGPU: infrastruktura efektów GPU (klatka `Core3D.fx`, siatka świateł, zniekształcenia, początek pul), broń (`WeaponFx`), rakiety (reżyser `RocketEffects`), warp „Nurt” (`WarpNurt`). Opisy: § „Miejsca do pracy” (Core3D), „Efekty broni”, „Rakiety”, „Wybuchy WebGPU”.

## Pipeline renderowania (aktualny)

1. **Gameplay i fizyka** dzieją się w 2D (`index.html`, kadłuby na belkach `hullBodies.js`, logika broni/NPC/HUD).

2. W `render(alpha, frameDt)` aktualizowane są moduły 3D:
   - `WarpNurt.update(…)` (warp „Nurt”: ośrodek, bańki, szczeliny, gwiazdy i mgławica skoku — przed planetami)
   - `updatePlanets3D(frameDt, cam)`
   - `SpaceDust3D.frame(dt, camNoShake, camera2, wł.)` (pył kosmiczny — prędkość kamery do smug; uniformy w haku passa ortho)
   - `haloRings.update(frameDt, cam, …)` (ring „Halo”)
   - `updateStations3D(stations)`
   - `updateWorld3D(frameDt, vfxTime)`
   - `updateHexShips3D(cam, hexEntities)`
   - `asteroidBelt.prepareFrame(frameDt, ship, …)` (pas asteroid — wejście klatki; praca w kroku `Core3D.fx` przed passami)

3. Finalna klatka 3D (kanwa WebGPU `#webgl-layer`) jest kopiowana na główny canvas przez `drawHexShips3D(ctx, W, H)` — w TYM SAMYM zadaniu JS co render (po `await` kanwa WebGPU bywa pusta). Podzielony ekran = 2× `Core3D.renderSingle` + wycinki (jeden render z nożyczkami nie istnieje: `clear()` w WebGPU czyści cały cel).

4. HUD/overlays 2D są rysowane na końcu.

## Core3D (`src/3d/core3d.js`)

- Modyfikacje renderera, passów scen (runner `_runScenePass`: tło → planety → halo → ring-planety → ortho → tarcze → FG, wszystko do `composerTarget` HalfFloat MSAA 4, czyszczona tylko głębia) i postu (`RenderPipeline`) rób wyłącznie tutaj.

- CZYSZCZENIE W PASSIE I ROZWIĄZANIE MSAA RAZ NA RENDER (2026-10-29, pole asteroid przy 5120 × 1440 — `docs/AUDYT-wydajnosc-baza-gpu-2026-10-28.md` § 9): cel sceny czyści loadOp „clear” PIERWSZEGO renderu passa (`_renderPassScene` — autoClear na czas jednego `render()`), nie `renderer.clear` — three r183 robi z `clear()` osobny pass z własnym zgłoszeniem i rozwiązaniem MSAA całego celu, bez znaczników czasu. Haki passa (`addPassHook`) idą PRZED czyszczeniem i nie rysują do celu sceny (piszą bufory albo własne cele). MSAA rozwiązuje tylko ostatni wykonywany pass sceny renderu (`_lastScenePass`; łatka `_getRenderPassDescriptor` — `_skipIntermediateResolves` zdejmuje resolveTarget wcześniejszym passom do `composerTarget`, próbki zostają w celu MSAA): `composerTarget.texture` jest ważne dopiero po pętli passów — nowy odczyt tekstury sceny między passami wymaga wyłączenia pominięcia przed nim. Tło menu, pre-pass halo i inne cele bez zmian. A/B: `Core3D.clearInPass` / `msaaResolveOnce = false`; licznik `resolveStats.skipped`; strażnik źródeł three: `tests/czyszczenieWPassie.test.mjs`. CELE POMOCNICZE W KLATCE (2026-11-02): warstwa DIST (`_renderFxDistortion` — kolor w passie warstwy, głębia bez czyszczenia jak dawniej) i mapa gęstości dymu rakiet (`smoke.js renderDensity` — gdy są cząstki) też czyszczą w passie — wspólny pomocnik `renderCzyszczac(renderer, scena, kamera, kolor, głębia, szablon)` (`src/3d/czyszczenieWPassie.js`, z niego `_renderPassScene`); nowy render do własnego celu poprzedzony `renderer.clear()` → ten pomocnik (kolor czyszczenia z `setClearColor` przed nim; scena celu bez `background` — tło sceny weszłoby do czyszczenia). A/B: `CZYSZCZENIE_AB.pomocnicze = false`. Harness: izolacja warstw (`__harness.scene.isolate`) przy pominiętym renderze z autoClear robi to czyszczenie osobno — inaczej w zrzutach warstw zostaje stary cel.

- ZNACZKI GŁĘBI PRZED PASSEM (`Core3D.addPassDepthStamp(passName, { scene, active })`, 2026-10-29): scena znaczka (bez świateł, materiały `colorWrite = false`) rysowana kamerą passa gry (ortho, warstwa 0) do głębi celu sceny przed renderem passa — z czyszczeniem passa, jeśli to pierwszy render; `active()` decyduje co render. Dziś: skały gry przed passem tła (z = 0 — w passie tła odpada wszystko z testem głębi; reguła `pas-asteroid`). Warunek właściciela: znaczek leży ŚCIŚLE wewnątrz pokrycia czegoś nieprzezroczystego, co pass gry rysuje później z zapisem koloru — inaczej obraz się zmienia. Dlatego znaczki idą tylko, gdy pass gry rysuje w tym renderze (`_stampCoverRuns`: `renderPassOrtho.enabled` i `perfToggles.orthoPass` — przełącznik passa wyłącza je razem z passem; bez tego pod niewidocznymi skałami gry w tle zostawały czarne dziury). Rozgrzewka: `Core3D.prewarmPass(scena, 0, { ortho: true })`. Kamery 3D (wspólna głębia passów) — bez znaczków. A/B: `Core3D.depthStamps = false`; licznik `stampStats`.

- Bloom jest JEDEN — w poście Core3D (od zadania 20 bez overlaya i jego bloomu). Parametry (strength/radius/threshold) żyją w `src/3d/bloomConfig.js` — jedyne źródło prawdy; na żywo — konsola `DevVFX.bloom` (Core3D strony, tryb `off`; panel Bloom z F12 usunięty 2026-10-19).

- Bloom przepuszcza przez próg CAŁY teksel (nie nadmiar) i dokłada ~3 × strength jego energii (suma wag mipów 3,0; radius tylko przesuwa wagę między mipami; rozmycia gubią ~3%): Core3D 0,85 → ~2,5×. Jasność nowego emitera dobieraj z tym w głowie. **Od zadania 25b (decyzja użytkownika 2026-09-28: „do poziomu dem”) bloom gry = bloom dem WebGPU:** `col + bloom(col, strength, radius, threshold)` bez mnożnika, jak `dema/bronie-webgpu`, `rakiety-webgpu`, `asteroidy-webgpu`, `warp-webgpu` (do 25b gra mnożyła bloom × 3 — `BLOOM_ZGODNOSC_WEBGL`, obraz 1:1 z dawnym `UnrealBloomPass`, ~7,5×). **Efekty z dem wchodzą 1:1 — bez kolan i mnożników kompensujących bloom** (dawne `warp/bloomKnee.js`, `beltBloomKnee` usunięte); stare emitery spoza dem mają ~1/3 dawnej poświaty — przestrojone tylko tam, gdzie zamierzona poświata znikała (korona słońca: `SUN_BLOOM_NADMIAR` w `planet3d.assets.tsl.js`). Algorytm BloomNode (strażnik różnic three i braku mnożnika: `tests/webgpuPost.test.mjs`); od zadania 23 liczony compute (`BloomGryCompute`, `tests/bloomCompute.test.mjs`).

- Post (`src/3d/tsl/postGry.js`): scena (`composerTarget`) → bloom → „uber” → kanwa, jako `RenderPipeline`. Bloom =
  `BloomGryCompute` (`src/3d/tsl/bloomCompute.js`: 12 kroków BloomNode jako kernele w JEDNYM `renderer.compute(lista)`, cele
  bit w bit — `scripts/webgpu/bloom-parzystosc.mjs`), liczony raz na RENDER (podzielony ekran = dwa `renderSingle`), rozmiar =
  bufor rysowania × `resolutionScale`, alfa = max(rgb) bloomu jak przy dawnym blendzie. „Uber” próbkuje scenę i bloom tym
  samym przesuniętym UV (gorące powietrze do 24 źródeł, dyspersja dysz, zniekształcenia efektów), potem ACES gry i sRGB
  (krzywa za uniformem `uToneMap`: `Core3D.setToneMapping({ mode: 'aces' | 'agx', exposure, contrast })`, `?ton=agx` — A/B AgX z lookiem
  kontrastu Blendera, `agxGry` w `kolorGry.js`; domyślnie ACES — audyt światła okrętów 2026-12-03: na bieli TN prawie bez różnicy, a niebo tła
  jest wypiekane pod odwrotność ACES);
  przed bloomem i w odczytach sceny siatka bezpieczeństwa NaN / ±Inf → 0 (`hdrBezpieczny` — test bitów wykładnika, nie
  `x != x` ani min / max). Dwa `RenderPipeline` zbudowane raz — z bloomem i bez (`perfToggles.bloom`, czytane w każdym
  renderze), gorące powietrze = uniform `uHeatOn`: przełączniki bez przebudowy. Strojenie bloomu = uniformy
  (`_applyBloomPassConfig` co klatkę, konsola `DevVFX.bloom`). Gorące powietrze w podzielonym ekranie ma tylko widok gracza 1.
  Pass compute bloomu bierze listę kerneli spoza bloomu (`bloomPass.render(renderer, extra)` — pamięć szumu mgły wojny,
  SONDA ZASŁONIĘCIA SŁOŃCA): nowy odczyt sceny przed „uber” — kernel na tę listę, nie osobny pass. BLASK NOWEGO SŁOŃCA
  (nowa gra, `jedenSwiat`): uniformy `_blask` (gaszone w każdym `_updatePostUniforms`, włączane po `syncCamera` w
  `_updateSunGlare`), gałąź „uber” po rulonie, przed nakładką i ACES — reguła `slonce-gry`.

- OBRÓT KADRU (`cam.roll`, 2026-10-19; obraca demo `dema/warp-ped.html` — kamera w skoku kursem w górę — i od
  2026-10-23 HIPERCRUISE gracza w grze, reguła `kamera`):
  kamera gry może nieść kąt `roll` [rad] (brak pola = 0); konwencja `src/render/viewRoll.js` (warstwa szwu — liczy z nią też
  HUD gry; `src/3d/viewRoll.js` to re-eksport dla modułów renderu) — ekran = R(−roll)·(świat −
  kamera)·zoom w osiach gry (y w dół): `cameraRoll(cam)`, `rollToScreen` / `rollToWorld`, `rolledHalfExtents` (pół pudła
  osi świata wokół obróconego kadru — culling i pudła). `syncCamera` obraca kamery three (`cameraOrtho.rotation.z =
  −roll`, `cameraPersp.up = (sin roll, cos roll, 0)` przed `lookAt`, `Core3D.viewRoll`); obrót znają: maska słońca
  (`uViewRot` — świat piksela), gorące powietrze (`_pushHeatHazeForCamera`), zniekształcenia (`DistortionField.commit(…,
  roll)` — pozycje i kierunki źródeł w osiach ekranu), kadr efektów (`FxFrame._viewRect`), warp „Nurt” (pudła ośrodka,
  odcinanie, mgławica, smugi, rulon), soczewka świata i culling planet (`planet3d.assets.js`: `lensToWorld`,
  `isCircleVisibleInGameCamera`), okno pola pasa (`AsteroidBelt._computeView`) i ringi „Halo” (kamera ringu, pudło
  kadru — `HaloRingGame.update`), mgła wojny w poście (`uFogRot` — punkt świata piksela, `packFogView` z pudłem
  obróconego kadru), pył kosmiczny (`G4.yz` — wzór drobin i smugi do osi ekranu, kontener z obróconego kadru), komety
  (`_inView`), proxy statków ruchu (`ShipProxyBatch3D.begin`), przeładunek w portach (`portCargo3D` — pudło kadru stanowisk), budżet marszu wybuchów, bitwa w głębi (`warBackdrop3D`). Przy roll = 0 każda z tych ścieżek daje te same liczby co bez obrotu. W grze kąt niesie migawka workera
  (`HEAD.CAM_ROLL` / `CAMNS_ROLL` → `cam.roll` / `camNs.roll` w `render.worker.js`); po stronie gry z obrotem liczą
  rzuty HUD-u (`worldToScreenInto` / `screenToWorld`, `screenAngleFor`), pudło cullingu kadłubów (`fillHexCullInfo`),
  bramka efektów trafień i okno gazu przestrzeni. Stacje (`updateStations3D` bez pudła) i dysze (pudło z `fillHexCullInfo`)
  nie potrzebują nic więcej. Nowy moduł rzutujący sam — `rollToScreen` / `rolledHalfExtents`.

- POCHYLENIE KAMERY (`cam.tilt` [rad], rzut „izometryczny” — DOMYŚLNY od 2026-12-02, decyzja usera: „przechodźmy na 3D
  izometryczny jako domyślne”; 40° — `CAMERA_TILT_DEFAULT_DEG`, odczyt adresu `cameraTiltFromSearch` w `viewRoll.js` —
  jedno źródło dla strony i Core3D w workerze; `?izo=<stopnie od pionu>` zmienia kąt, `?izo=0` — dawny widok prosto z
  góry, obraz i liczby jak przed pochyleniem; bazy zrzutów sprzed 2026-12-02 są z góry — porównanie z nimi tylko z
  `--query izo=0`; wzór kadru — `dema/statki-3d/obraz/kamera.js`): rzut ortograficzny pochylony
  wokół poziomej osi ekranu po obrocie kadru, ekran = zoom · (u, v·cos − z·sin), (u, v) = R(−roll)·(świat − kamera),
  osie gry, z w górę (`src/render/viewRoll.js`: `cameraTilt(cam)`, `rolledHalfExtents(…, out, tilt)` — pół kadru w
  pionie / cos). `syncCamera` NIE obraca kamer: dokłada ŚCIĘCIE y' = y·cos + (z świata)·sin w przestrzeni widoku do
  macierzy rzutu obu kamer (`tiltProjection`, P' = P·S, wysokość kamery ortho `ORTHO_CAM_Z`, perspektywy — z FOV jak
  dziś) — w ortho to dokładnie obraz kamery pochylonej, z = 0 wspólne z perspektywą, a głębia, przestrzeń widoku
  (światło, `modelSlabDepth`, kolejność przesłaniania wzdłuż promienia) i frustum three (liczone z macierzy) zostają
  jak z góry; skutek: odblaski i fresnel liczone jak z góry. Kwady efektów (`tsl/billboard3D.js`) w trybie pochylonym
  idą twarzą do kamery (osie z `syncCamera`, „góra” = (cos·góra kadru, sin), przód = kierunek promienia ścięcia).
  Pochylenie znają dziś: marsz gazu wybuchów (`GasVolume._rayView` — promień i oko z macierzy rzutu) i plazmy warpa
  (`tiltViewDir`, `viewRoll.js`), połówki gazu przestrzeni (`tiltPlaneShift`), lampki gotowości wież i wysokość lufy
  (`turretMuzzleZ` — błysk, pocisk, gaz wystrzału; audyt efektów 2026-12-03), warstwy efektów broni, rakiet, wybuchów,
  reaktora i mostka (`tiltLayerShift`, `fxTiltK`, kwady płaskie w głębi `fxTiltFlat`; trafienia, odłamki, łuki ran, start
  rakiet i obrona punktowa z wysokości modelu — `src/3d/modelHeight.js`; etap 2 audytu, reguła `webgpu-tsl` „KAMERA
  POCHYLONA a efekty”), źródła zniekształceń (`DistortionField.commit(…, roll, tilt)` — środek v·cos − z·sin, opcjonalne
  `z` zgłoszenia; shader `distortionOffset` liczy kształt w px płaszczyzny: pion ÷ cos, przesunięcie × cos — nagłówek
  bloku 1 / cos − 1 i 1 − cos, z góry zera) i gorące powietrze „uber” (`_pushHeatHazeForCamera` z `worldZ`, uniform
  `uHeatTilt` = (cos, 1 / cos), kafle `heatHazeTileMask(…, tiltCos)` — ten sam kształt; dysze MAIN z osią dzwonu
  `nozzleZ`) — etap 3 audytu, soczewka bańki „Nurtu” na mgławicy (`_commitSky`: pion × cos), maska słońca (`uViewWorldSize.y / cos`), mgła wojny (`uFogTiltInv`, pudło kół; pamięć szumu
  wyłączona), kamera ringu „Halo” (`_syncCamera` bierze macierz rzutu `cameraPersp`), pudła kadru modułów z
  `rolledHalfExtents` (poza warpem „Nurt”), migawka workera (`HEAD.CAM_TILT` / `CAMNS_TILT` → `cam.tilt` / `camNs.tilt`),
  nakładka czujników (shadery liczą w px płaszczyzny: `czujnikiPlane` / `planePx` w `czujniki/kontaktyTSL.js` — piksel
  ekranu × 1 / cos w pionie wokół środka bufora; maski kadru na pikselu ekranu, przesunięcia DIST × cos), a po stronie
  gry `worldToScreenInto` (z `wz`), `screenToWorld` (punkt z = 0), `screenAngleFor`, pudło kadłubów i okno gazu.
  HUD NA PŁASZCZYŹNIE (kanwa 2D, 2026-12-02): koło świata o promieniu r to elipsa (r · zoom, r · zoom · cos), płaski
  kształt obrócony kątem świata — translate · scale(1, cos) · rotate(kąt − roll), ścieżka w przekształceniu, obrys po
  restore (`src/ui/planeShapes.js`: `planeYScale`, `planeCirclePath`, `planeArcPath`, `applyPlaneTransform`; przy tilt = 0
  dokładnie dawne `arc` / `rotate`). Tak rysują: okrąg zasięgu broni, fala skanu X (`circle()` → `ys`), orbita i strefy
  dojścia rozkazów (`planeYs`), sylwetki i duchy rozkazów RTS (`drawCicShipSilhouette` z `roll` / `ys`), ramka
  zaznaczenia i `radarRangeView.hullHalf` (`getCicEntityScreenHalfExtents(…, roll, ys)`), zwiad (koła, klin dalekiego
  skanu), duchy torped, znacznik stacji gracza, dron zwiadu (dawny pierścień CanvasVFX — od 2026-12-03 fala 3D, rekord `GLINT`). Kula (planeta, rdzeń skały, głaz)
  zostaje kołem. Kompas łuków w celowniku: pierścień to koło ekranu, ale namiar ekranu idzie w namiar płaszczyzny
  (`drawArcCompass(…, ys)`). Wydobycie: znaczniki rzutowane z wysokością z − kotwica ciała (`bodyViewZ`), kursor →
  promień widoku w każde ciało z jego kotwicą (`miningPickWorld`). Bez zmian zostały (decyzje usera — `docs/PLAN-czyszczenie-po-2d.md` § E): pierścienie
  i stabilizator wokół okrętu, ramki celów, bąble chmar myśliwców, CIC, `?radarZasiegi` (edytor infrastruktury — usunięty).
  Podzielony ekran i kamery 3D — bez pochylenia (`cameraFrameTilt` w `index.html`).
  JEDNA KAMERA DLA ŚWIATA GRY (od 2026-12-02 razem z pochyleniem; skala planet bez paralaksy do oceny usera): przy pochyleniu (`Core3D.tiltPasses`,
  z adresu strony RAZ przy init — `tiltPassesFromSearch(RenderWorld.pageSearch)`, worker tak samo) passy FG (mostki,
  światła pozycyjne, stacje), planet i poświat (pre-pass halo) idą kamerą ortho (`isOrthoLayer` — też rozgrzewka);
  perspektywa zostaje tłu i warpowi. RING „HALO” PRZY POCHYLENIU (2026-12-03, zgłoszenia usera „Ziemia zasłania ring”,
  „planeta z ringiem rozjeżdża się po drugiej stronie”, „pozostałości kamery GTA style”): pass `ringTilt` (warstwa
  `RING_TILT_RENDER_LAYER` 12, KAMERA ORTHO jak świat gry, bez czyszczenia koloru, z czyszczeniem głębi) zaraz PO passie
  planety z ringiem; ring idzie na niego przy `tilt > 0` i `tiltPasses` (`haloRingGame.js`: `tiltLayers`, soczewka warpa
  ma pierwszeństwo) i zgłasza go co klatkę (`markRingTiltLayerActive`, bez zgłoszenia pass nic nie kosztuje). OKO PASSA
  ORTHO: ring liczy położenia względem oka SWOJEJ kamery perspektywy (RTE: `uCamLocal` / `uRefRel`, wysokość z FOV
  i zoomu — od niej zależą LOD, wycięcia i zanik dachu), a passy ortho mają oko na `ORTHO_CAM_Z`; `haloProjectRel`
  (`haloRingTSL.js`) dokłada różnicę wysokości oczu `uOrthoEyeDz` (blok uniformów ringu, ustawia `HaloRingGame` co
  klatkę) tylko w kamerze ortho (P[3][3] = 1). Bez niej ścięcie pochylenia przesuwało bryły ringu w passie ortho
  o (`ORTHO_CAM_Z` − h) · sin — górna ściana i dach w FG lądowały poza kadrem (od 2026-12-02 do poprawki). Bryła
  widzenia ringu przy pochyleniu: kamera ortho z okiem kamery ringu (`HaloRingGame.cameraTilt`, ścięcie
  `tiltProjection` eksportowane z Core3D, zasięg `HALO_GAME.tiltOrthoReach`), kąt piksela z perspektywy (`pixelAngle`
  w `ring.update` — ring Halo i archetypy). W perspektywie wstęga (6 tys. j. w z) odchylała się od gracza o z / (h − z)
  odległości od środka kadru (przy zoomie 0,035 i 5120 px do ~3,4 tys. j. przy brzegu) i jechała względem planety
  i statków z ruchem gracza. TARCZA PLANETY Z RINGIEM przy pochyleniu = R · cos tilt (`ringPlanetTiltFit`,
  `planet3d.assets.js`; reguła `planety`): pełna kula (koło R) wystawała ponad dalszą połowę ringu (elipsa 1,1 R · cos)
  i statki tuż za nią leżały na jej czaszy. Strażniki w `tests/kameraPochylona.test.mjs` (rzut z poprawką oka = rzut
  `cameraOrtho`, z pochyleniem i obrotem kadru). Ciała niebieskie bez paralaksy, sylwetka w miejscu z rozgrywki
  (`planet3d.assets.js`: `tiltBodiesOn`, `tiltBodyPlace` — środek na wysokości zc przesunięty o −zc·tg ku „górze
  kadru”): planety tła, księżyce i małe ciała w płaszczyźnie gry (z = 0, promień jak w rozgrywce — r · 4,5), słońce na
  wysokości z `tiltBodyCenterZ` (widoczna półkula w głębi kamery ortho), korona i poświata limbu planet z ringiem
  twarzą do kamery (`tiltFaceQuat`); passy ciał czyszczą głębię przed passem gry, więc kula nie zasłania okrętów.
  Skały pasma gry przesunięte o −z · (`tiltKx`, `tiltKy`) z widoku pasa (`rockLayers.js` — `_compact`, księżyce skał,
  `RockSet`); końce piorunów burzy pasa — to samo przesunięcie (`storm.js`, `_collectOne`, `forceStrike`). WYDOBYCIE
  (`src/render/miningTilt.js`, 2026-12-02): obraz przesunięty tak samo, z KOTWICĄ zamiast własnego z — ciało o
  −`viewZ` · (tkx, tky) (`viewZ` = z skały pola w chwili przejęcia, `AsteroidMining.activate`; odłamy dziedziczą po
  rodzicu; przechodzi do workera w `miningSync.js`) — skała nie skacze przy przejęciu i stoi w miejscu kolizji, odłamy
  nie rozjeżdżają się przy cięciu; okruchy, drony, lasery, piła, wiązka, iskry, wybuchy i światła platformy — kotwica
  najbliższego ciała (`MiningTiltField.anchorAt`: pełna w obrysie z zapasem, gaśnie liniowo, statek i dok dronów bez
  przesunięcia); górnicy NPC (E24) — z skały pola, na której pracują. Punkt z kotwicą A leży na ekranie jak (x, y, z − A)
  bez przesunięcia — tak rzutuje HUD (strażnik `tests/wydobyciePochylenie.test.mjs`). Tylko obraz: fizyka, kolizje i
  celowanie platformy liczą prawdziwe położenia. ŚWIATŁO W PYLE PASA (`volumetrics.js`, `beltMedium.js`, 2026-12-02):
  kolumna froxeli biegnie wzdłuż PROMIENIA WIDOKU — punkt kolumny o podstawie B (z = 0) na wysokości z to B − z · tiltK
  (`beltMedium.U.tiltK` = (tkx, tky) pasa; odczyt: podstawa P.xy + P.z · tiltK, `sampleAlong(P, zRead)` — skały,
  minerały i skały wydobycia do stropu warstwy skał po tym samym promieniu), faza HG względem kierunku do kamery
  (`toCam`), dno ośrodka (FLOOR_Z = −29 000) pod punktem promienia środka kadru — przy pionowej kolumnie snopy
  reflektorów prawie znikały, a duża skała w snopie zostawiała jasną plamę obok siebie, dno leżało ~24 tys. j. poza
  kadrem. Bez pochylenia tiltK = 0 — obraz jak z góry. Okna i lampy mostków na prawdziwej wysokości (`bridge3D.js`
  `ctx.tiltZ`). NIE znają (stan prototypu, przegląd 2026-12-01): planetoida bazy piratów, soczewka warpa przy ciałach
  (`lensOn`), skóry kadłubów / proxy ruchu / wraki to płaskie czworokąty ze sprite'a, płaskie efekty
  spoza `billboard3D` (dysze SIDE, drobiny warpa; struga MAIN zna pochylenie od
  2026-12-03 — oś dzwonu modelu, kwad do kamery, głębia w warstwie kadłuba: reguła `silniki`), soczewka świata i warp
  „Nurt” (poza soczewką bańki na mgławicy), gwiazdy (paralaksa ekranowa; pył kosmiczny i pył gazu znają pochylenie od
  etapu 3 audytu efektów — reguły `pyl-kosmiczny`, `gaz-przestrzeni`), tarcze ciał w masce (`_resolveShaftDiscs`), `Core3D.viewZoom`
  (jedna liczba), resztki kanwy 2D (rakieta Osa, liny holownicze — `docs/PLAN-czyszczenie-po-2d.md`; myśliwce i bomby
  lotnicze są bryłami 3D w Core3D — `src/3d/fighters/`, reguła `mysliwce`, „OBRAZ 3D”; dawny sprite kanwy tylko za
  `?mysliwce2d=1`).
  Warstwa efektów pod pochyleniem — audyt z miejscami i kolejnością poprawek: `docs/AUDYT-efekty-kamera-pochylona-2026-12-03.md`
  (marsz gazu wybuchów i plazmy warpa z pionowym promieniem, wysokość lufy tylko przy `view3D`, lampki gotowości wież,
  dwie płaszczyzny gazu przestrzeni, „z warstwy” efektów jako przesunięcie w kadrze, osie dysz MAIN / SIDE).
  Strażnik: `tests/kameraPochylona.test.mjs` (piksel three = piksel HUD-u, bez pochylenia macierze bit w bit).

- Efekty GPU (`src/3d/fx/`, opis `docs/webgpu/FX-INFRA.md`): `Core3D.fx` (`fxFrame.js`) raz na klatkę rAF na starcie
  `render()`, przed passami (drugi `renderSingle` podzielonego ekranu nic nie robi): kroki
  `Core3D.addFxStep({ name, spawn?(ctx), lights?(ctx), update?(ctx), warm?(ctx) })` → początek pul przy kamerze i zegary
  (`ctx.origin` = `FxPoolOrigin`; **pula GPU MUSI się w nim zarejestrować** z kernelem `createShiftKernel`, inaczej początek
  przestawia się pod jej danymi) → siatka świateł → update. Zegar efektów `ctx.time` / `Core3D.fx.time` biegnie z klatką
  rAF (krok ≤ 0,1 s, także w pauzie) — czas klatki z `Core3D.frameNowMs()` (worker: `fxNowMs` = `HEAD.WALL`, znacznik rAF
  klatki strony; off / inline: `RenderWorld.frameNowMs` = `window.__frameNowMs` pętli gry; poza pętlą `performance.now()`).
  Moduł renderu animujący coś czasem klatki (bank `Fx3D` w `WeaponFx.sync`, odłamki `HullDebris3D`, światła pozycyjne i
  czas materiałów kadłubów) bierze ten zegar, nie `performance.now()` w chwili rysowania: ten szedł po fizyce strony, więc
  przy 240 Hz klatka z krokiem 60 Hz „trwała” dla efektów o czas kroku dłużej — efekty szarpały co 4. klatkę względem
  kadłubów (2026-10-28, `docs/AUDYT-wydajnosc-baza-gpu-2026-10-28.md` § 6, strażnik `tests/zegarKlatkiEfektow.test.mjs`). `warm` idzie przez rejestr rozgrzewki (puste dispatche kerneli + `prewarmPass`).
  KLATKA RAZ NA STRONĘ W WORKERZE (2026-10-29): `FxFrame.frame(…, key)` z kluczem `Core3D.fxFrameKey` (worker: numer
  strony gry, `renderPage`) idzie raz na klucz; bez klucza (off / inline) — raz na `renderer.info.frame`. W workerze
  `info.frame` liczy TAKTY rAF pętli three, a worker rysuje z wiadomości strony: drugi render w tym samym takcie (11–16%
  renderów przy 240 Hz) był bez klatki efektów — gaz, pas i efekty stały, a krokom z dt strony przepadał czas. Drugi
  `renderSingle` tej samej strony (podzielony ekran) dalej nic nie robi. A/B: `st.fxPerPage = false` w workerze
  (`RenderWorkerHost.dev`); test `tests/fxCore3D.test.mjs`.
  MACIERZE PRZED KROKAMI: `render()` liczy macierze sceny RAZ (`_syncSceneMatrices` — `scene.matrixWorldAutoUpdate =
  false`), PRZED klatką efektów — krok, który przestawia siatkę albo grupę (pozycja, skala, początek pul), woła na niej
  `updateMatrixWorld()` sam, inaczej ta klatka rysuje ją z macierzą poprzedniej (robią to pas, mgła, olbrzymy, bronie,
  opływ hipercruise'u, przelot NEA i gaz przestrzeni — reguła `gaz-przestrzeni`, „MACIERZE W KROKU”). Moduł, który
  stawia siatki przed `Core3D.render` (np. pula roju przeładunkowego w `portCargo3D.update`), tego nie potrzebuje.
  Strażnik: `tests/sceneMatrixSync.test.mjs` (nowy krok przestawiający siatki — dopisz go tam).
  **Siatka świateł** (`Core3D.fx.grid`; materiał z `gridLightsGate` — węzeł float — liczy pętlę świateł tylko przy wartości > 0,5, bramka w biegu bez przebudowy: modele okrętów, `shipLight3D.tsl.js`; światło z siatki ma w haku modelu światła `input.lightNode.isGridLightsNode` — maska słońca go nie gasi, reguła `modele-3d`, „CIEŃ PLANETY”; krok z `order` > 0 idzie po krokach bez niego — `addStep` sortuje stabilnie, np. światła modeli okrętów po pasie; `shipLightsAdded(grid, encja)` — czy `addShipLights` szło już dla encji w tej klatce siatki): `renderer.lighting = GridLighting` w trybie „optIn”, ustawiony PRZED
  `renderer.init()` (three r183 łapie `lighting` w init — podmiana później nic nie zmienia); czytają ją tylko materiały z
  `gridLights = true` (`enableGridLights(mat, owner)`) — reszta ma WGSL i obraz bez zmian. Kilka punktów NAD SOBĄ (ta
  sama komórka siatki — xy bez zmian) → `grid.loopHeights(P, dzs, cb)`: jedna pętla po liście świateł komórki zamiast
  osobnej na punkt (wzór: snopy pyłu hal, `gasFieldLayer.js`; reguła `pyl-hal-k7`). Światła efektów:
  `Core3D.fx.lights.flash(...)` / `.point(...)` (świat gry, nośnik z `ActiveCarrier`), własne światła kroku przez
  `ctx.grid.addWorld(...)`. Światło przypięte do okrętu (`addShipLights`, pas) stoi w pozie, w której rysuje się kadłub —
  gracz: `opts.pose` = poza renderu (`RenderWorld.playerPose`), nie poza encji (koniec kroku fizyki: przy 240 Hz obrazu
  piła (1 − α) · v / 60 wobec kadłuba w smugach, ośrodku, gazie i na kadłubach); osie reflektorów bez zaokrąglenia
  (`SHIP_LIGHT_DIR_TUNE`, `shipLightRuntime.js`) — reguła `pas-asteroid`, POZA ŚWIATEŁ. **Zniekształcenia** (gałąź „uber” tylko przy źródłach): fala / implozja / gorące powietrze /
  soczewka bańki warpa (pierścień na elipsie, w środku 0 — kadłub ostry; 2026-10-19) —
  `Core3D.fxDistortion().shock / implode / heat / bubble(...)` (świat gry, co klatkę przed renderem; dysze i tarcze zostają przy
  `pushHeatHazeWorld`); warstwa DIST — siatki na `FX_DISTORT_LAYER` (10) piszą przesunięcie w px (osie sceny, RG) do
  `Core3D.distortionTarget` (RGBA16F: B / A — heksy-ekrany maskowania, B < 0 — refrakcja kadłuba bez aberracji;
  inne źródła piszą B = A = 0), właściciel co klatkę `Core3D.setDistortLayerActive(bool)` — Z KROKU `Core3D.fx`
  (flagę kasuje start klatki efektów, który biegnie wewnątrz `Core3D.render`; zgłoszenie z modułu wołanego w `render()`
  gry przepada). Piszą: maskowanie, tarcze, pula broni, opływ hipercruise'u (`src/3d/warp/hyperFlow.js`), fala bomb. Czas passa
  DIST idzie do kubełka `ortho`. Pomiar: `Core3D.fxStats` (PerfHUD
  „Efekty GPU”), kontrola na GPU: `scripts/webgpu/efekty-kontrola.mjs`. Bank `Fx3D` (`fxParticles3D.js`): cztery grafy
  (BB, PLUME, CROSS, WASH) wspólne dla systemów, tekstura per obiekt (`FxMapNode`).

- PASS KILWATERA (`kilwater`, 2026-12-08 — warp „kilwater” skoku gracza, reguła `warp-efekty`): między passem warpa
  a passem gry, kamera ortho, tylko po zgłoszeniu z kroku `Core3D.fx` (`setKilwaterLayerActive` — flagę kasuje start
  klatki efektów, jak DIST; kamery 3D — bez passa). `_runKilwaterPass`: (1) warstwa `KILWATER_UNDER_LAYER` (13 — dolne
  strugi) z WYMUSZONYM rozwiązaniem MSAA (`_resolveSkipTarget = null`) — `composerTarget.texture` ma wtedy tło pod taflą;
  (2) `copyTextureToTexture` do `Core3D.kilwaterBackdrop` (RGBA16F bez MSAA i głębi, rozmiar celu sceny — resize jak DIST;
  zgłoszenie kopii odkłada zbieracz w kolejności po passach); (3) warstwa `KILWATER_PLANE_LAYER` (14 — tafla) próbkuje
  kopię, rozwiązanie jak każdego passa. Bez czyszczenia i głębi. Koszt tylko w klatkach skoku: jedno rozwiązanie MSAA
  i jedna kopia celu. Refrakcja przez kopię, nie DIST: tafla przesuwa próbkę do 6,5% kadru z rozszczepieniem ×0,84 / ×1 /
  ×1,18 (DIST ma sufit aberracji 2,5 px i próbkuje gotową scenę z kadłubami — kadłub ciągnąłby się w tło, światło grzbietów
  by się przesuwało). Nowa rzecz, która ma łamać tło pod płaszczyzną gry bez okrętów — ten pass (warstwy 13 / 14), nie
  własna kopia celu w środku passa (demo: `viewportTexture` + `msaaResolveOnce = false`). Licznik `Core3D.kilwaterStats`.

- WARSTWA NAKŁADKI (`FX_OVERLAY_LAYER` = 11, `src/3d/fx/fxFrame.js`; 2026-11-11, czujniki): siatki na niej rysuje `_renderOverlayLayer` (kamera ortho, po DIST) do `Core3D.overlayTarget` (RGBA16F bez głębi i MSAA, czyszczony do (0, 0, 0, 0) w passie warstwy), a „uber” kładzie go PO mgle wojny i rulonie, przed wizjerem maskowania i ACES: scena × (1 − alfa) + rgb (premultiplied), bez bloomu (`uOverlayLayerOn`). Właściciel zgłasza zawartość co klatkę Z KROKU `Core3D.fx` — `Core3D.setOverlayLayerActive(true)` (jak DIST; flagę kasuje start klatki efektów); bez zgłoszenia pass się pomija. Tylko widok gracza: kamery 3D, podzielony ekran i tło menu — bez nakładki. Rozgrzewka: wpis z `layer: FX_OVERLAY_LAYER` (`warmupTarget` / `prewarmPass` dają własny cel). Na tę warstwę idzie to, co ma leżeć NAD mgłą wojny (HUD w 3D: kontakty czujników, czujka, granice wykrycia — reguła `kontakt-czujnikow`).

- Pipeline jest HDR-first: emitery (pociski, beamy, dysze) mnożą kolory >1.0, próg bloomu ~0.9 odcina zwykłe powierzchnie. Nowe efekty, które mają świecić, muszą wypychać luminancję >1.

- Nie duplikuj postprocessingu w innych modułach. Nowe efekty GPU: compute przez `Core3D.addFxStep` (raz na klatkę, przed passami), światła przez siatkę (`Core3D.fx.lights` / `ctx.grid`), refrakcja przez `Core3D.fxDistortion()` albo warstwę DIST (`FX_DISTORT_LAYER`) — nie własne `renderer.compute` w pętli gry, własne cele ani passy (`docs/webgpu/FX-INFRA.md` §10).

- Passy planet (warstwa 3), halo (5), ring-planet (6) i tarcz (7) są pomijane, gdy nikt nie zgłosi na nich widocznej zawartości (`Core3D.layerActivity`). Dodając obiekt na te warstwy, zgłaszaj go co klatkę (`Core3D.markPlanetLayersActive` / `Core3D.setShieldLayerActive`) — inaczej zniknie.

- Mapa cienia słońca: w WebGPU odświeżanie jest per światło (`renderer.shadowMap` ma tylko `enabled` / `type`). Słońce gry zgłasza się `Core3D.setSunShadowLight(light)` — dostaje własny węzeł cienia `PassShadowNode` (`autoUpdate = false`), a Core3D odświeża mapę PRZED passem, który ją czyta, z rzucającymi z warstw tego passa (ortho: warstwa 0; FG: warstwa 2 i trzymacze rozgrzewki cienia na warstwie 31), jak `WebGLShadowMap` w bazie — planety i ring-planety czytają ostatnią mapę (pułapka 23). Bez rzucających w kadrze cienia i bez innych odbiorców mapa i łapacz są pomijane (`_passSunShadow`). Nowe światło z cieniem zgłaszaj tak samo — bez tego ShadowNode three odświeża mapę raz na klatkę rAF ze wszystkimi warstwami kamery cienia. ODCZYT CIENIA WZGLĘDEM KAMERY (nowa gra: `jedenSwiat` → `PassShadowNode` z `precyzyjny`): pozycja odbiorcy z `positionView`, macierz cienia × przesunięcie do oka złożona w double — dawny `macierz × positionWorld` we float32 przy skali ×10 dawał pełzające łaty samocienia; nie lecz pełzania samym `bias`. A/B: uniform `precyzja`, scena `cienOkretu`; liczby — `docs/nowa-gra/CIEN-duze-liczby-2026-12-14.md`.

- Cienie słońca (shadow shafts) to MASKA widoczności, nie filtr obrazu: `Core3D._renderSunShadowMask` liczy ją raz na klatkę (pass TSL — `createShadowShaftsPass`, jeden quad) przed pre-passem halo (`sunShadowTarget`, `src/3d/sunShadowMask.js`; R = cień powierzchni, G = smuga tła z ringami, B = mrok pola). Nowy materiał (TSL) oświetlany słońcem w płaszczyźnie gry importuje z `sunShadowMask.js` funkcje i mnoży przez `sunVisibility()` człon słońca, a otoczenie przez `sunFill(vis)` (w pełnym cieniu `SUN_SHADOW_FILL` = 0,4); światła, żar i glow zostają; bez modelu światła — `sunShadeUnlit(color)`; tło — `sunShaftBackdrop(color)`; wbudowane materiały three — `applySunShadowToBuiltinMaterial` (hak w polach materiału: `setupLightingModel` gasi `direct()` modelu klasy — świateł SCENY; światła siatki efektów zostają, to nie słońce — `outputNode` kładzie smugę — NodeLibrary kopiuje pola na materiał węzłowy). Funkcje czytają maskę po `screenUV` (tylko w węzłach fragmentów) na wspólnych węzłach `sunShadowUniforms` (`.value` jak dawniej; uniformy w grupie renderu). `SUN_SHADOW_GLSL` (`sunShadowMaskGLSL.js`) to napis tylko dla modułów GLSL poza grą (Z4/Z5/Z7) — gra go nie używa. Parzystość maski z bazą WebGL w grze: `scripts/webgpu/maska-slonca.mjs --root <worktree tagu>`. Emitery (broń, dysze, błyski, światła pozycyjne, tarcze) i ring „Halo” (własny model słońca) maski NIE czytają. Nie przywracaj quada mnożącego gotowy obraz — gasił broń z warstwy 0 pod progiem bloomu i kładł drugi cień na ring. Tarcze ciał (2026-10-08, zgłoszenie „cienie planet się rozjeżdżają”): `Core3D.pushShaftDiscWorld(x, y, r, siła, depth, axisX, axisY)` — `depth` = z ciała w scenie (planety i księżyce tła: −50 000), `_resolveShaftDiscs` rzutuje tarczę z perspektywy passa planet tam, gdzie ciało WIDAĆ w płaszczyźnie gry, oś smugi (`uDiscAxis`) z prawdziwego środka ciała; w soczewce warpa tarczę zgłasza `_lensPlace` ciała (za ciałem w kadrze skoku, siła 1 − β). Kadr maski = rozmiar celu sceny / zoom (jak kamera ortho passów — przy devicePixelRatio > 1 px CSS dawały inną skalę niż obraz 3D). Ring „Halo” rzuca smugę (i pas na tarczy planety — `hasShaftRingOccluder`) dopiero od podpięcia brył (`e.shadowReady`); siła cienia ringu (`setShaftRingOccluder(…, strength)`, domyślnie 1; `uRings` = 2 vec4 na ring: okrąg i siła) — w soczewce warpa udział prawdziwego widoku (ring jedzie z obrazem planety, reguła `ring-halo`). Pole przesłaniające pasa ma siłę tak samo: `setSunOcclusionField(tekstura, x0, y0, w, h, siła)` (domyślnie 1; `uFieldOccOn` = siła, T → 1 − (1 − T) · siła, siła 0 = bez pola; lustro CPU `sunVisibilityAtWorld` to samo) — pas podaje zanik pola przy skoku gracza (reguła `pas-asteroid`). Lustro CPU `discSunVisibilityCpu(…, axes)` czyta tarcze z kadru ostatniej maski. PUDŁA (2026-10-17): kadłub i tarcza ze smugą mają pudło cienia w świecie liczone na CPU (`hullShadowAabb`, `shaftDiscAabb`), pętle maski pomijają piksel poza pudłem (przy 5120 × 1440 maska 1,03 → 0,37 ms); zmiana zasięgu cienia w shaderze (długość smugi, miękkość, zasięg kadłuba) = zmiana pudła (testy `hullShadowSdf`, `shaftDiscAabb`); A/B `Core3D.shadowHullAabb` / `shadowDiscAabb = false`.

- CIEŃ CIAŁ 3D (nowa gra): `aktualizujCienCial` w `render()` po `syncCamera` — reguła `gra-3d`, „CIEŃ CIAŁ”.

- Cień kadłubów w passie shadow shafts = pole odległości sylwetki (`src/3d/hullShadowSdf.js`: warstwa tablicy tekstur na kształt, pieczenie z budżetem w `updateHexShips3D` — najwyżej 2 pieczenia i 2,5 ms ich czasu na klatkę, pierwsze zawsze; zegar budżetu `HullShadowSdf.clock` (testy podmieniają go na deterministyczny, nie mierzą czasu ściany), wgranie jednej warstwy przez `Core3D.uploadTextureLayer`). Okluder statku zgłaszaj przez `Core3D.pushShaftHullSdf` z danymi z `packHullShaftOccluder` (to samo przekształcenie co mesh kadłuba). `hullSdfShadow` zwraca DWA kanały (2026-10-07): powierzchnia (R) pomija piksele na własnym kadłubie (bez samocienia), tło (G) nie — sylwetka SDF (koła na komórkach) jest szersza od skóry przy wyrwach (poszarpany brzeg `hullTearFray`), więc z pominięciem w tle tło przy brzegu każdej dziury wychodziło oświetlone, a głębiej w cieniu (jasna obwódka = „przezroczysty” kadłub). Zmieniając `hullSdfShadow` (TSL), zmień też lustro `traceHullShadowCpu` — na nim stoją testy; maskę w grze porównuje z bazą WebGL `scripts/webgpu/maska-slonca.mjs`.

- Cele pomocnicze, do których rysują materiały SCENY (pre-pass halo, zniekształcenia), mają format / typ / MSAA / głębię `composerTarget`: three buduje materiały (NodeBuilder) i pipeline'y per KONTEKST renderu, a kontekst to stan załączników celu — inny format = budowa wszystkiego w kadrze na zimno przy pierwszym użyciu. Tablice warstw (`DataArrayTexture`): three r183 w WebGPU ignoruje `layerUpdates` i na `needsUpdate` wgrywa całą tablicę — jedna warstwa przez `Core3D.uploadTextureLayer`; zakresy tekstur backend też ignoruje (każda zmiana = pełne `writeTexture`), zakresy buforów honoruje — dane zmieniane częściowo trzymaj w buforze storage (wzór: obrażenia mostków).

## Snopy światła 3D (`src/3d/snopy/snopy3D.js`)

- Decyzja użytkownika 2026-12-09 („snopów nie widzę — widzę dopiero, jak oddalę kamerę”, potem „od razu w grze”): snop reflektora jest BRYŁĄ 3D, nie tylko rozproszeniem w ośrodku. Każde światło siatki `Core3D.fx.grid` będące stożkiem nie szerszym niż `SNOPY_TUNE.maxHalfDeg` (62° pół kąta), z zasięgiem ≥ `minRange` i mocą ≥ `minPower`, dostaje stożek w passie gry (warstwa 0, `renderOrder` 30, addytywnie (One, One), test głębi bez zapisu — kadłub przed snopem go zasłania). Źródła są te same, które oświetlają kadłuby: reflektor dziobowy (;), reflektory dalekie i otoczenia okrętów (modele — tylko w głębokim cieniu, bo tylko tam `shipModelLights3D` wkłada je do siatki), koguty alarmu, reflektory hal K-7. Nowe światło stożkowe w siatce dostaje snop samo; reflektor bez snopu — stożek szerszy niż limit.
- Obraz: stożek opisany na stożku reflektora (oś, pół kąta, zasięg z bufora siatki — shader czyta `grid.lightNode` wprost, bufor snopów niesie tylko indeks światła i wagę; jeden rysunek, `SNOPY_MAX` 48 najmocniejszych). Fragment: kierunek promienia z macierzy rzutu (ścięcie kamery pochylonej i perspektywa kamer 3D — wzór `GasVolume._rayView`), przedział promienia w stożku i w kuli zasięgu (lustro CPU `beamSpanCpu`), całka po cięciwie kwadraturą Gaussa–Legendre'a (`SNOPY_GAUSS` 5 węzłów, rozwinięta w grafie — bez pętli; wobec całki z 2000 próbek średnio 0,09%, najgorszy promień 4,5%): profil w poprzek t^`profile` (t ≈ 1 − (kąt / pół kąta)², miękki brzeg), zanik 1 / (x + `near`) / (1 + `fade` · x) — snop zaczyna się przy samej lampie, faza Schlicka (≈ HG `phaseG`), faktura pyłu RAZ NA PIKSEL (środek cięciwy): szum wartości 2D zawijany co `SNOPY_NOISE_PERIOD` komórek, faza początku siatki + dryf w double na CPU (`U.noiseOff`) — faktura stoi w świecie przy przeskokach początku. Kolano jasności `knee` — nakładające się snopy nie bieleją do bloomu. KOSZT (5120 × 1440, RTX, 2026-12-09): jeden snop w kosmosie +0,05–0,06 ms GPU, hala K-7 z ~16 snopami (reflektory hali, okrętu, dziobowy) +0,32 ms przy zoomie 0,45, +0,57 ms przy 1. Marsz 14 równych próbek z szumem na próbkę kosztował w hali +1,9 / +3,3 ms — nie wracać; nowa praca per próbkę mnoży się przez węzły × snopy × nakładanie.
- PAS: w pyle pasa snop liczy ośrodek (`volumetrics.js`, z cieniami skał), więc reflektor stojący w pyle nie dostaje snopu 3D — waga 1 − smoothstep(`dustFrom`, `dustTo`, gęstość ośrodka przy lampie), gęstość z lustra CPU `getBeltMedium().dustAt(x, y)` (ustawia `VolumeLight`: `dustAtLocal` = `_column` bez szumu, 0 przy wyłączonym ośrodku). Mgiełka hali K-7 i gaz zostają — snop 3D dokłada się do nich.
- Wpięcie: `ensureSnopy3D()` w `prewarmHexShips3D` (strona w trybie off i worker renderu) — krok `Core3D.fx` „snopy 3D” (`update`, po budowie siatki) i wpis rozgrzewki (`WARIANT_INSTANCJI`); siatka w początku siatki świateł (`mesh.position` + `updateMatrixWorld()` w kroku). Strojenie na żywo (tryb off): `(await import('/src/3d/snopy/snopy3D.js')).SNOPY_TUNE` (`enabled` — A/B), liczniki `Snopy3D.stats`. Testy `tests/snopy3D.test.mjs`.

## Wydajność (CPU three r183, wysyłki, łaty Core3D, narzędzia)

- Bez nowych alokacji per-frame tam, gdzie da się użyć pooli/buforów.
- Profiluj przez `PerfHUD` (`performance.now()`), szczególnie: physics/draw/3D update.
- Pętle „każdy kadłub × każde światło/emiter” w `updateHexShips3D` (payload świateł, `buildCombinedShipLightShaderPayload`): dane celu (pozycja, promień) raz na kadłub, w pętli po światłach sama arytmetyka. Liczone per para kosztowały w bitwie ~125 okrętów większość „U hex” (4,5 ms). Własne lampy kadłuba są w cache per encja — obiekty lamp z payloadu tylko do odczytu. Światła INNYCH okrętów payload bierze z indeksu przestrzennego klatki (`buildExternalLightIndex` po zebraniu emiterów i grup lamp, 2026-10-07; wynik i podpis jak pełny przegląd list — `tests/shipLightIndex.test.mjs`): światło dopisane do tych list PO budowie indeksu go unieważnia (pełny przegląd) — dopisuj przed `buildExternalLightIndex`. Budowniczowie (`buildRoadLightWorldEmitters`, `buildNavLightClusters`, `buildPositionLightWorldSprites`) biorą rekordy z puli przypiętej do tablicy `out` (`recordPool`), pakiety świateł zewnętrznych payloadu z pierścienia (`PACK_RING`), a pomocnicze pozycje / skale / kierunki piszą do scratchy (`out` jako ostatni argument; bez — nowy obiekt jak w API) — konsument czyta rekord w TEJ klatce, dwa kolejne payloady nie dzielą obiektów; id światła zewnętrznego i jego hasz z pamięci na rekordzie źródła (`externalIdOf`). (2026-11-02: w średniej klatki bez mierzalnego zysku — alokacje były tanie, zostaje dla GC.)
- **Koszt CPU three r183 na WebGPU** (zadanie 23, `docs/webgpu/WYDAJNOSC.md`): ~15–25 µs na rysunek (`Bindings._update` przegląda KAŻDE wiązanie grupy „object” — tekstury, samplery, bufory storage, uniformy; węzły OBJECT; wersje atrybutów) i ~40 µs na `renderer.render()` (lista, kontekst, klucze, pass, zgłoszenie) — 3–5 × WebGL. Dużo obiektów jednego rodzaju: dane per obiekt w buforze storage ze slotem (`HullObjectStore`, `HullLightStore`) i PARTIE — jeden rysunek na wspólny zestaw tekstur (`hullSkinBatch.js`; kolejność w partii = kolejność dodania). Pomiar 2026-11-02 (klatka workera, bitwa V1 — `docs/AUDYT-klatka-workera-2026-11-02.md` § 7.5): pod `_renderObjectDirect` ~14 µs na rysunek, z tego ~3,5 µs to `writeBuffer` danych rysunku (zależy od ilości danych, nie od liczby rysunków), STAŁY narzut ~10,5 µs (wiązania bez wysyłek ~3,5, `backend.draw` ~1,8, węzły OBJECT ~1,3, `RenderObjects.get` ~0,9, reszta po 0,5–0,8) — tyle zdejmuje scalenie rysunków. Scalanie rysunków tego samego materiału o RÓŻNEJ geometrii: rodzaje po kolei w jednym buforze instancji z rodzajem w atrybucie, atrybuty rodzajów obok siebie (wzór: plazma reaktorów, `reactor3D.js`); kawałki jednej siatki rysowane dawniej osobno — jedna siatka w kolejności dawnych rysunków, macierz kawałka z nośnika liczona przy rysunku jak `highpModelViewMatrix` (wzór: mgła pasa, `fog.js`). NIE scalaj, gdy instancja musiałaby liczyć cudze wierzchołki (modele o różnej liczbie wierzchołków: konstrukcja reaktora, rodziny wież) ani tekstur o różnych rozmiarach w tablicę warstw / atlas, gdy obraz ma zostać bit w bit (mipmapy three r183 to próbka dwuliniowa — przy nieparzystym boku poziomy warstwy z dopełnieniem ≠ poziomy tekstury; anizotropia wyklucza ręczne próbkowanie). Seria przebiegów pełnoekranowych: kernele w JEDNYM `renderer.compute(lista)` (bloom — `tsl/bloomCompute.js`), nie osobne `QuadMesh.render`. Kernele klatki: lista zamiast wywołania na kernel (`gpuFx.update`; dispatch w passie to osobny zakres użycia — bariery jak między passami; wątków = `.count` węzła). Uniformy zmieniane między kernelami jednej listy muszą być per kernel.
- `DynamicDrawUsage` w WebGPU = pełna wysyłka atrybutu przy KAŻDYM renderze, który rysuje siatkę — zakresy przez `src/3d/zakresyWysylki.js` (`zbierzZakres` — jeden zbierany zakres, bezpieczny dla atrybutów bufora z przeplotem; `zbierzZakresy` — kilka), bez `DynamicDrawUsage`. WIELE ZAKRESÓW NA KLATKĘ (2026-11-02, klatka workera pod 240 Hz): three wysyła każdy zakres osobnym `writeBuffer` (~3 µs CPU na wywołanie + praca procesu GPU), a sloty lamp kadłubów (`HullLightStore.markDirty`, podpis zmienia się co klatkę w ruchu) i czworokąty skór w partiach dawały w bitwie 166 okrętów ~190 ze ~240 wywołań `writeBuffer` na klatkę — zakresy oddalone o mniej niż próg (8192 liczb ≈ 32 KB) scala raz na klatkę `scalZakresy(attr, maxGap)` (`HullLightStore.commit`, `HullSkinBatch.flushRanges` z `syncSkinBatches`): ~130 wywołań na klatkę; A/B `ZAKRESY_AB.scal = false` (`docs/AUDYT-klatka-workera-2026-11-02.md` § 7). Nowy bufor z wieloma zakresami na klatkę — to samo. Kopie CPU buforów storage liczonych tylko na GPU oddawaj po utworzeniu (`tsl/kopiaCpu.js`).
- Core3D łata three (zadanie 23): klucz węzła świateł z pamięci (`tsl/kluczSwiatel.js` — three liczył go przy każdym `render()`), jeden `writeBuffer` na bufor uniformów zamiast na zmieniony uniform (`_coalesceUniformUploads`), powtórna PEŁNA wysyłka tablicy uniformów (`uniformArray` — three wysyła ją przy każdym rysunku i dispatchu grupy obiektu, np. podkroki tarcz) z tą samą treścią co ostatnio wysłana pominięta (`uploadFullUnlessSame`, kopia porównawcza; bufor uniformów pisze tylko writeBuffer — 2026-10-07), mapa cienia słońca i łapacz pomijane, gdy na warstwach passa nie ma rzucającego w kadrze kamery cienia (`_passSunShadow`, `passShadowScan` — warunek jak `_projectObject`; sam odbiorca cienia — partie wież, trzymacze z `receiveShadow` — dostaje raz PUSTĄ mapę, od 2026-10-17; A/B `Core3D.shadowReceiverSkip = false`), bufor z przeplotem (InterleavedBuffer) wysyłany raz na wersję, nie raz na atrybut (`_dedupeInterleavedUploads`, 2026-10-17 — partia wież: 4 atrybuty = 4 × te same rekordy; A/B `Core3D.interleavedDedupe = false`), znaczniki czasu GPU co `gpuTimerSampleEvery` klatek. Wysyłki kontroluje `scripts/webgpu/sprawdz-wysylki.mjs` (stan GPU = CPU).
- Narzędzia: `scripts/profil-bitwy.mjs` (duża bitwa, A/B z tagiem naprzemiennie), `scripts/profil-bitwy-flot.mjs` (bitwa flot o zadanym składzie na stronę, z supercapitalami: `--sklad f,d,b,s`, profile `--profile t:dł`, `--diag 1` — pary narrowphase, wywołania WebGPU, mapy V8; `--query physHz=60`; wyniki i ranking wąskich gardeł: `docs/AUDYT-wydajnosc-bitwa-2026-10-07.md`), `scripts/webgpu/koszt-klatki.mjs` (`--fazy` µs na rysunek wg materiału, `--spis`, `--zapisy` writeBuffer / writeTexture wg źródła, `--graf`, `--ab`), `scripts/webgpu/profil-analiza.mjs` (drzewo `.cpuprofile` na klatkę), klatka WORKERA renderu: `profil-bitwy-flot --workerProf 1 --wkZdarzenia` z sondą `scripts/webgpu/klatka-workera-sonda.js` / `-odczyt.js` (cała klatka, renderSingle, rysunki — kubełki 5 s) i diagnostyką składu `klatka-workera-diag.js` / `-odczyt.js` (rysunki po nazwie obiektu i materiału, `writeBuffer` po etykiecie bufora, listy compute po nazwach kerneli, LOD dysz i pudła, światła siatki, wypieki SDF, czworokąty skór, dzieci sceny, najwolniejsze klatki ze składem), rozbicie `klatka-workera-analiza.mjs` (okna, moduły, kategorie liścia, funkcje; `docs/AUDYT-klatka-workera-2026-11-02.md`), `scripts/webgpu/drzenie-gra.mjs` (drżenie efektów w grze), `scripts/webgpu/pamiec.mjs` (pamięć GPU w cyklach bitwy), `scripts/webgpu/przestoje-gra.mjs` (PRZESTOJE: każda klatka — odstęp rAF, CPU, GPU, fizyka, mostki, wypiek skór, longtask — w scenach finału misji 1, szyi habitatu i bitwy; `--ab <katalog oryginałów>` = A/B wersji kodu w tym samym drzewie przez `HULLFALL_AB_DIR` w `vite.config.js`; `--profil 1` — najdłuższe klatki rozbite na funkcje; wyniki 2026-10-15: `docs/AUDYT-przestoje-2026-10-15.md`). Profil CPU: przerwa w próbkowaniu (np. wywłaszczenie procesu przy obciążonej maszynie) przypisuje cały odstęp funkcji z ostatniej próbki — tak powstało „`Bridge3D.update` 102 ms w jednej klatce”; `przestoje-gra.mjs` wypisuje przerwy > 15 ms osobno.

## Pamięć: cel 7 GB na całą grę (`src/3d/pamiecKarty.js`)

Cel użytkownika (2026-12-25): gra bierze najwyżej 7 GB RAM, licząc wszystkie procesy przeglądarki. Pilnuje go `gra-zrzuty.mjs` (suma na końcu
scen, kod wyjścia 1 powyżej `PROG_RAM_MB`), a miejsca gry po kolei mierzy `scripts/webgpu/pamiec-procesow.mjs`. Liczby: `docs/nowa-gra/PAMIEC-karty-2026-12-25.md`.

- MODUŁY SHADERÓW żyją tylko na czas budowy pipeline'u (`lekkieModulyShaderow`): three trzymałby je do końca gry, a za każdym stoi w procesie
  karty rozebrany kod (ok. 60 bajtów na znak WGSL, razem 1,5 GB). Surowy moduł poza three (kernel z tekstu) trzymaj w zmiennej lokalnej budowy, nie w obiekcie.
- WYSYŁKA NA KARTĘ: Chrome daje każdej dużej wysyłce kawałek pamięci wspólnej, który zostaje na zawsze, i to w obu procesach. Porcje po 4 MB robią łaty
  (`wysylkaPorcjami`), więc pojedyncza wysyłka niczego nie potrzebuje. Seria setek MB w jednym zadaniu musi czekać na kartę: wzór `MapyPlanet._pilnuj`
  (najwyżej kilka pasów w drodze, `onSubmittedWorkDone`).
- CEL EKRANOWY używany rzadko → 1 × 1 do pierwszego rysunku: w `resize` obok `sunShadowTarget`, przed rysunkiem `_pelnyCel(cel)`. Poza Core3D
  wzór w `cienMiasta.js` (`resizeRenderTarget` w chwili rysunku, kompilacja na 1 × 1). Bok mapy w shaderze jako stała, nie z `textureSize`.
- `?pamiecKarty=0` wyłącza obie łaty (tylko pomiary A/B). Zmiana wersji three → `tests/pamiecKarty.test.mjs` pilnuje miejsc, które łaty zakładają.

## Zegar GPU na klatkę (`gpuFrameMs`, `gpuComputeMs`)

- three r183 wiąże znaczniki czasu z `renderer.info.frame` (takt rAF pętli three) i oddaje sumę OSTATNIEGO numeru w paczce — w workerze renderu takt nie ma związku z renderami (render na wiadomość strony; przy zapchanym GPU jeden takt obejmował dziesiątki renderów), więc wartość three to suma wielu klatek. Core3D jej nie używa: `src/3d/zegarGpuKlatki.js` daje każdej parze zapytań numer klatki Core3D przy przydziale (owinięte `backend.initTimestampQuery` — `_installGpuFrameClock`), a klatkę rozlicza dopiero, gdy wróciły rozwiązania (render i compute) zgłoszone po jej końcu; wynik = średnie ms z klatek pełnych (bez wyłączenia bramy w środku). Klatka Core3D = `render()` (podzielony ekran — para, licznik `_gpuSplitHalf`) albo `renderBackdrop()`; granica w `_gpuTimerFrameEnd` (zlecenia + brama NASTĘPNEJ klatki od razu — rendery modułów do własnych celów przed `render()` liczą się do klatki, która je pokaże). Nic w bramie i rozliczeniu nie czyta `info.frame`.
- Nowy kod, który rozwiązuje zapytania sam (`renderer.resolveTimestampsAsync`), psuje rozliczenie — tylko przez `_gpuTimerPollType` (migawka mapy uid → przesunięcie tuż przed zleceniem). Narzędzia czytają nowe wyniki po licznikach `gpuFrameSamples` / `gpuComputeSamples`; pomiar w grze: `node scripts/webgpu/zegar-gpu-gra.mjs [--tryb worker|off]` (gpuFrameMs wobec sumy znaczników ÷ renderów ze znacznikami). Test: `tests/zegarGpuKlatki.test.mjs` (prawdziwe klasy three, stojące `info.frame`, opóźnione wyniki, pełna pula).
- W trybie worker rozdzielczość dynamiczna strony nie dostaje próbek (Core3D strony bez urządzenia) — stan na 2026-11-04.

## Kolejność rysowania

- 3D world pass -> 2D world/HUD.
- Bez osobnych finalnych passów `drawPlanets3D` / `drawStations3D` / `drawWorld3D`.
- Rozmycie ruchu (nowa gra) dzieli pass gry w klatce ponad progiem prędkości: reguła `rozmycie-ruchu`.
