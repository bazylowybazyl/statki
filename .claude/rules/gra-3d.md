---
paths:
  - "gra.html"
  - "src/gra/**"
  - "src/okrety-szkielet/**"
  - "src/3d/okretySzkielet/**"
  - "scripts/webgpu/gra-zrzuty.mjs"
  - "tests/graNowa.test.mjs"
  - "tests/rdzenCzysty.test.mjs"
  - "tests/jedenSwiat.test.mjs"
---

# Nowa gra 3D: strona `gra.html`, okręty na szkielecie, kamera z prawdziwą wysokością

> Reguła obszaru. Plan prowadzący: `docs/PLAN-nowa-gra-3d.md` (decyzje użytkownika słowo w słowo, kroki § 5). Zasady
> przekrojowe i indeks reguł: `AGENTS.md`. Stan i zasady w czasie teraźniejszym; historia i pomiary — do `docs/`.

## Co jest (krok 1 planu, 2026-12-13)

- `/gra.html` — kurtyna, potem od razu gra (bez menu): Atlas na szkielecie z płytami przy Ziemi z ringiem „Halo”
  (na zachód od Ziemi, `ODSTEP_OD_RINGU` j. za zewnętrzną krawędzią ringu — kamera 40° widzi start, nie za kulą), trzy
  kukły w rzędzie (Bellator, frachtowiec TN,
  Iron Skull), Słońce, planety, pas asteroid, niebo. Lot jak demo szkieletu (W / S ciąg, A / D obrót, Q / E boki, Shift
  dopalacz), pion R w górę / F w dół, kółko — zoom, stuknięcie Alt (przy puszczeniu, bez innego klawisza w trakcie) — wolna kamera (PPM obrót, ŚPM / Shift + PPM przesuw), LPM —
  strzał promieniem z kamery w kursor (1 / 2 / 3 — lekka seria / ciężka / rakieta, jak demo), K — kukły działające ↔
  wraki, T — taran pokazowy w pierwszą kukłę, Backspace — okręty od nowa, P — pauza, H — HUD. HUD w DOM (prędkość, kurs,
  wysokość nad płaszczyzną, pion, kl/s, ściąga). Poza krokiem 1: warp, wieże i pociski, AI, kokpit, menu, zapis, worker
  renderu, kolizje z planetami i płytą ringu, dźwięk.
- Powłoka cienka: `gra.html` (kanwa, kurtyna, HUD) → `src/gra/start.js` (kolejność startu, pętla, wejście DOM, hak
  `window.__gra`). Gra NIE importuje nic z `dema/` (zasada nowej gry) ani starej powłoki (`index.html`, grupa DO ARCHIWUM
  spisu `docs/nowa-gra/SPIS-importow-2026-12-13.md`) i nie woła `HullBodies`. Plik `src/game/hullBodies.js` jest jednak
  dziś w grafie strony POŚREDNIO (stan 2026-12-13): `swiat.js → src/game/haloRingWorld.js → k7BerthFit.js →
  hullFootprint.js → hullBodies.js` (ring), `src/3d/okretySzkielet/dysze3D.js → src/3d/sideJets3D.js → weapons/weaponFx.js
  → hullDamageMap.js → hullBodies.js` (strugi dysz SIDE) i `core3d.js → fx/lightGrid.js → hullMounts.js → hullBodies.js`
  (znika z wycięciem starej powłoki — krok 0). Nowe odwołanie w kodzie gry — nie; te ścieżki do przecięcia (Znane długi).

## Pliki

- `src/gra/uklad.js` — JEDYNE miejsce przeliczenia układów (czyste). Fizyka szkieletu: X wschód, Y północ, Z w górę, kurs
  (yaw) od +X przeciwnie do zegara, liczby wokół POCZĄTKU FIZYKI. Scena Core3D: te same osie (X = x gry, Y = −y gry, Z w
  górę), scena = początek + fizyka (bez obrotu i skali). Gra 2D (mapa układu, planety, ring, pas, kamera Core3D
  `{ x, y, zoom, tilt }`): x = X, y = −Y. Wysokość z wszędzie ta sama. Nowy kod, który przelicza między tymi układami —
  przez ten moduł, nie własnym `−y`.
- `src/gra/mapaUkladu.js` — układ Sol jak stara gra (`buildSystemMap`, pas `BELT_DEFINITIONS`, `DEFAULT_PLANET_SCALE`,
  świat 12 mln j., Słońce w (6e6, 6e6)); kąty planet z ziarna `ZIARNO_STARTU` albo `?ziarno=` (bez zapisu — świat
  powtarzalny); `miejsceStartu` — punkt przy ringu Ziemi.
- `src/gra/swiat.js` — start świata na Core3D w kolejności audytu (`docs/nowa-gra/AUDYT-swiat-obraz-2026-12-13.md` § 2.2):
  `Core3D.init` → `ready` → `initPlanets3D` (STAŁE ŚWIATŁA SCENY przed jakąkolwiek rozgrzewką) → ring (`HaloRingWorld` +
  `HaloRingGame`, `showcaseRing('earth')` do `ready`) → pas (`precompute`, `initGpu`); klatka świata: planety → ring
  (kamera TEJ klatki) → pas. Stan dla modułów obrazu: fasada `RenderWorld` w trybie `off` (globale okna `SUN`, `planets`,
  `camera`, `ship`, `__interpShipPose`, `OPTIONS`, `__frameNowMs`) — wszystkie z jednego obiektu `utworzStanRenderu`.
  Źródło `RenderWorld.setSource` wymaga pól strony (okno, DPR, adres, kanwa, magazyn) — do zrobienia z workerem renderu.
- `src/gra/okrety.js` — dane okrętów (`assets/statki-szkielet/<model>/`), fizyka w WORKERZE (`src/okrety-szkielet/
  fizyka.worker.js`) i LUSTRO na stronie (`ScenaSzkieletu` z tych samych danych + `FizykaZdalna`, wyprzedzenie 2 kroki),
  najwyżej 2 kroki 60 Hz na klatkę (zatkana klatka — świat zwalnia), rozkazy: reset, taran, kukły, strzał. Opcje sceny =
  domyślne dema (`opcjeSceny`: działające kukły, wgryzanie, masy z gry, sprężystość i zderzenia odłamków) poza
  SZKIELETEM: RZADKI z Blendera (`<model>/rzadki/`, decyzja użytkownika 2026-12-13 — „rzadki z Blendera wyszedł OK”; demo
  ma przełącznik). Obraz = fizyka: bryły belek to te same belki, które liczy fizyka — niczego nie chowamy sztuczką;
  belka wystająca z poszycia to sprawa danych z Blendera.
- `src/gra/kamera.js` (czysty) — tryb `gra`: kamera pochylona 40° Core3D (ścięcie `tiltProjection`), środek kadru za
  okrętem NA JEGO WYSOKOŚCI (`kameraNadPunktem`: −z·tg w y gry), wyprzedzenie z rigu gry (`stepCameraRig`, offset w px —
  pion ÷ cos), zoom w sprężynie log raz na klatkę; tryb `wolna`: perspektywa Core3D `free3d` krążąca wokół gracza (baza
  jak `dema/statki-szkielet/obraz/kamera.js`, odległość z zoomu i FOV — wejście w tryb bez skoku skali). `promienEkranu` —
  promień strzału przez piksel (lustro rzutu Core3D, test).
- `src/gra/akcje.js` (czysty) — rejestr akcji nowej gry na warstwie `src/input/` (`createInput` z własnym układem
  klawiatury); nowa akcja = wpis w `AKCJE_GRY` + obsługa w `start.js`; kolizje klawiszy pilnuje test.
- `src/gra/hud.js` — HUD w DOM (`odczytHud` czysty).
- `src/okrety-szkielet/` — czyste moduły fizyki szkieletu przeniesione z dema (`git mv` 2026-12-13): scena, fizyka, płyty,
  migawka, worker, lustro, rejestr modeli, model lotu `lot.js` (dawne `dema/miasto-lot/lot.js` — tam re-eksport dla dem
  miasta) i czyste części obrazu (`obraz/`: czytnik GLB, iskry z fizyki, naprawa trójkątów, widoczność belek + worker,
  rozstaw dysz). Demo `dema/statki-szkielet.html` czyta je stąd i działa jak przed przeniesieniem (użytkownik w nim ocenia);
  jego obraz (`dema/statki-szkielet/obraz/*`, własny renderer) zostaje w demie.
- `src/3d/okretySzkielet/` — obraz okrętów w Core3D: kopie obrazu dema (`partia.js` — płyty i części w jednej siatce na
  okręt, `belki3D.js` — bryły belek, `dysze3D.js` — dysze pionowe i boczne z efektem SIDE gry, `drganiaTSL.js`), `iskry.js`
  (pula i materiał z `dema/statki-3d/obraz/iskry.js`), `otoczenie.js` (mapa otoczenia płyt), `obrazOkretow.js`
  (`SwiatOkretow3D`: grupa, obraz każdego okrętu, iskry ze zdarzeń kroku, wpisy rozgrzewki). Kopie są świadome — demo ma
  zostać bez zmian; zmiana wyglądu okrętów w grze idzie tutaj (i ewentualnie świadomie w demie).

## Moduły gry — miejsce wpięcia kroków planu (`src/gra/moduly.js`)

- Każdy krok planu wpina się w powłokę JEDNYM modułem z własnego katalogu: `src/gra/naped/` (krok 2), `src/gra/walka/`
  (krok 3), `src/gra/interfejs/` (krok 4) — `modul.js` (obiekt z hakami) i `akcje.js` (czysta lista akcji, wchodzi do
  `AKCJE_GRY`). Kontrakt haków, pola `ctx` i `t` — nagłówek `src/gra/moduly.js`; wywołania (czyste, test `graModuly`) —
  `src/gra/hakiModulow.js`. Haki: `start`, `akcja`, `wskaznik` (mysz), `przedKrokiem`, `poKrokuFizyki`, `poKamerze`,
  `poRenderze`, `liniaHud`, `hak` (narzędzia: `window.__gra.<nazwa>`).
- Moduł NIE edytuje `start.js`, `akcje.js` ani `hud.js`. Brakuje haka albo pola `ctx` → dopisz je w `moduly.js`,
  `hakiModulow.js` i `start.js` jedną małą, osobną zmianą (kilka kroków planu powstaje równolegle — duże zmiany w powłoce
  gryzą się przy scalaniu). Własne elementy DOM moduł tworzy sam w `start(ctx)` albo dostaje je w `gra.html` w swoim
  oznaczonym bloku.
- Logika rozgrywki modułu (napęd, pociski, czujniki) mieszka w czystych modułach rdzenia i idzie rozkazami / migawką
  (sekcja niżej); `modul.js` to tylko klej strony: wejście → rozkazy, migawka → obraz i HUD.
- Nowy obszar gry = nowy katalog z `modul.js` + `akcje.js`, wpis na liście `MODULY_GRY` i w `AKCJE_GRY` (`akcje.js`).

## Granica rdzenia (czysty rdzeń — decyzja użytkownika 2026-12-13, plan § 4)

- Rdzeń symulacji = `src/okrety-szkielet/**` i CAŁY graf jego importów (silnik belek `src/game/destructorBeams3D.js`
  i `beam*3D.js`, model lotu `src/game/flight/*`, tabele `src/data/*`): bez `three`, DOM, okna, kanw, `Core3D`
  i bibliotek; worker (`fizyka.worker.js`) to tylko transport. Ma się dać przenieść do kodu natywnego albo podmienić obraz
  bez pisania gry drugi raz. Strażnik `tests/rdzenCzysty.test.mjs` (graf importów, słowa zakazane, jawne wyjątki z powodem
  — dziś jeden: osłonięte `typeof document` w `src/game/voxelBody3D.js`, gałąź tekstur, której szkielet nie woła).
  Nowa logika symulacji (lot NPC, pociski, wieże) → do rdzenia, na tych samych zasadach; przeliczenie współrzędnych
  rdzeń ↔ obraz zostaje po stronie obrazu / adaptera (`src/gra/uklad.js`).
- ROZKAZY (strona → rdzeń, kanał `FizykaZdalna`, `src/gra/okrety.js`):
  `kroki { n, wejscie }` — stery gracza co klatkę (`naprzod`, `wstecz`, `lewo`, `prawo`, `bokL`, `bokP`, `gora`, `dol`,
  `dopalacz`; obiekt `F.stery` strony, nigdy `fiz.wejscie` lustra), `rozkaz`: `reset(opcje)`, `taranuj(v, strona)`,
  `ustawKukly('dzialajace' | 'wraki')`, `strzelSwiat(bron, ox, oy, oz, dx, dy, dz)` (układ fizyki); protokół workera
  zna też `tryb`, `ustawSprezystosc`, `zgniot`, `stabilizatory`, `odlamki`, `strzelM` (gra ich dziś nie wysyła).
- MIGAWKA (rdzeń → strona, `src/okrety-szkielet/migawka.js`): pakiet KROKU — `czas`, `dt`, `stat`, na okręt `ramy`
  (rama M: pos 3, R 9, sh 3, o 3 — f64), `ciala` (ciało główne: pos 3, vel 3, angVel 3, quat 4 — f64), `drg` (postacie
  drgań q i qPoprz), zdarzenia iskier (`zerwane` belki, `zdarzenia` oderwań płyt, `rozbicia`), `ster` okrętów, `slady`
  styku par, `sladyTaranu`, `taran`, `sterDysz`; PACZKA (po krokach) — na okręt: węzły `X` (f64) + `zerw`, `plast`,
  `czesc` (gdy się ruszyły), zakres póz płyt `poza` (f32, 9 × vec4 na obiekt, od `pozaLo`), rekordy lotu `lotO` / `lot`
  albo `lotWszystko` (f32, 5 × vec4), nowe płyty w locie `wolne`, `stanPlyt`, liczniki, `tBazy`, `kotwica`, stan kukły
  (`dzialajacy`, `wrakPowod`), części ciała; całość: `ped`, `bryly`. Strona wkłada ją w LUSTRO (`ScenaSzkieletu` z tymi
  samymi danymi i opcjami — nigdy nie liczy kroku); obraz, HUD i hak `__gra` tylko je czytają.
- Gdzie strona jeszcze dotyka lustra metodami (świadomie, do zdjęcia przy czystym układzie migawki z tablic): budowa
  lustra z tymi samymi opcjami co worker (`ustawSprezystosc`, `zderzeniaOdlamkow`) i jego `reset` przy wyniku rozkazu
  reset (protokół kanału); obraz podmienia tablice lustra `stan.poza` / `stan.lot` na bufory GPU (migawka pisze wprost do
  nich — bez kopii) i odbiera listy zmian `stan.wezBrud` / `wezLotBrud`. Strażnik pilnuje, że nikt nie woła na lustrze
  `krok`, `taranuj`, `strzelSwiat`, `strzelM`, `ustawKukly`, `ustawZgniot` ani nie pisze `wejscie`.
- Demo `dema/statki-szkielet.js` łamie granicę (zostaje, jak jest — tam ocenia użytkownik): w trybie `?fizyka=strona`
  liczy krok na stronie (`fiz.krok`, `taranuj`, `strzelSwiat`, `strzelM`), pisze `fiz.wejscie` z klawiszy (także
  w trybie workera, przed `zamow`), woła na lustrze `ustawZgniot`, `ustawKukly`, `ustawSprezystosc`, pisze
  `trybTaranu`, `trybStabilizatorow`, `masy`, a narzędzia czytają `ok.model.bodies` / `fiz.stat` wprost.

## Zasady obrazu okrętów (Core3D)

- WYSOKOŚĆ PRAWDZIWA: okręty leżą na swoim z, bez `modelSlabDepth` i bez „z jako kolejność warstw”. Kamera pochylona Core3D
  to rzut ortho ze ścięciem y' = y·cos + z·sin, a głębia = z świata — wzdłuż promienia ścięcia to ta sama kolejność co
  w kamerze obróconej o 40°, więc okręt wyżej zasłania niższy (zrzut `05-gracz-nad-kukla`).

## Jeden świat 3D (decyzja użytkownika 2026-12-13, po pierwszym locie)

- Słowa użytkownika: „na rzucie izometrycznym musi być tak samo, bez sztuczek — […] trzymamy się 3D — taki przelot
  zainicjuje lądowanie na planecie”. Kamera 40° (domyślna) i wolna (Alt) patrzą na TĘ SAMĄ scenę: te same pozycje
  i rozmiary ciał i okrętów, prawdziwe przesłanianie; Alt zmienia tylko rzut i punkt widzenia (test: wielokrotny Alt nie
  rusza żadnej pozycji świata — scena `jedenSwiat`).
- Flaga `Core3D.jedenSwiat = true` (ustawia ją TYLKO `start.js`, zaraz po `Core3D.init`, przed planetami; inne strony —
  false, obraz jak dotąd: A/B `warp-ped` i `warp-kilwater-gemini` w raporcie kroku). Za nią:
  - `planet3d.assets.js` (`jedenSwiatOn()`): każde ciało — planety, księżyce, małe ciała, Słońce — ma środek kuli w płaszczyźnie
    gry (z = 0) i promień rysowanej kuli bez `ringPlanetTiltFit` (R, nie R·cos), w OBU kamerach (bez planet tła na
    z = −50 000, bez Słońca „pod podłogą”, bez przesunięć `tiltBodyPlace`); korona Słońca twarzą do kamery w obu (wolna —
    `_placeFree3D`). Ring w płaszczyźnie wokół planety jak dotąd.
  - `core3d.js`: kamera pochylona to dalej `cameraOrtho` ze ścięciem (prawdziwy rzut równoległy pod 40° — test `jedenSwiat`
    porównuje z kamerą obróconą: ten sam piksel i ta sama kolejność głębi), ale (1) WSPÓLNA GŁĘBIA passów świata: tło
    (perspektywa) czyści kolor i głębię, pierwszy pass świata po nim czyści głębię, dalej bez czyszczenia (planety, ring,
    świat gry, tarcze, FG) — kula zasłania okręt za nią, okręt przed nią zasłania ją; (2) oko i far kamery z zakresu z
    kamery gry (`cam.zMin` / `cam.zMax` → `zakresKameryJedenSwiat`): gra liczy go co klatkę z kul w kadrze
    (`zakresGlebiKadru`, `src/gra/cialaNiebieskie.js`: ±(R + atmosfera + 3000), bez kul ±25 000) — głębia ortho jest liniowa,
    krok ≈ zakres / 2²⁴ (Ziemia w kadrze ~0,005 j.; Słońce w kadrze ~0,025 j.); (3) bez przysuwania near passów gry
    (`ORTHO_GAME_NEAR`) — jeden zakres dla wszystkich passów. Wolna kamera — dawna ścieżka `free3d` (wspólna głębia
    perspektywy, near ≥ 2 j., far 3 mln j.).
  - Typ kamery passów się nie zmienia (40° — ortho, wolna — perspektywa, jak dotąd) — rozgrzewka bez nowych wpisów;
    zmienia się tylko czyszczenie głębi (loadOp passa), nie pipeline'y.
- WLOT W PLANETĘ (bez blokady i mechaniki): `wlotWCialo` (`cialaNiebieskie.js`, z mapy układu i pozy gracza) — okręt
  wewnątrz kuli ciała z atmosferą (`ATMOSFERA`: Ziemia 1250 j., Mars 700, Jowisz 2400, inne 3% R) → linia HUD
  „<ciało>: wejście w atmosferę — lądowanie w budowie” (`tekstWlotu`), `stats().wlot`. Nad planetą się nie przelatuje.
- Start gracza i kukieł: na zachód od Ziemi (`miejsceStartu(…, kierunek = [−1, 0])`) — poza kulą i płytą ringu, nie za
  kulą w kamerze 40° (punkt na północ od środka bliżej niż R / cos tilt jest zasłonięty; wzór
  `zaslonietyWKameraPochylonej`, test).
- CO W NOWEJ ŚCIEŻCE NIE DZIAŁA (lista dla kolejnych kroków, nie do naprawy w kroku 1):
  - maska słońca (smugi i cienie ciał w ekranie, `_renderSunShadowMask`) liczy tarcze ciał jak w płaszczyźnie gry
    (`pushShaftDiscWorld` z promieniem rysowanej kuli) — w kamerze 40° cień planety pada „płasko”, w wolnej maska jest
    wyłączona (dwie kamery cieniują ring i planety różnie);
  - poświata planet (pre-pass halo i quad `planetHaloPass`) i poświata limbu ringowych planet to obraz w ekranie
    z własną maską głębi — przy okręcie przed kulą może świecić na kadłubie (nie sprawdzone);
  - refrakcja DIST, gorące powietrze, nakładka czujników, mgła wojny w poście i pass kilwatera liczą się z płaszczyzny gry
    (w wolnej kamerze wyłączone jak dotąd; w 40° zakładają ciała pod płaszczyzną);
  - pas asteroid: skały gry pod płaszczyzną (z ≈ −1,45 r) i tło skał w perspektywie passa tła — z wspólną głębią mogą
    przesłaniać inaczej niż dawniej; bez sprawdzenia (pas daleko od startu);
  - soczewka warpa (`lensOn`, `WARP_RING_LENS`) i `BODY_IMAGE` — dalej z dawnymi założeniami (warp poza krokiem 1);
  - cień rzucany przez kulę planety na okręty — tylko przez mapę cienia słońca (kamera cienia wokół kadru, far 10 000 j.):
    okręt w cieniu planety nie jest przyciemniany;
  - Słońce: przy kadrze ze Słońcem zakres głębi ±203 tys. j. (krok ~0,025 j.) — sprawdzić migotanie przy przelotach
    w kroku 2.
- DUŻE LICZBY TYLKO NA CPU: wszystko z `src/3d/okretySzkielet` wisi w JEDNEJ grupie z `position` = początek fizyki
  w scenie (5–10 mln j.); dzieci (ramy okrętów, dysze, iskry) w układzie fizyki. three składa `matrixWorld`
  i `modelViewMatrix` w double (`highPrecision`), shadery dostają małe liczby. Nowa rzecz przy okręcie → do tej grupy,
  w układzie fizyki; nie wpisuj pozycji sceny do atrybutów ani buforów.
- Warstwa 0 (pass gry `ortho` z zapisem głębi; w wolnej kamerze — wspólna głębia perspektywy). Płyty: `MeshStandardNode-
  Material` w świetle sceny Core3D (słońce planet z mapą cienia, otoczenie) + WŁASNA mapa otoczenia (`otoczenie.js` —
  niebo dema PMREM, łuna obracana za słońcem `envMapRotation`): bez niej metal z GLB wychodzi czarny. `scene.environment`
  Core3D zostaje pusty (planety, ring, reszta). Bryły belek: Lambert z `SwiatOkretow3D.kierunekSlonca` (strona ustawia go
  co klatkę jak światło słońca planet — 2600 j. ku Słońcu, 3000 j. w górę).
- Cień: płyty rzucają i odbierają cień słońca (pass mapy cienia Core3D); płaszczyzny-łapacze cienia pod płaszczyzną gry
  wyłączone (`Core3D.planeShadowCatcher = false` w `start.js`) — przy prawdziwej wysokości byłyby podłogą w próżni.
- Rozgrzewka: `SwiatOkretow3D.zglosRozgrzewke()` (płyty i bryły belek, pass cienia płyt, dysze i iskry z
  `WARIANT_INSTANCJI`) przed `Core3D.warmup.flush`; mapa otoczenia przed materiałami (tekstura w kluczu). Licznik
  pipeline'ów synchronicznych po odsłonięciu w `start.js` (`stats().pipelineSync`) — ma być 0.
- Losowość obrazu: `prng` (mulberry32, `src/okrety-szkielet/stale.js` — razem z `DT`; obraz bierze je stąd, nie ze `scena.js`, żeby nie wciągać silnika belek), nie `Math.random`; rozrzut strzału — `prng` strony.

## Znane braki (do decyzji / następnych kroków)

- Kolizji z planetami, Słońcem i płytą ringu nie ma (okręt wlatuje w kulę — linia HUD, lądowanie w budowie).
- Obraz okrętów to kopia obrazu dema — poprawki wyglądu w demie nie przechodzą same.

## Znane długi (zapisane przy przeglądzie kroku 1, 2026-12-13 — do zrobienia w podanych krokach)

- MATERIAŁ NA OKRĘT: materiał płyt i belek budowany osobno na każdy okręt (`partia.js` — `_materialWspolny` w konstruktorze
  `PartiePlyt`, tablica PBR `uniformArray` i bufor póz jako węzły okrętu; `obrazOkretow.js` — `materialBelek` w
  `ObrazOkretu`) — łamie zasadę żelazną 4 (graf raz na rodzaj). Przy trzech kukłach ~4 NodeBuildery pod kurtyną; do zrobienia
  w kroku 3, gdy okręty zaczną dochodzić w biegu (graf raz, wartości okrętu w slocie bufora / `material.uniforms`).
- FLOAT32 DALEKO OD POCZĄTKU: bufory iskier (`iskry.js`) i strug dysz (`dysze3D.js`) trzymają współrzędne FIZYKI we
  float32 bez przesuwania początku — przy okręcie daleko od początku fizyki drgają (krok float32 przy 1e5 j. ~0,008 j.,
  przy 1e6 ~0,06). Do kroku 2 (lot daleko od Ziemi): początek fizyki albo pul przesuwany za graczem.
- ZNAKI POZA `uklad.js`: `start.js` (prędkość gry `−vy`, kąt `−yaw`, kierunek do Słońca `−(SUN.y − cam.y)` przy
  `stan.ship` i świetle belek) i `kamera.js` (`vy = −we.v[1]`, wolna kamera `f.y = −ty`) liczą przejście fizyka ↔ gra same —
  przenieść do `uklad.js`.
- PODZIAŁ KATALOGÓW: `fizykaZdalna.js` (klient kanału po stronie STRONY) leży w katalogu rdzenia, a czyste pomocniki obrazu
  (`obraz/`: naprawa trójkątów, widoczność belek, rozstaw dysz, iskry z fizyki) też — przenieść do strony / obrazu, gdy
  demo przestanie je brać stąd.
- ALOKACJE NA KLATKĘ: `start.js` (obiekt stanu do `hud.aktualizuj` co klatkę), `fizykaZdalna.js` (`{ ...wejscie }` przy
  każdym zamówieniu kroku), `obrazOkretow.js` (`ob.partie.materialy` w pętli obrotu mapy otoczenia — iteracja tablic),
  `Math.hypot` w `dysze3D.js` (kierunek dyszy) — zasada żelazna 7.
- `SimClock` NIE ROŚNIE: `swiat.js` woła `SimClock.beginRender(1, 1/60, …)` bez kroków `SimClock` po stronie gry —
  moduły czytające zegar symulacji (`SimClock.sim`) stoją; dziś nikt w grze go nie potrzebuje (warp, pociski — krok 2–3).
- PRZEBICIA SZKIELETU RZADKIEGO (2026-12-13, `node scripts/okrety-przebicia.mjs` — belki rysowane względem mapy wysokości
  płyt): Atlas 18 belek nad poszyciem (do 33 j., dziób x ≈ 963–984) i 4 pod dnem (do 30 j.), Bellator 15 (≤ 6,3 j.),
  frachtowiec 1 (3,9 j.), Iron Skull 6 nad (60,7 j., x ≈ −40, y ≈ −35, z 73–104) i 58 pod dnem (do 87 j.) — sprawa danych
  z Blendera (pełny szkielet: Atlas 1155 nad / 742 pod, Iron Skull 1754 / 1001). Obraz tego nie maskuje.
- STERY DYSZ WYPRZEDZAJĄ CIĄG: stery pilota do dysz (`okrety.js` → `poKroku(F.stery)`) to stery BIEŻĄCEJ klatki, a krok,
  do którego je dokładamy, liczył worker z wejściem sprzed ~2 kroków (wyprzedzenie kanału) — dysze zapalają się ~33 ms
  przed ciągiem. Do zdjęcia: stery kroku w pakiecie migawki (`zbierzKrok`).

## Jak sprawdzić

- Testy: `node --test tests/jedenSwiat.test.mjs` (rzut kamery 40° Core3D = kamera obrócona, zakres głębi, bez flagi jak
  dotąd, wlot, zakres kadru, start nie za kulą), `tests/graNowa.test.mjs` (układ, kamera, promień strzału, akcje i stuknięcie Alt, mapa układu, HUD),
  `tests/rdzenCzysty.test.mjs` (czysty rdzeń), `tests/statkiSzkielet.test.mjs` (fizyka, lustro, worker — moduły w
  `src/okrety-szkielet`).
- Przebicia szkieletu przez poszycie: `node scripts/okrety-przebicia.mjs` (dane, bez przeglądarki).
- Prawdziwa strona: `node scripts/webgpu/gra-zrzuty.mjs [--out .tmp/gra] [--rozm 1600x900] [--sceny start,wolna,taran,
  ostrzal,wysokosc,zoom,jedenSwiat,szkielet,pomiar,demo]` (własny Vite na wolnym porcie — nigdy 5173, Chrome bez dźwięku) → `<out>/*.png`,
  `raport.json` (katalog czyszczony z zrzutów na starcie, `scenyPrzebiegu`; pomiar: 3 s lotu + 2 s serii lekkiej broni); kod 1 przy błędzie
  strony / konsoli, pipeline'ie synchronicznym po starcie albo zepsutym demie szkieletu. Hak: `window.__gra` (`ready`,
  `error`, `stats()`, `runFrames(n)`, `taran(v, strona)`, `strzal(bron, { cel, dx, dy, kierunek })`, `strzalEkran`,
  `kamera({ tryb, zoom, az, kat, przes })`, `ustaw({ klawisze, pauza, bron, kukly })`, `reset()`).
- Headless biegnie bez taktu (setki kl/s): czekanie na stan świata — w czasie rzeczywistym (fizyka idzie z zegarem strony),
  nie liczbą klatek.
