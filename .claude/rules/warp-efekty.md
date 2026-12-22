---
paths:
  - "src/3d/warp/warpEdgeFx.js"
  - "tests/warpEdgeFx.test.mjs"
  - "src/3d/warp/warpSW.js"
  - "tests/warpSW.test.mjs"
  - "src/3d/warp/sparks.js"
  - "src/3d/warp/sparkRecipes.js"
  - "src/3d/warp/arrivals.js"
  - "tests/warpSparks.test.mjs"
  - "src/3d/warp/wakeFx.js"
  - "src/3d/warp/axialLens.js"
  - "tests/warpWakeFx.test.mjs"
  - "tests/warpAxialLens.test.mjs"
  - "dema/warp-kilwater.*"
  - "dema/warp-iso/**"
  - "scripts/webgpu/warp-kilwater-demo.mjs"
  - "src/3d/warp/kilwater/**"
  - "src/render/warpKilwaterMode.js"
  - "tests/warpKilwaterGracza.test.mjs"
  - "scripts/webgpu/warp-kilwater-gra.mjs"
  - "dema/warp-kilwater-gemini.*"
  - "dema/warp-kilwater-gemini/**"
  - "dema/warp-lejek.*"
  - "dema/warp-lejek/**"
  - "scripts/webgpu/warp-lejek-demo.mjs"
  - "scripts/webgpu/warp-lejek-arkusz.py"
  - "tests/warpLejek.test.mjs"
  - "tests/warpLadowanie.test.mjs"
  - "scripts/webgpu/warp-kamera-gra.mjs"
---

# Warp: efekty boków kadru (W1–W3) i przylot / wylot „jak w Gwiezdnych Wojnach”

> Reguła obszaru (wydzielona z reguły `warp` 2026-10-29 — limit rozmiaru). Claude Code wczytuje ją sam, gdy czytasz albo edytujesz plik pasujący do `paths`. Zasady przekrojowe i indeks reguł: `AGENTS.md`. Skok, soczewka świata i warp „Nurt” — reguła `warp`; kadr skoku i kadr lotu — `kamera`; warstwa DIST — `core3d`. Nową wiedzę o efektach skoku dopisuj tutaj: stan i zasady w czasie teraźniejszym, historię i pomiary — do `docs/` (`docs/PROPOZYCJA-efekty-warpa-2026-10-29.md`, `docs/WARP-kadr-lotu-2026-10-29.md`).

## Warp „kilwater” skoku gracza (domyślny obraz skoku gracza)

- OBRAZ Z DEMA BEZ ZMIAN (wdrożenie 2026-12-08, etap A; decyzje użytkownika, nastawy i koszty: `docs/WARP-KILWATER-wdrozenie.md`):
  tafla przestrzeni z klinem i strugi wzoru Gemini, kształt (szerokość 0,5, narastanie od rufy, zakończenie „Osiadanie”),
  efekty ładowania 1 · wgniecenie + 2 · zasysanie + 4 · korytarz kursu (do wiru; decyzja użytkownika 2026-12-08: „TAK
  1+2+4”), kop „refrakcja do wewnątrz”, wir odlotu
  stojący 3D, drobiny gracza recepturami NPC (wir zbierania, nić zwiastuna, ślad wlotu, snop hamowania). Moduł
  `src/3d/warp/kilwater/`: `kilwaterTSL.js` (TSL — wzory, stałe i barwy dema), `automat.js` (fazy wzoru), `ksztalt.js`
  (kształt, efekty ładowania, zakończenia; nastawy gry `KILWATER_LADOWANIE_GRY`), `wir3d.js`, `kilwaterGracza.js`
  (sterownik), `stan.js` (stan dla innych modułów). Wygląd jest WYBRANY — zmiana wzoru, stałej albo barwy tylko na słowo
  użytkownika; najpierw w demie `dema/warp-kilwater-gemini.html`, potem w module (te same wzory w obu).
- PRZEŁĄCZNIK: `src/render/warpKilwaterMode.js` — domyślnie nowy warp, `?warp=stary` — dawny obraz skoku gracza (soczewka
  świata, smugi gwiazd skoku i limit kamery gwiazd, boki kadru W1–W3, fala i błysk kopu, mała fala przed dziobem przy
  hamowaniu, obrót kadru w warpie i hipercruisie, opcja „Kamera w hipercruisie i warpie”) — tylko do porównań w harnessie;
  kod dawnego warpa czeka na sprzątanie (etap C). Strona czyta `location.search`, render — `RenderWorld.pageSearch`.
  Przy nowym warpie `WarpPlayerFx.kilwater` (player.js: bez fali i błysku kopu, małej fali przed dziobem, smug gwiazd),
  `WarpNurt` pomija `_commitWorldLens` (`resetWarpWorldLens`), smugi i limit kamery gwiazd w skoku gracza (`_commitStars`)
  i boki kadru (`_commitEdge`); hipercruise, przyloty i odloty NPC — bez zmian. Zostają z gry: smugi kopu i przylotu „jak
  w Gwiezdnych Wojnach”, błysk i blask dziobu przy hamowaniu, żar kadłuba, rampa, ślizg, wstrząsy, kamera skoku z rigu
  (oddalenie, kadr lotu, kadr przylotu K1) — BEZ obrotu kadru (`cameraHyperRollMode()` → 'off', opcja schowana).
  `warpLensOverlayAllowed()` = false: znaczniki HUD-u, kropki jednostek i proxy ruchu bez soczewki. Pas asteroid gaśnie
  w skoku ze stanu skoku (`stan.js: fieldVis` — ładowanie krzywą dawnego „wstawania świata”, od kopu do zatrzymania 0),
  nie z β soczewki.
- STAN SKOKU Z GRY, OBRAZ OFF ≡ WORKER: sterownik liczy się w `WarpNurt.update` (oba tryby) po `WarpPlayerFx.advance`:
  fazy automatu z trybu WarpPlayerFx (zegar efektu — ten sam co błysk hamowania i smugi): ładowanie (`charge` ×
  chargeTime) → CHARGE, kop (`kickT`) → BURST (czas od kopu) → CRUISE, wyjście (`exitT`, wiek rampy) → EXIT do `tBrake`,
  od hamowania BRAKE, przerwane ładowanie → DRIFT; prędkość strug przy wyjściu z profilu rampy i ślizgu gry ÷ prędkość przy
  wyjściu. Czas = dt WarpNurt (czas gry od strony; worker — `warpFxDt`), pauza stoi. Wszystko z migawki warpa
  (`warpWorldMirror.js`) — nowych pól nie trzeba (test parzystości w `tests/warpKilwaterGracza.test.mjs`).
- TAFLA TRZYMA SIĘ STATKU: skala k = długość kadłuba gry (`entityWarpHullLength`) / 5,035, środek okrętu wzoru 0,4625 k za
  środkiem kadłuba (poza renderu `RenderWorld.playerPose`), początek układu wzoru = środek okrętu − kurs · camLagAlong · k
  (w demie środek kadru) — statek leży w układzie wzoru jak w demie przy każdym kadrze rigu; osiadanie: przesunięcie klina
  = droga statku wzdłuż kursu od hamowania / k. Kurs = `g.angle` WarpNurt (w ładowaniu dziób, w locie kurs skoku).
- RYSUNEK: tafla (KILWATER_PLANE_LAYER) i dolne strugi (KILWATER_UNDER_LAYER) w passie Core3D `kilwater` przed passem gry
  (reguła `core3d` — tafla łamie kopię tła `Core3D.kilwaterBackdrop`: niebo, planety, ringi i dolne strugi; okręty i efekty
  passa gry leżą nad nią, nieprzesunięte); górne strugi i wir 3D na warstwie 0. Krok Core3D.fx „kilwater gracza” pisze
  uniformy, stawia siatki (z `updateMatrixWorld`) i zgłasza pass (`setKilwaterLayerActive`). Płaszczyzna tafli 4000 j.
  wzoru (gra oddala kadr w skoku i przylocie — demo 360). Gradient tafli „auto” (`U.uLod` 2: trzy próbki pola tylko tam,
  gdzie tafla ma treść — obraz dema), preset Niska — 3 (z pochodnych ekranu, schodki przy dużym kadłubie), 1 — wszędzie trzy
  próbki (A/B); `GFX_EFFECTS.warpKilwaterLod` → `setLod` (strona i worker — `gfxRenderRecord`). Tylko kamera z góry jednego
  gracza (`lensAllowed`) — podzielony ekran i kamery 3D bez tafli, strug i wiru.
- ROZGRZEWKA: wpisy `kilwater: tafla / strugi dolne / strugi górne / wir 3D` (faza `loading`); pierwsza klatka z kilwaterem
  woła `Core3D.warmup.compileNow` (kolejka w tle bez wolnego czasu — harness bez limitu klatek w trybie `off`). Uniformy
  od zer albo bez powrotu do zer (pułapka 46: LOD 1 / 2 / 3, nie 0).
- Nastawy z adresu (oba tryby, A/B): `?kwSzer=`, `?kwNarastanie=0`, `?kwLadowanie=<bity LADOWANIE>`, `?kwKoniec=`,
  `?kwWir=plaski`. Test `tests/warpKilwaterGracza.test.mjs` (przełącznik, nastawy, WGSL, fazy z gry, osiadanie, pole pasa,
  off ≡ worker); pary zrzutów demo / gra w tych samych chwilach i koszt GPU: `node scripts/webgpu/warp-kilwater-gra.mjs
  [--rozmiar 5120x1440] [--query renderWorker=1] [--tylko demo,gra] [--koszt 1] [--kurs <stopnie dema>]` (+ arkusze
  `python scripts/webgpu/warp-kilwater-arkusz.py <katalog>`).
- KILWATER JEDNOSTEK (przyloty, odloty, floty NPC — partia tafli z LOD w demie, `przyloty.js`) — etap B; NPC mają dziś
  wygląd z gry (płaski wir, fale, błyski).

## Lejek ze śladem (demo `dema/warp-lejek.html`, etap 1 — niewpięty w grę; wygląd odrzucony 2026-12-14 — zastąpiony bryłą)

- DECYZJA UŻYTKOWNIKA 2026-12-14 („Lejek ze śladem”; opis, zrzuty, koszt i pytania: `docs/WARP-KILWATER-wdrozenie.md` § 11):
  kilwater skoku gracza jako BRYŁA — przezroczysty lejek refrakcji wokół toru lotu — a jego oś to PRAWDZIWA historia toru
  (łuk wokół kuli planety zostaje wygięty), na wysokości okrętu, we wspólnej głębi jednego świata. WYGLĄD USTALONY (wzór
  Gemini tafli — „nawet bym nie tonował w dół”): nowa jest tylko geometria; zmiana wzoru, stałej albo barwy — tylko na słowo
  użytkownika, najpierw w tafli i demie `warp-kilwater-gemini`.
- MODUŁ `src/3d/warp/kilwater/`: `lejekSlad.js` (czysty: historia toru `SladToru` w Float64Array, próbkowanie po długości
  łuku, promień przekroju `promienLejka`), `lejekTSL.js` (siatka rury z bufora śladu `uTrail` — `uniformArray` ze stałą
  nazwą `lejekSlad`, materiał), `lejek.js` (sterownik `LejekKilwatera`: krok Core3D.fx `order: 1` PO kroku „kilwater
  gracza”). Fazy, kształt, narastanie i osiadanie dalej liczy sterownik tafli (automat etapu A) — lejek czyta jego
  uniformy `U`; tryb „Lejek”: siła klina przechodzi z tafli na lejek (tafla 0; bez ładowania, kopu, błysku i podniesienia
  osiadania — ukryta), ładowanie i kop zostają na tafli bez zmian (etap 1).
- WZÓR NA ŚCIANCE: pole = `evaluateSpaceSurface` tafli w (s, u) — s wzdłuż toru, u = rzut promienia przekroju na kierunek
  „w poprzek widoku” (prostopadły do osi i do kamery w przekroju; kamera w przekroju — prawa burta, kąt wokół osi). Z zewnątrz
  lejek pokazuje klin wzoru od sylwetki do sylwetki (z góry = tafla, z boku — klin z grubością), ściany tylne tylko z kamerą
  w lejku. Kolor i refrakcja — kopia 1:1 fragmentu tafli, kierunek przesunięcia zawsze w osiach ekranu (J⁻¹ · spadek).
  PRZEKRÓJ = obrys klina z góry: większy z ramienia klina + 2,2 σ zboczy i łuku dziobowego wzoru (parabola wokół kadłuba,
  gaśnie za rufą) — bez łuku czubek lejka był szpilką zamiast zaokrąglenia tafli.
- DWIE SIATKI na wspólnej geometrii (dwa warianty materiału): ściany przednie zawsze, tylne tylko z kamerą w lejku albo
  przy nim (`kameraWLejku` — odległość od osi / promień < `LEJEK.wnetrzeDo` × 1,15). `Discard` w WGSL nie kończy pracy
  fragmentu (pułapka 13): jedna siatka DoubleSide liczyła pole wzoru na niewidocznych tylnych ścianach z zewnątrz.
- RYSUNEK: pass `kilwater` (warstwa 14 — po kopii tła), Z TESTEM GŁĘBI bez zapisu (planeta bliżej kamery zasłania lejek),
  kadłub rysuje pass gry po nim (nie jest łamany); początek siatki = środek kadłuba (double w `mesh.position`), bufor śladu
  względem niego. KONIEC ŚLADU: 'wzor' (domyślny — jak tafla, koniec przyklejony do żyłek, narastanie przyjęte 12-05)
  albo 'swiat' (droga statku od kopu po torze) — przycisk w demie, decyzja użytkownika czeka; hamowanie — osiadanie tafli.
- SKALA UKŁADU (podgląd orbit × n — `gra.html?orbity=`, prędkości × n): od drogi w jednostkach świata zależy tylko koniec
  'swiat' i próg teleportu historii — przez jeden mnożnik `ustawSkaleUkladu(n)` (`dlugoscOdKopu`: droga od kopu / (k · n)).
  Wzór, przekrój, odstęp pierścieni i zasięg są w jednostkach wzoru (skala kadłuba), tempo żyłek z automatu (prędkość
  znormalizowana). Nowa zależność od drogi albo prędkości w j. świata — przez ten mnożnik albo prędkość / prędkość skoku.
- DEMO: świat i kamera nowej gry (`src/gra/swiat.js`, `kamera.js`, `Core3D.jedenSwiat`), Atlas nowej gry (obraz szkieletu
  z płytami, lustro bez kroków przesuwane sztywno po torze — `dema/warp-lejek/okret.js`), skok po torze sceny z profilem
  prędkości `warpDrive.js` (`dema/warp-lejek/skok.js`: tory — prosty, omijanie Ziemi łamaną z planera gry `planujTrase`
  przelatywaną jednym skokiem z narożnikiem zaokrąglonym łukiem 60 tys. j. (`torZTrasy`, poza promieniem omijania; krok 2
  leci dziś każdy odcinek osobnym skokiem), przelot obok Marsa), warp „Nurt” gry z kilwaterem etapu A z flagą `tylkoKilwater` jak gra w perspektywie (bez gałęzi
  liczonych z góry: smugi „jak w Gwiezdnych Wojnach”, soczewka świata, smugi gwiazd, boki kadru). Pozy kamery „od tyłu” / „z boku” = wolna kamera prowadzona
  kursem (przejście smoothstep 1,2 s), Alt — swobodna. Hak `window.__demo`.
- SPRAWDZENIE: `node --test tests/warpLejek.test.mjs` (ślad na łuku, promień = klin, WGSL w Node); zrzuty
  `node scripts/webgpu/warp-lejek-demo.mjs [--tryby start,arkusze,pary,ladowanie,szeroko,obrot,zaslanianie,przebieg,gpu]
  [--rozm 5120x1440]` (→ `.tmp/warp-lejek/`), arkusze `python scripts/webgpu/warp-lejek-arkusz.py <katalog>`.

## Bryła kilwatera — prototyp Gemini 3D (skok gracza w `gra.html`: ładowanie, lot, wyjście)

- DECYZJA UŻYTKOWNIKA 2026-12-14 (po lejku etapu 1: „nie podobają mi się te puste przestrzenie i widoczne ścięcia — może
  prawdziwy efekt 3D?”; po prototypie Gemini „Napęd Alcubierre'a 3D — wolumetryczny kilwater przestrzeni”: „dawaj do
  gry, pamiętaj, że masz do przerobienia wejście i wyjście”): lot skoku gracza rysuje WOLUMETRYCZNY kilwater z
  prototypu, 1:1. Opis, zrzuty, koszt: `docs/WARP-KILWATER-wdrozenie.md` § 12 i § 13 (wolna kamera, ładowanie). Prototyp
  (z poprawką błędu Gemini — `ShaderPass` podstawiał pusty bufor pod tło) — `.tmp/warp-lejek/gemini3d/kilwater-3d.html`
  w worktree lejka (poza gitem).
- MODUŁ `src/3d/warp/kilwater/brylaTSL.js` (TSL — przekład passa `VolumetricWake3DShader`: otoczka, gęstość i barwa,
  szum `ridgedVeins3D` — węzły siatki z tekstury 3D `daneSiatkiSzumu` zamiast haszy, jeden odczyt na oktawę — marsz
  Beera-Lamberta, refrakcja z gradientu potencjału w płaszczyźnie kamery; STAŁE, BARWY I PROGI Z PROTOTYPU — zmiana
  tylko na słowo użytkownika, najpierw w prototypie) + sterownik `lejek.js` w trybie `LEJEK_TRYB.bryla`. Różnice wobec
  prototypu to geometria gry: oś = historia toru (`SladToru`, jak lejek; bufor `uSlad` — `uniformArray` ze stałą nazwą
  `brylaSlad`), układ (s, u, v) z rzutu na ramkę toru (dwa przybliżenia indeksu pierścienia), jednostki prototypu =
  świat / kP (kP = długość kadłuba / 7,6; środek kadłuba w s = +0,5), marsz tylko w OBRYSIE (niżej, „RYSUNEK”), prawa i
  lewa strona śladu przenikają się przy osi (prototyp miał tam prosty szew), tło = kopia sceny pod passem gry
  (`Core3D.kilwaterBackdrop`), kadłuby rysuje pass gry PO bryle (nie są łamane ani przykrywane).
- STAN PROTOTYPU z faz automatu tafli (zegar efektu WarpNurt — pauza stoi): kop → moc pola 0,32 → 1, koniec śladu jak
  tafla (`U.uGrowEnd` — narastanie przyjęte 12-05; przycisk dema „w miejscu kopu” — droga od kopu) do 115° łuku prototypu
  (`BRYLA.ogon` ≈ 168,6 j. prot. ≈ 22 długości kadłuba); wyjście i hamowanie — moc gaśnie, ślad odrywa się od rufy
  (+16 j./s) i kurczy od końca (−12 j./s), najdłużej 4,2 s (dynamika prototypu).
- OŚ: w ładowaniu bryła stoi na osi RYSOWANEGO kadłuba (dziób w 3D z `obrazGracza().rama`), prosta przez okręt, bez
  historii toru (`SladToru.probkuj(…, prosto)`). `warp.dir` niesie do kopu kierunek POPRZEDNIEGO skoku — nie czytać go
  w ładowaniu. Od kopu oś = kurs skoku, a historia toru zaczyna się w miejscu kopu (`odTeraz`). Przekrój przechyla się
  z kadłubem (`uGora`), od kopu stoi.
- ŁADOWANIE „NACIĄG” (user 2026-12-22 o wirze i wiązce w przód: „potrafi pokazywac w inna strone niz dzioub statku i
  jest slabym efektem - cos sie rkeci bez sensu do przodu wydluza. napraw bledy i ośwież efekt”): przestrzeń ściąga się
  na kadłub, nic nie krąży wokół osi i nic nie wybiega przed okręt. Przebieg w czasie — `naciag.js` (czysty, postęp z
  `G.chargeTension`). Obraz: KOMETY (`nitkiTSL.js` — wstęgi obrócone do kamery na liniach napływu do odcinka rufa–dziób,
  od rufy krótsze i słabsze, więc kształt pokazuje kierunek skoku), w bryle obłok przy dziobie, światło na burtach i
  wgniecenie tła (`poleNaciagu`), pod koniec czapa lotu skraplana od dziobu (`uCzapaR`) i początek śladu. Koniec
  ładowania = stan kopu (`KOP`), więc skok rusza bez podmiany efektu; po kopie kadłub wchłania komety. Ponowione zaraz
  po przerwaniu: stary ślad najpierw gaśnie, potem rusza nowy. Długość ładowania (0,8 s) jest pod dźwięki. PRZEŁĄCZNIK W
  GRZE „Ładowanie warpa” (panel F2, `PRZELACZNIK_LADOWANIA` w `obrazSkoku.js`, na żywo): nowe (domyślnie) / dawne (wir +
  wiązka) — CZEKA NA OCENĘ użytkownika, potem przegrany wariant znika z kodu.
- WYJŚCIE W 3D (user 2026-12-14 po bryle: „jest git — popraw wyjście z warp, żeby nie było płaskiej linii 2D, tylko 3D od
  środka statku, i wir też 3D poziomy”): WIĄZKA od środka kadłuba wzdłuż kursu (rdzeń + halo, żyłki płyną do przodu;
  `BRYLA.wiazka`) sięga miejsca zatrzymania (zwiastun przylotu `kg.arr`: siła `herald`, długość do punktu zatrzymania,
  najwyżej 60 j. prot.) i kurczy się z dolotem. Ładowanie „dawne” używa jej w przód do punktu skoku (4,5 L) razem z WIREM
  (`BRYLA.wir`: lejek o osi poziomej, pięć spiralnych ramion). W trybie bryły tafla jest ukryta
  CAŁA (zasysanie, wgniecenie i korytarz kursu były płaskie), a płaskie drobiny gracza — wir zbierania, nić zwiastuna,
  ślad wlotu, snop hamowania i poświaty punktów skoku i zatrzymania — wyłączone flagą `KilwaterGracza.bezDrobinGracza`
  (stan osi przylotu liczy się dalej); strugi zostają. Wygląd wejścia i wyjścia zaprojektowany tu (nie Gemini) według
  słów użytkownika — zmiana na jego słowo.
- OGON — SZEROKOŚĆ (user 2026-12-14 po bryle w grze: „węższy tył — wali za szeroko”): stożek prototypu rósł liniowo z
  odległością za rufą (przy ogonie 115° łuku wachlarz ~9 długości kadłuba). Szerokość stożka, rdzeń poślizgu i
  rozchylenie żyłek liczą się z g(sB) = sB / (1 + k · sB) (`BRYLA_OGON`, `rozchylOgona`, uniform `uOgonZbieg`; lustro
  CPU w `promienOtoczki` — obrys siatki): przy rufie jak prototyp, dalej szerokość dąży do 1 / k j. prototypu.
  PRZEŁĄCZNIK W GRZE „Ogon bryły skoku” (panel F2, `PRZELACZNIK_OGONA_BRYLY` w `obrazSkoku.js`, na żywo — uniform):
  wąski / średni (domyślnie) / szeroki (prototyp, k = 0 — bez zmian wobec prototypu); demo — przyciski „Ogon bryły”;
  narzędzia — `__gra.przelaczniki.ustaw('brylaOgon', v)`, demo `__demo.ustaw({ ogon })`, zrzuty `warp-lejek-demo.mjs
  --tryby ogon`.
- RYSUNEK: pass `kilwater` (warstwa 14), `renderOrder` −2e6 (komety −1,9e6, światło dodawane), kolor zastępuje piksel
  (tło z kopii + światło), `Discard` tam, gdzie nic. JEDNA SIATKA: ściany TYLNE WYPUKŁEGO obrysu (`promienObrysu` →
  `obrysWypukly`, denko na końcu śladu) — jedna warstwa na promień, także z kamerą w środku; promień idzie od OKA do
  ściany.
  - WIDOCZNOŚĆ Z KAŻDEJ KAMERY (user 2026-12-22: „na wolnej kamerze buguje sie widocznosc efektu warp - jest albo
    scieta, albo ucieta, czasami wgl niewidoczna”): bliska płaszczyzna kamery gry leży w 10% odległości od okrętu, czyli
    w obrysie, więc wierzchołki obrysu mają WŁASNĄ (`BRYLA.bliskaSciany`: z = w − zapas). Nie wracać do ścian przednich
    ani do rzutu kamery w z — obcięte ściany zabierają efekt z kadru.
  - ZASŁANIANIE: głębia fragmentu z shadera (`depth`) = pierwsza widoczna gęstość na promieniu, test głębi bez zapisu:
    rzecz przed bryłą (moduł doku ringu) zasłania ją, rzecz za jej początkiem jej nie ucina; kule ciał najbliższych
    okrętowi (`uKule`, wypełnia `_kuleBryly` w `obrazSkoku.js`) kończą marsz na swojej powierzchni.
  - KROK (`krokMarszu`): pustka jednym skokiem NA BRZEG treści (próbka tuż przed brzegiem z długim krokiem pustki
    rozbijała załamane smugi tła na kropki), w treści krok z tego, jak szybko promień przecina powłokę czapy, przekrój
    śladu i żyłki (`BRYLA.krokCzapy / krokOgona / krokZylek`, najwyżej `BRYLA.kroki`). Prosta oś (każdy skok gry,
    `uProsty`) — układ (s, u, v) z jednej ramki na promień. Cienka rzecz w objętości (nitki) → wstęga, nie drobniejszy
    marsz. Strojenie kroku ocenia się różnicą wobec bardzo gęstego marszu i kosztem GPU z bliska za rufą (najdroższe
    ujęcie).
  Rozgrzewka: wpis `kilwater: lejek` (siatki lejka, bryła, komety), `compileNow` przy pierwszym skoku.
- GRA: `src/gra/naped/obrazSkoku.js` tworzy sterownik po `WarpNurt.init` (przed `flush`) i co klatkę po kadrze skoku
  podaje środek kadłuba w SCENIE (`fizykaNaScene` — początek fizyki + fizyka; pozycja fizyki daje bryłę miliony
  jednostek od statku), oś (w locie, rampie i ślizgu kurs skoku, poza nimi dziób), górę okrętu, kule ciał i oko kamery.
  Wybór obrazu lotu — PRZEŁĄCZNIK W GRZE „Obraz skoku (warp)” (panel F2, `PRZELACZNIK_OBRAZU_SKOKU` w `obrazSkoku.js`,
  na żywo — trzy obrazy są w rozgrzewce): bryła 3D (domyślnie) / tafla / lejek; narzędzia —
  `__gra.przelaczniki.ustaw('obrazSkoku', v)`; stan — `__gra.naped.obraz().bryla`.
- SŁOŃCE: sonda blasku porównuje kolor tarczy — jasna bryła przed tarczą liczy się jako widoczna tarcza (skok ku Słońcu,
  kamera za statkiem: widoczność 0,98 z bryłą, 0,93 z taflą, siła blasku ta sama); kamera W bryle (od tyłu, blisko) widzi
  kadr zalany mleczną bielą — wygląd prototypu zza rufy.
- SPRAWDZENIE: `node --test tests/warpLejek.test.mjs tests/warpLadowanie.test.mjs` (obrys, WGSL w Node, oś, ciągłość z
  kopem, ponowione ładowanie); gra z wolnej kamery — `node scripts/webgpu/warp-kamera-gra.mjs [--sceny
  kierunek,ladowanie,lot,wyjscie] [--przelaczniki ladowanieSkoku=wir] [--rozm 5120x1440] [--koszt 1]` (arkusze ujęć,
  udział kadru zajęty przez efekt, z `--koszt` także ms GPU efektu w każdym ujęciu; kod 1 przy osi odchylonej od dziobu
  > 2°, ujęciu bez efektu, pipeline'ie w klatce, błędzie konsoli); demo — przycisk „Bryła 3D (Gemini)” (domyślny),
  zrzuty `node scripts/webgpu/warp-lejek-demo.mjs --obraz bryla [--tryby …]`, arkusze `… warp-lejek-arkusz.py <kat>
  --obraz bryla`; gra — `node scripts/webgpu/gra-zrzuty.mjs --sceny lot` (skok na Marsa: zablokowana, z boku, wyjście).

## Boki kadru w skoku gracza

- PRZEPŁYW RÓWNOLEGŁY DO KURSU (2026-10-29; `src/3d/warp/warpEdgeFx.js`, sterownik `warpNurt.js: _commitEdge`; user o pierwszej
  wersji: „statek leci do góry, a wszystkie efekty są stworzone tak, jakby leciał w głąb ekranu”): efekty płyną przeciw kursowi
  w osiach ekranu (z obrotem kadru), bez punktu zbiegu i bez zależności od mapy O1 (`hf` zmienia `?warpSoczewka=` — reguła
  `warp`). Nie wracaj do współrzędnych biegunowych wokół punktu zbiegu ani smug zbiegających do niego.
- W1 HAZE — warstwa DIST (RG w px, B = A = 0): pasma wydłużone wzdłuż kursu, drżenie głównie w poprzek. GŁADKO — gradient
  przesunięcia w poprzek ≪ 1: duże komórki i poziom mip +3 (drobne dawały „deszcz na szybie”: gwiazdy rozmazane w poziome
  kreski z tęczą, obraz zawinięty w fałdy), przy samej krawędzi kadru przesunięcie gaśnie (próbka spoza kadru — pasek „kodu
  kreskowego”). Lustro CPU fragmentu w teście pilnuje braku fałd. SIŁA 28 px przy krawędzi (user 2026-10-29: „haze wciąż zbyt
  subtelny” — 8 px było niewidoczne; po grze 2026-10-30: „haze OK”): komórki rosną razem z amplitudą (0,4 / 0,16 H), druga
  oktawa 0,3, kop × 1,1 — przy 30 px i komórkach 0,42 / 0,17 H wracają fałdy. Mocniej = większe komórki, nie drobniejsze.
- W2 DROBINY — smugi równoległe do kursu w trzech warstwach paralaksy (daleka krótka i wolna, bliska długa i szybka), gęściej
  przy bokach, pass tła przy dalekiej płaszczyźnie (pod planetami). W3 ZORZA — blada MGŁA boków (pasma przy krawędziach, pass
  tła), domyślnie włączona: sama refrakcja na czarnym tle prawie nie widać — mgła daje jej materię, W1 ją faluje.
- SIŁA Z ADRESU `?warpHaze=<0…4>` (`WarpEdgeFxTune.gain`): mnożnik amplitudy W1 (komórki i poziom mip skalowane z nim —
  gradient bez zmian, bez fałd) i jasności mgły.
- WSPÓLNE: `warpEdgeLayout` (kurs, oś przez statek, czysta kolumna z szerokości kadłuba na ekranie przy zoomie TEJ klatki —
  kamera odsuwa się po kopie, reguła `kamera`, KADR LOTU), maska `warpEdgeSideMask` (kolumna, front wyjścia smug gwiazd), FAZY
  całkowane na CPU (`warpEdgePhaseStep`, limit aliasingu — nie czas × prędkość w shaderze), obwiednia `warpEdgeEnvelope`
  (hipercruise, podzielony ekran i kamery bez soczewki — 0). Pozycje liczy shader z uniformów ekranu — siatki nie zmieniają
  `position` w kroku efektów (macierze sceny Core3D synchronizuje PRZED krokami `Core3D.fx`).
- KADR W POPRZEK KURSU: kolumna (`clear`) i zasięg drobin w poprzek (`reach` = lExt + |lAxis| → `U.dustReach`) liczą się
  z rzutu kadru na poprzeczną kursu (2 · lExt), nie z szerokości ekranu — w trybie kamery „Północ” (bez obrotu kadru) przy
  kursie wschód–zachód w poprzek leży wysokość ekranu (na 32:9 z szerokości widać było ~2% smug, a haze tylko w pasach
  ~300 px). R (pół większego boku) służy TYLKO zawijaniu drobin wzdłuż kursu (nie zależy od kąta kursu). Gęstość smug
  w kadrze zależy od proporcji i kierunku kursu (32:9 przy kursie w górę — ~¼ smug w kadrze) — strojenie, nie wyrównana.
- FAZY W PX BUFORA: zmiana skali renderu w locie (rozdzielczość dynamiczna `Core3D.setRenderScale`, DPR, okno) przeskalowuje
  fazy przed krokiem — haze i zorza z wysokością kadru (kafelki ∝ H), drobiny z rozpiętością zawijania 2 · (R + 0,4 H)
  (`_phH`, `_phSpan`, zerowane w `off()`); inaczej wzór skacze w jednej klatce (5120 × 1440, skala 1 → 0,85: ~0,6–0,7
  okresu). Nowa faza efektu w px — to samo.
- Warstwę DIST zgłasza krok `Core3D.fx` „warp: boki kadru” (nie `WarpNurt.update` — flagę kasuje klatka efektów).
  Przełącznik `?warpFx=0|haze|czastki|zorza|wszystko` (domyślnie W1 + W2 + W3), strojenie `WarpNurt.edge.tune` (tryb
  `?renderWorker=0`). Decyzje D1–D7 (zestaw, siła haze, smugi pod / nad planetami, gęstość, kolumna, W4–W9, presety grafiki)
  — w propozycji. Test `tests/warpEdgeFx.test.mjs`; zrzuty `node scripts/webgpu/warp-ped-gra.mjs [--query warpFx=0]`, koszt
  `--koszt 1` (ABAB z `warpFx=0`).

## Przylot i wylot „jak w Gwiezdnych Wojnach” (domyślnie)

- WYGLĄD DOMYŚLNY (2026-10-30; user: „a przylot i wylot jak z gwiezdnych wojen? dasz radę?”, po obejrzeniu prototypu: „ustaw
  domyślne”; `src/3d/warp/warpSW.js`, `WARP_SW_DEFAULT`) — zastępuje decyzję z 2026-10-03 („BEZ portalu i BEZ smugi, normalnie
  widoczny statek”); dawny wygląd z adresu `?warpSW=0` (A/B). PRZYLOT NPC — w wlocie kadłub ze światła i smuga za rufą (~7 L, ≤ droga od pojawienia się), przy hamowaniu ogon zatrzaskuje
  się w kadłub (≤ 0,2 s), światło gaśnie 0,25 s po hamowaniu; ODLOT NPC — od nurkowania kadłub ze światła i ślad rosnący
  z prędkością, w punkcie skoku smuga wystrzeliwuje do przodu (8 L, gaśnie w 0,35 s), błysk 1 L, kadłub wchodzi w nią,
  znikając od dziobu jak domyślnie (odsłanianie linią punktu skoku, szew, żar — nie chowaj całego kadłuba od punktu
  skoku: wieże, lampy i plazma dysz zostają do zniknięcia encji w tGone, ~0,06 s);
  GRACZ — smuga przy kopie (6 L, 0,35 s), szczyt smug gwiazd × 2,2 / 1,4, przy hamowaniu przylotu smuga zatrzaskuje się
  w tej samej chwili co błysk (PRZYLOT = JEDNO ZDARZENIE, reguła `warp`); tylko warp i kamera z góry jednego gracza.
- BEZ NOWYCH PIPELINE'ÓW I PÓL MIGAWKI: smugi = kształt `GLOW_STREAK` duszków „Nurtu” (`frame.addStreak`, pula 64, odcinanie
  do kadru przy zgłoszeniu — pudło ustawia sterownik po `frame.reset()`), kadłub ze światła = szew `hullWarp` szerszy niż
  kadłub w trybie −1 z linią przed dziobem (`warpSWHullLight`, bez zmiany WGSL), osie z rejestru gry (blok migawki `warp`).
  WIDOCZNOŚĆ ENCJI (`WarpNurt._swVis` → `v.dress.swVis`, liczona dla KAŻDEGO wyglądu przy żywej encji, w odlocie po
  zniknięciu — ostatnia): mgła wojny i soczewka skoku (`isEntityHiddenForRender`, ten sam predykat co skóra kadłuba),
  maskowanie (`__cloakLook.vis`). Ukryta encja — bez smug, światła, przegródek ośrodka, błysków, blasku i fal także
  w domyślnym wyglądzie (zasada mgły wojny); częściowa — błyski i fale × widoczność; zwiastun planu przed `attach` jak był.
  Smugi odcinane do kadru tylko w kamerze z góry jednego gracza (`o.lensAllowed`) — duszki warstwy 0 rysuje każdy widok.
  Rozgrywka bez zmian; nowych faz nie wiąż z `__warpNurtMode`.
- Strojenie `WARP_SW`, test `tests/warpSW.test.mjs`; zrzuty `node scripts/webgpu/zrzuty.mjs --backend webgpu --sceny
  warp-zwiastun,warp-przylot,warp-odlot-ladowanie,warp-odlot [--query warpSW=0]`, gracz — `warp-ped-gra.mjs` (faza
  `02a-kop-szczyt`), floty — `wojna-gra.mjs`.

## Drobiny przylotu i odlotu NPC (domyślnie)

- WŁASNE DROBINY OKRĘTU, NIEWRAŻLIWE (2026-11-08; user: „niepotrzebnie można »dotykać« i wpływać na cząstki z warp”,
  „wolałbym dać więcej cząsteczek, ale niewrażliwych”, „w misji pirackiej z 5 statków widzę efekt na jednym”;
  `src/3d/warp/sparkRecipes.js` — receptury, `sparks.js` — `WarpSparks`): przyloty i odloty NPC NIE wzbudzają ośrodka
  „Nurtu” (wspólny milion drobin, które popychały wszystkie bańki, nici zwiastunów i przebudowa pudła przy zoomie — przy
  fali 13 piratów blady „deszcz” na pół kadru, przy oddaleniu niewidoczny). Każdy okręt ma swoje drobiny, a tor każdej
  liczy shader ze wzoru (hasz indeksu + rekord emisji + wiek osi rejestru ruchu warpa): bez compute i bez stanu, więc nic
  ich nie popycha. Przylot: nić zwiastuna (spływ wzdłuż kursu do miejsca zatrzymania, zbiega do osi; spirala tylko
  w kole zbierania; siła = zwiastun osi), ślad wlotu (narodziny za rufą w chwili przejścia, rozchodzą się na boki), snop
  hamowania (stożek przed dziobem + koło); odlot: punkt zbierania (spirala × build), ślad rozpędu (droga ∝ t³ → narodziny
  w accel · (s / D)^⅓), wystrzał w punkcie skoku. Ośrodek przy przylotach NPC śpi. Dawny wygląd (przegródki ośrodka) —
  `?warpDrobiny=0` (A/B). DELIKATNIE (user po pierwszej wersji: „trochę mniej cząsteczek, delikatniejsze — obecne są
  przegięte”): mniej drobin (K niżej) i ciemniejsze emisje — nie podkręcaj gęstości ani jasności bez prośby.
- STYL FRAKCJI (`WARP_SPARK_STYLES`, `warpSparkStyle(oś)`; user: „różne efekty dla różnych frakcji, piraci = czerwone, nie
  mega inne, ale żeby było widać — prócz koloru — że to inna frakcja”): ten sam układ emisji, inny charakter. `clean`
  (Terra Nova i reszta): turkus, pomarańczowy warkocz, prosta nić, równy wir, wąski snop. `pirate` (flaga `pirate` osi —
  gra i migawka workera ją niosą, `warpBlock.js`): czerwień, nić jak trzeszczący łuk (fala trójkątna w poprzek nici,
  kształt przeskakuje 14 razy na sekundę — `arcOffset`), migotanie drobin (`flickerK`), grubsze iskry, szersza nić, szerszy
  i bardziej poszarpany snop i ślad. Kadłub ze światła i smuga wyglądu „jak w Gwiezdnych Wojnach” NPC też w barwie frakcji
  (pole stylu `light` → parametr `rgb` w `warpSWHullLight` / `addWarpSWStreak`; gracz — biel-błękit bez zmian). Jasne
  barwy piratów z małą zielenią — po ACES jaśniejsza czerwień przechodziła w łososiowy róż. Nowa frakcja z własnym
  wyglądem — wpis w tabeli stylów + wybór w `warpSparkStyle` (pole osi, które dociera do workera), nie nowe receptury.
- JEDNA SIATKA w passie gry (warstwa 0), POD KADŁUBAMI: z = `SPARK_Z` (−4) z testem głębi, bez zapisu głębi — okręt, który
  z pędem wyjścia wjeżdża w swój snop, przykrywa drobiny (jak dawny ośrodek w passie warstwy 8). Rekordy (≤ 128 — pula
  `frame.sparks`, 10 vec4 w bloku `warpSparkSlots`) pakowane co klatkę od zera, instancje = rekordy × K; K z presetu grafiki
  (`warpParticles` / 400 w krokach 64: 1024 / 1728 / 2496 — niski / średni / wysoki i ultra), jasność drobiny × √(2048 / K).
  Smuga drobiny z dwóch położeń wzoru (wiek i wiek − 0,03 s), pół-szerokość ≥ 1,1 px — widać ją przy oddalonej kamerze
  (dawny ośrodek miał drobiny w świecie i przy zoomie 0,08 znikał). Rekord poza kadrem (zasięg `reach` od pudła osi świata
  obróconego kadru) nie zajmuje miejsca. Rozgrzewka: wpis `warp: drobiny przylotu` (warstwa 0, `WARIANT_INSTANCJI`).
- ZASADY: mgła wojny i maskowanie — jasność rekordu × widoczność encji, ukryta — bez rekordu (test „nic w klatce”
  w `warpSW.test.mjs` liczy też `frame.sparks`); życie drobin odlotu ≤ zapas osi po zniknięciu (close + tail = 0,65 s —
  rekord rejestru znika w tEnd, drobiny z nim); nowa emisja — receptura w `sparkRecipes.js` (pola rekordu, `reach`) i lustro
  CPU `sparkPositionCpu` zgodne z shaderem (wierzchołki bez rozgałęzień — oba tryby liczone, wybór maską; pułapka 39);
  drobina nie czyta stanu innych obiektów — „niewrażliwość” to zasada, nie strojenie. Test `tests/warpSparks.test.mjs`;
  zrzuty — sceny warpa jak wyżej (`--query warpDrobiny=0` — przed); fala piratów w grze: `?story=counter` (13 okrętów).

## Warp „Kilwater” (demo, niewpięte)

- CEL (2026-12-04): nowy efekt skoku gracza pod RZUT IZOMETRYCZNY — kamera ortho pochylona 40°, kadr BEZ obrotu (statek
  leci w dowolną stronę ekranu, `cam.roll` = 0). Motyw 1 z 2 do porównania (motyw 2 — „Tunel”, `dema/warp-tunel.*`); po
  wyborze użytkownika osobna sesja wdroży zwycięzcę. Stary warp gracza (soczewka O1 `worldLens.js`, „Nurt”, W1–W3 wyżej,
  obrót kadru z `cameraRig.js`) powstał pod widok z góry z kursem w górę — NIE jest wzorem wyglądu, kodu ani zasad. Wiążą
  oceny użytkownika: wszystko płynie wzdłuż kursu (bez zbiegania do punktu), tory ciał proste, kadłub czysty, refrakcja
  z lekką mgłą (bez rysowanego obrysu), drobiny niewrażliwe, przylot = jedno zdarzenie, nowy moduł prosty.
- SCENA `dema/warp-iso/scena.js` (napisana od zera, wspólna dla obu motywów — pliki sceny prowadzi sesja kilwateru):
  z gry tylko Core3D z kamerą pochyloną, planety, księżyce, słońce i niebo (`planet3d.assets.js`), model Atlasa z Blendera
  jako SAM OBRAZ (rekord partii modeli gry `ProxyModelFrame` + `drawStandalone`; bez kadłuba na belkach i `hexShips3D`, więc
  bez strug dysz MAIN), fizyka skoku z `warpDrive.js` (plan przelotu, `warpSpeedFactor` z podłogą, zwolnienie przy ciałach,
  rampa wyjścia z pędem) i napędy z `driveModes.js`. Własne: strona (DOM i styl buduje scena — HTML dema to `<base>`
  + skrypt), pętla (fizyka w podkrokach ≤ 1/120 s z czasu klatki — poza renderu = stan statku), panel, HUD, kamera (postój —
  kadr z kadłubem 30% wysokości; ładowanie — lekkie oddalenie; lot — 7,5% i wyprzedzenie 0,42 drogi do krawędzi wzdłuż
  kursu; przylot — brzeg sylwetki celu na 0,8 drogi przed dziobem; sprężyny w logarytmie zoomu), trasy (Ziemia → Jowisz
  z Marsem 75 tys. j. z boku, przelot nad Marsem, skok w próżni) i kierunek kursu na ekranie (CAŁY UKŁAD obrócony wokół
  startu trasy; start i koniec liczone od brzegu SYLWETKI — kamera pochylona: kula ma koło o promieniu kuli, droga
  wzdłuż kursu skraca się × |(dx, dy·cos)|). API: `startWarpIsoScene({ effect: { init(api), setFrame(fr) }, lens, groups,
  hudLines, shipImage(fr, out) → dx, dy, dz, yaw, bank, pitch, flyby })`; rekord `fr` (poza, kurs, faza skoku `jump`,
  prędkość, zwolnienie, kamera, ciała i `flyBodies`); zegar efektów `Core3D.fxNowMs` = zegar sceny, `Core3D.fxFrameKey`
  = numer klatki sceny (krok `Core3D.fx` raz na KAŻDĄ klatkę sceny — także w harnessie, który liczy kilka klatek w jednym
  zadaniu). Przechył / pochylenie obrazu statku — obrót siatki partii Atlasa wokół środka obrazu.
- SOCZEWKA OSIOWA `src/3d/warp/axialLens.js` (czysta): układ kursu a (wzdłuż), l (w poprzek); obraz a' = F(a) =
  sgn(a)·s·A·ln(1 + |a|/A), l' = s·l (STAŁA skala w poprzek — tory proste i równoległe do kursu, bez punktu zbiegu),
  wielkość k = F'(a) (największa w trawersie; kMul 1 — tarcza zakrywa oś kursu tylko przy prawdziwym przelocie, więc ciało
  na osi przechodzi POD statkiem). s 0,12 (Jowisz w trawersie ~36% wysokości kadru lotu), A 20 tys. j. (cel 3 mln j. przed
  dziobem ~12 tys. j. obrazu — w kadrze). Udział β mieszany GEOMETRYCZNIE: a_β = a·(F(a)/a)^β, l_β = s^β·l, k_β = k^β —
  przy mieszaniu liniowym położenia środek wracał wolniej niż promień i planeta startu odjeżdżała za kadr w ładowaniu.
  Tryb przejścia ciała raz na przejście (RUCH — prawdziwy obraz w kadrze, liczone w px EKRANU, albo cel przy wyjściu;
  WYNURZENIE / ZANURZENIE — reszta), KIESZEŃ KADŁUBA dla ciała startu (brzeg sylwetki obrazu ≥ pół kadłuba + 15% za
  środkiem statku, nie więcej niż prawdziwy odstęp — ciągłe od pierwszej klatki), kropka ≥ 2 px × β, smuga cienia ciała
  × (1 − β). β ≤ 1e-6 — `image` zwraca false (dokładnie obraz gry). Oś β (scena): ładowanie 0 → 0,9, kop → 1, wyjście
  1 → 0 do chwili zatrzymania. Ciała przestawia HAK `BODY_IMAGE` w `planet3d.assets.js` (reguła `planety`).
- KILWATER `src/3d/warp/wakeFx.js` (wszystko na płaszczyźnie gry, w układzie świata): ładowanie — 3 elipsy wydłużone
  wzdłuż kursu zbiegają się do statku po kolei; kop — błysk przy rufie i JEDNA fala (koło) od statku; lot — V za rufą
  (pół-kąt 26° → 14° z prędkością), ramiona = grzbiety refrakcji (DIST) z cienką, przerywaną poświatą (kreski płyną od
  wierzchołka, gasną z odległością), między ramionami wydłużone pasma przepływu ku rufie, łuk spiętrzenia przed dziobem;
  wyjście — wierzchołek V dogania statek (od 0,95 hl za rufą do 4 hl przed środkiem) i gaśnie w chwili zatrzymania razem
  z błyskiem przy dziobie i małą falą; strugi — smugi wzdłuż kursu na trzech wysokościach (pod płaszczyzną ciemne
  i wolniejsze, na niej, rzadkie nad statkiem bez testu głębi — przechodzą przed kadłubem). Trzy rysunki: refrakcja (DIST),
  poświata (warstwa 0, z = −4, test głębi — kadłub ją zasłania) i strugi (2 siatki instancji). ZASADY: pole analityczne
  (TSL `wakeField` = lustro CPU `wakeFieldCpu`, test bez fałd przy zoomie 0,02–0,6 i 1080 / 1440); amplituda każdego
  grzbietu ≤ gMax · min(σ, ½ krzywizny) [px] / e^½ (σ ≥ 50 px przy 1080) — mała elipsa nie składa obrazu; spiętrzenie
  przesuwa wzdłuż kursu (bez krzywizny); maska kadłuba w refrakcji i poświacie; refrakcja gaśnie przy krawędzi kadru;
  przesunięcie DIST: osie gry → sceny → ekran (pion × cos). FAZY w OKRESACH wzoru (faza += prędkość obrazu / długość wzoru
  · dt, limit 3 okresy / s), strugi w ROZPIĘTOŚCIACH zawijania z tempem skwantowanym do 1/256 (zawinięcie fazy co 256 bez
  przeskoku, zmiana zoomu rozciąga wzór wokół statku) — nie świat × faza (przy zmianie zoomu wzór „ścigał się”).
  Prędkość obrazu = |v| · ((1 − β) + β·s). Losowość `fxRandom`, siatki w `Core3D.warmup`, krok `Core3D.addFxStep`.
- PRZYCISKI: kierunek kursu (↑ → ↓ ↗), trasa, soczewka / świat prawdziwy, warstwy efektu (ładowanie, kop, kilwater,
  spiętrzenie, wyjście, strugi, refrakcja, poświata), napęd Mk I–III, kamera pochylona / z góry, kadr lotu / statek
  w środku, skocz teraz, pętla, pauza, ×0,25. Adres: `?trasa= ?kurs= ?naped= ?izo=0 ?soczewka=0 ?kadr=srodek ?clean=1
  ?test=1`. Testy: `tests/warpAxialLens.test.mjs`, `tests/warpWakeFx.test.mjs`; zrzuty faz:
  `node scripts/webgpu/warp-kilwater-demo.mjs --base http://localhost:<port> [--rozmiar 5120x1440] [--kursy …]
  [--trasy …] [--kamery izo,gora] [--js "WakeFx.layers.mist = false"]` (→ `.tmp/warp-kilwater/`).
