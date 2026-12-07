# Demo: warp „kilwater” wg obrazów-wzorów

`dema/warp-kilwater-obraz.html` — skok warp Atlasa w rzucie izometrycznym gry (kamera ortho pochylona 40°, bez obrotu
kadru), zbudowany od zera z dwóch obrazów koncepcyjnych przyjętych przez użytkownika jako wzór wyglądu:
`.tmp/warp-inspiracje/kilwater-lot.png` (lot w próżni) i `.tmp/warp-inspiracje/kilwater-planeta.png` (przelot nad
gazowym olbrzymem). Stan: demo, niewpięte w grę (2026-12-04).

Po otwarciu skok leci w pętli: krótkie ładowanie, kop, lot (z przelotem nad Jowiszem), wyjście, chwila po wyjściu,
następny cykl od miejsca, w którym statek jest (bez cięcia).

## Panel (przyciski; H — schowaj)

- **Kurs na ekranie**: w górę, w prawo, w dół, skos (jak obraz „lot”: na ekranie w prawo i w górę pod ~20°), w lewo (jak
  obraz „planeta”). Klawisze 1–5. Zmiana kursu zaczyna nowy cykl.
- **Trasa**: przelot nad planetą (Jowisz na kursie, dalej Mars i Merkury) / lot w próżni.
- **Napęd**: Mk I / II / III (100 / 175 / 250 tys. j/s — `src/data/driveModes.js`).
- **Kamera**: pochylona 40° / z góry (K); statek z przodu kadru (jak na obrazach) / statek z tyłu.
- **Warstwy efektu**: ramiona klina, smugi w klinie, załamanie (DIST + szkło), łuk dziobowy, strugi, świat ściśnięty.
- **Skocz teraz** (spacja): z rejsu — ładowanie, z ładowania — kop, po wyjściu — nowy cykl.

## Pliki

| Plik | Co |
|---|---|
| `dema/warp-kilwater-obraz.html` | strona, panel |
| `dema/warp-kilwater-obraz/scena.js` | scena: Core3D, planety i niebo gry, kamera, klatka, panel, hak harnessu `window.__kilwater` |
| `dema/warp-kilwater-obraz/uklad.js` | część czysta: trasy, obraz świata w skoku, automat skoku, wygląd od prędkości, kształt kilwateru i lustro CPU refrakcji, kadr kamery |
| `dema/warp-kilwater-obraz/kilwater.js` | efekt: siatki w układzie statku, krok `Core3D.addFxStep`, rozgrzewka |
| `dema/warp-kilwater-obraz/kilwaterTSL.js` | materiały TSL (światło klina, szkło, refrakcja DIST, strugi) — bez Core3D, WGSL buduje się w Node |
| `dema/warp-kilwater-obraz/atlas.js` | Atlas z Blendera (`assets/ships3d/atlas.glb`) w materiale i świetle modeli okrętów gry |
| `tests/warpKilwaterObraz.test.mjs` | testy czystych funkcji, gradient refrakcji, WGSL materiałów |

Z gry demo bierze: `Core3D` (kamera pochylona, passy, post, warstwa DIST, krok efektów, rozgrzewka), planety i niebo
(`src/3d/planet3d.assets.js` — `initPlanets3D` / `updatePlanets3D`, bez haka `BODY_IMAGE`), model Atlasa (loader
`shipGlb.js`, `createShipMaterial`, `applyShipLighting` z cieniem własnym, maska słońca, niebo odbić), fizykę skoku
(`src/game/warpDrive.js`: `warpFlybyFactor`, `warpSpeedFactor` z podłogą, `warpExitRampDistance`, `createWarpExitRamp`,
`sampleWarpExitRamp`, `warpExitMomentum`, `WARP_DEPARTURE_BASE`) i napędy (`WARP_DRIVES`). Nic ze starego warpa
(soczewka świata, „Nurt”, boki kadru, kamera skoku riga) ani z dem `warp-ped` / `warp-webgpu`.

## Jak działa

### Automat skoku (`WarpJump`, `uklad.js`)

Rejs 1,2 s (prędkość bojowa Atlasa 507 j/s) → ładowanie 1,6 s (`WARP_DEPARTURE_BASE.charge`) → kop i lot: rozpęd jak
w fizyce skoku gry (wejście smoothstep 0,9 s, gonienie prędkości 6/s), prędkość = napęd × `warpSpeedFactor(1,
warpFlybyFactor(...), WARP_SLOW_FLOOR)` — nad Jowiszem (promień gry 48 tys. j.) statek zwalnia do 15%; wyjście, gdy do
końca trasy zostaje `warpExitRampDistance` → rampa `createWarpExitRamp` z pędem wyjścia (`warpExitMomentum`: 3 ×
prędkość bojowa) → po wyjściu 1,8 s (nadmiar prędkości gaśnie) → nowy cykl. Krok w podkrokach ≤ 1/240 s (wynik prawie
nie zależy od częstotliwości obrazu — test 60 / 144 / 240 Hz).

**Wyjście = jedno zdarzenie**, w chwili początku hamowania rampy (`tBrake`): klin odpina się od rufy i odpływa, gasnąc
(0,8 s); łuk dziobowy zostaje wypchnięty w przód i poszerzony (światło gaśnie w ~0,1 s, refrakcja w 0,55 s — fala jako
sama refrakcja); mały błysk przy dziobie; strugi gasną (0,25 s); świat wraca z obrazu ściśniętego do prawdziwego
(0,7 s); kamera wraca do bliższego kadru. Przed zdarzeniem (faza zwalniania rampy) wygląd zmienia się płynnie z
prędkością.

Fazy wzoru (przepływ żyłek, strugi, odpięcie klina) całkuje CPU z czasu klatki `Core3D.frameNowMs()` (strona ustawia
`window.__frameNowMs` ze znacznika rAF) — efekt, model statku, planety i niebo biorą ten sam stan i ten sam zegar.

### Świat obrazu (pozycje rysowania)

Statek w obrazie jedzie tempem `drawSpeed` (do 600 j/s prawdziwym, wyżej nasyconym do 3000 j/s), a kamera za nim — niebo
gry (paralaksa gwiazd, droga nieba) nie dostaje prędkości warpa i nie miga. Prawdziwa droga skoku (`x, y, s`) żyje
osobno i liczy fizykę, zwolnienia i wyjście.

### Obraz świata w skoku — ściśnięcie wzdłuż kursu (`bodyImage`)

Ciało w prawdziwej odległości `s` wzdłuż kursu i `l` w bok: przy statku wierne pomniejszenie κ = 0,09 (Jowisz 48 tys. j.
→ tarcza 4320 j., ~2,5 długości Atlasa jak na obrazie „planeta”), dalej przed dziobem i za rufą ściśnięcie √ z malejącą
tarczą — „daleko mała, mijasz ogromna, potem znowu mała”. Strefa wierna za rufą jest dłuższa (mijana planeta zostaje
ogromna, póki nie wyjdzie z kadru). Strefy skalują się zasięgiem kadru lotu wzdłuż kursu (`lensFrameFor`), więc dalsze
ciała zostają w kadrze także przy kursie pionowym w 16:9 i rozkładają się szerzej na 5120 × 1440. **Bok przechodzi przez
stałą skalę — tor obrazu ciała to prosta równoległa do kursu**, bez punktu zbiegu i zawijania, dla każdego kursu. Siła
obrazu β (0 — prawdziwy świat, 1 — ściśnięty) rośnie po kopie i maleje po zdarzeniu wyjścia; mieszanie geometryczne jest
monotoniczne w `s` dla każdego β (test), a wielkość tarcz wraca później niż położenie (tarcza nie przelatuje przez kadr
ogromna). Obraz trafia do danych planet gry (`x, y, r`, `ringWorldRadius` z korektą tarczy planety z ringiem przy
pochyleniu) — moduł planet czyta je co klatkę.

### Efekt (`kilwater.js`, `kilwaterTSL.js`)

Wszystkie siatki są dziećmi jednej grupy w pozie obrazu statku (duży offset w `group.position`, dane w układzie statku);
krok `Core3D.addFxStep` ustawia grupę i uniformy z rekordu klatki i sam woła `updateMatrixWorld()`.

- **Klin V (światło)** — jeden kwad w układzie statku, rysowany addytywnie w passie gry z testem głębi (kadłub go
  zasłania). Ramię: linia |l| = u · tg θ za rufą; θ = 17° przy pełnej prędkości, węższy przy zwolnieniu (do 12°: oba
  wzory — szeroki klin w próżni, wąski nad olbrzymem). Pasmo ramienia w(u) = 0,04 L + 0,065 u. Żyłki: pęk linii
  φ = q · 2,4 + wygięcie szumem = liczba całkowita (linie nie zamykają się w pętle; przy rufie pęk uporządkowany, dalej
  coraz bardziej skłębiony), grubość ~1,2 px z `fwidth`, poświata ~4 px, jasność losowana na linię (kilka jasnych,
  większość ciemnych), przerywane wzdłuż, przepływ wzdłuż ramienia fazą z CPU. Szum gradientowy okresowy co 256 komórek
  w osi przepływu — zawinięcie fazy na CPU nie zmienia wzoru (test). We wnętrzu rzadkie cienkie smugi wzdłuż kursu,
  wiązka za dyszami; na grzbiecie mgiełka; wzdłuż ramienia cienka krawędź.
- **Szkło klina** — ten sam kwad z mieszaniem MNOŻĄCYM (tło × barwa > 1): wnętrze klina chłodniejsze i jaśniejsze, pas
  ramion jaśniejszy. Nad planetą klin czyta się jak szklana tafla (obraz „planeta”), nad czernią nic nie zmienia.
- **Refrakcja (warstwa DIST Core3D)** — przesunięcie próbki w px bufora: grzbiet ramienia (q·e^(−q²)), żyłki, soczewka
  wnętrza (zanik paraboliczny do ramion), rozciągnięcie wzdłuż kursu (pasy chmur ciągnięte za rufą), „czesanie”
  (amplituda ≤ 0,1 półszerokości klina), łuk dziobowy; kadłub w elipsie bez refrakcji. **Gradient przesunięcia ≤ ~0,54,
  wyznacznik odwzorowania > 0,3 — bez fałd**; pilnuje tego test na lustrze CPU fragmentu (`wakeOffsetCpu`).
- **Łuk spiętrzenia** — dwa cienkie łuki przed dziobem (±80°), światło ściśnięte za nimi, mały błysk przy dziobie;
  promień rośnie przy zwolnieniu.
- **Strugi** — 900 instancji jednej siatki (Mesh + InstancedBufferGeometry) w trzech wysokościach: pod płaszczyzną (z ≈
  −1800, ciemniej, wolniej), w płaszczyźnie, nad statkiem (z ≈ +1100, rzadkie i jasne, gasną nad kadłubem). Pole strug
  na stronę z największego kadru lotu; faza warstwy jako ułamek okresu liczony w double na CPU. Długość i tempo z prędkości
  (√ ściśnięte — Mk III nie miga przy 240 Hz).

### Fazy, których wzory nie pokazują

- **Ładowanie**: łuk dziobowy narasta, za dyszami krótki zaczątek klina i pęk smug (ten sam język), dysze się rozżarzają.
- **Kop**: klin wysuwa się od rufy do brzegów kadru (0,45 s), strugi się zapalają, świat ściska się (ciała zjeżdżają po
  prostych wzdłuż kursu do swoich obrazów), kamera odjeżdża do kadru lotu — jeden ruch.
- **Wyjście**: jedno zdarzenie (wyżej).

### Kamera

Własna, prosta: lot — Atlas ~1/5 szerokości kadru 16:9 (przy innym formacie ta sama wysokość), rejs i ładowanie ×1,55
bliżej; statek odsunięty od środka kadru wzdłuż kursu o 0,28 drogi środek–brzeg (obrazy: 0,26–0,30), w rejsie 0,08;
wygładzenie stałą czasową 0,55 s (zoom w logarytmie). `cam.roll` zawsze 0. K — pochylenie 40° / z góry.

### Scena

- Słońce gry daleko na południe kadru: planety gry świecą poziomo (od Słońca w płaszczyźnie), a przy kamerze 40° to
  ustawienie zostawia najmniejszy sierp nocy (~28% tarczy, u góry).
- Smugi cienia ciał (maska słońca) wyłączone (`perfToggles.shadowShafts = false`): w skoku obrazy ciał nachodzą na
  siebie, a smuga małej planety kładła się czarnym pasem na tarczy olbrzyma.
- Lista planet gry (`window.planets`) pusta — maska gwiazd tła wokół planet, liczona w kamerze tła, dawała czarną
  obwódkę wokół tarczy obrazu.
- Jasność tła jak w strefie pasa Kuipera (0,55 — najciemniejsza strefa gry; wzory mają czarne niebo).
- Pamięć nieba gry wyłączona (`Core3D.skyCacheEnabled = false`) — jej potok zapisu nie trafiał w klucz wpisu rozgrzewki.
- Rozgrzewka: siatki efektu, Atlas, grupy planet trasy, pre-pass poświat planet (scena z materiałem zastępczym w celu
  `planetHaloTarget`, ciała widoczne na czas rozgrzewki). Po rozgrzewce 0 potoków kompilowanych w klatce (licznik
  `__kilwater.stan().syncPipes`, przebiegi 1920 × 1080 i 5120 × 1440, wszystkie fazy, trzy kursy).

## Sprawdzanie

- Testy: `node --test tests/warpKilwaterObraz.test.mjs` (13).
- Harness: strona z `?test=1` nie ma pętli rAF; `window.__kilwater` — `setup({ kurs, trasa, naped, tilt, ahead })`,
  `until('wyrażenie na j', maxS)` (klatki bez rysowania, potem jedna rysowana), `runFrames(n)`, `redraw()` (ta sama
  klatka — A/B warstw), `act('warstwa', id)`, `stan()`. Zrzuty sesji 2026-12-04: `.tmp/warp-kilwater-obraz/koniec/`
  (`wzory/para-lot.png`, `wzory/para-planeta.png` — wzór obok dema; `seria/arkusz-{gora,prawo,dol}.png` — fazy;
  `5120/` — 5120 × 1440).

## Odstępstwa od wzorów

- Atlas gry jest grafitowy (paleta `atlas`), statek na wzorach — biały.
- Niebo gry (mgławica, gęste gwiazdy) przy najciemniejszej strefie gry jest jaśniejsze i brązowawe — wzory mają czarne
  tło z rzadkimi gwiazdami.
- Jowisz gry ma blade pasy z mapy gry i sierp nocy u góry (światło planet gry jest poziome); na wzorze tarcza jest cała
  oświetlona i bardziej nasycona. Z góry (K) tarcza jest w połowie w nocy.
- Szklana tafla nad planetą: wzór pokazuje rozmazanie pasów chmur wzdłuż kursu; rozmazanie = przesunięcia zmienne szybciej
  niż piksel (gradient ≥ 1, fałdy), więc demo daje taflę przez soczewkę i rozciągnięcie z gradientem ≤ 0,54 oraz
  mnożące „szkło” — tafla widoczna, ale bez smużenia.
- Żyłki są pękiem cienkich świecących linii; na wzorze „lot” są bardziej postrzępione (kłęby plazmy).
