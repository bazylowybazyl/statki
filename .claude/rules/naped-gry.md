---
paths:
  - "src/okrety-szkielet/naped/**"
  - "src/gra/naped/**"
  - "tests/napedGry.test.mjs"
  - "tests/helpers/napedSym.mjs"
---

# Nowa gra 3D — napęd i lot od planety do planety (krok 2 planu)

> Reguła obszaru. Plan prowadzący: `docs/PLAN-nowa-gra-3d.md` (krok 2, § 5); strona, rdzeń i jeden świat 3D — reguła
> `gra-3d`; dawny warp starej gry (wzory, decyzje użytkownika o warpie) — reguły `warp`, `warp-efekty`, `hipercruise`
> (opis wpięcia w starą grę historyczny). Stan i zasady w czasie teraźniejszym; pomiary — do `docs/`.

## Co gracz robi (stan 2026-12-13)

- Panel CELE PODRÓŻY (prawy górny róg, DOM modułu): planety od Słońca (polskie nazwy), „Start (kukły)” przy Ziemi
  (początek fizyki — tam stoją kukły) i „Pas asteroid” (najbliższe GĘSTE pole pasa — szczyty pól `familyPeaks` modelu pasa; środek szerokości pasa
  bywa pustą przestrzenią), z odległością
  od brzegu strefy omijania. N / B — wybór, Enter — TRAVEL TO (w podróży: przerwij), O — hipercruise kursem (drugi raz /
  S — wyjście), CapsLock / 9 — warp: skok kursem w dziób (w skoku — wyjście teraz, w ładowaniu — przerwanie). Klawisze
  jak w starej grze (decyzja 2026-10-05: warp CapsLock / 9, Shift = dopalacz; hipercruise O); N / B / Enter — nowe.
- TRAVEL TO: trasa odcinkami po prostej omijająca kule; na odcinek napęd z długości: ≥ 40 tys. j. — warp (obrót
  autopilotem bojowym do stożka ±20°, ładowanie 0,8 s z dociąganiem dzioba, skok, rampa wyjścia, ŚLIZG Z PĘDEM, hamulec),
  ≥ próg hipercruise'u (6 km + droga zatrzymania z 1000 j/s) — hipercruise z celem (rozruch ze skróconym czasem,
  wyjście przed punktem, ślizg, hamulec), krótszy — dolot autopilotem bojowym. Stery ręczne (W S A D Q E) w locie
  zwykłym przerywają podróż (cel zostaje), w skoku i hipercruise'ie nie (warp nietykalny).
- Czasy (gra headless 1600×900, ziarno 20261213): Ziemia → Mars 60 s (dwa odcinki hipercruise'u objazdu Ziemi + skok
  ~6,5 s), Ziemia → pas 39 s, pas → Jowisz 45 s (skok 3,8 mln j.), Jowisz → Ziemia 39 s; błąd dolotu 0,5–0,8 tys. j.

## Pliki

- RDZEŃ (czysty — strażnik `rdzenCzysty`; liczony w WORKERZE fizyki):
  - `src/okrety-szkielet/naped/trasa.js` — omijanie kul: `planujTrase` (punkt objazdu z boku kuli × 1,18, podział
    rekurencyjny, uproszczenie), `punktPrzyCiele` (cel przy ciele = `rOmin` + 6000 j. od strony okrętu, z = 0),
    `promienDoKuli` (skok kursem, bezpiecznik hipercruise'u). Wylot ze strefy startu na zewnątrz jest wolny.
  - `src/okrety-szkielet/naped/automat.js` — `NapedGracza`: tryby z JEDNEJ tabeli `src/data/driveModes.js` (Atlas —
    warp Mk II 175 tys. j/s, hipercruise Mk I 20 tys. j/s; `playerHullDrives`), wzory skoku z `src/game/warpDrive.js`
    (`planWarpCruise` z `warpTripTuneFor`, `warpFlybySlowdown` × strefa pasa 0,8, `warpSpeedFactor`, `createWarpExitRamp`
    z `vEnd` = `WARP_EXIT_MOMENTUM.k` × limit bojowy, `sampleWarpExitRamp`), automat hipercruise'u
    `src/game/flight/hypercruise.js`, dociąganie dzioba `warpChargeTurn`. Droga po wyjściu (ślizg + hamulec) z symulacji
    TEGO SAMEGO modelu lotu (`drogaPoWyjsciu` — `lot.js`, wstrzyknięty), więc punkt przylotu = koniec ślizgu i hamowania.
  - `src/okrety-szkielet/naped/wpiecie.js` — `utworzNapedSceny(sc)` (worker, po `new ScenaSzkieletu`), `krokNapedu(sc, dt)`
    (przed lotem gracza w `ScenaSzkieletu.krok`), `zastosujKinematyke` (prędkość i obrót ciała z automatu).
- Wpięcia w pliki wspólne z krokiem 3 (bloki `AGENT (krok 2 — napęd)`): `scena.js` (krok napędu przed `krokLotu`,
  stery autopilota zamiast sterów gracza w modelu lotu, kinematyka, duch — bez styku par gracza), `fizyka.worker.js`
  (`sc.naped`, rozkaz `naped`), `migawka.js` (pole `naped` pakietu kroku → `sc.napedStan` lustra), `plyty/plyty.js`
  (kotwica płyt w locie za okrętem — dług FLOAT32).
- STRONA (`src/gra/naped/`, moduł przez haki `src/gra/moduly.js`): `kule.js` (czysty: kule i pas w układzie fizyki,
  cele, odległości), `akcje.js`, `modul.js` (panel, rozkazy, linia HUD, hak `__gra.naped`), `obrazSkoku.js` (kadr skoku
  i warp „Nurt”).

## Zasady

- ROZKAZY (strona → rdzeń): `F.zdalna.rozkaz('naped', nazwa, …)` — `kule(lista, pas)` (raz przy starcie modułu),
  `cel({ id } | { x, y, z, nazwa })`, `lec(cel?)`, `warp`, `hiper`, `przerwij(powód)`, `stan`. MIGAWKA: `fiz.napedStan`
  (`NapedGracza.migawka()`: tryb, `warp` w kształcie warpa gry — stan, ładowanie, kierunek, prędkość, rampa z wiekiem,
  ślizg — `hiper`, `podroz` z etapem i trasą, `ostatniaPodroz`, komunikat). Strona nie liczy napędu.
- KULE (`kule.js`): Słońce i planety z `kuleSwiata` (promienie jak obraz jednego świata) z `rOmin` = max(R + atmosfera,
  zewnętrzna krawędź płyty ringu „Halo”) + zapas (planety 2000 j., Słońce 20 000 j.). Nowe ciało, którego trasa ma nie
  przecinać → do listy kul. Księżyce (ruchome: orbity 220–1016 s) trasa dziś pomija — „Co nie działa”.
- KINEMATYKA i DUCH: w ładowaniu (obrót), skoku, rampie i hipercruise'ie (lot, wyjście) prędkość i obrót ciała gracza
  pisze automat (bez modelu lotu, pion 0); w skoku, rampie i hipercruise'ie gracz jest duchem — scena pomija styk jego
  par (`naped.wyj.duch`). Ślizg i hamulec to zwykły model lotu (regulator ścina nadmiar) ze sterami autopilota.
- JEDNA KAMERA 3D (decyzja użytkownika 2026-12-13, plan § 4): obraz skoku i hipercruise'u działa w kamerze PERSPEKTYWY.
  Za flagą `Core3D.jedenSwiat` (dema bez zmian): pass `kilwater` w perspektywie (`LAYERS_ALL_ACTIVE_JEDEN_SWIAT` w
  `core3d.js`), warstwa DIST siatek w perspektywie (opływ hipercruise'u — kierunki z `modelViewMatrix`; źródła
  analityczne zniekształceń w kamerze 3D dalej wyłączone — liczą rzut z góry), tafla kilwatera liczy kierunek refrakcji
  w osiach ekranu (`kilwaterTSL.js: U.uOsEkranu` — odwrotność jakobianu piksel → tafla z pochodnych ekranu; 0 = wzór
  dema, ustawia `kilwaterGracza.js` z flagi). Kadr skoku w kamerze 3D (`obrazSkoku.js`, gałąź `free3d`): oddalenie = oko
  wzdłuż osi widoku, kop = oko cofnięte wzdłuż kursu o `warpLagPx` rigu (px przy 1080 wierszach → j. przez 1 / zoom).
  Kod pod kamerę ortho 40° (oddalenie przez zoom, zakres głębi z kul, obrót kadru A/B) zostaje do scalenia rundy kamery —
  nie rozwijać. Po zmianie kamery (`t.cam` kroku 1) — kadr skoku przepiąć w tym jednym miejscu.
- OBRAZ SKOKU (`obrazSkoku.js`): stan napędu → obiekt `warp` i `hyper` w kształcie gry (UKŁAD GRY: y w dół, kąt −yaw)
  + osobna encja gracza dla „Nurtu” (`w` = długość, `h` = szerokość kadłuba — konwencja `entityWarpHullLength`;
  NIE `stan.ship`, gdzie `h` = długość) → `WarpNurt.update` w haku `poKamerze` (po kamerze, przed `syncCamera`).
  Skok = kilwater etapu A (bez soczewki świata — warp nie rusza świata), hipercruise = jego obraz. `lensAllowed` = true
  w każdej kamerze gry.
- KADR SKOKU: rig gry (`stepCameraRigWarp` — oddalenie `warpZoomOut`, impulsy kopu i wyjścia, `noteCameraRigWarp`;
  cofnięcie kamery przy kopie idzie wyprzedzeniem riga w `kamera.js`). BEZ OBROTU KADRU — kilwater skoku gracza powstał
  pod rzut izometryczny z `cam.roll` = 0 (reguła `warp-efekty`, „Warp Kilwater”); obrót kursem w górę zostaje jako A/B
  (`KADR_SKOKU.obrot = 'up'`: środek kadru liczy wtedy `obrazSkoku.js`, przejście do `kamera.js` w 0,8 s). Zakres głębi
  z kul w oddalonym kadrze (pół-przekątna). Wolna kamera — samo oddalenie (oko wzdłuż osi widoku).
- PAS ASTEROID w jednym świecie: skała stoi tam, gdzie jest w 3D — `asteroidBelt.js` bez przesunięcia sylwetki ku
  miejscu z rozgrywki 2D (`tiltKx / tiltKy` = 0 przy `Core3D.jedenSwiat`; dema bez zmian). W wolnej kamerze pas liczy
  okno pola z `View3D` (`src/game/view3D.js` — widok kamery 3D): `obrazSkoku.js` ustawia go co klatkę z wolnej kamery
  (`_widok3D`), w kamerze 40° — nieaktywny. Nowa kamera 3D (decyzja „jedna kamera”) musi go dalej zasilać, inaczej pas
  w perspektywie znika. Skały pasma gry dalej pod
  płaszczyzną (`beltPlayZ`, czubek pod z = 0): okręt na z = 0 przelatuje NAD nimi (w kamerze 40° — między), bez kolizji.
- DUŻE LICZBY: fizyka f64 wokół początku przy starcie (Ziemia); lot do Jowisza = 3,1 mln j. od początku — rama i płyty
  przypięte idą macierzami w double; bufory float32 obrazu mają początek za graczem: strugi i tuleje dysz (`pocz` =
  rama gracza co klatkę), pierścień iskier (lepki początek, przeskok > 3000 j. z przesuwem żywych), płyty w locie
  (kotwica rekordów przeskakuje na ramę okrętu > 4000 j. — `KOTWICA_ZA_OKRETEM`). Nowy bufor float32 przy okręcie →
  ten sam wzór (dane względem początku przy graczu, początek w `position` siatki).

## Co nie działa (do decyzji / następnych kroków)

- Hipercruise w kamerze 3D: żar dysz, kop i oddalenie, opływ DIST (na pustym tle subtelny), niebo płynie z drogi
  statku — ale BEZ smug jasnych gwiazd (sfera nieba kamer 3D — `sky3D.js` — liczy jasne gwiazdy na piksel, bez kwadów ze
  smugą wzdłuż kursu) i bez strug dysz MAIN w opływie (okręty szkieletu nie zgłaszają dysz `HyperFlow.nozzle`).
- Tafla kilwatera leży na płaszczyźnie z = 0 wokół statku: okręt na wysokości (do ±1000 j. w zwykłym locie) ma ją pod
  sobą; tafla przed planetą bliżej kamery niż tafla nie jest przez nią zasłaniana (pass bez testu głębi).
- Księżyce nie są w kulach trasy (ruchome orbity): skok może przejść przez księżyc (nie ma kolizji, wlot = linia HUD).
- Skały pasa: bez kolizji; pod płaszczyzną (okręt nad nimi). Rozrzut skał wokół z = 0 (lot MIĘDZY nimi w pionie) —
  decyzja użytkownika.
- Studni grawitacji (blokady startu skoku przy planecie, strefy × 0,3 przy planetach) nie ma — warp startuje
  wszędzie, skok kursem kończy się przed kulą.
- Wiek rampy wyjścia idzie z kroku fizyki 60 Hz, między krokami dosuwa go zegar obrazu (`obrazSkoku.js`).
- TRAVEL TO z dwoma odcinkami hipercruise'u przy objeździe planety startu jest powolny (obrót 18°/s Atlasa).

## Jak sprawdzić

- `node --test tests/napedGry.test.mjs` (kule, omijanie kul — 5 ziaren × 80 par, automat skoku, wyjście z pędem,
  hipercruise z bezpiecznikiem, skok kursem przed kulą, stery ręczne, migawka; mini-symulacja `tests/helpers/napedSym.mjs`
  na modelu lotu gry), `tests/rdzenCzysty.test.mjs`.
- Gra: `node scripts/webgpu/gra-zrzuty.mjs --sceny lot,pas,powrot,drganie` (podróże w kamerze 3D: poza jak izometryczna
  i z boku) — TRAVEL TO Ziemia → Mars, Ziemia → pas
  (+ widoki pasa w obu kamerach i przelot dopalaczem) → Jowisz, Jowisz → Ziemia → start (kukły na miejscu), drganie
  przy Ziemi i Jowiszu (`__gra.naped.drganie(n)`: ruch ramy, największa współrzędna dysz, odległość od początków pul);
  zrzuty `11-*` … `14-*`, w raporcie czasy podróży, etapy, `pipelineSyncPodroz` (ma być 0).
