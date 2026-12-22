# Grunt i woda ustępują przed kadłubem — liczby i historia (2026-12-22)

Stan i zasady: reguła `.claude/rules/grunt-i-woda.md`. Tutaj pomiary i to, co po drodze nie wyszło.
Zlecenie: „w szczególności grunt, wodę, teren — żeby reagował na statek, żeby statek mógł się wbić w teren, wlecieć w wodę
z fajną i efektywną fizyką, ale też dobra wydajność”.

## Procesor: krok fizyki w workerze

Ta sama deterministyczna scena powtórzona 3–4 razy w jednym procesie Node, na krok najmniejszy czas (komputer zajęty przez inne sesje).
Jeden przebieg z mapą wykopu daje `node scripts/okrety-rozbicie.mjs`.
Budżet kroku to 16,7 ms. „Sztywny” to dawne prawo (F2 „Grunt i woda przy zderzeniu” → sztywne).

| Okręt, scena | 0–0,5 s | 0,5–2 s | 2–5 s | najdłuższy | pierwszy krok na zimno |
|---|---|---|---|---|---|
| Superkapitał Marsa, nurkowanie w ziemię | 3,7 ms | 2,2 ms | 1,8 ms | 5,8 ms | 59 ms |
| to samo, dawne prawo sztywne | 3,1 ms | 1,3 ms | 1,0 ms | 6,7 ms | 50 ms |
| Aquila, nurkowanie w ziemię | 4,5 ms | 3,1 ms | 1,9 ms | 8,6 ms | 40 ms |
| Aquila, ślizg po morzu | 0,9 ms | 1,7 ms | 2,9 ms | 6,3 ms | 35 ms |

Pierwszy krok uderzenia jest długi także w dawnym prawie: to kod liczony pierwszy raz i pękanie kadłuba, nie pole gruntu.

## Karta: klatka w trakcie zderzenia

`node scripts/webgpu/grunt-gra.mjs --sceny nurkowanie,woda --koszt` (RTX 5080, 1600 × 900, Atlas, Planeta 21; pauza, dziesiąty centyl
z 28–35 klatek). Kolumny mówią, ile klatka traci po zgaszeniu tej części.

| Scena, czas od uderzenia | cała klatka | pole gruntu i fal | wyrzut ziemi | woda w powietrzu |
|---|---|---|---|---|
| ziemia, 1,5 s | 1,75 ms | 0,04 | 0,15 | 0 |
| ziemia, 5 s | 2,28 ms | 0,06 | 0,46 | 0 |
| ziemia, 8 s | 2,30 ms | 0,08 | 0,49 | 0 |
| woda, 1,5 s | 1,46 ms | 0,04 | 0,01 | 0,12 |
| woda, 5 s | 2,02 ms | zakłócone | zakłócone | 0,49 |
| woda, 8 s | 2,08 ms | zakłócone | zakłócone | 0,57 |

- Ściany wody jako pył kosztują najwyżej ok. 0,1 ms więcej niż dawne płaty (0,29 / 0,63 ms wobec 0,27 / 0,52 ms w 3. i 8. sekundzie,
  ta sama zatrzymana klatka, 22 i 40 plusków).
- Kartę dzieliły inne sesje. Mediana pokazała raz 52 ms, w powtórce tej samej sceny najwyżej 7,5 ms, więc narzędzie liczy dziesiąty centyl.


## Co nie wyszło po drodze

- Jawne siły oporu odwracały prędkość przy 1000 m/s i wrak odskakiwał. Stąd układ niejawny 6 × 6.
- Nośność stępki liczona z odłamu robiła z kadłuba sieczkę (17 pęknięć), liczona z całego okrętu daje 4
  w nurkowaniu Marsa.
- Kurtyna ziemi jako siatka z szumem wyglądała jak podarty papier. Zastąpiły ją wydłużone kłęby.
- Blask wybuchu reaktora kończył się na ziemi i wodzie równą kreską. Rozsiew głębi i przysunięcie warstw nie pomogły, bo winny był kwad
  znacznika promieni: dół za nim był „przed wybuchem”, góra „za”. Pomogła głębia ze wspólnej płaszczyzny nad gruntem.
- Kula ognia leciała z prędkością okrętu 3 km dalej i pod ziemię. Teraz hamuje w powietrzu.
- Ściany wody setek metrów wyglądały jak kra. Drobniejszy szum rozciągnięty wzdłuż lotu dał uczesane włosy, dopiero krótkie smugi
  i wiek liczony od lotu własnej porcji zamieniły je w pył.
