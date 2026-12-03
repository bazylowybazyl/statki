# Czyszczenie po 2D — przegląd i plan (2026-12-02)

Od 2026-12-02 kamera gry jest domyślnie pochylona (40°, reguła `core3d`, „POCHYLENIE KAMERY”). Przegląd (trzech
agentów, tylko czytanie; kluczowe pozycje „martwe” sprawdzone grepem) objął: obraz świata rysowany w 2D, HUD i UI
zakładające widok z góry, pliki graficzne. Archiwum wersji 2D: `Dokumenty\HULLFALL-archiwum` (+ D:\, F:\), git
`checkpoint-2d-2026-12-02` — wszystko usunięte niżej da się odzyskać.

Zasada nadrzędna: **sprite kadłuba to nie tylko obraz.** Z jego kanału alfa silnik belek buduje fizykę
(`HullBodies.createHull(encja, obraz)`, `src/game/hullBodies.js`), a w jego pikselach zapisane są gniazda, rdzenie,
mostki, dysze, ładownie i lampy (edytor gniazd, `scripts/lampy-*.mjs`, `wieze-proxy-ruchu.mjs`, `rdzenie-auto-ruchu.mjs`,
`hullFootprint`, cień SDF). Te 43 pliki (63,9 MB) zostają, dopóki fizyka nie ma innego źródła maski.

## A. Martwe — do usunięcia bez skutków dla gry — ZROBIONE 2026-12-02

Wyjątki od listy: ramka podziału ekranu (barwa gracza) została, zniknął sam napis „P1/P2 CAM”; gałąź `drawOnscreen`
znaczników kontaktów usunięta razem z parametrem; `hudNavTime` zdjęty też z PerfHUD i narzędzi; z manewru „łuku”
zostały liczniki odnowienia (`cooldowns.dash` — szarża).

Kod:
- platformy obronne misji najemnika — `mercMission.weaponPlatforms` tylko się zeruje (`index.html:20693`, 20776)
  i filtruje (29434), nic ich nie tworzy: rysunek 35209–35241, `applyDamageToPlatform` (28143), AI (29360–29434),
  pętla pocisków (28449), wiązki (11468), miejsca 23760, 24144, 26937, 30358, 36345; atrapy w
  `tests/helpers/beamShotHarness.mjs`, `projectileMechanicsGame.test.mjs`, `bulletStepOverheads.test.mjs`;
- stare stacje 2D — `if (!window.USE_STATION_3D)` (`index.html:35192–35207`, flaga stale `true`, 8114);
- `HUD.navArrows` (`index.html:5470–5517`, wywołania 31509, 35556) — tablica nigdy nie zapełniana;
- `drawFogOfWar`, `drawSensorRanges`, `drawGhosts`, `drawProbes` (`src/game/sensorSystem.js:276–324`) — bez wywołań;
- gałąź `drawOnscreen` w `src/ui/contactMarkers.js:305–320` (gra i test wołają z `false`);
- sprite 2D gracza bez kadłuba belek i proceduralne pody (`index.html:35407–35516`, `USE_SHIP_SPRITE` 6743,
  `ship.pods`) — rysuje się tylko kilka klatek przy przeładowaniu sprite'a (zostawić licznik `render2dPlayerTime`,
  `tests/perfInstrumentation.test.mjs:286`); niewidoczny pasek HP w układzie kadłuba (35393–35404);
- zapas kanwy Hexlance'a (`src/game/superweapon.js` 102–181, 204–216, 256–269, 551–659; wywołanie `index.html:35534`);
- gałęzie zapasowe CanvasVFX: torpeda i rail w `drawBulletVisual`, błyskawice (`canvasParticleSystem.js:401–451`,
  323–356, 168–175);
- płaski błysk kanwy dokładany do wybuchu myśliwca obok rekordu 3D `droneBlast` (`index.html:27795–27797`);
- drobne: `isCanvasWeaponVfxEnabled` (13942), `CANVAS_WEAPON_VFX_ENABLED` (13937, sufit w `szewRenderu.test.mjs:77`),
  `window.spawnParticle` / `spawnShockwave` przypisywane co klatkę (33282–33283), nieaktualny komentarz (1395);
- ramka i napis debug „P1/P2 CAM” w podzielonym ekranie (`index.html:35151–35159`);
- manewr „łuku” (`ship.agility.active` nigdy `true`, `shipEntity.js:187`; `updateAgilityLogic` od `index.html:23328`).

Pliki (181, 117,4 MB):
- `src/assets/asteroids/*.png` (70, 77,7 MB) + martwa tabela `ASTEROID_TEXTURE_FILES`, `texturePath`,
  `getAllTextureFilenames` (`src/data/asteroidTypes.js`);
- ikony broni `assets/weapons/*.svg`, `supercapitalmain.png` i ich kopie w `public/` (18) + `WEAPON_ICON_PATHS`
  (`src/data/weapons.js:673–719`, `index.html:1607, 1620`);
- duplikaty i resztki: `assets/pirate_destroyer.png` + `public/` (2), `assets/fighter.png` + `public/` (2),
  `public/assets/damaged.png`, `public/assets/npc_{friendly,hostile}.png`, `assets/planet-icons/*.svg` (8),
  `assets/weapons/yamato-atlas-v1.png`, `assets/_alpha_fix_backups_20260703/` (5, poza gitem);
- `assets/synthcity/textures/*` (61 — kopie albo nieużywane; demo czyta `public/`);
- `public/assets/planety/images/*` (9), `solar/sun/sun_color.jpg`, `solar/mercury/mercury_normal.jpg`.

## B. Zastąpić 3D, potem usunąć 2D

- myśliwce (6 doktryn, `drawFighterSprite`, wieżyczka kanonierki) i bomby lotnicze — sesja „myśliwce 3D”;
- ~~rakieta Osa (`forceCanvas`): pocisk i smuga cząstek kanwy (`index.html:35526–35529`, 28266–28309);~~ — ZROBIONE
  2026-12-03: lekka rakieta `bulletRocket` (lot i naprowadzanie bez zmian), obraz w WeaponFx (bełt + plazmowy ogon),
  reguła `efekty-broni`, „LEKKA RAKIETA I BŁYSKI W ŚWIECIE”;
- liny holownicze — ZROBIONE 2026-12-03: rekordy ROPE ramki pracy `trafficWork` (`appendTowRopeRecords`), kabel w partii
  `ArmStruts` (`src/3d/trafficWork3D.js`), oba tryby renderu; `drawTowRopes` usunięte;
- ~~reszta cząstek CanvasVFX (pierścień rozkazu RAM, błyski startu i lądowania myśliwców, teleport dev) — po nich znika
  cały `src/vfx/canvasParticleSystem.js`;~~ — ZROBIONE 2026-12-03: rekord `GLINT` (błysk / fala w 3D), wybuch drona
  rekordem `DRONE_BLAST`, `canvasParticleSystem.js` usunięty, PerfHUD bez rzędów kanwy (`tests/czyszczenieKanwy2d.test.mjs`);
- dron zwiadowczy — ZROBIONE 2026-12-03: korpus 3D (`src/3d/spotterDrone/`: delta z kopułką czujnika i dyszą, aktywny
  dron z błękitnym akcentem i kogutem; 40 j. nad płaszczyzną), ramka klatki gry → blok migawki `spotter` (worker) albo
  obraz na stronie (off); na kanwie został HUD (zasięg, napis stanu, pasek HP — przy wysokości korpusu); reguła
  `mgla-wojny`, § „Dron zwiadowczy”;
- stacje gracza — ZROBIONE 2026-12-03: bryła z modelu stacji (`stations3D.js`, klon rozgrzanego szablonu —
  `playerStationTemplateReady`), zielone okręgi zdjęte z kanwy (`drawPlayerStations2D` — nazwa i doki); reguła `stacje`.
  Oba: `node scripts/webgpu/dron-stacja-gra.mjs [--query renderWorker=1]` — 0 pipeline'ów w klatce strony i workera;
- duchy rozkazów RTS — płaski sprite obrócony kątem świata (`drawCicShipSilhouette`, `index.html:24952`, 25006);
- skóra kadłuba ze sprite'a (domyślny obraz każdego okrętu i wraku), proxy statków ruchu, impostory sceny „Wojna”,
  maskowanie na skórze — wraz z modelami (`docs/SPIS-modeli-3d-statkow.md`).
ZROBIONE 2026-12-03: leniwa budowa kadłuba NPC na belkach wyszła z rysunku nakładek (`drawNPCPretty`) do `loop()` —
`buildPendingNpcHulls()` raz na klatkę przed krokami fizyki (także w pauzie), w tym samym budżecie 6 ms; rysunek to już
tylko nakładki HUD (paski, gniazda dev) i sprite myśliwca (sesja myśliwców). Strażniki: `renderBugfixGuards`,
`renderPerfGates`, `fighterCombatFixes`.

## C. HUD — poprawić pod pochylenie — ZROBIONE 2026-12-02

Wspólny pomocnik `src/ui/planeShapes.js` (reguła `core3d`, „HUD NA PŁASZCZYŹNIE”). Zrobione: okrąg zasięgu broni, fala
skanu X, nakładki rozkazów (orbita, strefa dojścia — ścieżka kończy się na brzegu elipsy), zaznaczenie RTS i
`radarRangeView.hullHalf` (obrót kadru i pochylenie), sylwetki i duchy rozkazów, zwiad (koła, kliny, celownik oka),
duchy torped, kompas łuków (namiar ekranu → namiar płaszczyzny; test w `shipModes.test.mjs`), wydobycie (znaczniki
z wysokością skały, kursor promieniem widoku w skałę), znacznik stacji gracza, dron zwiadu, podpis planety z ringiem,
odstęp pasków HP, nakładka gniazd NPC (dev), pierścień CanvasVFX. Przy okazji: nakładka czujników (granice wykrycia,
czujka, kontakty — 3D na warstwie nakładki) liczyła koła w px ekranu bez pochylenia — shadery liczą teraz w px
płaszczyzny (`czujnikiPlane`). Pominięte zgodnie z § E: bąble chmar myśliwców, edytor infrastruktury, `?radarZasiegi`,
pierścienie i stabilizator wokół okrętu, ramki celów, CIC. Zrzuty: `.tmp/webgpu/hud-izo*`, `.tmp/webgpu/izo-wydobycie-2`.

Znalezione i poprawione tego samego dnia: przejęte skały wydobycia rysowały się na prawdziwej wysokości, bez
przesunięcia skał pasa — obraz ~190 px (przy zoomie 0,34) poniżej miejsca skały w rozgrywce, skok przy przejęciu. Teraz
obraz wydobycia (skały, odłamy, okruchy, drony, lasery, piła, wybuchy, górnicy NPC) i końce piorunów burzy pasa
przesuwają się jak skały pasa (`src/render/miningTilt.js`), a światło w pyle pasa liczy kolumny wzdłuż promienia widoku
(snopy reflektorów wróciły; reguła `core3d`). Zrzuty: `.tmp/webgpu/izo-wydobycie-3`, `.tmp/webgpu/wydobycie-worker`,
`.tmp/webgpu/wydobycie-ab*`, `.tmp/webgpu/wydobycie-izo0`.

Przegląd (stan przed poprawkami):

Pozycje są dobre (ok. 110 rzutów przez `worldToScreen*`), psują się rozmiary: 21 żywych kół `r · zoom` powinno być
elipsą (oś pionowa × cos tilt), 5 kątów świata idzie na ekran bez `screenAngleFor`. Wspólny pomocnik: elipsa na
płaszczyźnie (`ctx.ellipse(sx, sy, r, r·cos, 0, a0 − roll, a1 − roll)`; płaskie kształty —
`translate; scale(1, cos); rotate(kąt − roll)`, obrys po `restore`).
- okrąg zasięgu broni (`index.html:35754–35800`, `circleArcInRect`, `strokeHudDashedArc`; `renderPerfGates.test.mjs`);
- fala skanu X (`scanOverlay.js:124–153` — przy pochyleniu łamana z rzutów);
- nakładki rozkazów: orbita, pierścień podejścia, strefa dojścia (`commandOverlay.js:122, 181, 190–207`);
- zaznaczenie RTS i `radarRangeView.hullHalf` — pół wymiaru bez obrotu i pochylenia (`index.html:25123`, 13117);
- zwiad: 6 kół i klin dalekiego skanu (`index.html:31865–32026`, 31964–31982);
- wydobycie: rzut bez wysokości skały (`index.html:32351`, 32389) i celowanie myszą w płaszczyznę z = 0;
- duchy torped (`index.html:32182–32199`), kompas łuków w celowniku (`weaponReticle.js:203–232` — sektory przesunięte
  do ~12°), bąble chmar myśliwców (25433–25462), znacznik stacji gracza (18246), dron zwiadu (`spotterDrone.js:222–247`),
  siatka edytora infrastruktury (`infrastructureUI.js:1002–1057`), prototyp `?radarZasiegi`, drobne (podpis planety
  z ringiem 34248, odstęp pasków HP 34319, nakładka gniazd NPC dev 34264–34295).

## D. Zostaje

Sprite'y kadłubów jako źródło fizyki i danych (43 pliki), rekordy wież `Turret2D` (mimo nazwy nic nie rysuje),
`beamSpriteSkin2D.js` (topologia skóry dla 3D), smugi dalekich i zimnych wraków (do obejrzenia pod kątem), radar
kokpitu (tarcza PPI), CIC i jego warstwy, okno podglądu drona, mapa gwiezdna, edytor gniazd, HUD w pikselach ekranu
(celownik, menu, panele), punktowe znaczniki i linie (cele, IFF, liny celowania, ścieżki rozkazów), czujka i granice
(3D na warstwie nakładki), tła i mapy planet (86 plików, 230 MB — w tym mapy `?planety=stare`, wejścia generatora map).

## E. Do decyzji usera (pytania zadawane w rozmowie)

Decyzje usera (2026-12-02, odpowiedzi w rozmowie):
1. Statki tylko 3D — opcja „Statki 2D / 3D” znika, gdy sesje modeli z Blendera skończą; jednostki pirackie na razie
   modelami Terra Novy pomalowanymi na czerwono; Atlasa chwilowo nie ma — gracz dostaje flagowiec. Do zrobienia osobnym
   zadaniem (wpięcie modeli TN w grę).
2. Jeden przełącznik kamery — ZROBIONE: K = kamera gry pochylona ↔ z góry, Shift+K = kamery 3D (pościg, orbita, kino);
   „Z góry 3D” i „Taktyczna 3/4” zdjęte z klawiszy (reguła `wejscie`).
3. Pierścienie wokół okrętu i ramki celów — zostają w pikselach ekranu.
4. Sylwetki ze sprite'a w panelach — zostają do czasu obrazów z modeli.
5. Edytor stacji = zakładka INFRASTRUCTURE panelu stacji — USUNIĘTA („usuń infrastructure”): `src/ui/infrastructureUI.js`,
   `src/buildings/infrastructureView.js`, DOM i CSS nakładki, tryb kamery `infrastructure`, źródło wzroku stacji
   sensorowej (nikt jej nie stawiał). Pojemności magazynów dla ekonomii zostały — `src/game/stationCapacity.js` (te
   same liczby, odczyt z gry), Kadry na klawiszu 5.
6. Podgląd wież na kanwie, `*Sprite2D.js` wież i atlasy — NIE usunięte: korekta przeglądu — z atlasów rysuje wieże demo
   efektów broni (`dema/bronie-webgpu/turrets.js`), w którym inna sesja ma niezacommitowane zmiany; usunięcie po
   przejściu dema na wieże 3D (`weapons3D.js`).
7. PNG frakcji i `corvus.png` — zostają jako wzory.
8. Koncepty z Blendera `assets/ships3d/` — PRZENIESIONE do `Dokumenty\HULLFALL-koncepty\ships3d` (31 plików, sumy
   zgodne); skrypty `scripts/blender/{drone_carrier,vesper_*}.py` piszą domyślnie do `.tmp/ships3d/`.
9. `dema/ringprocedural.html` (three r128 z CDN, EffectComposer) i `dema/ruch-kosmiczny.html` — USUNIĘTE razem z wpisami
   w `dema/index.html`.

Pytania z przeglądu:

Opcja „Statki 2D / 3D” do czasu modeli z Blendera; tryby kamer K `top` i `tactical` (dublują domyślne pochylenie);
pierścienie wokół okrętu i ramki celów (elipsa na płaszczyźnie czy koło ekranu); sylwetki ze sprite'a w panelach
(„BATERIA GŁÓWNA”, WYPOSAŻENIE, hangar, wybór okrętu); edytor stacji (widok z góry czy pochylony); `turretCanvasPreview`
+ 7 modułów `*Sprite2D.js` + 22 atlasy wież (27 MB, tylko dema i testy); 16 PNG frakcji i `corvus.png` (wzory do
modeli frakcji?); podglądy konceptów z Blendera w `assets/ships3d/` (51 MB); dema z zepsutymi ścieżkami
(`ringprocedural.html`, `ruch-kosmiczny.html`).

## Znalezione przy okazji

- Ścieżki tekstowe w paczce Electrona — SPRAWDZONE 2026-12-03 (z kodu i konfiguracji, bez uruchomienia paczki): paczka
  bierze tylko `dist/` (`package.json` → `build.files`), a `vite build` kopiuje `public/` i pliki z `import` /
  `new URL(…, import.meta.url)` — pliku wskazanego samym tekstem w `dist/` nie ma. Wczytywane w biegu tekstem, bez kopii
  w `public/`: pokład ze sprite'a modeli 3D BEZ pliku GLB (`shipModels3DGame.js` → `loadImage(spec.sprite)`; sprite'y
  `autoHulls3D.js` / `fleetHulls3D.js` / `ships3D.js`, także `src/assets/ships/*.png`) i skrzydła luków ładowni
  (`bayBatch.tsl.js`, `scoutBay3D.js` → `CARGO_BAY_HULLS[…].sprite`). Skutek w paczce: model bez pokładu, luk bez
  rysunku, ostrzeżenie w konsoli — gra działa. Modele GLB (`shipGlb.js`, `new URL` z szablonem) i kadłuby ruchu
  (`trafficHullLayouts.js`) są w paczce. Wszystkich takich plików jest 48 (60,5 MB), a modele z GLB pokładu ze sprite'a
  nie wczytują — lista maleje z każdym modelem z Blendera. Naprawa po przejściu floty i ruchu na GLB: jeden moduł
  adresów z dokładną listą plików (`import.meta.glob([...], { query: '?url', import: 'default', eager: true })` w
  `try` — w Node bez Vite ścieżka zostaje) wołany w trzech miejscach wczytania, plus test „każdy sprite wczytywany w
  biegu jest na liście”. Kopie w `public/` — nie (duplikaty, § A).
- Profil `capital_carrier` — ZROBIONE 2026-12-03: martwy (żaden spawn nie daje tego typu), usunięty razem z
  `assets/carrier.png` (+ kopia w `public/`); profil `supercapital` żyje jako klasa (systemy, szyk, przelot), jako rama
  — nieustalone (typ `supercapital` lata ramą flagowca).
