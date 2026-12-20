---
paths:
  - "src/**/walka/*.js"
  - "src/3d/weapons/dziala3D.js"
  - "src/gra/interfejs/nakladka.js"
  - "src/gra/interfejs/kokpit.js"
  - "tests/dziala3D.test.mjs"
  - "src/3d/ships3d/weapons/*.js"
  - "scripts/blender/mars/*.py"
---

# Superbronie i uzbrojenie Marsa w grze 3D

## Mars i bateria Deimos

- F2 → Okręt gracza → Mars → Zastosuj uruchamia grę na `supercapital-mars`. Domyślny jest Atlas. Przełącznik
  służy do porównania uzbrojenia obu superkapitałów do czasu wyboru docelowego sposobu zmiany okrętu.
  Panel flot (G) pozwala wybrać stronę NPC. Model bez przypisanej strony jest neutralny.
- `scripts/blender/mars/eksport_gry.py` eksportuje wariant pełny i rzadki oraz poziomy LOD 0,5 / 1 / 2.
  Wymaga warsztatu `.tmp/blender/fizyka-wspolne`. Po zmianie geometrii trzeba wygenerować cały pakiet,
  bo ponowne cięcie może zmienić numery płyt. Dwie dysze główne ARES biorą pozycje z części silników.
- 19 podstaw na kadłubie wyznacza czopy, w tym 6 na dnie. `wiezeMarsa.js` generuje LOD0 i LOD1 wież, `wieze3D.js` przełącza
  je przy 40 px z histerezą. Skala modelu 1550 / 2449,6. Każda lufa Valkyrie i Flaka ma osobny czas odrzutu.
  `Dziala3D` rysuje strzały, wiązki i trafienia w tej samej rozgrzanej partii. Wyloty naładowanych szyn
  pochodzą z ramy wieży lub ośmiu wylotów z GLB. Dane `ok.walka` na stronie są dostępne od pierwszej migawki.
- Grupa 1 ma pięć podwójnych laserów Phobos, impuls 0,09 s na przemian z dwóch emiterów, mnożnik ×2 na tarcze.
  Grupa 2 ma trzy podwójne Valkyrie, ładowanie 0,28 s w `ok.walka.ladowanie`. Grupa 3 ma cztery Hydry,
  każda strzela dwoma nosicielami. W odległości 1700 j. od celu każdy wypuszcza sześć naprowadzanych mikrorakiet.
  Rozdział to `ZD_TRAF` z rodzajem `ZD_ROZDZIAL` bez obrażeń. Oba stopnie można zestrzelić.
  Obrona punktowa ma trzy Flaki z zapalnikiem zbliżeniowym i cztery wieże lasera PD.
- 4 wybiera Deimosa. LPM ustala punkt okrętu lub świata. Stożek ±8° od osi dziobu obowiązuje w trzech wymiarach
  do końca serii, zasięg wynosi 18 tys. j. Ładowanie trwa 3 s. PPM lub 4 anuluje je bez przeładowania.
  Pierwsza para rozpoczyna 30 s przeładowania. Następne pary wychodzą co 0,30 s, każda daje odrzut.
  Utrata celu, sektora, mocowania albo zasilania przerywa serię. AI używa wskazania własnych wież.
  `walka/deimos.js` prowadzi osobny stan na każdym Marsie. `migawka.deimos` przenosi tylko zmiany.
  Każdy pocisk ma zdarzenie `mars_deimos` z indeksem wieży −1 i numerem lufy w polu 14 strzału.
  `structuralPenetration` ogranicza kanał w pojedynczym okręcie od miejsca trafienia w płytę. Valkyrie ma
  głębokość 260 j. i promień 4 j., Deimos odpowiednio 620 i 7. Energia pozostała po belkach może trafić w reaktor.
- Testy w `tests/mars*.test.mjs`, `tests/lodFloty.test.mjs`. Scena narzędziowa
  `node scripts/webgpu/gra-zrzuty.mjs --sceny mars --query okretGracza=supercapital-mars --out .tmp/mars`.

## Hexlance (4) i Gungnir (8)

- Ładowanie i wystrzał odtwarza wspólny mikser dział w `src/gra/walka/dzwiekDzial.js`. Korzysta z fazy, jej postępu i numeru strzału z fizyki. Celownik nie uruchamia dźwięku. Uderzenie w tarczę ma osobne zdarzenie, a przyrost liczby uszkodzonych belek i płyt uruchamia dźwięk przebicia lub cięcia.
- W trybie wież 4 wybiera Hexlance, 8 wybiera Gungnira. Klawisze działają też na bloku numerycznym. LPM ustala punkt,
  puszczenie LPM zatwierdza. PPM lub powtórzenie klawisza anuluje wybór i ładowanie bez zużycia strzału.
  `src/gra/walka/superbronie.js` pamięta wskazane miejsce w ramie M celu. Przesunięcie myszy w bok o ≥12 px z przewagą
  poziomu ustawia cięcie poprzeczne. Znak osi wynika z położenia kamery przy zatwierdzeniu. W obu kierunkach gestu
  wiązka biegnie od lewej ku prawej. Kliknięcie i gest pionowy prowadzą ją od dołu do góry w osi Z.
- Rozkaz `superbron(rodzaj, cel, poziom)` trafia do `src/okrety-szkielet/walka/superbronie.js`. Worker sprawdza
  zasilanie, skok, zasięg, przeładowanie i obecność celu. Obie bronie korzystają z jednego emitera na pokładzie.
  `migawka.superbron` przenosi zmiany stanu, w tym końce odcinka, postęp, ostatnie trafienie i czasy przeładowania.
- Hexlance (`hexlance_siege`) ładuje się 1,2 s na punkt okrętu lub świata. Po strzale leci bez naprowadzania,
  dziedziczy prędkość Atlasa i przecina kolejne okręty wszystkich stron wzdłuż 15 tys. j. Przeładowanie trwa 6 s.
  Krok przed `zapiszRame` w `Walka.krok` pozwala liczyć ruch względny jak dla pocisków wież.
- Gungnir (`death_ray`) jest dostępny dla gracza na Atlasie w nowej grze. Flaga `npcOnly` dotyczy starego wyposażenia.
  Ładowanie trwa 4 s, cięcie 1,1 s, przeładowanie 45 s. Zasięg środka wynosi 12 tys. j. Wiązka prowadzi cięcie długości
  720 j. przez jeden wskazany okręt. Ruch celu przesuwa środek. `odcinekCiecia` wyznacza też końce strzałki HUD.
- Trafienie przepala tarczę przez `Walka.trafTarcze`. Kapsuła odcinka w ramie M przecina całe przęsła szkieletu
  (`odcinekOdcinek`, maska zrywanych belek okrętu) i usuwa płyty ze środkiem w pasie cięcia. Dalszy rozpad oblicza
  zwykły krok fizyki. Po rozdzieleniu szkieletu przez Gungnira nowe części i kadłub dostają przeciwne impulsy
  w środkach masy. Promień pasa wynosi 38 j. dla Hexlance i 55 j. dla Gungnira.
- Sprawdzenie przez `node --test tests/superbronie.test.mjs tests/dziala3D.test.mjs` i
  `node scripts/webgpu/gra-zrzuty.mjs --sceny superbronie --tarcze wl --out .tmp/superbronie`. Stan do odczytu
  w `__gra.walka.superbron()`. Scena wysyła klawisze i ruchy myszy, wyłącza automat dział i sprawdza obie osie oraz przebicie.
