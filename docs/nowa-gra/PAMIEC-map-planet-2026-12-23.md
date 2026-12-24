# Pamięć map planet (2026-12-23)

Zasady dla kodu: reguła `planety`, § „Pamięć map”. Tu są pomiary. Resztę pamięci gry opisuje osobny audyt.
Narzędzia: `scripts/webgpu/mapy-pamiec.mjs` (gra), `scripts/webgpu/mapy-bc7.mjs` (formaty skompresowane).
Warunki: domyślny świat (duży układ, start przy ringu nad Ziemią), 1920 × 1080, RTX 5080, jedna gra na przebieg.

## Co zajmowały mapy

- 17 tekstur 8192 × 4096 z mipmapami: 2901 MB na karcie, niezależnie od odległości ciała.
- Zdekodowane obrazy (`ImageBitmap`): 2668 MB w stronie. Nikt ich nie zamykał ani nie czytał po wysłaniu.
- Wysyłka całej mapy naraz: Chrome zostawia po niej 130 MB pamięci współdzielonej na mapę 8K. Razem było jej 2,3 GB. Nie widać jej w prywatnej
  pamięci żadnego procesu, a z puli komputera schodzi.

## Przed i po

| Po załadowaniu, start przy ringu | Przed | Po |
|---|---|---|
| Proces strony | 7527 MB | 4717 MB |
| Proces karty | 9242 MB | 7597 MB |
| Pamięć współdzielona obu | 2368 MB | 990 MB |
| Tekstury na karcie | 5155 MB | 3395 MB |
| Mapy 8192 × 4096 na karcie | 17 | 5 (Ziemia) |
| Zdekodowane obrazy | 2668 MB | 0 MB |
| Szczyt ładowania: strona / karta | 8861 / 9537 MB | 6004 / 7780 MB |

Czas ładowania zależy głównie od tego, co akurat robi komputer: 61 s przed zmianą, 47–76 s po niej w ośmiu przebiegach.

Podział z Chrome (`memory-infra`): w stronie „malloc” spadł z 2786 do 87–137 MB (to były obrazy), a pamięć współdzielona z 2,37 do 0,99–1,43 GB.

## Obraz

- Ta sama klatka świata, ciało w odległości progu, mapa 8192 kontra mniejsza, środek tarczy bez HUD-u. Kryterium: różnica nie większa niż między
  dwoma zrzutami pełnej mapy (szum ruchu ringu i powietrza) plus 2 / 255.

- Mapa 2048 z 8,1 promienia i mapa 4096 z 4,6 promienia, po dziewięć ciał (Ziemia, Mars, Merkury, Wenus, Luna, Jowisz, Saturn, Uran, Neptun):
  różnica najwyżej 2 / 255, tyle samo co między dwoma zrzutami pełnej mapy. Średnia różnica w obu parach jest podobna (Wenus 0,70 i 0,74).
- Planety stoją ciasno. Pierwsza wersja porównania stawiała okręt w miejscach, z których badane ciało zasłaniało inne albo pod okrętem był
  grunt Ziemi, i takie kadry „zgadzały się” bez sensu. Narzędzie wybiera teraz czysty widok, a zasłonięty zgłasza jako błąd.
- Saturn w dużym układzie ma osobny rodzaj grafu (cień pierścieni) i najpierw nie dostał korekty numeru poziomu mipmapy: sześciokąt przy
  biegunie różnił się do 8 / 255. Korekta stoi teraz w modelu planety (`mapaZPliku`), więc bierze ją każdy graf.
- Z bliska (2 promienie) na karcie leży ta sama pełna mapa co dawniej. Zrzuty sprzed zmiany i po niej różnią się tylko okrętem i napisami.

## Przylot

TRAVEL TO Ziemia → Mars, odstępy klatek gry w ms (mediana, 95%, 99%, najdłuższy). Komplet pięciu pełnych map celu wchodzi przy obrocie
przed skokiem.

| Wariant | Wszystkie klatki | Klatki, w których wchodziły mapy | Mapy celu gotowe | Dolot |
|---|---|---|---|---|
| Wszystkie mapy pełne przez cały czas (jak dawniej) | 10,1 / 15,5 / 21,6 / 223 | nie ma | od początku | 37,2 s |
| Wczytywanie w locie, dekodowanie na stronie | 11,5 / 16,5 / 23,0 / 97 | 15,0 / 23,7 / 36,0 / 42,3 | po 1,6 s | 37,1 s |
| + dekodowanie w workerze (w grze) | 12,0 / 16,2 / 22,1 / 154 | 14,5 / 20,5 / 23,7 / 28,8 | po 2,0 s | 37,2 s |
| + dekodowanie w workerze i zapas pięciu tekstur 8K na karcie | 12,0 / 18,0 / 23,2 / 129 | 17,0 / 21,6 / 24,4 / 34,2 | po 2,5 s | 37,2 s |

Dwa ostatnie wiersze to para przebiegów jeden po drugim, przy bardziej zajętym komputerze niż dwa pierwsze (widać to po klatkach bez map).
Zapas gotowych tekstur kosztował 853 MB na karcie i niczego nie wygładził, więc gra go nie ma. Winne było dekodowanie na stronie.

- Końcowy przebieg na kodzie połączonym z `main` (2026-12-24): wszystkie klatki 10,0 / 14,5 / 20,5 / 96, z mapami 14,0 / 15,5 / 18,5 / 29,3, mapy celu po
  2,3 s, dolot 37,2 s. Na karcie 8676 MB przy Marsie (zostają jeszcze pełne mapy Ziemi), po powrocie nad Ziemię 7459 MB.
- Pipeline'ów w klatce 0 w każdym przebiegu. Powrót Mars → Ziemia nie wczytuje niczego: pełne mapy Ziemi są jeszcze na karcie.
- Najdłuższe klatki (97–223 ms) robią w każdym wariancie dane TERENU nowej planety, w ładowaniu skoku i w skoku. Map to nie dotyczy.
- Co kosztuje, zmierzone osobno przy 240 Hz (najdłuższy odstęp klatek): `createImageBitmap` wołane na stronie 28–38 ms na każdą mapę, to samo
  w workerze 4–12 ms; pierwsze użycie nowej tekstury 171 MB do 76 ms (razem z zimnym startem całej drogi, w grze się nie potwierdziło); pasy po 8 MB ok. 5 ms (wątek strony 0,55 ms);
  zamknięcie obrazu na stronie 9–10 ms, w workerze 6–8 ms.
- Obraz z workera ma te same piksele co ze strony (trzy mapy, po cztery pasy 8192 × 256, 0 różnych).

## Formaty skompresowane (pomiar, gra ich nie używa)

Karta koduje sama, w compute, bez zależności i bez nowych plików. BC7 w jednym trybie (6), BC1 dla porównania.

| Mapa 8192 × 4096 | BC7: PSNR, największy błąd | BC1: PSNR, największy błąd |
|---|---|---|
| Ziemia, barwa | 47,0 dB, 57 | 39,5 dB, 57 |
| Ziemia, normalne | 39,9 dB, 119 | 37,7 dB, 119 |
| Ziemia, noc | 51,7 dB, 50 | 47,2 dB, 66 |
| Ziemia, chmury | 50,2 dB, 19 | 37,5 dB, 45 |
| Mars, barwa | 42,7 dB, 132 | 38,7 dB, 129 |
| Merkury, barwa | 47,3 dB, 10 | 34,0 dB, 49 |
| Saturn, barwa | 54,4 dB, 29 | 44,0 dB, 39 |

- Pamięć z mipmapami: 171 MB dziś, 43 MB w BC7, 21 MB w BC1. Kodowanie całej mapy w BC7: 16–24 ms karty, do podziału na 16 klatek.
- W powiększeniu 4 : 1 BC7 nie różni się wzrokowo od oryginału, w BC1 widać kwadraty.
- Planeta z bliska zeszłaby z 853 do ok. 340 MB (barwa, noc, chmury i woda w BC7, normalne bez zmian), w chwili dolotu dwa razy tyle.
  Mapy normalnych wymagają formatu dwukanałowego (BC5) i zmiany w shaderach, więc lepiej ich nie ruszać.
- Koszt wdrożenia: koder w grze (kernel na ekranie ładowania), wszystkie poziomy mipmap kodowane osobno i ocena obrazu przy gruncie Ziemi
  i Marsa, gdzie mapa jest rozciągnięta najbardziej.
