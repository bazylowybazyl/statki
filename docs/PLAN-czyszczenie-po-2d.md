# Czyszczenie po 2D — przegląd i plan (2026-12-02)

Od 2026-12-02 kamera gry jest domyślnie pochylona (40°, reguła `core3d`, „POCHYLENIE KAMERY”). Przegląd (trzech
agentów, tylko czytanie; kluczowe pozycje „martwe” sprawdzone grepem) objął: obraz świata rysowany w 2D, HUD i UI
zakładające widok z góry, pliki graficzne. Archiwum wersji 2D: `Dokumenty\HULLFALL-archiwum` (+ D:\, F:\), git
`checkpoint-2d-2026-12-02` — wszystko usunięte niżej da się odzyskać.

Zasada nadrzędna: **sprite kadłuba to nie tylko obraz.** Z jego kanału alfa silnik belek buduje fizykę
(`HullBodies.createHull(encja, obraz)`, `src/game/hullBodies.js`), a w jego pikselach zapisane są gniazda, rdzenie,
mostki, dysze, ładownie i lampy (edytor gniazd, `scripts/lampy-*.mjs`, `wieze-proxy-ruchu.mjs`, `rdzenie-auto-ruchu.mjs`,
`hullFootprint`, cień SDF). Te 43 pliki (63,9 MB) zostają, dopóki fizyka nie ma innego źródła maski.

## A. Martwe — do usunięcia bez skutków dla gry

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
- rakieta Osa (`forceCanvas`): pocisk i smuga cząstek kanwy (`index.html:35526–35529`, 28266–28309);
- liny holownicze (`drawTowRopes`, 34168–34223);
- reszta cząstek CanvasVFX (pierścień rozkazu RAM, błyski startu i lądowania myśliwców, teleport dev) — po nich znika
  cały `src/vfx/canvasParticleSystem.js`;
- dron zwiadowczy (trójkąt na kanwie, `spotterDrone.js:213–275`), stacje gracza (`drawPlayerStations2D`, 18242–18264);
- duchy rozkazów RTS — płaski sprite obrócony kątem świata (`drawCicShipSilhouette`, `index.html:24952`, 25006);
- skóra kadłuba ze sprite'a (domyślny obraz każdego okrętu i wraku), proxy statków ruchu, impostory sceny „Wojna”,
  maskowanie na skórze — wraz z modelami (`docs/SPIS-modeli-3d-statkow.md`).
UWAGA: `drawNPCPretty` w pętli rysunku 2D LENIWIE buduje kadłub NPC, od którego zależą kolizje (`index.html:34364–34392`;
`renderBugfixGuards.test.mjs`) — przed zdjęciem rysunku 2D budowa idzie do kroku gry.

## C. HUD — poprawić pod pochylenie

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

Opcja „Statki 2D / 3D” do czasu modeli z Blendera; tryby kamer K `top` i `tactical` (dublują domyślne pochylenie);
pierścienie wokół okrętu i ramki celów (elipsa na płaszczyźnie czy koło ekranu); sylwetki ze sprite'a w panelach
(„BATERIA GŁÓWNA”, WYPOSAŻENIE, hangar, wybór okrętu); edytor stacji (widok z góry czy pochylony); `turretCanvasPreview`
+ 7 modułów `*Sprite2D.js` + 22 atlasy wież (27 MB, tylko dema i testy); 16 PNG frakcji i `corvus.png` (wzory do
modeli frakcji?); podglądy konceptów z Blendera w `assets/ships3d/` (51 MB); dema z zepsutymi ścieżkami
(`ringprocedural.html`, `ruch-kosmiczny.html`).

## Znalezione przy okazji

- Ścieżki tekstowe bez kopii w `public/` (wrota ładowni `cargoBays.js` — `assets/ships/*_empty.png`, pokłady dawnych
  modeli `autoHulls3D.js` / `fleetHulls3D.js`) najpewniej nie działają w zbudowanej paczce Electrona (404) — do
  sprawdzenia uruchomieniem.
- Profil `capital_carrier` i `supercapital` — czy są spawnowane, do sprawdzenia w kodzie przed usunięciem `carrier.png`.
