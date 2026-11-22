# Mostek VII drednota — cytadela dowodzenia (2026-11-22)

Zlecenie użytkownika (2026-11-22): „dobrze, dopracowujemy dalej 2d. Pusc sesje opusa ktora zrobi ogromny mostek dla
drednota - akurat tutaj na srodku jest miesjce zeby to wymodelowal” — kadr z zaznaczonym białym klinem pokładu
w środku miasta (rdzenie R7 przy podstawie, okrągły moduł na osi). Zasady obszaru: reguła `mostki-reaktor`
(§ „Mostek VII — cytadela drednota”), kreator — reguła `kreator-kadlubow` (§ „Mostek: gniazdo poziomu (v 2)”).

## 1. Co jest w klinie i jak mostek z tym współżyje

- Klin = nadbudówka poziomu 2 w rowie osi (`trapX(-1400, -248, -420, 420, R90, 316, 316, 2)` w
  `src/game/hullDesign/warships/dreadnought.js`): podstawa od rufy ±420, dziób ±104, długość 1 152 j. Brzeg pola
  poziomu 2 leży ~8 j. w głąb obrysu (szczelina klocka) — cokół modelu stoi 18 j. w głąb (`curb`).
- Dwa rdzenie R7 (obudowa o apotemie 64 j., rama gniazda ~78 j.) przy podstawie klina: model ma nad nimi ZATOKI —
  ośmiokątne (apotema 100 j.), otwarte ku rufie i ku burcie, obudowy reaktorów stoją na pokładzie i są widoczne.
- Moduł na osi to PROJEKTOR STUDNI GRAWITACYJNEJ (`grav_proj`, r 80, urządzenie sieci): model ma nad nim
  DZIEDZINIEC — ośmiokątny otwór do pokładu (apotema 100 j.) z pierścieniem-pomostem i czterema pylonami.
- Sieć systemów: kable idą pod skorupą i pod klinem; mostek VII nie jest przeszkodą tras, pień zasilania kończy się
  w przepuście pod rufową ścianą cytadeli (`port`, między zatokami). `pipeNetworkCheck` drednota = 0.
- Napis TERRA NOVA i orzeł na klinie zostają w obrazie kompozytora (pod cokołem — widać je w wyrwach).

## 2. Bryła (układ modelu: środek pudła klina, +x ku dziobowi; wysokości w j.)

| Element | Wysokość | Uwagi |
|---|---|---|
| cokół | 0 → 24 | obrys klina − zatoki − dziedziniec, ściany ~74°, faza |
| galeria | 24 → 52 | przejście 16 j. na cokole, ściany ~58° z oknami w grupach (burty, zatoki, rufa, dziedziniec) |
| korpus | 52 → 110 | między zatokami, barki ku burtom, czoło ku dziedzińcowi; korona okien 45° |
| hala dowodzenia | 110 → 156 | dwa rzędy okien na skosach (~58°) burt, barków i czoła |
| wieża — dolny trzon | 156 → 236 | rufowa połowa hali, korona okien |
| wieża — górny trzon | 236 → 296 | węższy, korona okien, krata przed nim |
| górny mostek | 296 → 324 | korona okien w akcencie (TRIM) |
| maszty | do ~400 | główny (biała lampa), dwa burtowe (czerwone), anteny biczowe, antena kratowa |
| dziób / posterunek | 52 → 96 / → 146 | okna na burtach dziobu, korona okien posterunku, kopułka, maszt z czerwoną lampą |
| pylony projektora | 52 → 142 | cztery na przekątnych dziedzińca, bursztynowe lampy |

Miasto drednota: szczyt 166 j.; przy klinie rampa mostka 34 j. + 0,3 · odległość od obrysu klina (plac 34 j.) —
zabudowa schodzi ku cytadeli, nie wchodzi na nią. Dach: grzbiet osi z kopułą sensorów, pola radiatorów, wywietrzniki,
talerze łączności przy wieży, kopułki czujników na dziobie; płyty z materiału (szwy), bez świateł na dachach.

## 3. Wpięcie

- Dane: `BRIDGE_LEVEL_NPC` (`src/data/bridgeLevels.js`) obok drabiny I–VI; `bridgeLevelAny` czyta VII. Gracz VII nie
  dostanie (`bridgeSocketModule(…, npc)`).
- Model: rodzaj `tn_7` na końcu `KIND_DEFS`, osobny atlas wysokości (`heightTex2`) — atlas floty bez zmian.
- Kreator: gniazdo VII bez płyty i ramy (kompozytor go pomija, `expandHullDesign` bez bryły), przepust w sieci,
  plac i rampa miasta od obrysu klina (`bridgeNpcModuleSdf` w `hullDesignCity.js`). Strefa w demach = wielokąt klina.
- Drednot: mostek główny VII w klinie (moduł x −824, `lv` 7), dotychczasowy VI na wieży rufowej jako zapasowy.
- Widok gry z pochyleniem: `src/3d/tsl/pochylenieFg.js` (wzór i liczby miasta 3D), `Bridge3D.update(…, { lean })`
  w demach; gra pochylenia nie podaje (wierzchołek bez zmian).

## 4. Koszty (kadr 1 600 × 900, generator kadłubów, 2026-11-22)

- Model: 5 682 trójkątów, 11 378 wierzchołków, 14 modułów, 1 364 okien (896 emiterów świecących z lampami: 9).
  Budowa modelu i mapy wysokości przy `Bridge3D.attach`: ~13 ms CPU (raz). Atlas VII: 568 × 340 R8 (~190 KB).
- Rysunki: +1 (siatka rodzaju `tn_7`, gdy widoczny); cień i okna — wspólne rysunki wszystkich mostków.
- GPU (`Core3D.gpuFrameMs`, średnia z próbek, z mostkami − bez): cały okręt +0,2 ms (szum ~0,1), środek 3 600 j.
  w szumie, zbliżenie 1 200 j. +0,5 ms (marsz cienia i AO na pikselach bryły; cień na kadłubie pomija wnętrze
  obrysu — `recvSkip`, przedtem +0,69 ms przy mniejszej bryle). 0 pipeline'ów synchronicznych, 0 błędów konsoli.
- Miasto (worker budowy): bryły 2 035 → 1 525, budynki 1 056 → 902, dominanty 6 → 5, szczyt 166 bez zmian,
  czas 341 → 481 ms (większy obszar rampy).

## 4a. Projektor studni grawitacyjnej w 3D (2026-11-22, „przerob go na 3d”)

- Pytanie użytkownika „a co to jest na drednocie?” dotyczyło okrągłego modułu na dziedzińcu: to projektor studni
  grawitacyjnej (brief § 5.7). Podpowiedź edytora pokazywała tam „Mostek — stałe miejsce”, bo wybór spod kursora brał
  pudło gniazda VII (cały klin) — poprawione: nad zatokami rdzeni i dziedzińcem kursor wskazuje moduł pod spodem
  (`npcBridgePickDist` w demie kreatora; `__kreator.pickAt(x, y)`).
- Model 3D (`grav_proj` w `bridge3DShapes.js`, rysunek `Bridge3D.drawDevices`): podstawa (apotema 84 — w ramie gniazda
  kompozytora) z niecką i oknami sterowni na przekątnych, 16 miedzianych cewek w pierścieniu (r 62), iglica emitera do
  125 j. z trzema pierścieniami ogniskującymi, szprychami i podporami od cewek, biała lampa na szczycie, osiem słabych
  błękitnych listew pola w niecce. 1 874 trójkątów, 40 okien, 1 lampa; skala instancji = promień modułu / 80.
- Oba projektory drednota (dziedziniec cytadeli i grzbiet miasta) stoją w 3D w generatorze i w demie miasta; rysunek
  gniazda w kompozytorze zostaje pod modelem. Obraz gry bez zmian (A/B Colossusa: 0 px).

## 5. A/B i sprawdzanie

- Colossus (mostek VI) w kamerze płaskiej = obraz gry: 0 pikseli różnicy z obrazem sprzed zmian (ten sam przebieg
  narzędzia — okna i lampy zależą od czasu, A/B tylko w tej samej chwili). W „widoku gry” kreatora mostek VI pochyla
  się teraz razem z miastem (zamierzone).
- Narzędzie: `node scripts/webgpu/mostek-drednota.mjs [--out …] [--kamery gra,plaska] [--ujecia mostek,mostekNisko,
  mostekRufa] [--colossus 1] [--koszt 1]` (generator: cały okręt, 3 600 j., 1 200 j.; ujęcia bryły kamerą 3D; A/B
  Colossusa; koszt GPU z mostkami i bez). Demo miasta: `node scripts/webgpu/miasto-3d-zrzuty.mjs --zestaw v4`.
- Testy: `tests/bridge3D.test.mjs` (VII bez kadłuba gry — blok obrażeń na siatce kreatora), `tests/bridge3DLean.test.mjs`
  (WGSL: pozycja wierzchołka bez warunku, przesada = miasto), `tests/hullDesignDreadnought.test.mjs` (4 mostki, gniazdo
  VII w pudle klina, zatoki nad rdzeniami i dziedziniec nad projektorem, sieć 0).
- Zrzuty: `.tmp/drednot/mostek/` — `przed/` (stan wyjściowy), `bryla-v2/` (etap 1), `final/` i `final-ab/` (detal,
  A/B), `demo-miasta/`.
