# Grodzie Bellatora

Uruchamiaj z katalogu gry. Potrzebny jest Blender 5.2 oraz lokalny warsztat w `.tmp/blender/fizyka-wspolne/`. Przy pierwszym uruchomieniu generator kopiuje go do `.tmp/grodzie-bellator/`. Czyta siatki i pole wnętrza z kopii. Oryginał okrętu w `assets/statki-szkielet/pancernik-tn/` pozostaje wzorcem.

`nastawy.json` zawiera układ, grubość, mocowania, gęstość, prześwit i ziarno. Współrzędne są w jednostkach gry. Wiersz ma postać `[x1, y1, x2, y2, zŚrodka, szerokość, numerInstalacji, opcjonalnaRóżnicaZ]`. Numer instalacji liczy się od zera. Grupy „Pary” dodają odbicie po drugiej stronie z inną instalacją. Kolejność wyznacza numery części i opraw.

Każda grodź ma własny panel z osprzętem. `arkusze.py` wyprowadza z pola wnętrza dodatkową cienką blachę, odgina ją pod panelami, omija rezerwacje i przydziela fragmenty do najbliższego lica o zbliżonym kierunku. Domyka także brzegi cięć. Skrzydła należą do tych samych obiektów i odrywają się razem z nimi. `oczka` określają rozstaw próbek w wokselach, `cofniecie`, `rant` i `skos` regulują odległość od poszycia przy załamaniach, a `zasieg` ogranicza przydział odległych fragmentów. Przy wąskich przejściach brzegi mogą być bliżej niż 12 j. od pancerza.

Plan modułów jest w polu `rezerwacje`. Jeśli istnieje też `.tmp/wnetrze-bellator/moduly.json`, generator sprawdza zgodność obu list. `maszyny.py` tworzy jedną część na moduł lub odcinek tunelu. Wymiary walców dotyczą pełnych średnic Y i Z, `kanal` określa otwór w pierścieniach reaktora. `osprzet.py` przenosi i dopasowuje kolidujące wyposażenie w kopii GLB. Zachowuje numery obiektów oraz zewnętrzne obręcze na grzbiecie. `eksport.py` przekazuje środek nowego reaktora do pola `rdzen` w obu profilach. Generator sprawdza próbki powierzchni paneli i osprzętu względem pola wnętrza i zarezerwowanych przestrzeni. Pole aktualizuje się po zmianie źródłowego GLB lub kodu warsztatu.

```powershell
$blender = 'C:/Program Files/Blender Foundation/Blender 5.2/blender.exe'
& $blender -b --factory-startup --python-exit-code 1 -P scripts/blender/grodzie_bellator/eksport.py
& $blender -b --factory-startup --python-exit-code 1 -P scripts/blender/grodzie_bellator/pokrycie.py
node scripts/hullfall-lod-posredni.mjs bellator-grodzie
node scripts/hullfall-lod.mjs bellator-grodzie
& $blender -b --factory-startup --python-exit-code 1 -P scripts/blender/grodzie_bellator/rendery.py
& $blender -b --factory-startup --python-exit-code 1 -P scripts/blender/grodzie_bellator/rendery.py -- moduly
node --test tests/grodzieBellatora.test.mjs
node scripts/walka-kadlub.mjs 5000 --bez-grodzi
node scripts/walka-kadlub.mjs 3500 5000 6500
```

Po udanym odczycie kontrolnym `eksport.py` zapisuje wariant `pancernik-tn-grodzie`. Na końcu listy obiektów obu profili muszą stać kolejno grodzie i moduły. Każda siatka grodzi zaczyna się od ośmiokątów spodu i lica. Z tego układu korzystają lustro i wypiek LOD. LOD 0,5 upraszcza siatki z GLB. Na poziomach 1 i 2 każdy moduł zachowuje osobną bryłę z tym samym numerem części. Plik LOD 1 w katalogu modelu opisuje samą bryłę taranu. Pliki obrazu powstają w `assets/lod3d/`.

Stal korzysta z kolorów wierzchołków, rury i izolacja mają osobne parametry PBR w GLB. Oba `plyty.json` zawierają `oprawy` z nazwą obiektu, punktem tuż przed kratką i kierunkiem w układzie eksportu. `pozycjeLamp` korygują współrzędne na licu danego panelu, `bezLamp` pomija miejsca zasłonięte przez blachę. Rdzeń zwraca `d.oprawy` z liczbą `n`, indeksami `obiekt` i trójkami `punkt` oraz `kierunek` w P0. Wariant bez opraw zwraca `null`. Klosz jest ciemny. Światło dodaje gra.

`pokrycie.py` czyta gotowy GLB. Na siatce co 0,5 j. wyszukuje pierwszą widoczną powierzchnię pancerza z obu burt, od góry i od dołu. Uwzględnia klasę obiektu i dominującą oś normalnej. Pole próbki koryguje o nachylenie powierzchni. Liczy, jaką część pola osłania grodź do 30 j. w głąb wzdłuż normalnej i osobno wzdłuż osi rzutu. Obowiązują progi 80% dla burt łącznie oraz 65% osobno dla pokładu i dna. Powtarza próbę na samych blachach z generatora bez osprzętu i sprawdza prześwit przed kloszami wśród grodzi. Dla porównania można umieścić poprzedni GLB pod tą samą nazwą w `.tmp/grodzie-bellator/przed-poprawkami/`.

W `.tmp/grodzie-bellator/` powstają `grodzie.blend`, `lampy.json` i pięć renderów. Opcja `-- moduly` zapisuje w podkatalogu `moduly/` przekrój, szkielet z modułami, wyrwy i detale. Wyrwy na renderach powstają przez zdjęcie wybranych płyt, a przy modułach także grodzi. Kolejność odrywania w symulacji sprawdza test dwóch trafień.
