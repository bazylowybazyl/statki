# Obraz świata w starej grze — jak się go uruchamia i czym karmi; co musi dać nowa strona

Stan: `main` z 2026-12-13, tylko odczyt kodu (bez uruchamiania gry). Odnośniki `plik:linia`.

---

## 0. Najważniejsze w pięciu zdaniach

1. Cały obraz świata (Słońce, planety, ring, pas, niebo, pył, warp) działa BEZ `index.html` już dziś — trzy dema na
   Core3D to robią: `dema/warp-ped.js` (Core3D + planety + trzy ringi + pas + warp „Nurt” + kadłub na belkach, kamera
   z góry), `dema/warp-iso/scena.js` (Core3D + planety + modele z Blendera, kamera izometryczna 40°) i
   `dema/warp-kilwater-gemini/scena.js` (Core3D + planety + ring + modele + nowy warp „kilwater”, izometria).
2. Moduły obrazu czytają stan gry przez fasadę `RenderWorld` (`src/render/renderWorld.js:43-151`). W trybie bez
   workera fasada czyta globale okna (`window.SUN`, `window.planets`, `window.camera`, `window.ship`,
   `window.__interpShipPose`, `window.warp`, `window.OPTIONS`) — dema po prostu je ustawiają.
3. Kolejność startu jest twarda: `Core3D.init` → `await Core3D.ready` → `initPlanets3D` (dokłada stałe światła sceny,
   które wchodzą do klucza KAŻDEGO pipeline'u) → reszta modułów → rejestr rozgrzewki → pierwsza klatka → `warmup.flush`.
4. „Izometria” starej gry to NIE kamera 3D, tylko ŚCIĘCIE macierzy rzutu kamery ortho (`tiltProjection`,
   `src/3d/core3d.js:649`): z działa jak kolejność warstw, a modele mają głębię ściśniętą do cienkiej warstwy
   (`src/3d/ships3d/modelSlabDepth.js:1-36`). Okręt na wysokości z ≠ 0 i wolna kamera perspektywiczna to tu główny koszt.
5. Najkrótsza droga do „Słońce, Ziemia z ringiem, pas, kamera izometryczna nad okrętem”: wziąć szkielet
   `dema/warp-ped.js` (start i klatka) z kamerą z `dema/warp-iso/scena.js`, render na wątku strony (bez workera),
   stan przez globalne `window.*` albo własne źródło `RenderWorld.setSource(...)`. 3–5 dni, nie tygodnie (§ 7).

---

## 1. Element po elemencie: skąd stan, kto inicjalizuje, kto woła co klatkę, demo bez `index.html`

Skróty: **strona** = `index.html` w trybie `off` (render na wątku gry, `?renderWorker=0`); **worker** =
`src/render/render.worker.js` (tryb domyślny gry, `RW_WORKER` — `index.html:36806`).

### 1.1 Core3D + post (`src/3d/core3d.js`)

- **Start:** `Core3D.init(canvas)` jest synchroniczne (scena, kamery, cele), urządzenie GPU powstaje w tle —
  `await Core3D.ready` (`core3d.js:975`, `:1198`). W grze woła je `initHexShips3D` (`src/3d/hexShips3D.js:1258-1259`,
  strona `index.html:2052`, worker `render.worker.js:240`). Przed init: `Core3D.configureQuality({ renderScale, msaa })`
  (MSAA wchodzi w cel sceny tylko przy starcie, `core3d.js:1806`). Przy init czyta z adresu `?izo=` →
  `Core3D.tiltPasses` (`core3d.js:1125`, `tiltPassesFromSearch:205`; domyślnie 40° → true).
- **Co klatkę:** `Core3D.syncCamera(cam)` (`core3d.js:1815`) i `Core3D.render()` (`:2309`) — w grze przez
  `drawHexShips3D` (kopiuje kanwę WebGPU na kanwę 2D w tym samym zadaniu JS), w workerze `Core3D.renderSingle(cam)`
  (`render.worker.js:1293`).
- **Stan:** kamera z argumentu `syncCamera` (`{ x, y, zoom, roll, tilt }` albo `free3d` z `position`, `quaternion`,
  `fov`, `near`, `far`), `RenderWorld.sun` (maska słońca, `core3d.js:2359`), `RenderWorld.splitScreenMode`,
  `RenderWorld.frameNowMs` (zegar efektów), `RenderWorld.pageSearch`, `Core3D.setFogOfWar(świat)` (mgła wojny).
- **Passy** (kolejność): tło → planety → halo → ring-planety → (ringTilt) → warp → kilwater → ortho (gra) → tarcze →
  FG, potem DIST, nakładka, post (bloom, „uber”, ACES). Pass pomijany, gdy nikt go nie zgłosi w klatce
  (`markPlanetLayersActive`, `setShieldLayerActive`, `setKilwaterLayerActive`…).
- **Demo bez `index.html`:** tak — warp-ped, warp-iso, warp-kilwater-gemini, statki-3d nie (własny renderer), plus
  wiele dem obszarów (`dema/niebo-webgpu.js`, `komety-webgpu.js`, `mostki-webgpu.js`, `dok-k7-webgpu.js`…).

### 1.2 Worker renderu (`src/render/`)

- **Start strony:** `createRenderWorkerHost(...)` (`index.html:36818`), wiadomość `init` (`renderWorkerHost.js:262`).
  Worker: podkładki okna, źródło `RenderWorld.setSource(st.players)` (`render.worker.js:88-115`), import modułów,
  `initHexShips3D` + stałe światła `initWorld3D()` (`:240-245`), `await Core3D.ready` (`:266`), potem planety / ringi /
  tło menu / pas z wiadomości z kolejki, efekty porcjami (`:318-387`).
- **Dane jednorazowe (wiadomości):** `planets` (`rwHost.syncPlanets` → `setPlanets`, `render.worker.js:421`),
  `belt` / `beltOp` / `beltOcc` / `beltGiant` (`setBelt:605`), `comets`, `gfx`, `menu`, `prepare`.
- **Co klatkę:** migawka (potrójny bufor, `snapshotLayout.js` + `snapshotPack.js`) — HEAD (kamera, poza gracza,
  zegary, flagi), WORLD (Słońce, warp gracza `WARP_*`, soczewka `WARP_LENS_*`, hipercruise), ENT (encje), bloki
  modułów (`ring`, `warp`, `spaceGas`, `czujniki`…), plus strumień rozkazów (efekty). Klatka workera: `renderPage`
  (`render.worker.js:866-1300`).
- **Dla nowej gry:** worker to dziś ~1,5 tys. linii kleju dopasowanego do STAREJ gry (lustra encji, bloki, kadłuby na
  belkach). Wzór startu i kolejności klatki — tak; wziąć wprost — nie w pierwszym kroku (§ 7).

### 1.3 Planety, Słońce, księżyce, małe ciała (`src/3d/planet3d.assets.js`)

- **Dane:** tablica planet z `buildSystemMap(...)` (`src/data/systemMap.js`; w grze `makeSolarPlanets`,
  `index.html:7347`) — pola `id`, `name`, `x`, `y`, `r`, `orbitRadius`, `angle`, `orbitAU`… oraz obiekt Słońca
  `{ x, y, r, color, corona, seed }` (`index.html:7282`; `r` = 200 tys. j., środek świata 6 mln, 6 mln).
  Planety stoją w miejscu (kąty z ziarna świata `systemMapAngleForSeed`).
- **Start:** `initPlanets3D(planets, SUN, { smallBodies })` — globalna funkcja z importu modułu (strona
  `index.html:14413`, worker `render.worker.js:428`). DOKŁADA STAŁE ŚWIATŁA SCENY (słońce z cieniem, otoczenie) —
  musi iść przed rozgrzewką czegokolwiek (pułapka 34, warp-ped `:959-963`).
- **Co klatkę:** `updatePlanets3D(dt, camNoShake)` (strona `index.html:38155`, worker `:1059`). Kolejność: PO
  `WarpNurt.update` (warp pisze soczewkę świata), PRZED ringiem.
- **Stan przez RenderWorld:** `planets`, `sun`, `camera`, `playerPose` / `ship` (niebo), `frameClock`, `warp`,
  `options`, `pageSearch`; `setSkyZone(id)` (jasność tła wg strefy).
- **Niebo i gwiazdy** siedzą w tym samym module (`StarSystem`) + niebo-sfera `src/3d/sky3D.js` (domyślna od 2026-10-26).
- **Demo:** `dema/planety-webgpu.js` (WŁASNY `WebGPURenderer`, materiały gry), warp-ped / warp-iso / kilwater-gemini
  (Core3D), `dema/niebo-webgpu.js` (Core3D).

### 1.4 Ring „Halo” (Ziemia, Mars, Jowisz)

- **Dwie połowy:** świat ringów gry `new HaloRingWorld({ planets })` (`src/game/haloRingWorld.js`, czysty — bez three
  i `window`; kolider `src/game/haloRingCollision.js`) i obraz `new HaloRingGame({ world, quality })`
  (`src/3d/haloRing/haloRingGame.js`). Strona: `index.html:13375-13379`; worker: `render.worker.js:433-438`.
- **Co klatkę:** `haloWorld.frame({ nowMs, gameDt, frameDt, ship, sun })` (zegar świateł, automat stanowisk K-7,
  lampki) potem `haloRings.update(frameDt, cam /* ze wstrząsem */, { sun, ship, gameDt, quality, splitScreen })`
  (strona `index.html:38171-38183`, worker `:1061-1090`). Ring liczy pozycje względem kamery TEJ klatki (RTE).
- **`ship`** = `{ pos: {x, y}, vel, angle, w, h, dead }` (warp-ped `shipView`, `:164`).
- **Budowa asynchroniczna:** `ring.ready` (wypiek map na GPU, odczyt CPU, plan brył, rozgrzewka); ring Ziemi daje teren
  kolidera dopiero po odczycie map (`setRingTerrain`; worker odsyła mapę stronie, `render.worker.js:440-446`).
- **Demo:** `dema/halo_ring_demo.js` (WŁASNY renderer), warp-ped (Core3D, trzy ringi budowane z góry przez
  `showcaseRing(key)` `:977-983`), warp-kilwater-gemini (Core3D).

### 1.5 Pas asteroid

- **Dwie połowy:** świat pasa `createBeltWorld({ planets, sun, auToWorld, ...opcjeUkładu })`
  (`src/game/beltWorld.js`, czysty) i obraz `createAsteroidBelt({ world })` (`src/3d/asteroids/asteroidBelt.js`).
  Strona: `index.html:14458-14468` (+ `applySmallBodyExclusions`, `setSmallBodyAnchors`, `familyPeaks`).
- **Start:** `await beltWorld.precompute()` (cień pól, ~1 s) i `await belt.initGpu()` (bank skał, ~kilka s, przez
  `Core3D.warmup.run`) — strona `index.html:41378`, worker `render.worker.js:641-643`, warp-ped `:970-976`.
- **Co klatkę:** `beltWorld.frame(dt, paused, punktyUwagi)` (olbrzymy przy kamerze i statkach; w grze
  `stepBeltWorldFrame`, `index.html:38218`) i `asteroidBelt.prepareFrame(world.time, world.frameDt, ship, p2, npcs)`
  (`index.html:38222`, worker `:1096-1099`). Cała praca GPU w kroku `Core3D.fx`.
- **Stan:** świat pasa (pole, sektory cienia, olbrzymy), `ship` / `npcs` do świateł, `RenderWorld.playerPose`.
- **Demo:** `dema/asteroidy-webgpu.js` (WŁASNY renderer — źródło portu), warp-ped (Core3D).

### 1.6 Niebo (`src/3d/sky3D.js`, `src/3d/skybake/`)

- Budowane przez `initPlanets3D` (mgławica, gwiazdy, niebo-sfera), aktualizowane w `updatePlanets3D`; w kamerze 3D
  `syncSky3D(true, …)` w `Core3D.syncCamera` (`core3d.js:1846`). Obrót nieba z drogi statku: `RenderWorld.playerPose`,
  `RenderWorld.cameraLead`, `RenderWorld.frameClock`. Demo: `dema/niebo-webgpu.js`, warp-iso.

### 1.7 Pył kosmiczny (`src/3d/dust/spaceDust3D.js`)

- `SpaceDust3D.init()` (strona `index.html:2141`, worker `:378`), co klatkę `SpaceDust3D.frame(dt, camNoShake,
  cam2, włączony)` (`index.html:38158`, worker `:1109-1112`). Poświata dysz z `EngineFrame` (`src/3d/engineFrame.js`).
  Ma tryb kamery 3D (sześcian wokół oka). Demo bez `index.html`: brak (tylko `dema/render-worker-proto.worker.js`).

### 1.8 Warp (`src/3d/warp/`)

- **Obraz:** sterownik `WarpNurt` (`warpNurt.js`): `WarpNurt.init()` (strona `index.html:2092`, worker `:383`),
  co klatkę `WarpNurt.update(frame)` PRZED planetami (`index.html:38150`, worker `:1035-1054`). Rekord klatki
  `_warpNurtFrame` (`index.html:37828-37852`): `dt`, `cam`, `camShake`, `camFollow`, `ship`, `warp` (obiekt automatu),
  `hyper`, `trafficTime`, `lensAllowed`, `anchorSX/SY` (kotwica kadru z rigu), `lensPhase` (oś β soczewki z
  `stepPlayerWarpLensPhase`, `index.html:36425`). Nowy warp „kilwater” (`src/3d/warp/kilwater/`) jedzie w tym samym
  `WarpNurt.update` + pass `kilwater` w Core3D; `?warp=stary` — dawny obraz (`src/render/warpKilwaterMode.js`).
- **Automat (rozgrywka):** w `index.html` — `engageWarp:33255`, `exitWarp:33008`, `planPlayerWarp:24515`,
  `setTravelTarget:25082`, `stepTravelNav:25151`, `playerTravelWells:24713`; czyste moduły pod spodem:
  `src/game/warpDrive.js` (911 l., bez importów — plan przelotu, zwolnienie przy ciałach, rampa wyjścia, pęd),
  `travelNav.js`, `warpCourse.js`, `warpTraffic.js` (przyloty NPC), `warpShakes.js`, `cameraRig.js` (kop, kadr K1),
  `src/render/warpLensPhase.js`, `src/data/driveModes.js` (prędkości).
- **Demo:** warp-ped (automat przepisany w demie na czystych modułach), warp-iso (fizyka skoku z `warpDrive.js`, bez
  Nurtu), warp-kilwater-gemini (sprzęg `GameWarpLink` w `wejscieGry.js` — mapuje stany automatu na fazy kilwatera).

### 1.9 Mapa gwiezdna (strefa)

- Demo `dema/mapa-gwiezdna.js` — WŁASNY renderer. W grze obraz strefy `src/3d/sector/zoneView.js` na Core3D
  (`Core3D.renderZone`, worker `render.worker.js:351-352`, `renderZonePage:1339`), przejście między układami =
  przeładowanie strony (reguła `uklady-gwiezdne`). Poza minimum pierwszej wersji.

### Tabela zbiorcza

| Element | Skąd stan (RenderWorld / dane) | Start i klatka w `index.html` | Demo bez `index.html` | Koszt wzięcia |
|---|---|---|---|---|
| Core3D + post | kamera z `syncCamera`, `sun`, `frameNowMs`, `pageSearch`, `splitScreenMode` | init przez `initHexShips3D` `:2052`; render w `drawHexShips3D` | warp-ped, warp-iso, kilwater-gemini (Core3D) | mały — brać jak jest |
| Worker renderu | migawka + strumień rozkazów + wiadomości | `createRenderWorkerHost` `:36818`, pakowanie `:37001` | `render-worker-proto` (prototyp) | duży — odłożyć; obraz na wątku strony |
| Planety, Słońce, księżyce | `planets`, `sun`, `camera`, `playerPose` | `initPlanets3D` `:14413`, `updatePlanets3D` `:38155` | warp-ped, warp-iso, kilwater-gemini; planety-webgpu (własny renderer) | mały |
| Niebo | jak planety + `cameraLead`, `frameClock` | w `initPlanets3D` / `updatePlanets3D`; `setSkyZone` `:38152` | niebo-webgpu, warp-iso | mały |
| Ring „Halo” | `HaloRingWorld({ planets })`, `ship`, `sun`, kamera | `:13375-13379`, `haloWorld.frame` `:38171`, `haloRings.update` `:38176` | warp-ped, kilwater-gemini | mały (obraz), średni (kolizje w 3D) |
| Pas asteroid | `beltWorld` (pole, sektory, olbrzymy), `ship`, `npcs` | `:14458-14468`, `precompute`/`initGpu` w `startGame`, `:38218-38222` | warp-ped (Core3D), asteroidy-webgpu (własny) | mały (obraz), średni (wydobycie) |
| Pył | `camNoShake`, `EngineFrame` dysz | `SpaceDust3D.init` `:2141`, `.frame` `:38158` | brak (tylko prototyp workera) | mały |
| Warp (obraz) | `warp` (automat), `hyper`, `ship`, kotwica i β z rigu | `WarpNurt.init` `:2092`, `.update(_warpNurtFrame)` `:38150` | warp-ped (Nurt), kilwater-gemini (kilwater) | średni — trzeba nowego automatu (z czystych modułów) |
| Mapa gwiezdna | blok `zone`, ziarno sektora | blok „STREFA” w `index.html` | mapa-gwiezdna (własny renderer) | duży — później |

---

## 2. Minimum, które nowa strona musi dać, żeby narysować układ z kamerą nad okrętem

Wzór: `dema/warp-ped.js:946-1001` (start) i `:707-746` (klatka) + kamera z `dema/warp-iso/scena.js:314-327, 640, 770-775`.

### 2.1 Dane

1. **Słońce** `SUN = { x: 6e6, y: 6e6, r: SYSTEM_MAP_CONSTANTS.sunRadius, color: { core, mid, rim }, corona: {…},
   seed }` (`index.html:7282-7295`) → `window.SUN`.
2. **Planety** `buildSystemMap(getOutermostBeltEdgeAu(BELT_DEFINITIONS), { planetScale: DEFAULT_PLANET_SCALE,
   sunRadius: SUN.r, angleFor })`, potem `p.x = SUN.x + cos(angle)·orbitRadius` itd. (warp-ped `:280-301`) →
   `window.planets`; `window.WORLD_UNITS_PER_AU = auInWorldUnits` (pas liczy w AU). Ziemia, Mars, Jowisz muszą mieć
   id `earth` / `mars` / `jupiter` (ringi po id — `HALO_RING_PLANETS`).
3. **Kamera** `window.camera = { x, y, zoom, roll: 0, tilt: 40° w rad, targetZoom, minZoom, maxZoom, mode: 'ship' }`
   — ta sama obiektowo, którą podajesz `Core3D.syncCamera` (warp-iso `:326-327`). Dwie wersje w klatce: `camNoShake`
   (planety, niebo, pył, warp) i `cam` ze wstrząsem (ring, kadłuby).
4. **Okręt** `window.ship` (pola jak w grze: `pos`, `vel`, `angle`, `w`, `h`, `dead`) i poza renderu
   `window.__interpShipPose = { x, y, angle }` (niebo, światła pasa, dysze).
5. **Opcje** `window.OPTIONS` (choćby `{ planetQuality: 'high', spaceDust: 'on' }`) — moduły czytają przez
   `RenderWorld.options`; zegar klatki `window.__frameNowMs` (znacznik rAF) dla `Core3D.frameNowMs()`.
6. Zamiast globali można podać obiekt źródła: `RenderWorld.setSource(obj)` z tymi samymi nazwami pól co gettery
   fasady (`renderWorld.js:88-150`) — czyściej, bo nowa strona nie musi zaśmiecać `window`. Worker robi tak samo
   (`render.worker.js:88-115`; reszta pól spada wtedy na globale, bo źródło to prototyp fasady).

### 2.2 Kolejność startu

1. Kanwa `#webgl-layer` (albo własna) + kanwa 2D na HUD; `Core3D.configureQuality(...)`; `Core3D.init(kanwa)`
   (albo `initHexShips3D({ canvas })`, jeśli potrzebne kadłuby na belkach).
2. `await Core3D.ready` (bez WebGPU → komunikat; bez zapasu WebGL).
3. `window.planets = planets; window.initPlanets3D(planets, SUN)` — stałe światła sceny są od teraz w scenie.
4. (opcjonalnie) rozgrzewki modułów okrętów: `Core3D.warmup.run('…', () => prewarmHexShips3D(...))` albo
   `prepareShipModels3D()` / `warmupProxyModels3D()` (modele z Blendera — warp-iso, kilwater-gemini).
5. Ring: `haloWorld = new HaloRingWorld({ planets })`, `haloRings = new HaloRingGame({ world: haloWorld, quality })`;
   ring Ziemi przed pierwszym kadrem przy Ziemi: `haloRings.showcaseRing('earth')` + pętla `haloRings.update(0, cam, …)`
   do `ring.ready` (warp-ped `:977-983`) — inaczej buduje się dopiero, gdy kadr się zbliży (2–3 s).
6. Pas: `beltWorld = createBeltWorld({ planets, sun: SUN, auToWorld })`, `beltWorld.familyPeaks()`,
   `asteroidBelt = createAsteroidBelt({ world: beltWorld })`, `await beltWorld.precompute()`,
   `await Core3D.warmup.run('pas asteroid: start GPU', () => asteroidBelt.initGpu())`.
7. `WarpNurt.init()`, `SpaceDust3D.init()` (każdy moduł z krokiem `Core3D.fx` rejestruje swoją rozgrzewkę sam).
8. Jedna klatka (moduły zgłaszają, co widać), potem `await Core3D.warmup.flush({ timeoutMs })`, dopiero wtedy
   zdjęcie kurtyny i pętla rAF. Gra w workerze robi dodatkowo `prewarmVisibleNow()` w klatce zero.

### 2.3 Klatka (kolejność jak `render()` gry)

```
camNoShake, cam ← rig kamery (cameraRig.js) nad pozą renderu okrętu
Core3D.syncCamera(cam)                       // opcjonalnie — Core3D.render i tak woła syncCamera(activeCam1)
WarpNurt.update(warpFrame)                   // przed planetami (soczewka, smugi gwiazd)
updatePlanets3D(dt, camNoShake)
haloWorld.frame({ nowMs, gameDt, frameDt, ship, sun }); haloRings.update(frameDt, cam, { sun, ship, gameDt, quality })
beltWorld.frame(dt, paused, [kamera, statek]); asteroidBelt.prepareFrame(beltWorld.time, beltWorld.frameDt, ship, null, npcs)
SpaceDust3D.frame(dt, camNoShake, null, true)
(okręty: updateHexShips3D / syncShipModels3D / ProxyModelFrame)
Core3D.render()                               // + kopia kanwy WebGPU na 2D w tym samym zadaniu, jeśli HUD na kanwie 2D
```

### 2.4 Rozgrzewka — co pilnować

- Zasada żelazna 5: 0 pipeline'ów synchronicznych w klatce. Każda nowa siatka / materiał → `Core3D.warmup.add({ name,
  objects, phase: 'loading' })`; kroki `Core3D.addFxStep` z `warm` idą przez rejestr same.
- Stałe światła przed pierwszą kompilacją: `initPlanets3D` (i ewentualne inne stałe światła) PRZED rozgrzewką
  okrętów — warp-ped `:960-963` opisuje skutek odwrotnej kolejności (plazma warpa kompilowana przy pierwszym skoku).
- Sprawdzenie: licznik `createRenderPipeline` bez obietnicy w klatce (wzór `render.worker.js:284-299`) albo
  narzędzia `scripts/webgpu/start-sync-gra.mjs` (dziś na starą stronę — do przepisania na nową).

---

## 3. Założenia 2D / ortho wbudowane w obraz — według kosztu naprawy

Tło: kamera izometryczna starej gry = kamera ortho z góry + ŚCIĘCIE w macierzy rzutu (`tiltProjection`,
`core3d.js:641-660`): punkt na wysokości z leży w kadrze 0,64·z wyżej, ale głębia, światło i fresnel liczą się „jak
z góry”. Wolna kamera = tryb `free3d` (`Core3D.isFreePerspectiveCamera`, `core3d.js:1727`): jedna kamera
perspektywy dla wszystkich passów ze wspólną głębią (`_runScenePass`, `:2452`), bez maski słońca, gorącego powietrza,
DIST i nakładki (`core3d.js:2330-2416`). Ten tryb już działa (kamera fabuły intro K-7, kamery narzędzi `Game3D`,
kamera pilota myśliwca), ale jako „widok na grę 2D”, nie główna kamera.

### Co już działa w kamerze 3D (free3d)

- niebo-sfera (`syncSky3D(true)`), planety z cullingiem stożkiem (`planet3d.assets.js:71-84`, `:1056`), ring (bryły
  ze zwykłym `modelViewMatrix`, wspólna głębia — statek za ringiem / planetą), pył (tryb sześcianu), modele okrętów z
  prawdziwą głębią (`setShipModels3DView(true)`), kwady efektów (billboard do kamery), mgła wojny (`_updateFogUniforms`,
  `core3d.js:2679-2687`), cień słońca jako mapa cienia z warstw 0 i 2 (`core3d.js:2404-2405`), worker (HEAD `CAM_MODE`
  — reguła `render-worker`, „KAMERA 3D W WORKERZE”).

### Mały koszt (dni, lokalnie w module)

| Założenie | Gdzie | Co zrobić |
|---|---|---|
| Planety bez ringu w kamerze z góry leżą 50 000 j. POD płaszczyzną (paralaksa), w izometrii i ringowe — na z = 0 | `planet3d.assets.js:1024` (`visualZ`), `:638` `tiltBodiesOn` | wybrać jedną zasadę dla nowej gry (wszystko na z = 0 jak w izometrii); dziś przełącza `Core3D.tiltPasses` z adresu |
| Słońce: kula ze środkiem pod płaszczyzną, szczyt na z = −400, środek ≥ −245 tys. (limit far kamery ortho) | `planet3d.assets.js:1857-1858`, `:1967-1971` | w wolnej kamerze widać, że Słońce „siedzi pod podłogą” — decyzja (§ pytania) |
| Planeta z ringiem przy pochyleniu ma tarczę R · cos(tilt) (0,77 R), żeby nie wystawała nad ring | `ringPlanetTiltFit`, reguła `planety` | w prawdziwym 3D zbędne (pełna kula + wspólna głębia) — wyłączyć w free3d (już = 1) |
| Pudła kadru i culling z `rolledHalfExtents` (prostokąt na płaszczyźnie) | `src/render/viewRoll.js`, `drawBox.js`, moduły | dla wolnej kamery — stożek widzenia (wzór `isSphereInFreeCamera`) |
| `Core3D.viewZoom` / `zoom` jako jedna liczba px na j. | `core3d.js:1788` | LOD i progi px w perspektywie z odległości (worker robi `zoomAt3d`, `render.worker.js:1001-1005`) |
| Obrót kadru `roll` w skoku / hipercruise | `cameraRig.js`, reguła `kamera` | user już zdecydował: bez obrotu w warpie (etap A kilwatera) — nie przenosić |

### Średni koszt (tygodnie, kilka modułów)

| Założenie | Gdzie | Skutek przy z ≠ 0 / wolnej kamerze |
|---|---|---|
| Głębia modeli ściśnięta do warstwy z: kadłuby [−10,4; −5,3], wieże [−4,6; −0,4]… | `src/3d/ships3d/modelSlabDepth.js:1-36` | dwa okręty na różnych wysokościach rysują się w tej samej warstwie — wyższy może zniknąć pod niższym. Plan `PLAN-lot-wysokosc.md` § 7: przesunąć warstwę o z bytu (kolejność = wysokość). W free3d — prawdziwa głębia już jest |
| „z = kolejność warstw” efektów: pule broni 15, pociski 14, rakiety 44 + h, błyski 90…; obraz przesuwany `tiltLayerShift(z_warstwy − z_obrazu)` | `src/3d/tsl/billboard3D.js`, reguła `webgpu-tsl` „KAMERA POCHYLONA a efekty” | efekt przy okręcie na wysokości z ląduje na płaszczyźnie, nie przy okręcie. Trzeba z ZDARZENIA w rekordach (nośnik `writeCarrier(…, z)`, `BULLET.Z/VZ`) |
| Maska słońca (cienie planet, ringu, kadłubów) liczona w EKRANIE z płaszczyzny gry; w free3d wyłączona | `core3d.js:2332`, `_renderSunShadowMask` `:2177`, `sunShadowMask.js` | w wolnej kamerze brak cienia planety na okrętach i smug; materiały czytają maskę `screenUV` |
| Cień kadłuba = pole odległości SYLWETKI z góry (2D) | `src/3d/hullShadowSdf.js`, `pushShaftHullSdf` | cień okrętu wyżej na okręcie niżej nie istnieje (plan § 7 „później”) |
| Pas: skały gry LEŻĄ POD płaszczyzną (z = −1,45 r), tło w perspektywie w passie tła; znaczek głębi skał kamerą ortho; kolumna pyłu wzdłuż promienia widoku | reguła `pas-asteroid`, `rockLayers.js`, `beltMedium.js`, `volumetrics.js` | okręt schodzący w dół wchodzi w skały bez kolizji; w wolnej kamerze widać „podłogę” skał pod płaszczyzną |
| Ring liczy oko kamery i LOD z kamery perspektywy, a passy ortho dostają poprawkę `uOrthoEyeDz` | `haloRingTSL.js` `haloProjectRel`, reguła `core3d` | w free3d działa (jedna kamera); w izometrii trzeba utrzymać obie gałęzie |
| Warp: soczewka świata, kilwater, ośrodek — tylko kamera z góry jednego gracza (`lensAllowed`), pass kilwater tylko ortho | `index.html:37842`, `core3d.js` pass kilwater | w wolnej kamerze skok bez widowiska |
| Gorące powietrze, DIST (refrakcja tarcz, maskowania, fal), nakładka czujników — wyłączone w free3d | `core3d.js:2379, 2414-2416` | brak refrakcji i HUD-u w świecie w wolnej kamerze |

### Duży koszt (przebudowa)

| Założenie | Gdzie | Skutek |
|---|---|---|
| Skóry kadłubów na belkach, proxy ruchu, wraki = PŁASKIE czworokąty ze sprite'a | `hexShips3D.js`, `hullSkinBatch.js`, `shipProxyBatch3D.js` | w wolnej kamerze widać kartki. Nowa gra i tak idzie na modele / szkielet (`dema/statki-szkielet` — własny renderer, obraz do przeniesienia na Core3D) |
| Fizyka i kolizje świata to przekroje w płaszczyźnie: płyta ringu, olbrzymy pasa (pasmo SDF przy z = 0), studnie | `haloRingCollision.js`, `asteroidBeltGiants.js`, `index.html:34871, 35879` | lot góra / dół potrzebuje kolizji 3D (ring to wstęga ±3000 j. w z, olbrzymy mają 3D SDF — da się) |
| HUD na kanwie 2D rzutowany przez `worldToScreenInto` / `planeShapes.js` (koła = elipsy z cos) | `src/ui/planeShapes.js`, `index.html` | w perspektywie wszystkie rzuty HUD-u od nowa (z macierzy kamery) |
| Worker renderu: kamera, pozy i bloki migawki zbudowane pod grę 2D (lustra kadłubów na belkach) | `src/render/**` | nowa gra potrzebuje własnego, mniejszego szwu (albo wziąć mechanizm bez treści) |

---

## 4. Warp: co jest w `main`, czego brakuje do „planeta–planeta z warpem” w 3D

- **W `main`:** etap A kilwatera (commity 845324a2, a018d453, 8c6c2127): moduł `src/3d/warp/kilwater/` (tafla,
  strugi, wir 3D, drobiny), pass `kilwater` w Core3D, sterownik w `WarpNurt.update`, domyślnie nowy obraz
  (`?warp=stary` — dawny). Kamera bez obrotu w warpie. Stary warp „podniesiony świat” (soczewka `worldLens.js`,
  rejestr kotwic `WARP_LENS_ANCHORS`) dalej w kodzie, czeka na sprzątanie (etap C, `docs/WARP-KILWATER-wdrozenie.md`
  § 7.1, § 10). Przyloty NPC — dalej dawny wygląd (etap B niezrobiony, § 7.3).
- **Automat skoku:** tylko w `index.html` (§ 1.8). Czyste kawałki gotowe do wzięcia: `warpDrive.js` (plan prędkości,
  zwolnienie przy ciałach, rampa wyjścia z pędem, ślizg), `travelNav.js` (odcinki TRAVEL TO), `warpCourse.js`,
  `driveModes.js`, `warpShakes.js`, `cameraRig.js` (kop, kadr K1, `stepCameraRigWarp`), `warpLensPhase.js`.
  warp-ped pokazuje, że automat da się złożyć na tych modułach w ~300 liniach dema (`dema/warp-ped.js:118-124,
  311-690`); warp-kilwater-gemini — sprzęg stanów automatu z obrazem kilwatera (`wejscieGry.js`, `GameWarpLink`).
- **Zależności od starej pętli:** `_warpNurtFrame` (`index.html:37828`) — kotwica kadru z rigu (`cameraRig.nominalX/Y`),
  oś β soczewki (`stepPlayerWarpLensPhase`, `:36425`), `warpTraffic.time`, `lensAllowed`; studnie i strefy
  (`detectZones` `:7689`, `playerTravelWells` `:24713`, `sunWellRadius` w `systemMap.js`); duch kolizji w skoku
  (`updatePlayerWarpGhost`); HUD kursu przy kursorze (`warpCourseOverlay.js`). Soczewka i rejestr kotwic — do
  wyrzucenia (decyzja usera „nie manipulujmy światem gry”), więc nowa gra ich nie potrzebuje.
- **Brakuje w 3D:** (1) automat skoku poza `index.html` (moduł gry: stan `warp`, ładowanie, kop, lot z planu, rampa,
  ślizg, cel), (2) kilwater i ośrodek dla kamery pochylonej są, dla wolnej perspektywy — nie (pass kilwater tylko
  ortho), (3) kadr kamery skoku dla nowej kamery (K1 liczy zoom, nie odległość kamery 3D), (4) wysokość statku
  w skoku (dziś skok w płaszczyźnie — w 3D wystarczy z = 0 w czasie skoku), (5) przyloty NPC kilwaterem (etap B).
- **Minimum pierwszej wersji:** skok z celem na planetę w kamerze izometrycznej = automat z czystych modułów (jak
  warp-ped) + `WarpNurt.update` z kilwaterem; bez soczewki, bez TRAVEL TO wielu odcinków, bez przylotów NPC.

---

## 5. „Fizyka świata” w starym modelu

| Co | Moduł | Czysty (bez `index.html`, three, DOM)? | 2D? | Do samego lotu v1 |
|---|---|---|---|---|
| Ring: płyta podłogi, 4 tranzyty, przerwy Jowisza, doki K-7, pylony | `src/game/haloRingWorld.js` (327 l.), `haloRingCollision.js` (514 l.): `constrainShip`, `pointInSlab`, `rayToSlab`, `blockTunnel`; importuje tylko czyste pliki z `src/3d/haloRing/` (0 importów three) | tak | tak — przekrój w płaszczyźnie; teren Ziemi z odczytu GPU obrazu (`setRingTerrain`) | TAK (inaczej przelot przez ring); w 3D dopiero test z |
| Planety: kolizji nie ma; studnie = strefy (warp × 0,3, blokada startu skoku, objazd TRAVEL TO) | `src/data/systemMap.js` (`planetOrbitRadii`, `sunWellRadius`), `index.html:7689` `detectZones`, `:24713` | dane czyste; strefy w `index.html` | tak (koła) | studnie potrzebne do warpa (zwolnienie, start); kolizja z kulą — nowa (decyzja) |
| Pas: pole skał (deterministyczne, id), cień pól, olbrzymy (SDF 3D w workerach), kolizje TYLKO z olbrzymami, pociski gasną w skale | `src/game/beltWorld.js` (315 l.), `asteroidBeltField.js`, `asteroidBeltGiants.js`, `asteroidGiants.js` + `asteroidGiantBuilder.js` / `asteroidGiantWorker.js` | tak | pole 2D (skały pod płaszczyzną bez kolizji); olbrzymy — pasmo SDF przy z = 0 | pole — TAK (obraz go wymaga); olbrzymy — kolizje opcjonalnie; wydobycie — NIE |
| Wydobycie | `asteroidMining.js`, `asteroidMiningRig.js` | tak, ale kształty z banku GPU obrazu (`attachShapeRadius`) | tak | nie |
| Budowle na belkach (baza piratów, doki) | `src/game/worldBodies.js` (974 l., 1 odwołanie do `window`) | prawie | tak | nie (to nie planety) |

Uwaga do zakresu: `src/game/worldBodies.js` to ciała BUDOWLI (kawałki, kotwice, rozpad), nie planety — planety
żyją w `systemMap.js` + `planet3d.assets.js`.

---

## 6. Skala i precyzja

- Świat 12 mln j. (Słońce w 6 mln, 6 mln), AU = 42 253,52 j., krawędź Kuipera 140 AU. Krok float32 przy 6–10 mln j.
  = 0,5–1 j. — za mało na kadłub (dziesiątki j.) i efekty (piksel przy zoomie 1,5 to ~0,7 j.).
- **Obraz:** `renderer.highPrecision = true` — three składa `modelViewMatrix` w double na CPU. Zasada: duży offset
  w `mesh.position`, dane względem niego (`sceneOriginNearCamera`, `src/3d/sceneOrigin.js`), w grafie TSL
  `modelViewMatrix`, nigdy `positionWorld` ani `cameraViewMatrix · modelWorldMatrix`; pule GPU — `FxPoolOrigin`
  z kernelem przesunięcia; pozycje w pulach CPU — `Float64Array`; siatki pasa i mapy zakotwiczone w wielokrotnościach
  w układzie sceny (reguła `pas-asteroid`). W free3d początek = pozycja kamery perspektywy (`sceneOrigin.js:20-31`).
- **Głębia:** kamera ortho na z = 150 000, near przysuwany do płaszczyzny w passach gry (`orthoGameNear`,
  `core3d.js:617-633`) — inaczej modele „schodkują”. Słońce ogranicza far (środek ≥ −245 tys.).
- **Dla rdzenia fizyki 3D okrętów:** JS liczy w double, więc fizyka w świecie 12 mln j. jest dokładna (silnik belek
  i szkielet: `Float64Array` — `beamStore3D.js:43-89`, `dema/statki-szkielet/fizyka/` 40 × Float64 / 5 × Float32).
  Zasady: (1) stan bytu (pozycja, prędkość) w double; (2) wszystko, co idzie na GPU albo do Float32Array (płyty,
  węzły do obrazu, SAB dla workera renderu), — WZGLĘDEM kotwicy okrętu albo początku przy kamerze, nie bezwzględnie;
  (3) czas na GPU względem bazy (`BAZA_CZASU_S` w `plyty.js:24` — już tak jest); (4) kolizje szkielet–świat liczone
  w lokalnym układzie okrętu; (5) wysokość z jest mała (±kilka tys. j.) — bez problemu we float32.

---

## 7. Najkrótsza droga: „nowa strona pokazuje Słońce, Ziemię z ringiem, pas i kamerę izometryczną nad okrętem”

Brać jak są: Core3D (+ post, rozgrzewka), `planet3d.assets.js` (planety, Słońce, niebo), `HaloRingWorld` +
`HaloRingGame`, `createBeltWorld` + `createAsteroidBelt`, `SpaceDust3D`, `WarpNurt` (+ kilwater), `systemMap.js`,
`cameraRig.js`, modele okrętów z Blendera przez `shipModels3DGame.js` / `ProxyModelFrame` (jak warp-iso). Nie brać na
start: workera renderu, `hexShips3D` (kadłuby na belkach — chyba że szkielet jeszcze nie ma obrazu na Core3D),
soczewki świata, mgły wojny, stacji, K-7 obsługi.

Kroki:

1. **Strona i szkielet startu** (nowy `gra.html` + `src/gra/start.js`): kopia sekwencji `dema/warp-ped.js:946-1001`
   bez kadłuba na belkach i trasy: `Core3D.init` → `ready` → `buildSystemMap` + `SUN` → `initPlanets3D` → ring
   (`showcaseRing('earth')` do `ready`) → pas (`precompute`, `initGpu`) → `WarpNurt.init`, `SpaceDust3D.init` →
   klatka → `warmup.flush` → pętla. Kurtyna ładowania na `flush`.
2. **Adapter stanu** (`src/gra/zrodloRenderu.js`, ~50 linii): obiekt z polami fasady (`sun`, `planets`, `camera`,
   `ship`, `playerPose`, `options`, `warp`, `frameNowMs`, `pageSearch`, `isBrowser`, `viewWidth/Height`,
   `devicePixelRatio`, `layerCanvas`) → `RenderWorld.setSource(obj)` przed importem modułów renderu (część czyta adres
   przy imporcie). Na start wystarczą globale `window.*` jak w demach — adapter to porządek na później.
3. **Okręt i kamera izometryczna:** okręt = model z Blendera (`prepareShipModels3D` + `ProxyModelFrame`, wzór warp-iso)
   z prostym lotem (W/S/A/D — `dema/miasto-lot/lot.js` albo `src/game/flight/`); kamera `{ x, y, zoom, tilt: 40° }`
   z `cameraRig.js` (wyprzedzenie, sprężyna zoomu), `Core3D.syncCamera(cam)`. Start okrętu przy Ziemi poza płytą
   ringu (ring = przeszkoda; `haloWorld` daje `constrainShip`).
4. **Klatka** w kolejności § 2.3 (warp → planety → ring → pas → pył → okręt → `Core3D.render`) + kopia na kanwę 2D
   pod minimalny HUD (albo HUD w DOM nad kanwą WebGPU — prościej, bez kopii).
5. **Kontrola:** licznik pipeline'ów synchronicznych w klatce (wzór `render.worker.js:284-299`) = 0, zrzut przy
   Ziemi, przy pasie, przy Słońcu; czas klatki przy 5120 × 1440.

Szacunek: kroki 1–4 to głównie przeklejenie działających dem (warp-ped 1001 l., warp-iso 1011 l.) w jedną stronę —
3–5 dni pracy agenta. Ryzyka: (a) pas startuje kilka sekund (bank skał) — ekran ładowania; (b) ring Ziemi buduje się
2–3 s i wymaga `Core3D.warmup.now` (robi to `HaloRingGame` sam); (c) w izometrii planety są „bez paralaksy na
płaszczyźnie” — tak user zaakceptował 2026-12-02/03, ale w nowej grze z lotem góra / dół trzeba to potwierdzić.

Następny krok po „pokazuje”: warp planeta–planeta (automat z `warpDrive.js` jak warp-ped + kilwater jak
warp-kilwater-gemini), potem kolizje ringu i olbrzymów, potem wysokość z (`PLAN-lot-wysokosc.md` § 7: warstwa
głębi modeli + z w efektach).

---

## 8. Pytania do prowadzącego (nie zadawane userowi)

1. **Kamera domyślna nowej gry:** zostaje ścięcie macierzy rzutu (stara „izometria” — ortho, tanio, wszystko już
   działa, ale z to kolejność warstw), czy prawdziwa kamera perspektywiczna pod 40° (free3d — wspólna głębia, ale bez
   maski słońca, DIST, kilwatera, nakładki czujników)? To rozstrzyga, ile z § 3 trzeba robić od razu. Rekomendacja:
   na start ścięcie ortho (działa dziś, dema warp-iso / kilwater-gemini), free3d jako „wolna kamera” później.
2. **Słońce i planety w 3D:** zostają pod płaszczyzną / na płaszczyźnie bez kolizji (jak dziś), czy stają się
   bryłami z kolizją (okręt nie wleci w Ziemię)? Rekomendacja: v1 bez kolizji, studnie jak dziś.
3. **Okręty na start:** modele z Blendera bez fizyki (warp-iso), kadłuby na belkach (`hexShips3D`, warp-ped), czy
   szkielet z `dema/statki-szkielet` (własny renderer — obraz trzeba przenieść na Core3D)? Od tego zależy, czy nowa
   strona ładuje `hexShips3D`.
4. **Worker renderu w v1:** czy nowa strona może startować z renderem na wątku strony (prościej, jak dema), a worker
   dojdzie później? Gra 240 Hz zyskała na workerze; bez niego CPU strony dźwiga render.
5. **Ring w nowej grze:** obraz Halo bierzemy, ale hale K-7 z automatem obsługi, dźwiękami i fabułą — też, czy
   na start sam ring z kolizją płyty?
6. **Układ:** v1 tylko Sol (`SOL_SYSTEM`, ręczne ringi), czy od razu `starSystems.js` (układy proceduralne
   z generatorem planet)?
</content>
</invoke>
