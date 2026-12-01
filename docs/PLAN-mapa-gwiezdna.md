# Mapa gwiezdna — strefa międzygwiezdna (plan i stan, 2026-11-07)

Stan: moduł danych `src/game/sector/` + demo `dema/mapa-gwiezdna.html`. Układy sektora są w grze od 2026-11-24
(`?uklad=<id>`); strefa i lot — wdrożenie w toku według § „SPEC wdrożenia w grze” na końcu pliku (gałąź
`strefa/integracja`). Reguły: `.claude/rules/mapa-gwiezdna.md` (moduł sektora i demo), `.claude/rules/strefa-w-grze.md`
(strefa w grze).

## Po co (decyzje użytkownika 2026-11-07)

- Zamknięcie w jednym układzie szkodzi eksploracji („gracz nie pójdzie w nieznane”, przykład Starsectora).
- Układów DUŻO, bo zwiedzania ma być dużo. „Nebule już prawie są — trzeba stworzyć gwiezdną mapę, po której się będzie
  poruszał gracz”; „podróżuje się podobnie jak Starsector — zrobimy przejście do strefy międzygalaktycznej”.
- Gospodarki układów niezależne (bez gracza uproszczone); między układami ruszają się tylko floty kupieckie i wojsko.
- Układy nie leżą w jednej przestrzeni świata (float32: przy 100 mln j. krok 8 j.) — każdy ma własne pudło 0–12 mln j.;
  przejście do układu = przeładowanie strony z id układu (analiza orkiestratora).

## Pliki

| plik | co |
|---|---|
| `src/game/sector/sectorRandom.js` | losowość z ziarna: `hashU32` (strumień na cel), `SectorRng`, `rngStep` (stan w rekordzie floty), `valueNoise2` / `fbm2` (szum mgławic) |
| `src/game/sector/sectorStars.js` | klasy gwiazd (O, B, A, F, G, K, M, czerwony olbrzym, biały karzeł, neutronowa): barwa, strefa życia, promień tarczy w świecie układu, wagi, podwójne 9% |
| `src/game/sector/sectorBodies.js` | skrót zawartości układu: planety `{ id, type, seed, orbitAU, r }` z rodzajami wspólnymi z generatorem planet, pasy; Układ Słoneczny z `SYSTEM_MAP_PLANETS` |
| `src/game/sector/sectorGen.js` | `generateSector({ seed })`: układy, rdzeń / pogranicze, frakcje, mgławice i burze, szlaki, bramy, kryjówki piratów; `sectorSummary`, `lanePath` |
| `src/game/sector/sectorZone.js` | warunki strefy w punkcie (`zoneAt`: mgławica, burza, wiatr), punkty skoku, przejście strefa ↔ układ (`worldEntryFromJump`, `zoneExitFromWorld`) |
| `src/game/sector/sectorFlight.js` | lot statku w strefie (`stepShip`), `SECTOR_FLIGHT` (prędkości, paliwo, czujniki, skan) |
| `src/game/sector/sectorExploration.js` | mgła eksploracji (4 poziomy), zapis i odczyt |
| `src/game/sector/sectorFleets.js` | floty między układami: konwoje, patrole, piraci; krok stały 10 Hz, zdarzenia, migawka; skład floty (`fleetComposition`, klasy `FLEET_HULL_CLASSES`) |
| `src/game/sector/sectorRegistry.js` | opis układu z sektora → wpis rejestru `STAR_SYSTEMS` (`systemRegistryEntry`, `sectorRegistryEntries`, `localBodyId`) — § „Opis układu → wpis rejestru” |
| `dema/mapa-gwiezdna.html` + `.js` | demo: lot, kamera od lotu do całego sektora, nakładka 2D (etykiety, punkty skoku, floty, trasa), HUD |
| `dema/mapa-gwiezdna-obraz.js` | warstwy GPU (three r183 WebGPU, TSL): tło z wypieku galaktyki + gwiazdy ekranowe, paralaksa (model perspektywy, trzy warstwy gwiazd), ośrodek międzygwiezdny, pył przed kamerą, mgławice z wypieków, mgiełka rozgrywki, burze, gwiazdy układów, szlaki, post (bloom gry, ACES gry) |
| `dema/mapa-gwiezdna-floty.js` | floty na mapie: sylwetki kadłubów gry w szyku (atlas sprite'ów), ogony z historii położeń (bufor storage), poświata dysz — § „Wrażenie lotu i statki na mapie” |
| `scripts/webgpu/mapa-gwiezdna-demo.mjs` | zrzuty dema w headless Chrome (CDP) → `.tmp/mapa-gwiezdna/` + `raport.json` |
| `scripts/mapa-gwiezdna-liczby.mjs` | liczby sektora dla ziaren (odległości, czasy lotu, paliwo, koszt kroku flot) |
| `tests/sector.test.mjs` | determinizm, unikalne id, odstępy, rozkład, rdzeń i szlaki, ciała, strefa, punkty skoku, lot, eksploracja, floty, skład floty |
| `tests/sectorRegistry.test.mjs` | wpis rejestru: pola jak `SOL_SYSTEM`, `buildSystemMap` na planetach wpisu, orbity za studnią, `globalBodyId` = id sektora, bez przypadkowego ringu, `resolveStarSystemId` |

## Model

### Sektor

- Jednostka strefy: **rok świetlny [ly]**; osie jak gra 2D (x w prawo, y w dół). Słońce w (0, 0), id `sol`.
- Pudło 160 × 100 ly (x −64…96, y −50…50), **160 układów**: 15 stałych (Słońce + 14 prawdziwych sąsiadów: Alfa Centauri
  G+K, Gwiazda Barnarda, Wolf 359, Lalande 21185, Syriusz A+biały karzeł, Epsilon Eridani, Procjon F+biały karzeł,
  61 Cygni K+K, Tau Ceti, Epsilon Indi, Gwiazda Kapteyna, Altair, Wega, Fomalhaut — odległości prawdziwe, Altair, Wega
  i Fomalhaut przysunięte do 17–20 ly; kierunek rzutu dobrany) + 145 proceduralnych.
- Rozkład: gęstość = tło 0,035 + 3 RAMIONA (pasma wzdłuż krzywych, jedno przez rdzeń jak Ramię Oriona) + 9 GROMAD
  − 5 PUSTEK, losowanie z odrzuceniem, najmniejszy odstęp 2,4 ly. Wskaźnik rozproszenia komórek 10 ly > 1,3 (test).
- RDZEŃ zamieszkany: nazwani sąsiedzi + proceduralne bliżej niż 21 ly → 26–35 układów (ziarno 1: 27); właściciele —
  frakcje rdzenia (`src/data/factions.js`: Terra Nova — Słońce, Alfa Centauri, Barnard; Stocznie Marsjańskie — Wolf 359,
  Lalande, Kapteyn; Konsorcjum Wewnętrzne — Syriusz, Procjon, Altair; Unia Pasa — Epsilon Eridani, Tau Ceti,
  Fomalhaut; Konsorcjum Zewnętrzne — 61 Cygni, Epsilon Indi, Wega), proceduralne — frakcja najbliższej siedziby.
  POGRANICZE: reszta (~133), bez właściciela; 7 kryjówek piratów 26–60 ly od Słońca (odstęp ≥ 13 ly).
- Id: nazwani — po nazwie (`alfa-centauri`), proceduralni — katalog `hf-NNNN` numerowany od Słońca (bliżej = mniejszy
  numer, nazwa własna z sylab po skanie); planety `<id>:p<n>` (= `globalBodyId(id, 'p<n>')`; Słońce: `sol:earth`),
  pasy `<id>:pas<n>`, mgławice
  `mg-<n>`, burze `burza-<n>`, bramy `brama:<id>` — unikalne w całym sektorze (test dla 4 ziaren).
- Zawartość układu z ziarna (sektor, id układu) — nie zależy od liczby układów ani kolejności generacji. Rodzaj planety
  z temperatury orbity τ = orbitAU / (25 · hz gwiazdy) (τ ≈ 1 Ziemia, 2 Jowisz, 4,8 Neptun); orbity w AU MAPY do 122,
  pas planetoid w przerwie przed pierwszym olbrzymem, pas lodowy 124–140 (jak Kuiper). Ziarno 1: 581 planet.
- Szlaki handlowe: graf Gabriela na układach rdzenia (≤ 12,5 ly) + MST (spójność); najkrótsze trasy `laneNext`
  (ziarno 1: 49 szlaków, najdłuższa trasa konwoju 42 ly / 8 przeskoków).
- Bramy warp: 7 układów rdzenia (Słońce i 6 siedzib) — tylko dane (`sector.gates`); mechanika do decyzji.

### Mgławice i burze

- 14 mgławic (jedna wielka 15–20 ly, jedna graniczna widoczna z rdzenia, reszta 4,5–12 ly), rodzaje: emisyjna,
  pyłowa, ciemna, fioletowa; częściej w ramionach, rdzeń czysty.
- ROZGRYWKA: gęstość d = elipsa z miękkim brzegiem × fbm z ziarna mgławicy; prędkość × (1 − 0,5 d), czujniki
  × (1 − 0,7 d) (patrzącego i celu). Układ pogranicza w mgławicy ≥ 0,55 startuje UKRYTY (ziarno 1: 32 układy).
- BURZE: 7–15 komórek w dużych mgławicach, krążą (okres 70–190 s); w burzy wiatr po okręgu (do 0,12 ly/s), paliwo
  × (1 + 0,8 s), czujniki × (1 − 0,5 s), `hazard` = s (w grze — do decyzji).
- OBRAZ: wypieki stylu „mgławica” (6 wariantów nastaw, 1280 × 800, raz przy starcie) jako duszki w elipsach danych +
  MGIEŁKA ROZGRYWKI (TSL, ten sam szum co `nebulaDensityAt` — port hasza u32) — kształt w detalu z wypieku, granica
  spowolnienia z mgiełki.

### Lot, punkty skoku, eksploracja

| wielkość | wartość |
|---|---|
| prędkość przelotowa / nurt (Shift) | 0,2 / 0,32 ly/s |
| przyspieszenie / hamowanie | 0,08 (× poziom napędu) / 0,12 ly/s² |
| rozpęd (napęd 0 → 1 w 1,7 s) | 0 → przelot ~3 s |
| obrót (bezwładność 1,4 / 2,2 rad/s²) | 1,1 rad/s w miejscu, 0,55 przy przelocie, 0,42 w nurcie |
| zawrót o 180° przy przelocie / w nurcie | 6 s, średnica 0,77 ly / 7,7 s, 1,57 ly |
| poślizg w zakręcie / wybieg bez ciągu / hamowanie S | do 0,06 ly/s / 12 s, 0,65 ly / 1,7 s, 0,16 ly |
| sąsiad: mediana / p90 odległości (ziarno 1) | 4,0 ly = 20 s / 7,7 ly = 38 s |
| Słońce → Alfa Centauri | 4,37 ly = 22 s |
| przez rdzeń (~40 ly) / cały sektor (160 ly) | 3,3 min / 13,3 min |
| paliwo | bak 100, 2 jedn./ly → 50 ly (nurt 25 ly); pusty bak — dryf 0,03 ly/s; tankowanie w studni układu rdzenia (demo) |
| czujniki / skan | 6 ly (× mgławica) / 3,5 ly przez 2,5 s |
| studnia układu (punkty skoku na okręgu) | 0,6 ly, wejście w punkt 0,14 ly |

- PUNKTY SKOKU: cztery na okręgu studni pod 45° — NE / NW / SW / SE, jak rogi kwadratu świata układu (12 mln j.; róg
  ~201 AU mapy od gwiazdy, za Kuiperem 125–140). Wejście punktem NE = Atlas w rogu NE świata, kurs do gwiazdy
  (`worldEntryFromJump`); wyjście z układu rogiem SW = punkt SW w strefie + 0,2 ly na zewnątrz (`zoneExitFromWorld`).
- MGŁA EKSPLORACJI: 0 ukryty (w gęstej mgławicy) → 1 gwiazda (barwa, katalog) → 2 zeskanowany (nazwa, planety, pasy) →
  3 odwiedzony (właściciel, kryjówka, brama). Rdzeń znany od startu (mapy rdzenia).

### Floty między układami

- Ziarno 1: 44 floty — 24 konwoje kupieckie (0,13 ly/s, po szlakach rdzenia, cel wagą handlu: Słońce 5, nazwani 2,5,
  reszta 1; postój 8–22 s), 10 patroli (2 na frakcję rdzenia, 0,17 ly/s, krążą po układach frakcji, ścigają piratów do
  40 s w pobliżu rdzenia), 10 band piratów (0,19 ly/s, zasadzka przy szlaku brzegu rdzenia albo przy układzie pogranicza,
  krążenie 25–50 s, pościg do 30 s za konwojem albo graczem, powrót do kryjówki).
- Starcie (< 0,18 ly): siła + los z ziarna floty; napad → konwój bez ładunku ucieka do najbliższego układu rdzenia;
  patrol vs piraci → przegrany znika i wraca z bazy po 150–300 s; przechwycenie gracza → zdarzenie (w grze: scena walki).
- Widoczność dla gracza: w rdzeniu (promień rdzenia + 3 ly) wszystkie floty w drodze (sieć przekaźników), dalej —
  zasięg czujników × mgławice; flota w porcie (w studni układu) niewidoczna.
- Krok stały 0,1 s (10 Hz), losowanie tylko z ziarna floty → determinizm (test: 300 s krokami 0,1 s = `advanceFleets`
  300 s; migawka → ten sam dalszy bieg). Koszt: **36 µs na krok** (44 floty, Node, mediana) = 0,36 ms na sekundę gry.
- Ruch flot: kurs do celu z ograniczonym obrotem (`FLEET_KINDS.turn`: konwój 0,32, patrol 0,48, piraci 0,62 rad/s) i
  przyspieszeniem (`accel` 0,03–0,06 ly/s²), zwalnianie w ostrym zakręcie (do 30% — bez krążenia wokół celu) —
  ciężkie floty zostawiają łuki, nie załamania (uwaga użytkownika 2026-11-08: „za mocno skręca”).
- Skład floty (`fleetComposition`, z id floty, stały w biegu; liczebność `FLEET_SIZE`): konwój — 3 + 3 · siła
  (+0–2) frachtowców (prom, kontenerowiec, frachtowiec dalekiego zasięgu, ciężki) i eskorta 2 · (siła − 1) fregat
  (+ niszczyciel przy sile 3) — 6–19; patrol — ~30 okrętów (użytkownik: „flota patrolowa będzie miała ± 30 statków”;
  22–34: pancernik prowadzi od siły 4, lotniskowiec od siły 4, ~20% niszczycieli, reszta fregaty); piraci — 10–19
  (niszczyciel albo pancernik i fregaty). Ziarno 1: 738 okrętów (patrol średnio 27). Dziś obraz; model floty / doku
  (silniki, paliwo) policzy z tych klas.

## Demo (`dema/mapa-gwiezdna.html`)

- Start: Atlas tuż za punktem NE Układu Słonecznego (jak po wylocie z gry rogiem świata), zoom lotu 190 px/ly; floty po
  90 s rozbiegu. Sterowanie: W / S / A / D, Shift — nurt, kółko — zoom (od całego sektora do 420 px/ly), M — cały sektor,
  LPM — wybór układu (trasa, czas, paliwo), PPM — autopilot do najbliższego punktu skoku układu, E — skok (komunikat:
  `?uklad=<id>&wejscie=<róg>`, bez przejścia).
- Wypieki przy starcie (RTX, headless, 1600 × 900): tło galaktyki 2560 × 1600 ~0,4 s, pierwszy wariant mgławicy ~1,9 s
  (z budową pipeline'ów), kolejne 0,1–0,25 s — razem ~3,1 s; mapa żyje od pierwszej klatki, mgławice dochodzą po kolei.
- Zrzuty: `node scripts/webgpu/mapa-gwiezdna-demo.mjs [--out .tmp/mapa-gwiezdna/<katalog>] [--seed N] [--tylko start,sektor,…]`
  — start, cały sektor, rdzeń, mgławica (cała, w środku, w komórce burzy), punkt skoku i komunikat skoku, pogranicze
  przed i po skanie, pościg piratów, najbliższy zoom; 0 błędów konsoli.

## Wrażenie lotu i statki na mapie (2026-11-08)

Uwagi użytkownika do dema: „słabo czuć, że się leci po mapie” — tło prawie stoi; „chciałbym widzieć jednostki —
Starsector rozwiązał to tak, że w kółku pokazywał uproszczone modele statków z ogonami różnokolorowymi”, „obecnie w demie
statek to strzałka, tak samo NPC”. Przyczyna braku ruchu: tło przesuwało się o ~1/15 ruchu mapy, a przy zoomie lotu
(190 px/ly, przelot 0,2 ly/s = 38 px/s) gwiazdy układów leżą ~760 px od siebie — w kadrze zwykle nic się nie ruszało.

- **Paralaksa w modelu perspektywy** (`dema/mapa-gwiezdna-obraz.js`): warstwa na głębokości k ma skalę s = z / (1 + k·z)
  px na jednostkę (z — px na ly mapy); pod środkiem ekranu zawsze `cam` warstwy, więc zoom nie robi skoków, a oddalenie
  kurczy głębokie warstwy wolniej niż mapę. Ruch warstwy względem mapy przy zoomie lotu:

  | warstwa | k | ruch przy 190 px/ly |
  |---|---|---|
  | wypiek galaktyki + gwiazdy nieba | 0,05 (skala ≥ 10 px/jedn.) | 9,5% |
  | gwiazdy paralaksy 1 / 2 / 3 | 0,02 / 0,008 / 0,003 | 21% / 40% / 64% |
  | mapa (gwiazdy układów, mgławice, ośrodek) | — | 100% |
  | pył przed kamerą | ×1,35 | 135% |

  Warstwy gwiazd gasną, gdy komórka na ekranie spada poniżej 16–34 px (cały sektor — zostaje samo niebo).
- **Ośrodek międzygwiezdny** (tylko obraz, bez wpływu na grę): słabe włókna pyłu przypięte do mapy 1:1 — duże ~3 ly
  (grzbiety fbm z przesunięciem dziedziny) i drobne ~0,7 ly (te niosą wrażenie ruchu; tylko z bliska, od ~25 px/ly),
  wolno płyną (0,02–0,06 ly/s). Barwy chłodne (turkus → indygo) — mgławice rozgrywki są czerwono-fioletowe. Siła
  0,25 na mapie sektora → 1 w locie.
- **Pył przed kamerą**: drobiny w warstwie ×1,35, rozciągnięte w smugi z prędkości kamery (0,15 s × 0,65–1,35);
  gęstość × (1 + 2,2 · mgławica + 3 · burza) — w mgławicy „gęsto”.
- **Kamera lotu**: sprężyna krytycznie tłumiona (ω = 2,6) za punktem 2,5 s przed statkiem (najwyżej 22% kadru — widać,
  dokąd się leci), zoom −10% przy pełnej prędkości i −7% w nurcie, drżenie w burzy 2,5 px × siła burzy.
- **Statki na mapie** (`dema/mapa-gwiezdna-floty.js`): sylwetki z sprite'ów kadłubów gry (12: Atlas, fregata /
  niszczyciel / pancernik Terra i piratów, lotniskowiec, prom, kontenerowiec, frachtowiec dalekiego zasięgu, ciężki
  frachtowiec) w jednym atlasie z mipmapami; skład z `fleetComposition`; szyk — prowadzący z przodu, za nim rzędy
  (okręty klinem do 6 w rzędzie, konwój kolumną po 3), co drugi rząd przesunięty, drobny rozrzut z hasza. Długość
  ikony w px CSS przy zoomie lotu (Atlas 24, fregata 7, niszczyciel 9, pancernik 12, lotniskowiec 13, frachtowce
  6–10,5 — małe jak na mapie Starsectora; uwaga użytkownika: „statki wciąż za duże”) × skala √(z / 190) w
  [0,42; 1,35]; patrol ~30 okrętów ≈ 60 × 45 px. Kółko floty w barwie frakcji (pościg — wyraźniej), nazwa nad
  kółkiem od 80 px/ly.
- **Ogony**: historia 32 próbek co 0,075 s (2,4 s; życie 2,3 s — „lekko za długie” przy 3,4 s) na flotę w buforze
  storage (47 wierszy × 34 vec4 ≈ 26 KB na klatkę). Wstęga liczy się w shaderze: punkt = położenie floty w chwili
  próbki + przesunięcie statku w szyku obrócone kursem z tej chwili (px → ly przez bieżący zoom) — ogony zgadzają się
  przy każdym przybliżeniu, a szyk w zakręcie zostawia łuki; kołysanie w szyku lekko je faluje. Jasność z wieku próbki
  i prędkości odcinka (flota w porcie albo w zasadzce nie ciągnie ogona), na statek × min(1, 2,6 / √liczebność) —
  30 ogonów obok siebie nie robi plamy; połowa szerokości ≥ 1,4 px (węższa „paciorkuje” pod MSAA). Barwy: frakcja,
  piraci czerwoni, gracz turkus; głowa ogona HDR (bloom). ~740 statków → ~24 tys. odcinków na jeden rysunek.
- **Eskorta gracza** (klawisz F): Atlas + 2 niszczyciele + 5 fregat w szyku — podgląd floty gracza na mapie;
  prędkość i paliwo bez zmian (model — § „Dok międzygwiezdny”).
- **Lot** (`stepShip`, uwaga użytkownika: „fizyka za prosta, za mocno skręca, nie czuć, że statki lecą w
  nadprzestrzeni”): napęd rozkręca się, obrót ma bezwładność i limit malejący z prędkością, w zakręcie statek znosi
  (poślizg), bez ciągu ośrodek go hamuje — liczby w tabeli § „Lot, punkty skoku, eksploracja”. HUD pokazuje poziom
  napędu; autopilot to regulator kursu z tłumieniem prędkości kątowej (samo P kołysało).
- Zrzuty CDP: `.tmp/mapa-gwiezdna/feel2/` (pełny przebieg, m.in. `11-floty-z-bliska.png`, `12-eskorta-nurt-zakret.png`)
  i `.tmp/mapa-gwiezdna/feel3/` (po strojeniu ośrodka). Harness: `runFrames` liczy wszystkie klatki, a RYSUJE tylko
  ostatnią, w nowej klatce rAF — pass sceny three (`PassNode`) renderuje się raz na klatkę rAF (pułapka 44, reguła
  `webgpu-tsl`); zrzuty sprzed 2026-11-08 miały obraz GPU z pierwszej klatki serii pod nakładką 2D z ostatniej.

## Dok międzygwiezdny (kierunek użytkownika 2026-11-08 — do zaprojektowania)

Użytkownik: „my też będziemy mieli floty — ale myślę, że inaczej, dorobimy »transporter« międzygwiezdny, taki latający
dok, do którego się wepną statki”; „pojedynczy statek też powinien mieć możliwość latania, flota też”; „dock łączyłby
wszystkie statki (paliwo ze wszystkich statków) i ładował to w pojedynczy silnik tego docku = większy zasięg; flota,
czyli np. 10 statków, 10 silników na każdy = szybciej zużywa paliwo”.

Propozycja modelu (do potwierdzenia; dziś w demie tylko podgląd eskorty, paliwo jak dla samego Atlasa):

| tryb | paliwo | zużycie na ly | prędkość |
|---|---|---|---|
| sam statek | zbiornik statku | silnik statku | statku |
| flota (N statków osobno) | zbiorniki statków | suma silników (≈ N × więcej) | najwolniejszego |
| dok (statki wpięte) | wspólna pula wszystkich zbiorników + doku | jeden silnik doku | doku (wolniej?) |

Dane już są: skład floty (`fleetComposition` → klasy `FLEET_HULL_CLASSES`); do dopisania `fuelPerLy` i `tank` klasy oraz
`stepShip` z zużyciem grupy. Pytania: prędkość i pojemność doku (ile kadłubów, jakich klas), gdzie się wpina (port /
strefa, ile trwa), co przy przechwyceniu (dok bezbronny, eskorta poza dokiem?), czy dok jest do kupienia, jak wygląda
na mapie (jedna duża sylwetka z jednym ogonem).

## Opis układu → wpis rejestru (`src/game/sector/sectorRegistry.js`, 2026-11-08)

Rejestr układów gry (`STAR_SYSTEMS`, `src/data/starSystems.js`, reguła `uklady-gwiezdne`): jeden układ na stronę, id ciał
w grze LOKALNE ('earth'), globalny id na mapie = `globalBodyId(idUkładu, idLokalny)` = `<idUkładu>:<idLokalny>`.

- `systemRegistryEntry(sector, id, { handmade })` — funkcja CZYSTA (ten sam sektor i id → ten sam zamrożony wpis):
  - `id`, `name` (nazwa układu), `label` — nazwa WIELKIMI literami (≤ 14 znaków, dłuższa — katalog albo pierwsze słowo:
    'TAU CETI', 'ALFA CENTAURI');
  - `star`: `{ id: 'sun', spectral, r, color: { core, mid, rim } }` — widmo prawdziwe u nazwanych ('G2V', 'A1V'…), u
    proceduralnych klasa + podklasa z ziarna ('K3V', 'K5III', 'DA2', 'PSR'), `r` = tarcza klasy (G = 200 tys. jak
    Słońce, O 300 tys., M 130 tys., olbrzym 380 tys., biały karzeł 60 tys.), barwy tarczy klasy (G = barwy Słońca gry);
  - `planets`: format `systemMap.js` — `{ id: 'p<n>', name: '<układ> b|c|d…', baseR, orbitAU, type, seed }`; `type` z listy
    wspólnej z generatorem planet (obejmuje dawne 'rocky' / 'terran' / 'gas'), `seed` dla generatora; nazwy bez
    'earth' / 'mars' / 'jupiter' (gra dopasowuje po nich ring „Halo” — `normalizeRingPlanetKey`, test); pierwsza
    orbita za studnią gwiazdy w skali Słońca (`minOrbitAu`: tarcza × 1,1 + 60 tys. j., AU mapy = 42 253,5 j.);
  - `moons: []`, `home: null`, `handmade: false`;
  - dodatki (gra może pominąć): `companion` (gwiazda towarzysząca: `{ id: 'sun-b', r, color }`), `belts`
    (`{ id: 'pas<n>', kind: 'asteroid' | 'ice', innerAU, outerAU }`), `sector` (`seed`, `version`, położenie, strefa,
    frakcja, katalog, mgławica, kryjówka piratów, brama).
- Słońce: wpis ręczny podaje wołający (`{ handmade: { sol: SOL_SYSTEM } }`); bez niego `systemRegistryEntry(…, 'sol')` →
  null. Moduł nie importuje `starSystems.js` — rejestr może budować się z sektora bez cyklu importów.
- `sectorRegistryEntries(sector, { handmade })` — cały sektor jako { id: wpis } (kolejność układów sektora);
  `localBodyId('hf-0042:p3')` → 'p3'.
- Sprawdzone testem (`tests/sectorRegistry.test.mjs`): `buildSystemMap(140, { planets, sunRadius: star.r })` na każdym
  wpisie — orbity rosną, każda planeta za studnią gwiazdy (`sunWellRadius`) i w świecie 12 mln j.;
  `globalBodyId(wpis.id, planeta.id)` = id planety w sektorze; `resolveStarSystemId('?uklad=Tau-Ceti', …, wpisy)` wybiera
  układ.
- Do decyzji przy wpięciu: skala świata układu proceduralnego — gra liczy AU z najdalszego pasa (`getOuterAsteroidEdgeAU`
  czyta pasy Słońca); propozycja: układ proceduralny w skali Słońca (`auInWorldUnits` = 42 253,5) i pasy z `belts`
  wpisu. Księżyce — generator sektora ich nie robi (propozycja: księżyce olbrzymów z ziarna planety, kolejny krok).

## Wpięcie w grę (propozycja)

1. **Tabela układów** (`src/data/starSystems.js`, orkiestrator): `STAR_SYSTEMS` = `sectorRegistryEntries(generateSector({
   seed }), { handmade: { sol: SOL_SYSTEM } })` ze stałym ziarnem kampanii (§ wyżej); świat z opisu — planety przez
   generator planet `src/3d/planetGen/` (`type`, `seed`), pasy z `belts`, gwiazda: `star.r`, `star.color`.
2. **Strefa jako tryb strony**: `?strefa=1` (albo `location.kind = 'zone'` w zapisie) ładuje lekką scenę strefy zamiast
   świata układu (bez planet, ringów, stacji, pasa) — obraz jak w demie, przez `Core3D` (warstwy dema → moduł
   `src/3d/sector/` z rozgrzewką; reguła `webgpu-tsl`). Wypieki (~3 s) — cache WebP jak `sky-equirect.webp` albo
   wypiek na ekranie ładowania.
3. **Wyjście z układu**: róg świata za Kuiperem = punkt skoku; gracz w rogu → „opuść układ” → zapis → przeładowanie do
   strefy w `zoneExitFromWorld(sector, id, x, y)`.
4. **Wejście do układu**: punkt skoku w strefie → E → zapis (`uklad`, `wejscie`) → przeładowanie z id układu → Atlas w
   `worldEntryFromJump(róg)`.
5. **Zapis gracza**: `{ sectorSeed, sectorVersion, location: { kind: 'zone', x, y, vx, vy, heading } | { kind: 'system',
   id, corner }, fuel, zoneClock, exploration: serializeExploration(), fleets: fleetSnapshot() }`.
6. **Czas**: po powrocie do strefy floty przewijane o czas spędzony w układzie (`advanceFleets`, np. do 30 min =
   18 tys. kroków ≈ 0,7 s — albo przewijanie rzadszym krokiem).
7. **Starcie w strefie** (przechwycenie przez piratów): mały pusty świat bitwy z flotą bandy, po walce powrót do strefy.
8. **Gospodarka**: konwój, który dotarł do układu, rozlicza się przy wejściu gracza do tego układu (ładunek → rynek
   `addMarket` / `stockDelta`); układy bez gracza — uproszczone (decyzja użytkownika).

## Ekonomia wielu układów — decyzje użytkownika (ankieta 2026-11-08, projekt E18)

Źródło: `docs/PROPOZYCJA-ekonomia-ukladow.md` § 10.2a (commit fa74e0d9). Wdrożą je zadania E19–E21 planu ekonomii
(`docs/PLAN-ekonomia-rynki.md`); zmiany w `src/game/sector/` (zwłaszcza `sectorFleets.js`) idą przez sesję mapy
gwiezdnej albo za jej zgodą. Do czasu wdrożenia kod sektora działa jak w § „Floty między układami”.

- **D9 — cel konwoju:** przy odlocie konwój losuje 3 układy wagą handlu (dziś: Słońce 5, nazwani 2,5, reszta rdzenia 1)
  i leci do tego z najlepszą łączną marżą; ładunek z różnic cen modeli gospodarek w tle (§ 5.2 projektu). Gdy żaden
  cel nie daje marży — dzisiejsze losowanie wagą handlu.
- **D10 — przewijanie flot po powrocie do strefy:** nieobecność do 10 min — krok 0,1 s jak dziś; powyżej 10 min — krok
  1 s (10 h: ~0,4 s zamiast 3,8 s). Ta sama długość nieobecności zawsze tym samym krokiem (determinizm); handel liczy się
  w zdarzeniach odlotu i przybycia, więc krok nie zmienia rozliczeń. Zastępuje „albo przewijanie rzadszym krokiem” z
  punktu 6 § „Wpięcie w grę”.
- **D11 — rynków granicznych NIE MA:** konwój wchodzi do układu rogiem świata (punkt skoku, § „Lot, punkty skoku,
  eksploracja”) i leci prosto do rynków planet — ruch ma być przy planetach.
- **D12 — banda piratów NIESIE łup do kryjówki:** rekord floty piratów ma ładunek, własny i zrabowany (dziś napadnięty
  konwój ucieka bez ładunku, a pole `loot` znaczy tylko „jest co łupić”). Gracz, który zobaczy napad i pokona bandę
  (scena walki w strefie — otwarta decyzja 8), może zabrać jedno i drugie (kontenery-łup, reguła `kontenery-lup`).
- Kontekst z tej samej ankiety: **D5** — układy pogranicza bez gospodarki (pola wydobywcze dla gracza, opuszczone
  placówki z łupem); **D7** — skala gospodarki ×60 wszędzie.

## Otwarte decyzje użytkownika (rekomendacja w nawiasie)

1. Rozmiar: 160 układów w 160 × 100 ly, rdzeń ~27 (tak; więcej — przez `count`, gęstość zostaje).
2. Tempo: 0,2 ly/s — sąsiad ~20 s, sektor ~13 min (tak — rząd Starsectora).
3. Paliwo: zasięg 50 ly, tankowanie w rdzeniu (tak + rzadkie stacje paliwowe na pograniczu).
4. Prawdziwi sąsiedzi Słońca w rdzeniu (tak).
5. Bramy warp: natychmiastowe przeskoki między 7 bramami rdzenia za opłatą, dostęp od reputacji frakcji (tak, później).
6. Burze: wiatr + paliwo + utrata gotowości / uszkodzenia jak CR w Starsectorze (tak; dziś tylko wiatr i paliwo).
7. Widoczność flot: rdzeń — wszystkie (przekaźniki), pogranicze — czujniki (tak).
8. Przechwycenie przez piratów → scena walki w strefie (tak, osobny etap).
9. Ukryte układy w gęstych mgławicach (~20% pogranicza) (tak).
10. Konwoje niosą ładunek między gospodarkami układów — ROZSTRZYGNIĘTE 2026-11-08 (D9, D11, D12 w § „Ekonomia wielu
    układów”).
11. Dok międzygwiezdny — tryby: sam statek / flota (zużycie = suma silników) / dok (wspólna pula paliwa, jeden silnik)
    (tak — model w § „Dok międzygwiezdny”; do decyzji prędkość i pojemność doku).
12. Ośrodek międzygwiezdny w strefie — słabe chłodne włókna przypięte do mapy, jak chmury nadprzestrzeni Starsectora
    (tak; siłę ocenić w ruchu — mnożnik `image.mul.ism`).
13. Ciężki lot: rozpęd ~3 s, zawrót 6 s przy przelocie, poślizg w zakręcie (tak; strojenie `SECTOR_FLIGHT` po próbie w
    ruchu — `turn`, `turnAccel`, `slip`, `spoolUp`).
14. Liczebność flot: patrol ~30, piraci 10–19, konwoje 6–19 (tak; siła w starciu nadal z `strength` — przeliczenie
    starcia na skład floty razem z modelem doku).

## SPEC wdrożenia w grze (2026-11-24, sesja prowadząca)

Stan: w budowie na gałęzi `strefa/integracja` (worktree `statki/strefa-integracja`); do main wchodzi na słowo
użytkownika. Ta sekcja zastępuje punkty 2–7 § „Wpięcie w grę”; punkt 8 (gospodarka) zostaje dla E19–E21. Zmiana
ustaleń w trakcie budowy → poprawka TUTAJ (sesje robocze czytają tę sekcję, nie rozmowę).

### Rozstrzygnięcia

- Otwarte decyzje 1–4, 6–9 i 12–14 przyjęte jak w rekomendacji. Bramy (5) i dok międzygwiezdny (11) — poza tym
  wdrożeniem. Burze (6): w grze wiatr i paliwo jak w module; utrata gotowości — później.
- PALIWO: bak 100, 2 jedn./ly, nurt × 2. Pełny bak przy każdym przylocie do układu rdzenia (układ z właścicielem);
  na pograniczu tylko z łupu (ogniwa paliwa w kontenerach band). Pusty bak — dryf 0,03 ly/s.
- SKRZYDŁO: Atlas leci po strefie sam. Skrzydło to okręty z wezwań wsparcia (`Fleet.ships`, na starcie puste) — przy
  skoku w strefę dostają POWRÓT (odlot warpem), po drugiej stronie gracz wzywa je jak dziś w układzie bez domu (przylot
  od punktu wejścia). To, co jest na pokładzie Atlasa (eskadry myśliwców, fregata zwiadu, drony), leci z nim. W bitwie
  w strefie wezwania działają tak samo.
- FLOTY LICZĄ SIĘ NA ŻYWO w każdym trybie (układ, strefa, bitwa): `stepFleets` w pętli gry (0,36 ms na sekundę gry);
  gracz poza strefą = `player.active = false`. Podgląd mapy z układu pokazuje więc floty „teraz”, a powrót do strefy
  niczego nie przewija. D10 (krok przewijania) obowiązuje tam, gdzie zegar strefy skacze: zapis bez bloku strefy
  (rozbieg 90 s) i przyszłe przeskoki czasu — jedna funkcja `advanceZoneClock(sekundy)` z progiem 10 min.
- Zapis gracza zostaje w wersji 1 — blok strefy jest opcjonalny (stare zapisy ważne).

### Tryby strony i granice przeładowań

STRONA — świat zbudowany przy starcie, stały do przeładowania:

- strona UKŁADU: `?uklad=<id>` (jak dziś);
- strona PUSTKI: `?strefa=1` — świat bez planet, pasów, stacji i treści ręcznej; gwiazda nierysowana, światło
  kierunkowe zostaje (kadłuby oświetlone), niebo = tło strefy. Wpis `VOID_SYSTEM` (`id: 'pustka'`) w
  `src/data/starSystems.js`, poza `allStarSystems()`.

TRYB — zmienia się w biegu (`ZoneMode.mode`):

| tryb | co liczy gra | co rysuje Core3D | strona |
|---|---|---|---|
| `system` | świat układu | passy układu | układu |
| `zone` | lot w strefie i floty; świat strony ZAMROŻONY | scena strefy | układu albo pustki |
| `battle` | świat pustki (zwykła gra) | passy układu z tłem strefy | pustki |

PODGLĄD mapy gwiezdnej z układu nie jest trybem: gra liczy układ dalej (jak przy otwartym CIC), Core3D rysuje scenę
strefy.

| przejście | przeładowanie strony |
|---|---|
| wylot z układu → strefa | NIE |
| strefa → układ strony (ten pod spodem) | NIE |
| strefa → inny układ | TAK (`?uklad=<id>&wczytaj=1&przejscie=arrive`) |
| strefa → bitwa, strona pustki | NIE |
| strefa → bitwa, strona układu | TAK (`?strefa=1&wczytaj=1&przejscie=intercept`) |
| bitwa → strefa | NIE |
| mapa układu (CIC) ↔ mapa gwiezdna | NIE |
| F5 albo „Wczytaj” w strefie | strona układu `lastSystemId` z trybem strefy od startu; strona pustki, gdy adres ją wskazuje |

- Wylot bez przeładowania jest przyjęty POD WARUNKIEM pomiaru kosztu (pamięć GPU i CPU strony z układem i strefą,
  wykonalność zamrożenia) — wynik w § „Pomiar kosztu”. Wariant zapasowy: wylot z przeładowaniem do strony pustki — te
  same haki, faza `hold` przechodzi przez ekran ładowania. Dlatego etap 1A ZACZYNA od strony pustki i trybu strefy na
  niej (potrzebne w obu wariantach), a zamrożenie układu robi po wyniku pomiaru.
- ZAMROŻENIE świata strony w trybie `zone`: twarda gałąź na początku klatki — nie liczą się `physicsStep` ani
  aktualizacje modułów świata; worker ruchu v2 wstrzymany; dźwięki świata wyciszone; autozapis działa; Atlas stoi w
  rogu wylotu z prędkością 0. ODMROŻENIE: zegary bez skoku dt, Atlas w rogu wejścia (`systemEntrySpawn(…, { corner })`),
  kamera i początek pul efektów na nowym miejscu.

### Scenariusze przejść

> ZMIANA 2026-11-25 (decyzja użytkownika): wyzwalanie P1 i P2 — GRANICA UKŁADU zamiast punktów skoku i klawisza Enter;
> obowiązuje § „Granica układu zamiast punktów skoku” na końcu tej sekcji. Opisy P1 / P2 niżej zostają jako zapis
> pierwszej wersji (fazy `hold` / `settle`, przeładowanie i zapis — bez zmian). P3, P4, P5 bez zmian.

Czasy to wartości startowe — stroi je sesja efektów w demie. Sterowanie zablokowane od `charge` do początku `settle`.
Każde przejście działa też z efektem domyślnym `fade` (§ „Haki przejść”).

**P1. Wylot (układ → strefa), ~7 s, bez przeładowania.** Warunek: Atlas w strefie punktu skoku (okrąg 60 tys. j.
wokół `worldEntryFromJump(róg)`), zwykły lot, bez blokady masy (wróg bliżej niż 12 km). Punkty skoku widać w CIC, na
radarze i w HUD-zie. Start: akcja „skok w strefę” albo automatycznie na końcu TRAVEL TO do punktu skoku, gdy jest
wyznaczona trasa.

- `charge` 2,5 s — Atlas obraca się dziobem od gwiazdy, dysze WARP żarzą się, HUD układu gaśnie, skrzydło dostaje POWRÓT.
- `out` 2 s — wylot „jak w Gwiezdnych Wojnach” (istniejący efekt skoku gracza), Atlas przyspiesza ku rogowi; na końcu
  błysk zakrywa kadr.
- `hold` ≥ 0,1 s — zamrożenie układu, scena Core3D → strefa, statek strefy w `zoneExitFromWorld`, kurs na zewnątrz,
  prędkość przelotowa.
- `in` 2 s — kamera odjeżdża z bardzo bliska (2000 px/ly) do zoomu lotu (190 px/ly); gwiazda układu maleje za rufą do
  znaku na mapie, ogon Atlasa się rozwija.
- `settle` 0,5 s — wchodzą HUD strefy, floty i etykiety; sterowanie wraca.

**P2. Przylot (strefa → układ).** Warunek: statek w punkcie skoku układu (`jumpPointAt`, 0,14 ly), układ co najmniej
`SEEN`; akcja „skok do układu”. Autopilot do punktu skoku jak w demie (PPM).

- `charge` 1 s — kurs na gwiazdę, HUD strefy gaśnie.
- `out` 1,5 s — kamera wjeżdża w gwiazdę układu (zoom do 2000 px/ly), smugi tunelu, błysk.
- `hold` — (a) układ strony: odmrożenie, Atlas w rogu, ≥ 0,1 s; (b) inny układ: zapis (`location: system`),
  przeładowanie, ekran ładowania w wyglądzie „tunel” (barwy i kierunek smug jak koniec `out`; nazwa celu, klasa
  gwiazdy, właściciel, postęp) — ~10 s układ proceduralny, dłużej Słońce.
- `in` 2,5 s — przylot „jak w Gwiezdnych Wojnach”: Atlas wychodzi z warpa w rogu z pędem (`warpExitMomentum`, ślizg),
  kurs na gwiazdę.
- `settle` 0,5 s — HUD układu; pierwszy przylot: eksploracja `VISITED`, podpis układu.

Razem ~5,5 s bez przeładowania; z przeładowaniem 2,5 s + ładowanie + 3 s.

**P3. Mapa układu (CIC) ↔ mapa gwiezdna, ~0,7 s, bez przeładowania.** Z CIC: oddalenie poza najdalszy zoom albo
klawisz mapy gwiezdnej. Mapa układu kurczy się do punktu i gaśnie, mapa gwiezdna odjeżdża od gwiazdy tego układu
(420 → 190 px/ly). Z powrotem: przybliżenie na układ strony ponad najbliższy zoom albo ten sam klawisz. Podgląd:
kamera swobodna (przesuw, zoom do całego sektora), LPM — wybór układu (trasa, czas, paliwo, ostrzeżenie „bez powrotu”),
„WYZNACZ KURS” zapisuje cel trasy; w układzie HUD wskazuje wtedy róg zwrócony ku celowi, a TRAVEL TO prowadzi do niego.
W trybie strefy ta sama mapa otwiera się tym samym klawiszem (kamera odrywa się od statku, lot trwa).

**P4. Przechwycenie albo atak → bitwa.** Ostrzeżenie: zdarzenie `poscig` z celem „gracz” — alarm w HUD-zie strefy
(„Pościg: banda X, kontakt za ~N s”), czerwony ogon bandy. Gracz może uciec jeszcze w strefie: nurt (0,32 wobec
0,19 ly/s), mgławica (czujniki), skok do układu. Start: zdarzenie `przechwycenie` albo atak gracza (akcja „atakuj” na
widoczną bandę piratów bliżej niż 0,35 ly).

- `charge` 1,2 s — alarm, kamera dojeżdża do Atlasa i bandy (420 px/ly), ogony zbiegają się.
- `out` 1,3 s — zerwanie tunelu: smugi łamią się, błysk w barwie bandy.
- `hold` — strona pustki: budowa spotkania, ≥ 0,1 s; strona układu: zapis (`location: battle`), przeładowanie do
  pustki, ekran ładowania „tunel zerwany”.
- `in` 2,5 s — Atlas wychodzi z warpa z pędem; tło strefy (z mgławicą, jeśli w niej jest).
- `settle` ~5 s — okręty wroga wychodzą z warpa w szyku 8–14 km od Atlasa (`warpTraffic`, `noteCameraDirectorCue`),
  kolejne fale później; sterowanie wraca na początku `settle`.

**P5. Bitwa → strefa, ~6 s, bez przeładowania.** Warunek: żaden wrogi okręt bliżej niż 30 km (po zwycięstwie zawsze).
Akcja „skok w strefę”: `charge` 2,5 s i `out` 1,5 s jak P1; `hold` — wynik do flot sektora, sprzątnięcie świata bitwy;
`in` 1,5 s — odjazd kamery nad miejsce bitwy w strefie (to samo x, y, kurs Atlasa); `settle` 0,5 s.

### Lot i HUD strefy w grze

- Lot, paliwo, czujniki, skan i mgła eksploracji 1:1 z modułu (`stepShip`, `SECTOR_FLIGHT`, `updateExploration`).
  Sterowanie przez akcje (`INPUT_ACTIONS`): ciąg, obrót, nurt, skok, skan, mapa, atak, autopilot do punktu skoku.
- KLAWISZE (układy w `INPUT_ACTIONS`, podpowiedzi przy kursorze): `M` w układzie — cykl gra → CIC → mapa gwiezdna → gra
  (pierwsze naciśnięcie jak dziś otwiera CIC; `Tab` — CIC bez zmian, z mapy gwiezdnej wraca do CIC); `M` w strefie —
  mapa gwiezdna. `Enter` — skok (układ → strefa w punkcie skoku, strefa → układ). W strefie: `X` skan, `F` atak na
  bandę, `T` autopilot do celu trasy, `R` „wyznacz kurs”, LPM — wybór układu, PPM — autopilot do najbliższego punktu
  skoku.
- HUD (kursor jako centrum informacji, bez ramek): paliwo i okrąg zasięgu, prędkość i poziom napędu, warunki (mgławica
  %, burza), cel trasy (czas, paliwo), alarm pościgu, podpis najbliższego układu i punktów skoku. Etykiety i znaczniki
  rysuje nakładka 2D strony; tło, mgławice, gwiazdy układów, szlaki, floty i ogony — Core3D.
- Widoczność flot i poziomy eksploracji jak w module — obraz i UI nie pokazują nic ponad poziom.

### Zapis

`buildPlayerSave` dostaje opcjonalny blok `zone`. Brak bloku = gracz w układzie `systemId`, pełny bak, eksploracja
startowa, floty od zera z rozbiegiem 90 s.

```
zone: {
  v: 1, sectorSeed, sectorVersion,        // inne niż w grze → blok odrzucony, reszta zapisu ważna
  location:
      { kind: 'system', id, corner }                                         // corner: róg ostatniego wejścia albo null
    | { kind: 'zone', x, y, vx, vy, heading, omega, drive, lastSystemId }    // ly, stan `stepShip`
    | { kind: 'battle', x, y, heading, fleetId, initiator, lastSystemId },   // spotkanie od początku
  fuel, clock,                            // zegar strefy [s] = czas flot
  exploration,                            // serializeExploration()
  fleets,                                 // fleetSnapshot()
  route: { targetId } | null
}
```

- Pole główne `systemId` = układ strony albo ostatnio opuszczony (`lastSystemId`) — F5 bez adresu buduje ten układ;
  `player.x / y` w trybie strefy = róg wylotu.
- Wczytanie: `system` — jak dziś (inny układ niż strona → przeładowanie); `zone` — na stronie `lastSystemId` albo
  pustki tryb strefy od startu, na innej stronie przeładowanie do `?strefa=1&wczytaj=1`; `battle` — strona pustki,
  spotkanie od początku (skład wroga minus `losses`).
- Autozapis razem z zapisem gracza; dodatkowo zapis przed każdym przeładowaniem przejścia. W trakcie bitwy zapis
  trzyma stan z początku spotkania.
- Zapis ekonomii (`economy`) bez zmian — Słońca.

### Model walki

- KTO PRZECHWYTUJE: bandy piratów (`kind: 'pirate'`) — zdarzenie `przechwycenie` po pościgu (wzrok 4,5 ly × mgławice,
  pościg do 30 s, kontakt 0,18 ly). Patrole i konwoje gracza nie atakują. Od 2026-12-01 przechwycenie otwiera ROZMOWĘ
  (walka dopiero z wyboru „Walcz”) — § „Spotkania flot — rozmowa przed walką” niżej.
- ATAK GRACZA: w tej wersji tylko na bandy piratów — z rozmowy (kontakt F → „Atakuj”). Atak na konwoje i patrole —
  później, z piractwem gracza i reputacją.
- SKŁAD WROGA: `fleetComposition(flota)` minus `losses`; klasy → kadłuby gry z tabeli `src/data/fleetHulls.js`
  (piraci / frakcja × fregata, niszczyciel, pancernik, lotniskowiec; wybór z hasza id floty i indeksu), uzbrojenie
  `equipNpcWeapons`. Na polu naraz najwyżej 12 okrętów wroga; reszta składu dochodzi falami z warpa, gdy na polu
  zostaje mniej niż 8 (liczby do strojenia po bitwie próbnej).
- ŚWIAT BITWY: strona pustki, okolica środka świata; Atlas wychodzi z warpa z pędem zgodnie ze swoim kursem ze strefy,
  wróg — od strony, z której gonił.
- UCIECZKA: skok w strefę dostępny, gdy żaden wrogi okręt nie jest bliżej niż 30 km (zerwanie kontaktu: dopalacz,
  hipercruise po wyjściu z blokady masy 12 km). Ładowanie skoku = faza `charge` P5.
- WYNIK → `applyPlayerBattle(state, sector, fleetId, { outcome, destroyed })` w `sectorFleets.js` (czyste,
  deterministyczne, z testem):
  - `victory` (cały skład zniszczony) — flota `GONE` z czasem powrotu jak przegrany starcia flot, `loot = false`,
    `losses = 0` po powrocie z bazy;
  - `escape` — flota zostaje w miejscu bitwy, `losses += destroyed`, `playerCooldown` 60 s, dalej jak dziś (powrót do
    kryjówki);
  - `defeat` (Atlas zniszczony) — zwykła śmierć gracza i „Wczytaj” (spotkanie od początku).
- Nowe pole floty `losses` (zniszczone okręty): inicjalizacja w `createFleets`, obraz mapy rysuje skład bez strat, siła
  w starciach flot × (1 − `losses` / liczebność).
- ŁUP (D12 w wersji do czasu E19–E21): manifest bandy z hasza id floty — zapasy własne (ogniwa paliwa strefy,
  amunicja, części) zawsze, ładunek zrabowany (towary z `resources.js`), gdy `loot === true`. Manifest dzielony na
  okręty; zniszczony okręt wyrzuca swoją część jako kontenery-łup (reguła `kontenery-lup`, zbiórka wiązką albo dronami
  do `PLAYER.cargo`). Podniesione ogniwo paliwa = paliwo strefy +10, bez miejsca w ładowni.

### Haki przejść (API)

Stan przejścia trzyma gra (`src/game/zone/zoneTransitions.js`, czysty automat):

```
transition = { kind, phase, u, t, seed, cover, dirX, dirY, tintR, tintG, tintB, reload, p6, p7, targetName, … }
kind:   'depart' | 'arrive' | 'intercept' | 'disengage' | 'mapOpen' | 'mapClose'
phase:  'charge' → 'out' → 'hold' → 'in' → 'settle'       // u = 0…1 w fazie, t = sekundy od startu
pola:   płaskie; dirX, dirY (kierunek lotu na ekranie), tintR / G / B (barwa gwiazdy celu albo bandy, 0…1),
        reload (0 / 1), p6 = indeks układu-kotwicy (gwiazda wylotu, celu albo mapy; −1 brak), p7 = indeks
        floty-kotwicy (banda; −1 brak); napisy (targetName…) zostają po stronie gry — do renderu idą liczby
```

- ZAKRYCIE liczy GRA: wpis rejestru niesie czystą funkcję `cover(phase, u)` → 0…1, automat wpisuje wynik do
  `transition.cover`, a obraz efektu (także w workerze) rysuje zgodnie z tą liczbą — `cover = 1` znaczy kadr zakryty
  w całości. Tak gra wie, kiedy wolno przełączyć scenę, bez odpowiedzi z renderu.
- Efekt = wpis rejestru: `ZoneTransitionFx.register(kind, { durations: { charge, out, in, settle }, minHold, cover })`.
  Obraz efektu czyta stan przejścia (strona: `ZoneMode.transition`; render: `RenderWorld.zoneTransition` z bloku
  migawki) i oddaje ZAKRYCIE `cover` 0…1.
- Gra przełącza scenę, zamraża, teleportuje, zapisuje i przeładowuje TYLKO w `hold`, przy `cover = 1`. `hold` trwa do
  końca pracy gry, nie krócej niż `minHold`.
- Przeładowanie w `hold`: adres niesie `przejscie=<kind>`, a `sessionStorage['hullfall.przejscie']` — `{ kind, seed,
  params }`. Nowa strona zaczyna przejście od `hold` (ekran ładowania w wyglądzie efektu: `ZoneLoadingLook[kind]`, DOM
  albo kanwa 2D, bez Core3D) i wchodzi w `in`, gdy gra narysowała pierwszą klatkę pod zakryciem.
- Efekt domyślny `fade` dla każdego rodzaju: `out` 0,35 s do czerni, `in` 0,35 s, pozostałe fazy 0, zwykły ekran
  ładowania. Etapy 1A i 2 działają na `fade`; etap 3 podmienia wpisy rejestru.
- Dźwięk i kamera słuchają `onPhase(kind, phase)`.

### Etapy i granice plików

| etap | sesja | własność |
|---|---|---|
| 1A tryb strefy | Opus | `index.html` (blok „STREFA MIĘDZYGWIEZDNA” i cały klej), `src/game/zone/**`, `src/ui/zone/**`, `src/game/playerSave.js`, strona pustki w `src/data/starSystems.js`, `src/game/systemEntry.js`, akcje wejścia, `scripts/webgpu/podroz-gra.mjs`, testy |
| 1B obraz strefy | Opus | `src/3d/sector/**`, przełącznik sceny w `src/3d/core3d.js`, blok migawki strefy w `src/render/**` i `render.worker.js`, rozgrzewka, wypieki |
| 2 bitwa (po 1A) | Opus | `src/game/zone/zoneBattle.js`, `src/data/fleetHulls.js`, blok „BITWA W STREFIE” w `index.html`, `applyPlayerBattle` i `losses` w `sectorFleets.js` |
| 3 efekty przejść | Fable | `dema/przejscia-strefy.*`, `src/3d/zoneFx/**`, wygląd ekranu ładowania przejść |

- STYK 1A ↔ 1B = moduł `src/3d/sector/zoneView.js` (pisze 1B, woła 1A z `index.html`):
  - `ZoneView.init(sector, fleets)` — raz; rejestruje rozgrzewkę i wypieki, czyta rzeczy stałe (układy, mgławice,
    szlaki, skład flot);
  - `ZoneView.setActive(on)` — scena strefy zamiast passów układu (oba tryby renderu);
  - `ZoneView.createViewState()` → obiekt STAŁY z tablicami typowanymi, który 1A wypełnia co klatkę bez alokacji, i
    `ZoneView.frame(view)`;
  - pola `view`: `time`, `camX`, `camY`, `zoom` (px CSS na ly), `viewW`, `viewH` (px CSS), `ship { x, y, heading, speed, drive, burn, visible }` (`visible` 0 w podglądzie z układu), floty
    (na flotę: x, y, kurs, prędkość, tryb, widoczna, pościg, `losses`), `explore` (poziom na układ), `nebula`, `storm`
    (warunki przy statku), `routeTarget` i `selected` (indeks układu albo −1). Floty jako tablice `Float32Array` na
    flotę w kolejności `fleets.fleets`: `fleetX`, `fleetY` (z ekstrapolacją reszty kroku 10 Hz — liczy 1A),
    `fleetHeading`, `fleetSpeed`, `fleetMode`, `fleetVisible`, `fleetChase`, `fleetLosses`, `fleetFaction` (indeks
    frakcji floty w `CORE_FACTIONS`, −1 = bez frakcji — `fleetFactionIndex` w `sectorFleets.js`; konwoje zmieniają
    frakcję z kursem, więc barwa idzie co klatkę, nie z konstruktora obrazu);
  - `ZoneView.usable` — false, gdy obraz wyłączony (`?strefaObraz=0`) albo sektor workera się nie zgadza: klej rysuje
    wtedy obraz zastępczy nakładką 2D, jak bez modułu;
  - `ZoneView.setTransition(rec)` — co klatkę w KAŻDYM trybie (także `system`); `rec` jak w § „Haki przejść” (napisy
    `kind` i `phase`; liczby `u`, `t`, `seed`, `cover`, dirX, dirY, tintR, tintG, tintB, reload, p6, p7 — pola płaskie), `null` = brak
    przejścia. Zamianę napisów na indeksy robi ZoneView (tabele `ZONE_TRANSITION_KINDS` / `ZONE_TRANSITION_PHASES`
    eksportowane — test zgodności z automatem po scaleniu). Render czyta `RenderWorld.zoneTransition`;
  - tryb `off`: `frame(view)` rysuje `Core3D.renderZone`, kopię kanwy na kanwę 2D robi strona — `ZoneView.blit(ctx,
    W, H)`; tryb worker: `frame(view)` zapisuje widok do `ZONE_PAGE` (`src/render/zoneFrame.js`), rysuje worker z
    bloku `zone` (blok rejestruje sam `SnapshotPacker`; worker buduje sektor i floty z ziarna z bloku);
  - strona w trybie `zone` wysyła LEKKĄ stronę: `renderSnapshot.packZonePage(f)` zamiast begin / finish, potem
    `rwHost.postFrame()` i `rwHost.commitOverlay(k)` — `packZonePage` zwraca numer strony `k`, nakładka 2D tej klatki
    idzie w parze z obrazem; packer po powrocie do pełnych stron wysyła węzły i brud skóry ponownie. PODGLĄD mapy z
    układu: strona PEŁNA (świat liczony dalej, jak przy CIC) z flagą `HEAD_FLAG.ZONE` — worker rysuje strefę zamiast
    świata;
  - obrazy tła strefy (tło galaktyki, 6 wariantów mgławic) są GOTOWYMI PLIKAMI w `assets/` — wypiek offline
    narzędziem (jak `sky-equirect.webp`; sektor ma stałe ziarno, więc obraz jest ten sam u każdego), gra wczytuje je na
    ekranie ładowania (`ZoneView.init(sector, fleets)` PRZED `Core3D.warmup.flush()` w `startGame`, dekodowanie poza
    wątkiem gry, wpisy rozgrzewki strefy w fazie `'loading'`), bez pipeline'ów wypieku w grze. Strażnik: stempel pliku
    zgodny z ziarnem i wersją sektora oraz nastawami wypieku. Wypiek w grze zostaje tylko jako zapas przy braku pliku
    (`bake: 'later'` — przy pierwszym włączeniu strefy pod pełnym zakryciem, `hold` czeka na `ZoneView.whenReady()`).
    Pomiary 1B (2026-11-25): krok wypieku w tle 3–5 ms GPU na klatkę niezależnie od podziału; wypiek naraz na
    ekranie ładowania +3,6 s startu układu proceduralnego (Słońce w szumie), +1,5 s wypieku planet generatora.
- Do scalenia 1B etap 1A rysuje strefę nakładką 2D (punkty, linie, podpisy) — tryb działa bez obrazu GPU.
- 1B nie dotyka `index.html`; 1A nie dotyka `src/render/**`, `render.worker.js` ani `core3d.js`. Potrzeba po drugiej
  stronie granicy → wiadomość do sesji prowadzącej.
- `src/game/sector/**` — zmiany tylko konieczne do wpięcia, według reguły `mapa-gwiezdna` (nowy strumień losowania na
  nowy cel, nowe pole floty inicjowane w `createFleets`, `SECTOR_VERSION` + 1 przy zmianie mapy).
  `src/3d/planetGen/**` — tylko odczyt. Ekonomia układów proceduralnych — poza zakresem.

### Sprawdzenie całości

`node scripts/webgpu/podroz-gra.mjs` (pisze 1A, rozszerza 2): Słońce → wylot rogiem → lot w strefie → przylot do
innego układu → F5 w strefie i w układzie → przechwycenie → bitwa → powrót. Warunki: 0 błędów konsoli, 0 pipeline'ów
synchronicznych, oba tryby renderu, zrzuty w `.tmp/podroz/<tag>/`. Słońce bez zmian obrazu wobec main
(`scripts/webgpu/zrzuty.mjs` + `porownaj.mjs`, przebiegi po kolei).

### Pomiar kosztu i wzory w kodzie (stan 2026-11-24)

- Pomiar w grze (pamięć procesu GPU, sterty, czas ładowania strony bez planet) NIE zrobiony przy pisaniu SPEC (wyniki etapu 1B — punkt
  „POMIAR W GRZE” niżej) — w czasie próby
  użytkownik grał, harnessy stały. Robi go sesja 1B przy pierwszym własnym przebiegu w grze: `uklady-gra.mjs` w trybie
  worker dla `sol`, `tau-ceti` i `hf-0081` (biały karzeł, 0 planet, 0 pasów — przybliżenie strony pustki); pamięć GPU:
  `Get-Counter '\GPU Process Memory(pid_*)\Dedicated Usage'`; sterty: CDP `Runtime.getHeapUsage` (workery przez
  `Target.attachToTarget`).
- Szacunek z kodu: warstwa strefy to ok. 86 MiB tekstur (tło 2560 × 1600 RGBA16F 31 MiB, 6 mgławic 1280 × 800 47 MiB,
  cel wypiekacza 8 MiB); świat układu zajmuje 3–8 GB karty (tekstury ~2,4 GB, bufory ~0,24 GB, sterta JS ~0,46 GB —
  `docs/webgpu/WYDAJNOSC.md` § 7). Strefa dokłada kilka procent. Wylot z przeładowaniem kosztowałby ~11 s startu strony
  (plus wypiek planet w układzie proceduralnym), powrót do tego samego układu — drugie tyle.
- POMIAR W GRZE (etap 1B, 2026-11-25; headless z taktem, tryb worker; szczegóły `.tmp/strefa/raport-1b.md`):
  - pamięć procesu GPU (`--pamiec 2` w `scripts/webgpu/strefa-obraz-gra.mjs`: na wariant dwa przebiegi w świeżej
    przeglądarce, po 5 próbek po starcie i 5 w strefie): tau-ceti bez obrazu 2055–2061 MB, z obrazem 2218–2230 MB
    (+157–175 MB, w strefie tyle samo); przed poprawkami +250–270 MB. Sol — rozrzut przebiegów ±150 MB, liczba nie
    rozstrzyga. Rzeczywisty koszt obrazu z rozbiórki krok po kroku ~60 MB (tekstury tła RGBA8 ~43 MB, atlas sylwetek
    ~8 MB, reszta ~10 MB; stan ustalony po ~40 s: +~63 MB). Reszta nadwyżki jest przejściowa: bufory pośrednie
    wgrywania Dawn (~104 MB) proces GPU oddaje sam po ~20–40 s (wymuszanie zniszczeniem zasobu nie działa pewnie —
    nie ma go w kodzie); ścieżka `copyExternalImageToTexture` z ImageBitmap trzymała dodatkowo ~127 MB do GC strony —
    zastąpiona wgraniem surowych pikseli (`DataTexture`);
  - gotowość obrazu: `ZoneView.ready` przy pierwszej klatce gry na sol i alfa-centauri w obu trybach; wylot 1 s po
    starcie czeka 18–26 ms (alfa-centauri off ~190 ms — pierwsze klatki strefy);
  - czas klatki sceny strefy bez limitu klatek (p50): 1600 × 900 — off CPU strony 0,41 ms, GPU 0,25 ms; worker CPU
    0,36 ms, GPU 0,25 ms (+0,06 compute); 5120 × 1440 — off CPU 0,47 ms, GPU 0,86 ms; worker CPU 0,26 ms, GPU
    0,85 ms (+0,15 compute). 0 błędów, 0 pipeline'ów synchronicznych.
  - Wniosek: obraz strefy kosztuje ~60 MB pamięci GPU na stałe (~+165 MB przez pierwsze ~30 s po starcie) —
    wariant bez przeładowania zostaje.
- DECYZJA: wylot bez przeładowania PRZYJĘTY. Pomiar pamięci zostaje jako potwierdzenie; gdyby strona z układem i strefą
  nie mieściła się w karcie 8 GB, wraca wariant zapasowy.
- Core3D: osobna ścieżka klatki wzorem `Core3D.renderBackdrop(camera)` (tło menu: ta sama kanwa i post, bez klatki
  `Core3D.fx`, maski słońca i passów gry) — `renderZone` z WŁASNĄ sceną strefy (bez świateł gry: klucz materiałów gry
  bez zmian, `_syncSceneMatrices` nie chodzi po zamrożonej scenie gry). Do sprawdzenia zrzutem: stan postu przy
  przełączaniu tam i z powrotem (nakładka, DIST, gorące powietrze).
- Pętla: gałąź trybu strefy w `loop()` PRZED `beginRenderSlotsFrame()` — cykl slotów nie rusza, lustra encji w
  workerze zostają; `rwHost.present()` i `frameLimitTick` zostają. Wzór: gałąź pauzy (`PAUSED ||
  StoryGame.worldFrozen`), ale krótsza — bez `render()` świata.
- Worker: flaga `HEAD_FLAG.ZONE` w migawce i blok strefy wzorem `src/render/blocks/warBackdropBlock.js`; w
  `renderPage` gałąź zaraz po odczycie HEAD, przed `rm.apply` (precedens: `SKIP_WORLD_3D` dla CIC); strona w trybie
  strefy wysyła lekką stronę (HEAD + blok strefy). Obraz i nakładka 2D składają się w tej samej klatce.
- Do wstrzymania w trybie strefy: kroki fizyki i AI poza krokiem, `trafficV2.advance` / `setFocus` (worker ruchu stoi
  bez wiadomości), `tickEconomyAutosave`, `tickPlayerCrew`, superbroń, `CanvasVFX`, rakiety `frameFx`,
  `stepSupportWarp`, `StoryGame.tick` / `frame`, rig i reżyser kamery, `soundSceneFrame` (+ `SND.zatrzymajWszystko()`,
  warstwa hali K-7), HUD DOM (`toggleGameUI(false)`), wejście — kontekst `zone` w `pumpInput`. `tickPlayerSave` i
  `beforeunload` zostają, zapis zna `location.kind`.
- Powrót do układu strony: teleport wzorem `DevScene.teleport` + `syncCamera` (`saveState()`, kamera i
  `prevCameraState`, `camera.transition = null`, offset riga, `portDocks.constrainShip`); `FxPoolOrigin`, niebo i bańka
  ruchu łapią skok same. Do testu: brud skóry i węzłów w workerze po serii lekkich stron.
- Rozstrzygnięcia przy okazji:
  - w strefie świat strony STOI (gospodarka ruchu v2, fabuła, NPC, pociski) i po powrocie nic się nie przewija;
  - wylot dozwolony w zwykłym locie, bez blokady masy i poza kampanią (kampania aktywna i nieukończona → skok
    zablokowany z komunikatem); fregata zwiadu i eskadry poza okrętem → `charge` czeka na ich powrót na pokład
    (komunikat); lina holownicza puszcza wrak;
  - wypieki strefy są gotowe PRZED pierwszym wylotem (ekran ładowania albo praca w tle w budżecie klatki) — nigdy w
    chwili skoku.

### Stan wdrożenia (2026-11-25)

- Na gałęzi `strefa/integracja` (czubek e959279b + ten wpis): etap 1A (tryb strefy, przejścia na `fade`, zapis, HUD),
  1B (obraz strefy w Core3D, obrazy tła z plików, poprawki po przeglądzie), etap 2 (bitwa w strefie). Narzędzie
  `scripts/webgpu/podroz-gra.mjs` na gałęzi 1A przed scaleniem: worker 28/28, off 29/29, 0 błędów, 0 pipeline'ów sync
  (off — znana czwórka PMREM z `shipModels3DGame.js`, sprzed tej pracy). Test styku tabel przejść gra ↔ render:
  `tests/zoneTransitionTables.test.mjs`.
- Decyzja użytkownika 2026-11-25 („wepnij do gry, potestuję”): efekty przejść z dema wchodzą do gry w kształcie z dema
  (bez osobnej oceny dema), użytkownik ocenia je w grze. Wpina sesja efektów (etap 3, część druga): czasy faz i funkcje
  zakrycia w czystym module gry, obraz w `src/3d/zoneFx/`, przełącznik `?przejscia=fade` = dawne wygaszenie.
- Przegląd etapu 2 (10 uwag — sesja 1A poprawia): łup dzielony na PEŁNY skład bandy, żywe okręty niosą tylko swoje
  części (każda sztuka manifestu do zdobycia raz na życie bandy — ucieczka i ponowny atak nie dublują łupu);
  sprzątnięcie pola obejmuje też zagrożenia rdzeni (`ReactorGame.clear()`), wszystkie wezwania w drodze i kapsuły
  ratunkowe; zapis w fazach `charge` / `out` przechwycenia = położenie `battle`; POWRÓT skrzydła dopiero w `hold`
  (wylot P1 i skok z pola P5); zdarzenie przechwycenia czeka na koniec trwającego przejścia; zestrzelenia z klatki
  skoku wchodzą do wyniku.
- Rozstrzygnięcia sesji prowadzącej po przeglądzie: warp w układzie strony pustki w czasie bitwy zostaje dozwolony
  (ucieczka = wynik `escape`); ogniwo paliwa podniesione przy pełnym baku przepada; liczebność fal 12 / 8 zostaje do
  bitwy próbnej użytkownika (bandy mają 11–18 okrętów — pierwsza fala to 12 okrętów naraz przeciw samemu Atlasowi).
- Próby użytkownika: serwer Vite z worktree `strefa-integracja` na porcie 5450 (osobny zapis gry — inny adres niż
  5173); `?strefa=1` + „Nowa gra” = start od razu w strefie przy Słońcu. Main bez zmian — scalenie na słowo użytkownika,
  po poprawkach przeglądu i sprawdzeniu całości (§ „Sprawdzenie całości”).
- Później tego dnia na gałęzi (czubek 65918873): poprawki przeglądu etapu 2 (10 uwag; hak `battleEnd` zastąpiły
  `battleResult` + `battleClear`, kolejka przechwyceń `st.encounters` — nie idzie do zapisu, F5 w trakcie przejścia
  gubi czekającą bandę), nakładka strefy gasnąca z `1 − cover`, efekty przejść w grze (`src/game/zone/zoneFxSpecs.js`,
  `src/render/zoneFxLook.js`, `src/3d/zoneFx/`) i choreografia skoku (`src/game/zone/zoneJumpChoreo.js`: Atlas na kurs,
  rozpęd, odjazd kamery; `abort` oddaje sterowanie i zoom; życzenie użytkownika z prób). Czasy faz efektów: wylot
  `charge` 2,5 s / `out` 2,0 s, skok z pola 2,5 / 1,5 s. Próba sesji efektów w trybie worker z bitwą: 27/28 kroków,
  0 błędów, 0 pipeline'ów sync (nieudany krok — czekanie narzędzia); po poprawce czekania 28/28, off z bitwą 29/29.
- Choreografia skoku (czubek 10080e48): `charge` — kurs skoku i kamera × 1,12 zoomu gracza, `out` — rozpęd i kamera
  do × 0,14 (człon przejściowy log(zoom) w bloku kamery — `camera.targetZoom` gra nadpisuje co klatkę). Warunki skoku
  przy długich fazach: okrąg punktu skoku tylko przy starcie wylotu; skok z pola — start ≥ 30 km, przerwanie w
  `charge` / `out` dopiero < 25 km. Przejście CIC ↔ mapa: treść CIC skalowana wokół środka kadru (`zoneFxLook`).
- PAMIĘĆ PRZY KOLEJNYCH WCZYTANIACH (rozstrzygnięte, czubek 185a0e9a): brak pamięci przy czwartym wczytaniu strony w
  karcie (`ImageBitmap could not be allocated`) to bfcache Chrome — nawigacja z nowym wpisem historii zostawiała starą
  stronę zamrożoną z workerem renderu i urządzeniem GPU (alfa-centauri sama 2,5 GB procesu GPU, z jedną zamrożoną
  stroną 9,3 GB, z dwiema 11,1 GB; stan sprzed strefy — `main` rośnie tak samo, strefa tylko mnoży przeładowania).
  Poprawka: przeładowania gry przez `location.replace` + zapas `pagehide` (worker renderu ginie) / `pageshow`
  (przeładowanie); po niej 6 wczytań bez przyrostu. Zasada w regule `uklady-gwiezdne`, pomiar:
  `scripts/webgpu/przeladowania-gra.mjs`. Osobny temat (nie ta praca): sama strona Słońca to ~7 GB procesu GPU i
  ~9,3 GB rendererów w pomiarze 1B.
- Zostaje: zaczep CIC dla przejścia CIC ↔ mapa (1A, kontrakt `zoneFxLook` → `cicScale`, `cic`), zrzuty faz z gry i
  przebieg off z efektami (sesja efektów), wspólny strażnik ciszy harnessów w
  `scripts/webgpu/wspolne.mjs` (dziś dwie kopie tej samej reguły w `podroz-gra.mjs` i `strefa-obraz-gra.mjs`),
  sprawdzenie całości w obu trybach renderu i obraz Słońca bez zmian względem main (`zrzuty.mjs` + `porownaj.mjs`, po
  kolei), pad (skok w układzie, wybór układu na mapie).

### Granica układu zamiast punktów skoku (decyzja użytkownika 2026-11-25)

Słowa użytkownika po próbach w grze: „teraz jest tak, że enter — wchodzisz, enter — wychodzisz. Trzeba zrobić inaczej —
wyraźna granica, jak gracz ją przeleci, to kamera się przybliża i robi się układ solarny; z układu solarnego wylatuje —
czyli przekracza granicę — kamera się oddala i jest w układzie gwiezdnym”. Ustalenia sesji prowadzącej:

- GEOMETRIA. W układzie: okrąg wokół gwiazdy o promieniu `SYSTEM_BOUNDARY_R` = połowa świata − margines (~5,95 mln j.;
  wszystkie orbity i pasy są w środku). W strefie: okrąg `ZONE.jumpRadius` wokół gwiazdy układu (ten sam, na którym
  leżały punkty skoku). Cztery punkty skoku w rogach świata znikają z gry (HUD, radar, CIC, cele TRAVEL TO).
- ODWZOROWANIE: kąt θ wokół gwiazdy (osie gry, y w dół) zostaje ten sam w obie strony. Wylot pod kątem θ → statek strefy
  w gwiazda + (`jumpRadius` + `exitOffset`) · (cos θ, sin θ), kurs Atlasa bez zmian, nurt. Wlot do okręgu układu w
  strefie pod kątem θ → Atlas w gwiazda + (`SYSTEM_BOUNDARY_R` − margines wejścia) · (cos θ, sin θ), kurs bez zmian (do
  środka), pęd bojowy wzdłuż kursu. Nowe czyste funkcje kąta w `src/game/sector/` (funkcje rogów `JUMP_CORNERS` zostają
  dla dema; mapa z ziarna bez zmian — `SECTOR_VERSION` bez podbicia).
- WYZWOLENIE BEZ KLAWISZA. Układ → strefa: Atlas przekracza okrąg na zewnątrz (odległość > R i prędkość radialna > 0) —
  przejście `depart` rusza samo. Strefa → układ: statek strefy przekracza okrąg układu do środka — przejście `arrive`
  (inny układ niż strona — z przeładowaniem jak dotąd). Po przejściu statek stoi po właściwej stronie okręgu z zapasem
  i ruchem od niego, więc przejście nie wyzwala się z powrotem. Wolno przekroczyć w zwykłym locie i w hipercruisie
  (zamrożenie świata gasi hipercruise); warp w układzie (TRAVEL TO) kończy się tuż przed granicą, a pęd wyjścia
  przenosi Atlas przez nią.
- GRANICA ZAMKNIĘTA (miękka ściana: położenie przycięte do okręgu, ruch na zewnątrz wygaszony, komunikat z powodem):
  kampania w toku, podzielony ekran, blokada masy; fregata zwiadu albo eskadry poza okrętem — odwołanie w pasie
  ostrzegawczym przed granicą („JEDNOSTKI WRACAJĄ NA POKŁAD”), granica otwiera się, gdy są na pokładzie. Skrzydło
  (wezwane wsparcie) dostaje POWRÓT w `hold` jak dotąd.
- KLAWISZE. `Enter` nie skacze już ani w układzie, ani w strefie. W układzie `Enter` z wyznaczoną trasą = TRAVEL TO do
  punktu granicy na kursie do celu (kąt kierunku do układu celu w strefie); w strefie `T` — autopilot do okręgu układu
  celu. `Enter` na polu bitwy (skok z pola, P5) bez zmian.
- WIDOCZNOŚĆ. Układ: wyraźna linia granicy w świecie (HUD w płaszczyźnie gry, podpis „GRANICA UKŁADU”), okrąg na CIC,
  znacznik kierunku do granicy na kursie przy brzegu kadru i na radarze. Strefa: okrąg wokół każdej gwiazdy co najmniej
  `SEEN` (zamiast czterech znaczników punktów skoku).
- WYGLĄD PRZEJŚCIA (sesja efektów): bez fazy ustawiania okrętu — `charge` 0. Wylot: `out` — kamera układu odjeżdża
  (człon przejściowy zoomu), blask gwiazdy układu w jej barwie zakrywa kadr; `hold`; `in` — kamera strefy odjeżdża z
  bardzo bliska do zoomu lotu, blask kurczy się do znaku gwiazdy na mapie. Przylot — lustrzanie: kamera strefy wjeżdża
  w gwiazdę, `hold` (z ekranem ładowania przy przeładowaniu), kamera układu dojeżdża z daleka do zoomu gracza. Ma to
  wyglądać jak jeden ciągły ruch kamery między skalami, nie jak błysk skoku. Kamera strefy dostaje człon przejściowy
  `zoomFxLog` (log, 0 = brak) w kontrolerze trybu — pisze go słuchacz faz efektów, zeruje koniec i przerwanie.
- ZAPIS: położenie `system` niesie kąt wejścia zamiast rogu (stary zapis z rogiem → kąt tego rogu).
- BEZ ZMIAN: przeładowanie strony przy innym układzie (`location.replace`), paliwo, eksploracja, przechwycenie i bitwa
  (P4, P5), podgląd mapy z układu (P3), zapis w strefie i w bitwie.
- SPRAWDZENIE CAŁEJ TRASY PO ZMIANIE (czubek 00e66381, przebieg sesji 1A `podroz-gra.mjs --tryby worker,off` z bitwą):
  worker 35/35, off 36/36, 0 błędów, 0 pipeline'ów sync (off — znane PMREM); pokryte: start trzech stron, wylot
  Enterem (TRAVEL TO przez granicę) i przelotem, przylot z przeładowaniem i bez, F5 w strefie / układzie / bitwie,
  `history.length` bez zmian, bitwa z łupem i ucieczką, sonda podpisów flot (0 px). Niepokryte w grze: granica
  zamknięta (ściana, odwołanie jednostek) — tylko testy kontrolera; przerwanie przejścia. Widoczność: pełny
  przerywany okrąg wokół gwiazd w strefie, grubszy łuk i namiar na najbliższy punkt granicy w układzie (< 300 km),
  HUD układu z kryciem przejścia (`zoneSystemHudAlpha`), barwa gwiazdy w rekordzie, strażnik `tests/indexTdz.test.mjs`.
- STAN (czubek 6f4801a7): logika granicy (część 1 sesji 1A) i nowy wygląd (sesja efektów) są w integracji. Promień
  granicy = 15 km wewnątrz zacisku krawędzi świata (w Układzie Słonecznym ≈ 5,90 mln j. — dalej fizyka i tak nie puszcza
  statku), wejście 25 km w głąb, pas ostrzegawczy 120 km. Czasy faz: `depart` 0 / 1,3 / 1,6 / 0,3 s, `arrive` 0 / 1,4 /
  1,5 / 0,3 s, `minHold` 0,05 s; zakrycie = miękki blask gwiazdy układu w jej barwie; kamera układu odjeżdża do
  0,14 × zoom gracza, kamera strefy `zoomFxLog` 0 ↔ ln(2000 / 190). Próba w przeglądarce (worker, Alfa Centauri):
  wylot i przylot w obie strony, 0 błędów. Zostaje: widoczność granicy (CIC, radar, okręgi w strefie), usunięcie
  punktów skoku, HUD gasnący w `out`, barwa gwiazdy w rekordzie, narzędzie trasy na nowe wyzwalanie, tryb off,
  przylot z przeładowaniem, granica zamknięta w grze, cztery testy `cameraRig` (wzorzec wiersza kopa warpa).

### Straż graniczna — blokada granicy zamiast ściany (kierunek użytkownika 2026-11-25)

Słowa użytkownika: „a blokować wylot gracza — myślę, że trzeba zaprojektować »pilnowanie« granicy: patrole krążące,
zestaw czujników. Wykryją, że gracz się zbliża do granicy, to alerty, że ma zawrócić, bo jest blokada, granica
zamknięta. Zignoruje — flota się koło niego zwarpuje i go przejmie / zniszczy”. Ustalenia sesji prowadzącej (wersja 1;
liczby startowe do strojenia w grze):

- KIEDY. Granica ma stan `open` albo `blockade`. Blokada to powód ze świata gry — dziś jeden: kampania w toku (układ z
  treścią ręczną). Mechanizm jest ogólny (parametry: układ, frakcja straży, siła) — później blokady układów wrogich
  frakcji i pilnowanie wlotu ze strefy; w tej wersji tylko wylot. Zamknięcia techniczne (podzielony ekran, widok RTS,
  scena fabuły) zostają cichą miękką ścianą; jednostki poza okrętem i blokada masy — jak dotąd.
- BEZ ŚCIANY. Przy blokadzie Atlas może lecieć przez okrąg dalej (do zacisku krawędzi świata 15 km za granicą), ale
  wylot się nie wyzwala — egzekwuje to straż. Komunikat „GRANICA ZAMKNIĘTA — KAMPANIA W TOKU” znika.
- STRAŻ = flota właściciela układu:
  1. BOJE CZUJNIKOWE na okręgu granicy co stały kąt — liczone z kąta Atlasa (bez encji w całym układzie), jako obiekty
     świata istnieją tylko najbliższe; widać je z bliska, na radarze i na CIC.
  2. PATROLE krążące po granicy — położenie z zegara gry (kąt rośnie z czasem, prędkość z `src/data/driveModes.js`),
     znacznik na CIC; okręty materializują się dopiero w pobliżu Atlasa.
  3. FLOTA PRZECHWYTUJĄCA — przylot warpem przy Atlasie (rejestr `warpTraffic`, wyjście z pędem, zwiastun warpa).
- WYKRYCIE modelem czujników gry (reguły `zasieg-czujnikow`, `kontakt-czujnikow`, `zasilanie-okretu`): zasięg boi i
  patroli × sygnatura Atlasa × osłona — wyłączone zasilanie albo maskowanie pozwala podejść bliżej niezauważonym, a
  strefy wykrycia straży widać istniejącą czujką. Sam okrąg wykrywa zawsze (sieć boi na linii).
- ESKALACJA: spokój → OSTRZEŻENIE 1 (wykryty w pasie ~300 km w ruchu ku granicy: komunikat łączności, alarm w HUD-zie,
  „zawróć”) → OSTRZEŻENIE 2 (pas ~120 km albo ~20 s bez zawrócenia: ostatnie ostrzeżenie, najbliższy patrol rusza ku
  Atlasowi) → PRZECHWYCENIE (przekroczenie okręgu albo ~15 s po ostrzeżeniu 2 dalej ku granicy: flota wychodzi z warpa
  wokół Atlasa i otwiera ogień). Zawrócenie i odejście ~150 km w głąb na każdym etapie = odwołanie (flota odprowadza i
  odlatuje).
- ROZSTRZYGNIĘCIE: Atlas unieruchomiony (silniki wyłączone albo kadłub poniżej ~30%) → PRZEJĘCIE: zakrycie kadru,
  okręt odstawiony do portu domowego, kara w kredytach; Atlas zniszczony → zwykła śmierć gracza; gracz niszczy flotę →
  następna, silniejsza fala (blokady kampanii nie da się przebić siłą).
- ZAPIS: stan eskalacji nie idzie do zapisu (po wczytaniu spokój, flota przechwytująca znika jak wezwania w drodze).
- OBRAZ: boje, patrole i flota z istniejących kadłubów i obiektów (bez nowych modeli w tej wersji); haki przekrojowe
  `AGENTS.md` (mgła wojny, kotwice soczewki warpa, radar przez `radarFeed`, rozgrzewka).
- STAN WERSJI 1 (czubek 451b7159; moduł `src/game/zone/borderGuard.js`, blok „STRAŻ GRANICZNA” w `index.html`, reguła
  `straz-graniczna`, narzędzie `scripts/webgpu/straz-gra.mjs`): w grze w obu trybach renderu (próba: worker 17/17, off
  17/17, trzy strony, 0 błędów). Włączenie: kampania w toku albo `?blokada=1` / `ZoneDev.blockade(true)` („ROZKAZ
  DOWÓDZTWA”); działa też poza Słońcem. Nastawy (wszystkie w `BORDER_GUARD_TUNE`): boje co 150 km okręgu, moc czujników
  boi 385 km (Atlas z sygnaturą 1,3 wykryty przy ~300 km, z wyłączonym zasilaniem ~90 km, zamaskowany ~45 km), sieć na
  linii wykrywa zawsze 8 km od okręgu; 6 patroli 40 km wewnątrz granicy; ostrzeżenie 1 — 300 km, ostrzeżenie 2 — 120 km
  albo 20 s, przechwycenie — przekroczenie albo 15 s dalej; odwołanie — 150 km w głąb przez 3 s, odprowadzenie 25 s;
  fale 3 okręty + 2 na falę (najwyżej 9, od fali 2 z pancernikiem), okręty biją tylko gracza i jego jednostki;
  przejęcie — zasilanie wyłączone albo silniki martwe albo kadłub < 30% przy okręcie straży ≤ 15 km przez 3 s, kara
  25 000 CR + 10 000 za każdą kolejną falę, Atlas pod planetą domu (bez domu — 150 km w głąb od granicy).
- BRAKI WERSJI 1: boje i patrole to znaczniki (HUD w świecie, radar, CIC) — bez bryły 3D i bez okrętów patroli w
  świecie; czujka nie pokazuje stref wykrycia boi (obraz czujników nie zna wrogiego źródła bez bytu — zmiana w obszarze
  `zasieg-czujnikow`). Pytanie zadane użytkownikowi 2026-11-25: czy wersja 2 ma dać bojom bryłę i zrobić z patroli
  prawdziwe okręty (rekomendacja: najpierw próba w grze na wersji 1).

### Sprawdzenie końcowe 2026-11-25 (czubek c632505e — stan do decyzji użytkownika o `main`)

- Testy: `node --test --test-concurrency=2 "tests/*.test.mjs"` — 4878 testów, 7 porażek, wszystkie znane z bazy
  (`demaIndex`, `hallGas`, `portBuildingSkinBake` ×2, `shadowShaftsQuality`, `warpBezSkal`, `weaponFeelParity`), nowych
  brak; `npm test` — OK (1973 asercje).
- Trasa `scripts/webgpu/podroz-gra.mjs --tryby worker,off` z bitwą (limit 30 kl/s, 1280×720): worker 35/35, off 36/36,
  0 błędów konsoli, 0 pipeline'ów sync (off — znane PMREM z `shipModels3DGame.js`, sprzed tej pracy). Straż bez
  blokady nie zmienia przejść. Zrzuty: worktree `strefa-1a-tryb-886f62`, `.tmp/podroz/koniec2/`.
- Straż graniczna `scripts/webgpu/straz-gra.mjs`: worker 17/17, off 17/17 (worktree straży, `.tmp/straz/d1/`).
- Wygląd przejść `scripts/webgpu/przejscia-gra.mjs --tylko granica`: worker i off, przylot z przeładowaniem — 0 błędów
  (worktree `strefa-3-efekty-7156ee`, `.tmp/przejscia/granica5`, `granica6`).
- Obraz Słońca względem bazy (`main` 213c71c3): bez różnic ponad szum bazy — off pełny zestaw (205 porównań), worker
  6 scen (worktree `strefa-1b-obraz-8afaed`, `.tmp/webgpu/slonce-main/porownanie-z-baza/`).
- `main` nie ma commitów spoza gałęzi (przewinięcie możliwe), ale folder `statki` ma niezacommitowaną pracę innych
  sesji w dwóch plikach, które zmienia też ta gałąź: `AGENTS.md` i `dema/index.html` — przed przewinięciem `main` tamte
  zmiany muszą być zacommitowane przez ich sesje (bez `git stash`).
- OTWARTE: ocena użytkownika (płynność kamery w przejściu przez granicę; straż — wersja 2 z bryłą boi i okrętami
  patroli), przerwanie przejścia w grze, pad (granica działa bez klawisza; wybór układu na mapie padem), F5 w trakcie
  przejścia gubi czekającą bandę, strojenie fal bitwy (12 / 8), wspólny strażnik ciszy harnessów w `wspolne.mjs`,
  pamięć strony Słońca (~7 GB procesu GPU — stan sprzed tej pracy, osobny temat).

### Ładowanie przylotu z przeładowaniem — pomiar i skrócenia (2026-11-25)

Zgłoszenie z gry (5450): „wlot do układu pokazuje main menu — jest błąd. Potem wraca ładowanie, ale jest strasznie
długie”. Stan i zasady: reguła `strefa-w-grze`, „Start strony z wczytaniem”. Narzędzie: `HULLFALL_HARNESS_TAKT=1 node
scripts/webgpu/podroz-gra.mjs --czasy 1 [--tryby worker,off]` (start na alfa-centauri, przylot przez granicę do hf-0004
i do Słońca; tabela `.tmp/strefa/ladowanie-przylotu.md`).

Warunki: headless w takcie, `?limitKlatek=30`, 1280×720, świeży profil Chrome (zimna pamięć shaderów), maszyna dzielona
z grą użytkownika — rozrzut między przebiegami ±2 s, pojedyncze przebiegi do +15 s (graf modułów 13 s zamiast 5).
Liczby — ms od `location.replace` starej strony, tryb worker (gracza):

| odcinek | hf-0004 przed | hf-0004 po | Słońce przed | Słońce po |
|---|---:|---:|---:|---:|
| moduł gry ruszył (graf 826 modułów JS, 112 MB z mapami źródeł dev) | 6 771 | 5 742 | 5 644 | 5 217 |
| `startGame` (po zdarzeniu `load`) | 7 677 | 6 601 | 6 797 | 6 342 |
| czekanie na zjazd menu | 586 | 0 | 920 | 0 |
| cień pól pasa (strona) | 1 149 | 1 061 | 4 458 | 4 483 |
| pas — czekanie na worker (bank skał, budowa, rozgrzewka) | 22 070 | 23 494 | 28 989 | 20 861 |
| po pasie (wydobycie, NEA, klatka) | 1 992 | 1 098 | 446 | 2 183 |
| klatka zero workera (przygotowanie po klatce) | 2 630 | 1 028 | 4 517 | 7 904 |
| pierwsza klatka gry | 36 227 | 33 530 | 47 019 | 41 967 |
| koniec przejścia (`done`) | **38 067** | **35 369** | **48 983** | **43 876** |
| menu główne na zrzutach pierwszych klatek nowego dokumentu | 3 z 3 | 0 z 3 | 3 z 3 | 0 z 3 |

Tryb off po zmianach: hf-0004 36,8–37,0 s, Słońce 37,6–41,3 s (w Słońcu `load` dopiero ~21 s — `DOMContentLoaded`
strony w trybie off buduje planety i ringi na wątku strony, ~14 s).

Co skróciło (worker): bez czekania na zjazd menu (−0,6 / −0,9 s); Słońce bez tła menu w workerze (pas nie czeka na ring
tła — krok pasa 29,0 → 20,9 s); bez przygotowania sceny „w wolnym czasie menu” na stronie z wczytaniem (budowało ring
Ziemi przy hali K-7 — 10–12 s pracy workera obok banku skał, a ring na granicy jest niewidoczny); przygotowanie przy
„Start”, które przyszło przed gotowym GPU workera, rusza od razu, nie po całym init efektów (Słońce: start przygotowania
~44 s od init workera → razem z pasem); pas workera wysyłany na początku `startGame` (sam w sobie bez mierzalnego
zysku — worker jest wtedy zajęty modułami i GPU). Razem: hf-0004 −2,7 s, Słońce −5,1 s.

Gdzie jest reszta (dziennik workera, przebieg końcowy): `pas: initGpu` 18–20 s = bank skał 12,3–14,5 s + rozgrzewka pasa
4,6–6,9 s; planety generatora (hf-0004) — kompilacja 13 s, wypiek 8–9,5 s (razem ~24 s, równolegle z pasem); pierwsze
przygotowanie sceny w Słońcu — rozgrzewka 12,6 s. Worker robi to wszystko na JEDNYM wątku naraz; ten sam pas na stronie
w trybie off (bez konkurencji) startuje w 3,0–3,6 s. W jednej sesji przeglądarki kolejne strony nie przyspieszają (bank
skał 13,4 → 12,6 → 12,9 s), więc to nie jest zimna pamięć sterownika, tylko praca workera (budowa grafów TSL, kolejka GPU).

Większe pomysły (niewdrożone, do decyzji):
- START BEZ CZEKANIA NA PAS przy przylocie daleko od pasa (granica układu): ekran ładowania krótszy o ~20 s (cały krok
  pasa), pas dochodzi w tle. Koszt: worker zajęty ~20 s już w grze — obraz workera stoi albo klatkuje w fazie `in`
  i pierwszych sekundach lotu (do zmierzenia `przestoje-gra.mjs`), platforma wydobywcza później. Średni.
- PAMIĘĆ WYPIEKÓW MIĘDZY STRONAMI (IndexedDB / Cache API po ziarnie i wersji): bank skał (wypiek 12–14 s pod obciążeniem,
  ~3 s osobno) i mapy planet generatora (wypiek 8–9,5 s + kompilacja jego przejść) — przylot do znanego układu
  szacunkowo −10…−20 s, pierwszy przylot bez zmian. Koszt: duży (format, wersje, odczyt tablic tekstur, ~50–200 MB
  miejsca), `src/3d/planetGen/**` to obszar sesji generatora.
- GRA Z PACZKI (`vite build`, podgląd albo Electron) zamiast serwera dev: graf 826 modułów (112 MB z mapami źródeł
  inline) ładuje się 4,6–5,7 s na stronie i drugi raz w workerze (start pasa 4,4–5,3 s od init workera) — szacunkowo
  −4…−8 s na każde przeładowanie. Koszt: mały–średni (skrypt „graj z paczki”), ale gracz traci podmianę kodu na żywo.
- Ciepła pamięć shaderów u gracza — pomiar na stałym profilu Chrome (opcja `wspolne.mjs`): w jednej sesji nie pomaga,
  zysk między sesjami nieznany.

Znane: tryb off na stronie z wczytaniem trzyma 620 ms (bez nich partia skóry `hull:beamBatch` pierwszego kadłuba
kompiluje się w klatce przylotu do układu proceduralnego — A/B 4 z 4; przyczyna do zbadania).

#### Dlaczego pas w workerze budował się 19–20 s (pomiar 2026-11-25, druga runda)

Narzędzie: `podroz-gra.mjs --czasy 1 --czasyProfil 1` — profil CPU workera renderu przez cały przylot (próbka 500 µs,
`<tryb>__czasy-<cel>.cpuprofile`), kroki wypieku banku skał (CPU kontra czekanie na GPU) i CPU kolejki rozgrzewki wg
fazy w dzienniku workera.

- Bank skał: CPU 0,1 s (kompilacja przejść 36–110 ms, rysunki 9–16 ms), czekanie na `compileAsync` 11,7–14,2 s, odczyt
  promienia 0,01–0,5 s. Generator planet: 0,4 s CPU na ~15 s „kompilacji”. Taktu klatką ani budzikiem w tych krokach nie
  ma (hipoteza (a) odpada).
- Wątek workera w tym czasie zajęty w 100% (praca 23,7 s z 29,9 s profilu hf-0004; 29,2 z 37,9 s w Słońcu): 11,0 s jednym
  ciągiem w `ExplosionFx._warm` → `Core3D.prewarmPass` (rozgrzewka brył gazu wybuchów, ~20 brył × kamera z góry i 3D).
  Obietnice GPU (`compileAsync`, `mapAsync`) wracają dopiero po zwolnieniu wątku — bank i generator planet czekały na
  wątek, nie na GPU (hipoteza (b)). W trybie off ten sam koszt idzie na stronie (krok „cień pól” hf-0004 15–16 s).
- Przyczyna kosztu: pułapka 40 (reguła `webgpu-tsl`) w `gasVolume.js` — `.toVar()` wyrażeń (`rd`, `ro`, `t`, gęstość)
  czytanych setki razy w marszu: 8,6 mln wywołań `getNodeType`, ~0,9 s NodeBuildera na bryłę (Node). Po `gasVar(typ,
  wyrażenie)` — 62 tys., ~0,03 s (strażnik `tests/gasVolumeBuild.test.mjs`). Obraz bez zmian (te same wyrażenia w WGSL;
  A/B `wybuchy-demo.mjs` w szumie dema między przebiegami, ta sama średnia jasność kadrów).
- Kolejka rozgrzewki w fazie `'after'` (rzeczy spoza pierwszej klatki) to w workerze 0,3–0,5 s CPU na ładowaniu —
  przeniesienie za klatkę zero dałoby tyle, kosztem kompilacji w pierwszych sekundach gry; niezrobione.

| ms od przeładowania (worker) | hf-0004 przed (2 przebiegi) | hf-0004 po | Słońce przed (2 przebiegi) | Słońce po |
|---|---:|---:|---:|---:|
| moduł gry ruszył | 5 402 / 5 434 | 4 068 | 5 046 / 5 479 | 4 170 |
| pas — czekanie na worker | 25 163 / 24 118 | 14 088 | 18 103 / 21 548 | 12 146 |
| klatka zero workera | 971 / 986 | 1 187 | 7 715 / 5 123 | 2 347 |
| pierwsza klatka gry | 35 013 / 34 190 | 21 298 | 38 849 / 42 012 | 25 334 |
| koniec przejścia | **36 856 / 36 031** | **23 132** | **40 729 / 43 993** | **27 233** |
| praca wątku workera (profil) | 24 215 / 23 687 | 10 601 | 26 987 / 29 197 | 13 657 |

Drugi przebieg „po” (bez profilu): hf-0004 22,9 s, Słońce 28,2 s. Pierwszy pomiar dnia (przed obiema rundami): hf-0004
38,1 s, Słońce 49,0 s. Graf modułów w przebiegu „po” szybszy
o ~1,3 s bez zmian w ładowaniu modułów — rozrzut maszyny (gra użytkownika obok).

GRA 240 Hz: czasy nie zależą od taktu klatki (budowy grafów i czekanie na GPU — bez klatki i budzika), więc wynik
z harnessu 30 kl/s przenosi się wprost; to ta sama maszyna (7800X3D, RTX 5080). U gracza dochodzi własne obciążenie
przeglądarki, nie częstotliwość ekranu.

Co dalej (do decyzji): reszta pasa w workerze to teraz czekanie na GPU (bank 3,8–4,1 s kompilacji, w hf-0004 odczyt
3,5 s za wypiekiem planet), a wątek workera stoi ~40% czasu ładowania.

### Skupiska chmur — osobna warstwa mapy, mgławice ozdobą (decyzje użytkownika 2026-11-27)

Słowa użytkownika: „na mapie gwiezdnej powinny być skupiska chmur — w które jak wlecisz, to masz mniejszy zasięg radaru
(ciężej cię wykryć) i wolniej lecisz. Zobacz, jak to wygląda w Starsectorze. Niektóre chmury są burzowe i uszkadzają
statek.” oraz „mgławice są nawet ładne”. Wcześniej: „obecnie są to jakieś paski rozsiane wszędzie, potrzebuję skupiska
z o wiele lepszą grafiką”. Wniosek: terenem strefy są CHMURY (czytelny kształt = obszar działania), kolorowe mgławice
zostają jako ozdoba, a szarobrązowe pasma tła (wypiek galaktyki, sieć ośrodka) schodzą do ledwie widocznych.

KOREKTA TEGO SAMEGO DNIA: pierwsza wersja ZASTĄPIŁA mgławice skupiskami (mgławica jako mniejsze „serce” w środku
skupiska, w nowym miejscu). Użytkownik: „ty zastąpiłeś nebule tymi chmurami zamiast dodać chmury do mapy?” i na pytanie,
czy mgławice mają same działać — „ozdobą”. Stan po korekcie: mgławice wracają DOKŁADNIE jak były (miejsca, rozmiary,
rodzaje, nazwy), chmury są osobną warstwą DODANĄ do mapy, działają tylko chmury.

ROZPOZNANIE (zrzuty `.tmp/strefa-obraz/przed/off/`, 1920 × 1080): pasma „wszędzie” = wypiek galaktyki `tlo.webp` przy
`bgGain` 0,42 (ukośna Droga Mleczna z pasami pyłu przez cały sektor) + turkusowa sieć włókien ośrodka międzygwiezdnego
z bliska; mgławice rozgrywki = duszki z sześciu wspólnych wypieków 1280 × 800 w elipsie (rozmyte z bliska: ~30–50 px
na ly przy locie 190 px / ly), mgiełka wzoru rozgrywki przy `hazeGain` 0,04 praktycznie niewidoczna — gracz nie widział,
gdzie teren działa.

DANE (SECTOR_VERSION 2 — układy, szlaki i mgławice bez zmian; dochodzi lista chmur, teren liczy się z chmur):
- `sector.nebulae` = 14 MGŁAWIC-OZDÓB: ten sam strumień `'mgławice'` co w wersji 1 (losowania dawnych burz zostają, żeby
  nie przesunąć kolejnych mgławic) — sprawdzone dla ziaren 1, 7, 42: lista identyczna z wersją 1. Bez wpływu na lot i
  czujniki; `nebulaDensityAt` (elipsa) zostaje tylko dla obrazu 2D i dema. `storms` mgławicy puste.
- `sector.clouds` = 14 SKUPISK CHMUR (strumień `'chmury'`, kształt z własnego strumienia próby `'chmury-płaty'`): płaty-koła
  (do 12; `lobes` — płaska tablica x, y, r, w; w < 0 = pustka) w formach po kolei: łuk z zatoką, kłąb, pasmo, pierścień
  z pustką (+ 1–2 kłębki przy brzegu). Pola: `id` (`ch-N`), `form`, `r` (okrąg opisany — poza nim gęstość 0), `rx` / `ry`
  / `angle` (obwiednia — układ burz), `density`, `seed`, `storms`. Chmury omijają mgławice (odstęp środków ≥ 0,62 · r
  chmury + półoś mgławicy — w środku mgławicy pole chmur = 0) i siebie nawzajem; rdzeń czysty (okrąg opisany ≥ 22 ly od
  Słońca; skupisko graniczne ≥ 14 ly, ≤ 40 ly).
- Gęstość: `cloudDensityAt` = `density` · próg(q + (szum − 0,5) · 1,1 · min(3q, 1)) · (0,7 + 0,6 · szum), q = Σ w ·
  (1 − d²/r²)² (`CLOUD_FIELD`, `cloudFieldAt`). Udział chmur w sektorze 13,9% (dawne mgławice-teren ~14%).
- Burze: 19, `st.cloud`, na gęstych płatach (najwyżej 4 w skupisku, po kolei w `sector.storms`); `stormPosition` bierze
  skupisko z `sector.cloudById`.
- `zoneAt`: `out.cloud` / `out.cloudId`; `out.nebula` / `out.nebulaId` niosą TE SAME wartości pod nazwami sprzed chmur
  (czyta je klej gry, HUD i blok migawki — do przemianowania przez właściciela kleju). Układy: `cloud`, `cloudDensity`
  (19 układów w chmurach; `nebulaDensity` = ta sama liczba pod dawną nazwą — czyta ją `zoneState.js`), `nebula` — id
  mgławicy przy gwieździe jak w wersji 1 (karta układu). Start ukryty i odsłanianie układów (`sectorExploration.js`) liczą
  z `cloudDensity`.
- Koszt `zoneAt` 0,29 µs na punkt (przed: tego samego rzędu); młoda sterta V8 rośnie jak przed zmianą (pakowanie u32
  haszy `fbm2` — nie obiekty; pomiar tym samym skryptem na obu wersjach: 1,45 → 1,49 MB na 4000 wywołań).

OBRAZ (`src/3d/sector/zoneClouds.js`, kafle `zoneCloudNoise.js`): wzór rozgrywki liczony w shaderze 1:1 (płaty z
tablicy uniformów, fbm na u32) — brzeg chmury = brzeg działania przy każdym przybliżeniu, bez tekstur na skupisko.
Wygląd z dwóch kafli szumu 512 × 512 z plików (`chmury-a.png`: wysokość kłębów z kopuł Worleya w czterech skalach +
gradient → światło reliefu bez dodatkowych próbek; `chmury-b.png`: drobne komórki i dwa gładkie szumy), trzy skale
kłębów z wolnym dryfem, poziom mipmapy liczony z przybliżenia (próbki bez pochodnych — ciężka część tylko tam, gdzie pole
> 0). Warstwy: welon (ciemna miękka otoczka od progu działania) → masa (kłęby ze światłem z lewej-góry, cieniem w
zagłębieniach, jaśniejszym środkiem) → iskry; chmura zasłania gwiazdy tła (mieszanie premultiplied). Burze: fioletowa
masa z pulsującą poświatą w promieniu burzy (położenia co klatkę w tablicy uniformów) + dotychczasowe wiry, błyski i
pioruny. Mgławice z sześciu wypieków rysują się jak przed zmianą (te same duszki w tych samych elipsach).
Tło: `bgGain` 0,42 → 0,16, ośrodek × 0,12 (`ZONE_LOOK`).

PLIKI I PAMIĘĆ: + `chmury-a.png` 0,78 MB, `chmury-b.png` 0,82 MB (razem katalog 8,0 MB); GPU + 2 × 512² RGBA8 z
mipmapami ≈ 2,8 MB; tablice uniformów 168 + 20 vec4. Kafle liczy `node scripts/strefa-szum.mjs` (czysty JS, ~0,45 s;
w grze tylko zapas przy braku pliku). Obrazy tła i mgławic bez nowego wypieku (zależą od ziarna sektora, nie wersji).

A/B: `?chmury=stare` — obraz sprzed chmur (mgławice z mgiełką, pełne tło i ośrodek, bez warstwy chmur; rozgrywka
dalej liczy z chmur) do czasu oceny użytkownika; potem dawna gałąź i jej mgiełka do usunięcia.

NARZĘDZIE WYGLĄDU: `node scripts/webgpu/strefa-chmury.mjs` — sam `ZoneImage` na własnym rendererze z postem jak gra
(~20 s na przebieg, zrzuty: sektor, skupisko w trzech przybliżeniach, burza, `--wszystkie 1`); wynik w grze sprawdza
`strefa-obraz-gra.mjs`.

POMIAR W GRZE (2026-11-27, `strefa-obraz-gra.mjs`, headless 1920 × 1080, takt 30 kl/s, RTX 5080; kadr „w burzy” —
chmura na ~połowie ekranu, przybliżenie 55 px / ly; ten sam kadr z `?chmury=stare`): klatka strefy na GPU — tryb off
0,36 ms (dawny wygląd) → 0,43 ms (chmury), tryb worker 0,40 → 0,40 ms; CPU klatki workera 0,33 → 0,44 ms. Błędy konsoli
0, pipeline'y synchroniczne strefy 0 w obu trybach (tryb off przy starcie strony — znana czwórka PMREM z
`shipModels3DGame.js`, raz jest, raz nie; sprzed tej pracy). Trzy strony (`podroz-gra.mjs --tylkoStrony 1`: Słońce,
układ bez domu, pustka) startują bez błędów w obu trybach. Pamięć GPU: 41,0 MB obrazów tła i mgławic (bez zmian) +
2,8 MB kafli szumu. Pomiar w 5120 × 1440 — do zrobienia, gdy na maszynie nie działa gra użytkownika (szacunek z liczby
pikseli: ~1,5 ms GPU w najgorszym kadrze).

DO ZROBIENIA (kolejne kroki tego etapu): rodzaje i barwy skupisk (dziś wszystkie granatowe), ruch chmur burzowych
(wir), głębia z paralaksy drugiej warstwy, strojenie widoku całego sektora (z daleka chmury wyglądają jeszcze zbyt
gładko), cienkie łuki na brzegach kopuł kafla (profil kopuły), pomiar kosztu klatki w 5120 × 1440.
SPRAWY POZA OBRAZEM (dla sesji prowadzącej): napis HUD „mgławica N%” → „chmury N%” i pola `zs.nebula` → `zs.cloud`
(klej 1A, `src/ui/zone/zoneOverlay.js`), obraz zastępczy 2D w `zoneOverlay.js` maluje mgławice (`nebulaDensityAt`), a nie
chmury — do przestawienia na `sector.clouds` + `cloudDensityAt`; `zoneState.js` czyta `nebulaDensity` układu → docelowo
`cloudDensity`; uszkodzenia od burzy (`zoneAt().hazard` jest, nikt go nie zużywa — `src/game/zone/**`); demo
`dema/mapa-gwiezdna*` nie rysuje chmur (mgławice jak dotąd, HUD dema pokazuje warunki z chmur, których nie widać).
### Skala ekranu strefy — jednostka z wysokości okna (zgłoszenie użytkownika 2026-11-27)

Zgłoszenie: „na mapie gwiezdnej wszystko wydaje mi się za małe, przybliżenie też jest zablokowane za bardzo”. Przyczyna:
rozmiary strefy dobierano na klatkach 1280 × 720, a zoom był w px CSS na ly bez związku z oknem — na ekranie 1440 px
wysokości kadr lotu obejmował 7,6 ly zamiast 3,8, a gwiazdy, okręty, linie i napisy miały te same px co w 720 (względem
ekranu o połowę mniejsze); najbliższe przybliżenie 420 px / ly (2,2 × lot), gwiazda i okręty z sufitem (20 px przy 267 px
/ ly, skala 1,35 przy 346 px / ly). Zasady i pliki: reguła `strefa-w-grze`, „Skala ekranu strefy”.

- Jednostka `unit` = clamp(H / 720; 0,75; 3) — stałe kamery, rozmiary gwiazd i okrętów, linie, odsunięcia i trafienia myszą
  w px logicznych × `unit`; napisy w skali HUD-u gry (clamp(H / 1080; 0,85; 1,4) × 1,05, najmniej 1); najbliższe
  przybliżenie 760 px logicznych / ly = 4 × lot; krzywe bez sufitów (gwiazda powyżej lotu potęga 0,84, okręty 0,85, ikony
  × 1,15).
- Pomiar w grze (`HULLFALL_HARNESS_TAKT=1 node scripts/webgpu/podroz-gra.mjs --skala 1 [--okno 5120x1440]`, strona pustki,
  liczby z gry; gwiazda klasy o rozmiarze 1, Atlas — sylwetka 24 px przy skali 1, fregata 7 px; granica = promień
  okręgu 0,6 ly). „Przed” — wzory sprzed zmiany przy tych samych zoomach:

| zoom | wielkość | 720 przed | 720 po | 1440 przed | 1440 po |
|---|---|---:|---:|---:|---:|
| cała mapa (`fitZoom`: 6,7 / 13,3 px CSS / ly) | gwiazda | 3 | 3 | 3 | 6 |
| | Atlas | 10,1 | 11,6 | 10,1 | 23,2 |
| | fregata | 2,9 | 3,4 | 2,9 | 6,8 |
| | promień granicy | 4 | 4 | 8 | 8 |
| lot (190 px / ly; po zmianie × jednostka: 190 / 380) | gwiazda | 14,3 | 14,3 | 14,3 | 28,5 |
| | Atlas | 24 | 27,6 | 24 | 55,2 |
| | fregata | 7 | 8,0 | 7 | 16,1 |
| | promień granicy | 114 | 114 | 114 | 228 |
| | kadr w pionie | 3,8 ly | 3,8 ly | 7,6 ly | 3,8 ly |
| najbliżej (420 px / ly; po zmianie 760 / 1520) | gwiazda | 20 | 45,7 | 20 | 91,3 |
| | Atlas | 32,4 | 89,7 | 32,4 | 179,3 |
| | fregata | 9,5 | 26,2 | 9,5 | 52,3 |
| | promień granicy | 252 | 456 | 252 | 912 |
| | kadr w pionie | 1,7 ly | 0,95 ly | 3,4 ly | 0,95 ly |
| — | najmniejszy napis | 10 | 10 | 10 | 14 |

- Kliknięcia przez CDP (px CSS): wybór układu i „WYZNACZ KURS” — w 1280 × 720 (worker, off) i 5120 × 1440 (worker) działają.
  Pierwszy przebieg znalazł starszy błąd: niewidoczny panel dialogu fabuły (`.st-dialogue.scene`, opacity 0,
  `pointer-events: auto`) zjadał kliki z dołu środka ekranu — na stronie pustki warstwa fabuły nie dostaje `hidden`
  (strefa nie woła `storyOverlay.update`); mysz panelu teraz tylko z `.on` (`assets/css/story.css`, strażnik
  w `tests/zoneScreen.test.mjs`).
- Zrzuty: `.tmp/podroz/skala-720b/<tryb>__skala-1280x720-{mapa,lot,blisko,karta}.png`,
  `.tmp/podroz/skala-1440/worker__skala-5120x1440-{mapa,lot,blisko,karta}.png`; liczby w `<tryb>__skala-<W>x<H>.json`.
- Trzy strony (`podroz-gra.mjs --tylkoStrony 1 --stronySol 1`, worker i off): 0 błędów, 0 pipeline'ów synchronicznych.
- Przejścia przez granicę (`przejscia-gra.mjs --tylko granica`, okno 1600 × 900 — jednostka 1,25): narzędzie z
  `crossBoundary(600)` nie łapało faz wylotu — stabilizator wyhamowuje Atlas ~960 j. przed okręgiem (1500 j. w głąb),
  wylot rusza dużo później albo wcale (tak samo na `35c2bdb9` sprzed zmiany skali). Narzędzie przekracza granicę z
  3000 j./s (jak wyjście z pędem po TRAVEL TO). Wynik, worker i off: wylot, przylot do Słońca i przylot z przeładowaniem
  do alfa-centauri — po 25 zrzutów faz, `zoomFxLog` jak na bazie (`in` wylotu 2,236 / 1,643 / 0,779 / 0,058), zoom
  strefy w px CSS × 1,25 (ten sam kadr w ly), 0 błędów konsoli, pipeline'y synchroniczne: worker 0, off — znana czwórka
  PMREM (`.tmp/przejscia/odtw3000/`). Dwa błędy konsoli w kroku „Słońce (P2b do przeładowania)” z wcześniejszego
  przebiegu się nie powtórzyły (ten sam przebieg, ta sama prędkość); tamten szedł w trakcie gry użytkownika w Forza
  Horizon 6 i przerwano go z zewnątrz przed zapisem treści — najpewniej skutek obciążenia karty grą, nie kodu.

SKALA EKRANU I DETAL Z BLISKA (2026-11-27, po scaleniu jednostki ekranu H / 720 i przybliżenia do 760 jednostek / ly):
poziom mipmapy kafli chmur liczony z px BUFORA na ly (wcześniej z zoomu w px okna — błąd przy jednostce ≠ 1); kłęby
dostały dwie drobniejsze skale kafla (razem pięć) i próbkowanie B-spline przy powiększeniu kafla; mgławice-ozdoby —
fakturę z kafla szumu wchodzącą między 60 a 260 jednostek / ly (duszek 1280 × 800 był z bliska gładką plamą). Zrzuty
strony roboczej: 1280 × 720 (`.tmp/chmury/unit-720d/`) i 5120 × 1440 (`.tmp/chmury/unit-1440b/` — sprzed wzmocnienia
faktury mgławic; chmury aktualne): przy 760 jednostkach / ly bez kratki, pasm i rozmycia. W grze (`strefa-obraz-gra.mjs --tylko burza`, 1280 × 720, oba tryby): 0 błędów, 0 pipeline'ów synchronicznych strefy, klatka strefy na GPU 0,20 ms
(off) / 0,19 ms (worker). Koszt klatki w 5120 × 1440 w grze — nadal niezmierzony.

### Chmury jako gaz — trzy warianty do wyboru (2026-11-30, po ocenie użytkownika z 2026-11-29)

Ocena z gry: skala — „znacznie lepsza”; chmury — „nie podobają mi się, wyglądają jak jakaś pianka”, potem: „z bliska
jeszcze w miarę — z daleka słabo, jak zbita masa”. Przyczyna: chmura była nieprzezroczystą powierzchnią w jednej barwie
z cieniowanym reliefem i twardym obrysem. Nowy wygląd (`src/3d/sector/zoneGas.js`): świecenie i pochłanianie z gęstości,
budowa z kafla faktury gazu (`chmury-c.png` — włókna, welony, żyły pyłu; kafel liczony w czystym JS, nie z wypieku
objętościowego: wypieki mgławic są duszkami z czarnym brzegiem, nie kaflami), dwie warstwy z paralaksą, jądra w HDR.
Warianty adresem `?chmury=`: `a` welony i włókna (najbardziej przejrzysty, sieć jasnych nitek), `b` gęsty gaz z żyłami
pyłu (masywne obłoki zasłaniające tło, ciemne pasma, ciepłe jądra), `c` świecąca mgła z jądrami (miękka poświata
rozchodząca się w nic — domyślny), `pianka` — dawny relief, `stare` — bez chmur. Wzór rozgrywki i rozmieszczenie bez
zmian (`SECTOR_VERSION` 2). Kadry strony roboczej: `.tmp/chmury/g5-zestaw/` (trzy warianty obok siebie, 1280 × 720),
`.tmp/chmury/g5-a|b|c/`, `.tmp/chmury/g5-1440-*`. Pliki: + `chmury-c.png` 0,84 MB (katalog ~8,9 MB); GPU + 1,4 MB.
Do zrobienia po wyborze: dopracowanie wybranego wariantu (barwy na skupisko, burze — dziś okrągłe wiry dawnej warstwy
`Strefa:burze` leżą na gazie jak krążki), usunięcie pozostałych wariantów i pianki.

### Chmury w skali lotu — ławice małych skupisk (decyzja użytkownika 2026-11-30)

Ocena użytkownika (cytat): „myślę, że coś jest nie tak z instrukcją, bo agent i ty rozkazujecie / tworzycie ogromne
skupiska chmur à la nebula. To miały być mniejsze skupiska na warstwie gameplayowej”. Na opis skali lotu: „Tak, przerób”.
Błąd był w zleceniu („kilka–kilkanaście skupisk czytelnych z całej mapy”): 14 skupisk o średnicy 14–50 ly przy kadrze
lotu 13,5 × 3,8 ly i przelocie 0,2 ly/s to minuty lotu przez jedno — skala mgławicy, nie terenu.

DANE (`SECTOR_VERSION` 3; układy, szlaki, piraci, mgławice bez zmian — sprawdzone dla ziaren 1, 7, 42):
- 14 ŁAWIC (`sector.cloudShoals`; promień docelowy 4,5–8,5 ly, największa 10–12,5, graniczna przy starcie 5,5–7,5 i
  ≤ 40 ly od Słońca; rdzeń czysty jak dotąd — 22 ly, graniczna 14), w każdej 4–36 SKUPISK (`sector.clouds`) losowanych
  w płatach formy ławicy z odstępem środków ≥ 0,72 · (r1 + r2) + 0,3 ly. Ziarno 1: 216 skupisk, 2056 kłębów, 52 burze
  (ziarna 7 / 42: 238 / 232 skupiska).
- Średnica skupiska (okrąg opisany; widoczna chmura jest mniejsza): p10 1,44 / mediana 1,80 / p90 3,03 / maks 5,42 ly.
  Średnica kłębu: p10 0,34 / mediana 0,62 / p90 1,04 ly.
- Pod chmurą (gęstość > 0,1) 1,8% sektora (ziarna 7 / 42: 2,2%); przed zmianą 13,9%. Cel orientacyjny 4–8% nie jest
  osiągnięty świadomie: przy tej skali wymagałby 500+ skupisk albo większych skupisk; do oceny w grze (skala i gęstość
  to dwie liczby: `CLOUD_SCALE`, `CLOUD_GEN.perR2`).
- Burze: co piąte skupisko (co czwarte z nich ma dwie), promień 1,1–1,7 promienia kłębu (~0,4–1 ly), okres 45–120 s.
- Układy „w chmurach” (pole `cloud`): gwiazda w skupisku albo do 1,6 ly od jego okręgu — 13 układów (przed: 19),
  9 ukrytych na starcie.
- Wzór gęstości: szum brzegu 1,4 / ly (fala ~0,7 ly; było 0,22 / ly), siła szumu 0,7 (było 1,1) — kłąb 0,3 ly nie
  rozpada się w szum, brzeg zostaje czytelny.
- Jedna tabela `CLOUD_GEN` + mnożnik `CLOUD_SCALE` (dziś 1): skala chmur zmienia się jedną liczbą.

ROZGRYWKA (liczby `ZONE` bez zmian: spowolnienie 0,5, czujniki 0,7; pomiar `stepShip`, przelot 0,2 ly/s): przelot przez
środek skupiska — mediana 8,3 s w chmurze (p90 14,2 s), przecięcie największego kłębu po średnicy ~7 s, objazd skupiska
półokręgiem — mediana 14,2 s (p90 23,8 s). Wlot w kłąb: prędkość spada do ~0,107 ly/s w ~1 s (zwalnianie ≤ 0,107 ly/s²
— ogranicza je hamowanie statku, nie ma skoku). Koszt `zoneAt` 0,23 µs na punkt (odrzucanie całych ławic okręgiem;
bez niego ~2 µs przy 216 skupiskach).

OBRAZ: te same warianty gazu (`?chmury=a|b|c|pianka|stare`, domyślny c) ze skalami faktury dla małych skupisk; jedna
siatka instancji; burze osadzone w gazie; barwa wspólna dla ławicy. HUD strefy: „chmura N% — …”. Kadry:
`.tmp/raport/male/`.

### Chmury jako pojedyncze przeszkody na drodze, style na jednej mapie (decyzja użytkownika 2026-11-30)

Słowa użytkownika po obejrzeniu ławic w grze (cytat w całości): „kolejny błąd — są to skupiska, a mają być »przeszkodą
na drodze«, nie skupiskami. Skupiska to już nebule. Poprawić. Zachować różne style chmur na jednej mapie — tamta sesja
proponuje mi kilka styli i mam wybrać — w innej części mapy obok innej nebuli niech da po prostu inny styl, czyli różne
style na jednej mapie. Nie skupiamy kilku chmur, jedna duża o nieregularnym kształcie. Gdzieniegdzie małe też spoko —
ujednolicić.” Ławice z poprzedniej sekcji (wersja 3) są więc WYCOFANE; liczby rozmiarów i rozmieszczenia niżej to
interpretacja sesji prowadzącej i strojenie, nie słowa użytkownika.

PRZYJĘTE PRZEZ UŻYTKOWNIKA 2026-11-30 (po kadrach kroku 1: cała mapa, trasa, duża i mała chmura; cytat: „Pasuje,
dopracuj”): rozmiar, liczba i rozmieszczenie chmur z listy niżej — także chmury w rdzeniu przy szlakach i czysta
okolica startu 6 ly. Skali ani rozkładu nie zmieniać bez nowej decyzji; dalsza praca to wygląd.

DANE (`SECTOR_VERSION` 4; układy, szlaki, piraci, mgławice bez zmian — sprawdzone dla ziaren 1, 7, 42):
- `sector.clouds` — POJEDYNCZE chmury, cel 40 (`SECTOR_DEFAULTS.clouds`); ziarno gry: 34 (26 dużych, 8 małych — trzy
  duże na jedną małą), ziarna 7 / 42: 40 / 38. `sector.cloudShoals` nie istnieje.
- Jedna ciągła masa (`makeCloudBody`): kłęby wzdłuż krętego grzbietu co 0,62 promienia + do 3 odnóg; bez satelitów i
  pustek. Widoczna masa (gęstość > 0,1): duża — długość 5,5–8,6 ly (mediana ~7), szerokość z ramionami 2,6–6,6 ly
  (mediana ~4,6); mała — długość 1,7–3,0 ly.
- „Na drodze”: środek na odcinku między układem a jednym z jego dwóch najbliższych sąsiadów (odcinki 3,5–16 ly, w
  35–65% długości), oś długa w poprzek trasy ± 0,6 rad. Chmury w całym sektorze, także w rdzeniu (7 chmur bliżej niż
  22 ly od Słońca); czysta tylko okolica startu — 6 ly (`CLOUD_GEN.clearStart`; decyzja o czystym rdzeniu należy do
  użytkownika). Przerwa brzeg–brzeg między chmurami ≥ 5 ly. Gwiazda nie w środku masy (pole kłębów ≤ 0,75).
- Pod chmurą 3,5% sektora (ławice: 1,8%; pierwsza wersja dużych skupisk: 13,9%).
- Burze: duża chmura 1–3 (80% dużych), mała jedna (15% małych); 45 burz; promień 0,55–0,85 promienia kłębu, okres
  60–160 s.
- Style: region = najbliższa mgławica-ozdoba; a / b / c = 12 / 11 / 11 chmur (ziarna 7 / 42: 14 / 13 / 13 i
  11 / 11 / 10).
- Układy „w chmurach”: gwiazda w masie albo do 1,0 ly od jej brzegu — 23 układy, 14 ukrytych na starcie.
- Wzór gęstości: szum brzegu 0,6 / ly (fala ~1,7 ly), siła 0,7.

ROZGRYWKA (liczby `ZONE` bez zmian: spowolnienie 0,5, czujniki 0,7; pomiar `stepShip`, przelot 0,2 ly/s, lot w poprzek
osi długiej przez środek, od 1 ly przed masą do 1 ly za nią): duża chmura — przelot 54,5 s (p90 73 s), z tego 32 s w
chmurze; objazd krótszym końcem 57,8 s (p90 63 s); strata względem lotu bez chmury ~13 s przez i ~17 s naokoło; w 11
z 26 dużych chmur objazd jest szybszy. Mała — przelot 30 s (17 s w chmurze), objazd 29 s. Wybór „przez czy naokoło”
jest więc wyrównany bez zmiany liczb rozgrywki.

OBRAZ: style gazu a / b / c mieszane na jednej mapie (siatka i materiał na styl), `?chmury=a|b|c` wymusza jeden,
`pianka` i `stare` zostają do porównań. Kadry: `.tmp/raport/pojedyncze/`.

### Tło strefy — warianty do wyboru (2026-11-30)

Słowa użytkownika (2026-11-30): „no i te tło. obecne ma za dużo gwiazd — trzeba to dopracować — i nawet z mniejszą
ilością gwiazd jest dobre do latania po układzie słonecznym. W galaktyce trzeba zrobić inne tło — w końcu widzimy
układy słoneczne, trzeba to przerobić.”

Odczytanie sesji prowadzącej (interpretacja, nie słowa użytkownika): na mapie gwiezdnej gwiazdy to układy, do których
się lata; tło z dywanem punktów konkuruje z nimi i wygląda jak tło lotu w układzie. Tło lotu WEWNĄTRZ układu
(`sky3D.js`, `skySphere.tsl.js`, `skyStars.tsl.js`) nie zostało zmienione — na pytanie, czy ma dostać mniej gwiazd,
użytkownik odpowiedział (2026-11-30): „Zostaw jak jest”.

DECYZJA UŻYTKOWNIKA (2026-12-01, po obejrzeniu zestawień i gry na 5450; sesja prowadząca polecała `b`, sesja tła `a`):
„a — ramię galaktyki”. Tło `a` zostaje domyślne (`ZONE_BACKDROP_DEFAULT`); `b`, `c` i `stare` zostają pod adresem do
porównań (dodajemy, nie zastępujemy).

Warianty adresem `?tlo=` (moduł `src/3d/sector/zoneBackdrop.js`, niezależne od `?chmury=`; `?chmury=stare` ma zawsze
tło `stare`):
- `a` — „ramię galaktyki” (domyślny): gładka, prawie biała poświata nierozdzielonych gwiazd w pasach ramienia, ledwie
  widoczne ziarno zamiast punktów, ciemne pasma pyłu wydłużone wzdłuż ramienia na trzech głębokościach (bliższe dwie
  wchodzą dopiero z przybliżeniem).
- `b` — „głęboka pustka”: prawie czerń z wielkimi plamami barwy (indygo, umbra, stal), rzadkie dalekie galaktyki jako
  wydłużone smużki i blade włókna pyłu na dwóch głębokościach.
- `c` — zachowawczy: dawne tło z gwiazdami paralaksy przerzedzonymi o ~2/3, słabszymi i mniejszymi; gwiazdy nieba bez
  halo i bez najjaśniejszej siatki.
- `stare` — tło sprzed zmiany, ten sam graf i WGSL (do porównania).

Wspólne dla a i b: pył prędkości (drobiny pod mapą widoczne tylko w ruchu kamery — stojąca mapa jest czysta) i dither
wartości ekranu (post gry nie ma ditheru — bez niego ciemne gradienty pasmują). Wszystko liczone w shaderze z kafli
szumu chmur B i C i haszy komórek — bez nowych plików, wypieków i zmiany stempla.

Przebieg oceny kadrów: pierwsza wersja wariantu a — ciepła poświata z kłębami z progu szumu — wyszła jak brązowy dym
i została przerobiona na gładką, prawie białą poświatę z pasmami pyłu wzdłuż ramienia. Na całej mapie drobne pasma
i ziarno poniżej 2 px bufora wyglądały jak rysy i piasek — bliższe pasma wchodzą teraz dopiero z przybliżeniem, a
komórka ziarna ma stałą liczbę px bufora. W wariancie b jądra galaktyk tła mocniejsze niż dysk wyglądały jak rozmyte
gwiazdy — jądra osłabione, galaktyki to smużki. Zasady wyglądu i warunki dobrego tła: reguła `strefa-obraz`
§ „Tło strefy”.

Narzędzie: `node scripts/webgpu/strefa-tlo.mjs [--out .tmp/tlo/<tag>] [--rozmiar 1280x720] [--tla stare,a,b,c]
[--look c] [--gpu 1]` (strona robocza z samym `ZoneImage` i postem jak gra; kadry: cała mapa, lot w trzech miejscach
w ruchu i w bezruchu, zoom 80, najbliżej), zestawienia `python scripts/webgpu/strefa-tlo-zestaw.py`. Test:
`node --test tests/zoneBackdrop.test.mjs`.

Do zrobienia po wyborze: zostaje jeden wariant, reszta i `stare` do usunięcia; jeśli wygra a albo b — plik `tlo.webp`
(2,6 MB, ~16 MB GPU) i jednostka `tlo` wypieku przestają być potrzebne (usunięcie razem ze stemplem — osobny krok);
odpowiedź użytkownika w sprawie tła lotu w układzie.

**Liczby (pomiar strony roboczej, 5120 × 1440):** czas GPU całej klatki strony roboczej (pass sceny strefy z MSAA 4 +
bloom + wyjście; znaczniki czasu renderera, mediana z 24 klatek, RTX 5080, wygląd chmur `c`, stan po scaleniu chmur w
skali lotu) — lot w pustym miejscu / lot przy chmurze i mgławicy / cała mapa [ms]: `stare` 1,18 / 1,23–1,30 / 1,24–1,34;
`a` 0,59 / 0,81 / 0,73; `b` 0,57 / 0,70 / 0,62; `c` 0,99 / 1,10 / 1,09. Tło a i b jest tańsze od dawnego o ~0,5–0,6 ms
(7–9 próbek kafli zamiast 26 komórek gwiazd nieba, trzech warstw gwiazd i pięciu szumów ośrodka liczonych haszem), c —
o ~0,15–0,2 ms. Budowa grafu materiału tła w Node (NodeBuilder, CPU): `stare` ~105–115 ms, `c` ~100–130 ms, `a` ~42 ms,
`b` ~42–48 ms — rozgrzewka strefy na ekranie ładowania krótsza o ~60 ms dla a i b. Nowych plików, wypieków i tekstur
nie ma (stempel bez zmian), więc start strefy nie czeka na nic więcej; czasu startu w grze osobno nie mierzono.
To pomiar strony roboczej, nie `Core3D.gpuFrameMs` gry — do porównania wariantów między sobą.

**Kadry:** `.tmp/raport/tlo/720/` i `.tmp/raport/tlo/1440/` (`<wariant>-<kadr>.png`: `00-mapa`, `10-lot-pusto`,
`11-lot-pusto-stop`, `20-lot-uklad`, `30-lot-chmura`, `40-srednio-80`, `50-najblizej-uklad`, `51-najblizej-pusto`),
zestawienia stare | a | b | c: `.tmp/raport/tlo/zestawienia-720/` (siatka 2 × 2) i `zestawienia-1440/` (jeden pod
drugim, skala 0,5); w grze (wariant domyślny, oba tryby renderu, z nakładką): `.tmp/raport/tlo/gra/tlo-a/`.

### Ruch okrętów flot — osobne ciała zamiast zbitej grupy (2026-12-01)

Słowa użytkownika (2026-12-01): „a same statki — obecnie latają jako zbita kupa — da się zrobić, żeby były trochę
bardziej »fizyczne«?”

Stan przed zmianą: okręty floty rysowały się w sztywnym szyku `fleetFormation` (odstęp ≈ średnia długość ikony × 1,05 —
burta w burtę), cała grupa obracała się naraz kursem punktu floty, ogon każdego okrętu był historią PUNKTU floty z
przesunięciem w szyku.

Odczytanie sesji prowadzącej (interpretacja, nie słowa użytkownika): każdy okręt jest własnym ciałem (położenie,
prędkość, kurs), goni swoje miejsce w szyku z bezwładnością swojej klasy (fregata zwinna, pancernik ciężki); w zakręcie
szyk się rozciąga i składa, przy ruszaniu ciężkie zostają z tyłu; okręty nie nachodzą na siebie, odstępy większe niż
dotąd; szyk zależy od rodzaju floty (konwój — kolumna z eskortą na skrzydłach, patrol — klin, piraci — luźna wataha);
flota stojąca przy układzie dryfuje; ogon i dysze idą za własną drogą i ciągiem okrętu. Ruch czytelny i spokojny.

Model (reguła `strefa-obraz` § „Ruch okrętów flot” — stan i zasady; stałe w tabelach `SHIP_MOTION`, `FLEET_MOTION`,
`MOTION` w `src/render/zoneFleetMotion.js`):
- Rozgrywka bez zmian: flota zostaje punktem w `src/game/sector/` (zasięg ataku i kontaktu od punktu); ruch okrętów to
  wyłącznie obraz liczony po stronie renderu z położeń, kursu i prędkości punktu floty w widoku klatki (pola widoku już
  były — łańcuch widok → blok migawki bez zmian).
- Okręt = przesunięcie i prędkość względem punktu floty [u — px logiczne przy skali ikon 1, dynamika w skali lotu].
  Zmiana prędkości floty działa na okręty jak siła bezwładności; okręt przewiduje część `ff` przyspieszenia floty
  (fregata 0,7, pancernik 0,3, lotniskowiec 0,25) — reszta zostaje uchybem sprężyny (A / w²): przy ruszaniu ciężkie
  zostają z tyłu, przy hamowaniu wychodzą do przodu, w zakręcie wychodzą na zewnątrz. Przyspieszenie okrętu = `agi` ×
  manewr rodzaju floty (większe z przyspieszenia rodzaju i prędkość · obrót — inaczej ciężkie odpadały w najostrzejszym
  zakręcie floty), bok i hamowanie — części, kurs za prędkością z limitem obrotu. Odpychanie okrętów floty; postój —
  szyk luźniejszy i powolne krążenie wokół miejsc.
- Okręty na miejscach od razu przy skoku położenia (pierwsza klatka, przerwa zegara > 0,25 s, cofnięcie czasu, skok
  punktu floty, flota wchodząca w kadr) — bez lotu przez mapę i bez ogonów-kresek. Floty poza kadrem nie są liczone.
- Szyk w locie ≤ ~45 u (~52 px przy zoomie lotu) — wyraźnie wewnątrz zasięgu ataku / kontaktu 0,35 ly (66 px); kółko
  floty w nakładce obejmuje szyk (od zoomu ~40).
- `?szyk=stary` — dawny sztywny szyk bit w bit (ten sam WGSL i atrybuty, sprawdzone budową w Node).

Spotkanie flot (prośba sesji prowadzącej po zrzutach sesji kontaktu, 2026-12-01 — banda, konwój i Atlas nachodziły na
siebie): szyki flot, które w kadrze nachodzą na siebie, przesuwają się całe od siebie (mniejsza flota bardziej, od
Atlasa — sama flota, najwyżej 0,85 promienia szyku, dojście ~1 s), pojedyncze okręty odpychają się od sylwetki Atlasa.
Punkty flot, kółka i zasięgi bez zmian. Przy stojącym czasie strefy (rozmowa, pauza) okręty stoją dokładnie w miejscu.

Pomiar (2026-12-01, `strefa-szyk.mjs --koszt 1`, strona robocza: cały sektor 44 floty / 738 okrętów w ruchu, mediana
z 40 klatek; nowy / `?szyk=stary`):

| kadr | CPU `ZoneImage.update` | GPU klatki obrazu strefy |
|---|---|---|
| 1280 × 720, cała mapa (przed progiem `simZoomMin`) | 0,305 / 0,035 ms | 0,176 / 0,186 ms |
| 1280 × 720, zoom lotu | 0,030 / 0,025 ms | 0,167 / 0,168 ms |
| 5120 × 1440, cała mapa (z progiem — ruch nie liczony) | 0,030 / 0,025 ms | 0,767 / 0,771 ms |
| 5120 × 1440, zoom lotu | 0,035 / 0,020 ms | 0,695 / 0,696 ms |

Krok modelu w Node: cały sektor w kadrze ~0,06 ms na klatkę przy 240 Hz (~0,27 ms przy 60 Hz stron — dwa kroki
1/120 s). Bufor okrętów 33 × 739 × 16 B ≈ 390 KB; wysyłka 11,8 KB na klatkę + 11,8 KB co próbkę ogona (0,075 s).
Rysunki bez zmian (3). W grze (`strefa-obraz-gra.mjs --tylko sektor,floty`, scalony stan): off i worker — 0 błędów,
0 pipeline'ów synchronicznych. Serie klatek: `.tmp/raport/szyk/` worktree gałęzi szyku (zakręt, ruszanie, hamowanie,
postój; patrol, konwój, piraci; zoom lotu i najbliżej; nowy i stary).

### Spotkania flot — rozmowa przed walką (słowa użytkownika 2026-12-01)

Słowa użytkownika: „oraz spotkania flot — najpierw dolatujemy do floty i możemy z nimi gadać.”

ODCZYTANIE (sesja prowadząca, nie słowa użytkownika; wzór — okno spotkania floty w kampanii Starsectora): gracz podlatuje
do floty i otwiera rozmowę; banda, która dopadła Atlasa, odzywa się pierwsza; walka zaczyna się dopiero z wyboru w
rozmowie. Atak na konwoje i patrole oraz handel z konwojem — poza zakresem (bez martwych przycisków).

MODEL SPOTKANIA (`src/game/zone/zoneContact.js` — czysty, testy `tests/zoneContact.test.mjs`; kontroler — `zm.contact`
w `zoneMode.js`; panel — `zoneOverlay.js`; kwestie — `src/data/zone/contactLines.js`):

- KONTAKT: flota widoczna (mgła wojny strefy), w drodze (nie w porcie, nie rozbita), bliżej niż `ZONE_CONTACT.range`
  0,35 ly (dawny zasięg ataku) — klawisz F (akcja `zone.attack`, dziś „kontakt z flotą”), pad RT. HUD lotu pokazuje
  „F: KONTAKT — <flota>”, gdy taka flota jest. Bez floty w zasięgu — komunikat.
- PRZECHWYCENIE: zdarzenie floty `przechwycenie` (banda dogoniła Atlasa, < 0,18 ly) otwiera rozmowę zamiast
  natychmiastowego przejścia `intercept`. Banda, która goni Atlasa, zagadnięta przez gracza — też stawia warunki.
- W ROZMOWIE czas strefy stoi (zegar, floty, lot; autopilot zdjęty, klawisze lotu puszczone), mapa, skan, kurs i
  autopilot nie działają; kamera trzyma Atlasa i flotę w lewej części kadru (zoom: odstęp ~35% krótszego boku, w
  granicach lotu i najbliższego zoomu), panel — po prawej. Po rozmowie zoom wraca.
- PANEL: nazwa floty, rodzaj, frakcja, nastawienie (banda — wrogie, konwój — przyjazne, patrol — neutralne), skład
  w sylwetkach klas (rysunki floty z mapy, liczba na klasę, skład minus straty), 1–3 linie floty, wybory z numerami,
  podpowiedź klawiszy. Wybór niedostępny — szary, z powodem.
- KWESTIE: kilka wariantów na sytuację, wybór wariantu z hasza id floty i sytuacji (ta sama flota mówi to samo).
- WEJŚCIE: cyfry 1–4, strzałki ↑ ↓ + Enter, Esc = „Odleć”, gdy jest w wyborach (wtedy menu się nie otwiera); banda, która stawia warunki, „Odleć” nie daje — Esc otwiera menu (czas stoi, rozmowa czeka), mysz
  (podświetlenie i klik w wiersz), pad: krzyżak ↑ ↓, A — zatwierdź, B — odleć. Akcje `zone.talkUp / talkDown /
  talkPick / talkOk / talkLeave` (kontekst `zone`, bramka — rozmowa otwarta; Enter i A dzielą wejście ze skokiem i
  autopilotem strefy — `shares`).

WYBORY I SKUTKI (liczby w `ZONE_CONTACT`):

| Sytuacja | Wybór | Skutek |
|---|---|---|
| banda dopadła Atlasa (albo go goni) | Walcz | bitwa — przejście `intercept` jak dotąd (inicjator: banda) |
| | Zapłać N kr | N = 300 kr × okręty bandy (skład minus straty), w górę do 100 kr (banda 10–19 okrętów: 3000–5700 kr); kredyty gracza − N; banda wraca do kryjówki, nie goni gracza przez 300 s zegara strefy (`fleetBreakOffPlayer(…, 300)`); niedostępne, gdy kredytów mniej niż N |
| | Uciekaj nurtem | paliwo strefy − 10 (także przy nieudanej); szansa = 0,5 + 0,8 · (vA / vB − 1,5), zacisk 10–90%, vA = nurt Atlasa 0,32 ly/s × prędkość strefy przy Atlasie, vB = pościg bandy 0,213 ly/s × prędkość strefy przy bandzie (otwarta przestrzeń: 50%; Atlas w chmurze — mniej, banda w chmurze — więcej); rzut z hasza stanu losowania floty (bez przesuwania strumienia); udana — Atlas w nurcie od bandy, banda wraca do kryjówki z przerwą 60 s; nieudana — bitwa; niedostępne przy paliwie < 10 |
| gracz zagaduje bandę | Atakuj | bitwa (inicjator: gracz) |
| | Odleć | koniec rozmowy |
| konwój kupiecki | Zapytaj o wieści | układ pogranicza poniżej ZESKANOWANY najwyżej 8 ly od konwoju (najbliższy) — poziom eksploracji wyżej; bez niego — banda najwyżej 12 ly od konwoju (miejsce w tej chwili); znacznik na mapie, wpis w dzienniku; ta sama flota pytana w ciągu 120 s — „nic nowego” |
| | Odleć | koniec rozmowy |
| patrol | Zgłoś się | banda najwyżej 15 ly od patrolu (miejsce, kierunek i odległość od Atlasa); bez niej — kryjówka piratów najbliższa patrolowi (odsłonięta co najmniej do GWIAZDA); znacznik, dziennik; powtórka w 120 s — „nic nowego” |
| | Odleć | koniec rozmowy |

Po wyborze bez walki panel pokazuje odpowiedź floty, w wyborach zostaje „Odleć” (Enter, Esc). Znaczniki z rozmów:
najwyżej 6, żyją 600 s zegara strefy (nie w zapisie).

KOLEJKA PRZECHWYCEŃ (`st.encounters`): banda, która dopadła, dostaje rozmowę; kolejne czekają na koniec rozmowy. Okup
albo udana ucieczka — następna banda w kolejce dostaje swoją rozmowę; walka — przejście `intercept`, a reszta kolejki
odpada jawnie po przejściu (gracz poza strefą), jak dotąd.

ZAPIS: rozmowa nie jest stanem zapisu. Położenie w zapisie to `zone` (statek stoi, bo czas stoi). Banda, która dopadła
Atlasa, ma w grze już odskok z przerwą 60 s (`resolveContact` w `sectorFleets.js`) — w migawce flot zapisu jej rekord
dostaje łatkę pościgu (`HUNT`, cel — gracz, bez przerwy w pościgu; `contactSaveFleetPatch`, `buildZoneSave(…,
{ fleetPatch })`; stan gry bez zmian), więc F5 w rozmowie wraca do chwili sprzed kontaktu: banda stoi obok i dopada
gracza od nowa w pierwszym kroku flot. Rozmowa otwarta przez gracza nie zmienia zapisu. Okup i ucieczka zdejmują łatkę.

DETERMINIZM: kwestie z id floty, rzut ucieczki z hasza `f.rng` (bez przesuwania strumienia), informacje bez losowania —
ten sam sektor i te same decyzje gracza dają ten sam wynik. `fleetBreakOffPlayer(state, sector, i, seconds = 60)` —
nowy argument czasu, domyślnie jak dotąd.

DECYZJE SESJI ROBOCZEJ (do potwierdzenia przez grę): okup 300 kr / okręt (nagroda misji 1 to 40 000 kr), spokój po
okupie 300 s, koszt ucieczki 10 paliwa (5 ly przelotu), szansa ucieczki z prędkości (bez wpływu składu bandy), wieści
konwoju — najpierw układ, potem banda; zgłoszenie patrolu — najpierw banda, potem kryjówka; banda, która goni, zagadnięta
przez gracza stawia warunki (bez „Odleć”).
