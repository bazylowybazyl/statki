# Warp „Kilwater Gemini” — notatka do wdrożenia w grze

Stan na 2026-12-08. Notatka jest dla sesji, która wdroży nowy warp do gry. Opisuje demo, decyzje użytkownika, to,
co demo bierze z kodu gry, i miejsca w grze, które trzeba ruszyć. Demo jest niewpięte: żaden plik gry nie był
zmieniany na jego potrzeby.

- Strona: `/dema/warp-kilwater-gemini.html` (Vite gry). Harness: `?test=1` (bez pętli rAF, hak `window.__demo`).
- Pliki dema są w gicie od commita `67fe41f2` (2026-12-07). Zakończenia kilwatera z 2026-12-08 (sekcja 3.6) leżą
  w drzewie roboczym bez commita.
- Wzór wyglądu: prototyp z Gemini `.tmp/warp-gemini/kilwater.html` (poza gitem). Przekład tafli i strug na TSL jest 1:1,
  potem zmieniany według uwag użytkownika (sekcja 2).
- Historia etapów, pomiary i katalogi zrzutów: notatki sesji
  `%APPDATA%/Claude/side-session-notes/local_350f71ca-be65-435a-bb95-06a03e9c25c7/kilwater-gemini-etap1.md`.
  Harnessy i zrzuty: `.tmp/warp-kilwater-gemini/` (poza gitem).

## 1. Co pokazuje demo

Dwie sceny (przyciski „Scena”, wybór zapamiętany w `localStorage` `kilwaterGeminiScena`, harness `?scena=skok|obok`).

**Scena 1 „Skok gracza”.** Atlas (model z Blendera, partia modeli gry) skacze z planety na planetę w prawdziwym
układzie z ziarna świata użytkownika: Ziemia → Mars → Jowisz → Saturn → Ziemia (ziarno 1: Ziemia → Mars 1,07 mln j.,
~10 s; Mars → Jowisz 2,78 mln j., ~20 s, przelot nad Ziemią). Kamera 40° (K — z góry), bez obrotu kadru.
Przebieg skoku:
- ładowanie: 0,8 s, czas ładowania z gry;
- kop: refrakcja zapada się do statku i domyka w chwili kopu, wir iskier w punkcie skoku stoi w 3D;
- lot: klin kilwatera narasta od rufy, strugi;
- wyjście: zwolnienie, wlot, hamowanie z rampy gry;
- przylot: drobiny przylotu jak u NPC, zakończenie kilwatera;
- ślizg.

**Scena 2 „Przyloty i odloty obok”.** Atlas stoi za ringiem Ziemi. Obok przylatują i odlatują jednostki z Blendera:
fregata TN, Bellator, flagowiec, frachtowiec, Reaver, Iron Skull (piraci na czerwono). Pętla daje zdarzenie co 3–4 s,
co czwarte to „Fala 3”. Przyciski:
- „Przylot teraz”, „Odlot teraz”, „Fala 3”;
- „Kilwater: wł./wył.” (wył. = sam wygląd z gry);
- „Flota 60 vs 60”, „Odlot floty”.

Zoom kółkiem do kursora i przeciąganie kadru.

**Ustawienia domyślne** (panel; wybory zapamiętane w `localStorage`, adres — dla harnessu):

| Ustawienie | Domyślnie | Pamięć / adres |
|---|---|---|
| Kilwater — szerokość fali | 0,5 (przyciski: wzór / 0,7 / 0,5 / 0,35) | `kilwaterGeminiSzerokosc`, `?szer=` |
| Narastanie od statku | wł. | `kilwaterGeminiNarastanie`, `?narastanie=0` |
| Kilwater — zakończenie (hamowanie) | **Osiadanie** (Łagodna fala, Fala Gemini) | `kilwaterGeminiKoniec`, `?koniec=` |
| Ładowanie — łącz efekty | 3 · fala dziobowa w miejscu + 4 · korytarz kursu | `kilwaterGeminiLadowanie`, `?ladowanie=0011…` |
| Kop — chwila skoku | refrakcja do wewnątrz wł., pierścień Gemini na zewnątrz wył. | jak wyżej (bity 9–10) |
| Wir odlotu | stojący 3D (płaski — wir gry) | `kilwaterGeminiWir`, `?wir=plaski` |
| Wejście i wyjście z gry (scena 1) | wł. | `?gra=0` |
| Kamera | pochylona 40° (K — z góry) | — |

Użytkownik napisał o efektach ładowania 1 + 2 (wgniecenie, zasysanie): „1 + 2 jest fajne”. Domyślne w kodzie zostały
3 + 4. Zrzuty zakończeń z 2026-12-08 (`kn1`) są zrobione z 1 + 2 + 4 i refrakcją kopu.

## 2. Decyzje użytkownika (z jego słowami)

- **2026-12-04 — nowy warp pod rzut izometryczny.** „Przeszedłem na 3D rzut izometryczny. Potrzebuję nowy efekt
  warp. Myślę, że izometria jest OK i nie trzeba obracać kamery jak obecnie w warp i hipercruise”. Potem: „tamten warp
  (tamte demo) jest nieaktualny i pod rzut 2D, a teraz jest izometria”. To dotyczy:
  - soczewki świata (`worldLens.js`), „Nurtu”, boków kadru W1–W3, `warpSW.js`;
  - obrotu kadru i kamery skoku w rigu;
  - dem `warp-ped`, `warp-webgpu`.

  Te rzeczy nie są wzorem wyglądu, układu ani kodu. Wyjątek: demo z wyboru użytkownika woła części efektów gry z
  `WarpNurt` (sekcja 4).
- **2026-12-04 — wygląd z Gemini, nie z Opusa.** „Żaden Opus mi się nie spodobał. Wszystkie 4 jak dla mnie zawiodły.
  Gemini pod względem grafiki wymiata, ale spartaczył trochę kod”. Kierunek potwierdzony przez użytkownika: demo
  na silniku gry, z prawdziwym Atlasem, planetami i niebem, przylotem i odlotem z kodu gry, a wygląd z prototypu 1:1.
- **2026-12-05 — szerokość i narastanie.** „Fala kilwater ogólnie jest za szeroka — zdecydowanie za szeroka”. „Trzeba
  ją dopracować tak, żeby nie była zero-jedynkowa: teraz masz tak, że nagle pojawia się cały klin”. Zrobione:
  - szerokość 0,5 wzoru;
  - klin rośnie od rufy wstecz, z końcem w ośrodku;
  - fala doganiająca rośnie od wierzchołka.

  Potem: „przylot statku jeszcze robi za szeroką falę”. Zrobione: przy 0,5 fala nie poszerza się, a jej czoło jest
  ścieśnione.
- **2026-12-05 — ładowanie.** „Ogromne kółko — Gemini, nie z gry — zdecydowanie za duże; na razie pomniejsz”.
  Pierścienie ładowania Gemini mają × 0,5. „Dodaj wszystkie 7 propozycji, checkboxy, żebym mógł łączyć efekty” —
  stąd panel „Ładowanie — łącz efekty”.
- **2026-12-05 — świat gry bez manipulacji.** „Powiększanie / pomniejszanie wygląda sztucznie. Nie manipulujmy światem
  gry — niech będą tak, jak są w grze, bez zmian — naturalnie będziemy nad nimi przelatywać, jeśli są po drodze”.
  W demie planety i ringi stoją w prawdziwych miejscach i wielkościach, a lot idzie planem skoku gry.
- **2026-12-06 — kadr.** „Przyloty dzieją się czasem za daleko od statku, nie mogę objąć efektu”. Zrobione: zoom
  i przesuwanie kadru.
- **2026-12-06 — zasysanie i kop.** „1 + 2 jest fajne, ale zasysanie środka zdecydowanie za duże — duże jednostki mają
  zasysanie na cały ekran”, „widoczny kwadrat — jakby ścięte”. O okręgu po naładowaniu: „średnio mi się podoba;
  zamiast okręgu może refrakcja, ale nie na zewnątrz, tylko do wewnątrz”. Zrobione:
  - zasysanie gaśnie do zera przed brzegiem;
  - każdy efekt ma prostokąt rysunku wg swojego zasięgu;
  - kop to pierścień samej refrakcji, który zapada się do statku w ostatnich 0,5 s ładowania.
- **2026-12-06 — drobiny gracza.** „W skoku gracza nie ma wiru iskier i tej końcowej linii na przylocie do miejsca,
  którą mają NPC; nie widzę też wiru na odlocie”. Gracz dostał drobiny tymi samymi recepturami co NPC.
- **2026-12-06 — korytarz i wir.** Trzy uwagi:
  - „Korytarz kursu niech leci do wiru, nie za wir”;
  - o strugach w ładowaniu: „nie chcę tego objętościowego efektu, niech się po prostu pojawia w linii”;
  - „wir jest płaski — przystosowany do kamery gry — postaw go tak, żeby wlatywać w jego środek w 3D”.
- **2026-12-06 — skala.** „LOD i stresstest — co jak przywołamy flotę 60 statków vs 60 statków”. Zrobione: partia
  tafli jednostek, LOD, scenariusz floty (sekcja 6).
- **2026-12-08 — zakończenie.** „Musimy zmienić jeszcze »lecenie« efektu kilwater — jak się skończy efekt, to mocno
  »leci« do przodu. Jest to zbyt agresywne — przebudować to jakoś i można wgrywać do gry”. Zrobione: trzy zakończenia
  (sekcja 3.6), domyślne „Osiadanie”.
- **Zasady oceny** (z uwag 12-05 i 12-06):
  - efekt nie jest zero-jedynkowy;
  - szerokość ocenia się w całym przebiegu, także fal wtórnych;
  - zasięg ocenia się na największej jednostce i wygasza do zera przed brzegiem prostokąta rysunku;
  - zamiast rysowanych okręgów — sama refrakcja;
  - efekt, który ma być widać, nie przypada na błysk.

## 3. Pliki dema i ich role

| Plik | Rola |
|---|---|
| `dema/warp-kilwater-gemini.html` | strona, panel, style |
| `dema/warp-kilwater-gemini/scena.js` | scena (opis poniżej tabeli) |
| `…/gemini.js` | automat faz wzoru Gemini: DRYF, ŁADOWANIE, ZRYW (kop), LOT, HAMOWANIE, WYJŚCIE; fala doganiająca (prędkość, przesunięcie — `overtakeSpeedK`, `overtakeCap`); ładowanie w pętli |
| `…/kilwaterTSL.js` | cały TSL efektu (opis poniżej tabeli) |
| `…/ksztalt.js` | opcje, stałe i czyste funkcje: szerokość, narastanie, lista efektów ładowania (bity), kop (`IMPLOZJA`), wir, zakończenia (`KONCE`, `OSIADANIE`, `LAGODNA`, `settleState`, `gentleFade`), pamięć i adres |
| `…/wejscieGry.js` | `GameWarpLink` — sprzęg z warpem gry (opis poniżej tabeli) |
| `…/przyloty.js` | `UnitTraffic` — scena 2 (opis poniżej tabeli) |
| `…/wir3d.js` | `Vortex3D` — wir odlotu stojący w poprzek kursu: rekordy wiru gry zamienione na lejek ze spiralą, smuga w px z rzutu kamery passa, pula 64, LOD drobin z promienia na ekranie |
| `…/swiat.js` | `RealTravel` — lot przez prawdziwy świat planem skoku gry (`planWarpCruise`, zwolnienia przy ciałach, strefy, rampa wyjścia, skok bez celu) |
| `…/planety.js` | układ z ziarna świata, trasy postojów; dawna krzywa Gemini planet tylko pod `?planety=gemini` (A/B) |

**`scena.js`:**
- Core3D, niebo i planety gry, ringi „Halo”, Atlas przez `ProxyModelFrame`;
- automat, krok `Core3D.addFxStep('kilwater Gemini')`;
- panel, kamera użytkownika;
- harness `window.__demo`.

**`kilwaterTSL.js`** (cały TSL efektu):
- tafla gracza (pełnoekranowa płaszczyzna pod statkiem: wysokość, refrakcja tła, odcień, połysk, piana) i warstwy strug;
- tafla jednostki i jej PARTIA: `createUnitWakeBatch` — jeden rysunek, 14 vec4 na jednostkę w `uniformArray`, 144 sloty, `packUnitSlot`;
- efekty ładowania 1–6, kop (D — pierścień Gemini, D2 — refrakcja do wewnątrz), osiadanie (D3 — podniesienie z samej refrakcji);
- kopia tła pod taflą (`createBgCopyTexture`, `bgCopyNode`).

**`wejscieGry.js`** (`GameWarpLink` — sprzęg z warpem gry):
- `WarpNurt` gry z rekordem skoku jak `window.warp`;
- rampa wyjścia i ślizg z gry, wstrząsy z gry;
- puste kroki starego warpa (sekcja 4);
- drobiny przylotu i odlotu gracza (`_planArrival`, `_arrivalUpdate`, `_arrivalSparks`, wir zbierania);
- wir 3D, większe pule (`BIG_POOLS`).

**`przyloty.js`** (`UnitTraffic` — scena 2):
- rejestr ruchu warpa gry (`createWarpTraffic`: przylot `planArrival` + `attach`, odlot `depart`);
- modele, automat kilwatera jednostki (`_gemini`, `_settle`, `_overtake`), prostokąty rysunku (`_placePlane`);
- partia z LOD i cullingiem (`_commitBatch`);
- flota (`fleet`, `_fleetLayout`, `departAll`), stan dla harnessu (`info`).

### 3.1 Z kodu gry (wołane, nie odwzorowane)

- **Render:**
  - Core3D: passy, post, rozgrzewka, `addFxStep`, `addPassHook`;
  - niebo i planety (`planet3d.assets.js`), ringi (`HaloRingWorld`, `HaloRingGame`, `warpLensAnchorSlot` do miejsca
    obrazu ringu);
  - modele i LOD (`shipModels3DGame.js`: `prepareShipModels3D`, `warmupProxyModels3D`, `setShipGlbLodMode`;
    `ProxyModelFrame`; `shipGlb.js`).
- **Efekty warpa:** `WarpNurt` z `WarpPlayerFx` i wyglądem „jak w Gwiezdnych Wojnach” (`warpSW.js`) — smuga kopu,
  błysk i blask dziobu, smuga przylotu. Do tego `WarpFrame` / `WARP_FRAME_CAPS`, `GlowSprites`, `WarpSparks`,
  receptury drobin `sparkRecipes.js`, `palette.js`.
- **Ruch i plan skoku** (`src/game/warpDrive.js`):
  - `createWarpExitRamp`, `sampleWarpExitRamp`, `WARP_EXIT_MOMENTUM`, `warpExitMomentum`;
  - `createWarpDeparture`, `warpSizeScale`, `sampleWarpRush`, `planWarpCruise` i reszta planu skoku.
- **Rejestr i wstrząsy:** rejestr `createWarpTraffic` (`src/game/warpTraffic.js`); wstrząsy `stepWarpShakes`
  (`warpShakes.js`) i obraz wstrząsu z `cameraRig.js`.
- **Dane:** `driveModes.js`, `shipFlightSpecs.js`, `systemMap.js`, `starSystems.js`, `asteroidTypes.js`, `ringScale.js`,
  ziarno z zapisu gracza (`playerSave.js`), `SimClock`.

### 3.2 Nowe (tylko w demie)

- Tafla kilwatera i strugi (przekład prototypu Gemini) z kształtem: szerokość, narastanie, zakończenia.
- Automat faz Gemini spięty z warpem gry: ładowanie = `warp.chargeTime` gry (0,8 s), kop Gemini = kop gry,
  faza WYJŚCIE = zwolnienie i wlot rampy, HAMOWANIE od `tBrake` rampy.
- Kilwater jednostek: automat na osi przylotu i odlotu z rejestru gry, partia z LOD.
- Efekty ładowania 1–6, kop „refrakcja do wewnątrz”.
- Drobiny gracza (gra rysuje je tylko NPC), wir 3D, scenariusz floty.

### 3.3 Uproszczenia względem gry

- **Statek gracza nie jest encją gry.** Atlas to model z partii gry w pozie z automatu wzoru i lotu przez świat.
  Brakuje:
  - modelu lotu, kadłuba na belkach i HUD-u;
  - mgły wojny, maskowania i zasilania;
  - plazmy silników (MAIN, SIDE, plazma WARP na dyszach);
  - świateł pozycyjnych.
- **Cienie.** Maska cienia słońca jest wyłączona (`Core3D.perfToggles.shadowShafts = false` — smuga cienia obrazu
  planety szła na kadłub). Nie ma długiego cienia okrętu, który rysuje gra.
- **Ślizg.** Ślizg po przylocie jednostki jest uproszczony: z pędem wyjścia gry (`warpExitMomentum`) zwalnia do zera
  wzdłuż kursu, bez modelu lotu NPC. Fregata ślizga się ~18 długości kadłuba (2862 j.), flagowiec ~1. Gracz ślizga
  się jak w grze (`startPlayerWarpSlide`: decel × `slideDecelMul` do prędkości bojowej).
- **Napęd.** Scena 1 leci napędem warp Atlasa z tabeli (`playerHullDrives('atlas').warp` — Mk II). Napęd
  `warp_mk1` (`LINK.drive`) to tylko zapas bez lotu przez świat (`?planety=gemini`).
- **Kamera.**
  - Kadr stały: 96 j. wzoru na szerokość, Atlas ~5% szerokości, czyli ~9% wysokości przy 16:9.
  - Bez kamery skoku gry: oddalenia przy kopie, ujednoliconego zoomu i kadru przylotu K1.
  - Bez obrotu kadru.
  - Tafla i strugi gracza są wokół środka kadru (początku układu wzoru), statek wychyla się `camLagAlong` wzoru.
- **Lista planet.** `window.planets = []`: maska gwiazd tła wokół tarcz nie pokrywała się z tarczą w rzucie ortho.
- **Pule i rejestr** (scena 2): pule `WarpNurt` są większe (`BIG_POOLS`), rejestr ruchu warpa ma 160 (gra: 48).
- **Refrakcja tafli.** Idzie z kopii celu sceny w chwili rysunku: `viewportTexture` do własnej `FramebufferTexture`
  HalfFloat, uzbrojonej hakiem passa `ortho`. Wymaga `Core3D.msaaResolveOnce = false` — rozwiązanie MSAA w każdym
  passie. To nie jest ścieżka gry (sekcja 7.4).
- **Bez workera renderu.** Core3D działa na wątku strony; demo nie ma migawki ani strumienia rozkazów.

### 3.4 Partia i LOD jednostek

- **Partia.** Jeden rysunek na wszystkie tafle jednostek (`Mesh` z `InstancedBufferGeometry`, sloty w
  `uniformArray`); `?partia=0` daje dawne osobne tafle (A/B).
- **LOD** (`przyloty.js`: `UNIT_LOD`) zależy od długości kadłuba w px:
  - tafla poza kadrem — bez instancji;
  - kadłub ≥ 40 px — gradient z trzech próbek tylko tam, gdzie tafla ma treść (wartość + spadek z pochodnych ≥ 0,002),
    reszta prostokąta liczona tanio;
  - kadłub < 40 px — gradient z pochodnych ekranu (jedna próbka);
  - kadłub < 4 px — bez tafli.
- **Dlaczego próg 40 px.** Tani gradient przy kadłubie ~100 px dawał schodki wzdłuż ramion.
- **Harness:** `setLod('auto' | 'full' | 'cheap')`, `stats().lod`.

### 3.5 Kop i ładowanie

- **Kop.** Refrakcja do wewnątrz to osobny kanał wysokości `totalHr`: działa tylko na przesunięcie UV i widoczność,
  odcień i połysk liczą się z kanału tafli. Pierścień ugięcia z promienia 11 j. wzoru zapada się do środka statku
  w ostatnich 0,5 s ładowania i domyka się w chwili kopu, pod błyskiem kopu. Czas względem kopu (`uKickT`, przed kopem
  ujemny) liczy się tak:
  - gracz: czas fazy ładowania − jej długość;
  - jednostka: `t − tDive`.
- **Korytarz kursu** (efekt 4) rośnie od dziobu do środka wiru odlotu (`uVortexS`) i w nim gaśnie.

### 3.6 Zakończenia kilwatera przy hamowaniu (2026-12-08)

Przyciski „Kilwater — zakończenie (hamowanie)”. Działają u gracza i u jednostek, w obu scenach i we flocie.

- **Osiadanie (domyślne).** Nic nie leci do przodu.
  - Klin zostaje w ośrodku: wierzchołek zakotwiczony w świecie w chwili hamowania (`uWakeShift`), statek wysuwa się
    z niego o drogę hamowania i ślizgu.
  - Ramiona lekko się rozluźniają: ścieśnienie smugi 10 → 3, dalej węższe niż klin w locie.
  - Żyłki gasną w 0,7 s (`uWakeDetail`), przed jasnością.
  - Ślad wraca od dalekiego końca do rufy w 1,3 s, jasność trzyma się 1,0 s i schodzi do zera w 0,5 s.
  - Przez kadłub przechodzi jedno podniesienie z SAMEJ refrakcji (`uSettle`) od rufy do 0,6 długości kadłuba przed
    dziobem, w 0,35 s błysku hamowania gry.
  - Stałe: `OSIADANIE` w `ksztalt.js`.
- **Łagodna fala.** Fala doganiająca wzoru:
  - wolniejsza: × 0,3;
  - kończy się najdalej przy przesunięciu 8,3 j. wzoru, czyli czoło ~1,5 długości kadłuba przed dziobem;
  - amplituda i światło maleją z drogą do zera przed tym miejscem (`gentleFade`).
- **Fala Gemini.** Stan sprzed zmiany: fala odrywa się przy hamowaniu i leci ~60 j. wzoru przed dziób (12 długości
  kadłuba).

Zrzuty i GIF-y: `.tmp/warp-kilwater-gemini/kn1/`, `gif/koniec-*.gif`, `gif/koniec-*-arkusz.jpg`.

## 4. Stary warp w demie: co wyłączone, co zostało

`GameWarpLink.init` podmienia kroki `WarpNurt`. W grze te kroki trzeba wyłączyć albo usunąć razem ze starym warpem.

| Krok `WarpNurt` | W demie | Co to jest w grze |
|---|---|---|
| `_commitWorldLens` | pusty | soczewka świata „podniesiony świat” (O1, `worldLens.js`) |
| `_commitStars` | pusty | smugi gwiazd skoku |
| `_commitSky` | pusty | zgięcie tła, soczewka bańki na mgławicy |
| `_commitEdge` | pusty | boki kadru W1–W3 |
| `_commitWaves` | tylko przy `allowWaves()` | fale refrakcji gry: kop w punkcie skoku, mała fala przed dziobem przy hamowaniu |
| `_commitSprites` | błysk kopu gry gracza zdjęty | błysk kopu przy rufie (R · 0,5) |
| `_commitSparks` | dokłada drobiny gracza, wiry zamienia na wir 3D | drobiny NPC |

Uwagi do tabeli:
- `_commitWaves`: w demie fale gry zastępuje tafla (kop, zakończenie). Wracają tylko w scenie 2, gdy kilwater
  jednostek jest wyłączony.
- `_commitSprites`: z dwóch błysków kopu zostaje większy, Gemini (wokół statku). Przy hamowaniu zostaje błysk
  i blask dziobu gry.

Zostaje z gry: smuga kopu i przylotu (`warpSW.js`), błysk i blask dziobu przy hamowaniu, drobiny (`sparkRecipes.js`),
rampa wyjścia, ślizg, wstrząsy. Ośrodek drobin w skoku gracza i tak śpi. Obrotu kadru i kamery skoku z rigu demo nie
woła.

**Kilwater gry w demie jest wyłączony** (od scalenia etapu A, 2026-12-08). `WarpNurt` gry ma własny kilwater skoku
gracza (`WarpNurt.kilwater` — `KilwaterGracza`, sekcja 10). Demo woła `WarpNurt.update` i oryginalne `_commitSprites` /
`_commitSparks`, więc bez wyłączenia w skoku gracza rysowałby się drugi kilwater: druga tafla, drugie strugi, drugi wir
i drobiny gracza po dwakroć, a `WarpPlayerFx` przeszedłby w tryb bez fali i błysku kopu. `GameWarpLink.init` ustawia
`N.kilwater = null` — `WarpPlayerFx` działa wtedy jak przed wdrożeniem (siatki gry zostają w scenie ukryte). Adres
`?graKilwater=1` zostawia kilwater gry (tylko do porównań). Sprawdzone klatkami skoku gracza (1600 × 900): z kilwaterem
gry obraz różni się średnio o 3,5/255, w pierwszej klatce wyjścia o 9,8/255 (31% pikseli > 8/255). Klin jest szerszy
i jaśniejszy, a po zatrzymaniu różnica znika (`.tmp/warp-kilwater-gemini/gif/demo-kilwater-gry-podwojny.jpg`).
Zrzuty dema na kodzie gry z etapem A (gałąź wdrożenia od 21:33, main od 23:04), zrobione przed tą poprawką, mają
więc oba kilwatery naraz. Dotyczy to też strony „demo” w parach `scripts/webgpu/warp-kilwater-gra.mjs`.

## 5. Koszt GPU (5120 × 1440, RTX 5080)

Metoda: pętla rAF, tylko nowe próbki `Core3D.gpuFrameSamples` po 0,8 s ustalenia, mediany. Strażnik:
- gra użytkownika — przebieg się nie zaczyna;
- cudzy harness przed startem — czekanie;
- cudzy harness w trakcie — przebieg od nowa.

Liczby to cała klatka dema: niebo, planety, model, tafle, drobiny.

**Scena 1 (gracz):**

| Chwila | ms |
|---|---|
| dryf | 0,6 |
| lot (etap 1) | 1,8 |
| hamowanie (etap 1) | 2,9 |
| lot przez świat, przelot nad Ziemią | 4,0 (p90 5,3) |
| postój | 1,3 |
| pusty lot | 1,3 |
| ładowanie 3 + 4 | ~1,3 |
| ładowanie, wszystkie efekty | 1,5–2,3 |

**Scena 2 (jednostki), sprzed zakończeń:**
- baza ~1,55 ms, jedna jednostka ~1,7 ms;
- fala 3 w szczycie 2,77 ms (po zwężeniu prostokątów; wcześniej 4,34).

**Flota 60 vs 60, sprzed zakończeń** (zakończenie Gemini; „bez tafli” = tafle wyłączone, sama reszta klatki):

| Chwila | osobne tafle | partia, LOD auto | bez tafli |
|---|---|---|---|
| kadr floty, szczyt (38 kilwaterów) | 2,05 | 1,84 | 1,53 |
| zbliżenie 1,6, szczyt | 1,57 | 1,34 | 0,86 |
| zbliżenie 1,6, przylot dużych (17 klinów w kadrze) | 10,4 (87 kl./s) | 6,4 (136 kl./s) | 1,15 |
| odlot, kopy | 5,12 | 2,80 | 1,15 |
| odlot, późne | 6,17 | 3,78 | 1,18 |

W tej samej ciężkiej chwili (przylot dużych) inne warianty LOD dały:
- partia, pełny gradient — 10,7 ms;
- partia, tani gradient — 4,6 ms, ze schodkami.

**CPU klatki (1080p, 38 kilwaterów):**
- osobne tafle: +0,25 ms;
- partia: ~0;
- krok sceny dla 120 okrętów: 0,09 ms.

Wszędzie 0 pipeline'ów kompilowanych w klatce i 0 błędów.

**Zakończenia (2026-12-08).** Fala 3 i flota z „Osiadaniem”, dla porównania z dawnym zakończeniem Gemini. Skrypt
`koniec-gpu.mjs`: jedna świeża strona na zakończenie, w każdej chwili tafle wł. / wył. naprzemiennie (3 rundy), mediany.
„Bez tafli” = reszta klatki; koszt samych tafli = różnica.

Fala 3 z „Osiadaniem” (Bellator, Reaver, flagowiec TN; hamowania 2,20 / 2,55 / 2,88 s od fali):

| Chwila (s od fali) | kilwaterów | tafle, ms | bez tafli, ms |
|---|---|---|---|
| przylot (1,9) | 2 | 1,67 | 1,66 |
| tuż po ostatnim hamowaniu (3,03) | 3 | 1,71 | 1,67 |
| + 0,6 s (3,48) | 3 | 1,73 | 1,71 |
| + 1,2 s (4,08) | 1 | 1,74 | 1,74 |

Tafle fali kosztują 0–0,05 ms. Dawny szczyt fali z zakończeniem Gemini to 2,77 ms całej klatki (pomiar sprzed zakończeń,
inne chwile). Ten sam skrypt z „Falą Gemini” nie dał wyniku: sześć prób przerwały harnessy innych sesji. Chwila + 2,0 s
(0 kilwaterów) wyszła z szumem innej pracy na karcie (2,43 / 2,87 ms) i jej nie podaję.

Flota 60 vs 60, partia z LOD „auto”, te same chwile:

| Chwila | Osiadanie: kilwaterów / tafle / bez | Gemini: kilwaterów / tafle / bez | Same tafle: Osiadanie / Gemini |
|---|---|---|---|
| szczyt 7,3 s, kadr floty 0,55 | 24 / 2,07 / 1,79 | 38 / 1,86 / 1,55 | + 0,28 / + 0,31 |
| szczyt 7,3 s, zbliżenie 1,6 | 24 / 1,02 / 0,92 | 38 / 1,36 / 0,87 | + 0,10 / + 0,49 |
| przylot dużych 11,6 s, zbliżenie 1,6 | 23 / 3,22 (p90 4,8) / 1,18 | 37 / 6,70 / 1,16 | + 2,04 / + 5,54 |
| po hamowaniu frachtowców 13,0 s, zbliżenie 1,6 | 10 / 2,38 / 1,25 | 24 / szum (8,74 / 11,87) | + 1,13 / — |

- „Osiadanie” gasi ślad w ~1–1,5 s po hamowaniu, więc naraz żyje o 35–60% mniej kilwaterów niż przy fali Gemini.
- Najcięższa chwila (zbliżenie na przylot dużych) spada z 6,7 do 3,2 ms całej klatki. p90 4,8 ms wciąż przekracza
  budżet 240 Hz.
- Wszędzie 0 pipeline'ów kompilowanych w klatce i 0 błędów.

**Obraz „Fali Gemini” po zmianie.** A/B klatek przy 1600 × 900: nowy kod dema wobec kodu z `67fe41f2` (sprzed
zakończeń), na tym samym kodzie gry, z kilwaterem gry wyłączonym w obu:
- gracz (107 klatek: wyjście i 2,4 s po hamowaniu): średnio 0,069/255, 0,07% pikseli > 8/255. Tyle samo różnią się dwa
  przebiegi tego samego kodu dema (przed i po scaleniu etapu A: 0,074/255).
- jednostka (flagowiec, od wlotu do 2,6 s po hamowaniu): 0,03/255, 0,03% pikseli > 8/255.

Zakończenie „Fala Gemini” rysuje się tak jak przed zmianą.

<!-- POMIAR-ZAKONCZEN -->

### Co odchudzić pod 240 Hz

Budżet klatki przy 240 Hz to 4,17 ms na wszystko. Najdroższe miejsca efektu:
1. **Tafla gracza.** To płaszczyzna na cały kadr: na każdy piksel trzy wyliczenia pola wysokości (gradient z różnic)
   i wszystkie efekty ładowania pod uniformami. Lot to 1,8 ms całej klatki dema, hamowanie 2,9 ms. Możliwości:
   - prostokąt wokół klina jak u jednostek;
   - gradient z pochodnych tam, gdzie tafla nie ma treści (jak „auto” jednostek);
   - efekty ładowania za gałęzią z uniformu wyboru zamiast mnożenia przez wagę.
2. **Kopia tła i rozwiązanie MSAA w każdym passie** (`msaaResolveOnce = false`). Ten koszt znika przy refrakcji przez
   warstwę DIST (sekcja 7.4). W demie nie był mierzony osobno.
3. **Wiele dużych klinów w zbliżeniu** (17 dużych okrętów w kadrze: 6,4 ms). Możliwości:
   - górny limit slotów z pełnym gradientem (najbliższe / największe), reszta tanio;
   - niższy próg `UNIT_LOD.full`, o ile schodki nie wrócą;
   - prostokąty dopasowane do fazy: osiadanie nie potrzebuje miejsca przed dziobem.
4. **Wir 3D:** pula 64, LOD drobin z promienia na ekranie. Przy kolumnie wirów floty koszt nie był mierzony osobno.

## 6. Flota 60 vs 60 i pule gry

Scenariusz: Terra Nova z lewej (36 fregat, 16 Bellatorów, 7 frachtowców, flagowiec), piraci z prawej (44 Reavery,
16 Iron Skulli). Szyk liniami od czoła, plan floty gry `planFleetArrival` (zwiastuny razem, wyrzuty od najmniejszego
co 0,18 s). Przyloty rozkładają się na ~11,5 s, kilwaterów naraz jest do ~38.

Pule gry nie starczają:

| Pula | W szczycie | Limit gry |
|---|---|---|
| rekordy drobin | 136 | `WarpFrame` sparks 128 |
| błyski | 123 | 64 |
| rejestr `warpTraffic` | 120 okrętów | `WARP_TRAFFIC_CAP` 48 |

Efekty ponad pulę przepadają bez śladu. Demo podmienia pule sceny 2 (`BIG_POOLS`):
- klatka: 384 drobin, 160 smug, 220 błysków, 64 blasków, 64 fal;
- duszki: 640;
- blok drobin: 384 × 10 vec4.

## 7. Miejsca w grze do zmiany

### 7.1 Skok gracza
- **Automat warpa** zostaje: `index.html`, blok warpa gracza (`engageWarp`, `exitWarp`, `startPlayerWarpSlide`,
  `warp.exitRamp`, `warp.route`). Nowy efekt czyta jego stan. Sprzęg dema (`GameWarpLink.step`, `gemini.js` z
  `G.game`) pokazuje mapowanie:
  - `charging` (z `chargeTime`) → ładowanie;
  - kop → zryw, `active` → lot;
  - rampa (zwolnienie, wlot) → wyjście;
  - `tBrake` rampy → hamowanie;
  - ślizg.
- **Moduł efektu:** nowy moduł w `src/3d/warp/` (tafla, strugi, partia jednostek, wir 3D) jako krok `Core3D.addFxStep`.
  - Zegar: `Core3D.frameNowMs()` dla animacji, czas gry przez przyrost zegara strony (AGENTS.md, „Haki przekrojowe”).
  - Poza statku z `RenderWorld.playerPose` (poza renderu), nie z encji.
  - Tafla trzyma się statku, nie środka kadru: w grze rig przesuwa statek z wyprzedzeniem.
- **`src/3d/warp/warpNurt.js`:**
  - kroki starego warpa (sekcja 4) poza nowym warpem;
  - `_commitWaves` zastępuje tafla;
  - filtr błysku kopu gracza (`_commitSprites`) — wielkość błysku kopu to sprawa otwarta (sekcja 8).
- **`src/3d/warp/player.js` (`WarpPlayerFx`).** Dochodzą drobiny gracza, które demo liczy w `wejscieGry.js`:
  - oś przylotu z rampy wyjścia (`_planArrival`, `rampRemaining`);
  - nić zwiastuna (`LINK.heraldRise` 0,45 s, `heraldGain` 1,4), ślad wlotu, snop hamowania;
  - wir zbierania w punkcie skoku (`createWarpDeparture`, 4,5 L przed środkiem kadłuba).
- **Soczewka świata.** Gdy nowy warp ją zastąpi (użytkownik: „nie manipulujmy światem gry”):
  - `stepPlayerWarpLensPhase`, pola `WARP_LENS_*` migawki, `worldLens.js`;
  - rejestr kotwic `WARP_LENS_ANCHORS` — hak w AGENTS.md („Nowa rzecz świata w 3D → … rejestr kotwic soczewki”)
    i reguły `warp`, `warp-efekty`, `ring-halo` do przepisania razem z nim.

### 7.2 Kamera
- **Bez obrotu kadru w warpie i hipercruisie** — decyzja użytkownika z 2026-12-04. Miejsca:
  - `cameraFrameRoll()` / `updateCameraHyperRoll` (`index.html`, blok kopu warpa);
  - `stepCameraRigRoll` (`src/game/cameraRig.js`);
  - opcja „Kamera w hipercruisie i warpie” (`OPTIONS.cameraHyperRoll`, domyślnie `'up'`), adres `?hcKamera=`.

  Przy obrocie 0 rzuty HUD-u i moduły dają te same liczby co bez obrotu (reguła `core3d`, OBRÓT KADRU).
- **Reszta kamery skoku** (oddalenie × `warpZoomOut`, ujednolicony zoom `warpJumpFrame`, kadr przylotu K1 z podłogą
  zoomu) jest w rigu gry. Demo ma kadr stały, więc kilwater nie był oglądany z tą kamerą.

### 7.3 Jednostki (przyloty i odloty NPC)
- **Automat kilwatera jednostki** (w demie `UnitTraffic._gemini`) to czysty obraz z osi rekordu rejestru i pozy encji:
  - przylot: `tAppear`, `tBrake`, `tStop`, `x / y` — koniec hamowania, `ex / ey` — koniec ślizgu, `slide`, kurs,
    `hullLength / hullWidth`, `pirate`;
  - odlot: `t0`, `tDive`, `tIn`, `tGone`, punkt skoku `cx / cy`.

  Poza encji z `bridgeRenderPose`.
- **Pliki gry:**
  - `src/game/warpTraffic.js` — rejestr, `WARP_TRAFFIC_CAP` 48 (sekcja 6);
  - `src/3d/warp/arrivals.js` — drobiny, błyski, rekordy wiru → `Vortex3D`;
  - `src/3d/warp/warpTrafficCommands.js` — dekoder rekordów WARP strumienia rozkazów.
- **Pule** `WarpFrame` (`WARP_FRAME_CAPS`), `GlowSprites`, `WarpSparks`: większe albo z priorytetem (najbliższe,
  największe).
- **Mgła wojny i maskowanie.** Kilwater jednostki ukrytej mgłą albo maskowaniem gaśnie razem z nią: `SensorSystem.hides`,
  `cloakVisAtWorld` / `entityCloakVisAt`. W demie tego nie ma.

### 7.4 Refrakcja w grze
- Demo kopiuje cel sceny w środku passa świata. Reguła `core3d` mówi: refrakcja przez `Core3D.fxDistortion()` albo
  warstwę DIST (`FX_DISTORT_LAYER`), nie własne cele i passy.
- Droga w grze — rozdzielić taflę na dwie części:
  - przesunięcie UV (gradient wysokości, kop, osiadanie) → siatka na warstwie DIST: przesunięcie w px do
    `Core3D.distortionTarget`, zgłoszenie `Core3D.setDistortLayerActive(true)` z kroku `Core3D.fx`;
  - światło (odcień, połysk, piana, żyłki) → siatka addytywna w passie gry.
- Warunki:
  - przesunięcie nie może ruszać pikseli kadłuba — pass DIST ma głębię sceny, sprawdzić test głębi na modelach;
  - przy pochyleniu przesunięcia DIST są w osiach ekranu × cos (reguła `webgpu-tsl`, „KAMERA POCHYLONA a efekty”, punkt 5).
- Bez kopii tła znika potrzeba `msaaResolveOnce = false`.

### 7.5 Worker renderu
- **Migawka** niesie już warp gracza (`src/render/warpWorldMirror.js`, pola `WARP_*` w `snapshotLayout.js`):
  - stan, ładowanie, czas ładowania, kurs;
  - zegar kopu (`WARP_KICK_SIM`), zegar efektu (`WARP_FX_CLOCK`);
  - rampa wyjścia (wszystkie pola), ślizg.
- **Ruch warpa NPC** idzie rekordami `WARP_BEGIN / ATTACH / END / CLEAR` i lustrem bloku WARP. Sprawdzić, czy lustro
  ma wszystkie pola osi z 7.3 (`slide`, `ex / ey`, punkt skoku odlotu).
- **Ustawienia** efektu (szerokość, zakończenie, efekty ładowania, wir) przez `RenderWorld.options` / `config`,
  nie `localStorage` modułu.
- **Sprawdzenie:** obraz w trybie `off` i `worker` taki sam (`--query renderWorker=1`).

### 7.6 Rozgrzewka
- Rozgrzewają się: tafla gracza, dwie warstwy strug, partia jednostek, siatka wiru 3D. Każde przez
  `Core3D.warmup.add({ name, objects, phase: 'loading' })`; partia jako siatka instancjonowana.
- W demie są wpisy `kilwater Gemini: wir 3D` i `units.warmupMeshes()`. Uniformy zostają przy zerach do końca
  rozgrzewki (pułapka 46).
- Sprawdzenie: `node scripts/webgpu/start-sync-gra.mjs --query renderWorker=1` — 0 pipeline'ów synchronicznych.

## 8. Znane błędy i rzeczy niesprawdzone

**Znane:**
- **Wir 3D przy kursie w bok ekranu.** Widać go z boku jako pionową kreskę. Kolumna 12 wirów w odlocie floty TN
  wygląda jak poszarpana ściana (`.tmp/warp-kilwater-gemini/fg/arkusz-odlot.jpg`).
- **Błysk kopu Gemini u dużych jednostek** zalewa kadr na ~0,3 s.
- **Fregata w osiadaniu.** Ślizga się ~18 długości kadłuba, więc ślad zostaje daleko za nią jako krótka kreska
  (`gif/koniec-fregata.gif`). To skutek pędu wyjścia gry, nie efektu.
- **Pule i rejestr gry** za małe dla floty 120 okrętów (sekcja 6).
- **Ciężkie chwile** (zbliżenie na przylot dużych okrętów) przekraczają budżet 240 Hz.

**Niesprawdzone:**
- tryb workera;
- podzielony ekran, kamery 3D (`View3D`);
- mgła wojny i maskowanie przy kilwaterze;
- pauza;
- HUD gry nad taflą;
- kamera skoku gry (oddalenie, K1);
- hipercruise (osobny efekt, reguła `hipercruise`);
- długie granie w zwykłej przeglądarce;
- koszt GPU sceny 1 z nowymi zakończeniami (mierzona scena 2).

Zakończenia dotyczą tylko hamowania; klin odlotu się nie zmienił.

## 9. Narzędzia dema (`.tmp/warp-kilwater-gemini/`, poza gitem)

Wszystkie skrypty: własny Vite na porcie 5251 (`--strictPort`), Chrome z `--mute-audio`. Przed przeglądarką czekają
na ciszę (`sondaGpuWorkera.mjs`: `gryUzytkownika`, `obceProcesy`) i na plik `PAUZA`. `koniec-gpu.mjs` i
`koniec-proba.mjs` czekają też na wolną pamięć (≥ 10 GB RAM, ≥ 22 GB commit), mają twardy limit przebiegu 12 min
(zamykają Chrome) i przerywają przy cudzym harnessie albo < 3 GB RAM — jeden Chrome z WebGPU naraz na cały komputer.

| Skrypt | Co robi |
|---|---|
| `zrzuty.mjs` | serie i pary zrzutów |
| `koniec-proba.mjs`, `koniec-mala.mjs`, `koniec-gif.py` | klatki, GIF-y i arkusze zakończeń |
| `flota-pomiar2.mjs`, `flota-ciezki.mjs`, `flota-odlot-pomiar.mjs`, `koniec-gpu.mjs` | GPU sceny 2 |
| `gpu-przelot.mjs` | GPU sceny 1 |
| `flota-cpu.mjs` | CPU klatki |
| `flota-sonda.mjs` | liczniki pul |
| `sonda-nic.mjs`, `sonda-wir.mjs` | rekordy drobin i wiru |

Wzór gry do porównań: `gra-zrzuty.mjs`, `gra-npc.mjs`.

## 10. Etap A w grze — skok gracza (2026-12-08)

Wdrożone w gałęzi `claude/warp-kilwater-wdrozenie-3bb29e` (opis zasad: reguły `warp-efekty` i `core3d`).

- Moduł `src/3d/warp/kilwater/` (wzory, stałe i barwy z dema), przełącznik `src/render/warpKilwaterMode.js`
  (domyślnie nowy warp, `?warp=stary` — dawny obraz skoku), pass Core3D `kilwater` (refrakcja przez kopię tła, bez
  `msaaResolveOnce = false`), sterownik w `WarpNurt.update` (fazy z WarpPlayerFx — obraz off ≡ worker z migawki).
- Nastawy gry: szerokość 0,5, narastanie, „Osiadanie”, ładowanie 1 + 2 + 4, kop „refrakcja do wewnątrz”, wir 3D.
- Kamera: bez obrotu kadru w warpie i hipercruisie (opcja „Kamera w hipercruisie i warpie” schowana); reszta kamery skoku
  z rigu bez zmian.
- Różnice wobec dema (świadome): skala wzoru z długości kadłuba gry (sprite Atlasa 1797 j.; demo — model 1698 j.: wzór
  ~6% większy względem modelu), płaszczyzna tafli 4000 j. wzoru (demo 360), gradient tafli „auto” (obraz ten sam tam, gdzie
  tafla ma treść), kadr kamery gry zamiast kadru dema (96 j. wzoru na szerokość): przy 1920 × 1080 w locie statek ~20%
  mniejszy niż w demie, przy 5120 × 1440 ~2,5 × mniejszy (kadr gry z wysokości, demo z szerokości), w kadrze przylotu K1
  kamera odsuwa się do 0,022–0,035 (demo 0,059 / 0,158).
- Pary zrzutów: `.tmp/warp-kilwater-gra/w1080/`, `w5120/` (demo / gra w trybie worker), `off-worker/` (off / worker);
  narzędzie `scripts/webgpu/warp-kilwater-gra.mjs`, arkusze `scripts/webgpu/warp-kilwater-arkusz.py`.

<!-- POMIAR-ETAP-A -->

## 11. Lejek ze śladem — demo etapu 1 (2026-12-14)

Decyzja użytkownika 2026-12-14 („Lejek ze śladem”): kilwater ma być BRYŁĄ — przezroczystym lejkiem refrakcji wokół toru
lotu — a jego ślad ma iść po prawdziwym, wygiętym torze (skok omija kule planet), z końcem zakotwiczonym w ośrodku. Najpierw
demo na silniku nowej gry do oceny użytkownika, potem gra. Wygląd (wzór fal, barwy, siła) jest ustalony — zmienia się tylko
geometria. Gałąź `claude/warp-lejek-285cd5` (worktree `statki/warp-lejek-285cd5`), niescalona.

- **Strona:** `/dema/warp-lejek.html` (Vite gry). Przyciski: obraz „Tafla (dziś)” / „Lejek”; sceny „Skok prosty”, „Skok
  z omijaniem planety”, „Przelot obok planety”; kamera „Zablokowana”, „Od tyłu”, „Z boku”, „Swobodna (Alt)”; „Koniec
  śladu” (jak tafla / w miejscu kopu); pętla, pauza, „Skok od nowa”. Stery: W / S ciąg, A / D obrót (po zatrzymaniu),
  CapsLock / 9 — skok w dziób, kółko — zoom, w swobodnej PPM obrót, ŚPM przesuw. Po wejściu od razu leci scena „Skok
  z omijaniem planety” w pętli, obraz „Lejek”, kamera zablokowana.
- **Świat i kamera nowej gry:** `Core3D.jedenSwiat`, kamera perspektywy `src/gra/kamera.js` (zablokowana / wolna),
  `src/gra/swiat.js` (planety, Słońce, ring „Halo” Ziemi, pas, niebo) z ziarnem startu gry (`ZIARNO_STARTU`); świata nie
  przesuwamy ani nie skalujemy. Obraz skoku: warp „Nurt” gry z kilwaterem etapu A (fazy, ładowanie 1 + 2 + 4, kop
  „refrakcja do wewnątrz”, drobiny, wir 3D, osiadanie). Kadr skoku: oddalenie rigu gry (`stepCameraRigWarp`) jako oko
  wzdłuż osi widoku (jak krok 2).
- **Atlas:** obraz okrętu nowej gry (szkielet z płytami — `src/3d/okretySzkielet/obrazOkretow.js`, szkielet rzadki,
  widoczność belek z workera gry). Bez fizyki workera: lustro `ScenaSzkieletu` w stanie początkowym przesuwane sztywno
  (grupa obrazu: położenie i obrót wokół Z) — środek obrysu w punkcie toru, dziobem wzdłuż kursu (`dema/warp-lejek/okret.js`).
  Powód: skok leci po torze sceny z prędkością do ~400 tys. j/s, a fizyka szkieletu to model lotu bojowego wokół początku;
  prowadzenie jej po torze to teleport ramy co klatkę i dług float32 płyt daleko od początku (krok 2 go dopiero zdejmuje).
  Brak: dysz i iskier w ruchu, drgań kadłuba.
- **Skok po torze** (`dema/warp-lejek/skok.js`, profil prędkości gry `src/game/warpDrive.js`): ładowanie 0,8 s, kop →
  `planWarpCruise` (napęd Atlasa Mk II, `warpTripTuneFor`), wejście smoothstep 0,9 s, gonienie 6/s, zwolnienie przy ciałach
  (`warpFlybyFactor` w miejscu i kursie statku, podłoga 0,15), wyjście, gdy do końca toru zostaje droga rampy, rampa z pędem
  (vEnd = 3 × 507 j/s), ślizg (× 1,5 opóźnienia), hamulec. Omijanie kuli — łamana z planera gry (`planujTrase`,
  `src/okrety-szkielet/naped/trasa.js`, kule `kuleFizyki` — promień omijania max(R + atmosfera, płyta ringu) + 2000 j.,
  punkt objazdu 1,18 × promień), w demie przelatywana JEDNYM skokiem z narożnikiem zaokrąglonym łukiem wpisanym 60 tys. j.
  (`torZTrasy`; łuk nie wchodzi w promień omijania). Automat kroku 2 leci dziś każdy odcinek ≥ 40 tys. j. osobnym skokiem
  (ładowanie, kop, wyjście, ślizg, hamulec, obrót) — wtedy ślad skoku jest prosty, a wygięcie nie powstaje.
  - „Skok prosty”: z miejsca startu gry (zachód od ringu Ziemi) 450 tys. j. na zachód-północny zachód;
  - „Skok z omijaniem planety”: z 90 tys. j. na północny zachód do 90 tys. j. na południowy wschód od Ziemi (kąty gry
    230° / 60°) — planer objeżdża Ziemię od strony kamery (punkt objazdu 54 tys. j. od środka), tor 197 tys. j., zakręt
    54°, cały w pasie zwolnienia przy Ziemi (prędkość na łuku ~33 tys. j/s). Luna stoi na stałym węźle mapy (96 tys. j.,
    kąt 0,42 rad), a planer gry księżyców nie omija — pierwsza wersja sceny kończyła się przy jej kuli; tor jest dobrany
    tak, by mijał ją o ≥ 45 tys. j.;
  - „Przelot obok planety”: 640 tys. j. na wschód, 48 tys. j. na południe od środka Marsa.
- **Moduł lejka** (`src/3d/warp/kilwater/`): `lejekSlad.js` (historia toru w Float64Array, próbkowanie po długości łuku,
  promień przekroju), `lejekTSL.js` (rura ze 128 pierścieni × 48 odcinków liczona w wierzchołkach z bufora śladu, materiał),
  `lejek.js` (sterownik — krok Core3D.fx po kroku tafli). Opis zasad: reguła `warp-efekty`, „Lejek ze śladem”.
  - Pole wzoru na ściance = `evaluateSpaceSurface` tafli w (s wzdłuż toru, u w poprzek widoku); kolor i refrakcja — kopia
    1:1 fragmentu tafli, kierunek przesunięcia w osiach ekranu.
  - Przekrój = obrys klina z góry: ramię klina + 2,2 σ zboczy, a przy kadłubie łuk dziobowy wzoru (bez niego czubek lejka
    był szpilką zamiast zaokrąglenia tafli wokół dziobu).
  - Tryb „Lejek”: klin lotu i hamowania rysuje lejek, tafla zostaje dla ładowania, kopu, błysku i podniesienia osiadania.
  - Test głębi bez zapisu (wspólna głębia jednego świata), kadłub rysowany po lejku (nie jest łamany).
- **Zmiany we wspólnych plikach:** tylko zmiany kroku 2 przeniesione linia w linię (`git diff main...claude/nowa-gra-krok2-9886d9`
  dla `src/3d/core3d.js` — `LAYERS_ALL_ACTIVE_JEDEN_SWIAT`, `_renderFxDistortion(off, layerOff)`; `kilwaterTSL.js` —
  `U.uOsEkranu`; `kilwaterGracza.js` — ustawienie `uOsEkranu`; `tests/fxCore3D.test.mjs`), osobny commit. Poza tym
  wspólne pliki bez zmian.
- **Narzędzie:** `node scripts/webgpu/warp-lejek-demo.mjs [--tryby …] [--rozm 5120x1440]` → `.tmp/warp-lejek/`, arkusze
  `python scripts/webgpu/warp-lejek-arkusz.py <katalog>`; test `tests/warpLejek.test.mjs`.

### 11.1 Wynik etapu 1 (zrzuty 1600 × 900, `.tmp/warp-lejek/k1/`–`k3/`; wcześniejszy przebieg — `d1/`)

- **Poza zablokowana:** lejek ≈ tafla (pary tafla / lejek w tej samej klatce — `pary.jpg`): ten sam klin, żyłki, barwy
  i refrakcja; różnice — klin lejka przy kursie wschód–zachód nieco szerszy na ekranie (bryła okrągła w przekroju, tafla
  skrócona pochyleniem 40° × cos), daleki ogon lejka ma więcej „grubości” (ściana przy sylwetce). Czubek: łuk dziobowy
  wzoru obejmuje kadłub jak w tafli (bez tego przekroju czubek był szpilką).
- **Od tyłu:** tafla to płaska jasna „droga” do horyzontu; lejek — tunel z wzorem na ściankach, w zakręcie wygięty po
  torze. **Z boku:** tafla — kreska (kartka), lejek — klin z grubością.
- **Ślad po torze:** w szerokim kadrze (`szeroko-*.png`) tafla zostaje prostym klinem obróconym za kursem (ogon przecina
  przestrzeń, w której statku nie było), lejek idzie po łuku wokół Ziemi. Przy kadrze gry (~16 tys. j. w skoku) promień
  zakrętu (≥ 50 tys. j.) jest 3× większy od kadru — wygięcie widać w pozie od tyłu i w szerokim kadrze, w pozie
  zablokowanej jest łagodne.
- **Narastanie i koniec:** domyślnie jak tafla (koniec przyklejony do żyłek — klin rośnie ~76 j. wzoru/s); wariant
  „w miejscu kopu” rośnie z drogą statku (w locie przy Ziemi ~10 % dłuższy, w pełnej prędkości kilkukrotnie szybciej).
  Hamowanie i osiadanie jak tafla (smuga × 10, rozluźnienie, gaśnięcie od końca).
- **Głębia:** kamera po drugiej stronie Ziemi — lejek wychodzi zza brzegu kuli, część za planetą zasłonięta; tafla w tym
  ujęciu kładzie się kreską na tarczy (bez głębi). Kadłub rysuje pass gry po lejku — nie jest łamany.
- **Obrót kamery między pozami** (seria `obrot-*.png`, przejście 1,2 s): ciągły, bez przeskoku wzoru — kierunek „w poprzek
  widoku” zmienia się płynnie z kamerą.
- **Ładowanie i kop (bez zmian, na tafli)** z boku i od tyłu: ładowanie (wgniecenie, zasysanie, korytarz) leży na płaskiej
  tafli — z boku kreska, od tyłu mała plama pod statkiem; błysk kopu Gemini na tafli w perspektywie robi jasną „podłogę”
  do horyzontu (tafla świeci na całej płaszczyźnie — `ladowanie-kop-*.png`).
- **Prędkość przy nieruchomym niebie** (decyzja użytkownika 2026-12-14 — niebo zależy tylko od obrotu kamery; plików nieba
  lejek nie rusza): prędkość czyta się z (1) żyłek wzoru płynących po ściankach ku tyłowi (tempo z automatu — prędkość
  znormalizowana, jak w tafli), (2) strug kilwatera — linii bliskiego ośrodka wzdłuż kursu, (3) mijanych ciał w prawdziwych
  miejscach (ring i doki przy Ziemi, Mars, Luna przesuwają się z prawdziwą prędkością). W pustej przestrzeni zostają tylko
  (1) i (2). Kształt lejka (wygięcie, długość) pokazuje prawdziwy tor, nie prędkość.
- **Skala układu** (podgląd orbit × n): jeden mnożnik `LejekKilwatera.ustawSkaleUkladu(n)` — koniec „w miejscu kopu”
  i próg teleportu historii; reszta w jednostkach wzoru (skala kadłuba) — przy × 10 obraz przy statku ten sam (test).
- **Gałęzie „Nurtu” z góry:** demo daje „Nurtowi” flagę `tylkoKilwater` jak gra (krok 2, `obrazSkoku.js`) — bez smug
  „jak w Gwiezdnych Wojnach”, soczewki świata, smug gwiazd i boków kadru (zrzuty `k1`–`k3` są sprzed scalenia, z samymi
  smugami SW wyłączonymi `setWarpSW(false)` — reszta i tak odpadała przy kilwaterze; przebieg kontrolny `k4` — na fladze).
- **Wielkości nieskalowane kroku 2** (tempo strug z prędkości skoku, `CAMERA_JUMP` „Nurtu” 60 tys. j. na klatkę,
  `WARP_CUT_SPEED` pasa): lejek żadnej nie czyta; demo dziedziczy je przez „Nurt” w skali × 1 (skok ≤ ~400 tys. j/s —
  ≤ ~7 tys. j. na klatkę przy 60 kl/s).
- **Koszt tylnych ścian:** pierwsza wersja (jedna siatka DoubleSide) liczyła pole wzoru także na niewidocznych z zewnątrz
  tylnych ścianach (`Discard` w WGSL nie kończy pracy fragmentu) — rozkład przy 5120 × 1440: lejek z samymi przednimi
  ścianami ~+0,1 ms, z tylnymi ~+0,6 ms (próbki z szumem ±0,3 ms). Teraz tylne ściany to osobna siatka, włączana tylko
  z kamerą w lejku albo przy nim.
- **Uwaga spoza warpa:** przy Marsie (start sceny przelotu, kamera 40°) pas asteroid rysuje czarne proste linie w kształcie
  „L” — warstwa `AsteroidBelt:volumeFloor` w kamerze perspektywy (sprawdzone ukrywaniem siatek po kolei).

- **Przebieg kontrolny po scaleniu main** (`k4/`, flaga `tylkoKilwater`): start bez błędów konsoli, 0 pipeline'ów
  synchronicznych, pary tafla / lejek jak w `k1` (`k4/pary.jpg`).
- **Koszt GPU (5120 × 1440, zamrożona klatka lotu, 5 rund naprzemiennie bez / tafla / lejek, mediany i rozrzut; pomiar
  końcowy 2026-12-14 13:10 w ciszy — `.tmp/warp-lejek/gpu-koniec/raport.json`, `--tryby gpu`):**
  - **Z zewnątrz** (poza zablokowana, łuk w locie, same ściany przednie): bez 0,739 ms (0,714–0,754), tafla 1,222 ms
    (1,026–1,273) → **+0,48 ms**, lejek 0,852 ms (0,837–1,057) → **+0,11 ms** (~¼ tafli; próg ≤ 1,5 × tafla spełniony).
  - **Kamera w lejku** (wolna kamera 9 tys. j. za statkiem, prawie poziomo — kamera w lejku 1, ściany tylne 1): bez
    2,288 ms (2,037–2,415), tafla 1,065 ms (0,992–1,376), lejek 2,020 ms (1,636–2,163). „Bez” wyszło DROŻSZE niż tafla —
    w tej pozie nie jest dobrą bazą (przyczyny nie znalazłem: tryb „bez” chowa tylko siatki tafli i lejka; do osobnej
    diagnozy w ciszy), więc kosztu lejka nie czytam jako różnicy do „bez”. Porównanie w tej samej klatce: lejek z kamerą
    w środku = tafla **+0,95 ms**; razem z kosztem samej tafli (z zewnątrz ~0,5 ms) to ~1,2–1,5 ms — okolice progu
    1,5 × tafla etapu A (~1,1 ms → ~1,65 ms), nie rozstrzygnięte.
  - Wcześniejsze przebiegi (z szumem): jedna siatka DoubleSide ~+1,0 ms z zewnątrz (`gpu5120/`); rozkład 3 prób
    (`gpu-rozklad/`) — tafla +0,51, lejek z samymi przednimi ścianami +0,13, z tylnymi +0,59 ms.

<!-- LEJEK-WYNIKI -->

## 12. Bryła kilwatera — prototyp Gemini 3D w demie i w grze (2026-12-14)

- **Ocena lejka etapu 1** (użytkownik na żywo, wolna kamera z przodu, od tyłu i z boku): „nie podobają mi się te puste
  przestrzenie i widoczne ścięcia. Może »prawdziwy« efekt 3D? Skoro Gemini to robił, może zlecić Gemini przejście na 3D?”
  Przyczyna: wzór tafli to płaski klin namalowany na cienkiej powłoce — gdzie klin nie ma żyłek, ściana jest przezroczysta,
  a powłoka kończy się twardo (koniec rury, pierścień przy dziobie).
- **Prototyp Gemini** (prompt: `.tmp/warp-lejek/gemini-lejek-3d.txt` + jego dawne demo kilwatera jako wzór stylu; plik
  `nap_d_alcubierre_a_3d_wolumetryczny_kilwater_przestrzeni.html`, kopia z poprawką `.tmp/warp-lejek/gemini3d/kilwater-3d.html`
  w worktree lejka): pełnoekranowy marsz promienia (68 kroków w sferze ograniczającej) przez objętość w układzie (s, u, v)
  wzdłuż łuku orbity — czapa spiętrzenia (paraboloida), eliptyczny stożek Kelvina (z góry klin V), fale Kelvina, warkocz za
  dyszami, żyłki z szumu 3D (ridged), Beer-Lambert, refrakcja z gradientu potencjału poprzecznie do kamery. Błąd Gemini:
  `ShaderPass` podstawiał pod `tDiffuse` pusty bufor kompozytora, a klon uniformów gubił tekstury celu — tło czarne i bez
  głębi; poprawka — wejście passa pod inną nazwą, tekstury celu wpięte po utworzeniu. Z góry i z boku bez dziur i ucięć,
  zza rufy kadr zalany bielą.
- **Decyzja:** „dawaj do gry, pamiętaj że masz do przerobienia wejście i wyjście — linia jest płaska 2D w grze obecnie.
  Wejście: wir jest w miarę, ale linia płaska. Czy każemy innemu Gemini chat zaprojektować wejścia / wyjścia?” — tak:
  prompt na wejście i wyjście 3D (`.tmp/warp-lejek/gemini3d/gemini-wejscie-wyjscie.txt`, z plikiem lotu jako wzorem) jest
  u użytkownika; lot przeniesiony 1:1.
- **Przekład** (reguła `warp-efekty`, „Bryła kilwatera”): `brylaTSL.js` + sterownik `lejek.js` w trybie 'bryla'. Oś =
  historia toru (jak lejek), marsz tylko w obrysie (rura ścian tylnych z denkiem, wejście z pola odległości obrysu — 10
  kroków szukania, 48 kroków marszu), jednostki prototypu = świat / kP. Koniec śladu rośnie jak tafla (prototyp rósł
  z prędkością swojego okrętu — 21 j./s, w grze okręt jest o rzędy szybszy, więc jego tempo dawało przez większość skoku
  kikut; przycisk dema „w miejscu kopu” — droga od kopu), długość do 115° łuku prototypu (~22 długości kadłuba). Wyjście —
  dynamika prototypu (ślad odrywa się od rufy i gaśnie ≤ 4,2 s). Ładowanie i kop — tafla (płaskie, do przeprojektowania).
- **Gra:** `obrazSkoku.js` (krok 2) dokłada sterownik i co klatkę podaje środek kadłuba w scenie (`fizykaNaScene`) — pierwsza
  wersja podawała pozycję fizyki i bryła rysowała się miliony jednostek od statku (statystyka „widoczna”, obrazu brak).
  `KADR_SKOKU.obraz` 'bryla' (domyślnie) | 'tafla'.
- **Wynik (zrzuty):** demo — `.tmp/warp-lejek/b2/` (`arkusz-bryla.jpg`: 3 sceny × 3 pozy, `pary.jpg`, `wnetrze.jpg`): z pozy
  zablokowanej klin wypełniony żyłkami z czapą przed dziobem (z góry kształt jak tafla, ale bryła), z boku klin z grubością,
  od tyłu jasna objętość pod kamerą, zza końca śladu koncentryczne fale Kelvina, z wnętrza tunel z żyłkami i falami; planeta
  i dok ringu zasłaniają bryłę (wspólna głębia). Gra — `.tmp/warp-lejek/bryla/gra-sonda.jpg` (skok Ziemia → Mars: zablokowana,
  z boku, od tyłu, po wyjściu): 0 błędów, 0 pipeline'ów synchronicznych.
- **Przełącznik w grze** (po scaleniu `main` z rejestrem przełączników, zasada użytkownika 2026-12-14 — „przełącznik w grze,
  nie flaga”): „Obraz skoku (warp)” w panelu F2 — bryła 3D (domyślnie) / tafla / lejek, na żywo.
- **Skok ku Słońcu** (`.tmp/warp-lejek/bryla/slonce.jpg`: gracz 1 mln j. na południe od Słońca, skok w dziób, pauza, pary
  w tej samej klatce): kamera za statkiem patrzy w Słońce przez bryłę — kadr zalany mleczną bielą (kamera w objętości),
  tarcza i blask za nią; sonda blasku: widoczność 0,98 z bryłą, 0,93 z taflą (jasna objętość przed tarczą liczy się jak
  tarcza — dług sondy z reguły `planety`), siła blasku 2,2 w obu. Kamera zablokowana (Słońce poza kadrem) — blask 0 w obu;
  bryła wokół statku z czapą, tafla — klin.
- **Sprawdzenie przed scaleniem** (gałąź po `git merge main` z 2026-12-14, `ce121d06` + przełącznik): `gra-zrzuty.mjs
  --sceny start,lot,kokpitNaped,pyl,slonce,przelaczniki` — kod 0, 0 błędów konsoli, 0 pipeline'ów synchronicznych (start
  i podróż), pył gaśnie w skoku, przełączniki ×5 / ×1 jak w `main` (`.tmp/warp-lejek/gra2/`); `node scripts/pelne-testy.mjs`
  — 5709 / 12 / 1 todo: niezdane to znane czerwone `main` (`budynkiMiasta*` ×3, `demaIndex`, `hullCutPush`,
  `hullDamageMap`, `portBuildingSkinBake` ×2, `warpBezSkal` — gaz przestrzeni, `weaponFeelParity`) i dwa środowiskowe
  worktree (końce linii: hala K-7, `shadowShaftsQuality`).
- **Wejście i wyjście w 3D** (user po bryle: „jest git — popraw wyjście z warp (żeby nie było płaskiej linii 2D, tylko 3D od
  środka statku, i wir też 3D poziomy) i merguj z main”): płaskie w grze były zasysanie i korytarz kursu na tafli oraz
  drobiny gracza na płaszczyźnie (wir zbierania, nić zwiastuna, ślad wlotu, snop). Zastąpione w objętości bryły: wir
  ładowania z osią wzdłuż kursu (lejek wokół kadłuba, pięć spiralnych ramion, zacisk z napięciem ładowania) i wiązka od
  środka kadłuba (do punktu skoku w ładowaniu, do miejsca zatrzymania przy wyjściu). Zrzuty: demo `.tmp/warp-lejek/w1/
  wejscie-bryla.jpg` (ładowanie, kop, wyjście, hamowanie × trzy pozy; narzędzie `--tryby wejscie`), gra `.tmp/warp-lejek/
  bryla/gra-wejscie2.jpg` (ładowanie ~60% i wyjście ze zwiastunem × zablokowana / z boku / od tyłu). Od tyłu wir to
  spirala, z boku i z góry lejek wokół kadłuba z wiązką do przodu.
- **Ucięcie przy Ziemi** (pierwsza wersja wiru): ściany tylne obrysu chowały się za brzegiem bliskiej Ziemi przy starcie
  — bryła urywała się prosto wzdłuż limbu. Rozwiązanie z tego dnia: z zewnątrz ściany przednie (marsz do wyjścia po polu
  odległości), tylne tylko z kamerą w obrysie. Ucinało efekt na wolnej kamerze — zastąpione 2026-12-22 (§ 13).
- **Koszt GPU** (2026-12-14 wieczór, po scaleniu do `main` — `5ee17ff2`; 5120 × 1440, demo, zamrożona klatka lotu, 5 rund
  naprzemiennie, mediana [rozrzut], cisza: 15 GB wolnej pamięci, 37 GB commitu; `node scripts/webgpu/warp-lejek-demo.mjs
  --obraz bryla --warianty brak,tafla,lejek,bryla --tryby gpu --rozm 5120x1440`, raport `.tmp/warp-lejek/gpu-bryla/`):
  - kamera zablokowana (łuk w locie, z zewnątrz): tafla 1,117 ms [1,023–1,316], lejek 1,136 [1,038–1,266], bryła 1,374
    [1,292–1,786] → bryła = tafla + 0,26 ms (klatka × 1,23);
  - kamera 9 tys. j. za statkiem, prawie poziomo (w obrysie bryły i w lejku — ściany tylne): tafla 1,506 [1,359–1,748],
    lejek 2,046 [2,012–2,457], bryła 2,932 [2,930–8,892] → bryła = tafla + 1,43 ms (klatka × 1,95; jedna próba 8,9 ms).
  - Baza „bez obrazu” (tryb narzędzia `brak`: tafla, lejek i bryła ukryte) wyszła DROŻSZA od każdego obrazu: 1,757 ms
    [1,117–2,147] z zewnątrz i 32,6 ms [8,9–32,7] z kamerą za statkiem — ten sam objaw co w § 11.1 (tam 2,29 wobec tafli
    1,07), przyczyna nieznana (pass `kilwater` bez niczego na warstwie tafli?); kosztu nie liczę od niej. Z tafli etapu A
    (~0,5 ms z zewnątrz, § 11.1) bryła z zewnątrz ≈ 0,75 ms — około 1,5 × tafla (próg zlecenia), z kamerą w bryle ≈ 1,9 ms.
- **Węższy ogon** (user 2026-12-14 po bryle w grze: „węższy tył — wali za szeroko”): stożek prototypu rozchylał się liniowo
  (0,212 j. szerokości na 1 j. drogi za rufą), więc przy ogonie 115° łuku (~169 j. prot., ~22 długości kadłuba) wachlarz
  miał ~9 długości kadłuba szerokości — w kadrze gry zalewał pół ekranu. Teraz szerokość stożka, rdzeń poślizgu i
  rozchylenie żyłek liczą się z g(sB) = sB / (1 + k · sB): przy rufie jak prototyp, dalej szerokość dąży do granicy.
  Przełącznik w grze „Ogon bryły skoku” (F2): wąski k = 1/10 (pół szerokości płaszcza ≤ ~2,7 j. prot. — prototyp przy ogonie ~36; równa struga), średni
  k = 1/24 (domyślny — ≤ ~5,7 j., lekko się rozszerza), szeroki = prototyp (k = 0). Zrzuty trzech wariantów w tej samej
  klatce (scena prosta i łuk × zablokowana / od tyłu / z boku): `.tmp/warp-lejek/ogon1/ogon-prosty.jpg`, `ogon-luk.jpg`;
  gra (`gra-zrzuty.mjs --sceny start,lot,przelaczniki`, średni): `.tmp/warp-lejek/gra5/gra5.jpg` — kod 0, 0 pipeline'ów
  synchronicznych (zmiana to uniform — bez nowego pipeline'u).
- **Do zrobienia:** jasność zza rufy (wygląd prototypu — bez zmian bez słowa użytkownika); anomalia bazy „bez obrazu”
  (do diagnozy na słowo użytkownika).

<!-- BRYLA-WYNIKI -->

## 13. Wolna kamera i nowe ładowanie (2026-12-22)

Zgłoszenie użytkownika: „na wolnej kamerze buguje sie widocznosc efektu warp - jest albo scieta, albo ucieta, czasami wgl
niewidoczna. buguje sie tez ladowanie warp - potrafi pokazywac w inna strone niz dzioub statku i jest slabym efektem - cos
sie rkeci bez sensu do przodu wydluza. napraw bledy i ośwież efekt”.

### 13.1 Przyczyny

- ŚCIĘTY / NIEWIDOCZNY: bryłę rysowały ściany przednie obrysu, a bliska płaszczyzna kamery gry (10% odległości od okrętu,
  936 j. przy domyślnym zoomie) leżała wewnątrz obrysu i obcinała je. Zza rufy pod ~78° od pionu ginęły wszystkie — efekt
  znikał z kadru. Do tego szukanie wyjścia z obrysu miało za mało kroków (spirala ładowania urwana), a rzecz za bryłą
  potrafiła ją uciąć testem głębi.
- ZŁY KIERUNEK: oś ładowania brała `warp.dir`, który do kopu trzyma kierunek poprzedniego skoku. Zmierzone odchylenia od
  dziobu: 105,9°, 137,5° i 72,8°.
- SŁABY EFEKT: wir kręcił się wokół osi, a wiązka wydłużała się przed okręt.

### 13.2 Zmiany

- Jedna siatka ścian tylnych wypukłego obrysu z własną bliską płaszczyzną, promień od oka, głębia fragmentu z shadera, kule
  ciał kończą marsz. Krok marszu z treści, skok przez pustkę dokładnie na brzeg treści.
- Oś ładowania = dziób rysowanego kadłuba w 3D, historia toru zaczyna się w miejscu kopu.
- Ładowanie „naciąg”: komety na wstęgach, wgniecenie tła, światło na burtach, czapa i początek śladu w stanie kopu.
- Szum żyłek z tekstury 3D 64³ (wartości losowe w węzłach) zamiast ośmiu haszy na oktawę — ten sam wzór, średnia i kontrast.

### 13.3 Koszt GPU bryły (ms, 1280 × 720, zamrożona klatka, z efektem − bez)

| Ujęcie (azymut od rufy, kąt od pionu, zoom) | lot 1,5 s: przed | lot 1,5 s: po | ładowanie 50%: po | ładowanie 95%: po |
|---|---|---|---|---|
| zablokowana kamera | 1,46 | 0,47 | 0,26 | 0,37 |
| 20°, 75°, × 3 (z bliska za rufą) | 3,5 | 2,6 | 1,67 | 2,75 |
| 0°, 78°, × 1 | 0,15 (efektu nie było widać) | 0,96 | 0,27 | 0,36 |
| 0°, 84°, × 1 | 1,99 | 1,72 | — | — |
| 90°, 80°, × 1 (z boku) | 1,75 | 0,57 | — | — |

Z samymi haszami ten sam gęstszy marsz kosztował w locie 1,73 / 5,99 / — / 4,2 / 2,07 ms. Komety liczone marszem zamiast
wstęg: 1,24 ms z kamery zablokowanej i 6,48 ms z bliska, wstęgi z obłokiem 0,32 i 1,83 ms (jeszcze z szumem z haszy).

Ten sam kod przy 5120 × 1440, lot 1,5 s (`warp-kamera-gra.mjs --rozm 5120x1440 --koszt 1`; kartę dzielił cudzy przebieg,
więc liczby są zawyżone): zablokowana 1,6 ms, zza rufy nisko 1,4, z boku 3,4, z boku z bliska 7,6, z przodu 0,8, z bliska za
rufą 13,5 (z pomiaru 1280 × 720 wychodzi ok. 10). Z bliska za rufą efekt jest dalej najdroższy, bo wypełnia ⅔ kadru.

Ziarno: różnica wobec marszu z krokiem 6–8 razy krótszym (średniokwadratowa, 0–255) spadła z 13,8 do 5,9; reszta to
subpikselowe przesunięcia cienkich smug tła za czapą, wnętrze śladu jest gładkie.

### 13.4 Sprawdzenie

`node scripts/webgpu/warp-kamera-gra.mjs` (oś ładowania wobec dziobu, dziewięć ujęć w ośmiu chwilach skoku, udział kadru
zajęty przez efekt), to samo przy 5120 × 1440 (sześć ujęć lotu, ślad bez ucięć do brzegów kadru), `node --test tests/warpLadowanie.test.mjs tests/warpLejek.test.mjs`.
