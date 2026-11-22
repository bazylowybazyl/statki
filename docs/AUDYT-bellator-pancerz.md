# Bellator w kreatorze a sprite gry — skąd wrażenie „modułowego” pancerza (2026-11-22)

Zadanie użytkownika (2026-11-22): „spójrz na belaltora z kreatora i porównaj go ze spritem obecnym w grze. ten z kreatora
też ma zbyt modułowy pancerz.” Wzór czystego stylu TN — sprite Bellatora (decyzja 2026-10-14).

Narzędzie: `node scripts/webgpu/kreator-bellator-pancerz.mjs --etykieta przed|po [--rev <commit>]` — zrzuty
z kompozytora (demo, headless) w skali i kadrze sprite'a, ten sam pomiar na obu obrazach, plansze z podpisami
(`.tmp/kreator/bellator-pancerz/plansza-{caly,rufa,dziob,caly-klasy}.png`); `--tylko-pomiar` — ponowny pomiar zrzutów
z dysku bez GPU. Opis miar — nagłówek skryptu.

## Liczby (kadr „caly”, natywna skala sprite'a, ~1,86 px/j.)

| miara | sprite | kreator przed |
|---|---|---|
| płyty rozdzielone ciemnym (≥ 30 j²) | 43 | 49 |
| **5 największych płyt — udział kadłuba** | **71,1 %** | **36,5 %** |
| przejścia na 100 j. drogi: szwy (szarawe, ≤ 3 j.) | 2,51 | 1,99 |
| szpary (ciemne, ≤ 3 j.) | 1,44 | 1,22 |
| **rowy (ciemne, 3–12 j.)** | **0,94** | **1,28** |
| otwarte (> 12 j.: maszynownia, prześwit) | 0,56 | 0,35 |
| szerokość ciemnej przerwy (mediana / p90) | 2,2 / 8,1 j. | 3,2 / 8,6 j. |
| ciemne piksele kadłuba | 25,0 % | 30,6 % |

Sprite ma WIĘCEJ linii podziału niż kreator, ale cienkie, szarawe i urwane — płyty łączą się w kilka wielkich
płaszczyzn (5 płyt = 71 % kadłuba). Kreator ma mniej linii, za to każda płyta jest obwiedziona zamkniętą, ciemną
ramką 3–5 j. (plansza klas: pomarańczowe obwódki dookoła każdej płyty) — oko widzi mozaikę.

## Przyczyny (nazwane)

1. **Szew klocków wygląda jak rów.** Styk dwóch klocków (`TN_SEAM` 4 jd = 1,5 j.) to zejście płyty do ramy: ściana
   + faza z obu stron (`HD_LOOK.bevel[1]` 2,0 × `design.bevel` 1,9 = 3,8 jd na stronę) — ciemne pasmo ~12 jd ≈ 4,4 j.,
   tak samo jak rów maszynowni. Na spricie szew między płytami jednego pokładu to linia 1–2 px bez zejścia.
2. **Płyta dzielona tam, gdzie sprite ma jedną:** pas burty (3 klocki + szyna), wieża rufowa (3 płyty), rufa
   (płyta nad rufą / skrzynia / przy osi), dziób (klin osobno od bloku dziobu i od płyty z napisem), płyty przy
   kanale osi (2) — 31 brył płyt poziomu 1 i 12 poziomu 2 po rozwinięciu (21 klocków pancerza na burtę).
3. **Ozdobny brzeg powtarzany na każdej płycie** (kompozytor, liczony od krawędzi płyty): faza + poduszka
   (`cushW` 9 jd, `cushH` 2,2), linia przy krawędzi (`inset` 5 jd od brzegu, płyty głębsze niż ~13–16 jd), gruba
   płyta (stopień `slab` 1,6 jd na tej linii) i rząd nitów (`rivetLine` 3,6 jd, co 11 jd) — oraz ukośne światło faz
   w rogach. Na 43 bryłach to 43 ramki; sprite ma fazę na zmianie poziomu i linię przy krawędzi tylko na kilku płytach.
4. **Rowy w miejscach, gdzie sprite ma płytę albo sam szew:** pionowe rowy przy sekcji pierścienia i za płetwą rampy
   (kreator: pełne rowy ramy; sprite: płyta z rurami tylko w prześwicie pod sponsonem), styk płyty dziobu z pasem
   burty (kreator: rów pod skosem; sprite: szew).
5. Siatka paneli z automatu (`panels` 0,4) dokłada losowe szwy na dużych płytach — sprite ma tam długie,
   rzadkie linie (to zostaje: rytm paneli sprite'a jest gęstszy, 2,5 szwu na 100 j.).

## Plan przeróbki (element 2)

- Klocki stykające się na spricie → `gap: 0` (płyty scalają się sumą wielokątów), podział rysowany ROWKAMI projektu
  (`grooves` — narzędzie R edytora gracza; rowek to szew bez zejścia do ramy, płyta przy nim ma tylko łagodną
  poduszkę, bez linii przy krawędzi i nitów od krawędzi).
- Rowy ramy tylko tam, gdzie sprite pokazuje wnętrze: maszynownia za wieżą, prześwit pod sponsonem, kanał osi,
  korytarz z rurami wzdłuż pasa burty; sieć systemów (`pipeNetworkCheck` = 0) i gniazda bez zmian.
- Skorupa (`shell`) — do sprawdzenia jednym zrzutem obok: rytmy skorupy (obwódka, pasy, żebra) to inny język niż
  sprite (sprite: płyty na styk z szwami, nie wpusty wzdłuż obrysu), więc pierwszy wybór to klocki ze szwami.
