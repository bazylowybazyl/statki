---
paths:
  - "src/gra/interfejs/**"
  - "tests/graInterfejs.test.mjs"
  - "src/ui/radar3d/**"
  - "tests/radar3d*.test.mjs"
  - "scripts/webgpu/radar3d-*"
  - "src/gra/perf/**"
  - "tests/perfGry.test.mjs"
  - "src/3d/hologram/**"
  - "src/okrety-szkielet/wnetrznosci/strefy.js"
  - "tests/hologramOkretu.test.mjs"
  - "dema/hologram-okretu*"
  - "dema/hologram-okretu/**"
  - "scripts/webgpu/hologram-*"
---

# Interfejs nowej gry: kokpit, radar, skan X, namiar, znaczniki, celownik (krok 4 planu)

> Reguła obszaru. Plan prowadzący: `docs/PLAN-nowa-gra-3d.md` (§ 5, krok 4), audyt `docs/nowa-gra/AUDYT-interfejs-
> skaner-2026-12-13.md`, powłoka i jeden świat 3D: reguła `gra-3d`. Moduły ze starej gry: reguły `radar-cic`,
> `kontakt-czujnikow`, `mgla-wojny`, `bron-gracza`. Stan w czasie teraźniejszym; pomiary i historia — w `docs/`.

## Co gracz ma (stan 2026-12-14)

- Decyzja użytkownika 2026-12-13 (kokpit na start: „dzisiejszy, kopuła z radarem, podpięty do nowej gry”): „ok”.
- W lokalnym locie nad Planetą 21 `driveSpeed3D` w kokpicie oraz HUD biorą pełną prędkość z migawki
  `atmosfera`. Radar otrzymuje składowe styczne. Wysokość w kokpicie jest odległością od gruntu
  do środka kadłuba, a prześwit na panelu lądowania dotyczy najniższego punktu lub podpory.
- KOKPIT (dzisiejszy, `src/ui/cockpitUI.js` w shadow root `#cockpit-ui-host`) z danymi okrętu z fizyki szkieletu:
  KADŁUB (procent nośności z `ok.wnStan.kadlub`, bez wnętrzności procent płyt) i TARCZA (HP pola) na hologramie po lewej
  stronie kopuły (§ „Hologram okrętu i tarczy”) albo, z przełącznikiem „dwa łuki”, na barkach kopuły; na lewym barku
  PRĘDKOŚĆ (łuk = v / v_max trybu napędu: 700 j/s w locie
  bojowym, `hiper.vmax` w hipercruise'ie, prędkość przelotowa skoku w warpie), na prawym WYSOKOŚĆ nad płaszczyzną startu (miejsce obrotów; łuk =
  |v pion| / `PION.maks`), pod nią PION ±j/s; nad kopułą linia KURS ··· · KAMERA ZABLOKOWANA / WOLNA · CZĘŚCI n (gdy okręt jest
  w kawałkach) · HIPERCRUISE / WARP (tryb napędu kroku 2). Sloty: 1 / 2 / 3 — grupy wież kroku 3 (działa, bateria główna,
  rakiety: łuk gotowości = gotowe / żywe, grupy w RĘCE świecą; znaczek nad slotem — AUTO / RĘKA dla dział i baterii, SALWA dla
  rakiet — kierowanie ogniem, reguła `walka-3d`; bez modułu walki — broń testowa kroku 1) i X SKAN; w linii nad kopułą
  CELE n (cele wskazane, w trybie namierzania „NAMIERZANIE · CELE n”) i STABILIZACJA [L] / STABILIZACJA WYŁ. [L] (żółto)
  z „· DO PŁASZCZYZNY [Home]” w czasie powrotu (reguła `naped-gry`, „Obrót kadłuba z dysz”). Podpowiedzi obejmują 1 / 2 auto / ręka,
  3 salwa, 4 Hexlance, 5 / 6 bomby, 7 Supernova, 8 Gungnir, C + LPM cele, L stabilizacja i Home do płaszczyzny. Przy Supernovie i superbroniach Atlasa
  widnieje czas przeładowania w pełnych sekundach. `CelownikSuperbroni` rysuje w nakładce tor przebicia albo odcinek
  ze strzałką kierunku cięcia i odliczanie ładowania (gesty i osie w regule `superbronie-gry`). Reszta
  slotów starej gry ukryta. Kontrolka WARP miga w ładowaniu skoku, świeci w skoku. Karta celu (KADŁUB / TARCZA, odległość
  3D, Δz) i wyniki skanu (10 s) w prawej kolumnie POD panelem CELÓW PODRÓŻY kroku 2 (prawy górny róg — wysokość panelu
  przez `ResizeObserver` do zmiennej `--pod-napedem` hosta kokpitu). Przyciski kokpitu bez akcji w nowej grze (CIC, Stab,
  Auto, Statek, łączność, misje, pokrętło trybu) — wyszarzone; kokpit wysyła tylko X i 1 / 2 / 3 (`dispatchGameKey`).
  Mały HUD kroku 1 (`#hud`) przy kokpicie schowany (`body.z-kokpitem`); H (`body.bez-hud`) chowa cały interfejs: `#hud`,
  panel napędu, kokpit i nakładkę (`gra.html`).
- RADAR w kopule: 3D (§ „Radar 3D w kopule”); zasięg 5–60 km i orientacja przyciskami, zasięg też kółkiem nad radarem.
  Pokazuje okręty (wrogie, swoje, neutralne), maszyny, wraki (kukła w trybie wraków, skupiska części odciętych) i podkład:
  Słońce, planety, ringi, pasy. WYSOKOŚĆ KONTAKTU WZGLĘDEM WŁASNEGO OKRĘTU (mechanizm myśliwców 3D rozszerzony na okręty
  i wraki z polem `wysokosc3D`) — nóżka do dysku; liczba Δz — w podpisie pod kursorem, w karcie celu i w podpisie celu w świecie.
- SKAN X: impuls z pozycji okrętu z wysokością (fala = kula 3D), zasięg aktywny i prędkość fali z tabeli czujników
  Atlasa (`SHIP_SENSOR_PROFILES.atlas_combat`: 90 km, 60 km/s), profil `scanPulseRadius` — kontakt wykryty w chwili
  dotarcia fali: ramka zaciska się na kadłubie, podpis „T07 · NAZWA / km · m/s · SZKIELET %”, malowanie na radarze
  (`pingSerial`), lista skanu w kokpicie. Fala w świecie: koło na wysokości IMPULSU (nie jedzie w pionie za okrętem) —
  łamana z rzutów kamery.
- NAMIAR: T — cel pod kursorem, bez niego najbliższy wróg (potem neutralni, wraki na końcu); T na celu — zwolnienie;
  Tab — następny kontakt w zasięgu namiaru (`lockRange` 75 km); klik w ślad radaru / wiersz listy — namiar; namiar spada
  przy celu martwym albo > 1,15 × zasięg. Cel: pierścień namiaru przy celu i podpis „CEL · NAZWA · km · Δz” (bez ramek),
  poza kadrem — grot przy krawędzi (w wolnej kamerze cel za kamerą — grot odwrócony).
- ZNACZNIKI W ŚWIECIE (oba tryby kamery, rzut Z WYSOKOŚCIĄ): kwadraty IFF (`iffMarkers.js`: wróg czerwony, neutralny
  niebieski; bez gracza, wraków, części i celu), znaczniki krawędzi wrogów poza kadrem (`contactMarkers.js`, nad kopułą).
- CELOWNIK (`drawWeaponReticle`) w PUNKCIE CELOWANIA kroku 3: punkt SCENY z haka `window.__gra.walka.punktCelowania`
  (`{ scena: [X, Y, Z] }`; przejściowo też `{ fizyka: [x, y, z] }` + początek `ctx.u` — `punktCelowaniaSceny`, `widok.js`)
  rzutowany `rzutNaEkran`; BEZ HAKA KROKU 3 CELOWNIKA NIE MA (i zostaje kursor strony). Krzyż, odległość 3D punktu od
  okrętu, pod spodem grupa w ręku i cel; ZIMNY (broń zablokowana w rdzeniu) w ładowaniu skoku, w skoku i w hipercruise'ie
  (`stanNapedu.zimna`). Pierścień wież grupy w ręku — gdy moduł walki poda `celownik.wieze` (krok 3 dziś nie podaje).
  Kursor systemowy nad kanwą gry schowany, gdy celownik się rysuje. KIEROWANIE OGNIEM (reguła `walka-3d`): podpis broni nad
  celownikiem = grupy w RĘCE („BATERIA GŁÓWNA”, „DZIAŁA + BATERIA GŁÓWNA”), „POZA ZASIĘGIEM” — z największego zasięgu grup
  w ręce; w TRYBIE NAMIERZANIA (lewy Ctrl / C) klamry wokół celownika i podpis „NAMIERZANIE · LPM — WSKAŻ / ZDEJMIJ CEL”;
  pod celownikiem napis modułu walki ~1,8 s (salwa: „SALWA: n WYRZUTNI → k CELE”, „RAKIETY: BRAK CELÓW W ZASIĘGU”, przełączenie
  AUTO / RĘKA). CELE WSKAZANE (`walka.obrazCelow()` — lista id w kolejności, namiar T / Tab pierwszy): w kadrze bursztynowe
  klamry wokół kadłuba z numerem kolejności, poza kadrem grot przy krawędzi z numerem; cel namierzony ma swój pierścień
  i grot — dostaje tylko numer (`rysujWskazane`, `rysujTrybCelow` w `nakladka.js`; licznik `nakladka.wskazane` /
  `wskazaneKraw` / `namierzanie` / `komunikat` w `stan()`). Obie grupy na AUTO (żadna w ręce) — podpis celownika „AUTO”
  (`walka.autoBezReki`). Hak interfejsu dla walki: `namiarOkret()` (id okrętu świata pod namiarem, −1), `namiarOkretObj()`
  (okręt lustra), `zasiegNamiaru()`. ZASIĘG NAMIARU pokrywa broń: max(`lockRange` czujników, 1,1 × największy zasięg broni
  gracza po mnożniku — `ustawZasiegBroniNamiaru` z `walka.zasiegMaks()` co krok, `namierzanie.js`). Zasada użytkownika (pamięć `cursor-central-hud`): kursor = centrum informacji,
  bez ramek.
- NAMIERZANIE CIAŁ KURSOREM (prośba użytkownika 2026-12-14: „ciężko mi podróżować, bo nie mam jak wyznaczyć trasy —
  daj mi możliwość »namierzania« planety — jak przytrzymam na niej celownik, niech się »naładuje«, planeta oznaczy i mogę
  ją wtedy prawy klik — warp-to”; „i obieram ją jako cel i mogę warpować”) — `namiarCial.js` (czysty), rysunek w
  `nakladka.js`, klej w `modul.js` (`krokCial`, hak `wskaznik`):
  - CELE = lista celów podróży kroku 2 (`naped.celeSwiata()`: planety, „Start (kukły)”, „Pas asteroid” — punkt, do którego
    poleci TRAVEL TO). Trafienie: promień kamery (`promienEkranu`) w kulę ciała ALBO kursor w promieniu ekranowym wokół rzutu
    środka (min. 28 px CSS — kropki); kilka — najbliższy kursorowi; OKRĘT POD KURSOREM MA PIERWSZEŃSTWO (namiar T bez zmian);
    kursor poza kanwą (nad kokpitem / kartą celu — DOM nad kanwą), w strefie kopuły i w prostokątach paneli (napęd, karta
    celu, wyniki skanu, przyciski i otwarte panele przełączników F2 i flot G — `ResizeObserver`, nie co klatkę; panel przełączników
    startuje po interfejsie, więc jego elementy moduł znajduje w klatce ~10 Hz) niczego nie ładuje. ŁADOWANIE STOI przy
    wciśniętym LPM (ogień), ŚPM i PPM z przeciągnięciem > 6 px (obrót / przesuw kamery) — `ladowanieWstrzymane`:
    strzelanie obok planety nie zmienia celu podróży (prośba prowadzącego 2026-12-14).
  - Przytrzymanie kursora przez ~0,7 s (`NAMIAR_CIAL.czasLadowania`) wypełnia pasek pod nazwą dużej planety albo pierścień
    przy małym celu lub grocie. Po zejściu kursora ładunek gaśnie w 0,3 s (powrót przed zgaśnięciem wznawia od tego miejsca).
    Ciało trzymane ma szerszy chwyt (× 1,25 + 10 px —
    drganie ręki). Naładowane → WYBRANY CEL PODRÓŻY kroku 2 (`naped.wybierz` — ten sam wybór co N / B: panel podświetla
    wiersz; N / B przenoszą oznaczenie). OZNACZENIE = wybrany cel napędu (jedno źródło prawdy) — także Mars wybrany na starcie.
  - `rzutujCiala` wyznacza elipsę z promieni stycznych do kuli. `x, y` to środek tarczy na ekranie, przesunięty
    względem rzutu środka kuli poza osią kamery. `rp` i `rpDluga` to półosie, `kat` to kierunek dłuższej. Od 32 px dłuższej
    półosi cztery krótkie łuki leżą na zewnątrz tarczy. Gdy kula przecina płaszczyznę oka, zostaje sam podpis.
    Mały cel ma pierścień z narożnikami. Podpis „NAZWA · odległość” bierze dystans z panelu napędu, „· LOT” oznacza podróż.
    Pod kursorem dochodzi „PPM — LEĆ”, przy dużej tarczy w wierszu nazwy. Gdy panel zajmuje miejsce nad tarczą, podpis
    może trafić pod nią. Przy widocznym wycinku z boku podpis trzyma się wysokości celu. Poza kadrem lub za kamerą
    cel ma grot przy krawędzi. Tylko rdzeń zna szacowany czas podróży, więc HUD go nie pokazuje.
  - CIAŁA POZA KADREM (kamera zablokowana patrzy 40° w dół — dalekich planet w kadrze nie ma, tylko Ziemia przy starcie):
    mały grot z nazwą przy krawędzi w stronę ciała (`punktKrawedzi`, `NAMIAR_CIAL.krawedz`); GROT TEŻ SIĘ ŁADUJE I KLIKA —
    tak namierza się planety w stanie zablokowanym. Ciała małe w kadrze (promień < 10 px) — kropka + mała nazwa
    (`NAMIAR_CIAL.etykiety`: 'stale' albo 'przyKursorze'); etykiety nie nachodzą na siebie (pomijane), nie wchodzą na kopułę ani
    panele (przycięcie nakładki).
  - LOT: PPM KLIK (wciśnięcie i puszczenie bez ruchu > 6 px, < 300 ms) na OZNACZONYM ciele (albo jego grocie) = TRAVEL TO
    (`naped.lecDoWybranego` — jak Enter, ale trwającej podróży nie przerywa; przerwanie zostaje pod Enter / CapsLock).
    PPM z przeciągnięciem w stanie wolnym — obrót kamery (zdarzeń moduł nie zużywa). PPM na ciele nieoznaczonym — nic.
  - PRZEŁĄCZNIKI W GRZE (panel F2, tryb `naZywo`; definicje `PRZELACZNIKI_NAMIARU` w `namiarCial.js`, rejestracja
    w `start` modułu, wartość → `NAMIAR_CIAL` przez `ustawNastaweNamiaru`): „Namierzanie planet: czas ładowania”
    (`namiarCzas`: krótki 0,4 s / zwykły 0,7 s / długi 1,2 s — dłuższy, gdy kursor zostawiony na tarczy Ziemi sam
    przestawia cel), „Etykiety planet” (`namiarEtykiety`: stałe / przy kursorze), „Groty planet przy krawędzi”
    (`namiarGroty`: włączone / wyłączone). Hak `nastawy(o)` zostaje dla narzędzi (bez zapisu — np. 3 s w scenie „w połowie”).
    Groty i etykiety ciał są przycięte strefami paneli (także duży grot celu podróży poza kadrem — przycięcie bez kopuły).
- Klawisze: X skan, T namiar, Tab następny cel. Układ deweloperski (decyzja prowadzącego 2026-12-14): F4 taran pokazowy,
  F6 dodaj kukłę (krok 3), F7 broń testowa ↔ wieże (krok 3), F8 kukły działające ↔ wraki, F9 okręty od nowa, F10 usuń
  ostatnio dodany (krok 3); przeglądarka nie dostaje F4 / F6–F10 (`KODY_BEZ_DOMYSLNEJ`); F5 zostaje PRZEŁADOWANIEM STRONY
  (użytkownik odświeża nim grę), F11 / F12 — przeglądarce.

- CZYTELNOŚĆ NA JASNYM TLE (prośba prowadzącego 2026-12-14, po nowym Słońcu z blaskiem): interfejs ma być czytelny
  i na czarnym niebie, i na białej tarczy Słońca / jasnej stronie planety — BEZ przygaszania obrazu pod interfejsem i bez
  zmiany układu. Zasada: każdy napis bez podkładu ma pełny ciemny obrys, każda jasna kreska / grot / pierścień — ciemną
  obwódkę pod spodem; przygaszenie (alfa) gasi tylko wypełnienie, nie obrys. DOM kokpitu: zmienna `--obrys` w `CSS_GRY`
  (`kokpit.js` — osiem przesunięć o `max(1px, 1,1 · --u)` + miękki cień; dziennik, strefa, odczyty łuków, sloty, podpowiedzi,
  linia kursu; przygaszenie spokoju 0,72 / 0,78 zamiast 0,45 / 0,5). Kanwa: `napis` i `kreskaZObwodka` w `nakladka.js`
  (`OBRYS_TEKSTU`, `OBRYS_LINII`), kwadraty IFF z obwódką 0,85, wspólne `drawTargetingLockRing`, `drawWeaponReticle`,
  `drawRadarText` (obrys = min(0,92; 1,7 · alfa)) i groty `contactMarkers`. Nowy napis albo kreska w interfejsie — tak samo.
  Sprawdzenie: scena `czytelnosc` narzędzia (`21-czytelnosc-<tło>.png`: czarne niebo, jasna Ziemia, Słońce z Ziemi
  i z Merkurego; nowe Słońce z mocnym blaskiem przez hak `__gra.slonce`, gdy jest) w 1600 × 900 i 5120 × 1440.

- UKŁAD NAPISÓW NAKŁADKI (zgłoszenie użytkownika 2026-12-14: podpis celownika broni i podpis celu rysowały się jeden
  na drugim): każdy napis klatki zajmuje prostokąt (`umiesc` / `napisW` w `nakladka.js`; szerokość z liczby znaków × 0,6 em,
  bez `measureText`), następny szuka wolnego miejsca przesunięciem o wiersz (najpierw w swoją stronę, potem w przeciwną)
  albo — etykiety ciał i małe groty — jest pomijany; napis zostaje w kadrze w poziomie i w pionie. Na starcie klatki zajęte
  są kopuła kokpitu i prostokąty paneli. Pierwszeństwo: pole celownika (krzyż i pierścień) i podpis broni NAD celownikiem →
  podpis celu POD pierścieniem namiaru albo napis grota celu poza kadrem → podpisy skanu X (`scanOverlay` omija zajęte
  prostokąty przez `view.blockedRects` i sam zajmuje miejsce przez haki widoku `wolneNapis` / `zajmijNapis`; pas podpisu
  kontaktu = 4 prostokąty „⟋ …”) → ciała → groty ciał. Punkt celowania w pierścieniu namiaru (kursor na celu) = JEDEN wiersz
  pod pierścieniem „BATERIA GŁÓWNA · CEL BELLATOR · 1,71 km · Δz +393” w skali celownika (≥ 11 px); HISTEREZA: wejście
  przy r, wyjście przy r + 8 (kursor na brzegu pierścienia nie miga). Napis przesunięty PAMIĘTA swój wiersz z poprzedniej
  klatki (`pam`), dopóki tam wolno. Nowy napis nakładki — przez `napisW`, nie wprost `fillText`.
  CICHA STREFA (`cicha: true` w prostokącie strefy — tablica rozjazdu i napis przejazdu toru): podpis i grot ciała, który by na nią
  wypadł, znika zamiast się przesuwać (`wCichej`); cel broni i skan omijają ją jak zwykły panel.
- „POZA ZASIĘGIEM” = POCISK NIE DOLECI DO KADŁUBA CELU: (odległość 3D środek okrętu gracza – środek celu) − promień celu
  (połowa dłuższego wymiaru obrysu) > `zasieg` grupy w ręku; bez celu pod kursorem — odległość do punktu celowania.
  `zasieg` tylko z pola wpisu `walka.grupy()` (moduł walki: po mnożniku zasięgu, najmniejszy z żywych wież grupy; rakiety —
  zasięg odpalenia, lot sięga dalej — ta sama zasada); bez pola nic — interfejs nie liczy zasięgu z tabeli broni. Dopisek
  „· POZA ZASIĘGIEM” i barwa `KOLOR_POZA` (podpis, pierścień namiaru, grot celu poza kadrem); w ładowaniu skoku, skoku
  i hipercruise'ie (broń zimna) — nie.
- Hak `interfejs.napisy()` (prostokąty klatki); scena `napisy` narzędzia sprawdza parami brak części wspólnej (pola
  celownika / kokpitu / paneli między sobą i pas skanu wobec wcześniejszych — pominięte): kursor na celu i obok w obu
  kamerach (po skanie X), cel przy krawędzi, cel z Marsem w linii, cel poza zasięgiem (gdy hak walki podaje `zasieg`).

## Pliki i rytm

- Czyste (bez three, obrazu, DOM i okna — STRAŻNIK w `tests/graInterfejs.test.mjs` przechodzi CAŁY graf importów; znane
  wyjątki ze starych modułów z dokładną liczbą wystąpień i powodem: `radarConfig.js` — `window.RadarTune` za `typeof window`,
  `sensorSystem.js` — `window.ship` i drony zwiadu za `typeof window`, `fogOfWar.js` — opcja mgły za `typeof localStorage`;
  docelowo część do rdzenia / workera):
  - `encje.js` — lustro fizyki → ENCJE INTERFEJSU w kształcie starej gry (kontrakt audytu § 2.1 + `z`): układ GRY (y w dół),
    wysokość z (scena), `wys` (nad płaszczyzną startu), prędkość, kąt, długość / szerokość z obrysu, strona z
    `STRONA_MODELU` przy braku strony z rdzenia, kadłub (`hp` / `maxHp` = `hull.val` / `hull.max`, minimum 1% do śmierci),
    osobne liczniki belek i płyt, części, profil czujników
    z `SHIP_SENSOR_PROFILES` wg klasy rejestru. Obiekty TRWAŁE (radar, skan i namiar trzymają referencje). Czyta tylko pola
    niesione migawką (`daneOkretu`). TOŻSAMOŚĆ: encja należy do OKRĘTU LUSTRA (obiekt `fiz.okrety[i]`, id `okret-<ok.id>`),
    nie do miejsca na liście — okręt dodany w biegu (F6) dostaje nową encję, usunięty (F10) i stare obiekty po resecie (F9)
    → `dead = true` (namiar spada, ślady gasną, wyniki skanu znikają) i encja nigdy nie wraca; gracz nieobecny w odczycie →
    `sw.gracz = null`. Części: migawka niesie tylko znacznik węzła odciętego (`czescWezla`, bez numeru ciała) — skupiska
    węzłów w siatce 220 j. → wpis „części” (wrak radaru), ~10 Hz, przypięty do okrętu i miejsca (nowe skupisko bierze wpis
    najbliższego z poprzedniego przeliczenia do 1500 j.; klucz `<model>:czesc-<n>` stały — ślad radaru nie skacze).
  - `widok.js` — jeden `view` HUD-u: JEDNA KAMERA PERSPEKTYWY (stan zablokowany i wolny), rzut i promień wyłącznie przez
    czyste funkcje kamery gry `rzutNaEkran(t.cam, X, Y, Z)` / `promienEkranu(t.cam, px, py)` (`src/gra/kamera.js`, kontrakt
    `t.cam` — nagłówek `src/gra/moduly.js`): `project(x, y, out, z)` (gra → scena (x, −y, z); `depth` = głębia wzdłuż osi
    widoku, ≤ 0 za kamerą — wtedy surowy, odbity rzut: znaczniki krawędzi i grot celu odbijają go z powrotem i wskazują
    prawdziwą stronę), `projectScene(X, Y, Z, out)`, `screenToWorld(sx, sy, out, z)` (promień ∩ płaszczyzna na wysokości z),
    `screenAngle`, `circle` (zawsze null — koła łamaną z rzutów), `skalaPrzy`, `poseOf`; `punktCelowaniaSceny`.
    Wywołania modułów starej gry bez z — `zDomyslne` = wysokość okrętu gracza. Nowy znacznik w świecie — przez ten `view`,
    nie własnym rzutem.
  - `radar.js` — `env` radaru (`radarFeed.collect`; podkład osobno — `terenRadaru.js`), krok czujników `SensorSystem` (MGŁA WYŁĄCZONA —
    post mgły nie działa na ścieżce jednego świata; świadomość w kole 18 km dla znaczników krawędzi).
  - `skaner.js` — logika skanu X wyjęta ze starego `index.html` (tag `checkpoint-stara-gra-2026-12-13`, ~26434–26900),
    bez frakcji, dźwięku i globali; `impuls`, `krokSkanera(czas, naOdkrycie)`.
  - `namierzanie.js` — namiar (T, Tab, pilnowanie, encja pod kursorem z rzutu z wysokością).
  - `namiarCial.js` — namierzanie ciał kursorem: rzut celów podróży, kandydat pod kursorem (z wykluczeniami — okręt,
    panele, poza kanwą), punkt grota przy krawędzi, ładowanie i zanik, PPM klik kontra przeciągnięcie; nastawy `NAMIAR_CIAL`.
  - `czujka.js` — NIEWPIĘTY (runda „czujka w perspektywie”): adaptery obrazu czujników, ciała błony, kierunek struny.
  - `kokpitDane.js` — wejście `CockpitUI.update` z encji gracza i ADAPTERY kroków 2 i 3: `stanNapedu` (migawka automatu
    napędu `naped.stan()` — `tryb`, `warp.state`, `hiper.vmax`, `podroz.cel` w układzie fizyki → v_max łuku, kontrolka
    WARP, celownik zimny, punkt celu podróży na radarze) i `stanWalki` (`walka.grupy()` — grupa 1 / 2 / 3 → slot, gotowe /
    żywe, w ręku). Obiekty trwałe, napisy budowane tylko przy zmianie (rytm 30 Hz bez alokacji).
- Encja okrętu wskazuje na `shipPower` i `engineIgn` z lustra. Przycisk pod prędkością wysyła Minus, pole napędu pokazuje fazę zasilania lub zapłonu. Skan X wymaga okrętu w PRACY. Czujniki bierne i sygnatura reagują na zasilanie (reguła `zasilanie-okretu`).
- Strona (DOM / kanwa): `kokpit.js` (`KokpitGry` — podklasa `CockpitUI`: bez słuchacza Alt, wybór / namiar / opis celu
  przez haki zamiast `window.CockpitBridge`, odczyty i sloty nowej gry), `nakladka.js` (kanwa `#interfejs-nakladka`:
  skan X, IFF, cel, znaczniki krawędzi, celownik), `hologram.js` i `kokpitHologram.js` (hologram okrętu), `modul.js` (klej,
  haki `src/gra/moduly.js`), `akcje.js`.
- Rytm: skan, namiar i czujniki — `poKrokuFizyki` (czas fizyki 60 Hz, stoi w pauzie — zegar nakładki skanu też);
  ENCJE (pozy) — `poKamerze` co klatkę obrazu (poza obrazu tej klatki: `okr3d.obrazy[i].rama`, części ~10 Hz), nakładka —
  `poRenderze` co klatkę; radar 10 Hz (od razu po impulsie i zmianie zasięgu), kokpit 30 Hz (z nim `walka.grupy()`),
  napęd — co klatkę (migawka z lustra, adapter bez alokacji). Bez alokacji w klatce (obiekty wejścia trwałe, napisy
  nakładki z pamięci — budowane przy zmianie odległości / Δz / nazwy).
- WARUNEK PRZED KROKIEM 5 (przyjęte przez prowadzącego 2026-12-14): skan, namiar i `SensorSystem` liczą się dziś na
  STRONIE z póz obrazu (`ob.rama`) — wystarcza do HUD-u. Zanim AI albo broń sięgnie po namiar lub wykrycie, ta logika
  przechodzi do RDZENIA na pozy kroku fizyki (worker, rozkazy / migawka); moduły czyste są pod to gotowe (strażnik).
- Stan modułów kroków 2 / 3 (opcjonalny, brak nie psuje): `window.__gra.naped.stan()` → migawka automatu napędu
  (`src/okrety-szkielet/naped/automat.js`, `migawka()`; reguła `naped-gry`), `window.__gra.walka.grupy()` i
  `.punktCelowania()` (reguła `walka-3d`). Zmiana kształtu tam = zmiana adaptera w `kokpitDane.js` / `widok.js`
  i testu `graInterfejs` („prawdziwy kształt migawki napędu kroku 2 i grup broni kroku 3”). Brakuje: punkt celu podróży
  WYBRANEGO (bez podróży) — migawka niesie `cel: { id, nazwa }` bez `x, y` (radar pokazuje punkt dopiero w podróży).

## Zmiany we wspólnych modułach (małe, bez zmiany starej semantyki)

- `cockpitUI.js`: strona bez `#main-menu` — kokpit widoczny (dawniej brak elementu = menu „widoczne” = kokpit ukryty).
- `radarFeed.js` / `radarTracker.js` / `radarDisplay.js`: encja z `wysokosc3D === true` niesie z na radar jak myśliwiec;
  `feed.own.z` = wysokość własnego okrętu z tym polem (inaczej 0); grot wysokości dla okrętów i wraków — względem
  `own.z` (stare okręty z = 0 → bez grota, wzorzec `fighterHud3D` bez zmian).
- `iffMarkers.js`: drugi punkt rzutu (bok kwadratu) na wysokości celu (`z`), jak środek — kwadrat nie rośnie z Δz.
- `contactMarkers.js`: `layout.project` (rzut z wysokością, za kamerą — kierunek odwrócony), `layout.npcs`,
  `layout.tracks` zamiast `window.worldToScreen*`, `window.npcs`, `window.cockpitUI` (bez nich — jak dawniej).
- `sensorSystem.js`: `window.SpotterDroneSystem` za `typeof window` (krok czujników w Node).
- `cockpitRadar.js`: krok śledzenia bez rysunku — `step(feed, now)` (z `render`), napis przycisku orientacji — `orientLabel`;
  `cockpitUI.js`: klik w ślad — `selectRadarTrack(track)` (wspólny dla tarczy 2D i radaru 3D).

## Globale okna

- Zostają (ustawia je `CockpitUI.init` starej gry): `window.CockpitUI`, `window.cockpitUI`. Nowych globali moduł nie
  dokłada; hak narzędzi `window.__gra.interfejs` (`stan()`, `skan()`, `namierz(klucz)`, `nastepny()`, `rzut(klucz)`,
  `mysz(x, y)`, `kokpit(wł)`, `zasiegRadaru(r)`, `ppm(wł)`, `rzutCiala(id)`, `nastawy(o)` (pola `NAMIAR_CIAL`); `namierz` przyjmuje też liczbę — id okrętu
  świata; `stan()` niesie stan adapterów napędu i walki, linię kokpitu, namiar z id i `ciala` — kandydat, ładunek, wybrany,
  rzuty z grotami, liczba PPM → lot).

## Radar 3D w kopule (prośba 2026-12-21, wybór użytkownika 2026-12-22)

- Słowa użytkownika: „radar 3d na srodku zamiast tego starego 2d - proste a sktuteczne. […] bedzie mozna na nim wykryc
  smugglera i go namierzyc.”; z dwóch wariantów — „Zostaje A” (porównanie, liczby i drugi wariant:
  `docs/nowa-gra/RADAR-3D-2026-12-22.md`). Tarczy 2D w kopule nowej gry nie ma, ale jej moduły `src/ui/radar/` zostają:
  zbieranie (`radarFeed`), śledzenie (`radarTracker`), zasięg i symbole są wspólne, a samą tarczę rysuje `dema/radar-taktyczny.html`.
- OBRAZ „dysk z nóżkami”: pochylony dysk na wysokości własnego okrętu, nachylenie stałe (`DYSK` w `rzut.js`). Kontakt =
  symbol strony, pionowa nóżka i stopa na dysku; nad płaszczyzną nóżka pełna, pod nią przerywana i ciemniejsza. Skala
  wysokości logarytmiczna (`scisnijWysokosc`: ±60 j. = 0,22 najdłuższej nóżki, ±1000 j. = 0,72, od ±4000 j. pełna).
  - TŁUM: od 24 neutralnych w zasięgu ich symbole maleją, od ~42 są kropkami bez nóżek (`TLUM` w `obraz.js`); wróg,
    swój, namierzony i cel misji mają pełny rysunek. Nóżek nie mają myśliwce, rakiety i drony, a śladów i wektorów
    prędkości nie ma nikt (użytkownik: „przy dużych walkach robi się za dużo kresek”). Neutralni rysują się POD własnym
    okrętem — strumień statków w kanale ringu nie zasłania środka.
  - Odświeżony ślad (wiązka co 2,4 s, skan) dojeżdża na nowe miejsce w 0,12 s, zamiast przeskakiwać; lot po prostej bez opóźnienia.
  - NAPISY (kursor, cel misji, grot na skraju) szukają wśród ośmiu miejsc wokół symbolu tego, które najmniej zasłania
    (`uklad.js`, wagi — `zaslania` w `obraz.js`); nowy napis — tą samą drogą, nie w stałym miejscu. Opisy okręgów
    przechodzą na lewą stronę dysku, gdy z prawej stoi litera N (kurs 270° — start w kanale ringu Terra Novy).
  - Podkład i fala skanu są przycinane do dysku rachunkiem (`koloWDysku`), nie `clip`: planeta bywa 12 razy większa od zasięgu.
- PLIKI: `src/ui/radar3d/` — `wejscie.js` (czysty: wejście `we`, kadr, układy i ZASADY OBRAZU — nagłówek), `widok.js`
  (`RadarKokpitu`, podklasa `CockpitRadar`: krok śledzenia z kokpitu ~30 Hz, `klatka()` co klatkę gry), `obraz.js` z `rzut.js`,
  `dysk.js`, `podklad.js`, `uklad.js`, `napisy.js` (nazwa · km · Δz), `plotno.js` (DOM: płótno 236 × 130 u na widocznej części
  kopuły, mysz); klej gry `src/gra/interfejs/radar3d.js`, podkład `terenRadaru.js` (Słońce, planety, Planeta 21, ringi „Halo”,
  ring Terra Novy z kanałem, pasy). Canvas 2D: bez drugiej kanwy WebGL / WebGPU i bez pipeline'ów. Obraz czyta tylko `we`;
  nowe dane = pole w `utworzWejscie` i jego wypełnienie w `widok.js`.
- MYSZ: klik = namiar (`cockpitUI.selectRadarTrack`, ta sama droga co ślad tarczy 2D), kółko = zasięg; kursor nad radarem nie strzela.
- RYTM: rysunek tylko po kroku śledzenia, przy obrocie widoku > 1/4 px na obwodzie i ruchu kursora — obrót kamery płynny
  przy każdym FPS, dane dalej ~10 Hz. H (`bez-hud`) wstrzymuje rysunek.
- ORIENTACJA: KAMERA (domyślna — prawo ekranu gry = prawo radaru, z `t.cam.prawo`, więc także przy kamerze za rufą w
  ringu i w wolnej) → H-UP → N-UP; zapis `hullfall.radar3d.orientacja`.
- CELE FABUŁY: `ctx.celeFabuly` — Map klucz → `{ okret: id okrętu świata | entity: encja albo punkt { x, y, z } w układzie
  gry, label }`. Radar pokazuje je własnym znakiem (także poza zasięgiem), a okręt z listy śledzi stale. Misja tylko
  dopisuje i usuwa wpisy.
- SPRAWDZANIE: `node --test tests/radar3d.test.mjs tests/radar3dObraz.test.mjs`; podgląd bez gry (kilka sekund, te same sceny co
  testy) `node scripts/webgpu/radar3d-podglad.mjs [--sceny …] [--koszt 1]`; w grze `node scripts/webgpu/radar3d-gra.mjs
  [--rozm 5120x1440] [--start terra-nova]` (klik = namiar, skan X, kółko, orientacja, strony radaru = strony ekranu, tłum
  140 kontaktów, koszt rysunku; z `--klatka 1` — dopłata do całej klatki gry, na przemian z radarem zatrzymanym); hak
  `__gra.interfejs.radar3d` (`stan()`, `wskazania()`, `orientacja(o)`). Start przy ringu Terra Novy wymaga modeli budynków
  spoza gita (`dema/budynki-miasta/tn2` i sąsiednie): w osobnym drzewie roboczym KOPIA, nie dowiązanie katalogu.

## Czego nie ma / co nie działa

- MGŁA WOJNY wyłączona (post mgły i wzrok liczą się z płaszczyzny; ścieżka jednego świata — reguła `gra-3d`).
- CZUJKA / GRANICE / KONTAKTY niewpięte (sekcja niżej): PPM w stanie zablokowanym nic nie robi, w wolnym obraca kamerę.
- Panele na żądanie kokpitu (Alt starej gry: pełny radar, overview, rezerwa) — Alt należy do kamery / trybu dowodzenia;
  pełny radar 360° i lista kontaktów wrócą z trybem dowodzenia.
- Sylwetka okrętu nad szyną broni (`turretPanel`), kompas łuków, mapa CIC, łączność, dziennik, tablet stacji — bez danych.
- Sprite'y PNG starej gry w karcie celu (portret) — ikony do podmiany na rzuty modeli (pytanie audytu 6).

## Czujka, granice wykrycia, kontakty — niewpięte do rundy perspektywy

- Obraz czujki `src/3d/czujniki/` (reguła `kontakt-czujnikow`) rysuje się tylko kamerą ortograficzną, a gra ma JEDNĄ kamerę
  perspektywy (decyzja użytkownika 2026-12-13; stan zablokowany ma być PPM = czujka, wolny — PPM = obrót). Do rundy „czujka
  w perspektywie” moduł interfejsu NIE importuje `czujniki3D.js` / `czujkaView.js` / `sensorPicture.js`: zero wpisów
  rozgrzewki, kroku `Core3D.fx` i pipeline'ów czujki w grze; PPM w stanie zablokowanym nic nie robi (żadnego pustego
  efektu). Scena `czujka` narzędzia pilnuje: kamera stoi, moduły obrazu czujki poza grafem strony.
- Gotowe i niezależne od kamery (`czujka.js`, test `graInterfejs`): adaptery `createSensorPicture` na encjach
  (13 — strony z `encje.js`, czujniki z tabeli, ślad z klasy, osłona otwarta, identyfikacja zawsze — mgła wyłączona, ciąg
  gracza ze sterów), ciała błony z kul świata (`cialaCzujki`), kierunek struny z promienia kamery (`kierunekCzujki`).
  Przy wpięciu: krok `updateSensorPicture` w rytmie fizyki (`poKrokuFizyki`, impuls X zdradza gracza —
  `noteSensorPicturePing`), widok `czujkaView.js` i `Czujniki.submit` w haku `poKamerze`.
- PLAN CZUJKI W PERSPEKTYWIE (osobna runda — rozpoznanie 2026-12-13; trzy moduły TSL `src/3d/czujniki/` ~1,5 tys. linii +
  pass Core3D):
  1. Core3D: warstwa NAKŁADKI (`_renderOverlayLayer`) rysuje się dziś kamerą ortho i jest wyłączona przy
     `freePerspective` — włączyć ją dla perspektywy (kwady pełnoekranowe, kamera bez znaczenia dla pozycji, ale typ
     kamery jest w kluczu pipeline'u → wpis rozgrzewki z kamerą perspektywy); to samo DIST (refrakcja błony i tafli).
  2. Shadery: zamiast `planePx(screenCoordinate)` (px płaszczyzny ortho) punkt płaszczyzny GRY NA WYSOKOŚCI OKRĘTU pod
     pikselem — promień kamery ∩ płaszczyzna z = zOkrętu (wzór: post mgły `fogOfWarPost.js`, `fogRelPoint`: przecięcie ze
     znakiem wysokości oka, łagodne wygaszenie przy promieniu ślizgającym się po płaszczyźnie `FOG_PERSP_GRAZE`, niebo
     bez nakładki); współrzędne względem okrętu (małe liczby we float32), uniform: oko względem okrętu, baza kamery,
     tg(FOV/2), wymiary bufora.
  3. Jednostki: dziś bloki niosą środki i promienie w px bufora (`_toBuf`, × `zoomBuf`) — przejść na j. świata względem
     okrętu; szerokości kresek, pasy liczenia i wzory „w px” przeliczać lokalną skalą px / j. z pochodnej punktu
     płaszczyzny (`fwidth` PRZED gałęziami — pułapka 15) albo z głębokości; wzory zakotwiczone w świecie (oktawy zoomu
     `zoomOctaves`) — oktawa z lokalnej skali, nie z zoomu kamery.
  4. Odrzucanie CPU (`ringInView`, kontakty poza kadrem) — z rzutu perspektywy (punkty koła / pudła kontaktu), nie z
     prostokąta płaszczyzny.
  5. Wysokość: płaszczyzna na z okrętu (dawne przesunięcie ortho `naPlaszczyzne` usunięte 2026-12-14); kontakty na swoim z —
     ich środek z rzutu 3D albo z punktu płaszczyzny pod nimi (do decyzji przy obrazie: koło granicy leży na płaszczyźnie).
  6. Sprawdzanie: WGSL w Node (`tests/kontaktyCzujnikow.test.mjs` — bez `pow`, stałe nazwy bloków, czas budowy), scena
     `czujka` w `gra-zrzuty.mjs` w stanie zablokowanym i wolnym, 0 pipeline'ów synchronicznych, koszt GPU przy 5120 × 1440.

## Hologram okrętu i tarczy (przełącznik F2, wybór użytkownika 2026-12-22)

- Słowa użytkownika: „mysle zeby pasek HP oraz SHIELD zastąpic wizualizacja - model 3d statku pokazujacy uszkodzenia oraz
  model 3d tarczy”; z czterech propozycji dema wybrał „Jeden hologram”: okręt gracza w powłoce tarczy po lewej stronie
  kopuły, łuki KADŁUB / TARCZA leżą pod nim jako podstawa, obie liczby stoją pod spodem, a kopuła jest bez tych dwóch łuków.
- PRZEŁĄCZNIK „Kadłub i tarcza w kokpicie” (`hologramOkretu`, `naZywo`): hologram okrętu (domyślnie) / dwa łuki. TYMCZASOWY:
  czeka na ocenę użytkownika, czy hologram zostaje — wtedy łuki KADŁUB / TARCZA i ich odczyty na barkach znikają z kodu gry.
- CO ZNACZY OBRAZ
  - KADŁUB: barwa płyty (stal → bursztyn → czerwień) = zużycie nośności w jej miejscu, czyli wzór liczby KADŁUB policzony
    osobno w 9 × 3 strefach, albo ubytek HP samej płyty, gdy większy. Oderwana płyta odlatuje i zostawia dziurę w tym samym
    miejscu co na okręcie; w dziurze widać szkielet bez zerwanych belek. Odcięta część znika. Rdzeń reaktora widać dopiero,
    gdy coś mu grozi, stracony silnik albo rdzeń to czerwony pierścień. Pulsuje tylko to, co da się jeszcze uratować: wrak
    nie pulsuje, a jego ocalałe silniki gasną.
  - TARCZA ma JEDNĄ pulę HP, więc cała powłoka słabnie naraz (płytki maleją) i nie udaje słabszej burty. Miejsce pokazują
    błyski trafień i dziury przebicia; rozruch, gaszenie i pęknięcie idą za stanem pola.
  - POWŁOKA WYGLĄDA JAK POLE W GRZE — dziś te same płytki-heksy (`plytkiTarczy`). Użytkownik odchodzi od heksów (decyzja
    2026-12-22, reguła `tarcze`, „Demo «Tarcza bez heksów»”): przy porcie wybranego wyglądu pola hologram dostaje ten sam.
  - Model stoi zawsze tak samo: dziób w prawo, widok z prawej burty, od rufy i z góry. Lewą burtę widać słabiej.
- DANE: HP płyt i belek żyje tylko w workerze, więc strefy liczy rdzeń (`src/okrety-szkielet/wnetrznosci/strefy.js`) i dosyła
  w paczce migawki bajty okrętu gracza (`uszkodzenia`: 27 stref, potem ubytek HP każdego obiektu) — tylko po zmianie, nie
  częściej niż co 0,08 s czasu fizyki, po resecie od nowa. Reszta z lustra: oderwane płyty, belki, części, `wnStan`, `tarcza`;
  trafienia z `fiz.walka.zd` (pakiet raz). Hologram niczego w lustrze nie zmienia.
- OBRAZ (`src/3d/hologram/`; `poszycie.js` tnie LOD 1 okrętu i przypisuje trójkąty prawdziwym płytom): własna mała scena →
  własny cel (HalfFloat, MSAA 4, mipmapy) → kwad na kanwie PO poście `Core3D.render()`, pod DOM-em kokpitu, barwy od razu
  w wartościach ekranu. KRYCIE NIE ZALEŻY OD JASNOŚCI: przygaszenie ściemnia barwy, ale kadłub, powłoka i podstawa mają stały
  ciemny podkład w swoim kształcie — gra zaczyna się nad jasną drogą stoczni i tam hologram też ma być czytelny (zasada
  „CZYTELNOŚĆ NA JASNYM TLE”). Mały widok (poniżej ~720 px celu) przygasza szkielet i linie, żeby dziura była ciemna.
- KLEJ: `src/gra/interfejs/hologram.js` (`HologramKokpitu`: bryła, miejsce `UKLAD_HOLOGRAMU` w jednostkach kokpitu, zdarzenia,
  rytm) i `kokpitHologram.js` (`KokpitHologramu` nad `KokpitGry`: kopuła bez dwóch łuków, miejsce liczb). Prostokąt hologramu
  jest strefą interfejsu nr 8 — omijają go napisy nakładki, namierzanie ciał i kadr bitwy. RADAR 3D w kopule nie zależy od
  przełącznika: zmienia się tylko pierścień wokół tarczy i miejsce liczb, płótno `#radar3d` stoi tak samo (tryb `radar` narzędzia).
- RYTM: okręt rysuje się ~60 razy na sekundę, kwad z ostatnim obrazem w każdej klatce (kanwa jest malowana od nowa). Czas gry
  strony — w pauzie hologram stoi. W spokoju świeci na 70%, trafienie zapala go na 4 s. Rozgrzewka po pierwszym renderze
  strony, pod kurtyną (`Core3D.warmup.run`); do jej końca hologram nic nie rysuje. Koszt przy 5120 × 1440 (tryb `koszt`
  narzędzia): karta do 0,05 ms, CPU ~0,2 ms na klatkę; na wolnym taktowaniu karty do ~0,25 ms.
- PO PRZERWIE (łuki, H, reset) `przywiaz` bierze stan okrętu od nowa: co już zniszczone, znika bez odlotów.
- BRAK BRYŁY ALBO BŁĄD (nie ma `assets/lod3d/<klucz>-lod1.bin` / `-lod2.bin` albo tarczy modelu, wyjątek w klatce, nieudana
  rozgrzewka) → na kopułę wracają łuki, powód w `stats().uwagi` albo `bledy`. Nowy okręt gracza potrzebuje obu plików LOD.
- DEMO wariantów `dema/hologram-okretu.html` na tym samym kodzie z `src/` (klawisze 0–4: łuki, dwa modele, jeden hologram, rzut
  z góry, mały przy kursorze); obrażenia kadłuba są w nim × 7 (`MNOZNIK_DEMA`).
- SPRAWDZANIE: `node --test tests/hologramOkretu.test.mjs` (strefy = liczba KADŁUB, migawka, poszycie, WGSL w Node, klej, zmiana
  okna na atrapie karty `tests/helpers/atrapaGpu.mjs`);
  gra — `node scripts/webgpu/hologram-gra.mjs [--start stocznia|kosmos] [--tryby start,przelacznik,radar,tla,walka,uszkodzenia,smierc,okno,oknoSeria,koszt]
  [--okret supercapital-tn] [--rozm 5120x1440]`; demo — `node scripts/webgpu/hologram-okretu-demo.mjs [--tryby …]`; hak
  `__gra.interfejs.hologram()`.

## Nakładka wydajności (P)

- Panel „Floty” (G, reguła `ai-gry`) pozwala przełączyć nakładkę. „Nowa bitwa” zeruje okno pomiaru.
  Do oceny ustalonej walki poczekaj na pełne 5 s po rozstawieniu, żeby koszt pierwszych klatek wypadł z okna.

- PROŚBA UŻYTKOWNIKA 2026-12-15: „perf (klawisz p) pokazujacy fps i spike'i” — gra w 5120 × 1440 przy 240 Hz bez narzędzi.
  P (akcja `perf.nakladka`, `src/gra/perf/akcje.js`) pokazuje / chowa nakładkę; stan w `localStorage` (`hullfall.gra.perf`).
  PAUZA przeszła z P na `Pause` i `` ` `` / `~` (`gra.pauza` w `src/gra/akcje.js`; F10 zajęty przez „usuń dodany”); legenda
  klawiszy kokpitu i ściąga HUD — `P Wydajność`, `Pause Pauza`. H chowa też nakładkę (`body.bez-hud`).
- MIEJSCE: lewy bok ekranu od 18% wysokości (lewy górny róg — dziennik, prawy górny — cele podróży, dół — kokpit i F2),
  skala `--pf` = wysokość okna / 1000 (1–1,4; 5120 × 1440 → 532 × ~630 px), bez myszy, z-index 45 (nad kokpitem i F2,
  pod kurtyną i błędami), wysokość przycięta nad dolnymi panelami. Po otwarciu F2 nakładka przesuwa się obok
  panelu przełączników, żeby można było porównać koszt LOD. Przy szerokości poniżej 928 px wraca po zamknięciu F2.
- POKAZUJE: kl/s z pętli (`S.fps`) i medianę odstępu; okno 5 s — średnie kl/s, 1% low (1000 / p99 odstępu), najgorszą
  klatkę; ekran wykryty z rAF (5. procentyl odstępu przyciągnięty do znanej częstotliwości ±6%, pamięć najkrótszego) i
  budżet klatki, zgubione klatki ekranu (Σ round(odstęp / okres) − 1); WYKRES 5 s (kanwa 2D, kolumna = maksimum, skoki
  na czerwono, linia budżetu i próg skoku); SKOKI: liczba w oknie, próg i 4 ostatnie (wiersz: ms, kiedy, PRZYCZYNA;
  rozbicie: CPU z dwiema największymi częściami, najwolniejszy moduł, karta, krok fizyki); wiersze stałe — krok
  fizyki (śr. / maks. z okna, walka, AI, maszyny), karta (`gpuFrameMs` + `gpuComputeMs`, „co 4. klatka”), pipeline'y w
  klatce od startu, CPU klatki, okręty / pociski / maszyny / małe cele z lustra, bufor rysowania i `pxScale`.
- SKOK = odstęp > max(1,9 × mediana okna, mediana + 6 ms) (240 Hz: 10,2 ms — jedna zgubiona klatka ekranu nie, dwie
  tak; 60 Hz: 31,7 ms); od mediany, nie od budżetu — limit klatek albo gra stale wolniejsza niż ekran nie robi skoków
  (nowa pętla nie ma dziś limitu klatek). Odstęp > 1 s (karta w tle) — przerwa, nie próbka; pierwsze 30 próbek bez
  wykrywania. PRZYCZYNA (`ocenPrzyczyne`): pipeline skompilowany w klatce (dwie ostatnie klatki — przestój bywa klatkę
  po utworzeniu) → CPU strony ≥ 60% odstępu (część największa; przy widocznej nakładce też najwolniejszy moduł) → karta
  ≥ 60% odstępu → „poza pętlą JS (przeglądarka, GC, karta)”. Próbka klatki N niesie pracę klatki N−1 (to ona opóźniła N).
- CZĘŚCI CPU (`S.czesci` w `start.js`, 6 znaczników `performance.now()` na klatkę): wejście i moduły przed krokiem,
  lustro fizyki (`F.klatka` z `poKrokuFizyki`), obraz okrętów, kamera + świat + moduły, `Core3D.render`, po renderze
  (interfejs, HUD). `S.msCpu` obejmuje od 2026-12-15 też `hud.aktualizuj`. Czas modułów w hakach
  (`CZASY_MODULOW` w `moduly.js`, `hakModulow(…, czasy)`) — tylko przy widocznej nakładce (2 wywołania zegara na
  moduł i hak).
- KARTA: znaczniki GPU są co `gpuTimerSampleEvery` (4) klatek Core3D i wracają po kilku–kilkudziesięciu klatkach — skok
  dostaje numer klatki zegara (`Core3D.gpuFrameId`), a czas karty jego klatki (największy z klatek fid−2…fid) dochodzi
  po rozliczeniu (`Core3D.gpuFrameMsOf` → `zegarGpuKlatki.msKlatki`: ≥ 0, −1 bez próbki, −2 nierozliczona); bez
  próbki — „karta ~X (bez próbki tej klatki)” ze średniej. GC: Chrome nie daje stronie zdarzeń odśmiecania — nie
  wykrywane osobno, ląduje w „poza pętlą”.
- KOSZT: zbieranie działa zawsze (lista skoków sprzed włączenia) — pierścień tablic typowanych, histogram 0,25 ms,
  pula rekordów skoków, BEZ ALOKACJI (strażnik w `tests/perfGry.test.mjs`; pułapki V8 tej ścieżki: liczba double
  w zmiennej domknięcia, metoda zwracająca double, wyrażenie z `Infinity` — każde pakowało wynik). DOM i wykres —
  co 250 ms i tylko przy widocznej nakładce (`poRenderze`; lista skoków — przy nowym skoku albo co 1 s). Zmierzone
  (5120 × 1440, headless): haki nakładki 0,010 ms na klatkę, zegar czasu modułów 42 × 0,25 µs = 0,011 ms na klatkę,
  odświeżenie DOM i wykresu z wymuszonym układem 0,33 ms (z listą 0,48 ms) raz na 250 ms; różnica średniego CPU
  klatki z nakładką i bez ginie w szumie headless. Moduł `perf` jest PIERWSZY w `MODULY_GRY` (jego
  `przedKrokiem` otwiera klatkę). Hak narzędzi `__gra.perf`: `stan()`, `pokaz(wl)`, `wymusSkok(ms)`, `wyczysc()`,
  `kosztOdswiezenia(n)`, `prostokat()`.

## Jak sprawdzić

- `node --test tests/graInterfejs.test.mjs` (encje z lustra, części, rzut w stanie zablokowanym = `rzutNaEkran` i cel wyżej
  — znacznik wyżej, wolny — rzut na promieniu kamery przez piksel, punkt za kamerą odbity, punkt w płaszczyźnie oka bez NaN,
  punkt celowania kroku 3 (scena / fizyka / brak), radar z wysokością kontaktu, skan: w zasięgu / poza, chwila odkrycia,
  namiar T / Tab / spadek, encja pod kursorem z wysokością, dane kokpitu z modułami i bez, czujniki bez mgły, akcje,
  adaptery czujki, tożsamość encji: usunięcie ostatniego i ze środka, dodanie, reset, stałe części, adaptery na prawdziwym
  kształcie migawki napędu i `grupy()` walki, strażnik czystości); `tests/graNowa.test.mjs` (klawisze F4 / F6–F10, F5 dla
  przeglądarki, T / X / Tab); `tests/rdzenCzysty.test.mjs`; nakładka wydajności — `tests/perfGry.test.mjs` (okno,
  próg, przyczyny, okres ekranu, `msKlatki` zegara GPU, bez alokacji, klawisze P / Pause / `) i scena `perf`
  (`--sceny perf --out .tmp/perf`: prawdziwe P, sztuczny skok 50 ms przypisany CPU strony, pauza pod Pause i `,
  koszt z nakładką i bez).
- Strona: `node scripts/webgpu/gra-zrzuty.mjs --out .tmp/gra-krok4 --sceny start,kokpit,radar,skan,namiar,krawedz,czujka,kokpitNaped,namiarSalwa,kokpitPomiar
  [--rozm 5120x1440]` — kokpit (+ wycinek kopuły), radar z trzema kukłami (≥ 3 ślady), skan przed / w trakcie / po
  (3 wykryte), namiar na cel 400 j. wyżej w stanie zablokowanym i wolnym (px pierścienia = rzut celu, wycinek przy celu;
  celownik: bez haka kroku 3 — brak, z hakiem zastępczym narzędzia — px celownika = rzut punktu), cel poza kadrem (grot
  w obu stanach), czujka (PPM w stanie zablokowanym — kamera stoi, obraz czujki poza grafem), kokpit w hipercruise'ie,
  ładowaniu skoku i skoku (`kokpitNaped`: napis trybu, kontrolka WARP, celownik zimny), namiar + salwa wież w cel z
  prawdziwego F6, F10 na namierzonym (namiar spada) i na innym (zostaje), F9 (`namiarSalwa`), czas klatki z kokpitem
  i bez (`kokpitPomiar`), namierzanie ciał (`cialaNamiar`, też `--query orbity=10`: ładowanie w połowie, tarcza i kropka
  oznaczone jako cel podróży, kursor nad kopułą nic nie ładuje, grot celu podróży poza kadrem, PPM z przeciągnięciem bez lotu,
  PPM klik — podróż rusza, drugi PPM jej nie przerywa, kamera zablokowana — grot planety przy krawędzi oznaczony i PPM — lot,
  kursor nad przyciskiem i otwartym panelem przełączników nic nie ładuje, PPM nad panelem bez lotu, panel = strefa
  przycięcia, klik opcji czasu ładowania działa od razu, LPM trzymany na ciele nie ładuje);
  kod 1 przy rozjeździe, błędach, pipeline'ach.
