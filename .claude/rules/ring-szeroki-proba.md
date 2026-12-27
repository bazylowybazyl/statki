---
paths:
  - "src/game/ringSzeroki/**"
  - "src/3d/ringSzeroki/**"
  - "src/gra/ringSzeroki/**"
  - "src/game/ringStocznia/wyspy21.js"
  - "src/gra/naped/probaRingu.js"
  - "src/okrety-szkielet/naped/trasaRingu.js"
  - "scripts/webgpu/ring-szeroki.mjs"
  - "tests/ringSzeroki*.test.mjs"
---

# Terra Nova nad Ziemią — próba kształtu

Użytkownik chce porównać w locie trzy ułożenia szerokiego ringu, z zabudową tylko miejscami. Próba dotyczy skali i widoku. Nowy ląd, góry oraz miasteczka są wyłącznie obrazem. Bez docelowej zabudowy ani zderzeń z lądem.

## Wybór w grze

W dużym układzie F2 zapisuje wybór i przeładowuje świat. Przełączniki są tymczasowe. Czekają na wybór ułożenia, całkowitej szerokości (80, 150 lub 220 km) i sposobu przylotu. Po decyzji zostaje wybrana postać ringu. Miejsce startu w słońcu lub nocy służy porównaniu oświetlenia.

- Domyślny „dzisiejszy” zachowuje plan, start, obraz i kolizje. Nie wczytuje generatora, siatek ani materiału lądu.
- Płaski rośnie ku Ziemi od zachowanego nabrzeża. Zewnętrzna krawędź leży 11,8 km od osi kanału. Siedem wysp leży od ok. −60 do +300 km względem R01. Zasięg wysp dla budynków, ruchu i cieni wyznacza wspólny warunek w `wPorcie21`. Nie ma fali, Korony, bulwaru i loggii. Wyłączony jest wypiek kolizji dawnego miasta. Kanał, doki, Palma Nova, tor i dworce zachowują własne dane.
- „Ring Ziemi — miejsce startu” ustawione na „Przylot do Terra Novy” korzysta z celu podróży. Panorama 40° zaczyna się na wysokości 1,12 szerokości. Home prowadzi do G0001. Można też wybrać przylot do bramy. F9 powtarza start.
- Obie pionowe obręcze mają góry na obu krawędziach i zamknięty spód. Stocznia, kanał, ruch i kolizje ringu są wyłączone. Start, F9 i cel podróży leżą 6 km nad nominalną powierzchnią walca. Nocny start jest po przeciwnej stronie Ziemi niż Słońce.
- „Wierzchem do Ziemi” ma ląd wewnątrz i poszycie od kosmosu. Dzienny start leży 98° od kierunku Słońca. Pion okrętu, sterów i kamery jest skierowany ku osi obręczy.
- „Miastem w stronę kosmosu” ma ląd i osady na zewnątrz, a poszycie od Ziemi. Dzienny start przy 56,11° pokazuje miasteczko i wodę przy szerokości 150 km i domyślnym ziarnie. Pion biegnie od osi obręczy, również na obu brzegach.

## Wspólny teren i lot

`wybor.js` przekazuje plan próby do orbity i danych lotu Ziemi. `horyzontRingu` działa w pasie do 60 km po obu stronach pokładu. Za jego granicą oddaje ster zwykłemu horyzontowi. `trasaRingu.js` prowadzi automat poza obrysem gór i kadłuba. Ręczny lot może przechodzić przez grunt.

`kierunekRingu` daje −1 do osi, 0 dla płaskiego pokładu i +1 na zewnątrz. Znak określa wzrost wysokości terenu i osad, kolejność wierzchołków, kierunek światła względem pokładu i pion w locie. `bazaLotuPrzyCiele` przy zewnętrznym pokładzie wyznacza pion z promienia walca, a wysokość nad planetą wciąż z promienia kuli.

`teren.js` wyprowadza z ziarna wysokość, wilgotność i wodę. Współrzędne to łuk od R01 i głębokość w poprzek obręczy. `siatka.js` zagęszcza przekroje przy oku i składa krawędzie na trójkątach rzadszej siatki. Pozycje powstają w double. Shader składa je z grubego przesunięcia względem oka i lokalnej reszty. Wszystkie ułożenia używają tego samego materiału TSL i faktury skał z `planeta-seamless/podloze.js`. Powierzchnia i bryły osad mają wspólną rozgrzewkę Core3D.

Cień Ziemi daje `sunVisibility()`, światło odbite od Ziemi daje `swiatloPlanety`. Płaski pokład bierze kierunek światła okrętów. Obie pionowe obręcze korzystają z rzeczywistej pozycji Słońca bez podnoszenia. Tarcza w grze ma niezerowy promień, stąd pas półcienia.

Materiał lądu odczytuje pył tylko w granicach `BeltMedium.U.active`. To rozmiar policzonego wycinka w kolumnach. Po każdej stronie zostają co najmniej dwie kolumny zapasu dla filtra. Rozmiar całej tekstury nie określa tego wycinka, szczególnie przy kamerze nad pionową obręczą.

## Sprawdzenie

`node scripts/webgpu/ring-szeroki.mjs` uruchamia kolejno sześć przebiegów przez kolejkę Chrome. Arkusz, ujęcia i raporty trafiają do `.tmp/ring-szeroki/`. Opcja `--home` sprawdza F9 i Home, `--pamiec` mierzy pamięć procesów Chrome. Kadr D zachowuje kąt 96° względem Słońca, więc po zewnętrznej stronie panuje tam noc. W wierszu E obie obręcze bez kanału pokazują górski brzeg (ujęcie `h`). Testy obszaru są w `tests/ringSzeroki*.test.mjs`.
