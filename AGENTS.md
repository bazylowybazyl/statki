# AGENTS.md — rdzeń zasad dla agentów (HULLFALL)

> Ten plik ładuje się w każdej sesji i w każdym podagencie, więc trzyma tylko to, co dotyczy całej gry. Opisy obszarów (stan, decyzje użytkownika, pułapki, narzędzia) są w `.claude/rules/<obszar>.md` — Claude Code wczytuje regułę sam, gdy czytasz albo edytujesz plik pasujący do jej `paths:`. Pracujesz nad obszarem, a jego reguła jeszcze nie weszła (np. zmiana tylko w `index.html`)? Przeczytaj ją z indeksu na końcu. Rozmiar pilnuje `tests/agentsMd.test.mjs` (limit 40 000 znaków).

HULLFALL to gra o okrętach kapitałowych (gracz prowadzi Atlasa): rozgrywka na Canvas 2D, obraz 3D na three.js r183 (WebGPU, TSL). Pętla gry i klej modułów: `index.html`, moduły w `src/`. Teksty gry i dokumentacja po polsku, pliki w UTF-8.

## Gdzie dopisywać wiedzę

- Opis obszaru (jak działa, decyzje użytkownika, pułapki, jak sprawdzić) → jego reguła w `.claude/rules/`. Nowy obszar = nowa reguła z `paths:` (każdy glob w cudzysłowie — zepsuty YAML ładuje regułę ZAWSZE) + wiersz w indeksie niżej. Do tego pliku dopisuj tylko zasadę przekrojową (dotyczy kodu poza obszarem: „nowa ścieżka X musi wołać Y”) albo zmianę indeksu.
- Reguła opisuje STAN i ZASADY w czasie teraźniejszym. Historia („dawniej…”), wyniki pomiarów i A/B → `docs/` (audyty, plany); w regule zostaje wniosek i odnośnik.
- Odnośnik „§ X” — także „AGENTS.md § X” / „agents.md, pułapka N” w kodzie i w `docs/` sprzed podziału (2026-10-19) — to nagłówek sekcji w jednej z reguł: `grep -rn "## X" .claude/rules`. Pułapki three r183 (1–46) są w regule `webgpu-tsl`, nośnik prędkości — w `pociski`.
- Notatka dla kolejnych agentów w kodzie: komentarz z prefiksem `AGENT:`.

## Pytania do użytkownika — w rozmowie, nie w plikach

- Pytanie albo decyzja, która należy do użytkownika, trafia do ROZMOWY z nim: krótko, z rekomendacją. Raport, `docs/`, reguła, komentarz ani notatka nie są miejscem na pytanie — w plikach zostaje zapis decyzji podjętych i kopia pytań już zadanych w rozmowie.
- Pyta ta sesja, z którą użytkownik rozmawia. Podagent i etap workflow oddają pytania w wyniku dla zlecającego (osobna lista, nie tylko plik raportu), a zlecający przepisuje je do rozmowy; co rozstrzyga sam — mówi o tym jednym zdaniem. Sesja poboczna, z którą użytkownik pracuje wprost, pyta jego u siebie.

## Zasady żelazne

1. Rozgrywka (fizyka, kolizje, obrażenia, wejście, AI) liczy się w 2D i jest źródłem prawdy. 3D to wyłącznie obraz: model, kamera 3D ani ścieżka rysowania (np. czy pocisk rysuje `WeaponFx`) nie zmieniają wyniku gry. Wyjątek (decyzja użytkownika): myśliwce i ich bomby / torpedy latają w 3D (`z`, `vz`, pas trafień kadłuba — reguła `mysliwce`); okręty zostają płaskie.
2. Jeden renderer: `Core3D` (`src/3d/core3d.js`, `WebGPURenderer` z `three/webgpu`). Żadnych innych `WebGPURenderer` / `WebGLRenderer`, urządzeń GPU, kanw 3D, composerów ani drugiego bloomu — post i bloom są jedne, w Core3D (strażnik `tests/overlayContextMerge.test.mjs`).
3. Tylko TSL (`three/tsl`): bez GLSL, `ShaderMaterial` / `RawShaderMaterial`, `onBeforeCompile`, `EffectComposer` i API WebGL (strażnik `tests/graBezGlsl.test.mjs`). `wgslFn` tylko dla wyizolowanej czystej funkcji, z uzasadnieniem w commicie. Przed pisaniem materiału — pułapki three r183 / TSL / WGSL (reguła `webgpu-tsl`).
4. Graf węzłów RAZ na moduł / rodzaj / wariant (budowa NodeBuildera kosztuje ~1–12 ms CPU); obiekty dostają lekkie materiały na wspólnych węzłach, wartości per obiekt w `material.uniforms` (`{ value }`), w buforach storage ze slotem albo w atrybutach instancji. Bez `defines` / `needsUpdate` w biegu (każda kombinacja = nowy pipeline) i bez przełączania `light.visible` (gaś `intensity = 0`).
5. Zero pipeline'ów kompilowanych synchronicznie w klatce gry: każdy nowy materiał, siatka i kernel compute idzie do rozgrzewki (`Core3D.warmup`, krok `Core3D.addFxStep` z `warm`). Narzędzia gry liczą pipeline'y synchroniczne — ma być 0.
6. Render domyślnie w Web Workerze: moduły renderu nie czytają `window`, `GameState` ani DOM — stan gry przez fasadę `RenderWorld`, zdarzenia gry przez rekordy strumienia rozkazów i migawkę (strażnik `tests/szewRenderu.test.mjs`; sufit podnosi się tylko z powodem w linii sufitu, liczby: `node scripts/webgpu/szewRenderu.mjs`). Reguła `render-worker`.
7. Bez alokacji w gorących pętlach (render, kolizje, AI, efekty): pule, bufory, tablice typowane, `Math.sqrt` zamiast `Math.hypot`.
8. Krok fizyki `PHYS_HZ` = 60 Hz (`?physHz=120` — A/B). Stałe „na krok” tylko przez `stepDecay120` / `ticksAt120` (`src/game/stepDecay.js`) — inaczej zmiana kroku zmienia grę.
9. Losowość obrazu i wizualiów: `fxRandom` (moduły renderu) / `fxRandomGame` (wątek gry), nigdy `Math.random` — to sekwencja rozgrywki (strażnik `tests/wizualiaFxRandom.test.mjs`).
10. Bez nowych frameworków i bundlerów (Vite zostaje). Nie kopiuj do `public/` plików, które `index.html` ładuje z roota — Vite w dev podaje `public/` przed rootem (strażnik `tests/devPublicShadow.test.mjs`).

## Mapa repozytorium

- `index.html` — pętla gry i warstwa 2D Canvas (sterowanie, fizyka, strzały, HUD, UI) oraz klej modułów w blokach z nazwami („FABUŁA”, „KIEROWANIE OGNIEM”, „WEJŚCIE / PAD”, „OPCJE GRAFIKI”…) — plik duży, bloki znajduj grepem.
- `src/game/` — logika gry (moduły czyste: bez three i DOM, gdzie się da), `src/game/story/` — fabuła i baza piratów; `src/ai/` — mózgi NPC, szyk floty, myśliwce; `src/data/` — tabele (bronie, kadłuby, systemy, eskadry…); `src/ui/` — kokpit, radar, CIC, panele stacji; `src/input/` — akcje, konteksty, pady.
- `src/3d/` — obraz: `core3d.js` (renderer, passy, post, kroki efektów), `tsl/` (wspólne pomocniki TSL), moduły obszarów (`asteroids/`, `haloRing/`, `explosions/` + `gas/`, `shield/`, `weapons/`, `rockets/`, `warp/`, `ships3d/`, `cloak/`…), `planet3d.assets.js` (planety i słońce); `src/vfx/` — rekordy wieżyczek, rozpad stacji, sprite'y efektów.
- `src/render/` — szew gra ↔ render: migawka klatki, strumień rozkazów, sloty encji, worker renderu.
- `scripts/` — narzędzia i pomiary (`scripts/webgpu/*-gra.mjs` — harness w prawdziwej grze), `tests/` — testy `node:test`, `dema/` — dema WebGPU, `docs/` — plany, audyty, opisy portów, `assets/` — grafika, modele, CSS.
- `electron/`, `package.json` — paczka Electrona i wydanie (reguła `electron-wydanie`).
- Silnika heksów nie ma: kadłuby, wraki, budowle, mostki i rdzenie są na silniku belek (`src/game/hullBodies.js`, reguła `kadluby-belki`); strażnik `tests/graBezHeksow.test.mjs`.

## Klatka gry w skrócie

1. `loop()`: wejście (`pumpInput` — jedyny odczyt padów, raz na klatkę), kroki fizyki 60 Hz (`physicsStep`: gracz i NPC, `HullBodies.step`, pociski i kolizje, rakiety, fabuła), potem `render(alpha, frameDt)`.
2. `render()`: aktualizacja modułów 3D (warp, planety, pył, ringi, stacje, świat, kadłuby `updateHexShips3D`, modele, tarcze, pas…), `Core3D.render()` i kopia obrazu 3D na kanwę 2D w tym samym zadaniu JS (po `await` kanwa WebGPU bywa pusta), na końcu HUD i nakładki 2D.
3. Domyślnie `Core3D` działa w workerze (`src/render/render.worker.js`) i rysuje grę z luster migawki, a strona składa bitmapę z nakładkami tej samej klatki (`?renderWorker=0` — tryb `off` na wątku gry). Nowy moduł 3D wołany w `render()` dostaje gałąź `RW_WORKER`: pomiń albo przenieś do workera z blokiem migawki.
4. Passy Core3D (wszystkie do `composerTarget`): tło → planety → halo → ring-planety → warp → ortho (płaszczyzna gry) → tarcze → FG, potem post (bloom, „uber”, ACES, sRGB). Nie wracaj do osobnych finalnych passów (`drawPlanets3D` itp.).

## Haki przekrojowe: dodajesz X → musisz też Y

Obowiązują w każdym obszarze — tu najczęściej psuje się grę „obok”.

**Obraz i render**
- Nowe stałe światło sceny → w scenie przed pierwszą kompilacją (strona przy starcie, worker w init przed urządzeniem — jak `initWorld3D()`), gaszone `intensity = 0`; zestaw świateł jest w kluczu każdego materiału, światło dodane później przebudowuje wszystko rozgrzane (reguła `webgpu-tsl`, „Rozgrzewka pipeline'ów”).
- Nowy materiał, siatka albo pula → rejestr rozgrzewki `Core3D.warmup.add({ name, objects, phase })` (`'loading'` — pula tworzona na ekranie ładowania, `'after'` — rzeczy, których pierwsza klatka gry nie rysuje; `shadow: true` — siatki z `castShadow`; siatki instancjonowane z `variant: WARIANT_INSTANCJI`). Każde `compileAsync` na celu przez `compileAsyncNaCelu` (`src/3d/rozgrzewka.js`).
- Nowy efekt GPU → krok `Core3D.addFxStep({ name, spawn, lights, update, warm })` (compute raz na klatkę, przed passami); pula GPU rejestruje się w `FxPoolOrigin` z kernelem przesunięcia; światła przez `Core3D.fx.lights` / `ctx.grid`, refrakcja przez `Core3D.fxDistortion()` albo warstwę DIST. Nie własne `renderer.compute` w pętli gry, cele ani passy.
- Pole gazu albo pyłu, które reaguje na silniki → obie listy klatki `EngineFrame` (`src/3d/engineFrame.js`): gromady MAIN i dysze SIDE z ciągiem (`side`, `sd*` — moc z automatu dyszy, impulsy); kadłub w polu gazu (komórki stałe, pas wokół kadłuba) → obrys z maski `hullFootprint`, nie prostokąt maski (pas — pole odległości od obrysu, wzór `hullShellFieldCpu` w `spaceGasSim.js`).
- Krok `Core3D.fx`, który przestawia siatkę albo grupę (pozycja, skala, początek pul) → sam woła na niej `updateMatrixWorld()`: Core3D liczy macierze sceny RAZ na klatkę, PRZED krokami efektów (`_syncSceneMatrices`), więc bez tego rysunek tej klatki idzie z macierzą poprzedniej (reguła `core3d`, „MACIERZE PRZED KROKAMI”; wzór — gaz, reguła `gaz-przestrzeni`, „MACIERZE W KROKU”).
- Nowe zdarzenie efektu z gry → nowy typ rekordu strumienia rozkazów (`src/render/renderCommands.js` + dekoder + test kodowania), nie wywołanie modułu renderu (`WeaponFx`, `RocketEffects`…). Wybuch z gry → `GameBlasts.blast`; mapa ran → `HullDamageEvents` (+ `setSource` / `clearSource`); strzał z wieży → odrzut liczy gra (`Turret2D.recoilForShot`).
- Nowe pole encji czytane przez moduł renderu z luster → cały łańcuch: `snapshotLayout` (na końcu ENT), `_packEntity`, `applyEntityPage`, konstruktor `MirrorEntity`, test — inaczej obraz w workerze różni się od `off`.
- Moduł renderu potrzebuje stanu gry → getter w `RenderWorld` (`src/render/renderWorld.js`), nie `window.<zmienna>`; kanwy i obrazy przez `src/3d/canvas2d.js`, praca w tle i klatka przez `src/3d/harmonogram.js`.
- Rzecz rysowana przy obcym okręcie po stronie gry → poza z `bridgeRenderPose` (interpolowana), nie `npc.x / y`.
- Światło albo efekt przypięty do statku gracza w module renderu → poza renderu `RenderWorld.playerPose` (ta sama co kadłub), nie poza encji z końca kroku fizyki — przy 240 Hz obrazu jechałaby piłą (1 − α) · v / 60 wobec kadłuba (reguła `pas-asteroid`, „POZA ŚWIATEŁ”).
- Obiekt na warstwach planet (3), halo (5), ring-planet (6) albo tarcz (7) → zgłaszaj co klatkę (`Core3D.markPlanetLayersActive` / `setShieldLayerActive`), inaczej pass się pominie.
- Rzecz w 3D, która ma leżeć NAD mgłą wojny (HUD w świecie: kontakty, czujka, granice) → warstwa NAKŁADKI `FX_OVERLAY_LAYER` (11, bez bloomu), zgłoszenie z kroku `Core3D.fx` — `Core3D.setOverlayLayerActive(true)` (reguła `core3d`); nie pass gry (mgła w „uber” przygasza wszystko pod sobą).
- Rysunek do celu sceny (`composerTarget`) w haku passa albo odczyt jego tekstury przed postem → reguła `core3d` („Czyszczenie w passie”): cel czyści pierwszy render passa, a MSAA rozwiązuje tylko ostatni pass sceny renderu.
- Pozycje świata (5–10 mln j.) nie trafiają do shadera we float32: duży offset w `mesh.position` (three składa `modelViewMatrix` w double), dane względem niego (`sceneOriginNearCamera`), w grafie `modelViewMatrix` — nie `positionWorld` ani ręczne `cameraViewMatrix.mul(modelWorldMatrix)`; pozycje w pulach CPU — `Float64Array`.
- Układ gra → scena / silnik belek: `X = x`, `Y = −y`, `θ = −(kąt + obrót sprite'a)`; kotwica statku = środek sprite'a.
- Materiał oświetlany słońcem w płaszczyźnie gry → człon słońca × `sunVisibility()`, otoczenie × `sunFill(vis)` (`src/3d/sunShadowMask.js`); powierzchnia w passie gry z zapisem głębi → hak ośrodka pasa `hullVolume`.
- Rzecz rysowana przy kadłubie (efekt, światło, model) gaśnie z maskowaniem (`cloakVisAtWorld` / `entityCloakVisAt`); rzecz przypięta do sprite'a okrętu (lampa, emiter) → zestaw mocowań `createHullMountSet` / `bindHullMount` / `refreshHullMountSet` (gaśnie z komórką kadłuba pod sobą i w części bez prądu z komory reaktora — `refreshHullMountSet(set, hull, byt)`, `hullPower.js`; jasność × kanały zasilania okrętu — `entityPowerLightGain`). Emiter warstwy FG przy rzeczy stojącej w hali K-7 / zatoce → `RoofCover.covers(x, y)` (`src/3d/roofCover.js`: zamknięty dach zasłania kadłub, billboardów FG nie).
- Nowy kadłub ruchu v2 → model w `src/data/trafficHullModels.js`, maska i znaczniki z rzutu modelu (reguła `ruch-banka`, „Obraz”); nowy atrybut geometrii modeli → też partia proxy (`proxyModelBatch3D.js`).
- Nowa rzecz świata w 3D (budowla, obiekt przy ciele, encja z własnym obrazem) → w skoku gracza przez rejestr kotwic soczewki (`WARP_LENS_ANCHORS` — przypięta do ciała, `warpLensExtraBody` — z własnym miejscem; reguła `warp`, „REJESTR KOTWIC SOCZEWKI”), rysowana pod statkiem (z ≤ −400 albo tło), ukryta mgłą wojny; inaczej w skoku zostaje na prawdziwym miejscu i mija kadr w jednej klatce.
- Animacja w module renderu (efekt, odłamki, migotanie, czas materiału) → czas klatki `Core3D.frameNowMs()` (znacznik rAF klatki strony; w workerze z migawki), nie `performance.now()` w chwili rysowania — ten idzie po fizyce i efekty szarpią co krok względem kadłubów.
- Moduł renderu z CZASEM GRY od strony (krok symulacji, ruch cząstek, zanik) → przyrost zegara strony od ostatniej PRZETWORZONEJ strony (`SimClock` / zegar w wejściu — wzór `warpFxDt`, gaz: `SPACE_GAS_IN.renderTime`), nie dt jednej strony: worker pomija strony i ich czas przepadał; symulacja w krokach fizyki — numer kroku z całkowitego licznika (`physicsTickId` + `PHYS_HZ`, gaz: `SPACE_GAS_IN.physTick`), nie `floor` z sumy `SimClock.sim` (suma 1/60 dryfuje — po ~2 h krok o jeden za mało), obraz w chwili `SimClock.render` (reguła `gaz-przestrzeni`).
- Emiter ma świecić → luminancja > 1 (HDR, próg bloomu ~0,9), zwykłe powierzchnie pod progiem; efekty z dem wchodzą 1:1, bez kolan i mnożników bloomu. W shaderach efektów bez `pow()` z ujemną podstawą, varyingi z clampem — NaN w buforze HalfFloat rozlewa bloom na cały ekran.
- Pętla w budżecie czasu klatki (wypiek, rozbieg, budowa porcjami — render i gra) → co najmniej jeden krok na klatkę, zegar sprawdzany PO kroku (`n === 0 || now() - t0 < budżet`; wzór `src/game/worldBodies.js`), zegar budżetu wstrzykiwany do testów — przy zagłodzonym wątku budżet minie przed pierwszym krokiem i praca stoi w każdej klatce.
- Wiele obiektów jednego rodzaju → partia (jeden rysunek, dane per obiekt w buforze storage ze slotem): każdy rysunek to ~15–25 µs CPU w three r183. Bufor zmieniany częściowo → zakresy przez `src/3d/zakresyWysylki.js`, nie `DynamicDrawUsage` (w WebGPU = pełna wysyłka przy każdym renderze); wiele zakresów jednego bufora na klatkę → `scalZakresy` raz na klatkę po zapisach (three wysyła każdy zakres osobnym `writeBuffer`).
- Przezroczysty `DoubleSide` → `forceSinglePass: true` (inaczej dwa rysunki i inna kolejność mieszania).
- Pole symulacji zmieniane drobnymi przyrostami w teksturze połówkowej → zapis przez `sroundF16` (`src/3d/tsl/zapisF16.js`; zapis f32 → f16 obcina ku zeru).
- HUD rzutuje przez `View3D` (`worldToScreen` / `screenToWorld`), nie przez `camera.zoom`; px bufora na j. świata = zoom · `Core3D.pxScale` (`Core3D.viewZoom(cam)`). Kamera pochylona 40° (`cam.tilt`, `?izo=0` z góry): własny rzut → `cameraTilt`, `rolledHalfExtents(…, tilt)`; koło na płaszczyźnie → `planeShapes.js`.
- Nowa kanwa w panelu UI → przebij globalną regułę `main.css` `canvas:not(#c)` (absolutne, bez myszy).
- Limit klatek (opcje grafiki, `src/render/frameLimiter.js`): `loop()` zamawia następną klatkę tylko przez `frameLimitTick` / `nextLoopFrame` (nie `requestAnimationFrame(loop)` — bez VSync pętla idzie na budziku), a nowa pętla rAF, która RYSUJE obraz poza `loop()` i tłem menu, pyta `FrameLimiter.tick` — inaczej limit jej nie obejmie (reguła `opcje-grafiki`).

**Rozgrywka**
- Ścieżka, która pokazuje albo celuje we wroga → `SensorSystem.hides(byt)` (mgła wojny); celowanie w gracza i wybór celów AI → `isCloakHidden` (maskowanie).
- Nowa ścieżka wyboru celu AI (mózg, wieże, myśliwce, obraz sytuacji) albo znacznik wroga w HUD-zie → pomija okręt wyłączony z walki `isOutOfAction(byt)` (`src/game/outOfAction.js`: hulk, wrak, uśpiony z wyłączonym zasilaniem — okręty w remoncie bazy piratów); radar i skan X — strona `derelict` (szary). Rozkaz wprost (RTS, namiar T) działa dalej.
- Obrażenia i zapytania kadłubów tylko przez `HullBodies` (`sweep`, `impact`, `probe`, `cutSegment`), budowli przez `worldBodies`; gra rusza encję, nie węzły ani `body.pos`. Kod piszący węzły wprost w magazynie → `body._hashTick = -1`.
- Nowy wrak → `convertToWreck` / `shatter` / hak `onWreck`; usuwanie → `recycleWreckEntity` i `coldWrecks` (`coldWreckSystem.forget`); nowe odwołanie do wraku (cel, lina, rozkaz) → `markColdWreckReferences`; nowe pole stanu węzła albo belki → do migawki zimnych wraków (`src/game/hullColdSnapshot.js`). Wrak w bańce idzie do złomiarzy NPC (E24): wrak, którego nie mają zabrać (misja, łup gracza) → filtr `trafficWreckSpec`; usuwanie bez `w.dead` → `removeWreckFromWorld` (reguła `ruch-banka`, „Praca w bańce”).
- Śmierć okrętu → wybuch z miejsca zbiornika paliwa (`fuelTankBlast`), nie ze środka; hulki mostka (`isBridgeHulk`) — nowe ścieżki śmierci, AI i celowania je respektują. Nowa ścieżka ŚMIERCI okrętu (nie despawn, warp, powrót do bańki) → też `launchShipEscapePods(encja)` przed zamianą we wrak (kapsuły ratunkowe; piratów, myśliwce i gracza odfiltrowuje sama — reguła `kapsuly-ratunkowe`).
- Nowe źródło pocisków w `bullets` → `serial: nextProjectileSerial()`, `mech` (`hasHullMechanics`), `pen: null`, znaczniki nośnika (`ivx / ivy`, `clock` z `projectileClockOf(strzelec)`, `bornSim`) — wzór `fireWeaponCore`. Efekt z nośnikiem → `ActiveCarrier.set(writeCarrier(…))` … `clear()`. Test pocisku przeciw celowi w pętli kandydatów → odcinek w ruchu względnym (`segX0`).
- Broń i obrażenia myśliwców → filtr IFF z `src/game/friendlyFire.js`; jednostka gracza poza frakcjami → `playerOwned = true`.
- Obrażenia od broni gracza → `applyDamageToNPC(…, byPlayer)` (znacznik trafienia); obrażenia gracza od pocisku NPC → stempel `__fcHitPlayerAt` strzelca; obrażenia zatrzymywane przez tarczę → test przebicia `isShieldBreachedAt`; obrażenia obszarowe → też `RepairSwarm.blast` (drony naprawcze).
- Zestrzelenie rakiety lub torpedy → tylko `killRocketThreat`.
- Zmiana gniazd edytora albo sprite'a kadłuba ruchu v2, zestawu broni NPC (`equipNpcWeapons`), łuków gniazd albo markera rdzenia → przelicz tabele obrazu proxy (`node scripts/wieze-proxy-ruchu.mjs`, `node scripts/rdzenie-auto-ruchu.mjs`; strażniki `turretProxy`, `reactorCoreProxy` — reguła `ruch-banka`, „MODELE I CIEŃ NA PROXY”).
- Nowa ścieżka obrażeń od gracza (wiązka, rakieta, wybuch) → też statki ruchu v2 w bańce (`damageTrafficActor`, `src/game/trafficBubble.js`); zniszczenie tylko tak — kurs i wrak z ładunkiem rozlicza worker ruchu (reguła `ruch-banka`), a ładunek z manifestu encji wypada w przestrzeń (`spillTrafficCargo`, reguła `kontenery-lup`).
- Przylot, odlot, wezwanie NPC tunelem warpa → rejestr `warpTraffic` (nie `WarpNurt`); wyjście z warpa → `exitWarp`; przylot wroga spoza kolejki wezwań → `noteCameraDirectorCue`; sterowanie skrzydłem pomija jednostki z `__warpReturn`. Nowa ścieżka wyjścia NPC z warpa → pęd z `warpExitMomentum` (punkt przylotu = koniec ślizgu) i flaga `__warpExitSlide` (model lotu trzyma limit bojowy do końca ślizgu), nie zerowanie prędkości.
- Kamera: wejście ustawia `camera.targetZoom` (sprężyna raz na klatkę renderu, nie w `physicsStep`); offsety kamery tylko w rigu (`src/game/cameraRig.js`); wstrząs z modułu renderu → hak `onShake` (żądanie do gry), nie `window.camera`.
- Ciąg, skok, szarża, hipercruise → `mainEngineFraction` / `engineThrustScale` / `engineBlocksDrive` (uszkodzenie i stan silników).
- Prędkość przelotu, hipercruise'u albo warpa (gracz, NPC, ruch v2) → jedna tabela `src/data/driveModes.js`, nie stała w module.
- Nowy system okrętu gracza albo NPC (broń, obrona punktowa, hangar, drony, tryb, skan) → bramka zasilania (`playerPowered()` / `shipPowerOn(byt)`; wieża — też `hullPointPowered`), nowa ścieżka wykrywania okrętu przez AI → mnożnik sygnatury stanu `__sigMul` (zasilanie × gaz × reflektor) — reguła `zasilanie-okretu`.
- Modyfikatory okrętu → `setModifierSource`, nigdy `entity.modifiers =`; zasięg i prędkość pocisku broni → `weaponRangeFor` / `weaponSpeedMul`.
- Nowa ścieżka montażu broni u gracza (fitowanie, zapis wyposażenia, sklep, konsola dev) → przez `playerFitFits` / `savedHardpointBucket` / `weaponBuildCost`: broń `npcOnly` (promień śmierci Colossusa) do gracza nie trafia; broń z `npcFaction` uzbraja tylko tę frakcję (`equipNpcWeapons`).
- Mózgi NPC liczą się też w klatkach bez kroku fizyki — mózg pisze tylko ZAMIARY (intencja lotu, cel, wieże); mózg całkujący ruch sam musi zostać w kroku (`aiOffStepEligible`).
- Logika nie czyta klawiszy ani padów wprost: akcje (`Input.*`, rejestr `GameActions`); nowa akcja = wpis w `INPUT_ACTIONS` + układy + `GameActions`.
- Nowy rodzaj obiektu na radarze → rekord w `radarFeed.collect` (nie rysunek w kokpicie).
- Logika zakładająca konkretne ciało Układu Słonecznego (Ziemia jako dom, start, POWRÓT, ring po id) → przez układ strony `CURRENT_SYSTEM` / `SYSTEM_HOME` (`src/data/starSystems.js`, reguła `uklady-gwiezdne`); treść ręczna (fabuła, ekonomia z tabel, ringi) tylko przy `CURRENT_SYSTEM.handmade`; id ciał zostają lokalne dla układu.
- Ruch statku przy Ziemi, Marsie i Jowiszu (spawn, teleport, autopilot) omija płytę ringu — przelot tylko tranzytami, a na Jowiszu (ring w budowie) także przerwami; kod zakładający pełny pierścień albo 4 tranzyty doliczy przerwy z `layout.construction` (reguła `ring-halo`); przy porcie bez ringu — bryły budowli doku (`PortDocks.constrainShip` / `freeSpot` / `pushCruiseObstacles`, reguła `doki-portow`).
- Kawałek bazy piratów łamie się przez `storyBaseBreak` / `pirateBaseWorld`; konfiguracja pola pasa idzie przez `beltWorld`, nie `asteroidBelt.field`.
- Nowa budowla w płaszczyźnie gry, w którą mogą wlecieć okręty → przeszkody lotu AI: kapsuły w `statics` indeksu (`rebuildWreckIndex` w takcie AI, `capsuleFromPolygon`; wzór `pirateBaseObstacles`) — mózgi i rozkazy RTS objeżdżają je trasą (`src/ai/staticRoutes.js`); nowy lot NPC sterowany wprost `setFlightArrive` nikogo nie omija — przez `capitalArriveTo` (reguła `flota-ai`).
- Stała efektu objęta presetem grafiki → zmiana tabeli w `src/game/graphicsQuality.js`.
- Stan gracza, który ma przeżyć F5 (kredyty, ładownia, postęp, miejsce, stan kampanii między misjami) → zapis gracza `src/game/playerSave.js` (`buildPlayerSave` + `parsePlayerSave` + `applyPlayerSave` w bloku „ZAPIS GRACZA”, reguła `statek-gracza`); ścieżka, która daje graczowi nagrodę w pominiętej misji, respektuje wznowienie z zapisu (`StoryGame._restoreSkipping`).
- Ekonomia jest jedna — ruch v2 w workerze (reguła `ruch-v2`); gra nie trzyma magazynów stacji. Zmiana zapasu stacji z gry (handel, rozbiórka, zakup w porcie, łup) → `adjustStationStock` (most `trafficV2.stockDelta`); odczyt magazynu, ceny i oferty → `getTradeEconomy` / `getTradeOffer` (kopia rynku z mostu); w świecie ruchu zapas tylko przez `takeStock` / `putStock`, popyt konsumenta spoza receptur → `declareDemand` (API rynku, `marketBook.js`); nowy rynek → `addMarket` / `TrafficBridge.addMarket`; stan ekonomii, który ma przeżyć F5 → `economySave.js` (eksport, wczytanie, `ECONOMY_SAVE_VERSION`).

## Częste zadania

- Nowy kadłub: `HULL_RENDER_PROFILES` (`src/data/ships.js`), `HULL_SPRITE_PATHS_BY_ID` i `getNpcHullRenderProfileId` (`index.html`), gniazda w `src/data/hardpointEditorDefaults.js` (kadłub gracza spoza kluczy edytora — `EDITOR_HULL_KEY_BY_PLAYER_ID`, strażnik `tests/playerEditorKey.test.mjs`), dysze MAIN w `ENGINE_FX_DEFAULTS` (`src/data/engineFx.js`), mostek wg `docs/BRIEF-mostek-nowego-kadluba.md` (flota TN — strefa = obrys modelu poziomu klasy w miejscu gniazda `bridge` v 2 presetu kreatora, `src/data/bridgeLevels.js`), światła nawigacyjne (`node scripts/lampy-nawigacyjne.mjs --zapisz`, reguła `swiatla-nawigacyjne`), rdzeń reaktora — marker w `REACTOR_CORE_MARKERS` (`src/data/reactorCores.js`: komora `r`, obudowa nad kadłubem `hr`, poza wieżami i mostkami; kadłub z presetem kreatora — miejsce z presetu, reguła `mostki-reaktor`), obrys 3D (`node scripts/webgpu/obrysy-floty.mjs`).
- Nowa broń: `MASTER_WEAPONS` (`src/data/weapons.js`: `recoil`, `shake`, zasięg w paśmie swojej roli — reguła `bron-gracza`), `WEAPON_FX` (`src/3d/weapons/weaponFxTable.js`), klucz wieżyczki (`FX_PROFILE` w `src/vfx/turret2D.js`), rodzina 3D (`FAMILIES` w `src/3d/ships3d/weapons/weapons3D.js`).
- Nowa misja: skrypt w `src/game/story/missions/` + kwestie w `src/data/story/`; gry dotyka tylko przez `api` z `src/game/story/storyGame.js` (reguła `fabula`).
- Nowy typ skały pasa, nowy system F, nowa rola myśliwca, nowa formacja: lista kontrolna w regule obszaru (`pas-asteroid`, `systemy-f`, `mysliwce`, `flota-ai`).

## Testy i weryfikacja

- Testy: w pracy tylko pliki obszaru (`node --test tests/x.test.mjs`); pełny zestaw raz na koniec, tylko `node scripts/pelne-testy.mjs` (kolejka, 4 pliki naraz), nie gołe `node --test "tests/*.test.mjs"`. `npm test` to osobny zestaw (`scripts/test.mjs`). WGSL buduje się w Node bez GPU (`renderer.backend.createNodeBuilder`) — testy materiałów czytają wygenerowany kod.
- Testy nie mierzą czasu ściany (komputer bywa zajęty): budżet czasu — wstrzyknięty zegar albo liczba kroków, czekanie — na stan (limit awaryjny w sekundach), wątki — koniec z liczby kroków; próg wydajności — osobny test z opcją `WYDAJNOSC`, test dłuższy niż 5 s — z `DLUGI` (`tests/helpers/`; włącza `HULLFALL_TESTY_WYDAJNOSC=1` / `HULLFALL_TESTY_DLUGIE=1`). Sprawdzenie: `WOLNY_ZEGAR_MS=5 node --import ./scripts/wolny-zegar.mjs --test …` — przechodzi przy 0–10 ms. Test „bez alokacji” mierzy do stanu ustalonego JIT (`untilSteady` z `tests/helpers/alokacje.mjs`; sprawdzenie: `node --concurrent-recompilation-delay=200 --test …`).
- Prawdziwa gra: narzędzia `scripts/webgpu/*-gra.mjs` (Chrome przez CDP) — zrzuty, czasy klatek, pipeline'y synchroniczne (ma być 0). Domyślnie tryb `off` (render na wątku gry — `window.__RENDER_MODE_DEFAULT`), tryb gracza: `--query renderWorker=1` albo `HULLFALL_RENDER_DEFAULT=worker`. Haki `?dev`: `window.DevScene.*`. Kroki tylko przez `__harness.step()` — czekanie na `requestAnimationFrame` przy wstrzymanym zegarze harnessu nigdy nie wraca.
- Zrzuty i porównanie z bazą: `node scripts/webgpu/zrzuty.mjs --backend webgpu --out .tmp/webgpu/<katalog> --baza <katalog bazy>`, `scripts/webgpu/porownaj.mjs` (szczegóły: reguła `webgpu-tsl`, „Weryfikacja”). A/B dwóch wersji — przebiegi PO KOLEI, nie dwa harnessy naraz.
- Wydajność: PerfHUD (`P`), `Core3D.gpuFrameMs` (+ `gpuComputeMs`), `scripts/profil-bitwy.mjs`, `scripts/profil-bitwy-flot.mjs`, `scripts/webgpu/koszt-klatki.mjs` (reguła `core3d`). Porównuj czasy funkcji A/B na tej samej klatce, nie sam FPS.
- Zrzuty i wyniki pomiarów tylko do `.tmp/` albo scratchpada (`.tmp/`, `tmp/`, `output/` są w `.gitignore`); skrypt, który ma zostać narzędziem → `scripts/`.

## Konwencje PR i lista kontrolna

- Zmiany małe i izolowane; API bez zmian bez potrzeby i opisu skutków; zgodność rozgrywki 2D.
- [ ] Brak nowych rendererów poza `Core3D`; nowy kod renderu w TSL; nowe materiały i obiekty w rozgrzewce.
- [ ] Szew gra ↔ render nie rośnie (`tests/szewRenderu.test.mjs`): moduł `src/3d` / `src/vfx` nie czyta nowych zmiennych gry z `window` ani DOM, nie importuje nowych modułów `src/game` / `src/ai`; `index.html` nie dokłada odwołań do renderu.
- [ ] Brak alokacji w pętli render / update tam, gdzie były bufory i pule.
- [ ] Brak regresji sterowania i kolizji 2D; spójność osi i obrotów (sprite, dysze, trafienia).
- [ ] Mierzalna poprawa albo brak regresji FPS.
- [ ] Wiedza o obszarze dopisana do jego reguły w `.claude/rules/`, zasada przekrojowa — tutaj.

## Indeks reguł obszarów (`.claude/rules/`)

| Reguła | Obszar |
|---|---|
| `webgpu-tsl` | Render WebGPU + TSL: zasady, pułapki three r183 / TSL / WGSL (1–46), rozgrzewka pipeline'ów, pisanie modułów 3D (ładuje się przy całym `src/3d/`, `src/vfx/`, `dema/`) |
| `core3d` | Core3D: klatka i passy, post i bloom, efekty GPU (`Core3D.fx`), maska słońca i cień kadłubów, wydajność renderu |
| `render-worker` | Render w workerze: szew gra ↔ render, migawka, strumień rozkazów, sloty, rytm obrazu |
| `uklady-gwiezdne` | Układy gwiezdne: rejestr `starSystems.js`, jeden układ na stronę (inny = przeładowanie), dom gracza, treść ręczna tylko w Sol, założenia Sol do zdjęcia |
| `planety` | Planety, słońce, księżyce, małe ciała, atmosfery Jowisza i Saturna, generator map |
| `generator-planet` | Generator planet z ziarna (inne układy gwiezdne): rodzaje, wypiek map na GPU, materiały z hakami grafów gry, ruiny, olbrzymy na wspólnym silniku atmosfery, rzeki ze spływu wody i mozaika biomów (terran / ocean), prowincje roślinności, dno płytkiej wody, spójność między poziomami zbliżenia, pasma gór ze śniegiem, pustynie, planety z plików map, dema (niewpięty) |
| `planeta-z-bliska` | Planeta generatora z bliska (demo, niewpięte): okna mapy pod kamerą — stos okien z poziomem z piksela ekranu, lawa, erupcja, chmury z cieniem; widok orbitalny (chmury jako bryła, burze z piorunami, atmosfera po promieniu, zorza), pogoda (ruchome chmury: wiatr w pasach, cyklony, mapa pogody), głębokie poziomy okna i strumienie regionu, mapa terenu — trzeci poziom dla ostrzału z orbity i desantu (prototyp) |
| `plan-miasta` | Plan miasta (`src/game/cityPlan/`, niewpięty): strefy, drogi, kolej, korytarze powietrzne, działki |
| `grunt-miasta` | Grunt i drogi miasta w 3D, strona złożona z osiedlami, gęstość |
| `niebo` | Wypiekacz nieba, tło kosmosu |
| `ring-halo` | Ring „Halo” (Ziemia, Mars, Jowisz w budowie — archetyp BUDOWA): świat ringów, kolizje, render |
| `doki-portow` | Doki portów bez ringu (krzyż, okrąg, koło z wlotem): geometria, ścieżki bańki, kolizje, model |
| `stocznia-ringu` | Port przy ringu z drogą w środku i stocznią (prototyp, demo, niewpięty): rzędy doków dociśnięte do ringu, droga nad kręgosłupem z rurami, hala K-7 jako wjazd, suchy dok floty, stocznia z dokami refitu — Ziemia: zamknięta, ulica z kratownicą wokół trójkątnego suchego doku (żurawie, drony, kadłuby na kratownicy, bez taśm), Jowisz: fabryka taśmowa (linie taktowe z drukarką); decyzje użytkownika i otwarte pytania |
| `dzielnice-ringu` | Dzielnice ringu Ziemi (prototypy, demo, niewpięte): wspólny zestaw i strona dema z wtyczkami, huta ze składami rudy, kontrakt wtyczki (układ, bryły, ruch), zatoki ciężarówek, przystanki kolei i połączenie z zewnątrz; decyzje użytkownika |
| `huta` | Huta na ringu Ziemi (demo, niewpięta): fizyczna ruda, wytop, formowanie i walcowanie, czysta stal, dzielenie (arkusze, chwytaki, kasety), zwijanie (kręgi), kompleks z jednym kotłem (`dema/huta.html?bateria=0`: poziom gameplayu, estakada rudy, komin z separatorem gazu, magazyn wyrobów); decyzje użytkownika |
| `huta-bateria` | Bateria trzech pieców huty (demo, niewpięta; stan domyślny `dema/huta.html` i `?d=huta`): układ, trzy kotły na jedną walcownię (glin, stal, miedź), egzemplarze wnętrza komory i gazu, rury gałęzi z kolektorem, sterownik i księga baterii, stanowiska rudy z pasem dokowym, magazyn trzech metali z koszem złomu, wariant dzielnicy, wydajność przy 240 Hz |
| `k7-obsluga` | Hala K-7: obsługa paliwowa stanowisk, ramiona SCARA, przewody, hala z Blendera |
| `pyl-hal-k7` | Pył i para w halach K-7, źródła gazu, światła i pola siłowe hali |
| `gaz-przestrzeni` | Gaz w otwartej przestrzeni (port dema gazy-transport): pole z transportem gęstości, sceny pasa i ringu Jowisza w budowie, mapy i warstwa |
| `pas-asteroid` | Pas asteroid: pole, olbrzymy, wydobycie, rumowiska, populacje, NEA, nowy typ skały |
| `komety` | Komety |
| `ruch-v2` | Ruch v2 — jedyna ekonomia gry: rynki (`addMarket`), API rynku, kursy i zlecenia, most i worker, rozgrzewka świata, zapis ekonomii, napędy ruchu, pola górnicze i wyrwy, towary i receptury, obsada (workforce), flota przewoźników (odkup strat, fracht), bramka bilansu (także wariant długi) |
| `ruch-banka` | Statki ruchu v2 w grze: bańka przy portach i w studniach planet, zapas floty i postój, stanowiska, trafienia, taran, awans do NPC, kadłuby ruchu, proxy 3D |
| `baza-piratow` | Baza piratów (misja 1) i planetoida Hidalgo: budowle, szyja, teren skały, powietrze |
| `fabula` | Fabuła: reżyser misji, intro w K-7, kampania |
| `kadluby-belki` | Kadłuby na silniku belek: trafienia, kratery, odrost, bryły 3D, mapa ran, integracja z grą |
| `kreator-kadlubow` | Kreator kadłubów (demo, niewpięty): format projektu, klocki i strażnik „bez czitowania”, kompozytor TSL, sieć systemów (kable i rury), przyjazny edytor „Stocznia” (przeciągnij i upuść), budowa w workerze z pamięcią etapów, warstwa barw (palety nacji, pędzel), statki cywilne (rola, ładunek, presety frachtowców) |
| `ciala-swiata` | Budowle na silniku belek: kawałki, kotwice, broń, rozpad, skóry |
| `woksele-zawalen` | Wiązane woksele na GPU (`src/3d/woksele/`): solver, obraz, demo; w misji 1 obraz bazy piratów (skóra z wypieku, zdarzenia trafień), rozgrywka bez zmian |
| `wybuchy-gaz` | Wybuchy WebGPU i gaz 3D: domeny, przeszkody, zbiorniki paliwa, dym zgniotu |
| `flota-ai` | Szyk floty, formacje, omijanie przeszkód, rozkazy RTS, AI poza krokiem fizyki |
| `mysliwce` | Myśliwce: pilot, role, bomby, eskadry gracza |
| `pilot-mysliwca` | Gracz za sterami myśliwca (prototyp) |
| `bron-gracza` | Zasięgi broni, kierowanie ogniem, celownik, tryby okrętu pod ŚPM |
| `systemy-f` | Systemy F i modyfikatory okrętu |
| `zasilanie-okretu` | Zasilanie okrętu: włącz / wyłącz (−), sygnatura i osłona gazu w wykrywaniu, lampy pokładowe, alarmy z kogutami, prąd z komory reaktora po siatce belek, światło bojowe floty, reflektor dziobowy (;) |
| `statek-gracza` | Statek gracza: lot, zapis wyposażenia, zapis gracza (pozycja, kredyty, ładownia, kampania — klucz `game`), WYPOSAŻENIE |
| `pociski` | Pociski, kolizje, nośnik prędkości, przebicia, IFF, ładowanie broni |
| `efekty-broni` | Efekty broni (WeaponFx), receptury, wygląd pocisków |
| `rakiety` | Rakiety i torpedy, salwy, Supernowa, obrona punktowa; „Niszczyciel” z wybuchem „Fala” (demo, niewpięty) |
| `tarcze` | Tarcze: pula slotów, przebicie, wygląd |
| `maskowanie` | Maskowanie: wygląd, efekty, wizjer |
| `warp` | Warp gracza, TRAVEL TO, wezwania wsparcia, warp „Nurt” w Core3D |
| `warp-efekty` | Efekty boków kadru w skoku gracza (W1 haze DIST, W2 smugi, W3 zorza): przepływ równoległy do kursu, `?warpFx=`; przylot i wylot „jak w Gwiezdnych Wojnach” (domyślnie, dawny wygląd `?warpSW=0`); niewrażliwe drobiny przylotów i odlotów NPC (bez ośrodka, `?warpDrobiny=0`) |
| `hipercruise` | Obraz hipercruise'u: warstwa warpa w trybie `hyper`, opływ kadłuba (DIST), plazma dysz w locie, A/B `?hcStary=1` |
| `mapa-gwiezdna` | Mapa gwiezdna — strefa międzygwiezdna między układami (jak nadprzestrzeń Starsectora; moduł `src/game/sector/` + demo, niewpięte): sektor z ziarna, punkty skoku = rogi świata, lot i paliwo, mgławice i burze, mgła eksploracji, floty kupieckie, patrole i piraci |
| `strefa-w-grze` | Strefa międzygwiezdna w grze (w budowie): strona układu i pustki, tryby `system` / `zone` / `battle`, logika przejść (granica układu, CIC ↔ mapa gwiezdna, bitwa), blok `zone` zapisu |
| `strefa-obraz` | Obraz strefy międzygwiezdnej w Core3D: scena mapy gwiezdnej (`src/3d/sector/`), blok migawki `zone`, obrazy tła z plików |
| `strefa-efekty` | Efekty przejść strefy (`src/3d/zoneFx/`): wpisy czasów i zakrycia, wygląd wylotu / przylotu / bitwy, choreografia skoku, ekran ładowania przylotu, demo |
| `straz-graniczna` | Straż graniczna: blokada granicy układu (boje, patrole, flota z warpa, przejęcie) zamiast ściany |
| `scena-wojna` | Scena „Wojna”: floty z warpa, bitwa w głębi (tłum nad i pod płaszczyzną, planeta w głębi), bohaterowie, ujęcia kamery |
| `fregata-zwiadu` | Fregata zwiadu w ładowni Atlasa |
| `holownik` | Uszkodzenie silników i holownik serwisowy |
| `silniki` | Silniki MAIN / WARP / SIDE, zapłon i gaszenie; marki silników frakcji — sześć dysz i strug w trybach normalny, boost, hipercruise, warp (demo, niewpięte) |
| `zniszczenia-kadluba` | Efekty zniszczeń kadłuba (demo, niewpięte): rozszczelnienie z upustem powietrza, utrata kontencji silnika (plazma) i urwany hardpoint (naboje, ogniwa, rakiety) w dwóch stylach obrazu — „Gaz” (pula „gaz w próżni”) i „Impuls” (błysk, refrakcja, iskry, łuki) (`src/3d/damageFx/`); zasady wyglądu, droga wpięcia w grę |
| `drony-naprawcze` | Rój dronów naprawczych (R) |
| `roj-przeladunkowy` | Rój dronów przeładunkowych (demo) |
| `autostrada` | Autostrada wokół Ziemi (demo, niewpięte): sieć węzłów, ruch IDM i sygnalizacja K-7, Atlas na czerwonym, style wyglądu pasów, ślady z historii pozycji, układ „rama” pod stocznię K-7 (geometria pasów przez `geo`) |
| `przeladunek-portow` | Przeładunek w portach (E12): ładownie floty, rój przy stanowiskach, stoły i taśmociągi, luk Atlasa z ładunkiem |
| `ciagniki` | Ciągniki kosmiczne (demo, niewpięte): małe ciężarówki z 1–5 naczepami, kinematyka przegubów, malarz sprite'ów, partia TSL bez Core3D |
| `kolej-ringu` | Kolej ringu Ziemi w demie dzielnic (niewpięta): magistrala towarowa na kratownicy z bocznicami, pętlami i halami zdawczymi, obejście wózków stoczni, kolej habitatu przez pylony (obrót składu, wyjazd bokiem stopy, estakada), ludzie habitat ↔ dworzec, bilans |
| `transport-ladunku` | Standard ładunku (materiał wstępny, niewpięty; standaryzacja odłożona — liczby robocze do przeliczenia po wyrobach zakładów): kontener → moduł → sekcja, odmiany nośnika, sprzęg i gniazdo sekcji w kadłubie, kruszarka, plansza wymiarów, poprzeczka jakości transportu |
| `mostki-reaktor` | Mostki i rdzeń reaktora |
| `wraki` | Wraki: gorące, śpiące, zimne |
| `zlomowanie` | Złomowanie jako proces: komputer złomiarski (plan cięć z komórek kadłuba), podawanie wraku do dziobu, wysięgniki z laserami tnącymi, sekcje jako ciała belek, paszcza; decyzje użytkownika i etapy do zrobienia |
| `kontenery-lup` | Kontenery-łup: ładunek zniszczonych statków ruchu w przestrzeni, manifest encji, gniazdo ZBIÓRKA (wiązka, drony) |
| `kapsuly-ratunkowe` | Kapsuły ratunkowe: wyrzut po śmierci statku (bez pirackich), lot do stacji (objazd ringu i doków), obraz, radar, rozliczenie bez obrazu w workerze ruchu |
| `mgla-wojny` | Mgła wojny |
| `kontakt-czujnikow` | Czujniki w grze: CZUJKA na PPM (struna w stronę myszki — statki i budowle, błona 360° — ciała niebieskie), GRANICE WYKRYCIA (tafla: szara — ich kontakt, czerwona — ich wzrok, obustronnie) i KONTAKTY (obłok szarych X-ów); widok `src/ui/czujkaView.js`, obraz `src/3d/czujniki/` na warstwie nakładki; demo propozycji |
| `radar-cic` | Radar taktyczny kokpitu, skan X, mapa CIC |
| `zasieg-czujnikow` | Zasięg czujników (radarów) jak w Starsectorze: czujniki × sygnatura × osłona, KONTAKT / IDENTYFIKACJA, suma stref radarów, obraz czujników z gry, prototyp `?radarZasiegi` (ocena obustronna: wachlarz / struna / błona, warstwa ZASIĘGI w CIC, scena), demo 2D propozycji |
| `kamera` | Kamera: zoom, rig, reżyser kadru, wstrząsy, kop warpa |
| `pyl-kosmiczny` | Pył kosmiczny |
| `menu` | Menu główne i jego tło 3D |
| `opcje-grafiki` | Opcje grafiki: presety, dobór automatyczny, rozdzielczość dynamiczna, VSync, limit klatek |
| `stacje` | Stacje i obiekty świata 3D, rozpad stacji, pojemności magazynów stacji |
| `modele-3d` | Statki tylko 3D: modele statków i broni, Blender, kamery 3D |
| `okrety-glb` | Okręty z Blendera w grze (GLB): eksport, LOD z brył, palety, gniazda |
| `oswietlenie-kadlubow` | Oświetlenie kadłubów v2 |
| `swiatla-nawigacyjne` | Światła nawigacyjne: sześć lamp na każdym kadłubie, „blink blink” czerwono-zielone, oświetlanie tylko w błysku, style (żółte ostrzegawcze), migracja zapisu edytora |
| `wejscie` | Warstwa wejścia, pad, skróty klawiszowe |
| `dzwiek` | Dźwięk: scena `?scena=dzwieki` (Atlas, piraci, panel wyboru wariantów), warstwa dźwięku gry `src/audio/` (w scenie; wyrównanie poziomów, limit głosów, pętle bez szwu), dźwięki hali K-7 w zwykłej grze (reżyser `k7HallSound.js`: pozy obsługi, zawory, spiker z szyną megafonu), synteza silnika MAIN i CIWS, dźwięki robocze z generatora AI (efekty i mowa) |
| `electron-wydanie` | Electron, paczka i wydanie |
