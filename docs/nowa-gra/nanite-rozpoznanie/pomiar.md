# Pomiar na karcie przed odpowiednikiem Nanite (2026-12-23)

RTX 5080, 2560 × 1440, MSAA 4×, ring nad Planetą 21, kod z `main` (a1140489, bez ostatnich poprawek światła). Narzędzie: `node scripts/webgpu/ring21-geometria.mjs`.
Kadr stoi, wariant zmienia się co klatkę. Listy po odsiewie układa na próbę procesor z prawdziwej głębi sceny, więc zysk widać bez kodu odsiewu na karcie.
Obraz „pełny” i po każdym wariancie jest ten sam (różnych pikseli najwyżej 0,06%, w mieście 0).

## Wynik

WĄSKIM GARDŁEM SĄ PIKSELE, nie trójkąty. Czas karty passa gry [ms]:

| | dziś | same wierzchołki | odsiew do kadru | kadr + zasłonięcie | przebieg głębi stoczni | przebieg + kadr | bez ringu |
|---|--:|--:|--:|--:|--:|--:|--:|
| ALEJA | 0,98 | 0,46 | 0,75 | 0,61 | 1,02 | 0,77 | 0,06 |
| CENTRUM | 1,06 | 0,49 | 0,89 | 0,87 | 1,12 | 0,92 | 0,07 |
| ULICE | 1,21 | 0,47 | 1,05 | 1,04 | 1,27 | 1,07 | 0,06 |
| DZIELNICA | 1,07 | 0,36 | 0,88 | 0,86 | 0,97 | 0,83 | 0,12 |
| R01 | 1,25 | 0,27 | 1,19 | 1,11 | 0,82 | 0,79 | 0,15 |
| D01 | 2,08 | 0,27 | 2,04 | 1,91 | 0,94 | 0,87 | 0,16 |
| KANAL | 1,76 | 0,31 | 1,41 | 1,38 | 1,14 | 1,06 | 0,16 |
| TUNEL | 1,31 | 0,29 | 1,13 | 1,11 | 0,92 | 0,85 | 0,17 |

Cała klatka karty to 2,0–3,1 ms, z tego niebo 0,29–0,33 i planeta 0,33–0,50 w KAŻDYM widoku, choć ring zakrywa 79–99% kadru.

- STOCZNIA. `R01` i `R01-Arc` rysują się w kolejności modelu, 10–14 warstw jedna za drugą, najdroższym materiałem. Przebieg samej głębi zdejmuje 0,4–1,1 ms.
  Zasłonięcie z piramidy zdejmuje w tych widokach 0,02–0,13 ms, bo widoczne grupy zasłaniają się nawzajem.
- MIASTO. Odsiew do kadru i progu daje 0,16–0,23 ms. Od tego trzeba odjąć koszt kerneli (szacunek: poniżej 0,1 ms karty i 0,1–0,2 ms procesora).
- PIRAMIDA GŁĘBI ponad sam kadr: 0,01–0,03 ms w CENTRUM, ULICACH i DZIELNICY, 0,14 w ALEI. Koszt jej budowy jest podobny.
- GRUPY PO 128 TRÓJKĄTÓW. Wszystkie wierzchołki `R01-Arc` to 0,042 ms, `R01` 0,020, `R01-Tunel` 0,005. Przy dzisiejszych modelach etap 6 nie ma czego przyspieszyć.
  Ma sens dopiero przy gęstszych modelach z Blendera.
- KOLEJNOŚĆ SIATEK (korpus na końcu): 0 do −0,06 ms w mieście, ok. 0 w stoczni.
- GRUPY OD PRZODU zamiast przebiegu głębi: R01 0,91, D01 1,23, KANAL 1,23, TUNEL 1,11. Gorsze od przebiegu.

## Wdrożone: przebieg głębi doku R01 (2026-12-23)

Użytkownik: „Zacznij od stoczni”. Kod `src/3d/ringStocznia/glebiaStoczni.js`, przełącznik F2 „Stocznia R01 — szybsze rysowanie”. Pass gry [ms], prawdziwa gra,
tryby na zmianę co klatkę, `ring21-geometria.mjs --krotko 1`:

| | ALEJA | CENTRUM | ULICE | DZIELNICA | R01 | D01 | KANAL | TUNEL |
|---|--:|--:|--:|--:|--:|--:|--:|--:|
| dawne | 0,98 | 1,08 | 1,20 | 1,07 | 1,49 | 1,90 | 1,74 | 1,33 |
| nowe | 0,97 | 1,09 | 1,21 | 0,95 | 0,82 | 0,94 | 1,15 | 0,92 |

- Obraz: 0% różnych pikseli w każdym podejściu. Pipeline'ów w klatce 0.
- W locie, na ringu przy Ziemi (domyślny świat gry): D01, KANAL i TUNEL, po 8 miejsc i kątów, co drugie z rozmyciem ruchu. 0% różnych pikseli w każdym z 24. Czas D01 przy Ziemi: 2,03 → 0,96 ms.
- PO SCALENIU Z NOWYM ŚWIATŁEM I CIENIAMI RINGU (`main` c4346d8d, ring przy Ziemi, od R01 karta wolna od innych sesji), dawne → nowe [ms]: D01 2,23 → 0,99, R01 1,32 → 0,86,
  KANAL 2,09 → 1,17, TUNEL 1,39 → 0,94, CENTRUM 1,45 → 1,45. Obraz bez różnic, także w 12 miejscach lotu. Pipeline'ów w klatce 0.
- Drugi raz wierzchołki kosztują 0,03 ms, a w mieście nic, bo przebieg gaśnie, gdy żadnej części doku nie ma w kadrze.
- R01 „dawne” wahało się między przebiegami od 1,25 do 1,49 ms (dzielona karta), „nowe” dało dwa razy 0,82.
- Przegląd Astry 6.3: bez błędu w obrazie. Uwaga o dwóch widokach w jednej klatce (drugi mógłby stracić przyspieszenie, nie obraz) nie dotyczy nowej gry, bo nie ma w niej podzielonego ekranu.

## Jak czytać liczby

- Karta jest dzielona z innymi sesjami. Cudza praca tylko wydłuża pass, więc wynik to mediana próbek w granicach 5% od najkrótszej, zwykle z co najmniej 8 takich próbek.
  D01 i KANAL „dziś” mają jedną czystą próbkę na przebieg (D01 „odsiew” dwie), a ALEJA „dziś” pochodzi z pierwszego przebiegu. Sprawdzian: pomiar w połowie boku
  i liczba uruchomień shadera (`projekt-piksele.md`) dają dla D01 ok. 1,8, dla KANAŁU ok. 1,7 ms.
- „Same wierzchołki” to ta sama scena z nożyczkami 1 × 1 px.
- Na słabszej karcie wszystkie zyski rosną razem, na 5120 × 1440 rosną piksele, a wierzchołki zostają.

## Poprawki do notatek rozpoznania

- `miasto.md`: partia `Ulice` ma `setDrawRange(0, 6)`, czyli 2 trójkąty na odcinek, nie 44. Jezdnie to 76 / 91 / 91 tys. trójkątów (ALEJA / CENTRUM / ULICE), nie 202 / 222 / 256.
- `modele.md`: tabel poziomów uproszczenia nie używać. Próba brała flagę `Prune` przy zablokowanych brzegach, a ta robi dziury. Poprawione liczby: `projekt-grupy.md`.
- `karta.md`: rekord rysunku pośredniego ma 5 słów tylko z indeksem. Domy TN2 nie mają indeksu, więc 4.

## Projekty

`projekt-piksele.md` (przebieg głębi stoczni, głębia przed niebem i planetą), `projekt-partie.md` (odsiew egzemplarzy na karcie), `projekt-grupy.md` (grupy trójkątów).
Skrypty prób, na które się powołują, leżą poza gitem w `.tmp/odsiew/` worktree `nanite-ringu-07937c`.
