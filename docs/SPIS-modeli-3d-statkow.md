# Spis statków i ich modeli 3D — przejście na kamerę pochyloną (2026-12-02)

Od 2026-12-02 gra domyślnie patrzy pochyloną kamerą (40°, reguła `core3d`, „POCHYLENIE KAMERY”). Kadłuby rysuje dziś
płaska skóra ze sprite'a (`src/3d/beamHullSkin.js`), więc pod kątem wyglądają jak ściśnięta naklejka — każdy statek
potrzebuje prawdziwego modelu 3D. Kierunek modeli: okręty skryptami w Blenderze („rocks” — pancernik TN, 2026-11-30),
obraz-wzór 3D przed modelem (z samego sprite'a wychodzi płasko), dawne modele `src/3d/ships3d/` nie są fundamentem
(user: „fresh start”). Droga wpięcia w grę: model przypięty do płaskiej siatki komórek silnika belek jak w demie
`dema/statki-3d.html?glb=…&fizyka=1`.

Stan 3D — skróty:
- **brak** — tylko sprite (płaska skóra);
- **dawny-r** — dawny model `ships3d` rzeźbiony ręcznie (`atlasHull3D.js`, `fleetHull3D.js`);
- **dawny-a** — dawny model `ships3d` z automatu (`autoHull3D.js`: płyta z alfy sprite'a + tarasy);
- **Blender** — model z Blendera (`.tmp/blender/<okręt>/eksport/<okręt>.glb`).

Źródła danych: profile `src/data/ships.js:209-279`, sprite'y NPC `index.html` (`HULL_SPRITE_PATHS_BY_ID`,
`getNpcHullRenderProfileId`, `model3DIdOf`), ruch v2 `src/data/trafficHulls.js`, `src/data/workHulls.js`, gracz
`src/data/playerHullCatalog.js`, rejestr dawnych modeli `src/3d/ships3d/ships/ships3D.js`, `fleetHulls3D.js`, `autoHulls3D.js`.

## 1. Gracz

| id | nazwa / klasa | sprite | płótno [j.] | stan 3D |
|---|---|---|---|---|
| `atlas` | Atlas, superkapitał gracza | `assets/capital_ship_rect_v1.png` | 1800 × 806 | dawny-r; próby w Blenderze bez plików na dysku |
| `corvus` | Corvus, fregata rakietowa | sprite Custosa (`terranfrigate.png`); osobny `assets/ships/corvus.png` niepodpięty | 216 × 161 | dawny-r (kopia Custosa) |
| `megafreighter_front` / `_wagon` / `_back` | megafrachtowiec: lokomotywa, wagon, ogon | `assets/megafreighter{front,wagon}.png`, `megafrieghterback.png` | moduł 2760 × 1554 | dawny-a × 3 |

Pozostałe kadłuby gracza to kadłuby NPC z tabeli 2 (Custos, Hasta, Bellator, Citadella, Colossus, zdobyczne
Marauder / Reaver / Iron Skull). Fregata zwiadu z ładowni = `terran_frigate`.

## 2. NPC kapitałowe

| id | nazwa / klasa | frakcja | sprite | płótno [j.] | stan 3D |
|---|---|---|---|---|---|
| `terran_frigate` | Custos, fregata | Terra Nova i frakcje niepirackie | `src/assets/ships/terranfrigate.png` | 192 × 143 | **Blender** `fregata-tn.glb` (261 tys. trójkątów, 12,8 MB; wieże w osi okrętu, gniazda gry na pierścieniach) |
| `terran_destroyer` | Hasta, niszczyciel | j.w. | `terrandestroyer.png` | 288 × 215 | **Blender** `niszczyciel-tn.glb` (399 tys., 19 MB), ocena usera czeka |
| `terran_battleship` | Bellator, pancernik (w ruchu też „krążownik”) | j.w. | `terranbattleship.png` | 624 × 385 | **Blender** `pancernik-tn.glb` (534 tys., 25,5 MB) — wzorzec stylu, demo `dema/statki-3d.html` |
| `terran_carrier` | Citadella, lotniskowiec | j.w. | `terrancarrier.png` | 1080 × 608 | dawny-a |
| `terran_supercapital` | Colossus, superkapitał | Terra Nova | `terransupercapital.png` | 1560 × 878 | Blender `colossus-tn.glb` (1,23 mln, 62,9 MB) — user: słabo („kanciasty”); szara bryła flagowca TN (1490 × 432 j., `.tmp/blender/flagowiec-tn/`, bez eksportu) |
| `pirate_frigate` | Marauder, fregata piratów | piraci | `piratefrigate.png` | 192 × 80 | dawny-r |
| `pirate_destroyer` | Reaver, niszczyciel piratów | piraci | `piratedestroyer.png` | 360 × 167 | dawny-r |
| `pirate_battleship` | Iron Skull, pancernik piratów | piraci | `piratebattleship.png` | 720 × 380 | dawny-r |
| `pirate_supercapital` | Iron Skull SC | piraci | `piratecapital.png` | 1200 × 676 | dawny-a |
| `supercapital` | profil „supercapital” (sprite Colossusa) | Terra Nova | jak Colossus | 1200 × 675 | dawny-a; czy jest spawnowany — nieustalone |
| `capital_carrier` | Legacy Capital Carrier | Terra Nova | `assets/carrier.png` | 720 × 468 | dawny-a; bez szablonu i sprite'a w grze — prawdopodobnie martwy |

Inne frakcje (Stocznie Marsjańskie, Konsorcjum Wewnętrzne, Unia Pasa, Konsorcjum Zewnętrzne) latają kadłubami `terran_*`
(`shipyards.js:58-96`); w `assets/ships/` leży 16 niepodpiętych PNG frakcji (`{mars,inner,belt,outer}_{frigate,destroyer,cruiser,carrier}.png`).
Korwety ani osobnego krążownika w grze nie ma. Drednot istnieje tylko w kreatorze kadłubów.

## 3. Ruch v2 (statki cywilne i bojowe ruchu)

Wszystkie: dawny-a, żaden nie ma modelu z Blendera. W bańce rysują się jako proxy (fragment skóry sprite'a, do ~400
naraz) — model 3D dostają dopiero po awansie do NPC. Przy pochylonej kamerze proxy też potrzebują brył (partia
instancjonowana, lekkie LOD).

| id | nazwa | sprite | płótno [j.] | uwagi |
|---|---|---|---|---|
| `inter_station_shuttle` | wahadłowiec | `assets/inter_station_shuttle.png` | 120 × 64 | wspólny z `crew_shuttle` |
| `container_ship` | kontenerowiec | `assets/container_ship.png` | 312 × 156 | wspólny z `crew_liner` |
| `long_haul_freighter` | frachtowiec dalekiego zasięgu | `assets/long_haul_freighter.png` | 540 × 270 | wspólny z `colony_liner` |
| `heavy_freighter` | ciężki frachtowiec | `assets/ships/heavy_freighter.png` | 1800 × 900 | obrys jak `service_tug` |
| `megafreighter` | megafrachtowiec jednym obrazem | `assets/megafreighter.png` | 2760 × 1380 | inny obraz niż moduły pociągu gracza |
| `heavy_harvester` | kombajn górniczy | `assets/heavy_harvester.png` | 360 × 180 | |
| `belter` | Belter (Unia Pasa) | `assets/belter.png` | 180 × 90 | |
| `surveyor` | zwiadowca złóż | `assets/surveyor.png` | 192 × 96 | |
| `refinery_tender` | mobilna rafineria | `assets/refinery_tender.png` | 480 × 240 | |
| `tanker` | tankowiec | `assets/tanker.png` | 540 × 268 | |
| `salvage_hauler` | dawny złomiarz | `assets/salvage_hauler.png` | 420 × 210 | czy jeszcze lata (klasa `tug` → `work_zlomiarz`) — nieustalone |
| `work_zlomiarz`, `work_paszcza`, `work_mlyn`, `work_rafineria`, `work_rampowiec`, `work_dzwig` | statki robocze z kreatora | `assets/ships/work/*.png` | 426 × 180 … 1143 × 654 | sprite'y wypieczone z kreatora |
| `construction_tug` | holownik budowlany | `assets/construction_tug.png` | 216 × 108 | |
| `repair_drone` | dron naprawczy jako statek ruchu | `assets/repair_drone.png` | 96 × 64 | |
| `distress_beacon_ship` | statek z boją | `assets/distress_beacon_ship.png` | 240 × 120 | |
| `pirate_raider` | rajder | `assets/pirate_raider.png` | 288 × 144 | bojowy |
| `smuggler` | przemytnik | `assets/smuggler.png` | 216 × 108 | bojowy |
| `bounty_hunter` | łowca nagród | `assets/ships/bounty_hunter.png` | 264 × 132 | bojowy |
| `police_cutter` | kuter policji | `assets/ships/police_cutter.png` | 180 × 90 | bojowy |
| `rescue_ship` | ratownik | `assets/ships/rescue_ship.png` | 240 × 120 | |
| `crew_shuttle`, `crew_liner`, `colony_liner` | promy z ludźmi | sprite'y frachtowców bazowych | jak bazowe | docelowe PNG — same prompty |
| `service_tug` | holownik serwisowy (Rezerwa) | `assets/ships/service_tug.png` | 4980 × 2490 | poza klasami ruchu |

W ruchu latają też `terran_frigate`, `terran_destroyer`, `terran_battleship`, `terran_carrier` i trzy `pirate_*` (tabela 2).

## 4. Myśliwce i małe jednostki

| jednostka | sprite | rozmiar [j.] | stan 3D |
|---|---|---|---|
| myśliwce i bombowce (6 doktryn: interceptor, fighter, strike, bomber, torpedo, gunship) | `assets/fighter-combat-v1.png` + warianty z kanwy (`fighterSprite.js`) | ~29–57 | dawny-a istnieje, gra go nie używa; koncepty z Blendera tylko jako obrazy (`.tmp/blender/koncept-mysliwce-tn/`) |
| drony naprawcze (rój) | — | 26 | proceduralny 3D (`src/3d/repair/repairDroneModel.js`) |
| drony przeładunkowe S / M / L / Capital | — | ? | proceduralny 3D (`src/3d/swarm/swarmDroneModel.js`); starszy `cargoDrones3D.js` — czy w grze, nieustalone |
| drony górnicze | — | ? | proceduralny 3D (`asteroids/miningView.js`) |
| kapsuły ratunkowe | — | 20 × 8 × 7 | proceduralny 3D (`escapePods/escapePods.tsl.js`) |
| dron zwiadowczy | kółko na kanwie (`spotterDrone.js`) | — | **brak** |

Wraki nie mają osobnych obrazów: wrak i odłamy to skóra kadłuba rodu z mapą ran (model 3D wraku = model rodu z ranami).
Tłum w scenie „Wojna” to impostory z atlasu 10 sprite'ów (`warBackdrop3D.js`).

## Wspólne sprite'y (jeden model na kilka kadłubów)

1. `terranfrigate.png`: `terran_frigate`, `corvus`, fregata zwiadu.
2. `terransupercapital.png`: `terran_supercapital`, `supercapital`.
3. Frachtowce bazowe i promy: `inter_station_shuttle` = `crew_shuttle`, `container_ship` = `crew_liner`, `long_haul_freighter` = `colony_liner`.
4. `fighter-combat-v1.png`: wszystkie doktryny myśliwców.
5. Kadłuby TN — wszystkie frakcje niepirackie; Bellator gra też „krążownik”.

## Liczby (2026-12-02)

- 46 kadłubów ze sprite'em (42 profile + 3 moduły megafrachtowca + myśliwiec).
- Model z Blendera: 4 (Bellator — wzorzec, Custos — gotowy, Hasta — ocena czeka, Colossus — odrzucony); przez wspólne
  sprite'y obejmują 6 id. Pozostałe ~40 ma tylko dawny model `ships3d` albo płaską skórę.
- Do zrobienia w nowym stylu (bez modelu z Blendera): Atlas, Corvus (jeśli osobny), Citadella, superkapitał TN (Colossus
  od nowa albo flagowiec), cztery okręty piratów, ~25 kadłubów ruchu v2, moduły megafrachtowca, myśliwce, dron zwiadowczy.

## Ryzyka i sprawy techniczne

- **Modele z Blendera leżą tylko w `.tmp/blender/`** (poza gitem i poza archiwum checkpointu 2D) — do przeniesienia w
  miejsce wersjonowane albo kopii zapasowej, zanim zaczną na nich stać kolejne kroki.
- GLB ważą 12–63 MB i mają 0,26–1,23 mln trójkątów — budżet i LOD dla gry (dziesiątki okrętów naraz, proxy ruchu)
  do ustalenia przed wpięciem.
- Proxy ruchu (do ~400 encji) nigdy nie rysują modelu 3D — przy pochylonej kamerze potrzebna partia instancjonowana brył.
- Nieustalone w kodzie: czy `capital_carrier` i profil `supercapital` są spawnowane, czy `salvage_hauler` jeszcze lata,
  rozmiary dron roju i górniczych.
