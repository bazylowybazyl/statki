---
paths:
  - "docs/PLAN-mapa-gwiezdna.md"
  - "src/3d/zoneFx/**"
  - "dema/przejscia-strefy*"
  - "scripts/webgpu/przejscia-demo.mjs"
  - "tests/zoneFx.test.mjs"
---

# Strefa międzygwiezdna w grze: tryby strony, przejścia, zapis, bitwa, obraz w Core3D

> Reguła obszaru. Claude Code wczytuje ją sam, gdy czytasz albo edytujesz plik pasujący do `paths`. Zasady przekrojowe i indeks reguł: `AGENTS.md`. Nową wiedzę o obszarze dopisuj tutaj: stan i zasady w czasie teraźniejszym, historię i wyniki pomiarów — do `docs/PLAN-mapa-gwiezdna.md`.

## Stan

- W BUDOWIE (od 2026-11-24) na gałęzi `strefa/integracja`. Ustalenia, scenariusze przejść, format zapisu, model walki, API haków i granice plików: `docs/PLAN-mapa-gwiezdna.md` § „SPEC wdrożenia w grze” — to źródło prawdy; zmiana ustaleń = poprawka SPEC. Moduł danych sektora i demo: reguła `mapa-gwiezdna`; układy w grze: reguła `uklady-gwiezdne`.
- Każdy etap dopisuje tu swoją sekcję (stan, zasady, pułapki, jak sprawdzić), gdy jego kod wchodzi na gałąź integracyjną.
- GLOBY `paths` tej reguły dochodzą razem z plikami (strażnik `tests/agentsMd.test.mjs`: każdy glob musi trafiać w śledzony plik). Docelowe: `src/game/zone/**`, `src/ui/zone/**`, `src/3d/sector/**`, `src/3d/zoneFx/**`, `src/data/fleetHulls.js`, `dema/przejscia-strefy*`, `scripts/webgpu/podroz-gra.mjs`, `tests/zone*.test.mjs` — sesja, która tworzy pierwszy plik katalogu, dopisuje jego glob (w cudzysłowie).

## Zasady (ze SPEC — skrót dla piszących kod)

- STRONA kontra TRYB: strona (układ `?uklad=<id>` albo pustka `?strefa=1`) jest stała do przeładowania; tryb (`system` / `zone` / `battle`) zmienia się w biegu. Tryb `zone` działa na każdej stronie — świat strony jest wtedy zamrożony, Core3D rysuje scenę strefy.
- Przeładowanie tylko przy przylocie do INNEGO układu i przy bitwie zaczętej na stronie układu; zawsze w fazie `hold` przejścia.
- Przejście = automat faz `charge → out → hold → in → settle`; gra przełącza scenę, zamraża, teleportuje, zapisuje i przeładowuje tylko w `hold` przy pełnym zakryciu. Każde przejście ma efekt domyślny `fade`.
- Floty sektora liczą się na żywo w każdym trybie (`stepFleets` w pętli gry); gracz poza strefą nie jest celem.
- Zapis: opcjonalny blok `zone` zapisu gracza (wersja zapisu bez zmian); blok z innym ziarnem albo wersją sektora jest odrzucany, reszta zapisu zostaje.
- Obraz strefy idzie przez `Core3D` (jeden renderer, TSL, rozgrzewka, oba tryby renderu); styk gra ↔ obraz to `src/3d/sector/zoneView.js` i blok migawki strefy. Moduły obrazu nie czytają `window` ani DOM.
- Dane sektora tylko z ziarna (reguła `mapa-gwiezdna`); losowość obrazu przejść — `fxRandom`.

## Efekty przejść (etap 3: `src/3d/zoneFx/`, demo `dema/przejscia-strefy.html`)

- STAN: moduły efektów i demo są gotowe do oceny użytkownika; w grę NIEWPIĘTE (wpięcie po ocenie — osobna tura). Demo ma własny renderer i post (jak inne dema), moduły efektów — nie.
- EFEKT = FUNKCJA STANU PRZEJŚCIA: `zoneFxLook(transition, out)` (`zoneFxLook.js`, moduł czysty — bez three) wypełnia rekord wyglądu ze stanu PŁASKIEGO `{ kind, phase, u, t, seed, cover, dirX, dirY, tintR, tintG, tintB, reload, p6, p7 }` (rodzaj i faza jako napis albo indeks `ZONE_FX_KINDS` / `ZONE_FX_PHASES`; `p6` = indeks układu-kotwicy w sektorze, `p7` = indeks floty-kotwicy — bandy; napisów w stanie nie ma, tekst rysuje strona): czoło błysku, smugi, blask gwiazdy, fala i zerwanie (refrakcja), alarm, `zoomMul` i `focus` kamery strefy, krycie HUD-ów (`hudFrom`, `hudTo`) i mapy układu (`cic`, `cicScale`). Ten sam stan = ten sam obraz na stronie i w workerze; czasu ściany, `Math.random` ani stanu między klatkami nie ma (faza smug = `t` × prędkość). Nowy element efektu = pole rekordu + krzywa w `look<Rodzaj>`, nie licznik w module obrazu.
- CZASY FAZ I ZAKRYCIE DLA GRY: `ZONE_FX_TIMING[kind]` = `{ durations, minHold, cover }` — wpisy rejestru gry (`registerZoneFx(rejestr)`); `cover(phase, u)` to czysta funkcja (= `zoneFxCoverAt`), którą liczy automat gry i wpisuje do `transition.cover`. Obraz rysuje zgodnie z tą liczbą: przy `cover` ≥ 1 kadr jest zakryty w całości bez względu na `u`. Zmiana czasu = zmiana tutaj i wiersz w SPEC („Scenariusze przejść”).
- ZAKRYCIE: `cover` to NAJSŁABIEJ zakryty piksel kadru — 1 dopiero, gdy czoło minęło najdalszy róg (`ZONE_FX_FRONT.full`). Poszarpanie czoła (zerwanie tunelu) sięga tylko W PRZÓD, więc pełne zakrycie zostaje pełne. Ton 0 = błysk HDR (biel-błękit skoku z udziałem `params.tint`), ton 1 = ciemna kurtyna (mapa układu ↔ mapa gwiezdna — bez błysku).
- OBRAZ: `ZoneFxOverlay` (`zoneFxOverlay.js`) — JEDEN materiał pełnoekranowy (graf raz na egzemplarz, wartości w uniformach, `apply(look, widok)`), wyjście „premultiplied” z alfą = zakrycie, mieszanie (One, OneMinusSrcAlpha). Siatka leży w scenie PRZED postem (bloom łapie emitery > 1) — nie na warstwie nakładki HUD (`FX_OVERLAY_LAYER` jest bez bloomu). Smugi są RÓWNOLEGŁE do kursu w osiach ekranu (bez punktu zbiegu i współrzędnych biegunowych — jak boki kadru skoku gracza, reguła `warp-efekty`). Fala i zerwanie to sama refrakcja (`distortNode` — przesunięcie próbki w px bufora; w grze przez warstwę DIST: `createDistortMaterial()`, znak do sprawdzenia zrzutem przy wpięciu).
- BARWA BŁYSKU (pułapki, sprawdzone na klatkach): jasna czerwień z domieszką bieli po bloomie i ACES wychodzi łososiowa, a czysta czerwień na cały kadr wygląda jak plama farby, nie światło. Dlatego BRZEG czoła niesie barwę celu do kwadratu (bez bieli), a WNĘTRZE jest rozżarzone do bieli z odcieniem (`ZONE_FX_COLORS`) — pełne zakrycie to zawsze jasny kadr. Alarm przechwycenia: wąska winieta przy krawędziach, barwa² i siła pod progiem bloomu. Barwa ekranu ładowania (`zoneFxFlashRgb`) liczy to samo wnętrze + przybliżenie postu — zmiana `ZONE_FX_COLORS` = zmiana tam.
- REFRAKCJA gaśnie w pasie `ZONE_FX_EDGE_FADE` (48 px CSS) przy krawędzi kadru — próbka spoza kadru rozciąga albo odbija brzeg obrazu (prostokątne „ramki” w rogach); pas musi być szerszy niż największe przesunięcie (zerwanie 30 px).
- KAMERA STREFY bierze z rekordu `zoomMul` (mnożnik zoomu lotu 190 px/ly) i `focus` (udział celu: gwiazda układu albo środek Atlas–banda) — efekt nie rusza kamery sam. Widok podaje nakładce miejsce statku, kurs na ekranie, kotwicę (cel) i promień blasku gwiazdy [px] = ly × zoom.
- EKRAN ŁADOWANIA: `drawZoneLoading(ctx, w, h, stan)` (`zoneLoadingLook.js`) rysuje na kanwie 2D podanej przez stronę (moduł nie dotyka DOM): `arrive` — tunel, `intercept` — tunel zerwany; zaczyna i kończy barwą błysku (`reveal`, `exit`), kierunek smug = kurs z końca `out`. Rejestr wyglądów: `ZoneLoadingLook[kind]`; barwa błysku dla tła strony: `zoneFxFlashCss`.
- SCENA „układ / bitwa” w demie (`dema/przejscia-strefy-uklad.js`) jest ZASTĘPCZA — udaje skok gracza gry, żeby było widać styk; do gry nie idzie. Sterownik dema (`przejscia-strefy-sterownik.js`) ma kształt automatu gry i woła pracę tylko w `hold`.
- HARNESS dema (`scripts/webgpu/przejscia-demo.mjs`): maszyna jest ZAJĘTA tylko wtedy, gdy działa cudzy Chrome z `--remote-debugging-port`; cudzy harness, który sam czeka na ciszę, ma pierwszeństwo najwyżej 60 s (strażniki liczące każdy `node scripts/….mjs` zakleszczają się nawzajem). Mecz użytkownika (`League of Legends.exe`) albo RuneScape — przebieg nie rusza i przerywa się w trakcie; sam klient LoL — takt monitora (`HULLFALL_HARNESS_TAKT=1`), najwyżej 1920 × 1080.
- Sprawdzenie: `node --test tests/zoneFx.test.mjs` (oś czasu, WGSL w Node, strażnik szwu, sterownik); klatki kluczowe: `node scripts/webgpu/przejscia-demo.mjs --tag <tag> [--tylko p1,p2,p3,p4,p5,warianty]` → `.tmp/przejscia/<tag>/` + `raport.json` (0 błędów konsoli; rysunek tylko przez `__przejscia.draw()` — pass sceny raz na klatkę rAF).
