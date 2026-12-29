---
paths:
  - "src/3d/smugaWyrw/**"
  - "src/gra/wnetrznosci/smugaWyrw.js"
  - "scripts/webgpu/smuga-wyrw.mjs"
  - "tests/smugaWyrw.test.mjs"
---

# Para i dym z rozdarć kadłuba w powietrzu planety (nowa gra)

> Reguła obszaru. Zasady przekrojowe: `AGENTS.md`. Rozdarcia, reaktor, upust „Gaz”: `zniszczenia-kadluba`; dekompresja jachtu: `jacht-tn`;
> spadające wraki i ich ogień: `grunt-i-woda`, `ladowanie-okretow`. Wybór użytkownika 2026-12-27 z listy elementów RallyBench
> (`docs/fx.md` tamtego repo, kod MIT, © 2026 @matthewabides): „Smuga wychodzi z prawdziwych otworów, opływa bryłę i zostaje w powietrzu, gdy pojazd skręca”.

## Co gracz ma

- Podziurawiony okręt (gracz, NPC, wrak) nad planetą z powietrzem: ok. 3 s gwałtownej pary, potem ciemny dym przez kilkadziesiąt sekund, coraz słabszy.
- BARWA DYMU: prawie czarny, bez zmian (użytkownik 2026-12-27: „Zostaw ciemny”). Nie rozjaśniaj go przy okazji innych poprawek.
- W próżni i na ciałach bez powietrza smugi nie ma, a zapas się nie wypala: okręt podziurawiony w kosmosie zaczyna dymić dopiero w atmosferze.
- Dotychczasowy upust „Gaz” (`DamageFx`) i dekompresja jachtu działają obok, bez zmian.
- F2 „Para i dym z rozdarć” (`smugaWyrw`, na żywo, domyślnie włączone). TYMCZASOWY: czeka na ocenę użytkownika, potem wpis znika.

## Jak działa

- ŹRÓDŁA (`zrodla.js`, `src/gra/wnetrznosci/smugaWyrw.js`): zdarzenia WYRWA, OTWOR, STANOWISKO, SILNIK, PEKNIECIE (bez upadku na ziemię). Rozdarcie ma do
  10 dysz na BRZEGU dziury: najbliższe punkty blach, które się trzymają (`stan` 0), po jednej na wycinek kąta. Dysza jedzie z pozą swojej blachy.
  Brzeg liczy się od nowa, gdy coś odpadnie. Bliskie rozdarcia łączą się w jedno, okręt ma ich najwyżej `naOkret`.
- PORCJA (`smuga3D.js`): procesor zapisuje tylko narodziny, z podziałem klatki na równe chwile. Drogę liczy karta wzorem od wieku: opór, wiatr, wznoszenie, trzy
  skale wirów. Dlatego smuga zostaje w powietrzu, w skręcie robi łuk, a pauza ją zatrzymuje. Nie dokładaj pamięci toru ani symulacji.
- KADŁUB (`poleKadluba.js`): porcja, która weszłaby w bryłę, jest wypychana po polu odległości w bieżącej pozie okrętu. Pole ma być PEŁNE (między skrajnymi
  blachami w pionie i w poprzek): pole ognia ma w środku pustkę, bo blachy mają szczeliny. Liczy się raz na model w workerze, przy pierwszym dymie.
  Wrak w kawałkach nie ma już bryły, więc porcje go nie omijają.
- KSZTAŁT daje szum 3D czytany w miejscu PIKSELA, w układzie powietrza, wspólny dla wszystkich porcji. Szum przypięty do kwadu robi sznur kulek. Druga próbka ku Słońcu
  daje jasną i ciemną stronę kłębów. Skale szumu i wirów dzielą `OKRES`, więc początek pierścienia i wiatr zwija procesor w double. Drobny wzór czyta obrócony
  układ: macierz całkowita i ODWRACALNA, osobliwa rozciąga wzór w równoległe smugi.
- ŚWIATŁO: Słońce z cieniem planet (`widocznoscSlonca3D`) i niebo z wysokości Słońca. Nic własnego (reguła `swiatlo-zrodel`). Lampy, ogień i strzały dymu nie oświetlają.
- MAŁY OBRAZ: porcje mają własną scenę i cel trzy razy mniejszy od obrazu, bez wygładzania, a nakładka kładzie go na świat (krok `Core3D.addPoSwiecie`, wzór: snopy
  w `swiatla-okretow`). Wprost w celu z wygładzaniem kosztowały 4–7 ms. Nakładka wybiera teksele z głębi własnego piksela, alfy celu nie rusza (`slonce-gry`).
- WIDOCZNOŚĆ OKRĘTU: smuga ciągnie się za rufą, więc w widoku od rufy zakrywała cały okręt. Dym daleko przed okrętem gracza rzednie (`ODSLANIA`), dym przy
  kadłubie zostaje pełny.
- KOSZT trzymają: wspólny limit porcji (`zywych`), przerzedzanie z wiekiem (`ZOSTAJE`: porcja rośnie, a droga do sąsiadki nie) i `sito` przy smudze na cały ekran.
  Nowy wariant wyglądu mierz w widoku od rufy, tam jest najdrożej.

## Koszt (2026-12-27, RTX 5080, 2560 × 1440)

- Pełna gra nad Ziemią, jedno rozdarcie: +0,1 ms karty. Trzy duże rozdarcia: z boku 0,4 ms, od rufy na cały ekran 0,6 ms, tuż przy kadłubie 0,15 ms (karta
  dzielona z innymi sesjami). Strona: 0,01 ms na klatkę, 0,2 ms w najgorszej. Bez smugi zero rysunków. Pole kadłuba: ok. 0,12 s w workerze, raz na model.

## Jak sprawdzić

- `node --test tests/smugaWyrw.test.mjs`
- Sam wygląd: `node scripts/webgpu/smuga-wyrw.mjs --tryb lekki`; prawdziwa gra nad Ziemią z trafieniami, próżnią i kosztem: `--tryb gra --sceny proznia,powietrze,zakret,koszt`.
- Hak `__gra.wnetrznosci.smuga`: `stats()`, `rany()`, `dodaj(id, [x, y, z], [nx, ny, nz], r)` (rozdarcie bez szkody), `strojenie`.
