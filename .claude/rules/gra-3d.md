---
paths:
  - "gra.html"
  - "src/gra/**"
  - "src/okrety-szkielet/**"
  - "src/3d/okretySzkielet/**"
  - "scripts/webgpu/gra-zrzuty.mjs"
  - "tests/graNowa.test.mjs"
  - "tests/rdzenCzysty.test.mjs"
---

# Nowa gra 3D: strona `gra.html`, okręty na szkielecie, kamera z prawdziwą wysokością

> Reguła obszaru. Plan prowadzący: `docs/PLAN-nowa-gra-3d.md` (decyzje użytkownika słowo w słowo, kroki § 5). Zasady
> przekrojowe i indeks reguł: `AGENTS.md`. Stan i zasady w czasie teraźniejszym; historia i pomiary — do `docs/`.

## Co jest (krok 1 planu, 2026-12-13)

- `/gra.html` — kurtyna, potem od razu gra (bez menu): Atlas na szkielecie z płytami przy Ziemi z ringiem „Halo”
  (po stronie Słońca, `ODSTEP_OD_RINGU` j. za zewnętrzną krawędzią ringu), trzy kukły w rzędzie (Bellator, frachtowiec TN,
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
  domyślne dema (`opcjeSceny`: działające kukły, wgryzanie, masy z gry, szkielet pełny, sprężystość i zderzenia odłamków).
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
  w kamerze obróconej o 40°, więc okręt wyżej zasłania niższy (zrzut `05-gracz-nad-kukla`). Zakres głębi: near passa gry
  ≥ 6000 j. nad płaszczyzną (`ORTHO_GAME_NEAR`), lot ograniczony do ±`LOT_3D.granicaZ` (1000 j.) od płaszczyzny startu —
  okręt z kadłubem ~150 j. mieści się z zapasem; nowy ruch wyżej niż ~5000 j. → sprawdzić near (`orthoGameNear`).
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

- Wolna kamera: Słońce to kula „pod podłogą” starego obrazu (`planet3d.assets.js`, środek ≥ −245 tys. j.) — w perspektywie
  widać wielką kulę obok; planety bez ringu leżą pod płaszczyzną (audyt świata § 3). Maska słońca, DIST, gorące powietrze
  i nakładka w free3d wyłączone (Core3D).
- Ring i planety rysują się w passach PRZED passem gry z czyszczeniem głębi — okręt zawsze nad nimi (bez kolizji
  i przesłaniania przez ring w kamerze pochylonej).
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
- STERY DYSZ WYPRZEDZAJĄ CIĄG: stery pilota do dysz (`okrety.js` → `poKroku(F.stery)`) to stery BIEŻĄCEJ klatki, a krok,
  do którego je dokładamy, liczył worker z wejściem sprzed ~2 kroków (wyprzedzenie kanału) — dysze zapalają się ~33 ms
  przed ciągiem. Do zdjęcia: stery kroku w pakiecie migawki (`zbierzKrok`).

## Jak sprawdzić

- Testy: `node --test tests/graNowa.test.mjs` (układ, kamera, promień strzału, akcje i stuknięcie Alt, mapa układu, HUD),
  `tests/rdzenCzysty.test.mjs` (czysty rdzeń), `tests/statkiSzkielet.test.mjs` (fizyka, lustro, worker — moduły w
  `src/okrety-szkielet`).
- Prawdziwa strona: `node scripts/webgpu/gra-zrzuty.mjs [--out .tmp/gra] [--rozm 1600x900] [--sceny start,wolna,taran,
  ostrzal,wysokosc,zoom,pomiar,demo]` (własny Vite na wolnym porcie — nigdy 5173, Chrome bez dźwięku) → `<out>/*.png`,
  `raport.json` (katalog czyszczony z zrzutów na starcie, `scenyPrzebiegu`; pomiar: 3 s lotu + 2 s serii lekkiej broni); kod 1 przy błędzie
  strony / konsoli, pipeline'ie synchronicznym po starcie albo zepsutym demie szkieletu. Hak: `window.__gra` (`ready`,
  `error`, `stats()`, `runFrames(n)`, `taran(v, strona)`, `strzal(bron, { cel, dx, dy, kierunek })`, `strzalEkran`,
  `kamera({ tryb, zoom, az, kat, przes })`, `ustaw({ klawisze, pauza, bron, kukly })`, `reset()`).
- Headless biegnie bez taktu (setki kl/s): czekanie na stan świata — w czasie rzeczywistym (fizyka idzie z zegarem strony),
  nie liczbą klatek.
