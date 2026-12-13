---
paths:
  - "src/gra/interfejs/**"
  - "tests/graInterfejs.test.mjs"
---

# Interfejs nowej gry: kokpit, radar, skan X, namiar, znaczniki, celownik (krok 4 planu)

> Reguła obszaru. Plan prowadzący: `docs/PLAN-nowa-gra-3d.md` (§ 5, krok 4), audyt `docs/nowa-gra/AUDYT-interfejs-
> skaner-2026-12-13.md`, powłoka i jeden świat 3D: reguła `gra-3d`. Moduły ze starej gry: reguły `radar-cic`,
> `kontakt-czujnikow`, `mgla-wojny`, `bron-gracza`. Stan w czasie teraźniejszym; pomiary i historia — w `docs/`.

## Co gracz ma (stan 2026-12-13)

- Decyzja użytkownika 2026-12-13 (kokpit na start: „dzisiejszy, kopuła z radarem, podpięty do nowej gry”): „ok”.
- KOKPIT (dzisiejszy, `src/ui/cockpitUI.js` w shadow root `#cockpit-ui-host`) z danymi okrętu z fizyki szkieletu:
  lewy bark SZKIELET (belki całe / wszystkie — łuk czerwony) i PRĘDKOŚĆ (łuk = v / 700 j/s), prawy PŁYTY (przypięte /
  wszystkie — łuk niebieski, miejsce tarczy starej gry) i WYSOKOŚĆ nad płaszczyzną startu (miejsce obrotów; łuk =
  |v pion| / `PION.maks`), pod nią PION ±j/s; nad kopułą linia KURS ··· · KAMERA 40° / WOLNA · CZĘŚCI n (gdy okręt jest
  w kawałkach) · tryb napędu (gdy moduł napędu go poda). Sloty: 1 / 2 / 3 — Tempest, Yamato L, rakieta (broń w ręku
  świeci; przy module walki — jego grupy) i X SKAN; reszta slotów starej gry ukryta. Karta celu (SZKIELET / PŁYTY, odległość
  3D, Δz), wyniki skanu (10 s), kontrolki BOOST / WARP. Mały HUD kroku 1 (`#hud`) — widok deweloperski pod H (ukryty na starcie).
- RADAR taktyczny w kopule (tarcza PPI z góry, H-UP; N-UP i zasięg 5–60 km przyciskami / kółkiem nad tarczą): kukły
  (Bellator i Iron Skull wrogie — czerwone, frachtowiec neutralny), wraki (kukła w trybie wraków, skupiska części
  odciętych), podkład: Słońce i planety z kul świata, ring „Halo” (`haloWorld.entries`), pole pasa. WYSOKOŚĆ KONTAKTU:
  mały grot ▲ / ▼ przy symbolu od |Δz| ≥ `RADAR_TUNE.altMarkMin` (60 j.) WZGLĘDEM WŁASNEGO OKRĘTU (mechanizm myśliwców 3D
  rozszerzony na okręty i wraki z polem `wysokosc3D`); liczba Δz — w karcie celu i w podpisie celu w świecie.
- SKAN X: impuls z pozycji okrętu z wysokością (fala = kula 3D), zasięg aktywny i prędkość fali z tabeli czujników
  Atlasa (`SHIP_SENSOR_PROFILES.atlas_combat`: 90 km, 60 km/s), profil `scanPulseRadius` — kontakt wykryty w chwili
  dotarcia fali: ramka zaciska się na kadłubie, podpis „T07 · NAZWA / km · m/s · SZKIELET %”, malowanie na radarze
  (`pingSerial`), lista skanu w kokpicie. Fala w świecie: elipsa na wysokości okrętu (kamera 40°), łamana z rzutów (wolna).
- NAMIAR: T — cel pod kursorem, bez niego najbliższy wróg (potem neutralni, wraki na końcu); T na celu — zwolnienie;
  Tab — następny kontakt w zasięgu namiaru (`lockRange` 75 km); klik w ślad radaru / wiersz listy — namiar; namiar spada
  przy celu martwym albo > 1,15 × zasięg. Cel: pierścień namiaru przy celu i podpis „CEL · NAZWA · km · Δz” (bez ramek),
  poza kadrem — grot przy krawędzi (w wolnej kamerze cel za kamerą — grot odwrócony).
- ZNACZNIKI W ŚWIECIE (oba tryby kamery, rzut Z WYSOKOŚCIĄ): kwadraty IFF (`iffMarkers.js`: wróg czerwony, neutralny
  niebieski; bez gracza, wraków, części i celu), znaczniki krawędzi wrogów poza kadrem (`contactMarkers.js`, nad kopułą).
- CELOWNIK przy kursorze (`drawWeaponReticle`): krzyż, pierścień (wieże grupy w ręku z modułu walki, gdy je poda —
  `walka.celownik.wieze`), odległość punktu celowania (płaszczyzna na wysokości okrętu), pod spodem broń w ręku i cel.
  Kursor systemowy nad kanwą gry schowany. Zasada użytkownika (pamięć `cursor-central-hud`): kursor = centrum informacji,
  bez ramek.
- Klawisze: X skan, T namiar, Tab następny cel; klawisze deweloperskie kroku 1 przeniesione na F5 (taran pokazowy),
  F8 (kukły działające ↔ wraki), F9 (okręty od nowa) — przeglądarka nie dostaje F5 / F8 / F9 (`KODY_BEZ_DOMYSLNEJ`).

## Pliki i rytm

- Czyste (bez three, DOM, okna — test `graInterfejs`; docelowo część do rdzenia / workera):
  - `encje.js` — lustro fizyki → ENCJE INTERFEJSU w kształcie starej gry (kontrakt audytu § 2.1 + `z`): układ GRY (y w dół),
    wysokość z (scena), `wys` (nad płaszczyzną startu), prędkość, kąt, długość / szerokość z obrysu, strona z
    `STRONA_MODELU` (cele ćwiczebne — frakcje przyjdą z AI w kroku 5), kadłub = belki, płyty, części, profil czujników
    z `SHIP_SENSOR_PROFILES` wg klasy rejestru. Obiekty TRWAŁE (radar, skan i namiar trzymają referencje). Czyta tylko pola
    niesione migawką (`daneOkretu`). Części: migawka niesie tylko znacznik węzła odciętego (`czescWezla`, bez numeru ciała)
    — skupiska węzłów w siatce 220 j. → wpis „części” (wrak radaru), ~10 Hz.
  - `widok.js` — jeden `view` HUD-u dla obu kamer: `project(x, y, out, z)` (kamera 40° — lustro `scenaNaEkranPochylony`,
    wolna — perspektywa z bazy i FOV `kamera.js`, `depth` ≤ 0 za kamerą), `screenToWorld(sx, sy, out, z)` (promień
    `promienEkranu` ∩ płaszczyzna na wysokości z), `screenAngle`, `circle` (elipsa — tylko 40°), `skalaPrzy`, `poseOf`.
    Wywołania modułów starej gry bez z — `zDomyslne` = wysokość okrętu gracza. Nowy znacznik w świecie — przez ten `view`,
    nie własnym rzutem.
  - `radar.js` — `env` radaru (`radarFeed.collect`), teren z kul świata, krok czujników `SensorSystem` (MGŁA WYŁĄCZONA —
    post mgły nie działa na ścieżce jednego świata; świadomość w kole 18 km dla znaczników krawędzi).
  - `skaner.js` — logika skanu X wyjęta ze starego `index.html` (tag `checkpoint-stara-gra-2026-12-13`, ~26434–26900),
    bez frakcji, dźwięku i globali; `impuls`, `krokSkanera(czas, naOdkrycie)`.
  - `namierzanie.js` — namiar (T, Tab, pilnowanie, encja pod kursorem z rzutu z wysokością).
  - `czujka.js` — adaptery obrazu czujników, wejście widoku czujki, przesunięcie na płaszczyznę.
  - `kokpitDane.js` — wejście `CockpitUI.update` z encji gracza i stanu modułów napędu / walki.
- Strona (DOM / kanwa): `kokpit.js` (`KokpitGry` — podklasa `CockpitUI`: bez słuchacza Alt, wybór / namiar / opis celu
  przez haki zamiast `window.CockpitBridge`, odczyty i sloty nowej gry), `nakladka.js` (kanwa `#interfejs-nakladka`:
  skan X, IFF, cel, znaczniki krawędzi, celownik), `modul.js` (klej, haki `src/gra/moduly.js`), `akcje.js`.
- Rytm: skan, namiar i czujniki — `poKrokuFizyki` (czas fizyki 60 Hz, stoi w pauzie — zegar nakładki skanu też);
  pozy encji i nakładka — `poRenderze` co klatkę (poza obrazu tej klatki: `okr3d.obrazy[i].rama`); radar 10 Hz (od razu
  po impulsie i zmianie zasięgu), kokpit 30 Hz, części 10 Hz. Bez alokacji w klatce (obiekty wejścia trwałe).
- Stan modułów kroków 2 / 3 (opcjonalny, brak nie psuje): `window.__gra.naped.stan` / `.stan()` — `{ vMax, warp, tryb,
  lokacja, cel: { x, y, label } }`; `window.__gra.walka.stan` / `.stan()` — `{ grupy: [{ slot: 'main'|'special'|
  'missile', nazwa, gotowosc, wReku }], celownik: { wieze: [{ state, progress, left }] }, wReku, zasiegi: [{ r, label }] }`.
  Kształty to propozycja interfejsu — gdy kroki 2 / 3 wystawią inne, adapter w `kokpitDane.js` / `nakladka.js`.

## Zmiany we wspólnych modułach (małe, bez zmiany starej semantyki)

- `cockpitUI.js`: strona bez `#main-menu` — kokpit widoczny (dawniej brak elementu = menu „widoczne” = kokpit ukryty).
- `radarFeed.js` / `radarTracker.js` / `radarDisplay.js`: encja z `wysokosc3D === true` niesie z na radar jak myśliwiec;
  `feed.own.z` = wysokość własnego okrętu z tym polem (inaczej 0); grot wysokości dla okrętów i wraków — względem
  `own.z` (stare okręty z = 0 → bez grota, wzorzec `fighterHud3D` bez zmian).
- `contactMarkers.js`: `layout.project` (rzut z wysokością, za kamerą — kierunek odwrócony), `layout.npcs`,
  `layout.tracks` zamiast `window.worldToScreen*`, `window.npcs`, `window.cockpitUI` (bez nich — jak dawniej).
- `sensorSystem.js`: `window.SpotterDroneSystem` za `typeof window` (krok czujników w Node).

## Globale okna

- Zostają (ustawia je `CockpitUI.init` starej gry): `window.CockpitUI`, `window.cockpitUI`. Nowych globali moduł nie
  dokłada; hak narzędzi `window.__gra.interfejs` (`stan()`, `skan()`, `namierz(klucz)`, `nastepny()`, `rzut(klucz)`,
  `mysz(x, y)`, `kokpit(wł)`, `zasiegRadaru(r)`).

## Czego nie ma / co nie działa

- MGŁA WOJNY wyłączona (post mgły i wzrok liczą się z płaszczyzny; ścieżka jednego świata — reguła `gra-3d`).
- CZUJKA tylko w kamerze ortho 40° (sekcja niżej, ścieżka do zdjęcia — jedna kamera 3D); w wolnej kamerze PPM obraca
  kamerę (powłoka), czujka gaśnie; w perspektywie — plan na osobną rundę.
- Panele na żądanie kokpitu (Alt starej gry: pełny radar, overview, rezerwa) — Alt należy do kamery / trybu dowodzenia;
  pełny radar 360° i lista kontaktów wrócą z trybem dowodzenia.
- Sylwetka okrętu nad szyną broni (`turretPanel`), kompas łuków, mapa CIC, łączność, dziennik, tablet stacji — bez danych.
- Sprite'y PNG starej gry w karcie celu (portret) — ikony do podmiany na rzuty modeli (pytanie audytu 6).

## Czujka, granice wykrycia, kontakty (kamera 40°)

- PPM trzymany w kamerze 40° — CZUJKA (struna w stronę kursora, błona 360° z wybrzuszeniami ku ciałom), GRANICE
  WYKRYCIA (tafla: szara — ich kontakt, czerwona — ich wzrok) i KONTAKTY — moduły starej gry bez zmian: obraz czujników
  `createSensorPicture` na encjach (`czujka.js` — 13 adapterów; strony z `encje.js`, czujniki z tabeli, ślad z klasy,
  osłona otwarta, identyfikacja zawsze — mgła wyłączona, ciąg gracza ze sterów), krok `updateSensorPicture` w rytmie
  fizyki (impuls X zdradza gracza — `noteSensorPicturePing`), widok `czujkaView.js` i `Czujniki.submit` w haku
  `poKamerze` (przed renderem tej klatki; rozgrzewka nakładki i DIST rejestruje się przy imporcie `czujniki3D.js`).
- WYSOKOŚĆ: obraz kładzie koła i strunę na płaszczyźnie z = 0, a punkt (x, y, z) i punkt (x, y − z · tg 40°, 0) mają
  w rzucie ukośnym ten sam piksel — widok dostaje pozycje gracza i kontaktów przesunięte o −z · tg (`naPlaszczyzne`,
  `pozaCzujki`), shadery bez zmian. Kierunek struny: punkt pod kursorem na wysokości okrętu. Odległości wykrywania liczy
  obraz z prawdziwych pozycji poziomych.
- WOLNA KAMERA: czujka gaśnie (PPM obraca kamerę; rzut nakładki czujników tylko w kamerze ortho).
- JEDNA KAMERA 3D (decyzja użytkownika 2026-12-13, przyszła w trakcie kroku 4 — plan § 1 / § 4): kamera ortho znika z gry,
  zostaje perspektywa w stanie ZABLOKOWANYM (poza jak dawne 40° — PPM = czujka) i WOLNYM (PPM = obrót). Wszystko w tym
  pliku zrobione pod kamerę ortho ZOSTAJE, ale się go nie rozwija: gałąź ortho w `widok.js` (do usunięcia po rundzie kamery
  kroku 1 — widok przejdzie na jej czyste funkcje rzutu), czujka w ortho z przesunięciem `naPlaszczyzne` (po zmianie
  kamery gaśnie sama — `czujniki3D` pomija kamerę perspektywy). Adaptery obrazu czujników (`adapteryObrazuCzujnikow`,
  `cialaCzujki`, kierunek struny z `screenToWorld`) nie zależą od kamery i zostają.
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
  5. Wysokość: płaszczyzna na z okrętu zastępuje przesunięcie `naPlaszczyzne` (do usunięcia); kontakty na swoim z —
     ich środek z rzutu 3D albo z punktu płaszczyzny pod nimi (do decyzji przy obrazie: koło granicy leży na płaszczyźnie).
  6. Sprawdzanie: WGSL w Node (`tests/kontaktyCzujnikow.test.mjs` — bez `pow`, stałe nazwy bloków, czas budowy), scena
     `czujka` w `gra-zrzuty.mjs` w stanie zablokowanym i wolnym, 0 pipeline'ów synchronicznych, koszt GPU przy 5120 × 1440.

## Jak sprawdzić

- `node --test tests/graInterfejs.test.mjs` (encje z lustra, części, rzut w kamerze 40° = rzut kamery gry i znacznik
  wyżej o z·sin·zoom, wolna — rzut na promieniu kamery przez piksel, radar z wysokością i grotem, skan: w zasięgu / poza,
  chwila odkrycia, namiar T / Tab / spadek, encja pod kursorem z wysokością, dane kokpitu z modułami i bez, czujniki bez
  mgły, akcje); `tests/graNowa.test.mjs` (klawisze F5 / F8 / F9, T / X / Tab); `tests/rdzenCzysty.test.mjs`.
- Strona: `node scripts/webgpu/gra-zrzuty.mjs --out .tmp/gra-krok4 --sceny start,kokpit,radar,skan,namiar,krawedz,czujka,kokpitPomiar
  [--rozm 5120x1440]` — kokpit (+ wycinek kopuły), radar z trzema kukłami (≥ 3 ślady), skan przed / w trakcie / po
  (3 wykryte), namiar na cel 400 j. wyżej w kamerze 40° i wolnej (px pierścienia = rzut celu, wycinek przy celu), cel poza
  kadrem (grot w obu kamerach), czujka (PPM w 40° na płaszczyźnie i 400 j. wyżej, w wolnej gaśnie), czas klatki z kokpitem
  i bez (`kokpitPomiar`); kod 1 przy rozjeździe, błędach, pipeline'ach.
