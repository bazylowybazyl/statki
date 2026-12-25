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

## Runda 4 (2026-12-22) — odbicia otoczenia na płytach

DECYZJA UŻYTKOWNIKA 2026-12-22: „Mocniejsze”. Łuna × 3 jest stałą (`SWIATLO_KADLUBA.envOdb` i `envRozpr` = 3, płyty i wieże nowego
wyglądu). Przełącznik F2 i dwa pozostałe warianty wyszły z gry. Dawną siłę do porównań daje w narzędziach
`__gra.swiatlo.ustaw({ nastawy: { envOdb: 1, envRozpr: 1 } })`, obraz bez odbić: obie nastawy 0.

### Co było zepsute
- `3da2765f` (13.12, 21:10) dał płytom mapę otoczenia, a `894bf9b5` (23:14, „graf raz na rodzaj”) wprowadził kopię materiału na
  okręt przez `clone()`, który w three r183 nie przenosi `envMap`. Od tej chwili płyty niczego nie odbijały; mapę miały
  tylko wieże. Słowa użytkownika „nie ma żadnych refleksji” padły następnego dnia, a rundy 1–3 (nastawy „kosmosu”, pary
  „dawny / nowy”) powstały na płytach bez odbić. „Dawny wygląd” z F2 też był bez swojego jasnego nieba.
- Samo przepisanie pól nie wystarcza: klucz programu three nie rozróżnia map, więc oba wyglądy rysowałyby mapę tego, który
  skompilował się pierwszy (sprawdzone w Node i na karcie).

### Naprawa
- `klonZHakami` przenosi wszystkie zwykłe pola materiału; numer mapy jest w kluczu programu płyt (`osobneMapy`). Jeden graf na
  wygląd, zero budów na okręt. Okręty dodane w biegu (sześć modeli, oba wyglądy, odbicia wł. / wył.): 0 pipeline'ów w klatce.
- Numer mapy także u wież dokładał 106 budów: wpis rozgrzewki „drugi wygląd” 32 ms → 10 276 ms procesora na ekranie ładowania.
  Dlatego w tej rundzie wieże go nie dostały. Później tego samego dnia zeszły do jednej budowy na wygląd i odbijają swoje niebo
  (`LADOWANIE-wieze-2026-12-22.md`).
- Do wyboru były w F2 trzy warianty: łuna × 1, × 3 i bez odbić. „Bez” dawało obraz identyczny co do piksela z programem bez mapy
  (ta sama zatrzymana klatka, 0 pikseli różnicy).

### Ile to zmienia (1920 × 1080, pełne słońce, kamera ku Słońcu; tylko piksele zmienione o więcej niż 3 / 255)

| okręt | łuna × 3 (wybrana): zmienione piksele | średnia zmiana | największa | łuna × 1: zmienione piksele | średnia zmiana | dawny wygląd: średnia zmiana |
|---|---|---|---|---|---|---|
| Atlas | 8,8% | 11,4 | 141 | 4,4% | 5,8 | 33 |
| Bellator | 18,5% | 14,9 | 166 | 13,1% | 6,6 | 55 |
| pancernik Marsa | 14,6% | 14,8 | 214 | 8,0% | 7,4 | — |
| jacht | 10,6% | 21,7 | 160 | 8,3% | 9,9 | — |
| Aquila | 12,6% | 15,9 | 228 | 9,4% | 6,8 | — |
| „Mars” | 10,5% | 18,5 | 232 | 5,4% | 11,6 | — |

- Najbardziej widać zmianę w cieniu własnym kadłuba (szalupy jachtu, spód pancernika Marsa).
- W umbrze Ziemi 0 pikseli różnicy na każdym z czterech okrętów (mapa × wypełnienie z cienia ciał).
- Kierunek łuny: przyrost jasności Atlasa największy przy kamerze zwróconej ku Słońcu ± 45°, o połowę mniejszy z boku i od Słońca;
  przy elewacji światła 30° przesuwa się ku bardziej płaskiemu widokowi (z 60° na 75° od pionu).
- Ludzie na jachcie: mapa zmieniłaby ich średnio o 0,6–2 / 255 przy łunie × 3 (× 1: 0,2–0,7), na oko nic, i o 8–16 / 255 w dawnym wyglądzie.
  Zostają bez niej.
- Skrzydła, klapy i podwozie Atlasa (`podwozie3D.js`) odbijały na stałe jasne niebo „studio”, bez obrotu za Słońcem. Przy łunie × 3
  zrobiły się jaśniejsze średnio o 13–17 / 255. Dostały „kosmos” (w obu wyglądach kadłuba) i wspólny `SwiatOkretow3D.obrotOtoczenia`,
  są teraz o 6–8 / 255 ciemniejsze niż przed 22.12 (lot nad Doliną Nery, trzy kadry). Wieże też nie obracały łuny, biorą ten sam obiekt.

### Koszt karty (RTX 5080, 5120 × 1440, ta sama zatrzymana klatka, warianty na zmianę, 24 próbki; dolny kwartyl / mediana, ms)

| kadr | z odbiciami | program bez mapy | różnica |
|---|---|---|---|
| Atlas na pół szerokości, z przebiegiem głębi (`glebiaKadluba.js`) | 1,58 / 1,74 | 1,53 / 1,69 | 0,05 |
| to samo bez przebiegu głębi | 2,32 / 2,49 | 2,22 / 2,28 | 0,1–0,2 |
| kamera gry, domyślny zoom | 1,11 / 1,20 | 1,10 / 1,20 | poniżej szumu |

Siła łuny nie zmienia kosztu: mapa jest czytana tak samo przy × 1, × 3 i 0.

Narzędzie: `node scripts/webgpu/gra-zrzuty.mjs --sceny odbicia [--swKoszt 1] [--odOkrety atlas,bellator]`.

## Runda 5 (2026-12-22): lampy okrętów Marsa

### Co było zepsute
- Gra rozpoznawała lampy po nazwach materiałów Terra Novy i piratów. Cztery modele Marsa mają nazwy „Mars • …”, więc ich lista lamp była
  pusta: w cieniu planety kadłub zostawał czarny, a w słońcu lampy świeciły pełną mocą.

### Naprawa
- „Mars • bialy” i „Mars • led” to lampy, „Mars • okno” to okna. „Mars • lod” to na częściach silnika ramka dyszy, a na mniejszych okrętach
  także lampki mostka i burt (8 obiektów pancernika, 7 niszczyciela, 11 fregaty): lampki mają własny wpis PBR, dysze zostały przy swoim.
- Same nazwy nie wystarczały. Lampy Marsa to zamknięte kostki, więc suma normalnych jest zerem i światło stawało w przypadkowym miejscu,
  a najwyższa waga czerwonych diod i lamp pod dnem zajmowała budżet 32 lamp. Stąd kierunek na zewnątrz kadłuba i kolejność według luminancji.

### Ile światła trafia w widoczne powierzchnie
Podgląd na procesorze (ta sama siatka świateł, średnia z czterech widoków pod 45°): średnia luminancja kadłuba i część kadłuba w świetle.

| klasa | odpowiednik | Mars: same nazwy | Mars: w grze |
|---|---|---|---|
| superkapitał | Atlas 0,006 / 4%, Aquila 0,022 / 10% | 0,004 / 3% | 0,015 / 11% |
| pancernik | Bellator 0,010 / 7% | 0,006 / 4% | 0,012 / 7% |
| niszczyciel | Hasta 0,038 / 18% | 0,008 / 6% | 0,019 / 14% |
| fregata | Custos 0,058 / 28% | 0,017 / 13% | 0,045 / 27% |

### Sprawdzone w grze (ta sama zatrzymana klatka, dawny i nowy stan lamp)
- Słońce: zmienia się 0,5–3,7% pikseli, wszystkie na ciemniejsze (lampy i ich poświata). Rdzenie dysz w cieniu: mediana różnicy 0 / 255.
- Wyłączenie okrętu gasi wszystkie lampy i ich światło, rozruch zapala je falą. Pipeline'y w klatce: 0.
- Pozostałe osiem okrętów ma te same listy lamp, wpisy PBR i numery materiałów wierzchołków co przed zmianą.
- Moc świateł zostaje 14, jedna liczba dla wszystkich flot (decyzja użytkownika 2026-12-22; do wyboru były 14, 22 i 30).

## Runda 6 (2026-12-22): akcenty wież na zasilaniu okrętu

- Wyłączony okręt gasił okna i lampy, a kreski Valkyrie, pierścienie laserów i lampki dział paliły się dalej: wieże nie czytały zasilania.
- Jasność akcentów wieży to teraz jasność lampy kadłuba w tym samym miejscu (`ZasilanieObrazu.mocObwodu`). Jedzie w ostatniej liczbie
  macierzy instancji, więc nie ma nowego atrybutu, a shader wież dalej buduje się raz na wygląd kadłuba.

Świecące piksele wież na wyłączonym okręcie w pełnym cieniu Ziemi (kadr 1600 × 900, ta sama zatrzymana klatka; liczą się piksele
jaśniejsze niż na kadrze bez wież):

| okręt | przed | po |
|---|---|---|
| M-07 (Mars) | 6281 | 0 |
| supercapital Marsa | 555 | 0 |
| Bellator | 12337 | 0 |
| Aquila | 20 | 0 |
| Atlas | 141 | 0 |
| Iron Skull (wieże bez świecących farb) | 0 | 0 |

- W pracy moduł sprzed zmiany i nowy dają ten sam obraz: 0 pikseli różnicy w dziewięciu kadrach (siedem w cieniu, dwa w słońcu). Po rozruchu
  0 w trzech kadrach, w czwartym 4 piksele o 1/255 w dymie zapłonu, poza wieżami.
- Dawny wygląd kadłuba (przełącznik F2) w trzech kadrach: w pracy 0 pikseli różnicy, na wyłączonym 0 świecących. Ciemne są też wieże
  zniszczonego okrętu (0) i oderwane od pracującego: ich obudowy oświetlają lampy kadłuba, akcenty nie świecą.
- Pipeline'y skompilowane w klatce po całym cyklu na siedmiu okrętach: 0. Klatka 183 wież na procesorze: około 130 µs przed i po.

## Runda 7 (2026-12-25): chłodne okna Terra Novy

### Co było nie tak
- Niebieskawe okna (`TN • okno_c`: Aquila 231 obiektów, Augusta 641, jacht 19) gasły z zasilaniem, ale w pełnym słońcu świeciły całą mocą,
  a w cieniu planety nie oświetlały kadłuba. Ciepłe okna obok nich przygasały w słońcu do 40%.

### Naprawa (użytkownik 2026-12-25: „ok poprawiaj”)
- `TN • okno_c` to okno jak każde inne: ta sama flaga dnia i ten sam kanał zasilania co ciepłe okna.
- Samo dopisanie nazwy nie dawało światła w cieniu. Na Aquili i Auguście żadne z tych okien nie wchodziło do 32 lamp okrętu, a na jachcie
  wypychały cztery dotychczasowe. Mają więc osobną pulę: 8 na okręt obok 32 lamp (12 na model, zapas na zerwane płyty).
- Pierwsza wersja (wybór po rozmiarze obiektu, światło odsunięte na zewnątrz kadłuba, moc jak lampa) była zła: części wybranych okien
  w ogóle nie widać z góry, a na jachcie listwy z hangaru łodzi oświetlały skrzydło z góry, znikąd. Dwa rzędy okienek na płetwie
  oświetlały ją całą jak reflektor.
- Zasada, która została: pierwsze są okna o największej świecącej powierzchni (długie listwy), światło stoi w samej listwie, a jego siła
  zależy od powierzchni i emisji: min(1, emisja × pole / (2 × (0,25 × zasięg)²)) mocy lampy. Okno poniżej 0,28 (`progOkna`) nie oświetla
  kadłuba. Listwy Aquili mają pełną moc, Augusty 0,7–0,8, cztery listwy jachtu 0,31–0,51.

### Ile światła trafia w widoczne powierzchnie
Podgląd na procesorze jak w rundzie 5: średnia luminancja kadłuba i część kadłuba w świetle.

| okręt | przed | po |
|---|---|---|
| Aquila | 0,023 / 10,7% | 0,033 / 13,7% |
| Augusta | 0,040 / 14,5% | 0,047 / 17,5% |
| jacht | 0,043 / 13,6% | 0,046 / 14,9% |

### Sprawdzone w grze (ta sama zatrzymana klatka, dawny i nowy stan)
- Słońce: ciemnieje 5,5% pikseli kadru z całą Aquilą, 2,5% z Augustą i 0,1% z jachtem. Żaden nie jaśnieje.
- Cień: żaden piksel nie ciemnieje, więc dotychczasowe lampy świecą bez zmian. Listy lamp pozostałych okrętów są takie same jak przed zmianą.
- Klatka GPU z okrętem na cały ekran (1600 × 900, mediana z 24 próbek): Aquila 1,28 → 1,32 ms, Augusta 1,20 → 1,23 ms.
- Pipeline'y w klatce: 0, błędy: 0, także w domyślnym świecie z graczem na Aquili.
