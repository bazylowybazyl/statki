# Światła okrętów nowej gry (2026-12-24 i 25)

Stan i zasady: reguła `.claude/rules/swiatla-okretow.md`. Tutaj zostają powód przebudowy, oceny i pomiary.

## Skąd ten moduł

Użytkownik obejrzał stary snop i zauważył, że świeci pod kątem. Miał rację: reflektory starej gry świeciły 5–10° w dół ze stałej wysokości
140 / 70 j., bo gra była płaska, a kamera patrzyła z góry. Pierwsza wersja dla nowej gry przejęła ten nawyk (3° w dół). Poprosił o nowy
moduł od zera, dopasowany do gry w 3D.

Oś światła wynika teraz z oprawy na modelu i pełnej pozy okrętu. Snop jest liczony jako światło w objętości, okręt wchodzący w światło
rzuca cień, a własne lampy pokazują kadłub w cieniu planety.

## Oceny na ślepo (25 grudnia, 16 par stare / nowe w losowej kolejności)

| Krytyk | Nowa wersja lepsza | Uwagi |
|---|---|---|
| Fable | 16 z 16 par | średnia przewaga 2,4 w skali 0–3; ocena całości nowych ujęć 6/10, kadłub w ciemności 8/10, snopy 5/10 |
| Astra | 16 z 16 par | 11 zdecydowanie, 4 wyraźnie, 1 nieznacznie; średnia nowych 7,5/10, starych 3,7/10 |

Najsłabsze u obojga: widok pod światło przez dym, bitwa z daleka, snop o prawie stałej jasności na całej długości.

## Co zmieniła runda po ocenie

- Snop spada z odległością jak 1/z, ma gorący początek przy lampie i długie, łagodne wygaszenie. Falowanie w pustce prawie znikło.
- Dym po drodze lampa, miejsce, oko gasi snop. Sufit jasności jednego snopu rośnie z gęstością wolniej niż przedtem (pierwiastek zamiast
  potęgi 1,5), a pod światło w dymie snop jaśnieje 8 razy zamiast 14.
- Cień ma półcień: na powierzchni i w snopie mięknie z odległością od przeszkody.
- Plama reflektora na dalekim celu jest mocniejsza (w połowie zasięgu 1,5 raza), z węższym gorącym środkiem.
- Kadłub zapala się sekcjami za falą światła od reaktora, przed reflektorami, a gaśnie od krańców. Snop rośnie od lampy.
- Trafienie na 0,1 s gasi lampy obok do trzeciej części mocy.
- Reflektor rozlewa słabe światło na własną obudowę i dziób.
- W pełnym Słońcu snop ma 15% mocy zamiast 40%.
- Z bardzo daleka (od 8 px długości okrętu) zostają szkła reflektorów i para lamp nawigacyjnych.

Błędy znalezione w kodzie i naprawione: zerowa „góra” 17 lamp nawigacyjnych na 8 modelach, jedyny snop okrętu przypisany lampie z odpadłej
płyty, wraki i ciemne obudowy zabierające miejsca świecącym lampom, oprawy nieruchome przygasające wszystkie naraz, snop obok kamery
włączający nakładkę na cały kadr, dym znikający przy kolejnym wybuchu w tym samym miejscu, reflektor za kursorem wychodzący poza łuk
i chybiający na wygiętej płycie, próby zasłonięcia lampy poza elipsą szkła.

Bez zmian mimo uwagi: ciemniejsza rufa i spód (kamera gry ich nie pokazuje, a rufę oświetlają dysze).

## Pomiary

<!-- POMIARY -->

## Czego brakuje

- Ring nie zgłasza jeszcze swoich lamp, ścian ani brył, więc snop w kanale nie zatrzymuje się na ścianie, a budowle portu nie rzucają cienia w świetle okrętu.
- Grunt planet nie czyta siatki świateł: nad nocnym miastem widać snop, ale nie ma plamy na ulicach.
- Kadłub czyta światła siatki tylko w cieniu planety; oświetlanie także w Słońcu robi gałąź `claude/swiatlo-zasada`.
