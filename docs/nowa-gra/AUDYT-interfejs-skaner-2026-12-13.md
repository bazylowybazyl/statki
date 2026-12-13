# Nowa gra 3D — interfejs, skaner, wejście, menu, dźwięk, most ekonomii

Ustalenia z odczytu repo (2026-12-13, gałąź `main`, nic nie zmieniane). Odnośniki `plik:linia`; `IH:` = `index.html`, `IA:` = `src/input/inputActions.js`.

## 0. Wniosek w skrócie

- Prawie cały interfejs to już MODUŁY bez globali gry, które dostają `env` / `view` od kleju z `index.html`: radar (`src/ui/radar/`), skan X (`scanOverlay.js`), kwadraty IFF, cele misji, czujka (`czujkaView.js` + `src/3d/czujniki/`), obraz czujników (`sensorPicture.js`), mgła wojny (`fogOfWar.js`), wejście (`src/input/`), dźwięk (`src/audio/`), most ruchu v2. Dla nich wystarczą adaptery — po kilkadziesiąt do kilkuset linii kleju na nowej stronie.
- Sklejone ze starą grą są: LOGIKA skanera X (`IH:26434–26900`), dyspozytor akcji `GameActions` (`IH:25771–26209`), obsługa myszy (`IH:28520–28871`), panele stacji (`IH:14949–~18441`, ok. 3,5 tys. linii), kolejność startu (`startGame`, `IH:41204`), klej opcji grafiki (`IH:42391–42731`). To piszemy od nowa (wzorując się), nie wyciągamy.
- RZUT: dzisiejsza gra ma dwie drogi. (a) „kamera gry” — ortograficzna, z góry albo pochylona 40° (`worldToScreenInto`, `IH:37137–37158`: przesunięcie, obrót kadru, `dy·cos(tilt) − z·sin(tilt)`), (b) kamery 3D perspektywy — `View3D` (`src/game/view3D.js`, czysta matematyka, `project` / `pointOnPlaneZ`). Moduły HUD-u biorą rzut z `view.project(x, y, out, z)`, więc działają w obu. WYJĄTEK: czujka, granice wykrycia i kontakty (`czujniki3D.js:114–120`) są wyłączone przy kamerze perspektywy (`Core3D.isFreePerspectiveCamera()`; też bramka `IH:13968` — `!isView3DCamera(cam)`); ich shadery liczą „px płaszczyzny” dla kamery ortho z pochyleniem. Nakładka prototypu zasięgów (`radarRangeOverlay.js`) i HUD dronów zwiadu też są tylko dla kamery gry.
- WYSOKOŚĆ OKRĘTU: rzut (a) i (b) przyjmują `z`. Ale dzisiejszy klej podaje `z` tylko dla myśliwców 3D: radar (`radarFeed` rekord `z`, grot ▲/▼ od |z| ≥ 60 j.), skan X (`view.poseOf` → tylko `e.fighter`, `IH:26451`), IFF (`add(…, z)`), CIC (`cicAltLabel`). Znaczniki krawędzi (`contactMarkers.js:190–206`) rzutują `window.worldToScreen` bez `z`. Przy pochyleniu 40° okręt na wysokości z leży w kadrze 0,64·z wyżej — znacznik bez `z` „odpływa” od kadłuba. Nowa strona musi podawać `z` każdej encji we wszystkich rzutach HUD-u (zmiana w kleju, nie w modułach — poza `contactMarkers`).
- Radar z góry (tarcza PPI) i CIC to widoki z góry — wysokość nie psuje ich, wystarczy znak ▲/▼ (mechanizm jest, dziś tylko dla myśliwców).

## 1. Elementy interfejsu

### 1.1 Kokpit (HUD główny)
- Gdzie: `src/ui/cockpitUI.js` (2772 linie, DOM + CSS `assets/css/cockpit-ui.css`), fasada `src/ui/hudSystem.js` (87; `new CockpitUI().init()` :21), wpięcie `IH:1986` (`window.hudSystem`), dane co klatkę `updatePlayerStatusUI` (`IH:5936–5989`).
- Wejście: `update(ship, systems, environment)` (`cockpitUI.js:1108`).
  - `ship`: `hull {val,max}`, `shield {val,max}`, `vel {x,y}` (`:1151–1176`, `:1205–1248`).
  - `systems`: `warpState, driveMode, driveGear, driveGearCount, driveRpm, driveShiftCueIntensity, driveShiftCueDanger, driveAuto, driveShiftBoost, driveSpeedLimit, driveModeMaxSpeed, roadLights, power, powerLeft` (`IH:5942–5958`).
  - `environment`: `locationName, weaponHud (buildWeaponHudState IH:6152), radar (wynik radarFeed), target, lockedTargets, scanSerial, repairActive, repair, boostActive, hangar, shipSystem` (`IH:5972–5987`).
- Globale czytane wprost (88 odwołań `window.*`, prawie wszystkie z `?.`): `LineSpawn` (15, rezerwa/wsparcie), `stationUI` (8), `stations` (6), `CockpitBridge` (6 — wybór celu, namiar, opis celu), `CockpitSupport`, `SupportWing`, `shipDriveControls`, `ship`, `RingCityFlight`, `DevEconomy`, `MissionJournal`, `SensorSystem`, funkcje terminala stacji. Brak = przycisk nic nie robi, kokpit się nie wysypuje.
- Sam sprawdza widoczność menu: `document.getElementById('main-menu')` (`:1113`) — nowe menu musi mieć ten id albo trzeba to podmienić.
- Rzut: brak (DOM). Kamera i wysokość: bez wpływu. Tabliczka celu i sylwetki: sprite'y PNG (importy `:3–13`) — w grze 3D zostają jako ikony albo do podmiany.
- Werdykt: ADAPTER (rdzeń: prędkość, łuki kadłuba/tarczy, bieg, radar, lista kontaktów, wyniki skanu, paski broni). Rezerwa / łączność / dziennik / ładownia / tablet stacji — wyłączyć na start, wróci z systemami.

### 1.2 Radar taktyczny kokpitu
- Gdzie: `src/ui/radar/` — `radarFeed.js` (473, zbieracz ~10 Hz), `radarTracker.js` (434, antena/ślady, czysty), `radarDisplay.js` (1294, rysunek), `radarTerrain.js` (753, podkład), `radarSymbols.js`, `radarConfig.js`, `cockpitRadar.js` (159, stan widoku), `stampAtlas.js`. Rysuje go kokpit (`cockpitUI.js:1433–1477`, ~30 Hz). Klej: blok „RADAR TAKTYCZNY KOKPITU” `IH:5826–5934` (~110 linii).
- `env` (`IH:5837–5852`, `5888–5934`): `ship, npcs, stations, wrecks, coldWrecks, loot, pods, rockets, drones, player2, lockedTargets, selectedTarget, storyTargets, travelTarget, features, jumpPoints, guardMarks, rings, belt, bodies, weaponRanges, massSignatures, ghosts, vision, range, pingSerial, pingSpeed, pingRange, paused` + funkcje `hides, cloaked, isHostile, outOfAction, hullMetrics, spriteOf, spriteRotOf, nameOf, stationName`. Każde pole poza `ship`/`npcs` może być `null`.
- Pola encji czytane przez zbieracz: `pos` lub `x/y`, `z`, `vel` lub `vx/vy`, `angle`, `dead/destroyed/removed/warpedOut/isWreck/isCollidable`, `friendly`, `type`, `shipFrame`, `isCapitalShip`, `fighter`, `radius`, `callInTemplateKey`, `beamHull`, `__warpReturn`; stacje: `x, y, r/radius, name, isPirate, ringPort, dead/destroyed, friendly`.
- Podkład: `radarTerrain.js` importuje `haloLocalToGame` (`game/haloRingPlanets.js`), czyta `env.rings` (`HaloRingCollider.wallItems`), `env.belt.field.sampleMacro`, `forEachRockInRect`, `env.features` (planety). Wszystko opcjonalne.
- Rzut: własny, z góry, w osiach świata (H-UP obraca o kurs okrętu). Wolna kamera: bez wpływu. Wysokość: rekord ma `z`, symbol dostaje grot ▲/▼ (dziś myśliwce, `radar-cic.md` § MYŚLIWCE NA WYSOKOŚCI) — wystarczy podać `z` okrętów.
- Werdykt: JAK JEST + adapter `env` (mała). `hullMetrics/spriteOf` — dziś z sprite'ów (`cicDisplay.js:335` z zapasem z `radius`); w 3D podać wymiary modelu.

### 1.3 Skan X (fala, ramki, podpisy)
- Gdzie: obraz `src/ui/radar/scanOverlay.js` (436, czysty — „rzutowanie, opis bytu, numer śladu i mgłę podaje gra (view) — działa z kamerami 3D”, `:12`). LOGIKA w `index.html`: `scanOverlayView` `IH:26439–26479`, `scannerState` `IH:26482`, zasięgi `IH:26492–26506` (z `resolveShipSensors(ship)` — `src/game/scannerTargeting.js:115`), `collectScannerContacts` `IH:26670`, `revealScannerContact` `IH:26727`, `triggerScanWave` `IH:26751…`, rysunek `IH:38755`. Profil fali `scanPulseRadius`/`scanPulseTime` w `radarConfig.js`.
- Stan gry: `ship.pos`, czujniki statku (`sensors` → `activeRange, scanWaveSpeed, asteroidScanRange`), `npcs`, `stations`, `SensorSystem.hides`, wrogość (`isEntityHostileToPlayer` `IH:26532` — frakcje + reputacja `PLAYER.reputation`), `isOutOfAction`, opis bytu (`describeUnitTitle`, `hp/maxHp`), numer śladu radaru (`window.cockpitUI.radar.tracker.tracks`), czas logiki.
- Rzut: `view.project` (ortho przez `worldToScreenInto`, perspektywa przez `View3D.project`), `view.circle` (tylko ortho — w perspektywie fala jako łamana z rzutów), `screenAngle`, `halfExtents`. Wysokość: `poseOf` tylko dla myśliwców — rozszerzyć na wszystkie encje.
- Werdykt: OBRAZ jak jest; LOGIKA od nowa jako mały moduł `skaner.js` (~250 linii, wzór z `IH:26434–26900`), bo jest spleciona z `scan`, `scannerSelectedTarget`, frakcjami, dźwiękiem. Średnia.

### 1.4 Czujka (PPM), granice wykrycia, kontakty
- Gdzie: widok `src/ui/czujkaView.js` (394, czysty), obraz `src/3d/czujniki/` (czujniki3D 314, kontaktyTSL 593, namiarTSL 463, granicaTSL 492, układ `czujnikiLayout.js`), blok migawki `src/render/blocks/czujnikiBlock.js`. Klej `IH:13918–~14010` (`stepCzujniki` `:13962`). Źródło danych: `sensorPicture` (`src/game/sensorPicture.js`, 656, czysty z adapterami; adaptery gry `IH:13792–~13846`, utworzenie `IH:13848`, krok `stepRadarRangePicture` `IH:13860`).
- Wejście widoku `_czInp` (`IH:13932`): `time, on (PPM trzymany), aim (kąt kursora od okrętu — przez screenToWorld), px, py (poza renderu gracza), shipLen, sig, picture, poseOf, bodies (słońce + planety: id,x,y,R,kind), alpha, show`.
- Adaptery `sensorPicture`: `alive, sideOf, isStation, isBuilding, posOf, passiveOf, activeOf, baseSigOf, visionOf, coverAt, identified, cloaked, writeState` (ciąg, napęd warp/hiper/dopalacz, cisza).
- Rzut: `czujniki3D._toBuf` — przesunięcie od kamery × zoom bufora, obrót kadru, shadery z poprawką pochylenia (`planePx`). TYLKO kamera ortho (z góry / pochylona). Wolna kamera perspektywy: całość gaśnie (`czujniki3D.js:115–116`).
- Wysokość: koła i struna leżą na płaszczyźnie z = 0; okręt wysoko — koło granicy przy rzucie kadłuba przesunięte. Nieduży błąd, ale widoczny w pochyleniu.
- Werdykt: ADAPTER (średnia) dla kamery izometrycznej; dla wolnej kamery — przepisanie rzutu i `planePx` na promień ∩ płaszczyzna (jak mgła wojny `fogOfWarPost.js`) — średnia/duża, osobne zadanie.

### 1.5 Mgła wojny (podstawa skanera i znaczników)
- `src/game/sensorSystem.js` (263) + `fogOfWar.js` (417, czysty) + post `src/3d/fog/`. Krok `SensorSystem.update(dt, ship, npcs, infrastructure, stations, frameCount, extra)` w `physicsStep` (`IH:33770`).
- Dwa twarde globale: `window.ship` w `hides()` (`sensorSystem.js:131`), `window.SpotterDroneSystem` (`:184`). Adapter: wystawić `window.ship` albo dopisać parametr.
- Post mgły obsługuje kamery perspektywy (`mgla-wojny.md`: promień ∩ płaszczyzna, niebo bez mgły). Dobrze pod wolną kamerę.
- Werdykt: JAK JEST + mały adapter.

### 1.6 Mapa CIC (Tab / M)
- `src/ui/cicDisplay.js` (2465) + warstwy `cicBeltLayer` (1091), `cicTradeLayer` (565), `cicCoverageLayer` (290). Wywołania: `CICDisplay.update(dt, ship, npcs, stations, SensorSystem)` `IH:33776`, `draw(ctx, W, H, ship, SensorSystem, null, gameTime)` `IH:39542`, `setTradeSource` `IH:23573`; mysz/klawisze `onMouseDown/Move/Up/Wheel/KeyDown`.
- Globale (61): `ship` (12), `travelNav` (7), `SpotterDroneSystem` (7), `SensorSystem` (5), `stations`, `cicAttackOrder`, `__beltWorld`, `travelToSnapped/travelSnapAt/setTravelTarget`, `smallBodies`, `planets`, `planetOrbitRadii`, `SUN`, `pirateRockLandmark`, `cometLandmarks`, `cicGroupAttackOrder`, `coldWreckFields`, `MISSIONS`, `mercMission`.
- Rzut: własna mapa z góry (zoom/pan). Kamera gry: bez wpływu. Wysokość: tylko podpis ▲ dla myśliwców.
- Werdykt: ADAPTER przez wystawienie tych globali z nowej strony (średnia). Rozkazy (atak, TRAVEL TO, dron) — dopiero gdy będą systemy.

### 1.7 Znaczniki celów w świecie
- Kwadraty IFF: `src/ui/iffMarkers.js` (160, czysty, `view.project(x,y,out,z)`, `depth ≤ 0` = za kamerą); klej `drawIffMarkers` `IH:41114` (~90 linii, wybór kto dostaje kwadrat). Adapter — mała.
- Znaczniki krawędzi (wróg poza kadrem): `src/ui/contactMarkers.js` (404) — czyta `window.worldToScreen(Into)`, `window.cockpitUI…tracks`, `window.npcs` (`:190–206`), wołany `IH:39563`. Adapter (wystawić globale) — mała; przy okazji dołożyć `z`.
- Cele misji: `src/ui/missionTargetMarkers.js` (528, czysty, `view.poseOf`, `view.project`) — dopiero z fabułą.
- HUD mgły (sygnatury masy, duchy): `src/ui/fogHud.js` (147, czysty) — jak jest.
- Zaznaczenie / ramki (`commandOverlay.js`, 769) — wspólne z RTS, czyste.

### 1.8 Celownik
- `src/ui/weaponReticle.js` (270, czysty canvas: pierścień wież wokół kursora, kompas łuków przy okręcie; pochylenie przez `ys`), `targetingReticles.js` (198, celownik T), `hitMarker.js`, `cursorChargeRing.js`, `warpCourseOverlay.js`. Klej `_drawReticle` `IH:39262–~39500` + dane `fireControl` (`src/game/fireControl.js`).
- Rzut: kursor = ekran; kompas przy okręcie z `worldToScreenInto` + `screenAngleFor`. Wolna kamera: kąty z `screenAngleFor` są poprawne tylko dla ortho (dla View3D zwraca kąt bez zmian, `IH:37161`) — w perspektywie kompas łuków będzie przekrzywiony.
- Werdykt: rysunek jak jest, klej od nowa pod nowy model broni (zależy od tego, czy przenosimy `fireControl`). Mała/średnia.

### 1.9 Panele stacji
- `IH:14949–~18441` (DOM, markup `IH:213–235`): zakładki HANGAR, HANDEL (`buildTradePanel` `IH:16478`), KANTYNA, WYPOSAŻENIE (`fittingPanel.js` 950 przez `buildFittingApi` `IH:15931`), KADRY. Spleciony z `PLAYER`, ekonomią (`adjustStationStock`, `getTradeOffer`), kamerą 2D (`focusStation`, `camera.mode === 'focus'`), `SND`.
- Werdykt: OD NOWA (duża), `fittingPanel` przez adapter (średnia). Nie w pierwszej fali — miara użytkownika go nie wymaga.

### 1.10 Menu główne, ładowanie, opcje grafiki
- Menu: markup `IH:241–656`, CSS `assets/css/main-menu.css`, JS ~520 linii w kawałkach (`IH:2483–2770`, `41538–41640`, `41945–42013`, `42276–42340`). Tło 3D: `src/3d/menuBackdrop3D.js` (729) + `.tsl.js` (440) — potrzebuje `haloRings` (`showcaseRing('earth')`), `window.EARTH`, `Core3D`, `RenderWorld`, `FrameLimiter`; w trybie worker — pełnomocnik `rwHost.createMenuBackdrop()` (`renderWorkerHost.js:219`). Werdykt: tło jak jest (mała), JS menu do modułu (średnia).
- Ładowanie: `#loading` `IH:657–669`, `showLoadingOverlay/setLoadingProgress` `IH:2505–2519`; rejestr `Core3D.warmup` (`src/3d/rozgrzewka.js`) czysty. Kolejność `startGame` `IH:41204–~41500` — od nowa (średnia).
- Opcje grafiki: moduły czyste `graphicsQuality.js` (320), `graphicsAutoPreset.js` (172), `frameLimiter.js` (203), `dynamicResolution.js`; klej `IH:922–963` (przed `Core3D.init`) + `IH:42391–42731` (~340 linii: `applyGraphicsSettings` `:42590` rozsyła do Core3D i ~10 obiektów strojenia; w workerze `rwHost.setGfx(gfxRenderRecord(...))`). Zapis `sc_gfx`, `sc_gfx_auto`. Werdykt: moduły jak są, klej do modułu (średnia).

### 1.11 Pozostałe
- PerfHUD `src/ui/perfHud.js` (1699, własny DOM, źródło świata przez `setPerfHudWorldSource` `IH:2149`) — jak jest. `liveDebug.js` — jak jest. Panel F12 `devTools.js` — adapter (spawn, kredyty).
- Koło trybów okrętu `shipModeWheel.js` (1569) — czyste, ale tryby to systemy starej gry; później.
- `hardpointEditor.js` (3371) — sprite'y, `window.ship`; pominąć.

## 2. Minimalny kontrakt danych nowej strony

### 2.1 Encja (gracz, NPC, statek ruchu w bańce)
`pos {x,y}` (lub `x,y`), **`z`** (wysokość, nowe — 0 na płaszczyźnie), `vel {x,y}` (lub `vx,vy`), `angle`, `radius`, `type` / `shipFrame` / `isCapitalShip` / `fighter`, strona: `friendly` / `isPirate` / `factionId` / `playerOwned`, stan: `dead` / `destroyed` / `removed` / `isWreck` / `warpedOut`, kadłub: gracz `hull {val,max}`, `shield {val,max}`; NPC `hp`, `maxHp`, `shield {val,max}`; nazwa (`name` / szablon), czujniki: profil `sensors` albo wpis w `src/data/sensorUnits.js`, ciąg `thrusterInput.main` (sygnatura). Stacja: `x, y, r, name, isStation, isPirate`.
Plus poza renderu (interpolowana) `poseOf(e) → {x,y,z,angle}` — dla HUD-u w 240 Hz (dziś `bridgeRenderPose` `IH:5319`).

### 2.2 Rzut (jeden obiekt `view` dla całego HUD-u)
- `project(x, y, out, z) → {x, y, depth}` — ortho: kopia `worldToScreenInto` (`IH:37137–37158`), perspektywa: `View3D.project` (+ `depth ≤ near` = za kamerą).
- `screenToWorld(sx, sy) → punkt płaszczyzny z = 0` (`IH:39664–39682`; perspektywa — `View3D.pointOnPlaneZ`).
- `screenAngle(kąt)` (`screenAngleFor` `IH:37161`), `circle(x, y, r)` (elipsa płaszczyzny w ortho; null w perspektywie), `planeYScale` (cos tilt), `halfExtents(e)`.
- Kamera co klatkę: `View3D.setLookAt(...)` przy kamerze perspektywy; przy ortho — `{x, y, zoom, tilt, roll}` kamery gry.

### 2.3 Kokpit
`hudShip {vel, hull, shield}`, `sysData` (lista z 1.1 — na start wystarczą `driveSpeedLimit`, `driveModeMaxSpeed`, `warpState`, `power`; reszta z wartościami neutralnymi), `envData {locationName, weaponHud, radar, target, lockedTargets, scanSerial, boostActive}`. DOM `#main-menu` (sprawdzany przez kokpit).

### 2.4 Radar
`env` z 1.2: minimum `ship, npcs, stations, range, vision, pingSerial, pingSpeed, pingRange, paused` + `hides, cloaked, isHostile, outOfAction, hullMetrics, nameOf, stationName`. Podkład terenu: `features` (planety `{x,y,r,…}`), `belt` (pole pasa), `rings` — gdy będą.

### 2.5 Skaner X
Czujniki statku gracza (`resolveShipSensors`), listy `npcs`/`stations`, `SensorSystem.hides`, wrogość, opis bytu, licznik impulsów (`burstSerial` → kokpit, `pingSerial` → radar), zegar logiki dla `scanOverlay.draw(ctx, view)` i `scanOverlay.reveal(e, {aff, kind}, clock)`.

### 2.6 Czujka / granice / kontakty
Adaptery `sensorPicture` (1.4) + `updateSensorPicture(P, dt, {player, npcs, stations, extraSources})` co klatkę logiki; wejście widoku `_czInp`; ciała `{id, x, y, R, kind}`; stan PPM; obraz: `Czujniki.submit` (tryb off) albo blok migawki `czujniki` (worker); kamera Core3D ortho.

### 2.7 Menu + opcje grafiki
`Core3D.configureQuality({renderScale, msaa})` przed `Core3D.init`; `applyGraphicsSettings` z celami istniejącymi na nowej stronie (Core3D, `rwHost.setGfx`, tabele efektów, które faktycznie są); tło menu: `haloRings` i planety (`EARTH`) zbudowane przed menu, `stopMenuBackdrop()` przed pierwszą klatką gry; rozgrzewka: `Core3D.warmup.flush` / `rwHost.prepare` pod kurtyną `#loading`.

### 2.8 Wejście
`keydown/keyup` (window) → `Input.keyDown/keyUp(e.code)` + dyspozytor akcji (`KEYDOWN_ORDER`, mapa `e.code → akcje`); `pumpInput` raz na klatkę (`Input.update(now, flags)`; flagi kontekstu: menu, pauza, stacja, CIC, gra) — jedyny odczyt `navigator.getGamepads`; mysz `{x, y, left, right, overCanvas}` w px kanwy (uwaga: dziś `clientX/Y` bez `getBoundingClientRect` poza RTS — `IH:28526` vs `28546`); kółko → `camera.targetZoom` (`IH:28841–28871`); `blur`/ukryta karta → `releaseAllInput`.

## 3. Taniej od nowa niż wyciągać

1. `GameActions` (`IH:25771–26209`, ~65 wpisów, każdy woła globale starej gry) — nowy rejestr tego samego kształtu `{gate, run}`, tylko z akcjami nowej gry.
2. Obsługa myszy (`IH:28520–28871`) — jeden łańcuch `if` dla RTS, wydobycia, torped, stacji, split, pilota, strefy, czujki, menu rozkazów. Rozbić na akcje myszy w kontekstach.
3. Lot z klawiatury liczony na zdarzeniach (`updateInput` `IH:26204/26220`) — w nowej grze co klatkę dla klawiatury i pada razem.
4. Logika skanera X (`IH:26434–26900`) — mały moduł od nowa; obraz (`scanOverlay.js`) zostaje.
5. Panele stacji (`IH:14949–~18441`).
6. `startGame` i klej opcji grafiki, zapisu (`IH:18734–18910`) — nowe, krótsze, na istniejących czystych modułach (`playerSave.js`, `graphicsQuality.js`, `rozgrzewka.js`).
7. HUD 2D w `render()` (`IH:~38480–39640`, ~1160 linii wywołań rysunków) — nowa lista warstw HUD-u, wołająca te same moduły.

## 4. Klawisze

### 4.1 Zajęte w zwykłej grze (kontekst `game`; `IA:156–253` + słuchacze w `index.html`)
| Klawisz | Akcja |
|---|---|
| W / S / A / D | ciąg / obrót (`fly.*`); w RTS i CIC — przesuw |
| Q / E | strafe; za sterami myśliwca — beczka |
| R | `ship.repair` (drony naprawcze); strefa: `zone.route` |
| F | `ship.ram` (system okrętu: szarża/manewr) / `wpn.rocketKey`; wydobycie: detonacja; strefa: atak |
| T / U / Y | cel priorytetowy (malowanie) / kolejka celów / postawa ognia |
| I | maskowanie |
| O | hipercruise (KONFLIKT: też dawny panel opcji `IH:15290`, `39582`) |
| P | panel wydajności |
| G | tryb floty (RTS) |
| H | dron zwiadu / fregata zwiadu; w CIC — handel |
| J / K | dziennik / kamera pochylona ↔ z góry |
| L | reflektory; wydobycie: wielkość ładunku |
| Z | myśliwce z hangarów; w CIC — zasięgi |
| X | skan X |
| C / V / B | tłumik / tryb napędu (CIC: widok układu) / stabilizator |
| N / M | tryb wydobycia / cykl gra → CIC → mapa gwiezdna |
| Space | pauza |
| Enter | skok / ODDOKUJ |
| Esc | menu (pierwszeństwo: stacja, dziennik, łączność) |
| Backspace | stery myśliwca |
| Tab | CIC |
| CapsLock, 9 | warp |
| Shift | dopalacz |
| Ctrl | bieg w dół (megafrachtowiec), modyfikator Ctrl+1/2/3 |
| Alt (lewy) | stuknięcie: pełny radar / tryb kursora (`cockpitUI.js:780–796`); modyfikator Alt+1/2/3, Alt+PPM |
| ` | łączność ze stacjami (`hudSystem.js:39`) |
| 1 / 2 / 3 | grupa broni w rękę |
| 4 / 5 / 6 | Hexlance / Supernowa / broń energetyczna |
| 7 / 8 / 0 | automat skrzyni / tryb torped / silniki MAIN |
| - | zasilanie okrętu |
| ; | reflektor dziobowy |
| ] | wygląd zasięgów (tylko `?radarZasiegi`) |
| F12 | panel dev |
| LPM / PPM / ŚPM / kółko | ogień / czujka (Alt+PPM — menu rozkazów) / koło trybów / zoom |

WOLNE: `[`, `'`, `,`, `.`, `/`, `\`, `=`, PageUp/PageDown, Home/End, Insert/Delete, strzałki (w grze bez akcji), Numpad 1–5, `+`, `*`, `/`, `.`; F1–F11 (trzeba blokować domyślne akcje przeglądarki; F5 przeładowuje). Wszystkie litery i cyfry 1–0 są zajęte. AltRight = AltGr w polskim układzie — nie wiązać. Ctrl + W/S/D w przeglądarce = zamknij kartę / zapisz / zakładka — Ctrl jako trzymany klawisz lotu odpada.
Pad w kontekście gry: wolne D-pad ↑/↓/←/→, A, L3, R3 (LB/RB = zoom, X dopalacz, Y warp, B rakiety, LT/RT broń, View CIC, Menu menu).

### 4.2 Pion — dwa warianty
Uwaga: R/F w demie to WYBÓR UŻYTKOWNIKA (`dema/statki-szkielet.js:434`: „wybór użytkownika: »r góra f dół«”). R/F to też domyślny pion w Elite Dangerous.

- WARIANT A (zalecany) — R góra / F dół, jak w demie. Przenosimy dwie stare akcje:
  - naprawa dronami (R) → `=` (obok `-` zasilania — „klaster systemów okrętu”, rzadko używana, nie walczy się nią);
  - system okrętu (F: szarża / manewr / zryw / rakieta) → `Space` (najmocniejszy kciuk, akcja bojowa „zryw”); pauza → `P` (i tak Esc otwiera menu z pauzą), panel wydajności P → `\`.
  - Pad: D-pad ↑ / ↓ (wolne w grze).
  - Plus: ręka na WASD, pion pod palcem wskazującym, zgodne z demem i nawykiem użytkownika. Minus: trzy przesunięcia starych skrótów (naprawa, system F, pauza/perf).
- WARIANT B — Space góra / C dół (jak Space Engineers; Star Citizen ma Space / Ctrl, ale Ctrl+W zamyka kartę przeglądarki).
  - pauza Space → `P`, perf → `\`; tłumik C (`fly.damper`) → `B` razem ze stabilizatorem (jedna akcja „asysta lotu”) albo na `,`.
  - R (naprawa) i F (system okrętu) zostają jak w starej grze.
  - Pad: D-pad ↑ / ↓.
  - Plus: stare R/F bez zmian. Minus: niezgodne z demem i wyborem użytkownika; kciuk na Space przy jednoczesnym Shift (dopalacz) jest niewygodny.

## 5. Dźwięk i ekonomia ruchu v2

### 5.1 Dźwięk
- Moduły `src/audio/**` nie czytają gry (zero `window.*`, zero GameState) — gra pcha dane. API warstwy `utworzDzwiekiGry({ctx, rand, kadr, glosnosc, baza})` (`dzwiekiGry.js:635–655`): `wczytaj, silnikMain(ciąg, dopalacz), silnikSide, silnikObcy(klucz, ciąg, dopalacz, x, y), strzal(weaponId, def, x, y, gracza, kluczStrzelca, isBeam, mysliwiec), zdarzenie(nazwa, x, y), klatka(), ustawGlosnosc…`.
- Klej w grze: `AudioSys` (`IH:2454–2481`, AudioContext + wznowienie gestem), `soundLayerCreate` (`IH:22055–22072`), blok „SCENA DŹWIĘKI” ~`IH:21960–22770` (~800 linii, 50 haków `if (SND)`). Reżyser silników obcych `src/game/dzwiekiObszarow.js` (czysty). Szyna strzałów `src/game/weaponShotBus.js`.
- Działa bez `index.html`: tak. Minimum: AudioContext przy pierwszym geście; `utworzDzwiekiGry` z `kadr: () => ({x, y, polW, polH, zoom})` (dla wolnej kamery — środek kadru i szerokość widoku w j. świata); `wczytaj()` (pliki `public/sounds/ai/`, `manifest.json`); co klatkę `silnikMain`, `silnikObcy` (3 najbliższe), `klatka()`; przy strzale `strzal(…, MASTER_WEAPONS[id], …)`, przy trafieniu `zdarzenie('trafienie' | 'trafienieGracza' | 'tarczaTrafiona')`.
- Ocena: jak jest + cienki adapter (mała). Statki ruchu dziś bez dźwięku silnika — można karmić z listy renderu ruchu (`throttle`).
- Pytanie otwarte: panorama i słyszalność liczą się z kadru płaskiego (x, y, szerokość). Przy wolnej kamerze daleko od statku trzeba ustalić, czy „ucho” jest przy kamerze, czy przy statku.

### 5.2 Ruch v2 (statki handlowe w tle)
- Most `TrafficBridge` (`src/game/trafficBridge.js:170–229`, worker `src/game/traffic/traffic.worker.js`; awaryjnie na wątku głównym), bańka `src/game/trafficBubble.js` (czysta), bez `window`. W grze `initTrafficV2()` `IH:18459–18519` (tylko `DevFlags.trafficV2 && SYSTEM_HANDMADE`).
- `init` dostaje: `seed, warmup (3600 s świata), economyScale 60, capacityMultiplier 4, piracyPressure, origin {SUN.x, SUN.y}, planetAngles (planety + SMALL_BODY_ANGLES), planetScale, sunRadius, stations?, focus, homeBerths`. Rynki, porty, doki i ringi K-7 worker buduje sam (`MARKET_DEFS`, `haloRingLayout.js`).
- Co klatkę: `bridge.advance(kroki · PHYS_DT)` (`IH:36606–36612`), `setFocus(x, y, 60000)` (~10 Hz), `trafficBubbleStep(dt)` na początku kroku fizyki (`IH:33785`). Obraz: `trafficRenderFrame(alpha)` (`IH:21437–21500`) → lista `{courseId, hullId, x, y, angle, vx, vy, throttle, pirate, empty}` → `ShipProxyBatch3D.drawList` (tryb off) albo blok migawki `traffic` (worker, `render.worker.js:1209–1223`). Wzór bez `index.html`: `dema/autostrada.js:163–177`.
- Twarde zależności: nie globale, tylko GEOMETRIA — ta sama mapa układu (`buildSystemMap` z ziarnem `systemMapAngleForSeed(WORLD_SEED)`, `SUN`, `PLANET_SCALE`, kąty małych ciał `IH:7347–7365`, `8108`) i obraz ringów K-7 / doków portów w tych samych miejscach (inaczej statki dokują w pustkę). Awans do NPC, taran, złomiarze, kontenery — potrzebują `HullBodies`, `npcs`, `equipNpcWeapons` — później.
- Ocena: adapter (średnia; sam ruch ~150 linii kleju, reszta to odtworzenie geometrii i obrazu portów).

## 6. Tabela i kolejność

| Element | Decyzja | Praca | Dlaczego |
|---|---|---|---|
| Wejście `src/input/*` | jak jest | mała | czyste moduły z testami; tylko nowy katalog akcji (+ pion) |
| `GameActions` + `pumpInput` | od nowa (ten sam kształt) | średnia | wpisy wołają globale starej gry |
| Mysz (celowanie, PPM, kółko) | od nowa | średnia | jeden łańcuch `if` dla 9 trybów |
| Rzut `view` (ortho + View3D) | adapter (kopia 3 funkcji) | mała | `View3D` czysty; `worldToScreenInto` 20 linii |
| SensorSystem + mgła | jak jest + adapter | mała | 2 globale (`window.ship`, drony) |
| Kokpit (rdzeń) | adapter | średnia | DOM gotowy, dane z 3 obiektów; poboczne panele na `window.*?.` |
| Radar taktyczny | jak jest + `env` | mała | zbieracz bez globali, wszystko z `env` |
| Skan X — obraz | jak jest | mała | `view.project` obsługuje obie kamery |
| Skan X — logika | od nowa (moduł) | średnia | ~450 linii w `index.html` splecione z frakcjami i dźwiękiem |
| Obraz czujników `sensorPicture` | jak jest + adaptery | mała | czysty, 13 adapterów |
| Czujka / granice / kontakty | adapter | średnia | działa tylko z kamerą ortho/izo; wolna kamera = osobne przepisanie (średnia/duża) |
| Kwadraty IFF, znaczniki krawędzi, HUD mgły | adapter | mała | czyste; `contactMarkers` czyta 3 globale, dołożyć `z` |
| Celownik (pierścień, kompas) | rysunek jak jest, klej od nowa | mała–średnia | zależy od modelu broni (`fireControl`) |
| CIC | adapter (globale) | średnia | 61 odwołań `window.*`, mapa z góry |
| Menu główne + tło 3D | tło jak jest, JS do modułu | średnia | tło potrzebuje ringu i `EARTH` przed menu |
| Ekran ładowania + rozgrzewka | rejestr jak jest, kolejność od nowa | średnia | `startGame` woła ~20 systemów starej gry |
| Opcje grafiki | moduły jak są, klej do modułu | średnia | `applyGraphicsSettings` stroi ~10 obiektów |
| Zapis gracza | moduły jak są, klej od nowa | mała–średnia | format i walidacja gotowe |
| Dźwięk | jak jest + adapter | mała | zero zależności od gry |
| Ruch v2 w tle | adapter | średnia | bez globali; trzeba tej samej geometrii układu i obrazu portów |
| Panele stacji | od nowa (`fittingPanel` adapter) | duża | 3,5 tys. linii z ekonomią i kamerą 2D |
| PerfHUD / liveDebug / F12 | jak jest / mały adapter | mała | własny DOM, źródło świata wstrzykiwane |

KOLEJNOŚĆ (pod „działający interfejs i skaner”):
1. Wejście (moduły + nowy rejestr akcji: lot z pionem, ogień, X, T, Tab, Esc, pauza) i rzut `view`.
2. SensorSystem + mgła wojny (są w Core3D) — bez tego HUD nie wie, co pokazać.
3. Kokpit rdzeń + radar (`env`) — prędkość, kurs, stan, kontakty.
4. Skan X (logika-moduł + `scanOverlay`), kwadraty IFF, znaczniki krawędzi — wszystkie z `z`.
5. Czujka / granice / kontakty (kamera izometryczna).
6. CIC (mapa układu — przy locie planeta → planeta to główna mapa) + TRAVEL TO, gdy będzie warp.
7. Menu + ładowanie + opcje grafiki (początkowo: start prosto do gry, menu dołożone, gdy pętla stoi).
8. Dźwięk (silnik, broń, trafienia).
9. Ruch v2 w tle (gdy układ i porty stoją w 3D).
10. Później: celownik broni, panele stacji, zapis, dron zwiadu, rozkazy.

## 7. Pytania do prowadzącego

1. Domyślna „kamera izometryczna” nowej gry: czy to dzisiejsza kamera ortho pochylona 40° (Core3D `cam.tilt`), czy perspektywa? Od tego zależy czujka/granice/kontakty (działają tylko w ortho) i sposób rzutu HUD-u.
2. Przy wolnej kamerze: czy HUD (czujka, granice, kontakty, kompas łuków) ma działać, czy wystarczy wygasić go jak dziś w kamerach 3D? Przepisanie czujek pod perspektywę to osobne zadanie (średnie/duże).
3. Układ współrzędnych nowej gry: zostaje „gra” (x, y w dół, z w górę; three = x, −y, z), czy nowa strona liczy w osiach three? Wszystkie moduły HUD-u, `View3D` i ruch v2 liczą w układzie gry — inny układ = adapter w każdym rzucie.
4. Pion: wariant A (R/F, przesunięcie naprawy na `=`, systemu F na Space, pauzy na P) czy B (Space/C)? Zalecam A — to wybór użytkownika z dema.
5. Kokpit: czy nowa gra bierze dzisiejszy kokpit (DOM, kopuła z radarem, paski broni) jako HUD nowej gry, czy HUD ma być projektowany od nowa pod 3D?
6. Sylwetki w HUD-zie (tarcza radaru „w kształcie kadłuba”, karta celu) są ze sprite'ów PNG: zostawić sprite'y jako ikony, czy rzuty modeli 3D?
7. Dźwięk przy wolnej kamerze: „ucho” przy kamerze czy przy statku gracza?
8. Ruch v2: czy nowa strona używa tej samej mapy układu (`buildSystemMap`, `WORLD_SEED`, `PLANET_SCALE`) co stara gra? Jeśli tak — most i worker idą bez zmian.
