# AGENTS.md — rdzeń zasad dla agentów (HULLFALL)

> Ten plik ładuje się w każdej sesji i w każdym podagencie, więc trzyma tylko to, co dotyczy całej gry. Opisy obszarów (stan, decyzje użytkownika, pułapki, narzędzia) są w `.claude/rules/<obszar>.md` — Claude Code wczytuje regułę sam, gdy czytasz albo edytujesz plik pasujący do jej `paths:`. Pracujesz nad obszarem, a jego reguła jeszcze nie weszła (np. zmiana tylko w `index.html`)? Przeczytaj ją z indeksu na końcu. Rozmiar pilnuje `tests/agentsMd.test.mjs` (limit 40 000 znaków).

HULLFALL to gra o okrętach kapitałowych (gracz prowadzi Atlasa), budowana od 2026-12-13 od nowa w naturalnym 3D: jedna kamera perspektywy (domyślnie zablokowana w pozie izometrycznej 40°, pod Altem wolna), rozgrywka na płaszczyźnie z pionem, niebo nieruchome. Plan prowadzący i decyzje użytkownika: `docs/PLAN-nowa-gra-3d.md`. Obraz na three.js r183 (WebGPU, TSL) w jednym rendererze `Core3D`, w Electronie — silnik zostaje; warunki powrotu do tematu silnika i pomiary: `docs/PLAN-nowa-gra-3d.md` § 4. Stara gra 2D (pętla w dawnym `index.html`) jest w tagu `checkpoint-stara-gra-2026-12-13` — co zostało, co poszło i jak zajrzeć: `docs/stara-gra/CZYTAJ.md`. Teksty gry i dokumentacja po polsku, pliki w UTF-8.

## Gdzie dopisywać wiedzę

- Opis obszaru (jak działa, decyzje użytkownika, pułapki, jak sprawdzić) → jego reguła w `.claude/rules/`. Nowy obszar = nowa reguła z `paths:` (każdy glob w cudzysłowie — zepsuty YAML ładuje regułę ZAWSZE) + wiersz w indeksie niżej. Do tego pliku dopisuj tylko zasadę przekrojową (dotyczy kodu poza obszarem: „nowa ścieżka X musi wołać Y”) albo zmianę indeksu.
- Reguła opisuje STAN i ZASADY w czasie teraźniejszym. Historia („dawniej…”), wyniki pomiarów i A/B → `docs/` (audyty, plany); w regule zostaje wniosek i odnośnik.
- Odnośnik „§ X” — także „AGENTS.md § X” / „agents.md, pułapka N” w kodzie i w `docs/` sprzed podziału (2026-10-19) — to nagłówek sekcji w jednej z reguł: `grep -rn "## X" .claude/rules`. Pułapki three r183 (1–48) są w regule `webgpu-tsl`, nośnik prędkości — w `pociski`.
- Notatka dla kolejnych agentów w kodzie: komentarz z prefiksem `AGENT:`.

## Pytania do użytkownika — w rozmowie, nie w plikach

- Pytanie albo decyzja, która należy do użytkownika, trafia do ROZMOWY z nim: krótko, z rekomendacją. Raport, `docs/`, reguła, komentarz ani notatka nie są miejscem na pytanie — w plikach zostaje zapis decyzji podjętych i kopia pytań już zadanych w rozmowie.
- Pyta ta sesja, z którą użytkownik rozmawia. Podagent i etap workflow oddają pytania w wyniku dla zlecającego (osobna lista, nie tylko plik raportu), a zlecający przepisuje je do rozmowy; co rozstrzyga sam — mówi o tym jednym zdaniem. Sesja poboczna, z którą użytkownik pracuje wprost, pyta jego u siebie.

## Zasady żelazne

1. Rozgrywka liczy się w 3D w RDZENIU SYMULACJI (okręty na szkielecie z płytami — `src/okrety-szkielet/`, pociski, AI; fizyka w workerze — źródło prawdy), na płaszczyźnie z wysokością (pion R / F). Rdzeń to czyste moduły: bez three, bez strony / DOM / `window`; rozkazy na wejściu, migawka stanu na wyjściu. Obraz (three.js WebGPU przez `Core3D`, w Electronie) i powłoka strony tylko wysyłają rozkazy i czytają migawkę — model, kamera ani ścieżka rysowania nie zmieniają wyniku gry, a rdzeń da się kiedyś przenieść do kodu natywnego albo podmienić sam obraz bez pisania gry drugi raz (decyzja użytkownika 2026-12-13: zasada czystego rdzenia).
2. Jeden renderer: `Core3D` (`src/3d/core3d.js`, `WebGPURenderer` z `three/webgpu`). Żadnych innych `WebGPURenderer` / `WebGLRenderer`, urządzeń GPU, kanw 3D, composerów ani drugiego bloomu — post i bloom są jedne, w Core3D (strażnik `tests/overlayContextMerge.test.mjs`).
3. Tylko TSL (`three/tsl`): bez GLSL, `ShaderMaterial` / `RawShaderMaterial`, `onBeforeCompile`, `EffectComposer` i API WebGL (strażnik `tests/graBezGlsl.test.mjs`). `wgslFn` tylko dla wyizolowanej czystej funkcji, z uzasadnieniem w commicie. Przed pisaniem materiału — pułapki three r183 / TSL / WGSL (reguła `webgpu-tsl`).
4. Graf węzłów RAZ na moduł / rodzaj / wariant (budowa NodeBuildera kosztuje ~1–12 ms CPU); obiekty dostają lekkie materiały na wspólnych węzłach, wartości per obiekt w `material.uniforms` (`{ value }`), w buforach storage ze slotem albo w atrybutach instancji. Bez `defines` / `needsUpdate` w biegu (każda kombinacja = nowy pipeline) i bez przełączania `light.visible` (gaś `intensity = 0`).
5. Zero pipeline'ów kompilowanych synchronicznie w klatce gry: każdy nowy materiał, siatka i kernel compute idzie do rozgrzewki (`Core3D.warmup`, krok `Core3D.addFxStep` z `warm`). Narzędzia gry liczą pipeline'y synchroniczne — ma być 0.
6. Moduły renderu nie czytają `window`, `GameState` ani DOM — stan gry przez fasadę `RenderWorld`, zdarzenia gry przez rekordy strumienia rozkazów i migawkę (strażnik `tests/szewRenderu.test.mjs`; sufit podnosi się tylko z powodem w linii sufitu, liczby: `node scripts/webgpu/szewRenderu.mjs`). Pierwsza wersja nowej gry rysuje na wątku strony (fizyka i tak jest w workerze); worker renderu (`src/render/`, reguła `render-worker`) jest odłożony, nie usunięty.
7. Bez alokacji w gorących pętlach (render, kolizje, AI, efekty): pule, bufory, tablice typowane, `Math.sqrt` zamiast `Math.hypot`.
8. Krok fizyki `PHYS_HZ` = 60 Hz (`?physHz=120` — A/B). Stałe „na krok” tylko przez `stepDecay120` / `ticksAt120` (`src/game/stepDecay.js`) — inaczej zmiana kroku zmienia grę.
9. Losowość obrazu i wizualiów: `fxRandom` (moduły renderu) / `fxRandomGame` (wątek gry), nigdy `Math.random` — to sekwencja rozgrywki (strażnik `tests/wizualiaFxRandom.test.mjs`).
10. Bez nowych frameworków i bundlerów (Vite zostaje). Nie kopiuj do `public/` plików, które strony z roota (`index.html`, `gra.html`) ładują z roota — Vite w dev podaje `public/` przed rootem (strażnik `tests/devPublicShadow.test.mjs`).

## Mapa repozytorium

- `gra.html` + `src/gra/` — nowa gra: cienka strona, pętla i klej w modułach (krok 1 planu, reguła `gra-3d`). `index.html` — strona z odnośnikami (nowa gra, dema); `ruch-v2.html` — strona ruchu v2.
- `src/okrety-szkielet/` — rdzeń okrętów: szkielet z płytami, fizyka w workerze, trafienia (czyste moduły); obraz — `src/3d/okretySzkielet/`; dane okrętów — `assets/statki-szkielet/<model>/` (eksport z Blendera).
- `src/3d/` — obraz: `core3d.js` (renderer, passy, post, kroki efektów), `tsl/` (wspólne pomocniki TSL), moduły obszarów (`asteroids/`, `haloRing/`, `explosions/` + `gas/`, `shield/`, `weapons/`, `rockets/`, `warp/`, `ships3d/`, `cloak/`…), `planet3d.assets.js` (planety i słońce); `src/vfx/` — rekordy wieżyczek, rozpad stacji, sprite'y efektów.
- `src/game/` — logika (moduły czyste: bez three i DOM, gdzie się da): ekonomia ruchu v2 (`traffic/`), lot i warp (`flight/`, `warpDrive.js`, `travelNav.js`), czujniki, kamera (`cameraRig.js`), opcje grafiki, silnik belek (`hullBodies.js` + `destructorBeams3D.js` — ciała budowli i okrętów dem); część to moduły starej gry, które wrócą w krokach planu przez adaptery. `src/ai/` — mózgi NPC, szyk floty, myśliwce; `src/data/` — tabele (bronie, kadłuby, układy, napędy…); `src/ui/` — kokpit, radar, CIC, panele; `src/input/` — akcje, konteksty, pady; `src/audio/` — dźwięk.
- `src/render/` — szew gra ↔ render: fasada `RenderWorld`, strumień rozkazów, migawka, sloty encji, worker renderu (odłożony).
- `dema/` — dema (strona `dema/index.html` ze spisem); z rzeczy, które użytkownik widział w demach, nic nie znika bez jego decyzji.
- `scripts/` — narzędzia i pomiary (wspólny rdzeń harnessu CDP: `scripts/webgpu/wspolne.mjs`, `dema/rdzen-cdp.js`; narzędzia dem `*-demo.mjs`, Blender w `scripts/blender/`), `tests/` — testy `node:test`, `docs/` — plany, audyty, opisy portów (`docs/nowa-gra/` — audyty startu nowej gry, `docs/stara-gra/` — archiwum), `assets/` — grafika, modele, CSS.
- `electron/`, `package.json` — paczka Electrona i wydanie (reguła `electron-wydanie`; paczka = nowa gra `gra.html`, sprawdzenie `scripts/webgpu/electron-gra.mjs`).
- Silnika heksów nie ma (strażnik `tests/graBezHeksow.test.mjs`); okręty nowej gry są wyłącznie na szkielecie z płytami, woksele zostają dla miast i budowli.

## Nowa gra — powłoka w skrócie

Strona `gra.html` to cienka powłoka; pętla, start świata i klej są w `src/gra/`. Symulacja (okręty, lot, pociski, AI) w workerze fizyki w czystych modułach, strona trzyma lustro stanu i rysuje przez `Core3D` (passy: tło → planety → halo → ring-planety → warp → płaszczyzna gry → tarcze → FG, potem post: bloom, „uber”, ACES, sRGB). Kroki budowy „od tego, co gracz robi”, stan i decyzje: `docs/PLAN-nowa-gra-3d.md` § 4–5; opis powłoki, granicy rdzenia (lista rozkazów, układ migawki) i znanych długów — reguła `gra-3d`. Haki dawnej pętli 2D (`physicsStep`, klej `index.html`): `docs/stara-gra/HAKI-rozgrywki-2d.md`.

## Haki przekrojowe: dodajesz X → musisz też Y

Obowiązują w każdym obszarze — tu najczęściej psuje się grę „obok”.

**Obraz i render**
- Nowe stałe światło sceny → w scenie przed pierwszą kompilacją (strona przy starcie, worker w init przed urządzeniem — jak `initWorld3D()`), gaszone `intensity = 0`; zestaw świateł jest w kluczu każdego materiału, światło dodane później przebudowuje wszystko rozgrzane (reguła `webgpu-tsl`, „Rozgrzewka pipeline'ów”).
- Nowy materiał, siatka albo pula → rejestr rozgrzewki `Core3D.warmup.add({ name, objects, phase })` (`'loading'` — pula tworzona na ekranie ładowania, `'after'` — rzeczy, których pierwsza klatka gry nie rysuje; `shadow: true` — siatki z `castShadow`; siatki instancjonowane z `variant: WARIANT_INSTANCJI`). Każde `compileAsync` na celu przez `compileAsyncNaCelu` (`src/3d/rozgrzewka.js`).
- Nowy efekt GPU → krok `Core3D.addFxStep({ name, spawn, lights, update, warm })` (compute raz na klatkę, przed passami); pula GPU rejestruje się w `FxPoolOrigin` z kernelem przesunięcia; światła przez `Core3D.fx.lights` / `ctx.grid`, refrakcja przez `Core3D.fxDistortion()` albo warstwę DIST. Nie własne `renderer.compute` w pętli gry, cele ani passy.
- Pole gazu albo pyłu, które reaguje na silniki → obie listy klatki `EngineFrame` (`src/3d/engineFrame.js`): gromady MAIN i dysze SIDE z ciągiem (`side`, `sd*` — moc z automatu dyszy, impulsy); kadłub w polu gazu (komórki stałe, pas wokół kadłuba) → obrys z maski `hullFootprint`, nie prostokąt maski (pas — pole odległości od obrysu, wzór `hullShellFieldCpu` w `spaceGasSim.js`).
- Krok `Core3D.fx`, który przestawia siatkę albo grupę (pozycja, skala, początek pul) → sam woła na niej `updateMatrixWorld()`: Core3D liczy macierze sceny RAZ na klatkę, PRZED krokami efektów (`_syncSceneMatrices`), więc bez tego rysunek tej klatki idzie z macierzą poprzedniej (reguła `core3d`, „MACIERZE PRZED KROKAMI”; wzór — gaz, reguła `gaz-przestrzeni`, „MACIERZE W KROKU”).
- Nowe zdarzenie efektu z gry → nowy typ rekordu strumienia rozkazów (`src/render/renderCommands.js` + dekoder + test kodowania), nie wywołanie modułu renderu (`WeaponFx`, `RocketEffects`…).
- Nowe pole encji czytane przez moduł renderu z luster → cały łańcuch: `snapshotLayout` (na końcu ENT), `_packEntity`, `applyEntityPage`, konstruktor `MirrorEntity`, test — inaczej obraz w workerze różni się od `off`.
- Moduł renderu potrzebuje stanu gry → getter w `RenderWorld` (`src/render/renderWorld.js`), nie `window.<zmienna>`; kanwy i obrazy przez `src/3d/canvas2d.js`, praca w tle i klatka przez `src/3d/harmonogram.js`.
- Światło albo efekt przypięty do statku gracza w module renderu → poza renderu `RenderWorld.playerPose` (ta sama co kadłub), nie poza encji z końca kroku fizyki — przy 240 Hz obrazu jechałaby piłą (1 − α) · v / 60 wobec kadłuba (reguła `pas-asteroid`, „POZA ŚWIATEŁ”).
- Obiekt na warstwach planet (3), halo (5), ring-planet (6) albo tarcz (7) → zgłaszaj co klatkę (`Core3D.markPlanetLayersActive` / `setShieldLayerActive`), inaczej pass się pominie.
- Rzecz w 3D, która ma leżeć NAD mgłą wojny (HUD w świecie: kontakty, czujka, granice) → warstwa NAKŁADKI `FX_OVERLAY_LAYER` (11, bez bloomu), zgłoszenie z kroku `Core3D.fx` — `Core3D.setOverlayLayerActive(true)` (reguła `core3d`); nie pass gry (mgła w „uber” przygasza wszystko pod sobą).
- Rysunek do celu sceny (`composerTarget`) w haku passa albo odczyt jego tekstury przed postem → reguła `core3d` („Czyszczenie w passie”): cel czyści pierwszy render passa, a MSAA rozwiązuje tylko ostatni pass sceny renderu.
- Pozycje świata (5–10 mln j.) nie trafiają do shadera we float32: duży offset w `mesh.position` (three składa `modelViewMatrix` w double), dane względem niego (`sceneOriginNearCamera`), w grafie `modelViewMatrix` — nie `positionWorld` ani ręczne `cameraViewMatrix.mul(modelWorldMatrix)`; pozycje w pulach CPU — `Float64Array`.
- Układ gra → scena / silnik belek: `X = x`, `Y = −y`, `θ = −(kąt + obrót sprite'a)`; kotwica statku = środek sprite'a.
- Materiał oświetlany słońcem w płaszczyźnie gry → człon słońca × `sunVisibility()`, otoczenie × `sunFill(vis)` (`src/3d/sunShadowMask.js`); powierzchnia w passie gry z zapisem głębi → hak ośrodka pasa `hullVolume`.
- Nowa gra (cień ciał 3D, `src/3d/slonce/cienCial.js`): `sunVisibility()` daje tam zaćmienie przez planety i księżyce; materiał POWIERZCHNI ciała niebieskiego (planeta, chmury, poświata, księżyc) woła wariant `sunVisibility({ wlasnaKula })` — inaczej ciało zacienia samo siebie (reguły `core3d`, `gra-3d`).
- Alfa celu sceny niesie w nowej grze ZNACZNIKI Słońca (reguła `slonce-gry`): ujemna = pusto (tarcza Słońca, puste niebo), 1 = zasłona. Materiał nieprzezroczysty z własnym `fragmentNode` / `outputNode` w passach świata pisze alfę 1; materiał TŁA / nieba pisze `ZNACZNIK_PUSTKI`, nie 1 (tło z alfą 1 zasłania całe źródło — smugi i blask gasną); efekt addytywny dokłada do alfy najwyżej 1 na warstwę.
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
- Limit klatek (opcje grafiki, `src/render/frameLimiter.js`): pętla gry zamawia następną klatkę tylko przez `frameLimitTick` / `nextLoopFrame` (nie `requestAnimationFrame(pętla)` — bez VSync pętla idzie na budziku), a każda inna pętla rAF, która RYSUJE obraz (poza tłem menu), pyta `FrameLimiter.tick` — inaczej limit jej nie obejmie (reguła `opcje-grafiki`).

**Logika gry** (moduły, które idą do nowej gry bez zmian albo wrócą przez adapter; haki pętli starej gry 2D — `docs/stara-gra/HAKI-rozgrywki-2d.md`, wracają tutaj przy kroku planu, który bierze ich moduł)
- Prędkość przelotu, hipercruise'u albo warpa (gracz, NPC, ruch v2) → jedna tabela `src/data/driveModes.js`, nie stała w module.
- Logika nie czyta klawiszy ani padów wprost: akcje (`Input.*`, rejestr `GameActions`); nowa akcja = wpis w `INPUT_ACTIONS` + układy + `GameActions`.
- Logika zakładająca konkretne ciało Układu Słonecznego (Ziemia jako dom, start, POWRÓT, ring po id) → przez układ strony `CURRENT_SYSTEM` / `SYSTEM_HOME` (`src/data/starSystems.js`, reguła `uklady-gwiezdne`); treść ręczna (fabuła, ekonomia z tabel, ringi) tylko przy `CURRENT_SYSTEM.handmade`; id ciał zostają lokalne dla układu.
- Stała efektu objęta presetem grafiki → zmiana tabeli w `src/game/graphicsQuality.js`.
- Ekonomia jest jedna — ruch v2 w workerze (reguła `ruch-v2`); gra nie trzyma magazynów stacji. Zmiana zapasu stacji z gry (handel, rozbiórka, zakup w porcie, łup) → `adjustStationStock` (most `trafficV2.stockDelta`); odczyt magazynu, ceny i oferty → `getTradeEconomy` / `getTradeOffer` (kopia rynku z mostu); w świecie ruchu zapas tylko przez `takeStock` / `putStock`, popyt konsumenta spoza receptur → `declareDemand` (API rynku, `marketBook.js`); nowy rynek → `addMarket` / `TrafficBridge.addMarket`; stan ekonomii, który ma przeżyć F5 → `economySave.js` (eksport, wczytanie, `ECONOMY_SAVE_VERSION`).
- Offsety kamery (kadr bitwy, kop warpa, obrót kadru) tylko w rigu `src/game/cameraRig.js`, nie w module, który ich potrzebuje.
- Wariant, A/B albo strojenie, które użytkownik ma ocenić albo dopracować → przełącznik W GRZE (nowa gra: rejestr przełączników `src/gra/przelaczniki.js` i panel w grze; zmiana wymagająca przebudowy świata przeładowuje stronę z zapamiętanym wyborem), nie parametr adresu `?x=` — decyzja użytkownika 2026-12-14: „żeby nie dawać flag /? bo to niewygodne, jak już coś dopracowujemy, to przełącznik w grze”. Parametr adresu zostaje najwyżej dla narzędzi zrzutów i testów; użytkownikowi podajesz, gdzie w grze się to przełącza. Przełącznik jest TYMCZASOWY (decyzja użytkownika 2026-12-15: „przyjdzie moment, że z F2 będziemy je usuwać i defaultować w grze — żeby nam to nie urosło i nie brudziło kodu”): po decyzji użytkownika wybrana wartość staje się stałą, wpis znika z panelu, a kod przegranych wariantów — z gry (dema zostają); przy nowym przełączniku zapisz w regule obszaru, na jaką decyzję czeka.
- Nowy rodzaj obiektu na radarze → rekord w `radarFeed.collect` (`src/ui/radar/`), nie rysunek w kokpicie.
- Modyfikatory okrętu → `setModifierSource` (`src/game/shipModifiers.js`), nigdy `entity.modifiers =`; zasięg i prędkość pocisku broni → `weaponRangeFor` / `weaponSpeedMul`.

## Częste zadania

- Nowy okręt nowej gry: model z Blendera → eksport szkieletu i płyt do `assets/statki-szkielet/<model>/` (narzędzie eksportu sprawdza zestaw przed skopiowaniem — `docs/PLAN-nowa-gra-3d.md` § 2; reguły `okrety-glb`, `modele-3d`).
- Nowa broń: `MASTER_WEAPONS` (`src/data/weapons.js`: `recoil`, `shake`, zasięg w paśmie swojej roli — reguła `bron-gracza`), `WEAPON_FX` (`src/3d/weapons/weaponFxTable.js`), rodzina 3D (`FAMILIES` w `src/3d/ships3d/weapons/weapons3D.js`).
- Nowy typ skały pasa, nowy system F, nowa rola myśliwca, nowa formacja: lista kontrolna w regule obszaru (`pas-asteroid`, `systemy-f`, `mysliwce`, `flota-ai`).
- Kawałek starej gry potrzebny w kroku planu (klej AI, skan X, automat warpa, rejestr akcji): z tagu jako moduł, nie z powrotem do HTML (`docs/stara-gra/CZYTAJ.md`).

## Testy i weryfikacja

- Testy: w pracy tylko pliki obszaru (`node --test tests/x.test.mjs`); pełny zestaw raz na koniec, tylko `node scripts/pelne-testy.mjs` (kolejka, 4 pliki naraz), nie gołe `node --test "tests/*.test.mjs"`. `npm test` to osobny zestaw (`scripts/test.mjs`). WGSL buduje się w Node bez GPU (`renderer.backend.createNodeBuilder`) — testy materiałów czytają wygenerowany kod.
- Testy nie mierzą czasu ściany (komputer bywa zajęty): budżet czasu — wstrzyknięty zegar albo liczba kroków, czekanie — na stan (limit awaryjny w sekundach), wątki — koniec z liczby kroków; próg wydajności — osobny test z opcją `WYDAJNOSC`, test dłuższy niż 5 s — z `DLUGI` (`tests/helpers/`; włącza `HULLFALL_TESTY_WYDAJNOSC=1` / `HULLFALL_TESTY_DLUGIE=1`). Sprawdzenie: `WOLNY_ZEGAR_MS=5 node --import ./scripts/wolny-zegar.mjs --test …` — przechodzi przy 0–10 ms. Test „bez alokacji” mierzy do stanu ustalonego JIT (`untilSteady` z `tests/helpers/alokacje.mjs`; sprawdzenie: `node --concurrent-recompilation-delay=200 --test …`).
- Strażnicy przekrojowi z grafem importów (`scripts/webgpu/grafGry.mjs` `korzenieGry`): `graBezGlsl` i `graBezHeksow` — `gra.html`, `ruch-v2.html`, strony dem i każdy plik `src/**` (`calySrc`); `szewRenderu` — `gra.html`, strony dem i kod obrazu `src/3d`, `src/vfx`, `src/render` (licznik strony: `gra.html` → `src/gra/start.js`); `core3dBezKadlubow2d` — graf od `src/3d/core3d.js` nie sięga silnika kadłubów 2D. `overlayContextMerge`, `wizualiaFxRandom`, `rozgrzewka` sprawdzają pliki z listy albo cały `src/` tekstem, bez grafu.
- Nowa gra w przeglądarce: `node scripts/webgpu/gra-zrzuty.mjs [--sceny …]` (własny Vite, Chrome headless z WebGPU: zrzuty scen, pomiar klatek i kroku fizyki, błędy konsoli, pipeline'y w klatce — kod wyjścia 1 przy błędzie); dawny harness scen starej gry `zrzuty.mjs` jest w tagu. Wspólny rdzeń: harness CDP (`scripts/webgpu/wspolne.mjs` — Chrome, zrzuty `screenshotPng`, logi, `waitFor`; `dema/rdzen-cdp.js` — Vite i nawigacja), narzędzia dem (`scripts/webgpu/*-demo.mjs`, `statki-3d-zrzuty.mjs`, `statki-szkielet-gify.mjs`); pipeline'y synchroniczne w klatce — ma być 0. Porównanie obrazów: `scripts/webgpu/porownaj.mjs`. A/B dwóch wersji — przebiegi PO KOLEI, nie dwa harnessy naraz.
- Chrome narzędzi idzie przez KOLEJKĘ NA CAŁY KOMPUTER (`dema/kolejka-chrome.js`, decyzja użytkownika 2026-12-14: „2 chromy naraz maks” — każdy Chrome z grą deklaruje ~10–11 GB): najwyżej 2 procesy z Chrome naraz, wszystkie sesje i worktree (`HULLFALL_CHROME_MAX`, 0 = bez kolejki). Harness może czekać na miejsce (komunikat `[kolejka Chrome]` na stderr) — nie ubijaj go za to. Nowe miejsce startu Chrome → `czekajNaMiejsceChrome(profil)` przed spawn, `closeChrome` na końcu (`dema/rdzen-cdp.js`), port tylko z `dema/port-chrome.js`.
- Wydajność: nakładka wydajności nowej gry (`P` — FPS i skoki klatek, reguła `interfejs-gry`), `Core3D.gpuFrameMs` (+ `gpuComputeMs`) (reguła `core3d`). Porównuj czasy funkcji A/B na tej samej klatce, nie sam FPS.
- Zrzuty i wyniki pomiarów tylko do `.tmp/` albo scratchpada (`.tmp/`, `tmp/`, `output/` są w `.gitignore`); skrypt, który ma zostać narzędziem → `scripts/`.

## Konwencje PR i lista kontrolna

- Zmiany małe i izolowane; API bez zmian bez potrzeby i opisu skutków; rozgrywka w rdzeniu 3D, obraz bez wpływu na wynik.
- [ ] Brak nowych rendererów poza `Core3D`; nowy kod renderu w TSL; nowe materiały i obiekty w rozgrzewce.
- [ ] Szew gra ↔ render nie rośnie (`tests/szewRenderu.test.mjs`): moduł `src/3d` / `src/vfx` nie czyta nowych zmiennych gry z `window` ani DOM, nie importuje nowych modułów `src/game` / `src/ai` bez klasy i powodu.
- [ ] Brak alokacji w pętli render / update tam, gdzie były bufory i pule.
- [ ] Moduły rdzenia symulacji (`src/okrety-szkielet/**` i logika symulacji nowej gry) nie importują three ani nie czytają `window` / DOM.
- [ ] Brak regresji sterowania i kolizji; spójność osi i obrotów (model, dysze, trafienia).
- [ ] Mierzalna poprawa albo brak regresji FPS.
- [ ] Wiedza o obszarze dopisana do jego reguły w `.claude/rules/`, zasada przekrojowa — tutaj.

## Indeks reguł obszarów (`.claude/rules/`)

| Reguła | Obszar |
|---|---|
| `gra-3d` | Nowa gra 3D: strona `gra.html` i powłoka `src/gra/`, okręty na szkielecie z płytami (`src/okrety-szkielet/` — czysty rdzeń: rozkazy na wejściu, migawka na wyjściu; obraz `src/3d/okretySzkielet/`), jedna kamera perspektywy (zablokowana 40° / wolna pod Altem), jeden świat 3D, moduły gry, narzędzie zrzutów, znane długi |
| `naped-gry` | Nowa gra 3D — napęd i lot między planetami (krok 2): TRAVEL TO, hipercruise i warp w rdzeniu, trasy omijające kule ciał, obraz skoku „kilwater” |
| `duzy-uklad` | Nowa gra: układ dużych planet (F2), tabela ciał |
| `plusk-wody` | Nowa gra: strzały w wodę, okręt w wodzie |
| `grunt-i-woda` | Nowa gra: okręt wbija się w ziemię i wodę |
| `walka-3d` | Nowa gra 3D — walka (krok 3): wieże na gniazdach (pełna poza mocowania, linia przez własny kadłub), pociski i rakiety w ruchu względnym, świat okrętów w biegu (dodaj / usuń, pary styku z siatki), graf płyt i belek raz na rodzaj (pule GPU), WeaponFx, blokada broni w skoku, hak `__gra.walka`; bomby atomowa / plazmowa (5 / 6: `walka/bomby.js`, `src/3d/bomby/`) |
| `superbronie-gry` | Nowa gra 3D — Hexlance i Gungnir na Atlasie, uzbrojenie Marsa i bateria Deimos, gesty celownika, przebicie tarcz i cięcie kadłubów |
| `supercapital-tn` | Nowa gra 3D — superkapitał Terra Novy („Aquila”): generator w Blenderze, eksport, wieże, widoczne belki |
| `obrona-punktowa-gra` | Nowa gra 3D — obrona punktowa: CIWS na gniazdach bije rakiety i myśliwce, kontrakt małych celów (`walka/maleCele.js`) |
| `interfejs-gry` | Nowa gra 3D — interfejs (krok 4): kokpit (hologram okrętu, napęd, grupy broni), radar w kopule, skan X, namiar celu (encje po okręcie), znaczniki w świecie i celownik w rzucie kamery perspektywy, układ deweloperski klawiszy F4–F10; czujka w perspektywie — plan na osobną rundę |
| `ai-gry` | Nowa gra 3D — AI okrętów (krok 5): pilot i mózg NPC w rdzeniu (`src/okrety-szkielet/ai/`), strony konfliktu i wykrywanie, dystans bojowy i spust z zasięgu po mnożniku (`walka.lot`), omijanie kul i płyty ringu, wrak milknie i dryfuje, moduł strony `src/gra/ai/` (F1 / F3, przełącznik kukieł) |
| `webgpu-tsl` | Render WebGPU + TSL: zasady, pułapki three r183 / TSL / WGSL (1–48), rozgrzewka pipeline'ów, pisanie modułów 3D (ładuje się przy całym `src/3d/`, `src/vfx/`, `dema/`) |
| `core3d` | Core3D: klatka i passy, post i bloom, efekty GPU (`Core3D.fx`), maska słońca i cień kadłubów, wydajność renderu |
| `render-worker` | Render w workerze: szew gra ↔ render, migawka, strumień rozkazów, sloty, rytm obrazu |
| `uklady-gwiezdne` | Układy gwiezdne: rejestr `starSystems.js`, jeden układ na stronę (inny = przeładowanie), dom gracza, treść ręczna tylko w Sol, założenia Sol do zdjęcia |
| `planety` | Planety, słońce, księżyce, małe ciała, atmosfery Jowisza i Saturna, generator map |
| `slonce-gry` | Nowa gra 3D — Słońce: tarcza z granulacją i korona, blask w poście, sonda zasłonięcia, znacznik tarczy w alfie, smugi („god rays”), przełączniki (wariant, blask, barwa, smugi) |
| `rozmycie-ruchu` | Rozmycie ruchu przy ogromnych prędkościach |
| `szklo` | Szkło: szyby okrętów i budynków |
| `jacht-tn` | Jacht „Stella Nova” (nowa gra): tłukące się szyby, pomieszczenia i dekompresja, ludzie na pokładach |
| `generator-planet` | Generator planet z ziarna (inne układy gwiezdne): rodzaje, wypiek map na GPU, materiały z hakami grafów gry, ruiny, olbrzymy na wspólnym silniku atmosfery, rzeki ze spływu wody i mozaika biomów (terran / ocean), prowincje roślinności, pasma gór ze śniegiem, pustynie, planety z plików map, dema (niewpięty) |
| `planeta-seamless` | Scena planety z lotem z orbity na grunt: teren, woda, rośliny, chmury, profil |
| `planeta-z-bliska` | Planeta generatora z bliska (demo, niewpięte): okna mapy pod kamerą, widok orbitalny, pogoda, miasta i oblężenie, mapa terenu |
| `mars-proba` | Mars w grze i demie: rzeźba z pomiaru, jeziora, kratery, barwy i niebo (F2) |
| `regolit` | Merkury i Luna w skali lotu: bez powietrza i wody, kratery, cienie, próżnia |
| `ziemia-proba` | Ziemia w prawdziwej skali, gryz z lotem do środka |
| `plan-miasta` | Plan miasta (`src/game/cityPlan/`, niewpięty): strefy, drogi, kolej, korytarze powietrzne, działki |
| `grunt-miasta` | Grunt, drogi, osiedla 3D i gęstość |
| `budowa-planeta` | Start z orbity, teren, światło i woda |
| `niebo` | Wypiekacz nieba, tło kosmosu |
| `ring-halo` | Ring „Halo” (Ziemia, Mars, Jowisz w budowie — archetyp BUDOWA): świat ringów, kolizje, render |
| `doki-portow` | Doki portów bez ringu (krzyż, okrąg, koło z wlotem): geometria, ścieżki bańki, kolizje, model |
| `stocznia-ringu` | Port przy ringu z drogą w środku i stocznią (prototyp, demo, niewpięty): rzędy doków dociśnięte do ringu, droga nad kręgosłupem z rurami, hala K-7 jako wjazd, suchy dok floty, stocznia z dokami refitu (Ziemia: zamknięta, Jowisz: fabryka taśmowa) |
| `ring-terra-nova-21` | Ring Terra Novy nad Planetą 21 (nowa gra): podejścia F2, bramy G, miasto na zawiniętym tarasie, ruch uliczny, montaż części |
| `dzielnice-ringu` | Dzielnice ringu Ziemi (prototypy, demo, niewpięte): wspólny zestaw i strona dema z wtyczkami, huta ze składami rudy, kontrakt wtyczki (układ, bryły, ruch), zatoki ciężarówek, przystanki kolei i połączenie z zewnątrz |
| `huta` | Huta na ringu Ziemi (demo, niewpięta): fizyczna ruda, wytop, formowanie i walcowanie, czysta stal, dzielenie (arkusze, chwytaki, kasety), zwijanie (kręgi), kompleks z jednym kotłem (`dema/huta.html?bateria=0`: poziom gameplayu, estakada rudy, komin z separatorem gazu, magazyn wyrobów) |
| `huta-bateria` | Bateria trzech pieców huty (demo, niewpięta; stan domyślny `dema/huta.html` i `?d=huta`): układ, trzy kotły na jedną walcownię (glin, stal, miedź), egzemplarze wnętrza komory i gazu, rury gałęzi z kolektorem, sterownik i księga baterii, stanowiska rudy z pasem dokowym, magazyn trzech metali z koszem złomu, wariant dzielnicy |
| `k7-obsluga` | Hala K-7: obsługa paliwowa stanowisk, ramiona SCARA, przewody, hala z Blendera |
| `pyl-hal-k7` | Pył i para w halach K-7, źródła gazu, światła i pola siłowe hali |
| `gaz-przestrzeni` | Gaz w otwartej przestrzeni (port dema gazy-transport): pole z transportem gęstości, sceny pasa i ringu Jowisza w budowie, mapy i warstwa |
| `pas-asteroid` | Pas asteroid: pole, olbrzymy, wydobycie, rumowiska, populacje, NEA, nowy typ skały |
| `komety` | Komety |
| `ruch-v2` | Ruch v2 — jedyna ekonomia gry: rynki (`addMarket`), API rynku, kursy i zlecenia, most i worker, rozgrzewka świata, zapis ekonomii, napędy ruchu, pola górnicze i wyrwy, towary i receptury, obsada (workforce), flota przewoźników (odkup strat, fracht), bramka bilansu (także wariant długi) |
| `ruch-banka` | Statki ruchu v2 w grze: bańka przy portach i w studniach planet, zapas floty i postój, stanowiska, trafienia, taran, awans do NPC, kadłuby ruchu, proxy 3D |
| `baza-piratow` | Baza piratów (misja 1) i planetoida Hidalgo: budowle, szyja, teren skały, powietrze |
| `kadluby-belki` | Kadłuby na silniku belek: trafienia, kratery, odrost, bryły 3D, mapa ran, integracja z grą |
| `kreator-kadlubow` | Kreator kadłubów (demo, niewpięty): format projektu, klocki i strażnik „bez czitowania”, kompozytor TSL, sieć systemów (kable i rury), przyjazny edytor „Stocznia” (przeciągnij i upuść), budowa w workerze z pamięcią etapów, warstwa barw (palety nacji, pędzel), statki cywilne (rola, ładunek, presety frachtowców) |
| `ciala-swiata` | Budowle na silniku belek: kawałki, kotwice, broń, rozpad, skóry |
| `woksele-zawalen` | Wiązane woksele na GPU (`src/3d/woksele/`): solver, obraz, demo; w misji 1 obraz bazy piratów (skóra z wypieku, zdarzenia trafień), rozgrywka bez zmian |
| `wybuchy-gaz` | Wybuchy WebGPU i gaz 3D: domeny, przeszkody, zbiorniki paliwa, dym zgniotu |
| `flota-ai` | Szyk floty, formacje, omijanie przeszkód, rozkazy RTS, AI poza krokiem fizyki |
| `mysliwce` | Myśliwce: pilot, role, bomby, eskadry gracza |
| `mysliwce-gra` | Nowa gra: eskadry pod Z, bombowce, wrogie maszyny (rdzeń `mysliwce/`) |
| `pilot-mysliwca` | Gracz za sterami myśliwca (prototyp) |
| `bron-gracza` | Zasięgi broni, kierowanie ogniem, celownik, tryby okrętu pod ŚPM |
| `systemy-f` | Systemy F i modyfikatory okrętu |
| `zasilanie-okretu` | Zasilanie okrętu: włącz / wyłącz (−), sygnatura i osłona gazu w wykrywaniu, lampy pokładowe, alarmy z kogutami, prąd z komory reaktora po siatce belek, światło bojowe floty, reflektor dziobowy (;) |
| `statek-gracza` | Statek gracza: lot, zapis wyposażenia, zapis gracza (pozycja, kredyty, ładownia, kampania — klucz `game`), WYPOSAŻENIE |
| `pociski` | Pociski, kolizje, nośnik prędkości, przebicia, IFF, ładowanie broni |
| `efekty-broni` | Efekty broni (WeaponFx), receptury, wygląd pocisków |
| `rakiety` | Rakiety i torpedy, salwy, Supernowa, obrona punktowa; „Niszczyciel” z wybuchem „Fala” (demo, niewpięty) |
| `tarcze` | Tarcze: pula slotów, przebicie, wygląd; nowa gra — pole 3D dookoła okrętu (rdzeń, przebicie na CPU, obraz) |
| `maskowanie` | Maskowanie: wygląd, efekty, wizjer |
| `warp` | Warp gracza, TRAVEL TO, wezwania wsparcia, warp „Nurt” w Core3D |
| `warp-efekty` | Efekty boków kadru w skoku gracza (W1 haze DIST, W2 smugi, W3 zorza): przepływ równoległy do kursu, `?warpFx=`; przylot i wylot „jak w Gwiezdnych Wojnach” (domyślnie, dawny wygląd `?warpSW=0`); niewrażliwe drobiny przylotów i odlotów NPC (bez ośrodka, `?warpDrobiny=0`); kilwater skoku gracza i lejek ze śladem (demo `warp-lejek`) |
| `hipercruise` | Obraz hipercruise'u: warstwa warpa w trybie `hyper`, opływ kadłuba (DIST), plazma dysz w locie, A/B `?hcStary=1` |
| `mapa-gwiezdna` | Mapa gwiezdna (`src/game/sector/`, demo): sektor z ziarna, punkty skoku, paliwo, mgławice, burze, mgła eksploracji, floty |
| `strefa-w-grze` | Strefa międzygwiezdna w grze: strony układu i pustki, tryby, przejścia, zapis |
| `strefa-obraz` | Obraz strefy w Core3D (`src/3d/sector/`, blok migawki `zone`) |
| `strefa-efekty` | Efekty przejść strefy (`src/3d/zoneFx/`) |
| `straz-graniczna` | Straż graniczna na granicy układu |
| `scena-wojna` | Scena „Wojna”: floty z warpa, bitwa w głębi (tłum nad i pod płaszczyzną, planeta w głębi), bohaterowie, ujęcia kamery |
| `fregata-zwiadu` | Fregata zwiadu w ładowni Atlasa |
| `silniki` | Silniki MAIN / WARP / SIDE, zapłon i gaszenie; marki silników frakcji — sześć dysz i strug w trybach normalny, boost, hipercruise, warp (demo, niewpięte) |
| `zniszczenia-kadluba` | Efekty zniszczeń kadłuba: rozszczelnienie, kontencja silnika, urwany hardpoint w stylach „Gaz” i „Impuls” (`src/3d/damageFx/`); „wnętrzności” okrętu w nowej grze — rdzeń reaktora, silniki, śmierć z wybuchem i dymem (`src/okrety-szkielet/wnetrznosci/`, `src/gra/wnetrznosci/`) |
| `drony-naprawcze` | Rój dronów naprawczych (R) |
| `roj-przeladunkowy` | Rój dronów przeładunkowych (demo) |
| `autostrada` | Autostrada wokół Ziemi (demo, niewpięte): sieć węzłów, ruch IDM i sygnalizacja K-7, Atlas na czerwonym, style wyglądu pasów, ślady z historii pozycji, układ „rama” pod stocznię K-7 (geometria pasów przez `geo`) |
| `przeladunek-portow` | Przeładunek w portach (E12): ładownie floty, rój przy stanowiskach, stoły i taśmociągi, luk Atlasa z ładunkiem |
| `ciagniki` | Ciągniki kosmiczne (demo, niewpięte): małe ciężarówki z 1–5 naczepami, kinematyka przegubów, malarz sprite'ów |
| `kolej-ringu` | Kolej ringu Ziemi w demie dzielnic (niewpięta): magistrala towarowa na kratownicy z bocznicami, pętlami i halami zdawczymi, obejście wózków stoczni, kolej habitatu przez pylony (obrót składu, wyjazd bokiem stopy, estakada), ludzie habitat ↔ dworzec, bilans |
| `transport-ladunku` | Standard ładunku (materiał wstępny, niewpięty; robocze): kontener → moduł → sekcja, odmiany nośnika, sprzęg i gniazdo sekcji w kadłubie, kruszarka, plansza wymiarów, poprzeczka jakości transportu |
| `mostki-reaktor` | Mostki i rdzeń reaktora |
| `wraki` | Wraki: gorące, śpiące, zimne |
| `zlomowanie` | Złomowanie jako proces: komputer złomiarski (plan cięć z komórek kadłuba), podawanie wraku do dziobu, wysięgniki z laserami tnącymi, sekcje jako ciała belek, paszcza |
| `kontenery-lup` | Kontenery-łup: ładunek zniszczonych statków ruchu w przestrzeni, manifest encji, gniazdo ZBIÓRKA (wiązka, drony) |
| `kapsuly-ratunkowe` | Kapsuły ratunkowe: wyrzut po śmierci statku (bez pirackich), lot do stacji (objazd ringu i doków), obraz, radar, rozliczenie bez obrazu w workerze ruchu |
| `mgla-wojny` | Mgła wojny |
| `kontakt-czujnikow` | Czujniki w grze: CZUJKA na PPM (struna w stronę myszki — statki i budowle, błona 360° — ciała niebieskie), GRANICE WYKRYCIA (tafla: szara — ich kontakt, czerwona — ich wzrok, obustronnie) i KONTAKTY (obłok szarych X-ów); widok `src/ui/czujkaView.js`, obraz `src/3d/czujniki/` na warstwie nakładki; demo propozycji |
| `radar-cic` | Radar taktyczny kokpitu, skan X, mapa CIC |
| `zasieg-czujnikow` | Zasięg czujników (radarów) jak w Starsectorze: czujniki × sygnatura × osłona, KONTAKT / IDENTYFIKACJA, suma stref radarów, obraz czujników z gry, prototyp `?radarZasiegi` (ocena obustronna: wachlarz / struna / błona, warstwa ZASIĘGI w CIC, scena) |
| `kamera` | Kamera: zoom, rig, reżyser kadru, wstrząsy, kop warpa; kadr bitwy nowej gry |
| `pyl-kosmiczny` | Pył kosmiczny: w nowej grze drobiny stojące w świecie 3D (wrażenie prędkości przy nieruchomym niebie, przełącznik w grze), pył starej gry (warstwy paralaksy) |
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
