---
paths:
  - "src/3d/planetGen/**"
  - "dema/generator-planet.html"
  - "dema/generator-planet.js"
  - "scripts/webgpu/generator-planet-*.mjs"
  - "scripts/webgpu/planeta-wypal.mjs"
  - "tests/planetGen.test.mjs"
  - "tests/planetGenDrainage.test.mjs"
  - "tests/planetGenFiles.test.mjs"
---

# Generator planet z ziarna (wypiek map na GPU)

> Reguła obszaru. Claude Code wczytuje ją sam, gdy czytasz albo edytujesz plik pasujący do `paths`. Zasady przekrojowe
> i indeks reguł: `AGENTS.md`. Opis, decyzje, czasy i pamięć: `docs/OPIS-generator-planet.md`. Planety Układu
> Słonecznego (mapy ze skryptów Pythona) — reguła `planety`. Planeta Z BLISKA (okna mapy pod kamerą, widok orbitalny,
> pogoda, burze, mapa terenu) — reguła `planeta-z-bliska`; tu: generator, przepisy rodzajów i zasady wspólne.

## Stan

- Generator NIE jest wpięty w grę (2026-11-08, runda 2 grafiki tego dnia): demo `dema/generator-planet.html`, wpięcie robi orkiestrator po ocenie
  użytkownika (kroki: `docs/OPIS-generator-planet.md` § „Wpięcie w grę”). Rodzaje (`planetGenTypes.js`): `terran`,
  `ocean`, `desert`, `rocky`, `ice`, `volcanic`, `barren`, `toxic`, `gas`, `ice_giant` — identyfikatory WSPÓLNE z mapą
  gwiezdną (`src/game/sector/`) i tabelą układów (`src/data/starSystems.js`); zmiana id = zmiana we wszystkich.
- Przebieg: `describePlanet({ type, seed, r?, ruins? })` (`planetGenSpec.js`, czysty JS, losowanie `planetGenRng.js` —
  strumienie per cel z ziarna, nie `Math.random` ani `fxRandom`) → `PlanetGenBaker.bakeSystem(opisy, { size })`
  (`planetGenBaker.js`) → tekstury (dzień sRGB — pod morzem barwa gruntu, alfa = lód morski; RZEŹBA RGBA16F: wysokość
  [km], nachylenie wschód / północ [km/km], szorstkość; połysk R8 bez morza; noc sRGB; chmury sRGB) → materiały
  GENERATORA nad grafami gry (`planetGenBody.js`: `planetSurfaceUniforms` = kształt `DirectPlanet.uniforms` + klucze
  generatora): `'genSolid'` (`planetGenSurface.tsl.js`), `'genClouds'` (`planetGenClouds.tsl.js`), `'genGas'`.
- MATERIAŁY GENERATORA = grafy gry z HAKAMI (`registerPlanetFlowKind(…, { surface })`, `registerPlanetCloudKind`,
  `planet3d.assets.tsl.js`): to samo światło, terminator, pas zachodu, mgiełka, cień ringu, noc, bloom co Ziemia; hak
  dokłada rzeźbę z cieniem terenu (promień po mipmapach mapy rzeźby + horyzont z wysokości), detal ponad rozdzielczość
  mapy (oktawy szumu z pochodnymi, gasną poniżej ~3 px), morze w shaderze (brzeg z progu wysokości z szerokością
  z pochodnej ekranu), ruiny; chmury — erozję brzegów. Decyzja i koszt klatki: `docs/OPIS-generator-planet.md` § 1a.
- RUINY (decyzja użytkownika 2026-11-08, wszystkie planety): `spec.ruins` (z ziarna albo z danych gry), obraz w shaderze
  (`planetGenRuins.tsl.js`, rekordy `uRuin0…15` per obiekt), świecą w dzień i w nocy, jasność = wartość
  (`setRuinValue` — przeszukane gasną). Rozgrywka eksploracji — w grze, nie tu.
- WYPIEK, nie szum w shaderze klatki (decyzja i liczby — opis): grafy wypieku RAZ na rodzaj × przejście (`graph(klucz)`:
  `field:<rodzaj>`, `day:<rodzaj>`, wspólne `normal`, `spec`, `night`, `clouds`, `gas`), wartości planety w uniformach.
  Przejścia quada do celów renderu (`QuadMesh`), piksel celu (y od góry) ↔ uv = ((x + ½) / W, (y + ½) / H) — WGSL czyta
  v = 0 z górnego wiersza (pułapka 4), więc mapa wpina się w graf gry bez odwracania; kierunek na kuli jak w
  `SphereGeometry` (biegun N = +Y, v = 1).
- KONTRAKT KANAŁÓW POLA (RGBA32F, `planetGenSolid.tsl.js`): x — wysokość [km] (planety z wodą: 0 = poziom morza),
  y — ciecz poza morzem (jeziora solanki, lawa; czytają ją wspólne POŁYSK i NOC), z — maska rodzaju, w — wartość PRÓBY
  (pole bazowe, z którego baker liczy kwantyle w ułamkach `probeQ` rodzaju → `uQ`: próg oceanu z udziału wody, mórz wydm,
  mórz lawy). Próby wszystkich planet układu idą naraz z JEDNYM odczytem CPU (`bakeSystem`).
- OLBRZYMY na wspólnym silniku żywej atmosfery (`gasGiantAtmosphere.js` / `.tsl.js` — ten sam co Jowisz i Saturn):
  jeden rodzaj grafu `'genGas'` dla wszystkich planet generatora (`registerPlanetFlowKind` w `planet3d.assets.tsl.js` —
  dopisek, rodzaje gry i ich WGSL bez zmian), pasy i wiry PER OBIEKT (`PerObjectUniformArrayNode`, `planetGenNodes.js` —
  aktualizacja na obiekt, bufor grupy obiektu jest osobny na obiekt renderu), profil wiatru — tekstura per obiekt, promień
  modelu stały (`GEN_GAS_RADIUS`), CZAPY POLARNE silnika (`GEN_GAS_POLES`, granica 72°: ruch wokół bieguna, jądro
  sztywne). Mapa dnia (`planetGenGasBake.tsl.js`) rysuje wiry w miejscach rekordów silnika (te same `look.vortices`)
  i bieguny z ziarna (`look.polar`: gromada cyklonów / sześciokąt / mgła).
- Pierścienie (część olbrzymów, `planetGenRing.js`): profil promieniowy z ziarna na CPU (1024 × 1), materiał TSL z cieniem
  planety; CIEŃ PIERŚCIENI NA TARCZY w haku `'genGas'` (pierścienie równikowe — płaszczyzna y = 0 w układzie kuli,
  `uGgRing` + `ringTexture`). Decyzja użytkownika 2026-11-08: pierścienie wpinane do gry razem z olbrzymami.

## Rzeki ze spływu wody i mozaika biomów (terran / ocean; opis, błędy po drodze i koszt: `docs/OPIS-generator-planet.md` § 10.10)

- Rzeki to DRZEWO ze spływu po mapie wysokości planety (`planetGenDrainage.js`, czysty JS): `bakeSystem` rysuje pole
  BEZ rzek w rozdzielczości siatki spływu, przejście `drain:<rodzaj>` (cel RGBA32F: wysokość, opad, temperatura,
  wilgotność) idzie do odczytu CPU (jeden na układ), `computeDrainage` daje teksturę RGBA8 — `baked.drainage`
  ({ texture, width, height, data, stats, uniforms, heightM, temp, moist } — trzy ostatnie to dane MIEJSCA dla
  mapy terenu, § „Mapa terenu”). Rodzaj z rzekami: `drain(F)` w `SOLID_TYPES` + `drainage: true` w `uniformsFor`. Linie zera
  szumu jako rzeki dają pętle i przecięcia — nie wracać.
- Graf pola jest jeden na rodzaj, a tekstura spływu jest per planeta: przed KAŻDYM rysunkiem pola
  `uDr: baker._bindDrain(rodzaj, baked.drainage)` (podstawia `graph.drain.value`). Bez spływu `uDr = [1, 1, 0, 0]` —
  gałąź rzek wyłączona, uniformy skończone (próba, wejście spływu).
- Kanały pola terran / ocean: y > 0 — woda słodka, y < 0 — minus wilgotność doliny (pas przy rzece), na MORZU
  y = −smuga osadu z rzek; z > 0 — pasma gór, z < 0 — dno doliny zalewowej: −0,49 · łuki dawnych koryt (0…−0,49)
  albo −(0,5 + 0,5 · łacha piasku), w pikselu WODY słodkiej z = −0,49 · muł niesiony przez wielką rzekę. Odbiorcy
  czytają `max(·, 0)` (maski, połysk); nowy odbiorca pola też.
- Tekstura spływu (RGBA8): R — kierunek do odbiorcy, G — przepływ (log), B — odległość od morza [komórki ×
  `DRAIN_SEA_K`], A — smuga osadu w morzu przy ujściach rzek (stempel wokół komórki morza, do której uchodzi
  rzeka; obejmuje też ląd przy brzegu — próbka dwuliniowa nie gaśnie na brzegu; tylko mapa całej planety).
- Geometria rzeki (`riverNet`): węzeł = środek komórki + przesunięcie z haszu (≤ `DRAIN_JITTER` = 0,22 — przy
  większym odcinki drzewa mogą się skrzyżować), bieg = łuk Béziera przez węzeł odbiorcy (`bezierNear`), meander =
  sinusoida w poprzek łuku z zerem w węzłach; liczba półfal Z SZEROKOŚCI koryta (długość fali ≈ 12 szerokości —
  stała liczba daje wielkiej rzece zęby zamka), amplituda do ~⅓ fali. Wzorzec wyglądu rzeki nizinnej (zdjęcie od
  użytkownika): ciemne koryto, jasne łachy po wewnętrznej stronie zakoli, soczyście zielona dolina z łukami
  dawnych koryt, jasne tarasy na brzegu doliny, beżowe rozgałęzione polany w ciemnym lesie — § 10.12 opisu. Szerokość z przepływu WŁASNEJ komórki (interpolacja do przepływu
  odbiorcy pogrubia dopływy — gwiazdy w zbiegach). Dolina i pas zalewowy idą wzdłuż łuku bez meandra.
- Sąsiedztwo 5 × 5 komórek daje pewne odległości do ~0,75 komórki — zasięgi doliny i pasa wilgotności są do tego
  przycięte; szersze pasy wymagają większego sąsiedztwa.
- Poziomy szczegółowości rzek: próg widoczności przepływu rośnie z tekselem celu (`lfVis`), linia węższa niż teksel
  ma ~1,3 teksela i pokrycie (w / wt)^0,7, meandry i starorzecza gasną, gdy teksel ich nie rozdziela.
- Spływ na CPU: odbiorca wybierany spośród sąsiadów zalanych WCZEŚNIEJ (bez pętli), ważony polem „ulubionego
  kierunku” (gładkim — losowanie na komórkę daje zygzak); przekątna odpada, gdy druga przekątna kwadratu 2 × 2
  niesie połączenie (bez przecięć — pilnuje test); komórka poniżej poziomu zalania dostaje koszt malejący
  z głębokością (rzeka idzie osią zagłębienia); do wysokości TRASOWANIA dochodzi szum `wander` (nie do rzeźby).
- Barwy lądu (`earthColor`) to KLASY pokrycia z ostrymi granicami: próg przez `edge(v)` (szerokość z `fwidth` celu
  wypieku — bez schodków tekseli przy powiększeniu wycinka), szum granic (`nMo`, `nBog`) od ~6 tekseli okresu, szum
  ziarna (`nD`, od 3 tekseli) tylko w fakturze, nie w progu. Wzory widoczne dopiero z bliska (wydmy, skupiska
  drzew) gasną z tekselem celu (`st`). Klimat (`earthClimate`) jest wspólny dla barw i opadu spływu.
- Dane dla gry: `riverMouths(baked.drainage)` — ujścia rzek od największej (miejsca pod miasta i porty; użytkownik
  planuje desant na powierzchnię i proceduralne miasta), `drainReceiver` — bieg rzeki komórka po komórce.

## Spójność między poziomami zbliżenia i góry (terran / ocean; opis i przyczyny: `docs/OPIS-generator-planet.md` § 10.11)

- Zasada: ten sam obszar ma wyglądać tak samo na każdym poziomie zbliżenia — zbliżenie DOKŁADA szczegół, nie zmienia
  układu (brzeg, rzeki, płaty lasu, śnieg). Sprawdzanie: seria zrzutów jednego miejsca w kilku odległościach kamery,
  nie pojedyncze kadry.
- Próg, który decyduje o KLASIE piksela (morze / ląd, las / łąka, śnieg), nie zależy od rzeczy liczonych inaczej na
  każdym poziomie: detalu dokładanego co klatkę, krzywizny i nachylenia w skali teksela, wzorów włączanych dopiero
  z bliska. Człon włączany z bliska ma średnią ZERO (skupiska drzew: stała 0,516 = średnia odległość komórek).
- Brzeg morza w materiałach: wysokość mapy + detal × `coastK` (nachylenie mapy) — sam detal na płaskiej nizinie
  wybija kałuże z pianą, inne na każdym poziomie.
- Rzeka ma z daleka być tą samą niebieską linią co z bliska: pas zalewowy tylko gdy cel go rozdziela, pokrycie wody
  węższej niż teksel (w / wt)^0,5, połysk wody słodkiej słaby. Odkształcenie biegu rzek na każdym poziomie to samo
  (długie fale), przy morzu gaśnie z kanału B siatki spływu (odległość od morza).
- Krzywa z końcem o zerowej stycznej (łuk Béziera z B = C — ujście do morza): odległość ze stycznej daje 0 w całym
  obszarze za końcem; styczną zastępuje cięciwa (`bezierNear`). Objaw: prostokąt o bokach sąsiedztwa komórek.
- GÓRY: pasma = granice zbieżne płyt + łańcuchy śródlądowe (`rangeN`); grzbiety o częstości `mountainFreq` ×
  `EARTH_RIDGE_FREQ` — przy niskiej częstości „pasmo” jest kopułą-płaskowyżem i cała leży nad linią śniegu (biała
  plama). Profil: przedgórze + grzbiet² (wąskie szczyty). Rozkład wysokości sprawdzaj odczytem mapy rzeźby
  (udział lądu w pasach co 1 km), nie na oko.
- Śnieg: próg temperatury (spadek 0,16 / km), ostra linia w górach, bez śniegu na ścianach ponad ~30% nachylenia,
  albedo poniżej progu bloomu. Materiały planet z wodą: normalne z nasyceniem dopiero powyżej ~10% nachylenia
  (nasycenie od zera spłaszcza doliny niziny), cień terenu × 3,6 (`RELIEF`), światło nieba (`skyFill`) tylko tam,
  gdzie jest ciemniej niż na płaskim gruncie — bez niego ściany gór są czarne, z dopłatą dla płaskiego cały ląd
  blednie przy niskim słońcu.
- Szum w progu pasa przy rzece: nie DODAWAĆ do wilgotności doliny (kropki pasa wzdłuż każdego strumyka) — działa
  tylko na część ponad smugę strumyka (`wetBig`). Wzory dna doliny (łachy, pasy, tarasy) gasną, gdy teksel celu ich
  nie rozdziela („koraliki”). Plaża tylko w promieniu 3 tekseli od punktu poniżej poziomu morza.

## Planeta z daleka: krajobraz jak na mapie terenu, tryb ultra (opis, liczby i błędy po drodze: `docs/OPIS-generator-planet.md` § 10.16)

- Decyzja użytkownika (2026-11-11): szczegółowość map terenu ma mieć CAŁA planeta, zaczynając od planety
  oddalonej — „bardziej szczegółowa i zbliżona do map terenów”. Osobny panel z mapą miejsca nie jest celem.
- Barwy krajobrazu planety idą z palet MAPY TERENU (`terrainLandscape(paleta)`, `TERRAIN_WATER` w
  `planetGenTerrainMap.js` → `landscapeUniforms` → `uFenA / B`, `uFenWetA / B`, `uGrassA / B`, `uMeadowA / B`,
  `uWDark`, `uWMud`, `uWIce`, `uSilt`, `uSandB`): A — klimat chłodny (tajga), B — ciepły (las równikowy), planeta
  o rdzawej roślinności — paleta czerwona; lekki odcień ku barwie lasu planety. Zmiana palety mapy terenu zmienia
  też planetę.
- TORFOWISKA I POLANY to mozaika pól w trzech skalach (komórka szumu ~120, ~33, ~9 km; `fenLayer`), z dziedziną
  odkształconą własnym szumem warstwy (sam próg szumu przy małym udziale pola daje okrągłe kropki). Warstwa,
  której teksel celu nie rozdziela, wchodzi ŚREDNIĄ (`fenMean` — udział pola jako rozjaśnienie): kraina torfowisk
  ma tę samą jasność na każdym poziomie zbliżenia. Jedna wielka plama z progu szumu o gasnących oktawach wygląda
  jak naklejka — nie wracać.
- Woda słodka: ciemna (rzeki leśne, jeziora), mętna (wielka rzeka: `RIVER_MUD_LF0 / LF1` ≈ przepływ 600–1800, od
  tej wielkości mapa terenu rysuje „wielką rzekę”), mleczny błękit (rzeki w górach). Rzeka nie ma barwy morza.
  Pas zalewowy wielkiej rzeki węższy niż teksel gaśnie ze stosunkiem szerokości (z daleka jaśniejsza wstęga doliny).
- SMUGI OSADU przy ujściach: kanał A siatki spływu → w polu próbka w punkcie przesuniętym szumem (skala w komórkach
  siatki 2048 — `kS`) → głębokość morza z ŻĄDANEJ widoczności dna (materiał pokazuje dno z wagą e^(−28 · głębokość))
  i barwa dna = muł. Liniowe spłycenie do kilku metrów daje półkę o ostrym brzegu, którą detal wysokości wynosi
  nad wodę (blady „ląd” w morzu); barwa mułu tylko pod wodą (h < 0) — wyspy na szelfie leżą po stronie morza.
- Pas o szerokości w TEKSELACH celu (plaża „nie mniej niż 2 teksele”, piana przyboju w pasie płycizny) robi wokół
  każdego lądu obwódkę, grubszą z daleka: szerokość w kilometrach, a gdy teksel jest większy — pokrycie
  (szerokość / teksel)^0,7; przybój z daleka 0,08 i tylko tam, gdzie dno opada (nachylenie mapy).
- TRYB ULTRA dema (`?ultra=1|0`, domyślnie na ekranach szerszych niż 3000 px): mapa planety 4096 × 2048, siatka
  rzek 4096 (`bakeSystem({ drainSize })` — stałe rzek są w komórkach, więc gęstsza siatka daje więcej cieńszych
  rzek i więcej prawdziwych zakrętów), okno pod kamerą 6144 × 3072. Okno ma stały kształt 2 : 1 i zapas 1,5 —
  na ekranie 5120 × 1440 okno 4096 daje 0,27–0,53 teksela na piksel.

## Kształt brzegu przy zbliżaniu i roślinność planety (opis i przyczyny: `docs/OPIS-generator-planet.md` § 10.20)

- Szereg szumu, którego PRÓG rysuje granicę (brzeg morza, granica lasu, pola), z `gain · lakunarność > 1` ma
  w coraz drobniejszej skali coraz większe nachylenie: każda oktawa dokładana przez głębszy poziom okna otwiera
  i zamyka cieśniny, zatoki i przesmyki widoczne już poziom wyżej (użytkownik: „oddalone trzyma się, przybliżone
  ma odstępy między wyspą a lądem”), a z bliska brzeg jest strzępiony w konfetti. Takie szeregi mają OGON
  (`pgFbm(…, tail)`: oktawy ≥ `from` z `gain · 2,03 < 1`): `COAST_TAIL` — detal wybrzeża w `plates`,
  `COVER_TAIL` — `nMo`, `nD`. Pierwsze oktawy (kształt z daleka) bez zmian. Nowy szereg progowy — też z ogonem.
- Sprawdzanie spójności: ten sam kadr z różnym `?poziom=` (najgłębszy poziom okna) — brzeg ma być tą samą linią.
- ROŚLINNOŚĆ PLANETY: zestawy `zielona`, `morska`, `oliwkowa`, `czerwona`, `purpurowa`, `zlota` (+ dawna
  `rdzawa`); `PLANET_VEGETATION` (`planetGenTerrainMap.js`) mapuje zestaw na palety mapy terenu [chłodny, ciepły]
  — jedno źródło dla barw planety (`landscapeUniforms`, zestawy `VEGETATION` w `planetGenSpec.js`) i dla mapy
  miejsca (`describePlace`). `describePlanet({ …, vegetation })` nadpisuje roślinność (reszta planety z ziarna).
- Kępy drugiego gatunku (`accent` palety: czerwone korony w lesie równikowym, złote w czerwonym, morskie
  w purpurowym) — dwie skale płatów w lesie, skala nierozdzielona wchodzi średnią. Płycizna morza turkusowa,
  dno smugi osadu jasne (mleczny turkus przy ujściach) — jak morze na mapach terenu.
- Style rzek mapy terenu (ramiona delty, rzeka roztokowa, wielka rzeka z wyspami) NIE są jeszcze na planecie —
  planeta ma jeden model rzeki (łuki z zakolami); to osobny etap.
- DNO MORZA (opis § 10.26): mapa dnia ma pod wodą barwę DNA, nie mozaikę lądu — do ~1 m piasek, ~2,5 m jasna woda
  nad piaskiem, ~9 m turkus, od ~40 m barwa płycizny palety; łachy = płaty szumu, w których dno jaśnieje (głębokość
  w polu bez zmian, linia brzegu ta sama). Barwa liczona od tego, co ma być WIDAĆ, i dzielona przez zabarwienie dna
  w materiale: dzień × mix(1, (0,42, 0,66, 0,70), 1 − e^(−600 · głębokość [km])) — TEN SAM wzór w
  `planetGenSurface.tsl.js`, `planetGenSurfaceNear.tsl.js` i w przepisie barw (zmiana jednego = zmiana trzech).
  Jasny piasek dopiero 1–3 teksele celu od brzegu (teksel przy brzegu z barwą dna dawał z daleka obwódkę lądu);
  od ~3 m głębokości i tam, gdzie w promieniu 3 tekseli nie ma lądu — dno od razu.
- PROWINCJE ROŚLINNOŚCI (opis § 10.27; decyzja użytkownika 2026-11-27: zestawy mieszają się na planecie, ale nie po
  równo): `look.provinces` = { list (0–2 zestawy poboczne, udział 5–30%), accents (barwa kęp zestawu), freq, offset }
  z OSOBNEGO strumienia `<rodzaj>:prowincje` — reszta planety z ziarna bez zmian. Maska = szum w skali kontynentów
  (3 stałe oktawy, ten sam na każdym poziomie), prowincja 2 — wysokie wartości, 3 — niskie, progi z udziału
  (`PROV_SIGMA`); granice NIE znają płyt, gór ani mórz. Każda barwa roślinności idzie przez `PV('uNazwa')` (trzy
  komplety uniformów: bez przyrostka, `2`, `3`) — nowa barwa roślinności = wpis w `VEG_UNIFORMS` + `vegUniforms`.
  Kępy drugiego gatunku: barwa z puli na zestaw (ma odstawać od lasu), w klimacie chłodnym × 0,45. Opis bez pola
  `provinces` (planeta z pliku) albo `describePlanet({ …, provinces: false })` = dawny wygląd.

## Pustynie (planety z wodą; opis, wzorce i błędy po drodze: `docs/OPIS-generator-planet.md` § 10.21)

- WYDMY SĄ RZEŹBĄ: wysokość dodana do terenu w POLU (`duneField` → `hLand`), światło i cień liczy materiał —
  nie paski barwy. Trzy ciągi grzbietów o STAŁYCH kierunkach (kierunek zmienny z szumu rozjeżdża długość fali),
  wagi ciągów z szumu niskiej częstości: jeden ciąg — wydmy podłużne, krzyżujące się — sieć ze szczytami
  w przecięciach i płaskimi dnami. Profil niesymetryczny (stok dowietrzny 72% fali, zawietrzny stromy). Rozmiary
  w km (`DUNES`: megawydmy 2,1–3,3 km / 100 m, drobne 0,42 km / 8 m — płatami), promień planety z `uGeo.x`;
  dziedzina surowa (`C.dir`). Nierozdzielone przez teksel wchodzą średnią.
- Ta sama funkcja i te same maski w polu i w barwach: `duneField`, `ergMask` (morza piasku), `hamadaMask`
  (pustynia skalista: płaskowyże z progami, żebra). Barwy: piasek mórz piasku pomarańczowy, grzbiety jaśniejsze,
  dna między wydmami blade (szare tylko płatami).
- Pole liczy KLIMAT tą samą funkcją co barwy (`earthClimate`, uniform `uK` także w polu): pustynia = `desertK`.
  Wydmy tylko w pełnym polu (`uDr.z`): wejście spływu i próba liczą teren bez wydm. Cieki regionu w pustyni są
  suche (dolina zostaje w rzeźbie, bez wody i bez zielonego pasa).
- Maski pustyni nie mnożyć przez `landW` (rośnie powoli w głąb lądu — gasił wydmy na całych wąskich lądach);
  pas przy brzegu: `shoreK`. Diagnoza „barwa jest, rzeźby nie ma” — odczyt mapy rzeźby okna (zakres wysokości
  i średni spadek w blokach), nie oglądanie zrzutów przy wysokim słońcu.
- Do oceny pustyń: planeta z suchym klimatem (`?wilg=0.3&temp=0.15`), słońce niżej (`--slonce 45` w serii);
  przy bardzo niskim słońcu płowa mgiełka suchej planety wybiela kadr.
- NIE zrobione: barchany, wydmy gwiaździste jako osobny kształt (są tylko przecięcia ciągów), struktury koliste
  i kratery, ośnieżone grzbiety w pustyni, suche jeziora (solniska), gęstsza rzeźba skalna.

## Planety przygotowane: mapy jako pliki (opis, liczby, format: `docs/OPIS-generator-planet.md` § 10.17)

- Decyzja użytkownika (2026-11-11): planety pierwszego przejścia gry (kampania) są PRZYGOTOWANE i dostarczane jako
  pliki map („to jest pewniak”); tryb „sandbox” (nowa gra bez fabuły) generuje planety z ziarna, z ostrzeżeniem
  o czekaniu. Jeden generator dla obu — plik to zapisany wynik wypieku.
- `planetGenFiles.js`: `exportPlanet(renderer, baked)` → { meta, files }, `loadPlanet(baker, url)` → wynik o kształcie
  `bakeSystem` (przez `PlanetGenBaker.importPlanet`). Katalog planety: `meta.json` (cały `spec`, `levels` z próby,
  rozmiary), obrazy map (dzień, noc, chmury — WebP stratny; maski, połysk i alfa — PNG bezstratny), `height.i16.bin`
  (Int16 co 0,5 m, różnice w wierszu, gzip), `drain.*.bin` (siatka spływu i dane miejsc). Wiersz 0 = biegun S.
- Mapa rzeźby NIE jest w pliku: przy wczytaniu wysokość idzie do celu pola i liczy ją ten sam graf rzeźby co
  w wypieku (nachylenia, szorstkość). Mapy 8-bitowe są przepisywane do celów tego samego rodzaju co po wypieku
  (`copy8`: bajty sRGB przez krzywą odwrotną, alfa z osobnego obrazu — kanwa 2D premultiplikuje alfę, więc mapa
  z alfą idzie jako dwa obrazy).
- Okna pod kamerą planety z plików piecze dalej wypiekacz na karcie gracza — z `levels` i siatki spływu z pliku,
  więc układ rzek i brzegów jest ten sam u każdego; `spec` w pliku jest kompletny (wczytanie nie woła
  `describePlanet`). Zmiana generatora = ponowne wypalenie plików.
- Pliki spakowane gzipem mają rozszerzenie `.bin`, nie `.gz`: serwery (Vite w dev) podają `.gz`
  z `Content-Encoding: gzip` i przeglądarka rozpakowuje je sama; wczytanie rozpoznaje gzip po bajtach 1F 8B.
- `importPlanet` tworzy pipeline'y przejść przepisania synchronicznie przy pierwszym użyciu — przy wpięciu do gry
  wołać na ekranie ładowania albo dopisać do rozgrzewki.
- Narzędzia: `node scripts/webgpu/planeta-wypal.mjs --nazwa terran-21 [--styl terran --ziarno 21 --mapa 8192
  --rzeki 4096 --out .tmp/planety/<nazwa>]`, podgląd `dema/planeta-zblizenie.html?plik=<nazwa>` (albo
  `?plik=ścieżka/od/korzenia`), testy `node --test tests/planetGenFiles.test.mjs`. Gdzie pliki mają leżeć
  w wydaniu (repozytorium, LFS, osobna paczka) — do decyzji; dziś `.tmp/planety/` (poza gitem).

## Zasady i pułapki

- `PlanetGenBaker.compile` podbija `renderer.info.calls` z 0 na 1 przed kompilacją (three r183, pułapka 45 w regule
  `webgpu-tsl`): bez tego wypiek zrobiony przed pierwszym renderem renderera rysuje próbę ze stanem z kompilacji —
  pusty cel, kwantyle 1, planeta z wodą samym oceanem. Objaw „sam ocean, 0 wybrzeży” = sprawdź `baked.levels.uQ`.
- Wiersz celu wypieku rośnie ku PÓŁNOCY (piksel y = 0 to v = 0 = biegun S): różnica po y jest pochodną na północ —
  bez minusa (odwrócona rzeźba N–S nie rzuca się w oczy przy słońcu ze wschodu; próba: słońce z północy, oświetlona
  ma być ściana krateru zwrócona ku słońcu).
- Nowy rodzaj z powierzchnią: `field()` + `color(F)` + `uniformsFor(spec, ctx)` w `SOLID_TYPES` (kontrakt kanałów pola,
  `probeQ`, `spec`, `civ`), wygląd w `planetGenSpec.js` (`LOOKS`, `RELIEF` — przesadzenie rzeźby i cienia, detal,
  szorstkość; mgiełka, chmury, noc), id w `planetGenTypes.js` i w mapie gwiezdnej; test `tests/planetGen.test.mjs`
  (WGSL wszystkich przejść i materiałów, zmienność strukturalna).
- Haki grafów gry: bez haka gałęzie JS w `buildSurfaceGraph` / `buildCloudGraph` nie budują nic nowego — po zmianie
  haka porównaj WGSL `'surface'`, `'jupiter'`, `'saturn'`, `'clouds'` przed i po (bajt w bajt; testy sprawdzają, że
  graf gry nie ma `pgNoised`). Hak jest wołany raz, przed gałęziami: pochodne (`fwidth`) i próbki z pochodnymi licz
  w nim od razu do zmiennych (pułapki 15, 29); w pętlach i gałęziach — próbki z poziomem (`.level()`).
- `new THREE.Vector4()` ma w = 1: puste miejsce rekordu (ruina, wir…) zeruj jawnie `(0, 0, 0, 0)` — w = 1 jako promień
  ruiny pokrył całą planetę „gruzem” (albedo ×0,14, bez błędu; szukane próbami A/B na jednym kadrze).
- Kod w gałęzi z warunkiem z uniformu ma być skończony dla KAŻDEGO piksela i każdego (także pustego) rekordu —
  dzielenie przez max(r, ε), współrzędne przycięte, bez odwróconych krawędzi `smoothstep` z dynamicznymi krawędziami.
- Wynik pętli rozwiniętej (wiele miejsc) składaj przez zmienne MIEJSCA przypisane w gałęzi i jedno działanie po niej
  (wzór `ruinsShade`), nie mnożeniem wspólnej zmiennej w zagnieżdżonych gałęziach.
- Wartość przypisana KOMÓRCE Worleya (hasz najbliższej) skacze tam, gdzie zmienia się druga najbliższa — kanciaste lądy,
  wielokąty śniegu, proste krawędzie. Wartości płyt: `pgCellsSmooth` (średnia ważona e^(−k·d²)); granice F2 − F1 są ciągłe.
- Rzeźba bez przycinania tylko RAZEM z cieniem terenu: graf powierzchni gry nie ma samocienia, więc mocne normalne bez
  cienia (horyzont + promień) świecą daleko za terminatorem — hak `'genSolid'` liczy oba.
- Mgiełka: niebieska tylko nad ciemnym gruntem i wodą, ze słabo rozjechanymi współczynnikami — ekstynkcja zabiera błękit
  z jasnego lądu, rozpraszanie go dokłada (fiolet na pustyniach). Pustynie i rdza — mgiełka płowa (test).
- `GasGiantAtmosphere` ustawia `needsUpdate` na mapie dnia — na teksturze celu renderu gubi to próbnik w grupie wiązań
  (`createBindGroup … resource undefined`): `GenGasAtmosphere` dostaje mapę `null` (cel wypieku ma już `RepeatWrapping`).
- Tekstura podawana węzłowi tekstury PER OBIEKT (profil wiatru) musi być na GPU przed pierwszym rysunkiem
  (`renderer.initTexture` w bakerze) — inaczej pusty próbnik w grupie wiązań.
- Odczyt GPU → CPU (`readRenderTargetPixelsAsync`, `onSubmittedWorkDone`) czeka na takt urządzenia: przy rysowanych
  klatkach w headless ~200 ms na odczyt — stąd jedna próba na UKŁAD. Czas GPU mierzy `generator-planet-pomiar.mjs`
  (klatki wstrzymane, znaczniki czasu); czas w rogu dema przy siatce jest orientacyjny.
- Pochodne pola (normalne, nachylenie, krzywizna w barwach) — operatory izotropowe (Sobel 3 × 3, laplasjan 3 × 3):
  krzyż ±1 / ±2 teksele daje na kraterach kilku tekseli odpowiedź w kształcie rombu, a ostry próg krzywizny —
  1-tekselowe schodkowe obwódki. Najmniejsza oktawa kraterów ma średnicę ≥ 8 tekseli (`craterRecords`).
- Stałe krawędzie `smoothstep` rosnąco (pułapka 6 — pilnuje test); odwrócone przez `inv(lo, hi, x)`.
- Funkcje z `setLayout` płaskie (pułapka 35): `pgCraterOctave` nie woła szumu z layoutem — nieregularność obrysu
  z sinusów kierunku.
- Wzory regularne wyglądają na doklejone: równe łańcuchy wysp, konfetti jasnych plamek, idealne okręgi kraterów,
  koncentryczne spirale cyklonów, warstwice na płaskim — losuj rozmiar i obecność, nieregularność obrysu, smugi z szumu.

## Narzędzia

- Demo: `dema/generator-planet.html` (`?rodzaj=…|mieszane`, `?ziarno=N`, `?planeta=rodzaj:ziarno`, `?roz=1024|2048|4096`,
  `?pora=0…180` — 90 jak w grze, `?test=1`), `window.__gen` (`buildGrid`, `openClose`, `mapPng(warstwa)` — płaska mapa,
  `scene`, `cameras()`).
- Próby A/B na jednym kadrze: `node scripts/webgpu/generator-planet-proby.mjs --planeta rocky:3 --kadr 1.6,0.6,0.15
  --wariant "nazwa=kod;;…"` (kod na `B` / `U` / `G`; `window.__zrzut` → plik .txt).
- Koszt klatki materiałów: wariant prób z `G.S.paused = true`, `G.renderer.render(G.scene, G.cameras().close)` i
  `resolveTimestampsAsync('render')` na klatkę (mediana) — czas z biegnących klatek dema przepełnia pulę znaczników.
- Zrzuty: `node scripts/webgpu/generator-planet-demo.mjs --rodzaje terran,gas --zblizenia terran:21 --mapy 1
  [--mieszane 1 --ziarno 7 --out .tmp/generator-planet/<tag>]`.
- Czasy i pamięć: `node scripts/webgpu/generator-planet-pomiar.mjs [--roz 1024,2048,4096 --uklad terran,rocky,…]`.
- Testy: `node --test tests/planetGen.test.mjs`.
- Spływ wody: testy `node --test tests/planetGenDrainage.test.mjs` (drzewo do morza, bez pętli i przecięć, wpięcie
  w wypiek); kadry lądu z rzekami: `--kadry "lad:0.25,0.35,0.6,rzeka:0.262,0.335,3.0" --q "pogoda=off" --kod
  "window.__zbl.S.cloudsOn=false"` (planeta `terran`, ziarno 21).
