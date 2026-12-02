# Pomiar: myśliwce 3D, etap E3 — AI pilota z wysokością (2026-12-02)

Narzędzie: `node scripts/webgpu/mysliwce-zachowanie-gra.mjs --scen atak,obrona,kociol,role,powrot --czas 40`
(prawdziwa gra, tryb `off`, każdy krok fizyki każdego myśliwca; Atlas, maszyny i cele nieśmiertelne). „Przed” =
`--query mysliwcePlasko=1` (wyłącznik: lot i decyzje bit w bit jak przed E3 — strażnik `tests/fighterFlat.test.mjs`),
„po” = domyślnie (3D), „bramka 0” = 3D z `?mysliwceBramka=0` (dawna bramka ognia 2D — sam wpływ lotu w 3D),
„worker” = 3D z `renderWorker=1`. Przebiegi po kolei; „przed” 1 przy otwartym kliencie LoL, reszta bez — rozrzut dwóch
przebiegów „przed” tego samego kodu sięga 15–30% (atak 5115 / 6683 trafień), porównuj średnie. Trafienia liczy dalej
stary kod 2D (broń 3D — E4); bramka ognia 3D zmienia tylko to, KIEDY maszyna strzela.

## Liczby (trafienia — suma działek, wiązek i rakiet myśliwców strony)

| scena / strona | przed (2 przebiegi) | po (2 przebiegi) | bramka 0 | worker |
|---|---|---|---|---|
| atak / eskadry gracza na pancernik | 5115 / 6683 | 5944 / 5892 | 6488 | 5946 |
| obrona / piraci na Atlasa | 1467 / 1470 | 1029 / 1036 | 1302 | 1109 |
| kocioł / gracz | 332 / 333 | 319 / 276 | 401 | 302 |
| kocioł / piraci | 855 / 648 | 820 / 770 | 769 | 451 |
| role / kanonierki (trafienia) | 666 / 692 | 676 / 680 | 714 | 700 |
| role / torpedy odpalone / trafione | 34/20, 30/18 | 30/17, 30/19 | 30/17 | 30/19 |
| role / bomby zrzucone / na kadłub | 28/26, 31/24 | 24/20, 23/22 | 32/31 | 25/24 |
| powrót / lądowania (|z| przy lądowaniu) | 54 (0), 54 (0) | 54 (0), 54 (0) | 54 (0) | 54 (0) |

Role „po” z przebiegów `--scen role` po ostatniej zmianie bombowca (stała wysokość bombardowania przez cały nalot);
„bramka 0” i „worker” — z wcześniejszym wariantem bombowca (przelotowa w ustawieniu na osi).

## Miary 3D („po”)

- Wysokość p10 / p50 / p90: atak −472 / ~290 / 472 (podejścia z góry i co trzecie od dołu), kocioł ~−60 / 253 / 420
  (zakres walki ± 420), bombowiec 160 (zTop 70 + 90), kanonierka 200 (zTop + 130, stała), torpedowiec 0 / 130 / 291
  (zrzut ~100), powrót 0 / 293 / 363.
- Kąt nosa przy ogniu w przelocie nad okrętem: z góry −15,2° (p50; n ≈ 3800 strzałów na przebieg), spod kadłuba +15,5°.
- Kroki w pasie kadłuba nad jego obrysem (poza startem i lądowaniem): 0 we wszystkich scenach poza jednym przebiegiem
  kotła (2 kroki — obrys z HullBodies wystaje poza prostokąt z obrysu tarczy, którego używa pilot); przed: 3986 kroków
  w obronie, 721–913 w rolach. Najmniejszy prześwit nad obrysem: 35 j. (przelot, `strafeClear`), w kotle 9–43.
  Awaryjne wypchnięcia: 0. Przy suficie (|z| > 580): 0%.
- Zmiany znaku vz na minutę: atak ~36, obrona ~33 (cykl przelotu: nurkowanie, wyrównanie, wyjście, ewentualnie zejście
  pod pas), kocioł ~57 (pościg za celem, który też zmienia wysokość), torpedowiec ~24, bombowiec 2–3, kanonierka 1,4,
  powrót 5. Zawrotki na minutę: atak 14 (przed 15–17,5), kocioł 7 (przed 19–20 — mijanki w 3D nie wymagają zawrotki).
- Starty z hangaru: 54 / 54 (wznoszenie dopiero poza obrysem Atlasa), lądowania 54 / 54 przy z = 0.

## Wnioski

- Sama BRAMKA OGNIA 3D (bramka 0 → po): atak −9%, obrona −21%, kocioł gracza −26%, kocioł piratów bez zmiany (w szumie).
  Pierwsza wersja (tolerancja pionowa 0,035 rad także dla myśliwców) obcinała kocioł o 40–60% — dla celu-myśliwca
  bramka jest stożkiem 3D o kącie poziomego stożka, dla okrętu tolerancja pionowa 0,05 rad (pas to cała wysokość celu).
- Lot w 3D bez bramki (przed → bramka 0): atak bez zmiany (w szumie), obrona −11% (co trzecie podejście od dołu, krótsze
  okno ognia na płaskim Atlasie), kocioł bez zmiany.
- Role robią swoje: przeloty z nurkowaniem 15°, bomby tylko nad kadłubem (24 na 23 zrzucone nad pancerz), torpedy z wysokości
  zrzutu, kanonierki bez zmiany, lądowania 54 / 54 przy z = 0. Tryb workera — liczby jak `off`, 0 błędów strony i
  workera, 0 pipeline'ów synchronicznych (`mysliwce-obraz-gra.mjs`).
