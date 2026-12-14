# Cień planet na okrętach i nowe światło kadłuba — 2026-12-14

Gałąź `claude/swiatlo-okretow`. Słowa użytkownika: „Planety — muszą rzucać ogromny cień, w którym statki są czarne
i rozświetla je własne światło”, „w grze kadłub jest blady, nie ma żadnych refleksji”; decyzja 2026-12-03: „cień planety =
czarno, hull powinien być czarny i oświetlany tylko przez światła własne”. Stan i zasady — reguła `gra-3d` („CIEŃ CIAŁ
NIEBIESKICH 3D”, „ŚWIATŁO KADŁUBA”), tu liczby i przebieg.

## Co powstało

- `src/3d/slonce/cienCial.js` — analityczna widoczność tarczy Słońca zasłanianej przez kule (pole wspólne dwóch tarcz,
  pierścień powietrza z barwą zachodu), uniformy względem oka, lustro CPU `widocznoscSloncaCpu`.
- `sunVisibility()` w trybie 3D (`ustawTrybCieniCial3D` w `start.js` po `Core3D.init`) — materiały, które ją wołają,
  dostają zaćmienie bez zmian; bez trybu WGSL bajt w bajt (test).
- `src/3d/okretySzkielet/swiatloKadluba.js` — hak modelu światła płyt i wież, mnożniki brył belek: Słońce × widoczność
  z barwą × klucz, pośrednie × wypełnienie (umbra → 0), poświata planety; nastawy w uniformach.
- `otoczenie.js` — mapa „kosmos”; `partia.js` — zróżnicowanie płyt, dwa materiały (dawny / nowy wygląd) na jednym grafie.
- Przełączniki w grze (F2): „Cień planet”, „Kadłub: nowy / dawny wygląd” (`src/gra/swiatlo/`).

## Widoczność Słońca (lustro CPU) w położeniach sceny `cienPlanety`

Atlas 2,2 R za Ziemią (R = 37 800 j.), przesuwany w bok od osi cienia (bok odchodzi od Luny — jej cień leży obok cienia
Ziemi, pierwszy przebieg trafił w niego); za Luną (R = 9 072 j.) — w stożku umbry. Wartości rgb — przepuszczalność z barwą.

| cel | Ziemia ×1: bok [j.] | widoczność, rgb | Ziemia ×10: bok [j.] | widoczność, rgb |
|---|---|---|---|---|
| 1 | 98 280 | 1,000 | 98 280 | 1,000 |
| 0,9 | 52 883 | 0,901 (0,924 / 0,897 / 0,879) | 40 790 | 0,900 (1,000 / 0,880 / 0,803) |
| 0,7 | 46 165 | 0,702 (0,735 / 0,696 / 0,671) | 39 638 | 0,679 (0,977 / 0,619 / 0,391) |
| 0,5 | 40 790 | 0,502 (0,539 / 0,495 / 0,467) | 39 062 | 0,498 (0,819 / 0,434 / 0,188) |
| 0,3 | 35 799 | 0,301 (0,338 / 0,293 / 0,265) | 38 295 | 0,283 (0,527 / 0,235 / 0,048) |
| 0,12 | 31 000 | 0,118 | 37 527 | 0,121 (0,226 / 0,100 / 0,020) |
| 0,03 | 28 121 | 0,032 | 36 951 | 0,025 |
| 0 | 0 (oś) | 0 | 0 | 0 |

Luna ×1: półcień 12 093 → 5 874 j. w bok (0,90 → 0,03), ×10: 9 513 → 8 868 j. (Słońce mniejsze kątowo — wąski półcień),
szaro (bez atmosfery). Przy ×1 Słońce ma z Ziemi 10,9° promienia kątowego — półcień szeroki (~25 tys. j.), barwa zachodu
słaba; przy ×10 (1,08°) półcień ma ~4 tys. j. i prawie cały jest „przez atmosferę” — wyraźny pomarańczowo-czerwony pas.
W umbrze kadłub czarny, świecą okna, lampy, żar (`cien10/30-cien-ziemia-7-v0.00-blisko-para-wyl-wl.png`).

## Koszt GPU (scena `kadlub --swKoszt 1 --rozm 5120x1440`, Atlas na pół kadru, mediana 12 próbek)

| wariant | ms GPU klatki |
|---|---|
| dawny wygląd (z cieniem ciał) | 9,29 |
| nowy | 9,64 |
| nowy bez cienia ciał (pętla wyłączona gałęzią jednolitą) | 10,27 |
| nowy bez poświaty planety | 9,72 |

Liczby orientacyjne: „bez cienia” wyszło drożej niż „z cieniem”, więc szum przebiegu (inna sesja mierzyła w tym samym
czasie) jest ≥ 0,6 ms — kosztu samego cienia ciał ten pomiar nie rozróżnia; nowy wobec dawnego +0,36 ms (cel ≤ +0,15 ms —
niepotwierdzony). Do powtórzenia na cichej maszynie (`--swRundy 12`).

## Strojenie wyglądu (A/B w scenie `kadlub`)

- klucz Słońca 2,2 → 1,7 → 1,4: przy 2,2 jasne płyty Atlasa (`atlasPancerzJasny`) i beż Bellatora szły w biel, przy 1,4
  jasność jak dawniej, mocniejszy kontrast od ciemnego otoczenia.
- chropowatość × 0,72 → 0,8, faktura 0,28 → 0,15, brud 0,08 → 0,05: przy pierwszych liczbach płyty wyglądały „moro”,
  a pod światło pokład dawał białą łatę odblasku.
- poświata planety × 1 → 3 → 5: fizycznie (albedo × (R/d)² × faza) przy 2 R od Ziemi to ~3% Słońca — niewidoczne;
  × 5 daje ~1:7, nadal słabo widać na ciemnych burtach.
