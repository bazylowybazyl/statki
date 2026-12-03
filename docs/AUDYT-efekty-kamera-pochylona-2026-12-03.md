# Audyt warstwy efektów pod kamerą pochyloną (2026-12-03)

Zgłoszenie użytkownika: „posprawdzaj miejsce rysowania efektów, wystrzałów z dział, wybuchy reaktora, dym — mam
wrażenie, że po przejściu na 3D i kamerę izometryczną rysują się w złym miejscu, są nadal przystosowane do kamery
ortograficznej”.

Wynik: wrażenie jest trafne. Większość efektów ma dobre miejsce w płaszczyźnie gry, ale kilka rzeczy psuje obraz
w każdej bitwie: gaz wybuchów (kula ognia i dym) rysuje się za nisko, błysk z lufy i pocisk startują pod lufą, efekty
złożone z kilku warstw (rakiety, wybuch reaktora, Supernowa) rozjeżdżają się w pionie kadru, a gaz przestrzeni w pasie
i przy ringu Jowisza rozpada się na dwie przesunięte warstwy. Do tego refrakcja (fala uderzeniowa, gorące powietrze)
liczy rzut bez pochylenia, strugi silników nie wychodzą z dzwonów modeli, a część płaskich kwadów jest spłaszczona.

Metoda: przegląd kodu w czterech częściach (broń i rakiety; wybuchy, reaktor i refrakcja; dym, gaz i silniki;
kanwa 2D i własne rzuty) oraz zrzuty z gry tych samych scen narzędziem `scripts/webgpu/zrzuty.mjs` (sceny `bitwa`,
`bitwa-blisko`, `wybuch`, `wraki`) przy kamerze pochylonej i z `?izo=0`. Zrzuty: `.tmp/audyt-efekty/tilt40/webgpu/`,
`.tmp/audyt-efekty/izo0/webgpu/`, zestawienia `.tmp/audyt-efekty/lampki-wiez.png`, `wybuch-ab.png`, `wraki-ab.png`.
Kodu gry audyt nie zmieniał.

## 1. Skąd bierze się przesunięcie

Pochylenie to ścięcie dołożone do macierzy rzutu kamer Core3D (`tiltProjection`, `src/3d/core3d.js`): kamery dalej
patrzą prosto w dół, a ekran = zoom · (u, v·cos 40° − z·sin 40°). Wynikają z tego trzy reguły:

1. **Wysokość = przesunięcie w kadrze.** Punkt na wysokości z leży na ekranie 0,643·z j. świata wyżej niż punkt
   płaszczyzny pod nim. W widoku z góry Z sceny efektów było tylko kolejnością warstw (iskry 34, kula ognia rakiety 36,
   łby odłamków 40, błyski gazu 60, błyski reaktora 90–96, jądro Supernowej 91–94). Teraz każda z tych liczb przesuwa
   efekt w kadrze.
2. **Modele mają prawdziwą wysokość.** Okręty i wieże z modeli 3D rysują się z wysokością geometrii; ściśnięta jest
   tylko głębia (`modelSlabDepth.js`), więc efekty zawsze leżą na wierzchu, a ich miejsce zależy od z. Wysokości
   (GLB, 1 j. modelu = 1 j. gry; mediana pokładu, w nawiasie p25–p90):

   | okręt | pokład | najwyższy punkt | wylot lufy (typowo) |
   |---|---|---|---|
   | flagowiec | 88 (32–149) | 346 | ~100 (40–165) |
   | pancernik | 30 (22–49) | 115 | ~37 (28–60) |
   | niszczyciel | 11 (8–18) | — | ~15 |
   | fregata | 7 (6–13) | — | ~10 |

3. **Własny rzut bez cos jest zły daleko od środka kadru.** Moduł, który sam liczy piksel z pozycji świata
   (`sy = −wy·zoom`), myli się w pionie o 0,234·v (600 px od środka kadru → ~140 px), a koło na płaszczyźnie rysuje jako
   koło zamiast elipsy. Promień w świecie też nie jest pionowy: kierunek „przód” kamery to (sin40·sin r, sin40·cos r,
   −cos40) — `_bbFwd` w `Core3D.syncCamera`.

Przesunięcie w px = j. świata × zoom (przy zoomie 1 flagowiec: 0,643 · 88 ≈ 57 px).

## 2. Znaleziska — najważniejsze (widać w każdej bitwie)

### 2.1 Gaz wybuchów: pionowy promień marszu — kula ognia i dym za nisko

`src/3d/gas/gasVolume.js:590–594` (bryły domen w passie ortho i FG): w kamerze ortho promień to `(0, 0, −1)` przez
`cameraWorldMatrix` — pion, bo ścięcie jest tylko w macierzy rzutu. Bryła rysuje się tylną ścianą (`BackSide`), więc
shader całkuje pionową kolumnę nad punktem dna pudła: obraz gazu to widok z góry naklejony na dno domeny. Domeny
stoją na z = 0, połowa wysokości pudła ≈ 1,01·R, więc kula ognia i dym są w kadrze **niżej o ~0,65·R** (pancernik
~240 j., flagowiec ~290 j., najmniejsza kula ~60 j.), oderwane od żaru, błysku, światła i kadłuba. Dotyczy wszystkich
domen gazu: śmierć okrętu (zbiornik paliwa), wybuch rdzenia (`gasOnly`), dym zgniotu, gaz z lufy, zapłon silnika.
Zrzut `wybuch-ab.png`: z góry kula stoi przy boku wraku (zbiornik), pochylona — zjeżdża na dolną połowę kadłuba.
To samo w domenach głębokich (`gasVolume.js:704–707`): perspektywa ze ścięciem ma oko przesunięte o −camZ·tg(tilt),
a shader liczy `normalize(positionView)`.

Poprawka: w gałęzi ortho kierunek z samej macierzy rzutu — `rdV = normalize(vec3(0, P[2].y, −P[1].y))` (P =
`cameraProjectionMatrix`), przy tilt = 0 bit w bit jak dziś; domeny głębokie — `normalize(positionView − E)`. Droga
przez pudło rośnie ×1/cos (~31% więcej próbek) — budżet marszu (`_marchStep`, `explosionFx.js:668`) powinien to liczyć.

### 2.2 Błysk z lufy i pocisk startują pod lufą

- `turretMuzzleZ` (`src/3d/ships3d/shipModels3DGame.js:1184`) zwraca 0, gdy nie ma swobodnej kamery 3D
  (`_cfg.view3D` — Shift+K). Kamera pochylona to nie `view3D`, więc `WeaponFx._muzzle` (`weaponFx.js:575–577`) kładzie
  błysk na z = 15, a wieża stoi na pokładzie. Ta sama wysokość idzie do taniego błysku (`recipes.js:1350`) i gazu
  z lufy (`explosionFx.js:933`). Błysk jest niżej w kadrze (na pokładzie przed wieżą): flagowiec ~55 j. (16–96),
  pancernik ~14 j., niszczyciel ≤ 5, fregata ~0.
- Pociski: `syncShotVisualHeights` (`index.html:6735–6748`) podnosi pocisk do lufy tylko przy `View3D.active`.
- W trybie workera (domyślnym) `render.worker.js` w ogóle nie ustawia `WeaponFx.muzzleZOf`, a strona nie liczy modeli
  (`turretMuzzleZ` po stronie strony zawsze 0) — błysk i pocisk są na płaszczyźnie nawet w kamerach 3D.
- Zapas `maxZ·0,5` (l.1196) daje flagowcowi 173 j. (wieża 346 j.) zamiast ~88 j. pokładu.

Poprawka: wysokość lufy z modelu w każdym trybie kamery (bramka tylko `!entity`), `muzzleZOf` ustawiane także w
workerze, podniesienie pocisku liczone po stronie renderu (`visZ0` przy pierwszym rysunku, opadanie τ 0,25 s jak dziś),
zapas z `heightAt` w punkcie.

### 2.3 Lampki gotowości wież wiszą pod wieżami

`shipModels3DGame.js:1165`: `lz = _cfg.view3D ? T.zt + lift : T.hi + lift` — przy kamerze pochylonej z warstwy głębi
(≈ 0) zamiast góry wieży. Lampka niżej o 0,643·zt: flagowiec ~68 j., pancernik ~30 j., niszczyciel ~12 j.
Zrzut `lampki-wiez.png` (z lewej pochylona, z prawej z góry). Poprawka: gałąź `T.zt + lift` w każdym trybie.

### 2.4 Warstwy jednego efektu rozjeżdżają się w pionie

Efekty z „z jako kolejność warstw” mają różne z dla części tego samego zdarzenia:

- rakiety (`src/3d/rockets/effects.js`): dym 10–16 + h (l.444, 505, 596), ciało 44 + h (l.1463), płomień 46 + h,
  iskry 34 (`sparks.js:32`), kula ognia 36 (l.898), błyski 90/92 bez h (l.1496, 1501), odłamki 40 (l.1544),
  przypalenia 8 (l.1556) — smuga dymu ~20 j. pod rakietą, przy wybuchu warstwy rozciągnięte na ~50 j.;
- Supernowa: mgławica na z 26 (`nebula.js:311`), jądro i snopy pulsara 91–94 (l.1566–1596) — jądro wisi 43 j. nad
  środkiem mgławicy;
- wybuch reaktora (`src/3d/reactorBlast/`): kule plazmy 40/46 (`plasmaFireballs.js:121`), błyski 90–96
  (`reactorBlastFx.js:1084–1120`), gaz `gasOnly` na z = 0 (i dodatkowo za nisko — 2.1);
- wybuchy (`explosionFx.js`): kula z cząstek 29–30 (l.1333–1340), błysk gazu 60 (l.1374), łby odłamków 40 (l.1575),
  iskry 18–28 (l.1358, 1542), gaz na 0.

Poprawka wspólna: rozdzielić „z warstwy” (kolejność, zostaje) od „z obrazu” (wysokość zdarzenia). W wierzchołkach
efektu `xy += (z_warstwy − z_obrazu)·tiltK`, |tiltK| = tg 40° = 0,839 wzdłuż „dołu kadru” — tak jak już robią skały pasa
(`tiltKx / tiltKy`), wydobycie (`miningTilt.js`) i ciała niebieskie (`tiltBodyPlace`). Jeden uniform obok
`billboard3DUniforms`, ustawiany w `syncCamera`; przy tilt = 0 obraz bit w bit.

### 2.5 Refrakcja: fala uderzeniowa, gorące powietrze, „Nurt” — rzut bez pochylenia

- `src/3d/fx/distortion.js:138–184` (`commit`), wołane z `fxFrame.js:309`: `sy = −wy·zoom` zamiast `wy·cos·zoom`
  (dla źródła na wysokości z jeszcze `− z·sin`). Fala (`explosionFx.js:1676`), gorące powietrze (`:1680`) i reaktor
  (`reactorBlastFx.js:1143, 1159, 1163`) lądują dalej od środka kadru o 0,234·v·zoom px, kształt — koło zamiast elipsy
  (front 6R capital ≈ 2700 j. — pion za duży o ~630 j.).
- `core3d.js:3335–3369` (`_pushHeatHazeForCamera`): ten sam błąd, argument `worldZ` pomijany.
- `warpNurt.js:752–753` (bańki): px bufora bez cos.

Poprawka: cos w `commit` (sy × cos, cos w `A[1].w`), w `distortionOffset` pionowy odstęp od źródła ÷ cos przy liczeniu
promienia i pionowe przesunięcie × cos (wzór: czujniki, `czujniki/kontaktyTSL.js` — `planePx`).
Fale WeaponFx w warstwie DIST (`gpuFx.js:1060`) są płaskimi kwadami w XY — elipsa jest dla nich poprawna.

### 2.6 Gaz przestrzeni (pas, ring Jowisza, dym ringu): dwie płaszczyzny rozjechane o ~140 j.

`src/3d/spaceGas/spaceGasLayer.js:54, 129–134` (wołane z `spaceGas.js:387`): gaz to dwie płaszczyzny XY z mapą pola —
dolna na z = −20, górna na z = +200 (`SPACE_GAS_Z`; dym ringu `upperZ` 40, `spaceGas.js:263`). Przy pochyleniu górna
połowa jest w kadrze 129 j. wyżej, dolna 13 j. niżej — gaz wychodzi podwójny, a dziura po kadłubie i ślad pługa w górnej
połowie wiszą 129 j. nad okrętem (sam okręt przykrywa gaz bez dziury). Mapa ma zapas ×1,08–1,17 pół kadru, więc przy
zoomie ≳ 0,45–0,9 (1440p) na dole kadru zostaje pas bez górnej połowy z prostym brzegiem (~70 px przy zoomie 1).
Okno i pudło mapy pochylenie znają (`index.html:33601`), warstwa nie. Poprawka jak skały pasa: każdą płaszczyznę
przesunąć w scenie o −z·tg(tilt)·(sin r, cos r), z zostaje dla kolejności głębi.

## 3. Znaleziska — drugiego rzędu

- **Trafienie w daleką burtę** (górną w kadrze): iskry i błysk na z ≈ 15 (nośnik z = 0, `carrierVelocity.js:100`),
  a widoczna krawędź to krawędź pokładu — efekt ląduje w pokładzie o 0,643·(góra − 15): flagowiec do ~47 j.,
  pancernik ~10 j. Bliska burta — dobrze. Poprawka: hak `impactZOf(encja, x, y)` = góra modelu w punkcie (`heightAt`).
- **Obrona punktowa pod rakietą:** pociski CIWS z 14, laser PD z 16, celują w punkt 2D rakiety, a ciało rakiety jest na
  44 + h (pułap 30–120, `rocketSim.js:199`) — pocisk i laser idą 38–96 j. pod rakietą. Poprawka: koniec wiązki PD
  i opadanie pocisku CIWS do wysokości obrazu rakiety (render zna pulę rakiet).
- **Start rakiety** z wysokości 0 (`rocketSim.js:636`): flagowiec — rakieta pojawia się 30–70 j. pod wyrzutnią,
  niszczyciel / fregata — 15–20 j. nad. Poprawka po stronie renderu (`onLaunch`), symulacja bez zmian.
- **Odłamki kadłuba** startują z z = 0 (`hullBodies.js:3597`, dekoder `hullDamageCommands.js:100`) — 8 / 19 / 30 j.
  (niszczyciel / pancernik / flagowiec) pod raną na pokładzie. **Łuki przy ranach** z = 17 (`powerArcsFx3D.js:66`) —
  8–19 j. pod pokładem. **Obudowa rdzenia** (`reactor3D.js:78, 593`, `zBase` „nad pokładem, kadłub z ≈ 0”) — 19–30 j.
  pod swoim miejscem. **Błysk pomieszczenia mostka** (`bridgeFx3D.js:155`, `FX_PLANE_Z` 15) przy oknach, które stoją na
  prawdziwej wysokości (`bridge3D.js`, `ctx.tiltZ`). Poprawka wspólna: wysokość modelu w punkcie (`heightAt` — wzór
  `nozzleAxisOnModel`, `shipModels3DGame.js:1233`) w dekoderach i modułach.
- **Rozpad stacji** (`src/vfx/destruction3D.js:571–576, 731–735`): punkt wybuchu brany z siatki 3D, do fabryki idzie
  tylko (x, −y); stacja stoi na z = −100 (`stations3D.js:475`), wybuch ~64 j. za wysoko. Rekord EXPLOSION nie ma pola z
  (`explosionCommands.js`). Poprawka: opcja `z` fabryki → `acquire(x, −y, z)`.
- **Gaz z lufy** (`explosionFx.js:987` kontra `:933`): domena na z = 0, źródła na z = lufa + 0,5R (40–67 j.) — źródło
  przy suficie domeny albo nad nim. Poprawka: domena na wysokości lufy.
- **Iskry zderzeń kadłubów** (`sparkSystem3D.js`, z = 34, `sparks.js:127–130`): 22 j. nad szwem, na niszczycielu
  i fregacie ponad sylwetką.
- **Drony naprawcze (R)** (`src/3d/repair/`, poza pierwotnym przeglądem): rig prowadzi drona na z od płaszczyzny gry
  (praca 7, przelot 34 j.), a obraz rysował go na tym z — na flagowcu dron przy ranie ~50 j. niżej niż rana, przelot pod
  pokładem; iskry spawu i zestrzelenia na z = 0, łuk palnika na stałym 14, błyski 18 / 30. Zrobione 2026-12-03:
  z = pokład modelu pod dronem (`modelTopAt` celu i nosiciela) + z rigu, pułap przelotu nad wieżami i mostkiem,
  wygładzenie per dron, efekty na wysokości pracy i drona (`repairDroneHeight.js`, reguła `drony-naprawcze`,
  „WYSOKOŚĆ W OBRAZIE”). `naprawa-gra.mjs` (flagowiec, kamera pochylona): tryby off i worker — 0 błędów, 0 pipeline'ów
  sync; spawające drony mają z obrazu − z rigu równe pokładowi modelu pod płytą (8 / 8; przy prostowaniu dron krąży —
  do ~5 j. różnicy), przelot 140–160 px wyżej niż dawniej przy zoomie 2,2; z góry (`izo=0`) rekord instancji = z rigu
  (0 rozbieżności), zrzuty z nową ścieżką i bez niej — 0 różnych pikseli. Zrzuty A/B `.tmp/naprawa/wys-off/*-ab*.png`.

## 4. Znaleziska — kształt (spłaszczenie ×0,77)

Płaskie kwady w XY dają przy pochyleniu elipsę 1 : 0,77 — dobrze dla rzeczy leżących na płaszczyźnie (pierścienie,
fale), źle dla rzeczy okrągłych w przestrzeni (błysk, kula, kłąb):

- wiązki (`beams.js:69–85`) — pas w XY bez `streakAcross`: wiązka pozioma w kadrze o 23% węższa (także promień śmierci);
- efekty rakiet bez `billboard3D`: `glow.js:66–73`, `fireballs.js:90–98`, `smoke.js:352–374`, `plumes.js:92–93`,
  `arcs.js:84–88`; `LIFT_K` (`effects.js:90`) udaje perspektywę z góry i wydłuża ciało rakiety do ×1,45 — przy
  pochyleniu zbędne;
- `gasEmbers.js:473–475` (błyski gazu, osie z kamery ortho), `plasmaFireballs.js:176–178` i `rockets/fireballs.js`
  (kula ognia z marszem pionowym w płaskim kwadzie), `plasmaJets.js:88–92`, smugi żaru `gasEmbers.js:237–239`,
  kwady BB mostka `fxParticles3D.js:442–447`, iskry `sparks.js` (smuga płaska).

Poprawka: `billboardOffset` / `streakAcross` (`src/3d/tsl/billboard3D.js`) — tak już robią pule broni (`gpuFx.js`),
pociski (`projectiles.js:77–81`) i smugi (`trails.js:175`).

## 5. Silniki, plazma warpa, pył

Wysokości osi dysz z modeli GLB; struga rysowana płasko na stałym z.

- **Struga MAIN** (`mainExhaust3D.js:61, 190–196`, `engineVfxSystem.js:941–967`): płaski kwad XY na z = −5 z markera
  w płaszczyźnie. Fregata i niszczyciel (dzwony na z 0) — 3 j. niżej; flagowiec — górny rząd dysz (z +29) 22 j. niżej,
  dolny (z −29) 15 j. wyżej: dwa rzędy dysz są w kadrze 37 j. od siebie, a strugi leżą w jednej linii. Szerokość strugi
  poziomej ×0,766. Z = −5 leży nad całym pasmem głębi modelu, więc przy okręcie dziobem w dół kadru struga zamalowuje
  wysoką rufę. Poprawka: przesuw xy wylotu o −(z_dzwonu + 5)·tg (głębia bez zmian), szerokość przez `streakAcross`.
- **Dysze SIDE** (`sideJets3D.js:41, 401`, z 1,6; dzwon w połowie burty — `shipModels3DGame.js:1231–1283`): struga
  niżej od osi dzwonu o 1–27 j. (flagowiec ~1 promień wylotu), gaz dysz (z 15, `gpuFx.js:66`) 8,6 j. nad strugą,
  szerokość ×0,766. Poprawka: ten sam przesuw z osią dzwonu (wyliczenie w `EngineFrame`).
- **Plazma warpa i hipercruise'u** (`warpPlume3D.js:272–274, 905–908`): raymarch bierze kierunek z
  `camera.getWorldDirection` — pion (jak gaz wybuchów, 2.1); poświaty wylotu (`:358–361`) — elipsy ×0,766; korzeń na
  z = −5 (jak MAIN). Poprawka: kierunek z `_bbFwd` / `uCamFwd`.
- **Gorące powietrze dysz** (`engineVfxSystem.js:985, 988, 1089` → `core3d.js:3335–3363`): to samo co 2.5 — UV bez cos,
  pionowa odległość od środka kadru za duża ×1,31.
- **Bank Fx3D** (`fxParticles3D.js:442–473` — `bb`, `cross`, `plume`): dym, opary i poświaty przesuwane w przestrzeni
  widoku wychodzą elipsami ×0,766, `plume` leży płasko (`toCam` z pionu). Używają go wyrzut atmosfery mostka (dodatkowo
  na z 15 — pancernik ≥ 10 j., flagowiec ≥ 47 j. pod wyrwą, `bridgeFx3D.js:504–575`) i wyrwy bazy piratów. Poprawka:
  `billboardOffset` (jak `pirateRockFx3D.js:43`), w `plume` `toCam = −uCamFwd`.
- **Dym rakiet** (rozdział 2.4): ślad ~20 j. pod rakietą, kłąb zapłonu dla h = 200 ~100 j. niżej, para wyrzutu bez
  wysokości komory (flagowiec ~47 j. niżej), kłęby płaskie.
- **Pył kosmiczny** (`dust/spaceDust3D.js:133–160`, `spaceDust.js:227–228`): warstwa „płaszczyzny gry” jedzie w pionie
  1/cos szybciej niż okręty (dryf 0,234 ruchu pionowego), światło dysz na pyle bliżej środka kadru o cos.
- **Pył gazu przestrzeni** (`spaceGasDust.js:160`): drobiny w z ±300 to prawdziwe 3D (kształt dobry), ale przy
  pochyleniu dziura i ślad za kadłubem w pyle rozmywają się w pionie o ±193 j. Po poprawce 2.6 pył będzie grubszy niż
  warstwa gazu — rozrzut z do zawężenia do kilkudziesięciu j. (decyzja audytu, do sprawdzenia na obrazie).
- Drobne: pył hal K-7 (`gasField/hallDust.js:69–70`, płaszczyzny −26 / +9) — połówki rozjechane o 22,5 j.

Ten sam błąd promienia co 2.1 mają moduły poza grą: `hallGas3d/hallGas3dVolume.js:150` (niewpięty) i `gasSmokeGame.js`
(dym wraków, wypięty) — przy wpięciu dostaną go razem z resztą.

Dobrze: iskry MAIN i mostka (linie 3D), cząstki plazmy warpa, gaz dysz SIDE i broni (`billboardOffset`),
`pirateRockFx3D.js`, okno i mapy gazu przestrzeni, listy `EngineFrame` / `SideNozzleFrame`.

## 6. Kanwa 2D (resztki — plan B `docs/PLAN-czyszczenie-po-2d.md`)

Większość tego, co zostało na kanwie, leży na płaszczyźnie (z = 0) i ma dobre miejsce; rzut workera i `off` jest ten
sam. Złe:

- **bomby lotnicze** (`index.html:33427`): `_bombToScreen(x, y, out)` gubi wysokość (`fighterBombSprite.js:71` podaje
  `(1−t)·60`) — bomba zawsze na z = 0, w kamerach 3D w ogóle nie spada; kurs bez obrotu kadru i pochylenia, pierścień
  upadku koło zamiast elipsy;
- **wieżyczka kanonierki** (`index.html:33939`): `rotate(npc.turretAngle − drawAngle)` miesza kąt świata z ekranowym —
  lufa ignoruje pochylenie i obrót kadru (`screenAngleFor`);
- **myśliwce** (`index.html:33930–33956`): sprite bez `scale(1, cos)` — nos lecącego pionowo ×1,31 za długi;
- **rakieta Osa** (`canvasParticleSystem.js:324, 342–353`): smuga bez pochylenia;
- **liny holownicze i linki złomowania** (`index.html:33766`, 24932): końce na z = 0 zamiast zaczepu na pokładzie;
- martwa pułapka: `window.worldToScreen` w `planet3d.assets.js:2077–2080` (bez pochylenia i obrotu; nadpisany na
  stronie, w workerze nieczytany) — do usunięcia.

## 7. Działa poprawnie (nie ruszać)

- Bramki i pudła kadru: `FxFrame._viewRect` (`fxFrame.js:182`), siatka świateł, `explosionInView`, budżet marszu
  (`explosionFx.js:640`), bramka efektów trafień (`index.html:13810–13821`), `WeaponFx._inView`, kadr rakiet.
- Kwady pul broni (`gpuFx.js` ADD / SPARK / SMOKE / DEBRIS / ARC), pociski, smugi — twarzą do kamery.
- Miejsce XY wylotu lufy = koniec lufy 3D (`weapons3D.js` `muzzleX` wobec `turret2D.js`) — błąd tylko w z.
- Wieże na pokładzie (`heightAt`), tarcze (kopuła 3D, iskry trafień na jej wysokości), mapa ran na modelu.
- Światła efektów (`fxLights.js`, `lightGrid.js`) — liczone w świecie; światło wybuchu na z = 70 + R/4.
- Bryły odłamków (`HullDebris3D`, `Destruction3D`, panele) — rzut poprawny, zły tylko start z.
- `fuelTankBlast` na z = 0 — modele przecinają płaszczyznę (pancernik z −86…114), miejsce 2D dobre; po poprawce 2.1
  kula stanie we właściwym miejscu.
- Kanwa: cząstki i pierścień CanvasVFX (elipsa), duchy i wachlarze torped, dron zwiadu, czujniki.

## 8. Proponowana kolejność poprawek

1. **Etap 1 — największy zysk, mało kodu:** promień marszu gazu (2.1, ortho i głębokie) i plazmy warpa (rozdział 5),
   lampki gotowości (2.3, jedna linia), wysokość lufy w każdym trybie kamery i w workerze + podniesienie pocisku po
   stronie renderu (2.2), płaszczyzny gazu przestrzeni (2.6).
   (Rozdział 5 — struga MAIN z osią dzwonu modelu, iskry MAIN i korzeń plazmy warpa na wysokości dyszy — robi osobna
   sesja „Efekty dysz silnika 3D”, 2026-12-03; gorące powietrze dysz i dysze SIDE zostają w etapach 2–3.)
2. **Etap 2 — wspólne źródło wysokości:** hak „góra modelu w punkcie” dla trafień, odłamków, łuków, obudowy rdzenia,
   błysku i wyrzutu mostka, iskier zderzeń, startu rakiet i PD (rozdział 3), osie dysz MAIN / SIDE (rozdział 5), plus
   „z obrazu” zamiast „z warstwy” dla efektów warstwowych (2.4) — jeden uniform `tiltK`.
3. **Etap 3 — refrakcja i rzuty własne:** `distortion.js`, gorące powietrze (wybuchy i dysze), „Nurt” (2.5), pył
   kosmiczny.
4. **Etap 4 — kształty:** billboard / `streakAcross` dla rakiet, wiązek, iskier, błysków gazu, strug, banku Fx3D
   (rozdziały 4 i 5).
5. **Kanwa 2D:** bomby i wieżyczka kanonierki (dwie krótkie poprawki), reszta z planem B czyszczenia (myśliwce 3D).

Sprawdzenie każdego etapu: zrzuty `bitwa-blisko`, `wybuch`, `wraki` przy kamerze pochylonej obok `?izo=0` (przy
tilt = 0 obraz ma zostać bit w bit), `tests/kameraPochylona.test.mjs`.

## 8a. Etap 1 — zrobione (2026-12-03, decyzja użytkownika „Tak, etap 1”)

- **Gaz wybuchów (2.1):** `GasVolume._rayView` — kierunek ortho i oko perspektywy z macierzy rzutu kamery (ścięcie
  `tiltProjection`); bryły domen w passach ortho / FG i domeny głębokie. Z góry wyrazy ścięcia są zerem → dawny promień.
- **Plazma warpa i hipercruise'u:** `warpPlume3D.js` bierze kierunek promienia z `tiltViewDir` (`viewRoll.js`) zamiast osi
  kamery z góry.
- **Lampki gotowości (2.3):** `shipModels3DGame.js` — flaga klatki `_heightView` (kamery 3D albo `cameraTilt > 0`), lampka
  nad bryłą wieży (`T.zt + lift`).
- **Wysokość lufy (2.2):** `turretMuzzleZ` działa przy `_heightView`, zapas bez wieży = pokład w punkcie (`heightAt`);
  `WeaponFx.muzzleZOf` ustawia też worker (`render.worker.js`); podniesienie pocisku liczy render (`WeaponFx._shotLift`,
  `SHOT_DROP_TAU` 0,25 s) — dawne `syncShotVisualHeights` strony gry usunięte; domena gazu wystrzału stoi na wysokości
  lufy (`explosionFx.muzzleShot`), inaczej źródła wypadały nad sufit domeny.
- **Gaz przestrzeni (2.6):** `SpaceGasLayer.place(…, tkx, tky)` + `tiltPlaneShift` — połówki przesunięte o z · tk, światła
  siatki czytane w punkcie płaszczyzny (`shiftLower` / `shiftUpper`).
- Testy: `tests/efektyKameraPochylona.test.mjs` (kierunek promienia z macierzy = przód kwadów efektów, piksel stoi wzdłuż
  promienia ortho i perspektywy, z góry wyrazy ścięcia = 0; płaszczyzny gazu z przesunięciem w kadrze na płaszczyźnie gry).
  Pełny zestaw: 5268 / 5283, 8 niepowodzeń poza obszarem zmian (demo broni, rzaz, wypiek bazy, spis dem, globy reguł,
  dwa TODO; `warpBezSkal` „gaz przestrzeni gaśnie…” pada na `this.scene.look.dust` z atrapą `look: null` — linia
  z 547fa61b, przed zmianą).
- Zrzuty (`zrzuty.mjs`, 1600 × 900): przy `?izo=0` przed i po — `wybuch` 0 różnych pikseli, `bitwa` 12, `bitwa-blisko`
  i `wraki` po 1 (różnica 1/255 — szum przebiegów); przy pochyleniu kula ognia wraca na miejsce zbiornika
  (`.tmp/audyt-efekty/po-wybuch.png`: przed / po / z góry), słup dymu nad wrakiem (`po-wraki.png`), lampki na wieżach
  (`po-lampki.png`); gaz przestrzeni (`gaz-kosmos-gra.mjs`) bez drugiej warstwy, pipeline'y sync renderu 0.
- Tryb workera (`statki3d-gra.mjs --query renderWorker=1`, pancerniki TN i piratów): 0 błędów strony i workera,
  pipeline'y sync 0 / 0; lampki na wieżach, dym wystrzału przy wieży. `zrzuty.mjs` trybu workera nie obsługuje (czeka
  na urządzenie GPU strony).
- Koszt: skośny promień rzadko mieści się w jednej kolumnie zajętości, więc pomijanie pustych kolumn przy pochyleniu
  prawie nie działa. Pomiar (`wybuchy-gra.mjs --sceny pustka --marsz`, wybuch capital, RTX, 1600 × 900; narzędzie dostało
  `--query`), sam marsz = klatka z bryłami gazu − bez, zatrzymana klatka w 0,4 / 0,9 / 1,6 s:
  zoom 0,4 — pochylona 0,32 / 0,37 / 0,43 ms, z góry 0,28 / 0,36 / 0,41 ms; zoom 0,8 — budżet marszu trzyma koszt
  (0,42 / 0,53 / 0,41 wobec 0,38 / 0,52 / 0,64 ms), ale krok rośnie do sufitu `marchStepMax` 2,5 (z góry 2,16) — duża kula
  z bliska liczona nieco rzadziej. Czas rzeczywisty (seria 4 wybuchów) — GPU w granicach szumu obu przebiegów. Zajętość
  wzdłuż ścięcia (kernel `gasOccupancy` z dryfem kolumny na warstwę) — dopiero gdy zbliżenia wybuchów przy pochyleniu
  będą za drogie.

## 8b. Etap 2 — zrobione (2026-12-03, decyzja użytkownika „Tak, etap 2”)

- **Wspólne narzędzia:** `tiltLayerShift(dz)` / `tiltLayerK` / `fxTiltK` (`src/3d/tsl/billboard3D.js`) — z warstwy → z
  obrazu (przesunięcie wierzchołka w scenie, głębia bez zmian; z góry i w kamerach 3D 0); `fxTiltFlat` — róg kwadu do
  kamery (`billboardOffset`, `streakAcross`) wzdłuż promienia do z środka (duży kwad nie schodzi pod ściśniętą głębię
  modeli); rejestr `src/3d/modelHeight.js` (`modelTopAt`, `modelMuzzleAt`, `ModelHeight.active` — wypełnia moduł modeli).
- **Broń** (2.4, 3, 4): warstwy pul 15, pocisków i smug 14, wiązek 16 przez `tiltLayerShift`; trafienie w daleką burtę
  na pokładzie (`_farSideLift`), wiązki od lufy do trafienia z szerokością `streakAcross`, obrona punktowa na wysokości
  obrazu rakiety (`pdTargetZOf` = `rocketFx.imageZNear`; laser PD, pocisk CIWS z `liftZ1`). Test
  `tests/efektyBroniPochylenie.test.mjs`.
- **Rakiety** (2.4, 3, 4): z obrazu per duszek we wszystkich pulach (kontrakt `s.zi`, domyślnie płaszczyzna gry), rakieta
  na wysokości lotu + start z wyrzutni (`LAUNCH_LIFT_TAU` 0,4 s), wybuch na poszyciu na pokładzie, Supernowa w jednej
  wysokości, `LIFT_K` 0 przy pochyleniu, kształty do kamery, iskry tarcia na połowie burty (gdy rekord niesie encję).
  Test `tests/rakietyKameraPochylona.test.mjs`. Para hal K-7 (pula dymu rakiet) zostaje na swojej wysokości (`zi = z`).
- **Wybuchy, reaktor, odłamki, łuki, mostek** (2.4, 3, 4): błyski gazu i kule plazmy do kamery z płaską głębią, strumienie
  i smugi żaru `streakAcross`, wszystkie warstwy wybuchu rdzenia na pokładzie (`reactorDeckZNear`), rozpad stacji z opcją
  `z`, odłamki kadłuba i łuki ran z pokładu, obudowa rdzenia na pokładzie, błysk i wyrzut mostka na wysokości okna, bank
  Fx3D do kamery. Test `tests/efektyWybuchowPochylenie.test.mjs`.
- Sprawdzenie: zrzuty `bitwa`, `bitwa-blisko`, `wybuch`, `wraki`, `galeria-rakiet`, `-trafienie`, `-supernowa`
  (`.tmp/audyt-efekty/e2-tilt40`, `e2-izo0`): z góry liczby HDR jak po etapie 1, 1–16 pikseli o 1/255 (szum); tryb workera
  (`statki3d-gra.mjs`) 0 błędów, pipeline'y sync 0 / 0. Pełny zestaw testów 5302 / 5316 (7 niepowodzeń poza obszarem —
  te same co przed etapem; 2 TODO).
- Zostało (poza etapem 2): iskry tarcia z rekordów `SPARK_BURST` / `SPARK_SEAM` (bez encji — na płaszczyźnie), trafienie
  Hexlance i laser naprowadzający promienia (rekord bez encji), szczeliny okien mostka bez modelu, dysze SIDE (rozdział 5),
  refrakcja i gorące powietrze, pył (etap 3), kanwa 2D (bomby, kanonierka). Commit zbiorczy 6a2d0b0a (12:06) zabrał
  etap 1 i część etapu 2 w trakcie pracy — reszta w drzewie.

## 8c. Etap 3 — zrobione (2026-12-03, decyzja użytkownika „Tak, etap 3”)

- **Refrakcja (DIST):** `distortion.js` — `commit(…, roll, tilt)` z pionem v·cos − z·sin i przycięciem × cos, źródła
  (`add` / `shock` / `implode` / `heat` / `bubble`) z opcjonalną wysokością `z`; `distortionOffset` liczy odstęp od źródła
  w px płaszczyzny (pion ÷ cos) i oddaje przesunięcie na ekran (pion × cos) — fala na płaszczyźnie jest elipsą; lustro
  `distortionOffsetCpu`. `fxFrame.js` podaje `cameraTilt`. Reaktor: fala, gorące powietrze i implozja na pokładzie.
- **Gorące powietrze (post „uber”):** `core3d.js` `_pushHeatHazeForCamera` bierze `worldZ` (v·cos + z·sin), uniform
  `uHeatTilt` = (cos, 1/cos) w `postGry.js` — odstęp od źródła w płaszczyźnie, przesunięcie × cos; kafle
  `heatHazeTileMask(…, tiltCos)` liczą ten sam kształt. Dysze MAIN — źródło na osi dzwonu (`nozzleZ`).
- **„Nurt”:** soczewka bańki na mgławicy — pion × cos (`warpNurt.js`).
- **Pył kosmiczny:** pion piksela drobiny i smugi × cos (gałąź z uniformem), kontener oktaw w płaszczyźnie; warstwa
  p = 1 jedzie z okrętami, światło dysz pod drobiną; ~30% więcej pyłu w kadrze (płaszczyzna skośnie) — do oceny.
- **Pył gazu przestrzeni:** obraz drobiny `tiltLayerShift(P.z)` na płaszczyźnie gry (z ±300 zostaje jako głębia).
- Testy: `efektyKameraPochylona` (refrakcja, gorące powietrze, bańka, pył — piksel = rzut three), `heatHazeTiles`,
  `spaceDust` (+5), `spaceGas` (+1). Pełny zestaw 5339 / 5364: 18 niepowodzeń — te same co przed etapem plus dane
  kadłubów innych sesji (prom międzystacyjny, złomiarz, drony naprawcze, frachtowiec — sprite'y, ładownie, mostki,
  poziomy GLB); żadne w plikach etapu 3.
- Zrzuty: `pas-pole` z `?izo=0` przed etapami 2–3 i po nich — 0 różnych pikseli (pył, pył gazu, dysze); sceny bitwy
  z góry różnią się, bo inne sesje zmieniły w międzyczasie modele niszczycieli piratów (inny przebieg bitwy) — nie da się
  nimi wyodrębnić etapu 3. Pipeline'y sync 0 (strona, worker), błędy 0.
- Zostało: fale i gorące powietrze rakiet / Supernowej na płaszczyźnie (bufory `rockets/effects.js` bez wysokości —
  przy wybuchu na pokładzie środek fali ~0,64·pokład niżej niż kula), gorące powietrze dysz SIDE (z −4), kształt soczewki
  bańki „Nurtu” (bryła 3D) i pozycja statku w smugach gwiazd (`_commitStars`), dysze SIDE (rozdział 5), iskry tarcia,
  trafienie Hexlance (rekordy bez encji), kanwa 2D (bomby, kanonierka).

## 9. Przy okazji (poza pochyleniem)

- **Wrak pirata jest biały, nie czerwony** (zrzut `wybuch`): encja wraku (`hullBodies.js:3614`) nie dziedziczy
  `isPirate`, a malowanie modelu bierze go z encji (`shipGlbPaintOf`, `shipGlb.js:173`).
- Sceny `reaktor-*` narzędzia `zrzuty.mjs` nie pokazują wybuchu reaktora w żadnym trybie kamery (pusty kadr z
  asteroidami) — scena do odświeżenia, zanim posłuży do oceny etapu 2.
- Wstrząs kamery w px przeliczany na świat bez ÷ cos (`index.html:34269–34271`) — w pionie o 23% słabszy (spójnie
  w 2D i 3D).
