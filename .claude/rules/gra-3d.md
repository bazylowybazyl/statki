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
  - "tests/zasilanie*.test.mjs"
---

# Nowa gra 3D: strona `gra.html`, okręty na szkielecie, kamera z prawdziwą wysokością

> Reguła obszaru. Plan prowadzący: `docs/PLAN-nowa-gra-3d.md` (decyzje użytkownika słowo w słowo, kroki § 5). Zasady
> przekrojowe i indeks reguł: `AGENTS.md`. Stan i zasady w czasie teraźniejszym; historia i pomiary — do `docs/`.

## Co jest (krok 1 planu, 2026-12-13)

- `/gra.html` — kurtyna, potem od razu gra (bez menu): Atlas przed bramą G0001 ringu Terra Novy nad dużą Ziemią (reguła
  `duzy-uklad`). Dawny układ (F2): start przed tunelem R01, po wyłączeniu stoczni przy ringu „Halo”
  (na zachód od Ziemi, `ODSTEP_OD_RINGU` j. za zewnętrzną krawędzią ringu), trzy
  kukły (Bellator, frachtowiec TN, Iron Skull), Słońce, planety, pas asteroid, niebo. W/S ciąg, A/D kurs, Q/E boki,
  Shift dopalacz, R/F pion, ↓↑ dziób jak drążek (reguła `naped-gry`), ←→ beczka, Spacja wyrównuje. Kółko — zoom, stuknięcie Alt — kamera
  zablokowana ↔ wolna (PPM obrót, ŚPM / Shift + PPM przesuw), LPM —
  strzał promieniem z kamery w kursor (1 / 2 / 3 — lekka seria / ciężka / rakieta, jak demo), Pause albo ` — pauza, P — nakładka wydajności (reguła `interfejs-gry`), H — HUD;
  klawisze deweloperskie: F4 — taran pokazowy w pierwszą kukłę, F8 — kukły działające ↔ wraki, F9 — okręty od nowa
  (krok 3: F6 / F7 / F10; F5 zostaje przeładowaniem strony — `KODY_BEZ_DOMYSLNEJ` w `akcje.js`). HUD w DOM (prędkość, kurs,
  wysokość nad płaszczyzną, pion, kl/s, ściąga).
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
  górę), scena = początek + fizyka (bez obrotu i skali). Gra 2D (mapa układu, planety, ring, pas, `cam.x / cam.y`
  kamery): x = X, y = −Y. Wysokość z wszędzie ta sama. Nowy kod, który przelicza między tymi układami —
  przez ten moduł, nie własnym `−y`.
- `src/gra/mapaUkladu.js` — układ Sol jak stara gra (`buildSystemMap`, pas `BELT_DEFINITIONS`, `DEFAULT_PLANET_SCALE`,
  skala układu ×N — dawny układ domyślnie ×10: świat 120 mln j., Słońce w (6e7, 6e7), Ziemia 10,6 mln j. od Słońca;
  `zbudujUklad` bez opcji — ×1, 12 mln j.; reguła `naped-gry`, § „Skala układu ×10”); kąty planet z ziarna `ZIARNO_STARTU` albo `?ziarno=` (bez zapisu — świat
  powtarzalny); `miejsceStartu` — punkt przy ringu Ziemi.
- `src/gra/swiat.js` — start świata na Core3D w kolejności audytu (`docs/nowa-gra/AUDYT-swiat-obraz-2026-12-13.md` § 2.2):
  `Core3D.init` → `ready` → `initPlanets3D` (STAŁE ŚWIATŁA SCENY przed jakąkolwiek rozgrzewką) → ring (`HaloRingWorld` +
  `HaloRingGame`, `showcaseRing('earth')` do `ready`) → pas (`cienWTle`, `initGpu`); klatka świata: planety → ring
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
- Gra wczytuje cały rejestr `MODELE_SZKIELETU`. `KUKLY` określa tylko rząd startowy i reset. Custos (fregata TN,
  154 j.), Hasta (niszczyciel TN, 249 j.) oraz pancernik, M-07 i M-14 Marsa (`superbronie-gry`)
  są dostępne przez Floty G. `SwiatOkretow3D.zglosRozgrzewke` przygotowuje
  też geometrie modeli bez kukły przed pierwszym przywołaniem. Wszystkie korzystają ze wspólnych materiałów.
  Eksport eskorty w `.tmp/blender/fizyka-wspolne/` używa skali 1 i oczka 14 / 16 j. dla profilu rzadkiego.
  Przed podziałem płyt `node fizyka-wspolne/napisy.mjs fregata-tn niszczyciel-tn` (z `.tmp/blender/`) czyta
  geometrię oznaczeń z `assets/ships3d/`. Płyty mają kolor wierzchołków, płaszczyzny z alfą dają pełne prostokąty.
  Oba profile przechodzą przez `sprawdz.py` przed publikacją.
- `src/gra/kamera.js` (czysty) — JEDNA kamera gry, zawsze perspektywa Core3D `free3d` (sekcja „Kamera” niżej);
  `rzutNaEkran` (punkt sceny → piksel) i `promienEkranu` (piksel → promień strzału) — te same macierze co Core3D (test).
- `src/gra/akcje.js` (czysty) — rejestr akcji nowej gry na warstwie `src/input/` (`createInput` z własnym układem
  klawiatury); nowa akcja = wpis w `AKCJE_GRY` + obsługa w `start.js`; kolizje klawiszy pilnuje test.
- `src/gra/hud.js` — HUD w DOM (`odczytHud` czysty).
- `src/okrety-szkielet/` — czyste moduły fizyki szkieletu przeniesione z dema (`git mv` 2026-12-13): scena, fizyka, płyty,
  migawka, worker, lustro, rejestr modeli, model lotu `lot.js` (dawne `dema/miasto-lot/lot.js` — tam re-eksport dla dem
  miasta) i czyste części obrazu (`obraz/`: czytnik GLB, iskry z fizyki, naprawa trójkątów, widoczność belek + worker,
  rozstaw dysz). Demo `dema/statki-szkielet.html` czyta je stąd i działa jak przed przeniesieniem (użytkownik w nim ocenia);
  jego obraz (`dema/statki-szkielet/obraz/*`, własny renderer) zostaje w demie.
- `src/3d/okretySzkielet/` — obraz okrętów w Core3D: kopie obrazu dema (`partia.js` — płyty i części w jednej siatce na
  okręt, `belki3D.js` — bryły belek, `dysze3D.js` i `strugaDyszy.tsl.js` — dysze MAIN, pionowe i boczne, `drganiaTSL.js`), `iskry.js`
  (pula i materiał z `dema/statki-3d/obraz/iskry.js`), `otoczenie.js` (mapa otoczenia płyt), `obrazOkretow.js`
  (`SwiatOkretow3D`: grupa, obraz każdego okrętu, iskry ze zdarzeń kroku, wpisy rozgrzewki). Kopie są świadome — demo ma
  zostać bez zmian; zmiana wyglądu okrętów w grze idzie tutaj (i ewentualnie świadomie w demie).

## Wnętrzności okrętu (2026-12-14)

- Rdzeń reaktora, silniki (ciąg), śmierć z wybuchem i dymem, rozszczelnienie, urwane stanowisko: rdzeń
  `src/okrety-szkielet/wnetrznosci/` (hak w `_trafienie`, krok po walce, `ciagLotu` przed `krokLotu` gracza i pilota AI),
  strona `src/gra/wnetrznosci/` — reguła `zniszczenia-kadluba`, „Nowa gra”. Gracz może zginąć (`ok.zniszczony`): bez lotu
  i ognia, F9 od nowa.

## Myśliwce i bombowce (2026-12-15)

- Z — eskadry Atlasa (start z wyrzutni we wnękach burtowych, eskorta, atak, powrót), J — wroga eskadra (deweloperski), okręt
  piratów z AI wypuszcza swoje maszyny (przełącznik). Rdzeń `src/okrety-szkielet/mysliwce/` (mózg i pilot ze starej gry przez
  adapter świata `SW`, broń przez pulę walki), strona `src/gra/mysliwce/`, encje interfejsu przez `ctx.encjeDodatkowe` —
  reguła `mysliwce-gra`. Kreski wysokości (do płaszczyzny startu, znak kursu u stopy) mają też
  wszystkie okręty — ta sama siatka co kreski maszyn (`src/gra/mysliwce/kreski.js`, reguła `mysliwce-gra`, „KRESKI OKRĘTÓW”).

## Moduły gry — miejsce wpięcia kroków planu (`src/gra/moduly.js`)

- Każdy krok planu wpina się w powłokę JEDNYM modułem z własnego katalogu: `src/gra/naped/` (krok 2), `src/gra/walka/`
  (krok 3), `src/gra/interfejs/` (krok 4), `src/gra/pyl/` (pył kosmiczny), `src/gra/ai/` (krok 5 — przed interfejsem) — `modul.js` (obiekt z hakami) i `akcje.js` (czysta lista akcji, wchodzi do
  `AKCJE_GRY`). Kontrakt haków, pola `ctx` i `t` — nagłówek `src/gra/moduly.js`; wywołania (czyste, test `graModuly`) —
  `src/gra/hakiModulow.js`. Haki: `start`, `akcja`, `wskaznik` (mysz), `przedKrokiem`, `poKrokuFizyki`, `poKamerze`, `przedRenderem`,
  `poRenderze`, `liniaHud`, `hak` (narzędzia: `window.__gra.<nazwa>`).
- Moduł NIE edytuje `start.js`, `akcje.js` ani `hud.js`. Brakuje haka albo pola `ctx` → dopisz je w `moduly.js`,
  `hakiModulow.js` i `start.js` jedną małą, osobną zmianą (kilka kroków planu powstaje równolegle — duże zmiany w powłoce
  gryzą się przy scalaniu). Własne elementy DOM moduł tworzy sam w `start(ctx)` albo dostaje je w `gra.html` w swoim
  oznaczonym bloku.
- Logika rozgrywki modułu (napęd, pociski, czujniki) mieszka w czystych modułach rdzenia i idzie rozkazami / migawką
  (sekcja niżej); `modul.js` to tylko klej strony: wejście → rozkazy, migawka → obraz i HUD.
- Nowy obszar gry = nowy katalog z `modul.js` + `akcje.js`, wpis na liście `MODULY_GRY` i w `AKCJE_GRY` (`akcje.js`).

## Przełączniki w grze (decyzja użytkownika 2026-12-14)

Opcjonalne `poleZapisu` w definicji przełącznika rozdziela zapamiętane ustawienia dwóch scen
przy tym samym identyfikatorze w panelu i adresie gry. Przykładem są podejścia do stoczni
przy Ziemi i na Planecie 21. Domyślnie kluczem zapisu pozostaje identyfikator przełącznika.

- Słowa użytkownika: „żeby nie dawać flag /? bo to niewygodne, jak już coś dopracowujemy, to przełącznik w grze”. Wariant,
  A/B albo strojenie do oceny użytkownika = wpis w REJESTRZE `src/gra/przelaczniki.js` (czysty; magazyn i adres wstrzykuje
  `start.js`) i PANEL W GRZE (`src/gra/przelaczniki/`): F2 albo przycisk „☰ Przełączniki F2” w LEWYM DOLNYM rogu, panel
  w górę nad nim (lewy górny róg — dziennik kokpitu, prawy górny — cele podróży i karta celu, środek dołu — kokpit; bez
  kokpitu przycisk staje nad małym HUD-em). Otwarty panel zasłania lewą kolumnę paneli kokpitu (dziś pusta). Przycisk pokazuje krótko wartości inne niż domyślne („· skala układu
  ×5”), to samo idzie do linii HUD. Panel: nazwa, jednozdaniowy opis, przyciski opcji (bieżąca — obwódka akcentu,
  wybrana do zastosowania — przerywana); nie pauzuje gry, mysz nad nim nie dochodzi do kanwy (strzał, namiar, obrót
  kamery), przyciski nie biorą fokusu (Enter / Spacja zostają grze), chowa się z `body.bez-hud`; style — blok
  „PRZEŁĄCZNIKI” w `gra.html` (zmienne CSS strony).
- WPIS: `{ id, nazwa, krotko?, opis, opcje: [{ wartosc, etykieta }], domyslna, tryb, przyZmianie?, zAdresu? }`. TRYB
  `naZywo` — zmiana działa od razu (`przyZmianie(v)` i słuchacze `sluchaj`): wszystko, co da się przestawić w biegu bez
  nowego pipeline'u (uniform, widoczność, nastawa modułu). `przeladuj` — wartość czyta start (budowa świata, mapa układu,
  zestaw materiałów, światła sceny): klik zaznacza wybór, także w kilku naraz (prośba użytkownika 2026-12-21);
  JEDEN przyklejony pasek u dołu panelu „Zastosuj N i przeładuj grę” / „Anuluj” zapisuje wszystkie i przeładowuje RAZ
  (bez parametrów adresu tych przełączników); przycisk F2 pokazuje „do przeładowania: N”. Zmiana, która w biegu kompilowałaby pipeline (nowe `defines`, światło, wariant
  materiału) — `przeladuj`, nie `naZywo` (zasada żelazna 5).
- WARTOŚĆ: parametr adresu `?<id>=` (NADPISANIE tylko dla narzędzi zrzutów i testów: wygrywa z zapisem, sam się nie
  zapisuje; `zAdresu` — wartości narzędzi spoza opcji, np. `?orbity=3`) → zapis (`localStorage`, JEDEN klucz
  `hullfall.gra.przelaczniki`, JSON `{ id: wartość }`) → domyślna. Wartość spoza opcji (stary zapis, zły adres) — pomijana.
  Użytkownikowi nie podajemy parametrów adresu — mówimy, gdzie w panelu się to przełącza.
- WZÓR DLA MODUŁU (jedna instrukcja w `start(ctx)`): `zastosuj(ctx.przelaczniki.dodaj({ id, nazwa, opis, opcje,
  domyslna, tryb: 'naZywo', przyZmianie: zastosuj }))`. Przełącznik potrzebny PRZED startem modułów (budowa świata) —
  definicja przy swoim kodzie (np. `PRZELACZNIK_SKALI_UKLADU` w `mapaUkladu.js`), rejestracja w `start.js` (małą zmianą).
  Panel jest ostatni w `MODULY_GRY` — widzi przełączniki zarejestrowane przez moduły przed nim.
- PRZEŁĄCZNIKI DZIŚ: „Układ Słoneczny” (reguła `duzy-uklad`); „Zasięg dział” ×1 / ×2 / ×3 / ×4 (domyślnie ×4), „Zasięg rakiet” ×1 / ×1,5 / ×2 / ×3 (domyślnie
  ×3), „Prędkość pocisków” rośnie z zasięgiem / stała (`zasiegDzial`, `zasiegRakiet`, `predkoscPociskow`, `naZywo` — moduł walki, reguła `walka-3d`, § „Zasięgi
  pod 3D”); „Skala układu” ×1 / ×5 / ×10 (`orbity`, `przeladuj`, DOMYŚLNIE ×10 — decyzja użytkownika 2026-12-14 „X10”;
  przełącznik do zdjęcia, gdy użytkownik obejrzy przeliczenie; reguła `naped-gry`, § „Skala układu ×10”); „Słońce”
  dawne / nowe, „Blask Słońca” słaby / średni / mocny i „Barwa Słońca” dzisiejsza / cieplejsza / pomarańczowa
  (`slonce`, `slonceBlask`, `slonceBarwa`, `naZywo`; domyślnie nowe, średni, cieplejsza — moduł `src/gra/slonce/`, reguła
  `slonce-gry`); „Pas asteroid” dywan (dawny) / cienki / gruby (`pasGrubosc`, `naZywo`, domyślnie
  cienki; `PRZELACZNIK_GRUBOSCI_PASA` w `src/game/beltVolume.js`, rejestracja w `start.js` → `startSwiata({ trybPasa })`;
  reguła `pas-asteroid`, „Nowa gra: pole 3D”); „Obraz skoku (warp)” bryła 3D / tafla / lejek (`obrazSkoku`),
  „Ogon bryły skoku” wąski / średni / szeroki (`brylaOgon`) i „Ładowanie warpa” nowe / dawne (`ladowanieSkoku`; wszystkie
  `naZywo` — `src/gra/naped/obrazSkoku.js`, reguła `warp-efekty`, „Bryła kilwatera”); „Fala uderzeniowa bomb” kulista /
  kulista + szybka / wyłączona (`falaBomb`, domyślnie kulista) i „Wybuchy bomb i reaktorów” klasyczne / błysk /
  błysk + powrót (`rozblyskDetonacji`, domyślnie błysk + powrót) i „Prześwietlenie kamery” wyłączone / łagodne / pełne
  (`blyskKamery`, domyślnie pełne, wszystkie `naZywo` — reguła `walka-3d`, „Bomby”); „Smugi rakiet” ×1 jak w demie / ×2 /
  ×3 (`smugiRakiet`, `naZywo`, domyślnie ×2 — moduł walki, reguła `walka-3d`, „OBRAZ RAKIET”); „Tarcze” włączone /
  wyłączone i „Wygląd tarcz” jak w starej grze / uproszczony (`tarcze`, `tarczeWyglad`, `naZywo` — moduł tarcz, reguła
  `tarcze`); „Ludzie na pokładach” (reguła `jacht-tn`); „Obrona punktowa” wszyscy / tylko Atlas / bez Atlasa / wyłączona i „Wygląd CIWS” złote smugi / strumień /
  białe iskry (`obronaPunktowa`, `wygladCiws`, `naZywo`, domyślnie wszyscy i złote smugi — moduł walki, reguła `walka-3d`,
  „Obrona punktowa”). „Efekty rakiet i bomb” (`efektyRakiet`, na żywo, domyślnie nowe)
  pozwalają ocenić dym salwy oraz wybuchy pod 3, 5 i 6 (reguła `walka-3d`). „Wybuch reaktora” nowy — Fable / dawny
  i „Barwa wybuchu reaktora” pomarańczowa / zielona / błękitna (`wybuchReaktora`, `barwaReaktora`, `naZywo`, domyślnie nowy
  i pomarańczowa — czekają na wybór użytkownika spośród wersji autorów i na barwę; reguła `zniszczenia-kadluba`, „Nowa gra”)
  oraz „Promienie wybuchu” wyłączone / zwykłe / mocne (`promienieWybuchu`, `naZywo`, domyślnie zwykłe — czeka na wybór siły);
  „Zderzenia dużych okrętów” kruche (nowe) / sztywne (dawne) (`zderzenia`, `naZywo`, domyślnie kruche — moduł wnętrzności;
  czeka na ocenę użytkownika: reguła `zniszczenia-kadluba`, „ZDERZENIA KRUCHE”); „Kadłub i tarcza w kokpicie”
  (`hologramOkretu` — reguła `interfejs-gry`). Parametry
  adresu nowej gry, które zostają NARZĘDZIOWE (decyzje już zapadły albo to pomiar): `ziarno` (świat powtarzalny dla zrzutów),
  `nieboRuch=1` (A/B pomiaru nieba — decyzja: niebo nieruchome), `ton=agx` (A/B krzywej tonów — domyślnie ACES, reguła
  `core3d`), `planety=stare`, `ksiezyce=orbita`, `k7=stara`, `bronieGlb`, `statkiGlebia`, `gpuSubmit=0`, `izo`, `dev`
  (kokpit), `nieboTempo` / `nieboSufit` / `niebo` (bez skutku przy jednym świecie), `uklad` / `strefa` (gra ich nie woła);
  wygląd warpa (`warp=stary`, `warpSW`, `warpFx`, `warpHaze`, `warpDrobiny`, `warpSoczewka`, `warpOsrodek`, `hcOsrodek`,
  `hcStary`, `kwSzer`, `kwNarastanie`, `kwLadowanie`, `kwKoniec`, `kwWir`) — czyta `src/3d/warp/**` z adresu; jeśli któryś
  ma wrócić do oceny użytkownika, przełącznik dopisuje sesja warpa / napędu.
- Hak narzędzi `window.__gra.przelaczniki`: `lista()`, `wartosc(id)`, `wybor(id)`, `ustaw(id, v)`, `dodaj(wpis)`,
  `panel(otworz?)`, `wybierz(id, v)` (jak klik opcji), `zastosuj(id?)` (jak wspólny przycisk — wszystkie
  zaznaczone; `id` spoza nich → false), `anuluj(id?)`, `stan()`.
- Sprawdzenie: `node --test tests/przelaczniki.test.mjs`; strona — `node scripts/webgpu/gra-zrzuty.mjs --sceny
  start,przelaczniki` (F2 prawdziwym klawiszem, kliki myszą, start w domyślnej ×10, ×5 + próbny `przeladuj` → jedno „Zastosuj” zapisuje oba,
  odległość Marsa × ~0,5, drugie przeładowanie, próbny `naZywo`, powrót do ×10, klik w panel nie dochodzi do kanwy).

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
  `dziobGora`, `dziobDol`, `beczkaL`, `beczkaP`, `dopalacz` z `F.stery` strony), `rozkaz`: `reset(opcje)`, `taranuj(v, strona)`,
  `zasilanie('okret' | 'silniki', wl?, id?)` (reguła `zasilanie-okretu`),
  `ustawKukly('dzialajace' | 'wraki')`, `strzelSwiat(bron, ox, oy, oz, dx, dy, dz)` (układ fizyki), `dodajOkret`,
  `usunOkret` (miejsce z polami `strona`, `ai` — krok 5); bez wyniku, z prośbą o kroki (`FizykaZdalna.wKrokach`): `celuj`,
  `ogien` — walka i świat w biegu: reguła `walka-3d`; `ai(nazwa, …)` — AI okrętów (`wlacz`, `wszystkie`, `kukly`,
  `ustawienia`, `strona`; strona: `F.ai`): reguła `ai-gry`; protokół workera
  zna też `tryb`, `ustawSprezystosc`, `zgniot`, `stabilizatory`, `odlamki`, `strzelM` (gra ich dziś nie wysyła).
- MIGAWKA (rdzeń → strona, `src/okrety-szkielet/migawka.js`): pakiet KROKU — `czas`, `dt`, `stat`, na okręt `ramy`
  (rama M, pos 3, R 9, sh 3, o 3, potem `shipPower` 3 i `engineIgn` 4, razem 25 f64), `ciala` (ciało główne: pos 3, vel 3, angVel 3, quat 4 — f64), `drg` (postacie
  drgań q i qPoprz), zdarzenia iskier (`zerwane` belki, `zdarzenia` oderwań płyt, `rozbicia`), `ster` okrętów, `slady`
  styku par, `sladyTaranu`, `taran`, `sterDysz`, `ai` (krok 5: strona, AI wł., tryb, cel, odległość na okręt → lustro
  `ok.strona`, `ok.aiStan` — reguła `ai-gry`); PACZKA (po krokach) — na okręt: węzły `X` (f64) + `zerw`, `plast`,
  `czesc` (gdy się ruszyły), pozy płyt `poza` (f32, 12 × vec4 na obiekt). Pełny lub gęsty zakres zaczyna się od `pozaLo`.
  Przy rozproszonych zmianach `pozaO` (u32 we wspólnym buforze z `poza`) wskazuje numery płyt. Maska `brudne` lustra
  zbiera zmiany z kolejnych paczek do czasu wysyłki do GPU (test `flotyGry`). Dalej rekordy lotu `lotO` / `lot`
  albo `lotWszystko` (f32, 5 × vec4), nowe płyty w locie `wolne`, `stanPlyt`, liczniki, `tBazy`, `kotwica`, stan kukły
  (`dzialajacy`, `wrakPowod`), części ciała, `uszkodzenia` gracza; całość: `ped`, `bryly`. Strona wkłada ją w LUSTRO (`ScenaSzkieletu` z tymi
  samymi danymi i opcjami — nigdy nie liczy kroku); obraz, HUD i hak `__gra` tylko je czytają.
- Gdzie strona jeszcze dotyka lustra metodami (świadomie, do zdjęcia przy czystym układzie migawki z tablic): budowa
  lustra z tymi samymi opcjami co worker (`ustawSprezystosc`, `zderzeniaOdlamkow`; lustro z `lustro: true` — okręty bez
  punktów styku, pary styku z migawki) i jego `reset`, `dodajOkret`, `usunOkret` przy wyniku tych rozkazów (protokół
  kanału, te same argumenty — te same id); obraz podmienia tablice lustra `stan.poza` / `stan.lot` na bufory GPU (migawka pisze wprost do
  nich — bez kopii) i odbiera listy zmian `stan.wezBrud` / `wezLotBrud`. Strażnik pilnuje, że nikt nie woła na lustrze
  `krok`, `taranuj`, `strzelSwiat`, `strzelM`, `ustawKukly`, `ustawZgniot` ani nie pisze `wejscie`.
- Demo `dema/statki-szkielet.js` łamie granicę (zostaje, jak jest — tam ocenia użytkownik): w trybie `?fizyka=strona`
  liczy krok na stronie (`fiz.krok`, `taranuj`, `strzelSwiat`, `strzelM`), pisze `fiz.wejscie` z klawiszy (także
  w trybie workera, przed `zamow`), woła na lustrze `ustawZgniot`, `ustawKukly`, `ustawSprezystosc`, pisze
  `trybTaranu`, `trybStabilizatorow`, `masy`, a narzędzia czytają `ok.model.bodies` / `fiz.stat` wprost.

## Kamera — jedna, perspektywa (decyzja użytkownika 2026-12-13, po locie)

- Słowa użytkownika: „jak klikniesz Alt i masz 3D — ona jest fajna — ponowne kliknięcie Alt powinno ją zostawić i się
  tylko »zablokować«, »przenieść« na podobną pozycję co rzut izometryczny”. Kamery ortograficznej pochylonej 40° w grze
  NIE MA; Alt nie zmienia rzutu, tylko stan tej samej kamery.
- Stany (`src/gra/kamera.js`): ZABLOKOWANA (domyślny) — patrzy na okręt z południa (północ u góry), 40° od pionu,
  odległość d = H / (2 · zoom · tg(FOV / 2)) (FOV 50°; zoom = px CSS na j. przy celu — skala okrętu jak dawniej), środek
  kadru prowadzi rig gry (`stepCameraRig`: wyprzedzenie w px → przesunięcie celu w bazie pozy), mysz nie obraca. WOLNA —
  PPM obrót (az, kąt 0–88° od pionu), ŚPM / Shift + PPM przesuw celu, kółko — zoom. Alt: zablokowana → wolna startuje
  z bieżących az / kąt / przesunięcia (zero skoku — test i scena `kamera`); wolna → zablokowana: stan `powrot`, smoothstep
  `powrotS` = 0,5 s (az najkrótszą drogą do 0, kąt do 40°, przesunięcie do wyprzedzenia riga), zoom zostaje.
- Prowadzenie za rufą w ringu C opisuje reguła `kamera`.
- KADR BITWY (decyzja użytkownika 2026-12-14: „tak kamera sama sie oddala.”): w stanie zablokowanym, w walce (cel na
  namiarze T albo wróg z włączonym AI w zasięgu broni) kamera sama oddala się i przesuwa środek kadru tak, żeby gracz
  i przeciwnik mieścili się w kadrze poza kokpitem i panelami; po walce wraca. Zoom na ekranie = zoom gracza (`k.zoom`,
  kółko) × e^(`k.bitwa.log`) (`zoomNaEkranie`; `t.cam.zoom` / `pxNaJednostke` niosą zoom na ekranie), przesunięcie przez
  rig (`biasX / biasY`). Czysty moduł `src/gra/kadrBitwy.js`, klej `src/gra/kadr/modul.js` (hak `przedKrokiem`, przed
  `krokKamery`), przełączniki „Kamera w walce” i „Kamera w walce: najdalej”; całość — reguła `kamera`, § „Nowa gra: kadr
  bitwy” (scena `kadrWalki` narzędzia).
- GŁĘBIA: near / far co klatkę (`zakresPerspektywy`): near = 10% odległości oka od celu (≥ 2 j.), far = za najdalszą kulą
  ciała (odległość + R + atmosfera; ≥ d + 200 tys. j., ≤ 10 mln j.). Bufor głębi 24 bity (nie odwrócony) → krok głębi
  ≈ D² / (near · 2²⁴); przy celu D ≈ 10 · near, więc krok ≈ 100 · near / 2²⁴ (zoom 0,19 — d ≈ 5 tys. j.: ~0,003 j.;
  zoom 0,02 — d ≈ 48 tys. j.: ~0,03 j.). Migotanie — scena `zoom` narzędzia.
- KONTRAKT dla modułów (`t.cam` / `ctx.kam`, funkcje rzutu) — nagłówek `src/gra/moduly.js`. Kamera nie podaje już
  `{ x, y, zoom, tilt }` ani zakresu głębi ortho; gałąź ortho jednego świata w `core3d.js` (`zakresKameryJedenSwiat`,
  `cam.zMin` / `zMax`) zostaje w kodzie NIEUŻYWANA przez grę (nie rozwijać, nie usuwać bez decyzji).

## Zasady obrazu okrętów (Core3D)

- WYSOKOŚĆ PRAWDZIWA: okręty leżą na swoim z, bez `modelSlabDepth` i bez „z jako kolejność warstw”; perspektywa ze wspólną
  głębią — okręt wyżej zasłania niższy.
- PRZEBIEG GŁĘBI (`glebiaKadluba.js`): okręt od `GLEBIA_OD_PX` px rysuje najpierw samą głębię (`PartiePlyt.glebia`,
  `renderOrder` −1000), potem kadłub kopią materiału BEZ zapisu głębi — każdy piksel cieniuje się raz (pass gry 3–5 × krótszy,
  obraz ten sam: `docs/nowa-gra/PLYNNOSC-kadlubow-2026-12-22.md`). Do końca rozgrzewki (`zasoby.glebiaGotowa`) i z daleka —
  bez przebiegu. Pozycję wierzchołka płyt zmieniaj tylko w `ZasobyPlyt._pozycja` (wspólna, `@invariant`), pola materiału
  w biegu — po `partie.materialy`, a materiał do skopiowania bierz z `mNowy` / `mDawny`, nie z siatki. Kopie materiału na okręt dzielą węzły
  mapy cienia bazy (`SwiatOkretow3D._wspolnyCien`) — inaczej okręt w biegu to ~30 ms budowy shadera w klatce. Test `glebiaKadluba`.

## Jeden świat 3D (decyzja użytkownika 2026-12-13, po pierwszym locie)

- Słowa użytkownika: „na rzucie izometrycznym musi być tak samo, bez sztuczek — […] trzymamy się 3D — taki przelot
  zainicjuje lądowanie na planecie”. Jedna kamera (sekcja „Kamera”) patrzy na jedną scenę: te same pozycje i rozmiary
  ciał i okrętów w każdym stanie, prawdziwe przesłanianie (wielokrotny Alt nie rusza żadnej pozycji świata — scena
  `jedenSwiat`).
- Flaga `Core3D.jedenSwiat = true` (ustawia ją TYLKO `start.js`, zaraz po `Core3D.init`, przed planetami; inne strony —
  false, obraz jak dotąd). Za nią:
  - `planet3d.assets.js` (`jedenSwiatOn()`): każde ciało — planety, księżyce, małe ciała, Słońce — ma środek kuli w płaszczyźnie
    gry (z = 0) i promień rysowanej kuli bez `ringPlanetTiltFit` (R, nie R·cos), w OBU kamerach (bez planet tła na
    z = −50 000, bez Słońca „pod podłogą”, bez przesunięć `tiltBodyPlace`); korona Słońca twarzą do kamery w obu (wolna —
    `_placeFree3D`). Ring w płaszczyźnie wokół planety jak dotąd.
  - `core3d.js`: gra rysuje ścieżką `free3d` (perspektywa, wspólna głębia passów świata: tło czyści, dalej bez
    czyszczenia — kula zasłania okręt za nią, okręt przed nią zasłania ją); near / far podaje kamera gry.
  - SŁOŃCE NOWE (2026-12-14, wzorzec Worldsmith): tarcza z granulacją, korona i blask w poście z sondą zasłonięcia —
    reguła `slonce-gry`; wariant dawne / nowe i siła blasku — przełączniki (`src/gra/slonce/`).
  - niebo NIERUCHOME, w nieskończoności (uwaga użytkownika 2026-12-14: „Ruszający się skybox — to pozostałość po 2D /
    izometrycznej wersji.”): stała macierz świat → niebo, obraz tylko z orientacji kamery; GameStars i zasłona pasa
    wyłączone — reguła `niebo`, § „Nowa gra: niebo nieruchome” (scena `niebo` narzędzia zrzutów).
  - wrażenie prędkości przy nieruchomym niebie daje PYŁ KOSMICZNY: drobiny stojące w świecie wokół okrętu, smugi
    z prędkości okrętu, w skoku gasną (moduł `src/gra/pyl/`, przełączniki w grze „Pył kosmiczny” i jego gęstość) —
    reguła `pyl-kosmiczny`, § „Nowa gra: pył 3D” (scena `pyl` narzędzia zrzutów).
- PLANETA 21 (F2, reguła `naped-gry`, § „Lot planetarny Atlasa”). Przy swobodnym locie `lotPlanetarny.js` w workerze
  stosuje lokalny pion. Kamera gry i wolna obracają się w tej samej bazie przed obrazem skoku i interfejsem.
- POZOSTAŁE PLANETY. `wlotWCialo` (`cialaNiebieskie.js`, z mapy układu i pozy gracza) — okręt
  wewnątrz kuli ciała z atmosferą (`atmosferaPlanety` = powłoka atmosfery obrazu, `src/data/atmosferyPlanet.js`: Ziemia 2646 j., Mars 1800,
  Jowisz 3360, Merkury 0) → linia HUD
  „<ciało>: wejście w atmosferę — lądowanie w budowie” (`tekstWlotu`), `stats().wlot`. Nad planetą się nie przelatuje.
- Start gracza i kukieł: na zachód od Ziemi (`miejsceStartu(…, kierunek = [−1, 0])`) — poza kulą i płytą ringu, nie za
  kulą w pozie zablokowanej (patrzy z południa pod 40°: punkt na północ od środka bliżej niż R / cos tilt jest
  zasłonięty — wzór `zaslonietyWKameraPochylonej` dla promienia równoległego, test).
- CO W NOWEJ ŚCIEŻCE NIE DZIAŁA (lista dla kolejnych kroków, nie do naprawy w kroku 1):
  - maska słońca (smugi i cienie ciał w ekranie, `_renderSunShadowMask`) liczy tarcze ciał jak w płaszczyźnie gry
    (`pushShaftDiscWorld` z promieniem rysowanej kuli) — w perspektywie `free3d` maska jest wyłączona (jak dawniej w wolnej
    kamerze);
  - źródła analityczne zniekształceń (`Core3D.fxDistortion()`: fale, implozja, gorące powietrze), nakładka czujników, mgła
    wojny w poście i pass kilwatera liczą się z płaszczyzny gry (w perspektywie `free3d` wyłączone, jak dotąd w wolnej
    kamerze — teraz w całej grze; pass kilwatera skoku gracza działa w perspektywie od kroku 2 — reguła `naped-gry`).
    WARSTWA SIATEK DIST (`FX_DISTORT_LAYER`) przy `jedenSwiat` działa w perspektywie — refrakcja w nowej grze idzie tędy
    (opływ hipercruise'u, kula fali bomb `src/3d/bomby/falaKulista3D.js`: przesunięcie liczone w przestrzeni widoku);
  - pas asteroid: POLE 3D (2026-12-14) — skały w objętości wokół płaszczyzny gry (warstwa lotu: pasmo gry i gruz; środek
    i głębia — tło poza nią po obu stronach), wysokość z `src/game/beltVolume.js` (dana świata), grubość — przełącznik
    w grze „Pas asteroid” (`pasGrubosc`, `naZywo`); okno pola z `View3D` (moduł napędu, `obrazSkoku.js: _widok3D`)
    i odsiew bryłą widoku — reguła `pas-asteroid`, „Nowa gra: pole 3D”; kwad dna ośrodka objętościowego
    (`AsteroidBelt:volumeFloor`, płaski prostokąt pod kadrem z widoku z góry — w perspektywie czarna krawędź przez kadr)
    i zasłona pola z błyskami burzy przy `Core3D.jedenSwiat` się nie rysują (reguła `pas-asteroid`, „Ośrodek
    objętościowy”); ośrodek dalej barwi skały;
  - soczewka warpa (`lensOn`, `WARP_RING_LENS`) i `BODY_IMAGE` — skok gracza w nowej grze to kilwater BEZ soczewki
    (warp nie rusza świata; reguła `naped-gry`);
  - Słońce i dalekie ciała: far sięga za najdalszą kulę (do 10 mln j.) — przy oku daleko od celu krok głębi przy
    dalekich ciałach rośnie z D²; trasy podróży omijają Słońce o 220 tys. j.
- CIEŃ CIAŁ NIEBIESKICH 3D (2026-12-14; słowa użytkownika: „Planety — muszą rzucać ogromny cień, w którym statki są czarne
  i rozświetla je własne światło”): `src/3d/slonce/cienCial.js` — ANALITYCZNA widoczność tarczy Słońca z punktu, zasłanianej
  przez kule (planety, księżyce, małe ciała — tarcze klatki z `pushShaftDiscWorld`, do `CIEN_CIAL_MAX` 6 o największym
  rozmiarze kątowym z oka): pole wspólne dwóch tarcz (umbra, półcień, antumbra), pierścień powietrza
  ciała z atmosferą (min(grubość, 4 · hs) R) przepuszcza część tarczy w barwie zachodu (`barwaZachodu` z `beta` atmosfery:
  Ziemia — pomarańcz → czerwień, Mars — chłodny błękit); w powłoce powietrza pierścień = horyzont + (π/2 − asin(R / (R + h)))
  (`katyCialaCpu` — ciągłe na granicy powłoki). Wynik vec3 (iloczyn). ZASIĘG CIENIA kończy się przed
  sąsiednią planetą (`src/gra/swiatlo/zasiegCienia.js`). BEZ cięcia strony dziennej (wzór ciągły); wykluczenie WŁASNEJ KULI tylko dla materiałów powierzchni ciał: `sunVisibility({ wlasnaKula })`
  (planeta i chmury 1,05 R, poświata i powietrze 1,8 R — `planet3d.assets.tsl.js`; księżyce i małe ciała 1,05 R —
  `moonSurface.tsl.js`); okręty, ring i budowle liczą każde ciało (okręt nisko nad nocną stroną — cień). Uniformy WZGLĘDEM
  OKA kamery tego renderu (grupa renderu, CPU w double) — `Core3D.render()` woła `aktualizujCienCial` po `syncCamera` przy
  `jedenSwiat` i trybie cienia ciał (`cienCial3DWlaczony`); miejsce w shaderze dostaje tylko ciało, które może zasłonić Słońce
  w otoczeniu oka (`zasiegKadru` 60 tys. j., nie mniej niż 3 × odległość oka od celu — 30 × near kamery; lustro CPU `widocznoscSloncaCpu` liczy po WSZYSTKICH ciałach klatki, niezależnie od kamery — zaćmienie dalekiego księżyca pomijane), tarcze soczewki warpa / haka obrazu
  (oś ≠ środek) — nigdy; poświata planety bierze największe ciało niezależnie od tego odsiewu. GPU: miejsce puste i ciało
  bez nakładania tarcz (tani test cosinusa) wychodzą gałęzią przed `atan` / `acos`. Lustro CPU `widocznoscSloncaCpu` (te
  same wzory) — testy, hak `__gra.swiatlo.widocznosc`.
  - TRYB 3D `sunVisibility()` (`sunShadowMask.js`): `start.js` woła `ustawTrybCieniCial3D(true)` zaraz po `Core3D.init`,
    przed materiałami — tryb czyta się przy BUDOWIE węzłów (wywołanie funkcji), więc materiały, które już ją wołają (księżyce,
    pas, małe ciała…), dostają zaćmienie bez zmian; bez wywołania (dema, inne strony) WGSL bajt w bajt jak dawniej (test).
    Wywołania przed ustaleniem trybu są liczone — włączenie po nich ostrzega w konsoli. `sunFill` liczy się z tej widoczności
    jak dawniej (wypełnienie 0,4 w pełnym cieniu — tylko materiały spoza okrętów).
- ŚWIATŁO KADŁUBA (płyty, wieże, bryły belek — `src/3d/okretySzkielet/swiatloKadluba.js`): hak modelu światła
  `zastosujSwiatloKadluba` (zmienne w `setupLightingModel` — pułapka 39): Słońce gry × widoczność z barwą × `klucz`,
  światło pośrednie (AmbientLight sceny × `otoczenie`, mapa otoczenia, POŚWIATA PLANETY) × mix(`umbra` 0, 1, luminancja) —
  w umbrze czerń, emisja (okna, lampy, żar) zostaje; światła siatki (`isGridLightsNode`) — światła własne (niżej); fiolet
  i punkt rdzenia Core3D × `inne` (0). POŚWIATA PLANETY: ciało o największym rozmiarze kątowym z oka, barwa albedo
  (`src/data/swiatloCial.js`) × światło Słońca × (R / d)² × faza Lamberta × `poswiata`, rozproszone z zawinięciem + połysk
  modelu klasy, × 8 (fizycznie ~3% Słońca przy 2 R — niewidoczne). Jej POŁYSK na płaskiej płycie nie przekracza odbicia tarczy
  planety (jasność tarczy × Fresnel × `granicaPoswiaty` 1), na pasie fazy krawędzi — jak od Słońca (`sufitKrawedzi`): model klasy
  liczy poświatę jak punktową lampę, a planeta z bliska zajmuje pół nieba, więc bez granicy pokład odbijający jej środek
  w kamerę był ok. 20 × za jasny (biały Atlas na 135–150 km łuku toru; rachunek i próba źródeł: `tor-stacja.mjs --sceny odbicia`). Nastawy = uniformy grupy renderu `SWIATLO_KADLUBA` (`ustawSwiatloKadluba`, hak `__gra.swiatlo.ustaw({ nastawy })`).
  NOWY / DAWNY WYGLĄD: płyty i wieże mają po DWA materiały na jednym grafie, każdy z własną mapą otoczenia (`otoczenie.js`,
  PMREM: dawny — niebo studyjne dema, nowy — „kosmos”: prawie czarne niebo, łuna Słońca, obracana za nim: jeden `SwiatOkretow3D.obrotOtoczenia` dla płyt, wież i podwozia),
  oba w rozgrzewce (wpisy „drugi wygląd kadłuba”), przełącznik podmienia materiał siatek (`SwiatOkretow3D.ustawWyglad`,
  słuchacze `naZmianeWygladu` — wieże) i uniform `nowy` (przy 0 mnożniki → 1).
  ODBICIA: mapę bazy, jej siłę i obrót niesie na okręt `klonZHakami` (goły `clone()` gubi — `webgpu-tsl`, pułapka 48). Numer mapy
  jest w kluczu programu płyt i wież (`osobneMapy`, jedna budowa na wygląd), więc każdy wygląd odbija swoje niebo. Łuna w nowym
  wyglądzie × 3 (`envOdb`, `envRozpr`; wybór użytkownika 2026-12-22) rozjaśnia szczegóły w cieniu własnym; w umbrze nic.
  ZRÓŻNICOWANIE PŁYT (nowy): hasz numeru obiektu — chropowatość × 0,7–1,25, jasność × 0,9–1,08, odchylenie normalnej ≤ ~1°,
  faktura chropowatości i brud z szumu w pozycji spoczynkowej; chropowatość GLB × `PLYTY_WYGLAD.chrop` 0,8.
  FAZA KRAWĘDZI (nowy; `fazaKrawedzi.js` + `partia.js`): narożnik dostaje vec4 float16 `faza` — odległość od prostej każdej
  TWARDEJ WYPUKŁEJ krawędzi trójkąta = prawdziwego GRZBIETU (sąsiad po pozycji z normalną odchyloną > 28° i ugięty od
  ściany); krawędź bez sąsiada (szwy płyt, cięcia `naprawTrojkaty`, T-złącza), wklęsła i gładka — `FAZA_DUZO`. Geometria
  startuje z indeksem i fazą „daleko”; worker (`faza.worker.js`: spawanie i krawędzie na haszu liczbowym w tablicach
  typowanych) oddaje układ, w którym poza indeksem są TYLKO trójkąty z twardą krawędzią, a strona podmienia geometrię modelu
  w jego siatkach (`ZasobyPlyt._podmienGeometrie` — ten sam układ atrybutów, stara zwolniona). Fragment (`normalNode`):
  gradient powierzchniowy odległości z pochodnych liczonych na początku (pułapki 15, 29) → normalna skręcona ku krawędzi
  w pasie max(`faza` 0,9 j., `fazaPx` 2 px) ≤ `fazaMax` 3 j., węższy niż ~1 px gaśnie; na pasie przetarcie lakieru.
  Atrybut jest w grafie — KAŻDA geometria płyt go ma. SUFIT POŁYSKU SŁOŃCA (hak): przyrost `directSpecular` od Słońca
  ≤ `sufitPolysku` 0,55 na płycie, ≤ `sufitKrawedzi` 1,5 na pasie fazy — duża płaska płyta nie robi białej połaci.
  EMISJA DNIA: lampy i okna (flaga materiału w trzecim wektorze puli PBR, `WEKTORY_NA_MATERIAL` 3) × mix(1, `emisjaDzien`
  0,4, luminancja widoczności) — w umbrze bez zmian; żar silników bez zmian.
  ZASILANIE I DYSZE. W `src/3d/okretySzkielet/zasilanie.js` każda partia płyt czyta `shipPower` i `engineIgn` z lustra
  okrętu. `shipPowerLook` steruje falą światła od rdzenia w P0, ośmioma grupami okien, czterema obwodami świetlówek
  i lampami nawigacyjnymi. Trzy wektory w `material.uniforms` zmieniają emisję w wierzchołku obu wyglądów płyt.
  `mocLampy` steruje również światłem rzucanym na kadłub. Po wyłączeniu co ósma grupa okien ma czerwoną diodę
  awaryjną. Wrak i oderwane płyty tracą wszystkie światła. Gaszenie MAIN osobno gasi żar i strugę, boczne i pion działają.
  Wyloty na płytach, objętościowe strugi i dym z zapłonu opisuje reguła `silniki` w sekcji „Dysze okrętów na szkielecie”.
  ŚWIATŁA WŁASNE (`swiatlaWlasne.js`): lampy z obiektów emisyjnych modelu (`lampyModelu`, raz na model, 48 najmocniejszych). Nowa
  nazwa świecącego materiału → `LAMPY_MATERIALY` (`partia.js`) i `kanalSwiatla`, inaczej okręt jest w cieniu czarny (test
  `lampyOkretow`). MARS: „Mars • lod” na `czesc__silnik` to żar dyszy, gdzie indziej lampka z własnym wpisem PBR (`nazwaSwiecenia`);
  lampy to zamknięte kostki, więc świecą na zewnątrz kadłuba (normalna elipsoidy): najpierw jasne dla oka, spód na końcu.
  Krok `Core3D.fx` dokłada do siatki świateł lampy okrętów w cieniu (lustro CPU < `prog` 0,5; gracz, potem najbliżsi celu
  kamery, `okretow` 8 × `lampNaOkret` 32) z pozą płyty tej klatki; na płycie w locie lub rozbitej gasną. Zasięg 6,5 × rozmiar
  lampy, ≥ 23 j., ≤ 0,08 długości kadłuba, moc 14 × `mocLampy`. Płyty i wieże czytają siatkę przez bramkę `gridLightsGate`
  (luminancja widoczności < `swiatlaProg` 0,45, jasność gaśnie płynnie do progu); w słońcu pętla nie biegnie. Belki jej nie czytają.
  KIERUNEK ŚWIATŁA (`src/data/kierunekSwiatlaSlonca.js`): światło kierunkowe z mapą cienia (`DirectSun`), kierunek belek
  (`start.js`) i obrót łuny mapy otoczenia w pionie (three obraca kierunek ODCZYTU: y = elewacja − 49°) biorą elewację z przełącznika „Światło Słońca” (49° jak dawniej / 30° /
  0° — prawdziwy kierunek w płaszczyźnie); cień ciał zawsze z prawdziwego kierunku.
  TYLKO GRA: nowy wygląd (hak, faza, zróżnicowanie, mapa „kosmos”, krok świateł własnych, emisja dnia) włącza
  `new SwiatOkretow3D({ nowyWyglad: true })` w `start.js`; dema (`dema/warp-lejek`) mają graf płyt i belek jak dawniej
  i bez cienia ciał (Core3D liczy go tylko w trybie `ustawTrybCieniCial3D`).
  PRZEŁĄCZNIKI TYMCZASOWE (F2, na żywo — `src/gra/swiatlo/`) — czekają na decyzje użytkownika: „Światło Słońca” z góry 49° /
  niżej 30° / prawdziwy kierunek (domyślnie 49° — decyzja użytkownika; rekomendacja sesji: 30°), „Kadłub” nowy / dawny,
  „Cień planet” włączony / wyłączony. Potem wpisy znikają z panelu, a przegrane warianty z kodu gry.
  Narzędzia: `gra-zrzuty.mjs --sceny cienPlanety,kadlub,odbicia,swiatlaWlasne,faza,kierunekSlonca,poswiata [--swKoszt 1
  --swTylkoKoszt 1 --swRundy N] [--query orbity=10]`; hak `__gra.swiatlo.ustaw({ cien, kadlub, kierunek, nastawy, plyty,
  swiatlaWlasne })`; test `tests/cienCial.test.mjs`;
  liczby i A/B — `docs/nowa-gra/CIEN-planet-i-swiatlo-kadluba-2026-12-14.md`.
- DUŻE LICZBY TYLKO NA CPU: wszystko z `src/3d/okretySzkielet` wisi w JEDNEJ grupie z `position` = początek fizyki
  w scenie (5–10 mln j.); dzieci (ramy okrętów, dysze, iskry) w układzie fizyki. Bufory float32 przy okręcie mają
  własny początek za graczem (dysze, iskry, kotwica płyt w locie — krok 2, reguła `naped-gry`, „DUŻE LICZBY”). three składa `matrixWorld`
  i `modelViewMatrix` w double (`highPrecision`), shadery dostają małe liczby. Nowa rzecz przy okręcie → do tej grupy,
  w układzie fizyki; nie wpisuj pozycji sceny do atrybutów ani buforów.
- Warstwa 0 (pass gry z zapisem głębi, wspólna głębia perspektywy). Płyty: `MeshStandardNode-
  Material` w świetle sceny Core3D (słońce planet z mapą cienia, otoczenie) przez hak światła kadłuba + własna
  mapa otoczenia (wyżej). `scene.environment` Core3D zostaje pusty (planety, ring, reszta). Bryły belek:
  Lambert z `SwiatOkretow3D.kierunekSlonca` (strona ustawia go co klatkę jak światło słońca planet — 2600 j. ku Słońcu,
  3000 j. w górę) × cień ciał (`swiatloBelek`).
- Cień: płyty rzucają i odbierają cień słońca (pass mapy cienia Core3D); płaszczyzny-łapacze cienia pod płaszczyzną gry
  wyłączone (`Core3D.planeShadowCatcher = false` w `start.js`) — przy prawdziwej wysokości byłyby podłogą w próżni.
- Kamery gry i cienia niezależnie odrzucają siatki poza kadrem. Kula kadłuba (`PartiePlyt.ustawKule`) obejmuje
  drgania i płyty na szkielecie, również na odciętych sekcjach. Po oderwaniu skrajnej płyty kurczy się.
  `boundingSphere` jest na siatce egzemplarza, bo geometria jest wspólna dla modelu.
- Złom w grze (`src/3d/okretySzkielet/zlom.js`) ma osobną kulę i indeks na okręt. Korzysta z tych samych
  wierzchołków, materiałów i rekordów lotu co kadłub. Rozgrzewka obejmuje obie siatki i ich cienie.
  `SwiatOkretow3D.ustawZlom` po synchronizacji macierzy sprawdza sektory 512 j. i odcinki lotu na maks. 0,35 s.
  Odbicie aktualizuje wybór danej płyty. Próg rysowania wynosi 1,5 px CSS dla obrazu i 1,5 teksela dla cienia.
  Od 16 px płyta dostaje pełny detal w granicach bufora. Po jego zapełnieniu kolejne płyty zachowują uproszczony
  obrys. Wiek i odległość od okrętu nie usuwają złomu. Obraz tylko czyta listę `wolne` i dane lotu.
  W demach bez osobnej siatki złomu kula nadal obejmuje lot. Testy `zlomOkretow`.
  Uproszczony trójkąt może łączyć narożniki różnych materiałów. W `partia.js` dane PBR są stałe na trójkąt
  (`flat`), a kolor próbkowany w pokrytej części piksela (`centroid`). Przy MSAA środek piksela bywa daleko
  poza cienkim trójkątem i ekstrapolacja emisji lamp daje kolorowe błyski. W locie znika emisja z modelu.
  Żar pęknięcia i ostry połysk wracają płynnie między 6 a 20 px rzutu przekątnej płyty. Test `cienCial`.
  Belki mają własną kulę na geometrii okrętu z pozycji węzłów i zapasu na drgania. Test `okretyKadr`.
- LOD floty (`src/gra/lod.js`, `src/3d/okretySzkielet/lod.js`) dotyczy obrazu kadłubów i maszyn.
  `SwiatOkretow3D.ustawLod` po ostatnim przesunięciu kamery dobiera siatkę każdego kadłuba z długości
  w pikselach CSS w głębi jego ramy. Progi 300, 115 i 58 px, histereza ±12%. Ta sama siatka rzuca cień.
  `PartiePlyt` zachowuje materiał, zakres puli i pozy płyt. LOD 0,5 używa atrybutów LOD 0 z osobnym
  indeksem, bez zagęszczania uszkodzonych płyt. Maska wybiera trójkąty z kolejności po naprawie,
  przed podziałem. Worker fazy zachowuje tę kolejność, po jego odpowiedzi trzeba przepisać indeks
  z nowych numerów wierzchołków. LOD 1 i 2 mają własne wierzchołki i po jednej płycie na trójkąt.
  Na wraku odwzorowanie jest przybliżone. Zmiana LOD nie dotyka danych trafień. Ruchome wieże i belki są osobne.
  F2 → „Modele floty (LOD)” (`lodFloty`) jest tymczasowe do oceny progów i jakości. Auto (−1) lub
  wymuszenie 0 / 0,5 / 1 / 2 na żywo, również w pauzie. Stan w `__gra.stats().okretyObraz[].lod`.
- LOD 0,5 z pełnych okrętów gry powstaje przez `node scripts/hullfall-lod-posredni.mjs [klucz…]`.
  Wypiek z 42 kierunków, z ochroną dział, gniazd, emisji i dużych powierzchni. Plik
  `assets/lod3d/<klucz>-lod0.5.bin` zawiera maskę i podpis indeksu. Po zmianie geometrii, reguł chowania
  broni lub naprawy trójkątów trzeba ponowić wypiek.
- Wypiek z `HULLFALL_LOD.blend` w Blenderze w tle według nagłówka `scripts/blender/hullfall_lod.py`,
  potem `node scripts/hullfall-lod.mjs [klucz…]` z katalogu gry. Pliki `assets/lod3d/<klucz>-lod{1,2}.bin`
  zawierają też główną wieżę Bellatora z pełnego modelu. Wszystkie wieże Iron Skulla mają osobne
  instancje na każdym poziomie szczegółów kadłuba (reguła `walka-3d`).
  Po zmianie geometrii pełnego modelu trzeba ponowić przypisanie trójkątów do płyt. Niezgodny podpis
  (klucz, środek masy, kolejność obiektów i materiałów) lub brak pliku daje ostrzeżenie w `stats().uwagi`
  i powrót do dokładniejszego wariantu. Testy `lodFloty` oraz `gra-zrzuty.mjs --sceny floty`.
- Mapa otoczenia przed materiałami (klucz). `SwiatOkretow3D.zglosRozgrzewke()` zgłasza płyty z cieniem,
  belki, dysze i iskry (`WARIANT_INSTANCJI`). `Core3D.warmup.flush` z `pelnaKolejka` wysyła całą fazę
  loading, czeka na GPU do 30 s i zwalnia after. Po odsłonięciu `stats().pipelineSync` = 0.
- Obraz korzysta z `DT` i `prng` (mulberry32) z `src/okrety-szkielet/stale.js`, omijając silnik belek
  w `scena.js`. Rozrzut strzału korzysta z `prng` strony.

## Znane braki (do decyzji / następnych kroków)

- Kolizji z planetami, Słońcem i płytą ringu nie ma (okręt wlatuje w kulę — linia HUD, lądowanie w budowie).

## Znane długi (zapisane przy przeglądzie kroku 1, 2026-12-13 — do zrobienia w podanych krokach)

- MGŁA ATMOSFERY ZA OKRĘTEM (atmosfera planet, 2026-12-14; reguła `planety`, § „ATMOSFERA W TRYBIE JEDNEGO ŚWIATA”):
  okręt w powłoce atmosfery dostaje mgiełkę z całej cięciwy, także z powietrza za sobą. Przycięcie całki do głębi sceny
  wymaga głębi w shaderze powłoki — w three r183 nie ma tego bez nowego passa / kopii (`viewportDepthTexture` na celu
  MSAA 4 próbek: błąd walidacji i przerwanie passa); drogi i koszt: `docs/nowa-gra/ATMOSFERA-planet-2026-12-13.md` § 6.

- ZNAKI POZA `uklad.js`: `start.js` (prędkość gry `−vy`, kąt `−yaw`, kierunek do Słońca `−(SUN.y − cam.y)` przy
  `stan.ship` i świetle belek) i `kamera.js` (`vy = −we.v[1]`, wolna kamera `f.y = −ty`) liczą przejście fizyka ↔ gra same —
  przenieść do `uklad.js`.
- PODZIAŁ KATALOGÓW: `fizykaZdalna.js` (klient kanału po stronie STRONY) leży w katalogu rdzenia, a czyste pomocniki obrazu
  (`obraz/`: naprawa trójkątów, widoczność belek, rozstaw dysz, iskry z fizyki) też — przenieść do strony / obrazu, gdy
  demo przestanie je brać stąd.
- ALOKACJE NA KLATKĘ: `kamera.js: krokKamery` (~150 B / klatkę: liczby jako argumenty
  i wyniki niewklejonych funkcji riga i rzutu — `stepCameraRig` / `springAxis`, `odlegloscWolnej`, `zakresPerspektywy`; wzór
  naprawy: bufor `Float64Array` jak w `kadrBitwy.js`), `start.js` (obiekt stanu do `hud.aktualizuj` co klatkę), `fizykaZdalna.js` (`{ ...wejscie }` przy
  każdym zamówieniu kroku),
  — zasada żelazna 7.
- `SimClock.sim` przesuwa o DT na krok fizyki tylko powłoka (`start.js`, `poKroku`), moduły nie; `beginRender` z alpha = 1.
- PRZEBICIA SZKIELETU RZADKIEGO — `node scripts/okrety-przebicia.mjs` sprawdza wszystkie modele z rejestru. W grze ma być
  0 belek nad poszyciem, 0 pod dnem i 0 wystających z wnętrza (dwie miary, te same co `sprawdz.py` przy eksporcie: mapa wysokości
  z rastrem całych komórek i odczytem round oraz wnętrze z wokseli płyt i części — łapie też belki w powietrzu pod nawisem i bokiem
  przez burtę). Generator (`.tmp/blender/fizyka-wspolne/`, `rzadki.py` + `wnetrze.py`) stawia każdą
  widoczną belkę we wnętrzu o pół jej grubości, węzły obrysu o grubość płyty + pół belki głównej od zewnętrza; wsporniki tylko
  wnętrzem. Wyjątek z nazwą: Iron Skull `czesc__dzwig-008` (wysięgnik dźwigu nad pokładem) jedzie na węzłach kadłuba z własnym
  progiem 84,6 j. modelu (pole `mocowanieZdala`, próg 80,8) — szkielet do niej nie sięga. Frachtowiec między modułami ładowni ma
  tylko kręgosłup i szyny: tam nie ma wręg. Pełny szkielet (pod przełącznikiem dema) ma przebicia dalej (Atlas 746 nad / 433 pod).
- STERY DYSZ WYPRZEDZAJĄ CIĄG: stery pilota do dysz (`okrety.js` → `poKroku(F.stery)`) to stery BIEŻĄCEJ klatki, a krok,
  do którego je dokładamy, liczył worker z wejściem sprzed ~2 kroków (wyprzedzenie kanału) — dysze zapalają się ~33 ms
  przed ciągiem. Do zdjęcia: stery kroku w pakiecie migawki (`zbierzKrok`).

## Jak sprawdzić

- Testy: `node --test tests/jedenSwiat.test.mjs` (rzut i promień kamery gry = macierze `Core3D.cameraPersp` po
  `syncCamera`, gałąź ortho bez gry, bez flagi jak dotąd, wlot, start nie za kulą), `tests/graNowa.test.mjs` (układ,
  poza zablokowana, Alt tam i z powrotem, near / far, promień strzału, akcje i stuknięcie Alt, mapa układu, HUD),
  `tests/rdzenCzysty.test.mjs` (czysty rdzeń), `tests/napedGry.test.mjs` (napęd — reguła `naped-gry`), `tests/statkiSzkielet.test.mjs` (fizyka, lustro, worker — moduły w
  `src/okrety-szkielet`).
- Przebicia szkieletu przez poszycie: `node scripts/okrety-przebicia.mjs` (dane, bez przeglądarki, kilka minut na woksele wszystkich
  okrętów, `--bez-wokseli` bez miary wnętrza, `--stara` z dawną miarą punktową). Ta sama miara pilnuje eksportu (`sprawdz.py <model> rzadki`).
- Prawdziwa strona: `node scripts/webgpu/gra-zrzuty.mjs [--out .tmp/gra] [--rozm 1600x900] [--sceny start,wolna,taran,
  ostrzal,wysokosc,zoom,jedenSwiat,szkielet,pomiar,demo]` (scena `kamera`: Alt prawdziwym klawiszem, zrzuty
  zablokowana / wolna / w trakcie powrotu / po powrocie; `zoom`: liczby głębi i migotanie) (własny Vite na wolnym porcie — nigdy 5173, Chrome bez dźwięku) → `<out>/*.png`,
  `raport.json` (katalog czyszczony z zrzutów na starcie, `scenyPrzebiegu`; pomiar: 3 s lotu + 2 s serii lekkiej broni); kod 1 przy błędzie
  strony / konsoli, pipeline'ie synchronicznym po starcie albo zepsutym demie szkieletu. Hak: `window.__gra` (`ready`,
  `error`, `stats()`, `runFrames(n)`, `taran(v, strona)`, `strzal(bron, { cel, dx, dy, kierunek })`, `strzalEkran`,
  `kamera({ tryb: 'zablokowana' | 'wolna', zoom, az, kat, przes, plynnie })`, `kameraKlatki()`, `rzutGracza()`, `ustaw({ klawisze, pauza, bron, kukly })`, `reset()`).
- Headless biegnie bez taktu (setki kl/s): czekanie na stan świata — w czasie rzeczywistym (fizyka idzie z zegarem strony),
  nie liczbą klatek.
