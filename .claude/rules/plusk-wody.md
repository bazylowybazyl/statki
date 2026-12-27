---
paths:
  - "src/3d/plusk/**"
  - "src/gra/planeta21/pluski.js"
  - "src/okrety-szkielet/walka/wodaPlanety.js"
  - "scripts/webgpu/plusk-gra.mjs"
  - "tests/plusk*.test.mjs"
---

# Nowa gra: plusk i drobne fale na wodzie

> Reguła obszaru. Zasady przekrojowe: `AGENTS.md`. Tafla, fale morza i teren: `planeta-seamless`; lot, wodowanie i wrak:
> `naped-gry`; pociski: `walka-3d`. Decyzja użytkownika 2026-12-22: „efekty ‘szkla’ swietnie pasuja jako efekty wody — strzelanie
> w wode/morza/oceany/rzeki o jeszcze jakby statek wpadl w wode”. Wzór kształtu: `dema/tarcza-wyglad/szklo/` (demo tarczy, zostaje).

## Co gracz ma

- Pocisk, rakieta albo wiązka w morze, jezioro lub rzekę planety z lotem do gruntu (Planeta 21, Mars, Ziemia): lej, korona,
  słup, krople, mgiełka, pierścienie fal i płat piany. Wielkość rośnie z obrażeniami karty (`wymiaryBroni`).
- STRZAŁ ZE SKOSA (użytkownik 2026-12-22: „jak trafie ze skosa to co wtedy nie wygina sie w »skos«?” → „Zrób pochylenie”): słup wygina się
  w łuk z biegiem pocisku, korona jest wysoka z przodu i niska z tyłu, lej z pianą wydłuża się w bruzdę. Prosto z góry — jak było.
- Okręt gracza: każda stacja stępki, która przechodzi przez lustro, odrzuca wodę na bok w skali prędkości — wodowanie,
  ślizg i katastrofa tą samą drogą. Przy rozbiciu dochodzi wielki plusk w punkcie pierwszego styku.
- Nad planetą kursor celuje w ląd albo wodę pod sobą (`celNaGruncie` w `planeta21/modul.js`), nie w płaszczyznę gry.
- F2 „Okręt wpada do wody” (`pluskOkretu`, na żywo): Nowy / Nowy razem z dawnym / Dawny. TYMCZASOWY: czeka na wybór użytkownika.
  „Nowy” wyłącza dawne obłoczki i wał piany z uderzenia kadłuba w wodę (`strugi.ustawienia.bezWody`); strugi dysz, dym
  i wszystko na lądzie zostają. Strzały mają nowy rozbryzg zawsze.
- F2 „Drobne fale na wodzie” (`faleWody`, na żywo, domyślnie „Symulacja GPU”) włącza fale od ostrzału, oderwanych płyt
  i podmuchów dysz. TYMCZASOWY do oceny widoczności i kosztu fal przez użytkownika. Duże fale, leje i piana pluska zostają w obu trybach.

## Rdzeń (`walka/wodaPlanety.js`)

- `WodaPlanety.odcinek` — odcinek kroku pocisku przecina lustro z góry → pocisk ginie, zdarzenie `ZD_WODA` (12 liczb: punkt, kierunek,
  prędkość, broń, rodzaj, strzelec, siła, poziom lustra). Okręt i maszyna PRZED wodą obrywają jak dotąd (odcinek jest
  skrócony), za nią nie. Zapalnik rakiety nad wodą też ją wzbija (siła < 1, `_wybuchNadWoda`). Wiązki: `promien`.
- Próbka terenu to kilkanaście oktaw szumu. Pocisk pyta o nią dopiero po czasie `kiedy[i]` (prześwit / najszybsze możliwe
  zbliżanie), daleko od planety wystarcza odległość od kuli, bez planety nic się nie dzieje. Nowy sposób usuwania pocisków
  z puli → `woda.przenies(i, j)`.
- SUCHY LĄD: ta sama droga zna miejsce trafienia (`_przeciecie`, `powierzchnia`), ale trafienie w ląd nie jest wdrożone — pocisk
  leci dalej pod ziemią i dopóki nie wyjdzie nad grunt, wody pod spodem nie trafia.
- Migawka: `woda` w pakiecie walki tylko, gdy zdarzenia są; na stronie `walka.zd.woda` / `nWody`.
- `OdlamkiWWodzie` sprawdza tor oderwanych płyt wszystkich okrętów grupami przy 15 Hz, przed korektą toru w `krokPlytWraku`.
  Przy wejściu z góry wysyła `odlamkiWody` w migawce walki (trzy współrzędne świata, rozmiar, prędkość, do 32 na krok).
  Płyta zachowuje własną fizykę. Składanie nowej prostej lotu zeruje termin kolejnej próbki terenu (`wodaOd`).

## Krótkie fale GPU

- `zmarszczki.js` dzieli między planety parę tekstur RGBA16F (24 MiB). W każdej jest sześć pól po 512 × 512 próbek co 1,25 m.
  Środek i osie są stałe w ramie planety. Przesunięcie pod oko liczy się w double. Zmiana planety i F9 czyszczą stan.
- `pluski.js` przekazuje trafienia i odłamki raz na pakiet. `strugi.js` daje punkty nacisku dysz dolnych i głównych gracza
  na wodzie. Ciąg działa w kroku fal, także gdy przebiegów jest kilka na klatkę. Impulsy blisko siebie dzielą pole, do 16 na krok i pole.
  Nowe trafienie ma pierwszeństwo przed polem zajętym przez samą dyszę. Nadmiar zlicza `pominiete`.
- `zmarszczkiTSL.js` liczy tłumione równanie falowe w dwóch podkrokach na 1/60 s czasu gry, wyłącznie w czynnych polach.
  Krawędzie pochłaniają falę. Po 9 s bez źródeł pole zasypia. Maska wody ogranicza widoczną deformację przy brzegu.
  Odbicie od brzegu i wypór liczy duże pole rdzenia (`grunt-i-woda`). Drobne fale działają tylko na obraz.
- `zPluskiem` składa wierzchołek i nachylenie fal z pola fizyki, leja i drobnych fal GPU. Zawsze zachowaj `baza.fale`.
  Grzbiety i piana czytają próbkę nachylenia zapamiętaną przy budowie grafu dla tego samego węzła pozycji.

## Obraz (`src/3d/plusk/`)

- `plusk.js` — pula miejsc w ramie PLANETY (podwójna precyzja), co klatkę do osi terenu pod okiem. Duże miejsca (promień
  leja ≥ `PROG_DUZEGO`) od początku bufora, drobne od końca: te same grafy, dwie gęstości siatki. Trafienia obok siebie w 0,14 s
  łączą się w jedno większe (sufit 1,55 × największe); `osobno: true` wyłącza łączenie.
- `bryly.js` — kurtyna, słup, krople, mgiełka ze WZORU, bez stanu na karcie. Punkt kurtyny to porcja wody wyrzucona w chwili s;
  dalej leci swobodnie z oporem, więc korona rośnie, rozchyla się i opada bez żadnych krzywych czasu. Słup to ta sama
  kurtyna, wąska i stroma (rura z deklem wyglądała jak słoik). Szum jest przyczepiony do porcji (kąt, chwila wyrzutu).
  Ściana dalsza, słup i bliższa to osobne instancje — kolejność bez sortowania trójkątów.
- Skos: `zeSkosu(sinus kąta od pionu)` w `pluski.js` daje trzy liczby — `k*` (nierówność korony), `p*` (przechył: droga w bok na metr
  w górę przy wyrzucie słupa; korona, krople i pył biorą z niego część) i `o*` (bruzda, środek pół długości przed miejscem wejścia).
  Przechył działa na PORCJĘ wody, nie na gotowy słup, dlatego łuk wychodzi sam. Przód korony jest po skosie rozciągnięty i bez
  pomocy gniecie się w ostre płaty jak papier, dlatego rwie się szybciej (`skos`, `przod`). Burty i katastrofa mają przechył 0. Cień słupa na
  wodzie przechyłu nie zna.
- `tafla.js` — lej, pierścienie i piana w MATERIALE TERENU przez hak `ladowisko` sceny (`zPluskiem` nakłada się na
  `przyGruncie`): wychylenie w wierzchołku (też w głębi), `fale` — nachylenie w pikselu dodane do fal morza, `barwa` — piana i cień
  słupa. Dlatego nie ma szwu. Pierścienie: faza g·t²/(4d) głębokiej wody. Maska wody ta sama co w `przyGruncie`.
- LEJE się nie sumują (`profil`: najgłębszy dół i najwyższy wał, sumują się tylko fale). Salwa zostawia kilka lejów w jednym miejscu;
  zsumowane wały stały ścianą 60 m i ucinały słup równą poziomą kreską. Wał jest nierówny (`nierownyObrys` — ten sam obrys co
  podstawa korony): równy pierścień oglądany z boku też jest kreską.
- Podstawa słupa wychodzi z dna leja (`glebiaLeja`, wspólna z taflą) i rozpływa się poszarpana, zanim zasłoni ją bliższy wał; ostatnie
  porcje wody ledwo wychodzą nad taflę, więc gasnący słup nie odrywa się równym dołem.
- Ciążenie planety × `TEMPO` (przy 1 słup 300 m wznosi się 8 s i salwa rozmazuje się w jedną chmurę).
- Barwa: `profil.woda` planety albo woda Planety 21; słodka woda i płycizna (mniejszy, mętny plusk) — z próbki terenu w `pluski.js`.
- Skala: powyżej ~100 m (`wielki`) woda jest biała i szybko rozpada się w pył — przezroczysty płat tej wielkości wygląda jak lód.
  WODA SPOD KADŁUBA (`ogrom`: leje od ~110 m, ściany burt od ~45 m, tylko pluski z oporem > 0,5, czyli nigdy strzały) idzie dalej: krótkie smugi zamiast długich, brzeg i stopa
  rozpływają się, a wiek liczy się od lotu własnej porcji, więc opadająca woda jest już mgłą. Bez tego płaty setek metrów
  wyglądały jak kra, a z bliska jak uczesane włosy.
  Szum w WIERZCHOŁKU musi być rzadszy niż siatka (gęstszy dał ostre kryształy); drobny szczegół tylko w pikselu.
- Piana w tafli: szum od MIEJSCA uderzenia (`s`), nie od odległości do odcinka burty (`q`) — inaczej wzór powtarza się wzdłuż
  śladu i z daleka robi morę; ziarno drobniejsze od piksela gaśnie (`oko`).
- Koszt (Planeta 21, 1600 × 900, 2026-12-22): strzały do 0,1 ms GPU, salwa 45 rakiet ~0,4, katastrofa ~0,4–0,45; CPU do 25 µs, spoczynek 0.
- Prędkość z wysokości i oporu powietrza liczy `rzut` na CPU: gwałtowny start, długie opadanie.
- Mgiełka gaśnie przy lustrze (`nadWoda`); bez tego obłok kończył się na wodzie równą kreską.

## Czego nie ma

- Trafienie w suchy ląd (droga gotowa, wyżej), Hexlance i Gungnir w wodę, bomby A / P nad wodą,
  dźwięk plusku, okręty inne niż Atlas (tylko on ląduje).

## Jak sprawdzić

- `node scripts/webgpu/plusk-gra.mjs --sceny lekka,wodowanie,rozbicie --kadry blisko --fale` sprawdza trzy źródła i zapisuje też
  ten sam kadr bez krótkich fal. Liczniki daje `__gra.planeta21.fale()`, sam obraz przełącza `.pokazFale(wl)`.
- `node scripts/webgpu/plusk-gra.mjs --sceny dysze --fale --kosztFal` porównuje zawis w obu trybach F2. W raporcie
  `kosztFal` podaje liczbę próbek i medianę czasu całej klatki GPU w ms dla każdego trybu.
- `--rzeka --sceny lekka,dysze --fale` przenosi próby po pomiarze nurtu na oś tej samej rzeki.
  Dodaj `--tryb marsRzeka` dla startu nad rzeką z F2 w dużym układzie. Szczegóły w regule `planeta-seamless`.
- `node scripts/webgpu/plusk-gra.mjs [--tryb orbita|mars|ziemia] [--miejsce morze|jezioro] [--sceny …] [--wys m --odl m] [--bok 1] [--koszt] [--dawny]` — prawdziwa gra,
  serie zrzutów w stałych chwilach po trafieniu; `--wys` i `--odl` dają kąt strzału, `--bok 1` kamerę z boku toru. Hak: `__gra.planeta21.plusk()`, `.punkt(dx, dy)`, `.pokazPlusk(false)`,
  `.pokazPlusk(true, false)` — bez śladu w tafli. `--rozbior` robi taki drugi zrzut każdej chwili: widać, czy krawędź daje lej, czy woda w powietrzu.
- `node --test tests/pluskWody.test.mjs tests/pluskObraz.test.mjs` — rdzeń, migawka, grafy bez karty, pula.
- Zmiana `dema/planeta-seamless/planeta.js` → `node scripts/webgpu/wgsl-planety.mjs --wzor <katalog>` (dema bez haka `fale` mają ten sam kod).
