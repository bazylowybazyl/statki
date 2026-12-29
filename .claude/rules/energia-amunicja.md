---
paths:
  - "src/okrety-szkielet/walka/zasoby.js"
  - "src/okrety-szkielet/walka/bronie.js"
  - "src/okrety-szkielet/walka/rakietyLot.js"
  - "src/gra/walka/smugiRakiet.js"
  - "src/gra/walka/trafieniaRakiet.js"
  - "src/data/weapons.js"
  - "scripts/dzwieki-terra-nova.py"
  - "tests/zasobyBroni.test.mjs"
---

# Nowa gra: energia z reaktora, amunicja i rakiety energetyczne

> Reguła obszaru. Walka w całości: `walka-3d`; superbronie: `superbronie-gry`; okręty Terra Novy: `supercapital-tn`.

## Decyzje użytkownika

- 2026-12-20: „trzeba będzie zrobić system energii z reaktora”.
- 2026-12-25: „Terra Nova będzie wyróżniała się mniejszą siła ognia i zasięgiem od Marsa ale będzie miała większe reaktory - po to żeby
  używać broni energetycznej no i są potrzebne energetyczne rakiety, słabsze obrażenia ale nie mają limitu amunicji”, „niebieskie
  energetyczne rakiety pociski”.

## Zasoby (`walka/zasoby.js`, `ok.walka.zasoby`)

- ENERGIA: akumulator [MJ] ładowany przez reaktor [MW], tabela `ENERGIA_MODELI`. Broń energetyczna (`isEnergy` karty) i broń w osi kadłuba
  (superbronie, Deimos, Grot) płaci `energyCost` raz za strzał: salwę luf, serię wiązki albo salwę rakiet. Zapłata schodzi na początku
  ładowania, ładowanie przerwane przed strzałem ją oddaje. Balistyka nic nie bierze.
- Wieża bez energii celuje dalej i czeka. Najdroższa czekająca broń ma pierwszeństwo (`czeka`), bo inaczej drobne lasery zjadałyby jej
  energię; laser obrony punktowej ma rezerwę 6%. Trafiony reaktor daje mniej mocy, zgaszony okręt nie ładuje.
- AMUNICJA: zwykła rakieta i torpeda ma `ammo` karty × `ZAPAS_SALW` (3) salw na wyrzutnię. Wszystko uzupełnia dok od razu po zacumowaniu.
- Rdzeń bez rozkazu liczy walkę bez zasobów (`NASTAWY_WALKI.zasoby` = false), więc testy walki ich nie widzą. Gra włącza je nastawą
  `zasoby`; przełącznik F2 „Energia i amunicja” jest tymczasowy i czeka na ocenę użytkownika.
- Strona: `walka.grupy()` ma `salwy`, `salwyMaks`, `brakEnergii`, a `walka.zasoby(id?)` całość. Wynik salwy −3 = brak amunicji albo energii,
  wynik superbroni `'energia'`.

## Charakter flot (pilnuje `tests/zasobyBroni.test.mjs`)

- Terra Nova: moc i akumulator ≥ 1,5 × okręt Marsa tej samej klasy, każda jej broń sięga bliżej niż odpowiednik u Marsa, a suma obrażeń na
  sekundę okrętu jest mniejsza. Pancernik, niszczyciel i fregata TN strzelają z kul Orbis Minor. Główna bateria pancernika
  to cztery kule Orbis L (`tn_orbis_l`). Atlas i okręty Złomiarzy (Bellator, Hasta, Custos) zachowują własne uzbrojenie.
- FABRYCZNEGO okrętu energia nie blokuje: w pojedynku schodzi do 61–77% i wraca. Ogranicza cięższą broń z doku, superbronie i okręt
  z trafionym reaktorem. Pobór uzbrojenia przy ciągłym ogniu obok mocy reaktora pokazuje ekran uzbrojenia (`poborBroni`).
- Siłę sprawdza się POJEDYNKIEM w rdzeniu, nie samą sumą obrażeń: Aquila rozbija dwa Iron Skulle w ~145 s, okręt Marsa w ~80 s. Dwie
  pułapki, które suma ukryła: impuls wiązki zadaje pełne `baseDamage` (seria 11 impulsów = 11 ×), a rakieta bez `falaWewnatrz` wybucha
  w środku kadłuba z pełną siłą, dwadzieścia razy mocniej niż Cruise. Wyjątkiem jest `torpedo_salvo`; Kerber „Olimpa” ma falę jak rakiety.
- Pilot okrętu z `kursOgnia: 'sila'` (Aquila, Augusta, Olimp) ustawia się po sile ognia, nie po liczbie luf. Bez tego Aquila walczyła bokiem
  i jedna z dwóch wielkich kul nigdy nie strzelała.

## Rakiety energetyczne

- `tn_fulmen` „Fulmen” strzela salwą 4 grotów plazmy z komór pionowych (Aquila 8, Augusta 38). Lżejszy `tn_fulmen_s` „Fulmen Minor”
  obsługuje mniejsze komory pancernika (10), niszczyciela (6) i fregaty Velox (1). Ciężki grot `tn_fulmen_t` „Fulmen Maior”
  startuje z rur torpedowych Augusty (12) i Veloxa (1). Każda karta ma `energyMissile: true` i płaci jak laser.
  Obrona punktowa może zestrzelić groty tak samo jak zwykłe rakiety.
- OBRAZ (`rodzaj: 'plazma'` w `RAKIETY`, `_grot` w `smugiRakiet.js`): bez korpusu i dymu. Z bliska (do 500 j. od oka) niebieska kropla
  ze świecącym warkoczem i dwoma poszarpanymi łukami wyładowań, od 2600 j. gruba jasna kreska w łunie, pomiędzy płynne przejście. Kreska
  z bliska była białą kapsułką, a kropla z daleka ma mniej niż piksel.
- ŚLAD zjonizowanego gazu (styl 6 smug bomb) zaczyna się 0,14 s po zapłonie, bo w pierwszym skręcie (65° na 50 j.) wstęga zaginała się
  w ostre V, i narasta od początku (`narost` w `slad`). Wyrzut z komory i trafienie też są niebieskie, także na polu tarczy. Przy wielu
  trafieniach naraz każdy błysk słabnie (`tlum` w `trafieniaRakiet.js`).
- Komory siedzą w poszyciu, więc wieży nie ma. Zbrojownia pokazuje rodzinę `tnFulmen` (`wiezeTN.js`): blok komór z dwiema otwartymi
  pokrywami i grotami w locie, z budowniczego, bez pliku GLB.
- Dźwięki robi `scripts/dzwieki-terra-nova.py` (razem z laserem Orbis).

## Sprawdzenie

- `node --test tests/zasobyBroni.test.mjs`, a w grze sceny `aquila` i `augusta` z `gra-zrzuty.mjs` (reguła `supercapital-tn`).
