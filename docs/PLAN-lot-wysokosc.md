# PLAN — lot góra / dół w grze: „2D + wysokość” (2026-12-06)

Stan: PLAN PRZYJĘTY (decyzje D1–D4 i klawisze — 2026-12-06, § 11), bez zmian w kodzie gry. Źródło: użytkownik 2026-12-06
w demie lotu Bellatorem nad miastem
(`dema/miasto-razem.html`, moduły `dema/miasto-lot/`): wieże stoją na górze kadłuba, więc okręt nie strzela w to, co jest
pod nim — „dorobić bronie na dole statku … i tak chcę dodać w grze możliwość latania góra/dół tak jak masz w mieście”,
oraz pytanie: „tylko silnik fizyczny — jak on obsłuży ostrzał 3D i taran 3D? bez utraty wydajności”.

Liczby modeli i kątów wież w tym planie policzono 2026-12-06 z plików gry (`assets/ships3d/*.glb`, LOD0) skryptem
z mapą wysokości gry (`buildHeightMap`); koszt bitwy — z `docs/AUDYT-fizyka-worker-2026-10-17.md` (krok 60 Hz).

## 0. W skrócie

- **Nie pełne 3D, tylko „2D + wysokość”.** Kadłuby, belki, kolizje i trafienia zostają w płaszczyźnie gry — te same co
  dziś. Każdy byt dostaje wysokość `z` i prędkość pionową `vz`: pion to osobna oś 1D (bez przechyłu i pochylenia
  w fizyce — te są tylko w obrazie, jak w demie).
- **Kształt pionowy kadłuba = słupy.** W każdej komórce siatki belek (15 j.) kadłub ma słup [spód, wierzch] z mapy
  wysokości modelu. Słupy piecze narzędzie do tabeli gry w `src/data/` (gra nie może czytać modułów renderu).
- **Ostrzał 3D:** trafienie = dzisiejszy test w płaszczyźnie + sprawdzenie, czy wysokość pocisku w punkcie wejścia
  leży w słupie węzła. Pocisk spoza pasa wysokości celu odpada przed drogimi testami.
- **Taran 3D:** para ciał liczy się tylko przy nakładających się pasach wysokości, styk węzłów — tylko przy nakładających
  się słupach; płytkie nałożenie w pionie daje pchnięcie pionowe (impuls 1D na `vz`) i zgniot słupa.
- **Wieże:** gniazda górne i dolne, kąty luf z danych, martwe kąty od własnego kadłuba z tablicy liczonej raz na kadłub
  (bez `atan2` w grze). Bellator dostaje dolną baterię na płytach dennych (miejsca i liczby w § 5.6).
- **Wydajność:** szacunek +10–60 µs na krok bitwy V1 (krok 3,4–4,2 ms: +0,3–1,8%), a pary i pociski na innej wysokości
  odpadają wcześniej niż dziś. Wszystko na z = 0 liczy się bit w bit jak dziś.
- **Etapy:** 0 dane i pomiar „przed” → 1 gracz z wysokością, pociski i rakiety z `z`, kąty luf (pierwszy grywalny) →
  2 taran i przeszkody → 3 wieże na dole (Bellator, sesja Blendera) → 4 AI i floty w pionie → 5 reszta.

To nie powrót do gry 3D z 2026-09-30 (lot 6DoF, kadłuby z wokseli — wycofane, bo „inna fizyka niż 2D”): fizyka
kadłubów, sterowanie w płaszczyźnie, żar i rany zostają; dochodzi jedna oś i test wysokości.

## 1. Co już jest w kodzie (punkt wyjścia)

| Co | Gdzie | Jak się przyda |
|---|---|---|
| Model pionu z dema: R / F, utrzymanie wysokości, granice | `dema/miasto-lot/lot.js` (`PION`: 140 j/s², 280 j/s, gaszenie 240 j/s², środek 110–2000 m) | wzór modelu pionu gracza i NPC |
| Mapa wysokości modelu: góra i dół w komórce rzutu z góry | `src/3d/ships3d/ships/shipGlb.js` — `buildHeightMap` (~349), `heightAt` / `bottomAt` (~579); te same zapytania mają modele z budowniczego (`atlasHull3D.js`, `fleetHull3D.js`, `autoHull3D.js`) | źródło słupów kadłuba (narzędzie) |
| Pocisk całkuje `z` z `vz` | `src/game/projectileTrajectory.js` — `stepProjectileKinematics` (pozostałość gry 3D z 09-30) | kinematyka pocisku gotowa |
| Obraz pocisku na `b.z` / `b.vz` | `src/3d/weapons/weaponFx.js` (stan pocisku, smuga 3D), rekord `BULLET.Z` (`src/render/renderCommands.js`) | brakuje tylko `VZ` w rekordzie |
| Migawka niesie `z` encji | `ENT.Z` (`src/render/snapshotLayout.js`), pakowanie `snapshotPack.js` (`raw(e.z)`), lustro `renderMirror.js` (`m.z`) | łańcuch szwu renderu w większości jest |
| Słup ciała płaskiego i pas broni dla brył 3D | `HULL_BODY_CONFIG.shipColumn` 70 i `weaponBand` 70 (`src/game/hullBodies.js`), `colZ0..colZ1` ciała, `src/game/beamBand3D.js` | słup per ciało już jest — tu dochodzi słup per węzeł i z bytu |
| Para mieszana: wyjście „w bok albo pionowo” | `_collideMixed` w `src/game/destructorBeams3D.js` (wybór wyjścia: węzeł brzegu — w bok, wnętrze — pionowo, pod prąd ruchu) | wzór styku dwóch kadłubów na różnej wysokości |
| Pionowy zgniot słupa | `columnCrushCells` (silnik: „kolumna ginie w całości — ograniczenie 2,5D”) | zgniot przy styku pionowym |
| Filtr par z warstwami z | `pairFilter` w `hullBodies.js` (`entity.zLayer`) | miejsce na test pasa (lepiej — przed nim, § 4.1) |
| Pas wysokości przeszkód AI | `WRECK_OBSTACLE_BAND` 120 (`src/ai/aiWreckIndex.js`), słupy budowli (`worldBodies.js`, `piece.column`) | omijanie z wysokością |
| Kadłub w 3D jako „rzut + wierzch + spód” | demo miasta: flaga `statekZ` solvera wokseli (`src/3d/woksele/solver.js`) | ten sam pomysł słupa, sprawdzony w taranie budynków |
| Kąty luf rodzin wież | `pitch: [min, max]` w `FAMILIES` (`src/3d/ships3d/weapons/weapons3D.js`): Tempest [−8, 70], PD [−10, 85], ciężkie [−5, 45]…[−5, 60] | gra ich dziś nie zna — do przeniesienia do `src/data/` |
| Wysokość lufy w obrazie | `turretMuzzleZ` (`shipModels3DGame.js`), `src/3d/modelHeight.js`, `WeaponFx._shotLift` (`SHOT_DROP_TAU` 0,25 s) | obraz dostanie z z gry, podniesienie obrazu zniknie |

## 2. Model: wysokość bytu i słup kadłuba

### 2.1 Stan bytu i lot pionowy

- Pola `z`, `vz` na encji: gracz, gracz 2, NPC, myśliwce, wraki, kapsuły, kontenery, drony. Brak pola = 0. Nowe pole
  dopisywane jawnie przy tworzeniu encji (NPC mają dziś 63–71 klas ukrytych V8 — pole dopisywane później dokłada klasy).
- Pion to OSOBNA oś: `z += vz · dt` w kroku fizyki obok x / y. Obrót tylko wokół osi z jak dziś; przechył w zakręcie
  i pochylenie przy wznoszeniu — tylko obraz (jak `POZA_LOTU` w demie).
- Sterowanie gracza (jak demo, klawisze z decyzji użytkownika — § 12): Spacja w górę, C w dół — dysze pionowe
  z przyspieszeniem `vertAccel` do `vertMax`; puszczone — pion gaśnie `vertHold` (wysokość stoi). Wartości per klasa w tabeli lotu (`src/data/shipFlightSpecs.js`, `SHIP_FLIGHT_SPECS`):
  Bellator jak w demie 140 j/s² / 280 j/s / 240 j/s², inne klasy w proporcji do ciągu bocznego z tej tabeli.
- NPC: mózg pisze tylko ZAMIAR wysokości (`targetZ`), regulator pionu liczy model lotu w kroku (`shipFlightModel.js`) —
  zgodnie z zasadą pracy decyzyjnej poza krokiem (reguła `flota-ai`).
- Wraki dziedziczą `z`, `vz`; pion gaśnie jak ruch wraku (`wreckFriction`), zimny wrak trzyma `z` (jedna liczba
  w migawce zimnych wraków, `hullColdSnapshot.js`).
- PAS WYSOKOŚCI: ±1000 j. wokół płaszczyzny gry (decyzja D4); przy granicy dysze pionowe hamują jak przy puszczonych
  klawiszach pionu, potem twarda granica (jak `PION.minZ / maxZ` w demie). Płaszczyzna z = 0 zostaje „środkiem świata”:
  ring, doki, porty, stacje, planety, słońce i pas asteroid leżą na niej.
- Ring i doki portów — ściana na całej wysokości pasa (tranzyty ringu zostają, D4). Dokowanie i hala K-7 wymagają
  z ≈ 0: autopilot dokowania najpierw zjeżdża do 0. Planety i słońce: promienie ≫ pas — bez zmian.
- Warp i hipercruise: `z` zostaje (wyjście na tej samej wysokości); NPC z warpa — na wysokości swojej floty.
- Zapis gracza (`src/game/playerSave.js`): `z` razem z pozycją; stary zapis → 0. Sceny fabuły ustawiają z = 0.

### 2.2 Słup kadłuba (kształt pionowy)

- Dane: na typ kadłuba, na komórkę (ix, iy) siatki belek (15 j.) para [zLo, zHi] względem kotwicy kadłuba. Narzędzie
  `scripts/slupy-kadlubow.mjs` (nowe) piecze ją do `src/data/hullHeightColumns.js`: model z pliku GLB
  (`parseShipGlb` + `buildHeightMap(…, 15)` — działa w Node), w drugiej kolejności model z budowniczego, a kadłub bez
  modelu — domyślny słup klasy (jak dziś `shipColumn` ± 70). Strażnik testem: tabela = model (wzór `turretProxy`).
- ZASADA: słup zawiera z = 0 (zLo ≤ −1, zHi ≥ +1). Dwuwymiarowy kadłub ze sprite'a zostaje prawdą — przy z = 0 każde
  trafienie i styk wypada jak dziś. Model w kilku miejscach nie sięga płaszczyzny i tam słup się poszerza:

| Kadłub (plik LOD0) | długość | spód min / p50 | wierzch p50 / max | komórek 15 j. | słup z z = 0 |
|---|---|---|---|---|---|
| Bellator `pancernik-tn` | 620 | −68,5 / −33,2 | 30,9 / 114,5 | 891 | 886 (99,4%) |
| Custos `fregata-tn` | 154 | −16,4 / −10,5 | 9,6 / 22,3 | 43 | 42 |
| Hasta `niszczyciel-tn` | 249 | −24,6 / −13,6 | 12,5 / 32,9 | 118 | 117 |
| Flagowiec `flagowiec-tn` | 1550 | −168,6 / −103 | 86,5 / 345,5 | 2635 | 2430 (92%) |
| Citadella `citadella-tn` | 1078 | −59,7 / −44,5 | 51,1 / 202 | 1625 | 1534 (94%) |
| Atlas `atlas` | 1698 | −116,7 / −60 | 61,7 / 259,5 | 3041 | 3027 (99,5%) |
| Iron Skull `pancernik-piraci` | 675 | −55 / −44,8 | 59,7 / 162,6 | 783 | 701 (90%) |
| Reaver `niszczyciel-piraci` | 343 | −22 / −17,7 | 21,7 / 63,4 | 133 | 128 |

  (Plik pełny Bellatora `_pelny` sięga −86,4 j. tylko w 4 komórkach pod rufą — płetwa kilu przy x −250…−235; poza nimi
  słupy jak w LOD0. Narzędzie bierze plik pełny, gdy jest.)
- Rozmiar: 2 × Int16 na komórkę — Bellator 3,6 KB, Atlas 12 KB, wszystkie kadłuby gry rzędu 100–200 KB.
- W silniku: węzeł kadłuba dostaje `zLo / zHi` (Float32) przy budowie ciała z tabeli po (ix, iy) — pola SoA dopisane
  jawnie w konstruktorze magazynu i w `gatherNodeFields` (`beamStore3D.js`), więc odłamy i wraki je dziedziczą. Zimne
  wraki odtwarzają je z tabeli po (ix, iy) — bez nowych danych w migawce zimnych wraków.
- Ciało dostaje pas `zMin / zMax` (najniższy spód, najwyższy wierzch żywych węzłów, liczony przy zmianie kształtu) i —
  co krok w `syncIn` — pas w świecie `zLo = z + zMin`, `zHi = z + zMax`.
- ŚWIADOME UPROSZCZENIE: węzeł to cały słup. Krater od góry zabiera też spód w tej komórce (dolna wieża traci podparcie
  jak dziś wieża nad lejem), mapa ran jest w rzucie z góry (rana od spodu widać na pokładzie). Węzły w dwóch warstwach
  (góra / dół) to ×2 węzłów i solvera — poza tym planem.

## 3. Pociski i broń (ostrzał 3D)

### 3.1 Strzał

- `fireWeaponCore` (`index.html`, obiekt pocisku przy `window.bullets.push`): `z` = z strzelca + wysokość wylotu wieży
  (pokład gniazda ze słupa + wysokość lufy rodziny z `src/data/turretElevation.js`), `vz` z kąta podniesienia celowania,
  `ivz` = `vz` strzelca (100% dziedziczenia jak `ivx / ivy`). Reszta pól bez zmian (`serial`, `mech`, `pen`, `clock`,
  `bornSim`).
- Celowanie: punkt celu 3D (x, y, z) z wyprzedzeniem — `getLeadAim` (`src/ai/aiUtils.js`) i `leadTarget` (`index.html`)
  dostają trzecią składową (to samo równanie kwadratowe z `dz`, `vz`).
- Kursor gracza: promień kursora do płaszczyzny NA WYSOKOŚCI GRACZA (nie z = 0); okręt pod kursorem wybierany po jego
  obrazie (rzut z wysokością przez `worldToScreenInto`) — wtedy punkt celu to ten okręt (x, y, z).
- Zasięg bez zmian (droga pocisku; `life` = zasięg / prędkość).

### 3.2 Trafienie (pętla kandydatów `bulletsAndCollisionsStep`)

1. PAS — przed `segmentCircleToi`: przedział wysokości odcinka pocisku w kroku (w ruchu względnym celu — tak jak
   `segX0` dla x / y) kontra pas celu `[z + zMin − r, z + zMax + r]`; poza pasem → `continue`. Pas celu stemplowany raz
   na krok obok promieni (`stampBulletCollisionRadii`: dziś `_blkShieldR`, `_blkMaxR`).
2. SŁUP — `HullBodies.sweep(encja, x0, y0, x1, y1, r)` dostaje z0, z1 (względem z celu) → `D.sweepLocal2D`
   (`destructorBeams3D.js`): w każdym węźle przedział t koła węzła ∩ przedział t, w którym z(t) ∈ [zLo, zHi]; pierwszy
   początek wygrywa. Pocisk nad pokładem mija, w burtę trafia, od spodu trafia spód. Wynik `hullSweepResult.z` =
   wysokość wejścia → krater bez zmian (`impact`), efekty i mapa ran na tej wysokości.
3. TARCZA — w grze walec: obrys r(θ) jak dziś × [pas kadłuba ± zapas 40 j.]; ten sam test 2D + porównanie z w chwili
   przecięcia. Obraz czaszy dostaje drugą połowę pod kadłubem (dziś czasza jest nad obrysem).
4. PRZEBICIA (`stepInsideHull`, `resolveHullHit` w `src/game/projectileMechanics.js`): pocisk w materiale wychodzi też
   górą / dołem słupa.
5. WIĄZKI, PROMIEŃ ŚMIERCI, HEXLANCE (`resolveBeamWorldHit` w `index.html`, `src/game/deathRay.js` — `traceThrough`): ta
   sama para testów (pas, słup) na promieniu.
6. ODLEGŁOŚCI 3D: flak, wybuchy (`GameBlasts.blast`, `RepairSwarm.blast`), PD kontra rakiety (`ciwsShotHitsRocket`,
   `src/game/rocketIntercept.js`) — `dz²` w odległości.
7. LINIA OGNIA SOJUSZNIKÓW (`isLineOfFireBlocked` w `index.html`, `src/ai/lineOfFire.js`) i IFF (`friendlyFire.js`):
   sojusznik nad / pod torem nie zasłania.
8. BRAMKA z = 0: gdy strzelec i cel stoją na z = 0, a `vz` = 0, wynik jest bit w bit jak dziś (pas i słupy zawierają 0).

### 3.3 Rakiety, torpedy, myśliwce

- Rakiety (`src/game/rockets/rocketSim.js`): lot ma już wysokość i sterowanie pułapem (dziś „wysokość to tylko obraz”,
  zejście na płaszczyznę przy zapalniku) — zejście idzie na WYSOKOŚĆ CELU, zapalnik i trafienie z pasem i słupem jak
  pociski. Torpedy kanwy (`bullets`) — jak pociski.
- Myśliwce (`fighterFlight.js`, `fighterAI.js`): `z` z regulatorem pionu ku wysokości celu (etap 5); ich broń idzie przez
  `fireWeaponCore`, więc pociski i tak dostają `vz` od etapu 1.

## 4. Taran i kolizje (taran 3D)

### 4.1 Pary ciał

- W pętli par silnika (`update` w `destructorBeams3D.js`, przed wywołaniem `pairFilter`):
  `if (A.zHi < B.zLo − m || B.zHi < A.zLo − m) continue;` — pola ciała (obiekty silnika są jednokształtne), zapas
  m = |vzA − vzB| · dt + komórka. Para na innej wysokości omija `pairFilter` (dziś 0,08 ms / krok samego filtra w bitwie
  2 × V1) i wąską fazę.

### 4.2 Węzły

- `collideBodies` (para płaska): gdy wysokości pary się różnią (|zA − zB| > 1 j. — flaga pary), w pętli kubełków
  kandydat-gospodarz dochodzi test słupów: [zA + zLoA, zA + zHiA] ∩ [zB + zLoB, zB + zHiB]; bez nałożenia — węzeł
  pomija. Przy równych wysokościach (dziś wszystkie) test się nie włącza — kontakty bit w bit jak dziś.
- Kierunek wyjścia jak w `_collideMixed`: płytkie nałożenie w pionie (krótsze niż wnikanie w bok) → normalna pionowa,
  węzeł brzegu z głębszym nałożeniem → w bok, „pod prąd” ruchu względnego (okręt opadający na okręt — w górę).

### 4.3 Odpowiedź pionowa

- Ciało płaskie odpowiada w silniku tylko w XY i obrotem wokół z (jak w parze mieszanej, `_contactV2`). Składowa pionowa
  impulsu trafia do pola ciała `_jz`, a `syncOut` oddaje ją encji jak zmianę prędkości w XY: `vz += jz / masa zderzeń
  ciała` (masa zderzeń z powierzchni kadłuba, nie masa gry — reguła `kadluby-belki`, „Dwie masy”); korekta położenia
  w z dzielona w stosunku mas zderzeń pary.
- Zgniot przy styku pionowym z prędkości zbliżania w pionie — jak pionowy zgniot słupa w parze mieszanej
  (`columnCrushCells`); tarcie poziome w styku pionowym (okręt oparty o okręt jedzie razem z nim).
- Tunelowanie w pionie: ≤ 280 j/s = 4,7 j. na krok 60 Hz (< ⅓ komórki) — testu ciągłego nie trzeba.

### 4.4 Świat

| Przeszkoda | Wysokość w etapie 2 |
|---|---|
| Okręty, wraki, odłamy | słupy węzłów (dziedziczone) |
| Bryły 3D (para mieszana, wieża habitatu) | słup ciała płaskiego `colZ0..colZ1` przesunięty o `z` bytu — `_collideMixed` działa bez zmian |
| Budowle świata (`worldBodies`, baza piratów) | ich słupy (`piece.column`) |
| Skały pasa (`beltWorld`), komety | kule: z skały ± promień (przelot nad pasem możliwy; olbrzymy dalej przeszkodą) |
| Ring (`haloRingCollision.js` — `constrainShip`, `stepShipRingCollisions`) i doki (`portDockWorld.js`) | ściana na całej wysokości pasa (D4) |
| Statki ruchu v2 w bańce (`trafficBubble.js`, taran — `damageTrafficActor`) | z = 0, pas klasy z tabeli słupów |
| Kapsuły, kontenery, drony | kule wokół `z`; zbiórka wiązką i dronami — w pasie |

## 5. Wieże góra / dół

### 5.1 Gniazda

- Pole gniazda `deck: 'top' | 'bottom'` (brak = `top`) w `src/data/hardpointEditorDefaults.js` i w edytorze gniazd;
  wysokość barbety NIE jest wpisywana ręcznie — bierze się ze słupa (wierzch albo spód komórki pod gniazdem).
- Gniazda przenoszone na spód (D3) zachowują id, nowe miejsca dostają nowe id — zapisy wyposażenia gracza (localStorage,
  `savedHardpointBucket`) się nie psują (§ 5.7); WYPOSAŻENIE pokazuje dolne gniazda osobnym rzędem „spód”.

### 5.2 Kąty luf

- `pitch [min, max]` rodzin przechodzi z `FAMILIES` (`weapons3D.js`) do `src/data/turretElevation.js` — czytają go gra
  i obraz (obraz bit w bit). Wieża dolna = lustro: [−max, −min] (Tempest: −70°…+8°).

### 5.3 Własny kadłub: tablica martwych kątów

- Narzędzie (razem ze słupami) liczy dla każdego gniazda każdego kadłuba w 36 kierunkach najmniejszy kąt lufy, który
  omija własny kadłub (wieża górna), albo największy (dolna) — marsz po słupach od wylotu do brzegu kadłuba.
- W grze: kierunek do celu → kubełek (kąt i tak jest liczony dla łuku), warunek `dz ≥ d · tg(kąt z tablicy)` — bez
  `atan2`, jeden odczyt tablicy.
- Bellator, wieże górne (z mapy wysokości pliku gry, wylot 7 j. nad barbetą; kąt ujemny = lufa w dół):

| Wieża | na zewnątrz burty | w poprzek pokładu | ku dziobowi | ku rufie |
|---|---|---|---|---|
| Tempest 01–02 (x 257, y ±59) | −28° | −3° | −22…−24° | +4° |
| Tempest 03–06 (x 194–207) | −16…−29° | −5…+0,7° | −9,5…−16° | −0,6…+5° |
| Tempest 07–10 (x 12 / −69, y ±127) | −14…−16° | +4…+9° | −1…−2° | ~0° |
| Helios PD 15–16 (x −173) | −23° | +28° (nadbudówka) | −1,6° | −7° |
| Yamato L (x −58, w osi: lewa / prawa burta) | −11° | −12° | −6° | +18° |

  Wniosek: na zewnątrz burty ogranicza LUFA (Tempest −8°, PD −10°), nie kadłub; w poprzek pokładu nadbudówki zabierają do
  +28°. Cel głębiej niż 8–10° pod płaszczyzną pokładu jest poza zasięgiem KAŻDEJ wieży górnej — dlatego dolna bateria. Geometria: przy różnicy
  wysokości 500 j. kąt 8° mija się na ~3,6 km, przy 1000 j. na ~7,1 km — typowe dystanse walki (zasięgi 2–7 km) to właśnie
  ten zakres; z daleka różnica wysokości prawie nie przeszkadza.

### 5.4 Kierowanie ogniem i AI wież

- Łuk w poziomie zostaje (`mountFireArc`, `src/game/weaponAim.js`; decyzja użytkownika 2026-10-01: 180° / 270°).
  Dochodzi warunek kąta pionu: wybór celu na auto (`fcPickTarget`, `src/game/fireControl.js`), wieże NPC
  (`processAutonomousWeapons`, `buildShipScanCache` w `src/ai/capitalAI.js`) pomijają cele poza kątem; prowadzenie wieży
  (`stepMountedWeaponAim`) dostaje pochylenie lufy, które obraz bierze z rekordu gry (dziś obraz liczy je sam —
  `pitchWant` w `shipModels3DGame.js`).
- Celownik: nowy stan segmentu `FC_TURRET` „POZA KĄTEM” (jak „POZA ŁUKIEM”); kompas łuków — bez zmian.

### 5.5 Obraz wieży odwróconej

- Rekord instancji partii wież (`turretBatch3D.js`, 20 liczb) ma wolne składowe w `iTurLook` (y, z, w — „zapas”):
  znak strony (+1 góra, −1 dół) w `iTurLook.y` odwraca część względem pokładu. Ten sam bufor, ten sam materiał i pipeline;
  graf zmienia się raz (strażnik `turretVertexCpu` w `tests/turretBatch3D.test.mjs`). Lampka gotowości — pod wieżą,
  wylot (`turretMuzzleZ`) — pod pokładem.

### 5.6 Dolna bateria Bellatora (propozycja z pomiaru)

- Spód Bellatora (LOD0, siatka 15 j.): płyty denne |y| 60–150, x −200…+200 — 319 komórek, spód p50 −33,6 (p10 −39,
  p90 −26), w tym 243 komórki w paśmie −40…−28; profil wzdłuż kadłuba: mediany −30…−37 od x −250 do +250, dziób −24,
  rufa −18. Kil (|y| < 30): spód p50 −54,6, najniżej −68,5; poniżej −55 — x od −250 do +50.
- Miejsca sprawdzone (płaskość = rozrzut spodu w kole r 12 j.; „sufit” = największy kąt lufy w górę, który omija kadłub;
  ujemny sufit w poprzek = lufa musi celować co najmniej tyle w dół, żeby przejść pod kilem):

| Miejsce | x, y | spód | płaskość | sufit na zewnątrz | w poprzek (pod kilem) | Uwagi |
|---|---|---|---|---|---|---|
| główna D1–D2 | −68,9; ±127,7 | −34 | 0–2,4 j. | +10…+14° | −12,4…−12,8° | pod Tempest 09–10 — najlepsza płyta |
| główna D3–D4 | 150; ±100 | −37…−38 | 2,5–3,5 j. | +18…+19° | 0° | |
| PD D5–D6 | −173; ±113,8 | −37 | 6,3 j. | +18° | −8,8° | barbeta wyrówna 6 j. |
| kil K1 | −100; 0 | −59,5 | 2 j. | +13,6° / +13,3° (obie burty) | — | najniższy punkt — widzi obie strony; miejsce na ciężką wieżę |
| odrzucone | 12,1; ±127,2 | −37…−41 | 12–13 j. | | | krawędź sponsonu — tylko z barbetą z Blendera |
| odrzucone | 129; ±135,4 | −32 | 38–40 j. | | | brzeg kadłuba |

- Dolna bateria: 4 główne (Tempest Mk II, klasa L) w D1–D4, 2 PD (Helios) w D5–D6 — przeniesione z góry (D3, § 5.7);
  kil K1 — wolny zapas. Dolne wieże strzelają płasko i do +10…+19° na zewnątrz burty, więc w walce na tej samej
  wysokości strzelają obie baterie.
- Sesja Blendera (wymagana przed etapem 3): barbety dolne w D1–D6 i K1 (pierścienie pod wieże klasy L — barbety modelu
  projektuje się pod skalę klasy kadłuba), LOD1 / LOD2 z brył z nimi (wymóg „model zawsze z LOD1 / LOD2”), w eksporcie
  wieże dolne jako `detal__bron-dol-*` (narzędzie `scripts/statki-glb-gry.mjs` wycina wieże z pliku jak dziś), raport
  `gniazda` z polem strony. Kolejność dla następnych kadłubów: Atlas (gracz), Citadella, flagowiec, Hasta, Custos, potem
  piraci (Reaver, Iron Skull).

### 5.7 Przeniesienie wież (D3) i ogień na podobnej wysokości

- Na podobnej wysokości strzelają OBIE baterie: górne sięgają do −8° (PD −10°), dolne do +8° nad poziom, a na zewnątrz
  burty kadłub żadnej nie zasłania (górne mają tam zapas do −14…−49°, dolne do +10…+19°). „Podobna wysokość” = cel w ±8°
  od poziomu wylotu: na 1 km ±140 j., na 3 km ±420 j., na 5 km ±700 j. W poprzek kadłuba jak dziś przy łukach 180° —
  strzela burta od strony celu (górne w poprzek zasłania nadbudówka do +4…+28°, dolne — kil, trzeba celować 9–13° w dół).
  Wyżej albo niżej niż te kąty strzela już tylko jedna bateria — górna do celu nad okrętem, dolna do celu pod nim.
- Bellator po przeniesieniu (liczba wież bez zmian — 21): na dół idą wieże górne z NAJGORSZYM kątem w poprzek pokładu —
  Tempest 09–10 pionowo w dół na płyty (−68,9; ±127,7), Tempest 07–08 na (150; ±100) (pod nimi spód nierówny o 12–13 j.),
  Helios PD 15–16 pionowo w dół (−173; ±113,8). Góra: Tempest 01–06, Helios 11–14, 4 wyrzutnie, Yamato L; dół: 4 Tempesty
  i 2 Heliosy. Miejsce na kilu (K1) zostaje wolne w układzie NPC — zapas na później (np. gniazdo gracza).
- Przeniesione gniazda ZACHOWUJĄ id (zmienia się strona i miejsce): zapisane wyposażenie gracza zostaje na tym samym
  gnieździe. Nowe id dostaje tylko gniazdo, którego wcześniej nie było (K1).
- Pozostałe kadłuby — ta sama zasada (w dół idą wieże z najgorszym kątem w poprzek pokładu, liczba bez zmian), miejsca
  z tablic narzędzia po sesji Blendera danego modelu.

## 6. AI i floty

- Zamiar wysokości (`targetZ`) pisze mózg (także poza krokiem fizyki — to tylko zamiar), regulator pionu w modelu lotu.
- Bez walki: wysokość slotu szyku = wysokość okrętu flagowego grupy + przesunięcie pionowe rzędu (±150–300 j.:
  rozdziela kadłuby i otwiera linie ognia); kształty `layoutShape` (`src/ai/fleetFormation.js`) dostają składową z.
- W walce: wysokość, przy której najwięcej dział sięga celu (licznik z tablic martwych kątów — wzór `resolveWeaponFacingBias`
  dla kursu); okręt z samymi wieżami górnymi trzyma się na wysokości celu albo niżej, z dolnymi — wolny.
- Omijanie: przeszkoda (wrak, budowla, okręt) poza pasem okrętu nie jest przeszkodą — `capitalObstacleSpeedCap`,
  `considerWrecks`, unik `computeTrafficAvoidance` (najbliższe zbliżenie w 3D), separacja `applySeparationForces`;
  objazd GÓRĄ / DOŁEM jako druga droga — później.
- Rozkazy RTS: każda jednostka trzyma swoją wysokość, chyba że rozkaz ją poda (wysokość rozkazu — później).
- Wyprzedzenie 3D (`getLeadAim`) i kąty luf jak w § 3.1, § 5.4. Mgła wojny, czujniki, wybór celów po odległości — w 2D
  (zasięgi km ≫ pas 1 km).

## 7. Obraz, szew renderu, HUD

- MIGAWKA: `ENT.Z` już jest; `z` interpolowane jak x / y (`renderPoses`, `bridgeRenderPose` w `index.html`,
  `RenderWorld.playerPose`). Rekord pocisku: `BULLET.VZ` (+ dekoder i test kodowania — `src/render/renderCommands.js`).
  Nowe pole czytane z luster — cały łańcuch z `AGENTS.md` (`snapshotLayout`, `_packEntity`, `applyEntityPage`,
  `MirrorEntity`, test).
- MODUŁY: `z` bytu w modelach (`syncShipModels3D`), wieżach (`turretBatch3D` — podstawa), dyszach, światłach, tarczach,
  mostkach, rdzeniach, nośniku efektów (`writeCarrier(…, z)` w `src/game/carrierVelocity.js`), `modelHeight.js`
  (`topFn` + z bytu); pocisk z prawdziwym `z` bez podniesienia obrazu (`_shotLift` tylko dla `z` = 0).
- GŁĘBIA: warstwa modeli (`modelSlabDepth.js`, `slabDepthValue`) ściska wysokość modelu do cienkiej warstwy — dostaje
  przesunięcie o `z` bytu, więc kolejność między okrętami = ich wysokości. `ORTHO_GAME_NEAR` (12 wysokości kadru, ≥ 6000 j.,
  `src/3d/core3d.js`) pokrywa pas ±1000.
- KAMERA: punkt kamery = okręt gracza z wysokością (jak w demie); rig (`cameraRig.js`), zoom bez zmian.
- HUD (kursor = centrum informacji): wysokość i prędkość pionowa przy celowniku; przy kontaktach ▲ / ▼ z różnicą
  wysokości; LINIE PIONU (od okrętu do jego punktu na płaszczyźnie gracza). Kamera pochylona przesuwa punkt na wysokości
  z o 0,64 · z w górę kadru — bez linii pionu „wyżej” myli się z „dalej”. Radar kokpitu — kreska pionu, CIC — liczba Δz.
- Nowe rysunki: wieża odwrócona w tej samej partii, linie HUD na kanwie 2D — 0 nowych materiałów poza zmianą grafu wież
  (rozgrzewka bez zmian), 0 pipeline'ów w klatce.
- Później: cień okrętu na okręcie niżej (dziś cień SDF kadłuba i maska słońca są w płaszczyźnie).

## 8. Wydajność

### 8.1 Dziś (bitwa flot, 60 Hz, `docs/AUDYT-fizyka-worker-2026-10-17.md`)

| Scenariusz | NPC / pociski / wraki | krok | pociski i trafienia | silnik belek |
|---|---|---|---|---|
| V1 walka | 129–166 / 202–453 / 10–37 | 3,37–4,17 ms | 0,69–1,00 ms | 0,51–0,58 ms |
| 2 × V1 | 314–331 / do 316 / do 16 | 5,21 ms | 0,83 ms | 0,80 ms (`pairFilter` 0,08) |

Pętla własna pocisków ~0,45 ms / krok przy ~450 pociskach (~1 µs na pocisk); wąska faza w walce 0,15–0,3 ms / krok,
76–97% par w niej bez styku (`docs/AUDYT-wydajnosc-bitwa-2026-10-07.md`).

### 8.2 Co dochodzi (szacunek na krok bitwy V1)

| Test | Ile na krok | Dodatek na sztukę | µs / krok |
|---|---|---|---|
| Pas wysokości kandydata pocisku | 400–1100 (200–550 pocisków × ~2 kandydatów) | 2 odczyty pola stemplowanego + 4 działania (~10–20 ns) | 4–22 |
| Słup w sweepie kadłuba | 10–50 sweepów × 10–60 węzłów | 1 mnożenie z dodawaniem + 2 porównania (~2 ns) | 1–6 |
| Pas pary ciał (przed `pairFilter`) | 200–800 par z siatki | 2 porównania na polach ciała (~2 ns) | < 2 |
| Słupy węzłów w wąskiej fazie | tylko pary na różnej wysokości w styku XY | 4 odczyty + 2 porównania na sprawdzony węzeł | 0–10 |
| Kąty luf (tablica martwych kątów) | gracz ~30 wież + NPC ~2500 par wieża × kandydat (skan 20 Hz) | odczyt tablicy + mnożenie, bez `atan2` | 3–15 |
| Pion lotu | 150–330 okrętów | ~10 działań | 2–4 |
| Wyprzedzenie 3D, linia ognia z pasem | strzały w takcie | +3 działania | < 1 |
| **Razem** | | | **~10–60 µs = +0,3–1,8% kroku** |

- ZYSK: para na innej wysokości omija `pairFilter` (~100–200 ns na parę) i wąską fazę; pocisk poza pasem celu omija test
  okręgu, łańcuch promienia tarczy i sweep. W bitwie rozłożonej w pionie zysk jest tego samego rzędu co koszt albo większy.
- RENDER: 0 nowych rysunków (wieża odwrócona w partii), przesunięcie z w macierzach i jednym polu slotu — koszt pomijalny.
- PAMIĘĆ: tabele słupów rzędu 100–200 KB, pola węzłów 8 B na węzeł.

### 8.3 Dlaczego nie pełne 3D

Silnik belek w 3D dla kadłubów (siatka w kilku warstwach) mnoży węzły, solver i wąską fazę przez liczbę warstw (Bellator:
891 komórek → ~4500 węzłów przy 5 warstwach), a do tego szeroka faza i styk 3D wszystkich par. „2D + wysokość” trzyma
liczbę węzłów jak dziś, a każdy nowy test to stała liczba działań na parę albo węzeł.

### 8.4 Plan pomiaru A/B (przed / po, przebiegi po kolei, nie naraz)

1. BIT W BIT przy z = 0: `node --test tests/beamLocalSolverExact.test.mjs tests/destrukcjaTaran.test.mjs
   tests/projectileMechanicsGame.test.mjs tests/hipercruiseTrafienia.test.mjs` + złote stany silnika belek
   (`tests/beam*.test.mjs`); `node scripts/destrukcja-taran-sym.mjs` — ślady przed i po identyczne;
   `node scripts/tunelowanie-sym.mjs --tryb pociski` i `node scripts/hipercruise-kolizje-sym.mjs --tryb pociski` — 0 zgubionych.
2. MIKRO (Node, testy z opcją `WYDAJNOSC`, stan ustalony JIT — `untilSteady`): ns na `HullBodies.sweep` z pasem i słupem
   i bez, na prawdziwym kadłubie (`tests/helpers/reactorHulls.mjs`); ns na parę w pętli par (300 ciał); „bez alokacji”.
3. GRA: `node scripts/profil-bitwy-flot.mjs --sklad 50,20,10,3 --trwanie 100 --diag 1`, ABAB (przed: kopia `main`, po:
   gałąź), dwa scenariusze — A: wszyscy na z = 0 (koszt samych testów), B: wysokości NPC losowo ±600 (`--zdarzenia`).
   Porównanie: ms / krok fizyki, kubełki „pociski” i „silnik belek”, czas własny `pairFilter`, pary wąskiej fazy.
   Próg przyjęcia: A ≤ +2% kroku, B nie gorzej niż A. Do tego `node scripts/fizyka-kroki.mjs` i
   `node scripts/webgpu/koszt-klatki.mjs --scena bitwa-duza` (render), pipeline'y w klatce = 0 (strona i worker).
4. Przy ciszy innych sesji (strażnik ciszy jak `--cisza` w `scripts/webgpu/pierwsza-klatka-gra.mjs`), headless, jeden
   harness naraz; liczby szacunku z § 8.2 zastępuje wynik tego pomiaru.

## 9. Zasada żelazna 1 — nowe brzmienie

DZIŚ: „Rozgrywka (fizyka, kolizje, obrażenia, wejście, AI) liczy się w 2D i jest źródłem prawdy. 3D to wyłącznie obraz:
model, kamera 3D ani ścieżka rysowania (np. czy pocisk rysuje `WeaponFx`) nie zmieniają wyniku gry.”

PRZYJĘTE (D1, 2026-12-06) — wchodzi do `AGENTS.md` razem z etapem 1 (reguła opisuje stan kodu, nie zamiar):

> 1. Rozgrywka (fizyka, kolizje, obrażenia, wejście, AI) liczy się w **2D + wysokość** i jest źródłem prawdy: kadłuby,
> belki i kolizje leżą w płaszczyźnie gry; każdy byt ma wysokość `z` i prędkość pionową `vz` (oś 1D — bez przechyłu
> i pochylenia w fizyce); kształt pionowy kadłuba to słupy komórek siatki belek z tabeli gry (`src/data/hullHeightColumns.js`,
> pieczonej z modelu narzędziem); para kandydatów i trafienie dokładają test przedziału wysokości. Byty na z = 0 liczą się
> jak w samym 2D. 3D to obraz: model, kamera 3D ani ścieżka rysowania nie zmieniają wyniku gry, a gra nie czyta modułów
> renderu.

Miejsca, które dziś zakładają płaszczyznę (do przejścia w etapach):

| Obszar | Miejsca |
|---|---|
| Lot | `physicsStep` (`index.html`, gracz), `shipFlightModel.js` (`stepShipFlight`, `setFlightArrive`), `npcFlight.js`, `fighterFlight.js`, `playerAutopilot.js`, `hypercruise.js`, `headingControl.js`, `ramBurn.js`, wyjście z warpa (`warpExitMomentum`), tabela `SHIP_FLIGHT_SPECS` |
| Pociski i broń | `fireWeaponCore`, `bulletsAndCollisionsStep` (pętla kandydatów), `insertBulletGridTarget`, `stampBulletCollisionRadii`, `resolveBeamWorldHit`, `ciwsStep`, `npcShootingStep`, `leadTarget` (`index.html`); `getLeadAim` (`src/ai/aiUtils.js`), `projectileMechanics.js`, `deathRay.js`, `flakSystem.js`, `rocketIntercept.js`, `friendlyFire.js`, `isLineOfFireBlocked`, `src/ai/lineOfFire.js` |
| Rakiety | `src/game/rockets/rocketSim.js` („wysokość to tylko obraz”) |
| Kadłuby i silnik belek | `hullBodies.js` (`sweep`, `probe`, `impact`, `traceThrough`, `pairFilter`, `shipColumn`, `weaponBand`), `destructorBeams3D.js` (pętla par, `collideBodies`, `_contactV2`, `sweepLocal2D`), `beamBand3D.js`, `worldBodies.js`, `hullColdSnapshot.js` |
| Świat | `haloRingCollision.js`, `haloRingWorld.js`, `stepShipRingCollisions`, `portDockWorld.js`, `beltWorld`, komety, `pirateBaseWorld.js`, `trafficBubble.js` |
| AI | `capitalAI.js` (`capitalArriveTo`, `commitCapitalFlight`, `computeTrafficAvoidance`, `capitalObstacleSpeedCap`, `considerWrecks`, `resolveWeaponFacingBias`, `processAutonomousWeapons`, `buildShipScanCache`), `applySeparationForces` (`index.html`), `fleetFormation.js`, `fleetCoordinator.js`, `aiWreckIndex.js`, `staticRoutes.js`, `npcCommandPilot.js`, `fighterAI.js` |
| Wieże | `weaponAim.js` (`mountFireArc`, `stepMountedWeaponAim`), `fireControl.js` (`fcPickTarget`), `Turret2D` (rekordy), `hardpointEditorDefaults.js`, edytor gniazd, `savedHardpointBucket` |
| Szew i obraz | `renderCommands.js` (`BULLET`), `renderPoses.js`, `shipModels3DGame.js`, `turretBatch3D.js`, `modelSlabDepth.js`, `modelHeight.js`, `weaponFx.js` (`_shotLift`), `shield3D.js`, `hexShips3D.js` (dysze, lampy), `engineFrame.js`, `carrierVelocity.js` |
| HUD i wejście | `worldToScreenInto` / `screenToWorld`, celownik (`weaponReticle.js`), radar kokpitu, CIC, `inputActions.js` (klawisze pionu) |
| Zapis i fabuła | `playerSave.js`, `storyGame.js` (sceny na z = 0) |

Haki przekrojowe do dopisania w `AGENTS.md` (razem z etapami): nowe źródło pocisków → także `z`, `vz`, `ivz`; nowy test
pocisku przeciw celowi → pas i słup; nowa przeszkoda albo budowla → pas wysokości; nowy byt w świecie → `z` w encji
i migawce.

## 10. Etapy

Każdy etap: w osobnym drzewie roboczym (dużo zmian w `index.html`, z którego korzystają inne sesje), z = 0 bit w bit,
0 pipeline'ów w klatce, zrzuty tylko dotkniętych scen.

| Etap | Zakres | Gotowe, gdy |
|---|---|---|
| **0 — dane i pomiar „przed”** (bez zmian w grze) | narzędzie słupów i martwych kątów (`scripts/slupy-kadlubow.mjs`), `src/data/hullHeightColumns.js`, `src/data/turretElevation.js` (obraz czyta z niego — bit w bit), strażniki, pomiar „przed” (§ 8.4) | tabele w repo, testy zielone, gra bez zmian |
| **1 — gracz z wysokością, ostrzał 3D** (pierwszy grywalny) | `z` / `vz` gracza, Spacja / C (pauza na Pause, tłumik grawitacyjny na kropkę — § 12), pas ±1000, kamera za wysokością, HUD wysokości i linie pionu, zapis `z`; strzał z `z` i `vz` (gracz i NPC), wyprzedzenie 3D, kursor na płaszczyźnie gracza; trafienie: pas + słup, tarcza walec, wiązki, PD, wybuchy; rakiety do wysokości celu; kąty luf i martwe kąty (gracz i NPC); obraz z `z` (modele, wieże, dysze, światła, tarcze, efekty), `BULLET.VZ`, głębia z przesunięciem; NPC na z = 0 | lot w pionie w grze w obu trybach renderu; strzał nad pokład mija, w burtę trafia, od spodu trafia spód (test na prawdziwym kadłubie); NPC nie trafia gracza w martwym kącie; z = 0 bit w bit; A/B § 8.4 |
| **2 — taran i przeszkody** | pas pary przed `pairFilter`, słupy węzłów w `collideBodies`, wyjście pionowe (impuls 1D, zgniot słupa), pola ciała; bryły 3D z przesunięciem słupa; wraki z `z`; skały, komety, budowle, ring, doki, ruch v2 (§ 4.4) | przelot nad / pod okrętem bez styku, styk pionowy (oparcie, odbicie, zgniot), `destrukcja-taran-sym.mjs` przy z = 0 identyczny, `tunelowanie-sym` 0 |
| **3 — wieże na dole** | pole `deck`, edytor, zapis, WYPOSAŻENIE, wieża odwrócona w partii, dolna bateria Bellatora (§ 5.6) po sesji Blendera, potem kolejne kadłuby | Bellator gracza i NPC strzela pod siebie, martwe kąty z tablic, stare zapisy wyposażenia działają |
| **4 — AI i floty w pionie** | zamiar wysokości, regulator pionu NPC, wybór wysokości z liczby dział, szyki z pionem, omijanie z pasem, unik CPA 3D | `node scripts/szyk-floty.mjs --seeds 1-6` bez regresji (zetknięcia, lot bokiem), koszt AI ≤ +2% |
| **5 — reszta** | myśliwce w pionie, kapsuły, kontenery i drony z `z`, cień okrętu na okręcie niżej, radar kokpitu i CIC z pionem, pad (klawisze pionu na padzie — `docs/PLAN-pad.md`), gracz 2 | lista domknięta po etapie 4 |

## 11. Decyzje użytkownika (2026-12-06)

| # | Pytanie zadane w rozmowie | Odpowiedź |
|---|---|---|
| D1 | „2D + wysokość” zamiast pełnego 3D jako nowa zasada żelazna 1 (kadłuby i belki płaskie, pion jako osobna oś)? | „tak” — brzmienie z § 9 wchodzi do `AGENTS.md` razem z etapem 1 (reguła opisuje stan kodu). |
| D2 | Martwe kąty w rozgrywce: wieże górne nie strzelają głębiej niż ~8° pod pokład (lufa i własny kadłub), dolne — nad spód; spod wroga z bliska nie dostaniesz od jego górnych wież. | „tak” |
| D3 | Dolne gniazda: przenieść część dział z góry (siła ognia jak dziś) czy dołożyć nowe (+30–40% ognia Bellatora)? | „przenieść — bo rozumiem, że jak są na podobnej wysokości, to wszystkie wieże nawalają w statek obok, i te z góry, i te z dołu?” — tak, liczby w § 5.7. |
| D4 | Świat w pionie: pas ±1000 j. wokół płaszczyzny; ring i doki ścianą na całej wysokości (tranzyty zostają); okręty, wraki, skały pasa i budowle z prawdziwą wysokością (można przelecieć nad / pod). | „tak” |
| Klawisze | (propozycja sesji: R / F jak w demie) | „R naprawa, F taran, do góry Spacja, do dołu LCtrl”; potem w sesji głównej, na pytanie „Zostawić lewy Ctrl na zniżanie, czy zmienić na C?” (Ctrl + W przy ciągu zamyka kartę Chrome): „Zmień na C” — § 12. |

## 12. Klawisze pionu i rozstrzygnięcia sesji

- KLAWISZE (decyzja użytkownika 2026-12-06): w górę — Spacja, w dół — C; R (naprawa, `ship.repair`) i F (taran
  `ship.ram`, a w swoich trybach `wpn.rocketKey`, `mining.detonate`) zostają. Lewego Ctrl nie ma w pionie: trzymany
  przy ciągu dawałby Ctrl + W, a to w Chrome zamyka kartę — strona tego nie zablokuje (tylko Electron albo pełny ekran
  z Keyboard Lock API). Demo miasta lata już na Spacji / C (`KLAWISZE_LOTU` w `dema/drogi-miasta.js`).
- Skutki w `KEYBOARD_LAYOUT` (`src/input/inputActions.js`), rozstrzygnięte w sesji: pauza (`ui.pause`, dziś Spacja
  w kontekstach `game` / `pause`) → klawisz Pause; tłumik grawitacyjny (`fly.damper`, dziś C, przełącznik) → kropka
  (`Period` — wolna w kontekście gry; `Backquote` odpada, to panel łączności w `src/ui/hudSystem.js`); bieg w dół
  (`fly.gearDown`) zostaje na obu Ctrl jak dziś. Spacja zostaje potwierdzeniem w kontekstach UI, fabuły i podzielonego
  ekranu (`ui.confirm`, `story.confirm`, `split.*` — inne konteksty, bez kolizji). Główny `keydown` gry blokuje
  domyślne działanie Spacji tylko w pierwszym wciśnięciu (`if (e.repeat) return` stoi przed `preventDefault`) — przy
  Spacji trzymanej do wznoszenia blokada idzie też dla powtórzeń. Opis klawiszy w ekranie sterowania i regule
  `wejscie` — w etapie 1.
- SKRÓTY PRZEGLĄDARKI (sprawdzone 2026-12-06): Spacja i C to nie modyfikatory, więc trzymane razem z W / A / S / D / Q / E,
  R / F, cyframi i Shiftem nie uruchamiają skrótów Chrome; Ctrl + C (bieg w dół w trakcie zniżania) to tylko kopiowanie,
  Shift + Spacja (dopalacz w trakcie wznoszenia) — przewinięcie strony, zablokowane przez `preventDefault` Spacji.
  Poza tym planem zostaje ryzyko, które istnieje już dziś: bieg w dół na Ctrl stuknięty przy trzymanym W to też
  Ctrl + W (mniejsze, bo to stuknięcie, nie trzymanie) — do decyzji osobno.

Rozstrzygnięcia sesji (bez pytania, do zmiany na życzenie):

- Pion jak w demie (Bellator 140 j/s², 280 j/s, gaszenie 240 j/s²), inne klasy w proporcji do ciągu bocznego.
- Przeniesienie wież Bellatora (D3) — § 5.7.
- Tarcza w grze to walec (obrys 2D × pas kadłuba ± 40 j.), czasza w obrazie dostaje dół.
- Węzeł = cały słup (bez warstw góra / dół); mapa ran w rzucie z góry.
- Ruch v2 lata na z = 0; sceny fabuły i dokowanie — z = 0; warp i hipercruise trzymają `z`.
- Etap 1 tylko dla gracza 1; NPC wchodzą w pion w etapie 4 (do tego czasu stoją na z = 0, ale celują w `z`).

## 13. Ryzyka

- Kamera pochylona: wysokość i odległość „w górę kadru” są do siebie podobne — bez linii pionu w HUD gracz nie odróżni
  okrętu wyżej od okrętu dalej (dlatego linie pionu w etapie 1).
- Martwe strefy zmienią walkę: pod wrogiem z bliska jest bezpiecznie, dopóki nie ma dolnych wież (etap 3) i AI w pionie
  (etap 4) — między etapami 1 i 4 gracz ma przewagę nad NPC.
- Wysokie nadbudówki zasłaniają wieżom górnym strzał w poprzek pokładu (Bellator: do +28° przy rufowych Heliosach — te
  idą na spód, § 5.7; Tempest 07–10 +4…+9° — też na spód). Reszta kadłubów — tablice narzędzia pokażą, które gniazda
  przenieść; w grze widać to w HUD-zie („POZA KĄTEM”).
- `index.html` dzielony z innymi sesjami: etapy 1–2 dotykają dużych bloków (pociski, `physicsStep`) — praca w drzewie
  roboczym i scalanie przy cichym `main`.
- Testy bit w bit i złote stany silnika belek wymagają, żeby przy z = 0 żaden nowy test nie zmieniał kolejności działań
  (flaga pary, pas zawierający 0).
