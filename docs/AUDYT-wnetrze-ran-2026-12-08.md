# Wnętrze ran okrętów — stan po nocy 2026-12-08 (A, B, C napisane; bez obrazu z gry)

Zgłoszenie użytkownika (zrzut z boku): rana od broni w burcie to prostokąt na całą wysokość („pudełkowy efekt”), a okręt
przecięty taranem pokazuje „podłogi nastackowane na sobie” — efekt wydmuszki, na każdym okręcie. Przyczyny: dziura w modelu
to słup (kratownica ma jedną warstwę, maska skóry nie zależy od wysokości), model gry nie ma wnętrza (narzędzie usuwa
geometrię niewidoczną z zewnątrz, gra rysuje jedną stronę ścian), dawne ścianki przekroju były tylko w kamerach 3D
i stały prostokątami po krawędziach komórek.

Noc bez karty graficznej: kod, wypiek, testy Node i WGSL z Node. Zrzuty, pipeline'y synchroniczne i koszt klatki — rano.

## A. Ciemne wnętrze (cała flota)

- Tylne ściany poszycia okrętu z ranami rysuje drugi rysunek tej samej geometrii skóry: graf skóry (`makeHullSkinMaterial`
  — FFD, maska dziury, mapa ran z żarem przy świeżym brzegu) na `MeshBasicNodeMaterial`, strona tylna, bez odbić nieba,
  ciemna barwa z płytami z haszu komórki i krawędzią stropu co 24 j., ciepły odcień przy zasilaniu (kanał reaktora
  `pwrA.x`) — `makeHullInteriorMaterial` (`src/3d/ships3d/hullSkin3D.js`).
- Głębia warstwy z odsunięciem (`applyModelSlabDepth(mat, null, { slab: 0,05, real: 0,6 })`, `modelSlabDepth.js`): kopia
  tyłem płyty otwartej leży na tej samej głębokości co przód i musi przegrać.
- Tylko okręty z ranami: wrak / odłam albo żywy okręt z `activeNodes` < liczba komórek konstrukcji (`syncWoundInterior`).
- Działa w passie gry (pochylona i z góry), w kamerach 3D, w trybie off i w workerze (ta sama ścieżka `syncShipModels3D`).

## B. Przekrój z wypieczonego wnętrza (prototyp: Bellator)

1. Wypiek: `node scripts/statki-wnetrze-gry.mjs pancernik-tn` → `assets/ships3d/pancernik-tn_wnetrze.bin`. Pełny eksport
   (z wnętrzem), te same pominięcia (wieże, naklejki) i `uklad` co plik gry, układ modelu gry. Siatka 126 × 79 × 43 po 5 j.,
   kanały RGBA8: R pancerz (`pancerz__`), G kratownica (`szkielet__`), B systemy i detal, A świecenie (materiały lamp, okien,
   żaru, rdzenia). Bryły zamknięte wypełnione liczbą nawinięcia z promieni w trzech osiach (zwrot składowej z objętości),
   każda ściana zaznacza woksel co najmniej na 0,55 (cienkie płyty, bryły otwarte). Plik 1,63 MB, czas 1,3–1,4 s.
   Pancerz Bellatora to głównie płyty otwarte (zamkniętych 3 508 z 62 351 trójkątów) — w przekroju wychodzi pas jednego
   woksela, nie gruba płyta; szkielet i systemy są głównie zamknięte (pełne).
2. Gra: `src/3d/ships3d/hullInterior3D.js` — wczytanie razem z GLB (`_glbLoad`, strona i worker), lista
   `SHIP_INTERIOR_FILES` (dziś tylko `pancernik-tn`), tekstura 3D na model (wspólna dla egzemplarzy i wraków).
3. Ściany przekroju: `src/3d/ships3d/hullCutWalls.js` (czysty JS) — kontur f = 0 pola komórek (+1 żywa, −1 martwa,
   0 spoza konstrukcji; ten sam brzeg co maska skóry), z podziałem 3 na komórkę, tylko między punktami o ściśle przeciwnych
   znakach (obrys kadłuba bez ścian), ściana od dna do pokładu modelu w 6 wierszach. Shader
   (`makeHullSectionMaterial`): FFD z pola (ściana idzie za wgnieceniem bez przebudowy), przesunięcie wzdłuż normalnej
   o szum poszarpania maski (2·szum / |∇f|) i o poszarpanie zależne od wysokości (profil 0 przy powierzchni kadłuba — pancerz
   rozerwany dalej, do 1 w głębi — kratownica wystaje w dziurę), próbka tekstury wnętrza w punkcie spoczynkowym modelu,
   osmalenie i żar z mapy ran. Model bez pliku — ciemna blacha z liniami pokładów (wygląd dawnych ścianek). Jeden graf,
   klon na model (`sectionMaterialFor` — tekstura w `material.uniforms.interiorVol`), ten sam pipeline.
   Przebudowa geometrii przy zmianie zbioru żywych węzłów, ran albo trybu; dawne ścianki `syncCutWalls` zostają tylko
   w trybie „Wyłączone”.
4. Opcje grafiki (wpisy tymczasowe, poza presetami): „Próba: wnętrze ran okrętów” — Przekrój (domyślnie) / Ciemne /
   Wyłączone (dawny wygląd); `graphicsQuality.js` `woundInterior`, rekord obrazu do workera, `setShipWoundLook`.

## C. Rana od broni jako kula

- Rejestr `src/3d/hullWoundHeights.js` po stronie renderu (ród `dmgKey`): `HullDamageMap.onHullImpact` (krater trafienia,
  nie rzaz, także poza widokiem) zapisuje środek w komórkach kratownicy, promień (krater na miarę rany albo √(zabite / π)
  komórki) × 1,15 + ½ komórki i wysokość środka jako ułamek wysokości kadłuba 0,2–0,8 z haszu punktu trafienia.
- Zapis pola skóry (`writeHullSkinField(hull, wound)`): martwy wpis magazynu w kuli → komórka (dół, góra, 1, 0) zamiast
  (0, 0, 0, 0); maska skóry (`edgeState`) liczy taki róg jako martwy tylko w zakresie wysokości (miękkość 4 j.), poza nim
  jak żywy — pancerz nad i pod kraterem zostaje; dno leja mapy ran gaśnie poza zakresem. Ściany przekroju tylko w zakresie
  rany, nad i pod nim strop i dno krateru (płaty).
- Kolejne trafienia sumują zakresy aż do całej wysokości (wtedy dawny słup). Rozdarcie (`onHullNodeLost`: zgniot przy
  taranie, rozpad, cięcie wraku) wymusza całą wysokość komórki; rzaz (wiązka, Mjolnir) — cała wysokość jak dotąd. Pełna
  naprawa w doku (`restoreHull`) czyści rany rodu.
- Opcja „Próba: rany od broni” — Kula (domyślnie) / Słup (dawny wygląd); `weaponWound`.
- Rozgrywka bez zmian (rejestr jest tylko w renderze).

## Poprawka 2026-12-09 — „nadal prostokąty” (test użytkownika w grze)

Przyczyna w kodzie wysokości ran, nie w torze do workera (rejestr liczy się w renderze z rekordu DMG_HOOK — ta sama droga
w trybie off i w workerze; opcje bez nowych kluczy w zapisie dostają domyślne „Przekrój” / „Kula” i idą rekordem obrazu).
Pomiar na prawdziwej mapie wysokości Bellatora (892 komórki z modelem, jedno trafienie w każdą):
- wysokość kadłuba w komórce (pokład − dno) jest mała: mediana 62 j., 10% < 33 j., a kula miała pion = promień dziury w 2D
  (najmniejsza rana 18 j., armata 36 j., Yamato 76 j.) → obejmowała całą wysokość → słup. Dawniej słupem było 133 / 379 /
  857 z 892 trafień (1 węzeł / armata / Yamato);
- środek komórki brzegowej leżał poza obrysem modelu z góry (79 z 892 komórek, NaN w mapie wysokości) → zawsze cała
  wysokość — dokładnie trafienia w burtę;
- wysokość środka z haszu per trafienie (0,2–0,8) — seria w jedno miejsce rozciągała ranę w pionową szczelinę.
Teraz: pion rany ≤ 0,28 wysokości kadłuba w tym miejscu (elipsoida), środek 0,34–0,66 z gładkiego szumu po położeniu
(seria trzyma wysokość), każde wcześniejsze trafienie w zasięgu nowej rany powiększa pion o 15% (słup po 7–11 trafieniach
w to samo miejsce, mediana 8–10), wysokość kadłuba w komórce z próbki 3 × 3 (`probeHullHeights`), rozdarcie w zasięgu
rany do 0,5 s po trafieniu (węzeł bez oparcia po kraterze) nie wymusza słupa. Po poprawce: 891 / 891 trafień to kula.

Które trafienia dają kulę: wszystko, co idzie przez `HullBodies.impact` z zabitym węzłem — pociski (także wylot
przebicia), wiązki trafiające punktowo, bomby, rakiety i torpedy przez `applyHexImpact`, wybuch reaktora. Słup jak dawniej:
rzaz (`cutSegment` — Hexlance, promień śmierci, laser złomiarza, strumień rdzenia), rów Mjolnira (wariant `kerf`),
rozdarcia (taran, rozpad, cięcie wraku). Trafienie bez zabitego węzła (HP z budżetu) rany nie zapisuje.

## Znane ceny i braki

- Płytki krater w burcie nie pokazuje się z góry jako wyrwa w obrysie, choć komórka nie żyje (pokład nad kraterem zostaje).
- Wysokość rany z gładkiego szumu po położeniu, nie z obrazu pocisku (`turretMuzzleZ` / `_shotLift` nie są podpięte do rejestru) — rany wypadają
  na różnych wysokościach, ale nie tam, gdzie widać tor pocisku.
- Wrak powstały z rozpadu traci zakresy ran-kul w swoim kawałku, jeśli magazyn wraku nie niesie martwych wpisów krateru
  (wtedy krater w wraku to słup).
- Tylne ściany to drugi rysunek skóry okrętu z ranami (wierzchołki × 2; fragmenty przegrywają głębią, ale głębia pisana
  w shaderze wyłącza wczesny test) — koszt do zmierzenia rano.
- Świecenie z wnętrza (kanał A) ma jedną barwę (bursztyn) — rdzeń reaktora nie jest niebieski.
- Strop i dno krateru są płaskie na podkomórkę (⅓ komórki) — schodki do oceny w obrazie.

## Testy (Node, bez karty)

- Nowe: `tests/wnetrzeRan.test.mjs` (10): wypiek — pełny metal w środku płyty, pustka między pokładami, ściana otwarta,
  odwrócony zwrot i nakładające się bryły; plik zapis → odczyt, `uklad`; kontur ścian (pas brzegu, normalne do środka
  dziury, przód trójkątów, profil wysokości, obrys bez ścian); rana-kula w ścianach (zakres, strop, dno); rejestr (kula,
  różne wysokości, suma do pełnej, rozdarcie, słup); zapis pola (martwy wpis w ranie, ponowny zapis po nowej ranie);
  WGSL wnętrza, maski skóry z raną-kulą i ścian przekroju (bez NaN / undefined, ten sam kod dla klonów z inną teksturą,
  szum w etapie wierzchołków z `textureSampleLevel`).
- Dotknięte, pojedynczo: `glebiaModeli`, `graBezGlsl`, `szewRenderu`, `graphicsQuality`, `graphicsAutoPreset`,
  `hullDamageCommands`, `hullSkinField`, `modele3dGra`, `statkiGlb`, `swiatloOkretow`, `statki3dMaterialy` — zielone;
  `hullDamageMap` 17 / 18 — test 11 (parametry stempli z pliku receptur dema `dema/bronie-webgpu/recipes.js`) pada niezależnie
  od tych zmian.

## Rano (po słowie „zrzuty”)

Zrzuty do `.tmp/wnetrze-ran/` (worker, `--mute-audio`): Bellator trafiony z boku różnymi broniami (przed / po, kamera
pochylona), Bellator przecięty taranem (zbliżenie, pochylona i z góry), pipeline'y synchroniczne strony i workera, koszt
klatki przed / po; potem `node scripts/pelne-testy.mjs` i wiedza do reguł (`okrety-glb`, `modele-3d`, `kadluby-belki`).

## 2026-12-09 — zrzuty z gry, poprawki A–C, wariant grafu, krok D

Harness: `node scripts/webgpu/wnetrze-ran-gra.mjs --query renderWorker=1 [--etapy kula,seria,warianty,glebia,zgniot,koszt,przekroj,zgory]`
(Bellator przypięty w głębi przestrzeni, trafienia w burtę od kamery pochylonej przez `HullBodies.impact`, warianty opcji
klikane w menu, taran drugim Bellatorem, koszt GPU z kanału zwrotnego workera). Zrzuty: `.tmp/wnetrze-ran/`.

Wyniki A–C (tryb gracza): kula działa w workerze — krater w burcie okrągły, pokład nad nim zostaje (`rana_warianty.png`:
Przekrój / Ciemne / Wyłączone z kulą, „Słup” — dawne prostokąty). Przekrój po przecięciu na pół — zamknięta ściana zamiast
wydmuszki (`przekroj_dawny_nowy.png`). Pipeline'y synchroniczne 0 (strona i worker) we wszystkich przebiegach.
Poprawki po zrzutach: zakres rany interpolowany między rogami komórki (tarasy na brzegu krateru), barwy przekroju (brązowy
„karton” — pas burty Bellatora jest w warstwie `systemy__`), płaty stropu i dna przycięte konturem i obrysem modelu (wystawały
z węższego dołu kadłuba schodkiem), słabsze osmalenie przekroju (rzaz zaciemniał całą ścianę), ostre granice przekroju (próg
0,5 z szerokością piksela — `fwidth`), linia cięcia metalu, szwy płyt, żebra kratownicy, rury w przekroju.

Koszt GPU opcji (1600 × 900, 2 uszkodzone + 1 cały Bellator, zoom 0,55): Wyłączone 0,416 ms, Ciemne 0,454, Przekrój 0,455
(dwa okrążenia, te same liczby) — +0,04 ms.

OKRĘT BEZ RAN = HEAD (wymaganie: wydajność nie może spaść). Skóra ma dwa warianty grafu: dawny (okręt bez zabitych komórek,
budowle świata — `makeHullSkinMaterial(mat)`) i „z ranami” (`{ wounds: true }`: rana-kula, krok D, normalna płatka); wybór
na okręt w `syncSkin` (`inst.skinWounds`), oba rozgrzewane. WGSL wariantu dawnego = HEAD bit w bit (porównanie w Node,
`.tmp/wnetrze-ran/graf/porownaj-graf.mjs`). Pomiar narzędziem sesji „Koszt zbliżenia” (Bellator bez ran, zoom 3,2,
5120 × 1440, Ultra, tryb gracza, 3 pary na zmianę z eksportem `git archive HEAD`): GPU teraz 10,17 / 9,06 / 9,96 ms, HEAD
10,10 / 10,04 / 9,10 ms — bez różnicy. CPU `renderSingle` workera w drzewie roboczym 7,4–9,5 ms wobec 1,4–1,9 ms na HEAD:
profil — `syncShipModels3D` 0,03 ms, reszta to natywne oczekiwanie na GPU (`onSubmittedWorkDone`, `setPipeline`,
`writeBuffer`); przekazane sesji „Koszt zbliżenia”.

Rana-kula — poprawka po teście użytkownika („nadal prostokąty”): opis w sekcji „Poprawka 2026-12-09” wyżej.

### Krok D — głębia zgniotu i ran (`woundDepthDeform`, `hullSkin3D.js`)

- Wybrzuszenie: −dywergencja przesunięć węzłów rogów komórki → pion od płaszczyzny gry (z × ścisk × 1,1, ścisk ≤ 0,7).
- Płatki: pas do ~0,85 pola żywe − martwe z jądra 4 × 4 komórek, obrót wokół zawiasu ku zewnątrz powierzchni (normalna
  spoczynku), kąt × siła zdarzenia (`PETAL`: broń 1, zgniot 0,6, rzaz 0,15, komórka spoza magazynu 0,4 — w stanie martwej
  komórki pola, `−siła`); długość płatka 0,55–1 komórki; normalna obrócona razem z płatkiem (`normalNode` z varyingu, tylko
  modele bez mapy pokładu). Pierwsze strojenie (kąt 1,15, długość do 2 komórek) dawało kolce — skrócone.
- Postrzępienie: szum po położeniu i wysokości (przerwy i nierówne płaty).
- Ściany przekroju i ciemne wnętrze idą za wybrzuszeniem (ten sam węzeł); ściana nie zawija się z płatkiem.
- Tylko LOD0 i pełna geometria (`userData.deform`), opcja „Próba: głębia zgniotu” (`woundDepth`, domyślnie włączona),
  warstwa głębi z zapasem 0,3 wysokości modelu nad i pod (`DEFORM_SLAB_MARGIN`).
- Znane ceny: cień własny z mapy wysokości płatków nie widzi; ściana przekroju nie zawija się z płatkiem.

Wypiek wnętrza: oczko floty = długość modelu / 124 (Bellator 5 j.; decyzja „Fizyka 3D”: pamięć karty rośnie z sześcianem —
2,5 j. to 12,35 MB dla Bellatora, ~190 MB dla flagowca; 4 j. — 3,14 MB; 3 j. — 7,2 MB).

### Koszt wnętrza — poprawka (2026-12-09, wymaganie: ranne okręty z bliska bez straty wydajności)

Wnętrze (tylne ściany) rysuje się ze skóry NAJNIŻSZEGO poziomu (`INTERIOR_SKIN_LOD` = 2; do czasu jej zbudowania — poziom 1,
potem skóra egzemplarza) z odsunięciem głębi ~12 j. (`INTERIOR_DEPTH_BIAS` slab 0,2 / real 8). Kadr: jeden ranny Bellator
z bliska (zoom 1,6, LOD0 / pełna), tryb gracza, gra w pauzie, 2 okrążenia naprzemiennie, GPU p50 [ms]:

| wariant | 1600 × 900 przed | 1600 × 900 po | 5120 × 1440 Ultra po |
|---|---|---|---|
| Wyłączone | 2,42 / 2,28 | 1,50 / 1,56 | 3,38 / 3,40 |
| Ciemne | 3,08 / 3,04 (+0,71) | 1,66 / 1,67 (+0,14) | 3,48 / 3,50 (+0,10) |
| Przekrój | 3,08 / 3,12 (+0,75) | 1,67 / 1,62 (+0,12) | 3,49 / 3,50 (+0,10) |
| Przekrój + głębia zgniotu | 2,95 / 3,07 | 1,70 / 1,67 (+0,16) | 3,51 / 3,52 (+0,13) |

(„przed” i „po” to różne przebiegi — różne rany w kadrze; porównywać dodatek w obrębie przebiegu.) Przy rozdzielczości
użytkownika wnętrze + przekrój + głębia zgniotu = +0,13 ms (+3,8%). Mało próbek w oknie (3–7; zegar GPU co kilka klatek w
pauzie) — rząd wielkości, nie trzecie miejsce po przecinku. Pipeline'y synchroniczne 0 we wszystkich przebiegach.

Krok D — strojenie po zrzutach: ścisk = −dywergencja + 0,9 × wgniecenie węzłów (sama dywergencja przy taranie prawie nic nie
dawała — zgniot zabija węzły), przesunięcie płatka ≤ 0,4 komórki (drzazgi z rozciągniętych trójkątów). Zrzuty do oceny:
`.tmp/wnetrze-ran/raport/` (1 warianty kuli, 2 seria 10 trafień, 3–4 płatki duży / mały krater wł. / wył., 5–6 zgniot
pochylona / z góry wł. / wył., 7 przekrój dawny / nowy).

### Wnętrze tylko przez dziurę (2026-12-09, po zrzutach z LOD2)

Skorupa z LOD2 (uproszczona bryła) bywa szersza niż pełny model: tylne ściany wychodziły spod burty („fartuch”) i miejscami
przed pancerz (kropki wzoru przekroju na pancerzu z dala od rany). Poprawka: skorupa wsunięta o 4 j. wzdłuż normalnych,
a piksel wnętrza tylko w objętości pełnego modelu — mapa zawierania RG16F (pokład, dno z rzutu z góry; poza obrysem
odrzucenie), zapas 0,75 j. (`HULL_INTERIOR_LOOK.shrink` / `contain`). Sprawdzenie liczbą: etap harnessu `czystosc` (ten sam
kadr z wnętrzem Wyłączone / Przekrój / Wyłączone; różne piksele poza maską kolumn martwych komórek ma być tyle, co szum A↔A2).

## 2026-12-09 — zgłoszenie z gry: krater niewidoczny, wrak „wraca” do pełnego modelu, taran dubluje frachtowiec

Odtworzenie PRAWDZIWĄ rozgrywką w trybie gracza (`node scripts/webgpu/wnetrze-ran-gra.mjs --query renderWorker=1 --etapy
ostrzal,wrak,taran`; A/B: `--krater stary`, `--wrak stary`, `--rany off`), diagnostyka egzemplarzy z workera
(`shipModels3DDiag`: sztywna bryła / skóra, węzły ciała).

1. **Krater niby jest, a nie ma.** Przyczyna (nasza, krok C): rana-kula leżała w połowie wysokości burty także w głębi
   kadłuba — z kamery gry (pochylonej / z góry) pokład nad nią zostawał cały i rana wyglądała jak osmalenie. Poprawka:
   kula w połowie wysokości tylko na komórce brzegu obrysu modelu (`hullEdgeAt`), komórka w głębi — misa otwarta od pokładu
   (`WOUND_HEIGHT.bowl` 0,55 wysokości kadłuba, płytsza ku brzegowi rany). Zrzuty: `.tmp/wnetrze-ran/porownanie_ostrzal_zoom045.png`,
   `porownanie_ostrzal_zoom2.png` (Iron Skull po 5 seriach wież gracza; przed — `gra-przed`, po — `gra-po`). Znane: ściana
   przekroju na burcie z żarem mapy ran wychodzi w pionowe pasy (żar nie zależy od wysokości).
2. **Taran „zdublował” frachtowiec** i **martwy statek „przywraca” pełny model** — jedna przyczyna, w HEAD (nie z opcji ran:
   ten sam obraz przy trzech opcjach wyłączonych): skóra FFD modelu buduje się porcjami w kolejce (`pumpSkinJobs`), a do
   tego czasu egzemplarz rysuje SZTYWNĄ bryłę — pełny model bez ran. Statek świeżo w kadrze (przylot, awans z ruchu tuż
   przed kontaktem) przy zajętej kolejce (bitwa) dostaje taran, kiedy skóry jeszcze nie ma: kadłub z wbitym dziobem Atlasa
   rysuje się cały, a każdy odłam (ten sam klucz skóry co ród) — jako cały frachtowiec (przy kolejce „zajętej” z harnessu:
   5 kawałków = 5 pełnych modeli). Poprawka: ranny kadłub (odłam, wrak, mniej węzłów niż najwięcej widziane) bez gotowej skóry
   zamawia PILNIE najtańszy poziom (LOD2, na początek kolejki — 1–2 klatki), odłam i wrak do tej pory bez obrazu kadłuba.
   Zrzuty: `.tmp/wnetrze-ran/porownanie_taran.png`, `porownanie_taran_po.png` (`gra-przed3` ↔ `gra-po3`). A/B harnessu:
   `setShipWoundLook({ rigidBuild, skinBusy })` (dawne rysowanie / kolejka zajęta — tylko zadania pilne).

Pipeline'y synchroniczne strony i workera 0, błędów workera 0 (`gra-po3/raport.json`).

### Pełny model na wraku — błąd ogólny, cztery kadłuby (2026-12-09, doprecyzowanie użytkownika)

Etap `smierc` harnessu (`--etapy smierc`, A/B `--wrak stary`): Bellator TN, frachtowiec TN M (`long_haul_freighter`, model
ruchu z `uklad`; rzaz za dziobem), fregata TN, Reaver — 4 trafienia, śmierć drogą gry (`applyDamageToNPC`), zrzuty: ranny,
zaraz po, 0,5 s, 5 s, 10 s z diagnostyką egzemplarzy. PRZED (dawne rysowanie): ranny frachtowiec i frachtowiec po rzazie
rysowane w całości, wrak fregaty i Reavera pełną bryłą tuż po śmierci i 0,5 s później (~5 s, do zbudowania skóry);
Bellator — skóra gotowa, bez objawu. Stan trwały w kodzie: brak miejsca w polu skóry albo model bez kratownicy dawały
sztywną bryłę bez końca. PO: żaden wrak ani odłam nie rysuje sztywnej bryły (−1 z `syncSkin` do czasu skóry), okręt
wchodzący w kadr już ranny rozpoznany po kratownicy zamówionej skóry; we wszystkich zrzutach skóra z ubytkami, 0 pipeline'ów
synchronicznych, 0 błędów workera. Arkusze: `.tmp/wnetrze-ran/smierc_{frachtowiec,fregata,reaver,bellator}.png` (górny
rząd przed, dolny po).

### Żar ściany przekroju (2026-12-09)

Po otwarciu pokładu ściana przekroju pod raną świeciła płaskim pomarańczowym prostokątem w pionowe pasy: żar i osmalenie
brały mapę ran i szum brzegu z położenia w poziomie (uv kratownicy), więc na pionowej ścianie wzór był stały w pionie, a
człon biały (× 5) przepalał bloom. Teraz: nieregularność z szumu 3D w układzie spoczynkowym modelu, żar tylko w pasie przy
krawędzi rany (profil przekroju), bez białego członu. Zrzut: `.tmp/wnetrze-ran/porownanie_zar_przekroju.png` (zoom 2, Iron
Skull po ostrzale). Zostaje: pionowe pasy żaru na samej burcie (skóra kadłuba — `applyHullSkinDamage`, ta sama mapa ran
z rzutu z góry na pionowej ścianie; w HEAD tak samo).
