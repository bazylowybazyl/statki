# Las Planety 21 po horyzont (2026-12-21)

Zgłoszenie użytkownika: w locie nad lasem widać linię końca drzew, „drzewa powinny być widoczne po horyzont”,
„bez utraty jakości oraz wydajności”. Stan i zasady: reguła `planeta-seamless` (`dalekiLas.js`).

## Przyczyna

Obrazki buków kończą się 6,9 km od oka (znikają losowo między 0,69 a 1 zasięgu). Dalej grunt lasu miał ciemną,
płaską barwę `korona` i mgłę gruntu. Drzewa mają jasne wierzchy, cień od spodu i własną mgłę, stąd ostra granica
barwy i faktury.

## Rozwiązanie

Piksel gruntu za zasięgiem obrazków sam liczy korony (`dema/planeta-seamless/dalekiLas.js`, wpięcie w `krajobraz`
w `planeta.js`). Bez geometrii, bez siania na procesorze, bez nowych materiałów i rysunków.

## Stan i zasady

- Krata pni co 15,75 m (płat 63 m niesie 4 × 4 buki) leży w osiach wschód–północ pod kamerą. `ustawFazeLasu`
  przesuwa jej fazę o drogę kamery, więc pnie stoją w miejscu. Stan trzyma `u.dalekiLas`.
- Zagajnik 4 × 4 komórki istnieje z udziałem `gestoscLasu`, jak w `zasiej`. Łąka poniżej 5% zostaje bez koron.
- Korona to elipsoida o wymiarach z manifestu zestawu. Pojawia się tam, gdzie znika jej obrazek (0,69–1 zasięgu).
- Promień idzie kolumnami kraty po osi wiodącej, od 17,5 m nad stokiem ku gruntowi, najwyżej osiem kolumn.
  W kolumnie liczy bryłę jednego pnia z dwóch rzędów i kończy na pierwszej koronie. Barwę i światło liczy raz,
  po pętli. Resztę drogi przez las zastępuje średnia barwa z prawdopodobieństwem trafienia.
- Marsz gaśnie, gdy korona ma mniej niż 1,5–2,5 piksela albo piksel obejmuje ponad 2–5 rzędów pni. Dalej
  zostaje średnia barwa koron z plamami jasności gruntu (`faktura`).
- Maska lasu pochodzi z punktu gruntu. Skraj lasu nie zasłania polany za sobą, korony nie wystają nad grań.
- W rozdzielczości 900 linii korona na końcu zasięgu obrazków ma poniżej dwóch pikseli. Marsz prawie tam nie
  działa i koniec faktury drzew widać miękko.
- Test `tests/dalekiLas.test.mjs`: faza kraty przy locie i skoku, obecność koron w shaderze gruntu.

## Dopasowanie do obrazków

Porównanie tego samego kadru: obrazki drzew kontra same korony z piksela (obrazki ukryte warstwą), pas 3,5–4,7 km,
słońce 61° i 21° nad horyzontem, cztery strony świata. Stosunek średniej jasności liniowej korony / obrazki:

| Słońce | Kanał R | Kanał G |
|---|---|---|
| 61° | 0,95–1,04 | 0,96–1,03 |
| 21° | 0,92–1,05 | 0,93–1,05 |

Dwie poprawki, które do tego doprowadziły:

- Mgła. Obrazki gasną w stałej barwie (0,35; 0,54; 0,79), grunt w barwie nieba. Przy 6 km to 18% różnicy
  w czerwieni. Korony biorą mgłę drzew i od 0,9 do 2,5 zasięgu przechodzą w mgłę gruntu.
- Światło. Gładka elipsoida jest za jasna ze światłem i za ciemna pod światło (przy słońcu 21°: +7% i −13%). Mapy
  normalnych obrazków pasują do mieszaniny: 78% normalnych bryły i 22% odbitych względem kierunku widzenia
  (średnia składowa ku oku 0,37 zamiast 0,67 kuli, ta sama zależność od elewacji 20° / 50° / 80°).

## Wydajność

Metoda: gra w Chrome headless 5120 × 1440, pogoda włączona, pauza, kolejka karty ograniczona do 8 klatek, czas
ściany na klatkę między znacznikami ukończenia pracy karty. Stan pierwotny i nowy na przemian w jednym przebiegu
(przełącznik w uniformie na czas pomiaru), mediana z 8 par po 300 klatek. Rozrzut między przebiegami ±0,9%,
w tle pracowało narzędzie innej sesji.

| Kadr | Wysokość nad gruntem | Pierwotnie [ms] | Nowy [ms] | Różnica |
|---|---|---|---|---|
| nisko, łąki i las | 407 m okręt, oko ~650 m | 10,95 | 11,02 | +0,6% |
| nisko, gęsty las | jw. | 12,62 | 12,64 | +0,1% |
| nisko, trzeci kierunek | jw. | 11,40 | 11,48 | +0,8% |
| przy ziemi | oko ~170 m | 10,28 | 10,28 | 0,0% |

Kadry z 2, 5, 6 i 9 km mierzone przed ostatnim uproszczeniem pętli: −1,3% do +0,1%.

## Co kosztuje, a co nie

- Czas rośnie z liczbą obrotów pętli po kolumnach kraty. Warunki `If` wewnątrz obrotu go nie skracają (trzy
  próby wcześniejszego odrzucania pustych komórek: bez zmiany). Skraca go tylko wcześniejsze `Break`.
- Pętla z dwunastoma kolumnami, trzema pniami na kolumnę i składaniem wielu koron: +0,7 ms w niskim locie (7%).
  Po kolei: szukanie tylko pierwszej korony i cieniowanie raz po pętli, dwa pnie na kolumnę, osiem kolumn,
  start marszu z 17,5 m, cała ścieżka tylko dla pikseli lasu za 4,76 km.
- Blisko horyzontu pierścienie siatki gruntu mają poniżej piksela wysokości. Shader gruntu wykonuje się tam
  kilka razy na piksel i każda operacja kosztuje wielokrotnie. Marsz gaśnie więc, gdy piksel obejmuje ponad
  2–5 rzędów pni (bramka `wzdluz`). Przy bramce 1–2,4 rzędu koszt ginie w szumie pomiaru, ale w locie na
  650 m korony kończą się razem z obrazkami i koniec drzew znów widać.
- Migotanie: przesunięcie kamery o 2 m zmienia pas koron o 8% jego kontrastu, pas obrazków drzew o 23–25%.
- Dla porównania sama warstwa obrazków drzew kosztuje od 0,26 ms (łąki w kadrze) do 2,4 ms (gęsty las w kadrze).

## Odrzucone

- Dalsze obrazki drzew (trzeci poziom): sianie przez `probka` na procesorze rośnie z obwodem okna, a jeden
  obrazek na płat nie leży na stoku.
- Pominięcie cieniowania odrzuconych pikseli obrazków (`If` po `Discard`): w jednym przebiegu bez zysku.
- Wyłączanie bliskich buków poza kadrem: przy spojrzeniu ku horyzontowi z 650 m kosztują 0,07 ms, ale pewny test
  wymaga zakresu wysokości korzeni w oknie. Kula wokół okna sięga w kadr i niczego nie odcina.
