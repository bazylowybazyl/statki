# Generator planet z ziarna — opis (2026-11-08, runda 2: grafika)

Prośba użytkownika (2026-11-07): „generator planet — demo … terrańska, gazowa, skalista, piaszczysta, lodowa itp.”.
Tło: układów gwiezdnych ma być dużo (podróż między układami jak w Starsectorze, świat buduje się przy przeładowaniu
strony). Planety Układu Słonecznego to ręczna produkcja (mapy 8K ze skryptów Pythona, ~232 MB na układ) — przy
dziesiątkach układów niewykonalne. Generator robi planetę z opisu `{ type, seed }` w przeglądarce, na GPU, pod
ISTNIEJĄCE materiały gry. Stan: demo do oceny, w grę niewpięty. Reguła obszaru: `.claude/rules/generator-planet.md`.

**Runda 2 (2026-11-08, ocena użytkownika: „planety mają słabą grafikę, są trochę spikselowane, nie widzę wypukłości”;
„mapy normalne?”).** Przyczyny: mapy 2048 × 1024 (rekomendacja 1024 × 512) wobec 8192 × 4096 planet Układu Słonecznego —
przy zbliżeniu teksel ma kilka pikseli, brzeg morza i maski z progu na mapie dają schodki; mapa normalnych RGBA8 z
nachyleniem PRZYCIĘTYM (graf gry nie ma samocienia — mocne normalne świeciły za terminatorem), więc rzeźby nie było
widać. Odpowiedź (§ 1a): materiały generatora nad grafami gry — rzeźba z mapy RGBA16F z cieniem terenu, detal liczony
w shaderze ponad rozdzielczość mapy, morze w shaderze, chmury z detalem; plus ruiny, bieguny olbrzymów, cień pierścieni.
Decyzje użytkownika 2026-11-08 — § 9.

## 1. Decyzja: wypiek map na GPU (nie szum liczony co klatkę)

| kryterium | wypiek do tekstur (wybrany) | szum w shaderze klatki |
|---|---|---|
| wpięcie w grę | te same wejścia co `PLANET_MAPS` — graf powierzchni, chmury, poświaty, mgiełka, pas zachodu, cień ringu, maska słońca, żywa atmosfera olbrzymów bez zmian | nowy graf planety (lub gałąź grafu gry) — drugi model światła do utrzymania |
| koszt klatki | jak dziś (próbki tekstur) | fbm 8–12 oktaw + kratery + normalne z różnic na każdy piksel tarczy: przy tarczy na cały ekran 5120 × 1440 kilka ms GPU co klatkę |
| czas generacji | układ 8 planet 2048 px: **~22 ms GPU, ~60 ms ściany** (+ kompilacja przejść ~1,2 s na zimno, potem z pamięci shaderów) | 0 (kompilacja grafu) |
| pamięć | 1024 px: **~5–9 MB na planetę skalną, 2,7 MB olbrzym, układ 8 planet ~42 MB**; 2048 px: układ ~170 MB (tabela §5) | ~0 |
| zbliżenie | rozdzielczość mapy (4096 px — teksel ~10 km przy Ziemi); detal drobniejszy niż teksel nie powstaje | nieograniczony detal |

Wybór: wypiek — generacja układu w ułamku ekranu ładowania; kształt planety (kontynenty, kratery, pasy) w mapach.
Pamięć załatwia poziom szczegółu wypieku (rekomendacja §6: wszystkie planety 1024 px pod ekranem ładowania, planeta,
przy której jest gracz, przepiekana do 2048 przy podejściu — 5 ms GPU, w strefach przez kilka klatek).

### 1a. Runda 2: materiały generatora nad grafami gry (detal i światło w shaderze klatki)

Sam wypiek (runda 1) dawał obraz ograniczony mapą: przy zbliżeniu rozmycie i schodki, rzeźba bez cienia. Teraz mapy
niosą KSZTAŁT, a materiał dokłada to, czego mapa nie uniesie:

| warstwa | gdzie | co robi |
|---|---|---|
| mapa rzeźby | wypiek (`relief`, RGBA16F) | wysokość [km], nachylenie na wschód / północ [km/km] (Sobel 3 × 3, bez przycięcia), szorstkość — zamiast normalnych RGBA8 (8 bitów dawało schodki na łagodnych stokach, przycięcie zjadało rzeźbę); mipmapy średniej nachylenia = nachylenie średniej wysokości |
| rzeźba i cień terenu | `planetGenSurface.tsl.js` (graf `'genSolid'`) | normalna z mapy × przesadzenie rodzaju; promień ku słońcu po mapie wysokości (12 kroków co ×1,5, próbki z mipmapy odpowiadającej odstępowi kroków, krzywizna kuli) i horyzont z wysokości nad okolicą (√(2h/R)) — szczyty łapią słońce za terminatorem, kratery i góry rzucają cień |
| detal ponad mapę | jw. | 5 oktaw szumu z pochodnymi od fali ~3 tekseli w dół (normalna i jasność), każda gaśnie, gdy jej fala spada poniżej ~3 px — z daleka obraz jak z samej mapy, z bliska bez rozmycia |
| morze | jw. | brzeg z progu wysokości + detalu, szerokość z pochodnej ekranu (ostry i fraktalny przy każdym zbliżeniu); barwa z głębokości (dno przez płycizny: mapa dnia ma pod morzem barwę gruntu, alfa = lód morski) |
| chmury z detalem | `planetGenClouds.tsl.js` (graf `'genClouds'`) | erozja BRZEGÓW chmur szumem ponad mapę (wnętrza pól bez zmian — izotropowy szum w środku rozbijał zawirowania na „popcorn”), lekkie cieniowanie kłębów |
| ruiny | `planetGenRuins.tsl.js` (w obu grafach) | § 4a |

Grafy gry zostały: generator dopisuje rodzaje przez haki (`registerPlanetFlowKind(…, { surface })`,
`registerPlanetCloudKind`) — to samo światło, terminator, pas zachodu, mgiełka, cień ringu, maska słońca, bloom. Bez
haka gałęzie JS nie budują nic nowego: WGSL Ziemi, Jowisza, Saturna i chmur gry porównany bajt w bajt przed i po.

Koszt klatki (RTX, 1920 × 1080, planeta z chmurami na CAŁY kadr, `renderer.render` sceny dema, mediana 24 klatek):
materiały generatora **0,37 ms**, te same mapy na materiałach gry **0,09 ms**, bez planety 0,02 ms. Rozkład: detal
powierzchni ~0,11 ms, detal chmur ~0,075 ms, cień terenu ~0,04 ms, ruiny ~0,004 ms. Przy 5120 × 1440 i tarczy na cały
ekran ~+1 ms; zwykle tarcza zajmuje część kadru. Dalsza oszczędność (niezrobiona): szum detalu z tekstury 3D (jedna
próbka na oktawę zamiast ~100 działań).

## 2. Architektura (`src/3d/planetGen/`)

| plik | rola |
|---|---|
| `planetGenTypes.js` | rodzaje (id wspólne z mapą gwiezdną i `src/data/starSystems.js`), nazwy, typowe promienie |
| `planetGenRng.js` | losowanie z ziarna (mulberry32), strumienie per cel (`rngFor(seed, 'teren')`) — nie `Math.random`, nie `fxRandom` |
| `planetGenSpec.js` | `describePlanet({ type, seed, r?, rKm?, look?, clouds?, night? })` → pełny opis: wygląd rodzaju (podrodzaj, ukształtowanie, klimat, paleta), strojenie materiału gry, mgiełka, poświata (powłoka planet tła i dysk planet przy ringu), chmury, światła nocy, pasy / wiatr / wiry / pierścienie olbrzymów; `plannedMaps`, `plannedBytes` |
| `planetGenNoise.tsl.js` | szum TSL w 3D na kuli: gradientowy, z pochodnymi, komórki (zwykłe i gładkie), oktawa kraterów, fbm, fbm erozyjny, wielofraktal grzbietowy, odkształcenie dziedziny |
| `planetGenBake.tsl.js` | wspólne przejścia wypieku: współrzędne mapy, RZEŹBA (RGBA16F: wysokość, nachylenie, szorstkość), POŁYSK (lawa / lód / solanka — bez morza), NOC (miasta, żar lawy), CHMURY (ziemskie z cyklonami / pokład / pył) |
| `planetGenSolid.tsl.js` | rodzaje z powierzchnią: graf POLA i DNIA na rodzaj + `uniformsFor(spec, ctx)` |
| `planetGenGasBake.tsl.js` | mapa dnia olbrzymów (pasy z adwekcją polem wirowym, wiry w miejscach rekordów silnika, mgła polarna) |
| `planetGenGas.js` | olbrzymy na wspólnym silniku `gasGiantAtmosphere`: graf `'genGas'` raz dla wszystkich, dane planety per obiekt, `GenGasAtmosphere` (zegar 1:1 z Jowiszem) |
| `planetGenRing.js` | pierścienie: profil z ziarna, materiał TSL z cieniem planety |
| `planetGenBaker.js` | `PlanetGenBaker`: grafy raz na klucz, `compile(rodzaje)`, `bakeSystem(opisy, { size })`, cele map, `releaseScratch()` |
| `planetGenSurface.tsl.js` | graf `'genSolid'`: hak powierzchni (rzeźba, cień terenu, detal, morze, ruiny) |
| `planetGenClouds.tsl.js` | graf `'genClouds'`: hak chmur (detal brzegów, kłęby) |
| `planetGenRuins.tsl.js` | ruiny w shaderze (rekordy `uRuin0…15`, poświata z daleka, zarys zburzonego kompleksu z bliska) |
| `planetGenNodes.js` | węzły per obiekt (tablica uniformów, tekstura) i tekstury 1 × 1 |
| `planetGenBody.js` | uniformy materiałów z opisu i map (kształt `DirectPlanet` + klucze generatora), siatki ciała dla dema, `gpuTextures()`, `setRuinValue` |

Zmiana w kodzie gry: tylko DOPISKI w `src/3d/planet3d.assets.tsl.js` — `registerPlanetFlowKind(kind, { keys, color?,
surface?, name })` (dodatkowy rodzaj grafu powierzchni: barwa dnia z przepływu i / albo hak powierzchni),
`registerPlanetCloudKind(kind, { keys, cloud, name })` (rodzaj grafu chmur z hakiem) i nazwa materiału z rejestracji
w `PlanetBodyNodeMaterial`. Rodzaje gry, ich WGSL i `PLANET_GRAPH_KEYS` bez zmian (porównanie WGSL, testy planet,
Jowisza, Saturna).

### Przebieg wypieku układu (`bakeSystem`)

1. **Próby** — dla każdej planety z powierzchnią graf POLA w 192 × 96 do osobnego celu RGBA32F, wszystkie naraz, jeden
   odczyt (`readRenderTargetPixelsAsync`): kwantyle kanału `w` ważone cos φ w ułamkach `probeQ` rodzaju → `uQ` (np. próg
   kontynentalności dający zadany udział oceanu — morze ma dokładnie `look.water` powierzchni).
2. **Pełna rozdzielczość** bez czekania: POLE (RGBA32F, cel wspólny), DZIEŃ, RZEŹBA (RGBA16F), POŁYSK (½), NOC (½), CHMURY —
   tylko mapy z `plannedMaps`; cele z mipmapami, `RepeatWrapping` w u.
3. Jedno czekanie na koniec pracy GPU. `releaseScratch()` zwalnia pole robocze (32 MB przy 2048) po układzie.

Kontrakt kanałów POLA: x — wysokość [km] (0 = poziom morza na planetach z wodą), y — ciecz poza morzem (solanka, lawa —
POŁYSK × `uSpec.z`, NOC × `uLava.x`), z — maska rodzaju, w — pole próby.

## 3. Rodzaje i zmienność z ziarna

Zmienność jest strukturalna (podrodzaj, układ lądów, klimat, gęstość i wiek kraterów, liczba pasów i burz), barwa — z
palety podrodzaju z rozrzutem. Test pilnuje, że 24 ziarna dają ≥ 12 różnych zestawów parametrów kształtu.

| id | nazwa | co zmienia ziarno | mapy |
|---|---|---|---|
| `terran` | terrańska | ocean 52–80%; płyty (10–26), kształt kontynentów (podwójne odkształcenie fbm, ryfty, archipelagi), pasma gór na granicach płyt, klimat (zimny ↔ gorący: czapy, pustynie podzwrotnikowe w komórkach Hadleya), wilgotność, roślinność (zielona / morska / oliwkowa / rdzawa), cywilizacja 0–100% (25% dzikich) | dzień, normalne, połysk, noc, chmury (cyklony tropikalne z okiem i pozatropikalne) |
| `ocean` | oceaniczna | ocean 92–99%, łańcuchy wysp nad plamami gorąca (stożki → atole), barwa wody (granat / turkus / zieleń / ciemna), gęste chmury, platformy na morzu | jak terran |
| `desert` | piaszczysta | podrodzaj płowa / ruda / biała (gips) / brązowa; morza wydm w nieckach (18–50%), mesy z tarasami, pasma gór, solniska / jeziora solanki, burze pyłowe | dzień, normalne, noc (oazy), pył, połysk (solanka) |
| `rocky` | skalista | jak Mars: rdza / ochra / szara / bazalt; dychotomia półkul, 0–4 wulkany tarczowe (Tharsis), kanion, stare kratery, plamy albedo (bazalt ↔ pył), czapy z rowami spiralnymi | dzień, normalne, rzadko pył i kolonie |
| `ice` | lodowa | pęknięta (Europa: łuki pasm, teren chaosu) / bruzdy (Ganimedes: wieloboki ciemnego i jasnego terenu) / śnieżka (góry spod lodu, zamarznięte morza) / pręgi (Enceladus) | dzień, normalne, połysk lodu |
| `volcanic` | wulkaniczna | siarka (Io: kaldery, potoki, pierścienie opadu), lawa (czarna skorupa z siatką żarzących się szwów, jeziora lawy), popiół (stożki z kanałami lawy) | dzień, normalne, NOC = żar lawy, połysk lawy |
| `barren` | martwa | Księżyc (morza w basenach i nizinach) / Merkury (skarpy płatowe) / Kallisto (jasne kratery) / ciemna; 0–6 basenów, kratery 7 oktaw (proste i złożone, wiek, świeże z wyrzutem i promieniami) | dzień, normalne, czasem noc (placówki) |
| `toxic` | toksyczna | Wenus / Tytan / chlor / smog: pokład chmur w barwach palety ze smugami „Y” i kołnierzem polarnym, pod nim bazalt i tessery | dzień, normalne, chmury (pokład), noc (czasem) |
| `gas` | gazowy olbrzym | paleta (Jowisz / Saturn / amoniak / siarka / rdza / gorący), kilkanaście pasów, kontrast, turbulencja, girlandy, wielka plama (55%), owale i barki, pierścienie (40%) | dzień (żywy — wspólny silnik) |
| `ice_giant` | lodowy olbrzym | Uran / Neptun / turkus / zielony, słabe pasy, ciemne plamy z jasnymi chmurami, smugi metanu, prąd wsteczny na równiku, pierścienie (45%, ciemne) | dzień (żywy) |

Mgiełka (`haze` → `uHazeStrength / Color / Beta` grafu gry): terran / ocean błękitno-biała 0,40–0,55 (współczynniki
0,05 / 0,075 / 0,12 — przy domyślnych grafu 0,05 / 0,10 / 0,22 suchy ląd wychodził fioletowy), pustynie płowa, rdza —
pyłowa jak Mars, lód — obojętna i słaba, toksyczne — gęsta w barwie podrodzaju, olbrzymy jak Saturn (słaba), lodowe —
metanowa.

## 4. Olbrzymy na wspólnym silniku żywej atmosfery

Jowisz i Saturn mają po modelu i grafie (`'jupiter'`, `'saturn'`). Planet z generatora może być wiele, więc jeden graf
`'genGas'`: `createGasGiantFlowDayColor(GEN_GAS_GRAPH_MODEL)` z modelem, którego `bandArray()` / `vortexArray()` to
węzły tablic uniformów aktualizowane NA OBIEKT (kopiują `material.uniforms.genGasBands / genGasVortices` przed
rysunkiem; bufor grupy obiektu three ma każdy obiekt renderu osobno), a `windTexture()` — węzeł tekstury per obiekt.
Strona CPU planety: `createGenGasEngine(spec)` (segmenty pasów z profilu wiatru opisu — minima profilu, plateau wirów)
i `GenGasAtmosphere` (zegar `GasGiantAtmosphere` 1:1: pasy jadą sztywno, wiry obracają się, reszta płynie fazami).
Mapa dnia rysuje wiry w miejscach rekordów silnika; pasy z profilu szerokości próbkowanego w szerokości cofniętej
polem wirowym (8 kroków adwekcji przez rot szumu dwóch skal) i zaburzonej turbulencją strefową — wiry i marmurkowe
zawinięcia, które silnik potem przesuwa. Ograniczenie: wspólny promień modelu (prędkości wiatru dobrane do niego).

Runda 2: **czapy polarne** silnika włączone (`GEN_GAS_POLES`, granica 72° na obu półkulach — stała w grafie): za granicą
ruch po okręgach wokół bieguna z profilu wiatru planety, jądro obracane sztywnie (kąt z CPU, `uGgPole`). **Bieguny z
ziarna** w mapie wypieku (`look.polar`, osobno N i S): gromada cyklonów — centralny + pierścień 5–9 (jak Jowisz),
sześciokąt dżetu z wirem w środku (jak Saturn) albo sama mgła; przepływ z mapą przepływu (fazy z okresowym resetem)
ich nie rozmywa. **Cień pierścieni na tarczy** (hak `surface` grafu `'genGas'`): pierścienie są równikowe, więc promień
ku słońcu przecina płaszczyznę y = 0 w układzie kuli niezależnie od doby; krycie z profilu pierścieni (`ringTexture` —
ta sama tekstura co siatka, `uGgRing`). **Ruiny unoszące się** — ten sam hak (§ 4a).

### 4a. Ruiny (decyzja użytkownika 2026-11-08)

„Ruiny na planetach — żeby było co eksplorować (przeszukiwać po surowce); ruiny świecą — po tym gracz pozna, czy warto
przeszukać planetę; dotyczy wszystkich planet”. Obraz w shaderze klatki (nie w mapie): ostry przy każdym zbliżeniu,
a wartość ruin gra zmienia w biegu bez wypieku.

- Opis: `spec.ruins` = lista { lat, lon, dir, radius [rad], value 0…1, seed, kind (0 — na gruncie, 1 — unoszące się nad
  olbrzymem) }. Domyślnie z ziarna (strumień `<rodzaj>:ruiny`; ~25% planet bez ruin, wartość zwykle skromna, rzadko
  bogata); `describePlanet({ …, ruins })` — `false` / liczba miejsc z ziarna / tablica { lat, lon, value, size? } z danych
  gry (np. z tabeli eksploracji). Do 8 miejsc (`RUIN_CAP`).
- Obraz: z daleka świecąca plama ≥ 2,5 px (energia zachowana do progu — widać ją z orbity), jasność = `value`, pulsuje;
  z bliska (promień > ~10 px) zarys zburzonego kompleksu: labirynt murów z wyrwami, część murów świeci („żyły”), jasne
  węzły, poszarpany obrys, ciemniejszy gruz (tylko na lądzie); poświata z orbity wtedy gaśnie do mgiełki. Świeci w dzień
  i w nocy (po mgiełce, przez samą ekstynkcję). Barwa `RUIN_GLOW` (turkus), siła planety `uGsMisc.y`.
- Gra: przeszukane ruiny → `body.setRuinValue(i, 0)` (albo `uniforms['uRuin' + (2i + 1)].value.x = 0`) — gasną.
  Rozgrywka (co gracz znajduje, ile to trwa) — do zrobienia w grze; generator daje miejsca i obraz.

## 5. Czasy i pamięć (pomiar 2026-11-08, runda 2)

`node scripts/webgpu/generator-planet-pomiar.mjs` — headless Chrome, RTX (maszyna użytkownika), klatki dema wstrzymane,
czas GPU ze znaczników czasu (tylko przejścia wypieku), mediana 3 ziaren. Pamięć — mapy z mipmapami (`plannedBytes`).

| rodzaj | kompilacja na zimno [ms] | 1024: GPU / ściana [ms] / MB | 2048: GPU / ściana / MB | 4096: GPU / ściana / MB |
|---|---|---|---|---|
| terran | 401 | 1,0 / 16 / 11,3 | 3,8 / 15 / 45,3 | 18,8 / 32 / 181 |
| ocean | 482 | 1,0 / 15 / 10,7 | 4,0 / 15 / 42,7 | 19,7 / 34 / 171 |
| desert | 560 | 0,6 / 14 / 8,0 | 3,1 / 13 / 32,0 | 11,9 / 24 / 128 |
| rocky | 480 | 0,5 / 12 / 8,0 | 2,1 / 15 / 32,0 | 11,3 / 23 / 128 |
| ice | 378 | 0,5 / 15 / 8,2 | 1,9 / 14 / 32,7 | 9,4 / 21 / 131 |
| volcanic | 491 | 0,7 / 15 / 8,7 | 2,7 / 16 / 34,7 | 12,0 / 25 / 139 |
| barren | (przy starcie) | 0,5 / 13 / 8,0 | 2,1 / 13 / 32,0 | 11,0 / 23 / 128 |
| toxic | 291 | 0,5 / 13 / 10,7 | 2,2 / 15 / 42,7 | 10,8 / 22 / 171 |
| gas | 897 | 0,6 / 7 / 2,7 | 2,1 / 8 / 10,7 | 9,6 / 16 / 43 |
| ice_giant | (wspólny z gas) | 0,5 / 7 / 2,7 | 2,1 / 9 / 10,7 | 9,6 / 16 / 43 |

Runda 2: mapa rzeźby RGBA16F (8 B na teksel) zamiast normalnych RGBA8 — pamięć planety z powierzchnią +~40%, czas
wypieku bez zmian; terran i ocean bez mapy połysku (morze w shaderze).

- Kompilacja WSZYSTKICH przejść jednym wywołaniem (równolegle w tle): ~1,2 s na zimno; Chrome trzyma skompilowane
  shadery na dysku, więc kolejne starty płacą mniej. Na układ potrzeba tylko przejść rodzajów w nim obecnych.
- Układ 8 planet (terran, rocky, desert, gas ×2, ice_giant, ice, barren): **1024 px — GPU 5,0 ms, ściana 48 ms, mapy
  55,7 MB; 2048 px — GPU 21 ms, ściana 53 ms, mapy 223 MB** (+ pole robocze 8 / 32 MB do `releaseScratch`).
- Dla porównania: ręczny Układ Słoneczny ~232 MB map.
- Ściana zależy od taktu urządzenia: przy rysowanych klatkach odczyt próby czeka na takt (~1 klatka w grze; w headless
  z klatkami ~200 ms) — dlatego próby są na układ, nie na planetę.

## 6. Wpięcie w grę (dla orkiestratora — nie zrobione)

1. **Ekran ładowania**: `const baker = new PlanetGenBaker(Core3D.renderer)` (w workerze renderu — w workerze, jak reszta
   `Core3D`); `await baker.compile(rodzaje układu)` — przejścia przez `compileAsyncNaCelu` (pułapka 30); wpis w
   `Core3D.warmup` (`run('generator planet', …)`) albo w kroku przygotowania układu.
2. `const maps = await baker.bakeSystem(opisy, { size: 1024 })`, potem `baker.releaseScratch()`. Opisy z tabeli układów:
   `describePlanet({ type, seed, r })` — ziarno z ziarna układu i indeksu planety (np. `mix32(ziarnoUkładu, i)`).
3. **DirectPlanet z opisu**: uniformy `planetSurfaceUniforms(spec, maps)` (klucze gry + generatora), materiał
   `createGenSolidSurfaceMaterial(uniforms)` (graf `'genSolid'`), chmury `planetCloudUniforms` +
   `createGenCloudMaterial` (graf `'genClouds'`), poświata `planetHaloUniforms` (planety tła) albo
   `planetRingAtmUniforms(spec, R)` (planety przy ringu); strojenie z `spec.surface` zamiast gałęzi po nazwie
   (`uBrightness`, `uSunIntensity`, `uSpecular`, bloom). Czas ruin: `uniforms.uGsMisc.value.x` (sekundy obrazu,
   `Core3D.frameNowMs()` — nie `performance.now()`).
   Zależności od nazw (`RING_PLANET_NAMES`, jasność i atmosfera po nazwie w `planet3d.assets.js` ~759–875) — dla planet
   generatora z opisu.
4. **Olbrzymy**: `createGenGasSurfaceMaterial(uniforms)` + `new GenGasAtmosphere(maps.gas, planet, null)` i co klatkę
   `atmosphere.step()` (czas gry z `SimClock` — jak Jowisz); **pierścienie — wpiąć razem z olbrzymami (decyzja
   użytkownika 2026-11-08: „pierścienie muszą być”)**: `createGenRingMesh(spec, uniforms.sunPosition)` do warstwy passa
   planety i do rozgrzewki, a w uniformach planety `uGgRing` + `ringTexture` (cień pierścieni na tarczy — robi to
   `createGenPlanetBody`; w grze to samo przy budowie DirectPlanet).
5. **Rozgrzewka materiałów** planet (`'genSolid'`, `'genClouds'`, `'genGas'`, pierścienie — wpisy `Core3D.warmup`);
   tekstury czytane węzłami per obiekt, które nie są celami wypieku (profil pierścieni), na GPU przed pierwszym
   rysunkiem — `renderer.initTexture` każdej z `body.gpuTextures()` (wzór: `compileBody` w demie).
6. **Poziom szczegółu** (zatwierdzony przez użytkownika 2026-11-08): wszystkie planety 1024 px pod ekranem ładowania;
   planeta, przy której jest gracz, przepiekana do 2048 przy podejściu (~2–5 ms GPU — w strefach przez 2–3 klatki albo
   w kroku efektów), stara mapa zwalniana. Detal w shaderze sprawia, że 2048 przy zbliżeniu nie rozmywa się jak dawniej;
   4096 tylko na życzenie (pamięć ×4).
7. Ekonomia, mapa gwiezdna i zapis używają tylko `type` i `seed` — wygląd odtwarza się z nich zawsze tak samo.

## 7. Demo i narzędzia

- `dema/generator-planet.html`: od razu siatka 15 losowych planet (mieszane rodzaje — każdy rodzaj co najmniej raz) w
  widoku gry (kamera z góry, biegun N u góry, słońce w płaszczyźnie gry z boku — terminator przez środek tarczy, 1024 px);
  wybór rodzaju (siatka 15 ziaren jednego rodzaju — zmienność), ziarno, „losuj”, klik w planetę → zbliżenie z obrotem
  (2048 / 4096), suwaki słońca, doby i tempa atmosfery; w rogu czas wypieku i pamięć.
- Zrzuty: `scripts/webgpu/generator-planet-demo.mjs` (siatki, zbliżenia, płaskie mapy `--mapy 1` — dzień, rzeźba
  cieniowana, połysk, noc, chmury), pomiar wypieku: `scripts/webgpu/generator-planet-pomiar.mjs`, testy:
  `tests/planetGen.test.mjs`.
- Próby A/B na JEDNYM kadrze: `scripts/webgpu/generator-planet-proby.mjs --planeta rocky:3 --kadr 1.6,0.6,0.15
  --wariant "bez-cienia=U.uGsShade.value.y=0;;bez-detalu=U.uGsGeo.value.w=0"` (`B` — ciało, `U` — jego uniformy,
  `G` — `window.__gen`; tekst z `window.__zrzut` → plik .txt — np. WGSL z `renderer.debug.getShaderAsync` albo czasy
  GPU klatki: `renderer.render` + `resolveTimestampsAsync` przy wstrzymanych klatkach dema).

## 8. Ograniczenia i dalsze kroki

- Detal w shaderze to szum ogólny (szorstkość z mapy); bez wydm, małych kraterów i rzek generowanych w biegu.
- Brak hydrologii (rzek dendrytycznych) i symulacji erozji — rzeźba z fbm erozyjnego i krzywizny.
- Brak cienia chmur na gruncie (chmury mają własny obrót — potrzebny kąt chmur względem gruntu w uniformie).
- Koszt detalu przy tarczy na cały ekran (§ 1a) — możliwa tekstura szumu 3D zamiast szumu liczonego.
- Sześciokąt i cyklony biegunowe są w mapie wypieku, nie w przepływie (Saturn gry ma sześciokąt w przepływie).

## 9. Decyzje użytkownika (2026-11-08, po ocenie dema)

1. Rozdzielczość map: 1024 px wszystkie, 2048 przy podejściu — zatwierdzone.
2. Mgiełka terrańskich słabsza i bielsza — zatwierdzone.
3. Światła miast z tabeli układów (frakcje), ziarno jako wartość domyślna — zatwierdzone; DO TEGO ruiny na wszystkich
   planetach, świecące, do eksploracji (§ 4a).
4. Obca roślinność na ~30% terrańskich — zatwierdzone.
5. Bieguny olbrzymów — użytkownik nie zrozumiał pytania; zrobione: czapy polarne obracają się, bieguny z ziarna
   (cyklony / sześciokąt / mgła), § 4.
6. Pierścienie wpiąć do gry razem z olbrzymami — „pierścienie muszą być” (§ 6, krok 4).
7. „Poprawiaj grafikę” — runda 2 (§ 1a).
- Księżyce i małe ciała z generatora — ten sam opis (`barren`, `ice`, `volcanic`) na materiale księżyców
  (`moonSurface.tsl.js`) — do zrobienia przy wpięciu.

## 10. Planeta z bliska: wycinek mapy pod kamerą, lawa, erupcja, chmury (2026-11-09, demo)

Prośba użytkownika (2026-11-09): „piękne proceduralne planety, z wolumetrycznymi chmurami, wulkanami … brakuje mi …
grafiki na zbliżeniu. Może cała proceduralna planeta 3D bez tekstur?” — i w trakcie pracy: „odpicuj też terrańską”.
Odpowiedź: planeta liczona w całości szumem co klatkę — nie (§ 1: duże kształty wymagają wypieku, koszt klatki);
potrzebę (ostry obraz przy każdym zbliżeniu) załatwia WYPIEK W BIEGU SAMEGO WYCINKA POD KAMERĄ. Demo:
`dema/planeta-zblizenie.html` (wulkaniczna w trzech stylach i terrańska), w grę niewpięte.

### 10.1. Wycinek pod kamerą (`planetGenPatch.js`, `PlanetGenBaker.bakePatchStep`)

- Te same grafy wypieku co mapa planety (to samo pole, progi z próby całej planety), cel = OKNO siatki długość /
  szerokość w układzie OBRÓCONYM (sześć układów — ściany sześcianu; okno leży przy „równiku” układu, teksele prawie
  kwadratowe także na biegunach planety). `bakeCoords` ma gałąź okna (`uWin`, `uFrX / Y / Z`): kierunek z kątów okna,
  prawdziwa szerokość i długość z kierunku (klimat, pasy), odległości tekseli w układzie siatki (`latGrid`, `stE`,
  `stN` — nachylenia). `fieldAt` w oknie przycina obie osie.
- SIATKA STAŁA: poziom k ma teksel = teksel mapy planety / 2^k, początek okna = wielokrotność 16 tekseli. Po
  przesunięciu okna ten sam punkt trafia w ten sam teksel — pomiar: kadr przed przesunięciem okna i po powrocie różni
  się o 0 / 255. Obraz zmienia się przy zmianie poziomu (zbliżenie o oktawę) i układu (krawędź ściany: średnio
  ~1 / 255, najwyżej ~24 / 255) — wtedy stare okno przenika w nowe (dwa miejsca A / B, 0,3 s).
- WYPIEK W PASACH: okno 4096 × 2048 to ~16 ms GPU naraz (wulkaniczna; terrańska z oknem chmur ~22 ms), okno
  2048 × 1024 — 4–5 ms. Kroki `patchSteps`: pasy pola, potem dnia, rzeźby, masek (nożyce, bez czyszczenia celu,
  mipmapy po ostatnim pasie), krok na klatkę (~1,6 ms GPU), ~10 klatek dla okna 4096; wypiek rusza, gdy kadr podejdzie
  na 6% okna do jego brzegu (okno = kadr × 1,5). Suma kosztu ta sama, obraz identyczny (pomiar jw.).
- Pamięć: dwa miejsca powierzchni (dzień sRGB, rzeźba RGBA16F, maski RGBA8, z mipmapami) i dwa okna chmur =
  107 MiB przy oknie 2048 × 1024 (ekran do ~3000 px szerokości) albo 427 MiB przy 4096 × 2048, do tego cel pola
  (RGBA32F) 32 / 128 MiB. DO DECYZJI przy wpięciu: okno 4096 tylko na Ultra albo jedno miejsce bez przenikania.
- WARUNEK: przesunięcie dziedziny szumu MAŁE (`seedOffset` 1,5–6,5 zamiast 20–420). float32 przy wartościach rzędu
  setek ma krok ~3·10⁻⁵ rad — tyle, co teksel wycinka poziomu 6; rzeźba wychodziłaby w schodkach. Zmiana zakresu
  zmieniła wygląd WSZYSTKICH planet z ziarna (generator niewpięty — bez skutków w grze).
- WARUNEK: pole zgodne między poziomami — fbm z dzielnikiem stałym (`full`: suma całego szeregu, nie policzonych
  oktaw), sufity oktaw ponad mapy planety, obiekty rodzaju (wulkany, rzeki, kłęby) wchodzące bramką z rozmiaru
  w tekselach. Zrobione dla `volcanic` i `terran` / `ocean` (pole, dzień) i dla chmur; pozostałe rodzaje pieką się
  w oknie, ale bez tej zgodności (krzywizna w barwie zależy od teksela, normowanie do policzonych oktaw).

### 10.2. Błędy generatora odsłonięte przez zbliżenie (poprawione)

- RZEŹBA ODWRÓCONA W OSI PÓŁNOC–POŁUDNIE: `buildReliefGraph` negował pochodną na północ (komentarz zakładał wiersz
  celu rosnący ku południowi; wiersz rośnie ku północy). Przy słońcu z północy oświetlona ściana krateru była ciemna.
  W grze słońce leży w płaszczyźnie gry, więc światło z osi N–S pada na planetę zawsze, gdy stoi „nad” albo „pod”
  słońcem na mapie.
- SKOKI NA KRAWĘDZIACH KOMÓREK: stożki, kaldery, potoki i pierścienie opadu rodzaju `volcanic` liczyły się z „haszu
  najbliższej komórki × profil odległości” — profil urywał się na krawędzi komórki (uskoki ~100 m, wielokątne łaty
  osadów w stylu siarki). Teraz pętla po 27 komórkach, każde miejsce dokłada własny profil (`forSites`).
- NaN Z GAŁĘZI WYŁĄCZONEJ: gałąź okna w `bakeCoords` z zerami w uniformach (cała mapa) liczyła normalize(0) i
  atan2(0, 0) — kompilator GPU wykonał ją spekulatywnie i pole całej planety wyszło NaN (czarne mapy, bez błędu).

### 10.3. Rodzaj `volcanic` z bliska

- Trzy skale wulkanów (`volcanoLayer`): tarcze z kalderą (5 komórek / rad), stożki z kraterem, żlebami i strugami
  lawy (24), stożki żużlowe tylko w wycinku (105); styl siarki — w ich miejscu patery (niecka, jezioro lawy w części
  dna, płaty potoków, pierścień opadu). Pola zastygłych potoków: płaty jeden na drugim, czoło potoku = próg szumu
  (skarpa łapiąca niskie słońce). Styl lawy: szwy skorupy w czterech skalach, nie węższe niż teksel.
- LAWA W MATERIALE (`planetGenSurfaceNear.tsl.js`): żar z maski cieczy (HDR, w dzień i w nocy — mapa nocy piecze się
  wtedy bez lawy): jeziora — płyty skorupy (Worley dwóch skal) dryfujące w dół stoku (kierunek z mapy rzeźby, dwie
  fazy przenikane) i z wolnym wirem na płaskim; strugi — gorący rdzeń, ku brzegom kry. Barwa z temperatury; odcień
  z palety planety tylko słaby (pełna barwa palety, liniowo ~(1; 0,15; 0,01), zostawiała samą czerwień).
- ERUPCJA (`planetGenPlume.tsl.js`): pióropusz = jedna gęstość analityczna (kolumna + parasol znoszony wiatrem,
  szum kłębów) w trzech miejscach: bryła liczona marszem promienia (36 kroków w powłoce nad powierzchnią, światło
  3 krokami ku słońcu, cień planety — szczyt łapie słońce za terminatorem, wyładowania w parasolu), cień na gruncie
  (8 kroków ku słońcu w materiale powierzchni), światło fontanny lawy na okolicy.

### 10.4. Rodzaj `terran` z bliska

- Pole: rzeki z drzewa spływu wody i jeziora w kanale cieczy (dolina wycięta w rzeźbie, nie niżej niż 160 m n.p.m.),
  barwy lądu jako mozaika klas pokrycia — § 10.10 (dawne rzeki z linii zera szumu i jednolita plamistość zastąpione).
- Morze w materiale: fale (normalna z czterech oktaw szumu), iskrzenie (wąski odblask na normalnej fal, płatami
  wiatru), przybój; szeroki odblask grafu gry słabnie z rozmiarem piksela (z bliska dawał mleczną taflę na cały kadr).
- CHMURY (`planetGenCloudsNear.tsl.js`): okno mapy chmur w układzie kuli chmur; z bliska drobne oktawy i kłęby w
  dziedzinie SUROWEJ (izotropowej) — w dziedzinie skręconej przez cyklony i odkształconej wychodziły rozmazane smugi,
  a komórki Worleya dawały równe owalne „cekiny”. Bryłowatość BEZ marszu promienia: maska = grubość, światło gaśnie
  z grubością chmur po drodze ku słońcu (dwie próbki maski przesunięte o wysokość chmur / tangens wysokości słońca).
  Cień chmur na gruncie: mapa chmur planety w punkcie przesuniętym ku słońcu (materiał powierzchni, `uGnCloud`).
- Maska bez marszu promienia jest domyślna w widoku gry: kamera patrzy z góry bez paralaksy — boków chmur nie widać,
  głębię niesie światło i cień. Chmury jako bryła (marsz promienia, § 10.8) są domyślne w widoku orbitalnym i do
  włączenia w widoku gry (klawisz B). Okręt wlatujący w chmury (pokład olbrzyma w płaszczyźnie gry) — nie zrobione.

### 10.5. Koszt (headless Chrome, RTX; kadr w całości na planecie przy 1 px = 1 j. gry, promień planety 12 600 j.)

| kadr | 5120 × 1440, okno 4096 × 2048 [ms GPU] | 1920 × 1080, okno 2048 × 1024 [ms GPU] |
|---|---|---|
| wulkaniczna, wycinek | 1,7 | 0,53 |
| wulkaniczna, sama mapa planety (drabina detalu od poziomu 0) | 2,4 | 0,78 |
| wulkaniczna, pióropusz na cały kadr | 4,3 | 2,5 |
| wulkaniczna, pióropusz przy 0,45 px / j. | 2,7 | 1,2 |
| terrańska z chmurami, wycinek | 2,3 | 0,70 |
| terrańska, sama mapa planety | 3,5 | 1,0 |
| cała tarcza | 0,8–0,9 | 0,5–0,6 |
| wypiek okna (suma kroków): wulkaniczna / terrańska z chmurami | 15,8 / 21,6 | 4,2 / 5,3 |

Czasy klatki z postem dema (bloom, ACES — sam post 0,45 ms przy 5120 × 1440). Rozkład (A/B na jednym kadrze,
5120 × 1440): cień terenu ~0,6 ms (12 próbek rzeźby), morze ~0,3 ms, chmury ~0,35 ms; każdy szum liczony na cały
kadr to ~0,1–0,15 ms. Najdroższy jest pióropusz z bliska — przy wpięciu: mniej kroków albo pół rozdzielczości.

### 10.6. Narzędzia

- Demo: `dema/planeta-zblizenie.html` (`?styl=popiol|lawa|siarka|terran`, `?ziarno=N`, `?wycinek=2048|4096`,
  `?wycinki=0`, `?erupcja=0`, `?pora=`, `?x=&y=&zoom=`, `?test=1`, `?gpu=1`; widok: `?widok=orbita|gora`,
  `?bryla=0|1`, `?az=&el=&odl=&px=&py=`, `?chmury=0…1`), `window.__zbl` (`setView`, `goVent`, `setViewMode`,
  `orbitAt`, `advance(s)`, `measureGpu(n)`, `snapshot()`, `viewDirs()`). Klawisze: O — widok, B — chmury jako
  bryła, Z — zorza, C — chmury, E — erupcja.
- Zrzuty: `node scripts/webgpu/planeta-zblizenie-demo.mjs --styl terran --kadry planeta,daleko,wulkan,blisko,bez-wycinka`
  (kadry widoku gry: daleko, wulkan, blisko, bardzo-blisko, bez-wycinka, noc, planeta albo `nazwa:x,y,zoom`;
  orbitalne: orbita, orbita-plaska, orbita-blisko, orbita-daleko, orbita-noc, orbita-zorza albo
  `orbita-nazwa:dAz,dEl,odległość,px,py[,1]`).
- Testy: `node --test tests/planetGenNear.test.mjs` (układy i siatka okna, wypiek w pasach, uniformy, WGSL).

### 10.7. Do decyzji i dalsze kroki

- Wpięcie: planeta, przy której jest gracz, na materiale `genSolidNear` (dalsze zostają na `genSolid`); kierunki
  kadru z kamery gry; kroki wypieku w kroku efektów Core3D; rozgrzewka trzech nowych materiałów.
- Rozgrywka (nie zrobiona): pióropusz sięgający płaszczyzny gry jako strefa (zagrożenie, osłona przed czujnikami),
  trwałe blizny po ostrzale (rekord krateru + ponowny wypiek okna).
- Zgodność poziomów dla pozostałych rodzajów (desert, rocky, ice, barren, toxic) — jak w § 10.1.
- Pasma cirrusów z bliska: smugi bez drobnego detalu (pręgowane łaty) — osłabione w wycinku, nie zastąpione.
- Wąskie zatoki-ryfty kontynentów (`rift` w `plates`) z bliska rwą się w łańcuch ciemnych odcinków morza.

### 10.8. Widok orbitalny: chmury jako bryła, atmosfera po promieniu, zorza, sieci świateł (2026-11-09, demo)

Wzór: render planety z Blendera (objętość chmur i atmosfery, zorza, światła miast) i plansze innego generatora —
przysłane przez użytkownika. Demo dostało drugą kamerę (perspektywiczna, przy krawędzi tarczy) i cztery nowe części.
Wszystkie działają też w widoku gry (kamera z góry, ortho) — promień widzenia liczy wspólny pomocnik `shellRay`.

- SZUM 3D (`planetGenNoise3D.js`): tekstura 64³ RGBA8 o okresie 1, liczona raz na CPU z własnego haszu (~0,3 s):
  R — kłęby (szum gradientowy × odwrócony Worley), G, B — Worley średni i drobny (erozja), A — gładki szum (zorza).
  Jedna próbka tekstury zamiast szumu liczonego w shaderze (marsz promienia bierze ich dziesiątki na piksel).
- CHMURY JAKO BRYŁA (`planetGenCloudVolume.tsl.js`, siatka = kula jednostkowa, powłoka 0,3–1,7% promienia nad
  gruntem): marsz promienia widzenia, 16–44 kroków z długości odcinka w powłoce. Pokrycie z mapy chmur planety,
  kształt z szumu 3D: kłąb jest tam, gdzie szum (dwie skale: kłęby i ~3× większe masy) przekracza próg, a próg spada
  z pokryciem i rośnie z wysokością — udział kłębów ≈ pokrycie, wierzchołki w kopułach, małe pokrycie = niskie kłęby.
  Brzegi strzępi drobny Worley. Pod kłębami cienka ława warstwowa przy dużym pokryciu (niesie wzór frontów i cyklonów
  widziany z daleka). Światło: dwie próbki gęstości ku słońcu (bliska z kłębami, daleka z rzadszej mipmapy mapy),
  osłabienie z drugim, wolniej gasnącym członem, rozjaśnienie pod słońce (przycięte), światło nieba z wysokości,
  barwa zachodu i cień planety. Nocna strona bez próbek światła; odcinek z zerowym średnim pokryciem (jedna próbka
  z mipmapy obejmującej odcinek) nie zaczyna marszu.
- CIEŃ KŁĘBÓW NA GRUNCIE (`planetGenSurfaceNear.tsl.js`, `uGnCloud.w`, `uGnCloudVol`): materiał powierzchni liczy
  te same kłęby (ten sam próg i szum — `puffShape`, `puffThreshold`) w dwóch punktach promienia ku słońcu, nisko
  i wysoko w powłoce. Cień ma kształt chmur; z miękkiej mapy pokrycia nie było go widać.
- ATMOSFERA (`planetGenShell.tsl.js`, `createGenAtmosphereMaterial`): rozpraszanie pojedyncze, 10 próbek po
  promieniu, gęstość e^(−h / Hs), droga słońca z funkcji Chapmana (za terminatorem — przez punkt promienia
  najbliższy planecie), cień planety. Daje cienką błękitną krawędź, mgiełkę pod kątem i ciepły pas zmierzchu z
  jednego wzoru. Mieszanie addytywne; graf gry zostawia ekstynkcję gruntu, a jego barwa mgiełki idzie ×0,6
  (`setAtmosphere` — pełna barwa + powłoka liczyły mgiełkę dwa razy).
- ZORZA (`createGenAuroraMaterial`): świecąca objętość nad owalem ~20° od bieguna magnetycznego (oś z ziarna,
  odchylona od osi obrotu), 22 próbki; kurtyny = wstęgi wzdłuż poziomic szumu zależnego tylko od kierunku (pionowe
  promienie), zieleń u dołu, róż u góry; tylko po nocnej stronie. Planety `terran`, `ocean`, `ice`.
- SIECI ŚWIATEŁ MIAST (`uGnCity`): w skupiskach mapy nocy żyłki z grzbietów szumu wielofraktalnego (gęstsze
  w środku skupiska) — arterie zamiast samych plam; planety z cywilizacją.

Błędy po drodze (zostają jako zasady w regule `generator-planet`):
- faza Rayleigha bez podzielenia przez 4π wybielała cały kadr (w jednostkach grafu gry współczynnik 3 / 16);
- chmury z gęstością „pokrycie × profil + szum” były gładką bitą śmietaną, prześwietloną przez fazę pod słońce (do
  ×4,9) — pomógł dopiero próg szumu zależny od pokrycia i wysokości oraz faza przycięta do 1,9;
- pole kłębów jednej skali wyglądało z daleka jak popcorn — druga skala i ława warstwowa;
- zorza z jasnością dobraną „na oko” zalewała zielenią pół kadru (bloom): jasność ×0,2, maska nocy przed terminatorem;
- powietrze za terminatorem świeciło blado (droga słońca liczona jak na horyzoncie) — szaroróżowy pas zamiast
  czerwieni zmierzchu;
- pierwszy wypiek na stronie bez klatek rAF (karta w tle, panel przeglądarki aplikacji) dawał planetę z wodą jako sam
  ocean: próba rysowała pusty cel, kwantyle wychodziły 1. Przyczyna w three r183 (pułapka 45 w regule `webgpu-tsl`):
  numer renderu kompilacji = numer pierwszego renderu w życiu renderera. `PlanetGenBaker.compile` podbija licznik
  renderów przed kompilacją; sprawdzenie: `node scripts/webgpu/planeta-zblizenie-demo.mjs --styl terran --bez-raf 1`
  (`requestAnimationFrame` wyłączony przed wczytaniem strony) — przed poprawką 0 wybrzeży, po niej 32.

Koszt GPU klatki (headless Chrome, RTX; planeta `terran` ziarno 21, zachmurzenie 0,33; czas z postem):

| kadr | 5120 × 1440, okno 4096: cała klatka / chmury płaskie / bez chmur [ms] | 1920 × 1080, okno 2048 [ms] |
|---|---|---|
| orbita (krawędź tarczy w kadrze) | 2,7 / 2,2 / 1,7 | 1,2 / 0,9 / 0,75 |
| orbita średnio (pole kłębów na pół kadru) | 3,8 / 2,9 / 2,3 | 1,3 / 1,0 / 0,85 |
| orbita blisko (kłęby na cały kadr) | 4,5 / 3,3 / 2,6 | 1,2 / 0,9 / 0,8 |
| cała planeta z daleka | 1,9 / 1,0 / 0,95 | 1,3 / 0,7 / 0,6 |
| noc z sieciami świateł | 2,5 / 1,7 / 1,4 | 1,0 / 0,7 / 0,6 |
| noc z zorzą na pół kadru | 3,3 / 2,0 / 1,7 | 2,0 / 1,2 / 1,1 |
| widok gry 1 px = 1 j., chmury jako bryła | 4,3 / 3,1 / 2,5 | 1,3 / 0,9 / 0,8 |

Osobno (różnica do pełnej klatki): bryła chmur ponad płaskie +0,5…1,3 ms przy 5120 × 1440 (+0,25…0,8 przy 1080p),
z tego cień kłębów na gruncie ~0,2–0,35 ms; atmosfera +0,2–0,3 ms (+0,07…0,12); zorza +0,1 ms, w kadrze na pół ekranu
+0,5 ms (+0,3). Pusta powłoka chmur (planeta bez chmur w kadrze) ~0,2–0,3 ms. Dźwignie przy wpięciu: bryła chmur
w połowie rozdzielczości z rozmyciem przy składaniu (4× mniej pikseli marszu), mniej kroków (16 zamiast do 44:
−0,3…0,4 ms), bryła tylko na planecie przy graczu i tylko od presetu Wysokie.

### 10.9. Pogoda: ruchome chmury bez symulacji płynu (2026-11-10, demo)

Pytanie użytkownika: „chmury się nie ruszają? nie ma symulacji pogody?”. Stan przed: układ chmur to mapa wypieczona
raz; ruszał się tylko powolny dryf szumu kłębów i obrót całej warstwy z suwaka „doba”.

Rozwiązanie (`planetGenWeather.js`, graf chmur w `planetGenBake.tsl.js`): wzór chmur zostaje funkcją ziarna, dochodzi
CZAS — obraz w chwili t to funkcja (ziarno, t), bez stanu (zapis gry trzyma sam czas pogody).

- WIATR STREFOWY W PASACH: 9 pasów szerokości (środki co 20°), prędkość kątowa pasa = −cos 3φ · wiatr (pasaty przy
  równiku w jedną stronę, wiatry średnich szerokości w drugą, bieguny stoją). Pas obraca swój szum SZTYWNO wokół osi
  planety; mieszanie dwóch pasów tylko w strefie między nimi (40% szerokości pasa), z zachowaniem wariancji szumu.
- CYKLONY: oś jedzie z wiatrem swojej szerokości (CPU, `cycloneAt`), w tarczy szum jedzie z cyklonem i obraca się
  wokół jego osi sztywno (ramiona się kręcą); przy brzegu tarczy przenika w pasy.
- WILGOTNOŚĆ: szum niskiej częstości obracany wokół osi pochylonej dokłada się do pokrycia — chmury w miejscu
  gęstnieją i rzedną, obraz się nie zapętla.
- MAPA POGODY (`PlanetGenWeather`): mapa chmur 1024 × 512 przeliczana tym samym grafem w 3 pasach celu (pas na
  klatkę) do drugiego celu, potem zamiana. Nowa mapa dopiero po przesunięciu chmur o 0,35 teksela (przy tempie ×1
  ~6 map na sekundę). Czytają ją bryła chmur, chmury płaskie i cień na gruncie.
- KŁĘBY bryły chmur jadą z tym samym pasem wiatru co pokrycie (`puffNoise` — obrót punktu przed próbką szumu 3D),
  cień kłębów na gruncie tak samo. Między przeliczeniami mapa ŚLIZGA się z wiatrem pasa (`wxGlideU` — przesunięcie
  współrzędnej u), więc pokrycie i kłęby płyną razem co klatkę.
- Chmury płaskie z bliska (wycinki): okno pieczone z zamrożoną chwilą pogody, ślizg okna z wiatrem do następnego
  wypieku, przepiekanie co ~0,4 s pogody.
- Demo: suwak „pogoda” (×0…12, `?pogoda=`, `?pogoda=off`), chwila startu dobierana tak, żeby nad miejscem startowym
  było umiarkowane zachmurzenie (`?czas=` — wprost), `?mapaPogody=2048`.

Błędy po drodze (zasady w regule `generator-planet`):
- pierwsza wersja mieszała sąsiednie pasy na całej szerokości (funkcja „daszek”): wzory mijały się wszędzie i chmury
  zamiast płynąć zmieniały kształt w miejscu — stąd pasy sztywne z wąską strefą mieszania;
- mapa pogody 2048 × 1024 przeliczana co klatkę (12 pasów): +0,3 ms na każdą klatkę przy 1080p — mapa 1024 i
  przeliczanie dopiero po przesunięciu o ułamek teksela zdjęły to do zera w medianie klatki;
- kłęby brały czas mapy w użyciu: przy mapie odświeżanej kilka razy na sekundę skakałyby; kłęby dostały czas bieżący,
  a mapa ślizg między przeliczeniami;
- pokrycie przesuwane nad nieruchomymi kłębami wyglądało jak chmura rosnąca z jednej strony i parująca z drugiej;
- po dodaniu pogody mapa chmur planety przy WYŁĄCZONEJ pogodzie różniła się od dawnej (1,36 mln z 2,1 mln tekseli),
  choć graf z tymi samymi uniformami daje te same piksele: pierwszy wypiek po kompilacji szedł z flagą pogody
  `uWx.w` = 1 — domyślne w wektora, którego wypiek nie podaje. three r183 nie wysyła na GPU wartości, która po
  kompilacji wraca do samych zer (pułapka 46 w regule `webgpu-tsl`). Uniformy wypieku startują od zer; po poprawce
  mapa planety = wypiek starym grafem (0 różnych tekseli), pierwszy rysunek = drugi.

Koszt (headless Chrome, RTX; planeta `terran` ziarno 21, widok orbitalny):

| | 5120 × 1440 | 1920 × 1080 |
|---|---|---|
| klatka, pogoda biegnie (mediana) | 3,06 ms (krawędź tarczy), 2,19 ms (cała planeta) | 1,33 / 1,45 ms |
| klatka, pogoda stoi | 3,06 / 2,18 ms | 1,33 / 1,43 ms |
| klatka, pogoda wyłączona (mapa wypieczona raz — inny układ chmur) | 2,93 / 1,97 ms | 1,22 / 1,30 ms |
| cała mapa pogody 1024 × 512 | 0,59 ms (3 pasy po ~0,2 ms) | 0,59 ms |

Przeliczanie mapy nie zmienia mediany klatki; klatki z pasem (kilkanaście na sekundę przy tempie ×1) są droższe
o ~0,2 ms. Różnica „włączona — wyłączona” (+0,1…0,2 ms) to kłęby jadące z wiatrem (obrót punktu, drugi komplet
próbek w strefie między pasami) i inny układ chmur w kadrze — nierozdzielone. Mapa 2048 × 1024: 2,9–3,7 ms na całość.

Sprawdzenie ruchu: `node scripts/webgpu/planeta-zblizenie-demo.mjs --styl terran --kadry orbita --pogoda "0,1,2,3,13"`
(ten sam kadr po kolejnych sekundach pogody). Kolejne sekundy różnią się równo (średnia różnica jasności 2,9 / 255 na
sekundę w kadrze „orbita”, 0,34 przy stojącej pogodzie) — bez skoków.

Nie zrobione: pogoda dla pokładu chmur planet toksycznych (styl 1 — smugi stoją), cyklony nie powstają i nie giną
(stały zestaw z ziarna), opady i burze z wyładowaniami, wpływ pogody na rozgrywkę.

### 10.10. Ląd terrański z bliska: rzeki ze spływu wody i mozaika biomów (2026-11-10, demo)

Powód: użytkownik pokazał zbliżenie niziny planety terrańskiej obok zdjęcia Ziemi z Google Earth — „nasza to po
prostu plama”: rzeki jako zamknięte pętle krzyżujące się w „X”, ląd w jednej barwie z miękką plamistością. Wskazał
brak biomów (las, łąka, pustynia, dolina rzeczna, góry). Zapowiedział też rozgrywkę na powierzchni: desant kapsuł
z wojskiem i proceduralne miasta, o które toczy się walka.

**Rzeki ze spływu** (`planetGenDrainage.js` — czysty JS, wynik `baked.drainage`):

- Dawne rzeki były liniami zera gładkiego szumu: poziomice zamykają się w pętle, dwie skale szumu przecinają się,
  szerokość jest stała, nie ma dopływów ani ujść. Poprawki tej metody nie dają drzewa rzek.
- Wypiekacz rysuje pole planety bez rzek w rozdzielczości siatki spływu (szerokość mapy, najwyżej 2048), osobnym
  przejściem (`drain:<rodzaj>`, cel RG32F) wysokość i opad (z tego samego klimatu co barwy — `earthClimate`),
  odczytuje je raz na układ i na CPU liczy drzewo: zalewanie z kolejką priorytetową w kubełkach poziomów (każda
  komórka lądu dostaje drogę do morza, zagłębienia wypełniają się do progu przelewu), wybór odbiorcy, przepływ
  (opad × pole komórki sumowany w dół drzewa). Wynik to tekstura RGBA8 (kierunek do odbiorcy, przepływ w skali
  logarytmicznej, głębokość wypełnienia), którą graf pola czyta przez `textureLoad`.
- Graf pola (`riverNet`, `planetGenSolid.tsl.js`) dla każdego teksela przegląda 5 × 5 komórek siatki: bieg wody
  komórki to łuk Béziera od połowy odcinka do odbiorcy, przez węzeł odbiorcy, do połowy jego odcinka (odległość
  dokładna — pierwiastki równania 3. stopnia). Na łuk nałożony jest meander (sinusoida w poprzek, zero w węzłach).
  Z odległości: woda (szerokość ∝ przepływ^0,4), dolina w rzeźbie, pas wilgotności / dolina zalewowa, a przy wielkich
  rzekach pasy starorzeczy i jeziora-starorzecza.

Błędy po drodze (każdy widoczny na zrzucie, poprawiony u źródła):

- „odbiorca = komórka, z której zalewanie odkryło tę komórkę” daje na równym stoku proste, równoległe rzeki
  w ośmiu kierunkach siatki, a w zagłębieniach promienie od progu przelewu („grzebienie”, gwiazdy);
- losowanie kierunku osobno w każdej komórce (Rho8) usuwa równoległość, ale daje zygzak co komórkę — z daleka
  ząbkowana linia; wybór ważony gładkim polem „ulubionego kierunku” (krata co 8 komórek) trzyma kierunek przez
  dłuższy odcinek;
- szerokość odcinka interpolowana do przepływu odbiorcy pogrubiała każdy dopływ przed ujściem do dużej rzeki —
  w zbiegach powstawały gwiazdy;
- odcinki proste między węzłami: z najbliższego zbliżenia rzeka była łamaną;
- meander z szumu przesuwającego punkt: falowanie bez kształtu zakola; dolina idąca za każdym zakrętem wyglądała
  w świetle jak zamek błyskawiczny (dolina idzie teraz wzdłuż łuku bez meandra i mieści pas meandrów);
- pełna sieć strumieni rysowana z daleka wyglądała jak żyłki na całym lądzie — próg widoczności rośnie z tekselem
  celu (stała gęstość linii na ekranie).

**Mozaika biomów** (`earthColor`): klasy pokrycia zamiast jednego gradientu — pustynia (morza piasku z wydmami
w dwóch skalach, kamienista hamada), step i łąka (płaty odcieni), las (granica z szumu płatów, skupiska drzew
i luki na skraju, faktura koron, płaty drzewostanów), polany i torfowiska, dolina zalewowa (łąki zamiast lasu,
pasy starorzeczy), tundra z oczkami, skała, śnieg, plaża i jasna płycizna. Wilgotność miejsca = klimat + dolina
rzeki: w stepie wychodzą lasy wzdłuż rzek, w pustyni zielone wstęgi. Granice klas są progami z szerokością
z pochodnej ekranu celu wypieku (`edge`), szum granic ma okres od ~6 tekseli: przy powiększeniu wycinka nie ma
schodków tekseli. Błędy po drodze: szum ziarna w progu klasy dawał poszarpane krawędzie o schodkach tekseli; szum
grzbietowy jako wzór polan wyglądał z daleka jak „robaczki” na całym lądzie; zależność lasu od wystawy stoku
(nachylenie z drobnych oktaw) dawała kreski.

Koszt (headless Chrome, RTX, planeta `terran` ziarno 21):

| | po zmianie | przed (§ 10.5) |
|---|---|---|
| spływ wody, siatka 2048 × 1024 (raz na planetę z wodą): odczyt + CPU | ~0,29 s (CPU 0,28 s) | — |
| wypiek planety 2048 × 1024, GPU | 5,6 ms | — |
| okno 2048 × 1024: pole / dzień / razem | 2,9 / 1,8 / 4,8 ms GPU | razem z chmurami 5,3 ms |
| okno 4096 × 2048: pole / dzień / razem | 11,3 / 7,1 / 18,5 ms GPU (w pasach) | razem z chmurami 21,6 ms |

Pole kosztuje ~1,4 ms GPU na megapiksel (dawniej ~1,0), dzień ~0,87 (dawniej ~0,7); pole piecze się w większej
liczbie pasów (`patchSteps`). Materiał klatki bez zmian — koszt klatki ten sam.

Nie zrobione: faktura otwartego terenu z najbliższego zbliżenia (łąka i step są gładkie), jeziora w wypełnionych
zagłębieniach (kanał A tekstury spływu niesie głębokość wypełnienia), delty i ujścia lejkowate, drobniejsza siatka
spływu albo spływ liczony dla okna (z bliska komórka ma ~120 px), spływ w workerze, zatoki-ryfty (§ 10.7), miasta
z danych spływu (`riverMouths` — ujścia rzek posortowane po przepływie).

### 10.11. Spójność między poziomami zbliżenia i pasma gór ze śniegiem (2026-11-10, demo)

Powód: użytkownik przysłał sześć zrzutów jednego obszaru w różnych zbliżeniach — „nie podoba mi się, że podczas
zoomowania tak mocno się wszystko zmienia” — i poprosił o „góry ze śnieżnobiałymi szczytami”.

Co zmieniało się ze zbliżeniem i dlaczego:

- **Kałuże z pianą na nizinach („konfetti”) i ląd dziurawy jak ser z daleka.** Oba materiały powierzchni liczyły
  brzeg morza z wysokości mapy PLUS detalu wysokości dokładanego co klatkę. Na płaskiej nizinie (wysokość bliska zera
  na dużym obszarze) detal wybijał w lądzie kałuże, każdą z pianą przyboju — duże z daleka (niskie oktawy detalu),
  drobne z bliska. Detal przesuwa teraz linię brzegu tylko na stromym brzegu (`coastK` z nachylenia mapy), piana
  tylko do 30 m głębokości.
- **Prostokąt wody i doliny zalewowej przy ujściu rzeki.** Łuk Béziera odcinka z odbiorcą-morzem ma B = C, więc
  styczna na końcu łuku jest zerowa; odległość liczona ze stycznej wychodziła 0 w całym obszarze za końcem łuku,
  a granice obszaru wyznaczało sąsiedztwo 5 × 5 komórek. Zerową styczną zastępuje cięciwa (`bezierNear`).
- **Rzeki: z daleka jasnozielone pasy, z bliska niebieskie linie.** Pas zalewowy był poszerzany do teksela celu
  i z daleka zastępował rzekę jasnym pasem; woda węższa niż teksel prawie znikała, a połysk tafli (pełny z daleka)
  ją wybielał. Teraz: pas zalewowy tylko przy dużych rzekach na płaskim i tylko gdy cel go rozdziela, pokrycie
  wody (w / wt)^0,5, połysk wody słodkiej × 0,3.
- **Rzeki z daleka jak ścieżki obwodu drukowanego** (proste odcinki po osiach i przekątnych siatki). Dwie długie
  fale odkształcenia biegu (okres ~6 i ~2,5 komórki) na każdym poziomie; przy morzu gasną (kanał B siatki spływu =
  odległość od morza, czytany dwuliniowo), żeby ujście trafiało w brzeg. Krata pola kierunku spływu co 5 komórek.
- **Łąki rosnące przy zbliżaniu.** Człon skupisk drzew w progu lasu miał średnią ujemną (stała 0,42 zamiast średniej
  odległości komórek 0,516) i włączał się dopiero z bliska; krzywizna w progu lasu zależała od skali teksela.
- **Beżowe równiny przy morzu.** Plaża była progiem samej wysokości; teraz pas stałej szerokości z odległości od
  brzegu ≈ |wysokość| / nachylenie.

Sprawdzanie: seria zrzutów JEDNEGO miejsca w kilku odległościach kamery (narzędzie robocze
`.tmp/planeta-zblizenie/seria.mjs` — cel: bohater, największe ujście rzeki, najwyższe góry z odczytu mapy rzeźby).

**Góry.** Pomiar mapy rzeźby planety dema (ziarno 21): 83% lądu poniżej 1 km, najwyższy szczyt 3,8 km przy
`mountainKm` = 7 — pasma były tylko na zbieżnych granicach płyt, a iloczyn pasmo × grzbiet rzadko dochodził do
połowy wysokości. Zmiany w `earthField`:

- łańcuchy śródlądowe (`rangeN`: grzbiety szumu niskiej częstości — długie i wąskie) obok pasm na granicach płyt;
- częstość grzbietów × 12 (`EARTH_RIDGE_FREQ`): przy częstości z opisu planety pierwsza oktawa szumu grzbietowego
  była kopułą szeroką na ~20° — „pasmo” wychodziło płaskowyżem w całości nad linią śniegu (biała plama z szarą
  obwódką); przy × 3,5 grzbiet miał wciąż ~570 km i stoki ~5%;
- profil: 12% przedgórza + grzbiet² × 1,35 (wąskie szczyty, głębokie doliny), dno morza po staremu (łuki wysp).

Po zmianie: 77% lądu poniżej 1 km, 18% w pasie 1–2 km, 3,8% w 2–3 km, 1,1% w 3–4 km, 0,3% powyżej 4 km, szczyty
do 5,5 km. Barwy: spadek temperatury 0,16 / km (dawniej 0,10 — granica lasu i linia śniegu wypadały za wysoko),
piętra las → hale → skała i piarg → śnieg, śnieg z ostrą linią w górach i bez śniegu na ścianach o nachyleniu
ponad ~30%. W materiałach (planety z wodą): przesadzenie normalnych z nasyceniem na stromym, cień terenu × 2,6
(dawniej × 5 — zalewał doliny), światło nieba na stokach odwróconych od słońca (graf gry nie ma światła otoczenia —
ściany w cieniu były czarne i w śniegu wyglądały jak dziury); albedo śniegu × 0,88, żeby nie wchodził w bloom.

Koszt (5120 × 1440): klatka 3,09 ms (przed 3,06 — bez zmiany), okno 4096 × 2048 19,3 ms GPU w pasach (przed 18,5),
spływ wody ~0,4 s CPU na planetę (przed 0,28 s; więcej gór i nowa mapa odległości od morza).

Nie zrobione: pasmo plaży ma szerokość ~2 tekseli celu na każdym poziomie (z bliska cienka obwódka brzegu), drobne
wysepki i zatoczki nadal dochodzą z bliska z kolejnych oktaw kształtu kontynentów, lodowce w dolinach, jeziora
górskie; wygląd gór na pozostałych rodzajach planet bez zmian.

### 10.12. Rzeka nizinna pod wzorzec ze zdjęcia satelitarnego (2026-11-10, demo)

Powód: po § 10.11 użytkownik zgłosił regres rzek („jasnozielone to, co jest teraz; ciemniejsze to, co było
wcześniej”) i przypomniał wzorzec — zdjęcie rzeki nizinnej z Google Earth: ciemne koryto z ciasnymi zakolami, jasne
łachy po wewnętrznej stronie zakoli, dolina zalewowa soczyście zielona z łukami dawnych koryt, jasne tarasy na jej
brzegu, ciemny las z beżowymi, rozgałęzionymi polanami.

Co było źle po § 10.11: dolina zalewowa jako blady, równy pas (wyglądała jak pobocze), starorzecza jako niebieskie
„strzałki”, kropki pasa zalewowego wzdłuż strumyków (szum DODANY do progu wilgotności), rzeźba dolin spłaszczona
(nasycenie normalnych od zera i światło nieba dopłacane także płaskiemu gruntowi przy niskim słońcu).

Zmiany:

- **Meander z szerokości koryta**: długość fali ≈ 12 szerokości — liczba półfal na łuku z szerokości (wielka rzeka:
  jedno zakole na łuk, strumyk do czterech), amplituda do ~⅓ długości fali (do 0,42 komórki), koryto węższe
  (`RIVER_W_MAX` 0,12). Stała liczba półfal dawała wielkiej rzece zęby zamka błyskawicznego.
- **Dno doliny** (`riverNet`): łachy — piasek po wewnętrznej stronie zakola tuż przy korycie; łuki dawnych koryt —
  pasy w stałej odległości od koryta (od najbliższego odcinka wielkiej rzeki). Kanał z pola: −0,49 · pasy
  (0…−0,49) albo −(0,5 + 0,5 · łacha). Starorzecza jako cienkie łuki wody usunięte (wychodziły jasnymi kreskami
  bez kształtu). Łachy, pasy i tarasy tylko gdy teksel celu je rozdziela (inaczej „koraliki” wzdłuż rzeki).
- **Barwy**: dolina zalewowa = soczysta zieleń łęgów z pasami, brzeg pasa poszarpany szumem; tarasy — jasne płaty
  na zewnętrznym brzegu; woda ciemna; polany = beżowe pasma wzdłuż drobnych cieków (rozgałęziają się jak sieć
  rzeczna) + drobne płaty na grzbietach szumu, całe okolice bez polan.
- **Plaża tylko przy wodzie** (w promieniu 3 tekseli punkt poniżej poziomu morza) — sam próg wysokości rysował
  jasne kreski-poziomice na niskich pagórkach przy ujściach.
- **Materiały**: nasycenie przesadzenia normalnych dopiero powyżej ~10% nachylenia (doliny niziny z pełnym
  cieniowaniem), światło nieba tylko tam, gdzie jest ciemniej niż na płaskim gruncie, cień terenu × 3,6.

Nie zrobione: dolina ma szerokość ograniczoną sąsiedztwem 5 × 5 komórek (do ~0,75 komórki od osi — we wzorcu jest
szersza względem koryta), zakola są sinusoidą (bez pętli-podków i odciętych starorzeczy), dopływy uchodzą bez delt.

Koszt po zmianie (5120 × 1440): okno 4096 × 2048 19,2 ms GPU w pasach (pole 12,0, dzień 7,1), spływ wody ~0,36 s CPU.

### 10.13. Mapa terenu — trzeci poziom szczegółowości (2026-11-11, prototyp, demo)

Powód: po § 10.12 użytkownik wyjaśnił, o co chodzi od początku — nie o samą rzekę, tylko o cały krajobraz wokół niej
(paleta, teren), bo chce ostrzeliwać miasta z orbity i lądować jednostkami (minigra RTS o przejmowanie miast), a wtedy
wokół miasta ma być widać teren jak na zdjęciu satelitarnym; biom miejsca ma wyznaczać resztę (rzeka, drzewa, plaże,
meandry; pustynia; góry). Zapytał, czy to w ogóle da się zrobić.

Dlaczego strojenie planety tego nie da: zdjęcie wzorca pokazuje ~30 km terenu, najbliższe zbliżenie planety ~770 km
na monitorze użytkownika, a najdrobniejsza dana planety (komórka sieci rzecznej) to ~17 km — całe zdjęcie mieści się
w niecałych dwóch komórkach. Rzeka szerokości 100 m ma na planecie mniej niż piksel.

Rozwiązanie: **mapa terenu** (`planetGenTerrainMap.js`, czysty JS) — wycinek kilkudziesięciu kilometrów generowany na
żądanie dla jednego miejsca, teksel ~20 m. Planeta ma mówić, co tam jest (biom, rzeka, brzeg); mapa buduje krajobraz
w swojej skali. Prototyp: jeden biom, „tajga z rzeką nizinną”, bez połączenia z planetą (miejsce = ziarno).

- **Rzeka = symulacja wędrówki koryta** (model Howarda–Knutsona w postaci z meanderpy): prędkość przesuwania brzegu
  z krzywizny odcinka i ważonej krzywizny w górę rzeki, odcięcia zakoli. Koryto co kilka kroków odciska się
  w rastrze „kiedy ostatnio płynęła tu rzeka” — z niego wychodzą łachy (teren świeżo opuszczony), łuki dawnych koryt
  (pasy równego wieku), zasięg doliny o nieregularnym brzegu, sukcesja roślin od piasku do lasu i starorzecza. To,
  czego na planecie nie dało się narysować wzorem (§ 10.12: „zakola są falą, nie pętlami”), tu wynika z symulacji.
- **Cieki i torfowiska**: spływ wody po rzeźbie (`computeDrainage` w trybie mapy lokalnej: `wrapX: false`,
  `rowWeight: false`, `keep: true`), wysokość nad najbliższym ciekiem → torfowiska na płaskim i wąskie jasne pasma
  wzdłuż części strumyków, wyspy drzew w nieregularnych komórkach („plaster miodu” ze zdjęcia), ciemny łęg wzdłuż
  większych strumieni.
- **Barwy**: paleta z próbek zdjęć (kwantyzacja wzorca: las `#2a3f3e`–`#344843`, torfowisko `#77805f`; mapa po
  dostrojeniu: las `#263c38`–`#2f443f`, torfowisko `#677359`), cieniowanie rzeźby i wysokości koron (skraj lasu).
- **Warstwy wyniku**: barwa, wysokość, pokrycie terenu w klasach (woda, piasek, łąka, zarośla, las, torfowisko — pod
  rozgrywkę: przejezdność, osłona), oś rzeki.

Błędy po drodze: zaburzenie startowe osi mniejsze niż szerokość koryta zostawiało górny odcinek rzeki prosty (zakola
rosną, wędrując w dół); piasek łach obrysowywał rzekę z obu stron (teren pod korytem z ostatnich kroków to brzeg, nie
łacha); wyspy drzew jako równe kółka w kracie; czarne kreski każdego strumyka; surowa wysokość nad ciekiem i surowa
„wielkość cieku” dawały torfowiska i łęgi o schodkowych brzegach (wygładzone rastry); słabe, szerokie pasmo wilgoci
wzdłuż strumyków dawało wszędzie plamy zarośli we wzór maskujący (pasmo wąskie i pełne, tylko przy części strumyków).

Czas (Node, jeden wątek): 1024 × 1024 (20 km) ~2,3 s, 2048 × 2048 (40 km) ~6,3 s (symulacja rzeki 2,7 s, spływ 1,3 s,
barwy 1,2 s); w demie liczy worker. Nie mierzone na słabszym sprzęcie.

Różnice wobec wzorca (stan prototypu): las bez faktury koron (miękkie plamy — teksel 20 m), brzegi torfowisk za
gładkie i bez zielonej otoczki przejścia, dolina rzeki zbyt jednolicie zielona („malowana”), brak małych krętych
strumieni z własnymi zakolami, starorzecza tylko jako ciemne łuki.

Nie zrobione (kolejne kroki): połączenie z planetą (biom, kierunek i wielkość rzeki, brzeg morza z danych miejsca),
pozostałe biomy (pustynia, góry, wybrzeże, step), miasto na mapie, materiał TSL i widok w grze (celownik ostrzału,
mapa desantu), drobniejszy teksel albo tekstury detalu, ślady ostrzału.

Narzędzia: demo `dema/mapa-terenu.html` (`?ziarno=`, `?roz=1024|2048`, `?km=`, `?rzeka=`; przeciąganie, kółko,
„Losuj miejsce”), PNG bez przeglądarki `node scripts/mapa-terenu-png.mjs --ziarno 7 --roz 2048 --km 40 --out …`,
testy `node --test tests/planetGenTerrainMap.test.mjs`.

Życzenie użytkownika z tej samej rozmowy (nie zrobione): tryb „ultra” — planeta bardziej szczegółowa z daleka
(większa mapa planety i drobniejsza siatka spływu; koszt: pamięć i czas wypieku).

### 10.14. Mapa terenu: style rzek, wpływ morza, palety roślinności (2026-11-11, prototyp)

Powód: użytkownik przysłał sześć nowych wzorców rzek (wielka rzeka niosąca muł z wyspami i jeziorami w dolinie, rzeka
roztokowa na żwirze, delta z kanałami pływowymi i smugami osadu w morzu, meandry ze starorzeczami, delta typu „ptasia
stopa”, ujście wielkiej rzeki w barwach umownych) i napisał: „masz też wpływ od morza, możesz też szaleć z kolorami
roślinności — czerwień, why not? Drzewa są nie tylko zielone”.

`generateTerrainMap` dostał parametry `river` (`TERRAIN_RIVERS`) i `veg` (`TERRAIN_VEGETATION`):

- **meandry** — jak w § 10.13 (symulacja wędrówki koryta).
- **wielka** — szerokie, łagodne koryto (oś doliny z kołysaniem), rozszerzenia z wyspami-soczewkami, boczne ramiona
  odchodzące od koryta i wracające, dolina zalewowa jako pas wokół koryta z „wiekiem” rosnącym od brzegu (łuki dawnych
  koryt równoległe do rzeki), jeziora niosące muł. Symulacja meandrów dawała tu węża o równych pętlach — odrzucona.
- **roztoki** — żwirowe łożysko o zmiennej szerokości i nierównym brzegu; plecionka koryt = linie zera trzech szumów
  rozciągniętych wzdłuż spływu (łachy-soczewki), nurt główny, zarośnięte stare łachy, terasa wokół.
- **delta** — morze w mapie: brzeg w poprzek spływu z zatokami, rzeka kończy się w wierzchołku delty i rozdziela na
  ramiona (`growDistributaries`), których szerokość rośnie ku morzu (lejki pływowe; siła z ziarna), wały ujściowe
  wysunięte w morze, potoki pływowe ze spływu wody po nizinie, namorzyny / trzcinowiska / błota, w morzu głębia →
  szelf → smugi osadu z ujść ramion (dwa rozmycia czytane z przesunięciem: wiry, znoszenie wzdłuż brzegu).
- **roślinność**: `tajga`, `tropik`, `czerwona`, `purpura`, `zlota` — ten sam krajobraz w innych barwach, z kępami
  drugiego gatunku drzew (`accent`); udział torfowisk zależy od palety (`VEG_FEN`).

Błędy po drodze: potoki pływowe z każdego strumyka niziny (gęsty „system korzeni”) i smuga osadu ze wszystkich
potoków (równy pas wzdłuż brzegu — źródła tylko w ujściach ramion); wały ujściowe długie jak palce; cienkie potoki
rysowane wprost po ścieżce spływu (zygzak po ośmiu kierunkach — położenie uśrednione z kilku komórek w dół cieku,
ciemna barwa); jasny brzeg wąskich ramion jak krawężnik; współrzędne „wzdłuż / w poprzek” liczone od najbliższego
węzła osi skaczą między węzłami o ~odległość × kąt załamania — przy węzłach co pół szerokości koryta wyspy i jeziora
wielkiej rzeki były pocięte prostymi krawędziami, a brzeg koryta z kół wyglądał jak sznur korali (węzły co ⅛
szerokości, brzeg także z punktów pośrednich); jeziora w każdym obniżeniu między łukami (przerywane kreski jak
ścieg); kępy drugiego gatunku gęste i nasycone (konfetti).

Czas (Node, 2048 × 2048): 4–8 s w spokojnym przebiegu, 9–14 s w przebiegu przy obciążonej maszynie; 1024 × 1024:
1,5–3 s. Wzorce oceniane tym razem tylko wzrokowo (bez kwantyzacji palety).

Znane wady: potoki pływowe i strumienie wysoczyzny nadal kanciaste; wyspy wielkiej rzeki miewają ostre, ścięte końce;
ramiona delty kończą się zaokrąglonymi „czubkami” z ciemną obwódką; brzeg morza dość prosty (bez lagun, mierzei,
wysp barierowych); nurt rzeki roztokowej zbyt prosty i równy; brak chmur, fal i przyboju na morzu.

Demo: `dema/mapa-terenu.html` — listy „rzeka” i „roślinność” (`?rzeka=`, `?ros=`), domyślnie delta + tropik.

### 10.15. Tajga dopracowana, mapa terenu połączona z planetą (2026-11-11, prototyp, demo)

Polecenie użytkownika: „dokończ tajgę i połącz z planetą”.

**Tajga** (`planetGenTerrainMap.js`): linie cieków z wygładzonego rastra pokrycia (`streamCov`) zamiast czarnych
kresek po ścieżce spływu; brzeg torfowisk z szumem i zielonym pasem zarośli (bez pasa przy wyspach drzew); granica
lasu łęgowego z szumem; faktura lasu z szumu wysokości koron (kępy + ziarno, tylko dla koron powyżej 6 m) —
cieniowanie od słońca daje nierówny las zamiast płaskiej plamy; paleta doliny odrobinę mniej nasycona.

**Złącze** (`planetGenPlace.js`, czysty JS): planeta zostawia na CPU dane miejsca, mapa terenu dostaje z nich opcje.

- Wypiek: przejście `drain:<rodzaj>` zwraca teraz cztery kanały (wysokość, opad, temperatura, wilgotność — cel
  RGBA32F zamiast RG32F; ten sam jeden odczyt na układ). W `baked.drainage` zostają: `heightM` (Int16, metry),
  `temp`, `moist` (Uint8). Koszt: 16 B zamiast 8 B na komórkę celu przejścia, 4 B na komórkę na CPU.
- `describePlace(baked, kierunek)`:
  - punkt w morzu przy brzegu → najbliższy ląd; otwarte morze → odmowa;
  - największa rzeka w promieniu 14 km → mapa staje nad nią;
  - bieg w dół rzeki po odbiorcach: kierunek spływu z pierwszych pięciu kroków (`flowAngle`; mapa: x — wschód,
    y — południe) i droga do morza (do 60 km);
  - styl: morze bliżej niż 20 km rzeką → `delta` (40 km, koryto 220–700 m); góry albo rzeźba okolicy ponad 1500 m →
    `roztoki` (16 km); przepływ ≥ 1500 → `wielka` (40 km, 600–1400 m); inaczej `meandry` (30 km; 40 km przy korycie
    ponad 220 m); bez rzeki — mała rzeka 60 m na mapie 20 km. Szerokość koryta 38 · przepływ^0,33 [m];
  - biom z klimatu (progi jak barwy lądu planety): lód i śnieg, góry, tundra, pustynia, step, las; przepis mapy ma
    dziś tylko las (`supported`);
  - roślinność: chłodno — `tajga`, ciepło (T > 0,62) — `tropik`, planeta o rdzawej roślinności — `czerwona`; odcień
    palety w połowie ku barwie lasu planety w tym klimacie (`vegTint`);
  - ziarno mapy = (ziarno planety, komórka) — to samo miejsce daje tę samą mapę.
- `generateTerrainMap` dostał `flowAngle` (oś doliny obrócona w zadanym kierunku; przy delcie morze po tej stronie)
  i `vegTint` (mnożniki barw palety roślinności; układ mapy bez zmian — pilnuje test).

**Demo** (`dema/planeta-zblizenie.html?styl=terran`): dwuklik na lądzie (widok z góry i orbitalny) otwiera panel
z mapą terenu miejsca; mapa liczy się w workerze (1024 × 1024, `?teren=2048`), pod mapą opis miejsca (biom, rzeka,
bok mapy, szerokość geograficzna, wysokość).

Sprawdzone na planecie dema (headless, prawdziwy dwuklik, konsola bez błędów):

| Miejsce | Wynik |
|---|---|
| ujście największej rzeki | delta, koryto 700 m, mapa 40 km, tropik z odcieniem planety, przepływ 9194, morze 17 km rzeką |
| największa rzeka w głębi lądu | wielka rzeka, koryto 772 m, mapa 40 km |
| mała rzeka | meandry, koryto 192 m, tajga, mapa 30 km |
| najwyższe góry | biom „lód i śnieg” — bez przepisu, pokazana mapa lasu z dopiskiem |
| otwarte morze | odmowa („wskaż ląd”) |

Czas mapy w panelu (1024 × 1024, worker): 1,9–3,2 s; opis miejsca — poniżej milisekundy.

Błąd po drodze: pierwsze przypisanie „paleta planety → paleta mapy” (planeta oliwkowa → mapa `zlota`) dało mapę
złotobrązową przy planecie oliwkowozielonej; zastąpione układem palety z klimatu i odcieniem ku barwie planety.

Czego złącze nie robi: mapa nie odtwarza kształtu brzegu morza ani biegu rzeki z planety (zgadza się styl, wielkość,
kierunek i strona morza); biomy inne niż las nie mają przepisu; na mapie nie ma miasta; planeta nie pokazuje, gdzie
leży otwarta mapa (brak znacznika); mapa nie jest jeszcze rysowana jako teren pod kamerą gry.

### 10.16. Planeta z daleka: krajobraz jak na mapie terenu, tryb ultra (2026-11-11, demo)

Powód: po pokazaniu mapy terenu w panelu obok planety użytkownik napisał: „po to robimy to takie szczegółowe, żeby
CAŁA PLANETA była taka szczegółowa”, „czyli de facto to ten tryb ultra”, a na propozycję zaczęcia od głębokiego
zbliżenia: „zacznijmy od ulepszenia oddalonej planety. Ją potrzebuję bardziej szczegółową i zbliżoną do map terenów”.

Stan przed (seria zbliżeń jednego miejsca, widok z góry): ląd gładki, oliwkowy, mało zróżnicowany; rzadkie beżowe
kreski polan; rzeki jaskrawoniebieskie; wokół każdego lądu szara obwódka; mapa planety dema 2048 × 1024 (na ekranie
5120 × 1440 tarcza planety ma ~0,7 teksela na piksel, a okno pod kamerą 0,27–0,53).

Zrobione:

- **Barwy z palet mapy terenu** (`terrainLandscape`, `TERRAIN_WATER`): torfowiska, łąki doliny zalewowej, woda, muł
  i piasek planety to te same barwy co na mapie miejsca; zestaw chłodny (tajga) i ciepły (las równikowy) mieszane
  temperaturą, lekki odcień ku barwie lasu planety (stosunek^0,25, 0,8–1,25).
- **Mozaika pól w trzech skalach** zamiast rzadkich kresek: komórka szumu ~120, ~33 i ~9 km, dziedzina odkształcona
  szumem warstwy, obrys strzępiony drobnym szumem; gęstość z klimatu (płasko, wilgotno, chłodno — najwięcej) i krain
  (szum niskiej częstości). Warstwa nierozdzielona przez teksel celu wchodzi średnią.
- **Woda słodka**: ciemna w lesie, mętna w wielkich rzekach (muł w kanale z pola w pikselu wody), mleczny błękit
  w górach. Pas zalewowy wielkich rzek widoczny także z daleka (gaśnie ze stosunkiem szerokości do teksela).
- **Smugi osadu w morzu** przy ujściach rzek: stempel w kanale A siatki spływu (siła i zasięg z przepływu, do ~10
  komórek siatki 2048 ≈ 180 km), w polu próbka przesunięta szumem, morze spłycone tak, żeby dno prześwitywało
  w zadanym stopniu, dno w barwie mułu.
- **Brzeg**: plaża ~1 km z pokryciem zamiast pasa dwóch tekseli; przybój z daleka 0,08 zamiast 0,45 i tylko przy
  opadającym dnie.
- **Tryb ultra** w demie planety: mapa 4096 × 2048, siatka rzek 4096, okno 6144 × 3072.

Liczby (planeta dema, ultra): wypiek planety 1,5–1,7 s, z tego spływ na CPU 1,0–1,1 s (siatka 4096 × 2048,
2,1 mln komórek lądu) i próba 0,13 s; dwa miejsca okna 6144 × 3072 — 768 MB. Koszt klatki nie był mierzony ponownie
(w materiałach zmienił się tylko przybój); czas GPU wypieku okna 6144 × 3072 nie był mierzony.

Błędy po drodze: torfowiska z jednego progu szumu o gasnących oktawach — wielkie gładkie plamy (naklejki); po
przejściu na warstwy z małym udziałem pola — okrągłe kropki (konfetti) → odkształcenie dziedziny i większy udział;
odcień ku barwie lasu planety pierwiastkiem stosunku zrobił z torfowisk pomarańcz → stosunek^0,25; smuga osadu jako
liniowe spłycenie do 4 m — półka o ostrym brzegu wyniesiona detalem nad wodę (blady ląd z niebieskimi dziurami)
→ głębokość z widoczności dna; barwa mułu na wyspach szelfu (leżą po stronie morza) → tylko pod wodą; funkcja `log`
nieimportowana z TSL (jest `log2`).

Znane wady: smuga osadu ma jeszcze zbyt okrągły obrys; mozaika pól w ciepłych lasach jest gęsta i dość równa (do
oceny użytkownika); pasy wilgotności wzdłuż strumieni z daleka miejscami wychodzą kreskowane; udział pola warstw
(`fenMean`) jest z oszacowania odchylenia szumu, nie z pomiaru — jasność krainy między poziomami może się nieco
różnić; palety roślinności planety (oliwkowa, zielona…) bez zmian; zakola wielkiej rzeki nadal ostre („zęby”).

Narzędzia: seria zbliżeń `.tmp/planeta-zblizenie/seria.mjs` dostała cel `tajga` (chłodny wilgotny las w głębi lądu)
i wypisuje czasy wypieku; testy — `tests/planetGenDrainage.test.mjs` (smugi osadu, barwy wspólne z mapą terenu).

### 10.17. Planety przygotowane: mapy jako pliki, planeta 8192 × 4096 (2026-11-11, demo)

Decyzja użytkownika po rozmowie o Star Citizen: na pierwsze przejście gry przygotowujemy zestaw planet („gracz,
grając po raz pierwszy, nie wie, jakie są planety”), tryb „sandbox” z generowaniem przyjdzie później z ostrzeżeniem
o czekaniu. Planety przygotowane mają być plikami map: „to jest pewniak”. Polecenie: „jedziemy z mapami. Rób,
planeta ultra”.

Dlaczego pliki, a nie przepis liczony u gracza: każdy gracz widzi dokładnie tę samą planetę (różne karty i sterowniki
mogą dać minimalnie inne wysokości, a na płaskim terenie to zmienia bieg rzeki — miejsce postawione ręcznie przy
ujściu mogłoby stać obok rzeki; różnicy między kartami nie mierzyliśmy, mamy jedną maszynę), to, co sprawdzone,
trafia do gracza, i nie ma czekania.

Zrobione:

- `src/3d/planetGen/planetGenFiles.js` — zapis wypieczonej planety do plików i wczytanie (format w nagłówku pliku
  i w regule obszaru), `PlanetGenBaker.importPlanet` — wynik o kształcie `bakeSystem` z map z dysku; dwa przejścia
  przepisania w `planetGenBake.tsl.js` (`copy8`, `copyH`).
- `scripts/webgpu/planeta-wypal.mjs` — piecze planetę w demie (domyślnie mapa 8192 × 4096, siatka rzek 4096)
  i ściąga pliki na dysk; demo planety: `?plik=<nazwa>`, `?mapa=8192`.

Planeta bohater dema (terran, ziarno 21), mapa 8192 × 4096:

| Plik | Rozmiar |
|---|---|
| day.webp (dzień, jakość 0,95) | 6,90 MB |
| day.a.png (lód morski) | 5,78 MB |
| night.webp | 0,03 MB |
| clouds.webp | 2,86 MB |
| mask.png | 11,55 MB |
| height.i16.bin (wysokość) | 25,98 MB |
| drain.*.bin (rzeki i dane miejsc) | 12,15 MB |
| razem | 65,3 MB |

Czasy (headless, ta maszyna): wypiek na żywo 8192 — 1,8–2,7 s (spływ na CPU 1,1–1,8 s); zapis do plików
w przeglądarce 20–27 s (kodowanie obrazów); wczytanie z plików 1,3–1,4 s (pobranie i dekodowanie 0,7–0,8 s,
przepisanie na karcie 0,56–0,66 s).

Zgodność z wypiekiem na żywo (ten sam kadr z orbity, sama mapa planety, 1600 × 900): średnia różnica 0,06–0,21
na 255, największa 19, żaden piksel ponad 8 w jasności — ślad stratnej kompresji mapy dnia. Kadry rysowane przez
okno pod kamerą są identyczne co do bitu albo różnią się o 1–2 (okno liczy się tak samo w obu przypadkach).

Błąd po drodze: pliki z rozszerzeniem `.gz` serwer deweloperski podaje z `Content-Encoding: gzip`, więc przeglądarka
rozpakowywała je sama, a moduł próbował drugi raz („Failed to fetch”, demo nie wstawało) → rozszerzenie `.bin`
i rozpoznawanie gzipa po pierwszych bajtach.

Czego nie ma / nie sprawdzono: pamięć karty przy mapie 8192 nie była mierzona (z rozmiarów celów: mapy planety
~0,9 GB z mipmapami, do tego cel pola 536 MB na czas wczytania); słabsze presety powinny dostać pomniejszoną mapę
z tego samego pliku — nie zrobione; wybór miejsca na pliki w wydaniu (repozytorium / LFS / osobna paczka) — do
decyzji, dziś `.tmp/planety/`; narzędzie wypala jedną planetę naraz (bez listy planet kampanii); olbrzymy gazowe
nie mają zapisu do plików; pipeline'y przepisania powstają synchronicznie przy pierwszym wczytaniu.

### 10.18. Płynne zbliżenie, etap 1: głębokie poziomy okna pod kamerą (2026-11-11, demo)

Polecenie użytkownika: „teraz płynne zbliżenie” (planeta ma sama wyostrzać się do skali mapy terenu, bez panelu).

Stan przed (ta sama tajga, kadr ~30 km, poziom 8): rozmyta rzeka o miękkich brzegach, załamania na łączeniach
łuków, pas rzeki obcięty prostą krawędzią, „namioty” na ostrych zakrętach, kilka płaskich plam torfowisk, las bez
faktury, żadnego światła od pokrycia terenu.

Zrobione (wszystko w grafach wypieku — bez zmian w materiałach rysowanych co klatkę):

- **Rzeka**: ostry brzeg z bliska (średnia szerokość bez zmian), obwiednia wychylenia zakola (gładkie łączenia),
  ograniczenie wychylenia promieniem łuku i kątem zakrętu, łagodniejsze zakola (`RIVER_MEANDER` 0,7 → 0,5),
  szerokość i muł płynnie wzdłuż odcinka głównego dawcy, sierpy łach o ostrym brzegu, sąsiedztwo 7 × 7.
- **Pola torfowisk**: dwie drobne warstwy (komórka ~2,5 km i ~0,7 km), pas zarośli wokół pól, wyspy drzew.
- **Las**: faktura koron (komórki ~210, ~107, ~53 m), odcień drzewostanu z komórki ~2,3 km.
- **Światło od pokrycia**: wysokość koron w alfie mapy dnia na lądzie → graf rzeźby dodaje ją do wysokości;
  skraj lasu i wyspy drzew rzucają cień, korony mają relief.
- **Poziomy okna do 10** w demie (`?poziom=`), narzędzie serii zrzutów czeka na kaskadę wypieków.

Koszt: wypiek okna 4096 × 2048 na GPU 41,5 ms (pole 20,9, dzień 20,3; przed zmianami tego dnia 19,2 ms) — robiony
w pasach przez kilka klatek, więc pojedyncza klatka podczas wypieku okna jest cięższa mniej więcej dwukrotnie niż
dotąd; okno 6144 × 3072 to z proporcji ok. 93 ms (niemierzone). Koszt klatki bez wypieku bez zmian (materiały nie
były ruszane). Pliki planety przygotowanej po ponownym wypaleniu: 69,6 MB (alfa mapy dnia niesie teraz korony:
10,1 MB zamiast 5,8).

Błędy po drodze: wyspy drzew jako równe czarne kółka („dziurkacz”) → promień z haszu, obrys z szumu, rzadziej;
dopływ malował ciemną wodę na mętnej rzece głównej → muł ważony pokryciem; prostokątne wycięcie pasa rzeki
brane kolejno za granicę sąsiedztwa komórek (7 × 7 nie pomogło), za schodek szerokości na łączeniu (nie) i za
fałszywą odległość daleko od koryta (poprawka `nearK` została, ale to też nie to) — przyczyną było wychylenie
zakola większe niż promień ciasnego łuku (punkt najbliższy łukowi przeskakuje między jego ramionami wzdłuż prostej);
zmienna `qx` zadeklarowana drugi raz w `riverNet` (demo nie wstawało — narzędzie zrzutów czekało 10 minut).

Czego brakuje do wyglądu mapy terenu (uczciwie — to dopiero pierwszy etap):

- nie ma strumieni w skali kilometra (planeta ma rzeki z komórek 8,5–17 km) — potrzebny spływ regionu pod kamerą,
  zgodny z rzekami planety;
- zakola to nadal fala na łuku, nie symulacja wędrówki koryta — bez starorzeczy i odcięć, a kilka ostrych „zębów”
  zostało;
- ujście rzeki i wybrzeże z bliska wyglądają źle: brzeg z szumu jest postrzępiony, piana obrysowuje każdy ząbek,
  smuga osadu zalewa cały kadr mleczną barwą;
- wnętrze pól jest dość płaskie (bez pasm i oczek), wyspy drzew to wciąż plamy;
- poziom okna zależy od ułożenia kadru (ten sam kadr 30 km: poziom 8 w tajdze, 10 przy ujściu) — przy poziomie 8
  obraz jest ~2 razy za mało gęsty;
- tylko las ma tę szczegółowość; pustynia, step, tundra i góry z bliska zostają jak były.

### 10.19. Płynne zbliżenie, etap 2: strumienie regionu (2026-11-11, demo)

Wybór użytkownika po etapie 1: „Strumienie regionu”.

Problem: siatka spływu planety ma komórki 8,5–17 km, więc w kadrze ~30 km jest na niej jedna rzeka. Mapa terenu ma
cieki co 1–2 km.

Zrobione (`planetGenRegion.js`, `planetGenRegion.worker.js`, zmiany w `riverNet` / `earthField` i w wypiekaczu):

- Dla obszaru pod kamerą liczy się druga siatka spływu: 1024 × 1024 komórek po ~0,53 km (teksel mapy planety / 2^k),
  w układzie ściany okna, z początkiem na stałej kracie co 64 komórki.
- Wejście: pole planety w oknie regionu z karty (wysokość z wyciętymi dolinami rzek + woda słodka). Morze, rzeki
  i jeziora planety oraz pierścień brzegu regionu to ujścia — strumienie spływają do rzek planety i tam się kończą.
- Spływ liczy worker (`computeDrainage` w trybie mapy lokalnej, szum trasowania 20 m), wynik idzie jako tekstura
  do grafu pola; okno pod kamerą piecze się wtedy od nowa.
- Rysunek: to samo `riverNet` co rzeki planety, w skali komórek regionu — cienkie cieki (od ~17 m szerokości,
  z daleka linia ~1,3 teksela z pokryciem), małe zakola, płytkie doliny (widoczne w rzeźbie), pasy wilgotności przy
  ciekach; bieg odkształcony długimi falami (bez tego cieki szły prostymi odcinkami po osiach siatki), przy rzece
  planety odkształcenie gaśnie.
- Strumienie pojawiają się od poziomu okna, które mieści się w regionie (okno 6144 × 3072: od poziomu 7), najpierw
  tylko większe cieki (próg widoczności rośnie z tekselem), głębiej cała sieć.

Liczby (headless, ta maszyna): region gotowy 0,64–0,81 s po zejściu okna na głęboki poziom, z tego spływ na CPU
(worker) 0,32–0,45 s; odczyt pola 1024 × 1024 z karty — reszta. Koszt wypieku okna z drugą siatką NIE był mierzony
(drugie przejście pętli 7 × 7 w grafie pola — wypiek pola będzie wyraźnie droższy niż 20,9 ms z etapu 1).

Sprawdzone: tajga (kadry ~90 km i ~30 km) i ujście wielkiej rzeki przy morzu (kadr ~90 km) — sieć cieków wpada do
rzeki planety, konsola bez błędów; testy `tests/planetGenRegion.test.mjs` (plan regionu, ujścia, spływ do rzeki bez
przechodzenia na drugi brzeg, wpięcie).

Czego nie ma / wady:

- cieki w ciemnym lesie są ledwo widoczne (ciemna woda na ciemnym tle) — widać głównie dolinki; w torfowiskach
  czytelne;
- część małych cieków ma drobny zygzak (zakola o kilku półfalach na krótkim łuku);
- przesunięcie kamery poza region przelicza go od nowa (~0,7 s w tle) — przy brzegu regionu sieć może się wtedy
  nieco zmienić (zlewnie przecięte nową krawędzią); nie sprawdzałem tego na ruchu kamery, tylko na postojach;
- na planecie przygotowanej (z plików) strumienie liczą się u gracza — układ drobnych cieków może się różnić
  między kartami;
- zakola wielkiej rzeki, delta, wybrzeże i pozostałe biomy — bez zmian (§ 10.18).

### 10.20. Kształt brzegu przy zbliżaniu, palety roślinności na planecie (2026-11-11, demo)

Uwagi użytkownika (dwa zrzuty tego samego wybrzeża i plansze map terenu): „czemu jedna scena zmienia kształt na
przybliżeniu — oddalone »trzyma się«, przybliżone ma odstępy między wyspą a lądem?” oraz „co z różnymi kolorami?
Przypomnę, że miałeś różne wersje … Zapomniałeś?”.

**Brzeg.** Przyczyna: detal wybrzeża to szereg szumu o gain 0,62 przy lakunarności 2,03 (0,62 · 2,03 = 1,26 > 1),
z liczbą oktaw rosnącą z poziomem okna. Każda dołożona oktawa ma większe nachylenie niż poprzednia, więc przesuwa
brzeg o więcej niż własna długość fali: otwiera i zamyka cieśniny oraz przesmyki szerokie na kilka tekseli poziomu
wyżej, a w skali kilkudziesięciu kilometrów strzępi brzeg w konfetti zatoczek. To samo dotyczyło granic lasu i pól
(szumy `nMo`, `nD`, gain 0,6). Poprawka: OGON szeregu (`pgFbm(…, tail)`) — oktawy od 5. (wybrzeże) i od 3. (granice
pokrycia) gasną z gain 0,45 / 0,42. Sprawdzone na jednym kadrze przy ujściu rzeki z oknem poziomu 4 i 6
(`?poziom=`): przed poprawką poziom 6 miał wzdłuż brzegu zatoczki i laguny, których poziom 4 nie miał; po poprawce
brzeg jest tą samą linią na obu poziomach. Miejsca ze zrzutów użytkownika nie odtworzyłem (nie znam jego położenia) —
sprawdzony jest mechanizm, nie ten konkretny przesmyk. Skutek uboczny: wybrzeża planety są gładsze w skali poniżej
~50 km (mniej zatoczek i wysepek przybrzeżnych) — także na mapie planety 4096 / 8192.

Pierwszy miernik (klasa piksela morze / ląd z barwy zrzutu) był błędny: mylił torfowiska z morzem i pokazał 12%
zmian; po zaostrzeniu progu nie widział morza pod smugą osadu. Ocena została wzrokowa, na kadrach obok siebie.

**Barwy.** Palety (czerwona, purpura, złota, tropik, tajga) istniały tylko w generatorze mapy terenu; planeta miała
cztery własne zestawy roślinności, a demo pokazywało jedną planetę (oliwkową). Zrobione:

- zestawy roślinności planety `czerwona`, `purpurowa`, `zlota` z barwami wprost z palet mapy terenu, `zielona`
  przestawiona na barwy tajgi i lasu równikowego; planety z ziarna dostają nowe zestawy kosztem dawnego udziału
  rdzawej (8% → czerwona 3,5%, purpurowa 2,2%, złota 2,3%);
- `describePlanet({ …, vegetation })` i lista „roślinność” w demie (`?ros=`);
- kępy drugiego gatunku w lesie (barwa `accent` palety), w dwóch skalach;
- morze: turkusowa płycizna i jasne dno smugi osadu (mleczny turkus przy ujściach).

Czego nadal nie ma: style rzek z map terenu (ramiona delty, rzeka roztokowa z plecionką koryt, wielka rzeka
z wyspami) — planeta ma jeden model rzeki; to osobny etap. Pliki planety przygotowanej wypalone ponownie (zmienił
się brzeg i barwa płycizny).

### 10.21. Pustynie: wydmy jako rzeźba (2026-11-11, demo)

Polecenie użytkownika: „kolejny krok — pustynie”, z pięcioma wzorcami (pole wydm złożonych z płaskimi dnami
i mocnymi cieniami, struktura kolista w skalnej pustyni, ośnieżone grzbiety nad pomarańczową równiną, wydmy
podłużne i barchany widziane skośnie, Sahara z orbity).

Stan przed: pustynia była barwą z dwoma układami pasków (sinus) i płatami hamady — bez rzeźby; cieki regionu
rysowały w niej wodę z zielonymi pasami; planeta dema prawie nie ma pustyń (najsuchsze ciepłe miejsce: wilgotność
0,275 — step).

Zrobione:

- **Wydmy w polu wysokości** (`duneField`): megawydmy co 2,1–3,3 km o wysokości do 100 m, drobne wydmy co 0,42 km
  (8 m, płatami) — materiał liczy od nich światło i cień. Trzy ciągi grzbietów o stałych kierunkach, wagi z szumu
  (wydmy podłużne / sieci), profil niesymetryczny, grzbiety łamane szumem.
- **Barwy**: piasek mórz piasku pomarańczowy, grzbiety jaśniejsze, dna między wydmami blade; paski barwy usunięte.
- **Pustynia skalista**: płaskowyże z progami i żebra w polu (`hamadaMask`), wspólna maska z barwami.
- **Klimat w polu** (ta sama funkcja co w barwach): cieki regionu w pustyni suche — zostaje dolina w rzeźbie.
- Demo: `?wilg=`, `?temp=` (klimat planety) — do oglądania pustyń `?wilg=0.3&temp=0.15`.
- Przy okazji: wysokość „otoczki pól” nie wchodzi już do rzeźby poza klimatem lasu (na stepie dawała wytłoczone
  obrysy), grzbiety dna morza × 0,2 (było 0,45), smugi osadu małych rzek słabsze, płycizna morza nieco ciemniejsza.

Błędy po drodze: pierwsza wersja wyglądała jak paski tygrysa (połowa pola to szare dna, ciągi zbyt równe, profil
z sinusa bez linii grzbietu); wydmy miały barwę, ale nie rzeźbę — przyczynę wziąłem najpierw za wykluczenie przy
rzekach i górach (zawężenie nic nie dało), odczyt mapy rzeźby pokazał zakres 7–16 m na całym kadrze, a próba
z wyłączoną maską — że gasi je `landW` (ta pustynia leży na wąskim lądzie); drobne wydmy na całym polu wyglądały
jak sztruks → płaty i mniejsza wysokość; kadr przy słońcu 28° nad horyzontem był wybielony płową mgiełką suchej
planety (ocena przy 45°).

Pomiar rzeźby (okno poziomu 10, teksel 9 m, osiem bloków 4,6 km wzdłuż kadru, maska wyłączona na próbę): zakres
wysokości 58–94 m, średni spadek 3,2–6,1%. Koszt wypieku okna z klimatem i wydmami w polu nie był mierzony.

Czego brakuje względem wzorców: kontrast i nasycenie są niższe niż na zdjęciach (cień wydm krótki przy słońcu
45°, mgiełka); nie ma barchanów ani wydm gwiaździstych jako osobnego kształtu; nie ma struktur kolistych, kraterów,
solnisk ani śniegu na grzbietach w pustyni; rzeźba skalna jest rzadka — duże połacie pustyni poza morzami piasku
są płaskie i puste; w części płytkich mórz gęste ławice przy wyspach wyglądają plamiście (istniały wcześniej,
po rozjaśnieniu płycizny są bardziej widoczne — przyciemniona, nie usunięte).

### 10.22. Chmury: zbiorowiska zamiast „piany”, rodzaje, wieże z długim cieniem (2026-11-11, demo)

Uwagi użytkownika (trzy zdjęcia: chmury z dużej wysokości, plansza rodzajów chmur, wieże burzowe nad rzeką przy
niskim słońcu): „widzę, że w realu tworzą nieregularne większe zbiorowiska, u nas dużo pojedynczych, przez co na
oddaleniu wygląda jak piana”, „brakuje nam rodzajów”, „niektóre chmury są wysokie i rzucają duży cień”; w trakcie
pracy: „widzę też jakiś szum w zbiorze chmur” (zrzut litej ławy z ziarnem i ciemnymi trójkątnymi plamami).

Stan przed (bryła chmur, § 10.8): próg kłębów = 0,71 − 0,43 · pokrycie + wysokość · 0,27…0,52 — przy każdym
pokryciu równy posiew kłębów jednej wielkości (z daleka pole białych kropek), jeden rodzaj chmury, światło z dwóch
próbek ku słońcu (0,16 i 1,1 grubości powłoki) — bez długich cieni.

Zrobione (`planetGenCloudVolume.tsl.js`; mapa chmur, pogoda i pliki planet bez zmian):

- **Zbiorowiska.** Masa = pokrycie + (szum skupisk − mediana) · 2; próg podstawy = 1,12 − 1,2 · masa. Przy tym samym
  pokryciu część pola jest lita, część pusta, osobne kłęby zostają tylko na obrzeżu masy.
- **Rodzaje** z pola niskiej częstości (płaty ~1000 km, w tropikach przesunięte ku konwekcji): ława warstwowa
  (stratus / stratocumulus — niska, z kopułkami komórek), chmury kłębiaste (kopuły do 60–90% powłoki), wieże burzowe
  (cumulonimbus — trzon do stropu, kowadło). Dwie warstwy cienkie liczone raz na piksel: wysoka (cirrus — smugi
  wzdłuż równoleżników, przy dużej ilości welon) i średnia (altocumulus — płaty drobnych komórek na obrzeżach
  układów, przy dużej ilości gładsza ława).
- **Światło i cień.** Cztery dalekie próbki ku słońcu aż do stropu powłoki (masa i wieże) — wieża cieniuje niższe
  chmury; cień na gruncie z tego samego kształtu na trzech wysokościach (ława, kopuły, wieże).
- **Szczegół poniżej piksela** wchodzi średnią gęstością (dla bardzo dalekich widoków), z bliska brzegi kłębów
  ostrzejsze; próbki marszu gęstsze ku podstawie powłoki, najmniej 20 (było 16).

Błędy po drodze (każdy widoczny na zrzutach serii `chm1…chm10` w `.tmp/planeta-zblizenie/`):

- „szczeliny” ławy z kanału Worleya (odległość do najbliższego punktu) dały ciemne trójkątne plamy w WĘZŁACH komórek,
  nie sieć szczelin — zastąpione kopułkami w progu;
- dalekie próbki światła przesuwane szumem piksela → ziarno w litej chmurze (zgłoszenie użytkownika) — odstępy stałe;
- warstwa średnia nad całym układem chmur zasłoniła rzeźbę masy rozmytą bielą; cirrus z progiem rosnącym z ilością —
  cienkie „żyłki”; za mały wzór cirrusa — z daleka „rysy” po całym oceanie;
- drobny szczegół 3D (osobna próbka o wyższej częstości w progu) — ziarno; ten sam szczegół czytany w kolumnie przy
  cienkich chmurach — dziury na wylot; ostatecznie kopułki z próbki w skali kłębu, kolumnowa tylko erozja brzegów;
- nachylenie progu 0,8 — pojedynczy kłąb grubości kilku km, z bliska rozmyty i półprzezroczysty (0,5);
- cień własny głębszych próbek liczony od wysokości pierwszej trafionej próbki — cienkie obrysy wzdłuż brzegów
  (wysokość skacze między pikselami); liczony z grubości optycznej przebytej po promieniu widzenia;
- szum „przeplatanych gradientów” zamiast białego w przesunięciu startu marszu — widoczny raster w półprzezroczystych
  miejscach (wrócił biały szum piksela).

Koszt (czas GPU całej klatki, 1600 × 900, widok orbitalny, ten sam kadr przy brzegu układu chmur; stara wersja
mierzona z kopii roboczej HEAD): 2,2 R — 1,27 → 1,65 ms; 1,3 R — 0,87 → 1,17 ms; 1,1 R — 0,96 → 1,17…1,20 ms.
Pierwsza wersja (dalekie próbki światła w każdej gęstej próbce marszu) miała 3,08 ms przy 2,2 R. W 5120 × 1440 nie
mierzone. WGSL bryły ~65 tys. znaków (było < 30 tys.).

Czego brakuje: chmury płaskie (widok z góry dema, dalsze planety) mają dawny wygląd; warstwy cienkie nie rzucają
cienia na grunt i nie są cieniowane przez wieże; przy bardzo niskim słońcu cień wieży jest próbkowany w czterech
punktach (może się rwać); z najbliższej odległości (1,1 R) kłęby są miękkie — tekstura szumu 64³ to ~4 km na
teksel — i zostaje lekkie ziarno; rodzaj chmur nie wynika z klimatu mapy (poza tropikami), nie ma osobnej chmury
deszczowej; styl „pokład” (planeta toksyczna) nie był oglądany — demo nie pokazuje takiej planety w widoku orbitalnym.

### 10.23. Chmury: bryła także w widoku z góry, światło raz na piksel, drobny szczegół z bliska (2026-11-12, demo)

Po § 10.22 użytkownik wybrał „Tak, przenieś” (nowe chmury także do widoku z góry). Widok z góry rysował chmury płaską
maską z mapy pokrycia (dawny wygląd, inny układ chmur niż bryła w widoku orbitalnym).

Stan po przełączeniu samej flagi (`?bryla=1`): z daleka dobrze, z bliska (kadr 600 i 180 km) gładkie „woskowe” bryły
bez drobnej faktury i wyraźne ziarno — widok z góry schodzi znacznie bliżej niż orbitalny, a szum kłębów ma ~4 km na
teksel.

Zrobione:

- **Drobny szczegół z bliska**: trzy oktawy szumu kłębów w progu (kłębki ~22, ~5, ~1,3 km), wchodzące z rozmiarem
  piksela, czytane w kolumnie; próbki tylko przy powierzchni chmury.
- **Światło raz na piksel na wierzchu chmury** (punkt wyznaczony z rampy progu): dwie bliskie próbki z drobnym
  szczegółem + dalekie do stropu; głębsze próbki ciemnieją z drogą przebytą w chmurze.
- **Gęstość = średnia z kroku marszu** (całka rampy progu), przesunięcie startu marszu częściowe (0,6).
- Demo: bryła domyślnie w obu widokach; `?bryla=0` — płaska maska.

Błędy po drodze: pierwsze amplitudy drobnych oktaw (0,10 / 0,06 / 0,035 odchyleń szumu) nie przebijały rampy progu —
chmura dalej gładka (teraz 0,26 / 0,11 / 0,04, jak w szeregu fraktalnym); ziarno przypisałem najpierw próbkowaniu
rampy gęstości — średnia z kroku go nie usunęła; próba bez przesunięcia startu pokazała pasy i plamy o ostrych
brzegach, czyli źródłem było ŚWIATŁO liczone w miejscu każdej próbki (i dalekie próbki uruchamiane w różnych krokach
u sąsiednich pikseli).

Koszt (czas GPU całej klatki, 1600 × 900, ten sam kadr przy brzegu układu chmur):

| Widok | chmury płaskie | bryła § 10.22 | bryła teraz |
|---|---|---|---|
| z góry, zoom 0,06 / 0,3 / 1,2 / 4 | 0,62 / 0,73 / 0,67 / 0,76 ms | (pierwsza próba) 1,47 / 1,39 / 1,19 / 1,21 | 1,52 / 1,48 / 1,24 / 1,30 ms |
| orbitalny, 2,2 R / 1,3 R / 1,1 R | — | 1,65 / 1,17 / 1,20 ms | 1,75 / 1,32 / 1,34 ms |

Stara bryła (przed § 10.22) w widoku orbitalnym: 1,27 / 0,87 / 0,96 ms. W 5120 × 1440 nie mierzone.

Czego brakuje: chmury płaskie (dalsze planety, `?bryla=0`) mają dawny wygląd i inny układ chmur; na granicach cienia
zostaje lekkie ziarno; przy kadrze poniżej ~100 km chmura wypełnia ekran miękką bielą (szczegół kończy się na ~1,3 km);
cień chmur na gruncie nie ma drobnego szczegółu (miękki).

### 10.24. Chmury burzowe z piorunami (2026-11-12, demo)

Polecenie użytkownika: „teraz dodaj chmury burzowe z piorunami”.

Zrobione:

- **Układy burzowe** (`planetGenStorms.js`, czysty JS): 2–4 na planecie z chmurami ziemskimi (pokład: 1–3, pył: 0),
  z ziarna planety — kierunek środka, promień tarczy 0,075–0,14 rad (~400–800 km), aktywność błysków. To jawne
  obiekty, nie skutek szumu: program zna ich położenie (kadr dema; później strefa rozgrywki, dźwięk grzmotu).
  Wiatr pasa szerokości przenosi burzę razem z jej chmurami.
- **Chmura burzowa** w bryle: w tarczy burzy (brzeg nieregularny z szumu rodzaju chmur) pokrycie niezależne od mapy,
  niestabilność = 1 (wieże), kowadło jako gruba płyta w pasie ~0,5–0,82 wysokości powłoki z kopułami najmocniejszych
  wież ponad nim, chmura gęstsza optycznie i stalowa poniżej kowadła; wokół układu (1,7 promienia) tarcza chmur
  pierzastych. Cień burzy na gruncie z tych samych układów.
- **Pioruny**: błyski jako funkcja (ziarno, czas) — dwa strumienie na burzę, okno 0,4 s, 1–3 wyładowania gasnące
  w ~30 ms; do sześciu naraz w uniformach bryły. Światło WEWNĄTRZ chmury (poświata ~0,014 R + jądro), bez cienia,
  także po nocnej stronie; jaśniej w szczelinach, ciemniej na kopułach wysoko nad błyskiem; jasność ponad progiem
  bloomu.
- Demo: pierwsza burza planety przeniesiona ~0,13 rad od miejsca-bohatera (widać od razu; `?burza=0` — zostaje tam,
  gdzie wyszła z ziarna), przycisk „Burza” (kadr na następną burzę, słońce nisko).

Błędy po drodze: pierwsza wersja kowadła (obniżony próg tylko pod stropem powłoki) dawała cienką, półprzezroczystą,
ziarnistą płytę — płyta gruba, a ponad nią próg rośnie; błysk bez zależności od budowy chmury był gładką plamą „jak
lampa” (tłumienie z wysokością nad błyskiem, szczeliny jaśniejsze); w zrzutach serii błysku nie było widać —
najpierw narzędzie wybierało chwilę najjaśniejszą na całej planecie (błysk w innej burzy), potem okazało się, że
zegar dema biegnie w czasie rzeczywistym i błysk gasł przed zrzutem (`stormPace = 0`).

Koszt (czas GPU całej klatki, 1600 × 900): widok orbitalny na burzę 1,19–1,20 ms (kadr startowy i 1,25 R), widok
z góry 1,30 ms (zoom 0,5) i 1,85 ms (zoom 1,6, kadr wypełniony burzą — gęsta chmura w każdym pikselu). Liczenie
błysków na CPU: kilkanaście haszy na klatkę (nie mierzone osobno). W 5120 × 1440 nie mierzone.

Czego brakuje: nie ma widocznych kanałów wyładowań (tylko rozbłyski w chmurze — tak widać burzę z orbity), błysk nie
oświetla gruntu ani sąsiednich chmur poza swoją poświatą, nie ma deszczu ani ciemnej podstawy widocznej z boku,
burze nie powstają i nie zanikają (stała lista), chmury płaskie (`?bryla=0`, dalsze planety) burz nie pokazują,
w półprzezroczystych częściach kowadła zostaje ziarno; styl „pokład” nie był oglądany.

### 10.25. Ostrość planety: okno z piksela ekranu, stos okien (2026-11-25, demo)

Uwaga użytkownika po propozycji „najpierw miasto do ostrzału”: „co nam po mieście, skoro nadal planeta jest
spikselowana i nieostra” oraz „PLANETA, nie dwuklik na planetę — dopieszczamy PLANETĘ”. Cel etapu: obraz samej
planety ostry w obu widokach (z góry i orbitalnym), także w ruchu kamery; osobna mapa terenu (dwuklik) nie jest
odpowiedzią.

Diagnoza (5120 × 1440, miejsce startowe): dawny dobór okna dawał teksel 1,8–5,8 piksela ekranu (widok z góry: zoom
0,3 — 5,80, zoom 1 — 2,42, zoom 3 — 1,81; widok orbitalny: 1,62 R — 2,59, 1,3 R — 5,35). Przyczyny: okno 2 : 1
obejmowało cały kadr z zapasem ×1,5, poziom szedł co oktawę w dół, a kadr z brzegiem tarczy nie dostawał okna wcale.
Szczegół w grafach wypieku był — nie trafiał na ekran.

Co jest teraz (`planetGenPatch.js`, `update(dirs, dt, force, view = { pixel, focus })`):

- **Poziom z piksela.** `view.pixel` — kąt jednego piksela urządzenia w punkcie skupienia (`viewFocus()` dema: widok
  z góry — środek kadru, widok orbitalny — grunt pod środkiem ekranu). Teksel okna ≤ piksel, w krokach ćwierć oktawy
  (`PATCH_STEPS`); okno w proporcji ekranu (demo: 1,3 × ekran w pikselach urządzenia — 6656 × 1920 przy 5120 × 1440).
  Kadr do 96% okna (`PATCH_FULL`) jest obejmowany cały; gdy do objęcia brakuje jednego kroku, okno jest o krok grubsze
  (`PATCH_SOFT` = 1); większy kadr (brzeg tarczy, horyzont) — okno z piksela wokół punktu skupienia
  (`patchFocusBox`), resztę rysuje okno-zapas.
- **Stos okien.** Trzy miejsca wypieku: dwa WIDOCZNE — okno główne i drugie (okno-zapas oktawę grubsze i dwa razy
  szersze albo poprzednie okno główne) — oraz jedno wolne, do którego idzie wypiek. W materiale okno drobniejsze leży
  na wierzchu (`top`, waga w `uGn?T.z`), grubsze rysuje to, czego drobniejsze nie obejmuje; próbki pobiera tylko
  okno z wagą końcową > 0 (środek okna: jedno okno na piksel). Widoczne okno nie znika na czas wypieku nowego —
  gotowe zastępuje to, które jest zbędne (`_pickDrop`: okno nie drobniejsze i w kadrze całe objęte przez nowe; przy
  zbliżaniu — grubsze, gdy drobniejsze trzyma kadr; przy oddalaniu — najdrobniejsze).
- **Ruch.** `_motion` — tempo zbliżania [oktawy / s] i prędkość punktu skupienia, wygładzone (~0,12 s). Okno planowane
  na 0,5 s naprzód (`PATCH_LEAD`: poziom, rozmiar kadru, środek w stronę ruchu). Zbliżanie: okno drobniejsze wchodzi
  z przenikaniem (0,2 s) NAD poprzednie. Oddalanie: „drabinka” — głównym zostaje okno oktawę grubsze (istniejący
  zapas: zamiana ról bez wypieku), dotychczasowe zostaje na wierzchu. Przesuwanie: to samo okno przesunięte bierze
  część wspólną kopią (`copyTextureToTexture`) i piecze tylko odsłonięte paski (`patchSlideSteps`, `_copyPatch`,
  `_drawRect` wypiekacza); zapas, z którego kadr zaraz wyjdzie, przesuwa się przed oknem głównym. Bezruch: po
  0,25 s dopiekany jest zapas. Kroki wypieku idą według czasu (240 na sekundę), nie na klatkę.
- Bez `view` (wycinki chmur, `?okno=stare`) działa dawna ścieżka: dwa miejsca z przenikaniem, okno = cały kadr.

Wynik w bezruchu (5120 × 1440, teksel okna w pikselach ekranu; czas GPU klatki bez chmur): widok z góry zoom 0,3 —
0,86 (2,0 ms), zoom 1 — 1,02 (2,2 ms), zoom 3 — 1,08 (2,5 ms); widok orbitalny 1,6 R — 0,95 (1,6 ms), 1,3 R —
0,56 (2,2 ms), 1,12 R — 0,99 (2,4 ms). Dawny dobór w tych samych kadrach: 2,42 (zoom 1), 1,81 (zoom 3, 2,5 ms),
5,35 (1,3 R, 2,5 ms). Pamięć okien: 780 MB (trzy miejsca 6656 × 1920) wobec 768 MB (dwa miejsca 6144 × 3072).

Wynik w ruchu (`scripts/webgpu/planeta-ostrosc-ruch.mjs`, 60 klatek / s, zbliżanie i oddalanie ×2 na sekundę,
przesuwanie pół ekranu na sekundę w stronę brzegu tarczy):

| Ruch | Teksel w środku kadru [px] mediana / p90 | Kadr w całości w oknach | Kroków wypieku na klatkę |
|---|---|---|---|
| zbliżanie 0,3 → 20 | 0,97 / 1,12 (dawniej 3,91 / 6,66) | 100% (dawniej 86,8% w jednym oknie) | 0,64 |
| oddalanie 20 → 0,3 | 0,81 / 1,07 (dawniej 1,41 / 2,57) | 99,7% (dawniej 72,8%) | 0,40 |
| przesuwanie przy zoomie 2 | 0,85 / 1,02 (dawniej 2,42 / 4,83) | 92,8% (dawniej 67,5%) | 0,91 (dawniej 0,49) |

Najgorszy teksel w kadrze (okno, które rysuje brzeg): mediana 1,22 / 1,48 / 1,71 px. Okno przesunięte paskami ma te
same teksele co pieczone od zera (`scripts/webgpu/planeta-okno-pasek.mjs`: różnice 0,002–0,027% wartości — ostatni
bit liczb zmiennoprzecinkowych przy innym prostokącie rysunku).

Błędy po drodze (zapis, żeby ich nie powtarzać):

- Okno dobrane tylko do piksela nie obejmowało kadru z dala od środka tarczy (łuk kadru na kuli rośnie jak 1 / cos
  kąta) — stąd zmiękczenie o krok i okno-zapas.
- Dwa miejsca to za mało: wypiek nowego okna zabierał miejsce widocznemu i na czas wypieku brzeg kadru (albo środek)
  spadał na mapę planety — stąd trzecie miejsce.
- Wyprzedzenie poziomu bez wyprzedzenia ROZMIARU kadru: przy zbliżaniu planista zmiękczał okno do kadru bieżącego
  (teksel stale 1,2 px), przy oddalaniu okno było od razu za małe (`view.grow`).
- Oddalanie planowane „z piksela” dawało 11 wypieków na oktawę (drobne zmiany poziomu i przesunięcia) — drabinka
  co oktawę: 8 wypieków na 6 oktaw.
- Okno-zapas przerywane przez każdy wypiek okna głównego nie powstawało przy ciągłym przesuwaniu; zapas z luzem
  „dookoła” kłócił się z ustawieniem w stronę ruchu (ciągłe przepiekanie) — dwa osobne warunki: w ruchu kadr za
  0,2 s, w bezruchu luz 1,25×.
- Każde przesunięcie okna kopiuje całe okno (ok. 270 MB przy 6656 × 1920) i odnawia mipmapy — przesuwanie co parę
  klatek było drogie; wyzwalanie tuż przed wyjściem kadru (`PATCH_AHEAD` = 0,06 s) i przesunięcie o cały wolny zapas.

Czego brakuje: przy bardzo szybkim przesuwaniu przy brzegu tarczy 7% klatek ma jeszcze brzeg kadru z mapy planety
(zmiana poziomu zapasu, zmiana ściany sześcianu); przesuwanie nadal kopiuje okno (przewijanie w miejscu z adresem
zawijanym zdjęłoby kopię); czas GPU samego kroku paska i klatki w ruchu nie był mierzony; widok orbitalny w ruchu
nie ma osobnego pomiaru; skok zbliżenia kółkiem zostawia na chwilę okno drobniejsze niż trzeba (po bezruchu wraca
okno z piksela); chmury mają dawny dobór okna. Treść obrazu przy tekselu 1 px (materiały biomów, obiekty) to
osobny etap — ten dotyczył rozdzielczości.

### 10.26. Dno płytkiej wody: laguna zamiast „podtopionego kontynentu” (2026-11-25, demo)

Uwaga użytkownika po sprawdzeniu ostrości (zrzut z niskiej orbity, cieśnina między lądem a długą wyspą przy miejscu
startowym): „a tutaj coś ci się zbugowało? »podtopione« kontynenty — to miały być laguny?”. Na zrzucie szeroki pas
przy brzegu wyglądał jak ląd pod półprzezroczystą wodą: las, łąki i czerwona roślinność widoczne przez taflę,
z białą linią brzegu od strony lądu.

Przyczyna (nie okna — to samo widać w oknach pieczonych od zera, bez ruchu kamery, i w dawnym doborze okna, tylko
mniej ostro): morze liczy materiał z wysokości, a mapa dnia ma WSZĘDZIE barwę gruntu — pod wodą to dno, które
materiał pokazuje przez płytką wodę z wagą e^(−28 · głębokość [km]) (10 m: 76%, 50 m: 25%). Przepis barw terrańskiej
malował dno tą samą mozaiką biomów co ląd. Na stromym brzegu pas płycizny ma kilka tekseli i tego nie widać; laguna
i szelf wyspy są płytkie na dziesiątkach kilometrów.

Poprawka (`planetGenSolid.tsl.js`, barwy terrańskiej / oceanicznej, po plaży): poniżej poziomu morza barwa gruntu
przechodzi w DNO — jasny turkus płycizny nad piaskiem (1–5 m), od ~30 m barwa płycizny palety. Barwa liczona od
tego, co ma być widać, i dzielona przez stałe zabarwienie dna w materiale (dzień × (0,42, 0,66, 0,70) w
`planetGenSurface.tsl.js` i `planetGenSurfaceNear.tsl.js`) — pierwsza wersja (sam piasek) dawała mleczno-szarą
łachę zamiast wody. Dno wchodzi dopiero 1–3 teksele celu od linii brzegu (odległość ≈ głębokość / nachylenie):
teksel tuż przy brzegu zostaje z barwą lądu, bo z daleka brzeg wypada między tekselami i sąsiad z barwą dna dawał
jasną obwódkę lądu (ta sama pułapka co przy plaży); na płaskim dnie laguny odległość rośnie od razu.

Sprawdzone na zrzutach przed / po (bez chmur): niska orbita 1,06 R i 1,08 R, widok z góry zoom 3 (cieśnina:
turkusowa płycizna bez wzoru lądu), widok z góry zoom 0,3 i orbita 1,6 R (bez obwódek, zatoki i szelfy jaśniejsze).
Jeziora słodkie bez zmian (barwa wody słodkiej wchodzi po dnie). Przepis jest wspólny dla wszystkich planet
terrańskich generatora, więc płycizny zmieniają się wszędzie, gdzie taka planeta jest rysowana.

Po drodze: błąd szukany najpierw w oknach (przesunięta kopia brzegu po kopii okna, mipmapy, wiązania tekstur przy
podmianie okien między miejscami) — sprawdzenie `scripts/webgpu/planeta-okno-duch.mjs` (ruch kamery z rysowaniem
każdej klatki: 100 wypieków, 53 przesunięcia, potem porównanie z oknami od zera) nie wykazało różnic poza
iskrzeniem fal. Narzędzie zostaje jako strażnik zgodności obrazu po ruchu.

Druga uwaga użytkownika po obejrzeniu („Wygląda dobrze”, potem): „jak dla mnie nie widać piasku — trochę za mało,
gdzieniegdzie można podkręcić lagunę”. Zmiana: (1) zabarwienie dna w materiale rośnie z głębokością — dzień ×
mix(1, (0,42, 0,66, 0,70), 1 − e^(−600 · głębokość [km])): do ~1 m dno widać w jego barwie, od ~4 m pełne
zabarwienie (stałe zabarwienie obcinało czerwień do 0,42 i piasek nie mógł wyglądać jak piasek); wzór jest ten sam
w obu materiałach, a przepis barw dzieli przez niego. (2) Barwa dna z głębokości: do ~1 m piasek, ~2,5 m jasna woda
nad piaskiem, ~9 m żywy turkus (jaśniejszy i bardziej nasycony niż w pierwszej wersji), od ~40 m barwa płycizny
palety. (3) ŁACHY: płaty szumu, w których dno jaśnieje jak pod czterokrotnie płytszą wodą — piaszczyste języki
i mielizny w lagunie; sama głębokość w polu wysokości się nie zmienia (linia brzegu zostaje ta sama).

Czego brakuje: łachy są miękkimi plamami bez drobnej struktury (zmarszczki, kanały pływowe, trawy morskie), pas
1–3 tekseli przy samym brzegu ma dalej barwę lądu pod wodą, zatoki bez dopływu oceanu i jeziora poniżej poziomu
morza wyglądają jak morze; dno przy stromym brzegu zaczyna się od ~100 m głębokości, więc plaża pod wodą jest tylko
tam, gdzie szum dna podchodzi pod powierzchnię.

### 10.27. Prowincje roślinności: zestawy mieszane na jednej planecie, kępy w kilku barwach (2026-11-27, demo)

Pytanie użytkownika (po przyjęciu laguny: „laguny, piaski są ok”): „z różnych kolorów roślinności — czemu mamy tylko
czerwień przy zielonej roślinności? zastanawiam się, czy te »wybory« nie powinny się mieszać na planecie. Co
uważasz?”. Odpowiedź (przyjęta przez „Tak, zrób”): tak, ale nie po równo — zestaw dominujący i jeden lub dwa
poboczne jako duże regiony; mieszanie wszystkiego w drobnej skali zabiera planecie charakter i czytelność biomów.

Skąd była sama czerwień: planeta dostawała z ziarna JEDEN zestaw roślinności, a „drugi gatunek” rosnący kępami w lesie
miał jedną barwę przypisaną do zestawu (przy zielonej czerwoną, i tylko w klimacie ciepłym; morska i oliwkowa jechały
na tej samej parze palet co zielona).

Co jest teraz:

- **Opis planety** (`planetGenSpec.js`, `look.provinces` — tylko rodzaj terrański): `{ list, accents, freq, offset }`.
  `list` — 0–2 zestawy poboczne z udziałem 5–30% i własnymi barwami lasu, stepu i tundry; zestawy zwykłe (zielona,
  oliwkowa, morska) mieszają się ze sobą często (80% planet ma drugi zwykły zestaw), egzotyczne (czerwona, purpurowa,
  złota) wchodzą rzadziej jako mała prowincja albo jako dominujące z zieloną mniejszością. `accents` — barwa kęp
  drugiego gatunku losowana dla każdego zestawu z puli (czerwony, złoty, purpurowy, kremowy, morski, rdzawy; pula
  dobrana tak, żeby akcent odstawał od lasu), w klimacie chłodnym kępy ma ~40% zestawów i są o połowę rzadsze.
  Losowanie idzie z OSOBNEGO strumienia (`<rodzaj>:prowincje`) — kształt lądów, klimat i reszta palety planety z ziarna
  zostają te same. `describePlanet({ …, provinces: false })` daje opis bez prowincji i z dawną barwą kęp; opis bez
  pola `provinces` (planeta z pliku sprzed tej zmiany) rysuje się jak dawniej.
- **Przepis barw** (`planetGenSolid.tsl.js`): maska prowincji to szum w skali kontynentów na dziedzinie klimatu (trzy
  stałe oktawy — ta sama na każdym poziomie zbliżenia, częstość 1,0–1,7), z brzegiem postrzępionym płatami roślinności;
  prowincja 2 zajmuje wysokie wartości szumu, prowincja 3 niskie, progi liczone z udziału (rozkład zbliżony do
  normalnego, σ ≈ 0,19). Każda barwa roślinności (las równikowy / umiarkowany / tajga, step, tundra, torfowiska,
  trawy, łąki, kępy) jest mieszana z trzech kompletów uniformów przed użyciem (`PV()`); komplety 2 i 3 mają przyrostki
  w nazwach uniformów.
- **Demo**: linia stanu wypisuje roślinność planety z udziałami prowincji; `?prowincje=0` — dawny wygląd do porównań.
  Lista „roślinność” wybiera zestaw dominujący, prowincje dobierają się do niego.

Uwaga do pierwotnej propozycji: granice prowincji NIE idą po płytach tektonicznych (pole wypieku nie niesie numeru
płyty do przepisu barw, a wartość płyty jest związana z podziałem na ląd i ocean) — są z szumu, więc cieśnina nie
rozdziela prowincji z zasady; osobny kontynent ma własną roślinność tylko wtedy, gdy trafi w inną część szumu.

Sprawdzone na zrzutach (orbita 3,4 R i 1,6 R, bez chmur): planeta startowa (oliwkowa + morska 21% + zielona 12%,
kępy purpurowe i złote zamiast czerwonych), ziarna 2, 5, 8 (m.in. purpurowa prowincja na północy kontynentu z brzegiem
postrzępionym płatami). Po drodze: pełna gęstość kęp w klimacie chłodnym wyglądała na wielkiej tajdze jak wysypka
(stąd × 0,45); reguła dna morza rozszerzona — dno wchodzi także od ~3 m głębokości i wszędzie tam, gdzie w promieniu
3 tekseli nie ma lądu (pod płytką wodą na stromym dnie zostawała barwa lądu). Różowe plamy w morzu przy ziarnie 8 to
wyspy w barwach purpurowej prowincji, nie dno.

Czego brakuje: udział prowincji na LĄDZIE nie jest mierzony (próg dotyczy szumu na całej kuli — prowincja może wypaść
w oceanie), granice nie znają gór ani mórz, mapa terenu miejsca (`describePlace`) nie zna prowincji (bierze zestaw
dominujący), planety z plików trzeba wypalić od nowa, żeby dostały prowincje i nowe dno.

Reguła obszaru podzielona 2026-11-27 (na prośbę użytkownika, po dojściu do limitu 50 000 znaków): `generator-planet`
(generator, przepisy rodzajów, dno morza, prowincje, zasady i pułapki wypieku — wczytuje się przy każdym pliku
`src/3d/planetGen/`) i `planeta-z-bliska` (okna pod kamerą i stos okien, widok orbitalny, pogoda, burze, głębokie
poziomy okna, mapa terenu, narzędzia ostrości).

### 10.28. Miasto na planecie: miejsca z ziarna, zabudowa w oknach, światła nocy (2026-11-27, demo)

Zlecenie (sesja poboczna, po przyjęciu ostrości, lagun i prowincji roślinności): miasto na SAMEJ planecie, widoczne
w obu widokach dema, ostre na każdym zbliżeniu i to samo między poziomami; w drugim kroku ślady ostrzału z orbity.
Pytanie o styl i skalę zadane użytkownikowi w rozmowie (rekomendacja: miasto ziemskie współczesne, stolica o średnicy
~40 km, pozostałe 10–25 km); do oddania kroku 1 bez odpowiedzi — wykonane wg rekomendacji, ocena czeka.

Co jest:

- **Miejsca** (`planetGenCities.js`, czysty JS, testy `tests/planetGenCities.test.mjs`): `planetCities(baked, { hero })`
  — kandydaci to ujścia rzek (przepływ ≥ 30 komórek siatki spływu) i komórki wybrzeża (po jednej na blok ~60 km);
  ocena miejsca z otoczenia ~30 km: udział morza (najlepiej ~⅓ koła), wysokość i klimat (bez tundry i lodu), rzeka
  (ujście, także małej rzeki, przed gołym wybrzeżem), sucho bez rzeki — gorzej. Wybór zachłanny z odstępem
  ≥ 0,12 rad; liczba 2 + 6 · gęstość cywilizacji planety (planeta dzika — bez miast). Rozmiar, kąt siatki ulic
  i ziarno miasta to hasze (ziarno planety, „miasta”, komórka) — osobny strumień. `hero`: stolica w promieniu 150 km
  od wskazanego kierunku. Na planecie dema (ziarno 21, R = 5675 km, siatka spływu 4096): 4 miasta, bohater przy
  ujściu rzeki do cieśniny 30 km od dotychczasowego miejsca startowego (promień 20,45 km), liczenie 72–134 ms.
- **Graf miasta** (`planetGenCity.tsl.js`): jedna funkcja `cityAt` w układzie lokalnym miasta (kilometry w płaszczyźnie
  stycznej) — obrys z płatami, dzielnice ~3,6 km z własnym kątem siatki, aleje co 0,76–1,08 km (i na granicach
  dzielnic), ulice co 1/4 i 1/8, kwartały (parki, place, wieże w centrum, hale w dzielnicach przemysłowych i na
  nabrzeżu, place kontenerowe), działki 35–45 m z domami, drogi wylotowe i obwodnica, mosty w ciągu alej i dróg,
  pola uprawne do ~2,7 promienia (szachownica w czterech barwach z palety roślinności planety, zagajniki). Woła ją
  graf dnia (barwy + wysokość zabudowy w alfie — rzeźba i cień z materiału, jak korony lasu) i graf masek (kanał B =
  światła nocy; materiał z bliska świeci nim po nocnej stronie i o zmierzchu). Graf pola dostał `cityBodyAt`:
  w zwartej zabudowie cieki regionu są skanalizowane.
- **Spójność poziomów**: wzór zależy tylko od współrzędnych lokalnych i ziarna miasta; teksel decyduje, co jest
  rysunkiem, a co średnią (linia nie węższa niż ~1,3 teksela z pokryciem; siatka, kwartały, działki, pola — rysunek od
  4 tekseli na okres, średnia do 2). W mapie planety (teksel 8,7 km) miasto to plama średniej barwy i światła.
- **Wypiekacz**: `bakeSystem` liczy listę zaraz po spływie (`baked.cities`), przejścia pola, dnia i masek dostają
  rekordy miast w uniformach (mapa planety i okna); `setCities` piecze mapy planety od nowa po zmianie listy; pliki
  planety zapisują listę w `meta.cities`.
- **Demo**: stolica staje przy dawnym miejscu startowym, kadr startowy pokazuje ją od razu (widok orbitalny: wysokość
  0,025 R, spojrzenie ukośne na miasto; widok z góry: miasto z polami na wysokość kadru), przycisk „Miasto” (kolejne
  miasta), `?miasta=0`, najgłębszy poziom okna 11 (teksel ~4 m — w kadrze ~30 km teksel 1,07 px zamiast 1,51).

Błędy po drodze (zapis, żeby ich nie powtarzać):

- Lista ujść rzek obcięta do 128 największych gubiła małe rzeki — bohater wypadał 623 km od miejsca startowego albo
  na wyspie bez rzeki.
- Pełna wysokość budynków w rzeźbie (potem 0,3): co drugi teksel to krawędź domu, materiał przesadza normalne × 5
  i cień × 3,6 — miasto było ciemne i sine. Domy mają w rzeźbie 0,06 wysokości, wieże centrum 0,2 (przy 0,4 cień
  wież zalewał całe kwartały).
- Strumienie regionu cięły zabudowę jak pęknięcia (pole nie znało miasta) — `cityBodyAt` w polu; ślad małego cieku
  planety i ścianki jego dolinki wycinały szare wijące się pasy — maski wody i stromizny poluzowane.
- Gęstość zabudowy spadająca już od 0,3 promienia: większość miasta wyglądała jak siatka ulic na łące.
- Hale przemysłowe w dwóch jasnościach po równo — szachownica; zagajniki w polach gęsto i w jednej skali — z orbity
  „skóra lamparta”.
- Światła nocy z jedną średnią aż do poziomu działek: z orbity jednolita, prześwietlona plama. Każda skala (aleje,
  ulice, okna) ma własną bramkę, przedmieścia są 5 razy ciemniejsze od śródmieścia — z niskiej orbity widać sieć alej.
- Kadr startowy przeskalowany z dawnego (odległość 1,5 R) nie trafiał w miasto; bliska płaszczyzna kamery (0,02 R)
  cięła grunt przy ukośnym spojrzeniu z 0,025 R (czarny klin) — płaszczyzna zależy od wysokości kamery.
- Dwa testy czytające źródło grafu (`tests/planetGenDrainage.test.mjs`) padły po zmianie zapisu linii — jedna linia
  wróciła do dawnego zapisu, w drugim teście wzorzec dostał wysokość zabudowy.
- Raz (17:05) headless Chrome zgłosił utratę urządzenia GPU (DXGI_ERROR_DEVICE_HUNG, zdarzenie nvlddmkm 153) w serii
  5120 × 1440; te same shadery w kilkunastu kolejnych przebiegach przeszły bez zdarzeń, czasy wypieku bez zmian —
  przyczyna nieustalona (możliwy zbieg z kartą użytkownika, która po zapisie pliku piecze planetę od nowa).
- `sed -i` w Git Bash zamienił końce linii CRLF na LF w całym pliku dema (naprawione).
- Zgłoszenie użytkownika po pierwszym obejrzeniu (2026-11-30): „zbliżenie jest zablokowane — »twoje« ustawienie jest
  OK, ale jak pokręcę myszką, to od razu mnie oddala i lockuje”. Kółko miało stare granice (widok orbitalny najbliżej
  1,06 R przy kadrze startowym 1,025 R; widok z góry najwyżej 3 px na jednostkę przy starcie ~6), a kadr startowy
  i narzędzie serii ustawiały kamerę z pominięciem kółka — dlatego zrzuty były dobre, a ręcznie nie dało się tam
  dojść. Teraz: orbita do 1,003 R ze zbliżaniem do punktu w środku kadru (kadr nie odjeżdża od miasta), widok z góry
  do 120 px na jednostkę, obrót kamery z bliska wolniejszy; sprawdzone zdarzeniami kółka w przeglądarce.

Koszt (headless Chrome, 5120 × 1440, tryb ultra, bez chmur; kadr na mieście; karta użytkownika z demem działała
w tle — różnice kilku procent to szum):

| | przed miastem | z miastem |
|---|---|---|
| klatka GPU, widok z góry (0,3 / 1 / 3 / 8 / 20 / 80 px na j.) [ms] | 2,02 / 2,38 / 2,64 / 2,45 / 2,40 / 2,06 | 1,99 / 2,15 / 2,43 / 2,23 / 2,14 / 2,10 |
| klatka GPU, widok orbitalny [ms] | 1,6 R: 1,57 · 1,3 R: 2,43 · 1,12 R: 2,60 · 1,04 R: 1,96 | 1,6 R: 1,58 · 1,2 R: 2,23 · 1,07 R: 1,91 · 1,025 R: 1,88 |
| wypiek całego okna 6656 × 1920 na GPU [ms] | 58,2–67,0 (pole 27,9–32,2, dzień 30,0–34,4) | 53,7–61,8 (pole 27,0–31,4, dzień 26,3–29,9) |
| teksel okna w kadrze ~30 km (80 px na j.) | 1,51 px (poziom 10) | 1,07 px (poziom 10,5) |
| teksel na pozostałych zbliżeniach | 0,86–1,08 px | 0,84–1,08 px |

Graf miasta liczy się tylko w zasięgu miasta (6 promieni zabudowy), a w nim kosztuje mniej niż rozrzut pomiaru;
wypiek mierzony narzędziem `__zbl.measureBake` (`planeta-seria.mjs --gpu 1 --wypiek 1`). Lista miast na CPU: 72–134 ms
przy siatce spływu 4096 × 2048 (raz na planetę).

Sprawdzone: testy z listy zlecenia + `tests/planetGenCities.test.mjs` (87 testów), serie zrzutów
`.tmp/planeta-zblizenie/miasto-1/` (dzień i noc, widok z góry 0,3–80 px/j. i orbitalny 1,6–1,025 R), kadry startowe
obu widoków.

Czego brakuje (uczciwie):

- ślady ostrzału z orbity (krok 2 — po ocenie wyglądu miasta);
- port to pas hal i placów kontenerowych na brzegu — bez pirsów, basenów i falochronów (pole nie zna odległości od
  morza); rzeki w mieście bez nabrzeży, mosty tylko w ciągu alej i dróg wylotowych;
- zabudowa jednego stylu (umiarkowany klimat): bez wariantu pustynnego, zimowego, bez miasteczek i wsi między
  miastami, bez lotniska i kosmoportu; pola uprawne nie znają rzeźby poza progiem nachylenia;
- mapa nocy planety (`night`) nie zna miast z listy: dalsze planety (`'genSolid'`) ich nie świecą, a dawne plamy
  świateł z mapy nocy nie mają w dzień zabudowy;
- nocne zbliżenie z góry jest nadal jasne w centrum (wieże, bloom alej) — światła to mapa jasności bez osobnych
  latarni; barwa świateł jedna (ciepła, bielsza w gęstym centrum);
- z bardzo bliska (teksel ~4 m) budynki to prostokąty o płaskich dachach; cień wież ma postrzępiony brzeg (marsz
  promienia cienia w materiale); barwa zabudowy przy niskim słońcu jest chłodna (światło nieba w cieniu);
- drogi wylotowe kończą się w terenie (nie łączą miast), idą prosto przez las i wzgórza;
- współrzędne lokalne z różnicy kierunków we float32 (~0,5 m); na poziomie 11 nie widać wad, głębiej byłyby;
- planety z plików trzeba wypalić od nowa; demo generatora (`dema/generator-planet.html`) dostaje miasta w mapach
  planet z rzekami (plama kilku tekseli) — nie oglądane;
- czas klatki w nocy i w ruchu kamery nad miastem nie był mierzony osobno.

#### Ocena użytkownika i style miast (2026-11-30)

Po obejrzeniu (jego słowa): „wygląd miasta jest do przyjęcia”; „mam wrażenie, że jest jednak zbyt mało
futurystyczny — żadnych neonów, żadnego cyberpunk. W końcu to przyszłość”; „chciałbym mieć różne style, zależne od
frakcji”. Pytał, czy świecące ulice to symulacja ruchu — nie: to latarnie alej i ulic, ruchu nie ma. Opisał też
rozgrywkę, której miasto ma służyć: ostrzał z orbity niszczy armaty, działa i osłony na powierzchni chroniące punkty
krytyczne i wojskowe → desant (kapsuły i statki spadające z nieba) → RTS na powierzchni w stylu Empire at War
(graczowi „dorobimy 3D”), cel — przejęcie kapitolu, bez rozbudowy bazy.

Zrobione: STYL jako pole rekordu miasta (`style`), trzy style w jednym grafie (flagi z numeru stylu w `uCt{k}b.w`):

- `ziemski` — dotychczasowy wygląd (bez zmian w obrazie);
- `neon` (domyślny) — megamiasto: wieże w całym śródmieściu, arkologie (co dziesiąta komórka siatki alej to jedna
  bryła o trzech tarasach), ciemne dachy, jasne chłodne estakady, 2% parków; nocą dzielnice w rodzinach barw od
  magenty po cyjan, cyjanowa sieć alej, pasy świateł na krawędziach tarasów arkologii;
- `monument` — jedna siatka ulic w całym mieście, drogi wylotowe jako bulwary do placu centralnego, jasny kamień
  z dachami w patynie miedzi, pałace zamiast wież, zimne białe światło.

Barwa świateł idzie wolnym kanałem A masek (0…1), a materiał z bliska zamienia ją na barwę paletą (sód, bursztyn,
magenta, fiolet, cyjan, biel). Tabela frakcji → styl: `CITY_STYLE_BY_FACTION` (Terra Nova — monument; Stocznie
Marsjańskie i oba konsorcja — neon; Unia Pasa i piraci — ziemski; przypisanie robocze, do zmiany przy kolejnych
stylach). Demo: lista „miasta” i `?miasto=`.

Błąd po drodze: pierwsza wersja neonu świeciła ponad połową działek i całymi tarasami arkologii — z bloomem nocne
zbliżenie było pastelową, prześwietloną plamą. Neon ma jasność stylu ziemskiego, nie bieleje, a tarasy świecą pasami.

Czego brakuje: styl monumentalny to szkic; stocznie, pas i piraci nie mają własnych stylów; koszt stylów nie był
mierzony osobno (te same przejścia, kilka działań więcej w zasięgu miasta); cele ostrzału i ślady trafień — krok 2.

Druga ocena (2026-11-30, jego słowa): „neonowy styl jest zbyt kolorowy. Jak już, to w »normalnie« oświetlonym mieście
trochę neonów”. Zmiana: megamiasto świeci nocą jak zwykłe miasto (ciepłe latarnie alej i ulic, ciepłe okna), a neon
został akcentem — co dziesiąta świecąca działka (w strefie wież co czwarta) ma szyld w barwie od magenty po cyjan,
arkologie mają barwne obrysy tarasów. Zabudowa stylu (wieże, arkologie, ciemne dachy) bez zmian. Siła świateł miast
w materiale obniżona z 1,6 do 1,25 (wszystkie style) — nocne zbliżenie nie jest już prześwietlone i akcenty widać.

### 10.29. Oblężenie miasta z orbity: cele obrony, osłony, ślady trafień (2026-11-30, demo)

Krok 2 zlecenia, poszerzony o plan rozgrywki użytkownika (§ 10.28: ostrzał obrony naziemnej → desant → RTS,
przejęcie kapitolu) — za jego zgodą („Tak, krok 2” po propozycji jawnych celów).

Co jest:

- **Stan na CPU** (`planetGenSiege.js`, czysty JS, testy `tests/planetGenSiege.test.mjs`): cele miast z ziarna miasta
  i lista trafień. Stolica: kapitol w środku, dwa generatory osłon, dwie bazy, cztery baterie; pozostałe miasta po
  generatorze i baterii. Osłona generatora ma promień 0,2 promienia zabudowy (stolica: ~4 km): kapitol oraz jedna
  baza z baterią stoją pod osłonami, druga baza i trzy baterie są odsłonięte. Trafienie pod stojącą osłonę jest
  pochłaniane (bez krateru), sam emiter jest odsłonięty; bateria pada po jednym trafieniu, generator i baza po
  dwóch, kapitol nie pada. Desant jest „otwarty”, gdy nie stoi żadna bateria ani generator.
- **Obraz** (te same trzy przejścia wypieku, rekordy w uniformach): budowle celów w zabudowie (bateria — plac z wieżą
  i lufą, generator — kopuła, baza — kwadrat z czterema lądowiskami i hangarem, kapitol — plac z gmachem na planie
  krzyża i kopułą), pierścień granicy osłony na gruncie (w dzień blady, nocą cyjan). Trafienie: krater w rzeźbie,
  gruzowisko, wypalona ziemia, szkliste wnętrze; nocą światła gasną w promieniu ~6,5 promienia krateru, a w
  gruzowisku żarzą się pożary. Zniszczona budowla to ciemne rumowisko bez świateł; pierścień osłony znika.
- **Demo**: przycisk „Ogień” — strzał w następny cel wybranego miasta (odsłonięte baterie, generatory, reszta),
  klawisz F — strzał w punkt pod kursorem, w linii stanu obrona miasta i stan desantu. Po trafieniu okna pod kamerą
  pieką się od nowa (`refresh()` obejmuje teraz także okno-zapas).

Liczby (headless Chrome, 5120 × 1440, tryb ultra, 12 trafień i 16 celów w uniformach): wypiek całego okna 57,1–61,7 ms
GPU (bez oblężenia 53,7–61,8), klatka 2,15–2,53 ms (bez zmian); od trafienia do odświeżonego obrazu 87–104 ms przy
~380–430 klatkach na sekundę (dwa wypieki: okno główne i zapas). Scenariusz narzędzia `planeta-ostrzal.mjs`: bateria
zniszczona jednym strzałem, strzał w kapitol pochłonięty przez osłonę, 11 strzałów przycisku „Ogień” otwiera desant.

Po drodze: pierwszy układ celów miał rozrzut każdego celu z osobna — bateria wypadała poza osłonę, która miała ją
chronić; układ jest sztywny, a miasta różnią się odbiciem i obrotem całości. Cele są w kilometrach lokalnych miasta,
bo iloczyn skalarny kierunków we float32 nie rozdziela kilkuset metrów.

Czego brakuje: samego strzału (pocisk, błysk, fala, dym) i rozbłysku osłony — trafienie pojawia się od razu; baterie
nie odpowiadają ogniem; z orbity budowle celów są małe i bez znaczników; mapy planety (dalsze planety) nie znają
trafień; ponad 24 trafienia — najstarsze ślady znikają (docelowo trwała mapa zniszczeń); kratery w nadmorskim mieście
są płytkie (dno nie schodzi poniżej poziomu morza); stan oblężenia nie jest zapisywany; desant i RTS — kolejne etapy.
