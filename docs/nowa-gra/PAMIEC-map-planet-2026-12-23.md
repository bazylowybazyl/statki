# Pamięć map planet (2026-12-23)

Zasady dla kodu: reguła `planety`, § „Pamięć map”. Tu są pomiary i lista następnych pozycji.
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
| Proces strony | 7527 MB | @STRONA@ MB |
| Proces karty | 9242 MB | @KARTA@ MB |
| Pamięć współdzielona obu | 2368 MB | @WSP@ MB |
| Tekstury na karcie | 5155 MB | @TEK@ MB |
| Mapy 8192 × 4096 na karcie | 17 | @M8@ |
| Zdekodowane obrazy | 2668 MB | 0 MB |
| Szczyt ładowania: strona / karta | 8861 / 9537 MB | @SZCZYT@ MB |

Podział z Chrome (`memory-infra`): w stronie „malloc” spadł z 2786 do 104 MB (to były obrazy), a pamięć współdzielona z 2,37 do 1,09 GB.

## Obraz

- Ta sama klatka świata, ciało w odległości progu, mapa 8192 kontra mniejsza, środek tarczy bez HUD-u. Kryterium: różnica nie większa niż między
  dwoma zrzutami pełnej mapy (szum ruchu ringu i powietrza) plus 2 / 255.

- Mapa 2048, odległość 8,1 promienia: Ziemia, Mars, Merkury, Wenus, Luna, Jowisz, Saturn, Uran i Neptun różnią się od pełnej najwyżej o 1 / 255,
  tyle samo co dwa zrzuty pełnej (średnio 0,0000–0,02 w obu parach).
@AB4096@

- Saturn w dużym układzie ma osobny rodzaj grafu (cień pierścieni) i najpierw nie dostał korekty numeru poziomu mipmapy: sześciokąt przy
  biegunie różnił się do 8 / 255. Korekta stoi teraz w modelu planety (`mapaZPliku`), więc bierze ją każdy graf.
- Z bliska (2 promienie) na karcie leży ta sama pełna mapa co dawniej. Zrzuty sprzed zmiany i po niej różnią się tylko okrętem i napisami.

## Przylot

@PODROZE@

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

## Następne pozycje (nieruszone)

Pełny spis pamięci gry, z miejscem w kodzie, robi osobny audyt sesji prowadzącej (`scripts/webgpu/pamiec-gry.mjs`). Stąd wynika kolejność:

| Pozycja | Rozmiar | Pomysł |
|---|---|---|
| Tablice JS strony (`ArrayBuffer`) | 2760 MB | Geometrie, które są już na karcie i których nikt nie czyta, oddać po wysłaniu. Najpierw „złom (płyty w locie)”, 242 MB. Reszta według audytu. |
| Pamięć `malloc` procesu karty | 1640 MB | Nie pochodzi z map (przed i po tyle samo). Do sprawdzenia: 471 pipeline'ów i 702 moduły shaderów. |
| Worker fizyki | 865 MB | Tablice modeli okrętów. Wspólny bufor ze stroną zamiast dwóch kopii. |
| Bufory geometrii na karcie | 574 MB, 2250 sztuk | Ring i zabudowa: mniejsze typy atrybutów (normalne i uv w 16 bitach). |
| Mapy planety z bliska | 853 MB | BC7 na barwę, noc, chmury i wodę: zostaje ok. 340 MB (wyżej). |
| Terra Nova: cień Słońca i odbicia | ok. 380 MB | Dwie tekstury 2048 × 2048 × 5 po 80 MB i 88 MB nieba ścian trzymać tylko blisko ringu. |
| Cele obrazu z MSAA | ok. 320 MB, rosną z ekranem | Zniekształcenia mają osobny cel z MSAA i głębią (ok. 110 MB): może wystarczyć bez wygładzania. |
| Mgławica `nebula.webp` | 83 MB | W nowej grze się nie rysuje, niebo to zawsze sfera. Nie wczytywać jej. |
| Panorama chmur propagandy | 43 MB | Wczytywać przy ringu. |
