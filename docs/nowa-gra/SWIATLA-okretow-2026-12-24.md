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

RTX 5080, 2560 × 1440, 25 grudnia, końcowy kod. Czas karty to mediana różnic „ze światłami − bez” z czterech rund na tej samej stojącej
klatce: `node scripts/webgpu/swiatla-okretow-demo.mjs --tryb nowe --para stare --czesci BITWA,BITWA:nisko`.

| Ujęcie podglądu | Karta [ms] | Rundy [ms] | Limit [ms] | Procesor strony [ms] |
|---|---:|---|---:|---:|
| sam gracz | 0,184 | 0,173–0,195 | 0,25 | 0,189 |
| ring z pięcioma oprawami | 0,256 | 0,244–0,266 | brak | 0,263 |
| bitwa 13 okrętów, kamera gry | 0,454 | 0,441–0,472 | 0,6 | 0,463 |
| ta sama bitwa, kamera nisko i blisko | 0,742 | 0,727–0,764 | 0,6 | 0,753 |

Limit przekracza tylko ujęcie z niska, w którym okręt gracza i snopy zajmują pół kadru: snopy 0,313, lampy kadłuba 0,227, cienie 0,127 ms.
Przed zmniejszeniem kafli i liczby próbek było tam 0,829 ms. W kamerze gry: lampy 0,167, snopy 0,124, cienie 0,062 ms.

Pamięć karty 18,2 MB (limit 40). Potoki kompilowane w klatce: 0, błędy strony i konsoli: 0 (124 zrzuty).

Pełna gra (`gra.html`, Aquila, gra zatrzymana na czas pomiaru, mediana par z i bez):

| Miejsce | Karta [ms] | Pary |
|---|---:|---|
| start przy ringu, dzień | 0,119 | 0,079–0,184 |
| sam w cieniu Ziemi | 0,145 | 0,125–0,152 |
| bitwa 6 okrętów w cieniu Ziemi | 0,309 | 0,149–0,626 |

Nad nocnym miastem różnica ginie w rozrzucie klatki (5,3–5,6 ms), więc nie ma tu liczby. Klawisz `;` i mysz sprawdzone prawdziwymi
zdarzeniami przeglądarki: reflektor zapala się, idzie za kursorem na obie burty i gaśnie. Potoki w klatce: 0, błędy konsoli: 0.

## Czego brakuje

- W pełnym Słońcu, także na starcie przy ringu, snopów prawie nie widać: w dzień światło reflektorów ginie w blasku otoczenia.
- Ring nie zgłasza jeszcze swoich lamp, ścian ani brył, więc snop w kanale nie zatrzymuje się na ścianie, a budowle portu nie rzucają cienia w świetle okrętu.
- Grunt planet nie czyta siatki świateł: nad nocnym miastem widać snop, ale nie ma plamy na ulicach.
- Kadłub czyta światła siatki tylko w cieniu planety; oświetlanie także w Słońcu robi gałąź `claude/swiatlo-zasada`.
