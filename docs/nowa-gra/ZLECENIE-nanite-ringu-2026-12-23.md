# Odpowiednik Nanite dla ringu Terra Novy — zlecenie dla osobnej sesji (ultracode)

Użytkownik 2026-12-22 / 23: „dorabiamy global illumination i system wzorowany nanite?”, „po ringu odpowiednik nanite chyba”,
osobna sesja na ultracode: „jutro tak właśnie zrobimy”. Kod może sprawdzać także Astra 6.3 (zgoda użytkownika).

Zrób odsiew niewidocznych rzeczy na karcie (etap 5 planu), potem modele dzielone na grupy ok. 128 trójkątów z wyborem
szczegółu (etap 6). Najpierw przeczytaj: `PLAN-swiatlo-ringu-2026-12-22.md` („Etapy 5 i 6”, „Czego nie robimy”), notatki
w `nanite-rozpoznanie/` (`miasto.md`, `modele.md`, `karta.md`), reguły `ring-terra-nova-21`, `webgpu-tsl`, `core3d`.
Skrypty prób leżą w `.tmp/nanite/` folderu głównego (`uproszczenie.txt` ma błędne liczby).

## Co już wiadomo (policzone w Node, nie na karcie)

- Miasto rysuje 1,4–3,0 mln trójkątów na kadr, 48–58% w całości poza kadrem. Stożek w `metropolia21.js: poza()` jest dużo
  szerszy niż kadr.
- Przęsła (`przesla21.js: wypelnij`) nie mają testu kadru: w CENTRUM i ULICACH 100% ich 0,5–0,6 mln trójkątów jest poza
  kadrem. Najtańsza wygrana, możliwa nawet na procesorze.
- Piramida głębi daje w mieście mało: 18% w ALEI, 2–4% nad ulicami. W R01 i D01 zasłonięta jest większość grup `R01-Arc`.
- `R01-Arc`: 521 tys. trójkątów w jednej siatce bez poziomów szczegółu, 4107 grup w obrębie części. Test kierunku ścian
  dla grup nic nie daje.
- Wzór list na karcie bez atomików: `src/3d/woksele/obraz.js`. Głębia celu sceny jest próbkowalna. Wpięcie: `Core3D.addFxStep`.

## Kolejność

1. POMIAR NA KARCIE przed pisaniem: ile ms kosztuje geometria w ALEJA, CENTRUM, ULICE, DZIELNICA, R01, D01, KANAL, TUNEL
   i czy wąskim gardłem są trójkąty, czy piksele. Liczby i proponowaną kolejność pokaż użytkownikowi. Jeśli piksele,
   powiedz to wprost.
2. Test kadru dla przęseł.
3. `src/3d/odsiew/` bez wiedzy o ringu (ma przyjąć miasta na planecie i okręty): kadr i próg na karcie, piramida tam, gdzie
   pomiar ją uzasadnia, rysunek pośredni, wzorzec w czystym JS do testów.
4. Narzędzie w Node tnące modele na grupy w obrębie części montażu, pierwszy `R01-Arc`. Najpierw pełny poziom z odsiewem
   (obraz bez zmian), potem poziomy uproszczone, oceniane w ruchu.
5. Wpięcie do miasta, po skończeniu światła ringu.

## Granice

- Plików światła nie zmieniaj: `swiatloRingu`, `odbiciaRingu`, `swiatloUlicy`, `materialMetropolii`, `nawierzchnia21`,
  `sylwety21`, `cienStyku21`. W `metropolia21`, `transport21`, `przesla21` pracują też sesja światła i sesja toru szybkiego
  ruchu: przed wejściem sprawdź, czy ich prace są w `main`, i uzgodnij zmianę. Kroki 1, 3 i 4 tych plików nie potrzebują.
- Czas karty mierz na zmianę z innymi sesjami.
- Zero pipeline'ów w klatce, bez alokacji w pętli klatki, rozgrzewka, część modelu dalej da się zniszczyć osobno.
- Gotowe: przełącznik F2 stary / nowy sposób, obraz taki sam albo lepszy także w ruchu, zmierzony zysk, zielone testy,
  wiedza w regule i planie. Scalanie do `main` po słowie użytkownika.
