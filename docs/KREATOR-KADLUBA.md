# Kreator kadłuba — demo i raport (2026-10-14, v2: flota Terra Novy)

Cel: sprawdzić na prawdziwym oświetleniu gry, czy kadłub złożony przez gracza z bloków, wielokątów, gotowych części,
modułów i naklejek może zastąpić sprite'y kadłubów (dzisiejsze są z AI albo cudze). Kreator liczy **ten sam pakiet
co sprite** (alfa → belki, albedo, mapa powierzchni, emisja, mocowania), więc reszta gry nie musi wiedzieć, skąd
kadłub przyszedł. **Nic nie jest wpięte do gry** — demo i czyste moduły.

v2 (prośba użytkownika: „poza Orbisem reszta jest tragiczna — zbliżyć się wyglądem do sprite'ów, odtworzyć statki
Terra Novy”): cztery poziomy (ciemna rama z maszynownią pod białymi płytami pancerza), wielokąty z otworami, skala
detalu, metryka ośmiokątna (linie i rury z fazami 45°), moduły w stylu TN, gotowe części, rowki, a w demie pięć
okrętów Terra Novy odtworzonych w kreatorze i porównanie A/B z ich sprite'ami.

## Jak uruchomić

- Demo: `npm run dev` → `/dema/kreator-kadluba-webgpu.html` (otwiera się z lotniskowcem Citadella w przyjaznym
  interfejsie „Stocznia” — § „Demo — narzędzia”; `?ui=warsztat` — pełny panel: flota TN z siecią
  systemów — suwak „sieć rur”, ⟳ inne wiązki, I — graf sieci, panel „Sieć systemów”; narzędzie Rura W).
  `?preset=citadella|custos|hasta|bellator|colossus|dreadnought|klocki|tnparts|tnparts2|orbis|atlas2|destroyer|pirate|empty`,
  `?clean=1` bez paneli. A — A/B (kreator ↔ sprite tego samego okrętu), U — sprite jako podkład pod projektem.
- Zrzuty: `node scripts/webgpu/kreator-kadluba-demo.mjs [--out .tmp/kreator/demo] [--tylko citadella]
  [--etapy ab,rury,style,mapy,czesci,edycja]` → `.tmp/kreator/demo/` (flota TN: `<okręt>-ab.png` — oba w kadrze, ta sama
  skala; `<okręt>-a|b-fit|gra1|det.png` — kadr na okręt, zoom 1, zbliżenie ×3 przy rufie; części: `czesci-*.png`;
  mapy pakietu `*-mapa-*.png`; edycja `edycja-*.png`). Klocki: `--etapy klocki --tylko klocki` → `klocki-*.png`
  (fregata z klocków: edytor, kadr, zbliżenie, zoom 1, A/B z Custosem; arkusz palety; edycja myszą — stawianie,
  przeciąganie, obrót, cofanie i ponawianie, liczby w `raport.json` → `mysz_klocki`).
- Pomiar floty TN: `node scripts/kreator-tn-ab.mjs [--kadlub custos,hasta,…] [--kadr x0,y0,x1,y1] [--px 10]
  [--krok 5] [--bez-projektu] [--tylko-iou]` → IoU alfy projektu i sprite'a (konsola, `iou.json`) i podkład
  `.tmp/kreator/tn/<okręt>-podklad.png` (sprite w j. świata z siatką i podpisami, kontury poziomów projektu, czerwień —
  sprite bez projektu, błękit — projekt bez sprite'a; `--bez-projektu` — sam sprite do odczytu wymiarów). Obrys płyt
  sprite'a (pomiar płyt i rowów): `node scripts/kreator-obrys-tn.mjs --kadlub terran_carrier` → `.tmp/kreator/obrys/`.
- Testy: `node --test tests/hullDesign.test.mjs tests/hullDesignBlocks.test.mjs tests/hullDesignNetwork.test.mjs
  tests/hullDesignClass.test.mjs tests/shipClasses.test.mjs tests/hullDesignBuild.test.mjs tests/hullDesignPaint.test.mjs`
  (klocki, suma wielokątów, szczelina, strażnik „bez czitowania”, sieć systemów, klasy okrętów — § „Klasy okrętów”;
  budowa etapami i pakiety float16; palety nacji i pędzel — § „Płynność edycji i malowanie barwami nacji”).
- Płynność: `node scripts/webgpu/kreator-plynnosc.mjs [--tylko custos,bellator,colossus] [--edycje …] [--profil suwak]`
  (długie zadania, przerwy klatek, czas do obrazu); barwy nacji i pędzel: `node scripts/webgpu/kreator-barwy.mjs`.

## Format projektu v2 (`src/game/hullDesign/hullDesignSchema.js`)

| Pole | Co | Uwagi |
|---|---|---|
| poziomy 0–3 | **rama** (ciemna maszynownia), **pancerz** (białe płyty), **nadbudówka**, **mostek** | wyższy leży na niższym; v1 (3 poziomy) przechodzi na v2 przesunięciem o 1 (kadłub = pancerz) |
| `blocks` | bloki 60 j. (4 × 4 komórki belek) z poziomem | jak w v1 |
| `shapes` | **klocek** (`kind: 'block'` — § „Klocki”), koło, prostokąt (`r` łuk, `ch` faza rogów, `rot`), **wielokąt** (`pts`, `holes`, `sym`, `ch`, `r`) | `sym` — połowa od osi do osi (lustro nie dubluje); wielokąty łączą się z resztą ostro (wspólne krawędzie ramy i pancerza); `clip: C` — bryła przycięta do poziomu C (zgrubny wielokąt podnosi płyty o piętro, krawędzie zewnętrzne z płyt), `clipIn` — z odsunięciem w głąb [j.] |
| `parts` | **gotowe części** `{ id, x, y, s, rot, dl }` | `src/game/hullDesign/hullDesignParts.js`, rozwijane na bryły, moduły i naklejki |
| `modules` | wieże S/M/L (`v` 0 — **kapsuła TN**: ośmiokątna rama, kwadratowy właz z ciemnym oknem; 1 — płyta z rowkiem), gondola MAIN (`v` 0 — **beczka**: gęste żebra, kołnierze, rury, dzwon dyszy; 1 — blok z kratą; `n` dysz), luk (`v` 1 — **klapa TN**), reaktor (`v` 1 — wewnątrz), mostek, **kratka** (`v` 0 — prosta, 1 — **radiator TN**, 2 — **krata**), **wrota hangaru** (`doors`), **pierścień** (`v` 1 — **iluminator**, 2 — iluminator w ośmiokątnej ramie), **zbiornik paliwa** (`v` 0 — walec, 1 — kula), **dysza SIDE** (wydech wzdłuż +x modułu), **ładownia** (`v` 0 — wrota, 1 — klapa); `lock` — system na stałym miejscu (preset) | mocowania (gniazda, dysze MAIN i SIDE, rdzenie, zbiorniki, ładownie, lampy) z modułów — § „Sieć systemów” |
| `castles` | **kasztele** — schodkowe nadbudówki `{ x, y, w, h, rot, tiers, taper / taperF / taperB / taperIn, high, split, level, clip, vent, port, hatches }` | `src/game/hullDesign/hullDesignCastles.js` — § „Kasztele” |
| `grooves` | **rowki** — łamane linii podziału płyt `{ pts, w }` | płyta między rowkami ma własną fazę |
| `pipes` | **rury ręczne** — wiązka wzdłuż łamanej `{ pts, n (1–8), mat ('mix' / 'steel' / 'copper'), r (skala średnicy), over }` | domyślnie leżą też na płytach (`over: false` — tylko w rowach); lustro jak u rowków |
| `pipeNet` | **sieć systemów** generowana `{ density (0–2 — grubość wiązek), seed }` | brak pola = 0 (stare projekty bez zmian); flota TN: 1 — § „Sieć systemów” |
| `decals` | pasy, pas wzdłuż konturu, emblematy (+ **orzeł TN** — własny rysunek), napisy (`weight`) | jak w v1 |
| `detail` | skala detalu [j. / jd] | płyty, szwy, nity, rury, kratki i tarasy są w jd: fregata 150 j. ma tyle detalu na długość co lotniskowiec (jak sprite'y: detail ≈ długość / 1700) |
| `grid` | krok siatki klocków [j.] | ustalany przy tworzeniu projektu (brak pola — z detalu: ~4 jd, potęga dwójki: fregata 0,5, Bellator i Citadella 2, Colossus 4), potem stały — § „Klocki” |
| `bevel`, `round` | skala i profil fazy krawędzi płyt | TN: 1,9 i 1 (gruba, zaokrąglona „poduszka” jak w sprite'ach) |
| `panels` | widoczność losowego podziału płyt | 1 — pełny; TN: Citadella i Colossus 1, Custos i Hasta 0,55, Bellator 0,4 (jak w sprite'ach) |
| `windows` | okna tarasów (rząd świateł) | TN: 0 |

## Wygląd (kompozytor `src/3d/hullDesign/hullComposer.js`)

- **Rama bez pancerza = maszynownia**: SIEĆ SYSTEMÓW (§ „Sieć systemów” — rury paliwa i kable), skrzynki, żebrowane
  walce i kraty. Bez sieci (gęstość 0) — wiązki rur wzdłuż krawędzi płyt (izolinie pola — same zakręcają, ile się
  zmieszczą w szczelinie, do 4; po metryce ośmiokątnej `octagonalField`, więc w narożnikach wklęsłych z fazą 45°, nie
  łukiem — jak w sprite'ach); przy włączonej sieci izolinii nie ma — w rowach leżą tylko trasy sieci.
- **Płyty pancerza**: stroma ściana + zaokrąglona faza (`bevel`, `round`), linia przy krawędzi (metryka ośmiokątna)
  i nity na szerokich płytach, gruba płyta (wnętrze szerokiej płyty o stopień wyżej), segmenty w poprzek kadłuba
  (cięcia podłużne rzadkie) z „poduszką”, sprzęt na panelach (kratki, luki, skrzynki, płyty na płytach, szczeliny),
  piegi brudu, rdza przy stopach płyt.
- **Kopuła**: rozmyta sylwetka (jak `HullSurface` sprite'ów) w normalnych — bryła całego kadłuba łapie światło.
- **Poduszki płyt** (`HD_LOOK.panel.cushW`, `cushH`): od krawędzi płyty (za fazą) i od szwu panelu wierzch wznosi się
  łukiem, najstromiej przy krawędzi — płyty są „napompowane” jak w sprite'ach, nie płaskie jak papier.
- **Malowane światło** (`HD_LOOK.paint`, pass ALB): sprite'y TN mają wmalowane światło z lewej-góry obrazu (faza od
  światła biała, od cienia ciemna i chłodna — odbicie nieba), a gra dokłada swoje. Kreator robi to samo z normalnej
  SAMEGO reliefu (bez kopuły — sylwetka nie ciemnieje od dołu). Bez tego płyty projektu przegrywały A/B ze sprite'em
  głównie kontrastem.
- **Zużycie** (`HD_LOOK.dent`): rzadkie nieregularne wgniotki / zadrapania ~0,5–1,4 jd z jasnym brzegiem od światła,
  gęściej przy szwach i krawędziach, zamiast piasku drobnych kropek (piegi ściszone do 0,05).
- Moduły TN (z siatek współrzędnych na sprite'ach): **gondola-beczka** (żebra co ~P jd z ciemnymi szczelinami,
  2–3 brązowe kołnierze z nitami, para miedzianych rur wzdłuż bębna, dzwon dyszy z drobnymi pierścieniami — pod gondolą
  wysokość samej ramy: okruchy płyt z obrysu dokładały się do jej reliefu i w grze wychodziły czarne „klocki”),
  **radiator** (gruba rama, głęboka wnęka, zaokrąglone listwy w poprzek dłuższej osi, przegroda w dużych) i **krata**,
  **kapsuła wieży** (Colossus, Bellator), **iluminator** (gruba obręcz ze śrubami, ciemna wypukła szyba z blikiem;
  `v` 2 — w ośmiokątnej ramie), **klapa**, **wrota hangaru** (skrzydła z 5 wypukłymi pasami z ciemnymi szwami, jasne
  listwy boczne z rowkiem i 5 bursztynowymi lampkami, kolumny mechanizmu z tłokiem między skrzydłami, białe romby
  z krzyżem, zawiasy-trapezy).
- Obraz: dłuższy bok ~2560 tekseli (fregata ~16 tek./j., lotniskowiec ~2,4).

## Flota Terra Novy w kreatorze

Pięć okrętów TN jest złożonych wyłącznie z elementów edytora gracza — klocków palety (§ „Klocki”), kasztelów, modułów
i naklejek (`isPlayerBuildable`, test) — według podkładu sprite'a (`scripts/kreator-tn-ab.mjs`: sprite w j. świata
z siatką i podpisami, kontury poziomów projektu, różnice alfy). Klocki opisują połowę okrętu (burta y < 0), lustro
dopisuje drugą; klocek na osi jest symetryczny. Styl TN, nie kopia 1:1 (wzór czystego stylu — Bellator). Moduły,
kasztele, napisy i orły stoją jak w dawnych presetach z obrysu (kratki z wnęk obrysu przepisane jawnie). Projekt jest
w skali sprite'a (`getHullRenderSize`: długość ±4%, test).

| Okręt | Siatka | Klocki na połowę (rama + płyty) | Kasztele | IoU alfy ze sprite'em |
|---|---|---|---|---|
| Custos | 0,5 j. | 20 (4 + 16) | 1 | 0,916 |
| Hasta | 0,5 j. | 21 (5 + 16) | 1 | 0,958 |
| Bellator | 1 j. | 30 (9 + 21) | 1 | 0,922 |
| Citadella | 1 j. | 26 (6 + 20) | 4 | 0,962 |
| Colossus | 1 j. | 58 (13 + 45) | 5 | 0,981 |

Siatka floty jest drobniejsza niż z detalu (Bellator, Citadella, Colossus: 1 j. zamiast 2–4), żeby sekcje sprite'a
wypadły na siatce (`grid` w `tnShip`). IoU liczy się na całej alfie; sprite'y z AI są niesymetryczne (Custos, Bellator —
dolna burta inna niż górna), wzorem jest burta y < 0.

**Zasady układania:**

- szwy płyt wąskie — styk klocków z szczeliną `TN_SEAM` = 4 jd; ROWY maszynowni to odstęp między płytami nad klockami
  ramy (poziom 0), szerokie jak w sprite'ach (kilka do kilkudziesięciu jd), z rurami i maszynownią z kompozytora;
- rowy są korytarzami sieci systemów: rdzeń stoi we wnęce maszynowni albo przy kanale osi, a gondole, zbiornik, mostek,
  ładownia i gniazda leżą przy jednym spójnym korytarzu (skok pod płytą do korytarza: większość 0–60 jd, najdalej
  ~120 jd — mostek Hasty pod rufą). Wyjątek: gondole Citadelli wchodzą pod lite kasztele rufy (sprite: rufa
  z nadbudówek, kolumna z napisem nachodzi na kasztel centralny);
- dysze SIDE ze slotów sesji sieci systemów stoją na prostych odcinkach burty (Colossus: płaska burta x 408–482);
- rama każdego presetu to JEDNA bryła bez otworów (`hullFrameIntegrity`, test; zamierzonych wycięć na wylot flota nie
  ma): tam, gdzie płyty stykają się tylko rogami albo zostawiają szparę nad pustką, pod spód idzie klocek ramy (poziom 0)
  — szpara staje się rowem. Szpara na wylot to dziura w alfie i w belkach, a generator sieci traktuje ją jak zewnętrze
  (rury szły wokół niej albo wiązka „poza obrysem”);
- nowego rodzaju klocka nie trzeba było: wszystko złożone z prostokątów (fazy rogów), trapezów (także obróconych
  o 90° — kliny dziobów, i równoległoboków — rampy, pasy szewronów), trójkątów i łuków.

**Odstępstwa od sprite'a:** Custos — wnęka rdzenia w grzbiecie, rów pod płytą dziobu, prosty zamiast ukośnego rów rur
za rufą; Hasta — rampa wieży jako trójkąt; Bellator — rampa jako trójkąt (w sprite'ie pas z maszynownią pod spodem),
rury między sponsonem a pasem burty pominięte (prześwit pusty); Citadella — skośna płyta dziobu z dwóch trapezów,
kasztel wysoki 3 j. niższy (rów z rurami nad kasztelem centralnym), rów 16 jd pod blokiem dziobu z orłem (w sprite'ie
szpara 8 jd; rowem schodzi rura paliwa dyszy SIDE do korytarza nad hangarami); Colossus — kilkadziesiąt bloków-szewronów
sprite'a sprowadzone do ~45 płyt, więcej kątów prostych niż w sprite'ie.

Standaryzacja obrysu (`reg` w wielokącie, `src/game/hullDesign/hullDesignRegularize.js`) zostaje w formacie projektu;
presety jej nie używają.

| Okręt | Kadłub [j.] | detail | Obraz | Węzły belek | Pole z siecią rur | Kompozytor | Razem |
|---|---|---|---|---|---|---|---|
| Custos | 151 × 56 | 0,089 | 2528 × 1024 | 40 | 226 ms | 45 ms | 352 ms |
| Hasta | 243 × 138 | 0,145 | 2560 × 1489 | 105 | 327 ms | 67 ms | 535 ms |
| Bellator | 612 × 377 | 0,366 | 2560 × 1607 | 805 | 294 ms | 76 ms | 509 ms |
| Citadella | 1056 × 438 | 0,630 | 2560 × 1102 | 1634 | 241 ms | 47 ms | 378 ms |
| Colossus | 1535 × 630 | 0,906 | 2560 × 1079 | 3298 | 252 ms | 42 ms | 389 ms |

(RTX, headless, 1600 × 900, `kreator-kadluba-demo.mjs --etapy ab`; rozwinięcie klocków w polu: 4–30 ms; przeciąganie
w edytorze liczy pole i obraz w połowie rozdzielczości.) Pipeline'y synchroniczne w klatkach: **0**, błędy konsoli: 0.
Arkusze A/B: `<okręt>-ab.png` (oba w kadrze, ta sama skala), `<okręt>-a|b-fit|gra1|det.png`.

## Sieć systemów: kable i rury paliwa (`hullDesignSystems.js`, `hullDesignPipes.js`, `hullDesignSystemSlots.js`)

Prośba użytkownika (2026-10-20): „kable idą od rdzenia do każdego elementu statku — rdzeń daje prąd, więc pokazujemy
kable; rury idą od zbiornika przez reaktor do silników MAIN i bocznych”, nic nie kończy się „donikąd” i nic nie wychodzi
poza kadłub; rdzeń, mostki, silniki, ładownie i zbiorniki stoją na stałych miejscach dla klasy i kadłuba (wolne tylko
w projekcie od zera). Wzór wyglądu — sprite'y TN: wiązki w rowach maszynowni między płytami, proste i 45°
z zaokrąglonymi kolanami, znikające pod płytami z kołnierzem na wejściu, osprzęt, najgęściej przy rufie.

**Kto z kim** (`hullDesignSystems.js`, czysty graf z listy modułów):

- PALIWO (rury): **dopływ** — każdy zbiornik → najbliższy reaktor; **do silników** — reaktor → każda gondola MAIN
  i każda dysza SIDE. Paliwo do silników płynie przez rdzeń.
- PRĄD (kable): reaktor → każde **urządzenie**: wieże i gniazda S / M / L, mostek, gondola MAIN, dysza SIDE, zbiornik
  (pompa), wrota hangaru, ładownia, pierścień i iluminatory (`well`), luk ładunkowy (`hatch` v 0). NIE są urządzeniami:
  kratki (wentylacja bierna), klapy serwisowe TN (`hatch` v 1), naklejki, rowki, rury ręczne.
- Waga trasy (rur / kabli do urządzenia): gondola MAIN 3 (zasilanie, powrót, chłodzenie dyszy), SIDE 1, zbiornik 3;
  kable: wieża L i mostek 2, reszta 1.
- Walidacja (`systemIssues`, ostrzeżenia receptury): brak reaktora, zbiornika, mostka albo MAIN.

**Moduły systemów** (`HD_MODULES`): **zbiornik paliwa** `fuel_tank` (walec poziomy z dennicami we wnęce maszynowni —
pod wnęką wysokość ramy jak pod gondolą; 3–5 obręczy ze śrubami, bursztynowy pas paliwa, króciec na dennicy −x; `v` 1 —
kula), **dysza SIDE** `thruster_side` (gniazdo-sponson przy burcie: wydech wzdłuż +x modułu, obręcz gniazda z ciemną
gardzielą na końcu przy burcie, od strony kadłuba przewód paliwa i kabel; dzwon i płomień rysuje gra w 3D), **ładownia**
`cargo` (rama z pasem ostrzegawczym, dwa skrzydła ze szwem na osi modułu i zazębieniem, żebra, szyny, bursztynowe lampy
w rogach; `v` 1 — klapa z krzyżem). Mocowania dla gry (`hullDesignMounts`): `sideThrusters` (jak `engines.side` edytora
gniazd: deg 0 — wydech na prawą burtę, 180 — na lewą), `cores`, `fuelTanks`, `cargoBays` (jak markery
`reactorCores.js` / `fuelTanks.js` / `cargoBays.js`, względem środka obrazu).

**Sloty presetów** (`hullDesignSystemSlots.js`, dokładane w `hullDesignPreset()` — osobno od funkcji presetów): markery
gry w px PNG sprite'a przeliczone na układ projektu jak obrys TN (skala `HULL_RENDER_PROFILES.length × 0,6 / dłuższy bok
płótna`, środek pudła alfy, oś symetrii; tabela przeliczeń w nagłówku pliku). Moduły systemów presetu mają `lock` —
edytor ich nie przesuwa, nie skaluje i nie usuwa (🔒 w nakładce).

| Okręt | Rdzeń | Mostek | Zbiornik | SIDE (na burtę) | Ładownia |
|---|---|---|---|---|---|
| Custos | preset −20 (automat gry) | preset −46 (w strefie gry) | oś −61 (automat gry) | 1 — tabela gry (x 29,8) | 22 ± 11 (gra: 3,7 ± 27 — nakryłaby gniazdo i kratkę) |
| Hasta | preset −30 | preset −82 (w strefie) | oś −98,5 (automat) | 2 — tabela gry | 31 ± 10 (gra: 3,2 ± 27) |
| Bellator | **−17 r 26** (`REACTOR_CORE_MARKERS`) | preset −205 (w strefie) | **oś −162** (`FUEL_TANK_MARKERS`) | 2 — automat (tabela gry pusta) | 95 ± 42 (gra: 75,7 ± 151 — nakryłaby gniazdo 40) |
| Citadella | preset −230 | preset −300 (strefa gry −387…−325: środek kasztelu z kratą i kapsułami — zostaje) | para ±75 przy komorze reaktora (automat) | 2 — tabela gry | pokłady ładowni gry = rzędy wrót hangarów presetu |
| Colossus | preset −330 | **−160** (strefa gry −238…85; preset −560) | para (−160, ±128) w maszynowni (automat) | 4 — tabela gry (bez dziobowej na skosie i 278 — gniazda) | −441 ± 40 między kratami osi kasztelu (gra: −493 ± 235) |

**Generator** (`buildPipeNetwork`, deterministyczny z `design.seed` + `pipeNet.seed`; wołany z `buildHullField` →
`field.pipeNet`, raster `field.pipeTex`):

1. siatka trasowania (komórka 5 jd) nad kadłubem — przy lustrze tylko burta y < 0, druga to lustro wyniku (gdy każdy
   moduł poza osią ma bliźniaka po drugiej burcie; część na osi bywa niesymetryczna — wtedy sieć na całym kadłubie,
   bez odbicia, inaczej odbita trasa kończyłaby się bez urządzenia). Koszt komórki:
   rów maszynowni 1 (najtaniej przy ścianie płyty), pod płytą 4, przez cudzy moduł 9, oś lustra +2,5, pas 14 jd przy
   burcie + do 1,2 (rośnie ku burcie), < 3 jd od sylwetki zakaz. Głębokość w sylwetce = max(−pole ramy, odległość do
   zewnętrza z transformaty fazowej) — szew stykających się brył (części) nie jest burtą;
2. TRZY SIECI po kolei: rury do silników, rury dopływu, kable. Każda to drzewo od PRZYŁĄCZY reaktora (komórki przy jego
   obrysie): urządzenie (najbliższe sieci pierwsze) dołącza najkrótszą trasą do najbliższego miejsca drzewa tej samej
   sieci albo do wolnego przyłącza reaktora (nowy pień; pnie co ≥ 2 komórki). A* po komórkach (kara za skręt 45° / 90° /
   135° względem kierunku wejścia, heurystyka = odległość do sieci × 1,25 dla rur, × 2,2 dla kabli; odległość
   aktualizowana Dijkstrą na kolejce kubełkowej w promieniu 48 komórek od nowej gałęzi). Komórka przyłącza urządzenia jest
   dla reszty sieci zamknięta — KAŻDA TRASA ma dwa prawdziwe końce (urządzenie i węzeł albo przyłącze reaktora).
   PRZYŁĄCZA RUR PALIWA WIDAĆ: płyty w pasie 5 komórek wokół silnika, dyszy i zbiornika +5 w koszcie, start trasy w głębi
   rowu przy urządzeniu, a przy urządzeniu z KANAŁEM SERWISOWYM (niżej) — na drugim końcu kanału, z rogami łamanej na
   osi kanału (ostatni odcinek biegnie całym kanałem prosto do urządzenia). Wiązki wcześniejszych sieci są przeszkodą
   dla następnych (+6 w koszcie, ślad w polu wolnego miejsca) — rury i kable we wspólnym rowie leżą obok siebie, krzyżują
   się tylko tam,
   gdzie inaczej się nie da (kabel chowa się pod wiązkę rur);
3. obciążenie krawędzi = suma wag tras od urządzenia do reaktora → wiązka 1 + 1,3 · log2(1 + obciążenie) rur / kabli
   (× 0,5 + 0,5 · gęstość; do 8) — kable gęstnieją przy rdzeniu, rury przy gondolach; rury dopełniają rów do połowy
   szerokości, najwyżej +2 rury ponad obciążenie;
4. biegi (odcinki drzewa między węzłami) → łamane proste: `straightenOctilinear` (schodki → prosty + 45°), `offsetRun`
   (jedno przesunięcie w poprzek na odcinek, luz od ścian i od wcześniejszych sieci), na końcu przy urządzeniu odcinek
   co 45° na 2,5 jd w moduł (przyłącze — dalej rysuje się moduł) w punkt ≥ 6 jd w głąb sylwetki, cały odcinek z zapasem
   (przewężenie przy zaokrąglonym rogu gondoli odpada — wtedy trasa jeszcze raz z innej komórki startu), kolana
   zaokrąglone. Cała szerokość wiązki z zapasem 0,6 jd w sylwetce (głębokość generatora z zapasem komórki pola —
   niezależna kontrola na innej siatce nie wychodzi mniejsza) — inaczej wiązka cieńsza (mniej rur, potem cieńsze rury);
5. osprzęt: rozgałęzienia — skrzynka rozdzielcza / obejma-trójnik (rury), puszka kablowa; wejścia pod płyty — kołnierz
   (rury), przepust (kable); przyłącza urządzeń — kołnierz (dysza SIDE), dławnica kablowa, pompa przy zbiorniku, KOLEKTOR
   na wejściu wiązki do gondoli (blok krótkich rur wzdłuż wiązki tuż za obrysem gondoli); zawory i pompy co ~95 jd rur,
   puszki co ~120 jd kabli; reaktor bez bryły (`v` 1) — rozdzielnia na końcu pnia, gdy widać go z rowu. Limity: 255
   biegów, 255 elementów osprzętu (przycinane parami lustra).

**Kanał serwisowy** (`serviceChannel`, `HD_SERVICE_CHANNEL` w `hullDesignSystems.js`): wycięcie w płytach od strony
kadłuba — przy dyszy SIDE (lokalne −x: 22 jd lub 1,8 · w, pół-szerokość ≥ 7 jd) i zbiorniku (od króćca −x; sloty TN
obracają zbiornik króćcem ku rdzeniowi) zawsze, przy gondoli MAIN (od szyjki +x) wtedy, gdy przy gondoli nie ma rowu
maszynowni (kadłuby z klocków: płyta rufy dochodzi do gondoli) albo gdy wejście rury okazało się niewidoczne — generator
sprawdza każde przyłącze MAIN zaraz po sieci rur do silników (`fuelEndVisible`: pierwsze 3 jd za obrysem i ≥ 60% z 12 jd
w rowie, oś i brzegi wiązki) i wtedy liczy sieć od nowa z kanałem (pola niezależne od kanałów z pamięci pierwszego
przebiegu); lista gondol z kanałem — `net.channels`. Generator traktuje kanał jak rów, kompozytor rysuje w nim
maszynownię (płyty zdjęte, wysokość ramy, obrzeże); kanał gondoli — znacznik +0,25 w kodzie typu modułu. Flota TN: kanał
gondoli tylko przy Bellatorze (−287, ±62) i Haście (−108, ±49,5) — szyjka za wąskim pasem płyty.

**Kontrola** (`pipeNetworkCheck` — testy i panel dema): wolne końce (koniec łamanej poza przyłączem urządzenia, który
nie styka się z innym biegiem), wiązki poza sylwetką (oś ± pół-szerokość bliżej krawędzi niż 0,5 jd; próbka, którą
ostrożny próbnik siatki uznał za płytką — szew sumy brył, komórka zapasu — sprawdzana dokładnie pierścieniami co ¼ jd
w polu ramy, inaczej fałszywe „poza” przy gondolach Hasty z klocków), urządzenia bez
drogi kablem do reaktora, silniki bez drogi rurą do reaktora albo reaktor bez dopływu ze zbiornika, WIDOCZNE
przyłącza rur paliwa (`fuelEnds` — MAIN, SIDE, zbiornik: [widoczne, wszystkie], `fuelHidden`). Wynik grafu:
`net.graph.nodes` (węzeł / przyłącze z indeksem modułu), `run.ends` (węzły końców każdej łamanej, lustro osobno).

**Rysunek** (`hullComposer.js`, `_pipeNet`): bieg ma materiał (0 mix, 1 stal, 2 miedź, 3 KABLE, 4 RURY PALIWA) + 8 ·
„na płytach”. Rury paliwa — jasna stal i miedź (bez rdzy i ciemnej stali: widać je na ciemnej maszynowni przy
silnikach), kołnierze w odcinkach, obejmy co 26 jd; rury ręczne — jak dotąd. KABLE: korytko drabinkowe (szyny po
bokach, szczeble co 3 jd widoczne między kablami), cienkie kable w ciemnej izolacji z połyskiem (pierwszy — grubszy
zasilający), kolorowe opaski co ~9 jd: czerwona, bursztynowa, zielona, biała — BEZ NIEBIESKIEJ (niebieskie albedo
świeci w grze, `hullGlowMask`). Osprzęt: kody 1–9 (skrzynka, kołnierz / przepust, zawór, pompa, kolektor, zaślepka rur
ręcznych, dławnica, puszka kablowa, rozdzielnia) + 16 · „na płytach”. Przy włączonej sieci maszynownia nie ma izolinii
rur (urywały się w rowach jak rury „donikąd”).

**Edytor (demo)**: systemy presetu zablokowane (🔒, komunikat przy próbie przesunięcia / usunięcia), projekt od zera —
wolne; nowe moduły w narzędziu M (dysza SIDE dostaje wydech ku najbliższej burcie); panel „Sieć systemów”: liczba
reaktorów / zbiorników / MAIN / SIDE / urządzeń, biegi kabli i rur, **wolne końce**, **poza obrysem**, bez prądu,
bez paliwa, bez trasy; walidacja kompletu w recepturze; **graf sieci** (I): linie źródło → odbiornik (kable żółte,
rury do silników pomarańczowe, dopływ zielony, odbiornik bez trasy — czerwony krzyżyk).

**Koszt** (generator na gotowym polu, minimum z 9 przebiegów na przemian ze starym generatorem, ta sama maszyna
obciążona innymi programami, 2026-10-20): Custos 38 ms (stary 65), Hasta 69 (82 — z kanałem gondoli: dwa przebiegi),
Bellator 64 (72 — dwa przebiegi), Citadella 52 (62), Colossus 64 (58); w przeglądarce (demo, pojedynczy wypiek)
63–123 ms; kontrola sieci ~10–20 ms (tylko przy pełnym wypieku). Test pilnuje pracy A* (rozwinięte komórki ≤ 1,5 ×
komórek siatki; dziś 0,4–0,8). Pipeline'y synchroniczne: 0.

**Narzędzia**: `node scripts/webgpu/kreator-kadluba-demo.mjs --tylko custos,hasta,bellator,citadella,colossus --etapy
ab,rury` → `<okręt>-a|b-rufa.png`, `<okręt>-a-rufa-bez.png` (bez sieci), Citadella `citadella-a-zgloszenie.png` (kadr
zgłoszenia: gondole, kolumna TERRA NOVA, kasztele) i `citadella-a-zgloszenie-edytor.png` (z nakładką i grafem sieci);
w raporcie zrzutu `siec` — wolne końce, poza obrysem, bez prądu / paliwa. Testy: `tests/hullDesignNetwork.test.mjs`
(graf, sloty, zero wolnych końców, pełna szerokość w sylwetce, zasilanie i paliwo, symetria, determinizm, koszt) i `rury:
…` w `tests/hullDesign.test.mjs` (format rur ręcznych, raster, rufa gęstsza niż dziób, proste wiązki).

**Do decyzji / dalej**: rury ręczne presetów kończą się zaślepkami (Citadella: rdzeń dziobu — ozdobny walec, nie
trasa); czy kable i rury mają kiedyś znaczenie w rozgrywce (przecięty kabel = urządzenie bez prądu) — etap 2; sloty TN
liczone na obrysie sprite'ów — po klockach (etap 1B) do sprawdzenia (tabela wyżej); ładownie gry na Custosie, Haście,
Bellatorze i Colossusie nakrywają moduły presetów — w kreatorze są mniejsze / przesunięte.

## Kasztele (`src/game/hullDesign/hullDesignCastles.js`)

Prośba użytkownika: „pomost o nieregularnych kształtach, które decydują o wyglądzie frakcji — Terra Nova rozłożyste
hulle z widocznymi rurami i podziałem na sekcje; nie wiem, jak nazwać te wzniesienia jak tył Citadelli”. Nazwa:
**kasztel** (jak nadbudówka rufowa żaglowca). Kasztel to blok-trapez na płytach albo lity:

- obrys piętra 1: prostokąt z fazami rogów — od burty `taper` (osobno róg dziobowy `taperF` i rufowy `taperB`, do
  prawie całej wysokości — blok-trapez jak kasztele Citadelli), od osi lekko (`taperIn`); kasztel na osi
  (|y| < 0,35 h) — symetryczny, bez kopii lustra;
- piętro 2 (`tiers` 2): węższe, przycięte do poziomu piętra 1; `high: 'out'` — wysoka część od burty (schodek w dół ku
  osi), `'in'` — przy osi; `split` — jaką część wysokości kasztelu zajmuje (0,4: górna półka z kratą jak kasztel
  rufowy Citadelli; kasztel na osi przy `'out'` dostaje dwie półki, po jednej przy każdej burcie; 1 — prawie cały);
- `clip: 1` — kasztel rośnie tylko na płytach pancerza (krawędzie z płyt obrysu — Colossus, wieże Bellatora i Hasty);
  bez `clip` — LITA bryła, przykrywa szczeliny obrysu pod sobą (rufa Citadelli: obrys dziedziczył ciemne szczeliny,
  więc przycięte kasztele się nie czytały);
- automat szczegółów: kratka-radiator na górnym piętrze (`vent`), iluminator (`port`), klapy na stopniu (`hatches`) —
  presety TN stawiają je ręcznie z siatek sprite'ów (`vent: 'none'`, `hatches: 0`).

Rozwinięcie (`expandHullDesign`) zamienia kasztel na wielokąty pięter i moduły — reszta kreatora o kasztelach nie
wie. Presety: Citadella — 4 lite kasztele rufowe (kolumna z pionowym napisem, jej górny blok z kratkami, wysoki
kasztel z półką i kratą, centralny trapez na osi z półkami i iluminatorami), Colossus — 5 kasztelów rufowych na
płytach, Custos / Hasta / Bellator — szczyty wież rufowych. Demo: narzędzie **Kasztel (Q)** (przeciąganie — przesuń,
kółko — skala), przełącznik „kasztel na płytach” (nowy kasztel z `clip: 1`).

## Klocki (`src/game/hullDesign/hullDesignBlocks.js`)

Prośba użytkownika (2026-10-20): „trójkąty prostokątne, różne kształty, z których gracz ułoży statek — lotniskowca Terra
Novy dziś sam nie odtworzę”. Klocek to bryła z palety prostych kształtów; z tych samych klocków gracz i presety składają
każdy kadłub (plan: `docs/PLAN-KREATOR-STOCZNIA.md`).

**Format**: `{ kind: 'block', shape, x, y, w, h, rot, flip, level, op, gap, mirror, … }` w `shapes`:

| Pole | Co |
|---|---|
| `shape` | `rect` — prostokąt, `c: [4]` — faza osobno na każdy róg (lewy-górny, prawy-górny, prawy-dolny, lewy-dolny); `trap` — trapez: górna krawędź wcięta o `a` z lewej i `b` z prawej (ujemne — wysunięta; równoległobok: `a = −b`); `tri` — trójkąt, wierzchołek `a` od lewego rogu górnej krawędzi (0 — prostokątny, `w / 2` — klin); `arc` — łuk `arc` 360 (koło / elipsa w pudle), 180 (półkole na dolnej krawędzi), 90 (ćwiartka z rogiem w lewym-dolnym), `ri` — pierścień (promień wewnętrzny / zewnętrzny) |
| `x`, `y`, `w`, `h` | środek i PEŁNE wymiary pudła w układzie klocka [j.] (inaczej niż `rect` i kasztele — pół-wymiary) |
| `rot`, `flip` | obrót [rad] przyciągany do 45°; odbicie lewo-prawo w układzie klocka (przed obrotem) |
| `level`, `op` | poziom (domyślnie 1 — pancerz), `cut` — wycięcie (na poziomie L usuwa poziomy ≥ L) |
| `gap` | szczelina płyty [jd] (domyślnie 12; 0 — płyta scala się z sąsiadem) |

Paleta (`HD_BLOCK_PALETTE` — ustawienia czterech rodzajów, 22 kształty w grupach `HD_BLOCK_PALETTE_GROUPS`):
**proste** — kwadrat, prostokąt, belka, prostokąt ze ściętymi rogami, ze ściętym rogiem, grot (pięciokąt), sześciokąt,
ośmiokąt, romb (sześciokąt, romb i grot to prostokąt z fazami do połowy krótszego boku); **skosy i kliny** — trójkąt
prostokątny, klin, kolec (długi klin), trapez prostokątny, trapez równoramienny, równoległobok; **łuki** — koło, owal,
półkole, ćwiartka koła, pierścień, łuk (półpierścień), narożnik łukowy (ćwierć pierścienia). Nowy kształt = wpis palety
z grupą i rozpoznanie w `hullBlockPaletteId` (po parametrach i proporcjach; test: każdy wpis rozpoznaje się jako on sam);
nowy rodzaj tylko wtedy, gdy parametry nie wystarczą.

**Siatka a `detail`** (decyzja 1A): klocki leżą w j. świata na siatce projektu `grid` — krok ustalany przy tworzeniu
projektu z detalu (`hullDesignGridStep`: ~4 jd, potęga dwójki) i zapisany w projekcie. Suwak detalu zmienia gęstość detalu
(płyty, nity, rury, szerokość rowów), ale nie rozmiar okrętu ani położenie klocków (gdyby klocki były w jd, zmiana detalu
skalowałaby okręt). Ta sama paleta służy fregacie (siatka 0,5 j.) i superkapitałowi (4 j.): jednostka palety to
wielokrotność dwóch kroków siatki najbliższa ~24 jd.

**Rozwinięcie** (`expandHullBlocks` z `expandHullDesign`, w miejscu PIERWSZEGO klocka na liście brył) — klocki znikają,
zostają zwykłe wielokąty, więc fazy, poziomy, pola, sieć rur i kompozytor działają bez zmian:

- **rama** (poziom 0, sylwetka) — suma pełnych obrysów wszystkich klocków dodających i ich kopii lustra,
- **płyty** poziomu L — suma płyt klocków z poziomem ≥ L. Płyta klocka to jego obrys bez pasa `gap / 2` jd wokół
  SĄSIEDNICH klocków-płyt (różnica z sąsiadami poszerzonymi o pół szczeliny; ostre szpice poszerzenia ścięte): między
  sąsiadami zostaje rów maszynowni `gapA / 2 + gapB / 2` — tędy pójdą rury i kable (etap 1C). Klocki nachodzące na siebie
  dają jedną płytę, klocek ramy (poziom 0) nie jest sąsiadem (płyta dochodzi do niego — klocek ramy to maszynownia). Przy
  burcie płyta kończy się 1,5 jd przed sylwetką (przycięcie do pola ramy: `clip: 0`, `clipIn`). Wartości z obrysu
  sprite'ów TN: rów między płytami — mediana 16–23 jd, dolny kwartyl 10–15 (domyślne 12); płyta przy burcie — mediana
  0,7–2,4 jd od sylwetki,
- **wycięcia** — suma klocków-wycięć z poziomem ≤ L (tną wszystkie klocki dodające).

Sumy są geometryczne (`polygonUnion`, `polygonDifference`): krawędzie tnie się w punktach przecięcia, kawałek zostaje, gdy
leży poza innymi wielokątami, wspólna krawędź o przeciwnym kierunku (styk) znika z obu stron, reszta sklejona w pętle.
Suma przez `min` pól dawałaby szew: na wspólnej krawędzi dwóch stykających się brył pole = 0, a kompozytor liczy profil
płyty wprost z pola (rowek w płycie, w alfie półprzezroczysta kreska).

**Koszt** (Node, pole bez sieci rur / z siecią): fregata z klocków — rozwinięcie 3,8 ms, pole 162 / 212 ms; 105 klocków
(210 z lustrem) w skali Colossusa — rozwinięcie 26 ms, pole 275 / 264 ms. W demie (RTX, headless) wypiek fregaty
0,43 s razem; pipeline'y synchroniczne w klatkach: 0.

**Strażnik „bez czitowania”** (`isPlayerBuildable(design)` w `src/game/hullDesign/hullDesignBuildable.js` → `{ ok,
violations }`): dopuszcza klocki z parametrami na siatce (wymiary i parametry co krok, krawędzie pudła na siatce przy
obrocie co 90°, środek co pół kroku przy 45°), wielokąt-pióro do 16 pkt na siatce bez otworów, kasztele, gotowe części,
moduły, naklejki, rowki i rury do 16 pkt, bloki 60 j., sieć rur; limity liczby elementów (`HD_BUILD_LIMITS`). Odrzuca obrys
sprite'a (wielokąty ze standaryzacją `reg`, setki punktów, otwory) i dawne bryły `circle` / `rect`. Przechodzą
wszystkie presety (test); dawne bryły w presetach Orbis, Atlas II, Hasta-D i Szakal są zamienione na klocki (koło
z wycięciem → klocek-pierścień, prostokąt z łukiem `r` → prostokąt z fazami).

**Spójność ramy** (`hullFrameIntegrity(field)` w `hullDesignGeometry.js` → `{ pieces, holes }`, pole i pudło każdego
kawałka) — kontrola konstrukcji osobna od strażnika: składowe wnętrza poziomu 0 na siatce pola (4-sąsiedztwo) i składowe
zewnętrza bez styku z brzegiem siatki (szpary na wylot). Poprawny kadłub: 1 bryła, 0 otworów — test na wszystkich
presetach (także drobiny). Panel klocków w demie pisze „⚠ kadłub w N kawałkach” / „⚠ M szpar na wylot” z miejscem
(liczone raz na zbudowane pole).

**Preset `klocki`** — fregata TN z 10 klocków (połowa okrętu, lustro robi drugą burtę): rufa-nadbudówka na osi ze ściętymi
rogami, skrzydła rufy, grzbiet i burty z dwóch płyt każda, kliny dziobu (trapez), klocek ramy między klinami
(maszynownia), nadbudówka burty z iluminatorem, wieża mostka; moduły i naklejki jak w presetach TN.

## Gotowe części (`src/game/hullDesign/hullDesignParts.js`)

Odpowiedź na „brakuje kształtów kadłuba, mostka, modeli innych niż proste”: złożone elementy w stylu TN stawiane jak
moduł (skala, obrót, lustro, przesunięcie poziomów): wieża mostka, mostek schodkowy (3 piętra), mostek klinowy, dziób
z rozwidleniem, dziób klinowy, blok silników (3 gondole), silniki blokowe (Colossus), rufa (2 bębny), sekcja kadłuba,
sponson, rząd hangarów, blok wieży, grzbiet z portami, port. Presety `tnparts` (fregata z części na ramie z bloków)
i `tnparts2` (krążownik wyłącznie z części). Nowa część = wpis w `HD_PARTS` (bryły, moduły, naklejki w jej
układzie przy skali 1 ≈ detail 0,6).

## Klasy okrętów: mostek, rdzeń, gniazda broni (etap 2 — `src/data/shipClasses.js`, `hullDesignClass.js`)

Propozycja z pomiarem floty: `docs/PROPOZYCJA-KLASY-MOSTEK-RDZEN.md` (przyjęta przez użytkownika 2026-10-21: krążownik
jako klasa III, lotniskowiec to rola w klasie V, Atlas poza drabiną, miękki limit mocy rdzenia, twarde limity mostka,
liczby z tabel). Wdrożenie 2026-10-21 — kreator i czyste dane; gra przyjdzie w etapie 3.

**Klasa = poziom mostka (I–VI)** — twarde limity. Projekt ma `bridgeLevel` (0 — najniższa klasa, w której mieszczą się
powierzchnia i gniazda) i `coreLevel` (0 — jak mostek; najwyżej mostek + 1 — komora rdzenia).

| Klasa | Limit powierzchni [j.²] | Gniazda (ciężkie) | Broń do | Wzór TN: powierzchnia, gniazda (ciężkie) |
|---|---|---|---|---|
| I Fregata | 10 000 | 12 (7) | S | Custos 6 381 (64%), 4 (2) |
| II Niszczyciel | 32 000 | 22 (13) | M | Hasta 18 373 (57%), 8 (4) |
| III Krążownik | 90 000 | 26 (15) | M | — (Hasta-D z kreatora 63 141) |
| IV Pancernik | 200 000 | 38 (22) | L | Bellator 165 292 (83%), 31 (13) |
| V Kapitał | 420 000 | 44 (26) | L | Citadella 352 131 (84%), 35 (20) |
| VI Superkapitał | 900 000 | 60 (32) | Capital | Colossus 721 631 (80%), 56 (24) |
| VII Drednot — tylko NPC (§ „Drednoty”) | 15 000 000 | 80 (48) | Capital + superbroń | Drednot TN 13 130 399 (88%), 67 (47) |

**Rdzeń = moc [MW]** — limit miękki. Pobór: utrzymanie kadłuba `0,07 · powierzchnia^0,6`, tarcza, broń, hangary.
Urządzenia ponad moc gasną według kolejki priorytetów (gracz ją zmienia), zapas mocy idzie w napęd: przyspieszenie
× 0,7 (zapas 0) … × 1,2 (zapas ≥ 40% mocy), liniowo (`driveMultiplier`).

| Rdzeń | Moc — kalibracja (wdrożona) | Moc — propozycja | Wzór na swoim rdzeniu: utrzymanie + tarcza + broń NPC = pobór (zapas) |
|---|---|---|---|
| R1 | 45 | 65 | Custos 13,4 + 6,7 + 14,0 = 34,1 (24%) |
| R2 | 100 | 180 | Hasta 25,3 + 12,7 + 44,0 = 82,0 (18%) |
| R3 | 185 | 280 | — (średnia geometryczna R2 i R4) |
| R4 | 330 | 450 | Bellator 94,6 + 47,3 + 122,0 = 264,0 (20%) |
| R5 | 450 | 700 | Citadella 149,0 + 74,5 + 138,0 = 361,5 (20%) |
| R6 | 1 150 | 1 500 | Colossus 229,1 + 114,6 + 558,0 = 901,7 (22%; promień śmierci 400 MW, bez niego 44% mocy) |
| R7 (NPC, 2 rdzenie) | 6 000 | 4 800 (brief, 5,4 km) | Drednot TN 1 306 + 653 + 240 (projektory) + 2 592 = 4 791,5 (20%) |

Kalibracja na PRAWDZIWYM domyślnym uzbrojeniu NPC (`equipNpcWeapons` w `index.html`: gniazda z edytora gry, najwyżej
`SHIPS[rama].spec` na typ, wybór po kącie; Terra Nova — `railgun_mk2` 8 MW, `laser_pd_mk1` 3 MW, rakiety, promień śmierci;
hangary lotniskowca latają wszystkie — 5 MW). Moc = pobór / 0,8. Propozycja liczyła typowe uzbrojenie klasy z median
na wszystkich gniazdach (ciężka broń L 14 MW) i bez tarczy — stąd ~30% więcej. Ten sam Bellator z typową bronią we
wszystkich 31 gniazdach pobiera 444 MW (135% R4) — przy miękkim limicie gaśnie wtedy końcówka kolejki.

**Pobór gniazda** (`mountPowerMW`): broń przypisana → `energyCost` (`src/data/weapons.js`); `weapon: ''` (puste) → 0;
bez pola → TYPOWA broń: mediana `energyCost` broni typu i rozmiaru (bez broni tylko-NPC): główne S / M / L 4 / 7,5 / 14
(Capital — jak L, broni głównej Capital nie ma), pomocnicze 3 / 4 / 8 / 14, specjalne 12 / 22 / 40 / 31, wbudowane 200
(Hexlance), hangar 5. Rakiety nie mają `energyCost` (zasila je amunicja) — wyrzutnia bierze 2 MW (`MISSILE_MOUNT_MW`).
**Tarcza** (rozstrzygnięcie): generator tarczy to urządzenie okrętu, nie moduł kreatora; pole obejmuje cały obrys, więc
pobór = 0,5 · utrzymanie (rośnie z powierzchnią); w kolejce mocy stoi jak broń (domyślnie pierwsza).

**Kolejka mocy** (`shipPowerBalance`): utrzymanie zawsze pierwsze; potem kategorie w kolejności `powerPriority`
(domyślnie tarcza, pomocnicze (obrona punktowa), główne, specjalne, wbudowane, rakietowe, hangary), w kategorii —
w kolejności gniazd. Urządzenie, które się nie mieści, gaśnie, mniejsze dalej w kolejce mogą się jeszcze zmieścić.
Utrzymanie ponad moc — okręt bez zasilania (wszystkie urządzenia sieci zgaszone).

**Gniazda broni** — moduł `mount` `{ slot: main | aux | missile | special | builtin, size: S | M | L | Capital, weapon }`;
wieże `turret_s / m / l` to gniazda główne S / M / L, wrota hangaru (`hangar`) — gniazda hangarowe (`hullDesignMountOf`).
Wygląd (podstawa pod wieżę gry, wieżę rysuje gra): główne, specjalne i wbudowane — kapsuła TN (ośmiokątna rama, właz),
pomocnicze — okrągła płyta z rowkiem obrotnicy, rakietowe — pokrywa wyrzutni (2 × 2 komory); promień w jd na typ
(`HD_MOUNT_RADIUS_DU`: 22 / 26 / 30 / 13 / 15). Gniazda są urządzeniami sieci (kabel z rdzenia do każdego).

**Gniazda floty TN** = pełne zestawy z gry (`SHIP_EDITOR_DEFAULTS.ships` — frigate, destroyer, battleship,
terran_carrier, terran_supercapital; te wpisy czyta gra dla NPC i gracza). Liczy je `node scripts/kreator-gniazda-tn.mjs
[--zapisz]` → blok `HD_PRESET_MOUNTS` w `hullDesignSystemSlots.js` (dane, nie rachunek przy wczytaniu):

- przeliczenie px PNG → projekt jak sloty systemów; duplikaty edytora (dwa markery jednego typu ≤ 3 px — podwójne
  kliknięcie: Custos 1, Citadella 5) → jedno gniazdo;
- pary burt (ten sam typ, odległość (x, |y|) ≤ 10% długości) → para w lustrze w średnim położeniu; gniazdo przy osi → na
  osi; bez pary → na swojej burcie (`g1`; Bellator ma po burtach 7 / 6 gniazd głównych i 6 / 7 pomocniczych — jego sieć
  liczy się bez lustra);
- gniazdo w zasięgu kapsuły wieży albo pierścienia / ramy presetu SIADA w jej środku (sprite ma tam gniazdo): wieże
  presetu znikają wszystkie, pierścienie pod gniazdami — z listy `drop` (Colossus: 8 ośmiokątnych ram to gniazda
  rakietowe, specjalne i wbudowane — promień śmierci siada na ramie dziobu, 57 j. za markerem z czubka dziobu);
- reszta dosunięta do najbliższego wolnego miejsca: podstawa cała w kadłubie, z odstępem od modułów, kanałów serwisowych
  i innych gniazd, najlepiej na płycie (kratki i klapy TN — miękkie przeszkody). Przesunięcia: przeważnie 0–15 j.,
  największe — Colossus: gniazdo pomocnicze przy dziobie 48 j., specjalne przy dyszy SIDE 41 j.;
- rozmiar = rozmiar broni kadłuba w grze (`WEAPON_TIER_BY_HULL`: S / M / L / L / Capital); broń = domyślne uzbrojenie NPC
  (gniazda bez broni NPC — puste: tak gra zostawia nadwyżkę gniazd ponad `spec`); broń za duża na gniazdo → ta sama
  rodzina w rozmiarze gniazda (NPC Custos nosi `railgun_mk2` M w gniazdach S — w kreatorze Tempest Ion S).

| Okręt | Markery edytora | Gniazda | główne / pomocnicze / rakietowe / specjalne / hangary / wbudowane | Uzbrojone przez NPC |
|---|---|---|---|---|
| Custos | 5 | 4 | 2 / 2 / – / – / – / – | 4 |
| Hasta | 8 | 8 | 4 / 4 | 8 |
| Bellator | 31 | 31 | 13 / 14 / 4 | 22 |
| Citadella | 40 | 35 | 8 / 15 / – / 2 / 10 (wrota) | 26 |
| Colossus | 56 | 56 | 14 / 24 / 8 / 9 / – / 1 | 33 |

Propozycja wzięła dla Custosa, Hasty i Bellatora `SHIPS[…].spec` (10 / 20 / 27 gniazd), bo szukała kluczy
`terran_frigate` itd. — edytor gniazd gry trzyma je pod `frigate`, `destroyer`, `battleship`. Bellator z 31 gniazdami
zajmuje 97% limitu klasy IV (propozycja zakładała 60–85%).

**Klasy presetów** (`HD_PRESET_CLASS`): TN i fregata z klocków — decyzja użytkownika (Custos I/R1, Hasta II/R2, Bellator
IV/R4, Citadella V/R5, Colossus VI/R6, klocki I/R1 — jej wieża M dostaje gniazdo S), reszta — najniższa klasa z
powierzchni i gniazd (Hasta-D III, fregata i krążownik z części IV, Orbis i Szakal V); Atlas II (1,05 mln j.²) — poza
drabiną jak Atlas (`HD_PRESET_OUTSIDE_LADDER`); `empty` — gracz wybiera.

**Martwe kable** (`markPipeNetPower`, `applyHullDesignPower`): drzewo sieci zasilania od przyłączy reaktora — bieg jest
martwy, gdy za nim nie ma urządzenia z prądem; bieg z kopią lustra, którego burty różnią się stanem, dzieli się na dwa.
Trasy się nie liczą od nowa (sieć bez oznaczeń w `pipeNet.base`), raster tak. Kompozytor: `R2.w` biegu = materiał
+ 8 · na płytach + 16 · martwy — szara izolacja, bez opasek. Kable do gniazd wchodzą zwykle pod płyty, więc martwe
widać głównie w rowach przy rdzeniu i w nakładce edytora (gniazda bez prądu — czerwone). Kontrola sieci
(`pipeNetworkCheck`) na sieci z martwymi biegami — 0 wolnych końców, 0 wiązek poza obrysem.

**Demo — panel „Klasa okrętu” i „Gniazda broni”**: wybór mostka (auto / I–VI) i rdzenia (poziomy ponad mostek + 1
nieaktywne), paski powierzchni, gniazd i gniazd ciężkich wobec limitu, rozmiar broni, bilans (utrzymanie + tarcza +
broń wobec mocy, zapas, mnożnik napędu, niedobór i zgaszone gniazda), kolejka priorytetów (▲ ▼ — tylko kategorie obecne
na okręcie). Typ i rozmiar nowego gniazda (narzędzie Moduł → Gniazdo broni), edycja zaznaczonego gniazda (typ, rozmiar,
broń: typowa / pusta / lista broni pasujących do gniazda z poborem). TWARDE LIMITY: gniazdo ponad limit gniazd albo
gniazd ciężkich, gniazdo ponad rozmiar klasy i mostek niższy niż kadłub — odmowa z komunikatem przed akcją; każda inna
akcja (klocki, powiększanie, przesunięcie przez oś, zmiana typu) jest sprawdzana po przeliczeniu pola (`classGuard`):
gdy któryś limit jest bardziej przekroczony niż przed nią, projekt wraca do ostatniego w limitach (wpis historii znika)
i panel podaje powód. Projekt wczytany ponad limit (Atlas II) da się zmniejszać, nie powiększać. Haki zrzutów:
`__kreator.klasa` (`setBridge`, `setCore`, `setPriority`, `addMount`, `select`, `state`).

**Sprawdzanie**: `node --test tests/shipClasses.test.mjs tests/hullDesignClass.test.mjs` (dane i rachunek; presety
w limitach, gniazda TN zgodne z edytorem gry, broń = NPC, kalibracja ~20% ± 5%, martwe kable, straż limitów); zrzuty
`node scripts/webgpu/kreator-kadluba-demo.mjs --etapy klasa --out .tmp/kreator/klasa` → `klasa-*.png` (panel przy
Bellatorze i Colossusie, gniazda w kadrze i zbliżeniu, Bellator na R2 — martwe kable i ten sam kadr na R4, odmowy
limitów Custosa; liczby w `raport.json` → `klasa`).

**Do gry (etap 3)**: bilans mocy na okręcie (gaśnięcie broni, tarczy i hangarów wg priorytetu, napęd z zapasu),
`energyCost` broni zacznie coś znaczyć; gniazda z projektu zamiast `SHIP_EDITOR_DEFAULTS` (`hullDesignMounts` daje
już typ, rozmiar i broń); NPC — wybór gniazd po `spec` zostaje albo przechodzi na pobór mocy.

## Drednoty (klasa VII, tylko NPC — `docs/BRIEF-drednot.md`)

Preset `dreadnought` — okręt z pliku `src/game/hullDesign/warships/dreadnought.js` (2026-11-13), do oceny użytkownika;
gra go jeszcze nie zna (etap E1 briefu). Stan i zasady — reguła `kreator-kadlubow` § „Drednoty: klasa VII tylko dla NPC”.

**Skala (decyzje użytkownika).** 2026-10-21: drednot 5–6 km (pierwsza wersja — sztylet 5 420 × 1 684 j.). 2026-11-12:
sylwetka ze wzoru użytkownika (grot z zębami: długie ostrze, skrzydła z kolanem, dwa zęby wygięte ku rufie, kolec
rufy, silniki w wycięciach, rów maszynowni wzdłuż osi). Przed budową porównanie skali w grze (planety ringów
w płaszczyźnie gry są ściśnięte — Ziemia r 37 800 j.): kanon wzoru 17 km = 45% promienia Ziemi, 59 mln j², ~262 tys.
węzłów belek, 8× limit klasy VII, tekstura ponad sufit 8 192 px. 2026-11-13: **8 km** — limit klasy VII podniesiony do
15 mln j².

| Długość | Wymiary [j.] | Powierzchnia | Węzły belek | Teksele / j. | Kadr Atlasa 9 km | Promień Ziemi |
|---|---|---|---|---|---|---|
| 5 400 | 5 400 × 2 570 | 6,0 mln j² | 26 tys. | 1,2 | 60% | 14% |
| **8 000 (wybór)** | 8 000 × 3 816 | 13,1 mln j² | 59 tys. | 1,02 | 89% | 21% |
| 17 000 (kanon wzoru) | 17 000 × 8 100 | 59 mln j² | 262 tys. | 0,48 przy 8 192 px | 189% | 45% |

**Kadłub** (8 001 × 3 819 j., 13 130 399 j.² — 88% limitu, 58 808 węzłów): rama z 12 klocków (ostrze — trójkąt obrócony
o 90°, burta 1 : 4; skrzydło z trzech pasów; tył za skrzydłem, zęby i kolec rufy — trapezy obrócone o ±90° z dowolnym
skosem na siatce 4 j.), płyty: szpic i dziób od burty do burty, pas burtowy ostrza (równoległoboki) i schodkowy pas
wewnętrzny nad rowem osi, w rowie grzbiet dziobu, pokład-klin i grzbiet rufowy, skrzydła (nasada, zasobnik z
nadbudówką), płyty tyłu, zęby z poprzecznym rowem przy dyszy SIDE. 57 klocków na połowę, 1 kasztel, `isPlayerBuildable`
i rama w jednym kawałku — tak. Zgodność ze wzorem: obrys w podglądzie (`.tmp`, nakładka wzoru) różni się pasmami
1–2% wzdłuż burt.

**Gniazda (brief § 4.2)**: 67 (ciężkich 47) — wbudowane Capital 1 (emiter na osi przed rowem; bez broni — superbroń klasy
1 000 MW), specjalne Capital 12 (Yamato, pas burtowy ostrza), główne L 16 (Helios × 8 w pasie wewnętrznym, ciężkie
autodziała × 8 — w tym 4 na zębach w rufę), specjalne L 10 (jony × 6 na zasobnikach skrzydeł, promienie ściągające × 4),
pomocnicze L 14 (CIWS Mk II × 8, flak L × 6), rakietowe L 6 (torpedy oblężnicze × 4 w szpicu, wyrzutnie rakiet × 2 na
grzbiecie), hangary 8 (wrota w płytach tyłu). **Systemy (§ 4.4)**: 2 rdzenie w obudowach R7 (r 64 j.) na pokładzie-klinie,
mostek główny poziomu VI na grzbiecie rufowym, 2 pomocnicze V w skrzydłach, 4 zbiorniki przy wycięciach, 8 gondol MAIN
w wycięciach (4 na wycięcie), 12 dysz SIDE (burta ostrza, krawędź natarcia skrzydła, burta za skrzydłem, ząb — dysze
obrócone wzdłuż normalnej skośnej burty), 4 generatory tarczy (dziób i rufa na osi, nasady skrzydeł), 2 projektory studni
w rowie osi. Sieć: 129 biegów, 468 elementów osprzętu (numer 16-bitowy), 0 wolnych końców i wiązek poza obrysem,
przyłącza paliwa widoczne. R7 = 6 000 MW: utrzymanie 1 306 + tarcza 653 + projektory 240 + broń 2 592 = 4 792 MW (20%).

**Skala detalu** — `detail` 1,5 j./jd; obraz 8 192 × 3 925 (sufit kompozytora, 1,02 teksela/j. → ~1,5 teksela/jd jak
Colossus). Budowa (worker kreatora, RTX, headless 1600 × 900, `kreator-kadluba-demo.mjs --etapy drednot --detale
1.2,1.5,4.7`; zrzuty `dreadnought-detal-*.png` — ten sam kadr burty):

| detail [j./jd] | Pole (teksele) | Worker: geometria / sieć / fizyka / razem | Kompozytor z odczytem | Ciało gry | Razem |
|---|---|---|---|---|---|
| 1,2 | 4 700 × 2 259 | 1 065 / 605 / 294 / 2 409 ms | 423 ms | 436 ms | 3 412 ms |
| **1,5 (wybór)** | 3 760 × 1 807 | 805 / 464 / 297 / 1 915 ms | 403 ms | 469 ms | 2 841 ms |
| 4,7 (= długość / 1 700) | 2 820 × 1 356 | 411 / 348 / 324 / 1 297 ms | 209 ms | 566 ms | 2 105 ms |

**Pamięć** (detal 1,5): cele kompozytora 1 104 MB (36 B/teksel: GEO, BASE, EMIS RGBA16F + SURF, ALB, EOUT RGBA8; Colossus
95 MB), tekstury pola i sieci ~233 MB, odczyt CPU (albedo, mapa powierzchni, emisja) 368 MB, sterta JS dema ~1,3 GB
(z ciałem 59 tys. węzłów). W grze (E1) zostaje sprite 8 192 × 3 925 RGBA8 ~123 MB (+ mipmapy ~164 MB) i mapa powierzchni
— ponad widełki briefu § 7.1 (65–120 MB): do rozważenia wypiek w niższej rozdzielczości dla gry albo mapa w kafelkach.
Pipeline'y synchroniczne: 0, błędy strony: 0.

## Płynność edycji i malowanie barwami nacji (2026-10-23)

Prośba użytkownika (2026-10-23): „sam generator jest znacznie lepszy, ale byle zmiana muli strasznie — jakieś algorytmy
muszą mocno liczyć, gdy się robi zmianę. Teksturowanie daj osobno, żeby można było »malować« barwami nacji: Terra Nova,
piraci itp.”

### Co liczy się kiedy

Każda zmiana przebudowywała wszystko na wątku strony: pole poziomów (150–330 ms), sieć A* (80–225 ms), pakowanie
tekstur float16 w `setDesign` (~70 ms), wypiek z odczytem trzech celów, ciało gry z belkami (20–80 ms, w grze z GPU do
280 ms — odczyt kanwy). Teraz:

| Zmiana | Worker (`hullDesignBuild.js`) | Kompozytor | Ciało gry |
|---|---|---|---|
| barwy nacji, pędzel, naklejki, nadpisania barw | — (ścieżka barw dema) | passy barw BASE / ALB / EOUT | tekstura skóry kopiowana na GPU z celu ALB |
| gniazdo / moduł bez bryły | sieć (geometria z pamięci) | wszystkie passy, tekstury pól bez wysyłki | po puszczeniu |
| klocek, kasztel, suwak detalu, wielokąt | geometria + sieć | wszystkie passy | po puszczeniu |
| przeciąganie (fast) | pole w ½ rozdzielczości, sieć z poprzedniego podglądu | passy bez odczytu, kwad podglądu | — |
| klasa, rdzeń, priorytet mocy | klasa + moc (martwe kable: raster sieci) | wszystkie passy | po zmianie |
| faza płyt, profil fazy, panele, okna, okna → albedo | — (ścieżka wyglądu dema) | wszystkie passy na pakietach ostatniej budowy | albedo i mapa powierzchni kopiowane na GPU; belki bez zmian |
| suwak detalu | geometria + sieć od zera (inna rozdzielczość i pasmo pola) | wszystkie passy | po puszczeniu |
| gęstość sieci | tylko sieć | wszystkie passy | po puszczeniu |

- Worker: `src/game/hullDesign/hullDesignBuild.worker.js` (+ klient `hullDesignBuildClient.js`). Etapy z pamięcią
  po kluczu wejścia (JSON brył rozwiniętych, rowków, modułów…), pakiety tekstur liczone w workerze (float16 tym samym
  algorytmem co `DataUtils.toHalfFloat` — `hullDesignHalf.js`, test bit w bit), przekazywane tablice, na stronę tylko
  to, czego klucz się zmienił. Nowsza praca przerywa starszą na granicy etapu (gdy nowa albo trwająca jest pełna;
  podglądy przeciągania kończą się, żeby obraz nadążał). Kontrola sieci, systemy i spójność ramy liczą się PO obrazie.
- Strona: kompozytor (`setDesign` z pakietami — tekstura na GPU tylko przy nowym kluczu; `render()` bez odczytu),
  odczyt tylko ALB i SURF (emisja na żądanie mapy), ciało gry w osobnych zadaniach z kanw CPU (`willReadFrequently` —
  odczyt kanwy z GPU czekał w `createHull` na kolejkę: 100–280 ms).
- Podgląd przeciągania: `dema/kreator-kadluba-podglad.js` — cele kompozytora wprost na kwadzie w passie gry
  (hullPbrSun z mapą powierzchni i poświata niebieskich paneli), ciało gry ukryte (`hideHexVisual`); bez lakieru,
  samocienia, modelu mostka i lamp — po puszczeniu wraca ciało gry.

### Pomiar (scripts/webgpu/kreator-plynnosc.mjs, A/B naprzemiennie, 2 rundy, rytm 60 Hz)

Długie zadania strony (> 50 ms) przy każdej edycji: przed 1–7 (max 216–616 ms, suma do 1,9 s) → **po 0** we wszystkich
edycjach Custosa, Bellatora i Colossusa. Największa przerwa między klatkami: przed 205–693 ms → po ≤ 37 ms. Obrazy
w trakcie 1 s przeciągania: przed ~5 (każdy = przycięcie strony), po: klocek 10–12, gniazdo 26, suwak 2–5.

Od puszczenia do pełnego obrazu [ms], przed (runda 1 / 2) → po (runda 1 / 2):

| Okręt | klocek | dodaj | usuń | gniazdo | suwak | paleta | cofnij |
|---|---|---|---|---|---|---|---|
| Custos | 444/395 → 372/302 | 425/393 → 308/250 | 411/391 → 52/37 | 422/453 → 172/157 | 408/372 → 299/270 | 368/321 → 28/25 | 341/258 → 50/34 |
| Bellator | 808/532 → 515/404 | 689/443 → 496/387 | 666/477 → 64/59 | 710/520 → 256/230 | 722/483 → 576/431 | 549/442 → 48/36 | 514/426 → 51/32 |
| Colossus | 563/447 → 430/372 | 467/359 → 395/383 | 456/370 → 78/84 | 652/531 → 369/673 | 571/420 → 582/944 | 503/399 → 87/105 | 491/382 → 76/127 |

(„usuń” cofa świeżo dodany klocek — geometria z pamięci; suwak detalu liczy pole i sieć od zera w pełnej rozdzielczości.
Paleta i cofnij w tym pomiarze szły jeszcze pełną budową — ścieżka barw niżej skraca je do ~10–20 ms.)

Sprawdzenie rozrzutu (Colossus, 2 przebiegi po ścieżce wyglądu): gniazdo 275 / 276 ms (worker: geometria z pamięci
0,2 ms, sieć 187 ms — trasy A* do nowego miejsca gniazda), suwak detalu 420 / 395 ms (geometria 95–117 ms + sieć
136–142 ms od zera), suwak fazy płyt 1 / 1 ms (ścieżka wyglądu, 0 długich zadań). Dawne 673 i 944 ms z drugiej rundy A/B
to obciążenie maszyny (sieć 510 ms zamiast ~190 ms, ten sam kod).

Drednot TN klasy VII (5,4 km; lokalne scalenie gałęzi `claude/serene-hodgkin-65a19b` z `main` / z tą gałęzią, bez
commita): długie zadania przed 3–7 (max 790–1453 ms) → po 1–2 (max 113–185 ms — budowa ciała z belkami po puszczeniu),
przerwa klatek 787–1595 → 116–207 ms; od puszczenia: klocek 2062 → 1409, gniazdo 1934 → 779, suwak 1929 → 1390,
paleta 1199 → 360, cofnij 1254 → 376 ms. Scalenie z drednotem: konflikt tylko w `hullDesignSchema.js` (npc /
bridgeLevel — jak w notatce drednota); sufit kompozytora 8 192 px scala się sam.

Obraz pełnego wypieku: albedo bajt w bajt jak w `main` (custos, bellator, colossus, pirate, drednot — także po
rozdzieleniu map i barw).

### Warstwa barw (malowanie barwami nacji)

- **Mapy i barwy w kompozytorze**: GEO, EMIS (bez barwy okien — siła okien w kanale A, barwę dokłada pass barw)
  i SURF zależą tylko od kształtu; BASE (paleta, pędzel, naklejki), ALB i EOUT to passy barw. `setColors(design,
  pędzel)`, `setDecals`, `renderColors()` (3 passy, ~3 ms GPU każdy), `bakeColors()` (passy barw + odczyt albedo).
- **Palety frakcji gry** (`HD_PALETTES`, mapa `HD_FACTION_PALETTE` z `src/data/factions.js`): Terra Nova, Stocznie
  Marsjańskie (rdzawe płyty, karmazyn), Konsorcjum Wewnętrzne (piasek, złoto), Unia Pasa (zużyta szara blacha, żółć
  górnicza), Konsorcjum Zewnętrzne (szarofioletowa, fiolet z czerwonym ≥ 0,25 — nie świeci), Piraci; do tego Atlas
  i Cywilny. Żadna barwa poza oknami nie zapala `hullGlowMask` (test); `glowSafeLinear` ścisza niebieski przy czerwonym
  < 0,25 (zgodnie z maską gry, dawniej < 0,2).
- **Emblematy nacji** (`HD_PALETTE_EMBLEM`, barwa `HD_PALETTE_EMBLEM_COLOR`): TN — orzeł, piraci — skrzyżowane
  kordelasy nad proporcem (BEZ czaszek — decyzja użytkownika), Mars — koło zębate, Konsorcjum Wewnętrzne — słońce,
  Unia Pasa — skała, Konsorcjum Zewnętrzne — pierścień, Atlas — skrzydło, cywilny — bez.
- **Pędzel**: `paint` na klocku albo kasztelu (slot `HD_PAINT_SLOTS` albo '#rrggbb') — płyty w tej barwie zamiast płyty /
  nadbudówki palety; raster na siatce pola (`hullDesignPaint.js`, 2 × 2 próbki, tabela do 15 barw), barwy slotów
  z palety w chwili wypieku (zmiana nacji przemalowuje też pomalowane klocki). `design.paint` (nadpisania wierszy palety)
  zostaje jak było.
- **Stocznia, Malowanie**: „Barwy nacji” — jedno kliknięcie: paleta i emblemat nacji (emblematy poprzedniej nacji
  podmienione w miejscu, bez nich — para na pancerzu za śródokręciem); „Pędzel” — slot (Płyta, Nadbudówka, Linia,
  Akcent, Ostrzegawcze, Maszynownia, Wrota, Silniki), Własna barwa (kolor naklejek), Gumka: klik albo przeciągnięcie po
  klockach i kasztelach, jedno pociągnięcie = jeden wpis cofania.
- **Ścieżka barw dema** (`runColors`): zmiana tylko warstwy barw (`hullDesignShapeKey` bez palety, `paint`, naklejek
  i nazwy — ten sam co pokazany pełny obraz) — bez workera i ciała gry: passy barw, albedo z celu ALB kopiowane na GPU
  do tekstury skóry kadłuba, kanwa CPU odczytem w tle (raz na koniec pociągnięcia). Obraz = pełna przebudowa w tej
  samej palecie (0 różnych bajtów — `kreator-barwy.mjs`, `zgodnosc`).

Pomiar (`node scripts/webgpu/kreator-barwy.mjs`, 60 Hz): zmiana nacji — CPU strony 0,3–8 ms, do końca pracy GPU
6–49 ms (zwykle 9–25 ms; Custos, Bellator, Colossus), bez długich zadań; pociągnięcie pędzlem po 7–13 klockach
~0,1–0,26 s razem z ruchem myszy, bez długich zadań (raster pędzla 5–7 ms na krok). Zrzuty: `<okręt>-nacja-<paleta>.png`,
`<okręt>-pedzel.png`, `<okręt>-stocznia-malowanie.png`.

### W grze, etap 3: jeden projekt, kilka barw (do wpięcia — dziś nic w grze)

NPC różnych frakcji na tym samym kadłubie nie potrzebują osobnych wypieków kształtu: `HullComposer.bakeLiveries(field,
atlas, [{ palette, paint, brush }, …])` liczy mapy raz (pełny wypiek pierwszej barwy: albedo, mapa powierzchni, emisja,
alfa fizyki wspólna), potem dla każdej barwy tylko passy barw i odczyt albedo (~3 passy na GPU + odczyt). Do wpięcia:

1. Przy ładowaniu (jak `prebake` sprite'ów): dla każdego projektu NPC — `bakeLiveries` z paletami frakcji, które go
   używają (`HD_FACTION_PALETTE[npc.faction]`); jedna mapa powierzchni (`HullSurface`, kształt bez barw) i jedna alfa
   fizyki (belki) na projekt, albedo per frakcja (obraz skóry: `visualImage` encji).
2. Klucz tekstury skóry = (projekt, paleta) — `acquireSharedVisualTexture` dzieli ją między NPC tej samej frakcji.
3. Emblemat i naklejki nacji w palecie frakcji (`HD_PALETTE_EMBLEM`) — w `bakeLiveries` przez `design.decals` podany
   do `setDecals` per barwa (dziś wspólne dla wszystkich barw; do dopisania przy wpięciu).
4. Bez kompozytora w grze (np. worker renderu) — albedo barw pieczone w demie / przy budowie paczki i zapisane jak
   sprite'y; mapa powierzchni wspólna.

## Statki cywilne — frachtowce (2026-10-27)

Decyzje użytkownika: rola cywilna na tych samych progach powierzchni I–VI z cywilnymi nazwami klas; frachtowce o RÓŻNYCH
kształtach („średnio mi się podobają te frachtowce z gry”), bez odwzorowania sprite'ów ruchu; paleta „Frachtowiec”;
ładunek jako warianty ładowni i zbiorniki ładunku; zakres — demo kreatora. Stan i zasady: reguła `kreator-kadlubow`
§ „Statki cywilne i ładunek”.

**Rola i klasy.** `role: 'civil'` — nazwy I Prom, II Frachtowiec lekki, III Frachtowiec, IV Frachtowiec ciężki,
V Transportowiec, VI Megafrachtowiec; bez tarczy w bilansie (frachtowce gry bez tarczy i pancerza), bez wymogu broni,
klasa VI bez górnego limitu powierzchni (megafrachtowiec 2542 × 437 j. ma 771 tys. j², a sprite składu w grze 1,93 mln j²).

**Ładunek.** Kontener = kontener gry 16 × 8 j. (`CARGO_CONTAINER`), więc ładowność z kreatora zgadza się z przeładunkiem
w porcie (E12): stelaż kontenerów (`cargo` v 2), zasobniki n × n (v 3), zbiorniki ładunku (`cargo_tank`: walce / kule —
tylko kabel pompy, bez rur do reaktora). Załadunek `cargoLoad` to wygląd: zmiana suwaka ~0,3 ms strony, bez workera.

**Presety (sprawdzarka ✓, testy na wszystkich presetach zielone):**

| preset | wymiary [j.] | pow. [j²] | klasa | ładunek | sylwetka |
|---|---|---|---|---|---|
| Prom | 94 × 64 | 3 633 | I | 4 kontenery (klapa) | „H”: kadłub z przeszkloną sterówką, gondole na wspornikach |
| Kurier | 279 × 128 | 20 282 | II | 40 kont. (zasobniki) | strzała z deltą, zasobniki na skrzydłach, ostry nos |
| Kontenerowiec | 511 × 161 | 62 803 | III | 192 kont. (8 stelaży) | kręgosłup, 4 sekcje stelaży między bramownicami, mostek na rufie |
| Tankowiec | 657 × 117 | 62 332 | III | 208 t (4 kule) | „paciorki na sznurku”: kule w ośmiokątnych kołyskach |
| Masowiec | 841 × 222 | 176 846 | IV | 294 kont. (7 klap) | masywny prostokąt, zaokrąglony dziób, rząd pokryw ładowni |
| Katamaran | 1103 × 494 | 380 734 | V | 616 kont. | dwa kadłuby, pokład ładunkowy między nimi, otwarta zatoka |
| Megafrachtowiec | 2542 × 437 | 771 364 | VI | 1488 kont. + 379 t | „pociąg” sekcji ładunkowych na kręgosłupie, 7 gondol |

Narzędzia: `scripts/kreator-sprawdz-preset.mjs` (warunki testów na jednym presecie + podgląd CPU — 7 projektantów
pracowało równolegle, każdy w swoim pliku, bez przeglądarki), `scripts/webgpu/kreator-frachtowce.mjs` (zrzuty
z kompozytora: okręt, zbliżenie ładunku, załadunek 0,5 i 0; 0 pipeline'ów synchronicznych, 0 błędów strony).

Przegląd niezależny (4 obszary + weryfikacja obalająca): bez błędów wysokiej wagi; poprawione — mostek Kontenerowca na
ramie obudowy reaktora (teraz test na wszystkich frachtowcach), napis Tankowca na kratce, zbyt wąski kil Promu „Od zera”,
nazwy klas wg roli w komunikatach i panelu Warsztatu, odcień kontenerów zależny od hasza załadunku, odwrócone granice
osi krótkiego walca, barwy modułów ładunku ściszane jak `glowSafeLinear`, suwak załadunku (cofanie, puszczenie bez zmiany),
straż limitu przy przełączeniu roli, dopasowanie modułu ładunku do siatki kontenerów w Warsztacie (`hullCargoFit`).

Sprite'y frachtowców gry (dla porównania; skala profilu, pole alfy → klasa): wahadłowiec 64 × 29 j. I, kontenerowiec
299 × 89 II, dalekiego zasięgu 509 × 143 III, tankowiec 509 × 144 III, ciężki 1733 × 590 VI (783 tys. j²),
megafrachtowiec 2712 × 898 (1,93 mln j²); mirror-IoU 0,99+ (ciężki 0,93), oś alfy 13–20 px nad środkiem płótna.

## Statki robocze złomowania (2026-11-10)

Decyzje użytkownika: złomowanie to proces (złapać i usztywnić wrak → wypompować paliwo → zdemontować silniki, reaktor,
bronie → pociąć kadłub); lasery tnące i dźwigi siedzą w zwykłych gniazdach broni; „od góry” i „rampą / paszczą” to różne
sposoby ładowania; sześć statków roboczych. Zakres — demo kreatora (bez wpięcia do gry); ruchome części to modele gry na
mocowaniach, kreator daje kadłub z gniazdami i wygląd „zamknięty”. Stan i zasady: reguła `kreator-kadlubow`
§ „Statki robocze (złomowanie)”.

**Moduły-gniazda** (każdy z gałęzią w kompozytorze i kablem zasilania): `rig` obrotnica wysięgnika (v 0) / dźwigu (v 1)
— zwykłe gniazdo główne, `maw` paszcza, `mill` gardziel młyna (n walców), `ramp` rampa, `damper` gniazdo dampera,
`cargo` v 4 — kosz (ładownia otwarta od góry, widać złom). Paleta „Roboczy”: grafit, stal, żółte pasy ostrzegawcze.

**Presety (sprawdzarka ✓, testy na wszystkich presetach zielone; wymiary sylwetki):**

| preset | wymiary [j.] | pow. [j²] | klasa | gniazda i ładunek | sylwetka |
|---|---|---|---|---|---|
| Złomiarz | 412 × 168 | 58 317 | III | 4 wysięgniki, 2 dźwigi, kosz 92 × 72 j. (70 t) | widły: dwa ramiona z zatoką roboczą 124 × 72 j. |
| Paszcza | 774 × 264 | 174 815 | IV | paszcza 140 × 180 j., komora 272 × 156 j. (510 t) | wieloryb: szeroka głowa ze szczękami, węższy tułów |
| Młyn | 428 × 220 | 65 699 | III | gardziel 64 × 116 j. (3 walce), 2 kosze (160 t), 4 złącza | lej: dziób rozszerzony we wlot |
| Rafineria | 614 × 260 | 121 508 | IV | 6 zbiorników (walce, kule — 201 t), 4 złącza | grzebień: kręgosłup z pomostami zbiorników |
| Frachtowiec z rampą | 1112 × 624 | 539 360 | VI | rampa 124 × 288 j., tunel 640 × 392 j. (3182 t) | samolot transportowy: tunel, nos-elipsa, gondole na wysięgnikach |
| Dźwig | 556 × 392 | 170 998 | IV | obrotnica L r = 80 j., 4 dampery, kosz 84 × 88 j. (72 t) | ponton-ośmiokąt z łapami w narożach |

Komora Paszczy mieści kadłub niszczyciela Hasta (243 × 137 j.), tunel Frachtowca z rampą — pancernik Bellator
(612 × 377 j.); pilnuje tego test na pudłach presetów TN.

**Osprzęt dla gry** (`hullDesignWorkRig`, ułamki długości kadłuba L; x — dziób, y — prawa burta, początek w środku
sylwetki; `front` = 0,5 u wszystkich; pełne tabele: `osprzet.json` ze skryptu `kreator-robocze.mjs`):

| statek | L [j.] | osprzęt |
|---|---|---|
| Złomiarz | 412 | `mounts` [0,4126; ∓0,1408], [0,2379; ∓0,1456], `mountR` 0,0267 · `cranes` [0; ∓0,1675], `craneR` 0,0291 · `hold` [0; 0], `holdSize` [0,2233; 0,1748], od góry |
| Paszcza | 774 | `maw` [0,3915; 0], `mawR` 0,1163, `mawLen` 0,1809 · `hold` [0,022; 0], `holdSize` [0,3514; 0,2016], zamknięta |
| Młyn | 428 | `mill` [0,3972; 0], `millSize` [0,1495; 0,271], 3 walce · `holds` [0,1495; 0] i [−0,0561; 0], każda [0,1869; 0,215], od góry · `ports` [0,1028; ∓0,1472], [−0,0607; ∓0,1472] |
| Rafineria | 614 | `ports` [0,0668; ∓0,202], [−0,145; ∓0,202] |
| Frachtowiec z rampą | 1112 | `ramp` [−0,3921; 0], `rampSize` [0,1115; 0,259], `rampDir` [−1; 0] · `hold` [−0,0324; 0], `holdSize` [0,5755; 0,3525], zamknięta |
| Dźwig | 556 | `cranes` [0,018; 0], `craneR` 0,1439 · `dampers` [0,3849; ∓0,2806], [−0,3489; ∓0,2806], wysuw na zewnątrz · `hold` [−0,2626; 0], `holdSize` [0,1511; 0,1583], od góry |

Zrzuty: `node scripts/webgpu/kreator-robocze.mjs --out .tmp/kreator/robocze` — okręty, zbliżenia gniazd, Stocznia
(grupa „Statki robocze”, 6 kart osprzętu), plansza w jednej skali; 0 pipeline'ów synchronicznych, 0 błędów strony.

**Do decyzji użytkownika:**

1. Obrotnica jako gniazdo GŁÓWNE (limity mostka, pobór jak typowe działo rozmiaru): tak rozumiana decyzja „w zwykłych
   gniazdach broni”. Inna możliwość — własny typ gniazda „narzędziowe” z osobnym limitem i poborem.
2. Ładownia otwarta od góry = nowy wariant `cargo` v 4 (kosz ze złomem); wrota i klapa zostają ładownią zamkniętą
   (komora paszczy, tunel rampowca). Młyn ma kosze zamiast stelaża / zasobników kontenerów (zmielony złom to towar
   sypki).
3. Złącze przeładunku młyna i rafinerii to pierścień `well` v 0 przy burcie (bez własnego modułu); złącza obu statków
   nie leżą w tych samych odstępach (różne długości) — do ustalenia przy ruchomym rękawie w grze.
4. Klasy: złomiarz III, paszcza IV, młyn III, rafineria IV, rampowiec VI
   (tunel na pancernik wymusza ponad 420 tys. j²), dźwig IV. Nazwy na burtach (KRUK 04, LEWIATAN, MIELCZ 2, HUTA 9,
   TRAGARZ, ATLANT 1) są robocze.
5. Paszcza i rampowiec nie mają własnych obrotnic (wrak wciągają wiązki albo wpychają holowniki / drony) — do
   dołożenia jednym modułem, jeśli mają też ciąć.

### Szczegóły modułów, kontraktu, presetów i kadłubów gry (przeniesione z reguły 2026-11-14)

- Stan: sześć presetów w demie kreatora (grupa `work` — „Statki robocze” w `HD_PRESET_GROUPS`). W GRZE są jako
  zwykłe kadłuby ze sprite'a (punkt „KADŁUBY GRY” niżej) — sam kreator dalej nie jest wpięty (gra nie buduje kadłuba
  z projektu).
  RUCHOME części (wysięgnik, dźwig, szczęki, walce, klapa rampy, podpora dampera) NIE są kadłubem — to modele gry na
  mocowaniach; kreator daje statyczny kadłub z GNIAZDAMI pod nie i wygląd „zamknięty”.
- MODUŁY-GNIAZDA (`HD_MODULES`, kody 16–20, każdy z gałęzią w kompozytorze i kablem w `HD_POWER_LOAD`; bez `lock`):
  `rig` — OBROTNICA (okrągła, r): v 0 wysięgnik z laserem tnącym, v 1 dźwig (pas ostrzegawczy, szersze jarzmo). To
  ZWYKŁE GNIAZDO BRONI — wpis w `HD_MOUNT_MODULES` (główne, `size`, domyślnie M), więc liczy się do limitów mostka
  i bilansu mocy, a w mocowaniach wychodzi jako `hardpoints` typu `main`; `maw` — PASZCZA (dwie zamknięte szczęki
  z zębatą linią podziału, otwiera się ku +x modułu); `mill` — GARDZIEL MŁYNA (n walców tnących, osie w poprzek osi
  x modułu; `B.z` = n); `ramp` — RAMPA (zawias po −x modułu, klapa opada ku +x; rufowa: rot π); `damper` — GNIAZDO
  DAMPERA (schowana stopa, wysuw ku +x). Kierunek gniazda = oś +x modułu (`rot`), jak dysza SIDE.
- KOSZ — `cargo` v 4: ładownia OTWARTA OD GÓRY (dźwig wkłada z góry), widać złom; zasyp rośnie z `cargoLoad` (wygląd —
  jak stelaż), ładowność liczona jak stelaż (`hullCargoGrid`), `isTopCargo`. Wrota / klapa (v 0 / v 1) to ładownia
  ZAMKNIĘTA — wnętrze, do którego wchodzi się paszczą albo rampą (komora paszczy, tunel rampowca). `v` modułu: 0–4.
- Detal gniazd skaluje się z ROZMIAREM MODUŁU (zęby paszczy, tarcze walców, listwy rampy, kawałki złomu), nie tylko
  z jd — gniazdo ma 20–300 j.; stały krok w jd dawał na dużym module jednolitą fakturę. Obrotnica stoi NA płycie:
  dokłada `PN_SLAB` (pod modułem kompozytor nie rysuje grubej płyty — bez tego wyglądała jak wnęka).
- KONTRAKT DLA GRY — `hullDesignWorkRig(field)` (`hullDesignWorkRig.js`): osprzęt w UŁAMKACH DŁUGOŚCI kadłuba L,
  początek w środku sylwetki, x — dziób, y — prawa burta (w kreatorze y > 0) — ten sam układ co zestaw złomiarza NPC
  gry. Pola (tylko te, które statek ma): `front`, `maw` + `mawR` + `mawLen`, `mounts` + `mountR` (obrotnice
  wysięgników), `cranes` + `craneR`, `hold` + `holdSize` + `holdTop` (+ `holds`), `ramp` + `rampSize` + `rampDir`,
  `mill` + `millSize` + `millRolls`, `dampers` + `damperDir`, `ports` (złącza przeładunku = pierścienie `well` v 0).
  Liczy się z POZYCJI MODUŁÓW (nie z ręcznych liczb), wymiary w osiach OKRĘTU; długość z `hullSilhouetteBox`
  (przejście pola ramy przez zero — `field.bounds` to pudło komórek siatki z zapasem teksela, ~0,2% za długie); oś
  okrętu z lustrem to y = 0. Nowe gniazdo ruchomej części → typ modułu + pole w `hullDesignWorkRig` + test.
- PRESETY: plik na statek w `workships/` (`export default { key, label, cls, make }`, rejestr `index.js` →
  `HD_WORKSHIP_PRESETS` / `HD_WORKSHIP_CLASS`; `hullDesignPreset` bierze klasę presetów z plików z jednej mapy), zestaw
  `workKit.js` (eksportuje dalej zestaw frachtowców; `workship()` — rola cywilna, paleta „Roboczy”; `boom`, `crane`,
  `maw`, `mill`, `ramp`, `damper`, `bin`, `coupling`). Każdy o INNEJ sylwetce (test: proporcje i zestaw osprzętu
  różne parami): złomiarz III — widły z zatoką roboczą, 4 wysięgniki, kosz, 2 dźwigi; paszcza IV — wieloryb, komora
  na cały niszczyciel (Hasta); młyn III — lej z gardzielą, 2 kosze, złącza na burtach; rafineria IV — grzebień
  z pomostami zbiorników i złączami po obu burtach; frachtowiec z rampą VI — tunel na cały pancernik (Bellator),
  gondole na wysięgnikach poza rampą; dźwig IV — ponton z obrotnicą L i 4 damperami. Wymiary komór pilnuje test na
  pudłach presetów TN — zmiana obrysu Hasty albo Bellatora może wymagać powiększenia komory.
- KADŁUBY GRY (`work_<klucz>`, 2026-11-11): sprite piecze kompozytor — `node scripts/webgpu/kreator-kadluby-gry.mjs`
  → `assets/ships/work/<klucz>.png` (cały obraz projektu, dłuższy bok 1774 px), a tabele kadłuba liczy
  `hullDesignGameHull.js` z mocowań projektu i zapisuje `src/data/workHulls.js` (plik GENEROWANY:
  `node scripts/kreator-kadluby-tabele.mjs --zapisz`; test `tests/workHulls.test.mjs` porównuje go z rachunkiem).
  Tabele gry biorą wpisy przez `workHullRows(...)`: profil renderu (długość = obraz projektu / 0,6), `TRAFFIC_HULLS`
  (URL sprite'a jako literał), wpis edytora (dysze MAIN i SIDE), `ENGINE_FX_DEFAULTS`, rdzeń, zbiornik paliwa, strefa
  mostka (obrys modelu poziomu klasy), lampy (para dziobowa i rufowa nie szersza niż „najszersza”), pancerz, rama
  cywilna NPC, `DEV_HULL_SPAWNS`, model 3D z automatu (obrysy: `node scripts/webgpu/obrysy-floty.mjs`) i osprzęt
  złomiarski `SCRAP_RIGS` (`rig` — ułamki SZEROKOŚCI PŁÓTNA od środka płótna, bo kotwica statku w grze = środek
  sprite'a; `hullDesignWorkRig` liczy od środka sylwetki). Zmiana presetu statku roboczego albo wyglądu kompozytora →
  wypiek + tabele + obrysy (trzy polecenia wyżej), inaczej test tabeli pada. Klasa `tug` świata ruchu = `work_zlomiarz`
  (reguła `zlomowanie`); pozostałe pięć stoi w scenie `?scena=holowanie` na postoju (`TOW_SCENE.props`).
- Stocznia: karty „Osprzęt roboczy” w zakładce Systemy (`WORK` w `dema/kreator-kadluba-stocznia.js`), „Kosz na złom”
  w Ładunku, paleta „Roboczy” w barwach cywilnych; Warsztat: warianty obrotnicy i liczba walców w `MOD_VARIANTS`.
- Do decyzji użytkownika (tabele i lista: `docs/KREATOR-KADLUBA.md` § „Statki robocze złomowania”): czy obrotnica
  zostaje gniazdem głównym (limity i pobór jak działo), kosz zamiast zasobników u młyna, złącze przeładunku jako
  pierścień `well`, nazwy i klasy statków.

## Superkapitał Hyperion — linia Atlasa (2026-10-27)

Prośba użytkownika: „statek supercapital w kształcie Atlasa o kolorach podobnych do Atlasa (czerń / szary)”; w trakcie
dopowiedział, że jego szkic Atlasa to „bardziej battleship — za krótki na superkapitała”. Preset bierze więc ze szkicu
(`scripts/blender/atlas/szkic-uzytkownika-v2.jpg`) układ sekcji i elementów, a nie proporcje: Atlas ze szkicu ma
~1817 × 726 j. (2,6 : 1, ~952 tys. j² — ponad limit klasy VI), superkapitał jest dłuższy i smuklejszy, w drabinie klas.
Stan i zasady: reguła `kreator-kadlubow` § „Superkapitał linii Atlasa”.

**Podkład.** Maska sylwetki szkicu (`scripts/blender/atlas/szkic-maska.png`: każda linia szkicu = brzeg, domknięcie
morfologiczne R 6 px, wypełnienie wnętrza; 1817 × 726 j. przy 1,19 j./px, symetria lustrzana IoU 0,985) rozciągana
osobno wzdłuż i w poprzek — `scripts/kreator-sprawdz-preset.mjs --maska … --skala sx,sy` liczy IoU sylwetki projektu
z podkładem i rysuje jego czerwony obrys na podglądzie CPU.

**Dwa warianty wydłużenia** (projektanci równolegle, każdy w swoim pliku; obaj spełnili wszystkie warunki sprawdzarki):

| wariant | wymiary [j.] | pow. [j²] | IoU z podkładem | gniazda | uwagi |
|---|---|---|---|---|---|
| A, ~4 : 1 (podkład × 1,187 / 0,743) | 2161 × 535 | 829 249 | 0,967 | 42 | wierny rozciągniętemu szkicowi, krótka szyja, bez naklejek i detali |
| **B, ~5 : 1 — Hyperion** (podkład × 1,328 / 0,664) | 2428 × 488 | 872 943 | 0,828 | 44 | długa szyja i sekcja dziobowa, okrągłe kształty bez rozciągania, detale TN |

Wpięty jest B (`src/game/hullDesign/warships/hyperion.js`, klucz `hyperion`, grupa Terra Nova, klasa VI / R6, zapas mocy
48%): 20 głównych, 4 specjalne, 2 rakietowe, 18 obrony punktowej, 4 wrota hangarowe w wcięciach szyi (pola siłowe — drony
i myśliwce wylatują bokiem), luk dziobowy na fregatę zwiadu, 5 gondol MAIN, 4 dysze SIDE, mostek v 2 VI na nadbudówce,
rdzeń v 2 przed nią. Zrzuty z kompozytora: 0 pipeline'ów synchronicznych, 0 błędów strony.

### Szczegóły (przeniesione z reguły 2026-11-14)

- `src/game/hullDesign/warships/hyperion.js` (klucz `hyperion`, grupa 'tn', klasa VI w `HD_PRESET_CLASS`): 2428 × 488 j.
  (~5 : 1), ~873 tys. j² (w drabinie — limit VI 900 tys.), paleta `atlasDark`. Od rufy, jak szkic Atlasa
  (`scripts/blender/atlas/szkic-uzytkownika-v2.jpg`): 5 gondol MAIN, szeroki blok rufowy z nadbudówką (mostek v 2 VI,
  4 specjalne 2 × 2, 6 głównych), rdzeń v 2 przed nadbudówką, DŁUGA szyja z wcięciami (wrota `hangar` + pola siłowe —
  paski bez niebieskiego ponad maskę), sekcja dziobowa z luku (`cargo` v 0), widły z zaokrąglonymi końcami; 44 gniazda
  (20 głównych, 4 specjalne, 2 rakietowe, 18 obrony punktowej), ciężkich 28 z 32.
- Dodatkowa długość idzie w szyję i sekcję dziobową; okrągłe rzeczy (gondole, wieże, rdzeń, końce wideł) zostają
  okrągłe. Pliki z `warships/` używają zestawu klocków frachtowców (`freighterKit.js`), ale same budują obiekt projektu
  (rola wojskowa, wygląd TN: `windows` 0, `bevel` 1,9).
- Podkład do odwzorowania sylwetki: maska szkicu `scripts/blender/atlas/szkic-maska.png` (biały = wnętrze; skala Atlasa
  1,19 j./px, oś = wiersz 493, x 0 = kolumna 946,5), rozciągana wzdłuż / w poprzek (`--skala sx,sy` w
  `kreator-sprawdz-preset.mjs` — IoU i czerwony obrys na podglądzie). Hyperion: `--skala 1.580,0.790`, IoU ~0,83.

## Układ maszynowni „jak płytka drukowana” (2026-11-14)

Temat 1 generatora kadłubów: podstawa (odsłonięta maszynownia) jako układ — szyny równoległe do ścian rowu, kręgosłup
na osi, kwartały w klasach wielkości, dzielnice, ulice i ścieżki — zamiast komórek 18 jd z hasza. Propozycja i makieta
CPU: `docs/PROPOZYCJA-kreator-plytka.md`; generator `src/game/hullDesign/hullDesignBoard.js`; zasady w regule
`kreator-kadlubow` § „Układ maszynowni”. Ocena makiet przez użytkownika i odczytanie orkiestratora — reguła,
„Decyzje użytkownika” (2026-11-14).

Pomiary prototypu w kompozytorze (`node scripts/webgpu/kreator-plytka-ab.mjs`, headless Chrome, takt monitora; „dziś” —
ten sam projekt z `board.variant = 'off'`; budowy na zimno, `S.timing.total` = worker + kompozytor + odczyt + ciało):

| okręt | dziś | układ A | etap UKŁAD (worker) | tekstury układu |
|---|---|---|---|---|
| drednot | 2 972 ms | 2 745 ms (bez świecenia 2 874) | 316 ms | 23,3 MB |
| drednot, otwarty rów (wariant skryptu) | 2 613 ms | 2 865 ms (2 776) | 354–604 ms | 23,3 MB |
| Colossus | 388 ms | 416 ms | 84 ms | 2,1 MB |
| Citadella | 291 ms | 365 ms | 73 ms | 2,0 MB |
| Bellator | 408 ms | 492 ms | 98 ms | 3,0 MB |

Pipeline'y synchroniczne w klatkach 0, błędy konsoli 0 (30 zrzutów). Rozrzut czasów drednota między przebiegami
±0,2 s — „dziś” i „układ” mieszczą się w nim; cel ≤ ~3,3 s spełniony. Tekstury układu: siatka pół-kadłuba 1,5 jd
(drednot 3 559 × 850: `boardA` + `boardB` RGBA8 po 12 MB, tabela elementów RGBA32F < 0,3 MB) — dla porównania
tekstury sieci drednota ~81 MB.

Budowa grafu kompozytora w Node (NodeBuilder, minimum z 3; pułapka 40): geo / base / emis 589 / 586 / 577 ms przed,
625 / 650 / 608 ms z układem (razem 1,78 → 1,91 s, +7%); WGSL passów +7%.

Generator w Node (`node scripts/kreator-plytka-makieta.mjs --pomiar`, CPU, minimum z 7; makieta, przed poprawkami
dzielnic): drednot 250–330 ms, Colossus / Citadella / Bellator ≤ 31 ms (krok zegara CPU Windows ~15,6 ms).

## Pancerz z obrysu — ciągła skorupa (2026-11-14, temat 2)

Ocena użytkownika makiety płytki: „pancerz wciąż jest modułowy i spójrz na dziub - generator musi mieć możliwość
narysowania ciągłego kadłuba bez przerwań. Jednolity.” Propozycja i makieta: `docs/PROPOZYCJA-kreator-pancerz.md`
(przyczyny łaty: każdy klocek to osobna płyta z własną fazą, poduszką, linią przy krawędzi i rowem wokół; siatka
paneli wzdłuż osi zamiast wzdłuż burt; rytm równych kafli). Stan i zasady — reguła `kreator-kadlubow` § „Pancerz
z obrysu”. Prototyp w kreatorze (etapy 1–3):

- pole projektu `shell` (`hullDesignShell.js`, rozwijane w `expandHullDesign`), rytmy A / B / C, otwarcia z klocków-wycięć
  poziomu 1, wnęki przy przyłączach paliwa z kanałów serwisowych (+6 jd — przy 2 jd dwie dysze SIDE drednota i zbiornik
  miały przyłącza widoczne w 5–7 z 12 próbek), strażnik `shellViolations`;
- drednot na skorupie z rowem osi (`axisTrench` ze stacji (−2 896, 0) … (−1 500, 440) … (2 480, 0)), kręgosłup
  nadbudówek w rowie, napisy i orły na pancerzu; flota TN bez skorupy;
- panele w demie (Stocznia, Warsztat) — także wariant i świecenie układu maszynowni (`board`);
- wpusty „płyta w płycie”: stopień 1,8 jd z fazą 2,4 jd i ton ±13% (cztery stopnie: 0,6 / −0,5 / 0,25 / −1) przez
  trzeci kanał tekstury rowków. Przy 1,3 jd i ±7% z daleka nie było ich widać.
- `grooveField` rasteryzuje teraz tylko pas ±cap wokół odcinka w każdym wierszu (długie skośne rowki skorupy miały
  pudło setki razy większe od pasa).

Pomiary (2026-11-14):

| co | wynik |
|---|---|
| rozwinięcie ze skorupą (Node, CPU, minimum z 7, bez pamięci LRU) | drednot A 140 ms, B 218 ms, C 172 ms; Bellator A 47 ms |
| rowki | drednot A 38 (z lustrem), B 44, C 180; siatka odległości 3 204 × 766 (burta y ≤ 0, 2,5 j.) |
| budowa w demie (headless, `S.timing.total`, pierwsza budowa) | drednot stary 4,36–6,54 s, nowy 4,45–5,67 s (dwa przebiegi; worker: rozwinięcie +0,16–0,26 s, układ maszynowni +0,2–0,3 s — rów większy) |
| rytm B / C po A (geometria z pamięci) | 1,6–2,1 s (rozwinięcie 0,16–0,4 s, rowki ~40 ms) |
| sieć systemów | `pipeNetworkCheck` 0 (drednot A / B / C, Colossus, Bellator), przyłącza paliwa 4/4, 6/6, 2/2 |
| pipeline'y synchroniczne w klatkach / błędy konsoli | 0 / 0 (`kreator-pancerz-ab.mjs`, cały przebieg) |

A/B z kompozytora: `node scripts/webgpu/kreator-pancerz-ab.mjs --out .tmp/kreator/pancerz-prototyp` — `a1-caly.png`,
`b1-dziob.png`, `b2-skrzydlo.png`, `b3-rufa.png`, `c1-row.png` (u góry stary drednot z `4b1478ca`, na dole nowy),
`d0-rytmy-caly.png`, `d0-rytmy-dziob.png` (A / B / C od góry), `e1-colossus-colossus.png`, `e2-bellator-bellator.png`
(bez skorupy — kod kompozytora poza wpustami nie zmienia obrazu: kod wpustu 0 daje mnożnik tonu 1 i stopień 0).

Ryzyka i otwarte sprawy: rytm B owija pasy wokół małych wnęk przy dyszach (gęste zakrętasy przy rufie); duże pola
skorupy z bliska nadal spokojniejsze niż wzór (ton wpustów subtelny z daleka); przeciąganie klocka drednota przelicza
skorupę (~0,15–0,25 s na podgląd).

## Stocznia — szczegóły dema (przeniesione z reguły `kreator-kadlubow` 2026-11-22)


- `dema/kreator-kadluba-stocznia.js` (`installShipyard(api)`; `api` = `shipyardApi()` w demie — stan, budowa, historia,
  `pick`, przekształcenia, fabryki elementów, `composerExclusive`). Domyślny interfejs; `?ui=warsztat` albo przycisk
  „Warsztat” — dawny panel (wybór pamięta `localStorage` `kreator.ui`). Skrypt zrzutów ładuje warsztat, etap `stocznia`
  przełącza sam (`__kreator.setUi`). Haki w demie: `installShipyard` przy starcie, `shipyard.draw(cam)` w `render()`,
  `shipyard.insets()` w `fit()`, `shipyard.refresh()` w `loadPreset`, bramka `S.ui === 'stocznia'` na początku obsług
  myszy i klawiszy warsztatu (`onDown`, `onMove`, `onUp`, `onWheel`, klawisze, `onBlockKey`) — nowa obsługa warsztatu
  też ją dostaje.
- Malowanie: „Barwy nacji” — klik: paleta + emblemat nacji (`applyNationEmblem`: emblematy z `nation` albo poprzedniej
  nacji podmienione w miejscu z barwą nacji, bez nich — para na pancerzu za śródokręciem); „Pędzel” (karty `brush:*`:
  sloty, Własna barwa = kolor naklejek, Gumka) — uzbrojona karta jak stempel, klik albo przeciągnięcie po klockach
  i kasztelach (`paintTargetAt`: kasztel, potem wierzchni klocek pod modułami) maluje `paint`, w trakcie
  `S.drag = { kind: 'stocznia-pedzel' }` + `requestBuild(true)` (ścieżka barw), na koniec jeden wpis cofania.
- Z lewej paleta kart (Kształty, Systemy, Ładunek, Uzbrojenie, Detale, Malowanie): przeciągnięcie karty na okręt stawia element
  (duch z kopią lustra w trakcie), klik w kartę — STEMPEL (klik na okręcie — kopia, przeciągnięcie — rząd stykających
  się kopii), kółko przy stawianiu klocka — rozmiar ×1–×4. Na okręcie: element pod kursorem świeci, przeciągnięcie
  przesuwa (Shift — kopia), upuszczenie na paletę usuwa, Esc przerywa; kółko nad zaznaczonym — rozmiar; Ctrl+D — powiel
  (po przesunięciu kopii kolejne powtarza przesunięcie), Ctrl+C / V — schowek; tło — przesuw widoku, Ctrl / Shift —
  ramka. Z prawej karta okrętu (klasa, rozmiar, gniazda, moc, wartość, lista kontrolna systemów, edytor gniazda),
  „Od zera” — kadłub wybranej klasy z kilem na osi.
- Bez siatki i obrysów poziomów (decyzja użytkownika): rysuje się tylko podświetlenie, zaznaczenie (akcent), duch,
  uchwyty i ramka; „Kontury” (O) — cienkie białe obrysy wszystkich elementów. Uchwyty rozmiaru tylko na klocku,
  który na ekranie ma ≥ 34 px krótszego boku — mniejszy chwyta się w całości (uchwyt zasłaniał środek: zamiast
  przesuwać, rozciągał).
- Wybór: moduły, części, kasztele i naklejki przed klockami, z klocków — wierzchni (ostatni na liście; `pick` dema
  bierze pierwszy). Moduły, kasztele i naklejki stawia się tylko na kadłubie (pole ramy ostatniej budowy ≤ 0) —
  upuszczone obok wracają; klocki wszędzie, z MAGNESEM: nowy klocek do 48 px od burty dosuwa się do niej po gradiencie
  pola ramy z zakładką pół kroku siatki (rama w jednym kawałku), Alt — bez magnesu, wycięcia nie przywierają.
- Nowy element palety: wpis w `buildCatalog` + fabryka w `makeObject` (moduły, kasztele, części i naklejki przez fabryki
  dema `newModule` / `newCastle` / `newPart` / `newDecal` — wspólne z warsztatem) + projekt miniatury `thumbDesign`.
  Zmiana z interfejsu kończy się `requestBuild(false)`; w trakcie przeciągania `S.drag = { kind: 'stocznia…' }`
  i `requestBuild(true)`. Stan trzymający obiekty projektu czyści się przy nowym obiekcie `S.design` (cofanie, preset,
  straż limitów mostka — `syncDesign`).
- Miniatury kart: ten sam kompozytor co okręt (projekt z jednym elementem w detalu 0,6, bez sieci), w barwach i stylu
  projektu, w tle — tylko przez `composerExclusive` (S.busy; zmiana projektu czeka w `S.pending`), wstrzymane
  w trakcie przeciągania. Drugie `composer.setDesign` poza `runBuild` bez tej osłony = wyścig z budową okrętu.
- Statki cywilne w Stoczni: lista presetów w grupach `HD_PRESET_GROUPS` (`presetOptionsHtml` — wspólny ze Warsztatem);
  „Od zera” ma wiersz klas cywilnych (`newShip(lv, role)`: rola 'civil', paleta 'freight', długi wąski kil, detal
  z typowej długości klasy `NEW_CIVIL_LENGTH`); karta okrętu — przełącznik „Wojskowy / Cywilny” (`setRole`, jeden wpis
  cofania), nazwy klas wg roli, dla cywila „Ładowność” (S.recipe.cargo) i pozycja „Ładownia” na liście kontrolnej;
  klucz karty `U.statsKey` zawiera rolę. Zakładka „Ładunek” (6 zakładek): karty `mod:cargo:v0..v3`,
  `mod:cargo_tank:v0..v1` (makeObject ustawia v / n po `newModule`; karty ładunku powiększone `CARGO_CARD_SCALE`, bo
  kontener ma stały rozmiar 16 × 8 j.), suwak „Załadunek” (`S.drag = { kind: 'stocznia-zaladunek' }` + `requestBuild(true)`
  — ścieżka wyglądu, na koniec jeden wpis cofania). Malowanie: palety bez emblematu w grupie „Barwy cywilne”.
  Warsztat: wiersz `#modvar-row` — wariant (v) i n ładowni / zbiornika ładunku (`S.moduleVar`, `applyModVariant`).
  Haki zrzutów: `__kreator.load(projekt)`, `stocznia.role / load / card`, `harness.newShip(lv, role)`; etap `stocznia`
  w `scripts/webgpu/kreator-kadluba-demo.mjs` sprawdza też część cywilną (raport → `stocznia.cywilne`).

### Palety i ścieżka barw dema

- Palety (`HD_PALETTES`): Terra Nova, frakcje gry (`HD_FACTION_PALETTE`: mars, inner, belt, outer, pirate), Atlas,
  Atlas — czerń (`atlasDark`: grafit i szarość sprite'a Atlasa, emblemat `wing`), Cywilny, Frachtowiec, Roboczy (`work`). Żadna barwa poza oknami nie może zapalać `hullGlowMask` (test `hullDesignPaint`); `glowSafeLinear` ścisza
  niebieski do 0,38 przy czerwonym < 0,25 (zgodnie z maską). Emblemat nacji `HD_PALETTE_EMBLEM` (piraci — `raider`,
  bez czaszek), barwa `HD_PALETTE_EMBLEM_COLOR`; emblemat z wyboru palety ma `nation: true`.
- Demo, ścieżka barw (`runColors`): ten sam klucz kształtu co POKAZANY pełny obraz (`S.shownShapeKey`; podgląd go
  zeruje) i wolna budowa → passy barw, albedo z celu ALB kopiowane na GPU do tekstury skóry kadłuba
  (`acquireHullVisualTexture` + `copyTextureToTexture`, mipmapy robi three), kanwa CPU odczytem w tle tylko poza
  przeciąganiem. Obraz = pełna przebudowa (0 różnych bajtów — `kreator-barwy.mjs`, `zgodnosc`).

- Drednoty (2026-10-21, `docs/BRIEF-drednot.md`): klasa VII ponad drabiną, TYLKO NPC — gracz jej nie wybierze; drednot
  Terra Novy i piracki „Vengeance” w kreatorze z klocków (styl floty, „bez czitowania”, rama w jednym kawałku) do oceny.

## Klocki

- Format: bryła `{ kind: 'block', shape: 'rect' | 'trap' | 'tri' | 'arc', x, y (środek), w, h (PEŁNE wymiary — inaczej niż
  'rect' i kasztele), rot (rad, przyciągany do 45°), flip, level (domyślnie 1), op, gap, mirror, c / a / b / arc / ri }`.
  Mało rodzajów, wpis palety (`HD_BLOCK_PALETTE`) = ustawienie parametrów. Nowy kształt: wpis palety (z `group` —
  `HD_BLOCK_PALETTE_GROUPS`) i rozpoznanie w `hullBlockPaletteId` (test: każdy wpis rozpoznaje się jako on sam); nowy
  rodzaj — dopiero gdy parametry nie wystarczą (`normalizeBlock`, `blockLocalLoops`, `blockGridViolations`,
  `hullBlockPaletteId`, test). Paleta: 22 kształty w grupach Proste / Skosy i kliny / Łuki — sześciokąt, romb i grot to
  prostokąt z fazami do połowy krótszego boku, ośmiokąt — fazy ~0,29 boku, owal — elipsa w pudle, łuk i narożnik — łuk
  z pierścieniem. `hullBlockPaletteId` patrzy też na proporcje (kwadrat, belka ≥ 4 : 1, kolec, owal), więc nazwa klocka
  zmienia się z rozmiarem.
- SIATKA: klocki w j. świata na siatce projektu `design.grid` — krok ustalany przy tworzeniu projektu
  (`hullDesignGridStep(detail)`: ~4 jd, potęga dwójki), potem stały. Suwak `detail` zmienia detal (rowy, płyty, nity), nie
  rozmiar okrętu. Strażnik: wymiary i parametry co krok, krawędzie pudła na siatce przy obrocie co 90°, środek co pół kroku
  przy 45°.
- Rozwinięcie (`expandHullBlocks`) w miejscu PIERWSZEGO klocka na liście brył: rama = suma pełnych obrysów, płyty poziomu L =
  suma płyt klocków z poziomem ≥ L, wycięcia = suma klocków-wycięć (tną wszystkie klocki, kolejność między klockami nie gra
  roli). Płyta klocka = obrys bez pasa `gap / 2` jd wokół SĄSIEDNICH klocków-płyt (różnica z poszerzonymi sąsiadami);
  nachodzące klocki scalają się w jedną płytę, klocek ramy (poziom 0) nie jest sąsiadem (płyta dochodzi do niego); przy burcie
  brzeg `rimDu` jd przez przycięcie do pola ramy (`clip: 0` + `clipIn`). Wartości domyślne z obrysu sprite'ów TN
  (`HD_BLOCK_TUNE`: rów 12 jd, brzeg 1,5 jd).
- **Pułapka: styk dwóch brył przez `min` pól daje SZEW** — na wspólnej krawędzi pole = 0 (kompozytor liczy profil płyty wprost
  z pola: rowek w płycie, w alfie półprzezroczysta kreska). Dlatego klocki łączą się sumą geometryczną (`polygonUnion`:
  kawałki krawędzi poza innymi wielokątami, wspólna krawędź o przeciwnym kierunku znika), a nie przez pole. Bryły spoza
  klocków (wielokąty, części) łączą się dalej `min` — stykające się dokładnie dają szew.
- Edytor warsztatu (narzędzie N): mysz i klawisze w sekcji „KLOCKI” na końcu `dema/kreator-kadluba-webgpu.js`; haki w kodzie
  dema są jednolinijkowe (`blockDown` / `blockDrag` / `blockUp`, `drawBlocks`, `syncBlockPanel`). R / F / X / Del działają
  tylko w narzędziu Klocki (poza nim R to rowek). Cofanie: zrzut JSON w `requestBuild` bez przeciągania — nowa ścieżka edycji
  ma po zakończeniu zmiany wołać `requestBuild(false)` (inaczej nie trafi do historii).

## Demo — narzędzia

**Stocznia** (domyślny interfejs, `dema/kreator-kadluba-stocznia.js`; prośba użytkownika 2026-10-21: „jak generator
statków i pojazdów w Spore — drag & drop, bez kratki i zielonych linii, po prostu elementy; przyjazne menu; różne
podstawowe kształty z przeciąganiem i powtarzaniem, żeby fajnie budowało się od podstaw”):

- z lewej paleta kart z miniaturami pieczonymi przez kompozytor okrętu w jego barwach i stylu (Kształty — 22 klocki
  z warstwą, wycięciem i rozmiarem ×1–×4; Systemy; Uzbrojenie — wieże i gniazda z rozmiarem; Detale — luki, kratki,
  pierścienie, kasztel, gotowe części TN; Malowanie — barwy nacji z emblematem, pędzel, krawędzie, naklejki, kolor,
  napis, detal płyt, rury, okna); karta przeciągnięta na okręt stawia element (duch z kopią lustra; klocek blisko burty przywiera — magnes,
  Alt bez), kółko w trakcie stawiania klocka zmienia rozmiar;
- powtarzanie: klik w kartę — stempel (klik — kopia, przeciągnięcie — rząd stykających się kopii), Ctrl+D — powiel
  (po przesunięciu kopii następne powtarza przesunięcie), Shift+przeciągnij — kopia, Ctrl+C / Ctrl+V — schowek;
- na okręcie: element pod kursorem świeci, przeciągnięcie przesuwa, upuszczenie na paletę usuwa, Esc przerywa; pasek
  nad zaznaczeniem (obrót ±45°, odbicie, warstwa, wycięcie, rozmiar, powiel, usuń), kółko nad zaznaczonym — rozmiar,
  R / F / X / Del / 1–4 / strzałki; tło — przesuw, Ctrl / Shift + przeciągnij — ramka; „Kontury” (O) — obrysy elementów
  na życzenie (domyślnie bez siatki i obrysów);
- z prawej karta okrętu: nazwa, klasa (mostek, rdzeń), paski rozmiaru, gniazd i mocy, napęd, wartość, masa, lista
  kontrolna (reaktor, mostek, silnik, zbiornik, rama w jednym kawałku, zasilanie, sieć) i edytor zaznaczonego gniazda;
- „Od zera” — kadłub wybranej klasy (I–VI: detal i skala klocków jak flota TN tej klasy) z kilem na osi; „Warsztat” —
  dawny panel poniżej (`?ui=warsztat`; z warsztatu wraca przycisk „Stocznia”).

Zrzuty i próba prawdziwą myszą: `node scripts/webgpu/kreator-kadluba-demo.mjs --etapy stocznia --tylko stocznia`.

**Warsztat** (`?ui=warsztat`) — pełny panel narzędzi:

**Klocki (N)** — sekcja „Klocki” w panelu: paleta z ikonami, LPM na pustym stawia klocek (klik — rozmiar domyślny,
przeciąganie — pudło), LPM na klocku zaznacza i przesuwa (z przyciąganiem do siatki), Shift+klik dodaje do zaznaczenia,
Ctrl+przeciąganie — ramka, uchwyty — rozmiar (skosy 45° trapezu zostają 45°), R / Shift+R — obrót o 90° / 45° (grupa
wokół środka), F — odbicie, X — wycięcie, 1–4 — poziom zaznaczenia, Del — usuń, Ctrl+D — duplikat obok, strzałki — krok
siatki; suwak szczeliny zaznaczonych klocków; w panelu powierzchnia kadłuba [j.²], liczba klocków (i z lustrem), liczba
gniazd uzbrojenia i wynik strażnika „bez czitowania”. Oś lustra widoczna w narzędziu Klocki. **Ctrl+Z / Ctrl+Y** —
cofnij / ponów każdą zmianę projektu (zrzut JSON po zakończonej zmianie).

Bloki (B), przesuń / skala / obrót (V, kółko, Shift + kółko), koło (C, Shift — wycięcie), **wielokąt** (P; LPM punkty,
PPM / Enter zamyka, pierwszy i ostatni punkt na osi → symetryczny; „wielokąt-wycięcie”), **rowek** (R — łamana
linii płyt), **rura** (W — łamana wiązki; liczba rur i materiał w panelu, kółko nad rurą — średnica), **część** (K),
**kasztel** (Q; „kasztel na płytach” — z `clip: 1`), moduł (M — także zbiornik paliwa, dysza SIDE, ładownia), pas (S),
emblemat (E), napis (T); poziomy 1–4 (rama, pancerz, nadbudówka, mostek); suwaki detalu, fazy płyt, łuku, widoczności
paneli i **gęstości sieci** (⟳ — inne ziarno wiązek); **graf sieci** (I); podkład ze sprite'a (U) do odrysowania; A/B (A).
Systemy presetu (🔒) nie dają się przesunąć, przeskalować ani usunąć.

### Polecenia sprawdzania (przeniesione z reguły 2026-11-14)

- `node --test tests/hullDesign.test.mjs tests/hullDesignBlocks.test.mjs tests/hullDesignNetwork.test.mjs
  tests/hullDesignClass.test.mjs tests/hullDesignDreadnought.test.mjs tests/shipClasses.test.mjs` (WGSL kompozytora buduje się w Node).
- Drednoty: `node scripts/webgpu/kreator-kadluba-demo.mjs --etapy drednot --tylko dreadnought --out .tmp/kreator/drednot
  [--detale 1,1.25,3.2]` (cały okręt, A/B z Colossusem, dziób, rufa, burta, sponson, sieć, panel klasy; czasy wypieku
  i pamięć w `raport.json` → `drednot`). Szybki podgląd układu bez GPU (poziomy, moduły, sieć) — wystarczy
  `buildHullField` + `pipeNetworkCheck`; preset drednota liczy się w Node ~0,5 s (z siecią ~0,8 s).
- Układ maszynowni: `node --test tests/hullDesignBoard.test.mjs tests/hullDesignBuild.test.mjs`; A/B z kompozytora —
  `node scripts/webgpu/kreator-plytka-ab.mjs --out .tmp/kreator/plytka-prototyp [--tylko bellator]`.
- Testy budowy i barw: `node --test tests/hullDesignBuild.test.mjs tests/hullDesignPaint.test.mjs`; statki cywilne
  i ładunek: `node --test tests/hullDesignCargo.test.mjs`; statki robocze i kontrakt osprzętu:
  `node --test tests/hullDesignWorkships.test.mjs`.
- Statki robocze: jeden preset — `node scripts/kreator-sprawdz-preset.mjs --plik src/game/hullDesign/workships/<klucz>.js
  --png .tmp/kreator/robocze`; zrzuty z kompozytora, zbliżenia gniazd, Stocznia i PLANSZA wszystkich w jednej skali
  z tabelami osprzętu — `node scripts/webgpu/kreator-robocze.mjs --out .tmp/kreator/robocze [--tylko k1,k2]`
  (`plansza.png`, `osprzet.json`, `raport.json`).
- Frachtowce: jeden preset — `node scripts/kreator-sprawdz-preset.mjs <klucz> --png .tmp/kreator/plan` (bez przeglądarki;
  z podkładem: `--maska <png> --skala sx[,sy] --x0 <px> --y0 <px>`); zrzuty z kompozytora —
  `node scripts/webgpu/kreator-frachtowce.mjs --out .tmp/kreator/frachtowce [--tylko k1,k2] [--projekt plik.json]
  [--kadry "x,y,zoom;…"]` (cały okręt, dodatkowe kadry, zbliżenie ładunku, załadunek 0,5 i 0; `--projekt` — każdy
  projekt, także wojskowy, np. `--tylko hyperion --kadry "-860,0,1.5;900,0,1.5"`).
- Płynność: `node scripts/webgpu/kreator-plynnosc.mjs --out .tmp/kreator-plynnosc/<katalog> [--tylko custos,bellator,colossus]
  [--profil suwak]` (długie zadania strony — 0, przerwa klatek, czas do obrazu, hash albedo; A/B — ten sam skrypt
  w worktree drugiej wersji, przebiegi na przemian); barwy nacji i pędzel:
  `node scripts/webgpu/kreator-barwy.mjs --out .tmp/kreator/barwy [--tylko bellator,colossus]` (czas zmiany barw do GPU,
  zrzuty nacji, pędzel prawdziwą myszą, zgodność ścieżki barw z pełną przebudową).
- Klasy: `node scripts/webgpu/kreator-kadluba-demo.mjs --etapy klasa --out .tmp/kreator/klasa` (panel klasy, gniazda
  Bellatora i Colossusa, niedobór mocy z martwymi kablami, odmowy limitów; liczby w `raport.json` → `klasa`).
- Zrzuty: `node scripts/webgpu/kreator-kadluba-demo.mjs --out .tmp/kreator/<katalog> [--etapy ab,rury,...,klocki]
  [--tylko custos,…,klocki]` — A/B floty TN ze sprite'ami, arkusz palety i edycja myszą (`klocki`), gniazdo obudowy
  reaktora z modelem 3D (`reaktor`), gniazdo mostka z modelem 3D poziomu i galeria I–VI (`mostek`); raport `raport.json`
  (pipeline'y synchroniczne w klatkach — ma być 0, błędy konsoli).
- Stocznia: `node scripts/webgpu/kreator-kadluba-demo.mjs --etapy stocznia --tylko stocznia --out .tmp/kreator/stocznia`
  (prawdziwa mysz przez CDP: karta → okręt, stempel z rzędem, Ctrl+D, usunięcie na paletę, moduł poza kadłubem,
  Shift+przeciągnij, od zera; liczniki w `raport.json` → `stocznia`).
- Demo: `npm run dev` → `/dema/kreator-kadluba-webgpu.html?preset=klocki` (`&ui=warsztat` — pełny panel).

## Co trzeba zmienić w grze, żeby przyjęła projekt z kreatora

Projekt daje alfę, albedo, mapę powierzchni, emisję i mocowania. Gra dziś zakłada **sprite z pliku + tabele per
kadłub (klucz = profil renderu)**. Kolejno:

1. **Wejście kadłuba z danych zamiast pliku.** `HULL_SPRITE_PATHS_BY_ID` / `getNpcHullRenderProfileId`
   (`index.html`), `HULL_RENDER_PROFILES` (`src/data/ships.js` — długość z projektu, nie ze stałej tabeli),
   `getHullRenderSize` (rozmiar = pudło projektu × 1 j./px), kanwa fizyki = `rasterHullAlpha`. Projekt w zapisie
   gry (`loadout` / nowy klucz `hullDesigns`), kadłub odtwarzany z JSON przy wczytaniu (wypiek ~0,1–0,5 s — na
   ekranie ładowania, jak dziś `prebake`).
2. **`HullSurface.provide(image, data, w, h)`** — publiczne API zamiast wypieku ze sprite'a (demo wkłada mapę przez
   pola prywatne: `provideSurface` w demie). Lakier (`HullLacquer` — mapa kształtu z alfy) działa bez zmian.
3. **Kanał emisji skóry.** Dziś świeci tylko albedo z niebieskim (`hullGlowMask`): kreator wpisuje okna jako cyjan
   w albedo (przełącznik „okna→albedo”), a barwy palet i naklejek ścisza do b ≤ 0,38 (`glowSafeLinear`). Docelowo:
   tekstura emisji per kadłub w `createHullUniforms` / `HullObjectTextureNode`.
4. **Tabele per kadłub z mocowań projektu** (dziś ręcznie per sprite): mostki (`BRIDGE_LAYOUT_PROPOSALS`, model 3D
   z modułu „Mostek”), rdzenie reaktora (`src/data/reactorCores.js` — z modułu „Reaktor”: `hullDesignMounts().cores`),
   zbiorniki paliwa (`src/data/fuelTanks.js` — z modułu „Zbiornik paliwa”: `.fuelTanks`), dysze MAIN
   (`ENGINE_FX_DEFAULTS` — z gondol: `.mainThrusters`), dysze SIDE (`engines.side` — z modułów „Dysza SIDE”:
   `.sideThrusters`, deg jak edytor gniazd), gniazda broni (`SHIP_EDITOR_DEFAULTS` — z gniazd projektu: `.hardpoints`
   z typem, rozmiarem i bronią — § „Klasy okrętów”), lampy pozycyjne (`editorLights` — zrobione w demie, promień w jd), ładownie
   (`CARGO_BAY_HULLS` — z modułów „Ładownia”: `.cargoBays`; wrota gry do dobrania), `HULL_COLLISION_ARMOR`,
   `SHIP_FLIGHT_SPECS`, obrys 3D.
5. **Stocznia** — budowa od zera = ciało z wszystkimi komórkami martwymi ożywiane odrostem (`HullBodies.regrowCell`)
   z materiałem z receptury; refit = różnica komórek.
6. **Naprawa i rany** — bez zmian (mapa ran, łaty, odrost, wraki pracują na alfie i uv obrazu).

## Pytania do decyzji

1. Czy poziom zgodności floty TN z kreatora (arkusze A/B) wystarcza, żeby iść w stronę zastąpienia sprite'ów, i
   czy domknięcie luki „gęstości sprzętu” zestawem modułów / części (grafik) to dobry kierunek?
2. Gotowe części — rozwijać bibliotekę (warianty mostków, dziobów, rufy na każdą frakcję) czy dopuścić części
   rysowane przez gracza (zapis własnej części z zaznaczenia)?
3. Piętra płyt (schodki jak w sprite'ach) — wystarczy poziom klocka (pancerz / nadbudówka) i kasztele, czy dać graczowi narzędzie
   „podnieś płytę” (klik w płytę → piętro wyżej)?
4. Kanał emisji w skórze (pkt 3 listy) — robić od razu, czy na razie okna w albedo?

## Znane braki dema

- A/B: sprite referencyjny Custosa (i trochę Hasty, Bellatora) prześwietlony łuną bloomu — odbłysk oświetlenia gry na
  sprite'ach w scenie dema (lampy sprite'a są wyczyszczone, tarczy nie ma); błąd sceny porównania, nie kreatora — do
  zbadania. Projekt w A/B jest bez automatycznych reflektorów otoczenia (`autoFlood: false`; zalewały blachę
  plamami), lampy pozycyjne zostają.

- Na płytach poduszka liczona z odległości od krawędzi ma ostre załamania na dwusiecznych rogów (zagięcia „papieru”)
  — do wygładzenia.
- Moduły mają wygląd z reguł shadera; brak atlasu modułów od grafika. Wieże nie są rysowane (gniazda puste) — w grze
  rysuje je `Turret2D` / partie 3D w miejscach gniazd.
- JSON do zapisu / wczytania w panelu (bez zapisu do pliku).
- Pole odległości liczy się ~0,1–0,25 s na okręt (CPU, w wątku strony) — przy edycji przeciąganie liczy je w połowie
  rozdzielczości; w grze należałoby je przenieść do workera.
