# Spis statków i ich modeli 3D — przejście na kamerę pochyloną (2026-12-02)

Od 2026-12-02 gra domyślnie patrzy pochyloną kamerą (40°, reguła `core3d`, „POCHYLENIE KAMERY”). Kadłuby rysuje dziś
płaska skóra ze sprite'a (`src/3d/beamHullSkin.js`), więc pod kątem wyglądają jak ściśnięta naklejka — każdy statek
potrzebuje prawdziwego modelu 3D. Kierunek modeli: okręty skryptami w Blenderze („rocks” — pancernik TN, 2026-11-30),
obraz-wzór 3D przed modelem (z samego sprite'a wychodzi płasko), dawne modele `src/3d/ships3d/` nie są fundamentem
(user: „fresh start”). Droga wpięcia w grę: model przypięty do płaskiej siatki komórek silnika belek jak w demie
`dema/statki-3d.html?glb=…&fizyka=1`.

Stan 3D — skróty:
- **brak** — tylko sprite (płaska skóra);
- **dawny-r** — dawny model `ships3d` rzeźbiony ręcznie (`atlasHull3D.js`, `fleetHull3D.js`);
- **dawny-a** — dawny model `ships3d` z automatu (`autoHull3D.js`: płyta z alfy sprite'a + tarasy);
- **Blender** — model z Blendera (`.tmp/blender/<okręt>/eksport/<okręt>.glb`);
- **W GRZE** — model z Blendera wpięty w grę (`assets/ships3d/<okręt>.glb`, narzędzie `scripts/statki-glb-gry.mjs`,
  rejestr `src/3d/ships3d/ships/shipGlb.js`; § „W grze” niżej).

## W grze (2026-12-02)

Gra ma TYLKO statki 3D (opcja „Statki 2D / 3D” usunięta, reguła `modele-3d`). Kadłub z modelem z Blendera rysuje ten
model, każdy inny — dawny model `ships3d`; skóra sprite'a tylko na proxy ruchu v2 i przy maskowaniu. Fizyka bez zmian
(silnik belek z maski sprite'a) — model z Blendera musi leżeć na sprite'cie swojego kadłuba (środek płótna = (0, 0)).

| plik gry (LOD0, `_lod1`, `_lod2`) | źródło | kadłub gry | trójkąty źródła | trójkąty plików LOD0 / LOD1 / LOD2 | skóra FFD w GPU LOD0 / LOD1 / LOD2 | MB (3 pliki) | uwagi |
|---|---|---|---|---|---|---|---|
| `fregata-tn` | `.tmp/blender/fregata-tn` (2026-12-02 00:52) | `terran_frigate` (Custos) + piracki Marauder | 247 tys. | 26 722 / 6 588 / 1 329 | 29,5 / 6,7 / 1,3 tys. | 0,81 + 0,23 + 0,06 | |
| `niszczyciel-tn` | `niszczyciel-tn` (01:25) | `terran_destroyer` (Hasta) | 370 tys. | 37 718 / 8 677 / 1 682 | 40,6 / 9,9 / 1,7 tys. | 1,14 + 0,30 + 0,07 | |
| `pancernik-tn` | `pancernik-tn` (12-01 22:36) | `terran_battleship` (Bellator; piracki Iron Skull do 2026-12-04) | 456 tys. | 72 073 / 19 470 / 2 727 | 83,4 / 22,7 / 3,1 tys. | 2,12 + 0,64 + 0,11 | wielka wieża w osi wycięta — w jej miejscu Yamato L z gry (gniazdo special) |
| `flagowiec-tn` | `flagowiec-tn` (12-02, po poprawkach) | `terran_flagship` — superkapitał TN w całej grze: okręt startowy gracza, kadłub z rynku, NPC „supercapital”, piracki Iron Skull SC | 765 tys. | 127 606 / 31 261 / 4 679 | 145 / 36 / 5,1 tys. | 3,40 + 0,97 + 0,15 | flagowiec = dopracowany Colossus (user 2026-12-03); sprite = rzut modelu z góry (`src/assets/ships/flagowiec-tn.png`), dwie wielkie wieże → Yamato (3 lufy) |
| `prom-tn` | `.tmp/blender/prom-tn` (2026-12-03, wzór „prom b”, user: „tak jest git, wgraj do gry”) | `inter_station_shuttle` (prom międzystacyjny) i `crew_shuttle` (ten sam sprite) — po awansie z bańki do NPC, wahadłowiec z wezwań, kadłub gracza z portu; proxy w bańce dalej sprite | 46 tys. | 14 214 / 2 267 / 797 | nie mierzone | 0,43 + 0,06 + 0,03 | eksport w skali frachtowca TN — narzędzie kładzie go na sprite'cie kadłuba (`uklad`: skala 0,17, długość 63,5 j.); LOD1 i LOD2 z brył złożonych w Blenderze (`zrodlaLod`), nie z odchudzania; kontenery są częścią modelu; dysze modelu 1,8 j. szerzej niż markery MAIN sprite'a |
| `megafrachtowiec-tn` | `.tmp/blender/megafrachtowiec-tn` (2026-12-03, user: „tak jest git, wgraj do gry”) | `megafreighter` — megafrachtowiec ruchu v2 (jeden kadłub) po awansie z bańki do NPC; proxy w bańce dalej sprite (teraz rzut modelu); pociąg gracza (`megafreighter_front` / `_wagon` / `_back`) bez zmian | 396 tys. | 137 151 / 25 733 / 3 677 | nie mierzone | 3,63 + 0,82 + 0,14 | model 2144 × 284 j. nie mieścił się w dawnym sprite'cie (2700 × 863 j.) — narzędzie skaluje go do długości kadłuba gry (`uklad`: skala 1,285, dx 88,67 → 2755 × 365 j.) i robi z rzutu nowy sprite kadłuba `assets/ships/megafrachtowiec-tn.png` (2760 × 400) oraz wariant bez kontenerów i pokryw `_empty` (ładownia roju); kolizje z nowego obrysu (kadłub węższy: 365 j. zamiast 863); kontenery są częścią modelu; budżety klasy superkapitału (przy 90 tys. zbiorniki i dzwony silników wychodziły pogniecione); mostek TN IV na dachu kabiny; narzędzie `scripts/webgpu/megafrachtowiec-gra.mjs` |
| `niszczyciel-piraci` | `.tmp/blender/niszczyciel-piraci` (2026-12-03, user: „jest ok pokaz jak wyglada w grze”) | `pirate_destroyer` — Reaver, pierwszy własny model piratów („składak z łupów”); `uklad` skala 0,5287 (342,6 j.), sprite ramy = rzut modelu (1440 × 480, 4 px/j.), własna paleta `reaver`, wieże gry w skali klasy M (`turretTier`) | 183 tys. | 37 459 / 8 316 / 1 765 (pełny 154 208); LOD1 i LOD2 z brył (`zrodlaLod`, `gra/lod_bryly.py`) | 38 / 9 / 1,8 tys. | 1,07 + 0,22 + 0,07 (pełny 3,68) | zrzuty: `node scripts/webgpu/niszczyciel-piraci-gra.mjs` |
| `pancernik-piraci` | `.tmp/blender/pancernik-piraci` (2026-12-04, user: „Tak, wepnij”) | `pirate_battleship` — Iron Skull, drugi własny model piratów (ta sama flota co Reaver); `uklad` skala 0,5195 (675,4 j. — długość obrysu dawnego sprite'a), sprite ramy = rzut modelu (1440 × 640, 2 px/j.), paleta `reaver` | 456 tys. | 98 846 / 19 161 / 3 378 (pełny 359 528); LOD1 i LOD2 z brył (`zrodlaLod`, `gra/lod_bryly.py`) | nie mierzone | 3,31 + 0,60 + 0,15 (pełny 9,95) | gniazda z raportu eksportu: 8 głównych (po 2 na 4 ciężkich barbetach), 6 pomocniczych, 5 specjalnych; mostek TN IV na dachu cytadeli; zrzuty: `node scripts/webgpu/statki3d-gra.mjs --kadry pirPancernik` |
| `citadella-tn` | `citadella-tn` (12-03 09:24, etap 2) | `terran_carrier` (Citadella, lotniskowiec) | 1,10 mln | 88 681 / 22 580 / 3 228 | — | 2,61 + 0,76 + 0,12 | sprite = rzut modelu z góry (`src/assets/ships/citadella-tn.png`, 2160 × 800, płótno 1080 × 400 j. — dawny `terrancarrier.png` miał 1080 × 608 j. i inny obrys, zostaje w demach); gniazda z raportu (10 main, 17 aux, 2 special, 11 hangar: 8 wylotów i 3 wrota dachowe) z id dawnych; pole siłowe wylotów hangarów pominięte (nieprzezroczysty materiał gry zasłoniłby wnętrza — świeci obrzeże) |

Poziomy szczegółów (2026-12-03, budżety klas od użytkownika: superkapitał 100–150 / 25–40 / 3–5 tys., pancernik i lotniskowiec 60–100 /
15–25 / 2–4 tys., niszczyciel i fregata 20–40 / 5–10 / 1–2 tys.): trzy pliki z jednego eksportu (`scripts/statki-glb-gry.mjs`),
gra wybiera poziom wg długości okrętu na ekranie (LOD0 od 900 px, LOD2 poniżej 130 px, histereza 15%) — zoom z góry:
flagowiec LOD0 od ~0,58 / LOD2 poniżej ~0,084, Citadella 0,83 / 0,12, pancernik 1,45 / 0,21, niszczyciel 3,6 / 0,52, fregata LOD0 nigdy /
LOD2 poniżej 0,85. Skóra FFD (wgniecenia z węzłów kadłuba) dzieli długie krawędzie z krokiem per poziom — przyrost
≤ 1,2–1,25 × trójkątów pliku (kolumna „skóra”). Opis drogi: reguła `okrety-glb`.

Pomiar 2026-12-03 (`node scripts/webgpu/koszt-klatki.mjs --scena bitwa-duza --ab lod0,lod1 --rundy 6`: 120 okrętów TN i
piratów, zoom 0,1, 1920 × 1080, tryb off, A/B w jednej stronie; wynik `.tmp/statki3d/koszt-lod.json`):

| wariant | trójkąty kadłubów w kadrze | egzemplarze LOD0 / LOD1 / LOD2 | GPU klatki | CPU `Core3D.render` | draw calle |
|---|---|---|---|---|---|
| LOD wg ekranu (gra) | 0,19–0,32 mln | 0 / 3 / 116 | 0,97 ms | 2,42 ms | 130 |
| wszystkie LOD1 | 0,93–1,25 mln | 0 / 111 / 0 | 1,12 ms | 2,72 ms | 129 |
| wszystkie LOD0 (bez LOD) | 3,7–5,0 mln | 113 / 0 / 0 | 1,87 ms | 2,58 ms | 123 |

LOD zdejmuje ~94% trójkątów i ~połowę czasu GPU klatki takiej bitwy; CPU bez zmian (rysunków tyle samo — koszt CPU three
zależy od liczby rysunków, nie trójkątów).

POZIOMY UPROSZCZONE Z BLENDERA (2026-12-03; user: „Modele sie rozjezdzaja, trójkątują” — przyczyna: LOD1 / LOD2 z
odchudzania tysięcy osobnych płyt; zasada użytkownika: „jak teraz cos odpalamy to model glowny+lod robimy”): LOD1 i LOD2
składa Blender z brył modelu (`gra/lod_bryly.py` w folderze modelu → `eksport/<model>-lod1.glb`, `-lod2.glb`, wpis
`zrodlaLod` w `MODELE`). Okręty TN: wspólny rdzeń `.tmp/blender/lod-wspolne/lod_tn.py` (masy → ściany i płyty z połaciami,
etapy modelu przez filtr prymitywów, WARP po cięciach, Blender w tle na kopii sceny — `tlo.py`). Pilot: niszczyciel TN
(zaakceptowany 2026-12-03; zrzuty `.tmp/lod-z-blendera/pilot-plansza.png`: LOD2 z odchudzania gubił skrzydła delty).
Trójkąty plików poziomów (po krokach narzędzia — orientacja, widoczność; bez odchudzania). Zrzuty przed / po z gry na
maksymalnym oddaleniu (zoom 0,035) i na progu LOD1 / LOD2: `.tmp/lod-z-blendera/bellator/`, `.tmp/lod-z-blendera/fracht/`
(harnessy `.tmp/lod-z-blendera/lod-gra.mjs --slonce 1` — okręty z wezwań po słonecznej stronie Ziemi; `lod-ruch.mjs` — proxy
ruchu w porcie Ziemi):

| model | LOD1 odchudzanie → bryły | LOD2 odchudzanie → bryły | budżet | stan |
|---|---|---|---|---|
| `prom-tn` | — → 2 267 | — → 797 | 4 000 / 800 | w grze (`zrodlaLod`) |
| `niszczyciel-piraci` | — → 8 316 | — → 1 765 | 9 000 / 1 800 | w grze (`zrodlaLod`, sesja Reavera) |
| `pancernik-piraci` | — → 19 161 | — → 3 378 | 25 000 / 4 000 | w grze (`zrodlaLod`, 2026-12-04) |
| `niszczyciel-tn` | 8 677 → 8 411 | 1 682 → 1 467 → 1 870 (mapa materiałów, 2026-12-07) | 9 000 / 1 900 | w grze (`zrodlaLod`; 2026-12-07 — mapa materiałów LOD2 i AO z pełnego modelu, niżej) |
| `fregata-tn` | 6 588 → 6 959 | 1 329 → 991 | 7 000 / 1 500 | pliki eksportu gotowe, bez sprawdzenia w grze |
| `pancernik-tn` | 19 470 → 19 612 | 2 727 → 2 260 → 3 414 (mapa materiałów, 2026-12-06) | 20 000 / 3 600 | w grze (`zrodlaLod`, 2026-12-04; LOD2 z odchudzania potrzebował błędu 99,8 j.; LOD2 z brył z bębnem rowu osi i pasem rdzenia; 2026-12-06 — mapa materiałów LOD2 i AO z pełnego modelu, niżej) |
| `flagowiec-tn` | 31 261 → 28 508 | 4 679 → 2 949 | 32 000 / 4 500 | pliki eksportu gotowe, bez sprawdzenia w grze |
| `frachtowiec-tn-s` / `-m` / `-l` | 6 tys. / 7,2 tys. / 10,5 tys. (budżet dawny) → 3 698 / 5 248 / 6 919 | 6 000 / 7 200 / 10 500 → 1 140 / 1 647 / 2 460 | 5 000 / 7 000 / 9 000 — 1 500 / 2 000 / 3 000 | w grze (`zrodlaLod`, 2026-12-04; `gra/lod_bryly.py` frachtowca: masy z `poszycie()`, kręgosłup z pełnych belek, kontenery i pokrywy jako pudła z nazwami ładunku) |
| `citadella-tn`, `megafrachtowiec-tn` | odchudzanie | odchudzanie | | do zrobienia |

POZIOMY Z BRYŁ Z DALEKA — „BIAŁA BRYŁA” (2026-12-06, Bellator; user: „finalnie widzę białą bryłę na oddaleniu”). Pomiar w
grze (`.tmp/bellator-lod/narzedzia/lod-pomiar.mjs`: kadr z tłem bez modelu, maska okrętu, jasność = średnia luminancja sRGB
w rdzeniu maski, różnica LODk − LOD0 z tego samego przebiegu; preset Ultra, słońce): poziomy z brył wszystkich modeli z
`zrodlaLod` są z daleka jaśniejsze i gładsze niż LOD0 — Bellator LOD2 +0,033…+0,066, LOD1 +0,033…+0,041 (pochylona 40°),
Hasta, Iron Skull, frachtowce i prom podobnie, Reaver i Atlas słabiej. Przyczyny: AO plików z brył liczone na samych bryłach
(duże otwarte płyty: AO pancerza 0,83 wobec 0,54 w LOD0 — w słońcu też się liczy: światło pośrednie, `aoDir`, brud
zagłębień) i jednolity jasny wierzch płyt. Poprawka Bellatora (opcje włączane per model): mapa materiałów modelu głównego
na wierzchu płyt LOD2 (rdzeń TN, `mapa`) i AO z pełnego modelu (`aoZPelnego` narzędzia). A/B (dL0z — różnica jasności;
dOdch — odchylenie LODk − LOD0; pochylona, słońce):

| wariant | LOD2 20 / 35 / 60 / 90 px | LOD1 35 / 90 / 130 / 200 px |
|---|---|---|
| przed | +0,066 / +0,040 / +0,038 / +0,034 | +0,034 / +0,038 / +0,041 / +0,041 |
| sama mapa materiałów LOD2 (LOD1: mapa 4 j.) | +0,053 / +0,030 / +0,029 / +0,024 | +0,037 / +0,040 / +0,043 / +0,043 |
| samo AO z pełnego modelu (średnia w kuli 8 / 4 j.) | +0,004 / −0,017 / −0,022 / −0,026 | +0,016 / +0,017 / +0,020 / +0,020 |
| mapa + AO, waga widoku kamery gry, AO w przestrzeni shadera | −0,004 / −0,031 / −0,033 / −0,038 | −0,000 / +0,004 / +0,006 / +0,006 |
| mapa + AO + ton z jasności pełnego modelu (odrzucone) | −0,020 / −0,045 / −0,047 / −0,051 | −0,023 / −0,019 / −0,015 / −0,015 |
| **po** (LOD2: mapa + AO o średnim brudzie zagłębień; LOD1: AO) | +0,012 / −0,013 / −0,013 / −0,018 | −0,000 / +0,004 / +0,006 / +0,006 |
| po, kamera z góry (przed: LOD2 +0,055…+0,058, LOD1 +0,023…+0,036) | −0,007 / +0,001 / −0,004 / −0,004 | −0,014 / −0,003 / −0,013 / −0,005 |

Odchylenie (struktura) po: LOD2 −0,008…−0,014 (pochylona, 35–90 px), −0,022…−0,026 (z góry), LOD1 −0,004…−0,022 — LOD0 ma
więcej drobnego ciemnego detalu (szczeliny, rury), którego bryły nie mają. Przy 20 px (maks. oddalenie, ok. 22 px okrętu)
jasność samego LOD0 waha się między przebiegami o ±0,015 (0,632 / 0,647 / 0,633) — liczby 20 px są przybliżone. Ciemny rów
osi od śródokręcia do dziobu LOD0 przy 20 px jest w LOD2 słabszy (rury i wnętrze rowu widziane pod kątem — mapa na połaciach
okapu go nie dała). Pliki gry: LOD0 i `_pelny` bajt w bajt jak przed; plansze `.tmp/bellator-lod/po/`, przebiegi
`.tmp/bellator-lod/ab/`.

Hasta (2026-12-07, ta sama droga; pochylona, słońce, preset Ultra — LOD2 wg ekranu przy 20–60 px, LOD1 przy 90–200 px;
przebiegi Hasty są powtarzalne co do liczby, także przy 20 px). Mapa LOD2: komórka 6 × 5 j., 4 × 4 próbki, `mapa_ciemne` 0,2
(większością prawie żadna komórka nie była ciemna — stal ciemna z góry to 15% pola w wąskich listwach); AO z pełnego modelu
w kuli 3 j. bez trybu brudu (dL0z / dOdch):

| wariant | LOD2 20 / 35 / 60 px | LOD1 90 / 130 / 200 px |
|---|---|---|
| przed | +0,057 / +0,053 / +0,049 (odch −0,028 / −0,029 / −0,025) | +0,031 / +0,034 / +0,036 |
| mapa (większość, 6 × 5 j.) + AO kula 6 j., brud; LOD1 kula 4 j. | −0,001 / −0,002 / −0,003 (odch −0,054 / −0,041 / −0,047) | −0,020 / −0,016 / −0,014 |
| j.w., LOD2 bez brudu | −0,026 / −0,029 / −0,029 (odch −0,033 / −0,034 / −0,040) | j.w. |
| mapa 5 × 5 j., LOD1 kula 6 j. | +0,000 / −0,002 / −0,003 (bez zmiany wobec 6 × 5) | −0,033 / −0,029 / −0,027 |
| mapa `mapa_ciemne` 0,2, AO kula 3 j., brud | +0,013 / +0,007 / +0,003 (odch −0,032 / −0,029 / −0,030) | −0,011 / −0,006 / −0,005 |
| j.w., AO LOD2 kula 2 j., brud | +0,030 / +0,024 / +0,022 | j.w. |
| samo AO kula 3 j. (LOD2 bez mapy) | +0,013 / +0,012 / +0,009 (odch −0,032 / −0,026 / −0,030) | j.w. |
| **po** (`mapa_ciemne` 0,2 + AO kula 3 j. obu poziomów, bez brudu) | +0,002 / −0,002 / −0,007 (odch −0,019 / −0,024 / −0,023) | −0,011 / −0,006 / −0,005 (odch −0,010 / −0,017 / −0,010) |
| po, kamera z góry (przed: LOD2 +0,067…+0,079, LOD1 +0,029…+0,041) | +0,015 / +0,001 / +0,001 | −0,018 / −0,009 / −0,007 |

Mapa daje mało (dL0z −0,01…−0,016 i odchylenie +0,006…+0,013 wobec samego AO): Hasta z góry ma mało ciemnego detalu na
wierzchu płyt, a więcej maszynowni na burtach niż LOD0. LOD2 1 870 trójkątów (budżet 1 800 → 1 900, klasa 1–2 tys.), LOD1
bez zmian geometrii (plik eksportu z 12-03 zostaje: obecny rdzeń składa LOD1 Hasty minimalnie inaczej — 8 391 zamiast
8 411 widocznych). LOD0 i `_pelny` bajt w bajt jak przed. Plansze `.tmp/bellator-lod/hasta-po/`, przebiegi
`.tmp/bellator-lod/hasta/ab/`.

GEOMETRIA OKRĘTÓW — opcja grafiki (2026-12-03, user: „geometria low/med/high w ustawieniach”; Opcje → Grafika, pole
`shipGeometry`): kropkowane rysy wzdłuż krawędzi i postrzępione brzegi na modelach z bliska bierze odchudzenie drobnych
detali do budżetu LOD0 (pełna widoczna geometria ich nie ma; A/B w grze: warstwa głębi, skóra FFD, zamek brzegów i
odchudzanie ścian otwartych jedną stroną — bez poprawy). Ustawienia: Niska — najwyżej LOD1, LOD2 poniżej 220 px;
Średnia — LOD0 / 1 / 2 jak wyżej (presety Średnia i Wysoka); Wysoka — progi 450 / 90 px i z bliska zamiast LOD0 plik
`<model>_pelny.glb` (preset Ultra; pliki wczytywane dopiero przy tym ustawieniu):

| plik `_pelny` | trójkąty | MB |
|---|---|---|
| `fregata-tn_pelny.glb` | 140 456 | 3,2 |
| `niszczyciel-tn_pelny.glb` | 196 968 | 4,4 |
| `pancernik-tn_pelny.glb` | 238 768 | 5,3 |
| `flagowiec-tn_pelny.glb` | 423 373 | 9,4 |
| `prom-tn_pelny.glb` | 49 729 | 1,1 |
| `megafrachtowiec-tn_pelny.glb` | 354 430 | 6,7 |
| `pancernik-piraci_pelny.glb` | 359 528 | 9,9 |

Colossus z Blendera (`colossus-tn`, 1,23 mln trójkątów, user: słabo) nie jest w grze — zastępuje go flagowiec; rama Colossusa
(`terran_supercapital`) zostaje w danych (kreator kadłubów).

Piraci: rama kadłuba TN tej samej klasy (`PIRATE_HULL_AS_TERRAN`, `src/data/ships.js`; superkapitał — flagowiec) i czerwone
malowanie (paleta `pirate`, `shipGlb.js`). Nie w grze: frachtowiec TN (`frachtowiec-tn` — nie ma
kadłuba gry o jego kształcie, 914 × 104 j.), małe maszyny (myśliwce — gałąź `mysliwce-3d`).

IRON SKULL — WPIĘCIE (2026-12-04, `pirate_battleship`, model `pancernik-piraci`, ta sama flota co Reaver; użytkownik:
„Tak, wepnij”): wpięty drogą Reavera — poza tabelą `PIRATE_HULL_AS_TERRAN`, NPC-pirat typu `battleship` bez jawnej ramy TN
lata ramą `pirate_battleship` (gałęzie typu z `isPirate` w tych samych resolverach; jawna rama `terran_battleship` — statek
ruchu pirata po awansie — zostaje przy danych TN; wezwanie `pirate_battleship` / `battleship` z frakcją piratów →
`pirate_battleship`). Rama klonuje Bellatora z `defaultNpcLoadout` (Yamato L na jednym gnieździe special — wybór po kącie
trafia w gniazdo dziobowe w osi). Model: `uklad` skala 0,5195, dx 0 (1300 j. eksportu → 675,4 j., długość obrysu dawnego
sprite'a), paleta `reaver`, budżety [96 000, 25 000, 4 000] (świecące materiały LOD0 nie są odchudzane — plik 98 846),
LOD1 / LOD2 z brył (`zrodlaLod`: 19 161 / 3 378 trójkątów po usunięciu ścian niewidocznych), plik pełny 359 528. Sprite
ramy = rzut modelu `src/assets/ships/pancernik-piraci.png` (1440 × 640, 2 px/j., płótno 720 × 320 j.); dawny
`piratebattleship.png` zostaje (tło bitwy w głębi, dawny model `ships3d`). Gniazda edytora (`spriteRevision: 3`,
`MODEL_SPRITE_REVISION`; liczby jak przed modelem — 8 / 6 / 5, id dawnych gniazd): 4 ciężkie barbety po 2 gniazda główne
w poprzek (±40 j. modelu od środka barbety), 6 małych barbet (B, C, D obu burt) — pomocnicze; specjalne: 2 małe barbety
pod barkami dziobu (A), wyrzutnia 3 × 5 (gniazdo na pokładzie nad nią — sama wyrzutnia leży pod sponsonem C), rufa w osi
(x −490 j. modelu) i nasada środkowego pazura taranu w osi (x 560 j. modelu — tak daleko, bo łuki dział NPC liczą się
z elipsy rozpiętej na gniazdach: przy gnieździe bliżej rufowe ciężkie wieże dostawały łuk 135° i pancernik walczył rufą
do celu, `tests/npcWeaponArcs.test.mjs`); 4 dysze MAIN w wylotach dzwonów. Mostek: strefa poziomu IV (156 × 80 px) na
dachu cytadeli (x 20 j. modelu), dawna strefa — wariant `dawny` (dawny model mostka `ironskull`, gra go nie wybiera).
Rdzeń: komora tuż za strefą mostka w osi (automat kładzie ją pod cytadelą, w strefie mostka), promień jak dawniej w j.
świata; zbiornik paliwa w miejscu zbiornika zewnętrznego modelu (lewa burta śródokręcia); luk ładowni za cytadelą; tabele
ze sprite'a przeliczone tylko w wierszu kadłuba (lampy nawigacyjne i pokładowe, wieże proxy, obrys ruchu). Zrzuty:
`node scripts/webgpu/statki3d-gra.mjs --kadry pirPancernik`. Źródło i odbudowa modelu: `.tmp/blender/pancernik-piraci/README.md`.

Źródła danych: profile `src/data/ships.js:209-279`, sprite'y NPC `index.html` (`HULL_SPRITE_PATHS_BY_ID`,
`getNpcHullRenderProfileId`, `model3DIdOf`), ruch v2 `src/data/trafficHulls.js`, `src/data/workHulls.js`, gracz
`src/data/playerHullCatalog.js`, rejestr dawnych modeli `src/3d/ships3d/ships/ships3D.js`, `fleetHulls3D.js`, `autoHulls3D.js`.

## 1. Gracz

| id | nazwa / klasa | sprite | płótno [j.] | stan 3D |
|---|---|---|---|---|
| `flagship` (rama `terran_flagship`) | Flagowiec Terra Novy — OKRĘT STARTOWY od 2026-12-02 | `src/assets/ships/flagowiec-tn.png` (rzut modelu, 3200 × 960 px) | 1600 × 480 | **W GRZE** `flagowiec-tn.glb` |
| `atlas` | Atlas, superkapitał gracza (chwilowo poza grą — zostaje w danych) | `assets/capital_ship_rect_v1.png` | 1800 × 806 | dawny-r; próby w Blenderze bez plików na dysku |
| `corvus` | Corvus, fregata rakietowa | sprite Custosa (`terranfrigate.png`); osobny `assets/ships/corvus.png` niepodpięty | 216 × 161 | dawny-r (kopia Custosa) |
| `megafreighter_front` / `_wagon` / `_back` | megafrachtowiec: lokomotywa, wagon, ogon | `assets/megafreighter{front,wagon}.png`, `megafrieghterback.png` | moduł 2760 × 1554 | dawny-a × 3 |

Pozostałe kadłuby gracza to kadłuby NPC z tabeli 2 (Custos, Hasta, Bellator, Citadella, Colossus, zdobyczne
Marauder / Reaver / Iron Skull). Fregata zwiadu z ładowni = `terran_frigate`.

## 2. NPC kapitałowe

| id | nazwa / klasa | frakcja | sprite | płótno [j.] | stan 3D |
|---|---|---|---|---|---|
| `terran_frigate` | Custos, fregata | Terra Nova i frakcje niepirackie | `src/assets/ships/terranfrigate.png` | 192 × 143 | **W GRZE** `fregata-tn.glb` (eksport 261 tys. trójkątów, 12,8 MB; wieże w osi okrętu, gniazda gry na pierścieniach) |
| `terran_destroyer` | Hasta, niszczyciel | j.w. | `terrandestroyer.png` | 288 × 215 | **W GRZE** `niszczyciel-tn.glb` (eksport 399 tys., 19 MB), ocena usera czeka |
| `terran_battleship` | Bellator, pancernik (w ruchu też „krążownik”) | j.w. | `terranbattleship.png` | 624 × 385 | **W GRZE** `pancernik-tn.glb` (eksport 534 tys., 25,5 MB) — wzorzec stylu, demo `dema/statki-3d.html` |
| `terran_carrier` | Citadella, lotniskowiec | j.w. | `citadella-tn.png` (rzut modelu, 2160 × 800; od 2026-12-03, dawny `terrancarrier.png` w demach i w presecie kreatora) | 1080 × 400 | **W GRZE** `citadella-tn.glb` (eksport 1,10 mln, 52,6 MB) |
| `terran_supercapital` | Colossus, superkapitał | Terra Nova | `terransupercapital.png` | 1560 × 878 | poza grą od 2026-12-03 — superkapitał TN lata ramą flagowca `terran_flagship` (tabela 1); Blender `colossus-tn.glb` (1,23 mln, 62,9 MB) — user: słabo, niewpięty; rama zostaje w danych (kreator) |
| `pirate_frigate` | Marauder, fregata piratów | piraci | `piratefrigate.png` | 192 × 80 | w grze piraci latają ramą `terran_frigate` (model TN, czerwony); sprite i dawny model — kadłub zdobyczny gracza |
| `pirate_destroyer` | Reaver, niszczyciel piratów | piraci | `src/assets/ships/niszczyciel-piraci.png` (rzut modelu; dawny `piratedestroyer.png` — tło bitwy w głębi i dawny model) | 360 × 120 | **W GRZE** `niszczyciel-piraci.glb` (własny model piratów, 2026-12-03) — rama `pirate_destroyer` u NPC i u gracza |
| `pirate_battleship` | Iron Skull, pancernik piratów | piraci | `src/assets/ships/pancernik-piraci.png` (rzut modelu; dawny `piratebattleship.png` — tło bitwy w głębi i dawny model) | 720 × 320 | **W GRZE** `pancernik-piraci.glb` (własny model piratów, 2026-12-04) — rama `pirate_battleship` u NPC i u gracza |
| `pirate_supercapital` | Iron Skull SC | piraci | `piratecapital.png` | 1200 × 676 | w grze rama flagowca `terran_flagship` (model TN, czerwony) |
| `supercapital` | profil „supercapital” (sprite Colossusa) | Terra Nova | jak Colossus | 1200 × 675 | dawny-a; czy jest spawnowany — nieustalone |
| `capital_carrier` | Legacy Capital Carrier | Terra Nova | `assets/carrier.png` | 720 × 468 | USUNIĘTY 2026-12-03 — żadna ścieżka spawnu nie dawała typu `capital_carrier` (wsparcie, fale, panel dev); profil, model z automatu i jego rozgrzewka, gniazda edytora, lampy, dysze, osiągi i sprite zdjęte (odzyskanie: tag `checkpoint-2d-2026-12-02`) |

Inne frakcje (Stocznie Marsjańskie, Konsorcjum Wewnętrzne, Unia Pasa, Konsorcjum Zewnętrzne) latają kadłubami `terran_*`
(`shipyards.js:58-96`); w `assets/ships/` leży 16 niepodpiętych PNG frakcji (`{mars,inner,belt,outer}_{frigate,destroyer,cruiser,carrier}.png`).
Korwety ani osobnego krążownika w grze nie ma. Drednot istnieje tylko w kreatorze kadłubów.

## 3. Ruch v2 (statki cywilne i bojowe ruchu)

**Stan 2026-12-03 (ruch cywilny tylko w 3D):** każdy kadłub ruchu rysuje model z Blendera — w bańce (partia proxy) i po
awansie; tabela kadłub → model: `src/data/trafficHullModels.js`, sprite kadłuba = rzut modelu (`assets/ships/ruch/`).
Własne: prom (`inter_station_shuttle`, `crew_shuttle`), frachtowiec TN S (`container_ship`, `crew_liner`), M
(`long_haul_freighter`, `colony_liner`), L (`heavy_freighter`), megafrachtowiec, okręty TN i Reaver (rama NPC).
Zastępcze (do zamówienia w Blenderze): prom — `belter`, `surveyor`, `construction_tug`, `distress_beacon_ship`,
`rescue_ship`, `repair_drone`, `work_mlyn`, `work_rampowiec`, `work_dzwig`; frachtowiec L — `tanker`, `heavy_harvester`,
`refinery_tender`, `salvage_hauler`, `service_tug`, `work_zlomiarz`, `work_paszcza`, `work_rafineria`; fregata TN —
`pirate_raider`, `smuggler` (w czerwieni), `bounty_hunter`, `police_cutter`. Lotniskowiec `terran_carrier` — Citadella
(rama NPC, po scaleniu gałęzi Citadelli). Tabela niżej opisuje stan sprzed zmiany (dawne sprite'y).

Wszystkie: dawny-a, żaden nie ma modelu z Blendera. W bańce rysują się jako proxy (fragment skóry sprite'a, do ~400
naraz) — model 3D dostają dopiero po awansie do NPC. Przy pochylonej kamerze proxy też potrzebują brył (partia
instancjonowana, lekkie LOD).

| id | nazwa | sprite | płótno [j.] | uwagi |
|---|---|---|---|---|
| `inter_station_shuttle` | wahadłowiec | `assets/inter_station_shuttle.png` | 120 × 60 (obrys kadłuba 63,5 × 29,2) | wspólny z `crew_shuttle`; **W GRZE** `prom-tn.glb` (po awansie do NPC — § „W grze”) |
| `container_ship` | kontenerowiec | `assets/container_ship.png` | 312 × 156 | wspólny z `crew_liner` |
| `long_haul_freighter` | frachtowiec dalekiego zasięgu | `assets/long_haul_freighter.png` | 540 × 270 | wspólny z `colony_liner` |
| `heavy_freighter` | ciężki frachtowiec | `assets/ships/heavy_freighter.png` | 1800 × 900 | obrys jak `service_tug` |
| `megafreighter` | megafrachtowiec jednym obrazem | `assets/ships/megafrachtowiec-tn.png` (rzut modelu; dawny `assets/megafreighter.png` nieużywany) | 2760 × 400 | inny obraz niż moduły pociągu gracza; **W GRZE** `megafrachtowiec-tn.glb` (po awansie do NPC — § „W grze”) |
| `heavy_harvester` | kombajn górniczy | `assets/heavy_harvester.png` | 360 × 180 | |
| `belter` | Belter (Unia Pasa) | `assets/belter.png` | 180 × 90 | |
| `surveyor` | zwiadowca złóż | `assets/surveyor.png` | 192 × 96 | |
| `refinery_tender` | mobilna rafineria | `assets/refinery_tender.png` | 480 × 240 | |
| `tanker` | tankowiec | `assets/tanker.png` | 540 × 268 | |
| `salvage_hauler` | dawny złomiarz | `assets/salvage_hauler.png` | 420 × 210 | czy jeszcze lata (klasa `tug` → `work_zlomiarz`) — nieustalone |
| `work_zlomiarz`, `work_paszcza`, `work_mlyn`, `work_rafineria`, `work_rampowiec`, `work_dzwig` | statki robocze z kreatora | `assets/ships/work/*.png` | 426 × 180 … 1143 × 654 | sprite'y wypieczone z kreatora |
| `construction_tug` | holownik budowlany | `assets/construction_tug.png` | 216 × 108 | |
| `repair_drone` | dron naprawczy jako statek ruchu | `assets/repair_drone.png` | 96 × 64 | |
| `distress_beacon_ship` | statek z boją | `assets/distress_beacon_ship.png` | 240 × 120 | |
| `pirate_raider` | rajder | `assets/pirate_raider.png` | 288 × 144 | bojowy |
| `smuggler` | przemytnik | `assets/smuggler.png` | 216 × 108 | bojowy |
| `bounty_hunter` | łowca nagród | `assets/ships/bounty_hunter.png` | 264 × 132 | bojowy |
| `police_cutter` | kuter policji | `assets/ships/police_cutter.png` | 180 × 90 | bojowy |
| `rescue_ship` | ratownik | `assets/ships/rescue_ship.png` | 240 × 120 | |
| `crew_shuttle`, `crew_liner`, `colony_liner` | promy z ludźmi | sprite'y frachtowców bazowych | jak bazowe | docelowe PNG — same prompty |
| `service_tug` | holownik serwisowy (Rezerwa) | `assets/ships/service_tug.png` | 4980 × 2490 | poza klasami ruchu |

W ruchu latają też `terran_frigate`, `terran_destroyer`, `terran_battleship`, `terran_carrier` i trzy `pirate_*` (tabela 2).

## 4. Myśliwce i małe jednostki

| jednostka | sprite | rozmiar [j.] | stan 3D |
|---|---|---|---|
| myśliwce i bombowce (6 doktryn: interceptor, fighter, strike, bomber, torpedo, gunship) | `assets/fighter-combat-v1.png` + warianty z kanwy (`fighterSprite.js`) | ~29–57 | dawny-a istnieje, gra go nie używa; koncepty z Blendera tylko jako obrazy (`.tmp/blender/koncept-mysliwce-tn/`) |
| drony naprawcze (rój) | — | 26 | proceduralny 3D (`src/3d/repair/repairDroneModel.js`) |
| drony przeładunkowe S / M / L / Capital | — | ? | proceduralny 3D (`src/3d/swarm/swarmDroneModel.js`); starszy `cargoDrones3D.js` — czy w grze, nieustalone |
| drony górnicze | — | ? | proceduralny 3D (`asteroids/miningView.js`) |
| kapsuły ratunkowe | — | 20 × 8 × 7 | proceduralny 3D (`escapePods/escapePods.tsl.js`) |
| dron zwiadowczy | kółko na kanwie (`spotterDrone.js`) | — | **brak** |

Wraki nie mają osobnych obrazów: wrak i odłamy to skóra kadłuba rodu z mapą ran (model 3D wraku = model rodu z ranami).
Tłum w scenie „Wojna” to impostory z atlasu 10 sprite'ów (`warBackdrop3D.js`).

## Wspólne sprite'y (jeden model na kilka kadłubów)

1. `terranfrigate.png`: `terran_frigate`, `corvus`, fregata zwiadu.
2. `terransupercapital.png`: `terran_supercapital`, `supercapital`.
3. Frachtowce bazowe i promy: `inter_station_shuttle` = `crew_shuttle`, `container_ship` = `crew_liner`, `long_haul_freighter` = `colony_liner`.
4. `fighter-combat-v1.png`: wszystkie doktryny myśliwców.
5. Kadłuby TN — wszystkie frakcje niepirackie; Bellator gra też „krążownik”.

## Liczby (2026-12-02)

- 46 kadłubów ze sprite'em (42 profile + 3 moduły megafrachtowca + myśliwiec).
- Model z Blendera: 4 (Bellator — wzorzec, Custos — gotowy, Hasta — ocena czeka, Colossus — odrzucony; później flagowiec i Citadella w grze); przez wspólne
  sprite'y obejmują 6 id. Pozostałe ~40 ma tylko dawny model `ships3d` albo płaską skórę.
- Do zrobienia w nowym stylu (bez modelu z Blendera): Atlas, Corvus (jeśli osobny), superkapitał TN (Colossus
  od nowa albo flagowiec), cztery okręty piratów, ~25 kadłubów ruchu v2, moduły megafrachtowca, myśliwce, dron zwiadowczy.

## Ryzyka i sprawy techniczne

- **Modele z Blendera leżą tylko w `.tmp/blender/`** (poza gitem i poza archiwum checkpointu 2D) — do przeniesienia w
  miejsce wersjonowane albo kopii zapasowej, zanim zaczną na nich stać kolejne kroki.
- GLB ważą 12–63 MB i mają 0,26–1,23 mln trójkątów — budżet i LOD dla gry (dziesiątki okrętów naraz, proxy ruchu)
  do ustalenia przed wpięciem.
- Proxy ruchu (do ~400 encji) nigdy nie rysują modelu 3D — przy pochylonej kamerze potrzebna partia instancjonowana brył.
- Nieustalone w kodzie: czy profil `supercapital` jest spawnowany (typ `supercapital` lata ramą flagowca `terran_flagship`), czy `salvage_hauler` jeszcze lata,
  rozmiary dron roju i górniczych.
