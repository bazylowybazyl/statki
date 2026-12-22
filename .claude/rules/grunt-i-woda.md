---
paths:
  - "src/okrety-szkielet/osrodek/**"
  - "src/okrety-szkielet/wrakPlanety.js"
  - "src/3d/osrodek/**"
  - "scripts/okrety-rozbicie.mjs"
  - "scripts/webgpu/grunt-gra.mjs"
  - "tests/osrodek*.test.mjs"
  - "tests/poleWody.test.mjs"
---

# Nowa gra: grunt i woda ustępują przed kadłubem (krater, bruzda, fale, wyrzut)

> Reguła obszaru. Zasady przekrojowe: `AGENTS.md`. Lot, podpory i lądowanie: `naped-gry`; zgniot belek i reaktor: `zniszczenia-kadluba`;
> strzały w wodę i ściany wody przy burtach: `plusk-wody`; materiał terenu: `planeta-seamless`. Zlecenie użytkownika 2026-12-22:
> „w szczególności grunt, wodę, teren — żeby reagował na statek, żeby statek mógł się wbić w teren, wlecieć w wodę z fajną i efektywną
> fizyką, ale też dobra wydajność”.

## Co gracz ma

- Okręt rozbity o planetę wbija się w ziemię: krater po nurkowaniu, kilometrowa bruzda z wałami po ślizgu. Wrak zostaje w wykopie.
- ZARYCIE, które da się przeżyć (`WBICIE` w `przyziemienie.js`: opadanie < 60 m/s, poślizg < 230 m/s, przechył < 40°): okręt ryje ziemię albo
  ślizga się po wodzie dalej pod sterami, stoi w bruździe albo pływa, R wyprowadza go z powrotem. Powyżej granic jest rozbicie.
- Woda na dużej prędkości działa jak beton: dziób się gniecie, stępka pęka, za kadłubem zostaje lej, a z niego odchodzą wielkie fale.
- Okręt zestrzelony nad planetą spada i dopiero ziemia go rozbija (`zacznijSpadek`).
- Zaryty okręt ma 35% ciągu. Rozpędzony w ziemi ponad ok. 290 m/s rozbija się, tak jak przy uderzeniu zadanym wprost.
- Ślad w terenie zostaje do F9, odlotu ze strefy planety albo zderzenia w innym miejscu. Fale i osypywanie trwają też po starcie okrętu.
- F2 „Grunt i woda przy zderzeniu” (`gruntPlanety`, na żywo): ustępują / sztywne (dawne). TYMCZASOWY: czeka na ocenę użytkownika, potem
  wariant 'sztywny' znika z kodu. W Node domyślny jest 'sztywny' (dawne testy), gra podaje 'ustepuje' (`opcjeSceny`).

## Rdzeń (`src/okrety-szkielet/osrodek/`, worker)

- JEDNO POLE 512 × 512 co 16 m (8,2 km), zakotwiczone w ramie planety przy miejscu zderzenia, wysunięte w stronę poślizgu. `poleGruntu.js`:
  odkształcenie `dz` i świeżość `slad`; `poleWody.js`: lustro `eta` i piana. Teren w próbce liczy się raz (kilkanaście oktaw szumu).
- OKNO JEDZIE za okrętem (`prowadz`, `przesun`): przesuwa się o kafle po 32 oczka, zanim kadłub dojdzie do brzegu. Poza polem nic nie trzyma
  ciała, więc odłam, który wyleci, wraca do dawnego, sztywnego styku. Każda nowa droga ruchu okrętu przy ziemi musi wołać `prowadz`.
- ZAPOWIEDŹ (`zapowiedzZderzenia` w `lotPlanetarny.js`): na 3 s przed uderzeniem pole staje w przewidzianym miejscu, a teren pod nim liczy się
  po 130 próbek na krok. Bez tego cały koszt spadał na krok uderzenia.
- `krok(dt)` woła raz scena, nie `krokWraku` ani `krokWbity`: pole żyje dłużej niż zderzenie.
- PRAWO OPORU (`osrodek.js`): na węzeł, w prawdziwych jednostkach (1 jednostka masy = 22 t). Ciśnienie czoła = nośność + 1,2 · gęstość · v²
  (`PODLOZE`: ziemia, piasek, śnieg, skała, muł). Gdy przekracza wytrzymałość kadłuba (granica zgniotu silnika belek, ok. 200 MPa), nadmiar
  prędkości gniecie węzeł, a grunt ustępuje tylko tak szybko, jak kadłub zdoła go przebić. Podział między krater i zgniot wychodzi
  z liczb, nie ma progu „katastrofy”: przy ziemi granica to ok. 300 m/s, na skale mniej.
- ZASŁANIANIE z samego pola: przednie węzły zgarniają grunt, więc te za nimi trafiają w gotowy wykop. Czoło węzła to wysokość ziemi albo
  wody PRZED nim na drodze ruchu. W pionie niesie tylko najniższy węzeł kolumny.
- OPÓR NIEJAWNY (`opor6.js`): tłumiki wszystkich węzłów sumują się w układ 6 × 6 (ruch i obrót). Nie zamieniaj na jawne siły: przy 1000 m/s
  odwracają prędkość i wrak odskakuje. Tarcie liczy się w drugim przebiegu, z prawdziwego nacisku.
- ŁAMANIE STĘPKI (`stepka.js`): siła i moment, które musi przenieść każdy z 14 przekrojów. Nośność z CAŁEGO okrętu, więc krótkie odłamy
  już nie pękają (liczona z kawałka robiła z kadłuba sieczkę). Bez tego kilometrowy wrak robił salto w jednym kawałku. Nowa siła na węzeł
  musi trafić też do `_sily`: przekrój dostaje różnicę między siłami a masą razy przyspieszenie, więc pominięta łamie kadłub sama z siebie.
- SPOCZYNEK (`stoi`) mierzy przemieszczenie przez 2 s, nie prędkość: od małej prędkości zaczyna się każde przewracanie i wrak zastygał
  na dziobie. Ciało, które stoi, nie liczy się wcale, dopóki coś go nie szarpnie albo nie powstanie krater (`wstrzas`).
- NORMALNA ze stoku naturalnego, nie z wykopu: na własnej rampie wrak odbijał się i leciał dalej.
- CIĄŻENIE wraku × 2,1 (`OSRODEK.tempo`): przy prawdziwym rufa spada z pół kilometra 10 s i wygląda jak na zwolnionym filmie.
- Wykopana ziemia: część staje wałem poza krawędzią, część spada dalej cienkim kocem, reszta to ubicie. Luźną, już usypaną, kadłub tylko
  pcha. Zbyt strome ściany osypują się do kąta stoku (`osyp`), ale nigdy poniżej naturalnego stoku: przy gryzie Ziemi przelewało to setki
  kilometrów. Wybuch reaktora przy ziemi dokłada krater.
- WODA: wypór i opór na węzeł, uderzenie o lustro 1,35 · ρ · v², czoło 0,8 · ρ · v². Szybkie wejście trzyma jamę otwartą, dalsze węzły lecą w niej
  w powietrzu. Zalewanie rozbitego kadłuba trwa 46 s od wejścia do wody, żywy jest szczelny. Lustro rusza tylko kadłub przy powierzchni.
- Poszycie sięga niżej niż węzły szkieletu: `poszycie(d, model)` mierzy to na okręt. Prawa nie zależą od modelu, sprawdzaj Marsa i Aquilę.
- `terenWraku.radius` i `grunt` w `przyziemienie.js` dodają `dz`, więc płyty, komora reaktora i podpory widzą wykop.
- MIGAWKA: `osrodek` w pakiecie KROKU (nie paczki), bo strona czyta go w `poKrokuFizyki` i każdy pakiet ma dojść raz. Zmienione prostokąty
  (`dz`, `eta` w 0,05 m) i zdarzenia wyrzutu (`ZD_F` = 14: punkt, normalna, kierunek poślizgu, prędkość, promień, objętość, rodzaj, ziarno).
  Nowy `nr` zeruje pole na stronie, numery są wspólne dla całej gry. Wynik rozkazu pakietu nie zabiera (`zbierzKrok(sc, 0, false)`): strona
  nie czyta go w wyniku i po F9 zostawał krater-widmo.
- Pętle węzłów podają liczby przez rejestry (`G.r`, `op.p`) i tablice, nie przez argumenty: inaczej 200–400 kB śmieci na krok.

## Jak sprawdzić

- `node --test tests/osrodekPlanety.test.mjs tests/poleWody.test.mjs tests/osrodekObraz.test.mjs tests/osrodekWyrzut.test.mjs`.
- `node scripts/okrety-rozbicie.mjs --scena nurkowanie|plasko|slizg|skos --okret supercapital-mars --rodzaj ziemia|piasek|skala|morze|plycizna --mapa` —
  sama fizyka w Node: przebieg, głębokość, objętości, rzut wykopu. `--podloze sztywny` — dawne prawo.
- `node scripts/webgpu/grunt-gra.mjs --sceny nurkowanie|plasko|bruzda|woda|wodaPlytko|sztuczny` — prawdziwa gra, serie zrzutów, `--koszt`.
