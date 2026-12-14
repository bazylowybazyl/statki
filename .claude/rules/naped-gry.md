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
  CapsLock w skoku TRAVEL TO kończy CAŁĄ podróż (cel zostaje wybrany, automat nie skacze dalej).
- TRAVEL TO: trasa odcinkami po prostej omijająca kule; na odcinek napęd z długości: ≥ 40 tys. j. — warp (obrót
  autopilotem bojowym do stożka ±20°, ładowanie 0,8 s z dociąganiem dzioba, skok, rampa wyjścia, ŚLIZG Z PĘDEM, hamulec),
  ≥ próg hipercruise'u (6 km + droga zatrzymania z 1000 j/s) — hipercruise z celem (rozruch ze skróconym czasem,
  wyjście przed punktem, ślizg, hamulec), krótszy — dolot autopilotem bojowym. Stery ręczne (W S A D Q E) w locie
  zwykłym przerywają podróż (cel zostaje), w skoku i hipercruise'ie nie (warp nietykalny).
- Czasy (gra headless 1600×900, ziarno 20261213): Ziemia → Mars 60 s (dwa odcinki hipercruise'u objazdu Ziemi + skok
  ~6,5 s), Ziemia → pas 39 s, pas → Jowisz 45 s (skok 3,8 mln j.), Jowisz → Ziemia 39 s; błąd dolotu 0,5–0,8 tys. j. (×1). Skala gry ×10: Ziemia → Mars 57 s (błąd 228 j.),
  Mars → pas 48 s — § „Skala układu ×10”.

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
- WEJŚCIA DLA INTERFEJSU (namierzanie ciał kursorem — krok 4, reguła `interfejs-gry`; te same ścieżki co klawisze, bez
  nowej logiki), w haku `__gra.naped`: `celeSwiata()` — cele podróży z pozycją (układ FIZYKI), promieniem kuli R (0 —
  punkt: start, pas) i odległością jak w panelu (lista TRWAŁA, odświeżana w miejscu; pas — punkt, do którego poleci
  TRAVEL TO), `wybrany()` — id wybranego celu, `wybierz(id)` — wybór jak N / B (panel od następnego odświeżenia),
  `lecDoWybranego()` — TRAVEL TO jak Enter, ale trwającej podróży NIE przerywa (→ false).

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
  par (`naped.wyj.duch`) i zeruje ich ślady (`styk.nSladow = 0` — inaczej migawka co krok niosłaby stare ślady, a iskry
  sypałyby się przez skok). Ślizg i hamulec to zwykły model lotu (regulator ścina nadmiar) ze sterami autopilota.
- WYJŚCIE ZE SKOKU sprawdzane PRZED ruchem kroku: gdy po kroku z prędkością `vNext` zostałoby mniej niż droga rampy
  + ślizgu, wyjście teraz z prędkością początku rampy dobraną bisekcją (`_v0Rampy`), żeby koniec ślizgu wypadł w punkcie.
  Przelot sięga ~400 tys. j/s (Mk II, skok 10 mln j.; Mk III ~580 tys.) — krok fizyki to ~7–10 tys. j.; sprawdzenie po
  ruchu przestrzeliwało punkt o krok (test z Mk III).
- PO ZATRZYMANIU trasa liczy się od nowa z BIEŻĄCEGO miejsca do celu (`_przeplanuj`: ślizg i hamulec zostawiają okręt
  obok punktu trasy, a prosta stamtąd do następnego punktu mogła przeciąć kulę).
- JEDNA KAMERA 3D (decyzja użytkownika 2026-12-13, plan § 4; kamera w `main` od 12-14 — `t.cam`, nagłówek
  `src/gra/moduly.js`): obraz skoku i hipercruise'u działa w kamerze PERSPEKTYWY. Za flagą `Core3D.jedenSwiat` (dema bez
  zmian): pass `kilwater` w perspektywie (`LAYERS_ALL_ACTIVE_JEDEN_SWIAT` w `core3d.js`), warstwa DIST siatek
  w perspektywie (opływ hipercruise'u — kierunki z `modelViewMatrix`; źródła analityczne zniekształceń w kamerze 3D dalej
  wyłączone — liczą rzut z góry), tafla kilwatera liczy kierunek refrakcji w osiach ekranu (`kilwaterTSL.js:
  U.uOsEkranu` — odwrotność jakobianu piksel → tafla z pochodnych ekranu; 0 = wzór dema, ustawia `kilwaterGracza.js`
  z flagi). Ścieżki kamery ortho w `core3d.js` i kilwaterze zostają (dema) — z kodu GRY zniknęły.
- KADR SKOKU (`obrazSkoku.js`, hak `poKamerze`): rig `stepCameraRigWarp` na `ctx.kam.rig` (jawny wyjątek kontraktu
  `moduly.js`; kurs w osiach pozy zablokowanej — północ w górę, jak układ gry); kadr przez `zastosujKadr(t.cam, {
  oddalenie, przesuniecie }, ctx.kule)` (`src/gra/kamera.js` — oko, cel, odległość, skala px, near / far i x / y razem):
  oddalenie = oko cofnięte wzdłuż osi widoku (cel stoi); kop: w pozie zablokowanej przez wyprzedzenie rigu w `kamera.js`
  (rig niesie `warpLagPx` w offsecie), w stanie wolnym — oko i cel cofnięte wzdłuż kursu. Bez obrotu kadru (kilwater gracza pod `roll` = 0 — reguła
  `warp-efekty`). Nastawy A/B: `__gra.naped.kadr({ kop, oddalenie })`.
- OBRAZ SKOKU (`obrazSkoku.js`): stan napędu → obiekt `warp` i `hyper` w kształcie gry (UKŁAD GRY: y w dół, kąt −yaw)
  + osobna encja gracza dla „Nurtu” (`w` = długość, `h` = szerokość kadłuba — konwencja `entityWarpHullLength`;
  NIE `stan.ship`, gdzie `h` = długość) → `WarpNurt.update` w haku `poKamerze` (po kamerze, przed `syncCamera`).
  Skok = kilwater etapu A (bez soczewki świata — warp nie rusza świata), hipercruise = jego obraz. Z „Nurtu” w grze
  tylko KILWATER i OPŁYW hipercruise'u: `lensAllowed` = true (opływ `HyperFlow` liczy się tylko przy nim), a flaga klatki
  `tylkoKilwater` (`warpNurt.js`) wyłącza gałęzie liczone z góry niezależnie od adresu — soczewkę świata, smugi gwiazd
  i ich limit kamery (niebo nieruchome), smugi `?warpSW=1` gracza, boki kadru. `?warp=stary` na `gra.html` daje dawny
  obraz gracza bez soczewki (nie sprawdzany). Przeliczenia znaków fizyka ↔ gra — `uklad.js` (`predkoscNaGre`,
  `wektorGryNaFizyke`, `katNaGre`). LOT I WYJŚCIE skoku rysuje BRYŁA kilwatera (prototyp Gemini 3D, 2026-12-14 —
  reguła `warp-efekty`, „Bryła kilwatera”): sterownik `LejekKilwatera` w trybie 'bryla', wejście co klatkę ze środkiem
  kadłuba W SCENIE (`fizykaNaScene`), wybór obrazu lotu — przełącznik w grze „Obraz skoku (warp)” (panel F2: bryła 3D /
  tafla / lejek); w bryle także ładowanie (wir 3D z osią wzdłuż kursu, wiązka od środka kadłuba) i wyjście (wiązka
  zwiastuna do miejsca zatrzymania) — tafla i płaskie drobiny gracza ukryte.
- PAS ASTEROID w jednym świecie: skała stoi tam, gdzie jest w 3D — `asteroidBelt.js` bez przesunięcia sylwetki ku
  miejscu z rozgrywki 2D (`tiltKx / tiltKy` = 0 przy `Core3D.jedenSwiat`; dema bez zmian). W wolnej kamerze pas liczy
  okno pola z `View3D` (`src/game/view3D.js` — widok kamery 3D): `obrazSkoku.js` ustawia go co klatkę z kamery 3D
  (`_widok3D`, po oddaleniu i kopie). Bez niego pas w perspektywie nie rysuje skał — przy przenosinach do kamery
  (`kamera.js` / `start.js`) przenieść, nie zgubić. Skały pasa leżą w
  OBJĘTOŚCI wokół płaszczyzny (pole 3D, 2026-12-14 — `src/game/beltVolume.js`, reguła `pas-asteroid`, „Nowa gra: pole
  3D”): okręt na z = 0 leci PRZEZ pole, bez kolizji.
- DUŻE LICZBY: przy skali układu ×N świat ma ~6,4·N mln j. od zera (×10: krok float32 8 j.) — każdy odczyt w shaderze z `positionWorld` / `cameraPosition` / `modelWorldMatrix` gubi tyle; odczyt cienia Słońca jest względem kamery (reguła `core3d`, mapa cienia; lista miejsc bezpiecznych i do obserwacji — `docs/nowa-gra/CIEN-duze-liczby-2026-12-14.md`). Fizyka f64 wokół początku przy starcie (Ziemia); lot do Jowisza = 3,1 mln j. od początku — rama i płyty
  przypięte idą macierzami w double; bufory float32 obrazu mają początek za graczem: strugi i tuleje dysz (`pocz` =
  rama gracza co klatkę), pierścień iskier (lepki początek, przeskok > 3000 j. z przesuwem żywych), płyty w locie
  (kotwica rekordów przeskakuje na ramę okrętu > 4000 j. — `KOTWICA_ZA_OKRETEM`). Nowy bufor float32 przy okręcie →
  ten sam wzór (dane względem początku przy graczu, początek w `position` siatki). Przeskok w skoku zdarza się co 1–4
  klatki, więc wysyłka tylko tego, co się zmieniło: iskry — przesuw ŻYWYCH i zakres `[0, uzyte)` (`PulaIskier.doUzytych`;
  same martwe — bez wysyłki), płyty — rekordy w locie na liście zmian (`lotO` / `lot`), nie cała karta (`lotWszystko`).
- MIGAWKA AUTOMATU: `NapedGracza.migawka()` zwraca JEDEN trwały obiekt pisany w miejscu (podobiekty pól opcjonalnych
  niewyliczalne — `postMessage` ich nie niesie); trasa podróży — tablica przeliczana tylko przy nowej trasie.

## Skala układu ×10 (decyzja użytkownika 2026-12-14: „X10”)

- STAN: gra buduje układ w skali ×10 (`SKALA_UKLADU_DOMYSLNA` = 10 w `src/gra/mapaUkladu.js` — domyślna przełącznika
  „Skala układu”). Przełącznik ×1 / ×5 / ×10 (panel F2, `PRZELACZNIK_SKALI_UKLADU`, tryb `przeladuj`; reguła `gra-3d`,
  § „Przełączniki w grze”) zostaje do czasu, aż użytkownik obejrzy przeliczenie — potem do zdjęcia. Zapisany wybór
  użytkownika (`localStorage`) wygrywa z domyślną. `?orbity=N` — NADPISANIE dla narzędzi (wygrywa z zapisem, N z [1, 20]);
  narzędzie zrzutów bez `--query` gra w ×10, ×1 sprawdza `--query orbity=1`.
- JEDNO MIEJSCE SKALI: `zbudujUklad(seed, { orbity })` — jednostka AU mapy × N: odległości planet od Słońca, promienie
  i szerokości pól pasa (pas liczy się z `auInWorldUnits`) × N; rozmiary planet, ringów i Słońca, księżyce przy
  planetach, start przy ringu Ziemi i kukły — bez zmian. `zbudujUklad` bez opcji = ×1 (czysty rachunek mapy, bit w bit
  jak przed skalą — test); wynik `uklad.skalaOrbit`. Liczby ×10: AU 422 535 j., świat 120 mln j., Słońce w (6e7, 6e7),
  Ziemia 10,6 mln j. od Słońca, Ziemia → Mars 4,25 mln j., → Jowisz 31,4 mln j.
- NAPĘD (rdzeń): skala idzie rozkazem `kule(lista, pas, { skala })` → `NapedGracza.ustawSkale(N)`: plan skoku
  `tuneSkokuSkali` (człon drogi / N, krótki odcinek i granice prędkości × N — skok N razy dłuższy trwa tyle samo), skok
  kursem × N, hipercruise RĘCZNY (O) × N (prędkość, przyspieszenie, hamowanie). Odcinki hipercruise'u TRAVEL TO są
  < `minWarp` (objazd ciała — długość z rozmiaru ciał) i lecą prędkością z tabeli (`_hcSkala(1)`); inaczej objazd Ziemi
  skracał podróż o ~10 s. Tabela `driveModes.js` zostaje źródłem prędkości. Testy napędu (`swiat()` w
  `tests/napedGry.test.mjs`) liczą w skali gry; mini-symulacja: Ziemia → Mars 57,7 s, → Jowisz 28,8 s, → Neptun 38,3 s
  (×1: 60,5 / 40,3 / 38,3 s), błąd dolotu ~1 j.
- WYJŚCIE ZE SKOKU w punkcie przy każdej prędkości: droga rampy liczona tak, jak przejdzie ją okręt krokami (`_drogaRampy` —
  rampa prowadzi prędkością z końca kroku, Euler gubi (v₀ − vWyjścia) · dt / 2: ×1 ~1 tys. j., ×10 ~10 tys. j.); prędkość
  kroku zostaje z końca — ślizg startuje dokładnie z vWyjścia. Dolot w mini-symulacji: ~1 j. od punktu w ×1, ×5, ×10.
- KAMERA: `farMax` w obiekcie kamery (`utworzKamere(W, H, { farMax })`, `start.js`: `KAMERA_GRY.farMax` × N).
- CEL „Pas asteroid”: tylko szczyty pól o gęstości > 0 (skan szczytów sięga marginesu przed wewnętrzną krawędzią pasa).
- PAS przy AU × N: gęstość skał na j² bez zmian (pola mają stały rozmiar w świecie, jest ich N² razy więcej), szczytów
  pól ×10 — 5379 (×1 — 51). ŁADOWANIE (ekran startu): szczyty liczy RAZ pole gry (~2 s przy ×10), kopie pola (obraz,
  worker renderu) dostają położenia w operacji `peaks` (`adoptFamilyPeaks` — wynik bit w bit); cień pól: okno pasa
  głównego przy starcie (`precompute(…, { odlozOknaOd: 1 })`, ~5 s przy ×10), dalsze okna (Kuiper — 46% próbek) w TLE
  z klatki (`klatkaSwiata` → `beltWorld.dokonczCien(BUDZET_CIENIA_MS = 1, x, y gracza)`, 3,5–5,4 s CPU w 3400–4900
  klatkach; dane w miejscu w sektorach dzielonych z obrazem, niegotowa kolumna — T = 1). KOLUMNY OD KĄTA GRACZA (następna
  = najbliższa niegotowa kątem bieżącego miejsca, także po skoku): kolumna pod graczem po 12 klatkach, kadr ±100 tys. j.
  po 24, ±2 mln j. po 97. Gotowa kolumna podnosi `occlusion.wersjaSwiatla`; obraz pasa (`AsteroidBelt._odswiezSwiatlo`,
  co `SWIATLO_CO_KLATEK` = 12 klatek i na końcu) odświeża słońce wczytanych skał warstw, których prostokąt dotyka gotowych
  kolumn (`RockLayer.odswiezSlonce` — `zmianySwiatla`), i mapę pola. Worker renderu (odłożony) tego nie widzi: bez
  SharedArrayBuffer sektory idą kopią — z workerem po `dokonczCien` → true wysłać `beltOcc` jeszcze raz (notatki
  `AGENT:` w `renderWorkerHost.js` i `render.worker.js`). `createBeltWorld` — singleton z kluczem skali (inna skala =
  nowy świat). Node ×10: 12 s → 7 s, przeglądarka: start świata 22,5 → 13,5 s (×1 — 8,6 s); części startu w
  `stats().czasy.swiat` (planety, ring, pas: szczyty, obraz, cień, GPU, bryły ringu). Dalsza droga (worker cienia
  pól, szczyty leniwie) — `docs/nowa-gra/SKALA-x10-2026-12-14.md`.
- Sprawdzenie: `node --test tests/napedGry.test.mjs tests/pasStartSkali.test.mjs` (mapa × N, czas Ziemia → Mars ×5 / ×10
  w ±12% ×1, skok punktowy × 10 w czasie ×1, kopia szczytów, okna cienia w tle = liczone od razu); gra:
  `node scripts/webgpu/gra-zrzuty.mjs --sceny start,zoom,wenus,lot,pas,drganie --seriaSkoku 1` (scena `wenus` — kadr
  spod Wenus na Ziemię i Marsa, tarcze w stopniach i pikselach w raporcie; `--seriaSkoku` — zrzuty przylotu co 2 s
  skoku ostatniego odcinka, kamera za okrętem wzdłuż kursu), `--sceny chmury` (odblask chmur nad Ziemią — duże liczby).

## Co nie działa (do decyzji / następnych kroków)

- Hipercruise w kamerze 3D: żar dysz, kop i oddalenie, opływ DIST (na pustym tle subtelny) — bez smug gwiazd i bez strug
  dysz MAIN w opływie (okręty szkieletu nie zgłaszają dysz `HyperFlow.nozzle`). Niebo ma stać (plan § 4 „Niebo
  nieruchome”), więc wrażenie prędkości hipercruise'u trzeba dać efektem napędu — dziś za słabe (do decyzji).
- Tafla kilwatera leży na płaszczyźnie z = 0 wokół statku: okręt na wysokości (do ±1000 j. w zwykłym locie) ma ją pod
  sobą; tafla przed planetą bliżej kamery niż tafla nie jest przez nią zasłaniana (pass bez testu głębi).
- Księżyce nie są w kulach trasy (ruchome orbity): skok może przejść przez księżyc (nie ma kolizji, wlot = linia HUD).
- Skały pasa: bez kolizji (pole 3D wokół z = 0 od 2026-12-14 — kolizje mają liczyć z `wysokoscSkalyPasa`); grubość pola
  — decyzja użytkownika (przełącznik).
- Studni grawitacji (blokady startu skoku przy planecie, strefy × 0,3 przy planetach) nie ma — warp startuje
  wszędzie, skok kursem kończy się przed kulą.
- Wiek rampy wyjścia idzie z kroku fizyki 60 Hz, między krokami dosuwa go zegar obrazu (`obrazSkoku.js`).
- TRAVEL TO z dwoma odcinkami hipercruise'u przy objeździe planety startu jest powolny (obrót 18°/s Atlasa).

## Znane długi (przegląd 2026-12-14 — do zrobienia przy podanej okazji)

- KULE I CEL „PAS” Z OBRAZU: kule tras (`kule.js` — promienie jak obraz jednego świata) i szczyty pól pasa (`modul.js`,
  `_celRdzenia` — `beltWorld.field.familyPeaks()` modelu obrazu) liczy strona i wysyła rozkazem. Przy podmianie obrazu
  albo przeniesieniu rdzenia — do rdzenia (dane układu i pasa jako tabela, nie z modułów obrazu).
- `View3D` pisze moduł napędu (`obrazSkoku.js: _widok3D`), a `WarpNurt.update` woła strona — z workerem renderu oba do
  migawki / kamery obrazu (`View3D` — razem z kamerą w `kamera.js` / `start.js`).
- STAŁE KROKU: przyrost prędkości skoku `min(1, 6 · dt)` (`automat.js`, gonienie przelotu) i `drogaPoWyjsciu` z dt = 1/60
  zależą od kroku fizyki — przy `?physHz=120` przez `stepDecay120` / symulację z `DT` sceny.
- `wpiecie.js: utworzNapedSceny` liczy model lotu, długość kadłuba i spec RAZ przy starcie workera — inny okręt gracza
  po resecie (inny kadłub) wymaga nowego automatu.
- STERY AUTOPILOTA (obrót, ślizg, hamulec, pion) idą do modelu lotu w workerze, ale nie do obrazu dysz MAIN / SIDE (strona
  zapala dysze ze sterów gracza `F.stery`) — autopilot leci „bez płomienia”; do zdjęcia razem z „STERY DYSZ WYPRZEDZAJĄ
  CIĄG” (reguła `gra-3d`): stery kroku w migawce.

## Jak sprawdzić

- `node --test tests/napedGry.test.mjs` (kule, omijanie kul — 5 ziaren × 80 par, automat skoku, wyjście z pędem,
  hipercruise z bezpiecznikiem, skok kursem przed kulą, stery ręczne, migawka, wyjście Mk III bez przestrzelenia,
  przeplanowanie po zatrzymaniu, CapsLock w podróży, ślady styku ducha w prawdziwej scenie, zakres iskier,
  `zastosujKadr`; mini-symulacja `tests/helpers/napedSym.mjs` na modelu lotu gry — odległość od kuli i od bryły
  z atmosferą i płytą ringu), `tests/rdzenCzysty.test.mjs`.
- Gra: `node scripts/webgpu/gra-zrzuty.mjs --sceny lot,pas,powrot,drganie` (podróże w kamerze 3D: poza jak izometryczna
  i z boku) — TRAVEL TO Ziemia → Mars, Ziemia → pas
  (+ widoki pasa w obu kamerach i przelot dopalaczem) → Jowisz, Jowisz → Ziemia → start (kukły na miejscu), drganie
  przy Ziemi i Jowiszu (`__gra.naped.drganie(n)`: ruch ramy, największa współrzędna dysz, odległość od początków pul);
  zrzuty `11-*` … `14-*`, w raporcie czasy podróży, etapy, `pipelineSyncPodroz` (ma być 0).
