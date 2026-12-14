# Cień Słońca przy dużych liczbach świata — czarne, pełzające plamy na okręcie (2026-12-14)

Zgłoszenie użytkownika (skala układu ×10, kamera wolna z rufy Atlasa): „przy okazji testowania x10 zauważyłem zabugowane
cienie na statku — albo coś innego — czarnego ruszało się”. Na płytach pokładu drobny czarny szum w łatach, w ruchu pełza.

## Diagnoza

Odbiór cienia Słońca w three r183 liczy współrzędne mapy cienia jako `macierz cienia × positionWorld` (ShadowNode,
`lightShadowMatrix(light).mul(shadowPositionWorld + normal · normalBias)`) — oba czynniki we float32. Przy skali ×N
Ziemia i okręt leżą ~6,4·N mln j. od zera świata (×1: ~6,4–7 mln, krok float32 0,5 j.; ×5: ~32–35 mln, 4 j.; ×10:
~64–70 mln, 8 j.). Iloczyn z przesunięciem macierzy cienia gubi kilka j. położenia w mapie i głębi, a bias cienia to
3 j. głębi (−0,0003 × far 10 000) — płyty zacieniają się same. Siatka zaokrągleń stoi w świecie, okręt przez nią
jedzie, więc łaty pełzają.

Lustro CPU (`tests/cienDuzeLiczby.test.mjs`, największy błąd odczytu w j. świata dla 64 punktów kadłuba):

| skala | dawny odczyt | odczyt względem kamery |
|---|---|---|
| ×1 | 1,32 j. | 0,0007 j. |
| ×5 | 6,6 j. | 0,0007 j. |
| ×10 | 10,8 j. | 0,0007 j. |

## A/B w grze (scena `cienOkretu`, `node scripts/webgpu/gra-zrzuty.mjs --sceny cienOkretu --query orbity=N`)

Okręt w pauzie przestawiany o (0,37; 0,23) j. między klatkami, kamera wolna z rufy (az 0, 58°); liczba: odsetek
pikseli kadru 1600 × 900, które zmieniają się między kolejnymi położeniami (próg 24). Siła cienia gaszona uniformem
`shadow.intensity` (bez kompilacji). Tło „bez cienia” to animacje kadru (ring, światła), nie okręt.

Przed poprawką (zoom 0,5 — cały okręt):

| skala | start, z cieniem | start, bez cienia | Mars, z cieniem | Mars, bez cienia |
|---|---|---|---|---|
| ×1 | 0,121% | 0,109% | 0,009% | 0,002% |
| ×5 | 1,065% | 0,167% | 0,252% | 0,002% |
| ×10 | 1,641% | 0,168% | 0,303% | 0,002% |

Wnioski: bez cienia okręt stoi w każdej skali, także przy Marsie, miliony j. od początku fizyki — pozy płyt i belek
(hipoteza „pozy we float32 względem początku fizyki”) odpadają; pełzanie rośnie ze skalą tylko z cieniem Słońca.
Odbiorcy cienia Słońca w nowej grze (przegląd sceny): płyty okrętów (`statkiSzkielet/plyty`, jedna siatka na okręt),
wieże okrętów (`wieże okrętów (gra)`), księżyce (`MoonSurface`), łapacze cienia (`ShadowMaterial` — schowane,
`planeShadowCatcher = false`). Bryły belek NIE odbierają cienia sceny (Lambert z `kierunekSlonca`), więc A/B
„płyty / belki osobno” nie ma czego rozdzielać. Mapa otoczenia płyt nie zależy od położenia (stała tekstura).

Po poprawce — A/B w jednym przebiegu uniformem `precyzja` węzła cienia (0 — dawny odczyt, 1 — nowy):

| przebieg | start p0 | start p1 | start bez cienia | Mars p0 | Mars p1 | Mars bez cienia |
|---|---|---|---|---|---|---|
| ×10, zoom 0,5 | 1,593% | 0,172% | 0,168% | 0,297% | 0,001% | 0,002% |
| ×10, zoom 0,9 | 4,480% | 0,151% | 0,161–0,171% | 0,912% | 0,010% | 0,003% |
| ×1, zoom 0,9 | 0,315% | 0,119% | 0,116% | 0,035% | 0,008% | 0,001–0,005% |

Przy ×1 dawny odczyt też miał słabe pełzanie z bliska (0,5 j. kroku float32) — nowy je zdejmuje. Zrzuty i arkusze:
`.tmp/krok2/cien/` (`arkusz-blisko-x10-start.png`, `arkusz-blisko-x1-start.png`, `…-mars.png`).

## Poprawka

`PassShadowNode` (węzeł cienia Słońca Core3D, `src/3d/core3d.js`) z opcją `precyzyjny` — ustawia ją
`setSunShadowLight` przy `Core3D.jedenSwiat`: pozycja odbiorcy względem oka (`cameraWorldMatrix × (positionView, 0)` —
`positionView` z `modelViewMatrix` złożonej w double, obrót bez przesunięcia), macierz `macierz cienia × przesunięcie
do oka` składana na CPU w double co render (`macierzWzgl`, grupa renderu). Graf cienia raz (wspólny dla odbiorców),
pozycja względna per materiał w `setupShadowPosition` (własny `receivedShadowPositionNode` — jego wartość minus
`cameraPosition`, jak dawniej we float32). Obejmuje każdego odbiorcę cienia Słońca. Bez flagi (dema, dawna ścieżka) —
WGSL identyczny z węzłem three (test). Bias bez zmian.

## Przegląd float32 przy ×10 (krok 4–8 j.) w nowej grze

Bezpieczne (dane względem początku przy kamerze / okręcie albo macierze w double):
- płyty, belki i wieże okrętów — grupa w początku fizyki, `modelViewMatrix` w double; belki — normalne (sam obrót);
- dysze, iskry, płyty w locie — początki pul za graczem (reguła `naped-gry`, „DUŻE LICZBY”);
- siatka świateł efektów i snopy — `lightGrid.localPosition('view')` (ten sam wzór co poprawka cienia);
- pas asteroid: skały, olbrzymy, minerały, mgła, burza — pozycje lokalne (początek pola / `camLocal`); `rockMaterial`
  `positionWorld − lightPos` (błysk pioruna) — w jednym świecie błyski burzy wyłączone;
- pył kosmiczny 3D — położenie drobin względem kamery (fract w double, `pylSwiata3D.js`);
- kilwater skoku — siatka w początku wzoru (`m.position`), uniformy względem niego;
- nowe Słońce i blask — kula w `group.position` (double), w grafie `positionLocal` / `normalView`; blask z rzutu tarczy
  na CPU;
- atmosfera planet w jednym świecie — promień kamery w układzie planety (`atmosferaPlanet.js`);
- ring „Halo” — RTE (`uCamLocal`);
- kierunek i pozycja światła Słońca — liczone na CPU (double); maska słońca w perspektywie wyłączona.

Do obserwacji (nie widać w zrzutach, nie poprawiane):
- planety: powierzchnia, chmury i dawna atmosfera (`planet3d.assets.tsl.js` — `vWorldPosition = modelWorldMatrix × p`
  we float32). Kierunek do Słońca i cień ringu na tarczy — błąd 8 j. na odległościach milionów / dziesiątek tysięcy j.,
  bez znaczenia. Chmury: `viewDirW = cameraPosition − vWorldPosition` — przy kamerze kilkaset j. nad chmurami szum kąta
  ~0,01–0,03 rad w odblasku; do poprawki przy lądowaniu (wzór jak cień: pozycja względem oka z `positionView`);
- bank efektów `fxParticles3D` — kierunek do kamery `cameraPosition − modelPosition` (8 j. przy odległości kamery
  setek–tysięcy j.: drobny skręt billboardu, niewidoczny);
- dysze MAIN starej ścieżki (`mainExhaust3D.js`) — `positionWorld.z` (z małe — bezpieczne).
