# Audyt: okręty z Blendera w grze kontra demo — głębia modeli (2026-12-03)

Zgłoszenie użytkownika (Bellator, `terran_battleship`, kamera pochylona 40°, Ultra 5120 × 1440): „w grze wygląda tragicznie,
wyblakły, bez detalu, flickerowanie, szkielet wewnętrzny przechodzi przez pancerz, a w demie fizyki wygląda super — co ma
demo, czego nie ma gra?”. Ten dokument trzyma pomiary i wynik A/B; stan i zasady są w regule `modele-3d`.

## 1. Co gra traci względem dema (pliki, bez przeglądarki)

Bellator: eksport `.tmp/blender/pancernik-tn/eksport/pancernik-tn.glb` (2026-12-03 13:41) kontra pliki gry
`assets/ships3d/pancernik-tn*.glb` (LOD0 / LOD1 z 2026-12-02 23:31, `_pelny` z 2026-12-03 12:07 — starsze niż eksport).

| | eksport (demo) | gra `_pelny` | gra LOD0 | gra LOD1 |
|---|---|---|---|---|
| trójkąty | 545 489 | 238 768 | 72 073 | 19 470 |
| pancerz (`pancerz`) | 52 681 | 56 159 (z kopiami tyłem) | 13 376 | 4 638 |
| `pancerzNadbudowka` | 7 507 | 3 490 | 1 236 | 534 |
| atrybuty | POSITION, NORMAL, COLOR_0 (ton panelu), TEXCOORD_0 | POSITION, NORMAL | POSITION, NORMAL | POSITION, NORMAL |
| naklejki (napisy, godła) | 24 trójkąty, 2 tekstury z alfą | brak | brak | brak |

- Preset Ultra ustawia `shipGeometry: 'high'`: z bliska (okręt ≥ 450 px) rysuje się plik `_pelny`, nie LOD0 — pancerz jest
  w nim cały, znika tylko geometria niewidoczna z zewnątrz.
- Demo ma własny materiał pancerza (ton panelu z `COLOR_0`, AO wypieczone na wierzchołki, brud, przetarte fazy, sufit
  jasności) i własne słońce z mapą cienia 4096 dopasowaną do okrętu. Gra w `main` rysuje barwę palety bez tonu i bez AO.
- Ton paneli, AO i światło z cieniem własnym są gotowe na gałęzi `scal-swiatlo-d` (audyt
  `docs/AUDYT-swiatlo-okretow-3d-2026-12-03.md` na tej gałęzi); w chwili tego audytu nie ma ich w `main`, a nowe pliki
  z tonem i AO mają tam fregata, niszczyciel, flagowiec i Citadella — Bellator nie.

## 2. Głębia: liczby

- Kamera passów ortho: z = 150 000, near 1, far 400 000; bufor głębi `depth24plus` jest zmiennoprzecinkowy (float32) — krok
  głębi w świecie = odległość od płaszczyzny near × 2⁻²⁴…2⁻²³. Przy płaszczyźnie gry (głębia ~0,375): ~0,012 j.
- Materiał modelu liczył głębię przez z widoku: liczba o wielkości 150 000 ma we float32 krok 1/64 j. (0,0156 j.).
- Warstwa kadłuba `SLAB_HULL` = 5,1 j. → ~210–330 stopni na całą wysokość modelu. Bellator: wysokość 201 j. (z pliku gry:
  −86,4…+114,5) → 0,6–0,9 j. wysokości na stopień głębi. Rama szkieletu leży pod płytami bliżej niż to.
- Kolejność wzdłuż promienia kamery pochylonej wynika z samego z świata (ścięcie w macierzy rzutu nie rusza wiersza z),
  więc wzór był poprawny — brakowało precyzji.

Stopnie głębi na warstwie kadłuba (emulacja float32, `tests/glebiaModeli.test.mjs`):

| wariant | zoom 0,8 | zoom 1,5 | zoom 3,2 |
|---|---|---|---|
| dawny wzór, near 1 | < 700 | < 700 | < 700 |
| głębia wprost, near 1 (`?statkiGlebia=wzor`) | < 1000 | < 1000 | < 1000 |
| głębia wprost + near przy płaszczyźnie gry | ≥ 1800 | ≥ 3500 | ≥ 8000 |

## 3. Poprawka

1. Core3D: passy gry `ortho` i `tarcze` rysują z near kamery ortho przysuniętym do płaszczyzny gry — 12 wysokości kadru
   nad nią, nie bliżej niż 6000 j. (`ORTHO_GAME_NEAR`, `orthoGameNear`); po passie near wraca do 1. Zmienia się tylko
   wiersz z macierzy rzutu.
2. `modelSlabDepth.js`: głębia warstwy liczona wprost, `D0 + z_warstwy · Dz`; `D0` i `Dz` liczy Core3D na CPU w double
   z macierzy rzutu kamery passa (`orthoDepthPlane`, `setModelSlabDepthPlane`, uniform grupy renderu). Wspólny wzór
   `slabDepthValue` bierze też struga MAIN.

A/B w adresie: `?statkiGlebia=0` — dawna głębia; `?statkiGlebia=wzor` — sam wzór przy near = 1.

## 4. Wynik A/B w grze (harness, Chrome z GPU)

Kadr: Bellator NPC, zoom 2,4 i 0,9, 2560 × 1440, geometria „Wysoka”, kamera pochylona 40°; A = `?statkiGlebia=0`, B = poprawka.

- Tryb narzędzi (off), ten sam kadr: obraz różni się w 2,0% pikseli (zoom 2,4) i 1,0% (zoom 0,9) — wszystkie różnice na
  kadłubie. A: ciemna rama szkieletu przecina płyty nadbudówki schodkami, okna i listwy lamp modelu poszarpane, barbety
  czarne. B: płyty całe, rama widoczna tylko w szczelinach (jak w demie), okna i lampy całe, dna barbet szare.
  Zrzuty: `.tmp/modele-gra/yamatoL-przed-po.png`, `nadbudowka-przed-po.png`.
- Potwierdza to założenie o buforze: `depth24plus` w Chrome / Dawn (D3D12) jest zmiennoprzecinkowy — sam near przy
  płaszczyźnie gry daje zysk.
- Tryb gracza (worker), `statki3d-gra.mjs --query renderWorker=1`: wieże na miejscach, pipeline'y synchroniczne strona 0 /
  worker 0, bez błędów konsoli; `swiatlo-okretow-gra.mjs --gleboko 1`: 0 / 0.

## 5. Co jeszcze brakowało do obrazu dema — i co z tym zrobiono (2026-12-03)

| Brak | Stan |
|---|---|
| Ton paneli, AO, światło z cieniem własnym („wyblakły, płaski”) | Były gotowe poza `main` (gałąź `scal-swiatlo-d`) — scalone do `main` (3cf5714e); Bellator, prom, megafrachtowiec, frachtowce S / M / L i Reaver przeliczone narzędziem z tonem i AO. |
| Gra startuje przy Ziemi w cieniu planety: dawne wypełnienie w cieniu dawało płaską szarość | Scalona „ciemność” (39f5a8d4): w cieniu planety kadłub czarny, świecą lampy własne. |
| Napisy „TERRA NOVA” i godła | Narzędzie zamienia naklejki eksportu na geometrię farby (materiał `napis`), LOD0 i plik pełny. |
| Brud w zagłębieniach, plamy tonu | Zużycie w materiale modeli (`grime`): brud z AO i plamy 30–60 j. jak `materialPancerza` dema. |
| Brud przy krawędziach płyt, przetarte fazy, odpryski | NIE — demo liczy je z odległości od krawędzi płyty i rodzaju lica (atrybuty `aDane2`, wykrywanie faz), których pliki gry nie niosą. |
| Wieże z pliku Blendera | Bez zmian z decyzji użytkownika: wieże rysuje gra. |

Napisy w plikach (prostokąty → trójkąty LOD0 / pełny): fregata 4 naklejki (334 / 742), niszczyciel 5 (742 / 1446), Bellator
12 (4714 / 8868), flagowiec 2 z 4 (1444 / 2378 — dwie naklejki na ŚCIANACH pominięte: narzędzie, jak demo, kładzie tylko
naklejki poziome), Citadella 12 (3026 / 5986). Etykiety kontenerów i pokryw ładowni pominięte (ładunek chowa się na pustym
przebiegu). Napisy mieszczą się w budżecie LOD0 (odchudzanie dostaje budżet pomniejszony o ich trójkąty, limit 8% budżetu).

## 6. Do wpisania do reguły `modele-3d` (sesja z prawem edycji `.claude/rules/`)

Sesja, która to robiła, współdzieli folder i nie może edytować `.claude/rules/`. Akapity do wklejenia:

- PRECYZJA GŁĘBI MODELI (2026-12-03; pomiary: ten dokument): warstwa `modelSlabDepth` ściska CAŁĄ wysokość modelu
  (Bellator 201 j.) do 5,1 j. głębi, więc liczy się liczba stopni bufora w tej warstwie. Bufor głębi jest
  zmiennoprzecinkowy (krok w świecie = odległość od płaszczyzny near × 2⁻²⁴…2⁻²³), kamera passów stoi na z = 150 000,
  a z widoku o tej wielkości ma we float32 krok 1/64 j. Stan: (1) Core3D rysuje passy gry `ortho` i `tarcze` z near
  kamery ortho przysuniętym do płaszczyzny gry — `ORTHO_GAME_NEAR`: 12 wysokości kadru, nie bliżej niż 6000 j., po passie
  near wraca do 1 (`_passDepthRange` / `_passDepthRestore`; passy ciał niebieskich, ringu i FG bez zmian); (2) materiały
  warstwy (kadłub, skóra, przekrój, wieże, dysze SIDE, partia proxy, struga MAIN) liczą głębię WPROST: `D0 + z_warstwy ·
  Dz` (`setModelSlabDepthPlane` — uniform grupy renderu, wartości z `orthoDepthPlane` w double; wspólny wzór
  `slabDepthValue`). ≥ 3500 stopni na warstwę przy zoomie 1,5, ≥ 8000 przy 3,2. Poza passami gry Core3D (kamery 3D, mapa
  cienia, rozgrzewka, dema) uniform jest wyłączony — wzór przez macierz rzutu. Kolejność wzdłuż promienia pochylonej
  kamery wynika z samego z świata — głębi „wzdłuż promienia” liczyć nie trzeba (dawny wpis „do zrobienia” nieaktualny).
  RZECZ PASSU GRY WYŻEJ NIŻ NEAR (ponad 12 wysokości kadru albo 6000 j. nad płaszczyzną gry) byłaby przycięta — idzie na
  pass FG / ringu albo podnosi `ORTHO_GAME_NEAR`. Nowy materiał z głębią w warstwie → `applyModelSlabDepth` albo
  `slabDepthValue`. A/B: `?statkiGlebia=0`, `?statkiGlebia=wzor`, w biegu `Core3D.gameDepthNear` / `slabDepthExact`.
  Strażnik: `tests/glebiaModeli.test.mjs`.
- NAPISY I GODŁA (2026-12-03): narzędzie `scripts/statki-glb-gry.mjs` zamienia naklejki eksportu (materiał `naklejka*`,
  tekstura z alfą) na prostokąty ciemnej farby 0,3 j. nad pancerzem pod nimi (`naklejkiSceny`, `geometriaNaklejek`, stałe
  `NAKLEJKI`; materiał `napis` → slot DARK palety) — w LOD0 (oczko maski 0,25 j.) i w pliku pełnym (0,125 j.), w budżecie
  LOD0 (limit 8% budżetu, ponad — oczko × 2); LOD1 / LOD2 i poziomy z brył bez napisów; naklejki pionowe i etykiety
  ładunku pominięte. Strażnik: `tests/naklejkiGlb.test.mjs`.
- ZUŻYCIE PANCERZA (2026-12-03, wzór `materialPancerza` dema): wspólne grafy modeli z `shade: true` mieszają barwę do
  brudu w zagłębieniach (1 − smoothstep(0,42; 0,97; AO)) i dokładają plamy tonu (szum 3D w układzie spoczynkowym modelu,
  `positionGeometry`) — tylko wpisy palety bez emisji; siła `grime` (`setShipModels3DLook({ grime })`, `?statkiBrud=0`).
- POZIOMY Z BRYŁ (`zrodlaLod`) dostają ton paneli z pełnego modelu (`tonModelu` → `tonObcy`): plik brył nie niesie
  `COLOR_0`.
- Harness: `statki3d-gra.mjs --gleboko 1` — flota w głębi przestrzeni, w słońcu (bez flagi start przy Ziemi w cieniu
  planety); `koszt-klatki.mjs --ab brudModeli,glebiaModeli`.

## 7. Koszt i regresja

`node scripts/webgpu/koszt-klatki.mjs --ab glebiaModeli,brudModeli` (tryb off, A = dawna głębia i bez zużycia, B = wariant
włączony; mediany okien):

| scena | wariant | CPU Core3D.render [ms] | GPU klatki [ms] | rysunki |
|---|---|---|---|---|
| bitwa-duza (120 okrętów, zoom 0,1) | A | 2,75 | 1,00 | 137 |
| | B: głębia | 2,94 | 0,97 | 140 |
| | B: zużycie | 2,95 | 1,04 | 137 |
| kosmos (flagowiec gracza, zoom 1) | A | 0,575 | 0,427 | 19 |
| | B: głębia | 0,580 | 0,429 | 19 |
| | B: zużycie | 0,580 | 0,427 | 19 |

Różnice mieszczą się w rozrzucie okien (CPU bitwy 2,3–5,0 ms między oknami) — poprawka głębi to dwie przebudowy macierzy
rzutu na klatkę i jeden uniform, zużycie to dwa szumy 3D na piksel kadłuba. Rysunków nie przybywa (różnica 137 / 140
to skład klatki bitwy w czasie rzeczywistym).

Regresja obrazu — `zrzuty.mjs --sceny hud,ring-z1,k7-hala,bitwa,bitwa-blisko,wybuch,wraki,pas-pole,pas-olbrzym,
stacja-piracka,stacja-rozpad,galeria-rakiet,warp-przylot`, A = `--query statkiGlebia=0`, B = poprawka, `porownaj.mjs`
(piksele różne o więcej niż 8 / 255): hud 0%, ring-z1 0%, stacja-piracka 0%, stacja-rozpad 0% (i wszystkie warstwy tła,
planet, FG w każdej scenie 0%); k7-hala 0,15%, bitwa 0,09%, bitwa-blisko 0,23%, galeria-rakiet 0,18%, pas-olbrzym 0,18%,
warp-przylot 0,04%, wraki 0,02%, wybuch 0,02%, pas-pole 1,96% — różnice leżą na kadłubach okrętów (w pas-pole flagowiec
gracza z bliska: z dawną głębią poszarpane płyty, z nową czyste), skały, ring, hala K-7 i baza piratów bez zmian. Near
przysunięty do płaszczyzny gry nie przyciął niczego w tych scenach.

## 8. Barwa kadłuba, rdzeń i cienie: gra kontra demo (2026-12-04)

Pytanie użytkownika po zestawieniu z § 5: „skąd różnica w kolorach kadłuba? w grze nie ma cieni?”, „rdzeń w demie ładnie
świeci i ma inny odcień — może to wina ACES?”. Nie ACES: demo ma TEN SAM post co gra (bloom gry, `acesGry`, sRGB).

Pomiar (jasne płyty Bellatora, średnia 40% najjaśniejszych pikseli kadru, sRGB 0…1; ten sam kadr 2560 × 1440):

| | jasne płyty | uwagi |
|---|---|---|
| demo | 0,80 / 0,77 / 0,72 | |
| gra, wariant D i paleta eksportu | 0,68 / 0,66 / 0,64 | ciemniej, różowawo (R − B 0,04 zamiast 0,08) |
| gra, wygląd „demo” | 0,75 / 0,73 / 0,68 | 99. percentyl jasności 0,857 (demo 0,836) |

Przyczyny i poprawki:

1. PALETA. Gra brała barwy z materiałów eksportu Blendera (pancerz 0,60 / 0,545 / 0,445, rdzeń 0,05 / 0,3 / 1 × 4,4), demo
   ma własną (`PALETA_TN`: pancerz #d0ccc4 = 0,631 / 0,604 / 0,552; rdzeń reaktora dostaje materiał okien #bfefff × 2,5 —
   jasny cyjan, który po bloomie świeci biało-niebiesko). Paleta `TN` w `shipGlb.js` = paleta dema (rdzeń × 3,2).
2. ŚWIATŁO. Demo: słońce 2,65 w barwie (1; 0,85; 0,66), neutralne niebo otoczenia jasne tylko od ~35° w górę, bez innych
   świateł. Gra (wariant D): słońce 1,45 × 1,5 = 2,18, dawne niebo gry (granatowy gradient z pasem mgławicy) × 3,5 × 0,45,
   niebieski AmbientLight Core3D i fioletowe światło kierunkowe 0x8b79ff — cienie i biel dostawały chłodny / różowy
   odcień. Nowy domyślny wygląd `demo` (`SHIP_LIGHT_LOOKS.demo`, `shipEnvColorNode('demo')`): key 2,0, barwa słońca dema
   (`SHIP_LIGHT_TINT`), niebo dema, `amb` = `aux` = 0. Wariant D: `?statkiSwiatlo=d`, dawny: `?statkiSwiatlo=0`.
3. AO NA POKŁADZIE. AO z narzędzia na otwartym pokładzie między nadbudówkami to ~0,8 — wszystko było o ~20% ciemniejsze
   (pomiar na flagowcu gracza: jasne płyty w skali sceny 0,378 z AO, tonem i zużyciem, 0,474 bez). `aoGain` 1,25
   (`SHIP3D_SHADE`): AO użyte = min(1, AO × 1,25).
4. CIENIE. Gra MA cień własny modeli (marsz po mapie wysokości, `hullSelfShadowNode`), ale: (a) kadr z § 5 miał słońce od
   strony kamery — cienie padały za bryły (punkt harnessu 6,21 mln; 5,39 mln leży „nad” słońcem na ekranie); (b) okręty
   floty rzucają na siebie smugi cienia w masce słońca (Bellator stał w smudze flagowca gracza — płyty 0,66 zamiast
   0,72); (c) wieże gry cienia nie rzucają, a mapa wysokości ma komórkę 0,6 j. — drobne cienie krawędzi płyt są słabsze niż
   z mapy cienia 4096 dema. Harness: `statki3d-gra.mjs --gleboko x,y` (kierunek słońca = od punktu do środka świata).
   A/B cienia własnego (`?statkiCien=0`): 2,0% pikseli kadru różnych o więcej niż 16 / 255.

Zrzuty: `.tmp/modele-gra/demo-kontra-gra-5.png` (demo u góry, gra u dołu), `cien-wlasny-ab.png`, `cien-koniec.png`
(cień planety). Sonda świateł sceny i składników światła: `node scripts/webgpu/sonda-swiatla-okretow.mjs [--gleboko x,y]
[--zrzuty katalog]`.

Do reguły `modele-3d` (akapit „ŚWIATŁO MODELI”): domyślny wygląd to `demo` (światło i niebo dema, key 2,0, `amb` / `aux`
0), wariant D pod `?statkiSwiatlo=d`; paleta `TN` = paleta dema; `aoGain` 1,25; `--gleboko x,y` w harnessie.
