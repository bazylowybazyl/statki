# Ładowanie nowej gry: cień pasa asteroid w osobnym wątku (2026-12-22)

Zadanie: skrócić ekran ładowania o cień pasa asteroid, bez zmiany jego wartości i obrazu.

## Skąd brał się czas

Cień pól (`FieldSunOcclusion`) to całka gęstości pasa wzdłuż promieni od Słońca: 3519 kolumn × 5542 wiersze przy skali
układu ×10, czyli 19,5 mln próbek po ~0,6 µs. Okno pasa głównego (10,5 mln) liczyło się na wątku strony pod kurtyną, okno
Kuipera po 1 ms w każdej klatce po odsłonie. Na zegarku etap trwał dłużej niż samo liczenie (10,5–17,8 s wobec ~6–8 s
procesora), bo w jego przerwach wchodziło wczytywanie okrętów.

## Co jest teraz

- `beltWorld.cienWTle()` woła start świata zaraz po zbudowaniu pasa. Obraz dostaje komplet sektorów od razu, wypełnionych
  pełnym słońcem, a kurtyna na resztę nie czeka.
- Kolumny liczy osobny wątek (`src/game/asteroidFieldLightWorker.js`) i pisze je wprost w sektorach strony
  (`SharedArrayBuffer` — serwer deweloperski i paczka Electrona mają wymagane nagłówki). Strona dostaje same numery
  gotowych kolumn i odświeża słońce wczytanych skał tą samą drogą, którą wcześniej dochodził Kuiper.
- Kolejność idzie od kąta gracza. `klatkaSwiata` podaje wątkowi jego miejsce, gdy zmieni się kolumna.
- Zapas: bez wątku (błąd, brak pamięci dzielonej) te same kolumny liczy klatka po 1 ms, też od kąta gracza.
- Wyrwy po wydobyciu w trakcie liczenia: każda kolumna niesie wersję gęstości. Policzona z dawną wraca do wątku, a kolumna
  w połowie zaczyna od nowa. Przyjęte kolumny przelicza strona (`recomputeRect`), jak dotąd.
- Liczenie naraz (dema, testy), porcja klatki i wątek używają jednej funkcji (`_liczWiersze`).

## Zgodność

Porównanie bajt po bajcie z kodem sprzed zmiany (`precomputeAll`, wszystkie okna naraz):

| gdzie | układ | wartości | różnych |
|---|---|---|---|
| Node, prawdziwy wątek | ×10 (gra) | 19 507 840 | 0 |
| Node, prawdziwy wątek | duże planety | 19 507 840 | 0 |
| Node, prawdziwy wątek | ×1 | 2 552 000 | 0 |
| gra w Chrome, siatka z jej wątku | ×10 | 19 507 840 | 0 |

Obraz czyta te same tablice co gra. Zrzut z gęstego pola przed i po zmianie różni się tylko piorunem burzy, jego odblaskiem
i migotaniem dysz. Testy: `tests/pasCienWatek.test.mjs` (prawdziwy wątek, wyrwy w trakcie, awaria, kolejność od gracza)
i `tests/pasStartSkali.test.mjs`; osiem celowo zepsutych wariantów kodu wywraca co najmniej jeden test.

## Ładowanie

Osiem ładowań w kolejności z tabeli (serwer deweloperski, okno 1600 × 900, dwie serie po jednym Chrome, świat domyślny,
komputer zajęty innymi sesjami). Czasy w sekundach:

| wersja | etap cienia | start pasa na karcie | świat gotowy | całe ładowanie | procesor na wątku strony | cień gotowy |
|---|---|---|---|---|---|---|
| przed | 13,0 | 3,3 | 24,4 | 55,1 | 34,9 | 6 s po odsłonie brak 2741 z 3519 kolumn Kuipera |
| po | 0,09 | 6,9 | 19,9 | 48,1 | 31,2 | 20,1 s przed odsłoną |
| po | 0,11 | 9,6 | 17,9 | 43,7 | 29,5 | 19,9 s przed odsłoną |
| przed | 8,7 | 6,7 | 23,7 | 46,7 | 34,6 | nie sprawdzane (skok w pas) |
| po | 0,11 | 4,5 | 19,1 | 47,6 | 31,4 | 21,7 s przed odsłoną |
| przed | 8,3 | 9,3 | 25,4 | 52,0 | 37,5 | 6 s po odsłonie brak 2874 z 3519 kolumn Kuipera |
| przed | 15,6 | 3,5 | 27,0 | 52,3 | 35,5 | 6 s po odsłonie brak 2721 z 3519 kolumn Kuipera |
| po | 0,10 | 4,9 | 18,1 | 46,0 | 30,3 | 21,7 s przed odsłoną |

| mediana z czterech | przed | po |
|---|---|---|
| całe ładowanie | 52,2 s | 46,8 s |
| procesor na wątku strony | 35,2 s | 30,7 s |

- Ładowanie jest krótsze o ~5 s, a nie o cały dawny etap. W jego przerwach wczytywały się okręty i ta praca została,
  tylko wchodzi teraz w inne przerwy (głównie w start pasa na karcie).
- Po odsłonie strona nie liczy już Kuipera (dotąd 1 ms w każdej z pierwszych 3400–4900 klatek).
- Przez 6 s po odsłonie (ładowania bez skoku w pas): po zmianie żadnego zadania dłuższego niż 50 ms, przed zmianą w dwóch
  z trzech po jednym (55 i 164 ms). Pipeline'ów w klatce 0 w obu wersjach.
- Pierwsza kolumna dociera do strony 7–10 s po utworzeniu wątku (strona jest wtedy zajęta), a cała siatka jest gotowa ~20 s
  przed odsłoną. Próbny `vite build` pakuje wątek w osobny plik; samej paczki Electrona nie budowałem.

## Skok w pas zaraz po odsłonie

Gracz przestawiony w najbliższe gęste pole pasa głównego w pierwszej chwili po odsłonie. Liczba skał ze złym słońcem to
porównanie z gotową siatką:

| wersja | gotowe kolumny przy skoku | klatka 5 | klatka 15 i dalej (do 600) |
|---|---|---|---|
| przed | cały pas główny | 0 | 0 |
| po (wątek) | 3519 z 3519 | 0 | 0 |
| po, wątek wyłączony (liczy klatka) | 9 z 3519 | 173 z 506 za jasne, najwyżej o 0,26 | 0 (od 0,17 s) |

Bez wątku najdłuższa klatka w pasie miała 25 ms. W każdej wersji pipeline'y w klatce: 0.

## Co zostało z pasa na ekranie ładowania

Lista szczytów pól (`familyPeaks`): 2,5–2,9 s na wątku strony. Nie zależy od ziarna ani od gracza, a ten sam wątek mógłby ją
policzyć przed cieniem. Czyta ją cel podróży „Pas asteroid” od pierwszej klatki, więc strona musi mieć ją przed odsłoną albo
policzyć sama. Start pasa na karcie (`initGpu`) trwa teraz na zegarku dłużej niż przed zmianą, bo wczytywanie okrętów,
które wchodziło w przerwy liczenia cienia, wchodzi w jego przerwy.
