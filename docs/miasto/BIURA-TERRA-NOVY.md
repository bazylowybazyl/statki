# Biura Terra Novy: modele i układ strefy

Stan 2026-12-28. Biurowce czterech poziomów zabudowy dla strefy biurowej city buildera. Zastępują wieżowce z neonami, które użytkownik zostawił dla Marsa.
Zasady wyglądu i pracy nad modelami: `.claude/rules/biura-miasta.md`.

## Co odróżnia biura

Kamera patrzy z góry, więc biuro poznaje się po dachu i wcięciach: ogrody, tarasy pod parasolami, baseny, lądowiska, drzewa rosnące w fasadzie. Ściany są białe,
szyby prawdziwe, a za nimi stoją biurka i pracują ludzie. W nocy świecą całe piętra.

## Modele

Pliki leżą w `dema/budynki-miasta/tn2/` (poza gitem), przepisy w `scripts/blender/biura-miasta/`. Kondygnacje to powierzchnia wszystkich pięter podzielona przez
działkę; z niej gospodarka liczy etaty.

| Poziom | Budynek | Odmian | Działka [m] | Wysokość [m] | Trójkąty z bliska / z daleka [tys.] | Kondygnacje |
|---|---|---|---|---|---|---|
| 1 | Pierścień `tn-bk-52` | 2 | 51,7 × 51,7 | 19 | 23,5 / 4,1 | 1,2 |
| 1 | Pracownie `tn-bp-52x26` | 4 | 51,7 × 25,7 | 12–15 | 13,2–23,9 / 2,2–3,4 | 1 |
| 1 | Biuro z patio `tn-bt-26` | 2 | 25,7 × 25,7 | 14–15 | 12,4–12,7 / 1,8 | 1 |
| 2 | Dziedziniec `tn-bd-78` | 2 | 77,7 × 77,7 | 32–36 | 58,3–62,5 / 8,6–9,2 | 3,1 |
| 2 | Atrium `tn-ba-78x26` | 3 | 77,7 × 25,7 | 39–44 | 42,8–50,0 / 5,6–6,2 | 4,2 |
| 2 | Rama `tn-br-52x26` | 3 | 51,7 × 25,7 | 37–45 | 22,0–27,0 / 3,4–4,4 | 3,5 |
| 2 | Ogród w szkle `tn-bg-26` | 3 | 25,7 × 25,7 | 42–51 | 25,4–28,6 / 3,7–4,2 | 5,9 |
| 3 | Atrium wysokie `tn-ba-78x26-h` | 2 | 77,7 × 25,7 | 83–102 | 64,8–66,1 / 9,7–10,3 | 8,5 |
| 3 i 4 | Soczewka `tn-bs-52` | 2 | 51,7 × 51,7 | 121–140 | 42,9–47,9 / 5,8–6,6 | 8,6 |
| 3 i 4 | Pętla `tn-bl-52` | 2 | 51,7 × 51,7 | 111–139 | 31,1–36,2 / 6,0–6,9 | 7,3 |
| 3 i 4 | Wiązka `tn-bw-52` | 2 | 51,7 × 51,7 | 153–157 | 61,5–63,5 / 11,4–11,8 | 11,4 |
| 3 i 4 | Rama wysoka `tn-br-52x26-h` | 2 | 51,7 × 25,7 | 81–105 | 39,5–46,3 / 6,6–8,2 | 10,5 |
| 3 i 4 | Ogród w szkle wysoki `tn-bg-26-h` | 2 | 25,7 × 25,7 | 94–113 | 40,9–54,8 / 6,9–9,4 | 13,8 |
| 4 | Korona `tn-bn-117` | 2 | 117 × 155 | 240 | 128,9–136,2 / 24,3–24,6 | 8,9 |
| 4 | Brama `tn-bx-117` | 2 | 117 × 103,7 | 193 | 84,0–85,4 / 13,7 | 9,5 |

- Pierwszy rząd przy ulicy ma 25,7 m głębokości na każdym poziomie, dlatego poziomy 3 i 4 mają wysokie wersje trzech budynków z poziomu 2.
- Korona i Brama mają po 117 m, bo między dwoma wjazdami osiedla zostaje najczęściej 119 albo 131 m (`DROGI-OSIEDLI.md`).

## Układ strefy

**Z drogami osiedla** (domyślny, `osiedleUklad.js`): układ pyta katalog o program zestawu (`KATALOG_BUDOWY.programOsiedla`), a ten oddaje tabelę `OSIEDLE_BIUR_TN`.
W miastach próbnych biura zajmują 53–70% strefy, resztę mają drogi, chodniki i zieleń. Każde biuro ma dojazd. Na poziomie 4 Korona i Brama stają razem 9 razy
w małym mieście, 12 w średnim i 26 w dużym.

**Bez dróg** (przycisk „Osiedla: dawne”): `zabudowaBiurTn` w `zabudowaBudowy.js`.

| Strefa | Jak stoją biura | Zajęta część strefy |
|---|---|---|
| przy prostej ulicy | działki co do komórki, wolne komórki dopełnia najmniejsze biuro | 93–97% |
| przy ulicy po łuku (promień 140–420 m) | rzędy gięte po całym obrysie, w środku jeden budynek-znak poziomu | 55–94% |
| całe miasta próbne | prosta siatka | 90–92%, najgorsza strefa 70% (trójkątny skrawek między ulicami) |

Dawne wieżowce z neonami zajmowały 28–56%. Ułożenie największej strefy (40 ha) trwa 0,13 s, tyle co domów.

Próby układu bez gry: `.tmp/biura-tn/uklad/` (`miasta.mjs`, `luk-warianty.mjs`, `pokrycie-osiedli.mjs`, `czas-stref.mjs`). Testy: `tests/cityBuilderBiura.test.mjs`.

## Sprawdzenie w grze

Przebieg z 2026-12-28 (`.tmp/biura-tn/gra/strefa.mjs`, miejsce Próg Oriona, domyślny układ z drogami osiedli):

- Poziomy 1–4 w dzień i w nocy, droga po łuku o promieniu 190 m i dawny układ bez dróg. Bez błędów strony budowy i bez kompilacji w trakcie gry.
- Klatka przy widoku z góry na strefę: mediana 1,8–3,6 ms. To samo ujęcie miasta trwa 2,9 ms z nowymi biurami i 2,3 ms z neonami. Las planety w tym przebiegu się
  nie rysował (jego shader był akurat w przebudowie), więc w zwykłej grze klatka jest dłuższa, ale różnica między zestawami zostaje.
- Budowa pod drukarkami, już na stanie z repo: strefa z 77 budynkami poziomu 1 stoi po czterech i pół minuty gry. Wyższych poziomów druk w tej próbie nie objął, bo
  bez mieszkańców gospodarka nie daje zgody na awans.
- Zmiana zestawu przyciskiem przy stopniowej budowie zdejmuje całą zabudowę strefy i drukuje ją od nowa.
- Pamięć: 251 MB geometrii biur i 22 MB rezydencji z 710 MB wszystkich budowli wspólnego materiału.
- Miasto z zapisu bez stylu biurowego ma po wczytaniu te same 105 budynków co przed zapisem. Przycisk zamienia zestaw w obie strony i wraca do tego samego układu.

## Miejsca pracy

Gospodarka liczy etaty z pola `kond` w `GLEBOKIE_BIUR_TN` (35 m² na etat). Etaty na hektar strefy w układzie z drogami osiedli, trzy miasta próbne:

| Poziom | neony | nowe biura |
|---|---|---|
| 1 | 726 | 179 |
| 2 | 1267 | 645 |
| 3 | 3449 | 1321 |
| 4 | 3659 | 1795 |

Próba sesji gospodarki na tym samym planie miasta z jedną strefą biurową, po 20 minutach gry: z neonami 4925 mieszkańców, 7469 etatów, z tego 2246 obsadzonych,
zadowolenie 66; z nowymi biurami 5015 mieszkańców, 3042 etaty, 2019 obsadzonych, zadowolenie 73. Awans strefy na poziom 2 wymaga 70% obsady, więc przy neonach
biura praktycznie nie rosną. Poziomów 2–4 ta próba nie objęła.

## Zestaw i stare zapisy

`ZESTAWY_STREF.biurowa` ma dwa zestawy: `terranova-biura` i `dawne` (neony). Domyślny jest pierwszy na liście. Zapis miasta sprzed tej zmiany nie ma stylu
biurowego, więc zostaje przy neonach co do budynku, a przycisk „Biurowa” w menu „Wygląd” zamienia zestaw w obie strony.
