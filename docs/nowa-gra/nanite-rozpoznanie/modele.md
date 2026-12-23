# Rozpoznanie: modele ringu Terra Novy pod grupy trójkątów (2026-12-23)

Praca w samym Node, bez gry i bez karty. [P] = przeczytane w kodzie, [Z] = zmierzone skryptem z tego katalogu, [?] = przypuszczenie.
Nie ma tu żadnego pomiaru czasu karty. Liczby kamer: 1920×1080, FOV 50°, Planeta 21 (promień kanału 6025 km).

## Najkrócej

1. R01, R01-Arc, R01-Tunel i Zatoka są w 100% PŁASKO cieniowane (Pylon i Portal w 99,4%): każda normalna to normalna ściany, a alfa (rodzaj powierzchni)
   jest stała na trójkącie [Z]. Pozostałych modeli z `orbita-21.glb` nie sprawdziłem.
   Uproszczenie ma więc iść po samych położeniach (wierzchołki spawane), a normalną liczyć z trójkąta. Bez tego twarde krawędzie blokują wszystko.
2. Kierunek ścian nie odsiewa nic, a kadr dużo tylko w TUNEL (54% grup Arc, gdzie indziej 0–5%). Zyskują dwie rzeczy: ZASŁONIĘCIE (przy R01 i D01) i POZIOMY (w KANAL i TUNEL).
3. R01-Arc razem (kadr + zasłonięcie + błąd ≤ 1 px): R01 521 → 24 tys. trójkątów, D01 → 19 tys., KANAL → 146 tys., TUNEL → 103 tys. [Z, próba]
4. meshoptimizer 1.3.0 jest w repo i wystarcza. Pułapka: podać bufor zwarty do części albo flagę `Sparse`.

## Pliki [Z, `opis-glb.mjs`]

- `assets/porty-c.glb`, 62,0 MB, 6 siatek po jednym prymitywie: R01-Arc 520 840 tr. / 952 082 w., R01 238 032 / 440 306, R01-Tunel 72 024 / 125 402,
  H02 20 936, M03 17 944, P04 14 232. Bez odmian uproszczonych.
- `assets/terra-nova/orbita-21.glb`, 24,9 MB, 111 siatek. Prawie każda ma `-LOD` (ok. 7–55× mniej trójkątów), `Pylon` ma też `Pylon-M`.
- Atrybuty wszędzie: POSITION f32×3 (w km, kod mnoży × 1000), NORMAL f32×3, COLOR_0 u16×4 znormalizowane, indeks u32 (R01*) albo u16. Bez UV, materiałów i kompresji.
- COLOR_0: rgb = barwa z AO z Blendera (różna w narożach: jeden kolor ma tylko 20–36% trójkątów), alfa = rodzaj / emisja (11 wartości w R01-Arc). Alfa NIGDY nie miesza się w trójkącie.
- R01-Arc na karcie: 36,7 MB (R01 16,9, Tunel 4,9). Spawanie po położeniu: 952 082 → 311 919 wierzchołków.
- To zlepek osobnych brył: R01-Arc 20 001 wysp (mediana 12 tr., 63% ma ≤ 12, największa 5336), R01 13 353, Tunel 2082 (`wyspy.mjs`).

## Części montażu [P + Z]

- `montazTN.js: przypiszMontaz` wymaga zakresów indeksów po kolei, bez dziur, do końca bufora. Dane: `assets/terra-nova/porty-c.montaz.json` i `orbita-21.montaz.json`.
- R01-Arc 74 części (192–58 940 tr., mediana 3034), R01 58 (508–15 460), Tunel 62 (432–4888), H02 10, M03 12, P04 8. Pylon, Pasaz i podobne: jedna część.
- `wydzielCzescTN` (kopia trafionej części) i `mapyStoczni.js: mapaCieniaTN` (rzut cienia na procesorze po obrocie słońca o ~0,11°) czytają pełną geometrię
  z `geo.index` i atrybutów po stronie procesora. Pełna siatka musi tam zostać, grupy to osobne dane obrazu.
- `wydzielCzescTN` w `src/` nie ma dziś wywołania, używa jej tylko `tests/r01Montaz.test.mjs`. Zniszczeń ringu w grze jeszcze więc nie ma, jest gotowy kontrakt.

## Dzisiejsze rysowanie [P]

- `portyC.js: wczytajPortyC` skaluje, dla R01-Arc i Tunelu gnie na promień ringu (`lukTN.js: dopasujLukTN`, zależne od układu, więc grupy, kule i błędy liczyć PO gięciu
  albo z zapasem) i obraca o kurs portu. `siatkiPortowC`: trzy zwykłe `Mesh` ze wspólnym `materialStoczniTN`, czyli 3 rysunki, zawsze pełna liczba trójkątów, zero poziomów.
- Odsiew: tylko `frustumCulled` three na całej siatce. R01-Arc ma 29 km długości, więc w praktyce zawsze jest w kadrze.
- Wyjątek do zachowania: `klockiStoczni3D.js` (ok. l. 450) chowa CAŁY tunel, gdy oko jest nad dachem dworca, a statek pod nim (przekrój).
- Materiał czyta `positionLocal`, `normalGeometry` i `attribute('color')`, więc da się go podpiąć pod inne źródło wierzchołków (te trzy wejścia).
- `przesla21.js: wczytajPrzesla21 / wypelnij`: jeden `Mesh` z `InstancedBufferGeometry` na model i poziom (`TYPY`), instancja = (x, y, z, kąt) w `osadzenie`,
  `frustumCulled = false`, bez żadnego odsiewu po kadrze. Listę układa procesor przy zmianie sektora (1,89 km), od najbliższych, do 177 sektorów w obie strony.
  Progi w sektorach: Pylon ≤ 1, Pylon-M ≤ 3, dalej LOD; Pasaz ≤ 1; Pochylnia / Chlodnia / Odprawa / Przelot ≤ 2; Kil / Zasilanie ≤ 4; Portal ≤ 5; Hala-LOD > 12.
- Odmiany `Pylon*-Rampa` powstają w kodzie przez wycięcie trójkątów z indeksu. Drugi zestaw grup albo znacznik na grupie.

## Podział R01-Arc na grupy do 128 trójkątów [Z, `podzial.mjs`, `oko.mjs`, `oko.txt`]

`MeshoptClusterizer.buildMeshlets` w obrębie części, położenia spawane, 0,6 s:

| model | grup | śr. trójkątów | w. na grupę | promień kuli p10 / 50 / 90 / 99 / max [m] | grup < 32 tr. |
|---|---|---|---|---|---|
| R01-Arc | 4107 | 126,8 | 83 (niespawane 232) | 36 / 261 / 966 / 3806 / 8549 | 24 |
| R01 | 1895 | 125,6 | 83 | 214 / 592 / 1591 / 5159 / 11656 | 26 |
| R01-Tunel | 601 | 119,8 | 73 | 280 / 551 / 1704 / 2099 / 2306 | 25 |

- Kierunek ścian: stożek normalnych nadaje się do użytku w 1,2% grup R01-Arc, 0,2% R01, 0% Tunelu. Powód: w grupie siedzi kilka całych pudełek ze ścianami w każdą stronę.
  W ośmiu ustawieniach kamery odpada 0–1 grupa Arc i ani jedna R01 i Tunelu. Odwrócone trójkąty (połowa) nadal odrzuca karta. Tego testu nie warto pisać dla ringu.
- `buildMeshletsSpatial` daje grupy zwarte (mediana 130 m zamiast 261), ale 4787 zamiast 4107. Nie sprawdziłem, czy odsiew na tym zyskuje.
- Wielkie kule (> 3 km) robią długie belki i płyty. Do zasłonięcia używać PUDŁA grupy, nie kuli.

R01-Arc, 4107 grup, tryb automatycznej kamery. Zasłonięcie liczone z idealnej głębi TEJ SAMEJ klatki (kafle 4×4 px), tylko z siatek R01, Arc i Tunel:

| podejście | odpada kadrem | kierunkiem | zasłonięte | zostaje grup / trójkątów | grup z choć jednym pikselem |
|---|---|---|---|---|---|
| R01 | 4 + 1 | 1 | 3729 | 373 / 47 448 | 219 |
| D01 | 170 + 14 | 1 | 3603 | 320 / 40 560 | 233 |
| KANAL | 179 + 13 | 0 | 334 | 3581 / 454 344 | 2856 |
| TUNEL | 2233 + 23 | 0 | 143 | 1708 / 216 653 | 1425 |

(„a + b”: kula poza kadrem + prostokąt poza ekranem.) Ujęcia z `KADRY_STOCZNI` (tryb `ujecia`) dają podobne wyniki, są w `oko.txt`.

Drobnica, R01 + Arc + Tunel razem: w podejściu R01 z 399 tys. trójkątów zwróconych przodem 249 tys. ma pole < 1 px, 150 tys. < 0,1 px,
a środek piksela trafia w końcu 21 tys. W KANAL: 357 / 194 / 96 tys. i 52 tys.

## Uproszczenie [Z, `dag.mjs`, `dag-zaslon.mjs` i ich pliki .txt, `plaskie.mjs`, `spr.mjs`]

Narzędzia:
- `meshoptimizer` 1.3.0 jest w `devDependencies` i już go używa sześć skryptów w `scripts/` (np. `tor21-gry.mjs: odchudz`, `statki-glb-gry.mjs`). Do wypieku w Node wystarcza. W przeglądarce dziś nikt go nie importuje z `src/`.
- W wersji JS brak dzielenia grup na zestawy (`partitionClusters`) i gotowej budowy drabiny. W próbie zastąpił to prosty podział po środkach kul.
- `three/examples/jsm/modifiers/SimplifyModifier.js` jest, ale nie ma błędu w metrach ani blokady brzegu [?, przejrzany pobieżnie]. Nie brać.

PUŁAPKA: `simplify` na indeksach jednej części z CAŁYM buforem modelu prawie nic nie upraszcza (28 096 → 28 096 przy 27 m).
Po zwarciu bufora do części albo z flagą `Sparse`: 23 822 (3 m) i 9012 (27 m). `uproszczenie.mjs` / `.txt` ma ten błąd, jego liczb nie używać.

R01-Arc, cała część naraz, ile trójkątów zostaje przy dopuszczalnym błędzie:

| sposób | 1 m | 3 m | 9 m | 27 m |
|---|---|---|---|---|
| same położenia, spawane, `Prune` | 72,9% | 45,6% | 24,1% | 10,1% |
| normalne i kolory pilnowane na szwach | 99,7% | 98,0% | 87,0% | 74,5% |
| to samo z `Permissive` | 72,6% | 44,7% | 23,4% | 9,7%, lecz 20% trójkątów ma złą normalną już przy 3 m |

(Zera przy „mieszane / zła normalna” w wierszach „położenia” w wydruku znaczą: nie liczone.)

Poziomy ze wspólnym brzegiem (zestaw ok. 4 grup → połowa trójkątów, brzeg zablokowany → nowy podział), R01-Arc:

| | same położenia (`dag-zaslon`) | z atrybutami i `Permissive` (`dag`) |
|---|---|---|
| zablokowane wierzchołki | 11,9% | 33,9% |
| błąd 1. / 2. / 3. poziomu, mediana | 2,1 / 3,6 / 8,5 m | 7,5 / 33,5 / 70 m |
| w kadrze przy błędzie ≤ 1 px: R01 / D01 / KANAL / TUNEL | 113 / 119 / 153 / 113 tys. | 277 / 286 / 316 / 173 tys. |

Drabina zawsze zeszła o połowę (żaden zestaw się nie zablokował): 9 poziomów, 8268 grup dla R01-Arc (2× poziom 0), 3845 dla R01. Obliczenia trwają sekundy.

Kadr + zasłonięcie + poziomy, trójkąty (grupy), głębia z piramidy 8×8 px, wariant „same położenia”:

| | poziom 0 po odsiewie | ≤ 1 px | ≤ 2 px |
|---|---|---|---|
| R01-Arc w R01 | 49 960 (394) | 23 826 (190) | 17 025 |
| R01-Arc w D01 | 41 935 (330) | 18 869 (151) | 14 578 |
| R01-Arc w KANAL | 472 092 (3720) | 146 382 (1175) | 99 350 |
| R01-Arc w TUNEL | 222 094 (1751) | 103 404 (824) | 74 441 |
| R01 w R01 | 129 584 (1028) | 115 868 (917) | 79 656 |
| R01 w D01 | 91 808 (727) | 90 782 (719) | 78 186 |

R01 upraszcza się gorzej niż Arc: przy 1 px po odsiewie zysk 1–13%, bo to duże pudła blisko oka (błąd 1. poziomu 12 m).

Przęsła (`dag-przesla.txt`, wariant z atrybutami, czyli gorszy): Pylon 3754 tr. to 1 część i 15 grup po pierwszym uproszczeniu. Błąd 1. poziomu Pylon 12 m, Portal 23 m.
Ręczne `-LOD` już robią tu robotę, więc przęsła zyskają raczej na odsiewie całych instancji [?].

## Wnioski dla jutrzejszej sesji

1. Dane grupy: spawane położenia (np. u16 względem pudła grupy), trójkąty po 3 bajty, alfa na trójkąt, rgb z AO na narożnik. Normalna z iloczynu wektorowego w shaderze.
   To usuwa problem twardych krawędzi i atrybut normalnych. Dla R01, Arc i Tunelu bez straty (100% płaskie); w Pylon i Portal 0,6% trójkątów nie jest płaskich.
2. Rodzaj powierzchni uproszczonego trójkąta brać większością albo z najbliższego trójkąta źródła, nigdy nie mieszać: alfa steruje progami w `materialStoczniTN` (`pasmo`),
   więc wartość pośrednia udaje inny materiał. AO przepisać z siatki źródłowej. W próbie 3% trójkątów R01-Arc miało mieszany rodzaj.
3. Kolejność: najpierw grupy poziomu 0 + kadr + zasłonięcie (duży zysk przy R01 / D01, obraz bez zmian), potem poziomy (KANAL / TUNEL). Bez testu stożka.
4. Grupa pamięta numer części. Zniszczenie części = zgaszenie jej grup na wszystkich poziomach. Drabiny nie łączyć między częściami. Cena: najmniejsze części nie zejdą poniżej jednej grupy.
5. Wypiek w Node do osobnego pliku obok GLB. Gięcie `dopasujLukTN` zależy od układu, więc albo gięcie w grze po wczytaniu grup z zapasem na kulach, albo wypiek na dwa promienie.
6. W R01-Arc 49% trójkątów należy do wysp po najwyżej 32 trójkąty, a 25% do pudełek po najwyżej 12 [Z]. Takie bryły `Prune` usuwa całe, więc uproszczenie to głównie
   znikanie drobnych detali, nie wygładzanie. Ocenić w ruchu.

## Niesprawdzone

- Czas karty i to, czy wąskim gardłem są wierzchołki, czy piksele. Odsiew trójkątów nie pomoże, jeśli czas zjada materiał.
- Zasłonięcie z głębi POPRZEDNIEJ klatki, z miastem, korpusem i halą C (w grze zasłonią więcej, próba ich nie zna).
- Wygląd uproszczeń: barwa, AO, przeskoki. Zmierzony jest tylko błąd geometryczny meshoptimizera.
- Ring przy dużej Ziemi (inny promień, ta sama geometria lokalna).
