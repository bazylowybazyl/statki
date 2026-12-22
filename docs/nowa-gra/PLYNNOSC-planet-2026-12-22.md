# Płynność nad planetami (2026-12-22)

Zlecenie użytkownika: „zrob plynnosc”, po pomiarze, w którym Mars przy 5120 × 1440 trzymał 53–87 klatek na sekundę.
Cel to 240 (4,2 ms). Karta RTX 5080. Jak to działa i czego pilnować: reguła `planeta-seamless`, punkt „PŁYNNOŚĆ”.

## Wynik

Pełna gra, Atlas w kadrze, F2 „Płynność nad planetą”. Czas karty na klatkę, mediana, ta sama klatka na przemian.

| Miejsce na Marsie | Pełna ostrość | Najlżejsza | Klatek na sekundę |
|---|---|---|---|
| Kanion, Atlas na pół kadru | 18,5 ms | 10,8 ms | 54 → 92 |
| Wyżyny, Atlas na pół kadru | 17,5 ms | 9,6 ms | 57 → 104 |
| Płaskowyż z 8 km | 12,4 ms | 6,7 ms | 81 → 150 |
| Brzeg morza z 20 km | 14,0 ms | 6,2 ms | 72 → 163 |
| Jezioro z 9 km | 12,0 ms | 6,4 ms | 83 → 156 |

Pomiar sprzed zmian w tych miejscach (karta wolna): 18,9 / 17,0 / 12,3 / 12,8 / 11,5 ms. Pełna ostrość kosztuje więc tyle co
dawniej. Tryb automatyczny na ekranie 240 Hz zostaje na najlżejszym stopniu, bo do 4,2 ms brakuje nawet jemu.

Planeta 21 przy karcie zajętej przez inny program, 10% najkrótszych klatek: las 15,8 → 8,8 ms, chmury 12,5 → 8,7 ms. Sam grunt Luny:
7,8 → 5,2 ms.

## Co zmniejszone

| Etap | Sposób | Skale stopni |
|---|---|---|
| Chmury: głębia, marsz, składanie | prostokąt od rogu tych samych tekstur, odczyt z sąsiadów po tej samej stronie krawędzi terenu | 1 / 0,75 / 0,6 / 0,5 / 0,4 |
| Grunt | pełny materiał w mniejszym celu bez MSAA, w kadrze sam odczyt krzywą Catmulla-Roma | 1 / 1 / 0,9 / 0,8 / 0,7 |
| Kosmos za dziennym niebem | pomijany, gdy żaden promień kadru go nie widzi (ok. 1 ms nisko nad gruntem) | zawsze |

Okręt, efekty, rośliny, krawędzie gór, post i interfejs mają pełną rozdzielczość. Nie ma historii klatek, więc nie ma smużenia.

## Obraz

- Pełna ostrość wobec stanu sprzed zmian: średnio 0,0002 poziomu z 255, najwyżej 3.
- Najlżejszy stopień wobec pełnego: średnio 0,3–0,7 poziomu z 255 na Marsie, 0,4–1,2 na Planecie 21 (tam chmury w skali 0,5),
  2,3 na Lunie (ostre cienie kraterów).
- Ruch: zmiana między sąsiednimi klatkami lotu jest w mniejszej skali o kilka procent mniejsza niż w pełnej, więc nie migocze bardziej.
- Bez poprawki wielkości piksela (`miaraPiksela`) grunt w skali 0,7 gubił ziarno dalekich lasów i najmniejsze kratery.
- Kosmos rysowany i pominięty: różnica najwyżej 1 poziom, żadnego piksela ponad 2.

## Błędy znalezione po drodze

- three r183 nie wysyła na kartę zmiany samej czwartej składowej uniformu (`UniformsGroup.updateVector4`). Mały cel gruntu pokazywał
  cień okrętu, którego nie było. Naprawione raz w `Core3D._fixVector4Uniforms`, pułapka 47 w regule `webgpu-tsl`.
- Rośliny czytają chmury własną drogą (`sasiedzi` bez piksela), więc adres musi iść z ekranu, a nie z prostokąta. Bez tego drzewa
  we mgle były za ciemne.
- Pulpit z serwerem bez śledzenia plików podawał moduły z pierwszego wczytania. Dwie serie zrzutów pokazywały stary kod.

## Co zostało do 240 klatek

Rozkład klatki w kanionie na najlżejszym stopniu, karta zajęta też przez inny program: Atlas z bliska 6,9 ms, marsz chmur 3–4, tło 2,7
(dziś w dzień pomijane), grunt 2,8, składanie chmur 1,5, reszta poniżej 1.

1. Atlas z bliska: na wolnej karcie ok. 4 ms przy okręcie na pół kadru, z daleka 0,1–0,5. Kandydat: przebieg samej głębi kadłuba, żeby
   każdy piksel cieniował się raz.
2. Marsz chmur: jaśniejszy projekt marszu jest w planie sesji od chmur (`.tmp/chmury21/NOTATKI.md`).
3. Smugi światła w składaniu chmur: do 96 próbek na piksel, da się liczyć rzadziej.
