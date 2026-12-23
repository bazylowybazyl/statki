# Metropolie i Żniwiarze na powierzchni Ziemi (2026-12-22)

Stan i zasady: reguła `.claude/rules/ziemia-proba.md`, „Miasta i Żniwiarze na powierzchni”. Tutaj zostają wybór kierunku, pomiary i oceny.

## Kierunek

Użytkownik dostał cztery obrazy koncepcyjne tego samego kadru: A Terra Nova, B stary kombinat, C Żniwiarze, D czarne monolity.
Wybrał C. Ruiny miały być w każdym wariancie takie same: prawdziwe szkielety z piętrami, ulice i gruz.

## Co było nie tak z dawnymi ruinami

- Z Atlasa czytały się jak rozsypane skały: brak ulic, każdy budynek z własną gwiazdą gruzu, bryły jednej wielkości.
- Dziury były plamami szumu, a faktura rozciągała się w słoje.
- Pełna zabudowa kończyła się 9 km od punktu pod kamerą, więc z 14 km miasta nie było widać.
- Zakład miał 380 m przy okręcie długości 1,7 km.

## Czas karty w grze

RTX 5080, Chrome 1600 × 900, tryb F2 „start nad metropolią”, okręt w zawisie. Mediana i p10 z 57–92 próbek na kadr, przebiegi po
kolei. Na komputerze pracowały wtedy inne sesje, więc p10 jest pewniejsze od mediany.
`node scripts/webgpu/ziemia-gra.mjs --tryb ziemiaMiasto --kadry metropolia,zniwiarze,przyGruncie,saoPaulo,nadMiastem --pomiar [--ruiny dawne]`

| Kadr | dawne: mediana / p10 [ms] | nowe: mediana / p10 [ms] |
|---|---:|---:|
| Nowy Jork, 1,4 km | 9,32 / 8,98 | 7,76 / 5,98 |
| pole żniwne, Buenos Aires | 11,02 / 9,74 | 7,74 / 6,66 |
| Nowy Jork, 420 m | 8,01 / 7,26 | 6,55 / 5,35 |
| Sao Paulo, 420 m | 5,79 / 5,68 | 6,56 / 5,37 |
| Sao Paulo, 14 km | 3,34 / 3,29 | 5,50 / 5,04 |

Z 14 km dawne ruiny prawie nic nie rysowały, dlatego nowe są tam droższe. Pipeline'y w klatce: 0, błędy konsoli: 0.

Procesor w demie (moduły miasta i maszyn razem, mediana): zawis 0,5 ms, obrót kamery 1,4 ms, lot 34 m na klatkę 1,7 ms, najdłuższa klatka
lotu 6,2 ms. Przed podziałem budowy dzielnicy na dwa kroki najdłuższa miała 62 ms.

## Co kosztowało najwięcej i jak zniknęło

Nad polem żniwnym w demie było 15,8 ms, zostało 5,9 ms.

- `Discard` w materiale ruin wyłączał wczesny test głębi całemu miastu. Ma go tylko materiał kwartałów na granicy pokosu.
- Pył liczył marsz przez chmury w każdym pikselu każdej warstwy. Teraz Słońce i mgła kłębu liczą się w wierzchołku.
- Mapy cienia miasta rysowały się od nowa co pół sekundy z powodu ruchu ramion. Maszyny mają własną, lekką mapę.
- Kwartały idą na kartę od najbliższych.

## Oceny krytyków (Fable 5.2 i Astra 6.3, na ślepo, wersja sprzed ostatnich poprawek)

Oboje: maszyny mocne (piec 7–7,5/10), miasto słabsze (ruiny z 40 m 3–4,5/10, widok z wysoka 4–5/10) i zbyt powtarzalne. Po ocenie doszły:
koryta rzek, dzielnice zrównane i dzielnice hal, powalone wieżowce, poszarpane sylwetki w dalekim planie, nadgryzione budynki przy czole,
stosy wyrobu, więcej grafitu, bryłki gruzu, światło nocy. Nowej oceny krytyków po poprawkach nie było.

## Znane słabsze miejsca

- Usypiska oglądane z kilku metrów mają kamienie rysowane w pikselu, a nie z geometrii.
- Gąsienice to gładki pas z rysowanymi ogniwami, bez zębów w sylwetce kół.
- Ruiny i maszyny nie mają kolizji.
