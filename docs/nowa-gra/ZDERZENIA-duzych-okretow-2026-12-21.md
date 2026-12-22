# Zderzenia dużych okrętów i rozbicie o planetę — pomiar i wariant „kruche” (2026-12-21)

Uwaga użytkownika: „silnik fizyczny sprawia, że duże statki są sztywne i ciężko je zepsuć. Bardzo fajnie niszczy się
Atlasem mniejsze statki, jednak samo niszczenie Atlasa lub Mars vs Atlas trochę kuleje” oraz „jak spadam Atlasem, to
powinienem się epicko roztrzaskać, a mam jakieś spowolnione, dziwne efekty”. Stan po zmianie opisują reguły
`zniszczenia-kadluba` („Zderzenia kruche”) i `gra-3d` (przełącznik); tu — liczby i przyczyny.

Narzędzia prób (sama fizyka w Node, nastawy gry: rzadki szkielet, masy z gry, wgryzanie, kukły działające, wnętrzności):
`node scripts/okrety-taran.mjs` (taran Atlasa w burtę kukły z trzymanym ciągiem i dopalaczem; `--zderzenia sztywne` —
dawne prawo) i `node scripts/okrety-rozbicie.mjs` (rozbicie o Planetę 21: nurkowanie i upadek płasko). Kadry z prawdziwej
gry robiły jednorazowe skrypty w `.tmp/zderzenia/` (poza repozytorium): Atlas w burtę Marsa w obu wariantach i nurkowanie
w Dolinę Nery — bez błędów strony, 0 pipeline'ów w klatce, krok fizyki do 40–62 ms w chwili rozpadu.

## Okręt ↔ okręt: co było

| Taran Atlasa (7 s, ciąg + dopalacz) | belki Atlasa | belki celu | części | uwagi |
|---|---|---|---|---|
| → Bellator, 150 j/s | 0% | 31% | 1 / 4 | Bellator ginie, Atlas bez draśnięcia |
| → Bellator, 400 j/s | 0% | 40% | 1 / 4 | |
| → supercapital Marsa, 150 j/s | 2,0% | 1,1% | 1 / 1 | Atlas zadziera dziób do 49° i przejeżdża NAD Marsem |
| → supercapital Marsa, 400 j/s | 2,8% | 2,0% | 1 / 1 | zadarcie 85°, przechył Marsa 104° |
| → supercapital Marsa, 1000 j/s | 3,7% | 2,3% | 1 / 1 | |

Przyczyny (obie z twardości 4 Atlasa i supercapitalu Marsa, `modele.js`):

1. **Belki nie do zerwania zgniotem.** Twardość mnożyła granicę zerwania belek (odkształcenie): gródź 0,78 × 4 × 0,6
   (`globalBreakMul`) = 187%, wręga 139%, wnętrze 101%. Belki ściskanej nie da się skrócić o więcej niż 100%, więc zgniot
   — o drugi okręt i o grunt — nie zrywał ich nigdy; pękały tylko rozciągnięte ponad 2× długość. Bellator (0,6): 28 / 21 / 15%.
2. **Granica sprężysta pary liczona z mniejszego pancerza pary** (`min(pA, pB)`, pancerz = 3 × twardość): Atlas ↔ Mars 12,
   Atlas ↔ Bellator 1,8. Para dwóch twardych okrętów wymieniała duże impulsy sztywne — odbicie, obrót, wjazd na cel.

Próby rozdzielające (Atlas → Mars, 400 j/s): sama twardość obu 1 → 13% / 8% belek, dziób w 6 częściach, bez wjazdu;
sam sufit granic belek 1 przy pełnej twardości styku → uszkodzeń więcej, ale wjazd na cel zostaje (zadarcie 40–74°).
Potrzebne oba.

## Wariant „kruche” (`ZDERZENIA_KRUCHE`: `sufitBelek` 1,25, `twardoscPary` 1)

| Taran Atlasa (7 s) | belki Atlasa | belki celu | części | wniknięcie dziobu | zadarcie |
|---|---|---|---|---|---|
| → supercapital Marsa, 150 j/s | 12,7% | 10,1% | 4 / 3 | ~730 j. (burta Marsa: 708 j.) | 1° |
| → supercapital Marsa, 400 j/s | 12,2% | 8,5% | 7 / 3 | ~700 j. | 1° |
| → Atlas, 150 j/s | 13,6% | 8,8% | 5 / 4 | ~700 j. | 2° |
| → Atlas, 400 j/s | 13,1% | 8,7% | 6 / 1 | ~680 j. | 2° |
| → Bellator, 150 j/s | 0,0% (1 belka) | 29,5% | 1 / 5 | — | 0° |
| → Bellator, 400 j/s | 0% | 42,5% | 1 / 5 | — | 0° |

Taranujący dziobem ginie (utrata nośności kadłuba: ≥ 12% belek i ~28% płyt), cel zostaje z 20–35% nośności. Krok fizyki
w zgniocie: średnio 4–5 ms, szczyt 30–60 ms (rozpady). Odpowiedź na pytanie o scenę z „Łotra 1” (okręt wepchnięty
w drugi przecina go): dawne prawo — odepchną się albo wjadą na siebie; „kruche” — dziób wchodzi w burtę na głębokość
jej szerokości i okręty zostają sczepione, pełnego przecięcia na wylot nie ma (prędkości wyrównuje wgryzanie, τ 0,33 s).

## Rozbicie o planetę: co było

Nurkowanie (dopalacz, dziób −62°, 1252 m/s) i upadek płasko (228 m/s), stan dawny:

- `rozpad` (`wrakPlanety.js`) mnożył prędkość przez 1 / (1 + pion / 174 + poślizg / 375): 1252 → **151 m/s w jednym
  kroku**, płasko 228 → 97 m/s. Okręt stawał w powietrzu (środek kadłuba 890 m nad gruntem) i osiadał 100–150 m/s.
- `uderzenieWGrunt` w tym samym kroku zrywał belki w kuli do 490 m od punktu styku (płasko: 42% belek okrętu naraz)
  i od razu odpalał wybuch reaktora — w środku kadłuba, kilkaset metrów nad ziemią.
- Grunt sam prawie nie kruszył (przyczyna 1 wyżej); po 3 s wrak stał na dziobie i sunął 40–60 m/s przez kilkanaście sekund.

## Rozbicie „kruche”

- Pęd zostaje (`ROZBICIE_KRUCHE.ped` 1), udar pierwszego styku miejscowy (do 220 m), reaktor wybucha, gdy komora dojdzie
  do gruntu, pęknie albo minie czas dolotu (najpóźniej 2,5 s), wrak orze grunt z oporem 0,3/s i może się przewracać
  (tłumienie obrotu przy gruncie 0,8/s zamiast 5,6/s).
- Nurkowanie 1252 m/s: po 0,5 s 810 m/s, po 1,0 s 431 m/s (środek kadłuba 893 → 500 m: dziobowa połowa zgnieciona),
  belki 121 → 380 → 625 → 947, części 1 → 6 → 10; wybuch reaktora po 1,48 s (belki 2000, płyty 1124 z 2148); rufowa
  sekcja (69% węzłów) robi salto 200 → 115 m/s przez ~14 s, drugie uderzenie w 15. s, spoczynek po ~30 s.
- Płasko 228 m/s: dno gniecie się 0,6 s (belki 387 → 540), wybuch po 0,97 s, koniec: 28% belek, 33% płyt, jedna bryła.
  Dawniej 46% belek od razu — skryptem, nie gruntem.
- Krok fizyki przy uderzeniu: szczyt 16–30 ms (jeden krok), potem < 4 ms.

Do oceny użytkownika (przełącznik „Zderzenia dużych okrętów”): czy rufowa sekcja po nurkowaniu nie leci za długo (duży
okręt przewraca się wolno — 1,7 km kadłuba przy 10 m/s²), czy upadek płasko ma miażdżyć więcej, czy taran okrętu tej
samej klasy ma zabijać taranującego.
