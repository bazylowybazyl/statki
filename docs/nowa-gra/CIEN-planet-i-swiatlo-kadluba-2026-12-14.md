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

## Runda 2 (2026-12-14, po ocenie sesji prowadzącej: cień przyjęty, kadłub „dalej płaska glina”)

### Światła własne w cieniu (`swiatlaWlasne.js`)
- Lampy z obiektów emisyjnych modelu (`lampyModelu`, 48 najmocniejszych): Atlas 36 okien + 12 `lampaBiala` (obiekty okien
  to pasy do ~160 j.), Bellator 12 / 17 / 10 / 9 (okno / biała / czerwona / zielona), frachtowiec 13 / 24 / 9 / 2, Iron Skull
  12 białych + 5 nawigacyjnych (~3 j.). W biegu 24 na okręt, do 8 okrętów.
- Próg: lampy dostaje okręt z widocznością w środku < 0,5 (lustro CPU), materiał czyta siatkę przy luminancji < 0,45, jasność
  × (1 − smoothstep(0,2; 0,45)). Półcień wokół progu (×10): widoczność 0,544 — 0 okrętów / 0 lamp, 0,449 — 1 / 24, 0,361 — 1 / 24;
  zrzuty trzech położeń bez skoku jasności (`32-swiatla-polcien-trzy-maly.png`).
- Strojenie: moc 1,6 → 3, zasięg 3,5 → 4 × rozmiar (≥ 18 j., ≤ 0,08 długości kadłuba). W umbrze z bliska plamy przy
  lampach i chłodne pasy przy oknach, sylwetka ciemna; ze średniej odległości słabo widać.

### Faza krawędzi (`fazaKrawedzi.js`)
- Twarde wypukłe krawędzie (sąsiad po pozycji, próg 28°) i brzegi płyt; geometria płyt bez indeksu.

| model | trójkąty | narożniki | krawędzie twarde | brzegi | wklęsłe | CPU przy budowie |
|---|---|---|---|---|---|---|
| Atlas | 88 124 | 264 372 | 151 391 | 97 990 | 1 579 | 0,18 s |
| Bellator | 508 494 | 1 525 482 | 633 476 | 474 062 | 17 487 | 1,6 s |
| frachtowiec | 164 236 | 492 708 | 267 412 | 212 963 | 117 | 0,46 s |
| Iron Skull | 522 689 | 1 568 067 | 1 046 849 | 437 035 | 4 321 | 1,4 s |

  Pamięć geometrii (atrybuty 44 B + faza 8 B na narożnik): Atlas ~14 MB, Bellator ~80 MB, Iron Skull ~82 MB (z indeksem
  było ~9 / ~41 / ~57 MB). Brzegów jest dużo, bo naprawa trójkątów (`naprawTrojkaty`) rozcina płyty — szwy płyt na płaskich
  powierzchniach też dostają linię (miejscami przerywaną przy T-złączach).
- Szerokość pasa: max(0,9 j., 2 px) ≤ 3 j.; węższy niż ~1 px gaśnie. Z bliska wyraźne linie odblasku na krawędziach
  i grzbietach (rozjaśnione „przetarcia”), ze średniej odległości słabo, z daleka niewidoczne.

### Kierunek światła Słońca (przełącznik)
- 49° (jak dawniej): pokłady jasne, burty w półmroku; 30°: dłuższe cienie, więcej światła na burtach zwróconych ku Słońcu;
  0° (prawdziwy kierunek): pokłady prawie ciemne, światło tylko z boku — w kamerze zablokowanej okręt czyta się słabo.

### Poświata planety × 8
- Przy 1,6 R po dziennej stronie Ziemi burta zwrócona ku Ziemi (od Słońca) wyraźnie chłodno doświetlona (`35-poswiata-blisko-para`);
  przy × 5 i niżej prawie niewidoczna — fizycznie ~3% Słońca (albedo × (R / d)² × faza).

### Koszt GPU (scena `kadlub --swKoszt 1 --swTylkoKoszt 1 --swRundy 10 --rozm 5120x1440`, tylko nowe próbki zegara GPU)

| wariant | Q1 | mediana | Q3 | próbek |
|---|---|---|---|---|
| dawny | 3,80 | 4,11 | 5,90 | 37 |
| nowy (cień, poświata, faza) | 3,89 | 4,05 | 5,46 | 37 |
| nowy bez cienia ciał | 3,42 | 3,98 | 5,62 | 39 |
| nowy bez poświaty | 3,82 | 4,14 | 5,72 | 40 |
| nowy bez fazy | 3,98 | 4,85 | 6,16 | 40 |

  Różnice median w szumie (inne sesje mierzyły równolegle — kolejka Chrome 2/2; rozstęp kwartylowy ~2 ms); koszt cienia ciał
  ≤ ~0,1 ms, fazy i poświaty nie da się odróżnić od szumu. Pierwszy pomiar tej rundy (stałe odczyty `gpuFrameMs` bez nowej
  próbki — mediany ~29 ms) był błędny i został odrzucony.

## Runda 3 (2026-12-14) — poprawki przed scaleniem i uwagi przeglądu kodu

### Faza
- Tylko prawdziwe grzbiety: krawędź bez sąsiada (szew, cięcie naprawy, T-złącze) bez fazy. Krawędzie twarde: Atlas
  151 391 → 53 401, Bellator 633 476 → 159 414, frachtowiec 267 412 → 54 449.
- Czas (wątek strony / worker):

| model | runda 2 (wątek strony) | runda 3 wątek strony | worker | wierzchołki: źródło → z fazą | trójkąty z fazą |
|---|---|---|---|---|---|
| Atlas | 184 ms | 4 ms | 47 ms | 175 733 → 264 002 | 29 423 / 88 124 |
| Bellator | 1 635 ms | 17 ms | 350 ms | 767 060 → 1 138 931 | 123 957 / 508 494 |
| frachtowiec | 463 ms | 7 ms | 150 ms | 297 777 → 382 689 | 28 304 / 164 236 |
| Iron Skull | 1 405 ms | 22 ms | 317 ms | 1 142 571 → 1 998 336 | 285 255 / 522 689 |

  Razem wątek strony ~50 ms (cel ≤ 600 ms). Podmiana geometrii po wyniku workera: 1–4 ms. Pierwszy okręt NOWEGO modelu
  w biegu — w grze wszystkie modele są od startu (kukły), więc F6 nie buduje geometrii.
- Szerokość minimalna 2 px / 3 px: w kamerze zablokowanej (domyślny i średni zoom) obrazy identyczne — szerokość tnie
  `fazaMax` 3 j. (piksel ~1,5–3 j.); zostaje 2 px.

### Światła własne, emisja, połysk
- Światła własne: moc 3 → 6, zasięg 4 → 5,2 × rozmiar (≥ 23 j.). Ze średniej odległości kadłub w umbrze czyta się lekko
  z plam, sylwetka ciemna.
- Emisja lamp i okien w pełnym słońcu × 0,4 (płynnie do × 1 w umbrze), żar bez zmian.
- Biała plama przy 30°: połysk Słońca na dużej płaskiej płycie dziobu. Sufit przyrostu połysku Słońca 0,55 na płycie,
  1,5 na pasie fazy (6 dawało plamy bloomu na okrągłych podstawach); piksele > 245 w wycinku dziobu 198 → 2. Diagnoza
  jasnych plam w kadrze poświaty: przy sufitach połysku 0 plamy znikają — to połysk Słońca na pasie fazy, nie emisja.

### Uwagi przeglądu kodu (stan `ebe42358`)
1. Terminator: bez cięcia strony dziennej, pierścień powietrza w powłoce bez „clamp → 90°” (ciągły), własna kula tylko
   dla powierzchni ciał (`sunVisibility({ wlasnaKula })`); test ciągłości (Merkury ×1 i Ziemia ×10 w powietrzu) i okręt
   0,5% R nad nocną stroną = 0. Pary cień wył. / wł. (wył. = obraz `main` w perspektywie): Ziemia z ringiem przy
   terminatorze, ring w dzień i w nocy, noc planety, Księżyc — różnice 0,2–0,6% pikseli (napisy HUD, gwiazdy), bez szwu,
   noc i pas zachodu bez zmian.
2. Łuna otoczenia: y = elewacja − 49° (three obraca kierunek odczytu) — test z konwencją `PMREMNode`.
3. Dema: `nowyWyglad` w konstruktorze `SwiatOkretow3D` (domyślnie wył.); dema bez haka, fazy, kroku świateł i cienia ciał
   (Core3D liczy cień tylko w trybie gry). `warp-lejek-demo --tryby start` main / gałąź: kadłub taki sam (różnice pikseli
   to smugi skoku — kadr ruchomy).
4. Soczewka warpa: tarcze z osią ≠ środek pomijane w cieniu 3D.
5. Koszt: wyjście dla pustego miejsca (gałąź jednolita), tani test cosinusa przed `atan` / `acos`, jedna zmienna widoczności
   na shader wież, odsiew na CPU (`zasiegKadru` 60 tys. j.).
6. Faza: hasz liczbowy, tylko trójkąty z twardą krawędzią poza indeksem, worker.
7. Szerszy zasięg: planeta, chmury, poświata, księżyce, małe ciała — wariant powierzchni; ring i budowle liczą każde ciało.
8. Testy: wybór ciał, ciągłość, łuna, krok świateł własnych, faza (płyta dwustronna, wachlarz), demo bez nowego wyglądu;
   `gra-zrzuty` sprawdza `trybCieniCial3D().przedTrybem === 0`.
