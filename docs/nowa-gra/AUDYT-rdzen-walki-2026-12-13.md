# Rdzeń walki nowej gry 3D — z czego składać (stan 2026-12-13)

Źródła: (1) demo szkieletu `dema/statki-szkielet.html` + `dema/statki-szkielet/**`; (2) strzelanie nad miastem — strona
`dema/miasto-razem.html` (skrypty `dema/miasto-razem-panel.js` + `dema/drogi-miasta.js`, moduły `dema/miasto-lot/**`;
cele-okręty: `?cel=stoi|leci&cele=1|4|16`); (3) bronie 3D gry (`src/3d/weapons/`, `src/3d/ships3d/weapons/`,
`src/3d/rockets/`, `src/game/rockets/`, `src/data/weapons.js`). Tylko odczyt repo; próby w Node: `.tmp/nowa-gra/walka/`
(`koszt-okretow.mjs`, `koszt-strzalu.mjs`, `daleko.mjs`, `pamiec.mjs`).

---------------------------------------------------------------------------------------------------------------------
## 1. Architektura obu dem

### (1) Demo szkieletu — fizyka okrętów z belek i płyt
- **Moduły czyste (bez three i DOM, te same w Node / workerze / na stronie):** `scena.js` (`ScenaSzkieletu`,
  `OkretSzkieletu`, `daneModelu`), `fizyka/*` (szkielet, `ModelSilnik` — opakowanie silnika belek gry, styk okręt ↔ okręt,
  taran-bryła, drgania, rzadsza siatka, pole / mapa wysokości), `plyty/*` (mocowania płyt, stan płyt, broń, broń w belki,
  lot odłamków), `modele.js` (rejestr: pliki, twardość, stabilizator, masy z gry, dysze), `migawka.js`, `fizyka.worker.js`,
  `fizykaZdalna.js`. Jedyny `performance.now()` — do statystyk. Losowość z `prng` (`scena.js:67`).
- **Obraz (three/webgpu + TSL):** `dema/statki-szkielet.js` + `obraz/*` (partie płyt `partia.js`, bryły belek
  `belki3D.js`, linie, dysze, kamera, iskry, naprawa trójkątów GLB). Własny `WebGPURenderer` (`statki-szkielet.js:306`),
  NIE Core3D; scena i światło z `dema/statki-3d/obraz/scena.js`, post skopiowany z gry (`BloomGry`, `acesGry` z `src/3d/tsl/`).
- **Pętla:** krok stały `DT = 1/60` (`scena.js:31`), akumulator na stronie, maks. 2 kroki na klatkę, obraz interpolowany
  `alpha` (`statki-szkielet.js:565–584`). Kolejność kroku (`scena.js:482–556`): lot gracza (model lotu gry) → stabilizatory
  kukieł → `ModelSilnik.krok` każdego okrętu osobno → styk KAŻDEJ PARY (`StykOkretow`) → ramy → płyty (`poKroku`) → drgania
  → ocena rozbicia.
- **Układ i jednostki:** świat = płaszczyzna XY, **Z w górę**, kurs od +X przeciwnie do zegara (`obraz/kamera.js:5`,
  `modele.js` przy `ukladSceny`); 1 j. = 1 j. gry (masy z tabel gry `MASY_GRY`, `modele.js:87`). Okręt: ciało silnika
  6DoF (`body.pos` f64, `quat`) + **rama M** (układ spoczynkowy szkieletu przy ciele głównym, `silnik.js` nagłówek) —
  płyty (`StanPlyt.poza`, f32) i szkielet obrazu żyją w ramie M, odłamki w locie względem kotwicy i bazy czasu
  (`plyty.js:18–24`). Obraz przesuwa świat o −fokus (pływający początek, `statki-szkielet.js:599`).
- **Worker:** domyślnie fizyka w workerze (`fizyka.worker.js`), strona trzyma DRUGĄ `ScenaSzkieletu` jako lustro.
  Protokół: `init` (surowe pliki modeli → `daneModelu` w workerze; budowa deterministyczna), `kroki` (wejście → n kroków →
  `zbierzKrok` na krok: ramy, ciała, drgania, zdarzenia iskier, zerwane belki, oderwania płyt; `zbierzPaczke`: węzły X,
  stan belek, zakres póz płyt, rekordy lotu — tablice typowane z `transfer`), `rozkaz` (reset, taran, strzał, przełączniki)
  → `wynik` + krok + paczka (`migawka.js:18–134`, `fizykaZdalna.js` — wyprzedzenie 2 kroki). Test: lustro = scena liczona
  na miejscu bit w bit (`tests/statkiSzkielet.test.mjs`).
- **API sceny (dziś):** `new ScenaSzkieletu(modele, { gracz, kukly, trybKukiel, zgniot, masy, szkielet, … })`
  (`scena.js:348`) — okręty TYLKO z listy przy `reset()` (`scena.js:375–421`), pary styku budowane raz w resecie;
  sterowanie: gracz przez `sc.wejscie` (pola `wejscieLotu()` z `miasto-lot/lot.js:60`), kukły — tylko stabilizatory
  (hamują do zera, `stabilizuj`, `scena.js:310`), brak sterowania NPC; poza: `OkretSzkieletu.ustawPoze(x, y, z, yaw, v…)`
  (`scena.js:219`; ustawia tylko kurs, pochylenie 0); trafienie: `strzelSwiat(bronId, o, d)` (promień, najbliższe
  trafienie w kukłach, gracz pominięty, `scena.js:608`), `strzelM` (rama M), `taranuj(v, strona)`; stan: `ok.model.bodies`,
  `ok.model.ramaM`, `ok.X`, `ok.zerw`, `ok.stan` (płyty: `stan`, `hp`, `poza`), `ok.ocenRozbicie()`, `ok.dzialajacy`,
  `sc.ped()`, `sc.stat`.

### (2) Strzelanie nad miastem (`miasto-lot/`)
- **Moduły czyste:** `lot.js` (model lotu gracza z tabel gry + oś pionowa `PION`; TEN SAM, którego używa demo (1)),
  `rakietyLot.js` (lot rakiet 3D: zimny wyrzut, zapłon, wachlarz, naprowadzanie na punkt, łuk z góry; g = 400 — miasto),
  `bombyFala.js`, `promien.js` (promienie w budynki — miasto), `bronWReku.js` (grupy broni pod cyframi, spust; poza
  `zbudujWierszBroni` — DOM), `gniazda.js` (dane: 21 gniazd Bellatora ręcznie z raportu Blendera, `gniazda.js:23`),
  tabele `BRON_STRZALU` / `LINIA_OGNIA` i `liniaPrzezKadlub` w `strzelanie.js:38–130`.
- **Pomieszane logika + obraz:** `strzelanie.js` (`utworzStrzelanie`, `:137`) — pule pocisków na `THREE.Vector3`, wieże
  = klasa `Turret` z `dema/atlas3d-webgpu/statek.js:77` (drzewo `Object3D`, celowanie przez `worldToLocal`,
  `Math.random` w `cool`, `:112`), smugi w TSL w tym samym pliku. Pocisk leci w **z góry wybrany punkt** (punkt pod
  kursorem + rozrzut + wyprzedzenie celu `cele.wyprzedz`, `:259–264`) i po czasie lotu woła `zniszczenia.trafienie({ x, y,
  z, dir, r, J, glebokosc, obrazenia, … })` (`:283`) — nie ma testu zderzenia po drodze.
- **Cele-okręty i budynki:** `zniszczenia.js` — GPU-owy solver wiązanych wokseli (`src/3d/woksele/solver.js`), budynki
  budzone na żądanie, odczyt wyników z GPU z opóźnieniem kilku klatek (`getArrayBufferAsync`, `:824`, `:884`, `:979`);
  `celeOkretow.js` — drugi Bellator jako szablon WOKSELI z siatki GLB (`szablonOkretu.js`), obraz z kawałków siatki
  (`kawalkiOkretu.js`) albo płyt na węzłach wokseli (`plytyOkretu.js`, 16 węzłów na płytę), pula obrażeń 5 odcinków
  kadłuba, przełamanie kraterami. Rozszerzenia przez **„dodatki”** `zniszczenia.js:247` (`aktywne`, `trafienie`, `cel`
  — promień kursora, `kadlub` — taran, `odczytPedu`, `krok`).
- **Renderer:** własny `WebGPURenderer` (`drogi-miasta.js:263`), `setAnimationLoop`; ta sama scena dema
  (`statki-3d/obraz/scena.js`) i post. Bellator z pliku gry (`assets/ships3d/pancernik-tn.glb`, `shipGlb.js`,
  `createShipMaterial`, wieże `buildWeapon3D`, `bellator.js:19–26`).
- **Pętla:** lot 60 Hz (`lot.js` `KROK_LOTU`, `prowadzLot` z zegarem), solver wokseli w podkrokach na GPU, strzelanie
  w klatce obrazu (`klatka(k)` z `dt` klatki).
- **Układ:** ten sam co (1): XY + Z w górę, kurs CCW od +X (`lot.js:65`); grunt z = 0, okręt nad miastem.

---------------------------------------------------------------------------------------------------------------------
## 2. Co łączy, co dzieli; czy pociski z (2) trafią okręt z (1)

- **Łączy:** układ (XY, Z w górę, kurs CCW), jednostki gry, model lotu `miasto-lot/lot.js` (+ `createDriveTransmission`
  z gry), scena i światło `dema/statki-3d/obraz/scena.js`, post gry, liczby broni z `MASTER_WEAPONS`.
- **Dzieli — model danych okrętu: dwa różne.** (1) = szkielet belek z Blendera (`szkielet-fizyka.json`) + płyty-obiekty
  z GLB (`plyty.json`, `*-plyty.glb`) na silniku belek gry (CPU, f64, worker). (2) = woksele z siatki GLB na solverze GPU
  (wiązania, kratery, pula obrażeń odcinków), obraz z kawałków / płyt na węzłach wokseli. Nic wspólnego w danych ani w
  solverze; (2) liczy fizykę NA GPU z odczytem z opóźnieniem — nie nadaje się na źródło prawdy rozgrywki ani do workera
  fizyki (wymaga urządzenia GPU w wątku fizyki).
- **Ścieżki trafienia w (1):** `ScenaSzkieletu._promien` (`scena.js:642`) = najbliższe z: `promienWObiekty`
  (`plyty/bron.js:41` — każdy obiekt w swoim układzie, pudło → trójkąty Möller–Trumbore) i `promienWBelki`
  (`plyty/bronBelki.js:55` — kapsuły belek). Potem `strzal` (`bron.js:128`: obiekt pochłania część energii wg klasy,
  HP ≤ 0 → płyta odpada; reszta = pchnięcie węzłów w promieniu broni; pęd pocisku × `PED_NA_OBRAZENIA` 40 na ciało;
  rakieta — wybuch promieniowy) i `belkiStrzalu` (`bronBelki.js:76`: belki na torze w pasie wokół toru i w promieniu
  wybuchu, HP belki z przekroju × klasy × twardości) → `model.zerwijBelki` → rozpad `processSplits` (`scena.js:652–670`).
  Broń dema = promień z kamery pod kursorem (hitscan, `statki-szkielet.js:522`), bez pocisków w locie i bez wież.
- **Ścieżka trafienia w (2):** punkt + kierunek → `zniszczenia.trafienie` → najpierw dodatki (cele-okręty), potem budynek
  pod punktem → kratery w solverze (`zniszczenia.js:714–760`).
- **Czy pociski (2) trafią okręt (1)?** Nie wprost (inny cel, inne API). Ale kontrakt trafienia (2) to punkt + kierunek
  + parametry broni, a (1) przyjmuje promień — adapter jest mały: przy dolocie pocisku (albo co krok, odcinkiem
  p(t)→p(t+dt)) wołać `strzelSwiat(bron, p − dir·L, dir)` z ograniczeniem długości. Najszybsza próba w samym demie (2):
  dodatek `zniszczenia` (wzór `celeOkretow`) z `ScenaSzkieletu` w środku. Docelowo: pociski jako byty rdzenia (pkt 4).
  Uwaga: `_promien` nie ma `tMax` — trzeba dopisać, inaczej pocisk „trafia” okręt za sobą.

---------------------------------------------------------------------------------------------------------------------
## 3. Zależności od starej gry

Demo (1) importuje z `src/` (strona `dema/statki-szkielet.js:23–45`, `scena.js:28–29`, `fizyka/silnik.js:14–18`,
`fizyka/szkielet.js:8`, `obraz/dysze3D.js:14–16`):
- **Silnik belek (fizyka, czysty):** `src/game/destructorBeams3D.js` (singleton `DestructorBeams3D`, łatany w
  `silnik.js:24–77` — `_impactNodes`, `_latticeIndex`, `_recentre`, `onWreck`, integralność), `beamStore3D.js`,
  `beamBody3D.js` (+ `voxelBody3D.js`), `beamConnectivity3D.js`, `beamActiveRegion3D.js` (+ pośrednio
  `beamConstraintSolver3D.js`, `beamBounds3D.js`). Żaden nie czyta `window` / DOM.
- **Lot:** `src/game/flight/driveTransmission.js` → `thrusterModel.js`, `headingControl.js`, `src/data/shipFlightSpecs.js`,
  `src/data/driveModes.js` — czyste.
- **Obraz:** `src/3d/tsl/postGry.js` (ciągnie mgłę wojny, maskowanie, rulon warpa — tylko importy węzłów),
  `src/3d/tsl/kolorGry.js`, `src/3d/bloomConfig.js`, `src/3d/rozgrzewka.js` (`compileAsyncNaCelu`),
  `src/3d/sideJets3D.js` (importuje `Core3D`, `WeaponFx`, `HullLighting`, `carrierVelocity` — moduły się ładują, nic się
  nie tworzy; ustawia `window.SideJetTune` / `window.SideJets3D` z osłoną `typeof window`), `src/3d/fx/noise.js`.
- **Z `index.html` / `window.*` gry demo nie korzysta.** Jedyne `window.__szkielet` to hak narzędzi strony dema.
- Demo (2) z gry: `shipGlb.js`, `shipMaterials3D.tsl.js`, `weapons3D.js` (+ `weaponGlb.js` → `RenderWorld` — fasada
  renderu, bez gry), `engineFx.js`, `MASTER_WEAPONS`, woksele `src/3d/woksele/*`, `zakresyWysylki.js`, `mieszanie.js`,
  `cityPlan/*`; z innych dem: `atlas3d-webgpu/statek.js` (`Turret`), `atlas3d-webgpu/efekty.js`, `budynki-miasta/*`.
- Uwaga: łaty `silnik.js` zmieniają SINGLETON silnika dla wszystkich ciał, a `D.init(cfg)` przy każdym `reset()`
  (`silnik.js:98–100`) zeruje stan globalny — w nowej grze silnik belek musi być jeden dla całego świata albo przejść na
  egzemplarze.

---------------------------------------------------------------------------------------------------------------------
## 4. Czego brakuje do wspólnego rdzenia (lot + pociski + okręty na szkielecie)

### Pomiary (Node, ten komputer, po jednym przebiegu; `.tmp/nowa-gra/walka/*.mjs`)
| scena (pełny szkielet, Bellator × n + Atlas) | par styku | krok p50 | krok p95 |
|---|---|---|---|
| 1 / 4 / 16 / 32 / 64 kukieł w spoczynku (działające) | 1 / 10 / 136 / 528 / 2080 | 0,11 / 0,24 / 0,56 / 1,05 / 1,68 ms | 0,17 / 0,33 / 0,74 / 1,50 / 2,46 ms |
| rzadki, kukły (wraki) w ruchu 200 j/s, bez styku: 1 / 16 / 64 | — | 0,06 / 0,32 / 1,31 ms | 0,13 / 0,45 / 1,45 ms |
| Atlas z ciągiem w rząd kukieł (taran w ostatnich krokach) | — | 0,15–0,6 ms | 4,7–14,6 ms (maks. 15–42 ms) |
| STAN.md: ciężka scena (Atlas w 3 kukły) pełny / rzadki | — | 3,9 / 2,4 ms | 9,7 / 7,1 ms (maks. 46 / 33) |
- Okręt bez styku kosztuje ~0,02 ms na krok (silnik usypia, płyty pomijane w spokoju); przy 64 okrętach rośnie już
  koszt PAR (O(n²), `scena.js:407–411`, `styk` 0,7–1,1 ms). Drogi jest STYK i ZNISZCZENIE: 5–15 ms na krok przy jednym
  taranie (szczyty 30–45 ms). Wniosek: 60 Hz udźwignie dziesiątki okrętów w locie (z broad phase setki), ale tylko 1–2
  jednoczesne tarany ciężkich okrętów na krok w workerze bez spadku tempa świata.
- Budowa okrętu z gotowych danych modelu: Bellator ~10 ms, Atlas ~18 ms, ~2,5–3,5 MB na okręt; dane modelu (JSON + GLB
  → `daneModelu`) ~250–550 ms na rodzaj (raz).
- Promień (strzał) w jeden okręt: `_promien` 0,2 ms przy trafieniu, **0,11 ms przy chybieniu poza pudłem** (pętla po
  wszystkich obiektach i belkach bez wstępnego testu kuli); strzał z obrażeniami 0,6–1,2 ms (maks. 2–4 ms); kroki po
  strzałach rakietą p95 3,7 ms (rozpad).
- Daleko od środka: taran 500 j/s + strzał przy (0, 0) i przy (6e6, 6e6) — ten sam obraz zniszczeń (zerwane belki
  695 / 709, płyty 305 / 352, 6 ciał w obu); przesunięcie o 1 j. daje podobny rozrzut (701 / 312) — to chaos zderzenia,
  nie precyzja. Fizyka pracuje w f64 i w ramach lokalnych — float32 nie jest problemem fizyki.

### Braki — tabela
| brak | gotowy kawałek | praca |
|---|---|---|
| Okręty dodawane / usuwane w biegu (spawn, warp, śmierć) | `OkretSzkieletu` jest gotowy jako jednostka; `ScenaSzkieletu` umie tylko `reset()` z listy | **średnia** — wydzielić świat okrętów (dodaj / usuń, indeks, pary na żądanie), zachować bit w bit workera |
| Wiele okrętów naraz — pary styku | `StykOkretow` (para), `src/game/bulletSpatialGrid.js` (siatka 2D, czysta) | **mała** — broad phase kul / pudeł (płaszczyzna + wysokość), para tworzona przy zbliżeniu |
| Sterowanie NPC (lot) | `lot.js` + `createDriveTransmission` (gracz), `stabilizuj` (kukły) | **średnia** — wejście lotu na okręt (intencje AI → `wejscie`), teraz `lot` jest jeden i tylko gracza (`scena.js:398–404`) |
| Pociski jako byty rdzenia (lot, zderzenie odcinkiem, czas życia, IFF) | (2): pula i parametry `BRON_STRZALU`, rozrzut, wyprzedzenie; (1): `_promien` + `strzal` + `belkiStrzalu`; gra: `serial` / nośnik / `bornSim` w `fireWeaponCore` (wzór) | **średnia** — czysty moduł pocisków w kroku fizyki 60 Hz; odcinek na krok → broad phase → `_promien` z `tMax` |
| Trafienie pocisk → płyta / belka | jest: `strzal`, `belkiStrzalu` (`plyty/bron.js`, `bronBelki.js`) | **mała** — `tMax` w `_promien`, wstępny test kuli okrętu (dziś 0,11 ms na chybienie), strzelec może być każdym okrętem (dziś gracz pominięty, cele = kukły) |
| Wieże i gniazda na okręcie-szkielecie | miejsca gniazd SĄ w danych: obiekty `czesc__bron-<rodzaj>-NNN` i `czesc__gniazdo-NNN` w `plyty.json` (Bellator: 10× tempest2, 6× heliospd, 4× cruise, 20 gniazd; Iron Skull, frachtowiec — też) ze środkiem, pudłem i mocowaniem do węzłów; modele wież `buildWeapon3D` + `TurretState` (pochylenie) | **średnia** — wieża przypięta do pozy obiektu-płyty (odpada z płytą), celowanie czystą matematyką (yaw / pitch w ramie obiektu, zamiast `Turret` z `Object3D`), linia ognia `liniaPrzezKadlub` na mapie `d.mapa` (ten sam format `{x0,y0,cell,W,H,top,bot}`) |
| Tarcze | `shieldSystem.js` (profil promienia wokół kadłuba w płaszczyźnie, `getEntityShieldRayEnter`), obraz `src/3d/shield/` | **średnia** — przebicie i blok dla promienia 3D (elipsoida z obrysu `d.obrys`), obraz do przeglądu w 3D |
| Zapytania przestrzenne dla AI | `src/ai/aiSpatialGrid.js` (2D, migawka sąsiadów), `staticRoutes.js` | **mała–średnia** — siatka po (x, y) wystarczy (gra na płaszczyźnie ± `LOT_3D.granicaZ` 1000), wysokość jako filtr |
| Okręty daleko od środka (5–10 mln j.) | fizyka: f64 + ramy lokalne (sprawdzone wyżej); obraz: pływający początek dema / `sceneOriginNearCamera` gry | **mała** — test regresji „daleko”; obraz brył / płyt przez macierz obiektu w double |
| Usypianie odległych okrętów | silnik usypia ciało (`wake` / `wakeHoldFrames`), płyty pomijane w spokoju; gra: zimne wraki (`coldWrecks.js`, `hullColdSnapshot.js` — szablon siatki ix/iy/iz) | **średnia** — „zamrożenie” okrętu poza bańką (bez kroku, migawka węzłów + stanu płyt); węzeł szkieletu ma `ix` = indeks, więc migawka względem szablonu do przeniesienia |
| Kolizje z planetami / skałami pasa | silnik: TEREN GWIAŹDZISTY `D.addTerrain` (`destructorBeams3D.js:2110–2135`, kula / skała z `radius(u)`) — z okrętem-szkieletem NIESPRAWDZONY; demo ma `Taran` z pudeł | **średnia** — skała pasa = teren gwiaździsty (gotowe prawo zgniotu), planeta = kula; dziś `D.update` woła się per okręt, teren przejdzie z każdym |
| Kolizje z ringiem / dokami | nic gotowego dla szkieletu (ring w grze: kolizje 2D) | **duża** — ring nie jest gwiaździsty; potrzebny kształt (płyta / pudła / pole odległości) i styk z węzłami |
| Zapis (F5) | brak; migawka workera to przekaz kroku, nie zapis; silnik: `createRestoredBody` | **średnia** — zapis stanu belek (zerw, plast), płyt (stan, hp), ciał i części |
| Jeden silnik belek dla świata | singleton `DestructorBeams3D` + łaty w `silnik.js`, `D.init` przy resecie | **mała–średnia** — przenieść łaty do gry (flaga ciała `szkielet`), init raz |
| Wydajność taranu (5–15 ms / krok, szczyty 40 ms) | worker (świat zwalnia, nie obraz), rzadki szkielet (−25%) | **duża** (jeśli bitwy flot) — limit jednoczesnych zgniotów / budżet kroku; na start wystarczy worker |

---------------------------------------------------------------------------------------------------------------------
## 5. Bronie 3D gry — jak dziś dostają strzał i cel

- **Strzał:** gra (`fireWeaponCore` w `index.html`) → `WeaponShotBus` → rekord `SHOT` strumienia rozkazów
  (`src/render/renderCommands.js`, pisarz `shot` `:324`, dekoder `src/3d/weapons/weaponFxCommands.js`) z lufą
  rozwiązaną w grze (`Turret2D.shotMuzzle`) i kątem w płaszczyźnie → `WeaponFx` (`src/3d/weapons/weaponFx.js`). Wylot:
  `muzzleAt(weaponId, x, y, angle, …)` (`:708`) — kąt w płaszczyźnie, wysokość z `muzzleZOf` / `modelMuzzleAt`.
- **Lot:** `WeaponFx.sync(bullets)` raz na klatkę renderu (`:1743`) czyta tablicę pocisków gry (`x, y, vx, vy`, od myśliwców
  3D też `z, vz` — `:1791`; zegar `SimClock`, nośnik `ivx / ivy`). **Trafienie:** `impact(b, x, y, scale, hit)` (`:969`),
  wysokość przez nośnik (`carrier.z`); wiązki / PD: `pdLaser(…, z0, z1)`. Rakiety: lot w grze `src/game/rockets/rocketSim.js`
  (pozycja 3D w osiach three, ale cel czytany z płaszczyzny: `target.y → position.z`, `:1068–1089`), obraz `RocketEffects`.
- **Niezależne od 2D:** receptury (`recipes.js`), pule GPU (`gpuFx.js`), wygląd pocisków / wiązek (`projectiles.js`,
  `beams.js` — oś 3D, `streakAcross`, progi w perspektywie), modele wież (`weapons3D.js`: części ring / housing / barrel /
  spin, czop, lufy, zakres pochylenia), partia wież `turretBatch3D.js` z pochyleniem lufy.
- **Zakłada płaszczyznę:** wejście zdarzeń w (x, y, kąt) + z jako WARSTWA rysunku (`PROJECTILE_LAYER_Z` 14,
  `tiltLayerShift`), wysokość lufy doliczana w obrazie (`_shotLift`), pierścień wieży obraca się tylko o KURS kadłuba θ
  (`turretBatch3D.js` nagłówek: „pierścień — kurs kadłuba θ”), mapa ran i kratery przez `HullBodies.onImpact` (silnik
  heksów / belek 2D), nośnik prędkości 2D (`ivx / ivy`), `Turret2D` (yaw w płaszczyźnie). `WeaponFx` importuje `Core3D`,
  `RenderWorld`, `Turret2D`, `WeaponShotBus`, `SimClock`, `ships.js`, `HullDamageMap` — działa tylko w Core3D gry.
- **Żeby wieża na okręcie-szkielecie celowała i strzelała z efektem `WeaponFx`:** (a) rekord wieży w partii z PEŁNYM
  obrotem mocowania (kwaternion pozy obiektu-płyty z ramy M zamiast samego θ) + yaw / pitch w układzie mocowania;
  (b) wylot lufy w 3D liczony w rdzeniu (poza obiektu × czop × lufa), rekord `SHOT` z kierunkiem 3D (dziś kąt) i z;
  (c) pociski z `z, vz` „z rozgrywki” (`z3` — ścieżka myśliwców już istnieje: obraz nie podnosi lufy, rysuje na `b.z`);
  (d) trafienie z punktem 3D i normalną z `_promien` (rekord `IMPACT` z z i normalną 3D; nośnik = ciało trafione);
  (e) bez mapy ran heksów — iskry / żar z rdzenia (płyta odpada = odłamek dema). Alternatywa na pierwszy krok: obraz
  strzałów z dema (2) (`strzelanie.js` smugi + `wybuchyTrafien.js`) — jest już w pełni 3D, ale poza Core3D.

---------------------------------------------------------------------------------------------------------------------
## 6. Propozycja najmniejszego wspólnego rdzenia

**Wziąć jak są (czyste):** z (1) `scena.js` (`OkretSzkieletu`, `daneModelu`, warianty), `fizyka/*`, `plyty/*`, `modele.js`,
`migawka.js`, `fizyka.worker.js`, `fizykaZdalna.js` + silnik belek gry; obraz z (1) `obraz/*` (partie płyt, bryły belek,
dysze); z (2) `lot.js`, `rakietyLot.js` (bez g), `bronWReku.js` (bez wiersza DOM), `BRON_STRZALU` / `LINIA_OGNIA` /
`liniaPrzezKadlub`; z gry `MASTER_WEAPONS`, `createDriveTransmission`, `weapons3D.js` (modele wież), `bulletSpatialGrid.js`.

**Adaptery (nowe, małe):**
1. `SwiatOkretow` — okręty dodawane / usuwane w biegu, broad phase par (kule ramy M), jeden silnik belek, łaty `silnik.js`
   w jednym miejscu; `ScenaSzkieletu` zostaje jako scena dema na tym świecie.
2. `LotOkretu` — wejście lotu na każdy okręt (gracz: klawisze, NPC: zamiary), z `lot.js`.
3. `Pociski` — pula w kroku 60 Hz: odcinek na krok → kandydaci z siatki → `_promien(…, tMax)` → `strzal` + `belkiStrzalu`;
   IFF (strzelec), rakiety z `rakietyLot.js` (cel = okręt, nie punkt).
4. `Wieze` — wieża przypięta do obiektu `czesc__bron-*` (poza z `StanPlyt.poza`), celowanie yaw / pitch czystą matematyką,
   linia ognia na `d.mapa`, chłodzenie i salwy z `MASTER_WEAPONS`; ginie z płytą.
5. Obraz strzałów — na start smugi i wybuchy z (2) przepięte na zdarzenia rdzenia; później `WeaponFx` z rekordami 3D.

**Kolejność (po każdym kroku — co da się oblecieć / ostrzelać):**
1. **Świat okrętów + spawn:** wydzielić `SwiatOkretow` z `ScenaSzkieletu`, broad phase par, test bit w bit workera.
   → Atlasem latasz wśród 10–30 okrętów (spawn przyciskiem), taranujesz każdy; worker liczy wszystkie.
2. **Pociski rdzenia + broń w ręku:** pociski z Atlasa (Tempest / Yamato / rakieta z kartą gry) lecą w punkt pod kursorem,
   trafiają odcinkiem płyty i belki dowolnego okrętu; smugi i wybuchy z (2). → ostrzeliwujesz okręty pociskami (nie
   promieniem z kamery), widać odpadanie płyt, przecinanie belek, rozpad.
3. **Wieże na gniazdach z danych:** wieże na obiektach `czesc__bron-*` Atlasa i celów, celują same w cel pod kursorem
   (gracz) / w gracza (kukły), linia ognia przez własny kadłub; wieża odpada z płytą. → pojedynek Atlas ↔ Bellator,
   obie strony strzelają z wież.
4. **NPC lata i walczy:** wejście lotu NPC z prostego mózgu (podejdź, trzymaj dystans, strzelaj), stabilizatory = model
   lotu. → bitwa 1 na kilka; wrak przestaje strzelać i dryfuje.
5. **Otoczenie i daleko:** teren gwiaździsty silnika (skała pasa, planeta-kula), świat przy 5–10 mln j. (test),
   usypianie okrętów poza bańką. → walka w pasie asteroid przy prawdziwych współrzędnych świata.

---------------------------------------------------------------------------------------------------------------------
## Pytania do prowadzącego
1. Renderer nowej gry: Core3D (jedna droga, `WeaponFx`, efekty gry, worker renderu) czy szkielet obrazu dema (własny
   `WebGPURenderer`, pływający początek)? Od tego zależy, czy wieże i pociski idą od razu przez `WeaponFx`, czy na start
   przez obraz z (2). Rekomendacja: Core3D, ale krok 2 z obrazem z (2), `WeaponFx` 3D jako osobny krok.
2. Okręty-cele z (2) (woksele na GPU) — zostają tylko dla budynków / miast, a okręty wyłącznie na szkielecie z (1)?
   Rekomendacja: tak (woksele GPU nie dają rozgrywki w workerze ani deterministyki).
3. Gniazda: brać z danych płyt (`czesc__bron-*`, deck Bellatora), czy z `gniazda.js` dema (2) — tam Tempest 07–10
   i Helios 15–16 są przeniesione pod kadłub (decyzja użytkownika D3 2026-12-06), a w danych szkieletu nadal na pokładzie?
   Rozjazd trzeba rozstrzygnąć w Blenderze (eksport) albo w danych gry.
4. Szkielet domyślny w grze: pełny czy rzadki z Blendera (rzadki: krok −25%, ale Atlas traci belki w taranie, ocena
   użytkownika czeka)?
5. Budżet tarana: przy bitwie flot kilka zgniotów naraz = 15–40 ms na krok. Czy na pierwszą wersję wystarczy „świat
   zwalnia w workerze”, czy od razu limit jednoczesnych zgniotów?
