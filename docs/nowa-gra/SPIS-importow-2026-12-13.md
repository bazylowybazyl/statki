# Spis importów: stary index.html kontra dema (2026-12-13)

Narzędzie: `.tmp/nowa-gra/spis/spis.mjs` (graf) + `raport.mjs` (ten plik). Surowe dane: `.tmp/nowa-gra/spis/spis.json`, `spis-grupy.json`.

## Metoda

- Graf importów z leksera `scripts/webgpu/grafGry.mjs` (komentarze i napisy rozdzielone) i własnego zbioru krawędzi: import statyczny, `import '…'`, `import('…')`, `export * [as x] from` / `export {…} from`, `new URL('….js', import.meta.url)` (wszystkie workery i ładowanie przez zmienną), `importScripts`, `import(\`…${x}…\`)` → wzorzec, `import.meta.glob` → rozwinięty wzorzec, `<script src>` (modułowe i klasyczne) oraz napisy z kodu typu `'../src/x.js'` (listy modułów do `import(zmienna)`).
- Czego `grafGry.mjs` NIE łapie (a ten spis łapie): `export * as x from`, `import.meta.glob` (index.html: `zoneView.js`), importu z szablonu (`dema/ring-dzielnica.js`), `importScripts`, klasycznych `<script src>`, ścieżek w napisach (`dema/render-worker-proto.worker.js`: lista CORE3D_MODULES). Dla R1 dodatkowe krawędzie nic nie zmieniają (932 plików w obu wariantach) — `grafGry.mjs` jest dla gry kompletny.
- R1 = `index.html` (+ wszystko, co ładuje, z workerami: render, ruch v2, budzik klatek, powierzchnie kadłubów, skóry budowli, olbrzymy pasa, jądra komet, woksele, generator planet, budowa kadłuba kreatora). R2 = każda strona `dema/**/*.html` osobno (112 stron, także w podkatalogach).
- Klasy: TYLKO-GRA (R1 i żadne demo), GRA+DEMA, TYLKO-DEMA, NIKT. Liczby: pliki / linie.
- Uwaga: wiele dem ładuje `src/3d/core3d.js` i jego zależności, więc „GRA+DEMA” znaczy „demo to ładuje”, nie „demo tego używa”. Demo `render-worker-proto.html` (prototyp RW-02, ładuje moduły renderu gry z listy) samo przenosi do GRA+DEMA 29 plików (15 743 linii) — bez niego byłyby TYLKO-GRA.

## 1. Sumy: katalog × klasa (pliki / linie)

| Katalog | TYLKO-GRA | GRA+DEMA | TYLKO-DEMA | NIKT | Razem |
|---|---|---|---|---|---|
| `src/game (luzem)` | 99 / 24 483 | 88 / 44 634 | 4 / 768 | 1 / 14 | 192 / 69 899 |
| `src/game/story` | 20 / 6573 | 1 / 184 | — | — | 21 / 6757 |
| `src/game/sector` | — | 10 / 2704 | — | — | 10 / 2704 |
| `src/game/cityBuilder` | — | — | 19 / 7758 | — | 19 / 7758 |
| `src/game/cityPlan` | — | — | 18 / 9214 | — | 18 / 9214 |
| `src/game/flight` | 7 / 2697 | 3 / 1661 | — | — | 10 / 4358 |
| `src/game/hullDesign` | — | — | 43 / 11 638 | 2 / 250 | 45 / 11 888 |
| `src/game/rockets` | 1 / 35 | 2 / 1754 | — | — | 3 / 1789 |
| `src/game/swarm` | 1 / 729 | 4 / 1945 | 1 / 288 | — | 6 / 2962 |
| `src/game/traffic` | 26 / 16 088 | 8 / 3855 | — | — | 34 / 19 943 |
| `src/game/zone` | 11 / 3685 | — | — | — | 11 / 3685 |
| `src/ai` | 15 / 9223 | — | — | — | 15 / 9223 |
| `src/data` | 19 / 2256 | 46 / 12 200 | 3 / 848 | 1 / 47 | 69 / 15 351 |
| `src/ui` | 32 / 22 275 | 9 / 4116 | — | — | 41 / 26 391 |
| `src/input` | 4 / 1187 | — | — | — | 4 / 1187 |
| `src/audio` | 5 / 1617 | 2 / 1032 | — | — | 7 / 2649 |
| `src/render` | 42 / 9997 | 19 / 3875 | — | — | 61 / 13 872 |
| `src/vfx` | 3 / 453 | 7 / 4442 | 8 / 635 | — | 18 / 5530 |
| `src/3d (luzem)` | 5 / 1683 | 107 / 51 996 | 8 / 3303 | 1 / 59 | 121 / 57 041 |
| `src/3d/asteroids` | — | 21 / 10 068 | — | — | 21 / 10 068 |
| `src/3d/cargo` | 5 / 1419 | 5 / 1706 | — | — | 10 / 3125 |
| `src/3d/cloak` | — | 4 / 882 | — | — | 4 / 882 |
| `src/3d/comets` | — | 2 / 847 | — | — | 2 / 847 |
| `src/3d/czujniki` | 2 / 392 | 3 / 1551 | — | — | 5 / 1943 |
| `src/3d/damageFx` | — | — | 5 / 2152 | — | 5 / 2152 |
| `src/3d/dust` | — | 2 / 1113 | — | — | 2 / 1113 |
| `src/3d/escapePods` | 2 / 398 | — | — | — | 2 / 398 |
| `src/3d/explosions` | 1 / 42 | 2 / 2323 | — | — | 3 / 2365 |
| `src/3d/fighters` | 1 / 200 | 2 / 734 | — | — | 3 / 934 |
| `src/3d/fog` | — | 2 / 531 | — | — | 2 / 531 |
| `src/3d/fx` | — | 8 / 2738 | — | — | 8 / 2738 |
| `src/3d/gas` | — | 7 / 4484 | — | 1 / 478 | 8 / 4962 |
| `src/3d/gasField` | — | 5 / 2544 | — | — | 5 / 2544 |
| `src/3d/hallGas` | — | — | 6 / 842 | 1 / 164 | 7 / 1006 |
| `src/3d/hallGas3d` | — | — | 5 / 2831 | — | 5 / 2831 |
| `src/3d/haloRing` | — | 40 / 21 479 | — | 1 / 682 | 41 / 22 161 |
| `src/3d/hullBody3D` | — | — | 2 / 843 | — | 2 / 843 |
| `src/3d/hullCity3D` | — | — | 2 / 926 | — | 2 / 926 |
| `src/3d/hullDesign` | — | — | 2 / 2840 | — | 2 / 2840 |
| `src/3d/miasto` | — | — | 2 / 471 | — | 2 / 471 |
| `src/3d/planetGen` | — | 22 / 8776 | 12 / 3759 | — | 34 / 12 535 |
| `src/3d/portBuildings` | 3 / 804 | 20 / 8939 | 2 / 434 | — | 25 / 10 177 |
| `src/3d/portDocks` | — | 1 / 672 | — | — | 1 / 672 |
| `src/3d/reactorBlast` | 1 / 120 | 4 / 1864 | — | — | 5 / 1984 |
| `src/3d/repair` | — | 3 / 966 | — | — | 3 / 966 |
| `src/3d/rockets` | 1 / 35 | 13 / 4959 | — | — | 14 / 4994 |
| `src/3d/sector` | 10 / 3914 | — | — | 1 / 262 | 11 / 4176 |
| `src/3d/shield` | — | 2 / 1471 | — | — | 2 / 1471 |
| `src/3d/ships3d` | — | 24 / 10 851 | — | — | 24 / 10 851 |
| `src/3d/skybake` | — | 6 / 1926 | — | — | 6 / 1926 |
| `src/3d/snopy` | — | 1 / 445 | — | — | 1 / 445 |
| `src/3d/spaceGas` | — | 9 / 2989 | — | — | 9 / 2989 |
| `src/3d/spotterDrone` | 2 / 439 | — | — | — | 2 / 439 |
| `src/3d/swarm` | 1 / 807 | 6 / 2589 | — | — | 7 / 3396 |
| `src/3d/tsl` | — | 14 / 1730 | — | — | 14 / 1730 |
| `src/3d/warBackdrop` | 3 / 1969 | — | — | — | 3 / 1969 |
| `src/3d/warp` | 1 / 23 | 23 / 9850 | 4 / 1884 | — | 28 / 11 757 |
| `src/3d/weapons` | 1 / 297 | 8 / 6064 | — | — | 9 / 6361 |
| `src/3d/woksele` | — | 16 / 10 198 | 3 / 747 | — | 19 / 10 945 |
| `src/3d/zoneFx` | 1 / 287 | 3 / 752 | 1 / 7 | — | 5 / 1046 |
| `(root)` | — | 2 / 771 | — | — | 2 / 771 |
| `src/config` | 1 / 125 | 1 / 12 | — | — | 2 / 137 |
| `src/space` | — | 1 / 522 | — | — | 1 / 522 |
| `src/world` | 1 / 19 | — | — | — | 1 / 19 |
| **Razem** | **327 / 114 271** | **588 / 261 744** | **150 / 52 188** | **9 / 1956** | **1074 / 430 159** |

Rozkład GRA+DEMA wg liczby dem: 1 dem: 97, 2 dem: 48, 3 dem: 43, 4 dem: 36, 5 dem: 11, 6+ dem: 353.

Największe strony dem (pliki `src` w zasięgu): `render-worker-proto.html` 468, `warp-ped.html` 353, `ring-dzielnica.html` 351, `warp-kilwater-gemini.html` 339, `autostrada.html` 327, `wybuchy-webgpu.html` 277, `budowle-portowe.html` 253, `kreator-kadluba-webgpu.html` 253.

## 2. Propozycja trzech grup (decyduje prowadzący)

| Grupa | Pliki | Linie |
|---|---|---|
| ZOSTAJE | 889 | 360 578 |
| PRZENOSIMY PÓŹNIEJ | 128 | 54 462 |
| DO ARCHIWUM | 57 | 15 119 |

ZOSTAJE = GRA+DEMA + TYLKO-DEMA + NIKT (do przejrzenia) + TYLKO-GRA bez zależności od 2D. Pozycje z „?” są wątpliwe.

### ZOSTAJE — 889 plików, 360 578 linii

| Katalog / klasa | Pliki | Linie | Uzasadnienie | Największe pliki |
|---|---|---|---|---|
| `GRA+DEMA` | 588 | 261 744 | GRA+DEMA — biorą go dema | destructorBeams3D.js (4194), hullBodies.js (3854), core3d.js (3656), asteroidMining.js (2977) |
| `TYLKO-DEMA` | 150 | 52 188 | TYLKO-DEMA — biorą go dema | hullComposer.js (2766), hullDesignPipes.js (1857), ksztalty.js (1679), gruntMiasta.js (1465) |
| `src/game/traffic` | 26 | 16 088 | ekonomia ruchu v2 w workerze — jedyna ekonomia, bez zależności od 2D | trafficDirector.js (2183), materializedFlight.js (2027), trafficCore.js (1282), workerBubble.js (1228) |
| `src/render` | 38 | 9533 | szew gra ↔ render, worker renderu, limit klatek — rdzeń obrazu nowej gry (część pól migawki to encje 2D ?) **?** | snapshotPack.js (1638), render.worker.js (1558), zoneFleetMotion.js (697), renderMirror.js (643) |
| `src/3d/sector` | 10 | 3914 | obraz 3D (Core3D, efekty, TSL) — niezależny od rozgrywki 2D poza tym, co czyta z migawki (?) **?** | zoneFleets.js (894), zoneImage.js (841), zoneView.js (434), zoneBakes.js (375) |
| `src/3d/warBackdrop` | 3 | 1969 | obraz 3D (Core3D, efekty, TSL) — niezależny od rozgrywki 2D poza tym, co czyta z migawki (?) **?** | warBackdropSim.js (905), warBackdrop3D.js (550), warBackdropTSL.js (514) |
| `NIKT` | 9 | 1956 | NIKT (martwe? — do sprawdzenia, nie ładuje ani gra, ani demo) **?** | haloRingGLSL.js (682), gasSmokeGame.js (478), zoneViewDev.js (262), hallGasProbe.js (164) |
| `src/data` | 16 | 1944 | tabele danych (broń, kadłuby, układy, napędy) — dane, nie rozgrywka 2D (część opisuje gniazda w pikselach sprite’a ?) **?** | playerHullCatalog.js (390), markets.js (258), shipSystems.js (194), lootGear.js (136) |
| `src/game (luzem)` | 8 | 1728 | kamera, opcje grafiki — obraz / ustawienia (kamera do przepisania pod 3D ?) **?** | cameraDirector.js (447), graphicsQuality.js (321), camera3DRig.js (243), game3D.js (173) |
| `src/audio` | 5 | 1617 | dźwięk — niezależny od 2D | dzwiekiGry.js (660), dzwiekiLogika.js (531), dzwiekiBroni.js (215), dzwiekiSwiata.js (134) |
| `src/3d/cargo` | 5 | 1419 | obraz 3D (Core3D, efekty, TSL) — niezależny od rozgrywki 2D poza tym, co czyta z migawki (?) **?** | portCargo3D.js (610), bayBatch.tsl.js (275), lootContainers3D.js (204), conveyor.tsl.js (178) |
| `src/input` | 4 | 1187 | wejście (akcje, konteksty, pady) — niezależne od 2D | inputActions.js (490), padDevice.js (376), input.js (228), inputContext.js (93) |
| `src/3d/swarm` | 1 | 807 | obraz 3D (Core3D, efekty, TSL) — niezależny od rozgrywki 2D poza tym, co czyta z migawki (?) **?** | swarmBerthPool.js (807) |
| `src/3d/portBuildings` | 3 | 804 | obraz 3D (Core3D, efekty, TSL) — niezależny od rozgrywki 2D poza tym, co czyta z migawki (?) **?** | portDockScene.js (466), buildingChunkSolids.js (266), portDock3D.js (72) |
| `src/3d (luzem)` | 2 | 691 | obraz 3D (Core3D, efekty, TSL) — niezależny od rozgrywki 2D poza tym, co czyta z migawki (?) **?** | trafficWork3D.js (428), portDocks3D.js (263) |
| `src/game (luzem)` | 5 | 523 | drobne narzędzia (losowość obrazu, klucz komórki, krok stały, dźwięki obszarów) — niezależne od 2D (?) **?** | dzwiekiObszarow.js (444), fixedStepCadence.js (32), visualMode.js (23), fxRandomGame.js (15) |
| `src/3d/spotterDrone` | 2 | 439 | obraz 3D (Core3D, efekty, TSL) — niezależny od rozgrywki 2D poza tym, co czyta z migawki (?) **?** | spotterDrone.tsl.js (243), spotterDrones3D.js (196) |
| `src/3d/escapePods` | 2 | 398 | obraz 3D (Core3D, efekty, TSL) — niezależny od rozgrywki 2D poza tym, co czyta z migawki (?) **?** | escapePods3D.js (203), escapePods.tsl.js (195) |
| `src/3d/czujniki` | 2 | 392 | obraz 3D (Core3D, efekty, TSL) — niezależny od rozgrywki 2D poza tym, co czyta z migawki (?) **?** | czujniki3D.js (315), czujnikiLayout.js (77) |
| `src/3d/weapons` | 1 | 297 | obraz 3D (Core3D, efekty, TSL) — niezależny od rozgrywki 2D poza tym, co czyta z migawki (?) **?** | weaponFxCommands.js (297) |
| `src/3d/zoneFx` | 1 | 287 | obraz 3D (Core3D, efekty, TSL) — niezależny od rozgrywki 2D poza tym, co czyta z migawki (?) **?** | zoneFxGame.js (287) |
| `src/3d/fighters` | 1 | 200 | obraz 3D (Core3D, efekty, TSL) — niezależny od rozgrywki 2D poza tym, co czyta z migawki (?) **?** | fighters3D.js (200) |
| `src/config` | 1 | 125 | stałe i jednostki | units.js (125) |
| `src/3d/reactorBlast` | 1 | 120 | obraz 3D (Core3D, efekty, TSL) — niezależny od rozgrywki 2D poza tym, co czyta z migawki (?) **?** | reactorCommands.js (120) |
| `src/3d (luzem)` | 1 | 89 | obraz świata (planety, ring, pas, warp, pył) — obraz 3D, bierze go nowa gra | neaFlyby3D.js (89) |
| `src/3d/explosions` | 1 | 42 | obraz 3D (Core3D, efekty, TSL) — niezależny od rozgrywki 2D poza tym, co czyta z migawki (?) **?** | explosionCommands.js (42) |
| `src/3d/rockets` | 1 | 35 | obraz 3D (Core3D, efekty, TSL) — niezależny od rozgrywki 2D poza tym, co czyta z migawki (?) **?** | rocketFxCommands.js (35) |
| `src/3d/warp` | 1 | 23 | obraz świata (planety, ring, pas, warp, pył) — obraz 3D, bierze go nowa gra | warpTrafficCommands.js (23) |
| `src/world` | 1 | 19 | reszta | world.js (19) |

### PRZENOSIMY PÓŹNIEJ — 128 plików, 54 462 linii

| Katalog / klasa | Pliki | Linie | Uzasadnienie | Największe pliki |
|---|---|---|---|---|
| `src/ui` | 18 | 11 656 | panele UI (stacja, handel, wyposażenie) — miara „działający interfejs”; DOM / kanwa ekranu, w większości niezależne od 2D (?) **?** | hardpointEditor.js (3372), perfHud.js (1700), shipModeWheel.js (1570), zoneOverlay.js (1217) |
| `src/ui` | 14 | 10 619 | HUD / radar / skaner / CIC — miara „interfejs i skaner”; rzut z 2D do przepisania pod kamerę 3D | cockpitUI.js (2773), cicDisplay.js (2466), cicBeltLayer.js (1092), radarRangeOverlay.js (849) |
| `src/ai` | 15 | 9223 | mózgi NPC, szyk floty, myśliwce — potrzebne do walki; dziś liczą w 2D, do przepisania na płaszczyznę 3D (?) **?** | capitalAI.js (2148), fighterAI.js (1921), fleetFormation.js (1221), fleetCoordinator.js (1196) |
| `src/game (luzem)` | 10 | 4356 | most ekonomii i bańka ruchu w grze (statki ruchu jako encje 2D) — część „interfejs / handel”; most zostaje, bańka do przepisania (?) **?** | trafficBridge.js (875), escapePods.js (654), trafficSalvage.js (648), trafficBubble.js (642) |
| `src/game/zone` | 11 | 3685 | strefa międzygwiezdna i mapa gwiezdna — podróż między układami (?) **?** | zoneMode.js (1139), borderGuard.js (494), zoneState.js (484), zoneContact.js (471) |
| `src/game (luzem)` | 11 | 3247 | walka (pociski, rakiety, CIWS, kierowanie ogniem) — miara „walka”; logika do przepisania na 3D, dane i reguły do wzięcia (?) **?** | deathRay.js (773), fireControl.js (685), projectileMechanics.js (430), superweapon.js (424) |
| `src/game/flight` | 7 | 2697 | warp, hipercruise, TRAVEL TO — miara „lot planeta–planeta z warpem” | playerAutopilot.js (686), shipFlightModel.js (646), fighterFlight.js (604), npcFlight.js (298) |
| `src/game (luzem)` | 9 | 1906 | myśliwce (lot i broń już w 3D — wyjątek od 2D) i pilotowanie — do walki w nowej grze (?) **?** | fighterBombs.js (403), fighterClouds.js (319), fighterRenderFrame.js (273), weapons3D.js (271) |
| `src/game (luzem)` | 6 | 1753 | świat (pas, ring, porty, planety, studnie) — miara „planeta–planeta, pas”; logika kolizji / pola w 2D do przeniesienia | worldCommandMenu.js (620), neaFlyby.js (372), portDockWorld.js (304), portCargoFrame.js (248) |
| `src/game (luzem)` | 6 | 1406 | sterowanie bronią i encja okrętu — walka; liczone w 2D, do przepisania (?) **?** | weaponController.js (672), weaponCharge.js (253), shipEntity.js (226), pdBeamFastPath.js (184) |
| `src/game (luzem)` | 4 | 1364 | czujniki, mgła wojny, skaner — miara „skaner” | sensorPicture.js (657), scannerTargeting.js (354), sensorSystem.js (264), sensorUnitAudit.js (89) |
| `src/game (luzem)` | 7 | 950 | systemy okrętu F, tryby, maskowanie, wezwania — walka / skaner; nie w mierze wprost (?) **?** | shipSystem.js (361), shipAlarms.js (136), cloak.js (132), shipModes.js (122) |
| `src/game (luzem)` | 6 | 855 | wyposażenie (fitowanie, zapis loadoutu, magazyn broni) — interfejs; gniazda ze sprite’a 2D (?) **?** | fitPlanner.js (313), weaponInventory.js (173), loadoutSave.js (109), fitStats.js (95) |
| `src/game (luzem)` | 3 | 710 | warp, hipercruise, TRAVEL TO — miara „lot planeta–planeta z warpem” | travelNav.js (261), warpCourse.js (234), supportWarp.js (215) |
| `src/game/rockets` | 1 | 35 | walka (pociski, rakiety, CIWS, kierowanie ogniem) — miara „walka”; logika do przepisania na 3D, dane i reguły do wzięcia (?) **?** | rocketCommandAdapter.js (35) |

### DO ARCHIWUM — 57 plików, 15 119 linii

| Katalog / klasa | Pliki | Linie | Uzasadnienie | Największe pliki |
|---|---|---|---|---|
| `src/game/story` | 20 | 6573 | fabuła i misja piracka — skrypty misji na rozgrywce 2D (baza piratów, K-7 intro) | storyGame.js (1714), pirateBaseAtmosphere.js (1021), mission01.js (624), pirateBaseBodies.js (387) |
| `src/game (luzem)` | 8 | 2085 | kadłuby / wraki / mostki / rdzenie na płaskiej kratownicy belek i masce sprite’a | scrapProcess.js (568), fuelTank.js (367), reactorCoreGame.js (356), hullDamageEvents.js (196) |
| `src/game (luzem)` | 11 | 1693 | holownik, złomowanie, wraki, zdarzenia efektów z kadłubów belek, kolizje NPC 2D | serviceTug.js (620), serviceTugGame.js (303), megafreighterTrain.js (212), reactorFxEvents.js (149) |
| `src/game (luzem)` | 2 | 1194 | fregata zwiadu i dron zwiadowczy — poza miarą, mocno na 2D (?) **?** | scoutBay.js (725), spotterDrone.js (469) |
| `src/game/swarm` | 1 | 729 | logika gry 2D luzem — przegląd modułami (?) **?** | berthTransfer.js (729) |
| `src/game (luzem)` | 3 | 713 | hala K-7 misji 1 i scena „Wojna” (dev) | k7HallSound.js (342), warScene.js (304), k7GateLintels.js (67) |
| `src/3d (luzem)` | 1 | 707 | baza piratów / planetoida misji 1 — treść misji pirackiej | pirateBaseVents3D.js (707) |
| `src/vfx` | 3 | 453 | sprite’y 2D myśliwców / bomb i iskry kolizji kanwy | collisionSparks.js (187), fighterSprite.js (140), fighterBombSprite.js (126) |
| `src/data` | 3 | 312 | dialogi misji pirackiej i bloki migawki bazy piratów | mission01.dialogue.js (131), mission02.dialogue.js (92), cast.js (89) |
| `src/render` | 2 | 299 | szew renderu dla kadłubów belek 2D | mirrorBody.js (205), mirrorBridge.js (94) |
| `src/3d (luzem)` | 1 | 196 | obraz kadłubów belek 2D (skóra ze sprite’a, mapa ran, cień SDF, impostory) — w nowej grze modele z Blendera | hullDamageCommands.js (196) |
| `src/render` | 2 | 165 | dialogi misji pirackiej i bloki migawki bazy piratów | pirateBaseBlock.js (89), pirateVentsBlock.js (76) |

## 2b. Ważne: „GRA+DEMA” zawiera rozgrywkę 2D

`src/3d/core3d.js` sam ładuje 77 plików, w tym 22 z `src/game` / `src/ai`: `simClock.js`, `carrierVelocity.js`, `hullMounts.js`, `hullPower.js`, `hullBodies.js`, `beamBand3D.js`, `hullColdSnapshot.js`, `beamStore3D.js`, `salvage.js`, `towSystem.js`, `beamConstraintSolver3D.js`, `beamBounds3D.js`, `beamActiveRegion3D.js`, `beamBody3D.js`, `beamConnectivity3D.js`, `voxelBody3D.js`, `beamSprite2D.js`, `destructorBeams3D.js`, `cloakLook.js`, `shipLightRuntime.js`, `shipPower.js`, `gameState.js`. Łańcuch: `core3d.js → fx/fxFrame.js → fx/lightGrid.js → game/hullMounts.js → game/hullBodies.js → game/destructorBeams3D.js`. Każde demo z Core3D ładuje więc silnik belek — stąd `hullBodies.js` w 37 demach.

GRA+DEMA w `src/game` + `src/ai`: 116 plików, 56 737 linii. Z nich wyglądające na rozgrywkę 2D (silnik belek, wraki, mostki, rdzenie, holowanie, złom; wzorzec nazw): 24 plików, 21 969 linii — w propozycji liczone jako ZOSTAJE (bo ładują je dema), ale to kandydaci do odcięcia razem ze starą grą po przecięciu łańcucha w `lightGrid.js` **?**

| Plik | Linie | Dem | Przykładowe dema |
|---|---|---|---|
| `src/game/destructorBeams3D.js` | 4194 | 38 | 3d-gaz.html, asteroidy-webgpu.html, autostrada.html |
| `src/game/hullBodies.js` | 3854 | 37 | 3d-gaz.html, asteroidy-webgpu.html, autostrada.html |
| `src/game/shipLightRuntime.js` | 1687 | 34 | 3d-gaz.html, asteroidy-webgpu.html, autostrada.html |
| `src/game/reactorCore.js` | 1550 | 1 | rdzen-webgpu.html |
| `src/game/repairRig.js` | 1070 | 1 | naprawa-webgpu.html |
| `src/game/shipBridge.js` | 1021 | 22 | atlas3d-webgpu.html, autostrada.html, budowle-portowe.html |
| `src/game/worldChannels.js` | 984 | 1 | render-worker-proto.html |
| `src/game/worldBodies.js` | 975 | 1 | render-worker-proto.html |
| `src/game/voxelBody3D.js` | 945 | 38 | 3d-gaz.html, asteroidy-webgpu.html, autostrada.html |
| `src/game/shipBridgeBeams.js` | 740 | 8 | autostrada.html, kreator-kadluba-webgpu.html, miasto-3d.html |
| `src/game/coldWrecks.js` | 668 | 23 | 3d-gaz.html, autostrada.html, budowle-portowe.html |
| `src/game/towSystem.js` | 664 | 37 | 3d-gaz.html, asteroidy-webgpu.html, autostrada.html |
| `src/game/beamBody3D.js` | 486 | 38 | 3d-gaz.html, asteroidy-webgpu.html, autostrada.html |
| `src/game/coreModel.js` | 418 | 4 | kreator-kadluba-webgpu.html, miasto-3d.html, rdzen-webgpu.html |
| `src/game/npcHardpointRuntime.js` | 409 | 9 | 3d-gaz.html, autostrada.html, dok-k7-webgpu.html |
| `src/game/beamBand3D.js` | 394 | 37 | 3d-gaz.html, asteroidy-webgpu.html, autostrada.html |
| `src/game/salvage.js` | 379 | 37 | 3d-gaz.html, asteroidy-webgpu.html, autostrada.html |
| `src/game/hullColdSnapshot.js` | 361 | 37 | 3d-gaz.html, asteroidy-webgpu.html, autostrada.html |
| `src/game/beamStore3D.js` | 251 | 38 | 3d-gaz.html, asteroidy-webgpu.html, autostrada.html |
| `src/game/engineDamage.js` | 202 | 1 | zniszczenia-webgpu.html |
| `src/game/hullFootprint.js` | 195 | 8 | 3d-gaz.html, autostrada.html, dok-k7-webgpu.html |
| `src/game/hullMounts.js` | 184 | 36 | 3d-gaz.html, asteroidy-webgpu.html, autostrada.html |
| `src/game/shipBridgeRuntime.js` | 184 | 8 | autostrada.html, kreator-kadluba-webgpu.html, miasto-3d.html |
| `src/game/hullPower.js` | 154 | 36 | 3d-gaz.html, asteroidy-webgpu.html, autostrada.html |

## 3. index.html — bloki (42 862 linii)

Nagłówki: komentarze `// === X ===`, `// --- X ---` (wcięcie ≤ 4) i trzywierszowe `// ====` / `// X` / `// ====`; wielkie bloki dzielone dodatkowo na funkcjach (`physicsStep`, `bulletsAndCollisionsStep`, `loop`, `render` i in.). Kluczowe funkcje: `physicsStep` 33781–34835 (1055 l.), `bulletsAndCollisionsStep` 31771–32448 (678 l.), `loop` 36461–36705 (245 l.), `render` 37857–39611 (1755 l.), `pumpInput` 28905.

### 3a. Grupy

| Grupa | Linie | Udział | Największe bloki |
|---|---|---|---|
| G1 Szkielet strony: HTML/CSS/DOM, start, importy, mosty window | 2223 | 5.2% | IMPORTY głównego skryptu (375 deklaracji (1023); PREAMBUŁA: <head>, CSS, DOM, skrypty sta (974); Canvas & utils (120); Helpers (POPRAWIONE) (41) |
| G2 Pętla gry i krok fizyki | 4201 | 9.8% | STREFA MIĘDZYGWIEZDNA (etap 1A, 2026-11- (1076); physicsStep — krok fizyki (gracz, NPC, b (1055); SYSTEM OKRĘTU (F) — „specjale F” (src/da (654); KIEROWANIE OGNIEM (src/game/fireControl. (467) |
| G3 Pociski, broń, kolizje pocisków | 3573 | 8.3% | BROŃ W 3D (myśliwce 3D, etap E4 — src/ga (683); bulletsAndCollisionsStep — pętla pociskó (678); CIWS (point-defence) (385); Trafienia wiązek: pomocniki modułowe (be (337) |
| G4 AI NPC, floty, myśliwce, frakcje, rozkazy RTS | 6745 | 15.7% | RTS: ZAZNACZENIE I ROZKAZY (+ nakładki r (1290); MYŚLIWCE Z HANGARÓW NPC (carrier launch) (769); CHMARY MYŚLIWCÓW (653); Pierwszeństwo przy wymijaniu (right-of-w (588) |
| G5 Lot gracza, wejście, systemy okrętu, warp, hipercruise | 3219 | 7.5% | WARP ZAWSZE DO CELU (DECYZJE-2 T1, 2026- (465); AKCJE GRY (docs/PLAN-pad.md § 4, etap 1) (464); HIPERCRUISE (E5 2026-10-21, src/game/fli (461); SKOK GRACZA: CIAŁA, CEL, PRĘDKOŚĆ (demo  (391) |
| G6 Okręt: kadłub, gniazda, mostki, rdzenie, wraki, zniszczenia | 2430 | 5.7% | definicje statków / ram (584); Ship (581); DYM ZGNIOTU (src/game/crushSmoke.js; pro (416); ZIMNE WRAKI (src/game/coldWrecks.js, bri (304) |
| G7 HUD, radar, czujniki, skaner, celownik, nakładki 2D | 4988 | 11.6% | render() — HUD: linie celowania, celowni (807); CZUJNIKI W GRZE (2026-11-11, reguła kont (653); ZBIORCZA LISTA ELEMENTÓW HUD (chowane po (591); KWADRATY IFF (src/ui/iffMarkers.js; proś (563) |
| G8 Menu, opcje, tryby gry, UI stacji i doku | 4393 | 10.2% | ZAŁOGA I KABINY GRACZA (workforce, E16 W (785); Zakładki (526); Station UI (475); - Refit ręczny (ekran) (370) |
| G9 Świat: układ, planety, strefy, pas, komety, wydobycie, strefa międzygwiezdna | 2396 | 5.6% | STRAŻ GRANICZNA (2026-11-25; docs/PLAN-m (581); BITWA W STREFIE (etap 2 strefy międzygwi (557); Strefy (planety/słońce/pas asteroid) (507); MAŁE CIAŁA: Ceres (stolica Unii Pasa), W (255) |
| G10 Ekonomia ruchu v2, bańka, łup, kapsuły, przeładunek, zapis gracza i ekonomii | 2818 | 6.6% | GÓRNICY I ZŁOMIARZE NPC W BAŃCE (E24) —  (581); Holowanie (346); PRZEŁADUNEK W PORTACH (E12, docs/E12-prz (302); BAŃKA RUCHU v2 W GRZE (E6, docs/PLAN-eko (291) |
| G11 Render, kamera, klej modułów 3D | 2783 | 6.5% | render() — moduły 3D, Core3D.render, kop (948); Render (413); Reżyser kadru (src/game/cameraDirector.j (388); Ship sprite (376) |
| G12 Fabuła, misje, sceny i narzędzia dev, dźwięk | 3093 | 7.2% | FABUŁA (src/game/story/) (1072); haki zdarzeń (wołane tylko przy SND ≠ nu (510); SCENA „WOJNA” (DevScene.wojna — src/game (321); Tryb LINIE: masowe spawnowanie wzdluz pr (295) |

### 3b. Wszystkie bloki

| Od | Linie | Blok | Grupa |
|---|---|---|---|
| 1 | 974 | PREAMBUŁA: <head>, CSS, DOM, skrypty startowe, mosty window (do bloku „konsolowe API”) | G1 |
| 975 | 37 | konsolowe API do strojenia rendera (devtools) | G1 |
| 1012 | 1023 | IMPORTY głównego skryptu (375 deklaracji import) i aliasy | G1 |
| 2035 | 120 | Canvas & utils | G1 |
| 2155 | 295 | Tryb LINIE: masowe spawnowanie wzdluz przeciaganej linii (dev/sandbox) | G12 |
| 2450 | 114 | KONTEKST DŹWIĘKU (AudioSys) | G12 |
| 2564 | 99 | Menu: wybór pozycji (klawiatura ↑ ↓ / Enter / Esc, pad — pumpInput) | G8 |
| 2663 | 19 | TYLKO WEBGPU (docs/webgpu/PLAN.md §2, decyzja użytkownika 2026-09-27) | G1 |
| 2682 | 53 | TŁO MENU: Ziemia z ringiem (src/3d/menuBackdrop3D.js) | G8 |
| 2735 | 49 | DŹWIĘK: suwaki menu → OPTIONS.audio (zapis sc_audio) | G8 |
| 2784 | 591 | ZBIORCZA LISTA ELEMENTÓW HUD (chowane pod menu główne) | G7 |
| 3375 | 588 | Pierwszeństwo przy wymijaniu (right-of-way) | G4 |
| 3963 | 113 | FIX SUPPORT AI (Guard vs Engage) | G4 |
| 4076 | 12 | HARDPOINTS: enums | G6 |
| 4088 | 64 | Hardpoint SIZE class (S / M / L / Capital) | G6 |
| 4152 | 2 | definicje broni | G6 |
| 4154 | 584 | definicje statków / ram | G6 |
| 4738 | 581 | Ship | G6 |
| 5319 | 197 | MOSTKI (bridgeRenderPose, utrata mostka) | G6 |
| 5516 | 273 | ZAPIS WYPOSAŻENIA (loadout) | G10 |
| 5789 | 28 | Zoom indicator | G7 |
| 5817 | 9 | Game time (1 min real = 1 h game) | G1 |
| 5826 | 399 | RADAR TAKTYCZNY KOKPITU (src/ui/radar/, 2026-10-07) | G7 |
| 6225 | 150 | World / camera | G11 |
| 6375 | 113 | Kamera statku: postawy nawigacja / walka (src/game/cameraRig.js) | G11 |
| 6488 | 388 | Reżyser kadru (src/game/cameraDirector.js, 2026-10-11): kamera wie, gdzie jest bitwa | G11 |
| 6876 | 376 | Ship sprite | G11 |
| 7252 | 27 | Układ gwiezdny (src/data/starSystems.js) | G9 |
| 7279 | 19 | Słońce, planety i stacje | G9 |
| 7298 | 241 | tryb: REALNY UKLAD SLONECZNY (domyslnie wlaczony) | G9 |
| 7539 | 507 | Strefy (planety/słońce/pas asteroid) | G9 |
| 8046 | 255 | MAŁE CIAŁA: Ceres (stolica Unii Pasa), Westa, Pallas, Hygiea, Psyche, Pluton z Charonem | G9 |
| 8301 | 112 | SQUAD SYSTEM | G4 |
| 8413 | 148 | Missions / Journal | G12 |
| 8561 | 769 | MYŚLIWCE Z HANGARÓW NPC (carrier launch) | G4 |
| 9330 | 323 | WEZWANIA I POWRÓT PRZEZ TUNEL WARPA „NURT” (src/game/supportWarp.js) | G4 |
| 9653 | 135 | HOLOWNIK SERWISOWY (2026-10-08, src/game/serviceTug.js — fazy, serviceTugGame.js — klej): karta „Holownik” w R | G4 |
| 9788 | 524 | PILOTOWANIE MYŚLIWCA PRZEZ GRACZA (prototyp 2026-12-03 — reguła `mysliwce`, „Pilotowanie przez gracza”) | G4 |
| 10312 | 470 | FREGATA ZWIADU (scout) — sterowanie, wieże, nakładki | G4 |
| 10782 | 299 | SILNIKI I ZASILANIE GRACZA, ALARMY, REFLEKTOR | G5 |
| 11081 | 147 | HOLOWNIK: PRZEWÓZ W WARPIE | G4 |
| 11228 | 234 | SPAWN FLOTY I PIRATÓW | G4 |
| 11462 | 67 | DevTools: spawn kadłubów bez szablonu wsparcia | G4 |
| 11529 | 15 | KURSOR GRACZA. Dawne tryby celownika (SINGLE / MULTI / SUB / SELECT, koło pod ŚPM, namiar przytrzymaniem kurso | G5 |
| 11544 | 269 | TRYBY OKRĘTU (src/game/shipModes.js, 2026-10-03): koło pod ŚPM jak kombinezon w Crysis — przytrzymaj ŚPM, wska | G5 |
| 11813 | 157 | PROMIEŃ ŚMIERCI (2026-10-19, src/game/deathRay.js; dane `death_ray` w src/data/weapons.js, obraz WeaponFx.deat | G3 |
| 11970 | 337 | Trafienia wiązek: pomocniki modułowe (bez domknięć i tablic per strzał) | G3 |
| 12307 | 29 | NOWY RDZEŃ STRZELANIA (Obsługuje Gracza i NPC) | G3 |
| 12336 | 683 | BROŃ W 3D (myśliwce 3D, etap E4 — src/game/weapons3D.js, reguła `mysliwce`, „Broń w 3D”) | G3 |
| 13019 | 18 | 1. BAZA DANYCH AI SPACE (Statystyki broni i pocisków) | G4 |
| 13037 | 152 | NOWY HELPER: Uzbrajanie NPC w domyślne bronie na start | G4 |
| 13189 | 131 | HELPER: Tłumacz typów dla AI (AI Space Port) | G4 |
| 13320 | 140 | 2. LOGIKA AI (MÓZGI STATKÓW - "AI SPACE PORT") | G4 |
| 13460 | 321 | SCENA „WOJNA” (DevScene.wojna — src/game/warScene.js, 2026-10-19) | G12 |
| 13781 | 136 | ZASIĘG RADARÓW — PROTOTYP (?radarZasiegi, 2026-11-04; docs/PLAN-zasieg-czujnikow.md, reguła zasieg-czujnikow). | G7 |
| 13917 | 653 | CZUJNIKI W GRZE (2026-11-11, reguła kontakt-czujnikow; plan docs/PLAN-kontakt-czujnikow.md § 7–7b): CZUJKA na  | G7 |
| 14570 | 137 | KOMETY (strumień B, docs/PLAN-pas-realizm.md) | G9 |
| 14707 | 242 | Bullets & effects | G3 |
| 14949 | 475 | Station UI | G8 |
| 15424 | 315 | WYPOSAŻENIE — karty konfiguracji, automat refitu, moduły i części (docs/PLAN-fitowanie.md; decyzje użytkownika | G8 |
| 15739 | 370 | - Refit ręczny (ekran) | G8 |
| 16109 | 526 | Zakładki | G8 |
| 16635 | 296 | KOMPUTER HANDLOWY — kto ile płaci (E23a, docs/PROPOZYCJA-ekonomia-ukladow.md § 9; src/game/tradePartners.js) T | G8 |
| 16931 | 188 | KADRY (workforce, E16 W5 — docs/PROPOZYCJA-workforce.md § 6.3) Obsada portu z mostu (`TrafficV2.getWorkforce`: | G8 |
| 17119 | 785 | ZAŁOGA I KABINY GRACZA (workforce, E16 W6 — docs/PROPOZYCJA-workforce.md § 6, D10, D11; src/game/playerCrew.js | G8 |
| 17904 | 32 | OPUSZCZONE STACJE Stacja bez właściciela nic nie produkuje, ale w magazynach został towar po poprzednich miesz | G8 |
| 17936 | 160 | SALVAGE — odzysk łupu z wraków Dwie ścieżki: cięcie w polu (szybko, bez broni) i holowanie do doku (wolno, ryz | G10 |
| 18096 | 346 | Holowanie | G10 |
| 18442 | 79 | RUCH v2 — src/game/trafficBridge.js. JEDYNA ekonomia gry (od 2026-10-22, E2): gospodarka stacji ×60, przewoźni | G10 |
| 18521 | 76 | STABILIZACJA GOSPODARKI (D17, docs/PROPOZYCJA-ekonomia-ukladow.md § 10.2a) Rozgrzewka świata ruchu v2 (E15: 60 | G10 |
| 18597 | 136 | ZAPIS EKONOMII (E7) — src/game/traffic/economySave.js Magazyny rynków, rejestr pasa (wyrwy), flota frakcji i s | G10 |
| 18733 | 180 | ZAPIS GRACZA (2026-11-07) — src/game/playerSave.js, klucz `game` (tests/playerSave.test.mjs) Pozycja i kurs (o | G10 |
| 18913 | 1076 | STREFA MIĘDZYGWIEZDNA (etap 1A, 2026-11-24; docs/PLAN-mapa-gwiezdna.md § „SPEC wdrożenia w grze”, reguła `stre | G2 |
| 19989 | 557 | BITWA W STREFIE (etap 2 strefy międzygwiezdnej — reguła `strefa-w-grze`, „Etap 2”; SPEC § „Model walki”, P4, P | G9 |
| 20546 | 581 | STRAŻ GRANICZNA (2026-11-25; docs/PLAN-mapa-gwiezdna.md § „Straż graniczna — blokada granicy zamiast ściany”,  | G9 |
| 21127 | 109 | STACJA GRACZA JAKO RYNEK (E7) — pamięć „imperium gracza”, scripts/tests/playerStation.test.mjs Stacja gry (dok | G10 |
| 21236 | 291 | BAŃKA RUCHU v2 W GRZE (E6, docs/PLAN-ekonomia-rynki.md § 3.5) — src/game/trafficBubble.js. Lot statków ruchu l | G10 |
| 21527 | 581 | GÓRNICY I ZŁOMIARZE NPC W BAŃCE (E24) — src/game/trafficSalvage.js. Worker ruchu mówi, kto pracuje (rekordy `T | G10 |
| 22108 | 261 | DŹWIĘKI HALI K-7 (2026-11-11, misja 1: start w doku C-01; reguła `dzwiek`, „Hala K-7”) | G12 |
| 22369 | 140 | DŹWIĘKI OBSZARÓW (reguła `dzwiek`, „Dźwięki obszarów”; tabela src/audio/dzwiekiSwiata.js, reżyser | G12 |
| 22509 | 510 | haki zdarzeń (wołane tylko przy SND ≠ null: zwykła gra albo scena). Zdarzenie poza słyszalnością odpada na | G12 |
| 23019 | 163 | KONTENERY-ŁUP (K1, docs/PROPOZYCJA-kontenery-lup.md) — src/game/lootContainers.js. Zniszczony statek ruchu (en | G8 |
| 23182 | 285 | KAPSUŁY RATUNKOWE (E22, reguła `kapsuly-ratunkowe`) — src/game/escapePods.js (pula, wyrzut, lot, dolot) i src/ | G10 |
| 23467 | 302 | PRZEŁADUNEK W PORTACH (E12, docs/E12-przeladunek.md) — ładownie, rój dronów, taśmociągi przy zadokowanych stat | G10 |
| 23769 | 13 | Input | G5 |
| 23782 | 654 | SYSTEM OKRĘTU (F) — „specjale F” (src/data/shipSystems.js, stan: src/game/shipSystem.js). System kadłuba gracz | G2 |
| 24436 | 18 | TRAVEL TO (src/game/travelNav.js) — podróż do punktu z mapy CIC, menu PPM i skanera. Warp „Nurt” ma kurs ustaw | G5 |
| 24454 | 391 | SKOK GRACZA: CIAŁA, CEL, PRĘDKOŚĆ (demo „Nurt”, user 2026-10-07: planety w skoku i tempo jak w demie) | G5 |
| 24845 | 461 | HIPERCRUISE (E5 2026-10-21, src/game/flight/hypercruise.js; liczby — src/data/driveModes.js): przelot 20–40 ty | G5 |
| 25306 | 465 | WARP ZAWSZE DO CELU (DECYZJE-2 T1, 2026-10-26 — user: „tak robimy [warp do celu]”) | G5 |
| 25771 | 464 | AKCJE GRY (docs/PLAN-pad.md § 4, etap 1) | G5 |
| 26235 | 273 | WEJŚCIE LOTU | G5 |
| 26508 | 106 | FRAKCJE — warstwa własności nałożona na istniejący boolean `friendly`.  `.friendly` siedzi w ~70 miejscach (re | G4 |
| 26614 | 316 | CELE, NAMIERZANIE I SKANER X | G7 |
| 26930 | 1290 | RTS: ZAZNACZENIE I ROZKAZY (+ nakładki rozkazów) | G4 |
| 28220 | 653 | CHMARY MYŚLIWCÓW | G4 |
| 28873 | 221 | WEJŚCIE / PAD (docs/PLAN-pad.md, etap 1) | G5 |
| 29094 | 114 | Side rockets | G3 |
| 29208 | 59 | Fighters | G4 |
| 29267 | 60 | BOMBY LOTNICZE (bombowce, broń fighter_bomb — src/game/fighterBombs.js) | G3 |
| 29327 | 111 | MYŚLIWCE 3D — OBRAZ (etap E2, reguła `mysliwce`, „OBRAZ 3D”) | G11 |
| 29438 | 130 | MYŚLIWCE 3D — HUD I WYBÓR (etap E5, reguła `mysliwce`, „HUD i wybór”) | G7 |
| 29568 | 297 | WYRZUTNIE MYŚLIWCÓW | G4 |
| 29865 | 55 | Rail (Kolejka strzałów gracza) | G3 |
| 29920 | 467 | KIEROWANIE OGNIEM (src/game/fireControl.js, docs/BRIEF-kierowanie-ogniem.md, 2026-10-01)  Gracz dowodzi okręte | G2 |
| 30387 | 385 | CIWS (point-defence) | G3 |
| 30772 | 326 | FLAK — pęknięcie pocisku | G3 |
| 31098 | 71 | RDZEŃ REAKTORA (src/game/reactorCoreGame.js, docs/webgpu/DEMO-RDZEN.md § 7) | G6 |
| 31169 | 15 | ZBIORNIK PALIWA (src/game/fuelTank.js, dane src/data/fuelTanks.js; F14 docs/AUDYT-wybuchy-gaz-2026-10-08.md) | G6 |
| 31184 | 416 | DYM ZGNIOTU (src/game/crushSmoke.js; prośba użytkownika 2026-10-15: „mniejszy dym przy ciężkim zgniocie kadłub | G6 |
| 31600 | 171 | BROŃ W 3D W PĘTLI POCISKÓW (myśliwce 3D, E4 — src/game/weapons3D.js) | G3 |
| 31771 | 678 | bulletsAndCollisionsStep — pętla pocisków i kolizji | G3 |
| 32449 | 417 | NPC movement/shooting | G4 |
| 32866 | 191 | Warp | G5 |
| 33057 | 232 | DEV: TELEPORT | G12 |
| 33289 | 63 | Fizyk | G2 |
| 33352 | 304 | ZIMNE WRAKI (src/game/coldWrecks.js, brief docs/BRIEF-zimne-wraki.md) Uśpiony od dawna wrak, do którego nic si | G6 |
| 33656 | 125 | stan UI stacji, frameInfo | G2 |
| 33781 | 1055 | physicsStep — krok fizyki (gracz, NPC, belki, fabuła) | G2 |
| 34836 | 48 | po physicsStep (pomocniki) | G2 |
| 34884 | 72 | WYDOBYCIE SKAŁ (zadanie 21b) | G9 |
| 34956 | 169 | TORPEDY: TRYB CELOWANIA (jak w World of Warships, 2026-09-30) 8 — tryb torped (ponownie: wąski ↔ szeroki wachl | G3 |
| 35125 | 245 | NAKŁADKI ZWIADU (drawScoutOverlay) | G7 |
| 35370 | 167 | TORPEDY: nakładka i duchy | G3 |
| 35537 | 342 | WYDOBYCIE: tryb i nakładka | G7 |
| 35879 | 115 | KOLIZJE Z RINGIEM I DOKAMI | G6 |
| 35994 | 7 | SPLIT SCREEN STATE (early declaration) | G2 |
| 36001 | 31 | Main loop | G2 |
| 36032 | 429 | AI W KLATKACH BEZ KROKU (etap 0 audytu fizyki, docs/AUDYT-fizyka-worker-2026-10-17.md § 6 E) | G2 |
| 36461 | 246 | loop() — pętla klatki | G2 |
| 36707 | 413 | Render | G11 |
| 37120 | 284 | RZUT HUD (worldToScreen) i pomocniki nakładek | G7 |
| 37404 | 153 | GAZ: pakowanie pola i przeszkód | G11 |
| 37557 | 69 | czujniki, budowa kadłubów NPC na belkach | G6 |
| 37626 | 168 | NAKŁADKI NPC (paski, gniazda dev, sprite myśliwca) | G7 |
| 37794 | 30 | SPLIT SCREEN RENDER | G8 |
| 37824 | 33 | END SPLIT SCREEN RENDER | G8 |
| 37857 | 948 | render() — moduły 3D, Core3D.render, kopia obrazu | G11 |
| 38805 | 807 | render() — HUD: linie celowania, celownik, CIC, znaczniki | G7 |
| 39612 | 32 | po render() (zapis stanu P2) | G8 |
| 39644 | 41 | Helpers (POPRAWIONE) | G1 |
| 39685 | 326 | MINI UI HELPERS (HUD) | G7 |
| 40011 | 1072 | FABUŁA (src/game/story/) | G12 |
| 41083 | 563 | KWADRATY IFF (src/ui/iffMarkers.js; prośba użytkownika 2026-11-20: „wrogowie — czerwona obramówka, kwadraty | G7 |
| 41646 | 160 | SPLIT SCREEN / GAME MODE LOGIC | G8 |
| 41806 | 139 | CONTROLLER SELECTION SYSTEM | G5 |
| 41945 | 49 | NOWA GRA W TRAKCIE GRY (menu pauzy) | G8 |
| 41994 | 279 | GAME MODE BUTTON HANDLERS | G8 |
| 42273 | 118 | END SPLIT SCREEN LOGIC | G8 |
| 42391 | 63 | OPCJE GRAFIKI (src/game/graphicsQuality.js) | G8 |
| 42454 | 43 | Rozdzielczość dynamiczna (src/game/dynamicResolution.js) | G8 |
| 42497 | 235 | Limit klatek (src/render/frameLimiter.js) | G8 |
| 42732 | 27 | KAMERA ZA KURSOREM (src/game/cameraRig.js) | G11 |
| 42759 | 26 | KOP KAMERY PRZY WARPIE (src/game/cameraRig.js: stepCameraRigWarp) | G11 |
| 42785 | 32 | KAMERA W HIPERCRUISIE I WARPIE (obrót kadru kursem w górę — updateCameraHyperRoll, cameraRig.js: stepCameraRig | G11 |
| 42817 | 46 | KADR BITWY (src/game/cameraDirector.js: reżyser kadru) | G11 |

## 4. Testy i skrypty

Klasy: WYŁĄCZNIE-TYLKO-GRA — test odwołuje się (import, pomocnik z `tests/helpers`, tekst pliku) tylko do plików TYLKO-GRA i/lub czyta tekst `index.html`; MIESZANE — do TYLKO-GRA / `index.html` i do innych; WSPÓLNE/DEMA — tylko GRA+DEMA, TYLKO-DEMA, NIKT albo pliki `dema/`; BEZ-ODWOŁAŃ — nie dotyka `src` ani `index.html`.

### Testy (`tests/*.test.mjs`, 684)

- BEZ-ODWOŁAŃ: 2
- WYŁĄCZNIE-TYLKO-GRA: 74
- MIESZANE: 236
- WSPÓLNE/DEMA: 372
- czyta tekst `index.html`: 141

Klasa WYŁĄCZNIE-TYLKO-GRA (74): `aiNeighborSnapshot.test.mjs`*, `aiSpatialGrid.test.mjs`, `bulletSpatialGrid.test.mjs`, `callInSpawnPolicy.test.mjs`, `cameraZoom.test.mjs`*, `canvas2dCulling.test.mjs`*, `capitalAiFlight.test.mjs`, `capitalAiPerformanceGuards.test.mjs`*, `capitalAiTuning.test.mjs`, `cicDisplay.test.mjs`, `cicHudRadar.test.mjs`, `commandOverlay.test.mjs`, `contactMarkersLimit.test.mjs`, `cursorDriveInfo.test.mjs`*, `demaIndex.test.mjs`*, `devPublicShadow.test.mjs`*, `electronLaunch.test.mjs`*, `escapePodTransit.test.mjs`, `escapePods.test.mjs`, `fighterClouds.test.mjs`, `fighterTorpedoHoming.test.mjs`*, `fixedStepCadence.test.mjs`, `fleetAwareness.test.mjs`, `fleetBattle.test.mjs`, `fleetFormation.test.mjs`, `graczNaRynku.test.mjs`*, `hexArmorHudRemoval.test.mjs`*, `hitMarker.test.mjs`, `hudRadarWiring.test.mjs`*, `indexTdz.test.mjs`*, `inputActions.test.mjs`*, `inputContext.test.mjs`, `jednaEkonomia.test.mjs`*, `lineOfFire.test.mjs`, `loadoutSave.test.mjs`, `logicSubstepDecoupling.test.mjs`*, `mirrorBody.test.mjs`, `mirrorBridge.test.mjs`, `npcCommandAvoidance.test.mjs`, `npcCommandPilot.test.mjs`, `npcListPurge.test.mjs`*, `overlayRing.test.mjs`, `padDevice.test.mjs`, `physicsStepOverheads.test.mjs`*, `pirateBaseBlock.test.mjs`*, `renderMirror.test.mjs`, `renderPoses.test.mjs`, `repairBlock.test.mjs`, `rocketThreatGrid.test.mjs`, `rtsFormation.test.mjs`, `scannerSingleBurst.test.mjs`*, `scoutBay.test.mjs`, `scrapPlan.test.mjs`, `serviceTug.test.mjs`, `shipChips.test.mjs`*, `shipModeWheel.test.mjs`*, `shipSystems.test.mjs`, `snapshotPack.test.mjs`, `spotterDrone3D.test.mjs`*, `stabilizer.test.mjs`, `startupNpcSpawn.test.mjs`*, `stationUiLayout.test.mjs`*, `targetingModes.test.mjs`, `trafficBridge.test.mjs`, `trafficBubble.test.mjs`, `trafficSalvage.test.mjs`, `trafficWorkRender.test.mjs`, `ukladProceduralnyOslony.test.mjs`*, `units.test.mjs`, `warBackdrop.test.mjs`, `warScene.test.mjs`*, `worldCommandMenu.test.mjs`, `wreckFields.test.mjs`*, `zoneTransitions.test.mjs`

(* — czyta tekst index.html)

Testy MIESZANE, które czytają index.html: 113; MIESZANE bez index.html: 123.

### Skrypty (`scripts/**/*.{js,mjs}`, 425)

| Rodzaj | WYŁĄCZNIE-TYLKO-GRA | MIESZANE | WSPÓLNE/DEMA | BEZ-ODWOŁAŃ |
|---|---|---|---|---|
| node (bez przeglądarki) | 5 | 20 | 43 | 19 |
| harness / narzędzie dema | 3 | 2 | 25 | 75 |
| inne CDP (przeglądarka) | 20 | 13 | 1 | 13 |
| harness gry (*-gra) | 90 | 54 | 2 | 5 |
| profil bitwy | 2 | 0 | 0 | 0 |
| scripts/tests (npm test) | 2 | 20 | 10 | 1 |

Uwaga: harnessy gry (`*-gra.mjs`) sterują starą grą przez CDP (`index.html` w przeglądarce) — z sensu wszystkie pilnują starej gry, niezależnie od tego, jakie moduły importują (zwykle `scripts/webgpu/wspolne.mjs`, który sięga po `index.html`). Skrypty WYŁĄCZNIE-TYLKO-GRA poza harnessami: `scripts/dym-gry-belki.mjs`, `scripts/dzwieki-elevenlabs.lista-bronie.mjs`, `scripts/dzwieki-elevenlabs.lista.mjs`, `scripts/dzwieki-elevenlabs.mjs`, `scripts/fizyka-kroki.mjs`, `scripts/profil-bitwy-flot.mjs`, `scripts/profil-bitwy.mjs`, `scripts/proxy-batch/gallery.mjs`, `scripts/proxy-batch/lighting.mjs`, `scripts/proxy-batch/precision.mjs`, `scripts/proxy-batch/run.mjs`, `scripts/rozkazy-omijanie-koszt.mjs`, `scripts/szew-symulacji.mjs`, `scripts/tdz-modulu.mjs`, `scripts/tests/convoy.test.mjs`, `scripts/tests/courseRegistry.test.mjs`, `scripts/webgpu/apophis-gra.mjs`, `scripts/webgpu/balastVram.mjs`, `scripts/webgpu/baza-gra.mjs`, `scripts/webgpu/baza-zniszczenie-gra.mjs`, `scripts/webgpu/baza-zwiad-gra.mjs`, `scripts/webgpu/bez-webgpu.mjs`, `scripts/webgpu/celownik-gra.mjs`, `scripts/webgpu/cic-gra.mjs`, `scripts/webgpu/czujniki-gra.mjs`, `scripts/webgpu/czujniki-koszt-gra.mjs`, `scripts/webgpu/dekompresja-gra.mjs`, `scripts/webgpu/doki-portow-gra.mjs`, `scripts/webgpu/dron-stacja-gra.mjs`, `scripts/webgpu/drzenie-gra.mjs`, `scripts/webgpu/dym-gra.mjs`, `scripts/webgpu/dysze-main-gra.mjs`, `scripts/webgpu/dzwieki-gra.mjs`, `scripts/webgpu/dzwieki-obszary-gra.mjs`, `scripts/webgpu/fabula-gra.mjs`, `scripts/webgpu/flota-dryf-gra.mjs`, `scripts/webgpu/formacje-gra.mjs`, `scripts/webgpu/gorace-powietrze.mjs`, `scripts/webgpu/gpu-baza-gra.mjs`, `scripts/webgpu/gpu-zasadzka-gra.mjs`, `scripts/webgpu/grafGry.mjs`, `scripts/webgpu/grafika-gra.mjs`, `scripts/webgpu/hala-dzwieki-gra.mjs`, `scripts/webgpu/hala-start-gra.mjs`, `scripts/webgpu/holowanie-gra.mjs`, `scripts/webgpu/holownik-gra.mjs`, `scripts/webgpu/jowisz-gra.mjs`, `scripts/webgpu/kamera-gra.mjs`, `scripts/webgpu/kapsuly-gra.mjs`, `scripts/webgpu/kontenery-gra.mjs`, `scripts/webgpu/korek-gra.mjs`, `scripts/webgpu/kursor-naped-gra.mjs`, `scripts/webgpu/limit-klatek-gra.mjs`, `scripts/webgpu/male-ciala-gra.mjs`, `scripts/webgpu/maskowanie-gra.mjs`, `scripts/webgpu/menu-czesci.mjs`, `scripts/webgpu/mgla-gra.mjs`, `scripts/webgpu/misja1-trasa-gra.mjs`, `scripts/webgpu/mysliwce-iff-gra.mjs`, `scripts/webgpu/mysliwce-obraz-gra.mjs`, `scripts/webgpu/mysliwce-pilot-gra.mjs`, `scripts/webgpu/mysliwce-zachowanie-gra.mjs`, `scripts/webgpu/napedy-gra.mjs`, `scripts/webgpu/niebo-gra.mjs`, `scripts/webgpu/odrost-gra.mjs`, `scripts/webgpu/ogien-gra.mjs`, `scripts/webgpu/okno-worker.mjs`, `scripts/webgpu/osa-gra.mjs`, `scripts/webgpu/oswietlenie-gra.mjs`, `scripts/webgpu/pamiec.mjs`, `scripts/webgpu/pd-rakiety-gra.mjs`, `scripts/webgpu/planetoida-gra.mjs`, `scripts/webgpu/planety-mapy-gra.mjs`, `scripts/webgpu/planety-noc-gra.mjs`, `scripts/webgpu/podroz-gra.mjs`, `scripts/webgpu/post-kontrola.mjs`, `scripts/webgpu/profil-klatek.mjs`, `scripts/webgpu/promien-gra.mjs`, `scripts/webgpu/przejscia-gra.mjs`, `scripts/webgpu/przeladowania-gra.mjs`, `scripts/webgpu/przestoje-gra.mjs`, `scripts/webgpu/radar-gra.mjs`, `scripts/webgpu/radar-zasiegi-gra.mjs`, `scripts/webgpu/rakiety-auto-gra.mjs`, `scripts/webgpu/rakiety-pierwsza.mjs`, `scripts/webgpu/rakiety-sekwencje.mjs`, `scripts/webgpu/rany-bitwa.mjs`, `scripts/webgpu/rany-gra.mjs`, `scripts/webgpu/render-worker-gra.mjs`, `scripts/webgpu/render-worker-proto.mjs`, `scripts/webgpu/resize-gra.mjs`, `scripts/webgpu/ring-kolizje-gra.mjs`, `scripts/webgpu/rozkazy-omijanie-gra.mjs`, `scripts/webgpu/ruch-banka-gra.mjs`, `scripts/webgpu/ruch-wyglad-gra.mjs`, `scripts/webgpu/rynek-gra.mjs`, `scripts/webgpu/rytm-bitwy.mjs`, `scripts/webgpu/soczewka-gra.mjs`, `scripts/webgpu/spawn-kadlubow.mjs`, `scripts/webgpu/specjale-f-gra.mjs`, `scripts/webgpu/straz-gra.mjs`, `scripts/webgpu/tarcze-gra.mjs`, `scripts/webgpu/travel-gra.mjs`, `scripts/webgpu/tsl-uuid-gra.mjs`, `scripts/webgpu/uklady-gra.mjs`, `scripts/webgpu/vsync-electron.mjs`, `scripts/webgpu/warp-qol-gra.mjs`, `scripts/webgpu/wodowanie-gra.mjs`, `scripts/webgpu/wojna-gra.mjs`, `scripts/webgpu/wraki-omijanie-gra.mjs`, `scripts/webgpu/wyposazenie-gra.mjs`, `scripts/webgpu/wyposazenie-kampania-gra.mjs`, `scripts/webgpu/wystrzal-gra.mjs`, `scripts/webgpu/zasadzka-gra.mjs`, `scripts/webgpu/zasiegi-gra.mjs`, `scripts/webgpu/zasiegi-jednostek-gra.mjs`, `scripts/webgpu/zasilanie-gra.mjs`, `scripts/webgpu/zlomiarze-gra.mjs`, `scripts/webgpu/zlomowanie-gra.mjs`, `scripts/webgpu/znaczniki-wrogow-gra.mjs`, `scripts/webgpu/zniszczenia-gra.mjs`, `scripts/webgpu/zwiad-gra.mjs`.

## 5. Pliki TYLKO-GRA wg katalogów (327 plików, 114 271 linii)

**`src/game (luzem)`** (99, 24 483 l.): trafficBridge.js 875ᴾ, deathRay.js 773ᴾ, scoutBay.js 725ᴬ, fireControl.js 685ᴾ, weaponController.js 672ᴾ, sensorPicture.js 657ᴾ, escapePods.js 654ᴾ, trafficSalvage.js 648ᴾ, trafficBubble.js 642ᴾ, serviceTug.js 620ᴬ, worldCommandMenu.js 620ᴾ, scrapProcess.js 568ᴬ, lootContainers.js 542ᴾ, spotterDrone.js 469ᴬ, cameraDirector.js 447ᶻ, dzwiekiObszarow.js 444ᶻ, projectileMechanics.js 430ᴾ, superweapon.js 424ᴾ, fighterBombs.js 403ᴾ, neaFlyby.js 372ᴾ, fuelTank.js 367ᴬ, shipSystem.js 361ᴾ, reactorCoreGame.js 356ᴬ, scannerTargeting.js 354ᴾ, k7HallSound.js 342ᴬ, graphicsQuality.js 321ᶻ, fighterClouds.js 319ᴾ, fitPlanner.js 313ᴾ, portDockWorld.js 304ᴾ, warScene.js 304ᴬ, serviceTugGame.js 303ᴬ, fighterRenderFrame.js 273ᴾ, tradePartners.js 272ᴾ, weapons3D.js 271ᴾ, flakSystem.js 268ᴾ, sensorSystem.js 264ᴾ, travelNav.js 261ᴾ, weaponCharge.js 253ᴾ, portCargoFrame.js 248ᴾ, camera3DRig.js 243ᶻ, trafficPromotion.js 242ᴾ, warpCourse.js 234ᴾ, shipEntity.js 226ᴾ, supportWarp.js 215ᴾ, megafreighterTrain.js 212ᴬ, escapePodRoutes.js 206ᴾ, workforce.js 205ᴾ, fighterPilot.js 196ᴾ, hullDamageEvents.js 196ᴬ, pdBeamFastPath.js 184ᴾ, game3D.js 173ᶻ, graphicsAutoPreset.js 173ᶻ, weaponInventory.js 173ᴾ, coldWreckView.js 164ᴬ, cameraZoom.js 156ᶻ, scrapPlan.js 155ᴬ, pilotCamera.js 153ᴾ, dynamicResolution.js 151ᶻ, wreckFields.js 151ᴬ, reactorFxEvents.js 149ᴬ, rocketIntercept.js 148ᴾ, ringGasField.js 145ᴾ, fighterLaunch.js 140ᴾ, shipAlarms.js 136ᴾ, cloak.js 132ᴾ, crushSmoke.js 128ᴬ, shieldBreach.js 125ᴾ, shipModes.js 122ᴾ, renderPoses.js 118ᴬ, bulletSpatialGrid.js 116ᴾ, smallScale.js 113ᴾ, loadoutSave.js 109ᴾ, torpedoAim.js 107ᴾ, fitStats.js 95ᴾ, projectileTrajectory.js 93ᴾ, sensorUnitAudit.js 89ᴾ, hardpointService.js 88ᴾ, cloakLooks.js 83ᴾ, bulletStepFilters.js 78ᴾ, shipChips.js 77ᴾ, npcCollisionBody.js 71ᴬ, explosionEvents.js 70ᴬ, stationCapacity.js 70ᴾ, k7GateLintels.js 67ᴬ, cameraShakes.js 64ᶻ, systemEntry.js 64ᴾ, callInSpawnPolicy.js 59ᴾ, gasCover.js 57ᴾ, repairFxEvents.js 49ᴬ, continuousBeam.js 47ᴾ, craftView.js 38ᴾ, sparkEvents.js 37ᴬ, npcListPurge.js 36ᴬ, fixedStepCadence.js 32ᶻ, outOfAction.js 28ᴬ, targetingModes.js 24ᴾ, visualMode.js 23ᶻ, fxRandomGame.js 15ᶻ, spatialCellKey.js 9ᶻ

**`src/game/story`** (20, 6573 l.): storyGame.js 1714ᴬ, pirateBaseAtmosphere.js 1021ᴬ, missions/mission01.js 624ᴬ, pirateBaseBodies.js 387ᴬ, pirateBaseFall.js 348ᴬ, pirateBaseNeck.js 343ᴬ, missions/mission02.js 342ᴬ, pirateBaseWorld.js 313ᴬ, storyRunner.js 257ᴬ, pirateBaseIntegrity.js 206ᴬ, introCamera.js 198ᴬ, dialogue.js 154ᴬ, beltAmbush.js 150ᴬ, pirateBaseFuel.js 101ᴬ, storyNpcControl.js 97ᴬ, shipyardLayout.js 95ᴬ, k7Dock.js 85ᴬ, storyOptions.js 54ᴬ, progression.js 48ᴬ, campaign.js 36ᴬ

**`src/game/flight`** (7, 2697 l.): playerAutopilot.js 686ᴾ, shipFlightModel.js 646ᴾ, fighterFlight.js 604ᴾ, npcFlight.js 298ᴾ, hypercruise.js 221ᴾ, stabilizer.js 180ᴾ, ramBurn.js 62ᴾ

**`src/game/rockets`** (1, 35 l.): rocketCommandAdapter.js 35ᴾ

**`src/game/swarm`** (1, 729 l.): berthTransfer.js 729ᴬ

**`src/game/traffic`** (26, 16 088 l.): trafficDirector.js 2183ᶻ, materializedFlight.js 2027ᶻ, trafficCore.js 1282ᶻ, workerBubble.js 1228ᶻ, portPaths.js 884ᶻ, miningFields.js 801ᶻ, courseRegistry.js 688ᶻ, warDispatcher.js 678ᶻ, travelNetwork.js 655ᶻ, markets.js 636ᶻ, ringRouter.js 587ᶻ, piracy.js 556ᶻ, scrapperFleets.js 546ᶻ, agentFleets.js 533ᶻ, patrols.js 468ᶻ, trafficProtocol.js 444ᶻ, trafficWorld.js 388ᶻ, portControl.js 381ᶻ, tradeSummary.js 239ᶻ, convoy.js 237ᶻ, economySave.js 163ᶻ, escapePodTransit.js 156ᶻ, carrierRoster.js 135ᶻ, dockDetour.js 104ᶻ, bubbleCargo.js 66ᶻ, traffic.worker.js 23ᶻ

**`src/game/zone`** (11, 3685 l.): zoneMode.js 1139ᴾ, borderGuard.js 494ᴾ, zoneState.js 484ᴾ, zoneContact.js 471ᴾ, zoneTransitions.js 262ᴾ, zoneBattle.js 225ᴾ, zoneSave.js 162ᴾ, zoneRules.js 158ᴾ, zoneJumpChoreo.js 147ᴾ, zoneViewFill.js 94ᴾ, zoneFxSpecs.js 49ᴾ

**`src/ai`** (15, 9223 l.): capitalAI.js 2148ᴾ, fighterAI.js 1921ᴾ, fleetFormation.js 1221ᴾ, fleetCoordinator.js 1196ᴾ, aiSpatialGrid.js 470ᴾ, fleetAwareness.js 429ᴾ, staticRoutes.js 357ᴾ, npcCommandPilot.js 294ᴾ, aiWreckIndex.js 270ᴾ, npcShipSystem.js 234ᴾ, aiUtils.js 233ᴾ, capitalAiTuning.js 165ᴾ, aiNeighborKernels.js 152ᴾ, lineOfFire.js 98ᴾ, pointDefenseTargeting.js 35ᴾ

**`src/data`** (19, 2256 l.): playerHullCatalog.js 390ᶻ, markets.js 258ᶻ, shipSystems.js 194ᶻ, lootGear.js 136ᶻ, story/mission01.dialogue.js 131ᴬ, fuelTanks.js 124ᶻ, sensorUnits.js 123ᶻ, fitPresets.js 121ᶻ, shipModules.js 98ᶻ, zone/contactLines.js 96ᶻ, story/mission02.dialogue.js 92ᴬ, story/cast.js 89ᴬ, hullBands.js 88ᶻ, scrapRigs.js 76ᶻ, systemBelts.js 70ᶻ, supportRoster.js 67ᶻ, fleetHulls.js 40ᶻ, chips.js 35ᶻ, playerHullMarket.js 28ᶻ

**`src/ui`** (32, 22 275 l.): hardpointEditor.js 3372ᴾ, cockpitUI.js 2773ᴾ, cicDisplay.js 2466ᴾ, perfHud.js 1700ᴾ, shipModeWheel.js 1570ᴾ, zone/zoneOverlay.js 1217ᴾ, cicBeltLayer.js 1092ᴾ, station/fittingPanel.js 951ᴾ, radarRangeOverlay.js 849ᴾ, commandOverlay.js 770ᴾ, cicTradeLayer.js 566ᴾ, missionTargetMarkers.js 529ᴾ, radar/scanOverlay.js 437ᴾ, storyOverlay.js 428ᴾ, contactMarkers.js 405ᴾ, czujkaView.js 395ᴾ, cicCoverageLayer.js 291ᴾ, devTools.js 285ᴾ, weaponReticle.js 271ᴾ, liveDebug.js 233ᴾ, dzwiekiPanel.js 208ᴾ, targetingReticles.js 199ᴾ, turretPanel.js 186ᴾ, iffMarkers.js 161ᴾ, wreckFieldMarkers.js 149ᴾ, fogHud.js 148ᴾ, zone/zoneLoadingScreen.js 131ᴾ, warpCourseOverlay.js 130ᴾ, cursorChargeRing.js 129ᴾ, hitMarker.js 91ᴾ, hudSystem.js 88ᴾ, planeShapes.js 55ᴾ

**`src/input`** (4, 1187 l.): inputActions.js 490ᶻ, padDevice.js 376ᶻ, input.js 228ᶻ, inputContext.js 93ᶻ

**`src/audio`** (5, 1617 l.): dzwiekiGry.js 660ᶻ, dzwiekiLogika.js 531ᶻ, dzwiekiBroni.js 215ᶻ, dzwiekiSwiata.js 134ᶻ, silnikiObcych.js 77ᶻ

**`src/render`** (42, 9997 l.): snapshotPack.js 1638ᶻ, render.worker.js 1558ᶻ, zoneFleetMotion.js 697ᶻ, renderMirror.js 643ᶻ, renderWorkerHost.js 529ᶻ, snapshotLayout.js 402ᶻ, frameWake.js 312ᶻ, warpWorldMirror.js 279ᶻ, warBackdropPlan.js 214ᶻ, blocks/cloakBlock.js 205ᶻ, mirrorBody.js 205ᴬ, blocks/fighterBlock.js 185ᶻ, blocks/ringBlock.js 175ᶻ, describeEntity.js 173ᶻ, blocks/cargoOpsBlock.js 170ᶻ, miningSync.js 167ᶻ, blocks/repairBlock.js 163ᶻ, tripleBuffer.js 153ᶻ, blocks/warpBlock.js 150ᶻ, framePacer.js 133ᶻ, blocks/hazardBlock.js 125ᶻ, blocks/zoneBlock.js 118ᶻ, blocks/trafficWorkBlock.js 111ᶻ, blocks/portDockBlock.js 110ᶻ, blocks/trafficBlock.js 103ᶻ, overlayRing.js 102ᶻ, blocks/worldBodiesBlock.js 100ᶻ, blocks/lootBlock.js 98ᶻ, blocks/rocketBlock.js 96ᶻ, mirrorBridge.js 94ᴬ, blocks/spotterDroneBlock.js 90ᶻ, blocks/pirateBaseBlock.js 89ᴬ, blocks/escapePodBlock.js 86ᶻ, blocks/warBackdropBlock.js 85ᶻ, zoneScreen.js 81ᶻ, blocks/pirateVentsBlock.js 76ᴬ, blocks/viewBlock.js 61ᶻ, renderBridge.js 59ᶻ, blocks/gasObstBlock.js 47ᶻ, blocks/czujnikiBlock.js 45ᶻ, blocks/spaceGasBlock.js 36ᶻ, frameWake.worker.js 34ᶻ

**`src/vfx`** (3, 453 l.): collisionSparks.js 187ᴬ, fighterSprite.js 140ᴬ, fighterBombSprite.js 126ᴬ

**`src/3d (luzem)`** (5, 1683 l.): pirateBaseVents3D.js 707ᴬ, trafficWork3D.js 428ᶻ, portDocks3D.js 263ᶻ, hullDamageCommands.js 196ᴬ, neaFlyby3D.js 89ᶻ

**`src/3d/cargo`** (5, 1419 l.): portCargo3D.js 610ᶻ, bayBatch.tsl.js 275ᶻ, lootContainers3D.js 204ᶻ, conveyor.tsl.js 178ᶻ, scoutBay3D.js 152ᶻ

**`src/3d/czujniki`** (2, 392 l.): czujniki3D.js 315ᶻ, czujnikiLayout.js 77ᶻ

**`src/3d/escapePods`** (2, 398 l.): escapePods3D.js 203ᶻ, escapePods.tsl.js 195ᶻ

**`src/3d/explosions`** (1, 42 l.): explosionCommands.js 42ᶻ

**`src/3d/fighters`** (1, 200 l.): fighters3D.js 200ᶻ

**`src/3d/portBuildings`** (3, 804 l.): portDockScene.js 466ᶻ, buildingChunkSolids.js 266ᶻ, portDock3D.js 72ᶻ

**`src/3d/reactorBlast`** (1, 120 l.): reactorCommands.js 120ᶻ

**`src/3d/rockets`** (1, 35 l.): rocketFxCommands.js 35ᶻ

**`src/3d/sector`** (10, 3914 l.): zoneFleets.js 894ᶻ, zoneImage.js 841ᶻ, zoneView.js 434ᶻ, zoneBakes.js 375ᶻ, zoneClouds.js 360ᶻ, zoneGas.js 305ᶻ, zoneBackdrop.js 301ᶻ, zoneCloudNoise.js 248ᶻ, zoneBakeStamp.js 81ᶻ, zoneTsl.js 75ᶻ

**`src/3d/spotterDrone`** (2, 439 l.): spotterDrone.tsl.js 243ᶻ, spotterDrones3D.js 196ᶻ

**`src/3d/swarm`** (1, 807 l.): swarmBerthPool.js 807ᶻ

**`src/3d/warBackdrop`** (3, 1969 l.): warBackdropSim.js 905ᶻ, warBackdrop3D.js 550ᶻ, warBackdropTSL.js 514ᶻ

**`src/3d/warp`** (1, 23 l.): warpTrafficCommands.js 23ᶻ

**`src/3d/weapons`** (1, 297 l.): weaponFxCommands.js 297ᶻ

**`src/3d/zoneFx`** (1, 287 l.): zoneFxGame.js 287ᶻ

**`src/config`** (1, 125 l.): units.js 125ᶻ

**`src/world`** (1, 19 l.): world.js 19ᶻ

ᴬ — propozycja DO ARCHIWUM, ᴾ — PRZENOSIMY PÓŹNIEJ, ᶻ — ZOSTAJE.

## 6. Pliki NIKT

`src/3d/gas/gasSmokeGame.js` (478), `src/3d/hallGas/hallGasProbe.js` (164), `src/3d/haloRing/haloRingGLSL.js` (682), `src/3d/sector/zoneViewDev.js` (262), `src/3d/sunShadowMaskGLSL.js` (59), `src/data/trafficHullOutlines.js` (47), `src/game/beamStructureClone.js` (14), `src/game/hullDesign/hullDesignGameHull.js` (130), `src/game/hullDesign/hullDesignWorkRig.js` (120)

## 7. Pełna lista plików

Pełna tabela (plik, linie, R1, liczba dem, do 5 nazw dem, klasa, propozycja) — `spis-grupy.json` (pole `pliki`).
