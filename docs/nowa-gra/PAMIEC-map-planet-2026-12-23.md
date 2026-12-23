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
| Proces strony | 7527 MB | 5041–5095 MB |
| Proces karty | 9242 MB | 8371–8588 MB |
| Pamięć współdzielona obu | 2368 MB | 1430 MB |
| Tekstury na karcie | 5155 MB | 4248 MB |
| Mapy 8192 × 4096 na karcie | 17 | 10 (5 Ziemi, 5 w rezerwie) |
| Zdekodowane obrazy | 2668 MB | 0 MB |
| Szczyt ładowania: strona / karta | 8861 / 9537 MB | 5752–6361 / 8475–8707 MB |
| Czas ładowania | 61 s | 47–54 s |

Zakres to trzy przebiegi. Bez rezerwy (853 MB na karcie, dla płynności) karta miała 7541 MB, a tekstury 3395 MB. Czas ładowania zależy też od tego,
co akurat robi komputer, więc to wskazówka, nie wynik.

Podział z Chrome (`memory-infra`): w stronie „malloc” spadł z 2786 do 104 MB (to były obrazy), a pamięć współdzielona z 2,37 do 1,43 GB.

## Obraz

- Ta sama klatka świata, ciało w odległości progu, mapa 8192 kontra mniejsza, środek tarczy bez HUD-u. Kryterium: różnica nie większa niż między
  dwoma zrzutami pełnej mapy (szum ruchu ringu i powietrza) plus 2 / 255.

- Mapa 2048 z 8,1 promienia i mapa 4096 z 4,6 promienia, po dziewięć ciał (Ziemia, Mars, Merkury, Wenus, Luna, Jowisz, Saturn, Uran, Neptun):
  różnica najwyżej 2 / 255, tyle samo co między dwoma zrzutami pełnej mapy. Średnia różnica w obu parach jest taka sama.
- Planety stoją ciasno. Pierwsza wersja porównania stawiała okręt w miejscach, z których badane ciało zasłaniało inne albo pod okrętem był
  grunt Ziemi, i takie kadry „zgadzały się” bez sensu. Narzędzie wybiera teraz czysty widok, a zasłonięty zgłasza jako błąd.
- Saturn w dużym układzie ma osobny rodzaj grafu (cień pierścieni) i najpierw nie dostał korekty numeru poziomu mipmapy: sześciokąt przy
  biegunie różnił się do 8 / 255. Korekta stoi teraz w modelu planety (`mapaZPliku`), więc bierze ją każdy graf.
- Z bliska (2 promienie) na karcie leży ta sama pełna mapa co dawniej. Zrzuty sprzed zmiany i po niej różnią się tylko okrętem i napisami.

## Przylot

TRAVEL TO Ziemia → Mars, odstępy klatek gry w ms (mediana, 95%, 99%, najdłuższy) i najdłuższe klatki, w których działo się coś z mapami:

| Wariant | Odstępy | Klatki z mapami | Mapy celu gotowe | Dolot |
|---|---|---|---|---|
| Wszystkie mapy pełne przez cały czas (jak dawniej) | 10,1 / 15,5 / 21,6 / 223 | nie ma | od początku | 37,2 s |
| Wczytywanie w locie bez rezerwy | 11,5 / 16,5 / 23,0 / 97 | do 42 | po 1,6 s | 37,1 s |
| Wczytywanie w locie z rezerwą (w grze) | @C@ |

- Najdłuższe klatki (223, 97, 85, 71, 50 ms) robią w każdym wariancie dane TERENU nowej planety, w ładowaniu skoku i w skoku. Map to nie dotyczy.
- Bez rezerwy klatka z pierwszym pasem mapy trwała 33–42 ms. Osobny pomiar kroków przy 240 Hz (najdłuższy odstęp klatek): założenie tekstury 4,6 ms,
  PIERWSZE jej użycie 61 ms, kolejne pasy 5,3 ms, zamknięcie obrazu 7,7 ms, zniszczenie tekstury 4,5 ms. Dlatego zasoby pełnych map krążą między
  planetami, a rezerwa jest użyta raz pod kurtyną.

Pasy po 8 MB kosztują wątek strony 0,55 ms (mediana, najwyżej 0,69 ms) i nie gubią klatek przy 240 Hz. Dekodowanie idzie poza wątkiem strony.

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
