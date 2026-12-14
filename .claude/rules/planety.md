---
paths:
  - "src/3d/planet3d.assets*.js"
  - "src/3d/planetMaps.js"
  - "src/3d/earthBite*.js"
  - "src/data/earthBite.js"
  - "src/3d/moonSurface.tsl.js"
  - "src/3d/jupiterAtmosphere*.js"
  - "src/3d/saturnAtmosphere*.js"
  - "src/3d/gasGiantAtmosphere*.js"
  - "src/data/saturnAtmosphere.js"
  - "src/data/smallBodies.js"
  - "src/3d/smallBodyShape.js"
  - "scripts/planety/**"
  - "dema/planety-webgpu.html"
  - "src/3d/earthSpin.js"
  - "dema/planety-slup.js"
  - "scripts/webgpu/slup-demo.mjs"
  - "tests/earthBitePlant.test.mjs"
  - "src/3d/atmosferaPlanet*.js"
  - "src/data/atmosferyPlanet.js"
  - "tests/atmosferaPlanet.test.mjs"
  - "src/3d/slonce/**"
  - "src/gra/slonce/**"
  - "tests/slonce.test.mjs"
---

# Planety, słońce, księżyce i małe ciała; generator map planet

> STAN 2026-12-13: opis wpięcia w starą grę jest historyczny (tag `checkpoint-stara-gra-2026-12-13`); nowa gra — `docs/PLAN-nowa-gra-3d.md`.

> Reguła obszaru (podział AGENTS.md, 2026-10-19). Claude Code wczytuje ją sam, gdy czytasz albo edytujesz plik pasujący do `paths`. Zasady przekrojowe i indeks reguł: `AGENTS.md`. Odnośnik „§ X” = nagłówek sekcji w tej albo innej regule (`grep -rn "## X" .claude/rules`). Nową wiedzę o obszarze dopisuj tutaj: stan i zasady w czasie teraźniejszym, historię i wyniki pomiarów — do `docs/`.

## Pliki obszaru (z mapy repozytorium)

- **`planet3d.assets.js`** — aktywna warstwa planet/słońca (API globalne: `initPlanets3D`, `updatePlanets3D`, `drawPlanets3D`).

- **`scripts/planety/`** — generator map planet (Python + numpy, offline): Ziemia „zajechana” (oceany wypompowane na ring, przemysł, pył) z WIELKIM GRYZEM w środku Afryki (bryła 3D w grze: `src/3d/earthBite*.js`, dane `src/data/earthBite.js`) i Mars w trakcie terraformacji — z ETOPO 2022 i MOLA (domena publiczna). Ścieżki map `src/3d/planetMaps.js` (A/B: `?planety=stare`). Demo wypieku na materiałach gry (glob, płaskie warstwy, A/B, miejsca): `dema/planety-webgpu.html`. Opis: § „Planety i słońce”, `docs/PLANETY-GENERATOR.md`. Małe ciała (Ceres ze stolicą Unii Pasa, Westa, Pallas, Hygiea, Psyche, Pluton, Charon — mozaiki Dawn / New Horizons i proceduralnie): `male_ciala.py`, dane gry `src/data/smallBodies.js`.

## Planety i słońce

- MAPY Ziemi i Marsa z generatora (2026-10-08, `scripts/planety/`, `docs/PLANETY-GENERATOR.md`; decyzje użytkownika: Ziemia prawdziwa — kontynenty z ETOPO, Mars — stały wygląd, dziura po materiale na ring jako bryła 3D). Ścieżki, mgiełka, połysk i chmury per planeta: `PLANET_MAPS` (`src/3d/planetMaps.js` — gra i tło menu). Chmury: barwa z chromy tekstury (pył), jasność z maski. Mapy normalnych w konwencji shadera: R = wschód, G = północ (dawna `earth_normal.jpg` miała G odwrócony).

- WIELKI GRYZ ZIEMI (2026-10-21, decyzje użytkownika po A/B w demie: „ugryzione jabłko” zamiast kopalni na Saharze, rozmiar 0,46 R — do jądra, środek 10° N 15° E nad jeziorem Czad, wcięcie w obrysie fizyczne; 2026-10-22: BEZ klamer nad otworem — „wywal te 4 paski”, otwór trzyma pole siłowe; na dnie elektrownia „KOREK” z promieniem energii do orbity i windami do ringu — § „Elektrownia KOREK i doba Ziemi wokół osi ringu”). Kula gryzu o promieniu β(φ, ψ) ze środkiem C NA powierzchni (R = 1): β = radiusR · (1 + płaty · wL(ψ) + łuki zębów · wT(ψ)), wagi gasną ku dnu (dno okrągłe) — ŁUKI ZĘBÓW na brzegu z ostrzami do środka, bruzdy schodzą po ścianie. Kształt ANALITYCZNY: kula Ziemi wycina wszystko bliżej C niż β + `cutPad` (`uPitMode = 1`, discard), ŁATA = ściany i dno (C + β u) + kołnierz brzegu na kuli (`uPitMode = 2`), dziecko siatki kuli na tym samym grafie powierzchni (te same mapy, szew niewidoczny). Fragment łaty liczy wprost: normalną z gradientu β, cień ścian drugim przecięciem promienia ku słońcu z kulą gryzu (wyjście przez otwór = słońce, w skałę = cień), barwę skał, żar, pole siłowe ścian w języku tarcz (heksy tylko w plamach naporu, poświata pod kątem i w cieniu) i światło dna na ścianach („piec”: przy dnie pełne, ku brzegowi gaśnie do `forgeTop`). ŚCIANA (krytyk KOREK-a 2026-10-22: beżowo-liliowy „marmur” w poziome pasy — okładzina elektrowni wyglądała jak klatka na gołej skale, jama nie czytała się w głąb): skała płaszcza — perydotyt (oliwkowa czerń, zielonkawe bloki, rdzawe przebarwienia), głębiej ciemny brąz, BEZ pasów (plamy i smugi wzdłuż spadku: szum w kierunku od osi gryzu × głębokość), przypalona ku brzegowi (sadza w smugach — ciągnie przypalony pas wypieku brzegu) i przy jeziorze (szkliwo, czerwony żar skały); albedo ~0,03–0,09 — w słońcu niewiele jaśniejsza od metalu elektrowni. Nie wracaj do pasów ani do ridged value noise jako ciemnych linii (na płaskich fragmentach szumu linia rozlewa się w plamę „moro”). JEZIORO (~2 500 K: płyty zastygającej skorupy — Voronoi — szwy z żółtobiałym rdzeniem i pomarańczowymi brzegami, rzeki ze ścian, punkty hut): skorupa prawie czarna (albedo ~0,018 — słońce jej nie rozjaśnia), żar w grafie planety PO cieniu ringu, tylko przez ekstynkcję — świeci tak samo w dzień i w nocy. Detal drobniejszy niż piksel gaśnie do średniej, cienkie linie grubieją z zachowaniem energii (`pix = |fwidth(p)|` liczony POZA gałęziami) — z daleka bez migotania. Mgiełka we wnętrzu: masa powietrza z punktu, w którym promień widzenia wchodzi do otworu (normalna promieniowa ściany za limbem dawała mleczną taflę), × `pitAir` (atmosfera stoi nad otworem), welon w jamie bez zabarwienia (niebieskawy na ciemnej skale = liliowy połysk); kamera w jamie (kadry szczegółów dema) — bez powietrza (odcinek do kamery nie wychodzi z kuli). Nastawy: `EARTH_BITE_TSL` (`earthBite.tsl.js`); A/B 2026-10-22: `docs/PLANETY-GENERATOR.md` § Elektrownia KOREK. Połysk wody i światła miast z map nie sięgają ścian ani dna (`pitOwn`). Uniform `uBite` (vec4: C w układzie obiektu + radiusR) jest w `SURFACE_KEYS`, `CLOUD_KEYS` (chmury obracają się szybciej niż grunt — `earthBiteCenterIn` w `_orient` co klatkę; nad otworem chmur nie ma) i `RING_ATMOSPHERE_KEYS` (+ `uBiteEast`; dysk poświaty gaśnie nad otworem i nad wyciętym punktem limbu — WCIĘCIE W OBRYSIE). Geometria: przy C na limbie wcięcie w obrysie to PŁASKIE cięcie z łukami zębów o głębokości β²/2 (~680 km przy 0,46 R) — kula gryzu zdejmuje z powierzchni czaszę; przez otwór widać żarzące się ściany. Tło menu ma to samo (`createMenuEarthMaterial(…, { pitMode: 1 | 2 })`, poświata `createMenuAtmosphereMaterial(…, { bite: true })` z `uEarthInv`). Świadomie BEZ gryzu: tarcza cienia słońca (`pushShaftDiscWorld` + `discSunVisibilityCpu` — gryz zmienia przekrój Ziemi w płaszczyźnie gry tylko na bocznej krawędzi względem słońca, o ≤ β²/2; maska i lustro CPU zostają zgodne) i podkład radaru (`radarTerrain.js` pokazuje ciało ROZGRYWKI — studnie, objazdy i kolizje 2D bez zmian, gryz to obraz). β w TRZECH kopiach z jednych danych `src/data/earthBite.js` (blok JSON czyta Python): `scripts/planety/gryz.py` (`beta_brzeg` — wypiek brzegu: przypalony pas, hałdy, fronty koparek w łukach zębów, huty, obwodnica, tory wyrzutni masy, nocą poszarpana łuna; wnętrze ciemne, bez chmur, normalne płaskie), `src/3d/earthBiteShape.js` (CPU: siatki, lustra), `src/3d/earthBite.tsl.js` (`betaNode`). Zmiana wzoru = wszystkie trzy + ponowny wypiek Ziemi (`tests/earthBite.test.mjs`); A/B rozmiaru: `ziemia.py --gryz 0.30 --wyj .tmp/planety-gryz/030`, demo `dema/planety-webgpu.html?gryz=0.30&mapyGryz=.tmp/planety-gryz/030`, zrzuty demo `node scripts/webgpu/gryz-demo.mjs [--tag x --query …]`. Nowy uniform w grafie powierzchni = klucz w `SURFACE_KEYS` i w `uniforms` KAŻDEGO `DirectPlanet` (perObject czyta `material.uniforms[klucz].value`) i w atrapach testów (`planet3dTSL`, `jupiterAtmosphere`, `saturnAtmosphere`). Funkcje pomocnicze z `select` budują się jako `if` PRZED `main` — sprawdzenia „pierwszej gałęzi” w testach WGSL szukają w ciele `main`.

- Zrzuty map w grze: `node scripts/webgpu/planety-mapy-gra.mjs [--query planety=stare --tag stare] [--obok stare]`.

## Elektrownia KOREK i doba Ziemi wokół osi ringu

- DOBA ZIEMI WOKÓŁ OSI RINGU (decyzja użytkownika 2026-10-22: „winda ma być do ringu planetarnego”, wariant „Ziemia
  wokół osi ringu”; `src/3d/earthSpin.js`): oś obrotu prostopadła do płaszczyzny gry (ku kamerze), biegun obrotu =
  `EARTH_SPIN.poleLat / poleLon` (biegun północny), kwaternion siatki = baza (oś → +Z sceny) · obrót wokół osi obiektu
  (`DirectPlanet._spinQuat`, także chmury i soczewka). Ring gry jest w układzie Ziemi RÓWNIKOWY i stoi względem gruntu —
  ring rozgrywki (kolizje, K-7, tranzyty) bez zmian. Kamera gry patrzy na biegun, tarcza obraca się jak koło, gryz (10° N)
  krąży PRZY KRAWĘDZI TARCZY — widać wcięcie w obrysie, korek na dnie jest pod powierzchnią. Kod, który ustawia gryz na
  tarczy, obraca wokół Z sceny (wzór `scripts/webgpu/korek-gra.mjs`, `planety-mapy-gra.mjs` przy `e._spinAxis`), nie
  wokół Y. Tło menu ma własną Ziemię z osią obrotu przechyloną o 10° (gryz w płaszczyźnie ringu — `menuEarthAxis`) i własny
  egzemplarz elektrowni KOREK z tą osią (reguła `menu`, § „Ziemia tła = Ziemia gry”). Dysk poświaty limbu gaśnie nad promieniem
  przechodzącym przez kulę gryzu (`buildRingAtmosphereGraph`, punkt promienia najbliższy środkowi gryzu) — dysk leży
  w płaszczyźnie środka planety, a ściana gryzu przy limbie leży za nim (bez tego granatowy nalot we wcięciu).

- ELEKTROWNIA „KOREK” (`src/3d/earthBitePlant*.js`, brief i kontrakt: `docs/BRIEF-korek.md`): czarna megabudowla na
  dnie gryzu (korek zatykający jądro z akceleratorem wylotu), obudowa dziury (korona brzegu z masztami pola, żebra
  i galerie ścian, brama promienia na osi 270°, przewody i podstacje), promień energii do odbiornika na orbicie
  (1,075 R, magazyn, nadajnik), promień przekaźnikowy do ringu i WINDY DO RINGU (kotwice na placach korony, liny do
  szyny w wewnętrznej krawędzi ringu — szyna obraca się z Ziemią, wózki, kabiny na GPU). Obraz (zasada żelazna 1).
  Budowa: komponenty (`Cork`, `Lining`, `Elevators`, `Orbital`, `Beam`) oddają części w RAMIE ELEKTROWNI
  (`earthBitePlantFrame.js`: Y = oś gryzu, początek na dnie) z atrybutem `aPart` (rodzaj powierzchni `PART`, ziarno,
  z, w; z < 0 — własne uv części), orkiestrator scala je w JEDEN rysunek metalu i JEDEN przepływu (przewody, liny),
  promień ma własne siatki osłon (jasność analityczna), kabiny — dodatek `extras` (jeden rysunek). Wspólne uniformy
  (`PLANT_KEYS`) dzielą z kulą `sunPosition`, `uBite`, `uSunShadowRecv`; graf każdego materiału raz na moduł; model
  światła wspólny (`plantLightContext` / `plantLighting`, węzły współdzielone przez `plantVar` — pułapka 40 w regule
  `webgpu-tsl`). Ring w układzie Ziemi stoi, więc przekaźnik i liny są STAŁE (`attachRing(earthSpinAxis())`; komponenty liczą oś ringu
  przez `plantRingAxis(L)` — `L.ringAxis` z wyglądu albo oś gry; nowy kod elektrowni z osią ringu — tak samo, nie `earthSpinAxis()`;
  `PLANT_LAYOUT.ringInnerR` = `radii.min` ringu Ziemi / R — test). W grze: dziecko kuli Ziemi (`DirectPlanet._ensurePlant`),
  bryły buduje rozgrzewka ekranu ładowania (`'elektrownia KOREK (gryz Ziemi)'`, warstwa 6, faza `loading` — ~0,5 s CPU,
  menu nie czeka), zegar z doby (`plant.update`, zawinięcie co 4 096 s). Kadr gry z biegunem obrotu to w ramie gryzu
  ZAWSZE ten sam rzut (z północy, ~10° nad płaszczyzną elektrowni) — FASADA BOHATERA: południowa korona i górny pas
  południowej ściany; południk gryzu (90°, 270°) rzutuje się na promień, więc tam nie ma wind (`L.elevators` = 0, 60,
  …, 300). Hierarchia jasności w kadrze gry: promień > liny wind > korona i maszty > cięciwy pola i listwy.
  Budżet (test): metal ≤ 600 tys. wierzchołków, przepływ ≤ 150 tys., razem ≤ 900 tys. Narzędzia: test
  `tests/earthBitePlant.test.mjs` (kontrakt, budżet, WGSL wszystkich siatek, ziarna, ring, wpięcie), demo
  `dema/planety-webgpu.html?korek=1` (dodatek `dema/planety-slup.js`: `__slup.viewGame` — kadr gry znad bieguna,
  `__slup.viewPlant` — kadr w ramie elektrowni), zrzuty `node scripts/webgpu/slup-demo.mjs --tylko gra,szczegoly`
  (grupy ról: mat, cork, lining, orbit, beam, elev; `--korek 0` — sam gryz w tych samych kadrach), w grze `node scripts/webgpu/korek-gra.mjs [--query renderWorker=1]`
  (kadry gryzu i odbiornika, koszt GPU z elektrownią i bez, pipeline'y synchroniczne). Zasady wyglądu (runda 5):
  światło pozycyjne na bryle to stalowa oprawa z soczewką na JEDNEJ ścianie (BEACON tylko tam — pudełko BEACON świeci
  środkiem każdej ściany i za dnia czyta się jak kostka do gry); cewka na małym walcu albo pierścieniu — własne uv
  (z < 0, faza |z|; uzwojenia w poprzek uv.x), bo rzut pudełkowy daje ukośne paski jak litery; szeroka listwa w rzucie
  pudełkowym to kratka rurek — listwy wąskie albo z własnym uv; okna z bliska przez `windowPane` (rama, szprosy, głębia,
  nasycony bursztyn — jasne duże pole po ACES bieleje w krem); pasy okien świecą GRUPAMI (ciemne / przygaszone / zapalone
  komórki, klatki schodowe — pionowe akcenty), a rzędy świateł odcinkami — równe linie z daleka to „drabinka”; nocą
  ciemna baza z plamami naświetlaczy (szeroka poświata lamp zlewała się w brązowe wypełnienie płaszczyzn). Słup dymu nad gryzem
  (`src/3d/earthBitePlume*.js`, `?slup=1`) to porzucony prototyp — poza grą.

- KSIĘŻYCE (2026-10-08, `scripts/planety/ksiezyce.py`, `MOON_MAPS` w `planetMaps.js`, `docs/PLANETY-GENERATOR.md` § Księżyce): mapy dzień / noc / normalne z rolą w ekonomii (Luna — stocznia, depoty i garnizony Terra Nova; Io — odkrywki metalu Konsorcjum; Europa — cięcia lodu Unii Pasa po prawdziwych lineae; Ganimedes, Kallisto — depoty Konsorcjum); materiał `src/3d/moonSurface.tsl.js` (MeshStandardNodeMaterial, hak modelu oświetlenia: słońce gry świeci z PŁASZCZYZNY GRY — Słońce − środek, z = 0, jak planety — otoczenie sceny × 0,12, światła nocne z `emissiveMap` zapalane zmrokiem i w cieniu planety; graf raz na wariant, kierunek w `material.uniforms.uSunDir`). Nowy księżyc = wpis w `MOON_MAPS` po `id` strojenia. MIEJSCE KSIĘŻYCA = WĘZEŁ GRY (2026-10-25, etap W nowego warpa): `mapId` strojenia → `SYSTEM_MAP_MOONS` (`src/data/systemMap.js` — kąt i promień orbity względem planety, ten sam punkt co węzeł ruchu v2); bez `Math.random` (zasada żelazna 9) i bez obiegu, więc obraz w trybie off i w workerze ten sam; promień = max(węzeł, `orbitRadius` strojenia) — Io z mapy (60 tys.) leży pod ringiem Jowisza, zostaje 86 tys.; Luna 96 tys., kąt 0,42 (dawniej losowa faza i obieg 220 s na 113 tys.). Strojenie księżyców z bryłą (`MOON_TUNE`, `JUPITER_MOONS_TUNE`, `MOON_BODY_TUNES`), miejsce i promień bryły — czyste dane i funkcje `src/data/moonBodies.js` (`moonGameNode`, `moonStartAngle`, `moonOrbitRadius`, `moonBodyRadius`; ta sama bryła zwalnia skok gracza przy mijanym księżycu — reguła `warp`), re-eksport z `moonPlaceInto` w `src/3d/moonOrbit.js` ( test: obraz = `moonWorldPosition` węzła gry, `tests/warpWorkerMirror.test.mjs`). Luna stoi teraz w węźle portu ruchu v2 — dok i punkty manewrowe przy Lunie rysują się na tarczy księżyca (pass ortho po passie planet). A/B dawnego obiegu: `?ksiezyce=orbita` (adres strony — działa też w workerze renderu).

- MAŁE CIAŁA (2026-10-12, strumień C planu `docs/PLAN-pas-realizm.md`; decyzja użytkownika: duże ciała pasa jako ciała, na Ceres STOLICA UNII PASA): Ceres, Westa, Pallas, Hygiea, Psyche, Pluton z Charonem. Dane — JEDNO źródło `src/data/smallBodies.js` (AU mapy wg umowy planu: liniowo Mars 33 ↔ Jowisz 50,2 — Ceres 38,81, Westa 36,92, Pallas 38,84, Hygiea 40,55, Psyche 39,55, Pluton 127; promień = skala Luny 9 072 j. ściśnięta pierwiastkiem — Ceres 4 717 j., Psyche 2 293, Pluton 7 503; osie, typ, rola, stacje). KĄT: planety mają kąty z ziarna świata zapisu (DECYZJE-2 T3 — `systemMapAngleForSeed`, reguła `warp`, „WARP ZAWSZE DO CELU”; ziarno ustala się przy starcie strony z zapisu — w praktyce układ stały na profil przeglądarki, nowy przez `?reset=economy` / `?ziarno=nowe`), więc `angle` to kąt preferowany, a ostateczny daje `resolveSmallBodyAngles` z położeń świata (blok „MAŁE CIAŁA” w `index.html`): ciało pasa poza torem kampanii (Ziemia → baza piratów — `StoryGame._shipyardCenter` na tych samych danych, studnia + 120 tys. j.), z dala od planet z księżycami i olbrzymów pasa (`planBeltGiantSites`), Pluton 90–180° od Neptuna; te same kąty dostaje ruch v2 (`planetAngles` → `trafficWorld.smallBodyOutposts`: węzły 'ceres' / 'vesta' w punkcie stacji gry). Gra: obiekty `window.smallBodies` (pola jak planety: x, y, r, `orbitZone` — `planetOrbitRadii` działa) w `detectZones` (warp × 0,3 z podłogą łącznego zwolnienia; skok gracza studnię PRZELATUJE, start w niej zablokowany — reguła `warp`, „STUDNIE GRAWITACYJNE”), studniach gracza (`playerTravelWells`) i holownika (`getTravelWells`), celu / starcie i zwolnieniu skoku (`warpPlanetNear`, `planPlayerWarp`), podpisach, radarze i CIC (`hudRadarWorldFeatures`, `drawSolarSystem`). Stacje Unii (`createSmallBodyStations`: „Ceres — Stolica Unii” — bryła stacji Marsa z `MODEL_URLS.ceres`, ~7× większa od `r` stacji; „Westa — Huta Unii” — model domyślny) to zwykłe stacje gry (rynek, dok, frakcja `belt_union`). Skały pola omijają ciała i stacje: `field.setExclusions([...giants.exclusions(), ...smallBodyExclusions(...)])` po `createAsteroidBelt` (nowe wołanie `giants.applyExclusions` zdjęłoby wyłączenia ciał). Render: `DirectSmallBody` (`planet3d.assets.js`) — pass ring-planet (warstwa 6, ortho, bez paralaksy), środek pod płaszczyzną (szczyt z = −400), materiał księżyców z maską słońca (program Luny), kształt bryły z mapy promienia (`src/3d/smallBodyShape.js`: PNG 16 bitów RG, zakres w bloku `SMALL_BODY_SHAPE` `planetMaps.js` — czyta go też generator), doba i nachylenie osi, smuga cienia (`pushShaftDiscWorld`), soczewka świata, rozgrzewka `małe ciała (…)`. Mapy: `scripts/planety/male_ciala.py`, `SMALL_BODY_MAPS` (`docs/PLANETY-GENERATOR.md` § Małe ciała). Nowe ciało = wpis w `smallBodies.js` + `SMALL_BODY_MAPS` + generator. Testy `tests/smallBodies.test.mjs`, w grze `node scripts/webgpu/male-ciala-gra.mjs`, demo `dema/planety-webgpu.html?cialo=ceres|westa|pallas|hygiea|psyche|pluton|charon`.

- ŻYWA ATMOSFERA JOWISZA (2026-10-08, prośba użytkownika: „animowana atmosfera z wielkim wirującym okiem”; `src/3d/jupiterAtmosphere.js` — dane, pasy, wiry, zegar; `jupiterAtmosphere.tsl.js` — barwa dnia z przepływu). Rodzaj grafu `'jupiter'` w `planet3d.assets.tsl.js` = graf powierzchni z `flow` (te same oświetlenie, terminator, pas zachodu, cień ringu, bloom), tylko próbka mapy dnia idzie przez przepływ; inne planety mają WGSL bez zmian, klucze Jowisza (`JUPITER_UNIFORM_KEYS`) dopisuje `JupiterAtmosphere` tylko do jego `uniforms` (nie do `SURFACE_KEYS`). Dwie warstwy ruchu: (1) SZTYWNY, nieograniczony, liczony na CPU w double co klatkę (`_spin` → `jupiterAtm.step()`): pasy-segmenty między lokalnymi minimami profilu wiatru z Cassini (Porco 2003, tabela BAA) jadą każdy swoją średnią prędkością kątową (tablica uniformów `jupiterBands`, na granicy ±0,6° przenikanie barwą — bez narastającego ścinania), wiry leżą w segmentach-plateau (`jupiterBandSegments`), jądro GRS obraca się sztywnie po elipsie (`jupiterVortices`, kąt z CPU); (2) RESZTA w shaderze dwiema fazami przenikanymi (flow map): szybsze dżety w segmencie, kołnierz wirów, turbulencja curl3D ze ścinania — sama mapa przepływu NIE wystarcza (średni wiek próbki stały → w pierwszym rzędzie obraz stoi; zmierzone w zrzutach). Czas = czas gry (`SimClock.render`; w pauzie stoi) × `JupiterAtmTune.timeScale`, przy zbliżeniu wolniej (`zoomFollow`). Próbki mapy tylko z gradientem nieprzesuniętego uv albo poziomem (dowolny przepływ sterowania, bez szwu mipmap). Mapa `jupiter_cassini_color.jpg` (PIA07782 → `scripts/planety/jowisz.py`); położenia wirów zmierzone NA TEJ MAPIE — nowa mapa = nowy pomiar `JUPITER_VORTICES`. Strojenie `window.JupiterAtmTune` (`on: 0` — sama mapa), testy `tests/jupiterAtmosphere.test.mjs`, w grze `node scripts/webgpu/jowisz-gra.mjs` (arkusze ruchu, GIF GRS, A/B, zegar w pauzie, pipeline'y w klatce — 0, koszt GPU).

- ŻYWA ATMOSFERA SATURNA (2026-10-09, prośba użytkownika: „animowana atmosfera Saturna — cyklony, ruchoma atmosfera”; pierścienie przecinające płaszczyznę gry — następna tura). WSPÓLNY SILNIK gazowych olbrzymów `src/3d/gasGiantAtmosphere.js` (model planety: profil wiatru, granice pasów, wiry, czapy polarne, klucze uniformów, nazwy buforów; klasa zegara) + `gasGiantAtmosphere.tsl.js` (barwa dnia z przepływu) — Jowisz jest jego modelem (`JUPITER_MODEL`, API i WGSL bez zmian), Saturn — `src/3d/saturnAtmosphere.js` (rodzaj grafu `'saturn'`, klucze `uSat*`, bufory `saturnBands` / `saturnVortices`). Dane (profil wiatru Cassini, sześciokąt, czapy, burza 2011, wiry) — JEDNO źródło `src/data/saturnAtmosphere.js`, czyta je też generator mapy `scripts/planety/saturn.py` (zmiana położeń = ponowny wypiek). CZAPY POLARNE: za granicą czapy ruch po liniach prądu wokół bieguna (na północy po SZEŚCIOKĄCIE — kształt `polygonShapeCpu`, lustro w generatorze), jądro wiru polarnego obracane sztywnie (kąt w double), segment nad czapą bez ruchu sztywnego. Nowy gazowy olbrzym = nowy `GasGiantModel` + rodzaj w `BUILDERS` (`planet3d.assets.tsl.js`). Opis i źródła: `docs/PLANETY-GENERATOR.md` § Saturn, testy `tests/saturnAtmosphere.test.mjs`, demo `dema/planety-webgpu.html?cialo=saturn`, strojenie `window.SaturnAtmTune`.

- SŁOŃCE GIGANTYCZNE (2026-10-27, prośba użytkownika: „trzeba zrobić gigantyczne słońce — proporcjonalnie jest za małe”; `DirectSun` w `planet3d.assets.js`, grafy `'sun'` i `'sunCorona'` w `planet3d.assets.tsl.js`): promień tarczy = `SUN.r` = `SYSTEM_MAP_CONSTANTS.sunRadius` (200 tys. j. ≈ 5 × Ziemia z ringiem, 4 × Jowisz; dawniej kula 2,4–4,9 tys. w tle — mniejsza od Merkurego) — JEDEN dla obrazu, radaru (`buildHudRadarWorldFeatures`), CIC (stempel tarczy 256 px z marginesem) i rozgrywki; studnia (strefa `sun`: hamuje skok, blokuje start skoku, przeszkoda TRAVEL TO, skok awaryjny) = tarcza × `sunWellMul` 1,1 (`sunWellRadius`, `src/data/systemMap.js` — skok kończy się ~21 tys. j. od brzegu, brzeg w kadrze przy każdym zoomie; Merkury na 338 tys. ze studnią 23 tys. leży 95 tys. dalej). Kolizji z tarczą nie ma (jak planety). Kula leży w PŁASZCZYŹNIE GRY jak małe ciała: pass ring-planet (warstwa 6, ortho, bez paralaksy, `markPlanetLayersActive(true, true)`), szczyt pod płaszczyzną (`SUN_TOP_Z` −400), środek nie głębiej niż `SUN_MIN_CENTER_Z` (kamera ortho z = 150 000, far 400 000 — równik kuli, czyli sylwetka, musi być przed z = −250 000; większe słońce = przesunięcie kamery ortho albo far), bieguny siatki na osi kamery (sylwetka z góry = równik siatki, 512 odcinków). POWIERZCHNIA (stałe `SUN_SURFACE`, nastawy w biegu `uSunLook` — jasność, mezogranulacja, granulacja, brzeg; `SUN_LOOK`): wielka plazma (fbm 3 oktaw z odkształceniem dziedziny liczonym w WIERZCHOŁKACH — varying `vSunWarp`), mezogranulacja (oktawy szumu gradientowego na haszu całkowitym co × 2,4, liczba z rozmiaru piksela na kuli — do okresu ~40 px), GRANULACJA = komórki Worleya 3 × 3 × 3 (`sunCells`: F1, F2, jasność komórki; brzegi faliste — tanie odkształcenie sinusami) z dwóch oktaw przenikanych tak, że komórka ma na ekranie ~22 px w każdym zoomie (z daleka i przy samym brzegu — μ < 0,4 — gaśnie), pociemnienie brzegowe I(μ) = 0,38 + 0,62 √μ z czerwieńszym brzegiem. Pochodne (`fwidth`) PRZED pętlami o długości z piksela — w pętlach bez pochodnych (WGSL odrzuca je w niejednolitym przepływie). Nie wracaj do szczelin z izolinii zera szumu (wyglądały jak „makaron”) ani do jasności plazmy > ~1,8 (z bliska kadr bielał). Tempo: oktawy płyną w KOMÓRKACH na sekundę (na ekranie kilka–kilkadziesiąt px/s w każdym zoomie), obrót tarczy `SUN_SPIN` 3·10⁻⁵ rad/s. KORONA: płaski pierścień nad kulą (`SUN_CORONA` 0,99–1,6 promienia, ONE/ONE, na tarczę zachodzi ~2 px): cienka chromosfera, PŁOMIENIE ZAKORZENIONE — wysokość języka z obwiedni oktaw szumu kierunku (co × 2,5, LOD jak wyżej; `flameH` 0,004 promienia), jasność gaśnie z h / H i ucięty ogon (dłuższe płomienie dawały „włosy” przez pół kadru, stała smuga — grzebień), słaba poświata ze smugami (`uCoronaLook`). Koszt GPU (RTX, 1080p): kadr w całości ze słońcem ~0,55 ms, brzeg ~0,2 ms. Soczewka warpa: rekord 'sun' w płaszczyźnie gry (z = 0, `flat` = zoom), `sunBoost` 1 (symulator `warp-soczewka-sym.mjs` — kontrole K1 przechodzą). Światło, maska słońca i smugi — z prawdziwego środka jak dawniej. Zrzuty i koszt GPU: `node scripts/webgpu/slonce-gra.mjs [--tag x] [--tylko …] [--query renderWorker=1]` (środek, cała tarcza, nad tarczą, brzeg przy zoomie 0,035 / 0,15 / 0,5 / 1,5, brzeg studni, pancernik przy brzegu z HUD-em, mapa CIC; koszt ze słońcem i bez w trybie off); testy `tests/planet3dTSL.test.mjs` (pętle oktaw, komórki, LOD korony, stan mieszania), studnie — `warpStudnie`, `warpDoCelu`, `travelNav`.

- PLANETA Z RINGIEM PRZY POCHYLONEJ KAMERZE (2026-12-03, zgłoszenie usera „planeta z ringiem rozjeżdża się, jak polecisz
  na drugą stronę”; mniejsza tarcza zaakceptowana po zrzutach — „tak, zostaw”): tarcza Ziemi, Marsa i Jowisza = R · cos tilt (`ringPlanetTiltFit` w `planet3d.assets.js`; 0,77 R
  przy 40°) — kula ma na ekranie koło, a jej ring (~1,1 R) elipsę o półosi 1,1 R · cos, więc pełna kula wystawała ponad
  dalszą połowę ringu, a statki za ringiem leżały na jej czaszy (w prawdziwym 3D byłyby za kulą). R · cos to elipsa
  własnego równika: wszystko z płaszczyzny gry poza kołem R leży na ekranie poza tarczą. Rozgrywka (studnia, kolizje,
  radar, cień ringu w świecie ringów) bez zmian; tarcza w masce słońca (`pushShaftDiscWorld`) i soczewka warpa
  (`_lensPlace`) — ta sama skala. Bez pochylenia (K, `?izo=0`), w kamerach 3D i podzielonym ekranie — 1. ELEKTROWNIA
  KOREK przy mniejszej tarczy: wewnętrzna krawędź ringu w jednostkach kuli = `PLANT_DEFAULTS.ringInnerR` / skala (liny
  wind, szyna i przekaźnik sięgają ringu; wygląd elektrowni — `createPlantLook({ ringInnerR })` przy budowie,
  `_fitPlant` — `applyLook` + `attachRing` przy przełączeniu K, ~0,5 s CPU raz). Skala przed pierwszą klatką
  (budowa na ekranie ładowania) — z pochylenia w adresie strony (`ringPlanetTiltFitDefault`).

- HAK OBRAZU CIAŁA `BODY_IMAGE` (`planet3d.assets.js`, 2026-12-04 — dema warpa w rzucie izometrycznym, soczewka osiowa
  `src/3d/warp/axialLens.js`; gra go nie ustawia): `BODY_IMAGE.fn(kind, id, x, y, r, out)` dla planet, księżyców z bryłą
  i słońca (r — promień RYSOWANEJ kuli, planeta z ringiem × `ringPlanetTiltFit`) → true i `out.x / y` (środek obrazu),
  `out.k` (promień obrazu / prawdziwy), `out.shadow` (siła smugi cienia); wtedy położenie, wielkość, culling, tarcza
  w masce słońca i pas cienia ringu idą z obrazu, a kierunek do słońca zostaje prawdziwy (słońce w uniformach przesunięte
  razem z obrazem). `fn` = null — kod i liczby bez zmian. Małe ciała haka nie mają.

- `initPlanets3D(planets, SUN)` — inicjalizacja.

- `updatePlanets3D(dt, cam)` — aktualizacja. W skoku gracza ciała rozstawia soczewka świata (`applyWarpWorldLens`, reguła `warp` — SOCZEWKA ŚWIATA); planeta z ringiem „Halo” publikuje przy tym slot ringu (`warpRingLensSlot` → `WARP_RING_LENS`: obraz, skala, obrót przelotu — ring jedzie z planetą, reguła `ring-halo`), poza soczewką `on = false`. Planeta, do której gracz przyleciał skokiem, zostaje z ustawieniem tarczy z soczewki (`DirectPlanet._lensFace` — pasy do kierunku przylotu, bez obrotu przy końcu soczewki); zwykła klatka orientuje bryłę przez `_orient(null, this._lensFace)` — nowa ścieżka orientacji planety też je składa.

- Planety są częścią wizualnej warstwy 3D, gameplay nadal jest liczony w 2D.

- ATMOSFERA W TRYBIE JEDNEGO ŚWIATA (nowa gra `gra.html`, `Core3D.jedenSwiat`; decyzja użytkownika 2026-12-13: „efekt halo
  był robiony na starą 2D grę — tło atmosfery planety jest znacznie lepsze w dema/planeta-seamless.html oraz
  dema/planeta-zblizenie.html”): każda planeta z wpisem w `ATMOSFERY_PLANET` (`src/data/atmosferyPlanet.js` — Ziemia,
  Mars, Wenus, Jowisz, Saturn, Uran, Neptun; Merkury bez) ma BRYŁĘ atmosfery — powłokę-kulę z rozpraszaniem pojedynczym
  z dema `planeta-zblizenie` (`AtmosferaPlanety`, `src/3d/atmosferaPlanet.js` + `.tsl.js`; rozpraszanie
  `atmosphereScatter` importowane z `src/3d/planetGen/planetGenShell.tsl.js` — WGSL dema bajt w bajt jak przed
  wydzieleniem). Model seamless (niebo i niebieski brzeg liczone w ekranie z kamery przy gruncie) nie przenosi się na
  planetę widzianą z kosmosu ze wspólną głębią — nie jest użyty. Dawna poświata w tym trybie NIE istnieje: bez dysku
  limbu (`createRingAtmosphere`), bez powłoki halo planet (`this.atmosphere = null`), pre-pass halo i quad `planetHaloPass`
  pominięte w Core3D (`jedenSwiat !== true` — także w wolnej kamerze); poświaty księżyców i małych ciał (warstwa 5) przez
  to nie rysują się. Bez flagi (dema, `warp-ped`, `warp-kilwater-gemini`) — obraz jak dotąd.
  - Powłoka (1 + `grubosc`) R, gęstość e^(−h / `hs`), 10 próbek po cięciwie, droga słońca z funkcji Chapmana z gałęzią za
    terminatorem, cień planety — barwa limbu, mgiełka nad tarczą i czerwień terminatora z jednego wzoru. Liczby Ziemi =
    `atmosphereUniforms` dema dla planety terrańskiej z wodą (0,07 R, Hs 0,012 R). Mgiełka grafu powierzchni przy
    powłoce z zewnątrz ×0,6 (`ATM_HAZE_Z_POWLOKA` — jak `HAZE_WITH_SHELL` dema; pełna barwa + powłoka = podwójna
    mgiełka), przy siatce od środka ×1 (`AtmosferaPlanety` przełącza `uHazeColor` planety — opcja `mgielka`).
  - Grubość atmosfery w rozgrywce (`atmosferaPlanety` w `src/gra/cialaNiebieskie.js` — wlot w kulę, zakres głębi kadru)
    = powłoka obrazu: R · `grubosc` (Ziemia 2646 j., Mars 1800, Jowisz 3360). Zmiana grubości = jedna liczba w danych.
  - WARSTWA 0 (pass gry), przezroczysta, addytywna (One, One), test głębi bez zapisu, `renderOrder` 40 — rysuje się PO
    nieprzezroczystych passa gry na wspólnej głębi passów świata: okręt przed planetą zasłania powłokę za sobą (bez
    poświaty na kadłubie), okręt i ring za limbem dostają mgiełkę tylko tam, gdzie promień idzie przez powietrze.
    DŁUG (MGŁA ZA OKRĘTEM): całka po całej cięciwie powłoki, także za okrętem stojącym w powietrzu (okręt w atmosferze
    przy limbie dostaje mgiełkę grubszą niż ta przed nim) — przycięcie całki do głębi sceny wymaga odczytu głębi w passie
    gry, a w three r183 `viewportDepthTexture` kopiuje głębię celu MSAA (4 próbki) do tekstury 1 próbki (błąd walidacji
    WebGPU) i przerywa pass; koszt i droga — `docs/nowa-gra/ATMOSFERA-planet-2026-12-13.md` § 6. Rzeczy z passów po
    passie gry (tarcze, FG) mgiełki nie dostają.
  - JEDNA KAMERA (perspektywa Core3D `free3d`, poza zablokowana jak rzut izometryczny i wolna — decyzja użytkownika
    2026-12-13, reguła `gra-3d`): powłoka liczy promień tylko z kamery perspektywy (kamera ortho — inne strony — powłoki
    chowa). PROMIEŃ (to, czego demo nie ma): z pozycji kamery, start w punkcie powłoki (pozycja kamery 80 R dalej gubiła
    we float32 cięciwę przy limbie); kamera WEWNĄTRZ powłoki albo bliżej niż `ZAPAS_NEAR` (2) × near kamery gry (near =
    10% odległości oka od celu — `zakresPerspektywy`; przód powłoki przy kamerze byłby przecięty: dziura w atmosferze) —
    druga siatka od środka (BackSide, `uShCam.w = 1`), start w kamerze. Jej tył leży za kulą planety — mgiełkę nad gruntem
    daje wtedy graf powierzchni w pełnej barwie. Kamera i słońce w układzie siatki liczone na CPU w double: kamera w haku
    passa gry (`addPassHook('ortho')` — kamera TEGO passa, `ustawKameryAtmosfer`), słońce w `DirectPlanet.update` (i z
    obrotem przelotu w soczewce warpa). Grupa planety bez obrotu — układ siatki = świat × 1/R.
  - Graf raz (`grafAtmosferyPlanety`), dwa lekkie materiały na planetę (przód, od środka) na wspólnym obiekcie `uniforms`;
    rozgrzewka `atmosfery planet (jeden świat)` (obie siatki, kamera perspektywy).
  - Narzędzia: `node scripts/webgpu/gra-zrzuty.mjs --sceny atmosfera [--rozm 5120x1440]` (Ziemia z daleka, limb dnia,
    terminator na limbie i na tarczy, okręt na tle tarczy i za limbem, kamera w atmosferze — poza zablokowana i z boku
    (wolna); czas GPU klatki z powłoką i bez na tej samej stronie), A/B w stronie: `(await import('/src/3d/atmosferaPlanet.js'))
    .ATMOSFERA_TUNE.wlaczona = false`; testy `node --test tests/atmosferaPlanet.test.mjs`. Pomiary i ocena obok dem:
    `docs/nowa-gra/ATMOSFERA-planet-2026-12-13.md`.
  - NIE zrobione: planety generatora (`_attachGen` — inne układy) mają w tym trybie dawną powłokę halo na warstwie 5,
    która się nie rysuje; ring „Halo” nie rzuca cienia na powłokę; atmosfera nie przyciemnia (ekstynkcja) tego, co jest
    za nią — tylko dokłada światło.

- Halo (poświata limbu) Ziemi i Marsa (tryb bez jednego świata — dema): `createRingAtmosphere` w `planet3d.assets.js` — płaski dysk w passie ortho z modelem atmosfery z tła menu (cięciwa przez powłokę R + H, gęstość e^(−h/Hs)), gaśnie do zera na brzegu powłoki. Nie wracaj do powłoki-kuli z maską Fresnela: przy 1,21 R dawała kropkowany łuk, przy 1,034 R ~1% jasności (halo znikało).

- Noc i pas zachodu (2026-10-06, decyzja użytkownika po A/B: noc czarna i NIEprzezroczysta, „prawdziwy ładny pas zachodu”): powierzchnia bez światła otoczenia i szerokiego terminatora (dawne `uAmbient` / `uSunWrap` / `sunsetTint` powierzchni usunięte — dawały szaroniebieską noc Marsa i Jowisza i gruby czerwony pas Ziemi), nocą tylko miasta z mapy nocy (ląd w świetle księżyca odcięty progiem). Pas zachodu z przepuszczalności atmosfery (`SUNSET`, `sunTransmittance`, `sunsetGlow` w `planet3d.assets.tsl.js`): masa powietrza z wysokości słońca, współczynniki = `uHazeBeta × uHazeStrength` planety (Ziemia: złoto → pomarańcz → czerwień, Mars lekko błękitnieje), łuna powietrza tuż za terminatorem gruntu, chmury dłużej oświetlone i barwione tym samym światłem; planety bez mgiełki — zwykły terminator. Nie wracaj do doklejonego pasa barwy ani do przezroczystej nocy (w A/B mgławica przez planetę = hologram). Zrzuty w grze: `node scripts/webgpu/planety-noc-gra.mjs [--tag x --obok A,B]`.

- Materiały w TSL (port WebGPU, zadanie 05): `src/3d/planet3d.assets.tsl.js`. Graf RAZ na rodzaj (powierzchnia,
  chmury, poświata planet tła i księżyców, poświata limbu, słońce), każde ciało dostaje lekki `PlanetBodyNodeMaterial`
  z tymi samymi węzłami; wartości per ciało w `material.uniforms` (obiekty `{ value }` — kontrakt
  `window.EARTH.uniforms.*Texture.value` / `cloudUniforms` dla tła menu bez zmian), tekstury per ciało przez
  `PlanetObjectTextureNode`. Mgławica (`uniforms.map.value` pożycza tło menu) i gwiazdy — węzły za adapterem uniformów.
  Maska słońca: JEDEN import z `sunShadowMask.js` (TSL, zadanie 03) — `sunVisibility()` na ciałach przy ringu
  (`uSunShadowRecv = 1`; planety tła w perspektywie jej nie czytają), `sunShaftBackdrop()` na mgławicy i gwiazdach.

- Gwiazdy (`StarSystem`): WebGPU rysuje punkty zawsze po 1 px, więc to `Mesh` z `InstancedBufferGeometry` (kwadrat ×
  26 000, dane gwiazd w JEDNYM przeplecionym buforze instancji — limit 8 buforów wierzchołków) i kwadrat punktu z GL
  (bok gl_PointSize obcięty do ≥ 1 px, gl_PointCoord z rogów, t w dół). Nie wracaj do `THREE.Points` z rozmiarem.
  Materiał NIEprzezroczysty z mieszaniem addytywnym (`renderOrder` −1: na początku passa tła, pod ringiem, halami K-7
  i planetoidą — przezroczysty przebijał przez nie, pułapka 41 w regule `webgpu-tsl`).
  Skok (zadanie 22): smugi PŁASKIE wzdłuż kursu i front wyjścia od dziobu z `WARP_STARS` (`src/3d/warp/stars.js`, pisze
  tylko sterownik warpa — nie prędkość lotu); dawne rozciąganie i „bicz” przy wyjściu usunięte. Bez warpa gałąź punktu
  jak przed zadaniem 22. W trybie nieba-sfery warstwa deep jest zwinięta (`hideDeep`), a warstwa mid jedzie DROGĄ NIEBA
  (`midSphere`, `cameraOffsetMid`, `starCamMid` — `advanceStarCameraMid`, paralaksa `STAR_MID_SPHERE`; W0 i liczby:
  reguła `niebo`, § „Niebo-sfera”); speed zostaje na kamerze gwiazd (`starCam`, sufit `WARP_STAR_CAMERA.speedCap` × czas kroku z przyrostu
  `RenderWorld.frameClock` — `starClockDt`: worker pomija strony, a sufit z dt jednej strony zwalniał speed N razy).

- Poświata limbu: blend ONE/ONE przez `CustomBlending` — `NodeMaterial` z `premultipliedAlpha = true` mnożyłby kolor
  przez alfę w shaderze (ShaderMaterial z tą flagą zmieniał tylko blend).

- A/B planet, księżyców i stacji w prawdziwej grze (harness nie ma kadru z Ziemią przy ringu):
  `node scripts/webgpu/planety-gra.mjs [--root <worktree tagu webgl-baseline>]`, porównanie `porownaj.mjs`.

## Nowa gra: Słońce i blask

- Słowa użytkownika 2026-12-14 (o wzorcu Worldsmith): „tam jest też bardzo fajne słońce — fajnie świeci z daleka i oślepia —
  w naszej grze słońce jest »do kitu«, stara wersja pod 2D”. Kod PRZETŁUMACZONY z GLSL na TSL (utwór zależny — nota i pełna
  licencja MIT, © 2026 Ovidiu Ionescu: `docs/ZASLUGI.md`, sekcja Worldsmith / „Słońce i blask”): `src/render/sky.js`
  (`SUN_FS`, `starAppearance`) i `src/render/post.js` (`lensFlareOf`, `PROBE_FS`, `project`).
- TYLKO za flagą jednego świata (`Core3D.jedenSwiat`, kamera perspektywy): `DirectSun` tworzy `SlonceNowe`
  (`src/3d/slonce/slonceNowe.js`) i przy wariancie „nowe” chowa dawną kulę i pierścień korony (`mesh.visible`, bez przebudowy).
  Core3D buduje blask i kernel sondy tylko przy fladze (`_createPost` — `start.js` ustawia ją zaraz po `init()`, post powstaje
  z urządzeniem): bez flagi (dema, inne strony) „uber” dostaje `blask: null` — WGSL postu bajt w bajt jak przed Słońcem,
  bez pipeline'u compute sondy (strażnik `tests/fxCore3D.test.mjs`).
- TARCZA: kula jednostkowa 384 × 192 na warstwie ring-planet, nieprzezroczysta, zapis głębi (planeta przed Słońcem je
  zasłania, ring za nim nie wychodzi na tarczę), środek w `group.position` (duże liczby na CPU), odsiew kadru włączony. Graf
  (`slonceNowe.tsl.js`): pociemnienie brzegowe wzorca 1 − (0,50; 0,62; 0,78)(1 − μ^0,8) (μ^0,8 przez exp / log), fotosfera
  od ~7 px promienia (płynnie 5–9 px): granulacja z komórek w pokoleniach 19 / 62 / 200 komórek na promień, każde gaśnie
  poniżej ~3 px na komórkę i od `GRANULACJA_PX_MAX` 40–80 px (następne już jest), bez granulacji przy brzegu (μ 0,2–0,35);
  najgęstsze pokolenie szuka komórek 2 × 2 × 2 (`slonceKomorki8`); cętkowanie, plamy z półcieniem i włóknami w pasie
  średnich szerokości (oś obrotu = pion sceny), pochodnie ku brzegowi. Pole plam i niskie oktawy cętkowania liczone
  w WIERZCHOŁKACH. Zegar animacji zawija się co `OKRES_CZASU_SLONCA` (doba gry — szum nie jest okresowy, przeskok raz na dobę).
- KORONA: kwadrat w płaszczyźnie środka Słońca prostopadłej do linii oko → środek (`Matrix4.lookAt`), addytywnie
  (One, One), test głębi bez zapisu — przód kuli zasłania jego środek. Wysokość h = kąt od środka / promień kątowy (z
  położenia w kwadracie i dR = odległość / promień). Pół boku = 1,2 × zasięg tego, co widać (`zasieg` struktury, korona
  zewnętrzna i aureola do 0,002 HDR — `zasiegKorony`), nie dalej niż `KORONA_H` 18 h i 1,3 rad; korona i aureola gasną do
  zera przy brzegu kwadratu (`hMax`). Korona wewnętrzna e^(−8(h−1)), zewnętrzna h^−3,1 ze strugami równikowymi (zgięte
  jednym szumem kierunku — wzorzec: odkształcenie polem szumu) i drobnymi promieniami (szum w (kierunek, log h), tylko do
  `zasieg`), aureola; na dużej tarczy (10–40 px promienia) chromosfera i sześć protuberancji (stałe z haszu) z żywopłotem.
- WYGLĄD Z ROZMIARU (`wygladSlonca`, `slonceWybory.js`): promień kątowy od ~0,004 rad (Neptun przy orbitach ×10) do
  ~0,6 rad (Merkury ×1); rysowany promień ≥ 1,7 px z zachowaniem energii (jasność × (r / r_rys)²), jasność powierzchni
  110 · (0,0047 / r)^1,75 w [`jasnoscMin` 1,1; `jasnoscMax` 60] — wzorzec [1,7; 220] ma bloom ~14 × słabszy: u nas przy
  1,7 duża tarcza była białą plamą bez granulacji, a punkt z Neptuna ×10 (146) plamą, w której znikał okręt; duża tarcza ma
  głębszy odcień (barwa^(1 + 1,9 · duża)).
- RZUT Z KĄTÓW (`rzutTarczy`, czysty, test): kąt środka od osi θc i najbliższego brzegu θn = θc − kąt; środek na kadrze
  w odległości tg(min(θc, 1,48)) / tg(pół FOV), promień = ta odległość − tg(θn) / tg(pół FOV) (koło styczne do
  PRAWDZIWEGO najbliższego brzegu), wygaszenie z odstępu tego brzegu od kadru (`krawedzBlasku`, zapas 0,35 pół wysokości).
  Duża tarcza ze środkiem daleko poza kadrem (Merkury, środek 70° w bok przy 32:9) wchodzi brzegiem — blask, welon
  i sonda są; promień ekranowy z osi i odstęp środka gasiły je do zera.
- BLASK w JEDNYM poście (`blaskSlonca.js`, „uber” — po rulonie, przed nakładką i ACES): poświata od BRZEGU tarczy (wzorzec
  liczy od środka — u nas duża tarcza świeci wokół brzegu; tylko do 4 pół wysokości od brzegu), gwiazda dyfrakcji 6 ramion
  (gaśnie na dużej tarczy), drobne promienie, smuga, odbicia soczewki (każde tylko w swoim kole) i pierścień widma (tylko
  w swoim pasie) — wzorzec; zasłona dużej tarczy (blask owija brzeg) na pikselach tarczy (jasność sceny wobec tarczy)
  i na zasłaniających × widoczność² — okręt przed tarczą zostaje sylwetką, nad planetą przy wschodzie blask pełny; WELON
  (nasze, na całym ekranie): szeroka poświata rosnąca z rozmiarem kątowym (0,05–0,5 rad) — z Merkurego zalewa kadr. Siła
  `silaBlasku(promień kątowy, widoczność, poziom, krawędź)` — czysta, monotoniczna, z sufitem, liniowa w widoczności
  (test). Core3D liczy rzut i siłę po `syncCamera` (`_updateSunGlare`, stan `Core3D.slonceNowe` z `SlonceNowe.update`);
  `SLONCE_STAN.bezBlasku` — tylko narzędzia (pomiar „nowe bez blasku”).
- SONDA ZASŁONIĘCIA (wzorzec `PROBE_FS`): kernel compute(1) dopięty do JEDNEGO `renderer.compute(lista)` bloomu (bez
  passa renderu i celu), 64 próbki tarczy (do 0,78 promienia) w obrazie sceny PO rozwiązaniu MSAA, jasność wobec
  oczekiwanej (radiancja × pociemnienie brzegu), próg 0,2–0,55 — planeta, ring, kadłub przed tarczą (~1) wobec tarczy.
  Od smug (2026-12-14) widoczność próbki = ZNACZNIK TARCZY w alfie (niżej), nie jasność; próbki do 0,97 promienia.
  Głębi nie czyta (cel MSAA — dług „mgła atmosfery za okrętem”, reguła `gra-3d`). Wynik w buforze storage vec4:
  widoczność wygładzona (τ = `sondaTau` 0,08 s — narasta i gaśnie płynnie), ŚRODEK widocznej części (blask ze skrawka
  wschodzącego zza limbu, promień skuteczny R · √widoczność — bez pierścienia nad zasłoniętym środkiem), zmierzona.
  Próbki poza kadrem pominięte, wszystkie poza kadrem — wartość poprzednia. Brzeg za płaszczyzną boczną albo daleko za
  kadrem — bez sondy.
- ZNACZNIK TARCZY W ALFIE (nowa gra): tarcza nowego Słońca (nieprzezroczysta, własny `fragmentNode` — three wymusza
  alfę 1 tylko w zwykłym potoku materiału) pisze w alfę celu sceny `ZNACZNIK_TARCZY` (−1024, `slonceWybory.js`);
  wszystko nieprzezroczyste przed nią nadpisuje alfę swoją (1), addytywne (korona — alfa 0, dysze, pociski, atmosfera)
  dokładają kilka jednostek (emitery są przezroczyste), zwykłe mieszanie daje część, MSAA — część piksela. Widoczna część
  tarczy = clamp((1 − a) / (1 − znacznik)) (`widocznoscZAlfy`). Czytają ją sonda zasłonięcia, maska smug i `naDysku` blasku;
  „uber” przywraca alfę 1 przed wyjściem (`zastosujBlaskSlonca`, poza gałęzią blasku). Bloom (rozmycia piszą alfę 1,
  „uber” bierze max(rgb) bloomu) i kilwater (czyta tylko rgb) znacznika nie widzą. Nowy materiał rysowany po tarczy, który
  pisze alfę bez mieszania, a ma być przezroczysty dla Słońca — przemyśl jego alfę (opaque = zasłania).
- SMUGI („god rays”, `src/3d/slonce/smugiSlonca.js`; słowa użytkownika 2026-12-14: „patrzę na słońce, przed kamerą jest
  statek — chcę mieć piękne shafty”; domyślny widok to skala ×10 — mała tarcza ~18 px promienia): MASKA BIEGUNOWA wokół
  środka tarczy (`SMUGI_MASKA` 1024 kąty × 64 promienie, stały rozmiar — rozdzielczość idzie za tarczą), 3 kernele compute
  na liście `extra` passa compute bloomu (po sondzie): (1) widoczność tarczy w (θ, ρ) z 2 odczytów ZNACZNIKA w alfie sceny
  w pełnej rozdzielczości (punkt poza prawdziwą tarczą z KĄTA od kierunku Słońca przesunięty w głąb; poza kadrem —
  widoczny), (2) suma narastająca po ρ w 4 kanałach (ostry, ±1,6° po kącie, szeroko ~7° z lewej i z prawej), (3) stan:
  zasłonięta część pierścienia [0,6; 1] tarczy, wygładzona jak sonda (po przerwie w smugach — bez wygładzania; NaN
  odsiany). Promień od piksela do środka przecina tarczę wzdłuż promienia o tym samym kącie, więc „uber” robi DWA odczyty:
  N = widoczność odcinka promienia tuż przy pikselu — w tarczy [ρ − 0,2; ρ] (piksel zasłaniający sam siebie = sylwetka),
  poza nią pierścień [0,6; 1] — CIĄGŁE na brzegu tarczy (`SMUGI_ODCINEK`, lustro CPU `widocznoscOdcinkaCpu`; bez osobnego
  członu „piksel w tarczy”, który rysował zarys tarczy na zasłonach). Smugi liczą się POZA bramką sondy (własna
  widoczność z maski). Poświata, drobne promienie i welon × (1 − ciemne · e^(−odl. / zasięg klinów) · (1 − N))² — klin
  kończy się miękko w poświacie, sylwetka prawie czarna; zasłona `naTarczy` ze smugami bierze tylko widoczność piksela.
  JASNE SNOPY: szczelina — widoczna, a zasłonięta z OBU stron (luki między nadbudówkami, maszty; krawędź odsłoniętej części
  snopu nie daje), brzeg ostry przy tarczy i miękki dalej, sufit pojedynczego snopu (szeroka szczelina nie robi „latarni”),
  zanik `ksztaltSmug` (mała tarcza e-krotnie 0,65, duża 0,4 pół wysokości kadru), przy tarczy × N² piksela, × siła
  z zasłonięcia (0 bez zasłon — zwykły widok bez zmian; najmocniej przy częściowym — wyłanianie). Siła `silaSmug`
  (poziom, wygaszenie za kadrem jak blask, gaśnie przy promieniu rzutu 0,55–1,3 pół wysokości). Przełącznik „Smugi Słońca:
  wyłączone / subtelne / mocne” (`slonceSmugi`, na żywo, domyślnie mocne; wyłączone — kernele nie idą). Rozgrzewka
  `Core3D: smugi Słońca (compute)`. Podgląd narzędzi `Core3D.smugiPodglad` = 1 (R zasłonięcie promienia, G widoczność,
  B szczeliny × 4) / 2 (widoczna część tarczy z alfy). Bez flagi jednego świata nic z tego nie powstaje. Liczby i braki:
  `docs/nowa-gra/SMUGI-slonca-2026-12-14.md`.
- PRZEŁĄCZNIKI (decyzja użytkownika 2026-12-14 — wariant do oceny = przełącznik w grze): „Słońce: dawne / nowe”,
  „Blask Słońca: słaby / średni / mocny” i „Smugi Słońca: wyłączone / subtelne / mocne” (na żywo, panel F2) — wpisy `src/gra/slonce/przelaczniki.js`, rejestruje je moduł
  `src/gra/slonce/modul.js` (przed panelem w `MODULY_GRY`; zapisany wybór działa od pierwszej klatki), stan w
  `slonceWybory.js` (`SLONCE_STAN`; domyślnie nowe, średni). Narzędzia przełączają przez hak `window.__gra.slonce.ustaw`
  (rejestr, jak panel), bez parametru adresu.
- Światło sceny bez zmian: kierunek i barwa światła słońca, cienie, strona dzienna planet i atmosfera liczą się z tego
  samego środka co tarcza. Kokpit i znaczniki (DOM) leżą nad blaskiem.
- Rozgrzewka: wpis `Słońce nowe i dawne (jeden świat)` (warstwa 6, kamera perspektywy) — tarcza i korona nowego oraz kula
  i pierścień dawnego Słońca WSZYSTKICH żywych egzemplarzy (dawne jest ukryte od pierwszej klatki, a przełącznik „dawne”
  nie może kompilować w klatce); kernel sondy — `Core3D: sonda Słońca (compute)` przy poście (tylko przy fladze).
  Narzędzie liczy pipeline'y synchroniczne po przełączeniach nowe ↔ dawne i każdej sile blasku (ma być 0).
- DŁUGI (przegląd 2026-12-14): (dług „sonda porównuje kolor” zdjęty znacznikiem tarczy w alfie) przy promieniu tarczy < ~3 px blask może lekko pulsować przy ruchu kamery (próbki trafiają między piksele); przy
  rozdzielczości dynamicznej granulacja i jasność małej tarczy lekko się zmieniają (próg w px i promień minimalny
  z rozmiaru bufora); zasługi w paczce wydania — reguła `electron-wydanie`.
- Jak sprawdzić: `node --test tests/slonce.test.mjs`; zrzuty `node scripts/webgpu/gra-zrzuty.mjs --sceny slonce
  [--query orbity=10] [--rozm 5120x1440] [--bezKosztu 1 | --tylkoKoszt 1] [--rundy N]` (pary dawne / nowe z Merkurego,
  Ziemi, Jowisza, Neptuna; Merkury bokiem; kamera zablokowana; wschód zza Ziemi z odczytem sondy; za ringiem; za kadłubem;
  poziomy blasku; pipeline'y po przełączeniach; czytelność DOM — panel F2, kokpit i znaczniki planet przy tarczy, blask średni / mocny, `dom-*`; koszt GPU / CPU w JEDNYM przebiegu — warianty dawne / nowe / nowe bez
  blasku na zmianę, mediana i kwartyle); odczyt sondy w stronie (narzędzia, bufor storage) `new Float32Array(await
  Core3D.renderer.getArrayBufferAsync(Core3D._blask.bufor))` — [widoczność, środek x, y, zmierzona], liczniki
  `Core3D.slonceStats`. Pomiary i zrzuty: `docs/nowa-gra/SLONCE-2026-12-14.md`. SMUGI: `node --test tests/smugiSlonca.test.mjs`;
  `node scripts/webgpu/gra-zrzuty.mjs --sceny smugi [--query orbity=10] [--rozm 5120x1440] [--smugiBezKosztu 1 |
  --smugiTylkoKoszt 1] [--smugiRundy N]` (za burtą Atlasa: część tarczy, cała, obok; wschód zza Ziemi; za krawędzią kadru;
  przez ring; dziobem; krawędź kadłuba z bliska i z daleka; zza Bellatora — każdy wyłączone / subtelne / mocne, podglądy;
  seria 8 klatek przesuwu okrętu przez tarczę z odczytem stanu; obrót kamery 8 klatek; pipeline'y po przełączeniach;
  koszt GPU wył. / mocne na zmianę, liczniki `Core3D.smugiStats`).
